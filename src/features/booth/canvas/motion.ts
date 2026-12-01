/**
 * การเคลื่อนไหวเล็ก ๆ ของแอปลูกค้า (PHOTOBOOTH_PLAN.md ข้อ 26)
 * ชิ้นใหม่เด้งเข้าบอร์ด (canvas) · สั่นสั้นบน Android (iPhone ไม่รองรับ: ไม่ทำอะไร)
 */

/** ระยะเวลาเด้งเข้าของชิ้นใหม่ (มิลลิวินาที) */
export const POP_MS = 280;

/** สเกลระหว่างเด้งเข้า: 0.6 → เกินเล็กน้อย → 1 (easeOutBack) · p = 0..1 */
export function popScale(p: number): number {
  const t = Math.min(1, Math.max(0, p));
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const back = 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  return 0.6 + 0.4 * back;
}

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

const PATTERN = { tick: 8, add: 14, remove: [10, 40, 10], success: [12, 60, 18] } as const;

/** สั่นสั้น ๆ ตอบสนองการกด (Android) · ไม่มี API / ปิดไว้ = ข้าม */
export function haptic(kind: keyof typeof PATTERN): void {
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(PATTERN[kind] as number | number[]);
  } catch {
    /* บางเบราว์เซอร์โยน error เมื่อยังไม่มีการแตะหน้าจอ: ข้าม */
  }
}
