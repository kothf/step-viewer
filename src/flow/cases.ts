// Flow analysis (FL0): benchmark problems shared by the unit tests and the benches.
import { buildMesh } from "./mesh";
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
export function cylinderProblem(per: number, level = 0, buffer = 1) {
  const D = 0.1, h = D / per, H = 0.41, Lx = 2.2, Um = 0.3, nx = Math.round(Lx / h), ny = Math.round(H / h);
  const mesh = buildMesh({ n: [nx, ny, 1], h: [Lx / nx, H / ny, h], o: [0, 0, 0] },
    { fluid: (x, y) => (x - 0.2) ** 2 + (y - 0.2) ** 2 > (D / 2) ** 2, k: 16, wallLevel: level, buffer });
  const pb: FlowProblem = { mesh, rho: 1, mu: 1e-3, bc: [{ kind: "inlet", u: (_x, y) => [4 * Um * y * (H - y) / (H * H), 0, 0] }, { kind: "outlet", p: 0 }, WALL, WALL, EMPTY, EMPTY] };
  return { pb, q: 0.5 * (2 * Um / 3) ** 2 * D * h, D };
}
