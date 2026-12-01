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

  // ผิวสีพื้นแบบโค้ง (ต่อช่องสี): a + b·x + c·y + d·x² + e·y² + f·xy · ตามพื้นไล่สี/ขอบมืดแบบวงกลม (vignette) ได้
  type Surface = number[][];
  const terms = (x: number, y: number) => [1, x, y, x * x, y * y, x * y];
  const flat = (): Surface => [0, 1, 2].map((k) => [med[k], 0, 0, 0, 0, 0]);
  /** แก้ A·c = b (กำจัดแบบเกาส์) · เอกฐาน = null */
  const solve = (A: number[][], b: number[]): number[] | null => {
    const m = A.length;
    const M = A.map((row, r) => [...row, b[r]]);
    for (let c = 0; c < m; c++) {
      let piv = c;
      for (let r = c + 1; r < m; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
      if (Math.abs(M[piv][c]) < 1e-9) return null;
      [M[c], M[piv]] = [M[piv], M[c]];
      for (let r = 0; r < m; r++) {
        if (r === c) continue;
        const f = M[r][c] / M[c][c];
        for (let k = c; k <= m; k++) M[r][k] -= f * M[c][k];
      }
    }
    return M.map((row, r) => row[m] / row[r]);
  };
  const fit = (use: typeof pts, nTerms: number): Surface => {
    if (use.length < nTerms * 4) return flat();
    const A = Array.from({ length: nTerms }, () => new Array(nTerms).fill(0));
    const B = [0, 1, 2].map(() => new Array(nTerms).fill(0));
    for (const p of use) {
      const t = terms(p.x, p.y).slice(0, nTerms);
      for (let r = 0; r < nTerms; r++) {
        for (let c = 0; c < nTerms; c++) A[r][c] += t[r] * t[c];
        for (let k = 0; k < 3; k++) B[k][r] += t[r] * p.c[k];
      }
    }
    const out: Surface = [];
    for (let k = 0; k < 3; k++) {
      const sol = solve(A, B[k]);
      if (!sol) return flat();
      out.push([...sol, ...new Array(6 - nTerms).fill(0)]);
    }
    return out;
  };
  const at = (pl: Surface, x: number, y: number): [number, number, number] => {
    const t = terms(x, y);
    return [0, 1, 2].map((k) => pl[k].reduce((a, v, i) => a + v * t[i], 0)) as [number, number, number];
  };

  // รอบแรกระนาบ (ทนต่อชิ้นที่แตะขอบ) · รอบสองผิวโค้งจากจุดที่ใกล้ระนาบ
  let plane = fit(pts.filter((p) => dist2(p.c, med) <= 48 * 48 * 3), 3);
  plane = fit(pts.filter((p) => dist2(p.c, at(plane, p.x, p.y)) <= 24 * 24 * 3), 6);
  plane = fit(pts.filter((p) => dist2(p.c, at(plane, p.x, p.y)) <= 16 * 16 * 3), 6);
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
  // พื้นที่สว่าง/มืดไม่เท่ากันมาก (แสงกลางภาพ · ขอบมืด) ที่ผิวโค้งตามไม่ทัน: ลามต่อได้ถ้าสีเปลี่ยนจากพิกเซลข้าง ๆ
  // ทีละนิด (พื้นไล่สีเนียน) และยังไม่ห่างสีพื้นเกิน 2.5 เท่า · ขอบชิ้นเปลี่ยนสีกระทันหันจึงเป็นกำแพง
  const step2 = Math.max(1.5, tolerance * 0.1) ** 2 * 3;
  const far2 = (tolerance * 2) ** 2 * 3;
  const smoothFrom = (p: number, q: number) => {
    const i = p * 4;
    const j = q * 4;
    if (data[j + 3] < 16) return true;
    const dr = data[i] - data[j];
    const dg = data[i + 1] - data[j + 1];
    const db = data[i + 2] - data[j + 2];
    if (dr * dr + dg * dg + db * db > step2) return false;
    const x = q % w;
    const c = model(x, (q - x) / w);
    const er = data[j] - c[0];
    const eg = data[j + 1] - c[1];
    const eb = data[j + 2] - c[2];
    return er * er + eg * eg + eb * eb <= far2;
  };
  const stack: number[] = [];
  const seed = (p: number, from = -1) => {
    if (keep[p] && (near(p) || (from >= 0 && smoothFrom(from, p)))) {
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
    if (x > 0) seed(p - 1, p);
    if (x < w - 1) seed(p + 1, p);
    if (y > 0) seed(p - w, p);
    if (y < h - 1) seed(p + w, p);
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

/**
 * ลายเซ็นภาพแบบ dHash จากภาพย่อแบบเทา (n+1)×n · n = 8 → 64 บิต (เดิม) · n = 16 → 256 บิต (ละเอียดพอแยกลูกปัด A/B/C)
 */
export function dHash(gray: ArrayLike<number>, n = 8): string {
  let bits = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) bits += gray[y * (n + 1) + x] < gray[y * (n + 1) + x + 1] ? "1" : "0";
  let hex = "";
  for (let i = 0; i < n * n; i += 4) hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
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

/**
 * ภาพซ้ำ: ลายเซ็น 256 บิตต่างกันไม่เกิน 20 บิต (~8%) · ลายเซ็นเก่า 64 บิตไม่เกิน 6 บิต
 * คนละขนาด (ของเก่าในคลัง vs นำเข้าใหม่) เทียบไม่ได้ = ไม่ถือว่าซ้ำ
 */
export function isDuplicate(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return hamming(a, b) <= (a.length >= 64 ? 20 : 6);
}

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

/** กัดขอบหน้ากาก r px (ตรงข้ามกับ dilate) */
export function erodeMask(mask: Uint8Array, w: number, h: number, r: number): Uint8Array {
  const inv = new Uint8Array(mask.length);
  for (let p = 0; p < mask.length; p++) inv[p] = mask[p] ? 0 : 1;
  const grown = dilate(inv, w, h, r);
  const out = new Uint8Array(mask.length);
  for (let p = 0; p < mask.length; p++) {
    const x = p % w;
    const y = (p - x) / w;
    // ขอบภาพนับเป็นพื้น
    out[p] = !grown[p] && x >= r && y >= r && x < w - r && y < h - r ? 1 : 0;
  }
  return out;
}

/**
 * ความไวตัดพื้นอัตโนมัติ: ดูว่าพื้นรอบขอบเรียบแค่ไหน (ส่วนต่างจากระนาบสีพื้น เปอร์เซ็นไทล์ 90)
 * พื้นเรียบ (ภาพดิจิทัล) ได้ค่าต่ำ ~6–12 จึงไม่ลบสีขาว/ขอบขาวของสติ๊กเกอร์บนพื้นเทาอ่อน
 * พื้นมีเกรน (รูปถ่าย) ได้ค่าสูงขึ้นเอง (ไม่เกิน 32)
 */
export function autoTolerance(img: Rgba): number {
  const { data, width: w, height: h } = img;
  const model = fitBackground(img);
  const d: number[] = [];
  const step = Math.max(1, Math.floor(Math.max(w, h) / 400));
  const add = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    if (data[i + 3] < 16) return;
    const c = model(x, y);
    d.push(Math.hypot(data[i] - c[0], data[i + 1] - c[1], data[i + 2] - c[2]));
  };
  for (let x = 0; x < w; x += step) {
    add(x, 0);
    add(x, h - 1);
  }
  for (let y = 0; y < h; y += step) {
    add(0, y);
    add(w - 1, y);
  }
  if (!d.length) return 32;
  d.sort((a, b) => a - b);
  // ชิ้นที่แตะขอบภาพ (เช่น ลายหยดเงินมุมบน) ทำให้ค่าสูงผิดปกติ: ใช้เปอร์เซ็นไทล์ 40 (พื้นจริงกินขอบส่วนใหญ่)
  const p = d[Math.floor(d.length * 0.4)];
  return Math.max(6, Math.min(32, Math.round(p * 3 + 6)));
}

/** ป้ายชิ้นของแต่ละพิกเซล + กรอบ (ผลของ segmentPieces) */
export interface Segmentation {
  boxes: Box[];
  /** ป้ายต่อพิกเซล: index ใน boxes · -1 = ไม่ใช่ชิ้น */
  labels: Int32Array;
}

/**
 * แยกชิ้นจากรูปชีต (แทน findPieces):
 * 1) กลุ่มที่ติดกัน 8 ทิศ · เศษเล็กที่อยู่ห่างชิ้นหลักไม่เกิน 12 px รวมเข้าชิ้นนั้น (หนวด/จุด) ไม่ต่อเป็นลูกโซ่
 * 2) ชิ้นที่แตะกันตรงคอคอด (ลูกปัดชิดกัน/สติ๊กเกอร์แตะกันนิดเดียว): กัดขอบแล้วได้แกน ≥ 2 ก้อนที่ใหญ่พอ → แบ่งตามแกนที่ใกล้สุด
 * 3) ป้ายต่อพิกเซล: ตัดชิ้นเฉพาะพิกเซลของตัวเอง กรอบซ้อนกันก็ไม่ติดส่วนของตัวข้าง ๆ
 */
export function segmentPieces(mask: Uint8Array, w: number, h: number, opts: { minFrac?: number; minSide?: number; attachPx?: number } = {}): Segmentation {
  const n = w * h;
  const minArea = Math.max(64, (opts.minFrac ?? 0.0015) * n);
  const minSide = opts.minSide ?? 16;
  const attach = opts.attachPx ?? 12;
  const labelOf = (m: Uint8Array): { lab: Int32Array; area: number[]; box: [number, number, number, number][] } => {
    const lab = new Int32Array(n).fill(-1);
    const area: number[] = [];
    const box: [number, number, number, number][] = [];
    const stack: number[] = [];
    for (let s = 0; s < n; s++) {
      if (!m[s] || lab[s] >= 0) continue;
      const id = area.length;
      let a = 0, x0 = w, y0 = h, x1 = 0, y1 = 0;
      lab[s] = id;
      stack.push(s);
      while (stack.length) {
        const p = stack.pop()!;
        const x = p % w;
        const y = (p - x) / w;
        a++;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= h) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= w) continue;
            const q = ny * w + nx;
            if (m[q] && lab[q] < 0) {
              lab[q] = id;
              stack.push(q);
            }
          }
        }
      }
      area.push(a);
      box.push([x0, y0, x1, y1]);
    }
    return { lab, area, box };
  };

  const base = labelOf(mask);
  const isMain = base.area.map((a) => a >= minArea);
  // เศษเล็ก → ชิ้นหลักที่กรอบห่างไม่เกิน attach px (ชิ้นแรกที่เจอ) · ไม่ใกล้ใคร = ทิ้ง
  const owner = base.area.map((_, i) => (isMain[i] ? i : -1));
  base.area.forEach((_, i) => {
    if (isMain[i]) return;
    const [x0, y0, x1, y1] = base.box[i];
    const j = base.box.findIndex((b, k) => isMain[k] && x0 <= b[2] + attach && x1 >= b[0] - attach && y0 <= b[3] + attach && y1 >= b[1] - attach);
    owner[i] = j;
  });

  // แยกตรงคอคอด: แกนจากการกัดขอบ
  const r = Math.max(3, Math.round(Math.max(w, h) / 220));
  const core = labelOf(erodeMask(mask, w, h, r));
  const coreOwner = new Map<number, number>();
  for (let p = 0; p < n; p++) {
    const c = core.lab[p];
    if (c >= 0 && !coreOwner.has(c)) coreOwner.set(c, base.lab[p]);
  }
  const final = new Int32Array(n).fill(-1);
  let next = 0;
  const pieceOf = new Map<number, number[]>(); // ชิ้นหลักเดิม → ป้ายใหม่ (มากกว่า 1 = ถูกแบ่ง)
  base.area.forEach((_, i) => {
    if (!isMain[i]) return;
    const cs = [...coreOwner.entries()].filter(([c, o]) => o === i && core.area[c] >= minArea * 0.3).map(([c]) => c);
    const total = cs.reduce((a, c) => a + core.area[c], 0);
    const big = cs.filter((c) => core.area[c] >= 0.15 * total);
    if (big.length < 2) {
      pieceOf.set(i, [next++]);
      return;
    }
    // แบ่ง: ลามจากแกนแต่ละก้อนพร้อมกัน (BFS หลายจุดเริ่ม) ภายในพิกเซลของชิ้นเดิม
    const start = next;
    const ids = big.map(() => next++);
    pieceOf.set(i, ids);
    const queue: number[] = [];
    for (let p = 0; p < n; p++) {
      const k = big.indexOf(core.lab[p]);
      if (k >= 0) {
        final[p] = ids[k];
        queue.push(p);
      }
    }
    for (let qi = 0; qi < queue.length; qi++) {
      const p = queue[qi];
      const x = p % w;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) {
        if (q >= 0 && q < n && final[q] < 0 && base.lab[q] === i) {
          final[q] = final[p];
          queue.push(q);
        }
      }
    }
    // ตรวจว่าเป็นคอคอดจริง: รอยต่อระหว่างส่วนต้องสั้นเมื่อเทียบกับขนาดส่วน (ลูกปัดชิดกัน = แตะนิดเดียว)
    // รอยต่อยาว (แผ่นซีดีถูกเงาสะท้อนแบ่งเป็นแฉก · ดาวเสาร์กับวงแหวน) = ชิ้นเดียวกัน ไม่แบ่ง
    const partArea = ids.map(() => 0);
    const contact = new Map<string, number>();
    for (const p of queue) {
      const a = final[p] - start;
      partArea[a]++;
      const x = p % w;
      for (const q of [x < w - 1 ? p + 1 : -1, p + w]) {
        if (q < 0 || q >= n || base.lab[q] !== i) continue;
        const b = final[q] - start;
        if (b === a || b < 0) continue;
        const k = a < b ? `${a}:${b}` : `${b}:${a}`;
        contact.set(k, (contact.get(k) ?? 0) + 1);
      }
    }
    const tooLong = [...contact.entries()].some(([k, c]) => {
      const [a, b] = k.split(":").map(Number);
      return c > 0.25 * Math.sqrt(Math.min(partArea[a], partArea[b]));
    });
    if (tooLong) {
      for (const p of queue) final[p] = start;
      pieceOf.set(i, [start]);
    }
  });
  // ชิ้นที่ไม่ถูกแบ่ง + เศษที่ผูกกับชิ้นหลัก
  for (let p = 0; p < n; p++) {
    if (final[p] >= 0 || base.lab[p] < 0) continue;
    const o = owner[base.lab[p]];
    if (o < 0) continue;
    const ids = pieceOf.get(o)!;
    if (ids.length === 1) final[p] = ids[0];
    else {
      // เศษของชิ้นที่ถูกแบ่ง: ให้ส่วนที่ใกล้ (ใช้ป้ายของพิกเซลชิ้นหลักที่ใกล้สุดแนวนอน/ตั้ง)
      final[p] = ids[0];
    }
  }
  // กรอบ
  const bx: [number, number, number, number, number][] = Array.from({ length: next }, () => [w, h, -1, -1, 0]);
  for (let p = 0; p < n; p++) {
    const id = final[p];
    if (id < 0) continue;
    const x = p % w;
    const y = (p - x) / w;
    const b = bx[id];
    if (x < b[0]) b[0] = x;
    if (y < b[1]) b[1] = y;
    if (x > b[2]) b[2] = x;
    if (y > b[3]) b[3] = y;
    b[4]++;
  }
  const keep = bx.map((b, id) => ({ id, box: { x: b[0], y: b[1], w: b[2] - b[0] + 1, h: b[3] - b[1] + 1, area: b[4] } })).filter((e) => e.box.area > 0 && e.box.w >= minSide && e.box.h >= minSide);
  keep.sort((a, b) => (Math.abs(a.box.y - b.box.y) > Math.min(a.box.h, b.box.h) / 2 ? a.box.y - b.box.y : a.box.x - b.box.x));
  const remap = new Int32Array(next).fill(-1);
  keep.forEach((e, i) => (remap[e.id] = i));
  const labels = new Int32Array(n).fill(-1);
  for (let p = 0; p < n; p++) if (final[p] >= 0) labels[p] = remap[final[p]];
  return { boxes: keep.map((e) => e.box), labels };
}
