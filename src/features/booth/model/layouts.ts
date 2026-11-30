import type { Orientation } from "./types";

/**
 * แบบจัดรูป 16 แบบบนกระดาษ 4×6 นิ้ว (PHOTOBOOTH_PLAN.md ข้อ 10) เก็บเป็นข้อมูลหน่วยนิ้ว
 * แปลงเป็นหน่วยออกแบบด้วย UNITS_PER_INCH ตอนสร้างบอร์ด · เพิ่มแบบใหม่ได้โดยไม่แก้ logic
 */
export const UNITS_PER_INCH = 75;
/** บอร์ด 4×6 นิ้ว */
export const PAPER_IN = { short: 4, long: 6 } as const;

export type LayoutGroup = "cut" | "single";

/** [x, y, w, h] หน่วยนิ้ว */
export type RectIn = [number, number, number, number];

export interface TextIn {
  rect: RectIn;
  text: string;
  /** ขนาดตัวอักษร (นิ้ว) */
  size: number;
}

export interface LayoutDef {
  id: string;
  name: string;
  /** คำอธิบายสั้นในหน้าเลือกแบบ */
  note: string;
  group: LayoutGroup;
  orientation: Orientation;
  cells: RectIn[];
  texts: TextIn[];
  /** เส้นตัด [x1, y1, x2, y2] หน่วยนิ้ว */
  cuts: [number, number, number, number][];
  /** แบบอิสระ: ไม่มีช่องตายตัว เริ่มจากชิ้นที่ลากได้ */
  free?: boolean;
}

/** แถวช่องรูปเรียงลงล่าง เริ่มที่ (x, y) */
function column(x: number, y: number, w: number, h: number, n: number, gap: number): RectIn[] {
  return Array.from({ length: n }, (_, i) => [x, y + i * (h + gap), w, h] as RectIn);
}
/** แถวช่องรูปเรียงไปทางขวา */
function row(x: number, y: number, w: number, h: number, n: number, gap: number): RectIn[] {
  return Array.from({ length: n }, (_, i) => [x + i * (w + gap), y, w, h] as RectIn);
}
function grid(x: number, y: number, w: number, h: number, cols: number, rows: number, gap: number): RectIn[] {
  return Array.from({ length: rows }, (_, r) => row(x, y + r * (h + gap), w, h, cols, gap)).flat();
}

const M = 0.12; // ขอบในแต่ละชิ้นที่ตัด
const G = 0.1; // ระยะห่างระหว่างช่อง

