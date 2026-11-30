import { beforeEach, describe, expect, it } from "vitest";
import type { Page } from "@/types";
import { clonePage, createFrame, createPage } from "@/lib/layout";
import { isFrameInvalid } from "@/lib/geometry";
import { selectCurrentPage, useEditor } from "./editorStore";

const a6 = { wMm: 105, hMm: 148 };

/** แผ่นที่มีกรอบ 2 กรอบ (มีรูป 1 กรอบ) บนกระดาษ A6 แนวนอน พื้นชมพู */
function samplePage(): Page {
  const withPhoto = { ...createFrame({ shape: "rect", wMm: 25, hMm: 30 }, 3, 3), imageId: "img_1", zoom: 2, panX: 20 };
  const empty = createFrame({ shape: "heart", wMm: 30, hMm: 30, heart: { notchDepth: 0.2, tipSharpness: 0.5 } }, 40, 3);
  return { ...createPage("landscape", "#FFEFF2", a6), frames: [withPhoto, empty] };
}

describe("clonePage", () => {
  it("ได้ id ใหม่ทั้งแผ่นและทุกกรอบ แต่ข้อมูลอื่นเหมือนเดิมทุกอย่าง", () => {
    const src = samplePage();
    const copy = clonePage(src);
    expect(copy.id).not.toBe(src.id);
    expect(new Set([...src.frames, ...copy.frames].map((f) => f.id)).size).toBe(4);
    const withoutId = (p: Page) => p.frames.map((f) => ({ ...f, id: "" }));
    expect(withoutId(copy)).toEqual(withoutId(src));
    expect(copy.paper).toEqual(a6);
    expect(copy.orientation).toBe("landscape");
    expect(copy.background).toBe("#FFEFF2");
  });
});

describe("editorStore: ทำซ้ำ / ล้าง / เริ่มใหม่", () => {
  beforeEach(() => {
    useEditor.setState({ pages: [samplePage(), createPage()], pageIndex: 0, history: [], step: "photo", selectedId: null });
  });

  it("ทำซ้ำแผ่นไปต่อท้ายแผ่นปัจจุบัน แล้วไปที่แผ่นใหม่ รูปยังชี้ไฟล์เดิม", () => {
    useEditor.getState().duplicatePage();
    const s = useEditor.getState();
    expect(s.pages).toHaveLength(3);
    expect(s.pageIndex).toBe(1);
    expect(selectCurrentPage(s).frames[0].imageId).toBe("img_1");
    expect(selectCurrentPage(s).paper).toEqual(a6);
    expect(s.pages[2].frames).toHaveLength(0); // แผ่นเดิมที่อยู่ถัดไปถูกดันไปท้าย
  });

  it("ล้างทั้งแผ่น: กรอบและรูปหาย แต่ขนาดกระดาษ แนว และพื้นหลังอยู่ครบ แล้วกดย้อนกลับได้", () => {
    const before = useEditor.getState().pages[0];
    useEditor.getState().clearPage();
    const cleared = selectCurrentPage(useEditor.getState());
    expect(cleared.frames).toHaveLength(0);
    expect(cleared.paper).toEqual(a6);
    expect(cleared.orientation).toBe("landscape");
    expect(cleared.background).toBe("#FFEFF2");

    expect(useEditor.getState().undo()).toBe(true);
    expect(useEditor.getState().pages[0]).toEqual(before);
  });

  it("ล้างแผ่นที่ว่างอยู่แล้วไม่สร้างจุดย้อนกลับ", () => {
    useEditor.setState({ pageIndex: 1 });
    useEditor.getState().clearPage();
    expect(useEditor.getState().history).toHaveLength(0);
  });

  it("รูปเต็มแผ่น: เหลือกรอบเดียวขนาดเท่ากระดาษ ไม่ล้นขอบ เก็บรูปเดิมไว้ และย้อนกลับได้", () => {
    const before = useEditor.getState().pages[0];
    useEditor.getState().fullSheetFrame();
    const page = selectCurrentPage(useEditor.getState());
    expect(page.frames).toHaveLength(1);
    // A6 แนวนอน = 148×105
    expect(page.frames[0]).toMatchObject({ xMm: 0, yMm: 0, wMm: 148, hMm: 105, imageId: "img_1", shape: "rect", zoom: 1 });
    expect(isFrameInvalid(page.frames[0], page)).toBe(false);
    useEditor.getState().undo();
    expect(useEditor.getState().pages[0]).toEqual(before);
  });

  it("เริ่มงานใหม่: เหลือแผ่นว่างแผ่นเดียวแบบเดียวกับแผ่นที่เปิดอยู่ กลับขั้นเลือกแบบ และย้อนกลับได้", () => {
    const before = useEditor.getState().pages;
    useEditor.getState().startOver();
    const s = useEditor.getState();
    expect(s.pages).toHaveLength(1);
    expect(s.pages[0].frames).toHaveLength(0);
    expect(s.pages[0].paper).toEqual(a6);
    expect(s.pages[0].orientation).toBe("landscape");
    expect(s.pages[0].background).toBe("#FFEFF2");
    expect(s.step).toBe("layout");

    useEditor.getState().undo();
    expect(useEditor.getState().pages).toBe(before);
  });
});
