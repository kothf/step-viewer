// Flow analysis: the solver's own worker. For now it runs the spike's benchmark cases (docs/FRS-flow.md, AT-FL0-3)
// so they can be timed in the browser; studies come with FL1.
import { startHelpers } from "../sim/helpers";
import { threadStats } from "../sim/threads";
import { pipeProblem } from "./cases";
import { solveFlow } from "./solve";
import { teamStats } from "./team";

export type FlowRequest =
  | { id: number; type: "threads"; n: number }
  | { id: number; type: "pipe"; re: number; nr: number; len: number; stretch: number; iterations: number; tol: number };
export type FlowReply =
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
    await ready;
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
