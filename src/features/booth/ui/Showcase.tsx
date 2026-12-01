"use client";

import { useState, type ReactNode } from "react";
import { BoardCanvas } from "../canvas/BoardCanvas";
import type { PhotoMap } from "../canvas/draw";
import type { Board } from "../model/types";
import f from "./flow.module.css";

/**
 * บอร์ดบนผนัง + โต๊ะ ไม่มีเครื่องมือ/เส้นตัด (พรีวิว และหน้าเสร็จ)
 * สลับ "ใส่กรอบตั้งโต๊ะ" / "ภาพอย่างเดียว"
 */
export function Showcase({
  board,
  photos,
  title,
  sub,
  actions,
  extra,
  mascot,
}: {
  /** มาสคอตข้างหัวข้อ (ธีมแมว) */
  mascot?: ReactNode;
  board: Board;
  photos: PhotoMap;
  title?: string;
  sub?: string;
  actions: ReactNode;
  /** ลิงก์รองใต้ปุ่ม เช่น ดาวน์โหลดเป็นไฟล์ */
  extra?: ReactNode;
}) {
  const [framed, setFramed] = useState(true);
  return (
    <div className={f.wall}>
      <div className={f.table} />
      <div className={f.showStage}>
        <div className={f.frame} data-framed={framed || undefined}>
          <BoardCanvas board={board} photos={photos} guides={false} label="ภาพที่จะได้ 4×6 นิ้ว" />
        </div>
      </div>
      <div className={f.showFoot}>
        {mascot}
        {title && <h1 className={f.h1}>{title}</h1>}
        {sub && <p className={f.sub}>{sub}</p>}
        <div className={f.toggle} role="group" aria-label="แบบพรีวิว">
          <button type="button" aria-pressed={framed} onClick={() => setFramed(true)}>
            ใส่กรอบตั้งโต๊ะ
          </button>
          <button type="button" aria-pressed={!framed} onClick={() => setFramed(false)}>
            ภาพอย่างเดียว
          </button>
        </div>
        <div className={f.showActions}>{actions}</div>
        {extra}
      </div>
    </div>
  );
}
