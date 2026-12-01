import {
  collection,
  deleteField,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type DocumentData,
  type DocumentSnapshot,
  type Timestamp,
} from "firebase/firestore";
import { describeError, ensureDeviceUser, firestore } from "@/lib/firebase/client";
import { cleanGuestName, DEFAULT_SHOP_CONFIG, LEGACY_PLAN, newToken, type SessionPlan, type SessionRecord, type ShopConfig } from "./model";

/** อ่าน/เขียน session, เครื่องของร้าน และรหัสร้านใน Firestore (กฎอยู่ใน firestore.rules) */

const ms = (v: unknown): number | undefined => (v && typeof (v as Timestamp).toMillis === "function" ? (v as Timestamp).toMillis() : undefined);

function toRecord(snap: DocumentSnapshot<DocumentData>): SessionRecord | null {
  if (!snap.exists()) return null;
  const d = snap.data({ serverTimestamps: "estimate" });
  const a = d.activity as Record<string, unknown> | undefined;
  return {
    token: snap.id,
    label: String(d.label ?? ""),
    guestName: typeof d.guestName === "string" && d.guestName ? d.guestName : undefined,
    status: d.status,
    durationMin: typeof d.durationMin === "number" ? d.durationMin : null,
    createdAt: ms(d.createdAt) ?? 0,
    openedAt: ms(d.openedAt),
    claimedBy: typeof d.claimedBy === "string" ? d.claimedBy : undefined,
    claimedAt: ms(d.claimedAt),
    activity: a ? { dirty: !!a.dirty, saves: Number(a.saves ?? 0), lastSavedAt: ms(a.lastSavedAt), lastActiveAt: ms(a.lastActiveAt) } : undefined,
    closeRequestedAt: ms(d.closeRequestedAt),
    closedAt: ms(d.closedAt),
    closedBy: typeof d.closedBy === "string" ? d.closedBy : undefined,
    plan: toPlan(d.plan),
    designsDone: typeof d.designsDone === "number" ? d.designsDone : 0,
    prints: d.prints && typeof d.prints === "object" ? { designs: Number(d.prints.designs ?? 0), copies: Number(d.prints.copies ?? 0) } : undefined,
    paidAt: ms(d.paidAt),
    printedAt: ms(d.printedAt),
  };
}

function toPlan(p: unknown): SessionPlan {
  if (!p || typeof p !== "object") return LEGACY_PLAN;
  const o = p as Record<string, unknown>;
  return {
    designQuota: typeof o.designQuota === "number" ? o.designQuota : null,
    includedPrints: typeof o.includedPrints === "number" ? o.includedPrints : 1,
    extraPrintPrice: typeof o.extraPrintPrice === "number" ? o.extraPrintPrice : 0,
  };
}

const sessionRef = (token: string) => doc(firestore(), "sessions", token);

export { describeError };

// ---------------- เครื่องของร้าน + รหัสร้าน ----------------

export type DeviceStatus = "needs-setup" | "needs-passcode" | "ready";

/** เครื่องนี้เข้าหลังร้านได้หรือยัง (ยังไม่ตั้งรหัสร้าน / ต้องกรอกรหัส / พร้อม) */
export async function checkDevice(): Promise<{ status: DeviceStatus; uid: string }> {
  const user = await ensureDeviceUser();
  const shop = await getDoc(doc(firestore(), "publicConfig", "shop"));
  if (!shop.exists()) return { status: "needs-setup", uid: user.uid };
  const device = await getDoc(doc(firestore(), "devices", user.uid));
  return { status: device.exists() ? "ready" : "needs-passcode", uid: user.uid };
}

/** ตั้งรหัสร้านครั้งแรก แล้วลงทะเบียนเครื่องนี้ไปพร้อมกัน */
export async function setupShop(passcode: string): Promise<void> {
  const user = await ensureDeviceUser();
  const db = firestore();
  const b = writeBatch(db);
  b.set(doc(db, "config", "admin"), { passcode, updatedAt: serverTimestamp() });
  b.set(doc(db, "publicConfig", "shop"), { hasPasscode: true });
  b.set(doc(db, "devices", user.uid), { passcode, createdAt: serverTimestamp() });
  await b.commit();
}

