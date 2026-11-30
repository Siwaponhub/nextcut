import { describe, expect, it } from "vitest";
import { categoryFromPath, nameFromFile } from "./importer";
import { alphaMask, components, dHash, dilate, edgeColor, findPieces, fitBackground, floodFillBackground, hamming, hasTransparency, isDuplicate, isShadow, looksTileable, matteRgba, unmix, type Rgba } from "./imageOps";

/** ภาพทดสอบ: พื้นขาว + สี่เหลี่ยมสีตามที่กำหนด */
function canvas(w: number, h: number, bg: [number, number, number, number] = [255, 255, 255, 255]): Rgba {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let p = 0; p < w * h; p++) data.set(bg, p * 4);
  return { data, width: w, height: h };
}
function rect(img: Rgba, x: number, y: number, w: number, h: number, c: [number, number, number, number]) {
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) img.data.set(c, (yy * img.width + xx) * 4);
}
const RED: [number, number, number, number] = [220, 40, 60, 255];
const WHITE: [number, number, number, number] = [255, 255, 255, 255];

describe("floodFillBackground", () => {
  it("ลบพื้นขาวรอบนอก แต่เก็บสีขาวที่อยู่ข้างในชิ้น", () => {
    const img = canvas(40, 40);
    rect(img, 10, 10, 20, 20, RED);
    rect(img, 15, 15, 10, 10, WHITE); // ไฮไลต์ขาวด้านใน
    const m = floodFillBackground(img);
    expect(m[0]).toBe(0); // มุม = พื้นหลัง
    expect(m[12 * 40 + 12]).toBe(1); // ตัวชิ้น
    expect(m[20 * 40 + 20]).toBe(1); // ขาวด้านในต้องเก็บไว้
  });

  it("edgeColor = สีพื้นรอบขอบ", () => {
    const img = canvas(20, 20, [240, 230, 200, 255]);
    rect(img, 5, 5, 10, 10, RED);
    expect(edgeColor(img)).toEqual([240, 230, 200]);
  });
});

describe("แยกชิ้นจากชีต", () => {
  it("ชีตที่มีสามชิ้น ได้สามกรอบ เรียงบนลงล่างซ้ายไปขวา และตัดจุดฝุ่นทิ้ง", () => {
    const img = canvas(200, 120);
    rect(img, 10, 10, 40, 40, RED);
    rect(img, 120, 12, 50, 30, RED);
    rect(img, 60, 70, 40, 40, RED);
    rect(img, 190, 110, 2, 2, RED); // ฝุ่น
    const m = floodFillBackground(img);
    const boxes = findPieces(m, 200, 120, { dilateR: 2 });
    expect(boxes).toHaveLength(3);
    expect(boxes.map((b) => [b.x, b.y])).toEqual([
      [8, 8],
      [118, 10],
      [58, 68],
    ]);
  });

  it("ชิ้นเล็กที่ห้อยใกล้ ๆ ถูกรวมเป็นชิ้นเดียว (dilate)", () => {
    const img = canvas(100, 60);
    rect(img, 10, 10, 30, 30, RED);
    rect(img, 42, 20, 6, 6, RED); // ห่าง 2 px
    const m = floodFillBackground(img);
    expect(components(m, 100, 60).length).toBe(2);
    expect(findPieces(m, 100, 60, { dilateR: 3 })).toHaveLength(1);
  });

  it("dilate ขยายรอบทิศ", () => {
    const m = new Uint8Array(25);
    m[12] = 1;
    expect(Array.from(dilate(m, 5, 5, 1)).reduce((a, b) => a + b, 0)).toBe(9);
  });

  it("PNG โปร่งใสใช้หน้ากากจาก alpha", () => {
    const img = canvas(20, 20, [0, 0, 0, 0]);
    rect(img, 5, 5, 8, 8, RED);
    expect(hasTransparency(img)).toBe(true);
    expect(hasTransparency(canvas(20, 20))).toBe(false);
    expect(components(alphaMask(img), 20, 20)).toEqual([{ x: 5, y: 5, w: 8, h: 8, area: 64 }]);
  });
});

