import { describe, expect, it } from "vitest";
import { createBoard } from "./board";
import { clampCopies, designNumber, designTotals, upsertDesign, type Design } from "./designs";

const d = (id: string, copies = 1, sent = true): Design => ({ id, layoutId: "strips-2x4", board: createBoard("strips-2x4"), copies, thumb: "", sentAt: sent ? 1 : null });

describe("รายการแบบของ session", () => {
  it("เพิ่มต่อท้าย · id เดิมแทนที่ตำแหน่งเดิม", () => {
    let l = upsertDesign([], d("a"));
    l = upsertDesign(l, d("b"));
    l = upsertDesign(l, d("a", 3));
    expect(l.map((x) => `${x.id}${x.copies}`)).toEqual(["a3", "b1"]);
  });
  it("สรุปนับเฉพาะแบบที่ส่งแล้ว", () => {
    expect(designTotals([d("a", 2), d("b", 0), d("c", 3, false)])).toEqual({ designs: 2, copies: 2 });
  });
  it("จำนวนแผ่น 0–5", () => {
    expect(clampCopies(-1)).toBe(0);
    expect(clampCopies(9)).toBe(5);
  });
  it("ลำดับแบบ: แบบเดิม = ตำแหน่ง · แบบใหม่ = ถัดไป", () => {
    const l = [d("a"), d("b")];
    expect(designNumber(l, "b")).toBe(2);
    expect(designNumber(l, null)).toBe(3);
  });
});
