// Analysis benchmarks run in the analysis worker from the page (debug handle `__sv.simBench`), to time the solvers in
// the browser engine the app runs in (Chrome, or WebKit in the desktop app). Not part of the app's UI.
// "static": a 100 × 20 × 10 mm steel cantilever held at one end with a force at the other; "thermal": a board with
// five parts made of boxes, film and radiation on every open face (bench/thbox.bench.ts in node).
import SimWorker from "./sim.worker?worker";
import type { SimReply } from "./sim.worker";
import { threadsFor } from "./client";
import { studyProblem, type RunInput, type ThermalSetup } from "./run";
import { newStudy } from "./types";

export interface SimBenchOptions { kind?: "static" | "thermal"; passes?: number; threads?: number; cells?: number; native?: boolean | null }

type Box = [number, number, number, number, number, number];
function boxTris([x, y, z, dx, dy, dz]: Box): number[] {
  const p = (i: number) => [x + (i & 1 ? dx : 0), y + (i & 2 ? dy : 0), z + (i & 4 ? dz : 0)];
  const quads = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
  return quads.flatMap(([a, b, c, d]) => [...p(a), ...p(b), ...p(c), ...p(a), ...p(c), ...p(d)]);
}
const boxOf = (tris: number[]) => {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < tris.length; i++) { lo[i % 3] = Math.min(lo[i % 3], tris[i]); hi[i % 3] = Math.max(hi[i % 3], tris[i]); }
  return { lo, hi };
};

function staticInput(o: SimBenchOptions): RunInput {
  // faces of the box in the order of `boxTris`: z0, z1, y0, y1, x0, x1, two triangles each
  const tris = boxTris([0, 0, 0, 100, 20, 10]), names = ["z0", "z1", "y0", "y1", "x0", "x1"];
  const body = { tris: Float64Array.from(tris), face: Int32Array.from({ length: 12 }, (_, i) => i >> 1), names, ...boxOf(tris) };
  const st = newStudy([], "static");
  st.supports.push({ id: "s1", type: "fixed", faces: [{ name: "x0" }] } as never);
  st.loads.push({ id: "l1", type: "force", faces: [{ name: "x1" }], comp: [{ v: 0 }, { v: 0 }, { v: -100 }] } as never);
  return { body, mat: { name: "Steel", E: 210000, nu: 0.3, rho: 7.85e-9 }, problem: studyProblem(st, body as never), passes: o.passes ?? 5, energyTol: 0,
    pos: new Float32Array(3), nrm: new Float32Array(3), cells: o.cells ?? 60 } as unknown as RunInput;
}

function thermalInput(o: SimBenchOptions): RunInput {
  const bodies: { box: Box; k: number; power?: number }[] = [
    { box: [0, 0, 0, 100, 80, 1.6], k: 0.8 }, { box: [15, 15, 1.6, 14, 14, 2], k: 20, power: 2 }, { box: [60, 15, 1.6, 10, 15, 3], k: 50, power: 1.5 },
    { box: [20, 55, 1.6, 12, 6, 1], k: 2, power: 0.5 }, { box: [52, 48, 1.6, 20, 20, 2], k: 1, power: 1.2 }, { box: [82, 60, 1.6, 12, 12, 6], k: 5, power: 0.8 },
  ];
  const soups = bodies.map(b => Float64Array.from(boxTris(b.box))), all = Float64Array.from(soups.flatMap(s => [...s]));
  const setup = {
    sinks: [{ tris: all, h: 8e-6, ambient: 25, free: true }, { tris: all, emissivity: 0.9, ambient: 25, free: true }], sinkIds: ["s0", "s1"], problems: [],
    sources: bodies.flatMap((b, i) => (b.power ? [{ power: b.power, doms: [i] }] : [])),
  } as unknown as ThermalSetup;
  const mat = { E: 1, nu: 0.3, rho: 0 };
  return { body: { tris: all, face: new Int32Array(all.length / 9), names: [""], ...boxOf([...all]) }, mat, regions: soups.map(tris => ({ tris, mat })),
    problem: {}, passes: o.passes ?? 4, ...(o.cells ? { cells: o.cells } : {}), energyTol: 0, pos: new Float32Array(3), nrm: new Float32Array(3),
    thermal: { k: bodies[0].k / 1000, ks: bodies.map(b => b.k / 1000), setup, gap: 0.1 } } as unknown as RunInput;
}

/** Solves the case in a fresh analysis worker; resolves with the time of each pass (ms) and the worker's thread counts. */
export function simBench(o: SimBenchOptions = {}): Promise<{ passes: { ms: number; dofs: number; energy?: number; max?: number }[]; total: number; threads: unknown; stages?: Record<string, number> }> {
  return new Promise((resolve, reject) => {
    const w = new SimWorker(), kind = o.kind ?? "static", input = kind === "thermal" ? thermalInput(o) : staticInput(o);
    const passes: { ms: number; dofs: number; energy?: number; max?: number }[] = [];
    let t0 = 0, start = 0, stage = "", ts = 0;
    const stages: Record<string, number> = {};
    const note = (t: number, next: string) => { if (stage) stages[stage] = Math.round((stages[stage] ?? 0) + t - ts); stage = next; ts = t; };
    w.onmessage = (e: MessageEvent<SimReply>) => {
      const d = e.data, t = performance.now();
      if ("progress" in d) { if (d.progress.stage !== stage) note(t, d.progress.stage); }
      else if ("pass" in d) { passes.push({ ms: Math.round(t - t0), dofs: d.pass.dofs, energy: d.pass.energy, max: d.pass.thermal?.max }); t0 = t; }
      else if ("done" in d) { w.terminate(); note(t, ""); resolve({ passes, total: Math.round(t - start), threads: d.threads, stages }); }
      else if ("error" in d) { w.terminate(); reject(new Error(d.error)); }
    };
    w.onerror = e => { w.terminate(); reject(new Error(e.message)); };
    w.postMessage({ id: 0, type: "threads", n: o.threads ?? threadsFor(navigator.hardwareConcurrency || 1), native: o.native });
    t0 = start = performance.now();
    w.postMessage({ id: 1, type: kind, input });
  });
}
