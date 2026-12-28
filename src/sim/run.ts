// Structural analysis (FR-SOL-010, FR-STU-020): a study turned into a solver problem, and the passes.
// Pure: runs in the solver worker and in node tests.

import { outputTimes, profileBreaks, profileFactor, profileStep, type PowerProfile } from "./transient";
import { MeshBody, insideOf } from "./body";
import { solveStatic, staticMemory, memoryBudget, momentField, triArea, triNormals, type Bolt, type BoltResult, type Weld, type WeldResult, type Connector, type ConnectorResult, type FaceMass, type Contact, type Load, type Reaction, type Support, type TempField, type StaticResult, type StaticProblem } from "./static";
import { printField, type PrintField, type PrintSettings } from "./print";
import { makeGrid, type Grid } from "./grid";
import { boxState, gridTrianglePoints, type Inside } from "./quad";
import { hollows, splitAt } from "./hollows";
import { DEFAULT_AMBIENT, DEFAULT_REF, MODAL_PASSES, keepsSplit, enclosureFactor, fanSpeed, GRAVITY, MAX_REFINE, PACKAGE_MIN_POWER, compOf, isThermalType, type Study, type StudyEdge, type StudyPoint } from "./types";
import { contactPatch, facingPatch, intoPatch, nearPatch } from "../thermal/study";
import { airMean, forcedH, keepBuild, kmapMean, ktFactor, solveThermal, takeBuild, thermalMemory, transientThermal, type SinkFlow, type ThermalContact, type ThermalLink, type ThermalSink, type ThermalSource, type ThermalExchange, type ExchangeFlow, type KMap } from "./thermal";
import { viewFactor, faceViews, type FaceView } from "./viewfactor";
import { progress, progressPass } from "./progress";

/** The body for the solver: the kernel's triangles with each one's face, and the face names. */
export interface SimBody {
  tris: Float64Array;
  face: Int32Array;
  names: string[];
  lo: number[];
  hi: number[];
}

/** The body without the faces `drop` names: their triangles go and their names are blanked, so nothing can refer to them (face indices stay). */
export function withoutFaces(body: SimBody, drop: (name: string) => boolean): SimBody {
  const gone = body.names.map(drop), nt = body.face.length;
  if (!gone.some(Boolean)) return body;
  let n = 0;
  for (let t = 0; t < nt; t++) if (!gone[body.face[t]]) n++;
  const tris = new Float64Array(9 * n), face = new Int32Array(n);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  let o = 0;
  for (let t = 0; t < nt; t++) {
    if (gone[body.face[t]]) continue;
    for (let k = 0; k < 9; k++) { const v = body.tris[9 * t + k]; tris[9 * o + k] = v; if (v < lo[k % 3]) lo[k % 3] = v; if (v > hi[k % 3]) hi[k % 3] = v; }
    face[o++] = body.face[t];
  }
  return { tris, face, names: body.names.map((s, i) => (gone[i] ? "" : s)), lo: n ? lo : [...body.lo], hi: n ? hi : [...body.hi] };
}

export interface SimMaterial { name: string; /** MPa */ E: number; nu: number; /** t/mm³ */ rho: number; /** MPa */ sy?: number; su?: number }

export interface StudyProblem {
  fixed: Support[];
  loads: Load[];
  gravity?: number[];
  /** A centrifugal load: the axis line, rad/s and rad/s². */
  spin?: { p: number[]; axis: number[]; omega: number; alpha: number };
  /**
   * Items that cannot be solved as they are: E-SIM-REF (face gone), E-SIM-EMPTY (nothing picked), E-SIM-HINGE,
   * E-SIM-SPRING (an elastic support without stiffness), E-SIM-AXIS (a centrifugal load's faces have no one axis),
   * E-SIM-ONESPIN (a second centrifugal load), E-SIM-BEARING (a bearing load whose force lies along the axis).
   */
  problems: { id: string; code: "E-SIM-REF" | "E-SIM-EMPTY" | "E-SIM-HINGE" | "E-SIM-SPRING" | "E-SIM-AXIS" | "E-SIM-ONESPIN" | "E-SIM-BEARING" | "E-SIM-ONETEMP" }[];
  /** Local accuracy (FR-SOL-012): the elements meeting these triangles start `level` degrees higher. */
  refine?: { tris: Float64Array; level: number }[];
  /** Inertia relief: no supports, the loads are balanced by the body's inertia. */
  relief?: boolean;
  /** Large deflection (FR-SOL-040): the load followed in steps. */
  large?: boolean;
  /** Plasticity (FR-SOL-041): the slope past yield, MPa (0 = none); the yield strength comes with the material. */
  plastic?: { et: number };
  /** Which study item each entry of `fixed` is. */
  supportIds: string[];
  /** Connectors between two sets of faces and masses spread over faces (FR-CON-023), with the connectors' ids. */
  connectors?: Connector[];
  connectorIds?: string[];
  masses?: FaceMass[];
  /**
   * Thermal expansion (FR-LOAD-011): the stress-free temperature °C, a uniform temperature (else a thermal
   * study's result, given in `RunInput.temp`), and the surface its traction acts on: every face but those whose
   * motion fixed, sliding, hinge, held-direction and displacement supports hold.
   */
  thermo?: { ref: number; uniform?: number; from?: string; tris: Float64Array; id: string };
  /**
   * Pressure from flow (FR-FCPL-010): `loads[at]` acts on every face; the UI samples flow study `from` over `tris`
   * and gives the load its `field` before solving (faces the fluid does not touch take none).
   */
  flowp?: { at: number; from: string; id: string; tris: Float64Array }[];
}

const oneName = new WeakMap<SimBody, Int32Array>();
/**
 * Each triangle's face, with the faces of one name counted as one (the first of them): a hole that a slot cuts
 * in two keeps one name for both walls, and is picked, shown and counted as one face.
 */
function faceOf(b: SimBody): Int32Array {
  let f = oneName.get(b);
  if (!f) {
    const first = b.names.map(n => (n ? b.names.indexOf(n) : -1));
    f = first.every((v, i) => v < 0 || v === i) ? b.face : Int32Array.from(b.face, v => (first[v] >= 0 ? first[v] : v));
    oneName.set(b, f);
  }
  return f;
}

export function trisOf(b: SimBody, names: string[]): Float64Array | null {
  const want = new Set<number>(), face = faceOf(b);
  for (const n of names) { const i = b.names.indexOf(n); if (i < 0) return null; want.add(i); }
  const out: number[] = [];
  for (let t = 0; t < face.length; t++) if (want.has(face[t])) for (let k = 0; k < 9; k++) out.push(b.tris[9 * t + k]);
  return Float64Array.from(out);
}

const vkey = (t: ArrayLike<number>, o: number, q: number) => `${Math.round(t[o] / q)},${Math.round(t[o + 1] / q)},${Math.round(t[o + 2] / q)}`;
const quantum = (b: SimBody) => 1e-7 * Math.max(b.hi[0] - b.lo[0], b.hi[1] - b.lo[1], b.hi[2] - b.lo[2], 1e-9);

/**
 * Spot weld points for the solver (6 numbers each): the point, and the direction into the body at the face
 * it is on (against the normal of that face's nearest triangle). Null when a face is gone.
 */
export function spotPoints(b: SimBody, pts: { faces: string[]; at: number[] }[]): Float64Array | null {
  const T = b.tris, out: number[] = [], face = faceOf(b);
  for (const p of pts) {
    const f = b.names.indexOf(p.faces[0]);
    if (f < 0) return null;
    let best = Infinity, bt = -1;
    for (let t = 0; t < face.length; t++) {
      if (face[t] !== f) continue;
      const o = 9 * t;
      const d = Math.hypot((T[o] + T[o + 3] + T[o + 6]) / 3 - p.at[0], (T[o + 1] + T[o + 4] + T[o + 7]) / 3 - p.at[1], (T[o + 2] + T[o + 5] + T[o + 8]) / 3 - p.at[2]);
      if (d < best) { best = d; bt = t; }
    }
    if (bt < 0) return null;
    const o = 9 * bt, ux = T[o + 3] - T[o], uy = T[o + 4] - T[o + 1], uz = T[o + 5] - T[o + 2], vx = T[o + 6] - T[o], vy = T[o + 7] - T[o + 1], vz = T[o + 8] - T[o + 2];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], l = Math.hypot(n[0], n[1], n[2]) || 1;
    out.push(p.at[0], p.at[1], p.at[2], -n[0] / l, -n[1] / l, -n[2] / l);
  }
  return Float64Array.from(out);
}

/**
 * The edge two faces share, as segments of 9 numbers: both ends and a direction into the body (against the
 * two faces' normals). Null when a face is gone, empty when they share no edge.
 */
export function edgeLines(b: SimBody, fa: string, fb: string): Float64Array | null {
  const ia = b.names.indexOf(fa), ib = b.names.indexOf(fb);
  if (ia < 0 || ib < 0) return null;
  if (ia === ib) return new Float64Array(0);
  const q = quantum(b), T = b.tris, nrm = triNormals(T), face = faceOf(b);
  const sides = new Map<string, number>();
  const each = (f: number, fn: (key: string, t: number, o0: number, o1: number) => void) => {
    for (let t = 0; t < face.length; t++) {
      if (face[t] !== f) continue;
      const k = [0, 1, 2].map(v => vkey(T, 9 * t + 3 * v, q));
      for (let e = 0; e < 3; e++) {
        const i = e, j = (e + 1) % 3;
        fn(k[i] < k[j] ? `${k[i]}|${k[j]}` : `${k[j]}|${k[i]}`, t, 9 * t + 3 * i, 9 * t + 3 * j);
      }
    }
  };
  each(ib, (key, t) => { sides.set(key, t); });
  const out: number[] = [];
  each(ia, (key, t, o0, o1) => {
    const u = sides.get(key);
    if (u === undefined) return;
    const d = [0, 1, 2].map(c => -(nrm[3 * t + c] + nrm[3 * u + c]));
    const l = Math.hypot(d[0], d[1], d[2]) || 1;
    out.push(T[o0], T[o0 + 1], T[o0 + 2], T[o1], T[o1 + 1], T[o1 + 2], d[0] / l, d[1] / l, d[2] / l);
  });
  return Float64Array.from(out);
}

/**
 * The corner where the faces meet nearest `at`: position and a direction into the body (against the normals
 * of the triangles around it). Null when a face is gone or they share no point.
 */
export function cornerPoint(b: SimBody, faces: string[], at: ArrayLike<number>): number[] | null {
  const ids = faces.map(n => b.names.indexOf(n));
  if (!ids.length || ids.some(i => i < 0)) return null;
  const q = quantum(b), T = b.tris, face = faceOf(b);
  const seen = new Map<string, { mask: Set<number>; o: number }>();
  for (let t = 0; t < face.length; t++) {
    if (!ids.includes(face[t])) continue;
    for (let v = 0; v < 3; v++) {
      const k = vkey(T, 9 * t + 3 * v, q);
      let r = seen.get(k);
      if (!r) seen.set(k, r = { mask: new Set(), o: 9 * t + 3 * v });
      r.mask.add(face[t]);
    }
  }
  const want = new Set(ids).size;
  let best = -1, bd = Infinity, bk = "";
  for (const [k, r] of seen) {
    if (r.mask.size < want) continue;
    const d = Math.hypot(T[r.o] - at[0], T[r.o + 1] - at[1], T[r.o + 2] - at[2]);
    if (d < bd) { bd = d; best = r.o; bk = k; }
  }
  if (best < 0) return null;
  const nrm = triNormals(T), d = [0, 0, 0];
  for (let t = 0; t < b.face.length; t++) for (let v = 0; v < 3; v++)
    if (vkey(T, 9 * t + 3 * v, q) === bk) for (let c = 0; c < 3; c++) d[c] -= nrm[3 * t + c];
  const l = Math.hypot(d[0], d[1], d[2]) || 1;
  return [T[best], T[best + 1], T[best + 2], d[0] / l, d[1] / l, d[2] / l];
}

/** The axis of a round face from its triangles: the direction most square to every normal. */
export function axisOf(tris: ArrayLike<number>): number[] | null {
  const n = triNormals(tris), a = triNormals(tris, true);
  const S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let t = 0; t < a.length; t++) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) S[i][j] += a[t] * n[3 * t + i] * n[3 * t + j];
  // smallest eigenvector by inverse-free power iteration on (tr·I − S)
  const tr = S[0][0] + S[1][1] + S[2][2];
  if (!(tr > 0)) return null;
  let best: number[] | null = null, bv = Infinity;
  for (const start of [[1, 0.3, 0.2], [0.2, 1, 0.3], [0.3, 0.2, 1]]) {
    let v = start;
    for (let it = 0; it < 200; it++) {
      const w = [0, 1, 2].map(i => tr * v[i] - (S[i][0] * v[0] + S[i][1] * v[1] + S[i][2] * v[2]));
      const l = Math.hypot(w[0], w[1], w[2]);
      if (!(l > 0)) break;
      v = w.map(x => x / l);
    }
    const q = [0, 1, 2].reduce((s, i) => s + v[i] * (S[i][0] * v[0] + S[i][1] * v[1] + S[i][2] * v[2]), 0);
    if (q < bv) { bv = q; best = v; }
  }
  // a flat face has two such directions, a sphere none: only a clear single one is an axis
  if (!best || bv > 1e-4 * tr) return null;
  let v = [1, 0.7, 0.4], top = 0;
  for (let it = 0; it < 200; it++) {
    const w = [0, 1, 2].map(i => S[i][0] * v[0] + S[i][1] * v[1] + S[i][2] * v[2]);
    top = Math.hypot(w[0], w[1], w[2]);
    if (!(top > 0)) break;
    v = w.map(x => x / top);
  }
  return tr - top - bv > 0.02 * tr ? best : null;
}

/** An axis direction turned to point the way of its largest component: towards +X, +Y or +Z. */
export function positiveAxis(a: ArrayLike<number>): number[] {
  let k = 0;
  for (let i = 1; i < 3; i++) if (Math.abs(a[i]) > Math.abs(a[k]) + 1e-9) k = i;
  const s = a[k] < 0 ? -1 : 1;
  return [s * a[0], s * a[1], s * a[2]];
}

/** Eigenvalues (ascending) and vectors of a symmetric n × n matrix, by Jacobi rotations. */
function symEigen(S: number[][]): { v: number; x: number[] }[] {
  const n = S.length, A = S.map(r => r.slice()), V: number[][] = S.map((_, i) => S.map((_, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0, dia = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { if (i === j) dia += A[i][i] ** 2; else off += A[i][j] ** 2; }
    if (off <= 1e-28 * dia) break;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      if (A[p][q] === 0) continue;
      const h = (A[q][q] - A[p][p]) / (2 * A[p][q]), t = (h >= 0 ? 1 : -1) / (Math.abs(h) + Math.sqrt(h * h + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < n; k++) { const x = A[k][p], y = A[k][q]; A[k][p] = c * x - s * y; A[k][q] = s * x + c * y; }
      for (let k = 0; k < n; k++) { const x = A[p][k], y = A[q][k]; A[p][k] = c * x - s * y; A[q][k] = s * x + c * y; }
      for (let k = 0; k < n; k++) { const x = V[k][p], y = V[k][q]; V[k][p] = c * x - s * y; V[k][q] = s * x + c * y; }
    }
  }
  return A.map((r, i) => ({ v: r[i], x: V.map(row => row[i]) })).sort((a, b) => a.v - b.v);
}

/**
 * The axis of any turned face (a cone, a fillet round an edge, a revolved profile): the one line every normal line
 * meets. In line coordinates a normal line (n, c × n) meets the axis (a, p × a) when a·(c × n) + n·(p × a) = 0, so the
 * axis is the smallest eigenvector of the sum of those rows. A flat face and a ball have many such lines: none is given.
 */
function turnedAxis(tris: ArrayLike<number>): { p: number[]; axis: number[] } | null {
  // the lines are taken at the corners, along the mean normal there: a facet's own normal belongs to its middle line, not
  // to its centroid, which would tilt the axis of a part-turn face
  const tn = triNormals(tris), ta = triNormals(tris, true), at = new Map<string, number>(), cs: number[] = [], n: number[] = [], ar: number[] = [];
  const corner = (o: number) => {
    const k = `${Math.round(tris[o] * 1e6)},${Math.round(tris[o + 1] * 1e6)},${Math.round(tris[o + 2] * 1e6)}`;
    let i = at.get(k);
    if (i === undefined) { at.set(k, (i = ar.length)); cs.push(tris[o], tris[o + 1], tris[o + 2]); n.push(0, 0, 0); ar.push(0); }
    return i;
  };
  for (let t = 0; t < ta.length; t++) {
    const v = [corner(9 * t), corner(9 * t + 3), corner(9 * t + 6)];
    for (let k = 0; k < 3; k++) {
      const [a, b, c] = [v[k], v[(k + 1) % 3], v[(k + 2) % 3]];
      const u = [0, 1, 2].map(i => cs[3 * b + i] - cs[3 * a + i]), w = [0, 1, 2].map(i => cs[3 * c + i] - cs[3 * a + i]);
      // weighed by the angle at the corner, so the two halves of one flat facet count once
      const g = Math.acos(Math.max(-1, Math.min(1, (u[0] * w[0] + u[1] * w[1] + u[2] * w[2]) / (Math.hypot(...u) * Math.hypot(...w) || 1))));
      for (let i = 0; i < 3; i++) n[3 * a + i] += g * tn[3 * t + i];
      ar[a] += ta[t] / 3;
    }
  }
  const nt = ar.length, cen = [0, 0, 0];
  let area = 0;
  for (let t = 0; t < nt; t++) {
    const l = Math.hypot(n[3 * t], n[3 * t + 1], n[3 * t + 2]) || 1;
    for (let i = 0; i < 3; i++) { n[3 * t + i] /= l; cen[i] += ar[t] * cs[3 * t + i]; }
    area += ar[t];
  }
  if (!(area > 0)) return null;
  for (let i = 0; i < 3; i++) cen[i] /= area;
  // lengths in units of the faces' size, so that directions and moments weigh alike
  let L = 0;
  for (let t = 0; t < nt; t++) L += ar[t] * Math.hypot(cs[3 * t] - cen[0], cs[3 * t + 1] - cen[1], cs[3 * t + 2] - cen[2]);
  L /= area;
  if (!(L > 0)) return null;
  const M = Array.from({ length: 6 }, () => new Array<number>(6).fill(0));
  for (let t = 0; t < nt; t++) {
    const c = [0, 1, 2].map(i => (cs[3 * t + i] - cen[i]) / L), m = [n[3 * t], n[3 * t + 1], n[3 * t + 2]];
    const row = [c[1] * m[2] - c[2] * m[1], c[2] * m[0] - c[0] * m[2], c[0] * m[1] - c[1] * m[0], m[0], m[1], m[2]];
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) M[i][j] += (ar[t] / area) * row[i] * row[j];
  }
  const e = symEigen(M), a = e[0].x.slice(0, 3), q = e[0].x.slice(3), l = Math.hypot(a[0], a[1], a[2]);
  if (e[0].v > 1e-3 || e[1].v < 1e-3 || e[1].v < 8 * e[0].v || l < 1e-3) return null;
  const axis = a.map(v => v / l), b = q.map(v => v / l);
  // the point of the axis nearest to the faces' centre: a × (p × a)
  const p = [axis[1] * b[2] - axis[2] * b[1], axis[2] * b[0] - axis[0] * b[2], axis[0] * b[1] - axis[1] * b[0]].map((v, i) => cen[i] + v * L);
  return { p, axis };
}

/** The axis of round faces as a line: of cylinders the direction (`axisOf`) and the point nearest to every triangle's normal line, else `turnedAxis`. */
export function axisLine(tris: ArrayLike<number>): { p: number[]; axis: number[] } | null {
  const axis = axisOf(tris);
  if (!axis) return turnedAxis(tris);
  const n = triNormals(tris), ar = triNormals(tris, true);
  // Σ a (I − n nᵀ) p = Σ a (I − n nᵀ) c, with the axis direction pinned at the centroid
  const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], r = [0, 0, 0], cen = [0, 0, 0];
  let area = 0;
  for (let t = 0; t < ar.length; t++) {
    const o = 9 * t, c = [0, 1, 2].map(i => (tris[o + i] + tris[o + 3 + i] + tris[o + 6 + i]) / 3);
    for (let i = 0; i < 3; i++) {
      cen[i] += ar[t] * c[i];
      for (let j = 0; j < 3; j++) { const q = ar[t] * ((i === j ? 1 : 0) - n[3 * t + i] * n[3 * t + j]); M[i][j] += q; r[i] += q * c[j]; }
    }
    area += ar[t];
  }
  if (!(area > 0)) return null;
  for (let i = 0; i < 3; i++) cen[i] /= area;
  const ac = axis[0] * cen[0] + axis[1] * cen[1] + axis[2] * cen[2];
  for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) M[i][j] += area * axis[i] * axis[j]; r[i] += area * axis[i] * ac; }
  const det = (m: number[][]) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const D = det(M);
  if (!(Math.abs(D) > 1e-12 * area ** 3)) return null;
  const p = [0, 1, 2].map(k => det(M.map((row, i) => row.map((v, j) => (j === k ? r[i] : v)))) / D);
  return { p, axis };
}

