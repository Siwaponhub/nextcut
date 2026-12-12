"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { isFirebaseConfigured } from "@/lib/firebase/config";
import { checkDevice, describeError, registerDevice, setupShop, type DeviceStatus } from "@/features/access/repo";
import { ImportPanel } from "./ImportPanel";
import { LibraryPage } from "./LibraryPage";
import { SessionsPage } from "./SessionsPage";
import { MoneyPage } from "../money/MoneyPage";
import type { SessionRecord } from "@/features/access/model";
import { demoSessions } from "./demoSessions";
import { CatMascot } from "@/features/booth/ui/CatMascot";
import s from "./admin.module.css";

/**
 * หลังร้าน `/admin`: ไม่มีบัญชีพนักงาน เครื่องของร้านกรอกรหัสร้านครั้งเดียวต่อเครื่อง
 * (Firebase Anonymous Auth จำเครื่อง + กฎ Firestore ตรวจว่ารหัสตรงกับรหัสร้านปัจจุบัน)
 */
export default function AdminApp() {
  const [status, setStatus] = useState<DeviceStatus | "loading">("loading");
  const [error, setError] = useState<string | null>(null);

  const check = useCallback(async () => {
    setError(null);
    try {
      setStatus((await checkDevice()).status);
    } catch (e) {
      setError(describeError(e));
    }
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured) return;
    // ตรวจเครื่องครั้งแรกหลังเปิดหน้า (เรียก Firebase แล้วค่อยตั้ง state)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void check();
  }, [check]);

  // ตอนพัฒนา: ดูหน้านำเข้าโดยไม่ต้องลงทะเบียนเครื่อง (/admin?preview=import) · การนำเข้าจริงยังต้องผ่านกฎ Firestore
  if (process.env.NODE_ENV === "development" && new URLSearchParams(window.location.search).get("preview") === "import") {
    return (
      <div className={s.page}>
        <ImportPanel type="sticker" existing={[]} onClose={() => window.history.back()} />
      </div>
    );
  }
  // ตอนพัฒนา: ดูหน้าคลังโดยไม่ต้องลงทะเบียนเครื่อง (/admin?preview=library) · อ่านได้ แต่แก้ไม่ได้ตามกฎ Firestore
  if (process.env.NODE_ENV === "development" && new URLSearchParams(window.location.search).get("preview") === "library") return <LibraryPage />;
  // ตอนพัฒนา: ดูหน้า Session ด้วยข้อมูลจำลอง (/admin?preview=sessions)
  if (process.env.NODE_ENV === "development" && new URLSearchParams(window.location.search).get("preview") === "sessions")
    return <AdminShell onLockedOut={() => undefined} demo={demoSessions()} />;

  if (!isFirebaseConfigured) {
    return (
      <main className={s.center}>
        <div className={s.card}>
          <h1 className={s.h1}>ยังไม่ได้ตั้งค่า Firebase</h1>
          <p className={s.muted}>ใส่ค่า NEXT_PUBLIC_FIREBASE_* ใน .env.local หรือใน Vercel ก่อน</p>
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className={s.center}>
        <div className={s.card}>
          <h1 className={s.h1}>เปิดหลังร้านไม่ได้</h1>
          <p className={s.error}>{error}</p>
          <button type="button" className={`${s.btn} ${s.primary}`} onClick={check}>
            ลองอีกครั้ง
          </button>
        </div>
      </main>
    );
  }

  if (status === "loading") return <main className={s.center}>กำลังตรวจเครื่อง…</main>;
  if (status === "ready") return <AdminShell onLockedOut={() => setStatus("needs-passcode")} />;
  return <PasscodeForm setup={status === "needs-setup"} onDone={() => setStatus("ready")} />;
}

/** หลังร้านหลังกรอกรหัสแล้ว: แท็บ session ลูกค้า / คลังของแต่ง */
function AdminShell({ onLockedOut, demo }: { onLockedOut: () => void; demo?: SessionRecord[] }) {
  const [tab, setTab] = useState<"sessions" | "library" | "money">("sessions");
  return (
    <>
      <nav className={s.adminNav} aria-label="เมนูหลังร้าน">
        <button type="button" aria-pressed={tab === "sessions"} onClick={() => setTab("sessions")}>
          Session ลูกค้า
        </button>
        <button type="button" aria-pressed={tab === "library"} onClick={() => setTab("library")}>
          คลังของแต่ง
        </button>
        <button type="button" aria-pressed={tab === "money"} onClick={() => setTab("money")}>
          การเงิน
        </button>
      </nav>
      {tab === "sessions" ? <SessionsPage onLockedOut={onLockedOut} demo={demo} /> : tab === "library" ? <LibraryPage /> : <MoneyPage />}
    </>
  );
}

/** ตั้งรหัสร้านครั้งแรก หรือกรอกรหัสร้านเพื่อลงทะเบียนเครื่องนี้ */
function PasscodeForm({ setup, onDone }: { setup: boolean; onDone: () => void }) {
  const [code, setCode] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (code.length < 8) return setError("รหัสร้านต้องยาวอย่างน้อย 8 ตัวอักษร");
    if (setup && code !== confirm) return setError("รหัสสองช่องไม่ตรงกัน");
    setBusy(true);
    try {
      if (setup) await setupShop(code);
      else await registerDevice(code);
      onDone();
    } catch (err) {
      const c = (err as { code?: string }).code;
      setError(!setup && c === "permission-denied" ? "รหัสร้านไม่ถูกต้อง" : describeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className={s.center}>
      <form className={s.card} onSubmit={submit}>
        <span className={s.cardMascot}>
          <CatMascot mood="hi" size={72} />
        </span>
        <h1 className={s.h1}>{setup ? "ตั้งรหัสร้าน" : "กรอกรหัสร้าน"}</h1>
        <p className={s.muted}>
          {setup
            ? "ตั้งครั้งเดียว ใช้ให้เครื่องของร้านเข้าหน้าหลังร้าน (ลูกค้าไม่ต้องใช้) อย่างน้อย 8 ตัว ยิ่งยาวยิ่งดี"
            : "กรอกครั้งเดียวต่อเครื่อง หลังจากนั้นเครื่องนี้เปิดหลังร้านได้เลย"}
        </p>
        <label className={s.field}>
          รหัสร้าน
          <input type="password" autoComplete={setup ? "new-password" : "current-password"} value={code} onChange={(e) => setCode(e.target.value)} autoFocus required />
        </label>
        {setup && (
          <label className={s.field}>
            ยืนยันรหัสอีกครั้ง
            <input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
          </label>
        )}
        {error && <p className={s.error} role="alert">{error}</p>}
        <button type="submit" className={`${s.btn} ${s.primary}`} disabled={busy}>
          {busy ? "กำลังบันทึก…" : setup ? "ตั้งรหัสและเข้าหลังร้าน" : "เข้าหลังร้าน"}
        </button>
      </form>
    </main>
  );
}
