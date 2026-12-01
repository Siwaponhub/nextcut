import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, signInAnonymously, type Auth, type User } from "firebase/auth";
import { initializeFirestore, memoryLocalCache, persistentLocalCache, persistentMultipleTabManager, type Firestore } from "firebase/firestore";
import { firebaseConfig } from "./config";

let app: FirebaseApp | null = null;
let db: Firestore | null = null;

/** ใช้ Firebase app ตัวเดียวทั้งแอป */
export function firebaseApp(): FirebaseApp {
  app ??= getApps().length ? getApp() : initializeApp(firebaseConfig);
  return app;
}

/**
 * ต่อ Firestore แบบเก็บ cache ในเครื่อง (persistentLocalCache) สำหรับ NextCut/หลังร้าน
 * เน็ตหลุดก็ยังอ่านรายการล่าสุดได้ และแก้ตอนออฟไลน์ได้ ระบบซิงก์ให้เมื่อกลับมาออนไลน์
 *
 * แอปลูกค้า (/booth) ใช้ cache ในหน่วยความจำ: แบบหลายแท็บจะให้แท็บ "หลัก" แท็บเดียวรับข้อมูล realtime
 * แล้วส่งต่อให้แท็บอื่น บนมือถือแท็บหลักที่ค้างอยู่เบื้องหลัง (เช่นเปิด QR สองครั้ง) ถูกพักไว้
 * แท็บที่ใช้อยู่จึงไม่ได้รับการเปลี่ยนแปลง (กดเริ่มแล้วค้างจนต้องรีโหลด) · งานแต่งเก็บใน IndexedDB ของเราเองอยู่แล้ว
 */
export function firestore(): Firestore {
  const booth = typeof window !== "undefined" && window.location.pathname.startsWith("/booth");
  db ??= initializeFirestore(firebaseApp(), {
    localCache: booth ? memoryLocalCache() : persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });
  return db;
}

export function auth(): Auth {
  return getAuth(firebaseApp());
}

/**
 * ระบุตัวเครื่องด้วย Firebase Anonymous Auth (ไม่มีหน้าล็อกอิน)
 * uid อยู่ในเบราว์เซอร์จนกว่าจะล้างข้อมูลเว็บ ใช้ผูกมือถือลูกค้ากับ session และจำเครื่องของร้าน
 */
export async function ensureDeviceUser(): Promise<User> {
  const a = auth();
  await a.authStateReady();
  if (a.currentUser) return a.currentUser;
  const cred = await signInAnonymously(a);
  return cred.user;
}

/** แปลง error ของ Firebase เป็นข้อความที่ผู้ใช้อ่านเข้าใจ */
export function describeError(e: unknown): string {
  const code = (e as { code?: string })?.code ?? "";
  if (code === "permission-denied") return "Firestore ไม่อนุญาต ตรวจว่าวางกฎจาก firestore.rules แล้วกด Publish";
  if (code === "unavailable") return "ติดต่อ Firestore ไม่ได้ ตรวจอินเทอร์เน็ต";
  if (code === "failed-precondition") return "ยังไม่ได้สร้างฐานข้อมูล Firestore ในโปรเจกต์";
  if (code === "auth/operation-not-allowed" || code === "auth/admin-restricted-operation" || code === "auth/configuration-not-found")
    return "ยังไม่ได้เปิด Anonymous Auth ใน Firebase Console (Authentication → Sign-in method)";
  if (code === "auth/network-request-failed") return "ติดต่อ Firebase ไม่ได้ ตรวจอินเทอร์เน็ต";
  return `เชื่อม Firebase ไม่สำเร็จ (${code || "unknown"})`;
}
