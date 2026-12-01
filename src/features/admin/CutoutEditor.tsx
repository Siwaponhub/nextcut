"use client";

import { useEffect, useRef, useState } from "react";
import { matteRgba, wandRegion, type Rgba } from "@/features/library/imageOps";
import { encodeCanvas } from "@/features/library/importer";
import s from "./admin.module.css";

async function loadImageData(src: string, w?: number, h?: number): Promise<ImageData> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = w ?? img.naturalWidth;
  c.height = h ?? img.naturalHeight;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return ctx.getImageData(0, 0, c.width, c.height);
}

/**
 * แก้ตัดพื้น (PHOTOBOOTH_PLAN.md ข้อ 37): แตะรูขาวที่ค้าง = ลบพื้นที่สีใกล้กันที่ติดกัน · โหมดคืน = เอาคืนจากรูปต้นฉบับ
 * orig = รูปก่อนตัดพื้น (ตอนนำเข้า) · ไม่มี (สติ๊กเกอร์ในคลัง) = คืนได้เฉพาะที่ลบไปในรอบนี้
 * ขอบรอบที่ลบเกลี่ยแบบเดียวกับขอบนอก จะได้ไม่เป็นวงขาว
 */
export function CutoutEditor({ src, orig, onSave, onClose }: { src: string; orig?: string; onSave: (src: string) => void | Promise<void>; onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const cur = useRef<ImageData | null>(null);
  const base = useRef<ImageData | null>(null);
  const history = useRef<Uint8ClampedArray[]>([]);
  /** erase = แตะลบ (สีใกล้กันที่ติดกัน) · brush = ยางลบลากนิ้ว (ลบส่วนของตัวข้าง ๆ ที่ติดมา) · restore = แตะคืน */
  const [mode, setMode] = useState<"erase" | "brush" | "restore">("erase");
  const [brush, setBrush] = useState(14);
  const brushing = useRef(false);
  const [tolerance, setTolerance] = useState(28);
  /** จำนวนขั้นที่ย้อนได้ (สะท้อน history ให้ปุ่มรู้ · อ่าน ref ระหว่าง render ไม่ได้) */
  const [undoable, setUndoable] = useState(0);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);

  const paint = () => {
    const c = canvas.current;
    if (c && cur.current) c.getContext("2d")!.putImageData(cur.current, 0, 0);
  };

  useEffect(() => {
    let alive = true;
    void (async () => {
      const now = await loadImageData(src);
      const from = orig ? await loadImageData(orig, now.width, now.height) : new ImageData(new Uint8ClampedArray(now.data), now.width, now.height);
      if (!alive) return;
      cur.current = now;
      base.current = from;
      const c = canvas.current;
      if (c) {
        c.width = now.width;
        c.height = now.height;
      }
      paint();
      setReady(true);
    })();
    return () => {
      alive = false;
    };
  }, [src, orig]);

  /** ยางลบ: วงกลมรัศมี brush px (หน่วยรูปจริง) ที่ตำแหน่งนิ้ว */
  const rub = (e: React.PointerEvent<HTMLCanvasElement>, first: boolean) => {
    const c = canvas.current;
    const now = cur.current;
    if (!c || !now) return;
    const r = c.getBoundingClientRect();
    const cx = ((e.clientX - r.left) / r.width) * now.width;
    const cy = ((e.clientY - r.top) / r.height) * now.height;
    const rad = brush * (now.width / r.width);
    if (first) {
      history.current.push(new Uint8ClampedArray(now.data));
      if (history.current.length > 30) history.current.shift();
    }
    const d = now.data;
    for (let y = Math.max(0, Math.floor(cy - rad)); y <= Math.min(now.height - 1, Math.ceil(cy + rad)); y++)
      for (let x = Math.max(0, Math.floor(cx - rad)); x <= Math.min(now.width - 1, Math.ceil(cx + rad)); x++) {
        const dist = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (dist > rad) continue;
        const i = (y * now.width + x) * 4 + 3;
        // ขอบแปรงนุ่ม 1.5 px
        const k = Math.min(1, (rad - dist) / 1.5);
        d[i] = Math.round(d[i] * (1 - k));
      }
    paint();
    if (first) setUndoable(history.current.length);
  };

  const tap = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (mode === "brush") {
      brushing.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      rub(e, true);
      return;
    }
    const c = canvas.current;
    const now = cur.current;
    const from = base.current;
    if (!c || !now || !from) return;
    const r = c.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * now.width);
    const y = Math.floor(((e.clientY - r.top) / r.height) * now.height);
    const d = now.data;
    const src0: Rgba = { data: from.data, width: from.width, height: from.height };
    const region = wandRegion(src0, x, y, tolerance, mode === "erase" ? (p) => d[p * 4 + 3] > 0 : (p) => d[p * 4 + 3] === 0 && from.data[p * 4 + 3] > 0);
    let changed = 0;
    for (let p = 0; p < region.length; p++) if (region[p]) changed++;
    if (!changed) return;
    history.current.push(new Uint8ClampedArray(d));
    if (history.current.length > 30) history.current.shift();
    for (let p = 0; p < region.length; p++) {
      if (!region[p]) continue;
      const i = p * 4;
      if (mode === "erase") d[i + 3] = 0;
      else for (let k = 0; k < 4; k++) d[i + k] = from.data[i + k];
    }
    // เกลี่ยขอบรอบส่วนที่เปลี่ยน (2 px)
    const w = now.width;
    const h = now.height;
    const mask = new Uint8Array(w * h);
    for (let p = 0; p < mask.length; p++) mask[p] = d[p * 4 + 3] > 0 ? 1 : 0;
    const matted = matteRgba({ data: from.data, width: w, height: h }, mask, true);
    for (let p = 0; p < region.length; p++) {
      if (!region[p]) continue;
      const px = p % w;
      const py = (p - px) / w;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const xx = px + dx;
          const yy = py + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const q = yy * w + xx;
          if (!mask[q] || region[q]) continue;
          const j = q * 4;
          for (let k = 0; k < 4; k++) d[j + k] = matted[j + k];
        }
    }
    paint();
    setUndoable(history.current.length);
  };

  const undo = () => {
    const prev = history.current.pop();
    if (!prev || !cur.current) return;
    cur.current.data.set(prev);
    paint();
    setUndoable(history.current.length);
  };

  const reset = () => {
    if (!history.current.length || !cur.current) return;
    cur.current.data.set(history.current[0]);
    history.current = [];
    paint();
    setUndoable(0);
  };

  const save = async () => {
    if (!canvas.current) return;
    setBusy(true);
    try {
      await onSave(encodeCanvas(canvas.current));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={s.scrim} style={{ zIndex: 60 }} role="dialog" aria-modal="true" aria-labelledby="cutout-title"
      onClick={(e) => {
        // อยู่ในหน้าต่างแก้สติ๊กเกอร์: ไม่ให้คลิกทะลุไปปิดหน้าต่างข้างนอก
        e.stopPropagation();
        onClose();
      }}
    >
      <div className={`${s.dialog} ${s.wideDialog}`} onClick={(e) => e.stopPropagation()}>
        <h2 id="cutout-title" className={s.h2}>
          ✂️ แก้ตัดพื้น
        </h2>
        <p className={s.muted}>
          {mode === "erase" ? "แตะพื้นขาวที่ค้าง (เช่น รูกระดุม รูโดนัท) เพื่อลบ" : mode === "brush" ? "ลากนิ้วลบส่วนที่ติดมา (เช่น ตัวข้าง ๆ ที่ชิดกัน)" : "แตะส่วนที่ลบเกินเพื่อเอาคืน"}
          {!orig && mode === "restore" ? " · คืนได้เฉพาะที่ลบไปในรอบนี้" : ""}
        </p>
        <div className={s.chips} role="group" aria-label="โหมด">
          <button type="button" className={s.chip} aria-pressed={mode === "erase"} onClick={() => setMode("erase")}>
            แตะลบ
          </button>
          <button type="button" className={s.chip} aria-pressed={mode === "brush"} onClick={() => setMode("brush")}>
            ยางลบ
          </button>
          <button type="button" className={s.chip} aria-pressed={mode === "restore"} onClick={() => setMode("restore")}>
            คืน
          </button>
          <span className={s.grow} />
          <button type="button" className={`${s.btn} ${s.sm}`} onClick={undo} disabled={!undoable} aria-label="ย้อนกลับ">
            ↶ ย้อน
          </button>
          <button type="button" className={`${s.btn} ${s.sm}`} onClick={reset} disabled={!undoable}>
            เริ่มใหม่
          </button>
        </div>
        <div className={s.cutoutStage}>
          <canvas ref={canvas} className={s.cutoutCanvas} onPointerDown={tap}
            onPointerMove={(e) => brushing.current && rub(e, false)}
            onPointerUp={() => (brushing.current = false)}
            onPointerCancel={() => (brushing.current = false)}
            aria-label="รูปสติ๊กเกอร์ แตะเพื่อลบหรือคืน" />
          {!ready && <span className={s.muted}>กำลังเปิดรูป…</span>}
        </div>
        {mode === "brush" ? (
          <label className={s.fieldInline}>
            ขนาดยางลบ {brush}
            <input type="range" min={4} max={40} value={brush} onChange={(e) => setBrush(Number(e.target.value))} style={{ flex: 1 }} />
          </label>
        ) : (
          <label className={s.fieldInline}>
            ความไว {tolerance}
            <input type="range" min={6} max={80} value={tolerance} onChange={(e) => setTolerance(Number(e.target.value))} style={{ flex: 1 }} />
          </label>
        )}
        <div className={s.btnRow}>
          <button type="button" className={`${s.btn} ${s.primary}`} onClick={() => void save()} disabled={busy || !ready}>
            {busy ? "กำลังบันทึก…" : "บันทึก"}
          </button>
          <button type="button" className={s.btn} onClick={onClose}>
            ยกเลิก
          </button>
        </div>
      </div>
    </div>
  );
}
