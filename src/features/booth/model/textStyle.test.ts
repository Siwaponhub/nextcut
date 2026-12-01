import { describe, expect, it } from "vitest";
import { createBoard, createItem, migrateBoard } from "./board";
import { autoFx, fxColor, luminance, textStyle } from "./textStyle";
import type { Item, TextItem } from "./types";

describe("สไตล์ข้อความ", () => {
  it("บอร์ดเก่า: outline false = ธรรมดา · ไม่มี = ขอบเข้ม", () => {
    expect(textStyle({ outline: false })).toBe("plain");
    expect(textStyle({})).toBe("outline");
    expect(textStyle({ style: "glow", outline: false })).toBe("glow");
  });
  it("สีลูกเล่นอัตโนมัติตัดกับสีตัวอักษร · ตั้งเองชนะ", () => {
    expect(luminance(autoFx("outline", "#FFFFFF"))).toBeLessThan(0.4);
    expect(autoFx("outline", "#2B2326")).toBe("#FFFFFF");
    expect(autoFx("sticker", "#FFFFFF")).not.toBe("#FFFFFF");
    expect(fxColor({ style: "pop", color: "#FFFFFF", fx: "#123456" })).toBe("#123456");
  });
  it("ป้าย/ลูกปัดเดิม → ข้อความสไตล์สติ๊กเกอร์ ข้อความและตำแหน่งเดิม", () => {
    const b0 = createBoard("grid-2x2");
    // งานเก่าที่เซฟไว้ (ชนิดเหล่านี้ไม่มีในโค้ดแล้ว)
    const base = { ...createItem(b0, { kind: "sticker" }), x: 50, y: 60, w: 116, h: 36 };
    const label = { ...base, kind: "label", text: "hello", fill: "#F6B8CC", ink: "#6E2B45", font: "Mitr" };
    const beads = { ...base, id: "b2", kind: "beads", text: "BFF", h: 28 };
    const b = migrateBoard({ ...b0, items: [label, beads] as unknown as Item[] });
    const [t1, t2] = b.items as TextItem[];
    expect(t1).toMatchObject({ kind: "text", text: "hello", style: "sticker", x: 50, y: 60, id: label.id });
    expect(t2).toMatchObject({ kind: "text", text: "BFF", style: "sticker" });
    expect("fill" in t1).toBe(false);
    expect(t1.font).toBe("Mitr");
  });
});
