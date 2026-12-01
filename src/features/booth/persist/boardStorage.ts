import { createStore, del, delMany, entries, get, getMany, set } from "idb-keyval";
import type { Board } from "../model/types";
import type { Design } from "../model/designs";
import { referencedPhotoIds } from "../model/board";

/**
 * เก็บงานของลูกค้าในเครื่อง (IndexedDB แยกฐานจาก NextCut) แยกตาม session
 * ปิดแท็บ / สลับไปส่ง LINE / รีเฟรช แล้วกลับมาเจองานเดิม
 *
 * กุญแจ: `<session>:board` → SavedBoard · `<session>:photo:<id>` → Blob
 */
/** ขั้นของลำดับหน้าจอ (เก็บไว้เพื่อเปิดกลับมาที่เดิม) */
export type FlowStep = "mode" | "layout" | "scrap" | "photos" | "edit" | "done";

export interface SavedBoard {
  v: 1;
  board: Board;
  layoutId: string;
  step?: FlowStep;
  /** แบบที่กำลังแก้ (null = แบบใหม่ที่ยังไม่เคยกดเสร็จ) */
  designId?: string | null;
  savedAt: number;
}

/** งานที่ไม่ได้แตะนานเกินนี้ถูกลบตอนเปิดแอปครั้งถัดไป (กันเครื่องลูกค้าเต็ม) */
export const KEEP_MS = 3 * 24 * 60 * 60_000;

let store: ReturnType<typeof createStore> | null = null;
function db() {
  store ??= createStore("nextcut-booth", "kv");
  return store;
}

const boardKey = (s: string) => `${s}:board`;
const photoKey = (s: string, id: string) => `${s}:photo:${id}`;

export async function loadBoard(session: string): Promise<SavedBoard | null> {
  const v = await get<SavedBoard>(boardKey(session), db());
  return v && v.v === 1 && v.board ? v : null;
}

export async function saveBoard(session: string, board: Board, layoutId: string, step: FlowStep = "edit", designId: string | null = null): Promise<void> {
  await set(boardKey(session), { v: 1, board, layoutId, step, designId, savedAt: Date.now() } satisfies SavedBoard, db());
}

const designsKey = (s: string) => `${s}:designs`;

/** แบบที่ทำเสร็จแล้วของ session (บอร์ด + รูปย่อ + จำนวนแผ่น) */
export async function loadDesigns(session: string): Promise<Design[]> {
  const v = await get<Design[]>(designsKey(session), db());
  return Array.isArray(v) ? v : [];
}

export async function saveDesigns(session: string, list: Design[]): Promise<void> {
  await set(designsKey(session), list, db());
}

export async function savePhoto(session: string, id: string, blob: Blob): Promise<void> {
  await set(photoKey(session, id), blob, db());
}

/** โหลดรูปที่บอร์ดใช้ (ข้ามรูปที่หาไม่เจอ เช่นรูปตัวอย่าง) */
export async function loadPhotoBlobs(session: string, ids: string[]): Promise<Map<string, Blob>> {
  const blobs = await getMany<Blob | undefined>(
    ids.map((id) => photoKey(session, id)),
    db(),
  );
  const out = new Map<string, Blob>();
  ids.forEach((id, i) => {
    const b = blobs[i];
    if (b instanceof Blob) out.set(id, b);
  });
  return out;
}

/** ลบรูปที่ไม่มีบอร์ดไหนใช้แล้ว (บอร์ดที่แก้อยู่ + ทุกแบบที่ทำเสร็จ) */
export async function prunePhotos(session: string, ...boards: Board[]): Promise<void> {
  const keep = new Set(boards.flatMap((b) => referencedPhotoIds(b)).map((id) => photoKey(session, id)));
  const prefix = `${session}:photo:`;
  const all = await entries<IDBValidKey, unknown>(db());
  const stale = all.map(([k]) => String(k)).filter((k) => k.startsWith(prefix) && !keep.has(k));
  if (stale.length) await delMany(stale, db());
}

/** ลบงานของ session อื่นที่เก่าเกิน KEEP_MS */
export async function pruneOldSessions(current: string, now = Date.now()): Promise<void> {
  const all = await entries<IDBValidKey, unknown>(db());
  const old = new Set<string>();
  for (const [k, v] of all) {
    const key = String(k);
    if (!key.endsWith(":board")) continue;
    const s = key.slice(0, -":board".length);
    const saved = v as Partial<SavedBoard>;
    if (s !== current && (!saved?.savedAt || now - saved.savedAt > KEEP_MS)) old.add(s);
  }
  if (!old.size) return;
  const doomed = all.map(([k]) => String(k)).filter((k) => old.has(k.split(":")[0]));
  await delMany(doomed, db());
}

/** ลบงานทั้งหมดของ session (เช่น เริ่มใหม่) */
export async function clearSession(session: string): Promise<void> {
  const all = await entries<IDBValidKey, unknown>(db());
  const mine = all.map(([k]) => String(k)).filter((k) => k.startsWith(`${session}:`));
  await Promise.all(mine.map((k) => del(k, db())));
}
