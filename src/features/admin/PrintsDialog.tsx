"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { displayName, printBill, type SessionRecord } from "@/features/access/model";
import { describeError, markPaid, markPrinted, subscribePrints, type PrintRecord } from "@/features/access/repo";
import { saveHandoff, saveImage } from "@/lib/storage";
import type { HandoffItem } from "@/lib/printHandoff";
import s from "./admin.module.css";

/** เตรียมรูปที่ต้องปริ้นให้ NextCut: เก็บไฟล์ใน IndexedDB ของ NextCut + รายการ (NextCut สร้างแผ่นตอนเปิด) */
async function prepareForNextCut(token: string, prints: PrintRecord[]): Promise<void> {
  const items: HandoffItem[] = [];
  for (const p of prints.filter((x) => x.copies > 0 && x.src)) {
    const blob = await (await fetch(p.src)).blob();
    const bmp = await createImageBitmap(blob);
    const imageId = `shop_${token}_${p.id}`;
    await saveImage(imageId, { blob, width: bmp.width, height: bmp.height });
    items.push({ imageId, width: bmp.width, height: bmp.height, copies: p.copies });
    bmp.close();
  }
  if (!items.length) throw new Error("ไม่มีรูปที่ต้องปริ้น");
  await saveHandoff(items);
}

/**
 * รูปที่ลูกค้าส่งมาใน session (PHOTOBOOTH_PLAN.md ข้อ 29): จำนวนแผ่นต่อรูป (0 = ไม่ปริ้น · จาง) · ยอดค้างจ่าย
 * พิมพ์ด้วย NextCut / ดาวน์โหลด / รับเงินแล้ว / พิมพ์แล้ว (ลบไฟล์รูป)
 */
export function PrintsDialog({ session, onClose }: { session: SessionRecord; onClose: () => void }) {
  const [prints, setPrints] = useState<PrintRecord[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  useEffect(() => subscribePrints(session.token, setPrints, setError), [session.token]);

  // ระหว่างโหลด: ใช้สรุปที่ session มีอยู่แล้ว
  const copies = prints ? prints.reduce((n, p) => n + p.copies, 0) : (session.prints?.copies ?? 0);
  const bill = printBill(session.plan, copies);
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
                <a className={s.printDl} href={p.src} download={`${session.label}-แบบ${i + 1}.jpg`}>
                  ดาวน์โหลด
                </a>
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
            disabled={!copies || busy !== null}
            onClick={() =>
              act("nc", async () => {
                await prepareForNextCut(session.token, prints ?? []);
                router.push("/");
              })
            }
          >
            {busy === "nc" ? "กำลังเตรียม…" : `พิมพ์ด้วย NextCut (${copies} แผ่น)`}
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
                if (window.confirm(`พิมพ์ครบแล้ว? ไฟล์รูป ${prints.length} รูปของ ${session.label} จะถูกลบจากระบบ (ลบแล้วกู้คืนไม่ได้)`))
                  void act("done", () => markPrinted(session.token, prints.map((p) => p.id)));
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
    </div>
  );
}
