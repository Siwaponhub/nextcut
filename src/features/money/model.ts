/**
 * ระบบสต็อก ต้นทุน และกำไรของร้าน (PHOTOBOOTH_PLAN.md ข้อ 38) แบบฟังก์ชันล้วน ทดสอบได้โดยไม่ต่อ Firestore
 * - วันตัดรอบเที่ยงคืนเวลาไทย (UTC+7 ไม่มีเวลาออมแสง) เก็บเป็นข้อความ "YYYY-MM-DD"
 * - ต้นทุนต่อชิ้นถัวเฉลี่ยถ่วงน้ำหนัก เก็บประวัติไว้ ราคาซื้อใหม่จึงไม่ทำให้กำไรย้อนหลังเปลี่ยน
 */

/** ส่วนประกอบของสินค้า: ขาย 1 หน่วยใช้ของ id นี้ per หน่วย (เช่น ปริ้น 1 แผ่น ใช้กระดาษ 1 แผ่น) */
export interface Part {
  id: string;
  per: number;
}

export interface Product {
  id: string;
  name: string;
  /** หน่วยนับ เช่น แผ่น ชิ้น */
  unit: string;
  /** จำนวนคงเหลือ · null = ไม่นับสต็อก (เช่นบริการ) */
  qty: number | null;
  /** ราคาขายต่อหน่วย · null = ไม่ได้ขาย (วัตถุดิบ) */
  price: number | null;
  /** เหลือเท่านี้หรือน้อยกว่า = ขึ้น "ใกล้หมด" · null = ไม่เตือน */
  lowAt: number | null;
  parts: Part[];
  active: boolean;
  createdAt: number;
  /** กลุ่มราคา เช่น "อะคริลิค": หลายแบบ (สินค้าแยก สต็อก/ทุนแยก) ขายราคาขั้นบันไดร่วมกัน */
  group?: string | null;
  /** ราคาชิ้นแรก/ชิ้นถัดไปของกลุ่ม (เก็บตรงกันทุกสินค้าในกลุ่ม) */
  tier?: Tier | null;
  /** ชิ้นต่อแพ็คที่ซื้อ (ไว้เติมค่าตอนซื้อเพิ่ม) */
  packSize?: number | null;
  /** ใช้เป็นวัสดุตอนขาย (เช่น กระดาษ) โชว์ในตะกร้าให้กด −/+ · ไม่ตั้ง = วัตถุดิบที่นับสต็อกและไม่มีราคาขาย */
  material?: boolean | null;
}

export interface Tier {
  first: number;
  next: number;
}

/** ต้นทุนต่อหน่วย ณ เวลาหนึ่ง (เจ้าของเท่านั้นที่อ่านได้) */
export interface CostEntry {
  at: number;
  unitCost: number;
}

export interface Sale {
  id: string;
  productId: string;
  /** ชื่อสินค้า ณ ตอนขาย (ลบสินค้าไปแล้วรายงานยังอ่านได้) */
  name: string;
  qty: number;
  /** ราคาที่ขายจริงต่อหน่วย (แก้ได้ เผื่อลดราคา/แถม) */
  price: number;
  day: string;
  at: number;
  /** ส่วนประกอบ ณ ตอนขาย (ใช้คืนสต็อกตอนลบรายการ และคิดต้นทุน) */
  parts: Part[];
  /** ออเดอร์เดียวกัน (บันทึกจากตะกร้าครั้งเดียว) · รายการเก่าไม่มี */
  orderId?: string;
}

export interface Expense {
  id: string;
  name: string;
  amount: number;
  /** วันที่จ่าย (ถ้าประจำเดือน = วันที่เริ่ม) */
  day: string;
  /** ประจำทุกเดือน: หารเฉลี่ยตามจำนวนวันของเดือน */
  monthly: boolean;
  /** วันสุดท้ายของรายการประจำ (ไม่มี = ยังต่อเนื่อง) */
  until?: string;
}

