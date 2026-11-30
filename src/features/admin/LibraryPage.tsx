"use client";

import { useEffect, useMemo, useState } from "react";
import { LAYOUTS } from "@/features/booth/model/layouts";
import { deleteAsset, describeError, setDisabledLayouts, subscribeLibrary, subscribeLibrarySettings, updateAsset } from "@/features/library/repo";
import type { AssetType, LibraryAsset } from "@/features/library/types";
import { ImportPanel } from "./ImportPanel";
import s from "./admin.module.css";

type Tab = AssetType | "layouts";

/** คลังของตกแต่งของร้าน: สติ๊กเกอร์ / พื้นหลัง (นำเข้า จัดหมวด เปิด-ปิด แนะนำ) และแบบจัดรูปที่เปิดให้ลูกค้า */
export function LibraryPage() {
  const [tab, setTab] = useState<Tab>("sticker");
  const [assets, setAssets] = useState<LibraryAsset[] | null>(null);
  const [disabled, setDisabled] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [editing, setEditing] = useState<LibraryAsset | null>(null);
  const [cat, setCat] = useState<string>("ทั้งหมด");

  useEffect(() => subscribeLibrary(false, setAssets, setError), []);
  useEffect(() => subscribeLibrarySettings((st) => setDisabled(st.disabledLayouts)), []);

  const list = useMemo(() => (assets ?? []).filter((a) => a.type === tab), [assets, tab]);
  const cats = useMemo(() => ["ทั้งหมด", ...new Set(list.map((a) => a.category))], [list]);
  const shown = cat === "ทั้งหมด" ? list : list.filter((a) => a.category === cat);

  const act = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
    } catch (e) {
      setError(describeError(e));
    }
  };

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
            }}
          >
            {name}
            {id !== "layouts" && assets ? ` ${assets.filter((a) => a.type === id).length}` : ""}
          </button>
        ))}
      </div>

      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}

      {tab === "layouts" ? (
        <section className={s.card} style={{ width: "100%", maxWidth: "none" }}>
          <p className={s.muted}>ติ๊กออกเพื่อซ่อนแบบนั้นจากหน้าเลือกแบบของลูกค้า</p>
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
            </div>
          )}

          <div className={s.chips}>
            {cats.map((c) => (
              <button key={c} type="button" className={s.chip} aria-pressed={cat === c} onClick={() => setCat(c)}>
                {c}
                {c !== "ทั้งหมด" ? ` ${list.filter((a) => a.category === c).length}` : ""}
              </button>
            ))}
          </div>

          {assets === null ? (
            <p className={s.muted}>กำลังโหลด…</p>
          ) : shown.length === 0 ? (
            <div className={s.empty}>ยังไม่มี{tab === "sticker" ? "สติ๊กเกอร์" : "พื้นหลัง"}ของร้าน · ลูกค้าใช้ชุดตั้งต้นในแอปไปก่อน</div>
          ) : (
            <ul className={s.assetGrid}>
              {shown.map((a) => (
                <li key={a.id} className={s.assetTile} data-off={!a.active || undefined}>
                  <button type="button" className={s.assetImg} onClick={() => setEditing(a)} aria-label={`แก้ ${a.name}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={a.src} alt="" />
                  </button>
                  <b className={s.tileName}>{a.name}</b>
                  <span className={s.muted}>{a.category}</span>
                  <div className={s.btnRow}>
                    <button
                      type="button"
                      className={`${s.chip} ${s.mini}`}
                      aria-pressed={a.recommended}
                      onClick={() => act(() => updateAsset(a.id, { recommended: !a.recommended }))}
                    >
                      ★ แนะนำ
                    </button>
                    <button type="button" className={`${s.chip} ${s.mini}`} aria-pressed={a.active} onClick={() => act(() => updateAsset(a.id, { active: !a.active }))}>
                      {a.active ? "เปิดใช้" : "ซ่อน"}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {editing && (
        <EditDialog
          asset={editing}
          categories={[...new Set(list.map((a) => a.category))]}
          onClose={() => setEditing(null)}
          onSave={(p) =>
            act(async () => {
              await updateAsset(editing.id, p);
              setEditing(null);
            })
          }
          onDelete={() =>
            act(async () => {
              if (!window.confirm(`ลบ "${editing.name}" ออกจากคลัง? บอร์ดของลูกค้าที่ใช้ชิ้นนี้อยู่จะไม่เห็นชิ้นนี้`)) return;
              await deleteAsset(editing.id);
              setEditing(null);
            })
          }
        />
      )}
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
    </div>
  );
}
