// Flow analysis on several threads (NFR-FL-023): the solver's loops run in chunks on a team of threads, and the
// numbers do not depend on how many threads there are, nor on whether the loops run in Rust or in TypeScript.
import test from "node:test";
import assert from "node:assert/strict";
import { Worker, isMainThread, parentPort } from "node:worker_threads";
import { fileURLToPath } from "node:url";
import { pipeProblem, sphereProblem } from "../../src/flow/cases";
import { solveFlow, type FlowResult } from "../../src/flow/solve";
import { setFlowKernel, setTeamFloor, teamStats } from "../../src/flow/team";
import { serve, setHelpers, type CholJob } from "../../src/sim/threads";

if (!isMainThread) parentPort!.on("message", (j: CholJob) => serve(j));

if (isMainThread) {
  const laminar = () => { const { pb } = sphereProblem(100, 4, 1); return solveFlow(pb, { iterations: 10, tol: 1e-12 }); };
  const turbulent = () => { const { pb } = pipeProblem(2e4, 5, 0, 12, 2); return solveFlow(pb, { iterations: 10, tol: 1e-12, alphaU: 0.8 }); };
  const same = (a: FlowResult, b: FlowResult, what: string) => {
    for (const k of ["u", "v", "w", "p", "flux", "k", "omega"] as const) {
      const x = a[k], y = b[k];
      if (!x || !y) { assert.equal(x, y, `${what}: ${k}`); continue; }
      let bad = -1;
      for (let i = 0; i < x.length && bad < 0; i++) if (!Object.is(x[i], y[i])) bad = i;
      assert.equal(bad, -1, `${what}: ${k}[${bad}] ${x[bad]} against ${y[bad]}`);
    }
    assert.deepEqual(a.history, b.history, `${what}: residuals`);
  };

  test("flow loops in Rust give the same numbers as the TypeScript ones, bit for bit", () => {
    const before = teamStats().rust;
    const a = [laminar(), turbulent()];
    assert.ok(teamStats().rust > before, "Rust loops ran");
    setFlowKernel(false);
    try {
      const b = [laminar(), turbulent()];
      same(a[0], b[0], "laminar"); same(a[1], b[1], "turbulent");
    } finally { setFlowKernel(true); }
  });

  test("flow on several threads gives the same numbers as on one, bit for bit", async () => {
    const one = [laminar(), turbulent()];
    const ws = Array.from({ length: 3 }, () => new Worker(fileURLToPath(import.meta.url)));
    await Promise.all(ws.map(w => new Promise(r => w.once("online", r))));
    setHelpers(ws);
    setTeamFloor(1);
    try {
      const before = teamStats().shared;
      const many = [laminar(), turbulent()];
      const st = teamStats();
      assert.ok(st.shared > before, JSON.stringify(st));
      assert.ok(st.joined >= 1, JSON.stringify(st));
      same(one[0], many[0], "laminar"); same(one[1], many[1], "turbulent");
    } finally { setHelpers([]); setTeamFloor(4 * 4096); }
  });
}
