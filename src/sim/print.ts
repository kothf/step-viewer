// 3D printed parts (FRS-structural 8.4, FR-PRT-001..005): an FDM print is a solid skin (perimeters along the walls,
// solid layers under up- and down-facing faces) around a sparse infill lattice. The study keeps the part's geometry
// and one material; this module says, point by point, whether a place is skin or core and what the core's
// stiffness, density and strength are (Gibson–Ashby scaling of the infill's relative density). Pure TS: the
// solver's worker, the unit tests and the UI's preview share it.

/** Infill patterns offered (the slicer's names). */
export type InfillPattern = "gyroid" | "cubic" | "grid" | "rectilinear" | "triangles" | "honeycomb" | "lightning";
export const PATTERNS: InfillPattern[] = ["gyroid", "cubic", "grid", "rectilinear", "triangles", "honeycomb", "lightning"];

/**
 * Core stiffness E_core / E = C ρᵉ and strength σ_core / σ = Cs ρ^es per pattern, ρ = the infill share (FR-PRT-004).
 * Isotropic estimates, the mean over the three directions: wall lattices that stand along the print direction
 * (grid, triangles, honeycomb) carry ρ along it but bend across it; gyroid and cubic sit between stretching (e = 1)
 * and bending (e = 2) lattices, as measured on printed gyroids (e ≈ 1.6..2.2); lightning infill only holds up the
 * top skin and is counted as nearly empty.
 */
export const PATTERN_LAWS: Record<InfillPattern, { C: number; e: number; Cs: number; es: number }> = {
  gyroid: { C: 1, e: 1.8, Cs: 0.6, es: 1.5 },
  cubic: { C: 0.6, e: 1.5, Cs: 0.5, es: 1.4 },
  grid: { C: 0.5, e: 1.3, Cs: 0.4, es: 1.3 },
  rectilinear: { C: 0.35, e: 1.6, Cs: 0.3, es: 1.5 },
  triangles: { C: 0.5, e: 1.3, Cs: 0.4, es: 1.3 },
  honeycomb: { C: 0.4, e: 1.5, Cs: 0.35, es: 1.5 },
  lightning: { C: 0.05, e: 2, Cs: 0.03, es: 2 },
};

export interface PrintSettings {
  /** Infill, % (0..100). */
  infill: number;
  pattern: InfillPattern;
  /** Perimeters (walls) and the extrusion width, mm. */
  perimeters: number;
  width: number;
  /** Solid thickness under up-facing (top) and above down-facing (bottom) faces, mm. */
  top: number;
  bottom: number;
  /** Which way is up on the bed, a unit vector in part axes. */
  up: [number, number, number];
  /** The face lying on the bed, when the direction came from one (its name). */
  bed?: string;
  /** Layer bond strength, MPa; absent = the material's `sz`, else half its yield (else tensile) strength. */
  bond?: number;
}

/** The slicer's usual profile at 0.2 mm layers (FR-PRT-002); `up` is replaced by the bed-face guess. */
export const PRINT_DEFAULTS: PrintSettings = { infill: 15, pattern: "gyroid", perimeters: 2, width: 0.45, top: 0.7, bottom: 0.5, up: [0, 0, 1] };
/** A material without a layer bond strength takes this share of its yield (else tensile) strength. */
export const BOND_SHARE = 0.5;

