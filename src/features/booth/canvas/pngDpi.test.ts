import { describe, expect, it } from "vitest";
import { exportFileName } from "./export";
import { crc32, withDpi } from "./pngDpi";

/** PNG 1×1 ที่ถูกต้อง (ไม่มี pHYs) */
const PNG_1PX = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII="),
  (c) => c.charCodeAt(0),
);

function chunks(png: Uint8Array): string[] {
  const out: string[] = [];
  for (let p = 8; p + 8 <= png.length; ) {
    const len = new DataView(png.buffer, png.byteOffset + p, 4).getUint32(0);
    out.push(String.fromCharCode(...png.subarray(p + 4, p + 8)));
    p += 12 + len;
  }
  return out;
}

describe("exportFileName", () => {
  it("ใช้ชื่อคิวและวันที่ ตัดอักขระที่ใช้ในชื่อไฟล์ไม่ได้", () => {
    const d = new Date(2026, 10, 30);
    expect(exportFileName("คิว 12", d)).toBe("photobooth-คิว-12-2026-11-30.png");
    expect(exportFileName('a/b:c*"', d)).toBe("photobooth-abc-2026-11-30.png");
    expect(exportFileName("   ", d)).toBe("photobooth-4x6-2026-11-30.png");
  });
});

describe("withDpi", () => {
  it("crc32 ตรงกับค่ามาตรฐาน", () => {
    expect(crc32(new TextEncoder().encode("IEND"))).toBe(0xae426082);
  });

  it("แทรก pHYs ต่อจาก IHDR ด้วย 300 dpi (11811 px/เมตร)", () => {
    const out = withDpi(PNG_1PX, 300);
    expect(chunks(out)).toEqual(["IHDR", "pHYs", "IDAT", "IEND"]);
    const v = new DataView(out.buffer, 33 + 8, 9);
    expect(v.getUint32(0)).toBe(11811);
    expect(v.getUint32(4)).toBe(11811);
    expect(v.getUint8(8)).toBe(1);
    // CRC ของ chunk ใหม่ถูกต้อง
    expect(new DataView(out.buffer, 33 + 17, 4).getUint32(0)).toBe(crc32(out.subarray(33 + 4, 33 + 17)));
  });

  it("มี pHYs แล้ว หรือไม่ใช่ PNG → คืนของเดิม", () => {
    const once = withDpi(PNG_1PX, 300);
    expect(withDpi(once, 72)).toBe(once);
    const notPng = new Uint8Array([1, 2, 3]);
    expect(withDpi(notPng, 300)).toBe(notPng);
  });
});
