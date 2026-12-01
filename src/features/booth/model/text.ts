/**
 * ข้อความที่ลูกค้าพิมพ์เอง (PHOTOBOOTH_PLAN.md ข้อ 24): ขีดจำกัด ทำความสะอาด และขนาดกล่องตามข้อความ
 * ฟังก์ชันวัดความกว้างส่งเข้ามา (เบราว์เซอร์ใช้ canvas.measureText) จึงทดสอบได้ใน node
 */

import { arcBox, canCurve, stylePad, type TextStyle } from "./textStyle";

export type TextKind = "text" | "label" | "beads";

export const TEXT_LIMITS: Record<TextKind, number> = { text: 60, label: 24, beads: 12 };
export const TEXT_MAX_LINES = 3;

/** ลูกปัด: ตัวอักษร ตัวเลข ช่องว่าง และ ♡ ☆ ✿ เท่านั้น */
const BEAD_CHAR = /[\p{L}\p{M}\p{N} ♡☆✿]/u;

/**
 * แยกเป็นตัวอักษรที่ตาเห็น (grapheme): สระ/วรรณยุกต์ไทยติดกับพยัญชนะ อีโมจิเป็นตัวเดียว
 * ใช้นับขีดจำกัดและแบ่งเม็ดลูกปัด ("มิ้นท์" = 3 เม็ด ไม่ใช่ 6)
 */
export function graphemes(s: string): string[] {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    return [...new Intl.Segmenter("th", { granularity: "grapheme" }).segment(s)].map((x) => x.segment);
  }
  return [...s];
}

/** ตัดข้อความให้อยู่ในขีดจำกัด (นับตามตัวอักษรที่ตาเห็น) */
export function cleanText(kind: TextKind, raw: string): string {
  let s = raw.replace(/\r/g, "");
  if (kind === "text") {
    s = s.split("\n").slice(0, TEXT_MAX_LINES).join("\n");
  } else {
    s = s.replace(/\n+/g, " ");
  }
  let chars = graphemes(s);
  if (kind === "beads") chars = chars.filter((c) => [...c].every((u) => BEAD_CHAR.test(u)));
  return chars.slice(0, TEXT_LIMITS[kind]).join("");
}

/** วัดความกว้างของบรรทัดที่ขนาดตัวอักษร px (หน่วยออกแบบ) */
export type Measure = (line: string, px: number) => number;

/** ความสูงบรรทัดของข้อความอิสระ (เท่าของขนาดตัวอักษร) */
export const LINE_HEIGHT = 1.2;
/** ขนาดตัวอักษรของป้ายเทียบกับความสูงป้าย */
export const LABEL_TEXT = 0.36;

/** ขนาดกล่องที่พอดีกับข้อความ (ไม่บีบตัวอักษร) · h ของป้าย/ลูกปัดคงเดิม */
export function textBox(
  kind: TextKind,
  text: string,
  cur: { h: number; size?: number; style?: TextStyle; curve?: number },
  measure: Measure,
): { w: number; h: number } {
  if (kind === "text") {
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
  if (kind === "label") {
    return { w: Math.max(cur.h * 1.8, measure(text, cur.h * LABEL_TEXT) + cur.h * 0.9), h: cur.h };
  }
  return { w: Math.max(1, graphemes(text).length) * cur.h, h: cur.h };
}
