import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { describeError, ensureDeviceUser, firestore } from "@/lib/firebase/client";
import {
  bangkokDay,
  blendCost,
  stockDeltas,
  unitCostOf,
  type Adjustment,
  type CostEntry,
  type CostMap,
  type Expense,
  type Part,
  type Product,
  type Sale,
  type Tier,
} from "./model";

/** อ่าน/เขียนสต็อก ยอดขาย ค่าใช้จ่าย ต้นทุน (กฎอยู่ใน firestore.rules) · ต้นทุน/ค่าใช้จ่าย/ประวัติซื้อ = เจ้าของเท่านั้น */

export { describeError };

const col = (name: string) => collection(firestore(), name);

const num = (v: unknown, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const parts = (v: unknown): Part[] =>
  Array.isArray(v) ? v.filter((p): p is Part => !!p && typeof p.id === "string" && typeof p.per === "number") : [];

function toProduct(d: QueryDocumentSnapshot<DocumentData>): Product {
  const x = d.data();
  return {
    id: d.id,
    name: String(x.name ?? ""),
    unit: String(x.unit ?? "ชิ้น"),
    qty: typeof x.qty === "number" ? x.qty : null,
    price: typeof x.price === "number" ? x.price : null,
    lowAt: typeof x.lowAt === "number" ? x.lowAt : null,
    parts: parts(x.parts),
    active: x.active !== false,
    createdAt: num(x.createdAt),
    group: typeof x.group === "string" && x.group ? x.group : null,
    packSize: typeof x.packSize === "number" && x.packSize > 0 ? x.packSize : null,
    material: typeof x.material === "boolean" ? x.material : null,
    tier: x.tier && typeof x.tier.first === "number" && typeof x.tier.next === "number" ? { first: x.tier.first, next: x.tier.next } : null,
  };
}

function toSale(d: QueryDocumentSnapshot<DocumentData>): Sale {
  const x = d.data();
  return { id: d.id, productId: String(x.productId ?? ""), name: String(x.name ?? ""), qty: num(x.qty), price: num(x.price), day: String(x.day ?? ""), at: num(x.at), parts: parts(x.parts), ...(typeof x.orderId === "string" ? { orderId: x.orderId } : {}) };
}

function toExpense(d: QueryDocumentSnapshot<DocumentData>): Expense {
  const x = d.data();
  return { id: d.id, name: String(x.name ?? ""), amount: num(x.amount), day: String(x.day ?? ""), monthly: x.monthly === true, until: typeof x.until === "string" ? x.until : undefined };
}

function toAdjustment(d: QueryDocumentSnapshot<DocumentData>): Adjustment {
  const x = d.data();
  return { id: d.id, productId: String(x.productId ?? ""), name: String(x.name ?? ""), delta: num(x.delta), reason: String(x.reason ?? ""), day: String(x.day ?? ""), at: num(x.at) };
}

// ---------------- PIN เจ้าของ ----------------

export type OwnerStatus = "needs-setup" | "needs-pin" | "ready";

/** เครื่องนี้ปลดล็อกการเงินของเจ้าของแล้วหรือยัง */
export async function ownerStatus(): Promise<OwnerStatus> {
  const user = await ensureDeviceUser();
  const db = firestore();
  const pub = await getDoc(doc(db, "publicConfig", "owner"));
  if (!pub.exists()) return "needs-setup";
  const dev = await getDoc(doc(db, "ownerDevices", user.uid));
  return dev.exists() ? "ready" : "needs-pin";
}

/** ตั้ง PIN เจ้าของครั้งแรก แล้วปลดล็อกเครื่องนี้ไปพร้อมกัน */
export async function setupOwner(pin: string): Promise<void> {
  const user = await ensureDeviceUser();
  const db = firestore();
  const b = writeBatch(db);
  b.set(doc(db, "config", "owner"), { passcode: pin, updatedAt: serverTimestamp() });
  b.set(doc(db, "publicConfig", "owner"), { hasPasscode: true });
  b.set(doc(db, "ownerDevices", user.uid), { passcode: pin, createdAt: serverTimestamp() });
  await b.commit();
}

/** ปลดล็อกเครื่องนี้ด้วย PIN เจ้าของ · PIN ผิด = permission-denied */
export async function unlockOwner(pin: string): Promise<void> {
  const user = await ensureDeviceUser();
  const b = writeBatch(firestore());
  b.set(doc(firestore(), "ownerDevices", user.uid), { passcode: pin, createdAt: serverTimestamp() });
  await b.commit();
}

/** เปลี่ยน PIN เจ้าของ (เครื่องอื่นต้องกรอกใหม่) */
export async function changeOwnerPin(pin: string): Promise<void> {
  const user = await ensureDeviceUser();
  const db = firestore();
  const b = writeBatch(db);
  b.update(doc(db, "config", "owner"), { passcode: pin, updatedAt: serverTimestamp() });
  b.set(doc(db, "ownerDevices", user.uid), { passcode: pin, createdAt: serverTimestamp() });
  await b.commit();
}

/** ล็อกการเงินบนเครื่องนี้ */
export async function lockOwner(): Promise<void> {
  const user = await ensureDeviceUser();
  await deleteDoc(doc(firestore(), "ownerDevices", user.uid));
}

// ---------------- สินค้า / สต็อก ----------------

export function subscribeProducts(onData: (list: Product[]) => void, onError: (msg: string) => void): () => void {
  return onSnapshot(
    query(col("shopProducts"), orderBy("createdAt", "asc")),
    (snap) => onData(snap.docs.map(toProduct)),
    (e) => onError(describeError(e)),
  );
}

export interface ProductInput {
  name: string;
  unit: string;
  price: number | null;
  lowAt: number | null;
  parts: Part[];
  active: boolean;
  group: string | null;
  tier: Tier | null;
  packSize: number | null;
  material: boolean | null;
}

/**
 * เพิ่มสินค้า (เจ้าของ) · tracked: ซื้อมาราคารวม total จำนวน qty → ทุนต่อหน่วย = total ÷ qty และตั้งสต็อกเริ่มต้น
 * ไม่นับสต็อก (บริการ): ใส่ cost = ต้นทุนต่อหน่วยตรง ๆ (ว่าง = 0)
 */
export async function createProduct(
  input: ProductInput,
  stock: { kind: "tracked"; qty: number; total: number; remaining?: number } | { kind: "untracked"; cost: number },
): Promise<string> {
  const db = firestore();
  const ref = doc(col("shopProducts"));
  const now = Date.now();
  const tracked = stock.kind === "tracked";
  const unitCost = stock.kind === "tracked" ? unitCostOf(stock.total, stock.qty) : stock.cost;
  const b = writeBatch(db);
  b.set(ref, { ...input, qty: tracked ? (stock.remaining ?? stock.qty) : null, createdAt: now });
  b.set(doc(db, "shopCosts", ref.id), { history: [{ at: now, unitCost }] });
  if (tracked && stock.qty > 0) {
    b.set(doc(col("shopPurchases")), { productId: ref.id, name: input.name, qty: stock.qty, total: stock.total, day: bangkokDay(now), at: now });
  }
  await b.commit();
  return ref.id;
}

/** แก้ชื่อ/หน่วย/ราคาขาย/ส่วนประกอบ (เจ้าของ) · ไม่แตะจำนวนและทุน */
export async function updateProduct(id: string, input: Partial<ProductInput> & { qty?: number }): Promise<void> {
  await updateDoc(doc(col("shopProducts"), id), input);
}

export async function deleteProduct(id: string): Promise<void> {
  const b = writeBatch(firestore());
  b.delete(doc(col("shopProducts"), id));
  b.delete(doc(col("shopCosts"), id));
  await b.commit();
}

/** ซื้อเพิ่ม (เจ้าของ): ทุนต่อหน่วยถัวเฉลี่ยถ่วงน้ำหนัก · สต็อกเพิ่ม · เก็บประวัติซื้อ */
export async function restock(id: string, qty: number, total: number, packSize?: number | null): Promise<void> {
  const db = firestore();
  const now = Date.now();
  await runTransaction(db, async (tx) => {
    const pRef = doc(db, "shopProducts", id);
    const cRef = doc(db, "shopCosts", id);
    const [p, c] = await Promise.all([tx.get(pRef), tx.get(cRef)]);
    if (!p.exists()) throw new Error("ไม่พบสินค้า");
    const have = typeof p.data().qty === "number" ? (p.data().qty as number) : 0;
    const history = ((c.data()?.history ?? []) as CostEntry[]).slice(-200);
    const last = history.length ? history[history.length - 1].unitCost : 0;
    const next = blendCost(have, last, qty, total);
    tx.update(pRef, packSize ? { qty: have + qty, packSize } : { qty: have + qty });
    tx.set(cRef, { history: [...history, { at: now, unitCost: next }] });
    tx.set(doc(col("shopPurchases")), { productId: id, name: String(p.data().name ?? ""), qty, total, day: bangkokDay(now), at: now });
  });
}

/** ตั้งต้นทุนต่อหน่วยตรง ๆ (เจ้าของ · ใช้กับสินค้าที่ไม่นับสต็อก) */
export async function setUnitCost(id: string, unitCost: number): Promise<void> {
  const db = firestore();
  const cRef = doc(db, "shopCosts", id);
  await runTransaction(db, async (tx) => {
    const c = await tx.get(cRef);
    const history = ((c.data()?.history ?? []) as CostEntry[]).slice(-200);
    tx.set(cRef, { history: [...history, { at: Date.now(), unitCost }] });
  });
}

/** ปรับยอดสต็อกมือ (พนักงานทำได้): บันทึกส่วนต่างเป็นประวัติ ไม่คิดในกำไร */
export async function adjustStock(p: Product, newQty: number, reason: string): Promise<void> {
  if (p.qty === null) return;
  const delta = newQty - p.qty;
  if (delta === 0) return;
  const db = firestore();
  const now = Date.now();
  const b = writeBatch(db);
  b.update(doc(db, "shopProducts", p.id), { qty: increment(delta) });
  b.set(doc(col("shopAdjustments")), { productId: p.id, name: p.name, delta, reason, day: bangkokDay(now), at: now });
  await b.commit();
}

// ---------------- ขาย ----------------

/** ฟังรายการขายของวันหนึ่งแบบ realtime */
export function subscribeSalesOfDay(day: string, onData: (list: Sale[]) => void, onError: (msg: string) => void): () => void {
  return onSnapshot(
    query(col("shopSales"), where("day", "==", day)),
    (snap) => onData(snap.docs.map(toSale).sort((a, b) => b.at - a.at)),
    (e) => onError(describeError(e)),
  );
}

/** บันทึกขาย: เพิ่มรายการ + ตัดสต็อก (ตัวสินค้าเองถ้านับสต็อก + ส่วนประกอบ) ในชุดเดียว */
export async function recordSale(p: Product, qty: number, price: number, day: string, all: Product[]): Promise<void> {
  const db = firestore();
  const now = Date.now();
  const b = writeBatch(db);
  b.set(doc(col("shopSales")), { productId: p.id, name: p.name, qty, price, day, at: now, parts: p.parts });
  applyDeltas(b, stockDeltas(p, p.parts, qty), all);
  await b.commit();
}

/**
 * บันทึกออเดอร์ทั้งตะกร้า: ทุกบรรทัดเป็นรายการขายของตัวเอง (วัสดุที่ใช้ เช่น กระดาษ = บรรทัดราคา 0) + ตัดสต็อกรวมในชุดเดียว
 * สต็อกไม่พอ/ราคาติดลบ ไม่ตัด (กรองก่อนเรียก)
 */
export async function recordOrder(lines: { product: Product; qty: number; price: number }[], day: string, all: Product[]): Promise<void> {
  if (lines.length === 0) return;
  const db = firestore();
  const now = Date.now();
  const b = writeBatch(db);
  const orderId = doc(col("shopSales")).id;
  const deltas: { id: string; delta: number }[] = [];
  for (const l of lines) {
    b.set(doc(col("shopSales")), { productId: l.product.id, name: l.product.name, qty: l.qty, price: l.price, day, at: now, parts: l.product.parts, orderId });
    deltas.push(...stockDeltas(l.product, l.product.parts, l.qty));
  }
  applyDeltas(b, deltas, all);
  await b.commit();
}

/** ตั้งราคาขั้นบันไดให้ทุกสินค้าในกลุ่มตรงกัน (เจ้าของ) */
export async function syncGroupTier(group: string, tier: Tier, all: Product[]): Promise<void> {
  const b = writeBatch(firestore());
  for (const p of all) if (p.group === group && (p.tier?.first !== tier.first || p.tier?.next !== tier.next)) b.update(doc(col("shopProducts"), p.id), { tier });
  await b.commit();
}

/** ลบรายการขายที่กรอกผิด: สต็อกคืนให้ */
export async function deleteSale(s: Sale, all: Product[]): Promise<void> {
  const db = firestore();
  const b = writeBatch(db);
  b.delete(doc(db, "shopSales", s.id));
  const own = all.find((x) => x.id === s.productId);
  const deltas = stockDeltas({ id: s.productId, qty: own ? own.qty : null }, s.parts, s.qty).map((d) => ({ ...d, delta: -d.delta }));
  applyDeltas(b, deltas, all);
  await b.commit();
}

/** ลบทั้งออเดอร์ (ทุกบรรทัด) · สต็อกคืนให้ */
export async function deleteOrder(lines: Sale[], all: Product[]): Promise<void> {
  const db = firestore();
  const b = writeBatch(db);
  const deltas: { id: string; delta: number }[] = [];
  for (const s of lines) {
    b.delete(doc(db, "shopSales", s.id));
    const own = all.find((x) => x.id === s.productId);
    deltas.push(...stockDeltas({ id: s.productId, qty: own ? own.qty : null }, s.parts, s.qty).map((d) => ({ ...d, delta: -d.delta })));
  }
  applyDeltas(b, deltas, all);
  await b.commit();
}

/** แก้จำนวน/ราคาของรายการขาย: กฎห้าม update จึงลบแล้วสร้างใหม่ (เวลาเดิม ต้นทุนจึงเท่าเดิม) · สต็อกปรับตามส่วนต่าง */
export async function replaceSale(s: Sale, qty: number, price: number, all: Product[]): Promise<void> {
  const db = firestore();
  const b = writeBatch(db);
  const { id, ...data } = s;
  b.delete(doc(db, "shopSales", id));
  b.set(doc(col("shopSales")), { ...data, qty, price });
  const own = all.find((x) => x.id === s.productId);
  applyDeltas(b, stockDeltas({ id: s.productId, qty: own ? own.qty : null }, s.parts, qty - s.qty), all);
  await b.commit();
}

/** แก้รายการปรับยอด (เจ้าของ): สต็อกปรับตามส่วนต่าง */
export async function updateAdjustment(a: Adjustment, delta: number, reason: string, all: Product[]): Promise<void> {
  const db = firestore();
  const b = writeBatch(db);
  b.update(doc(db, "shopAdjustments", a.id), { delta, reason });
  applyDeltas(b, [{ id: a.productId, delta: delta - a.delta }], all);
  await b.commit();
}

/** ลบรายการปรับยอด (เจ้าของ): สต็อกกลับเป็นก่อนปรับ */
export async function deleteAdjustment(a: Adjustment, all: Product[]): Promise<void> {
  const db = firestore();
  const b = writeBatch(db);
  b.delete(doc(db, "shopAdjustments", a.id));
  applyDeltas(b, [{ id: a.productId, delta: -a.delta }], all);
  await b.commit();
}

/** ปรับสต็อกเฉพาะสินค้าที่ยังมีอยู่และนับสต็อก (สินค้าที่ลบไปแล้ว update ไม่ได้) */
function applyDeltas(b: ReturnType<typeof writeBatch>, deltas: { id: string; delta: number }[], all: Product[]) {
  const sum = new Map<string, number>();
  for (const d of deltas) sum.set(d.id, (sum.get(d.id) ?? 0) + d.delta);
  for (const [id, delta] of sum) {
    const p = all.find((x) => x.id === id);
    if (p && p.qty !== null && delta !== 0) b.update(doc(firestore(), "shopProducts", id), { qty: increment(delta) });
  }
}

// ---------------- รายงาน (เจ้าของ) ----------------

export async function loadSales(from: string, to: string): Promise<Sale[]> {
  const snap = await getDocs(query(col("shopSales"), where("day", ">=", from), where("day", "<=", to)));
  return snap.docs.map(toSale);
}

export async function loadAdjustments(from: string, to: string): Promise<Adjustment[]> {
  const snap = await getDocs(query(col("shopAdjustments"), where("day", ">=", from), where("day", "<=", to)));
  return snap.docs.map(toAdjustment);
}

export async function loadCosts(): Promise<CostMap> {
  const snap = await getDocs(col("shopCosts"));
  const out: CostMap = {};
  for (const d of snap.docs) {
    const h = d.data().history;
    out[d.id] = Array.isArray(h) ? (h as CostEntry[]).filter((e) => typeof e?.at === "number" && typeof e?.unitCost === "number").sort((a, b) => a.at - b.at) : [];
  }
  return out;
}

// ---------------- ค่าใช้จ่าย (เจ้าของ) ----------------

export async function loadExpenses(): Promise<Expense[]> {
  const snap = await getDocs(col("shopExpenses"));
  return snap.docs.map(toExpense);
}

export async function addExpense(e: Omit<Expense, "id">): Promise<void> {
  const data: Record<string, unknown> = { name: e.name, amount: e.amount, day: e.day, monthly: e.monthly };
  if (e.until) data.until = e.until;
  await setDoc(doc(col("shopExpenses")), data);
}

export const updateExpense = (id: string, data: Pick<Expense, "name" | "amount" | "day">) => updateDoc(doc(col("shopExpenses"), id), { ...data });
export const stopExpense = (id: string, until: string) => updateDoc(doc(col("shopExpenses"), id), { until });
export const deleteExpense = (id: string) => deleteDoc(doc(col("shopExpenses"), id));
