"use client";

import { useState } from "react";
import { baht, cleanNumber, purchaseTotal, unitCostOf } from "./model";
import m from "./money.module.css";
import s from "../admin/admin.module.css";

type Mode = "total" | "unit";
const KEY = "nextcut.purchaseMode";

function readMode(): Mode {
  try {
    return localStorage.getItem(KEY) === "unit" ? "unit" : "total";
  } catch {
    return "total";
  }
}

/** กรอกจำนวน + ราคา (รวม หรือ ต่อชิ้น) → ส่งจำนวนกับราคาซื้อรวมให้ฟอร์มที่เรียก · จำโหมดล่าสุดไว้ในเครื่อง */
export function usePurchase() {
  const [qty, setQty] = useState("");
  const [price, setPrice] = useState("");
  const [mode, setModeState] = useState<Mode>(readMode);
  const setMode = (v: Mode) => {
    setModeState(v);
    try {
      localStorage.setItem(KEY, v);
    } catch {
      /* ไม่เป็นไร ใช้ได้ต่อโดยไม่จำ */
    }
  };
  const q = cleanNumber(qty);
  const p = cleanNumber(price);
  const total = q !== null && p !== null ? purchaseTotal(q, p, mode) : null;
  return { qty, setQty, price, setPrice, mode, setMode, q, total };
}

export function PurchaseFields({ unit, st, autoFocus }: { unit: string; st: ReturnType<typeof usePurchase>; autoFocus?: boolean }) {
  const u = unit || "หน่วย";
  return (
    <>
      <label className={s.field}>
        จำนวนที่ซื้อ ({u})
        <input inputMode="decimal" value={st.qty} onChange={(e) => st.setQty(e.target.value)} autoFocus={autoFocus} />
      </label>
      <div className={m.seg} role="group" aria-label="วิธีกรอกราคา">
        <button type="button" aria-pressed={st.mode === "total"} onClick={() => st.setMode("total")}>
          กรอกราคารวม
        </button>
        <button type="button" aria-pressed={st.mode === "unit"} onClick={() => st.setMode("unit")}>
          กรอกราคาต่อ{u}
        </button>
      </div>
      <label className={s.field}>
        {st.mode === "unit" ? `ราคาต่อ${u} (บาท)` : "ราคาซื้อรวม (บาท)"}
        <input inputMode="decimal" value={st.price} onChange={(e) => st.setPrice(e.target.value)} />
      </label>
      {st.q !== null && st.q > 0 && st.total !== null && (
        <p className={m.hint}>
          ราคาซื้อรวม {baht(st.total)} · {baht(unitCostOf(st.total, st.q))} ต่อ{u}
        </p>
      )}
    </>
  );
}
