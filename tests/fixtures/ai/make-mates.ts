// Makes mates.mcadasm for the assembly mates tests (tests/human/matecheck.mjs): a fixed plate 100 x 60 x 20 with a bore of
// radius 16 at x = 25, a loose pin (radius 10, 40 long), a rigid sub-assembly "Cart" of two blocks 20 x 20 x 20 (one at
// its origin, one 40 mm along X, 10 mm up), and a stud (radius 8, 30 long) patterned three times 20 mm apart along Y.
// Run: node bench/run.mjs tests/fixtures/ai/make-mates.ts
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { runMacro } from "../../../src/script/run";
import type { ScriptHost } from "../../../src/script/api";
import { packAsm } from "../../../src/asm/file";
import type { AsmDoc } from "../../../src/asm/types";

const CODE = `
const a = mc.newAsm("Mates test");
const plate = a.newPart("Plate");
const s = plate.sketch("XY"); s.rect(0, 0, 100, 60); plate.extrude(s, 20);
const h = plate.sketch("XY"); h.circle(25, 0, 16); plate.cut(h, { end: "through", flip: true });
const pin = a.newPart("Pin");
const p = pin.sketch("XY"); p.circle(0, 0, 10); pin.extrude(p, 40);
const stud = a.newPart("Stud");
const t = stud.sketch("XY"); t.circle(0, 0, 8); stud.extrude(t, 30);
const cart = a.newSub("Cart");
const block = cart.newPart("Block");
const b = block.sketch("XY"); b.rect(0, 0, 20, 20); block.extrude(b, 20);
cart.insert(block, { fixed: true, name: "Low" });
cart.insert(block, { at: [40, 0, 10], name: "High" });
a.insert(plate, { fixed: true, name: "Plate" });
a.insert(pin, { at: [-80, -50, 5], name: "Pin" });
a.insert(stud, { at: [90, -40, 0], name: "Stud" });
a.insert(cart, { at: [-90, 60, 0], name: "Cart" });
`;
const host: ScriptHost = { async build() { throw new Error("no builds here"); } };
const r = await runMacro(CODE, null, host, (k, x) => console.log(k, x));
if (!r.ok || !r.asm) throw new Error(`macro failed: ${r.error} line ${r.line}`);
const doc = r.asm as AsmDoc, id = (n: string) => doc.components.find(c => c.name === n)!.id;
// The pattern runs along the plate's front face normal (-Y), turned round.
const front = "@o:Y";
doc.patterns = [{ id: "pt_studs", name: "Pattern1", kind: "linear", seeds: [id("Stud")], dir: { comp: id("Plate"), face: front }, count: 3, spacing: 20 } as NonNullable<AsmDoc["patterns"]>[number]];
const bytes = await packAsm(doc, "fixture");
writeFileSync(join(process.cwd(), "tests/fixtures/ai/mates.mcadasm"), bytes);
console.log("wrote mates.mcadasm", bytes.length, "bytes", JSON.stringify(doc.components.map(c => [c.id, c.name, !!c.fixed])));
