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
}

/** A lid: a flat loop with the normal that points out of the cavity it closes. */
export interface LidLoop { o: V3; n: V3; r: number; area: number; pts: Float64Array }

const key = (x: number, y: number, z: number, q: number) => `${Math.round(x / q)},${Math.round(y / q)},${Math.round(z / q)}`;

/** The outline loops of the triangles of one face (edges used by one triangle only, chained). */
export function faceLoops(tris: Float64Array, face: Int32Array, f: number, tol = 1e-6): FaceLoop[] {
  const ids = new Map<string, number>(), P: number[] = [], edges = new Map<string, [number, number]>();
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
      if (edges.has(back)) edges.delete(back); else edges.set(`${a}>${b}`, [a, b]);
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
      loops.push(loopOf(ring.map(i => [P[3 * i], P[3 * i + 1], P[3 * i + 2]] as V3)));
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
  return { pts: Float64Array.from(pts.flat()), c, n: nn, off, area: l / 2, r };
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
  const loops = faceLoops(tris, face, f, 1e-7 * size).filter(l => l.off < 1e-3 * Math.max(l.r, 1e-9) + 1e-9 * size && l.area > 0);
  if (!loops.length) return null;
  const fr = faceFrame(tris, face, f);
  let cand = loops;
  if (fr.flat) {
    // The outer loop is the one with the largest area.
    const outer = loops.reduce((a, b) => b.area > a.area ? b : a);
    cand = loops.filter(l => l !== outer);
    if (!cand.length) return null;
  }
  const dist = (l: FaceLoop) => {
    // Distance from the click to the loop's points.
    let d = Infinity;
    for (let i = 0; i < l.pts.length; i += 3) d = Math.min(d, Math.hypot(l.pts[i] - at[0], l.pts[i + 1] - at[1], l.pts[i + 2] - at[2]));
    return d;
  };
  const l = cand.reduce((a, b) => dist(b) < dist(a) ? b : a);
  let n = l.n;
  const sign = fr.flat ? n[0] * fr.n[0] + n[1] * fr.n[1] + n[2] * fr.n[2] : n[0] * (l.c[0] - fr.c[0]) + n[1] * (l.c[1] - fr.c[1]) + n[2] * (l.c[2] - fr.c[2]);
  if (sign < 0) n = [-n[0], -n[1], -n[2]];
  return { o: l.c, n, r: l.r, area: l.area, pts: l.pts };
}

/** A test of the points of a lid's plane: inside its loop grown by `grow` (even-odd rule in the plane). */
export function lidWithin(l: LidLoop, grow = 0) {
  const [nx, ny, nz] = l.n, t1: V3 = Math.abs(nx) < 0.9 ? [0, -nz, ny] : [-nz, 0, nx];
  const s = Math.hypot(t1[0], t1[1], t1[2]);
  t1[0] /= s; t1[1] /= s; t1[2] /= s;
  const t2: V3 = [ny * t1[2] - nz * t1[1], nz * t1[0] - nx * t1[2], nx * t1[1] - ny * t1[0]];
  const m = l.pts.length / 3, U = new Float64Array(m), V = new Float64Array(m);
  for (let i = 0; i < m; i++) {
    const dx = l.pts[3 * i] - l.o[0], dy = l.pts[3 * i + 1] - l.o[1], dz = l.pts[3 * i + 2] - l.o[2];
    let u = dx * t1[0] + dy * t1[1] + dz * t1[2], v = dx * t2[0] + dy * t2[1] + dz * t2[2];
    // Grown away from the centre.
    const r = Math.hypot(u, v) || 1;
    U[i] = u * (1 + grow / r); V[i] = v * (1 + grow / r);
  }
  return (x: number, y: number, z: number) => {
    const dx = x - l.o[0], dy = y - l.o[1], dz = z - l.o[2], u = dx * t1[0] + dy * t1[1] + dz * t1[2], v = dx * t2[0] + dy * t2[1] + dz * t2[2];
    let inside = false;
    for (let i = 0, j = m - 1; i < m; j = i++) if ((V[i] > v) !== (V[j] > v) && u < (U[j] - U[i]) * (v - V[i]) / (V[j] - V[i]) + U[i]) inside = !inside;
    return inside;
  };
}
