import test from "node:test";
import assert from "node:assert/strict";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";

test("corporate navigation respects the brand, unknown sections and account scope", async t => {
  const server = await createServer({
    configFile: false,
    plugins: [react()],
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
    appType: "custom"
  });
  t.after(() => server.close());
  const load = path => server.ssrLoadModule("/src/" + path);
  const { BrandContext } = await load("branding/brand.js");
  const { default: Details } = await load("pages/AboutDetails.jsx");
  const { default: About } = await load("pages/About.jsx");
  const { default: Layout } = await load("corporate/layouts/CorporateLayout.jsx");
  const brand = {name:"Test & Co", tagline:"Local first", logo:"/brand.png", footer:"Example rights"};
  const render = path => renderToStaticMarkup(
    h(BrandContext.Provider, {value:brand},
      h(MemoryRouter, {initialEntries:[path]},
        h(Routes,null,
          h(Route,{element:h(Layout)},
            h(Route,{path:"/about",element:h(About)}),
            h(Route,{path:"/about/:section",element:h(Details)})),
          h(Route,{path:"/account/about/:section",element:h(Details)})))));
  for (const path of ["/about", "/about/careers", "/about/partner", "/about/licenses"]) {
    const html = render(path);
    assert.match(html, /Test &amp; Co/);
    assert.match(html, /Loading page/);
    assert.doesNotMatch(html, /Local first/);
    assert.doesNotMatch(html, /ORGANIGO/);
    assert.equal(html.match(/Example rights/g)?.length,1);
  }
  for (const name of ["constructor","__proto__","toString","unknown"]) {
    assert.match(render("/about/"+name), /Return to About/);
  }
  assert.match(render("/about/careers"), /corporate-actions/);
  assert.doesNotMatch(render("/account/about/careers"), /corporate-actions/);
  assert.match(render("/account/about/privacy"), /account\/about\/terms/);
});
