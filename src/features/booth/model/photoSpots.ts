import { frameCells, hitSlot, isFrame, toLocal } from "./board";
import type { Board, Item, Point } from "./types";

/** ช่องรูปบนบอร์ด: ช่องของแบบ Photobooth หรือช่องในกรอบรูป (Scrapbook) */
export type Spot = { slotId: string } | { frameId: string; cell: number };

export const spotKey = (s: Spot) => ("slotId" in s ? s.slotId : `${s.frameId}#${s.cell}`);

/** ช่องรูปที่จุดนี้ · item = ชิ้นบนสุดที่แตะโดน (ถ้ามี) */
export function spotAt(board: Board, p: Point, item: Item | null): Spot | null {
  if (item) {
    if (!isFrame(item)) return null;
    const l = toLocal(item, p);
    const cell = frameCells(item).findIndex((c) => l.x >= c.x && l.x <= c.x + c.w && l.y >= c.y && l.y <= c.y + c.h);
    return cell >= 0 ? { frameId: item.id, cell } : null;
  }
  const sl = hitSlot(board, p);
  return sl ? { slotId: sl.id } : null;
}

export function spotPhoto(board: Board, s: Spot): string | null {
  if ("slotId" in s) return board.slots.find((x) => x.id === s.slotId)?.photoId ?? null;
  const it = board.items.find((x) => x.id === s.frameId);
  return it && isFrame(it) ? (it.photos[s.cell] ?? null) : null;
}

function setSpot(board: Board, s: Spot, photoId: string | null): Board {
  if ("slotId" in s) return { ...board, slots: board.slots.map((x) => (x.id === s.slotId ? { ...x, photoId, fit: { panX: 0, panY: 0, zoom: 1 } } : x)) };
  return {
    ...board,
    items: board.items.map((it) => {
      if (it.id !== s.frameId || !isFrame(it) || s.cell >= it.photos.length) return it;
      const photos = it.photos.map((p, i) => (i === s.cell ? photoId : p));
      const fits = it.photos.map((_, i) => (i === s.cell ? null : (it.fits?.[i] ?? null)));
      return { ...it, photos, fits };
    }),
  };
}

/** สลับรูปสองช่อง (ตำแหน่ง/ซูมในช่องรีเซ็ต เพราะช่องอาจคนละสัดส่วน) */
export function swapSpots(board: Board, a: Spot, b: Spot): Board {
  if (spotKey(a) === spotKey(b)) return board;
  const pa = spotPhoto(board, a);
  const pb = spotPhoto(board, b);
  return setSpot(setSpot(board, a, pb), b, pa);
}
