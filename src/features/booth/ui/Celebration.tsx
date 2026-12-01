"use client";

import { useMemo } from "react";
import { prefersReducedMotion } from "../canvas/motion";
import s from "../booth.module.css";

/**
 * โปรยฉลองตอนเซฟสำเร็จ (ข้อ 26): รอยเท้าแมว (ธีมแมว) / หัวใจ (พาสเทล) ลอยขึ้นแล้วจางหาย ~1.2 วิ
 * ไม่รับการแตะ · ลดการเคลื่อนไหว = ไม่แสดง · เปลี่ยน key เพื่อเล่นใหม่
 */
export function Celebration() {
  const bits = useMemo(
    () =>
      Array.from({ length: 16 }, (_, i) => ({
        left: 6 + ((i * 37) % 88),
        delay: (i % 6) * 0.06,
        rot: ((i * 53) % 60) - 30,
        size: 18 + ((i * 7) % 14),
        drift: ((i * 29) % 40) - 20,
      })),
    [],
  );
  if (prefersReducedMotion()) return null;
  return (
    <div className={s.celebrate} aria-hidden="true">
      {bits.map((b, i) => (
        <span
          key={i}
          className={s.confetti}
          style={{ left: `${b.left}%`, animationDelay: `${b.delay}s`, width: b.size, height: b.size, ["--rot" as string]: `${b.rot}deg`, ["--drift" as string]: `${b.drift}px` }}
        >
          <svg viewBox="-10 -10 20 20" className={s.confettiPaw}>
            <g fill="currentColor">
              <ellipse cx="0" cy="3" rx="5.2" ry="4.4" />
              <ellipse cx="-5.6" cy="-3.2" rx="2" ry="2.5" />
              <ellipse cx="-2" cy="-6.6" rx="2" ry="2.6" />
              <ellipse cx="2" cy="-6.6" rx="2" ry="2.6" />
              <ellipse cx="5.6" cy="-3.2" rx="2" ry="2.5" />
            </g>
          </svg>
          <svg viewBox="0 0 100 100" className={s.confettiHeart}>
            <path d="M50 88C8 56 18 16 50 38 82 16 92 56 50 88Z" fill="currentColor" />
          </svg>
        </span>
      ))}
    </div>
  );
}
