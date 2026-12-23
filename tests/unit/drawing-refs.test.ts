// Drawing references after model changes (tests/drawings-model-change-tests.md, rows U-1..U-8): a dimension names its
// edge by face names; edits that make faces again under new names must not leave it hanging, and edits that really
// take the edge away must not move it onto a wrong one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { topology, type MEdge, type Topo } from "../../src/kernel/drawing";
import { followRefs, refindEdge, seenOf } from "../../src/drawing/refFollow";
import { refEdge } from "../../src/drawing/annot";
import { DrawingStore, newSheet } from "../../src/drawing/doc";
import type { DimAnnot, DrawingDoc, GeoRef } from "../../src/drawing/types";
import type { PartDoc } from "../../src/model/types";
import { appBuild, fromMacro, kernel, redrawn } from "./refLib";
import { occ } from "./occ";

const topo = async (d: PartDoc): Promise<Topo> => { const m = await kernel(); const r = m.evaluate(d); assert.ok(r.body, "part builds"); return topology(await occ(), r.body!.shape, r.body!.names); };
const plate = async () => (await fromMacro("plate", "P", { W: 120, D: 80, T: 12, R: 18, H: 15 })).doc as PartDoc;
const clone = <T>(o: T): T => JSON.parse(JSON.stringify(o));
const same = (a: MEdge, b: MEdge) => a.t === b.t && Math.hypot(a.m[0] - b.m[0], a.m[1] - b.m[1], a.m[2] - b.m[2]) < 1e-5;
const SIZE = 150;

/** A drawing with one dimension per edge (one reference each), as a front view would hold. */
function drawingOf(edges: MEdge[]): DrawingDoc {
  const sh = newSheet(1);
  sh.views.push({ id: "v1", name: "Front", orient: "front", x: 200, y: 150 } as never);
  sh.annots = edges.map((e, i) => ({ id: "d" + i, t: "dim", view: "v1", k: "al", refs: [{ e: e.k, h: e.m, p: "e" }], pos: [0, 0] } as DimAnnot));
  return { schema: 1, kind: "drawing", id: "drw", name: "D", sheets: [sh], props: {} } as never;
}
const refOf = (d: DrawingDoc, i: number) => ((d.sheets[0].annots![i] as DimAnnot).refs[0]) as Extract<GeoRef, { e: string }>;

/** Redraws the base sketch: every curve gets a new id, as deleting and drawing the rectangle again does. */
function redrawBase(doc: PartDoc): PartDoc {
  const d = clone(doc), s = d.features[0] as unknown as { ents: { id: string }[]; rels: unknown; dims: unknown }, map: Record<string, string> = {};
  for (const e of s.ents) map[e.id] = e.id + "x";
  const ren = (o: unknown): unknown => typeof o === "string" ? (map[o] ?? o) : Array.isArray(o) ? o.map(ren) : o && typeof o === "object" ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, ren(v)])) : o;
  s.ents = ren(s.ents) as never; s.rels = ren(s.rels); s.dims = ren(s.dims);
  let rest = JSON.stringify(d.features.slice(1));
  for (const [k, v] of Object.entries(map)) rest = rest.split(`:side:${k}"`).join(`:side:${v}"`);
  d.features = [d.features[0], ...JSON.parse(rest)];
  return d;
}
/** Deletes a feature and makes it again: same settings, a new id. */
function recreate(doc: PartDoc, name: string): PartDoc {
  const d = clone(doc), i = d.features.findIndex(f => f.name === name), f = d.features[i];
  d.features[i] = JSON.parse(JSON.stringify(f).split(`"${f.id}"`).join(`"${f.id}n"`));
  return d;
}

/** Follows every edge of A into B and checks each lands on the edge at the same place, or reports which do not. */
async function followAll(A: Topo, B: Topo) {
  const doc = drawingOf(A.edges);
  followRefs(doc, () => A, SIZE); // the drawing was last shown with A: each reference notes its edge
  const keys = new Set(B.edges.map(e => e.k));
  const res = followRefs(doc, () => B, SIZE);
  const wrong: string[] = [], dangling: string[] = [];
  A.edges.forEach((a, i) => {
    const r = refOf(doc, i), e = refEdge(r, B);
    if (!e) { dangling.push(a.k); return; }
    if (!same(a, e)) wrong.push(`${a.k} -> ${e.k}`);
  });
  return { res, wrong, dangling, lost: A.edges.filter(e => !keys.has(e.k)).length };
}

