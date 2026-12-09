// Flow analysis: the wind tunnel (`runTunnel`) around a sphere or a box of triangles.
// node bench/run.mjs bench/flowtunnel.bench.ts   (TUN_SHAPE sphere|box, TUN_D size mm, TUN_RE, TUN_LEVEL, TUN_IT, TUN_GROUND none|fixed|moving, TUN_SIDE, TUN_AHEAD, TUN_SYM axis of a symmetry plane through 0, TUN_ATTACK / TUN_SLIP degrees, TUN_PROFILE, TUN_TUNE json, TUN_GRID json)
import { boxTris, sphereTris } from "../src/flow/cases";
import { sampler } from "../src/flow/solve";
import { TUNNEL_SIZE, runTunnel, type Ground } from "../src/flow/tunnel";

const env = (k: string, d: number) => Number(process.env[k] ?? d);

if (process.argv[1]?.includes("flowtunnel")) {
  // TUN_DIMS "100,60,20" = a box of that size (mm) in air at TUN_V m/s (the app's default study), else a shape of size d at a Reynolds number
  const dims = process.env.TUN_DIMS?.split(",").map(Number);
  const d = dims ? Math.max(...dims) : env("TUN_D", 100), re = env("TUN_RE", 100), speed = dims ? env("TUN_V", 10) : 1, rho = dims ? 1.204 : 1, mu = dims ? 1.825e-5 : rho * speed * d * 1e-3 / re, shape = process.env.TUN_SHAPE ?? "sphere";
  const lo: [number, number, number] = dims ? [-dims[0] / 2, -dims[1] / 2, 0] : [-d / 2, -d / 2, -d / 2], hi: [number, number, number] = dims ? [dims[0] / 2, dims[1] / 2, dims[2]] : [d / 2, d / 2, d / 2];
  const tris = dims || shape === "box" ? boxTris(lo, hi) : sphereTris(d);
  const side = env("TUN_SIDE", TUNNEL_SIZE.side);
  const res = runTunnel({
    tris, lo, hi, wind: { axis: 0, sign: 1 }, up: { axis: 2, sign: 1 }, ground: (process.env.TUN_GROUND ?? "none") as Ground,
    size: { ...TUNNEL_SIZE, side, above: side, ahead: env("TUN_AHEAD", TUNNEL_SIZE.ahead) }, angle: process.env.TUN_ATTACK || process.env.TUN_SLIP ? { attack: env("TUN_ATTACK", 0), slip: env("TUN_SLIP", 0) } : undefined, symmetry: process.env.TUN_SYM ? { axis: +process.env.TUN_SYM, at: 0 } : undefined, speed, rho, mu, level: env("TUN_LEVEL", 3), iterations: env("TUN_IT", 600), transition: process.env.TUN_TU ? { tu: +process.env.TUN_TU } : undefined, tune: process.env.TUN_TUNE ? JSON.parse(process.env.TUN_TUNE) : undefined, grid: process.env.TUN_GRID ? JSON.parse(process.env.TUN_GRID) : undefined,
  }, p => { if (p.stage === "solve" && (p.iteration < 5 || p.iteration % 25 === 0)) console.log(`${p.iteration} ${p.residual.toExponential(2)} cells ${p.cells}`); },
  k => {
    // TUN_PROFILE "x" (mm): the wind speed over the height at that station, on the middle plane
    if (!process.env.TUN_PROFILE) return;
    const at = sampler(k.mesh, k.u);
    for (const x of process.env.TUN_PROFILE.split(",").map(Number)) console.log(`profile x ${x}: ` + [2, 5, 10, 20, 40, 80, 160, 300].map(z => `${z}:${at(x * 1e-3, env("TUN_PY", 0) * 1e-3, z * 1e-3).toFixed(2)}`).join(" "));
  });
  console.log(JSON.stringify({ ...res, history: undefined }));
}
