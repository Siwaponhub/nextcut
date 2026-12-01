"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from "react";
import type { PhotoMap, PhotoSource } from "../canvas/draw";
import { fitGesture, photoPlacement, startFitGesture, wheelFit, type FitGesture } from "../model/photoFit";
import type { PhotoFit, PhotoSlot, Point } from "../model/types";
import { Icon } from "./icons";
import s from "./panel.module.css";

const VIEW = { w: 300, h: 170 };

/**
 * ร่างจำลองของรูปในช่อง: เห็นทั้งรูปแบบจาง และกรอบช่อง (ส่วนที่จะติดบนบอร์ด) สว่าง
 * ช่วยให้รู้ว่าเลื่อน/ซูมไปตรงไหนของรูป
 */
function CropPreview({ slot, img }: { slot: PhotoSlot; img: PhotoSource }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    c.width = VIEW.w * dpr;
    c.height = VIEW.h * dpr;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, VIEW.w, VIEW.h);
    // ช่องแสดงกลางพื้นที่ ขนาดพอดี 70% ของความสูง
    const k = Math.min((VIEW.h * 0.7) / slot.h, (VIEW.w * 0.55) / slot.w);
    const sw = slot.w * k;
    const sh = slot.h * k;
    const sx = (VIEW.w - sw) / 2;
    const sy = (VIEW.h - sh) / 2;
    const p = photoPlacement({ w: sw, h: sh }, { w: img.width, h: img.height }, slot.fit);
    const drawImg = () => {
      ctx.save();
      ctx.translate(sx + sw / 2, sy + sh / 2);
      if (p.angle) ctx.rotate(p.angle);
      ctx.drawImage(img, p.ox - p.w / 2, p.oy - p.h / 2, p.w, p.h);
      ctx.restore();
    };
    ctx.globalAlpha = 0.35;
    drawImg();
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.beginPath();
    ctx.rect(sx, sy, sw, sh);
    ctx.clip();
    drawImg();
    ctx.restore();
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = "#FF5C8A";
    ctx.strokeRect(sx, sy, sw, sh);
  }, [slot, img]);
  return <canvas ref={ref} className={s.cropProxy} aria-hidden="true" />;
}

/**
 * แผงปรับรูปในช่อง: แพดเดียวกับชิ้นอื่น
 * นิ้วเดียว = เลื่อนรูปในช่อง · สองนิ้วบีบ = ซูม · ล้อเมาส์ = ซูม
 */
