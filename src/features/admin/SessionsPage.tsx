"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  adminView,
  canCloseNow,
  formatClock,
  formatDuration,
  nextLabel,
  type AdminPhase,
  type SessionRecord,
} from "@/features/access/model";
import {
  cancelCloseRequest,
  cancelSession,
  changePasscode,
  closeSession,
  createSession,
  describeError,
  extendSession,
  forgetDevice,
  openSession,
  releaseDevice,
  requestClose,
  subscribeSessions,
} from "@/features/access/repo";
import { QrDialog } from "./QrDialog";
import s from "./admin.module.css";

/** เวลาปัจจุบันที่อัปเดตเอง (ใช้แสดง "เปิดมา N นาที" / เวลาที่เหลือ) */
function useNow(stepMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), stepMs);
    return () => window.clearInterval(t);
  }, [stepMs]);
  return now;
}

const PHASE: Record<AdminPhase, { text: string; tone: string }> = {
  pending: { text: "รอเปิด", tone: s.toneWait },
  "waiting-scan": { text: "เปิดแล้ว รอสแกน", tone: s.toneInfo },
  "in-use": { text: "กำลังแต่ง", tone: s.toneOk },
  closing: { text: "รอลูกค้าบันทึก", tone: s.toneWarn },
  expired: { text: "หมดเวลา", tone: s.toneMute },
  closed: { text: "ปิดแล้ว", tone: s.toneMute },
  cancelled: { text: "ยกเลิก", tone: s.toneMute },
};

/** ข้อความสถานะงานของลูกค้า */
function activityText(x: SessionRecord, now: number): string {
  const v = adminView(x, now);
  if (v.phase === "pending") return "ยังไม่เปิด เก็บเงินแล้วกดเปิด";
  if (v.phase === "waiting-scan") return "ยังไม่มีใครสแกน";
  if (v.phase === "cancelled") return "ยกเลิกก่อนเปิด";
  if (v.phase === "closed") return x.closedBy === "customer" ? `ลูกค้าปิดเอง · เซฟ ${x.activity?.saves ?? 0} ครั้ง` : `ปิดโดยร้าน · เซฟ ${x.activity?.saves ?? 0} ครั้ง`;
  if (v.phase === "closing") return "แจ้งลูกค้าให้บันทึกแล้ว รอเซฟ";
  const a = x.activity;
  const parts = [a?.dirty ? "ยังไม่ได้เซฟ" : a && a.saves > 0 ? `เซฟแล้ว ${a.saves} ครั้ง` : "เริ่มแต่ง"];
  if (v.idleMin !== null) parts.push(`ไม่มีการใช้งาน ${v.idleMin} นาที`);
  return parts.join(" · ");
}

function timeText(x: SessionRecord, now: number): string {
  const v = adminView(x, now);
  if (!v.live) return x.closedAt ? `ปิด ${new Date(x.closedAt).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" })}` : "";
  if (v.endsAt !== null) return now < v.endsAt ? `เหลือ ${formatClock(v.endsAt - now)}` : "หมดเวลาแล้ว";
  const since = x.openedAt ?? x.createdAt;
  return x.status === "pending" ? `สร้าง ${formatDuration(now - since)}ก่อน` : `เปิดมา ${formatDuration(now - since)}`;
}

function startOfToday(now: number): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

type Busy = Record<string, boolean>;

