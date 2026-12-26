// "Chamfer the thread ends" on a hole (Andrey 2026-12-26): a through hole got its countersink on one side only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Modeller } from "../../src/kernel/model";
import { stateAt } from "../../src/kernel/memo";
import type { Feature, PartDoc, SketchFeature } from "../../src/model/types";
import { occ } from "./occ";

const doc = (features: Feature[]): PartDoc => ({ schema: 1, kind: "part", id: "d", name: "t", units: { length: "mm", decimals: 2 }, props: {}, features, rollback: null, naming: 4 });
const disc = (id: string, r: number, plane: SketchFeature["plane"]): SketchFeature => ({
  id, type: "sketch", name: id, plane, rels: [], dims: [],
  ents: [{ id: `${id}c`, t: "point", x: 0, y: 0 }, { id: `${id}k`, t: "circle", c: `${id}c`, r }],
});
const R = 4.25, CH = 1;
/** A Ø 30 plate `H` thick on XY with an M10 tap hole from its top: through, or blind `deep` with a flat floor. */
function plate(H: number, from: "top" | "bottom", extra: object, deep?: number) {
  const f: Feature[] = [
    disc("s1", 15, { std: "XY" }),
    { id: "f1", type: "extrude", name: "Extrude1", sketch: "s1", op: "boss", end: "blind", depth: { v: H } } as Feature,
    disc("s2", R, { face: { name: "f1:end" } } as SketchFeature["plane"]),
    { id: "f2", type: "extrude", name: "Cut1", sketch: "s2", op: "cut", end: deep ? "blind" : "through", depth: { v: deep ?? 10 } } as Feature,
    { id: "t", type: "thread", name: "Thread1", edge: { faces: [from === "top" ? "f1:end" : "f1:start", "f2:side:s2k"] }, size: "M10", pitch: 1.5, diameter: { v: 10 }, length: { v: 10 }, internal: true, modelled: true, chamfer: { v: CH }, ...extra } as unknown as Feature,
  ];
  return doc(f);
}

/** Is the rim at height z open all round, 0.9 of the chamfer out from the hole, right under the face? */
const open = (oc: any, shape: any, z: number, into: number) => {
  let n = 0;
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * 2 * Math.PI, rr = R + CH * 0.9;
    if (stateAt(oc, shape, [rr * Math.cos(a), rr * Math.sin(a), z + into * 0.02], 1e-7) === "out") n++;
  }
  return n;
};

test("end chamfer of a thread in a through hole: a whole countersink on both sides", async () => {
  const oc = await occ();
  const m = new Modeller(oc);
  const cases: [string, number, object][] = [];
  for (const H of [3, 10, 10.3, 20]) cases.push([`up to the end, ${H} thick`, H, { upToEnd: true }]);
  cases.push(["length = thickness", 10, { length: { v: 10 } }], ["length past the far face", 8, { length: { v: 10 } }], ["length 0.3 short of the far face", 10.3, { length: { v: 10 } }]);
  const bad: string[] = [];
  for (const [what, H, extra] of cases) for (const from of ["top", "bottom"] as const) {
    const r = m.evaluate(plate(H, from, extra));
    const st = r.statuses.filter(s => !s.ok);
    const top = st.length ? -1 : open(oc, r.body!.shape, H, -1), bottom = st.length ? -1 : open(oc, r.body!.shape, 0, 1);
    const valid = !st.length && new oc.BRepCheck_Analyzer(r.body!.shape, true, false).IsValid_2();
    const names = st.length ? [] : ["t:chamfer", "t:chamfer2"].filter(n => r.body!.names.includes(n));
    console.log(`${what}, picked ${from}: top ${top}/24 bottom ${bottom}/24 ${names} valid ${valid} ${st.map(s => s.message)}`);
    if (top !== 24 || bottom !== 24 || names.length !== 2 || !valid) bad.push(`${what}, picked ${from}`);
  }
  assert.deepEqual(bad, []);
});

test("a thread that stops inside the hole, and a blind hole, get the countersink at the open end only", async () => {
  const oc = await occ();
  const m = new Modeller(oc);
  for (const [what, d] of [["10 of 20 mm", plate(20, "top", { length: { v: 10 } })], ["blind", plate(20, "top", { upToEnd: true }, 12)]] as const) {
    const r = m.evaluate(d);
    assert.deepEqual(r.statuses.filter(s => !s.ok), [], what);
    assert.equal(open(oc, r.body!.shape, 20, -1), 24, what);
    assert.ok(r.body!.names.includes("t:chamfer") && !r.body!.names.includes("t:chamfer2"), what);
  }
});

test("a cross hole in the wall does not end the thread, and a pattern copies both countersinks", async () => {
  const oc = await occ();
  const m = new Modeller(oc);
  // A Ø 3 hole across, along X (where the wall is probed first), at mid-height.
  const d = plate(12, "top", { upToEnd: true });
  const s3: SketchFeature = { id: "s3", type: "sketch", name: "s3", plane: { std: "YZ" }, rels: [], dims: [], ents: [{ id: "a", t: "point", x: 0, y: 6 }, { id: "b", t: "circle", c: "a", r: 1.5 }] };
  d.features.splice(4, 0, s3, { id: "f3", type: "extrude", name: "Cut2", sketch: "s3", op: "cut", end: "through2", depth: { v: 10 } } as Feature);
  const r = m.evaluate(d);
  assert.deepEqual(r.statuses.filter(s => !s.ok), []);
  assert.equal(open(oc, r.body!.shape, 0, 1), 24, "countersink beyond the cross hole");

  // Hole and thread copied together: the copy is the same as the seed.
  const q = plate(6, "top", { upToEnd: true });
  (q.features[0] as SketchFeature).ents = [{ id: "s1c", t: "point", x: 10, y: 0 }, { id: "s1k", t: "circle", c: "s1c", r: 30 }];
  const seed = m.evaluate(q), whole = Math.PI * 900 * 6;
  const took = whole - m.props(seed.body!).volume;
  q.features.push({ id: "p", type: "lpattern", name: "Pattern1", features: ["f2", "t"], dir: { std: "X" }, count: 2, spacing: { v: 20 } } as unknown as Feature);
  const p = m.evaluate(q);
  assert.deepEqual(p.statuses.filter(s => !s.ok), []);
  const both = whole - m.props(p.body!).volume;
  assert.ok(Math.abs(both - 2 * took) < took * 2e-3, `two holes take ${both}, one ${took}`);
  // A mirror of the whole body, joined to it on the plane it touches (new parts join flush faces, which hung here).
  (q.features[0] as SketchFeature).ents = [{ id: "s1c", t: "point", x: 0, y: 14 }, { id: "s1k", t: "circle", c: "s1c", r: 20 }];
  q.features[q.features.length - 1] = { id: "p", type: "mirror", name: "Mirror1", features: ["f1", "f2", "t"], plane: { std: "XZ" } } as unknown as Feature;
  assert.deepEqual(m.evaluate(q).statuses.filter(s => !s.ok), []);
});
