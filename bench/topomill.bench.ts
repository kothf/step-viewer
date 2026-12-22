// FR-TOP-016: pockets for milling on the 100 × 40 × 10 plate (held at one end, 1 kN across at the other, tool along
// the thickness). The plate is optimised once (kept in a file), then the pockets are made for each cutter radius and
// the plate with those pockets is rated on the same grid: its compliance against the optimiser's.
// node bench/run.mjs bench/topomill.bench.ts <budget> <radius,radius…> [target] [folder for pictures and the kept answer]
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { MeshBody } from "../src/sim/body";
import { boxTris } from "../src/flow/cases";
import { MILL_KEPT, voxelise } from "../src/topo/voxel";
import { optimise } from "../src/topo/simp";
import { VoxelSolver } from "../src/topo/core";
import { millPockets, type MillLoop, type P2 } from "../src/topo/mill";

const [budget = "20000", radii = "3", targetT = "0.35", dir = "/tmp"] = process.argv.slice(2);
const target = Number(targetT);
const lo = [0, 0, 0], hi = [100, 40, 10], all = boxTris(lo, hi);
const face = (a: number, s: number) => { const v = s ? hi[a] : lo[a], o: number[] = []; for (let t = 0; t < all.length; t += 9) if ([0, 3, 6].every(q => Math.abs(all[t + q + a] - v) < 1e-12)) o.push(...all.slice(t, t + 9)); return Float64Array.from(o); };
const v = voxelise(new MeshBody(all), { fixed: [{ tris: face(0, 0) }], loads: [{ tris: face(0, 1), force: [0, -1000, 0] }], problems: [], supportIds: ["s"] }, 210000, 0.3, Number(budget), undefined, [], { wall: MILL_KEPT });
const p = v.problem!, g = v.grid, ne = p.kind.length;
const kept = `${dir}/topomill-${budget}-${target}.bin`;
let x: Float32Array, c0 = 0, cFull = 0;
if (existsSync(kept)) {
  const b = readFileSync(kept), f = new Float32Array(b.buffer, b.byteOffset, ne + 2);
  x = f.slice(0, ne); c0 = f[ne]; cFull = f[ne + 1];
} else {
  const t = performance.now(), r = optimise(p, { target, maxIt: 200, settle: 0.002, project: 8, along: 2 });
  x = r.x; c0 = r.c; cFull = r.cFull;
  const f = new Float32Array(ne + 2); f.set(x); f[ne] = c0; f[ne + 1] = cFull;
  writeFileSync(kept, Buffer.from(f.buffer));
  console.log(`optimised in ${((performance.now() - t) / 1000).toFixed(0)} s: ${r.steps.length} steps, kept ${r.vol.toFixed(3)}`);
}
console.log(`grid ${g.nx} × ${g.ny} × ${g.nz}, h ${g.h.toFixed(2)}; compliance ${c0.toFixed(1)}, whole plate ${cFull.toFixed(1)} (× ${(c0 / cFull).toFixed(2)})`);

/** The loops as polygons (arcs in 8 pieces). */
const polys = (loops: MillLoop[]) => loops.map(l => {
  const o: P2[] = [];
  for (const s of l.segs) {
    if (s.t === "line") { o.push(s.a); continue; }
    const a0 = Math.atan2(s.a[1] - s.c[1], s.a[0] - s.c[0]);
    let a1 = Math.atan2(s.b[1] - s.c[1], s.b[0] - s.c[0]);
    if (s.ccw && a1 < a0) a1 += 2 * Math.PI;
    if (!s.ccw && a1 > a0) a1 -= 2 * Math.PI;
    for (let q = 0; q < 8; q++) { const a = a0 + (a1 - a0) * q / 8; o.push([s.c[0] + s.r * Math.cos(a), s.c[1] + s.r * Math.sin(a)]); }
  }
  return o;
});
const cutAt = (ps: P2[][], px: number, py: number) => {
  let n = 0;
  for (const q of ps) for (let i = 0, j = q.length - 1; i < q.length; j = i++) {
    const a = q[i], b = q[j];
    if ((a[1] > py) !== (b[1] > py) && px < a[0] + (b[0] - a[0]) * (py - a[1]) / (b[1] - a[1])) n++;
  }
  return n & 1;
};

