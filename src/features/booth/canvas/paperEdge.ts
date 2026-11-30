import type { PaperEdge, Point, TornSides } from "../model/types";

/** สุ่มแบบกำหนด seed (ขอบกระดาษต้องหน้าตาเดิมทุกครั้งที่วาด รวมถึงตอนส่งออก) */
export function seeded(seed: number): () => number {
  let s = Math.floor(Math.abs(seed)) % 2147483646 || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const ALL: TornSides = { t: true, r: true, b: true, l: true };

/**
 * จุดรอบขอบกระดาษในพิกัดของชิ้น (กึ่งกลาง 0,0) ตามแบบขอบ
 * - torn: ขอบขยุกขยิกเข้าด้านในสุ่ม 0..amp (เฉพาะด้านที่เลือก)
 * - wavy: คลื่นสม่ำเสมอ
 * - straight / round: สี่เหลี่ยม (มุมมนวาดแยกด้วย roundRect)
 */
export function edgePoints(w: number, h: number, edge: PaperEdge, sides: TornSides = ALL, amp = 4, seed = 1): Point[] {
  const x0 = -w / 2;
  const y0 = -h / 2;
  const x1 = w / 2;
  const y1 = h / 2;
  if (edge === "straight" || edge === "round") {
    return [
      { x: x0, y: y0 },
      { x: x1, y: y0 },
      { x: x1, y: y1 },
      { x: x0, y: y1 },
    ];
  }
  const rnd = seeded(seed);
  const side = (ax: number, ay: number, bx: number, by: number, nx: number, ny: number, on: boolean): Point[] => {
    const len = Math.hypot(bx - ax, by - ay);
    const n = Math.max(2, Math.round(len / 4.5));
    const pts: Point[] = [];
    for (let i = 0; i < n; i++) {
      const t = i / n;
      let o = 0;
      if (edge === "wavy") o = (Math.sin((t * len * Math.PI) / 7) * 0.5 + 0.5) * Math.min(3, amp);
      else if (on) o = rnd() * amp;
      pts.push({ x: ax + (bx - ax) * t + nx * o, y: ay + (by - ay) * t + ny * o });
    }
    return pts;
  };
  return [
    ...side(x0, y0, x1, y0, 0, 1, sides.t),
    ...side(x1, y0, x1, y1, -1, 0, sides.r),
    ...side(x1, y1, x0, y1, 0, -1, sides.b),
    ...side(x0, y1, x0, y0, 1, 0, sides.l),
  ];
}
