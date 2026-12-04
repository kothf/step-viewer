// Flow analysis: the wind tunnel (`runTunnel`) around a sphere or a box of triangles.
// node bench/run.mjs bench/flowtunnel.bench.ts   (TUN_SHAPE sphere|box, TUN_D size mm, TUN_RE, TUN_LEVEL, TUN_IT, TUN_GROUND none|fixed|moving, TUN_SIDE, TUN_TUNE json, TUN_GRID json)
import { boxTris, sphereTris } from "../src/flow/cases";
import { TUNNEL_SIZE, runTunnel, type Ground } from "../src/flow/tunnel";

const env = (k: string, d: number) => Number(process.env[k] ?? d);

if (process.argv[1]?.includes("flowtunnel")) {
  const d = env("TUN_D", 100), re = env("TUN_RE", 100), speed = 1, rho = 1, mu = rho * speed * d * 1e-3 / re, shape = process.env.TUN_SHAPE ?? "sphere";
  const tris = shape === "box" ? boxTris([-d / 2, -d / 2, -d / 2], [d / 2, d / 2, d / 2]) : sphereTris(d);
  const side = env("TUN_SIDE", TUNNEL_SIZE.side);
  const res = runTunnel({
    tris, lo: [-d / 2, -d / 2, -d / 2], hi: [d / 2, d / 2, d / 2], wind: { axis: 0, sign: 1 }, up: { axis: 2, sign: 1 }, ground: (process.env.TUN_GROUND ?? "none") as Ground,
    size: { ...TUNNEL_SIZE, side, above: side }, speed, rho, mu, level: env("TUN_LEVEL", 3), iterations: env("TUN_IT", 600), tune: process.env.TUN_TUNE ? JSON.parse(process.env.TUN_TUNE) : undefined, grid: process.env.TUN_GRID ? JSON.parse(process.env.TUN_GRID) : undefined,
  }, p => { if (p.stage === "solve" && (p.iteration < 5 || p.iteration % 25 === 0)) console.log(`${p.iteration} ${p.residual.toExponential(2)} cells ${p.cells}`); });
  console.log(JSON.stringify({ ...res, history: undefined }));
}
