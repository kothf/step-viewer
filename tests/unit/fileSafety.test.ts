// File safety (QA list /mnt/project-files/tests/file-safety-tests.md, rows O, B, J): damaged, cut and old files
// give one plain message, never a raw JSON, stream or range error; the journal reports when it cannot keep work.
import { test } from "node:test";
import assert from "node:assert/strict";
import { zip, unzipLimited, crc32 } from "../../src/model/zip";
import { packPart, unpackPartFile, toJson, FORMAT } from "../../src/model/file";
import { journalSave, journalList, journalDrop } from "../../src/model/journal";
import { packAsm, unpackAsmFile } from "../../src/asm/file";
import { packDrawing, unpackDrawing } from "../../src/drawing/file";
import type { PartDoc } from "../../src/model/types";
import type { AsmDoc } from "../../src/asm/types";
import type { DrawingDoc } from "../../src/drawing/types";

const part = (): PartDoc => ({ schema: 1, kind: "part", id: "p1", name: "Block", units: { length: "mm", decimals: 2 }, props: {}, features: [], rollback: null });
const asm = (): AsmDoc => ({ schema: 1, kind: "assembly", id: "a1", name: "Asm", units: { length: "mm", decimals: 2 }, parts: { k: { doc: part() } }, components: [{ id: "c1", name: "Block<1>", part: "k", tf: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], fixed: true }], mates: [] } as unknown as AsmDoc);
const drawing = (): DrawingDoc => ({ kind: "drawing", id: "d1", name: "Drw", sheets: [{ id: "s1", name: "Sheet1", size: "A3", views: [], annots: [] }], source: { kind: "part", doc: part() }, props: {} } as unknown as DrawingDoc);

const buf = (u: Uint8Array) => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer;
const fails = async (p: Promise<unknown>, msg: string | RegExp) => {
  try { await p; } catch (e) {
    const m = (e as Error).message;
    if (typeof msg === "string") assert.equal(m, msg); else assert.match(m, msg);
    return;
  }
  assert.fail("did not fail");
};
const kinds = [
  { name: "part", pack: () => packPart(part(), "t"), open: (b: ArrayBuffer) => unpackPartFile(b), doc: "document.json" },
  { name: "assembly", pack: () => packAsm(asm(), "t"), open: (b: ArrayBuffer) => unpackAsmFile(b), doc: "document.json" },
  { name: "drawing", pack: () => packDrawing(drawing(), "t"), open: (b: ArrayBuffer) => unpackDrawing(b), doc: "drawing.json" },
];

for (const k of kinds) {
  test(`B0 ${k.name}: a good file opens`, async () => { await k.open(buf(await k.pack())); });

  test(`B1 ${k.name}: a file cut short says damaged or incomplete`, async () => {
    const u = await k.pack();
    for (const n of [Math.floor(u.length / 2), u.length - 10, 40]) await fails(k.open(buf(u.slice(0, n))), "The file is damaged or incomplete.");
  });

  test(`B4 ${k.name}: a document that is not JSON is damaged`, async () => {
    const files = [{ name: "manifest.json", data: toJson({ format: FORMAT, schema: 1, kind: k.name === "assembly" ? "assembly" : k.name, app: "t", modified: "", units: "mm" }) }, { name: k.doc, data: "{ not json" }];
    await fails(k.open(buf(await zip(files))), "The document is damaged.");
  });

  test(`B5 ${k.name}: a manifest that is not JSON is not a MöbiusCAD file`, async () => {
    await fails(k.open(buf(await zip([{ name: "manifest.json", data: "<html>" }, { name: k.doc, data: "{}" }]))), /^Not a MöbiusCAD (file|drawing)\.$/);
  });

  test(`O5 ${k.name}: a file from a newer schema asks to update`, async () => {
    const files = [{ name: "manifest.json", data: toJson({ format: FORMAT, schema: 99, kind: k.name === "assembly" ? "assembly" : k.name, app: "t", modified: "", units: "mm" }) }, { name: k.doc, data: "{}" }];
    await fails(k.open(buf(await zip(files))), "This file was made by a newer MöbiusCAD (schema 99). Update the app to open it.");
  });
}

// Flips one byte in the middle of an entry's data and returns the file.
async function flip(stored: boolean) {
  const text = toJson(part());
  const u = stored ? await storedZip([{ name: "manifest.json", data: toJson({ format: FORMAT, schema: 1, kind: "part", app: "t", modified: "", units: "mm" }) }, { name: "document.json", data: text }]) : await packPart(part(), "t");
  const name = new TextEncoder().encode("document.json");
  let at = -1;
  for (let i = 0; i < u.length - 30; i++) if (u[i] === 0x50 && u[i + 1] === 0x4b && u[i + 2] === 3 && u[i + 3] === 4 && u[i + 26] === name.length && name.every((c, j) => u[i + 30 + j] === c)) { at = i; break; }
  const v = new DataView(u.buffer, u.byteOffset);
  const size = v.getUint32(at + 18, true);
  const p = at + 30 + name.length + Math.floor(size / 2);
  u[p] ^= stored ? 0x01 : 0x10;
  return buf(u);
}
/** A zip with stored entries (as other zip tools may write). */
async function storedZip(files: { name: string; data: string }[]) {
  const z = await zip(files.map(f => ({ name: f.name, data: f.data })));
  // rewrite as stored: build by hand
  const enc = new TextEncoder();
  const parts: number[] = [], central: number[] = [];
  const push = (arr: number[], n: number, b: number) => { for (let i = 0; i < b; i++) arr.push((n >>> (8 * i)) & 255); };
  let off = 0;
  for (const f of files) {
    const raw = enc.encode(f.data), nm = enc.encode(f.name), crc = crc32(raw);
    const loc: number[] = []; push(loc, 0x04034b50, 4); push(loc, 20, 2); push(loc, 0x800, 2); push(loc, 0, 2); push(loc, 0, 4); push(loc, crc, 4); push(loc, raw.length, 4); push(loc, raw.length, 4); push(loc, nm.length, 2); push(loc, 0, 2);
    const cd: number[] = []; push(cd, 0x02014b50, 4); push(cd, 20, 2); push(cd, 20, 2); push(cd, 0x800, 2); push(cd, 0, 2); push(cd, 0, 4); push(cd, crc, 4); push(cd, raw.length, 4); push(cd, raw.length, 4); push(cd, nm.length, 2); push(cd, 0, 2); push(cd, 0, 2); push(cd, 0, 2); push(cd, 0, 2); push(cd, 0, 4); push(cd, off, 4);
    parts.push(...loc, ...nm, ...raw); central.push(...cd, ...nm);
    off += loc.length + nm.length + raw.length;
  }
  const end: number[] = []; push(end, 0x06054b50, 4); push(end, 0, 4); push(end, files.length, 2); push(end, files.length, 2); push(end, central.length, 4); push(end, off, 4); push(end, 0, 2);
  void z;
  return new Uint8Array([...parts, ...central, ...end]);
}

