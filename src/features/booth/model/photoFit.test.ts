import { describe, expect, it } from "vitest";
import { clampFit, coverSize, DEFAULT_FIT, fitGesture, MAX_ZOOM, startFitGesture, wheelFit } from "./photoFit";

const slot = { w: 100, h: 100 };
const wide = { w: 2000, h: 1000 };

describe("coverSize / clampFit", () => {
  it("รูปแนวนอนในช่องจัตุรัส: สูงเท่าช่อง กว้างเกิน", () => {
    expect(coverSize(slot, wide, 1)).toEqual({ w: 200, h: 100 });
  });

  it("เลื่อนแนวนอนได้แค่ส่วนที่เกิน แนวตั้งเลื่อนไม่ได้ (ไม่มีขอบว่าง)", () => {
    const f = clampFit({ panX: 0.9, panY: 0.5, zoom: 1 }, slot, wide);
    expect(f.panX).toBeCloseTo(0.25); // (200-100)/2/200
    expect(f.panY).toBe(0);
  });

  it("ซูมอยู่ในช่วง 1..MAX_ZOOM", () => {
    expect(clampFit({ panX: 0, panY: 0, zoom: 0.2 }, slot, wide).zoom).toBe(1);
    expect(clampFit({ panX: 0, panY: 0, zoom: 99 }, slot, wide).zoom).toBe(MAX_ZOOM);
  });
});

describe("fitGesture", () => {
  it("ลากนิ้วไปขวา = รูปเลื่อนไปขวา ตามสัดส่วนขนาดรูป", () => {
    const g = startFitGesture(DEFAULT_FIT, [{ x: 0, y: 0 }])!;
    const f = fitGesture(g, [{ x: 20, y: 0 }], slot, wide, 1);
    expect(f.panX).toBeCloseTo(20 / 200);
  });

  it("สองนิ้วถ่างสองเท่า = ซูมสองเท่า", () => {
    const g = startFitGesture(DEFAULT_FIT, [
      { x: 0, y: 0 },
      { x: 50, y: 0 },
    ])!;
    const f = fitGesture(
      g,
      [
        { x: -25, y: 0 },
        { x: 75, y: 0 },
      ],
      slot,
      wide,
      1,
    );
    expect(f.zoom).toBeCloseTo(2);
  });

  it("ล้อเมาส์ซูมเข้า/ออก และไม่ต่ำกว่า 1", () => {
    expect(wheelFit(DEFAULT_FIT, -200, slot, wide).zoom).toBeGreaterThan(1);
    expect(wheelFit(DEFAULT_FIT, 200, slot, wide).zoom).toBe(1);
  });
});
