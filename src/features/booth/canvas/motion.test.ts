import { describe, expect, it } from "vitest";
import { popScale } from "./motion";

describe("popScale", () => {
  it("เริ่ม 0.6 จบ 1 และเด้งเกิน 1 ระหว่างทาง", () => {
    expect(popScale(0)).toBeCloseTo(0.6);
    expect(popScale(1)).toBeCloseTo(1);
    const mid = [0.5, 0.6, 0.7, 0.8].map(popScale);
    expect(Math.max(...mid)).toBeGreaterThan(1);
    expect(Math.max(...mid)).toBeLessThan(1.1);
  });
  it("ค่านอกช่วงถูกบีบ", () => {
    expect(popScale(-1)).toBeCloseTo(0.6);
    expect(popScale(3)).toBeCloseTo(1);
  });
});
