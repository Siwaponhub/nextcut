import type { Size } from "./types";

/**
 * กรอบรูปแบบวาดในโค้ด (PHOTOBOOTH_PLAN.md ข้อ 23 Q5–Q6) · เปลี่ยนสีกรอบได้ทุกแบบ
 * ชิ้นชนิด "frame" + style · โพลารอยด์/แถบ 4 ช่องเดิมยังเป็นชนิดของตัวเอง (บอร์ดเก่าเปิดได้)
 */
export type FrameStyle = "instaxMini" | "instaxSquare" | "instaxWide" | "strip3" | "film" | "circle" | "heart" | "stamp" | "arch" | "taped";

/** รูปทรง (ใช้ทั้งตัวกรอบและช่องรูป) */
export type Shape = "rect" | "round" | "circle" | "heart" | "arch" | "stamp";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface FrameSpec {
  name: string;
  size: Size;
  /** สีกรอบตั้งต้น */
  color: string;
  body: Shape;
  cell: Shape;
  /** ช่องรูป (พิกัดในกรอบ มุมซ้ายบน = 0,0) ตามลำดับ photos */
  cells: (w: number, h: number) => Rect[];
  /** ของตกแต่งบนกรอบ */
  extra?: "sprockets" | "tape";
}

/** ช่องเดียวตามสัดส่วนขอบ (ซ้าย/ขวา, บน, ล่าง) ของกรอบ */
const inset = (side: number, top: number, bottom: number) => (w: number, h: number): Rect[] => [
  { x: w * side, y: h * top, w: w * (1 - 2 * side), h: h * (1 - top - bottom) },
];

/** ช่องเรียงแนวตั้ง n ช่อง */
const column =
  (n: number, side: number, top: number, bottom: number, gapK: number) =>
  (w: number, h: number): Rect[] => {
    const m = w * side;
    const gap = w * gapK;
    const y0 = h * top;
    const ch = (h - y0 - h * bottom - (n - 1) * gap) / n;
    return Array.from({ length: n }, (_, i) => ({ x: m, y: y0 + i * (ch + gap), w: w - 2 * m, h: ch }));
  };

export const FRAME_SPECS: Record<FrameStyle, FrameSpec> = {
  // Instax mini ฟิล์ม 54×86 มม. รูป 46×62 · ขอบล่างหนา
  instaxMini: { name: "Instax mini", size: { w: 63, h: 100 }, color: "#ffffff", body: "round", cell: "rect", cells: inset(4 / 54, 7 / 86, 17 / 86) },
  // Instax square ฟิล์ม 72×86 รูป 62×62
  instaxSquare: { name: "Instax square", size: { w: 84, h: 100 }, color: "#ffffff", body: "round", cell: "rect", cells: inset(5 / 72, 7 / 86, 17 / 86) },
  // Instax wide ฟิล์ม 108×86 รูป 99×62
  instaxWide: { name: "Instax wide", size: { w: 126, h: 100 }, color: "#ffffff", body: "round", cell: "rect", cells: inset(4.5 / 108, 7 / 86, 17 / 86) },
  strip3: { name: "แถบ 3 ช่อง", size: { w: 58, h: 112 }, color: "#ffffff", body: "rect", cell: "rect", cells: column(3, 0.09, 0.05, 0.12, 0.07) },
  film: { name: "ฟิล์มเนกาทีฟ", size: { w: 64, h: 150 }, color: "#2b2626", body: "rect", cell: "rect", cells: column(3, 0.2, 0.04, 0.04, 0.08), extra: "sprockets" },
  circle: { name: "วงกลม", size: { w: 90, h: 90 }, color: "#ffffff", body: "circle", cell: "circle", cells: inset(0.08, 0.08, 0.08) },
  heart: { name: "หัวใจ", size: { w: 96, h: 88 }, color: "#ffd1dc", body: "heart", cell: "heart", cells: (w, h) => [{ x: w * 0.1, y: h * 0.1, w: w * 0.8, h: h * 0.78 }] },
  stamp: { name: "แสตมป์", size: { w: 84, h: 100 }, color: "#ffffff", body: "stamp", cell: "rect", cells: inset(0.13, 0.11, 0.11) },
  arch: { name: "ทรงโค้ง", size: { w: 80, h: 104 }, color: "#ffffff", body: "arch", cell: "arch", cells: inset(0.08, 0.06, 0.08) },
  taped: { name: "รูปติดเทป", size: { w: 92, h: 74 }, color: "#ffffff", body: "rect", cell: "rect", cells: inset(0.045, 0.055, 0.055), extra: "tape" },
};

