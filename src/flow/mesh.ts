// Flow analysis (docs/FRS-flow.md, FL0): the octree grid. A box of root cells is split where asked (each split
// halves a cell along every direction that has more than one root cell, so a 2D problem gets a quadtree), kept
// 2:1 across faces, cut by the walls (a fluid test) and handed to the solver as cells and faces:
// internal faces join two cells (a coarse cell has up to four faces on a side), boundary faces lie on the box.
//
// Cut cells: each cell gets its fluid share and each face its open share by k-sampling; a cell with a wall inside
// gets one wall, whose area vector follows from the open faces (they and the wall close the fluid part) and whose
// distance from the cell centre comes from a point on the wall found along that vector.

/** True where a point is fluid. */
export type FluidAt = (x: number, y: number, z: number) => boolean;

/** Cells whose fluid share is below this are blocked (no unknowns). */
export const MIN_SHARE = 0.02;
/** Cells finer than the wall level, made by the thin-wall splitting, need at least this share of fluid. */
export const THIN_MIN_SHARE = 0.2;
/** A layer of cells an opening's plane leaves thinner than this share of their size is given to the cells behind it. */
export const THIN_OPEN = 0.3;
/** The least share of a face that counts as open. */
export const MIN_OPEN = 0.01;

export interface MeshBox {
  /** Root cells along x, y, z. */
  n: readonly [number, number, number];
  /** Root cell size (m). */
  h: readonly [number, number, number];
  /** The box's low corner (m). */
  o: readonly [number, number, number];
}

/**
 * An opening inside the box: a flat patch the fluid crosses (the lid on a pipe end). `fluid` must be false just
 * beyond it; the cells it cuts get a boundary face on it with patch 6 + its index.
 */
export interface Opening {
  /** A point on the patch's plane and the unit normal out of the fluid. */
  o: readonly [number, number, number]; n: readonly [number, number, number];
  /** True for the points of the plane that are on the patch; absent = wherever fluid meets the plane. */
  within?: (x: number, y: number, z: number) => boolean;
}

export interface MeshOptions {
  /** Openings inside the box. */
  openings?: readonly Opening[];
  /**
   * Keep only the cells the fluid reaches from the openings (the internal fluid region). The result then says
   * whether that region runs on to the box (`leak`) and how many closed pockets were left out.
   */
  region?: boolean;
  /**
   * Keep only the cells the fluid reaches from the box's faces (the fluid around a model in a wind tunnel): closed
   * cavities inside the model are left out and counted as `pockets`.
   */
  outside?: boolean;
  /** With `region`: points (m) in the fluid that start the region as well as the openings (the air of a closed enclosure, which has none). */
  seeds?: readonly (readonly [number, number, number])[];
  /** True where a point is fluid; absent = the whole box. */
  fluid?: FluidAt;
  /** The same fluid test for lines of points along each axis (absent = `fluid`; one casting along that axis is quicker). */
  lines?: readonly (FluidAt | undefined)[];
  /** Cells the walls pass through, and cells within `buffer` of their own size of a wall, are split to this level. */
  wallLevel?: number;
  /** See `wallLevel`; default 1. */
  buffer?: number;
  /** Does a wall pass through this box? Asked before the corner samples, which miss a wall thinner than a cell (a trailing edge). */
  cut?: (lo: number[], hi: number[]) => boolean;
  /** More splitting: true = split this cell (centre, size along x, its level). */
  refine?: (x: number, y: number, z: number, size: number, level: number) => boolean;
  /** No cell is split beyond this level; default `wallLevel` or 0. */
  maxLevel?: number;
  /** Samples per direction for volume and face shares; default 8. */
  k?: number;
  /**
   * Thin walls: a cut cell whose fluid falls in two pieces or more (a sheet thinner than the cell runs through it)
   * is split up to this many levels past `wallLevel`, and one still in pieces then has no unknowns, so the fluid of
   * one side never reaches the other through it (a 2 mm case wall in 11 mm cells let the air out). Default 0 = off.
   */
  thin?: number;
  /** No splitting, but a cut cell whose fluid lies in pieces is left out all the same: a quick check that a region
   * closes on cells coarser than its walls (the fluid beside such walls is lost with them). */
  thinClose?: boolean;
  /** With `thin`: how many times the walls cross the line along `axis` through p between a and b. A cell no line
   * through which meets the walls twice holds one sheet of surface at most, and is not looked at sample by sample. */
  crossings?: (axis: number, p: readonly number[], a: number, b: number) => number;
}

export interface FlowMesh {
  box: MeshBox;
  /** Held by the desktop app under this id, here without what only the solver reads (faces, links, blocks: those arrays are empty): problems on it go to the app with the id. */
  native?: number;
  /** Directions with more than one root cell. */
  two: readonly [boolean, boolean, boolean];
  /** Fluid cells. */
  nc: number;
  /** Cell centres and sizes (3 per cell), level, index at its level (3 per cell). */
  cx: Float64Array; cs: Float64Array; level: Uint8Array; ci: Int32Array;
  /** Fluid volume (m³) and fluid share of the cell's box. */
  vol: Float64Array; share: Float64Array;
  /** Internal faces: owner and neighbour cell (the normal points from owner to neighbour, along +axis). */
  nf: number; fo: Int32Array; fn: Int32Array; fa: Uint8Array;
  /** Open area (m²), distance between the two centres along the axis, weight of the owner in the face value. */
  fA: Float64Array; fd: Float64Array; fw: Float64Array;
  /** Face centre less the owner's and the neighbour's centre (3 per face); 1 = the centres are not in line. */
  fro: Float64Array; frn: Float64Array; fskew: Uint8Array;
  /** The faces with `fskew`, by the level of the smaller cell: level l's are `skew[skewAt[l] .. skewAt[l + 1])`. */
  skew: Int32Array; skewAt: Int32Array;
  /** Boundary faces: cell, patch (the box face 2·axis + side), axis, side sign, open area, distance, centre. */
  nb: number; bcell: Int32Array; bpatch: Int32Array; baxis: Uint8Array; bsign: Int8Array; bA: Float64Array; bd: Float64Array; bx: Float64Array;
  /** Unit normal out of the fluid (3 per boundary face). A face on an opening has `baxis` 3 and `bsign` 0. */
  bn: Float64Array;
  /** With `region`: cell centres from an opening to the box when the region is not closed, the pockets left out and their volume. */
  leak?: Float64Array; pockets?: number; pocketVolume?: number;
  /** With `region`: the openings (indices) whose fluid no other opening reaches (a dead end). */
  alone?: number[];
  /** 1 = the cell is whole and has cells all over its other side (second-order wall formulas apply). */
  bopp: Uint8Array;
  /** Wall inside a cell: area (m², 0 = none), unit normal out of the fluid, distance from the cell centre. */
  wallA: Float64Array; wallN: Float64Array; wallD: Float64Array;
  /** Distance from the wall to the centroid of a cut cell's fluid (the turbulent wall treatment uses it). */
  wallT: Float64Array;
  /** The middle of each cell's fluid (a cut cell's centroid; a whole cell's centre). */
  fluidC: Float64Array;
  /** Cut cells whose centre is at or behind the wall: the cell a point `wallH` off the wall lies in (−1 = none) and that point less the cell's centre. */
  wallP: Int32Array; wallR: Float64Array; wallH: Float64Array;
  /** True when some faces join cells of different sizes. */
  hanging: boolean;
  /** Cell to cell links: neighbours of cell c are `adj[ptr[c] .. ptr[c + 1])`; a face's two slots in `adj`. */
  ptr: Int32Array; adj: Int32Array; fso: Int32Array; fsn: Int32Array;
  /** First multigrid blocks: the cells of one parent. */
  agg: Int32Array; nagg: number;
  /** Cell by `key(level, i, j, k)`; −1 = split. */
  index: Map<number, number>;
}

