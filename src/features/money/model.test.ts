import { describe, expect, it } from "vitest";
import {
  baht,
  bangkokDay,
  blendCost,
  byProduct,
  cleanNumber,
  costAt,
  daysInMonth,
  daysOfMonth,
  expenseOnDay,
  isLow,
  shiftMonth,
  changeDue,
  groupTier,
  linesTotal,
  daysBetween,
  expensesInRange,
  rangePresets,
  thaiDay,
  cartPriced,
  isMaterial,
  groupOrders,
  quickCash,
  priceUnits,
  purchaseTotal,
  sellableGroups,
  spreadOverMonths,
  stockDeltas,
  summarizeDays,
  totalOf,
  unitCostOf,
  unitCostWithParts,
  type Adjustment,
  type Expense,
  type Product,
  type Sale,
} from "./model";

const H = 3_600_000;

describe("วันเวลาไทย", () => {
  it("เที่ยงคืนไทยคือ 17:00 UTC ของวันก่อน", () => {
    expect(bangkokDay(Date.UTC(2026, 11, 1, 16, 59))).toBe("2026-12-01");
    expect(bangkokDay(Date.UTC(2026, 11, 1, 17, 0))).toBe("2026-12-02");
  });
  it("จำนวนวันในเดือน / เลื่อนเดือน", () => {
    expect(daysInMonth("2026-02")).toBe(28);
    expect(daysInMonth("2028-02")).toBe(29);
    expect(daysOfMonth("2026-12")).toHaveLength(31);
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
  });
});

describe("ต้นทุนต่อชิ้น", () => {
  it("ราคาซื้อ ÷ จำนวน", () => {
    expect(unitCostOf(500, 500)).toBe(1);
    expect(unitCostOf(1290, 700)).toBeCloseTo(1.8429, 4);
    expect(unitCostOf(100, 0)).toBe(0);
  });
  it("ซื้อเพิ่มถัวเฉลี่ยถ่วงน้ำหนัก", () => {
    expect(blendCost(100, 1.0, 100, 120)).toBeCloseTo(1.1, 4);
    expect(blendCost(0, 5, 10, 30)).toBe(3);
    expect(blendCost(-5, 5, 10, 30)).toBe(3);
    expect(blendCost(10, 2, 0, 0)).toBe(2);
  });
  it("ประวัติต้นทุน: ใช้ค่าล่าสุดก่อนเวลานั้น ไม่เปลี่ยนย้อนหลัง", () => {
    const h = [
      { at: 1000, unitCost: 1 },
      { at: 2000, unitCost: 1.1 },
    ];
    expect(costAt(h, 500)).toBe(1);
    expect(costAt(h, 1500)).toBe(1);
    expect(costAt(h, 2000)).toBe(1.1);
    expect(costAt(h, 9999)).toBe(1.1);
    expect(costAt([], 1)).toBe(0);
    expect(costAt(undefined, 1)).toBe(0);
  });
  it("ต้นทุนรวมส่วนประกอบ", () => {
    const costs = { print: [{ at: 0, unitCost: 0.5 }], paper: [{ at: 0, unitCost: 1 }], ink: [{ at: 0, unitCost: 3 }] };
    expect(unitCostWithParts("print", [{ id: "paper", per: 1 }, { id: "ink", per: 0.5 }], costs, 10)).toBe(3);
  });
});

describe("สต็อก", () => {
  it("ขายแล้วตัดตัวเองและส่วนประกอบ · ไม่นับสต็อก = ตัดเฉพาะส่วนประกอบ", () => {
    expect(stockDeltas({ id: "a", qty: 10 }, [{ id: "p", per: 1 }], 3)).toEqual([
      { id: "a", delta: -3 },
      { id: "p", delta: -3 },
    ]);
    expect(stockDeltas({ id: "svc", qty: null }, [{ id: "p", per: 2 }], 3)).toEqual([{ id: "p", delta: -6 }]);
  });
  it("ใกล้หมด", () => {
    expect(isLow({ qty: 5, lowAt: 5 })).toBe(true);
    expect(isLow({ qty: 6, lowAt: 5 })).toBe(false);
    expect(isLow({ qty: 1, lowAt: null })).toBe(false);
    expect(isLow({ qty: null, lowAt: 5 })).toBe(false);
  });
});

