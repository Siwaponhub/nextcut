import { boardSize, EXPORT_SCALE } from "../model/board";
import type { Board } from "../model/types";
import { boardFontIds } from "../model/fonts";
import { loadFontIds } from "./BoardCanvas";
import { drawBoard, type DrawOptions, type PhotoMap } from "./draw";
import { withDpi } from "./pngDpi";

/** ความละเอียดของไฟล์ที่ส่งออก (4×6 นิ้ว ที่ 300 dpi = 1200×1800 px) */
export const EXPORT_DPI = 300;

/**
 * วาดบอร์ดใหม่ที่ขนาดจริง (ไม่มีเส้นตัด/เส้นเลือก) แล้วได้ไฟล์ PNG พร้อมข้อมูล 300 dpi
 * รอฟอนต์ไทยโหลดก่อนวาด ไม่อย่างนั้นข้อความจะเป็นฟอนต์สำรอง
 */
export async function exportBoardPng(board: Board, photos: PhotoMap, fonts: DrawOptions["fonts"]): Promise<Blob> {
  await Promise.all([
    document.fonts.load(`600 40px ${fonts.body}`, "กa♡"),
    document.fonts.load(`500 40px ${fonts.head}`, "กa"),
    loadFontIds(fonts, boardFontIds(board)),
  ]).catch(() => undefined);
  const { w, h } = boardSize(board.orientation);
  const canvas = document.createElement("canvas");
  canvas.width = w * EXPORT_SCALE;
  canvas.height = h * EXPORT_SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.setTransform(EXPORT_SCALE, 0, 0, EXPORT_SCALE, 0, 0);
  drawBoard(ctx, board, { pxPerUnit: EXPORT_SCALE, photos, fonts, guides: false });
  const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("encode"))), "image/png"));
  const bytes = withDpi(new Uint8Array(await blob.arrayBuffer()), EXPORT_DPI);
  return new Blob([bytes.slice().buffer], { type: "image/png" });
}

/** ชื่อไฟล์ เช่น photobooth-คิว-12-2026-11-30.png */
export function exportFileName(label: string, now = new Date()): string {
  const d = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const safe = label.trim().replace(/[\\/:*?"<>|]+/g, "").replace(/\s+/g, "-").slice(0, 30);
  return `photobooth-${safe || "4x6"}-${d}.png`;
}

export type SaveResult = "shared" | "downloaded" | "cancelled";

/**
 * เซฟลงเครื่อง: มือถือที่แชร์ไฟล์ได้ → เปิดหน้าแชร์ของระบบ (เลือก "บันทึกรูปภาพ" หรือส่ง LINE ได้)
 * ที่เหลือ (คอม) → ดาวน์โหลดไฟล์
 */
export async function saveOrShare(blob: Blob, name: string, preferShare: boolean): Promise<SaveResult> {
  const file = new File([blob], name, { type: "image/png" });
  if (preferShare && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: "รูป 4×6 นิ้ว" });
      return "shared";
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return "cancelled";
      // แชร์ไม่ได้: ดาวน์โหลดแทน
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return "downloaded";
}
