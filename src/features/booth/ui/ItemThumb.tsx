"use client";

import { useEffect, useRef } from "react";
import { drawItem, type PhotoMap } from "../canvas/draw";
import { readFonts, useFontsReady } from "../canvas/BoardCanvas";
import type { Item } from "../model/types";

/** รูปย่อของชิ้น (ไม่หมุน ไม่สเกล ให้จำได้ง่าย) */
export function ItemThumb({ item, photos, size, revision = 0 }: { item: Item; photos: PhotoMap; size: number; revision?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const fonts = useFontsReady(ref);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    c.width = Math.round(size * dpr);
    c.height = Math.round(size * dpr);
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    const fit = (size * 0.86) / Math.max(item.w, item.h);
    drawItem(ctx, { ...item, x: size / 2, y: size / 2, s: fit, rot: 0 } as Item, { pxPerUnit: dpr * fit, photos, fonts: readFonts(c), guides: false });
  }, [item, photos, size, fonts, revision]);
  return <canvas ref={ref} style={{ width: size, height: size, display: "block" }} aria-hidden="true" />;
}