const costs = { print: [{ at: 0, unitCost: 0 }], paper: [{ at: 0, unitCost: 1 }, { at: 5 * H, unitCost: 2 }] };
const sale = (over: Partial<Sale>): Sale => ({ id: "s", productId: "print", name: "ปริ้น", qty: 1, price: 40, day: "2026-12-01", at: 1 * H, parts: [{ id: "paper", per: 1 }], ...over });

describe("รายงานกำไร", () => {
  it("วันเดียว: รายรับ − ต้นทุน − ค่าใช้จ่าย − ของเสีย", () => {
    const sales = [sale({ qty: 2 }), sale({ id: "s2", qty: 1, price: 30 })];
    const expenses: Expense[] = [{ id: "e", name: "ค่าไฟ", amount: 20, day: "2026-12-01", monthly: false }];
    const adjustments: Adjustment[] = [{ id: "a", productId: "paper", name: "กระดาษ", delta: -3, reason: "เสีย", day: "2026-12-01", at: 2 * H }];
    const [r] = summarizeDays(["2026-12-01"], { sales, expenses, adjustments, costs });
    expect(r.sold).toBe(3);
    expect(r.revenue).toBe(110);
    expect(r.cost).toBe(3);
    expect(r.expense).toBe(20);
    expect(r.loss).toBe(3);
    expect(r.profit).toBe(84);
  });
  it("ต้นทุนใช้ราคา ณ เวลาที่ขาย (ราคากระดาษขึ้นทีหลังไม่กระทบ)", () => {
    const rows = summarizeDays(["2026-12-01"], { sales: [sale({ at: 1 * H }), sale({ id: "s2", at: 6 * H })], expenses: [], adjustments: [], costs });
    expect(rows[0].cost).toBe(3);
  });
  it("ค่าใช้จ่ายประจำเดือนหารตามวัน และหยุดได้", () => {
    const rent: Expense = { id: "r", name: "ค่าเช่า", amount: 3100, day: "2026-12-10", monthly: true, until: "2026-12-20" };
    expect(expenseOnDay(rent, "2026-12-09")).toBe(0);
    expect(expenseOnDay(rent, "2026-12-10")).toBe(100);
    expect(expenseOnDay(rent, "2026-12-20")).toBe(100);
    expect(expenseOnDay(rent, "2026-12-21")).toBe(0);
    expect(expenseOnDay({ ...rent, until: undefined }, "2027-02-01")).toBeCloseTo(3100 / 28, 6);
  });
  it("รวมทั้งเดือน และแยกตามสินค้า", () => {
    const sales = [sale({ day: "2026-12-01" }), sale({ id: "s2", day: "2026-12-02", qty: 3 })];
    const rows = summarizeDays(daysOfMonth("2026-12"), { sales, expenses: [], adjustments: [], costs });
    const t = totalOf(rows);
    expect(t.sold).toBe(4);
    expect(t.revenue).toBe(160);
    expect(t.profit).toBe(156);
    const p = byProduct(sales, costs);
    expect(p).toEqual([{ productId: "print", name: "ปริ้น", qty: 4, revenue: 160, profit: 156 }]);
  });
  it("รายการขายนอกช่วงวันไม่นับ", () => {
    const [r] = summarizeDays(["2026-12-01"], { sales: [sale({ day: "2026-11-30" })], expenses: [], adjustments: [], costs });
    expect(r.revenue).toBe(0);
  });
});

