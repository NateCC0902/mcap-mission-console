/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Decompression: this bag is zstd (3016/3017 chunks), so a zstd handler is
// REQUIRED at runtime. We use `fzstd` (pure JS, browser+Node) instead of
// @mcap/support's wasm handlers — the @foxglove/wasm-* emscripten modules don't
// bundle cleanly in a Vite worker (unresolvable wasm `env` imports) and return
// Node Buffers. fzstd needs no wasm, so no extra plugins are required.
export default defineConfig({
  plugins: [react()],
  worker: { format: "es" }, // workers are ES modules
  build: { target: "esnext" }, // allow top-level await (wasm loaders use it)
  optimizeDeps: { esbuildOptions: { target: "esnext" } },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./test/setup.ts"],
    // The decoder/reader tests read the 76 MB fixture and decompress zstd chunks.
    testTimeout: 20000,
  },
});
