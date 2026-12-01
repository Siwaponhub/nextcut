"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from "react";
import { drawItem, type PhotoMap } from "../canvas/draw";
import { readFonts, useFontsReady } from "../canvas/BoardCanvas";
import { gestureTransform, PAD_SPEED, startGesture, wheelTransform, type Gesture } from "../model/pad";
import type { Item, Point, Transform } from "../model/types";
import { Icon } from "./icons";
import s from "./panel.module.css";

const PROXY_BOX = 110;

/** ร่างจำลองของชิ้นที่เลือก: หมุนและย่อขยายตามของจริง (ใหญ่สุด 1.8 เท่า) */
function Proxy({ item, photos }: { item: Item; photos: PhotoMap }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const fonts = useFontsReady(ref, item.kind === "text" && item.font ? [item.font] : []);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const css = PROXY_BOX * 2.2;
    c.width = Math.round(css * dpr);
    c.height = Math.round(css * dpr);
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const fit = PROXY_BOX / Math.max(item.w, item.h);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, css, css);
    drawItem(ctx, { ...item, x: css / 2, y: css / 2, s: fit * Math.min(item.s, 1.8) } as Item, {
      pxPerUnit: dpr,
      photos,
      fonts: readFonts(c),
      guides: false,
    });
  }, [item, photos, fonts]);
  return <canvas ref={ref} className={s.proxy} aria-hidden="true" />;
}

export type ItemAction = "front" | "back" | "duplicate" | "delete" | "done";

/** สีกรอบรูป: ขาว ครีม ชมพู พีช เหลือง มิ้นต์ ฟ้า ม่วง น้ำตาล ดำ */
export const FRAME_COLORS = ["#FFFFFF", "#FFF4E3", "#FFD1DC", "#FFD8BE", "#FFF0A8", "#CDEFD9", "#CFE6FF", "#DCD3FF", "#A0674B", "#2B2626"];

/**
 * แผงปรับชิ้นที่เลือก (PHOTOBOOTH_PLAN.md ข้อ 11)
 * แพด: นิ้วเดียวลาก = เลื่อน · สองนิ้วบีบ/บิด = ขยาย/หมุน · ล้อเมาส์ = ขยาย, Shift+ล้อ = หมุน
 * onGestureEnd เรียกเมื่อยกนิ้วหมด (ใช้ทำ undo เป็นก้อนเดียวต่อท่า ใน S5)
 */
