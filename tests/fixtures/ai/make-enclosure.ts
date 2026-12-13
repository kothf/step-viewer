// Makes board-box.mcadasm: a board with four mounting holes in an open box, for the Assistant's board in enclosure
// check (docs/FRS-ai.md AI6, AT-AI6-1..2). The box is 130 × 90 × 40 with 2 mm walls, open on top; the board
// (100 × 60 × 1.6, holes Ø3.2 at ±45, ±25) sits 3 mm above the floor; one post Ø6 under the hole at −45, −25.
// On the board: U1 (20 × 20 × 10), C1 (Ø10 × 20, 0.5 mm from the +X wall) and J1 (a connector through the +X wall).
// Run: node bench/run.mjs tests/fixtures/ai/make-enclosure.ts
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { runMacro } from "../../../src/script/run";
import type { ScriptHost } from "../../../src/script/api";
import { packAsm } from "../../../src/asm/file";
import type { AsmDoc } from "../../../src/asm/types";

const CODE = `
const a = mc.newAsm("Board in box");
const box = a.newPart("Box");
let s = box.sketch("XY");
s.rect(0, 0, 130, 90);
const body = box.extrude(s, 40);
box.shell(body.face("top"), 2);
s = box.sketch("XY");
s.circle(-45, -25, 3);
box.extrude(s, 5);
const board = a.newPart("Board");
s = board.sketch("XY");
s.rect(0, 0, 100, 60);
const plate = board.extrude(s, 1.6);
const hs = board.sketch(plate.face("top"));
for (const [x, y] of [[-45, -25], [45, -25], [45, 25], [-45, 25]]) hs.circle(x, y, 1.6);
board.cut(hs);
const u1 = a.newPart("U1");
s = u1.sketch("XY"); s.rect(0, 0, 20, 20); u1.extrude(s, 10);
const c1 = a.newPart("C1");
s = c1.sketch("XY"); s.circle(0, 0, 5); c1.extrude(s, 20);
const j1 = a.newPart("J1");
s = j1.sketch("XY"); s.rect(0, 0, 12, 10); j1.extrude(s, 8);
a.insert(box, { name: "Box" });
a.insert(board, { at: [0, 0, 5], fixed: true, name: "Board" });
a.insert(u1, { at: [20, 0, 6.6], fixed: true, name: "U1" });
a.insert(c1, { at: [57.5, -10, 6.6], fixed: true, name: "C1" });
a.insert(j1, { at: [64, 15, 6.6], fixed: true, name: "J1" });
`;
const host: ScriptHost = { async build() { throw new Error("no builds here"); } };
const r = await runMacro(CODE, null, host, (k, t) => console.log(k, t));
if (!r.ok || !r.asm) throw new Error(`macro failed: ${r.error} line ${r.line}`);
const bytes = await packAsm(r.asm as AsmDoc, "fixture");
writeFileSync(join(process.cwd(), "tests/fixtures/ai/board-box.mcadasm"), bytes);
console.log("wrote board-box.mcadasm", bytes.length, "bytes");