/** ลงทะเบียนเครื่องนี้ด้วยรหัสร้าน · รหัสผิด = permission-denied */
export async function registerDevice(passcode: string): Promise<void> {
  const user = await ensureDeviceUser();
  const db = firestore();
  const b = writeBatch(db);
  b.set(doc(db, "devices", user.uid), { passcode, createdAt: serverTimestamp() });
  await b.commit();
}

/** เปลี่ยนรหัสร้าน (เครื่องอื่นทุกเครื่องต้องกรอกรหัสใหม่) */
export async function changePasscode(passcode: string): Promise<void> {
  const user = await ensureDeviceUser();
  const db = firestore();
  const b = writeBatch(db);
  b.update(doc(db, "config", "admin"), { passcode, updatedAt: serverTimestamp() });
  b.set(doc(db, "devices", user.uid), { passcode, createdAt: serverTimestamp() });
  await b.commit();
}

/** ให้เครื่องนี้ออกจากหลังร้าน */
export async function forgetDevice(): Promise<void> {
  const user = await ensureDeviceUser();
  const b = writeBatch(firestore());
  b.delete(doc(firestore(), "devices", user.uid));
  await b.commit();
}

// ---------------- หลังร้าน: จัดการ session ----------------

/** ฟังรายการ session ล่าสุด 150 รายการแบบ realtime */
export function subscribeSessions(onData: (list: SessionRecord[]) => void, onError: (msg: string, code?: string) => void): () => void {
  const q = query(collection(firestore(), "sessions"), orderBy("createdAt", "desc"), limit(150));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => toRecord(d)).filter((s): s is SessionRecord => s !== null)),
    (e) => onError(describeError(e), (e as { code?: string }).code),
  );
}

export async function createSession(input: { label: string; durationMin: number | null; open: boolean; plan: SessionPlan }): Promise<string> {
  const user = await ensureDeviceUser();
  const token = newToken();
  const b = writeBatch(firestore());
  b.set(sessionRef(token), {
    label: input.label.trim().slice(0, 40),
    status: input.open ? "open" : "pending",
    durationMin: input.durationMin,
    plan: input.plan,
    designsDone: 0,
    createdAt: serverTimestamp(),
    createdBy: user.uid,
    ...(input.open ? { openedAt: serverTimestamp() } : {}),
  });
  await b.commit();
  return token;
}

export const openSession = (token: string) => updateDoc(sessionRef(token), { status: "open", openedAt: serverTimestamp() });
export const cancelSession = (token: string) => updateDoc(sessionRef(token), { status: "cancelled", closedAt: serverTimestamp() });

/** ปิดทันที */
export async function closeSession(token: string): Promise<void> {
  const user = await ensureDeviceUser();
  await updateDoc(sessionRef(token), { status: "closed", closedAt: serverTimestamp(), closedBy: user.uid });
}

/** ขอให้ลูกค้าบันทึกก่อนปิด (ลูกค้าเซฟเสร็จแล้ว session ปิดเอง) */
export const requestClose = (token: string) => updateDoc(sessionRef(token), { closeRequestedAt: serverTimestamp() });

/** ยกเลิกคำขอปิด */
export const cancelCloseRequest = (token: string) => updateDoc(sessionRef(token), { closeRequestedAt: deleteField() });

/**
 * ปล่อยเครื่องที่ผูกไว้ ให้ลูกค้าสแกนใหม่บนเครื่อง/แอปอื่นได้
 * (เช่นเปิดจากกล้อง iPhone หรือ LINE แล้วย้ายไป Safari ซึ่งนับเป็นคนละเครื่อง) · เวลาที่ตั้งไว้จะเริ่มนับใหม่ตอนสแกนใหม่
 */
export const releaseDevice = (token: string) =>
  updateDoc(sessionRef(token), { claimedBy: deleteField(), claimedAt: deleteField(), activity: deleteField(), closeRequestedAt: deleteField() });

/** พนักงานแก้/ลบชื่อเล่นของลูกค้า (ว่าง = ลบ) */
export function setGuestName(token: string, raw: string) {
  const name = cleanGuestName(raw);
  return updateDoc(sessionRef(token), { guestName: name ? name : deleteField() });
}