test("U-1 redrawn base sketch: every dimension finds its edge again", async () => {
  const doc = await plate();
  const A = await topo(doc), B = await topo(redrawBase(doc));
  const r = await followAll(A, B);
  assert.ok(r.lost >= 10, `the redraw renames edges (lost ${r.lost})`);
  assert.deepEqual(r.wrong, []);
  assert.deepEqual(r.dangling, []);
  assert.equal(r.res.found.length, r.lost);
});

test("U-2 hole made again: its rim and the edges around it come back", async () => {
  const doc = await plate();
  const A = await topo(doc), B = await topo(recreate(doc, "Bore"));
  const r = await followAll(A, B);
  assert.ok(r.lost >= 1);
  assert.deepEqual(r.wrong, []);
  assert.deepEqual(r.dangling, []);
});

test("U-3 size change: names kept, references stay and their hint follows", async () => {
  const doc = await plate();
  const A = await topo(doc);
  const d2 = clone(doc); (d2.vars as { name: string; expr: string }[]).find(v => v.name === "W")!.expr = "150 mm";
  const B = await topo(d2);
  const dr = drawingOf(A.edges);
  followRefs(dr, () => A, SIZE);
  const res = followRefs(dr, () => B, SIZE);
  assert.equal(res.found.length, 0, "nothing re-found: every name is still there");
  const keys = new Set(B.edges.map(e => e.k));
  A.edges.forEach((a, i) => { if (!keys.has(a.k)) return; const r = refOf(dr, i), e = refEdge(r, B); assert.ok(e); assert.deepEqual(r.h, e!.m, "the hint sits on the edge as it is now"); });
});

test("U-4 deleted hole: its rim stays dangling, never moved onto another circle", async () => {
  const doc = await plate();
  const A = await topo(doc);
  const d2 = clone(doc); const i = d2.features.findIndex(f => f.name === "Bore"); d2.features.splice(i, 1);
  const B = await topo(d2);
  const bore = A.edges.filter(e => e.t === "c" && e.k.split("|").some(n => n.startsWith(doc.features.find(f => f.name === "Bore")!.id)));
  assert.ok(bore.length >= 1);
  const dr = drawingOf(bore);
  followRefs(dr, () => A, SIZE);
  followRefs(dr, () => B, SIZE);
  bore.forEach((_, k) => assert.equal(refEdge(refOf(dr, k), B), null, "the bore rim is gone"));
});

test("U-5 a fillet on the referenced edge: two equal candidates, so it stays dangling", () => {
  const ref = { e: "a|b", h: [0, 0, 0], p: "e", g: { t: "l", d: [1, 0, 0] } } as Extract<GeoRef, { e: string }>;
  const t = { edges: [
    { k: "a|f", t: "l", a: [-10, 2, 0], b: [10, 2, 0], m: [0, 2, 0] },
    { k: "b|f", t: "l", a: [-10, 0, -2], b: [10, 0, -2], m: [0, 0, -2] },
  ], cyls: [] } as unknown as Topo;
  assert.equal(refindEdge(ref, t, 100), null);
  // One clearly nearer: taken.
  (t.edges[1] as { a: number[]; b: number[]; m: number[] }).a = [-10, 0, -9]; (t.edges[1] as { b: number[] }).b = [10, 0, -9]; (t.edges[1] as { m: number[] }).m = [0, 0, -9];
  assert.equal(refindEdge(ref, t, 100)?.k, "a|f");
});

