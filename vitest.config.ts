import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIR = path.resolve(ROOT_DIR, "frontend");

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(FRONTEND_DIR, "src"),
    },
  },
  test: {
    root: FRONTEND_DIR,
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
    css: true,
  },
});
