// Lighten my part (docs/FRS-ai.md AI13, FR-AI-110..113): pockets or windows in a flat plate of the part where a
// solved static study says the stress is low, with ribs left between them and round the edges. Pure: the ray caster
// comes from the caller (dfmCast.ts), the stress from the study's plot mesh. No model and no key: the pockets become
// a fixed macro that is reviewed like any other Assistant result.
import type { Cast } from "./dfm";

type V3 = [number, number, number];

export type LightenStyle = "pocket" | "window";

export interface LightenSettings {
  /** Safety factor the part must keep. */
  target: number;
  style: LightenStyle;
  /** Rib width between pockets and round the plate's edges, mm; null = automatic (2 × plate thickness, ≥ 3). */
  rib: number | null;
  /** Floor left under a pocket, mm; null = automatic (a quarter of the thickness, ≥ 1). */
  floor: number | null;
  /** Face to lighten (name); null = the largest free plate face. */
  face: string | null;
  /** Share of the allowed stress a cell may carry and still be cut away (0.35 by default; Find again lowers it). */
  share: number;
}

export const DEFAULT_SETTINGS: LightenSettings = { target: 2, style: "pocket", rib: null, floor: null, face: null, share: 0.35 };
/** Find again with smaller pockets multiplies the share by this. */
export const SHARE_STEP = 0.6;
/** Pockets made at most. */
export const MAX_POCKETS = 12;
/** A pocket's long side is split into pieces no longer than this many rib widths. */
export const SPAN_RIBS = 10;
/** A pocket's corners and the step into it raise the stress over what the thinner section alone gives. */
export const POCKET_KT = 2;

/** How much a section's bending stress grows when a share `phi` of its width is cut down to a floor `beta` × the
 *  thickness (0 = through): full section modulus over the cut one, at least the area ratio. */
export function sectionRatio(phi: number, beta: number): number {
  if (phi <= 0) return 1;
  if (phi >= 1 && beta <= 0) return Infinity;
  const a1 = 1 - phi, a2 = phi * beta, a = a1 + a2;
  if (a <= 0) return Infinity;
  const y = (a1 * 0.5 + a2 * beta / 2) / a;
  const I = a1 / 12 + a1 * (0.5 - y) ** 2 + phi * beta ** 3 / 12 + a2 * (beta / 2 - y) ** 2;
  const z = I / Math.max(y, 1 - y);
  return Math.max(1 / 6 / z, 1 / a);
}

/** The largest share of a section's width that may be cut when its stress may grow by `ratio`. */
export function maxShare(ratio: number, beta: number): number {
  if (ratio <= 1) return 0;
  let lo = 0, hi = 1;
  for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (sectionRatio(m, beta) <= ratio) lo = m; else hi = m; }
  return lo;
}

export interface LightenFace { type: string; normal?: number[]; centroid: number[]; area: number; triStart: number; triCount: number }
export interface LightenInput {
  positions: ArrayLike<number>;
  index: ArrayLike<number> | null;
  faces: LightenFace[];
  /** Face name by face index. */
  names: string[];
  cast: Cast;
  /** The study's plot points (part coordinates, mm) and von Mises stress at each, MPa. */
  stress: { pos: ArrayLike<number>; vm: ArrayLike<number> };
  /** Yield strength, MPa. */
  sy: number;
  /** Faces that hold supports or loads (names): never cut into. */
  busy: string[];
  /** Material density, g/cm³ (0 = none). */
  density: number;
}

export interface Plate { face: string; id: number; t: number; area: number; n: V3; /** Faces across the plate. */ opposite: string[]; busy: boolean }
export interface Pocket { u0: number; v0: number; u1: number; v1: number; r: number }
export interface LightenPlan {
  plates: Plate[];
  plate: Plate | null;
  pockets: Pocket[];
  rib: number;
  floor: number;
  /** Cut depth, mm (the thickness for windows). */
  depth: number;
  /** Allowed stress (yield / target), MPa, and the most a cut cell may carry. */
  allowed: number;
  limit: number;
  /** Material taken away, mm³, and g (0 without a density). */
  removed: number;
  grams: number;
  /** Why nothing is cut: an English key with {params}. */
  why: string;
  params?: Record<string, string | number>;
}

const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const round1 = (x: number) => Math.round(x * 10) / 10;

