// Makes fan-cover.mcadasm for sketching in context (tests/human/ctxsnap.mjs): a cover 76 × 76 × 3 (top face at z = 23)
// 11 mm in front of a fan flange 80 × 80 × 4 (z 5..9) with a Ø66 bore and four Ø4 holes at ±35, ±35. Seen straight on
// the cover hides the flange's holes; turned, the flange shows past the cover's edge. The cover has its own Ø6 hole at (-20, 0).
// Beside them a lug 16 × 16 × 4 with a Ø6 hole, turned 30° about X: a hole tilted to the cover's face.
// Run: node bench/run.mjs tests/fixtures/ai/make-fancover.ts
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { runMacro } from "../../../src/script/run";
import type { ScriptHost } from "../../../src/script/api";
import { packAsm } from "../../../src/asm/file";
import type { AsmDoc } from "../../../src/asm/types";

const CODE = `
const a = mc.newAsm("Fan and cover");
const f = a.newPart("Fan");
const s = f.sketch("XY");
s.rect(0, 0, 80, 80);
s.circle(0, 0, 33);
for (const x of [-35, 35]) for (const y of [-35, 35]) s.circle(x, y, 2);
f.extrude(s, 4);
const c = a.newPart("Cover");
const t = c.sketch("XY");
t.rect(0, 0, 76, 76);
t.circle(-20, 0, 3);
c.extrude(t, 3);
const l = a.newPart("Lug");
const u = l.sketch("XY");
u.rect(0, 0, 16, 16);
u.circle(0, 0, 3);
l.extrude(u, 4);
a.insert(f, { at: [0, 0, 5], name: "Fan" });
a.insert(c, { at: [0, 0, 20], fixed: true, name: "Cover" });
a.insert(l, { at: [20, -56, 8], rotate: [30, 0, 0], name: "Lug" });
`;
const host: ScriptHost = { async build() { throw new Error("no builds here"); } };
const r = await runMacro(CODE, null, host, (k, t) => console.log(k, t));
if (!r.ok || !r.asm) throw new Error(`macro failed: ${r.error} line ${r.line}`);
const bytes = await packAsm(r.asm as AsmDoc, "fixture");
writeFileSync(join(process.cwd(), "tests/fixtures/ai/fan-cover.mcadasm"), bytes);
console.log("wrote fan-cover.mcadasm", bytes.length, "bytes");
