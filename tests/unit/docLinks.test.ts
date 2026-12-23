// Documents opened from an assembly in tabs of their own (src/docLinks.ts): which way a document goes when a tab is shown.
import test from "node:test";
import assert from "node:assert/strict";
import { compareLink, docText, entryAt, linkPath, placeEntry, putEntry, type AsmSide, type DocLink } from "../../src/docLinks";
import { newPart } from "../../src/model/doc";
import { IDENTITY } from "../../src/asm/math";
import { baseFrom } from "../../src/asm/refs";
import type { AsmDoc } from "../../src/asm/types";
import type { PartDoc } from "../../src/model/types";

const part = (name: string, note = ""): PartDoc => { const p = newPart(name); p.id = `id-${name}`; p.props = { ...p.props, description: note }; return p; };
const asm = (id: string, parts: AsmDoc["parts"]): AsmDoc => ({ schema: 1, kind: "assembly", id, name: id, units: { length: "mm", decimals: 2 }, components: Object.keys(parts).map(k => ({ id: `c${k}`, name: `${k}<1>`, part: k, tf: IDENTITY })), parts });
const side = (doc: AsmDoc): AsmSide => ({ doc, undo: [], redo: [], rev: 0 });
const link = (key: string, d: PartDoc | AsmDoc): DocLink => ({ tab: "a", key, sent: docText(d), rev: 0 });

test("DL-1 an edit in the part's tab goes to the assembly as one undo step, then both hold the same", () => {
  const p = part("Pin"), st = side(asm("A", { p: { name: "Pin", doc: p } })), l = link("p", p), was = st.doc;
  assert.equal(compareLink(l, p, 0, st.doc), "same");
  const edited = part("Pin", "longer");
  assert.equal(compareLink(l, edited, 1, st.doc), "give");
  putEntry(st, "p", edited);
  assert.equal(entryAt(st.doc, "p")!.doc.props.description, "longer");
  assert.equal(was.parts.p.doc.props.description, "", "the document before the step is untouched");
  assert.deepEqual([st.undo.length, st.rev], [1, 1]);
  Object.assign(l, { sent: docText(edited), rev: 1 });
  assert.equal(compareLink(l, edited, 1, st.doc), "same");
});

test("DL-2 what a rebuild refreshes by itself (no edit) is not a change", () => {
  const p = part("Pin"), a = asm("A", { p: { name: "Pin", doc: p } });
  assert.equal(compareLink(link("p", p), part("Pin", "refreshed"), 0, a), "same");
});

test("DL-3 a change made in the assembly (or its undo) goes to the part's tab; the tab's own edits win over it", () => {
  const p = part("Pin"), a = asm("A", { p: { name: "Pin", doc: part("Pin", "from the assembly") } }), l = link("p", p);
  assert.equal(compareLink(l, p, 0, a), "take");
  assert.equal(compareLink(l, part("Pin", "own"), 3, a), "give");
});

test("DL-4 a component deleted from the assembly, or replaced by a sub-assembly, leaves the tab on its own", () => {
  const p = part("Pin");
  assert.equal(compareLink(link("p", p), p, 0, asm("A", {})), "gone");
  assert.equal(compareLink(link("p", p), p, 0, asm("A", { p: { name: "S", doc: newPart("x"), asm: asm("S", {}) } })), "gone");
});

test("DL-5 a part inside a sub-assembly: found by its path of keys, changed there alone", () => {
  const sub = asm("S", { q: { name: "Q", doc: part("Q"), link: { path: "Q.mcadprt", hash: "" } } });
  const st = side(asm("A", { s: { name: "S", doc: newPart("x"), asm: sub, link: { path: "sub/S.mcadasm", hash: "" } } }));
  putEntry(st, "s/q", part("Q", "deep"));
  assert.equal(entryAt(st.doc, "s/q")!.doc.props.description, "deep");
  assert.equal(entryAt(st.doc, "s/none"), null);
  assert.equal(linkPath(st.doc, "s/q"), "sub/Q.mcadprt");
  assert.equal(linkPath(st.doc, "s"), "sub/S.mcadasm");
  assert.deepEqual([...baseFrom(new Map([["sub/q.mcadprt", "1"], ["other.mcadprt", "2"]]), "sub/S.mcadasm")], [["q.mcadprt", "1"]]);
});

test("DL-6 only file hashes moved on in a sub-assembly: no change", () => {
  const s = (hash: string) => asm("S", { q: { name: "Q", doc: part("Q"), link: { path: "Q.mcadprt", hash } } });
  assert.equal(compareLink(link("s", s("aa11")), s("aa11"), 0, asm("A", { s: { name: "S", doc: newPart("x"), asm: s("bb22") } })), "same");
});

test("DL-7 a new part in place joins the assembly once it has something in it, fixed at the origin", () => {
  const st = side(asm("A", {})), p = part("Lid"), l: DocLink = { tab: "a", key: "n", sent: "", rev: -1, place: { id: "c9" } };
  assert.equal(compareLink(l, p, 5, st.doc), "same");
  p.features.push({ id: "x1", type: "axis", name: "Axis1", kind: "std" } as never);
  assert.equal(compareLink(l, p, 6, st.doc), "give");
  assert.equal(placeEntry(st, "n", "c9", p, ".mcadprt"), "Lid");
  const c = st.doc.components[0];
  assert.deepEqual([c.id, c.name, c.fixed, st.doc.parts.n.file], ["c9", "Lid<1>", true, "Lid.mcadprt"]);
});
