/**
 * ใส่ข้อมูลความละเอียด (pHYs) ลงไฟล์ PNG ให้โปรแกรมพิมพ์รู้ว่า 1200×1800 px = 4×6 นิ้ว (300 dpi)
 * canvas.toBlob ไม่ใส่ให้ จึงแทรก chunk เองต่อจาก IHDR
 */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

/** คืนไฟล์ PNG ใหม่ที่มี pHYs (ถ้ามี pHYs อยู่แล้วหรือไม่ใช่ PNG คืนของเดิม) */
export function withDpi(png: Uint8Array, dpi: number): Uint8Array {
  if (png.length < 33 || !SIGNATURE.every((b, i) => png[i] === b)) return png;
  // หา chunk pHYs เดิม
  for (let p = 8; p + 8 <= png.length; ) {
    const len = new DataView(png.buffer, png.byteOffset + p, 4).getUint32(0);
    const type = String.fromCharCode(...png.subarray(p + 4, p + 8));
    if (type === "pHYs") return png;
    if (type === "IDAT") break;
    p += 12 + len;
  }
  const ppm = Math.round(dpi / 0.0254);
  const chunk = new Uint8Array(21);
  const v = new DataView(chunk.buffer);
  v.setUint32(0, 9);
  chunk.set([112, 72, 89, 115], 4); // "pHYs"
  v.setUint32(8, ppm);
  v.setUint32(12, ppm);
  chunk[16] = 1; // หน่วยเป็นเมตร
  v.setUint32(17, crc32(chunk.subarray(4, 17)));
  const ihdrEnd = 8 + 12 + 13; // signature + IHDR (ยาว 13 เสมอ)
  const out = new Uint8Array(png.length + chunk.length);
  out.set(png.subarray(0, ihdrEnd), 0);
  out.set(chunk, ihdrEnd);
  out.set(png.subarray(ihdrEnd), ihdrEnd + chunk.length);
  return out;
}
