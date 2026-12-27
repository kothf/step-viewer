// Simulation results kept with a model (.mcadres): the codec, the file, and the copy inside part and assembly files.
import { test } from "node:test";
import assert from "node:assert/strict";
import { decodeValue, encodeValue, keyHash, laterResults, pressStudy, roundF32, sameResults, slim, stableJson, studySize, packResults, resultsHead, resultsName, unpackResults } from "../../src/sim/resultsFile";
import { packPart, unpackPartFile } from "../../src/model/file";
import { packAsm, unpackAsmFile } from "../../src/asm/file";
import { newPart } from "../../src/model/doc";
import type { AsmDoc } from "../../src/asm/types";
import { memDir, writeRefs } from "../../src/asm/refs";
import { sameDoc } from "../../src/pdm/codec";

const buf = (u: Uint8Array) => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer;

const sample = () => ({
  passes: [{ pass: 1, p: 2, change: null, energy: 12.5, errors: [null, 3.2], u: Float32Array.from([1, 2, 3, -4.5]), vm: new Float32Array([0.25, NaN]), dom: Int32Array.from([0, 1, -1]), modes: [{ hz: 120.5, x: Float64Array.from([1e-9, Math.PI]) }] },
    { pass: 2, p: 3, change: 0.4, energy: Infinity, low: -Infinity, u: new Float32Array(0), flags: Uint8Array.from([1, 0, 255]) }],
  ids: ["s1", "l1"],
  mesh: { pos: Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0]), nrm: Float32Array.from([0, 0, 1, 0, 0, 1, 0, 0, 1]), index: Uint32Array.from([0, 1, 2]) },
  gone: undefined,
});

test("results keep typed arrays, NaN and infinities", () => {
  const v = sample(), { json, bin } = encodeValue(v);
  const back = decodeValue(json, bin) as ReturnType<typeof sample>;
  assert.ok(back.passes[0].u instanceof Float32Array);
  assert.deepEqual(Array.from(back.passes[0].u), [1, 2, 3, -4.5]);
  assert.ok(Number.isNaN(back.passes[0].vm[1]));
  assert.ok(back.passes[0].dom instanceof Int32Array && back.passes[0].dom[2] === -1);
  assert.ok(back.passes[0].modes[0].x instanceof Float64Array && back.passes[0].modes[0].x[1] === Math.PI);
  assert.equal(back.passes[1].energy, Infinity);
  assert.equal((back.passes[1] as { low: number }).low, -Infinity);
  assert.deepEqual(back.passes[0].errors, [null, 3.2]);
  assert.ok(back.mesh.index instanceof Uint32Array);
  assert.deepEqual(Array.from(back.passes[1].flags as Uint8Array), [1, 0, 255]);
  assert.ok(!("gone" in back));
});

test("a results file names its model and keeps each study", async () => {
  const bytes = await packResults({ doc: "doc-1", model: "Bracket", saved: "2026-11-24T10:00:00.000Z", active: "st2", studies: [
    { id: "st1", name: "Static 1", kind: "static", key: keyHash("a"), at: "2026-11-24T09:00:00.000Z", data: sample() },
    { id: "st2", name: "Heat", kind: "thermal", key: keyHash("b"), at: "2026-11-24T09:30:00.000Z", data: { passes: [{ vm: Float32Array.from([25, 80]) }] } },
  ] }, "test", new Map([["st2", [{ name: "Bracket Heat-thermal.json", data: "{}" }]]]));
  const head = await resultsHead(bytes);
  assert.equal(head?.doc, "doc-1");
  assert.equal(head?.studies.length, 2);
  assert.deepEqual(head?.studies[1].thermal, ["thermal/Bracket Heat-thermal.json"]);
  const r = await unpackResults(bytes);
  assert.equal(r.model, "Bracket");
  // the study on screen when it was saved opens again (as in other CAD apps)
  assert.equal(r.active, "st2");
  assert.deepEqual(r.studies.map(s => s.id), ["st1", "st2"]);
  assert.equal(r.studies[0].key, keyHash("a"));
  assert.deepEqual(Array.from((r.studies[1].data as { passes: { vm: Float32Array }[] }).passes[0].vm), [25, 80]);
  assert.equal(await resultsHead(new TextEncoder().encode("not a zip")), null);
});

