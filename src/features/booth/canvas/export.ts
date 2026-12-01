import { boardSize, EXPORT_SCALE } from "../model/board";
import type { Board, CutLine } from "../model/types";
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

/** ความยาวขีดนำตัด (หน่วยบอร์ด: 300 หน่วย = 4 นิ้ว → ~3 หน่วยต่อมม.) ≈ 4 มม. */
const MARK_LEN = 12;
const EDGE_EPS = 1;

/**
 * ขีดนำตัดสำหรับร้าน: ขีดสั้นที่ขอบกระดาษทั้งสองฝั่งของแนวตัด ไม่ลากผ่านกลางรูป (ตัดแล้วไม่เหลือรอย)
 * วาดเฉพาะปลายเส้นที่อยู่บนขอบกระดาษ (ปลายที่อยู่กลางแผ่น เช่น จุดตัดกัน ไม่วาด)
 */
export function cutMarks(cuts: CutLine[], w: number, h: number, len = MARK_LEN): { x1: number; y1: number; x2: number; y2: number }[] {
  const onEdge = (x: number, y: number) => x <= EDGE_EPS || y <= EDGE_EPS || x >= w - EDGE_EPS || y >= h - EDGE_EPS;
  const out: { x1: number; y1: number; x2: number; y2: number }[] = [];
  for (const c of cuts) {
    const dx = c.x2 - c.x1;
    const dy = c.y2 - c.y1;
    const d = Math.hypot(dx, dy);
    if (d < 1) continue;
    const ux = dx / d;
    const uy = dy / d;
    const l = Math.min(len, d / 2);
    if (onEdge(c.x1, c.y1)) out.push({ x1: c.x1, y1: c.y1, x2: c.x1 + ux * l, y2: c.y1 + uy * l });
    if (onEdge(c.x2, c.y2)) out.push({ x1: c.x2, y1: c.y2, x2: c.x2 - ux * l, y2: c.y2 - uy * l });
  }
  return out;
}

/**
 * ส่งให้ร้าน (ข้อ 29): JPEG 1200×1800 ไม่เกิน maxChars (เพดานเอกสาร Firestore) · ลดคุณภาพทีละขั้นถ้าใหญ่เกิน
 * พร้อมรูปย่อเล็ก ๆ ไว้แสดงในรายการ "รูปของฉัน"
 */
export async function exportBoardJpeg(board: Board, photos: PhotoMap, fonts: DrawOptions["fonts"], maxChars = 900_000): Promise<{ jpeg: string; thumb: string }> {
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
  // JPEG ไม่มีพื้นใส: ปูขาวก่อน
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(EXPORT_SCALE, 0, 0, EXPORT_SCALE, 0, 0);
  drawBoard(ctx, board, { pxPerUnit: EXPORT_SCALE, photos, fonts, guides: false });
  // รูปย่อของลูกค้า: ไม่มีขีดนำตัด
  const t = document.createElement("canvas");
  const k = 160 / Math.max(canvas.width, canvas.height);
  t.width = Math.round(canvas.width * k);
  t.height = Math.round(canvas.height * k);
  t.getContext("2d")?.drawImage(canvas, 0, 0, t.width, t.height);
  // ไฟล์ที่ร้านปริ้น: ขีดนำตัดที่ขอบ (เฉพาะแบบที่ตัดแบ่ง)
  const marks = cutMarks(board.cuts, w, h);
  if (marks.length) {
    ctx.save();
    ctx.strokeStyle = "#8a8a8a";
    ctx.lineWidth = 1;
    ctx.lineCap = "butt";
    for (const m of marks) {
      ctx.beginPath();
      ctx.moveTo(m.x1, m.y1);
      ctx.lineTo(m.x2, m.y2);
      ctx.stroke();
    }
    ctx.restore();
  }
  let jpeg = "";
  for (const q of [0.92, 0.85, 0.78, 0.7, 0.6, 0.5]) {
    jpeg = canvas.toDataURL("image/jpeg", q);
    if (jpeg.length <= maxChars) break;
  }
  if (jpeg.length > maxChars) throw new Error("too-large");
  return { jpeg, thumb: t.toDataURL("image/jpeg", 0.7) };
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
