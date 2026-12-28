// Writes treelight.mcadprt: a part with many kinds of feature rows, for tests/human/treelight2.mjs.
// Run: node bench/run.mjs tests/fixtures/ai/make-treelight-part.ts
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { runMacro } from "../../../src/script/run";
import type { ScriptHost } from "../../../src/script/api";
import { packPart } from "../../../src/model/file";
import type { PartDoc } from "../../../src/model/types";

const CODE = `
const p = mc.newPart("Tree light part");
const s = p.sketch("XY"), sides = s.rect(0, 0, 120, 80), base = p.extrude(s, 20);
const h = p.hole(base.face("top"), [-45, -25], { diameter: 8 });
p.pattern(h, { dir: "X", count: 4, spacing: 15 });
const b = p.sketch(base.face("top")); b.circle(35, 15, 12);
const boss = p.extrude(b, 25);
p.mirror("YZ", boss);
p.plane({ base: "XY", offset: 60 });
p.axis(["XZ", "YZ"]);
const hc = p.sketch(base.face("top")); hc.circle(0, 15, 10);
p.helix(hc, { pitch: 5, revs: 4 });
p.fillet([p.edge(base.face(sides[0]), base.face(sides[1]))], 6);
const pc = p.sketch(base.face("top")); const pin = pc.circle(-45, 25, 5);
const peg = p.extrude(pc, 20);
p.thread(p.edge(peg.face("top"), peg.face(pin)), { size: "M10", length: 15 });
const lone = p.sketch("XZ"); lone.circle(0, 60, 6);
const c = p.sketch("XY"); c.rect(120, 0, 30, 30);
const second = p.extrude(c, 30, { merge: false });
`;
const host: ScriptHost = { async build() { throw new Error("no builds here"); } };
const r = await runMacro(CODE, null, host, (k, t) => console.log(k, t));
if (!r.ok || !r.doc) throw new Error(`macro failed: ${r.error} line ${r.line}`);
const d = r.doc as PartDoc, F = d.features;
const boss2 = F.filter(f => f.type === "extrude").at(-1)!;
F.push({ id: "mv_1", type: "movebody", name: "MoveCopyBody1", bodies: [{ name: `${boss2.id}:end`, hint: [120, 0, 30] }], dx: { v: 0 }, dy: { v: 0 }, dz: { v: 20 } } as never);
writeFileSync(join(process.cwd(), "tests/fixtures/ai/treelight.mcadprt"), await packPart(d, "fixture"));
console.log(F.map(f => `${f.type} ${f.id}`));
