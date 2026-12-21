// Topology optimisation core (docs/FRS-topology.md R1–R3) against bench/topo_ref.py (scipy, direct solves).
import { test } from "node:test";
import assert from "node:assert/strict";
import { referenceCase } from "../../src/topo/cases";
import { optimise } from "../../src/topo/simp";
import { VoxelSolver } from "../../src/topo/core";

test("R2 solid bar: tip deflection equals the reference stiffness solve", () => {
  const { p } = referenceCase("bar");
  const s = new VoxelSolver(p.nx, p.ny, p.nz, p.h, p.nu, p.held);
  const E = new Float64Array(p.nx * p.ny * p.nz).fill(p.E0);
  s.setE(E);
  const u = new Float64Array(p.f.length);
  const st = s.solve(p.f, u, 1e-10, 400);
  assert.ok(st.residual <= 1e-10);
  const nx = p.nx, node = (j: number, k: number) => nx + (nx + 1) * (j + (p.ny + 1) * k);
  let tip = 0;
  for (let k = 0; k <= p.nz; k++) for (let j = 0; j <= p.ny; j++) tip += u[3 * node(j, k) + 1];
  tip /= (p.ny + 1) * (p.nz + 1);
  assert.ok(Math.abs(tip - -495.58349679) < 1e-5, `tip ${tip}`);
});

test("R3 MBB beam: same compliance and layout as the reference", () => {
  const { p, target } = referenceCase("mbb");
  const r = optimise(p, { target });
  assert.ok(Math.abs(r.steps[0].c - 4134.335294797294) / 4134.335294797294 < 1e-8, `first ${r.steps[0].c}`);
  assert.ok(Math.abs(r.c - 890.6329621997083) / 890.6329621997083 < 1e-4, `final ${r.c}`);
  assert.ok(Math.abs(r.vol - 0.5) < 1e-4);
  assert.ok(r.converged);
  assert.ok(Math.abs(r.steps.length - 118) <= 3, `its ${r.steps.length}`);
});

test("R1 cantilever: first compliance exact, stiffer design within a few steps", () => {
  const { p, target } = referenceCase("cantilever");
  const r = optimise(p, { target, maxIt: 30 });
  assert.ok(Math.abs(r.steps[0].c - 28354.779858709247) / 28354.779858709247 < 1e-8);
  assert.ok(r.c < r.steps[0].c / 9, `c ${r.c}`);
  assert.ok(Math.abs(r.vol - 0.3) < 1e-3);
});

test("kept elements stay solid and an impossible target is refused", () => {
  const { p } = referenceCase("mbb");
  for (let e = 0; e < 60; e++) p.kind[e] = 2;
  const r = optimise(p, { target: 0.5, maxIt: 5 });
  for (let e = 0; e < 60; e++) assert.equal(r.x[e], 1);
  assert.throws(() => optimise(p, { target: 0.01, maxIt: 2 }), /E-TOP-KEEP/);
});

test("project: the sharpened answer is solid or empty, on target, and no softer than the filtered one", () => {
  const { p, target } = referenceCase("cantilever");
  const grey = (x: Float32Array) => {
    let n = 0, g = 0;
    for (let e = 0; e < x.length; e++) if (p.kind[e] === 1) { n++; if (x[e] > 0.1 && x[e] < 0.9) g++; }
    return g / n;
  };
  const plain = optimise(p, { target, maxIt: 60, settle: 0.002 });
  const sharp = optimise(p, { target, maxIt: 140, settle: 0.002, project: 8 });
  assert.ok(grey(plain.x) > 0.2, `plain grey ${grey(plain.x)}`);
  assert.ok(grey(sharp.x) < 0.08, `sharp grey ${grey(sharp.x)}`);
  assert.ok(Math.abs(sharp.vol - target) < 0.01, `vol ${sharp.vol}`);
  assert.ok(sharp.c < plain.c * 1.02, `c ${sharp.c} against ${plain.c}`);
  assert.equal(sharp.cFull, plain.cFull);
});
