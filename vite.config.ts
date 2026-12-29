import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import credits from "./scripts/credits-plugin.mjs";
import sw from "./scripts/sw-plugin.mjs";
import { buildIds } from "./scripts/build-ids.mjs";
import { iconFile, isIcon } from "./src/icons";

const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));

// `<i3 n="part" s="18"></i3>` in index.html becomes that 3D icon (src/icons), so the page has its icons before any script.
const icons: Plugin = {
  name: "i3-icons",
  transformIndexHtml: { order: "pre", handler: html => html.replace(/<i3 n="(\w+)" s="(\d+)"><\/i3>/g, (_, n: string, s: string) => {
    if (!isIcon(n)) throw new Error(`index.html: no icon "${n}"`);
    return iconFile(n, Number(s)).replace(' xmlns="http://www.w3.org/2000/svg"', "");
  }) },
};

// Icons get "?v=<hash of the file>" in the page and the web app manifest. Browsers, Cloudflare and an installed web app
// keep an icon for days at the same address (max-age 7 days); a new address makes them take a changed icon at once,
// and an unchanged icon keeps its address and its cache. The service worker keys its cache by path, so it ignores ?v.
const ICONS = /((?:href|src)=")((?:favicon\.ico|icons\/[\w@.-]+\.png))(")/g;
const iconMark = (f: string) => createHash("sha256").update(readFileSync(new URL(`./public/${f}`, import.meta.url))).digest("hex").slice(0, 8);
let outDir = "dist";
const iconUrls: Plugin = {
  name: "icon-urls",
  apply: "build",
  configResolved(c) { outDir = resolve(c.root, c.build.outDir); },
  transformIndexHtml: { order: "post", handler: html => html.replace(ICONS, (_, a: string, f: string, b: string) => `${a}${f}?v=${iconMark(f)}${b}`) },
  closeBundle() {
    const out = resolve(outDir, "manifest.webmanifest");
    const m = JSON.parse(readFileSync(out, "utf8")) as { icons: { src: string }[] };
    for (const i of m.icons) i.src = `${i.src.split("?")[0]}?v=${iconMark(i.src.split("?")[0])}`;
    writeFileSync(out, JSON.stringify(m, null, 2) + "\n");
  },
};

// src/start.ts loads the app (src/main.ts) once the language is ready. The page names the app's files itself, so they are
// fetched together with that first script, and its styles are there before the first paint.
const appFirst: Plugin = {
  name: "app-first",
  apply: "build",
  transformIndexHtml: { order: "post", handler(html, ctx) {
    const chunks = Object.values(ctx.bundle ?? {}).filter(c => c.type === "chunk");
    const main = chunks.find(c => c.moduleIds.some(m => m.endsWith("/src/main.ts")));
    if (!main) throw new Error("index.html: no chunk for src/main.ts");
    const files = new Set<string>(), css = new Set<string>();
    const add = (name: string) => {
      const c = chunks.find(x => x.fileName === name);
      if (!c || files.has(name)) return;
      files.add(name);
      c.viteMetadata?.importedCss.forEach(f => css.add(f));
      c.imports.forEach(add);
    };
    add(main.fileName);
    const has = (f: string) => html.includes(`"./${f}"`);
    return [
      ...[...files].filter(f => !has(f)).map(f => ({ tag: "link", attrs: { rel: "modulepreload", crossorigin: true, href: `./${f}` }, injectTo: "head" as const })),
      ...[...css].filter(f => !has(f)).map(f => ({ tag: "link", attrs: { rel: "stylesheet", crossorigin: true, href: `./${f}` }, injectTo: "head" as const })),
    ];
  } },
};

// The files in occt/ keep their names from release to release; "?v=<hash of the content>" is their address for the
// page and for the service worker alike (src/occtUrl.ts), so an unchanged kernel is not downloaded again.
const occtMarks = () => {
  const dir = new URL("./public/occt/", import.meta.url);
  if (!existsSync(dir)) return {};
  return Object.fromEntries(readdirSync(dir).filter(f => /\.(js|wasm)$/.test(f)).map(f => [f, createHash("sha256").update(readFileSync(new URL(f, dir))).digest("hex").slice(0, 8)]));
};

// Relative base so the build works from any sub-path (e.g. aerocat.tech/tools/step-viewer/).
export default defineConfig({
  base: "./",
  define: { __APP_VERSION__: JSON.stringify(version), __BUILD_IDS__: JSON.stringify(buildIds()), __OCCT_MARKS__: JSON.stringify(occtMarks()) },
  worker: { format: "es" },
  // credits.json + THIRD-PARTY-LICENSES.txt for the About page; occt-import-js is loaded from occt/ at runtime
  plugins: [icons, iconUrls, appFirst, sw({ version }), credits({
    extra: [
      { dir: "node_modules/@fontsource-variable/inter", entry: { name: "Inter", author: "The Inter Project Authors", url: "https://rsms.me/inter/" },
        files: ["node_modules/@fontsource-variable/inter/LICENSE"], note: "The interface font (Latin, Cyrillic and Greek letters), unmodified." },
      { dir: "node_modules/@fontsource-variable/jetbrains-mono", entry: { name: "JetBrains Mono", author: "The JetBrains Mono Project Authors", url: "https://www.jetbrains.com/lp/mono/" },
        files: ["node_modules/@fontsource-variable/jetbrains-mono/LICENSE"], note: "The font of numbers and code (Latin, Cyrillic and Greek letters), unmodified." },
      { dir: "node_modules/occt-import-js", entry: { author: "Viktor Kovács" },
        files: ["node_modules/occt-import-js/dist/license.occt-import-js.txt"], note: "Loaded at runtime from the occt/ folder, unmodified." },
      { entry: { name: "Open CASCADE Technology", version: "(in occt-import-js and opencascade.js)", license: "LGPL-2.1 with the OCCT exception", author: "Open Cascade SAS", url: "https://dev.opencascade.org" },
        files: ["node_modules/occt-import-js/dist/license.occt.txt"], note: "Compiled into occt-import-js.wasm; shipped unmodified in the occt/ folder." },
      { dir: "node_modules/opencascade.js", entry: { author: "Sebastian Alff" },
        files: ["node_modules/opencascade.js/LICENSE"], note: "Full OpenCASCADE build for exact geometry and STEP export. Loaded in the background from the occt/ folder; the WASM is unmodified, its JavaScript glue makes embind's method invokers on first use (scripts/occt-patch.mjs)." },
      { entry: { name: "parasolid-kit (parasolid-core)", version: "0.3.15", license: "MIT AND Apache-2.0", author: "parasolid-kit contributors", url: "https://github.com/monozukuri-ai/parasolid-kit" },
        files: ["native/xt-wasm/licenses/parasolid-kit-MIT.txt", "native/xt-wasm/licenses/parasolid-kit-Apache-2.0.txt"], note: "X_T reader for SLDPRT/SLDASM files: xt-core (renamed from parasolid-core) is copied into native/xt-core and compiled to WebAssembly (src/sld/xt.wasm) from native/xt-wasm." },
    ],
    // package.json names one maintainer; the licence names the copyright holders
    overrides: { three: { author: "three.js authors" }, jspdf: { author: "James Hall, yWorks GmbH" }, "dejavu-fonts-ttf": { license: "Bitstream Vera Fonts License (DejaVu changes: public domain)", author: "Bitstream, DejaVu fonts team" } },
  })],
  // three.js in a file of its own: it stays the same from release to release, so an update does not fetch it again
  build: { target: "es2022", chunkSizeWarningLimit: 1500, rollupOptions: { output: { manualChunks: { three: ["three"] } } } },
});
