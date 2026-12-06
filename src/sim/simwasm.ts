// Structural and thermal analysis: element matrix loops in WebAssembly with SIMD (native/sim-kernel, Rust). Each
// thread makes its own instance with its own memory; the loops copy their points in and the finished block out.
// The kernel makes the same numbers as the TypeScript loops, bit for bit, so they are only the fallback where
// WebAssembly cannot be had (and in tests, `setSimKernel(false)`).

import { SIM_KERNEL } from "./simKernel.wasm";

interface SimKernel {
  memory: WebAssembly.Memory;
  room(bytes: number): number;
  mhash(p: number, len: number, io: number): void;
  face(pts: number, n: number, axis: number, cax: number, cay: number, caz: number, sa: number, cbx: number, cby: number, cbz: number, sb: number,
    p: number, na: number, nc: number, lam: number, mu: number, gamma: number, saa: number, sab: number, sbb: number, scratch: number): void;
  measure(sam: number, n: number, cx: number, cy: number, cz: number, s: number, p: number, nf: number, lam: number, mu: number, out: number, scratch: number): void;
  moments(pts: number, n: number, cx: number, cy: number, cz: number, hx: number, hy: number, hz: number, q: number, mom: number, have: number): void;
  madd(pts: number, n: number, cx: number, cy: number, cz: number, inv: number, top: number, m: number, mom: number): void;
  mkept(vals: number, n: number, rs: number, ws: number, top: number, m: number, mom: number): void;
  ffit(pts: number, n: number, a1: number, a2: number, c1: number, h1: number, c2: number, h2: number, q: number, gx: number, gw: number, out: number): void;
  fitm(pts: number, n: number, cx: number, cy: number, cz: number, hx: number, hy: number, hz: number, q: number, m: number): void;
  tface(pts: number, n: number, axis: number, k: number, gamma: number, cax: number, cay: number, caz: number, sa: number, cbx: number, cby: number, cbz: number, sb: number,
    p: number, ma: number, mb: number, out: number): void;
  tmeasure(sam: number, n: number, cx: number, cy: number, cz: number, s: number, p: number, nb: number, kx: number, ky: number, kz: number, out: number): void;
  senergy(pts: number, n: number, cx: number, cy: number, cz: number, s: number, p: number, nb: number, lam: number, mu: number, x: number, dv: number, io: number): void;
  keep(bytes: number): number;
  bstate(desc: number, bx: number): number;
  vpts(desc: number, g: number, bx: number, q: number, depth: number, state: number, extra: number, rich: number, out: number, cap: number): number;
  binside(desc: number, pts: number, n: number, res: number): void;
  volume(pts: number, n: number, cx: number, cy: number, cz: number, s: number, p: number, nb: number, lam: number, mu: number, out: number, scratch: number): void;
}

let inst: SimKernel | null | undefined, off = false, calls = 0, gen = 0;

/** Turns the kernel off or on (tests compare it with the TypeScript loops). */
export function setSimKernel(on: boolean) { off = !on; }
/** Element blocks made by the kernel on this thread so far (tests, debug). */
export const simKernelCalls = () => calls;

function kernel(): SimKernel | null {
  if (off) return null;
  if (inst === undefined) {
    try {
      const bytes = Uint8Array.from(atob(SIM_KERNEL), c => c.charCodeAt(0));
      inst = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports as unknown as SimKernel;
    } catch { inst = null; }
  }
  return inst;
}

/** A point list: n points of four numbers (x, y, z, weight) from the start of `a`. */
type Pts = { a: ArrayLike<number>; n: number };

/**
 * An element's whole stiffness block (static.ts `volumeCell` over `cells` in order, then `mirrorBlocks`), added
 * into K (3nb × 3nb, row-major, zero before). False when there is no kernel here: the caller runs its own loops.
 */