export function ItemPanel({
  item,
  name,
  photos,
  onChange,
  onGestureEnd,
  onAction,
  onAddPhotos,
  onEditText,
  pieceMap,
  frameColor,
  linkedCount = 0,
  strip,
  targets,
}: {
  /** ข้อความ/ป้าย/ลูกปัด: ปุ่ม "แก้ข้อความ" */
  onEditText?: () => void;
  /** แบบตัดแบ่ง: ชิ้นนี้ผูกกับสำเนาในใบอื่นกี่ชิ้น (รวมตัวเอง) */
  linkedCount?: number;
  /** แบบตัดแบ่ง: ผังใบ (อยู่ที่ใบไหน) */
  pieceMap?: React.ReactNode;
  /** กรอบรูป: สีกรอบ */
  frameColor?: { value: string; onPick: (c: string) => void };
  /** กรอบรูป: ปุ่มเลือก กรอบ/รูป n ว่าแพดคุมอะไร */
  targets?: React.ReactNode;
  /** แถบรูปย่อทุกชิ้น (สลับชิ้น) แสดงเหนือแพด */
  strip?: React.ReactNode;
  item: Item;
  name: string;
  photos: PhotoMap;
  onChange: (t: Transform) => void;
  onGestureEnd?: () => void;
  onAction: (a: ItemAction) => void;
  /** กรอบรูป: ปุ่ม "ใส่รูป" */
  onAddPhotos?: () => void;
}) {
  const [fine, setFine] = useState(true);
  /** แถบสีกรอบ: เปิดเมื่อแตะจุดสี แล้วลอยทับแพด (ไม่ดันเลย์เอาต์) */
  const [colorsOpen, setColorsOpen] = useState(false);
  const [pucks, setPucks] = useState<Point[]>([]);
  const ptrs = useRef(new Map<number, Point>());
  const gesture = useRef<Gesture | null>(null);
  const ratio = useRef(1);
  const rect = useRef<DOMRect | null>(null);
  // ค่าล่าสุดของชิ้น (ใช้ตอนเริ่มท่าใหม่ระหว่างที่ React ยังไม่ render)
  const latest = useRef<Transform>(item);
  useEffect(() => {
    latest.current = item;
  }, [item]);

  const pts = () => Array.from(ptrs.current.values()).slice(0, 2);
  const restart = () => {
    gesture.current = startGesture(latest.current, pts());
    showPucks();
  };
  const showPucks = () => {
    const r = rect.current;
    if (!r) return;
    setPucks(Array.from(ptrs.current.values()).map((p) => ({ x: ((p.x - r.left) / r.width) * 100, y: ((p.y - r.top) / r.height) * 100 })));
  };

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    rect.current = e.currentTarget.getBoundingClientRect();
    ratio.current = e.currentTarget.offsetWidth / (rect.current.width || 1);
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    restart();
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!ptrs.current.has(e.pointerId) || !gesture.current) return;
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const t = gestureTransform(gesture.current, pts(), ratio.current * (fine ? PAD_SPEED.fine : PAD_SPEED.fast));
    latest.current = t;
    onChange(t);
    showPucks();
  };
  const onUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!ptrs.current.delete(e.pointerId)) return;
    if (ptrs.current.size) restart();
    else {
      gesture.current = null;
      setPucks([]);
      onGestureEnd?.();
    }
  };
  // หมุนล้อเมาส์ต่อเนื่องนับเป็นหนึ่งครั้ง (จบเมื่อหยุดหมุนสักครู่)
  const wheelEnd = useRef<number | undefined>(undefined);
  const onWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    const t = wheelTransform(latest.current, e.deltaY, e.shiftKey);
    latest.current = t;
    onChange(t);
    window.clearTimeout(wheelEnd.current);
    wheelEnd.current = window.setTimeout(() => onGestureEnd?.(), 350);
  };

  return (
    <section className={s.panel} aria-label={`ปรับ${name}`}>
      <div className={s.head}>
        {/* ไม่แสดงชื่อชิ้น (ชื่ออยู่ที่ aria-label ของแผง) · แสดงแค่จำนวนสำเนาถ้าใส่ทุกใบ */}
        <span className={s.title}>{linkedCount > 1 && <span className={s.linkBadge}>×{linkedCount}</span>}</span>
        {/* ความไวของแพด: เต่า = ละเอียด · กระต่าย = เร็ว */}
        {frameColor && (
          <button
            type="button"
            className={`${s.chip} ${s.iconChip}`}
            aria-expanded={colorsOpen}
            onClick={() => setColorsOpen((v) => !v)}
            aria-label="สีกรอบ"
            title="สีกรอบ"
          >
            <span className={s.colorDot} style={{ background: frameColor.value }} />
          </button>
        )}
        <button type="button" className={`${s.chip} ${s.iconChip}`} aria-pressed={fine} onClick={() => setFine(true)} aria-label="ละเอียด (ขยับช้า)" title="ละเอียด">
          🐢
        </button>
        <button type="button" className={`${s.chip} ${s.iconChip}`} aria-pressed={!fine} onClick={() => setFine(false)} aria-label="เร็ว (ขยับไว)" title="เร็ว">
          🐇
        </button>
      </div>
      {pieceMap}
      {frameColor && colorsOpen && (
        <div className={s.colorPop} role="radiogroup" aria-label="สีกรอบ">
          {FRAME_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={frameColor.value.toLowerCase() === c.toLowerCase()}
              className={s.swatch}
              style={{ background: c }}
              onClick={() => {
                frameColor.onPick(c);
                setColorsOpen(false);
              }}
              aria-label={`สีกรอบ ${c}`}
            />
          ))}
        </div>
      )}

      {strip}
      {targets}

      <div
        className={s.pad}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onWheel={onWheel}
        role="application"
        aria-label="แพดควบคุม: นิ้วเดียวลากเพื่อเลื่อน สองนิ้วบีบหรือบิดเพื่อขยายและหมุน"
      >
        <div className={s.proxyWrap}>
          <Proxy item={item} photos={photos} />
        </div>
        <span className={s.readout}>
          {Math.round(item.s * 100)}% · {Math.round(item.rot)}°
        </span>
        <span className={s.hint}>1 นิ้ว = เลื่อน · 2 นิ้ว = ขยาย/หมุน</span>
        {pucks.map((p, i) => (
          <span key={i} className={s.puck} style={{ left: `${p.x}%`, top: `${p.y}%` }} />
        ))}
      </div>

      <div className={s.actions}>
        {onAddPhotos && (
          <button type="button" className={s.accent} onClick={onAddPhotos} aria-label="ใส่รูป" title="ใส่รูป">
            <Icon name="imagePlus" />
          </button>
        )}
        {onEditText && (
          <button type="button" className={s.accent} onClick={onEditText} aria-label="แก้ข้อความ" title="แก้ข้อความ">
            <Icon name="pencil" />
          </button>
        )}

        <button type="button" onClick={() => onAction("front")} aria-label="ขึ้นหน้า" title="ขึ้นหน้า">
          <Icon name="front" />
        </button>
        <button type="button" onClick={() => onAction("back")} aria-label="ลงหลัง" title="ลงหลัง">
          <Icon name="back" />
        </button>
        <button type="button" onClick={() => onAction("duplicate")} aria-label="ทำซ้ำ" title="ทำซ้ำ">
          <Icon name="copy" />
        </button>
        <button type="button" onClick={() => onAction("delete")} aria-label="ลบ" title="ลบ">
          <Icon name="trash" />
        </button>
        <button type="button" className={s.done} onClick={() => onAction("done")} aria-label="เรียบร้อย" title="เรียบร้อย">
          <Icon name="check" size={26} />
        </button>
      </div>
    </section>
  );
}
