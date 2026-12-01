import { getLayout, paperInches, UNITS_PER_INCH, type LayoutDef } from "./layouts";
import { FRAME_SPECS, isFrameStyle, type FrameStyle } from "./frames";
import type { Board, CutLine, FrameItem, Item, ItemKind, Orientation, PhotoFit, PhotoSlot, Point, Size, Transform } from "./types";

export const DEFAULT_FIT: PhotoFit = { panX: 0, panY: 0, zoom: 1 };

/** สีตัวอักษรของข้อความที่มากับแบบจัดรูป */
export const LAYOUT_TEXT_INK = "#4A2B37";

/**
 * ข้อความที่มากับแบบจัดรูป → ชิ้นข้อความอิสระ (ย้าย/ย่อ/หมุน/แก้ได้ · PHOTOBOOTH_PLAN.md ข้อ 24)
 * วางใต้ชิ้นอื่น ตรงตำแหน่งเดิมของแบบ หน้าตาเหมือนเดิม (สีเข้ม ไม่มีขอบ)
 */
export function textSlotsToItems(texts: Board["texts"]): Item[] {
  return texts.map((t) => ({
    id: uid("it_"),
    kind: "text",
    x: t.x + t.w / 2,
    y: t.y + t.h / 2,
    s: 1,
    rot: 0,
    w: t.w,
    h: t.h,
    text: t.text,
    font: "Mali",
    color: LAYOUT_TEXT_INK,
    outline: false,
    size: t.size,
  }));
}

/** บอร์ดที่บันทึกไว้ก่อนข้อ 24: ย้ายข้อความของแบบมาเป็นชิ้นข้อความ */
export function migrateBoard(board: Board): Board {
  // ป้าย/ลูกปัด (ยกเลิกแล้ว) → ข้อความสไตล์สติ๊กเกอร์ ข้อความเดิม ตำแหน่งเดิม
  const legacy = board.items.some((it) => it.kind === "label" || it.kind === "beads");
  const items = legacy ? board.items.map(legacyTextToText) : board.items;
  if (!board.texts?.length) return board.texts && !legacy ? board : { ...board, texts: [], items };
  return { ...board, texts: [], items: [...textSlotsToItems(board.texts), ...items] };
}

function legacyTextToText(it: Item): Item {
  if (it.kind !== "label" && it.kind !== "beads") return it;
  const { fill: _f, ink, font, ...base } = it.kind === "label" ? it : { ...it, fill: "", ink: "#4A2B37", font: undefined };
  void _f;
  return { ...base, kind: "text", font: font ?? "Mali", color: ink, style: "sticker", size: it.h * (it.kind === "label" ? 0.45 : 0.6) } as Item;
}

/** ชิ้นที่เป็นกรอบรูป (มีช่องใส่รูป) */
export const isFrame = (it: Item): it is FrameItem => it.kind === "polaroid" || it.kind === "strip" || it.kind === "frame";

/** การเลื่อน/ซูมของรูปในช่องที่ i ของกรอบ */
export const frameFit = (it: FrameItem, i: number): PhotoFit => it.fits?.[i] ?? DEFAULT_FIT;

/** ส่งออก PNG ที่สเกลนี้ = 300 dpi (75 หน่วย/นิ้ว × 4) */
export const EXPORT_SCALE = 4;
export const MIN_SCALE = 0.3;
export const MAX_SCALE = 2.5;

