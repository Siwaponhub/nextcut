"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { BoardCanvas, readFonts } from "./canvas/BoardCanvas";
import { exportBoardJpeg, exportBoardPng, exportFileName, saveOrShare } from "./canvas/export";
import { getSticker } from "./canvas/builtin";
import type { PhotoMap } from "./canvas/draw";
import {
  boardSize,
  createBoard,
  createItem,
  createScrapbook,
  crossesCut,
  fillFrame,
  frameCells,
  frameFit,
  hitSlot,
  isFrame,
  itemNames,
  migrateBoard,
  uid,
  patchItem,
  photoCapacity,
  referencedPhotoIds,
  setFrameFit,
  setFramePhoto,
  setSlotFit,
  setSlotPhoto,
} from "./model/board";
import { canRedo, canUndo, commit, createHistory, end, redo, replace, undo } from "./model/history";
import { getLayout } from "./model/layouts";
import type { Board, Item, Orientation, Point, TextItem } from "./model/types";
import type { BoothMode, ScrapPreset } from "./model/board";
import { ModePicker } from "./ui/ModePicker";
import { ScrapSetup } from "./ui/ScrapSetup";
import { availableFonts, DEFAULT_TEXT_FONT } from "./model/fonts";
import { TextSheet, type TextLikeItem, type TextPatch } from "./ui/TextSheet";
import { loadBoard, loadDesigns, loadPhotoBlobs, pruneOldSessions, prunePhotos, saveBoard, saveDesigns, savePhoto, type FlowStep } from "./persist/boardStorage";
import { clampCopies, designNumber, designTotals, upsertDesign, type Design } from "./model/designs";
import { printBill } from "@/features/access/model";
import { DesignPager } from "./ui/DesignPager";
import { addLinked, boardPieces, canLink, duplicateLinked, fillPhotosLinked, groupOf, hitVisible, linkingOn, mirrorSpots, photosDiffer, pieceAt, piecesOf, relinkFrom, removeLinked, reorderLinked, setPieces, syncLinked, transformLinked } from "./model/linked";
import { PieceMap, PiecePick } from "./ui/PieceMap";
import { useAsk } from "@/components/ui/useAsk";
import { boothAsk } from "./askTheme";
import { spotAt, spotKey, swapSpots, type Spot } from "./model/photoSpots";
import { loadPhotos, pickImageFiles } from "./photos";
import { BackgroundPicker } from "./ui/BackgroundPicker";
import { CatMascot, PawLoader } from "./ui/CatMascot";
import { Celebration } from "./ui/Celebration";
import { haptic } from "./canvas/motion";
import { FrameTargets } from "./ui/FrameTargets";
import { ItemPanel, type ItemAction } from "./ui/ItemPanel";
import { LayersPanel, ThumbStrip } from "./ui/LayersPanel";
import { LayoutPicker } from "./ui/LayoutPicker";
import { Showcase } from "./ui/Showcase";
import { SlotPanel } from "./ui/SlotPanel";
import { Tray } from "./ui/Tray";
import { buildTrayTabs, pushRecent, readRecent, type TrayEntry } from "./ui/trayCatalog";
import { useLibrary } from "@/features/library/useLibrary";
import { libId } from "@/features/library/types";
import { backgroundFit, libraryAsset, usesUnloaded } from "./canvas/library";
import { useBoothSession } from "./session";
import s from "./booth.module.css";
import p from "./ui/panel.module.css";

/** จอกว้างแนวนอน (แท็บเล็ต): บอร์ดซ้าย แผงขวา */
const MQ_WIDE = "(min-width: 900px) and (orientation: landscape)";

/** เวลาที่เหลือแบบ ม:วว (แสดงเฉพาะ session ที่ตั้งเวลา) */
function useRemaining(endsAt: number | null): string | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (endsAt === null) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [endsAt]);
  if (endsAt === null) return null;
  const sec = Math.max(0, Math.round((endsAt - now) / 1000));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

type Panel = "none" | "tray" | "bg" | "layers" | "text";

const isTextLike = (it: Item | null): it is TextLikeItem => !!it && it.kind === "text";

const Icon = ({ d }: { d: string[] }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d.map((p) => (
      <path key={p} d={p} />
    ))}
  </svg>
);

/**
 * แอปแต่งรูปฝั่งลูกค้า (ส่วน B): เลือกแบบ → เลือกรูป → แต่ง → เสร็จ
 * งานบันทึกในเครื่องอัตโนมัติ (S6) · ส่งออก PNG จริงมาใน S8
 */
