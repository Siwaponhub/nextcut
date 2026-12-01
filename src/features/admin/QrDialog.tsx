"use client";

import { useAsk } from "@/components/ui/useAsk";
import { adminAsk } from "./askTheme";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import type { SessionRecord } from "@/features/access/model";
import s from "./admin.module.css";

/** ลิงก์ที่อยู่ใน QR: แอปลูกค้า + token */
export function boothUrl(token: string): string {
  return `${window.location.origin}/booth?s=${encodeURIComponent(token)}`;
}

/** QR เต็มจอให้ลูกค้าสแกน + คัดลอกลิงก์ / ดาวน์โหลด PNG */
export function QrDialog({ session, onClose }: { session: SessionRecord; onClose: () => void }) {
  const [ask, askDialog] = useAsk(adminAsk);
  const url = boothUrl(session.token);
  const [svg, setSvg] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let alive = true;
    QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#2b1a22", light: "#ffffff" } }).then((v) => {
      if (alive) setSvg(v);
    });
    return () => {
      alive = false;
    };
  }, [url]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const download = async () => {
    const data = await QRCode.toDataURL(url, { width: 1024, margin: 2, errorCorrectionLevel: "M" });
    const a = document.createElement("a");
    a.href = data;
    a.download = `qr-${session.label.replace(/\s+/g, "-")}.png`;
    a.click();
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      void ask({ title: "คัดลอกลิงก์", body: "กดค้างที่ลิงก์แล้วเลือก \"คัดลอก\"", input: { value: url, label: "ลิงก์", readOnly: true }, ok: "เสร็จ", cancel: null });
    }
  };

  return (
    <div className={s.scrim} role="dialog" aria-modal="true" aria-label={`QR ของ ${session.label}`} onClick={onClose}>
      <div className={`${s.dialog} ${s.qrDialog}`} onClick={(e) => e.stopPropagation()}>
        <div className={s.rowBetween}>
          <h2 className={s.h2}>{session.label}</h2>
          <button type="button" className={s.iconBtn} onClick={onClose} aria-label="ปิด" autoFocus>
            ✕
          </button>
        </div>
        <div className={s.qr} role="img" aria-label="QR สำหรับลูกค้าสแกน" dangerouslySetInnerHTML={{ __html: svg }} />
        <p className={s.muted}>
          {session.status === "pending" ? "ยังไม่เปิด · ลูกค้าสแกนแล้วจะขึ้นให้ติดต่อผู้ดูแล" : "ให้ลูกค้าสแกนด้วยกล้องมือถือ"}
          {session.durationMin ? ` · ${session.durationMin} นาที` : " · ไม่มีกำหนดเวลา"}
        </p>
        <div className={s.btnRow}>
          <button type="button" className={s.btn} onClick={copy}>
            {copied ? "คัดลอกแล้ว" : "คัดลอกลิงก์"}
          </button>
          <button type="button" className={s.btn} onClick={download}>
            ดาวน์โหลด PNG
          </button>
        </div>
      </div>
      {askDialog}
    </div>
  );
}
