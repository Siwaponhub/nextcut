import { applyTransform, boardSize, bringToFront, duplicateItem, fillPhotos, hitTest, isFrame, sendToBack, uid } from "./board";
import type { Spot } from "./photoSpots";
import type { Board, Item, PhotoSlot, Point } from "./types";

/**
 * แต่งเหมือนกันทุกใบ (แบบตัดแบ่ง · PHOTOBOOTH_PLAN.md ข้อ 30)
 * ของที่ใส่ในใบหนึ่งได้สำเนาผูกกันในทุกใบ ตำแหน่งเดียวกันเทียบกับมุมของใบ · แก้ชิ้นไหนก็เกิดกับทุกสำเนา
 * รูป (ช่องของแบบ + รูปในกรอบที่ผูกกัน) ไม่ซิงก์ใน syncLinked แต่ผ่าน mirrorSpots เฉพาะตอนสวิตช์เปิด · ปิด = แต่ละใบใส่รูปของตัวเอง
 */

export interface Piece {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** ใบที่ได้หลังตัด (เส้นตัดยาวสุดขอบ → ตาราง) · ไม่มีเส้นตัด = ทั้งบอร์ดใบเดียว · เรียงซ้าย→ขวา บน→ล่าง */
export function boardPieces(board: Board): Piece[] {
  const { w, h } = boardSize(board.orientation);
  const xs = [...new Set(board.cuts.filter((c) => c.x1 === c.x2).map((c) => c.x1))].filter((x) => x > 0 && x < w).sort((a, b) => a - b);
  const ys = [...new Set(board.cuts.filter((c) => c.y1 === c.y2).map((c) => c.y1))].filter((y) => y > 0 && y < h).sort((a, b) => a - b);
  const xb = [0, ...xs, w];
  const yb = [0, ...ys, h];
  const out: Piece[] = [];
  for (let j = 0; j < yb.length - 1; j++)
    for (let i = 0; i < xb.length - 1; i++) out.push({ x: xb[i], y: yb[j], w: xb[i + 1] - xb[i], h: yb[j + 1] - yb[j] });
  return out;
}

/** ใบที่จุดนี้อยู่ (นอกบอร์ด = ใบที่ใกล้สุดตามขอบ) */
export function pieceAt(pieces: Piece[], x: number, y: number): number {
  const i = pieces.findIndex((p) => x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h);
  if (i >= 0) return i;
  let best = 0;
  let bd = Infinity;
  pieces.forEach((p, k) => {
    const d = Math.hypot(Math.max(p.x - x, 0, x - p.x - p.w), Math.max(p.y - y, 0, y - p.y - p.h));
    if (d < bd) {
      bd = d;
      best = k;
    }
  });
  return best;
}

/** บอร์ดนี้ใช้ "แต่งเหมือนกันทุกใบ" ได้ไหม (แบบตัดแบ่งที่มีมากกว่า 1 ใบ) */
export const canLink = (board: Board) => board.locked && boardPieces(board).length > 1;
/** สวิตช์ของบอร์ด (ค่าเริ่มต้นเปิด) */
export const linkingOn = (board: Board) => canLink(board) && board.linkNew !== false;

/** ย้ายตำแหน่งจากใบ a ไปใบ b ตามสัดส่วน (ใบขนาดเท่ากัน = เลื่อนตรง ๆ) */
function mapPoint(a: Piece, b: Piece, x: number, y: number) {
  return { x: b.x + ((x - a.x) / a.w) * b.w, y: b.y + ((y - a.y) / a.h) * b.h };
}

/** ใส่ชิ้นใหม่: ถ้าสวิตช์เปิด ได้สำเนาผูกกันครบทุกใบ (ชิ้นที่ใส่อยู่ท้ายสุด = ตัวที่ถูกเลือก) */
export function addLinked(board: Board, item: Item): { board: Board; id: string } {
  const pieces = boardPieces(board);
  if (!linkingOn(board)) {
    const it = pieces.length > 1 ? ({ ...item, home: pieceAt(pieces, item.x, item.y) } as Item) : item;
    return { board: { ...board, items: [...board.items, it] }, id: item.id };
  }
  const home = pieceAt(pieces, item.x, item.y);
  const { others, self } = spread(pieces, item, home);
  return { board: { ...board, items: [...board.items, ...others, self] }, id: item.id };
}

/** สำเนาของชิ้นนี้ในทุกใบ (ตำแหน่งเดียวกันเทียบกับมุมของใบ) · self = ชิ้นเดิมที่ผูกแล้ว */
function spread(pieces: Piece[], item: Item, home: number): { self: Item; others: Item[] } {
  const group = uid("lk_");
  const base = { ...item, home: undefined } as Item;
  const self = { ...base, link: { group, piece: home } } as Item;
  const others = pieces.flatMap((p, k) => {
    if (k === home) return [];
    const pt = mapPoint(pieces[home], p, item.x, item.y);
    return [{ ...base, id: uid("it_"), x: pt.x, y: pt.y, link: { group, piece: k } } as Item];
  });
  return { self, others };
}

/** ใบประจำตัวของชิ้น · null = แบบนี้ไม่ตัดแบ่ง */
export function homeIndex(pieces: Piece[], it: Pick<Item, "x" | "y" | "link" | "home">): number | null {
  if (pieces.length < 2) return null;
  if (it.link && pieces[it.link.piece]) return it.link.piece;
  if (it.home !== undefined && pieces[it.home]) return it.home;
  return pieceAt(pieces, it.x, it.y);
}

/** ใบที่ชิ้นนี้ (และสำเนา) อยู่ */
export function piecesOf(board: Board, id: string): Set<number> {
  const pieces = boardPieces(board);
  return new Set(groupOf(board, id).flatMap((m) => {
    const k = homeIndex(pieces, m);
    return k === null ? [] : [k];
  }));
}

/**
 * ผังใบ: "all" = มีทุกใบ ขยับตามกัน · k = เหลือใบ k ใบเดียว (สำเนาใบอื่นถูกลบ · ไม่มีในใบ k = ย้ายไปตำแหน่งเดียวกัน)
 * คืน id ของชิ้นที่ควรเลือกต่อ
 */
export function setPieces(board: Board, id: string, target: "all" | number): { board: Board; id: string } {
  const pieces = boardPieces(board);
  const it = board.items.find((x) => x.id === id);
  if (!it || pieces.length < 2) return { board, id };
  const members = groupOf(board, id);
  const memberIds = new Set(members.map((m) => m.id));
  const from = homeIndex(pieces, it)!;
  if (target === "all") {
    if (members.length === pieces.length) return { board, id };
    const { self, others } = spread(pieces, it, from);
    const at = board.items.findIndex((x) => x.id === id);
    const kept = board.items.filter((x) => !memberIds.has(x.id) || x.id === id).map((x) => (x.id === id ? self : x));
    const pos = kept.findIndex((x) => x.id === id);
    kept.splice(pos, 0, ...others);
    void at;
    return { board: { ...board, items: kept }, id };
  }
  const k = target;
  if (!pieces[k]) return { board, id };
  const keep = members.find((m) => homeIndex(pieces, m) === k);
  const base = keep ?? it;
  const kFrom = homeIndex(pieces, base)!;
  const pt = kFrom === k ? { x: base.x, y: base.y } : mapPoint(pieces[kFrom], pieces[k], base.x, base.y);
  const next = { ...base, x: pt.x, y: pt.y, link: undefined, home: k } as Item;
  const items = board.items.filter((x) => !memberIds.has(x.id) || x.id === base.id).map((x) => (x.id === base.id ? next : x));
  return { board: { ...board, items }, id: base.id };
}

/** สมาชิกในกลุ่มเดียวกับชิ้นนี้ (รวมตัวเอง) · ไม่ผูก = ตัวเองชิ้นเดียว */
export function groupOf(board: Board, id: string): Item[] {
  const it = board.items.find((x) => x.id === id);
  if (!it) return [];
  if (!it.link) return [it];
  return board.items.filter((x) => x.link?.group === it.link!.group);
}

/**
 * รายการสำหรับแสดง (รายการชิ้น / แถบรูปย่อ): กลุ่มที่ผูกกันเหลือแถวเดียว (ชิ้นบนสุดของกลุ่ม) พร้อมจำนวน
 * คืนตามลำดับชั้นเดิม (ล่าง → บน) · layer = ชั้นของชิ้นตัวแทน
 */
export function displayItems(items: Item[]): { it: Item; layer: number; count: number }[] {
  const lastOf = new Map<string, number>();
  const count = new Map<string, number>();
  items.forEach((it, i) => {
    if (!it.link) return;
    lastOf.set(it.link.group, i);
    count.set(it.link.group, (count.get(it.link.group) ?? 0) + 1);
  });
  return items.flatMap((it, i) => (!it.link ? [{ it, layer: i + 1, count: 1 }] : lastOf.get(it.link.group) === i ? [{ it, layer: i + 1, count: count.get(it.link.group) ?? 1 }] : []));
}

/** ชิ้นนี้อยู่กลุ่มเดียวกับชิ้นที่เลือกไหม */
export function sameGroup(items: Item[], a: string | null, b: string): boolean {
  if (!a) return false;
  if (a === b) return true;
  const ga = items.find((x) => x.id === a)?.link?.group;
  return !!ga && items.find((x) => x.id === b)?.link?.group === ga;
}

/** ค่าที่ไม่คัดลอกข้ามใบ */
const OWN_KEYS = new Set(["id", "x", "y", "link", "home", "photos", "fits"]);

/** หลังแก้ชิ้น id: ทำให้สำเนาทุกใบเหมือนกัน (ตำแหน่งเทียบกับใบของตัวเอง) */
export function syncLinked(board: Board, id: string): Board {
  const src = board.items.find((x) => x.id === id);
  if (!src?.link) return board;
  const pieces = boardPieces(board);
  const from = pieces[src.link.piece];
  if (!from) return board;
  const shared = Object.fromEntries(Object.entries(src).filter(([k]) => !OWN_KEYS.has(k)));
  return {
    ...board,
    items: board.items.map((it) => {
      if (it.id === id || it.link?.group !== src.link!.group) return it;
      const to = pieces[it.link.piece] ?? from;
      const pt = mapPoint(from, to, src.x, src.y);
      return { ...it, ...shared, x: pt.x, y: pt.y } as Item;
    }),
  };
}

/** ลบทั้งกลุ่ม */
export function removeLinked(board: Board, id: string): Board {
  const ids = new Set(groupOf(board, id).map((x) => x.id));
  return { ...board, items: board.items.filter((x) => !ids.has(x.id)) };
}

/** ขึ้นหน้า/ลงหลังทั้งกลุ่ม (ลำดับในกลุ่มคงเดิม) */
export function reorderLinked(board: Board, id: string, dir: "front" | "back"): Board {
  const members = groupOf(board, id);
  const ordered = dir === "front" ? members : [...members].reverse();
  return ordered.reduce((b, m) => (dir === "front" ? bringToFront(b, m.id) : sendToBack(b, m.id)), board);
}

/** ทำซ้ำทั้งกลุ่ม: ได้กลุ่มใหม่ที่ผูกกันเอง · คืน id ของสำเนาที่ตรงกับชิ้นที่เลือก */
export function duplicateLinked(board: Board, id: string): { board: Board; newId: string | null } {
  const src = board.items.find((x) => x.id === id);
  if (!src?.link) return duplicateItem(board, id);
  const group = uid("lk_");
  let b = board;
  let newId: string | null = null;
  for (const m of groupOf(board, id)) {
    const r = duplicateItem(b, m.id);
    b = r.board;
    if (r.newId) {
      b = { ...b, items: b.items.map((x) => (x.id === r.newId ? ({ ...x, link: { group, piece: m.link!.piece } } as Item) : x)) };
      if (m.id === id) newId = r.newId;
    }
  }
  // ให้ชิ้นที่ตรงกับตัวเลือกอยู่บนสุดของกลุ่มใหม่ และตำแหน่งทุกใบตรงกัน
  if (newId) b = syncLinked(bringToFront(b, newId), newId);
  return { board: b, newId };
}

/** ตำแหน่ง/ขนาด/มุมผ่าน applyTransform (จำกัดขอบบอร์ด) แล้วซิงก์กลุ่ม */
export function transformLinked(board: Board, id: string, t: Parameters<typeof applyTransform>[2]): Board {
  // ชิ้นเก่าที่ยังไม่มีใบประจำตัว: ตรึงใบตามตำแหน่งก่อนขยับครั้งแรก
  const it = board.items.find((x) => x.id === id);
  if (it && !it.link && it.home === undefined) {
    const pieces = boardPieces(board);
    if (pieces.length > 1) board = { ...board, items: board.items.map((x) => (x.id === id ? ({ ...x, home: pieceAt(pieces, x.x, x.y) } as Item) : x)) };
  }
  return syncLinked(applyTransform(board, id, t), id);
}

/**
 * ใบที่ชิ้นนี้อยู่ (ตามจุดกึ่งกลาง) สำหรับตัดขอบ · ส่วนที่เลยเส้นตัดไม่แสดง ไม่ข้ามไปอีกใบ
 * null = แบบนี้ไม่ได้ตัดแบ่ง (Scrapbook / แบบใบเดียว) ไม่ต้องตัดขอบ
 */
export function clipPiece(pieces: Piece[], it: Pick<Item, "x" | "y" | "link" | "home">): Piece | null {
  const k = homeIndex(pieces, it);
  return k === null ? null : pieces[k];
}

/** แตะเลือกชิ้น: นับเฉพาะส่วนที่มองเห็น (ส่วนที่ถูกตัดขอบไปแล้วแตะไม่โดน) */
export function hitVisible(board: Board, p: Point): Item | null {
  const pieces = boardPieces(board);
  if (pieces.length < 2) return hitTest(board, p);
  const inside = (q: Piece) => p.x >= q.x && p.x <= q.x + q.w && p.y >= q.y && p.y <= q.y + q.h;
  return hitTest({ ...board, items: board.items.filter((it) => inside(clipPiece(pieces, it)!)) }, p);
}

// ---------- รูปเชื่อมกันทุกใบ (nextcut-requirements.md เรื่องที่ 2) ----------

const slotPiece = (pieces: Piece[], s: PhotoSlot) => pieceAt(pieces, s.x + s.w / 2, s.y + s.h / 2);

/** ช่องของแบบตำแหน่งเดียวกันในทุกใบ (รวมตัวเอง) */
function slotTwins(board: Board, pieces: Piece[], sl: PhotoSlot): PhotoSlot[] {
  const cx = sl.x + sl.w / 2;
  const cy = sl.y + sl.h / 2;
  const from = pieces[pieceAt(pieces, cx, cy)];
  return pieces.flatMap((p) => {
    const pt = mapPoint(from, p, cx, cy);
    const t = board.slots.find((s) => pt.x >= s.x && pt.x <= s.x + s.w && pt.y >= s.y && pt.y <= s.y + s.h);
    return t ? [t] : [];
  });
}

/** รูปทั้งกรอบไปทุกสำเนาในกลุ่ม */
function mirrorFrame(board: Board, frameId: string): Board {
  const src = board.items.find((x) => x.id === frameId);
  if (!src || !isFrame(src) || !src.link) return board;
  const group = src.link.group;
  return {
    ...board,
    items: board.items.map((it) => (it.id !== frameId && it.link?.group === group && isFrame(it) ? { ...it, photos: [...src.photos], fits: src.fits && [...src.fits] } : it)),
  };
}

/** หลังแก้รูปในช่องเหล่านี้: ช่องตำแหน่งเดียวกันทุกใบได้รูป + การเลื่อน/ซูม/หมุนเดียวกัน · สวิตช์ปิด = ไม่ทำอะไร */
export function mirrorSpots(board: Board, spots: Spot[]): Board {
  if (!linkingOn(board)) return board;
  const pieces = boardPieces(board);
  return spots.reduce((b, s) => {
    if (!("slotId" in s)) return mirrorFrame(b, s.frameId);
    const src = b.slots.find((x) => x.id === s.slotId);
    if (!src) return b;
    const ids = new Set(slotTwins(b, pieces, src).map((t) => t.id));
    return { ...b, slots: b.slots.map((x) => (ids.has(x.id) ? { ...x, photoId: src.photoId, fit: src.fit } : x)) };
  }, board);
}

/** เติมรูปตามลำดับช่อง · สวิตช์เปิด = เติมใบแรก (กรอบที่ผูกกันนับชุดเดียว) แล้วคัดลอกไปทุกใบ */
export function fillPhotosLinked(board: Board, photoIds: string[]): { board: Board; placed: number } {
  if (!linkingOn(board)) return fillPhotos(board, photoIds);
  const pieces = boardPieces(board);
  const groups = new Set<string>();
  const lead = (it: Item) => {
    if (!it.link) return true;
    if (groups.has(it.link.group)) return false;
    groups.add(it.link.group);
    return true;
  };
  const r = fillPhotos({ ...board, slots: board.slots.filter((s) => slotPiece(pieces, s) === 0), items: board.items.filter(lead) }, photoIds);
  const slots = new Map(r.board.slots.map((s) => [s.id, s]));
  const items = new Map(r.board.items.map((it) => [it.id, it]));
  const merged = { ...board, slots: board.slots.map((s) => slots.get(s.id) ?? s), items: board.items.map((it) => items.get(it.id) ?? it) };
  const spots: Spot[] = [...r.board.slots.map((s) => ({ slotId: s.id })), ...r.board.items.filter(isFrame).map((it) => ({ frameId: it.id, cell: 0 }))];
  return { board: mirrorSpots(merged, spots), placed: r.placed };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** รูปแต่ละใบไม่เหมือนกัน (ช่องตำแหน่งเดียวกัน หรือกรอบที่ผูกกัน) */
export function photosDiffer(board: Board): boolean {
  if (!canLink(board)) return false;
  const pieces = boardPieces(board);
  const slotDiff = board.slots.some((sl) => slotTwins(board, pieces, sl).some((t) => t.photoId !== sl.photoId || (sl.photoId !== null && !same(t.fit, sl.fit))));
  const frameDiff = board.items.some((it) => isFrame(it) && !!it.link && groupOf(board, it.id).some((m) => isFrame(m) && (!same(m.photos, it.photos) || !same(m.fits, it.fits))));
  return slotDiff || frameDiff;
}

/** แยก -> เชื่อม: ใช้รูปของใบ k เป็นต้นแบบให้ทุกใบ แล้วเปิดสวิตช์ */
export function relinkFrom(board: Board, k: number): Board {
  const on = { ...board, linkNew: true };
  if (!canLink(on)) return on;
  const pieces = boardPieces(on);
  const spots: Spot[] = [
    ...on.slots.filter((s) => slotPiece(pieces, s) === k).map((s) => ({ slotId: s.id })),
    ...on.items.filter((it) => isFrame(it) && it.link?.piece === k).map((it) => ({ frameId: it.id, cell: 0 })),
  ];
  return mirrorSpots(on, spots);
}
