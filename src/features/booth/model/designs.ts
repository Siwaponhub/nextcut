import type { Board } from "./types";

/**
 * แบบที่ลูกค้าทำเสร็จใน session นี้ (PHOTOBOOTH_PLAN.md ข้อ 29) · เก็บในเครื่องไว้แก้ต่อ/แสดงรูปย่อ
 * รูปเต็ม (JPEG) อยู่ที่ร้าน (Firestore) · ที่นี่เก็บแค่บอร์ด + รูปย่อเล็ก ๆ
 */
export interface Design {
  id: string;
  layoutId: string;
  board: Board;
  /** จำนวนแผ่นที่ลูกค้าอยากปริ้น (0–5 · 0 = ไม่ปริ้น) */
  copies: number;
  /** รูปย่อ (data URL ~160 px) */
  thumb: string;
  /** ส่งให้ร้านสำเร็จล่าสุดเมื่อไหร่ (null = ยังไม่สำเร็จ) */
  sentAt: number | null;
}

export const MAX_COPIES = 5;

export const clampCopies = (n: number) => Math.max(0, Math.min(MAX_COPIES, Math.round(n)));

/** เพิ่มหรือแทนที่ตาม id (คงลำดับเดิม · แบบใหม่ต่อท้าย) */
export function upsertDesign(list: Design[], d: Design): Design[] {
  const i = list.findIndex((x) => x.id === d.id);
  if (i < 0) return [...list, d];
  const next = list.slice();
  next[i] = d;
  return next;
}

/** สรุปที่ส่งให้หลังร้าน: จำนวนแบบที่ส่งแล้ว และจำนวนแผ่นรวมที่อยากปริ้น */
export function designTotals(list: Design[]): { designs: number; copies: number } {
  const sent = list.filter((d) => d.sentAt !== null);
  return { designs: sent.length, copies: sent.reduce((n, d) => n + d.copies, 0) };
}

/** ลำดับของแบบ (1, 2, …) สำหรับป้าย "แบบที่ k" · แบบใหม่ที่ยังไม่อยู่ในรายการ = ถัดจากตัวสุดท้าย */
export function designNumber(list: Design[], id: string | null): number {
  const i = id ? list.findIndex((d) => d.id === id) : -1;
  return i >= 0 ? i + 1 : list.length + 1;
}
