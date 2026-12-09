import { describe, expect, it } from "vitest";
import { createBoard, createItem, patchItem, setSlotFit, setSlotPhoto } from "./board";
import { addLinked, boardPieces, canLink, clipPiece, hitVisible, duplicateLinked, fillPhotosLinked, groupOf, mirrorSpots, pieceAt, photosDiffer, relinkFrom, removeLinked, reorderLinked, syncLinked, setPieces, piecesOf, transformLinked } from "./linked";
import type { Board, FrameItem } from "./types";

const strips = () => createBoard("strips-2x4"); // ตัดแนวตั้งกลาง → 2 ใบ
const cards = () => createBoard("cards-2x2"); // 4 ใบ
const sticker = (b: Board, x: number, y: number) => ({ ...createItem(b, { kind: "sticker", assetId: "star" }), x, y });

describe("ใบที่ได้หลังตัด", () => {
  it("สองแถบ = 2 ใบซ้าย/ขวา · การ์ดจิ๋ว = 4 ใบ · ไม่มีเส้นตัด = 1 ใบ", () => {
    const p = boardPieces(strips());
    expect(p).toHaveLength(2);
    expect(p[0].x).toBe(0);
    expect(p[1].x).toBe(p[0].w);
    expect(boardPieces(cards())).toHaveLength(4);
    expect(boardPieces(createBoard("grid-2x2"))).toHaveLength(1);
    expect(canLink(strips())).toBe(true);
    expect(canLink(createBoard("grid-2x2"))).toBe(false);
  });
  it("หาใบจากจุด", () => {
    const p = boardPieces(strips());
    expect(pieceAt(p, 10, 10)).toBe(0);
    expect(pieceAt(p, p[1].x + 5, 10)).toBe(1);
  });
});

describe("แต่งเหมือนกันทุกใบ", () => {
  it("ใส่ชิ้นในใบซ้าย → ได้สำเนาในใบขวาตำแหน่งเดียวกัน · ผูกกลุ่มเดียวกัน", () => {
    const b0 = strips();
    const { board, id } = addLinked(b0, sticker(b0, 40, 60));
    const g = groupOf(board, id);
    expect(g).toHaveLength(2);
    const w = boardPieces(board)[0].w;
    const other = g.find((x) => x.id !== id)!;
    expect(other.x).toBeCloseTo(40 + w);
    expect(other.y).toBeCloseTo(60);
    expect(board.items[board.items.length - 1].id).toBe(id);
  });
  it("การ์ดจิ๋ว 4 ใบ: ได้ 4 ชิ้น", () => {
    const b0 = cards();
    const { board, id } = addLinked(b0, sticker(b0, 20, 20));
    expect(groupOf(board, id)).toHaveLength(4);
  });
  it("ปิดสวิตช์ = ชิ้นเดี่ยว", () => {
    const b0 = { ...strips(), linkNew: false };
    const { board, id } = addLinked(b0, sticker(b0, 40, 60));
    expect(groupOf(board, id)).toHaveLength(1);
  });
  it("เลื่อน/ขยาย/หมุนชิ้นไหนก็ได้ สำเนาตามทุกใบ", () => {
    const b0 = strips();
    const r = addLinked(b0, sticker(b0, 40, 60));
    const other = groupOf(r.board, r.id).find((x) => x.id !== r.id)!;
    const b = transformLinked(r.board, other.id, { x: other.x + 10, y: 90, s: 1.5, rot: 20 });
    const src = b.items.find((x) => x.id === r.id)!;
    expect(src).toMatchObject({ x: 50, y: 90, s: 1.5, rot: 20 });
  });
  it("แก้ข้อความ/สี ซิงก์ แต่รูปในกรอบไม่คัดลอก", () => {
    const b0 = strips();
    const frame = { ...createItem(b0, { kind: "polaroid" }), x: 40, y: 60 };
    const r = addLinked(b0, frame);
    const other = groupOf(r.board, r.id).find((x) => x.id !== r.id)!;
    let b = patchItem(r.board, r.id, { color: "#ff0000", photos: ["p1"] } as never);
    b = syncLinked(b, r.id);
    const o = b.items.find((x) => x.id === other.id) as FrameItem;
    expect(o.color).toBe("#ff0000");
    expect(o.photos).toEqual([null]);
  });
  it("ลบ / ขึ้นหน้า / ทำซ้ำ ทั้งกลุ่ม", () => {
    const b0 = strips();
    const r = addLinked(b0, sticker(b0, 40, 60));
    const b1 = addLinked(r.board, sticker(r.board, 30, 30)).board;
    expect(removeLinked(b1, r.id).items.filter((x) => x.kind === "sticker")).toHaveLength(2);
    const front = reorderLinked(b1, r.id, "front");
    expect(front.items.slice(-2).every((x) => x.link?.group === r.board.items.find((y) => y.id === r.id)!.link!.group)).toBe(true);
    const d = duplicateLinked(b1, r.id);
    expect(d.newId).not.toBeNull();
    expect(groupOf(d.board, d.newId!)).toHaveLength(2);
    expect(groupOf(d.board, d.newId!)[0].link!.group).not.toBe(groupOf(d.board, r.id)[0].link!.group);
  });
  it("ผังใบ: เลือกใบเดียว = สำเนาใบอื่นหาย · ทุกใบ = สร้างสำเนากลับ · ย้ายใบ = ตำแหน่งเดียวกัน", () => {
    const b0 = strips();
    const r = addLinked(b0, sticker(b0, 40, 60));
    const w = boardPieces(b0)[0].w;
    const one = setPieces(r.board, r.id, 0);
    expect(one.board.items.filter((x) => x.kind === "sticker")).toHaveLength(1);
    expect(piecesOf(one.board, one.id)).toEqual(new Set([0]));
    const moved = setPieces(one.board, one.id, 1);
    const m = moved.board.items.find((x) => x.id === moved.id)!;
    expect(m.x).toBeCloseTo(40 + w);
    expect(m.home).toBe(1);
    const all = setPieces(moved.board, moved.id, "all");
    expect(piecesOf(all.board, all.id)).toEqual(new Set([0, 1]));
  });
  it("ใส่ใบเดียว: ลากเลยเส้นตัดก็ยังอยู่ใบเดิม", () => {
    const b0 = { ...strips(), linkNew: false };
    const w = boardPieces(b0)[0].w;
    const r = addLinked(b0, sticker(b0, w - 10, 60));
    const b = transformLinked(r.board, r.id, { x: w + 30, y: 60, s: 1, rot: 0 });
    expect(piecesOf(b, r.id)).toEqual(new Set([0]));
  });
});

