import { describe, expect, it } from "vitest";
import { LAYOUTS, paperInches, UNITS_PER_INCH, type RectIn } from "./layouts";
import type { Board, FrameItem } from "./types";
import {
  applyTransform,
  boardSize,
  bringToFront,
  createBoard,
  createItem,
  crossesCut,
  duplicateItem,
  DEFAULT_FIT,
  SCRAP_PRESETS,
  createScrapbook,
  LAYOUT_TEXT_INK,
  migrateBoard,
  fillFrame,
  frameFit,
  setFrameFit,
  setFramePhoto,
  fillPhotos,
  frameCells,
  hitSlot,
  hitTest,
  setSlotPhoto,
  itemNames,
  MAX_SCALE,
  photoCapacity,
  referencedPhotoIds,
  sendToBack,
  toggleOrientation,
} from "./board";

const overlap = (a: RectIn, b: RectIn) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];

describe("แบบจัดรูป 16 แบบ", () => {
  it("มี 16 แบบ id ไม่ซ้ำ", () => {
    expect(LAYOUTS).toHaveLength(16);
    expect(new Set(LAYOUTS.map((l) => l.id)).size).toBe(16);
  });

  it.each(LAYOUTS.map((l) => [l.id, l] as const))("%s: ช่องรูปและข้อความอยู่ในกระดาษ ไม่ทับกัน", (_, l) => {
    const p = paperInches(l.orientation);
    const rects = [...l.cells, ...l.texts.map((t) => t.rect)];
    for (const [x, y, w, h] of rects) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(x + w).toBeLessThanOrEqual(p.w + 1e-9);
      expect(y + h).toBeLessThanOrEqual(p.h + 1e-9);
    }
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) expect(overlap(rects[i], rects[j])).toBe(false);
  });

  it.each(LAYOUTS.filter((l) => l.group === "cut").map((l) => [l.id, l] as const))("%s: เส้นตัดไม่ผ่ากลางช่องรูปหรือข้อความ และอยู่ที่นิ้วเต็ม", (_, l) => {
    expect(l.cuts.length).toBeGreaterThan(0);
    for (const [x1, y1, x2, y2] of l.cuts) {
      expect(Number.isInteger(x1) && Number.isInteger(y1) && Number.isInteger(x2) && Number.isInteger(y2)).toBe(true);
      for (const [x, y, w, h] of [...l.cells, ...l.texts.map((t) => t.rect)]) {
        if (x1 === x2) expect(x < x1 && x + w > x1).toBe(false);
        else expect(y < y1 && y + h > y1).toBe(false);
      }
    }
  });
});

describe("createBoard", () => {
  it("แปลงนิ้วเป็นหน่วยออกแบบ (75/นิ้ว) และล็อกแบบที่ตัดแบ่ง", () => {
    const b = createBoard("strips-2x4");
    expect(boardSize(b.orientation)).toEqual({ w: 300, h: 450 });
    expect(b.slots).toHaveLength(8);
    expect(b.slots[0]).toMatchObject({ x: 0.12 * UNITS_PER_INCH, y: 0.12 * UNITS_PER_INCH, photoId: null });
    expect(b.cuts).toEqual([{ x1: 150, y1: 0, x2: 150, y2: 450 }]);
    expect(b.locked).toBe(true);
    expect(createBoard("grid-2x2").locked).toBe(false);
  });

  it("แบบแนวนอน 450×300 และคอลลาจเริ่มด้วยกรอบรูป 2 ชิ้น", () => {
    expect(boardSize(createBoard("postcard").orientation)).toEqual({ w: 450, h: 300 });
    const c = createBoard("collage");
    expect(c.items.map((i) => i.kind)).toEqual(["strip", "polaroid"]);
    expect(photoCapacity(c)).toBe(5);
  });
});

