/**
 * Four-bar path synthesis (docs/FRS-linkage.md): find a crank-rocker whose coupler point passes
 * through target points, with free timing. Pure, no DOM.
 *
 * Linkage: crank pivot A0, rocker pivot B0 = A0 + d (cos th0, sin th0), crank A0–A (a), coupler
 * A–B (b), rocker B0–B (c), coupler point P = A + p · rot(dir A→B, al). sigma picks the branch.
 */

export type Pt = [number, number];

export interface Linkage {
  a0: Pt;
  th0: number;
  a: number;
  b: number;
  c: number;
  d: number;
  p: number;
  al: number;
  sigma: 1 | -1;
}

export interface Pose {
  A: Pt;
  B: Pt;
  P: Pt;
  /** cos of the coupler–rocker angle at B (clamped); |raw| > 1 = cannot assemble. */
  raw: number;
}

export interface SynthOptions {
  closed: boolean;
  seed?: number;
  /** Random shapes tried before fitting. */
  shapes?: number;
  /** Starts fitted roughly / refined. */
  rough?: number;
  fine?: number;
  /** How many results to return. */
  results?: number;
  /** Called with 0..1 now and then; return false to stop. */
  progress?: (done: number) => boolean | void;
}

export interface SynthResult {
  linkage: Linkage;
  /** Crank angle at each target point. */
  thetas: number[];
  /** Turning direction of the crank from point to point (+1 = anticlockwise). */
  dir: 1 | -1;
  /** Largest distance from a target point to the coupler curve. */
  pointDev: number;
  /** Largest distance from the run of the curve between the points to the target path. */
  pathDev: number;
  grashof: boolean;
  /** Smallest transmission angle over a turn (rad, 0..π/2). */
  minMu: number;
  /** Coupler curve, 720 points over one turn. */
  curve: Pt[];
}

const TAU = Math.PI * 2;
export const CURVE_SAMPLES = 720;
/** Transmission angle below this is a warning (FR-LS-007). */
export const MU_WARN = (30 * Math.PI) / 180;

export function pose(L: Linkage, th: number): Pose {
  const ax = L.a0[0] + L.a * Math.cos(th);
  const ay = L.a0[1] + L.a * Math.sin(th);
  const bx0 = L.a0[0] + L.d * Math.cos(L.th0);
  const by0 = L.a0[1] + L.d * Math.sin(L.th0);
  const ex = bx0 - ax, ey = by0 - ay;
  const e = Math.hypot(ex, ey) || 1e-12;
  const raw = (L.b * L.b + e * e - L.c * L.c) / (2 * L.b * e);
  const cg = Math.max(-1, Math.min(1, raw));
  const g = L.sigma * Math.acos(cg);
  const ux = ex / e, uy = ey / e;
  const cs = Math.cos(g), sn = Math.sin(g);
  const vx = ux * cs - uy * sn, vy = ux * sn + uy * cs;
  const bx = ax + L.b * vx, by = ay + L.b * vy;
  const ca = Math.cos(L.al), sa = Math.sin(L.al);
  const px = ax + L.p * (vx * ca - vy * sa);
  const py = ay + L.p * (vx * sa + vy * ca);
  return { A: [ax, ay], B: [bx, by], P: [px, py], raw };
}

export function rockerPivot(L: Linkage): Pt {
  return [L.a0[0] + L.d * Math.cos(L.th0), L.a0[1] + L.d * Math.sin(L.th0)];
}

/** Crank is the shortest link and s + l ≤ p + q. */
export function isCrankRocker(L: Linkage, margin = 0): boolean {
  const others = [L.b, L.c, L.d];
  const l = Math.max(...others);
  const sum = L.b + L.c + L.d;
  return L.a < Math.min(...others) && L.a + l + margin <= sum - l;
}

/** Transmission angle at a crank angle (0..π/2: how far from straight the coupler and rocker are). */
export function transmission(L: Linkage, th: number): number {
  const q = pose(L, th);
  const B0 = rockerPivot(L);
  const ux = q.A[0] - q.B[0], uy = q.A[1] - q.B[1];
  const vx = B0[0] - q.B[0], vy = B0[1] - q.B[1];
  const c = (ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1);
  const mu = Math.acos(Math.max(-1, Math.min(1, c)));
  return Math.min(mu, Math.PI - mu);
}

