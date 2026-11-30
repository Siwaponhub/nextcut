/**
 * ประวัติย้อนกลับ/ทำซ้ำ (เก็บสแนปช็อตทั้งบอร์ด · รูปเก็บเป็น id จึงไม่หนัก)
 * ท่าทางต่อเนื่อง (ลากบนแพด/หมุนล้อเมาส์) นับเป็นหนึ่งครั้ง: begin → replace หลายครั้ง → end
 */
export const HISTORY_LIMIT = 60;

export interface History<T> {
  past: T[];
  present: T;
  future: T[];
  /** ค่าก่อนเริ่มท่าทางที่ยังไม่จบ */
  base: T | null;
}

export function createHistory<T>(present: T): History<T> {
  return { past: [], present, future: [], base: null };
}

/** การแก้ครั้งเดียว (กดปุ่ม ใส่รูป ลบ ฯลฯ) */
export function commit<T>(h: History<T>, next: T): History<T> {
  if (next === h.present) return h;
  const settled = end(h);
  return { past: [...settled.past, settled.present].slice(-HISTORY_LIMIT), present: next, future: [], base: null };
}

/** ระหว่างท่าทาง: เปลี่ยนค่าโดยยังไม่เพิ่มประวัติ (ครั้งแรกจำค่าเริ่มไว้) */
export function replace<T>(h: History<T>, next: T): History<T> {
  if (next === h.present) return h;
  return { ...h, present: next, base: h.base ?? h.present, future: [] };
}

/** จบท่าทาง: ถ้าค่าเปลี่ยนจริง นับเป็นหนึ่งครั้ง */
export function end<T>(h: History<T>): History<T> {
  if (h.base === null) return h;
  if (h.base === h.present) return { ...h, base: null };
  return { past: [...h.past, h.base].slice(-HISTORY_LIMIT), present: h.present, future: h.future, base: null };
}

export function undo<T>(h: History<T>): History<T> {
  const s = end(h);
  if (!s.past.length) return s;
  return { past: s.past.slice(0, -1), present: s.past[s.past.length - 1], future: [s.present, ...s.future], base: null };
}

export function redo<T>(h: History<T>): History<T> {
  const s = end(h);
  if (!s.future.length) return s;
  return { past: [...s.past, s.present], present: s.future[0], future: s.future.slice(1), base: null };
}

export const canUndo = <T,>(h: History<T>) => h.past.length > 0 || (h.base !== null && h.base !== h.present);
export const canRedo = <T,>(h: History<T>) => h.future.length > 0;
