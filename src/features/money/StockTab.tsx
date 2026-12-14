"use client";

import { useState } from "react";
import { useAsk } from "@/components/ui/useAsk";
import { adminAsk } from "../admin/askTheme";
import { baht, cleanNumber, cleanText, costAt, groupTier, isLow, isMaterial, unitCostOf, type CostMap, type Part, type Product } from "./model";
import { adjustStock, createProduct, deleteProduct, describeError, restock, setUnitCost, syncGroupTier, updateProduct } from "./repo";
import { PurchaseFields, usePurchase } from "./PurchaseFields";
import m from "./money.module.css";
import s from "../admin/admin.module.css";

/** สต็อก: ทุกคนดูของเหลือ/ปรับยอดได้ · เจ้าของ (ปลดล็อกแล้ว) เห็นต้นทุน เพิ่ม/แก้สินค้า ซื้อเพิ่ม */
export function StockTab({ products, owner, costs, onChanged }: { products: Product[]; owner: boolean; costs: CostMap; onChanged: () => void }) {
  const [ask, askDialog] = useAsk(adminAsk);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<Product | "new" | null>(null);
  const [buy, setBuy] = useState<Product | null>(null);
  const [adj, setAdj] = useState<Product | null>(null);

  const unitCost = (p: Product) => costAt(costs[p.id], Number.MAX_SAFE_INTEGER);
  const value = products.reduce((a, p) => a + (p.qty !== null && p.qty > 0 ? p.qty * unitCost(p) : 0), 0);

  const remove = async (p: Product) => {
    if (!(await ask({ title: `ลบ "${p.name}"?`, body: "ยอดขายเก่ายังอยู่ในรายงาน แต่สินค้านี้จะหายจากรายการ ถ้าแค่ไม่อยากเห็น ให้ปิด \"เปิดขาย/ใช้งาน\" ตอนแก้แทน", ok: "ลบ", cancel: "ไม่ลบ", danger: true }))) return;
    try {
      await deleteProduct(p.id);
      onChanged();
    } catch (e) {
      setError(describeError(e));
    }
  };

  return (
    <>
      <div className={s.rowBetween}>
        <span className={m.hint}>{owner ? `มูลค่าของในสต็อก ${baht(value)}` : "ดูของเหลือและปรับยอดได้ · ต้นทุนเห็นเฉพาะเจ้าของ"}</span>
        {owner && (
          <button type="button" className={`${s.btn} ${s.primary} ${s.sm}`} onClick={() => setEdit("new")}>
            + เพิ่มสินค้า
          </button>
        )}
      </div>
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
      {products.length === 0 ? (
        <p className={s.empty}>{owner ? "ยังไม่มีสินค้า กด \"+ เพิ่มสินค้า\" (เช่น กระดาษ 4×6, ริบบอน, ปริ้นรูป)" : "ยังไม่มีสินค้า · เจ้าของเพิ่มได้หลังใส่ PIN"}</p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {products.map((p) => (
            <div key={p.id} className={m.row} style={p.active ? undefined : { opacity: 0.6 }}>
              <div className={m.rowMain}>
                <span className={m.rowTitle}>
                  {p.name} {!p.active && <span className={`${s.pill} ${s.toneMute}`}>ปิดใช้งาน</span>}
                </span>
                <span className={m.rowSub}>
                  {p.price !== null ? `ขาย ${baht(p.price)}/${p.unit}` : "ไม่ได้ขาย (วัตถุดิบ)"}
                  {owner && ` · ทุน ${baht(unitCost(p))}/${p.unit}`}
                  {p.parts.length > 0 && ` · ใช้ ${p.parts.map((x) => `${products.find((q) => q.id === x.id)?.name ?? "?"}×${x.per}`).join(", ")}`}
                </span>
              </div>
              {p.qty === null ? (
                <span className={`${s.pill} ${s.toneMute}`}>ไม่นับสต็อก</span>
              ) : (
                <span className={`${s.pill} ${p.qty <= 0 ? m.out : isLow(p) ? m.low : s.toneOk}`}>
                  {p.qty <= 0 ? "หมด" : isLow(p) ? "ใกล้หมด" : "พอ"} · {p.qty} {p.unit}
                </span>
              )}
              <div className={s.btnRow}>
                {p.qty !== null && (
                  <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setAdj(p)}>
                    ปรับยอด
                  </button>
                )}
                {owner && p.qty !== null && (
                  <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setBuy(p)}>
                    ซื้อเพิ่ม
                  </button>
                )}
                {owner && (
                  <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setEdit(p)}>
                    แก้ไข
                  </button>
                )}
                {owner && (
                  <button type="button" className={s.iconBtn} onClick={() => void remove(p)} aria-label={`ลบ ${p.name}`} title="ลบ">
                    🗑
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      {edit && <ProductDialog product={edit === "new" ? null : edit} products={products} cost={edit === "new" ? 0 : unitCost(edit)} partCosts={Object.fromEntries(products.map((p) => [p.id, unitCost(p)]))} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); onChanged(); }} />}
      {buy && <RestockDialog product={buy} onClose={() => setBuy(null)} onSaved={() => { setBuy(null); onChanged(); }} />}
      {adj && <AdjustDialog product={adj} onClose={() => setAdj(null)} />}
      {askDialog}
    </>
  );
}

function Shell({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className={s.scrim} role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className={`${s.dialog} ${m.dialogScroll}`} onClick={(e) => e.stopPropagation()}>
        <h2 className={s.h2}>{title}</h2>
        {children}
      </div>
    </div>
  );
}

/** ปรับยอดมือ (นับของจริงแล้วไม่ตรง / ของเสีย): บันทึกส่วนต่างเป็นประวัติ ไม่คิดในกำไร */
function AdjustDialog({ product, onClose }: { product: Product; onClose: () => void }) {
  const [qty, setQty] = useState(String(product.qty ?? 0));
  const [reason, setReason] = useState("นับสต็อกใหม่");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const n = cleanNumber(qty, 100_000_000);
  const delta = n === null ? 0 : n - (product.qty ?? 0);

  const go = async () => {
    if (n === null) return;
    setBusy(true);
    try {
      await adjustStock(product, n, cleanText(reason, 60) || "ปรับยอด");
      onClose();
    } catch (e) {
      setError(describeError(e));
      setBusy(false);
    }
  };

  return (
    <Shell title={`ปรับยอด ${product.name}`} onClose={onClose}>
      <label className={s.field}>
        จำนวนที่นับได้จริง ({product.unit})
        <input inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} autoFocus />
      </label>
      <p className={m.hint}>
        ในระบบ {product.qty} → {n ?? "?"} ({delta > 0 ? "+" : ""}
        {delta})
      </p>
      <label className={s.field}>
        เหตุผล
        <input value={reason} maxLength={60} onChange={(e) => setReason(e.target.value)} />
      </label>
      <div className={m.seg} role="group" aria-label="เหตุผลที่ใช้บ่อย">
        {["นับสต็อกใหม่", "ของเสีย", "สูญหาย"].map((r) => (
          <button key={r} type="button" aria-pressed={reason === r} onClick={() => setReason(r)}>
            {r}
          </button>
        ))}
      </div>
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
      <div className={s.btnRow}>
        <button type="button" className={`${s.btn} ${s.primary}`} disabled={n === null || delta === 0 || busy} onClick={() => void go()}>
          {busy ? "กำลังบันทึก…" : "บันทึก"}
        </button>
        <button type="button" className={s.btn} onClick={onClose}>
          ยกเลิก
        </button>
      </div>
    </Shell>
  );
}