export const LAYOUTS: LayoutDef[] = [
  // ---------- ตัดแบ่งได้ ----------
  {
    id: "strips-2x4",
    name: "สองแถบ 4 ช่อง",
    note: "8 รูป · ได้ 2 แถบ 2×6 นิ้ว",
    group: "cut",
    orientation: "portrait",
    cells: [...column(M, M, 2 - 2 * M, 1.14, 4, G), ...column(2 + M, M, 2 - 2 * M, 1.14, 4, G)],
    texts: [
      { rect: [M, 5.12, 2 - 2 * M, 0.6], text: "our day ♡", size: 0.24 },
      { rect: [2 + M, 5.12, 2 - 2 * M, 0.6], text: "bff forever", size: 0.24 },
    ],
    cuts: [[2, 0, 2, 6]],
  },
  {
    id: "strips-2x3",
    name: "สองแถบ 3 ช่อง",
    note: "6 รูปใหญ่ขึ้น · ได้ 2 แถบ",
    group: "cut",
    orientation: "portrait",
    cells: [...column(M, M, 2 - 2 * M, 1.48, 3, G), ...column(2 + M, M, 2 - 2 * M, 1.48, 3, G)],
    texts: [
      { rect: [M, 4.86, 2 - 2 * M, 0.9], text: "our day ♡", size: 0.26 },
      { rect: [2 + M, 4.86, 2 - 2 * M, 0.9], text: "bff forever", size: 0.26 },
    ],
    cuts: [[2, 0, 2, 6]],
  },
  {
    id: "strips-3x3",
    name: "สามแถบ (แนวนอน)",
    note: "9 รูป · ได้ 3 แถบ 2×4 นิ้ว",
    group: "cut",
    orientation: "landscape",
    cells: [0, 2, 4].flatMap((x) => column(x + M, M, 2 - 2 * M, 1.0, 3, G)),
    texts: [0, 2, 4].map((x, i) => ({ rect: [x + M, 3.4, 2 - 2 * M, 0.48] as RectIn, text: ["มิ้นท์", "แพร", "ฟ้า"][i], size: 0.2 })),
    cuts: [
      [2, 0, 2, 4],
      [4, 0, 4, 4],
    ],
  },
  {
    id: "film-2x3",
    name: "แถบฟิล์มแนวนอน",
    note: "6 รูป · ได้ 2 แถบ 6×2 นิ้ว",
    group: "cut",
    orientation: "landscape",
    cells: [...row(0.5, 0.2, 1.6, 1.6, 3, G), ...row(0.5, 2.2, 1.6, 1.6, 3, G)],
    texts: [],
    cuts: [[0, 2, 6, 2]],
  },
  {
    id: "cards-2x2",
    name: "การ์ดจิ๋ว 4 ใบ",
    note: "4 รูป · ได้ 4 ใบ 2×3 นิ้ว",
    group: "cut",
    orientation: "portrait",
    cells: [
      [M, M, 2 - 2 * M, 2.25],
      [2 + M, M, 2 - 2 * M, 2.25],
      [M, 3 + M, 2 - 2 * M, 2.25],
      [2 + M, 3 + M, 2 - 2 * M, 2.25],
    ],
    texts: [
      { rect: [M, 2.42, 2 - 2 * M, 0.46], text: "♡", size: 0.2 },
      { rect: [2 + M, 2.42, 2 - 2 * M, 0.46], text: "♡", size: 0.2 },
      { rect: [M, 5.42, 2 - 2 * M, 0.46], text: "♡", size: 0.2 },
      { rect: [2 + M, 5.42, 2 - 2 * M, 0.46], text: "♡", size: 0.2 },
    ],
    cuts: [
      [2, 0, 2, 6],
      [0, 3, 4, 3],
    ],
  },
  {
    id: "polaroid-pair",
    name: "โพลารอยด์คู่",
    note: "2 รูป · ได้ 2 ใบ 3×4 นิ้ว",
    group: "cut",
    orientation: "landscape",
    cells: [
      [0.2, 0.2, 2.6, 2.7],
      [3.2, 0.2, 2.6, 2.7],
    ],
    texts: [
      { rect: [0.2, 3.1, 2.6, 0.7], text: "our day ♡", size: 0.26 },
      { rect: [3.2, 3.1, 2.6, 0.7], text: "bff ♡", size: 0.26 },
    ],
    cuts: [[3, 0, 3, 4]],
  },
  // ---------- ใบเดียว แนวตั้ง ----------
  {
    id: "grid-2x2",
    name: "ตาราง 2×2",
    note: "4 รูป + แถบชื่อ แบบฟิล์มเกาหลี",
    group: "single",
    orientation: "portrait",
    cells: grid(0.15, 0.15, 1.8, 2.35, 2, 2, G),
    texts: [{ rect: [0.15, 5.1, 3.7, 0.75], text: "our day ♡", size: 0.3 }],
    cuts: [],
  },
  {
    id: "grid-2x3",
    name: "ตาราง 2×3",
    note: "6 รูปเท่ากัน",
    group: "single",
    orientation: "portrait",
    cells: grid(0.15, 0.15, 1.8, 1.6, 2, 3, G),
    texts: [{ rect: [0.15, 5.25, 3.7, 0.6], text: "our day ♡", size: 0.28 }],
    cuts: [],
  },
  {
    id: "grid-2x4",
    name: "8 ช่องเล็ก",
    note: "8 รูป",
    group: "single",
    orientation: "portrait",
    cells: grid(0.15, 0.15, 1.8, 1.2, 2, 4, G),
    texts: [{ rect: [0.15, 5.4, 3.7, 0.45], text: "our day ♡", size: 0.24 }],
    cuts: [],
  },
  {
    id: "three-names",
    name: "3 รูป + ชื่อวันที่",
    note: "มีพื้นที่ข้อความ",
    group: "single",
    orientation: "portrait",
    cells: column(0.15, 0.15, 3.7, 1.42, 3, G),
    texts: [
      { rect: [0.15, 4.75, 3.7, 0.6], text: "ชื่อ & ชื่อ", size: 0.32 },
      { rect: [0.15, 5.35, 3.7, 0.45], text: "30.11.2026", size: 0.2 },
    ],
    cuts: [],
  },
  {
    id: "hero-3",
    name: "รูปใหญ่ + 3 รูปเล็ก",
    note: "รูปหลัก 1 + เล็ก 3",
    group: "single",
    orientation: "portrait",
    cells: [[0.15, 0.15, 3.7, 3.3], ...row(0.15, 3.55, 1.1667, 1.1667, 3, G)],
    texts: [{ rect: [0.15, 4.85, 3.7, 0.95], text: "our day ♡", size: 0.3 }],
    cuts: [],
  },
  {
    id: "polaroid-single",
    name: "โพลารอยด์ใบเดียว",
    note: "1 รูปใหญ่ ขอบล่างเขียนได้",
    group: "single",
    orientation: "portrait",
    cells: [[0.25, 0.25, 3.5, 4.1]],
    texts: [{ rect: [0.25, 4.6, 3.5, 1.1], text: "our day ♡", size: 0.36 }],
    cuts: [],
  },
  {
    id: "collage",
    name: "คอลลาจ",
    note: "วางชิ้นอิสระ",
    group: "single",
    orientation: "portrait",
    cells: [],
    texts: [],
    cuts: [],
    free: true,
  },
  // ---------- ใบเดียว แนวนอน ----------
  {
    id: "postcard",
    name: "โปสการ์ด",
    note: "1 รูปใหญ่ + ข้อความ",
    group: "single",
    orientation: "landscape",
    cells: [[0.2, 0.2, 5.6, 3.0]],
    texts: [{ rect: [0.2, 3.3, 5.6, 0.55], text: "our day ♡", size: 0.28 }],
    cuts: [],
  },
  {
    id: "three-across",
    name: "3 รูปเรียงนอน",
    note: "แบบ 3×1",
    group: "single",
    orientation: "landscape",
    cells: row(0.15, 0.15, 1.8333, 3.2, 3, G),
    texts: [{ rect: [0.15, 3.42, 5.7, 0.45], text: "our day ♡", size: 0.24 }],
    cuts: [],
  },
  {
    id: "pair",
    name: "2 รูปคู่",
    note: "แบบ 2×1",
    group: "single",
    orientation: "landscape",
    cells: row(0.15, 0.15, 2.8, 3.2, 2, G),
    texts: [{ rect: [0.15, 3.42, 5.7, 0.45], text: "our day ♡", size: 0.24 }],
    cuts: [],
  },
];

export function getLayout(id: string): LayoutDef {
  const l = LAYOUTS.find((x) => x.id === id);
  if (!l) throw new Error(`ไม่พบแบบ ${id}`);
  return l;
}

/** ขนาดกระดาษเป็นนิ้วตามแนว */
export function paperInches(o: Orientation): { w: number; h: number } {
  return o === "portrait" ? { w: PAPER_IN.short, h: PAPER_IN.long } : { w: PAPER_IN.long, h: PAPER_IN.short };
}
