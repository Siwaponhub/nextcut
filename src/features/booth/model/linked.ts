import { applyTransform, boardSize, bringToFront, duplicateItem, hitTest, sendToBack, uid } from "./board";
import type { Board, Item, Point } from "./types";

/**
 * แต่งเหมือนกันทุกใบ (แบบตัดแบ่ง · PHOTOBOOTH_PLAN.md ข้อ 30)
 * ของที่ใส่ในใบหนึ่งได้สำเนาผูกกันในทุกใบ ตำแหน่งเดียวกันเทียบกับมุมของใบ · แก้ชิ้นไหนก็เกิดกับทุกสำเนา
 * รูปในกรอบ (photos / fits) ไม่คัดลอก แต่ละใบใส่รูปของตัวเอง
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
  if (!linkingOn(board)) return { board: { ...board, items: [...board.items, item] }, id: item.id };
  const pieces = boardPieces(board);
  const home = pieceAt(pieces, item.x, item.y);
  const group = uid("lk_");
  const copies = pieces.map((p, k) => {
    if (k === home) return { ...item, link: { group, piece: k } } as Item;
    const pt = mapPoint(pieces[home], p, item.x, item.y);
    return { ...item, id: uid("it_"), x: pt.x, y: pt.y, link: { group, piece: k } } as Item;
  });
  const others = copies.filter((_, k) => k !== home);
  return { board: { ...board, items: [...board.items, ...others, copies[home]] }, id: item.id };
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
const OWN_KEYS = new Set(["id", "x", "y", "link", "photos", "fits"]);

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

/** แยกชิ้นนี้ออกจากกลุ่ม (ถ้าเหลือชิ้นเดียวในกลุ่ม ชิ้นนั้นก็ไม่ผูกแล้ว) */
export function unlinkItem(board: Board, id: string): Board {
  const it = board.items.find((x) => x.id === id);
  if (!it?.link) return board;
  const group = it.link.group;
  let items = board.items.map((x) => (x.id === id ? ({ ...x, link: undefined } as Item) : x));
  const rest = items.filter((x) => x.link?.group === group);
  if (rest.length === 1) items = items.map((x) => (x.id === rest[0].id ? ({ ...x, link: undefined } as Item) : x));
  return { ...board, items };
}

/** ตำแหน่ง/ขนาด/มุมผ่าน applyTransform (จำกัดขอบบอร์ด) แล้วซิงก์กลุ่ม */
export function transformLinked(board: Board, id: string, t: Parameters<typeof applyTransform>[2]): Board {
  return syncLinked(applyTransform(board, id, t), id);
}

/**
 * ใบที่ชิ้นนี้อยู่ (ตามจุดกึ่งกลาง) สำหรับตัดขอบ · ส่วนที่เลยเส้นตัดไม่แสดง ไม่ข้ามไปอีกใบ
 * null = แบบนี้ไม่ได้ตัดแบ่ง (Scrapbook / แบบใบเดียว) ไม่ต้องตัดขอบ
 */
export function clipPiece(pieces: Piece[], it: Pick<Item, "x" | "y">): Piece | null {
  return pieces.length < 2 ? null : pieces[pieceAt(pieces, it.x, it.y)];
}

/** แตะเลือกชิ้น: นับเฉพาะส่วนที่มองเห็น (ส่วนที่ถูกตัดขอบไปแล้วแตะไม่โดน) */
export function hitVisible(board: Board, p: Point): Item | null {
  const pieces = boardPieces(board);
  if (pieces.length < 2) return hitTest(board, p);
  const inside = (q: Piece) => p.x >= q.x && p.x <= q.x + q.w && p.y >= q.y && p.y <= q.y + q.h;
  return hitTest({ ...board, items: board.items.filter((it) => inside(clipPiece(pieces, it)!)) }, p);
}
