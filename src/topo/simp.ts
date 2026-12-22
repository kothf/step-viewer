// SIMP least-compliance optimiser (docs/FRS-topology.md section 2) on a VoxelSolver: density filter, optimality
// criteria update, and (with `project`) a Heaviside projection sharpened in stages so the answer is solid or empty. Elements outside the part are not modelled; kept elements stay at density 1 and out of the design.
import { VoxelSolver } from "./core";

/** Steps the compliance is watched over for `settle`. */
export const SETTLE_RUN = 10;
/** Most steps of one sharpening stage of `project`. */
export const PROJECT_STEPS = 15;
/** Density at which the projection turns between empty and solid. */
const ETA = 0.5;

export interface TopoProblem {
  nx: number; ny: number; nz: number;
  /** Element side (model units). */
  h: number;
  E0: number; nu: number;
  /** Per element: 0 = outside the part, 1 = design, 2 = kept solid. */
  kind: Uint8Array;
  /** Held dofs (3 per node). */
  held: Uint8Array;
  /** Nodal forces (3 per node). */
  f: Float64Array;
}

export interface TopoSettings {
  /** Share of the part's volume to keep (kept elements count). */
  target: number;
  penal?: number;
  /** Filter radius in elements. */
  rmin?: number;
  move?: number;
  /** Stop when the largest density change is under this. */
  change?: number;
  maxIt?: number;
  /**
   * Also stop once the compliance has settled: over the last SETTLE_RUN steps it moved by less than this share
   * and the volume is within 1 % of the target (off when absent; the reference cases run to `change`).
   */
  settle?: number;
  /**
   * Sharpness the answer is brought to once the plain run has ended: the filtered densities go through a smoothed
   * step whose steepness doubles from 1 up to this, each stage at most PROJECT_STEPS steps (absent = none).
   * Without it a third of the cells stay half full, and a surface drawn through them is not the shape that was rated.
   */
  project?: number;
  /**
   * Axis (0 x, 1 y, 2 z) along which the answer is the same all the way through: every design element takes the mean
   * of its column along it, so the shape can be cut by a tool that comes in along that axis (absent = free shape).
   * A list of axes = tools from several sides: one such field per axis, and the material is their product.
   */
  along?: 0 | 1 | 2 | (0 | 1 | 2)[];
  /** Relative residual of each stiffness solve. */
  tol?: number;
  Emin?: number;
  /** Solver knobs (benches). */
  solver?: { smooth?: number; omega?: number; coarseMax?: number };
}

export interface TopoStep {
  it: number;
  /** Compliance fᵀu. */
  c: number;
  /** Share of the part's volume kept (filtered densities). */
  vol: number;
  change: number;
  /** CG iterations of this step's solve. */
  cg: number;
}

export interface TopoResult {
  /** Density per element as it was rated: filtered, and projected with `project` (0 outside the part). */
  x: Float32Array;
  steps: TopoStep[];
  /** Compliance of the whole part (density 1 everywhere) on the same grid. */
  cFull: number;
  c: number;
  vol: number;
  converged: boolean;
  /** Final displacement (3 per node). */
  u: Float64Array;
  /** Several tool axes: one field per axis (same order as `along`), each the same along its axis; `x` is their product. */
  fields?: Float32Array[];
}