const solver = new VoxelSolver(p.nx, p.ny, p.nz, p.h, p.nu, p.held), u = new Float64Array(p.f.length), E = new Float64Array(ne);
// FINE=1: the same plate on a grid twice finer, where thin members no longer read too stiff.
const fine = process.env.FINE ? voxelise(new MeshBody(all), { fixed: [{ tris: face(0, 0) }], loads: [{ tris: face(0, 1), force: [0, -1000, 0] }], problems: [], supportIds: ["s"] }, 210000, 0.3, Number(budget) * 8) : null;
const rateFine = (ps: P2[][] | null) => {
  const q = fine!.problem!, gf = fine!.grid, Ef = new Float64Array(q.kind.length), uf = new Float64Array(q.f.length);
  for (let j = 0; j < gf.ny; j++) for (let i = 0; i < gf.nx; i++) {
    let s = 1;
    if (ps) { s = 0; for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) s += 1 - cutAt(ps, gf.o[0] + (i + (a + 0.5) / 2) * gf.h, gf.o[1] + (j + (b + 0.5) / 2) * gf.h); s /= 4; }
    for (let k = 0; k < gf.nz; k++) { const e = i + gf.nx * (j + gf.ny * k); Ef[e] = q.kind[e] ? q.E0 * Math.max(1e-9, s) : 0; }
  }
  const sf = new VoxelSolver(q.nx, q.ny, q.nz, q.h, q.nu, q.held);
  sf.setE(Ef); sf.solve(q.f, uf, 1e-5);
  let c = 0;
  for (let d = 0; d < uf.length; d++) c += q.f[d] * uf[d];
  return c;
};
const fineFull = fine ? rateFine(null) : 0;
if (fine) console.log(`fine grid ${fine.grid.nx} × ${fine.grid.ny} × ${fine.grid.nz}: whole plate ${fineFull.toFixed(1)}`);
for (const rt of radii.split(",")) {
  const R = Number(rt), t = performance.now(), m = millPockets(g, x, p.kind, { along: 2, radius: R, target });
  const ms = performance.now() - t, ps = polys(m.loops);
  // Share of each column left by the pockets (3 × 3 points), as the stiffness of its cells.
  let left = 0, n = 0;
  for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
    let s = 0;
    for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) s += 1 - cutAt(ps, g.o[0] + (i + (a + 0.5) / 3) * g.h, g.o[1] + (j + (b + 0.5) / 3) * g.h);
    s /= 9;
    for (let k = 0; k < g.nz; k++) { const e = i + g.nx * (j + g.ny * k); E[e] = p.kind[e] ? p.E0 * Math.max(1e-9, s) : 0; if (p.kind[e]) { left += s; n++; } }
  }
  solver.setE(E);
  u.fill(0);
  solver.solve(p.f, u, 1e-5);
  let c = 0;
  for (let d = 0; d < u.length; d++) c += p.f[d] * u[d];
  console.log(`R ${R}: ${m.pockets} pockets, ${m.loops.length} loops, threshold ${m.iso}, kept ${m.share.toFixed(3)} (drawn ${(left / n).toFixed(3)}), apart ${m.apart}, compliance ${c.toFixed(1)} = × ${(c / c0).toFixed(2)} of the optimiser's, × ${(c / cFull).toFixed(2)} of the whole plate; ${ms.toFixed(0)} ms`);
  if (fine) { const cf = rateFine(ps); console.log(`  fine grid: compliance ${cf.toFixed(1)} = × ${(cf / fineFull).toFixed(2)} of the whole plate`); }
  // Picture: 8 points per mm, the optimiser's densities above, the plate with its pockets below.
  const S = 8, W = Math.round((hi[0] - lo[0]) * S), H = Math.round((hi[1] - lo[1]) * S), img = Buffer.alloc(W * (2 * H + 8), 255);
  for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) {
    const px = lo[0] + (xx + 0.5) / S, py = hi[1] - (y + 0.5) / S;
    const i = Math.min(g.nx - 1, Math.floor((px - g.o[0]) / g.h)), j = Math.min(g.ny - 1, Math.floor((py - g.o[1]) / g.h));
    img[y * W + xx] = Math.round(255 * (1 - x[i + g.nx * j]));
    img[(y + H + 8) * W + xx] = cutAt(ps, px, py) ? 255 : 70;
  }
  writeFileSync(`${dir}/topomill-R${R}.pgm`, Buffer.concat([Buffer.from(`P5\n${W} ${2 * H + 8}\n255\n`), img]));
}
