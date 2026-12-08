// Dynamic motion studies (FRS-mechanisms DY1, FR-DYN-001…036). Pure: the mates of the assembly are the joints, kept
// exactly through the mate solver's own residuals (src/asm/solver.ts mateSystem). Every moving component is a rigid
// body with six velocities (its centre of mass's, and its turn rate, both in world axes). At a state the joints'
// reactions λ come from J M⁻¹ Jᵀ λ = −c − J M⁻¹ F, where c is the second time derivative of the joints' residuals along
// the motion with no acceleration (centripetal terms and motors moving in time), so the accelerations keep the joints.
// A Dormand–Prince 5(4) integrator with error control steps between frames; after each step the positions are put
// back onto the joints with the mate solver and the velocities onto the joints' tangent space (decision D-M1/D-M2).
//
// Units inside: mm, kg, s; forces in kg·mm/s² (= mN), moments in kg·mm²/s² (= mN·mm). Inputs and results are in
// N and N·mm.
import { mateSystem, solve, type Geo, type LiveMate } from "../asm/solver";
import { compose, rotation, translation, applyPoint } from "../asm/math";
import type { AsmDoc, Mate, Tf } from "../asm/types";
import type { V3 } from "../model/types";
import { frameTimes } from "./frames";

/** Standard gravity, mm/s². */
export const G0 = 9806.65;

/** A moving component's mass properties in its part's coordinates: kg, mm, kg·mm² ([xx, yy, zz, xy, yz, zx] of the inertia tensor about the centre of mass). */
export interface DynBody { mass: number; com: V3; inertia: [number, number, number, number, number, number] }

/** A point on a component (part coordinates) or, with `comp` null, a point of the ground (world). */
export interface DynPoint { comp: string | null; p: V3 }

/** Loads, resolved by the caller: N, N/mm, N·s/mm, N·mm. Magnitudes of time are functions of seconds. */
export type DynLoad =
  /** Linear spring and/or damper between two points: tension f = k (l − free) + preload + c l̇ pulls them together. */
  | { id: string; kind: "spring"; a: DynPoint; b: DynPoint; k: number; c: number; free: number; preload?: number }
  /** A force at a point of a component: `dir` world (or part axes when `moving`); with `reaction` the opposite force acts on that component at the same point. */
  | { id: string; kind: "force"; comp: string; p: V3; dir: V3; moving: boolean; mag: (t: number) => number; reaction?: string | null }
  /** A torque on a component about `dir` (world, or part axes when `moving`). */
  | { id: string; kind: "torque"; comp: string; dir: V3; moving: boolean; mag: (t: number) => number; reaction?: string | null };

/** A motor driving a mate by prescribed motion: `lock` is the id of the extra mate that holds it (evaluate.ts axisLock). */
export interface DynDrive { id: string; lock: string; comp: string; other: string; p: V3; d: V3; rotary: boolean }

export interface DynInput {
  doc: AsmDoc;
  geo: (part: string, face: string) => Geo | null;
  faces?: (part: string) => Iterable<Geo>;
  /** Assembly size (mm). */
  size: number;
  /** Mass properties of every component that moves (not fixed), by component id. */
  bodies: Record<string, DynBody>;
  /** Gravity acceleration (mm/s², world), null = off. */
  gravity: V3 | null;
  loads?: DynLoad[];
  /** Extra mates at time t (motors as locks that move with time). */
  extra?: (t: number) => Mate[];
  /** Mate values at time t (motors and keys on distance or angle mates), by mate id. */
  values?: (t: number) => Record<string, number>;
  drives?: DynDrive[];
  duration: number;
  fps: number;
  /** Relative tolerance of a step (default 1e-6). */
  tol?: number;
  /** Starting velocities by component (mm/s, rad/s, world). */
  init?: Record<string, { v?: V3; w?: V3 }>;
  /** The array frames are pushed to (so a caller can read them while the run goes on). */
  sink?: DynFrame[];
  /** Called after each frame; return true to stop (the frames so far are kept). */
  onFrame?: (i: number, t: number) => boolean | void;
}

