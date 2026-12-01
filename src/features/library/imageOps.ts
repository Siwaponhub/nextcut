/**
 * ประมวลผลภาพสำหรับนำเข้าสติ๊กเกอร์/พื้นหลัง (PHOTOBOOTH_PLAN.md ข้อ 17) · ฟังก์ชันล้วนบนอาร์เรย์ RGBA
 * ใช้ในเบราว์เซอร์ของพนักงาน ไม่ต้องมีเซิร์ฟเวอร์ และทดสอบได้โดยไม่ต้องมี canvas
 */

export interface Rgba {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  /** จำนวนพิกเซลของชิ้น */
  area: number;
}

/** ภาพมีส่วนโปร่งใสอยู่แล้วไหม (PNG ที่ตัดพื้นมาแล้ว) */
export function hasTransparency(img: Rgba, threshold = 0.02): boolean {
  const { data } = img;
  let clear = 0;
  const total = data.length / 4;
  for (let i = 3; i < data.length; i += 16) if (data[i] < 200) clear++;
  return clear / (total / 4) > threshold;
}

/** สีพื้นจากขอบภาพ (ค่ากลางของพิกเซลรอบขอบ) */
export function edgeColor(img: Rgba): [number, number, number] {
  const { data, width: w, height: h } = img;
  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];
  const push = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    rs.push(data[i]);
    gs.push(data[i + 1]);
    bs.push(data[i + 2]);
  };
  const step = Math.max(1, Math.floor(Math.max(w, h) / 200));
  for (let x = 0; x < w; x += step) {
    push(x, 0);
    push(x, h - 1);
  }
  for (let y = 0; y < h; y += step) {
    push(0, y);
    push(w - 1, y);
  }
  const med = (a: number[]) => a.sort((p, q) => p - q)[a.length >> 1] ?? 255;
  return [med(rs), med(gs), med(bs)];
}

/** สีพื้นที่ตำแหน่ง (x, y) */
export type BackgroundModel = (x: number, y: number) => [number, number, number];

/**
 * ประมาณสีพื้นเป็นระนาบไล่สี (สีแต่ละช่อง = a + b·x + c·y) จากพิกเซลรอบขอบ
 * ตัดจุดที่ต่างจากค่ากลางมาก (ชิ้นที่แตะขอบ) ออกก่อน แล้วตัดจุดที่ยังห่างจากระนาบออกอีกรอบ
 * พื้นสีเดียวก็ได้ระนาบแบน = ผลเท่าเดิม
 */
export function fitBackground(img: Rgba): BackgroundModel {
  const { data, width: w, height: h } = img;
  const pts: { x: number; y: number; c: [number, number, number] }[] = [];
  const step = Math.max(1, Math.floor(Math.max(w, h) / 200));
  const push = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    if (data[i + 3] < 16) return;
    pts.push({ x: x / Math.max(1, w - 1), y: y / Math.max(1, h - 1), c: [data[i], data[i + 1], data[i + 2]] });
  };
  for (let x = 0; x < w; x += step) {
    push(x, 0);
    push(x, h - 1);
  }
  for (let y = 0; y < h; y += step) {
    push(0, y);
    push(w - 1, y);
  }
  const med = edgeColor(img);
  const dist2 = (a: readonly number[], b: readonly number[]) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

  type Plane = [number, number, number][]; // ต่อช่องสี: [a, b, c]
  const flat = (): Plane => [0, 1, 2].map((k) => [med[k], 0, 0] as [number, number, number]);
  const fit = (use: typeof pts): Plane => {
    if (use.length < 8) return flat();
    let n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
    const sv = [0, 0, 0], sxv = [0, 0, 0], syv = [0, 0, 0];
    for (const p of use) {
      n++;
      sx += p.x;
      sy += p.y;
      sxx += p.x * p.x;
      syy += p.y * p.y;
      sxy += p.x * p.y;
      for (let k = 0; k < 3; k++) {
        sv[k] += p.c[k];
        sxv[k] += p.x * p.c[k];
        syv[k] += p.y * p.c[k];
      }
    }
    // แก้สมการ 3×3 ด้วยกฎของคราเมอร์
    const det3 = (m: number[]) => m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
    const A = [n, sx, sy, sx, sxx, sxy, sy, sxy, syy];
    const D = det3(A);
    if (Math.abs(D) < 1e-9) return flat();
    return [0, 1, 2].map((k) => {
      const r = [sv[k], sxv[k], syv[k]];
      const col = (j: number) => {
        const m = A.slice();
        m[j] = r[0];
        m[3 + j] = r[1];
        m[6 + j] = r[2];
        return det3(m) / D;
      };
      return [col(0), col(1), col(2)] as [number, number, number];
    });
  };
  const at = (pl: Plane, x: number, y: number): [number, number, number] => [0, 1, 2].map((k) => pl[k][0] + pl[k][1] * x + pl[k][2] * y) as [number, number, number];

  let plane = fit(pts.filter((p) => dist2(p.c, med) <= 48 * 48 * 3));
  plane = fit(pts.filter((p) => dist2(p.c, at(plane, p.x, p.y)) <= 24 * 24 * 3));
  const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);
  const sx = 1 / Math.max(1, w - 1);
  const sy = 1 / Math.max(1, h - 1);
  return (x, y) => {
    const c = at(plane, x * sx, y * sy);
    return [clamp(c[0]), clamp(c[1]), clamp(c[2])];
  };
}

