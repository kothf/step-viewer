/**
 * Mesh to solid, fillets and balls (FR-MESH-004, slice 4c): a curved face of a mesh that is no one round (a boss
 * with the fillet at its foot, a shaft with a ball end, a slot's round end with its fillets) is cut into pieces
 * along its profile. A face swept along one direction (every normal square to it) has its profile in the plane
 * square to that direction; a face turned about an axis (every normal line meets it) has its profile in the plane
 * through the axis. The profile is a path of points; runs of points on a line or on a circle become one piece each.
 * Pure: no OpenCASCADE.
 */
import { eig3, type V3 } from "./meshFit";

export interface ProfileSplit {
  kind: "prism" | "rev";
  /** prism: the sweep direction; rev: a point on the axis and its direction. */
  o: V3;
  d: V3;
  /** Triangles of each piece. */
  pieces: number[][];
  /** "line" or "arc" per piece. */
  shape: ("line" | "arc")[];
}

/** Most points a profile may have (a finer profile is left as it is). */
const MAX_POINTS = 800;

/**
 * Splits the triangles `list` of one curved face. `tol` = how far a point may lie off a line or a circle;
 * null when the face is neither swept nor turned, its profile is not one open path, or it stays one piece.
 */
export function splitCurved(pts: ArrayLike<number>, tris: ArrayLike<number>, list: number[], N: ArrayLike<number>, A: ArrayLike<number>, tol: number): ProfileSplit | null {
  if (list.length < 2) return null;
  let W = 0;
  const C = [0, 0, 0, 0, 0, 0];
  for (const t of list) {
    const a = A[t], x = N[3 * t], y = N[3 * t + 1], z = N[3 * t + 2];
    W += a; C[0] += a * x * x; C[1] += a * y * y; C[2] += a * z * z; C[3] += a * x * y; C[4] += a * y * z; C[5] += a * z * x;
  }
  if (!(W > 0)) return null;
  const { vals, vecs } = eig3(C);
  const k0 = [0, 1, 2].sort((i, j) => vals[i] - vals[j])[0];
  const ids = new Set<number>();
  for (const t of list) for (let k = 0; k < 3; k++) ids.add(tris[3 * t + k]);
  const P = (i: number): V3 => [pts[3 * i], pts[3 * i + 1], pts[3 * i + 2]];
  let kind: "prism" | "rev", o: V3, d: V3;
  let map: (p: V3) => [number, number];
  if (vals[k0] < 1e-4 * W) {
    kind = "prism"; d = norm(vecs[k0]); o = [0, 0, 0];
    const u = norm(cross(Math.abs(d[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], d)), v = cross(d, u);
    map = p => [dot(p, u), dot(p, v)];
  } else {
    const ax = revolutionAxis(pts, tris, list, N, A);
    if (!ax) return null;
    kind = "rev"; ({ o, d } = ax);
    map = p => {
      const q = [p[0] - o[0], p[1] - o[1], p[2] - o[2]], h = dot(q, d);
      return [Math.hypot(q[0] - h * d[0], q[1] - h * d[1], q[2] - h * d[2]), h];
    };
    // every normal line must meet the axis: else this is some other surface
    // (a facet's centroid sits a fraction of its size off the line through the true normal, so the
    // allowance grows with the facet; a few stray facets near a pole may miss it)
    let off = 0;
    for (const t of list) {
      const m = circumcentre(pts, tris, t) ?? centroid(pts, tris, t), n = [N[3 * t], N[3 * t + 1], N[3 * t + 2]];
      const w = cross(n, d), l = Math.hypot(w[0], w[1], w[2]);
      if (l < 1e-6) continue;
      if (Math.abs(dot([m[0] - o[0], m[1] - o[1], m[2] - o[2]], w)) / l > 20 * tol + 0.6 * longestEdge(pts, tris, t)) off += A[t];
    }
    if (off > 0.01 * W) return null;
  }
  // points of the profile: the face's points seen in the profile plane, those that meet joined
  const at = new Map<number, [number, number]>();
  for (const i of ids) at.set(i, map(P(i)));
  const eps = Math.max(tol, 1e-12);
  const cell = new Map<string, number[]>();
  const parent = new Map<number, number>();
  const find = (x: number): number => { let r = x; while (parent.get(r) !== r) r = parent.get(r)!; parent.set(x, r); return r; };
  for (const [i, [x, y]] of at) {
    parent.set(i, i);
    const cx = Math.floor(x / eps), cy = Math.floor(y / eps);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of cell.get(`${cx + a},${cy + b}`) ?? []) {
      const q = at.get(j)!;
      if (Math.hypot(q[0] - x, q[1] - y) <= eps) { const r1 = find(i), r2 = find(j); if (r1 !== r2) parent.set(r1, r2); }
    }
    const key = `${cx},${cy}`;
    const l = cell.get(key);
    if (l) l.push(i); else cell.set(key, [i]);
  }
  const cid = new Map<number, number>(), where: [number, number][] = [], count: number[] = [];
  for (const i of ids) {
    const r = find(i);
    let c = cid.get(r);
    if (c === undefined) { c = where.length; cid.set(r, c); where.push([0, 0]); count.push(0); }
    const q = at.get(i)!;
    where[c][0] += q[0]; where[c][1] += q[1]; count[c]++;
    cid.set(i, c);
  }
  let n = where.length;
  if (n < 3) return null;
  for (let c = 0; c < n; c++) { where[c][0] /= count[c]; where[c][1] /= count[c]; }
  // the path: profile points joined by the triangles' edges (a tessellation in rings), else the
  // points put in order along the curve they lie on (any other tessellation)
  let ring = n <= MAX_POINTS;
  const nb: Set<number>[] = Array.from({ length: n }, () => new Set());
  const triC: number[][] = [];
  for (const t of list) {
    if (!ring) break;
    const cs = [...new Set([0, 1, 2].map(k => cid.get(tris[3 * t + k])!))];
    if (cs.length > 2) { ring = false; break; }
    triC.push(cs);
    if (cs.length === 2) { nb[cs[0]].add(cs[1]); nb[cs[1]].add(cs[0]); }
  }
  let path: number[] = [];
  let pos = new Int32Array(n).fill(-1);
  if (ring) {
    const ends = [];
    for (let c = 0; c < n; c++) { if (nb[c].size > 2 || nb[c].size === 0) { ring = false; break; } if (nb[c].size === 1) ends.push(c); }
    if (ring && ends.length !== 2) ring = false;
    if (ring) {
      path = [ends[0]]; pos[ends[0]] = 0;
      while (path.length < n) {
        const next = [...nb[path[path.length - 1]]].find(c => pos[c] < 0);
        if (next === undefined) { ring = false; break; }
        pos[next] = path.length;
        path.push(next);
      }
    }
  }
  let pts2 = where;
  if (!ring) {
    const ordered = orderAlong(where, tol);
    if (!ordered) return null;
    pts2 = ordered;
    n = ordered.length;
    path = ordered.map((_, i) => i);
    pos = Int32Array.from(path);
  }
  const X = path.map(c => pts2[c][0]), Y = path.map(c => pts2[c][1]);
  // fewest pieces: a line between two points (or along points on one line), or an arc through three or more
  const best = new Float64Array(n).fill(Infinity), from = new Int32Array(n).fill(-1), shapeAt: ("line" | "arc")[] = new Array(n);
  best[0] = 0;
  for (let i = 0; i < n - 1; i++) {
    if (!Number.isFinite(best[i])) continue;
    let lineOk = true, arcOk = true;
    for (let j = i + 1; j < n && (lineOk || arcOk); j++) {
      let cost = Infinity, sh: "line" | "arc" = "line";
      if (lineOk) {
        lineOk = j === i + 1 || onLine(X, Y, i, j, tol);
        if (lineOk) cost = 1;
      }
      if (!lineOk && arcOk && j >= i + 2) {
        arcOk = onArc(X, Y, i, j, tol);
        if (arcOk) { cost = j === i + 2 ? 1.5 : 1; sh = "arc"; }
      }
      if (best[i] + cost < best[j] - 1e-9) { best[j] = best[i] + cost; from[j] = i; shapeAt[j] = sh; }
    }
  }
  if (!Number.isFinite(best[n - 1])) return null;
  const cuts: number[] = [];
  const shape: ("line" | "arc")[] = [];
  for (let j = n - 1; j > 0; j = from[j]) { cuts.push(j); shape.push(shapeAt[j]); }
  cuts.reverse(); shape.reverse();
  if (cuts.length < 2) return null;
  // the piece holding each segment of the path (segment s runs from path point s to s + 1)
  const pieceOf = new Int32Array(n - 1);
  let p = 0;
  for (let s = 0; s < n - 1; s++) { while (s >= cuts[p]) p++; pieceOf[s] = p; }
  const pieces: number[][] = cuts.map(() => []);
  list.forEach((t, k) => {
    let s: number;
    if (ring) {
      const cs = triC[k];
      if (cs.length === 2) s = Math.min(pos[cs[0]], pos[cs[1]]);
      else s = Math.min(pos[cs[0]], n - 2);
    } else s = nearestSegment(X, Y, map(centroid(pts, tris, t)));
    pieces[pieceOf[s]].push(t);
  });
  if (pieces.some(l => !l.length)) return null;
  return { kind, o, d, pieces, shape };
}

