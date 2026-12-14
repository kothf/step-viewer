/**
 * Flow problems for the desktop shell's own solver (src-tauri/flow) and its results, as one binary block:
 * "MCFL", u32 header length, the header as JSON, padding to 8, then the arrays the header lists
 * (`arrays`: n = name, t = f64 | f32 | i32 | u8 | i8, l = length, o = byte offset in the data, each at a multiple of 8).
 * src-tauri/flow/src/io.rs reads and writes the same. Little endian.
 */
import { nativeOn } from "../sim/nativechol";
import type { HeatResult } from "./energy";
import type { LidLoop } from "./lids";
import type { FlowMesh } from "./mesh";
import { modelRegion, regionCell, type FineBox, type FlowRegion } from "./region";
import { solveFlow, type FlowBc, type FlowMonitorResult, type PlotPre, type FlowProblem, type FlowResiduals, type FlowResult, type FlowSettings } from "./solve";

export const FLOW_MAGIC = 0x4c46434d;

type Arr = Float64Array | Float32Array | Int32Array | Uint8Array | Int8Array;
const typeOf = (a: Arr) => a instanceof Float64Array ? "f64" : a instanceof Float32Array ? "f32" : a instanceof Int32Array ? "i32" : a instanceof Int8Array ? "i8" : "u8";

/** What the shell needs to make a jump (fan or vent) the page wrote as a function. */
export interface NativeJump { fan?: readonly (readonly [number, number])[]; dir?: number; vent?: number; rho?: number; a?: number }
/** A jump function that the shell can make too. */
export function nativeJump<F extends (q: number) => number>(f: F, how: NativeJump): F & { native: NativeJump } {
  return Object.assign(f, { native: how });
}

export function writeBlock(head: Record<string, unknown>, arrays: Record<string, Arr | undefined>): Uint8Array {
  const parts = blockParts(head, arrays), out = new Uint8Array(parts.reduce((n, p) => n + p.byteLength, 0));
  let at = 0;
  for (const p of parts) { out.set(new Uint8Array(p.buffer, p.byteOffset, p.byteLength), at); at += p.byteLength; }
  return out;
}

/** The block as parts (head, then each array with its padding), for a Blob: no copy of the arrays in one buffer. */
export function blockParts(head: Record<string, unknown>, arrays: Record<string, Arr | undefined>): ArrayBufferView[] {
  const list: { n: string; t: string; l: number; o: number }[] = [];
  let off = 0;
  for (const [n, a] of Object.entries(arrays)) {
    if (!a) continue;
    list.push({ n, t: typeOf(a), l: a.length, o: off });
    off += Math.ceil(a.byteLength / 8) * 8;
  }
  const text = new TextEncoder().encode(JSON.stringify({ ...head, arrays: list }));
  const at = Math.ceil((8 + text.length) / 8) * 8;
  const first = new Uint8Array(at), dv = new DataView(first.buffer);
  dv.setUint32(0, FLOW_MAGIC, true); dv.setUint32(4, text.length, true);
  first.set(text, 8);
  const parts: ArrayBufferView[] = [first];
  for (const e of list) {
    const a = arrays[e.n] as Arr, pad = Math.ceil(a.byteLength / 8) * 8 - a.byteLength;
    parts.push(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
    if (pad) parts.push(new Uint8Array(pad));
  }
  return parts;
}

/** With `views`, arrays are views of `bytes` where they lie on 8-byte bounds (no second copy of a big answer): only
 * for bytes nothing else holds, and never transfer such an array's buffer. */
export function readBlock(bytes: Uint8Array, views = false): { head: Record<string, unknown>; arrays: Record<string, Arr> } {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 8 || dv.getUint32(0, true) !== FLOW_MAGIC) throw new Error("E-FL-NATIVE: not a flow block");
  const hl = dv.getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + hl)));
  const at = Math.ceil((8 + hl) / 8) * 8, arrays: Record<string, Arr> = {};
  for (const e of head.arrays as { n: string; t: string; l: number; o: number }[]) {
    const a0 = at + e.o, a1 = a0 + e.l * (e.t === "f64" ? 8 : e.t === "i32" || e.t === "f32" ? 4 : 1);
    const src = views && (bytes.byteOffset + a0) % 8 === 0 ? bytes.subarray(a0, a1) : bytes.slice(a0, a1);
    if (src.byteOffset !== 0 || src.byteLength !== src.buffer.byteLength) {
      const b = src.buffer, o = src.byteOffset;
      arrays[e.n] = e.t === "f64" ? new Float64Array(b, o, e.l) : e.t === "f32" ? new Float32Array(b, o, e.l) : e.t === "i32" ? new Int32Array(b, o, e.l) : e.t === "i8" ? new Int8Array(b, o, e.l) : new Uint8Array(b, o, e.l);
      continue;
    }
    arrays[e.n] = e.t === "f64" ? new Float64Array(src.buffer) : e.t === "f32" ? new Float32Array(src.buffer) : e.t === "i32" ? new Int32Array(src.buffer) : e.t === "i8" ? new Int8Array(src.buffer) : new Uint8Array(src.buffer);
  }
  return { head, arrays };
}

