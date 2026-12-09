// Flow analysis (FL0): benchmark problems shared by the unit tests and the benches.
import { buildMesh, wallAt } from "./mesh";
import { sampler, type FlowBc, type FlowProblem, type FlowFields } from "./solve";

const WALL: FlowBc = { kind: "wall" }, EMPTY: FlowBc = { kind: "empty" };

/**
 * Backward-facing step of Armaly et al. (1983): inlet channel 5.2 mm above a 4.9 mm step, 10.1 mm after it.
 * Re = mean inlet speed × twice the inlet height / kinematic viscosity. `ny` root cells across the outlet channel
 * (the step's top lies on a grid line, so the heights are met within a cell's rounding), `L` step heights after
 * the step, `lead` of inlet channel before it; `level` = splits at the walls.
 */
export function stepProblem(Re: number, ny: number, L = 20, lead = 5, level = 0) {
  const S = 4.9e-3, hin = 5.2e-3, nu = 1.5e-5, rho = 1.2, Um = Re * nu / (2 * hin);
  const nS = Math.max(1, Math.round(ny * S / (S + hin))), h = S / nS, nl = Math.round(lead * S / h), nx = nl + Math.round(L * S / h), x0 = nl * h, hi = (ny - nS) * h;
  const mesh = buildMesh({ n: [nx, ny, 1], h: [h, h, h], o: [0, 0, 0] }, { fluid: (x, y) => x > x0 || y > S, wallLevel: level });
  const prof = (_x: number, y: number) => { const t = Math.min(Math.max(y - S, 0), hi); return [6 * Um * t * (hi - t) / (hi * hi), 0, 0] as const; };
  const pb: FlowProblem = { mesh, rho, mu: rho * nu, bc: [{ kind: "inlet", u: prof }, { kind: "outlet", p: 0 }, WALL, WALL, EMPTY, EMPTY] };
  return { pb, S, Um, x0, h: h / (1 << level) };
}

/**
 * Where the shear on the low y wall turns forward for the last time (m), looking from `from` on in steps of `h`,
 * the wall cells' size: the shear from the wall and the two cell rows above it (second order).
 */
export function reattachment(pb: FlowProblem, r: FlowFields, from: number, h: number): number {
  const u = sampler(pb.mesh, r.u), b = pb.mesh.box, y0 = b.o[1], end = b.o[0] + b.n[0] * b.h[0];
  let x = 0, prev = 0, px = 0;
  for (let s = from + h / 2; s < end; s += h) {
    const t = 9 * u(s, y0 + h / 2, b.o[2]) - u(s, y0 + 1.5 * h, b.o[2]);
    if (prev < 0 && t >= 0) x = px + (s - px) * prev / (prev - t);
    prev = t; px = s;
  }
  return x;
}

/**
 * A sphere of diameter 1 in a uniform stream along x, a quarter of it: the sphere's centre lies on the low y and
 * low z faces, which nothing crosses (symmetry), as the far faces. `per` = root cells per diameter, `level` =
 * splits at the sphere; the box is `side` diameters to each side and ahead, twice that behind.
 */
export function sphereProblem(Re: number, per: number, level = 0, side = 4) {
  const h = 1 / per;
  const mesh = buildMesh({ n: [Math.round(3 * side * per), Math.round(side * per), Math.round(side * per)], h: [h, h, h], o: [-side, 0, 0] },
    { fluid: (x, y, z) => x * x + y * y + z * z > 0.25, wallLevel: level });
  const pb: FlowProblem = { mesh, rho: 1, mu: 1 / Re, bc: [{ kind: "inlet", u: [1, 0, 0] }, { kind: "outlet", p: 0 }, EMPTY, EMPTY, EMPTY, EMPTY] };
  // Dynamic pressure × the quarter of the frontal area in the box.
  return { pb, q: 0.5 * Math.PI / 16 };
}

/**
 * Cylinder in a channel, Schäfer & Turek (1996) 2D-1 at Re 20: channel 2.2 × 0.41 m, cylinder of 0.1 m at
 * (0.2, 0.2), parabolic inlet with 0.3 m/s at the middle. `per` root cells per diameter, `level` splits at the
 * cylinder. `q` turns a force into a coefficient.
 */