/** Relative density of the core, 0..1. */
export const coreDensity = (s: Pick<PrintSettings, "infill">) => Math.min(1, Math.max(0, s.infill / 100));
/** Core stiffness as a share of the material's: 1 at 100 % (solid), C ρᵉ below, never quite zero (the solver needs some stiffness everywhere). */
export function coreStiffness(s: Pick<PrintSettings, "infill" | "pattern">): number {
  const r = coreDensity(s);
  if (r >= 0.995) return 1;
  const L = PATTERN_LAWS[s.pattern] ?? PATTERN_LAWS.gyroid;
  return Math.max(1e-4, Math.min(1, L.C * r ** L.e));
}
/** Core strength as a share of the material's. */
export function coreStrength(s: Pick<PrintSettings, "infill" | "pattern">): number {
  const r = coreDensity(s);
  if (r >= 0.995) return 1;
  const L = PATTERN_LAWS[s.pattern] ?? PATTERN_LAWS.gyroid;
  return Math.max(0, Math.min(1, L.Cs * r ** L.es));
}
/** Skin thickness across the print direction (the walls), mm. */
export const wallThickness = (s: Pick<PrintSettings, "perimeters" | "width">) => Math.max(0, s.perimeters) * Math.max(0, s.width);
/** The layer bond strength used, MPa, and whether it is an estimate. */
export function bondStrength(s: Pick<PrintSettings, "bond">, mat: { sz?: number | null; sy?: number | null; su?: number | null }): { v: number; estimate: boolean } {
  if (s.bond && s.bond > 0) return { v: s.bond, estimate: false };
  if (mat.sz && mat.sz > 0) return { v: mat.sz, estimate: false };
  const base = mat.sy || mat.su || 0;
  return { v: base * BOND_SHARE, estimate: true };
}

/** A checked, complete settings object (anything missing or out of range takes the default). */
export function cleanPrint(x: Partial<PrintSettings> | undefined): PrintSettings {
  const d = PRINT_DEFAULTS, o = x ?? {};
  const num = (v: unknown, dv: number, lo: number, hi: number) => (typeof v === "number" && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : dv);
  let up = Array.isArray(o.up) && o.up.length === 3 && o.up.every(v => typeof v === "number" && isFinite(v)) ? (o.up.slice() as [number, number, number]) : d.up.slice() as [number, number, number];
  const n = Math.hypot(up[0], up[1], up[2]);
  up = n > 1e-9 ? [up[0] / n, up[1] / n, up[2] / n] : [0, 0, 1];
  return {
    infill: num(o.infill, d.infill, 0, 100),
    pattern: PATTERNS.includes(o.pattern as InfillPattern) ? (o.pattern as InfillPattern) : d.pattern,
    perimeters: Math.round(num(o.perimeters, d.perimeters, 0, 50)),
    width: num(o.width, d.width, 0.05, 5),
    top: num(o.top, d.top, 0, 50),
    bottom: num(o.bottom, d.bottom, 0, 50),
    up,
    ...(typeof o.bed === "string" && o.bed ? { bed: o.bed } : {}),
    ...(typeof o.bond === "number" && o.bond > 0 ? { bond: o.bond } : {}),
  };
}

// ---------------------------------------------------------------- skin test

/**
 * Triangles in a space stretched along `up` by `s` (p' = p + (s − 1)(p·up) up), in a bounding volume tree, for
 * "is a surface point within r of p, on the side `side` along up" queries that stop at the first one found.
 */