export function couplerCurve(L: Linkage, n = CURVE_SAMPLES, from = 0): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) out.push(pose(L, from + (TAU * i) / n).P);
  return out;
}

/** Seeded random numbers (mulberry32). */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------------- fitting ---------------- */

interface Frame {
  cx: number;
  cy: number;
  s: number;
}

/** Targets in unit size: centred on their box, box diagonal 1. */
function frameOf(pts: Pt[]): Frame {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) {
    x0 = Math.min(x0, x); x1 = Math.max(x1, x);
    y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, s: Math.hypot(x1 - x0, y1 - y0) || 1 };
}

const NP = 10; // A0x, A0y, th0, ln a, ln b, ln c, ln d, ln p, al, phi0

interface Problem {
  t: Pt[];
  closed: boolean;
  sigma: 1 | -1;
  dir: 1 | -1;
}

function linkOf(x: Float64Array, sigma: 1 | -1): Linkage {
  return {
    a0: [x[0], x[1]], th0: x[2], a: Math.exp(x[3]), b: Math.exp(x[4]), c: Math.exp(x[5]),
    d: Math.exp(x[6]), p: Math.exp(x[7]), al: x[8], sigma,
  };
}

function thetasOf(x: Float64Array, pb: Problem): number[] {
  const n = pb.t.length;
  const th: number[] = [x[9]];
  if (pb.closed) {
    let sum = 1; // the wrap step back to the first point has weight 1
    for (let k = 0; k < n - 1; k++) sum += Math.exp(x[NP + k]);
    let acc = 0;
    for (let k = 0; k < n - 1; k++) {
      acc += Math.exp(x[NP + k]);
      th.push(x[9] + (pb.dir * TAU * acc) / sum);
    }
  } else {
    let acc = 0;
    for (let k = 0; k < n - 1; k++) {
      acc += Math.exp(x[NP + k]);
      th.push(x[9] + pb.dir * acc);
    }
  }
  return th;
}

const W = 10;

function residuals(x: Float64Array, pb: Problem, r: Float64Array): void {
  const L = linkOf(x, pb.sigma);
  const th = thetasOf(x, pb);
  const n = pb.t.length;
  let k = 0;
  for (let i = 0; i < n; i++) {
    const q = pose(L, th[i]);
    r[k++] = q.P[0] - pb.t[i][0];
    r[k++] = q.P[1] - pb.t[i][1];
    r[k++] = W * Math.max(0, Math.abs(q.raw) - 1);
  }
  const l = Math.max(L.b, L.c, L.d);
  const sum = L.a + L.b + L.c + L.d;
  const m = 0.03 * sum;
  r[k++] = W * Math.max(0, L.a + m * 0.5 - Math.min(L.b, L.c, L.d));
  r[k++] = W * Math.max(0, L.a + l + m - (L.b + L.c + L.d - l));
  r[k++] = W * Math.max(0, 0.02 - L.a);
  for (const v of [L.b, L.c, L.d, L.p]) r[k++] = W * Math.max(0, v - 4);
  if (!pb.closed) r[k++] = W * Math.max(0, Math.abs(th[n - 1] - th[0]) - TAU * 0.97);
  else r[k++] = 0;
}

function residualCount(n: number): number {
  return 3 * n + 3 + 4 + 1;
}

function cost(r: Float64Array): number {
  let s = 0;
  for (let i = 0; i < r.length; i++) s += r[i] * r[i];
  return s;
}

/** Solve A x = b for symmetric positive definite A (n × n, row-major) by Cholesky; false if it fails. */
function cholSolve(A: Float64Array, b: Float64Array, n: number): boolean {
  for (let j = 0; j < n; j++) {
    let s = A[j * n + j];
    for (let k = 0; k < j; k++) s -= A[j * n + k] * A[j * n + k];
    if (!(s > 0)) return false;
    const d = Math.sqrt(s);
    A[j * n + j] = d;
    for (let i = j + 1; i < n; i++) {
      let t = A[i * n + j];
      for (let k = 0; k < j; k++) t -= A[i * n + k] * A[j * n + k];
      A[i * n + j] = t / d;
    }
  }
  for (let i = 0; i < n; i++) {
    let t = b[i];
    for (let k = 0; k < i; k++) t -= A[i * n + k] * b[k];
    b[i] = t / A[i * n + i];
  }
  for (let i = n - 1; i >= 0; i--) {
    let t = b[i];
    for (let k = i + 1; k < n; k++) t -= A[k * n + i] * b[k];
    b[i] = t / A[i * n + i];
  }
  return true;
}

