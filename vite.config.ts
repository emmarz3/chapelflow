import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    define: {
      "import.meta.env.VITE_BACKEND": JSON.stringify("django"),
    },
    server: {
      port: 3000,
      strictPort: true,
      proxy: {
        "/api": env.API_PROXY_TARGET || "http://127.0.0.1:8000",
        "/media": env.API_PROXY_TARGET || "http://127.0.0.1:8000",
      },
    },
    preview: {
      port: 3000,
      strictPort: true,
      proxy: {
        "/api": env.API_PROXY_TARGET || "http://127.0.0.1:8000",
        "/media": env.API_PROXY_TARGET || "http://127.0.0.1:8000",
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            "vendor-react": ["react", "react-dom", "react-router-dom"],
            "vendor-motion": ["framer-motion"],
            "vendor-motion-react": ["motion"],
            "vendor-icons": ["lucide-react"],
            "vendor-data": [
              "@tanstack/react-query",
              "date-fns",
              "react-hook-form",
              "zod",
            ],
            "vendor-charts": ["recharts"],
          },
        },
      },
    },
    plugins: [
      react(),
      VitePWA({
        registerType: "autoUpdate",
        includeAssets: [
          "chapelflow-mark.svg",
          "chapelflow-brand.jpg",
          "chrisland-university-chapel.png",
        ],
        manifest: {
          name: "ChapelFlow",
          short_name: "ChapelFlow",
          description:
            "Digital chapel management for Chrisland University Chapel",
          theme_color: "#4d277b",
          background_color: "#f8f6f2",
          display: "standalone",
          start_url: "/app",
          icons: [
            {
              src: "/chapelflow-mark.svg",
              sizes: "any",
              type: "image/svg+xml",
              purpose: "any maskable",
            },
          ],
        },
        workbox: {
          importScripts: ["/chapelflow-push.js"],
          clientsClaim: true,
          skipWaiting: true,
          navigateFallback: "/index.html",
          navigateFallbackDenylist: [/^\/api\//],
          globPatterns: ["**/*.{js,css,html,ico,svg,woff2}"],
          // Keep the app shell precached, but defer large feature-only chunks
          // until the corresponding feature is first used.
          globIgnores: [
            "**/fontkit.*.js",
            "**/use-qr-scanner-*.js",
            "**/vendor-charts-*.js",
          ],
          runtimeCaching: [
            {
              urlPattern: ({ request, url }) =>
                (request.destination === "script" || request.destination === "style") &&
                url.origin === (globalThis as unknown as { location: { origin: string } }).location.origin &&
                /^\/assets\/.+\.(?:js|css)$/.test(url.pathname),
              handler: "CacheFirst",
              options: {
                cacheName: "chapelflow-feature-assets-v1",
                expiration: {
                  maxEntries: 100,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
              },
            },
            {
              urlPattern: ({ request, url }) =>
                request.destination === "image" &&
                url.origin === (globalThis as unknown as { location: { origin: string } }).location.origin &&
                /^\/(?:chapel-|chapelflow-|chrisland-|chaplain(?:\.|-)|student-chaplain\.)[^/]*\.(?:jpe?g|png|svg|webp)$/.test(url.pathname),
              handler: "CacheFirst",
              options: {
              cacheName: "chapelflow-images-v2",
                expiration: {
                  maxEntries: 40,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
              },
            },
          ],
        },
      }),
    ],
    test: {
      environment: "jsdom",
      setupFiles: "./src/test/setup.ts",
      css: true,
      include: ["src/**/*.test.{ts,tsx}"],
    },
  };
});
