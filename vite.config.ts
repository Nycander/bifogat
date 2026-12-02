import react from "@vitejs/plugin-react";
import path from "path";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig(() => {
  // Determine base path:
  // 1. Explicit BASE_PATH env var (e.g. "/bifogat/" for GitHub Pages)
  // 2. GITHUB_REPOSITORY (e.g. "nycander/bifogat" -> "/bifogat/")
  // 3. Fallback to "/" for root deployments, AI Studio preview, and local dev
  let basePath = process.env.BASE_PATH;
  if (!basePath && process.env.GITHUB_REPOSITORY) {
    const repo = process.env.GITHUB_REPOSITORY.split("/")[1];
    basePath = `/${repo}/`;
  }
  if (!basePath) {
    basePath = "/";
  }
  if (!basePath.endsWith("/")) {
    basePath = `${basePath}/`;
  }

  const disableHmr = process.env.DISABLE_HMR === "true" || Boolean(process.env.APP_URL);

  const devServiceWorkerCleanupPlugin = {
    name: "dev-sw-cleanup",
    configureServer(server: {
      middlewares: {
        use: (
          fn: (
            req: { url?: string },
            res: {
              statusCode: number;
              setHeader: (name: string, value: string) => void;
              end: (body: string) => void;
            },
            next: () => void,
          ) => void,
        ) => void;
      };
    }) {
      server.middlewares.use((req, res, next) => {
        const pathname = (req.url || "").split("?")[0];
        if (pathname.endsWith("/sw.js")) {
          res.statusCode = 200;
          res.setHeader("Content-Type", "application/javascript; charset=utf-8");
          res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
          res.end(
            `self.addEventListener("install",()=>self.skipWaiting());self.addEventListener("activate",(e)=>{e.waitUntil((async()=>{try{const keys=await caches.keys();await Promise.all(keys.map((k)=>caches.delete(k)));}catch{}await self.registration.unregister();const clients=await self.clients.matchAll({type:"window"});for(const c of clients){c.navigate(c.url);}})());});`,
          );
          return;
        }
        if (pathname.endsWith("/registerSW.js")) {
          res.statusCode = 200;
          res.setHeader("Content-Type", "application/javascript; charset=utf-8");
          res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
          res.end(`/* no-op in dev */`);
          return;
        }
        next();
      });
    },
  };

  return {
    base: basePath,
    plugins: [
      devServiceWorkerCleanupPlugin,
      react(),
      VitePWA({
        registerType: "autoUpdate",
        includeAssets: [
          "favicon.ico",
          "favicon-32x32.png",
          "apple-touch-icon.png",
          "apple-touch-icon-v2.png",
          "icon.svg",
          "icon-v2.svg",
          "pwa-192x192.png",
          "pwa-192x192-v2.png",
          "pwa-512x512.png",
          "pwa-512x512-v2.png",
          "pwa-maskable-512x512.png",
          "pwa-maskable-512x512-v2.png",
        ],
        manifest: {
          id: `${basePath}?v=2`,
          name: "Bifogat Biodlingsloggbok",
          short_name: "Bifogat",
          description: "Offline-first beekeeping logbook with Google Sheets synchronization",
          theme_color: "#778873",
          background_color: "#1b211a",
          display: "standalone",
          start_url: basePath,
          scope: basePath,
          icons: [
            {
              src: "pwa-192x192-v2.png",
              sizes: "192x192",
              type: "image/png",
              purpose: "any",
            },
            {
              src: "pwa-512x512-v2.png",
              sizes: "512x512",
              type: "image/png",
              purpose: "any",
            },
            {
              src: "pwa-maskable-512x512-v2.png",
              sizes: "512x512",
              type: "image/png",
              purpose: "maskable",
            },
          ],
        },
        workbox: {
          cacheId: "bifogat-v2",
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          globPatterns: ["**/*.{js,css,html,ico,png,svg}"],
          // Tesseract OCR assets are multi-MB and only needed on demand; cache them at runtime.
          globIgnores: ["**/tesseract/**"],
          runtimeCaching: [
            {
              urlPattern: /\/tesseract\/.*/,
              handler: "CacheFirst",
              options: {
                cacheName: "tesseract-local-assets",
                expiration: {
                  maxEntries: 30,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
              },
            },
            {
              urlPattern: /^https:\/\/cdn\.jsdelivr\.net\/npm\/tesseract\.js.*$/,
              handler: "CacheFirst",
              options: {
                cacheName: "tesseract-assets",
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
              },
            },
            {
              urlPattern: /.*tessdata.*\.traineddata.*/,
              handler: "CacheFirst",
              options: {
                cacheName: "tesseract-lang-data",
                expiration: {
                  maxEntries: 5,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
    ],
    resolve: {
      alias: {
        "@": path.resolve("."),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR or APP_URL env var.
      hmr: !disableHmr,
      watch: disableHmr ? null : {},
      allowedHosts: true as const,
    },
    preview: {
      allowedHosts: true as const,
    },
  };
});
