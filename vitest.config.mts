import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/** ทดสอบฟังก์ชันคำนวณใน src/lib และ action ของ store (ไม่ต้องใช้เบราว์เซอร์) */
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
