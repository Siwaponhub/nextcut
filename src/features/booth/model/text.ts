/**
 * ข้อความที่ลูกค้าพิมพ์เอง (PHOTOBOOTH_PLAN.md ข้อ 24, 34): ขีดจำกัด ทำความสะอาด และขนาดกล่องตามข้อความ
 * ฟังก์ชันวัดความกว้างส่งเข้ามา (เบราว์เซอร์ใช้ canvas.measureText) จึงทดสอบได้ใน node
 */

import { arcBox, canCurve, stylePad, type TextStyle } from "./textStyle";

/** ไม่เกิน 60 ตัวอักษร 3 บรรทัด */
export const TEXT_LIMIT = 60;
export const TEXT_MAX_LINES = 3;

/**
 * แยกเป็นตัวอักษรที่ตาเห็น (grapheme): สระ/วรรณยุกต์ไทยติดกับพยัญชนะ อีโมจิเป็นตัวเดียว
 * ใช้นับขีดจำกัดและวางทีละตัวบนข้อความโค้ง
 */
export function graphemes(s: string): string[] {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    return [...new Intl.Segmenter("th", { granularity: "grapheme" }).segment(s)].map((x) => x.segment);
  }
  return [...s];
}

/** ตัดข้อความให้อยู่ในขีดจำกัด (นับตามตัวอักษรที่ตาเห็น) */
export function cleanText(raw: string): string {
  const s = raw.replace(/\r/g, "").split("\n").slice(0, TEXT_MAX_LINES).join("\n");
  return graphemes(s).slice(0, TEXT_LIMIT).join("");
}

/** วัดความกว้างของบรรทัดที่ขนาดตัวอักษร px (หน่วยออกแบบ) */
export type Measure = (line: string, px: number) => number;

/** ความสูงบรรทัด (เท่าของขนาดตัวอักษร) */
export const LINE_HEIGHT = 1.2;

/** ขนาดกล่องที่พอดีกับข้อความ (ไม่บีบตัวอักษร) · เผื่อลูกเล่นของสไตล์ · โค้ง = คอร์ด + ความสูงส่วนโค้ง */
export function textBox(text: string, cur: { h: number; size?: number; style?: TextStyle; curve?: number }, measure: Measure): { w: number; h: number } {
  const size = cur.size ?? cur.h * 0.72;
  // เผื่อลูกเล่น (ขอบ/เงา/แสง) และสระ/วรรณยุกต์ไทยด้านบน-ล่าง
  const pad = size * (0.25 + stylePad(cur.style ?? "outline"));
  if (cur.curve && canCurve(text)) {
    const box = arcBox(Math.max(measure(text, size), size), size * LINE_HEIGHT, cur.curve);
    return { w: box.w + pad * 2, h: box.h + pad * 2 };
  }
  const lines = text.split("\n");
  const widest = Math.max(...lines.map((l) => measure(l, size)), size);
  return { w: widest + pad * 2, h: lines.length * size * LINE_HEIGHT + pad * 2 };
}