describe("ชิ้นที่ลากได้", () => {
  it("applyTransform จำกัดสเกลและให้จุดกึ่งกลางอยู่บนบอร์ด", () => {
    let b = createBoard("grid-2x2");
    const it = createItem(b, { kind: "sticker" });
    b = { ...b, items: [it] };
    b = applyTransform(b, it.id, { x: -50, y: 9999, s: 10, rot: 270 });
    expect(b.items[0]).toMatchObject({ x: 0, y: 450, s: MAX_SCALE, rot: -90 });
  });

  it("hitTest เลือกชิ้นบนสุด และรองรับชิ้นที่หมุน", () => {
    let b = createBoard("collage");
    b = { ...b, items: [] };
    const a = { ...createItem(b, { kind: "paper" }), x: 150, y: 200 };
    const top = { ...createItem(b, { kind: "sticker" }), x: 150, y: 200, rot: 45 };
    b = { ...b, items: [a, top] };
    expect(hitTest(b, { x: 150, y: 200 })?.id).toBe(top.id);
    // มุมของสี่เหลี่ยมที่หมุน 45° ไม่โดน แต่ยังอยู่ในกระดาษข้างล่าง
    expect(hitTest(b, { x: 150 + 20, y: 200 + 20 })?.id).toBe(a.id);
    expect(hitTest(b, { x: 5, y: 5 })).toBeNull();
  });

  it("ทำซ้ำ / ขึ้นหน้า / ลงหลัง", () => {
    let b = createBoard("collage");
    const [first, second] = b.items;
    const d = duplicateItem(b, first.id);
    expect(d.board.items).toHaveLength(3);
    expect(d.board.items[2]).toMatchObject({ kind: first.kind, x: first.x + 12 });
    b = bringToFront(b, first.id);
    expect(b.items.map((i) => i.id)).toEqual([second.id, first.id]);
    b = sendToBack(b, first.id);
    expect(b.items.map((i) => i.id)).toEqual([first.id, second.id]);
  });

  it("ชิ้นใหม่ในแบบที่ตัดแบ่งไม่วางทับเส้นตัดตั้งแต่แรก", () => {
    for (const id of ["strips-2x4", "cards-2x2", "polaroid-pair"]) {
      const b = createBoard(id);
      expect(crossesCut(createItem(b, { kind: "sticker" }), b.cuts)).toBe(false);
    }
  });

  it("crossesCut เตือนเมื่อสติ๊กเกอร์ทับเส้นตัด", () => {
    const b = createBoard("strips-2x4");
    const onCut = { ...createItem(b, { kind: "sticker" }), x: 150, y: 100 };
    const inside = { ...createItem(b, { kind: "sticker" }), x: 60, y: 100 };
    expect(crossesCut(onCut, b.cuts)).toBe(true);
    expect(crossesCut(inside, b.cuts)).toBe(false);
  });
});

describe("itemNames", () => {
  it("ชื่อซ้ำใส่เลขต่อท้าย ชื่อไม่ซ้ำไม่มีเลข", () => {
    let b: Board = { ...createBoard("collage"), items: [] };
    const add = (init: Parameters<typeof createItem>[1]) => (b = { ...b, items: [...b.items, createItem(b, init)] });
    add({ kind: "sticker", assetId: "heart" });
    add({ kind: "paper" });
    add({ kind: "sticker", assetId: "heart" });
    const names = itemNames(b, (id) => (id === "heart" ? "หัวใจ" : id));
    expect(b.items.map((i) => names.get(i.id))).toEqual(["หัวใจ 1", "กระดาษลาย", "หัวใจ 2"]);
  });
});

describe("frameCells", () => {
  it("ช่องรูปอยู่ในกรอบและเรียงไม่ทับกัน", () => {
    for (const kind of ["polaroid", "strip"] as const) {
      const it = createItem(createBoard("collage"), { kind });
      const cells = frameCells(it as { kind: typeof kind; w: number; h: number });
      expect(cells).toHaveLength(kind === "strip" ? 4 : 1);
      for (const c of cells) {
        expect(c.x).toBeGreaterThanOrEqual(-it.w / 2);
        expect(c.x + c.w).toBeLessThanOrEqual(it.w / 2);
        expect(c.y).toBeGreaterThanOrEqual(-it.h / 2);
        expect(c.y + c.h).toBeLessThanOrEqual(it.h / 2);
      }
      for (let i = 1; i < cells.length; i++) expect(cells[i].y).toBeGreaterThanOrEqual(cells[i - 1].y + cells[i - 1].h);
    }
  });
});

