import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  base: "./",
  build: {
    outDir: "dist",
    sourcemap: true,
  },
  server: {
    fs: {
      allow: ["../.."],
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    alias: {
      "@graveyard-drill/engine": path.resolve(
        __dirname,
        "../../packages/engine/src/index.ts"
      ),
    },
  },
});
