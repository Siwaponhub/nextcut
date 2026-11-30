"use client";

import dynamic from "next/dynamic";
import BoothApp from "./BoothApp";
import s from "./booth.module.css";

/** session ปลอม โหลดเฉพาะตอนพัฒนาหรือโหมดทดลอง */
const DevSessionProvider = dynamic(() => import("./DevSessionProvider"), { ssr: false });

/** หน้าที่ลูกค้าเห็นเมื่อยังเข้าแอปไม่ได้ */
function NoSession() {
  return (
    <main className={s.page}>
      <div className={s.endCard}>
        <h1 className={s.title}>กรุณาติดต่อผู้ดูแลให้เปิด session</h1>
        <p className={s.sub}>สแกน QR ที่พนักงานให้อีกครั้งหลังจากเปิด session แล้ว</p>
      </div>
    </main>
  );
}

/**
 * โหมดทดลอง `/booth?demo=1`: ใช้ session ปลอมบนเว็บจริงได้ เพื่อให้ร้านลองเล่นระหว่างพัฒนา
 * ต้องเอาออก (หรือจำกัดเฉพาะพนักงาน) ตอนทำ SessionGate จริงในขั้น A3 ไม่อย่างนั้นลูกค้าเข้าแอปได้โดยไม่ต้องเปิด session
 */
function isDemo(): boolean {
  return new URLSearchParams(window.location.search).get("demo") === "1";
}

/**
 * จุดเข้าแอปลูกค้า: ส่วน A (SessionGate) ครอบส่วน B (BoothApp)
 * ตอนนี้ยังไม่มี SessionGate จริง (ขั้น A3) จึงใช้ session ปลอมตอน `npm run dev` หรือโหมดทดลอง
 * นอกจากนั้นยังเปิดแอปไม่ได้จนกว่าระบบ session จะเสร็จ
 */
export default function BoothRoot() {
  if (process.env.NODE_ENV !== "development" && !isDemo()) return <NoSession />;
  return (
    <DevSessionProvider>
      <BoothApp />
    </DevSessionProvider>
  );
}
