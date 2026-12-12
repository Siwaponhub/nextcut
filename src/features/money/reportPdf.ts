import { baht, byProduct, daysBetween, expensesInRange, summarizeDays, thaiDay, totalOf, type Adjustment, type CostMap, type Expense, type Sale } from "./model";

export interface ReportInput {
  from: string;
  to: string;
  sales: Sale[];
  adjustments: Adjustment[];
  expenses: Expense[];
  costs: CostMap;
  /** เวลาออกรายงาน (ms) */
  now: number;
}

// A4 ที่ 150 dpi
const W = 1240;
const H = 1754;
const M = 80;
const INK = "#3b2418";
const INK2 = "#7a5a46";
const LINE = "#ead7c3";
const GREEN = "#1a7a3c";
const RED = "#b3261e";
const ORANGE = "#ff9a3d";

type Col = { title: string; w: number; align?: "left" | "right" };

/**
 * สรุปกำไรช่วงวันเป็น PDF (A4 แนวตั้ง): วาดลง canvas ด้วยฟอนต์ไทยของเบราว์เซอร์ (สระ/วรรณยุกต์ถูกที่) แล้วใส่เป็นภาพทีละหน้า
 * หัวรายงาน → ตัวเลขรวม → กราฟกำไรรายวัน → ตารางรายวัน → แยกตามสินค้า → ค่าใช้จ่าย · ยาวเกินขึ้นหน้าใหม่ + เลขหน้า
 */
