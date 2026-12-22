// Topology optimisation (docs/FRS-topology.md FR-TOP-003..008): one run from a part's triangles and its study's
// supports and loads. Pure, so the worker, the benches and the tests run the same code.
import { MeshBody } from "../sim/body";
import type { StudyProblem } from "../sim/run";
import { optimise, type TopoStep } from "./simp";
import { MILL_KEPT, voxelise, type TopoProblemItem, type VoxelGrid } from "./voxel";
import { TOPO_MAX_IT, TOPO_PROJECT, TOPO_SETTLE } from "./study";

export interface TopoInput {
  /** The part's triangles, mm. */
  tris: Float64Array;
  problem: StudyProblem;
  /** Which study item each load is (supports come in `problem.supportIds`). */
  loadIds: string[];
  /** Faces kept solid: triangles per item. */
  keep: Float64Array[];
  /** MPa. */
  E: number;
  nu: number;
  /** Live elements wanted. */
  budget: number;
  target: number;
  /** Milling: every column of cells along this axis is kept or cut as one. */
  along?: 0 | 1 | 2 | (0 | 1 | 2)[];
  maxIt?: number;
  settle?: number;
  /** Sharpness of the answer (0 = as filtered). */
  project?: number;
}

export interface TopoShape {
  grid: VoxelGrid;
  /** Per element: 0 outside, 1 design, 2 kept. */
  kind: Uint8Array;
  /** Filtered density per element. */
  x: Float32Array;
}

export interface TopoOutcome extends TopoShape {
  steps: TopoStep[];
  /** Compliance of the whole part and of the result on the same grid (N·mm). */
  cFull: number;
  c: number;
  /** Share of the part's elements kept (filtered densities). */
  vol: number;
  converged: boolean;
  live: number;
  kept: number;
  /** Several tool axes: one field per axis, in the order of the axes. */
  fields?: Float32Array[];
}

export type TopoRun = { problems: TopoProblemItem[] } | { outcome: TopoOutcome };

/** Runs the optimiser; `onStep` gets each step and, at most every `every` ms, the densities so far. */
export function runTopo(inp: TopoInput, onStep?: (st: TopoStep, shape: TopoShape | null) => boolean | void, every = 1000, now = () => performance.now()): TopoRun {
  const body = new MeshBody(inp.tris);
  const v = voxelise(body, inp.problem, inp.E, inp.nu, inp.budget, { supports: inp.problem.supportIds, loads: inp.loadIds }, inp.keep, { target: inp.target, ...(inp.along !== undefined ? { wall: MILL_KEPT } : {}) });
  if (!v.problem) return { problems: v.problems };
  const p = v.problem;
  let kept = 0, design = 0;
  for (let e = 0; e < p.kind.length; e++) { if (p.kind[e] === 2) kept++; else if (p.kind[e] === 1) design++; }
  if (design === 0 || kept >= inp.target * (kept + design)) return { problems: [{ code: "E-TOP-KEEP" }] };
  let last = now();
  const r = optimise(p, { target: inp.target, maxIt: inp.maxIt ?? TOPO_MAX_IT, settle: inp.settle ?? TOPO_SETTLE, project: inp.project ?? TOPO_PROJECT, along: inp.along }, (st, x) => {
    const t = now();
    let shape: TopoShape | null = null;
    if (t - last >= every) { last = t; shape = { grid: v.grid, kind: p.kind, x: x.slice() }; }
    return onStep?.(st, shape);
  });
  return { outcome: { grid: v.grid, kind: p.kind, x: r.x, steps: r.steps, cFull: r.cFull, c: r.c, vol: r.vol, converged: r.converged, live: v.live, kept: v.kept, ...(r.fields ? { fields: r.fields } : {}) } };
}
