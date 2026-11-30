import { describe, expect, it } from "vitest";
import { MAX_SCALE } from "./board";
import { gestureTransform, startGesture, wheelTransform } from "./pad";

const t = { x: 100, y: 100, s: 1, rot: 10 };

describe("แพด: นิ้วเดียว", () => {
  it("เลื่อนตามระยะที่ลากคูณความเร็ว ไม่สนตำแหน่งที่แตะ", () => {
    const g = startGesture(t, [{ x: 500, y: 500 }])!;
    expect(gestureTransform(g, [{ x: 510, y: 480 }], 0.4)).toEqual({ x: 104, y: 92, s: 1, rot: 10 });
  });
});

describe("แพด: สองนิ้ว", () => {
  it("ถ่างสองเท่า = สเกลสองเท่า, บิด 90° = หมุน 90°", () => {
    const g = startGesture(t, [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ])!;
    const r = gestureTransform(
      g,
      [
        { x: 50, y: -100 },
        { x: 50, y: 100 },
      ],
      1,
    );
    expect(r.s).toBeCloseTo(2);
    expect(r.rot).toBeCloseTo(100);
    // จุดกึ่งกลางไม่ขยับ → ตำแหน่งเดิม
    expect(r.x).toBeCloseTo(100);
    expect(r.y).toBeCloseTo(100);
  });

  it("สเกลไม่เกินเพดาน", () => {
    const g = startGesture(t, [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
    ])!;
    expect(
      gestureTransform(
        g,
        [
          { x: 0, y: 0 },
          { x: 1000, y: 0 },
        ],
        1,
      ).s,
    ).toBe(MAX_SCALE);
  });

  it("เลื่อนจุดกึ่งกลางของสองนิ้ว = เลื่อนชิ้น", () => {
    const g = startGesture(t, [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
    ])!;
    const r = gestureTransform(
      g,
      [
        { x: 20, y: 10 },
        { x: 120, y: 10 },
      ],
      0.5,
    );
    expect(r).toMatchObject({ x: 110, y: 105 });
    expect(r.s).toBeCloseTo(1);
  });

  it("ไม่มีนิ้ว → ไม่เริ่มท่า", () => {
    expect(startGesture(t, [])).toBeNull();
  });
});

describe("ล้อเมาส์", () => {
  it("หมุนล้อลง = ย่อ, Shift = หมุน", () => {
    expect(wheelTransform(t, 100, false).s).toBeLessThan(1);
    expect(wheelTransform(t, -100, false).s).toBeGreaterThan(1);
    expect(wheelTransform(t, 100, true)).toMatchObject({ s: 1, rot: 25 });
  });
});
