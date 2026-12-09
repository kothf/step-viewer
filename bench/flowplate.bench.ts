// Verification V4 (docs/FRS-verification.md §9.4): transition on a flat plate, method M-B. A plate of length 1 starts
// at the inlet (speed 1, Re on the length = PL_RE); the laminar boundary layer is marched along it by Thwaites'
// method from the edge speed the solver gives, transition is placed where Reθ reaches Abu-Ghannam & Shaw's onset
// for the free-stream turbulence, and upstream of it the wall takes the march's laminar shear and the turbulence
// model makes no eddy viscosity in the layer. Friction along the plate against Blasius and the turbulent correlation.
//   node bench/run.mjs bench/flowplate.bench.ts
//   PL_RE (1.5e6), PL_TU % (3.3), PL_PER root cells per length (24), PL_WALL wall splits (1), PL_IT (1500),
//   PL_MODE free | turb | lam (free), PL_CSV = file for x, Cf, Rex, PL_KWALL=1 (`Turbulence.kwall`), PL_PGRAD=1, PL_EVEN
import { writeFileSync } from "node:fs";
import { buildMesh } from "../src/flow/mesh";
import { solveFlow, type FlowProblem, type FlowBc } from "../src/flow/solve";

const Re = +(process.env.PL_RE ?? 1.5e6), tu = +(process.env.PL_TU ?? 3.3), per = +(process.env.PL_PER ?? 24);
const lev = +(process.env.PL_WALL ?? 1), iters = +(process.env.PL_IT ?? 1500), mode = process.env.PL_MODE ?? "free";
const L = 1.2, H = 0.3, h = 1 / per, nu = 1 / Re;
const mesh = buildMesh({ n: [Math.round(L / h), Math.round(H / h), 1], h: [h, h, h], o: [0, 0, 0] },
  lev ? { maxLevel: lev, refine: (_x, y, _z, s) => y < 1.5 * s } : {});
const WALL: FlowBc = { kind: "wall" }, EMPTY: FlowBc = { kind: "empty" };

// Abu-Ghannam & Shaw (1980): onset Reθ with the pressure gradient parameter λ = θ²/ν dUe/dx, Tu in %.
export function onsetReTheta(tuPct: number, lam: number): number {
  const l = Math.max(-0.1, Math.min(0.1, lam));
  const F = l <= 0 ? 6.91 + 12.75 * l + 63.64 * l * l : 6.91 + 2.48 * l - 12.27 * l * l;
  return Math.max(163 + Math.exp(F - F / 6.91 * tuPct), 163);
}

// The bottom wall faces, sorted along x; the column of cells above each for the edge speed.
const faces: number[] = [];
for (let i = 0; i < mesh.nb; i++) if (mesh.bpatch[i] === 2) faces.push(i);
faces.sort((a, b) => mesh.bx[3 * a] - mesh.bx[3 * b]);
const tauLam = new Float64Array(mesh.nb).fill(NaN), lamCells = new Uint8Array(mesh.nc);
let thOn = 0, xOn = mode === "lam" ? Infinity : mode === "turb" ? 0 : NaN;
const edge = (u: Float64Array, x: number) => {
  // edge speed: the largest speed in the column below a quarter of the height
  let best = 0;
  for (let c = 0; c < mesh.nc; c++) {
    const cx = mesh.cx[3 * c], s = mesh.cs[3 * c];
    if (Math.abs(cx - x) <= s / 2 && mesh.cx[3 * c + 1] < H / 4) best = Math.max(best, u[c]);
  }
  return best || 1;
};

function march(u: Float64Array) {
  // Thwaites: θ² Ue⁶ = 0.45 ν ∫ Ue⁵ dx; ℓ(λ) = (λ + 0.09)^0.62; τ = μ Ue ℓ / θ.
  let I = 0, xp = 0, Up = edge(u, mesh.bx[3 * faces[0]]), on = Infinity, gp = -1;
  const xs: number[] = [], th: number[] = [];
  for (const i of faces) {
    const x = mesh.bx[3 * i], Ue = edge(u, x);
    I += 0.5 * (Ue ** 5 + Up ** 5) * (x - xp);
    const t2 = 0.45 * nu * I / Ue ** 6, t = Math.sqrt(t2), dU = x > xp ? (Ue - Up) / (x - xp) : 0, lam = t2 * dU / nu;
    const ell = Math.pow(Math.max(lam + 0.09, 1e-4), 0.62);
    // onset between faces: where Reθ − Reθs crosses zero, linear between the two faces
    const g = Ue * t / nu - onsetReTheta(tu, lam);
    if (mode === "free" && on === Infinity && g >= 0) { on = gp < 0 && x > xp ? xp + (x - xp) * -gp / (g - gp) : x; thOn = t; }
    gp = g;
    const lamHere = mode === "lam" || (mode === "free" && on === Infinity);
    tauLam[i] = lamHere ? nu * Ue * ell / t : NaN;
    xs.push(x); th.push(t); xp = x; Up = Ue;
  }
  if (mode === "free") xOn = on;
  lamCells.fill(0);
  if (mode !== "turb") for (let c = 0; c < mesh.nc; c++) {
    const x = mesh.cx[3 * c], y = mesh.cx[3 * c + 1];
    const d99 = 5 * x / Math.sqrt(Math.max(x * Re, 1));
    if (x < xOn && y < 2 * d99 + mesh.cs[3 * c]) lamCells[c] = 1;
  }
}

