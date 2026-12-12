"use client";

import { useEffect, useState } from "react";
import { useAsk } from "@/components/ui/useAsk";
import { adminAsk } from "../admin/askTheme";
import { baht, bangkokDay, changeDue, cleanNumber, isLow, linesTotal, priceUnits, sellableGroups, type PricedLine, type Product, type Sale, type Tier } from "./model";
import { deleteSale, describeError, recordOrder, subscribeSalesOfDay } from "./repo";
import m from "./money.module.css";
import s from "../admin/admin.module.css";

/** รายการในตะกร้า: สินค้าปกติ (จำนวน × ราคา) หรือชุดกลุ่มราคา (เลือกแบบ/จำนวนชิ้น + วัสดุที่ใช้เอง) */
type CartLine =
  | { key: number; kind: "item"; product: Product; qty: number; price: number }
  | { key: number; kind: "set"; group: string; tier: Tier; units: Product[]; materials: { product: Product; qty: number }[] };

type NewLine = CartLine extends infer L ? (L extends CartLine ? Omit<L, "key"> : never) : never;

function pricedOf(l: CartLine): PricedLine[] {
  if (l.kind === "item") return [{ product: l.product, qty: l.qty, price: l.price }];
  return priceUnits(l.units, l.tier);
}

/** บันทึกขาย: แตะสินค้า/กลุ่ม → ใส่ตะกร้า → ดู "ยอดชำระ" บอกลูกค้า → บันทึกครั้งเดียว · สต็อกตัดให้เอง · ลบรายการที่กรอกผิดได้ (สต็อกคืน) */
export function SellTab({ products }: { products: Product[] }) {
  const [ask, askDialog] = useAsk(adminAsk);
  const [today] = useState(() => bangkokDay(Date.now()));
  const [day, setDay] = useState(today);
  const [sales, setSales] = useState<{ day: string; list: Sale[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<Product | null>(null);
  const [pickedGroup, setPickedGroup] = useState<string | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [seq, setSeq] = useState(1);
  const [given, setGiven] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    return subscribeSalesOfDay(
      day,
      (list) => setSales({ day, list }),
      (msg) => setError(msg),
    );
  }, [day]);

  const list = sales?.day === day ? sales.list : null;
  const groups = sellableGroups(products);
  const groupedIds = new Set(products.filter((p) => p.group).map((p) => p.id));
  const sellable = products.filter((p) => p.active && p.price !== null && !groupedIds.has(p.id));
  const revenue = (list ?? []).reduce((a, x) => a + x.qty * x.price, 0);
  const count = (list ?? []).reduce((a, x) => a + (x.price > 0 ? x.qty : 0), 0);

  const cartLines = cart.flatMap(pricedOf);
  const total = linesTotal(cartLines);
  const givenN = cleanNumber(given, 100_000_000);
  const change = changeDue(total, givenN);

  const add = (l: NewLine) => {
    setCart((c) => [...c, { ...l, key: seq } as CartLine]);
    setSeq((n) => n + 1);
  };

  const checkout = async () => {
    if (cart.length === 0) return;
    setSaving(true);
    setError(null);
    try {
      const lines: PricedLine[] = cart.flatMap((l) => [...pricedOf(l), ...(l.kind === "set" ? l.materials.map((x) => ({ product: x.product, qty: x.qty, price: 0 })) : [])]);
      await recordOrder(lines, day, products);
      setCart([]);
      setGiven("");
    } catch (e) {
      setError(describeError(e));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (x: Sale) => {
    const ok = await ask({ title: "ลบรายการขายนี้?", body: `${x.name} × ${x.qty} (${baht(x.qty * x.price)}) · สต็อกจะคืนให้`, ok: "ลบ", cancel: "ไม่ลบ", danger: true });
    if (!ok) return;
    try {
      await deleteSale(x, products);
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
      {sellable.length === 0 && groups.length === 0 ? (
        <p className={s.empty}>ยังไม่มีสินค้าที่ตั้งราคาขาย · เจ้าของเพิ่มสินค้าได้ในแท็บ &quot;สต็อก&quot;</p>
      ) : (
        <div className={m.grid}>
          {groups.map((g) => (
            <button key={`g:${g.group}`} type="button" className={m.tile} onClick={() => setPickedGroup(g.group)}>
              <span className={m.tileName}>{g.group}</span>
              <span className={m.tilePrice}>
                {baht(g.tier.first)} / {baht(g.tier.next)}
              </span>
              <span className={`${s.pill} ${s.toneMute}`}>{g.members.length} แบบ · ชิ้นแรก / ถัดไป</span>
            </button>
          ))}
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

      {cart.length > 0 && (
        <div className={`${s.card} ${m.cart}`} aria-label="ตะกร้า">
          <h2 className={s.h2}>ออเดอร์นี้</h2>
          {cart.map((l) => (
            <div key={l.key} className={m.row}>
              <div className={m.rowMain}>
                {pricedOf(l).map((p, i) => (
                  <span key={i} className={i === 0 ? m.rowTitle : m.rowSub}>
                    {p.product.name} × {p.qty} · {baht(p.price)}
                  </span>
                ))}
                {l.kind === "set" && l.materials.length > 0 && <span className={m.rowSub}>วัสดุ: {l.materials.map((x) => `${x.product.name} ${x.qty}`).join(", ")}</span>}
              </div>
              <span className={m.num}>{baht(linesTotal(pricedOf(l)))}</span>
              <button type="button" className={s.iconBtn} onClick={() => setCart(cart.filter((x) => x.key !== l.key))} aria-label="เอาออกจากตะกร้า">
                ✕
              </button>
            </div>
          ))}
          <p className={m.payLabel}>ยอดชำระ</p>
          <p className={m.pay} aria-live="polite">
            {baht(total)}
          </p>
          <label className={s.field}>
            ลูกค้าให้มา (บาท · ไม่บังคับ ไว้คิดเงินทอน)
            <input inputMode="decimal" value={given} onChange={(e) => setGiven(e.target.value)} />
          </label>
          {givenN !== null && (
            <p className={change === null ? s.error : m.hint}>{change === null ? `ยังขาดอีก ${baht(total - givenN)}` : `เงินทอน ${baht(change)}`}</p>
          )}
          <div className={s.btnRow}>
            <button type="button" className={`${s.btn} ${s.primary}`} disabled={saving} onClick={() => void checkout()}>
              {saving ? "กำลังบันทึก…" : "บันทึกการขาย"}
            </button>
            <button type="button" className={s.btn} onClick={() => setCart([])}>
              ล้างตะกร้า
            </button>
          </div>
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
                  {new Date(x.at).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" })} · {x.price > 0 ? `${baht(x.price)}/หน่วย` : "วัสดุที่ใช้"}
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
      {picked && (
        <SellDialog
          product={picked}
          onClose={() => setPicked(null)}
          onAdd={(qty, price) => {
            add({ kind: "item", product: picked, qty, price });
            setPicked(null);
          }}
        />
      )}
      {groupData && (
        <SetDialog
          group={groupData.group}
          tier={groupData.tier}
          members={groupData.members}
          materials={products.filter((p) => p.active && p.qty !== null && !p.group).sort((a, b) => Number(b.price === null) - Number(a.price === null))}
          onClose={() => setPickedGroup(null)}
          onAdd={(units, materials) => {
            add({ kind: "set", group: groupData.group, tier: groupData.tier, units, materials });
            setPickedGroup(null);
          }}
        />
      )}
      {askDialog}
    </>
  );
}

function SellDialog({ product, onClose, onAdd }: { product: Product; onClose: () => void; onAdd: (qty: number, price: number) => void }) {
  const [qty, setQty] = useState("1");
  const [price, setPrice] = useState(String(product.price ?? 0));
  const n = cleanNumber(qty, 10_000);
  const pr = cleanNumber(price, 1_000_000);
  const ok = n !== null && n > 0 && pr !== null;
  const short = product.qty !== null && n !== null && n > product.qty;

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
          ราคาต่อหน่วย (แก้ได้)
          <input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
        </label>
        <p className={m.total}>{ok ? baht((n ?? 0) * (pr ?? 0)) : "—"}</p>
        {short && (
          <p className={m.hint}>
            ⚠️ สต็อกเหลือ {product.qty} {product.unit} ขายเกินจะติดลบ
          </p>
        )}
        <div className={s.btnRow}>
          <button type="button" className={`${s.btn} ${s.primary}`} disabled={!ok} onClick={() => ok && onAdd(n, pr)}>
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

/** ชุดกลุ่มราคา (เช่น อะคริลิค): กด +/− เลือกแต่ละแบบ ราคาชิ้นแรก/ชิ้นถัดไปคิดให้ · วัสดุที่ใช้ (กระดาษ ฯลฯ) กรอกเองตามจริง */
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
  const [mats, setMats] = useState<{ id: string; qty: string }[]>([]);
  const countOf = (id: string) => units.filter((u) => u.id === id).length;
  const dec = (id: string) => {
    const i = units.map((u) => u.id).lastIndexOf(id);
    if (i >= 0) setUnits(units.filter((_, j) => j !== i));
  };
  const priced = priceUnits(units, tier);
  const total = linesTotal(priced);
  const matLines = mats.flatMap((x) => {
    const product = materials.find((p) => p.id === x.id);
    const q = cleanNumber(x.qty, 100_000);
    return product && q !== null && q > 0 ? [{ product, qty: q }] : [];
  });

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
              <div className={m.stepper}>
                <button type="button" aria-label={`ลด ${p.name}`} onClick={() => dec(p.id)}>
                  −
                </button>
                <span className={m.num} style={{ minWidth: 28, textAlign: "center" }}>
                  {n}
                </span>
                <button type="button" aria-label={`เพิ่ม ${p.name}`} onClick={() => setUnits([...units, p])}>
                  +
                </button>
              </div>
            </div>
          );
        })}
        <fieldset className={s.fieldset}>
          <legend>วัสดุที่ใช้ (กรอกตามจริง เช่น กระดาษกี่แผ่น)</legend>
          {mats.map((x, i) => (
            <div key={i} className={m.partRow}>
              <select value={x.id} onChange={(e) => setMats(mats.map((y, j) => (j === i ? { ...y, id: e.target.value } : y)))} aria-label="วัสดุ">
                <option value="">เลือกวัสดุ…</option>
                {materials.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
              ×
              <input style={{ width: 70, minHeight: 44, borderRadius: 12, border: "2px solid var(--a-line)", padding: "0 8px", font: "inherit", fontSize: 16 }} inputMode="decimal" value={x.qty} onChange={(e) => setMats(mats.map((y, j) => (j === i ? { ...y, qty: e.target.value } : y)))} aria-label="จำนวนที่ใช้" />
              <button type="button" className={s.iconBtn} onClick={() => setMats(mats.filter((_, j) => j !== i))} aria-label="เอาออก">
                ✕
              </button>
            </div>
          ))}
          {materials.length > 0 && mats.length < 8 && (
            <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setMats([...mats, { id: "", qty: "1" }])}>
              + วัสดุ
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
