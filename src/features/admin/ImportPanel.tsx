"use client";

import { useRef, useState } from "react";
import { addAsset, describeError } from "@/features/library/repo";
import { backgroundCandidate, categoryFromPath, stickerCandidates, type Candidate } from "@/features/library/importer";
import { isDuplicate } from "@/features/library/imageOps";
import type { AssetType, LibraryAsset } from "@/features/library/types";
import { CutoutEditor } from "./CutoutEditor";
import s from "./admin.module.css";

/**
 * นำเข้าหลายไฟล์ (PHOTOBOOTH_PLAN.md ข้อ 17): เลือกไฟล์/โฟลเดอร์ → แยกชิ้น + ตัดพื้นหลังในเครื่องนี้
 * → ตรวจทาน (เลือก/ไม่เลือก, ย้ายหมวดทีละหลายชิ้น, ป้ายภาพซ้ำ/เล็กเกิน) → ยืนยันสิทธิ์ → นำเข้า
 */
export function ImportPanel({ type, existing, onClose }: { type: AssetType; existing: LibraryAsset[]; onClose: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Candidate[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rights, setRights] = useState(false);
  const [bulkCat, setBulkCat] = useState("");
  const [tolerance, setTolerance] = useState(32);
  /** ความไวอัตโนมัติตามความเรียบของพื้น (ค่าเริ่มต้น) */
  const [autoTol, setAutoTol] = useState(true);
  const [shadows, setShadows] = useState(false);
  const [holes, setHoles] = useState(true);
  /** ชิ้นที่เปิดหน้าต่างแก้ตัดพื้นอยู่ */
  const [cutting, setCutting] = useState<Candidate | null>(null);
  const defaultCat = type === "sticker" ? "นำเข้า" : "ทั่วไป";
  // หมวดของรอบนี้ (จำหมวดล่าสุดไว้ในเครื่อง) + ใช้ชื่อโฟลเดอร์แทนได้
  const catKey = `nextcut-import-cat-${type}`;
  const [category, setCategoryState] = useState(() => {
    try {
      return localStorage.getItem(catKey) || defaultCat;
    } catch {
      return defaultCat;
    }
  });
  const setCategory = (v: string) => {
    setCategoryState(v);
    try {
      localStorage.setItem(catKey, v.trim());
    } catch {
      /* ไม่มีที่เก็บ: ไม่จำก็ได้ */
    }
  };
  const [useFolder, setUseFolder] = useState(true);

  const process = async (files: File[]) => {
    const imgs = files.filter((f) => f.type.startsWith("image/"));
    if (!imgs.length) return;
    setError(null);
    const out: Candidate[] = [];
    for (let i = 0; i < imgs.length; i++) {
      const f = imgs[i];
      setBusy(`กำลังประมวลผล ${i + 1}/${imgs.length} · ${f.name}`);
      const base = category.trim().slice(0, 30) || defaultCat;
      const cat = useFolder ? categoryFromPath((f as File & { webkitRelativePath?: string }).webkitRelativePath ?? "", base) : base;
      try {
        if (type === "sticker") out.push(...(await stickerCandidates(f, cat, autoTol ? null : tolerance, { shadows, holes })));
        else out.push(await backgroundCandidate(f, cat));
      } catch (e) {
        console.warn("ประมวลผลไม่ได้", f.name, e);
      }
      // ให้หน้าจอได้อัปเดตระหว่างไฟล์ใหญ่ ๆ
      await new Promise((r) => setTimeout(r, 0));
    }
    setItems((prev) => [...prev, ...out]);
    setBusy(null);
  };

  // ป้ายภาพซ้ำ: ซ้ำกับของในคลัง หรือซ้ำกับชิ้นก่อนหน้าในชุดนี้
  const dupKeys = new Set<string>();
  items.forEach((c, i) => {
    if (existing.some((e) => e.hash && isDuplicate(e.hash, c.hash)) || items.slice(0, i).some((p) => isDuplicate(p.hash, c.hash))) dupKeys.add(c.key);
  });
  const chosen = items.filter((c) => c.selected);
  const cats = [...new Set([...existing.filter((e) => e.type === type).map((e) => e.category), ...items.map((c) => c.category)])];

  const patch = (k: string, p: Partial<Candidate>) => setItems((list) => list.map((c) => (c.key === k ? { ...c, ...p } : c)));

  const run = async () => {
    if (!rights) return setError("ติ๊กยืนยันสิทธิ์ใช้ไฟล์ก่อน");
    setError(null);
    const base = existing.reduce((m, e) => Math.max(m, e.order), 0);
    let done = 0;
    try {
      for (const c of chosen) {
        setBusy(`กำลังนำเข้า ${done + 1}/${chosen.length}`);
        await addAsset({
          type,
          name: c.name.slice(0, 40) || "ไม่มีชื่อ",
          category: c.category.slice(0, 30) || defaultCat,
          src: c.src,
          w: c.w,
          h: c.h,
          hash: c.hash,
          recommended: false,
          active: true,
          order: base + done + 1,
          ...(type === "background" ? { mode: c.mode ?? "tile", tile: 60, asBoard: true, asPaper: c.mode !== "cover", edge: "torn" as const } : {}),
        });
        done++;
      }
      setBusy(null);
      onClose();
    } catch (e) {
      setBusy(null);
      setError(`นำเข้าได้ ${done} จาก ${chosen.length} · ${describeError(e)}`);
      setItems((list) => list.slice(done));
    }
  };

  return (
    <section className={s.importBox} aria-label={type === "sticker" ? "นำเข้าสติ๊กเกอร์" : "นำเข้าพื้นหลัง"}>
      <div className={s.rowBetween}>
        <h2 className={s.h2}>{type === "sticker" ? "นำเข้าสติ๊กเกอร์" : "นำเข้าพื้นหลัง"}</h2>
        <button type="button" className={`${s.btn} ${s.sm}`} onClick={onClose}>
          ปิด
        </button>
      </div>

      <div
        className={s.drop}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void process(Array.from(e.dataTransfer.files));
        }}
      >
        <p className={s.muted}>
          ลากไฟล์มาวาง หรือเลือกไฟล์/โฟลเดอร์ทีละเยอะ ๆ · PNG JPG WebP ·{" "}
          {type === "sticker" ? "รูปชีตที่มีหลายชิ้น ระบบแยกเป็นชิ้นและตัดพื้นให้" : "ระบบเดาให้ว่าปูลาย (ขอบต่อกันเนียน) หรือเต็มบอร์ด"}
        </p>
        <div className={s.btnRow}>
          <label className={s.fieldInline}>
            หมวด
            <input list="cats" value={category} onChange={(e) => setCategory(e.target.value)} maxLength={30} placeholder={defaultCat} style={{ width: 150 }} />
          </label>
          <label className={s.fieldInline} title="เลือกทั้งโฟลเดอร์: ไฟล์ในโฟลเดอร์ย่อยเข้าหมวดตามชื่อโฟลเดอร์นั้น">
            <input type="checkbox" checked={useFolder} onChange={(e) => setUseFolder(e.target.checked)} />
            ใช้ชื่อโฟลเดอร์เป็นหมวด
          </label>
        </div>
        <div className={s.btnRow}>
          <button type="button" className={`${s.btn} ${s.primary}`} onClick={() => fileRef.current?.click()} disabled={!!busy}>
            เลือกไฟล์
          </button>
          <button type="button" className={s.btn} onClick={() => folderRef.current?.click()} disabled={!!busy}>
            เลือกโฟลเดอร์
          </button>
        </div>
        {type === "sticker" && (
          <label className={s.fieldInline} title="อัตโนมัติ = ดูจากพื้นของแต่ละรูป (แนะนำ) · ปิดเพื่อเลื่อนตั้งเอง">
            <input type="checkbox" checked={autoTol} onChange={(e) => setAutoTol(e.target.checked)} />
            ความไวตัดพื้นอัตโนมัติ
          </label>
        )}
        {type === "sticker" && !autoTol && (
          <label className={s.fieldInline}>
            ความไวตัดพื้น {tolerance}
            <input type="range" min={6} max={80} value={tolerance} onChange={(e) => setTolerance(Number(e.target.value))} style={{ width: 160 }} />
          </label>
        )}
        {type === "sticker" && (
          <label className={s.fieldInline} title="ตัดเงาตกสีเทาที่ติดกับพื้น · สติ๊กเกอร์สีเทาที่ไม่มีเส้นขอบอาจโดนตัดด้วย">
            <input type="checkbox" checked={shadows} onChange={(e) => setShadows(e.target.checked)} />
            ลบเงา
          </label>
        )}
        {type === "sticker" && (
          <label className={s.fieldInline} title="ตัดพื้นที่สีเดียวกับพื้นหลังที่ถูกล้อมอยู่ตรงกลาง เช่น รูโดนัท รูกระดุม">
            <input type="checkbox" checked={holes} onChange={(e) => setHoles(e.target.checked)} />
            ตัดรูตรงกลาง
          </label>
        )}
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => void process(Array.from(e.target.files ?? [])).then(() => (e.target.value = ""))} />
        <input
          ref={folderRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
          onChange={(e) => void process(Array.from(e.target.files ?? [])).then(() => (e.target.value = ""))}
        />
      </div>

      <datalist id="cats">
              {cats.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
      {busy && <p className={s.muted} role="status">{busy}</p>}
      {error && <p className={s.error} role="alert">{error}</p>}

      {items.length > 0 && (
        <>
          <div className={s.bulkBar}>
            <span>
              เลือก {chosen.length} จาก {items.length} ชิ้น{dupKeys.size ? ` · ซ้ำ ${dupKeys.size}` : ""}
            </span>
            <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setItems((l) => l.map((c) => ({ ...c, selected: true })))}>
              เลือกทั้งหมด
            </button>
            <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setItems((l) => l.map((c) => ({ ...c, selected: !dupKeys.has(c.key) && !c.flags.small })))}>
              ไม่เอาที่ซ้ำ/เล็กเกิน
            </button>
            <label className={s.fieldInline}>
              ย้ายที่เลือกไปหมวด
              <input list="cats" value={bulkCat} onChange={(e) => setBulkCat(e.target.value)} placeholder="ชื่อหมวด" style={{ width: 130 }} />
            </label>
            <button
              type="button"
              className={`${s.btn} ${s.sm}`}
              disabled={!bulkCat.trim()}
              onClick={() => setItems((l) => l.map((c) => (c.selected ? { ...c, category: bulkCat.trim() } : c)))}
            >
              ย้าย
            </button>
          </div>

          <ul className={s.assetGrid}>
            {items.map((c) => (
              <li key={c.key} className={s.assetTile} data-off={!c.selected || undefined}>
                <button type="button" className={s.assetImg} aria-pressed={c.selected} onClick={() => patch(c.key, { selected: !c.selected })} aria-label={`${c.selected ? "ไม่เอา" : "เอา"} ${c.name}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={c.src} alt="" />
                  <span className={s.check}>{c.selected ? "✓" : ""}</span>
                </button>
                {c.type === "sticker" && (
                  <button type="button" className={s.cutBtn} onClick={() => setCutting(c)} aria-label={`แก้ตัดพื้น ${c.name}`} title="แก้ตัดพื้น">
                    ✂️
                  </button>
                )}
                <div className={s.flags}>
                  {dupKeys.has(c.key) && <span className={`${s.pill} ${s.toneWait}`}>ซ้ำ</span>}
                  {c.flags.small && <span className={`${s.pill} ${s.toneDanger}`}>เล็กเกินไป</span>}
                  {c.flags.edge && <span className={`${s.pill} ${s.toneWarn}`}>ตรวจขอบ</span>}
                  {c.mode && <span className={`${s.pill} ${s.toneMute}`}>{c.mode === "tile" ? "ปูลาย" : "เต็มบอร์ด"}</span>}
                </div>
                <input className={s.tileInput} value={c.name} onChange={(e) => patch(c.key, { name: e.target.value })} aria-label="ชื่อ" />
                <input className={s.tileInput} list="cats" value={c.category} onChange={(e) => patch(c.key, { category: e.target.value })} aria-label="หมวด" />
              </li>
            ))}
          </ul>

          <div className={s.rowBetween}>
            <label className={s.fieldInline}>
              <input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} />
              ยืนยันว่าร้านมีสิทธิ์ใช้ไฟล์เหล่านี้
            </label>
            <button type="button" className={`${s.btn} ${s.primary}`} onClick={run} disabled={!!busy || !chosen.length}>
              นำเข้า {chosen.length} ชิ้น
            </button>
          </div>
        </>
      )}
      {cutting && (
        <CutoutEditor
          src={cutting.src}
          orig={cutting.orig}
          onClose={() => setCutting(null)}
          onSave={(src) => {
            patch(cutting.key, { src });
            setCutting(null);
          }}
        />
      )}
    </section>
  );
}
