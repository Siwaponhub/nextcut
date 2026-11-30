import { describe, expect, it } from "vitest";
import { edgePoints, seeded } from "./paperEdge";

describe("edgePoints", () => {
  it("seed เดิมได้ขอบเดิมทุกครั้ง (ส่งออกตรงกับที่เห็น)", () => {
    expect(edgePoints(100, 80, "torn", undefined, 4, 42)).toEqual(edgePoints(100, 80, "torn", undefined, 4, 42));
    expect(edgePoints(100, 80, "torn", undefined, 4, 42)).not.toEqual(edgePoints(100, 80, "torn", undefined, 4, 43));
  });

  it("รอยขาดอยู่ในกรอบของชิ้นเสมอ และลึกไม่เกิน amp", () => {
    const pts = edgePoints(100, 80, "torn", undefined, 4, 7);
    for (const p of pts) {
      expect(Math.abs(p.x)).toBeLessThanOrEqual(50);
      expect(Math.abs(p.y)).toBeLessThanOrEqual(40);
    }
    const top = pts.filter((p) => p.y < -36);
    expect(top.length).toBeGreaterThan(5);
  });

  it("ด้านที่ไม่ขาดเป็นเส้นตรงพอดีขอบ", () => {
    const pts = edgePoints(100, 80, "torn", { t: false, r: true, b: true, l: true }, 4, 3);
    const topRow = pts.slice(0, Math.round(100 / 4.5));
    expect(topRow.every((p) => p.y === -40)).toBe(true);
  });

  it("ตรงและมนคืนสี่มุม", () => {
    expect(edgePoints(10, 20, "straight")).toHaveLength(4);
    expect(edgePoints(10, 20, "round")).toHaveLength(4);
  });

  it("seeded ให้ค่า 0..1", () => {
    const r = seeded(5);
    for (let i = 0; i < 50; i++) {
      const v = r();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});
