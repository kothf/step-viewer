// Wall friction of walls inside cells must not depend on how the wall crosses the cells: a turbulent channel
// turned through a grid of cubes against Dean's friction law (bench/flowtilt.bench.ts runs any angle).
import test from "node:test";
import assert from "node:assert/strict";
import { tiltedChannelProblem } from "../../src/flow/cases";
import { solveFlow } from "../../src/flow/solve";

test("turbulent channel turned 27° through the cells: friction within 20 % of Dean with slivers tied to their neighbours", () => {
  const t = tiltedChannelProblem(27, { ny: 8, L: 80, link: 0.5 });
  const r = solveFlow(t.pb, { iterations: 2500, tol: 1e-5 });
  const d = t.cf(r) / t.dean - 1;
  console.log(`tilt 27°: ${t.pb.mesh.nc} cells, ${r.iterations} iterations, Cf ${t.cf(r).toFixed(5)} (Dean ${t.dean.toFixed(5)}, ${(d * 100).toFixed(1)} %)`);
  // untied, the slivers along the walls made it 35 % low
  assert.ok(Math.abs(d) < 0.2, `Cf ${(d * 100).toFixed(1)} % off`);
});

// `Turbulence.kwall` (off in the app: it reads far too low where the boundary layer is thinner than a cell)
test("the same channel with the wall law also read from the turbulence at the wall: friction within 10 % of Dean", () => {
  const t = tiltedChannelProblem(27, { ny: 8, L: 80, link: 0.5, band: 2.5, kwall: true });
  const r = solveFlow(t.pb, { iterations: 2500, tol: 1e-5 });
  const d = t.cf(r) / t.dean - 1;
  console.log(`tilt 27°, k wall law: ${r.iterations} iterations, Cf ${t.cf(r).toFixed(5)} (Dean ${t.dean.toFixed(5)}, ${(d * 100).toFixed(1)} %)`);
  assert.ok(Math.abs(d) < 0.1, `Cf ${(d * 100).toFixed(1)} % off`);
});

// The wind tunnel's wall rule (`Turbulence.even` + `pgrad`, docs/verification-manual.md VM-F41): the law read at one
// distance along a wall that crosses the cells at an angle, and with the pressure's change along the wall.
test("the same channel with the tunnel's wall rule: friction within 8 % of Dean along the grid and turned 27°", () => {
  for (const deg of [0, 27]) {
    const t = tiltedChannelProblem(deg, { ny: 8, L: 80, link: 0.5, band: 2.5, even: 2.5, pgrad: true });
    const r = solveFlow(t.pb, { iterations: 2500, tol: 1e-5 });
    const d = t.cf(r) / t.dean - 1;
    console.log(`tilt ${deg}°, even + pgrad: ${r.iterations} iterations, Cf ${t.cf(r).toFixed(5)} (Dean ${t.dean.toFixed(5)}, ${(d * 100).toFixed(1)} %)`);
    assert.ok(Math.abs(d) < 0.08, `Cf ${(d * 100).toFixed(1)} % off at ${deg}°`);
  }
});
