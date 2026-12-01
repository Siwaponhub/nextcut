/**
 * ของตกแต่งชุดตั้งต้นที่วาดด้วยโค้ด (ไม่ต้องโหลดไฟล์) · พื้นหลัง/กระดาษลาย และสติ๊กเกอร์
 * ของที่ร้านนำเข้า (ส่วน C) จะมาเป็นรูปภาพแทน แต่ใช้ id แบบเดียวกัน
 */

export interface BuiltinBackground {
  id: string;
  name: string;
  /** ขนาดลายหนึ่งชิ้น (หน่วยออกแบบ) */
  tile: number;
  /** วาดลายหนึ่งชิ้นในพื้นที่ tile×tile */
  draw(ctx: CanvasRenderingContext2D, t: number): void;
}

export const BACKGROUNDS: BuiltinBackground[] = [
  {
    id: "cream",
    name: "ครีมเรียบ",
    tile: 16,
    draw(ctx, t) {
      ctx.fillStyle = "#FFF4E3";
      ctx.fillRect(0, 0, t, t);
    },
  },
  {
    id: "white",
    name: "ขาว",
    tile: 16,
    draw(ctx, t) {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, t, t);
    },
  },
  {
    id: "dots-pink",
    name: "จุดชมพู",
    tile: 16,
    draw(ctx, t) {
      ctx.fillStyle = "#FBE3EA";
      ctx.fillRect(0, 0, t, t);
      ctx.fillStyle = "#F4A9C0";
      ctx.beginPath();
      ctx.arc(t / 2, t / 2, t * 0.19, 0, Math.PI * 2);
      ctx.fill();
    },
  },
  {
    id: "gingham-blue",
    name: "ตารางฟ้า",
    tile: 18,
    draw(ctx, t) {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, t, t);
      ctx.fillStyle = "rgba(156,195,230,0.45)";
      ctx.fillRect(0, 0, t / 2, t);
      ctx.fillRect(0, 0, t, t / 2);
    },
  },
  {
    id: "stripe-blue",
    name: "ทางทแยงฟ้า",
    tile: 14,
    draw(ctx, t) {
      ctx.fillStyle = "#CFE5F5";
      ctx.fillRect(0, 0, t, t);
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = t * 0.28;
      ctx.beginPath();
      for (const o of [-t, 0, t]) {
        ctx.moveTo(o, t);
        ctx.lineTo(o + t, 0);
      }
      ctx.stroke();
    },
  },
  {
    id: "cow",
    name: "ลายวัว",
    tile: 40,
    draw(ctx, t) {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, t, t);
      ctx.fillStyle = "#2B2B2B";
      const k = t / 30;
      const p = new Path2D("M4 5c5-3 10 1 8 6s-8 3-9 0 0-4 1-6zM19 16c6-2 10 3 7 7s-9 2-9-2 1-4 2-5z");
      ctx.save();
      ctx.scale(k, k);
      ctx.fill(p);
      ctx.restore();
    },
  },
  {
    id: "flowers",
    name: "ดอกไม้เล็ก",
    tile: 22,
    draw(ctx, t) {
      ctx.fillStyle = "#FFF6E0";
      ctx.fillRect(0, 0, t, t);
      const c = t / 2;
      const r = t * 0.12;
      ctx.fillStyle = "#F4A9C0";
      for (const [dx, dy] of [
        [0, -1],
        [1, 0],
        [0, 1],
        [-1, 0],
      ]) {
        ctx.beginPath();
        ctx.arc(c + dx * r * 1.25, c + dy * r * 1.25, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "#FFE08A";
      ctx.beginPath();
      ctx.arc(c, c, r * 0.8, 0, Math.PI * 2);
      ctx.fill();
    },
  },
  {
    id: "mint",
    name: "มินต์เรียบ",
    tile: 16,
    draw(ctx, t) {
      ctx.fillStyle = "#BDEBD8";
      ctx.fillRect(0, 0, t, t);
    },
  },
];

/** รอยเท้าแมวหนึ่งรอยที่ (x, y) ขนาด k (ใช้กับกระดาษลาย) */
function pawAt(ctx: CanvasRenderingContext2D, x: number, y: number, k: number, rot: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(k, k);
  ctx.beginPath();
  ctx.ellipse(0, 3, 5.2, 4.4, 0, 0, Math.PI * 2);
  for (const [ex, ey] of [[-5.6, -3.2], [-2, -6.6], [2, -6.6], [5.6, -3.2]]) {
    ctx.moveTo(ex + 2, ey);
    ctx.ellipse(ex, ey, 2, 2.5, 0, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.restore();
}

BACKGROUNDS.push(
  {
    id: "cat-tabby",
    name: "ลายสลิดส้ม",
    tile: 28,
    draw(ctx, t) {
      ctx.fillStyle = "#FFB36B";
      ctx.fillRect(0, 0, t, t);
      ctx.fillStyle = "#E9852E";
      // ลายสลิดเป็นคลื่นแนวนอน ต่อกันเนียนทุกด้าน
      for (const y0 of [t * 0.25, t * 0.75]) {
        ctx.beginPath();
        ctx.moveTo(0, y0 - t * 0.06);
        ctx.bezierCurveTo(t * 0.33, y0 - t * 0.16, t * 0.66, y0 + t * 0.04, t, y0 - t * 0.06);
        ctx.lineTo(t, y0 + t * 0.05);
        ctx.bezierCurveTo(t * 0.66, y0 + t * 0.15, t * 0.33, y0 - t * 0.05, 0, y0 + t * 0.05);
        ctx.closePath();
        ctx.fill();
      }
    },
  },
  {
    id: "cat-paws",
    name: "ลายรอยเท้า",
    tile: 30,
    draw(ctx, t) {
      ctx.fillStyle = "#FFF6EC";
      ctx.fillRect(0, 0, t, t);
      ctx.fillStyle = "#FFC48A";
      pawAt(ctx, t * 0.27, t * 0.3, t / 38, -0.3);
      pawAt(ctx, t * 0.75, t * 0.76, t / 38, 0.28);
    },
  },
);

export function getBackground(id: string): BuiltinBackground {
  return BACKGROUNDS.find((b) => b.id === id) ?? BACKGROUNDS[0];
}

export interface BuiltinSticker {
  id: string;
  name: string;
  /** SVG path ใน viewBox 100×100 พร้อมสี (วาดตามลำดับ) */
  parts: { d: string; fill: string; stroke?: string; width?: number }[];
  /** เงานูน (สักหลาด/เพชร) */
  raised?: boolean;
  /** ชุด (แท็บแยกในถาด) */
  set?: "cat";
}

const circle = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;

export const STICKERS: BuiltinSticker[] = [
  {
    id: "star",
    name: "ดาว",
    raised: true,
    parts: [{ d: "M50 6 61.2 34.6 91.8 36.4 68.1 55.9 75.9 85.6 50 69 24.1 85.6 31.9 55.9 8.2 36.4 38.8 34.6Z", fill: "#FFE08A", stroke: "#E8B83A", width: 3 }],
  },
  {
    id: "heart",
    name: "หัวใจ",
    raised: true,
    parts: [
      { d: "M50 88C8 56 18 16 50 38 82 16 92 56 50 88Z", fill: "#B28DFF", stroke: "#6E4BC4", width: 3 },
      { d: "M25 34a8 5 0 1 0 16 0a8 5 0 1 0 -16 0z", fill: "rgba(255,255,255,0.8)" },
    ],
  },
  {
    id: "heart-orange",
    name: "หัวใจส้ม",
    raised: true,
    parts: [{ d: "M50 88C8 56 18 16 50 38 82 16 92 56 50 88Z", fill: "#FF8A3D", stroke: "#C25E1B", width: 3 }],
  },
  {
    id: "flower",
    name: "ดอกไม้",
    raised: true,
    parts: [
      { d: [circle(50, 26, 16), circle(72.8, 42.6, 16), circle(64.1, 69.4, 16), circle(35.9, 69.4, 16), circle(27.2, 42.6, 16)].join(""), fill: "#F4A9C0", stroke: "#D4537E", width: 3 },
      { d: circle(50, 50, 12), fill: "#FFE08A", stroke: "#D4537E", width: 3 },
    ],
  },
  {
    id: "tomato",
    name: "มะเขือเทศ",
    parts: [
      { d: circle(50, 58, 34), fill: "#E8473B", stroke: "#A82A20", width: 3 },
      { d: "M28 32 50 44 72 32 58 26 50 10 42 26Z", fill: "#4CAF6A", stroke: "#2E7D46", width: 3 },
    ],
  },
  {
    id: "sparkle",
    name: "ประกาย",
    parts: [{ d: "M50 4C55 38 62 45 96 50 62 55 55 62 50 96 45 62 38 55 4 50 38 45 45 38 50 4Z", fill: "#BDEBD8", stroke: "#2E8C6A", width: 3 }],
  },
];

/** ชุดแมว (ธีมแมวส้ม · วาดเองทั้งหมด) */
const FUR = "#FF9A3D";
const FUR_INK = "#8A4A1C";
const TABBY = "#C9621A";
const PINK = "#FFB8C6";
const DARK = "#2B1B14";
const toes = (pts: [number, number, number][]) => pts.map(([x, y, r]) => circle(x, y, r)).join("");

export const CAT_STICKERS: BuiltinSticker[] = [
  {
    id: "cat-face",
    name: "หน้าแมวส้ม",
    set: "cat",
    raised: true,
    parts: [
      { d: "M18 42 22 10 42 27Q50 25 58 27L78 10 82 42Q90 62 76 77 64 88 50 88 36 88 24 77 10 62 18 42Z", fill: FUR, stroke: FUR_INK, width: 3 },
      { d: "M25 19 27.5 34 36 28ZM75 19 72.5 34 64 28Z", fill: PINK },
      { d: "M44 30H48L47 40ZM48.5 28H51.5L50 40ZM52 30H56L53 40Z", fill: TABBY },
      { d: "M38 70Q50 80 62 70 62 62 50 61 38 62 38 70Z", fill: "#FFF1DF" },
      { d: circle(38, 56, 5) + circle(62, 56, 5), fill: DARK },
      { d: circle(39.6, 54.4, 1.6) + circle(63.6, 54.4, 1.6), fill: "#FFFFFF" },
      { d: "M46 64H54L50 68.5Z", fill: "#FF9BB0" },
      { d: circle(30, 66, 4) + circle(70, 66, 4), fill: "rgba(255,155,176,0.6)" },
    ],
  },
  {
    id: "cat-paw",
    name: "รอยเท้าแมว",
    set: "cat",
    raised: true,
    parts: [
      { d: "M50 50C65 50 78 63 76 76 74 89 61 87 50 85 39 87 26 89 24 76 22 63 35 50 50 50Z" + toes([[22, 42, 9], [38, 27, 9.5], [62, 27, 9.5], [78, 42, 9]]), fill: FUR, stroke: FUR_INK, width: 3 },
      { d: "M50 60C59 60 66 67 65 74 64 80 57 79 50 78 43 79 36 80 35 74 34 67 41 60 50 60Z" + toes([[22, 42, 4.4], [38, 27, 4.6], [62, 27, 4.6], [78, 42, 4.4]]), fill: PINK },
    ],
  },
  {
    id: "cat-fish",
    name: "ปลาทู",
    set: "cat",
    parts: [
      { d: "M10 50C24 30 58 28 76 46L92 31 88 50 92 69 76 54C58 72 24 70 10 50Z", fill: "#9FB8C8", stroke: "#4E6A7C", width: 3 },
      { d: "M22 55C40 63 58 61 70 53 58 65 40 67 22 55Z", fill: "#DCE7EE" },
      { d: "M36 40Q43 50 36 60 40 50 36 40Z", fill: "#4E6A7C" },
      { d: circle(24, 47, 3.6), fill: DARK },
    ],
  },
  {
    id: "cat-yarn",
    name: "ไหมพรม",
    set: "cat",
    raised: true,
    parts: [
      { d: circle(46, 50, 32), fill: "#FF8FB1", stroke: "#C24E74", width: 3 },
      { d: "M20 38Q46 26 72 40 46 32 20 38ZM16 54Q46 42 77 58 46 49 16 54ZM24 70Q48 60 70 72 48 66 24 70ZM40 20Q30 50 44 82 34 50 40 20Z", fill: "#C24E74" },
      { d: "M74 70Q92 76 88 94 86 80 72 75Z", fill: "#C24E74" },
    ],
  },
  {
    id: "cat-ears",
    name: "หูแมว",
    set: "cat",
    parts: [
      { d: "M8 74Q50 52 92 74V81Q50 59 8 81Z", fill: "#4A2E1F" },
      { d: "M14 70 25 20 46 60ZM86 70 75 20 54 60Z", fill: FUR, stroke: FUR_INK, width: 3 },
      { d: "M23 62 27 34 39 58ZM77 62 73 34 61 58Z", fill: PINK },
    ],
  },
  {
    id: "cat-tail",
    name: "หางแมว",
    set: "cat",
    parts: [
      { d: "M22 92C10 62 28 50 44 52 62 54 66 36 56 22 52 15 59 9 65 14 82 28 77 66 50 67 39 68 33 75 36 92Z", fill: FUR, stroke: FUR_INK, width: 3 },
      { d: "M24 72 35 66 34 74ZM44 54 52 60 44 62ZM62 44 70 42 66 50ZM60 24 68 22 66 30Z", fill: TABBY },
    ],
  },
  {
    id: "cat-can",
    name: "ปลากระป๋อง",
    set: "cat",
    parts: [
      { d: "M16 40H84V78Q84 88 74 88H26Q16 88 16 78Z", fill: "#E9E4DA", stroke: "#6E6A62", width: 3 },
      { d: "M16 54H84V74H16Z", fill: FUR },
      { d: "M32 64C38 58 50 58 56 64L63 59 62 64 63 69 56 64C50 70 38 70 32 64Z", fill: "#FFF6EC" },
      { d: "M16 40C16 30 84 30 84 40 84 49 16 49 16 40Z", fill: "#CFC8BA", stroke: "#6E6A62", width: 3 },
    ],
  },
  {
    id: "cat-milk",
    name: "ถ้วยนม",
    set: "cat",
    parts: [
      { d: "M12 48H88C88 72 72 88 50 88 28 88 12 72 12 48Z", fill: "#8FD3FF", stroke: "#3E7BB0", width: 3 },
      { d: "M16 48C16 40 84 40 84 48 84 55 16 55 16 48Z", fill: "#FFFFFF", stroke: "#3E7BB0", width: 3 },
      { d: circle(50, 72, 5.5) + toes([[42, 63.5, 2.4], [50, 61, 2.4], [58, 63.5, 2.4]]), fill: "#FFF6EC" },
    ],
  },
];

export function getSticker(id: string): BuiltinSticker {
  return STICKERS.find((s) => s.id === id) ?? CAT_STICKERS.find((s) => s.id === id) ?? STICKERS[0];
}
