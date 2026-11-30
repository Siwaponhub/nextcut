import { describe, expect, it } from "vitest";
import { detectBrowser, externalOpenUrl, openSteps } from "./browserHint";

const UA = {
  iosSafari:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  iosLine:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/14.19.0",
  iosWebview: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
  iosInstagram:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0",
  androidChrome: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36",
  androidWebview:
    "Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36",
  androidFb:
    "Mozilla/5.0 (Linux; Android 14; SM-S918B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/480.0.0.0;]",
};

describe("detectBrowser", () => {
  it("แยกเบราว์เซอร์หลักกับแอปอื่นได้", () => {
    expect(detectBrowser(UA.iosSafari)).toEqual({ os: "ios", openedIn: "browser" });
    expect(detectBrowser(UA.iosLine)).toEqual({ os: "ios", openedIn: "line" });
    expect(detectBrowser(UA.iosWebview)).toEqual({ os: "ios", openedIn: "webview" });
    expect(detectBrowser(UA.iosInstagram)).toEqual({ os: "ios", openedIn: "instagram" });
    expect(detectBrowser(UA.androidChrome)).toEqual({ os: "android", openedIn: "browser" });
    expect(detectBrowser(UA.androidWebview)).toEqual({ os: "android", openedIn: "webview" });
    expect(detectBrowser(UA.androidFb)).toEqual({ os: "android", openedIn: "facebook" });
  });
});

describe("externalOpenUrl", () => {
  const href = "https://shop.example/booth?s=ABCDEFGHJKLMNPQRSTUVWXYZ";
  it("LINE ใช้ openExternalBrowser=1", () => {
    expect(externalOpenUrl(detectBrowser(UA.iosLine), href)).toBe(`${href}&openExternalBrowser=1`);
  });
  it("Android ในแอปอื่นใช้ intent ไป Chrome", () => {
    expect(externalOpenUrl(detectBrowser(UA.androidWebview), href)).toBe(
      "intent://shop.example/booth?s=ABCDEFGHJKLMNPQRSTUVWXYZ#Intent;scheme=https;package=com.android.chrome;end",
    );
  });
  it("อยู่ในเบราว์เซอร์แล้ว หรือ iOS แอปที่ไม่รองรับ → ไม่มีลิงก์ (ให้ทำตามขั้นตอนเอง)", () => {
    expect(externalOpenUrl(detectBrowser(UA.iosSafari), href)).toBeNull();
    expect(externalOpenUrl(detectBrowser(UA.iosInstagram), href)).toBeNull();
  });
});

describe("openSteps", () => {
  it("มีขั้นตอนเสมอ และระบุชื่อเบราว์เซอร์ตามเครื่อง", () => {
    expect(openSteps(detectBrowser(UA.iosSafari)).join(" ")).toContain("Safari");
    expect(openSteps(detectBrowser(UA.androidFb)).join(" ")).toContain("Chrome");
  });
});