export function cylinderProblem(per: number, level = 0, buffer = 1, Um = 0.3) {
  const D = 0.1, h = D / per, H = 0.41, Lx = 2.2, nx = Math.round(Lx / h), ny = Math.round(H / h);
  const mesh = buildMesh({ n: [nx, ny, 1], h: [Lx / nx, H / ny, h], o: [0, 0, 0] },
    { fluid: (x, y) => (x - 0.2) ** 2 + (y - 0.2) ** 2 > (D / 2) ** 2, k: 16, wallLevel: level, buffer });
  const pb: FlowProblem = { mesh, rho: 1, mu: 1e-3, bc: [{ kind: "inlet", u: (_x, y) => [4 * Um * y * (H - y) / (H * H), 0, 0] }, { kind: "outlet", p: 0 }, WALL, WALL, EMPTY, EMPTY] };
  return { pb, q: 0.5 * (2 * Um / 3) ** 2 * D * h, D };
}

/**
 * Turbulent flow between two plates 2 apart, the lower half (the top face is the mid-plane): mean speed 1,
 * Re = mean speed × whole height / kinematic viscosity. `ny` root cells across the half height, `level` splits
 * at the wall; root cells are `stretch` times as long as high, the channel `L` half heights long.
 */
export function channelProblem(Re: number, ny: number, level = 0, L = 300, stretch = 8) {
  const h = 1 / ny, nx = Math.round(L / (stretch * h));
  const mesh = buildMesh({ n: [nx, ny, 1], h: [L / nx, h, h], o: [0, 0, 0] },
    level ? { maxLevel: level, refine: (_x, y, _z, _s, l) => y < h * 2 ** -l * 2.5 } : {});
  const pb: FlowProblem = { mesh, rho: 1, mu: 2 / Re, bc: [{ kind: "inlet", u: [1, 0, 0] }, { kind: "outlet", p: 0 }, WALL, EMPTY, EMPTY, EMPTY], turbulence: {} };
  return { pb, L };
}

/**
 * Turbulent flow in a round pipe of diameter 1 along x, a quarter of it (nothing crosses the low y and z faces):
 * mean speed 1, Re = 1 / kinematic viscosity. `nr` root cells across the radius, `level` splits at the wall.
 */
export function pipeProblem(Re: number, nr: number, level = 0, L = 150, stretch = 8) {
  const h = 0.5 / nr, nx = Math.round(L / (stretch * h));
  const mesh = buildMesh({ n: [nx, nr + 1, nr + 1], h: [L / nx, h, h], o: [0, 0, 0] }, { fluid: (_x, y, z) => y * y + z * z < 0.25, wallLevel: level });
  const pb: FlowProblem = { mesh, rho: 1, mu: 1 / Re, bc: [{ kind: "inlet", u: [1, 0, 0] }, { kind: "outlet", p: 0 }, EMPTY, EMPTY, EMPTY, EMPTY], turbulence: {} };
  return { pb, L };
}

/**
 * Turbulent backward-facing step, step height 1 and free-stream speed 1. Default: Jovic & Driver (1994),
 * Re 5,100, a channel 5 high opening to 6 whose top face is the tunnel's mid-plane, the boundary layer grown
 * over `lead` step heights of floor to about 1.2 thick at the step, as measured. `ds`: Driver & Seegmiller
 * (1985), Re 36,000, 8 high opening to 9 under a wall, 110 of floor ahead (boundary layer 1.5). `per` root cells
 * per step height, split `level` times around the step and the bubble; `L` step heights after the step.
 */
export function turbulentStepProblem(per: number, level = 1, L = 30, ds = false, lead = ds ? 110 : 37) {
  const h = 1 / per, x0 = lead, H = ds ? 8 : 5;
  const mesh = buildMesh({ n: [Math.round((lead + L) * per), (H + 1) * per, 1], h: [h, h, h], o: [0, 0, 0] }, {
    fluid: (x, y) => x > x0 || y > 1, maxLevel: level,
    refine: (x, y) => x > x0 - 2 && x < x0 + 12 && y < 2.5,
  });
  const pb: FlowProblem = { mesh, rho: 1, mu: 1 / (ds ? 36000 : 5100), bc: [{ kind: "inlet", u: [1, 0, 0] }, { kind: "outlet", p: 0 }, WALL, ds ? WALL : EMPTY, EMPTY, EMPTY], turbulence: { intensity: 0.03 } };
  return { pb, x0, h: h / (1 << level) };
}