export async function buildReportPdf(r: ReportInput): Promise<File> {
  if (typeof document !== "undefined" && document.fonts) await document.fonts.ready;
  const family = getComputedStyle(document.body).fontFamily || "sans-serif";
  const font = (size: number, bold = false) => `${bold ? "700" : "400"} ${size}px ${family}`;

  const days = daysBetween(r.from, r.to);
  const rows = summarizeDays(days, r);
  const total = totalOf(rows);
  const products = byProduct(r.sales, r.costs);
  const expenses = expensesInRange(r.expenses, days);
  const active = rows.filter((x) => x.sold > 0 || x.revenue > 0 || x.expense > 0 || x.loss > 0 || x.cost > 0);

  const pages: HTMLCanvasElement[] = [];
  let ctx!: CanvasRenderingContext2D;
  let y = 0;

  const newPage = () => {
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    ctx = c.getContext("2d") as CanvasRenderingContext2D;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, W, H);
    ctx.textBaseline = "alphabetic";
    pages.push(c);
    y = M;
  };
  const ensure = (h: number) => {
    if (y + h > H - M - 30) {
      newPage();
      return true;
    }
    return false;
  };
  const text = (s: string, x: number, yy: number, size: number, opts: { bold?: boolean; color?: string; align?: CanvasTextAlign; maxW?: number } = {}) => {
    ctx.font = font(size, opts.bold);
    ctx.fillStyle = opts.color ?? INK;
    ctx.textAlign = opts.align ?? "left";
    let out = s;
    if (opts.maxW) while (out.length > 1 && ctx.measureText(out).width > opts.maxW) out = out.slice(0, -2) + "…";
    ctx.fillText(out, x, yy);
  };
  const heading = (s: string) => {
    ensure(90);
    y += 24;
    text(s, M, y + 30, 30, { bold: true });
    y += 50;
  };

  const table = (cols: Col[], data: (string | { v: string; color?: string; bold?: boolean })[][], foot?: string[]) => {
    const rowH = 46;
    const drawHead = () => {
      ctx.fillStyle = "#fff3e6";
      ctx.fillRect(M, y, W - 2 * M, rowH);
      let x = M;
      for (const c of cols) {
        const right = c.align === "right";
        text(c.title, right ? x + c.w - 12 : x + 12, y + 31, 21, { bold: true, color: INK2, align: right ? "right" : "left", maxW: c.w - 20 });
        x += c.w;
      }
      y += rowH;
    };
    ensure(rowH * 2);
    drawHead();
    const all = foot ? [...data, foot] : data;
    all.forEach((row, i) => {
      if (ensure(rowH)) drawHead();
      const isFoot = foot && i === all.length - 1;
      if (isFoot) {
        ctx.fillStyle = "#fbe9d6";
        ctx.fillRect(M, y, W - 2 * M, rowH);
      }
      let x = M;
      row.forEach((cell, j) => {
        const c = cols[j];
        const v = typeof cell === "string" ? { v: cell } : cell;
        const right = c.align === "right";
        text(v.v, right ? x + c.w - 12 : x + 12, y + 31, 22, { bold: v.bold || !!isFoot, color: v.color, align: right ? "right" : "left", maxW: c.w - 20 });
        x += c.w;
      });
      y += rowH;
      ctx.strokeStyle = LINE;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(M, y);
      ctx.lineTo(W - M, y);
      ctx.stroke();
    });
  };
  const money = (n: number) => ({ v: baht(n), color: n < 0 ? RED : undefined });

  // ---- หัวรายงาน
  newPage();
  text("สรุปกำไรร้าน", M, y + 44, 44, { bold: true });
  y += 72;
  text(r.from === r.to ? thaiDay(r.from) : `${thaiDay(r.from)} – ${thaiDay(r.to)} (${days.length} วัน)`, M, y + 30, 28, { color: INK2 });
  y += 44;
  const at = new Date(r.now).toLocaleString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short" });
  text(`ออกรายงาน ${at}`, M, y + 24, 20, { color: INK2 });
  y += 48;

  // ---- ตัวเลขรวม (3 × 2 ช่อง)
  const cells: [string, string, string?][] = [
    ["รายรับ", baht(total.revenue)],
    ["ต้นทุนของที่ขาย", baht(total.cost)],
    ["ค่าใช้จ่าย", baht(total.expense)],
    ["ของเสีย/สูญหาย", baht(total.loss)],
    ["ขาย (ชิ้น)", String(total.sold)],
    ["กำไร", baht(total.profit), total.profit < 0 ? RED : GREEN],
  ];
  const cw = (W - 2 * M - 2 * 20) / 3;
  const ch = 120;
  cells.forEach(([label, value, color], i) => {
    const cx = M + (i % 3) * (cw + 20);
    const cy = y + Math.floor(i / 3) * (ch + 20);
    ctx.fillStyle = i === 5 ? "#fff3e6" : "#fffaf5";
    ctx.strokeStyle = i === 5 ? ORANGE : LINE;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(cx, cy, cw, ch, 18);
    ctx.fill();
    ctx.stroke();
    text(label, cx + 22, cy + 42, 22, { color: INK2 });
    text(value, cx + 22, cy + 94, 38, { bold: true, color, maxW: cw - 40 });
  });
  y += ch * 2 + 20 + 20;

  // ---- กราฟกำไรรายวัน
  if (days.length > 1) {
    heading("กำไรรายวัน");
    const gh = 240;
    ensure(gh + 40);
    const maxAbs = Math.max(1, ...rows.map((x) => Math.abs(x.profit)));
    const anyNeg = rows.some((x) => x.profit < 0);
    const base = anyNeg ? y + gh / 2 : y + gh;
    const scale = (anyNeg ? gh / 2 : gh) - 10;
    const step = (W - 2 * M) / rows.length;
    const bw = Math.max(2, Math.min(28, step * 0.7));
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(M, base);
    ctx.lineTo(W - M, base);
    ctx.stroke();
    const labelEvery = Math.ceil(rows.length / 16);
    rows.forEach((x, i) => {
      const h = (Math.abs(x.profit) / maxAbs) * scale;
      const bx = M + i * step + (step - bw) / 2;
      ctx.fillStyle = x.profit < 0 ? RED : ORANGE;
      if (h > 0) ctx.fillRect(bx, x.profit < 0 ? base : base - h, bw, h);
      if (i % labelEvery === 0) text(String(Number(x.day.slice(8))), bx + bw / 2, y + gh + 28, 18, { color: INK2, align: "center" });
    });
    y += gh + 44;
  }

  // ---- รายวัน
  heading("รายวัน");
  if (active.length === 0) {
    text("ไม่มีรายการในช่วงนี้", M, y + 26, 22, { color: INK2 });
    y += 44;
  } else {
    const inner = W - 2 * M;
    table(
      [
        { title: "วันที่", w: inner * 0.22 },
        { title: "ชิ้น", w: inner * 0.08, align: "right" },
        { title: "รายรับ", w: inner * 0.15, align: "right" },
        { title: "ต้นทุน", w: inner * 0.14, align: "right" },
        { title: "ค่าใช้จ่าย", w: inner * 0.14, align: "right" },
        { title: "ของเสีย", w: inner * 0.12, align: "right" },
        { title: "กำไร", w: inner * 0.15, align: "right" },
      ],
      active.map((x) => [thaiDay(x.day), String(x.sold), baht(x.revenue), baht(x.cost), baht(x.expense), baht(x.loss), { ...money(x.profit), bold: true }]),
      ["รวม", String(total.sold), baht(total.revenue), baht(total.cost), baht(total.expense), baht(total.loss), baht(total.profit)],
    );
  }

  // ---- แยกตามสินค้า
  heading("แยกตามสินค้า (กำไรก่อนหักค่าใช้จ่าย)");
  if (products.length === 0) {
    text("ไม่มียอดขาย", M, y + 26, 22, { color: INK2 });
    y += 44;
  } else {
    const inner = W - 2 * M;
    table(
      [
        { title: "สินค้า", w: inner * 0.46 },
        { title: "จำนวน", w: inner * 0.14, align: "right" },
        { title: "รายรับ", w: inner * 0.2, align: "right" },
        { title: "กำไร", w: inner * 0.2, align: "right" },
      ],
      products.map((p) => [p.name + (p.revenue === 0 ? " (วัสดุ)" : ""), String(p.qty), baht(p.revenue), money(p.profit)]),
    );
  }

  // ---- ค่าใช้จ่าย
  heading("ค่าใช้จ่าย");
  if (expenses.length === 0) {
    text("ไม่มีค่าใช้จ่ายในช่วงนี้", M, y + 26, 22, { color: INK2 });
    y += 44;
  } else {
    const inner = W - 2 * M;
    table(
      [
        { title: "รายการ", w: inner * 0.55 },
        { title: "ประเภท", w: inner * 0.2 },
        { title: "ยอดในช่วงนี้", w: inner * 0.25, align: "right" },
      ],
      expenses.map((e) => [e.name, e.monthly ? "รายเดือน (ตามวัน)" : "ครั้งเดียว", baht(e.amount)]),
      ["รวม", "", baht(total.expense)],
    );
  }

  // ---- เลขหน้า
  pages.forEach((c, i) => {
    const g = c.getContext("2d") as CanvasRenderingContext2D;
    g.font = font(18);
    g.fillStyle = INK2;
    g.textAlign = "right";
    g.fillText(`หน้า ${i + 1} / ${pages.length}`, W - M, H - 40);
  });

  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  pages.forEach((c, i) => {
    if (i > 0) doc.addPage("a4", "portrait");
    doc.addImage(c.toDataURL("image/jpeg", 0.9), "JPEG", 0, 0, 210, 297);
  });
  return new File([doc.output("blob")], `สรุปกำไร-${r.from}_${r.to}.pdf`, { type: "application/pdf" });
}