/** Filter neighbours of design elements (CSR over the design list, cone weights). */
export function buildFilter(p: TopoProblem, rmin: number): { design: Int32Array; ptr: Int32Array; idx: Int32Array; w: Float64Array; ws: Float64Array } {
  const { nx, ny, nz, kind } = p;
  const pos = new Int32Array(kind.length).fill(-1), list: number[] = [];
  for (let e = 0; e < kind.length; e++) if (kind[e] === 1) { pos[e] = list.length; list.push(e); }
  const r = Math.ceil(rmin) - 1, ptr = [0], idx: number[] = [], w: number[] = [];
  for (const e of list) {
    const i = e % nx, j = ((e - i) / nx) % ny, k = Math.floor(e / (nx * ny));
    for (let kk = Math.max(k - r, 0); kk <= Math.min(k + r, nz - 1); kk++)
      for (let jj = Math.max(j - r, 0); jj <= Math.min(j + r, ny - 1); jj++)
        for (let ii = Math.max(i - r, 0); ii <= Math.min(i + r, nx - 1); ii++) {
          const o = pos[ii + nx * (jj + ny * kk)];
          if (o < 0) continue;
          const v = rmin - Math.sqrt((i - ii) ** 2 + (j - jj) ** 2 + (k - kk) ** 2);
          if (v > 0) { idx.push(o); w.push(v); }
        }
    ptr.push(idx.length);
  }
  const ws = new Float64Array(list.length);
  for (let a = 0; a < list.length; a++) for (let t = ptr[a]; t < ptr[a + 1]; t++) ws[a] += w[t];
  return { design: Int32Array.from(list), ptr: Int32Array.from(ptr), idx: Int32Array.from(idx), w: Float64Array.from(w), ws };
}

