// Two 40 mm cubes one behind the other (gap 60 mm) in the wind tunnel: drag of each (tests/human/tunnelbodies.mjs TB-3).
import { boxTris } from "../src/flow/cases";
import { TUNNEL_SIZE, runTunnel } from "../src/flow/tunnel";
const a = boxTris([-20, -20, 0], [20, 20, 40]), b = boxTris([80, -20, 0], [120, 20, 40]);
const tris = new Float64Array(a.length + b.length); tris.set(a); tris.set(b, a.length);
const r = runTunnel({ tris, lo: [-20, -20, 0], hi: [120, 20, 40], wind: { axis: 0, sign: 1 }, up: { axis: 2, sign: 1 }, ground: "none", size: { ...TUNNEL_SIZE },
  speed: 10, rho: 1.204, mu: 1.825e-5, level: Number(process.env.TB_LEVEL ?? 1), bodies: [{ name: "A", tris: a }, { name: "B", tris: b }],
  grid: process.env.TB_GRID ? JSON.parse(process.env.TB_GRID) : undefined }, () => {});
console.log(JSON.stringify({ grid: process.env.TB_GRID, cd: r.cd, drag: r.drag, bodies: r.bodies?.map(x => x.drag), retried: r.retried, averaged: r.averaged, cells: r.cells }));
