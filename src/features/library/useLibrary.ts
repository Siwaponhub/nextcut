"use client";

import { useEffect, useState } from "react";
import { isFirebaseConfigured } from "@/lib/firebase/config";
import { loadLibrary } from "@/features/booth/canvas/library";
import { subscribeLibrary, subscribeLibrarySettings } from "./repo";
import { EMPTY_SETTINGS, type LibraryAsset, type LibrarySettings } from "./types";

/**
 * คลังของตกแต่งของร้าน (ที่เปิดใช้) + ค่าตั้ง สำหรับแอปลูกค้า
 * revision เพิ่มทุกครั้งที่ภาพโหลดเสร็จ ให้ canvas วาดใหม่
 * ไม่มี Firebase / ออฟไลน์ = ใช้ชุดตั้งต้นในแอปอย่างเดียว
 */
export function useLibrary(enabled = true): { assets: LibraryAsset[]; settings: LibrarySettings; revision: number } {
  const [assets, setAssets] = useState<LibraryAsset[]>([]);
  const [settings, setSettings] = useState<LibrarySettings>(EMPTY_SETTINGS);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!enabled || !isFirebaseConfigured) return;
    let alive = true;
    const unsubA = subscribeLibrary(
      true,
      (list) => {
        void loadLibrary(list).then((changed) => {
          if (!alive) return;
          setAssets(list);
          if (changed) setRevision((r) => r + 1);
        });
      },
      (msg) => console.warn("โหลดคลังของร้านไม่ได้", msg),
    );
    const unsubS = subscribeLibrarySettings((s) => alive && setSettings(s));
    return () => {
      alive = false;
      unsubA();
      unsubS();
    };
  }, [enabled]);

  return { assets, settings, revision };
}
