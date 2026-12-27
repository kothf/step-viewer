// Flow analysis: the solver's own worker. It finds the fluid region of a study (FR-FSTU-011/012) and runs the
// spike's benchmark cases (docs/FRS-flow.md, AT-FL0-3) so they can be timed in the browser.
import { startHelpers } from "../sim/helpers";
import { threadStats } from "../sim/threads";
import { setNative } from "../sim/nativechol";
import { pipeProblem } from "./cases";
import { solveFlow } from "./solve";
import { type CardNote, modelRegionAny, nativeFlows, setCard, solveFlowAny, takeCard } from "./native";
import { airSeeds, solidOf, wetTriangles } from "./region";
import type { LidLoop } from "./lids";
import { runFlow, type FlowProgress, type FlowRunInput, type FlowRunResult } from "./run";
import { teamStats } from "./team";
import { particlePaths, type ParticleSpec } from "./particles";
import { runTunnel, type TunnelInput, type TunnelResult } from "./tunnel";
import { packFlow, unpackFlow, type FlowSaved } from "./save";
import { fieldOf, filmValues, modelBox, planeSlice, streamlines, surfaceValues, turnIn, turnOut, type FlowField, type FlowSolution } from "./plots";

/** The fluid region of a model (triangles and box in mm) closed by lids; `h` = root cell size in m. */
export interface RegionRequest { id: number; type: "region"; tris: Float64Array; lo: number[]; hi: number[]; lids: LidLoop[]; h: number; /** Each body's own triangles when there are several (an assembly): solid = inside any. */ parts?: Float64Array[]; /** Points in the air of a closed enclosure (mm; with the way into the air: 6 numbers). */ seeds?: number[][]; /** A click in a closed enclosure (mm: the point, then the view direction): the worker finds the air it means (`airSeeds`). */ click?: number[] }
/**
 * `volume` m³, `lidArea` m² per lid, `leak` = points (mm) from a lid to the outside when the region is not closed,
 * `cells` = 5 numbers per fluid cell (centre mm, size mm, fluid share), for drawing the region.
 */
export interface RegionReply { id: number; region: { volume: number; lidArea: number[]; leak: Float32Array | null; pockets: number; pocketVolume: number; alone: number[]; n: number; h: number; cells: Float32Array; wet: Uint8Array; ms: number; /** The point in the air the click found (mm), for the solve. */ seed?: number[] } }

/** One solve of a study (`runFlow`); progress comes back at most ten times a second. */
export type SolveRequest = ({ id: number; type: "solve"; input: FlowRunInput } | { id: number; type: "tunnel"; input: TunnelInput }) & { /** Run on the graphics card when the desktop app can. */ card?: boolean };
export interface SolveProgress { id: number; progress: FlowProgress }
/** `box` = the fluid cells' box in mm (where a cut plane can go), `range` = highest speed and the pressures' range (the plots' scale). */
export interface SolveReply { id: number; result: FlowRunResult | TunnelResult; threads: number; /** Only when the card was asked for and the app's solver ran. */ card?: CardNote; box: { lo: number[]; hi: number[] }; range: { v: number; pmin: number; pmax: number; tmin?: number; tmax?: number; /** Over every kept picture of a run stepped in time. */ frames?: { v: number; pmin: number; pmax: number } } }

/**
 * Plots of the solve `of` (the worker keeps the last one's fields): a cut plane square to `axis` at `at` mm, or
 * streamlines from `seeds` (mm, 3 per seed).
 */
