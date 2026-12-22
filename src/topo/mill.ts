/**
 * A lightened shape a milling cutter can make: through pockets seen along one tool direction, their outlines made of
 * straight lines and tangent arcs, every inside corner at least as round as the cutter. Pure: grid and densities in,
 * closed loops in the plane square to the tool out.
 */
import type { VoxelGrid } from "./voxel";

/** Picture cells per grid cell along each side. */
export const MILL_SAMPLES = 4;
/** How far (cells) an outline may run from the cells' own staircase when it is made of straight pieces. */
export const MILL_EPS = 0.5;
/** Sigma (grid cells) of the blur that takes the one-cell staircase off slanted walls. */
export const MILL_BLUR = 0.75;
/** Material left around columns that are kept solid (supports, loads, kept holes), grid cells: a thinner wall bends between the members that reach it. */
export const MILL_WALL = 1;
/** Inside corner radius over the cutter's radius: a little more, so the cutter turns the corner without dwelling. */
export const MILL_CORNER = 1.1;
/** A round on an outside corner under this share of the corner radius is left sharp. */
const SHARP = 0.05;

export type P2 = [number, number];
export type MillSeg =
  | { t: "line"; a: P2; b: P2 }
  | { t: "arc"; a: P2; b: P2; c: P2; r: number; ccw: boolean };

export interface MillLoop {
  /** End of one piece = start of the next; the last ends where the first starts. The cut is on the left. */
  segs: MillSeg[];
  /** Area of the outline before rounding: above zero = a pocket, below = material left standing inside one. */
  area: number;
}

export interface MillResult {
  /** Model axes of the loops' two coordinates (the two axes other than the tool's, in rising order). */
  u: 0 | 1 | 2; v: 0 | 1 | 2;
  loops: MillLoop[];
  /** Density threshold used, the share of the part's cells kept at it, and the share asked for. */
  iso: number; share: number; target: number;
  /** Radius of every inside corner (model units). */
  corner: number;
  pockets: number;
  /** A support, load or kept hole would be cut off from the rest whatever the threshold: do not make this part. */
  apart: boolean;
}

export interface MillOptions {
  /** Tool axis (0 x, 1 y, 2 z). */
  along: 0 | 1 | 2;
  /** Cutter radius, model units. */
  radius: number;
  /** Share of the part's cells to keep (absent = what the densities hold). */
  target?: number;
}

const FAR = 1e20;

/** Squared distance (picture cells) from every cell to the nearest cell where `mask` equals `on`; `at` gets that cell. */
function distances(mask: Uint8Array, on: number, W: number, H: number, at?: Int32Array): Float64Array {
  const d = new Float64Array(W * H), n = Math.max(W, H);
  const f = new Float64Array(n), out = new Float64Array(n), arg = new Int32Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  const rows = at ? new Int32Array(W * H) : null;
  const line = (m: number) => {
    let k = 0;
    v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
    for (let q = 1; q < m; q++) {
      let s = 0;
      for (;;) {
        const p = v[k];
        s = (f[q] + q * q - (f[p] + p * p)) / (2 * q - 2 * p);
        if (s <= z[k] && k > 0) k--; else break;
      }
      if (s <= z[k]) { v[k] = q; z[k + 1] = Infinity; }
      else { k++; v[k] = q; z[k] = s; z[k + 1] = Infinity; }
    }
    k = 0;
    for (let q = 0; q < m; q++) {
      while (z[k + 1] < q) k++;
      const p = v[k];
      out[q] = (q - p) * (q - p) + f[p]; arg[q] = p;
    }
  };
  for (let x = 0; x < W; x++) {
    for (let y = 0; y < H; y++) f[y] = mask[y * W + x] === on ? 0 : FAR;
    line(H);
    for (let y = 0; y < H; y++) { d[y * W + x] = out[y]; if (rows) rows[y * W + x] = arg[y]; }
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) f[x] = d[y * W + x];
    line(W);
    for (let x = 0; x < W; x++) { d[y * W + x] = out[x]; if (at && rows) at[y * W + x] = rows[y * W + arg[x]] * W + arg[x]; }
  }
  return d;
}

