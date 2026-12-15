"use client";

import { useEffect, useRef } from "react";
import type { LibraryAsset } from "@/features/library/types";
import { BACKGROUNDS } from "../canvas/builtin";
import { Icon } from "./icons";
import { LibraryLoading } from "./LibraryLoading";
import type { LibraryLoad } from "@/features/library/useLibrary";
import s from "./panel.module.css";

/** ตัวอย่างลายในปุ่มเลือก */
function Swatch({ id }: { id: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const bg = BACKGROUNDS.find((b) => b.id === id)!;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const size = 56;
    c.width = size * dpr;
    c.height = size * dpr;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const tile = document.createElement("canvas");
    const tpx = Math.max(1, Math.round(bg.tile * dpr * 0.9));
    tile.width = tpx;
    tile.height = tpx;
    const tctx = tile.getContext("2d");
    if (!tctx) return;
    tctx.scale(tpx / bg.tile, tpx / bg.tile);
    bg.draw(tctx, bg.tile);
    const p = ctx.createPattern(tile, "repeat");
    if (p) ctx.fillStyle = p;
    ctx.fillRect(0, 0, c.width, c.height);
  }, [id]);
  return <canvas ref={ref} style={{ width: 56, height: 56, display: "block", borderRadius: 12 }} aria-hidden="true" />;
}

const STEP = 1.25;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** เลือกพื้นหลังทั้งบอร์ด: ของร้าน (ที่เปิด "ใช้เป็นพื้นหลังบอร์ด") ก่อน แล้วชุดตั้งต้น · ปรับเต็มบอร์ด/ปูลาย และขนาดได้ */
export function BackgroundPicker({
  value,
  shop = [],
  fit,
  scale,
  onPick,
  onFit,
  onScale,
  onScaleEnd,
  onClose,
  load,
}: {
  value: string;
  /** สถานะโหลดคลังของร้าน */
  load?: LibraryLoad;
  shop?: LibraryAsset[];
  /** แบบของรูปของร้านที่เลือกอยู่ · ไม่มี = ลายตั้งต้น (ปูลายอย่างเดียว) */
  fit?: "tile" | "cover";
  scale: number;
  onPick: (id: string) => void;
  onFit: (fit: "tile" | "cover") => void;
  /** ระหว่างลาก (ยังไม่นับเป็นหนึ่งครั้งในประวัติ) */
  onScale: (scale: number) => void;
  onScaleEnd: () => void;
  onClose: () => void;
}) {
  // เต็มบอร์ดซูมได้แค่เข้า (ย่อแล้วจะเห็นขอบว่าง) · ปูลายย่อ/ขยายได้
  const min = fit === "cover" ? 1 : 0.3;
  const max = 3;
  const bump = (k: number) => {
    onScale(round2(Math.min(max, Math.max(min, scale * k))));
    onScaleEnd();
  };
  return (
    <section className={s.panel} aria-label="พื้นหลัง">
      <div className={s.head}>
        <span className={s.title}>พื้นหลัง</span>
        <button type="button" className={`${s.chip} ${s.iconChip}`} onClick={onClose} aria-label="ปิด" title="ปิด">
          <Icon name="close" />
        </button>
      </div>
      {fit && (
        <div className={s.curveRow} role="group" aria-label="แบบพื้นหลัง">
          <button type="button" className={s.chip} aria-pressed={fit === "cover"} onClick={() => onFit("cover")}>
            เต็มบอร์ด
          </button>
          <button type="button" className={s.chip} aria-pressed={fit === "tile"} onClick={() => onFit("tile")}>
            ปูลาย
          </button>
        </div>
      )}
      <div className={s.curveRow}>
        <span className={s.rowLabel}>ขนาด</span>
        <button type="button" className={`${s.chip} ${s.iconChip}`} onClick={() => bump(1 / STEP)} disabled={scale <= min} aria-label="ย่อพื้นหลัง">
          −
        </button>
        <input
          type="range"
          min={min}
          max={max}
          step={0.05}
          value={Math.min(max, Math.max(min, scale))}
          onChange={(e) => onScale(Number(e.target.value))}
          onPointerUp={onScaleEnd}
          onKeyUp={onScaleEnd}
          onBlur={onScaleEnd}
          aria-label="ขนาดพื้นหลัง"
        />
        <button type="button" className={`${s.chip} ${s.iconChip}`} onClick={() => bump(STEP)} disabled={scale >= max} aria-label="ขยายพื้นหลัง">
          +
        </button>
      </div>
      {load && <LibraryLoading load={load} />}
      <div className={s.trayGrid}>
        {shop.map((a) => (
          // ไม่แสดงชื่อ (ชื่อไฟล์ยาวและไม่สื่ออะไร) · ดูจากรูปเอา · ชื่อยังอยู่ใน aria-label
          <button key={a.id} type="button" className={s.tile} aria-pressed={`lib:${a.id}` === value} onClick={() => onPick(`lib:${a.id}`)} aria-label={a.name}>
            <span className={s.tileBox} data-on={`lib:${a.id}` === value || undefined}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={a.src} alt="" style={{ width: 56, height: 56, objectFit: "cover", borderRadius: 12, display: "block" }} />
            </span>
          </button>
        ))}
        {BACKGROUNDS.map((b) => (
          <button key={b.id} type="button" className={s.tile} aria-pressed={b.id === value} onClick={() => onPick(b.id)} aria-label={b.name}>
            <span className={s.tileBox} data-on={b.id === value || undefined}>
              <Swatch id={b.id} />
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
