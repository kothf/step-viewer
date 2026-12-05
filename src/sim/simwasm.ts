// Structural and thermal analysis: element matrix loops in WebAssembly with SIMD (native/sim-kernel, Rust). Each
// thread makes its own instance with its own memory; the loops copy their points in and the finished block out.
// The kernel makes the same numbers as the TypeScript loops, bit for bit, so they are only the fallback where
// WebAssembly cannot be had (and in tests, `setSimKernel(false)`).

import { SIM_KERNEL } from "./simKernel.wasm";

interface SimKernel {
  memory: WebAssembly.Memory;
  room(bytes: number): number;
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
  volume(pts: number, n: number, cx: number, cy: number, cz: number, s: number, p: number, nb: number, lam: number, mu: number, out: number, scratch: number): void;
}

let inst: SimKernel | null | undefined, off = false, calls = 0;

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
