// Flow analysis (docs/FRS-flow.md, FR-FSTU-010): lids from the model's faces. A lid is a flat loop of a face's
// outline: an inner loop of a flat end face (the bore of a pipe end) or an end circle of the bore's own face.
// Works on the solver's triangles (`SimGeo`: 9 numbers per triangle, a face index each), in the model's units.

export type V3 = [number, number, number];

/** A closed loop of a face's outline. */
export interface FaceLoop {
  /** Its points in order (3 per point). */
  pts: Float64Array;
  /** Centre, unit normal of the plane fitted to it, and how far its points are off that plane at most. */
  c: V3; n: V3; off: number;
  /** Enclosed area (in its plane) and the mean distance of its points from the centre. */
  area: number; r: number;
  /** Above 0 when the face's triangles along the loop look towards the loop's middle (a bore's rim, not a shaft's). */
  inward: number;
}

/** A lid: a flat loop with the normal that points out of the cavity it closes. */
export interface LidLoop { o: V3; n: V3; r: number; area: number; pts: Float64Array }

/** Is the loop a circle (its points at one distance from the centre, within 2 %)? */
export function lidRound(l: { o: readonly number[]; r: number; pts: Float64Array; area?: number }) {
  for (let i = 0; i < l.pts.length; i += 3) if (Math.abs(Math.hypot(l.pts[i] - l.o[0], l.pts[i + 1] - l.o[1], l.pts[i + 2] - l.o[2]) - l.r) > 0.02 * l.r) return false;
  // A square's corners are at one distance too: the area must be the circle's.
  return l.area === undefined || l.area > 0.9 * Math.PI * l.r * l.r;
}

const key = (x: number, y: number, z: number, q: number) => `${Math.round(x / q)},${Math.round(y / q)},${Math.round(z / q)}`;

/** The outline loops of the triangles of one face (edges used by one triangle only, chained). */
export function faceLoops(tris: Float64Array, face: Int32Array, f: number, tol = 1e-6): FaceLoop[] {
  const ids = new Map<string, number>(), P: number[] = [], edges = new Map<string, [number, number, number]>();
  const idOf = (i: number) => {
    const k = key(tris[i], tris[i + 1], tris[i + 2], tol);
    let v = ids.get(k);
    if (v === undefined) { v = P.length / 3; ids.set(k, v); P.push(tris[i], tris[i + 1], tris[i + 2]); }
    return v;
  };
  for (let t = 0; t < face.length; t++) {
    if (face[t] !== f) continue;
    const v = [idOf(9 * t), idOf(9 * t + 3), idOf(9 * t + 6)];
    for (let e = 0; e < 3; e++) {
      const a = v[e], b = v[(e + 1) % 3];
      if (a === b) continue;
      const back = `${b}>${a}`;
      if (edges.has(back)) edges.delete(back); else edges.set(`${a}>${b}`, [a, b, t]);
    }
  }
  const next = new Map<number, number[]>();
  for (const [a, b] of edges.values()) { const l = next.get(a); if (l) l.push(b); else next.set(a, [b]); }
  const loops: FaceLoop[] = [];
  for (const start of [...next.keys()]) {
    while (next.get(start)?.length) {
      const ring = [start];
      let at = next.get(start)!.pop()!;
      for (let guard = 0; at !== start && guard < edges.size + 1; guard++) {
        ring.push(at);
        const l = next.get(at);
        if (!l?.length) break;
        at = l.pop()!;
      }
      if (at !== start || ring.length < 3) continue;
      const lp = loopOf(ring.map(i => [P[3 * i], P[3 * i + 1], P[3 * i + 2]] as V3));
      // Do the face's triangles along the loop look towards its middle?
      for (let k = 0; k < ring.length; k++) {
        const e = edges.get(`${ring[k]}>${ring[(k + 1) % ring.length]}`);
        if (!e) continue;
        const i = 9 * e[2], ux = tris[i + 3] - tris[i], uy = tris[i + 4] - tris[i + 1], uz = tris[i + 5] - tris[i + 2], vx = tris[i + 6] - tris[i], vy = tris[i + 7] - tris[i + 1], vz = tris[i + 8] - tris[i + 2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, a = ring[k], b = ring[(k + 1) % ring.length];
        lp.inward += nx * (lp.c[0] - (P[3 * a] + P[3 * b]) / 2) + ny * (lp.c[1] - (P[3 * a + 1] + P[3 * b + 1]) / 2) + nz * (lp.c[2] - (P[3 * a + 2] + P[3 * b + 2]) / 2);
      }
      loops.push(lp);
    }
  }
  return loops;
}

function loopOf(pts: V3[]): FaceLoop {
  const n = pts.length, c: V3 = [0, 0, 0];
  for (const p of pts) for (let q = 0; q < 3; q++) c[q] += p[q] / n;
  // Newell's normal: twice the area vector.
  const a: V3 = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n];
    a[0] += (p[1] - c[1]) * (q[2] - c[2]) - (p[2] - c[2]) * (q[1] - c[1]);
    a[1] += (p[2] - c[2]) * (q[0] - c[0]) - (p[0] - c[0]) * (q[2] - c[2]);
    a[2] += (p[0] - c[0]) * (q[1] - c[1]) - (p[1] - c[1]) * (q[0] - c[0]);
  }
  const l = Math.hypot(a[0], a[1], a[2]) || 1, nn: V3 = [a[0] / l, a[1] / l, a[2] / l];
  let off = 0, r = 0;
  for (const p of pts) {
    off = Math.max(off, Math.abs((p[0] - c[0]) * nn[0] + (p[1] - c[1]) * nn[1] + (p[2] - c[2]) * nn[2]));
    r += Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) / n;
  }
  return { pts: Float64Array.from(pts.flat()), c, n: nn, off, area: l / 2, r, inward: 0 };
}