test("U-6 kind, direction and radius must fit", () => {
  const line = { e: "x|y", h: [0, 0, 0], p: "e", g: { t: "l", d: [1, 0, 0] } } as Extract<GeoRef, { e: string }>;
  const across = { edges: [{ k: "p|q", t: "l", a: [0, -10, 0], b: [0, 10, 0], m: [0, 0, 0] }], cyls: [] } as unknown as Topo;
  assert.equal(refindEdge(line, across, 100), null, "a line across is not the same line");
  const circle = { e: "x|y", h: [5, 0, 0], p: "c", g: { t: "c", c: [0, 0, 0], r: 5, ax: [0, 0, 1] } } as Extract<GeoRef, { e: string }>;
  const t = { edges: [{ k: "p|q", t: "c", a: [9, 0, 0], b: [9, 0, 0], m: [9, 0, 0], c: [0, 0, 0], r: 9, ax: [0, 0, 1] }], cyls: [] } as unknown as Topo;
  assert.equal(refindEdge(circle, t, 100), null, "radius 5 → 9 is another hole");
  (t.edges[0] as { r: number }).r = 5.5;
  assert.equal(refindEdge(circle, t, 100)?.k, "p|q", "radius 5 → 5.5 is the same hole made bigger");
  // Without what it was (older drawings): only within 2 % of the model.
  const blind = { e: "x|y", h: [5, 1, 0], p: "e" } as Extract<GeoRef, { e: string }>;
  const near = { edges: [{ k: "p|q", t: "l", a: [5, 0, -1], b: [5, 0, 1], m: [5, 0, 1] }], cyls: [] } as unknown as Topo;
  assert.equal(refindEdge(blind, near, 100)?.k, "p|q");
  assert.equal(refindEdge(blind, near, 20), null);
});

test("U-7 assembly references stay with their component", () => {
  const ref = { e: "c1@a|c1@b", h: [0, 0, 0], p: "e", g: { t: "l", d: [1, 0, 0] } } as Extract<GeoRef, { e: string }>;
  const t = { edges: [{ k: "c2@a|c2@b", t: "l", a: [-5, 0, 0], b: [5, 0, 0], m: [0, 0, 0] }], cyls: [] } as unknown as Topo;
  assert.equal(refindEdge(ref, t, 100), null, "another component's edge is never taken");
});

test("U-8 amend: no undo step, a saved drawing stays saved, Undo keeps the fix", () => {
  const dr = drawingOf([{ k: "old|x", t: "l", a: [-5, 0, 0], b: [5, 0, 0], m: [0, 0, 0] } as MEdge]);
  const st = new DrawingStore(dr);
  st.change("Rename", d => { d.name = "E"; });
  st.markSaved();
  const now = { edges: [{ k: "new|x", t: "l", a: [-5, 0, 0], b: [5, 0, 0], m: [0, 0, 0] }], cyls: [] } as unknown as Topo;
  assert.ok(st.amend(d => { followRefs(d, () => now, 100); }));
  assert.equal(st.dirty, false);
  assert.equal(refOf(st.doc, 0).e, "new|x");
  st.undo();
  assert.equal(st.doc.name, "D");
  assert.equal(refOf(st.doc, 0).e, "new|x", "Undo of the rename keeps the found reference");
  assert.equal(seenOf(now.edges[0]).t, "l");
});

test("U-9 every stress part with all its sketches drawn again: no dimension left hanging or moved", async () => {
  const { TEMPLATES } = await import("../fixtures/refs/parts.mjs") as { TEMPLATES: Record<string, { vars: Record<string, number> }> };
  const rows: string[] = [];
  for (const [name, tp] of Object.entries(TEMPLATES)) {
    const doc = (await appBuild((await fromMacro(name, name, tp.vars)).doc as PartDoc)).doc;
    const got = await appBuild(redrawn(doc));
    if (got.bad.length) { rows.push(`${name}: the redrawn part does not build (${got.bad.join("; ")}): skipped`); continue; }
    const A = await topo(doc), B = await topo(got.doc);
    const r = await followAll(A, B);
    rows.push(`${name}: ${A.edges.length} edges, ${r.lost} renamed, ${r.res.found.length} found, ${r.dangling.length} hanging, ${r.wrong.length} wrong`);
    if (r.wrong.length || r.dangling.length) rows.push("  wrong: " + r.wrong.join(", ") + "\n  hanging: " + r.dangling.join(", "));
  }
  console.log(rows.join("\n"));
  assert.ok(!rows.some(r => r.startsWith("  wrong") || r.includes("skipped")), rows.join("\n"));
  assert.ok(!rows.some(r => / [1-9]\d* hanging/.test(r)), rows.join("\n"));
});
