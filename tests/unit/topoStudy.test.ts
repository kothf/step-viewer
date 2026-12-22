// Topology studies (docs/FRS-topology.md FR-TOP-002/004/007): what a study is refused for, and a run with faces kept solid.
import { test } from "node:test";
import assert from "node:assert/strict";
import { boxTris } from "../../src/flow/cases";
import { newStudy, type Study } from "../../src/sim/types";
import type { SimBody } from "../../src/sim/run";
import { topoInput } from "../../src/topo/prepare";
import { runTopo } from "../../src/topo/run";
import { parseTarget } from "../../src/topo/study";

const lo = [0, 0, 0], hi = [100, 20, 20];
const SIDES = ["x0", "x1", "y0", "y1", "z0", "z1"];

/** A box whose faces are named by side: x0 = the face at x = 0, y1 = at y = 20 and so on. */
function box(): SimBody {
  const tris = boxTris(lo, hi), face = new Int32Array(tris.length / 9);
  for (let t = 0; t < face.length; t++) {
    for (let a = 0; a < 3; a++) for (let s = 0; s < 2; s++) {
      const v = s ? hi[a] : lo[a];
      if ([0, 3, 6].every(q => Math.abs(tris[9 * t + q + a] - v) < 1e-12)) face[t] = 2 * a + s;
    }
  }
  return { tris, face, names: SIDES, lo, hi };
}

const ref = (name: string) => ({ name });
function study(): Study {
  const st = newStudy([], "topology");
  st.supports.push({ id: "s1", type: "fixed", faces: [ref("x0")] });
  st.loads.push({ id: "l1", type: "force", faces: [ref("x1")], comp: [{ v: 0 }, { v: -1000 }, { v: 0 }] } as Study["loads"][number]);
  st.topo = { target: 0.4, level: "coarse" };
  return st;
}
const steel = { E: 210, nu: 0.3 };

test("a plain cantilever study makes an input", () => {
  const p = topoInput(study(), box(), steel);
  assert.ok("input" in p);
  assert.equal(p.input.E, 210000);
  assert.deepEqual(p.input.loadIds, ["l1"]);
  assert.equal(p.input.keep.length, 0);
});

test("no support, no load, weight and other supports are refused", () => {
  const a = study(); a.supports = [];
  assert.deepEqual(topoInput(a, box(), steel), { problems: [{ code: "E-TOP-NOSUPPORT" }] });
  const b = study(); b.loads = [];
  assert.deepEqual(topoInput(b, box(), steel), { problems: [{ code: "E-TOP-NOLOAD" }] });
  const c = study(); c.loads.push({ id: "l2", type: "gravity", faces: [], comp: [{ v: 0 }, { v: -9810 }, { v: 0 }] } as Study["loads"][number]);
  assert.deepEqual(topoInput(c, box(), steel), { problems: [{ id: "l2", code: "E-TOP-BODYLOAD" }] });
  const d = study(); d.supports.push({ id: "s2", type: "elastic", faces: [ref("y0")], kn: 1, kt: 1 });
  assert.deepEqual(topoInput(d, box(), steel), { problems: [{ id: "s2", code: "E-TOP-SUPPORT" }] });
  const e = study(); e.loads.push({ id: "l3", type: "moment", faces: [ref("x1")], comp: [{ v: 1 }, { v: 0 }, { v: 0 }] } as Study["loads"][number]);
  assert.deepEqual(topoInput(e, box(), steel), { problems: [{ id: "l3", code: "E-TOP-LOAD" }] });
  const z = study(); z.loads[0].comp = [{ v: 0 }, { v: 0 }, { v: 0 }];
  assert.deepEqual(topoInput(z, box(), steel), { problems: [{ id: "l1", code: "E-TOP-ZERO" }] });
  // a left-out item is no problem
  e.suppressed = ["l3"];
  assert.ok("input" in topoInput(e, box(), steel));
});

test("a keep item with no faces, or a face gone, is refused", () => {
  const a = study(); a.refine = [{ id: "r1", type: "keep", faces: [], level: 0 }];
  assert.deepEqual(topoInput(a, box(), steel), { problems: [{ id: "r1", code: "E-SIM-EMPTY" }] });
  const b = study(); b.refine = [{ id: "r1", type: "keep", faces: [ref("gone")], level: 0 }];
  assert.deepEqual(topoInput(b, box(), steel), { problems: [{ id: "r1", code: "E-SIM-REF" }] });
});

test("the share to keep reads per cent", () => {
  assert.equal(parseTarget("40"), 0.4);
  assert.equal(parseTarget("40 %"), 0.4);
  assert.equal(parseTarget("abc"), null);
  assert.equal(parseTarget("100"), null);
});

test("faces kept solid stay solid in the result", () => {
  const st = study();
  st.refine = [{ id: "r1", type: "keep", faces: [ref("y1")], level: 0 }];
  const p = topoInput(st, box(), steel);
  assert.ok("input" in p);
  const r = runTopo({ ...p.input, budget: 2000, maxIt: 40 });
  assert.ok("outcome" in r, JSON.stringify("problems" in r ? r.problems : null));
  const o = r.outcome;
  assert.ok(o.kept > 0, "some elements kept");
  for (let e = 0; e < o.kind.length; e++) if (o.kind[e] === 2) assert.ok(o.x[e] > 0.99, `kept element ${e} at ${o.x[e]}`);
  assert.ok(Math.abs(o.vol - 0.4) < 0.02, `vol ${o.vol}`);
  assert.ok(o.c > o.cFull, "lighter is less stiff");
});

test("keeping more than the share is refused", () => {
  const st = study();
  st.topo = { target: 0.1, level: "coarse" };
  st.refine = [{ id: "r1", type: "keep", faces: SIDES.map(ref), level: 0 }];
  const p = topoInput(st, box(), steel);
  assert.ok("input" in p);
  const r = runTopo({ ...p.input, budget: 2000, maxIt: 5 });
  assert.ok("problems" in r);
  assert.equal(r.problems[0].code, "E-TOP-KEEP");
});