describe("กรอกข้อมูล / แสดงเงิน", () => {
  it("cleanNumber", () => {
    expect(cleanNumber("12.5")).toBe(12.5);
    expect(cleanNumber("")).toBeNull();
    expect(cleanNumber("-1")).toBeNull();
    expect(cleanNumber("abc")).toBeNull();
    expect(cleanNumber("0")).toBe(0);
  });
  it("baht", () => {
    expect(baht(1234)).toBe("฿1,234");
    expect(baht(1234.5)).toBe("฿1,234.50");
    expect(baht(-20)).toBe("−฿20");
  });
});

describe("spreadOverMonths", () => {
  it("spreads a durable purchase over its lifetime", () => {
    expect(spreadOverMonths(1200, 12, "2026-12-12")).toEqual({ amount: 100, day: "2026-12-01", until: "2027-11-30" });
    expect(spreadOverMonths(300, 1, "2026-02-10")).toEqual({ amount: 300, day: "2026-02-01", until: "2026-02-28" });
  });
});

describe("purchaseTotal", () => {
  it("converts per-unit price to total", () => {
    expect(purchaseTotal(50, 0.5, "unit")).toBe(25);
    expect(purchaseTotal(3, 0.1, "unit")).toBe(0.3);
    expect(purchaseTotal(50, 25, "total")).toBe(25);
  });
});

describe("group tier pricing", () => {
  const mk = (id: string): Product => ({ id, name: id, unit: "ชิ้น", qty: 10, price: null, lowAt: null, parts: [], active: true, createdAt: 0, group: "อะคริลิค", tier: { first: 69, next: 49 } });
  const sq = mk("sq");
  const heart = mk("heart");
  const tier = { first: 69, next: 49 };

  it("first piece full price, rest discounted, any variant", () => {
    const lines = priceUnits([sq, heart], tier);
    expect(lines.map((l) => [l.product.id, l.qty, l.price])).toEqual([["sq", 1, 69], ["heart", 1, 49]]);
    expect(linesTotal(lines)).toBe(118);
  });
  it("merges same variant at the same price", () => {
    const lines = priceUnits([heart, heart, sq, heart], tier);
    expect(lines.map((l) => [l.product.id, l.qty, l.price])).toEqual([["heart", 1, 69], ["heart", 2, 49], ["sq", 1, 49]]);
    expect(linesTotal(lines)).toBe(69 + 49 * 3);
  });
  it("finds group tier and sellable groups", () => {
    const off = { ...mk("off"), active: false };
    const g = sellableGroups([off, sq, heart, { ...mk("plain"), group: null, tier: null }]);
    expect(g).toHaveLength(1);
    expect(g[0].members.map((p) => p.id)).toEqual(["sq", "heart"]);
    expect(groupTier("ไม่มี", [sq])).toBeNull();
  });
  it("computes change", () => {
    expect(changeDue(118, 200)).toBe(82);
    expect(changeDue(118, 100)).toBeNull();
    expect(changeDue(118, null)).toBeNull();
  });
});

describe("ปรับยอดสต็อกแบบบวก", () => {
  it("เจอของเพิ่มตอนนับ ไม่นับเป็นกำไร (ไม่ติดลบใน loss)", () => {
    const adjustments: Adjustment[] = [{ id: "a", productId: "paper", name: "กระดาษ", delta: 5, reason: "นับสต็อกใหม่", day: "2026-12-01", at: 2 * H }];
    const [r] = summarizeDays(["2026-12-01"], { sales: [], expenses: [], adjustments, costs });
    expect(r.loss).toBe(0);
    expect(r.profit).toBe(0);
  });
});

