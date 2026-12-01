import { LEGACY_PLAN, type SessionRecord } from "@/features/access/model";

/** ข้อมูลจำลองสำหรับดูหน้าตาหลังร้านตอนพัฒนา (/admin?preview=sessions) · ไม่ต่อ Firestore */
export function demoSessions(now = Date.now()): SessionRecord[] {
  const min = 60_000;
  const plan = { designQuota: 3, includedPrints: 1, extraPrintPrice: 20 };
  const base = { durationMin: null, plan, designsDone: 0 } as const;
  return [
    { ...base, token: "demo-a", label: "คิว 4", status: "pending", createdAt: now - 2 * min },
    { ...base, token: "demo-b", label: "คิว 3", status: "open", createdAt: now - 6 * min, openedAt: now - 6 * min },
    {
      ...base,
      token: "demo-c",
      label: "คิว 2",
      guestName: "กลุ่มเพื่อนชื่อยาวมาก ๆ",
      status: "open",
      createdAt: now - 25 * min,
      openedAt: now - 25 * min,
      claimedBy: "u1",
      claimedAt: now - 24 * min,
      designsDone: 2,
      prints: { designs: 2, copies: 3 },
      activity: { dirty: true, saves: 2, lastActiveAt: now - min },
    },
    {
      ...base,
      token: "demo-d",
      label: "คิว 1",
      status: "closed",
      createdAt: now - 70 * min,
      openedAt: now - 70 * min,
      claimedBy: "u2",
      claimedAt: now - 69 * min,
      closedAt: now - 30 * min,
      closedBy: "customer",
      plan: { ...LEGACY_PLAN, includedPrints: 2, extraPrintPrice: 20 },
      designsDone: 4,
      prints: { designs: 4, copies: 5 },
    },
  ];
}