/** The picked edges as segments, or the picked corners as points, of an item on edges or points; else the problem. */
function linesOrPoints(b: SimBody, it: { on?: "edges" | "points"; edges?: StudyEdge[]; points?: StudyPoint[] }): Float64Array | "E-SIM-REF" | "E-SIM-EMPTY" {
  const parts: number[] = [];
  if (it.on === "edges") for (const e of it.edges ?? []) {
    const s = edgeLines(b, e.faces[0], e.faces[1]);
    if (!s || !s.length) return "E-SIM-REF";
    for (const v of s) parts.push(v);
  } else for (const pt of it.points ?? []) {
    const c = cornerPoint(b, pt.faces, pt.at);
    if (!c) return "E-SIM-REF";
    parts.push(...c);
  }
  return parts.length ? Float64Array.from(parts) : "E-SIM-EMPTY";
}

/** Supports and loads of a study on the body's triangles. */
export function studyProblem(st: Study, b: SimBody): StudyProblem {
  const off = new Set(st.suppressed ?? []);
  const out: StudyProblem = { fixed: [], loads: [], problems: [], supportIds: [] };
  const relief = !!st.settings.relief && st.kind !== "modal";
  if (relief) out.relief = true;
  if (st.settings.large && st.kind === "static") out.large = true;
  if (st.settings.plastic && st.kind === "static") out.plastic = { et: Math.max(0, st.settings.tangent ?? 0) };
  for (const s of st.supports) {
    if (off.has(s.id) || relief || isThermalType(s.type)) continue;
    const moved = (sup: Support) => {
      if (s.type !== "disp") return;
      const d = s.dirs ?? [true, true, true], v = s.disp ?? [0, 0, 0];
      sup.mode = "dirs"; sup.dirs = d;
      if (v.some((x, i) => d[i] && x !== 0)) sup.value = v.map((x, i) => (d[i] ? x : 0));
    };
    if (s.on && (s.type === "fixed" || s.type === "dirs" || s.type === "disp")) {
      const g = linesOrPoints(b, s);
      if (typeof g === "string") { out.problems.push({ id: s.id, code: g }); continue; }
      const sup: Support = { tris: new Float64Array(0), mode: s.type === "disp" ? "dirs" : s.type, ...(s.on === "edges" ? { lines: g } : { points: g }) };
      if (s.type === "dirs") sup.dirs = s.dirs ?? [true, true, true];
      moved(sup);
      out.fixed.push(sup);
      out.supportIds.push(s.id);
      continue;
    }
    if (!s.faces.length) { out.problems.push({ id: s.id, code: "E-SIM-EMPTY" }); continue; }
    const tris = trisOf(b, s.faces.map(f => f.name));
    if (!tris) { out.problems.push({ id: s.id, code: "E-SIM-REF" }); continue; }
    if (s.type === "elastic") {
      const kn = Math.max(0, s.kn ?? 0), kt = Math.max(0, s.kt ?? 0);
      if (!(kn > 0) && !(kt > 0)) { out.problems.push({ id: s.id, code: "E-SIM-SPRING" }); continue; }
      out.fixed.push({ tris, mode: kn > 0 && kt > 0 ? "fixed" : kn > 0 ? "sliding" : "tangent", spring: { kn, kt } });
      out.supportIds.push(s.id);
      continue;
    }
    const sup: Support = { tris, mode: (s.type === "disp" ? "dirs" : s.type) as Support["mode"] };
    moved(sup);
    if (s.type === "hinge") {
      const axis = axisLine(tris)?.axis;
      if (!axis) { out.problems.push({ id: s.id, code: "E-SIM-HINGE" }); continue; }
      sup.axis = axis; sup.axialFree = s.axialFree;
    }
    if (s.type === "dirs") sup.dirs = s.dirs ?? [true, true, true];
    out.fixed.push(sup);
    out.supportIds.push(s.id);
  }
  for (const l of st.loads) {
    if (off.has(l.id) || isThermalType(l.type)) continue;
    const comp = (l.comp ?? [{ v: 0 }, { v: 0 }, { v: 0 }]).map(c => c.v);
    if (l.type === "temperature") {
      if (out.thermo) { out.problems.push({ id: l.id, code: "E-SIM-ONETEMP" }); continue; }
      const held = new Set<number>(), face = faceOf(b);
      for (const s of st.supports) {
        if (off.has(s.id) || relief || isThermalType(s.type) || s.type === "elastic" || s.on) continue;
        for (const f of s.faces) { const i = b.names.indexOf(f.name); if (i >= 0) held.add(i); }
      }
      const kept: number[] = [];
      for (let t = 0; t < face.length; t++) if (!held.has(face[t])) for (let k = 0; k < 9; k++) kept.push(b.tris[9 * t + k]);
      out.thermo = { ref: l.ref ?? DEFAULT_REF, tris: Float64Array.from(kept), id: l.id, ...(l.from ? { from: l.from } : { uniform: l.value?.v ?? DEFAULT_REF }) };
      continue;
    }
    if (l.type === "flowp") {
      if (!l.from) { out.problems.push({ id: l.id, code: "E-SIM-EMPTY" }); continue; }
      const tris = Float64Array.from(b.tris);
      (out.flowp ??= []).push({ at: out.loads.length, from: l.from, id: l.id, tris });
      out.loads.push({ tris, field: { pos: new Float64Array(0), p: new Float64Array(0) } });
      continue;
    }
    if (l.type === "gravity") {
      out.gravity = (out.gravity ?? [0, 0, 0]).map((v, i) => v + comp[i]);
      continue;
    }
    if (l.type === "centrifugal") {
      if (out.spin) { out.problems.push({ id: l.id, code: "E-SIM-ONESPIN" }); continue; }
      let line: { p: number[]; axis: number[] } | null;
      if (l.faces.length) {
        const tris = trisOf(b, l.faces.map(f => f.name));
        if (!tris) { out.problems.push({ id: l.id, code: "E-SIM-REF" }); continue; }
        line = axisLine(tris);
        if (!line) { out.problems.push({ id: l.id, code: "E-SIM-AXIS" }); continue; }
      } else line = { p: [0, 0, 0], axis: l.axis === "x" ? [1, 0, 0] : l.axis === "y" ? [0, 1, 0] : [0, 0, 1] };
      out.spin = { ...line, omega: ((l.value?.v ?? 0) * Math.PI) / 30, alpha: l.accel ?? 0 };
      continue;
    }
    if (l.type === "force" && l.on) {
      const none = new Float64Array(0), g = linesOrPoints(b, l);
      if (typeof g === "string") out.problems.push({ id: l.id, code: g });
      else out.loads.push(l.on === "edges" ? { tris: none, force: comp, lines: g } : { tris: none, force: comp, points: g });
      continue;
    }
    if (!l.faces.length) { out.problems.push({ id: l.id, code: "E-SIM-EMPTY" }); continue; }
    const tris = trisOf(b, l.faces.map(f => f.name));
    if (!tris) { out.problems.push({ id: l.id, code: "E-SIM-REF" }); continue; }
    const sign = l.flip ? -1 : 1, v = l.value?.v ?? 0;
    if (l.type === "torque" || l.type === "bearing") {
      const line = axisLine(tris);
      if (!line) { out.problems.push({ id: l.id, code: "E-SIM-AXIS" }); continue; }
      const a = positiveAxis(line.axis);
      if (l.type === "torque") { out.loads.push({ tris, torque: { p: line.p, axis: a, value: sign * v } }); continue; }
      // a bearing presses across its axis: the part of the force along it is left out
      const d = comp[0] * a[0] + comp[1] * a[1] + comp[2] * a[2], f = comp.map((c, i) => c - d * a[i]);
      if (!(Math.hypot(f[0], f[1], f[2]) > 1e-9 * Math.max(1, Math.hypot(comp[0], comp[1], comp[2])))) { out.problems.push({ id: l.id, code: "E-SIM-BEARING" }); continue; }
      out.loads.push({ tris, bearing: f });
      continue;
    }
    if (l.type === "remote") {
      // carried to the faces as a distributed coupling: the force spread evenly (its resultant sits at the faces' centre)
      // plus the moment that moving it there from the point leaves, as a linear traction
      const c = momentField(tris, [0, 0, 0]).c, at = l.at ?? [0, 0, 0], r = [at[0] - c[0], at[1] - c[1], at[2] - c[2]];
      const m = (l.mom ?? [{ v: 0 }, { v: 0 }, { v: 0 }]).map(x => x.v);
      const M = [m[0] + r[1] * comp[2] - r[2] * comp[1], m[1] + r[2] * comp[0] - r[0] * comp[2], m[2] + r[0] * comp[1] - r[1] * comp[0]];
      if (Math.hypot(comp[0], comp[1], comp[2]) > 0) out.loads.push({ tris, force: comp });
      if (Math.hypot(M[0], M[1], M[2]) > 0) out.loads.push({ tris, moment: M });
      continue;
    }
    if (l.type === "hydro") {
      const k = l.axis === "x" ? 0 : l.axis === "y" ? 1 : 2, up = l.flip ? -1 : 1;
      const p = [0, 0, 0], down = [0, 0, 0];
      p[k] = l.level ?? 0; down[k] = -up;
      // kg/m³ → t/mm³, times standard gravity: N/mm³ per mm of depth
      out.loads.push({ tris, hydro: { p, down, gamma: v * 1e-12 * GRAVITY } });
      continue;
    }
    if (l.type === "pressure") out.loads.push({ tris, pressure: sign * v });
    else if (l.type === "moment") out.loads.push({ tris, moment: comp });
    else if (l.normal) out.loads.push({ tris, pressure: (sign * v) / (triArea(tris) || 1) });
    else out.loads.push({ tris, force: comp });
  }
  for (const r of st.refine ?? []) {
    if (off.has(r.id) || r.type === "keep") continue;
    if (!r.faces.length) { out.problems.push({ id: r.id, code: "E-SIM-EMPTY" }); continue; }
    const tris = trisOf(b, r.faces.map(f => f.name));
    if (!tris) { out.problems.push({ id: r.id, code: "E-SIM-REF" }); continue; }
    (out.refine ??= []).push({ tris, level: Math.max(1, Math.min(MAX_REFINE, Math.round(r.level) || 1)) });
  }
  for (const c of st.connectors ?? []) {
    if (off.has(c.id)) continue;
    if (!c.faces.length || !c.faces2?.length) { out.problems.push({ id: c.id, code: "E-SIM-EMPTY" }); continue; }
    const a = trisOf(b, c.faces.map(f => f.name)), d = trisOf(b, c.faces2.map(f => f.name));
    if (!a || !d) { out.problems.push({ id: c.id, code: "E-SIM-REF" }); continue; }
    const k = c.k.map(v => Math.max(0, Number(v) || 0));
    if (c.kind === "spring" && !(k[0] + k[1] + k[2] > 0)) { out.problems.push({ id: c.id, code: "E-SIM-SPRING" }); continue; }
    (out.connectors ??= []).push(c.kind === "spring" ? { a, b: d, k, ...(c.kr !== undefined ? { kr: Math.max(0, Number(c.kr) || 0) } : {}) } : { a, b: d });
    (out.connectorIds ??= []).push(c.id);
  }
  for (const m of st.masses ?? []) {
    if (off.has(m.id) || !(m.mass > 0)) continue;
    if (!m.faces.length) { out.problems.push({ id: m.id, code: "E-SIM-EMPTY" }); continue; }
    const tris = trisOf(b, m.faces.map(f => f.name));
    if (!tris) { out.problems.push({ id: m.id, code: "E-SIM-REF" }); continue; }
    (out.masses ??= []).push({ tris, mass: m.mass * 1e-3 });
  }
  return out;
}

/** A component of a thermal study's results: temperatures on its surface, the heat made in it, how the heat leaves it, W. */
export interface ThermalComp {
  min: number; max: number; mean: number; power: number;
  /** The hottest point lies inside the body, not on its surface (an enclosed, heated body). */
  deep?: boolean;
  /** What leaves its own surface (power less what it conducts or radiates to other components). */
  out?: number;
  /** FR-TRES-005, steady solves only: to the air by convection, by radiation (to the surroundings and, net, to other components), to fixed temperatures, net by conduction to its neighbours. */
  conv?: number; rad?: number; held?: number; cond?: number;
}

/** A 3D printed part's pass (FR-PRT-010..012): skin and core volumes, mm³, and the three checks' highest stresses (MPa) and where they are. */
export interface PrintPass {
  skin: number;
  core: number;
  /** Von Mises in the skin, at the sample points. */
  skinVm: number; skinAt: number[];
  /** Tensile stress across the layers (along up), anywhere sampled. */
  bond: number; bondAt: number[];
  /** Von Mises in the core (as the core carries it), at points inside the part. */
  coreVm: number; coreAt: number[];
}

/** Results over the load steps of a nonlinear pass: the share of the load per step and the results there. */
export interface NlStepResults {
  lambda: number[];
  u: Float32Array[];
  vm: Float32Array[];
  peq?: Float32Array[];
  /** Largest displacement (mm) and von Mises (MPa) at each step. */
  maxU: number[];
  maxVm: number[];
}

