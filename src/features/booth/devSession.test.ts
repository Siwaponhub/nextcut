import { describe, expect, it } from "vitest";
import { devSessionReducer, initialDevSession, type DevSessionAction, type DevSessionModel } from "./devSession";

const run = (actions: DevSessionAction[], s: DevSessionModel = initialDevSession()) => actions.reduce(devSessionReducer, s);

describe("devSessionReducer", () => {
  it("เริ่มที่ active ไม่มีกำหนดเวลา ไม่มีงานค้าง", () => {
    expect(initialDevSession()).toMatchObject({ state: "active", endsAt: null, dirty: false, saves: 0 });
  });

  it("พนักงานกดปิดตอนไม่มีงานค้าง → ปิดทันที", () => {
    expect(run([{ type: "staffClose" }]).state).toBe("ended");
  });

  it("พนักงานกดปิดตอนมีงานค้าง → closing แล้วลูกค้าเซฟเสร็จ → ended", () => {
    const closing = run([{ type: "dirty", dirty: true }, { type: "staffClose" }]);
    expect(closing.state).toBe("closing");
    const done = devSessionReducer(closing, { type: "saved" });
    expect(done).toMatchObject({ state: "ended", dirty: false, saves: 1 });
  });

  it("ระหว่าง closing ลูกค้ากด 'ไม่บันทึก จบเลย' → ended", () => {
    expect(run([{ type: "dirty", dirty: true }, { type: "staffClose" }, { type: "finish" }]).state).toBe("ended");
  });

  it("เซฟตอน active นับจำนวนครั้งและล้างงานค้าง แต่ยังใช้ต่อได้", () => {
    const s = run([{ type: "dirty", dirty: true }, { type: "saved" }, { type: "saved" }]);
    expect(s).toMatchObject({ state: "active", dirty: false, saves: 2 });
  });

  it("finish ใช้ได้เฉพาะตอน closing", () => {
    expect(run([{ type: "finish" }]).state).toBe("active");
  });

  it("หลัง ended การแก้งานหรือเซฟไม่เปลี่ยนสถานะ", () => {
    const ended = run([{ type: "staffEnd" }]);
    expect(devSessionReducer(ended, { type: "dirty", dirty: true })).toBe(ended);
    expect(devSessionReducer(ended, { type: "saved" })).toBe(ended);
  });

  it("เปิดใหม่กลับไป active แต่จำจำนวนเซฟไว้", () => {
    const s = run([{ type: "saved" }, { type: "staffEnd" }, { type: "reopen" }]);
    expect(s).toMatchObject({ state: "active", saves: 1, dirty: false });
  });
});
