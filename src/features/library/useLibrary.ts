"use client";

import { useEffect, useState } from "react";
import { isFirebaseConfigured } from "@/lib/firebase/config";
import { libraryAsset, loadLibrary } from "@/features/booth/canvas/library";
import { subscribeLibrary, subscribeLibrarySettings } from "./repo";
import { EMPTY_SETTINGS, type LibraryAsset, type LibrarySettings } from "./types";

/** โหลดคลังนานเกินนี้ = บอกลูกค้าว่าเน็ตช้า ให้กดลองใหม่ */
const SLOW_MS = 15_000;

export interface LibraryLoad {
  /** ยังโหลดคลังรอบแรกไม่เสร็จ */
  loading: boolean;
  /** โหลดนานเกิน SLOW_MS หรือโหลดไม่ได้ */
  slow: boolean;
  /** ภาพที่โหลดแล้ว / ทั้งหมด (total = 0 = ยังไม่รู้จำนวน) */
  done: number;
  total: number;
  retry: () => void;
}

/**
 * คลังของตกแต่งของร้าน (ที่เปิดใช้) + ค่าตั้ง สำหรับแอปลูกค้า
 * revision เพิ่มทุกครั้งที่ภาพโหลดเสร็จ ให้ canvas วาดใหม่ · ภาพไหนโหลดเสร็จก็ขึ้นในถาดทันที
 * ไม่มี Firebase / ออฟไลน์ = ใช้ชุดตั้งต้นในแอปอย่างเดียว
 */
export function useLibrary(enabled = true): { assets: LibraryAsset[]; settings: LibrarySettings; revision: number; load: LibraryLoad } {
  const active = enabled && isFirebaseConfigured;
  const [assets, setAssets] = useState<LibraryAsset[]>([]);
  const [settings, setSettings] = useState<LibrarySettings>(EMPTY_SETTINGS);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(active);
  const [slow, setSlow] = useState(false);
  const [done, setDone] = useState(0);
  const [total, setTotal] = useState(0);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!active) return;
    let alive = true;
    let first = true;
    const timer = setTimeout(() => alive && setSlow(true), SLOW_MS);
    const unsubA = subscribeLibrary(
      true,
      (list) => {
        const isFirst = first;
        first = false;
        if (isFirst) {
          setTotal(list.length);
          setDone(0);
        }
        let n = 0;
        void loadLibrary(list, () => {
          if (!alive || !isFirst) return;
          setDone(++n);
          setAssets(list.filter((a) => libraryAsset(a.id)));
          setRevision((r) => r + 1);
        }).then((changed) => {
          if (!alive) return;
          setAssets(list);
          if (changed) setRevision((r) => r + 1);
          if (isFirst) {
            clearTimeout(timer);
            setLoading(false);
            setSlow(false);
          }
        });
      },
      (msg) => {
        console.warn("โหลดคลังของร้านไม่ได้", msg);
        if (alive) setSlow(true);
      },
    );
    const unsubS = subscribeLibrarySettings((s) => alive && setSettings(s));
    return () => {
      alive = false;
      clearTimeout(timer);
      unsubA();
      unsubS();
    };
  }, [active, attempt]);

  const retry = () => {
    setSlow(false);
    setAttempt((a) => a + 1);
  };

  return { assets, settings, revision, load: { loading, slow, done, total, retry } };
}