/** Gaussian blur of `a` over the cells where `mask` is set (the others neither give nor take), in place. */
function blur(a: Float32Array, mask: Uint8Array, sigma: number, W: number, H: number): void {
  const n = Math.ceil(sigma * 3), k = new Float64Array(n + 1);
  for (let i = 0; i <= n; i++) k[i] = Math.exp((-i * i) / (2 * sigma * sigma));
  const s = new Float64Array(W * H), w = new Float64Array(W * H), s2 = new Float64Array(W * H), w2 = new Float64Array(W * H);
  for (let i = 0; i < a.length; i++) if (mask[i]) { s[i] = a[i]; w[i] = 1; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let p = 0, q = 0;
    for (let d = Math.max(-n, -x); d <= n && x + d < W; d++) { const j = y * W + x + d, c = k[d < 0 ? -d : d]; p += s[j] * c; q += w[j] * c; }
    s2[y * W + x] = p; w2[y * W + x] = q;
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (!mask[i]) continue;
    let p = 0, q = 0;
    for (let d = Math.max(-n, -y); d <= n && y + d < H; d++) { const j = i + d * W, c = k[d < 0 ? -d : d]; p += s2[j] * c; q += w2[j] * c; }
    if (q > 0) a[i] = p / q;
  }
}

/** The set (cells equal to `on`) without what a disc of radius `r` cannot reach inside it; the rest takes the other value. */
function opened(m: Uint8Array, on: 0 | 1, r: number, W: number, H: number): Uint8Array {
  const off = (1 - on) as 0 | 1, r2 = r * r;
  const d = distances(m, off, W, H), core = new Uint8Array(W * H);
  for (let i = 0; i < core.length; i++) core[i] = d[i] > r2 ? 1 : 0;
  const e = distances(core, 1, W, H), out = new Uint8Array(W * H);
  for (let i = 0; i < out.length; i++) out[i] = e[i] <= r2 ? on : off;
  return out;
}

/** Labels of the 4-connected pieces of the cells where `pick` holds; returns the count per label (label 0 = none). */
function pieces(pick: (i: number) => boolean, W: number, H: number, lab: Int32Array): number[] {
  const count = [0], stack: number[] = [];
  lab.fill(0);
  for (let s = 0; s < W * H; s++) {
    if (lab[s] || !pick(s)) continue;
    const id = count.length;
    count.push(0); lab[s] = id; stack.push(s);
    while (stack.length) {
      const i = stack.pop()!, x = i % W;
      count[id]++;
      if (x > 0 && !lab[i - 1] && pick(i - 1)) { lab[i - 1] = id; stack.push(i - 1); }
      if (x < W - 1 && !lab[i + 1] && pick(i + 1)) { lab[i + 1] = id; stack.push(i + 1); }
      if (i >= W && !lab[i - W] && pick(i - W)) { lab[i - W] = id; stack.push(i - W); }
      if (i < W * (H - 1) && !lab[i + W] && pick(i + W)) { lab[i + W] = id; stack.push(i + W); }
    }
  }
  return count;
}

/** Closed outlines between cut (0) and material (1) cells, the cut on the left, as corner points in picture cells. */
function outlines(B: Uint8Array, W: number, H: number): P2[][] {
  const V = W + 1, o1 = new Int32Array(V * (H + 1)).fill(-1), o2 = new Int32Array(V * (H + 1)).fill(-1);
  const add = (a: number, b: number) => { if (o1[a] < 0) o1[a] = b; else o2[a] = b; };
  const mat = (x: number, y: number) => x < 0 || y < 0 || x >= W || y >= H || B[y * W + x] === 1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (B[y * W + x]) continue;
    if (mat(x, y - 1)) add(y * V + x, y * V + x + 1);
    if (mat(x + 1, y)) add(y * V + x + 1, (y + 1) * V + x + 1);
    if (mat(x, y + 1)) add((y + 1) * V + x + 1, (y + 1) * V + x);
    if (mat(x - 1, y)) add((y + 1) * V + x, y * V + x);
  }
  const loops: P2[][] = [];
  for (let s = 0; s < o1.length; s++) {
    while (o1[s] >= 0) {
      const pts: P2[] = [];
      let a = s;
      for (let guard = 0; guard < 4 * W * H; guard++) {
        pts.push([a % V, Math.floor(a / V)]);
        let b = o1[a];
        if (b < 0) break;
        o1[a] = o2[a]; o2[a] = -1;
        a = b;
        if (a === s) break;
      }
      if (pts.length >= 4) loops.push(pts);
    }
  }
  return loops;
}

