import { libId, type LibraryAsset } from "@/features/library/types";
import type { Board } from "../model/types";
import { looksTileable } from "@/features/library/imageOps";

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
export async function loadLibrary(assets: LibraryAsset[], onEach?: () => void): Promise<boolean> {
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
      onEach?.();
    }),
  );
  return changed;
}

const guesses = new Map<string, "tile" | "cover">();

/** แบบตั้งต้นของพื้นหลัง: ที่ร้านตั้งไว้ (รูปเก่า) หรือเดาจากขอบรูปว่าปูต่อกันเนียนไหม (จำผลไว้) */
export function backgroundFit(lib: LoadedAsset): "tile" | "cover" {
  if (lib.asset.mode) return lib.asset.mode;
  const key = `${lib.asset.id}:${lib.asset.src.length}`;
  let g = guesses.get(key);
  if (!g) {
    const c = document.createElement("canvas");
    c.width = Math.min(256, lib.img.naturalWidth);
    c.height = Math.min(256, lib.img.naturalHeight);
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) return "cover";
    ctx.drawImage(lib.img, 0, 0, c.width, c.height);
    g = looksTileable(ctx.getImageData(0, 0, c.width, c.height)) ? "tile" : "cover";
    guesses.set(key, g);
  }
  return g;
}

/** บอร์ดใช้ของร้านชิ้นที่ยังไม่ได้โหลดภาพไหม (พื้นหลัง · สติ๊กเกอร์ · กระดาษ) */
export function usesUnloaded(board: Board): boolean {
  const ids = [board.background, ...board.items.map((it) => (it.kind === "sticker" ? it.assetId : it.kind === "paper" ? it.bgId : ""))];
  return ids.some((id) => {
    const lid = libId(id);
    return !!lid && !registry.has(lid);
  });
}
