// Flow analysis on a real part (FRS-flow FR-FSTU-010/011): a tube built by the kernel, lids found from its faces,
// the fluid region inside it, and the laminar pressure drop.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Modeller } from "../../src/kernel/model";
import { simGeometry } from "../../src/kernel/simgeo";
import { faceLoops, lidAt } from "../../src/flow/lids";
import { modelRegion, wetTriangles } from "../../src/flow/region";
import { solveFlow, type FlowBc } from "../../src/flow/solve";
import type { Feature, PartDoc, SketchFeature } from "../../src/model/types";
import { occ } from "./occ";

function tubeDoc(): PartDoc {
  const sk: SketchFeature = {
    id: "s1", type: "sketch", name: "Sketch1", plane: { std: "XY" }, rels: [], dims: [],
    ents: [{ id: "c", t: "point", x: 0, y: 0 }, { id: "ko", t: "circle", c: "c", r: 10 }, { id: "ki", t: "circle", c: "c", r: 6 }],
  };
  const ex: Feature = { id: "f1", type: "extrude", name: "Extrude1", sketch: "s1", op: "boss", end: "blind", depth: { v: 80 } };
  return { schema: 1, kind: "part", id: "t", name: "tube", units: { length: "mm", decimals: 2 }, props: {}, features: [sk, ex], rollback: null };
}

test("tube part: lids from its faces, fluid region, laminar pressure drop", async () => {
  const oc = await occ();
  const m = new Modeller(oc);
  const r = m.evaluate(tubeDoc());
  assert.ok(r.body);
  const geo = simGeometry(oc, r.body!.shape, r.body!.faces, 0.01, 0.05);
  const names = r.body!.names, size = 80;
  const side = (r: number) => names.findIndex((n, i) => n.includes(":side:") && Math.abs(faceLoops(geo.tris, geo.face, i, 1e-5)[0].r - r) < 0.1);
  const end = names.indexOf("f1:end"), bore = side(6), outer = side(10);
  assert.ok(end >= 0 && bore >= 0, names.join(" "));
  // A click on the flat end face gives the bore's loop with the face's normal; a click on the bore near the
  // other end gives that end's circle with the normal away from the bore.
  const top = lidAt(geo.tris, geo.face, end, [8, 0, 80], size);
  assert.ok(top);
  assert.ok(Math.abs(top!.r - 6) < 0.05 && Math.abs(top!.o[2] - 80) < 1e-6 && top!.n[2] > 0.999, JSON.stringify([top!.r, top!.o, top!.n]));
  const bottom = lidAt(geo.tris, geo.face, bore, [6, 0, 3], size);
  assert.ok(bottom);
  assert.ok(Math.abs(bottom!.r - 6) < 0.05 && Math.abs(bottom!.o[2]) < 1e-6 && bottom!.n[2] < -0.999, JSON.stringify([bottom!.r, bottom!.o, bottom!.n]));
  assert.ok(outer >= 0);
  const rg = modelRegion(geo.tris, geo.lo, geo.hi, [bottom!, top!], { cells: 4 });
  assert.equal(rg.leak, undefined);
  const R = 6e-3, L = 80e-3, V = Math.PI * R * R * L;
  assert.ok(Math.abs(rg.volume / V - 1) < 0.03, `volume ${rg.volume} of ${V}`);
  for (const a of rg.lidArea) assert.ok(Math.abs(a / (Math.PI * R * R) - 1) < 0.04, `lid ${a}`);
  // FR-FHT-001: the bore is wetted, the outside and the end rings are not
  const wet = wetTriangles(rg.mesh, geo.tris, rg.mesh.cs[0]), share = (f: number) => {
    let a = 0, w = 0;
    for (let i = 0; i < geo.face.length; i++) if (geo.face[i] === f) { a++; w += wet[i]; }
    return w / a;
  };
  assert.ok(share(bore) > 0.95 && share(outer) === 0 && share(end) === 0, `wet bore ${share(bore)} outer ${share(outer)} end ${share(end)}`);
  // Water at Re 50.
  const rho = 998, mu = 1.0e-3, U = 50 * mu / (rho * 2 * R);
  const bc: FlowBc[] = [...Array(6).fill({ kind: "wall" }), { kind: "inlet", u: [0, 0, U] }, { kind: "outlet", p: 0 }];
  const s = solveFlow({ mesh: rg.mesh, rho, mu, bc }, { iterations: 500, tol: 1e-5 });
  const g = rg.mesh;
  let q = 0, pin = 0, ain = 0;
  for (let b = 0; b < g.nb; b++) if (g.bpatch[b] === 6) { q -= s.bflux[b] / rho; pin += s.p[g.bcell[b]] * g.bA[b]; ain += g.bA[b]; }
  const mean = (z0: number, z1: number) => {
    let a = 0, v = 0;
    for (let c = 0; c < g.nc; c++) if (g.cx[3 * c + 2] >= z0 && g.cx[3 * c + 2] < z1) { a += s.p[c] * g.vol[c]; v += g.vol[c]; }
    return a / v;
  };
  const dp = (mean(0.5 * L - 2e-3, 0.5 * L + 2e-3) - mean(0.9 * L - 2e-3, 0.9 * L + 2e-3)) / (0.4 * L), exact = 8 * mu * q / (Math.PI * R ** 4);
  console.log(`tube part: ${g.nc} cells, ${s.iterations} iterations, dp/dz ${dp.toFixed(4)} Pa/m exact ${exact.toFixed(4)} (${((dp / exact - 1) * 100).toFixed(1)} %), inlet ${(pin / ain).toFixed(4)} Pa`);
  assert.ok(s.converged);
  assert.ok(Math.abs(dp / exact - 1) < 0.08, `pressure gradient ${dp} against ${exact}`);
});
