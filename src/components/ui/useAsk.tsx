"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

/**
 * หน้าต่างถาม/แจ้งในแอป (แทน window.alert / confirm / prompt ของเบราว์เซอร์) ให้หน้าตาเข้ากับธีม
 * ใช้: const [ask, dialog] = useAsk(theme) · วาง {dialog} ในหน้า · `if (await ask({...}))`
 * ok → true (หรือข้อความที่พิมพ์ถ้ามีช่องกรอก) · ยกเลิก/แตะนอกกล่อง → false (หรือ null)
 */
export interface AskOptions {
  title: string;
  body?: ReactNode;
  /** ข้อความปุ่มยืนยัน (ค่าเริ่มต้น "ตกลง") */
  ok?: string;
  /** ข้อความปุ่มยกเลิก · null = ไม่มีปุ่มยกเลิก (แจ้งเฉย ๆ) */
  cancel?: string | null;
  /** ปุ่มยืนยันเป็นสีอันตราย (ลบ/ทำแล้วย้อนไม่ได้) */
  danger?: boolean;
  /** ช่องกรอก (แทน prompt) · readOnly = ให้คัดลอก */
  input?: { value: string; label: string; maxLength?: number; readOnly?: boolean; placeholder?: string };
  /** ภาพ/มาสคอตบนหัวกล่อง */
  icon?: ReactNode;
}

/** คลาสของแต่ละธีม (หลังร้าน / แอปลูกค้า) */
export interface AskTheme {
  scrim: string;
  dialog: string;
  title: string;
  body: string;
  btn: string;
  primary: string;
  danger?: string;
  input: string;
  actions?: string;
}

type Pending = AskOptions & { resolve: (v: string | boolean | null) => void };

export function useAsk(theme: AskTheme): [<T extends AskOptions>(o: T) => Promise<T["input"] extends object ? string | null : boolean>, ReactNode] {
  const [cur, setCur] = useState<Pending | null>(null);
  const [text, setText] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const okRef = useRef<HTMLButtonElement>(null);

  const ask = useCallback(
    (o: AskOptions) =>
      new Promise<string | boolean | null>((resolve) => {
        setText(o.input?.value ?? "");
        setCur({ ...o, resolve });
      }),
    [],
  ) as <T extends AskOptions>(o: T) => Promise<T["input"] extends object ? string | null : boolean>;

  const close = useCallback(
    (ok: boolean) => {
      if (!cur) return;
      cur.resolve(ok ? (cur.input && !cur.input.readOnly ? text : true) : cur.input && !cur.input.readOnly ? null : false);
      setCur(null);
    },
    [cur, text],
  );

  // เปิดกล่อง: โฟกัสช่องกรอก (เลือกข้อความทั้งหมด) หรือปุ่มยืนยัน · Esc = ยกเลิก
  useEffect(() => {
    if (!cur) return;
    const t = window.setTimeout(() => {
      if (inputRef.current) {
        inputRef.current.focus();
        inputRef.current.select();
      } else okRef.current?.focus();
    }, 30);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close(false);
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [cur, close]);

  const dialog = cur ? (
    <div className={theme.scrim} style={{ zIndex: 80 }} role="alertdialog" aria-modal="true" aria-labelledby="ask-title" onClick={() => close(false)}>
      <form
        className={theme.dialog}
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          close(true);
        }}
      >
        {cur.icon && <div style={{ alignSelf: "center" }}>{cur.icon}</div>}
        <h2 id="ask-title" className={theme.title}>
          {cur.title}
        </h2>
        {cur.body && <div className={theme.body}>{cur.body}</div>}
        {cur.input && (
          <input
            ref={inputRef}
            className={theme.input}
            value={text}
            readOnly={cur.input.readOnly}
            maxLength={cur.input.maxLength}
            placeholder={cur.input.placeholder}
            aria-label={cur.input.label}
            onChange={(e) => setText(e.target.value)}
            onFocus={(e) => cur.input?.readOnly && e.currentTarget.select()}
          />
        )}
        <div className={theme.actions} style={theme.actions ? undefined : { display: "flex", flexDirection: "column", gap: 10 }}>
          <button ref={okRef} type="submit" className={`${theme.btn} ${cur.danger && theme.danger ? theme.danger : theme.primary}`}>
            {cur.ok ?? "ตกลง"}
          </button>
          {cur.cancel !== null && (
            <button type="button" className={theme.btn} onClick={() => close(false)}>
              {cur.cancel ?? "ยกเลิก"}
            </button>
          )}
        </div>
      </form>
    </div>
  ) : null;

  return [ask, dialog];
}