/** A sphere of diameter d (mm) as triangles: an octahedron split `n` times. */
export function sphereTris(d: number, n = 4): Float64Array {
  let T: number[][][] = [];
  const V = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  for (const [a, b, c] of [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]]) T.push([V[a], V[b], V[c]]);
  const mid = (p: number[], q: number[]) => { const m = [p[0] + q[0], p[1] + q[1], p[2] + q[2]], l = Math.hypot(m[0], m[1], m[2]); return [m[0] / l, m[1] / l, m[2] / l]; };
  for (let k = 0; k < n; k++) { const N: number[][][] = []; for (const [a, b, c] of T) { const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a); N.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]); } T = N; }
  return Float64Array.from(T.flat(2).map(x => x * d / 2));
}

/** A box lo..hi (mm) as 12 triangles. */
export function boxTris(lo: number[], hi: number[]): Float64Array {
  const P = (i: number) => [i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]], t: number[] = [];
  for (const [a, b, c, d] of [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]]) t.push(...P(a), ...P(b), ...P(c), ...P(a), ...P(c), ...P(d));
  return Float64Array.from(t);
}

/**
 * Heated square cavity of de Vahl Davis (1983): air (Pr 0.71) between a warm wall (low x, T = 1) and a cool one
 * (high x, T = 0), floor and ceiling insulated, gravity along −y. Side 1, ρ = cp = β = g = ΔT = 1, so
 * ν = √(Pr / Ra) and the conductivity ν / Pr. `nu(r)` = the mean Nusselt number of the warm and the cool wall.
 */
export function heatedCavityProblem(Ra: number, n: number, level = 0, Pr = 0.71) {
  const h = 1 / n, nu = Math.sqrt(Pr / Ra), k = nu / Pr;
  const mesh = buildMesh({ n: [n, n, 1], h: [h, h, h], o: [0, 0, 0] }, { fluid: () => true, wallLevel: level });
  const pb: FlowProblem = { mesh, rho: 1, mu: nu, bc: [WALL, WALL, WALL, WALL, EMPTY, EMPTY],
    heat: { cp: 1, k, t0: 0.5, beta: 1, g: [0, -1, 0], bc: [{ kind: "temp", T: 1 }, { kind: "temp", T: 0 }] } };
  return { pb, k, depth: h, nusselt: (patch: Float64Array) => [patch[0] / (k * h), -patch[1] / (k * h)] as const };
}

/** Outline of a NACA four-digit profile ("2412"): `n` points per side as [x, z] over a unit chord, from the trailing edge over the top to the nose and back underneath; the trailing edge is closed. */
export function nacaOutline(code: string, n = 80): [number, number][] {
  const m = Number(code[0]) / 100, p = Number(code[1]) / 10, t = Number(code.slice(2)) / 100;
  const up: [number, number][] = [], dn: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const x = 0.5 * (1 - Math.cos(Math.PI * i / n));
    const yt = 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
    let yc = 0, dy = 0;
    if (m > 0) { if (x < p) { yc = m / (p * p) * (2 * p * x - x * x); dy = 2 * m / (p * p) * (p - x); } else { yc = m / ((1 - p) ** 2) * (1 - 2 * p + 2 * p * x - x * x); dy = 2 * m / ((1 - p) ** 2) * (p - x); } }
    const th = Math.atan(dy);
    up.push([x - yt * Math.sin(th), yc + yt * Math.cos(th)]); dn.push([x + yt * Math.sin(th), yc - yt * Math.cos(th)]);
  }
  // top from the trailing edge to the nose (n + 1 points), then underneath back to just before the trailing edge
  return [...up.reverse(), ...dn.slice(1, n)];
}

/** A straight wing of a NACA four-digit profile as triangles: chord (mm) along X from 0, thickness along Z, span (mm) along Y about 0. */
export function nacaWing(code: string, chord: number, span: number, n = 80): Float64Array {
  const o = nacaOutline(code, n), N = o.length, T: number[] = [], y0 = -span / 2, y1 = span / 2;
  const P = (i: number, y: number) => [o[i % N][0] * chord, y, o[i % N][1] * chord];
  for (let i = 0; i < N; i++) T.push(...P(i, y0), ...P(i + 1, y0), ...P(i + 1, y1), ...P(i, y0), ...P(i + 1, y1), ...P(i, y1));
  // the ends: strips between the top and the bottom of the outline (point i on the top faces point N - i underneath)
  for (const y of [y0, y1]) for (let i = 0; i < n; i++) { const a = i, b = i + 1, c = (N - 1 - i) % N, d = (N - i) % N; T.push(...P(a, y), ...P(b, y), ...P(d, y)); if (c !== b) T.push(...P(b, y), ...P(c, y), ...P(d, y)); }
  return Float64Array.from(T);
}