const luma = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;

/**
 * เงา = มืดกว่าสีพื้นตรงนั้นพอประมาณ (ไม่ดำสนิท) แต่สีเดิม (ยกความสว่างกลับแล้วใกล้สีพื้น)
 * เส้นขอบเข้ม (ดำ/น้ำตาลเข้ม) มืดเกินช่วงนี้ จึงเป็นกำแพงกันไม่ให้ลามเข้าในชิ้น
 */
export function isShadow(c: readonly number[], bg: readonly number[], tolerance = 32): boolean {
  const lb = luma(bg[0], bg[1], bg[2]);
  if (lb < 60) return false;
  const ratio = luma(c[0], c[1], c[2]) / lb;
  if (ratio < 0.5 || ratio > 0.99) return false;
  const k = 1 / ratio;
  const dr = c[0] * k - bg[0];
  const dg = c[1] * k - bg[1];
  const db = c[2] * k - bg[2];
  return dr * dr + dg * dg + db * db <= tolerance * tolerance * 3;
}

export interface FloodOptions {
  /** ลบเงาตกที่ติดกับพื้น (ค่าตั้งต้น: ไม่ลบ) */
  shadows?: boolean;
}

/**
 * ตัดพื้นหลังแบบเติมสีจากขอบ: เริ่มจากทุกพิกเซลรอบขอบที่สีใกล้สีพื้น แล้วลามเฉพาะพิกเซลที่ติดกันและสีใกล้กัน
 * จึงไม่ลบสีขาวที่อยู่ "ข้างใน" สติ๊กเกอร์ (ไฮไลต์โครเมียม/แก้ว)
 * สีพื้นเทียบกับระนาบไล่สี (fitBackground) ทำให้พื้นไล่สี/แสงไม่เท่ากันก็ตัดได้
 * คืนหน้ากาก 1 = เก็บ (เป็นชิ้น), 0 = พื้นหลัง
 */
