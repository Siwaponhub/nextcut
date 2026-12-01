"use client";

import { MAX_COPIES, type Design } from "../model/designs";
import f from "./flow.module.css";

/**
 * รูปของฉัน (ข้อ 29): รูปย่อทุกแบบที่ทำเสร็จ + จำนวนแผ่นที่อยากปริ้น [– n +] (0 = ไม่ปริ้น)
 * แตะรูปย่อ = ดูแบบนั้น (แก้ต่อได้ด้วยปุ่ม "แต่งต่อ")
 */
export function MyDesigns({
  designs,
  currentId,
  onOpen,
  onCopies,
}: {
  designs: Design[];
  currentId: string | null;
  onOpen: (id: string) => void;
  onCopies: (id: string, copies: number) => void;
}) {
  if (!designs.length) return null;
  return (
    <ul className={f.myDesigns} aria-label="รูปของฉัน">
      {designs.map((d, i) => (
        <li key={d.id} className={f.myDesign} data-current={d.id === currentId || undefined} data-off={d.copies === 0 || undefined}>
          <button type="button" className={f.myThumb} onClick={() => onOpen(d.id)} aria-label={`ดูแบบที่ ${i + 1}`} aria-pressed={d.id === currentId}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {d.thumb ? <img src={d.thumb} alt="" /> : <span>{i + 1}</span>}
            {d.sentAt === null && <span className={f.myPending}>ยังไม่ส่ง</span>}
          </button>
          <div className={f.stepper} role="group" aria-label={`จำนวนแผ่นของแบบที่ ${i + 1}`}>
            <button type="button" onClick={() => onCopies(d.id, d.copies - 1)} disabled={d.copies <= 0 || d.sentAt === null} aria-label="ลดจำนวน">
              –
            </button>
            <span aria-live="polite">{d.copies === 0 ? "ไม่ปริ้น" : `${d.copies} แผ่น`}</span>
            <button type="button" onClick={() => onCopies(d.id, d.copies + 1)} disabled={d.copies >= MAX_COPIES || d.sentAt === null} aria-label="เพิ่มจำนวน">
              +
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}
