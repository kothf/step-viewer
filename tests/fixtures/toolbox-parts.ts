// Writes toolbox parts as .mcadprt files plus a list with their main sizes, for the picture sheets of tests/human/toolgallery.mjs.
// Run: node bench/run.mjs tests/fixtures/toolbox-parts.ts <folder> <group or kind> …
import { mkdirSync, writeFileSync } from "node:fs";
import { packPart } from "../../src/model/file";
import { FASTENERS, fastenerPart, fastenerSizes } from "../../src/asm/fasteners";

const [dir, ...want] = process.argv.slice(2), list: unknown[] = [];
mkdirSync(dir, { recursive: true });
for (const f of FASTENERS.filter(f => want.includes(f.kind) || want.includes(f.group))) {
  const size = f.first ?? fastenerSizes(f.kind)[0], r = f.table[size];
  writeFileSync(`${dir}/${f.kind}.mcadprt`, await packPart(fastenerPart(f.kind, size), "gallery"));
  list.push({ kind: f.kind, label: f.label, size, x: r.x, D: r.D, src: r.src, est: r.est, n: fastenerSizes(f.kind).length });
}
writeFileSync(`${dir}/list.json`, JSON.stringify(list));