export function floodFillBackground(img: Rgba, tolerance = 32, opts: FloodOptions = {}): Uint8Array {
  const { data, width: w, height: h } = img;
  const model = fitBackground(img);
  const keep = new Uint8Array(w * h).fill(1);
  const tol2 = tolerance * tolerance * 3;
  const near = (p: number) => {
    const i = p * 4;
    if (data[i + 3] < 16) return true;
    const x = p % w;
    const bgc = model(x, (p - x) / w);
    const dr = data[i] - bgc[0];
    const dg = data[i + 1] - bgc[1];
    const db = data[i + 2] - bgc[2];
    if (dr * dr + dg * dg + db * db <= tol2) return true;
    return !!opts.shadows && isShadow([data[i], data[i + 1], data[i + 2]], bgc, tolerance);
  };
  const stack: number[] = [];
  const seed = (p: number) => {
    if (keep[p] && near(p)) {
      keep[p] = 0;
      stack.push(p);
    }
  };
  for (let x = 0; x < w; x++) {
    seed(x);
    seed((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    seed(y * w);
    seed(y * w + w - 1);
  }
  while (stack.length) {
    const p = stack.pop()!;
    const x = p % w;
    const y = (p - x) / w;
    if (x > 0) seed(p - 1);
    if (x < w - 1) seed(p + 1);
    if (y > 0) seed(p - w);
    if (y < h - 1) seed(p + w);
  }
  return keep;
}

/** หน้ากากจาก alpha (ภาพที่โปร่งใสอยู่แล้ว) */
export function alphaMask(img: Rgba, min = 24): Uint8Array {
  const m = new Uint8Array(img.width * img.height);
  for (let p = 0; p < m.length; p++) m[p] = img.data[p * 4 + 3] >= min ? 1 : 0;
  return m;
}

/** ขยายหน้ากาก r พิกเซล (ให้ชิ้นเล็กที่ห้อยใกล้ ๆ นับเป็นชิ้นเดียวกัน) */
export function dilate(mask: Uint8Array, w: number, h: number, r: number): Uint8Array {
  if (r <= 0) return mask;
  // แยกแนวนอน/แนวตั้ง (สี่เหลี่ยม) เร็วพอสำหรับภาพ ≤ 2000 px
  const tmp = new Uint8Array(mask.length);
  for (let y = 0; y < h; y++) {
    // กวาดซ้ายไปขวาและขวาไปซ้าย
    let last = -Infinity;
    for (let x = 0; x < w; x++) {
      if (mask[y * w + x]) last = x;
      if (x - last <= r) tmp[y * w + x] = 1;
    }
    last = Infinity;
    for (let x = w - 1; x >= 0; x--) {
      if (mask[y * w + x]) last = x;
      if (last - x <= r) tmp[y * w + x] = 1;
    }
  }
  const out = new Uint8Array(mask.length);
  for (let x = 0; x < w; x++) {
    let last = -Infinity;
    for (let y = 0; y < h; y++) {
      if (tmp[y * w + x]) last = y;
      if (y - last <= r) out[y * w + x] = 1;
    }
    last = Infinity;
    for (let y = h - 1; y >= 0; y--) {
      if (tmp[y * w + x]) last = y;
      if (last - y <= r) out[y * w + x] = 1;
    }
  }
  return out;
}

/** แยกชิ้นที่ติดกัน (connected components แบบ 8 ทิศ) คืนกรอบของแต่ละชิ้น เรียงบนลงล่าง ซ้ายไปขวา */
export function components(mask: Uint8Array, w: number, h: number, minArea = 1): Box[] {
  const label = new Int32Array(mask.length).fill(-1);
  const boxes: Box[] = [];
  const stack: number[] = [];
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || label[start] !== -1) continue;
    const id = boxes.length;
    let x0 = w;
    let y0 = h;
    let x1 = 0;
    let y1 = 0;
    let area = 0;
    label[start] = id;
    stack.push(start);
    while (stack.length) {
      const p = stack.pop()!;
      const x = p % w;
      const y = (p - x) / w;
      area++;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= w || (dx === 0 && dy === 0)) continue;
          const q = ny * w + nx;
          if (mask[q] && label[q] === -1) {
            label[q] = id;
            stack.push(q);
          }
        }
      }
    }
    boxes.push({ x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, area });
  }
  return boxes.filter((b) => b.area >= minArea).sort((a, b) => (Math.abs(a.y - b.y) > Math.min(a.h, b.h) / 2 ? a.y - b.y : a.x - b.x));
}

/**
 * แยกชิ้นจากรูปชีต: หน้ากาก → ขยายเล็กน้อยเพื่อรวมชิ้นที่ห้อยติดกัน → จับกลุ่ม → ตัดฝุ่น/ลายน้ำเล็ก ๆ ทิ้ง
 * คืนกรอบในพิกัดของภาพเดิม (ยังใช้หน้ากากเดิมตอนตัด ขอบจึงไม่บวม)
 */
export function findPieces(mask: Uint8Array, w: number, h: number, opts: { dilateR?: number; minFrac?: number; minSide?: number } = {}): Box[] {
  const r = opts.dilateR ?? Math.max(2, Math.round(Math.max(w, h) / 200));
  const minArea = Math.max(64, (opts.minFrac ?? 0.002) * w * h);
  const minSide = opts.minSide ?? 16;
  return components(dilate(mask, w, h, r), w, h, minArea).filter((b) => b.w >= minSide && b.h >= minSide);
}

