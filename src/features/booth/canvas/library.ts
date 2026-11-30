import type { LibraryAsset } from "@/features/library/types";

/**
 * ของตกแต่งของร้านที่โหลดภาพแล้ว (ใช้ร่วมกันระหว่างการวาดบอร์ด รูปย่อ และการส่งออก)
 * id ในบอร์ดเป็น "lib:<id>" · รูปเป็น data URL จึงไม่มีปัญหา CORS ตอนส่งออก
 */
export interface LoadedAsset {
  asset: LibraryAsset;
  img: HTMLImageElement;
}

const registry = new Map<string, LoadedAsset>();

export const libraryAsset = (id: string) => registry.get(id);

/** โหลดภาพของคลัง (ข้ามตัวที่โหลดแล้วและ src เดิม) คืน true ถ้ามีการเปลี่ยนแปลง */
export async function loadLibrary(assets: LibraryAsset[]): Promise<boolean> {
  let changed = false;
  const ids = new Set(assets.map((a) => a.id));
  for (const id of [...registry.keys()]) {
    if (!ids.has(id)) {
      registry.delete(id);
      changed = true;
    }
  }
  await Promise.all(
    assets.map(async (a) => {
      const hit = registry.get(a.id);
      if (hit && hit.asset.src === a.src) {
        if (hit.asset !== a) {
          registry.set(a.id, { asset: a, img: hit.img });
          changed = true;
        }
        return;
      }
      const img = new Image();
      img.decoding = "async";
      img.src = a.src;
      try {
        await img.decode();
        registry.set(a.id, { asset: a, img });
        changed = true;
      } catch {
        // ภาพเสีย: ข้าม
      }
    }),
  );
  return changed;
}
