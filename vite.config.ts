import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  base: "./",
  plugins: [react()],
  server: { host: "127.0.0.1", port: 5173, strictPort: true },
  build: {
    // Never inline assets as data: URIs: the renderer CSP (default-src 'self') blocks them.
    assetsInlineLimit: 0,
    rollupOptions: { input: { main: "index.html", mini: "mini.html" }, output: { manualChunks: { three: ["three"] } } },
  },
});