export interface PassResult {
  /** A 3D printed part (FR-PRT-010). */
  print?: PrintPass;
  pass: number;
  /** Highest degree in use. */
  p: number;
  /** Local passes: how many elements had their degree raised in this pass (absent on whole-body passes). */
  raised?: number;
  dofs: number;
  cells: number;
  /** What the stiffness matrix took, bytes. */
  memory?: number;
  /** The next pass would take more memory than the budget: megabytes it would need. The passes end here (FR-SOL-020). */
  capped?: number;
  /** Strain energy, N·mm. */
  energy: number;
  /** Large deflection: load steps, Newton iterations and the share of the load reached (1 = all). */
  large?: { steps: number; newton: number; reached: number };
  /** Plasticity: load steps, the share of the load reached (1 = all; less = the part gave way), the share of the material yielded and the largest plastic strain. */
  plastic?: { steps: number; newton: number; reached: number; yielded: number; peq: number };
  /** Large deflection or plasticity: the results at the sample points after each load step (FR-RES-050). */
  nlSteps?: NlStepResults;
  /** Plasticity: equivalent plastic strain at the sample points at the load reached. */
  peq?: Float32Array;
  /** An assembly: the pairs of components found joined (by region index), with the area they share, mm². */
  contacts?: Contact[];
  /** active-set steps of a pass with separating contact, and whether it settled (FR-CON-010) */
  contactSteps?: number; contactSettled?: boolean;
  /** Contact state at each plot point (FR-FC-002): 0 open, 1 stuck (or closed without friction), 2 slipping, NaN = on no contact face. */
  cstate?: Float32Array;
  /** Per bolt of the input, in its order. */
  bolts?: BoltResult[];
  welds?: WeldResult[];
  connectors?: ConnectorResult[];
  /** Change of the energy from the pass before, %, null on the first. */
  change: number | null;
  ms: number;
  reactions: Reaction[];
  applied: Reaction;
  /** Inertia relief: the acceleration the loads give the free part (mm/s², rad/s²), its centre of mass (mm) and mass (t). */
  accel?: { a: number[]; alpha: number[]; com: number[]; mass: number };
  /** At the sample points: displacement (3 each, mm) and von Mises stress (MPa). */
  u: Float32Array;
  vm: Float32Array;
  /** Where this pass still changed the solution: the local estimate at the sample points, % (zeros on the first pass). */
  err: Float32Array;
  /**
   * Error estimates in the energy norm, %, one per pass so far. A pass's error is known from the next one;
   * the last entry is extrapolated from the two before (their ratio holds), or null when there are fewer.
   */
  errors: (number | null)[];
  maxU: number;
  maxVm: number;
  /** The energy change is within the target (or this was the last pass). */
  done: boolean;
  converged: boolean;
  /**
   * Modal studies: the modes, lowest first, and each one's shape at the sample points (3 each, scaled so the
   * largest displacement is 1). `u` is then the first elastic mode's shape, `vm` zeros, `change` the largest
   * change of an elastic frequency from the pass before, %.
   */
  modes?: ModeInfo[];
  shapes?: Float32Array[];
  /** Modal studies: the body's mass, t. */
  mass?: number;
  /** Buckling studies: the lowest load factor met with the loads reversed (negative), absent when none. */
  reversed?: number;
  /** A frequency range was asked for and the most modes allowed were found without passing its end: more may lie in it. */
  more?: boolean;
  /** Bodies with different materials: the body (index into `RunInput.regions`) each sample point is in. */
  dom?: Uint16Array;
  /**
   * Thermal studies: `vm` is then the temperature at the sample points, °C, and `u` the heat flux, W/mm². Lowest and
   * highest temperature, the heat the sources put in and what each surface condition takes away (W, in the order of
   * `ThermalSetup.sinkIds`), and how many solves the pass took (radiation is solved step by step).
   */
  thermal?: {
    min: number; max: number; applied: number; flows: SinkFlow[]; solves: number; /** Solves made again with k at the temperatures found (FR-TMAT-004). */ kSteps?: number; /** Solved with the matrix of the solve before (FR-TSOL-021). */ reused?: boolean; /** Solves made again with air layers' k at the joints' temperatures (FR-TCON-002). */ airSteps?: number;
    /** Assemblies: where the components touch and the heat passing there; each one's temperatures and the heat made in it. */
    contacts?: ThermalContact[];
    /** Radiation between face sets, in the order of `ThermalSetup.exchangeIds`. */
    exchanges?: ExchangeFlow[];
    /** By component: surface temperatures, heat made, and heat leaving its own surface (W; the rest is conducted or radiated to neighbours). */
    comps?: ThermalComp[];
  };
  /**
   * Transient thermal studies, on the last pass: the output times, s, and each one's temperatures at the sample
   * points, °C, with their lowest and highest, the heat put in and what the surfaces take, W, and by component its
   * highest temperature. `steady` = the hottest point of the steady state at full power (null without heat).
   */
  transient?: {
    times: number[]; frames: Float32Array[]; min: number[]; max: number[]; put: number[]; out: number[]; comps?: number[][];
    /** Per output time, each domain's lowest, highest and mean temperature over the plot points (assemblies). */
    cstats?: { min: number; max: number; mean: number; deep?: boolean }[][];
    steps: number; rejected: number; dt: [number, number]; capacity: number; t0: number; steady: number | null;
  };
}

/** A thermal study on the body's triangles. */
export interface ThermalSetup {
  sinks: ThermalSink[];
  sources: ThermalSource[];
  sinkIds: string[];
  /**
   * Radiation from all open surfaces split by the bodies' own emissivities (`MatRef.emis`): the row of `sinkIds`
   * each sink belongs to (absent = one sink per row). `mergeFlows` puts the sinks' flows back into rows.
   */
  sinkRow?: number[];
  /** Radiation between face sets (FR-TBC-007): the two sets and their emissivities; the view factor is found by the solver's worker. */
  exchanges?: { a: Float64Array; b: Float64Array; ea: number; eb: number }[];
  exchangeIds?: string[];
  problems: { id: string; code: "E-SIM-REF" | "E-SIM-EMPTY" | "E-TH-VALUE" }[];
  /** Films taken from a flow study (FR-FCPL-001): the sink to fill and the flow study. The caller asks the flow study
   * for each triangle's coefficient and air temperature and puts them in the sink's `forced` before solving. */
  /**
   * Convection items whose film comes from a flow study; `nat` = what still air alone would take per triangle of the
   * sink (gravity, each face's height and area / perimeter, mm), `comps` = each triangle's component.
   */
  flowFilms?: { sink: number; study: string; id: string; nat?: { down: number[]; lv: Float64Array; lh: Float64Array }; comps?: string[] }[];
  /** Package parts whose heatsink share went into a heatsink body (FR-TBRD-003): part id → the heatsink's component and the share, W. */
  heatsinks?: Record<string, { comp: string; w: number }>;
}

/** Area of a triangle soup (9 numbers per triangle), mm². */
/** Body names are compared without case or outer spaces. */
export const sameName = (s: string) => s.trim().toLowerCase();

/** What the bodies of a thermal study bring themselves, each list by region. */
export interface OwnBodies {
  /** Surface emissivity of the body's material (0..1], absent = none: radiation from all open surfaces uses it there. */
  emis?: (number | null | undefined)[];
  /** The body's names inside its part (a part of several bodies): a package part's `bodies` picks by them. */
  names?: (string[] | undefined)[];
  /** Each region's own triangles, so the solids of one component can be told apart (absent: by component). */
  tris?: ArrayLike<number>[];
}

/**
 * The own emissivity of every triangle of `b` (NaN = none): its region's, found by the triangle itself when the
 * regions' triangles are given (several solids of one component may differ), else by its component.
 */
function ownEmis(b: SimBody, regions: string[], own: OwnBodies): Float64Array | null {
  const ok = (e: unknown): e is number => typeof e === "number" && e > 0 && e <= 1;
  const emis = own.emis ?? [];
  if (!emis.some(ok)) return null;
  const n = b.face.length, out = new Float64Array(n).fill(NaN);
  const byComp = new Map<string, number>(), split = new Set<string>(), seen = new Set<string>();
  regions.forEach((k, i) => { const c = compOf(k); if (seen.has(c)) split.add(c); seen.add(c); if (ok(emis[i]) && !byComp.has(c)) byComp.set(c, emis[i] as number); });
  const key = (a: ArrayLike<number>, o: number) => { let s = ""; for (let k = 0; k < 9; k++) s += a[o + k] + ","; return s; };
  // triangles of components with several solids: which solid each belongs to
  const byTri = new Map<string, number>();
  if (own.tris) regions.forEach((k, i) => { if (!split.has(compOf(k))) return; const a = own.tris![i]; for (let o = 0; o + 8 < a.length; o += 9) byTri.set(key(a, o), i); });
  const comp = b.names.map(nm => compOf(nm));
  for (let t = 0; t < n; t++) {
    const c = comp[b.face[t]];
    if (split.has(c) && own.tris) { const i = byTri.get(key(b.tris, 9 * t)); if (i !== undefined && ok(emis[i])) out[t] = emis[i] as number; }
    else { const e = byComp.get(c); if (e !== undefined) out[t] = e; }
  }
  return out;
}

/** The triangles of the faces on these components (face names `<comp>@<face>`). */
function compTris(b: SimBody, comps: Set<string>): Float64Array {
  const on = b.names.map(n => comps.has(compOf(n))), keep: number[] = [];
  for (let i = 0; i < b.face.length; i++) if (on[b.face[i]]) for (let k = 0; k < 9; k++) keep.push(b.tris[9 * i + k]);
  return Float64Array.from(keep);
}

function surfaceArea(tris: ArrayLike<number>): number {
  let a = 0;
  for (let o = 0; o + 8 < tris.length; o += 9) {
    const ux = tris[o + 3] - tris[o], uy = tris[o + 4] - tris[o + 1], uz = tris[o + 5] - tris[o + 2];
    const vx = tris[o + 6] - tris[o], vy = tris[o + 7] - tris[o + 1], vz = tris[o + 8] - tris[o + 2];
    a += 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
  }
  return a;
}

/**
 * Natural convection sizes per triangle of `idx` (FR-TBC-004): its face's height along `down` and area / perimeter,
 * mm (at least 1 mm).
 */
export function faceSizes(b: SimBody, idx: number[], down: ArrayLike<number>): { lv: Float64Array; lh: Float64Array } {
  const face = faceOf(b), by = new Map<number, number[]>();
  for (const t of idx) { let g = by.get(face[t]); if (!g) by.set(face[t], (g = [])); g.push(t); }
  const size = new Map<number, [number, number]>(), q = quantum(b), T = b.tris;
  for (const [f, g] of by) {
    let area = 0, lo = Infinity, hi = -Infinity;
    const edges = new Map<string, number>();
    for (const t of g) {
      const o = 9 * t;
      const ux = T[o + 3] - T[o], uy = T[o + 4] - T[o + 1], uz = T[o + 5] - T[o + 2], vx = T[o + 6] - T[o], vy = T[o + 7] - T[o + 1], vz = T[o + 8] - T[o + 2];
      area += 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
      const keys = [vkey(T, o, q), vkey(T, o + 3, q), vkey(T, o + 6, q)];
      for (let k = 0; k < 3; k++) {
        const d = T[o + 3 * k] * down[0] + T[o + 3 * k + 1] * down[1] + T[o + 3 * k + 2] * down[2];
        lo = Math.min(lo, d); hi = Math.max(hi, d);
        const a = keys[k], c = keys[(k + 1) % 3], key = a < c ? `${a}|${c}` : `${c}|${a}`;
        const len = Math.hypot(T[o + 3 * ((k + 1) % 3)] - T[o + 3 * k], T[o + 3 * ((k + 1) % 3) + 1] - T[o + 3 * k + 1], T[o + 3 * ((k + 1) % 3) + 2] - T[o + 3 * k + 2]);
        edges.set(key, edges.has(key) ? -1 : len);
      }
    }
    let per = 0;
    for (const v of edges.values()) if (v > 0) per += v;
    size.set(f, [Math.max(1, hi - lo), Math.max(1, per > 0 ? area / per : Math.sqrt(area))]);
  }
  const lv = new Float64Array(idx.length), lh = new Float64Array(idx.length);
  idx.forEach((t, i) => { const z = size.get(face[t])!; lv[i] = z[0]; lh[i] = z[1]; });
  return { lv, lh };
}

/**
 * What each face of `b` sees around it (`viewfactor.ts` `faceViews`, one entry per face index of `faceOf`): the gap
 * across to a face turned towards it and the share of its radiation that leaves its own body. Kept for the last
 * surface asked (a study solves the same body pass after pass).
 */
let viewsKept: { key: number; n: number; v: FaceView & { owner: number[] } } | null = null;
export function surfaceViews(b: SimBody): FaceView & { /** Per face index: its component, as an index. */ owner: number[] } {
  const key = hashOf(b.tris), n = b.tris.length;
  if (viewsKept && viewsKept.key === key && viewsKept.n === n) return viewsKept.v;
  const face = faceOf(b), comps = new Map<string, number>(), own = b.names.map(nm => { const c = compOf(nm); if (!comps.has(c)) comps.set(c, comps.size); return comps.get(c)!; });
  const owner = Int32Array.from(face, f => own[f] ?? 0);
  let top = -1;
  for (const f of face) if (f > top) top = f;
  const all = b.tris instanceof Float64Array ? b.tris : Float64Array.from(b.tris);
  const v = { ...faceViews(all, face, owner, Array.from({ length: top + 1 }, (_, i) => i)), owner: own };
  viewsKept = { key, n, v };
  return v;
}

/**
 * Forced air film coefficients per triangle of `idx` (FR-TBC-005), W/(mm²·K): each face's length is its extent along
 * the flow `dir`; a face standing square to the flow (extent under a fifth of √area) takes √area instead.
 */
export function flowFilm(b: SimBody, idx: number[], dir: ArrayLike<number>, speed: number): Float64Array {
  const face = faceOf(b), T = b.tris, n = Math.hypot(dir[0], dir[1], dir[2]) || 1, d = [dir[0] / n, dir[1] / n, dir[2] / n];
  const by = new Map<number, [number, number, number]>();
  for (const t of idx) {
    let z = by.get(face[t]);
    if (!z) by.set(face[t], (z = [Infinity, -Infinity, 0]));
    const o = 9 * t;
    const ux = T[o + 3] - T[o], uy = T[o + 4] - T[o + 1], uz = T[o + 5] - T[o + 2], vx = T[o + 6] - T[o], vy = T[o + 7] - T[o + 1], vz = T[o + 8] - T[o + 2];
    z[2] += 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    for (let k = 0; k < 3; k++) { const s = T[o + 3 * k] * d[0] + T[o + 3 * k + 1] * d[1] + T[o + 3 * k + 2] * d[2]; z[0] = Math.min(z[0], s); z[1] = Math.max(z[1], s); }
  }
  const hOf = new Map<number, number>();
  for (const [f, z] of by) { const ext = z[1] - z[0], root = Math.sqrt(z[2]); hOf.set(f, forcedH(speed, ext < 0.2 * root ? root : ext)); }
  return Float64Array.from(idx, t => hOf.get(face[t])!);
}

/** A face is shut in when under this share of its radiation reaches the room. */
export const ENCLOSED_ESCAPE = 0.05;
/**
 * Radiation inside a closed case (FR-TBC-007): of the triangles `idx`, those whose faces send (almost) nothing to the
 * room. The case is the component with such faces and the largest box: `b` = its shut-in faces that see another
 * component, `a` = the shut-in faces that see it on components its box holds whole, `inside` = every shut-in triangle
 * of the case and of those components (none of them radiates to the room), `ea`/`eb` = the sets' emissivities by
 * area. Faces lying on another body see nothing. Null when nothing is shut in.
 */
export function enclosedSets(b: SimBody, fv: FaceView & { owner: number[] }, idx: number[], emis: (t: number) => number): { a: number[]; b: number[]; inside: Set<number>; ea: number; eb: number } | null {
  const face = faceOf(b), T = b.tris;
  const areaOf = (t: number) => { const o = 9 * t, ux = T[o + 3] - T[o], uy = T[o + 4] - T[o + 1], uz = T[o + 5] - T[o + 2], vx = T[o + 6] - T[o], vy = T[o + 7] - T[o + 1], vz = T[o + 8] - T[o + 2]; return 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx); };
  const shut = idx.filter(t => fv.esc[face[t]] < ENCLOSED_ESCAPE);
  if (!shut.length) return null;
  // the case: of the components with shut-in faces, the one with the largest box (what two bodies send each other is
  // equal by reciprocity, so the heat received cannot tell them apart)
  const boxes = new Map<number, number[]>();
  for (let t = 0; t < face.length; t++) {
    const o = fv.owner[face[t]];
    let bx = boxes.get(o); if (!bx) boxes.set(o, bx = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
    for (let k = 0; k < 9; k++) { const v = T[9 * t + k], a = k % 3; if (v < bx[a]) bx[a] = v; if (v > bx[a + 3]) bx[a + 3] = v; }
  }
  let E = -1, top = 0;
  for (const o of new Set(shut.map(t => fv.owner[face[t]]))) { const x = boxes.get(o)!, v = (x[3] - x[0]) * (x[4] - x[1]) * (x[5] - x[2]); if (v > top) { top = v; E = o; } }
  if (E < 0) return null;
  const lo = boxes.get(E)!.slice(0, 3), hi = boxes.get(E)!.slice(3);
  const tol = 1e-6 * Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  const within = (x: number[]) => x[0] >= lo[0] - tol && x[1] >= lo[1] - tol && x[2] >= lo[2] - tol && x[3] <= hi[0] + tol && x[4] <= hi[1] + tol && x[5] <= hi[2] + tol;
  // the components the case holds whole: their shut-in faces that see it exchange with its shut-in faces
  const A = shut.filter(t => { const o = fv.owner[face[t]]; return o !== E && within(boxes.get(o)!) && (fv.seen[face[t]].get(E) ?? 0) >= ENCLOSED_ESCAPE; });
  const B = shut.filter(t => fv.owner[face[t]] === E && fv.seen[face[t]].size > 0);
  if (!A.length || !B.length) return null;
  const mean = (ts: number[]) => { let sa = 0, se = 0; for (const t of ts) { const a = areaOf(t); sa += a; se += a * emis(t); } return sa > 0 ? se / sa : 0; };
  // no shut-in face of the case or of a component it holds radiates to the room
  const inside = new Set<number>(shut.filter(t => within(boxes.get(fv.owner[face[t]])!)));
  return { a: A, b: B, inside, ea: mean(A), eb: mean(B) };
}

/** The surface conditions and heat sources of a thermal study (FR-TLOAD, FR-TBC): W/m² and W/(m²·K) become per mm². */
/** The flows of sinks that are one row of the study (`ThermalSetup.sinkRow`) added up: heat and area summed, means by area. */
export function mergeFlows(flows: SinkFlow[], rows?: number[]): SinkFlow[] {
  if (!rows || rows.length !== flows.length) return flows;
  const out: SinkFlow[] = [];
  flows.forEach((f, i) => {
    const o = out[rows[i]];
    if (!o) { out[rows[i]] = { ...f, ...(f.doms ? { doms: Float64Array.from(f.doms) } : {}) }; return; }
    const area = o.area + f.area;
    o.mean = area > 0 ? (o.mean * o.area + f.mean * f.area) / area : o.mean;
    if (o.h !== undefined && f.h !== undefined) o.h = area > 0 ? (o.h * o.area + f.h * f.area) / area : o.h;
    o.out += f.out; o.area = area;
    if (o.doms && f.doms) for (let k = 0; k < o.doms.length; k++) o.doms[k] += f.doms[k];
  });
  return out;
}

/**
 * `bodies` = what each region brings itself: radiation from all open surfaces uses a body's own emissivity on its
 * faces and the item's value on the others; a package part's `bodies` picks the regions its own heat is made in.
 */
