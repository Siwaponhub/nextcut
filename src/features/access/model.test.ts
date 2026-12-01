import { describe, expect, it } from "vitest";
import {
  adminView,
  LEGACY_PLAN,
  printBill,
  quotaLeft,
  validPlan,
  canCloseNow,
  cleanGuestName,
  displayName,
  formatDuration,
  isValidToken,
  newToken,
  nextLabel,
  sessionAccess,
  STALE_MS,
  type SessionRecord,
} from "./model";

const T0 = 1_800_000_000_000;
const base = (over: Partial<SessionRecord> = {}): SessionRecord => ({
  token: "tok",
  label: "คิว 1",
  status: "open",
  durationMin: null,
  plan: LEGACY_PLAN,
  designsDone: 0,
  createdAt: T0,
  openedAt: T0,
  ...over,
});

describe("sessionAccess (ฝั่งลูกค้า)", () => {
  it("ไม่พบ / ยกเลิก / ยังไม่เปิด → เข้าไม่ได้", () => {
    expect(sessionAccess(null, "u1", T0)).toEqual({ kind: "denied", reason: "not-found" });
    expect(sessionAccess(base({ status: "cancelled" }), "u1", T0)).toEqual({ kind: "denied", reason: "cancelled" });
    expect(sessionAccess(base({ status: "pending" }), "u1", T0)).toEqual({ kind: "denied", reason: "not-open" });
  });

  it("เปิดแล้วยังไม่มีใครจอง → ให้เครื่องนี้จอง", () => {
    expect(sessionAccess(base(), "u1", T0)).toEqual({ kind: "claim" });
  });

  it("เครื่องอื่นจองไว้ → QR ถูกใช้แล้ว · เครื่องเดิมสแกนซ้ำ → ใช้ต่อได้", () => {
    const s = base({ claimedBy: "u1", claimedAt: T0 });
    expect(sessionAccess(s, "u2", T0)).toEqual({ kind: "denied", reason: "claimed-by-other" });
    expect(sessionAccess(s, "u1", T0)).toEqual({ kind: "ok", state: "active", endsAt: null });
  });

  it("พนักงานขอปิด → closing", () => {
    const s = base({ claimedBy: "u1", claimedAt: T0, closeRequestedAt: T0 + 1 });
    expect(sessionAccess(s, "u1", T0 + 2)).toMatchObject({ kind: "ok", state: "closing" });
  });

  it("ตั้งเวลา: นับจากตอนสแกน หมดเวลาแล้ว → ended", () => {
    const s = base({ durationMin: 15, claimedBy: "u1", claimedAt: T0 });
    expect(sessionAccess(s, "u1", T0 + 14 * 60_000)).toEqual({ kind: "ok", state: "active", endsAt: T0 + 15 * 60_000 });
    expect(sessionAccess(s, "u1", T0 + 15 * 60_000)).toMatchObject({ kind: "ok", state: "ended" });
  });

  it("ปิดแล้ว: เจ้าของเห็นหน้าจบ เครื่องอื่นเห็นว่าจบแล้ว", () => {
    const s = base({ status: "closed", claimedBy: "u1", claimedAt: T0 });
    expect(sessionAccess(s, "u1", T0)).toMatchObject({ kind: "ok", state: "ended" });
    expect(sessionAccess(s, "u2", T0)).toEqual({ kind: "denied", reason: "ended" });
  });
});

describe("canCloseNow (หลังร้านกดปิด)", () => {
  it("ยังไม่มีใครสแกน หรือไม่มีงานค้าง → ปิดได้เลย", () => {
    expect(canCloseNow(base())).toBe(true);
    expect(canCloseNow(base({ claimedBy: "u1", activity: { dirty: false, saves: 2 } }))).toBe(true);
    expect(canCloseNow(base({ claimedBy: "u1" }))).toBe(true);
  });
  it("มีงานค้าง → ต้องถามก่อน", () => {
    expect(canCloseNow(base({ claimedBy: "u1", activity: { dirty: true, saves: 0 } }))).toBe(false);
  });
});

