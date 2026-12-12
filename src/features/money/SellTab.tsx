"use client";

import { useEffect, useState } from "react";
import { useAsk } from "@/components/ui/useAsk";
import { adminAsk } from "../admin/askTheme";
import { baht, bangkokDay, changeDue, cleanNumber, groupOrders, isLow, linesTotal, priceUnits, quickCash, sellableGroups, type Order, type PricedLine, type Product, type Sale, type Tier } from "./model";
import { deleteOrder, describeError, recordOrder, subscribeSalesOfDay } from "./repo";
import m from "./money.module.css";
import s from "../admin/admin.module.css";

/** รายการในตะกร้า: สินค้าปกติ (จำนวน × ราคา · ราคาแก้ได้ในหน้าคิดเงิน) หรือชุดกลุ่มราคา (เลือกแบบ/จำนวนชิ้น + วัสดุที่ใช้) */
type CartLine =
  | { key: number; kind: "item"; product: Product; qty: number; price: string }
  | { key: number; kind: "set"; group: string; tier: Tier; units: Product[]; materials: { product: Product; qty: number }[] };

type NewLine = CartLine extends infer L ? (L extends CartLine ? Omit<L, "key"> : never) : never;

function pricedOf(l: CartLine): PricedLine[] {
  if (l.kind === "item") return [{ product: l.product, qty: l.qty, price: cleanNumber(l.price, 1_000_000) ?? 0 }];
  return priceUnits(l.units, l.tier);
}

const unitsOf = (l: CartLine) => (l.kind === "item" ? l.qty : l.units.length);

/**
 * บันทึกขายแบบหน้าร้าน: แตะสินค้า = +1 เข้าตะกร้าทันที · แถบล่างโชว์ยอดตลอด → "คิดเงิน" → ปุ่มเงินลัด/เงินทอน → บันทึก
 * กลุ่มราคา (อะคริลิค ฯลฯ) เปิดหน้าเลือกแบบ + วัสดุที่ใช้ · รายการวันนี้รวมเป็นออเดอร์ ลบทั้งออเดอร์ได้ (สต็อกคืน)
 */
