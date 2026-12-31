// Writes toolbox parts as .mcadprt files plus a list with their main sizes, for the picture sheets of tests/human/toolgallery.mjs.
// ALL=1 writes every size of each part, not only the one it starts with.
// Run: node bench/run.mjs tests/fixtures/toolbox-parts.ts <folder> <group or kind> …
import { mkdirSync, writeFileSync } from "node:fs";
import { packPart } from "../../src/model/file";
import { FROM_INSIDE } from "../../src/asm/panelParts";
import { FASTENERS, fastenerPart, fastenerSizes } from "../../src/asm/fasteners";

const [dir, ...want] = process.argv.slice(2), list: unknown[] = [];
mkdirSync(dir, { recursive: true });
for (const f of FASTENERS.filter(f => want.includes(f.kind) || want.includes(f.group))) {
  for (const size of process.env.ALL ? fastenerSizes(f.kind) : [f.first ?? fastenerSizes(f.kind)[0]]) {
  const r = f.table[size], file = process.env.ALL ? `${f.kind}-${list.length}` : f.kind;
  writeFileSync(`${dir}/${file}.mcadprt`, await packPart(fastenerPart(f.kind, size), "gallery"));
  list.push({ file, kind: f.kind, label: f.label, size, x: r.x, D: r.D, src: r.src, est: r.est, half: r.half, flip: FROM_INSIDE.includes(f.kind), n: fastenerSizes(f.kind).length });
  }
}
writeFileSync(`${dir}/list.json`, JSON.stringify(list));