export default function BoothApp() {
  const session = useBoothSession();
  const remaining = useRemaining(session.endsAt);
  const wide = useMediaQuery(MQ_WIDE);
  const [step, setStep] = useState<FlowStep>("mode");
  // Scrapbook frame: แนวและชุดเริ่มต้นที่เลือก
  const [scrap, setScrap] = useState<{ orientation: Orientation; preset: ScrapPreset }>({ orientation: "portrait", preset: "two" });
  const [layoutId, setLayoutId] = useState("strips-2x4");
  const [hist, setHist] = useState(() => createHistory<Board>(createBoard("strips-2x4")));
  const board = hist.present;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>("none");
  // เซฟสำเร็จกี่ครั้ง (เล่นโปรยฉลอง + มาสคอตยิ้ม)
  const [celebrate, setCelebrate] = useState(0);
  // ฟอนต์/สีล่าสุดที่ลูกค้าเลือก (ใช้กับข้อความชิ้นถัดไปใน session นี้)
  /** ข้อความใหม่ใช้ฟอนต์/สี/สไตล์ล่าสุด */
  const [lastText, setLastText] = useState<Pick<TextItem, "font" | "color" | "style" | "fx">>({ font: DEFAULT_TEXT_FONT, color: "#ffffff", style: "outline" });
  // กรอบรูปที่เลือก: แพดคุมทั้งกรอบ หรือรูปในช่องที่ cell
  const [frameTarget, setFrameTarget] = useState<{ id: string; cell: number } | null>(null);
  const [preview, setPreview] = useState(false);
  const [recent, setRecent] = useState<string[]>(() => readRecent());
  const [photos, setPhotos] = useState<PhotoMap>(() => new Map());
  const [saving, setSaving] = useState(false);
  const [ask, askDialog] = useAsk(boothAsk);
  /** ถาด: ชิ้นที่เพิ่งหยิบจากถาด + แท็บ/ตำแหน่งที่เลื่อนไว้ (จำจนออกจากหน้าแต่ง) */
  const [trayItemId, setTrayItemId] = useState<string | null>(null);
  /** แบบตัดแบ่ง: ใบที่แตะล่าสุด (ชิ้นใหม่แบบใส่ใบเดียววางที่นี่) */
  const [lastPiece, setLastPiece] = useState(0);
  /** โหมดสลับช่อง: ช่องต้นทาง (แตะช่องปลายทางบนบอร์ด) */
  const [swapFrom, setSwapFrom] = useState<Spot | null>(null);
  const [trayTab, setTrayTab] = useState<string | null>(null);
  const trayScroll = useRef(0);
  /** หน้าต่างยืนยัน "จบ" (หน้าเสร็จ) */
  const [finishAsk, setFinishAsk] = useState(false);
  /** ถามก่อนส่งให้ร้าน (กันกดพลาด) */
  const [sendAsk, setSendAsk] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [restored, setRestored] = useState(false);
  // แบบที่ทำเสร็จแล้ว + แบบที่กำลังแก้ (null = แบบใหม่) + สถานะส่งให้ร้าน (ข้อ 29)
  const [designs, setDesigns] = useState<Design[]>([]);
  const [designId, setDesignId] = useState<string | null>(null);
  const [send, setSend] = useState<"idle" | "sending" | "sent" | "failed" | "quota">("idle");
  const storageKey = session.storageKey;
  // คลังของตกแต่งของร้าน (Firestore) · ไม่ใช้ตอนพัฒนาแบบ session ปลอม ถ้าไม่มี Firebase
  const library = useLibrary();
  const trayTabs = useMemo(
    () => buildTrayTabs(library.assets, library.settings.categoryOrder, library.settings.categoryCovers),
    [library.assets, library.settings.categoryOrder, library.settings.categoryCovers],
  );

  // ---------- เปิดงานเดิม / บันทึกอัตโนมัติ ----------
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        void pruneOldSessions(storageKey).catch(() => undefined);
        const [saved, savedDesigns] = await Promise.all([loadBoard(storageKey), loadDesigns(storageKey)]);
        if (!alive) return;
        setDesigns(savedDesigns);
        if (!saved) return;
        const blobs = await loadPhotoBlobs(storageKey, referencedPhotoIds(saved.board));
        const bitmaps = new Map<string, ImageBitmap>();
        for (const [id, blob] of blobs) {
          try {
            bitmaps.set(id, await createImageBitmap(blob));
          } catch {
            // รูปเสีย: ปล่อยช่องว่าง
          }
        }
        if (!alive) return;
        setPhotos((m) => new Map([...m, ...bitmaps]));
        const restoredBoard = migrateBoard(saved.board);
        // งานก่อนมีรูปเชื่อม: รูปแต่ละใบไม่เหมือนกัน → เริ่มเป็นแยก จะได้ไม่ถูกเขียนทับ
        setHist(createHistory(restoredBoard.linkNew === undefined && photosDiffer(restoredBoard) ? { ...restoredBoard, linkNew: false } : restoredBoard));
        setLayoutId(saved.layoutId);
        // ขั้นเลือกรูปเดิม (ยกเลิกแล้ว) → กลับไปเลือกแบบ
        setStep(saved.step === "photos" ? "mode" : (saved.step ?? "edit"));
        setDesignId(saved.designId ?? null);
        const sent = savedDesigns.find((d) => d.id === saved.designId);
        if (sent) setSend(sent.sentAt ? "sent" : "failed");
        void prunePhotos(storageKey, saved.board, ...savedDesigns.map((d) => d.board)).catch(() => undefined);
      } catch (e) {
        console.warn("เปิดงานเดิมไม่ได้", e);
      } finally {
        if (alive) setRestored(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [storageKey]);

  const hasBoard = step === "edit" || step === "done";
  const latest = useRef({ board, layoutId, step, designId });
  useEffect(() => {
    latest.current = { board, layoutId, step, designId };
    if (!restored || !hasBoard) return;
    const t = window.setTimeout(() => void saveBoard(storageKey, board, layoutId, step, designId).catch((e) => console.warn("บันทึกงานไม่ได้", e)), 400);
    return () => window.clearTimeout(t);
  }, [board, layoutId, step, designId, restored, hasBoard, storageKey]);
  useEffect(() => {
    if (!restored) return;
    const flush = () => {
      const l = latest.current;
      if (document.visibilityState === "hidden" && (l.step === "edit" || l.step === "done")) void saveBoard(storageKey, l.board, l.layoutId, l.step, l.designId).catch(() => undefined);
    };
    document.addEventListener("visibilitychange", flush);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", flush);
      window.removeEventListener("pagehide", flush);
    };
  }, [restored, storageKey]);

  // ---------- การแก้ + ประวัติ ----------
  const markEdited = () => {
    session.reportDirty(true);
  };
  const change = (fn: (b: Board) => Board) => {
    setHist((h) => commit(h, fn(h.present)));
    markEdited();
  };
  const live = (fn: (b: Board) => Board) => setHist((h) => replace(h, fn(h.present)));
  const settle = () => {
    setHist((h) => end(h));
    markEdited();
  };

  const flash = (msg: string, ms = 2600) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((m) => (m === msg ? null : m)), ms);
  };

  /** เลือกรูปจากเครื่อง (ต้องเรียกจากการแตะโดยตรง) · คืน id ที่โหลดสำเร็จ */
  const pickAndLoad = async (multiple: boolean): Promise<string[]> => {
    const files = await pickImageFiles(multiple);
    if (!files.length) return [];
    setLoading(true);
    try {
      const { photos: added, failed } = await loadPhotos(files);
      if (failed) flash(added.length ? `มี ${failed} ไฟล์ที่เปิดไม่ได้` : "เปิดรูปไม่ได้ ลองเลือกรูปอื่น");
      setPhotos((m) => {
        const next = new Map(m);
        added.forEach((p) => next.set(p.id, p.bitmap));
        return next;
      });
      added.forEach((p) => void savePhoto(storageKey, p.id, p.blob).catch((e) => console.warn("เก็บรูปไม่ได้", e)));
      return added.map((p) => p.id);
    } finally {
      setLoading(false);
    }
  };

  const pickInto = async (target: { slotId: string } | { frameId: string; cell?: number } | null) => {
    const one = !!target && ("slotId" in target || target.cell !== undefined);
    const ids = await pickAndLoad(!one);
    if (!ids.length) return;
    if (target && "slotId" in target) change((b) => mirrorSpots(setSlotPhoto(b, target.slotId, ids[0]), [target]));
    else if (target && target.cell !== undefined) {
      const cell = target.cell;
      change((b) => mirrorSpots(setFramePhoto(b, target.frameId, cell, ids[0]), [{ frameId: target.frameId, cell }]));
    } else if (target) change((b) => mirrorSpots(fillFrame(b, target.frameId, ids), [{ frameId: target.frameId, cell: 0 }]));
    else {
      const placed = fillPhotosLinked(board, ids).placed;
      change((b) => fillPhotosLinked(b, ids).board);
      if (placed < ids.length) flash(`ใส่ได้ ${placed} รูป ช่องเต็มแล้ว (เลือกมา ${ids.length})`);
    }
  };

  /** สร้างบอร์ดจากแบบที่เลือก (Scrapbook = ตามแนว/ชุดเริ่มต้น) แล้วเติมรูปตามลำดับ */
  const startBoard = (ids: string[], lid = layoutId) => {
    const l = getLayout(lid);
    let b = l.free ? createScrapbook(scrap.orientation, scrap.preset) : createBoard(lid, "cream");
    if (ids.length) b = fillPhotosLinked(b, ids).board;
    setHist(createHistory(b));
    setSelectedId(null);
    setPanel("none");
    setStep("edit");
    markEdited();
  };

  // ---------- ตัวเลือกบนบอร์ด ----------
  const selected = board.items.find((it) => it.id === selectedId) ?? null;
  const selectedSlot = selected ? null : board.slots.find((sl) => sl.id === selectedId) ?? null;
  const slotIndex = selectedSlot ? board.slots.indexOf(selectedSlot) + 1 : 0;
  const names = useMemo(
    () => itemNames(board, (id) => (libId(id) ? libraryAsset(libId(id)!)?.asset.name ?? "สติ๊กเกอร์" : getSticker(id).name)),
    // revision: ชื่อของร้านพร้อมหลังโหลดคลัง
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [board, library.revision],
  );
  const crossing = !!selected && board.locked && crossesCut(selected, board.cuts);
  const selectionName = selected ? names.get(selected.id) ?? "" : selectedSlot ? `ช่อง ${slotIndex}` : "";
  const filled =
    board.slots.filter((sl) => sl.photoId).length +
    board.items.reduce((n, it) => n + (isFrame(it) ? it.photos.filter(Boolean).length : 0), 0);
  const capacity = photoCapacity(board);
  // บอร์ดใช้ของร้านที่ยังโหลดไม่เสร็จ: ส่ง/เซฟตอนนี้จะได้รูปไม่ครบ
  const waiting = library.load.loading && usesUnloaded(board);

  /** สวิตช์เชื่อม/แยก · แยก -> เชื่อม ตอนรูปแต่ละใบไม่เหมือนกัน: ถามใบต้นแบบก่อน */
  const toggleLink = async () => {
    if (linkingOn(board)) return change((b) => ({ ...b, linkNew: false }));
    if (!photosDiffer({ ...board, linkNew: true })) return change((b) => relinkFrom(b, 0));
    const pieces = boardPieces(board);
    const sel = selected ? [...piecesOf(board, selected.id)][0] : undefined;
    let k = Math.min(sel ?? lastPiece, pieces.length - 1);
    const { w, h } = boardSize(board.orientation);
    const ok = await ask({
      title: "ใช้รูปใบไหนเป็นต้นแบบ",
      body: (
        <>
          <p>รูปแต่ละใบตอนนี้ไม่เหมือนกัน ใบอื่นจะเปลี่ยนรูปตามใบที่เลือก</p>
          <PiecePick pieces={pieces} w={w} h={h} initial={k} onPick={(v) => (k = v)} />
        </>
      ),
      ok: "เชื่อมทุกใบ",
      cancel: "ยกเลิก",
    });
    if (ok) change((b) => relinkFrom(b, k));
  };

  const select = (id: string | null) => {
    if (id && id !== selectedId) haptic("tick");
    setSelectedId(id);
    setPanel("none");
  };
  const onBoardTap = (p: Point) => {
    // จำใบที่แตะล่าสุด: ชิ้นใหม่แบบใส่ใบเดียวไปวางที่ใบนี้
    const ps = boardPieces(board);
    if (ps.length > 1) setLastPiece(pieceAt(ps, p.x, p.y));
    const item = hitVisible(board, p);
    // โหมดสลับช่อง: แตะช่องปลายทาง
    if (swapFrom) {
      const to = spotAt(board, p, item);
      setSwapFrom(null);
      if (to && spotKey(to) !== spotKey(swapFrom)) {
        change((b) => mirrorSpots(swapSpots(b, swapFrom, to), [swapFrom, to]));
        haptic("tick");
        flash("สลับรูปแล้ว");
      } else flash("ยกเลิกการสลับ");
      return;
    }
    const slot = item ? null : hitSlot(board, p);
    select(item?.id ?? slot?.id ?? null);
    // แตะช่องว่าง = เลือกรูปใส่ช่องนั้นเลย
    if (slot && !slot.photoId) void pickInto({ slotId: slot.id });
  };
  const startSwap = (from: Spot) => {
    setSwapFrom(from);
    setSelectedId(null);
    setFrameTarget(null);
    setPanel("none");
    flash("แตะช่องที่จะสลับรูปด้วย", 4000);
  };
  const canSwap = photoCapacity(board) > 1;

  /** ชิ้นที่เพิ่งหยิบจากถาด: กด "เรียบร้อย"/"ลบ" แล้วกลับไปที่ถาดเดิม (หยิบต่อได้เลย) */
  const backToTray = () => {
    setSelectedId(null);
    setTrayItemId(null);
    setPanel("tray");
  };
  const fromTray = !!selected && selected.id === trayItemId;

  const onItemAction = (a: ItemAction) => {
    if (!selected) return;
    if (a === "done") return fromTray ? backToTray() : select(null);
    // ชิ้นที่ผูกกัน (แบบตัดแบ่ง): ทำกับทั้งกลุ่ม
    if (a === "front") change((b) => reorderLinked(b, selected.id, "front"));
    else if (a === "back") change((b) => reorderLinked(b, selected.id, "back"));
    else if (a === "delete") {
      haptic("remove");
      change((b) => removeLinked(b, selected.id));
      if (fromTray) backToTray();
      else select(null);
    } else if (a === "duplicate") {
      const r = duplicateLinked(board, selected.id);
      change(() => r.board);
      setSelectedId(r.newId);
    }
  };

  const onTrayPick = (e: TrayEntry) => {
    // ข้อความใหม่ใช้ฟอนต์/สีล่าสุด · ป้ายสำเร็จรูปในถาดยังกำหนดคู่สีของตัวเอง
    const init =
      e.init.kind === "text" ? { ...e.init, ...lastText } : e.init;
    let item = createItem(board, init);
    // แบบตัดแบ่ง: วางกลางใบที่แตะล่าสุด (ไม่วางทับเส้นตัดกลางบอร์ด)
    const ps = boardPieces(board);
    if (ps.length > 1) {
      const q = ps[Math.min(lastPiece, ps.length - 1)];
      item = { ...item, x: q.x + q.w / 2, y: q.y + q.h / 2 };
      if (linkingOn(board) && !tipShown()) flash("ใส่ทุกใบให้เหมือนกัน · เปลี่ยนเป็นใบเดียวได้ที่ \"อยู่ที่ใบ\"", 4500);
    }
    // แบบตัดแบ่ง + สวิตช์เปิด: ได้สำเนาผูกกันในทุกใบ
    change((b) => addLinked(b, item).board);
    haptic("add");
    setRecent((r) => pushRecent(r, e.key));
    select(item.id);
    setTrayItemId(item.id);
    // ข้อความ/ป้าย/ลูกปัด: เปิดแผ่นพิมพ์ทันที
    if (isTextLike(item)) setPanel("text");
  };

  /** แก้จากแผ่นพิมพ์: ทุกการเปลี่ยนรวมเป็นย้อนกลับครั้งเดียวตอนกด "เสร็จ" */
  const onTextChange = useCallback(
    (id: string, kind: Item["kind"], p: TextPatch) => {
      live((b) => syncLinked(patchItem(b, id, p as Partial<Item>), id));
      if (kind === "text" && (p.font || p.color || p.style || "fx" in p))
        setLastText((l) => ({ font: p.font ?? l.font, color: p.color ?? l.color, style: p.style ?? l.style, fx: "fx" in p ? p.fx : l.fx }));
    },
    [],
  );

  /**
   * เซฟรูป: ตรวจสิทธิ์กับ session → วาดใหม่ที่ 1200×1800 (300 dpi) → แชร์/ดาวน์โหลด → แจ้ง session ว่าเซฟแล้ว
   * share = true: มือถือเปิดหน้าแชร์ของระบบ (บันทึกรูปภาพ / ส่ง LINE) · false: ดาวน์โหลดเป็นไฟล์
   */
  // ---------- ส่งให้ร้าน (ข้อ 29) ----------
  const quotaLeftNow = session.plan.designQuota === null ? null : Math.max(0, session.plan.designQuota - session.designsDone);
  const updateDesigns = (list: Design[]) => {
    setDesigns(list);
    void saveDesigns(storageKey, list).catch((e) => console.warn("เก็บรายการแบบไม่ได้", e));
  };

  /** กด "เสร็จ": ส่งแบบนี้ให้ร้าน (แบบใหม่นับโควตา · แก้แบบเดิมไม่นับ) */
  const submitDesign = async () => {
    const id = designId ?? uid("d_");
    const existing = designs.find((d) => d.id === id);
    const isNew = !existing?.sentAt;
    if (isNew && quotaLeftNow === 0) {
      setSend("quota");
      return;
    }
    setSend("sending");
    let list = designs;
    try {
      const host = document.querySelector("main") ?? document.body;
      const { jpeg, thumb } = await exportBoardJpeg(board, photos, readFonts(host as HTMLElement));
      const d: Design = { id, layoutId, board, copies: existing?.copies ?? 1, thumb, sentAt: null };
      list = upsertDesign(designs, d);
      setDesignId(id);
      updateDesigns(list);
      const sent = upsertDesign(list, { ...d, sentAt: Date.now() });
      await session.submitDesign({ id, jpeg, copies: d.copies, isNew, totals: designTotals(sent) });
      updateDesigns(sent);
      setSend("sent");
      haptic("success");
      setCelebrate((n) => n + 1);
    } catch (e) {
      console.warn("ส่งให้ร้านไม่สำเร็จ", e);
      setSend("failed");
    }
  };

  // ส่งไม่สำเร็จ (เน็ตหลุด): ลองใหม่เองเมื่อกลับมาออนไลน์
  const retryRef = useRef(submitDesign);
  useEffect(() => {
    retryRef.current = submitDesign;
  });
  useEffect(() => {
    if (send !== "failed") return;
    const onOnline = () => void retryRef.current();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [send]);

  /** เปลี่ยนจำนวนแผ่นที่อยากปริ้น */
  const setCopies = (id: string, copies: number) => {
    const list = designs.map((d) => (d.id === id ? { ...d, copies: clampCopies(copies) } : d));
    updateDesigns(list);
    const d = list.find((x) => x.id === id);
    if (d?.sentAt) session.setCopies(id, d.copies, designTotals(list)).catch(() => flash("บันทึกจำนวนแผ่นไม่สำเร็จ ลองอีกครั้ง"));
  };

  /** ดูแบบที่ทำไว้ (แตะรูปย่อ) · โหลดรูปของแบบนั้นจากเครื่อง */
  const openDesign = async (id: string) => {
    const d = designs.find((x) => x.id === id);
    if (!d) return;
    const blobs = await loadPhotoBlobs(storageKey, referencedPhotoIds(d.board).filter((pid) => !photos.has(pid)));
    const bitmaps = new Map<string, ImageBitmap>();
    for (const [pid, blob] of blobs) {
      try {
        bitmaps.set(pid, await createImageBitmap(blob));
      } catch {
        /* รูปเสีย: ปล่อยช่องว่าง */
      }
    }
    if (bitmaps.size) setPhotos((m) => new Map([...m, ...bitmaps]));
    setHist(createHistory(migrateBoard(d.board)));
    setLayoutId(d.layoutId);
    setDesignId(d.id);
    setSend(d.sentAt ? "sent" : "failed");
  };

  /** ทำแบบถัดไป: บอร์ดใหม่ กลับไปหน้าเลือกประเภท */
  const nextDesign = () => {
    setTrayTab(null);
    trayScroll.current = 0;
    setTrayItemId(null);
    setDesignId(null);
    setSend("idle");
    setSelectedId(null);
    setHist(createHistory(createBoard("strips-2x4")));
    setStep("mode");
  };

  const save = async (share = true) => {
    setSaving(true);
    try {
      if (!(await session.authorizeExport())) {
        flash("session นี้จบแล้ว เซฟเพิ่มไม่ได้");
        return;
      }
      const host = document.querySelector("main") ?? document.body;
      const blob = await exportBoardPng(board, photos, readFonts(host as HTMLElement));
      const result = await saveOrShare(blob, exportFileName(session.label), share);
      if (result === "cancelled") return;
      session.reportSaved();
      flash(result === "shared" ? "เซฟแล้ว · ส่งรูปให้พนักงานเพื่อพิมพ์ได้เลย" : "ดาวน์โหลดไฟล์แล้ว");
    } catch (e) {
      console.warn("ส่งออกรูปไม่ได้", e);
      flash("เซฟรูปไม่สำเร็จ ลองอีกครั้ง");
    } finally {
      setSaving(false);
    }
  };

  const closingDialog =
    session.state === "closing" ? (
      <div className={s.scrim} role="alertdialog" aria-modal="true" aria-labelledby="closing-title">
        <div className={s.dialog}>
          <h2 id="closing-title" className={s.title}>
            ร้านกำลังจะปิด session
          </h2>
          <p className={s.sub}>กรุณาบันทึกรูปภาพก่อน ถ้าไม่บันทึก งานที่ยังไม่ได้เซฟจะหายไป</p>
          <button type="button" className={`${s.btn} ${s.primary}`} onClick={() => save()} disabled={saving} autoFocus>
            {saving ? "กำลังเซฟ…" : "บันทึกรูปเลย"}
          </button>
          <button type="button" className={s.btn} onClick={session.finish}>
            ไม่บันทึก จบเลย
          </button>
        </div>
      </div>
    ) : null;

  // ---------- หน้าจอ ----------
  if (session.state === "ended") {
    return (
      <main className={s.page}>
        <div className={s.endCard}>
          <CatMascot mood="happy" />
          <h1 className={s.title}>ขอบคุณที่ใช้บริการ</h1>
          <p className={s.sub}>รับรูปที่ปริ้นได้ที่ร้าน</p>
          {designs.some((d) => d.sentAt) && (
            <p className={s.sub}>
              ปริ้น {designTotals(designs).copies} แผ่น
              {printBill(session.plan, designTotals(designs).copies).owed > 0 && ` · จ่ายเพิ่ม ฿${printBill(session.plan, designTotals(designs).copies).owed} ที่ร้าน`}
            </p>
          )}
        </div>
      </main>
    );
  }

  if (!restored) {
    return (
      <main className={s.page}>
        <div className={s.endCard}>
          <PawLoader label="กำลังเปิดงาน" />
          <p className={s.sub}>กำลังเปิดงาน…</p>
        </div>
      </main>
    );
  }

  // ---------- เลือกประเภท → Photobooth (แบบมีช่อง) / Scrapbook frame (คอลลาจ) ----------
  const modes = (["photobooth", "scrapbook"] as BoothMode[]).filter((m) => !library.settings.disabledModes.includes(m));
  const enabledModes = modes.length ? modes : (["photobooth", "scrapbook"] as BoothMode[]);
  const single = enabledModes.length === 1;
  // ร้านเปิดไว้ประเภทเดียว: ข้ามหน้าเลือกประเภท
  const view: FlowStep = step === "mode" && single ? (enabledModes[0] === "photobooth" ? "layout" : "scrap") : step;
  const isScrap = !!getLayout(layoutId).free;
  const goMode = (m: BoothMode) => {
    if (m === "scrapbook") {
      setStep("scrap");
      return;
    }
    if (getLayout(layoutId).free) setLayoutId("strips-2x4");
    setStep("layout");
  };

  if (view === "mode") {
    return (
      <main className={s.page}>
        <ModePicker
          enabled={enabledModes}
          onPick={goMode}
          guestName={session.guestName}
          note={
            session.plan.designQuota === null
              ? "ทำได้ไม่จำกัด · ผสม Photobooth / Scrapbook ได้"
              : `ทำได้ ${session.plan.designQuota} แบบ (เหลือ ${quotaLeftNow ?? 0}) · ผสม Photobooth / Scrapbook ได้`
          }
        />
        {closingDialog}
      </main>
    );
  }

  if (view === "layout") {
    return (
      <main className={s.page}>
        <LayoutPicker
          value={isScrap ? "strips-2x4" : layoutId}
          disabled={library.settings.disabledLayouts}
          onChange={setLayoutId}
          onBack={single ? undefined : () => setStep("mode")}
          onNext={() => {
            // ไม่มีขั้นเลือกรูปแล้ว: เข้าบอร์ดเลย ใส่รูปบนบอร์ดที่เห็นกรอบจริง
            const lid = isScrap ? "strips-2x4" : layoutId;
            setLayoutId(lid);
            startBoard([], lid);
          }}
        />
        {closingDialog}
      </main>
    );
  }

  if (view === "scrap") {
    return (
      <main className={s.page}>
        <ScrapSetup
          orientation={scrap.orientation}
          preset={scrap.preset}
          onChange={setScrap}
          onBack={single ? undefined : () => setStep("mode")}
          onNext={() => {
            setLayoutId("collage");
            startBoard([], "collage");
          }}
        />
        {closingDialog}
      </main>
    );
  }

  if (step === "done") {
    const totals = designTotals(designs);
    const bill = printBill(session.plan, totals.copies);
    const title =
      send === "sending"
        ? "กำลังส่งให้ร้าน…"
        : send === "failed"
          ? "ส่งไม่สำเร็จ"
          : send === "quota"
            ? `ทำครบ ${session.plan.designQuota} แบบแล้ว`
            : send === "sent"
              ? "ส่งให้ร้านแล้ว ✓"
              : "เสร็จแล้ว น่ารักมาก";
    const left = quotaLeftNow;
    const canNext = (left === null || left > 0) && send !== "failed" && send !== "quota";
    const retry = send === "failed" || send === "quota";
    return (
      <main className={s.page}>
        <Showcase
          board={board}
          photos={photos}
          onSwipe={(dir) => {
            const i = designs.findIndex((d) => d.id === designId);
            const to = designs[i + dir];
            if (i >= 0 && to) void openDesign(to.id);
          }}
          title={title}
          mascot={send === "sending" ? <PawLoader label="กำลังส่ง" /> : <CatMascot key={celebrate} mood={send === "sent" ? "happy" : "hi"} size={40} animate={false} />}
          sub={
            send === "failed"
              ? "เน็ตหลุดหรือช้า · จะส่งใหม่เองเมื่อกลับมาออนไลน์"
              : send === "quota"
                ? "อยากทำเพิ่ม? แจ้งพนักงานได้เลย"
                : "รับรูปที่ปริ้นได้ที่ร้าน"
          }
          middle={
            designs.length > 0 && (
              <>
                <DesignPager designs={designs} currentId={designId} onGo={(id) => void openDesign(id)} onCopies={setCopies} />
                <p className={s.billLine}>
                  ปริ้น {totals.copies} แผ่น · รวมในแพ็ก {Math.min(totals.copies, session.plan.includedPrints)}/{session.plan.includedPrints}
                  {bill.extra > 0 && (
                    <>
                      {" "}
                      · เพิ่ม {bill.extra} แผ่น <b>฿{bill.owed}</b> จ่ายที่ร้าน
                    </>
                  )}
                </p>
              </>
            )
          }
          extra={
            // 3 ระดับ: ปุ่มหลักเต็มแถว → แต่งต่อ/โหลดลงเครื่อง → จบ (ปุ่มโปร่ง)
            <div className={s.doneBtns}>
              {retry ? (
                <button type="button" className={`${s.btn} ${s.primary} ${s.doneMain}`} onClick={() => void submitDesign()} disabled={waiting}>
                  <DoneIcon name="send" /> {waiting ? "รอโหลด…" : "ส่งอีกครั้ง"}
                </button>
              ) : canNext ? (
                <button type="button" className={`${s.btn} ${s.primary} ${s.doneMain}`} onClick={nextDesign} disabled={send === "sending"}>
                  <DoneIcon name="plus" /> ทำแบบถัดไป{left !== null ? ` (เหลือ ${left})` : ""}
                </button>
              ) : (
                <button type="button" className={`${s.btn} ${s.primary} ${s.doneMain}`} onClick={() => setFinishAsk(true)} disabled={send === "sending"}>
                  <DoneIcon name="check" /> จบ · รับรูปที่ร้าน
                </button>
              )}
              <div className={s.doneRow}>
                <button type="button" className={`${s.btn} ${s.doneSub}`} onClick={() => setStep("edit")}>
                  <DoneIcon name="pencil" /> แต่งต่อ
                </button>
                <button type="button" className={`${s.btn} ${s.doneSub}`} onClick={() => save(true)} disabled={saving || waiting}>
                  <DoneIcon name="download" /> {saving ? "กำลังเซฟ…" : waiting ? "รอโหลด…" : "โหลดลงเครื่อง"}
                </button>
              </div>
              {(canNext || retry) && (
                <button type="button" className={s.doneEnd} onClick={() => setFinishAsk(true)} disabled={send === "sending"}>
                  จบ
                </button>
              )}
            </div>
          }
        />
        {notice && (
          <p className={`${s.toast} ${s.toastTop}`} role="status">
            {notice}
          </p>
        )}
        {celebrate > 0 && <Celebration key={celebrate} />}
        {finishAsk && (
          <div className={s.scrim} role="alertdialog" aria-modal="true" aria-labelledby="finish-title" onClick={() => setFinishAsk(false)}>
            <div className={`${s.dialog} ${s.finishDialog}`} onClick={(e) => e.stopPropagation()}>
              <CatMascot mood="happy" size={64} animate={false} />
              <h2 id="finish-title" className={s.title}>
                จบเลยไหม
              </h2>
              <p className={s.finishSum}>
                ส่งให้ร้าน <b>{totals.designs} แบบ</b> · ปริ้น <b>{totals.copies} แผ่น</b>
                {bill.owed > 0 && (
                  <>
                    <br />
                    จ่ายเพิ่ม <b className={s.finishOwe}>฿{bill.owed}</b> ที่ร้าน
                  </>
                )}
              </p>
              <p className={s.sub}>จบแล้วกลับมาแก้ไม่ได้ · รับรูปที่ปริ้นได้ที่ร้าน</p>
              <button
                type="button"
                className={`${s.btn} ${s.primary}`}
                onClick={() => {
                  setFinishAsk(false);
                  session.finish();
                }}
              >
                จบเลย
              </button>
              <button type="button" className={s.btn} onClick={() => setFinishAsk(false)} autoFocus>
                ยังก่อน
              </button>
            </div>
          </div>
        )}
        {closingDialog}
      </main>
    );
  }

  // ---------- แต่ง ----------
  const strip = (
    <ThumbStrip
      items={board.items}
      names={names}
      photos={photos}
      selectedId={selectedId}
      onSelect={setSelectedId}
      onAll={() => {
        setSelectedId(null);
        setPanel("layers");
      }}
    />
  );

  const sentBefore = !!designs.find((d) => d.id === designId)?.sentAt;
  const sendNote = sentBefore
    ? "แก้แบบที่ส่งไปแล้ว · ไม่นับเป็นแบบใหม่"
    : quotaLeftNow === 0
      ? `ครบ ${session.plan.designQuota} แบบแล้ว · อยากทำเพิ่มแจ้งพนักงาน`
      : session.plan.designQuota === null
        ? "ส่งแล้วยังกลับมาแก้ได้"
        : `นับเป็นแบบที่ ${session.designsDone + 1} จาก ${session.plan.designQuota}`;
  const designText = `${designNumber(designs, designId)}${session.plan.designQuota !== null ? `/${session.plan.designQuota}` : ""}`;
  const frameCell = selected && frameTarget?.id === selected.id ? frameTarget.cell : null;
  const frameTabs =
    selected && isFrame(selected) ? (
      <FrameTargets
        frame={selected}
        cell={frameCell}
        onTarget={(cell) => setFrameTarget(cell === null ? null : { id: selected.id, cell })}
        onPickEmpty={(cell) => void pickInto({ frameId: selected.id, cell })}
      />
    ) : null;

  // บนแท็บเล็ต ถ้าไม่ได้เลือกอะไรและไม่ได้เปิดแผงอื่น ให้ถาดเปิดค้างไว้ในแผงขวา
  const effectivePanel: Panel = panel === "none" && wide && !selected && !selectedSlot ? "tray" : panel;

  let side: React.ReactNode;
  if (effectivePanel === "layers") {
    side = <LayersPanel items={board.items} names={names} photos={photos} selectedId={selectedId} onSelect={(id) => select(id)} onClose={() => setPanel("none")} />;
  } else if (effectivePanel === "tray") {
    side = (
      <Tray
        tabs={trayTabs}
        recent={recent}
        revision={library.revision}
        load={library.load}
        onPick={onTrayPick}
        tab={trayTab}
        onTab={(id) => {
          setTrayTab(id);
          trayScroll.current = 0;
        }}
        scrollTop={() => trayScroll.current}
        onScrollTop={(y) => (trayScroll.current = y)}
        onClose={wide ? undefined : () => setPanel("none")}
        full={!wide}
        linkAll={canLink(board) ? linkingOn(board) : undefined}
        onLinkAll={() => void toggleLink()}
      />
    );
  } else if (effectivePanel === "bg") {
    const bgLib = libId(board.background) ? libraryAsset(libId(board.background)!) : undefined;
    side = (
      <BackgroundPicker
        value={board.background}
        shop={library.assets.filter((a) => a.type === "background" && a.asBoard)}
        load={library.load}
        fit={bgLib ? (board.bgFit ?? backgroundFit(bgLib)) : undefined}
        scale={board.bgScale ?? 1}
        // เปลี่ยนรูปหรือแบบ: ขนาดกลับเป็นค่าตั้งต้น
        onPick={(id) => change((b) => ({ ...b, background: id, bgFit: undefined, bgScale: undefined }))}
        onFit={(fit) => change((b) => ({ ...b, bgFit: fit, bgScale: undefined }))}
        onScale={(v) => live((b) => ({ ...b, bgScale: v }))}
        onScaleEnd={settle}
        onClose={() => setPanel("none")}
      />
    );
  } else if (effectivePanel === "text" && isTextLike(selected)) {
    const id = selected.id;
    const kind = selected.kind;
    side = (
      <TextSheet
        key={id}
        item={selected}
        fonts={availableFonts(library.settings.disabledFonts)}
        onChange={(p) => onTextChange(id, kind, p)}
        onDone={() => {
          settle();
          // ลบข้อความจนว่าง = เอาชิ้นออก
          if (!selected.text.trim()) change((b) => removeLinked(b, id));
          setPanel("none");
        }}
      />
    );
  } else if (selectedSlot) {
    side = (
      <SlotPanel
        slot={selectedSlot}
        name={selectionName}
        photos={photos}
        onFit={(fit) => live((b) => mirrorSpots(setSlotFit(b, selectedSlot.id, fit), [{ slotId: selectedSlot.id }]))}
        onGestureEnd={settle}
        onPick={() => pickInto({ slotId: selectedSlot.id })}
        onSwap={selectedSlot.photoId && canSwap ? () => startSwap({ slotId: selectedSlot.id }) : undefined}
        top={
          <div className={p.curveRow} role="group" aria-label="มุมช่องรูป (ทุกช่อง)">
            <span className={p.rowLabel}>มุมรูป</span>
            <button type="button" className={p.chip} aria-pressed={board.slotCorner === "square"} onClick={() => change((b) => ({ ...b, slotCorner: "square" }))}>
              ◻ เหลี่ยม
            </button>
            <button type="button" className={p.chip} aria-pressed={board.slotCorner !== "square"} onClick={() => change((b) => ({ ...b, slotCorner: undefined }))}>
              ▢ มน
            </button>
          </div>
        }
        onRemove={() => change((b) => mirrorSpots(setSlotPhoto(b, selectedSlot.id, null), [{ slotId: selectedSlot.id }]))}
        onDone={() => select(null)}
      />
    );
  } else if (selected && isFrame(selected) && frameCell !== null) {
    // แพดคุมรูปในช่องของกรอบ: ใช้แผงเดียวกับช่องรูปของแบบ (ช่องเทียมขนาดเท่าช่องในกรอบ)
    const c = frameCells(selected)[frameCell];
    const cellSlot = { id: `${selected.id}#${frameCell}`, x: 0, y: 0, w: c.w, h: c.h, photoId: selected.photos[frameCell] ?? null, fit: frameFit(selected, frameCell) };
    const fid = selected.id;
    const cell = frameCell;
    side = (
      <SlotPanel
        slot={cellSlot}
        name={` ${cell + 1} ใน${names.get(fid) ?? "กรอบ"}`}
        photos={photos}
        top={frameTabs}
        onFit={(fit) => live((b) => mirrorSpots(setFrameFit(b, fid, cell, fit), [{ frameId: fid, cell }]))}
        onGestureEnd={settle}
        onPick={() => pickInto({ frameId: fid, cell })}
        onRemove={() => change((b) => mirrorSpots(setFramePhoto(b, fid, cell, null), [{ frameId: fid, cell }]))}
        onSwap={cellSlot.photoId && canSwap ? () => startSwap({ frameId: fid, cell }) : undefined}
        onDone={() => setFrameTarget(null)}
      />
    );
  } else if (selected) {
    side = (
      <>
        {crossing && (
          <p className={s.warn} role="status">
            ทับเส้นตัด · ส่วนที่เลยเส้นจะไม่แสดง
          </p>
        )}
        <ItemPanel
          item={selected}
          name={names.get(selected.id) ?? ""}
          photos={photos}
          strip={strip}
          onChange={(t) => live((b) => transformLinked(b, selected.id, t))}
          linkedCount={selected.link ? groupOf(board, selected.id).length : 0}
          frameColor={
            isFrame(selected)
              ? { value: selected.color, onPick: (c) => change((b) => syncLinked(patchItem(b, selected.id, { color: c } as Partial<Item>), selected.id)) }
              : undefined
          }
          pieceMap={
            canLink(board) ? (
              <PieceMap
                pieces={boardPieces(board)}
                w={boardSize(board.orientation).w}
                h={boardSize(board.orientation).h}
                on={piecesOf(board, selected.id)}
                onAll={() => change((b) => setPieces(b, selected.id, "all").board)}
                onPiece={(k) => {
                  const r = setPieces(board, selected.id, k);
                  change(() => r.board);
                  if (r.id !== selected.id) {
                    setSelectedId(r.id);
                    if (trayItemId === selected.id) setTrayItemId(r.id);
                  }
                }}
              />
            ) : undefined
          }
          onGestureEnd={settle}
          onAction={onItemAction}
          onAddPhotos={isFrame(selected) ? () => pickInto({ frameId: selected.id }) : undefined}
          targets={frameTabs}
          onEditText={isTextLike(selected) ? () => setPanel("text") : undefined}
        />
      </>
    );
  } else {
    side = (
      <>
        <p className={s.hintLine}>
          {swapFrom
            ? "แตะช่องที่จะสลับรูปด้วย"
            : filled === 0 && capacity > 0
              ? `แบบที่ ${designText} · แตะช่องหรือกด "ใส่รูป" เพื่อเริ่ม`
              : `แบบที่ ${designText} · แตะชิ้นหรือช่องรูปบนบอร์ดเพื่อปรับด้วยแพด`}
        </p>
        <nav className={s.dock} aria-label="เครื่องมือ">
          <button type="button" onClick={() => setPanel("tray")}>
            <Icon d={["M4 5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v9l-6 6H5a1 1 0 0 1-1-1z", "M14 20v-4a2 2 0 0 1 2-2h4"]} />
            ของแต่ง
          </button>
          <button type="button" onClick={() => pickInto(null)} disabled={loading} data-hot={filled === 0 && capacity > 0 ? "" : undefined}>
            <Icon d={["M4 6a2 2 0 0 1 2-2h8", "M4 6v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6", "M16 5h6M19 2v6", "m4 17 5-5 4 4 2-2 5 5"]} />
            {loading ? "กำลังเปิด…" : `ใส่รูป ${filled}/${capacity}`}
          </button>
          <button type="button" onClick={() => setPanel("bg")}>
            <Icon d={["M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-1-2 0-3 3 0 4-1a9 9 0 0 0-6-12z", "M8 11h.01M12 7h.01M16 10h.01"]} />
            พื้นหลัง
          </button>
        </nav>
      </>
    );
  }

  return (
    <main className={`${s.page} ${s.editor}`}>
      <header className={s.top}>
        <button
          type="button"
          className={s.roundBtn}
          aria-label="เปลี่ยนแบบ"
          onClick={() => {
            void ask({
              title: "เปลี่ยนแบบใหม่?",
              body: "งานบนบอร์ดนี้จะถูกแทนที่",
              ok: "เปลี่ยนแบบ",
              danger: true,
              icon: <CatMascot mood="hi" size={56} animate={false} />,
            }).then((ok) => {
              if (!ok) return;
              select(null);
              setStep("mode");
            });
          }}
        >
          <Icon d={["m15 5-7 7 7 7"]} />
        </button>
        <button type="button" className={s.roundBtn} onClick={() => setHist((h) => undo(h))} disabled={!canUndo(hist)} aria-label="ย้อนกลับ">
          <Icon d={["M9 14 4 9l5-5", "M4 9h10a6 6 0 0 1 0 12h-3"]} />
        </button>
        <button type="button" className={s.roundBtn} onClick={() => setHist((h) => redo(h))} disabled={!canRedo(hist)} aria-label="ทำซ้ำ">
          <Icon d={["m15 14 5-5-5-5", "M20 9H10a6 6 0 0 0 0 12h3"]} />
        </button>
        <span className={s.spacer} />
        {remaining && <span className={s.badge}>เหลือ {remaining}</span>}
        {/* จอแคบ: แถบบนเต็มแล้ว (ปุ่มเสร็จต้องเห็นเสมอ) · บอกแบบที่ k/N ในบรรทัดคำแนะนำแทน */}
        {wide && (
          <span className={`${s.badge} ${s.nowrap}`} title="แบบที่กำลังแต่ง">
            แบบที่ {designText}
          </span>
        )}
        <button
          type="button"
          className={s.pillBtn}
          aria-pressed={effectivePanel === "layers"}
          onClick={() => {
            setSelectedId(null);
            setPanel((p) => (p === "layers" ? "none" : "layers"));
          }}
        >
          <Icon d={["m12 3 9 5-9 5-9-5z", "m3 13 9 5 9-5"]} />
          <span aria-hidden="true">{board.items.length}</span>
          <span className={s.srOnly}>ชิ้นงาน {board.items.length} ชิ้น</span>
        </button>
        <button type="button" className={s.roundBtn} onClick={() => setPreview(true)} aria-label="ดูตัวอย่าง">
          <Icon d={["M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z", "M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0"]} />
        </button>
        <button
          type="button"
          className={`${s.pillBtn} ${s.primaryPill}`}
          onClick={() => {
            select(null);
            setSendAsk(true);
          }}
          disabled={waiting}
        >
          {waiting ? "รอโหลด…" : "เสร็จ"}
        </button>
      </header>

      <section className={s.stage} aria-label="บอร์ดแต่งรูป">
        <BoardCanvas
          board={board}
          photos={photos}
          label={`บอร์ด 4×6 นิ้ว แบบ${getLayout(board.layoutId).name} · ${session.label}`}
          selectedId={selected?.id ?? selectedSlot?.id ?? null}
          selectedName={selectionName}
          selectedWarn={crossing}
          revision={library.revision}
          onTap={onBoardTap}
        />
        {waiting && (
          <div className={s.boardLoading} role="status">
            {library.load.slow ? (
              <>
                <span>เน็ตช้า · ของแต่งยังโหลดไม่เสร็จ</span>
                <button type="button" className={s.btn} onClick={library.load.retry}>
                  ลองใหม่
                </button>
              </>
            ) : (
              <>
                <PawLoader />
                <span>กำลังโหลดของแต่ง…</span>
              </>
            )}
          </div>
        )}
      </section>

      <div className={s.side}>
        {notice && (
          <p className={s.toast} role="status">
            {notice}
          </p>
        )}
        {side}
      </div>

      {preview && (
        <Showcase board={board} photos={photos} onClose={() => setPreview(false)} />
      )}
      {askDialog}
      {sendAsk && (
        <div className={s.scrim} role="alertdialog" aria-modal="true" aria-labelledby="send-title" onClick={() => setSendAsk(false)}>
          <div className={`${s.dialog} ${s.finishDialog}`} onClick={(e) => e.stopPropagation()}>
            <CatMascot mood="hi" size={64} animate={false} />
            <h2 id="send-title" className={s.title}>
              ส่งแบบนี้ให้ร้านเลยไหม
            </h2>
            <p className={s.finishSum}>
              {sendNote}
              {capacity > filled && (
                <>
                  <br />
                  <b className={s.finishOwe}>ยังมีช่องว่าง {capacity - filled} ช่อง</b>
                </>
              )}
            </p>
            <button
              type="button"
              className={`${s.btn} ${s.primary}`}
              onClick={() => {
                setSendAsk(false);
                setStep("done");
                void submitDesign();
              }}
            >
              ส่งให้ร้าน
            </button>
            <button type="button" className={s.btn} onClick={() => setSendAsk(false)} autoFocus>
              แต่งต่อ
            </button>
          </div>
        </div>
      )}
        {closingDialog}
    </main>
  );
}

/** ไอคอนเส้นเล็กบนปุ่มหน้าเสร็จ (สีตามตัวอักษร) */
function DoneIcon({ name }: { name: "plus" | "pencil" | "download" | "check" | "send" }) {
  const d = {
    plus: "M12 5v14M5 12h14",
    pencil: "M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4",
    download: "M12 4v11M7 10l5 5 5-5M5 20h14",
    check: "M5 12.5l4.5 4.5L19 7",
    send: "M4 12l16-8-6 16-3-7-7-1z",
  }[name];
  return (
    <svg className={s.btnIcon} viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}

/** ข้อความแนะนำ "ใส่ทุกใบ" แสดงครั้งเดียวต่อเครื่อง */
function tipShown(): boolean {
  try {
    if (localStorage.getItem("booth-tip-linked")) return true;
    localStorage.setItem("booth-tip-linked", "1");
  } catch {
    /* โหมดส่วนตัว: แสดงได้ทุกครั้ง */
  }
  return false;
}