export function SellTab({ products }: { products: Product[] }) {
  const [ask, askDialog] = useAsk(adminAsk);
  const [today] = useState(() => bangkokDay(Date.now()));
  const [day, setDay] = useState(today);
  const [sales, setSales] = useState<{ day: string; list: Sale[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pickedGroup, setPickedGroup] = useState<string | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [seq, setSeq] = useState(1);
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
  const groupedIds = new Set(products.filter((p) => p.group).map((p) => p.id));
  const sellable = products.filter((p) => p.active && p.price !== null && !groupedIds.has(p.id));
  const revenue = orders.reduce((a, o) => a + o.total, 0);
  const count = orders.reduce((a, o) => a + o.count, 0);

  const total = linesTotal(cart.flatMap(pricedOf));
  const pieces = cart.reduce((a, l) => a + unitsOf(l), 0);
  const inCart = (id: string) => cart.reduce((a, l) => a + (l.kind === "item" ? (l.product.id === id ? l.qty : 0) : l.units.filter((u) => u.id === id).length), 0);
  const inGroup = (g: string) => cart.reduce((a, l) => a + (l.kind === "set" && l.group === g ? l.units.length : 0), 0);

  const add = (l: NewLine) => {
    setCart((c) => [...c, { ...l, key: seq } as CartLine]);
    setSeq((n) => n + 1);
  };

  const addItem = (p: Product) => {
    setDone(null);
    const same = cart.find((l) => l.kind === "item" && l.product.id === p.id && cleanNumber(l.price, 1_000_000) === p.price);
    if (same) setCart(cart.map((l) => (l === same && l.kind === "item" ? { ...l, qty: l.qty + 1 } : l)));
    else add({ kind: "item", product: p, qty: 1, price: String(p.price ?? 0) });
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

  const groupData = groups.find((g) => g.group === pickedGroup) ?? null;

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
          <p className={m.hint}>แตะสินค้า = ใส่ตะกร้า 1 ชิ้น · แตะซ้ำเพื่อเพิ่ม</p>
          <div className={m.grid}>
            {groups.map((g) => {
              const n = inGroup(g.group);
              return (
                <button key={`g:${g.group}`} type="button" className={`${m.tile} ${n > 0 ? m.tileOn : ""}`} onClick={() => setPickedGroup(g.group)}>
                  {n > 0 && <span className={m.badge}>{n}</span>}
                  <span className={m.tileName}>{g.group}</span>
                  <span className={m.tilePrice}>
                    {baht(g.tier.first)} / {baht(g.tier.next)}
                  </span>
                  <span className={`${s.pill} ${s.toneMute}`}>{g.members.length} แบบ · เลือกแบบ</span>
                </button>
              );
            })}
            {sellable.map((p) => {
              const n = inCart(p.id);
              return (
                <button key={p.id} type="button" className={`${m.tile} ${n > 0 ? m.tileOn : ""}`} onClick={() => addItem(p)} aria-label={`เพิ่ม ${p.name} 1 ${p.unit}${n > 0 ? ` (ในตะกร้า ${n})` : ""}`}>
                  {n > 0 && <span className={m.badge}>{n}</span>}
                  <span className={m.tileName}>{p.name}</span>
                  <span className={m.tilePrice}>{baht(p.price ?? 0)}</span>
                  {p.qty !== null && (
                    <span className={`${s.pill} ${p.qty - n <= 0 ? m.out : isLow({ qty: p.qty - n, lowAt: p.lowAt }) ? m.low : s.toneMute}`}>
                      {p.qty - n <= 0 ? "หมด" : `เหลือ ${p.qty - n} ${p.unit}`}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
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
            const mats = o.lines.filter((x) => x.price === 0);
            const expanded = open === o.key;
            return (
              <div key={o.key} className={m.row}>
                <button type="button" className={m.rowMain} style={{ all: "unset", flex: "1 1 140px", minWidth: 0, display: "flex", flexDirection: "column", gap: 2, cursor: "pointer" }} onClick={() => setOpen(expanded ? null : o.key)} aria-expanded={expanded}>
                  <span className={m.rowTitle}>
                    {new Date(o.at).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" })} · {sold.map((x) => `${x.name} ×${x.qty}`).join(", ") || "วัสดุที่ใช้"}
                  </span>
                  {mats.length > 0 && <span className={m.rowSub}>วัสดุ: {mats.map((x) => `${x.name} ${x.qty}`).join(", ")}</span>}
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

      {cart.length > 0 && <div style={{ height: 84 }} aria-hidden />}
      {cart.length > 0 && !paying && (
        <div className={m.bar}>
          <span className={m.barInfo}>
            <span>{pieces} ชิ้น</span>
            <b>{baht(total)}</b>
          </span>
          <button type="button" className={`${s.btn} ${s.primary}`} onClick={() => setPaying(true)}>
            คิดเงิน
          </button>
        </div>
      )}

      {paying && (
        <Checkout
          cart={cart}
          setCart={setCart}
          day={day}
          products={products}
          onClose={() => setPaying(false)}
          onSaved={(msg) => {
            setCart([]);
            setPaying(false);
            setDone(msg);
          }}
        />
      )}
      {groupData && (
        <SetDialog
          group={groupData.group}
          tier={groupData.tier}
          members={groupData.members}
          materials={products.filter((p) => p.active && p.qty !== null && !p.group)}
          onClose={() => setPickedGroup(null)}
          onAdd={(units, materials) => {
            setDone(null);
            add({ kind: "set", group: groupData.group, tier: groupData.tier, units, materials });
            setPickedGroup(null);
          }}
        />
      )}
      {askDialog}
    </>
  );
}

/** หน้าคิดเงิน: แก้จำนวน/ราคาในตะกร้า · ยอดชำระตัวใหญ่ · ปุ่มเงินลัด + เงินทอน · บันทึกครั้งเดียว */
function Checkout({
  cart,
  setCart,
  day,
  products,
  onClose,
  onSaved,
}: {
  cart: CartLine[];
  setCart: (c: CartLine[]) => void;
  day: string;
  products: Product[];
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const [given, setGiven] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const total = linesTotal(cart.flatMap(pricedOf));
  const givenN = cleanNumber(given, 100_000_000);
  const change = changeDue(total, givenN);
  const pricesOk = cart.every((l) => l.kind !== "item" || cleanNumber(l.price, 1_000_000) !== null);

  const setItem = (key: number, patch: { qty?: number; price?: string }) => {
    const next = cart.flatMap((l) => (l.key !== key || l.kind !== "item" ? [l] : patch.qty === 0 ? [] : [{ ...l, ...patch }]));
    setCart(next);
    if (next.length === 0) onClose();
  };
  const drop = (key: number) => {
    const next = cart.filter((l) => l.key !== key);
    setCart(next);
    if (next.length === 0) onClose();
  };

  const save = async () => {
    if (cart.length === 0 || !pricesOk) return;
    setSaving(true);
    setError(null);
    try {
      const lines: PricedLine[] = cart.flatMap((l) => [...pricedOf(l), ...(l.kind === "set" ? l.materials.map((x) => ({ product: x.product, qty: x.qty, price: 0 })) : [])]);
      await recordOrder(lines, day, products);
      onSaved(`✅ บันทึกแล้ว ${baht(total)}${change !== null && change > 0 ? ` · ทอน ${baht(change)}` : ""}`);
    } catch (e) {
      setError(describeError(e));
      setSaving(false);
    }
  };

  return (
    <div className={s.scrim} role="dialog" aria-modal="true" aria-label="คิดเงิน" onClick={onClose}>
      <div className={s.dialog} onClick={(e) => e.stopPropagation()}>
        <h2 className={s.h2}>ออเดอร์นี้</h2>
        {cart.map((l) =>
          l.kind === "item" ? (
            <div key={l.key} className={m.row}>
              <div className={m.rowMain}>
                <span className={m.rowTitle}>{l.product.name}</span>
                <label className={m.rowSub}>
                  ราคา/{l.product.unit}{" "}
                  <input className={m.priceIn} inputMode="decimal" value={l.price} onChange={(e) => setItem(l.key, { price: e.target.value })} aria-label={`ราคา ${l.product.name}`} />
                </label>
              </div>
              <div className={`${m.stepper} ${m.mini}`}>
                <button type="button" aria-label={`ลด ${l.product.name}`} onClick={() => setItem(l.key, { qty: l.qty - 1 })}>
                  −
                </button>
                <span className={m.num}>{l.qty}</span>
                <button type="button" aria-label={`เพิ่ม ${l.product.name}`} onClick={() => setItem(l.key, { qty: l.qty + 1 })}>
                  +
                </button>
              </div>
            </div>
          ) : (
            <div key={l.key} className={m.row}>
              <div className={m.rowMain}>
                <span className={m.rowTitle}>{l.group}</span>
                {pricedOf(l).map((p, i) => (
                  <span key={i} className={m.rowSub}>
                    {p.product.name} × {p.qty} · {baht(p.price)}
                  </span>
                ))}
                {l.materials.length > 0 && <span className={m.rowSub}>วัสดุ: {l.materials.map((x) => `${x.product.name} ${x.qty}`).join(", ")}</span>}
              </div>
              <span className={m.num}>{baht(linesTotal(pricedOf(l)))}</span>
              <button type="button" className={s.iconBtn} onClick={() => drop(l.key)} aria-label={`เอา ${l.group} ออก`}>
                ✕
              </button>
            </div>
          ),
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
        <div className={s.btnRow}>
          <button type="button" className={`${s.btn} ${s.primary}`} disabled={saving || !pricesOk} onClick={() => void save()}>
            {saving ? "กำลังบันทึก…" : "บันทึกการขาย"}
          </button>
          <button type="button" className={s.btn} onClick={onClose}>
            เลือกเพิ่ม
          </button>
        </div>
        <button
          type="button"
          className={`${s.btn} ${s.sm}`}
          style={{ alignSelf: "center" }}
          onClick={() => {
            setCart([]);
            onClose();
          }}
        >
          ล้างตะกร้า
        </button>
      </div>
    </div>
  );
}

/** ชุดกลุ่มราคา (เช่น อะคริลิค): +/− แต่ละแบบ ราคาชิ้นแรก/ชิ้นถัดไปคิดให้ · วัสดุที่ใช้ (กระดาษ ฯลฯ) กด +/− ตามจริง */
function SetDialog({
  group,
  tier,
  members,
  materials,
  onClose,
  onAdd,
}: {
  group: string;
  tier: Tier;
  members: Product[];
  materials: Product[];
  onClose: () => void;
  onAdd: (units: Product[], materials: { product: Product; qty: number }[]) => void;
}) {
  const [units, setUnits] = useState<Product[]>([]);
  const [mats, setMats] = useState<Record<string, number>>({});
  const [more, setMore] = useState(false);
  const countOf = (id: string) => units.filter((u) => u.id === id).length;
  const dec = (id: string) => {
    const i = units.map((u) => u.id).lastIndexOf(id);
    if (i >= 0) setUnits(units.filter((_, j) => j !== i));
  };
  const total = linesTotal(priceUnits(units, tier));
  const raw = materials.filter((p) => p.price === null);
  const other = materials.filter((p) => p.price !== null);
  const shown = more || raw.length === 0 ? [...raw, ...other] : [...raw, ...other.filter((p) => (mats[p.id] ?? 0) > 0)];
  const matLines = materials.flatMap((p) => ((mats[p.id] ?? 0) > 0 ? [{ product: p, qty: mats[p.id] }] : []));
  const bump = (id: string, d: number) => setMats({ ...mats, [id]: Math.max(0, (mats[id] ?? 0) + d) });

  return (
    <div className={s.scrim} role="dialog" aria-modal="true" aria-label={`ขาย ${group}`} onClick={onClose}>
      <div className={s.dialog} onClick={(e) => e.stopPropagation()}>
        <h2 className={s.h2}>{group}</h2>
        <p className={m.hint}>
          ชิ้นแรก {baht(tier.first)} · ชิ้นถัดไป {baht(tier.next)}
        </p>
        {members.map((p) => {
          const n = countOf(p.id);
          return (
            <div key={p.id} className={m.row}>
              <div className={m.rowMain}>
                <span className={m.rowTitle}>{p.name}</span>
                {p.qty !== null && (
                  <span className={m.rowSub}>
                    เหลือ {p.qty} {p.unit}
                    {n > p.qty ? " · ⚠️ เกินสต็อก" : ""}
                  </span>
                )}
              </div>
              <div className={`${m.stepper} ${m.mini}`}>
                <button type="button" aria-label={`ลด ${p.name}`} onClick={() => dec(p.id)}>
                  −
                </button>
                <span className={m.num}>{n}</span>
                <button type="button" aria-label={`เพิ่ม ${p.name}`} onClick={() => setUnits([...units, p])}>
                  +
                </button>
              </div>
            </div>
          );
        })}
        <fieldset className={s.fieldset}>
          <legend>วัสดุที่ใช้ (กดตามจริง เช่น กระดาษกี่แผ่น)</legend>
          {shown.map((p) => (
            <div key={p.id} className={m.row} style={{ border: "none", padding: "4px 0" }}>
              <div className={m.rowMain}>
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
          {!more && raw.length > 0 && other.some((p) => !(mats[p.id] > 0)) && (
            <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setMore(true)}>
              วัสดุอื่น…
            </button>
          )}
          {materials.length === 0 && <span className={m.hint}>ยังไม่มีกระดาษ/วัสดุในสต็อก ไปแท็บสต็อก → เพิ่มสินค้า (เช่น กระดาษ 4×6) แล้วจะเลือกที่นี่ได้ ตัดสต็อกและคิดต้นทุนจริง</span>}
        </fieldset>
        <p className={m.total}>{units.length > 0 ? baht(total) : "—"}</p>
        <div className={s.btnRow}>
          <button type="button" className={`${s.btn} ${s.primary}`} disabled={units.length === 0} onClick={() => onAdd(units, matLines)}>
            ใส่ตะกร้า
          </button>
          <button type="button" className={s.btn} onClick={onClose}>
            ยกเลิก
          </button>
        </div>
      </div>
    </div>
  );
}
