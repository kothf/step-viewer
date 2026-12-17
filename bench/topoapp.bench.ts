// Time of a topology run at the app's grid sizes (docs/FRS-topology.md R4/R5): a 100 × 20 × 20 beam,
// fixed at one end, loaded at the other. node bench/run.mjs bench/topoapp.bench.ts <budget> [target] [maxIt]
import { MeshBody } from "../src/sim/body";
import { boxTris } from "../src/flow/cases";
import { voxelise } from "../src/topo/voxel";
import { optimise } from "../src/topo/simp";
import { isoSurface, meshVolume } from "../src/topo/iso";

const [budget = "8000", target = "0.4", maxIt = "200"] = process.argv.slice(2);
const lo = [0, 0, 0], hi = [100, 20, 20], all = boxTris(lo, hi);
const face = (a: number, s: number) => { const v = s ? hi[a] : lo[a], o: number[] = []; for (let t = 0; t < all.length; t += 9) if ([0, 3, 6].every(q => Math.abs(all[t + q + a] - v) < 1e-12)) o.push(...all.slice(t, t + 9)); return Float64Array.from(o); };
const t0 = performance.now();
const v = voxelise(new MeshBody(all), { fixed: [{ tris: face(0, 0) }], loads: [{ tris: face(0, 1), force: [0, -1000, 0] }], problems: [], supportIds: ["s"] }, 210000, 0.3, Number(budget));
const t1 = performance.now();
let last = t1;
const r = optimise(v.problem!, { target: Number(target), maxIt: Number(maxIt), settle: Number(process.env.SETTLE ?? 0) || undefined }, st => { const now = performance.now(); if (st.it <= 2 || st.it % 25 === 0) console.log(`it ${st.it} c ${st.c.toFixed(3)} vol ${st.vol.toFixed(3)} ch ${st.change.toFixed(3)} cg ${st.cg} ${(now - last).toFixed(0)} ms`); last = now; });
const t2 = performance.now();
const iso = isoSurface(v.grid, r.x, v.problem!.kind);
console.log(`live ${v.live} (${v.grid.nx}×${v.grid.ny}×${v.grid.nz}, h ${v.grid.h.toFixed(2)}), voxel ${(t1 - t0).toFixed(0)} ms, ${r.steps.length} its ${((t2 - t1) / 1000).toFixed(1)} s (${((t2 - t1) / r.steps.length).toFixed(0)} ms/it), c/cFull ${(r.c / r.cFull).toFixed(3)}, vol ${r.vol.toFixed(3)}, iso ${iso.length / 9} tris vol ${meshVolume(iso).toFixed(0)} in ${(performance.now() - t2).toFixed(0)} ms`);
