import { collection, deleteDoc, doc, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where, writeBatch, type Timestamp } from "firebase/firestore";
import { describeError, ensureDeviceUser, firestore } from "@/lib/firebase/client";
import { EMPTY_SETTINGS, type LibraryAsset, type LibrarySettings } from "./types";

/** อ่าน/เขียนคลังของตกแต่งใน Firestore (กฎใน firestore.rules: ทุกคนอ่านได้ เขียนได้เฉพาะเครื่องของร้าน) */

function toAsset(id: string, d: Record<string, unknown>): LibraryAsset {
  return {
    id,
    type: d.type === "background" ? "background" : "sticker",
    name: String(d.name ?? ""),
    category: String(d.category ?? "ทั่วไป"),
    src: String(d.src ?? ""),
    w: Number(d.w ?? 0),
    h: Number(d.h ?? 0),
    mode: d.mode === "cover" ? "cover" : d.mode === "tile" ? "tile" : undefined,
    tile: typeof d.tile === "number" ? d.tile : undefined,
    asBoard: d.asBoard !== false,
    asPaper: d.asPaper === true,
    edge: (d.edge as LibraryAsset["edge"]) ?? "torn",
    recommended: d.recommended === true,
    active: d.active !== false,
    order: Number(d.order ?? 0),
    hash: typeof d.hash === "string" ? d.hash : undefined,
    createdAt: (d.createdAt as Timestamp | undefined)?.toMillis?.() ?? 0,
  };
}

const byOrder = (a: LibraryAsset, b: LibraryAsset) => a.order - b.order || a.createdAt - b.createdAt;

/** ฟังคลังแบบ realtime · onlyActive = ฝั่งลูกค้า (เห็นเฉพาะที่เปิดใช้) */
export function subscribeLibrary(onlyActive: boolean, onData: (list: LibraryAsset[]) => void, onError: (msg: string) => void): () => void {
  const col = collection(firestore(), "library");
  const q = onlyActive ? query(col, where("active", "==", true)) : col;
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => toAsset(d.id, d.data())).sort(byOrder)),
    (e) => onError(describeError(e)),
  );
}

/** อ่านแผนที่รูปตัวอย่างหมวด (เก็บเฉพาะค่าที่เป็นข้อความ) */
function covers(v: unknown): Record<string, string> {
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  return Object.fromEntries(Object.entries(v as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === "string"));
}

export function subscribeLibrarySettings(onData: (s: LibrarySettings) => void): () => void {
  return onSnapshot(
    doc(firestore(), "publicConfig", "library"),
    (snap) => {
      const d = snap.data() ?? {};
      const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x: unknown): x is string => typeof x === "string") : []);
      onData({
        disabledLayouts: strings(d.disabledLayouts),
        categoryOrder: strings(d.categoryOrder),
        categoryCovers: covers(d.categoryCovers),
        disabledFonts: strings(d.disabledFonts),
        theme: d.theme === "pastel" ? "pastel" : "cat",
        disabledModes: strings(d.disabledModes),
      });
    },
    () => onData(EMPTY_SETTINGS),
  );
}

export async function setDisabledLayouts(ids: string[]): Promise<void> {
  await setDoc(doc(firestore(), "publicConfig", "library"), { disabledLayouts: ids }, { merge: true });
}

export async function setDisabledModes(modes: string[]): Promise<void> {
  await setDoc(doc(firestore(), "publicConfig", "library"), { disabledModes: modes.slice(0, 2) }, { merge: true });
}

export async function setTheme(theme: LibrarySettings["theme"]): Promise<void> {
  await setDoc(doc(firestore(), "publicConfig", "library"), { theme }, { merge: true });
}

export async function setDisabledFonts(ids: string[]): Promise<void> {
  await setDoc(doc(firestore(), "publicConfig", "library"), { disabledFonts: ids.slice(0, 40) }, { merge: true });
}

export async function setCategoryOrder(order: string[]): Promise<void> {
  await setDoc(doc(firestore(), "publicConfig", "library"), { categoryOrder: order.slice(0, 60) }, { merge: true });
}

/** ตั้งรูปตัวอย่างของหมวด (แทนที่ทั้งแผนที่ · ตัดหมวดที่ไม่มีแล้วทิ้งตอนบันทึก) */
export async function setCategoryCovers(covers: Record<string, string>): Promise<void> {
  const entries = Object.entries(covers).slice(0, 60);
  await setDoc(doc(firestore(), "publicConfig", "library"), { categoryCovers: Object.fromEntries(entries) }, { mergeFields: ["categoryCovers"] });
}

export type NewAsset = Omit<LibraryAsset, "id" | "createdAt">;

export async function addAsset(a: NewAsset): Promise<string> {
  const user = await ensureDeviceUser();
  const ref = doc(collection(firestore(), "library"));
  const data: Record<string, unknown> = { ...a, createdAt: serverTimestamp(), createdBy: user.uid };
  Object.keys(data).forEach((k) => data[k] === undefined && delete data[k]);
  await setDoc(ref, data);
  return ref.id;
}

export async function updateAsset(id: string, patch: Partial<NewAsset>): Promise<void> {
  const data: Record<string, unknown> = { ...patch };
  Object.keys(data).forEach((k) => data[k] === undefined && delete data[k]);
  await updateDoc(doc(firestore(), "library", id), data);
}

export const deleteAsset = (id: string) => deleteDoc(doc(firestore(), "library", id));

/** แก้/ลบทีละหลายชิ้น (แบ่งชุดละ 400 ไม่ให้เกินเพดาน batch ของ Firestore) */
async function inBatches(ids: string[], apply: (b: ReturnType<typeof writeBatch>, id: string) => void): Promise<void> {
  for (let i = 0; i < ids.length; i += 400) {
    const b = writeBatch(firestore());
    ids.slice(i, i + 400).forEach((id) => apply(b, id));
    await b.commit();
  }
}

export const updateAssets = (ids: string[], patch: Partial<NewAsset>) =>
  inBatches(ids, (b, id) => b.update(doc(firestore(), "library", id), patch as Record<string, unknown>));

export const deleteAssets = (ids: string[]) => inBatches(ids, (b, id) => b.delete(doc(firestore(), "library", id)));

export { describeError };
