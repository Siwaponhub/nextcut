import { describe, expect, it } from "vitest";
import { canRedo, canUndo, commit, createHistory, end, HISTORY_LIMIT, redo, replace, undo } from "./history";

describe("history", () => {
  it("commit แล้ว undo/redo ได้ตามลำดับ", () => {
    let h = createHistory("a");
    h = commit(h, "b");
    h = commit(h, "c");
    expect(canUndo(h)).toBe(true);
    h = undo(h);
    expect(h.present).toBe("b");
    h = undo(h);
    expect(h.present).toBe("a");
    expect(canUndo(h)).toBe(false);
    h = redo(h);
    expect(h.present).toBe("b");
    expect(canRedo(h)).toBe(true);
  });

  it("แก้ใหม่หลัง undo ล้างรายการ redo", () => {
    let h = commit(commit(createHistory("a"), "b"), "c");
    h = commit(undo(h), "x");
    expect(h.present).toBe("x");
    expect(canRedo(h)).toBe(false);
    expect(undo(h).present).toBe("b");
  });

  it("ท่าทางต่อเนื่องนับเป็นหนึ่งครั้ง", () => {
    let h = createHistory(0);
    h = replace(h, 1);
    h = replace(h, 2);
    h = replace(h, 3);
    h = end(h);
    expect(h.past).toEqual([0]);
    expect(undo(h).present).toBe(0);
  });

  it("undo ระหว่างท่าทางที่ยังไม่จบ ย้อนไปก่อนเริ่มท่า", () => {
    let h = commit(createHistory(0), 10);
    h = replace(replace(h, 11), 12);
    expect(canUndo(h)).toBe(true);
    expect(undo(h).present).toBe(10);
  });

  it("ท่าทางที่ไม่ได้เปลี่ยนอะไรไม่เพิ่มประวัติ", () => {
    const h = end(createHistory("a"));
    expect(h.past).toEqual([]);
  });

  it("เก็บไม่เกิน HISTORY_LIMIT ครั้ง", () => {
    let h = createHistory(0);
    for (let i = 1; i <= HISTORY_LIMIT + 20; i++) h = commit(h, i);
    expect(h.past).toHaveLength(HISTORY_LIMIT);
  });
});
