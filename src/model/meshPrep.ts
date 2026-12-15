/**
 * Mesh to solid, the part without OpenCASCADE (FR-MESH-001/002): welds a triangle soup, drops degenerate and
 * repeated triangles, finds the open loops (holes in the mesh) and the edges more than two triangles share,
 * makes the winding agree across every edge and closes each hole with a fan from its middle. The kernel then
 * builds one face per triangle on shared edges (src/kernel/meshSolid.ts).
 */

export interface MeshPrepReport {
  /** Triangles given, and kept after welding (degenerate and repeated ones dropped). */
  triangles: number;
  kept: number;
  /** Points after welding. */
  points: number;
  /** Open loops found, and how many were closed with triangles. */
  holes: number;
  filled: number;
  /** Triangles turned over so their winding agrees with their neighbours. */
  flipped: number;
  /** Edges shared by more than two triangles (the mesh touches itself there). */
  nonManifold: number;
  /** Separate pieces of the mesh (bodies). */
  pieces: number;
}

export interface PreparedMesh {
  /** Welded points, x y z each. */
  pts: Float64Array;
  /** Triangles as point indices, consistent winding, holes closed. */
  tris: Uint32Array;
  /** The piece (connected part) of each triangle. */
  piece: Int32Array;
  report: MeshPrepReport;
}

/**
 * `pos` = x y z per point, `idx` = 3 point indices per triangle (absent: every three points are a triangle).
 * `tol` = weld distance (default 1e-6 of the box diagonal). `fill` closes open loops (default true).
 */
