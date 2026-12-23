import { createHash } from "node:crypto";

// Keep the source fixtures intact for development and backend upload tests.
export function demoImages() {
  const emitted = new Set();
  return {
    name: "demo-catalog-images",
    apply: "build",
    enforce: "pre",
    buildStart() { emitted.clear(); },
    transform(source, id) {
      if (!/\/src\/admin\/pages\/(chaibasaDemo|produceDemo|marketPacks)\.json$/.test(id.replaceAll("\\", "/"))) return;
      const rows = JSON.parse(source);
      for (const row of rows) {
        const prefix = "data:image/jpeg;base64,";
        if (!row.image.startsWith(prefix)) throw new Error("Unexpected demo image for " + row.sku);
        const bytes = Buffer.from(row.image.slice(prefix.length), "base64");
        const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 20);
        const fileName = "assets/demo-" + hash + ".jpg";
        if (!emitted.has(fileName)) {
          this.emitFile({ type: "asset", fileName, source: bytes });
          emitted.add(fileName);
        }
        row.image = "/" + fileName;
      }
      return {code:JSON.stringify(rows),map:null};
    },
  };
}
