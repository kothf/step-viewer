// Writes Machine.mcadasm beside its files (Post.mcadprt, the sub-assembly Frame.mcadasm with Base.mcadprt and
// Bar.mcadprt) into a folder, for tests/desktop/parttabs.mjs. Run: node bench/run.mjs tests/fixtures/desktop-machine.ts <folder>
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { runMacro } from "../../src/script/run";
import type { ScriptHost } from "../../src/script/api";
import { packAsm } from "../../src/asm/file";
import { writeRefs, type RefDir } from "../../src/asm/refs";
import type { AsmDoc } from "../../src/asm/types";

const out = process.argv.at(-1)!;
const CODE = `
const box = (a, name, w, d, h) => { const p = a.newPart(name), s = p.sketch("XY"); s.rect(0, 0, w, d); p.extrude(s, h); return p; };
const a = mc.newAsm("Machine");
a.insert(box(a, "Post", 20, 20, 60));
const f = a.newSub("Frame");
f.insert(box(f, "Base", 100, 60, 20));
f.insert(box(f, "Bar", 40, 40, 10), { at: [0, 0, 20] });
a.insert(f, { at: [120, 0, 0] });
`;
const host: ScriptHost = { async build() { throw new Error("no builds here"); } };
const r = await runMacro(CODE, null, host, (k, t) => console.log(k, t));
if (!r.ok || !r.asm) throw new Error(`macro failed: ${r.error} line ${r.line}`);
const dir: RefDir = {
  async read(p) { try { return new Uint8Array(readFileSync(join(out, p))); } catch { return null; } },
  async write(p, d) { mkdirSync(dirname(join(out, p)), { recursive: true }); writeFileSync(join(out, p), d); },
};
const w = await writeRefs(r.asm as AsmDoc, dir, new Map(), "fixture", "", "Machine.mcadasm");
await dir.write("Machine.mcadasm", await packAsm(w.doc, "fixture"));
console.log("wrote", w.written);
