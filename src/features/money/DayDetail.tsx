"use client";

import { useState } from "react";
import { useAsk } from "@/components/ui/useAsk";
import { adminAsk } from "../admin/askTheme";
import { baht, cleanNumber, cleanText, dayEntries, expenseOnDay, groupOrders, isDay, type Adjustment, type Expense, type Ledger, type Product, type Sale } from "./model";
import { deleteAdjustment, deleteExpense, deleteOrder, deleteSale, describeError, replaceSale, updateAdjustment, updateExpense } from "./repo";
import m from "./money.module.css";
import s from "../admin/admin.module.css";

interface Field {
  label: string;
  value: string;
  type?: "date" | "decimal";
}

interface Editing {
  title: string;
  fields: Field[];
  /** คืน null = ค่าที่กรอกยังใช้ไม่ได้ */
  save: (v: string[]) => (() => Promise<void>) | null;
}

/** หน้าต่างของวันเดียว: ออเดอร์ (แตะดูรายการย่อย) / ค่าใช้จ่าย / ปรับยอด · แก้และลบได้ (สต็อกปรับตาม) */
export function DayDetail({ day, title, ledger, products, onChanged, onClose }: { day: string; title: string; ledger: Ledger & { adjustments: Adjustment[] }; products: Product[]; onChanged: () => void; onClose: () => void }) {
  const [ask, askDialog] = useAsk(adminAsk);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openOrder, setOpenOrder] = useState<string | null>(null);
  const { sales, expenses, adjustments } = dayEntries(ledger, day);
  const orders = groupOrders(sales);

  const run = async (job: () => Promise<void>) => {
    setError(null);
    try {
      await job();
      onChanged();
    } catch (e) {
      setError(describeError(e));
    }
  };

  const remove = async (title: string, body: string, job: () => Promise<void>) => {
    if (await ask({ title, body, ok: "ลบ", cancel: "ไม่ลบ", danger: true })) await run(job);
  };

  const editSale = (x: Sale) =>
    setEditing({
      title: `แก้การขาย ${x.name}`,
      fields: [
        { label: "จำนวน", value: String(x.qty), type: "decimal" },
        { label: "ราคาต่อหน่วย (บาท)", value: String(x.price), type: "decimal" },
      ],
      save: ([q, p]) => {
        const qty = cleanNumber(q, 10_000);
        const price = cleanNumber(p);
        return qty && price !== null ? () => replaceSale(x, qty, price, products) : null;
      },
    });

  const editExpense = (x: Expense) =>
    setEditing({
      title: `แก้ ${x.name}`,
      fields: [
        { label: "รายการ", value: x.name },
        { label: x.monthly ? "จำนวนเงินต่อเดือน (บาท · มีผลกับวันก่อนหน้าด้วย)" : "จำนวนเงิน (บาท)", value: String(x.amount), type: "decimal" },
        ...(x.monthly ? [] : [{ label: "วันที่จ่าย", value: x.day, type: "date" as const }]),
      ],
      save: ([n, a, d = x.day]) => {
        const name = cleanText(n, 60);
        const amount = cleanNumber(a, 100_000_000);
        return name && amount && isDay(d) ? () => updateExpense(x.id, { name, amount, day: d }) : null;
      },
    });

  const editAdjustment = (x: Adjustment) =>
    setEditing({
      title: `แก้การปรับยอด ${x.name}`,
      fields: [
        { label: x.delta < 0 ? "จำนวนที่ลด" : "จำนวนที่เพิ่ม", value: String(Math.abs(x.delta)), type: "decimal" },
        { label: "เหตุผล", value: x.reason },
      ],
      save: ([q, r]) => {
        const qty = cleanNumber(q, 100_000_000);
        return qty ? () => updateAdjustment(x, Math.sign(x.delta) * qty, cleanText(r, 60) || "ปรับยอด", products) : null;
      },
    });

  const row = (key: string, title: string, sub: string, amount: string, onEdit: () => void, onDelete: () => void) => (
    <div key={key} className={m.cartRow}>
      <div className={m.cartName}>
        <span className={m.rowTitle}>{title}</span>
        <span className={m.rowSub}>{sub}</span>
      </div>
      <span className={`${m.num} ${m.cartAmt}`}>{amount}</span>
      <button type="button" className={s.iconBtn} onClick={onEdit} aria-label={`แก้ ${title}`} title="แก้">
        ✏️
      </button>
      <button type="button" className={s.iconBtn} onClick={onDelete} aria-label={`ลบ ${title}`} title="ลบ">
        🗑
      </button>
    </div>
  );

  // หน้าต่างแก้/ยืนยันอยู่นอกแผ่นของวัน: คลิกในนั้นจะไม่ปิดแผ่น
  return (
    <>
      <div className={s.scrim} role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
        <div className={`${s.dialog} ${m.dialogScroll}`} onClick={(e) => e.stopPropagation()}>
          <div className={s.rowBetween} style={{ flexWrap: "nowrap" }}>
            <h2 className={s.h2}>{title}</h2>
            <button type="button" className={s.iconBtn} onClick={onClose} aria-label="ปิด" title="ปิด">
              ✕
            </button>
          </div>
          {error && (
            <p className={s.error} role="alert">
              {error}
            </p>
          )}
          {orders.length + expenses.length + adjustments.length === 0 && <p className={s.empty}>ไม่มีรายการ</p>}
          {orders.map((o) => {
            const sold = o.lines.filter((x) => x.price > 0);
            const names = (sold.length ? sold : o.lines).map((x) => `${x.name} ×${x.qty}`).join(", ");
            const expanded = openOrder === o.key;
            return (
              <div key={o.key}>
                <button type="button" className={`${m.cartRow} ${m.rowBtn}`} onClick={() => setOpenOrder(expanded ? null : o.key)} aria-expanded={expanded}>
                  <span className={m.cartName}>
                    <span className={m.rowTitle}>{names}</span>
                    <span className={m.rowSub}>
                      {new Date(o.at).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" })}
                      {!sold.length && " · วัสดุที่ใช้"}
                    </span>
                  </span>
                  <span className={`${m.num} ${m.cartAmt}`}>
                    {baht(o.total)} {expanded ? "▾" : "▸"}
                  </span>
                </button>
                {expanded && (
                  <div className={m.matBox}>
                    {o.lines.map((x) =>
                      row(
                        x.id,
                        `${x.name} × ${x.qty}`,
                        x.price > 0 ? `ชิ้นละ ${baht(x.price)}` : "วัสดุที่ใช้",
                        baht(x.qty * x.price),
                        () => editSale(x),
                        () => void remove("ลบรายการขายนี้?", `${x.name} × ${x.qty} · สต็อกจะคืนให้`, () => deleteSale(x, products)),
                      ),
                    )}
                    {o.lines.length > 1 && (
                      <button type="button" className={m.linkBtn} onClick={() => void remove("ลบทั้งออเดอร์นี้?", `${names} (${baht(o.total)}) · สต็อกจะคืนให้`, () => deleteOrder(o.lines, products))}>
                        ลบทั้งออเดอร์
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
      {expenses.map((x) =>
        row(
          x.id,
          x.name,
          x.monthly ? `ค่าใช้จ่ายรายเดือน ${baht(x.amount)} (ส่วนเฉลี่ยของวันนี้)` : "ค่าใช้จ่าย",
          baht(expenseOnDay(x, day)),
          () => editExpense(x),
          () => void remove(`ลบ "${x.name}"?`, x.monthly ? "รายการรายเดือนจะหายจากรายงานทุกวัน ไม่ใช่แค่วันนี้" : "รายงานจะไม่นับค่าใช้จ่ายนี้อีก", () => deleteExpense(x.id)),
        ),
      )}
      {adjustments.map((x) =>
        row(
          x.id,
          `${x.name} ${x.delta > 0 ? "+" : ""}${x.delta}`,
          `ปรับยอด: ${x.reason} · ไม่คิดในกำไร`,
          "",
          () => editAdjustment(x),
          () => void remove("ลบการปรับยอดนี้?", `${x.name} ${x.delta > 0 ? "+" : ""}${x.delta} · สต็อกจะกลับเป็นก่อนปรับ`, () => deleteAdjustment(x, products)),
        ),
      )}
        </div>
      </div>
      {editing && (
        <EditDialog
          editing={editing}
          onClose={() => setEditing(null)}
          onSave={(job) => {
            setEditing(null);
            void run(job);
          }}
        />
      )}
      {askDialog}
    </>
  );
}

function EditDialog({ editing, onClose, onSave }: { editing: Editing; onClose: () => void; onSave: (job: () => Promise<void>) => void }) {
  const [values, setValues] = useState(editing.fields.map((f) => f.value));
  const job = editing.save(values);
  return (
    <div className={s.scrim} role="dialog" aria-modal="true" aria-label={editing.title} onClick={onClose}>
      <div className={`${s.dialog} ${m.dialogScroll}`} onClick={(e) => e.stopPropagation()}>
        <h2 className={s.h2}>{editing.title}</h2>
        {editing.fields.map((f, i) => (
          <label key={f.label} className={s.field}>
            {f.label}
            <input type={f.type === "date" ? "date" : "text"} inputMode={f.type === "decimal" ? "decimal" : undefined} value={values[i]} onChange={(e) => setValues(values.map((v, j) => (j === i ? e.target.value : v)))} />
          </label>
        ))}
        <div className={s.btnRow}>
          <button type="button" className={`${s.btn} ${s.primary}`} disabled={!job} onClick={() => job && onSave(job)}>
            บันทึก
          </button>
          <button type="button" className={s.btn} onClick={onClose}>
            ยกเลิก
          </button>
        </div>
      </div>
    </div>
  );
}
