import { alphaMask, dHash, findPieces, floodFillBackground, hasTransparency, looksTileable, matteRgba, type Box, type Rgba, removeHoles } from "./imageOps";

/**
 * นำเข้าไฟล์จากเครื่องพนักงาน → ชิ้นสติ๊กเกอร์ / พื้นหลัง พร้อมเก็บ (data URL)
 * ทำงานในเบราว์เซอร์ทั้งหมด ส่งขึ้นเฉพาะผลลัพธ์
 */

/** ด้านยาวสุดตอนประมวลผล (เร็วพอ และแยกชิ้นได้ละเอียดพอ) */
const WORK_SIDE = 1600;
const STICKER_SIDE = 512;
const TILE_SIDE = 512;
const COVER_SIDE = 1200;
/** เพดานขนาดเอกสาร Firestore (เผื่อช่องอื่น) */
const MAX_DATA_URL = 880_000;

export interface Candidate {
  key: string;
  type: "sticker" | "background";
  src: string;
  w: number;
  h: number;
  hash: string;
  name: string;
  category: string;
  file: string;
  mode?: "tile" | "cover";
  /** ข้อสังเกตอัตโนมัติ */
  flags: { small?: boolean; edge?: boolean; tooBig?: boolean };
  selected: boolean;
  /** รูปชิ้นก่อนตัดพื้น (ใช้ "คืน" ในหน้าต่างแก้ตัดพื้น) · อยู่ในเครื่องเท่านั้น ไม่บันทึก */
  orig?: string;
}

let seq = 0;
const key = () => `c${Date.now().toString(36)}${(seq++).toString(36)}`;

/** หมวดจากโฟลเดอร์ (เลือกทั้งโฟลเดอร์: ชื่อโฟลเดอร์ที่ไฟล์อยู่) */
export function categoryFromPath(relPath: string, fallback: string): string {
  const parts = relPath.split("/").filter(Boolean);
  return (parts.length >= 2 ? parts[parts.length - 2] : fallback).slice(0, 30) || fallback;
}

/** ชื่อจากชื่อไฟล์ (ตัดนามสกุล) */
export function nameFromFile(file: string): string {
  return file.replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ").trim().slice(0, 40) || "ไม่มีชื่อ";
}

async function loadRgba(file: Blob, maxSide = WORK_SIDE): Promise<{ rgba: Rgba; canvas: HTMLCanvasElement }> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bmp.width * k));
  canvas.height = Math.max(1, Math.round(bmp.height * k));
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  const id = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return { rgba: { data: id.data, width: id.width, height: id.height }, canvas };
}

/** ย่อ canvas ให้ด้านยาวไม่เกิน max */
function shrink(src: HTMLCanvasElement, max: number): HTMLCanvasElement {
  const k = Math.min(1, max / Math.max(src.width, src.height));
  if (k === 1) return src;
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(src.width * k));
  c.height = Math.max(1, Math.round(src.height * k));
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

/** แปลงเป็น data URL ไม่ให้เกินเพดานเอกสาร (ลดคุณภาพ/ขนาดทีละขั้น) */
function encode(c: HTMLCanvasElement, transparent: boolean): string {
  let canvas = c;
  for (let attempt = 0; attempt < 5; attempt++) {
    for (const q of [0.9, 0.8, 0.7]) {
      const webp = canvas.toDataURL("image/webp", q);
      const url = webp.startsWith("data:image/webp") ? webp : canvas.toDataURL(transparent ? "image/png" : "image/jpeg", q);
      if (url.length < MAX_DATA_URL) return url;
    }
    canvas = shrink(canvas, Math.round(Math.max(canvas.width, canvas.height) * 0.8));
  }
  return canvas.toDataURL("image/jpeg", 0.6);
}

/** canvas ที่แก้แล้ว → data URL ไม่เกินเพดานเอกสาร (หน้าต่างแก้ตัดพื้น) */
export const encodeCanvas = (c: HTMLCanvasElement) => encode(c, true);

