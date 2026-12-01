"use client";

import { useAsk } from "@/components/ui/useAsk";
import { adminAsk } from "./askTheme";
import { useEffect, useMemo, useState } from "react";
import { displayName, printBill, type SessionRecord } from "@/features/access/model";
import { describeError, markPaid, markPrinted, subscribePrints, type PrintRecord } from "@/features/access/repo";
import s from "./admin.module.css";

/** data URL → File (ทำแบบไม่ await เพื่อให้เรียกหน้าแชร์ได้ทันทีในจังหวะที่แตะ: Safari ไม่ยอมถ้ารอนาน) */
function dataUrlToFile(src: string, name: string): File {
  const [head, b64] = src.split(",", 2);
  const type = /data:([^;]+)/.exec(head)?.[1] ?? "image/jpeg";
  const bin = atob(b64 ?? "");
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new File([bytes], name, { type });
}

/** ชื่อไฟล์: คิว-3-มายด์-แบบ1-2แผ่น.jpg */
export function printFileName(session: Pick<SessionRecord, "label" | "guestName">, index: number, copies: number): string {
  const who = displayName(session)
    .replace(/[\\/:*?"<>|·]+/g, " ")
    .trim()
    .replace(/\s+/g, "-");
  return `${who || "รูป"}-แบบ${index + 1}-${copies}แผ่น.jpg`;
}

/** โหลดลงเครื่อง: มือถือ → หน้าแชร์ของระบบ (กด "บันทึกรูปภาพ" ได้ทุกรูปพร้อมกัน) · ที่เหลือ → ดาวน์โหลดทีละไฟล์ */
async function saveFiles(files: File[]): Promise<void> {
  if (typeof navigator.canShare === "function" && navigator.canShare({ files })) {
    try {
      await navigator.share({ files });
      return;
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      // แชร์ไม่ได้ (เช่น ไม่ได้มาจากการแตะ) → ดาวน์โหลดแทน
    }
  }
  for (const f of files) {
    const url = URL.createObjectURL(f);
    const a = document.createElement("a");
    a.href = url;
    a.download = f.name;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    await new Promise((r) => window.setTimeout(r, 350));
  }
}

/**
 * รูปที่ลูกค้าส่งมาใน session (PHOTOBOOTH_PLAN.md ข้อ 29): จำนวนแผ่นต่อรูป (0 = ไม่ปริ้น · จาง) · ยอดค้างจ่าย
 * โหลดรูปทั้งหมด (เฉพาะที่ปริ้น · ชื่อไฟล์บอกจำนวนแผ่น) / โหลดทีละรูป / รับเงินแล้ว / พิมพ์แล้ว (ลบไฟล์รูป)
 * แบบที่ตัดแบ่ง: รูปมีขีดนำตัดที่ขอบกระดาษอยู่แล้ว (วาดตอนลูกค้าส่ง)
 */
export function PrintsDialog({ session, onClose }: { session: SessionRecord; onClose: () => void }) {
  const [ask, askDialog] = useAsk(adminAsk);
  const [prints, setPrints] = useState<PrintRecord[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => subscribePrints(session.token, setPrints, setError), [session.token]);

  // ระหว่างโหลด: ใช้สรุปที่ session มีอยู่แล้ว
  const copies = prints ? prints.reduce((n, p) => n + p.copies, 0) : (session.prints?.copies ?? 0);
  const bill = printBill(session.plan, copies);
  // เตรียมไฟล์ไว้ก่อน: ตอนแตะปุ่มเรียกหน้าแชร์ได้ทันที
  const files = useMemo(
    () => (prints ?? []).flatMap((p, i) => (p.copies > 0 && p.src ? [dataUrlToFile(p.src, printFileName(session, i, p.copies))] : [])),
    [prints, session],
  );
  const act = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error && !("code" in e) ? e.message : describeError(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className={s.scrim} role="dialog" aria-modal="true" aria-labelledby="prints-title" onClick={onClose}>
      <div className={`${s.dialog} ${s.wideDialog}`} onClick={(e) => e.stopPropagation()}>
        <h2 id="prints-title" className={s.h2}>
          รูปของ {displayName(session)}
        </h2>
        <p className={s.muted}>
          ปริ้น {copies} แผ่น · รวมในแพ็ก {Math.min(copies, session.plan.includedPrints)}/{session.plan.includedPrints}
          {bill.extra > 0 && ` · เพิ่ม ${bill.extra} แผ่น ฿${bill.owed}`}
          {bill.owed > 0 && (session.paidAt ? " · รับเงินแล้ว" : " · ยังไม่ได้รับเงิน")}
          {session.printedAt ? " · พิมพ์แล้ว" : ""}
        </p>
        {prints === null ? (
          <p className={s.muted}>กำลังโหลด…</p>
        ) : prints.length === 0 ? (
          <p className={s.muted}>{session.printedAt ? "พิมพ์แล้ว · ลบไฟล์รูปออกแล้ว" : "ลูกค้ายังไม่ได้ส่งรูป"}</p>
        ) : (
          <ul className={s.printGrid}>
            {prints.map((p, i) => (
              <li key={p.id} data-off={p.copies === 0 || undefined}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.src} alt={`แบบที่ ${i + 1}`} />
                <span className={s.printBadge}>{p.copies === 0 ? "ไม่ปริ้น" : `${p.copies} แผ่น`}</span>
                <button type="button" className={s.printDl} onClick={() => void saveFiles([dataUrlToFile(p.src, printFileName(session, i, Math.max(1, p.copies)))])}>
                  โหลด
                </button>
              </li>
            ))}
          </ul>
        )}
        {error && (
          <p className={s.error} role="alert">
            {error}
          </p>
        )}
        <div className={s.btnRow}>
          <button
            type="button"
            className={`${s.btn} ${s.primary}`}
            disabled={!files.length || busy !== null}
            onClick={() => void act("dl", () => saveFiles(files))}
          >
            {busy === "dl" ? "กำลังโหลด…" : `โหลดรูปทั้งหมด (${files.length} รูป · ${copies} แผ่น)`}
          </button>
          {bill.owed > 0 && !session.paidAt && (
            <button type="button" className={s.btn} disabled={busy !== null} onClick={() => act("paid", () => markPaid(session.token))}>
              รับเงินแล้ว ฿{bill.owed}
            </button>
          )}
          {!!prints?.length && (
            <button
              type="button"
              className={`${s.btn} ${s.danger}`}
              disabled={busy !== null}
              onClick={() => {
                void ask({
                  title: "พิมพ์ครบแล้ว?",
                  body: `ไฟล์รูป ${prints.length} รูปของ ${displayName(session)} จะถูกลบจากระบบ ลบแล้วกู้คืนไม่ได้`,
                  ok: "พิมพ์แล้ว ลบไฟล์",
                  danger: true,
                }).then((ok) => {
                  if (ok) void act("done", () => markPrinted(session.token, prints.map((p) => p.id)));
                });
              }}
            >
              พิมพ์แล้ว (ลบไฟล์)
            </button>
          )}
          <button type="button" className={s.btn} onClick={onClose}>
            ปิด
          </button>
        </div>
      </div>
      {askDialog}
    </div>
  );
}
