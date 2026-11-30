"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import type { ImageInfo, Page } from "@/types";
import { CUT_LINE_COLOR, CUT_LINE_MM, sheetSize } from "@/lib/constants";
import { imageGeometry } from "@/lib/geometry";
import { shapePath } from "@/lib/shapes";
import { formatSize } from "@/lib/units";
import { useElementSize } from "@/hooks/useElementSize";
import { useDialog } from "@/store/dialogStore";
import { useEditor } from "@/store/editorStore";
import { usePrefs } from "@/store/prefsStore";
import { IconButton } from "../ui/Button";
import s from "./editor.module.css";
import sheet from "./sheet.module.css";

/**
 * แผ่นแบบเดียวกับตอนพิมพ์ (วาดเหมือน renderPage ใน lib/export): พื้นหลัง → รูปตัดตามรูปทรง → เส้นตัด
 * ไม่มีตาราง ขอบปลอดภัย เส้นประของช่องว่าง หรือการลากใด ๆ
 */
function PrintLikeSheet({ page, images, scale, cutLines }: { page: Page; images: Record<string, ImageInfo>; scale: number; cutLines: boolean }) {
  const { w, h } = sheetSize(page);
  return (
    <svg
      className={s.previewSheet}
      width={w * scale}
      height={h * scale}
      viewBox={`0 0 ${w} ${h}`}
      style={{ background: page.background }}
      role="img"
      aria-label={`แผ่นกระดาษ ${page.frames.length} กรอบ`}
    >
      {page.frames.map((f) => {
        const d = shapePath(f.shape, f.wMm, f.hMm, f.heart);
        const info = f.imageId ? images[f.imageId] : undefined;
        const g = info ? imageGeometry(f, info) : null;
        const clipId = `pv-${f.id}`;
        return (
          <g key={f.id} transform={`translate(${f.xMm} ${f.yMm})`}>
            {info && g && (
              <>
                <clipPath id={clipId}>
                  <path d={d} />
                </clipPath>
                <image
                  href={info.url}
                  x={g.left}
                  y={g.top}
                  width={g.w}
                  height={g.h}
                  preserveAspectRatio="none"
                  clipPath={`url(#${clipId})`}
                />
              </>
            )}
            {cutLines && <path d={d} fill="none" stroke={CUT_LINE_COLOR} strokeWidth={CUT_LINE_MM} />}
          </g>
        );
      })}
    </svg>
  );
}

/**
 * ดูตัวอย่างเต็มจอ: แผ่นใหญ่ที่สุดเท่าที่จอให้ เหมือนตอนพิมพ์ แก้ไขไม่ได้
 * เลื่อนแผ่นด้วยปุ่ม แตะครึ่งซ้าย/ขวา หรือปุ่มลูกศรบนคีย์บอร์ด ปิดด้วย X หรือ Esc
 */
export function PreviewOverlay() {
  const close = useDialog((d) => d.close);
  const pages = useEditor((st) => st.pages);
  const pageIndex = useEditor((st) => st.pageIndex);
  const images = useEditor((st) => st.images);
  const goToPage = useEditor((st) => st.goToPage);
  const { unit, cutLines } = usePrefs();
  const [boxRef, box] = useElementSize<HTMLDivElement>();

  const page = pages[pageIndex];
  const { w, h } = sheetSize(page);
  const scale = Math.max(0.5, Math.min((box.width - 24) / w, (box.height - 24) / h));
  const count = pages.length;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowLeft") goToPage(useEditor.getState().pageIndex - 1);
      else if (e.key === "ArrowRight") goToPage(useEditor.getState().pageIndex + 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close, goToPage]);

  return createPortal(
    <div className={s.preview} role="dialog" aria-modal="true" aria-label="ดูตัวอย่างเต็มจอ">
      <div className={s.previewBar}>
        <span>
          ตัวอย่างเหมือนตอนพิมพ์ · {formatSize(w, h, unit)}
          {cutLines ? " · มีเส้นตัด" : ""}
        </span>
        <IconButton icon="x" label="ปิดตัวอย่าง" onClick={close} autoFocus />
      </div>
      <div
        ref={boxRef}
        className={s.previewBox}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          goToPage(pageIndex + (e.clientX < r.left + r.width / 2 ? -1 : 1));
        }}
      >
        {box.width > 0 && <PrintLikeSheet page={page} images={images} scale={scale} cutLines={cutLines} />}
      </div>
      {count > 1 && (
        <div className={s.previewFoot}>
          <div className={sheet.pager}>
            <IconButton icon="chev-l" label="แผ่นก่อนหน้า" disabled={pageIndex === 0} onClick={() => goToPage(pageIndex - 1)} />
            <span className={sheet.pagerLabel}>
              แผ่น {pageIndex + 1}/{count}
            </span>
            <IconButton icon="chev-r" label="แผ่นถัดไป" disabled={pageIndex >= count - 1} onClick={() => goToPage(pageIndex + 1)} />
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}