/** ลายเซ็นภาพ (ย่อเป็น 9×8 เทา) */
function hashOf(c: HTMLCanvasElement): string {
  const t = document.createElement("canvas");
  t.width = 9;
  t.height = 8;
  const ctx = t.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, 9, 8);
  ctx.drawImage(c, 0, 0, 9, 8);
  const d = ctx.getImageData(0, 0, 9, 8).data;
  const g: number[] = [];
  for (let i = 0; i < 72; i++) g.push(d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114);
  return dHash(g);
}

/** ตัดชิ้นตามกรอบจากภาพที่ใส่ alpha/เกลี่ยขอบแล้ว แล้วย่อ */
function cutPiece(matted: Uint8ClampedArray, width: number, height: number, box: Box): HTMLCanvasElement {
  const pad = 2;
  const x0 = Math.max(0, box.x - pad);
  const y0 = Math.max(0, box.y - pad);
  const x1 = Math.min(width, box.x + box.w + pad);
  const y1 = Math.min(height, box.y + box.h + pad);
  const w = x1 - x0;
  const h = y1 - y0;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const img = new ImageData(w, h);
  for (let y = 0; y < h; y++) {
    const from = ((y0 + y) * width + x0) * 4;
    img.data.set(matted.subarray(from, from + w * 4), y * w * 4);
  }
  c.getContext("2d")!.putImageData(img, 0, 0);
  return shrink(c, STICKER_SIDE);
}

/**
 * ไฟล์สติ๊กเกอร์ (ภาพเดี่ยวหรือรูปชีต) → ชิ้นที่ตัดพื้นแล้ว
 * PNG โปร่งใส: แยกชิ้นจาก alpha · พื้นทึบ: ตัดพื้นแบบเติมสีจากขอบ (พื้นไล่สีได้ เลือกลบเงาได้) แล้วแยกชิ้น
 */
export async function stickerCandidates(file: File, category: string, tolerance = 32, opts: { shadows?: boolean; holes?: boolean } = {}): Promise<Candidate[]> {
  const { rgba } = await loadRgba(file);
  const transparent = hasTransparency(rgba);
  let mask = transparent ? alphaMask(rgba) : floodFillBackground(rgba, tolerance, { shadows: opts.shadows });
  // รูตรงกลาง (โดนัท/รูกระดุม) ที่เทสีจากขอบไม่ถึง
  if (!transparent && opts.holes !== false) mask = removeHoles(rgba, mask, { tolerance });
  // พื้นทึบ: เกลี่ยขอบ ถอดสีพื้นที่ผสมอยู่ออก · PNG โปร่งใส: คง alpha เดิม
  const matted = matteRgba(rgba, mask, !transparent);
  let boxes = findPieces(mask, rgba.width, rgba.height);
  // ไม่เจอชิ้น (เช่นภาพเต็มกรอบ) ใช้ทั้งภาพ
  if (!boxes.length) boxes = [{ x: 0, y: 0, w: rgba.width, h: rgba.height, area: rgba.width * rgba.height }];
  const base = nameFromFile(file.name);
  return boxes.map((b, i) => {
    const c = cutPiece(matted, rgba.width, rgba.height, b);
    const raw = cutPiece(rgba.data, rgba.width, rgba.height, b);
    const coverage = b.area / (b.w * b.h);
    return {
      key: key(),
      type: "sticker",
      src: encode(c, true),
      w: c.width,
      h: c.height,
      hash: hashOf(c),
      name: boxes.length > 1 ? `${base} ${i + 1}` : base,
      category,
      file: file.name,
      flags: { small: Math.max(b.w, b.h) < 64, edge: !transparent && coverage > 0.97 },
      selected: true,
      orig: raw.toDataURL("image/png"),
    };
  });
}

/** ไฟล์พื้นหลัง → ปูลาย (ขอบต่อกันเนียน) หรือเต็มบอร์ด */
export async function backgroundCandidate(file: File, category: string): Promise<Candidate> {
  const { rgba, canvas } = await loadRgba(file, 2000);
  const mode = looksTileable(rgba) ? "tile" : "cover";
  const c = shrink(canvas, mode === "tile" ? TILE_SIDE : COVER_SIDE);
  return {
    key: key(),
    type: "background",
    src: encode(c, false),
    w: c.width,
    h: c.height,
    hash: hashOf(c),
    name: nameFromFile(file.name),
    category,
    file: file.name,
    mode,
    flags: {},
    selected: true,
  };
}
