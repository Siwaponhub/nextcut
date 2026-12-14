"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ensureDeviceUser } from "@/lib/firebase/client";
import { BoothSessionContext, type BoothSession } from "@/features/booth/session";
import { sessionAccess, type DenyReason, type SessionRecord } from "./model";
import {
  claimSession,
  setPrintCopies,
  submitPrint,
  describeError,
  fetchSession,
  finishSession,
  reportActivity,
  reportSaved,
  subscribeSession,
} from "./repo";
import { Welcome } from "./Welcome";
import s from "@/features/booth/booth.module.css";
import { CatMascot, PawLoader } from "@/features/booth/ui/CatMascot";

/** ส่งสถานะงานค้างไปหลังร้านไม่ถี่กว่านี้ (ระหว่างที่ลูกค้าแต่งต่อเนื่อง) */
const ACTIVITY_EVERY_MS = 60_000;

const DENIED: Record<DenyReason, { title: string; sub: string; retry: boolean }> = {
  "not-found": { title: "ไม่พบ session นี้", sub: "สแกน QR ใหม่อีกครั้ง หรือติดต่อผู้ดูแล", retry: true },
  "not-open": { title: "กรุณาติดต่อผู้ดูแลให้เปิด session", sub: "เมื่อพนักงานเปิดแล้ว หน้านี้จะเข้าแอปให้เอง", retry: true },
  "claimed-by-other": {
    title: "QR นี้ถูกใช้กับอีกเครื่องแล้ว",
    sub: "หนึ่ง QR ใช้ได้เครื่องเดียว ถ้าเป็นเครื่องเดิมแต่เปลี่ยนแอปที่เปิด ให้พนักงานกด \"ให้สแกนใหม่\" แล้วกดลองอีกครั้ง",
    retry: true,
  },
  ended: { title: "session นี้จบแล้ว", sub: "ติดต่อผู้ดูแลถ้าต้องการแต่งรูปเพิ่ม", retry: false },
  cancelled: { title: "QR นี้ใช้ไม่ได้แล้ว", sub: "กรุณาติดต่อผู้ดูแล", retry: false },
};

function Screen({ title, sub, action, loading, mood = "sleep" }: { title: string; sub?: string; action?: ReactNode; loading?: boolean; mood?: "hi" | "sleep" | "happy" }) {
  return (
    <main className={s.page}>
      <div className={s.endCard}>
        {loading ? <PawLoader label={title} /> : <CatMascot mood={mood} />}
        <h1 className={s.title}>{title}</h1>
        {sub && <p className={s.sub}>{sub}</p>}
        {action}
      </div>
    </main>
  );
}

/** เวลาปัจจุบันที่เดินทุกวินาที เฉพาะตอน session ตั้งเวลาไว้ */
function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [active]);
  return now;
}

/**
 * ส่วน A ฝั่งลูกค้า: ตรวจ token จาก QR, ผูกมือถือเครื่องแรก, ฟังสถานะแบบ realtime
 * แล้วส่ง BoothSession ให้แอปแต่งรูป (ส่วน B) ผ่าน context
 */