/** The sketch frame of a flat face as the kernel makes it for `{ face, ax: 1 }`: x = the part's X laid on the face
 *  (its Y on a face square to X), y = n × x; the origin projected onto the face, so u = P·x, v = P·y. */
export function faceFrame(n: V3): { x: V3; y: V3 } {
  const px: V3 = Math.abs(n[0]) > 0.99 ? [0, 1, 0] : [1, 0, 0];
  const k = dot(px, n);
  let x: V3 = [px[0] - n[0] * k, px[1] - n[1] * k, px[2] - n[2] * k];
  const l = Math.hypot(...x);
  x = [x[0] / l, x[1] / l, x[2] / l];
  const y: V3 = [n[1] * x[2] - n[2] * x[1], n[2] * x[0] - n[0] * x[2], n[0] * x[1] - n[1] * x[0]];
  return { x, y };
}

function faceOfTri(faces: LightenFace[]): (tri: number) => number {
  const starts = faces.map((f, i) => [f.triStart, f.triStart + f.triCount, i]).sort((a, b) => a[0] - b[0]);
  return tri => {
    let lo = 0, hi = starts.length - 1;
    while (lo <= hi) {
      const m = (lo + hi) >> 1, s = starts[m];
      if (tri < s[0]) hi = m - 1; else if (tri >= s[1]) lo = m + 1; else return s[2];
    }
    return -1;
  };
}

/** The face's points in its own frame: u/v box. */
function faceBox(inp: LightenInput, f: LightenFace, x: V3, y: V3) {
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  const P = inp.positions, I = inp.index;
  for (let k = 3 * f.triStart; k < 3 * (f.triStart + f.triCount); k++) {
    const q = 3 * (I ? I[k] : k), p = [P[q], P[q + 1], P[q + 2]];
    const u = dot(p, x), v = dot(p, y);
    if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v;
  }
  return { u0, u1, v0, v1 };
}

interface Grid { nu: number; nv: number; g: number; U0: number; V0: number; inside: Uint8Array; thick: Float32Array; across: Int32Array }

/** Samples a flat face on a grid: whether each point lies on the face, and the plate thickness under it. */
function sampleFace(inp: LightenInput, id: number, size: number, steps: number, faceAt: (tri: number) => number): Grid & { x: V3; y: V3; n: V3; d: number } {
  const f = inp.faces[id], n = f.normal as V3, { x, y } = faceFrame(n), b = faceBox(inp, f, x, y);
  const g = Math.max(Math.max(b.u1 - b.u0, b.v1 - b.v0) / steps, size * 1e-4);
  // one cell of border round the face, so the edges count as blocked
  const U0 = b.u0 - g, V0 = b.v0 - g, nu = Math.ceil((b.u1 - b.u0) / g) + 3, nv = Math.ceil((b.v1 - b.v0) / g) + 3;
  const d = dot(f.centroid, n), lift = 0.01 * size + 0.01, eps = 1e-4 * size;
  const inside = new Uint8Array(nu * nv), thick = new Float32Array(nu * nv), across = new Int32Array(nu * nv).fill(-1);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const u = U0 + i * g, v = V0 + j * g, c = j * nu + i;
    const P: V3 = [x[0] * u + y[0] * v + n[0] * d, x[1] * u + y[1] * v + n[1] * d, x[2] * u + y[2] * v + n[2] * d];
    const top = inp.cast([P[0] + n[0] * lift, P[1] + n[1] * lift, P[2] + n[2] * lift], [-n[0], -n[1], -n[2]], 2 * lift);
    if (!top || faceAt(top.tri) !== id || Math.abs(top.t - lift) > 0.01 * lift + 1e-6) continue;
    inside[c] = 1;
    const down = inp.cast([P[0] - n[0] * eps, P[1] - n[1] * eps, P[2] - n[2] * eps], [-n[0], -n[1], -n[2]], size * 2);
    if (!down) continue;
    const o = faceAt(down.tri), of = inp.faces[o];
    if (!of || of.type !== "plane" || !of.normal || dot(of.normal, n) > -0.99) continue;
    thick[c] = down.t + eps;
    across[c] = o;
  }
  return { nu, nv, g, U0, V0, inside, thick, across, x, y, n, d };
}