class Stretched {
  private t: Float64Array;
  private box: Float64Array;
  private kid: Int32Array; // per node: left child, or −(first triangle + 1) for a leaf
  private cnt: Int32Array;
  private rt: Int32Array; // per inner node: right child
  private nodes = 0;
  constructor(tris: ArrayLike<number>, readonly up: number[], readonly s: number) {
    const n = tris.length / 9, t = new Float64Array(tris.length);
    for (let i = 0; i < tris.length; i += 3) {
      const x = tris[i], y = tris[i + 1], z = tris[i + 2], d = (s - 1) * (x * up[0] + y * up[1] + z * up[2]);
      t[i] = x + d * up[0]; t[i + 1] = y + d * up[1]; t[i + 2] = z + d * up[2];
    }
    const idx = new Int32Array(n), cen = new Float64Array(3 * n);
    for (let i = 0; i < n; i++) {
      idx[i] = i;
      for (let a = 0; a < 3; a++) cen[3 * i + a] = (t[9 * i + a] + t[9 * i + 3 + a] + t[9 * i + 6 + a]) / 3;
    }
    const max = Math.max(1, 2 * n);
    this.box = new Float64Array(6 * max); this.kid = new Int32Array(max); this.cnt = new Int32Array(max); this.rt = new Int32Array(max);
    const build = (lo: number, hi: number): number => {
      const node = this.nodes++, b = this.box, o = 6 * node;
      b[o] = b[o + 1] = b[o + 2] = Infinity; b[o + 3] = b[o + 4] = b[o + 5] = -Infinity;
      for (let i = lo; i < hi; i++) for (let v = 0; v < 3; v++) for (let a = 0; a < 3; a++) {
        const x = t[9 * idx[i] + 3 * v + a];
        if (x < b[o + a]) b[o + a] = x;
        if (x > b[o + 3 + a]) b[o + 3 + a] = x;
      }
      if (hi - lo <= 6) { this.kid[node] = -(lo + 1); this.cnt[node] = hi - lo; return node; }
      let ax = 0, w = -1;
      for (let a = 0; a < 3; a++) if (b[o + 3 + a] - b[o + a] > w) { w = b[o + 3 + a] - b[o + a]; ax = a; }
      const mid = (lo + hi) >> 1;
      // median split on the widest axis by centre (a partial sort)
      const sub = Array.from(idx.subarray(lo, hi)).sort((p, q) => cen[3 * p + ax] - cen[3 * q + ax]);
      idx.set(sub, lo);
      const l = build(lo, mid);
      const r = build(mid, hi);
      this.kid[node] = l; this.rt[node] = r;
      return node;
    };
    if (n) build(0, n);
    // triangles in leaf order
    const tt = new Float64Array(9 * n);
    for (let i = 0; i < n; i++) tt.set(t.subarray(9 * idx[i], 9 * idx[i] + 9), 9 * i);
    this.t = tt;
  }
  /** p in the stretched space. */
  map(x: number, y: number, z: number, out: number[]) {
    const u = this.up, d = (this.s - 1) * (x * u[0] + y * u[1] + z * u[2]);
    out[0] = x + d * u[0]; out[1] = y + d * u[1]; out[2] = z + d * u[2];
  }
  private stack = new Int32Array(256);
  private c = [0, 0, 0];
  /** Some surface point within r of p (stretched), whose offset along up has the sign `side` (or 0). */
  near(px: number, py: number, pz: number, r: number, side: number): boolean {
    if (!this.nodes) return false;
    const r2 = r * r, b = this.box, st = this.stack, u = this.up, c = this.c, tol = 1e-9 * (1 + r);
    let sp = 0;
    st[sp++] = 0;
    while (sp) {
      const node = st[--sp], o = 6 * node;
      let d2 = 0;
      for (let a = 0; a < 3; a++) {
        const v = a === 0 ? px : a === 1 ? py : pz;
        const e = v < b[o + a] ? b[o + a] - v : v > b[o + 3 + a] ? v - b[o + 3 + a] : 0;
        d2 += e * e;
      }
      if (d2 >= r2) continue;
      const k = this.kid[node];
      if (k < 0) {
        for (let i = -k - 1, end = -k - 1 + this.cnt[node]; i < end; i++) {
          closest(this.t, 9 * i, px, py, pz, c);
          const dx = c[0] - px, dy = c[1] - py, dz = c[2] - pz;
          if (dx * dx + dy * dy + dz * dz >= r2) continue;
          if (side * (dx * u[0] + dy * u[1] + dz * u[2]) >= -tol) return true;
        }
      } else if (sp + 2 <= st.length) { st[sp++] = k; st[sp++] = this.rt[node]; }
    }
    return false;
  }
  /** The distance to the nearest surface point on the side `side` along up (stretched space), r when none is nearer. */
  dist(px: number, py: number, pz: number, r: number, side: number): number {
    if (!this.nodes) return r;
    let best2 = r * r;
    const b = this.box, st = this.stack, u = this.up, c = this.c, tol = 1e-9 * (1 + r);
    let sp = 0;
    st[sp++] = 0;
    while (sp) {
      const node = st[--sp], o = 6 * node;
      let d2 = 0;
      for (let a = 0; a < 3; a++) {
        const v = a === 0 ? px : a === 1 ? py : pz;
        const e = v < b[o + a] ? b[o + a] - v : v > b[o + 3 + a] ? v - b[o + 3 + a] : 0;
        d2 += e * e;
      }
      if (d2 >= best2) continue;
      const k = this.kid[node];
      if (k < 0) {
        for (let i = -k - 1, end = -k - 1 + this.cnt[node]; i < end; i++) {
          closest(this.t, 9 * i, px, py, pz, c);
          const dx = c[0] - px, dy = c[1] - py, dz = c[2] - pz, q = dx * dx + dy * dy + dz * dz;
          if (q >= best2) continue;
          if (side * (dx * u[0] + dy * u[1] + dz * u[2]) >= -tol) best2 = q;
        }
      } else if (sp + 2 <= st.length) { st[sp++] = k; st[sp++] = this.rt[node]; }
    }
    return Math.sqrt(best2);
  }
  /** Some triangle's box comes within r of the box (stretched space): false = every point of the box is farther than r. */
  boxNear(lo: number[], hi: number[], r: number): boolean {
    if (!this.nodes) return false;
    const b = this.box, st = this.stack;
    let sp = 0;
    st[sp++] = 0;
    while (sp) {
      const node = st[--sp], o = 6 * node;
      let d2 = 0;
      for (let a = 0; a < 3; a++) {
        const e = hi[a] < b[o + a] ? b[o + a] - hi[a] : lo[a] > b[o + 3 + a] ? lo[a] - b[o + 3 + a] : 0;
        d2 += e * e;
      }
      if (d2 >= r * r) continue;
      const k = this.kid[node];
      if (k < 0) {
        // each triangle's own box (a leaf's box spans several)
        const t = this.t;
        for (let i = -k - 1, end = -k - 1 + this.cnt[node]; i < end; i++) {
          let e2 = 0;
          for (let ax = 0; ax < 3; ax++) {
            const o = 9 * i + ax, tl = Math.min(t[o], t[o + 3], t[o + 6]), th = Math.max(t[o], t[o + 3], t[o + 6]);
            const e = hi[ax] < tl ? tl - hi[ax] : lo[ax] > th ? lo[ax] - th : 0;
            e2 += e * e;
          }
          if (e2 < r * r) return true;
        }
        continue;
      }
      if (sp + 2 <= st.length) { st[sp++] = k; st[sp++] = this.rt[node]; }
    }
    return false;
  }
}

