"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { PhotoMap } from "../canvas/draw";
import { createBoard, createItem } from "../model/board";
import type { Item } from "../model/types";
import { ItemThumb } from "./ItemThumb";
import { entryIndex, type TrayEntry, type TrayTab, tabCover } from "./trayCatalog";
import { Icon } from "./icons";
import { LibraryLoading } from "./LibraryLoading";
import type { LibraryLoad } from "@/features/library/useLibrary";
import s from "./panel.module.css";

const EMPTY_PHOTOS: PhotoMap = new Map();
const DUMMY = createBoard("collage");

/** ชิ้นตัวอย่างสำหรับรูปย่อในถาด */
function preview(e: TrayEntry): Item {
  return createItem(DUMMY, e.init);
}

/** สติ๊กเกอร์/กระดาษลายดูจากรูปก็รู้ ไม่ต้องมีชื่อ (ชื่อยังอยู่ใน aria-label) · กรอบรูป/ข้อความยังมีชื่อ */
const showName = (e: TrayEntry) => e.init.kind !== "sticker" && e.init.kind !== "paper";

/**
 * ถาดของแต่ง (PHOTOBOOTH_PLAN.md ข้อ 12, 23): ใช้ล่าสุด + แท็บหมวด + กริด
 * แตะชิ้น = วางกลางบอร์ดและเปิดแพดให้ปรับต่อ · full = เต็มจอ (มือถือ) เห็นของได้มากขึ้น
 */