describe("adminView", () => {
  it("แยกสถานะตามช่องในเอกสาร", () => {
    expect(adminView(base({ status: "pending" }), T0).phase).toBe("pending");
    expect(adminView(base(), T0).phase).toBe("waiting-scan");
    expect(adminView(base({ claimedBy: "u1", claimedAt: T0 }), T0).phase).toBe("in-use");
    expect(adminView(base({ claimedBy: "u1", claimedAt: T0, closeRequestedAt: T0 }), T0).phase).toBe("closing");
    expect(adminView(base({ durationMin: 15, claimedBy: "u1", claimedAt: T0 }), T0 + 16 * 60_000).phase).toBe("expired");
    expect(adminView(base({ status: "closed" }), T0).live).toBe(false);
  });

  it("เตือนเปิดค้างเกิน 2 ชม. และไม่มีการใช้งานเกิน 10 นาที", () => {
    const s = base({ claimedBy: "u1", claimedAt: T0, activity: { dirty: true, saves: 0, lastActiveAt: T0 } });
    expect(adminView(s, T0 + 5 * 60_000)).toMatchObject({ stale: false, idleMin: null });
    expect(adminView(s, T0 + 25 * 60_000).idleMin).toBe(25);
    expect(adminView(s, T0 + STALE_MS + 1).stale).toBe(true);
  });
});

describe("ตัวช่วย", () => {
  it("nextLabel ต่อเลขคิวสูงสุด", () => {
    expect(nextLabel([])).toBe("คิว 1");
    expect(nextLabel([base({ label: "คิว 3" }), base({ label: "คุณเอ" }), base({ label: "คิว 12" })])).toBe("คิว 13");
  });

  it("newToken ยาว 24 ตัว ใช้ได้กับ isValidToken", () => {
    const t = newToken((n) => new Uint8Array(n).map((_, i) => i * 7));
    expect(t).toHaveLength(24);
    expect(isValidToken(t)).toBe(true);
    expect(isValidToken("../x")).toBe(false);
    expect(isValidToken(null)).toBe(false);
  });

  it("formatDuration", () => {
    expect(formatDuration(18 * 60_000)).toBe("18 นาที");
    expect(formatDuration(130 * 60_000)).toBe("2 ชม. 10 นาที");
    expect(formatDuration(120 * 60_000)).toBe("2 ชม.");
  });
});

describe("แพ็ก session: โควตาแบบ + ปริ้นเพิ่ม", () => {
  const plan = { designQuota: 3, includedPrints: 1, extraPrintPrice: 20 };
  it("โควตาเหลือ · ไม่จำกัด = null · ไม่ติดลบ", () => {
    expect(quotaLeft({ plan, designsDone: 1 })).toBe(2);
    expect(quotaLeft({ plan, designsDone: 5 })).toBe(0);
    expect(quotaLeft({ plan: { ...plan, designQuota: null }, designsDone: 9 })).toBeNull();
  });
  it("ปริ้น 3 แผ่น แพ็กรวม 1 = เพิ่ม 2 แผ่น 40 บาท · ไม่เกินแพ็ก = 0", () => {
    expect(printBill(plan, 3)).toEqual({ included: 1, extra: 2, owed: 40 });
    expect(printBill({ ...plan, includedPrints: 2 }, 1)).toEqual({ included: 1, extra: 0, owed: 0 });
    expect(printBill(plan, 0)).toEqual({ included: 0, extra: 0, owed: 0 });
  });
  it("ตรวจแพ็ก", () => {
    expect(validPlan(plan)).toBe(true);
    expect(validPlan({ ...plan, designQuota: null })).toBe(true);
    expect(validPlan({ ...plan, designQuota: 0 })).toBe(false);
    expect(validPlan({ ...plan, includedPrints: 1.5 })).toBe(false);
    expect(validPlan({ ...plan, extraPrintPrice: -1 })).toBe(false);
  });
});

describe("ชื่อเล่นลูกค้า", () => {
  it("ตัดช่องว่าง/อักขระควบคุม และนับสระไทยรวมกับพยัญชนะ", () => {
    expect(cleanGuestName("  มายด์ \n  จัง\u200b ")).toBe("มายด์ จัง");
    expect(cleanGuestName("น้ำ".repeat(30))).toBe("น้ำ".repeat(20));
    expect(cleanGuestName("   ")).toBe("");
  });
  it("แสดงเป็น คิว · ชื่อเล่น", () => {
    expect(displayName({ label: "คิว 3", guestName: "มายด์" })).toBe("คิว 3 · มายด์");
    expect(displayName({ label: "คิว 3" })).toBe("คิว 3");
  });
});
