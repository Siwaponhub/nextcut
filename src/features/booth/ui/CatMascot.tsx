import s from "../booth.module.css";

/**
 * แมวส้มลายสลิดนั่งมอง (มาสคอตธีมแมวส้ม · วาดเองทั้งหมด) · ธีมพาสเทลซ่อนด้วย CSS
 * mood: "hi" = โบกมือ (หน้าต้อนรับ) · "sleep" = หลับ (หมดเวลา/ปิดแล้ว) · "happy" = ตาปิดยิ้ม
 */
export function CatMascot({ mood = "hi", size = 96, animate = mood === "hi" }: { mood?: "hi" | "sleep" | "happy"; size?: number; animate?: boolean }) {
  const ink = "#4A2E1F";
  const fur = "#FF9A3D";
  const stripe = "#D9701F";
  const eyes =
    mood === "hi" ? (
      <g className={animate ? s.mascotEyes : undefined}>
        <ellipse cx="50" cy="44" rx="3.6" ry="4.6" fill={ink} />
        <ellipse cx="70" cy="44" rx="3.6" ry="4.6" fill={ink} />
        <circle cx="51.2" cy="42.4" r="1.2" fill="#fff" />
        <circle cx="71.2" cy="42.4" r="1.2" fill="#fff" />
      </g>
    ) : (
      <path d={mood === "sleep" ? "M45 45q5 3 10 0M65 45q5 3 10 0" : "M45 46q5-5 10 0M65 46q5-5 10 0"} stroke={ink} strokeWidth="2.6" fill="none" strokeLinecap="round" />
    );
  return (
    <svg className={`${s.mascot} ${mood === "happy" ? s.mascotBounce : ""}`} width={size} height={size} viewBox="0 0 120 120" aria-hidden="true">
      {/* หาง */}
      <g className={animate ? s.mascotTail : undefined}>
        <path d="M86 96c18 2 26-10 22-24-2-7-9-8-10-2 3 9-3 16-14 14z" fill={fur} stroke={ink} strokeWidth="3" strokeLinejoin="round" />
        <path d="M101 74l6 2M104 84l5 4" stroke={stripe} strokeWidth="3" strokeLinecap="round" />
      </g>
      {/* ตัว */}
      <path d="M36 104c-4-20 4-40 24-40s28 20 24 40z" fill={fur} stroke={ink} strokeWidth="3" strokeLinejoin="round" />
      <path d="M48 104c0-12 4-22 12-22s12 10 12 22z" fill="#FFF1DF" />
      <path d="M40 80l7 3M38 90l7 2M80 80l-7 3M82 90l-7 2" stroke={stripe} strokeWidth="3" strokeLinecap="round" />
      {/* หู */}
      <path d="M38 30l2-22 18 14zM82 30l-2-22-18 14z" fill={fur} stroke={ink} strokeWidth="3" strokeLinejoin="round" />
      <path d="M43 24l1-9 8 6zM77 24l-1-9-8 6z" fill="#FFB8C6" />
      {/* หัว */}
      <ellipse cx="60" cy="46" rx="27" ry="23" fill={fur} stroke={ink} strokeWidth="3" />
      <path d="M54 25l2 8M60 24v9M66 25l-2 8" stroke={stripe} strokeWidth="3" strokeLinecap="round" />
      <ellipse cx="60" cy="56" rx="12" ry="8" fill="#FFF1DF" />
      {eyes}
      <path d="M57 51h6l-3 3.4z" fill="#FF9BB0" stroke={ink} strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M60 54.4q-2 4-6 2.4M60 54.4q2 4 6 2.4" stroke={ink} strokeWidth="1.8" fill="none" strokeLinecap="round" />
      <circle cx="44" cy="54" r="3.4" fill="#FF9BB0" opacity=".55" />
      <circle cx="76" cy="54" r="3.4" fill="#FF9BB0" opacity=".55" />
      {/* หนวด */}
      <path d="M36 52l-10-2M36 56l-10 2M84 52l10-2M84 56l10 2" stroke={ink} strokeWidth="1.6" strokeLinecap="round" />
      {/* ขาหน้า + มือโบก */}
      {mood === "hi" ? (
        <path d="M88 62c6-6 12-12 10-18-1-4-6-4-8 0l-6 12" fill={fur} stroke={ink} strokeWidth="3" strokeLinejoin="round" />
      ) : (
        <ellipse cx="72" cy="102" rx="7" ry="4.5" fill={fur} stroke={ink} strokeWidth="3" />
      )}
      <ellipse cx="48" cy="102" rx="7" ry="4.5" fill={fur} stroke={ink} strokeWidth="3" />
      {mood === "sleep" && (
        <text x="92" y="28" fontSize="14" fontWeight="700" fill={ink} fontFamily="sans-serif">
          z
        </text>
      )}
    </svg>
  );
}

/** รอยเท้าเดิน 3 ก้าว (ตัวโหลด) · ธีมพาสเทลแสดงเป็นจุดกระพริบ · ลดการเคลื่อนไหวได้ตามระบบ */
export function PawLoader({ label }: { label?: string }) {
  return (
    <span className={s.pawLoader} role={label ? "status" : undefined}>
      {[0, 1, 2].map((i) => (
        <svg key={i} viewBox="-10 -10 20 20" width="18" height="18" aria-hidden="true" style={{ animationDelay: `${i * 0.25}s` }}>
          <g fill="currentColor" transform={i % 2 ? "rotate(14)" : "rotate(-14)"}>
            <ellipse cx="0" cy="3" rx="5.2" ry="4.4" />
            <ellipse cx="-5.6" cy="-3.2" rx="2" ry="2.5" />
            <ellipse cx="-2" cy="-6.6" rx="2" ry="2.6" />
            <ellipse cx="2" cy="-6.6" rx="2" ry="2.6" />
            <ellipse cx="5.6" cy="-3.2" rx="2" ry="2.5" />
          </g>
        </svg>
      ))}
      {label && <span className={s.srOnly}>{label}</span>}
    </span>
  );
}
