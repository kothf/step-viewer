// Round holes among surface triangles: the fastener holes a topology study must leave as they are.
// Pure: triangles in (9 numbers each, wound so the normal points out of the material), holes out.

import { eig3 } from "../model/meshFit";

/** A round hole: axis through `c` along the unit vector `axis`, radius `r`, reaching from t0 to t1 along the axis from c. */
export interface RoundHole { c: [number, number, number]; axis: [number, number, number]; r: number; t0: number; t1: number }

/** Triangles joined across an edge belong to one smooth patch while their normals differ by less than this. */
const SMOOTH_COS = Math.cos((40 * Math.PI) / 180);
/** A patch counts as a hole when it goes at least this far round its axis (rad): half a bore and more. */
const ROUND_MIN = (170 * Math.PI) / 180;
/** Largest distance of a patch point from the fitted circle, as a share of the radius. */
const FIT_TOL = 0.02;

/** Smooth patches of the triangles: lists of triangle indices joined edge to edge without a sharp turn. */
export function smoothPatches(tris: ArrayLike<number>, nrm: Float64Array): number[][] {
  const nt = Math.floor(tris.length / 9);
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < nt * 9; i++) { if (tris[i] < lo) lo = tris[i]; if (tris[i] > hi) hi = tris[i]; }
  const q = Math.max(hi - lo, 1e-9) * 1e-6;
  const ids = new Map<string, number>();
  const vid = new Int32Array(nt * 3);
  for (let i = 0; i < nt * 3; i++) {
    const key = Math.round(tris[3 * i] / q) + "," + Math.round(tris[3 * i + 1] / q) + "," + Math.round(tris[3 * i + 2] / q);
    let v = ids.get(key);
    if (v === undefined) { v = ids.size; ids.set(key, v); }
    vid[i] = v;
  }
  const parent = new Int32Array(nt);
  for (let t = 0; t < nt; t++) parent[t] = t;
  const find = (a: number): number => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  const edges = new Map<number, number[]>();
  const nv = ids.size;
  for (let t = 0; t < nt; t++) for (let e = 0; e < 3; e++) {
    const a = vid[3 * t + e], b = vid[3 * t + ((e + 1) % 3)];
    if (a === b) continue;
    const key = a < b ? a * nv + b : b * nv + a;
    const list = edges.get(key);
    if (!list) { edges.set(key, [t]); continue; }
    for (const o of list) {
      const dot = nrm[3 * t] * nrm[3 * o] + nrm[3 * t + 1] * nrm[3 * o + 1] + nrm[3 * t + 2] * nrm[3 * o + 2];
      if (dot >= SMOOTH_COS) { const ra = find(t), rb = find(o); if (ra !== rb) parent[ra] = rb; }
    }
    list.push(t);
  }
  const groups = new Map<number, number[]>();
  for (let t = 0; t < nt; t++) {
    if (!(nrm[3 * t] || nrm[3 * t + 1] || nrm[3 * t + 2])) continue;
    const r = find(t);
    const g = groups.get(r);
    if (g) g.push(t); else groups.set(r, [t]);
  }
  return [...groups.values()];
}

