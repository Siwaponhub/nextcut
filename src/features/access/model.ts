/**
 * ตรรกะของ session ลูกค้า (ส่วน A) แบบฟังก์ชันล้วน ใช้ทั้งฝั่งลูกค้าและหลังร้าน และทดสอบได้โดยไม่ต้องต่อ Firestore
 * เวลาทุกช่องเป็นมิลลิวินาที (repo แปลงจาก Timestamp ให้)
 */

/** ค่าที่เก็บจริงในเอกสาร · in-use / closing / หมดเวลา คำนวณเอาจากช่องอื่น */
export type SessionStatus = "pending" | "open" | "closed" | "cancelled";

export interface SessionActivity {
  /** มีการแก้หลังเซฟครั้งล่าสุด */
  dirty: boolean;
  saves: number;
  lastSavedAt?: number;
  lastActiveAt?: number;
}

export interface SessionRecord {
  token: string;
  label: string;
  /** ชื่อเล่นที่ลูกค้ากรอกเองตอนกดเริ่ม (ไม่บังคับ) · พนักงานแก้/ลบได้ */
  guestName?: string;
  status: SessionStatus;
  /** null = ไม่มีกำหนดเวลา (ค่าตั้งต้น) · ถ้าตั้งไว้ เริ่มนับตอนลูกค้าสแกนครั้งแรก */
  durationMin: number | null;
  createdAt: number;
  openedAt?: number;
  /** uid (Anonymous Auth) ของมือถือเครื่องแรกที่สแกน */
  claimedBy?: string;
  claimedAt?: number;
  activity?: SessionActivity;
  /** พนักงานขอปิดตอนลูกค้ายังมีงานค้าง */
  closeRequestedAt?: number;
  closedAt?: number;
  /** uid เครื่องของร้าน หรือ 'customer' ถ้าลูกค้าปิดเองหลังเซฟ */
  closedBy?: string;
  /** แพ็กของ session (ข้อ 29): ทำได้กี่แบบ (null = ไม่จำกัด) · ปริ้นรวมกี่แผ่น · ราคาแผ่นที่เพิ่ม (บาท) */
  plan: SessionPlan;
  /** แบบที่ลูกค้ากด "เสร็จ" แล้ว (นับโควตา) */
  designsDone: number;
  /** สรุปรูปที่ส่งให้ร้าน: จำนวนแบบ และจำนวนแผ่นที่ลูกค้าเลือกปริ้นรวม */
  prints?: { designs: number; copies: number };
  /** พนักงานรับเงินส่วนเกินแล้ว / พิมพ์แล้ว */
  paidAt?: number;
  printedAt?: number;
}

export interface SessionPlan {
  designQuota: number | null;
  includedPrints: number;
  extraPrintPrice: number;
}

/** session เก่าที่ไม่มีแพ็ก: ไม่จำกัดแบบ ปริ้น 1 แผ่น ไม่มีราคาเพิ่ม */
export const LEGACY_PLAN: SessionPlan = { designQuota: null, includedPrints: 1, extraPrintPrice: 0 };

/** แพ็กสำเร็จรูปที่ร้านตั้งไว้ (ปุ่มลัดตอนเปิด session) */
export interface ShopPackage {
  id: string;
  name: string;
  designQuota: number | null;
  includedPrints: number;
}

export interface ShopConfig {
  packages: ShopPackage[];
  /** ราคาปริ้นเพิ่มต่อแผ่น (บาท) */
  extraPrintPrice: number;
}

export const DEFAULT_SHOP_CONFIG: ShopConfig = {
  packages: [
    { id: "p3", name: "3 แบบ · ปริ้น 1", designQuota: 3, includedPrints: 1 },
    { id: "p3x2", name: "3 แบบ · ปริ้น 2", designQuota: 3, includedPrints: 2 },
    { id: "pinf", name: "ไม่จำกัด · ปริ้น 2", designQuota: null, includedPrints: 2 },
  ],
  extraPrintPrice: 20,
};

/** โควตาที่เหลือ (null = ไม่จำกัด) */
export function quotaLeft(s: Pick<SessionRecord, "plan" | "designsDone">): number | null {
  return s.plan.designQuota === null ? null : Math.max(0, s.plan.designQuota - s.designsDone);
}

/** ยอดปริ้น: รวมในแพ็กกี่แผ่น เกินกี่แผ่น ต้องจ่ายเพิ่มเท่าไหร่ */
export function printBill(plan: SessionPlan, copies: number): { included: number; extra: number; owed: number } {
  const c = Math.max(0, Math.floor(copies));
  const included = Math.min(c, plan.includedPrints);
  const extra = c - included;
  return { included, extra, owed: extra * plan.extraPrintPrice };
}

/** ตรวจแพ็กที่กรอก: แบบ 1–50 หรือไม่จำกัด · ปริ้นรวม 0–20 · ราคา 0–9999 */
export function validPlan(p: SessionPlan): boolean {
  const intIn = (v: number, lo: number, hi: number) => Number.isInteger(v) && v >= lo && v <= hi;
  return (p.designQuota === null || intIn(p.designQuota, 1, 50)) && intIn(p.includedPrints, 0, 20) && intIn(p.extraPrintPrice, 0, 9999);
}

export type DenyReason = "not-found" | "not-open" | "claimed-by-other" | "ended" | "cancelled";

/** ผลการตรวจสิทธิ์ของเครื่องลูกค้า */
export type Access =
  | { kind: "ok"; state: "active" | "closing" | "ended"; endsAt: number | null }
  /** เปิดแล้ว ยังไม่มีใครจอง: ให้เครื่องนี้จองได้ */
  | { kind: "claim" }
  | { kind: "denied"; reason: DenyReason };