export function volumeBlock(K: Float64Array, cells: Pts[], c: ArrayLike<number>, s: number, p: number, nb: number, lam: number, mu: number): boolean {
  const k = kernel();
  if (!k) return false;
  let n = 0;
  for (const P of cells) n += P.n;
  const m = 3 * nb, at = k.room(8 * (4 * n + m * m + 9 * nb * nb));
  if (!at) return false;
  const mem = new Float64Array(k.memory.buffer), pp = at / 8, op = pp + 4 * n, sp = op + m * m;
  let o = pp;
  for (const P of cells) {
    const a = P.a as Float64Array;
    if (a.subarray) mem.set(a.subarray(0, 4 * P.n), o);
    else for (let i = 0; i < 4 * P.n; i++) mem[o + i] = a[i];
    o += 4 * P.n;
  }
  k.volume(at, n, c[0], c[1], c[2], s, p, nb, lam, mu, 8 * op, 8 * sp);
  const W = new Float64Array(k.memory.buffer, 8 * op, m * m);
  for (let i = 0; i < m * m; i++) K[i] += W[i];
  calls++;
  return true;
}

/**
 * One element's share of static.ts's error estimate: the strain energy of `x` (3nb numbers from `xo`) over its
 * cells' points added to io[0], and that of `dv` (the change since the pass before, null = none) to io[1]. False
 * when there is no kernel here.
 */
export function energyBlock(io: Float64Array, cells: Pts[], c: ArrayLike<number>, s: number, p: number, nb: number, lam: number, mu: number, x: Float64Array, xo: number, dv: Float64Array | null): boolean {
  const k = kernel();
  if (!k) return false;
  let n = 0;
  for (const P of cells) n += P.n;
  const m = 3 * nb, at = k.room(8 * (4 * n + 2 * m + 2));
  if (!at) return false;
  const mem = new Float64Array(k.memory.buffer), pp = at / 8, xp = pp + 4 * n, dp = xp + m, ip = dp + m;
  let o = pp;
  for (const P of cells) { put(mem, o, P.a, 4 * P.n); o += 4 * P.n; }
  mem.set(x.subarray(xo, xo + m), xp);
  if (dv) mem.set(dv.subarray(0, m), dp);
  mem[ip] = io[0]; mem[ip + 1] = io[1];
  k.senergy(at, n, c[0], c[1], c[2], s, p, nb, lam, mu, 8 * xp, dv ? 8 * dp : 0, 8 * ip);
  io[0] = mem[ip]; io[1] = mem[ip + 1];
  calls++;
  return true;
}

/**
 * sparse.ts matrixKey's two hashes over the blocks, in the kernel (the same numbers as the script loop, which
 * JavaScriptCore runs several times slower): [h1, h2] as unsigned numbers, or null when there is no kernel here.
 */
export function blockHashes(blocks: Iterable<[number, Float64Array]>, h1: number, h2: number): [number, number] | null {
  const k = kernel();
  if (!k) return null;
  // in pieces of about HASH_WORDS words, so the kernel's memory does not grow to the matrix's size
  const io = [h1, h2];
  let list: [number, Float64Array][] = [], words = 0;
  const flush = (): boolean => {
    if (!list.length) return true;
    const len = words + 2 * list.length, at = k.room(4 * len + 16);
    if (!at) return false;
    const U = new Uint32Array(k.memory.buffer, at, len + 2);
    let o = 0;
    for (const [key, B] of list) {
      U[o] = key; U[o + 1] = 2 * B.length;
      U.set(new Uint32Array(B.buffer, B.byteOffset, 2 * B.length), o + 2);
      o += 2 + 2 * B.length;
    }
    U[len] = io[0]; U[len + 1] = io[1];
    k.mhash(at, len, at + 4 * len);
    io[0] = U[len]; io[1] = U[len + 1];
    calls++;
    list = []; words = 0;
    return true;
  };
  for (const e of blocks) {
    list.push(e); words += 2 * e[1].length;
    if (words >= HASH_WORDS && !flush()) return null;
  }
  return flush() ? [io[0], io[1]] : null;
}
const HASH_WORDS = 1 << 20;

/** Copies n doubles from `a` into the kernel's memory at `o` (in doubles). */
function put(mem: Float64Array, o: number, a: ArrayLike<number>, n: number) {
  const f = a as Float64Array;
  if (f.subarray) mem.set(f.subarray(0, n), o);
  else for (let i = 0; i < n; i++) mem[o + i] = a[i];
}

/**
 * The terms of one face between elements (static.ts `face`'s loop over its points): Saa, Sab, Sbb summed from zero
 * (Saa, Sbb for the blocks b ≥ a, the rest zero). False when there is no kernel here.
 */