/**
 * Points lying along one open curve put in order: thinned to at most MAX_POINTS, joined by their
 * shortest spanning tree, whose longest path is the curve. Null when that path leaves points out
 * by more than `tol`.
 */
function orderAlong(where: [number, number][], tol: number): [number, number][] | null {
  let ps = where;
  // thin: merge points in cells, the cell growing until few enough are left
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of ps) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const span = Math.hypot(x1 - x0, y1 - y0);
  if (!(span > 0)) return null;
  for (let cell = span / (4 * MAX_POINTS); ps.length > MAX_POINTS; cell *= 1.5) {
    const m = new Map<string, number[]>();
    for (const [x, y] of where) {
      const k = `${Math.floor((x - x0) / cell)},${Math.floor((y - y0) / cell)}`;
      const v = m.get(k);
      if (v) { v[0] += x; v[1] += y; v[2]++; } else m.set(k, [x, y, 1]);
    }
    ps = [...m.values()].map(v => [v[0] / v[2], v[1] / v[2]] as [number, number]);
  }
  const n = ps.length;
  if (n < 3) return null;
  // Prim
  const dist = new Float64Array(n).fill(Infinity), par = new Int32Array(n).fill(-1), done = new Uint8Array(n);
  dist[0] = 0;
  const adj: number[][] = Array.from({ length: n }, () => []);
  for (let it = 0; it < n; it++) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!done[i] && (u < 0 || dist[i] < dist[u])) u = i;
    done[u] = 1;
    if (par[u] >= 0) { adj[u].push(par[u]); adj[par[u]].push(u); }
    for (let i = 0; i < n; i++) if (!done[i]) {
      const d = Math.hypot(ps[i][0] - ps[u][0], ps[i][1] - ps[u][1]);
      if (d < dist[i]) { dist[i] = d; par[i] = u; }
    }
  }
  const far = (s: number) => {
    const dd = new Float64Array(n).fill(-1), pr = new Int32Array(n).fill(-1);
    dd[s] = 0;
    const q = [s];
    for (let h = 0; h < q.length; h++) for (const v of adj[q[h]]) if (dd[v] < 0) {
      dd[v] = dd[q[h]] + Math.hypot(ps[v][0] - ps[q[h]][0], ps[v][1] - ps[q[h]][1]); pr[v] = q[h]; q.push(v);
    }
    let e = s;
    for (let i = 0; i < n; i++) if (dd[i] > dd[e]) e = i;
    return { e, pr };
  };
  const a = far(0).e, { e: b, pr } = far(a);
  const path: [number, number][] = [];
  const on = new Uint8Array(n);
  for (let v = b; v >= 0; v = pr[v]) { path.push(ps[v]); on[v] = 1; }
  // a closed curve (a prism's round outline) has no ends
  let len = 0;
  for (let i = 1; i < path.length; i++) len += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
  if (Math.hypot(path[0][0] - path[path.length - 1][0], path[0][1] - path[path.length - 1][1]) * 3 < len) return null;
  // points off the path must lie on it
  const X = path.map(p => p[0]), Y = path.map(p => p[1]);
  for (let i = 0; i < n; i++) if (!on[i]) {
    const s = nearestSegment(X, Y, ps[i]);
    if (segDist(X, Y, s, ps[i]) > Math.max(tol, 0.02 * span / Math.sqrt(n))) return null;
  }
  return path;
}

