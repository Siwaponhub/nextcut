import type { Metadata } from "next";
import { BoothEntry } from "@/components/entries";

export const metadata: Metadata = { title: "แต่งรูป 4×6", description: "แต่งรูปสแครปบุ๊กแล้วเซฟเก็บไว้" };

/** แอปแต่งรูปของลูกค้า เข้าผ่าน QR: /booth?s=<token> */
export default function BoothPage() {
  return <BoothEntry />;
}
