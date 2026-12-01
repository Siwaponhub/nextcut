import type { Board } from "./types";

/**
 * ชุดฟอนต์ที่ลูกค้าเลือกได้ (PHOTOBOOTH_PLAN.md ข้อ 24) · ทุกตัวจาก Google Fonts ใบอนุญาต OFL มีภาษาไทย
 * ฝังบนเว็บเราผ่าน next/font (src/app/booth/layout.tsx) ไม่โหลดล่วงหน้า · โหลดเมื่อใช้/เปิดดูในแผ่นเลือก
 * หลังร้านปิดบางตัวได้ (`publicConfig/library.disabledFonts`)
 */
export type FontGroup = "cute" | "bold" | "plain" | "script";

export interface FontDef {
  id: string;
  name: string;
  group: FontGroup;
  /** น้ำหนักที่ใช้วาด (ตัวที่ฝังไว้) */
  weight: number;
  /** ตัวแปร CSS ที่ next/font ใส่ชื่อตระกูลฟอนต์ไว้ */
  cssVar: string;
}

export const FONTS: FontDef[] = [
  { id: "Mali", name: "Mali", group: "cute", weight: 600, cssVar: "--font-booth-body" },
  { id: "Itim", name: "Itim", group: "cute", weight: 400, cssVar: "--font-f-itim" },
  { id: "Sriracha", name: "Sriracha", group: "cute", weight: 400, cssVar: "--font-f-sriracha" },
  { id: "Kodchasan", name: "Kodchasan", group: "cute", weight: 600, cssVar: "--font-f-kodchasan" },
  { id: "Charmonman", name: "Charmonman", group: "cute", weight: 700, cssVar: "--font-f-charmonman" },
  { id: "Mitr", name: "Mitr", group: "bold", weight: 500, cssVar: "--font-booth-head" },
  { id: "Kanit", name: "Kanit", group: "bold", weight: 600, cssVar: "--font-f-kanit" },
  { id: "Chonburi", name: "Chonburi", group: "bold", weight: 400, cssVar: "--font-f-chonburi" },
  { id: "Pattaya", name: "Pattaya", group: "bold", weight: 400, cssVar: "--font-f-pattaya" },
  { id: "Sarabun", name: "Sarabun", group: "plain", weight: 600, cssVar: "--font-f-sarabun" },
  { id: "Prompt", name: "Prompt", group: "plain", weight: 600, cssVar: "--font-f-prompt" },
  { id: "Charm", name: "Charm", group: "script", weight: 700, cssVar: "--font-f-charm" },
];

export const GROUP_NAME: Record<FontGroup, string> = { cute: "ลายมือ/น่ารัก", bold: "ตัวหนา", plain: "อ่านง่าย", script: "ลายมือหวัด" };

export const DEFAULT_TEXT_FONT = "Mali";
export const DEFAULT_LABEL_FONT = "Mitr";

export const fontDef = (id: string | undefined): FontDef | undefined => FONTS.find((f) => f.id === id);

/** ฟอนต์ที่เปิดให้ลูกค้า · ปิดหมดก็ยังเหลือ Mali (ฟอนต์ตั้งต้น) */
export function availableFonts(disabled: string[]): FontDef[] {
  const list = FONTS.filter((f) => !disabled.includes(f.id));
  return list.length ? list : FONTS.filter((f) => f.id === DEFAULT_TEXT_FONT);
}

/** id ฟอนต์ที่บอร์ดใช้ (ต้องโหลดก่อนวาด/ส่งออก) */
export function boardFontIds(board: Board): string[] {
  const ids = board.items.flatMap((it) => (it.kind === "text" || it.kind === "label") && it.font ? [it.font] : []);
  return [...new Set(ids)];
}
