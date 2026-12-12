"use client";

import { useEffect, useState } from "react";
import { baht, bangkokDay, byProduct, daysBetween, daysOfMonth, isDay, rangePresets, shiftMonth, summarizeDays, totalOf, type Adjustment, type CostMap, type Expense, type Sale } from "./model";
import { describeError, loadAdjustments, loadCosts, loadExpenses, loadSales } from "./repo";
import { shareOrDownload } from "@/lib/export";
import { buildReportPdf } from "./reportPdf";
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
const monthLabel = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${Number(ym.slice(0, 4)) + 543}`;

/** สรุป (เจ้าของ): รายวัน/รายเดือน รายรับ − ต้นทุน − ค่าใช้จ่าย − ของเสีย = กำไร + กราฟรายวัน + แยกตามสินค้า + CSV */
export function SummaryTab() {
  const [today] = useState(() => bangkokDay(Date.now()));
  const thisMonth = today.slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const [data, setData] = useState<MonthData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pdf, setPdf] = useState(false);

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
  }, [month]);

  const d = data?.month === month ? data : null;
  const days = daysOfMonth(month);
  const rows = d ? summarizeDays(days, d) : [];
  const total = d ? totalOf(rows) : null;
  const todayRow = rows.find((r) => r.day === today);
  const products = d ? byProduct(d.sales, d.costs) : [];
  const maxAbs = Math.max(1, ...rows.map((r) => Math.abs(r.profit)));
  const active = rows.filter((r) => r.sold > 0 || r.expense > 0 || r.loss > 0);

  const exportCsv = () => {
    const head = ["วันที่", "ขาย(ชิ้น)", "รายรับ", "ต้นทุน", "ค่าใช้จ่าย", "ของเสีย", "กำไร"];
    const lines = [head, ...rows.map((r) => [r.day, r.sold, r.revenue, r.cost, r.expense, r.loss, r.profit]), total ? ["รวม", total.sold, total.revenue, total.cost, total.expense, total.loss, total.profit] : []];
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
      {month === thisMonth && todayRow && (
        <>
          <h2 className={s.h2}>วันนี้</h2>
          <Cards row={todayRow} />
        </>
      )}
      <div className={m.monthBar}>
        <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setMonth(shiftMonth(month, -1))} aria-label="เดือนก่อน">
          ‹
        </button>
        <span>{monthLabel(month)}</span>
        <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setPdf(true)}>
          📄 PDF
        </button>
        <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setMonth(shiftMonth(month, 1))} disabled={month >= thisMonth} aria-label="เดือนถัดไป">
          ›
        </button>
      </div>
      {pdf && <PdfDialog today={today} month={month} onClose={() => setPdf(false)} />}
      {!d || !total ? (
        <p className={s.muted}>กำลังคำนวณ…</p>
      ) : (
        <>
          <Cards row={total} />
          <div className={m.bars} role="img" aria-label="กำไรรายวัน">
            {rows.map((r) => (
              <div key={r.day} className={m.barCol} title={`${r.day}: ${baht(r.profit)}`}>
                <div className={`${m.bar} ${r.profit < 0 ? m.barNeg : ""}`} style={{ height: `${Math.round((Math.abs(r.profit) / maxAbs) * 100)}px`, maxHeight: 100 }} />
                <span className={m.barDay}>{Number(r.day.slice(8))}</span>
              </div>
            ))}
          </div>
          <div className={s.rowBetween}>
            <h2 className={s.h2}>รายวัน</h2>
            <button type="button" className={`${s.btn} ${s.sm}`} onClick={exportCsv}>
              ⬇️ CSV
            </button>
          </div>
          {active.length === 0 ? (
            <p className={s.empty}>เดือนนี้ยังไม่มีรายการ</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {[...active].reverse().map((r) => (
                <div key={r.day} className={m.row}>
                  <div className={m.rowMain}>
                    <span className={m.rowTitle}>{r.day}</span>
                    <span className={m.rowSub}>
                      ขาย {r.sold} ชิ้น · รับ {baht(r.revenue)} · ทุน {baht(r.cost)} · จ่าย {baht(r.expense + r.loss)}
                    </span>
                  </div>
                  <span className={m.num} style={{ color: r.profit < 0 ? "#b3261e" : "#1a7a3c" }}>
                    {baht(r.profit)}
                  </span>
                </div>
              ))}
            </div>
          )}
          <h2 className={s.h2}>แยกตามสินค้า (กำไรก่อนหักค่าใช้จ่าย)</h2>
          {products.length === 0 ? (
            <p className={s.empty}>ยังไม่มียอดขาย</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {products.map((p) => (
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
            </div>
          )}
        </>
      )}
    </>
  );
}

function Cards({ row }: { row: { revenue: number; cost: number; expense: number; loss: number; profit: number; sold: number } }) {
  return (
    <div className={m.sum}>
      <div className={s.stat}>
        รายรับ
        <b>{baht(row.revenue)}</b>
      </div>
      <div className={s.stat}>
        ต้นทุนของที่ขาย
        <b>{baht(row.cost)}</b>
      </div>
      <div className={s.stat}>
        ค่าใช้จ่าย{row.loss > 0 ? " + ของเสีย" : ""}
        <b>{baht(row.expense + row.loss)}</b>
      </div>
      <div className={`${s.stat} ${row.profit < 0 ? m.loss : m.profit}`}>
        กำไร
        <b>{baht(row.profit)}</b>
      </div>
    </div>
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
      const [sales, adjustments, expenses, costs] = await Promise.all([loadSales(from, to), loadAdjustments(from, to), loadExpenses(), loadCosts()]);
      setFile(await buildReportPdf({ from, to, sales, adjustments, expenses, costs, now: Date.now() }));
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