/** ลายเซ็นภาพแบบ dHash 64 บิต (ใช้หาภาพซ้ำ) จากภาพย่อ 9×8 แบบเทา */
export function dHash(gray9x8: ArrayLike<number>): string {
  let bits = "";
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += gray9x8[y * 9 + x] < gray9x8[y * 9 + x + 1] ? "1" : "0";
  let hex = "";
  for (let i = 0; i < 64; i += 4) hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
  return hex;
}

export function hamming(a: string, b: string): number {
  let d = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    while (x) {
      d += x & 1;
      x >>= 1;
    }
  }
  return d + Math.abs(a.length - b.length) * 4;
}

/** ภาพซ้ำถ้าลายเซ็นต่างกันไม่เกิน 6 บิต */
export const isDuplicate = (a: string, b: string) => hamming(a, b) <= 6;

/**
 * เดาว่าพื้นหลังปูต่อกันเนียนไหม (ลายปู tile): เทียบขอบซ้ายกับขวา และบนกับล่าง
 * ค่าเฉลี่ยความต่างสีน้อย = ต่อกันได้
 */
export function seamScore(img: Rgba): number {
  const { data, width: w, height: h } = img;
  const diff = (a: number, b: number) => Math.abs(data[a] - data[b]) + Math.abs(data[a + 1] - data[b + 1]) + Math.abs(data[a + 2] - data[b + 2]);
  let sum = 0;
  let n = 0;
  for (let y = 0; y < h; y++) {
    sum += diff(y * w * 4, (y * w + w - 1) * 4);
    n++;
  }
  for (let x = 0; x < w; x++) {
    sum += diff(x * 4, ((h - 1) * w + x) * 4);
    n++;
  }
  return sum / n / 3;
}

export const looksTileable = (img: Rgba) => seamScore(img) < 18;

/** แยกสีชิ้นออกจากสีพื้นที่ผสมอยู่: c = a·fg + (1−a)·bg → fg */
export function unmix(c: readonly number[], bg: readonly number[], alpha: number): [number, number, number] {
  const a = Math.max(alpha, 1e-3);
  const f = (k: number) => Math.max(0, Math.min(255, Math.round(bg[k] + (c[k] - bg[k]) / a)));
  return [f(0), f(1), f(2)];
}

/**
 * ใส่ alpha ตามหน้ากาก และเกลี่ยขอบ (ภาพพื้นทึบ):
 * พิกเซลขอบชิ้น = สีชิ้น (เฉลี่ยพิกเซลข้างในใกล้ๆ) ผสมกับสีพื้น (เฉลี่ยพิกเซลพื้นใกล้ๆ รวมเงา)
 * หา alpha จากสัดส่วนการผสม แล้วถอดสีพื้นออก ขอบจึงไม่เป็นวงขาว/วงเทา
 * defringe = false (PNG โปร่งใสเดิม): คง alpha เดิม ตัดเฉพาะนอกหน้ากาก
 */