export function faceBlock(Saa: Float64Array, Sab: Float64Array, Sbb: Float64Array, P: Pts, axis: number, ca: ArrayLike<number>, sa: number, cb: ArrayLike<number>, sb: number,
  p: number, na: number, nc: number, lam: number, mu: number, gamma: number): boolean {
  const k = kernel();
  if (!k) return false;
  const ma = 3 * na, mc = 3 * nc, l1 = ma * ma, l2 = ma * mc, l3 = mc * mc;
  const at = k.room(8 * (4 * P.n + 2 * (l1 + l2 + l3)));
  if (!at) return false;
  const pp = at / 8, o1 = pp + 4 * P.n, o2 = o1 + l1, o3 = o2 + l2, sp = o3 + l3;
  put(new Float64Array(k.memory.buffer), pp, P.a, 4 * P.n);
  k.face(at, P.n, axis, ca[0], ca[1], ca[2], sa, cb[0], cb[1], cb[2], sb, p, na, nc, lam, mu, gamma, 8 * o1, 8 * o2, 8 * o3, 8 * sp);
  const mem = new Float64Array(k.memory.buffer);
  Saa.set(mem.subarray(o1, o1 + l1)); Sab.set(mem.subarray(o2, o2 + l2)); Sbb.set(mem.subarray(o3, o3 + l3));
  calls++;
  return true;
}

/** T of static.ts `measureCell` (samples from `from` to `to`, 7 numbers each) into T (3nf × 3nf, full). False when there is no kernel here. */
export function measureBlock(T: Float64Array, sam: ArrayLike<number>, from: number, to: number, c: ArrayLike<number>, s: number, p: number, nf: number, lam: number, mu: number): boolean {
  const k = kernel();
  if (!k) return false;
  const n = to - from, m = 3 * nf, at = k.room(8 * (7 * n + 2 * m * m));
  if (!at) return false;
  const pp = at / 8, op = pp + 7 * n, sp = op + m * m;
  const mem = new Float64Array(k.memory.buffer), f = sam as Float64Array;
  if (f.subarray) mem.set(f.subarray(7 * from, 7 * to), pp);
  else for (let i = 0; i < 7 * n; i++) mem[pp + i] = sam[7 * from + i];
  k.measure(at, n, c[0], c[1], c[2], s, p, nf, lam, mu, 8 * op, 8 * sp);
  T.set(new Float64Array(k.memory.buffer, 8 * op, m * m));
  calls++;
  return true;
}

/** quad.ts `fitMoments` (the points' moments for have ≤ i + j + k < q added to `mom`, all its numbers). False when there is no kernel here. */
export function momentsBlock(P: Pts, c: ArrayLike<number>, h: ArrayLike<number>, q: number, mom: Float64Array, have: number): boolean {
  const k = kernel();
  if (!k) return false;
  const at = k.room(8 * (4 * P.n + mom.length));
  if (!at) return false;
  const pp = at / 8, mp = pp + 4 * P.n, mem = new Float64Array(k.memory.buffer);
  put(mem, pp, P.a, 4 * P.n);
  mem.set(mom, mp);
  k.moments(at, P.n, c[0], c[1], c[2], h[0], h[1], h[2], q, 8 * mp, have);
  mom.set(new Float64Array(k.memory.buffer, 8 * mp, mom.length));
  calls++;
  return true;
}

/** quad.ts `fitPoints` without kept moments: adds the moments of P into M (q³ numbers). False when there is no kernel here. */
export function rawMomentsBlock(P: Pts, c: ArrayLike<number>, h: ArrayLike<number>, q: number, M: Float64Array): boolean {
  if (q > 16) return false;
  const k = kernel();
  if (!k) return false;
  const at = k.room(8 * (4 * P.n + M.length));
  if (!at) return false;
  const pp = at / 8, mp = pp + 4 * P.n, mem = new Float64Array(k.memory.buffer);
  put(mem, pp, P.a, 4 * P.n);
  mem.set(M, mp);
  k.fitm(at, P.n, c[0], c[1], c[2], h[0], h[1], h[2], q, 8 * mp);
  M.set(new Float64Array(k.memory.buffer, 8 * mp, M.length));
  calls++;
  return true;
}

