import { test } from "node:test";
import assert from "node:assert/strict";
import { LONG, restore, sameSnap, snap, snapSize } from "../../src/undoSnap";
import { DocStore } from "../../src/model/doc";
import { DrawingStore } from "../../src/drawing/doc";
import type { PartDoc } from "../../src/model/types";

/** A body's BREP text as an imported part holds it: megabytes that never change while other things are edited. */
const body = (n: number, seed = 0) => Array.from({ length: n }, (_, i) => String.fromCharCode(48 + ((i + seed) * 7919) % 40)).join("");

const part = (brep: string): PartDoc => ({ id: "d", name: "P", features: [{ id: "f1", type: "import", name: "Imported", brep, file: "a.step" }], vars: [], units: { length: "mm" } } as unknown as PartDoc);

test("a snapshot gives back an equal document, odd strings included", () => {
  const big = body(LONG + 5);
  const doc = { a: 1, s: "x", big, list: [big, "\uE000mcS:0", "\uE000", ""], nested: { big2: body(LONG * 2, 3) }, n: null, f: 1.5e-7 };
  const s = snap(doc);
  assert.equal(typeof s, "object");
  assert.deepEqual(restore(s), doc);
  assert.equal(snap({ a: 1 }), JSON.stringify({ a: 1 }), "no long strings: plain text");
  assert.deepEqual(restore(snap({ a: [1, "b"] })), { a: [1, "b"] });
});

test("an unchanged document snaps the same, a changed long string does not", () => {
  const big = body(LONG + 10);
  const a = snap({ big, v: 1 });
  assert.ok(sameSnap(a, snap(restore(a))));
  assert.ok(!sameSnap(a, snap({ big, v: 2 })));
  const other = big.slice(0, -1) + (big.endsWith("0") ? "1" : "0");
  assert.ok(!sameSnap(a, snap({ big: other, v: 1 })));
});

test("200 part edits keep one copy of a 4 MB body and undo every step back", () => {
  const brep = body(4_000_000);
  const doc = part(brep), start = JSON.stringify(doc);
  const s = new DocStore(doc);
  const t0 = performance.now();
  for (let i = 0; i < 200; i++) assert.ok(s.change("v" + i, d => { d.vars = [{ name: "a", expr: String(i) }] as PartDoc["vars"]; }));
  const ms = (performance.now() - t0) / 200;
  const size = s.historySize();
  assert.equal(size.long, brep.length, "the body is held once");
  assert.ok(size.text < 100_000, `history text ${size.text}`);
  assert.ok(ms < 5, `${ms.toFixed(2)} ms per edit`);
  assert.ok(s.dirty);
  const seen: string[] = [JSON.stringify(s.doc.vars)];
  while (s.canUndo) { s.undo(); seen.push(JSON.stringify(s.doc.vars)); }
  assert.equal(seen.length, 201, "all 200 edits undo");
  assert.equal(seen.at(-1), "[]", "back to the document as opened");
  assert.ok(!s.dirty);
  let n = 0;
  while (s.canRedo) { s.redo(); n++; }
  assert.equal(n, 200);
  assert.equal(s.doc.vars[0].expr, "199");
  assert.equal((s.doc.features[0] as { brep: string }).brep, brep);
  // one change more than the history keeps, then all the way back is the document as it was
  const fresh = new DocStore(part(brep));
  fresh.change("one", d => { d.name = "Q"; });
  fresh.undo();
  assert.equal(JSON.stringify(fresh.doc), start);
  assert.ok(!fresh.dirty);
});

test("a changed body is a step of its own, and undo brings the old body back", () => {
  const s = new DocStore(part(body(LONG * 3)));
  const old = (s.doc.features[0] as { brep: string }).brep;
  assert.ok(s.change("heal", d => { (d.features[0] as { brep: string }).brep = body(LONG * 3, 1); }));
  assert.ok(!s.change("same", d => { (d.features[0] as { brep: string }).brep = body(LONG * 3, 1); }), "an equal text is no change");
  s.undo();
  assert.equal((s.doc.features[0] as { brep: string }).brep, old);
  assert.ok(!s.dirty);
  assert.equal(snapSize([snap(s.doc)]).long, old.length);
});

test("a drawing that carries its part's body keeps one copy too", () => {
  const brep = body(1_000_000);
  const d = new DrawingStore({ id: "w", name: "D", sheets: [], source: { kind: "part", doc: part(brep) } } as never);
  for (let i = 0; i < 50; i++) d.change("n" + i, x => { (x as { name: string }).name = "D" + i; });
  for (let i = 0; i < 50; i++) d.undo();
  assert.ok(!d.dirty);
  assert.equal(((d.doc as unknown as { source: { doc: PartDoc } }).source.doc.features[0] as { brep: string }).brep, brep);
});
