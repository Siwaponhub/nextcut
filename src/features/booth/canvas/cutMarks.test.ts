import { describe, expect, it } from "vitest";
import { createBoard } from "../model/board";
import { cutMarks } from "./export";

describe("ขีดนำตัดในไฟล์ที่ส่งให้ร้าน", () => {
  it("เส้นตัดกลางแนวตั้ง → ขีดสั้นบนขอบบนและขอบล่าง ไม่ลากผ่านกลางรูป", () => {
    const m = cutMarks([{ x1: 150, y1: 0, x2: 150, y2: 450 }], 300, 450);
    expect(m).toEqual([
      { x1: 150, y1: 0, x2: 150, y2: 12 },
      { x1: 150, y1: 450, x2: 150, y2: 438 },
    ]);
  });
  it("ปลายเส้นที่อยู่กลางแผ่นไม่วาด", () => {
    expect(cutMarks([{ x1: 0, y1: 225, x2: 150, y2: 225 }], 300, 450)).toHaveLength(1);
  });
  it("แบบที่ไม่ตัดแบ่ง = ไม่มีขีด · แบบสองแถบ = มีขีด", () => {
    expect(cutMarks(createBoard("grid-2x2").cuts, 300, 450)).toHaveLength(0);
    expect(cutMarks(createBoard("strips-2x4").cuts, 300, 450).length).toBeGreaterThan(0);
  });
});
