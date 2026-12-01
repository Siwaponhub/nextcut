import { describe, expect, it } from "vitest";
import { createBoard, createItem, frameCells, isFrame, itemNames, photoCapacity } from "./board";
import { FRAME_SPECS, FRAME_STYLES, shapePath, type Shape } from "./frames";
import type { FrameItem } from "./types";

/** CanvasPath จำลอง: เก็บจุดทุกจุดที่ทางเดินผ่าน (ใช้ตรวจว่าอยู่ในกรอบ) */
function recorder() {
  const pts: [number, number][] = [];
  const push = (x: number, y: number) => pts.push([x, y]);
  const ctx = {
    moveTo: push,
    lineTo: push,
    rect: (x: number, y: number, w: number, h: number) => (push(x, y), push(x + w, y + h)),
    arcTo: (x1: number, y1: number, x2: number, y2: number) => (push(x1, y1), push(x2, y2)),
    arc: (cx: number, cy: number, r: number, a0: number, a1: number) => (push(cx + r * Math.cos(a0), cy + r * Math.sin(a0)), push(cx + r * Math.cos(a1), cy + r * Math.sin(a1))),
    ellipse: (cx: number, cy: number, rx: number, ry: number) => (push(cx - rx, cy - ry), push(cx + rx, cy + ry)),
    bezierCurveTo: (a: number, b: number, c: number, d: number, x: number, y: number) => (push(a, b), push(c, d), push(x, y)),
    closePath: () => {},
  };
  return { ctx: ctx as unknown as CanvasPath, pts };
}

describe("กรอบรูปแบบใหม่ 10 แบบ", () => {
  it("มีครบ 10 แบบ", () => {
    expect(FRAME_STYLES).toHaveLength(10);
  });

  it.each(FRAME_STYLES)("%s: ช่องรูปอยู่ในกรอบ ไม่ทับกัน และสร้างชิ้นได้จำนวนช่องตรง", (style) => {
    const spec = FRAME_SPECS[style];
    const cells = spec.cells(spec.size.w, spec.size.h);
    expect(cells.length).toBeGreaterThan(0);
    for (const c of cells) {
      expect(c.w).toBeGreaterThan(10);
      expect(c.h).toBeGreaterThan(10);
      expect(c.x).toBeGreaterThanOrEqual(0);
      expect(c.y).toBeGreaterThanOrEqual(0);
      expect(c.x + c.w).toBeLessThanOrEqual(spec.size.w + 1e-9);
      expect(c.y + c.h).toBeLessThanOrEqual(spec.size.h + 1e-9);
    }
    for (let i = 1; i < cells.length; i++) expect(cells[i].y).toBeGreaterThanOrEqual(cells[i - 1].y + cells[i - 1].h);

    const item = createItem(createBoard("collage"), { kind: "frame", style }) as FrameItem;
    expect(isFrame(item)).toBe(true);
    expect(item.style).toBe(style);
    expect(item.photos).toHaveLength(cells.length);
    expect(item.color).toBe(spec.color);
    expect({ w: item.w, h: item.h }).toEqual(spec.size);
    expect(frameCells(item)).toHaveLength(cells.length);
  });

  it.each(["rect", "round", "circle", "heart", "arch", "stamp"] as Shape[])("ทางเดินทรง %s อยู่ในกล่องที่ให้", (shape) => {
    const { ctx, pts } = recorder();
    shapePath(ctx, shape, 10, 20, 80, 100);
    expect(pts.length).toBeGreaterThan(1);
    for (const [x, y] of pts) {
      expect(x).toBeGreaterThanOrEqual(10 - 1e-9);
      expect(x).toBeLessThanOrEqual(90 + 1e-9);
      expect(y).toBeGreaterThanOrEqual(20 - 1e-9);
      expect(y).toBeLessThanOrEqual(120 + 1e-9);
    }
  });

  it("ชื่อในรายการชิ้นใช้ชื่อแบบ และนับช่องรูปรวมของบอร์ด", () => {
    const b = createBoard("collage");
    const film = createItem(b, { kind: "frame", style: "film" });
    const board = { ...b, items: [...b.items, film] };
    expect(itemNames(board).get(film.id)).toBe("ฟิล์มเนกาทีฟ");
    // คอลลาจเริ่มด้วยแถบ 4 ช่อง + โพลารอยด์ 1 ช่อง + ฟิล์ม 3 ช่อง
    expect(photoCapacity(board)).toBe(8);
  });

  it("style ไม่รู้จัก (ข้อมูลเสีย) ใช้ Instax mini แทน ไม่พัง", () => {
    const item = createItem(createBoard("collage"), { kind: "frame", style: "nope" as never }) as FrameItem;
    expect(item.style).toBe("nope"); // ค่าที่ส่งมาทับ แต่การวาด/ช่องยังใช้แบบตั้งต้น
    expect(frameCells(item)).toHaveLength(1);
  });
});
