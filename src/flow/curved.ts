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
const PATCH = 96;
/** Corners up to this many cells from a facet are read for its curvature (those within one cell when there are enough). */
const REACH = 3;
/** A curve whose second curvature is this share of its first or more is a dome, not a ridge. */
export const DOME = 0.35;

/** Distance from a point to triangle `o` of a soup. */
function triDist(T: ArrayLike<number>, o: number, x: number, y: number, z: number): number {
  const ax = T[o], ay = T[o + 1], az = T[o + 2], abx = T[o + 3] - ax, aby = T[o + 4] - ay, abz = T[o + 5] - az, acx = T[o + 6] - ax, acy = T[o + 7] - ay, acz = T[o + 8] - az;
  const apx = x - ax, apy = y - ay, apz = z - az, d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  let u = 0, v = 0;
  if (d1 <= 0 && d2 <= 0) { u = 0; v = 0; }
  else {
    const bpx = apx - abx, bpy = apy - aby, bpz = apz - abz, d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
    const cpx = apx - acx, cpy = apy - acy, cpz = apz - acz, d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
    const vc = d1 * d4 - d3 * d2, vb = d5 * d2 - d1 * d6, va = d3 * d6 - d5 * d4;
    if (d3 >= 0 && d4 <= d3) { u = 1; v = 0; }
    else if (vc <= 0 && d1 >= 0 && d3 <= 0) { u = d1 / (d1 - d3); v = 0; }
    else if (d6 >= 0 && d5 <= d6) { u = 0; v = 1; }
    else if (vb <= 0 && d2 >= 0 && d6 <= 0) { u = 0; v = d2 / (d2 - d6); }
    else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { v = (d4 - d3) / (d4 - d3 + d5 - d6); u = 1 - v; }
    else { const den = 1 / (va + vb + vc); u = vb * den; v = vc * den; }
  }
  return Math.hypot(apx - u * abx - v * acx, apy - u * aby - v * acy, apz - u * abz - v * acz);
}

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

/** Normals of a dome leave this share or more of their spread out of the best plane through them; a ridge's leave almost none. */
export const RIDGE_FLAT = 0.03;

/** A patch shorter than this many cells is a spot, not a nose. */
export const SPOT = 8;

/** A nose faces one way on the whole: the length of its mean normal (by area) is this or more. */
export const OPEN = 0.3;

/** Do the facets' normals lie in one plane (a surface curved one way only) and face one way on the whole? The smallest eigenvalue of Σ area · n nᵀ against its trace. */
function ridge(facets: number[], nrm: Float64Array, area: Float64Array): boolean {
  let xx = 0, yy = 0, zz = 0, xy = 0, yz = 0, zx = 0, sx = 0, sy = 0, sz = 0, all = 0;
  for (const f of facets) {
    const w = area[f], x = nrm[3 * f], y = nrm[3 * f + 1], z = nrm[3 * f + 2];
    sx += w * x; sy += w * y; sz += w * z; all += w;
    xx += w * x * x; yy += w * y * y; zz += w * z * z; xy += w * x * y; yz += w * y * z; zx += w * z * x;
  }
  const tr = xx + yy + zz; if (!(tr > 0)) return false;
  // a patch that goes all the way round (a thin tube, a fuselage's tail cone) faces every way: no nose, a body thin
  // against its cells all over, which the grid level is for (finer cells on a tail cone made a run blow up)
  if (Math.hypot(sx, sy, sz) < OPEN * all) return false;
  // smallest eigenvalue of a symmetric 3 × 3 matrix (closed form)
  const q = tr / 3, p1 = xy * xy + yz * yz + zx * zx, p2 = (xx - q) * (xx - q) + (yy - q) * (yy - q) + (zz - q) * (zz - q) + 2 * p1, p = Math.sqrt(p2 / 6);
  if (!(p > 0)) return false;
  const bxx = (xx - q) / p, byy = (yy - q) / p, bzz = (zz - q) / p, bxy = xy / p, byz = yz / p, bzx = zx / p;
  const det = bxx * (byy * bzz - byz * byz) - bxy * (bxy * bzz - byz * bzx) + bzx * (bxy * byz - byy * bzx);
  const phi = Math.acos(Math.max(-1, Math.min(1, det / 2))) / 3, least = q + 2 * p * Math.cos(phi + 2 * Math.PI / 3);
  return least < RIDGE_FLAT * tr;
}