export interface DynFrame {
  t: number;
  tfs: Record<string, Tf>;
  /** What each mate applies to its second component (or, when that one is fixed, the opposite of what it applies to the first): force N, moment N·mm about that component's centre of mass. */
  react: Record<string, { f: V3; m: V3 }>;
  /** Drive torque N·mm (rotary) or force N (linear) and power W, by drive id. */
  drive: Record<string, { q: number; p: number }>;
  /** Spring/damper tension N and length mm, applied force N, by load id. */
  load: Record<string, { f: number; l?: number }>;
  /** Kinetic, gravity potential and spring energy, J. */
  ke: number; pe: number; se: number;
}

export interface DynResult {
  frames: DynFrame[];
  /** Integrator steps, smallest and mean step (s). */
  steps: number; hMin: number; hMean: number; rejected: number;
  /** Largest joint error over the run (mm, as the solver measures it). */
  mateErr: number;
  /** Total energy drift, % of the largest kinetic energy; null when the study is not conservative. */
  drift: number | null;
  stopped: boolean;
  /** E-DYN-LOCK when the joints could not be kept, with the time. */
  error?: { code: "E-DYN-LOCK"; t: number };
  missing: string[];
}

type M3 = number[][];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scl = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const rotOf = (t: Tf): M3 => [[t[0], t[1], t[2]], [t[4], t[5], t[6]], [t[8], t[9], t[10]]];
const mv = (m: M3, v: V3): V3 => [m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2], m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2], m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2]];
const dirIn = (t: Tf, d: V3): V3 => mv(rotOf(t), d);

function inv3(m: M3): M3 {
  const [a, b, c] = m[0], [d, e, f] = m[1], [g, h, i] = m[2];
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C;
  const k = 1 / det;
  return [[A * k, -(b * i - c * h) * k, (b * f - c * e) * k], [B * k, (a * i - c * g) * k, -(a * f - c * d) * k], [C * k, -(a * h - b * g) * k, (a * e - b * d) * k]];
}
/** World inertia R I Rᵀ. */
function worldInertia(t: Tf, I: DynBody["inertia"]): M3 {
  const R = rotOf(t), S = [[I[0], I[3], I[5]], [I[3], I[1], I[4]], [I[5], I[4], I[2]]];
  const RS = R.map(r => [0, 1, 2].map(j => r[0] * S[0][j] + r[1] * S[1][j] + r[2] * S[2][j]));
  return RS.map(r => [0, 1, 2].map(j => r[0] * R[j][0] + r[1] * R[j][1] + r[2] * R[j][2]));
}
/** A transform moved by a translation d after turning by the rotation vector θ about point c. */
function shifted(t: Tf, c: V3, d: V3, th: V3): Tf {
  const a = len(th);
  const r = a > 1e-300 ? compose(rotation(c, scl(th, 1 / a), a), t) : t;
  return d[0] || d[1] || d[2] ? compose(translation(d), r) : r;
}
/** dexp⁻¹: the rate of a rotation vector θ that turns at ω (world). */
function dexpInv(th: V3, w: V3): V3 {
  const a = len(th), tw = cross(th, w), ttw = cross(th, tw);
  const k = a < 1e-4 ? 1 / 12 + (a * a) / 720 : (1 - (a / 2) / Math.tan(a / 2)) / (a * a);
  return [w[0] - tw[0] / 2 + k * ttw[0], w[1] - tw[1] / 2 + k * ttw[1], w[2] - tw[2] / 2 + k * ttw[2]];
}

