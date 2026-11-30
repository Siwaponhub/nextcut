import { BACKGROUNDS, STICKERS } from "../canvas/builtin";
import type { Item, ItemKind } from "../model/types";

/** ของในถาด: ชื่อ + ค่าตั้งต้นของชิ้นที่จะสร้าง (ชุดตั้งต้นในแอป · แพ็กของร้านจะเพิ่มทีหลังในส่วน C) */
export interface TrayEntry {
  key: string;
  name: string;
  init: Partial<Item> & { kind: ItemKind };
}

const sticker = (id: string): TrayEntry => {
  const st = STICKERS.find((x) => x.id === id)!;
  return { key: `sticker:${id}`, name: st.name, init: { kind: "sticker", assetId: id } };
};

const FRAMES: TrayEntry[] = [
  { key: "polaroid", name: "โพลารอยด์", init: { kind: "polaroid" } },
  { key: "strip", name: "แถบ 4 ช่อง", init: { kind: "strip" } },
];

const TEXTS: TrayEntry[] = [
  { key: "label:pink", name: "ป้ายชมพู", init: { kind: "label", text: "congratulation", fill: "#F6B8CC", ink: "#6E2B45" } },
  { key: "label:blue", name: "ป้ายฟ้า", init: { kind: "label", text: "happy birthday", fill: "#BFE0F7", ink: "#1F4E79" } },
  { key: "text", name: "ลายมือ", init: { kind: "text", text: "our day ♡" } },
  { key: "beads", name: "ลูกปัดชื่อ", init: { kind: "beads", text: "BFF♡" } },
];

const PAPERS: TrayEntry[] = BACKGROUNDS.filter((b) => b.id !== "white").map((b) => ({
  key: `paper:${b.id}`,
  name: b.name,
  init: { kind: "paper", bgId: b.id, edge: "torn" },
}));

export const TRAY_TABS: { id: string; name: string; entries: TrayEntry[] }[] = [
  { id: "rec", name: "แนะนำ", entries: [...FRAMES, sticker("star"), sticker("heart"), TEXTS[0], TEXTS[2], sticker("flower"), TEXTS[3]] },
  { id: "frame", name: "กรอบรูป", entries: FRAMES },
  { id: "text", name: "ข้อความ", entries: TEXTS },
  { id: "sticker", name: "สติ๊กเกอร์", entries: STICKERS.map((s) => sticker(s.id)) },
  { id: "paper", name: "กระดาษลาย", entries: PAPERS },
];

const ALL = new Map(TRAY_TABS.flatMap((t) => t.entries).map((e) => [e.key, e]));
export const trayEntry = (key: string) => ALL.get(key);

// ---------- ใช้ล่าสุด (จำในเครื่องนี้) ----------

const RECENT_KEY = "nextcut-booth-recent";
export const RECENT_MAX = 6;

export function readRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((k) => typeof k === "string" && ALL.has(k)).slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}

export function pushRecent(list: string[], key: string): string[] {
  const next = [key, ...list.filter((k) => k !== key)].slice(0, RECENT_MAX);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // โหมดส่วนตัว / เก็บไม่ได้: ใช้ได้เฉพาะรอบนี้
  }
  return next;
}