/** A closed outline with fewer points, none of the dropped ones farther than `eps` from it. */
function simplify(p: P2[], eps: number): P2[] {
  const n = p.length;
  let far = 0, best = -1;
  for (let i = 1; i < n; i++) { const d = (p[i][0] - p[0][0]) ** 2 + (p[i][1] - p[0][1]) ** 2; if (d > best) { best = d; far = i; } }
  const keep = new Uint8Array(n + 1), q = (i: number) => p[i % n];
  keep[0] = keep[far] = keep[n] = 1;
  const stack: [number, number][] = [[0, far], [far, n]];
  while (stack.length) {
    const [a, b] = stack.pop()!, A = q(a), Bp = q(b), dx = Bp[0] - A[0], dy = Bp[1] - A[1], L = Math.hypot(dx, dy) || 1;
    let worst = 0, at = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((q(i)[0] - A[0]) * dy - (q(i)[1] - A[1]) * dx) / L;
      if (d > worst) { worst = d; at = i; }
    }
    if (at >= 0 && worst > eps) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  const out: P2[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(p[i]);
  return out;
}

const areaOf = (p: P2[]) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };

/**
 * The outline with its corners rounded: left turns (inside corners of the material) by `rf` exactly, right turns by
 * `rf` or what fits. Where two inside corners sit closer than their rounds need, the short side between them goes
 * (their neighbours are run on until they meet), or the corner that changes the outline least. Null = nothing left.
 */
export function rounded(src: P2[], rf: number): MillSeg[] | null {
  let p = src.map(q => [q[0], q[1]] as P2);
  for (let pass = 0; pass < 8 * src.length + 16; pass++) {
    const n = p.length;
    if (n < 3) return null;
    const din: P2[] = [], len: number[] = [], th: number[] = [], t: number[] = [];
    for (let i = 0; i < n; i++) {
      const a = p[(i + n - 1) % n], b = p[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      din.push(L > 0 ? [(b[0] - a[0]) / L, (b[1] - a[1]) / L] : [0, 0]);
      len.push(L);
    }
    let drop = -1;
    for (let i = 0; i < n; i++) {
      const a = din[i], b = din[(i + 1) % n];
      if (!len[i]) { drop = i; break; }
      th.push(Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]));
      if (Math.abs(th[i]) > 2.97 || Math.abs(th[i]) < 0.01) { drop = i; break; }
      t.push(rf * Math.tan(Math.abs(th[i]) / 2));
    }
    if (drop >= 0) { p.splice(drop, 1); continue; }
    const cost = (i: number) => { const a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n]; return Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])); };
    // the side i runs from point i to point j = i + 1, its length is len[j]
    let worst = 0, we = -1;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, need = (th[i] > 0 ? t[i] : 0) + (th[j] > 0 ? t[j] : 0), over = need - len[j];
      if (over > 1e-9 * rf && over > worst) { worst = over; we = i; }
    }
    if (we >= 0) {
      const i = we, j = (i + 1) % n;
      if (th[i] > 0 && th[j] > 0 && th[i] + th[j] < 2.6 && n > 3) {
        const a = p[i], d = din[i], b = p[j], e = din[(j + 1) % n], den = d[0] * e[1] - d[1] * e[0];
        const s = ((b[0] - a[0]) * e[1] - (b[1] - a[1]) * e[0]) / den;
        const x: P2 = [a[0] + d[0] * s, a[1] + d[1] * s];
        if (s > 0 && (x[0] - b[0]) * e[0] + (x[1] - b[1]) * e[1] < 0) {
          p[i] = x; p.splice(j, 1);
          continue;
        }
      }
      p.splice(cost(i) <= cost(j) ? i : j, 1);
      continue;
    }
    // outside corners take what the inside ones leave
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, L = len[j];
      if (t[i] + t[j] <= L) continue;
      if (th[i] > 0) t[j] = Math.max(0, L - t[i]);
      else if (th[j] > 0) t[i] = Math.max(0, L - t[j]);
      else { const k = L / (t[i] + t[j]); t[i] *= k; t[j] *= k; }
    }
    for (let i = n - 1; i >= 0; i--) {
      const j = (i + 1) % n, L = len[j];
      if (t[i] + t[j] <= L * (1 + 1e-12)) continue;
      if (th[i] <= 0) t[i] = Math.max(0, L - t[j]); else if (th[j] <= 0) t[j] = Math.max(0, L - t[i]);
    }
    const segs: MillSeg[] = [];
    let first: P2 | null = null, last: P2 | null = null;
    const lineTo = (b: P2) => {
      if (last && Math.hypot(b[0] - last[0], b[1] - last[1]) > 1e-7 * rf) { segs.push({ t: "line", a: last, b }); last = b; }
      else if (!last) { first = last = b; }
    };
    for (let i = 0; i < n; i++) {
      const b = p[i], d = din[i], e = din[(i + 1) % n], left = th[i] > 0, tan = Math.tan(Math.abs(th[i]) / 2);
      const r = t[i] / tan;
      if (r < SHARP * rf) { lineTo(b); continue; }
      const A: P2 = [b[0] - d[0] * t[i], b[1] - d[1] * t[i]], E: P2 = [b[0] + e[0] * t[i], b[1] + e[1] * t[i]];
      lineTo(A);
      const s = left ? 1 : -1, c: P2 = [last![0] - d[1] * r * s, last![1] + d[0] * r * s];
      segs.push({ t: "arc", a: last!, b: E, c, r, ccw: left });
      last = E;
    }
    if (!segs.length || !first || !last) return null;
    const f = first as P2, l = last as P2;
    if (Math.hypot(f[0] - l[0], f[1] - l[1]) > 1e-7 * rf) segs.push({ t: "line", a: l, b: f });
    else { const s0 = segs[0]; s0.a = l; }
    return segs;
  }
  return null;
}

