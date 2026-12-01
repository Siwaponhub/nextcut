import { boothFontVars } from "../boothFonts";

/** หลังร้านใช้ตัวแปรฟอนต์ชุดเดียวกับแอปลูกค้า (ตัวอย่างฟอนต์ในแท็บเปิด/ปิดฟอนต์) · ไม่โหลดล่วงหน้า */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <div className={boothFontVars}>{children}</div>;
}
