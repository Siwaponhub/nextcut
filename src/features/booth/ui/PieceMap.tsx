"use client";

import { useState } from "react";
import type { Piece } from "../model/linked";
import s from "./panel.module.css";

/** บอร์ดจิ๋ว: ใบที่ fill = ระบายชมพู */
export function MiniBoard({ pieces, w, h, fill, size = 26 }: { pieces: Piece[]; w: number; h: number; fill: (k: number) => boolean; size?: number }) {
  const k = size / Math.max(w, h);
  return (
    <svg width={Math.round(w * k)} height={Math.round(h * k)} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className={s.miniBoard}>
      {pieces.map((p, i) => (
        <rect key={i} x={p.x + 6} y={p.y + 6} width={p.w - 12} height={p.h - 12} rx={14} className={fill(i) ? s.miniOn : s.miniOff} />
      ))}
    </svg>
  );
}

/** เลือกใบต้นแบบ (ในกล่องถาม แยก -> เชื่อม) · onPick เรียกทุกครั้งที่แตะ */
export function PiecePick({ pieces, w, h, initial, onPick }: { pieces: Piece[]; w: number; h: number; initial: number; onPick: (k: number) => void }) {
  const [cur, setCur] = useState(initial);
  return (
    <div className={s.pieceMap} role="group" aria-label="ใบต้นแบบ">
      {pieces.map((_, k) => (
        <button
          key={k}
          type="button"
          className={s.pieceBtn}
          aria-pressed={cur === k}
          onClick={() => {
            setCur(k);
            onPick(k);
          }}
        >
          <MiniBoard pieces={pieces} w={w} h={h} fill={(i) => i === k} />
          ใบ {k + 1}
        </button>
      ))}
    </div>
  );
}

/**
 * ผังใบ (แบบตัดแบ่ง): ชิ้นนี้อยู่ใบไหน · แตะ "ทุกใบ" = มีทุกใบ ขยับตามกัน · แตะใบ = เหลือใบนั้นใบเดียว (ย้ายไปถ้ายังไม่อยู่)
 * แทนปุ่ม "แยก" เดิม: เห็นบนผังเลยว่าชิ้นอยู่ตรงไหน
 */
export function PieceMap({
  pieces,
  w,
  h,
  on,
  onAll,
  onPiece,
}: {
  pieces: Piece[];
  w: number;
  h: number;
  /** ใบที่มีชิ้นนี้ (หรือสำเนา) อยู่ */
  on: Set<number>;
  onAll: () => void;
  onPiece: (k: number) => void;
}) {
  const all = on.size === pieces.length;
  return (
    <div className={s.pieceMap} role="group" aria-label="อยู่ที่ใบ">
      <span className={s.pieceLabel}>อยู่ที่ใบ</span>
      <button type="button" className={s.pieceBtn} aria-pressed={all} onClick={onAll}>
        <MiniBoard pieces={pieces} w={w} h={h} fill={() => true} />
        ทุกใบ
      </button>
      {pieces.map((_, k) => (
        <button key={k} type="button" className={s.pieceBtn} aria-pressed={!all && on.has(k)} onClick={() => onPiece(k)}>
          <MiniBoard pieces={pieces} w={w} h={h} fill={(i) => i === k} />
          ใบ {k + 1}
        </button>
      ))}
    </div>
  );
}
