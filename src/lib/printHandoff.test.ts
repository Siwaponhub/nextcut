import { describe, expect, it } from "vitest";
import { handoffPages, isBlankProject } from "./printHandoff";
import { createPage } from "./layout";
import { sheetSize } from "./constants";

describe("รับรูปจากหลังร้าน", () => {
  it("ได้แผ่น 4×6 ตามจำนวนแผ่น · รูปเต็มแผ่น · แนวตามรูป · 0 แผ่น = ไม่มี", () => {
    const pages = handoffPages([
      { imageId: "a", width: 1200, height: 1800, copies: 2 },
      { imageId: "b", width: 1800, height: 1200, copies: 1 },
      { imageId: "c", width: 1200, height: 1800, copies: 0 },
    ]);
    expect(pages).toHaveLength(3);
    expect(pages.map((p) => p.orientation)).toEqual(["portrait", "portrait", "landscape"]);
    for (const p of pages) {
      const { w, h } = sheetSize(p);
      expect(p.frames).toHaveLength(1);
      expect(p.frames[0]).toMatchObject({ xMm: 0, yMm: 0, wMm: w, hMm: h, shape: "rect" });
    }
    expect(pages[2].frames[0].imageId).toBe("b");
  });
  it("งานเดิมว่าง = แทนที่ได้", () => {
    expect(isBlankProject(null)).toBe(true);
    expect(isBlankProject([createPage()])).toBe(true);
  });
});