function segDist(X: number[], Y: number[], s: number, p: ArrayLike<number>) {
  const dx = X[s + 1] - X[s], dy = Y[s + 1] - Y[s], l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((p[0] - X[s]) * dx + (p[1] - Y[s]) * dy) / l2)) : 0;
  return Math.hypot(p[0] - X[s] - t * dx, p[1] - Y[s] - t * dy);
}

/** The segment (s to s + 1) of the polyline nearest p. */
function nearestSegment(X: number[], Y: number[], p: ArrayLike<number>) {
  let best = 0, bd = Infinity;
  for (let s = 0; s + 1 < X.length; s++) { const d = segDist(X, Y, s, p); if (d < bd) { bd = d; best = s; } }
  return best;
}

/** The axis every normal line meets: least squares in Plücker coordinates (d, m), m = o × d. */
function longestEdge(pts: ArrayLike<number>, tris: ArrayLike<number>, t: number) {
  let e = 0;
  for (let k = 0; k < 3; k++) {
    const a = tris[3 * t + k], b = tris[3 * t + (k + 1) % 3];
    e = Math.max(e, Math.hypot(pts[3 * b] - pts[3 * a], pts[3 * b + 1] - pts[3 * a + 1], pts[3 * b + 2] - pts[3 * a + 2]));
  }
  return e;
}