describe("ตัดขอบตามใบ", () => {
  it("ชิ้นอยู่ในใบของจุดกึ่งกลาง · แบบไม่ตัดแบ่ง = ไม่ตัดขอบ", () => {
    const b = strips();
    const p = boardPieces(b);
    expect(clipPiece(p, { x: p[0].w - 5, y: 50 })).toEqual(p[0]);
    expect(clipPiece(p, { x: p[0].w + 5, y: 50 })).toEqual(p[1]);
    expect(clipPiece(boardPieces(createBoard("grid-2x2")), { x: 10, y: 10 })).toBeNull();
  });
  it("แตะส่วนที่เลยเส้นตัด (มองไม่เห็น) ไม่โดนชิ้นนั้น", () => {
    const b0 = { ...strips(), linkNew: false };
    const w = boardPieces(b0)[0].w;
    const big = { ...sticker(b0, w - 10, 100), w: 80, h: 80 };
    const b = { ...b0, items: [big] };
    expect(hitVisible(b, { x: w - 20, y: 100 })?.id).toBe(big.id);
    expect(hitVisible(b, { x: w + 20, y: 100 })).toBeNull();
  });
});

describe("รูปเชื่อมกันทุกใบ", () => {
  const photosOf = (b: Board) => b.slots.map((s) => s.photoId);

  it("เติมรูป 4 รูปในสองแถบ 4 ช่อง → ทั้งสองแถบได้รูปเดียวกันตามลำดับช่อง", () => {
    const r = fillPhotosLinked(strips(), ["a", "b", "c", "d"]);
    expect(r.placed).toBe(4);
    expect(photosOf(r.board)).toEqual(["a", "b", "c", "d", "a", "b", "c", "d"]);
    expect(photosDiffer(r.board)).toBe(false);
  });

  it("แยกอยู่: เติมรูปแบบเดิม ทีละช่องทั้งบอร์ด", () => {
    const r = fillPhotosLinked({ ...strips(), linkNew: false }, ["a", "b", "c", "d"]);
    expect(photosOf(r.board)).toEqual(["a", "b", "c", "d", null, null, null, null]);
  });

  it("ใส่/ซูม/ลบรูปในช่องใบขวา → ช่องตำแหน่งเดียวกันใบซ้ายตาม", () => {
    let b = strips();
    const right = b.slots[5].id;
    b = mirrorSpots(setSlotPhoto(b, right, "x"), [{ slotId: right }]);
    expect(b.slots[1].photoId).toBe("x");
    const fit = { panX: 0.1, panY: 0, zoom: 2, rot: 15 };
    b = mirrorSpots(setSlotFit(b, right, fit), [{ slotId: right }]);
    expect(b.slots[1].fit).toEqual(fit);
    b = mirrorSpots(setSlotPhoto(b, right, null), [{ slotId: right }]);
    expect(b.slots[1].photoId).toBeNull();
  });

  it("แยกอยู่: แก้ทีละใบ ไม่ตามกัน", () => {
    const b0 = { ...strips(), linkNew: false };
    const b = mirrorSpots(setSlotPhoto(b0, b0.slots[0].id, "x"), [{ slotId: b0.slots[0].id }]);
    expect(b.slots[4].photoId).toBeNull();
    expect(photosDiffer(b)).toBe(true);
  });

  it("แยก -> เชื่อม: ใช้ใบที่เลือกเป็นต้นแบบ", () => {
    let b: Board = { ...cards(), linkNew: false };
    b = setSlotPhoto(setSlotPhoto(b, b.slots[0].id, "a"), b.slots[2].id, "c");
    const r = relinkFrom(b, 2);
    expect(r.linkNew).toBe(true);
    expect(photosOf(r)).toEqual(["c", "c", "c", "c"]);
  });

  it("กรอบรูปที่ผูกกัน: รูปในกรอบตามทุกใบ", () => {
    const b0 = strips();
    const frame = createItem(b0, { kind: "polaroid" }) as FrameItem;
    const { board, id } = addLinked(b0, { ...frame, x: 40, y: 60 });
    const b = mirrorSpots(
      { ...board, items: board.items.map((it) => (it.id === id ? ({ ...it, photos: ["p"] } as FrameItem) : it)) },
      [{ frameId: id, cell: 0 }],
    );
    expect(groupOf(b, id).map((m) => (m as FrameItem).photos[0])).toEqual(["p", "p"]);
  });
});
