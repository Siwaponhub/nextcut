import { clampScale, wrapDeg } from "./board";
import type { Point, Transform } from "./types";

/**
 * คณิตของแพดควบคุม (PHOTOBOOTH_PLAN.md ข้อ 11)
 * - นิ้วเดียว: เลื่อนตามระยะที่ลาก (แบบทัชแพด ไม่กระโดดไปจุดที่แตะ)
 * - สองนิ้ว: บีบ/ถ่าง = สเกล, บิด = หมุน, เลื่อนจุดกึ่งกลาง = เลื่อน (พร้อมกัน)
 * เปลี่ยนจำนวนนิ้วระหว่างทาง ให้เริ่มท่าใหม่จากค่าปัจจุบัน จึงไม่กระโดด
 */
export interface Gesture {
  t0: Transform;
  /** จุดอ้างอิง: นิ้วเดียว = ตำแหน่งนิ้ว, สองนิ้ว = จุดกึ่งกลาง */
  ref: Point;
  two: boolean;
  d0: number;
  a0: number;
}

/** ความเร็วการเลื่อน: หน่วยบอร์ดต่อพิกเซลที่นิ้วลากบนแพด */
export const PAD_SPEED = { fine: 0.4, fast: 1.2 } as const;

const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

export function startGesture(t: Transform, pts: Point[]): Gesture | null {
  if (!pts.length) return null;
  if (pts.length >= 2) {
    const [a, b] = pts;
    return { t0: { ...t }, ref: mid(a, b), two: true, d0: Math.hypot(b.x - a.x, b.y - a.y) || 1, a0: Math.atan2(b.y - a.y, b.x - a.x) };
  }
  return { t0: { ...t }, ref: { ...pts[0] }, two: false, d0: 1, a0: 0 };
}

/** ค่าใหม่ของชิ้นจากตำแหน่งนิ้วปัจจุบัน · speed = หน่วยบอร์ดต่อพิกเซลของแพด */
export function gestureTransform(g: Gesture, pts: Point[], speed: number): Transform {
  if (!pts.length) return g.t0;
  let p = pts[0];
  let s = g.t0.s;
  let rot = g.t0.rot;
  if (g.two && pts.length >= 2) {
    const [a, b] = pts;
    p = mid(a, b);
    s = clampScale((g.t0.s * Math.hypot(b.x - a.x, b.y - a.y)) / g.d0);
    rot = wrapDeg(g.t0.rot + ((Math.atan2(b.y - a.y, b.x - a.x) - g.a0) * 180) / Math.PI);
  }
  return { x: g.t0.x + (p.x - g.ref.x) * speed, y: g.t0.y + (p.y - g.ref.y) * speed, s, rot };
}

/** ล้อเมาส์บนแพด (คอมพิวเตอร์): หมุนล้อ = ขยาย/ย่อ · Shift + ล้อ = หมุน */
export function wheelTransform(t: Transform, deltaY: number, shift: boolean): Transform {
  if (shift) return { ...t, rot: wrapDeg(t.rot + deltaY * 0.15) };
  return { ...t, s: clampScale(t.s * Math.exp(-deltaY * 0.0015)) };
}