export function thermalSetup(st: Study, b: SimBody, regions?: string[], bodies?: OwnBodies): ThermalSetup {
  const names = bodies?.names;
  let emisOf: Float64Array | null | undefined;
  const off = new Set(st.suppressed ?? []), amb = st.settings.ambient ?? DEFAULT_AMBIENT;
  const out: ThermalSetup = { sinks: [], sources: [], sinkIds: [], problems: [] };
  const idxOf = (it: { id: string; faces: { name: string }[] }) => {
    if (!it.faces.length) { out.problems.push({ id: it.id, code: "E-SIM-EMPTY" }); return null; }
    const want = new Set<number>(), face = faceOf(b);
    for (const f of it.faces) { const i = b.names.indexOf(f.name); if (i < 0) { out.problems.push({ id: it.id, code: "E-SIM-REF" }); return null; } want.add(i); }
    const idx: number[] = [];
    for (let t = 0; t < face.length; t++) if (want.has(face[t])) idx.push(t);
    return idx;
  };
  // "all open surfaces": the whole surface without the faces a fixed temperature, a chassis wall, an insulated item or another item of its kind is on
  const openIdx = (s: Study["supports"][number]) => {
    const taken = new Set<string>();
    for (const o of st.supports) if (o !== s && !off.has(o.id) && !o.all && (o.type === "temp" || o.type === "chassis" || o.type === "insul" || o.type === s.type)) for (const f of o.faces) taken.add(f.name);
    const gone = b.names.map(n => taken.has(n)), keep: number[] = [];
    for (let i = 0; i < b.face.length; i++) if (!gone[b.face[i]]) keep.push(i);
    return keep;
  };
  // the same triangles give the same array, so items on one set of faces (convection and radiation from all open surfaces) share their points in the solver
  const gathered: { idx: number[]; tris: Float64Array }[] = [];
  const gather = (idx: number[]) => {
    const had = gathered.find(g => g.idx.length === idx.length && g.idx.every((t, k) => t === idx[k]));
    if (had) return had.tris;
    const tris = new Float64Array(9 * idx.length);
    idx.forEach((t, k) => { for (let j = 0; j < 9; j++) tris[9 * k + j] = b.tris[9 * t + j]; });
    gathered.push({ idx, tris });
    return tris;
  };
  const facesOf = (it: { id: string; faces: { name: string }[] }) => { const idx = idxOf(it); return idx ? gather(idx) : null; };
  const down = st.settings.down ?? [0, 0, -1], factor = enclosureFactor(st.settings);
  // chassis walls (FR-TBC-009): where a board package's chassis shares go when its split is kept
  const walls: { tris: Float64Array; area: number }[] = [];
  for (const s of st.supports) {
    if (off.has(s.id) || !isThermalType(s.type)) continue;
    // insulated faces (FR-TBC-002) carry no condition: they only keep "all open surfaces" items off
    if (s.type === "insul") { idxOf(s); continue; }
    if (s.type === "radx") {
      // radiation between two face sets: both picked, emissivities in (0, 1]
      const ia = idxOf(s), ib = ia ? idxOf({ id: s.id, faces: s.faces2 ?? [] }) : null;
      if (!ia || !ib) continue;
      const ea = s.emis ?? 0.9, eb = s.emis2 ?? ea;
      if (!(ea > 0 && ea <= 1 && eb > 0 && eb <= 1)) { out.problems.push({ id: s.id, code: "E-TH-VALUE" }); continue; }
      (out.exchanges ??= []).push({ a: gather(ia), b: gather(ib), ea, eb });
      (out.exchangeIds ??= []).push(s.id);
      continue;
    }
    const open = !!s.all && s.type !== "temp";
    const idx = open ? openIdx(s) : idxOf(s);
    if (!idx) continue;
    const tris = gather(idx);
    const free = open && regions ? { free: true } : {};
    if (s.type === "temp") out.sinks.push({ tris, temp: s.temp ?? amb });
    else if (s.type === "chassis") {
      // a chassis wall: held at a temperature, or passing its heat to ambient through a resistance
      const area = surfaceArea(tris);
      if (s.rth !== undefined) {
        if (!(s.rth > 0) || !(area > 0)) { out.problems.push({ id: s.id, code: "E-TH-VALUE" }); continue; }
        out.sinks.push({ tris, h: 1 / (s.rth * area), ambient: s.ambient ?? amb });
      } else out.sinks.push({ tris, temp: s.temp ?? amb });
      if (area > 0) walls.push({ tris, area });
    } else if (s.type === "conv") {
      if (s.rth !== undefined && !open) {
        // a heatsink by its resistance: the film coefficient that gives 1 / Rth over the picked faces
        const area = surfaceArea(tris);
        if (!(s.rth > 0) || !(area > 0)) { out.problems.push({ id: s.id, code: "E-TH-VALUE" }); continue; }
        out.sinks.push({ tris, h: 1 / (s.rth * area), ambient: s.ambient ?? amb });
        out.sinkRow?.push(out.sinkIds.length);
        out.sinkIds.push(s.id);
        continue;
      }
      if (s.natural) {
        const fv = surfaceViews(b), face = faceOf(b);
        out.sinks.push({ tris, natural: { factor, down, ...faceSizes(b, idx, down), gap: Float64Array.from(idx, t => fv.gap[face[t]]) }, ambient: s.ambient ?? amb, ...free });
        out.sinkRow?.push(out.sinkIds.length);
        out.sinkIds.push(s.id);
        continue;
      }
      if (s.flow) {
        const face = faceOf(b);
        (out.flowFilms ??= []).push({ sink: out.sinks.length, study: s.flow, id: s.id, nat: { down: Array.from(down), ...faceSizes(b, idx, down) }, comps: idx.map(t => compOf(b.names[face[t]] ?? "")) });
        out.sinks.push({ tris, forced: { h: new Float64Array(idx.length) }, ambient: s.ambient ?? amb, ...free });
        out.sinkRow?.push(out.sinkIds.length);
        out.sinkIds.push(s.id);
        continue;
      }
      if (s.forced) {
        const v = s.forced.fan ? fanSpeed(s.forced.fan.q, s.forced.fan.a) : s.forced.speed;
        if (!(v > 0) || !Number.isFinite(v)) { out.problems.push({ id: s.id, code: "E-TH-VALUE" }); continue; }
        out.sinks.push({ tris, forced: { h: flowFilm(b, idx, s.forced.dir, v) }, ambient: s.ambient ?? amb, ...free });
        out.sinkRow?.push(out.sinkIds.length);
        out.sinkIds.push(s.id);
        continue;
      }
      if (!((s.h ?? 0) > 0)) { out.problems.push({ id: s.id, code: "E-TH-VALUE" }); continue; }
      out.sinks.push({ tris, h: s.h! * 1e-6, ambient: s.ambient ?? amb, ...free });
    } else {
      if (!((s.emis ?? 0) > 0) || s.emis! > 1) { out.problems.push({ id: s.id, code: "E-TH-VALUE" }); continue; }
      // all open surfaces: a body whose material has its own emissivity radiates by it, the others by the item's
      if (open && regions && bodies && emisOf === undefined) emisOf = ownEmis(b, regions, bodies);
      const groups = new Map<number, number[]>();
      // what a face sends onto its own body (between fins, into a bore) comes back at about its temperature: only
      // the share that leaves the body counts (in steps of 0.05, so faces share sinks)
      const fv = surfaceViews(b), face = faceOf(b);
      // inside a closed case nothing radiates to the room: those faces exchange with the case's inside instead
      const enc = open && regions ? enclosedSets(b, fv, idx, t => (emisOf && !Number.isNaN(emisOf[t]) ? emisOf[t] : s.emis!)) : null;
      if (enc) {
        (out.exchanges ??= []).push({ a: gather(enc.a), b: gather(enc.b), ea: enc.ea, eb: enc.eb });
        (out.exchangeIds ??= []).push(s.id);
      }
      for (const t of idx) {
        if (enc?.inside.has(t)) continue;
        const e0 = open && emisOf && !Number.isNaN(emisOf[t]) ? emisOf[t] : s.emis!, sky = Math.max(0.05, Math.round(fv.sky[face[t]] * 20) / 20);
        const e = sky >= 1 ? e0 : e0 * sky;
        let g = groups.get(e); if (!g) groups.set(e, g = []); g.push(t);
      }
      if (enc && !groups.size) { out.sinkRow?.push(out.sinkIds.length); out.sinkIds.push(s.id); out.sinks.push({ tris: new Float64Array(0), emissivity: s.emis, ambient: s.ambient ?? amb, ...free }); continue; }
      if (enc || groups.size > 1 || (groups.size === 1 && !groups.has(s.emis!))) {
        out.sinkRow ??= out.sinks.map((_x, i) => i);
        for (const [e, g] of groups) { out.sinks.push({ tris: gather(g), emissivity: e, ambient: s.ambient ?? amb, ...free }); out.sinkRow.push(out.sinkIds.length); }
        out.sinkIds.push(s.id);
        continue;
      }
      out.sinks.push({ tris, emissivity: s.emis, ambient: s.ambient ?? amb, ...free });
    }
    out.sinkRow?.push(out.sinkIds.length);
    out.sinkIds.push(s.id);
  }
  for (const l of st.loads) {
    if (off.has(l.id) || !isThermalType(l.type)) continue;
    const v = l.value?.v ?? 0;
    if (l.type === "pkgheat") {
      // a board's package: each part's power is made throughout the components its bodies became; with the
      // package's split (always kept with a board), its board share enters the board under the part and a chassis share leaves the model
      let any = false;
      const boardDom = l.board ? (regions ?? []).findIndex(k => compOf(k) === l.board) : -1;
      const boardTris = keepsSplit(l) && boardDom >= 0 ? compTris(b, new Set([l.board!])) : null;
      // heatsink candidates: components that are neither the board nor a part making heat
      const makers = new Set((l.parts ?? []).filter(x => x.p >= PACKAGE_MIN_POWER).flatMap(x => x.comps));
      const cands = [...new Set((regions ?? []).map(k => compOf(k)))].filter(c => c !== l.board && !makers.has(c));
      const candTris = new Map<string, Float64Array>();
      const sinkFor = (comps: Set<string>) => {
        const mine = compTris(b, comps);
        let best: { comp: string; patch: Float64Array; dom: number; area: number } | null = null;
        for (const c of cands) {
          let ct = candTris.get(c);
          if (!ct) candTris.set(c, ct = compTris(b, new Set([c])));
          const patch = facingPatch(ct, mine), area = patch ? surfaceArea(patch) : 0;
          if (patch && area > (best?.area ?? 0)) best = { comp: c, patch, dom: (regions ?? []).findIndex(k => compOf(k) === c), area };
        }
        return best;
      };
      for (const part of l.parts ?? []) {
        if (part.off || !(part.p >= PACKAGE_MIN_POWER)) continue;
        const comps = new Set(part.comps), doms: number[] = [];
        (regions ?? []).forEach((k, i) => { if (comps.has(compOf(k))) doms.push(i); });
        if (!doms.length) continue;
        // the part's own heat is made in the bodies the package names (die, wound core, plate), else in all of them
        const hot = new Set((part.hot ?? []).filter(c => comps.has(c)));
        const named = new Set((part.bodies ?? []).map(sameName));
        const core = doms.filter(i => hot.has(compOf(regions![i])) || (named.size > 0 && !!names?.[i]?.some(n => named.has(sameName(n)))));
        // with heat bodies beside others, all the power is made in them and a share that goes into the board or a
        // heatsink is given up by the part's surface there (leads, seat): the whole power crosses die to case
        const caseDom = core.length && core.length < doms.length ? doms.find(i => !core.includes(i))! : -1;
        let mine: Float64Array | null = null;
        const giveUp = (patch: Float64Array, w: number) => {
          if (caseDom < 0 || !(w > 0)) return 0;
          const at = nearPatch(mine ??= compTris(b, comps), patch);
          if (!at) return 0;
          out.sources.push({ tris: at, power: -w, dom: caseDom, id: l.id });
          return w;
        };
        let own = part.p;
        if (boardTris) {
          const share = Math.min(own, Math.max(0, part.board ?? 0)), partTris = share > 0 ? compTris(b, comps) : null;
          // through the pads and the air gap under the body when the package says where (`into`), each region's
          // watts scaled to the share; what lands off the board goes in under the whole part as before
          let rest = share, kept = 0;
          const into = (part.into ?? []).filter(x => x.w > 0), sum = into.reduce((a, x) => a + x.w, 0);
          if (partTris && sum > 0) for (const x of into) {
            const patch = intoPatch(boardTris, partTris, x);
            if (patch) { const w = (share * x.w) / sum; out.sources.push({ tris: patch, power: w, dom: boardDom, id: l.id, fine: PAD_FINE }); rest -= w; kept += giveUp(patch, w); }
          }
          const patch = partTris && rest > 1e-12 ? contactPatch(boardTris, partTris) : null;
          if (patch) { out.sources.push({ tris: patch, power: rest, dom: boardDom, id: l.id, fine: PAD_FINE }); kept += giveUp(patch, rest); rest = 0; }
          own -= share - rest - kept;
          if (part.path === "heatsink") {
            // the heatsink share enters the body the part sits on that makes no heat itself, where it touches the part
            const w = Math.min(own, Math.max(0, part.sink ?? 0));
            const hs = w > 0 ? sinkFor(comps) : null;
            if (hs) { out.sources.push({ tris: hs.patch, power: w, dom: hs.dom, id: l.id, fine: PAD_FINE }); own -= w - giveUp(hs.patch, w); (out.heatsinks ??= {})[part.id] = { comp: hs.comp, w }; }
          }
          if (part.path === "chassis") {
            // the chassis share leaves through the chassis walls, shared by area; with none it leaves the model
            const share = Math.min(own, Math.max(0, part.sink ?? 0)), total = walls.reduce((a, w) => a + w.area, 0);
            if (share > 0 && total > 0) for (const w of walls) out.sources.push({ tris: w.tris, power: (share * w.area) / total, id: l.id });
            own -= share;
          }
        }
        if (own > 0) out.sources.push({ power: own, doms: core.length ? core : doms, id: l.id });
        any = true;
      }
      if (!any) out.problems.push({ id: l.id, code: "E-SIM-EMPTY" });
      continue;
    }
    if (l.type === "heat" && l.body && regions) {
      // an assembly: the heat is made throughout the components the picked faces are on
      if (!l.faces.length) { out.problems.push({ id: l.id, code: "E-SIM-EMPTY" }); continue; }
      const comps = new Set(l.faces.map(f => compOf(f.name))), doms: number[] = [];
      regions.forEach((k, i) => { if (comps.has(compOf(k))) doms.push(i); });
      if (!doms.length) { out.problems.push({ id: l.id, code: "E-SIM-REF" }); continue; }
      if (l.each) for (const c of comps) {
        // per item: every component makes the whole value
        const own = doms.filter(i => compOf(regions[i]) === c);
        if (own.length) out.sources.push({ power: v, doms: own, id: l.id });
      }
      else out.sources.push({ power: v, doms, id: l.id });
      continue;
    }
    if (l.type === "heat" && l.body) { out.sources.push({ power: v, id: l.id }); continue; }
    if (l.type === "vheat") {
      // W/m³ throughout the part, or in an assembly throughout the components the picked faces are on
      const density = v * 1e-9;
      if (!regions) { out.sources.push({ density, id: l.id }); continue; }
      if (!l.faces.length) { out.problems.push({ id: l.id, code: "E-SIM-EMPTY" }); continue; }
      const comps = new Set(l.faces.map(f => compOf(f.name))), doms: number[] = [];
      regions.forEach((k, i) => { if (comps.has(compOf(k))) doms.push(i); });
      if (!doms.length) { out.problems.push({ id: l.id, code: "E-SIM-REF" }); continue; }
      out.sources.push({ density, doms, id: l.id });
      continue;
    }
    if (l.type === "heat" && l.each && l.faces.length > 1) {
      // per item: every picked face takes the whole value
      const idx = idxOf(l);
      if (!idx) continue;
      const face = faceOf(b);
      for (const f of new Set(l.faces.map(x => x.name))) {
        const i = b.names.indexOf(f), mine = idx.filter(t => face[t] === i);
        if (mine.length) out.sources.push({ tris: gather(mine), power: v, id: l.id });
      }
      continue;
    }
    const tris = facesOf(l);
    if (!tris) continue;
    out.sources.push(l.type === "heat" ? { tris, power: v, id: l.id } : { tris, flux: v * 1e-6, id: l.id });
  }
  return out;
}

export interface ModeInfo {
  hz: number;
  /** A motion of the whole body without strain. */
  rigid: boolean;
  /** Effective mass along X, Y, Z as shares of the body's mass. */
  eff: [number, number, number];
  /** Buckling studies: the load factor (the loads × factor buckle the body); hz is 0 then. */
  factor?: number;
}