describe("ชื่อและหมวดจากไฟล์", () => {
  it("หมวดจากชื่อโฟลเดอร์ที่ไฟล์อยู่ ไม่มีโฟลเดอร์ใช้ค่าตั้งต้น", () => {
    expect(categoryFromPath("pack/หัวใจ/a.png", "นำเข้า")).toBe("หัวใจ");
    expect(categoryFromPath("หัวใจ/a.png", "นำเข้า")).toBe("หัวใจ");
    expect(categoryFromPath("a.png", "นำเข้า")).toBe("นำเข้า");
    expect(categoryFromPath("", "นำเข้า")).toBe("นำเข้า");
  });
  it("ชื่อจากไฟล์ ตัดนามสกุลและขีด", () => {
    expect(nameFromFile("pink_heart-01.PNG")).toBe("pink heart 01");
    expect(nameFromFile(".png")).toBe("ไม่มีชื่อ");
  });
});

describe("หาภาพซ้ำ", () => {
  it("dHash ภาพเดียวกันได้ค่าเดียวกัน ภาพต่างกันต่างกันมาก", () => {
    const grad = Array.from({ length: 72 }, (_, i) => i % 9);
    const rev = Array.from({ length: 72 }, (_, i) => 8 - (i % 9));
    expect(dHash(grad)).toBe("ffffffffffffffff");
    expect(isDuplicate(dHash(grad), dHash(grad))).toBe(true);
    expect(hamming(dHash(grad), dHash(rev))).toBe(64);
    expect(isDuplicate(dHash(grad), dHash(rev))).toBe(false);
  });
});

describe("looksTileable", () => {
  it("ลายจุดซ้ำที่ขอบตรงกัน = ปูได้ · ไล่สีจากซ้ายไปขวา = ไม่เนียน", () => {
    const dots = canvas(32, 32, [250, 220, 230, 255]);
    rect(dots, 12, 12, 8, 8, [240, 160, 190, 255]);
    expect(looksTileable(dots)).toBe(true);
    const grad = canvas(32, 32);
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) grad.data.set([x * 8, 100, 255 - x * 8, 255], (y * 32 + x) * 4);
    expect(looksTileable(grad)).toBe(false);
  });
});

/** พื้นไล่สีจากซ้าย (ฟ้าอ่อน) ไปขวา (ครีม) */
function gradient(w: number, h: number): Rgba {
  const img = canvas(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const t = x / (w - 1);
      img.data.set([Math.round(200 + 55 * t), Math.round(225 + 15 * t), Math.round(255 - 60 * t), 255], (y * w + x) * 4);
    }
  return img;
}
/** เงาตก: มืดลงตามสัดส่วน ที่ด้านขวาล่างของชิ้น */
function shadow(img: Rgba, x: number, y: number, w: number, h: number, k: number) {
  for (let yy = y; yy < y + h; yy++)
    for (let xx = x; xx < x + w; xx++) {
      const i = (yy * img.width + xx) * 4;
      img.data.set([img.data[i] * k, img.data[i + 1] * k, img.data[i + 2] * k], i);
    }
}
const boxOf = (m: Uint8Array, w: number) => {
  const b = findPieces(m, w, m.length / w, { dilateR: 0 });
  return b.length === 1 ? b[0] : null;
};