const M = 16384;
/** A cell's place in `FlowMesh.index`. */
export const cellKey = (l: number, i: number, j: number, k: number) => key(l, i, j, k);
const key = (l: number, i: number, j: number, k: number) => (((l + 1) * M + i) * M + j) * M + k;

/** Builds the grid. */
/** A cut cell whose centre is nearer the wall than this share of its size takes its wall shear from a point this far off the wall. */
const PROBE_NEAR = 0.25, PROBE_OFF = 0.8;
export function buildMesh(box: MeshBox, opt: MeshOptions = {}): FlowMesh {
  const two: [boolean, boolean, boolean] = [box.n[0] > 1, box.n[1] > 1, box.n[2] > 1];
  const fluid = opt.fluid, kS = opt.k ?? 8, thinLevels = fluid ? opt.thin ?? 0 : 0;
  const wallLevel0 = opt.wallLevel ?? 0, maxLevel = Math.max(opt.maxLevel ?? wallLevel0, thinLevels ? wallLevel0 + thinLevels : 0), wallLevel = Math.min(wallLevel0, maxLevel);
  const buffer = opt.buffer ?? 1;
  const sizeAt = (l: number, a: number) => two[a] ? box.h[a] / (1 << l) : box.h[a];
  const countAt = (l: number, a: number) => two[a] ? box.n[a] << l : 1;
  // Leaves as (level, i, j, k); `tree` knows leaves (≥ 0) and split cells (−1).
  let L: number[] = [], I: number[] = [], J: number[] = [], K: number[] = [];
  const tree = new Map<number, number>();
  for (let k = 0; k < box.n[2]; k++) for (let j = 0; j < box.n[1]; j++) for (let i = 0; i < box.n[0]; i++) {
    tree.set(key(0, i, j, k), L.length); L.push(0); I.push(i); J.push(j); K.push(k);
  }
  const centre = (l: number, i: number, j: number, k: number, out: number[]) => {
    out[0] = box.o[0] + (i + 0.5) * sizeAt(l, 0); out[1] = box.o[1] + (j + 0.5) * sizeAt(l, 1); out[2] = box.o[2] + (k + 0.5) * sizeAt(l, 2);
  };
  const P = [0, 0, 0];
  /** Do the walls pass through the cell's box grown by `grow` of its size (corners, face and edge middles, centre)? */
  const mixedBox = (l: number, i: number, j: number, k: number, grow: number) => {
    if (!fluid) return false;
    centre(l, i, j, k, P);
    const c0 = P[0], c1 = P[1], c2 = P[2], r = 0.5 + grow;
    if (opt.cut) {
      const s0 = r * sizeAt(l, 0), s1 = r * sizeAt(l, 1), s2 = r * sizeAt(l, 2);
      if (opt.cut([c0 - s0, c1 - s1, c2 - s2], [c0 + s0, c1 + s1, c2 + s2])) return true;
    }
    let any = false, all = true;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let e = -1; e <= 1; e++) {
      if ((!two[0] && a) || (!two[1] && b) || (!two[2] && e)) continue;
      const f = fluid(c0 + a * r * sizeAt(l, 0), c1 + b * r * sizeAt(l, 1), c2 + e * r * sizeAt(l, 2));
      any ||= f; all &&= f;
      if (any && !all) return true;
    }
    return false;
  };
  // Thin walls: is the cell's fluid in pieces? Samples on a 5 × 5 × 5 grid from face to face (a sliver of fluid
  // along a face is what joins this cell to its neighbour), neighbours joined when the segment between them is
  // fluid at its quarter points too (so a sheet down to a sixteenth of the cell parts them).
  const TK = 5, parent = new Int32Array(TK * TK * TK), wet = new Uint8Array(TK * TK * TK);
  const root = (x: number): number => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  const inPieces = (l: number, i: number, j: number, k: number) => {
    centre(l, i, j, k, P);
    const c0 = P[0], c1 = P[1], c2 = P[2], s0 = sizeAt(l, 0), s1 = sizeAt(l, 1), s2 = sizeAt(l, 2);
    const n0 = two[0] ? TK : 1, n1 = two[1] ? TK : 1, n2 = two[2] ? TK : 1;
    const px = (u: number, n: number, c: number, s: number) => n > 1 ? c + (0.001 + 0.998 * u / (n - 1) - 0.5) * s : c;
    if (opt.crossings) {
      // the lines of the sample grid along each axis: a wall thinner than the cell crosses one of them twice; one
      // that every line along an axis crosses twice between fluid ends runs right across the cell and parts it
      const C = [c0, c1, c2], S = [s0, s1, s2], n = [n0, n1, n2], q = [0, 0, 0];
      let twice = false;
      for (let a = 0; a < 3; a++) {
        if (n[a] < 2) continue;
        const b = (a + 1) % 3, e = (a + 2) % 3, lo = C[a] - 0.5 * S[a], hi = C[a] + 0.5 * S[a];
        let across = true;
        for (let u = 0; u < n[b]; u++) for (let v = 0; v < n[e]; v++) {
          q[b] = px(u, n[b], C[b], S[b]); q[e] = px(v, n[e], C[e], S[e]); q[a] = C[a];
          if (opt.crossings(a, q, lo, hi) > 1) {
            twice = true;
            if (across) { q[a] = px(0, n[a], C[a], S[a]); across = fluid!(q[0], q[1], q[2]); }
            if (across) { q[a] = px(n[a] - 1, n[a], C[a], S[a]); across = fluid!(q[0], q[1], q[2]); }
          } else across = false;
        }
        if (across) return true;
      }
      if (!twice) return false;
    }
    let count = 0;
    for (let w = 0; w < n2; w++) for (let v = 0; v < n1; v++) for (let u = 0; u < n0; u++) {
      const id = (w * TK + v) * TK + u;
      parent[id] = id;
      wet[id] = fluid!(px(u, n0, c0, s0), px(v, n1, c1, s1), px(w, n2, c2, s2)) ? 1 : 0;
      count += wet[id];
    }
    if (count < 2) return false;
    let pieces = count;
    for (let w = 0; w < n2; w++) for (let v = 0; v < n1; v++) for (let u = 0; u < n0; u++) {
      const id = (w * TK + v) * TK + u;
      if (!wet[id]) continue;
      for (let a = 0; a < 3; a++) {
        const uu = u + (a === 0 ? 1 : 0), vv = v + (a === 1 ? 1 : 0), ww = w + (a === 2 ? 1 : 0);
        if (uu >= n0 || vv >= n1 || ww >= n2) continue;
        const jd = (ww * TK + vv) * TK + uu;
        if (!wet[jd]) continue;
        const ra = root(id), rb = root(jd);
        if (ra === rb) continue;
        const x0 = px(u, n0, c0, s0), y0 = px(v, n1, c1, s1), z0 = px(w, n2, c2, s2);
        const x1 = px(uu, n0, c0, s0), y1 = px(vv, n1, c1, s1), z1 = px(ww, n2, c2, s2);
        let open = true;
        for (let q = 1; q < 4 && open; q++) { const t = q / 4; open = fluid!(x0 + t * (x1 - x0), y0 + t * (y1 - y0), z0 + t * (z1 - z0)); }
        if (open) { parent[ra] = rb; pieces--; }
      }
    }
    return pieces > 1;
  };
  const split = (c: number) => {
    const l = L[c], i = I[c], j = J[c], k = K[c];
    tree.set(key(l, i, j, k), -1);
    let first = true;
    for (let e = 0; e < (two[2] ? 2 : 1); e++) for (let b = 0; b < (two[1] ? 2 : 1); b++) for (let a = 0; a < (two[0] ? 2 : 1); a++) {
      const ni = two[0] ? 2 * i + a : 0, nj = two[1] ? 2 * j + b : 0, nk = two[2] ? 2 * k + e : 0;
      let id: number;
      if (first) { id = c; first = false; L[c] = l + 1; I[c] = ni; J[c] = nj; K[c] = nk; }
      else { id = L.length; L.push(l + 1); I.push(ni); J.push(nj); K.push(nk); }
      tree.set(key(l + 1, ni, nj, nk), id);
    }
  };
  /** The leaf at or above (l, i, j, k): its index, −1 when that place is split finer, −2 outside the box. */
  const leafAt = (l: number, i: number, j: number, k: number) => {
    if (i < 0 || j < 0 || k < 0 || i >= countAt(l, 0) || j >= countAt(l, 1) || k >= countAt(l, 2)) return -2;
    for (; l >= 0; l--) {
      const v = tree.get(key(l, i, j, k));
      if (v !== undefined) return v;
      if (two[0]) i >>= 1; if (two[1]) j >>= 1; if (two[2]) k >>= 1;
    }
    return -2;
  };
  // Split where asked.
  for (let c = 0; c < L.length; c++) {
    for (;;) {
      const l = L[c];
      if (l >= maxLevel) break;
      let want = l < wallLevel && mixedBox(l, I[c], J[c], K[c], buffer);
      if (!want && thinLevels && l >= wallLevel && mixedBox(l, I[c], J[c], K[c], 0)) want = inPieces(l, I[c], J[c], K[c]);
      if (!want && opt.refine) { centre(l, I[c], J[c], K[c], P); want = opt.refine(P[0], P[1], P[2], sizeAt(l, 0), l); }
      if (!want) break;
      split(c);
    }
  }
  // 2:1 across faces.
  for (let changed = true; changed;) {
    changed = false;
    for (let c = 0; c < L.length; c++) {
      const l = L[c], q = [I[c], J[c], K[c]];
      for (let a = 0; a < 3; a++) {
        if (!two[a]) continue;
        for (let s = -1; s <= 1; s += 2) {
          q[a] += s;
          const m = leafAt(l, q[0], q[1], q[2]);
          q[a] -= s;
          if (m >= 0 && L[m] < l - 1) { split(m); changed = true; }
        }
      }
    }
  }
  const N = L.length;
  /** Fluid share of the line from `lo` over `len` along axis e through Q (Q[e] is overwritten); `lineMoment` = ∫ coordinate over the fluid part / len. */
  let lineMoment = 0;
  const Q = [0, 0, 0];
  const lineShare = (at: number[], e: number, lo: number, len: number) => {
    Q[0] = at[0]; Q[1] = at[1]; Q[2] = at[2];
    const f = opt.lines?.[e] ?? fluid!;
    const on = (t: number) => { Q[e] = lo + t * len; return f(Q[0], Q[1], Q[2]); };
    // samples at both ends too: a sliver thinner than half a step at an end of the line was lost without them
    // (and a row of such cells left a step in a wall that runs along the grid)
    const at_ = (i: number) => i <= 0 ? 0 : i > kS ? 1 : (i - 0.5) / kS;
    let sum = 0, mom = 0, from = 0, was = on(0);
    for (let i = 1; i <= kS + 2; i++) {
      const end = i === kS + 2, now = end ? was : on(at_(i));
      if (!end && now === was) continue;
      let t = 1;
      if (!end) {
        let x0 = at_(i - 1), x1 = at_(i);
        for (let b = 0; b < 12; b++) { const md = 0.5 * (x0 + x1); if (on(md) === was) x0 = md; else x1 = md; }
        t = 0.5 * (x0 + x1);
      }
      if (was) { sum += t - from; mom += (t - from) * (lo + 0.5 * (t + from) * len); }
      from = t; was = now;
    }
    lineMoment = mom;
    return sum;
  };
  // Fluid shares.
  const share = new Float64Array(N).fill(1), mixed = new Uint8Array(N), cen = new Float64Array(3 * N), X = new Float64Array(3 * N), S = new Float64Array(3 * N);
  for (let c = 0; c < N; c++) {
    centre(L[c], I[c], J[c], K[c], P);
    X[3 * c] = P[0]; X[3 * c + 1] = P[1]; X[3 * c + 2] = P[2];
    for (let a = 0; a < 3; a++) S[3 * c + a] = sizeAt(L[c], a);
    if (!fluid) continue;
    if (!mixedBox(L[c], I[c], J[c], K[c], 0)) { share[c] = fluid(X[3 * c], X[3 * c + 1], X[3 * c + 2]) ? 1 : 0; continue; }
    mixed[c] = 1;
    // lines along one direction, each crossing of the wall found by bisection: a smooth wall is measured to 1/k², not 1/k
    const e = two[2] ? 2 : two[1] ? 1 : 0, a1 = (e + 1) % 3, a2 = (e + 2) % 3, k1 = two[a1] ? kS : 1, k2 = two[a2] ? kS : 1;
    let s = 0, me = 0, m1 = 0, m2 = 0;
    for (let u = 0; u < k1; u++) for (let v = 0; v < k2; v++) {
      P[a1] = X[3 * c + a1] + ((u + 0.5) / k1 - 0.5) * S[3 * c + a1]; P[a2] = X[3 * c + a2] + ((v + 0.5) / k2 - 0.5) * S[3 * c + a2];
      const f = lineShare(P, e, X[3 * c + e] - 0.5 * S[3 * c + e], S[3 * c + e]);
      s += f; me += lineMoment; m1 += f * P[a1]; m2 += f * P[a2];
    }
    share[c] = s / (k1 * k2);
    if (share[c] > 1 - 1e-9) share[c] = 1;
    if (s) { cen[3 * c + e] = me / s; cen[3 * c + a1] = m1 / s; cen[3 * c + a2] = m2 / s; }
  }
  const blocked = new Uint8Array(N);
  // cells split for a thin wall (finer than the wall level) are left out under THIN_MIN_SHARE: a sheet of fluid much
  // thinner than them (a gap under a part on a board) made rows of slivers the solve ran away on
  for (let c = 0; c < N; c++) if (share[c] < MIN_SHARE || (thinLevels && L[c] > wallLevel0 && share[c] < THIN_MIN_SHARE)) blocked[c] = 1;
  // a cell still holding fluid of both sides of a thin wall at the last level is left out: it would join them
  let thinCut = 0;
  if (thinLevels || opt.thinClose) for (let c = 0; c < N; c++) if (mixed[c] && !blocked[c] && inPieces(L[c], I[c], J[c], K[c])) { blocked[c] = 1; thinCut++; }
  // A thin layer of cells under an opening (the opening's plane leaves them less than THIN_OPEN of their size)
  // has no unknowns either: fluid entering through such a layer never settled. Their pieces of the opening go
  // to the cells behind, as those of the cells above.
  if (fluid && opt.openings) for (const op of opt.openings) {
    const [nx, ny, nz] = op.n;
    for (let c = 0; c < N; c++) {
      if (!mixed[c] || blocked[c]) continue;
      const x0 = X[3 * c], y0 = X[3 * c + 1], z0 = X[3 * c + 2], h0 = S[3 * c], h1 = S[3 * c + 1], h2 = S[3 * c + 2];
      const dist = (x0 - op.o[0]) * nx + (y0 - op.o[1]) * ny + (z0 - op.o[2]) * nz;
      const reach = 0.5 * (Math.abs(nx) * h0 + Math.abs(ny) * h1 + Math.abs(nz) * h2);
      if (Math.abs(dist) > reach || reach - dist >= THIN_OPEN * 2 * reach) continue;
      // on the opening: fluid just inside the plane somewhere under the cell, none beyond
      const eps = 1e-3 * Math.min(h0, h1, h2);
      let on = false;
      for (let u = -3; u <= 3 && !on; u++) for (let v = -3; v <= 3 && !on; v++) for (let w = -3; w <= 3 && !on; w++) {
        const qx = x0 + 0.16 * u * h0, qy = y0 + 0.16 * v * h1, qz = z0 + 0.16 * w * h2;
        const dq = (qx - op.o[0]) * nx + (qy - op.o[1]) * ny + (qz - op.o[2]) * nz;
        const x = qx - dq * nx, y = qy - dq * ny, z = qz - dq * nz;
        if (op.within && !op.within(x, y, z)) continue;
        on = fluid(x - eps * nx, y - eps * ny, z - eps * nz) && !fluid(x + eps * nx, y + eps * ny, z + eps * nz);
      }
      if (on) blocked[c] = 1;
    }
  }
  // Faces (cells still numbered as leaves).
  const fo: number[] = [], fn: number[] = [], fa: number[] = [], fA: number[] = [];
  const bcell: number[] = [], bpatch: number[] = [], bA: number[] = [];
  /** Open share of the face of cell c (the smaller of the two) on side s of axis a. */
  const openShare = (c: number, m: number, a: number, s: number) => {
    if (!fluid || (!mixed[c] && (m < 0 || !mixed[m]))) return 1;
    const b1 = (a + 1) % 3, b2 = (a + 2) % 3, k1 = two[b1] ? kS : 1, k2 = two[b2] ? kS : 1;
    let hit = 0;
    P[a] = X[3 * c + a] + (s ? 0.5 : -0.5) * S[3 * c + a];
    // lines along one direction of the face, as the cells' shares
    const e = two[b2] ? b2 : b1, o = e === b2 ? b1 : b2, ko = e === b2 ? k1 : k2;
    if (!two[e]) { P[b1] = X[3 * c + b1]; P[b2] = X[3 * c + b2]; return fluid(P[0], P[1], P[2]) ? 1 : 0; }
    for (let u = 0; u < ko; u++) {
      P[o] = X[3 * c + o] + ((u + 0.5) / ko - 0.5) * S[3 * c + o];
      hit += lineShare(P, e, X[3 * c + e] - 0.5 * S[3 * c + e], S[3 * c + e]);
    }
    const sh = hit / ko;
    // an opening under a hundredth of the face carries nothing worth its stiffness
    return sh > 1 - 1e-9 ? 1 : sh < MIN_OPEN ? 0 : sh;
  };
  for (let c = 0; c < N; c++) {
    if (blocked[c]) continue;
    const l = L[c], q = [I[c], J[c], K[c]];
    for (let a = 0; a < 3; a++) {
      if (!two[a]) continue;
      const area = S[3 * c + (a + 1) % 3] * S[3 * c + (a + 2) % 3];
      for (let s = 0; s < 2; s++) {
        q[a] += s ? 1 : -1;
        const m = leafAt(l, q[0], q[1], q[2]);
        q[a] -= s ? 1 : -1;
        if (m === -1) continue; // finer cells there make these faces
        if (m === -2) {
          const sh = openShare(c, -1, a, s);
          if (sh > 0) { bcell.push(c); bpatch.push(2 * a + s); bA.push(area * sh); }
          continue;
        }
        if (blocked[m]) continue;
        if (L[m] === l && !s) continue; // made from the other side
        const sh = openShare(c, m, a, s);
        if (!(sh > 0)) continue;
        if (s) { fo.push(c); fn.push(m); } else { fo.push(m); fn.push(c); }
        fa.push(a); fA.push(area * sh);
      }
    }
  }
  // Faces on the openings: the part of each opening's plane inside a cut cell, by sampling the plane.
  const oCell: number[] = [], oIdx: number[] = [], oA: number[] = [], oX: number[] = [], oD: number[] = [];
  if (fluid && opt.openings) {
    const kp = 2 * kS;
    opt.openings.forEach((op, oi) => {
      const [nx, ny, nz] = op.n, t1 = Math.abs(nx) < 0.9 ? [0, -nz, ny] : [-nz, 0, nx];
      const l1 = Math.hypot(t1[0], t1[1], t1[2]);
      t1[0] /= l1; t1[1] /= l1; t1[2] /= l1;
      const t2 = [ny * t1[2] - nz * t1[1], nz * t1[0] - nx * t1[2], nx * t1[1] - ny * t1[0]];
      for (let c = 0; c < N; c++) {
        if (!mixed[c]) continue;
        const x0 = X[3 * c], y0 = X[3 * c + 1], z0 = X[3 * c + 2], h0 = S[3 * c], h1 = S[3 * c + 1], h2 = S[3 * c + 2];
        const dist = (x0 - op.o[0]) * nx + (y0 - op.o[1]) * ny + (z0 - op.o[2]) * nz;
        const reach = 0.5 * (Math.abs(nx) * h0 + Math.abs(ny) * h1 + Math.abs(nz) * h2);
        if (Math.abs(dist) > reach) continue;
        const r = 0.5 * Math.hypot(h0, h1, h2), eps = 1e-3 * Math.min(h0, h1, h2);
        const px = x0 - dist * nx, py = y0 - dist * ny, pz = z0 - dist * nz;
        // The plane's piece inside the cell's box, exactly (a square clipped by the box's six sides); the samples
        // only say what share of it is on the opening, so the sample grid's own step does not show in the area.
        let poly = [-r, -r, r, -r, r, r, -r, r];
        const hs = [h0, h1, h2], pc = [px - x0, py - y0, pz - z0];
        for (let q = 0; q < 3 && poly.length; q++) for (let sg = -1; sg <= 1; sg += 2) {
          // Keep sg · (pc + a t1 + b t2)_q ≤ h_q / 2.
          const f = (i: number) => 0.5 * hs[q] - sg * (pc[q] + poly[i] * t1[q] + poly[i + 1] * t2[q]);
          const next: number[] = [];
          for (let i = 0; i < poly.length; i += 2) {
            const j = (i + 2) % poly.length, fi = f(i), fj = f(j);
            if (fi >= 0) next.push(poly[i], poly[i + 1]);
            if ((fi >= 0) !== (fj >= 0)) { const w = fi / (fi - fj); next.push(poly[i] + w * (poly[j] - poly[i]), poly[i + 1] + w * (poly[j + 1] - poly[i + 1])); }
          }
          poly = next;
        }
        let piece = 0;
        for (let i = 0; i < poly.length; i += 2) { const j = (i + 2) % poly.length; piece += 0.5 * (poly[i] * poly[j + 1] - poly[j] * poly[i + 1]); }
        piece = Math.abs(piece);
        let hit = 0, inBox = 0, sx = 0, sy = 0, sz = 0;
        for (let u = 0; u < kp; u++) for (let v = 0; v < kp; v++) {
          const a = ((u + 0.5) / kp - 0.5) * 2 * r, b = ((v + 0.5) / kp - 0.5) * 2 * r;
          const x = px + a * t1[0] + b * t2[0], y = py + a * t1[1] + b * t2[1], z = pz + a * t1[2] + b * t2[2];
          if (Math.abs(x - x0) > 0.5 * h0 || Math.abs(y - y0) > 0.5 * h1 || Math.abs(z - z0) > 0.5 * h2) continue;
          inBox++;
          if (op.within && !op.within(x, y, z)) continue;
          if (!fluid(x - eps * nx, y - eps * ny, z - eps * nz) || fluid(x + eps * nx, y + eps * ny, z + eps * nz)) continue;
          hit++; sx += x; sy += y; sz += z;
        }
        if (!hit) continue;
        // A cell with too thin a slice of fluid on this side of the opening has no unknowns: its piece of the
        // opening goes to the cell behind it.
        let to = c, d = -dist;
        if (blocked[c]) {
          to = -1;
          const hm = Math.min(two[0] ? h0 : Infinity, two[1] ? h1 : Infinity, two[2] ? h2 : Infinity);
          for (let st = 1; st <= 3 && to < 0; st++) {
            const q = [sx / hit - st * 0.6 * hm * nx, sy / hit - st * 0.6 * hm * ny, sz / hit - st * 0.6 * hm * nz];
            const m = leafAt(L[c], two[0] ? Math.floor((q[0] - box.o[0]) / h0) : 0, two[1] ? Math.floor((q[1] - box.o[1]) / h1) : 0, two[2] ? Math.floor((q[2] - box.o[2]) / h2) : 0);
            if (m >= 0 && m !== c && !blocked[m]) to = m;
          }
          if (to < 0) continue;
          d = -((X[3 * to] - op.o[0]) * nx + (X[3 * to + 1] - op.o[1]) * ny + (X[3 * to + 2] - op.o[2]) * nz);
        }
        oCell.push(to); oIdx.push(oi); oA.push(piece * hit / inBox); oX.push(sx / hit, sy / hit, sz / hit); oD.push(d);
      }
    });
  }
  // The internal fluid region: what the openings reach through open faces.
  let leak: Float64Array | undefined, pockets = 0, pocketVolume = 0;
  const alone: number[] = [];
  if (opt.region || opt.outside) {
    const nbr: number[][] = [];
    for (let c = 0; c < N; c++) nbr.push([]);
    for (let f = 0; f < fo.length; f++) { nbr[fo[f]].push(fn[f]); nbr[fn[f]].push(fo[f]); }
    const onBox = new Uint8Array(N), from = new Int32Array(N).fill(-2), queue: number[] = [];
    for (const c of bcell) onBox[c] = 1;
    for (const c of opt.outside ? bcell : oCell) if (c >= 0 && !blocked[c] && from[c] === -2) { from[c] = -1; queue.push(c); }
    if (!opt.outside) for (const p of opt.seeds ?? []) for (let c = 0; c < N; c++) {
      if (blocked[c] || from[c] !== -2) continue;
      if (Math.abs(p[0] - X[3 * c]) <= S[3 * c] / 2 && Math.abs(p[1] - X[3 * c + 1]) <= S[3 * c + 1] / 2 && Math.abs(p[2] - X[3 * c + 2]) <= S[3 * c + 2] / 2) { from[c] = -1; queue.push(c); break; }
    }
    let out = -1;
    for (let q = 0; q < queue.length; q++) {
      const c = queue[q];
      if (onBox[c] && out < 0 && !opt.outside) out = c;
      for (const n of nbr[c]) if (from[n] === -2) { from[n] = c; queue.push(n); }
    }
    if (out >= 0) {
      const path: number[] = [];
      for (let c = out; c >= 0; c = from[c]) path.unshift(X[3 * c], X[3 * c + 1], X[3 * c + 2]);
      leak = Float64Array.from(path);
    }
    // Openings joined to no other: each opening's fluid flooded by itself, labelled.
    if (!opt.outside) {
      const label = new Int32Array(N).fill(-1), part: number[] = [];
      const no = oIdx.reduce((m, i) => Math.max(m, i + 1), 0);
      for (let i = 0; i < no; i++) part.push(-1);
      let parts = 0;
      for (let k = 0; k < oCell.length; k++) {
        const c0 = oCell[k], oi = oIdx[k];
        if (c0 < 0 || blocked[c0]) continue;
        if (label[c0] < 0) {
          const comp = [c0];
          label[c0] = parts;
          for (let q = 0; q < comp.length; q++) for (const n of nbr[comp[q]]) if (label[n] < 0 && from[n] !== -2) { label[n] = parts; comp.push(n); }
          parts++;
        }
        if (part[oi] < 0) part[oi] = label[c0];
      }
      for (let i = 0; i < no; i++) if (part[i] >= 0 && !part.some((v, j) => j !== i && v === part[i])) alone.push(i);
    }
    // What is left: the outside (reached from the box) and closed pockets.
    const seen = new Uint8Array(N);
    for (let c = 0; c < N; c++) if (!blocked[c] && from[c] === -2 && !seen[c]) {
      const comp = [c];
      let box = false, vol = 0;
      seen[c] = 1;
      for (let q = 0; q < comp.length; q++) {
        const e = comp[q];
        box ||= !!onBox[e]; vol += share[e] * S[3 * e] * S[3 * e + 1] * S[3 * e + 2];
        for (const n of nbr[e]) if (!seen[n] && from[n] === -2) { seen[n] = 1; comp.push(n); }
      }
      if (!box) { pockets++; pocketVolume += vol; }
    }
    for (let c = 0; c < N; c++) if (!blocked[c] && from[c] === -2) blocked[c] = 1;
    for (let f = 0; f < fo.length; f++) if (blocked[fo[f]] || blocked[fn[f]]) fo[f] = -1;
    for (let b = 0; b < bcell.length; b++) if (blocked[bcell[b]]) bcell[b] = -1;
  }
  // A cell no open face reaches is blocked too (and so on).
  for (;;) {
    const reach = new Uint8Array(N);
    for (let f = 0; f < fo.length; f++) if (fo[f] >= 0) { reach[fo[f]] = 1; reach[fn[f]] = 1; }
    for (let b = 0; b < bcell.length; b++) if (bcell[b] >= 0) reach[bcell[b]] = 1;
    for (const c of oCell) reach[c] = 1;
    let gone = 0;
    for (let c = 0; c < N; c++) if (!blocked[c] && !reach[c]) { blocked[c] = 1; gone++; }
    if (!gone) break;
    for (let f = 0; f < fo.length; f++) if (fo[f] >= 0 && (blocked[fo[f]] || blocked[fn[f]])) fo[f] = -1;
    for (let b = 0; b < bcell.length; b++) if (bcell[b] >= 0 && blocked[bcell[b]]) bcell[b] = -1;
  }
  // Number the fluid cells.
  const id = new Int32Array(N).fill(-1);
  let nc = 0;
  for (let c = 0; c < N; c++) if (!blocked[c]) id[c] = nc++;
  const m: FlowMesh = {
    box, two, nc,
    cx: new Float64Array(3 * nc), cs: new Float64Array(3 * nc), level: new Uint8Array(nc), ci: new Int32Array(3 * nc),
    vol: new Float64Array(nc), share: new Float64Array(nc),
    nf: 0, fo: new Int32Array(0), fn: new Int32Array(0), fa: new Uint8Array(0), fA: new Float64Array(0), fd: new Float64Array(0), fw: new Float64Array(0),
    fro: new Float64Array(0), frn: new Float64Array(0), fskew: new Uint8Array(0), skew: new Int32Array(0), skewAt: new Int32Array(0),
    nb: 0, bcell: new Int32Array(0), bpatch: new Int32Array(0), baxis: new Uint8Array(0), bsign: new Int8Array(0), bA: new Float64Array(0), bd: new Float64Array(0), bx: new Float64Array(0),
    bn: new Float64Array(0), bopp: new Uint8Array(0),
    wallA: new Float64Array(nc), wallN: new Float64Array(3 * nc), wallD: new Float64Array(nc), wallT: new Float64Array(nc), fluidC: new Float64Array(3 * nc), wallP: new Int32Array(nc).fill(-1), wallR: new Float64Array(3 * nc), wallH: new Float64Array(nc),
    hanging: false, ptr: new Int32Array(nc + 1), adj: new Int32Array(0), fso: new Int32Array(0), fsn: new Int32Array(0),
    agg: new Int32Array(nc), nagg: 0, index: new Map(),
  };
  for (const [k, v] of tree) m.index.set(k, v < 0 ? -1 : id[v] < 0 ? -3 : id[v]);
  const groups = new Map<number, number>();
  for (let c = 0; c < N; c++) {
    const n = id[c];
    if (n < 0) continue;
    for (let a = 0; a < 3; a++) { m.cx[3 * n + a] = X[3 * c + a]; m.cs[3 * n + a] = S[3 * c + a]; }
    for (let a = 0; a < 3; a++) m.fluidC[3 * n + a] = mixed[c] && share[c] > 0 ? cen[3 * c + a] : X[3 * c + a];
    m.level[n] = L[c]; m.ci[3 * n] = I[c]; m.ci[3 * n + 1] = J[c]; m.ci[3 * n + 2] = K[c];
    m.share[n] = share[c]; m.vol[n] = share[c] * S[3 * c] * S[3 * c + 1] * S[3 * c + 2];
    const pk = key(L[c] - 1, two[0] ? I[c] >> 1 : 0, two[1] ? J[c] >> 1 : 0, two[2] ? K[c] >> 1 : 0);
    let g = groups.get(pk);
    if (g === undefined) { g = groups.size; groups.set(pk, g); }
    m.agg[n] = g;
  }
  m.nagg = groups.size;
  // Internal faces.
  const keepF: number[] = [];
  for (let f = 0; f < fo.length; f++) if (fo[f] >= 0) keepF.push(f);
  const nf = m.nf = keepF.length;
  m.fo = new Int32Array(nf); m.fn = new Int32Array(nf); m.fa = new Uint8Array(nf); m.fA = new Float64Array(nf); m.fd = new Float64Array(nf); m.fw = new Float64Array(nf);
  m.fro = new Float64Array(3 * nf); m.frn = new Float64Array(3 * nf); m.fskew = new Uint8Array(nf);
  const wall = new Float64Array(3 * nc), side = new Float64Array(6 * nc); // area of internal faces per cell side
  const deg = new Int32Array(nc);
  keepF.forEach((f, t) => {
    const o = id[fo[f]], n = id[fn[f]], a = fa[f], small = m.cs[3 * o + a] <= m.cs[3 * n + a] ? o : n;
    m.fo[t] = o; m.fn[t] = n; m.fa[t] = a; m.fA[t] = fA[f];
    const dO = 0.5 * m.cs[3 * o + a], dN = 0.5 * m.cs[3 * n + a];
    m.fd[t] = dO + dN; m.fw[t] = dN / (dO + dN);
    for (let q = 0; q < 3; q++) {
      const xf = q === a ? m.cx[3 * o + a] + dO : m.cx[3 * small + q];
      m.fro[3 * t + q] = xf - m.cx[3 * o + q]; m.frn[3 * t + q] = xf - m.cx[3 * n + q];
      if (q !== a && (Math.abs(m.fro[3 * t + q]) > 1e-12 * m.cs[3 * o + q] || Math.abs(m.frn[3 * t + q]) > 1e-12 * m.cs[3 * n + q])) m.fskew[t] = 1;
    }
    if (m.fskew[t]) m.hanging = true;
    wall[3 * o + a] -= fA[f]; wall[3 * n + a] += fA[f];
    side[6 * o + 2 * a + 1] += fA[f]; side[6 * n + 2 * a] += fA[f];
    deg[o]++; deg[n]++;
  });
  {
    const lv = (t: number) => Math.max(m.level[m.fo[t]], m.level[m.fn[t]]), list: number[] = [];
    let top = 0;
    for (let t = 0; t < nf; t++) if (m.fskew[t]) { list.push(t); top = Math.max(top, lv(t)); }
    list.sort((x, y) => lv(x) - lv(y) || x - y);
    m.skew = Int32Array.from(list); m.skewAt = new Int32Array(top + 2);
    for (const t of list) m.skewAt[lv(t) + 1]++;
    for (let l = 0; l <= top; l++) m.skewAt[l + 1] += m.skewAt[l];
  }
  // Boundary faces.
  const keepB: number[] = [];
  for (let b = 0; b < bcell.length; b++) if (bcell[b] >= 0) keepB.push(b);
  const keepO: number[] = [];
  for (let i = 0; i < oCell.length; i++) if (id[oCell[i]] >= 0) keepO.push(i);
  const nbBox = keepB.length, nb = m.nb = nbBox + keepO.length;
  if (opt.region || opt.outside) { m.leak = leak; m.pockets = pockets; m.pocketVolume = pocketVolume; m.alone = alone; }
  m.bn = new Float64Array(3 * nb);
  m.bcell = new Int32Array(nb); m.bpatch = new Int32Array(nb); m.baxis = new Uint8Array(nb); m.bsign = new Int8Array(nb); m.bA = new Float64Array(nb); m.bd = new Float64Array(nb);
  m.bx = new Float64Array(3 * nb); m.bopp = new Uint8Array(nb);
  keepB.forEach((b, t) => {
    const c = id[bcell[b]], a = bpatch[b] >> 1, sg = bpatch[b] & 1 ? 1 : -1;
    m.bcell[t] = c; m.bpatch[t] = bpatch[b]; m.baxis[t] = a; m.bsign[t] = sg; m.bA[t] = bA[b]; m.bd[t] = 0.5 * m.cs[3 * c + a];
    for (let q = 0; q < 3; q++) m.bx[3 * t + q] = m.cx[3 * c + q] + (q === a ? sg * m.bd[t] : 0);
    m.bn[3 * t + a] = sg;
    wall[3 * c + a] -= sg * bA[b];
  });
  // Opening faces. What the open faces and the opening leave of a cell's closing vector is its wall; a rest far
  // smaller than the opening is the sampling's noise, not a wall.
  const openV = new Float64Array(3 * nc);
  keepO.forEach((i, j) => {
    const t = nbBox + j, c = id[oCell[i]], op = opt.openings![oIdx[i]];
    let hmin = Infinity;
    for (let a = 0; a < 3; a++) if (two[a]) hmin = Math.min(hmin, m.cs[3 * c + a]);
    m.bcell[t] = c; m.bpatch[t] = 6 + oIdx[i]; m.baxis[t] = 3; m.bA[t] = oA[i];
    // the distance to the opening is taken from the middle of the cell's fluid: the box's middle of a cell the
    // opening cuts in half lies on the plane, and a flow coming in there ran away
    let df = 0;
    for (let q = 0; q < 3; q++) df += (oX[3 * i + q] - m.fluidC[3 * c + q]) * op.n[q];
    m.bd[t] = Math.max(oD[i], Math.abs(df), 0.1 * hmin);
    for (let q = 0; q < 3; q++) { m.bx[3 * t + q] = oX[3 * i + q]; m.bn[3 * t + q] = op.n[q]; wall[3 * c + q] -= op.n[q] * oA[i]; openV[3 * c + q] += op.n[q] * oA[i]; }
  });
  for (let c = 0; c < nc; c++) {
    const o = Math.hypot(openV[3 * c], openV[3 * c + 1], openV[3 * c + 2]);
    if (o && Math.hypot(wall[3 * c], wall[3 * c + 1], wall[3 * c + 2]) < 0.15 * o) wall[3 * c] = wall[3 * c + 1] = wall[3 * c + 2] = 0;
  }
  for (let t = 0; t < nbBox; t++) {
    const c = m.bcell[t], a = m.baxis[t], full = m.cs[3 * c + (a + 1) % 3] * m.cs[3 * c + (a + 2) % 3];
    if (m.share[c] === 1 && side[6 * c + 2 * a + (m.bsign[t] > 0 ? 0 : 1)] > 0.99 * full) m.bopp[t] = 1;
  }
  // Links.
  for (let c = 0; c < nc; c++) m.ptr[c + 1] = m.ptr[c] + deg[c];
  m.adj = new Int32Array(m.ptr[nc]); m.fso = new Int32Array(nf); m.fsn = new Int32Array(nf);
  const fill = m.ptr.slice(0, nc);
  for (let t = 0; t < nf; t++) {
    const o = m.fo[t], n = m.fn[t];
    m.fso[t] = fill[o]; m.adj[fill[o]++] = n;
    m.fsn[t] = fill[n]; m.adj[fill[n]++] = o;
  }
  // Walls: the open faces' area vectors and the wall's add up to zero.
  if (fluid) {
    const back = new Int32Array(nc), probes: number[] = [];
    for (let c = 0; c < N; c++) if (id[c] >= 0) back[id[c]] = c;
    for (let n = 0; n < nc; n++) {
      const w0 = wall[3 * n], w1 = wall[3 * n + 1], w2 = wall[3 * n + 2], area = Math.hypot(w0, w1, w2);
      let least = Infinity, diag = 0, hmin = Infinity;
      for (let a = 0; a < 3; a++) {
        if (!two[a]) continue;
        least = Math.min(least, m.cs[3 * n + (a + 1) % 3] * m.cs[3 * n + (a + 2) % 3]);
        diag = Math.hypot(diag, m.cs[3 * n + a]); hmin = Math.min(hmin, m.cs[3 * n + a]);
      }
      if (area < 1e-9 * least) continue;
      const nx = w0 / area, ny = w1 / area, nz = w2 / area, c = back[n];
      m.wallA[n] = area; m.wallN[3 * n] = nx; m.wallN[3 * n + 1] = ny; m.wallN[3 * n + 2] = nz;
      // A point on the wall: from the fluid centroid along the normal into the solid, by bisection.
      const from = mixed[c] ? [cen[3 * c], cen[3 * c + 1], cen[3 * c + 2]] : [m.cx[3 * n], m.cx[3 * n + 1], m.cx[3 * n + 2]];
      let lo = 0, hi = 0;
      for (let s = 1; s <= 16; s++) { hi = s * diag / 8; if (!fluid(from[0] + nx * hi, from[1] + ny * hi, from[2] + nz * hi)) break; lo = hi; }
      for (let s = 0; s < 30; s++) {
        const md = 0.5 * (lo + hi);
        if (fluid(from[0] + nx * md, from[1] + ny * md, from[2] + nz * md)) lo = md; else hi = md;
      }
      // Measured from the cell centre (where the unknowns are), which came out closer than from the fluid centroid
      // (cylinder at Re 20: drag 1.4 % low against 2.2 % at 20 cells across).
      const t = 0.5 * (lo + hi);
      const d = (from[0] + nx * t - m.cx[3 * n]) * nx + (from[1] + ny * t - m.cx[3 * n + 1]) * ny + (from[2] + nz * t - m.cx[3 * n + 2]) * nz;
      m.wallD[n] = Math.max(d, 0.05 * hmin);
      // The law of the wall reads the cell's speed at the distance of its fluid's centroid: from the box centre a
      // sliver's distance is the clamp, and its friction came out half as much again.
      m.wallT[n] = Math.max(mixed[c] ? t : d, 0.05 * hmin);
      if (d < PROBE_NEAR * hmin) probes.push(n, from[0] + nx * t, from[1] + ny * t, from[2] + nz * t, hmin);
    }
    for (let i = 0; i < probes.length; i += 5) {
      const n = probes[i], h = PROBE_OFF * probes[i + 4];
      const x = probes[i + 1] - h * m.wallN[3 * n], y = probes[i + 2] - h * m.wallN[3 * n + 1], z = probes[i + 3] - h * m.wallN[3 * n + 2];
      const c = cellAt(m, x, y, z);
      if (c < 0 || c === n) continue;
      m.wallP[n] = c; m.wallH[n] = h;
      // a cut cell's own slope is off by about 1 / share (a tilted tube ran away on it): its value alone then
      if (m.share[c] < 1) continue;
      m.wallR[3 * n] = x - m.cx[3 * c]; m.wallR[3 * n + 1] = y - m.cx[3 * c + 1]; m.wallR[3 * n + 2] = z - m.cx[3 * c + 2];
    }
  }
  return m;
}

