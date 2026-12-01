"use client";

import { useMemo, useState } from "react";
import { BoardCanvas } from "../canvas/BoardCanvas";
import type { PhotoMap } from "../canvas/draw";
import { createBoard, photoCapacity } from "../model/board";
import { LAYOUTS } from "../model/layouts";
import f from "./flow.module.css";

const NO_PHOTOS: PhotoMap = new Map();

const PHOTOBOOTH = LAYOUTS.filter((l) => !l.free);

/**
 * หน้าเลือกแบบของ Photobooth (ข้อ 27): สลับ "ตัดแบ่งได้" / "ใบเดียว" ด้านบน · คอลลาจอยู่ใน Scrapbook frame แทน
 */
export function LayoutPicker({
  value,
  disabled = [],
  onChange,
  onNext,
  onBack,
}: {
  value: string;
  disabled?: string[];
  onChange: (id: string) => void;
  onNext: () => void;
  /** กลับหน้าเลือกประเภท (ไม่มี = ร้านเปิดไว้ประเภทเดียว) */
  onBack?: () => void;
}) {
  const boards = useMemo(() => new Map(PHOTOBOOTH.map((l) => [l.id, createBoard(l.id, "white")])), []);
  // แบบที่ร้านปิดไว้ไม่แสดง (ถ้าปิดหมดทุกแบบ แสดงทั้งหมด กันหน้าว่าง)
  const open = PHOTOBOOTH.filter((l) => !disabled.includes(l.id));
  const shown = open.length ? open : PHOTOBOOTH;
  const groups = [
    { id: "cut" as const, tab: "ตัดแบ่งได้", title: "ตัดแบ่งได้ · แบ่งเพื่อนได้", items: shown.filter((l) => l.group === "cut") },
    { id: "single" as const, tab: "ใบเดียว", title: "ใบเดียว · ใส่กรอบได้", items: shown.filter((l) => l.group === "single") },
  ].filter((g) => g.items.length);
  const valueGroup = PHOTOBOOTH.find((l) => l.id === value)?.group;
  const [tab, setTab] = useState<"cut" | "single">(valueGroup === "single" ? "single" : "cut");
  const current = groups.find((g) => g.id === tab) ?? groups[0];
  const board = boards.get(value);
  const cap = board ? photoCapacity(board) : 0;

  return (
    <div className={f.screen}>
      <header className={f.head}>
        {onBack && (
          <button type="button" className={f.round} onClick={onBack} aria-label="กลับไปเลือกประเภท">
            ‹
          </button>
        )}
        <div className={f.grow}>
          <h1 className={f.h1}>Photobooth</h1>
          <p className={f.sub}>ขั้น 1 เลือกแบบ · รูป 4×6 นิ้ว</p>
        </div>
        <Dots step={0} />
      </header>

      {groups.length > 1 && (
        <div className={f.toggle} role="group" aria-label="ประเภทแบบ">
          {groups.map((g) => (
            <button key={g.id} type="button" aria-pressed={current.id === g.id} onClick={() => setTab(g.id)}>
              {g.tab}
            </button>
          ))}
        </div>
      )}

      <div className={f.scroll}>
        {[current].map((g) => (
          <section key={g.title} className={f.group}>
            <h2 className={f.h2}>{g.title}</h2>
            <div className={f.layoutGrid}>
              {g.items.map((l) => (
                <button key={l.id} type="button" className={f.layoutCard} aria-pressed={l.id === value} onClick={() => onChange(l.id)}>
                  <span className={f.layoutThumb}>
                    <BoardCanvas board={boards.get(l.id)!} photos={NO_PHOTOS} label={l.name} />
                  </span>
                  <span className={f.layoutName}>{l.name}</span>
                  <span className={f.layoutNote}>{l.note}</span>
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>

      <div className={f.foot}>
        <button type="button" className={`${f.btn} ${f.primary}`} onClick={onNext} disabled={!board}>
          ต่อไป: เลือกรูป {cap ? `${cap} รูป` : ""}
        </button>
      </div>
    </div>
  );
}

/** จุดบอกขั้น (เลือกแบบ → เลือกรูป → แต่ง → เสร็จ) */
export function Dots({ step }: { step: number }) {
  return (
    <span className={f.dots} aria-label={`ขั้นที่ ${step + 1} จาก 4`}>
      {[0, 1, 2, 3].map((i) => (
        <span key={i} className={f.dot} data-on={i === step || undefined} />
      ))}
    </span>
  );
}
