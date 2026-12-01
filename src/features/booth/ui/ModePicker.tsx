"use client";

import { useMemo } from "react";
import { BoardCanvas } from "../canvas/BoardCanvas";
import type { PhotoMap } from "../canvas/draw";
import { createBoard, createScrapbook, type BoothMode } from "../model/board";
import f from "./flow.module.css";

const NO_PHOTOS: PhotoMap = new Map();

const MODES: { id: BoothMode; name: string; note: string }[] = [
  { id: "photobooth", name: "Photobooth", note: "ใส่รูปลงช่องสำเร็จ · แถบรูป ตัดแบ่งเพื่อนได้" },
  { id: "scrapbook", name: "Scrapbook frame", note: "จัดวางรูปและของแต่งอิสระ" },
];

/** หน้าเลือกประเภท (PHOTOBOOTH_PLAN.md ข้อ 27): Photobooth (แบบมีช่องตายตัว) / Scrapbook frame (คอลลาจ) */
export function ModePicker({ enabled, onPick, note, guestName }: { enabled: BoothMode[]; onPick: (m: BoothMode) => void; note?: string; guestName?: string }) {
  const previews = useMemo(() => ({ photobooth: createBoard("strips-2x4", "cream"), scrapbook: createScrapbook("portrait", "instax3") }), []);
  return (
    <div className={f.screen}>
      <header className={f.head}>
        <div>
          {guestName && <p className={f.sub}>สวัสดี {guestName}</p>}
          <h1 className={f.h1}>อยากแต่งแบบไหน</h1>
          <p className={f.sub}>{note ?? "รูป 4×6 นิ้ว · เปลี่ยนใจทีหลังได้"}</p>
        </div>
      </header>
      <div className={f.scroll}>
        <div className={f.modeGrid}>
          {MODES.filter((m) => enabled.includes(m.id)).map((m) => (
            <button key={m.id} type="button" className={f.modeCard} onClick={() => onPick(m.id)}>
              <span className={f.modeThumb}>
                <BoardCanvas board={previews[m.id]} photos={NO_PHOTOS} guides={false} label={m.name} />
              </span>
              <span className={f.modeName}>{m.name}</span>
              <span className={f.layoutNote}>{m.note}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