/** Levenberg–Marquardt with a forward-difference Jacobian. Returns the final cost. */
function lm(x: Float64Array, pb: Problem, iters: number): number {
  const n = x.length;
  const m = residualCount(pb.t.length);
  const r = new Float64Array(m), r2 = new Float64Array(m);
  const J = new Float64Array(m * n);
  const A = new Float64Array(n * n), g = new Float64Array(n), dx = new Float64Array(n);
  const xt = new Float64Array(n);
  residuals(x, pb, r);
  let c = cost(r);
  let lam = 1e-3;
  for (let it = 0; it < iters; it++) {
    for (let j = 0; j < n; j++) {
      const h = 1e-7 * Math.max(1, Math.abs(x[j]));
      const keep = x[j];
      x[j] = keep + h;
      residuals(x, pb, r2);
      x[j] = keep;
      for (let i = 0; i < m; i++) J[i * n + j] = (r2[i] - r[i]) / h;
    }
    g.fill(0);
    A.fill(0);
    for (let i = 0; i < m; i++) {
      const ri = r[i];
      if (ri === 0 && J[i * n] === 0) {
        // still add the row: penalties may switch on
      }
      for (let j = 0; j < n; j++) {
        const Jij = J[i * n + j];
        if (Jij === 0) continue;
        g[j] += Jij * ri;
        for (let k = 0; k <= j; k++) A[j * n + k] += Jij * J[i * n + k];
      }
    }
    let improved = false;
    for (let tries = 0; tries < 8; tries++) {
      const M = new Float64Array(n * n);
      for (let j = 0; j < n; j++) {
        for (let k = 0; k <= j; k++) M[j * n + k] = A[j * n + k];
        M[j * n + j] += lam * (A[j * n + j] + 1e-6);
        dx[j] = -g[j];
      }
      if (cholSolve(M, dx, n)) {
        for (let j = 0; j < n; j++) xt[j] = x[j] + dx[j];
        residuals(xt, pb, r2);
        const c2 = cost(r2);
        if (c2 < c) {
          x.set(xt);
          r.set(r2);
          const rel = (c - c2) / (c || 1);
          c = c2;
          lam = Math.max(lam / 3, 1e-9);
          improved = true;
          if (rel < 1e-10) return c;
          break;
        }
      }
      lam *= 4;
    }
    if (!improved || c < 1e-24) break;
  }
  return c;
}

/* ---------------- starts ---------------- */

interface Start {
  x: Float64Array;
  pb: Problem;
  err: number;
}

/** Best similarity z q + w onto t (complex arithmetic). Returns sum of squared misfits. */
function similarity(q: Pt[], t: Pt[], order: number[]): { zr: number; zi: number; wx: number; wy: number; err: number } {
  const n = t.length;
  let qx = 0, qy = 0, tx = 0, ty = 0;
  for (let i = 0; i < n; i++) {
    const s = q[order[i]];
    qx += s[0]; qy += s[1]; tx += t[i][0]; ty += t[i][1];
  }
  qx /= n; qy /= n; tx /= n; ty /= n;
  let nr = 0, ni = 0, den = 0;
  for (let i = 0; i < n; i++) {
    const s = q[order[i]];
    const ax = s[0] - qx, ay = s[1] - qy;
    const bx = t[i][0] - tx, by = t[i][1] - ty;
    // conj(a) * b
    nr += ax * bx + ay * by;
    ni += ax * by - ay * bx;
    den += ax * ax + ay * ay;
  }
  const zr = nr / (den || 1), zi = ni / (den || 1);
  const wx = tx - (zr * qx - zi * qy), wy = ty - (zr * qy + zi * qx);
  let err = 0;
  for (let i = 0; i < n; i++) {
    const s = q[order[i]];
    const px = zr * s[0] - zi * s[1] + wx, py = zr * s[1] + zi * s[0] + wy;
    err += (px - t[i][0]) ** 2 + (py - t[i][1]) ** 2;
  }
  return { zr, zi, wx, wy, err };
}