/** The fluid cell holding a point; −1 = none (outside the box or in a solid). */
/** Coordinate a of the wall inside cell c: the fluid's centroid moved along the wall normal by `wallT` (from the
 *  box centre with `wallD` the point lies inside the true surface when the centre is behind the wall). */
export function wallAt(m: FlowMesh, c: number, a: number): number {
  return m.fluidC[3 * c + a] + m.wallT[c] * m.wallN[3 * c + a];
}

export function cellAt(m: FlowMesh, x: number, y: number, z: number): number {
  const b = m.box, P = [x, y, z], q = [0, 0, 0];
  for (let a = 0; a < 3; a++) {
    if (!m.two[a]) continue;
    const s = Math.floor((P[a] - b.o[a]) / b.h[a]);
    if (s < 0 || s >= b.n[a]) return -1;
    q[a] = s;
  }
  for (let l = 0; l < 32; l++) {
    const v = m.index.get(key(l, q[0], q[1], q[2]));
    if (v === undefined) return -1;
    if (v !== -1) return v < 0 ? -1 : v;
    for (let a = 0; a < 3; a++) if (m.two[a]) q[a] = Math.min(Math.floor((P[a] - b.o[a]) / (b.h[a] / (2 << l))), (b.n[a] << (l + 1)) - 1);
  }
  return -1;
}
