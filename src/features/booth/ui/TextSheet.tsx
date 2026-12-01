"use client";

import { useEffect, useRef } from "react";
import { loadFontIds, readFonts } from "../canvas/BoardCanvas";
import { fontCss } from "../canvas/draw";
import type { FontDef } from "../model/fonts";
import { cleanText, graphemes, TEXT_LIMITS, textBox, type Measure } from "../model/text";
import { autoFx, canCurve, fxColor, TEXT_STYLES, textStyle, type TextStyle } from "../model/textStyle";
import type { TextItem } from "../model/types";
import s from "./panel.module.css";

export type TextLikeItem = TextItem;
export type TextPatch = Partial<Pick<TextItem, "text" | "font" | "color" | "style" | "fx" | "curve" | "w" | "h">>;

/** พาเลตสีข้อความ 12 สี (ข้อ 24 Q8) */
export const TEXT_COLORS = ["#FFFFFF", "#2B2326", "#4A2B37", "#FF8FB1", "#FF5C8A", "#FFB38A", "#FFE27A", "#8EDCB2", "#8FD3FF", "#5B9BEA", "#B9A6FF", "#A0674B"];

let measureCtx: CanvasRenderingContext2D | null = null;
function measurer(fonts: ReturnType<typeof readFonts>, fontId: string | undefined): Measure {
  measureCtx ??= document.createElement("canvas").getContext("2d");
  return (line, px) => {
    if (!measureCtx) return [...line].length * px * 0.6;
    measureCtx.font = fontCss({ fonts }, fontId, px);
    return measureCtx.measureText(line).width;
  };
}

/** ตัวอย่างสไตล์บนปุ่ม (CSS ใกล้เคียงกับที่วาดบนบอร์ด) */
function stylePreview(style: TextStyle, color: string, fx: string): React.CSSProperties {
  const base: React.CSSProperties = { color };
  switch (style) {
    case "outline":
      return { ...base, WebkitTextStroke: `3px ${fx}`, paintOrder: "stroke fill" };
    case "sticker":
      return { ...base, WebkitTextStroke: `6px ${fx}`, paintOrder: "stroke fill", filter: "drop-shadow(0 1px 1.5px rgba(0,0,0,.3))" };
    case "pop":
      return { ...base, textShadow: `1px 1px 0 ${fx}, 2px 2px 0 ${fx}, 3px 3px 0 ${fx}` };
    case "marker":
      return { ...base, background: `linear-gradient(transparent 52%, ${fx} 52%, ${fx} 92%, transparent 92%)`, padding: "0 3px" };
    case "glow":
      return { ...base, textShadow: `0 0 6px ${fx}, 0 0 10px ${fx}` };
    default:
      return base;
  }
}

/**
 * แผ่นพิมพ์ข้อความ (PHOTOBOOTH_PLAN.md ข้อ 24, 31): พิมพ์ก่อน → ฟอนต์ (ปุ่มแสดงข้อความของลูกค้าเอง) → สไตล์ลูกเล่น 6 แบบ
 * → สีตัวอักษร / สีลูกเล่น → โค้ง · บอร์ดด้านบนคือตัวอย่างสด · ทั้งหมดนับเป็นย้อนกลับครั้งเดียวตอนกด "เสร็จ"
 */