/**
 * The problem and settings as a block. Velocity functions are evaluated at each boundary face here (`ub`), inlet
 * scales in time at each step's end (`scale`, steps × patches); a jump must carry `native` (see `nativeJump`).
 * Throws E-FL-NATIVE for what the shell cannot solve yet.
 */
export function flowBlock(pb: FlowProblem, set: FlowSettings = {}): Uint8Array {
  const [h, a] = flowParts(pb, set);
  return writeBlock(h, a);
}

function flowParts(pb: FlowProblem, set: FlowSettings): [Record<string, unknown>, Record<string, Arr | undefined>] {
  const m = pb.mesh;
  if (pb.wallSpin || set.cutLsq) throw new Error("E-FL-NATIVE: not native yet");
  const held = m.native !== undefined;
  const ub = new Float64Array(3 * m.nb);
  for (let i = 0; i < m.nb; i++) {
    const c = pb.bc[m.bpatch[i]];
    const u = c.kind === "wall" || c.kind === "inlet" ? c.u : undefined;
    if (!u) continue;
    const r = typeof u === "function" ? u(m.bx[3 * i], m.bx[3 * i + 1], m.bx[3 * i + 2]) : u;
    ub[3 * i] = r[0]; ub[3 * i + 1] = r[1]; ub[3 * i + 2] = r[2];
  }
  const bc = pb.bc.map((c: FlowBc) => {
    if (c.kind !== "outlet") return { kind: c.kind };
    let jump: NativeJump | undefined;
    if (c.jump) {
      jump = (c.jump as { native?: NativeJump }).native;
      if (!jump) throw new Error("E-FL-NATIVE: a jump the shell cannot make");
    }
    return { kind: c.kind, p: c.p, slope: c.slope, entry: c.entry, jump };
  });
  const T = set.transient;
  let scale: Float64Array | undefined;
  if (T?.scale) {
    scale = new Float64Array(T.steps * pb.bc.length);
    for (let s = 0; s < T.steps; s++) for (let k = 0; k < pb.bc.length; k++) scale[s * pb.bc.length + k] = T.scale(k, (s + 1) * T.dt);
  }
  const st = set.start, h = pb.heat, mo = set.monitor;
  // the monitor's numbers in an array (JSON loses −0 and may round)
  const monReal = mo ? new Float64Array([...(mo.loads?.about ?? [0, 0, 0]), mo.openings?.pRef ?? 0, mo.runaway?.factor ?? 0, mo.steady?.tol ?? 0, mo.steady?.rel ?? 0, mo.steady?.relMean ?? 0]) : undefined;
  const settings = {
    alphaU: set.alphaU, iterations: set.iterations, tol: set.tol, blend: set.blend, sweeps: set.sweeps, limit: set.limit,
    card: cardOn ? "on" : undefined,
    pTol: set.pTol, wallGradient: set.wallGradient, freeWalls: set.freeWalls, hold: set.hold, sliver: set.sliver,
    nearSlivers: set.nearSlivers, porousPlain: set.porousPlain, inertia: set.inertia, probe: set.probe,
    transient: T ? { dt: T.dt, steps: T.steps, inner: T.inner, innerDrop: T.innerDrop } : undefined,
    monitor: mo ? {
      loads: mo.loads ? { every: mo.loads.every, keep: mo.loads.keep, probe: mo.loads.probe, parts: mo.loads.parts, sym: mo.loads.sym ?? -1 } : undefined,
      runAfter: mo.runaway?.after, steady: !!mo.steady, openings: mo.openings?.count, frames: mo.frames ?? 0,
    } : undefined,
  };
  return [{
    mesh: { nc: m.nc, nf: m.nf, nb: m.nb, two: m.two, nagg: m.nagg, ...(held ? { id: m.native } : {}) },
    rho: pb.rho, mu: pb.mu, bc, settings,
    frames: pb.frames?.list,
    turbulence: pb.turbulence,
    heat: h ? {
      cp: h.cp, k: h.k, prt: h.prt, t0: h.t0, beta: h.beta, g: h.g, alpha: h.alpha, sweeps: h.sweeps,
      bc: h.bc ? Array.from({ length: pb.bc.length }, (_, k) => h.bc?.[k] ?? null) : undefined,
    } : undefined,
  }, {
    // a grid the app holds goes by its id (the head), not by its arrays
    ...(held ? {} : {
      cx: m.cx, cs: m.cs, level: m.level, vol: m.vol, share: m.share,
      fo: m.fo, fn: m.fn, fa: m.fa, fA: m.fA, fd: m.fd, fw: m.fw, fro: m.fro, frn: m.frn, fskew: m.fskew, skew: m.skew, skewAt: m.skewAt,
      bcell: m.bcell, bpatch: m.bpatch, baxis: m.baxis, bsign: m.bsign, bA: m.bA, bd: m.bd, bx: m.bx, bn: m.bn, bopp: m.bopp,
      wallA: m.wallA, wallN: m.wallN, wallD: m.wallD, wallT: m.wallT, fluidC: m.fluidC, wallP: m.wallP, wallR: m.wallR, wallH: m.wallH,
      ptr: m.ptr, adj: m.adj, fso: m.fso, fsn: m.fsn, agg: m.agg,
    }),
    ub, porousA: pb.porous?.a, porousB: pb.porous?.b, frameCell: pb.frames?.cell, wallVel: pb.wallVel,
    startU: st?.u, startV: st?.v, startW: st?.w, startP: st?.p, startFlux: st?.flux, scale,
    startK: st?.k && st.omega ? st.k : undefined, startOmega: st?.k && st.omega ? st.omega : undefined, startMut: st?.k && st.omega ? st.mut : undefined,
    heatWallT: h?.wallT, heatWallQ: h?.wallQ, monReal, monOwner: mo?.loads?.owner,
  }];
}

