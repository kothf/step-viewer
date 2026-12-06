// Flow analysis (FL5, rotating regions) through the app's run: a sphere turning inside a spherical cavity at a low
// Reynolds number, torque against Stokes' exact answer T = 8πμΩ R1³R2³/(R2³ − R1³).
//   node bench/run.mjs bench/flowrotor.bench.ts   (ROT_LEVEL 1..7, ROT_RE = ρΩR1²/μ, ROT_R2 cavity radius mm, ROT_ZONE 0 = no turning frame)
import { sphereTris, boxTris } from "../src/flow/cases";
import { runFlow } from "../src/flow/run";

const e = process.env, R1 = 10, R2 = +(e.ROT_R2 ?? 20), rho = 1000, omega = 1, Re = +(e.ROT_RE ?? 1);
const mu = rho * omega * (R1 * 1e-3) ** 2 / Re;
const rotor = sphereTris(2 * R1, 5), cav = sphereTris(2 * R2, 5), box = boxTris([-R2 - 10, -R2 - 10, -R2 - 10], [R2 + 10, R2 + 10, R2 + 10]);
const tris = new Float64Array(box.length + cav.length + rotor.length); tris.set(box); tris.set(cav, box.length); tris.set(rotor, box.length + cav.length);
const exact = -8 * Math.PI * mu * omega * (R1 * 1e-3) ** 3 * (R2 * 1e-3) ** 3 / ((R2 * 1e-3) ** 3 - (R1 * 1e-3) ** 3);
const t0 = Date.now();
const r = runFlow({ tris, lo: [-R2 - 10, -R2 - 10, -R2 - 10], hi: [R2 + 10, R2 + 10, R2 + 10], lids: [], seeds: [[(R1 + R2) / 2, 0, 0]], openings: [], rho, mu, level: +(e.ROT_LEVEL ?? 5),
  rotors: [{ tris: rotor, o: [0, 0, 0], d: [0, 0, 1], rpm: omega * 30 / Math.PI, ...(e.ROT_ZONE === "0" ? { zone: { r: 0, a0: 0, a1: 0 } } : {}) }], iterations: +(e.ITER ?? 1500), tol: +(e.TOL ?? 1e-5) });
const T = r.rotors![0].torque;
console.log(`${r.cells} cells (h ${(r.h * 1e3).toFixed(2)} mm), ${r.iterations} it (${r.converged ? "converged" : "not converged"}), ${(Date.now() - t0) / 1000} s, turbulent ${r.turbulent}: torque ${T.toExponential(4)} exact ${exact.toExponential(4)} (${((T / exact - 1) * 100).toFixed(2)} %), power ${r.rotors![0].power.toExponential(3)} W, zone cells ${r.rotors![0].cells}, rotor walls ${r.rotors![0].walls}`);
if (e.HIST) console.log(r.history.filter((_, i) => i % 100 === 0).map(x => x.toExponential(1)).join(" "));