let seq = 0;
/** id สั้นที่ไม่ซ้ำในเครื่อง */
export function uid(prefix: string): string {
  seq += 1;
  return `${prefix}${Date.now().toString(36)}${seq.toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
}

export function boardSize(o: Orientation): Size {
  const p = paperInches(o);
  return { w: p.w * UNITS_PER_INCH, h: p.h * UNITS_PER_INCH };
}

const u = (inch: number) => Math.round(inch * UNITS_PER_INCH * 100) / 100;

/** ขนาดฐานของแต่ละชนิดชิ้น (หน่วยออกแบบ) */
export const BASE_SIZE: Record<ItemKind, Size> = {
  sticker: { w: 42, h: 42 },
  polaroid: { w: 84, h: 100 },
  strip: { w: 58, h: 142 },
  frame: { w: 84, h: 100 },
  label: { w: 116, h: 36 },
  text: { w: 128, h: 32 },
  beads: { w: 98, h: 28 },
  paper: { w: 170, h: 120 },
};

/** สร้างบอร์ดเปล่าจากแบบจัดรูป */
export function createBoard(layoutId: string, background = "cream"): Board {
  const l: LayoutDef = getLayout(layoutId);
  const board: Board = {
    layoutId: l.id,
    orientation: l.orientation,
    background,
    slots: l.cells.map(([x, y, w, h], i) => ({
      id: `slot${i + 1}`,
      x: u(x),
      y: u(y),
      w: u(w),
      h: u(h),
      photoId: null,
      fit: { panX: 0, panY: 0, zoom: 1 },
    })),
    texts: [],
    cuts: l.cuts.map(([x1, y1, x2, y2]) => ({ x1: u(x1), y1: u(y1), x2: u(x2), y2: u(y2) })),
    locked: l.group === "cut",
    items: textSlotsToItems(l.texts.map((t, i) => ({ id: `text${i + 1}`, x: u(t.rect[0]), y: u(t.rect[1]), w: u(t.rect[2]), h: u(t.rect[3]), text: t.text, size: u(t.size) }))),
  };
  if (l.free) {
    // คอลลาจเริ่มด้วยกรอบรูปสองชิ้นให้ใส่รูปได้ทันที
    const { w, h } = boardSize(l.orientation);
    board.items = [
      ...board.items,
      { ...newFrame("strip"), x: w * 0.26, y: h * 0.4, rot: -4 },
      { ...newFrame("polaroid"), x: w * 0.68, y: h * 0.3, rot: 5 },
    ];
  }
  return board;
}

function newFrame(kind: FrameItem["kind"], style?: FrameStyle): FrameItem {
  if (kind === "frame") {
    const st = isFrameStyle(style) ? style : "instaxMini";
    const spec = FRAME_SPECS[st];
    const cells = spec.cells(spec.size.w, spec.size.h).length;
    return { id: uid("it_"), kind, style: st, x: 0, y: 0, s: 1, rot: 0, w: spec.size.w, h: spec.size.h, photos: Array(cells).fill(null), color: spec.color };
  }
  const b = BASE_SIZE[kind];
  return { id: uid("it_"), kind, x: 0, y: 0, s: 1, rot: 0, w: b.w, h: b.h, photos: kind === "strip" ? [null, null, null, null] : [null], color: "#ffffff" };
}

/** สร้างชิ้นใหม่วางกลางบอร์ด (เลื่อนเล็กน้อยไม่ให้ทับตรงกับชิ้นที่เพิ่งวาง) */
export function createItem(board: Board, init: Partial<Item> & { kind: ItemKind }): Item {
  const { w, h } = boardSize(board.orientation);
  const n = board.items.length % 5;
  const base = BASE_SIZE[init.kind];
  // แบบที่มีเส้นตัดผ่ากลาง: วางในชิ้นแรกแทนกลางบอร์ด จะได้ไม่ทับเส้นตัดตั้งแต่แรก
  const cx = board.cuts.some((c) => c.x1 === c.x2 && Math.abs(c.x1 - w / 2) < 1) ? w * 0.25 : w / 2;
  const cy = board.cuts.some((c) => c.y1 === c.y2 && Math.abs(c.y1 - h / 2) < 1) ? h * 0.25 : h / 2;
  const pos: Transform = { x: cx + (n - 2) * 8, y: cy + (n - 2) * 8, s: 1, rot: 0 };
  const common = { id: uid("it_"), ...pos, w: base.w, h: base.h };
  const { kind, ...rest } = init;
  switch (kind) {
    case "sticker":
      return { ...common, kind, assetId: "star", ...rest } as Item;
    case "polaroid":
    case "strip":
      return { ...newFrame(kind), ...pos, ...rest } as Item;
    case "frame":
      return { ...newFrame(kind, (rest as { style?: FrameStyle }).style), ...pos, ...rest } as Item;
    case "label":
      return { ...common, kind, text: "congratulation", fill: "#F6B8CC", ink: "#6E2B45", font: "Mitr", ...rest } as Item;
    case "text":
      return { ...common, kind, text: "our day ♡", font: "Mali", color: "#ffffff", style: "outline", size: 23, ...rest } as Item;
    case "beads":
      return { ...common, kind, text: "BFF♡", ...rest } as Item;
    case "paper":
      return { ...common, kind, bgId: "dots-pink", edge: "torn", tornSides: { t: true, r: true, b: true, l: true }, seed: Math.floor(Math.random() * 1e6), ...rest } as Item;
  }
}

export function clampScale(s: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, s));
}

/** มุมให้อยู่ใน -180..180 */
export function wrapDeg(d: number): number {
  return ((((d + 180) % 360) + 360) % 360) - 180;
}

/** ปรับตำแหน่ง/สเกล/มุม: จุดกึ่งกลางต้องอยู่บนบอร์ด สเกลอยู่ในช่วงที่กำหนด */
export function applyTransform(board: Board, id: string, t: Partial<Transform>): Board {
  const { w, h } = boardSize(board.orientation);
  return {
    ...board,
    items: board.items.map((it) =>
      it.id !== id
        ? it
        : {
            ...it,
            x: Math.min(w, Math.max(0, t.x ?? it.x)),
            y: Math.min(h, Math.max(0, t.y ?? it.y)),
            s: clampScale(t.s ?? it.s),
            rot: wrapDeg(t.rot ?? it.rot),
          },
    ),
  };
}

export function addItem(board: Board, item: Item): Board {
  return { ...board, items: [...board.items, item] };
}

export function removeItem(board: Board, id: string): Board {
  return { ...board, items: board.items.filter((it) => it.id !== id) };
}

/** ทำซ้ำ: วางสำเนาเลื่อนลงขวาเล็กน้อยไว้บนสุด */
export function duplicateItem(board: Board, id: string): { board: Board; newId: string | null } {
  const src = board.items.find((it) => it.id === id);
  if (!src) return { board, newId: null };
  const copy = { ...src, id: uid("it_"), x: src.x + 12, y: src.y + 12 } as Item;
  return { board: applyTransform(addItem(board, copy), copy.id, {}), newId: copy.id };
}

export function bringToFront(board: Board, id: string): Board {
  const it = board.items.find((x) => x.id === id);
  return it ? { ...board, items: [...board.items.filter((x) => x.id !== id), it] } : board;
}

export function sendToBack(board: Board, id: string): Board {
  const it = board.items.find((x) => x.id === id);
  return it ? { ...board, items: [it, ...board.items.filter((x) => x.id !== id)] } : board;
}

/** แปลงจุดบนบอร์ดเข้าพิกัดของชิ้น (ลบตำแหน่ง → หมุนย้อน → หารสเกล) */
export function toLocal(it: Transform, p: Point): Point {
  const r = (-it.rot * Math.PI) / 180;
  const dx = p.x - it.x;
  const dy = p.y - it.y;
  return { x: (dx * Math.cos(r) - dy * Math.sin(r)) / it.s, y: (dx * Math.sin(r) + dy * Math.cos(r)) / it.s };
}

export function hitItem(it: Item, p: Point, pad = 0): boolean {
  const l = toLocal(it, p);
  return Math.abs(l.x) <= it.w / 2 + pad && Math.abs(l.y) <= it.h / 2 + pad;
}

/** ชิ้นบนสุดที่โดนจุดแตะ (ให้ชิ้นเล็กมีพื้นที่แตะเผื่อ) */
export function hitTest(board: Board, p: Point): Item | null {
  for (let i = board.items.length - 1; i >= 0; i--) {
    const it = board.items[i];
    const small = Math.min(it.w, it.h) * it.s < 30;
    if (hitItem(it, p, small ? 10 / it.s : 0)) return it;
  }
  return null;
}

/** มุมทั้งสี่ของชิ้นบนบอร์ด */
export function itemCorners(it: Item): Point[] {
  const r = (it.rot * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([sx, sy]) => {
    const lx = (sx * it.w * it.s) / 2;
    const ly = (sy * it.h * it.s) / 2;
    return { x: it.x + lx * c - ly * s, y: it.y + lx * s + ly * c };
  });
}

/** ชิ้นนี้ทับเส้นตัดไหม (มุมอยู่คนละฝั่งของเส้นตรงช่วงที่เส้นพาดผ่าน) */
export function crossesCut(it: Item, cuts: CutLine[]): boolean {
  const corners = itemCorners(it);
  return cuts.some((c) => {
    if (c.x1 === c.x2) {
      const xs = corners.map((p) => p.x);
      const ys = corners.map((p) => p.y);
      return Math.min(...xs) < c.x1 && Math.max(...xs) > c.x1 && Math.max(...ys) > Math.min(c.y1, c.y2) && Math.min(...ys) < Math.max(c.y1, c.y2);
    }
    const ys = corners.map((p) => p.y);
    const xs = corners.map((p) => p.x);
    return Math.min(...ys) < c.y1 && Math.max(...ys) > c.y1 && Math.max(...xs) > Math.min(c.x1, c.x2) && Math.min(...xs) < Math.max(c.x1, c.x2);
  });
}

const KIND_NAME: Record<ItemKind, string> = {
  sticker: "สติ๊กเกอร์",
  polaroid: "โพลารอยด์",
  strip: "แถบรูป",
  frame: "กรอบรูป",
  label: "ป้าย",
  text: "ข้อความ",
  beads: "ลูกปัด",
  paper: "กระดาษลาย",
};

/**
 * ชื่อที่แสดงของแต่ละชิ้น (ป้ายเหนือชิ้นที่เลือก / รายการชิ้นบนบอร์ด)
 * ชื่อซ้ำกันใส่เลขต่อท้ายตามลำดับชั้น เช่น "หัวใจ 2"
 */
export function itemNames(board: Board, stickerName: (assetId: string) => string = (id) => id): Map<string, string> {
  const base = board.items.map((it) =>
    it.kind === "sticker" ? stickerName(it.assetId) : it.kind === "frame" && isFrameStyle(it.style) ? FRAME_SPECS[it.style].name : KIND_NAME[it.kind],
  );
  // สำเนาที่ผูกกัน (แบบตัดแบ่ง) นับเป็นชิ้นเดียว ใช้ชื่อเดียวกัน
  const key = (it: Item, i: number) => it.link?.group ?? `#${i}`;
  const firstOf = new Map<string, number>();
  board.items.forEach((it, i) => {
    if (!firstOf.has(key(it, i))) firstOf.set(key(it, i), i);
  });
  const reps = board.items.map((it, i) => firstOf.get(key(it, i)) === i);
  const total = new Map<string, number>();
  base.forEach((n, i) => reps[i] && total.set(n, (total.get(n) ?? 0) + 1));
  const seen = new Map<string, number>();
  const named = new Map<string, string>();
  const out = new Map<string, string>();
  board.items.forEach((it, i) => {
    const g = key(it, i);
    if (!reps[i]) {
      out.set(it.id, named.get(g) ?? base[i]);
      return;
    }
    const n = base[i];
    const k = (seen.get(n) ?? 0) + 1;
    seen.set(n, k);
    const name = (total.get(n) ?? 0) > 1 ? `${n} ${k}` : n;
    named.set(g, name);
    out.set(it.id, name);
  });
  return out;
}