export function SessionGate({ token, children }: { token: string; children: ReactNode }) {
  const [uid, setUid] = useState<string | null>(null);
  const [record, setRecord] = useState<SessionRecord | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const claiming = useRef(false);

  // 1) ระบุเครื่อง + อ่านจาก server ครั้งแรก + ฟัง realtime
  useEffect(() => {
    let unsub: (() => void) | undefined;
    let alive = true;
    (async () => {
      try {
        const user = await ensureDeviceUser();
        if (!alive) return;
        setUid(user.uid);
        const first = await fetchSession(token);
        if (!alive) return;
        setRecord(first);
        setError(null);
        unsub = subscribeSession(
          token,
          (rec) => alive && setRecord(rec),
          (msg) => alive && setError(msg),
        );
      } catch (e) {
        if (alive) setError(describeError(e));
      }
    })();
    return () => {
      alive = false;
      unsub?.();
    };
  }, [token, attempt]);

  // กลับมาที่แท็บ (มือถือพักแท็บไว้) → อ่านสถานะล่าสุดจาก server เผื่อ realtime หลุดระหว่างพัก
  useEffect(() => {
    if (!uid) return;
    const onShow = () => {
      if (document.visibilityState !== "visible") return;
      fetchSession(token)
        .then((rec) => setRecord(rec))
        .catch(() => {});
    };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [token, uid]);

  const timed = !!record && record.durationMin !== null && record.claimedAt !== undefined;
  const now = useNow(timed);
  const access = uid && record !== undefined ? sessionAccess(record, uid, now) : null;

  // 2) เปิดแล้วและยังไม่มีใครจอง → จองให้เครื่องนี้ "เมื่อลูกค้ากดเริ่ม" เท่านั้น
  //    ไม่จองตอนโหลดหน้า เพราะ iPhone มักเปิดลิงก์จากกล้อง/LINE ในหน้าต่างพรีวิวก่อน แล้วค่อยย้ายไป Safari
  //    ซึ่งเป็นคนละที่เก็บข้อมูล (uid ไม่เหมือนกัน) ถ้าจองตั้งแต่พรีวิว Safari จะเข้าไม่ได้
  const [claimBusy, setClaimBusy] = useState(false);
  const claim = async (guestName: string) => {
    if (!uid || claiming.current) return;
    claiming.current = true;
    setClaimBusy(true);
    try {
      const ok = await claimSession(token, uid, guestName);
      // อ่านผลจาก server ทันที ไม่รอ realtime (จองสำเร็จ → เข้าแต่ง · โดนจองไปก่อน → แจ้งว่าใช้กับเครื่องอื่นแล้ว)
      const rec = await fetchSession(token);
      setRecord(rec);
      // กฎปฏิเสธทั้งที่ยังไม่มีใครจอง (เช่นกฎที่ Publish ไว้ไม่ตรงกับแอป): ถ้าไม่แจ้ง จะวนกลับหน้ากรอกชื่อเงียบ ๆ
      if (!ok && sessionAccess(rec, uid, Date.now()).kind === "claim") {
        console.warn("claimSession: permission-denied ทั้งที่ session ยังว่าง · ตรวจ firestore.rules ที่ Publish ไว้");
        setError("เริ่มไม่สำเร็จ ระบบไม่ยอมให้จองเครื่องนี้ กรุณาเรียกพนักงาน");
      }
    } catch (e) {
      setError(describeError(e));
    } finally {
      claiming.current = false;
      setClaimBusy(false);
    }
  };

  // 3) รายงานงานค้าง/การเซฟไปหลังร้าน
  const dirtyRef = useRef(false);
  const lastSentRef = useRef(0);
  const savesRef = useRef(0);
  useEffect(() => {
    if (record?.activity) savesRef.current = Math.max(savesRef.current, record.activity.saves);
  }, [record?.activity]);

  const state = access?.kind === "ok" ? access.state : null;
  const endsAt = access?.kind === "ok" ? access.endsAt : null;
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const reportDirty = useCallback(
    (dirty: boolean) => {
      const t = Date.now();
      if (dirty === dirtyRef.current && (!dirty || t - lastSentRef.current < ACTIVITY_EVERY_MS)) return;
      dirtyRef.current = dirty;
      lastSentRef.current = t;
      reportActivity(token, dirty, savesRef.current).catch((e) => console.warn("reportActivity", e));
    },
    [token],
  );

  const session = useMemo<BoothSession | null>(() => {
    if (!state || !record) return null;
    return {
      label: record.label,
      guestName: record.guestName,
      endsAt,
      state,
      packId: null,
      storageKey: token,
      authorizeExport: async () => {
        if (!uid) return false;
        try {
          const a = sessionAccess(await fetchSession(token), uid, Date.now());
          return a.kind === "ok" && a.state !== "ended";
        } catch {
          // ออฟไลน์: เชื่อสถานะล่าสุดที่รู้ (ส่งออกทำในเครื่อง ไม่ต้องใช้เน็ต)
          return stateRef.current !== "ended";
        }
      },
      reportDirty,
      reportSaved: () => {
        savesRef.current += 1;
        dirtyRef.current = false;
        lastSentRef.current = Date.now();
        reportSaved(token, savesRef.current, stateRef.current === "closing").catch((e) => console.warn("reportSaved", e));
      },
      finish: () => {
        finishSession(token).catch((e) => setError(describeError(e)));
      },
      plan: record.plan,
      designsDone: record.designsDone,
      submitDesign: async (d) => {
        await submitPrint(token, d);
        savesRef.current += 1;
        dirtyRef.current = false;
        lastSentRef.current = Date.now();
      },
      setCopies: (id, copies, totals) => setPrintCopies(token, id, copies, totals),
    };
  }, [state, endsAt, record, uid, token, reportDirty]);

  if (error) {
    return (
      <Screen
        title="เชื่อมต่อไม่สำเร็จ"
        sub={error}
        action={
          <button type="button" className={`${s.btn} ${s.primary}`} onClick={() => setAttempt((n) => n + 1)}>
            ลองอีกครั้ง
          </button>
        }
      />
    );
  }
  if (!access) return <Screen title="กำลังตรวจสอบ session…" loading />;
  if (access.kind === "claim") return <Welcome label={record?.label ?? ""} busy={claimBusy} onStart={claim} />;
  if (access.kind === "denied") {
    const d = DENIED[access.reason];
    return (
      <Screen
        title={d.title}
        sub={d.sub}
        action={
          d.retry && (
            <button type="button" className={s.btn} onClick={() => setAttempt((n) => n + 1)}>
              ลองอีกครั้ง
            </button>
          )
        }
      />
    );
  }
  return <BoothSessionContext.Provider value={session}>{children}</BoothSessionContext.Provider>;
}