/**
 * What the app's solver says about the graphics card after a solve it was asked to run there (Settings ▸ Performance):
 * the card's name, iterations it ran alone after its check, the check's worst difference from the processor, why it
 * did not (or stopped), and whether the solve was made again on the processor after the card failed part-way.
 */
export interface CardNote { name: string | null; iterations: number; checked: number | null; why: string | null; redone: boolean }
let cardOn = false, cardNote: CardNote | null = null;
/** Ask the app's solver to run the next solves on the graphics card (it checks the card against the processor first). */
export function setCard(on: boolean) { cardOn = on; cardNote = null; }
/** The card note of the last solve since `setCard`, then forgotten. */
export function takeCard(): CardNote | null { const n = cardNote; cardNote = null; return n; }

export interface NativeFlowResult {
  u: Float64Array; v: Float64Array; w: Float64Array; p: Float64Array; flux: Float64Array; bflux: Float64Array;
  muW: Float64Array; muB: Float64Array; iterations: number; converged: boolean; history: FlowResiduals[];
  k?: Float64Array; omega?: Float64Array; mut?: Float64Array; yPlus?: Float64Array; heat?: HeatResult; monitor?: FlowMonitorResult; plots?: PlotPre;
}

/**
 * The shell's result block: fields, fluxes, residual history `hist` = 5 per iteration (u, v, w, mass, temperature;
 * the last only read with heat), and with turbulence k, ω, μt and y⁺, with heat the temperature and its flows.
 */
