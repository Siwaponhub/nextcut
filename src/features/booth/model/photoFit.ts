import type { PhotoFit, Point, Size } from "./types";

/**
 * การวางรูปในช่องแบบ cover (เต็มช่องเสมอ ไม่มีขอบว่าง) + เลื่อน/ซูม/หมุนด้วยแพด
 * panX/panY = ระยะเลื่อนในแกนของรูป (หมุนตามรูป) เป็นสัดส่วนของขนาดรูปที่วาด · zoom ≥ 1 · rot = องศา
 * rot = 0 ให้ผลเหมือนเดิมทุกอย่าง (บอร์ดเก่าไม่มี rot)
 */
export const MAX_ZOOM = 4;
export const DEFAULT_FIT: PhotoFit = { panX: 0, panY: 0, zoom: 1 };
/** หมุนใกล้ 0° ภายในเท่านี้ = ดูดเข้าตรง */
export const ROT_SNAP = 3;

const rad = (deg: number) => (deg * Math.PI) / 180;

/** กรอบล้อมของช่องเมื่อมองในแกนของรูปที่หมุน θ */
function rotatedBox(slot: Size, rot: number): Size {
  const c = Math.abs(Math.cos(rad(rot)));
  const s = Math.abs(Math.sin(rad(rot)));
  return { w: slot.w * c + slot.h * s, h: slot.w * s + slot.h * c };
}

/** ขนาดรูปที่วาดในช่อง (หน่วยเดียวกับช่อง) · หมุนแล้วขยายให้คลุมช่องพอดี */
export function coverSize(slot: Size, img: Size, zoom: number, rot = 0): Size {
  const b = rotatedBox(slot, rot);
  const k = Math.max(b.w / img.w, b.h / img.h) * Math.max(1, zoom);
  return { w: img.w * k, h: img.h * k };
}

/** มุมให้อยู่ใน -180..180 และดูดเข้า 0 เมื่อใกล้ */
export function normRot(deg: number): number {
  const d = ((((deg + 180) % 360) + 360) % 360) - 180;
  return Math.abs(d) <= ROT_SNAP ? 0 : d;
}

/** จำกัดให้รูปคลุมช่องเต็มเสมอ (เลื่อนเกินขอบรูปไม่ได้) */
export function clampFit(fit: PhotoFit, slot: Size, img: Size): PhotoFit {
  const zoom = Math.min(MAX_ZOOM, Math.max(1, fit.zoom));
  const rot = normRot(fit.rot ?? 0);
  const d = coverSize(slot, img, zoom, rot);
  const b = rotatedBox(slot, rot);
  const mx = (d.w - b.w) / 2 / d.w;
  const my = (d.h - b.h) / 2 / d.h;
  const out: PhotoFit = { zoom, panX: Math.max(-mx, Math.min(mx, fit.panX)), panY: Math.max(-my, Math.min(my, fit.panY)) };
  if (rot) out.rot = rot;
  return out;
}

/** ตำแหน่งวาดรูปในช่อง: หมุนรอบกลางช่อง แล้วเลื่อนในแกนรูป (ใช้ทั้งบอร์ดและร่างในแพด) */
export function photoPlacement(slot: Size, img: Size, fit: PhotoFit): { w: number; h: number; ox: number; oy: number; angle: number } {
  const f = clampFit(fit, slot, img);
  const d = coverSize(slot, img, f.zoom, f.rot ?? 0);
  return { w: d.w, h: d.h, ox: f.panX * d.w, oy: f.panY * d.h, angle: rad(f.rot ?? 0) };
}

/** ท่าทางบนแพดสำหรับรูปในช่อง (นิ้วเดียว = เลื่อนรูป, สองนิ้ว = ซูม + หมุน + เลื่อน) */
export interface FitGesture {
  fit0: PhotoFit;
  ref: Point;
  two: boolean;
  d0: number;
  a0: number;
}

export function startFitGesture(fit: PhotoFit, pts: Point[]): FitGesture | null {
  if (!pts.length) return null;
  if (pts.length >= 2) {
    const [a, b] = pts;
    return {
      fit0: { ...fit },
      ref: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      two: true,
      d0: Math.hypot(b.x - a.x, b.y - a.y) || 1,
      a0: Math.atan2(b.y - a.y, b.x - a.x),
    };
  }
  return { fit0: { ...fit }, ref: { ...pts[0] }, two: false, d0: 1, a0: 0 };
}

/**
 * ค่าใหม่จากตำแหน่งนิ้ว · unitsPerPx = ขนาดช่อง (หน่วย) ต่อพิกเซลที่ลากบนแพด
 * ลากนิ้วไปขวา = รูปเลื่อนไปขวา (บนจอ แม้รูปหมุนอยู่)
 */
export function fitGesture(g: FitGesture, pts: Point[], slot: Size, img: Size, unitsPerPx: number): PhotoFit {
  if (!pts.length) return g.fit0;
  let p = pts[0];
  let zoom = g.fit0.zoom;
  let rot = g.fit0.rot ?? 0;
  if (g.two && pts.length >= 2) {
    const [a, b] = pts;
    p = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    zoom = (g.fit0.zoom * Math.hypot(b.x - a.x, b.y - a.y)) / g.d0;
    rot = rot + ((Math.atan2(b.y - a.y, b.x - a.x) - g.a0) * 180) / Math.PI;
  }
  const d = coverSize(slot, img, zoom, normRot(rot));
  // ระยะลากบนจอ → แกนของรูป (หมุนกลับ)
  const dx = (p.x - g.ref.x) * unitsPerPx;
  const dy = (p.y - g.ref.y) * unitsPerPx;
  const t = rad(g.fit0.rot ?? 0);
  const lx = dx * Math.cos(t) + dy * Math.sin(t);
  const ly = -dx * Math.sin(t) + dy * Math.cos(t);
  return clampFit({ zoom, rot, panX: g.fit0.panX + lx / d.w, panY: g.fit0.panY + ly / d.h }, slot, img);
}

/** ล้อเมาส์ = ซูมรูปในช่อง · Shift + ล้อ = หมุน */
export function wheelFit(fit: PhotoFit, deltaY: number, slot: Size, img: Size, rotate = false): PhotoFit {
  if (rotate) return clampFit({ ...fit, rot: (fit.rot ?? 0) + deltaY * 0.05 }, slot, img);
  return clampFit({ ...fit, zoom: fit.zoom * Math.exp(-deltaY * 0.0015) }, slot, img);
}
