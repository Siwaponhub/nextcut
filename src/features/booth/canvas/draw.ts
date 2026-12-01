import { boardSize, frameCells, frameFit } from "../model/board";
import { FRAME_SPECS, isFrameStyle, shapePath } from "../model/frames";
import { photoPlacement } from "../model/photoFit";
import { fontDef } from "../model/fonts";
import { graphemes, LABEL_TEXT, LINE_HEIGHT } from "../model/text";
import type { Board, FrameItem, Item, PaperItem, PhotoFit, PhotoSlot, TextSlot } from "../model/types";
import { libId } from "@/features/library/types";
import { getBackground } from "./builtin";
import { libraryAsset, type LoadedAsset } from "./library";
import { edgePoints } from "./paperEdge";
import { boardPieces, clipPiece } from "../model/linked";
import { arcAngle, canCurve, fxColor, stylePad, textStyle } from "../model/textStyle";

/** รูปที่โหลดแล้ว (id → รูป) */
export type PhotoSource = CanvasImageSource & { width: number; height: number };
export type PhotoMap = Map<string, PhotoSource>;

export interface DrawOptions {
  /** พิกเซลต่อหน่วยออกแบบ (รวม devicePixelRatio แล้ว) */
  pxPerUnit: number;
  photos: PhotoMap;
  /** ฟอนต์ที่โหลดแล้ว: หัวข้อ (Mitr) และเนื้อความ/ลายมือ (Mali) · byId = ฟอนต์ที่ลูกค้าเลือก (id → ชื่อตระกูลใน CSS) */
  fonts: { head: string; body: string; byId?: (id: string) => string | undefined };
  /** เส้นตัดและช่องว่าง (แสดงบนจอเท่านั้น ไม่พิมพ์) */
  guides: boolean;
  /** ชิ้นที่เลือก: เส้นประวาดชั้นบนสุดเสมอ (เห็นแม้ถูกชิ้นอื่นบัง) · cssPx = หน่วยบอร์ดต่อ 1 พิกเซล CSS */
  selection?: { id: string; name: string; cssPx: number; warn?: boolean; color?: string };
}

const INK = "#4A2B37";
const EMPTY = "#E4ECF3";
const EMPTY_FG = "#C5D5E3";

// ---------- พื้นหลัง / ลาย ----------

const patternCache = new Map<string, CanvasPattern>();

/** ลายแบบปู (สร้างชิ้นลายที่ความละเอียดตรงกับจอ แล้วย่อกลับด้วย setTransform ให้คม) */
export function patternFor(ctx: CanvasRenderingContext2D, id: string, pxPerUnit: number): CanvasPattern | string {
  const lib = libId(id) ? libraryAsset(libId(id)!) : undefined;
  if (lib) return libraryPattern(ctx, lib, pxPerUnit);
  const bg = getBackground(id);
  const key = `${bg.id}@${pxPerUnit.toFixed(3)}`;
  const hit = patternCache.get(key);
  if (hit) return hit;
  const size = Math.max(1, Math.round(bg.tile * pxPerUnit));
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const tctx = c.getContext("2d");
  if (!tctx) return "#FFF4E3";
  tctx.scale(size / bg.tile, size / bg.tile);
  bg.draw(tctx, bg.tile);
  const p = ctx.createPattern(c, "repeat");
  if (!p) return "#FFF4E3";
  p.setTransform(new DOMMatrix().scale(bg.tile / size));
  if (patternCache.size > 64) patternCache.clear();
  patternCache.set(key, p);
  return p;
}

/** ลายจากรูปของร้าน: ปูด้วยขนาดลายที่ตั้งไว้ (หน่วยบอร์ด) · แบบเต็มบอร์ดใช้เป็นลายผืนใหญ่ */
function libraryPattern(ctx: CanvasRenderingContext2D, lib: LoadedAsset, pxPerUnit: number): CanvasPattern | string {
  const key = `lib:${lib.asset.id}:${lib.asset.src.length}:${lib.asset.tile ?? 0}@${pxPerUnit.toFixed(3)}`;
  const hit = patternCache.get(key);
  if (hit) return hit;
  const units = lib.asset.mode === "cover" ? 300 : (lib.asset.tile ?? 60);
  const p = ctx.createPattern(lib.img, "repeat");
  if (!p) return "#FFF4E3";
  p.setTransform(new DOMMatrix().scale(units / lib.img.naturalWidth));
  if (patternCache.size > 64) patternCache.clear();
  patternCache.set(key, p);
  return p;
}