export interface SliceRequest { id: number; type: "slice"; of: number; /** A kept picture of a run stepped in time (absent = the end). */ frame?: number; axis: number; at: number; n?: number; /** Only this stretch along the two other axes, mm. */ win?: { lo: [number, number]; hi: [number, number] } }
export interface StreamRequest { id: number; type: "streams"; of: number; frame?: number; seeds: Float32Array; /** Lines end where they leave this box, mm. */ within?: { lo: number[]; hi: number[] } }
/** Lengths in mm; speeds m/s, pressures Pa. `box` = the fluid cells' box. */
/** Pressure and wall shear at points of the model's surface (mm, unit normals out of the solid). */
export interface SurfaceRequest { id: number; type: "surface"; of: number; frame?: number; pos: Float32Array; nrm: Float32Array; /** false: no mirror image below the fluid box, and a point takes only a cell whose fluid lies in front of it (loads, internal flow). */ mirror?: boolean }
export interface SurfaceReply { id: number; surface: { p: Float32Array; tau: Float32Array; yp: Float32Array; bl?: Float32Array; pmin: number; pmax: number; tmax: number; ypmax: number; n: number } }
/** Film coefficients (W/(m²·K)) and air temperatures (°C) at points of the model's surface, mm (FR-FCPL-001). */
export interface FilmsRequest { id: number; type: "films"; of: number; pos: Float32Array; nrm: Float32Array; /** Area each point stands for, mm², and the thermal study's wall temperature there, °C: the films keep each wall cell's heat. */ area?: Float32Array; tw?: Float32Array }
export interface FilmsReply { id: number; films: { h: Float32Array; t: Float32Array; n: number } }
export interface SliceReply { id: number; slice: { axis: number; at: number; lo: [number, number]; hi: [number, number]; na: number; nb: number; speed: Float32Array; p: Float32Array; va: Float32Array; vb: Float32Array; vmax: number; pmin: number; pmax: number; n: number; t?: Float32Array; tmin?: number; tmax?: number } }
/** Particle paths (FR-FRES-015): seeds mm, spec SI; `exits` = box faces (patch 0..5) particles leave through, the rest are walls. */
export interface ParticleRequest { id: number; type: "particles"; of: number; frame?: number; seeds: Float32Array; spec: ParticleSpec; exits?: number[]; within?: { lo: number[]; hi: number[] }; start?: "fluid" | "rest" }
export interface ParticleReply { id: number; particles: { pts: Float32Array; t: Float32Array; counts: Int32Array; fate: Uint8Array; exit: Int16Array; time: Float32Array; bounces: Int32Array; end: Float32Array; vmax: number; tau: number; stokes: number; lost: number } }
/** The solve's fields as the model's file keeps them (`save.ts`); null when they are too large. `frames` = the pictures kept. */
export interface SaveRequest { id: number; type: "save"; of: number }
export interface SaveReply { id: number; save: { saved: FlowSaved; frames?: number[] } | null }
/** A flow read from the model's file takes the place of the last solve: its plots are asked for by this id. */
export interface LoadRequest { id: number; type: "load"; saved: FlowSaved }
export interface LoadReply { id: number; loaded: { box: SolveReply["box"]; range: SolveReply["range"] } }
export interface StreamReply { id: number; streams: { pts: Float32Array; counts: Int32Array; vmax: number } }

export type FlowRequest =
  | RegionRequest
  | SolveRequest
  | SliceRequest
  | StreamRequest
  | ParticleRequest
  | SurfaceRequest
  | FilmsRequest
  | SaveRequest
  | LoadRequest
  | { id: number; type: "threads"; n: number; /** false = never the desktop app's native solver (`?nonative`). */ native?: boolean }
  | { id: number; type: "pipe"; re: number; nr: number; len: number; stretch: number; iterations: number; tol: number; laminar?: boolean; native?: boolean };
export type FlowReply =
  | RegionReply
  | SliceReply
  | StreamReply
  | ParticleReply
  | SurfaceReply
  | FilmsReply
  | SaveReply
  | LoadReply
  | SolveProgress
  | SolveReply
  | { id: number; grid: { cells: number; faces: number; ms: number } }
  | { id: number; iteration: number; ms: number; u: number; mass: number }
  | { id: number; done: true; ms: number; converged: boolean; threads: ReturnType<typeof threadStats>; team: ReturnType<typeof teamStats>; native: number; p0: number }
  | { id: number; error: string };