/**
 * Through pockets for a cutter of radius `o.radius` coming in along `o.along`, from the densities of a run whose
 * answer is the same along that axis. The pockets may run out past the part's own outline (the cut is through
 * anyway); material left in separate pieces is cut away, only the largest stays.
 */
export function millPockets(g: VoxelGrid, x: ArrayLike<number>, kind: ArrayLike<number>, o: MillOptions): MillResult {
  const dims = [g.nx, g.ny, g.nz], u = (o.along === 0 ? 1 : 0) as 0 | 1 | 2, v = (o.along === 2 ? 1 : 2) as 0 | 1 | 2;
  const U = dims[u], Vn = dims[v], N = dims[o.along], S = MILL_SAMPLES, h = g.h;
  const step = [1, g.nx, g.nx * g.ny];
  // one value per column of cells along the tool
  const val = new Float64Array(U * Vn), cnt = new Float64Array(U * Vn), solidCol = new Uint8Array(U * Vn);
  let live = 0, sum = 0;
  for (let b = 0; b < Vn; b++) for (let a = 0; a < U; a++) {
    let s = 0, c = 0, solid = false;
    for (let k = 0; k < N; k++) {
      const e = a * step[u] + b * step[v] + k * step[o.along];
      if (!kind[e]) continue;
      c++;
      if (kind[e] === 2) { solid = true; s += 1; } else s += x[e];
    }
    cnt[b * U + a] = c; val[b * U + a] = solid ? 1 : c ? s / c : 0; solidCol[b * U + a] = solid ? 1 : 0;
    live += c; sum += s;
  }
  const target = o.target ?? (live ? sum / live : 1);
  const corner = o.radius * MILL_CORNER, eps = MILL_EPS * S;
  const rho = (corner / h) * S + eps + 1.5;
  const reach = Math.ceil(rho / S) + 3, P = reach + 2, W = (U + 2 * P) * S, H = (Vn + 2 * P) * S;
  const part = new Uint8Array(W * H), dens = new Float32Array(W * H), wt = new Float32Array(W * H);
  const at = (a: number, b: number) => (a < 0 || b < 0 || a >= U || b >= Vn || !cnt[b * U + a] ? -1 : b * U + a);
  for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) {
    const fa = (xx + 0.5) / S - P, fb = (y + 0.5) / S - P, own = at(Math.floor(fa), Math.floor(fb));
    if (own < 0) continue;
    const i = y * W + xx;
    part[i] = 1; wt[i] = cnt[own];
    const a0 = Math.floor(fa - 0.5), b0 = Math.floor(fb - 0.5), ta = fa - 0.5 - a0, tb = fb - 0.5 - b0;
    let s = 0, w = 0;
    for (let q = 0; q < 4; q++) {
      const c = at(a0 + (q & 1), b0 + (q >> 1)), k = (q & 1 ? ta : 1 - ta) * (q >> 1 ? tb : 1 - tb);
      if (c >= 0) { s += val[c] * k; w += k; }
    }
    dens[i] = val[own] >= 1 ? 1 : w > 0 ? s / w : val[own];
  }
  // kept columns and a wall around them stay whatever the threshold is
  const hold = new Uint8Array(W * H);
  let held = 0;
  for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) {
    const own = at(Math.floor((xx + 0.5) / S - P), Math.floor((y + 0.5) / S - P));
    if (own >= 0 && val[own] >= 1 && solidCol[own]) { hold[y * W + xx] = 1; held++; }
  }
  if (held) {
    const dh = distances(hold, 1, W, H), r2 = (MILL_WALL * S) ** 2;
    for (let i = 0; i < hold.length; i++) hold[i] = part[i] && dh[i] <= r2 ? 1 : 0;
  }
  blur(dens, part, MILL_BLUR * S, W, H);
  const near = new Int32Array(W * H), dPart = distances(part, 1, W, H, near), lim = (reach * S) ** 2;
  const lab = new Int32Array(W * H);
  let total = 0;
  for (let i = 0; i < W * H; i++) total += wt[i];
  const beyond = (B: Uint8Array) => { for (let i = 0; i < B.length; i++) if (!part[i]) B[i] = dPart[i] > lim ? 1 : B[near[i]]; };
  // a kept column that ends up outside the piece that stays: the supports or loads would be cut off
  let lost = false;
  const shape = (iso: number): Uint8Array => {
    let B = new Uint8Array(W * H);
    for (let i = 0; i < B.length; i++) B[i] = part[i] && (hold[i] || dens[i] >= iso) ? 1 : 0;
    beyond(B);
    // thin members stay: only the cut is shaped by the cutter, which adds material
    B = opened(B, 0, rho, W, H);
    // the largest piece of material stays
    const n = pieces(i => part[i] === 1 && B[i] === 1, W, H, lab);
    if (n.length > 2) {
      let big = 1;
      for (let k = 2; k < n.length; k++) if (n[k] > n[big]) big = k;
      for (let i = 0; i < B.length; i++) if (part[i] && B[i] && lab[i] !== big) B[i] = 0;
      beyond(B);
      B = opened(B, 0, rho, W, H);
    }
    lost = false;
    for (let i = 0; i < B.length; i++) if (hold[i] && !B[i]) { lost = true; break; }
    // cuts that take next to nothing off the part are not made
    const m = pieces(i => B[i] === 0, W, H, lab), inPart = new Float64Array(m.length);
    for (let i = 0; i < B.length; i++) if (!B[i] && part[i]) inPart[lab[i]]++;
    const least = (Math.PI * rho * rho) / 2;
    for (let i = 0; i < B.length; i++) if (!B[i] && inPart[lab[i]] < least) B[i] = 1;
    // cells touching only by a corner would make outlines that touch
    for (let pass = 0, again = true; again && pass < 10; pass++) {
      again = false;
      for (let y = 0; y < H - 1; y++) for (let xx = 0; xx < W - 1; xx++) {
        const i = y * W + xx, a = B[i], b = B[i + 1], c = B[i + W], d = B[i + W + 1];
        if (a === d && b === c && a !== b) { B[i] = B[i + 1] = B[i + W] = B[i + W + 1] = 1; again = true; }
      }
    }
    return B;
  };
  const shareOf = (B: Uint8Array) => { let s = 0; for (let i = 0; i < B.length; i++) if (B[i] && part[i]) s += wt[i]; return total ? s / total : 1; };
  // pockets = pieces of cut that reach into the part: when one fewer is left, a member between two of them broke
  const pocketsOf = (B: Uint8Array) => {
    const m = pieces(i => B[i] === 0, W, H, lab), inPart = new Uint8Array(m.length);
    for (let i = 0; i < B.length; i++) if (!B[i] && part[i]) inPart[lab[i]] = 1;
    let n = 0;
    for (let k = 1; k < m.length; k++) n += inPart[k];
    return n;
  };
  // the threshold at which the result as it is, before any cutter, holds the share asked for: its members are whole
  const plain = (iso: number) => { let s = 0; for (let i = 0; i < part.length; i++) if (part[i] && (hold[i] || dens[i] >= iso)) s += wt[i]; return total ? s / total : 1; };
  let p0 = 0.05, p1 = 0.95;
  for (let it = 0; it < 14; it++) { const m = (p0 + p1) / 2; if (plain(m) > target) p0 = m; else p1 = m; }
  const iso0 = (p0 + p1) / 2;
  let B = shape(iso0), iso = iso0;
  const whole = pocketsOf(B), lost0 = lost;
  // the openings of the result as it is, before any cutter: a pocket that takes in two of them has cut a member through
  const open0 = new Int32Array(W * H);
  {
    const P = new Uint8Array(W * H);
    for (let i = 0; i < P.length; i++) P[i] = part[i] && (hold[i] || dens[i] >= iso0) ? 1 : 0;
    beyond(P);
    pieces(i => P[i] === 0, W, H, open0);
    for (let i = 0; i < P.length; i++) if (P[i]) open0[i] = 0;
  }
  const merges = (b: Uint8Array) => {
    const m = pieces(i => b[i] === 0, W, H, lab), first = new Int32Array(m.length);
    for (let i = 0; i < b.length; i++) {
      if (b[i] || !open0[i]) continue;
      const k = lab[i];
      if (!first[k]) first[k] = open0[i];
      else if (first[k] !== open0[i]) return true;
    }
    return false;
  };
  if (shareOf(B) < target || lost0) {
    // too little left, or an end cut off: keep more
    let lo = 0.05, hi = iso0;
    if (shareOf(shape(lo)) > target || lost0) {
      for (let it = 0; it < 12; it++) {
        const m = (lo + hi) / 2, b = shape(m);
        if (!lost && shareOf(b) >= target) lo = m; else hi = m;
      }
    }
    iso = lo; B = shape(lo);
  } else {
    // rounding the corners left more than asked: cut more, as long as no member between two pockets goes
    let lo = iso0, hi = 0.95;
    for (let it = 0; it < 12; it++) {
      const m = (lo + hi) / 2, b = shape(m);
      if (!lost && shareOf(b) >= target && pocketsOf(b) >= whole && !merges(b)) lo = m; else hi = m;
    }
    iso = lo; B = shape(lo);
  }
  iso = Math.round(iso * 1000) / 1000;
  const apart = lost;
  const loops: MillLoop[] = [], rf = (corner / h) * S;
  const model = (q: P2): P2 => [g.o[u] + (q[0] / S - P) * h, g.o[v] + (q[1] / S - P) * h];
  for (const raw of outlines(B, W, H)) {
    const poly = simplify(raw, eps), segs = rounded(poly, rf);
    if (!segs) continue;
    const memo = new Map<P2, P2>(), mm = (q: P2) => { let r = memo.get(q); if (!r) memo.set(q, r = model(q)); return r; };
    loops.push({
      area: areaOf(poly) * (h / S) ** 2,
      segs: segs.map(s => (s.t === "line" ? { t: "line", a: mm(s.a), b: mm(s.b) } : { t: "arc", a: mm(s.a), b: mm(s.b), c: model(s.c), r: (s.r / S) * h, ccw: s.ccw })),
    });
  }
  return { u, v, loops, iso, share: shareOf(B), target, corner, pockets: loops.filter(l => l.area > 0).length, apart };
}