/** ช่องรูปในกรอบรูปที่ลากได้ เป็นพิกัดของชิ้น (กึ่งกลาง 0,0 ก่อนสเกล) เรียงตามลำดับ photos */
export function frameCells(it: { kind: FrameItem["kind"]; style?: FrameStyle; w: number; h: number }): { x: number; y: number; w: number; h: number }[] {
  if (it.kind === "frame") {
    const spec = FRAME_SPECS[isFrameStyle(it.style) ? it.style : "instaxMini"];
    return spec.cells(it.w, it.h).map((c) => ({ x: c.x - it.w / 2, y: c.y - it.h / 2, w: c.w, h: c.h }));
  }
  if (it.kind === "polaroid") {
    const m = it.w * 0.07;
    const side = it.w - 2 * m;
    return [{ x: -it.w / 2 + m, y: -it.h / 2 + m, w: side, h: side }];
  }
  const m = it.w * 0.09;
  const gap = m * 0.8;
  const footer = it.h * 0.11;
  const ch = (it.h - m - footer - 3 * gap) / 4;
  return Array.from({ length: 4 }, (_, i) => ({ x: -it.w / 2 + m, y: -it.h / 2 + m + i * (ch + gap), w: it.w - 2 * m, h: ch }));
}

/** id รูปทั้งหมดที่บอร์ดใช้ (ช่องของแบบ + กรอบรูปที่ลากได้) ไม่ซ้ำ ตามลำดับที่เจอ */
export function referencedPhotoIds(board: Board): string[] {
  const ids = [
    ...board.slots.map((s) => s.photoId),
    ...board.items.flatMap((it) => (isFrame(it) ? it.photos : [])),
  ].filter((x): x is string => !!x);
  return [...new Set(ids)];
}

