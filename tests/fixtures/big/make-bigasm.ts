// Makes the large assemblies of the improvement program (docs/improvements-program.md, item 2, FR-ASM-040..046):
// A = 500 components of 50 parts, B = 2000 components of 200 parts. Each part is a block (sizes vary by part) with
// four through holes, placed on a grid; parts are embedded in the .mcadasm.
// Run: OUT=<folder> node bench/run.mjs tests/fixtures/big/make-bigasm.ts   (default /mnt/project-files/improvements/bigasm)
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { runMacro } from "../../../src/script/run";
import type { ScriptHost } from "../../../src/script/api";
import { packAsm } from "../../../src/asm/file";
import type { AsmDoc } from "../../../src/asm/types";

const out = process.env.OUT || "/mnt/project-files/improvements/bigasm";
mkdirSync(out, { recursive: true });

function code(name: string, parts: number, comps: number) {
  return `
const a = mc.newAsm(${JSON.stringify(name)});
const parts = [];
for (let k = 0; k < ${parts}; k++) {
  const p = a.newPart("Block " + (k + 1));
  const L = 30 + (k % 10) * 2, W = 20 + Math.floor(k / 10) % 10, H = 10;
  const s = p.sketch("XY");
  s.rect(0, 0, L, W);
  p.extrude(s, H);
  const h = p.sketch("XY");
  for (const [x, y] of [[5, 5], [L - 5, 5], [5, W - 5], [L - 5, W - 5]]) h.circle(x, y, 1.6);
  p.cut(h, { end: "through" });
  parts.push(p);
}
const cols = Math.ceil(Math.sqrt(${comps}));
for (let i = 0; i < ${comps}; i++) {
  a.insert(parts[i % parts.length], { at: [(i % cols) * 60, Math.floor(i / cols) * 45, 0], fixed: true });
}
`;
}
const host: ScriptHost = { async build() { throw new Error("no builds here"); } };
for (const [file, name, parts, comps] of [["big-a.mcadasm", "Big A", 50, 500], ["big-b.mcadasm", "Big B", 200, 2000]] as const) {
  const t0 = Date.now();
  const r = await runMacro(code(name, parts, comps), null, host, (k, t) => console.log(k, t));
  if (!r.ok || !r.asm) throw new Error(`macro failed: ${r.error} line ${r.line}`);
  const bytes = await packAsm(r.asm as AsmDoc, "fixture");
  writeFileSync(join(out, file), bytes);
  console.log(file, comps, "components", parts, "parts", (bytes.length / 1e6).toFixed(2), "MB", Date.now() - t0, "ms");
}
