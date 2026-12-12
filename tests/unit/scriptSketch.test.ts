// Macro API, sketches (docs/FRS-scripting.md SC7, AT-SC7-1..6): relations, dimensions, reading a sketch,
// splines, ellipses, text and offsets.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "three/examples/jsm/libs/opentype.module.js";
import { Modeller } from "../../src/kernel/model";
import { analyzeMesh } from "../../src/topology";
import type { PartDoc } from "../../src/model/types";
import { buildInfo } from "../../src/script/buildInfo";
import { runMacro } from "../../src/script/run";
import { fillText } from "../../src/script/fillText";
import { outlineFrom } from "../../src/sketch/text";
import type { ScriptHost } from "../../src/script/api";
import { occ } from "./occ";

const font = (() => { const b = readFileSync(join(process.cwd(), "node_modules/dejavu-fonts-ttf/ttf/DejaVuSans.ttf")); return parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)) as never; })();
let modeller: Modeller | null = null;
const host: ScriptHost = {
  async build(doc: PartDoc) {
    await fillText(doc, e => outlineFrom(font, e));
    modeller ??= new Modeller(await occ());
    const r = modeller.evaluate(doc);
    const data = r.body ? analyzeMesh(modeller.mesh(r.body, doc.name, [0.7, 0.7, 0.7]) as never) : null;
    return buildInfo(doc, { statuses: r.statuses, data, faceNames: r.body?.names ?? [], props: r.body ? modeller.props(r.body) : null });
  },
};
const val = async (code: string) => {
  const r = await runMacro(code, null, host, () => {});
  assert.ok(r.ok, r.error);
  return JSON.parse(r.value!);
};
const fails = async (code: string, re: RegExp) => {
  const r = await runMacro(code, null, host, () => {});
  assert.ok(!r.ok && re.test(r.error!), r.error);
};
const near = (a: number, b: number, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

test("AT-SC7-1 a line made horizontal, 40 long, starting on the origin", async () => {
  const v = await val(`const p = mc.newPart("L"); const s = p.sketch("XY");
    const l = s.line(3, 2, 30, 9);
    s.relate("horizontal", l);
    s.relate("coincident", s.ends(l)[0], s.origin);
    s.dimension("length", l, 40);
    return { a: s.at(s.ends(l)[0]), b: s.at(s.ends(l)[1]), st: s.status(), rels: s.relations().map(r => r.type), dims: s.dimensions() };`);
  near(v.a[0], 0); near(v.a[1], 0); near(v.b[0], 40); near(v.b[1], 0);
  assert.equal(v.st.state, "fully");
  assert.deepEqual(v.rels, ["horizontal", "coincident"]);
  assert.equal(v.dims[0].name, "D1@Sketch1");
  near(v.dims[0].value, 40);
});

test("AT-SC7-2 a dimensioned rectangle drives the part", async () => {
  const v = await val(`const p = mc.newPart("R"); const s = p.sketch("XY");
    const r = s.rect(10, 10, 100, 50);
    const w = s.dimension("length", r[0], 120), h = s.dimension("length", r[1], 70);
    s.relate("coincident", s.ends(r[0])[0], s.origin);
    const st = s.status();
    p.extrude(s, 10);
    const v1 = (await p.build()).volume;
    p.setDim(w, 150);
    const v2 = (await p.build()).volume;
    return { st, v1, v2 };`);
  assert.equal(v.st.state, "fully");
  near(v.v1, 84000, 1e-3); near(v.v2, 105000, 1e-3);
});

test("AT-SC7-3 conflicts and extra dimensions are refused and change nothing", async () => {
  await fails(`const s = mc.newPart("C").sketch("XY"); const l = s.line(0, 0, 10, 0); s.relate("horizontal", l); s.relate("vertical", l);`, /conflicts.*nothing/);
  await fails(`const s = mc.newPart("C").sketch("XY"); const l = s.line(0, 0, 10, 0); s.dimension("length", l, 10); s.relate("coincident", s.ends(l)[0], s.origin); s.relate("coincident", s.ends(l)[1], s.origin);`, /conflicts/);
  await fails(`const s = mc.newPart("C").sketch("XY"); const r = s.rect(0, 0, 20, 10); s.dimension("length", r[0], 20); s.dimension("length", r[2], 30);`, /driven/);
  const v = await val(`const s = mc.newPart("C").sketch("XY"); const r = s.rect(0, 0, 20, 10);
    const d1 = s.dimension("length", r[0], 20);
    let err = ""; try { s.dimension("length", r[2], 30); } catch (e) { err = e.message; }
    const ref = s.dimension("length", r[2], undefined, { driven: true });
    return { err, dims: s.dimensions(), len: s.entity(r[2]).length };`);
  assert.match(v.err, /driven/);
  assert.equal(v.dims.length, 2);
  assert.ok(v.dims[1].driven);
  near(v.len, 20);
});

test("AT-SC7-4 equal, concentric, diameter and tangent", async () => {
  const v = await val(`const s = mc.newPart("E").sketch("XY");
    const a = s.circle(0, 0, 10), b = s.circle(1, 2, 6);
    s.relate("concentric", a, b); s.relate("equal", a, b); s.dimension("diameter", a, 30);
    const l = s.line(-40, 20, 40, 20); s.relate("horizontal", l); s.relate("tangent", l, a);
    const A = s.entity(a), B = s.entity(b), L = s.entity(l);
    return { ra: A.radius, rb: B.radius, ca: A.center, cb: B.center, y: L.start[1] };`);
  near(v.ra, 15); near(v.rb, 15);
  near(v.ca[0], v.cb[0]); near(v.ca[1], v.cb[1]);
  near(Math.abs(v.y - v.ca[1]), 15, 1e-5);
});

test("AT-SC7-5 ellipse, closed spline and text make solids", async () => {
  const v = await val(`const p = mc.newPart("S");
    const s = p.sketch("XY"); s.ellipse(0, 0, 20, 30); p.extrude(s, 10);
    const ve = (await p.build()).volume;
    const q = mc.newPart("Sp"); const k = q.sketch("XY"); k.spline([[0, 0], [20, -5], [30, 10], [10, 20]], true); q.extrude(k, 5);
    const vs = (await q.build()).volume;
    const t = mc.newPart("T"); const m = t.sketch("XY"); const id = m.text(0, 0, "MC", 10); t.extrude(m, 2);
    const vt = (await t.build()).volume;
    return { ve, vs, vt, e: s.entities().find(e => e.type === "ellipse"), txt: m.entity(id) };`);
  near(v.ve, Math.PI * 600 * 10, 0.5);
  assert.ok(v.vs > 100, String(v.vs));
  assert.ok(v.vt > 50, String(v.vt));
  assert.deepEqual(v.e.radii.map((r: number) => Math.round(r)), [30, 20]);
  assert.equal(v.txt.text, "MC");
});

test("AT-SC7-6 offsets of a rectangle, a slot and a circle", async () => {
  const v = await val(`const p = mc.newPart("O"); const s = p.sketch("XY");
    const r = s.rect(0, 0, 100, 60); s.offset(r, 5); p.extrude(s, 10);
    const vr = (await p.build()).volume;
    const q = mc.newPart("Q"); const k = q.sketch("XY"); const sl = k.slot(0, 0, 50, 0, 20); k.offset(sl, 5); q.extrude(k, 10);
    const vs = (await q.build()).volume;
    const c = mc.newPart("C").sketch("XY"); const ci = c.circle(0, 0, 10); const o = c.offset(ci, -3);
    return { vr, vs, r: c.entity(o[0]).radius };`);
  near(v.vr, (110 * 70 - 100 * 60) * 10, 1e-3);
  near(v.vs, ((50 * 30 + Math.PI * 225) - (50 * 20 + Math.PI * 100)) * 10, 1);
  near(v.r, 7);
  await fails(`const s = mc.newPart("X").sketch("XY"); const l = s.line(0, 0, 10, 0); const a = s.arc(20, 0, 10, 180, 90); s.offset([l, a], 2);`, /tangent|corner/);
});