/** A random crank-rocker in a frame with A0 at 0, B0 at (1, 0). */
function randomShape(rand: () => number): Linkage {
  for (;;) {
    const a = 0.1 + 0.45 * rand();
    const b = 0.5 + 2 * rand();
    const c = 0.4 + 1.8 * rand();
    const L: Linkage = {
      a0: [0, 0], th0: 0, a, b, c, d: 1,
      p: 0.2 + 2.3 * rand(), al: (rand() * 2 - 1) * Math.PI, sigma: rand() < 0.5 ? 1 : -1,
    };
    if (isCrankRocker(L, 0.05 * (a + b + c + 1))) return L;
  }
}

function startsOf(t: Pt[], closed: boolean, rand: () => number, shapes: number, keep: number): Start[] {
  const n = t.length;
  const out: Start[] = [];
  const order = new Array<number>(n);
  for (let s = 0; s < shapes; s++) {
    const L = randomShape(rand);
    const span = closed ? TAU : TAU * (0.2 + 0.75 * rand());
    const from = rand() * TAU;
    const step = closed ? TAU / n : span / (n - 1);
    const q: Pt[] = [];
    for (let j = 0; j < n; j++) q.push(pose(L, from + j * step).P);
    let best: { sim: ReturnType<typeof similarity>; dir: 1 | -1; sh: number } | null = null;
    const shifts = closed ? n : 1;
    for (const dir of [1, -1] as const) {
      for (let sh = 0; sh < shifts; sh++) {
        for (let i = 0; i < n; i++) {
          const j = (i + sh) % n;
          order[i] = dir > 0 ? j : (closed ? (n - j) % n : n - 1 - i);
        }
        const sim = similarity(q, t, order);
        if (!best || sim.err < best.sim.err) best = { sim, dir, sh };
      }
    }
    if (!best) continue;
    const { zr, zi, wx, wy } = best.sim;
    const k = Math.hypot(zr, zi);
    if (!(k > 1e-6)) continue;
    const rot = Math.atan2(zi, zr);
    // crank angle of target 0
    const j0 = best.dir > 0 ? best.sh % n : closed ? (n - best.sh % n) % n : n - 1;
    const x = new Float64Array(NP + n - 1);
    x[0] = wx; x[1] = wy; x[2] = rot;
    x[3] = Math.log(L.a * k); x[4] = Math.log(L.b * k); x[5] = Math.log(L.c * k);
    x[6] = Math.log(L.d * k); x[7] = Math.log(L.p * k); x[8] = L.al;
    x[9] = from + j0 * step + rot;
    if (closed) for (let i = 0; i < n - 1; i++) x[NP + i] = 0;
    else for (let i = 0; i < n - 1; i++) x[NP + i] = Math.log(step);
    out.push({ x, pb: { t, closed, sigma: L.sigma, dir: best.dir }, err: best.sim.err });
  }
  out.sort((p, q) => p.err - q.err);
  return out.slice(0, keep);
}

/* ---------------- measuring ---------------- */

function segDist(p: Pt, a: Pt, b: Pt): number {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  let u = l2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2 : 0;
  u = Math.max(0, Math.min(1, u));
  return Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy);
}

function polyDist(p: Pt, poly: Pt[], closed: boolean): number {
  let m = Infinity;
  const n = poly.length;
  for (let i = 0; i < (closed ? n : n - 1); i++) m = Math.min(m, segDist(p, poly[i], poly[(i + 1) % n]));
  return m;
}