export function readFlowResult(bytes: Uint8Array): NativeFlowResult {
  const { head, arrays } = readBlock(bytes, true);
  if (head.card) cardNote = head.card as CardNote;
  const h = arrays.hist as Float64Array, history: FlowResiduals[] = [], heat = head.heat as { walls: number } | undefined;
  for (let i = 0; i + 4 < h.length; i += 5) {
    const r: FlowResiduals = { u: h[i], v: h[i + 1], w: h[i + 2], mass: h[i + 3] };
    if (heat) r.t = h[i + 4];
    history.push(r);
  }
  const f = (k: string) => arrays[k] as Float64Array;
  const out: NativeFlowResult = { u: f("u"), v: f("v"), w: f("w"), p: f("p"), flux: f("flux"), bflux: f("bflux"), muW: f("muW"), muB: f("muB"),
    iterations: head.iterations as number, converged: head.converged as boolean, history };
  if (arrays.k) { out.k = f("k"); out.omega = f("omega"); out.mut = f("mut"); out.yPlus = f("yPlus"); }
  if (heat) out.heat = { T: f("heatT"), patch: f("heatPatch"), walls: heat.walls, wq: f("heatWq"), wt: f("heatWt") };
  const f4 = (k: string) => arrays[k] as Float32Array;
  if (arrays.plotLim) out.plots = { g: [f4("plotG0"), f4("plotG1"), f4("plotG2"), f4("plotG3")], lim: f4("plotLim"), ...(arrays.plotGt ? { gt: f4("plotGt") } : {}) };
  const mh = head.monitor as { stop: number; hard: number; frames: number } | undefined;
  if (mh) {
    const rows = (a: Float64Array, n: number) => { const r: number[][] = []; if (n > 0) for (let i = 0; i + n <= a.length; i += n) r.push(Array.from(a.subarray(i, i + n))); return r; };
    const at = Array.from(f("monAt")), times = Array.from(f("monTimes")), L = f("monLoads"), SL = f("monStepLoads"), O = f("monOpen");
    const per = at.length ? L.length / at.length : times.length ? SL.length / times.length : 0;
    const ft = Array.from(f("monFT")), nc = out.u.length, cut = (k: string) => { const a = arrays[k] as Float32Array; return ft.map((_, i) => a.slice(i * nc, (i + 1) * nc)); };
    out.monitor = {
      at, loads: rows(L, per), stop: mh.stop === 1 ? "away" : mh.stop === 2 ? "steady" : "", worst: f("monWorst")[0], hard: mh.hard,
      times, stepLoads: rows(SL, per), open: rows(O, times.length ? O.length / times.length : 0),
      frames: { t: ft, u: cut("monFU"), v: cut("monFV"), w: cut("monFW"), p: cut("monFP") },
    };
  }
  return out;
}

/** Can the desktop app's solver take this problem (no turning walls' spin term or least-squares slopes; steady, or in time with no step fields: `onTick` and the monitor are fine)? */
export function nativeFits(pb: FlowProblem, set: FlowSettings): boolean {
  if (pb.wallSpin || set.cutLsq || set.transient?.onStep || pb.turbulence?.laminar) return false;
  return pb.bc.every(c => c.kind !== "outlet" || !c.jump || !!(c.jump as { native?: NativeJump }).native);
}

let solved = 0;
/** Flow solves made by the desktop app in this thread. */
export function nativeFlows() { return solved; }

function request(method: string, path: string, binary = false): XMLHttpRequest {
  const x = new XMLHttpRequest();
  x.open(method, path, false);
  x.setRequestHeader("X-MC-Native", "1");
  if (binary) x.responseType = "arraybuffer";
  return x;
}
/** The bytes of an answer asked with `pieces=1`: a long one is kept by the app ("MCPK", 0, id, length) and read
 * piece by piece (WebKit's synchronous requests slow down sharply past a few MB). */
function bodyOf(x: XMLHttpRequest): Uint8Array {
  const b = new Uint8Array(x.response as ArrayBuffer);
  if (b.length !== 24 || b[0] !== 0x4d || b[1] !== 0x43 || b[2] !== 0x50 || b[3] !== 0x4b) return b;
  const dv = new DataView(b.buffer), id = Number(dv.getBigUint64(8, true)), n = Number(dv.getBigUint64(16, true));
  const out = new Uint8Array(n);
  try {
    for (let at = 0; at < n; at += PIECE) {
      const r = request("POST", `/native/flow/piece?id=${id}&at=${at}&len=${PIECE}`, true);
      r.send();
      if (r.status !== 200) throw failed(r);
      out.set(new Uint8Array(r.response as ArrayBuffer), at);
    }
  } finally {
    try { const f = request("POST", `/native/flow/piece/free?id=${id}`); f.send(); } catch { /* the app is gone */ }
  }
  return out;
}
const PIECE = 8 << 20;
function failed(x: XMLHttpRequest): Error {
  let t = "";
  try { t = x.responseType === "arraybuffer" ? new TextDecoder().decode(x.response as ArrayBuffer) : x.responseText; } catch { /* none */ }
  return new Error(/^E-[A-Z-]+/.test(t) ? t : `E-FL-NATIVE: ${x.status} ${t}`.trim());
}

