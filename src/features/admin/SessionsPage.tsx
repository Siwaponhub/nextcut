"use client";

import { useAsk } from "@/components/ui/useAsk";
import { adminAsk } from "./askTheme";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  adminView,
  canCloseNow,
  displayName,
  formatClock,
  formatDuration,
  nextLabel,
  DEFAULT_SHOP_CONFIG,
  printBill,
  quotaLeft,
  validPlan,
  type AdminPhase,
  type SessionPlan,
  type SessionRecord,
  type ShopConfig,
  type ShopPackage,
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
  purgeOldPrints,
  requestClose,
  saveShopConfig,
  setDesignQuota,
  setGuestName,
  subscribeSessions,
  subscribeShopConfig,
} from "@/features/access/repo";
import { MoreMenu } from "./MoreMenu";
import { PrintsDialog } from "./PrintsDialog";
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
  const sent = x.prints?.designs ?? 0;
  const sentText = sent ? `ส่งให้ร้าน ${sent} แบบ` : "ยังไม่ได้ส่งรูป";
  if (v.phase === "closed") return `${x.closedBy === "customer" ? "ลูกค้ากดจบ" : "ปิดโดยร้าน"} · ${sentText}`;
  if (v.phase === "closing") return `ขอปิดแล้ว รอลูกค้าส่งรูป/กดจบ · ${sentText}`;
  const a = x.activity;
  const parts = [sent ? (a?.dirty ? `${sentText} · กำลังแต่งต่อ` : sentText) : a?.dirty ? "กำลังแต่ง" : "เริ่มแต่ง"];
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

/** แพ็กของ session: "แบบ 1/3 · ปริ้น 2 แผ่น (รวม 1) · ค้างจ่าย ฿20" */
function planText(x: SessionRecord): string {
  // ยังไม่มีอะไรเกิดขึ้น: บอกแค่แพ็ก
  if (!x.designsDone && !(x.prints?.designs ?? 0)) return `แพ็ก ${x.plan.designQuota === null ? "ไม่จำกัด" : `${x.plan.designQuota} แบบ`} · ปริ้น ${x.plan.includedPrints}`;
  const q = x.plan.designQuota === null ? `แบบ ${x.designsDone} (ไม่จำกัด)` : `แบบ ${x.designsDone}/${x.plan.designQuota}`;
  const copies = x.prints?.copies ?? 0;
  const bill = printBill(x.plan, copies);
  const owed = bill.owed && !x.paidAt ? ` · ค้างจ่าย ฿${bill.owed}` : bill.owed ? ` · จ่ายแล้ว ฿${bill.owed}` : "";
  const left = quotaLeft(x);
  return `${q}${left === 0 ? " (ครบ)" : ""} · ปริ้น ${copies} แผ่น (รวมในแพ็ก ${x.plan.includedPrints})${owed}`;
}

function startOfToday(now: number): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

type Busy = Record<string, boolean>;

