// Makes two-blocks.mcadasm for the Assistant's Check my assembly (docs/FRS-ai.md AI10, AT-AI10-1..4): a block
// 40 × 20 × 10 placed three times, nothing fixed and no mates: A at the origin, B 35 mm along X (overlapping A by
// 5 × 20 × 10 = 1,000 mm³) and C exactly on B (a copy in the same place).
// Run: node bench/run.mjs tests/fixtures/ai/make-asmcheck.ts
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { runMacro } from "../../../src/script/run";
import type { ScriptHost } from "../../../src/script/api";
import { packAsm } from "../../../src/asm/file";
import type { AsmDoc } from "../../../src/asm/types";

const CODE = `
const a = mc.newAsm("Two blocks");
const b = a.newPart("Block");
const s = b.sketch("XY");
s.rect(0, 0, 40, 20);
b.extrude(s, 10);
a.insert(b, { fixed: false, name: "A" });
a.insert(b, { at: [35, 0, 0], name: "B" });
a.insert(b, { at: [35, 0, 0], name: "C" });
`;
const host: ScriptHost = { async build() { throw new Error("no builds here"); } };
const r = await runMacro(CODE, null, host, (k, t) => console.log(k, t));
if (!r.ok || !r.asm) throw new Error(`macro failed: ${r.error} line ${r.line}`);
const bytes = await packAsm(r.asm as AsmDoc, "fixture");
writeFileSync(join(process.cwd(), "tests/fixtures/ai/two-blocks.mcadasm"), bytes);
console.log("wrote two-blocks.mcadasm", bytes.length, "bytes");