/** ช่องรูปของแบบที่โดนจุดแตะ (ใช้เมื่อไม่โดนชิ้นอิสระ) */
export function hitSlot(board: Board, p: Point): PhotoSlot | null {
  return board.slots.find((s) => p.x >= s.x && p.x <= s.x + s.w && p.y >= s.y && p.y <= s.y + s.h) ?? null;
}

/** ใส่/เปลี่ยน/เอารูปออกจากช่อง (เปลี่ยนรูปแล้วรีเซ็ตการเลื่อน/ซูม) */
export function setSlotPhoto(board: Board, slotId: string, photoId: string | null): Board {
  return { ...board, slots: board.slots.map((s) => (s.id === slotId ? { ...s, photoId, fit: { panX: 0, panY: 0, zoom: 1 } } : s)) };
}

export function setSlotFit(board: Board, slotId: string, fit: PhotoSlot["fit"]): Board {
  return { ...board, slots: board.slots.map((s) => (s.id === slotId ? { ...s, fit } : s)) };
}

/** แก้ค่าของชิ้น (ข้อความ ฟอนต์ สี ขนาดกล่อง) */
export function patchItem(board: Board, id: string, patch: Partial<Item>): Board {
  return { ...board, items: board.items.map((it) => (it.id === id ? ({ ...it, ...patch } as Item) : it)) };
}

