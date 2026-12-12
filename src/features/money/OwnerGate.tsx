"use client";

import { useState, type FormEvent } from "react";
import { describeError, setupOwner, unlockOwner, type OwnerStatus } from "./repo";
import s from "../admin/admin.module.css";

/** ตั้ง PIN เจ้าของครั้งแรก หรือกรอก PIN เพื่อปลดล็อกการเงินบนเครื่องนี้ */
export function OwnerGate({ status, onDone }: { status: Exclude<OwnerStatus, "ready">; onDone: () => void }) {
  const setup = status === "needs-setup";
  const [pin, setPin] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (pin.length < 6) return setError("PIN ต้องยาวอย่างน้อย 6 ตัว");
    if (setup && pin !== again) return setError("PIN สองช่องไม่ตรงกัน");
    setBusy(true);
    try {
      if (setup) await setupOwner(pin);
      else await unlockOwner(pin);
      onDone();
    } catch (err) {
      const c = (err as { code?: string }).code;
      setError(!setup && c === "permission-denied" ? "PIN ไม่ถูกต้อง" : describeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className={s.card} onSubmit={submit} style={{ alignSelf: "center" }}>
      <h2 className={s.h2}>{setup ? "ตั้ง PIN เจ้าของ" : "🔒 ใส่ PIN เจ้าของ"}</h2>
      <p className={s.muted}>
        {setup
          ? "ใช้ล็อกส่วนต้นทุน ค่าใช้จ่าย และกำไร (พนักงานยังบันทึกขายและดูของเหลือได้) ตั้งครั้งเดียว อย่างน้อย 6 ตัว"
          : "กรอกครั้งเดียวต่อเครื่อง เครื่องนี้จะเห็นต้นทุนและกำไรจนกว่าจะกดล็อก"}
      </p>
      <label className={s.field}>
        PIN
        <input type="password" inputMode="text" autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value)} autoFocus required />
      </label>
      {setup && (
        <label className={s.field}>
          ยืนยัน PIN อีกครั้ง
          <input type="password" autoComplete="off" value={again} onChange={(e) => setAgain(e.target.value)} required />
        </label>
      )}
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
      <button type="submit" className={`${s.btn} ${s.primary}`} disabled={busy}>
        {busy ? "กำลังตรวจ…" : setup ? "ตั้ง PIN" : "ปลดล็อก"}
      </button>
    </form>
  );
}
