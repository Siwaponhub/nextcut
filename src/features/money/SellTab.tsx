"use client";

import { useEffect, useState } from "react";
import { useAsk } from "@/components/ui/useAsk";
import { adminAsk } from "../admin/askTheme";
import { baht, bangkokDay, cartPriced, changeDue, cleanNumber, groupOrders, isLow, isMaterial, linesTotal, quickCash, sellableGroups, type Order, type PricedLine, type Product, type Sale, type Tier } from "./model";
import { deleteOrder, describeError, recordOrder, subscribeSalesOfDay } from "./repo";
import m from "./money.module.css";
import s from "../admin/admin.module.css";

/** ตะกร้า: แถวละสินค้า ตามลำดับที่จิ้ม (ลำดับนี้ใช้ตัดสินว่าชิ้นไหนเป็น "ชิ้นแรก" ของกลุ่มราคา) · price = ราคาที่แก้เอง */
type Entry = { id: string; qty: number; price?: string };

/**
 * บันทึกขายแบบหน้าร้าน: จิ้มสินค้า = +1 เข้าตะกร้าทันที (ทุกแบบในกลุ่มราคาก็จิ้มได้เลย) ·
 * ปรับจำนวน / วัสดุที่ใช้ / แก้ราคา / เงินทอน ทำในตะกร้าที่เดียว · รายการวันนี้รวมเป็นออเดอร์
 */
