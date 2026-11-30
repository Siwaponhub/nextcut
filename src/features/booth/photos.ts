import { uid } from "./model/board";

/**
 * รูปของลูกค้า: เลือกจากเครื่อง → ย่อด้านยาว ≤ MAX_SIDE (พอสำหรับส่งออก 1200×1800 และไม่กินหน่วยความจำมือถือ)
 * เก็บ ImageBitmap ไว้วาด และ Blob ไว้บันทึกลง IndexedDB (S6)
 */
export const MAX_SIDE = 2000;

export interface BoothPhoto {
  id: string;
  bitmap: ImageBitmap;
  blob: Blob;
  width: number;
  height: number;
}

/**
 * เปิดหน้าต่างเลือกรูปของระบบ (iPhone/Android จะเปิดคลังภาพหรือกล้อง)
 * ต้องเรียกจากการแตะของผู้ใช้โดยตรง iOS ถึงยอมเปิด
 */
export function pickImageFiles(multiple: boolean): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.multiple = multiple;
    input.style.display = "none";
    const done = (files: File[]) => {
      input.remove();
      resolve(files);
    };
    input.addEventListener("change", () => done(Array.from(input.files ?? [])));
    input.addEventListener("cancel", () => done([]));
    document.body.appendChild(input);
    input.click();
  });
}

/** ถอดรหัส (หมุนตาม EXIF ให้เอง) และย่อรูปหนึ่งไฟล์ */
export async function loadPhoto(file: Blob): Promise<BoothPhoto> {
  const src = await createImageBitmap(file, { imageOrientation: "from-image" });
  const k = Math.min(1, MAX_SIDE / Math.max(src.width, src.height));
  if (k === 1 && /^image\/(jpeg|png|webp)$/.test(file.type)) {
    return { id: uid("ph_"), bitmap: src, blob: file, width: src.width, height: src.height };
  }
  const w = Math.round(src.width * k);
  const h = Math.round(src.height * k);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.drawImage(src, 0, 0, w, h);
  src.close();
  const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("encode"))), "image/jpeg", 0.9));
  const bitmap = await createImageBitmap(canvas);
  return { id: uid("ph_"), bitmap, blob, width: w, height: h };
}

/** โหลดหลายไฟล์ตามลำดับที่เลือก ข้ามไฟล์ที่เปิดไม่ได้ */
export async function loadPhotos(files: File[]): Promise<{ photos: BoothPhoto[]; failed: number }> {
  const photos: BoothPhoto[] = [];
  let failed = 0;
  for (const f of files) {
    try {
      photos.push(await loadPhoto(f));
    } catch {
      failed += 1;
    }
  }
  return { photos, failed };
}