/** พื้นหลังทั้งบอร์ดแบบเต็มบอร์ด (cover): ครอบตัดให้เต็มบอร์ด */
function drawCoverBackground(ctx: CanvasRenderingContext2D, img: HTMLImageElement, w: number, h: number) {
  const k = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const dw = img.naturalWidth * k;
  const dh = img.naturalHeight * k;
  ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
}

// ---------- รูปในช่อง ----------

/** วาดรูปแบบ cover ในกรอบ (x,y,w,h) ตามการเลื่อน/ซูม/หมุน (ช่องถูกตัดขอบไว้แล้ว) */
function drawPhotoCover(ctx: CanvasRenderingContext2D, img: PhotoSource, x: number, y: number, w: number, h: number, fit: PhotoFit) {
  const p = photoPlacement({ w, h }, { w: img.width, h: img.height }, fit);
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  if (p.angle) ctx.rotate(p.angle);
  ctx.drawImage(img, p.ox - p.w / 2, p.oy - p.h / 2, p.w, p.h);
  ctx.restore();
}

/** ช่องว่าง: พื้นอ่อน + รูปคน */
function drawEmptyCell(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = EMPTY;
  ctx.fillRect(x, y, w, h);
  const r = Math.min(w, h) * 0.14;
  ctx.fillStyle = EMPTY_FG;
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h * 0.42, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x + w / 2, y + h * 0.42 + r * 2.7, r * 2, r * 1.4, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawCell(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, photoId: string | null, fit: PhotoFit, o: DrawOptions) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(w, h) * 0.03);
  ctx.clip();
  const img = photoId ? o.photos.get(photoId) : undefined;
  if (img) drawPhotoCover(ctx, img, x, y, w, h, fit);
  else drawEmptyCell(ctx, x, y, w, h);
  ctx.restore();
}

function drawSlot(ctx: CanvasRenderingContext2D, s: PhotoSlot, o: DrawOptions) {
  drawCell(ctx, s.x, s.y, s.w, s.h, s.photoId, s.fit, o);
}

function drawTextSlot(ctx: CanvasRenderingContext2D, t: TextSlot, o: DrawOptions) {
  if (!t.text.trim()) return;
  ctx.save();
  ctx.fillStyle = INK;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `600 ${t.size}px ${o.fonts.body}`;
  ctx.fillText(t.text, t.x + t.w / 2, t.y + t.h / 2, t.w);
  ctx.restore();
}

// ---------- ชิ้นที่ลากได้ ----------

function shadow(ctx: CanvasRenderingContext2D, o: DrawOptions, blur = 3, dy = 1.5, alpha = 0.22) {
  ctx.shadowColor = `rgba(0,0,0,${alpha})`;
  ctx.shadowBlur = blur * o.pxPerUnit;
  ctx.shadowOffsetY = dy * o.pxPerUnit;
}

function noShadow(ctx: CanvasRenderingContext2D) {
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
}

function drawFrame(ctx: CanvasRenderingContext2D, it: FrameItem, o: DrawOptions) {
  const spec = it.kind === "frame" ? FRAME_SPECS[isFrameStyle(it.style) ? it.style : "instaxMini"] : null;
  const x0 = -it.w / 2;
  const y0 = -it.h / 2;
  shadow(ctx, o);
  ctx.fillStyle = it.color;
  if (spec) {
    ctx.beginPath();
    shapePath(ctx, spec.body, x0, y0, it.w, it.h);
    ctx.fill();
  } else ctx.fillRect(x0, y0, it.w, it.h);
  noShadow(ctx);
  if (spec?.extra === "sprockets") drawSprockets(ctx, it);
  frameCells(it).forEach((c, i) => {
    if (!spec || spec.cell === "rect") return drawCell(ctx, c.x, c.y, c.w, c.h, it.photos[i] ?? null, frameFit(it, i), o);
    // ช่องทรงวงกลม/หัวใจ/โค้ง: ตัดขอบตามรูปทรงก่อนวาดรูป
    ctx.save();
    ctx.beginPath();
    shapePath(ctx, spec.cell, c.x, c.y, c.w, c.h);
    ctx.clip();
    drawCell(ctx, c.x, c.y, c.w, c.h, it.photos[i] ?? null, frameFit(it, i), o);
    ctx.restore();
  });
  if (spec?.extra === "tape") drawTape(ctx, it);
}