/** ซื้อเพิ่ม: ทุนต่อหน่วยถัวเฉลี่ยกับของที่เหลือ */
function RestockDialog({ product, onClose, onSaved }: { product: Product; onClose: () => void; onSaved: () => void }) {
  const pu = usePurchase(product.packSize);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { q, total: t } = pu;
  const ok = q !== null && q > 0 && t !== null;

  const go = async () => {
    if (!ok || q === null || t === null) return;
    setBusy(true);
    try {
      await restock(product.id, q, t, pu.mode === "pack" ? pu.size : null);
      onSaved();
    } catch (e) {
      setError(describeError(e));
      setBusy(false);
    }
  };

  return (
    <Shell title={`ซื้อเพิ่ม ${product.name}`} onClose={onClose}>
      <PurchaseFields unit={product.unit} st={pu} autoFocus />
      <p className={m.hint}>ทุนเฉลี่ยของทั้งหมดจะถัวกับของที่เหลืออยู่ {product.qty ?? 0} {product.unit}</p>
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
      <div className={s.btnRow}>
        <button type="button" className={`${s.btn} ${s.primary}`} disabled={!ok || busy} onClick={() => void go()}>
          {busy ? "กำลังบันทึก…" : "บันทึกการซื้อ"}
        </button>
        <button type="button" className={s.btn} onClick={onClose}>
          ยกเลิก
        </button>
      </div>
    </Shell>
  );
}

