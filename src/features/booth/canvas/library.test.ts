import { describe, expect, it } from "vitest";
import { createBoard } from "../model/board";
import { usesUnloaded } from "./library";

describe("usesUnloaded", () => {
  it("true only when the board references a shop asset that is not loaded", () => {
    const b = createBoard("strips-2x4");
    expect(usesUnloaded(b)).toBe(false);
    expect(usesUnloaded({ ...b, background: "lib:x" })).toBe(true);
    const sticker = { id: "s1", kind: "sticker", assetId: "lib:y", x: 0, y: 0, w: 1, h: 1, rotation: 0 } as unknown as (typeof b.items)[number];
    expect(usesUnloaded({ ...b, items: [sticker] })).toBe(true);
  });
});
