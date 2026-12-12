"use client";

import { useEffect, useState } from "react";
import { useAsk } from "@/components/ui/useAsk";
import { adminAsk } from "../admin/askTheme";
import { baht, bangkokDay, cleanNumber, isLow, type Product, type Sale } from "./model";
import { deleteSale, describeError, recordSale, subscribeSalesOfDay } from "./repo";
import m from "./money.module.css";
import s from "../admin/admin.module.css";

/** บันทึกขาย: แตะสินค้า → เลือกจำนวน (แก้ราคาได้) → ขาย · สต็อกตัดให้เอง · ลบรายการที่กรอกผิดได้ (สต็อกคืน) */
export function SellTab({ products }: { products: Product[] }) {
  const [ask, askDialog] = useAsk(adminAsk);
  const [today] = useState(() => bangkokDay(Date.now()));
  const [day, setDay] = useState(today);
  const [sales, setSales] = useState<{ day: string; list: Sale[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<Product | null>(null);

  useEffect(() => {
    return subscribeSalesOfDay(
      day,
      (list) => setSales({ day, list }),
      (msg) => setError(msg),
    );
  }, [day]);

  const list = sales?.day === day ? sales.list : null;
  const sellable = products.filter((p) => p.active && p.price !== null);
  const revenue = (list ?? []).reduce((a, x) => a + x.qty * x.price, 0);
  const count = (list ?? []).reduce((a, x) => a + x.qty, 0);

  const remove = async (x: Sale) => {
    const ok = await ask({ title: "ลบรายการขายนี้?", body: `${x.name} × ${x.qty} (${baht(x.qty * x.price)}) · สต็อกจะคืนให้`, ok: "ลบ", cancel: "ไม่ลบ", danger: true });
    if (!ok) return;
    try {
      await deleteSale(x, products);
    } catch (e) {
      setError(describeError(e));
    }
  };

  return (
    <>
      <div className={s.rowBetween}>
        <label className={s.fieldInline}>
          วันที่
          <input type="date" value={day} max={today} onChange={(e) => e.target.value && setDay(e.target.value)} style={{ width: 160 }} />
        </label>
        <span className={m.num} aria-live="polite">
          {day === today ? "วันนี้" : "วันนั้น"} ขาย {count} ชิ้น · {baht(revenue)}
        </span>
      </div>
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
      {sellable.length === 0 ? (
        <p className={s.empty}>ยังไม่มีสินค้าที่ตั้งราคาขาย · เจ้าของเพิ่มสินค้าได้ในแท็บ &quot;สต็อก&quot;</p>
      ) : (
        <div className={m.grid}>
          {sellable.map((p) => (
            <button key={p.id} type="button" className={m.tile} onClick={() => setPicked(p)}>
              <span className={m.tileName}>{p.name}</span>
              <span className={m.tilePrice}>{baht(p.price ?? 0)}</span>
              {p.qty !== null && (
                <span className={`${s.pill} ${p.qty <= 0 ? m.out : isLow(p) ? m.low : s.toneMute}`}>
                  {p.qty <= 0 ? "หมด" : `เหลือ ${p.qty} ${p.unit}`}
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      <h2 className={s.h2}>รายการขาย{day === today ? "วันนี้" : ` ${day}`}</h2>
      {list === null ? (
        <p className={s.muted}>กำลังโหลด…</p>
      ) : list.length === 0 ? (
        <p className={s.empty}>ยังไม่มีรายการขาย</p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {list.map((x) => (
            <div key={x.id} className={m.row}>
              <div className={m.rowMain}>
                <span className={m.rowTitle}>
                  {x.name} × {x.qty}
                </span>
                <span className={m.rowSub}>
                  {new Date(x.at).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" })} · {baht(x.price)}/หน่วย
                </span>
              </div>
              <span className={m.num}>{baht(x.qty * x.price)}</span>
              <button type="button" className={s.iconBtn} onClick={() => void remove(x)} aria-label={`ลบรายการขาย ${x.name}`} title="ลบ">
                🗑
              </button>
            </div>
          ))}
        </div>
      )}
      {picked && <SellDialog product={picked} all={products} day={day} onClose={() => setPicked(null)} />}
      {askDialog}
    </>
  );
}

function SellDialog({ product, all, day, onClose }: { product: Product; all: Product[]; day: string; onClose: () => void }) {
  const [qty, setQty] = useState("1");
  const [price, setPrice] = useState(String(product.price ?? 0));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const n = cleanNumber(qty, 10_000);
  const pr = cleanNumber(price, 1_000_000);
  const ok = n !== null && n > 0 && pr !== null;
  const short = product.qty !== null && n !== null && n > product.qty;

  const go = async () => {
    if (!ok || n === null || pr === null) return;
    setBusy(true);
    setError(null);
    try {
      await recordSale(product, n, pr, day, all);
      onClose();
    } catch (e) {
      setError(describeError(e));
      setBusy(false);
    }
  };

  return (
    <div className={s.scrim} role="dialog" aria-modal="true" aria-label={`ขาย ${product.name}`} onClick={onClose}>
      <div className={s.dialog} onClick={(e) => e.stopPropagation()}>
        <h2 className={s.h2}>{product.name}</h2>
        <div className={m.stepper}>
          <button type="button" aria-label="ลด" onClick={() => setQty(String(Math.max(1, (n ?? 1) - 1)))}>
            −
          </button>
          <input inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} aria-label="จำนวน" />
          <button type="button" aria-label="เพิ่ม" onClick={() => setQty(String((n ?? 0) + 1))}>
            +
          </button>
        </div>
        <label className={s.field}>
          ราคาต่อหน่วย (แก้ได้ เช่น ลดราคา)
          <input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
        </label>
        <p className={m.total}>{ok ? baht((n ?? 0) * (pr ?? 0)) : "—"}</p>
        {short && <p className={m.hint}>⚠️ สต็อกเหลือ {product.qty} {product.unit} ขายเกินจะติดลบ</p>}
        {error && (
          <p className={s.error} role="alert">
            {error}
          </p>
        )}
        <div className={s.btnRow}>
          <button type="button" className={`${s.btn} ${s.primary}`} disabled={!ok || busy} onClick={() => void go()}>
            {busy ? "กำลังบันทึก…" : "ขาย"}
          </button>
          <button type="button" className={s.btn} onClick={onClose}>
            ยกเลิก
          </button>
        </div>
      </div>
    </div>
  );
}