function revolutionAxis(pts: ArrayLike<number>, tris: ArrayLike<number>, list: number[], N: ArrayLike<number>, A: ArrayLike<number>): { o: V3; d: V3 } | null {
  // each facet's normal line through its circumcentre: for a tessellation in rings (two points on
  // one ring) that line meets the axis exactly, where the one through the centroid misses it
  const ms: V3[] = [], ns: V3[] = [], ws: number[] = [];
  for (const t of list) {
    const m = circumcentre(pts, tris, t);
    if (!m) continue;
    ms.push(m); ns.push([N[3 * t], N[3 * t + 1], N[3 * t + 2]]); ws.push(A[t]);
  }
  if (ms.length < 3) return null;
  const c = [0, 0, 0];
  for (const m of ms) for (let k = 0; k < 3; k++) c[k] += m[k] / ms.length;
  let s = 0;
  for (const m of ms) s = Math.max(s, Math.hypot(m[0] - c[0], m[1] - c[1], m[2] - c[2]));
  if (!(s > 0)) return null;
  const M = new Float64Array(36);
  ms.forEach((m, i) => {
    const p = [(m[0] - c[0]) / s, (m[1] - c[1]) / s, (m[2] - c[2]) / s], nn = ns[i];
    const a = [...cross(p, nn), ...nn], w = ws[i];
    for (let r = 0; r < 6; r++) for (let q = 0; q < 6; q++) M[6 * r + q] += w * a[r] * a[q];
  });
  const { vals, vecs } = jacobi(M, 6);
  let k = 0;
  for (let i = 1; i < 6; i++) if (vals[i] < vals[k]) k = i;
  const x = vecs[k], dl = Math.hypot(x[0], x[1], x[2]);
  if (dl < 1e-6) return null;
  const d: V3 = [x[0] / dl, x[1] / dl, x[2] / dl], m: V3 = [x[3] / dl, x[4] / dl, x[5] / dl];
  const o0 = cross(d, m);
  return refineAxis(ms, ns, ws, [c[0] + s * o0[0], c[1] + s * o0[1], c[2] + s * o0[2]], d);
}

/**
 * The algebraic fit above weighs far points more; a few Gauss-Newton steps on the true distances
 * between the normal lines and the axis take that bias out.
 */