export function SellTab({ products }: { products: Product[] }) {
  const [ask, askDialog] = useAsk(adminAsk);
  const [today] = useState(() => bangkokDay(Date.now()));
  const [day, setDay] = useState(today);
  const [sales, setSales] = useState<{ day: string; list: Sale[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cart, setCart] = useState<Entry[]>([]);
  const [mats, setMats] = useState<Record<string, number>>({});
  const [paying, setPaying] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    return subscribeSalesOfDay(
      day,
      (list) => setSales({ day, list }),
      (msg) => setError(msg),
    );
  }, [day]);

  const list = sales?.day === day ? sales.list : null;
  const orders = groupOrders(list ?? []);
  const groups = sellableGroups(products);
  const tiers = new Map<string, Tier>(groups.map((g) => [g.group, g.tier]));
  const groupedIds = new Set(groups.flatMap((g) => g.members.map((p) => p.id)));
  const sellable = products.filter((p) => p.active && p.price !== null && !p.group && !groupedIds.has(p.id));
  const materials = products.filter(isMaterial);
  const revenue = orders.reduce((a, o) => a + o.total, 0);
  const count = orders.reduce((a, o) => a + o.count, 0);

  const byId = new Map(products.map((p) => [p.id, p]));
  const entries = cart.flatMap((e) => {
    const product = byId.get(e.id);
    return product ? [{ product, qty: e.qty, price: e.price === undefined ? undefined : cleanNumber(e.price, 1_000_000) }] : [];
  });
  const priced = cartPriced(entries, tiers);
  const total = linesTotal(priced);
  const pieces = entries.reduce((a, e) => a + e.qty, 0);
  const qtyOf = (id: string) => cart.find((e) => e.id === id)?.qty ?? 0;

  const tap = (p: Product) => {
    setDone(null);
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(12);
    setCart((c) => (c.some((e) => e.id === p.id) ? c.map((e) => (e.id === p.id ? { ...e, qty: e.qty + 1 } : e)) : [...c, { id: p.id, qty: 1 }]));
  };

  const clear = () => {
    setCart([]);
    setMats({});
    setPaying(false);
  };

  const removeOrder = async (o: Order) => {
    const what = o.lines.map((x) => `${x.name} × ${x.qty}`).join(", ");
    const ok = await ask({ title: "ลบออเดอร์นี้?", body: `${what} (${baht(o.total)}) · สต็อกจะคืนให้`, ok: "ลบ", cancel: "ไม่ลบ", danger: true });
    if (!ok) return;
    try {
      await deleteOrder(o.lines, products);
    } catch (e) {
      setError(describeError(e));
    }
  };

  const tile = (p: Product, price: string | null) => {
    const n = qtyOf(p.id);
    const left = p.qty === null ? null : p.qty - n;
    return (
      <button key={p.id} type="button" className={`${m.tile} ${n > 0 ? m.tileOn : ""}`} onClick={() => tap(p)} aria-label={`เพิ่ม ${p.name} 1 ${p.unit}${n > 0 ? ` (ในตะกร้า ${n})` : ""}`}>
        {n > 0 && <span className={m.badge}>{n}</span>}
        <span className={m.tileName}>{p.name}</span>
        {price && <span className={m.tilePrice}>{price}</span>}
        {left !== null && <span className={`${s.pill} ${left <= 0 ? m.out : isLow({ qty: left, lowAt: p.lowAt }) ? m.low : s.toneMute}`}>{left <= 0 ? "หมด" : `เหลือ ${left} ${p.unit}`}</span>}
      </button>
    );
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
      {done && (
        <p className={m.done} role="status">
          {done}
        </p>
      )}
      {sellable.length === 0 && groups.length === 0 ? (
        <p className={s.empty}>ยังไม่มีสินค้าที่ตั้งราคาขาย · เจ้าของเพิ่มสินค้าได้ในแท็บ &quot;สต็อก&quot;</p>
      ) : (
        <>
          <p className={m.hint}>จิ้มสินค้า = ใส่ตะกร้า 1 ชิ้น · ปรับจำนวนและวัสดุในตะกร้า</p>
          {groups.map((g) => (
            <section key={g.group} className={m.section}>
              <h3 className={m.sectionHead}>
                {g.group}
                <span>
                  ชิ้นแรก {baht(g.tier.first)} · ถัดไป {baht(g.tier.next)}
                </span>
              </h3>
              <div className={m.grid}>{g.members.map((p) => tile(p, null))}</div>
            </section>
          ))}
          {sellable.length > 0 && (
            <section className={m.section}>
              {groups.length > 0 && <h3 className={m.sectionHead}>สินค้าอื่น</h3>}
              <div className={m.grid}>{sellable.map((p) => tile(p, baht(p.price ?? 0)))}</div>
            </section>
          )}
        </>
      )}

      <h2 className={s.h2}>ออเดอร์{day === today ? "วันนี้" : ` ${day}`}</h2>
      {list === null ? (
        <p className={s.muted}>กำลังโหลด…</p>
      ) : orders.length === 0 ? (
        <p className={s.empty}>ยังไม่มีรายการขาย</p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {orders.map((o) => {
            const sold = o.lines.filter((x) => x.price > 0);
            const used = o.lines.filter((x) => x.price === 0);
            const expanded = open === o.key;
            return (
              <div key={o.key} className={m.row}>
                <button type="button" className={m.orderBtn} onClick={() => setOpen(expanded ? null : o.key)} aria-expanded={expanded}>
                  <span className={m.rowTitle}>
                    {new Date(o.at).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" })} · {sold.map((x) => `${x.name} ×${x.qty}`).join(", ") || "วัสดุที่ใช้"}
                  </span>
                  {used.length > 0 && <span className={m.rowSub}>วัสดุ: {used.map((x) => `${x.name} ${x.qty}`).join(", ")}</span>}
                  {expanded &&
                    sold.map((x) => (
                      <span key={x.id} className={m.rowSub}>
                        {x.name} × {x.qty} @ {baht(x.price)} = {baht(x.qty * x.price)}
                      </span>
                    ))}
                </button>
                <span className={m.num}>{baht(o.total)}</span>
                <button type="button" className={s.iconBtn} onClick={() => void removeOrder(o)} aria-label="ลบออเดอร์นี้" title="ลบ">
                  🗑
                </button>
              </div>
            );
          })}
        </div>
      )}

      {pieces > 0 && <div style={{ height: 96 }} aria-hidden />}
      {pieces > 0 && !paying && (
        <button type="button" className={m.cartBar} onClick={() => setPaying(true)}>
          <span className={m.barCount}>🛒 {pieces} ชิ้น</span>
          <b className={m.barTotal}>{baht(total)}</b>
          <span className={m.barGo}>ตะกร้า ›</span>
        </button>
      )}

      {paying && (
        <Cart
          cart={cart}
          setCart={setCart}
          byId={byId}
          priced={priced}
          total={total}
          materials={materials}
          mats={mats}
          setMats={setMats}
          day={day}
          products={products}
          onClose={() => setPaying(false)}
          onSaved={(msg) => {
            clear();
            setDone(msg);
          }}
          onClear={clear}
        />
      )}
      {askDialog}
    </>
  );
}