/** The plate thickness of a sampled face: the median of the cells with a face across; null = not a plate. */
function plateOf(s: Grid): { t: number; share: number } | null {
  const ts: number[] = [];
  let ins = 0;
  for (let c = 0; c < s.inside.length; c++) if (s.inside[c]) { ins++; if (s.thick[c] > 0) ts.push(s.thick[c]); }
  if (!ins || !ts.length) return null;
  ts.sort((a, b) => a - b);
  const t = ts[ts.length >> 1], tol = 0.02 * t + 0.01;
  const same = ts.filter(x => Math.abs(x - t) <= tol).length;
  return same >= 0.5 * ins ? { t, share: same / ins } : null;
}

/** Flat faces of plates: a flat face with an antiparallel flat face across at one thickness over half of it, the
 *  thickness under a quarter of its smaller side. Largest first; on a tie the face that looks most up. */
export function findPlates(inp: LightenInput, size: number): Plate[] {
  const faceAt = faceOfTri(inp.faces), busy = new Set(inp.busy), out: Plate[] = [];
  inp.faces.forEach((f, id) => {
    if (f.type !== "plane" || !f.normal || f.area < 1e-6 * size * size) return;
    const s = sampleFace(inp, id, size, 16, faceAt), p = plateOf(s);
    if (!p) return;
    const b = faceBox(inp, f, s.x, s.y);
    if (p.t > 0.25 * Math.min(b.u1 - b.u0, b.v1 - b.v0)) return;
    const opp = new Set<string>();
    for (let c = 0; c < s.across.length; c++) if (s.across[c] >= 0 && Math.abs(s.thick[c] - p.t) <= 0.02 * p.t + 0.01) opp.add(inp.names[s.across[c]] ?? "");
    const name = inp.names[id] ?? "";
    out.push({ face: name, id, t: p.t, area: f.area, n: f.normal as V3, opposite: [...opp], busy: busy.has(name) });
  });
  return out.sort((a, b) => (Math.abs(a.area - b.area) > 0.01 * Math.max(a.area, b.area) ? b.area - a.area : b.n[2] - a.n[2]));
}

/** Largest rectangle of set cells (histogram method): [i0, j0, i1, j1] inclusive, or null. */
export function largestRect(m: Uint8Array, nu: number, nv: number): [number, number, number, number] | null {
  const h = new Int32Array(nu);
  let best = 0, at: [number, number, number, number] | null = null;
  const st: number[] = [];
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) h[i] = m[j * nu + i] ? h[i] + 1 : 0;
    st.length = 0;
    for (let i = 0; i <= nu; i++) {
      const hi = i < nu ? h[i] : 0;
      while (st.length && h[st[st.length - 1]] >= hi) {
        const top = st.pop()!, hh = h[top], left = st.length ? st[st.length - 1] + 1 : 0, w = i - left;
        if (hh * w > best) { best = hh * w; at = [left, j - hh + 1, i - 1, j]; }
      }
      st.push(i);
    }
  }
  return at;
}

/** Cells at least `cells` cells (Chebyshev) from any cell not set: the free area less the rib round it. */
function erode(m: Uint8Array, nu: number, nv: number, cells: number): Uint8Array {
  const big = 1 << 20, d = new Int32Array(nu * nv);
  for (let c = 0; c < d.length; c++) d[c] = m[c] ? big : 0;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const c = j * nu + i;
    if (!d[c]) continue;
    let v = d[c];
    if (i > 0) v = Math.min(v, d[c - 1] + 1); else v = Math.min(v, 1);
    if (j > 0) { v = Math.min(v, d[c - nu] + 1); if (i > 0) v = Math.min(v, d[c - nu - 1] + 1); if (i < nu - 1) v = Math.min(v, d[c - nu + 1] + 1); } else v = Math.min(v, 1);
    d[c] = v;
  }
  for (let j = nv - 1; j >= 0; j--) for (let i = nu - 1; i >= 0; i--) {
    const c = j * nu + i;
    if (!d[c]) continue;
    let v = d[c];
    if (i < nu - 1) v = Math.min(v, d[c + 1] + 1); else v = Math.min(v, 1);
    if (j < nv - 1) { v = Math.min(v, d[c + nu] + 1); if (i < nu - 1) v = Math.min(v, d[c + nu + 1] + 1); if (i > 0) v = Math.min(v, d[c + nu - 1] + 1); } else v = Math.min(v, 1);
    d[c] = v;
  }
  const out = new Uint8Array(nu * nv);
  for (let c = 0; c < d.length; c++) out[c] = d[c] > cells ? 1 : 0;
  return out;
}

/** The highest stress at plot points within `r` of the column from `a` down `t` along −n, by a hash of the points;
 *  −1 when no point is that near. */