export interface RunInput {
  /** A 3D printed part (FR-PRT-001): skin and core by these settings, one body only. */
  print?: PrintSettings;
  body: SimBody;
  mat: SimMaterial;
  /**
   * The part's bodies, each with its own closed surface (wound outwards) and material. Used when their
   * materials differ: every body then keeps its own stiffness and density, joined to the others where they
   * touch. `body` stays the whole part (its faces are what supports and loads name), `mat` is not used then.
   */
  regions?: { tris: Float64Array; mat: SimMaterial; rigid?: boolean }[];
  /**
   * An assembly: `regions` are its components, each solved as its own body whatever its material and joined to
   * the others where they touch or come within `gap` mm (bonded unless `links` says otherwise, by region index).
   */
  asm?: { gap: number; links?: { a: number; b: number; type: "sliding" | "none" | "adhesive" | "contact"; kn?: number; kt?: number; reach?: number; mu?: number }[] };
  /** Bolts between the regions (FR-CON-020): beams between two patches of their surfaces. */
  bolts?: Bolt[];
  /** Welds along edges where two components meet (FR-CON-022). */
  welds?: Weld[];
  problem: StudyProblem;
  passes: number;
  /** Energy change target, %. */
  energyTol: number;
  /** The memory budget, bytes (default `memoryBudget()`). */
  memory?: number;
  /** Where results are wanted: positions and outward normals (3 each). */
  pos: Float32Array;
  nrm: Float32Array;
  /** The normal traction known at those points, MPa (`faceTractions`): 0 on a free face, NaN where it is not known. */
  wall?: Float32Array;
  /** Cells aimed for (default 150). */
  cells?: number;
  /** False: no smaller cells around small hollows (`finerCells`), for comparisons. */
  finer?: boolean;
  /** A thermal study: conductivity W/(mm·K) and its set-up. `mat`, `problem` and the structural parts are not used. */
  /**
   * Assemblies: `ks` = each region's conductivity (the regions are then solved as bodies joined where they
   * touch, within `gap`, as `links` say).
   */
  /**
   * Thermal expansion: the material's α, 1/K, and for a temperature load from a thermal study, that study's
   * run input (solved here first; its last pass gives the temperatures).
   */
  temp?: { alpha: number; /** Per region (assemblies, bodies of their own material): α, 1/K; 0 for a rigid one. */ alphas?: number[]; thermal?: RunInput };
  thermal?: { k: number; setup: ThermalSetup; ks?: number[]; /** Per region: conductivity along X, Y, Z when they differ (a board), else null. */ k3s?: (number[] | null)[]; gap?: number; links?: ThermalLink[];
    /** Still air conducts across gaps between components up to this wide, mm (FR-TCON-004; absent = off). */
    airSpan?: number;
    /** A part's conductivity along X, Y, Z when it differs by direction (FR-TMAT-003), W/(mm·K). */
    k3?: number[];
    /** Per region: a board's conductivity varying over it, from its copper (FR-TBRD-020), else null. */
    kmaps?: (KMap | null)[];
    /** Conductivity changing with temperature (FR-TMAT-004): [°C, factor on k, …] for the part (`kt`) or per region (`kts`, null = constant). */
    kt?: number[]; kts?: (number[] | null)[];
    /**
     * A transient study (FR-TSOL-006): volumetric heat capacity ρ·cp, J/(mm³·K) (`rcs` per region), start
     * temperature °C, end time and output interval s, and the power profile of each heat load by its id.
     */
    transient?: { rc: number; rcs?: number[]; t0: number; end: number; out: number; profiles: Record<string, PowerProfile> };
  };
  /** A modal study: this many modes; loads are not used. */
  /** A buckling study (FR-STU-005): this many load factors, lowest first; the loads are the static study's. */
  buckling?: { count: number };
  modal?: {
    count: number;
    /** Only the modes from `range[0]` to `range[1]` Hz: modes are found from the lowest up, `count` at first and then twice as many, until one lies above the range or there are `max`. */
    range?: [number, number];
    max?: number;
  };
}

/** Volume of a closed, outward-wound triangle mesh. */
export function meshVolume(t: ArrayLike<number>): number {
  let v = 0;
  for (let o = 0; o < t.length; o += 9)
    v += (t[o] * (t[o + 4] * t[o + 8] - t[o + 5] * t[o + 7]) - t[o + 1] * (t[o + 3] * t[o + 8] - t[o + 5] * t[o + 6]) + t[o + 2] * (t[o + 3] * t[o + 7] - t[o + 4] * t[o + 6])) / 6;
  return v;
}

/** Cell size for a body: about `cells` cells of material, never larger than the box's middle dimension. */
export function cellSize(b: SimBody, cells = 150): number {
  const d = [0, 1, 2].map(a => b.hi[a] - b.lo[a]).sort((x, y) => x - y);
  const vol = Math.abs(meshVolume(b.tris)) || d[0] * d[1] * d[2];
  const h = Math.min(Math.cbrt(vol / cells), Math.max(d[1], d[2] / 8));
  // a size that divides the smallest dimension lets flat-sided parts fill whole cells
  const fit = d[0] / Math.max(1, Math.round(d[0] / h));
  return fit > 0.7 * h && fit < 1.4 * h ? fit : h;
}

/**
 * The error of the pass after the ones whose errors are known: they fall by a steady ratio, so the next is
 * e·(e / before), never more than e. Null with fewer than two.
 */
export function passError(known: number[]): number | null {
  const n = known.length;
  if (n < 2) return null;
  const e = known[n - 1], b = known[n - 2];
  return b > 0 ? e * Math.min(1, e / b) : 0;
}

/**
 * Cell size of a thermal study of several bodies: a hot part on a thin board makes a kink in the temperature along its
 * footprint, which cells sized by the whole assembly (a chassis plate under it) resolve poorly
 * (docs/thermal-validation.md). The cells are made no larger than three times the thinnest body's thickness, but not
 * smaller than `THERMAL_MAX_CELLS` cells of material give.
 */
export const THERMAL_MAX_CELLS = 400;
/**
 * With heat entering a board through a part's pads (`ThermalSource.fine`) the cells are sized by the thinnest body's
 * thickness itself, up to this many cells: against CalculiX (docs/thermal-validation.md, case "pads") cells of half
 * the size took the hottest parts from 2.6 % cool to within 0.4 %.
 */
export const THERMAL_PAD_CELLS = 1500;
export function thermalCellSize(body: SimBody, regions: ArrayLike<number>[], pads = false): number {
  const h0 = cellSize(body), floor = cellSize(body, pads ? THERMAL_PAD_CELLS : THERMAL_MAX_CELLS), m = pads ? 1 : 3, most = pads ? THERMAL_PAD_CELLS : THERMAL_MAX_CELLS;
  let t = Infinity;
  for (const tris of regions) {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < tris.length; i++) { const a = i % 3; if (tris[i] < lo[a]) lo[a] = tris[i]; if (tris[i] > hi[a]) hi[a] = tris[i]; }
    t = Math.min(t, hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  }
  if (!(t > 0) || m * t >= h0) return h0;
  const vol = Math.abs(meshVolume(body.tris));
  return vol > 0 ? Math.max(floor, cellSize(body, Math.min(most, vol / (m * t) ** 3))) : h0;
}

/** Whole-body passes (degree 2, 3, 4), then local ones up to this many passes and this degree. */
export const GLOBAL_PASSES = 3, MAX_PASSES = 6, LOCAL_DEGREE = 6;

/**
 * Elements to refine next: the fewest that hold `share` of the error indicator among those still below
 * `pmax`, largest first.
 */
export function markElements(ind: ArrayLike<number>, deg: ArrayLike<number>, share = 0.6, pmax = LOCAL_DEGREE): number[] {
  const open: number[] = [];
  let total = 0;
  for (let e = 0; e < ind.length; e++) if (deg[e] < pmax && ind[e] > 0) { open.push(e); total += ind[e]; }
  open.sort((a, b) => ind[b] - ind[a]);
  const out: number[] = [];
  let sum = 0;
  for (const e of open) {
    if (sum >= share * total) break;
    out.push(e); sum += ind[e];
  }
  return out;
}

/** Local accuracy: how many degrees higher each element of the grid starts, from the triangles it holds. */
export function boostOf(grid: Grid, refine: { tris: ArrayLike<number>; level: number }[]): Int8Array {
  const out = new Int8Array(grid.elems.length);
  for (const r of refine) {
    const { pts, tri } = gridTrianglePoints(r.tris, grid.lo, grid.h, 2);
    const nrm = triNormals(r.tris), eps = 1e-7 * grid.h;
    for (let k = 0; k < pts.n; k++) {
      const o = 4 * k, t = tri[k];
      const c = grid.cellOf(pts.a[o] - eps * nrm[3 * t], pts.a[o + 1] - eps * nrm[3 * t + 1], pts.a[o + 2] - eps * nrm[3 * t + 2]);
      if (c >= 0) { const e = grid.cells[c].el; if (out[e] < r.level) out[e] = r.level; }
    }
  }
  return out;
}

/**
 * The envelope of several load cases' results on the same sample points (FR-LOAD-022): at each point the highest
 * von Mises stress and error estimate, and the displacement of the case that moves the point most.
 */
export function envelope(cases: PassResult[]): PassResult {
  const first = cases[0], n = first.vm.length;
  const u = Float32Array.from(first.u), vm = Float32Array.from(first.vm), err = Float32Array.from(first.err);
  for (const c of cases.slice(1)) {
    for (let i = 0; i < n; i++) {
      if (c.vm[i] > vm[i]) vm[i] = c.vm[i];
      if (c.err[i] > err[i]) err[i] = c.err[i];
      const a = Math.hypot(u[3 * i], u[3 * i + 1], u[3 * i + 2]), b = Math.hypot(c.u[3 * i], c.u[3 * i + 1], c.u[3 * i + 2]);
      if (b > a) { u[3 * i] = c.u[3 * i]; u[3 * i + 1] = c.u[3 * i + 1]; u[3 * i + 2] = c.u[3 * i + 2]; }
    }
  }
  const top = (f: (p: PassResult) => number) => Math.max(...cases.map(f));
  const errors = first.errors.map((_e, i) => { const v = cases.map(c => c.errors[i]).filter((x): x is number => x != null); return v.length ? Math.max(...v) : null; });
  // thermal power cases (FR-TSTU-005): the hottest and coolest of any case, and each component's hottest; flows belong to one case
  const T = first.thermal ? cases.map(c => c.thermal!) : null;
  const thermal = T ? {
    min: Math.min(...T.map(x => x.min)), max: Math.max(...T.map(x => x.max)), applied: Math.max(...T.map(x => x.applied)), flows: [], solves: Math.max(...T.map(x => x.solves)),
    ...(T[0].comps ? { comps: T[0].comps.map((_c, i) => ({ min: Math.min(...T.map(x => x.comps?.[i]?.min ?? Infinity)), max: Math.max(...T.map(x => x.comps?.[i]?.max ?? -Infinity)), mean: Math.max(...T.map(x => x.comps?.[i]?.mean ?? -Infinity)), power: Math.max(...T.map(x => x.comps?.[i]?.power ?? 0)), ...(T.some(x => x.comps?.[i]?.deep) ? { deep: true } : {}) })) } : {}),
  } : undefined;
  return {
    ...first, u, vm, err, errors, maxU: top(c => c.maxU), maxVm: top(c => c.maxVm), dofs: top(c => c.dofs), ms: cases.reduce((s, c) => s + c.ms, 0),
    energy: top(c => c.energy), change: null, reactions: [], applied: { force: [0, 0, 0], moment: [0, 0, 0] }, converged: cases.every(c => c.converged), done: true,
    ...(thermal ? { thermal } : {}),
  };
}

/** Reads a solution anywhere in the body: what the worker keeps of the last pass (FR-RES-030). */
/** Most points a component with no plot point is sampled at, on its own triangles. */
const OWN_POINTS = 256;

/**
 * Fills the temperatures of components that no plot point was given to (a small body whose
 * surface points all fell in a neighbour's cells): sampled at the middles of its own triangles,
 * nudged inwards, instead of reporting 0 °C. A component with no triangles keeps the nearest
 * known values of the whole result (never 0).
 */
export function ownTemps(domains: { tris: ArrayLike<number> }[], counts: ArrayLike<number>, sample: (pos: Float32Array, nrm: Float32Array) => ArrayLike<number>, out: { min: number; max: number; mean: number }[]): void {
  const miss: number[] = [];
  for (let d = 0; d < domains.length; d++) if (!counts[d]) miss.push(d);
  if (!miss.length) return;
  const pos: number[] = [], nrm: number[] = [], of: number[] = [];
  for (const d of miss) {
    const t = domains[d].tris, n = Math.floor(t.length / 9), step = Math.max(1, Math.ceil(n / OWN_POINTS));
    for (let i = 0; i < n; i += step) {
      const o = 9 * i;
      const ux = t[o + 3] - t[o], uy = t[o + 4] - t[o + 1], uz = t[o + 5] - t[o + 2];
      const vx = t[o + 6] - t[o], vy = t[o + 7] - t[o + 1], vz = t[o + 8] - t[o + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz);
      if (!(l > 0)) continue;
      nx /= l; ny /= l; nz /= l;
      pos.push((t[o] + t[o + 3] + t[o + 6]) / 3, (t[o + 1] + t[o + 4] + t[o + 7]) / 3, (t[o + 2] + t[o + 5] + t[o + 8]) / 3);
      nrm.push(nx, ny, nz);
      of.push(d);
    }
  }
  const T = of.length ? sample(Float32Array.from(pos), Float32Array.from(nrm)) : [];
  const sum = new Map<number, number>(), cnt = new Map<number, number>();
  for (let i = 0; i < of.length; i++) {
    const d = of[i], v = T[i];
    if (!Number.isFinite(v)) continue;
    const c = out[d];
    if (v < c.min) c.min = v;
    if (v > c.max) c.max = v;
    sum.set(d, (sum.get(d) ?? 0) + v); cnt.set(d, (cnt.get(d) ?? 0) + 1);
  }
  // still nothing: the mean of the components that were found, so no one reads 0 °C
  let all = 0, k = 0;
  out.forEach((c, d) => { if (counts[d]) { all += c.mean; k++; } });
  for (const d of miss) {
    const c = out[d], m = cnt.get(d);
    if (m) c.mean = sum.get(d)! / m;
    else { const v = k ? all / k : 0; c.min = v; c.max = v; c.mean = v; }
  }
}

/** Points per axis of the box a body's inside is sampled at. Odd, so a round body's axis is one of them. */
export const INNER_GRID = 7;
/** A point inside counts as hotter (or cooler) than the surface only beyond this, K. */
const DEEP_K = 0.02;

/** Points inside the bodies of a study: `of` = the body each one lies in. */
export interface InnerPoints { pos: Float32Array; of: Int32Array }

/**
 * Points inside every body (a grid over its box, the ones the body holds). Results on the plot mesh are surface
 * values; a body heated inside and cooled at its surface (a capacitor's core in its can, a die in its package) is
 * hottest at its middle, which only these points see.
 */
export function innerPoints(domains: { inside: (x: number, y: number, z: number) => boolean; tris: ArrayLike<number> }[], n = INNER_GRID): InnerPoints {
  const pos: number[] = [], of: number[] = [];
  domains.forEach((D, d) => {
    const t = D.tris, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < t.length; i++) { const a = i % 3, v = t[i]; if (v < lo[a]) lo[a] = v; if (v > hi[a]) hi[a] = v; }
    if (!(hi[0] > lo[0] && hi[1] > lo[1] && hi[2] > lo[2])) return;
    for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = Math.fround(lo[0] + ((i + 0.5) / n) * (hi[0] - lo[0])), y = Math.fround(lo[1] + ((j + 0.5) / n) * (hi[1] - lo[1])), z = Math.fround(lo[2] + ((k + 0.5) / n) * (hi[2] - lo[2]));
      if (D.inside(x, y, z)) { pos.push(x, y, z); of.push(d); }
    }
  });
  return { pos: Float32Array.from(pos), of: Int32Array.from(of) };
}

/** Widens each body's lowest and highest temperature by what its inside points read (`deep` = the highest is inside). */
export function innerTemps(P: InnerPoints, sample: (pos: Float32Array) => { temp: ArrayLike<number>; dom?: ArrayLike<number> }, out: { min: number; max: number; mean: number; deep?: boolean }[]): void {
  if (!P.of.length) return;
  const s = sample(P.pos);
  if (!s.dom) return;
  for (let i = 0; i < P.of.length; i++) {
    const d = P.of[i], v = s.temp[i], c = out[d];
    if (s.dom[i] !== d || !c || !Number.isFinite(v)) continue;
    if (v > c.max + DEEP_K) { c.max = v; c.deep = true; }
    if (v < c.min - DEEP_K) c.min = v;
  }
}

export type Sampler = (pos: ArrayLike<number>, nrm?: ArrayLike<number>, hits?: boolean) => { u: Float32Array; vm: Float32Array; err: Float32Array; hit?: Uint8Array; dom?: Uint16Array };

/** The solver's domains for bodies whose materials differ; undefined when one material serves the whole part. */
export function domainsOf(inp: RunInput) {
  const R = inp.regions;
  if (!R || R.length < 2) return undefined;
  const a = R[0].mat;
  // with plasticity bodies that yield at other stresses are kept apart too
  if (!inp.asm && R.every(r => r.mat.E === a.E && r.mat.nu === a.nu && r.mat.rho === a.rho && (!inp.problem.plastic || r.mat.sy === a.sy))) return undefined;
  return R.map(r => ({ inside: insideOf(new MeshBody(r.tris)), mat: { E: r.mat.E, nu: r.mat.nu, rho: r.mat.rho }, tris: r.tris, ...(r.rigid ? { rigid: true } : {}) }));
}
/** `solid` (asked for): 1 where the point is inside the body itself, not only in one of its cells. */
export interface SampleResult { u: Float32Array; vm: Float32Array; err: Float32Array; hit: Uint8Array; solid?: Uint8Array }

/**
 * The solution at points of the body as drawn: with `scale` > 0 the points are places on the deformed shape
 * (x + scale·u(x)), and the place x each came from is found first, by a few fixed-point steps.
 */
export function sampleAt(sample: Sampler, pos: ArrayLike<number>, scale = 0, inside?: (x: number, y: number, z: number) => boolean): SampleResult {
  let at: ArrayLike<number> = pos;
  if (scale > 0) {
    const x = Float64Array.from(pos);
    for (let k = 0; k < 4; k++) {
      const u = sample(x).u;
      for (let i = 0; i < x.length; i++) x[i] = pos[i] - scale * u[i];
    }
    at = x;
  }
  const r = sample(at, undefined, true);
  if (!inside) return { u: r.u, vm: r.vm, err: r.err, hit: r.hit! };
  const n = at.length / 3, solid = new Uint8Array(n);
  for (let i = 0; i < n; i++) solid[i] = r.hit![i] && inside(at[3 * i], at[3 * i + 1], at[3 * i + 2]) ? 1 : 0;
  return { u: r.u, vm: r.vm, err: r.err, hit: r.hit!, solid };
}

/**
 * The passes of a static study on the same cells, until the energy settles: degree 2, 3, 4 everywhere,
 * then local passes that raise the degree by one only in the elements holding most of the error estimate.
 * `keep` gets each pass's solution, to be read later at other points.
 */
/**
 * The temperatures of a temperature load: uniform, or the last pass of the thermal study in `inp.temp.thermal`
 * (solved here; the gradient is −flux / k). A point the thermal solution has no cell for takes the nearest
 * value found a little further in, else the mean.
 */
