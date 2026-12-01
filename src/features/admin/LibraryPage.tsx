"use client";

import { useAsk } from "@/components/ui/useAsk";
import { adminAsk } from "./askTheme";
import { useEffect, useMemo, useState } from "react";
import { FONTS, GROUP_NAME } from "@/features/booth/model/fonts";
import { LAYOUTS } from "@/features/booth/model/layouts";
import {
  deleteAsset,
  deleteAssets,
  describeError,
  setCategoryCovers,
  setCategoryOrder,
  setDisabledFonts,
  setDisabledLayouts,
  setDisabledModes,
  setTheme,
  subscribeLibrary,
  subscribeLibrarySettings,
  updateAsset,
  updateAssets,
} from "@/features/library/repo";
import { EMPTY_SETTINGS, sortCategories, THEMES, type AssetType, type LibraryAsset, type LibrarySettings } from "@/features/library/types";
import { ImportPanel } from "./ImportPanel";
import { CutoutEditor } from "./CutoutEditor";
import { hasWhiteBlob } from "@/features/library/imageOps";
import s from "./admin.module.css";

type Tab = AssetType | "layouts" | "fonts" | "theme";

/**
 * คลังของตกแต่งของร้าน: สติ๊กเกอร์ / พื้นหลัง (นำเข้า จัดหมวด เปิด-ปิด แนะนำ) และแบบจัดรูปที่เปิดให้ลูกค้า
 * จัดการหมวด (เรียง/เปลี่ยนชื่อ/ลบ = ย้าย) และเลือกหลายรายการ (ย้ายหมวด/ซ่อน-แสดง/ลบ) · PHOTOBOOTH_PLAN.md ข้อ 23
 */