/**
 * Share of the part's cells left once every axis' pockets are cut (cell centres against the outlines; arcs as
 * eight chords): what a part milled from several sides keeps, before it is built.
 */
export function millShare(g: VoxelGrid, kind: ArrayLike<number>, mills: MillResult[]): number {
  const polys = mills.map(m => m.loops.map(l => {
    const pts: P2[] = [];
    for (const sg of l.segs) {
      pts.push(sg.a);
      if (sg.t !== "arc") continue;
      const a0 = Math.atan2(sg.a[1] - sg.c[1], sg.a[0] - sg.c[0]);
      let d = Math.atan2(sg.b[1] - sg.c[1], sg.b[0] - sg.c[0]) - a0;
      if (sg.ccw) { while (d <= 0) d += 2 * Math.PI; } else while (d >= 0) d -= 2 * Math.PI;
      for (let k = 1; k < 8; k++) pts.push([sg.c[0] + sg.r * Math.cos(a0 + d * k / 8), sg.c[1] + sg.r * Math.sin(a0 + d * k / 8)]);
    }
    return pts;
  }));
  const cut = (q: number, x: number, y: number) => {
    let odd = false;
    for (const p of polys[q]) for (let i = 0, j = p.length - 1; i < p.length; j = i++)
      if ((p[i][1] > y) !== (p[j][1] > y) && x < p[i][0] + (y - p[i][1]) * (p[j][0] - p[i][0]) / (p[j][1] - p[i][1])) odd = !odd;
    return odd;
  };
  let live = 0, left = 0;
  for (let k = 0; k < g.nz; k++) for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
    const e = i + g.nx * (j + g.ny * k);
    if (!kind[e]) continue;
    live++;
    const c = [g.o[0] + (i + 0.5) * g.h, g.o[1] + (j + 0.5) * g.h, g.o[2] + (k + 0.5) * g.h];
    if (!mills.some((m, q) => cut(q, c[m.u], c[m.v]))) left++;
  }
  return live ? left / live : 1;
}