function stressNear(pos: ArrayLike<number>, vm: ArrayLike<number>, r: number) {
  const cells = new Map<string, number[]>(), key = (a: number, b: number, c: number) => `${a},${b},${c}`;
  for (let i = 0; i < vm.length; i++) {
    const k = key(Math.floor(pos[3 * i] / r), Math.floor(pos[3 * i + 1] / r), Math.floor(pos[3 * i + 2] / r));
    let l = cells.get(k);
    if (!l) cells.set(k, l = []);
    l.push(i);
  }
  return (a: V3, n: V3, t: number): number => {
    let top = -1;
    const steps = Math.max(1, Math.ceil(t / r));
    const seen = new Set<string>();
    for (let s = 0; s <= steps; s++) {
      const q = [a[0] - n[0] * t * s / steps, a[1] - n[1] * t * s / steps, a[2] - n[2] * t * s / steps];
      const ci = Math.floor(q[0] / r), cj = Math.floor(q[1] / r), ck = Math.floor(q[2] / r);
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) for (let dk = -1; dk <= 1; dk++) {
        const k = key(ci + di, cj + dj, ck + dk);
        if (seen.has(k)) continue;
        seen.add(k);
        for (const i of cells.get(k) ?? []) {
          // distance from the point to the column
          const w = [pos[3 * i] - a[0], pos[3 * i + 1] - a[1], pos[3 * i + 2] - a[2]], along = Math.max(-t, Math.min(0, dot(w, n)));
          const e = [w[0] - n[0] * along, w[1] - n[1] * along, w[2] - n[2] * along];
          if (Math.hypot(e[0], e[1], e[2]) <= r && vm[i] > top) top = vm[i];
        }
      }
    }
    return top;
  };
}