export function LibraryPage() {
  const [ask, askDialog] = useAsk(adminAsk);
  const [tab, setTab] = useState<Tab>("sticker");
  const [assets, setAssets] = useState<LibraryAsset[] | null>(null);
  const [settings, setSettings] = useState<LibrarySettings>(EMPTY_SETTINGS);
  const disabled = settings.disabledLayouts;
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [editing, setEditing] = useState<LibraryAsset | null>(null);
  const [cat, setCat] = useState<string>("ทั้งหมด");
  const [managing, setManaging] = useState(false);
  // โหมดเลือกหลายรายการ: null = ปิด
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const [moveTo, setMoveTo] = useState("");

  useEffect(() => subscribeLibrary(false, setAssets, setError), []);
  useEffect(() => subscribeLibrarySettings(setSettings), []);

  const list = useMemo(() => (assets ?? []).filter((a) => a.type === tab), [assets, tab]);
  const realCats = useMemo(() => sortCategories([...new Set(list.map((a) => a.category))], settings.categoryOrder), [list, settings.categoryOrder]);
  const cats = ["ทั้งหมด", ...realCats];
  // ตัวกรอง "พื้นขาวค้าง": ตรวจรูปทีละชิ้นในเครื่องนี้ (ครั้งแรกที่กด) · null = ยังไม่ตรวจ
  const [whiteOnly, setWhiteOnly] = useState(false);
  const [whiteIds, setWhiteIds] = useState<Set<string> | null>(null);
  const [scanning, setScanning] = useState<string | null>(null);
  const scanWhite = async () => {
    const stickers = (assets ?? []).filter((a) => a.type === "sticker");
    const found = new Set<string>();
    for (let i = 0; i < stickers.length; i++) {
      setScanning(`${i + 1}/${stickers.length}`);
      try {
        if (await whiteBlobIn(stickers[i].src)) found.add(stickers[i].id);
      } catch {
        /* เปิดรูปไม่ได้: ข้าม */
      }
    }
    setScanning(null);
    setWhiteIds(found);
  };
  const byCat = cat === "ทั้งหมด" ? list : list.filter((a) => a.category === cat);
  const shown = whiteOnly && whiteIds ? byCat.filter((a) => whiteIds.has(a.id)) : byCat;
  const pickedIds = picked ? [...picked].filter((id) => list.some((a) => a.id === id)) : [];
  const togglePick = (id: string) =>
    setPicked((p) => {
      const n = new Set(p ?? []);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const act = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
    } catch (e) {
      setError(describeError(e));
    }
  };

  /** ย้ายของทั้งหมวด (เปลี่ยนชื่อ / ลบหมวด) แล้วแก้ลำดับแท็บให้ตรง */
  const moveCategory = (from: string, to: string) =>
    act(async () => {
      const target = to.trim().slice(0, 30);
      if (!target || target === from) return;
      const existed = realCats.includes(target);
      await updateAssets(
        list.filter((a) => a.category === from).map((a) => a.id),
        { category: target },
      );
      // เปลี่ยนชื่อเป็นหมวดใหม่ = อยู่ที่เดิมในลำดับ · ย้ายไปหมวดที่มีอยู่ = เอาหมวดเดิมออก
      if (tab === "sticker") await setCategoryOrder(realCats.flatMap((c) => (c === from ? (existed ? [] : [target]) : [c])));
      // รูปตัวอย่าง: เปลี่ยนชื่อหมวด = ย้ายตาม · ย้ายไปหมวดที่มีอยู่ = ใช้ของหมวดปลายทาง
      const cv = settings.categoryCovers;
      if (tab === "sticker" && cv[from]) {
        const next = { ...cv };
        if (!existed) next[target] = cv[from];
        delete next[from];
        await setCategoryCovers(next);
      }
      if (cat === from) setCat(target);
    });

  return (
    <div className={s.page}>
      <header className={s.header}>
        <h1 className={s.h1}>คลังของแต่ง</h1>
      </header>
      <div className={s.chips} role="tablist" aria-label="ชนิด">
        {(
          [
            ["sticker", "สติ๊กเกอร์"],
            ["background", "พื้นหลัง / กระดาษลาย"],
            ["layouts", "แบบจัดรูป"],
            ["fonts", "ฟอนต์"],
            ["theme", "ธีม"],
          ] as [Tab, string][]
        ).map(([id, name]) => (
          <button
            key={id}
            type="button"
            role="tab"
            className={s.chip}
            aria-selected={tab === id}
            onClick={() => {
              setTab(id);
              setCat("ทั้งหมด");
              setImporting(false);
              setPicked(null);
            }}
          >
            {name}
            {(id === "sticker" || id === "background") && assets ? ` ${assets.filter((a) => a.type === id).length}` : ""}
          </button>
        ))}
      </div>

      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}

      {tab === "theme" ? (
        <section className={s.card} style={{ width: "100%", maxWidth: "none" }}>
          <p className={s.muted}>หน้าตาแอปแต่งรูปของลูกค้า (ไม่เปลี่ยนรูปที่ลูกค้าเซฟ)</p>
          <ul className={s.layoutList}>
            {THEMES.map((t) => (
              <li key={t.id}>
                <label className={s.fieldInline}>
                  <input type="radio" name="booth-theme" checked={settings.theme === t.id} onChange={() => act(() => setTheme(t.id))} />
                  <b>{t.name}</b>
                  <span className={s.muted}>{t.note}</span>
                </label>
              </li>
            ))}
          </ul>
        </section>
      ) : tab === "fonts" ? (
        <section className={s.card} style={{ width: "100%", maxWidth: "none" }}>
          <p className={s.muted}>ติ๊กออกเพื่อซ่อนฟอนต์จากแผ่นพิมพ์ข้อความของลูกค้า · ข้อความที่ใช้ฟอนต์นั้นอยู่แล้วยังแสดงเหมือนเดิม</p>
          <ul className={s.layoutList}>
            {FONTS.map((f) => {
              const on = !settings.disabledFonts.includes(f.id);
              const last = on && FONTS.filter((x) => !settings.disabledFonts.includes(x.id)).length === 1;
              return (
                <li key={f.id}>
                  <label className={s.fieldInline}>
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={last}
                      onChange={() => act(() => setDisabledFonts(on ? [...settings.disabledFonts, f.id] : settings.disabledFonts.filter((x) => x !== f.id)))}
                    />
                    <b style={{ fontFamily: `var(${f.cssVar})`, fontWeight: f.weight, fontSize: 20 }}>สวัสดี Hello 2026 ♡</b>
                    <span className={s.muted}>
                      {f.name} · {GROUP_NAME[f.group]}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </section>
      ) : tab === "layouts" ? (
        <section className={s.card} style={{ width: "100%", maxWidth: "none" }}>
          <p className={s.muted}>ประเภทที่ให้ลูกค้าเลือก (เปิดไว้ประเภทเดียว = ข้ามหน้าเลือกประเภท)</p>
          <ul className={s.layoutList}>
            {(
              [
                ["photobooth", "Photobooth", "แบบมีช่องรูปสำเร็จ (ตัดแบ่งได้ / ใบเดียว)"],
                ["scrapbook", "Scrapbook frame", "คอลลาจ จัดวางอิสระ"],
              ] as const
            ).map(([id, name, note]) => {
              const on = !settings.disabledModes.includes(id);
              const last = on && settings.disabledModes.length >= 1;
              return (
                <li key={id}>
                  <label className={s.fieldInline}>
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={last}
                      onChange={() => act(() => setDisabledModes(on ? [...settings.disabledModes, id] : settings.disabledModes.filter((x) => x !== id)))}
                    />
                    <b>{name}</b>
                    <span className={s.muted}>{note}</span>
                  </label>
                </li>
              );
            })}
          </ul>
          <p className={s.muted}>ติ๊กออกเพื่อซ่อนแบบนั้นจากหน้าเลือกแบบของลูกค้า (Photobooth)</p>
          <ul className={s.layoutList}>
            {LAYOUTS.map((l) => {
              const on = !disabled.includes(l.id);
              return (
                <li key={l.id}>
                  <label className={s.fieldInline}>
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() => act(() => setDisabledLayouts(on ? [...disabled, l.id] : disabled.filter((x) => x !== l.id)))}
                    />
                    <b>{l.name}</b>
                    <span className={s.muted}>
                      {l.group === "cut" ? "ตัดแบ่ง" : "ใบเดียว"} · {l.note}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </section>
      ) : (
        <>
          {importing ? (
            <ImportPanel type={tab} existing={assets ?? []} onClose={() => setImporting(false)} />
          ) : (
            <div className={s.createRow}>
              <button type="button" className={`${s.btn} ${s.primary}`} onClick={() => setImporting(true)}>
                + นำเข้าหลายไฟล์
              </button>
              <button type="button" className={s.btn} onClick={() => setManaging(true)} disabled={!realCats.length}>
                จัดการหมวด
              </button>
              <button type="button" className={s.btn} aria-pressed={!!picked} onClick={() => setPicked((p) => (p ? null : new Set()))} disabled={!list.length}>
                {picked ? "เลิกเลือก" : "เลือกหลายรายการ"}
              </button>
            </div>
          )}

          {picked && (
            <div className={s.bulkBar} role="toolbar" aria-label="คำสั่งสำหรับรายการที่เลือก">
              <span>เลือก {pickedIds.length} ชิ้น</span>
              <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setPicked(new Set([...picked, ...shown.map((a) => a.id)]))}>
                {cat === "ทั้งหมด" ? "เลือกทั้งหมด" : "เลือกทั้งหมดในหมวดนี้"}
              </button>
              <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setPicked(new Set())} disabled={!pickedIds.length}>
                ล้างที่เลือก
              </button>
              <label className={s.fieldInline}>
                ย้ายไปหมวด
                <input list="lib-cats" value={moveTo} onChange={(e) => setMoveTo(e.target.value)} placeholder="ชื่อหมวด" maxLength={30} style={{ width: 130 }} />
              </label>
              <button
                type="button"
                className={`${s.btn} ${s.sm}`}
                disabled={!pickedIds.length || !moveTo.trim()}
                onClick={() =>
                  act(async () => {
                    await updateAssets(pickedIds, { category: moveTo.trim().slice(0, 30) });
                    setPicked(new Set());
                  })
                }
              >
                ย้าย
              </button>
              <button type="button" className={`${s.btn} ${s.sm}`} disabled={!pickedIds.length} onClick={() => act(() => updateAssets(pickedIds, { active: false }))}>
                ซ่อน
              </button>
              <button type="button" className={`${s.btn} ${s.sm}`} disabled={!pickedIds.length} onClick={() => act(() => updateAssets(pickedIds, { active: true }))}>
                แสดง
              </button>
              <button
                type="button"
                className={`${s.btn} ${s.sm} ${s.danger}`}
                disabled={!pickedIds.length}
                onClick={() =>
                  act(async () => {
                    const ok = await ask({
                      title: `ลบ ${pickedIds.length} ชิ้นออกจากคลัง?`,
                      body: "ลบแล้วกู้คืนไม่ได้ และบอร์ดของลูกค้าที่ใช้ชิ้นเหล่านี้อยู่จะไม่เห็นชิ้นนั้น",
                      ok: `ลบ ${pickedIds.length} ชิ้น`,
                      danger: true,
                    });
                    if (!ok) return;
                    await deleteAssets(pickedIds);
                    setPicked(new Set());
                  })
                }
              >
                ลบ{pickedIds.length ? ` ${pickedIds.length}` : ""}
              </button>
              <datalist id="lib-cats">
                {realCats.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
          )}

          <div className={s.chips}>
            {cats.map((c) => (
              <button key={c} type="button" className={s.chip} aria-pressed={cat === c} onClick={() => setCat(c)}>
                {c}
                {c !== "ทั้งหมด" ? ` ${list.filter((a) => a.category === c).length}` : ""}
              </button>
            ))}
            {tab === "sticker" && (
              <button
                type="button"
                className={s.chip}
                aria-pressed={whiteOnly}
                disabled={!!scanning}
                title="หาสติ๊กเกอร์ที่ยังมีพื้นขาวทึบก้อนใหญ่ค้างข้างใน (เดาจากรูป ตัวสติ๊กเกอร์ที่เป็นสีขาวจริงก็ขึ้นได้)"
                onClick={() => {
                  if (!whiteOnly && !whiteIds) void scanWhite();
                  setWhiteOnly((v) => !v);
                }}
              >
                ⚠️ พื้นขาวค้าง{scanning ? ` (ตรวจ ${scanning})` : whiteIds ? ` ${list.filter((a) => whiteIds.has(a.id)).length}` : ""}
              </button>
            )}
          </div>

          {assets === null ? (
            <p className={s.muted}>กำลังโหลด…</p>
          ) : shown.length === 0 ? (
            <div className={s.empty}>ยังไม่มี{tab === "sticker" ? "สติ๊กเกอร์" : "พื้นหลัง"}ของร้าน · ลูกค้าใช้ชุดตั้งต้นในแอปไปก่อน</div>
          ) : (
            <ul className={s.assetGrid}>
              {shown.map((a) => (
                <li key={a.id} className={s.assetTile} data-off={!a.active || undefined} data-picked={picked?.has(a.id) || undefined}>
                  <button
                    type="button"
                    className={s.assetImg}
                    onClick={() => (picked ? togglePick(a.id) : setEditing(a))}
                    aria-label={picked ? `เลือก ${a.name}` : `แก้ ${a.name}`}
                    aria-pressed={picked ? picked.has(a.id) : undefined}
                  >
                    {picked && (
                      <span className={s.pickMark} aria-hidden="true">
                        {picked.has(a.id) ? "✓" : ""}
                      </span>
                    )}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={a.src} alt="" />
                  </button>
                  {/* การ์ดเหลือแค่รูป (ชื่อ/หมวดแก้ได้ในหน้าต่าง "แก้") · ปุ่มไอคอนลอยบนรูป · ซ่อนตอนเลือกหลายรายการ */}
                  {!picked && (
                    <>
                      <button
                        type="button"
                        className={`${s.tileIcon} ${s.tileIconL}`}
                        aria-pressed={a.recommended}
                        onClick={() => act(() => updateAsset(a.id, { recommended: !a.recommended }))}
                        aria-label={a.recommended ? `เลิกแนะนำ ${a.name}` : `แนะนำ ${a.name}`}
                        title={a.recommended ? "แนะนำอยู่ (แตะเพื่อเลิก)" : "แนะนำ"}
                      >
                        {a.recommended ? "★" : "☆"}
                      </button>
                      <button
                        type="button"
                        className={`${s.tileIcon} ${s.tileIconR}`}
                        aria-pressed={!a.active}
                        onClick={() => act(() => updateAsset(a.id, { active: !a.active }))}
                        aria-label={a.active ? `ซ่อน ${a.name} จากลูกค้า` : `เปิดใช้ ${a.name}`}
                        title={a.active ? "เปิดใช้อยู่ (แตะเพื่อซ่อน)" : "ซ่อนอยู่ (แตะเพื่อเปิดใช้)"}
                      >
                        {a.active ? "👁" : "🚫"}
                      </button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {managing && (
        <CategoryDialog
          cats={realCats}
          counts={new Map(realCats.map((c) => [c, list.filter((a) => a.category === c).length]))}
          ordered={tab === "sticker"}
          items={tab === "sticker" ? new Map(realCats.map((c) => [c, list.filter((a) => a.category === c)])) : undefined}
          covers={settings.categoryCovers}
          onCover={(c, id) =>
            act(() => setCategoryCovers(Object.fromEntries(Object.entries({ ...settings.categoryCovers, [c]: id }).filter(([k]) => realCats.includes(k)))))
          }
          onClose={() => setManaging(false)}
          onReorder={(order) => act(() => setCategoryOrder(order))}
          onMove={moveCategory}
        />
      )}

      {editing && (
        <EditDialog
          asset={editing}
          categories={realCats}
          onClose={() => setEditing(null)}
          onSave={(p) =>
            act(async () => {
              await updateAsset(editing.id, p);
              setEditing(null);
            })
          }
          onDelete={() =>
            act(async () => {
              const ok = await ask({ title: `ลบ "${editing.name}" ออกจากคลัง?`, body: "บอร์ดของลูกค้าที่ใช้ชิ้นนี้อยู่จะไม่เห็นชิ้นนี้", ok: "ลบ", danger: true });
              if (!ok) return;
              await deleteAsset(editing.id);
              setEditing(null);
            })
          }
        />
      )}
      {askDialog}
    </div>
  );
}

/**
 * จัดการหมวด: เรียงลำดับแท็บที่ลูกค้าเห็น (เฉพาะสติ๊กเกอร์) · เปลี่ยนชื่อ · ลบ = ย้ายของทั้งหมวดไปหมวดอื่น
 * ไม่มีปุ่มลบของทั้งหมวดในครั้งเดียว (ใช้โหมดเลือกหลายรายการแทน) กันกดพลาด
 */
function CategoryDialog({
  cats,
  counts,
  ordered,
  items,
  covers,
  onCover,
  onClose,
  onReorder,
  onMove,
}: {
  cats: string[];
  counts: Map<string, number>;
  ordered: boolean;
  /** สติ๊กเกอร์ในแต่ละหมวด (สำหรับเลือกรูปตัวอย่าง) · undefined = แท็บนี้ไม่มีรูปตัวอย่าง (พื้นหลัง) */
  items?: Map<string, LibraryAsset[]>;
  covers: Record<string, string>;
  onCover: (cat: string, id: string) => void;
  onClose: () => void;
  onReorder: (order: string[]) => void;
  onMove: (from: string, to: string) => void;
}) {
  const [edit, setEdit] = useState<{ cat: string; mode: "rename" | "delete"; value: string } | null>(null);
  const [coverFor, setCoverFor] = useState<string | null>(null);
  const coverOf = (c: string) => {
    const xs = items?.get(c) ?? [];
    return xs.find((a) => a.id === covers[c]) ?? xs[0];
  };
  const swap = (i: number, j: number) => {
    const o = [...cats];
    [o[i], o[j]] = [o[j], o[i]];
    onReorder(o);
  };

  return (
    <div className={s.scrim} role="dialog" aria-modal="true" aria-labelledby="cat-title" onClick={onClose}>
      <div className={s.dialog} onClick={(e) => e.stopPropagation()}>
        <h2 id="cat-title" className={s.h2}>
          จัดการหมวด
        </h2>
        {ordered && <p className={s.muted}>ลำดับนี้ = ลำดับแท็บในถาดของลูกค้า · แตะรูปเพื่อเปลี่ยนรูปตัวอย่างของหมวด</p>}
        <ul className={s.catList}>
          {cats.map((c, i) => (
            <li key={c}>
              {edit?.cat === c ? (
                <form
                  className={s.catEdit}
                  onSubmit={(e) => {
                    e.preventDefault();
                    onMove(c, edit.value);
                    setEdit(null);
                  }}
                >
                  <span className={s.muted}>{edit.mode === "rename" ? `เปลี่ยนชื่อ ${c}` : `ย้าย ${counts.get(c) ?? 0} ชิ้นใน ${c} ไปหมวด`}</span>
                  {edit.mode === "rename" ? (
                    <input value={edit.value} onChange={(e) => setEdit({ ...edit, value: e.target.value })} maxLength={30} autoFocus aria-label="ชื่อหมวดใหม่" />
                  ) : (
                    <select value={edit.value} onChange={(e) => setEdit({ ...edit, value: e.target.value })} autoFocus aria-label="หมวดปลายทาง">
                      <option value="">เลือกหมวด…</option>
                      {cats
                        .filter((x) => x !== c)
                        .map((x) => (
                          <option key={x} value={x}>
                            {x}
                          </option>
                        ))}
                    </select>
                  )}
                  <button type="submit" className={`${s.btn} ${s.sm} ${s.primary}`} disabled={!edit.value.trim() || edit.value.trim() === c}>
                    {edit.mode === "rename" ? "บันทึก" : "ย้ายแล้วลบหมวด"}
                  </button>
                  <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setEdit(null)}>
                    ยกเลิก
                  </button>
                </form>
              ) : (
                <div className={s.catRow}>
                  {items && (
                    <button
                      type="button"
                      className={s.catCover}
                      aria-expanded={coverFor === c}
                      aria-label={`เปลี่ยนรูปตัวอย่างของ ${c}`}
                      onClick={() => setCoverFor((x) => (x === c ? null : c))}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {coverOf(c) && <img src={coverOf(c)!.src} alt="" />}
                    </button>
                  )}
                  <b className={s.tileName}>{c}</b>
                  <span className={s.muted}>{counts.get(c) ?? 0}</span>
                  {ordered && (
                    <>
                      <button type="button" className={`${s.chip} ${s.mini}`} onClick={() => swap(i, i - 1)} disabled={i === 0} aria-label={`เลื่อน ${c} ขึ้น`}>
                        ↑
                      </button>
                      <button type="button" className={`${s.chip} ${s.mini}`} onClick={() => swap(i, i + 1)} disabled={i === cats.length - 1} aria-label={`เลื่อน ${c} ลง`}>
                        ↓
                      </button>
                    </>
                  )}
                  <button type="button" className={`${s.chip} ${s.mini}`} onClick={() => setEdit({ cat: c, mode: "rename", value: c })}>
                    เปลี่ยนชื่อ
                  </button>
                  <button type="button" className={`${s.chip} ${s.mini}`} onClick={() => setEdit({ cat: c, mode: "delete", value: "" })} disabled={cats.length < 2}>
                    ลบ
                  </button>
                </div>
              )}
              {items && coverFor === c && edit?.cat !== c && (
                <div className={s.coverPick} role="radiogroup" aria-label={`รูปตัวอย่างของ ${c}`}>
                  {(items.get(c) ?? []).map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      role="radio"
                      aria-checked={coverOf(c)?.id === a.id}
                      aria-label={a.name}
                      onClick={() => {
                        onCover(c, a.id);
                        setCoverFor(null);
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={a.src} alt="" />
                    </button>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
        <button type="button" className={s.btn} onClick={onClose}>
          ปิด
        </button>
      </div>
    </div>
  );
}

function EditDialog({
  asset,
  categories,
  onClose,
  onSave,
  onDelete,
}: {
  asset: LibraryAsset;
  categories: string[];
  onClose: () => void;
  onSave: (p: Partial<LibraryAsset>) => void;
  onDelete: () => void;
}) {
  const [name, setName] = useState(asset.name);
  const [category, setCategory] = useState(asset.category);
  const [mode, setMode] = useState(asset.mode ?? "tile");
  const [tile, setTile] = useState(asset.tile ?? 60);
  const [asBoard, setAsBoard] = useState(asset.asBoard !== false);
  const [asPaper, setAsPaper] = useState(!!asset.asPaper);
  const [edge, setEdge] = useState(asset.edge ?? "torn");
  const [cutting, setCutting] = useState(false);
  const bg = asset.type === "background";

  return (
    <div className={s.scrim} role="dialog" aria-modal="true" aria-labelledby="edit-title" onClick={onClose}>
      <form
        className={s.dialog}
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          onSave({
            name: name.trim().slice(0, 40) || asset.name,
            category: category.trim().slice(0, 30) || asset.category,
            ...(bg ? { mode, tile, asBoard, asPaper: mode === "tile" && asPaper, edge } : {}),
          });
        }}
      >
        <h2 id="edit-title" className={s.h2}>
          แก้{bg ? "พื้นหลัง" : "สติ๊กเกอร์"}
        </h2>
        <div className={s.editPreview}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={asset.src} alt="" />
        </div>
        {!bg && (
          <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setCutting(true)}>
            ✂️ แก้ตัดพื้น (ลบพื้นขาวที่ค้าง)
          </button>
        )}
        <label className={s.field}>
          ชื่อ
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
        </label>
        <label className={s.field}>
          หมวด
          <input list="edit-cats" value={category} onChange={(e) => setCategory(e.target.value)} maxLength={30} />
          <datalist id="edit-cats">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>
        {bg && (
          <>
            <div className={s.chips}>
              <button type="button" className={s.chip} aria-pressed={mode === "tile"} onClick={() => setMode("tile")}>
                ปูลาย
              </button>
              <button type="button" className={s.chip} aria-pressed={mode === "cover"} onClick={() => setMode("cover")}>
                เต็มบอร์ด
              </button>
            </div>
            {mode === "tile" && (
              <label className={s.fieldInline}>
                ขนาดลาย {tile}
                <input type="range" min={20} max={200} value={tile} onChange={(e) => setTile(Number(e.target.value))} />
              </label>
            )}
            <label className={s.fieldInline}>
              <input type="checkbox" checked={asBoard} onChange={(e) => setAsBoard(e.target.checked)} />
              ใช้เป็นพื้นหลังทั้งบอร์ด
            </label>
            {mode === "tile" && (
              <label className={s.fieldInline}>
                <input type="checkbox" checked={asPaper} onChange={(e) => setAsPaper(e.target.checked)} />
                ใช้เป็นกระดาษแปะ
              </label>
            )}
            {mode === "tile" && asPaper && (
              <div className={s.chips} aria-label="ขอบเริ่มต้นของกระดาษแปะ">
                {(
                  [
                    ["torn", "ขาด"],
                    ["wavy", "หยัก"],
                    ["round", "มน"],
                    ["straight", "ตรง"],
                  ] as const
                ).map(([id, n]) => (
                  <button key={id} type="button" className={s.chip} aria-pressed={edge === id} onClick={() => setEdge(id)}>
                    ขอบ{n}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
        <button type="submit" className={`${s.btn} ${s.primary}`}>
          บันทึก
        </button>
        <button type="button" className={`${s.btn} ${s.danger}`} onClick={onDelete}>
          ลบออกจากคลัง
        </button>
        <button type="button" className={s.btn} onClick={onClose}>
          ยกเลิก
        </button>
      </form>
      {cutting && <CutoutEditor src={asset.src} onClose={() => setCutting(false)} onSave={(src) => onSave({ src })} />}
    </div>
  );
}

/** เปิดรูปสติ๊กเกอร์แล้วตรวจก้อนขาวทึบ (ย่อให้ด้านยาวไม่เกิน 256 px เพื่อความเร็ว) */
async function whiteBlobIn(src: string): Promise<boolean> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const k = Math.min(1, 256 / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.naturalWidth * k));
  c.height = Math.max(1, Math.round(img.naturalHeight * k));
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const d = ctx.getImageData(0, 0, c.width, c.height);
  return hasWhiteBlob({ data: d.data, width: d.width, height: d.height });
}
