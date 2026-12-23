/** The display mesh kept in a part file (src/model/preview.ts): written by Save, read back the same within 16 bits. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { decodePreview, encodePreview } from "../../src/model/preview";
import { packPart, unpackPartFile } from "../../src/model/file";
import type { PartData } from "../../src/topology";

function box(n: number): PartData {
  // A strip of n quads, so the vertex count can pass 65535 (32-bit indices).
  const pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= n; i++) pos.push(i * 0.5, 0, 0, i * 0.5, 20, 3);
  for (let i = 0; i < n; i++) { const a = 2 * i; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const positions = new Float32Array(pos);
  return {
    name: "b", color: [0.2, 0.4, 0.6], positions, normals: new Float32Array(positions.length), colors: null, index: new Uint32Array(idx),
    faces: [], edges: [], edgeSegs: new Float32Array([0, 0, 0, n * 0.5, 0, 0, 0, 20, 3, n * 0.5, 20, 3]), sharpSegs: 6,
    closed: false, volume: 1, area: 1, com: [0, 0, 0], bboxMin: [0, 0, 0], bboxMax: [n * 0.5, 20, 3],
  };
}

for (const n of [10, 40000]) test(`part preview: ${n} quads round trip`, () => {
  const d = box(n);
  const b = encodePreview(d)!;
  assert.ok(b);
  const r = decodePreview(b, "x")!;
  assert.equal(r.positions.length, d.positions.length);
  assert.deepEqual([...r.index], [...d.index]);
  const tol = (n * 0.5) / 65535;
  for (let i = 0; i < d.positions.length; i++) assert.ok(Math.abs(r.positions[i] - d.positions[i]) <= tol, `p${i}`);
  for (let i = 0; i < d.edgeSegs.length; i++) assert.ok(Math.abs(r.edgeSegs[i] - d.edgeSegs[i]) <= tol, `e${i}`);
  assert.equal(r.sharpSegs, 6);
  assert.deepEqual(r.color, d.color);
  // Normals of the strip face (0, -3, 20)/|.| or its opposite, unit length.
  const l = Math.hypot(r.normals[0], r.normals[1], r.normals[2]);
  assert.ok(Math.abs(l - 1) < 1e-5 && Math.abs(r.normals[0]) < 1e-5);
  assert.equal(r.faces.length, 0);
});

test("part preview: kept in the file, absent in old files, refused when not a preview", async () => {
  const doc = { schema: 1, kind: "part", id: "p", name: "P", units: { length: "mm", decimals: 2 }, props: {}, rollback: null, features: [] } as never;
  const pv = encodePreview(box(4))!;
  const withPv = await unpackPartFile((await packPart(doc, "t", undefined, pv)).slice().buffer);
  assert.deepEqual([...withPv.preview!], [...pv]);
  const without = await unpackPartFile((await packPart(doc, "t")).slice().buffer);
  assert.equal(without.preview, null);
  assert.equal(decodePreview(new Uint8Array(16), "x"), null);
  assert.equal(encodePreview(null), null);
});

test("assembly preview: a component's own colour is drawn on it and stays out of the part's kept mesh", async () => {
  const { encodeAsmPreview, placedPreview, readAsmPreview } = await import("../../src/asm/preview");
  const at = (x: number) => [1, 0, 0, x, 0, 1, 0, 0, 0, 0, 1, 0] as never;
  const d = box(4), faceColours = new Float32Array(d.positions.length).fill(0.5);
  const red = [0.8, 0.2, 0.2], partColour = [0.2, 0.4, 0.6];
  const comps = [{ id: "a", part: "k", tf: at(0), color: red }, { id: "b", part: "k", tf: at(50) }];
  // the built meshes: the coloured component first, without the part's face colours
  const kept = readAsmPreview(encodeAsmPreview(comps, [{ id: "a", data: { ...d, color: red as never } }, { id: "b", data: { ...d, colors: faceColours } }])!);
  const [a, b] = placedPreview(comps, kept);
  assert.deepEqual([...a.data.color], red);
  assert.equal(a.data.colors, null);
  assert.deepEqual([...b.data.color], partColour);
  assert.ok(b.data.colors, "the other component keeps the part's face colours");
  // every component coloured: the part's colour comes back once a component's is taken off
  const all = readAsmPreview(encodeAsmPreview([comps[0]], [{ id: "a", data: { ...d, color: red as never } }], () => partColour)!);
  assert.deepEqual([...placedPreview([{ id: "a", part: "k", tf: at(0) }], all)[0].data.color], partColour);
});