export function tempField(inp: RunInput): TempField {
  const th = inp.problem.thermo!;
  if (!inp.temp || !(inp.temp.alpha > 0 || inp.temp.alphas?.some(a => a > 0))) throw new Error("E-TH-ALPHA");
  if (th.uniform != null) { const u = th.uniform; return pts => ({ t: new Float64Array(pts.length / 3).fill(u) }); }
  const ti = inp.temp.thermal;
  if (!ti?.thermal) throw new Error("E-TH-NOFIELD");
  let sampler: Sampler | null = null, last: PassResult | undefined;
  for (const p of runThermal(ti, s => { sampler = s; })) last = p;
  if (!sampler || !last) throw new Error("E-TH-NOFIELD");
  const s: Sampler = sampler, TT = ti.thermal, mean = (last.thermal!.min + last.thermal!.max) / 2;
  const c = [(inp.body.lo[0] + inp.body.hi[0]) / 2, (inp.body.lo[1] + inp.body.hi[1]) / 2, (inp.body.lo[2] + inp.body.hi[2]) / 2];
  return (pts, grad) => {
    const n = pts.length / 3, r = s(pts, undefined, true), t = Float64Array.from(r.vm), g = grad ? new Float64Array(3 * n) : undefined;
    const miss: number[] = [];
    for (let i = 0; i < n; i++) if (!r.hit?.[i] || !Number.isFinite(t[i])) miss.push(i);
    if (miss.length) {
      // a little towards the middle of the body
      const q = new Float64Array(3 * miss.length);
      miss.forEach((i, j) => { for (let a = 0; a < 3; a++) q[3 * j + a] = pts[3 * i + a] + 1e-4 * (c[a] - pts[3 * i + a]); });
      const r2 = s(q, undefined, true);
      miss.forEach((i, j) => { t[i] = r2.hit?.[j] ? r2.vm[j] : mean; if (g) for (let a = 0; a < 3; a++) r.u[3 * i + a] = r2.hit?.[j] ? r2.u[3 * j + a] : 0; });
    }
    // ∇T = −flux / k, with the body's own conductivity (by direction for a board, at the temperature when it changes)
    if (g) for (let i = 0; i < n; i++) {
      const d = r.dom?.[i] ?? 0, km = TT.kmaps?.[d], kt = TT.kts ? TT.kts[d] : TT.kt, m = kt ? ktFactor(kt, t[i]) : 1, k = TT.ks?.[d] ?? TT.k;
      const k3 = km ? (([al, th]) => [0, 1, 2].map(a => (a === km.axis ? th : al)))(kmapMean(km, [pts[3 * i], pts[3 * i + 1], pts[3 * i + 2]], 0)) : TT.k3s?.[d] ?? TT.k3;
      for (let a = 0; a < 3; a++) g[3 * i + a] = -r.u[3 * i + a] / ((k3 ? k3[a] : k) * m);
    }
    return { t, g };
  };
}

/** The nonlinear part of a static solve: large deflection, plasticity or both (E-SIM-NOYIELD: no yield strength). */
function nonlinearOf(inp: RunInput, domains?: unknown[]): { nonlinear: NonNullable<StaticProblem["nonlinear"]> } | null {
  const pl = inp.problem.plastic;
  if (!inp.problem.large && !pl) return null;
  let plastic: { sy: number; et?: number; syDom?: number[] } | undefined;
  if (pl && domains && inp.regions) {
    // bodies of their own materials: each yields at its own stress; every body that bends needs one
    const syDom = inp.regions.map(r => r.mat.sy ?? 0);
    if (inp.regions.some((r, i) => !r.rigid && !(syDom[i] > 0))) throw new Error("E-SIM-NOYIELD");
    plastic = { sy: Math.max(...syDom), et: pl.et, syDom };
  } else if (pl) {
    if (!(inp.mat.sy && inp.mat.sy > 0)) throw new Error("E-SIM-NOYIELD");
    plastic = { sy: inp.mat.sy, et: pl.et };
  }
  return { nonlinear: { geo: !!inp.problem.large, ...(plastic ? { plastic } : {}), frames: { pos: inp.pos, nrm: inp.nrm } } };
}

/** The solver's problem of one pass of a static study. */
function staticProblem(inp: RunInput, domains: ReturnType<typeof domainsOf>, inside: Inside, h: number, field: ReturnType<typeof tempField> | undefined, pass: Pick<Parameters<typeof solveStatic>[0], "p" | "grid" | "prev" | "degrees">): Parameters<typeof solveStatic>[0] {
  const pfield = printOf(inp, domains);
  return {
    lo: inp.body.lo, hi: inp.body.hi, inside, h, ...pass, domains, gap: inp.asm?.gap, links: inp.asm?.links, bolts: inp.bolts, welds: inp.welds, connectors: inp.problem.connectors, masses: inp.problem.masses,
    mat: { E: inp.mat.E, nu: inp.mat.nu, rho: inp.mat.rho }, ...(pfield ? { print: pfield } : {}),
    fixed: inp.problem.fixed, loads: inp.problem.loads, gravity: inp.problem.gravity, spin: inp.problem.spin, relief: inp.problem.relief, memory: inp.memory,
    ...(nonlinearOf(inp, domains) ?? {}),
    ...(field ? { thermo: { alpha: inp.temp!.alpha, ...(domains && inp.temp!.alphas ? { alphas: inp.temp!.alphas } : {}), ref: inp.problem.thermo!.ref, field, tris: inp.problem.thermo!.tris } } : {}),
  };
}

/**
 * Smaller cells around the small hollows that carry a high stress (hollows.ts), found by a first quick solve with the plain
 * cells: null when the body has none. A study with large deflection or plasticity is solved linearly there, and contact as
 * sliding: only where the stress is high matters.
 */
function finerCells(inp: RunInput, domains: ReturnType<typeof domainsOf>, inside: Inside, h: number, field: ReturnType<typeof tempField> | undefined) {
  if (inp.finer === false) return null;
  const list = (domains ? domains.filter(d => !d.rigid).map(d => d.tris) : [inp.body.tris]).flatMap(t => hollows(t, 1.6 * h));
  if (!list.length) return null;
  progress("cells", 0, 1);
  const { nonlinear: _, ...linear } = staticProblem(inp, domains, inside, h, field, { p: 2 });
  const r = solveStatic({ ...linear, links: linear.links?.map(l => (l.type === "contact" ? { a: l.a, b: l.b, type: "sliding" as const } : l)) });
  const pos = Float64Array.from(list.flatMap(q => q.p)), nrm = Float64Array.from(list.flatMap(q => q.n));
  return splitAt(list, r.sample(pos, nrm).vm, inp.body.lo, inp.body.hi, h, (lo, size) => boxState(lo, lo.map(v => v + size), inside) !== 0);
}

/**
 * The normal traction a static study puts on each named face, MPa: 0 on a face nothing acts on, −p under pressures, NaN
 * where a support, another load or a joint leaves it unknown.
 */
export function faceTractions(st: Study, names: string[]): Float32Array {
  const off = new Set(st.suppressed ?? []), out = new Float32Array(names.length), at = new Map<string, number[]>();
  names.forEach((n, i) => { const l = at.get(n); if (l) l.push(i); else at.set(n, [i]); });
  const on = (faces: { name: string }[] | undefined, v: number) => { for (const f of faces ?? []) for (const i of at.get(f.name) ?? []) out[i] += v; };
  for (const s of st.supports) if (!off.has(s.id) && !st.settings.relief && !isThermalType(s.type)) on(s.faces, NaN);
  for (const l of st.loads) {
    if (off.has(l.id) || isThermalType(l.type) || l.type === "gravity" || l.type === "centrifugal" || l.type === "temperature") continue;
    if (l.type === "flowp") return out.fill(NaN);
    on(l.faces, l.type === "pressure" ? (l.flip ? 1 : -1) * (l.value?.v ?? 0) : NaN);
  }
  for (const c of st.connectors ?? []) if (!off.has(c.id)) { on(c.faces, NaN); on(c.faces2, NaN); }
  for (const m of st.masses ?? []) if (!off.has(m.id)) on(m.faces, NaN);
  return out;
}

/** `faceTractions` at points: `faceAt` = each point's face by index into `names`, −1 = on none or on several. */
export function pointTractions(st: Study, names: string[], faceAt: ArrayLike<number>): Float32Array {
  const f = faceTractions(st, names);
  return Float32Array.from({ length: faceAt.length }, (_, i) => (faceAt[i] >= 0 ? f[faceAt[i]] : NaN));
}

/** `inp.wall` less the points where bodies touch, a bolt presses or a spot weld joins: the traction there is not known. */
function knownWall(inp: RunInput, domains: ReturnType<typeof domainsOf>, h: number): Float32Array | undefined {
  if (!inp.wall || inp.problem.large || inp.problem.plastic) return undefined;
  if (!domains) return inp.wall;
  const w = Float32Array.from(inp.wall), n = w.length, step = Math.max(inp.asm?.gap ?? 0, ...(inp.asm?.links ?? []).map(l => (l.type === "contact" ? l.reach ?? 0 : 0))) + 2e-3 * h;
  // a box round each patch or spot is enough: a point taken for unknown only keeps the plain stress
  const boxes: number[][] = [];
  const box = (p: ArrayLike<number>, stride: number, r: number) => {
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = 0; i + 2 < p.length; i += stride) for (let a = 0; a < 3; a++) { b[a] = Math.min(b[a], p[i + a] - r); b[3 + a] = Math.max(b[3 + a], p[i + a] + r); }
    if (b[0] <= b[3]) boxes.push(b);
  };
  for (const b of inp.bolts ?? []) { box(b.a, 3, step); box(b.b, 3, step); }
  for (const q of inp.welds ?? []) for (let i = 0; i + 5 < (q.spots?.length ?? 0); i += 6) box(Array.from(q.spots!).slice(i, i + 3), 3, (q.d ?? 0) + step);
  const dbox = domains.map(d => { const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (let i = 0; i < d.tris.length; i++) { const a = i % 3; b[a] = Math.min(b[a], d.tris[i]); b[3 + a] = Math.max(b[3 + a], d.tris[i]); } return b; });
  const within = (b: number[], x: number, y: number, z: number) => x >= b[0] && y >= b[1] && z >= b[2] && x <= b[3] && y <= b[4] && z <= b[5];
  for (let i = 0; i < n; i++) {
    if (!(w[i] === w[i])) continue;
    const x = inp.pos[3 * i], y = inp.pos[3 * i + 1], z = inp.pos[3 * i + 2];
    if (boxes.some(b => within(b, x, y, z))) { w[i] = NaN; continue; }
    // a step out of its own body, just past the surface or past the joining gap, lands in another body
    for (const s of step > 4e-3 * h ? [2e-3 * h, step / 2, step] : [2e-3 * h]) {
      const X = x + s * inp.nrm[3 * i], Y = y + s * inp.nrm[3 * i + 1], Z = z + s * inp.nrm[3 * i + 2];
      if (domains.some((d, k) => within(dbox[k], X, Y, Z) && d.inside(X, Y, Z))) { w[i] = NaN; break; }
    }
  }
  return w;
}

export function* runStatic(inp: RunInput, keep?: (s: Sampler, inside: (x: number, y: number, z: number) => boolean) => void): Generator<PassResult> {
  if (inp.problem.problems.length) throw new Error(`${inp.problem.problems[0].code}: ${inp.problem.problems[0].id}`);
  const field = inp.problem.thermo ? tempField(inp) : undefined;
  if (!inp.problem.loads.length && !inp.problem.thermo && !inp.problem.gravity && !inp.problem.spin?.omega && !inp.problem.spin?.alpha && !inp.problem.fixed.some(s => s.value) && !inp.bolts?.some(b => (b.preload ?? 0) > 0)) throw new Error("E-SIM-NOLOAD");
  if (!inp.problem.fixed.length && !inp.problem.relief) throw new Error("E-SIM-FREE: 6");
  const domains = domainsOf(inp);
  if (inp.problem.relief && !(domains ? domains.every(d => d.mat.rho > 0) : inp.mat.rho > 0)) throw new Error("E-SIM-DENSITY");
  const body = new MeshBody(inp.body.tris);
  const inside = insideOf(body);
  const h = cellSize(inp.body, inp.cells);
  const passes = Math.max(1, Math.min(MAX_PASSES, Math.round(inp.passes)));
  const pfield = printOf(inp, domains);
  let inner: Float32Array | undefined, wall: Float32Array | undefined;
  let grid: Grid | undefined, last = 0, lastU = 0, prev: Float64Array | undefined;
  const known: number[] = [];
  // local passes: each element's degree, and its share of the error when its degree was last raised
  let degrees: Int8Array | undefined, ind: Float64Array | undefined;
  // local accuracy asked for by the user: those elements run ahead of the others from the first pass on
  let boost: Int8Array | undefined;
  const split = finerCells(inp, domains, inside, h, field);
  if (split || inp.problem.refine?.length) grid = makeGrid(inp.body.lo, inp.body.hi, h, inside, { q: 3, depth: 3, fit: 5, domains: domains?.map(d => d.inside), rigid: domains?.map(d => !!d.rigid), ...(split ? { split } : {}) });
  if (grid && inp.problem.refine?.length) {
    boost = boostOf(grid, inp.problem.refine);
    if (!boost.some(v => v > 0)) boost = undefined;
  }
  for (let k = 0; k < passes; k++) {
    progressPass(k + 1, passes);
    const t0 = Date.now();
    let p = k + 2, raised: number | undefined, marked: number[] = [];
    if (boost && k < GLOBAL_PASSES) {
      degrees = new Int8Array(boost.length);
      for (let e = 0; e < boost.length; e++) { degrees[e] = Math.min(LOCAL_DEGREE, k + 2 + boost[e]); p = Math.max(p, degrees[e]); }
    }
    if (k >= GLOBAL_PASSES && grid && ind) {
      degrees ??= new Int8Array(grid.elems.length).fill(GLOBAL_PASSES + 1);
      marked = markElements(ind, degrees);
      if (!marked.length) return;
      for (const e of marked) degrees[e]++;
      raised = marked.length;
      p = 0;
      for (let e = 0; e < degrees.length; e++) p = Math.max(p, degrees[e]);
    }
    const r = solveStatic(staticProblem(inp, domains, inside, h, field, { p, grid, prev, degrees }));
    grid = r.grid;
    prev = r.x;
    if (!ind || !degrees || k < GLOBAL_PASSES) ind = Float64Array.from(r.eta);
    else for (const e of marked) ind[e] = r.eta[e];
    if (r.prevError != null) known.push(r.prevError);
    const errors: (number | null)[] = [...known, passError(known)];
    keep?.(r.sample, inside);
    progress("results", 0, 1);
    const smp = r.sample(inp.pos, inp.nrm, false, (wall ??= knownWall(inp, domains, h))), { u, vm, err, dom } = smp;
    const print = pfield ? printPass(r, smp, inp.pos, (inner ??= printInner(inp.body, inside))) : undefined;
    let maxU = 0, maxVm = 0;
    for (let i = 0; i < vm.length; i++) {
      maxVm = Math.max(maxVm, vm[i]);
      maxU = Math.max(maxU, Math.hypot(u[3 * i], u[3 * i + 1], u[3 * i + 2]));
    }
    const fr = r.nonlinear?.frames, nlSteps = fr ? stepResults(fr) : undefined;
    const peq = fr?.peq?.length ? fr.peq[fr.peq.length - 1] : undefined;
    const change = k ? (Math.abs(r.energy - last) / Math.abs(r.energy || 1)) * 100 : null;
    // the largest displacement must have settled too: with a temperature load or two materials the energy settles a pass
    // before the displacements (a heated lap joint changed 0.1 % in energy and 2.5 % in its largest displacement)
    const uChange = k ? (Math.abs(maxU - lastU) / (maxU || 1)) * 100 : null;
    last = r.energy; lastU = maxU;
    const converged = change != null && change <= inp.energyTol && uChange != null && uChange <= inp.energyTol;
    // what the next pass would take: over the budget, the passes end with this one
    let capped = 0;
    if (!converged && k + 1 < passes) {
      let need = 0;
      if (k + 1 < GLOBAL_PASSES) {
        const d = boost ? Int8Array.from(boost, b => Math.min(LOCAL_DEGREE, k + 3 + b)) : null;
        need = staticMemory(r.grid, d ? d.reduce((a, v) => Math.max(a, v), 0) : k + 3, d);
      } else {
        const d = degrees ? Int8Array.from(degrees) : new Int8Array(ind.length).fill(GLOBAL_PASSES + 1);
        const mk = markElements(ind, d);
        for (const e of mk) d[e]++;
        if (mk.length) need = staticMemory(r.grid, d.reduce((a, v) => Math.max(a, v), 0), d);
      }
      if (need > (inp.memory ?? memoryBudget())) capped = Math.ceil(need / 2 ** 20);
    }
    yield { ...(print ? { print } : {}), pass: k + 1, p, raised, dofs: r.dofs, cells: r.grid.elems.length, memory: r.memory, ...(capped ? { capped } : {}), energy: r.energy, ...(r.nonlinear && inp.problem.large ? { large: { steps: r.nonlinear.steps.length, newton: r.nonlinear.newton, reached: r.nonlinear.reached } } : {}), ...(r.nonlinear?.plastic ? { plastic: { steps: r.nonlinear.steps.length, newton: r.nonlinear.newton, reached: r.nonlinear.reached, yielded: r.nonlinear.plastic.sites ? r.nonlinear.plastic.yielded / r.nonlinear.plastic.sites : 0, peq: r.nonlinear.plastic.peq } } : {}), ...(nlSteps ? { nlSteps } : {}), ...(peq ? { peq } : {}), change, ms: Date.now() - t0, reactions: r.reactions, applied: r.applied, ...(r.accel ? { accel: r.accel } : {}), ...(dom ? { dom } : {}), ...(r.contacts ? { contacts: r.contacts } : {}), ...(r.contactSteps !== undefined ? { contactSteps: r.contactSteps, contactSettled: r.contactSettled, ...(r.contactPts ? { cstate: contactState(r.contactPts, inp.pos, inp.nrm, r.grid.h, inp.asm?.gap ?? 0) } : {}) } : {}), ...(r.bolts ? { bolts: r.bolts } : {}), ...(r.welds ? { welds: r.welds } : {}), ...(r.connectors ? { connectors: r.connectors } : {}), u, vm, err, errors, maxU, maxVm, converged, done: converged || capped > 0 || k === passes - 1 || (k >= GLOBAL_PASSES - 1 && k < passes - 1 && !markElements(ind, degrees ?? new Int8Array(ind.length).fill(GLOBAL_PASSES + 1)).length) };
    if (converged || capped) return;
  }
}