/** ต่อเวลา (เฉพาะ session ที่ตั้งเวลา) */
export const extendSession = (token: string, minutes: number) => updateDoc(sessionRef(token), { durationMin: increment(minutes) });

// ---------------- ฝั่งลูกค้า ----------------

/** อ่านจาก server เท่านั้น (ไม่ใช้ cache) เพื่อตัดสินสิทธิ์ครั้งแรก */
export async function fetchSession(token: string): Promise<SessionRecord | null> {
  return toRecord(await getDocFromServer(sessionRef(token)));
}

export function subscribeSession(token: string, onData: (s: SessionRecord | null, fromCache: boolean) => void, onError: (msg: string) => void): () => void {
  return onSnapshot(
    sessionRef(token),
    { includeMetadataChanges: true },
    (snap) => onData(toRecord(snap), snap.metadata.fromCache),
    (e) => onError(describeError(e)),
  );
}

/**
 * จองให้เครื่องนี้ · คืน false ถ้าโดนจองไปก่อน/ปิดไปแล้ว
 * เขียนครั้งเดียวไม่ต้องอ่านก่อน (เร็วกว่า transaction ~2–3 วิบนมือถือ): กฎ Firestore ยอมให้จองเฉพาะ
 * session ที่เปิดอยู่และยังไม่มีใครจอง สองเครื่องกดพร้อมกัน เครื่องที่สองจึงโดน permission-denied
 */
export async function claimSession(token: string, uid: string, guestName = ""): Promise<boolean> {
  const name = cleanGuestName(guestName);
  try {
    await updateDoc(sessionRef(token), { claimedBy: uid, claimedAt: serverTimestamp(), ...(name ? { guestName: name } : {}) });
    return true;
  } catch (e) {
    if ((e as { code?: string }).code === "permission-denied") return false;
    throw e;
  }
}

/** รายงานสถานะงาน (มีงานค้างไหม + เวลาใช้งานล่าสุด) */
export const reportActivity = (token: string, dirty: boolean, saves: number) =>
  updateDoc(sessionRef(token), { "activity.dirty": dirty, "activity.saves": saves, "activity.lastActiveAt": serverTimestamp() });

/** รายงานว่าเซฟแล้ว · ถ้าพนักงานขอปิดอยู่ ปิด session ไปพร้อมกัน */
export async function reportSaved(token: string, saves: number, closeNow: boolean): Promise<void> {
  const activity = {
    "activity.dirty": false,
    "activity.saves": saves,
    "activity.lastSavedAt": serverTimestamp(),
    "activity.lastActiveAt": serverTimestamp(),
  };
  if (closeNow) await updateDoc(sessionRef(token), { ...activity, status: "closed", closedAt: serverTimestamp(), closedBy: "customer" });
  else await updateDoc(sessionRef(token), activity);
}

/** ลูกค้ากด "ไม่บันทึก จบเลย" */
export const finishSession = (token: string) =>
  updateDoc(sessionRef(token), {
    "activity.dirty": false,
    "activity.lastActiveAt": serverTimestamp(),
    status: "closed",
    closedAt: serverTimestamp(),
    closedBy: "customer",
  });

// ---------------- รูปที่ลูกค้าส่งให้ร้าน (ข้อ 29) ----------------

const printRef = (token: string, id: string) => doc(firestore(), "sessions", token, "prints", id);

/** ส่งแบบ (JPEG) + อัปเดตสรุปใน session ในชุดเดียว · แบบใหม่นับโควตา */
export async function submitPrint(token: string, d: { id: string; jpeg: string; copies: number; isNew: boolean; totals: { designs: number; copies: number } }): Promise<void> {
  const b = writeBatch(firestore());
  b.set(
    printRef(token, d.id),
    { src: d.jpeg, copies: d.copies, updatedAt: serverTimestamp(), ...(d.isNew ? { createdAt: serverTimestamp() } : {}) },
    { merge: true },
  );
  b.update(sessionRef(token), {
    prints: d.totals,
    ...(d.isNew ? { designsDone: increment(1) } : {}),
    "activity.dirty": false,
    "activity.lastSavedAt": serverTimestamp(),
    "activity.lastActiveAt": serverTimestamp(),
  });
  await b.commit();
}