/** ใส่รูปลงกรอบรูปที่ลากได้: เติมช่องว่างก่อน ถ้าเต็มแล้วแทนที่ตั้งแต่ช่องแรก · ช่องที่ได้รูปใหม่รีเซ็ตการเลื่อน/ซูม */
export function fillFrame(board: Board, itemId: string, photoIds: string[]): Board {
  return {
    ...board,
    items: board.items.map((it) => {
      if (it.id !== itemId || !isFrame(it)) return it;
      const queue = [...photoIds];
      const hasEmpty = it.photos.some((p) => p === null);
      const fits = it.photos.map((_, i) => it.fits?.[i] ?? null);
      const photos = it.photos.map((p, i) => {
        if (!((hasEmpty ? p === null : true) && queue.length)) return p;
        fits[i] = null;
        return queue.shift()!;
      });
      return { ...it, photos, fits };
    }),
  };
}

function patchFrame(board: Board, itemId: string, fn: (it: FrameItem) => FrameItem): Board {
  return { ...board, items: board.items.map((it) => (it.id === itemId && isFrame(it) ? fn(it) : it)) };
}

/** ใส่/เปลี่ยน/เอารูปออกจากช่องที่ i ของกรอบ (รีเซ็ตการเลื่อน/ซูมของช่องนั้น) */
export function setFramePhoto(board: Board, itemId: string, cell: number, photoId: string | null): Board {
  return patchFrame(board, itemId, (it) => {
    if (cell < 0 || cell >= it.photos.length) return it;
    const photos = it.photos.map((p, i) => (i === cell ? photoId : p));
    const fits = it.photos.map((_, i) => (i === cell ? null : it.fits?.[i] ?? null));
    return { ...it, photos, fits };
  });
}

/** เลื่อน/ซูมรูปในช่องที่ i ของกรอบ */
export function setFrameFit(board: Board, itemId: string, cell: number, fit: PhotoFit): Board {
  return patchFrame(board, itemId, (it) => {
    if (cell < 0 || cell >= it.photos.length) return it;
    return { ...it, fits: it.photos.map((_, i) => (i === cell ? fit : it.fits?.[i] ?? null)) };
  });
}

/** จำนวนช่องรูปทั้งหมด (ช่องของแบบ + ช่องในกรอบรูปที่ลากได้) */
export function photoCapacity(board: Board): number {
  return board.slots.length + board.items.reduce((n, it) => n + (isFrame(it) ? it.photos.length : 0), 0);
}

/**
 * เติมรูปลงช่องว่างตามลำดับ (ช่องของแบบก่อน แล้วกรอบรูปตามลำดับชั้น) · คืนบอร์ดใหม่และจำนวนรูปที่ใส่ได้
 */
