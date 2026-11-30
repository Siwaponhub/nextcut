import type { PhotoFit, Point, Size } from "./types";

/**
 * การวางรูปในช่องแบบ cover (เต็มช่องเสมอ ไม่มีขอบว่าง) + เลื่อน/ซูมด้วยแพด
 * panX/panY = ระยะเลื่อนเป็นสัดส่วนของขนาดรูปที่วาด · zoom ≥ 1
 */
export const MAX_ZOOM = 4;
export const DEFAULT_FIT: PhotoFit = { panX: 0, panY: 0, zoom: 1 };

/** ขนาดรูปที่วาดในช่อง (หน่วยเดียวกับช่อง) */
export function coverSize(slot: Size, img: Size, zoom: number): Size {
  const k = Math.max(slot.w / img.w, slot.h / img.h) * Math.max(1, zoom);
  return { w: img.w * k, h: img.h * k };
}

/** จำกัดให้รูปคลุมช่องเต็มเสมอ (เลื่อนเกินขอบรูปไม่ได้) */
export function clampFit(fit: PhotoFit, slot: Size, img: Size): PhotoFit {
  const zoom = Math.min(MAX_ZOOM, Math.max(1, fit.zoom));
  const d = coverSize(slot, img, zoom);
  const mx = (d.w - slot.w) / 2 / d.w;
  const my = (d.h - slot.h) / 2 / d.h;
  return { zoom, panX: Math.max(-mx, Math.min(mx, fit.panX)), panY: Math.max(-my, Math.min(my, fit.panY)) };
}

/** ท่าทางบนแพดสำหรับรูปในช่อง (นิ้วเดียว = เลื่อนรูป, สองนิ้ว = ซูม + เลื่อน) */
export interface FitGesture {
  fit0: PhotoFit;
  ref: Point;
  two: boolean;
  d0: number;
}

export function startFitGesture(fit: PhotoFit, pts: Point[]): FitGesture | null {
  if (!pts.length) return null;
  if (pts.length >= 2) {
    const [a, b] = pts;
    return { fit0: { ...fit }, ref: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, two: true, d0: Math.hypot(b.x - a.x, b.y - a.y) || 1 };
  }
  return { fit0: { ...fit }, ref: { ...pts[0] }, two: false, d0: 1 };
}

/**
 * ค่าใหม่จากตำแหน่งนิ้ว · unitsPerPx = ขนาดช่อง (หน่วย) ต่อพิกเซลที่ลากบนแพด
 * ลากนิ้วไปขวา = รูปเลื่อนไปขวา
 */
export function fitGesture(g: FitGesture, pts: Point[], slot: Size, img: Size, unitsPerPx: number): PhotoFit {
  if (!pts.length) return g.fit0;
  let p = pts[0];
  let zoom = g.fit0.zoom;
  if (g.two && pts.length >= 2) {
    const [a, b] = pts;
    p = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    zoom = (g.fit0.zoom * Math.hypot(b.x - a.x, b.y - a.y)) / g.d0;
  }
  const d = coverSize(slot, img, zoom);
  return clampFit(
    {
      zoom,
      panX: g.fit0.panX + ((p.x - g.ref.x) * unitsPerPx) / d.w,
      panY: g.fit0.panY + ((p.y - g.ref.y) * unitsPerPx) / d.h,
    },
    slot,
    img,
  );
}

/** ล้อเมาส์ = ซูมรูปในช่อง */
export function wheelFit(fit: PhotoFit, deltaY: number, slot: Size, img: Size): PhotoFit {
  return clampFit({ ...fit, zoom: fit.zoom * Math.exp(-deltaY * 0.0015) }, slot, img);
}