/** moments.ts `momentsAdd`: adds the moments of n points (from `from` of pts) into mom (m³). False when there is no kernel here. */
export function addMomentsBlock(pts: ArrayLike<number>, from: number, n: number, cx: number, cy: number, cz: number, inv: number, top: number, m: number, mom: Float64Array): boolean {
  if (top >= 16) return false;
  const k = kernel();
  if (!k) return false;
  const at = k.room(8 * (4 * n + mom.length));
  if (!at) return false;
  const pp = at / 8, mp = pp + 4 * n, mem = new Float64Array(k.memory.buffer), f = pts as Float64Array;
  if (f.subarray) mem.set(f.subarray(from, from + 4 * n), pp);
  else for (let i = 0; i < 4 * n; i++) mem[pp + i] = pts[from + i];
  mem.set(mom, mp);
  k.madd(at, n, cx, cy, cz, inv, top, m, 8 * mp);
  mom.set(new Float64Array(k.memory.buffer, 8 * mp, mom.length));
  calls++;
  return true;
}

/** moments.ts `momentsKept` for n points whose kept values lie rs apart from `from` of vals, weights ws: adds into mom (m³).
 * False when there is no kernel here. */
export function keptMomentsBlock(vals: Float64Array, from: number, n: number, rs: number, ws: Float64Array, top: number, m: number, mom: Float64Array): boolean {
  if (top >= 16) return false;
  const k = kernel();
  if (!k) return false;
  const len = (n - 1) * rs + 3 * (top + 1), at = k.room(8 * (len + n + mom.length));
  if (!at) return false;
  const vp = at / 8, wp = vp + len, mp = wp + n, mem = new Float64Array(k.memory.buffer);
  mem.set(vals.subarray(from, from + len), vp);
  mem.set(ws.subarray(0, n), wp);
  mem.set(mom, mp);
  k.mkept(at, n, rs, 8 * wp, top, m, 8 * mp);
  mom.set(new Float64Array(k.memory.buffer, 8 * mp, mom.length));
  calls++;
  return true;
}

/** quad.ts `fitFacePoints`: the weights of the q × q Gauss points into out (q²). False when there is no kernel here. */
export function faceFitBlock(P: Pts, a1: number, a2: number, c1: number, h1: number, c2: number, h2: number, q: number, gx: Float64Array, gw: Float64Array, out: Float64Array): boolean {
  if (q > 16) return false;
  const k = kernel();
  if (!k) return false;
  const at = k.room(8 * (4 * P.n + 2 * q + q * q));
  if (!at) return false;
  const pp = at / 8, xp = pp + 4 * P.n, wp = xp + q, op = wp + q, mem = new Float64Array(k.memory.buffer);
  put(mem, pp, P.a, 4 * P.n);
  mem.set(gx.subarray(0, q), xp); mem.set(gw.subarray(0, q), wp);
  k.ffit(at, P.n, a1, a2, c1, h1, c2, h2, q, 8 * xp, 8 * wp, 8 * op);
  out.set(new Float64Array(k.memory.buffer, 8 * op, q * q));
  calls++;
  return true;
}

/** thermal.ts `faceBlocks`: the four blocks of one face from zero into S at 0, q, 2q, 3q. False when there is no kernel here. */
export function thermalFaceBlock(S: Float64Array, q: number, a: ArrayLike<number>, from: number, end: number, axis: number, kc: number, gamma: number,
  p: number, ca: ArrayLike<number>, sa: number, cb: ArrayLike<number>, sb: number, ma: number, mb: number): boolean {
  const k = kernel();
  if (!k) return false;
  const n = end - from, l1 = ma * ma, l2 = ma * mb, l3 = mb * mb, at = k.room(8 * (4 * n + l1 + 2 * l2 + l3));
  if (!at) return false;
  const pp = at / 8, op = pp + 4 * n, mem = new Float64Array(k.memory.buffer), f = a as Float64Array;
  if (f.subarray) mem.set(f.subarray(4 * from, 4 * end), pp);
  else for (let i = 0; i < 4 * n; i++) mem[pp + i] = a[4 * from + i];
  k.tface(at, n, axis, kc, gamma, ca[0], ca[1], ca[2], sa, cb[0], cb[1], cb[2], sb, p, ma, mb, 8 * op);
  const W = new Float64Array(k.memory.buffer, 8 * op, l1 + 2 * l2 + l3);
  S.set(W.subarray(0, l1), 0); S.set(W.subarray(l1, l1 + l2), q); S.set(W.subarray(l1 + l2, l1 + 2 * l2), 2 * q); S.set(W.subarray(l1 + 2 * l2), 3 * q);
  calls++;
  return true;
}