/** Where to cut and how deep (FR-AI-110/111). */
export function planLighten(inp: LightenInput, set: LightenSettings, size: number, plates = findPlates(inp, size)): LightenPlan {
  const none = (why: string, params?: Record<string, string | number>, plate: Plate | null = null, rib = 0, floor = 0): LightenPlan =>
    ({ plates, plate, pockets: [], rib, floor, depth: 0, allowed: inp.sy / set.target, limit: inp.sy / set.target * set.share, removed: 0, grams: 0, why, params });
  if (!(inp.sy > 0)) return none("Pick a material with a yield strength for the part");
  if (!plates.length) return none("No flat plate found: lightening works on flat plates with a face across at one thickness");
  const busy = new Set(inp.busy);
  const usable = (p: Plate) => !p.busy && !(set.style === "window" && p.opposite.some(o => busy.has(o)));
  const plate = set.face ? plates.find(p => p.face === set.face) ?? null : plates.find(usable) ?? null;
  if (!plate) return none(set.face ? "The face picked is no longer a plate face" : "Every plate face holds a support or a load");
  if (!usable(plate)) return none(plate.busy ? "This face holds a support or a load: pick the face on the other side" : "The face across holds a support or a load: use pockets with a floor", undefined, plate);
  const t = plate.t, rib = set.rib ?? Math.max(round1(2 * t), 3), floor = set.style === "window" ? 0 : set.floor ?? Math.max(round1(t / 4), 1);
  const depth = set.style === "window" ? t : t - floor;
  if (depth < 0.2) return none("The floor ({floor} mm) leaves no pocket in a {t} mm plate", { floor, t: round1(t) }, plate, rib, floor);
  const allowed = inp.sy / set.target, limit = allowed * set.share;
  const faceAt = faceOfTri(inp.faces), f = inp.faces[plate.id];
  const steps = Math.min(400, Math.max(60, Math.ceil(3 * Math.max(...(() => { const fr = faceFrame(plate.n), b = faceBox(inp, f, fr.x, fr.y); return [b.u1 - b.u0, b.v1 - b.v0]; })()) / rib)));
  const s = sampleFace(inp, plate.id, size, steps, faceAt);
  const near = stressNear(inp.stress.pos, inp.stress.vm, Math.max(t, size / 50, 2 * s.g));
  const tol = 0.02 * t + 0.01, free = new Uint8Array(s.nu * s.nv), sv = new Float32Array(s.nu * s.nv).fill(-1);
  let low = 0;
  for (let j = 0; j < s.nv; j++) for (let i = 0; i < s.nu; i++) {
    const c = j * s.nu + i;
    if (!s.inside[c] || Math.abs(s.thick[c] - t) > tol) continue;
    const u = s.U0 + i * s.g, v = s.V0 + j * s.g;
    const P: V3 = [s.x[0] * u + s.y[0] * v + s.n[0] * s.d, s.x[1] * u + s.y[1] * v + s.n[1] * s.d, s.x[2] * u + s.y[2] * v + s.n[2] * s.d];
    // no plot point near = not known, so kept
    const at = near(P, s.n, t);
    sv[c] = at;
    if (at >= 0 && at <= limit) { free[c] = 1; low++; }
  }
  if (!low) return none("The stress is too high everywhere on this face to take material away at a safety factor of {sf}", { sf: set.target }, plate, rib, floor);
  let room = erode(free, s.nu, s.nv, Math.ceil(rib / s.g - 1e-9));
  const minSide = Math.max(1.5 * rib, 3), span = SPAN_RIBS * rib, pockets: Pocket[] = [];
  while (pockets.length < MAX_POCKETS) {
    const r = largestRect(room, s.nu, s.nv);
    if (!r) break;
    const [i0, j0, i1, j1] = r, wu = (i1 - i0) * s.g, wv = (j1 - j0) * s.g;
    if (Math.min(wu, wv) < minSide) break;
    // a long free area becomes several pockets with ribs between
    const ku = Math.ceil((wu + rib) / (span + rib)), kv = Math.ceil((wv + rib) / (span + rib));
    const pu = (wu - (ku - 1) * rib) / ku, pv = (wv - (kv - 1) * rib) / kv;
    const u0 = s.U0 + i0 * s.g, v0 = s.V0 + j0 * s.g;
    for (let a = 0; a < ku; a++) for (let b = 0; b < kv && pockets.length < MAX_POCKETS; b++) {
      const pu0 = u0 + a * (pu + rib), pv0 = v0 + b * (pv + rib), short = Math.min(pu, pv);
      if (short < minSide) continue;
      pockets.push({ u0: pu0, v0: pv0, u1: pu0 + pu, v1: pv0 + pv, r: Math.min(Math.max(rib / 2, 1), short / 4) });
    }
    // the rectangle and a rib round it are taken
    const band = Math.ceil(rib / s.g - 1e-9);
    const next = new Uint8Array(room);
    for (let j = Math.max(0, j0 - band); j <= Math.min(s.nv - 1, j1 + band); j++) for (let i = Math.max(0, i0 - band); i <= Math.min(s.nu - 1, i1 + band); i++) next[j * s.nu + i] = 0;
    room = next;
  }
  if (!pockets.length) return none("The low-stress areas are too small for pockets with {rib} mm ribs", { rib }, plate, rib, floor);
  const kept = keepSection(pockets, s, sv, allowed, depth < t ? floor / t : 0, minSide, rib);
  if (!kept.length) return none("Pockets here would leave the plate too weak for a safety factor of {sf}", { sf: set.target }, plate, rib, floor);
  pockets.length = 0;
  pockets.push(...kept);
  const area = pockets.reduce((a, p) => a + (p.u1 - p.u0) * (p.v1 - p.v0) - (4 - Math.PI) * p.r * p.r, 0);
  const removed = area * depth;
  return { plates, plate, pockets, rib, floor, depth, allowed, limit, removed, grams: removed * inp.density / 1000, why: "" };
}

/** Narrows pockets until every section through them keeps the stress under `allowed` (FR-AI-111): the highest
 *  stress over a pocket × POCKET_KT × the section's growth (sectionRatio), checked across both directions of the face,
 *  since the plate may bend either way. Pockets narrower than `minSide` are dropped. */