/** Closest point of the triangle at t[o..o+9] to p (Ericson, Real-Time Collision Detection 5.1.5). */
function closest(t: Float64Array, o: number, px: number, py: number, pz: number, out: number[]) {
  const ax = t[o], ay = t[o + 1], az = t[o + 2], bx = t[o + 3], by = t[o + 4], bz = t[o + 5], cx = t[o + 6], cy = t[o + 7], cz = t[o + 8];
  const abx = bx - ax, aby = by - ay, abz = bz - az, acx = cx - ax, acy = cy - ay, acz = cz - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) { out[0] = ax; out[1] = ay; out[2] = az; return; }
  const bpx = px - bx, bpy = py - by, bpz = pz - bz;
  const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) { out[0] = bx; out[1] = by; out[2] = bz; return; }
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); out[0] = ax + v * abx; out[1] = ay + v * aby; out[2] = az + v * abz; return; }
  const cpx = px - cx, cpy = py - cy, cpz = pz - cz;
  const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) { out[0] = cx; out[1] = cy; out[2] = cz; return; }
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); out[0] = ax + w * acx; out[1] = ay + w * acy; out[2] = az + w * acz; return; }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
    out[0] = bx + w * (cx - bx); out[1] = by + w * (cy - by); out[2] = bz + w * (cz - bz); return;
  }
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den;
  out[0] = ax + abx * v + acx * w; out[1] = ay + aby * v + acy * w; out[2] = az + abz * v + acz * w;
}

