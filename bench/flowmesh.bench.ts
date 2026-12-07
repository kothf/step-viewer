// The desktop shell's grid builder (src-tauri/flow/src/mesh.rs) against the page's `modelRegion` on the same
// regions: every array, the cell index, leak path, pockets and porous shares must agree bit for bit.
// node bench/run.mjs bench/flowmesh.bench.ts   (NATIVE_MESH = the mc-flow-mesh binary, default
// src-tauri/flow/target/release/mc-flow-mesh; ONLY = case names; NOPAGE=1 = app only (timing); BIG = root cells across the bore of a timing case)
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { boxTris } from "../src/flow/cases";
import { lidAt, type LidLoop } from "../src/flow/lids";
import { readRegion, regionParts, type RegionAnyOptions } from "../src/flow/native";
import { modelRegion, regionCell, type FlowRegion } from "../src/flow/region";

const bin = process.env.NATIVE_MESH ?? "src-tauri/flow/target/release/mc-flow-mesh";
const dir = mkdtempSync(join(tmpdir(), "mcms-"));

/** A tube (mm) of bore r, outer R, length L along Z, faces 0 bore, 1 outside, 2 bottom ring, 3 top ring; turned by `rot` (rad about X then Y). */
function tube(r: number, R: number, L: number, n = 48, rot: [number, number] = [0, 0]) {
  const t: number[] = [], f: number[] = [];
  const [ca, sa, cb, sb] = [Math.cos(rot[0]), Math.sin(rot[0]), Math.cos(rot[1]), Math.sin(rot[1])];
  const turn = (p: number[]) => { const y = ca * p[1] - sa * p[2], z = sa * p[1] + ca * p[2]; return [cb * p[0] + sb * z, y, -sb * p[0] + cb * z]; };
  const tri = (a: number[], b: number[], c: number[], face: number) => { t.push(...turn(a), ...turn(b), ...turn(c)); f.push(face); };
  for (let i = 0; i < n; i++) {
    const a0 = 2 * Math.PI * i / n, a1 = 2 * Math.PI * (i + 1) / n, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
    const P = (q: number, c: number, s: number, z: number) => [q * c, q * s, z];
    tri(P(r, c0, s0, 0), P(r, c0, s0, L), P(r, c1, s1, L), 0); tri(P(r, c0, s0, 0), P(r, c1, s1, L), P(r, c1, s1, 0), 0);
    tri(P(R, c0, s0, 0), P(R, c1, s1, L), P(R, c0, s0, L), 1); tri(P(R, c0, s0, 0), P(R, c1, s1, 0), P(R, c1, s1, L), 1);
    tri(P(r, c0, s0, 0), P(r, c1, s1, 0), P(R, c1, s1, 0), 2); tri(P(r, c0, s0, 0), P(R, c1, s1, 0), P(R, c0, s0, 0), 2);
    tri(P(r, c0, s0, L), P(R, c1, s1, L), P(r, c1, s1, L), 3); tri(P(r, c0, s0, L), P(R, c0, s0, L), P(R, c1, s1, L), 3);
  }
  const tris = new Float64Array(t), face = new Int32Array(f), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < tris.length; i++) { lo[i % 3] = Math.min(lo[i % 3], tris[i]); hi[i % 3] = Math.max(hi[i % 3], tris[i]); }
  const size = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  const end = (z: number, fc: number) => lidAt(tris, face, fc, turn([(r + R) / 2, 0, z]), size) as LidLoop;
  return { tris, lo, hi, bottom: end(0, 2), top: end(L, 3) };
}
/** A closed cylinder (mm) of radius r from z0 to z1 (a porous plug). */
function cyl(r: number, z0: number, z1: number, n = 48): Float64Array {
  const t: number[] = [];
  for (let i = 0; i < n; i++) {
    const a0 = 2 * Math.PI * i / n, a1 = 2 * Math.PI * (i + 1) / n, p0 = [r * Math.cos(a0), r * Math.sin(a0)], p1 = [r * Math.cos(a1), r * Math.sin(a1)];
    t.push(...p0, z0, ...p1, z1, ...p1, z0, ...p0, z0, ...p0, z1, ...p1, z1, 0, 0, z0, ...p1, z0, ...p0, z0, 0, 0, z1, ...p0, z1, ...p1, z1);
  }
  return new Float64Array(t);
}
function hollow(S: number, W = 10) {
  const outer = boxTris([-W, -W, -W], [S + W, S + W, S + W]), inner = boxTris([0, 0, 0], [S, S, S]);
  const inv = new Float64Array(inner.length);
  for (let t = 0; t < inner.length / 9; t++) for (let v = 0; v < 3; v++) for (let q = 0; q < 3; q++) inv[9 * t + 3 * v + q] = inner[9 * t + 3 * [0, 2, 1][v] + q];
  const tris = new Float64Array(outer.length + inv.length); tris.set(outer); tris.set(inv, outer.length);
  return { tris, lo: [-W, -W, -W], hi: [S + W, S + W, S + W] };
}

