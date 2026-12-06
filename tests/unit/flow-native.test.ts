// The desktop shell's flow problem block (src/flow/native.ts ↔ src-tauri/flow/src/io.rs): arrays and header come
// back as written, functions are made data. The shell's solver itself is checked against the page's in
// bench/flownative.bench.ts (bit for bit; run by the Desktop workflow).
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildMesh } from "../../src/flow/mesh";
import { flowBlock, nativeFits, nativeJump, readBlock, solveFlowAny } from "../../src/flow/native";
import { solveFlow, type FlowProblem } from "../../src/flow/solve";

const WALL = { kind: "wall" } as const, EMPTY = { kind: "empty" } as const;
const problem = (): FlowProblem => ({
  mesh: buildMesh({ n: [6, 4, 1], h: [0.25, 0.25, 0.25], o: [0, 0, 0] }), rho: 1.2, mu: 1e-3,
  bc: [{ kind: "inlet", u: (_x, y) => [y, 0, 0] }, { kind: "outlet", p: 3, jump: nativeJump(q => 2 * q, { vent: 2, rho: 1, a: 1 }), entry: "total" }, WALL, WALL, EMPTY, EMPTY],
});

test("a flow problem block keeps its arrays and makes velocity functions and jumps data", () => {
  const pb = problem(), m = pb.mesh;
  const { head, arrays } = readBlock(flowBlock(pb, { iterations: 7, transient: { dt: 0.1, steps: 2, scale: (k, t) => k + t } }));
  assert.deepEqual(Array.from(arrays.fo), Array.from(m.fo));
  assert.deepEqual(Array.from(arrays.bsign), Array.from(m.bsign));
  assert.ok(arrays.bsign instanceof Int8Array && arrays.level instanceof Uint8Array && arrays.cx instanceof Float64Array);
  for (let i = 0; i < m.nb; i++) if (m.bpatch[i] === 0) assert.equal(arrays.ub[3 * i], m.bx[3 * i + 1]);
  assert.deepEqual(Array.from(arrays.scale), [0.1, 1.1, 2.1, 3.1, 4.1, 5.1, 0.2, 1.2, 2.2, 3.2, 4.2, 5.2]);
  const bc = head.bc as { kind: string; p?: number; jump?: { vent: number } }[];
  assert.equal(bc[1].p, 3); assert.equal(bc[1].jump?.vent, 2);
  assert.equal((head.settings as { iterations: number }).iterations, 7);
});

test("only what the shell can solve goes there; elsewhere the page solves", () => {
  const pb = problem();
  assert.ok(nativeFits(pb, {}));
  assert.ok(nativeFits({ ...pb, turbulence: {}, heat: { cp: 1000, k: 0.03, t0: 20 } }, {}));
  assert.ok(!nativeFits({ ...pb, wallSpin: new Float64Array(3) }, {}));
  assert.ok(!nativeFits(pb, { cutLsq: true }));
  assert.ok(!nativeFits({ ...pb, bc: [...pb.bc.slice(0, 1), { kind: "outlet", p: 0, jump: q => q }, ...pb.bc.slice(2)] }, {}));
  // no desktop app here: the page's own solve, the same answer
  const a = solveFlowAny(pb, { iterations: 30 }), b = solveFlow(problem(), { iterations: 30 });
  assert.deepEqual(Array.from(a.p), Array.from(b.p));
});