/** T of thermal.ts `measureCell` (samples from `from` to `to`) into T's first nb × nb. False when there is no kernel here. */
export function thermalMeasureBlock(T: Float64Array, sam: ArrayLike<number>, from: number, to: number, c: ArrayLike<number>, s: number, p: number, nb: number, kx: number, ky: number, kz: number): boolean {
  const k = kernel();
  if (!k) return false;
  const n = to - from, at = k.room(8 * (7 * n + nb * nb));
  if (!at) return false;
  const pp = at / 8, op = pp + 7 * n, mem = new Float64Array(k.memory.buffer), f = sam as Float64Array;
  if (f.subarray) mem.set(f.subarray(7 * from, 7 * to), pp);
  else for (let i = 0; i < 7 * n; i++) mem[pp + i] = sam[7 * from + i];
  k.tmeasure(at, n, c[0], c[1], c[2], s, p, nb, kx, ky, kz, 8 * op);
  T.set(new Float64Array(k.memory.buffer, 8 * op, nb * nb));
  calls++;
  return true;
}

// ---- Cell cutting: a mesh body laid out once per instance in memory that stays (`keep`), then each cell cut there.

/** Bodies laid out in this instance: by the body, with the instance's number (a fresh instance lays them out again). */
const laid = new WeakMap<object, { gen: number; desc: number }>();
/** The stretch of kept memory being filled, and all kept so far; past `KEEP_LIMIT` the next body starts a fresh instance. */
let kept = { at: 0, cap: 0, used: 0, total: 0 }, gaussAt = 0, gaussGen = -1, outCap = 4096;
const KEEP_LIMIT = 384 * 1024 * 1024, GAUSS_MAX = 24;

function keepRoom(k: SimKernel, bytes: number): number {
  bytes = Math.ceil(bytes / 8) * 8;
  if (kept.used + bytes > kept.cap) {
    const size = Math.max(bytes, 2 * kept.cap, 1 << 20);
    const at = k.keep(size);
    if (!at) return 0;
    kept = { at, cap: size, used: 0, total: kept.total + size };
  }
  const at = kept.at + kept.used;
  kept.used += bytes;
  return at;
}

/** A fresh instance: everything kept by the old one goes with it. */
function freshKernel(): SimKernel | null {
  inst = undefined; gen++;
  kept = { at: 0, cap: 0, used: 0, total: 0 };
  return kernel();
}

type Rule = (n: number) => { x: Float64Array; w: Float64Array };

function gaussTable(k: SimKernel, rule: Rule): number {
  if (gaussGen === gen) return gaussAt;
  const at = keepRoom(k, 8 * GAUSS_MAX * (GAUSS_MAX + 1));
  if (!at) return 0;
  const mem = new Float64Array(k.memory.buffer);
  for (let n = 1; n <= GAUSS_MAX; n++) { const r = rule(n), o = at / 8 + n * (n - 1); mem.set(r.x, o); mem.set(r.w, o + n); }
  gaussAt = at; gaussGen = gen;
  return at;
}

