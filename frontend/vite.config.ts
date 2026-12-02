import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The build lands next to the API so FastAPI can serve it; `npm run dev` proxies API calls to it.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  build: { outDir: "../backend/app/ui/dist", emptyOutDir: true },
  server: { port: 5173, proxy: { "/api": "http://localhost:8077" } },
});
