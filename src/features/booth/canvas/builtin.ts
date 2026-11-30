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

export function getSticker(id: string): BuiltinSticker {
  return STICKERS.find((s) => s.id === id) ?? STICKERS[0];
}