/** Numbers of a found linkage against the targets (all in the targets' units). */
export function measure(L: Linkage, thetas: number[], dir: 1 | -1, t: Pt[], closed: boolean): Omit<SynthResult, "linkage" | "thetas" | "dir"> {
  const curve = couplerCurve(L);
  let pointDev = 0;
  for (const p of t) {
    let m = Infinity;
    for (let i = 0; i < curve.length; i++) m = Math.min(m, segDist(p, curve[i], curve[(i + 1) % curve.length]));
    pointDev = Math.max(pointDev, m);
  }
  // the run of the curve between the first and last point (all of it when closed)
  const run: Pt[] = [];
  const span = closed ? TAU : thetas[thetas.length - 1] - thetas[0];
  const steps = Math.max(8, Math.ceil((Math.abs(span) / TAU) * CURVE_SAMPLES));
  for (let i = 0; i <= steps; i++) run.push(pose(L, thetas[0] + (span * i) / steps).P);
  let pathDev = 0;
  for (const p of run) pathDev = Math.max(pathDev, polyDist(p, t, closed));
  let minMu = Math.PI / 2;
  for (let i = 0; i < 360; i++) minMu = Math.min(minMu, transmission(L, (TAU * i) / 360));
  void dir;
  return { pointDev, pathDev, grashof: isCrankRocker(L), minMu, curve };
}

function toWorld(L: Linkage, f: Frame): Linkage {
  return {
    ...L,
    a0: [L.a0[0] * f.s + f.cx, L.a0[1] * f.s + f.cy],
    a: L.a * f.s, b: L.b * f.s, c: L.c * f.s, d: L.d * f.s, p: L.p * f.s,
  };
}

function sameLinkage(p: SynthResult, q: SynthResult, size: number): boolean {
  const tol = 0.02 * size;
  return (
    Math.abs(p.linkage.a - q.linkage.a) < tol && Math.abs(p.linkage.b - q.linkage.b) < tol &&
    Math.abs(p.linkage.c - q.linkage.c) < tol && Math.abs(p.linkage.d - q.linkage.d) < tol &&
    Math.hypot(p.linkage.a0[0] - q.linkage.a0[0], p.linkage.a0[1] - q.linkage.a0[1]) < tol
  );
}

/** Ranking: misfit first, a poor transmission angle counts against. */
export function score(r: SynthResult, size: number): number {
  const fit = Math.max(r.pointDev, r.pathDev * 0.5) / size;
  const mu = r.minMu < MU_WARN ? (MU_WARN - r.minMu) * 0.05 : 0;
  const big = (0.0005 * (r.linkage.a + r.linkage.b + r.linkage.c + r.linkage.d + r.linkage.p)) / size;
  return fit + mu + big + (r.grashof ? 0 : 1);
}

export class SynthStopped extends Error {
  constructor() {
    super("SYNTH_STOPPED");
  }
}

/** Find four-bars whose coupler point passes through `pts` (≥ 5 points), best first. */
export function synthesize(pts: Pt[], o: SynthOptions): SynthResult[] {
  if (pts.length < 5) throw new Error("E-LS-POINTS");
  const f = frameOf(pts);
  const t: Pt[] = pts.map(([x, y]) => [(x - f.cx) / f.s, (y - f.cy) / f.s]);
  const rand = rng(o.seed ?? 1);
  const rough = o.rough ?? 48;
  const fine = o.fine ?? 10;
  const starts = startsOf(t, o.closed, rand, o.shapes ?? 3000, rough);
  const tick = (v: number) => {
    if (o.progress && o.progress(v) === false) throw new SynthStopped();
  };
  tick(0.05);
  const fitted: { x: Float64Array; pb: Problem; c: number }[] = [];
  starts.forEach((s, i) => {
    const c = lm(s.x, s.pb, 40);
    fitted.push({ x: s.x, pb: s.pb, c });
    tick(0.05 + (0.45 * (i + 1)) / starts.length);
  });
  fitted.sort((p, q) => p.c - q.c);
  const best = fitted.slice(0, fine);
  const results: SynthResult[] = [];
  best.forEach((s, i) => {
    lm(s.x, s.pb, 400);
    const Lu = linkOf(s.x, s.pb.sigma);
    const L = toWorld(Lu, f);
    const thetas = thetasOf(s.x, s.pb);
    const m = measure(L, thetas, s.pb.dir, pts, o.closed);
    results.push({ linkage: L, thetas, dir: s.pb.dir, ...m });
    tick(0.5 + (0.5 * (i + 1)) / best.length);
  });
  results.sort((p, q) => score(p, f.s) - score(q, f.s));
  const out: SynthResult[] = [];
  for (const r of results) {
    if (out.some((q) => sameLinkage(q, r, f.s))) continue;
    out.push(r);
    if (out.length >= (o.results ?? 5)) break;
  }
  return out;
}