export const FRAME_STYLES = Object.keys(FRAME_SPECS) as FrameStyle[];

export const isFrameStyle = (v: unknown): v is FrameStyle => typeof v === "string" && v in FRAME_SPECS;

/** ทางเดินของรูปทรงในกรอบ (x, y, w, h) · ใช้ทั้งเติมสีตัวกรอบและตัดขอบรูป */
export function shapePath(ctx: CanvasPath, shape: Shape, x: number, y: number, w: number, h: number): void {
  switch (shape) {
    case "rect":
      ctx.rect(x, y, w, h);
      return;
    case "round": {
      const r = Math.min(w, h) * 0.04;
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
      return;
    }
    case "circle":
      ctx.moveTo(x + w, y + h / 2);
      ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      ctx.closePath();
      return;
    case "heart": {
      const X = (k: number) => x + w * k;
      const Y = (k: number) => y + h * k;
      ctx.moveTo(X(0.5), Y(0.17));
      ctx.bezierCurveTo(X(0.5), Y(0.12), X(0.43), Y(0), X(0.25), Y(0));
      ctx.bezierCurveTo(X(0), Y(0), X(0), Y(0.3), X(0), Y(0.32));
      ctx.bezierCurveTo(X(0), Y(0.55), X(0.2), Y(0.78), X(0.5), Y(1));
      ctx.bezierCurveTo(X(0.8), Y(0.78), X(1), Y(0.55), X(1), Y(0.32));
      ctx.bezierCurveTo(X(1), Y(0.3), X(1), Y(0), X(0.75), Y(0));
      ctx.bezierCurveTo(X(0.57), Y(0), X(0.5), Y(0.12), X(0.5), Y(0.17));
      ctx.closePath();
      return;
    }
    case "arch": {
      const r = w / 2;
      ctx.moveTo(x, y + h);
      ctx.lineTo(x, y + r);
      ctx.arc(x + r, y + r, r, Math.PI, 0);
      ctx.lineTo(x + w, y + h);
      ctx.closePath();
      return;
    }
    case "stamp": {
      // ขอบแสตมป์: รอยหยักครึ่งวงกลมกินเข้าไปในตัวกรอบรอบทุกด้าน
      const r = Math.min(w, h) * 0.035;
      const bites = (len: number) => Math.max(3, Math.floor(len / (r * 2.7)));
      const nx = bites(w);
      const ny = bites(h);
      ctx.moveTo(x, y);
      for (let i = 0; i < nx; i++) {
        const cx = x + (w * (i + 0.5)) / nx;
        ctx.lineTo(cx - r, y);
        ctx.arc(cx, y, r, Math.PI, 0, true);
      }
      ctx.lineTo(x + w, y);
      for (let i = 0; i < ny; i++) {
        const cy = y + (h * (i + 0.5)) / ny;
        ctx.lineTo(x + w, cy - r);
        ctx.arc(x + w, cy, r, -Math.PI / 2, Math.PI / 2, true);
      }
      ctx.lineTo(x + w, y + h);
      for (let i = 0; i < nx; i++) {
        const cx = x + w - (w * (i + 0.5)) / nx;
        ctx.lineTo(cx + r, y + h);
        ctx.arc(cx, y + h, r, 0, Math.PI, true);
      }
      ctx.lineTo(x, y + h);
      for (let i = 0; i < ny; i++) {
        const cy = y + h - (h * (i + 0.5)) / ny;
        ctx.lineTo(x, cy + r);
        ctx.arc(x, cy, r, Math.PI / 2, -Math.PI / 2, true);
      }
      ctx.closePath();
      return;
    }
  }
}
