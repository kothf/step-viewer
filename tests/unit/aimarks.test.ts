// Marks drawn on the model for the assistant (docs/FRS-ai.md 7.4 to 7.7, AIV2 and AIV3): frames, sizes, thinning, prompt, mc.marks().
import { test } from "node:test";
import assert from "node:assert/strict";
import { Modeller } from "../../src/kernel/model";
import { analyzeMesh, type PartData } from "../../src/topology";
import type { PartDoc, V3 } from "../../src/model/types";
import { runMacro } from "../../src/script/run";
import { buildInfo } from "../../src/script/buildInfo";
import type { ScriptHost } from "../../src/script/api";
import { faceFrame, circleMark, rectMark, lineMark, strokeMark, marksText, markSize, STROKE_MAX, toUV, fromUV, pointMark, pointCount } from "../../src/ai/visual/marks";
import { pickSelection, pickText } from "../../src/ai/pick";
import { occ } from "./occ";

const near = (a: number, b: number, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);
const nearV = (a: V3, b: V3, tol = 1e-9) => a.forEach((x, i) => near(x, b[i], tol));

test("AT-AIV2-1 face frames match the kernel's sketch frame", () => {
  const z = faceFrame([0, 0, 1], [3, 7, 4]);
  nearV(z.o, [0, 0, 4]); nearV(z.x, [1, 0, 0]); nearV(z.y, [0, 1, 0]);
  const y = faceFrame([0, -1, 0], [5, 16, 9]);
  nearV(y.o, [0, 16, 0]); nearV(y.x, [1, 0, 0]); nearV(y.y, [0, 0, 1]);
  const x = faceFrame([1, 0, 0], [30, 2, 2]);
  nearV(x.x, [0, 1, 0]); nearV(x.y, [0, 0, 1]);
  const [u, v] = toUV(z, [5, -2, 4]);
  nearV(fromUV(z, u, v), [5, -2, 4]);
});

const on = { face: "f1:end", feature: "Base", n: 1 };

test("AT-AIV2-7 circle and rectangle on a curved face: tangent plane, no sketch numbers", () => {
  // The wall of a hole about Z at (0, -10), touched at (0, -4, 2): the normal points along -Y.
  const f = faceFrame([0, -1, 0], [0, -4, 2]);
  const c = circleMark(on, f, [0, -4, 2], [3, -4, 2], false);
  assert.equal(c.flat, false); assert.equal(c.at, undefined); assert.equal(c.uv, undefined);
  assert.equal(c.r, 3); assert.deepEqual(c.normal, [0, -1, 0]); assert.deepEqual(c.points[0], [0, -4, 2]);
  assert.equal(markSize(c), "Ø6 mm");
  const r = rectMark({ ...on, n: 2 }, f, [-2, -4, 1], [2, -4, 3], false);
  assert.equal(r.flat, false); assert.equal(r.at, undefined); assert.equal(r.w, 4); assert.equal(r.h, 2);
  assert.equal(r.points.length, 4); assert.ok(r.points.every(q => q[1] === -4));
  assert.match(marksText([c, r]), /curved face/);
});

test("AT-AIV2-2 circle and rectangle sizes in the face frame", () => {
  const f = faceFrame([0, 0, 1], [0, 0, 4]);
  const c = circleMark(on, f, [0, -10, 4], [3, -10, 4]);
  assert.deepEqual(c.at, [0, -10]); assert.equal(c.r, 3); assert.equal(c.flat, true);
  assert.equal(markSize(c), "Ø6 mm");
  const r = rectMark({ ...on, n: 2 }, f, [-25, -18, 4], [-15, -12, 4]);
  assert.deepEqual(r.at, [-20, -15]); assert.equal(r.w, 10); assert.equal(r.h, 6);
  assert.equal(markSize(r), "10 × 6 mm");
  // Points off the plane are carried onto it.
  const l = lineMark({ ...on, n: 3 }, f, [0, 0, 4.3], [10, 0, 3.8]);
  assert.deepEqual(l.uv, [[0, 0], [10, 0]]); assert.equal(markSize(l), "10 mm");
});

test("AT-AIV2-3 a long stroke keeps at most 32 points, ends kept", () => {
  const pts: V3[] = [];
  for (let i = 0; i < 200; i++) pts.push([i * 0.2, 5 * Math.sin(i / 10), 0]);
  const s = strokeMark(on, null, pts);
  assert.ok(s.points.length <= STROKE_MAX && s.points.length > 10, `${s.points.length}`);
  nearV(s.points[0], [0, 0, 0], 0.05);
  nearV(s.points[s.points.length - 1], [39.8, 5 * Math.sin(19.9), 0], 0.05);
  assert.equal(s.flat, false); assert.equal(s.uv, undefined);
});

test("AT-AIV2-4 marks go into the request text and the selection", () => {
  const f = faceFrame([0, 0, 1], [0, 0, 4]);
  const m = circleMark(on, f, [0, -10, 4], [3, -10, 4]);
  assert.equal(marksText([]), "");
  const text = pickText({ faces: [], edges: [], marks: [m] } as never);
  assert.ok(text.includes("mc.marks()") && text.includes('"r":3'), text);
  assert.deepEqual(pickSelection({ faces: [], edges: [], marks: [m] } as never).marks, [m]);
});