export function prepareMesh(pos: ArrayLike<number>, idx: ArrayLike<number> | null, opts: { tol?: number; fill?: boolean } = {}): PreparedMesh {
  const np = Math.floor(pos.length / 3);
  const nt0 = idx ? Math.floor(idx.length / 3) : Math.floor(np / 3);
  // box
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < np; i++) {
    const x = pos[3 * i], y = pos[3 * i + 1], z = pos[3 * i + 2];
    if (x < x0) x0 = x; if (x > x1) x1 = x;
    if (y < y0) y0 = y; if (y > y1) y1 = y;
    if (z < z0) z0 = z; if (z > z1) z1 = z;
  }
  const diag = Math.hypot(x1 - x0, y1 - y0, z1 - z0) || 1;
  const tol = opts.tol ?? diag * 1e-6;
  // weld on a grid of cells `tol` wide, looking at the neighbouring cells too
  const cell = Math.max(tol, 1e-12);
  const grid = new Map<string, number[]>();
  const map = new Int32Array(np);
  const out: number[] = [];
  const keyOf = (a: number, b: number, c: number) => `${a},${b},${c}`;
  for (let i = 0; i < np; i++) {
    const x = pos[3 * i], y = pos[3 * i + 1], z = pos[3 * i + 2];
    const gx = Math.floor((x - x0) / cell), gy = Math.floor((y - y0) / cell), gz = Math.floor((z - z0) / cell);
    let hit = -1;
    for (let a = -1; a <= 1 && hit < 0; a++) for (let b = -1; b <= 1 && hit < 0; b++) for (let c = -1; c <= 1 && hit < 0; c++) {
      const l = grid.get(keyOf(gx + a, gy + b, gz + c));
      if (!l) continue;
      for (const j of l) {
        if (Math.abs(out[3 * j] - x) <= tol && Math.abs(out[3 * j + 1] - y) <= tol && Math.abs(out[3 * j + 2] - z) <= tol) { hit = j; break; }
      }
    }
    if (hit < 0) {
      hit = out.length / 3;
      out.push(x, y, z);
      const k = keyOf(gx, gy, gz);
      const l = grid.get(k);
      if (l) l.push(hit); else grid.set(k, [hit]);
    }
    map[i] = hit;
  }
  const pts = Float64Array.from(out);
  // triangles: degenerate (repeated point or no area) and repeated ones dropped
  const tris: number[] = [];
  const seen = new Set<string>();
  const area2 = (a: number, b: number, c: number) => {
    const ux = pts[3 * b] - pts[3 * a], uy = pts[3 * b + 1] - pts[3 * a + 1], uz = pts[3 * b + 2] - pts[3 * a + 2];
    const vx = pts[3 * c] - pts[3 * a], vy = pts[3 * c + 1] - pts[3 * a + 1], vz = pts[3 * c + 2] - pts[3 * a + 2];
    return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
  };
  const minArea = tol * tol;
  for (let t = 0; t < nt0; t++) {
    const a = map[idx ? idx[3 * t] : 3 * t], b = map[idx ? idx[3 * t + 1] : 3 * t + 1], c = map[idx ? idx[3 * t + 2] : 3 * t + 2];
    if (a === b || b === c || a === c) continue;
    if (area2(a, b, c) <= minArea) continue;
    const s = [a, b, c].sort((p, q) => p - q).join(",");
    if (seen.has(s)) continue;
    seen.add(s);
    tris.push(a, b, c);
  }
  const kept = tris.length / 3;
  // edges → triangles
  const edges = new Map<number, number[]>();
  const n = pts.length / 3;
  const ek = (a: number, b: number) => (a < b ? a * n + b : b * n + a);
  const addEdges = (t: number) => {
    for (let k = 0; k < 3; k++) {
      const key = ek(tris[3 * t + k], tris[3 * t + (k + 1) % 3]);
      const l = edges.get(key);
      if (l) l.push(t); else edges.set(key, [t]);
    }
  };
  for (let t = 0; t < kept; t++) addEdges(t);
  let nonManifold = 0;
  for (const l of edges.values()) if (l.length > 2) nonManifold++;
  // consistent winding: walk each piece from a seed, turning neighbours that run an edge the same way
  const done = new Uint8Array(kept);
  let flipped = 0, pieces = 0;
  const runs = (t: number, a: number, b: number) => {
    for (let k = 0; k < 3; k++) if (tris[3 * t + k] === a && tris[3 * t + (k + 1) % 3] === b) return true;
    return false;
  };
  const pieceOf = new Int32Array(kept).fill(-1);
  for (let s = 0; s < kept; s++) {
    if (done[s]) continue;
    const piece = pieces++;
    done[s] = 1; pieceOf[s] = piece;
    const stack = [s];
    while (stack.length) {
      const t = stack.pop()!;
      for (let k = 0; k < 3; k++) {
        const a = tris[3 * t + k], b = tris[3 * t + (k + 1) % 3];
        const l = edges.get(ek(a, b))!;
        if (l.length !== 2) continue;
        const u = l[0] === t ? l[1] : l[0];
        if (done[u]) continue;
        // a neighbour that agrees runs the shared edge b → a
        if (runs(u, a, b)) { const q = tris[3 * u + 1]; tris[3 * u + 1] = tris[3 * u + 2]; tris[3 * u + 2] = q; flipped++; }
        done[u] = 1; pieceOf[u] = piece;
        stack.push(u);
      }
    }
  }
  // each piece faces out: signed volume positive
  const vol = new Float64Array(pieces);
  for (let t = 0; t < kept; t++) {
    const a = tris[3 * t], b = tris[3 * t + 1], c = tris[3 * t + 2];
    const ax = pts[3 * a], ay = pts[3 * a + 1], az = pts[3 * a + 2];
    const bx = pts[3 * b], by = pts[3 * b + 1], bz = pts[3 * b + 2];
    const cx = pts[3 * c], cy = pts[3 * c + 1], cz = pts[3 * c + 2];
    vol[pieceOf[t]] += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
  }
  for (let t = 0; t < kept; t++) if (vol[pieceOf[t]] < 0) { const q = tris[3 * t + 1]; tris[3 * t + 1] = tris[3 * t + 2]; tris[3 * t + 2] = q; }
  // open loops: directed free edges a → b (as their one triangle runs them), chained head to tail
  const next = new Map<number, number[]>();
  const pointPiece = new Map<number, number>();
  let free = 0;
  for (let t = 0; t < kept; t++) for (let k = 0; k < 3; k++) {
    const a = tris[3 * t + k], b = tris[3 * t + (k + 1) % 3];
    if (edges.get(ek(a, b))!.length !== 1) continue;
    free++;
    // the hole is walked the other way round, so the fan's triangles agree with the edge's triangle
    const l = next.get(b);
    if (l) l.push(a); else next.set(b, [a]);
    pointPiece.set(b, pieceOf[t]);
  }
  const loops: number[][] = [];
  if (free) {
    const used = new Set<number>();
    for (const start of next.keys()) {
      for (const first of next.get(start)!) {
        const k0 = start * n + first;
        if (used.has(k0)) continue;
        const loop = [start];
        let a = start, b = first, guard = 0;
        used.add(k0);
        while (b !== start && guard++ < free + 2) {
          loop.push(b);
          const l = next.get(b);
          const c = l?.find(x => !used.has(b * n + x));
          if (c == null) { loop.length = 0; break; }
          used.add(b * n + c);
          a = b; b = c;
        }
        void a;
        if (loop.length >= 3 && b === start) loops.push(loop);
      }
    }
  }
  let filled = 0;
  const extra: number[] = [];
  const more: number[] = [];
  const morePiece: number[] = [];
  if (opts.fill !== false) {
    for (const loop of loops) {
      let mx = 0, my = 0, mz = 0;
      for (const p of loop) { mx += pts[3 * p]; my += pts[3 * p + 1]; mz += pts[3 * p + 2]; }
      mx /= loop.length; my /= loop.length; mz /= loop.length;
      const pc = pointPiece.get(loop[0]) ?? 0;
      if (loop.length === 3) { more.push(loop[0], loop[1], loop[2]); morePiece.push(pc); filled++; continue; }
      const m = n + extra.length / 3;
      extra.push(mx, my, mz);
      for (let i = 0; i < loop.length; i++) { more.push(loop[i], loop[(i + 1) % loop.length], m); morePiece.push(pc); }
      filled++;
    }
  }
  const allPts = extra.length ? Float64Array.from([...pts, ...extra]) : pts;
  const allTris = Uint32Array.from(more.length ? [...tris, ...more] : tris);
  return {
    pts: allPts, tris: allTris, piece: Int32Array.from([...pieceOf, ...morePiece]),
    report: { triangles: nt0, kept, points: n, holes: loops.length, filled, flipped, nonManifold, pieces },
  };
}

/** Volume enclosed by consistently wound triangles (positive when they face out). */
export function meshVolume(pts: ArrayLike<number>, tris: ArrayLike<number>): number {
  let v = 0;
  for (let t = 0; t < tris.length; t += 3) {
    const a = tris[t], b = tris[t + 1], c = tris[t + 2];
    const ax = pts[3 * a], ay = pts[3 * a + 1], az = pts[3 * a + 2];
    const bx = pts[3 * b], by = pts[3 * b + 1], bz = pts[3 * b + 2];
    const cx = pts[3 * c], cy = pts[3 * c + 1], cz = pts[3 * c + 2];
    v += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
  }
  return v;
}