export async function setPrintCopies(token: string, id: string, copies: number, totals: { designs: number; copies: number }): Promise<void> {
  const b = writeBatch(firestore());
  b.update(printRef(token, id), { copies, updatedAt: serverTimestamp() });
  b.update(sessionRef(token), { prints: totals });
  await b.commit();
}

export interface PrintRecord {
  id: string;
  src: string;
  copies: number;
  createdAt: number;
  updatedAt: number;
}

/** หลังร้าน: รูปของ session แบบเรียลไทม์ (ใหม่สุดอยู่ท้าย) */
export function subscribePrints(token: string, onData: (l: PrintRecord[]) => void, onError: (msg: string) => void): () => void {
  return onSnapshot(
    query(collection(firestore(), "sessions", token, "prints"), orderBy("createdAt", "asc")),
    (snap) =>
      onData(
        snap.docs.map((x) => {
          const d = x.data({ serverTimestamps: "estimate" });
          return { id: x.id, src: String(d.src ?? ""), copies: Number(d.copies ?? 0), createdAt: ms(d.createdAt) ?? 0, updatedAt: ms(d.updatedAt) ?? 0 };
        }),
      ),
    (e) => onError(describeError(e)),
  );
}

/** พิมพ์แล้ว: ลบไฟล์รูป (เก็บสรุปไว้) แล้วบันทึกเวลา */
export async function markPrinted(token: string, ids: string[]): Promise<void> {
  const b = writeBatch(firestore());
  ids.forEach((id) => b.delete(printRef(token, id)));
  b.update(sessionRef(token), { printedAt: serverTimestamp() });
  await b.commit();
}

/** ลบรูปของ session ที่ปิดเกิน 3 วัน (หลังร้านเรียกตอนเปิดหน้า) */
export async function purgeOldPrints(sessions: SessionRecord[], now = Date.now()): Promise<number> {
  const old = sessions.filter((s) => (s.status === "closed" || s.status === "cancelled") && (s.prints?.designs ?? 0) > 0 && !s.printedAt && (s.closedAt ?? s.createdAt) < now - 3 * 24 * 60 * 60_000);
  let n = 0;
  for (const s of old) {
    const snap = await getDocs(collection(firestore(), "sessions", s.token, "prints"));
    if (!snap.size) continue;
    const b = writeBatch(firestore());
    snap.docs.forEach((d) => b.delete(d.ref));
    b.update(sessionRef(s.token), { printedAt: serverTimestamp() });
    await b.commit();
    n += snap.size;
  }
  return n;
}

// ---------------- แพ็ก / ราคา (ข้อ 29) ----------------

/** แพ็กสำเร็จรูป + ราคาปริ้นเพิ่ม (`config/shop` · อ่าน/เขียนได้เฉพาะเครื่องของร้าน) */
export function subscribeShopConfig(onData: (c: ShopConfig) => void): () => void {
  return onSnapshot(
    doc(firestore(), "config", "shop"),
    (snap) => {
      const d = snap.data();
      if (!d) return onData(DEFAULT_SHOP_CONFIG);
      const packages = Array.isArray(d.packages)
        ? (d.packages as Record<string, unknown>[]).map((p, i) => ({
            id: String(p.id ?? `p${i}`),
            name: String(p.name ?? ""),
            designQuota: typeof p.designQuota === "number" ? p.designQuota : null,
            includedPrints: typeof p.includedPrints === "number" ? p.includedPrints : 1,
          }))
        : DEFAULT_SHOP_CONFIG.packages;
      onData({ packages, extraPrintPrice: typeof d.extraPrintPrice === "number" ? d.extraPrintPrice : DEFAULT_SHOP_CONFIG.extraPrintPrice });
    },
    () => onData(DEFAULT_SHOP_CONFIG),
  );
}

export const saveShopConfig = (c: ShopConfig) => setDoc(doc(firestore(), "config", "shop"), { packages: c.packages.slice(0, 12), extraPrintPrice: c.extraPrintPrice });

/** เพิ่ม/ลดโควตาแบบของ session (ไม่ต่ำกว่าที่ลูกค้าทำไปแล้ว) */
export const setDesignQuota = (token: string, quota: number | null) => updateDoc(sessionRef(token), { "plan.designQuota": quota });
export const markPaid = (token: string) => updateDoc(sessionRef(token), { paidAt: serverTimestamp() });
