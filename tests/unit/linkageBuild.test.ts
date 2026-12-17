// AT-LS1-5 (docs/FRS-linkage.md): the built assembly's coupler point stays on the solver's coupler curve.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Modeller } from "../../src/kernel/model";
import { analyzeMesh } from "../../src/topology";
import type { PartDoc } from "../../src/model/types";
import type { AsmDoc } from "../../src/asm/types";
import { partRefs } from "../../src/asm/refGeo";
import { solve, type Geo } from "../../src/asm/solver";
import { checkAsm } from "../../src/script/api";
import { buildLinkage, placements, toolSlot } from "../../src/linkage/build";
import { couplerAngle, pose, wrapAngle, type Linkage } from "../../src/linkage/synth";
import { occ } from "./occ";

const L: Linkage = { a0: [10, 20], th0: 0.2, a: 30, b: 90, c: 80, d: 100, p: 60, al: Math.PI / 6, sigma: 1 };

let m: Modeller | null = null;
async function geosOf(d: AsmDoc) {
  m ??= new Modeller(await occ());
  const geos = new Map<string, Map<string, Geo>>();
  for (const [k, e] of Object.entries(d.parts)) {
    const r = m.evaluate(e.doc as PartDoc);
    assert.ok(r.body, `${e.name} builds`);
    assert.ok(!r.statuses || Object.values(r.statuses).every(s => !s || !String(s).startsWith("E")), `${e.name}: ${JSON.stringify(r.statuses)}`);
    const data = analyzeMesh(m.mesh(r.body, e.name, [0.7, 0.7, 0.7]) as never);
    geos.set(k, partRefs(data, r.body.names, p => p, v => v));
  }
  return geos;
}
const apply = (tf: number[], p: number[]) => [tf[0] * p[0] + tf[1] * p[1] + tf[2] * p[2] + tf[3], tf[4] * p[0] + tf[5] * p[1] + tf[6] * p[2] + tf[7]];

test("AT-LS1-5 built linkage: the coupler point follows the solver's curve", async () => {
  const b = buildLinkage(L, 0.4, 1);
  const d = b.doc;
  checkAsm(d);
  assert.deepEqual(d.components.map(c => c.name), ["Ground", "Crank", "Coupler", "Rocker"]);
  assert.equal(d.mates?.length, 7);
  assert.equal(d.motions?.[0].tracks[0].kind, "motor");
  const geos = await geosOf(d);
  const geo = (p: string, f: string) => geos.get(p)?.get(f) ?? null;
  const size = 100;
  let worst = 0;
  for (let k = 0; k < 12; k++) {
    const th = 0.4 + (k * Math.PI * 2) / 12;
    // Turn the crank by hand: it becomes fixed at this angle, the others start one step back.
    const at = placements(L, th - 0.05, b.t), now = placements(L, th, b.t);
    const doc: AsmDoc = JSON.parse(JSON.stringify(d));
    for (const c of doc.components) {
      if (c.id === b.ids.crank) { c.tf = now.crank; c.fixed = true; }
      else if (c.id === b.ids.coupler) c.tf = at.coupler;
      else if (c.id === b.ids.rocker) c.tf = at.rocker;
    }
    const s = solve({ doc, geo, size });
    assert.ok(s.ok, `angle ${k}: ${s.bad} ${s.missing}`);
    const P = apply(s.tfs[b.ids.coupler] ?? doc.components.find(c => c.id === b.ids.coupler)!.tf, b.p);
    const want = pose(L, th).P;
    worst = Math.max(worst, Math.hypot(P[0] - want[0], P[1] - want[1]));
  }
  const D = 150;
  console.log(`R5: worst ${worst.toExponential(2)} mm (${(worst / D * 100).toFixed(4)} % D)`);
  assert.ok(worst <= 1e-3 * D, `worst ${worst}`);
});

test("AT-LS3-5 motion generation: the coupler carries a tool mark along beta and still builds", async () => {
  const beta = 0.7;
  const b = buildLinkage(L, 0.4, 1, "Tool", beta);
  checkAsm(b.doc);
  const cp = Object.values(b.doc.parts).find(e => e.name === "Coupler")!;
  const geos = await geosOf(b.doc);
  assert.ok(geos.size === 4, "every part builds");
  // The coupler sketch holds a slot from the coupler point along beta.
  const sk = (cp.doc as PartDoc).features.find(f => f.type === "sketch") as unknown as { ents: { t: string }[] };
  assert.ok(sk.ents.filter(e => e.t === "arc").length >= 2, "slot ends are arcs");
  // Placed at each crank angle, the tool points along couplerAngle + beta.
  for (let k = 0; k < 6; k++) {
    const th = 0.4 + k;
    const tf = placements(L, th, b.t).coupler;
    const ang = Math.atan2(tf[4], tf[0]);
    const want = couplerAngle(pose(L, th));
    assert.ok(Math.abs(wrapAngle(ang - want)) < 1e-9, `angle ${k}`);
    const tip = toolSlot(b.p[0], b.p[1], beta, b.w).tip;
    const dir = Math.atan2(tip[1] - b.p[1], tip[0] - b.p[0]);
    assert.ok(Math.abs(wrapAngle(dir - beta)) < 1e-3, "tip along beta");
  }
});