/**
 * Turbulent flow between two plates 2 apart, turned by `deg` through a grid of cubes, so both walls are walls
 * inside cells (the check that cut-cell wall friction does not depend on how the wall crosses the cells).
 * `cf(r)` = friction coefficient from the pressure fall along the middle between 0.6 L and 0.9 L.
 */
export function tiltedChannelProblem(deg: number, o: { Re?: number; ny?: number; L?: number; shift?: number; band?: number; link?: number; kwall?: boolean; even?: number; pgrad?: boolean } = {}) {
  const Re = o.Re ?? 50000, ny = o.ny ?? 10, L = o.L ?? 120, a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), h = 1 / ny;
  const along = (x: number, y: number) => x * c + y * s, across = (x: number, y: number) => -x * s + y * c;
  const corners = [[0, -1], [0, 1], [L, -1], [L, 1]].map(([t, n]) => [t * c - n * s, t * s + n * c]);
  const lo = [Math.min(...corners.map(p => p[0])), Math.min(...corners.map(p => p[1]))], hi = [Math.max(...corners.map(p => p[0])), Math.max(...corners.map(p => p[1]))];
  // the openings must not lie on grid planes
  const org: [number, number, number] = [lo[0] - 2.37 * h, Math.floor(lo[1] / h) * h - 2 * h - (o.shift ?? 0) * h, 0];
  const n: [number, number, number] = [Math.ceil((hi[0] - org[0]) / h) + 3, Math.ceil((hi[1] - org[1]) / h) + 2, 1];
  const mesh = buildMesh({ n, h: [h, h, h], o: org }, {
    fluid: (x, y) => Math.abs(across(x, y)) < 1 && along(x, y) > 0 && along(x, y) < L, region: true,
    openings: [{ o: [0, 0, 0], n: [-c, -s, 0] }, { o: [L * c, L * s, 0], n: [c, s, 0] }],
  });
  const pb: FlowProblem = { mesh, rho: 1, mu: 2 / Re, bc: [WALL, WALL, WALL, WALL, EMPTY, EMPTY, { kind: "inlet", u: [c, s, 0] }, { kind: "outlet", p: 0 }],
    turbulence: { band: o.band, link: o.link, kwall: o.kwall, even: o.even, pgrad: o.pgrad } };
  const at = (f: (x: number, y: number, z: number) => number, t: number, nn: number) => f(t * c - nn * s, t * s + nn * c, h / 2);
  const cf = (r: { p: Float64Array }) => { const p = sampler(mesh, r.p); return (at(p, 0.6 * L, 0) - at(p, 0.9 * L, 0)) / (0.3 * L) / 0.5; };
  return { pb, L, cf, dean: 0.073 * Re ** -0.25, at, dir: [c, s] };
}

/**
 * Womersley's oscillating laminar flow between plates at a given flow rate (half height h, wall at s = h): the complex
 * ratio of the oscillating speed at distance s from the centre to the oscillating mean speed, α = h·√(ω/ν).
 */
type C = [number, number];
const div = (a: C, b: C): C => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
const cexp = (a: C): C => [Math.exp(a[0]) * Math.cos(a[1]), Math.exp(a[0]) * Math.sin(a[1])];
const cosh = (a: C): C => { const p = cexp(a), q = cexp([-a[0], -a[1]]); return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; };
const sinh = (a: C): C => { const p = cexp(a), q = cexp([-a[0], -a[1]]); return [(p[0] - q[0]) / 2, (p[1] - q[1]) / 2]; };

/** Complex ratio of the oscillating speed at distance s from the centre to the oscillating mean speed (half height h). */
export function womersley(alpha: number, s: number, h = 1): C {
  const kh: C = [alpha / Math.SQRT2, alpha / Math.SQRT2], ks: C = [kh[0] * s / h, kh[1] * s / h];
  const top: C = [1 - div(cosh(ks), cosh(kh))[0], -div(cosh(ks), cosh(kh))[1]];
  const t = div(div(sinh(kh), cosh(kh)), kh), bot: C = [1 - t[0], -t[1]];
  return div(top, bot);
}


/**
 * Flow between two cylinders about z (r1 < r < r2), one layer of cells: the inner one turns at Ω (rad/s), the outer
 * one at `outer` × Ω. `zone` = cells within this radius turn with the frame (MRF) at `frame` × Ω (0 = no zone).
 * Exact laminar answer (Taylor-Couette): u_θ = A r + B / r, torque per length on the inner cylinder 4πμ(Ω1 − Ω2) r1² r2² / (r2² − r1²).
 */
