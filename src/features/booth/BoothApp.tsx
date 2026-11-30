"use client";

import { useEffect, useState } from "react";
import { useBoothSession } from "./session";
import s from "./booth.module.css";

/** เวลาที่เหลือแบบ ม:วว (แสดงเฉพาะ session ที่ตั้งเวลา) */
function useRemaining(endsAt: number | null): string | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (endsAt === null) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [endsAt]);
  if (endsAt === null) return null;
  const sec = Math.max(0, Math.round((endsAt - now) / 1000));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

/**
 * แอปแต่งรูปฝั่งลูกค้า (ส่วน B) · ขั้น S0: โครงหน้าและการต่อสัญญากับ session
 * ตัวบอร์ด แพด ถาด ฯลฯ จะมาแทนกล่อง placeholder ใน S1–S8
 */
export default function BoothApp() {
  const session = useBoothSession();
  const remaining = useRemaining(session.endsAt);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  /** จำลองการเซฟรูป: ตรวจสิทธิ์ก่อน แล้วแจ้ง session (ของจริงคือส่งออก PNG ใน S8) */
  const save = async () => {
    setSaving(true);
    try {
      if (!(await session.authorizeExport())) return;
      setDirty(false);
      session.reportSaved();
    } finally {
      setSaving(false);
    }
  };

  const markEdited = () => {
    setDirty(true);
    session.reportDirty(true);
  };

  if (session.state === "ended") {
    return (
      <main className={s.page}>
        <div className={s.endCard}>
          <h1 className={s.title}>ขอบคุณที่ใช้บริการ</h1>
          <p className={s.sub}>session นี้จบแล้ว ส่งรูปที่เซฟไว้ให้พนักงานเพื่อพิมพ์ได้เลย</p>
        </div>
      </main>
    );
  }

  return (
    <main className={s.page}>
      <header className={s.top}>
        <span className={s.badge}>{session.label}</span>
        <span className={s.spacer} />
        {remaining && <span className={s.badge}>เหลือ {remaining}</span>}
      </header>

      <section className={s.stage} aria-label="บอร์ดแต่งรูป">
        <div className={s.board}>
          <p className={s.boardText}>บอร์ด 4×6 นิ้ว</p>
          <p className={s.sub}>กำลังสร้าง (S1–S8)</p>
        </div>
      </section>

      <div className={s.actions}>
        <button type="button" className={s.btn} onClick={markEdited}>
          จำลองการแก้งาน
        </button>
        <button type="button" className={`${s.btn} ${s.primary}`} onClick={save} disabled={saving}>
          {saving ? "กำลังเซฟ…" : dirty ? "เซฟรูป (มีงานค้าง)" : "เซฟรูป"}
        </button>
      </div>

      {session.state === "closing" && (
        <div className={s.scrim} role="alertdialog" aria-modal="true" aria-labelledby="closing-title">
          <div className={s.dialog}>
            <h2 id="closing-title" className={s.title}>
              ร้านกำลังจะปิด session
            </h2>
            <p className={s.sub}>กรุณาบันทึกรูปภาพก่อน ถ้าไม่บันทึก งานที่ยังไม่ได้เซฟจะหายไป</p>
            <button type="button" className={`${s.btn} ${s.primary}`} onClick={save} disabled={saving} autoFocus>
              บันทึกรูปเลย
            </button>
            <button type="button" className={s.btn} onClick={session.finish}>
              ไม่บันทึก จบเลย
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
