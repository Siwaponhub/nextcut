import { describe, expect, it } from "vitest";
import { buildTrayTabs } from "@/features/booth/ui/trayCatalog";
import { sortCategories, type LibraryAsset } from "./types";

const asset = (id: string, category: string): LibraryAsset => ({
  id, type: "sticker", name: id, category, src: "data:image/png;base64,", w: 10, h: 10,
  recommended: false, active: true, order: 0, createdAt: 0,
});

describe("sortCategories", () => {
  it("เรียงตามที่ตั้ง หมวดที่ยังไม่เรียงต่อท้าย หมวดที่ไม่มีของแล้วตัดทิ้ง", () => {
    expect(sortCategories(["ดอกไม้", "แมว", "ดาว"], ["ดาว", "หาย", "ดอกไม้"])).toEqual(["ดาว", "ดอกไม้", "แมว"]);
  });
  it("ไม่ตั้งลำดับ = ตามลำดับเดิม · ชื่อซ้ำในลำดับไม่ทำให้ซ้ำ", () => {
    expect(sortCategories(["ก", "ข"], [])).toEqual(["ก", "ข"]);
    expect(sortCategories(["ก", "ข"], ["ข", "ข"])).toEqual(["ข", "ก"]);
  });
});

describe("buildTrayTabs", () => {
  it("แนะนำ · กรอบรูป · ข้อความ · หมวดของร้านตามลำดับ · พื้นฐาน · กระดาษลาย", () => {
    const tabs = buildTrayTabs([asset("a", "แมว"), asset("b", "ดาว")], ["ดาว"]);
    expect(tabs.map((t) => t.name)).toEqual(["แนะนำ", "กรอบรูป", "ข้อความ", "ดาว", "แมว", "ชุดแมว", "พื้นฐาน", "กระดาษลาย"]);
  });
  it("ร้านยังไม่มีสติ๊กเกอร์ แท็บสติ๊กเกอร์ในแอปใช้ชื่อเดิม", () => {
    expect(buildTrayTabs([]).map((t) => t.name)).toEqual(["แนะนำ", "กรอบรูป", "ข้อความ", "ชุดแมว", "สติ๊กเกอร์", "กระดาษลาย"]);
  });
});