/** Gaussian elimination with partial pivoting on a copy (A square), b in place returned. */
function solveSym(A: number[][], b: number[]): number[] {
  const m = b.length;
  if (!m) return [];
  let mx = 0;
  for (let i = 0; i < m; i++) mx = Math.max(mx, Math.abs(A[i][i]));
  const eps = 1e-11 * (mx || 1);
  const M = A.map((r, i) => { const row = r.slice(); row[i] += eps; row.push(b[i]); return row; });
  for (let c = 0; c < m; c++) {
    let p = c;
    for (let i = c + 1; i < m; i++) if (Math.abs(M[i][c]) > Math.abs(M[p][c])) p = i;
    [M[c], M[p]] = [M[p], M[c]];
    const piv = M[c][c];
    if (Math.abs(piv) < 1e-300) continue;
    for (let i = c + 1; i < m; i++) {
      const f = M[i][c] / piv;
      if (f) for (let k = c; k <= m; k++) M[i][k] -= f * M[c][k];
    }
  }
  const x = new Array(m).fill(0);
  for (let i = m - 1; i >= 0; i--) {
    let s = M[i][m];
    for (let k = i + 1; k < m; k++) s -= M[i][k] * x[k];
    x[i] = Math.abs(M[i][i]) < 1e-300 ? 0 : s / M[i][i];
  }
  return x;
}

// Dormand–Prince 5(4) coefficients.
const DP_C = [0, 1 / 5, 3 / 10, 4 / 5, 8 / 9, 1, 1];
const DP_A = [
  [],
  [1 / 5],
  [3 / 40, 9 / 40],
  [44 / 45, -56 / 15, 32 / 9],
  [19372 / 6561, -25360 / 2187, 64448 / 6561, -212 / 729],
  [9017 / 3168, -355 / 33, 46732 / 5247, 49 / 176, -5103 / 18656],
  [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84],
];
const DP_B = [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84, 0];
const DP_E = [71 / 57600, 0, -71 / 16695, 71 / 1920, -17253 / 339200, 22 / 525, -1 / 40];

