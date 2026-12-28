// Writes treelight.mcadasm: one row of every kind in the assembly tree, for tests/human/treelight.mjs.
// Run: node bench/run.mjs tests/fixtures/ai/make-treelight.ts
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { runMacro } from "../../../src/script/run";
import type { ScriptHost } from "../../../src/script/api";
import { packAsm } from "../../../src/asm/file";
import type { AsmDoc } from "../../../src/asm/types";

const CODE = `
const box = (a, name, w, d, h) => { const p = a.newPart(name), s = p.sketch("XY"); s.rect(0, 0, w, d); p.extrude(s, h); return p; };
const a = mc.newAsm("Tree light");
const pp = a.newPart("Plate"), ps = pp.sketch("XY"), sides = ps.rect(0, 0, 200, 80), pe = pp.extrude(ps, 10);
const P = a.insert(pp);
const post = a.insert(box(a, "Post", 20, 20, 50), { at: [-80, 0, 10] });
a.pattern([post], { kind: "linear", dir: P.ref(pe.face(sides[1])), count: 3, spacing: 40 });
const f = a.newSub("Frame");
f.insert(box(f, "Base", 60, 40, 15));
f.insert(box(f, "Bar", 20, 20, 30), { at: [0, 0, 15] });
a.insert(f, { at: [160, 0, 0], fixed: true });
`;
const host: ScriptHost = { async build() { throw new Error("no builds here"); } };
const r = await runMacro(CODE, null, host, (k, t) => console.log(k, t));
if (!r.ok || !r.asm) throw new Error(`macro failed: ${r.error} line ${r.line}`);
const d = r.asm as AsmDoc;
const [plate, post, frame] = d.components;
const side = (c: typeof plate, end: "start" | "end") => ({ comp: c.id, face: `${d.parts[c.part].doc!.features.find(x => x.type === "extrude")!.id}:${end}` });
d.mates = [{ id: "mt_1", name: "Coincident1", type: "coincident", a: side(plate, "end"), b: side(post, "start"), align: "anti" }] as AsmDoc["mates"];
d.features = [{ id: "af_1", name: "Hole1", type: "hole", ref: { comp: plate.id, face: side(plate, "end").face }, at: [70, 0, 10], n: [0, 0, 1], x: [1, 0, 0], dia: 24, depth: null, comps: [plate.id] }] as unknown as AsmDoc["features"];
d.explodes = [{ id: "xv_1", name: "Exploded1", steps: [{ comps: [frame.id], dir: [1, 0, 0], dist: 60 }] }] as AsmDoc["explodes"];
writeFileSync(join(process.cwd(), "tests/fixtures/ai/treelight.mcadasm"), await packAsm(d, "fixture"));
console.log(d.components.map(c => c.name), d.patterns?.length);
