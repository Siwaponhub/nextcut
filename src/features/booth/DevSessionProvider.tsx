"use client";

import { useEffect, useMemo, useReducer, useState, type ReactNode } from "react";
import { BoothSessionContext, type BoothSession } from "./session";
import { devSessionReducer, initialDevSession } from "./devSession";
import s from "./booth.module.css";

/**
 * session ปลอมสำหรับ `npm run dev` เท่านั้น (เปิด /booth โดยไม่มี ?s= · ไม่ต่อ Firestore)
 * มีแผงเล็กมุมจอให้จำลองสิ่งที่พนักงานทำในหลังบ้าน: ขอปิด, ปิดทันที, เปิดใหม่, ตั้งเวลา
 */
export default function DevSessionProvider({ children }: { children: ReactNode }) {
  const [model, dispatch] = useReducer(devSessionReducer, undefined, () => initialDevSession());
  const [panelOpen, setPanelOpen] = useState(false);
  // แพ็กจำลอง (ข้อ 29): 3 แบบ ปริ้นรวม 1 แผ่น ปริ้นเพิ่มแผ่นละ 20 บาท
  const [quota, setQuota] = useState<number | null>(3);
  const [designsDone, setDesignsDone] = useState(0);

  // จำลองการหมดเวลา (ของจริงคำนวณจาก claimedAt + durationMin ในส่วน A)
  useEffect(() => {
    if (model.endsAt === null || model.state === "ended") return;
    const left = model.endsAt - Date.now();
    const t = window.setTimeout(() => dispatch({ type: "staffEnd" }), Math.max(0, left));
    return () => window.clearTimeout(t);
  }, [model.endsAt, model.state]);

  const session = useMemo<BoothSession>(
    () => ({
      label: model.label,
      endsAt: model.endsAt,
      state: model.state,
      packId: null,
      storageKey: "dev",
      authorizeExport: async () => model.state !== "ended",
      reportDirty: (dirty) => dispatch({ type: "dirty", dirty }),
      reportSaved: () => dispatch({ type: "saved" }),
      finish: () => dispatch({ type: "finish" }),
      plan: { designQuota: quota, includedPrints: 1, extraPrintPrice: 20 },
      designsDone,
      submitDesign: async (d) => {
        await new Promise((r) => setTimeout(r, 300));
        if (d.isNew) setDesignsDone((n) => n + 1);
        dispatch({ type: "saved" });
      },
      setCopies: async () => undefined,
    }),
    [model.label, model.endsAt, model.state, quota, designsDone],
  );

  return (
    <BoothSessionContext.Provider value={session}>
      {children}
      <div className={s.devPanel} data-open={panelOpen || undefined}>
        <button type="button" className={s.devToggle} onClick={() => setPanelOpen((o) => !o)} aria-expanded={panelOpen}>
          DEV · {model.state}
          {model.dirty ? " · ค้าง" : ""}
        </button>
        {panelOpen && (
          <div className={s.devBody}>
            <span className={s.devNote}>จำลองหลังบ้าน (เห็นเฉพาะตอนพัฒนา) · เซฟแล้ว {model.saves} ครั้ง</span>
            <button type="button" onClick={() => dispatch({ type: "staffClose" })} disabled={model.state !== "active"}>
              พนักงานกดปิด
            </button>
            <button type="button" onClick={() => dispatch({ type: "staffEnd" })} disabled={model.state === "ended"}>
              ปิดทันที
            </button>
            <button type="button" onClick={() => dispatch({ type: "reopen" })}>
              เปิด session ใหม่
            </button>
            <button type="button" onClick={() => dispatch({ type: "setTimer", endsAt: Date.now() + 2 * 60_000 })}>
              ตั้งเวลา 2 นาที
            </button>
            <button type="button" onClick={() => dispatch({ type: "setTimer", endsAt: null })}>
              ไม่มีกำหนดเวลา
            </button>
            <button type="button" onClick={() => setQuota((q) => (q === null ? null : q + 1))}>
              +1 แบบ (ตอนนี้ {designsDone}/{quota ?? "∞"})
            </button>
            <button type="button" onClick={() => setQuota((q) => (q === null ? 3 : null))}>
              {quota === null ? "จำกัด 3 แบบ" : "ไม่จำกัดแบบ"}
            </button>
          </div>
        )}
      </div>
    </BoothSessionContext.Provider>
  );
}
