import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";
import { contentSecurityPolicyPlugin } from "./contentSecurityPolicy";

const base = process.env.VITE_BASE_PATH ?? "/";
// Bump this (and ?v= in index.html / public/push-handler.js) whenever app icons change.
const iconVersion = "2";

export default defineConfig({
  base,
  build: {
    // Keep every font a separate file, so font-src does not need "data:".
    assetsInlineLimit: (file) => (file.endsWith(".woff2") ? false : undefined),
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return;
          if (
            id.includes("/node_modules/react/") ||
            id.includes("/node_modules/react-dom/") ||
            id.includes("/node_modules/scheduler/")
          ) {
            return "vendor-react";
          }
          if (id.includes("/node_modules/@supabase/")) {
            return "vendor-supabase";
          }
        },
      },
    },
  },
  plugins: [
    react(),
    contentSecurityPolicyPlugin(),
    VitePWA({
      // A new version waits until the user taps "Update" in UpdateDialog.
      registerType: "prompt",
      manifest: {
        name: "drink-water",
        short_name: "drink-water",
        description: "Mobile-first local water tracker with a 7-day log.",
        lang: "en",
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
        // The fonts are too large to precache (about 5 MB), so keep only the
        // parts a device has used. File names carry a content hash.
        runtimeCaching: [
          {
            urlPattern: ({ request, sameOrigin }) =>
              sameOrigin && request.destination === "font",
            handler: "CacheFirst",
            options: {
              cacheName: "fonts",
              expiration: { maxEntries: 150 },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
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