describe("fillPhotos", () => {
  it("เติมช่องว่างตามลำดับ และบอกจำนวนที่ใส่ได้", () => {
    const b = createBoard("grid-2x2");
    const r = fillPhotos(b, ["p1", "p2", "p3", "p4", "p5"]);
    expect(r.placed).toBe(4);
    expect(r.board.slots.map((s) => s.photoId)).toEqual(["p1", "p2", "p3", "p4"]);
  });

  it("คอลลาจเติมลงกรอบรูปที่ลากได้", () => {
    const r = fillPhotos(createBoard("collage"), ["a", "b"]);
    const strip = r.board.items[0];
    expect(strip.kind === "strip" && strip.photos).toEqual(["a", "b", null, null]);
  });
});

describe("ช่องรูป", () => {
  it("hitSlot หาช่องจากจุดแตะ และ setSlotPhoto รีเซ็ตการเลื่อน/ซูม", () => {
    let b = createBoard("grid-2x2");
    const s1 = b.slots[0];
    expect(hitSlot(b, { x: s1.x + 5, y: s1.y + 5 })?.id).toBe(s1.id);
    expect(hitSlot(b, { x: 1, y: 1 })).toBeNull();
    b = { ...b, slots: b.slots.map((s) => ({ ...s, fit: { panX: 0.1, panY: 0, zoom: 2 } })) };
    b = setSlotPhoto(b, s1.id, "p9");
    expect(b.slots[0]).toMatchObject({ photoId: "p9", fit: { panX: 0, panY: 0, zoom: 1 } });
    expect(b.slots[1].fit.zoom).toBe(2);
  });

  it("fillFrame เติมช่องว่างก่อน ถ้าเต็มแทนที่ตั้งแต่ช่องแรก", () => {
    let b = createBoard("collage");
    const strip = b.items[0];
    b = fillFrame(b, strip.id, ["a", "b"]);
    b = fillFrame(b, strip.id, ["c"]);
    expect(b.items[0].kind === "strip" && b.items[0].photos).toEqual(["a", "b", "c", null]);
    b = fillFrame(b, strip.id, ["d", "e", "f"]);
    expect(b.items[0].kind === "strip" && b.items[0].photos).toEqual(["a", "b", "c", "d"]);
    b = fillFrame(b, strip.id, ["x"]);
    expect(b.items[0].kind === "strip" && b.items[0].photos).toEqual(["x", "b", "c", "d"]);
  });
});

describe("referencedPhotoIds", () => {
  it("รวมรูปจากช่องและกรอบรูป ไม่ซ้ำ", () => {
    let b = fillPhotos(createBoard("collage"), ["a", "b"]).board;
    b = { ...b, items: [...b.items, { ...b.items[1], id: "copy", photos: ["a"] } as Board["items"][number]] };
    expect(referencedPhotoIds(b)).toEqual(["a", "b"]);
    expect(referencedPhotoIds(fillPhotos(createBoard("grid-2x2"), ["x"]).board)).toEqual(["x"]);
  });
});

describe("toggleOrientation", () => {
  it("คอลลาจสลับแนวแล้วเทียบตำแหน่งตามสัดส่วน สลับกลับได้ตำแหน่งเดิม", () => {
    const b = createBoard("collage");
    const l = toggleOrientation(b);
    expect(l.orientation).toBe("landscape");
    expect(l.items[0].x / 450).toBeCloseTo(b.items[0].x / 300);
    const back = toggleOrientation(l);
    expect(back.items[0].x).toBeCloseTo(b.items[0].x);
    expect(back.items[0].y).toBeCloseTo(b.items[0].y);
  });

  it("แบบที่มีช่องตายตัวไม่สลับแนว", () => {
    const b = createBoard("grid-2x2");
    expect(toggleOrientation(b)).toBe(b);
  });
});