/** The body's description in this instance (laid out now when it is not): 0 when there is no room. */
function bodyDesc(k: SimKernel, b: import("./body").MeshBody): number {
  const had = laid.get(b);
  if (had && had.gen === gen) return had.desc;
  const P = b.kernelParts(), nt = P.nt;
  let ints = nt;
  for (const C of P.cols) ints += C.idx.length + C.start.length;
  ints += P.g3.idx.length + P.g3.start.length;
  const f64s = 64 + 9 * nt + 3 * nt + (7 * nt + 24);
  const bytes = 8 * f64s + 4 * ints + 64;
  if (kept.total + bytes > KEEP_LIMIT && kept.total > 0) { const f = freshKernel(); if (!f) return 0; k = f; }
  const at = keepRoom(k, bytes);
  if (!at) return 0;
  const F = new Float64Array(k.memory.buffer), I = new Int32Array(k.memory.buffer), d = at / 8;
  let fo = d + 64;
  const put = (a: Float64Array, len: number) => { const p = 8 * fo; if (a.length) F.set(a, fo); fo += len; return p; };
  const desc = F.subarray(d, d + 64);
  desc.fill(0);
  desc.set(P.lo, 0); desc.set(P.hi, 3);
  desc[6] = P.jit; desc[7] = nt; desc[8] = P.ray;
  desc[9] = put(P.t, 9 * nt); desc[10] = put(P.n, 3 * nt);
  desc[53] = 8 * fo; fo += 4 * nt + 8;
  desc[54] = 8 * fo; fo += 2 * nt + 8;
  desc[55] = 8 * fo; fo += nt + 8;
  let io = (8 * fo) / 4;
  const puti = (a: Int32Array) => { const p = 4 * io; I.set(a, io); io += a.length; return p; };
  desc[11] = 4 * io; io += nt;
  P.cols.forEach((C, ax) => {
    const o = 16 + 9 * ax;
    desc[o] = C.a1; desc[o + 1] = C.a2; desc[o + 2] = C.n1; desc[o + 3] = C.n2; desc[o + 4] = C.o1; desc[o + 5] = C.o2; desc[o + 6] = C.s;
    desc[o + 7] = puti(C.idx); desc[o + 8] = puti(C.start);
  });
  desc.set(P.g3.n, 43); desc.set(P.g3.o, 46); desc[49] = P.g3.s;
  desc[50] = puti(P.g3.idx); desc[51] = puti(P.g3.start); desc[52] = P.ecos;
  laid.set(b, { gen, desc: at });
  return at;
}

/** quad.ts boxState of [lo, hi] against a mesh body; null when there is no kernel here. */
export function cellState(b: import("./body").MeshBody, lo: ArrayLike<number>, hi: ArrayLike<number>): number | null {
  let k = kernel();
  if (!k) return null;
  const desc = bodyDesc(k, b);
  if (!desc) return null;
  k = inst!;
  const at = k.room(64);
  if (!at) return null;
  const F = new Float64Array(k.memory.buffer, at, 6);
  F[0] = lo[0]; F[1] = lo[1]; F[2] = lo[2]; F[3] = hi[0]; F[4] = hi[1]; F[5] = hi[2];
  return k.bstate(desc, at);
}

/**
 * quad.ts volumePoints of [lo, hi] for a mesh body (state −2 = not given): the points (x, y, z, w) as a fresh array,
 * or null when there is no kernel here (the caller runs its own).
 */
export function cellPoints(b: import("./body").MeshBody, lo: ArrayLike<number>, hi: ArrayLike<number>, q: number, depth: number, state: number, extra: number, rich: number, rule: Rule): { a: Float64Array; n: number } | null {
  if (q > GAUSS_MAX || rich > GAUSS_MAX) return null;
  let k = kernel();
  if (!k) return null;
  let desc = 0, g = 0;
  for (let tries = 0; tries < 2 && !(desc && g && gaussGen === gen && laid.get(b)?.gen === gen); tries++) {
    g = gaussTable(k, rule);
    desc = bodyDesc(k, b);
    k = inst!;
  }
  if (!desc || !g || gaussGen !== gen) return null;
  for (;;) {
    const at = k.room(64 + 32 * outCap);
    if (!at) return null;
    const F = new Float64Array(k.memory.buffer);
    const o = at / 8;
    F[o] = lo[0]; F[o + 1] = lo[1]; F[o + 2] = lo[2]; F[o + 3] = hi[0]; F[o + 4] = hi[1]; F[o + 5] = hi[2];
    const n = k.vpts(desc, g, at, q, depth, state, extra, rich, at + 64, outCap);
    if (n > outCap) { outCap = Math.max(2 * outCap, n); continue; }
    calls++;
    return { a: new Float64Array(k.memory.buffer, at + 64, 4 * n).slice(), n };
  }
}

/** MeshBody.inside for n points (x, y, z from `pts`): into `res` (1 inside). False when there is no kernel here. */
export function insideBlock(b: import("./body").MeshBody, pts: ArrayLike<number>, n: number, res: Uint8Array): boolean {
  let k = kernel();
  if (!k) return false;
  const desc = bodyDesc(k, b);
  if (!desc) return false;
  k = inst!;
  const at = k.room(24 * n + n + 8);
  if (!at) return false;
  const F = new Float64Array(k.memory.buffer, at, 3 * n);
  for (let i = 0; i < 3 * n; i++) F[i] = pts[i];
  k.binside(desc, at, n, at + 24 * n);
  res.set(new Uint8Array(k.memory.buffer, at + 24 * n, n));
  return true;
}
