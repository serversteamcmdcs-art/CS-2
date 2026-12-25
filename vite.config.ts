import { defineConfig } from "vite";
import { resolve } from "node:path";
export default defineConfig({
  root: "apps/client",
  publicDir: resolve("assets"),
  build: {
    outDir: resolve("dist/web"),
    emptyOutDir: true,
    target: "es2020",
    chunkSizeWarningLimit: 850,
  },
});
