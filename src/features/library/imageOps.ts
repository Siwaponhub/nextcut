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

/**
 * ตัดพื้นหลังแบบเติมสีจากขอบ: เริ่มจากทุกพิกเซลรอบขอบที่สีใกล้สีพื้น แล้วลามเฉพาะพิกเซลที่ติดกันและสีใกล้กัน
 * จึงไม่ลบสีขาวที่อยู่ "ข้างใน" สติ๊กเกอร์ (ไฮไลต์โครเมียม/แก้ว)
 * คืนหน้ากาก 1 = เก็บ (เป็นชิ้น), 0 = พื้นหลัง
 */
export function floodFillBackground(img: Rgba, tolerance = 32): Uint8Array {
  const { data, width: w, height: h } = img;
  const [br, bg, bb] = edgeColor(img);
  const keep = new Uint8Array(w * h).fill(1);
  const tol2 = tolerance * tolerance * 3;
  const near = (p: number) => {
    const i = p * 4;
    if (data[i + 3] < 16) return true;
    const dr = data[i] - br;
    const dg = data[i + 1] - bg;
    const db = data[i + 2] - bb;
    return dr * dr + dg * dg + db * db <= tol2;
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