const pb: FlowProblem = {
  mesh, rho: 1, mu: nu,
  bc: [{ kind: "inlet", u: [1, 0, 0] }, { kind: "outlet", p: 0 }, WALL, EMPTY, EMPTY, EMPTY],
  turbulence: { intensity: tu / 100, kwall: process.env.PL_KWALL === "1", pgrad: process.env.PL_PGRAD === "1", even: +(process.env.PL_EVEN ?? 0) || undefined, laminar: mode === "turb" ? undefined : { wall: (_c, i) => i >= 0 ? tauLam[i] : NaN, cells: lamCells } },
};
const t0 = Date.now();
let u0: Float64Array | null = null;
const r = solveFlow(pb, {
  iterations: iters, tol: 1e-6, alphaU: 0.7,
  onIteration: (it, res, now) => {
    if (mode !== "turb" && (it < 20 || it % 10 === 0)) march(now.u);
    if (it % 100 === 0) console.log(it, res.u.toExponential(2), res.mass.toExponential(2), "onset x", xOn.toFixed(3));
    u0 = now.u;
  },
});
if (u0 && mode !== "turb") march(r.u);

// Friction along the plate from the solver's wall viscosity: τ = μ_wall u / d of each wall face's cell.
const rows: string[] = ["x,Rex,Cf,blasius,turb"];
let lamErr = 0, nl = 0, turbErr = 0, nt = 0;
for (const i of faces) {
  const x = mesh.bx[3 * i];
  if (x <= 0 || x > 1) continue;
  const c = mesh.bcell[i], tw = r.muB[i] * r.u[c] / mesh.bd[i], cf = 2 * tw, rex = x * Re;
  // turbulent reference from a virtual origin: the turbulent layer (Reθ = 0.037 Re^0.8) has the march's θ at onset
  const rv = isFinite(xOn) && xOn > 0 ? rex - xOn * Re + (thOn * Re / 0.037) ** 1.25 : rex;
  const bl = 0.664 / Math.sqrt(rex), tb = 0.0592 * Math.max(rv, 1) ** -0.2;
  rows.push(`${x.toFixed(4)},${rex.toFixed(0)},${cf.toExponential(4)},${bl.toExponential(4)},${tb.toExponential(4)}`);
  if (rex > 2e4 && x < (isFinite(xOn) ? xOn : 1) - 2 * h) { lamErr = Math.max(lamErr, Math.abs(cf / bl - 1)); nl++; }
  if (isFinite(xOn) && x > xOn + 0.2 && x <= 1 && rv > 3e5) { turbErr = Math.max(turbErr, Math.abs(cf / tb - 1)); nt++; }
}
if (process.env.PL_CSV) writeFileSync(process.env.PL_CSV, rows.join("\n"));
const ag = 163 + Math.exp(6.91 - tu), my = 400 * tu ** -0.625;
const band = [Math.min(ag, my) / 0.664, Math.max(ag, my) / 0.664].map(v => v * v);
const rexOn = xOn * Re;
console.log(`cells ${mesh.nc} it ${r.iterations} conv ${r.converged} ${((Date.now() - t0) / 1000).toFixed(1)} s  mode ${mode} Tu ${tu} %`);
console.log(`onset Rex ${isFinite(rexOn) ? rexOn.toExponential(3) : "none"}  band ${band.map(v => v.toExponential(2)).join("..")}  widened ${(band[0] * 0.75).toExponential(2)}..${(band[1] * 1.25).toExponential(2)}  AT-TR-2 ${rexOn >= band[0] * 0.75 && rexOn <= band[1] * 1.25 ? "pass" : "FAIL"}`);
console.log(`laminar Cf worst ${(lamErr * 100).toFixed(1)} % over ${nl} faces (AT-TR-1 ${lamErr <= 0.1 ? "pass" : "FAIL"})  turbulent Cf worst ${(turbErr * 100).toFixed(1)} % over ${nt} faces (AT-TR-3 ${!nt ? "n/a" : turbErr <= 0.1 ? "pass" : "FAIL"})`);