/** เวลาหมด session (ถ้าตั้งเวลาไว้และลูกค้าสแกนแล้ว) */
export function sessionEndsAt(s: SessionRecord): number | null {
  if (s.durationMin === null || s.claimedAt === undefined) return null;
  return s.claimedAt + s.durationMin * 60_000;
}

export function sessionAccess(s: SessionRecord | null, uid: string, now: number): Access {
  if (!s) return { kind: "denied", reason: "not-found" };
  if (s.status === "cancelled") return { kind: "denied", reason: "cancelled" };
  if (s.status === "pending") return { kind: "denied", reason: "not-open" };
  const mine = s.claimedBy === uid;
  if (s.status === "closed") return mine ? { kind: "ok", state: "ended", endsAt: sessionEndsAt(s) } : { kind: "denied", reason: "ended" };
  // status === "open"
  if (s.claimedBy === undefined) return { kind: "claim" };
  if (!mine) return { kind: "denied", reason: "claimed-by-other" };
  const endsAt = sessionEndsAt(s);
  if (endsAt !== null && now >= endsAt) return { kind: "ok", state: "ended", endsAt };
  return { kind: "ok", state: s.closeRequestedAt !== undefined ? "closing" : "active", endsAt };
}

/** กดปิดแล้วปิดได้ทันทีไหม: ยังไม่มีใครสแกน หรือเซฟงานล่าสุดแล้ว */
export function canCloseNow(s: SessionRecord): boolean {
  return s.claimedBy === undefined || !s.activity?.dirty;
}

/** สถานะที่หลังร้านแสดง */
export type AdminPhase = "pending" | "waiting-scan" | "in-use" | "closing" | "expired" | "closed" | "cancelled";

export interface AdminView {
  phase: AdminPhase;
  /** ยังเปิดอยู่ (pending / open) */
  live: boolean;
  /** เปิดนานผิดปกติ (เกิน 2 ชั่วโมงนับจากเปิด) */
  stale: boolean;
  /** ไม่มีการใช้งาน (นาที) ถ้าเกิน 10 นาที */
  idleMin: number | null;
  endsAt: number | null;
}

export const STALE_MS = 2 * 60 * 60_000;
const IDLE_MS = 10 * 60_000;

export function adminView(s: SessionRecord, now: number): AdminView {
  const endsAt = sessionEndsAt(s);
  let phase: AdminPhase;
  if (s.status === "cancelled") phase = "cancelled";
  else if (s.status === "closed") phase = "closed";
  else if (s.status === "pending") phase = "pending";
  else if (s.claimedBy === undefined) phase = "waiting-scan";
  else if (endsAt !== null && now >= endsAt) phase = "expired";
  else if (s.closeRequestedAt !== undefined) phase = "closing";
  else phase = "in-use";
  const live = s.status === "pending" || s.status === "open";
  const since = s.openedAt ?? s.createdAt;
  const lastActive = s.activity?.lastActiveAt ?? s.claimedAt;
  const idle = phase === "in-use" && lastActive !== undefined ? now - lastActive : 0;
  return {
    phase,
    live,
    stale: s.status === "open" && now - since > STALE_MS,
    idleMin: idle > IDLE_MS ? Math.floor(idle / 60_000) : null,
    endsAt,
  };
}

/** ชื่อเล่นยาวสุด (ตัวอักษรที่เห็น ไม่ใช่ code unit: สระ/วรรณยุกต์ไทยนับรวมกับพยัญชนะ) */
export const GUEST_NAME_MAX = 20;

/** ทำความสะอาดชื่อเล่น: ตัดอักขระควบคุม ยุบช่องว่าง ตัดให้ไม่เกิน GUEST_NAME_MAX ตัว */
export function cleanGuestName(raw: string): string {
  const t = raw.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, "").replace(/\s+/g, " ").trim();
  const seg = new Intl.Segmenter("th", { granularity: "grapheme" });
  return Array.from(seg.segment(t), (x) => x.segment).slice(0, GUEST_NAME_MAX).join("").trim();
}

/** ชื่อที่แสดงในหลังร้าน: "คิว 3 · มายด์" */
export function displayName(x: Pick<SessionRecord, "label" | "guestName">): string {
  return x.guestName ? `${x.label} · ${x.guestName}` : x.label;
}

/** ชื่อคิวถัดไป: "คิว N" โดย N มากกว่าเลขคิวที่มากที่สุดของวันนี้ 1 */
export function nextLabel(sessions: SessionRecord[]): string {
  const max = sessions.reduce((m, s) => {
    const n = /^คิว\s*(\d+)$/.exec(s.label.trim());
    return n ? Math.max(m, Number(n[1])) : m;
  }, 0);
  return `คิว ${max + 1}`;
}

const TOKEN_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

/** token ของ session 24 ตัว (สุ่มด้วย crypto) ใช้เป็น id เอกสารและอยู่ใน QR · เดาไม่ได้ */
export function newToken(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  const bytes = random(24);
  let out = "";
  for (const b of bytes) out += TOKEN_CHARS[b % TOKEN_CHARS.length];
  return out;
}

/** token ที่ถูกรูปแบบ (กันค่าแปลก ๆ จาก URL ก่อนส่งไป Firestore) */
export function isValidToken(t: string | null | undefined): t is string {
  return !!t && /^[A-Za-z0-9]{16,40}$/.test(t);
}

/** "เหลือ 4:05" / "18 นาที" / "2 ชม. 10 นาที" */
export function formatDuration(ms: number): string {
  const min = Math.max(0, Math.floor(ms / 60_000));
  if (min < 60) return `${min} นาที`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} ชม. ${m} นาที` : `${h} ชม.`;
}

export function formatClock(ms: number): string {
  const sec = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}
