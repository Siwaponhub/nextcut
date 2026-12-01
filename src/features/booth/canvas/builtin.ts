/**
 * ของในแอปที่ไม่ต้องนำเข้า: พื้นหลัง/กระดาษสีพื้น 6 สี (แบบใหม่ต้องมีพื้นเริ่มต้นเสมอ)
 * สติ๊กเกอร์และพื้นหลังลายทั้งหมดร้านนำเข้าเอง (คลังของแต่ง) · id เก่าที่ไม่มีแล้วใช้ค่าสำรอง
 */

export interface BuiltinBackground {
  id: string;
  name: string;
  /** ขนาดลายหนึ่งชิ้น (หน่วยออกแบบ) */
  tile: number;
  /** วาดลายหนึ่งชิ้นในพื้นที่ tile×tile */
  draw(ctx: CanvasRenderingContext2D, t: number): void;
}

const solid = (id: string, name: string, color: string): BuiltinBackground => ({
  id,
  name,
  tile: 16,
  draw(ctx, t) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, t, t);
  },
});

export const BACKGROUNDS: BuiltinBackground[] = [
  solid("white", "ขาว", "#FFFFFF"),
  solid("cream", "ครีม", "#FFF4E3"),
  solid("pink", "ชมพูอ่อน", "#FBE3EA"),
  solid("blue", "ฟ้าอ่อน", "#DDEEFB"),
  solid("mint", "มิ้นต์", "#D5F1E4"),
  solid("yellow", "เหลืองอ่อน", "#FFF3C4"),
];

/** พื้นหลังเดิมที่เป็นลาย (ลบแล้ว) → สีพื้นที่ใกล้เคียง */
const LEGACY_BG: Record<string, string> = {
  "dots-pink": "pink",
  "gingham-blue": "blue",
  "stripe-blue": "blue",
  cow: "white",
  flowers: "pink",
  "cat-tabby": "cream",
  "cat-paws": "cream",
};

export function getBackground(id: string): BuiltinBackground {
  const key = LEGACY_BG[id] ?? id;
  return BACKGROUNDS.find((b) => b.id === key) ?? BACKGROUNDS[1];
}

export interface BuiltinSticker {
  id: string;
  name: string;
}

/** สติ๊กเกอร์ในแอปถูกลบแล้ว (ร้านนำเข้าเอง) · id เก่าที่ค้างในงานเดิมไม่วาดอะไร */
export function getSticker(id: string): BuiltinSticker {
  return { id, name: "สติ๊กเกอร์" };
}
