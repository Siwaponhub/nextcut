import { BACKGROUNDS, CAT_STICKERS, STICKERS } from "../canvas/builtin";
import { sortCategories, type LibraryAsset } from "@/features/library/types";
import { FRAME_SPECS, FRAME_STYLES } from "../model/frames";
import type { Item, ItemKind } from "../model/types";

/** ของในถาด: ชื่อ + ค่าตั้งต้นของชิ้นที่จะสร้าง (ชุดตั้งต้นในแอป · แพ็กของร้านจะเพิ่มทีหลังในส่วน C) */
export interface TrayEntry {
  key: string;
  name: string;
  init: Partial<Item> & { kind: ItemKind };
}

const sticker = (id: string): TrayEntry => {
  const st = [...STICKERS, ...CAT_STICKERS].find((x) => x.id === id)!;
  return { key: `sticker:${id}`, name: st.name, init: { kind: "sticker", assetId: id } };
};

const FRAMES: TrayEntry[] = [
  { key: "polaroid", name: "โพลารอยด์", init: { kind: "polaroid" } },
  { key: "strip", name: "แถบ 4 ช่อง", init: { kind: "strip" } },
  ...FRAME_STYLES.map((st): TrayEntry => ({ key: `frame:${st}`, name: FRAME_SPECS[st].name, init: { kind: "frame", style: st } })),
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

export interface TrayTab {
  id: string;
  name: string;
  entries: TrayEntry[];
  /** รูปตัวอย่างบนแท็บ (ไม่มี = ชิ้นแรกของแท็บ) */
  cover?: TrayEntry;
}

const AA: TrayEntry = { key: "cover:text", name: "ข้อความ", init: { kind: "beads", text: "Aa" } };

export const TRAY_TABS: TrayTab[] = [
  { id: "rec", name: "แนะนำ", entries: [...FRAMES.slice(0, 2), FRAMES.find((f) => f.key === "frame:instaxMini")!, FRAMES.find((f) => f.key === "frame:heart")!, sticker("cat-face"), sticker("cat-paw"), sticker("star"), sticker("heart"), TEXTS[0], TEXTS[2], sticker("flower"), TEXTS[3]] },
  { id: "frame", name: "กรอบรูป", entries: FRAMES },
  { id: "text", name: "ข้อความ", entries: TEXTS },
  { id: "cat", name: "ชุดแมว", entries: CAT_STICKERS.map((s) => sticker(s.id)) },
  { id: "sticker", name: "สติ๊กเกอร์", entries: STICKERS.map((s) => sticker(s.id)) },
  { id: "paper", name: "กระดาษลาย", entries: PAPERS },
];

/** ขนาดฐานของสติ๊กเกอร์จากร้าน ตามสัดส่วนภาพ (ด้านยาว 48 หน่วย) */
function libSize(a: LibraryAsset): { w: number; h: number } {
  const r = a.w && a.h ? a.w / a.h : 1;
  return r >= 1 ? { w: 48, h: 48 / r } : { w: 48 * r, h: 48 };
}

export const libStickerEntry = (a: LibraryAsset): TrayEntry => ({
  key: `lib:${a.id}`,
  name: a.name,
  init: { kind: "sticker", assetId: `lib:${a.id}`, ...libSize(a) },
});

/**
 * ถาดรวมของตกแต่งของร้าน: แนะนำ (ของร้านที่ตั้งเป็นแนะนำก่อน) → หมวดของร้าน → หมวดชุดตั้งต้น
 * กระดาษลายของร้าน (ที่เปิด "ใช้เป็นกระดาษแปะ") อยู่ในหมวดกระดาษลาย
 */
/**
 * แท็บในถาด: แนะนำ · กรอบรูป · ข้อความ · หมวดของร้าน (ตามลำดับที่ตั้ง) · พื้นฐาน · กระดาษลาย
 */
/** รูปตัวอย่างแท็บที่มากับแอป (ตายตัว) */
const BUILTIN_COVER: Record<string, () => TrayEntry | undefined> = {
  rec: () => sticker("star"),
  frame: () => FRAMES[0],
  text: () => AA,
  cat: () => sticker("cat-face"),
  sticker: () => sticker("heart"),
  paper: () => PAPERS[0],
};

/** รูปตัวอย่างของแท็บ: ที่ตั้งไว้ → ของที่มากับแอป → ชิ้นแรก */
export function tabCover(t: TrayTab): TrayEntry | undefined {
  return t.cover ?? BUILTIN_COVER[t.id]?.() ?? t.entries[0];
}

export function buildTrayTabs(lib: LibraryAsset[], categoryOrder: string[] = [], covers: Record<string, string> = {}): TrayTab[] {
  const stickers = lib.filter((a) => a.type === "sticker");
  const papers = lib.filter((a) => a.type === "background" && a.asPaper && a.mode !== "cover");
  const cats = sortCategories([...new Set(stickers.map((a) => a.category))], categoryOrder);
  const shopTabs: TrayTab[] = cats.map((c) => {
    const items = stickers.filter((a) => a.category === c);
    const cover = items.find((a) => a.id === covers[c]);
    return { id: `cat:${c}`, name: c, entries: items.map(libStickerEntry), cover: cover ? libStickerEntry(cover) : undefined };
  });
  const rec = [...stickers.filter((a) => a.recommended).map(libStickerEntry), ...TRAY_TABS[0].entries];
  const paperTab = TRAY_TABS.find((t) => t.id === "paper")!;
  const shopPapers = papers.map((a) => ({ key: `paper:lib:${a.id}`, name: a.name, init: { kind: "paper" as const, bgId: `lib:${a.id}`, edge: a.edge ?? "torn" } }));
  const tab = (id: string) => TRAY_TABS.find((t) => t.id === id)!;
  const basic = tab("sticker");
  return [
    { ...TRAY_TABS[0], entries: rec },
    tab("frame"),
    tab("text"),
    ...shopTabs,
    tab("cat"),
    shopTabs.length ? { ...basic, name: "พื้นฐาน" } : basic,
    { ...paperTab, entries: [...shopPapers, ...paperTab.entries] },
  ];
}

export const entryIndex = (tabs: TrayTab[]) => new Map(tabs.flatMap((t) => t.entries).map((e) => [e.key, e]));

// ---------- ใช้ล่าสุด (จำในเครื่องนี้) ----------

const RECENT_KEY = "nextcut-booth-recent";
export const RECENT_MAX = 6;

export function readRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((k) => typeof k === "string").slice(0, RECENT_MAX) : [];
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