describe("รูปในกรอบ: เลื่อน/ซูมทีละช่อง", () => {
  const withStrip = () => {
    const b = createBoard("collage");
    const strip = b.items.find((it) => it.kind === "strip")!;
    return { b, id: strip.id };
  };
  const frame = (b: ReturnType<typeof createBoard>, id: string) => b.items.find((it) => it.id === id) as FrameItem;

  it("บอร์ดเก่าไม่มี fits = กลางช่อง เต็มช่อง", () => {
    const { b, id } = withStrip();
    expect(frameFit(frame(b, id), 2)).toEqual(DEFAULT_FIT);
  });

  it("ปรับช่องเดียว ช่องอื่นไม่เปลี่ยน · เปลี่ยนรูปช่องนั้นแล้วรีเซ็ต", () => {
    const { b, id } = withStrip();
    let x = setFramePhoto(b, id, 1, "p1");
    x = setFrameFit(x, id, 1, { panX: 0.2, panY: -0.1, zoom: 1.5 });
    expect(frameFit(frame(x, id), 1)).toEqual({ panX: 0.2, panY: -0.1, zoom: 1.5 });
    expect(frameFit(frame(x, id), 0)).toEqual(DEFAULT_FIT);
    x = setFramePhoto(x, id, 1, "p2");
    expect(frame(x, id).photos[1]).toBe("p2");
    expect(frameFit(frame(x, id), 1)).toEqual(DEFAULT_FIT);
  });

  it("ช่องนอกช่วงไม่ทำอะไร", () => {
    const { b, id } = withStrip();
    expect(setFramePhoto(b, id, 9, "p")).toEqual(b);
  });

  it("เติมรูปทั้งกรอบ: ช่องที่ได้รูปใหม่รีเซ็ต ช่องเดิมคงการปรับไว้", () => {
    const { b, id } = withStrip();
    let x = setFramePhoto(b, id, 0, "a");
    x = setFrameFit(x, id, 0, { panX: 0.1, panY: 0, zoom: 2 });
    x = fillFrame(x, id, ["b", "c"]);
    expect(frame(x, id).photos.slice(0, 3)).toEqual(["a", "b", "c"]);
    expect(frameFit(frame(x, id), 0).zoom).toBe(2);
    expect(frameFit(frame(x, id), 1)).toEqual(DEFAULT_FIT);
  });
});

describe("ข้อความของแบบ = ชิ้นข้อความอิสระ", () => {
  it("แบบที่มีข้อความ: สร้างเป็นชิ้น text ตรงตำแหน่งเดิม ใต้ชิ้นอื่น และไม่เหลือ texts", () => {
    const b = createBoard("strips-2x4");
    expect(b.texts).toEqual([]);
    const texts = b.items.filter((it) => it.kind === "text");
    expect(texts.length).toBeGreaterThan(0);
    for (const t of texts) expect(t).toMatchObject({ outline: false, color: LAYOUT_TEXT_INK, s: 1, rot: 0 });
  });

  it("บอร์ดเก่าที่มี texts แปลงเป็นชิ้นข้อความไว้ใต้สุด", () => {
    const b = createBoard("collage");
    const old = { ...b, texts: [{ id: "text1", x: 10, y: 20, w: 100, h: 30, text: "มิ้นท์", size: 15 }] };
    const m = migrateBoard(old);
    expect(m.texts).toEqual([]);
    expect(m.items[0]).toMatchObject({ kind: "text", text: "มิ้นท์", x: 60, y: 35, w: 100, h: 30, size: 15 });
    expect(m.items.length).toBe(b.items.length + 1);
    expect(migrateBoard(m)).toBe(m);
  });
});

describe("Scrapbook frame: ชุดเริ่มต้น", () => {
  it.each(["portrait", "landscape"] as const)("%s: ทุกชุดได้แนวถูก จำนวนกรอบถูก และกรอบอยู่ในบอร์ด", (o) => {
    const { w, h } = boardSize(o);
    const count = { empty: 0, two: 2, instax3: 3, polaroid4: 4 } as const;
    for (const p of SCRAP_PRESETS) {
      const b = createScrapbook(o, p.id);
      expect(b.orientation).toBe(o);
      expect(b.layoutId).toBe("collage");
      expect(b.items).toHaveLength(count[p.id]);
      for (const it of b.items) {
        expect(it.x).toBeGreaterThan(0);
        expect(it.x).toBeLessThan(w);
        expect(it.y).toBeGreaterThan(0);
        expect(it.y).toBeLessThan(h);
      }
    }
  });
  it("ช่องรูปรวม: Instax 3 ใบ = 3 · โพลารอยด์ 4 ใบ = 4", () => {
    expect(photoCapacity(createScrapbook("portrait", "instax3"))).toBe(3);
    expect(photoCapacity(createScrapbook("landscape", "polaroid4"))).toBe(4);
  });
});