export function SlotPanel({
  slot,
  name,
  photos,
  onFit,
  onGestureEnd,
  onPick,
  onRemove,
  onDone,
  onSwap,
  top,
}: {
  /** สลับรูปกับช่องอื่น (แตะช่องปลายทางบนบอร์ด) */
  onSwap?: () => void;
  /** แถวเหนือแพด (เช่นปุ่มเลือก กรอบ/รูป n ของกรอบรูป) */
  top?: React.ReactNode;
  slot: PhotoSlot;
  name: string;
  photos: PhotoMap;
  onFit: (f: PhotoFit) => void;
  onGestureEnd?: () => void;
  onPick: () => void;
  onRemove: () => void;
  onDone: () => void;
}) {
  const img = slot.photoId ? photos.get(slot.photoId) : undefined;
  const [pucks, setPucks] = useState<Point[]>([]);
  const ptrs = useRef(new Map<number, Point>());
  const g = useRef<FitGesture | null>(null);
  const latest = useRef(slot.fit);
  const rect = useRef<DOMRect | null>(null);
  const unitsPerPx = useRef(1);
  useEffect(() => {
    latest.current = slot.fit;
  }, [slot.fit]);

  const pts = () => Array.from(ptrs.current.values()).slice(0, 2);
  const showPucks = () => {
    const r = rect.current;
    if (r) setPucks(Array.from(ptrs.current.values()).map((p) => ({ x: ((p.x - r.left) / r.width) * 100, y: ((p.y - r.top) / r.height) * 100 })));
  };
  const restart = () => {
    g.current = startFitGesture(latest.current, pts());
    showPucks();
  };
  const imgSize = img ? { w: img.width, h: img.height } : { w: 1, h: 1 };

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!img) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    rect.current = e.currentTarget.getBoundingClientRect();
    // 1 พิกเซลบนร่างจำลอง = 1/k หน่วยของช่อง → ลากนิ้วแล้วรูปเลื่อนตามนิ้วพอดี
    const k = Math.min((VIEW.h * 0.7) / slot.h, (VIEW.w * 0.55) / slot.w);
    unitsPerPx.current = (1 / k) * (e.currentTarget.offsetWidth / (rect.current.width || 1));
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    restart();
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!ptrs.current.has(e.pointerId) || !g.current) return;
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const f = fitGesture(g.current, pts(), slot, imgSize, unitsPerPx.current);
    latest.current = f;
    onFit(f);
    showPucks();
  };
  const onUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!ptrs.current.delete(e.pointerId)) return;
    if (ptrs.current.size) restart();
    else {
      g.current = null;
      setPucks([]);
      onGestureEnd?.();
    }
  };
  const wheelEnd = useRef<number | undefined>(undefined);
  const onWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    if (!img) return;
    const f = wheelFit(latest.current, e.deltaY, slot, imgSize, e.shiftKey);
    latest.current = f;
    onFit(f);
    window.clearTimeout(wheelEnd.current);
    wheelEnd.current = window.setTimeout(() => onGestureEnd?.(), 350);
  };

  return (
    <section className={s.panel} aria-label={`ปรับรูป${name}`}>
      <div className={s.head}>
        <span className={s.title}>รูป{name}</span>
        {img && (
          <span className={s.readoutInline}>
            ซูม {Math.round(slot.fit.zoom * 100)}% · {Math.round(slot.fit.rot ?? 0)}°
          </span>
        )}
      </div>

      {top}

      {img ? (
        <div
          className={s.pad}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onWheel={onWheel}
          role="application"
          aria-label="แพดปรับรูป: นิ้วเดียวลากเพื่อเลื่อนรูปในช่อง สองนิ้วบีบเพื่อซูม บิดเพื่อหมุน"
        >
          <div className={s.proxyWrap}>
            <CropPreview slot={slot} img={img} />
          </div>
          <span className={s.hint}>1 นิ้ว = เลื่อนรูป · 2 นิ้ว = ซูม/หมุน</span>
          {pucks.map((p, i) => (
            <span key={i} className={s.puck} style={{ left: `${p.x}%`, top: `${p.y}%` }} />
          ))}
        </div>
      ) : (
        <button type="button" className={s.emptyPick} onClick={onPick}>
          <span className={s.emptyPlus}>+</span>
          เลือกรูปใส่ช่องนี้
        </button>
      )}

      <div className={s.actions}>
        {img && (
          <>
            <button
              type="button"
              onClick={() => {
                onFit({ panX: 0, panY: 0, zoom: 1 });
                onGestureEnd?.();
              }}
              disabled={!slot.fit.rot && slot.fit.zoom === 1 && !slot.fit.panX && !slot.fit.panY}
              aria-label="ตั้งตรง (คืนตำแหน่งรูป)"
              title="ตั้งตรง"
            >
              <Icon name="reset" />
            </button>
            <button type="button" onClick={onPick} aria-label="เปลี่ยนรูป" title="เปลี่ยนรูป">
              <Icon name="image" />
            </button>
            {onSwap && (
              <button type="button" onClick={onSwap} aria-label="สลับช่อง" title="สลับช่อง">
                <Icon name="swap" />
              </button>
            )}
            <button type="button" onClick={onRemove} aria-label="เอารูปออก" title="เอารูปออก">
              <Icon name="imageOff" />
            </button>
          </>
        )}
        <button type="button" className={s.done} onClick={onDone} aria-label="เรียบร้อย" title="เรียบร้อย">
          <Icon name="check" size={26} />
        </button>
      </div>
    </section>
  );
}
