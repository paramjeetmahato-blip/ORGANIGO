import publishedMedia from "./tools/publishedMedia.mjs";
import testingMediaCss from "./tools/testingMediaCss.mjs";
import { demoImages } from "./demoImages.mjs";
import react from "@vitejs/plugin-react";
import basicSsl from "@vitejs/plugin-basic-ssl";
import { defineConfig, transformWithOxc } from "vite";

let storefrontApi;

export default defineConfig(({command,mode}) => {
  const previewLocal = command === "serve" && mode === "isolated";
  const demo = previewLocal || (command === "serve" && mode === "customer-otp");
  const target = previewLocal ? "http://127.0.0.1:5018" : demo ? "https://organigo-backend-testing.onrender.com" : "http://localhost:5000";
  return {
  define: demo ? {"import.meta.env.VITE_API_BASE_URL": JSON.stringify("")} : {},
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: "map-shaders", test: /maplibre-gl[/\\]src[/\\]shaders[/\\]glsl[/\\]/ },
            { name: "map-formats", test: /node_modules[/\\](@maplibre|@mapbox|pbf|gl-matrix|earcut|potpack|supercluster|kdbush|quickselect|geojson-vt|murmurhash-js|tinyqueue|vt-pbf|grid-index|robust-predicates)[/\\]/, priority: 20 },
          ],
        },
      },
    },
  },
  plugins: [
    publishedMedia(),
    testingMediaCss(),
    {
      // Emit a module worker in the same graph so map and worker reuse shared code.
      name: "maplibre-module-worker",
      apply: "build",
      enforce: "pre",
      async transform(code, id) {
        // MapLibre initializes typed array views in its base constructor.
        // Type-only field declarations must not overwrite them with undefined.
        if (/[/\\]maplibre-gl[/\\]src[/\\].*\.ts$/.test(id) && !id.endsWith("web_worker.ts")) {
          return transformWithOxc(code, id, { typescript: { removeClassFieldsWithoutInitializer: true } });
        }
        if (!id.replaceAll("\\", "/").endsWith("/maplibre-gl/src/util/web_worker.ts")) return;
        const factory = "new Worker(config.WORKER_URL)";
        if (!code.includes(factory)) this.error("Review MapLibre worker factory after upgrade");
        const worker = await this.resolve("../source/worker.ts", id);
        const ref = this.emitFile({ type: "chunk", id: worker.id, name: "map-worker" });
        return code.replace(factory, 'new Worker(import.meta.ROLLUP_FILE_URL_' + ref + ', {type:"module"})');
      },
    },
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