function refineAxis(ms: V3[], ns: V3[], ws: number[], o: V3, d: V3): { o: V3; d: V3 } {
  const res = (oo: V3, dd: V3, out: number[]) => {
    for (let i = 0; i < ms.length; i++) {
      const w = cross(ns[i], dd), l = Math.hypot(w[0], w[1], w[2]);
      out[i] = l < 0.05 ? 0 : Math.sqrt(ws[i]) * dot([ms[i][0] - oo[0], ms[i][1] - oo[1], ms[i][2] - oo[2]], w) / l;
    }
  };
  const r0 = new Array<number>(ms.length), r1 = new Array<number>(ms.length);
  for (let it = 0; it < 8; it++) {
    const u = norm(cross(Math.abs(d[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], d)), v = cross(d, u);
    const at = (q: number[]): { o: V3; d: V3 } => ({
      o: [o[0] + q[2] * u[0] + q[3] * v[0], o[1] + q[2] * u[1] + q[3] * v[1], o[2] + q[2] * u[2] + q[3] * v[2]],
      d: norm([d[0] + q[0] * u[0] + q[1] * v[0], d[1] + q[0] * u[1] + q[1] * v[1], d[2] + q[0] * u[2] + q[1] * v[2]]),
    });
    res(o, d, r0);
    const J: number[][] = [];
    for (let k = 0; k < 4; k++) {
      const q = [0, 0, 0, 0]; q[k] = 1e-6;
      const p = at(q);
      res(p.o, p.d, r1);
      J.push(r1.map((x, i) => (x - r0[i]) / 1e-6));
    }
    const H = new Float64Array(16), g = [0, 0, 0, 0];
    for (let a = 0; a < 4; a++) {
      for (let b = 0; b < 4; b++) { let z = 0; for (let i = 0; i < ms.length; i++) z += J[a][i] * J[b][i]; H[4 * a + b] = z; }
      let z = 0; for (let i = 0; i < ms.length; i++) z += J[a][i] * r0[i]; g[a] = -z;
    }
    const q = solve4(H, g);
    if (!q) break;
    const p = at(q);
    o = p.o; d = p.d;
    if (Math.hypot(q[0], q[1]) < 1e-9 && Math.hypot(q[2], q[3]) < 1e-9) break;
  }
  return { o, d };
}

function solve4(H: Float64Array, g: number[]): number[] | null {
  const M = [0, 1, 2, 3].map(r => [H[4 * r], H[4 * r + 1], H[4 * r + 2], H[4 * r + 3], g[r]]);
  for (let c = 0; c < 4; c++) {
    let p = c;
    for (let r = c + 1; r < 4; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (!(Math.abs(M[p][c]) > 1e-300)) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < 4; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k < 5; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map((r, i) => r[4] / M[i][i]);
}

function onLine(X: number[], Y: number[], i: number, j: number, tol: number) {
  const dx = X[j] - X[i], dy = Y[j] - Y[i], l = Math.hypot(dx, dy);
  if (!(l > 0)) return false;
  for (let k = i + 1; k < j; k++) {
    const t = ((X[k] - X[i]) * dx + (Y[k] - Y[i]) * dy) / (l * l);
    if (t <= 0 || t >= 1) return false;
    if (Math.abs((X[k] - X[i]) * dy - (Y[k] - Y[i]) * dx) / l > tol) return false;
  }
  return true;
}

/** Points i..j on one circle (within tol), turning one way, by less than a full turn. */
function onArc(X: number[], Y: number[], i: number, j: number, tol: number) {
  let sign = 0;
  for (let k = i + 1; k < j; k++) {
    const c = (X[k] - X[k - 1]) * (Y[k + 1] - Y[k]) - (Y[k] - Y[k - 1]) * (X[k + 1] - X[k]);
    const s = Math.sign(c);
    if (!s || (sign && s !== sign)) return false;
    sign = s;
  }
  // circle through the first, middle and last point, then every point checked
  const m = (i + j) >> 1;
  const ax = X[i], ay = Y[i], bx = X[m], by = Y[m], cx = X[j], cy = Y[j];
  const D = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
  if (Math.abs(D) < 1e-300) return false;
  const a2 = ax * ax + ay * ay, b2 = bx * bx + by * by, c2 = cx * cx + cy * cy;
  const ox = (a2 * (by - cy) + b2 * (cy - ay) + c2 * (ay - by)) / D, oy = (a2 * (cx - bx) + b2 * (ax - cx) + c2 * (bx - ax)) / D;
  const r = Math.hypot(ax - ox, ay - oy);
  let len = 0;
  for (let k = i; k < j; k++) len += Math.hypot(X[k + 1] - X[k], Y[k + 1] - Y[k]);
  if (!(r > 0) || len > 2 * Math.PI * r * 0.99) return false;
  // a nearly straight run is a line (the circle would be huge and any noise fits it)
  if (r > 50 * len) return false;
  // the points fit a circle that passes near them (a point exactly between two arcs is checked by the next run)
  for (let k = i; k <= j; k++) if (Math.abs(Math.hypot(X[k] - ox, Y[k] - oy) - r) > tol) return false;
  // chords of one arc are much alike: a long chord among short ones is a line between two arcs
  // (against the middle chord: thinned points of other tessellations leave chords of mixed lengths)
  const ls: number[] = [];
  for (let k = i; k < j; k++) ls.push(Math.hypot(X[k + 1] - X[k], Y[k + 1] - Y[k]));
  const hi = Math.max(...ls);
  ls.sort((a, b) => a - b);
  return hi <= 3 * ls[(ls.length - 1) >> 1] + tol;
}

/** Eigenvalues and eigenvectors (columns) of a symmetric n×n matrix (row-major), by Jacobi rotations. */
function jacobi(M0: Float64Array, n: number): { vals: number[]; vecs: number[][] } {
  const a = Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => M0[n * r + c]));
  const v = Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c): number => (r === c ? 1 : 0)));
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += Math.abs(a[p][q]);
    if (off < 1e-300) break;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      if (Math.abs(a[p][q]) < 1e-300) continue;
      const th = (a[q][q] - a[p][p]) / (2 * a[p][q]);
      const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
      const cs = 1 / Math.sqrt(t * t + 1), sn = t * cs;
      for (let k = 0; k < n; k++) { const x = a[k][p], y = a[k][q]; a[k][p] = cs * x - sn * y; a[k][q] = sn * x + cs * y; }
      for (let k = 0; k < n; k++) { const x = a[p][k], y = a[q][k]; a[p][k] = cs * x - sn * y; a[q][k] = sn * x + cs * y; }
      for (let k = 0; k < n; k++) { const x = v[k][p], y = v[k][q]; v[k][p] = cs * x - sn * y; v[k][q] = sn * x + cs * y; }
    }
  }
  return { vals: a.map((r, i) => r[i]), vecs: Array.from({ length: n }, (_, i) => v.map(r => r[i])) };
}

