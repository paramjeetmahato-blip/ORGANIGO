import publishedMedia from "./tools/publishedMedia.mjs";
import testingMediaCss from "./tools/testingMediaCss.mjs";
import { demoImages } from "./demoImages.mjs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import basicSsl from "@vitejs/plugin-basic-ssl";

export default defineConfig({
  plugins: [
    publishedMedia(),
    testingMediaCss(),
    demoImages(),
    react(),
    basicSsl(),
    {
      name: "owner-entry",
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          const path = (req.url || "").split("?")[0];

          if (req.method === "GET" &&
              (path === "/" ||
               path === "/super-admin" ||
               path.startsWith("/super-admin/"))) {
            req.url = "/super-admin.html";
          }
          next();
        });
      }
    }
  ],
  build: {
    outDir: "dist-super-admin",
    emptyOutDir: true,
    rollupOptions: {
      input: "super-admin.html"
    }
  },
  server: {
    host: "127.0.0.1",
    port: 5180,
    strictPort: true,
    headers: {
      "X-Frame-Options": "DENY",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex, nofollow, noarchive",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
      "Cache-Control": "no-store"
    },
    proxy: {
      "/api": {
        target: "http://localhost:5000",
        changeOrigin: true
      }
    }
  }
});
