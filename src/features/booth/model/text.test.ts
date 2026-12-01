import { describe, expect, it } from "vitest";
import { cleanText, graphemes, textBox, TEXT_LIMITS } from "./text";

/** วัดแบบง่าย: ทุกตัวอักษรกว้าง 0.5 × ขนาด */
const measure = (line: string, px: number) => [...line].length * px * 0.5;

describe("cleanText", () => {
  it("ข้อความอิสระ: ไม่เกิน 3 บรรทัด และ 60 ตัวอักษร", () => {
    expect(cleanText("text", "a\nb\nc\nd")).toBe("a\nb\nc");
    expect([...cleanText("text", "ก".repeat(80))]).toHaveLength(TEXT_LIMITS.text);
  });
  it("ป้าย/ลูกปัด: บรรทัดเดียว", () => {
    expect(cleanText("label", "happy\nday")).toBe("happy day");
  });
  it("ลูกปัด: เฉพาะตัวอักษร ตัวเลข ♡☆✿ ไม่เกิน 12 · อีโมจิถูกตัด", () => {
    expect(cleanText("beads", "BFF♡😀!")).toBe("BFF♡");
    expect(cleanText("beads", "มิ้นท์ 2026 ✿")).toBe("มิ้นท์ 2026 ✿");
    expect(graphemes("มิ้นท์")).toHaveLength(3);
    expect([...cleanText("beads", "A".repeat(20))]).toHaveLength(12);
  });
  it("อีโมจินับเป็นตัวเดียว ไม่ถูกตัดครึ่ง", () => {
    expect(cleanText("label", "😀".repeat(30))).toBe("😀".repeat(24));
  });
});

describe("textBox", () => {
  it("ข้อความอิสระ: กว้างตามบรรทัดที่ยาวสุด สูงตามจำนวนบรรทัด", () => {
    const one = textBox("text", "abcd", { h: 32, size: 20 }, measure);
    const two = textBox("text", "abcd\nabcdefgh", { h: 32, size: 20 }, measure);
    // เผื่อรอบตัวอักษร = ขนาด × (0.25 + ลูกเล่น) ทั้งสองข้าง (ขอบเข้ม = 0.25)
    expect(one.w).toBeCloseTo(4 * 10 + 20);
    expect(two.w).toBeCloseTo(8 * 10 + 20);
    expect(two.h - one.h).toBeCloseTo(20 * 1.2);
  });
  it("ป้าย: สูงเท่าเดิม กว้างตามข้อความแต่ไม่แคบกว่าขั้นต่ำ", () => {
    expect(textBox("label", "ab", { h: 36 }, measure)).toEqual({ w: 36 * 1.8, h: 36 });
    expect(textBox("label", "a".repeat(30), { h: 36 }, measure).w).toBeGreaterThan(36 * 1.8);
  });
  it("ลูกปัด: กว้าง = จำนวนเม็ด × ความสูง", () => {
    expect(textBox("beads", "BFF♡", { h: 28 }, measure)).toEqual({ w: 112, h: 28 });
  });
});

describe("สไตล์และโค้ง", () => {
  it("สติ๊กเกอร์/เรืองแสงเผื่อขอบมากกว่า · โค้งแล้วกล่องสูงขึ้นแต่คอร์ดสั้นลง", () => {
    const plain = textBox("text", "abcdefgh", { h: 32, size: 20, style: "plain" }, measure);
    const sticker = textBox("text", "abcdefgh", { h: 32, size: 20, style: "sticker" }, measure);
    expect(sticker.w).toBeGreaterThan(plain.w);
    const curved = textBox("text", "abcdefgh", { h: 32, size: 20, style: "plain", curve: 1 }, measure);
    expect(curved.h).toBeGreaterThan(plain.h);
    expect(curved.w).toBeLessThan(plain.w);
    // หลายบรรทัดโค้งไม่ได้ = เหมือนไม่โค้ง
    const two = ["ab", "cd"].join(String.fromCharCode(10));
    expect(textBox("text", two, { h: 32, size: 20, curve: 1 }, measure)).toEqual(textBox("text", two, { h: 32, size: 20 }, measure));
  });
});