/** What the solver needs from a print: the core's factors and where the skin is (FR-PRT-003..005). */
export interface PrintField {
  /** Core stiffness and density as shares of the material's. */
  k: number;
  m: number;
  /** Whether the point is skin. */
  skin(x: number, y: number, z: number): boolean;
  /** False when every point of the box is surely core (no surface within the skin of it). */
  maybeSkin(lo: number[], hi: number[]): boolean;
  /**
   * How far the point lies past the skin's inner edge (stretched distance to the surface less the wall thickness,
   * mm; negative in the skin), at most `cap`.
   */
  depth(x: number, y: number, z: number, cap: number): number;
  /** The distance (mm) from the point to the surface within its own layer (the walls' perimeters), at most `cap`. */
  wallDist(x: number, y: number, z: number, cap: number): number;
  /** The smallest skin thickness (walls, top, bottom), mm. */
  thin: number;
  up: number[];
}

/**
 * The skin of a closed, outward-wound surface (`tris`, 9 numbers per triangle) printed with `s` (FR-PRT-003): a
 * point is skin when a surface point lies within the wall thickness W of it, with distances along the print
 * direction stretched by W/top for surface above it and W/bottom for surface below (an ellipsoid of half-axes W,
 * W, top above it and W, W, bottom below it).
 */
export function printField(tris: ArrayLike<number>, s: PrintSettings): PrintField {
  const up = s.up, W = Math.max(1e-3, wallThickness(s));
  const sTop = W / Math.max(1e-3, s.top), sBot = W / Math.max(1e-3, s.bottom);
  const top = new Stretched(tris, up, sTop), bot = sBot === sTop ? top : new Stretched(tris, up, sBot);
  const a = [0, 0, 0], b = [0, 0, 0], f = [0, 0, 0];
  // distances along up stretched far: only surface at the point's own height is near (made when first asked)
  let flat: Stretched | null = null;
  const lo2 = [0, 0, 0], hi2 = [0, 0, 0];
  const corners = (S: Stretched, lo: number[], hi: number[]) => {
    lo2[0] = lo2[1] = lo2[2] = Infinity; hi2[0] = hi2[1] = hi2[2] = -Infinity;
    for (let m = 0; m < 8; m++) {
      S.map(m & 1 ? hi[0] : lo[0], m & 2 ? hi[1] : lo[1], m & 4 ? hi[2] : lo[2], a);
      for (let k = 0; k < 3; k++) { if (a[k] < lo2[k]) lo2[k] = a[k]; if (a[k] > hi2[k]) hi2[k] = a[k]; }
    }
  };
  return {
    k: coreStiffness(s), m: coreDensity(s), up, thin: Math.max(1e-3, Math.min(W, s.top, s.bottom)),
    depth(x, y, z, cap) {
      top.map(x, y, z, a);
      const d1 = top.dist(a[0], a[1], a[2], W + cap, 1);
      bot.map(x, y, z, b);
      return Math.min(d1, bot.dist(b[0], b[1], b[2], Math.min(d1, W + cap), -1)) - W;
    },
    wallDist(x, y, z, cap) {
      flat ??= new Stretched(tris, up, 50);
      flat.map(x, y, z, f);
      return flat.dist(f[0], f[1], f[2], cap, 0);
    },
    skin(x, y, z) {
      top.map(x, y, z, a);
      if (top.near(a[0], a[1], a[2], W, 1)) return true;
      bot.map(x, y, z, b);
      return bot.near(b[0], b[1], b[2], W, -1);
    },
    maybeSkin(lo, hi) {
      corners(top, lo, hi);
      if (top.boxNear(lo2, hi2, W)) return true;
      if (bot === top) return false;
      corners(bot, lo, hi);
      return bot.boxNear(lo2, hi2, W);
    },
  };
}

