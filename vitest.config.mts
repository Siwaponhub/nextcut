import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/** ทดสอบฟังก์ชันคำนวณใน src/lib, action ของ store และตรรกะของ src/features (ไม่ต้องใช้เบราว์เซอร์) */
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