/**
 * `solveFlow` in the desktop app when it can take the problem (no 4 GB cap, every core at the machine's speed),
 * else here. The same numbers either way (the shell's solver runs the same ops in the same order). `onIteration`
 * hears every iteration's residuals as they come, without the live fields; when it says stop, the app stops at
 * its next iteration. Problems the app cannot read are solved here.
 */
export function solveFlowAny(pb: FlowProblem, set: FlowSettings = {}): FlowResult {
  const held = pb.mesh.native !== undefined;
  // a grid the app holds has no faces here: only the app can solve on it
  if (held && !nativeFits(pb, set)) throw new Error("E-FL-NATIVE: a grid the app holds needs the app's solver");
  if (!nativeFits(pb, set) || !nativeOn()) return solveFlow(pb, set);
  const [h, a] = flowParts(pb, set);
  const x = request("POST", "/native/flow");
  x.send(new Blob(blockParts(h, a) as BlobPart[]));
  if (x.status !== 200) {
    if (/^E-FL-NATIVE/.test(x.responseText) && !held) { console.warn(x.responseText); return solveFlow(pb, set); }
    throw failed(x);
  }
  const id = Number(x.responseText);
  try {
    let n = 0, ns = 0, stopped = false;
    const none = {} as FlowResult;
    const stop = () => { if (stopped) return; stopped = true; const s = request("POST", `/native/flow/stop?id=${id}`); s.send(); };
    for (;;) {
      const q = request("POST", `/native/flow/status?id=${id}&from=${n}&sfrom=${ns}&wait=200`);
      q.send();
      if (q.status !== 200) throw failed(q);
      const st = JSON.parse(q.responseText) as { done: boolean; err: string | null; hist: (number | null)[][]; steps?: (number | null)[][] };
      for (const r of st.hist) {
        const res: FlowResiduals = { u: r[0] ?? NaN, v: r[1] ?? NaN, w: r[2] ?? NaN, mass: r[3] ?? NaN };
        if (pb.heat) res.t = r[4] ?? NaN;
        if (!stopped && set.onIteration?.(n, res, none) === false) stop();
        n++;
      }
      for (const k of st.steps ?? []) {
        if (!stopped && set.transient?.onTick?.(k[0] ?? 0, k[1] ?? NaN, k[2] ?? 0) === false) stop();
        ns++;
      }
      if (st.err) throw new Error(st.err);
      if (st.done) break;
    }
    const r = request("POST", `/native/flow/result?id=${id}&pieces=1`, true);
    r.send();
    if (r.status !== 200) throw failed(r);
    const res = readFlowResult(bodyOf(r));
    solved++;
    return { ...res, u: res.u, v: res.v, w: res.w, p: res.p };
  } finally {
    const f = request("POST", `/native/flow/free?id=${id}`);
    try { f.send(); } catch { /* the app is gone */ }
  }
}

/** What `modelRegion` takes, as a request block for the desktop app's grid builder (src-tauri/flow `io::region_of`). */
export function regionParts(tris: Float64Array, lo: readonly number[], hi: readonly number[], lids: readonly LidLoop[], h: number, opt: RegionAnyOptions = {}): ArrayBufferView[] {
  const arrays: Record<string, Arr | undefined> = { tris };
  lids.forEach((l, i) => { arrays[`lid${i}`] = l.pts; });
  (opt.porous ?? []).forEach((p, i) => { arrays[`porous${i}`] = p; });
  // numbers in an array, not the JSON head: JSON loses −0 and the app's JSON reader may round the last digit
  const vec = [...lo, ...hi, h], seeds = opt.seeds ?? [];
  for (const l of lids) vec.push(...l.o, ...l.n, l.r);
  for (const s of seeds) vec.push(...s);
  arrays.vec = new Float64Array(vec);
  return blockParts({ wallLevel: opt.wallLevel ?? 1, k: opt.k ?? 8, lids: lids.length, seeds: seeds.map(s => s.length), porous: opt.porous?.length ?? 0 }, arrays);
}