export function matteRgba(img: Rgba, mask: Uint8Array, defringe: boolean): Uint8ClampedArray {
  const { data, width: w, height: h } = img;
  const out = new Uint8ClampedArray(data);
  const isEdge = (p: number, x: number, y: number) =>
    (x > 0 && !mask[p - 1]) || (x < w - 1 && !mask[p + 1]) || (y > 0 && !mask[p - w]) || (y < h - 1 && !mask[p + w]);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const i = p * 4;
      if (!mask[p]) {
        out[i + 3] = 0;
        continue;
      }
      if (!defringe || !isEdge(p, x, y)) continue;
      const bgS = [0, 0, 0];
      const fgS = [0, 0, 0];
      let nb = 0;
      let nf = 0;
      for (let dy = -2; dy <= 2; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= h) continue;
        for (let dx = -2; dx <= 2; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= w || (!dx && !dy)) continue;
          const q = yy * w + xx;
          const j = q * 4;
          if (!mask[q]) {
            if (Math.abs(dx) > 1 || Math.abs(dy) > 1) continue; // พื้น: เอาเฉพาะติดกัน
            bgS[0] += data[j]; bgS[1] += data[j + 1]; bgS[2] += data[j + 2]; nb++;
          } else if (!isEdge(q, xx, yy)) {
            fgS[0] += data[j]; fgS[1] += data[j + 1]; fgS[2] += data[j + 2]; nf++;
          }
        }
      }
      const c = [data[i], data[i + 1], data[i + 2]];
      if (!nb || !nf) {
        out[i + 3] = Math.min(data[i + 3], 200);
        continue;
      }
      const bg = bgS.map((v) => v / nb);
      const fg = fgS.map((v) => v / nf);
      const d = [fg[0] - bg[0], fg[1] - bg[1], fg[2] - bg[2]];
      const dd = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
      if (dd < 24 * 24 * 3) {
        // ชิ้นกับพื้นสีใกล้กันเกินจะแยก: นุ่มขอบเฉยๆ
        out[i + 3] = Math.min(data[i + 3], 200);
        continue;
      }
      const t = ((c[0] - bg[0]) * d[0] + (c[1] - bg[1]) * d[1] + (c[2] - bg[2]) * d[2]) / dd;
      const a = Math.max(0.15, Math.min(1, t));
      const f = unmix(c, bg, a);
      out[i] = f[0];
      out[i + 1] = f[1];
      out[i + 2] = f[2];
      out[i + 3] = Math.round(a * data[i + 3]);
    }
  }
  return out;
}

export interface HoleOptions {
  /** ความไวเดียวกับตัดพื้น (รูใช้เกณฑ์เข้มกว่า: × 0.6) */
  tolerance?: number;
  /** รูต้องใหญ่อย่างน้อยกี่ส่วนของชิ้น (กันจุดแสงเล็ก ๆ) */
  minFrac?: number;
  /** รูใหญ่สุดกี่ส่วนของชิ้น (กันตัวสติ๊กเกอร์สีขาวที่มีเส้นขอบล้อม เช่น ก้อนเมฆ) */
  maxFrac?: number;
  /** สีในรูต้องเรียบ: ส่วนเบี่ยงเบนความสว่างไม่เกินนี้ (กันไฮไลต์ไล่เฉด) */
  maxStd?: number;
}

/**
 * ตัดรูตรงกลาง (โดนัท/รูกระดุม) หลังตัดพื้นจากขอบ: ก้อนสีพื้นที่ถูกชิ้นล้อมไว้ จึงเทสีจากขอบไม่ถึง
 * ตัดเฉพาะก้อนที่ (1) สีตรงกับสีพื้นแบบเข้ม (2) สีเรียบ (3) ใหญ่พอแต่ไม่ใหญ่เกิน 35% ของชิ้น
 * คืนหน้ากากใหม่ (ไม่แก้ของเดิม)
 */
export function removeHoles(img: Rgba, mask: Uint8Array, opts: HoleOptions = {}): Uint8Array {
  const { data, width: w, height: h } = img;
  const tol = (opts.tolerance ?? 32) * 0.6;
  const tol2 = tol * tol * 3;
  const minFrac = opts.minFrac ?? 0.002;
  const maxFrac = opts.maxFrac ?? 0.35;
  const maxStd = opts.maxStd ?? 12;
  const model = fitBackground(img);
  const out = new Uint8Array(mask);
  const n = w * h;

  // ชิ้น (กลุ่มพิกเซลที่เก็บ ติดกัน 4 ทิศ) → พื้นที่ของแต่ละชิ้น
  const piece = new Int32Array(n).fill(-1);
  const pieceArea: number[] = [];
  const stack: number[] = [];
  for (let s = 0; s < n; s++) {
    if (!mask[s] || piece[s] >= 0) continue;
    const id = pieceArea.length;
    let area = 0;
    piece[s] = id;
    stack.push(s);
    while (stack.length) {
      const p = stack.pop()!;
      area++;
      const x = p % w;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) {
        if (q >= 0 && q < n && mask[q] && piece[q] < 0) {
          piece[q] = id;
          stack.push(q);
        }
      }
    }
    pieceArea.push(area);
  }

  const near = (p: number) => {
    const i = p * 4;
    const x = p % w;
    const c = model(x, (p - x) / w);
    const dr = data[i] - c[0];
    const dg = data[i + 1] - c[1];
    const db = data[i + 2] - c[2];
    return dr * dr + dg * dg + db * db <= tol2;
  };
  const seen = new Uint8Array(n);
  for (let s = 0; s < n; s++) {
    if (!mask[s] || seen[s] || !near(s)) continue;
    // ก้อนสีพื้นที่อยู่ในชิ้น
    const region: number[] = [];
    let sum = 0;
    let sum2 = 0;
    seen[s] = 1;
    stack.push(s);
    while (stack.length) {
      const p = stack.pop()!;
      region.push(p);
      const i = p * 4;
      const l = luma(data[i], data[i + 1], data[i + 2]);
      sum += l;
      sum2 += l * l;
      const x = p % w;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) {
        if (q >= 0 && q < n && mask[q] && !seen[q] && near(q)) {
          seen[q] = 1;
          stack.push(q);
        }
      }
    }
    const area = pieceArea[piece[s]] ?? 0;
    const k = region.length;
    const std = Math.sqrt(Math.max(0, sum2 / k - (sum / k) ** 2));
    if (k >= Math.max(24, minFrac * area) && k <= maxFrac * area && std <= maxStd) for (const p of region) out[p] = 0;
  }
  return out;
}

