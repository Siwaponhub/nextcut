import {
  collection,
  deleteField,
  doc,
  getDoc,
  getDocFromServer,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  writeBatch,
  type DocumentData,
  type DocumentSnapshot,
  type Timestamp,
} from "firebase/firestore";
import { describeError, ensureDeviceUser, firestore } from "@/lib/firebase/client";
import { newToken, type SessionRecord } from "./model";

/** อ่าน/เขียน session, เครื่องของร้าน และรหัสร้านใน Firestore (กฎอยู่ใน firestore.rules) */

const ms = (v: unknown): number | undefined => (v && typeof (v as Timestamp).toMillis === "function" ? (v as Timestamp).toMillis() : undefined);

function toRecord(snap: DocumentSnapshot<DocumentData>): SessionRecord | null {
  if (!snap.exists()) return null;
  const d = snap.data({ serverTimestamps: "estimate" });
  const a = d.activity as Record<string, unknown> | undefined;
  return {
    token: snap.id,
    label: String(d.label ?? ""),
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

export async function createSession(input: { label: string; durationMin: number | null; open: boolean }): Promise<string> {
  const user = await ensureDeviceUser();
  const token = newToken();
  const b = writeBatch(firestore());
  b.set(sessionRef(token), {
    label: input.label.trim().slice(0, 40),
    status: input.open ? "open" : "pending",
    durationMin: input.durationMin,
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

/** จองให้เครื่องนี้ (transaction กันสองเครื่องสแกนพร้อมกัน) · คืน false ถ้าโดนจองไปก่อน */
export async function claimSession(token: string, uid: string): Promise<boolean> {
  return runTransaction(firestore(), async (tx) => {
    const snap = await tx.get(sessionRef(token));
    const d = snap.data();
    if (!d || d.status !== "open" || d.claimedBy) return false;
    tx.update(sessionRef(token), { claimedBy: uid, claimedAt: serverTimestamp() });
    return true;
  });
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