type Case = { tris: Float64Array; lo: number[]; hi: number[]; lids: LidLoop[]; opt: RegionAnyOptions };
const run = { wallLevel: 1, k: 6 };
const CASES: Record<string, () => Case> = {
  tube: () => { const g = tube(6, 10, 80); return { ...g, lids: [g.bottom, g.top], opt: { cells: 4, ...run } }; },
  tubeFine: () => { const g = tube(6, 10, 80); return { ...g, lids: [g.bottom, g.top], opt: { cells: 8, ...run } }; },
  tilted: () => { const g = tube(6, 10, 60, 48, [0.4, 0.3]); return { ...g, lids: [g.bottom, g.top], opt: { cells: 6, ...run } }; },
  leak: () => { const g = tube(6, 10, 60); return { ...g, lids: [g.top], opt: { cells: 4, ...run } }; },
  level2: () => { const g = tube(6, 10, 40); return { ...g, lids: [g.bottom, g.top], opt: { cells: 4, wallLevel: 2, k: 8 } }; },
  porous: () => { const g = tube(6, 10, 80); return { ...g, lids: [g.bottom, g.top], opt: { cells: 4, ...run, porous: [cyl(7, 30, 50)] } }; },
  // a rectangular lid (6.5 × 8 half sides over the round bore): its plate is the outline grown all round
  rect: () => {
    const g = tube(6, 10, 80), pts = new Float64Array([-6.5, -8, 80, 6.5, -8, 80, 6.5, 8, 80, -6.5, 8, 80]);
    return { ...g, lids: [g.bottom, { o: [0, 0, 80], n: [0, 0, 1], r: Math.hypot(6.5, 8), area: 208, pts }], opt: { h: 3e-3, ...run } };
  },
  enclosure: () => { const b = hollow(40); return { ...b, lids: [], opt: { h: 4e-3, ...run, seeds: [[20, 20, 20]] } }; },
  seedFace: () => { const b = hollow(40); return { ...b, lids: [], opt: { h: 4e-3, ...run, seeds: [[20, 20, 0, 0, 0, 1]] } }; },
};
if (process.env.BIG) CASES.big = () => { const g = tube(6, 10, 400); return { ...g, lids: [g.bottom, g.top], opt: { cells: Number(process.env.BIG), ...run } }; };

function same(name: string, a: unknown, b: unknown): string | null {
  if (ArrayBuffer.isView(a) || ArrayBuffer.isView(b)) {
    const x = a as ArrayLike<number>, y = b as ArrayLike<number>;
    if (!x || !y) return `${name}: ${x ? "only page" : "only app"}`;
    if (x.length !== y.length) return `${name}: length ${x.length} against ${y.length}`;
    for (let i = 0; i < x.length; i++) if (!Object.is(x[i], y[i])) return `${name}[${i}]: ${x[i]} against ${y[i]}`;
    return null;
  }
  return JSON.stringify(a) === JSON.stringify(b) ? null : `${name}: ${JSON.stringify(a)} against ${JSON.stringify(b)}`;
}
function compare(p: FlowRegion, n: FlowRegion): string[] {
  const out: string[] = [];
  const m = p.mesh as unknown as Record<string, unknown>, q = n.mesh as unknown as Record<string, unknown>;
  for (const k of Object.keys(m)) {
    if (k === "index") continue;
    const e = same(`mesh.${k}`, m[k], q[k]); if (e) out.push(e);
  }
  const ip = p.mesh.index, iq = n.mesh.index;
  if (ip.size !== iq.size) out.push(`index size ${ip.size} against ${iq.size}`);
  else for (const [k, v] of ip) if (iq.get(k) !== v) { out.push(`index ${k}: ${v} against ${iq.get(k)}`); break; }
  for (const k of ["volume", "lidArea", "lidCentre", "leak", "pockets", "pocketVolume", "alone"] as const) { const e = same(k, p[k], n[k]); if (e) out.push(e); }
  (p.porous ?? []).forEach((a, i) => { const e = same(`porous${i}`, a, n.porous?.[i]); if (e) out.push(e); });
  if ((p.porous?.length ?? 0) !== (n.porous?.length ?? 0)) out.push("porous count");
  return out;
}

const only = process.env.ONLY?.split(",");
let bad = 0;
for (const [name, make] of Object.entries(CASES)) {
  if (only && !only.includes(name)) continue;
  const c = make(), h = regionCell(c.lo, c.hi, c.lids, c.opt);
  const nopage = process.env.NOPAGE === "1";
  let t = performance.now();
  const page = nopage ? null : modelRegion(c.tris, c.lo, c.hi, c.lids, { ...c.opt, h });
  const tp = performance.now() - t;
  const parts = regionParts(c.tris, c.lo, c.hi, c.lids, h, c.opt);
  const req = join(dir, `${name}.in`), res = join(dir, `${name}.out`);
  writeFileSync(req, Buffer.concat(parts.map(p => Buffer.from(p.buffer, p.byteOffset, p.byteLength))));
  t = performance.now();
  execFileSync(bin, [req, res], { stdio: ["ignore", "ignore", "inherit"] });
  const tn = performance.now() - t;
  const app = readRegion(new Uint8Array(readFileSync(res)));
  if (!page) { console.log(`${name}: ${app.mesh.nc} cells, app ${(tn / 1000).toFixed(2)} s (page not run)`); continue; }
  const diff = compare(page, app);
  console.log(`${name}: ${page.mesh.nc} cells, page ${(tp / 1000).toFixed(2)} s, app ${(tn / 1000).toFixed(2)} s, ${diff.length ? "DIFFERENT" : "same bit for bit"}`);
  for (const d of diff.slice(0, 8)) console.log(`  ${d}`);
  if (diff.length) bad++;
}
if (bad) { console.log(`${bad} case(s) differ`); process.exit(1); }
