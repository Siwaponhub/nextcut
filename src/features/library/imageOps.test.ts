import { describe, expect, it } from "vitest";
import { categoryFromPath, nameFromFile } from "./importer";
import { alphaMask, components, dHash, dilate, edgeColor, findPieces, floodFillBackground, hamming, hasTransparency, isDuplicate, looksTileable, type Rgba } from "./imageOps";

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
