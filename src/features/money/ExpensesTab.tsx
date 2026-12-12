"use client";

import { useEffect, useState } from "react";
import { useAsk } from "@/components/ui/useAsk";
import { adminAsk } from "../admin/askTheme";
import { baht, bangkokDay, cleanNumber, cleanText, daysInMonth, spreadOverMonths, type Expense } from "./model";
import { addExpense, deleteExpense, describeError, loadExpenses, stopExpense } from "./repo";
import m from "./money.module.css";
import s from "../admin/admin.module.css";

/** ค่าใช้จ่าย (เจ้าของ): กรอกอิสระ · ติ๊ก "ประจำทุกเดือน" = หารเฉลี่ยตามจำนวนวันของเดือน (ค่าเช่า ค่าพนักงาน ค่าแอป) */
export function ExpensesTab() {
  const [ask, askDialog] = useAsk(adminAsk);
  const [today] = useState(() => bangkokDay(Date.now()));
  const [rev, setRev] = useState(0);
  const [list, setList] = useState<{ rev: number; items: Expense[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [day, setDay] = useState(today);
  const [monthly, setMonthly] = useState(false);
  const [durable, setDurable] = useState(false);
  const [life, setLife] = useState("12");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    loadExpenses().then(
      (items) => alive && setList({ rev, items }),
      (e) => alive && setError(describeError(e)),
    );
    return () => {
      alive = false;
    };
  }, [rev]);

  const items = list?.rev === rev ? list.items : null;
  const amt = cleanNumber(amount, 100_000_000);
  const lifeN = cleanNumber(life, 600);
  const lifeOk = !durable || (lifeN !== null && Number.isInteger(lifeN) && lifeN >= 1);
  const ok = cleanText(name, 60).length > 0 && amt !== null && amt > 0 && !!day && lifeOk;

  const add = async () => {
    if (!ok || amt === null) return;
    setBusy(true);
    setError(null);
    try {
      if (durable && lifeN !== null) await addExpense({ name: cleanText(name, 60), monthly: true, ...spreadOverMonths(amt, lifeN, day) });
      else await addExpense({ name: cleanText(name, 60), amount: amt, day, monthly });
      setName("");
      setAmount("");
      setMonthly(false);
      setDurable(false);
      setRev((r) => r + 1);
    } catch (e) {
      setError(describeError(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (x: Expense) => {
    if (!(await ask({ title: `ลบ "${x.name}"?`, body: "รายงานย้อนหลังจะไม่นับค่าใช้จ่ายนี้อีก", ok: "ลบ", cancel: "ไม่ลบ", danger: true }))) return;
    try {
      await deleteExpense(x.id);
      setRev((r) => r + 1);
    } catch (e) {
      setError(describeError(e));
    }
  };

  const stop = async (x: Expense) => {
    if (!(await ask({ title: `หยุด "${x.name}"?`, body: `จะไม่คิดตั้งแต่พรุ่งนี้เป็นต้นไป (วันก่อนหน้ายังนับตามเดิม)`, ok: "หยุด", cancel: "ยกเลิก" }))) return;
    try {
      await stopExpense(x.id, today);
      setRev((r) => r + 1);
    } catch (e) {
      setError(describeError(e));
    }
  };

  const recurring = (items ?? []).filter((x) => x.monthly).sort((a, b) => (a.until ? 1 : 0) - (b.until ? 1 : 0) || b.day.localeCompare(a.day));
  const once = (items ?? []).filter((x) => !x.monthly).sort((a, b) => b.day.localeCompare(a.day));
  const perDay = recurring.filter((x) => !x.until || x.until >= today).reduce((a, x) => a + x.amount / daysInMonth(today.slice(0, 7)), 0);

  return (
    <>
      <div className={s.card} style={{ width: "min(100%, 520px)" }}>
        <h2 className={s.h2}>เพิ่มค่าใช้จ่าย</h2>
        <label className={s.field}>
          รายการ
          <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="เช่น ค่าเช่าที่ ค่าไฟ ค่าพนักงาน" />
        </label>
        <label className={s.field}>
          {durable ? "ราคาที่ซื้อ (บาท)" : "จำนวนเงิน (บาท)"}
          <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <label className={s.field}>
          {monthly && !durable ? "เริ่มคิดตั้งแต่วันที่" : durable ? "วันที่ซื้อ" : "วันที่จ่าย"}
          <input type="date" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} />
        </label>
        <label className={s.fieldInline}>
          <input type="checkbox" checked={monthly && !durable} onChange={(e) => { setMonthly(e.target.checked); setDurable(false); }} />
          ประจำทุกเดือน (หารเฉลี่ยตามวัน)
        </label>
        <label className={s.fieldInline}>
          <input type="checkbox" checked={durable} onChange={(e) => { setDurable(e.target.checked); setMonthly(false); }} />
          ของใช้ได้นาน (กรรไกร ที่หนีบ) · ทยอยคิดทีละเดือน
        </label>
        {durable && (
          <label className={s.field}>
            ใช้ได้กี่เดือน
            <input inputMode="numeric" value={life} onChange={(e) => setLife(e.target.value)} />
          </label>
        )}
        {durable && amt !== null && amt > 0 && lifeN !== null && lifeN >= 1 && <p className={m.hint}>≈ {baht(amt / lifeN)} ต่อเดือน นาน {lifeN} เดือน</p>}
        {monthly && !durable && amt !== null && amt > 0 && <p className={m.hint}>≈ {baht(amt / daysInMonth(day.slice(0, 7)))} ต่อวัน</p>}
        {error && (
          <p className={s.error} role="alert">
            {error}
          </p>
        )}
        <button type="button" className={`${s.btn} ${s.primary}`} disabled={!ok || busy} onClick={() => void add()}>
          {busy ? "กำลังบันทึก…" : "เพิ่ม"}
        </button>
      </div>

      <h2 className={s.h2}>รายการประจำเดือน {perDay > 0 && <span className={m.hint}>· ตอนนี้ ≈ {baht(perDay)}/วัน</span>}</h2>
      {items === null ? (
        <p className={s.muted}>กำลังโหลด…</p>
      ) : recurring.length === 0 ? (
        <p className={s.empty}>ยังไม่มี</p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {recurring.map((x) => (
            <div key={x.id} className={m.row} style={x.until && x.until < today ? { opacity: 0.6 } : undefined}>
              <div className={m.rowMain}>
                <span className={m.rowTitle}>{x.name}</span>
                <span className={m.rowSub}>
                  เริ่ม {x.day}
                  {x.until ? ` · หยุด ${x.until}` : " · ต่อเนื่อง"}
                </span>
              </div>
              <span className={m.num}>{baht(x.amount)}/เดือน</span>
              {!x.until && (
                <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => void stop(x)}>
                  หยุด
                </button>
              )}
              <button type="button" className={s.iconBtn} onClick={() => void remove(x)} aria-label={`ลบ ${x.name}`} title="ลบ">
                🗑
              </button>
            </div>
          ))}
        </div>
      )}

      <h2 className={s.h2}>จ่ายครั้งเดียว</h2>
      {items !== null && once.length === 0 ? (
        <p className={s.empty}>ยังไม่มี</p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {once.slice(0, 60).map((x) => (
            <div key={x.id} className={m.row}>
              <div className={m.rowMain}>
                <span className={m.rowTitle}>{x.name}</span>
                <span className={m.rowSub}>{x.day}</span>
              </div>
              <span className={m.num}>{baht(x.amount)}</span>
              <button type="button" className={s.iconBtn} onClick={() => void remove(x)} aria-label={`ลบ ${x.name}`} title="ลบ">
                🗑
              </button>
            </div>
          ))}
        </div>
      )}
      {askDialog}
    </>
  );
}