describe("ออเดอร์ / เงินที่ลูกค้าให้", () => {
  it("รวมรายการขายเป็นออเดอร์ ไม่นับวัสดุเป็นชิ้น", () => {
    const list = [
      sale({ id: "a", orderId: "o1", qty: 2, price: 39, at: 5 }),
      sale({ id: "b", orderId: "o1", qty: 1, price: 0, at: 5 }),
      sale({ id: "old", qty: 1, price: 40, at: 1 }),
      sale({ id: "c", orderId: "o2", qty: 1, price: 29, at: 9 }),
    ];
    const o = groupOrders(list);
    expect(o.map((x) => [x.key, x.total, x.count, x.lines.length])).toEqual([
      ["o:o2", 29, 1, 1],
      ["o:o1", 78, 2, 2],
      ["s:old", 40, 1, 1],
    ]);
  });
  it("ปุ่มเงินลัด", () => {
    expect(quickCash(96)).toEqual([96, 100, 500, 1000]);
    expect(quickCash(118)).toEqual([118, 120, 150, 200]);
    expect(quickCash(100)).toEqual([100, 500, 1000]);
    expect(quickCash(0)).toEqual([]);
  });
});

describe("ตะกร้าแบบจิ้มเข้า", () => {
  const base: Product = { id: "x", name: "x", unit: "ชิ้น", qty: 10, price: null, lowAt: null, parts: [], active: true, createdAt: 0 };
  const heart = { ...base, id: "heart", group: "พวง", tier: { first: 39, next: 19 } };
  const star = { ...base, id: "star", group: "พวง", tier: { first: 39, next: 19 } };
  const frame = { ...base, id: "frame", price: 29 };
  const tiers = new Map([["พวง", { first: 39, next: 19 }]]);
  it("คิดชิ้นแรก/ถัดไปรวมทั้งกลุ่ม สินค้าปกติใช้ราคาที่แก้ได้", () => {
    const l = cartPriced([{ product: heart, qty: 2 }, { product: frame, qty: 1, price: 25 }, { product: star, qty: 1 }, { product: frame, qty: 0 }], tiers);
    expect(linesTotal(l)).toBe(39 + 19 + 19 + 25);
    expect(l.find((x) => x.product.id === "star")?.price).toBe(19);
  });
  it("วัสดุ: ตั้งเองได้ ไม่ตั้ง = นับสต็อกและไม่มีราคาขาย", () => {
    expect(isMaterial(base)).toBe(true);
    expect(isMaterial(frame)).toBe(false);
    expect(isMaterial({ ...frame, material: true })).toBe(true);
    expect(isMaterial({ ...base, material: false })).toBe(false);
    expect(isMaterial({ ...base, qty: null })).toBe(false);
    expect(isMaterial(heart)).toBe(false);
  });
});

describe("รายงานช่วงวัน", () => {
  it("วันไทย / ช่วงวัน", () => {
    expect(thaiDay("2026-12-01")).toBe("1 ธ.ค. 2569");
    expect(daysBetween("2026-12-30", "2027-01-02")).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
    expect(daysBetween("2026-12-02", "2026-12-01")).toEqual([]);
  });
  it("ปุ่มลัด", () => {
    const p = Object.fromEntries(rangePresets("2026-03-01").map((x) => [x.label, [x.from, x.to]]));
    expect(p["เมื่อวาน"]).toEqual(["2026-02-28", "2026-02-28"]);
    expect(p["7 วันล่าสุด"]).toEqual(["2026-02-23", "2026-03-01"]);
    expect(p["เดือนที่แล้ว"]).toEqual(["2026-02-01", "2026-02-28"]);
  });
  it("ค่าใช้จ่ายในช่วง: ค่าเช่าคิดตามวัน", () => {
    const ex: Expense[] = [
      { id: "r", name: "ค่าเช่า", amount: 3100, day: "2026-12-01", monthly: true },
      { id: "x", name: "ค่าน้ำ", amount: 50, day: "2026-11-01", monthly: false },
    ];
    expect(expensesInRange(ex, daysBetween("2026-12-01", "2026-12-07"))).toEqual([{ name: "ค่าเช่า", monthly: true, amount: 700 }]);
  });
  it("ขาย(ชิ้น) ไม่นับวัสดุราคา 0", () => {
    const [r] = summarizeDays(["2026-12-01"], { sales: [sale({ qty: 2 }), sale({ id: "m", qty: 3, price: 0 })], expenses: [], adjustments: [], costs });
    expect(r.sold).toBe(2);
  });
});