/**
 * The convex, sharply curved parts of a triangle soup (9 numbers per triangle, wound one way round) for surface
 * cells of size `h`: each facet's radius is read from a surface fitted to the corners of the facets joined to it through
 * edges that are not creases, about `h` around it; only ridges count (`DOME`).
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
  // radius by facet: a paraboloid fitted to the corners of the facets joined to it within about a cell (corners lie on
  // the true surface; the facets' normals do not follow it where the triangles are long and thin, and spots of a
  // fuselage's barrel read as sharp curves). The sharper of its two curvatures counts, and only where the other is
  // small: a ridge (a wing's nose). A dome (a blunt nose curved both ways) is left as it is: finer cells there left a
  // ring of slivers where the cell sizes meet and doubled its drag
  const rad = new Float64Array(nt).fill(Infinity), seen = new Int32Array(nt).fill(-1), queue = new Int32Array(PATCH), got = new Int32Array(nv).fill(-1);
  const px: number[] = [], py: number[] = [], pz: number[] = [], pd: number[] = [], M = new Float64Array(42), col = new Float64Array(6), row = new Float64Array(6);
  for (let t = 0; t < nt; t++) {
    if (!ok[t]) continue;
    const o = 9 * t, nx = nrm[3 * t], ny = nrm[3 * t + 1], nz = nrm[3 * t + 2], cx = cen[3 * t], cy = cen[3 * t + 1], cz = cen[3 * t + 2];
    // in-plane axes
    let ax = Math.abs(nx) < 0.9 ? 1 : 0, ay = ax ? 0 : 1, az = 0;
    { const d = ax * nx + ay * ny; ax -= d * nx; ay -= d * ny; az -= d * nz; const l = Math.hypot(ax, ay, az); ax /= l; ay /= l; az /= l; }
    const bx = ny * az - nz * ay, by = nz * ax - nx * az, bz = nx * ay - ny * ax;
    let head = 0, tail = 0; px.length = py.length = pz.length = pd.length = 0;
    queue[tail++] = t; seen[t] = t;
    while (head < tail) {
      const u = queue[head++];
      let near = u === t;
      for (let q = 0; q < 3; q++) {
        const x = tris[9 * u + 3 * q], y = tris[9 * u + 3 * q + 1], z = tris[9 * u + 3 * q + 2], d = u === t ? 0 : triDist(tris, o, x, y, z);
        if (d <= REACH * h) near = true;
        const id = vid[3 * u + q]; if (got[id] === t) continue;
        got[id] = t;
        px.push((x - cx) * ax + (y - cy) * ay + (z - cz) * az); py.push((x - cx) * bx + (y - cy) * by + (z - cz) * bz); pz.push((x - cx) * nx + (y - cy) * ny + (z - cz) * nz); pd.push(d);
      }
      if (!near) continue;
      for (let e = 0; e < 3 && tail < PATCH; e++) {
        const v = adj[3 * u + e];
        if (v >= 0 && seen[v] !== t && nrm[3 * v] * nx + nrm[3 * v + 1] * ny + nrm[3 * v + 2] * nz > 0.3) { seen[v] = t; queue[tail++] = v; }
      }
    }
    // corners within a cell; farther when the facets are wider than that
    let rho = h, n = 0;
    for (;;) { n = 0; for (const d of pd) if (d <= rho) n++; if (n >= 8 || rho >= REACH * h) break; rho = Math.min(REACH * h, rho * 1.5); }
    if (n < 6) continue;
    // least squares z = a x² + b xy + c y² + d x + e y + f, columns scaled to one size, the curvatures held near zero
    // where the corners do not say (strips that run a whole span have corners at two places along it only)
    M.fill(0); col.fill(0);
    for (let i = 0; i < pd.length; i++) {
      if (pd[i] > rho) continue;
      const x = px[i] / rho, y = py[i] / rho;
      row[0] = x * x; row[1] = x * y; row[2] = y * y; row[3] = x; row[4] = y; row[5] = 1;
      for (let j = 0; j < 6; j++) col[j] += row[j] * row[j];
    }
    for (let j = 0; j < 6; j++) col[j] = col[j] > 0 ? Math.sqrt(col[j] / n) : 1;
    for (let i = 0; i < pd.length; i++) {
      if (pd[i] > rho) continue;
      const x = px[i] / rho, y = py[i] / rho, z = pz[i] / rho;
      row[0] = x * x / col[0]; row[1] = x * y / col[1]; row[2] = y * y / col[2]; row[3] = x / col[3]; row[4] = y / col[4]; row[5] = 1 / col[5];
      for (let j = 0; j < 6; j++) { for (let k = 0; k < 6; k++) M[7 * j + k] += row[j] * row[k]; M[7 * j + 6] += row[j] * z; }
    }
    for (let j = 0; j < 3; j++) M[7 * j + j] += 1e-6 * n;
    for (let j = 3; j < 6; j++) M[7 * j + j] += 1e-12 * n;
    let fine = true;
    for (let j = 0; j < 6 && fine; j++) {
      let best = j;
      for (let k = j + 1; k < 6; k++) if (Math.abs(M[7 * k + j]) > Math.abs(M[7 * best + j])) best = k;
      if (!(Math.abs(M[7 * best + j]) > 1e-300)) { fine = false; break; }
      if (best !== j) for (let k = 0; k < 7; k++) { const s = M[7 * j + k]; M[7 * j + k] = M[7 * best + k]; M[7 * best + k] = s; }
      for (let k = 0; k < 6; k++) {
        if (k === j) continue;
        const f = M[7 * k + j] / M[7 * j + j]; if (!f) continue;
        for (let q = j; q < 7; q++) M[7 * k + q] -= f * M[7 * j + q];
      }
    }
    if (!fine) continue;
    const a = M[6] / M[0] / col[0], b = M[13] / M[8] / col[1], c = M[20] / M[16] / col[2], dx = M[27] / M[24] / col[3], dy = M[34] / M[32] / col[4];
    // curvatures of the fitted surface (the facet's own tilt against it taken out to first order)
    const w = 1 + dx * dx + dy * dy, half = Math.hypot(a - c, b), k1 = -(a + c - half) / rho / w, k2 = -(a + c + half) / rho / w;
    if (k1 > 0 && k2 < DOME * k1) rad[t] = 1 / k1;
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
    // only a ridge (a wing's nose: the normals of the patch lie in one plane) gets finer cells. A dome (a fuselage's
    // blunt nose, curved both ways) is left as it is: finer cells there left a ring of slivers where the sizes meet,
    // and its drag doubled
    if (!ridge(mine, nrm, area)) lv = 0;
    // nor a spot a few cells long (a rounded tip, a stray facet): cells of two sizes mixed in spots along a wall upset a run
    if (lv) {
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (const u of mine) for (let i = 0; i < 9; i++) { const v = tris[9 * u + i]; if (v < lo[i % 3]) lo[i % 3] = v; if (v > hi[i % 3]) hi[i % 3] = v; }
      if (Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) < SPOT * h) lv = 0;
    }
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
