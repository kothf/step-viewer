// Flow analysis: the wind tunnel stepped in time (FL4) around a circular cylinder section (`span`), Re 100 by default.
// node bench/run.mjs bench/flowtunt.bench.ts   (TT_RE, TT_CELLS per diameter, TT_END flow time in diameters / speed, TT_DT in the same unit, TT_SIDE room in diameters, TT_WAKE / TT_NEAR wake length and near box in diameters)
// Unconfined cylinder at Re 100 (Williamson 1996; Park et al. 1998): St 0.164, mean Cd 1.33 to 1.35, lift amplitude 0.33.
import { runTunnel } from "../src/flow/tunnel";

const env = (k: string, d: number) => Number(process.env[k] ?? d);

/** A circular cylinder of diameter d (mm) along Y over the span, as triangles. */
export function cylinderTris(d: number, span: number, n = 96): Float64Array {
  const out: number[] = [], r = d / 2, y0 = -span / 2, y1 = span / 2;
  const P = (i: number) => [r * Math.cos((2 * Math.PI * i) / n), r * Math.sin((2 * Math.PI * i) / n)];
  for (let i = 0; i < n; i++) {
    const [x0, z0] = P(i), [x1, z1] = P(i + 1);
    out.push(x0, y0, z0, x1, y0, z1, x1, y1, z1, x0, y0, z0, x1, y1, z1, x0, y1, z0);
    out.push(0, y0, 0, x1, y0, z1, x0, y0, z0, 0, y1, 0, x0, y1, z0, x1, y1, z1);
  }
  return Float64Array.from(out);
}

if (process.argv[1]?.includes("flowtunt")) {
  const d = 100, speed = 1, rho = 1, re = env("TT_RE", 100), mu = rho * speed * d * 1e-3 / re, side = env("TT_SIDE", 10);
  const unit = d * 1e-3 / speed, tris = cylinderTris(d, 4 * d);
  const lo = [-d / 2, -2 * d, -d / 2], hi = [d / 2, 2 * d, d / 2];
  const t0 = Date.now();
  const r = runTunnel({
    tris, lo, hi, wind: { axis: 0, sign: 1 }, up: { axis: 2, sign: 1 }, ground: "none", span: 1, size: { ahead: side, behind: 2 * side, side, above: side },
    speed, rho, mu, level: 7, length: d * 1e-3, grid: { cells: env("TT_CELLS", 24), ...(process.env.TT_WAKE ? { wake: env("TT_WAKE", 2) } : {}), ...(process.env.TT_NEAR ? { near: env("TT_NEAR", 0.75) } : {}) },
    transient: { end: env("TT_END", 80) * unit, dt: process.env.TT_DT ? env("TT_DT", 0.05) * unit : undefined },
  }, p => { if (p.stage === "time" && p.step % 100 === 0) console.log(`t ${(p.t / unit).toFixed(1)} step ${p.step}/${p.steps}`); });
  const tm = r.time!;
  console.log(`cells ${r.cells} dt ${(tm.dt / unit).toFixed(3)} D/U steps ${tm.steps} hard ${tm.hard} frames ${tm.frames.length} ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  console.log(`St ${tm.st?.toFixed(4)}  Cd mean ${r.cd.toFixed(3)} (${tm.cdMin.toFixed(3)}..${tm.cdMax.toFixed(3)})  Cl ${tm.clMin.toFixed(3)}..${tm.clMax.toFixed(3)} rms ${tm.clRms.toFixed(3)}`);
  if (process.env.TT_HIST) console.log(tm.times.map((t, i) => `${(t / unit).toFixed(2)} ${tm.cd[i].toFixed(4)} ${tm.cl[i].toFixed(4)}`).join("\n"));
}