/** The region block the app answers with, as `modelRegion`'s result. */
export function readRegion(bytes: Uint8Array): FlowRegion {
  const { head: hd, arrays: a } = readBlock(bytes, true);
  const h = hd as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  // a lite block (a grid the app keeps) leaves the solver's arrays out: empty here
  const f = (n: string) => (a[n] ?? new Float64Array(0)) as Float64Array, i = (n: string) => (a[n] ?? new Int32Array(0)) as Int32Array, u = (n: string) => (a[n] ?? new Uint8Array(0)) as Uint8Array;
  const index = new Map<number, number>(), ik = f("ikey"), iv = i("ival");
  for (let k = 0; k < ik.length; k++) index.set(ik[k], iv[k]);
  const leak = h.leak ? f("leak") : undefined;
  const mesh: FlowMesh = {
    box: { n: h.box.n, h: h.box.h, o: h.box.o }, two: h.two, nc: h.nc,
    cx: f("cx"), cs: f("cs"), level: u("level"), ci: i("ci"), vol: f("vol"), share: f("share"),
    nf: h.nf, fo: i("fo"), fn: i("fn"), fa: u("fa"), fA: f("fA"), fd: f("fd"), fw: f("fw"), fro: f("fro"), frn: f("frn"), fskew: u("fskew"),
    skew: i("skew"), skewAt: i("skewAt"),
    nb: h.nb, bcell: i("bcell"), bpatch: i("bpatch"), baxis: u("baxis"), bsign: a.bsign as Int8Array, bA: f("bA"), bd: f("bd"), bx: f("bx"), bn: f("bn"),
    leak, pockets: h.pockets, pocketVolume: h.pocketVolume, alone: h.alone, bopp: u("bopp"),
    wallA: f("wallA"), wallN: f("wallN"), wallD: f("wallD"), wallT: f("wallT"), fluidC: f("fluidC"), wallP: i("wallP"), wallR: f("wallR"), wallH: f("wallH"),
    hanging: h.hanging, ptr: i("ptr"), adj: i("adj"), fso: i("fso"), fsn: i("fsn"), agg: i("agg"), nagg: h.nagg, index,
  };
  if (typeof h.keep === "number") { mesh.native = h.keep; heldGrids.register(mesh, h.keep); }
  const porous = h.porous ? Array.from({ length: h.porous }, (_, k) => f(`porous${k}`)) : undefined;
  return { mesh, volume: h.volume, lidArea: h.lidArea, lidCentre: h.lidCentre, leak, pockets: h.pockets, pocketVolume: h.pocketVolume, alone: h.alone, porous };
}

export interface RegionAnyOptions {
  cells?: number; wallLevel?: number; h?: number; k?: number; seeds?: readonly (readonly number[])[]; porous?: readonly Float64Array[];
  /** Each body's triangles (an assembly): built in the page, which splits cells for thin walls. */
  parts?: readonly Float64Array[]; thin?: number; close?: boolean;
  /** Smaller cells about small bodies: built in the page too. */
  fine?: readonly FineBox[];
  /** Desktop app: a grid of more cells than this comes without what only the solver reads (`FlowMesh.native`)… */
  lite?: number;
  /** …and the app keeps it for the solves on it (else it is let go: a region check). */
  keep?: boolean;
}
/** Grids the app keeps, let go there when this page drops them. */
const heldGrids = new FinalizationRegistry<number>(id => {
  try { const x = request("POST", `/native/flow/mesh/free?id=${id}`); x.send(); } catch { /* the app is gone */ }
});
let regions = 0;
/** Grids made by the desktop app in this thread. */
export function nativeRegions() { return regions; }

/**
 * `modelRegion` in the desktop app when it runs (every core, no 4 GB cap), else here: the same grid either way
 * (src-tauri/flow/src/mesh.rs is the same steps in the same order). A refusal the app names E-FL-NATIVE is made here.
 */
export function modelRegionAny(tris: Float64Array, lo: readonly number[], hi: readonly number[], lids: readonly LidLoop[], opt: RegionAnyOptions = {}): FlowRegion {
  // assemblies (thin case walls, bodies that touch) and thin-wall splitting are not in the desktop grid builder yet
  if (!nativeOn() || (opt.parts?.length ?? 0) > 1 || opt.thin || opt.close || opt.fine?.length) return modelRegion(tris, lo, hi, lids, opt);
  const h = regionCell(lo, hi, lids, opt);
  const q = `?pieces=1${opt.lite !== undefined ? `&lite=${Math.max(0, Math.floor(opt.lite))}${opt.keep ? "&keep=1" : ""}` : ""}`;
  const x = request("POST", `/native/flow/mesh${q}`, true);
  x.send(new Blob(regionParts(tris, lo, hi, lids, h, opt) as BlobPart[]));
  if (x.status !== 200) {
    const e = failed(x);
    if (/^E-FL-NATIVE/.test(e.message)) { console.warn(e.message); return modelRegion(tris, lo, hi, lids, opt); }
    throw e;
  }
  regions++;
  const out = readRegion(bodyOf(x));
  return out;
}
