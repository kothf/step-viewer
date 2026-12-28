// Makes part-rows.mcadasm for the feature rows in an assembly's tree (tests/human/partrows.mjs): Bracket (sketch,
// extrude, a cut in a folder, fillet, reference plane) placed fixed and copied by a pattern and an opposite-hand mirror;
// Pin with a fillet too big for it (a failed feature on a part that still has a body); Inner ▸ Deep ▸ Core, a part two
// sub-assemblies down; Bought, a part holding only a body read from a file.
// Run: node bench/run.mjs tests/fixtures/ai/make-partrows.ts
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { runMacro } from "../../../src/script/run";
import type { ScriptHost } from "../../../src/script/api";
import { packAsm } from "../../../src/asm/file";
import { Modeller } from "../../../src/kernel/model";
import { occ } from "../../unit/occ";
import type { AsmDoc } from "../../../src/asm/types";
import { newPart } from "../../../src/model/doc";
import type { PartDoc } from "../../../src/model/types";

const CODE = `
const a = mc.newAsm("Rows test");
const b = a.newPart("Bracket");
const s = b.sketch("XY");
s.rect(0, 0, 40, 20);
b.extrude(s, 10);
const c = b.sketch("XY");
c.circle(10, 0, 6);
b.cut(c, { end: "through", flip: true });
b.plane({ base: "XY", offset: 5, name: "Half" });
const p = a.newPart("Pin");
const q = p.sketch("XY");
q.circle(0, 0, 8);
p.extrude(q, 30);
const k = a.newPart("Core");
const m = k.sketch("XY");
m.rect(0, 0, 12, 12);
k.extrude(m, 12);
const g = a.newPart("Bought");
a.insert(b, { at: [-30, 0, 0], fixed: true, name: "Bracket<1>" });
a.insert(p, { at: [60, 0, 0], fixed: true, name: "Pin<1>" });
a.insert(k, { at: [0, 60, 0], fixed: true, name: "Core<1>" });
a.insert(g, { at: [60, 60, 0], fixed: true, name: "Bought<1>" });
`;
const host: ScriptHost = { async build() { throw new Error("no builds here"); } };
const r = await runMacro(CODE, null, host, (k, t) => console.log(k, t));
if (!r.ok || !r.asm) throw new Error(`macro failed: ${r.error} line ${r.line}`);
const doc = r.asm as AsmDoc, key = (n: string) => Object.keys(doc.parts).find(k => doc.parts[k].name === n)!, part = (n: string) => doc.parts[key(n)].doc as PartDoc, comp = (n: string) => doc.components.find(c => c.name === `${n}<1>`)!;
const br = part("Bracket"), cut = br.features.find(f => f.type === "extrude" && f.op === "cut")!;
br.folders = [{ id: "fd1", name: "Holes", ids: [cut.id] }];
const pin = part("Pin"), ex = pin.features.find(f => f.type === "extrude")!, ring = (pin.features[0] as { ents: { id: string; t: string }[] }).ents.find(e => e.t === "circle")!;
pin.features.push({ id: "fbad", type: "fillet", name: "Fillet1", radius: { v: 50 }, edges: [{ faces: [`${ex.id}:end`, `${ex.id}:side:${ring.id}`], hint: [4, 0, 30] }] } as never);
const m = new Modeller(await occ()), body = m.evaluate(part("Core")).body!;
part("Bought").features = [{ id: "imp1", type: "import", name: "Imported1", file: "bought.step", brep: m.brepText(body).brep } as never];
// Core two sub-assemblies down
const core = comp("Core"), ck = key("Core"), sub = (id: string, name: string, parts: AsmDoc["parts"], c: object): AsmDoc => ({ ...structuredClone(doc), id, name, parts, components: [c], mates: undefined, patterns: undefined } as never);
const deep = sub("deep", "Deep", { k1: doc.parts[ck] }, { ...core, id: "core", part: "k1", tf: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0] });
const inner = sub("inner", "Inner", { k2: { name: "Deep", doc: newPart("Deep"), asm: deep } as never }, { ...core, id: "deep1", name: "Deep<1>", part: "k2", tf: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0] });
delete doc.parts[ck];
doc.parts.k3 = { name: "Inner", doc: newPart("Inner"), asm: inner } as never;
doc.components = doc.components.map(c => (c === core ? { ...c, name: "Inner<1>", part: "k3" } : c));
const seed = comp("Bracket").id;
doc.patterns = [
  { id: "pat1", name: "Pattern1", kind: "linear", seeds: [seed], dir: { comp: "@asm", face: "@o:Y" }, count: 2, spacing: -40 },
  { id: "mir1", name: "Mirror1", kind: "mirror", seeds: [seed], dir: { comp: "@asm", face: "@o:YZ" }, count: 2, hands: { [seed]: { hand: "opposite", axis: 0, at: [0, 0, 5] } } },
] as never;
const bytes = await packAsm(JSON.parse(JSON.stringify(doc)), "fixture");
writeFileSync(join(process.cwd(), "tests/fixtures/ai/part-rows.mcadasm"), bytes);
console.log("wrote", bytes.length, "bytes", JSON.stringify(doc.components.map(c => [c.id, c.name, c.part])));
