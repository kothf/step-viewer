// Flow analysis: the solver's own worker. It finds the fluid region of a study (FR-FSTU-011/012) and runs the
// spike's benchmark cases (docs/FRS-flow.md, AT-FL0-3) so they can be timed in the browser.
import { startHelpers } from "../sim/helpers";
import { threadStats } from "../sim/threads";
import { pipeProblem } from "./cases";
import { solveFlow } from "./solve";
import { modelRegion } from "./region";
import type { LidLoop } from "./lids";
import { runFlow, type FlowProgress, type FlowRunInput, type FlowRunResult } from "./run";
import { teamStats } from "./team";

/** The fluid region of a model (triangles and box in mm) closed by lids; `h` = root cell size in m. */
export interface RegionRequest { id: number; type: "region"; tris: Float64Array; lo: number[]; hi: number[]; lids: LidLoop[]; h: number }
/**
 * `volume` m³, `lidArea` m² per lid, `leak` = points (mm) from a lid to the outside when the region is not closed,
 * `cells` = 5 numbers per fluid cell (centre mm, size mm, fluid share), for drawing the region.
 */
export interface RegionReply { id: number; region: { volume: number; lidArea: number[]; leak: Float32Array | null; pockets: number; pocketVolume: number; n: number; h: number; cells: Float32Array; ms: number } }

/** One solve of a study (`runFlow`); progress comes back at most ten times a second. */
export interface SolveRequest { id: number; type: "solve"; input: FlowRunInput }
export interface SolveProgress { id: number; progress: FlowProgress }
export interface SolveReply { id: number; result: FlowRunResult; threads: number }

export type FlowRequest =
  | RegionRequest
  | SolveRequest
  | { id: number; type: "threads"; n: number }
  | { id: number; type: "pipe"; re: number; nr: number; len: number; stretch: number; iterations: number; tol: number };
export type FlowReply =
  | RegionReply
  | SolveProgress
  | SolveReply
  | { id: number; grid: { cells: number; faces: number; ms: number } }
  | { id: number; iteration: number; ms: number; u: number; mass: number }
  | { id: number; done: true; ms: number; converged: boolean; threads: ReturnType<typeof threadStats>; team: ReturnType<typeof teamStats> }
  | { id: number; error: string };

let ready: Promise<void> = Promise.resolve();
const post = (m: FlowReply) => (self as DedicatedWorkerGlobalScope).postMessage(m);

self.onmessage = async (e: MessageEvent<FlowRequest>) => {
  const r = e.data;
  try {
    if (r.type === "threads") { ready = startHelpers(r.n); return; }
    if (r.type === "region") {
      const t0 = performance.now();
      const g = modelRegion(r.tris, r.lo, r.hi, r.lids, { h: r.h, wallLevel: 1, k: 6 }), m = g.mesh;
      const cells = new Float32Array(m.nc * 5);
      for (let c = 0; c < m.nc; c++) { cells[5 * c] = m.cx[3 * c] * 1e3; cells[5 * c + 1] = m.cx[3 * c + 1] * 1e3; cells[5 * c + 2] = m.cx[3 * c + 2] * 1e3; cells[5 * c + 3] = m.cs[3 * c] * 1e3; cells[5 * c + 4] = m.share[c]; }
      const leak = g.leak ? Float32Array.from(g.leak, v => v * 1e3) : null;
      (self as DedicatedWorkerGlobalScope).postMessage({ id: r.id, region: { volume: g.volume, lidArea: g.lidArea, leak, pockets: g.pockets, pocketVolume: g.pocketVolume, n: m.nc, h: r.h, cells, ms: performance.now() - t0 } } satisfies RegionReply, [cells.buffer]);
      return;
    }
    await ready;
    if (r.type === "solve") {
      let last = 0;
      const result = runFlow(r.input, p => {
        const now = performance.now();
        if (p.stage === "grid" || now - last >= 100) { last = now; post({ id: r.id, progress: p }); }
      });
      post({ id: r.id, result, threads: threadStats().helpers + 1 });
      return;
    }
    const t0 = performance.now();
    const { pb } = pipeProblem(r.re, r.nr, 0, r.len, r.stretch);
    let last = performance.now();
    post({ id: r.id, grid: { cells: pb.mesh.nc, faces: pb.mesh.nf, ms: last - t0 } });
    const res = solveFlow(pb, { iterations: r.iterations, tol: r.tol, alphaU: 0.8, onIteration: (it, q) => { const n = performance.now(); post({ id: r.id, iteration: it, ms: n - last, u: q.u, mass: q.mass }); last = n; } });
    post({ id: r.id, done: true, ms: performance.now() - t0, converged: res.converged, threads: threadStats(), team: teamStats() });
  } catch (err) {
    post({ id: r.id, error: err instanceof Error ? err.message : String(err) });
  }
};
