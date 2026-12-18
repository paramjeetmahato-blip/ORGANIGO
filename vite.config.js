import react from "@vitejs/plugin-react";
import basicSsl from "@vitejs/plugin-basic-ssl";
import { defineConfig } from "vite";

let storefrontApi;

export default defineConfig({
  plugins: [
    react(),
    basicSsl(),
    {
      name: "catalog-preload",
      apply: "build",
      configResolved(config) {
        storefrontApi = config.env.VITE_API_BASE_URL ?? "https://organigo-backend-testing.onrender.com";
      },
      transformIndexHtml(html) {
        return html.replace('"__STOREFRONT_API__"', JSON.stringify(storefrontApi).replaceAll("<", "\\u003c"));
      },
    },
  ],

  server: {
    host: "127.0.0.1",
    port: 5173,
    https: true,

    proxy: {
      "/api": {
        target: "http://localhost:5000",
        changeOrigin: true,
      },
    },
  },
});