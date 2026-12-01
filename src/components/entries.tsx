"use client";

import dynamic from "next/dynamic";

/** หน้าจอระหว่างโหลดโค้ดของแอป */
function Loading() {
  return (
    <div style={{ height: "100dvh", display: "grid", placeItems: "center", color: "var(--fg-2)" }}>กำลังโหลด…</div>
  );
}

/**
 * หน้าจัดวางและหน้าจัดการใช้ข้อมูลในเครื่องล้วน (IndexedDB, localStorage)
 * จึงโหลดเฉพาะฝั่งเบราว์เซอร์ (ssr: false) ไม่ต้องเรนเดอร์ล่วงหน้าที่ server และไม่เกิด hydration mismatch
 */
export const EditorEntry = dynamic(() => import("./editor/EditorApp"), { ssr: false, loading: Loading });
export const ManageEntry = dynamic(() => import("./manage/ManageApp"), { ssr: false, loading: Loading });
/** แอปแต่งรูปของลูกค้า (ใช้ session จาก QR และ IndexedDB ในเครื่อง) */
/** หลังร้าน: session ลูกค้า (ใช้ Firebase Anonymous Auth + Firestore realtime) */
/** หน้าโหลดของหลังร้าน: พื้นสว่าง (ไม่ใช่พื้นดำของ NextCut) */
function AdminLoading() {
  return <div style={{ height: "100dvh", display: "grid", placeItems: "center", color: "#5e4a52" }}>กำลังโหลด…</div>;
}
export const AdminEntry = dynamic(() => import("@/features/admin/AdminApp"), { ssr: false, loading: AdminLoading });
/** หน้าโหลดของแอปลูกค้า: พื้นครีม สีน้ำตาล (สีธีมแมวส้ม) ไม่ใช่พื้นของ NextCut */
function BoothLoading() {
  return (
    <div style={{ height: "100dvh", display: "grid", placeItems: "center", color: "#6e4a35", fontFamily: "var(--font-booth-body), sans-serif" }}>กำลังโหลด…</div>
  );
}
export const BoothEntry = dynamic(() => import("@/features/booth/BoothRoot"), { ssr: false, loading: BoothLoading });