export function TextSheet({
  item,
  fonts,
  onChange,
  onDone,
}: {
  item: TextItem;
  fonts: FontDef[];
  onChange: (p: TextPatch) => void;
  onDone: () => void;
}) {
  const ref = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const style = textStyle(item);
  const fx = fxColor(item);

  // เปิดแผ่น: เลือกข้อความเดิมทั้งหมดให้พิมพ์ทับได้เลย
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    el.select();
  }, []);

  // กล่องพอดีข้อความ: วัดหลังฟอนต์ที่เลือกโหลดเสร็จ
  const { w, h, text, font, size, curve } = item;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let alive = true;
    const f = readFonts(el);
    // วัดแม้โหลดฟอนต์ไม่สำเร็จ (กล่องไม่ค้างขนาดเดิม)
    void loadFontIds(f, font ? [font] : [])
      .catch(() => undefined)
      .then(() => {
      if (!alive) return;
      const box = textBox("text", text, { h, size, style, curve }, measurer(f, font));
      if (Math.abs(box.w - w) > 0.5 || Math.abs(box.h - h) > 0.5) onChange({ w: box.w, h: box.h });
    });
    return () => {
      alive = false;
    };
  }, [text, font, size, style, curve, w, h, onChange]);

  const count = graphemes(item.text).length;
  const setText = (v: string) => onChange({ text: cleanText("text", v) });
  // ปุ่มฟอนต์: ข้อความของลูกค้าเอง (ตัด 6 ตัว) ในฟอนต์นั้น
  const sample = graphemes(item.text.replace(/\n/g, " ").trim()).slice(0, 6).join("") || "Aa";
  const curvable = canCurve(item.text);

  return (
    <section ref={ref} className={`${s.panel} ${s.textSheet}`} aria-label="แก้ข้อความ">
      <div className={s.head}>
        <span className={s.title}>ข้อความ</span>
        <span className={s.readoutInline} aria-live="polite">
          {count}/{TEXT_LIMITS.text}
        </span>
        <button type="button" className={`${s.chip} ${s.doneChip}`} onClick={onDone}>
          เสร็จ
        </button>
      </div>

      <textarea
        ref={inputRef}
        className={s.textInput}
        value={item.text}
        rows={Math.min(3, item.text.split("\n").length)}
        onChange={(e) => setText(e.target.value)}
        aria-label="ข้อความ (ขึ้นบรรทัดใหม่ได้ 3 บรรทัด)"
      />

      <div className={s.tabs} role="radiogroup" aria-label="ฟอนต์">
        {fonts.map((f) => (
          <button
            key={f.id}
            type="button"
            role="radio"
            aria-checked={item.font === f.id}
            className={`${s.chip} ${s.fontChip}`}
            style={{ fontFamily: `var(${f.cssVar})`, fontWeight: f.weight }}
            onClick={() => onChange({ font: f.id })}
          >
            {sample}
            <span className={s.srOnly}> {f.name}</span>
          </button>
        ))}
      </div>

      <div className={s.tabs} role="radiogroup" aria-label="สไตล์">
        {TEXT_STYLES.map((st) => (
          <button key={st.id} type="button" role="radio" aria-checked={style === st.id} className={`${s.chip} ${s.styleChip}`} onClick={() => onChange({ style: st.id })}>
            <span className={s.stylePreview} style={stylePreview(st.id, item.color, item.fx ?? autoFx(st.id, item.color))}>
              Aa
            </span>
            <span className={s.styleName}>{st.name}</span>
          </button>
        ))}
      </div>

      <div className={s.swatchRow} role="radiogroup" aria-label="สีตัวอักษร">
        <span className={s.rowLabel}>สี</span>
        {TEXT_COLORS.map((c) => (
          <button key={c} type="button" role="radio" aria-checked={item.color.toLowerCase() === c.toLowerCase()} className={s.swatch} style={{ background: c }} onClick={() => onChange({ color: c })} aria-label={`สี ${c}`} />
        ))}
      </div>

      {style !== "plain" && (
        <div className={s.swatchRow} role="radiogroup" aria-label="สีลูกเล่น">
          <span className={s.rowLabel}>สีลูกเล่น</span>
          <button type="button" role="radio" aria-checked={item.fx === undefined} className={s.chip} onClick={() => onChange({ fx: undefined })}>
            อัตโนมัติ
          </button>
          {TEXT_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={item.fx !== undefined && fx.toLowerCase() === c.toLowerCase()}
              className={s.swatch}
              style={{ background: c }}
              onClick={() => onChange({ fx: c })}
              aria-label={`สีลูกเล่น ${c}`}
            />
          ))}
        </div>
      )}

      <label className={s.curveRow}>
        <span className={s.rowLabel}>โค้ง</span>
        <input
          type="range"
          min={-100}
          max={100}
          step={5}
          value={Math.round((curvable ? (item.curve ?? 0) : 0) * 100)}
          disabled={!curvable}
          onChange={(e) => onChange({ curve: Number(e.target.value) / 100 || undefined })}
          aria-label="ความโค้งของข้อความ"
        />
        {!curvable && <span className={s.sub}>โค้งได้เฉพาะบรรทัดเดียว</span>}
      </label>
    </section>
  );
}
