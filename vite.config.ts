import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";

const base = process.env.VITE_BASE_PATH ?? "/";
// Bump this (and ?v= in index.html / public/push-handler.js) whenever app icons change.
const iconVersion = "2";

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      manifest: {
        name: "drink-water 喝水記錄",
        short_name: "drink-water",
        description: "手機優先、保存最近七天紀錄的本機喝水工具。",
        lang: "zh-Hant",
        start_url: base,
        scope: base,
        display: "standalone",
        background_color: "#faf5eb",
        theme_color: "#faf5eb",
        categories: ["health", "lifestyle"],
        icons: [
          {
            src: `${base}icons/pwa-192x192.png?v=${iconVersion}`,
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: `${base}icons/pwa-512x512.png?v=${iconVersion}`,
            sizes: "512x512",
            type: "image/png",
          },
          {
            src: `${base}icons/pwa-maskable-512x512.png?v=${iconVersion}`,
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        clientsClaim: true,
        globPatterns: ["**/*.{html,js,css,svg,png,webp,ico}"],
        ignoreURLParametersMatching: [/^v$/],
        importScripts: ["push-handler.js"],
        navigateFallback: "index.html",
        skipWaiting: true,
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  test: {
    environment: "jsdom",
  },
});