/** ตะกร้า: −/+ ทุกแถว (0 = เอาออก) · วัสดุที่ใช้ −/+ · ยอดชำระ · ปุ่มเงินลัด/เงินทอน · บันทึกครั้งเดียว */
function Cart({
  cart,
  setCart,
  byId,
  priced,
  total,
  materials,
  mats,
  setMats,
  day,
  products,
  onClose,
  onSaved,
  onClear,
}: {
  cart: Entry[];
  setCart: (c: Entry[]) => void;
  byId: Map<string, Product>;
  priced: PricedLine[];
  total: number;
  materials: Product[];
  mats: Record<string, number>;
  setMats: (m: Record<string, number>) => void;
  day: string;
  products: Product[];
  onClose: () => void;
  onSaved: (msg: string) => void;
  onClear: () => void;
}) {
  const [given, setGiven] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const givenN = cleanNumber(given, 100_000_000);
  const change = changeDue(total, givenN);
  const pricesOk = cart.every((e) => e.price === undefined || cleanNumber(e.price, 1_000_000) !== null);
  const lineTotal = (id: string) => linesTotal(priced.filter((l) => l.product.id === id));

  const setQty = (id: string, qty: number) => {
    const next = qty <= 0 ? cart.filter((e) => e.id !== id) : cart.map((e) => (e.id === id ? { ...e, qty } : e));
    setCart(next);
    if (next.length === 0) onClose();
  };
  const setPrice = (id: string, price: string) => setCart(cart.map((e) => (e.id === id ? { ...e, price } : e)));
  const bump = (id: string, d: number) => setMats({ ...mats, [id]: Math.max(0, (mats[id] ?? 0) + d) });

  const save = async () => {
    if (priced.length === 0 || !pricesOk) return;
    setSaving(true);
    setError(null);
    try {
      const used: PricedLine[] = materials.flatMap((p) => ((mats[p.id] ?? 0) > 0 ? [{ product: p, qty: mats[p.id], price: 0 }] : []));
      await recordOrder([...priced, ...used], day, products);
      onSaved(`✅ บันทึกแล้ว ${baht(total)}${change !== null && change > 0 ? ` · ทอน ${baht(change)}` : ""}`);
    } catch (e) {
      setError(describeError(e));
      setSaving(false);
    }
  };

  return (
    <div className={s.scrim} role="dialog" aria-modal="true" aria-label="ตะกร้า" onClick={onClose}>
      <div className={`${s.dialog} ${m.cartSheet}`} onClick={(e) => e.stopPropagation()}>
        <div className={s.rowBetween}>
          <h2 className={s.h2}>ตะกร้า</h2>
          <button type="button" className={`${s.btn} ${s.sm}`} onClick={onClose}>
            + เลือกเพิ่ม
          </button>
        </div>
        {cart.map((e) => {
          const p = byId.get(e.id);
          if (!p) return null;
          const inGroup = !!p.group;
          return (
            <div key={e.id} className={m.cartRow}>
              <div className={m.cartName}>
                <span className={m.rowTitle}>{p.name}</span>
                <span className={m.rowSub}>
                  {inGroup ? p.group : `${baht(cleanNumber(e.price ?? "", 1_000_000) ?? p.price ?? 0)}/${p.unit}`}
                  {!inGroup && editing !== e.id && (
                    <>
                      {" · "}
                      <button type="button" className={m.linkBtn} onClick={() => setEditing(e.id)}>
                        แก้ราคา
                      </button>
                    </>
                  )}
                </span>
                {!inGroup && editing === e.id && (
                  <input className={m.priceIn} inputMode="decimal" autoFocus value={e.price ?? String(p.price ?? 0)} onChange={(ev) => setPrice(e.id, ev.target.value)} onBlur={() => setEditing(null)} aria-label={`ราคา ${p.name}`} />
                )}
              </div>
              <div className={`${m.stepper} ${m.mini}`}>
                <button type="button" aria-label={`ลด ${p.name}`} onClick={() => setQty(e.id, e.qty - 1)}>
                  −
                </button>
                <span className={m.num}>{e.qty}</span>
                <button type="button" aria-label={`เพิ่ม ${p.name}`} onClick={() => setQty(e.id, e.qty + 1)}>
                  +
                </button>
              </div>
              <span className={`${m.num} ${m.cartAmt}`}>{baht(lineTotal(e.id))}</span>
            </div>
          );
        })}
        {materials.length > 0 && (
          <div className={m.matBox}>
            <p className={m.matHead}>วัสดุที่ใช้ (ไม่คิดเงินลูกค้า · ตัดสต็อก + คิดต้นทุน)</p>
            {materials.map((p) => (
              <div key={p.id} className={m.cartRow}>
                <div className={m.cartName}>
                  <span className={m.rowTitle}>{p.name}</span>
                  <span className={m.rowSub}>
                    เหลือ {p.qty} {p.unit}
                  </span>
                </div>
                <div className={`${m.stepper} ${m.mini}`}>
                  <button type="button" aria-label={`ลด ${p.name}`} onClick={() => bump(p.id, -1)}>
                    −
                  </button>
                  <span className={m.num}>{mats[p.id] ?? 0}</span>
                  <button type="button" aria-label={`เพิ่ม ${p.name}`} onClick={() => bump(p.id, 1)}>
                    +
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        <p className={m.payLabel}>ยอดชำระ</p>
        <p className={m.pay} aria-live="polite">
          {baht(total)}
        </p>
        <div className={m.cashRow} role="group" aria-label="ลูกค้าให้มา">
          {quickCash(total).map((v, i) => (
            <button key={v} type="button" aria-pressed={givenN === v} onClick={() => setGiven(String(v))}>
              {i === 0 ? "พอดี" : baht(v)}
            </button>
          ))}
        </div>
        <label className={s.field}>
          ลูกค้าให้มา (บาท · ไม่บังคับ)
          <input inputMode="decimal" value={given} onChange={(e) => setGiven(e.target.value)} />
        </label>
        {givenN !== null && <p className={change === null ? s.error : m.change}>{change === null ? `ยังขาดอีก ${baht(total - givenN)}` : `เงินทอน ${baht(change)}`}</p>}
        {!pricesOk && <p className={s.error}>ราคาไม่ถูกต้อง</p>}
        {error && (
          <p className={s.error} role="alert">
            {error}
          </p>
        )}
        <button type="button" className={`${s.btn} ${s.primary} ${m.saveBtn}`} disabled={saving || !pricesOk} onClick={() => void save()}>
          {saving ? "กำลังบันทึก…" : `บันทึกการขาย ${baht(total)}`}
        </button>
        <button type="button" className={m.linkBtn} style={{ alignSelf: "center" }} onClick={onClear}>
          ล้างตะกร้า
        </button>
      </div>
    </div>
  );
}
