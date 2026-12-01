"use client";

import type { FrameItem } from "../model/types";
import s from "./panel.module.css";

/**
 * เลือกว่าแพดคุมอะไรของกรอบรูป (PHOTOBOOTH_PLAN.md ข้อ 23 Q7): ทั้งกรอบ หรือรูปในช่องที่ n
 * ช่องว่างแสดง "+ รูป n" แตะแล้วเปิดเลือกรูปใส่ช่องนั้นเลย
 */
export function FrameTargets({
  frame,
  cell,
  onTarget,
  onPickEmpty,
}: {
  frame: FrameItem;
  /** null = ทั้งกรอบ */
  cell: number | null;
  onTarget: (cell: number | null) => void;
  onPickEmpty: (cell: number) => void;
}) {
  return (
    <div className={s.tabs} role="tablist" aria-label="แพดคุม">
      <button type="button" role="tab" className={s.chip} aria-selected={cell === null} onClick={() => onTarget(null)}>
        กรอบ
      </button>
      {frame.photos.map((p, i) => (
        <button
          key={i}
          type="button"
          role="tab"
          className={s.chip}
          aria-selected={cell === i}
          onClick={() => {
            onTarget(i);
            if (!p) onPickEmpty(i);
          }}
        >
          {p ? `รูป ${i + 1}` : `+ รูป ${i + 1}`}
        </button>
      ))}
    </div>
  );
}
