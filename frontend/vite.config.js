import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

// base "./" keeps every link relative, so the app works under any gateway prefix (/dioptra/).
export default defineConfig({
  base: "./",
  plugins: [vue()],
  server: {
    host: "127.0.0.1",
    port: Number(process.env.DIOPTRA_UI_PORT || 5278),
    strictPort: true,
    proxy: {
      "/api": `http://127.0.0.1:${process.env.DIOPTRA_PORT || 8006}`,
    },
  },
});
