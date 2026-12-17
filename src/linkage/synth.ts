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
  /**
   * Slider-crank (LS4): B slides on the line through A0 at angle th0, offset `e` to its left; c and d
   * are then 0 and the "rocker pivot" is the foot of A0 on the line.
   */
  slider?: boolean;
  e?: number;
}

export type MechKind = "four" | "slider";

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
  /** Fixed pivots, a region for them and bar length limits (LS2, in the targets' units). */
  limits?: Limits;
  /**
   * Crank angle at each point (rad, LS3), counted from the first point, increasing, less than one turn
   * from first to last. The crank then turns by these amounts between the points.
   */
  timing?: number[];
  /**
   * Coupler angle at each point (rad, LS3 motion generation); null = free at that point. A tool fixed on
   * the coupler takes these angles; its angle on the coupler is found. At least two are needed.
   */
  orient?: (number | null)[];
  /** Four-bar (default) or slider-crank (LS4). */
  kind?: MechKind;
}

/** What the found four-bar must keep to (FR-LS-011…013). */
export interface Limits {
  /** Crank pivot held here. */
  a0?: Pt;
  /** Rocker pivot held here. */
  b0?: Pt;
  /** Both ground pivots inside this box [x0, y0, x1, y1]. */
  region?: [number, number, number, number];
  /** Longest and shortest bar (crank, coupler, rocker, ground). */
  maxLen?: number;
  minLen?: number;
}

export type LimitMiss = "a0" | "b0" | "region" | "max" | "min";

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
  /** Limits not kept (within LIMIT_TOL of the path size); empty when all are kept or none were set. */
  misses: LimitMiss[];
  /** Largest distance from a target point to where the coupler point is at that point's crank angle. */
  timeDev: number;
  /** Largest coupler angle misfit at the points given one (rad, 0 without angles). */
  angleDev: number;
  /** Angle of the tool on the coupler, from the crank–coupler joint towards the coupler–rocker joint (rad). */
  beta: number;
}

/** A limit counts as kept within this share of the path's size. */
export const LIMIT_TOL = 1e-3;

const TAU = Math.PI * 2;
export const CURVE_SAMPLES = 720;
/** Transmission angle below this is a warning (FR-LS-007). */
export const MU_WARN = (30 * Math.PI) / 180;

