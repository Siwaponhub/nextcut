import { createContext, useContext } from "react";

/**
 * สัญญาระหว่างส่วน A (ระบบ session / QR) กับส่วน B (แอปแต่งรูป) ดู PHOTOBOOTH_PLAN.md ข้อ 3
 * แอปแต่งรูปรู้จักแค่ interface นี้ ไม่ import Firestore หรือรู้เรื่อง token
 */
export type BoothSessionState = "active" | "closing" | "ended";

export interface BoothSession {
  /** ชื่อคิวที่พนักงานตั้ง เช่น "คิว 12" */
  label: string;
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
  /** ลูกค้ากด "ไม่บันทึก จบเลย" ตอนพนักงานขอปิด */
  finish(): void;
}

export const BoothSessionContext = createContext<BoothSession | null>(null);

/** อ่าน session ปัจจุบัน ใช้ได้เฉพาะใต้ provider (SessionGate จริง หรือ DevSessionProvider) */
export function useBoothSession(): BoothSession {
  const session = useContext(BoothSessionContext);
  if (!session) throw new Error("useBoothSession ต้องอยู่ใต้ BoothSessionContext provider");
  return session;
}
