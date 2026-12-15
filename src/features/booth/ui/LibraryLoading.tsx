"use client";

import type { LibraryLoad } from "@/features/library/useLibrary";
import { PawLoader } from "./CatMascot";
import s from "./panel.module.css";

/** แถบบอกว่าของของร้านยังโหลดอยู่ (ถาด/พื้นหลัง) · ไม่ขึ้นเมื่อโหลดเสร็จแล้ว */
export function LibraryLoading({ load }: { load: LibraryLoad }) {
  if (!load.loading) return null;
  if (load.slow) {
    return (
      <div className={s.libLoad} role="status">
        <span className={s.sub}>เน็ตช้า · ของของร้านยังโหลดไม่เสร็จ</span>
        <button type="button" className={s.chip} onClick={load.retry}>
          ลองใหม่
        </button>
      </div>
    );
  }
  return (
    <div className={s.libLoad} role="status">
      <PawLoader />
      <span className={s.sub}>กำลังโหลดของร้าน{load.total ? ` ${load.done}/${load.total}` : "…"}</span>
      <span className={s.libSkeleton} aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} />
        ))}
      </span>
    </div>
  );
}