/** รูหนามเตยสองข้างของฟิล์ม */
function drawSprockets(ctx: CanvasRenderingContext2D, it: FrameItem) {
  const hw = it.w * 0.07;
  const hh = it.w * 0.05;
  const step = hh * 2.2;
  const n = Math.floor((it.h - step) / step);
  const top = -it.h / 2 + (it.h - n * step) / 2 + (step - hh) / 2;
  ctx.fillStyle = "#f4efe6";
  for (const cx of [-it.w / 2 + it.w * 0.065, it.w / 2 - it.w * 0.065 - hw]) {
    for (let i = 0; i < n; i++) {
      ctx.beginPath();
      ctx.roundRect(cx, top + i * step, hw, hh, hh * 0.25);
      ctx.fill();
    }
  }
}

/** เทปใสแปะสองมุม (ซ้ายบน / ขวาล่าง) */
function drawTape(ctx: CanvasRenderingContext2D, it: FrameItem) {
  const tw = it.w * 0.34;
  const th = it.w * 0.11;
  ctx.fillStyle = "rgba(246, 232, 196, 0.72)";
  const spots: [number, number][] = [
    [-it.w / 2 + tw * 0.18, -it.h / 2 + th * 0.2],
    [it.w / 2 - tw * 0.18, it.h / 2 - th * 0.2],
  ];
  for (const [x, y] of spots) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((-35 * Math.PI) / 180);
    ctx.fillRect(-tw / 2, -th / 2, tw, th);
    ctx.restore();
  }
}

function drawSticker(ctx: CanvasRenderingContext2D, it: Item & { kind: "sticker" }, o: DrawOptions) {
  const lid = libId(it.assetId);
  if (lid) {
    const lib = libraryAsset(lid);
    if (!lib) return;
    shadow(ctx, o, 3, 1.5, 0.22);
    ctx.drawImage(lib.img, -it.w / 2, -it.h / 2, it.w, it.h);
    noShadow(ctx);
    return;
  }
  // สติ๊กเกอร์ในแอปเดิม (ลบแล้ว · ร้านนำเข้าเอง): ไม่วาด
}

function drawLabel(ctx: CanvasRenderingContext2D, it: Item & { kind: "label" }, o: DrawOptions) {
  const { w, h } = it;
  const r = h * 0.14;
  const n = Math.max(3, Math.round(w / (r * 2.4)));
  shadow(ctx, o);
  ctx.fillStyle = it.fill;
  ctx.beginPath();
  ctx.rect(-w / 2, -h / 2, w, h);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (w / n) * (i + 0.5);
    ctx.moveTo(x + r, -h / 2);
    ctx.arc(x, -h / 2, r, 0, Math.PI * 2);
    ctx.moveTo(x + r, h / 2);
    ctx.arc(x, h / 2, r, 0, Math.PI * 2);
  }
  ctx.fill();
  noShadow(ctx);
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.fillRect(-w / 2 + h * 0.18, -h / 2 + h * 0.16, w - h * 0.36, h * 0.68);
  ctx.fillStyle = it.ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = fontCss(o, it.font, h * LABEL_TEXT);
  ctx.fillText(it.text, 0, h * 0.02, w - h * 0.5);
}

/** ชื่อตระกูลฟอนต์สำหรับ canvas จาก id ฟอนต์ของชิ้น */
export function fontFamily(o: Pick<DrawOptions, "fonts">, id: string | undefined): string {
  if (!id) return o.fonts.body;
  return o.fonts.byId?.(id) ?? (id === "Mitr" ? o.fonts.head : o.fonts.body);
}