/** ปรับยอดสต็อกมือ (ของเสีย/สูญหาย/นับแล้วไม่ตรง) · delta ติดลบ = ของหาย · เป็นประวัติอย่างเดียว ไม่คิดในกำไร */
export interface Adjustment {
  id: string;
  productId: string;
  name: string;
  delta: number;
  reason: string;
  day: string;
  at: number;
}

export const round2 = (n: number) => Math.round(n * 100) / 100;
const round4 = (n: number) => Math.round(n * 10_000) / 10_000;

// ---------------- วัน ----------------

const BANGKOK_MS = 7 * 3_600_000;

/** วันที่ (เวลาไทย) ของเวลา ms นี้ */
export const bangkokDay = (ms: number) => new Date(ms + BANGKOK_MS).toISOString().slice(0, 10);

/** "2026-12" → 31 */
export function daysInMonth(ym: string): number {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** ทุกวันของเดือน "2026-12" */
export function daysOfMonth(ym: string): string[] {
  return Array.from({ length: daysInMonth(ym) }, (_, i) => `${ym}-${String(i + 1).padStart(2, "0")}`);
}

export const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

/** เลื่อนเดือน "2026-12" ไป delta เดือน */
export function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

// ---------------- ต้นทุน ----------------

/** ต้นทุนต่อหน่วยจากราคาซื้อรวม ÷ จำนวน (เช่น กระดาษ ฿500 ÷ 500 แผ่น) */
export const unitCostOf = (total: number, qty: number) => (qty > 0 ? round4(total / qty) : 0);

/** ซื้อเพิ่ม: ถัวเฉลี่ยถ่วงน้ำหนักของที่เหลือเดิมกับของที่ซื้อใหม่ */
export function blendCost(qty: number, unitCost: number, addQty: number, addTotal: number): number {
  if (addQty <= 0) return unitCost;
  const have = Math.max(0, qty);
  return round4((have * unitCost + addTotal) / (have + addQty));
}

/** ต้นทุนต่อหน่วยที่ใช้ ณ เวลา at (ประวัติเรียงเวลา) · ก่อนบันทึกแรก ใช้ค่าแรก · ไม่มีเลย = 0 */
export function costAt(history: CostEntry[] | undefined, at: number): number {
  if (!history || history.length === 0) return 0;
  let cur = history[0].unitCost;
  for (const h of history) {
    if (h.at <= at) cur = h.unitCost;
    else break;
  }
  return cur;
}

export type CostMap = Record<string, CostEntry[]>;

/** ต้นทุนต่อหน่วยของสินค้าหนึ่ง = ต้นทุนของตัวเอง + ส่วนประกอบ */
export function unitCostWithParts(productId: string, parts: Part[], costs: CostMap, at: number): number {
  let c = costAt(costs[productId], at);
  for (const p of parts) c += p.per * costAt(costs[p.id], at);
  return c;
}

// ---------------- สต็อก ----------------

export const isLow = (p: Pick<Product, "qty" | "lowAt">) => p.qty !== null && p.lowAt !== null && p.qty <= p.lowAt;

/** ขายแล้วสต็อกของใครลดเท่าไหร่ (ตัวมันเอง + ส่วนประกอบ) · ไม่นับสต็อก = ไม่มีรายการ */
export function stockDeltas(product: Pick<Product, "id" | "qty">, parts: Part[], qty: number): { id: string; delta: number }[] {
  const out: { id: string; delta: number }[] = [];
  if (product.qty !== null) out.push({ id: product.id, delta: -qty });
  for (const p of parts) out.push({ id: p.id, delta: -qty * p.per });
  return out;
}

// ---------------- รายงาน ----------------

export interface DayRow {
  day: string;
  /** จำนวนชิ้นที่ขาย */
  sold: number;
  revenue: number;
  /** ต้นทุนของที่ขาย */
  cost: number;
  /** ค่าใช้จ่ายของวัน (รวมส่วนเฉลี่ยของรายการประจำเดือน) */
  expense: number;
  profit: number;
}

export interface Ledger {
  sales: Sale[];
  expenses: Expense[];
  costs: CostMap;
}

/** ค่าใช้จ่ายของรายการนี้ที่ตกในวัน day */
export function expenseOnDay(e: Expense, day: string): number {
  if (!e.monthly) return e.day === day ? e.amount : 0;
  if (day < e.day || (e.until && day > e.until)) return 0;
  return e.amount / daysInMonth(day.slice(0, 7));
}

export function summarizeDays(days: string[], l: Ledger): DayRow[] {
  const rows = new Map<string, DayRow>(days.map((d) => [d, { day: d, sold: 0, revenue: 0, cost: 0, expense: 0, profit: 0 }]));
  for (const s of l.sales) {
    const r = rows.get(s.day);
    if (!r) continue;
    if (s.price > 0) r.sold += s.qty;
    r.revenue += s.qty * s.price;
    r.cost += s.qty * unitCostWithParts(s.productId, s.parts, l.costs, s.at);
  }
  for (const r of rows.values()) {
    for (const e of l.expenses) r.expense += expenseOnDay(e, r.day);
    r.revenue = round2(r.revenue);
    r.cost = round2(r.cost);
    r.expense = round2(r.expense);
    r.profit = round2(r.revenue - r.cost - r.expense);
  }
  return days.map((d) => rows.get(d)!);
}

/** รายการดิบของวันหนึ่ง (ที่มาของตัวเลขในสรุป) · ค่าใช้จ่ายรายเดือนติดมาทุกวันที่ถูกเฉลี่ย */
export function dayEntries(l: Ledger & { adjustments: Adjustment[] }, day: string) {
  return {
    sales: l.sales.filter((x) => x.day === day).sort((a, b) => b.at - a.at),
    expenses: l.expenses.filter((e) => expenseOnDay(e, day) > 0),
    adjustments: l.adjustments.filter((a) => a.day === day).sort((a, b) => b.at - a.at),
  };
}

export function totalOf(rows: DayRow[]): DayRow {
  const t: DayRow = { day: "", sold: 0, revenue: 0, cost: 0, expense: 0, profit: 0 };
  for (const r of rows) {
    t.sold += r.sold;
    t.revenue += r.revenue;
    t.cost += r.cost;
    t.expense += r.expense;
  }
  t.revenue = round2(t.revenue);
  t.cost = round2(t.cost);
  t.expense = round2(t.expense);
  t.profit = round2(t.revenue - t.cost - t.expense);
  return t;
}

export interface ProductRow {
  productId: string;
  name: string;
  qty: number;
  revenue: number;
  profit: number;
}

/** ยอดขายแยกตามสินค้า (กำไรก่อนหักค่าใช้จ่าย) เรียงตามกำไรมากไปน้อย */
export function byProduct(sales: Sale[], costs: CostMap): ProductRow[] {
  const m = new Map<string, ProductRow>();
  for (const s of sales) {
    const r = m.get(s.productId) ?? { productId: s.productId, name: s.name, qty: 0, revenue: 0, profit: 0 };
    r.qty += s.qty;
    const rev = s.qty * s.price;
    r.revenue += rev;
    r.profit += rev - s.qty * unitCostWithParts(s.productId, s.parts, costs, s.at);
    m.set(s.productId, r);
  }
  return [...m.values()].map((r) => ({ ...r, revenue: round2(r.revenue), profit: round2(r.profit) })).sort((a, b) => b.profit - a.profit);
}

// ---------------- ตรวจข้อมูลที่กรอก ----------------

/** จำนวน: เลขไม่ติดลบ (ว่าง/ผิด = null) */
export function cleanNumber(raw: string | number, max = 1_000_000): number | null {
  if (raw === "" || raw === null || raw === undefined) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 && n <= max ? n : null;
}

export const cleanText = (raw: string, max = 40) => raw.trim().replace(/\s+/g, " ").slice(0, max);

/** รูปเงิน ฿1,234.50 (ไม่มีทศนิยมถ้าเป็นจำนวนเต็ม) */
export function baht(n: number): string {
  const v = round2(n);
  const s = Number.isInteger(v) ? Math.abs(v).toLocaleString("en-US") : Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${v < 0 ? "−" : ""}฿${s}`;
}

/**
 * ของใช้ได้นาน (กรรไกร ที่หนีบ): ราคา ÷ อายุใช้งาน (เดือน) เป็นค่าใช้จ่ายรายเดือน
 * เริ่มวันที่ 1 ของเดือนที่ซื้อ ถึงวันสุดท้ายของเดือนที่ครบอายุ → รวมทุกวันได้เท่าราคาซื้อพอดี
 */
export function spreadOverMonths(price: number, months: number, buyDay: string): { amount: number; day: string; until: string } {
  const ym = buyDay.slice(0, 7);
  const lastYm = shiftMonth(ym, months - 1);
  return { amount: round2(price / months), day: `${ym}-01`, until: `${lastYm}-${String(daysInMonth(lastYm)).padStart(2, "0")}` };
}

/** ราคาซื้อรวมจากที่กรอก: โหมด "total" = ค่าที่กรอกคือราคารวม · "unit" = ค่าที่กรอกคือราคาต่อชิ้น × จำนวน */
export function purchaseTotal(qty: number, price: number, mode: "total" | "unit"): number {
  return mode === "unit" ? Math.round(qty * price * 1e4) / 1e4 : price;
}

// ---------------- กลุ่มราคา (ชิ้นแรก/ชิ้นถัดไป) ----------------

/** ราคาขั้นบันไดของกลุ่ม: ใช้ค่าจากสินค้าตัวแรกในกลุ่มที่ตั้งไว้ */
export function groupTier(group: string, products: Product[]): Tier | null {
  return products.find((p) => p.group === group && p.tier)?.tier ?? null;
}

/** ชื่อกลุ่มที่เปิดขายได้ (มีราคาและมีสินค้าเปิดใช้งาน) */
export function sellableGroups(products: Product[]): { group: string; tier: Tier; members: Product[] }[] {
  const names = [...new Set(products.filter((p) => p.group).map((p) => p.group as string))];
  return names.flatMap((group) => {
    const tier = groupTier(group, products);
    const members = products.filter((p) => p.group === group && p.active);
    return tier && members.length > 0 ? [{ group, tier, members }] : [];
  });
}

export interface PricedLine {
  product: Product;
  qty: number;
  price: number;
}

/** units = ชิ้นที่ขายตามลำดับที่เลือก (หนึ่งรายการต่อชิ้น) · ชิ้นแรกราคา first ที่เหลือ next · รวมชิ้นแบบเดียวราคาเดียวกันเป็นบรรทัดเดียว */
export function priceUnits(units: Product[], tier: Tier): PricedLine[] {
  const lines = new Map<string, PricedLine>();
  units.forEach((product, i) => {
    const price = i === 0 ? tier.first : tier.next;
    const key = `${product.id}|${price}`;
    const l = lines.get(key);
    if (l) l.qty += 1;
    else lines.set(key, { product, qty: 1, price });
  });
  return [...lines.values()];
}

/** สินค้านี้โชว์เป็นวัสดุในตะกร้าไหม */
export function isMaterial(p: Product): boolean {
  if (!p.active || p.qty === null) return false;
  return p.material ?? (p.price === null && !p.group);
}

/**
 * ราคาตะกร้า: สินค้าปกติ = จำนวน × ราคา (แก้ราคาได้) · สินค้าในกลุ่มราคา = รวมทุกแบบในกลุ่ม ชิ้นแรกราคาเต็ม ที่เหลือราคาถัดไป (ตามลำดับที่ใส่)
 */
export function cartPriced(entries: { product: Product; qty: number; price?: number | null }[], tiers: Map<string, Tier>): PricedLine[] {
  const out: PricedLine[] = [];
  const units = new Map<string, Product[]>();
  for (const e of entries) {
    if (e.qty <= 0) continue;
    const g = e.product.group;
    if (g && tiers.has(g)) units.set(g, [...(units.get(g) ?? []), ...Array.from({ length: e.qty }, () => e.product)]);
    else out.push({ product: e.product, qty: e.qty, price: e.price ?? e.product.price ?? 0 });
  }
  for (const [g, u] of units) out.push(...priceUnits(u, tiers.get(g) as Tier));
  return out;
}

export function linesTotal(lines: PricedLine[]): number {
  return round2(lines.reduce((a, l) => a + l.qty * l.price, 0));
}

/** เงินทอน (ว่าง/ไม่พอ = null) */
export function changeDue(total: number, given: number | null): number | null {
  return given !== null && given >= total ? round2(given - total) : null;
}

/** ออเดอร์ = รายการขายที่บันทึกจากตะกร้าครั้งเดียว (รายการเก่าที่ไม่มี orderId = ออเดอร์ละบรรทัด) · ใหม่สุดก่อน */
export interface Order {
  key: string;
  at: number;
  lines: Sale[];
  total: number;
  /** จำนวนชิ้นที่ขาย (ไม่นับวัสดุราคา 0) */
  count: number;
}

export function groupOrders(list: Sale[]): Order[] {
  const map = new Map<string, Order>();
  for (const x of list) {
    const key = x.orderId ? "o:" + x.orderId : "s:" + x.id;
    const o = map.get(key) ?? { key, at: x.at, lines: [], total: 0, count: 0 };
    o.lines.push(x);
    o.at = Math.max(o.at, x.at);
    o.total += x.qty * x.price;
    if (x.price > 0) o.count += x.qty;
    map.set(key, o);
  }
  return [...map.values()].sort((a, b) => b.at - a.at);
}

/** ปุ่มลัดเงินที่ลูกค้าให้: พอดี แล้วปัดขึ้นเป็นแบงก์ 100 / 500 / 1000 */
export function quickCash(total: number): number[] {
  if (!(total > 0)) return [];
  const out = [total];
  for (const step of [20, 50, 100, 500, 1000]) {
    const v = Math.ceil(total / step) * step;
    if (v > total && !out.includes(v)) out.push(v);
  }
  return out.slice(0, 4);
}

// ---------------- รายงานช่วงวัน (PDF) ----------------

const TH_MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

/** "2026-12-01" → "1 ธ.ค. 2569" */
export function thaiDay(day: string): string {
  return `${Number(day.slice(8, 10))} ${TH_MONTHS[Number(day.slice(5, 7)) - 1]} ${Number(day.slice(0, 4)) + 543}`;
}

const dayMs = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));
const msDay = (t: number) => new Date(t).toISOString().slice(0, 10);

/** ทุกวันตั้งแต่ from ถึง to (รวมสองฝั่ง) · ผิดลำดับ = ว่าง */
export function daysBetween(from: string, to: string): string[] {
  if (!isDay(from) || !isDay(to) || from > to) return [];
  const out: string[] = [];
  for (let t = dayMs(from); t <= dayMs(to); t += 86_400_000) out.push(msDay(t));
  return out;
}

export function addDays(day: string, n: number): string {
  return msDay(dayMs(day) + n * 86_400_000);
}

/** ปุ่มลัดช่วงวัน */
export function rangePresets(today: string): { label: string; from: string; to: string }[] {
  const ym = today.slice(0, 7);
  const prev = shiftMonth(ym, -1);
  const prevDays = daysOfMonth(prev);
  return [
    { label: "วันนี้", from: today, to: today },
    { label: "เมื่อวาน", from: addDays(today, -1), to: addDays(today, -1) },
    { label: "7 วันล่าสุด", from: addDays(today, -6), to: today },
    { label: "เดือนนี้", from: `${ym}-01`, to: today },
    { label: "เดือนที่แล้ว", from: prevDays[0], to: prevDays[prevDays.length - 1] },
  ];
}

/** ค่าใช้จ่ายแต่ละรายการที่ตกในช่วงวัน (รายการประจำเดือนคิดตามวันจริง) · เฉพาะที่มียอด เรียงมากไปน้อย */
export function expensesInRange(expenses: Expense[], days: string[]): { name: string; monthly: boolean; amount: number }[] {
  return expenses
    .map((e) => ({ name: e.name, monthly: e.monthly, amount: round2(days.reduce((a, d) => a + expenseOnDay(e, d), 0)) }))
    .filter((e) => e.amount > 0)
    .sort((a, b) => b.amount - a.amount);
}