/** Mean outward normal and centre of a face's triangles, and whether it is flat. */
export function faceFrame(tris: Float64Array, face: Int32Array, f: number) {
  const a: V3 = [0, 0, 0], c: V3 = [0, 0, 0];
  let area = 0;
  for (let t = 0; t < face.length; t++) {
    if (face[t] !== f) continue;
    const i = 9 * t, u = [tris[i + 3] - tris[i], tris[i + 4] - tris[i + 1], tris[i + 5] - tris[i + 2]], v = [tris[i + 6] - tris[i], tris[i + 7] - tris[i + 1], tris[i + 8] - tris[i + 2]];
    const x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], w = Math.hypot(x[0], x[1], x[2]) / 2;
    area += w;
    for (let q = 0; q < 3; q++) { a[q] += x[q] / 2; c[q] += w * (tris[i + q] + tris[i + 3 + q] + tris[i + 6 + q]) / 3; }
  }
  const l = Math.hypot(a[0], a[1], a[2]);
  for (let q = 0; q < 3; q++) c[q] /= area || 1;
  return { n: [a[0] / (l || 1), a[1] / (l || 1), a[2] / (l || 1)] as V3, c, area, flat: l > 0.999 * area };
}

/**
 * The lid a click on face `f` at `at` asks for: on a flat face, the inner loop (a hole in the face) nearest the
 * click, with the face's normal; on another face (the bore), its flat outline loop nearest the click, with the
 * normal that points away from the face. Null when the face has no such loop.
 */
export function lidAt(tris: Float64Array, face: Int32Array, f: number, at: readonly number[], size: number): LidLoop | null {
  const cand = faceLids(tris, face, f, size).lids;
  if (!cand.length) return null;
  const dist = (l: LidLoop) => {
    // Distance from the click to the loop's points.
    let d = Infinity;
    for (let i = 0; i < l.pts.length; i += 3) d = Math.min(d, Math.hypot(l.pts[i] - at[0], l.pts[i + 1] - at[1], l.pts[i + 2] - at[2]));
    return d;
  };
  return cand.reduce((a, b) => dist(b) < dist(a) ? b : a);
}

/**
 * Every lid a face offers: the holes of a flat face, or the flat rims of a face whose surface looks towards the
 * rim's middle (a bore, a countersink; not the outside of a shaft). `curved` lists its rims that are not flat
 * (a hole that breaks out on a curved surface; `own` = the face is that hole's wall), `flat` says the face is.
 */
export function faceLids(tris: Float64Array, face: Int32Array, f: number, size: number): { lids: LidLoop[]; curved: { c: V3; r: number; own: boolean }[]; flat: boolean } {
  const all = faceLoops(tris, face, f, 1e-7 * size).filter(l => l.area > 0), fr = faceFrame(tris, face, f);
  const isFlat = (l: FaceLoop) => l.off < 1e-3 * Math.max(l.r, 1e-9) + 1e-9 * size;
  let cand: FaceLoop[], curved: { c: V3; r: number; own: boolean }[] = [];
  if (fr.flat) {
    // The outer loop is the one with the largest area.
    const outer = all.reduce<FaceLoop | null>((a, b) => !a || b.area > a.area ? b : a, null);
    cand = all.filter(l => l !== outer && isFlat(l));
  } else {
    // A rim that is not flat: the bore's own (it looks at its middle), or a hole in this face (not its largest outline).
    const big = all.reduce<FaceLoop | null>((a, b) => !a || b.area > a.area ? b : a, null);
    curved = all.filter(l => !isFlat(l) && (l.inward > 0 || all.length > 1 && l !== big)).map(l => ({ c: l.c, r: l.r, own: l.inward > 0 }));
    cand = all.filter(l => isFlat(l) && l.inward > 0);
  }
  const lids = cand.map(l => {
    let n = l.n;
    const sign = fr.flat ? n[0] * fr.n[0] + n[1] * fr.n[1] + n[2] * fr.n[2] : n[0] * (l.c[0] - fr.c[0]) + n[1] * (l.c[1] - fr.c[1]) + n[2] * (l.c[2] - fr.c[2]);
    if (sign < 0) n = [-n[0], -n[1], -n[2]];
    return { o: l.c, n, r: l.r, area: l.area, pts: l.pts };
  }).filter(l => !solidAt(tris, [l.o[0] + 0.05 * l.r * l.n[0], l.o[1] + 0.05 * l.r * l.n[1], l.o[2] + 0.05 * l.r * l.n[2]]));
  return { lids, curved, flat: fr.flat };
}