/** Largest displacement and stress per load step. */
export function stepResults(fr: { lambda: number[]; u: Float32Array[]; vm: Float32Array[]; peq?: Float32Array[] }): NlStepResults {
  const maxU: number[] = [], maxVm: number[] = [];
  for (let k = 0; k < fr.lambda.length; k++) {
    const u = fr.u[k], vm = fr.vm[k];
    let a = 0, b = 0;
    for (let i = 0; i < vm.length; i++) { b = Math.max(b, vm[i]); a = Math.max(a, Math.hypot(u[3 * i], u[3 * i + 1], u[3 * i + 2])); }
    maxU.push(a); maxVm.push(b);
  }
  return { lambda: fr.lambda.slice(), u: fr.u, vm: fr.vm, ...(fr.peq ? { peq: fr.peq } : {}), maxU, maxVm };
}

/** The print's field of a run (FR-PRT-003), kept per settings and body; null when not printed. Refused with bodies of their own. */
const printFields = new WeakMap<PrintSettings, WeakMap<ArrayLike<number>, PrintField>>();
function printOf(inp: RunInput, domains: unknown): PrintField | null {
  if (!inp.print) return null;
  if (domains || inp.asm) throw new Error("E-SIM-PRINT: bodies");
  if (inp.temp) throw new Error("E-SIM-PRINT: temperature");
  let m = printFields.get(inp.print);
  if (!m) printFields.set(inp.print, (m = new WeakMap()));
  let f = m.get(inp.body.tris);
  if (!f) m.set(inp.body.tris, (f = printField(inp.body.tris, inp.print)));
  return f;
}
/** Points inside the part on a grid over its box, for the core check (FR-PRT-011). */
export function printInner(b: SimBody, inside: (x: number, y: number, z: number) => boolean, n = 14): Float32Array {
  const out: number[] = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) {
    const x = b.lo[0] + ((i + 0.5) / n) * (b.hi[0] - b.lo[0]), y = b.lo[1] + ((j + 0.5) / n) * (b.hi[1] - b.lo[1]), z = b.lo[2] + ((k + 0.5) / n) * (b.hi[2] - b.lo[2]);
    if (inside(x, y, z)) out.push(x, y, z);
  }
  return Float32Array.from(out);
}
/** A pass's print checks: skin von Mises and layer tension at the surface points, core stress and layer tension inside. */
function printPass(r: StaticResult, smp: ReturnType<StaticResult["sample"]>, pos: ArrayLike<number>, inner: Float32Array): PrintPass {
  const out: PrintPass = { skin: r.printVol?.skin ?? 0, core: r.printVol?.core ?? 0, skinVm: 0, skinAt: [0, 0, 0], bond: 0, bondAt: [0, 0, 0], coreVm: 0, coreAt: [0, 0, 0] };
  const look = (s: ReturnType<StaticResult["sample"]>, P: ArrayLike<number>) => {
    for (let i = 0; i < s.vm.length; i++) {
      const at = [P[3 * i], P[3 * i + 1], P[3 * i + 2]];
      if (s.core?.[i]) { if (s.vm[i] > out.coreVm) { out.coreVm = s.vm[i]; out.coreAt = at; } }
      else if (s.vm[i] > out.skinVm) { out.skinVm = s.vm[i]; out.skinAt = at; }
      const t = s.szz?.[i] ?? 0;
      if (t > out.bond) { out.bond = t; out.bondAt = at; }
    }
  };
  look(smp, pos);
  if (inner.length) look(r.sample(inner), inner);
  return out;
}

/**
 * The passes of a buckling study (FR-STU-005): degree 2, 3, 4 on the same cells; each pass solves the static loads,
 * makes the geometric stiffness of that stress and finds the lowest load factors, starting from the shapes of the
 * pass before, until the lowest factor settles within `energyTol` %. The loads must be constant (no temperature).
 */
export function* runBuckling(inp: RunInput): Generator<PassResult> {
  if (inp.problem.problems.length) throw new Error(`${inp.problem.problems[0].code}: ${inp.problem.problems[0].id}`);
  if (inp.problem.thermo) throw new Error("E-SIM-BUCKLETEMP");
  if (!inp.problem.loads.length && !inp.problem.gravity && !inp.problem.spin?.omega && !inp.problem.fixed.some(s => s.value) && !inp.bolts?.some(b => (b.preload ?? 0) > 0)) throw new Error("E-SIM-NOLOAD");
  if (!inp.problem.fixed.length) throw new Error("E-SIM-FREE: 6");
  const domains = domainsOf(inp);
  const body = new MeshBody(inp.body.tris);
  const inside = insideOf(body);
  const h = cellSize(inp.body, inp.cells);
  const passes = Math.max(1, Math.min(MODAL_PASSES, Math.round(inp.passes)));
  const pfield = printOf(inp, domains);
  const count = Math.max(1, Math.round(inp.buckling?.count ?? 3));
  let grid: Grid | undefined, start: Float64Array[] | undefined, before: number | null = null;
  for (let k = 0; k < passes; k++) {
    progressPass(k + 1, passes);
    const t0 = Date.now(), p = k + 2;
    const r = solveStatic({
      lo: inp.body.lo, hi: inp.body.hi, inside, h, p, grid, domains, gap: inp.asm?.gap, links: inp.asm?.links, bolts: inp.bolts, welds: inp.welds, connectors: inp.problem.connectors, masses: inp.problem.masses,
      mat: { E: inp.mat.E, nu: inp.mat.nu, rho: inp.mat.rho }, ...(pfield ? { print: pfield } : {}),
      fixed: inp.problem.fixed, loads: inp.problem.loads, gravity: inp.problem.gravity, spin: inp.problem.spin, memory: inp.memory,
      buckling: { count, start },
    });
    grid = r.grid; start = r.space;
    const found = r.buckles ?? [];
    const shapes: Float32Array[] = [];
    found.forEach((_b, i) => {
      r.use!(i);
      const u = r.sample(inp.pos, inp.nrm).u;
      // largest displacement 1, its largest component positive, so a shape looks the same in every pass
      let top = 0, at = 0;
      for (let j = 0; j < u.length; j += 3) { const l = Math.hypot(u[j], u[j + 1], u[j + 2]); if (l > top) { top = l; at = j; } }
      let sign = 1;
      if (top > 0) { const a = [Math.abs(u[at]), Math.abs(u[at + 1]), Math.abs(u[at + 2])], c = a.indexOf(Math.max(...a)); sign = u[at + c] < 0 ? -1 : 1; }
      const f = top > 0 ? sign / top : 1;
      for (let j = 0; j < u.length; j++) u[j] *= f;
      shapes.push(u);
    });
    const first = found[0]?.factor ?? null;
    const change = before != null && first != null ? (Math.abs(first - before) / Math.abs(first)) * 100 : null;
    before = first;
    const n = inp.pos.length / 3;
    const converged = change != null && change <= inp.energyTol;
    const need = !converged && k + 1 < passes ? staticMemory(r.grid, p + 1) : 0;
    const capped = need > (inp.memory ?? memoryBudget()) ? Math.ceil(need / 2 ** 20) : 0;
    yield {
      pass: k + 1, p, dofs: r.dofs, cells: r.grid.elems.length, memory: r.memory, ...(capped ? { capped } : {}), energy: r.energy, change, ms: Date.now() - t0, reactions: r.reactions, applied: r.applied,
      u: shapes[0] ? Float32Array.from(shapes[0]) : new Float32Array(3 * n), vm: new Float32Array(n), err: new Float32Array(n), errors: [],
      maxU: shapes.length ? 1 : 0, maxVm: 0, converged, done: converged || capped > 0 || k === passes - 1,
      modes: found.map(b => ({ hz: 0, rigid: false, eff: [0, 0, 0] as [number, number, number], factor: b.factor })), shapes,
      ...(r.reversed != null ? { reversed: r.reversed } : {}),
    };
    if (converged || capped) return;
  }
}

/**
 * The passes of a modal study (FR-RES-020..022): degree 2, 3, 4 on the same cells, each starting from the
 * modes of the one before, until the elastic frequencies settle within `energyTol` %.
 */
export function* runModal(inp: RunInput): Generator<PassResult> {
  if (inp.problem.problems.length) throw new Error(`${inp.problem.problems[0].code}: ${inp.problem.problems[0].id}`);
  const domains = domainsOf(inp);
  if (!(domains ? domains.every(d => d.mat.rho > 0) : inp.mat.rho > 0)) throw new Error("E-SIM-DENSITY");
  const body = new MeshBody(inp.body.tris);
  const inside = insideOf(body);
  const h = cellSize(inp.body, inp.cells);
  const passes = Math.max(1, Math.min(MODAL_PASSES, Math.round(inp.passes)));
  const pfield = printOf(inp, domains);
  let count = Math.max(1, Math.round(inp.modal?.count ?? 6));
  const range = inp.modal?.range, most = Math.max(count, Math.round(inp.modal?.max ?? count));
  let grid: Grid | undefined, start: Float64Array[] | undefined, before: number[] | null = null;
  const none: Reaction = { force: [0, 0, 0], moment: [0, 0, 0] };
  for (let k = 0; k < passes; k++) {
    progressPass(k + 1, passes);
    const t0 = Date.now(), p = k + 2;
    const solve = () => solveStatic({
      lo: inp.body.lo, hi: inp.body.hi, inside, h, p, grid, domains, gap: inp.asm?.gap, links: inp.asm?.links, bolts: inp.bolts, welds: inp.welds, connectors: inp.problem.connectors, masses: inp.problem.masses,
      mat: { E: inp.mat.E, nu: inp.mat.nu, rho: inp.mat.rho }, ...(pfield ? { print: pfield } : {}),
      fixed: inp.problem.fixed, loads: [], modal: { count, start }, memory: inp.memory,
    });
    let r = solve();
    grid = r.grid; start = r.space;
    // a frequency range: more modes until one lies above it (the count then stays for the later passes)
    while (range && count < most && (r.modes ?? []).length >= count && !(r.modes ?? []).some(m => m.hz > range[1])) {
      count = Math.min(most, count * 2);
      r = solve();
      start = r.space;
    }
    const found = r.modes ?? [];
    const more = !!range && found.length >= count && !found.some(m => m.hz > range[1]);
    const keep = found.map(m => !range || (m.rigid ? range[0] <= 0 : m.hz >= range[0] && m.hz <= range[1]));
    const shapes: Float32Array[] = [];
    found.forEach((_m, i) => {
      r.use!(i);
      const u = r.sample(inp.pos, inp.nrm).u;
      // largest displacement 1, and its largest component positive, so a mode looks the same in every pass
      let top = 0, at = 0;
      for (let j = 0; j < u.length; j += 3) { const l = Math.hypot(u[j], u[j + 1], u[j + 2]); if (l > top) { top = l; at = j; } }
      let sign = 1;
      if (top > 0) { const a = [Math.abs(u[at]), Math.abs(u[at + 1]), Math.abs(u[at + 2])], c = a.indexOf(Math.max(...a)); sign = u[at + c] < 0 ? -1 : 1; }
      const f = top > 0 ? sign / top : 1;
      for (let j = 0; j < u.length; j++) u[j] *= f;
      shapes.push(u);
    });
    const freqs = found.map(m => m.hz);
    let change: number | null = null;
    if (before) {
      change = 0;
      found.forEach((m, i) => { if (keep[i] && !m.rigid && before![i] > 0) change = Math.max(change!, (Math.abs(m.hz - before![i]) / m.hz) * 100); });
    }
    before = freqs;
    const kept = found.filter((_m, i) => keep[i]), keptShapes = shapes.filter((_s, i) => keep[i]);
    const first = Math.max(0, kept.findIndex(m => !m.rigid));
    const n = inp.pos.length / 3;
    const converged = change != null && change <= inp.energyTol;
    const need = !converged && k + 1 < passes ? staticMemory(r.grid, p + 1) : 0;
    const capped = need > (inp.memory ?? memoryBudget()) ? Math.ceil(need / 2 ** 20) : 0;
    yield {
      pass: k + 1, p, dofs: r.dofs, cells: r.grid.elems.length, memory: r.memory, ...(capped ? { capped } : {}), energy: 0, change, ms: Date.now() - t0, reactions: [], applied: none,
      u: keptShapes[first] ? Float32Array.from(keptShapes[first]) : new Float32Array(3 * n), vm: new Float32Array(n), err: new Float32Array(n), errors: [],
      maxU: keptShapes.length ? 1 : 0, maxVm: 0, converged, done: converged || capped > 0 || k === passes - 1,
      modes: kept.map(m => ({ hz: m.hz, rigid: m.rigid, eff: m.eff })), shapes: keptShapes, mass: r.mass, ...(more ? { more: true } : {}),
    };
    if (converged || capped) return;
  }
}

/**
 * The passes of a thermal study (FR-TSOL-010): degree 2, 3, 4 on the same cells, until no temperature changes by
 * more than `energyTol` % of the temperature range. `keep` gets each pass's solution (temperature as `vm`, heat
 * flux as `u`), to be read later at other points.
 */
/** View factors of a set-up's exchanges against the whole surface, found once per set-up (they do not change between passes). */
const views = new WeakMap<ThermalSetup, ThermalExchange[]>();
export function exchangesOf(set: ThermalSetup, body: SimBody): ThermalExchange[] | undefined {
  if (!set.exchanges?.length) return undefined;
  let got = views.get(set);
  if (!got) { got = set.exchanges.map(x => ({ ...x, f: viewFactor(x.a, x.b, body.tris).fab })); views.set(set, got); }
  return got;
}

/** A hash of some numbers (their float64 bits), for keys. */
function hashOf(a: ArrayLike<number> | undefined, h = 2166136261): number {
  if (!a) return h;
  const f = new Float64Array(1), u = new Uint32Array(f.buffer);
  for (let i = 0; i < a.length; i++) { f[0] = a[i]; h = Math.imul(h ^ u[0], 16777619); h = Math.imul(h ^ u[1], 16777619); }
  return h >>> 0;
}

/**
 * FR-TSOL-021: what a thermal solve's matrix depends on: the body and its regions, conductivities, joins, the cell
 * size and every sink's faces and kind (fixed temperature, or film and its coefficient), but not the temperatures,
 * ambients or powers, which only change the load.
 */
export function reuseKey(inp: RunInput, h: number): string {
  const T = inp.thermal!;
  return JSON.stringify([
    hashOf(inp.body.tris), inp.body.lo, inp.body.hi, h, inp.memory ?? null, T.k, T.ks ?? null, T.k3s ?? null, T.k3 ?? null, T.kt ?? null, T.kts ?? null, T.gap ?? null, T.airSpan ?? null, T.links ?? null,
    (T.kmaps ?? []).map(m => (m ? [m.axis, m.ua, m.va, m.u0, m.v0, m.cell, m.nu, m.nv, hashOf(m.along), hashOf(m.through)] : null)),
    (inp.regions ?? []).map(r => hashOf(r.tris)),
    T.setup.sinks.map(s => [hashOf(s.tris), s.temp !== undefined ? "t" : "f", s.temp !== undefined ? 0 : s.h ?? 0, s.emissivity ?? 0, !!s.free, s.natural ? hashOf(s.natural.gap) + 1 : 0, s.forced ? hashOf(s.forced.h) : 0, s.forced?.amb ? hashOf(s.forced.amb) : 0]),
    (T.setup.exchanges ?? []).length,
  ]);
}

/** Degrees ahead under a package part's pads, footprint or heatsink contact (`thermalBoost`). */
export const PAD_FINE = 2;

/**
 * Board heat entering through small faces (FR-TBRD-003, the package's pads and footprints): the elements holding
 * those faces start `fine` degrees ahead of the rest (as `boostOf` does for a structural study's refined faces), since
 * the temperature peaks there over a few millimetres the whole-body passes resolve slowly. Null when no source asks.
 */
export function thermalBoost(inp: RunInput, h: number, inside: (x: number, y: number, z: number) => boolean, domains?: { inside: (x: number, y: number, z: number) => boolean }[]): { grid: Grid; level: Int8Array } | null {
  const fine = inp.thermal!.setup.sources.filter(s => s.tris && (s.fine ?? 0) > 0).map(s => ({ tris: s.tris!, level: Math.min(MAX_REFINE, Math.round(s.fine!)) }));
  if (!fine.length || inp.thermal!.transient) return null;
  const grid = makeGrid(inp.body.lo, inp.body.hi, h, inside, { q: 3, depth: 3, fit: 5, domains: domains?.map(d => d.inside) });
  const level = boostOf(grid, fine);
  if (!level.some(v => v > 0)) return null;
  // the peak spreads past the faces' own cells: every body's neighbouring cells (edges and corners too) one degree less
  const near = Int8Array.from(level), maps = grid.maps.length;
  for (const C of grid.cells) {
    const L = level[C.el] - 1;
    if (L < 1) continue;
    const [i, j, k] = C.ijk;
    for (let d = 0; d < maps; d++) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      const n = grid.at(i + a, j + b, k + c, d);
      if (n >= 0 && near[grid.cells[n].el] < L) near[grid.cells[n].el] = L;
    }
  }
  return { grid, level: near };
}

