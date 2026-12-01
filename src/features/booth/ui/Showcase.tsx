"use client";

import { useRef, type ReactNode } from "react";
import { BoardCanvas } from "../canvas/BoardCanvas";
import type { PhotoMap } from "../canvas/draw";
import type { Board } from "../model/types";
import f from "./flow.module.css";

/**
 * ภาพที่จะได้ 4×6 นิ้ว ไม่มีเครื่องมือ/เส้นตัด/กรอบ (PHOTOBOOTH_PLAN.md ข้อ 28) บนพื้นของธีม
 * หน้าเสร็จ: ส่วนล่างกะทัดรัด (แมวเล็ก + หัวข้อ, คำอธิบายบรรทัดเดียว, ปุ่มแถวเดียว) ให้รูปใหญ่ที่สุด
 * พรีวิว (onClose): รูปเกือบเต็มจอ มีปุ่ม "กลับไปแต่ง" ลอยด้านล่าง แตะตรงไหนก็ปิด
 * จอกว้างแนวนอน: รูปซ้าย ส่วนควบคุมเป็นแถบแคบด้านขวา
 */
export function Showcase({
  board,
  photos,
  title,
  sub,
  actions,
  extra,
  mascot,
  middle,
  onClose,
  onSwipe,
}: {
  /** ปัดรูปซ้าย/ขวา: 1 = แบบถัดไป · -1 = แบบก่อนหน้า */
  onSwipe?: (dir: 1 | -1) => void;
  /** ส่วนกลางระหว่างคำอธิบายกับปุ่ม (เช่น รูปของฉัน) */
  middle?: ReactNode;
  board: Board;
  photos: PhotoMap;
  title?: string;
  sub?: string;
  actions?: ReactNode;
  /** ลิงก์รองใต้ปุ่ม เช่น ดาวน์โหลดเป็นไฟล์ */
  extra?: ReactNode;
  /** มาสคอตเล็กข้างหัวข้อ (ธีมแมว) */
  mascot?: ReactNode;
  /** โหมดพรีวิว: แตะที่ไหนก็ปิด */
  onClose?: () => void;
}) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const swipe = onSwipe
    ? {
        onPointerDown: (e: React.PointerEvent) => {
          start.current = { x: e.clientX, y: e.clientY };
        },
        onPointerUp: (e: React.PointerEvent) => {
          const s0 = start.current;
          start.current = null;
          if (!s0) return;
          const dx = e.clientX - s0.x;
          const dy = e.clientY - s0.y;
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) onSwipe(dx < 0 ? 1 : -1);
        },
        onPointerCancel: () => {
          start.current = null;
        },
      }
    : {};
  if (onClose) {
    return (
      <div className={`${f.show} ${f.showPreview}`} role="dialog" aria-modal="true" aria-label="ตัวอย่างภาพที่จะได้ 4×6 นิ้ว" onClick={onClose}>
        <div className={f.showStage}>
          <BoardCanvas board={board} photos={photos} guides={false} label="ภาพที่จะได้ 4×6 นิ้ว" />
        </div>
        <button type="button" className={f.previewClose} onClick={onClose} autoFocus>
          กลับไปแต่ง
        </button>
      </div>
    );
  }
  return (
    <div className={f.show}>
      <div className={f.showStage} {...swipe} style={onSwipe ? { touchAction: "pan-y" } : undefined}>
        <BoardCanvas board={board} photos={photos} guides={false} label="ภาพที่จะได้ 4×6 นิ้ว" />
      </div>
      <div className={f.showFoot}>
        {(mascot || title) && (
          <div className={f.showTitle}>
            {mascot}
            {title && <h1 className={f.h1}>{title}</h1>}
          </div>
        )}
        {sub && <p className={f.showSub}>{sub}</p>}
        {middle && <div className={f.showMiddle}>{middle}</div>}
        {actions && <div className={f.showActions}>{actions}</div>}
        {extra}
      </div>
    </div>
  );
}
