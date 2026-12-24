// Makes planes.mcadasm for the planes tests (/mnt/project-files/tests/planes-tests.md): a block 40 x 20 x 10 with a hole
// of diameter 8 through its middle and a reference plane "Half" 5 mm above its bottom, placed twice: A fixed at the
// origin and B loose at x = 80, z = 30.
// Run: node bench/run.mjs tests/fixtures/ai/make-planes.ts
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { runMacro } from "../../../src/script/run";
import type { ScriptHost } from "../../../src/script/api";
import { packAsm } from "../../../src/asm/file";
import type { AsmDoc } from "../../../src/asm/types";

const CODE = `
const a = mc.newAsm("Planes test");
const b = a.newPart("Block");
const s = b.sketch("XY");
s.rect(0, 0, 40, 20);
b.extrude(s, 10);
const c = b.sketch("XY");
c.circle(0, 0, 8);
b.cut(c, { end: "through", flip: true });
b.plane({ base: "XY", offset: 5, name: "Half" });
a.insert(b, { fixed: true, name: "A" });
a.insert(b, { at: [80, 0, 30], name: "B" });
`;
const host: ScriptHost = { async build() { throw new Error("no builds here"); } };
const r = await runMacro(CODE, null, host, (k, t) => console.log(k, t));
if (!r.ok || !r.asm) throw new Error(`macro failed: ${r.error} line ${r.line}`);
const doc = r.asm as AsmDoc;
const bytes = await packAsm(doc, "fixture");
writeFileSync(join(process.cwd(), "tests/fixtures/ai/planes.mcadasm"), bytes);
console.log("wrote planes.mcadasm", bytes.length, "bytes", JSON.stringify(doc.components.map(c => [c.id, c.name, c.fixed])), JSON.stringify(Object.values(doc.parts)[0].doc.features.map(f => [f.type, f.name])));