/** Runs a dynamic study from the components' current places to `duration`, a frame every 1/fps. */
export function simulate(inp: DynInput): DynResult {
  const doc0 = inp.doc;
  /** The document with the mate values of time t. */
  const docAt = (t: number): AsmDoc => {
    const v = inp.values?.(t);
    if (!v || !Object.keys(v).length) return doc0;
    return { ...doc0, mates: (doc0.mates ?? []).map(m => (m.id in v ? { ...m, value: v[m.id] } : m)) };
  };
  const doc = doc0;
  const L = Math.max(1, inp.size);
  const tol = inp.tol ?? 1e-6;
  const comps = doc.components.filter(c => !c.suppressed);
  const vars = comps.filter(c => !c.fixed && inp.bodies[c.id]).map(c => c.id);
  const col = new Map(vars.map((id, i) => [id, i]));
  const n = vars.length, N = 6 * n;
  const body = vars.map(id => inp.bodies[id]);
  const loads = inp.loads ?? [];
  const drives = inp.drives ?? [];
  const g = inp.gravity;

  // The joints at time t (extra mates move with time); a system per distinct time, kept for the last few.
  const sysCache = new Map<number, ReturnType<typeof mateSystem>>();
  const sysAt = (t: number) => {
    let s = sysCache.get(t);
    if (!s) {
      s = mateSystem({ doc: docAt(t), geo: inp.geo, faces: inp.faces, size: L, extra: inp.extra?.(t) });
      if (sysCache.size > 24) sysCache.delete(sysCache.keys().next().value!);
      sysCache.set(t, s);
    }
    return s;
  };
  const missing = sysAt(0).missing;
  const comOf = (tfs: Record<string, Tf>, i: number) => applyPoint(tfs[vars[i]], body[i].com);

  /** Residual rows and their offsets per live mate. */
  const rowsAt = (sys: ReturnType<typeof mateSystem>, tfs: Record<string, Tf>, br: ReturnType<ReturnType<typeof mateSystem>["branches"]>) => {
    const at: number[] = [], r: number[] = [];
    for (const l of sys.live) { at.push(r.length); r.push(...sys.resOf(l, tfs, br)); }
    return { r, at };
  };

  /** The Jacobian of the rows over the six velocities of each moving component (rows × N). */
  const jacobian = (sys: ReturnType<typeof mateSystem>, tfs: Record<string, Tf>, br: ReturnType<ReturnType<typeof mateSystem>["branches"]>, m: number, at: number[]) => {
    const J: number[][] = Array.from({ length: m }, () => new Array(N).fill(0));
    const h = 1e-6 * L, ha = 1e-6;
    sys.live.forEach((l, k) => {
      for (const c of new Set([l.ca, l.cb, l.cc, l.cd])) {
        const i = c === undefined ? undefined : col.get(c);
        if (i === undefined) continue;
        const id = vars[i], com = comOf(tfs, i);
        for (let j = 0; j < 6; j++) {
          const e: V3 = [0, 0, 0];
          e[j % 3] = 1;
          const step = j < 3 ? h : ha;
          const tp = { ...tfs, [id]: j < 3 ? shifted(tfs[id], com, scl(e, h), [0, 0, 0]) : shifted(tfs[id], com, [0, 0, 0], scl(e, ha)) };
          const tm = { ...tfs, [id]: j < 3 ? shifted(tfs[id], com, scl(e, -h), [0, 0, 0]) : shifted(tfs[id], com, [0, 0, 0], scl(e, -ha)) };
          const r1 = sys.resOf(l, tp, br), r2 = sys.resOf(l, tm, br);
          for (let q = 0; q < r1.length && q < r2.length; q++) J[at[k] + q][6 * i + j] = (r1[q] - r2[q]) / (2 * step);
        }
      }
    });
    return J;
  };

  /** Every moving component carried along with no acceleration for s seconds. */
  const coast = (tfs: Record<string, Tf>, vel: Float64Array, s: number) => {
    const out = { ...tfs };
    for (let i = 0; i < n; i++) {
      const v: V3 = [vel[6 * i], vel[6 * i + 1], vel[6 * i + 2]], w: V3 = [vel[6 * i + 3], vel[6 * i + 4], vel[6 * i + 5]];
      out[vars[i]] = shifted(tfs[vars[i]], comOf(tfs, i), scl(v, s), scl(w, s));
    }
    return out;
  };

  const unit = (d: V3) => { const l = len(d) || 1; return scl(d, 1 / l); };
  const pointAt = (tfs: Record<string, Tf>, q: DynPoint): V3 => (q.comp ? applyPoint(tfs[q.comp], q.p) : q.p);
  /** Velocity of a point of a component (world). */
  const pointVel = (tfs: Record<string, Tf>, vel: Float64Array, q: DynPoint, at: V3): V3 => {
    const i = q.comp ? col.get(q.comp) : undefined;
    if (i === undefined) return [0, 0, 0];
    const v: V3 = [vel[6 * i], vel[6 * i + 1], vel[6 * i + 2]], w: V3 = [vel[6 * i + 3], vel[6 * i + 4], vel[6 * i + 5]];
    return add(v, cross(w, sub(at, comOf(tfs, i))));
  };

  /** Applied forces (gravity, loads, gyroscopic terms) as a 6N vector, plus each load's tension or size. */
  const applied = (t: number, tfs: Record<string, Tf>, vel: Float64Array, Iw: M3[]) => {
    const F = new Float64Array(N);
    const loadOut: Record<string, { f: number; l?: number }> = {};
    const push = (comp: string | null | undefined, at: V3, f: V3, m?: V3) => {
      const i = comp ? col.get(comp) : undefined;
      if (i === undefined) return;
      const r = sub(at, comOf(tfs, i)), mm = add(cross(r, f), m ?? [0, 0, 0]);
      for (let k = 0; k < 3; k++) { F[6 * i + k] += f[k]; F[6 * i + 3 + k] += mm[k]; }
    };
    for (let i = 0; i < n; i++) {
      if (g) for (let k = 0; k < 3; k++) F[6 * i + k] += body[i].mass * g[k];
      const w: V3 = [vel[6 * i + 3], vel[6 * i + 4], vel[6 * i + 5]], gy = cross(w, mv(Iw[i], w));
      for (let k = 0; k < 3; k++) F[6 * i + 3 + k] -= gy[k];
    }
    for (const ld of loads) {
      if (ld.kind === "spring") {
        const pa = pointAt(tfs, ld.a), pb = pointAt(tfs, ld.b), d = sub(pb, pa), l = len(d), u = l > 1e-12 ? scl(d, 1 / l) : [0, 0, 1] as V3;
        const rate = dot(sub(pointVel(tfs, vel, ld.b, pb), pointVel(tfs, vel, ld.a, pa)), u);
        const f = ld.k * (l - ld.free) + (ld.preload ?? 0) + ld.c * rate; // N
        loadOut[ld.id] = { f, l };
        push(ld.a.comp, pa, scl(u, f * 1e3));
        push(ld.b.comp, pb, scl(u, -f * 1e3));
      } else {
        const tf = tfs[ld.comp], dir = unit(ld.moving && tf ? dirIn(tf, ld.dir) : ld.dir), mag = ld.mag(t);
        loadOut[ld.id] = { f: mag };
        if (ld.kind === "force") {
          const at = tf ? applyPoint(tf, ld.p) : ld.p, f = scl(dir, mag * 1e3);
          push(ld.comp, at, f);
          if (ld.reaction) push(ld.reaction, at, scl(f, -1));
        } else {
          const m = scl(dir, mag * 1e3), c = col.get(ld.comp), at = c === undefined ? [0, 0, 0] as V3 : comOf(tfs, c);
          push(ld.comp, at, [0, 0, 0], m);
          if (ld.reaction) { const c2 = col.get(ld.reaction); push(ld.reaction, c2 === undefined ? at : comOf(tfs, c2), [0, 0, 0], scl(m, -1)); }
        }
      }
    }
    return { F, loadOut };
  };

  const invMass = (tfs: Record<string, Tf>) => {
    const Iw = vars.map((id, i) => worldInertia(tfs[id], body[i].inertia));
    return { Iw, Ii: Iw.map(inv3) };
  };
  /** M⁻¹ x for a 6N vector. */
  const minv = (Ii: M3[], x: ArrayLike<number>, out = new Float64Array(N)) => {
    for (let i = 0; i < n; i++) {
      const im = 1 / body[i].mass;
      for (let k = 0; k < 3; k++) out[6 * i + k] = x[6 * i + k] * im;
      const r = mv(Ii[i], [x[6 * i + 3], x[6 * i + 4], x[6 * i + 5]]);
      for (let k = 0; k < 3; k++) out[6 * i + 3 + k] = r[k];
    }
    return out;
  };
  /** J M⁻¹ Jᵀ. */
  const jmj = (J: number[][], Ii: M3[]) => {
    const MJ = J.map(row => minv(Ii, row));
    return J.map(row => MJ.map(mr => { let s = 0; for (let k = 0; k < N; k++) if (row[k]) s += row[k] * mr[k]; return s; }));
  };

  /** Accelerations at a state, with the joints' multipliers. */
  const accel = (t: number, tfs: Record<string, Tf>, vel: Float64Array, want = false) => {
    const sys = sysAt(t);
    const br = sys.branches(tfs);
    const { r, at } = rowsAt(sys, tfs, br);
    const m = r.length;
    const { Iw, Ii } = invMass(tfs);
    const { F, loadOut } = applied(t, tfs, vel, Iw);
    const a0 = minv(Ii, F);
    if (!m) return { a: a0, lam: [] as number[], J: [] as number[][], at, sys, F, loadOut };
    const J = jacobian(sys, tfs, br, m, at);
    // c = d²/ds² of the rows along the motion with no acceleration (and the joints moving in time).
    let sp = 0;
    for (let i = 0; i < n; i++) sp = Math.max(sp, Math.hypot(vel[6 * i], vel[6 * i + 1], vel[6 * i + 2]), L * Math.hypot(vel[6 * i + 3], vel[6 * i + 4], vel[6 * i + 5]));
    const s0 = Math.min(1e-3, sp > 0 ? (1e-3 * L) / sp : 1e-3);
    const rp = sysAt(t + s0).rows(coast(tfs, vel, s0), br), rm = sysAt(t - s0).rows(coast(tfs, vel, -s0), br);
    const c = r.map((v, q) => (rp[q] - 2 * v + rm[q]) / (s0 * s0));
    const A = jmj(J, Ii);
    const b = J.map((row, q) => { let s = c[q]; for (let k = 0; k < N; k++) if (row[k]) s += row[k] * a0[k]; return -s; });
    const lam = solveSym(A, b);
    const JtL = new Float64Array(N);
    J.forEach((row, q) => { if (lam[q]) for (let k = 0; k < N; k++) if (row[k]) JtL[k] += row[k] * lam[q]; });
    const da = minv(Ii, JtL);
    for (let k = 0; k < N; k++) a0[k] += da[k];
    return want ? { a: a0, lam, J, at, sys, F, loadOut } : { a: a0, lam, J, at, sys, F, loadOut };
  };

  // State: the frame's transforms (base), and per step the shift (x, θ per component) plus velocities.
  let tfs: Record<string, Tf> = {};
  for (const c of doc.components) tfs[c.id] = c.tf.slice() as Tf;
  let vel = new Float64Array(N);
  for (let i = 0; i < n; i++) {
    const s = inp.init?.[vars[i]];
    if (s?.v) for (let k = 0; k < 3; k++) vel[6 * i + k] = s.v[k];
    if (s?.w) for (let k = 0; k < 3; k++) vel[6 * i + 3 + k] = s.w[k];
  }

  /** Puts positions back on the joints (mate solver from here, rotations about each centre of mass); false when it cannot. */
  const projectPos = (t: number) => {
    const sys = sysAt(t);
    if (!sys.live.length) return true;
    const br = sys.branches(tfs);
    const r = sys.rows(tfs, br);
    if (r.every(v => Math.abs(v) < 1e-9 * L)) return true;
    const res = solve({ doc: docAt(t), geo: inp.geo, faces: inp.faces, size: L, extra: inp.extra?.(t), start: tfs, dof: false, centre: part => {
      const c = comps.find(cc => cc.part === part && col.has(cc.id));
      return c ? inp.bodies[c.id].com : [0, 0, 0];
    } });
    if (!res.ok) return false;
    tfs = { ...tfs, ...res.tfs };
    return true;
  };
  /** Velocities onto the joints' tangent space at time t (M-weighted, so momentum the joints allow is kept). */
  const projectVel = (t: number) => {
    const sys = sysAt(t);
    if (!sys.live.length) return;
    const br = sys.branches(tfs);
    const { r, at } = rowsAt(sys, tfs, br);
    const m = r.length;
    if (!m) return;
    const J = jacobian(sys, tfs, br, m, at);
    const dt = 1e-4;
    const rp = sysAt(t + dt).rows(tfs, br), rm = sysAt(t - dt).rows(tfs, br);
    const e = J.map((row, q) => { let s = (rp[q] - rm[q]) / (2 * dt); for (let k = 0; k < N; k++) if (row[k]) s += row[k] * vel[k]; return -s; });
    const { Ii } = invMass(tfs);
    const lam = solveSym(jmj(J, Ii), e);
    const JtL = new Float64Array(N);
    J.forEach((row, q) => { if (lam[q]) for (let k = 0; k < N; k++) if (row[k]) JtL[k] += row[k] * lam[q]; });
    const dv = minv(Ii, JtL);
    for (let k = 0; k < N; k++) vel[k] += dv[k];
  };

  const energies = (st: Record<string, Tf>, v: Float64Array) => {
    let ke = 0, pe = 0, se = 0;
    const { Iw } = invMass(st);
    for (let i = 0; i < n; i++) {
      const vv: V3 = [v[6 * i], v[6 * i + 1], v[6 * i + 2]], w: V3 = [v[6 * i + 3], v[6 * i + 4], v[6 * i + 5]];
      ke += 0.5 * body[i].mass * dot(vv, vv) + 0.5 * dot(w, mv(Iw[i], w));
      if (g) pe -= body[i].mass * dot(g, comOf(st, i));
    }
    for (const ld of loads) if (ld.kind === "spring") {
      const l = len(sub(pointAt(st, ld.b), pointAt(st, ld.a))), x = l - ld.free;
      se += (0.5 * ld.k * x * x + (ld.preload ?? 0) * x) * 1e3; // N·mm → kg·mm²/s²
    }
    // kg·mm²/s² → J
    return { ke: ke * 1e-6, pe: pe * 1e-6, se: se * 1e-6 };
  };

  const frameOf = (t: number): DynFrame => {
    const res = accel(t, tfs, vel, true);
    const react: DynFrame["react"] = {};
    const { J, lam, at, sys } = res;
    sys.live.forEach((l: LiveMate, k: number) => {
      const end = k + 1 < at.length ? at[k + 1] : lam.length;
      const ib = col.get(l.cb), ia = col.get(l.ca);
      const i = ib ?? ia, sign = ib !== undefined ? 1 : -1;
      if (i === undefined) return;
      const f: V3 = [0, 0, 0], m: V3 = [0, 0, 0];
      for (let q = at[k]; q < end; q++) for (let kk = 0; kk < 3; kk++) { f[kk] += J[q][6 * i + kk] * lam[q]; m[kk] += J[q][6 * i + 3 + kk] * lam[q]; }
      // A mate whose two references are on one component still counts once (ia === ib).
      react[l.m.id] = { f: scl(f, sign * 1e-3), m: scl(m, sign * 1e-3) };
    });
    const drive: DynFrame["drive"] = {};
    for (const d of drives) {
      const rr = react[d.lock], i = col.get(d.comp), o = col.get(d.other);
      if (!rr || i === undefined) { drive[d.id] = { q: 0, p: 0 }; continue; }
      const u = unit(d.d);
      // What the motor applies to its component, about (or along) its axis.
      const com = comOf(tfs, i), mAxis = add(rr.m, cross(sub(com, d.p), rr.f));
      const q = d.rotary ? dot(mAxis, u) : dot(rr.f, u);
      const rel = (k0: number) => { let s = 0; for (let kk = 0; kk < 3; kk++) s += vel[6 * i + k0 + kk] * u[kk] - (o !== undefined ? vel[6 * o + k0 + kk] * u[kk] : 0); return s; };
      const p = d.rotary ? q * rel(3) * 1e-3 : q * rel(0) * 1e-3; // N·mm·rad/s → W; N·mm/s → W
      drive[d.id] = { q, p };
    }
    const e = energies(tfs, vel);
    return { t, tfs: { ...tfs }, react, drive, load: res.loadOut, ...e };
  };

  const out: DynResult = { frames: inp.sink ?? [], steps: 0, hMin: Infinity, hMean: 0, rejected: 0, mateErr: 0, drift: null, stopped: false, missing };
  const conservative = !drives.length && loads.every(l => l.kind === "spring" && l.c === 0) && !inp.extra && !inp.values;
  // The motion study's own frame times (frames.ts): every 1/fps, the last at the study's end.
  const times = frameTimes(inp.duration, inp.fps), frames = times.length - 1;
  const dtFrame = Math.min(inp.duration, 1 / inp.fps);
  if (!projectPos(0)) { out.error = { code: "E-DYN-LOCK", t: 0 }; return out; }
  projectVel(0);
  out.frames.push(frameOf(0));
  if (inp.onFrame?.(0, 0)) { out.stopped = true; return out; }

  const atol = (k: number) => {
    // Per state entry: positions (x, θ, then v, ω) scaled to the assembly.
    const part = Math.floor((k % 12) / 3);
    return part === 0 ? tol * L : part === 1 ? tol : part === 2 ? (tol * L) / Math.max(1e-3, dtFrame) : tol / Math.max(1e-3, dtFrame);
  };
  const S = 12 * n;
  /** Transforms of the step's base shifted by the state y. */
  const placed = (base: Record<string, Tf>, coms: V3[], y: Float64Array) => {
    const t2 = { ...base };
    for (let i = 0; i < n; i++) t2[vars[i]] = shifted(base[vars[i]], coms[i], [y[12 * i], y[12 * i + 1], y[12 * i + 2]], [y[12 * i + 3], y[12 * i + 4], y[12 * i + 5]]);
    return t2;
  };
  const deriv = (t: number, base: Record<string, Tf>, coms: V3[], y: Float64Array) => {
    const st = placed(base, coms, y);
    const v = new Float64Array(N);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { v[6 * i + k] = y[12 * i + 6 + k]; v[6 * i + 3 + k] = y[12 * i + 9 + k]; }
    const { a } = accel(t, st, v);
    const dy = new Float64Array(S);
    for (let i = 0; i < n; i++) {
      const th: V3 = [y[12 * i + 3], y[12 * i + 4], y[12 * i + 5]], w: V3 = [v[6 * i + 3], v[6 * i + 4], v[6 * i + 5]], tr = dexpInv(th, w);
      for (let k = 0; k < 3; k++) {
        dy[12 * i + k] = v[6 * i + k];
        dy[12 * i + 3 + k] = tr[k];
        dy[12 * i + 6 + k] = a[6 * i + k];
        dy[12 * i + 9 + k] = a[6 * i + 3 + k];
      }
    }
    return dy;
  };

  let t = 0, h = Math.min(dtFrame, 1e-3), hSum = 0, ke0 = 0, keMax = 0;
  const e0 = out.frames[0];
  const total0 = e0.ke + e0.pe + e0.se;
  keMax = Math.max(keMax, e0.ke);
  let worst = 0;
  for (let f = 1; f <= frames; f++) {
    const tEnd = times[f];
    while (t < tEnd - 1e-12) {
      const hh = Math.min(h, tEnd - t);
      const coms = vars.map((_, i) => comOf(tfs, i));
      const y0 = new Float64Array(S);
      for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { y0[12 * i + 6 + k] = vel[6 * i + k]; y0[12 * i + 9 + k] = vel[6 * i + 3 + k]; }
      const K: Float64Array[] = [];
      for (let s = 0; s < 7; s++) {
        const ys = y0.slice();
        for (let j = 0; j < s; j++) { const a = DP_A[s][j]; if (a) for (let k = 0; k < S; k++) ys[k] += hh * a * K[j][k]; }
        K.push(deriv(t + DP_C[s] * hh, tfs, coms, ys));
      }
      const y5 = y0.slice();
      let err = 0;
      for (let k = 0; k < S; k++) {
        let s5 = 0, se = 0;
        for (let s = 0; s < 7; s++) { s5 += DP_B[s] * K[s][k]; se += DP_E[s] * K[s][k]; }
        y5[k] += hh * s5;
        const sc = atol(k) + tol * Math.max(Math.abs(y0[k]), Math.abs(y5[k]));
        err = Math.max(err, Math.abs(hh * se) / sc);
      }
      if (err > 1 && hh > 1e-9) {
        out.rejected++;
        h = hh * Math.max(0.2, 0.9 * Math.pow(err, -0.2));
        continue;
      }
      if (hh <= 1e-9 && err > 1) { out.error = { code: "E-DYN-LOCK", t }; return finish(); }
      tfs = placed(tfs, coms, y5);
      for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { vel[6 * i + k] = y5[12 * i + 6 + k]; vel[6 * i + 3 + k] = y5[12 * i + 9 + k]; }
      t += hh;
      out.steps++;
      hSum += hh;
      if (hh < tEnd - t + hh - 1e-12 || out.hMin === Infinity) out.hMin = Math.min(out.hMin, hh);
      if (!projectPos(t)) { out.error = { code: "E-DYN-LOCK", t }; return finish(); }
      projectVel(t);
      {
        const sys = sysAt(t), r = sys.rows(tfs, sys.branches(tfs));
        for (const v of r) worst = Math.max(worst, Math.abs(v));
      }
      h = Math.min(dtFrame, hh * Math.min(5, 0.9 * Math.pow(Math.max(err, 1e-10), -0.2)));
    }
    const fr = frameOf(tEnd);
    out.frames.push(fr);
    keMax = Math.max(keMax, fr.ke);
    if (conservative && keMax > 0) ke0 = Math.max(ke0, Math.abs(fr.ke + fr.pe + fr.se - total0));
    if (inp.onFrame?.(f, tEnd)) { out.stopped = true; break; }
  }
  return finish();

  function finish(): DynResult {
    out.hMean = out.steps ? hSum / out.steps : 0;
    if (out.hMin === Infinity) out.hMin = 0;
    out.mateErr = worst;
    out.drift = conservative && keMax > 0 ? (100 * ke0) / keMax : null;
    return out;
  }
}