export function* runThermal(inp: RunInput, keep?: (s: Sampler, inside: (x: number, y: number, z: number) => boolean) => void): Generator<PassResult> {
  const T = inp.thermal!, set = T.setup, exchanges = exchangesOf(set, inp.body);
  if (set.problems.length) throw new Error(`${set.problems[0].code}: ${set.problems[0].id}`);
  const R = T.ks && inp.regions && inp.regions.length > 1 ? inp.regions : null;
  if (R ? T.ks!.some(v => !(v > 0)) : !((T.ks?.[0] ?? T.k) > 0)) throw new Error("E-TH-NOK");
  if (!set.sinks.length) throw new Error(R ? `E-TH-NOSINK: ${R.map((_r, i) => i).join(",")}` : "E-TH-NOSINK");
  const domains = R?.map((r, i) => ({ inside: insideOf(new MeshBody(r.tris)), k: T.ks![i], ...(T.k3s?.[i] ? { k3: T.k3s[i]! } : {}), ...(T.kmaps?.[i] ? { kmap: T.kmaps[i]! } : {}), ...(T.kts?.[i] ? { kt: T.kts[i]! } : {}), tris: r.tris }));
  // nothing brings heat and nothing differs: every point would just sit at the one temperature
  const temps = new Set(set.sinks.map(s => s.temp ?? s.ambient ?? 0));
  if (!set.sources.some(s => (s.power ?? 0) !== 0 || (s.flux ?? 0) !== 0 || (s.density ?? 0) !== 0) && temps.size < 2) throw new Error("E-TH-NOHEAT");
  const inside = insideOf(new MeshBody(inp.body.tris));
  const pads = set.sources.some(q => q.tris && (q.fine ?? 0) > 0);
  const h = inp.cells || !R ? cellSize(inp.body, inp.cells) : thermalCellSize(inp.body, R.map(r => r.tris), pads);
  const passes = Math.max(1, Math.min(MAX_PASSES, Math.round(inp.passes)));
  let grid: Grid | undefined, prev: Float64Array | undefined, before: Float32Array | null = null;
  let inner: InnerPoints | undefined;
  const known: number[] = [], none: Reaction = { force: [0, 0, 0], moment: [0, 0, 0] };
  const reuse = reuseKey(inp, h);
  let airT: number | undefined;
  // FR-TSOL-003 local passes (as runStatic): each element's degree, and its share of the error when its degree was last raised
  let degrees: Int8Array | undefined, ind: Float64Array | undefined;
  // heat entering through small faces (a part's pads on a board): the elements under them run ahead from the first pass
  const boost = thermalBoost(inp, h, inside, domains);
  if (boost) grid = boost.grid;
  for (let k = 0; k < passes; k++) {
    progressPass(k + 1, passes);
    const t0 = Date.now();
    let p = k + 2, raised: number | undefined, marked: number[] = [];
    if (boost && k < GLOBAL_PASSES) {
      degrees = new Int8Array(boost.level.length);
      for (let e = 0; e < degrees.length; e++) { degrees[e] = Math.min(LOCAL_DEGREE, k + 2 + boost.level[e]); p = Math.max(p, degrees[e]); }
    }
    if (k >= GLOBAL_PASSES && grid && ind) {
      degrees ??= new Int8Array(grid.elems.length).fill(GLOBAL_PASSES + 1);
      marked = markElements(ind, degrees);
      if (!marked.length) return;
      for (const e of marked) degrees[e]++;
      raised = marked.length;
      p = 0;
      for (let e = 0; e < degrees.length; e++) p = Math.max(p, degrees[e]);
    }
    const r = solveThermal({ lo: inp.body.lo, hi: inp.body.hi, inside, h, p, k: T.ks?.[0] ?? T.k, ...(T.kt ? { kt: T.kt } : {}), ...(!domains && (T.k3 ?? T.k3s?.[0]) ? { k3: (T.k3 ?? T.k3s![0])! } : {}), grid, prev, ...(degrees ? { degrees } : {}), sinks: set.sinks, sources: set.sources, ...(exchanges ? { exchanges } : {}), memory: inp.memory, ...(domains ? { domains, gap: T.gap, links: T.links, ...(T.airSpan ? { airSpan: T.airSpan, ...(airT !== undefined ? { airT } : {}) } : {}) } : {}), reuse: airT !== undefined ? `${reuse}|air${airT}` : reuse });
    grid = r.grid; prev = r.x;
    // still air across gaps is taken at the mean temperature of its contacts in this pass for the next (FR-TCON-004)
    airT = airMean(r.contacts) ?? airT;
    if (!ind || !degrees || k < GLOBAL_PASSES) ind = Float64Array.from(r.eta);
    else for (const e of marked) ind[e] = r.eta[e];
    if (r.prevError != null) known.push(r.prevError);
    const sampler: Sampler = (pos, nrm, hits) => { const s = r.sample(pos, nrm, hits); return { u: s.flux, vm: s.temp, err: s.err, ...(s.hit ? { hit: s.hit } : {}), ...(s.dom ? { dom: s.dom } : {}) }; };
    keep?.(sampler, inside);
    progress("results", 0, 1);
    const s = r.sample(inp.pos, inp.nrm);
    let min = Infinity, max = -Infinity, maxU = 0, moved = 0;
    for (let i = 0; i < s.temp.length; i++) {
      const v = s.temp[i];
      if (v < min) min = v;
      if (v > max) max = v;
      maxU = Math.max(maxU, Math.hypot(s.flux[3 * i], s.flux[3 * i + 1], s.flux[3 * i + 2]));
      if (before) moved = Math.max(moved, Math.abs(v - before[i]));
    }
    if (!s.temp.length) { min = 0; max = 0; }
    // by component: the temperatures on its surface and the heat made in it
    let comps: ThermalComp[] | undefined;
    if (domains && s.dom) {
      comps = domains.map(() => ({ min: Infinity, max: -Infinity, mean: 0, power: 0 }));
      const cnt = new Float64Array(domains.length);
      for (let i = 0; i < s.temp.length; i++) { const c = comps[s.dom[i]], v = s.temp[i]; if (v < c.min) c.min = v; if (v > c.max) c.max = v; c.mean += v; cnt[s.dom[i]]++; }
      comps.forEach((c, i) => { if (cnt[i]) c.mean /= cnt[i]; });
      ownTemps(domains, cnt, (pos, nrm) => r.sample(pos, nrm).temp, comps);
      innerTemps((inner ??= innerPoints(domains)), pos => r.sample(pos), comps);
      for (const q of set.sources) {
        if (q.tris && q.dom !== undefined && q.power && comps[q.dom]) comps[q.dom].power += q.power;
        if (q.tris || !(q.power || q.density)) continue;
        const ds = q.doms ?? domains.map((_d, i) => i);
        let vol = 0;
        for (const d of ds) vol += r.volumes[d] ?? 0;
        if (vol > 0) for (const d of ds) comps[d].power += q.density !== undefined ? q.density * (r.volumes[d] ?? 0) : (q.power! * (r.volumes[d] ?? 0)) / vol;
      }
      // what leaves each component's own surface (to the air or a fixed temperature): its heat less what it conducts away
      comps.forEach(c => { c.out = c.power; });
      for (const c of r.contacts ?? []) { if (comps[c.a]) comps[c.a].out! -= c.heat; if (comps[c.b]) comps[c.b].out! += c.heat; }
      for (const x of r.exchanges ?? []) if (x.da !== undefined && x.db !== undefined && x.da !== x.db) { comps[x.da].out! -= x.heat; comps[x.db].out! += x.heat; }
      // how that heat leaves (FR-TRES-005): by the sinks on its surface, by radiation to other components, by conduction
      comps.forEach(c => { c.conv = 0; c.rad = 0; c.held = 0; c.cond = 0; });
      for (const f of r.flows) if (f.doms) comps.forEach((c, i) => { c.conv! += f.doms![3 * i]; c.rad! += f.doms![3 * i + 1]; c.held! += f.doms![3 * i + 2]; });
      for (const c of r.contacts ?? []) { if (comps[c.a]) comps[c.a].cond! += c.heat; if (comps[c.b]) comps[c.b].cond! -= c.heat; }
      for (const x of r.exchanges ?? []) if (x.da !== undefined && x.db !== undefined && x.da !== x.db) { comps[x.da].rad! += x.heat; comps[x.db].rad! -= x.heat; }
    }
    // the range the change is measured against takes in the surroundings, so a nearly even part still converges
    let lo = min, hi = max;
    for (const q of set.sinks) { const v = q.temp ?? q.ambient ?? min; lo = Math.min(lo, v); hi = Math.max(hi, v); }
    const change = before ? (100 * moved) / Math.max(hi - lo, 1e-9) : null;
    before = s.temp.slice(); // a copy: the worker hands the pass's own arrays over
    const converged = change != null && change <= inp.energyTol;
    let need = 0, more = k + 1 < passes;
    if (!converged && more) {
      if (k + 1 < GLOBAL_PASSES) need = boost ? thermalMemory(r.grid, p + 1, Int8Array.from(boost.level, b => Math.min(LOCAL_DEGREE, k + 3 + b))) : thermalMemory(r.grid, p + 1);
      else {
        const d = degrees ? Int8Array.from(degrees) : new Int8Array(ind.length).fill(GLOBAL_PASSES + 1), mk = markElements(ind, d);
        for (const e of mk) d[e]++;
        more = mk.length > 0;
        if (more) need = thermalMemory(r.grid, d.reduce((a, v) => Math.max(a, v), 0), d);
      }
    }
    const capped = need > (inp.memory ?? memoryBudget()) ? Math.ceil(need / 2 ** 20) : 0;
    yield {
      pass: k + 1, p, ...(raised ? { raised } : {}), dofs: r.dofs, cells: r.grid.elems.length, memory: r.memory, ...(capped ? { capped } : {}), energy: r.energy, change, ms: Date.now() - t0, reactions: [], applied: none,
      u: s.flux, vm: s.temp, err: s.err, errors: [...known, passError(known)], maxU, maxVm: max, converged, done: converged || capped > 0 || !more,
      ...(s.dom ? { dom: s.dom } : {}),
      thermal: { min, max, applied: r.applied, flows: mergeFlows(r.flows, set.sinkRow), solves: r.iterations, ...(r.kSteps ? { kSteps: r.kSteps } : {}), ...(r.reused ? { reused: true } : {}), ...(r.airSteps ? { airSteps: r.airSteps } : {}), ...(domains ? { contacts: r.contacts, comps } : {}), ...(r.exchanges ? { exchanges: r.exchanges } : {}) },
    };
    if (converged || capped) return;
  }
}

/**
 * The passes of a transient thermal study (FR-TSOL-006): when heat is made, steady passes at degree 2 and 3 first
 * (they choose the degree and show where the temperatures head), then the run in time at that degree from the start
 * temperature. The last pass carries every output time's temperatures at the sample points; its `vm` is the last one.
 */
/** A transient output time's per-domain temperatures as the steady result's component rows (power = the steady one's, at full power). */
export function frameComps(stats: { min: number; max: number; mean: number; deep?: boolean }[], powers: number[]) {
  return stats.map((c, d) => ({ ...c, power: powers[d] ?? 0 }));
}

export function* runTransient(inp: RunInput): Generator<PassResult> {
  const T = inp.thermal!, Tr = T.transient!, set = T.setup;
  if (set.problems.length) throw new Error(`${set.problems[0].code}: ${set.problems[0].id}`);
  const R = T.ks && inp.regions && inp.regions.length > 1 ? inp.regions : null;
  if (R ? T.ks!.some(v => !(v > 0)) : !((T.ks?.[0] ?? T.k) > 0)) throw new Error("E-TH-NOK");
  if (R ? (Tr.rcs ?? []).length !== R.length || Tr.rcs!.some(v => !(v > 0)) : !(Tr.rc > 0)) throw new Error("E-TH-NOCP");
  if (!set.sinks.length) throw new Error(R ? `E-TH-NOSINK: ${R.map((_r, i) => i).join(",")}` : "E-TH-NOSINK");
  if (!(Tr.end > 0)) throw new Error("E-TH-TIME");
  const heat = set.sources.some(s => (s.power ?? 0) !== 0 || (s.flux ?? 0) !== 0 || (s.density ?? 0) !== 0);
  const temps = new Set(set.sinks.map(s => s.temp ?? s.ambient ?? 0));
  if (!heat && temps.size < 2 && temps.has(Tr.t0)) throw new Error("E-TH-NOHEAT");
  let p = 2, pass = 0, steady: number | null = null, powers: number[] = [];
  // the last steady pass's cells, matrix and surface points are the warm-up's own: kept for it instead of made again
  let built: unknown;
  if (heat) {
    keepBuild(true);
    try {
      for (const r of runThermal({ ...inp, cells: inp.cells ?? 150, passes: Math.min(2, Math.max(1, Math.round(inp.passes))) })) {
        pass = r.pass; p = r.p; steady = r.thermal?.max ?? null; powers = (r.thermal?.comps ?? []).map(c => c.power);
        yield { ...r, done: false, converged: false };
      }
      built = takeBuild();
    } finally { keepBuild(false); }
  }
  progressPass(0, 0);
  const t0 = Date.now();
  const domains = R?.map((r, i) => ({ inside: insideOf(new MeshBody(r.tris)), k: T.ks![i], ...(T.k3s?.[i] ? { k3: T.k3s[i]! } : {}), ...(T.kmaps?.[i] ? { kmap: T.kmaps[i]! } : {}), ...(T.kts?.[i] ? { kt: T.kts[i]! } : {}), tris: r.tris }));
  const inside = insideOf(new MeshBody(inp.body.tris));
  const h = cellSize(inp.body, inp.cells);
  const times = outputTimes(Tr.end, Tr.out);
  const prof = set.sources.map(s => (s.id ? Tr.profiles[s.id] : undefined));
  const maxStep = Math.min(...prof.map(x => profileStep(x, Tr.end)));
  const frames: Float32Array[] = [], min: number[] = [], max: number[] = [], put: number[] = [], out: number[] = [];
  const comps: number[][] = [], cstats: { min: number; max: number; mean: number; deep?: boolean }[][] = [];
  let inner: InnerPoints | undefined;
  let flux = new Float32Array(3 * (inp.pos.length / 3)), dom: Uint16Array | undefined, flows: SinkFlow[] = [];
  const r = transientThermal(
    { lo: inp.body.lo, hi: inp.body.hi, inside, h, p, k: T.ks?.[0] ?? T.k, ...(T.kt ? { kt: T.kt } : {}), ...(!domains && (T.k3 ?? T.k3s?.[0]) ? { k3: (T.k3 ?? T.k3s![0])! } : {}), sinks: set.sinks, sources: set.sources, ...(set.exchanges?.length ? { exchanges: exchangesOf(set, inp.body) } : {}), memory: inp.memory, ...(domains ? { domains, gap: T.gap, links: T.links, ...(T.airSpan ? { airSpan: T.airSpan } : {}) } : {}) },
    {
      rc: R ? Tr.rcs! : [Tr.rc], t0: Tr.t0, times, built, ...(Number.isFinite(maxStep) ? { maxStep } : {}), breaks: prof.flatMap(profileBreaks),
      factor: (i, t) => profileFactor(prof[i], t),
      frame: (k, _t, sample, fl, applied) => {
        const s = sample(inp.pos, inp.nrm);
        let lo = Infinity, hi = -Infinity;
        for (const v of s.temp) { if (v < lo) lo = v; if (v > hi) hi = v; }
        if (!s.temp.length) { lo = 0; hi = 0; }
        frames[k] = s.temp; min[k] = lo; max[k] = hi; put[k] = applied; out[k] = fl.reduce((a, f) => a + f.out, 0);
        if (domains && s.dom) {
          const m = domains.map(() => -Infinity), lo = domains.map(() => Infinity), sum = domains.map(() => 0), n = domains.map(() => 0);
          for (let i = 0; i < s.temp.length; i++) { const d = s.dom[i], v = s.temp[i]; if (v > m[d]) m[d] = v; if (v < lo[d]) lo[d] = v; sum[d] += v; n[d]++; }
          const st: { min: number; max: number; mean: number; deep?: boolean }[] = m.map((v, d) => (n[d] ? { min: lo[d], max: v, mean: sum[d] / n[d] } : { min: Infinity, max: -Infinity, mean: 0 }));
          ownTemps(domains, n, (pos, nrm) => sample(pos, nrm).temp, st);
          innerTemps((inner ??= innerPoints(domains)), pos => sample(pos), st);
          cstats[k] = st;
          comps[k] = st.map(x => x.max);
          dom = s.dom;
        }
        if (k === times.length - 1) { flux = s.flux; flows = mergeFlows(fl, set.sinkRow); }
      },
    },
  );
  const last = frames[frames.length - 1];
  let maxU = 0;
  for (let i = 0; i < flux.length; i += 3) maxU = Math.max(maxU, Math.hypot(flux[i], flux[i + 1], flux[i + 2]));
  const none: Reaction = { force: [0, 0, 0], moment: [0, 0, 0] };
  yield {
    pass: pass + 1, p, dofs: r.dofs, cells: r.grid.elems.length, memory: r.memory, energy: 0, change: null, ms: Date.now() - t0, reactions: [], applied: none,
    u: flux, vm: Float32Array.from(last), err: new Float32Array(last.length), errors: [], maxU, maxVm: max[max.length - 1], converged: true, done: true,
    ...(dom ? { dom } : {}),
    thermal: { min: min[min.length - 1], max: max[max.length - 1], applied: put[put.length - 1], flows, solves: r.solves, ...(domains && cstats.length ? { comps: frameComps(cstats[cstats.length - 1], powers) } : {}) },
    transient: { times, frames, min, max, put, out, ...(domains ? { comps, cstats } : {}), steps: r.steps, rejected: r.rejected, dt: r.dt, capacity: r.capacity, t0: Tr.t0, steady },
  };
}

/**
 * The contact state at each plot point (FR-FC-002): the state of the nearest contact point within half a cell (plus the
 * gap, so the other part's face takes it too) whose normal lies along the point's own (side faces at a contact's rim
 * stay out); NaN where none is.
 */
export function contactState(cp: Float32Array, pos: Float32Array, nrm: Float32Array, h: number, gap: number): Float32Array {
  const n = pos.length / 3, out = new Float32Array(n).fill(NaN), m = cp.length / 7;
  if (!m) return out;
  const cell = 0.5 * h + gap, reach2 = cell * cell, bins = new Map<string, number[]>();
  const key = (x: number, y: number, z: number) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
  for (let k = 0; k < m; k++) { const kk = key(cp[7 * k], cp[7 * k + 1], cp[7 * k + 2]); const b = bins.get(kk); if (b) b.push(k); else bins.set(kk, [k]); }
  for (let i = 0; i < n; i++) {
    const x = pos[3 * i], y = pos[3 * i + 1], z = pos[3 * i + 2], ix = Math.floor(x / cell), iy = Math.floor(y / cell), iz = Math.floor(z / cell);
    let best = reach2, got = NaN;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      const list = bins.get(`${ix + a},${iy + b},${iz + c}`);
      if (list) for (const k of list) {
        const o = 7 * k, d2 = (cp[o] - x) ** 2 + (cp[o + 1] - y) ** 2 + (cp[o + 2] - z) ** 2;
        if (d2 < best && Math.abs(cp[o + 3] * nrm[3 * i] + cp[o + 4] * nrm[3 * i + 1] + cp[o + 5] * nrm[3 * i + 2]) > 0.9) { best = d2; got = cp[o + 6]; }
      }
    }
    out[i] = got;
  }
  return out;
}
