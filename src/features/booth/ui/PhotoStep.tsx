"use client";

import { useEffect, useRef } from "react";
import type { PhotoSource } from "../canvas/draw";
import { Dots } from "./LayoutPicker";
import { CatMascot } from "./CatMascot";
import f from "./flow.module.css";

/** รูปย่อแบบ cover ใน canvas (ใช้ ImageBitmap ตรง ๆ ไม่ต้องสร้าง URL) */
function PhotoThumb({ img }: { img: PhotoSource }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const w = c.clientWidth || 100;
    const h = c.clientHeight || 130;
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const k = Math.max(c.width / img.width, c.height / img.height);
    ctx.drawImage(img, (c.width - img.width * k) / 2, (c.height - img.height * k) / 2, img.width * k, img.height * k);
  }, [img]);
  return <canvas ref={ref} className={f.photoCanvas} aria-hidden="true" />;
}

/**
 * หน้าเลือกรูป (A2): เลือกจากอัลบั้มได้หลายรูป ตัวเลขคือลำดับที่จะเติมลงช่อง
 * แตะรูปเพื่อเอาออก · "ข้ามไปก่อน" แล้วไปใส่ทีหลังบนบอร์ดได้
 */
export function PhotoStep({
  capacity,
  picked,
  photos,
  loading,
  onAdd,
  onRemove,
  onBack,
  onSkip,
  onNext,
}: {
  capacity: number;
  picked: string[];
  photos: Map<string, PhotoSource>;
  loading: boolean;
  onAdd: () => void;
  onRemove: (id: string) => void;
  onBack: () => void;
  onSkip: () => void;
  onNext: () => void;
}) {
  return (
    <div className={f.screen}>
      <header className={f.head}>
        <button type="button" className={f.round} onClick={onBack} aria-label="กลับไปเลือกแบบ">
          ‹
        </button>
        <div className={f.grow}>
          <h1 className={f.h1}>เลือกรูป</h1>
          <p className={f.sub}>ขั้น 2 · แบบนี้ใส่ได้ {capacity} รูป</p>
        </div>
        <Dots step={1} />
      </header>

      <div className={f.scroll}>
        <div className={f.pickRow}>
          <span className={f.h2}>เลือกแล้ว {picked.length} รูป</span>
          <button type="button" className={f.btnSm} onClick={onAdd} disabled={loading}>
            {loading ? "กำลังเปิดรูป…" : "+ เลือกจากอัลบั้ม"}
          </button>
        </div>
        {picked.length === 0 ? (
          <button type="button" className={f.emptyPick} onClick={onAdd} disabled={loading}>
            <CatMascot mood="hi" size={64} animate={false} />
            <span className={f.plus}>+</span>
            แตะเพื่อเลือกรูปจากเครื่อง (เลือกทีละหลายรูปได้)
          </button>
        ) : (
          <ul className={f.photoGrid}>
            {picked.map((id, i) => {
              const img = photos.get(id);
              return (
                <li key={id}>
                  <button type="button" className={f.photoCell} data-over={i >= capacity || undefined} onClick={() => onRemove(id)} aria-label={`รูปที่ ${i + 1} แตะเพื่อเอาออก`}>
                    {img && <PhotoThumb img={img} />}
                    <span className={f.order}>{i + 1}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <p className={f.tip}>ตัวเลขคือลำดับที่จะเติมลงช่องรูป · แตะรูปเพื่อเอาออก · เปลี่ยนรูปในช่องทีหลังได้บนบอร์ด</p>
        {picked.length > capacity && <p className={f.tip}>เลือกเกิน {picked.length - capacity} รูป รูปที่เกินจะไม่ถูกใส่</p>}
      </div>

      <div className={f.foot}>
        <button type="button" className={f.btn} onClick={onSkip}>
          ข้ามไปก่อน
        </button>
        <button type="button" className={`${f.btn} ${f.primary}`} onClick={onNext} disabled={!picked.length}>
          ใส่รูปลงบอร์ด
        </button>
      </div>
    </div>
  );
}
