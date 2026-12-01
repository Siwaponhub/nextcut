import type { Page } from "@/types";
import { sheetSize } from "./constants";
import { createFrame, createPage } from "./layout";

/**
 * รับรูปจากหลังร้าน (session ลูกค้า) มาพิมพ์ใน NextCut (PHOTOBOOTH_PLAN.md ข้อ 29)
 * หลังร้านเก็บไฟล์รูปไว้ใน IndexedDB ของ NextCut (origin เดียวกัน) + รายการ handoff
 * แล้วเปิด NextCut · NextCut ตอนเปิดสร้างแผ่น 4×6 เต็มแผ่นตามจำนวนแผ่นของแต่ละรูป
 */
export interface HandoffItem {
  imageId: string;
  width: number;
  height: number;
  copies: number;
}

export const HANDOFF_PAPER = { wMm: 100, hMm: 150 };

/** แผ่น 4×6 รูปเต็มแผ่น (แนวตามรูป) ตามจำนวนแผ่นของแต่ละรูป */
export function handoffPages(items: HandoffItem[]): Page[] {
  const pages: Page[] = [];
  for (const it of items) {
    for (let i = 0; i < it.copies; i++) {
      const page = createPage(it.width > it.height ? "landscape" : "portrait", "#FFFFFF", HANDOFF_PAPER);
      const { w, h } = sheetSize(page);
      const frame = createFrame({ shape: "rect", wMm: w, hMm: h }, 0, 0);
      pages.push({ ...page, frames: [{ ...frame, imageId: it.imageId }] });
    }
  }
  return pages;
}

/** งานเดิมที่ยังว่างทั้งหมด (ไม่มีรูปในกรอบไหน) แทนที่ได้เลย ไม่ต้องต่อท้าย */
export function isBlankProject(pages: Page[] | null): boolean {
  return !pages || pages.every((p) => p.frames.every((f) => !f.imageId));
}