/** Unit normals (by winding) and areas of the triangles; a triangle with no area has a zero normal. */
export function triangleNormals(tris: ArrayLike<number>): { nrm: Float64Array; area: Float64Array } {
  const nt = Math.floor(tris.length / 9);
  const nrm = new Float64Array(3 * nt), area = new Float64Array(nt);
  for (let t = 0; t < nt; t++) {
    const o = 9 * t;
    const ux = tris[o + 3] - tris[o], uy = tris[o + 4] - tris[o + 1], uz = tris[o + 5] - tris[o + 2];
    const vx = tris[o + 6] - tris[o], vy = tris[o + 7] - tris[o + 1], vz = tris[o + 8] - tris[o + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    const l = Math.hypot(x, y, z);
    area[t] = l / 2;
    if (l > 0) { nrm[3 * t] = x / l; nrm[3 * t + 1] = y / l; nrm[3 * t + 2] = z / l; }
  }
  return { nrm, area };
}

/** The round hole one smooth patch is, or null: a cylinder seen from inside, at least half way round. */
function holeOf(tris: ArrayLike<number>, nrm: Float64Array, area: Float64Array, patch: number[]): RoundHole | null {
  if (patch.length < 4) return null;
  // The axis: the direction every normal is square to.
  const C = [0, 0, 0, 0, 0, 0];
  let A = 0;
  for (const t of patch) {
    const x = nrm[3 * t], y = nrm[3 * t + 1], z = nrm[3 * t + 2], w = area[t];
    C[0] += w * x * x; C[1] += w * y * y; C[2] += w * z * z; C[3] += w * x * y; C[4] += w * y * z; C[5] += w * z * x;
    A += w;
  }
  if (!(A > 0)) return null;
  const { vals, vecs } = eig3(C.map(v => v / A));
  const order = [0, 1, 2].sort((a, b) => vals[a] - vals[b]);
  if (vals[order[0]] > 0.01 || vals[order[1]] < 0.08) return null;
  const ax = vecs[order[0]];
  const al = Math.hypot(ax[0], ax[1], ax[2]);
  const a: [number, number, number] = [ax[0] / al, ax[1] / al, ax[2] / al];
  // Two directions square to the axis.
  const s = Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  let u = [s[1] * a[2] - s[2] * a[1], s[2] * a[0] - s[0] * a[2], s[0] * a[1] - s[1] * a[0]];
  const ul = Math.hypot(u[0], u[1], u[2]);
  u = [u[0] / ul, u[1] / ul, u[2] / ul];
  const v = [a[1] * u[2] - a[2] * u[1], a[2] * u[0] - a[0] * u[2], a[0] * u[1] - a[1] * u[0]];
  // Circle through the points seen along the axis (Kasa fit about their mean).
  const n = patch.length * 3;
  const px = new Float64Array(n), py = new Float64Array(n), pt = new Float64Array(n);
  let mx = 0, my = 0, at = 0;
  for (const t of patch) for (let k = 0; k < 3; k++) {
    const o = 9 * t + 3 * k, x = tris[o], y = tris[o + 1], z = tris[o + 2];
    px[at] = x * u[0] + y * u[1] + z * u[2];
    py[at] = x * v[0] + y * v[1] + z * v[2];
    pt[at] = x * a[0] + y * a[1] + z * a[2];
    mx += px[at]; my += py[at]; at++;
  }
  mx /= n; my /= n;
  let sxx = 0, syy = 0, sxy = 0, sxz = 0, syz = 0, szz = 0;
  for (let i = 0; i < n; i++) {
    const x = px[i] - mx, y = py[i] - my, z = x * x + y * y;
    sxx += x * x; syy += y * y; sxy += x * y; sxz += x * z; syz += y * z; szz += z;
  }
  const det = sxx * syy - sxy * sxy;
  if (!(Math.abs(det) > 1e-12 * (sxx + syy) * (sxx + syy))) return null;
  const cx = (sxz * syy - syz * sxy) / (2 * det), cy = (syz * sxx - sxz * sxy) / (2 * det);
  const r = Math.sqrt(cx * cx + cy * cy + szz / n);
  if (!(r > 0) || !Number.isFinite(r)) return null;
  let t0 = Infinity, t1 = -Infinity;
  for (let i = 0; i < n; i++) {
    const d = Math.hypot(px[i] - mx - cx, py[i] - my - cy);
    if (Math.abs(d - r) > FIT_TOL * r) return null;
    if (pt[i] < t0) t0 = pt[i];
    if (pt[i] > t1) t1 = pt[i];
  }
  const len = t1 - t0;
  if (!(len > 0)) return null;
  // How far round: by the patch area, so a coarse mesh counts the same as a fine one.
  if (A / (r * len) < ROUND_MIN) return null;
  // Seen from inside: the normals point at the axis.
  let side = 0;
  for (const t of patch) {
    const o = 9 * t;
    const gx = (tris[o] + tris[o + 3] + tris[o + 6]) / 3, gy = (tris[o + 1] + tris[o + 4] + tris[o + 7]) / 3, gz = (tris[o + 2] + tris[o + 5] + tris[o + 8]) / 3;
    const x = gx * u[0] + gy * u[1] + gz * u[2] - mx - cx, y = gx * v[0] + gy * v[1] + gz * v[2] - my - cy;
    const nx = nrm[3 * t] * u[0] + nrm[3 * t + 1] * u[1] + nrm[3 * t + 2] * u[2];
    const ny = nrm[3 * t] * v[0] + nrm[3 * t + 1] * v[1] + nrm[3 * t + 2] * v[2];
    side += area[t] * (x * nx + y * ny);
  }
  if (side >= 0) return null;
  const ox = mx + cx, oy = my + cy, mid = (t0 + t1) / 2;
  const c: [number, number, number] = [ox * u[0] + oy * v[0] + mid * a[0], ox * u[1] + oy * v[1] + mid * a[1], ox * u[2] + oy * v[2] + mid * a[2]];
  return { c, axis: a, r, t0: -len / 2, t1: len / 2 };
}

/** Every round hole among the triangles: bores at least half way round, seen from the material's outside. */
export function roundHoles(tris: ArrayLike<number>): RoundHole[] {
  const { nrm, area } = triangleNormals(tris);
  const out: RoundHole[] = [];
  for (const patch of smoothPatches(tris, nrm)) {
    const hole = holeOf(tris, nrm, area, patch);
    if (hole) out.push(hole);
  }
  return out;
}

/** Is the point within `ring` of the hole's wall (or in the bore) and within `end` of its two ends along the axis? */
export function nearHole(hl: RoundHole, x: number, y: number, z: number, ring: number, end: number): boolean {
  const dx = x - hl.c[0], dy = y - hl.c[1], dz = z - hl.c[2];
  const t = dx * hl.axis[0] + dy * hl.axis[1] + dz * hl.axis[2];
  if (t < hl.t0 - end || t > hl.t1 + end) return false;
  const rx = dx - t * hl.axis[0], ry = dy - t * hl.axis[1], rz = dz - t * hl.axis[2];
  const reach = hl.r + ring;
  return rx * rx + ry * ry + rz * rz <= reach * reach;
}