export function couetteProblem(o: { per?: number; r1?: number; r2?: number; omega?: number; outer?: number; zone?: number; frame?: number; Re?: number; level?: number; shift?: number } = {}) {
  const r1 = o.r1 ?? 0.5, r2 = o.r2 ?? 1, W = o.omega ?? 1, W2 = (o.outer ?? 0) * W, per = o.per ?? 10, h = (r2 - r1) / per;
  const nu = W * r1 * (r2 - r1) / (o.Re ?? 10), n = Math.ceil(2.2 * r2 / h), s = (o.shift ?? 0.37) * h;
  const mesh = buildMesh({ n: [n, n, 1], h: [h, h, h], o: [-n * h / 2 + s, -n * h / 2 + 0.6 * s, 0] },
    { fluid: (x, y) => { const r = Math.hypot(x, y); return r > r1 && r < r2; }, wallLevel: o.level ?? 0, k: 16 });
  const mid = (r1 + r2) / 2, wallVel = new Float64Array(3 * mesh.nc), wallSpin = new Float64Array(3 * mesh.nc);
  for (let c = 0; c < mesh.nc; c++) {
    if (!mesh.wallA[c]) continue;
    const x = wallAt(mesh, c, 0), y = wallAt(mesh, c, 1);
    const w = Math.hypot(x, y) < mid ? W : W2;
    wallVel[3 * c] = -w * y; wallVel[3 * c + 1] = w * x; wallSpin[3 * c + 2] = w;
  }
  const pb: FlowProblem = { mesh, rho: 1, mu: nu, bc: [WALL, WALL, WALL, WALL, EMPTY, EMPTY], wallVel, wallSpin };
  if (o.zone) {
    const cell = new Uint8Array(mesh.nc);
    for (let c = 0; c < mesh.nc; c++) if (Math.hypot(mesh.cx[3 * c], mesh.cx[3 * c + 1]) < o.zone) cell[c] = 1;
    pb.frames = { cell, list: [{ omega: [0, 0, (o.frame ?? 1) * W], origin: [0, 0, 0] }] };
  }
  const k = r1 * r1 * r2 * r2 / (r2 * r2 - r1 * r1), A = (W2 * r2 * r2 - W * r1 * r1) / (r2 * r2 - r1 * r1), B = (W - W2) * k;
  /** Exact torque per length on the inner cylinder (N·m/m, the fluid's on it). */
  const torque = -4 * Math.PI * nu * (W - W2) * k;
  return { pb, h, mid, torque, speed: (r: number) => A * r + B / r };
}

/** A tube along z made of triangles: outer radius R, bore r, length L (mm); faces 0 = bore, 1 = outside, 2 = bottom ring, 3 = top ring. */
export function tubeTris(R: number, r: number, L: number, n = 48) {
  const t: number[] = [], f: number[] = [];
  const tri = (a: number[], b: number[], c: number[], face: number) => { t.push(...a, ...b, ...c); f.push(face); };
  for (let i = 0; i < n; i++) {
    const a0 = 2 * Math.PI * i / n, a1 = 2 * Math.PI * (i + 1) / n, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
    const P = (q: number, c: number, s: number, z: number) => [q * c, q * s, z];
    tri(P(r, c0, s0, 0), P(r, c0, s0, L), P(r, c1, s1, L), 0); tri(P(r, c0, s0, 0), P(r, c1, s1, L), P(r, c1, s1, 0), 0);
    tri(P(R, c0, s0, 0), P(R, c1, s1, L), P(R, c0, s0, L), 1); tri(P(R, c0, s0, 0), P(R, c1, s1, 0), P(R, c1, s1, L), 1);
    tri(P(r, c0, s0, 0), P(r, c1, s1, 0), P(R, c1, s1, 0), 2); tri(P(r, c0, s0, 0), P(R, c1, s1, 0), P(R, c0, s0, 0), 2);
    tri(P(r, c0, s0, L), P(R, c1, s1, L), P(r, c1, s1, L), 3); tri(P(r, c0, s0, L), P(R, c0, s0, L), P(R, c1, s1, L), 3);
  }
  return { tris: Float64Array.from(t), face: Int32Array.from(f), lo: [-R, -R, 0], hi: [R, R, L] };
}
