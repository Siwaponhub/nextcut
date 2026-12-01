"use client";

import { useMemo } from "react";
import { BoardCanvas } from "../canvas/BoardCanvas";
import type { PhotoMap } from "../canvas/draw";
import { createScrapbook, photoCapacity, SCRAP_PRESETS, type ScrapPreset } from "../model/board";
import type { Orientation } from "../model/types";
import { Dots } from "./LayoutPicker";
import f from "./flow.module.css";

const NO_PHOTOS: PhotoMap = new Map();

/** ตั้งต้น Scrapbook frame: แนวตั้ง/แนวนอน + ชุดเริ่มต้น 4 ชุด (ข้อ 27 Q7) */
export function ScrapSetup({
  orientation,
  preset,
  onChange,
  onBack,
  onNext,
}: {
  orientation: Orientation;
  preset: ScrapPreset;
  onChange: (v: { orientation: Orientation; preset: ScrapPreset }) => void;
  /** กลับหน้าเลือกประเภท (ไม่มี = ร้านเปิดไว้ประเภทเดียว) */
  onBack?: () => void;
  onNext: () => void;
}) {
  const boards = useMemo(() => new Map(SCRAP_PRESETS.map((p) => [p.id, createScrapbook(orientation, p.id)])), [orientation]);
  const cap = photoCapacity(boards.get(preset)!);
  return (
    <div className={f.screen}>
      <header className={f.head}>
        {onBack && (
          <button type="button" className={f.round} onClick={onBack} aria-label="กลับไปเลือกประเภท">
            ‹
          </button>
        )}
        <div className={f.grow}>
          <h1 className={f.h1}>Scrapbook frame</h1>
          <p className={f.sub}>ขั้น 1 เลือกแนวและชุดเริ่มต้น · ปรับทุกอย่างได้ตอนแต่ง</p>
        </div>
        <Dots step={0} />
      </header>

      <div className={f.toggle} role="group" aria-label="แนวกระดาษ">
        {(
          [
            ["portrait", "แนวตั้ง"],
            ["landscape", "แนวนอน"],
          ] as const
        ).map(([o, name]) => (
          <button key={o} type="button" aria-pressed={orientation === o} onClick={() => onChange({ orientation: o, preset })}>
            {name}
          </button>
        ))}
      </div>

      <div className={f.scroll}>
        <div className={f.layoutGrid}>
          {SCRAP_PRESETS.map((p) => (
            <button key={p.id} type="button" className={f.layoutCard} aria-pressed={p.id === preset} onClick={() => onChange({ orientation, preset: p.id })}>
              <span className={f.layoutThumb}>
                <BoardCanvas board={boards.get(p.id)!} photos={NO_PHOTOS} guides={false} label={p.name} />
              </span>
              <span className={f.layoutName}>{p.name}</span>
              <span className={f.layoutNote}>{p.note}</span>
            </button>
          ))}
        </div>
      </div>

      <div className={f.foot}>
        <button type="button" className={`${f.btn} ${f.primary}`} onClick={onNext}>
          {cap ? `ต่อไป: แต่งบอร์ด · ใส่รูปได้ ${cap} รูป` : "ต่อไป: เริ่มแต่ง"}
        </button>
      </div>
    </div>
  );
}
