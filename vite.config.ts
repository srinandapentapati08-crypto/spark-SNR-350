import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    // MapLibre GL uses a web worker internally. Vite's dep optimizer
    // can't handle the worker bundle — exclude it and let the browser
    // load it directly from node_modules.
    exclude: ["maplibre-gl"],
  },
});
