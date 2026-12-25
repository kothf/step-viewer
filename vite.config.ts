import { readFileSync } from "node:fs";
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

// Relative base so the build works from any sub-path (e.g. aerocat.tech/tools/step-viewer/).
export default defineConfig({
  base: "./",
  define: { __APP_VERSION__: JSON.stringify(version), __BUILD_IDS__: JSON.stringify(buildIds()) },
  worker: { format: "es" },
  // credits.json + THIRD-PARTY-LICENSES.txt for the About page; occt-import-js is loaded from occt/ at runtime
  plugins: [icons, sw({ version }), credits({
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
  build: { target: "es2022", chunkSizeWarningLimit: 1500 },
});