describe("พื้นไล่สี / เงา / ขอบ", () => {
  it("fitBackground ได้สีตามตำแหน่งบนพื้นไล่สี แม้มีชิ้นแตะขอบ", () => {
    const img = gradient(120, 80);
    rect(img, 0, 30, 20, 20, RED); // ชิ้นแตะขอบซ้าย
    const bg = fitBackground(img);
    expect(bg(0, 0)[0]).toBeCloseTo(200, -1);
    expect(bg(119, 79)[2]).toBeCloseTo(195, -1);
  });

  it("พื้นไล่สีแรงกว่าค่าความคลาดเคลื่อน ก็ตัดได้หมด เหลือชิ้นพอดีกรอบ", () => {
    const img = gradient(160, 120);
    rect(img, 60, 40, 40, 40, RED);
    const m = floodFillBackground(img, 20);
    const b = boxOf(m, 160);
    expect(b).toMatchObject({ x: 60, y: 40, w: 40, h: 40 });
  });

  it("ลบเงา: เงาที่ติดพื้นถูกตัด กรอบชิ้นไม่บวม · ปิดไว้ = เงาติดมาด้วย", () => {
    const img = canvas(160, 160);
    shadow(img, 66, 66, 50, 50, 0.75);
    rect(img, 60, 60, 50, 50, RED);
    expect(boxOf(floodFillBackground(img, 32, { shadows: true }), 160)).toMatchObject({ x: 60, y: 60, w: 50, h: 50 });
    expect(boxOf(floodFillBackground(img, 32), 160)).toMatchObject({ w: 56, h: 56 });
  });

  it("ลบเงาไม่กินสติ๊กเกอร์สีเทาที่มีเส้นขอบเข้ม", () => {
    const img = canvas(100, 100);
    rect(img, 30, 30, 40, 40, [40, 30, 30, 255]); // เส้นขอบ
    rect(img, 33, 33, 34, 34, [170, 170, 170, 255]); // ตัวเทา (สีเดียวกับเงา)
    const m = floodFillBackground(img, 32, { shadows: true });
    expect(m[50 * 100 + 50]).toBe(1);
    expect(boxOf(m, 100)).toMatchObject({ x: 30, y: 30, w: 40, h: 40 });
  });

  it("isShadow: เทาบนพื้นขาว = เงา · ดำ/สีอื่น = ไม่ใช่", () => {
    expect(isShadow([190, 190, 190], [255, 255, 255])).toBe(true);
    expect(isShadow([30, 30, 30], [255, 255, 255])).toBe(false);
    expect(isShadow([200, 120, 120], [255, 255, 255])).toBe(false);
  });

  it("unmix ถอดสีพื้นที่ผสมอยู่ออก", () => {
    // แดงผสมขาวครึ่งหนึ่ง
    const mixed = [0, 1, 2].map((k) => (RED[k] + 255) / 2);
    expect(unmix(mixed, [255, 255, 255], 0.5)).toEqual([220, 40, 60]);
  });

  it("matteRgba: ขอบที่เป็นสีผสม (ชมพูอ่อน) ได้ alpha ครึ่งๆ และสีกลับเป็นแดง · ข้างในไม่แตะ", () => {
    const img = canvas(40, 40);
    rect(img, 9, 10, 1, 20, [238, 148, 158, 255]); // ขอบซ้าย: แดงผสมขาว 50%
    rect(img, 10, 10, 20, 20, RED);
    const m = floodFillBackground(img, 12);
    const out = matteRgba(img, m, true);
    const at = (x: number, y: number) => Array.from(out.slice((y * 40 + x) * 4, (y * 40 + x) * 4 + 4));
    expect(at(0, 0)[3]).toBe(0);
    const e = at(9, 20);
    expect(e[3]).toBeGreaterThan(100);
    expect(e[3]).toBeLessThan(155);
    expect(e[0]).toBeGreaterThan(210);
    expect(e[1]).toBeLessThan(60);
    expect(at(20, 20)).toEqual([...RED]);
  });

  it("matteRgba ไม่ defringe = คง alpha เดิม ตัดเฉพาะนอกหน้ากาก", () => {
    const img = canvas(10, 10, [10, 20, 30, 128]);
    const m = new Uint8Array(100);
    m[55] = 1;
    const out = matteRgba(img, m, false);
    expect(out[55 * 4 + 3]).toBe(128);
    expect(out[3]).toBe(0);
  });
});