function circumcentre(pts: ArrayLike<number>, tris: ArrayLike<number>, t: number): V3 | null {
  const i = tris[3 * t], j = tris[3 * t + 1], k = tris[3 * t + 2];
  const a: V3 = [pts[3 * i], pts[3 * i + 1], pts[3 * i + 2]];
  const u: V3 = [pts[3 * j] - a[0], pts[3 * j + 1] - a[1], pts[3 * j + 2] - a[2]];
  const v: V3 = [pts[3 * k] - a[0], pts[3 * k + 1] - a[1], pts[3 * k + 2] - a[2]];
  const n = cross(u, v), nn = dot(n, n);
  if (!(nn > 0)) return null;
  const uu = dot(u, u), vv = dot(v, v);
  const w = cross(n, u), z = cross(v, n);
  const f = 1 / (2 * nn);
  return [a[0] + f * (uu * z[0] + vv * w[0]), a[1] + f * (uu * z[1] + vv * w[1]), a[2] + f * (uu * z[2] + vv * w[2])];
}

function centroid(pts: ArrayLike<number>, tris: ArrayLike<number>, t: number): V3 {
  const a = tris[3 * t], b = tris[3 * t + 1], c = tris[3 * t + 2];
  return [0, 1, 2].map(k => (pts[3 * a + k] + pts[3 * b + k] + pts[3 * c + k]) / 3) as V3;
}
const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: ArrayLike<number>, b: ArrayLike<number>): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: ArrayLike<number>): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
