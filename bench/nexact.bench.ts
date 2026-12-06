// Checks the desktop app's native exact values (native/occt-import → src/kernel/nativeExact.ts) against the
// kernel worker's (src/kernel/occ.ts `Kernel.exact`) on the same file and the same meshes.
//   node bench/run.mjs bench/nexact.bench.ts <file> [<reader>]   (reader: src-tauri/native/mobiuscad-import)
// The reader's meshes feed both (they are what the page shows in the desktop app); prints the largest
// differences and the time of each side. WASM=0 skips the kernel worker side (timing only).
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { analyzeMesh } from "../src/topology";
import { Kernel, type PartPatch } from "../src/kernel/occ";
import { probe } from "../src/kernel/patch";
import { nativePatch, type NativeExact } from "../src/kernel/nativeExact";
// @ts-expect-error no types
import init from "opencascade.js/dist/node.js";

const [file, reader = "src-tauri/native/mobiuscad-import"] = process.argv.slice(2);
const ext = file.split(".").pop()!.toLowerCase();
const kind = ext === "igs" || ext === "iges" ? "iges" : ext === "brep" ? "brep" : "step";
const dir = mkdtempSync(join(tmpdir(), "nexact-"));
const out = join(dir, "out");
let t = performance.now();
const log = execFileSync(reader, [kind, file, out, "0.0008", "0.25"], { encoding: "utf8", maxBuffer: 1 << 26 });
const tRead = performance.now() - t;
if (!log.includes("done")) throw new Error(log);
const headBuf = readFileSync(out);
const head = JSON.parse(headBuf.subarray(12, 12 + headBuf.readUInt32LE(8)).toString("utf8"));
const data = readFileSync(out + ".data");
const pad8 = (n: number) => Math.ceil(n / 8) * 8;
const parts = head.meshes.map((m: any) => {
  const buf = data.buffer.slice(data.byteOffset + m.at, data.byteOffset + m.at + pad8(m.nv * 24) * (m.normals ? 2 : 1) + m.nt * 12);
  const mesh: any = { name: "", brep_faces: m.brep_faces, attributes: { position: { array: new Float64Array(buf, 0, m.nv * 3) } }, index: { array: new Uint32Array(buf, pad8(m.nv * 24) * (m.normals ? 2 : 1), m.nt * 3) } };
  if (m.normals) mesh.attributes.normal = { array: new Float64Array(buf, pad8(m.nv * 24), m.nv * 3) };
  return analyzeMesh(mesh);
});
t = performance.now();
const ex = JSON.parse(readFileSync(out + ".exact", "utf8")) as NativeExact[];
const probes = parts.map(probe);
const nat = probes.map((p: any, i: number) => nativePatch(ex[i], p));
const tMatch = performance.now() - t;
console.log(`native: read + mesh + exact ${(tRead / 1000).toFixed(2)} s, match ${tMatch.toFixed(0)} ms, ${parts.length} parts, ok ${nat.filter((p: PartPatch) => p.ok).length}`);
if (process.env.WASM === "0") process.exit(0);

const oc = await init();
const k = new Kernel(oc);
t = performance.now();
const counts = k.load(new Uint8Array(readFileSync(file)), file);
if (counts.length !== parts.length) throw new Error(`mesh count ${counts.length} ≠ ${parts.length}`);
const was = probes.map((p: any, i: number) => k.exact(i, p));
console.log(`wasm: load + exact ${((performance.now() - t) / 1000).toFixed(2)} s, ok ${was.filter((p: PartPatch) => p.ok).length}`);

const worst: Record<string, [number, string]> = {};
const rel = (a: number, b: number) => Math.abs(a - b) / Math.max(Math.abs(a), Math.abs(b), 1e-9);
const note = (key: string, v: number, where: string) => { if (!worst[key] || v > worst[key][0]) worst[key] = [v, where]; };
const vec = (a?: number[], b?: number[]) => (a && b ? Math.max(...a.map((x, i) => Math.abs(x - b[i]))) : a || b ? Infinity : 0);
let mism = 0;
nat.forEach((n: PartPatch, i: number) => {
  const w = was[i];
  if (n.ok !== w.ok) { mism++; console.log(`part ${i}: native ok ${n.ok} (${n.reason ?? ""}), wasm ok ${w.ok} (${w.reason ?? ""})`); return; }
  if (!n.ok) return;
  if (n.volume !== undefined || w.volume !== undefined) note("volume", n.volume !== undefined && w.volume !== undefined ? rel(n.volume, w.volume) : Infinity, `part ${i} ${n.volume} ${w.volume}`);
  note("area", rel(n.area ?? 0, w.area ?? 0), `part ${i}`);
  note("com", vec(n.com, w.com), `part ${i}`);
  note("inertia", vec(n.inertia, w.inertia) / Math.max(...(w.inertia ?? [1]).map(Math.abs), 1e-9), `part ${i}`);
  n.faces!.forEach((f, j) => {
    const g = w.faces![j];
    if (!f || !g) { if (f !== g) note("face null", 1, `part ${i} face ${j}`); return; }
    note("face area", rel(f.area, g.area), `part ${i} face ${j}`);
    if (f.type !== g.type) note("face type", 1, `part ${i} face ${j} ${f.type} ${g.type}`);
    note("face radius", Math.abs((f.radius ?? 0) - (g.radius ?? 0)), `part ${i} face ${j}`);
    note("face axis/center", Math.max(vec(f.axis, g.axis), vec(f.center, g.center)), `part ${i} face ${j}`);
    if ((f.kMax === undefined) !== (g.kMax === undefined)) note("curvature present", 1, `part ${i} face ${j}`);
    else if (f.kMax !== undefined) note("curvature", Math.max(rel(f.kMin!, g.kMin!), rel(f.kMax!, g.kMax!)), `part ${i} face ${j}`);
  });
  n.edges!.forEach((e, j) => {
    const g = w.edges![j];
    if (!e || !g) { if (!e !== !g) note("edge null", 1, `part ${i} edge ${j} native ${!!e} wasm ${!!g}`); return; }
    note("edge length", rel(e.length, g.length), `part ${i} edge ${j}`);
    if (e.type !== g.type) note("edge type", 1, `part ${i} edge ${j} ${e.type} ${g.type}`);
    note("edge circle", Math.max(Math.abs((e.radius ?? 0) - (g.radius ?? 0)), vec(e.center, g.center)), `part ${i} edge ${j}`);
  });
});
console.log(`ok differs on ${mism} parts`);
for (const [k2, [v, w]] of Object.entries(worst)) console.log(`${k2.padEnd(18)} ${v.toExponential(2)}  ${w}`);
