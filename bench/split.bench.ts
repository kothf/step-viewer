// STEP split check: reads a file whole and in pieces (src/stepSplit.ts) with occt-import-js and compares the joined result.
// node bench/run.mjs bench/split.bench.ts <file.step> [pieces]
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { splitStep, joinTrees } from "../src/stepSplit";
const require = createRequire(import.meta.url);
const occt = await require("occt-import-js")();
const f = process.argv[2], k = Number(process.argv[3] ?? 3);
const params = { linearUnit: "millimeter", linearDeflectionType: "bounding_box_ratio", linearDeflection: 0.0008, angularDeflection: 0.25 };
const bytes = new Uint8Array(readFileSync(f));
const t = () => performance.now();
let a = t();
const info: any = {};
const pieces = splitStep(bytes, { pieces: k, maxShare: Number(process.env.MAXSHARE ?? 0.5) }, info);
console.log("split", (t() - a).toFixed(0), "ms", info.reason ?? "", "units", info.units, info.plan?.weights.map((w: number) => (w / 1e6).toFixed(1)), pieces?.map(p => (p.length / 1e6).toFixed(1)));
if (!pieces) process.exit(0);
const res: any[] = [];
for (const p of pieces) { a = t(); const r = occt.ReadStepFile(p, params); console.log("piece", r.success, r.meshes.length, (t() - a).toFixed(0), "ms"); res.push(r); }
const j = joinTrees(res.map(r => r.root));
if (!j) { console.log("TREES DIFFER"); process.exit(1); }
if (process.env.FULL === "0") { console.log("joined meshes", j.from.length); process.exit(0); }
a = t();
const full = occt.ReadStepFile(bytes, params);
console.log("full", full.meshes.length, (t() - a).toFixed(0), "ms");
const same = JSON.stringify(full.root) === JSON.stringify(j.tree);
let bad = 0, diffTris = 0;
j.from.forEach(([q, m], i) => {
  const x = res[q].meshes[m], y = full.meshes[i];
  if (!y || x.name !== y.name || x.brep_faces.length !== y.brep_faces.length || JSON.stringify(x.color) !== JSON.stringify(y.color)) bad++;
  else if (x.index.array.length !== y.index.array.length) diffTris++;
});
console.log("tree same", same, "meshes", j.from.length, "/", full.meshes.length, "mismatch", bad, "tri count differs", diffTris);