export function SessionsPage({ onLockedOut, demo }: { onLockedOut: () => void; /** ตอนพัฒนา: ข้อมูลจำลอง ไม่ต่อ Firestore */ demo?: SessionRecord[] }) {
  const [ask, askDialog] = useAsk(adminAsk);
  const now = useNow(15_000);
  const [list, setList] = useState<SessionRecord[] | null>(demo ?? null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState<null | { open: boolean }>(null);
  const [qrToken, setQrToken] = useState<string | null>(null);
  const [closeAsk, setCloseAsk] = useState<SessionRecord[] | null>(null);
  const [busy, setBusy] = useState<Busy>({});
  const [showClosed, setShowClosed] = useState(false);
  const [settings, setSettings] = useState(false);
  const [shop, setShop] = useState<ShopConfig>(DEFAULT_SHOP_CONFIG);
  const [pricing, setPricing] = useState(false);
  useEffect(() => (demo ? undefined : subscribeShopConfig(setShop)), [demo]);
  const [printsFor, setPrintsFor] = useState<string | null>(null);
  // ลบรูปของ session ที่ปิดเกิน 3 วัน (ครั้งเดียวต่อการเปิดหน้า)
  const purged = useRef(false);
  useEffect(() => {
    if (!list || purged.current || demo) return;
    purged.current = true;
    purgeOldPrints(list).catch((e) => console.warn("ลบรูปเก่าไม่ได้", e));
  }, [list, demo]);

  useEffect(
    () =>
      demo ? undefined : subscribeSessions(
        (l) => {
          setList(l);
          setError(null);
        },
        (msg, code) => (code === "permission-denied" ? onLockedOut() : setError(msg)),
      ),
    [onLockedOut, demo],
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
    const quick = targets.filter((x) => x.status === "pending" || canCloseNow(x) || adminView(x, now).phase === "expired");
    const dirty = targets.filter((x) => x.status === "open" && !quick.includes(x));
    void run("close-many", async () => {
      await Promise.all(quick.map((x) => (x.status === "pending" ? cancelSession(x.token) : closeSession(x.token))));
    });
    if (dirty.length) setCloseAsk(dirty);
  };

  return (
    <div className={s.page}>
      <header className={s.header}>
        <h1 className={s.h1}>
          Session<span className={s.wideOnly}> ลูกค้า</span>
        </h1>
        <span className={s.grow} />
        <Link className={s.linkBtn} href="/">
          <span className={s.wideOnly}>ไปหน้าพิมพ์ </span>NextCut
        </Link>
        <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setPricing(true)}>
          แพ็ก & ราคา
        </button>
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
                  <span className={s.label}>{displayName(x)}</span>
                  <span className={`${s.pill} ${ph.tone}`}>{ph.text}</span>
                  {v.stale && <span className={`${s.pill} ${s.toneDanger}`}>เปิดนานผิดปกติ</span>}
                </div>
                <div className={s.itemInfo}>
                  <span>{activityText(x, now)}</span>
                  <span className={s.time}>{timeText(x, now)}</span>
                </div>
                <div className={s.itemInfo}>
                  <span>{planText(x)}</span>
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
                      {(x.prints?.designs ?? 0) > 0 && (
                        <button type="button" className={`${s.btn} ${s.primary} ${s.sm}`} onClick={() => setPrintsFor(x.token)}>
                          รูป ({x.prints?.designs})
                        </button>
                      )}
                      {x.claimedBy === undefined && (
                        <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setQrToken(x.token)}>
                          QR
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
                      {/* คำสั่งที่ใช้ไม่บ่อย: รวมในเมนู ⋯ ไม่ให้ปุ่มตกบรรทัดบนมือถือ */}
                      <MoreMenu label={`คำสั่งอื่นของ ${displayName(x)}`}>
                          {x.claimedBy !== undefined && (
                            <button
                              type="button"
                              disabled={busy[k("name")]}
                              onClick={() => {
                                void ask({
                                  title: `ชื่อเล่นของ ${x.label}`,
                                  body: "เว้นว่าง = ลบชื่อ",
                                  input: { value: x.guestName ?? "", label: "ชื่อเล่น", maxLength: 60, placeholder: "ชื่อเล่นลูกค้า" },
                                  ok: "บันทึก",
                                }).then((v) => {
                                  if (v !== null) void run(k("name"), () => setGuestName(x.token, v));
                                });
                              }}
                            >
                              {x.guestName ? "แก้ชื่อลูกค้า" : "ใส่ชื่อลูกค้า"}
                            </button>
                          )}
                          {x.claimedBy !== undefined && (
                            <button type="button" onClick={() => setQrToken(x.token)}>
                              QR
                            </button>
                          )}
                          {x.plan.designQuota !== null && (
                            <button type="button" disabled={busy[k("quota")]} onClick={() => run(k("quota"), () => setDesignQuota(x.token, (x.plan.designQuota ?? 0) + 1))}>
                              +1 แบบ (ตอนนี้ {x.plan.designQuota})
                            </button>
                          )}
                          {x.claimedBy !== undefined && (
                            <button
                              type="button"
                              disabled={busy[k("rel")]}
                              onClick={() => {
                                void ask({
                                  title: `ให้ ${displayName(x)} สแกนใหม่?`,
                                  body: 'เครื่องเดิมจะต้องกด "เริ่มแต่งรูป" ใหม่ งานที่ยังไม่ได้ส่งบนเครื่องเดิมไม่ย้ายตามมา',
                                  ok: "ให้สแกนใหม่",
                                  danger: true,
                                }).then((ok) => {
                                  if (ok) void run(k("rel"), () => releaseDevice(x.token));
                                });
                              }}
                            >
                              ให้สแกนใหม่
                            </button>
                          )}
                          {x.durationMin !== null && (
                            <button type="button" disabled={busy[k("ext")]} onClick={() => run(k("ext"), () => extendSession(x.token, 15))}>
                              +15 นาที
                            </button>
                          )}
                      </MoreMenu>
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
              <span className={s.label}>{displayName(x)}</span>
              <span className={s.muted}>{(x.prints?.designs ?? 0) > 0 ? planText(x) : activityText(x, now)}</span>
              <span className={s.time}>{timeText(x, now)}</span>
              {(x.prints?.designs ?? 0) > 0 && (
                <button type="button" className={`${s.btn} ${s.sm} ${x.printedAt ? "" : s.primary}`} onClick={() => setPrintsFor(x.token)}>
                  {x.printedAt ? "พิมพ์แล้ว" : `รูป (${x.prints?.designs})`}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {creating && (
        <CreateDialog
          open={creating.open}
          defaultLabel={nextLabel((list ?? []).filter((x) => x.createdAt >= startOfToday(now)))}
          onClose={() => setCreating(null)}
          shop={shop}
          onCreate={async (label, plan) => {
            const token = await createSession({ label, durationMin: null, open: creating.open, plan });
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
      {pricing && <PricingDialog shop={shop} onClose={() => setPricing(false)} />}
      {printsFor && list?.find((x) => x.token === printsFor) && <PrintsDialog session={list.find((x) => x.token === printsFor)!} onClose={() => setPrintsFor(null)} />}
      {askDialog}
    </div>
  );
}

/** ตัวเลขในช่องกรอก (ว่าง = NaN) */
const num = (v: string) => (v.trim() === "" ? NaN : Number(v));

function CreateDialog({
  open,
  defaultLabel,
  shop,
  onClose,
  onCreate,
}: {
  open: boolean;
  defaultLabel: string;
  shop: ShopConfig;
  onClose: () => void;
  onCreate: (label: string, plan: SessionPlan) => Promise<void>;
}) {
  const first = shop.packages[0];
  const [label, setLabel] = useState(defaultLabel);
  const [pkg, setPkg] = useState<string | null>(first?.id ?? null);
  const [unlimited, setUnlimited] = useState(first ? first.designQuota === null : false);
  const [quota, setQuota] = useState(String(first?.designQuota ?? 3));
  const [prints, setPrints] = useState(String(first?.includedPrints ?? 1));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pick = (p: ShopPackage) => {
    setPkg(p.id);
    setUnlimited(p.designQuota === null);
    if (p.designQuota !== null) setQuota(String(p.designQuota));
    setPrints(String(p.includedPrints));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const plan: SessionPlan = { designQuota: unlimited ? null : num(quota), includedPrints: num(prints), extraPrintPrice: shop.extraPrintPrice };
    if (!label.trim()) return setError("ใส่ชื่อคิว");
    if (!validPlan(plan)) return setError("ทำได้ 1–50 แบบ (หรือไม่จำกัด) · ปริ้นรวม 0–20 แผ่น");
    setBusy(true);
    try {
      await onCreate(label, plan);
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
        {shop.packages.length > 0 && (
          <fieldset className={s.fieldset}>
            <legend>แพ็ก</legend>
            <div className={s.chips}>
              {shop.packages.map((p) => (
                <button key={p.id} type="button" className={s.chip} aria-pressed={pkg === p.id} onClick={() => pick(p)}>
                  {p.name}
                </button>
              ))}
            </div>
          </fieldset>
        )}
        <div className={s.planRow}>
          <label className={s.fieldInline}>
            ทำได้
            <input inputMode="numeric" value={unlimited ? "" : quota} disabled={unlimited} onChange={(e) => (setQuota(e.target.value.replace(/\D/g, "")), setPkg(null))} style={{ width: 56 }} aria-label="จำนวนแบบที่ทำได้" />
            แบบ
          </label>
          <label className={s.fieldInline}>
            <input type="checkbox" checked={unlimited} onChange={(e) => (setUnlimited(e.target.checked), setPkg(null))} />
            ไม่จำกัด
          </label>
        </div>
        <label className={s.fieldInline}>
          ปริ้นรวม
          <input inputMode="numeric" value={prints} onChange={(e) => (setPrints(e.target.value.replace(/\D/g, "")), setPkg(null))} style={{ width: 56 }} aria-label="จำนวนแผ่นที่รวมในแพ็ก" />
          แผ่น
        </label>
        <p className={s.muted}>ปริ้นเพิ่มแผ่นละ ฿{shop.extraPrintPrice} (ลูกค้าเห็นราคานี้ในแอป) · เปลี่ยนราคาที่ปุ่ม “แพ็ก & ราคา”</p>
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

/** ตั้งแพ็กสำเร็จรูป (ปุ่มลัดตอนเปิด session) และราคาปริ้นเพิ่มต่อแผ่น */
function PricingDialog({ shop, onClose }: { shop: ShopConfig; onClose: () => void }) {
  const [rows, setRows] = useState(() => shop.packages.map((p) => ({ ...p, quota: p.designQuota === null ? "" : String(p.designQuota), prints: String(p.includedPrints) })));
  const [price, setPrice] = useState(String(shop.extraPrintPrice));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const patch = (i: number, p: Partial<(typeof rows)[number]>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...p } : x)));

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const packages: ShopPackage[] = rows
      .filter((r) => r.name.trim())
      .map((r) => ({ id: r.id, name: r.name.trim().slice(0, 30), designQuota: r.quota === "" ? null : num(r.quota), includedPrints: num(r.prints) }));
    const extraPrintPrice = num(price);
    if (packages.some((p) => !validPlan({ designQuota: p.designQuota, includedPrints: p.includedPrints, extraPrintPrice: 0 }))) return setError("แต่ละแพ็ก: ทำได้ 1–50 แบบ (ว่าง = ไม่จำกัด) · ปริ้นรวม 0–20 แผ่น");
    if (!validPlan({ designQuota: null, includedPrints: 0, extraPrintPrice })) return setError("ราคาปริ้นเพิ่ม 0–9999 บาท");
    setBusy(true);
    try {
      await saveShopConfig({ packages, extraPrintPrice });
      onClose();
    } catch (err) {
      setError(describeError(err));
      setBusy(false);
    }
  };

  return (
    <div className={s.scrim} role="dialog" aria-modal="true" aria-labelledby="pricing-title" onClick={onClose}>
      <form className={s.dialog} onSubmit={save} onClick={(e) => e.stopPropagation()}>
        <h2 id="pricing-title" className={s.h2}>
          แพ็ก & ราคา
        </h2>
        <label className={s.fieldInline}>
          ปริ้นเพิ่มแผ่นละ ฿
          <input inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ""))} style={{ width: 72 }} />
        </label>
        <p className={s.muted}>แพ็ก = ปุ่มลัดตอนเปิด session · ช่อง “แบบ” ว่าง = ไม่จำกัด</p>
        <ul className={s.catList}>
          {rows.map((r, i) => (
            <li key={r.id} className={s.pkgItem}>
              <input value={r.name} onChange={(e) => patch(i, { name: e.target.value })} placeholder="ชื่อแพ็ก เช่น 3 แบบ · ปริ้น 1" maxLength={30} aria-label="ชื่อแพ็ก" />
              <div className={s.pkgNums}>
                ทำได้
                <input inputMode="numeric" value={r.quota} onChange={(e) => patch(i, { quota: e.target.value.replace(/\D/g, "") })} placeholder="∞" aria-label="จำนวนแบบ (ว่าง = ไม่จำกัด)" />
                แบบ · ปริ้น
                <input inputMode="numeric" value={r.prints} onChange={(e) => patch(i, { prints: e.target.value.replace(/\D/g, "") })} aria-label="ปริ้นรวม (แผ่น)" />
                แผ่น
                <span className={s.grow} />
                <button type="button" className={`${s.chip} ${s.mini}`} onClick={() => setRows((x) => x.filter((_, j) => j !== i))} aria-label={`ลบแพ็ก ${r.name}`}>
                  ลบ
                </button>
              </div>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className={s.btn}
          disabled={rows.length >= 12}
          onClick={() => setRows((x) => [...x, { id: `p${Date.now().toString(36)}`, name: "", designQuota: 3, includedPrints: 1, quota: "3", prints: "1" }])}
        >
          + เพิ่มแพ็ก
        </button>
        {error && <p className={s.error} role="alert">{error}</p>}
        <button type="submit" className={`${s.btn} ${s.primary}`} disabled={busy}>
          {busy ? "กำลังบันทึก…" : "บันทึก"}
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
