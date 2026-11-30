import { Mali, Mitr } from "next/font/google";

/** ฟอนต์ของแอปลูกค้า: Mitr (หัวข้อ/ปุ่ม) และ Mali (เนื้อความ) ตามแนวพาสเทลขนมหวาน */
const head = Mitr({ subsets: ["thai", "latin"], weight: ["400", "500"], variable: "--font-booth-head", display: "swap" });
const body = Mali({ subsets: ["thai", "latin"], weight: ["400", "600"], variable: "--font-booth-body", display: "swap" });

export default function BoothLayout({ children }: LayoutProps<"/booth">) {
  return <div className={`${head.variable} ${body.variable}`}>{children}</div>;
}
