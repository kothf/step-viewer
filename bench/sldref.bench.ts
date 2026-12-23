// SLDPRT/SLDASM through the app's reader (src/sld, kernel/xtBuild.ts) to STEP, in node, with its report:
// node bench/run.mjs bench/sldref.bench.ts <out.stp> <main file> [more part files]
import { readFileSync, writeFileSync } from "node:fs";
import initOC from "opencascade.js/dist/node.js";
import { Kernel } from "../src/kernel/occ";
import { XtReader } from "../src/sld/xtReader";
import { sldToStep } from "../src/kernel/sldFiles";
const [out, ...files] = process.argv.slice(2);
const oc = await (initOC as any)();
const k = new Kernel(oc);
const reader = await XtReader.create(readFileSync("src/sld/xt.wasm"));
const t0 = performance.now();
const { bytes, report } = await sldToStep(oc, reader, files.map(f => ({ name: f.split("/").pop()!, bytes: new Uint8Array(readFileSync(f)) })), files[0].split("/").pop()!, doc => k.stepOfDoc(doc));
const { preview, ...rest } = report;
console.log(JSON.stringify({ ms: Math.round(performance.now() - t0), ...rest, preview: !!preview }));
if (bytes) writeFileSync(out, bytes);