/** ค่า ctx.font ของชิ้น: น้ำหนักตามฟอนต์ที่ฝังไว้ (ไม่มี = 600 แบบเดิม) */
export function fontCss(o: Pick<DrawOptions, "fonts">, id: string | undefined, px: number): string {
  return `${fontDef(id)?.weight ?? 600} ${px}px ${fontFamily(o, id)}`;
}

/**
 * ข้อความ + ลูกเล่น (model/textStyle.ts) · วาด 2 รอบ: ชั้นหลัง (ขอบ/เงา/แถบ) ของทุกบรรทัดก่อน แล้วค่อยตัวอักษร
 * โค้ง: วางทีละตัวอักษรบนส่วนโค้งของวงกลม (เฉพาะบรรทัดเดียว)
 */
function drawText(ctx: CanvasRenderingContext2D, it: Item & { kind: "text" }, o: DrawOptions) {
  const size = it.size ?? it.h * 0.72;
  const style = textStyle(it);
  const fx = fxColor(it);
  const pad = size * (0.25 + stylePad(style));
  const maxW = Math.max(1, it.w - pad * 2);
  // จัดกึ่งกลางเอง (textAlign "left" + วัดความกว้าง) และบีบเองด้วย scale: Safari บน iPhone วาด
  // textAlign "center" + maxWidth เพี้ยน (ข้อความไปเริ่มที่กลางกล่อง)
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.font = fontCss(o, it.font, size);
  ctx.lineJoin = "round";
  const px = o.pxPerUnit * it.s;

  /** ชั้นหลังของข้อความที่เริ่มที่ x (ขอบซ้าย) กว้าง tw */
  const back = (t: string, x: number, y: number, tw: number) => {
    switch (style) {
      case "outline":
        ctx.strokeStyle = fx;
        ctx.lineWidth = size * 0.17;
        ctx.strokeText(t, x, y);
        break;
      case "sticker":
        ctx.save();
        ctx.shadowColor = "rgba(0,0,0,0.25)";
        ctx.shadowBlur = size * 0.12 * px;
        ctx.shadowOffsetY = size * 0.05 * px;
        ctx.strokeStyle = fx;
        ctx.lineWidth = size * 0.34;
        ctx.strokeText(t, x, y);
        ctx.restore();
        break;
      case "pop":
        ctx.fillStyle = fx;
        for (let k = 3; k >= 1; k--) ctx.fillText(t, x + k * size * 0.035, y + k * size * 0.035);
        break;
      case "marker":
        ctx.fillStyle = fx;
        ctx.beginPath();
        ctx.roundRect(x - size * 0.12, y - size * 0.02, tw + size * 0.24, size * 0.46, size * 0.1);
        ctx.fill();
        break;
      case "glow":
        ctx.save();
        ctx.shadowColor = fx;
        ctx.shadowBlur = size * 0.45 * px;
        ctx.fillStyle = fx;
        ctx.fillText(t, x, y);
        ctx.fillText(t, x, y);
        ctx.restore();
        break;
    }
  };
  const front = (t: string, x: number, y: number) => {
    ctx.fillStyle = it.color;
    ctx.fillText(t, x, y);
  };
  /** วาดข้อความกึ่งกลางที่ (cx, y) · กว้างเกิน mw = บีบแนวนอน */
  const run = (layer: "back" | "front", t: string, cx: number, y: number, mw = Infinity) => {
    const tw = ctx.measureText(t).width;
    const k = tw > mw ? mw / tw : 1;
    ctx.save();
    ctx.translate(cx, y);
    if (k < 1) ctx.scale(k, 1);
    if (layer === "back") back(t, -tw / 2, 0, tw);
    else front(t, -tw / 2, 0);
    ctx.restore();
  };

  if (it.curve && canCurve(it.text)) {
    const chars = graphemes(it.text);
    const widths = chars.map((c) => ctx.measureText(c).width);
    const W = Math.max(widths.reduce((a, b) => a + b, 0), 1);
    const a = arcAngle(it.curve);
    if (Math.abs(a) >= 0.01) {
      const A = Math.abs(a);
      const sgn = Math.sign(a);
      const R = W / A;
      const cyc = (R * (1 + Math.cos(A / 2))) / 2;
      const place = (layer: "back" | "front") => {
        let cum = 0;
        chars.forEach((c, i) => {
          const th = -A / 2 + (cum + widths[i] / 2) / R;
          cum += widths[i];
          ctx.save();
          ctx.translate(R * Math.sin(th), sgn * (cyc - R * Math.cos(th)));
          ctx.rotate(sgn * th);
          run(layer, c, 0, 0);
          ctx.restore();
        });
      };
      place("back");
      place("front");
      return;
    }
  }
  const lines = it.text.split("\n");
  const lh = size * LINE_HEIGHT;
  const ys = lines.map((_, i) => (i - (lines.length - 1) / 2) * lh);
  lines.forEach((line, i) => run("back", line, 0, ys[i], maxW));
  lines.forEach((line, i) => run("front", line, 0, ys[i], maxW));
}