export function SessionsPage({ onLockedOut }: { onLockedOut: () => void }) {
  const now = useNow(15_000);
  const [list, setList] = useState<SessionRecord[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState<null | { open: boolean }>(null);
  const [qrToken, setQrToken] = useState<string | null>(null);
  const [closeAsk, setCloseAsk] = useState<SessionRecord[] | null>(null);
  const [busy, setBusy] = useState<Busy>({});
  const [showClosed, setShowClosed] = useState(false);
  const [settings, setSettings] = useState(false);

  useEffect(
    () =>
      subscribeSessions(
        (l) => {
          setList(l);
          setError(null);
        },
        (msg, code) => (code === "permission-denied" ? onLockedOut() : setError(msg)),
      ),
    [onLockedOut],
  );

  const live = useMemo(() => (list ?? []).filter((x) => x.status === "pending" || x.status === "open"), [list]);
  const doneToday = useMemo(
    () => (list ?? []).filter((x) => (x.status === "closed" || x.status === "cancelled") && (x.closedAt ?? x.createdAt) >= startOfToday(now)),
    [list, now],
  );
  const savesToday = useMemo(
    () => (list ?? []).filter((x) => x.createdAt >= startOfToday(now)).reduce((n, x) => n + (x.activity?.saves ?? 0), 0),
    [list, now],
  );
  const qrSession = list?.find((x) => x.token === qrToken) ?? null;

  /** รันคำสั่ง Firestore พร้อมกันปุ่มกดซ้ำ และแสดง error */
  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy((b) => ({ ...b, [key]: true }));
    try {
      await fn();
    } catch (e) {
      setError(describeError(e));
    } finally {
      setBusy((b) => ({ ...b, [key]: false }));
    }
  };

  /** กดปิด: ไม่มีงานค้าง → ปิดเลย · มีงานค้าง → ถามก่อน */
  const close = (targets: SessionRecord[]) => {
    const now2 = Date.now();
    const quick = targets.filter((x) => x.status === "pending" || canCloseNow(x) || adminView(x, now2).phase === "expired");
    const dirty = targets.filter((x) => x.status === "open" && !quick.includes(x));
    void run("close-many", async () => {
      await Promise.all(quick.map((x) => (x.status === "pending" ? cancelSession(x.token) : closeSession(x.token))));
    });
    if (dirty.length) setCloseAsk(dirty);
  };

  return (
    <div className={s.page}>
      <header className={s.header}>
        <h1 className={s.h1}>Session ลูกค้า</h1>
        <span className={s.grow} />
        <Link className={s.linkBtn} href="/">
          ไปหน้าพิมพ์ (NextCut)
        </Link>
        <button type="button" className={s.iconBtn} aria-label="ตั้งค่าเครื่องนี้" onClick={() => setSettings(true)}>
          ⚙
        </button>
      </header>

      <div className={s.createRow}>
        <button type="button" className={`${s.btn} ${s.primary} ${s.big}`} onClick={() => setCreating({ open: true })}>
          + สร้างและเปิดเลย
        </button>
        <button type="button" className={s.btn} onClick={() => setCreating({ open: false })}>
          สร้าง (ยังไม่เปิด)
        </button>
      </div>

      <div className={s.stats}>
        <div className={s.stat}>
          <span>เปิดอยู่</span>
          <b>{live.filter((x) => x.status === "open").length}</b>
        </div>
        <div className={s.stat}>
          <span>รอเปิด</span>
          <b>{live.filter((x) => x.status === "pending").length}</b>
        </div>
        <div className={s.stat}>
          <span>ปิดแล้ววันนี้</span>
          <b>{doneToday.length}</b>
        </div>
        <div className={s.stat}>
          <span>เซฟรูปวันนี้</span>
          <b>{savesToday}</b>
        </div>
      </div>

      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}

      {list === null ? (
        <p className={s.muted}>กำลังโหลด…</p>
      ) : live.length === 0 ? (
        <div className={s.empty}>ยังไม่มี session ที่เปิดอยู่ · เก็บเงินลูกค้าแล้วกด &quot;สร้างและเปิดเลย&quot;</div>
      ) : (
        <ul className={s.list}>
          {live.map((x) => {
            const v = adminView(x, now);
            const ph = PHASE[v.phase];
            const k = (a: string) => `${a}-${x.token}`;
            return (
              <li key={x.token} className={s.item}>
                <div className={s.itemHead}>
                  <span className={s.label}>{x.label}</span>
                  <span className={`${s.pill} ${ph.tone}`}>{ph.text}</span>
                  {v.stale && <span className={`${s.pill} ${s.toneDanger}`}>เปิดนานผิดปกติ</span>}
                </div>
                <div className={s.itemInfo}>
                  <span>{activityText(x, now)}</span>
                  <span className={s.time}>{timeText(x, now)}</span>
                </div>
                <div className={s.itemActions}>
                  {x.status === "pending" ? (
                    <>
                      <button type="button" className={`${s.btn} ${s.primary} ${s.sm}`} disabled={busy[k("open")]} onClick={() => run(k("open"), () => openSession(x.token))}>
                        เปิด session
                      </button>
                      <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setQrToken(x.token)}>
                        QR
                      </button>
                      <button type="button" className={`${s.btn} ${s.sm}`} disabled={busy[k("cancel")]} onClick={() => run(k("cancel"), () => cancelSession(x.token))}>
                        ยกเลิก
                      </button>
                    </>
                  ) : (
                    <>
                      <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setQrToken(x.token)}>
                        QR
                      </button>
                      {x.claimedBy !== undefined && (
                        <button
                          type="button"
                          className={`${s.btn} ${s.sm}`}
                          disabled={busy[k("rel")]}
                          onClick={() => {
                            if (window.confirm(`ให้ ${x.label} สแกนใหม่? เครื่องเดิมจะต้องกด "เริ่มแต่งรูป" ใหม่ งานที่ยังไม่ได้เซฟบนเครื่องเดิมไม่ย้ายตามมา`))
                              void run(k("rel"), () => releaseDevice(x.token));
                          }}
                        >
                          ให้สแกนใหม่
                        </button>
                      )}
                      {x.durationMin !== null && (
                        <button type="button" className={`${s.btn} ${s.sm}`} disabled={busy[k("ext")]} onClick={() => run(k("ext"), () => extendSession(x.token, 15))}>
                          +15 นาที
                        </button>
                      )}
                      {v.phase === "closing" ? (
                        <>
                          <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => run(k("uncl"), () => cancelCloseRequest(x.token))}>
                            ยกเลิกคำขอ
                          </button>
                          <button type="button" className={`${s.btn} ${s.danger} ${s.sm}`} disabled={busy[k("close")]} onClick={() => run(k("close"), () => closeSession(x.token))}>
                            ปิดทันที
                          </button>
                        </>
                      ) : (
                        <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => close([x])}>
                          ปิด
                        </button>
                      )}
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className={s.footRow}>
        <button type="button" className={s.textBtn} onClick={() => setShowClosed((v) => !v)} aria-expanded={showClosed}>
          ปิดแล้ววันนี้ {doneToday.length} {showClosed ? "▴" : "▾"}
        </button>
        <span className={s.grow} />
        {live.length > 0 && (
          <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => close(live)}>
            ปิดทั้งหมด (ตอนปิดร้าน)
          </button>
        )}
      </div>
      {showClosed && (
        <ul className={s.closedList}>
          {doneToday.map((x) => (
            <li key={x.token}>
              <span className={s.label}>{x.label}</span>
              <span className={s.muted}>{activityText(x, now)}</span>
              <span className={s.time}>{timeText(x, now)}</span>
            </li>
          ))}
        </ul>
      )}

      {creating && (
        <CreateDialog
          open={creating.open}
          defaultLabel={nextLabel((list ?? []).filter((x) => x.createdAt >= startOfToday(now)))}
          onClose={() => setCreating(null)}
          onCreate={async (label, durationMin) => {
            const token = await createSession({ label, durationMin, open: creating.open });
            setCreating(null);
            setQrToken(token);
          }}
        />
      )}

      {qrSession && <QrDialog session={qrSession} onClose={() => setQrToken(null)} />}

      {closeAsk && (
        <div className={s.scrim} role="alertdialog" aria-modal="true" aria-labelledby="ask-title">
          <div className={s.dialog}>
            <h2 id="ask-title" className={s.h2}>
              ลูกค้ายังมีรูปที่ยังไม่ได้บันทึก
            </h2>
            <p className={s.muted}>{closeAsk.map((x) => x.label).join(", ")}</p>
            <button
              type="button"
              className={`${s.btn} ${s.primary}`}
              autoFocus
              onClick={() => {
                const t = closeAsk;
                setCloseAsk(null);
                void run("ask", () => Promise.all(t.map((x) => requestClose(x.token))));
              }}
            >
              แจ้งให้ลูกค้าบันทึก
            </button>
            <button
              type="button"
              className={`${s.btn} ${s.danger}`}
              onClick={() => {
                const t = closeAsk;
                setCloseAsk(null);
                void run("ask", () => Promise.all(t.map((x) => closeSession(x.token))));
              }}
            >
              ปิดทันที (ลูกค้าไปแล้ว)
            </button>
            <button type="button" className={s.btn} onClick={() => setCloseAsk(null)}>
              ยังไม่ปิด
            </button>
          </div>
        </div>
      )}

      {settings && <SettingsDialog onClose={() => setSettings(false)} onForgot={onLockedOut} />}
    </div>
  );
}

const DURATIONS: { label: string; min: number | null }[] = [
  { label: "ไม่มีกำหนด", min: null },
  { label: "15 นาที", min: 15 },
  { label: "30 นาที", min: 30 },
  { label: "60 นาที", min: 60 },
];

function CreateDialog({
  open,
  defaultLabel,
  onClose,
  onCreate,
}: {
  open: boolean;
  defaultLabel: string;
  onClose: () => void;
  onCreate: (label: string, durationMin: number | null) => Promise<void>;
}) {
  const [label, setLabel] = useState(defaultLabel);
  const [dur, setDur] = useState<number | null>(null);
  const [custom, setCustom] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    let minutes = dur;
    if (custom.trim()) {
      const n = Number(custom);
      if (!Number.isInteger(n) || n < 1 || n > 600) return setError("กำหนดเองได้ 1–600 นาที");
      minutes = n;
    }
    if (!label.trim()) return setError("ใส่ชื่อคิว");
    setBusy(true);
    try {
      await onCreate(label, minutes);
    } catch (err) {
      setError(describeError(err));
      setBusy(false);
    }
  };

  return (
    <div className={s.scrim} role="dialog" aria-modal="true" aria-labelledby="create-title" onClick={onClose}>
      <form className={s.dialog} onSubmit={submit} onClick={(e) => e.stopPropagation()}>
        <h2 id="create-title" className={s.h2}>
          {open ? "สร้างและเปิด session" : "สร้าง session (ยังไม่เปิด)"}
        </h2>
        <label className={s.field}>
          ชื่อคิว
          <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={40} autoFocus />
        </label>
        <fieldset className={s.fieldset}>
          <legend>ระยะเวลา</legend>
          <div className={s.chips}>
            {DURATIONS.map((d) => (
              <button
                key={d.label}
                type="button"
                className={s.chip}
                aria-pressed={!custom && dur === d.min}
                onClick={() => {
                  setDur(d.min);
                  setCustom("");
                }}
              >
                {d.label}
              </button>
            ))}
          </div>
          <label className={s.fieldInline}>
            หรือกำหนดเอง
            <input inputMode="numeric" placeholder="นาที" value={custom} onChange={(e) => setCustom(e.target.value.replace(/\D/g, ""))} />
          </label>
        </fieldset>
        {error && <p className={s.error} role="alert">{error}</p>}
        <button type="submit" className={`${s.btn} ${s.primary}`} disabled={busy}>
          {busy ? "กำลังสร้าง…" : open ? "สร้างและเปิด แล้วแสดง QR" : "สร้าง"}
        </button>
        <button type="button" className={s.btn} onClick={onClose}>
          ยกเลิก
        </button>
      </form>
    </div>
  );
}

function SettingsDialog({ onClose, onForgot }: { onClose: () => void; onForgot: () => void }) {
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const change = async (e: FormEvent) => {
    e.preventDefault();
    if (code.length < 8) return setMsg("รหัสร้านต้องยาวอย่างน้อย 8 ตัวอักษร");
    setBusy(true);
    try {
      await changePasscode(code);
      setMsg("เปลี่ยนรหัสแล้ว เครื่องอื่นต้องกรอกรหัสใหม่");
      setCode("");
    } catch (err) {
      setMsg(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={s.scrim} role="dialog" aria-modal="true" aria-labelledby="set-title" onClick={onClose}>
      <form className={s.dialog} onSubmit={change} onClick={(e) => e.stopPropagation()}>
        <h2 id="set-title" className={s.h2}>
          ตั้งค่าหลังร้าน
        </h2>
        <label className={s.field}>
          รหัสร้านใหม่ (เครื่องอื่นจะต้องกรอกใหม่)
          <input type="password" autoComplete="new-password" value={code} onChange={(e) => setCode(e.target.value)} />
        </label>
        {msg && <p className={s.muted} role="status">{msg}</p>}
        <button type="submit" className={`${s.btn} ${s.primary}`} disabled={busy || !code}>
          เปลี่ยนรหัสร้าน
        </button>
        <button
          type="button"
          className={`${s.btn} ${s.danger}`}
          onClick={async () => {
            await forgetDevice();
            onForgot();
          }}
        >
          ให้เครื่องนี้ออกจากหลังร้าน
        </button>
        <button type="button" className={s.btn} onClick={onClose}>
          ปิด
        </button>
      </form>
    </div>
  );
}
