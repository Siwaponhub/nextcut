/**
 * โมเดลบอร์ดแต่งรูป 4×6 นิ้ว (ส่วน B) ดู PHOTOBOOTH_PLAN.md ข้อ 9, 10, 18, 20
 *
 * หน่วยออกแบบ: 75 หน่วย = 1 นิ้ว (บอร์ดแนวตั้ง 300×450, แนวนอน 450×300)
 * ส่งออกที่สเกล 4 = 1200×1800 px (300 dpi)
 */
export type Orientation = "portrait" | "landscape";

export interface Size {
  w: number;
  h: number;
}

export interface Point {
  x: number;
  y: number;
}

/** ตำแหน่งกึ่งกลาง + สเกล + มุม (องศา) ใช้กับทุกชิ้นที่ลากได้ */
export interface Transform {
  x: number;
  y: number;
  s: number;
  rot: number;
}

import type { FrameStyle } from "./frames";

export type ItemKind = "sticker" | "polaroid" | "strip" | "frame" | "label" | "text" | "beads" | "paper";

interface ItemBase extends Transform {
  id: string;
  kind: ItemKind;
  /** ขนาดฐานก่อนสเกล (หน่วยออกแบบ) */
  w: number;
  h: number;
  /** แบบตัดแบ่ง: สำเนาที่ผูกกันทุกใบ (group = กลุ่ม, piece = ใบที่ชิ้นนี้อยู่) · PHOTOBOOTH_PLAN.md ข้อ 30 */
  link?: ItemLink;
  /** แบบตัดแบ่ง (ชิ้นที่ใส่ใบเดียว): ใบประจำตัว · ลากเลยเส้นตัดแค่หายไป ไม่ย้ายใบ */
  home?: number;
}

export interface ItemLink {
  group: string;
  piece: number;
}

export interface StickerItem extends ItemBase {
  kind: "sticker";
  assetId: string;
}

/** กรอบรูปที่ลากได้ (คอลลาจ) · photos = id รูปในเครื่อง (IndexedDB) ตามลำดับช่อง */
export interface FrameItem extends ItemBase {
  /** polaroid / strip = แบบเดิม · frame = แบบใหม่ตาม style (model/frames.ts) */
  kind: "polaroid" | "strip" | "frame";
  style?: FrameStyle;
  photos: (string | null)[];
  /** การเลื่อน/ซูมรูปในแต่ละช่อง (ไม่มี = กลางช่อง เต็มช่อง · บอร์ดเก่าไม่มีช่องนี้) */
  fits?: (PhotoFit | null)[];
  color: string;
}

export interface LabelItem extends ItemBase {
  kind: "label";
  text: string;
  fill: string;
  ink: string;
  /** id ฟอนต์ (ไม่มี = ฟอนต์เนื้อความเดิม · บอร์ดเก่า) */
  font?: string;
}

export interface TextItem extends ItemBase {
  kind: "text";
  /** ขึ้นบรรทัดด้วย \n (≤ 3 บรรทัด) */
  text: string;
  /** id ฟอนต์ */
  font: string;
  color: string;
  /** ขอบตัวอักษรสีเข้ม (บอร์ดเก่า · ใหม่ใช้ style) */
  outline?: boolean;
  /** ขนาดตัวอักษร (หน่วยออกแบบ) · ไม่มี = 0.72 × ความสูง (บอร์ดเก่า) */
  size?: number;
  /** สไตล์ลูกเล่น (ดู model/textStyle.ts) · ไม่มี = ตาม outline */
  style?: "plain" | "outline" | "sticker" | "pop" | "marker" | "glow";
  /** สีของลูกเล่นที่ตั้งเอง · ไม่มี = อัตโนมัติ */
  fx?: string;
  /** โค้ง -1..1 (บวก = โค้งขึ้น) · เฉพาะบรรทัดเดียว */
  curve?: number;
}

export interface BeadsItem extends ItemBase {
  kind: "beads";
  text: string;
}

export type PaperEdge = "straight" | "torn" | "wavy" | "round";
export interface TornSides {
  t: boolean;
  r: boolean;
  b: boolean;
  l: boolean;
}

/** กระดาษลายแปะซ้อน (ข้อ 18) · seed ทำให้รอยขาดคงที่ทุกครั้งที่วาด */
export interface PaperItem extends ItemBase {
  kind: "paper";
  bgId: string;
  edge: PaperEdge;
  tornSides: TornSides | "auto";
  seed: number;
}

export type Item = StickerItem | FrameItem | LabelItem | TextItem | BeadsItem | PaperItem;

/** การวางรูปในช่อง: เลื่อน (สัดส่วนของช่อง -0.5..0.5) + ซูม (≥1 = เต็มช่องแบบ cover) */
export interface PhotoFit {
  panX: number;
  panY: number;
  zoom: number;
  /** หมุนรูปในช่อง (องศา) · ไม่มี = 0 (บอร์ดเก่า) */
  rot?: number;
}

/** ช่องรูปที่มาจากแบบจัดรูป (ตำแหน่งตายตัวในแบบที่ล็อก) */
export interface PhotoSlot {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  photoId: string | null;
  fit: PhotoFit;
}

/** ข้อความในแบบ (ชื่อ/วันที่ใต้แถบรูป) แก้ข้อความได้ ย้ายไม่ได้ในแบบที่ล็อก */
export interface TextSlot {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  text: string;
  /** ขนาดตัวอักษร (หน่วยออกแบบ) */
  size: number;
}

/** เส้นตัด (ไม่พิมพ์ออกมา ใช้เตือนตอนแต่งและบอก NextCut) */
export interface CutLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface Board {
  layoutId: string;
  orientation: Orientation;
  /** id พื้นหลังทั้งบอร์ด (ชุดตั้งต้นหรือจากแพ็ก) */
  background: string;
  slots: PhotoSlot[];
  texts: TextSlot[];
  cuts: CutLine[];
  /** แบบที่ตัดแบ่ง: ช่องรูปและข้อความย้ายไม่ได้ */
  locked: boolean;
  /** ชิ้นอิสระ ลำดับ = ชั้น (ท้ายสุดอยู่บนสุด) */
  items: Item[];
  /** แบบตัดแบ่ง: ของใหม่สร้างสำเนาผูกกันในทุกใบ (ไม่มี = เปิด) */
  linkNew?: boolean;
}