const BEAD_COLORS = ["#FFFFFF", "#FFD6E0", "#CFE9FF", "#FFF1B8", "#DDF4E9"];

function drawBeads(ctx: CanvasRenderingContext2D, it: Item & { kind: "beads" }, o: DrawOptions) {
  const chars = graphemes(it.text).slice(0, 12);
  const d = Math.min(it.h, it.w / Math.max(1, chars.length));
  const r = d * 0.42;
  const start = -((chars.length - 1) * d) / 2;
  ctx.strokeStyle = "rgba(74,43,55,0.5)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(start - r, 0);
  ctx.lineTo(-start + r, 0);
  ctx.stroke();
  chars.forEach((ch, i) => {
    const x = start + i * d;
    shadow(ctx, o, 1.5, 0.8, 0.2);
    ctx.fillStyle = BEAD_COLORS[i % BEAD_COLORS.length];
    ctx.beginPath();
    ctx.arc(x, 0, r, 0, Math.PI * 2);
    ctx.fill();
    noShadow(ctx);
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(0.8, r * 0.16);
    ctx.stroke();
    ctx.fillStyle = "#2B1B22";
    ctx.font = `700 ${r * 1.1}px ${o.fonts.head}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(ch, x, r * 0.06);
  });
}

function edgePath(pts: { x: number; y: number }[]): Path2D {
  const p = new Path2D();
  pts.forEach((pt, i) => (i ? p.lineTo(pt.x, pt.y) : p.moveTo(pt.x, pt.y)));
  p.closePath();
  return p;
}

function drawPaper(ctx: CanvasRenderingContext2D, it: PaperItem, o: DrawOptions) {
  const sides = it.tornSides === "auto" ? { t: true, r: true, b: true, l: true } : it.tornSides;
  let body: Path2D;
  if (it.edge === "round") {
    body = new Path2D();
    body.roundRect(-it.w / 2, -it.h / 2, it.w, it.h, Math.min(10, it.w / 6));
  } else {
    // ชั้นเยื่อกระดาษ (ขาวนวล) ใต้ลาย ให้ขอบที่ขาดเห็นเป็นแถบขาว
    if (it.edge === "torn") {
      shadow(ctx, o, 2.5, 1.2, 0.2);
      ctx.fillStyle = "#FFFDF8";
      ctx.fill(edgePath(edgePoints(it.w, it.h, "torn", sides, 1.4, it.seed)));
      noShadow(ctx);
    }
    body = edgePath(edgePoints(it.w, it.h, it.edge, sides, 4.2, it.seed + 3));
  }
  if (it.edge !== "torn") shadow(ctx, o, 2.5, 1.2, 0.2);
  ctx.fillStyle = patternFor(ctx, it.bgId, o.pxPerUnit * it.s);
  ctx.fill(body);
  noShadow(ctx);
}

export function drawItem(ctx: CanvasRenderingContext2D, it: Item, o: DrawOptions) {
  ctx.save();
  ctx.translate(it.x, it.y);
  ctx.rotate((it.rot * Math.PI) / 180);
  ctx.scale(it.s, it.s);
  switch (it.kind) {
    case "polaroid":
    case "strip":
    case "frame":
      drawFrame(ctx, it, o);
      break;
    case "sticker":
      drawSticker(ctx, it, o);
      break;
    case "label":
      drawLabel(ctx, it, o);
      break;
    case "text":
      drawText(ctx, it, o);
      break;
    case "beads":
      drawBeads(ctx, it, o);
      break;
    case "paper":
      drawPaper(ctx, it, o);
      break;
  }
  ctx.restore();
}

/**
 * วาดบอร์ดทั้งใบ: พื้นหลัง → ช่องรูปของแบบ → ข้อความของแบบ → ชิ้นอิสระตามชั้น → (เส้นตัด เฉพาะบนจอ)
 * ctx ต้องตั้งให้ 1 หน่วย = pxPerUnit พิกเซลไว้แล้ว
 */
export function drawBoard(ctx: CanvasRenderingContext2D, board: Board, o: DrawOptions) {
  const { w, h } = boardSize(board.orientation);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  const bgLib = libId(board.background) ? libraryAsset(libId(board.background)!) : undefined;
  if (bgLib?.asset.mode === "cover") drawCoverBackground(ctx, bgLib.img, w, h);
  else {
    ctx.fillStyle = patternFor(ctx, board.background, o.pxPerUnit);
    ctx.fillRect(0, 0, w, h);
  }
  board.slots.forEach((s) => drawSlot(ctx, s, o));
  board.texts.forEach((t) => drawTextSlot(ctx, t, o));
  // แบบตัดแบ่ง: แต่ละชิ้นแสดงเฉพาะในใบของตัวเอง · ถึงเส้นตัดแล้วหายไปเลย (รวมตอนลาก/เลือกอยู่)
  const pieces = board.cuts.length ? boardPieces(board) : [];
  board.items.forEach((it) => {
    const q = clipPiece(pieces, it);
    if (!q) return drawItem(ctx, it, o);
    ctx.save();
    ctx.beginPath();
    ctx.rect(q.x, q.y, q.w, q.h);
    ctx.clip();
    drawItem(ctx, it, o);
    ctx.restore();
  });
  if (o.guides) {
    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = "rgba(74,43,55,0.55)";
    ctx.lineWidth = 1.2;
    board.cuts.forEach((c) => {
      ctx.beginPath();
      ctx.moveTo(c.x1, c.y1);
      ctx.lineTo(c.x2, c.y2);
      ctx.stroke();
    });
    ctx.setLineDash([]);
  }
  if (o.selection) {
    const selId = o.selection.id;
    const item = board.items.find((it) => it.id === selId);
    const slot = item ? undefined : board.slots.find((sl) => sl.id === selId);
    // ช่องรูปของแบบ: วาดเหมือนชิ้นที่ไม่หมุน (กึ่งกลาง + ขนาดช่อง)
    const target = item ?? (slot ? ({ x: slot.x + slot.w / 2, y: slot.y + slot.h / 2, w: slot.w, h: slot.h, s: 1, rot: 0 } as Item) : null);
    if (target) {
      // ชิ้นที่ผูกกันทุกใบ: เส้นประรอบทุกสำเนา
      const group = target.link?.group;
      if (group) board.items.filter((x) => x.link?.group === group && x.id !== target.id).forEach((x) => drawSelection(ctx, x, o.selection!));
      drawSelection(ctx, target, o.selection);
    }
  }
  ctx.restore();
}

/** เส้นประรอบชิ้นที่เลือก (ไม่มีป้ายชื่อบนบอร์ด · ชื่ออยู่ที่หัวแผงควบคุม) */
function drawSelection(ctx: CanvasRenderingContext2D, it: Item, sel: NonNullable<DrawOptions["selection"]>) {
  const px = sel.cssPx;
  const color = sel.warn ? "#C2382D" : sel.color ?? "#FF5C8A";
  ctx.save();
  ctx.translate(it.x, it.y);
  ctx.rotate((it.rot * Math.PI) / 180);
  const hw = (it.w * it.s) / 2 + 4 * px;
  const hh = (it.h * it.s) / 2 + 4 * px;
  ctx.lineWidth = 2 * px;
  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  ctx.strokeRect(-hw, -hh, hw * 2, hh * 2);
  ctx.setLineDash([5 * px, 4 * px]);
  ctx.strokeStyle = color;
  ctx.strokeRect(-hw, -hh, hw * 2, hh * 2);
  ctx.restore();
}
