"use client";

import { useEffect, useState } from "react";
import { useAsk } from "@/components/ui/useAsk";
import { adminAsk } from "../admin/askTheme";
import type { CostMap, Product } from "./model";
import { describeError, loadCosts, lockOwner, ownerStatus, subscribeProducts, type OwnerStatus } from "./repo";
import { ExpensesTab } from "./ExpensesTab";
import { OwnerGate } from "./OwnerGate";
import { SellTab } from "./SellTab";
import { StockTab } from "./StockTab";
import { SummaryTab } from "./SummaryTab";
import m from "./money.module.css";
import s from "../admin/admin.module.css";

/** ระบบ PIN เจ้าของ: ปิดไว้ตอนเจ้าของใช้คนเดียว (ต้องเปิด isOwnerPin ใน firestore.rules คู่กัน) */
const OWNER_PIN = false;

type Tab = "sell" | "stock" | "expenses" | "summary";

/**
 * การเงินร้าน (ข้อ 38): ขาย + สต็อก ใช้ได้ด้วยรหัสร้าน · ต้นทุน ค่าใช้จ่าย สรุปกำไร ต้องปลดล็อกด้วย PIN เจ้าของ
 */
export function MoneyPage() {
  const [ask, askDialog] = useAsk(adminAsk);
  const [tab, setTab] = useState<Tab>("sell");
  const [products, setProducts] = useState<Product[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [owner, setOwner] = useState<OwnerStatus | null>(null);
  const [ownerRev, setOwnerRev] = useState(0);
  const [costRev, setCostRev] = useState(0);
  const [costs, setCosts] = useState<{ rev: number; map: CostMap } | null>(null);

  useEffect(() => {
    return subscribeProducts(setProducts, setError);
  }, []);

  useEffect(() => {
    if (!OWNER_PIN) return;
    let alive = true;
    ownerStatus().then(
      (st) => alive && setOwner(st),
      (e) => alive && setError(describeError(e)),
    );
    return () => {
      alive = false;
    };
  }, [ownerRev]);

  const isOwner = !OWNER_PIN || owner === "ready";
  const costKey = costRev;
  useEffect(() => {
    if (!isOwner) return;
    let alive = true;
    loadCosts().then(
      (map) => alive && setCosts({ rev: costKey, map }),
      (e) => alive && setError(describeError(e)),
    );
    return () => {
      alive = false;
    };
  }, [isOwner, costKey]);

  const costMap: CostMap = isOwner && costs?.rev === costKey ? costs.map : {};
  const gated = (tab === "expenses" || tab === "summary") && !isOwner;
  const gateStatus = owner !== null && owner !== "ready" ? owner : null;

  const lock = async () => {
    if (!(await ask({ title: "ล็อกการเงินบนเครื่องนี้?", body: "ต้องใส่ PIN เจ้าของอีกครั้งถึงจะเห็นต้นทุนและกำไร", ok: "ล็อก", cancel: "ไม่ล็อก" }))) return;
    try {
      await lockOwner();
      setOwnerRev((r) => r + 1);
      if (tab === "expenses" || tab === "summary") setTab("sell");
    } catch (e) {
      setError(describeError(e));
    }
  };

  return (
    <main className={s.page}>
      <div className={s.rowBetween}>
        <h1 className={s.h1}>การเงินร้าน</h1>
        {!OWNER_PIN ? null : isOwner ? (
          <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => void lock()}>
            🔓 ล็อก
          </button>
        ) : (
          owner && (
            <button type="button" className={`${s.btn} ${s.sm}`} onClick={() => setTab("summary")}>
              🔒 เจ้าของ
            </button>
          )
        )}
      </div>
      <div className={m.tabs} role="group" aria-label="หมวดการเงิน">
        <button type="button" aria-pressed={tab === "sell"} onClick={() => setTab("sell")}>
          ขาย
        </button>
        <button type="button" aria-pressed={tab === "stock"} onClick={() => setTab("stock")}>
          สต็อก
        </button>
        <button type="button" aria-pressed={tab === "expenses"} onClick={() => setTab("expenses")}>
          {!isOwner && "🔒 "}ค่าใช้จ่าย
        </button>
        <button type="button" aria-pressed={tab === "summary"} onClick={() => setTab("summary")}>
          {!isOwner && "🔒 "}สรุปกำไร
        </button>
      </div>
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
      {products === null ? (
        error ? null : <p className={s.muted}>กำลังโหลด…</p>
      ) : gated ? (
        gateStatus === null ? (
          <p className={s.muted}>กำลังตรวจเครื่อง…</p>
        ) : (
          <OwnerGate status={gateStatus} onDone={() => setOwnerRev((r) => r + 1)} />
        )
      ) : tab === "sell" ? (
        <SellTab products={products} />
      ) : tab === "stock" ? (
        <StockTab products={products} owner={isOwner} costs={costMap} onChanged={() => setCostRev((r) => r + 1)} />
      ) : tab === "expenses" ? (
        <ExpensesTab />
      ) : (
        <SummaryTab products={products} />
      )}
      {askDialog}
    </main>
  );
}
