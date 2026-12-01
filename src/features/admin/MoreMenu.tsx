"use client";

import { useRef, useState, type ReactNode } from "react";
import s from "./admin.module.css";

/**
 * เมนู ⋯ (คำสั่งที่ใช้ไม่บ่อย) · ตอนเปิดวัดตำแหน่งแล้วเลือกเปิดไปทางที่ไม่ล้นจอ
 * ปุ่มอยู่ฝั่งซ้ายของจอ = เมนูชิดซ้ายของปุ่ม (กางไปทางขวา) · ฝั่งขวา = ชิดขวา (กางไปทางซ้าย)
 * แตะนอกเมนูหรือเลือกคำสั่งแล้วปิดเอง
 */
export function MoreMenu({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const [align, setAlign] = useState<"left" | "right">("left");

  const onToggle = () => {
    const el = ref.current;
    if (!el?.open) return;
    const r = el.getBoundingClientRect();
    const menuW = Math.min(220, window.innerWidth - 16);
    setAlign(r.left + menuW > window.innerWidth - 8 ? "right" : "left");
    // ปิดเมื่อแตะนอกเมนู
    const close = (e: PointerEvent) => {
      if (!el.contains(e.target as Node)) {
        el.open = false;
        document.removeEventListener("pointerdown", close);
      }
    };
    document.addEventListener("pointerdown", close);
  };

  return (
    <details ref={ref} className={s.more} onToggle={onToggle}>
      <summary className={`${s.btn} ${s.sm}`} aria-label={label}>
        ⋯
      </summary>
      <div
        className={s.moreMenu}
        data-align={align}
        onClick={(e) => {
          // เลือกคำสั่งแล้วปิดเมนู
          if ((e.target as HTMLElement).closest("button") && ref.current) ref.current.open = false;
        }}
      >
        {children}
      </div>
    </details>
  );
}