let ready: Promise<void> = Promise.resolve();
/** The fields of the last finished solve, for its plots. */
let kept: { id: number; field: FlowField; sol: FlowSolution } | null = null;
/** The field of the last kept picture asked for (a run stepped in time). */
let shown: { id: number; frame: number; field: FlowField } | null = null;
/** The field of the kept solve at a picture `frame` (absent, or no pictures = its end). */
function fieldAt(frame: number | undefined): FlowField {
  const k = kept!, f = k.sol.frames;
  if (frame === undefined || !f || frame < 0 || frame >= f.t.length) return k.field;
  if (shown && shown.id === k.id && shown.frame === frame) return shown.field;
  const field = fieldOf({ ...k.sol, u: Float64Array.from(f.u[frame]), v: Float64Array.from(f.v[frame]), w: Float64Array.from(f.w[frame]), p: Float64Array.from(f.p[frame]), frames: undefined, plots: undefined });
  shown = { id: k.id, frame, field };
  return field;
}
/** Highest speed and pressure range over every kept picture: one colour scale for the whole run. */
function framesRange(sol: FlowSolution): { v: number; pmin: number; pmax: number } | undefined {
  const f = sol.frames;
  if (!f) return undefined;
  let v = 0, pmin = Infinity, pmax = -Infinity;
  for (let i = 0; i < f.t.length; i++) {
    const u = f.u[i], w = f.v[i], z = f.w[i], p = f.p[i];
    for (let c = 0; c < u.length; c++) {
      if (sol.mesh.share[c] < 0.25) continue;
      const s2 = u[c] * u[c] + w[c] * w[c] + z[c] * z[c];
      if (s2 > v) v = s2;
      if (p[c] < pmin) pmin = p[c];
      if (p[c] > pmax) pmax = p[c];
    }
  }
  return { v: Math.sqrt(v), pmin, pmax };
}
/** The fluid's box (mm) and the plots' scale of the kept solve. */
function shape(k: typeof kept): { box: SolveReply["box"]; range: SolveReply["range"] } {
  if (!k) return { box: { lo: [0, 0, 0], hi: [0, 0, 0] }, range: { v: 0, pmin: 0, pmax: 0 } };
  const mm = 1e3, fr = framesRange(k.sol), b = modelBox(k.field), f = k.field;
  return { box: { lo: b.lo.map(v => v * mm), hi: b.hi.map(v => v * mm) }, range: { v: f.top, pmin: f.pmin, pmax: f.pmax, tmin: f.tmin, tmax: f.tmax, ...(fr ? { frames: fr } : {}) } };
}
const post = (m: FlowReply) => (self as DedicatedWorkerGlobalScope).postMessage(m);

