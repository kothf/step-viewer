// Entries kept for viewers outside the app (the Double Commander lister, native/dc-wlx): sheet pictures in
// drawings and component places in assemblies. The app ignores them when opening.
import { test } from "node:test";
import assert from "node:assert/strict";
import { packDrawing, unpackDrawing } from "../../src/drawing/file";
import { packAsm, unpackAsmFile } from "../../src/asm/file";
import { placedText } from "../../src/asm/preview";
import { unzipLimited } from "../../src/model/zip";
import type { DrawingDoc } from "../../src/drawing/types";
import type { AsmDoc } from "../../src/asm/types";

const drawing = {
  kind: "drawing", id: "d1", name: "Bracket drawing", props: {},
  source: { kind: "part", doc: { id: "p1" }, name: "Bracket" },
  sheets: [{ id: "s1", views: [], annots: [] }, { id: "s2", views: [], annots: [] }],
} as unknown as DrawingDoc;

test("a drawing keeps one SVG per sheet and an index of names and sizes", async () => {
  const svg = (n: number) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 297"><text>${n}</text></svg>`;
  const bytes = await packDrawing(drawing, "test", undefined, null, [
    { name: "Sheet 1", w: 420, h: 297, svg: svg(1) }, { name: "Детали", w: 297, h: 210, svg: svg(2) },
  ]);
  const files = await unzipLimited(bytes.slice().buffer as ArrayBuffer);
  const dec = new TextDecoder();
  assert.deepEqual(JSON.parse(dec.decode(files.get("sheets/index.json"))), [{ name: "Sheet 1", w: 420, h: 297 }, { name: "Детали", w: 297, h: 210 }]);
  assert.equal(dec.decode(files.get("sheets/2.svg")), svg(2));
  // the app opens it as before
  const back = await unpackDrawing(bytes.slice().buffer as ArrayBuffer);
  assert.equal(back.doc.sheets.length, 2);
  // no pictures, no entries
  const plain = await unzipLimited((await packDrawing(drawing, "test")).slice().buffer as ArrayBuffer);
  assert.equal([...plain.keys()].some(k => k.startsWith("sheets/")), false);
});

test("an assembly with display meshes keeps where its shown components sit", async () => {
  const tf = [1, 0, 0, 10.0000004, 0, 1, 0, 0, 0, 0, 1, 0];
  const text = placedText([{ id: "c1", part: "p", tf }, { id: "c2", part: "p", tf, color: [0.5, 0.25, 1] }]);
  assert.deepEqual(JSON.parse(text), [["p", [1, 0, 0, 10, 0, 1, 0, 0, 0, 0, 1, 0]], ["p", [1, 0, 0, 10, 0, 1, 0, 0, 0, 0, 1, 0], [0.5, 0.25, 1]]]);
  const doc = { kind: "assembly", id: "a", name: "A", units: { length: "mm" }, parts: {}, components: [], mates: [] } as unknown as AsmDoc;
  const files = async (b: Uint8Array) => unzipLimited(b.slice().buffer as ArrayBuffer);
  assert.ok((await files(await packAsm(doc, "t", new Uint8Array(8), null, text))).has("placed.json"));
  // only beside a preview: places alone give a viewer nothing to draw
  assert.equal((await files(await packAsm(doc, "t", null, null, text))).has("placed.json"), false);
  assert.equal((await unpackAsmFile((await packAsm(doc, "t", new Uint8Array(8), null, text)).slice().buffer as ArrayBuffer)).doc.name, "A");
});