/**
 * ไม้กายสิทธิ์ (หน้าต่างแก้ตัดพื้น): พิกเซลที่ติดกับจุดแตะ (4 ทิศ) และสีใกล้สีจุดแตะ
 * allow = พิกเซลที่ลามได้ (เช่น เฉพาะที่ยังเห็นอยู่ตอนลบ / เฉพาะที่โปร่งใสตอนคืน)
 */
export function wandRegion(img: Rgba, x: number, y: number, tolerance: number, allow: (p: number) => boolean): Uint8Array {
  const { data, width: w, height: h } = img;
  const n = w * h;
  const region = new Uint8Array(n);
  if (x < 0 || y < 0 || x >= w || y >= h) return region;
  const s = y * w + x;
  if (!allow(s)) return region;
  const seed = [data[s * 4], data[s * 4 + 1], data[s * 4 + 2]];
  const tol2 = tolerance * tolerance * 3;
  const ok = (p: number) => {
    const i = p * 4;
    const dr = data[i] - seed[0];
    const dg = data[i + 1] - seed[1];
    const db = data[i + 2] - seed[2];
    return dr * dr + dg * dg + db * db <= tol2;
  };
  const stack = [s];
  region[s] = 1;
  while (stack.length) {
    const p = stack.pop()!;
    const px = p % w;
    for (const q of [px > 0 ? p - 1 : -1, px < w - 1 ? p + 1 : -1, p - w, p + w]) {
      if (q >= 0 && q < n && !region[q] && allow(q) && ok(q)) {
        region[q] = 1;
        stack.push(q);
      }
    }
  }
  return region;
}

/**
 * สติ๊กเกอร์ที่ (น่าจะ) มีพื้นขาวค้างข้างใน: ก้อนสีขาวทึบ เรียบ ใหญ่ ≥ 2% ของชิ้น
 * ใช้ติดป้ายเตือนในคลัง (เดา · ตัวสติ๊กเกอร์ที่เป็นสีขาวจริงก็ติดป้ายได้)
 */
export function hasWhiteBlob(img: Rgba, minFrac = 0.02): boolean {
  const { data, width: w, height: h } = img;
  const n = w * h;
  let opaque = 0;
  for (let p = 0; p < n; p++) if (data[p * 4 + 3] > 200) opaque++;
  if (!opaque) return false;
  const white = (p: number) => data[p * 4 + 3] > 200 && data[p * 4] > 238 && data[p * 4 + 1] > 238 && data[p * 4 + 2] > 238;
  const seen = new Uint8Array(n);
  const stack: number[] = [];
  for (let s = 0; s < n; s++) {
    if (seen[s] || !white(s)) continue;
    let k = 0;
    seen[s] = 1;
    stack.push(s);
    while (stack.length) {
      const p = stack.pop()!;
      k++;
      const x = p % w;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) {
        if (q >= 0 && q < n && !seen[q] && white(q)) {
          seen[q] = 1;
          stack.push(q);
        }
      }
    }
    if (k >= minFrac * opaque) return true;
  }
  return false;
}
