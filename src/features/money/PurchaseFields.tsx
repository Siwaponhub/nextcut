"use client";

import { useState } from "react";
import { baht, cleanNumber, purchaseTotal, unitCostOf } from "./model";
import m from "./money.module.css";
import s from "../admin/admin.module.css";

type Mode = "total" | "unit" | "pack";
const KEY = "nextcut.purchaseMode";

function readMode(): Mode {
  try {
    const v = localStorage.getItem(KEY);
    return v === "unit" || v === "pack" ? v : "total";
  } catch {
    return "total";
  }
}

/** กรอกจำนวน + ราคา (รวม หรือ ต่อชิ้น) → ส่งจำนวนกับราคาซื้อรวมให้ฟอร์มที่เรียก · จำโหมดล่าสุดไว้ในเครื่อง */
export function usePurchase(initialPackSize?: number | null) {
  const [qty, setQty] = useState("");
  const [price, setPrice] = useState("");
  const [packSize, setPackSize] = useState(initialPackSize ? String(initialPackSize) : "");
  const [loose, setLoose] = useState("");
  const [loosePrice, setLoosePrice] = useState("");
  const [mode, setModeState] = useState<Mode>(readMode);
  const setMode = (v: Mode) => {
    setModeState(v);
    try {
      localStorage.setItem(KEY, v);
    } catch {
      /* ไม่เป็นไร ใช้ได้ต่อโดยไม่จำ */
    }
  };
  const entered = cleanNumber(qty);
  const size = cleanNumber(packSize);
  const p = cleanNumber(price);
  // โหมดแพ็ค: qty ที่กรอก = จำนวนแพ็ค → จำนวนชิ้น = แพ็ค × ชิ้นต่อแพ็ค · ราคา = ต่อแพ็ค
  // + เศษที่ไม่ครบแพ็ค (ชิ้นเดี่ยว): ราคาเศษรวมที่กรอก หรือถ้าว่าง = ราคาแพ็ค ÷ ชิ้นต่อแพ็ค × จำนวนเศษ
  const packs = mode === "pack" && qty.trim() === "" ? 0 : entered;
  const looseN = loose.trim() === "" ? 0 : cleanNumber(loose);
  const looseTotalIn = loosePrice.trim() === "" ? null : cleanNumber(loosePrice);
  let q: number | null;
  let total: number | null;
  if (mode === "pack") {
    const ok = packs !== null && looseN !== null && size !== null && size > 0 && p !== null && (loosePrice.trim() === "" || looseTotalIn !== null);
    q = ok ? packs * size + looseN : null;
    total = ok ? Math.round((packs * p + (looseTotalIn ?? (looseN * p) / size)) * 1e4) / 1e4 : null;
  } else {
    q = entered;
    total = entered !== null && p !== null ? purchaseTotal(entered, p, mode === "total" ? "total" : "unit") : null;
  }
  return { qty, setQty, price, setPrice, packSize, setPackSize, loose, setLoose, loosePrice, setLoosePrice, mode, setMode, q, total, size };
}

export function PurchaseFields({ unit, st, autoFocus }: { unit: string; st: ReturnType<typeof usePurchase>; autoFocus?: boolean }) {
  const u = unit || "หน่วย";
  const pack = st.mode === "pack";
  return (
    <>
      <div className={m.seg} role="group" aria-label="วิธีกรอกราคา">
        <button type="button" aria-pressed={st.mode === "total"} onClick={() => st.setMode("total")}>
          ราคารวม
        </button>
        <button type="button" aria-pressed={st.mode === "unit"} onClick={() => st.setMode("unit")}>
          ต่อ{u}
        </button>
        <button type="button" aria-pressed={pack} onClick={() => st.setMode("pack")}>
          เป็นแพ็ค
        </button>
      </div>
      {pack && (
        <label className={s.field}>
          {u}ต่อแพ็ค
          <input inputMode="decimal" value={st.packSize} onChange={(e) => st.setPackSize(e.target.value)} placeholder="เช่น 5" />
        </label>
      )}
      <label className={s.field}>
        {pack ? "ซื้อกี่แพ็ค (ไม่มี = เว้นว่าง)" : `จำนวนที่ซื้อ (${u})`}
        <input inputMode="decimal" value={st.qty} onChange={(e) => st.setQty(e.target.value)} autoFocus={autoFocus} />
      </label>
      <label className={s.field}>
        {pack ? "ราคาต่อแพ็ค (บาท)" : st.mode === "unit" ? `ราคาต่อ${u} (บาท)` : "ราคาซื้อรวม (บาท)"}
        <input inputMode="decimal" value={st.price} onChange={(e) => st.setPrice(e.target.value)} />
      </label>
      {pack && (
        <>
          <label className={s.field}>
            + {u}เดี่ยว/เศษที่ไม่ครบแพ็ค (ไม่บังคับ)
            <input inputMode="decimal" value={st.loose} onChange={(e) => st.setLoose(e.target.value)} placeholder="เช่น 3" />
          </label>
          {st.loose.trim() !== "" && (
            <label className={s.field}>
              ราคาเศษรวม (บาท · ว่าง = คิดตามสัดส่วนของราคาแพ็ค)
              <input inputMode="decimal" value={st.loosePrice} onChange={(e) => st.setLoosePrice(e.target.value)} />
            </label>
          )}
        </>
      )}
      {st.q !== null && st.q > 0 && st.total !== null && (
        <p className={m.hint}>
          ราคาซื้อรวม {baht(st.total)} · {st.q} {u} · {baht(unitCostOf(st.total, st.q))} ต่อ{u}
        </p>
      )}
    </>
  );
}
