import type { BoothSessionState } from "./session";

/**
 * สถานะของ session ปลอมที่ใช้ตอนพัฒนา (ไม่ต่อ Firestore)
 * แยกเป็นฟังก์ชันล้วนเพื่อทดสอบลำดับ active → closing → ended ได้โดยไม่ต้องมีเบราว์เซอร์
 */
export interface DevSessionModel {
  label: string;
  state: BoothSessionState;
  /** null = ไม่มีกำหนดเวลา */
  endsAt: number | null;
  dirty: boolean;
  saves: number;
}

export type DevSessionAction =
  | { type: "dirty"; dirty: boolean }
  | { type: "saved" }
  | { type: "finish" }
  /** จำลองพนักงานในหลังบ้าน: ขอปิด / ปิดทันที / เปิดใหม่ / ตั้งเวลา */
  | { type: "staffClose" }
  | { type: "staffEnd" }
  | { type: "reopen" }
  | { type: "setTimer"; endsAt: number | null };

export function initialDevSession(label = "คิวทดสอบ"): DevSessionModel {
  return { label, state: "active", endsAt: null, dirty: false, saves: 0 };
}

export function devSessionReducer(s: DevSessionModel, a: DevSessionAction): DevSessionModel {
  switch (a.type) {
    case "dirty":
      return s.state === "ended" || s.dirty === a.dirty ? s : { ...s, dirty: a.dirty };
    case "saved": {
      if (s.state === "ended") return s;
      const next = { ...s, dirty: false, saves: s.saves + 1 };
      // พนักงานขอปิดไว้แล้ว: เซฟเสร็จ = ปิด session เอง
      return s.state === "closing" ? { ...next, state: "ended" } : next;
    }
    case "finish":
      // ลูกค้ากด "จบ" ได้ทุกเมื่อ (ข้อ 29)
      return s.state === "ended" ? s : { ...s, state: "ended" };
    case "staffClose":
      // ไม่มีงานค้าง → ปิดเลย · มีงานค้าง → ขอให้ลูกค้าบันทึกก่อน
      if (s.state !== "active") return s;
      return { ...s, state: s.dirty ? "closing" : "ended" };
    case "staffEnd":
      return { ...s, state: "ended" };
    case "reopen":
      return { ...initialDevSession(s.label), saves: s.saves };
    case "setTimer":
      return { ...s, endsAt: a.endsAt };
  }
}
