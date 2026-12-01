"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { boardSize } from "../model/board";
import type { Board, Point } from "../model/types";
import { boardFontIds, fontDef } from "../model/fonts";
import { drawBoard, fontCss, type DrawOptions, type PhotoMap } from "./draw";
import { POP_MS, popScale, prefersReducedMotion } from "./motion";

/** ชื่อฟอนต์จริงที่ next/font สร้าง (อ่านจากตัวแปร CSS) เพื่อใช้กับ canvas */
export function readFonts(el: HTMLElement): DrawOptions["fonts"] {
  const cs = getComputedStyle(el);
  return {
    head: cs.getPropertyValue("--font-booth-head").trim() || "sans-serif",
    body: cs.getPropertyValue("--font-booth-body").trim() || "sans-serif",
    byId: (id) => {
      const d = fontDef(id);
      return d ? cs.getPropertyValue(d.cssVar).trim() || undefined : undefined;
    },
  };
}

/** โหลดฟอนต์ตาม id ให้พร้อมวาดบน canvas (ฟอนต์ที่ไม่โหลดล่วงหน้า) */
export function loadFontIds(fonts: DrawOptions["fonts"], ids: string[], sample = "กขAa♡"): Promise<unknown> {
  return Promise.all(ids.map((id) => document.fonts.load(fontCss({ fonts }, id, 40), sample))).catch(() => undefined);
}

/**
 * โหลดฟอนต์ไทยก่อนวาดข้อความบน canvas (ไม่อย่างนั้นได้ฟอนต์สำรอง) · คืนตัวนับที่เพิ่มเมื่อโหลดเสร็จ
 * ids = ฟอนต์ที่ลูกค้าเลือกใช้ (โหลดเพิ่มเมื่อรายการเปลี่ยน)
 */
export function useFontsReady(ref: React.RefObject<HTMLElement | null>, ids: string[] = []): number {
  const [n, setN] = useState(0);
  const key = ids.join("|");
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const f = readFonts(el);
    Promise.all([document.fonts.load(`600 20px ${f.body}`, "ก"), document.fonts.load(`500 20px ${f.head}`, "ก"), loadFontIds(f, key ? key.split("|") : [])])
      .catch(() => undefined)
      .then(() => setN((x) => x + 1));
  }, [ref, key]);
  return n;
}

const TAP_MOVE_PX = 8;

/**
 * วาดบอร์ดลง <canvas> ให้พอดีพื้นที่ (ResizeObserver) และคมตาม devicePixelRatio
 * แตะบนบอร์ด (ไม่ลาก) → onTap(จุดในหน่วยบอร์ด) · บอร์ดไม่รับการลาก การปรับชิ้นทำผ่านแพด
 */
export function BoardCanvas({
  board,
  photos,
  guides = true,
  label,
  selectedId = null,
  selectedName = "",
  selectedWarn = false,
  revision = 0,
  onTap,
}: {
  board: Board;
  photos: PhotoMap;
  guides?: boolean;
  label?: string;
  /** ชิ้นที่เลือก (วาดเส้นประ + ป้ายชื่อ) */
  selectedId?: string | null;
  selectedName?: string;
  /** ทับเส้นตัด: วาดเป็นสีแดง */
  selectedWarn?: boolean;
  /** เปลี่ยนเมื่อภาพของคลังร้านโหลดเสร็จ (วาดใหม่) */
  revision?: number;
  onTap?: (p: Point) => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const down = useRef<{ x: number; y: number; id: number } | null>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  // id ชิ้นที่เคยเห็น (null = ยังไม่วาดครั้งแรก) และเวลาเริ่มเด้งของชิ้นใหม่
  const seen = useRef<Set<string> | null>(null);
  const pops = useRef(new Map<string, number>());
  const fontsReady = useFontsReady(boxRef, boardFontIds(board));

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const size = boardSize(board.orientation);
  const unitPx = box.w && box.h ? Math.min(box.w / size.w, box.h / size.h) : 0;
  const cssW = Math.floor(size.w * unitPx);
  const cssH = Math.floor(size.h * unitPx);

  useEffect(() => {
    const canvas = canvasRef.current;
    const el = boxRef.current;
    if (!canvas || !el || !unitPx) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const pxPerUnit = unitPx * dpr;
    canvas.width = Math.round(size.w * pxPerUnit);
    canvas.height = Math.round(size.h * pxPerUnit);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(pxPerUnit, 0, 0, pxPerUnit, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    const opts: DrawOptions = {
      pxPerUnit,
      photos,
      fonts: readFonts(el),
      guides,
      selection: selectedId
        ? { id: selectedId, name: selectedName, warn: selectedWarn, cssPx: 1 / unitPx, color: getComputedStyle(el).getPropertyValue("--b-accent").trim() || undefined }
        : undefined,
    };
    // ชิ้นที่เพิ่งเพิ่ม (ไม่นับตอนเปิดบอร์ดครั้งแรก/ย้อนกลับ) เด้งเข้า: วาดซ้ำทุกเฟรมจนครบ POP_MS
    const now = performance.now();
    if (seen.current === null) seen.current = new Set(board.items.map((it) => it.id));
    else
      for (const it of board.items)
        if (!seen.current.has(it.id)) {
          seen.current.add(it.id);
          if (!prefersReducedMotion()) pops.current.set(it.id, now);
        }
    let raf = 0;
    const frame = () => {
      const t = performance.now();
      let active = false;
      const items = board.items.map((it) => {
        const start = pops.current.get(it.id);
        if (start === undefined) return it;
        const p = (t - start) / POP_MS;
        if (p >= 1) {
          pops.current.delete(it.id);
          return it;
        }
        active = true;
        return { ...it, s: it.s * popScale(p) };
      });
      ctx.setTransform(pxPerUnit, 0, 0, pxPerUnit, 0, 0);
      ctx.clearRect(0, 0, size.w, size.h);
      drawBoard(ctx, active ? { ...board, items } : board, opts);
      if (active) raf = requestAnimationFrame(frame);
    };
    frame();
    return () => cancelAnimationFrame(raf);
  }, [board, photos, guides, selectedId, selectedName, selectedWarn, unitPx, size.w, size.h, fontsReady, revision]);

  const onDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!e.isPrimary) return;
    down.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };
  const onUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const d = down.current;
    down.current = null;
    if (!d || d.id !== e.pointerId || !onTap) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > TAP_MOVE_PX) return;
    const r = e.currentTarget.getBoundingClientRect();
    onTap({ x: ((e.clientX - r.left) / r.width) * size.w, y: ((e.clientY - r.top) / r.height) * size.h });
  };

  return (
    <div ref={boxRef} style={{ width: "100%", height: "100%", display: "grid", placeItems: "center", minHeight: 0 }}>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={label ?? "บอร์ดแต่งรูป 4×6 นิ้ว"}
        onPointerDown={onDown}
        onPointerUp={onUp}
        onPointerCancel={() => (down.current = null)}
        style={{ width: cssW, height: cssH, borderRadius: 4, boxShadow: "0 6px 18px rgba(74,43,55,0.18)", touchAction: "manipulation", display: cssW ? "block" : "none" }}
      />
    </div>
  );
}
