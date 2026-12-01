"use client";

import { MAX_COPIES, type Design } from "../model/designs";
import f from "./flow.module.css";

/**
 * หน้าเสร็จ: ไม่มีรูปย่อ · รูปใหญ่คือแบบที่เลือกอยู่ (ปัดซ้าย/ขวาหรือ ‹ › เปลี่ยนแบบ)
 * ใต้รูป: "แบบ 2/3" + จำนวนแผ่นของแบบนั้น [– n แผ่น +] (0 = ไม่ปริ้น)
 */
export function DesignPager({
  designs,
  currentId,
  onGo,
  onCopies,
}: {
  designs: Design[];
  currentId: string | null;
  onGo: (id: string) => void;
  onCopies: (id: string, copies: number) => void;
}) {
  const i = designs.findIndex((d) => d.id === currentId);
  const d = i >= 0 ? designs[i] : null;
  if (!d) return null;
  const many = designs.length > 1;
  const sent = d.sentAt !== null;
  return (
    <div className={f.pager}>
      {many && (
        <div className={f.pagerNav}>
          <button type="button" onClick={() => onGo(designs[i - 1].id)} disabled={i === 0} aria-label="แบบก่อนหน้า">
            ‹
          </button>
          <span aria-live="polite">
            แบบ {i + 1}/{designs.length}
            {!sent && <b className={f.pagerPending}> · ยังไม่ส่ง</b>}
          </span>
          <button type="button" onClick={() => onGo(designs[i + 1].id)} disabled={i === designs.length - 1} aria-label="แบบถัดไป">
            ›
          </button>
        </div>
      )}
      {!many && !sent && <b className={f.pagerPending}>ยังไม่ส่ง</b>}
      <div className={f.bigStepper} role="group" aria-label={`จำนวนแผ่นของแบบที่ ${i + 1}`}>
        <button type="button" onClick={() => onCopies(d.id, d.copies - 1)} disabled={d.copies <= 0 || !sent} aria-label="ลดจำนวน">
          –
        </button>
        <span aria-live="polite">{d.copies === 0 ? "ไม่ปริ้น" : `${d.copies} แผ่น`}</span>
        <button type="button" onClick={() => onCopies(d.id, d.copies + 1)} disabled={d.copies >= MAX_COPIES || !sent} aria-label="เพิ่มจำนวน">
          +
        </button>
      </div>
    </div>
  );
}
