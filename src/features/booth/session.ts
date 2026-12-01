import { createContext, useContext } from "react";

/**
 * สัญญาระหว่างส่วน A (ระบบ session / QR) กับส่วน B (แอปแต่งรูป) ดู PHOTOBOOTH_PLAN.md ข้อ 3
 * แอปแต่งรูปรู้จักแค่ interface นี้ ไม่ import Firestore หรือรู้เรื่อง token
 */
export type BoothSessionState = "active" | "closing" | "ended";

export interface BoothSession {
  /** ชื่อคิวที่พนักงานตั้ง เช่น "คิว 12" */
  label: string;
  /** ชื่อเล่นที่ลูกค้ากรอกตอนเริ่ม (ไม่บังคับ) */
  guestName?: string;
  /** เวลาสิ้นสุด (ms) ถ้าตั้งเวลาไว้ · null = ไม่มีกำหนด (ไม่แสดงเวลา) */
  endsAt: number | null;
  /** closing = พนักงานขอปิด ให้แสดงหน้าต่างให้บันทึก · ended = ล็อกแอป */
  state: BoothSessionState;
  /** แพ็กของตกแต่งของร้าน · null = ใช้ชุดตั้งต้นในแอปเท่านั้น */
  packId: string | null;
  /** กุญแจเก็บงานในเครื่อง (IndexedDB) แยกตาม session · ไม่ใช่ข้อมูลลับ */
  storageKey: string;
  /** ตรวจสิทธิ์ล่าสุดก่อนเซฟรูป */
  authorizeExport(): Promise<boolean>;
  /** แจ้งว่ามีงานที่ยังไม่ได้เซฟหรือไม่ (ส่วน A ส่งต่อไปหลังบ้านแบบหน่วงเวลา) */
  reportDirty(dirty: boolean): void;
  /** แจ้งว่าเซฟสำเร็จ (ถ้าอยู่ใน closing ส่วน A จะปิด session ให้) */
  reportSaved(): void;
  /** ลูกค้ากด "จบ" (หรือ "ไม่บันทึก จบเลย" ตอนพนักงานขอปิด) · ปิด session */
  finish(): void;
  /** แพ็ก (ข้อ 29): ทำได้กี่แบบ (null = ไม่จำกัด) · ปริ้นรวมกี่แผ่น · ราคาแผ่นที่เพิ่ม */
  plan: { designQuota: number | null; includedPrints: number; extraPrintPrice: number };
  /** แบบที่กด "เสร็จ" แล้ว (นับโควตา · พนักงานเพิ่มโควตาได้ ค่านี้อัปเดตสด) */
  designsDone: number;
  /** ส่งแบบให้ร้าน (JPEG data URL) · isNew = นับโควตา · totals = สรุปทั้ง session หลังส่ง */
  submitDesign(d: { id: string; jpeg: string; copies: number; isNew: boolean; totals: { designs: number; copies: number } }): Promise<void>;
  /** เปลี่ยนจำนวนแผ่นที่อยากปริ้นของแบบที่ส่งแล้ว */
  setCopies(id: string, copies: number, totals: { designs: number; copies: number }): Promise<void>;
}

export const BoothSessionContext = createContext<BoothSession | null>(null);

/** อ่าน session ปัจจุบัน ใช้ได้เฉพาะใต้ provider (SessionGate จริง หรือ DevSessionProvider) */
export function useBoothSession(): BoothSession {
  const session = useContext(BoothSessionContext);
  if (!session) throw new Error("useBoothSession ต้องอยู่ใต้ BoothSessionContext provider");
  return session;
}
