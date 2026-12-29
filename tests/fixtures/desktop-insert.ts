// Plate.mcadprt (60 x 60 x 20) and the same Pin (20 x 20) in three heights, Pin40/60/80.mcadprt with one document id,
// plus Other.mcadprt (another part), for tests/desktop/insertlink.mjs.
// Run: node bench/run.mjs tests/fixtures/desktop-insert.ts <folder>
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { runMacro } from "../../src/script/run";
import type { ScriptHost } from "../../src/script/api";
import { packPart } from "../../src/model/file";
import type { PartDoc } from "../../src/model/types";

const out = process.argv.at(-1)!;
mkdirSync(out, { recursive: true });
const host: ScriptHost = { async build() { throw new Error("no builds here"); } };
async function box(name: string, w: number, h: number): Promise<PartDoc> {
  const r = await runMacro(`const p = mc.newPart("${name}"), s = p.sketch("XY"); s.rect(0, 0, ${w}, ${w}); p.extrude(s, ${h});`, null, host, () => {});
  if (!r.ok || !r.doc) throw new Error(`macro failed: ${r.error}`);
  return r.doc;
}
const save = async (file: string, d: PartDoc) => writeFileSync(join(out, file), new Uint8Array(await packPart(d, "fixture") as ArrayBuffer));
await save("Plate.mcadprt", await box("Plate", 60, 20));
await save("Other.mcadprt", await box("Pin", 5, 5));
const pin = await box("Pin", 20, 40);
for (const h of [40, 60, 80]) {
  const d = structuredClone(pin);
  for (const f of d.features) if (f.type === "extrude") f.depth = { v: h };
  await save(`Pin${h}.mcadprt`, d);
}
console.log("wrote", out);