test("the key fingerprint tells states apart", () => {
  assert.equal(keyHash("[1,2,3]"), keyHash("[1,2,3]"));
  assert.notEqual(keyHash("[1,2,3]"), keyHash("[1,2,4]"));
  assert.notEqual(keyHash(""), keyHash(" "));
  // a document read from its file has its keys sorted: the key must not depend on the order
  assert.equal(stableJson([{ b: 1, a: { d: [1, { z: 0, y: 1 }], c: null } }]), stableJson([{ a: { c: null, d: [1, { y: 1, z: 0 }] }, b: 1 }]));
  assert.equal(resultsName("Bracket.mcadprt"), "Bracket.mcadres");
  assert.equal(resultsName("My asm.v2.mcadasm"), "My asm.v2.mcadres");
});

test("a part and an assembly saved as one file carry their results; old files have none", async () => {
  const res = await packResults({ doc: "p", model: "P", saved: "", studies: [] }, "test");
  const part = newPart("P");
  const withRes = await unpackPartFile(buf(await packPart(part, "test", undefined, null, res)));
  assert.deepEqual(Array.from(withRes.results!), Array.from(res));
  assert.equal((await unpackPartFile(buf(await packPart(part, "test")))).results, null);
  const asm = { schema: 1, kind: "assembly", id: "a", name: "A", units: { length: "mm", decimals: 2 }, parts: {}, components: [] } as unknown as AsmDoc;
  assert.deepEqual(Array.from((await unpackAsmFile(buf(await packAsm(asm, "test", null, res)))).results!), Array.from(res));
  assert.equal((await unpackAsmFile(buf(await packAsm(asm, "test")))).results, null);
});

const study = (id: string, at: string, data: unknown = { passes: [{ vm: Float32Array.from([1, 2, 3]) }] }) => ({ id, name: id, kind: "static", key: keyHash(id), at, data });

test("plot values are kept to five digits, places exactly, equal arrays once", () => {
  const u = Float32Array.from({ length: 5000 }, (_, i) => Math.sin(i) * 0.123456789), pos = Float32Array.from(u);
  const r = roundF32(u);
  for (let i = 0; i < u.length; i++) assert.ok(Math.abs(r[i] - u[i]) <= 1.6e-5 * Math.abs(u[i]));
  assert.ok(Number.isNaN(roundF32(Float32Array.from([NaN]))[0]) && roundF32(Float32Array.from([Infinity]))[0] === Infinity && Number.isFinite(roundF32(Float32Array.from([3.4028234e38]))[0]));
  const { json, bin } = encodeValue({ u, again: u.slice(), mesh: { pos } }, true), back = decodeValue(json, bin) as { u: Float32Array; again: Float32Array; mesh: { pos: Float32Array } };
  assert.equal(bin.length, 2 * 4 * 5000);
  assert.deepEqual(back.mesh.pos, pos);
  assert.deepEqual(back.u, r); assert.deepEqual(back.again, r);
});

test("earlier passes keep their numbers and what the hot spots compare", () => {
  const f = () => Float32Array.from([1, 2, 3]), p = (n: number, thermal = false) => ({ pass: n, energy: n, u: f(), vm: f(), err: f(), shapes: [f()], ...(thermal ? { thermal: {} } : {}) });
  const s = slim({ passes: [1, 2, 3, 4].map(n => p(n)), ids: ["a"] }) as { passes: ReturnType<typeof p>[] };
  assert.deepEqual(s.passes.map(x => x.energy), [1, 2, 3, 4]);
  assert.deepEqual(s.passes.map(x => x.vm.length), [0, 3, 3, 3]);
  assert.deepEqual(s.passes.map(x => x.u.length), [0, 0, 0, 3]);
  assert.deepEqual(s.passes.map(x => x.shapes?.length ?? 0), [0, 0, 0, 1]);
  const h = slim({ passes: [1, 2, 3].map(n => p(n, true)) }) as { passes: ReturnType<typeof p>[] };
  assert.deepEqual(h.passes.map(x => x.u.length), [3, 3, 3]);
  const flow = { flow: { r: {} } };
  assert.equal(slim(flow), flow);
});

