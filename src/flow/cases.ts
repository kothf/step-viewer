// Flow analysis (FL0): benchmark problems shared by the unit tests and the benches.
import type { FlowGrid, FlowProblem } from "./fv";
import { cutCells } from "./cut";

/**
 * Backward-facing step of Armaly et al. (1983): inlet channel 5.2 mm above a 4.9 mm step, 10.1 mm after it.
 * Re = mean inlet speed × twice the inlet height / kinematic viscosity. The box starts at the step, where the
 * inlet channel's parabola enters above it; `L` = length after the step in step heights, `ny` cells across the outlet channel, `lead` = step
 * heights of inlet channel before the step (0 = none); `x0` = where the step is.
 */
export function stepProblem(Re: number, ny: number, L = 30, lead = 0): { pb: FlowProblem; S: number; Um: number; x0: number } {
  const S = 4.9e-3, hin = 5.2e-3, nu = 1.5e-5, rho = 1.2, Um = Re * nu / (2 * hin);
  // With an inlet channel (`lead` step heights of it) the step's top lies on a grid line.
  const nS = Math.max(1, Math.round(ny * S / (S + hin))), hy = lead ? S / nS : (S + hin) / ny;
  const nl = Math.round(lead * S / hy), nx = nl + Math.round(L * S / hy), x0 = nl * hy;
  const g: FlowGrid = { n: [nx, ny, 1], h: [hy, hy, hy], o: [0, 0, 0] };
  if (nl) {
    g.solid = new Uint8Array(nx * ny);
    for (let j = 0; j < nS; j++) for (let i = 0; i < nl; i++) g.solid[i + nx * j] = 1;
  }
  const top = lead ? S + (ny - nS) * hy : S + hin, hi = top - S;
  // Integral of the parabola from the step's top to y, so each inlet cell gets its exact mean.
  const F = (y: number) => { const t = Math.min(Math.max(y - S, 0), hi); return 6 * Um * (hi * t * t / 2 - t * t * t / 3) / (hi * hi); };
  const prof = (_x: number, y: number) => { const y0 = Math.floor(y / hy + 1e-9) * hy; return [(F(y0 + hy) - F(y0)) / hy, 0, 0] as const; };
  return { pb: { grid: g, rho, mu: rho * nu, bc: [{ kind: "inlet", u: prof }, { kind: "outlet", p: 0 }, { kind: "wall" }, { kind: "wall" }, { kind: "empty" }, { kind: "empty" }] }, S, Um, x0 };
}

/** Where the flow along the low-y wall turns forward for the last time (m from the box's low x face). */
export function reattachment(g: FlowGrid, u: Float64Array, from = 0): number {
  const nx = g.n[0];
  let x = 0;
  for (let i = Math.round(from / g.h[0]); i + 1 < nx; i++) {
    const a = u[i], b = u[i + 1];
    if (a < 0 && b >= 0) x = g.o[0] + (i + 0.5 + a / (a - b)) * g.h[0];
  }
  return x;
}

/**
 * A sphere of diameter 1 in a uniform stream along x, a quarter of it: the sphere's centre lies on the low y and
 * low z faces, which nothing crosses (symmetry), as the far faces. `per` = cells per diameter; the box is
 * `up` diameters ahead of the centre, `down` behind and `side` to each side.
 */
export function sphereProblem(Re: number, per: number, up = 4, down = 8, side = 4): { pb: FlowProblem; q: number } {
  const h = 1 / per, g: FlowGrid = { n: [Math.round((up + down) * per), Math.round(side * per), Math.round(side * per)], h: [h, h, h], o: [-up, 0, 0] };
  cutCells(g, (x, y, z) => x * x + y * y + z * z > 0.25, 8);
  const e = { kind: "empty" } as const;
  // Dynamic pressure × the quarter of the frontal area in the box.
  return { pb: { grid: g, rho: 1, mu: 1 / Re, bc: [{ kind: "inlet", u: [1, 0, 0] }, { kind: "outlet", p: 0 }, e, e, e, e] }, q: 0.5 * Math.PI / 16 };
}
