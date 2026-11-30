import type { Metadata } from "next";
import { AdminEntry } from "@/components/entries";

export const metadata: Metadata = { title: "หลังร้าน · Session ลูกค้า", robots: { index: false, follow: false } };

/** หลังร้าน: เปิด/ปิด session ลูกค้าและ QR (เครื่องของร้านกรอกรหัสร้านครั้งเดียว) */
export default function AdminPage() {
  return <AdminEntry />;
}
