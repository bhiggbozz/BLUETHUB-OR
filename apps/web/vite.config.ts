import { defineConfig, type PluginOption } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import svgr from "vite-plugin-svgr";
import { VitePWA } from "vite-plugin-pwa";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    svgr(),
    VitePWA({
      registerType: "prompt",
      // We register the service worker ourselves via `virtual:pwa-register`
      // (see utils/pwa-update.ts) so we can prompt the user before reloading
      // instead of swapping content under them mid-session.
      injectRegister: false,
      workbox: {
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024, // 8MB
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],
        // Without this, every deploy leaves the previous build's precached
        // assets sitting in the cache forever — harmless for storage, but it's
        // also what let a stale worker silently keep serving an old bundle.
        cleanupOutdatedCaches: true,
      },
    }),
  ] as PluginOption[],

  resolve: {
    alias: [
      { find: "@", replacement: path.resolve(__dirname, "./src") },
      { find: "@bluethub/ui-kit", replacement: path.resolve(__dirname, "../../packages/ui/src") },
      // Modern pdf.js calls URL.parse / Promise.withResolvers unguarded, which
      // breaks PDFs on older tablet browsers; legacy build polyfills them.
      // Exact match only — must stay in lockstep with the worker in pdf-scroll-viewer.
      { find: /^pdfjs-dist$/, replacement: "pdfjs-dist/legacy/build/pdf.mjs" },
    ],
  },

  optimizeDeps: {
    exclude: ["@bluethub/ui-kit"],
    include: ["chrono-node"],
  },

  build: {
    rollupOptions: {
      output: {
        // The pdf.js worker is emitted as an asset; keep it off the `.mjs`
        // extension. Our nginx has no MIME type for `.mjs` and serves it as
        // application/octet-stream, which browsers refuse to run as a module
        // worker — every PDF then dropped to the "fallback viewer".
        assetFileNames: (asset) => {
          const name = asset.names?.[0] ?? "";
          return name.endsWith(".mjs") ? "assets/[name]-[hash].js" : "assets/[name]-[hash][extname]";
        },
        manualChunks: {
          "vendor-react": ["react", "react-dom", "react-router-dom"],
          "vendor-redux": ["@reduxjs/toolkit", "react-redux"],
          "vendor-form":  ["react-hook-form", "@hookform/resolvers", "yup"],
          "vendor-ui":    ["lucide-react", "class-variance-authority", "clsx", "tailwind-merge"],
          "vendor-misc":  ["axios", "date-fns", "chrono-node"],
        },
      },
    },
    chunkSizeWarningLimit: 1000,
  },
});