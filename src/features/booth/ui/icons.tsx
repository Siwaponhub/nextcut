/** ไอคอนเส้น (สีตามตัวอักษร) สำหรับปุ่มที่ใช้สัญลักษณ์แทนคำ · ชื่อปุ่มจริงอยู่ที่ aria-label / title ของปุ่ม */
const PATHS = {
  close: ["M6 6l12 12M18 6 6 18"],
  check: ["M5 12.5l4.5 4.5L19 7"],
  pencil: ["M4 20h4L19 9l-4-4L4 16v4z", "M14 6l4 4"],
  front: ["M4 15l8 4 8-4", "M4 11l8 4 8-4", "M12 9V2", "m9 5 3-3 3 3"],
  back: ["M4 5l8 4 8-4", "M4 9l8 4 8-4", "M12 15v7", "m9 19 3 3 3-3"],
  copy: ["M8 8h11v11H8z", "M5 16V5h11"],
  trash: ["M4 7h16", "M9 7V4h6v3", "M6 7l1 13h10l1-13", "M10 11v6M14 11v6"],
  image: ["M4 5h16v14H4z", "m4 16 5-5 4 4 2-2 5 5", "M15 9h.01"],
  imagePlus: ["M4 6h10", "M4 6v13h16v-7", "m4 16 5-5 4 4 2-2 5 5", "M18 3v6M15 6h6"],
  swap: ["M7 4 3 8l4 4", "M3 8h14", "m17 12 4 4-4 4", "M21 16H7"],
  reset: ["M4 4v5h5", "M5.5 15a7 7 0 1 0 1.6-7.4L4 9"],
  imageOff: ["M4 5h16v14H4z", "m8 9 8 8M16 9l-8 8"],
  clock: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z", "M12 7v5l3 2"],
  layers: ["M12 3 3 8l9 5 9-5-9-5z", "M3 13l9 5 9-5"],
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" style={{ display: "block", flex: "0 0 auto" }}>
      {PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