/** Is the point inside the solid the triangles bound? (Crossings of a ray from it, counted.) A blind hole's floor is. */
export function solidAt(tris: Float64Array, p: readonly number[]): boolean {
  const d = [0.5377, 0.6521, 0.5343];
  let n = 0;
  for (let i = 0; i < tris.length; i += 9) {
    const e1x = tris[i + 3] - tris[i], e1y = tris[i + 4] - tris[i + 1], e1z = tris[i + 5] - tris[i + 2], e2x = tris[i + 6] - tris[i], e2y = tris[i + 7] - tris[i + 1], e2z = tris[i + 8] - tris[i + 2];
    const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x, det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-300) continue;
    const tx = p[0] - tris[i], ty = p[1] - tris[i + 1], tz = p[2] - tris[i + 2], u = (tx * px + ty * py + tz * pz) / det;
    if (u < 0 || u > 1) continue;
    const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
    if (v < 0 || u + v > 1) continue;
    if ((e2x * qx + e2y * qy + e2z * qz) / det > 0) n++;
  }
  return n % 2 === 1;
}

/** The lid a ray (origin, unit direction) passes through first, no farther than `far` along it: its index, or -1. */
export function lidThrough(lids: readonly LidLoop[], o: readonly number[], d: readonly number[], far = Infinity): number {
  let best = -1, tb = far;
  lids.forEach((l, i) => {
    const den = d[0] * l.n[0] + d[1] * l.n[1] + d[2] * l.n[2];
    if (Math.abs(den) < 1e-9) return;
    const tt = ((l.o[0] - o[0]) * l.n[0] + (l.o[1] - o[1]) * l.n[1] + (l.o[2] - o[2]) * l.n[2]) / den;
    if (!(tt > 0) || tt >= tb) return;
    if (lidWithin(l)(o[0] + tt * d[0], o[1] + tt * d[1], o[2] + tt * d[2])) { best = i; tb = tt; }
  });
  return best;
}

/**
 * A test of the points of a lid's plane: inside its loop grown by `grow` (even-odd rule in the plane), or within
 * `grow` of its outline. The outline's points alone, moved away from the centre, grow a long rectangle's long
 * sides by far less than `grow` (a 340 × 120 slot: a third), and the plate over such a lid left its rim open.
 */
export function lidWithin(l: LidLoop, grow = 0) {
  const [nx, ny, nz] = l.n, t1: V3 = Math.abs(nx) < 0.9 ? [0, -nz, ny] : [-nz, 0, nx];
  const s = Math.hypot(t1[0], t1[1], t1[2]);
  t1[0] /= s; t1[1] /= s; t1[2] /= s;
  const t2: V3 = [ny * t1[2] - nz * t1[1], nz * t1[0] - nx * t1[2], nx * t1[1] - ny * t1[0]];
  const m = l.pts.length / 3, U = new Float64Array(m), V = new Float64Array(m), U0 = new Float64Array(m), V0 = new Float64Array(m);
  const g2 = grow * grow;
  let far = 0;
  for (let i = 0; i < m; i++) {
    const dx = l.pts[3 * i] - l.o[0], dy = l.pts[3 * i + 1] - l.o[1], dz = l.pts[3 * i + 2] - l.o[2];
    let u = dx * t1[0] + dy * t1[1] + dz * t1[2], v = dx * t2[0] + dy * t2[1] + dz * t2[2];
    // Grown away from the centre.
    const r = Math.hypot(u, v) || 1;
    U[i] = u * (1 + grow / r); V[i] = v * (1 + grow / r);
    U0[i] = u; V0[i] = v;
    if (r > far) far = r;
  }
  // no point farther from the centre than this is within `grow` of the outline
  const reach = (far + grow) * 1.001, reach2 = reach * reach;
  return (x: number, y: number, z: number) => {
    const dx = x - l.o[0], dy = y - l.o[1], dz = z - l.o[2], u = dx * t1[0] + dy * t1[1] + dz * t1[2], v = dx * t2[0] + dy * t2[1] + dz * t2[2];
    // (first: a region asks every lid about every point near its plane, and an outline has hundreds of points)
    if (u * u + v * v > reach2) return false;
    let inside = false;
    for (let i = 0, j = m - 1; i < m; j = i++) if ((V[i] > v) !== (V[j] > v) && u < (U[j] - U[i]) * (v - V[i]) / (V[j] - V[i]) + U[i]) inside = !inside;
    if (inside || !(grow > 0)) return inside;
    for (let i = 0, j = m - 1; i < m; j = i++) {
      const ax = U0[j], ay = V0[j], bx = U0[i] - ax, by = V0[i] - ay, px = u - ax, py = v - ay, L = bx * bx + by * by;
      let t = L > 0 ? (px * bx + py * by) / L : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = px - t * bx, ey = py - t * by;
      if (ex * ex + ey * ey <= g2) return true;
    }
    return false;
  };
}
