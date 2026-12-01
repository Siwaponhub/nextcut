import { describe, expect, it } from "vitest";
import { createBoard, createScrapbook, isFrame } from "./board";
import { spotAt, spotPhoto, swapSpots } from "./photoSpots";
import type { FrameItem } from "./types";

describe("สลับรูประหว่างช่อง", () => {
  it("ช่องของแบบ: สลับรูป และรีเซ็ตตำแหน่งในช่อง", () => {
    const b0 = createBoard("strips-2x4");
    const [a, c] = b0.slots;
    const b1 = { ...b0, slots: b0.slots.map((s) => (s.id === a.id ? { ...s, photoId: "p1", fit: { panX: 5, panY: 0, zoom: 2 } } : s.id === c.id ? { ...s, photoId: "p2" } : s)) };
    const b2 = swapSpots(b1, { slotId: a.id }, { slotId: c.id });
    expect(spotPhoto(b2, { slotId: a.id })).toBe("p2");
    expect(spotPhoto(b2, { slotId: c.id })).toBe("p1");
    expect(b2.slots.find((s) => s.id === a.id)!.fit.zoom).toBe(1);
  });
  it("สลับกับช่องว่างได้ (= ย้ายรูป)", () => {
    const b0 = createBoard("strips-2x4");
    const [a, c] = b0.slots;
    const b1 = { ...b0, slots: b0.slots.map((s) => (s.id === a.id ? { ...s, photoId: "p1" } : s)) };
    const b2 = swapSpots(b1, { slotId: a.id }, { slotId: c.id });
    expect(spotPhoto(b2, { slotId: a.id })).toBeNull();
    expect(spotPhoto(b2, { slotId: c.id })).toBe("p1");
  });
  it("กรอบรูป Scrapbook: หาช่องจากจุดแตะ และสลับข้ามกรอบได้", () => {
    const b0 = createScrapbook("portrait", "instax3");
    const frames = b0.items.filter(isFrame) as FrameItem[];
    expect(frames.length).toBeGreaterThan(1);
    const [f1, f2] = frames;
    const hit = spotAt(b0, { x: f1.x, y: f1.y - 5 }, f1);
    expect(hit).not.toBeNull();
    const b1 = { ...b0, items: b0.items.map((it) => (it.id === f1.id ? { ...f1, photos: f1.photos.map(() => "p1") } : it)) };
    const b2 = swapSpots(b1, { frameId: f1.id, cell: 0 }, { frameId: f2.id, cell: 0 });
    expect(spotPhoto(b2, { frameId: f2.id, cell: 0 })).toBe("p1");
    expect(spotPhoto(b2, { frameId: f1.id, cell: 0 })).toBeNull();
  });
});
