// Flow analysis: where a model's surface curves sharply against the grid (a wing's nose, a rounded edge), so the
// wind tunnel can make the cells there finer. Pure: triangles in, sample points with the extra split levels out.

/** Extra levels at most (each halves the cells). */
export const CURVE_LEVELS = 3;
/** Cells wanted along one radius of a convex curve. */
export const CURVE_CELLS = 4;
/** A curve whose radius is under this share of the surface cell is an edge to the grid: finer cells would not resolve it. */
export const CURVE_MIN = 0.25;
/** Neighbouring facets at more than this angle (rad) meet in an edge, not a curve (the app tessellates within 0.2 rad). */
export const CREASE = 0.5;
/** Facets looked at around each one. */
const PATCH = 48;

export interface CurvedSurface {
  /** Sample points on the sharply curved convex parts (same units as the triangles), three numbers each. */
  pts: Float64Array;
  /** Extra split levels wanted at each point, 1..`CURVE_LEVELS`. */
  levels: Uint8Array;
  /** Smallest radius found among them (Infinity when none). */
  radius: number;
  /** Extra levels wanted by a cell with this centre and size (0 = none): the most a sample within the cell grown by half its size asks for. */
  at(x: number, y: number, z: number, size: number): number;
}

/** Levels a convex curve of radius `r` asks of surface cells of size `h`. */
export function curveLevels(r: number, h: number, max = CURVE_LEVELS): number {
  if (!(r >= CURVE_MIN * h) || r >= CURVE_CELLS * h) return 0;
  return Math.min(max, Math.max(1, Math.ceil(Math.log2(CURVE_CELLS * h / r) - 1e-9)));
}

/**
 * The convex, sharply curved parts of a triangle soup (9 numbers per triangle, wound one way round) for surface
 * cells of size `h`: each facet's radius is read from how far the normal turns across the facets joined to it through
 * edges that are not creases, about `h` away along the turn.
 */