export function fillPhotos(board: Board, photoIds: string[]): { board: Board; placed: number } {
  const queue = [...photoIds];
  const slots = board.slots.map((sl) => (sl.photoId === null && queue.length ? { ...sl, photoId: queue.shift()!, fit: { panX: 0, panY: 0, zoom: 1 } } : sl));
  const items = board.items.map((it) => {
    if (!isFrame(it)) return it;
    const fits = it.photos.map((_, i) => it.fits?.[i] ?? null);
    const photos = it.photos.map((p, i) => {
      if (p !== null || !queue.length) return p;
      fits[i] = null;
      return queue.shift()!;
    });
    return { ...it, photos, fits };
  });
  return { board: { ...board, slots, items }, placed: photoIds.length - queue.length };
}

/**
 * สลับแนวบอร์ด (เฉพาะแบบอิสระ) เทียบตำแหน่งชิ้นตามสัดส่วนใหม่
 * แบบที่มีช่องตายตัวกำหนดแนวไว้แล้ว เปลี่ยนแนว = เลือกแบบอื่น
 */
export function toggleOrientation(board: Board): Board {
  if (board.slots.length || board.texts.length) return board;
  const from = boardSize(board.orientation);
  const orientation: Orientation = board.orientation === "portrait" ? "landscape" : "portrait";
  const to = boardSize(orientation);
  return {
    ...board,
    orientation,
    items: board.items.map((it) => ({ ...it, x: (it.x / from.w) * to.w, y: (it.y / from.h) * to.h })),
  };
}

// ---------- Scrapbook frame (คอลลาจ · PHOTOBOOTH_PLAN.md ข้อ 27) ----------

export type BoothMode = "photobooth" | "scrapbook";
export type ScrapPreset = "empty" | "two" | "instax3" | "polaroid4";

export const SCRAP_PRESETS: { id: ScrapPreset; name: string; note: string }[] = [
  { id: "two", name: "กรอบ 2 ชิ้น", note: "แถบ 4 ช่อง + โพลารอยด์" },
  { id: "instax3", name: "Instax 3 ใบ", note: "วางเอียงซ้อนกันนิด ๆ" },
  { id: "polaroid4", name: "โพลารอยด์ 4 ใบ", note: "กระจายทั่วบอร์ด" },
  { id: "empty", name: "ว่างเปล่า", note: "แต่งเองทั้งหมด" },
];

/** ตำแหน่งชุดเริ่มต้น (สัดส่วนของบอร์ด x, y, มุม) แยกแนวตั้ง/แนวนอน */
const SCRAP_SPOTS: Record<Exclude<ScrapPreset, "empty" | "two">, Record<Orientation, [number, number, number][]>> = {
  instax3: {
    portrait: [
      [0.3, 0.27, -8],
      [0.7, 0.46, 6],
      [0.36, 0.73, -3],
    ],
    landscape: [
      [0.2, 0.46, -8],
      [0.5, 0.52, 4],
      [0.8, 0.44, -5],
    ],
  },
  polaroid4: {
    portrait: [
      [0.29, 0.24, -6],
      [0.71, 0.27, 5],
      [0.3, 0.71, 4],
      [0.7, 0.74, -5],
    ],
    landscape: [
      [0.2, 0.32, -6],
      [0.45, 0.68, 4],
      [0.62, 0.3, 5],
      [0.84, 0.68, -4],
    ],
  },
};

/** บอร์ดคอลลาจตามแนวและชุดเริ่มต้นที่เลือก (พื้นตารางฟ้า) */
export function createScrapbook(orientation: Orientation, preset: ScrapPreset): Board {
  let b = createBoard("collage", "gingham-blue");
  if (orientation !== b.orientation) b = toggleOrientation(b);
  if (preset === "two") return b;
  if (preset === "empty") return { ...b, items: [] };
  const { w, h } = boardSize(orientation);
  const spots = SCRAP_SPOTS[preset][orientation];
  const scale = preset === "instax3" ? (orientation === "portrait" ? 1.35 : 1.3) : orientation === "portrait" ? 1.15 : 1.05;
  const items: Item[] = spots.map(([fx, fy, rot]) => ({
    ...(preset === "instax3" ? newFrame("frame", "instaxMini") : newFrame("polaroid")),
    x: w * fx,
    y: h * fy,
    rot,
    s: scale,
  }));
  return { ...b, items };
}
