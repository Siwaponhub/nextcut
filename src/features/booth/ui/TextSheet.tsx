"use client";

import { useEffect, useRef } from "react";
import { loadFontIds, readFonts } from "../canvas/BoardCanvas";
import { fontCss } from "../canvas/draw";
import type { FontDef } from "../model/fonts";
import { cleanText, graphemes, TEXT_LIMITS, textBox, type Measure, type TextKind } from "../model/text";
import type { BeadsItem, LabelItem, TextItem } from "../model/types";
import s from "./panel.module.css";

export type TextLikeItem = TextItem | LabelItem | BeadsItem;
export type TextPatch = Partial<Pick<TextItem, "text" | "font" | "color" | "outline" | "w" | "h">> & Partial<Pick<LabelItem, "fill" | "ink">>;

/** พาเลตสีข้อความ 12 สี (ข้อ 24 Q8) */
export const TEXT_COLORS = ["#FFFFFF", "#2B2326", "#4A2B37", "#FF8FB1", "#FF5C8A", "#FFB38A", "#FFE27A", "#8EDCB2", "#8FD3FF", "#5B9BEA", "#B9A6FF", "#A0674B"];
/** คู่สีป้าย: พื้น / ตัวอักษร */
export const LABEL_PAIRS: [string, string][] = [
  ["#F6B8CC", "#6E2B45"],
  ["#BFE0F7", "#1F4E79"],
  ["#FFE9A8", "#7A5300"],
  ["#CDEFD9", "#1F5E3B"],
  ["#DCD3FF", "#3E2F7A"],
  ["#FFF6E8", "#4A2B37"],
];

const TITLE: Record<TextKind, string> = { text: "แก้ข้อความ", label: "แก้ป้าย", beads: "แก้ลูกปัด" };

let measureCtx: CanvasRenderingContext2D | null = null;
function measurer(fonts: ReturnType<typeof readFonts>, fontId: string | undefined): Measure {
  measureCtx ??= document.createElement("canvas").getContext("2d");
  return (line, px) => {
    if (!measureCtx) return [...line].length * px * 0.6;
    measureCtx.font = fontCss({ fonts }, fontId, px);
    return measureCtx.measureText(line).width;
  };
}

/**
 * แผ่นพิมพ์ข้อความ (PHOTOBOOTH_PLAN.md ข้อ 24): ช่องพิมพ์ + ฟอนต์ + สี · บอร์ดด้านบนคือตัวอย่างสด
 * แก้แล้วกล่องยืดตามข้อความ (วัดหลังฟอนต์โหลด) · ทั้งหมดนับเป็นย้อนกลับครั้งเดียวตอนกด "เสร็จ"
 */
export function TextSheet({
  item,
  fonts,
  onChange,
  onDone,
}: {
  item: TextLikeItem;
  fonts: FontDef[];
  onChange: (p: TextPatch) => void;
  onDone: () => void;
}) {
  const kind = item.kind as TextKind;
  const ref = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLTextAreaElement & HTMLInputElement>(null);
  const font = item.kind === "beads" ? undefined : item.font;
  const size = item.kind === "text" ? item.size : undefined;

  // เปิดแผ่น: เลือกข้อความเดิมทั้งหมดให้พิมพ์ทับได้เลย
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    el.select();
  }, []);

  // กล่องพอดีข้อความ: วัดหลังฟอนต์ที่เลือกโหลดเสร็จ
  const { w, h, text } = item;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let alive = true;
    const f = readFonts(el);
    void loadFontIds(f, font ? [font] : []).then(() => {
      if (!alive) return;
      const box = textBox(kind, text, { h, size }, measurer(f, font));
      if (Math.abs(box.w - w) > 0.5 || Math.abs(box.h - h) > 0.5) onChange({ w: box.w, h: box.h });
    });
    return () => {
      alive = false;
    };
  }, [kind, text, font, size, w, h, onChange]);

  const count = graphemes(item.text).length;
  const setText = (v: string) => onChange({ text: cleanText(kind, v) });

  return (
    <section ref={ref} className={`${s.panel} ${s.textSheet}`} aria-label={TITLE[kind]}>
      <div className={s.head}>
        <span className={s.title}>{TITLE[kind]}</span>
        <span className={s.readoutInline} aria-live="polite">
          {count}/{TEXT_LIMITS[kind]}
        </span>
        <button type="button" className={`${s.chip} ${s.doneChip}`} onClick={onDone}>
          เสร็จ
        </button>
      </div>

      {kind === "text" ? (
        <textarea
          ref={inputRef}
          className={s.textInput}
          value={item.text}
          rows={Math.min(3, item.text.split("\n").length)}
          onChange={(e) => setText(e.target.value)}
          aria-label="ข้อความ (ขึ้นบรรทัดใหม่ได้ 3 บรรทัด)"
        />
      ) : (
        <input
          ref={inputRef}
          className={s.textInput}
          value={item.text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && onDone()}
          enterKeyHint="done"
          aria-label={kind === "beads" ? "ตัวอักษรบนลูกปัด (ตัวอักษร ตัวเลข ♡ ☆ ✿)" : "ข้อความบนป้าย"}
        />
      )}
      {kind === "beads" && <p className={s.sub}>ได้ทั้งตัวอักษร ตัวเลข และ ♡ ☆ ✿</p>}

      {kind !== "beads" && (
        <div className={s.tabs} role="radiogroup" aria-label="ฟอนต์">
          {fonts.map((f) => (
            <button
              key={f.id}
              type="button"
              role="radio"
              aria-checked={(font ?? "") === f.id}
              className={`${s.chip} ${s.fontChip}`}
              style={{ fontFamily: `var(${f.cssVar})`, fontWeight: f.weight }}
              onClick={() => onChange({ font: f.id })}
            >
              กขค Aa
              <span className={s.srOnly}> {f.name}</span>
            </button>
          ))}
        </div>
      )}

      {kind === "text" && item.kind === "text" && (
        <div className={s.swatchRow} role="radiogroup" aria-label="สีตัวอักษร">
          {TEXT_COLORS.map((c) => (
            <button key={c} type="button" role="radio" aria-checked={item.color.toLowerCase() === c.toLowerCase()} className={s.swatch} style={{ background: c }} onClick={() => onChange({ color: c })} aria-label={`สี ${c}`} />
          ))}
          <button type="button" className={s.chip} aria-pressed={item.outline !== false} onClick={() => onChange({ outline: item.outline === false })}>
            ขอบตัวอักษร
          </button>
        </div>
      )}

      {item.kind === "label" && (
        <div className={s.swatchRow} role="radiogroup" aria-label="สีป้าย">
          {LABEL_PAIRS.map(([fill, ink]) => (
            <button
              key={fill}
              type="button"
              role="radio"
              aria-checked={item.fill.toLowerCase() === fill.toLowerCase()}
              className={s.swatch}
              style={{ background: fill, color: ink }}
              onClick={() => onChange({ fill, ink })}
              aria-label={`ป้ายสี ${fill}`}
            >
              ก
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
