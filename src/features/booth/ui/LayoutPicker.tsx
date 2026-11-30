"use client";

import { useMemo } from "react";
import { BoardCanvas } from "../canvas/BoardCanvas";
import type { PhotoMap } from "../canvas/draw";
import { createBoard, photoCapacity } from "../model/board";
import { LAYOUTS } from "../model/layouts";
import f from "./flow.module.css";

const NO_PHOTOS: PhotoMap = new Map();

/** หน้าเลือกแบบจัดรูป (A1) · แบ่ง "ตัดแบ่งได้" กับ "ใบเดียว" */
export function LayoutPicker({ value, disabled = [], onChange, onNext }: { value: string; disabled?: string[]; onChange: (id: string) => void; onNext: () => void }) {
  const boards = useMemo(() => new Map(LAYOUTS.map((l) => [l.id, createBoard(l.id, "white")])), []);
  // แบบที่ร้านปิดไว้ไม่แสดง (ถ้าปิดหมดทุกแบบ แสดงทั้งหมด กันหน้าว่าง)
  const open = LAYOUTS.filter((l) => !disabled.includes(l.id));
  const shown = open.length ? open : LAYOUTS;
  const groups = [
    { title: "ตัดแบ่งได้ · แบ่งเพื่อนได้", items: shown.filter((l) => l.group === "cut") },
    { title: "ใบเดียว · ใส่กรอบได้", items: shown.filter((l) => l.group === "single") },
  ].filter((g) => g.items.length);
  const cap = photoCapacity(boards.get(value)!);

  return (
    <div className={f.screen}>
      <header className={f.head}>
        <div>
          <h1 className={f.h1}>เริ่มแต่งกันเลย</h1>
          <p className={f.sub}>ขั้น 1 เลือกแบบ · รูป 4×6 นิ้ว</p>
        </div>
        <Dots step={0} />
      </header>

      <div className={f.scroll}>
        {groups.map((g) => (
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
        <button type="button" className={`${f.btn} ${f.primary}`} onClick={onNext}>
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