export function Tray({
  tabs,
  recent,
  revision,
  onPick,
  onClose,
  full = false,
  linkAll,
  onLinkAll,
  tab: tabProp,
  onTab,
  scrollTop,
  onScrollTop,
  load,
}: {
  /** สถานะโหลดคลังของร้าน */
  load?: LibraryLoad;
  /** แท็บที่เปิดอยู่ (ให้แอปจำไว้ตอนถาดปิด/เปิดใหม่) · null = แท็บแรก */
  tab?: string | null;
  onTab?: (id: string) => void;
  /** ตำแหน่งที่เลื่อนไว้ในแท็บ (อ่านตอนเปิดถาดใหม่) */
  scrollTop?: () => number;
  onScrollTop?: (y: number) => void;
  /** แบบตัดแบ่ง: ของที่ใส่คัดลอกไปทุกใบ (undefined = แบบนี้ไม่ตัดแบ่ง ไม่แสดงสวิตช์) */
  linkAll?: boolean;
  onLinkAll?: () => void;
  tabs: TrayTab[];
  recent: string[];
  /** เปลี่ยนเมื่อภาพของคลังร้านโหลดเสร็จ (วาดรูปย่อใหม่) */
  revision?: number;
  onPick: (e: TrayEntry) => void;
  onClose?: () => void;
  full?: boolean;
}) {
  const [tabLocal, setTabLocal] = useState(tabs[0].id);
  const tab = tabProp ?? tabLocal;
  const setTab = (id: string) => {
    setTabLocal(id);
    onTab?.(id);
  };
  const grid = useRef<HTMLDivElement>(null);
  // เปิดถาดใหม่: กลับไปตำแหน่งเดิม (เฉพาะตอนเปิด)
  const readScroll = useRef(scrollTop);
  useLayoutEffect(() => {
    const y = readScroll.current?.() ?? 0;
    if (grid.current && y) grid.current.scrollTop = y;
    // แท็บที่จำไว้อาจอยู่นอกจอในแถวแท็บ: เลื่อนให้เห็น
    grid.current?.parentElement?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, []);
  const current = tabs.find((t) => t.id === tab) ?? tabs[0];
  const index = useMemo(() => entryIndex(tabs), [tabs]);
  const previews = useMemo(() => new Map([...index.values()].map((e) => [e.key, preview(e)])), [index]);
  // รูปตัวอย่างบนแท็บหมวด
  const coverItems = useMemo(
    () =>
      new Map(
        tabs.flatMap((t) => {
          const e = tabCover(t);
          return e ? [[t.id, preview(e)] as const] : [];
        }),
      ),
    [tabs],
  );
  const recentEntries = recent.map((k) => index.get(k)).filter((e): e is TrayEntry => !!e);

  return (
    <section className={full ? `${s.panel} ${s.trayFull}` : s.panel} aria-label="ถาดของแต่ง" role={full ? "dialog" : undefined} aria-modal={full || undefined}>
      <div className={s.head}>
        <span className={s.title}>ของแต่ง</span>
        {linkAll !== undefined && (
          <button type="button" className={s.chip} aria-pressed={linkAll} onClick={onLinkAll} title="รูปและของที่ใส่ คัดลอกไปทุกใบที่ตัดแบ่ง และขยับตามกัน">
            <svg width="22" height="16" viewBox="0 0 22 16" aria-hidden="true" className={s.miniBoard}>
              <rect x="1" y="1" width="9" height="14" rx="2" className={s.miniOn} style={{ strokeWidth: 1.5 }} />
              <rect x="12" y="1" width="9" height="14" rx="2" className={linkAll ? s.miniOn : s.miniOff} style={{ strokeWidth: 1.5 }} />
            </svg>
            {linkAll ? "ใส่ทุกใบ" : "ใส่ใบเดียว"}
          </button>
        )}
        {onClose && (
          <button type="button" className={`${s.chip} ${s.iconChip}`} onClick={onClose} aria-label="ปิด" title="ปิด">
            <Icon name="close" />
          </button>
        )}
      </div>

      {load && <LibraryLoading load={load} />}
      <div className={s.recentRow}>
        <span className={s.recentIcon} aria-label="ใช้ล่าสุด" title="ใช้ล่าสุด" role="img">
          <Icon name="clock" size={20} />
        </span>
        {recentEntries.length ? (
          <div className={s.strip}>
            {recentEntries.map((e) => (
              <button key={e.key} type="button" className={s.stripThumb} aria-label={e.name} onClick={() => onPick(e)}>
                {e.init.kind === "text" ? <span className={s.tabAa}>Aa</span> : <ItemThumb item={previews.get(e.key)!} photos={EMPTY_PHOTOS} size={30} revision={revision} />}
              </button>
            ))}
          </div>
        ) : (
          <span className={s.sub}>ชิ้นที่วางแล้วจะมาอยู่ตรงนี้</span>
        )}
      </div>

      <div className={s.tabs} role="tablist" aria-label="หมวดของแต่ง">
        {tabs.map((t) => {
          const c = coverItems.get(t.id);
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={t.id === tab}
              className={s.tabCard}
              onClick={() => {
                setTab(t.id);
                if (grid.current) grid.current.scrollTop = 0;
              }}
            >
              <span className={s.tabThumb}>
                {t.id === "text" ? (
                  <span className={s.tabAa}>Aa</span>
                ) : (
                  c && <ItemThumb item={c} photos={EMPTY_PHOTOS} size={full ? 32 : 26} revision={revision} />
                )}
              </span>
              <span className={s.tabName}>{t.name}</span>
            </button>
          );
        })}
      </div>

      <div className={s.trayGrid} role="tabpanel" ref={grid} onScroll={(e) => onScrollTop?.(e.currentTarget.scrollTop)}>
        {current.entries.map((e) => (
          <button key={e.key} type="button" className={s.tile} onClick={() => onPick(e)} aria-label={showName(e) ? undefined : e.name}>
            <span className={s.tileBox}>
              {e.init.kind === "text" ? (
                <span className={s.tileAa}>+Aa</span>
              ) : (
                <ItemThumb item={previews.get(e.key)!} photos={EMPTY_PHOTOS} size={full ? 60 : 46} revision={revision} />
              )}
            </span>
            {showName(e) && <span className={s.tileName}>{e.name}</span>}
          </button>
        ))}
      </div>
    </section>
  );
}
