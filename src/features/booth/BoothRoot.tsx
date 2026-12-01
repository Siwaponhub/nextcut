"use client";

import dynamic from "next/dynamic";
import { useEffect } from "react";
import { isFirebaseConfigured } from "@/lib/firebase/config";
import { subscribeLibrarySettings } from "@/features/library/repo";
import { SessionGate } from "@/features/access/SessionGate";
import { isValidToken } from "@/features/access/model";
import { Welcome } from "@/features/access/Welcome";
import BoothApp from "./BoothApp";
import s from "./booth.module.css";
import { CatMascot } from "./ui/CatMascot";

/** session ปลอม โหลดเฉพาะตอนพัฒนา (เปิด /booth โดยไม่มี ?s=) */
const DevSessionProvider = dynamic(() => import("./DevSessionProvider"), { ssr: false });

/** หน้าที่ลูกค้าเห็นเมื่อไม่มี token จาก QR */
function NoSession() {
  return (
    <main className={s.page}>
      <div className={s.endCard}>
        <CatMascot mood="sleep" />
        <h1 className={s.title}>กรุณาติดต่อผู้ดูแลให้เปิด session</h1>
        <p className={s.sub}>สแกน QR ที่พนักงานให้เพื่อเริ่มแต่งรูป</p>
      </div>
    </main>
  );
}

/**
 * จุดเข้าแอปลูกค้า `/booth?s=<token>`: ส่วน A (SessionGate) ครอบส่วน B (BoothApp)
 * ตอนพัฒนา เปิด /booth เฉย ๆ จะได้ session ปลอมไว้สร้างหน้าแต่งรูป
 */
/** ธีมของแอปลูกค้าตามที่ร้านเลือก (ตั้งที่ <html> ให้ทุกหน้ารวมหน้าต้อนรับ) · ?theme= ใช้ดูตอนพัฒนา */
function useBoothTheme() {
  useEffect(() => {
    const root = document.documentElement;
    const forced = process.env.NODE_ENV === "development" ? new URLSearchParams(window.location.search).get("theme") : null;
    if (forced) {
      root.dataset.boothTheme = forced;
      return;
    }
    if (!isFirebaseConfigured) return;
    const unsub = subscribeLibrarySettings((st) => {
      root.dataset.boothTheme = st.theme;
    });
    return () => {
      unsub();
      delete root.dataset.boothTheme;
    };
  }, []);
}

export default function BoothRoot() {
  useBoothTheme();
  const token = new URLSearchParams(window.location.search).get("s");
  if (isValidToken(token)) {
    return (
      <SessionGate token={token}>
        <BoothApp />
      </SessionGate>
    );
  }
  if (process.env.NODE_ENV === "development") {
    // ดูหน้าต้อนรับโดยไม่ต้องสร้าง session จริง: /booth?preview=welcome (&ua=<user agent> จำลองแอปอื่น)
    const q = new URLSearchParams(window.location.search);
    if (q.get("preview") === "welcome")
      return <Welcome label="คิวทดสอบ" busy={false} userAgent={q.get("ua") ?? undefined} onStart={() => window.alert("(dev) จะผูกเครื่องตรงนี้")} />;
    return (
      <DevSessionProvider>
        <BoothApp />
      </DevSessionProvider>
    );
  }
  return <NoSession />;
}