export function pose(L: Linkage, th: number): Pose {
  const ax = L.a0[0] + L.a * Math.cos(th);
  const ay = L.a0[1] + L.a * Math.sin(th);
  if (L.slider) return slidePose(L, ax, ay);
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

/** Slider-crank pose: B on the slider line, offset e from A0. */
function slidePose(L: Linkage, ax: number, ay: number): Pose {
  const ux = Math.cos(L.th0), uy = Math.sin(L.th0);
  const nx = -uy, ny = ux;
  const rx = ax - L.a0[0], ry = ay - L.a0[1];
  const axl = rx * ux + ry * uy, ayl = rx * nx + ry * ny;
  const e = L.e ?? 0;
  const dy = e - ayl;
  const raw = dy / L.b;
  const bxl = axl + L.sigma * Math.sqrt(Math.max(0, L.b * L.b - dy * dy));
  const bx = L.a0[0] + bxl * ux + e * nx, by = L.a0[1] + bxl * uy + e * ny;
  const vx = (bx - ax) / L.b, vy = (by - ay) / L.b;
  const ca = Math.cos(L.al), sa = Math.sin(L.al);
  const px = ax + L.p * (vx * ca - vy * sa);
  const py = ay + L.p * (vx * sa + vy * ca);
  return { A: [ax, ay], B: [bx, by], P: [px, py], raw };
}

export function rockerPivot(L: Linkage): Pt {
  if (L.slider) {
    const e = L.e ?? 0;
    return [L.a0[0] - e * Math.sin(L.th0), L.a0[1] + e * Math.cos(L.th0)];
  }
  return [L.a0[0] + L.d * Math.cos(L.th0), L.a0[1] + L.d * Math.sin(L.th0)];
}

/** Crank is the shortest link and s + l ≤ p + q. */
export function isCrankRocker(L: Linkage, margin = 0): boolean {
  if (L.slider) return L.a > 0 && L.a + Math.abs(L.e ?? 0) + margin < L.b;
  const others = [L.b, L.c, L.d];
  const l = Math.max(...others);
  const sum = L.b + L.c + L.d;
  return L.a < Math.min(...others) && L.a + l + margin <= sum - l;
}

/** Transmission angle at a crank angle (0..π/2: how far from straight the coupler and rocker are). */
export function transmission(L: Linkage, th: number): number {
  const q = pose(L, th);
  if (L.slider) {
    // rod against the slider line's normal: 90° when the rod lies along the line
    const n: Pt = [-Math.sin(L.th0), Math.cos(L.th0)];
    const dy = Math.abs((q.B[0] - q.A[0]) * n[0] + (q.B[1] - q.A[1]) * n[1]) / L.b;
    return Math.acos(Math.min(1, dy));
  }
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

const NP = 11; // A0x, A0y, th0, ln a, ln b, ln c, ln d, ln p, al, phi0, beta

interface Problem {
  t: Pt[];
  closed: boolean;
  sigma: 1 | -1;
  dir: 1 | -1;
  /** Limits in the unit frame. */
  lim: Limits;
  /** Crank angles from the first point (LS3); the step parameters are then left out. */
  timing?: number[];
  /** Coupler angles per point (LS3). */
  orient?: (number | null)[];
  /** Slider-crank: x[6] is the offset e (plain), c unused. */
  slider?: boolean;
}

/** Fixed pivots replace their parameters, so they hold exactly. */
function linkOf(x: Float64Array, pb: Problem): Linkage {
  const a0: Pt = pb.lim.a0 ? [pb.lim.a0[0], pb.lim.a0[1]] : [x[0], x[1]];
  if (pb.slider) {
    return {
      a0, th0: x[2], a: Math.exp(x[3]), b: Math.exp(x[4]), c: 0, d: 0,
      p: Math.exp(x[7]), al: x[8], sigma: pb.sigma, slider: true, e: x[6],
    };
  }
  let th0 = x[2], d = Math.exp(x[6]);
  const b0 = pb.lim.b0;
  if (b0) {
    th0 = Math.atan2(b0[1] - a0[1], b0[0] - a0[0]);
    d = Math.max(Math.hypot(b0[0] - a0[0], b0[1] - a0[1]), 1e-9);
  }
  return {
    a0, th0, a: Math.exp(x[3]), b: Math.exp(x[4]), c: Math.exp(x[5]),
    d, p: Math.exp(x[7]), al: x[8], sigma: pb.sigma,
  };
}

/** Parameters a limit holds, left out of the fit. */
function frozenOf(pb: Problem): Set<number> {
  const lim = pb.lim;
  const s = new Set<number>();
  if (lim.a0) { s.add(0); s.add(1); }
  if (lim.b0 && !pb.slider) { s.add(2); s.add(6); }
  if (pb.slider) s.add(5);
  if (!pb.orient) s.add(10);
  return s;
}

/** Angle of the coupler line A → B at a pose. */
export function couplerAngle(q: Pose): number {
  return Math.atan2(q.B[1] - q.A[1], q.B[0] - q.A[0]);
}

/** Angle wrapped to (−π, π]. */
export function wrapAngle(a: number): number {
  a = a % TAU;
  if (a > Math.PI) a -= TAU;
  if (a <= -Math.PI) a += TAU;
  return a;
}

/** Weight of a coupler angle misfit (rad) against a point misfit (unit frame). */
const WO = 0.5;

/** Penalty weight of the region and length limits. */
const WL = 100;

function thetasOf(x: Float64Array, pb: Problem): number[] {
  const n = pb.t.length;
  if (pb.timing) return pb.timing.map(v => x[9] + pb.dir * v);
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
  const L = linkOf(x, pb);
  const th = thetasOf(x, pb);
  const n = pb.t.length;
  let k = 0;
  const o = pb.orient;
  for (let i = 0; i < n; i++) {
    const q = pose(L, th[i]);
    r[k++] = q.P[0] - pb.t[i][0];
    r[k++] = q.P[1] - pb.t[i][1];
    r[k++] = W * Math.max(0, Math.abs(q.raw) - 1);
    const phi = o ? o[i] : null;
    r[3 * n + 20 + i] = phi == null ? 0 : WO * wrapAngle(couplerAngle(q) + x[10] - phi);
  }
  if (L.slider) {
    const e = Math.abs(L.e ?? 0);
    const m = 0.03 * (L.a + L.b + e);
    r[k++] = W * Math.max(0, L.a + e + m - L.b);
    r[k++] = 0;
    r[k++] = W * Math.max(0, 0.02 - L.a);
    for (const v of [L.b, e, 0, L.p]) r[k++] = W * Math.max(0, v - 4);
  } else {
    const l = Math.max(L.b, L.c, L.d);
    const sum = L.a + L.b + L.c + L.d;
    const m = 0.03 * sum;
    r[k++] = W * Math.max(0, L.a + m * 0.5 - Math.min(L.b, L.c, L.d));
    r[k++] = W * Math.max(0, L.a + l + m - (L.b + L.c + L.d - l));
    r[k++] = W * Math.max(0, 0.02 - L.a);
    for (const v of [L.b, L.c, L.d, L.p]) r[k++] = W * Math.max(0, v - 4);
  }
  if (!pb.closed) r[k++] = W * Math.max(0, Math.abs(th[n - 1] - th[0]) - TAU * 0.97);
  else r[k++] = 0;
  k = limitResiduals(L, pb.lim, r, k);
}

/** 12 residuals: region (4 per pivot), longest and shortest bar (2 each, for the worst bars). */
function limitResiduals(L: Linkage, lim: Limits, r: Float64Array, k: number): number {
  const B0 = rockerPivot(L);
  for (const P of L.slider ? [L.a0, null] : [L.a0, B0]) {
    const g = P && lim.region;
    if (!P) { r[k++] = 0; r[k++] = 0; r[k++] = 0; r[k++] = 0; continue; }
    r[k++] = g ? WL * Math.max(0, g[0] - P[0]) : 0;
    r[k++] = g ? WL * Math.max(0, P[0] - g[2]) : 0;
    r[k++] = g ? WL * Math.max(0, g[1] - P[1]) : 0;
    r[k++] = g ? WL * Math.max(0, P[1] - g[3]) : 0;
  }
  const bars = barsOf(L).sort((p, q) => q - p);
  if (L.slider) bars.push(bars[1], bars[0]);
  r[k++] = lim.maxLen != null ? WL * Math.max(0, bars[0] - lim.maxLen) : 0;
  r[k++] = lim.maxLen != null ? WL * Math.max(0, bars[1] - lim.maxLen) : 0;
  r[k++] = lim.minLen != null ? WL * Math.max(0, lim.minLen - bars[3]) : 0;
  r[k++] = lim.minLen != null ? WL * Math.max(0, lim.minLen - bars[2]) : 0;
  return k;
}

/** The bars a length limit applies to: crank and rod of a slider-crank, all four of a four-bar. */
export function barsOf(L: Linkage): number[] {
  return L.slider ? [L.a, L.b] : [L.a, L.b, L.c, L.d];
}

function residualCount(n: number): number {
  return 3 * n + 3 + 4 + 1 + 12 + n;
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
  const frozen = frozenOf(pb);
  residuals(x, pb, r);
  let c = cost(r);
  let lam = 1e-3;
  for (let it = 0; it < iters; it++) {
    for (let j = 0; j < n; j++) {
      if (frozen.has(j)) {
        for (let i = 0; i < m; i++) J[i * n + j] = 0;
        continue;
      }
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

/**
 * Best similarity z q + w onto t (complex arithmetic), weighted. Returns the weighted sum of squared
 * misfits. q[i] goes onto t[i].
 */
function similarity(q: Pt[], t: Pt[], w: number[]): { zr: number; zi: number; wx: number; wy: number; err: number } {
  const n = t.length;
  let qx = 0, qy = 0, tx = 0, ty = 0, sw = 0;
  for (let i = 0; i < n; i++) {
    const s = q[i], wi = w[i];
    qx += wi * s[0]; qy += wi * s[1]; tx += wi * t[i][0]; ty += wi * t[i][1]; sw += wi;
  }
  qx /= sw; qy /= sw; tx /= sw; ty /= sw;
  let nr = 0, ni = 0, den = 0;
  for (let i = 0; i < n; i++) {
    const s = q[i], wi = w[i];
    const ax = s[0] - qx, ay = s[1] - qy;
    const bx = t[i][0] - tx, by = t[i][1] - ty;
    // conj(a) * b
    nr += wi * (ax * bx + ay * by);
    ni += wi * (ax * by - ay * bx);
    den += wi * (ax * ax + ay * ay);
  }
  const zr = nr / (den || 1), zi = ni / (den || 1);
  const wx = tx - (zr * qx - zi * qy), wy = ty - (zr * qy + zi * qx);
  let err = 0;
  for (let i = 0; i < n; i++) {
    const s = q[i];
    const px = zr * s[0] - zi * s[1] + wx, py = zr * s[1] + zi * s[0] + wy;
    err += w[i] * ((px - t[i][0]) ** 2 + (py - t[i][1]) ** 2);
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

/** A random slider-crank in a frame with A0 at 0 and the slider line along X. */
function randomSlider(rand: () => number): Linkage {
  for (;;) {
    const a = 0.1 + 0.4 * rand();
    const e = (rand() * 2 - 1) * 0.8;
    const b = a + Math.abs(e) + 0.2 + 2 * rand();
    const L: Linkage = {
      a0: [0, 0], th0: 0, a, b, c: 0, d: 0, slider: true, e,
      p: 0.2 + 2.3 * rand(), al: (rand() * 2 - 1) * Math.PI, sigma: rand() < 0.5 ? 1 : -1,
    };
    if (isCrankRocker(L, 0.05 * (a + b + Math.abs(e)))) return L;
  }
}

/** Best tool angle on the coupler for coupler angles `ang` (shape) turned by `rot`, and its misfit. */
function orientFit(ang: number[], phi: (number | null)[], rot: number): { beta: number; err: number } {
  let c = 0, sn = 0, m = 0;
  for (let i = 0; i < ang.length; i++) {
    const f = phi[i];
    if (f == null) continue;
    const d = f - ang[i] - rot;
    c += Math.cos(d); sn += Math.sin(d); m++;
  }
  if (!m) return { beta: 0, err: 0 };
  const beta = Math.atan2(sn, c);
  let err = 0;
  for (let i = 0; i < ang.length; i++) {
    const f = phi[i];
    if (f == null) continue;
    const e = wrapAngle(ang[i] + rot + beta - f);
    err += WO * WO * e * e;
  }
  return { beta, err };
}

function startsOf(
  t: Pt[], closed: boolean, rand: () => number, shapes: number, keep: number, lim: Limits,
  timing?: number[], orient?: (number | null)[], slider = false,
): Start[] {
  const n = t.length;
  const out: Start[] = [];
  // fixed pivots go in as heavily weighted pairs: the shape's A0 = (0, 0), B0 = (1, 0)
  const extraQ: Pt[] = [], extraT: Pt[] = [];
  if (lim.a0) { extraQ.push([0, 0]); extraT.push(lim.a0); }
  if (lim.b0 && !slider) { extraQ.push([1, 0]); extraT.push(lim.b0); }
  const tt = [...t, ...extraT];
  const w = [...t.map(() => 1), ...extraT.map(() => 4 * n)];
  const qq: Pt[] = new Array(n + extraQ.length);
  const aa: number[] = new Array(n);
  // with timing the crank angle of each point is set: try several angles for the first point instead of shifts
  const FROMS = 12;
  for (let s = 0; s < shapes; s++) {
    const L = slider ? randomSlider(rand) : randomShape(rand);
    type Best = { sim: ReturnType<typeof similarity>; dir: 1 | -1; sh: number; from: number; beta: number; err: number };
    let best: Best | null = null;
    const consider = (sim: ReturnType<typeof similarity>, dir: 1 | -1, sh: number, from: number) => {
      let beta = 0, err = sim.err;
      if (orient) {
        const f = orientFit(aa, orient, Math.atan2(sim.zi, sim.zr));
        beta = f.beta; err += f.err;
      }
      if (!best || err < best.err) best = { sim, dir, sh, from, beta, err };
    };
    let step = 0;
    if (timing) {
      const f0 = rand() * TAU;
      for (let k = 0; k < FROMS; k++) {
        const from = f0 + (TAU * k) / FROMS;
        for (const dir of [1, -1] as const) {
          for (let i = 0; i < n; i++) {
            const q = pose(L, from + dir * timing[i]);
            qq[i] = q.P; aa[i] = couplerAngle(q);
          }
          for (let e = 0; e < extraQ.length; e++) qq[n + e] = extraQ[e];
          consider(similarity(qq, tt, w), dir, 0, from);
        }
      }
    } else {
      const span = closed ? TAU : TAU * (0.2 + 0.75 * rand());
      const from = rand() * TAU;
      step = closed ? TAU / n : span / (n - 1);
      const q: Pose[] = [];
      for (let j = 0; j < n; j++) q.push(pose(L, from + j * step));
      const shifts = closed ? n : 1;
      for (const dir of [1, -1] as const) {
        for (let sh = 0; sh < shifts; sh++) {
          for (let i = 0; i < n; i++) {
            const j = (i + sh) % n;
            const qj = q[dir > 0 ? j : (closed ? (n - j) % n : n - 1 - i)];
            qq[i] = qj.P; aa[i] = couplerAngle(qj);
          }
          for (let e = 0; e < extraQ.length; e++) qq[n + e] = extraQ[e];
          consider(similarity(qq, tt, w), dir, sh, from);
        }
      }
    }
    const bb = best as Best | null;
    if (!bb) continue;
    const { zr, zi, wx, wy } = bb.sim;
    const k = Math.hypot(zr, zi);
    if (!(k > 1e-6)) continue;
    const rot = Math.atan2(zi, zr);
    const x = new Float64Array(NP + (timing ? 0 : n - 1));
    x[0] = wx; x[1] = wy; x[2] = rot;
    x[3] = Math.log(L.a * k); x[4] = Math.log(L.b * k);
    x[5] = slider ? 0 : Math.log(L.c * k);
    x[6] = slider ? (L.e ?? 0) * k : Math.log(L.d * k); x[7] = Math.log(L.p * k); x[8] = L.al;
    if (timing) x[9] = bb.from + rot;
    else {
      // crank angle of target 0
      const j0 = bb.dir > 0 ? bb.sh % n : closed ? (n - bb.sh % n) % n : n - 1;
      x[9] = bb.from + j0 * step + rot;
      if (closed) for (let i = 0; i < n - 1; i++) x[NP + i] = 0;
      else for (let i = 0; i < n - 1; i++) x[NP + i] = Math.log(step);
    }
    x[10] = bb.beta;
    const pb: Problem = { t, closed, sigma: L.sigma, dir: bb.dir, lim, timing, orient, slider };
    // the region and length limits count against a start as they will in the fit
    const r = new Float64Array(12);
    limitResiduals(linkOf(x, pb), lim, r, 0);
    out.push({ x, pb, err: bb.err + (n * cost(r)) / (WL * WL) });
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
export function measure(
  L: Linkage, thetas: number[], dir: 1 | -1, t: Pt[], closed: boolean,
  orient?: (number | null)[], beta = 0,
): Omit<SynthResult, "linkage" | "thetas" | "dir"> {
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
  let timeDev = 0, angleDev = 0;
  t.forEach((p, i) => {
    const q = pose(L, thetas[i]);
    timeDev = Math.max(timeDev, Math.hypot(q.P[0] - p[0], q.P[1] - p[1]));
    const f = orient?.[i];
    if (f != null) angleDev = Math.max(angleDev, Math.abs(wrapAngle(couplerAngle(q) + beta - f)));
  });
  return { pointDev, pathDev, grashof: isCrankRocker(L), minMu, curve, misses: [], timeDev, angleDev, beta: orient ? wrapAngle(beta) : 0 };
}

/** Limits a linkage does not keep, within `tol` (targets' units). */
export function limitMisses(L: Linkage, lim: Limits | undefined, tol: number): LimitMiss[] {
  if (!lim) return [];
  const out: LimitMiss[] = [];
  const B0 = rockerPivot(L);
  const far = (p: Pt, q: Pt) => Math.hypot(p[0] - q[0], p[1] - q[1]) > tol;
  if (lim.a0 && far(L.a0, lim.a0)) out.push("a0");
  if (lim.b0 && !L.slider && far(B0, lim.b0)) out.push("b0");
  const g = lim.region;
  if (g && (L.slider ? [L.a0] : [L.a0, B0]).some(P => P[0] < g[0] - tol || P[0] > g[2] + tol || P[1] < g[1] - tol || P[1] > g[3] + tol)) out.push("region");
  const bars = barsOf(L);
  if (lim.maxLen != null && Math.max(...bars) > lim.maxLen + tol) out.push("max");
  if (lim.minLen != null && Math.min(...bars) < lim.minLen - tol) out.push("min");
  return out;
}

/** The limits moved into the unit frame of the targets. */
function unitLimits(lim: Limits | undefined, f: Frame): Limits {
  if (!lim) return {};
  const u = (p: Pt): Pt => [(p[0] - f.cx) / f.s, (p[1] - f.cy) / f.s];
  const out: Limits = {};
  if (lim.a0) out.a0 = u(lim.a0);
  if (lim.b0) out.b0 = u(lim.b0);
  if (lim.region) {
    const [x0, y0, x1, y1] = lim.region;
    const p = u([Math.min(x0, x1), Math.min(y0, y1)]), q = u([Math.max(x0, x1), Math.max(y0, y1)]);
    out.region = [p[0], p[1], q[0], q[1]];
  }
  if (lim.maxLen != null) out.maxLen = lim.maxLen / f.s;
  if (lim.minLen != null) out.minLen = lim.minLen / f.s;
  return out;
}

/** Why limits cannot all hold, before any search (E-LS-… codes), or null. */
export function limitProblem(lim: Limits | undefined): string | null {
  if (!lim) return null;
  if (lim.maxLen != null && !(lim.maxLen > 0)) return "E-LS-MAXLEN";
  if (lim.minLen != null && !(lim.minLen > 0)) return "E-LS-MINLEN";
  if (lim.maxLen != null && lim.minLen != null && lim.minLen > lim.maxLen) return "E-LS-LENS";
  if (lim.a0 && lim.b0 && Math.hypot(lim.a0[0] - lim.b0[0], lim.a0[1] - lim.b0[1]) < 1e-9) return "E-LS-SAMEPIVOT";
  const g = lim.region;
  if (g && (Math.abs(g[2] - g[0]) < 1e-9 || Math.abs(g[3] - g[1]) < 1e-9)) return "E-LS-REGION";
  const out = (P: Pt) => P[0] < Math.min(g![0], g![2]) || P[0] > Math.max(g![0], g![2]) || P[1] < Math.min(g![1], g![3]) || P[1] > Math.max(g![1], g![3]);
  if (g && ((lim.a0 && out(lim.a0)) || (lim.b0 && out(lim.b0)))) return "E-LS-PIVOTOUT";
  if (lim.a0 && lim.b0 && lim.maxLen != null && Math.hypot(lim.a0[0] - lim.b0[0], lim.a0[1] - lim.b0[1]) > lim.maxLen) return "E-LS-GROUNDLONG";
  if (lim.a0 && lim.b0 && lim.minLen != null && Math.hypot(lim.a0[0] - lim.b0[0], lim.a0[1] - lim.b0[1]) < lim.minLen) return "E-LS-GROUNDSHORT";
  if (g && lim.minLen != null && Math.hypot(g[2] - g[0], g[3] - g[1]) < lim.minLen) return "E-LS-GROUNDSHORT";
  return null;
}

function toWorld(L: Linkage, f: Frame): Linkage {
  return {
    ...L,
    a0: [L.a0[0] * f.s + f.cx, L.a0[1] * f.s + f.cy],
    a: L.a * f.s, b: L.b * f.s, c: L.c * f.s, d: L.d * f.s, p: L.p * f.s,
    ...(L.slider ? { e: (L.e ?? 0) * f.s } : {}),
  };
}

function sameLinkage(p: SynthResult, q: SynthResult, size: number): boolean {
  const tol = 0.02 * size;
  return (
    Math.abs(p.linkage.a - q.linkage.a) < tol && Math.abs(p.linkage.b - q.linkage.b) < tol &&
    Math.abs(p.linkage.c - q.linkage.c) < tol && Math.abs(p.linkage.d - q.linkage.d) < tol &&
    Math.abs((p.linkage.e ?? 0) - (q.linkage.e ?? 0)) < tol &&
    Math.abs(wrapAngle(p.linkage.th0 - q.linkage.th0)) * size < tol &&
    Math.hypot(p.linkage.a0[0] - q.linkage.a0[0], p.linkage.a0[1] - q.linkage.a0[1]) < tol
  );
}

/** Ranking: misfit first, a poor transmission angle counts against. With timing the points must be met at their own crank angles. */
export function score(r: SynthResult, size: number, timed = false): number {
  const fit = Math.max(timed ? (r.timeDev ?? r.pointDev) : r.pointDev, r.pathDev * 0.5) / size + (r.angleDev || 0) * 0.1;
  const mu = r.minMu < MU_WARN ? (MU_WARN - r.minMu) * 0.05 : 0;
  const big = (0.0005 * (r.linkage.a + r.linkage.b + r.linkage.c + r.linkage.d + Math.abs(r.linkage.e ?? 0) + r.linkage.p)) / size;
  return fit + mu + big + (r.grashof ? 0 : 1) + (r.misses.length ? 1 : 0);
}

export class SynthStopped extends Error {
  constructor() {
    super("SYNTH_STOPPED");
  }
}

/** Why crank angles per point cannot be used (E-LS-TIMING), or null. */
export function timingProblem(timing: number[] | undefined, n: number): string | null {
  if (!timing) return null;
  if (timing.length !== n || timing.some(v => !Number.isFinite(v))) return "E-LS-TIMING";
  for (let i = 1; i < n; i++) if (!(timing[i] > timing[i - 1])) return "E-LS-TIMING";
  if (timing[n - 1] - timing[0] >= TAU - 1e-9) return "E-LS-TIMING";
  return null;
}

/** Why coupler angles per point cannot be used (E-LS-ORIENT), or null. */
export function orientProblem(orient: (number | null)[] | undefined, n: number): string | null {
  if (!orient) return null;
  if (orient.length !== n || orient.some(v => v != null && !Number.isFinite(v))) return "E-LS-ORIENT";
  if (orient.filter(v => v != null).length < 2) return "E-LS-ORIENT";
  return null;
}

/** Slider-crank coupler angles: two are always met (the rod turns freely), so three are needed. */
export function sliderOrientProblem(orient: (number | null)[] | undefined): string | null {
  if (!orient || !orient.some(v => v != null)) return null;
  return orient.filter(v => v != null).length < 3 ? "E-LS-ORIENT3" : null;
}

/** Find four-bars whose coupler point passes through `pts` (≥ 5 points), best first. */
export function synthesize(pts: Pt[], o: SynthOptions): SynthResult[] {
  if (pts.length < 5) throw new Error("E-LS-POINTS");
  const tp = timingProblem(o.timing, pts.length) ?? orientProblem(o.orient, pts.length);
  if (tp) throw new Error(tp);
  const slider = o.kind === "slider";
  if (slider) {
    const sp = sliderOrientProblem(o.orient);
    if (sp) throw new Error(sp);
  }
  const timing = o.timing ? o.timing.map(v => v - o.timing![0]) : undefined;
  const orient = o.orient && o.orient.some(v => v != null) ? o.orient : undefined;
  const f = frameOf(pts);
  const t: Pt[] = pts.map(([x, y]) => [(x - f.cx) / f.s, (y - f.cy) / f.s]);
  let limits: Limits | undefined = o.limits;
  if (slider && limits) {
    const { b0: _b0, ...rest } = limits;
    limits = rest;
  }
  const bad = limitProblem(limits);
  if (bad) throw new Error(bad);
  const lim = unitLimits(limits, f);
  const rand = rng(o.seed ?? 1);
  // Limits cut out most random shapes, so a wider search pays (measured: D step with A0 fixed 5.2 → 4.8 %).
  const limited = !!(limits && Object.keys(limits).length);
  const rough = o.rough ?? (limited ? 96 : 48);
  const fine = o.fine ?? (limited ? 20 : 10);
  const starts = startsOf(t, o.closed, rand, o.shapes ?? (limited ? 10000 : 3000), rough, lim, timing, orient, slider);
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
    const Lu = linkOf(s.x, s.pb);
    const L = toWorld(Lu, f);
    if (limits?.a0) L.a0 = [limits.a0[0], limits.a0[1]];
    if (limits?.b0) {
      const b0 = limits.b0;
      L.th0 = Math.atan2(b0[1] - L.a0[1], b0[0] - L.a0[0]);
      L.d = Math.hypot(b0[0] - L.a0[0], b0[1] - L.a0[1]);
    }
    const thetas = thetasOf(s.x, s.pb);
    const m = measure(L, thetas, s.pb.dir, pts, o.closed, orient, s.x[10]);
    m.misses = limitMisses(L, limits, LIMIT_TOL * f.s);
    results.push({ linkage: L, thetas, dir: s.pb.dir, ...m });
    tick(0.5 + (0.5 * (i + 1)) / best.length);
  });
  results.sort((p, q) => score(p, f.s, !!timing) - score(q, f.s, !!timing));
  const out: SynthResult[] = [];
  for (const r of results) {
    if (out.some((q) => sameLinkage(q, r, f.s))) continue;
    out.push(r);
    if (out.length >= (o.results ?? 5)) break;
  }
  return out;
}