/** เพิ่ม/แก้สินค้า (เจ้าของ) */
function ProductDialog({ product, products, cost, partCosts, onClose, onSaved }: { product: Product | null; products: Product[]; cost: number; partCosts: Record<string, number>; onClose: () => void; onSaved: () => void }) {
  const isNew = product === null;
  const cost4 = Math.round(cost * 1e4) / 1e4;
  const [name, setName] = useState(product?.name ?? "");
  const [unit, setUnit] = useState(product?.unit ?? "ชิ้น");
  const [tracked, setTracked] = useState(product ? product.qty !== null : true);
  const pu = usePurchase(product?.packSize);
  const [costIn, setCostIn] = useState(isNew ? "" : String(cost4));
  const [remainIn, setRemainIn] = useState("");
  const [qtyEdit, setQtyEdit] = useState(product?.qty != null ? String(product.qty) : "");
  const [price, setPrice] = useState(product?.price != null ? String(product.price) : "");
  const [group, setGroup] = useState(product?.group ?? "");
  const [newGroup, setNewGroup] = useState(false);
  const groupNames = [...new Set(products.flatMap((p) => (p.group ? [p.group] : [])))];
  const [tFirst, setTFirst] = useState(product?.tier ? String(product.tier.first) : "");
  const [tNext, setTNext] = useState(product?.tier ? String(product.tier.next) : "");
  const [lowAt, setLowAt] = useState(product?.lowAt != null ? String(product.lowAt) : "");
  const [parts, setParts] = useState<{ id: string; per: string }[]>((product?.parts ?? []).map((p) => ({ id: p.id, per: String(p.per) })));
  const [active, setActive] = useState(product?.active ?? true);
  const [material, setMaterial] = useState<boolean | null>(product ? isMaterial({ ...product, active: true }) : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const others = products.filter((p) => p.id !== product?.id && p.qty !== null);
  const { q, total: t } = pu;
  const gname = cleanText(group, 30);
  const sibling = gname ? groupTier(gname, products.filter((p) => p.id !== product?.id)) : null;
  const firstN = tFirst.trim() === "" ? (sibling?.first ?? null) : cleanNumber(tFirst, 1_000_000);
  const nextN = tNext.trim() === "" ? (sibling?.next ?? null) : cleanNumber(tNext, 1_000_000);
  const tierSet = firstN !== null && nextN !== null ? { first: firstN, next: nextN } : null;
  const priceN = gname ? null : price.trim() === "" ? null : cleanNumber(price);
  const lowN = lowAt.trim() === "" ? null : cleanNumber(lowAt);
  const cleanParts: Part[] = parts.filter((p) => p.id && cleanNumber(p.per) && Number(p.per) > 0).map((p) => ({ id: p.id, per: Number(p.per) }));
  const nameOk = cleanText(name).length > 0;
  const priceOk = gname ? tierSet !== null : price.trim() === "" || priceN !== null;
  const lowOk = lowAt.trim() === "" || lowN !== null;
  const qtyEditN = cleanNumber(qtyEdit, 100_000_000);
  const remainN = remainIn.trim() === "" ? null : cleanNumber(remainIn, 100_000_000);
  const stockOk = isNew ? (tracked ? q !== null && t !== null && (remainIn.trim() === "" || remainN !== null) : costIn.trim() === "" || cleanNumber(costIn) !== null) : (!tracked || qtyEditN !== null) && (costIn.trim() === "" || cleanNumber(costIn) !== null);
  // ต้นทุนต่อหน่วยที่ใช้โชว์กำไร: นับสต็อก = ราคารวม ÷ จำนวน (สินค้าที่มีอยู่ใช้ทุนปัจจุบัน) · บริการ = ที่กรอก · บวกส่วนประกอบ
  const ownCost = tracked ? (isNew ? (q !== null && t !== null && q > 0 ? unitCostOf(t, q) : null) : (cleanNumber(costIn) ?? cost)) : (cleanNumber(costIn) ?? 0);
  const partsCost = cleanParts.reduce((a, p) => a + p.per * (partCosts[p.id] ?? 0), 0);
  const unitCost = ownCost === null ? null : ownCost + partsCost;
  const profit = priceN !== null && unitCost !== null ? priceN - unitCost : null;
  const ok = nameOk && priceOk && lowOk && stockOk && cleanText(unit, 12).length > 0;

  const go = async () => {
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      const base = { name: cleanText(name), unit: cleanText(unit, 12), price: priceN, lowAt: tracked ? lowN : null, parts: cleanParts, active, group: gname || null, tier: gname ? tierSet : null, packSize: tracked ? (isNew && pu.mode !== "pack" ? null : pu.size) : null, material: tracked && !gname ? (material ?? priceN === null) : null };
      if (isNew) {
        await createProduct(base, tracked ? { kind: "tracked", qty: q ?? 0, total: t ?? 0, remaining: remainN ?? undefined } : { kind: "untracked", cost: cleanNumber(costIn) ?? 0 });
      } else {
        await updateProduct(product.id, tracked && qtyEditN !== null && qtyEditN !== product.qty ? { ...base, qty: qtyEditN } : base);
        const c = cleanNumber(costIn);
        if (c !== null && c !== cost4) await setUnitCost(product.id, c);
      }
      if (gname && tierSet) await syncGroupTier(gname, tierSet, products.filter((p) => p.id !== product?.id));
      onSaved();
    } catch (e) {
      setError(describeError(e));
      setBusy(false);
    }
  };

  return (
    <Shell title={isNew ? "เพิ่มสินค้า" : `แก้ไข ${product.name}`} onClose={onClose}>
      <label className={s.field}>
        ชื่อ
        <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} autoFocus placeholder="เช่น กระดาษ 4×6 / ปริ้นรูป" />
      </label>
      <label className={s.field}>
        หน่วยนับ
        <input value={unit} maxLength={12} onChange={(e) => setUnit(e.target.value)} placeholder="แผ่น / ชิ้น / กล่อง" />
      </label>
      {isNew && (
        <div className={m.seg} role="group" aria-label="ประเภท">
          <button type="button" aria-pressed={tracked} onClick={() => setTracked(true)}>
            นับสต็อก
          </button>
          <button type="button" aria-pressed={!tracked} onClick={() => setTracked(false)}>
            ไม่นับ (บริการ)
          </button>
        </div>
      )}
      {isNew && tracked && (
        <>
          <PurchaseFields unit={unit} st={pu} />
          <label className={s.field}>
            จำนวนคงเหลือตอนนี้ ({unit || "หน่วย"}) · ว่าง = เท่าที่ซื้อ (กรอกถ้าใช้ไปแล้วบางส่วน)
            <input inputMode="decimal" value={remainIn} placeholder={q !== null ? String(q) : ""} onChange={(e) => setRemainIn(e.target.value)} />
          </label>
        </>
      )}
      {!tracked && (
        <label className={s.field}>
          ต้นทุนต่อหน่วย (บาท · ว่าง = 0 · ส่วนประกอบคิดเพิ่มให้เอง)
          <input inputMode="decimal" value={costIn} onChange={(e) => setCostIn(e.target.value)} />
        </label>
      )}
      {!isNew && tracked && (
        <>
          <label className={s.field}>
            จำนวนคงเหลือ ({unit || "หน่วย"}) · แก้ตรงๆ ไม่มีประวัติปรับยอด
            <input inputMode="decimal" value={qtyEdit} onChange={(e) => setQtyEdit(e.target.value)} />
          </label>
          <label className={s.field}>
            ต้นทุนต่อ{unit || "หน่วย"} (บาท · มีผลกับการขายหลังจากนี้ ยอดเก่าไม่เปลี่ยน)
            <input inputMode="decimal" value={costIn} onChange={(e) => setCostIn(e.target.value)} />
          </label>
          <label className={s.field}>
            {unit || "หน่วย"}ต่อแพ็ค (ไม่บังคับ ไว้เติมค่าตอนซื้อเพิ่ม)
            <input inputMode="decimal" value={pu.packSize} onChange={(e) => pu.setPackSize(e.target.value)} />
          </label>
        </>
      )}
      <label className={s.field}>
        กลุ่มราคา (สินค้าหลายแบบที่ขายราคาชิ้นแรก/ชิ้นถัดไปร่วมกัน เช่น อะคริลิค)
        <select
          value={newGroup ? "__new" : group}
          onChange={(e) => {
            const v = e.target.value;
            setNewGroup(v === "__new");
            setGroup(v === "__new" ? "" : v);
          }}
        >
          <option value="">ไม่อยู่กลุ่ม</option>
          {groupNames.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
          <option value="__new">+ สร้างกลุ่มใหม่…</option>
        </select>
      </label>
      {newGroup && (
        <label className={s.field}>
          ชื่อกลุ่มใหม่
          <input value={group} maxLength={30} onChange={(e) => setGroup(e.target.value)} placeholder="เช่น อะคริลิค" autoFocus />
        </label>
      )}
      {gname ? (
        <>
          <label className={s.field}>
            ราคาชิ้นแรก (บาท){sibling ? ` · ตอนนี้ ${sibling.first}` : ""}
            <input inputMode="decimal" value={tFirst} onChange={(e) => setTFirst(e.target.value)} placeholder={sibling ? String(sibling.first) : ""} />
          </label>
          <label className={s.field}>
            ราคาชิ้นถัดไป (บาท){sibling ? ` · ตอนนี้ ${sibling.next}` : ""}
            <input inputMode="decimal" value={tNext} onChange={(e) => setTNext(e.target.value)} placeholder={sibling ? String(sibling.next) : ""} />
          </label>
          {tierSet && unitCost !== null && (
            <p className={m.hint}>
              ต้นทุน {baht(unitCost)} → กำไรชิ้นแรก {baht(tierSet.first - unitCost)} · ชิ้นถัดไป {baht(tierSet.next - unitCost)}
            </p>
          )}
          <p className={m.hint}>ราคานี้ใช้กับทุกแบบในกลุ่ม (บันทึกแล้วปรับให้ตรงกันทุกสินค้า)</p>
        </>
      ) : (
        <>
          <label className={s.field}>
            ราคาขายต่อหน่วย (บาท · ว่าง = ไม่ได้ขาย เป็นวัตถุดิบ)
            <input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
          </label>
          {priceN !== null && (
            <p className={profit !== null && profit < 0 ? s.error : m.hint}>
              {profit === null
                ? "ใส่ต้นทุนเพื่อดูกำไร"
                : `ต้นทุน ${baht(unitCost ?? 0)} → กำไร ${baht(profit)} ต่อ${unit || "หน่วย"} (${priceN > 0 ? Math.round((profit / priceN) * 100) : 0}%)${profit < 0 ? " · ขายต่ำกว่าทุน!" : ""}`}
            </p>
          )}
        </>
      )}
      {tracked && (
        <label className={s.field}>
          เตือน &quot;ใกล้หมด&quot; เมื่อเหลือ (ว่าง = ไม่เตือน)
          <input inputMode="decimal" value={lowAt} onChange={(e) => setLowAt(e.target.value)} />
        </label>
      )}
      <fieldset className={s.fieldset}>
        <legend>ส่วนประกอบ (ขาย 1 หน่วยจะตัดสต็อกของพวกนี้ด้วย)</legend>
        {parts.map((p, i) => (
          <div key={i} className={m.partRow}>
            <select value={p.id} onChange={(e) => setParts(parts.map((x, j) => (j === i ? { ...x, id: e.target.value } : x)))} aria-label="วัตถุดิบ">
              <option value="">เลือกวัตถุดิบ…</option>
              {others.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
            ×
            <input style={{ width: 70, minHeight: 44, borderRadius: 12, border: "2px solid var(--a-line)", padding: "0 8px", font: "inherit", fontSize: 16 }} inputMode="decimal" value={p.per} onChange={(e) => setParts(parts.map((x, j) => (j === i ? { ...x, per: e.target.value } : x)))} aria-label="จำนวนต่อหน่วย" />
            <button type="button" className={s.iconBtn} onClick={() => setParts(parts.filter((_, j) => j !== i))} aria-label="เอาออก">
              ✕
            </button>
          </div>
        ))}
        {others.length > 0 && parts.length < 10 && (
          <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setParts([...parts, { id: "", per: "1" }])}>
            + เพิ่มส่วนประกอบ
          </button>
        )}
        {others.length === 0 && <span className={m.hint}>เพิ่มวัตถุดิบ (เช่น กระดาษ) ที่นับสต็อกก่อน แล้วค่อยผูกที่นี่</span>}
      </fieldset>
      {tracked && !gname && (
        <label className={s.fieldInline}>
          <input type="checkbox" checked={material ?? priceN === null} onChange={(e) => setMaterial(e.target.checked)} />
          เป็นวัสดุ (เช่น กระดาษ) · โชว์ในตะกร้าให้กด −/+ ตอนขาย
        </label>
      )}
      {!isNew && (
        <label className={s.fieldInline}>
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
          ใช้งาน/เปิดขาย
        </label>
      )}
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
      <div className={s.btnRow}>
        <button type="button" className={`${s.btn} ${s.primary}`} disabled={!ok || busy} onClick={() => void go()}>
          {busy ? "กำลังบันทึก…" : "บันทึก"}
        </button>
        <button type="button" className={s.btn} onClick={onClose}>
          ยกเลิก
        </button>
      </div>
    </Shell>
  );
}
