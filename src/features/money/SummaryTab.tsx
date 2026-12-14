"use client";

import { useEffect, useState } from "react";
import { baht, bangkokDay, byProduct, daysBetween, daysOfMonth, isDay, rangePresets, shiftMonth, summarizeDays, totalOf, type Adjustment, type CostMap, type Expense, type Product, type Sale } from "./model";
import { describeError, loadAdjustments, loadCosts, loadExpenses, loadSales } from "./repo";
import { shareOrDownload } from "@/lib/export";
import { buildReportPdf } from "./reportPdf";
import { DayDetail } from "./DayDetail";
import m from "./money.module.css";
import s from "../admin/admin.module.css";

interface MonthData {
  month: string;
  sales: Sale[];
  adjustments: Adjustment[];
  expenses: Expense[];
  costs: CostMap;
}

const MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const shortDay = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("th-TH", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const profitColor = (n: number) => (n < 0 ? "#b3261e" : "#1a7a3c");
const monthLabel = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${Number(ym.slice(0, 4)) + 543}`;

/** สรุป (เจ้าของ): รายวัน/รายเดือน รายรับ − ต้นทุน − ค่าใช้จ่าย = กำไร + กราฟรายวัน + แยกตามสินค้า + CSV */
export function SummaryTab({ products }: { products: Product[] }) {
  const [today] = useState(() => bangkokDay(Date.now()));
  const thisMonth = today.slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const [data, setData] = useState<MonthData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pdf, setPdf] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [allItems, setAllItems] = useState(false);
  const [rev, setRev] = useState(0);

  useEffect(() => {
    let alive = true;
    const days = daysOfMonth(month);
    Promise.all([loadSales(days[0], days[days.length - 1]), loadAdjustments(days[0], days[days.length - 1]), loadExpenses(), loadCosts()]).then(
      ([sales, adjustments, expenses, costs]) => alive && setData({ month, sales, adjustments, expenses, costs }),
      (e) => alive && setError(describeError(e)),
    );
    return () => {
      alive = false;
    };
  }, [month, rev]);

  const d = data?.month === month ? data : null;
  // นับถึงแค่วันนี้: ค่าใช้จ่ายรายเดือนไม่ถูกหักล่วงหน้าทั้งเดือน
  const rows = d ? summarizeDays(daysOfMonth(month).filter((x) => x <= today), d) : [];
  const total = d ? totalOf(rows) : null;
  const todayRow = rows.find((r) => r.day === today);
  const byItem = d ? byProduct(d.sales, d.costs) : [];
  const maxAbs = Math.max(1, ...rows.map((r) => Math.abs(r.profit)));
  const active = rows.filter((r) => r.sold > 0 || r.cost > 0 || r.expense > 0 || d?.adjustments.some((a) => a.day === r.day));
  const openRow = rows.find((r) => r.day === open);

  const exportCsv = () => {
    const head = ["วันที่", "ขาย(ชิ้น)", "รายรับ", "ต้นทุน", "ค่าใช้จ่าย", "กำไร"];
    const lines = [head, ...rows.map((r) => [r.day, r.sold, r.revenue, r.cost, r.expense, r.profit]), total ? ["รวม", total.sold, total.revenue, total.cost, total.expense, total.profit] : []];
    const csv = "﻿" + lines.map((l) => l.join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `สรุปกำไร-${month}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <>
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
      <div className={m.monthBar}>
        <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setMonth(shiftMonth(month, -1))} aria-label="เดือนก่อน">
          ‹
        </button>
        <span>{monthLabel(month)}</span>
        <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setMonth(shiftMonth(month, 1))} disabled={month >= thisMonth} aria-label="เดือนถัดไป">
          ›
        </button>
        <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setPdf(true)}>
          📄 PDF
        </button>
        <button type="button" className={`${s.btn} ${s.sm}`} onClick={exportCsv} disabled={!d}>
          ⬇️ CSV
        </button>
      </div>
      {pdf && <PdfDialog today={today} month={month} onClose={() => setPdf(false)} />}
      {!d || !total ? (
        <p className={s.muted}>กำลังคำนวณ…</p>
      ) : (
        <>
          <div className={m.hero}>
            <span className={m.hint}>กำไร{month === thisMonth ? "เดือนนี้" : ` ${monthLabel(month)}`}</span>
            <b style={{ color: profitColor(total.profit) }}>{baht(total.profit)}</b>
            <span className={m.hint}>
              รายรับ {baht(total.revenue)} − ทุน {baht(total.cost)} − ค่าใช้จ่าย {baht(total.expense)}
            </span>
            {todayRow && (
              <span className={m.heroToday}>
                วันนี้ ขาย {todayRow.sold} ชิ้น · กำไร {baht(todayRow.profit)}
              </span>
            )}
          </div>
          {/* แท่งแคบบนมือถือ: รายการรายวันข้างล่างคือปุ่มใหญ่ของสิ่งเดียวกัน */}
          <div className={m.bars} role="group" aria-label="กำไรรายวัน">
            {rows.map((r) => (
              <button key={r.day} type="button" className={m.barCol} onClick={() => setOpen(r.day)} disabled={!active.includes(r)} aria-label={`${shortDay(r.day)} กำไร ${baht(r.profit)}`} title={`${shortDay(r.day)}: ${baht(r.profit)}`}>
                <span className={`${m.bar} ${r.profit < 0 ? m.barNeg : ""}`} style={{ height: `${Math.round((Math.abs(r.profit) / maxAbs) * 100)}px` }} />
                <span className={m.barDay}>{Number(r.day.slice(8)) === 1 || Number(r.day.slice(8)) % 5 === 0 ? Number(r.day.slice(8)) : "\u00a0"}</span>
              </button>
            ))}
          </div>
          <h2 className={s.h2}>รายวัน</h2>
          {active.length === 0 ? (
            <p className={s.empty}>เดือนนี้ยังไม่มีรายการ</p>
          ) : (
            <div className={m.list}>
              {[...active].reverse().map((r) => (
                <button key={r.day} type="button" className={`${m.row} ${m.rowBtn}`} onClick={() => setOpen(r.day)}>
                  <span className={m.rowMain}>
                    <span className={m.rowTitle}>{shortDay(r.day)}</span>
                    <span className={m.rowSub}>
                      ขาย {r.sold} ชิ้น · {baht(r.revenue)}
                      {r.expense > 0 && ` · จ่าย ${baht(r.expense)}`}
                    </span>
                  </span>
                  <span className={m.num} style={{ color: profitColor(r.profit) }}>
                    {baht(r.profit)} ›
                  </span>
                </button>
              ))}
            </div>
          )}
          {openRow && <DayDetail day={openRow.day} title={`${shortDay(openRow.day)} · กำไร ${baht(openRow.profit)}`} ledger={d} products={products} onChanged={() => setRev((v) => v + 1)} onClose={() => setOpen(null)} />}
          <h2 className={s.h2}>สินค้ากำไรดี (ก่อนหักค่าใช้จ่าย)</h2>
          {byItem.length === 0 ? (
            <p className={s.empty}>ยังไม่มียอดขาย</p>
          ) : (
            <div className={m.list}>
              {byItem.slice(0, allItems ? byItem.length : 5).map((p) => (
                <div key={p.productId} className={m.row}>
                  <div className={m.rowMain}>
                    <span className={m.rowTitle}>{p.name}</span>
                    <span className={m.rowSub}>
                      ขาย {p.qty} · รับ {baht(p.revenue)}
                    </span>
                  </div>
                  <span className={m.num}>{baht(p.profit)}</span>
                </div>
              ))}
              {byItem.length > 5 && (
                <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setAllItems(!allItems)}>
                  {allItems ? "ย่อ" : `ดูทั้งหมด (${byItem.length})`}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </>
  );
}

/** PDF สรุปกำไรช่วงวัน: ปุ่มลัด / ตั้งแต่–ถึง (ไม่เกิน 366 วัน) → สร้างไฟล์ → กดแชร์/บันทึก (แยกปุ่มเพราะ iPhone ต้องแชร์จากการกดโดยตรง) */
function PdfDialog({ today, month, onClose }: { today: string; month: string; onClose: () => void }) {
  const monthDays = daysOfMonth(month);
  const [from, setFrom] = useState(monthDays[0]);
  const [to, setTo] = useState(month === today.slice(0, 7) ? today : monthDays[monthDays.length - 1]);
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const span = daysBetween(from, to).length;
  const problem = !isDay(from) || !isDay(to) ? "เลือกวันที่ให้ครบ" : from > to ? "วันเริ่มต้องไม่เกินวันสุดท้าย" : to > today ? "เลือกวันในอนาคตไม่ได้" : span > 366 ? "ช่วงยาวสุด 366 วัน" : null;

  const pick = (f: string, t: string) => {
    setFrom(f);
    setTo(t);
    setFile(null);
  };

  const build = async () => {
    if (problem) return;
    setBusy(true);
    setError(null);
    try {
      const [sales, expenses, costs] = await Promise.all([loadSales(from, to), loadExpenses(), loadCosts()]);
      setFile(await buildReportPdf({ from, to, sales, expenses, costs, now: Date.now() }));
    } catch (e) {
      setError(describeError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={s.scrim} role="dialog" aria-modal="true" aria-label="PDF สรุปกำไร" onClick={onClose}>
      <div className={s.dialog} onClick={(e) => e.stopPropagation()}>
        <h2 className={s.h2}>PDF สรุปกำไร</h2>
        <div className={m.cashRow} role="group" aria-label="ช่วงวันลัด">
          {rangePresets(today).map((p) => (
            <button key={p.label} type="button" aria-pressed={from === p.from && to === p.to} onClick={() => pick(p.from, p.to)}>
              {p.label}
            </button>
          ))}
        </div>
        <label className={s.field}>
          ตั้งแต่วันที่
          <input type="date" value={from} max={today} onChange={(e) => pick(e.target.value, to)} />
        </label>
        <label className={s.field}>
          ถึงวันที่
          <input type="date" value={to} max={today} onChange={(e) => pick(from, e.target.value)} />
        </label>
        <p className={problem ? s.error : m.hint}>{problem ?? `${span} วัน`}</p>
        {error && (
          <p className={s.error} role="alert">
            {error}
          </p>
        )}
        {file ? (
          <button type="button" className={`${s.btn} ${s.primary} ${m.saveBtn}`} onClick={() => void shareOrDownload([file])}>
            📤 แชร์ / บันทึก PDF
          </button>
        ) : (
          <button type="button" className={`${s.btn} ${s.primary} ${m.saveBtn}`} disabled={busy || !!problem} onClick={() => void build()}>
            {busy ? "กำลังสร้าง…" : "สร้าง PDF"}
          </button>
        )}
        <button type="button" className={s.btn} onClick={onClose}>
          ปิด
        </button>
      </div>
    </div>
  );
}