/** The flat face to lie on the bed when nothing is picked (FR-PRT-002): the largest group of coplanar triangles; up = against its normal. */
export function bedGuess(tris: ArrayLike<number>, face?: ArrayLike<number>, names?: string[]): { up: [number, number, number]; bed?: string } {
  const groups = new Map<string, { a: number; n: number[]; name?: string }>();
  for (let o = 0, t = 0; o < tris.length; o += 9, t++) {
    const ux = tris[o + 3] - tris[o], uy = tris[o + 4] - tris[o + 1], uz = tris[o + 5] - tris[o + 2];
    const vx = tris[o + 6] - tris[o], vy = tris[o + 7] - tris[o + 1], vz = tris[o + 8] - tris[o + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz);
    if (l < 1e-12) continue;
    const n = [nx / l, ny / l, nz / l], d = n[0] * tris[o] + n[1] * tris[o + 1] + n[2] * tris[o + 2];
    // a face of the model when names are given, else the plane rounded
    const key = face && names ? `f${face[t]}|${n.map(v => v.toFixed(2)).join(",")}` : `${n.map(v => v.toFixed(3)).join(",")}|${d.toFixed(2)}`;
    const g = groups.get(key) ?? { a: 0, n, name: face && names ? names[face[t]] : undefined };
    g.a += l / 2;
    groups.set(key, g);
  }
  let best: { a: number; n: number[]; name?: string } | null = null;
  for (const g of groups.values()) if (!best || g.a > best.a * (1 + 1e-6)) best = g;
  if (!best) return { up: [0, 0, 1] };
  return { up: [-best.n[0], -best.n[1], -best.n[2]], ...(best.name ? { bed: best.name } : {}) };
}

/**
 * What fails first in a printed part (FR-PRT-011): safety factors of the solid skin (von Mises against the yield,
 * else tensile, strength), the infill (its share of the strength) and the layer bond (tension across the layers
 * against the bond strength), and the printed mass, kg. A factor is null where nothing is stressed or no strength is known.
 */
export interface PrintCheck { skin: number | null; core: number | null; bond: number | null; bondEstimate: boolean; governs: "skin" | "core" | "bond" | null; mass: number }

export function printCheck(
  pp: { skin: number; core: number; skinVm: number; coreVm: number; bond: number },
  s: PrintSettings, mat: { density: number; sy?: number | null; su?: number | null; sz?: number | null },
): PrintCheck {
  const strength = mat.sy || mat.su || 0, b = bondStrength(s, mat);
  const sf = (cap: number, v: number) => (cap > 0 && v > 1e-12 ? cap / v : null);
  const skin = sf(strength, pp.skinVm), core = pp.core > 0 ? sf(strength * coreStrength(s), pp.coreVm) : null, bond = sf(b.v, pp.bond);
  let governs: PrintCheck["governs"] = null, lo = Infinity;
  for (const [k, v] of [["skin", skin], ["core", core], ["bond", bond]] as const) if (v != null && v < lo) { lo = v; governs = k; }
  return { skin, core, bond, bondEstimate: b.estimate, governs, mass: mat.density * 1e-6 * (pp.skin + coreDensity(s) * pp.core) };
}

/** The largest flat face as the bed (its outward normal points down), on equal areas the one facing most nearly −Z. */
export function bedFace(faces: { type: string; area: number; normal?: number[] }[]): { up: [number, number, number]; face: number } | null {
  let best = -1;
  for (let i = 0; i < faces.length; i++) {
    const f = faces[i];
    if (f.type !== "plane" || !f.normal) continue;
    if (best < 0) { best = i; continue; }
    const b = faces[best];
    if (f.area > b.area * (1 + 1e-6) || (f.area > b.area * (1 - 1e-6) && f.normal[2] < b.normal![2] - 1e-6)) best = i;
  }
  if (best < 0) return null;
  const n = faces[best].normal!;
  return { up: [-n[0] + 0, -n[1] + 0, -n[2] + 0], face: best };
}