/** Runs the optimisation; `onStep` may return false to stop early (the result is then the last design). */
export function optimise(p: TopoProblem, s: TopoSettings, onStep?: (st: TopoStep, x: Float32Array) => boolean | void): TopoResult {
  const penal = s.penal ?? 3, rmin = s.rmin ?? 1.5, move = s.move ?? 0.2, stop = s.change ?? 0.01, maxIt = s.maxIt ?? 200;
  const tol = s.tol ?? 1e-4, Emin = (s.Emin ?? 1e-9) * p.E0, E0 = p.E0;
  const ne = p.kind.length, F = buildFilter(p, rmin), nd = F.design.length;
  let nPart = 0, nKeep = 0;
  for (let e = 0; e < ne; e++) { if (p.kind[e]) nPart++; if (p.kind[e] === 2) nKeep++; }
  const goal = s.target * nPart - nKeep;
  if (nd === 0 || goal <= 0) throw new Error("E-TOP-KEEP");
  const vf = Math.min(1, goal / nd);
  const solver = new VoxelSolver(p.nx, p.ny, p.nz, p.h, p.nu, p.held);
  if (s.solver) Object.assign(solver, s.solver);
  // Tool axes: none (free shape), one, or several. With several, each axis has its own design field, the same all
  // along that axis, and the material is their product: it stays only where no tool takes it away.
  const axes: number[] = s.along === undefined ? [] : Array.isArray(s.along) ? [...s.along] : [s.along];
  const na = Math.max(1, axes.length), nv = nd * na, v0 = na > 1 ? Math.pow(vf, 1 / na) : vf;
  const E = new Float64Array(ne), x = new Float64Array(nv).fill(v0), xP = new Float64Array(nd).fill(vf);
  const u = new Float64Array(p.f.length), ce = new Float64Array(ne), dc = new Float64Array(nv), dv = new Float64Array(nv);
  const tmp = new Float64Array(nv), xn = new Float64Array(nv), xt = new Float64Array(nd), dP = new Float64Array(nv).fill(1);
  // per axis: the levelled (and projected) field
  const pq = new Float64Array(nv).fill(v0);
  let beta = 0, stage = 0;
  // Columns along each tool axis: the design elements of one column share one density.
  const cols: Int32Array[] = [], cns: Float64Array[] = [], fulls: Uint8Array[] = [];
  let cs = new Float64Array(0);
  for (const ax of axes) {
    const col = new Int32Array(nd), seen = new Map<number, number>();
    for (let a = 0; a < nd; a++) {
      const e = F.design[a], i = e % p.nx, j = ((e - i) / p.nx) % p.ny, k = Math.floor(e / (p.nx * p.ny));
      const key = ax === 0 ? j + p.ny * k : ax === 1 ? i + p.nx * k : i + p.nx * j;
      let c = seen.get(key);
      if (c === undefined) { c = seen.size; seen.set(key, c); }
      col[a] = c;
    }
    const cn = new Float64Array(seen.size);
    for (let a = 0; a < nd; a++) cn[col[a]]++;
    // A column that passes through a kept element cannot be cut by this tool: its design elements stay full.
    const full = new Uint8Array(seen.size);
    for (let e = 0; e < ne; e++) {
      if (p.kind[e] !== 2) continue;
      const i = e % p.nx, j = ((e - i) / p.nx) % p.ny, k = Math.floor(e / (p.nx * p.ny));
      const c = seen.get(ax === 0 ? j + p.ny * k : ax === 1 ? i + p.nx * k : i + p.nx * j);
      if (c !== undefined) full[c] = 1;
    }
    const q = cols.length;
    for (let a = 0; a < nd; a++) if (full[col[a]]) dP[q * nd + a] = 0;
    cols.push(col); cns.push(cn); fulls.push(full);
    if (seen.size > cs.length) cs = new Float64Array(seen.size);
  }
  // Mean over each column of axis q, in place (its own transpose, so it serves densities and sensitivities alike).
  const level = (v: Float64Array, q: number) => {
    const col = cols[q];
    if (!col) return;
    const cn = cns[q];
    cs.fill(0);
    for (let a = 0; a < nd; a++) cs[col[a]] += v[a];
    for (let a = 0; a < nd; a++) v[a] = cs[col[a]] / cn[col[a]];
  };
  const part = (v: Float64Array, q: number) => (na === 1 ? v : v.subarray(q * nd, (q + 1) * nd));
  const setE = (dens: Float64Array | null) => {
    for (let e = 0; e < ne; e++) E[e] = p.kind[e] ? E0 : 0;
    if (dens) for (let a = 0; a < nd; a++) E[F.design[a]] = Emin + dens[a] ** penal * (E0 - Emin);
    solver.setE(E);
  };
  const filter = (src: Float64Array, out: Float64Array, divide: boolean) => {
    // Density: out = H src / Hs. Sensitivity: out = H (src / Hs).
    for (let a = 0; a < nd; a++) {
      let v = 0;
      for (let t = F.ptr[a]; t < F.ptr[a + 1]; t++) v += F.w[t] * (divide ? src[F.idx[t]] / F.ws[F.idx[t]] : src[F.idx[t]]);
      out[a] = divide ? v : v / F.ws[a];
    }
  };
  // Physical densities of the design values: filtered, levelled along the tool axis if asked, then projected once a
  // sharpening stage runs; with several axes the product of the axes' fields.
  const phys = (src: Float64Array, slopes: boolean) => {
    for (let q = 0; q < na; q++) {
      const sq = part(src, q), out = na === 1 ? xP : part(pq, q), dq = part(dP, q);
      const col = cols[q], full = fulls[q];
      if (!beta) {
        filter(sq, out, false); level(out, q);
        if (col) for (let a = 0; a < nd; a++) if (full[col[a]]) out[a] = 1;
        continue;
      }
      filter(sq, xt, false);
      level(xt, q);
      const den = Math.tanh(beta * ETA) + Math.tanh(beta * (1 - ETA)), t0 = Math.tanh(beta * ETA);
      for (let a = 0; a < nd; a++) {
        const th = Math.tanh(beta * (xt[a] - ETA));
        if (col && full[col[a]]) { out[a] = 1; continue; }
        out[a] = (t0 + th) / den;
        if (slopes) dq[a] = beta * (1 - th * th) / den;
      }
    }
    if (na > 1) for (let a = 0; a < nd; a++) { let v = pq[a]; for (let q = 1; q < na; q++) v *= pq[q * nd + a]; xP[a] = v; }
  };
  const compliance = () => { let c = 0; for (let d = 0; d < u.length; d++) c += p.f[d] * u[d]; return c; };
  // Stiffness of the whole part on this grid: what the reported stiffness change compares with.
  setE(null);
  solver.solve(p.f, u, tol);
  const cFull = compliance();
  u.fill(0);
  const steps: TopoStep[] = [], out = () => {
    const xs = new Float32Array(ne);
    for (let e = 0; e < ne; e++) if (p.kind[e] === 2) xs[e] = 1;
    for (let a = 0; a < nd; a++) xs[F.design[a]] = xP[a];
    return xs;
  };
  let change = 1, it = 0, c = 0, stopped = false, settled = false;
  for (;;) {
    if (!(change > stop && !settled && it < maxIt && (!beta || it - stage < PROJECT_STEPS))) {
      // The plain run or a stage has ended: sharpen once more, or finish.
      if (!s.project || beta >= s.project || it >= maxIt) break;
      beta = beta ? Math.min(s.project, beta * 2) : 1;
      stage = it;
      change = 1;
      settled = false;
      phys(x, true);
    }
    it++;
    setE(xP);
    const st = solver.solve(p.f, u, tol);
    c = compliance();
    solver.energies(u, ce);
    for (let q = 0; q < na; q++) {
      const tq = part(tmp, q), nq = part(xn, q), dq = part(dP, q);
      for (let a = 0; a < nd; a++) {
        // the other axes' fields: what this axis' field is multiplied by
        let rest = 1;
        if (na > 1) for (let r = 0; r < na; r++) if (r !== q) rest *= pq[r * nd + a];
        if (na > 1) {
          tq[a] = -penal * xP[a] ** (penal - 1) * (E0 - Emin) * ce[F.design[a]] * dq[a] * rest;
          nq[a] = dq[a] * rest;
        } else {
          tq[a] = -penal * xP[a] ** (penal - 1) * (E0 - Emin) * ce[F.design[a]] * dq[a];
          nq[a] = dq[a];
        }
      }
      level(tq, q);
      level(nq, q);
      filter(tq, part(dc, q), true);
      filter(nq, part(dv, q), true);
    }
    if (vf >= 1) { xn.fill(1); }
    else {
      let l1 = 0, l2 = 1e9 * E0;
      while ((l2 - l1) / (l1 + l2) > 1e-3) {
        const lm = 0.5 * (l1 + l2);
        for (let a = 0; a < nv; a++) {
          const be = dv[a] > 0 ? Math.sqrt(Math.max(0, -dc[a] / dv[a] / lm)) : 1;
          xn[a] = Math.max(0, Math.max(x[a] - move, Math.min(1, Math.min(x[a] + move, x[a] * be))));
        }
        phys(xn, false);
        let sum = 0;
        for (let a = 0; a < nd; a++) sum += xP[a];
        if (sum > goal) l1 = lm; else l2 = lm;
      }
    }
    change = 0;
    for (let a = 0; a < nv; a++) { change = Math.max(change, Math.abs(xn[a] - x[a])); x[a] = xn[a]; }
    phys(x, true);
    let sum = nKeep;
    for (let a = 0; a < nd; a++) sum += xP[a];
    const step: TopoStep = { it, c, vol: sum / nPart, change, cg: st.iterations };
    steps.push(step);
    if (s.settle && it - stage > SETTLE_RUN && Math.abs(step.vol - s.target) <= 0.01) {
      let most = 0;
      for (let q = steps.length - 1 - SETTLE_RUN; q < steps.length - 1; q++) most = Math.max(most, Math.abs(steps[q].c - c) / c);
      settled = most < s.settle;
    }
    if (onStep && onStep(step, out()) === false) { stopped = true; break; }
  }
  let vol = nKeep;
  for (let a = 0; a < nd; a++) vol += xP[a];
  // With several tool axes: each axis' own field over the elements (1 in kept ones), for the pockets of that axis.
  const fields = na > 1 ? axes.map((_, q) => {
    const xs = new Float32Array(ne);
    for (let e = 0; e < ne; e++) if (p.kind[e] === 2) xs[e] = 1;
    for (let a = 0; a < nd; a++) xs[F.design[a]] = pq[q * nd + a];
    return xs;
  }) : undefined;
  return { x: out(), steps, cFull, c, vol: vol / nPart, converged: !stopped && (change <= stop || settled), u, ...(fields ? { fields } : {}) };
}
