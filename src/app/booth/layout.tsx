import { Charm, Charmonman, Chonburi, Itim, Kanit, Kodchasan, Mali, Mitr, Pattaya, Prompt, Sarabun, Sriracha } from "next/font/google";

/** ฟอนต์ของแอปลูกค้า: Mitr (หัวข้อ/ปุ่ม) และ Mali (เนื้อความ) ตามแนวพาสเทลขนมหวาน */
const head = Mitr({ subsets: ["thai", "latin"], weight: ["400", "500"], variable: "--font-booth-head", display: "swap" });
const body = Mali({ subsets: ["thai", "latin"], weight: ["400", "600"], variable: "--font-booth-body", display: "swap" });

/**
 * ฟอนต์ให้ลูกค้าเลือกใส่ข้อความ (model/fonts.ts) · ฝังบนเว็บเรา ไม่โหลดล่วงหน้า (preload: false)
 * เบราว์เซอร์ดาวน์โหลดเมื่อมีข้อความใช้ฟอนต์นั้น หรือเปิดดูในแผ่นเลือกฟอนต์
 */
const itim = Itim({ subsets: ["thai", "latin"], weight: "400", variable: "--font-f-itim", display: "swap", preload: false });
const sriracha = Sriracha({ subsets: ["thai", "latin"], weight: "400", variable: "--font-f-sriracha", display: "swap", preload: false });
const kodchasan = Kodchasan({ subsets: ["thai", "latin"], weight: "600", variable: "--font-f-kodchasan", display: "swap", preload: false });
const charmonman = Charmonman({ subsets: ["thai", "latin"], weight: "700", variable: "--font-f-charmonman", display: "swap", preload: false });
const kanit = Kanit({ subsets: ["thai", "latin"], weight: "600", variable: "--font-f-kanit", display: "swap", preload: false });
const chonburi = Chonburi({ subsets: ["thai", "latin"], weight: "400", variable: "--font-f-chonburi", display: "swap", preload: false });
const pattaya = Pattaya({ subsets: ["thai", "latin"], weight: "400", variable: "--font-f-pattaya", display: "swap", preload: false });
const sarabun = Sarabun({ subsets: ["thai", "latin"], weight: "600", variable: "--font-f-sarabun", display: "swap", preload: false });
const prompt = Prompt({ subsets: ["thai", "latin"], weight: "600", variable: "--font-f-prompt", display: "swap", preload: false });
const charm = Charm({ subsets: ["thai", "latin"], weight: "700", variable: "--font-f-charm", display: "swap", preload: false });

const vars = [head, body, itim, sriracha, kodchasan, charmonman, kanit, chonburi, pattaya, sarabun, prompt, charm].map((f) => f.variable).join(" ");

export default function BoothLayout({ children }: LayoutProps<"/booth">) {
  return <div className={vars}>{children}</div>;
}
