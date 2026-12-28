import { demoImages } from "./demoImages.mjs";
import react from "@vitejs/plugin-react";
import basicSsl from "@vitejs/plugin-basic-ssl";
import { defineConfig } from "vite";

let storefrontApi;

export default defineConfig(({command,mode}) => {
  const previewLocal = command === "serve" && mode === "isolated";
  const demo = previewLocal || (command === "serve" && mode === "customer-otp");
  const target = previewLocal ? "http://127.0.0.1:5018" : demo ? "https://organigo-backend-testing.onrender.com" : "http://localhost:5000";
  return {
  define: demo ? {"import.meta.env.VITE_API_BASE_URL": JSON.stringify("")} : {},
  plugins: [
    demoImages(),
    react(),
    !demo && basicSsl(),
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
    https: !demo,

    proxy: {
      "/api": {
        target,
        changeOrigin: true,
      },
    },
  },
  };
});