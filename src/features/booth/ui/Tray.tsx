"use client";

import { useMemo, useState } from "react";
import type { PhotoMap } from "../canvas/draw";
import { createBoard, createItem } from "../model/board";
import type { Item } from "../model/types";
import { ItemThumb } from "./ItemThumb";
import { entryIndex, type TrayEntry, type TrayTab } from "./trayCatalog";
import s from "./panel.module.css";

const EMPTY_PHOTOS: PhotoMap = new Map();
const DUMMY = createBoard("collage");

/** ชิ้นตัวอย่างสำหรับรูปย่อในถาด */
function preview(e: TrayEntry): Item {
  return createItem(DUMMY, e.init);
}

/**
 * ถาดของแต่ง (PHOTOBOOTH_PLAN.md ข้อ 12): ใช้ล่าสุด + แท็บหมวด + กริด
 * แตะชิ้น = วางกลางบอร์ดและเปิดแพดให้ปรับต่อ
 */
export function Tray({
  tabs,
  recent,
  revision,
  onPick,
  onClose,
}: {
  tabs: TrayTab[];
  recent: string[];
  /** เปลี่ยนเมื่อภาพของคลังร้านโหลดเสร็จ (วาดรูปย่อใหม่) */
  revision?: number;
  onPick: (e: TrayEntry) => void;
  onClose?: () => void;
}) {
  const [tab, setTab] = useState(tabs[0].id);
  const current = tabs.find((t) => t.id === tab) ?? tabs[0];
  const index = useMemo(() => entryIndex(tabs), [tabs]);
  const previews = useMemo(() => new Map([...index.values()].map((e) => [e.key, preview(e)])), [index]);
  const recentEntries = recent.map((k) => index.get(k)).filter((e): e is TrayEntry => !!e);

  return (
    <section className={s.panel} aria-label="ถาดของแต่ง">
      <div className={s.head}>
        <span className={s.title}>ของแต่ง</span>
        {onClose && (
          <button type="button" className={s.chip} onClick={onClose}>
            ปิด
          </button>
        )}
      </div>

      <div className={s.recentRow}>
        <span className={s.sub}>ใช้ล่าสุด</span>
        {recentEntries.length ? (
          <div className={s.strip}>
            {recentEntries.map((e) => (
              <button key={e.key} type="button" className={s.stripThumb} aria-label={e.name} onClick={() => onPick(e)}>
                <ItemThumb item={previews.get(e.key)!} photos={EMPTY_PHOTOS} size={30} revision={revision} />
              </button>
            ))}
          </div>
        ) : (
          <span className={s.sub}>ชิ้นที่วางแล้วจะมาอยู่ตรงนี้</span>
        )}
      </div>

      <div className={s.tabs} role="tablist" aria-label="หมวดของแต่ง">
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={t.id === tab} className={s.chip} onClick={() => setTab(t.id)}>
            {t.name}
          </button>
        ))}
      </div>

      <div className={s.trayGrid} role="tabpanel">
        {current.entries.map((e) => (
          <button key={e.key} type="button" className={s.tile} onClick={() => onPick(e)}>
            <span className={s.tileBox}>
              <ItemThumb item={previews.get(e.key)!} photos={EMPTY_PHOTOS} size={46} revision={revision} />
            </span>
            <span className={s.tileName}>{e.name}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
