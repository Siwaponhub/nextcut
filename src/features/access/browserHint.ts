/**
 * เดาว่าลูกค้าเปิดลิงก์จากที่ไหน เพื่อแนะนำให้ออกไปเปิดในเบราว์เซอร์หลักของเครื่อง
 * (แอปอื่นและหน้าต่างพรีวิวเก็บข้อมูลแยกจากเบราว์เซอร์ จึงนับเป็นคนละเครื่อง และงานอาจหายเมื่อปิดแอป)
 */
export type DeviceOs = "ios" | "android" | "other";
export type OpenedIn = "line" | "facebook" | "instagram" | "tiktok" | "webview" | "browser";

export interface BrowserContext {
  os: DeviceOs;
  openedIn: OpenedIn;
}

export function detectBrowser(ua: string): BrowserContext {
  const os: DeviceOs = /iPhone|iPad|iPod/i.test(ua) ? "ios" : /Android/i.test(ua) ? "android" : "other";
  let openedIn: OpenedIn = "browser";
  if (/\bLine\//i.test(ua)) openedIn = "line";
  else if (/FBAN|FBAV|FB_IAB|Messenger/i.test(ua)) openedIn = "facebook";
  else if (/Instagram/i.test(ua)) openedIn = "instagram";
  else if (/musical_ly|BytedanceWebview|TikTok/i.test(ua)) openedIn = "tiktok";
  // Android WebView ใส่ "; wv)" · iOS WKWebView ไม่มีคำว่า Safari (Safari และ Chrome/Firefox บน iOS มี)
  else if (os === "android" && /;\s?wv\)/.test(ua)) openedIn = "webview";
  else if (os === "ios" && !/Safari\//.test(ua)) openedIn = "webview";
  return { os, openedIn };
}

/** ชื่อเบราว์เซอร์หลักที่แนะนำ */
export function browserName(os: DeviceOs): string {
  return os === "ios" ? "Safari" : os === "android" ? "Chrome" : "เบราว์เซอร์";
}

/**
 * ลิงก์ที่เปิดเบราว์เซอร์หลักได้ในแตะเดียว (ถ้าแอปนั้นรองรับ) · null = ต้องให้ลูกค้ากดเมนูของแอปเอง
 * - LINE: พารามิเตอร์ openExternalBrowser=1
 * - Android ในแอปอื่น: intent URL ไป Chrome
 */
export function externalOpenUrl(ctx: BrowserContext, href: string): string | null {
  if (ctx.openedIn === "browser") return null;
  if (ctx.openedIn === "line") {
    const u = new URL(href);
    u.searchParams.set("openExternalBrowser", "1");
    return u.toString();
  }
  if (ctx.os === "android") {
    const u = new URL(href);
    return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=${u.protocol.replace(":", "")};package=com.android.chrome;end`;
  }
  return null;
}

/** ขั้นตอนที่ให้ลูกค้าทำเองตามแอปที่เปิดอยู่ */
export function openSteps(ctx: BrowserContext): string[] {
  const b = browserName(ctx.os);
  switch (ctx.openedIn) {
    case "line":
      return [`แตะปุ่ม "เปิดใน ${b}" ด้านล่าง`, `หรือแตะ ⋮ มุมขวาบน แล้วเลือก "เปิดในเบราว์เซอร์อื่น"`];
    case "facebook":
    case "instagram":
    case "tiktok":
      return [`แตะ ⋯ มุมขวาบน`, `เลือก "เปิดใน ${b}" หรือ "เปิดในเบราว์เซอร์"`];
    case "webview":
      return ctx.os === "android"
        ? [`แตะปุ่ม "เปิดใน Chrome" ด้านล่าง`, "หรือคัดลอกลิงก์ไปวางใน Chrome"]
        : [`แตะเมนูของแอป แล้วเลือก "เปิดใน Safari"`, "หรือคัดลอกลิงก์ไปวางใน Safari"];
    case "browser":
      return ctx.os === "ios"
        ? [`ถ้าเปิดจากกล้องแล้วขึ้นเป็นหน้าต่างเล็ก ให้แตะ "เปิดใน Safari" (ไอคอนเข็มทิศ) ก่อน`, `ถ้าอยู่ใน Safari แล้ว กด "เริ่มแต่งรูป" ได้เลย`]
        : [`ถ้าไม่ได้อยู่ใน ${b} ให้แตะ ⋮ แล้วเลือก "เปิดใน ${b}"`, `ถ้าอยู่ใน ${b} แล้ว กด "เริ่มแต่งรูป" ได้เลย`];
  }
}