function keepSection(pockets: Pocket[], s: Grid, sv: Float32Array, allowed: number, beta: number, minSide: number, rib: number): Pocket[] {
  const cellsOf = (q: Pocket) => ({
    i0: Math.max(0, Math.floor((q.u0 - s.U0) / s.g)), i1: Math.min(s.nu - 1, Math.ceil((q.u1 - s.U0) / s.g)),
    j0: Math.max(0, Math.floor((q.v0 - s.V0) / s.g)), j1: Math.min(s.nv - 1, Math.ceil((q.v1 - s.V0) / s.g)),
  });
  // the plate's width along v at column i, along u at row j
  const colW = (i: number) => { let n = 0; for (let j = 0; j < s.nv; j++) n += s.inside[j * s.nu + i]; return n * s.g; };
  const rowW = (j: number) => { let n = 0; for (let i = 0; i < s.nu; i++) n += s.inside[j * s.nu + i]; return n * s.g; };
  let list = pockets.map(q => ({ ...q }));
  for (let pass = 0; pass < 8; pass++) {
    let changed = false;
    for (const q of list) {
      const c = cellsOf(q);
      let top = 0;
      for (let j = c.j0; j <= c.j1; j++) for (let i = c.i0; i <= c.i1; i++) top = Math.max(top, sv[j * s.nu + i]);
      // nothing known under it: treat it as at the limit it was found under
      const ratio = allowed / Math.max(top, 1e-9) / POCKET_KT, share = maxShare(ratio, beta);
      // sections at constant u: pockets sharing the u range cut the width along v
      let wv = Infinity, wu = Infinity;
      for (let i = c.i0; i <= c.i1; i++) wv = Math.min(wv, colW(i));
      for (let j = c.j0; j <= c.j1; j++) wu = Math.min(wu, rowW(j));
      const cutV = list.filter(o => o.u0 < q.u1 && o.u1 > q.u0).reduce((a, o) => a + (o.v1 - o.v0), 0);
      const cutU = list.filter(o => o.v0 < q.v1 && o.v1 > q.v0).reduce((a, o) => a + (o.u1 - o.u0), 0);
      const fv = cutV > share * wv + 1e-6 ? share * wv / cutV : 1, fu = cutU > share * wu + 1e-6 ? share * wu / cutU : 1;
      if (fv < 1) { const m = (q.v0 + q.v1) / 2, h = (q.v1 - q.v0) * fv / 2; q.v0 = m - h; q.v1 = m + h; changed = true; }
      if (fu < 1) { const m = (q.u0 + q.u1) / 2, h = (q.u1 - q.u0) * fu / 2; q.u0 = m - h; q.u1 = m + h; changed = true; }
      const short = Math.min(q.u1 - q.u0, q.v1 - q.v0);
      q.r = Math.min(Math.max(rib / 2, 1), short / 4);
    }
    const before = list.length;
    list = list.filter(q => Math.min(q.u1 - q.u0, q.v1 - q.v0) >= minSide);
    if (!changed && list.length === before) break;
  }
  return list;
}

const fmt = (x: number) => String(Math.round(x * 1000) / 1000);

/** The macro that cuts the plan's pockets (FR-AI-112): one sketch on the plate face, rounded rectangles of lines and
 *  arcs, one cut whose depth is the variable Pocket_depth (through all for windows). */
export function lightenScript(plan: LightenPlan, style: LightenStyle): string {
  const p = plan.plate!;
  const lines = [
    "// Lighten my part: pockets where the study's stress is low",
    "const p = mc.part;",
  ];
  if (style === "pocket") lines.push(`p.setVar("Pocket_depth", "${fmt(plan.depth)} mm");`);
  lines.push(
    `const sk = p.sketch({ face: ${JSON.stringify(p.face)} });`,
    "function pocket(u0, v0, u1, v1, r) {",
    "  sk.line(u0 + r, v0, u1 - r, v0); sk.arc(u1 - r, v0 + r, r, -90, 0);",
    "  sk.line(u1, v0 + r, u1, v1 - r); sk.arc(u1 - r, v1 - r, r, 0, 90);",
    "  sk.line(u1 - r, v1, u0 + r, v1); sk.arc(u0 + r, v1 - r, r, 90, 180);",
    "  sk.line(u0, v1 - r, u0, v0 + r); sk.arc(u0 + r, v0 + r, r, 180, 270);",
    "}",
    ...plan.pockets.map(q => `pocket(${fmt(q.u0)}, ${fmt(q.v0)}, ${fmt(q.u1)}, ${fmt(q.v1)}, ${fmt(q.r)});`),
    style === "pocket" ? `const cut = p.cut(sk, "Pocket_depth");` : "const cut = p.cut(sk);",
    "function free(n) { const have = new Set(p.features().map(f => f.name)); let k = 1, m = n; while (have.has(m)) m = n + \" \" + ++k; return m; }",
    `p.rename(sk, free(${JSON.stringify(style === "pocket" ? "Lightening sketch" : "Window sketch")}));`,
    `p.rename(cut, free(${JSON.stringify(style === "pocket" ? "Lightening pockets" : "Lightening windows")}));`,
  );
  return lines.join("\n");
}
