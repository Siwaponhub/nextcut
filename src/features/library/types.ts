import type { PaperEdge } from "@/features/booth/model/types";

/**
 * คลังของตกแต่งของร้าน (แพ็กเดียว · PHOTOBOOTH_PLAN.md ข้อ 15, 17, 18)
 * เก็บใน Firestore `library/{id}` · รูปเป็น data URL (WebP/PNG ≤ ~900 KB ต่อเอกสาร) ช่วงยังไม่ย้ายไปคอมที่บ้าน
 */
export type AssetType = "sticker" | "background";

export interface LibraryAsset {
  id: string;
  type: AssetType;
  name: string;
  /** หมวด (ชื่อโฟลเดอร์ตอนนำเข้า หรือที่ตั้งเอง) */
  category: string;
  /** data URL หรือ https (หลังย้ายไปคอมที่บ้าน) */
  src: string;
  /** ขนาดภาพ (พิกเซล) */
  w: number;
  h: number;
  /** พื้นหลัง: ปูลาย หรือเต็มบอร์ด */
  mode?: "tile" | "cover";
  /** พื้นหลังแบบปู: ขนาดลายหนึ่งชิ้น (หน่วยบอร์ด) */
  tile?: number;
  /** พื้นหลัง: ใช้เป็นพื้นหลังทั้งบอร์ด / ใช้เป็นกระดาษแปะ */
  asBoard?: boolean;
  asPaper?: boolean;
  /** ขอบตั้งต้นของกระดาษแปะ */
  edge?: PaperEdge;
  recommended: boolean;
  active: boolean;
  order: number;
  /** ลายเซ็นภาพ (หาภาพซ้ำ) */
  hash?: string;
  createdAt: number;
}

/** ค่าตั้งของคลังที่ลูกค้าอ่านได้ (`publicConfig/library`) */
export interface LibrarySettings {
  /** แบบจัดรูปที่ปิดไว้ */
  disabledLayouts: string[];
  /** ลำดับแท็บหมวดสติ๊กเกอร์ที่ลูกค้าเห็น (หมวดที่ไม่อยู่ในรายการต่อท้ายตามลำดับที่นำเข้า) */
  categoryOrder: string[];
  /** รูปตัวอย่างของแท็บหมวด (ชื่อหมวด → id สติ๊กเกอร์) · ไม่ตั้ง = ชิ้นแรกของหมวด */
  categoryCovers: Record<string, string>;
  /** ฟอนต์ที่ปิดไว้ (id ใน booth/model/fonts.ts) */
  disabledFonts: string[];
  /** หน้าตาแอปลูกค้า */
  theme: BoothTheme;
  /** ประเภทที่ปิดไว้: "photobooth" / "scrapbook" */
  disabledModes: string[];
}

export type BoothTheme = "cat" | "pastel";
export const THEMES: { id: BoothTheme; name: string; note: string }[] = [
  { id: "cat", name: "แมวส้ม", note: "ครีมนม ส้มแมว น้ำตาลเข้ม · ลายรอยเท้า" },
  { id: "pastel", name: "พาสเทลชมพู", note: "ชมพูหวาน · ลายจุด (แบบเดิม)" },
];

export const EMPTY_SETTINGS: LibrarySettings = { disabledLayouts: [], categoryOrder: [], categoryCovers: {}, disabledFonts: [], theme: "cat", disabledModes: [] };

/** เรียงหมวดตามที่ตั้งไว้ · หมวดที่ยังไม่ได้เรียงต่อท้ายตามลำดับเดิม · หมวดในรายการที่ไม่มีของแล้วตัดทิ้ง */
export function sortCategories(cats: string[], order: string[]): string[] {
  const set = new Set(cats);
  const head = order.filter((c, i) => set.has(c) && order.indexOf(c) === i);
  const seen = new Set(head);
  return [...head, ...cats.filter((c) => !seen.has(c))];
}

export const LIB_PREFIX = "lib:";
export const libId = (assetId: string) => (assetId.startsWith(LIB_PREFIX) ? assetId.slice(LIB_PREFIX.length) : null);