self.onmessage = async (e: MessageEvent<FlowRequest>) => {
  const r = e.data;
  try {
    if (r.type === "threads") { if (r.native === false) setNative(false); ready = startHelpers(r.n); return; }
    if (r.type === "region") {
      const t0 = performance.now();
      let g: ReturnType<typeof modelRegionAny> | null = null, seed: number[] | undefined;
      let h = r.h;
      if (r.click) {
        // the air behind the clicked wall, else in front of it: the first whose region is closed; cells made
        // smaller (1.5 times, up to 3 times) while the air leaks, since a wall thinner than a cell lets it through
        const size = Math.hypot(r.hi[0] - r.lo[0], r.hi[1] - r.lo[1], r.hi[2] - r.lo[2]);
        let first: ReturnType<typeof modelRegionAny> | null = null, firstSeed: number[] | undefined;
        find: for (const s of airSeeds(solidOf(r.tris, r.parts), r.click.slice(0, 3), r.click.slice(3, 6), size)) {
          for (let k = 0, hk = r.h; k < 4; k++, hk /= 1.5) {
            const gk = modelRegionAny(r.tris, r.lo, r.hi, r.lids, { h: hk, wallLevel: 1, k: 6, seeds: [s], parts: r.parts, lite: 0 });
            if (!first) { first = gk; firstSeed = s; }
            if (!(gk.volume > 0)) break;
            if (!gk.leak) { g = gk; seed = s; h = hk; break find; }
          }
        }
        if (!g) { g = first; seed = firstSeed; }
      }
      if (!g) g = modelRegionAny(r.tris, r.lo, r.hi, r.lids, { h: r.h, wallLevel: 1, k: 6, seeds: r.seeds, parts: r.parts, lite: 0 });
      // a wall thinner than the check's cells lets the air through on the grid though the model is closed: the cells
      // holding such a wall are left out, and only a region that leaks then is reported as leaking
      if (g.leak && !r.click) { const g2 = modelRegionAny(r.tris, r.lo, r.hi, r.lids, { h: r.h, wallLevel: 1, k: 6, seeds: r.seeds, parts: r.parts, lite: 0, close: true }); if (g2.volume > 0) g = g2; }
      const m = g.mesh;
      const cells = new Float32Array(m.nc * 5);
      for (let c = 0; c < m.nc; c++) { cells[5 * c] = m.cx[3 * c] * 1e3; cells[5 * c + 1] = m.cx[3 * c + 1] * 1e3; cells[5 * c + 2] = m.cx[3 * c + 2] * 1e3; cells[5 * c + 3] = m.cs[3 * c] * 1e3; cells[5 * c + 4] = m.share[c]; }
      const leak = g.leak ? Float32Array.from(g.leak, v => v * 1e3) : null;
      const wet = wetTriangles(m, r.tris, h, r.parts);
      (self as DedicatedWorkerGlobalScope).postMessage({ id: r.id, region: { volume: g.volume, lidArea: g.lidArea, leak, pockets: g.pockets, pocketVolume: g.pocketVolume, alone: g.alone, n: m.nc, h, cells, wet, ms: performance.now() - t0, ...(seed ? { seed } : {}) } } satisfies RegionReply, [cells.buffer, wet.buffer]);
      return;
    }
    await ready;
    if (r.type === "solve" || r.type === "tunnel") {
      let last = 0;
      kept = null; shown = null;
      setCard(!!r.card);
      const on = (p: FlowProgress) => {
        const now = performance.now();
        if (p.stage === "grid" || now - last >= 100) { last = now; post({ id: r.id, progress: p }); }
      }, keep = (sol: FlowSolution) => { kept = { id: r.id, field: fieldOf(sol), sol }; };
      const result = r.type === "tunnel" ? runTunnel(r.input, on, keep) : runFlow(r.input, on, keep);
      const card = takeCard();
      post({ id: r.id, result, threads: threadStats().helpers + 1, ...(card ? { card } : {}), ...shape(kept) });
      return;
    }
    if (r.type === "save") {
      if (!kept || kept.id !== r.of) throw new Error("E-FL-NOSOLUTION");
      post({ id: r.id, save: packFlow(kept.sol, kept.field) });
      return;
    }
    if (r.type === "load") {
      shown = null;
      const sol = unpackFlow(r.saved);
      kept = { id: r.id, field: fieldOf(sol), sol };
      post({ id: r.id, loaded: shape(kept) });
      return;
    }
    if (r.type === "slice" || r.type === "streams") {
      if (!kept || kept.id !== r.of) throw new Error("E-FL-NOSOLUTION");
      const mm = 1e3;
      if (r.type === "slice") {
        const s = planeSlice(fieldAt(r.frame), r.axis, r.at / mm, r.n, r.win && { lo: r.win.lo.map(v => v / mm), hi: r.win.hi.map(v => v / mm) });
        (self as DedicatedWorkerGlobalScope).postMessage({ id: r.id, slice: { axis: s.axis, at: r.at, lo: [s.lo[0] * mm, s.lo[1] * mm], hi: [s.hi[0] * mm, s.hi[1] * mm], na: s.na, nb: s.nb, speed: s.speed, p: s.p, va: s.va, vb: s.vb, vmax: s.vmax, pmin: s.pmin, pmax: s.pmax, n: s.n, t: s.t, tmin: s.tmin, tmax: s.tmax } } satisfies SliceReply, [s.speed.buffer, s.p.buffer, s.va.buffer, s.vb.buffer, ...(s.t ? [s.t.buffer] : [])]);
      } else {
        const s = streamlines(fieldAt(r.frame), Float32Array.from(r.seeds, v => v / mm), r.within ? { within: { lo: r.within.lo.map(v => v / mm), hi: r.within.hi.map(v => v / mm) } } : {});
        for (let i = 0; i < s.pts.length; i += 4) { s.pts[i] *= mm; s.pts[i + 1] *= mm; s.pts[i + 2] *= mm; }
        (self as DedicatedWorkerGlobalScope).postMessage({ id: r.id, streams: s } satisfies StreamReply, [s.pts.buffer, s.counts.buffer]);
      }
      return;
    }
    if (r.type === "particles") {
      if (!kept || kept.id !== r.of) throw new Error("E-FL-NOSOLUTION");
      const mm = 1e3, ex = new Set(r.exits ?? []);
      // a turned model (wind at an angle): paths are traced in the solver's axes and turned back
      const fa = fieldAt(r.frame), T = fa.turn, q = [0, 0, 0], seeds = Float64Array.from(r.seeds, v => v / mm);
      if (T) for (let i = 0; i < seeds.length; i += 3) { turnIn(T, seeds[i], seeds[i + 1], seeds[i + 2], q); seeds[i] = q[0]; seeds[i + 1] = q[1]; seeds[i + 2] = q[2]; }
      const spec = T && r.spec.g ? { ...r.spec, g: [0, 1, 2].map(a => T.r[3 * a] * r.spec.g![0] + T.r[3 * a + 1] * r.spec.g![1] + T.r[3 * a + 2] * r.spec.g![2]) } : r.spec;
      let within = r.within ? { lo: r.within.lo.map(v => v / mm), hi: r.within.hi.map(v => v / mm) } : undefined;
      if (T && within) { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let k = 0; k < 8; k++) { turnIn(T, k & 1 ? within.hi[0] : within.lo[0], k & 2 ? within.hi[1] : within.lo[1], k & 4 ? within.hi[2] : within.lo[2], q); for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], q[a]); hi[a] = Math.max(hi[a], q[a]); } } within = { lo, hi }; }
      const s = particlePaths(fa, seeds, spec, { exits: x => ex.has(x), start: r.start, ...(within ? { within } : {}) });
      if (T) { for (let i = 0; i < s.pts.length; i += 4) turnOut(T, s.pts, i, true); for (let i = 0; i < s.end.length; i += 3) turnOut(T, s.end, i, true); }
      for (let i = 0; i < s.pts.length; i += 4) { s.pts[i] *= mm; s.pts[i + 1] *= mm; s.pts[i + 2] *= mm; }
      for (let i = 0; i < s.end.length; i++) s.end[i] *= mm;
      (self as DedicatedWorkerGlobalScope).postMessage({ id: r.id, particles: s } satisfies ParticleReply, [s.pts.buffer, s.t.buffer, s.counts.buffer, s.fate.buffer, s.exit.buffer, s.time.buffer, s.bounces.buffer, s.end.buffer]);
      return;
    }
    if (r.type === "surface") {
      if (!kept || kept.id !== r.of) throw new Error("E-FL-NOSOLUTION");
      const s = surfaceValues(fieldAt(r.frame), Float32Array.from(r.pos, v => v / 1e3), r.nrm, r.mirror ?? true);
      (self as DedicatedWorkerGlobalScope).postMessage({ id: r.id, surface: s } satisfies SurfaceReply, [s.p.buffer, s.tau.buffer, s.yp.buffer, ...(s.bl ? [s.bl.buffer] : [])]);
      return;
    }
    if (r.type === "films") {
      if (!kept || kept.id !== r.of) throw new Error("E-FL-NOSOLUTION");
      if (!kept.field.wq) throw new Error("E-FL-NOHEAT");
      const s = filmValues(kept.field, Float32Array.from(r.pos, v => v / 1e3), r.nrm, r.area && Float64Array.from(r.area, v => v / 1e6), r.tw);
      (self as DedicatedWorkerGlobalScope).postMessage({ id: r.id, films: s } satisfies FilmsReply, [s.h.buffer, s.t.buffer]);
      return;
    }
    const t0 = performance.now();
    const { pb } = pipeProblem(r.re, r.nr, 0, r.len, r.stretch);
    if (r.laminar) pb.turbulence = undefined;
    let last = performance.now();
    post({ id: r.id, grid: { cells: pb.mesh.nc, faces: pb.mesh.nf, ms: last - t0 } });
    const res = (r.native === false ? solveFlow : solveFlowAny)(pb, { iterations: r.iterations, tol: r.tol, alphaU: 0.8, onIteration: (it, q) => { const n = performance.now(); post({ id: r.id, iteration: it, ms: n - last, u: q.u, mass: q.mass }); last = n; } });
    post({ id: r.id, done: true, ms: performance.now() - t0, converged: res.converged, threads: threadStats(), team: teamStats(), native: nativeFlows(), p0: res.p[0] });
  } catch (err) {
    post({ id: r.id, error: err instanceof Error ? err.message : String(err) });
  }
};