let modeller: Modeller | null = null;
const host: ScriptHost = {
  async build(doc: PartDoc) {
    modeller ??= new Modeller(await occ());
    const r = modeller.evaluate(doc);
    const data = r.body ? analyzeMesh(modeller.mesh(r.body, doc.name, [0.7, 0.7, 0.7]) as never) as PartData : null;
    return buildInfo(doc, { statuses: r.statuses, data, faceNames: r.body?.names ?? [], props: r.body ? modeller!.props(r.body) : null });
  },
};

const BRACKET = `const p = mc.newPart("Bracket");
p.setVar("W", "60 mm"); p.setVar("D", "40 mm"); p.setVar("H", "30 mm"); p.setVar("T", "4 mm");
const s = p.sketch("XY"); s.rect(0, 0, "W", "D");
const base = p.extrude(s, "T");
const u = p.sketch("XY"); u.rect(0, 18, "W", 4); p.extrude(u, "H");
const h = p.sketch(base.face("top")); h.circle(-15, -5, 2.75); h.circle(15, -5, 2.75); p.cut(h);`;

test("AT-AIV2-5 a script reads mc.marks() and cuts a hole where the circle is", async () => {
  const made = await runMacro(BRACKET, null, host, () => {});
  assert.ok(made.ok, made.error);
  const doc = made.doc as PartDoc;
  const v0 = (await host.build(doc)).volume!;
  near(v0, 15649.934, 0.01);
  const base = doc.features.find(x => x.type === "extrude")!;
  const f = faceFrame([0, 0, 1], [0, 0, 4]);
  const m = circleMark({ face: `${base.id}:end`, feature: base.name, n: 1 }, f, [0, -10, 4], [3, -10, 4]);
  const logs: string[] = [];
  const r = await runMacro(`const m = mc.marks()[0];
log(m.n, m.kind, m.r);
const p = mc.part; const k = p.sketch({ face: m.face }); k.circle(m.at[0], m.at[1], m.r); p.cut(k);`, doc, host, (_k, t) => logs.push(t), "dev", pickSelection({ faces: [], edges: [], marks: [m] } as never));
  assert.ok(r.ok, r.error);
  assert.deepEqual(logs, ["1 circle 3"]);
  const v = (await host.build(r.doc as PartDoc)).volume!;
  near(v, 15649.934 - Math.PI * 9 * 4, 0.05);
  // mc.marks() gives copies: a script cannot change the list the next run gets.
  const r2 = await runMacro("mc.marks()[0].r = 99; log(mc.marks()[0].r);", doc, host, (_k, t) => logs.push(t), "dev", pickSelection({ faces: [], edges: [], marks: [m] } as never));
  assert.ok(r2.ok, r2.error); assert.equal(logs[1], "3");
});

test("AT-AIV3-1 points: on a flat face in its plane, on a round face by their place and normal", () => {
  const f = faceFrame([0, 0, 1], [0, 0, 4]);
  const a = pointMark(on, f, [10, -5, 4.03], [0, 0, 2]);
  assert.equal(a.kind, "point"); assert.equal(a.flat, true);
  assert.deepEqual(a.at, [10, -5]); assert.deepEqual(a.points, [[10, -5, 4]]); assert.deepEqual(a.normal, [0, 0, 1]);
  const w = pointMark({ ...on, n: 2, face: "f3:side:0" }, null, [-12.25, -5, 2], [1, 0, 0]);
  assert.equal(w.flat, false); assert.equal(w.at, undefined); assert.deepEqual(w.normal, [1, 0, 0]);
  const c = circleMark({ ...on, n: 3 }, f, [0, -10, 4], [3, -10, 4]);
  assert.deepEqual(pointCount([a, w, c]), { n: 2, all: false, faces: ["Base"] });
  assert.equal(pointCount([a, w]).all, true);
  const text = marksText([a, w]);
  assert.ok(text.includes('"kind":"point"') && text.includes("normal"), text);
});

test("AT-AIV3-3 a script cuts a hole at every point", async () => {
  const made = await runMacro(BRACKET, null, host, () => {});
  const doc = made.doc as PartDoc;
  const base = doc.features.find(x => x.type === "extrude")!;
  const f = faceFrame([0, 0, 1], [0, 0, 4]);
  const at = (n: number, x: number, y: number) => pointMark({ face: `${base.id}:end`, feature: base.name, n }, f, [x, y, 4], [0, 0, 1]);
  const ms = [at(1, -5, -12), at(2, 0, -12), at(3, 5, -12)];
  const r = await runMacro(`const p = mc.part;
for (const m of mc.marks()) { const k = p.sketch({ face: m.face }); k.circle(m.at[0], m.at[1], 1.5); p.cut(k); }`, doc, host, () => {}, "dev", pickSelection({ faces: [], edges: [], marks: ms } as never));
  assert.ok(r.ok, r.error);
  near((await host.build(r.doc as PartDoc)).volume!, 15649.934 - 3 * Math.PI * 2.25 * 4, 0.05);
});
