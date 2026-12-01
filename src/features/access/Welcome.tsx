"use client";

import { useMemo, useState } from "react";
import { browserName, detectBrowser, externalOpenUrl, openSteps } from "./browserHint";
import s from "@/features/booth/booth.module.css";
import { CatMascot, PawLoader } from "@/features/booth/ui/CatMascot";

const APP_NAME: Record<string, string> = {
  line: "LINE",
  facebook: "Facebook / Messenger",
  instagram: "Instagram",
  tiktok: "TikTok",
  webview: "แอปอื่น",
};

/**
 * หน้าต้อนรับก่อนผูกเครื่อง: แนะนำให้เปิดใน Safari (iPhone) / Chrome (Android) ก่อนกดเริ่ม
 * เพราะ session ผูกกับที่เก็บข้อมูลของแอปที่กดเริ่ม ถ้าเริ่มในแอปอื่นแล้วย้ายทีหลังจะเข้าไม่ได้
 */
export function Welcome({ label, busy, onStart, userAgent }: { label: string; busy: boolean; onStart: () => void; userAgent?: string }) {
  const ctx = useMemo(() => detectBrowser(userAgent ?? navigator.userAgent), [userAgent]);
  const href = typeof window !== "undefined" ? window.location.href : "";
  const openUrl = externalOpenUrl(ctx, href);
  const steps = openSteps(ctx);
  const b = browserName(ctx.os);
  const inApp = ctx.openedIn !== "browser";
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      window.prompt("คัดลอกลิงก์นี้", href);
    }
  };

  return (
    <main className={s.page}>
      <div className={`${s.endCard} ${s.welcome}`}>
        <CatMascot mood="hi" />
        <h1 className={s.title}>สวัสดี {label}</h1>
        <p className={s.sub}>ก่อนเริ่ม เปิดหน้านี้ใน {b} ของเครื่องที่จะใช้แต่งรูป</p>

        {inApp && (
          <div className={s.notice} role="note">
            <b>ตอนนี้เปิดอยู่ใน {APP_NAME[ctx.openedIn]}</b>
            <span>ถ้าแต่งในแอปนี้ ปิดแอปแล้วงานอาจหาย และย้ายไป {b} ทีหลังไม่ได้</span>
          </div>
        )}

        <ol className={s.steps}>
          {steps.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ol>

        {openUrl && (
          <a className={`${s.btn} ${s.primary} ${s.linkBtn}`} href={openUrl}>
            เปิดใน {b}
          </a>
        )}
        {inApp && (
          <button type="button" className={s.btn} onClick={copy}>
            {copied ? "คัดลอกลิงก์แล้ว" : "คัดลอกลิงก์"}
          </button>
        )}

        <button type="button" className={`${s.btn} ${inApp ? "" : s.primary}`} onClick={onStart} disabled={busy} autoFocus={!inApp}>
          {busy ? (
            <>
              <PawLoader /> กำลังเริ่ม…
            </>
          ) : inApp ? (
            "แต่งในแอปนี้เลย"
          ) : (
            "เริ่มแต่งรูป"
          )}
        </button>
        <p className={s.fine}>หนึ่ง session ใช้ได้มือถือเครื่องเดียว · ระบบผูกเครื่องตอนกดเริ่ม</p>
      </div>
    </main>
  );
}