export function curvedSurface(tris: ArrayLike<number>, h: number, maxLevels = CURVE_LEVELS): CurvedSurface {
  const nt = Math.floor(tris.length / 9), nrm = new Float64Array(3 * nt), cen = new Float64Array(3 * nt), ok = new Uint8Array(nt), area = new Float64Array(nt);
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < 9 * nt; i++) { const v = tris[i]; if (v < lo[i % 3]) lo[i % 3] = v; if (v > hi[i % 3]) hi[i % 3] = v; }
  const size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 1e-300), weld = size * 1e-7;
  let vol = 0;
  for (let t = 0; t < nt; t++) {
    const o = 9 * t, ax = tris[o + 3] - tris[o], ay = tris[o + 4] - tris[o + 1], az = tris[o + 5] - tris[o + 2], bx = tris[o + 6] - tris[o], by = tris[o + 7] - tris[o + 1], bz = tris[o + 8] - tris[o + 2];
    const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, l = Math.hypot(nx, ny, nz);
    for (let a = 0; a < 3; a++) cen[3 * t + a] = (tris[o + a] + tris[o + 3 + a] + tris[o + 6 + a]) / 3;
    if (l > size * size * 1e-14) { nrm[3 * t] = nx / l; nrm[3 * t + 1] = ny / l; nrm[3 * t + 2] = nz / l; ok[t] = 1; area[t] = l / 2; }
    vol += (tris[o] - lo[0]) * nx + (tris[o + 1] - lo[1]) * ny + (tris[o + 2] - lo[2]) * nz;
  }
  // a soup wound inside out (negative volume): its normals point into the solid
  if (vol < 0) for (let i = 0; i < 3 * nt; i++) nrm[i] = -nrm[i];
  // facets joined through shared edges (corners welded by place)
  const ids = new Map<string, number>(), vid = new Int32Array(3 * nt);
  for (let i = 0; i < 3 * nt; i++) {
    const k = `${Math.round(tris[3 * i] / weld)},${Math.round(tris[3 * i + 1] / weld)},${Math.round(tris[3 * i + 2] / weld)}`;
    let id = ids.get(k); if (id === undefined) { id = ids.size; ids.set(k, id); }
    vid[i] = id;
  }
  const nv = ids.size, edges = new Map<number, number>(), adj = new Int32Array(3 * nt).fill(-1);
  for (let t = 0; t < nt; t++) {
    if (!ok[t]) continue;
    for (let e = 0; e < 3; e++) {
      const a = vid[3 * t + e], b = vid[3 * t + (e + 1) % 3]; if (a === b) continue;
      const key = a < b ? a * nv + b : b * nv + a, other = edges.get(key);
      if (other === undefined) edges.set(key, 3 * t + e);
      else if (other >= 0) {
        const u = Math.floor(other / 3), dot = nrm[3 * t] * nrm[3 * u] + nrm[3 * t + 1] * nrm[3 * u + 1] + nrm[3 * t + 2] * nrm[3 * u + 2];
        // a crease parts the two facets; an edge three facets share is no surface
        if (Math.acos(Math.max(-1, Math.min(1, dot))) < CREASE) { adj[3 * t + e] = u; adj[other] = t; }
        edges.set(key, -1);
      }
    }
  }
  // radius by facet: the convex turn of the normal seen from half a cell away or more (nearer when the patch ends sooner)
  const rad = new Float64Array(nt).fill(Infinity), seen = new Int32Array(nt).fill(-1), queue = new Int32Array(PATCH), ks: number[] = [];
  for (let t = 0; t < nt; t++) {
    if (!ok[t]) continue;
    let head = 0, tail = 0, far = 0, farK = 0; ks.length = 0;
    queue[tail++] = t; seen[t] = t;
    while (head < tail) {
      const u = queue[head++];
      if (u !== t) {
        const dx = cen[3 * u] - cen[3 * t], dy = cen[3 * u + 1] - cen[3 * t + 1], dz = cen[3 * u + 2] - cen[3 * t + 2];
        const ex = nrm[3 * u] - nrm[3 * t], ey = nrm[3 * u + 1] - nrm[3 * t + 1], ez = nrm[3 * u + 2] - nrm[3 * t + 2], turn = Math.hypot(ex, ey, ez);
        // the way along the turn of the normal (facets of a wing run the whole span: their middles are far apart along it);
        // convex where the normals spread apart along that way
        const d = turn > 1e-9 ? (ex * dx + ey * dy + ez * dz) / turn : 0;
        if (Math.abs(d) > h) continue;
        if (d > 0) {
          const k = 2 * Math.asin(Math.min(1, turn / 2)) / d;
          if (d >= h / 2) ks.push(k); else if (d > far) { far = d; farK = k; }
        }
      }
      for (let e = 0; e < 3 && tail < PATCH; e++) { const v = adj[3 * u + e]; if (v >= 0 && seen[v] !== t) { seen[v] = t; queue[tail++] = v; } }
    }
    // the middle one of the turns seen: the sharpest alone follows the facets' noise, and single facets then ask for
    // finer cells in spots (cells of two sizes mixed along a wall: a run on an airplane's cowl blew up)
    const k = ks.length ? ks.sort((p, q) => p - q)[ks.length >> 1] : farK;
    if (k > 0) rad[t] = 1 / k;
  }
  // sample points on the facets that ask for finer cells, no farther apart than a surface cell
  const P: number[] = [], Lv: number[] = [];
  let radius = Infinity;
  const put = (a: number[], b: number[], c: number[], lv: number, depth: number): void => {
    const ab = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), bc = Math.hypot(b[0] - c[0], b[1] - c[1], b[2] - c[2]), ca = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]), m = Math.max(ab, bc, ca);
    if (m <= h || depth >= 12) { P.push((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3); Lv.push(lv); return; }
    if (m === ab) { const q = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; put(a, q, c, lv, depth + 1); put(q, b, c, lv, depth + 1); }
    else if (m === bc) { const q = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2, (b[2] + c[2]) / 2]; put(a, b, q, lv, depth + 1); put(a, q, c, lv, depth + 1); }
    else { const q = [(c[0] + a[0]) / 2, (c[1] + a[1]) / 2, (c[2] + a[2]) / 2]; put(a, b, q, lv, depth + 1); put(q, b, c, lv, depth + 1); }
  };
  // one level for each joined patch of such facets, the level three quarters of its area get by with: cut cells of
  // two sizes side by side along a nose (a tapering fin's, where the radius passes a step) made a run blow up
  const want = new Uint8Array(nt), comp = new Int32Array(nt).fill(-1), stack: number[] = [];
  for (let t = 0; t < nt; t++) if (ok[t]) want[t] = curveLevels(rad[t], h, maxLevels);
  for (let t = 0; t < nt; t++) {
    if (!want[t] || comp[t] >= 0) continue;
    const by = new Float64Array(maxLevels + 1), mine: number[] = [];
    let all = 0;
    stack.push(t); comp[t] = t;
    while (stack.length) {
      const u = stack.pop()!; mine.push(u); by[want[u]] += area[u]; all += area[u];
      for (let e = 0; e < 3; e++) { const v = adj[3 * u + e]; if (v >= 0 && want[v] && comp[v] < 0) { comp[v] = t; stack.push(v); } }
    }
    let lv = 1;
    for (let sum = 0; lv < maxLevels; lv++) { sum += by[lv]; if (sum >= 0.75 * all) break; }
    for (const u of mine) want[u] = lv;
  }
  for (let t = 0; t < nt; t++) {
    const lv = want[t]; if (!lv) continue;
    if (rad[t] < radius) radius = rad[t];
    const o = 9 * t;
    put([tris[o], tris[o + 1], tris[o + 2]], [tris[o + 3], tris[o + 4], tris[o + 5]], [tris[o + 6], tris[o + 7], tris[o + 8]], lv, 0);
  }
  const pts = Float64Array.from(P), levels = Uint8Array.from(Lv), n = levels.length;
  // buckets of two surface cells
  const B = 2 * h, bins = new Map<string, number[]>();
  for (let i = 0; i < n; i++) {
    const k = `${Math.floor(pts[3 * i] / B)},${Math.floor(pts[3 * i + 1] / B)},${Math.floor(pts[3 * i + 2] / B)}`, b = bins.get(k);
    if (b) b.push(i); else bins.set(k, [i]);
  }
  const at = (x: number, y: number, z: number, s: number): number => {
    if (!n) return 0;
    const r = s, i0 = Math.floor((x - r) / B), i1 = Math.floor((x + r) / B), j0 = Math.floor((y - r) / B), j1 = Math.floor((y + r) / B), k0 = Math.floor((z - r) / B), k1 = Math.floor((z + r) / B);
    let best = 0;
    // a big cell far from the model: too many buckets to walk, and the model's own cells come first anyway
    if ((i1 - i0 + 1) * (j1 - j0 + 1) * (k1 - k0 + 1) > 4096) {
      for (let i = 0; i < n; i++) if (levels[i] > best && Math.abs(pts[3 * i] - x) <= r && Math.abs(pts[3 * i + 1] - y) <= r && Math.abs(pts[3 * i + 2] - z) <= r) best = levels[i];
      return best;
    }
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) {
      const b = bins.get(`${i},${j},${k}`); if (!b) continue;
      for (const q of b) if (levels[q] > best && Math.abs(pts[3 * q] - x) <= r && Math.abs(pts[3 * q + 1] - y) <= r && Math.abs(pts[3 * q + 2] - z) <= r) best = levels[q];
    }
    return best;
  };
  return { pts, levels, radius, at };
}
