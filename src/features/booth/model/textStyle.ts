import type { TextItem } from "./types";

/**
 * สไตล์ข้อความ (แทนป้าย/ลูกปัด): ตัวอักษรแต่งด้วยลูกเล่นของฟอนต์ล้วน ๆ
 * plain ธรรมดา · outline ขอบเข้ม · sticker ขอบขาวหนา+เงา (ไดคัท) · pop เงานูน · marker ปากกาเน้น · glow เรืองแสง
 */
export type TextStyle = "plain" | "outline" | "sticker" | "pop" | "marker" | "glow";

export const TEXT_STYLES: { id: TextStyle; name: string }[] = [
  { id: "plain", name: "ธรรมดา" },
  { id: "outline", name: "ขอบเข้ม" },
  { id: "sticker", name: "สติ๊กเกอร์" },
  { id: "pop", name: "เงานูน" },
  { id: "marker", name: "ปากกาเน้น" },
  { id: "glow", name: "เรืองแสง" },
];

const INK = "#4A2B37";

/** สไตล์ของชิ้น (บอร์ดเก่า: outline true/ไม่มี = ขอบเข้ม · false = ธรรมดา) */
export function textStyle(it: Pick<TextItem, "style" | "outline">): TextStyle {
  if (it.style) return it.style;
  return it.outline === false ? "plain" : "outline";
}

/** ความสว่าง 0–1 ของสี #rrggbb */
export function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 0.5;
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/** ทำให้สีเข้มขึ้น (k = 0–1) */
export function darken(hex: string, k: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return INK;
  const n = parseInt(m[1], 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v * (1 - k)));
  return `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

/** สีของลูกเล่นแบบอัตโนมัติ: ตัดกับสีตัวอักษรเสมอ */
export function autoFx(style: TextStyle, color: string): string {
  const light = luminance(color) > 0.6;
  switch (style) {
    case "outline":
      return light ? INK : "#FFFFFF";
    case "sticker":
      return luminance(color) > 0.92 ? INK : "#FFFFFF";
    case "pop":
      return light ? INK : darken(color, 0.45);
    case "marker":
      return light ? "#FF8FB1" : "#FFE27A";
    case "glow":
      return light ? "#FFB3CF" : color;
    default:
      return INK;
  }
}

/** สีลูกเล่นที่ใช้จริง (ตั้งเอง > อัตโนมัติ) */
export const fxColor = (it: Pick<TextItem, "style" | "outline" | "fx" | "color">) => it.fx ?? autoFx(textStyle(it), it.color);

/** ระยะเผื่อรอบตัวอักษรตามสไตล์ (เท่าของขนาดตัวอักษร) */
export function stylePad(style: TextStyle): number {
  return style === "sticker" || style === "glow" ? 0.45 : style === "pop" ? 0.3 : 0.25;
}

/** มุมโค้งรวม (เรเดียน) จากค่า curve -1..1 · บวก = โค้งขึ้น (สายรุ้ง) */
export const MAX_ARC = Math.PI * 0.9;
export const arcAngle = (curve: number) => Math.max(-1, Math.min(1, curve)) * MAX_ARC;

/** ข้อความโค้งได้เฉพาะบรรทัดเดียว */
export const canCurve = (text: string) => !text.includes("\n");

/** กล่องของข้อความโค้ง: ความกว้างคอร์ด + ความสูงส่วนโค้ง (W = ความยาวข้อความตามแนวโค้ง) */
export function arcBox(W: number, size: number, curve: number): { w: number; h: number; R: number; a: number } {
  const a = arcAngle(curve);
  if (Math.abs(a) < 0.01) return { w: W, h: size, R: Infinity, a: 0 };
  const R = W / Math.abs(a);
  const half = Math.min(Math.abs(a) / 2, Math.PI / 2);
  const chord = Math.abs(a) > Math.PI ? 2 * R : 2 * R * Math.sin(half);
  const sag = R * (1 - Math.cos(Math.abs(a) / 2));
  return { w: Math.max(chord, size), h: size + sag, R, a };
}