test("B2 a flipped byte in deflated data is damaged", async () => { await fails(unpackPartFile(await flip(false)), "The file is damaged."); });
test("B3 a flipped byte in stored data is damaged", async () => { await fails(unpackPartFile(await flip(true)), "The file is damaged."); });

test("B6 entry offsets past the end are damaged", async () => {
  const u = await packPart(part(), "t");
  const v = new DataView(u.buffer, u.byteOffset);
  let cd = -1;
  for (let i = 0; i < u.length - 4; i++) if (v.getUint32(i, true) === 0x02014b50) { cd = i; break; }
  v.setUint32(cd + 42, 0x7fffff00, true);
  await fails(unpackPartFile(buf(u)), "The file is damaged.");
});

test("B7 an unknown compression method is refused", async () => {
  const u = await packPart(part(), "t");
  const v = new DataView(u.buffer, u.byteOffset);
  for (let i = 0; i < u.length - 4; i++) if (v.getUint32(i, true) === 0x02014b50) v.setUint16(i + 10, 14, true);
  await fails(unpackPartFile(buf(u)), "The file uses a compression this app cannot read.");
});

test("B8 B10 not a zip", async () => {
  await fails(unpackPartFile(buf(new TextEncoder().encode("solid cube\nendsolid\n"))), "Not a MöbiusCAD file (not a zip archive).");
  await fails(unpackPartFile(new ArrayBuffer(0)), "Not a MöbiusCAD file (not a zip archive).");
});

test("O4 a part without a schema or with schema 0 opens", async () => {
  for (const schema of [undefined, 0]) {
    const d = part() as unknown as Record<string, unknown>;
    if (schema === undefined) delete d.schema; else d.schema = schema;
    const files = [{ name: "manifest.json", data: toJson({ format: FORMAT, schema: 1, kind: "part", app: "t", modified: "", units: "mm" }) }, { name: "document.json", data: toJson(d) }];
    const { doc } = await unpackPartFile(buf(await zip(files)));
    assert.equal(doc.name, "Block");
  }
});

test("O6 an unknown feature type asks to update", async () => {
  const d = part(); (d.features as unknown[]).push({ id: "x", type: "warpdrive", name: "W" });
  const files = [{ name: "manifest.json", data: toJson({ format: FORMAT, schema: 1, kind: "part", app: "t", modified: "", units: "mm" }) }, { name: "document.json", data: toJson(d) }];
  await fails(unpackPartFile(buf(await zip(files))), 'Unknown feature type "warpdrive". Update the app to open this file.');
});

test("B11 unzipLimited still reads every entry of a good file", async () => {
  const files = await unzipLimited(buf(await packPart(part(), "t")));
  assert.deepEqual([...files.keys()].sort(), ["document.json", "manifest.json"]);
});

// A small localStorage for node, with a size cap like a browser's.
class Store {
  m = new Map<string, string>(); cap = Infinity;
  get length() { return this.m.size; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) {
    const used = [...this.m].reduce((s, [a, b]) => s + (a === k ? 0 : a.length + b.length), 0);
    if (used + k.length + v.length > this.cap) { const e = new Error("quota"); e.name = "QuotaExceededError"; throw e; }
    this.m.set(k, v);
  }
  removeItem(k: string) { this.m.delete(k); }
  clear() { this.m.clear(); }
}
const ls = new Store();
(globalThis as unknown as { localStorage: Store }).localStorage = ls;

test("J7 journalSave says when the store is full", () => {
  ls.clear(); ls.cap = Infinity;
  assert.equal(journalSave(part(), "a.mcadprt"), true);
  ls.cap = 50;
  assert.equal(journalSave({ ...part(), id: "p2" }, "b.mcadprt"), false);
  ls.cap = Infinity;
});

test("J8 J10 damaged or newer journal entries are left out", () => {
  ls.clear();
  journalSave(part(), "a.mcadprt");
  ls.setItem("mcad:journal:bad", "{oops");
  ls.setItem("mcad:journal:new", JSON.stringify({ doc: { ...part(), id: "new", features: [{ id: "f", type: "warpdrive" }] }, at: "2026-01-01", fileName: "n" }));
  const list = journalList();
  assert.deepEqual(list.map(e => e.doc.id), ["p1"]);
  assert.equal(ls.getItem("mcad:journal:bad"), null);
  journalDrop("p1");
  assert.equal(journalList().length, 0);
});