test("a damaged study is left out, the others come back; the file says how big each is", async () => {
  const big = () => ({ passes: [{ vm: Float32Array.from({ length: 4000 }, () => Math.random()) }] }), a = study("st1", "2026-01-01", big()), b = study("st2", "2026-01-02", big());
  const bytes = await packResults({ doc: "d", model: "M", saved: "", studies: [a, b] }, "t");
  assert.ok(studySize(a.data)! > 5000 && studySize(a.data)! < bytes.length);
  assert.equal(await pressStudy(a.data), await pressStudy(a.data));
  const at = Buffer.from(bytes).indexOf("st1.bin") + 2000;
  for (let i = 0; i < 40; i++) bytes[at + i] ^= 0x5a;
  const r = await unpackResults(bytes);
  assert.deepEqual(r.studies.map(s => s.id), ["st2"]);
  assert.deepEqual(r.lost, ["st1"]);
  // the same inside a part: the part opens
  const part = newPart("P"), whole = await packPart(part, "t", undefined, null, bytes), k = Buffer.from(whole).indexOf("results.mcadres") + 1500;
  for (let i = 0; i < 40; i++) whole[k + i] ^= 0x5a;
  const o = await unpackPartFile(buf(whole));
  assert.equal(o.doc.name, "P"); assert.equal(o.results, null); assert.equal(o.lost, true);
});

test("results packed again count as the same; another solve, another study or another key do not", async () => {
  const pack = (l: ReturnType<typeof study>[], o: object = {}) => packResults({ doc: "d", model: "M", saved: String(Math.random()), studies: l, ...o }, String(Math.random()));
  const a = await pack([study("st1", "2026-01-01")]), b = await pack([study("st1", "2026-01-01")], { active: "st1" }), c = await pack([study("st1", "2026-01-03")]);
  assert.ok(await sameResults(a, b)); assert.ok(!await sameResults(a, c)); assert.ok(!await sameResults(a, null)); assert.ok(await sameResults(null, null));
  assert.equal(await laterResults(a, c), c); assert.equal(await laterResults(c, a), c); assert.equal(await laterResults(null, a), a);
  const part = newPart("P");
  assert.ok(await sameDoc("P.mcadprt", await packPart(part, "t", undefined, null, a), await packPart(part, "t", undefined, null, b)));
  assert.ok(!await sameDoc("P.mcadprt", await packPart(part, "t", undefined, null, a), await packPart(part, "t", undefined, null, c)));
});

test("an assembly's embedded parts keep their results, and a part file written by its assembly too", async () => {
  const inner = await packResults({ doc: "p1", model: "P", saved: "", studies: [study("st1", "2026-01-01")] }, "t");
  const outer = await unpackResults(await packResults({ doc: "a", model: "A", saved: "", studies: [], parts: [{ doc: "p1", bytes: inner }] }, "t"));
  assert.deepEqual(outer.parts!.map(p => p.doc), ["p1"]);
  assert.equal((await unpackResults(outer.parts![0].bytes)).studies[0].id, "st1");
  const part = { ...newPart("P"), studies: [{ id: "st1", name: "S" }] } as unknown as ReturnType<typeof newPart>;
  const asm = { schema: 1, kind: "assembly", id: "a", name: "A", units: { length: "mm", decimals: 2 }, parts: { k: { name: "P", file: "P.mcadprt", doc: part } }, components: [] } as unknown as AsmDoc;
  const dir = memDir(), base = new Map<string, string>(), res = async (b: Uint8Array) => (await unpackPartFile(buf(b))).results;
  let w = await writeRefs(asm, dir, base, "t", "", "A.mcadasm", async () => inner);
  assert.ok(await sameResults(await res(dir.files.get("P.mcadprt")!), inner));
  // the part changed in the assembly while this session holds no results of it: the file's stay
  (w.doc.parts.k.doc as { name: string }).name = "P changed";
  w = await writeRefs(w.doc, dir, base, "t", "", "A.mcadasm", async () => null);
  assert.deepEqual(w.written, ["P.mcadprt"]);
  assert.ok(await sameResults(await res(dir.files.get("P.mcadprt")!), inner));
  // solved again with nothing else changed: written; and with the same results: not
  const newer = await packResults({ doc: "p1", model: "P", saved: "", studies: [study("st1", "2026-02-01")] }, "t");
  w = await writeRefs(w.doc, dir, base, "t", "", "A.mcadasm", async () => newer);
  assert.deepEqual(w.written, ["P.mcadprt"]);
  w = await writeRefs(w.doc, dir, base, "t", "", "A.mcadasm", async () => newer);
  assert.deepEqual(w.written, []);
});
