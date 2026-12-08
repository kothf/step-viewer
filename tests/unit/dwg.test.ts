// DWG export (FRS-mechanisms DW1, AT-DW1): the file is read back here by a small reader written for the test
// (file header, section check sums, object map, entity headers, line coordinates). The full comparison against
// the DXF 2000 export through an independent reader is the offline check bench/dwgcheck.py.
import { test } from "node:test";
import assert from "node:assert/strict";
import { dwgCrc, entitiesDwg, layoutNames, sheetDwg, sheetsDwg } from "../../src/drawing/dwg";
import { samplePrims } from "./dwgLib";

const DATE = new Date(2026, 11, 8, 12, 0, 0);

class Reader {
  at = 0;
  constructor(readonly b: Uint8Array, bit = 0) { this.at = bit; }
  bit() { const v = (this.b[this.at >> 3] >> (7 - (this.at & 7))) & 1; this.at++; return v; }
  bits(n: number) { let v = 0; for (let i = 0; i < n; i++) v = v * 2 + this.bit(); return v; }
  rc() { return this.bits(8); }
  rs() { const a = this.rc(); return a | (this.rc() << 8); }
  rl() { const a = this.rs(); return a + this.rs() * 65536; }
  rd() { const d = new DataView(new ArrayBuffer(8)); for (let i = 0; i < 8; i++) d.setUint8(i, this.rc()); return d.getFloat64(0, true); }
  bs() { const c = this.bits(2); return c === 0 ? this.rs() : c === 1 ? this.rc() : c === 2 ? 0 : 256; }
  bl() { const c = this.bits(2); return c === 0 ? this.rl() : c === 1 ? this.rc() : 0; }
  bd() { const c = this.bits(2); return c === 0 ? this.rd() : c === 1 ? 1 : 0; }
  dd(def: number) { const c = this.bits(2); assert.ok(c === 0 || c === 3, "only whole doubles or the default are written"); return c === 0 ? def : this.rd(); }
  h() { const code = this.bits(4), n = this.bits(4); let v = 0; for (let i = 0; i < n; i++) v = v * 256 + this.rc(); return { code, v }; }
}

interface Obj { handle: number; type: number; at: number; size: number; r: Reader }

/** Reads the file's frame: header, sections, object map, and every object's length, check sum, type and handle. */
function read(f: Uint8Array) {
  const dv = new DataView(f.buffer, f.byteOffset, f.byteLength);
  assert.equal(new TextDecoder().decode(f.subarray(0, 6)), "AC1015");
  const n = dv.getUint32(21, true);
  assert.equal(n, 5);
  const rec = Array.from({ length: n }, (_, i) => ({ id: f[25 + i * 9], at: dv.getUint32(26 + i * 9, true), size: dv.getUint32(30 + i * 9, true) }));
  const crcAt = 25 + n * 9;
  assert.equal(dv.getUint16(crcAt, true), dwgCrc(f, 0, crcAt, 0) ^ 0x3cc4, "file header check sum");
  for (const k of [0, 1]) { // header variables and classes: sentinel, length, data, check sum, sentinel
    const s = rec[k], len = dv.getUint32(s.at + 16, true);
    assert.equal(s.size, 16 + 4 + len + 2 + 16, `section ${k} size`);
    assert.equal(dv.getUint16(s.at + 20 + len, true), dwgCrc(f, s.at + 16, s.at + 20 + len, 0xc0c1), `section ${k} check sum`);
  }
  const objs: Obj[] = [];
  let p = rec[2].at, last = false;
  while (!last) {
    const size = (f[p] << 8) | f[p + 1];
    const c = dwgCrc(f, p, p + size, 0xc0c1);
    assert.equal((f[p + size] << 8) | f[p + size + 1], c, "object map section check sum");
    assert.ok(size <= 2032);
    last = size === 2;
    let q = p + 2, hd = 0, ad = 0;
    while (q < p + size) {
      let v = 0, m = 1, x: number;
      do { x = f[q++]; v += (x & 0x7f) * m; m *= 128; } while (x & 0x80);
      hd += v;
      v = 0; m = 1;
      for (;;) { x = f[q++]; if (x & 0x80) { v += (x & 0x7f) * m; m *= 128; } else { v += (x & 0x3f) * m; if (x & 0x40) v = -v; break; } }
      ad += v;
      let o = ad, len = 0, sh = 0, w: number;
      do { w = dv.getUint16(o, true); o += 2; len |= (w & 0x7fff) << sh; sh += 15; } while (w & 0x8000);
      assert.equal(dv.getUint16(o + len, true), dwgCrc(f, ad, o + len, 0xc0c1), `object ${hd.toString(16)} check sum`);
      const r = new Reader(f.subarray(o, o + len));
      const type = r.bs(), bitsize = r.rl(), h = r.h();
      assert.equal(h.v, hd, "the object carries the handle the map names");
      assert.ok(bitsize > 0 && bitsize <= len * 8);
      objs.push({ handle: hd, type, at: ad, size: len, r });
    }
    p += size + 2;
  }
  assert.equal(p, rec[2].at + rec[2].size, "the object map ends where the header says");
  return { rec, objs };
}

/** The entity fields up to its own data, as this writer writes them. */
function entityHead(o: Obj) {
  const r = o.r;
  assert.equal(r.bs(), 0, "no extended data");
  assert.equal(r.bit(), 0, "no picture");
  const mode = r.bits(2);
  assert.equal(r.bl(), 0, "no reactors");
  const nolinks = r.bit();
  const color = r.bs();
  assert.equal(r.bd(), 1, "line type scale");
  r.bits(2); r.bits(2); r.bs(); r.rc();
  return { mode, nolinks, color };
}

const count = (objs: Obj[], t: number) => objs.filter(o => o.type === t).length;

test("AT-DW1-1/2 the sample sheet: every check sum holds, entities by type as drawn, line coordinates exact", () => {
  const P = samplePrims();
  const { objs } = read(sheetDwg(P, 420, 297, { date: DATE }));
  assert.equal(count(objs, 19), P.filter(p => p.t === "l").length, "lines");
  assert.equal(count(objs, 18), 1, "the full circle");
  assert.equal(count(objs, 17), 1, "the arc");
  assert.equal(count(objs, 77), 2, "outlined polylines");
  assert.equal(count(objs, 31), 1, "the filled arrowhead");
  assert.equal(count(objs, 1), P.filter(p => p.t === "t").length, "texts");
  assert.equal(count(objs, 51), 12, "layer 0 and the eleven drawing layers");
  assert.equal(count(objs, 57), 6, "ByBlock, ByLayer, Continuous, HIDDEN, CENTER, PHANTOM");
  const handles = objs.map(o => o.handle);
  assert.deepEqual(handles, [...handles].sort((a, b) => a - b), "objects in handle order");
  assert.equal(new Set(handles).size, handles.length);
  const lines = objs.filter(o => o.type === 19).map(o => {
    const e = entityHead(o), r = o.r;
    assert.equal(e.mode, 2, "in model space");
    assert.equal(e.color, 256, "colour by layer");
    assert.equal(r.bit(), 1, "flat line");
    const x1 = r.rd(), x2 = r.dd(x1), y1 = r.rd(), y2 = r.dd(y1);
    return [x1, y1, x2, y2];
  });
  assert.deepEqual(lines, P.filter(p => p.t === "l").map(p => (p as { p: number[] }).p), "coordinates are the sheet's own doubles");
});

test("AT-DW1-3 Russian text is written as \\U+ escapes a reader shows", () => {
  const f = sheetDwg(samplePrims(), 420, 297, { date: DATE });
  const { objs } = read(f);
  const want = "\\U+041A\\U+043E\\U+0440\\U+043F\\U+0443\\U+0441 ";
  const found = objs.filter(o => o.type === 1).some(o => {
    const b = f.subarray(o.at, o.at + o.size + 4);
    for (let k = 0; k < 8; k++) {
      let s = "";
      for (let i = 0; i + 1 < b.length; i++) s += String.fromCharCode(((b[i] << k) | (b[i + 1] >> (8 - k))) & 0xff);
      if (s.includes(want)) return true;
    }
    return false;
  });
  assert.ok(found);
});

test("AT-DW1-4 an empty sheet and 20,000 primitives: both hold together, the large one in under a second", () => {
  const e = read(sheetDwg([], 297, 210, { date: DATE }));
  assert.equal(count(e.objs, 19), 0);
  assert.ok(e.objs.length > 30, "tables, dictionaries and the two layouts are still there");
  const P = samplePrims(20000);
  sheetDwg(P.slice(0, 2000), 420, 297);
  const t0 = performance.now();
  const f = sheetDwg(P, 420, 297, { date: DATE });
  const ms = performance.now() - t0;
  assert.ok(ms < 1000, `written in ${ms.toFixed(0)} ms`);
  const big = read(f);
  assert.equal(count(big.objs, 19), P.filter(p => p.t === "l").length);
  const ents = big.objs.filter(o => o.type === 19);
  assert.equal(entityHead(ents[100]).nolinks, 1, "neighbours follow by handle");
});

test("the same sheet and date give the same bytes; images and shaded fills are left out", () => {
  const P = samplePrims();
  const a = sheetDwg(P, 420, 297, { date: DATE }), b = sheetDwg(P, 420, 297, { date: DATE });
  assert.deepEqual(a, b);
  const more = [...P, { t: "i", x: 0, y: 0, w: 10, h: 10, src: "data:image/png;base64,AA==", layer: "FORMAT" } as const, { t: "p", p: [0, 0, 5, 0, 0, 5], pen: "thin", layer: "SHADE", closed: true, fill: true, gray: 0.5 } as const];
  assert.equal(read(sheetDwg(more, 420, 297, { date: DATE })).objs.length, read(a).objs.length);
});

test("AT-DW2-1 three sheets in one file: a layout per sheet, each sheet's entities in its own paper space", () => {
  const P = samplePrims(), Q = samplePrims(5).slice(3);
  const one = read(sheetDwg(P, 420, 297, { date: DATE })).objs;
  const f = sheetsDwg([{ name: "Sheet1", prims: P, W: 420, H: 297 }, { name: "Лист 2", prims: Q, W: 297, H: 210 }, { name: "Empty", prims: [], W: 210, H: 297 }], 1, { date: DATE });
  const { objs } = read(f);
  assert.equal(count(objs, 502), 4, "model and three sheet layouts");
  assert.equal(count(objs, 49), count(one, 49) + 2, "two more paper space blocks than one sheet has");
  assert.equal(count(objs, 4), count(objs, 49));
  assert.equal(count(objs, 5), count(objs, 49));
  const recs = new Set(objs.filter(o => o.type === 49).map(o => o.handle));
  const lines = objs.filter(o => o.type === 19).map(o => {
    const e = entityHead(o), r = o.r;
    r.bit();
    const x1 = r.rd(), x2 = r.dd(x1), y1 = r.rd(), y2 = r.dd(y1);
    r.bit(); r.bit();
    const owner = e.mode === 0 ? r.h() : null;
    return { mode: e.mode, owner, p: [x1, y1, x2, y2] };
  });
  const coords = (ps: typeof P) => ps.filter(p => p.t === "l").map(p => (p as { p: number[] }).p);
  const of = (mode: number) => lines.filter(l => l.mode === mode).map(l => l.p);
  assert.deepEqual(of(2), coords(Q), "model space holds the sheet that was on screen");
  assert.deepEqual(of(1), coords(P), "the first sheet in the first paper space");
  assert.deepEqual(of(0), coords(Q), "the second sheet in a paper space of its own");
  const owners = new Set(lines.filter(l => l.mode === 0).map(l => l.owner!.v));
  assert.equal(owners.size, 1);
  for (const l of lines.filter(x => x.mode === 0)) assert.equal(l.owner!.code, 4, "a soft pointer to the block that owns it");
  assert.ok(recs.has([...owners][0]), "the owner is a block of the file");
  assert.deepEqual(sheetsDwg([{ name: "A", prims: P, W: 420, H: 297 }], 0, { date: DATE }).length > 0, true);
});

test("AT-DW2-2 layout names: valid, different from each other and from Model", () => {
  assert.deepEqual(layoutNames(["Sheet1", "Sheet1", "Model", "a/b:c", "", "sheet1"]), ["Sheet1", "Sheet1 (2)", "Model (2)", "a_b_c", "Sheet", "sheet1 (3)"]);
  assert.deepEqual(layoutNames(["Лист 2"]), ["\\U+041B\\U+0438\\U+0441\\U+0442 2"]);
});

test("AT-DW2-3 a flat drawing: its own layers, arcs stay arcs, the same bytes for the same input", () => {
  const ents = [
    { kind: "line" as const, a: [0, 0] as [number, number], b: [40, 0] as [number, number], layer: "OUTLINE" },
    { kind: "arc" as const, c: [40, 10] as [number, number], r: 10, a0: -Math.PI / 2, a1: Math.PI / 2, layer: "OUTLINE" },
    { kind: "arc" as const, c: [0, 0] as [number, number], r: 3, a0: 0, a1: 2 * Math.PI, layer: "OUTLINE" },
    { kind: "circle" as const, c: [10, 10] as [number, number], r: 4, layer: "OUTLINE" },
    { kind: "poly" as const, pts: [[0, 0], [0, 20], [40, 20]] as [number, number][], closed: false, layer: "BEND_UP" },
  ];
  const f = entitiesDwg(ents, [0, 0], [50, 20], { date: DATE });
  const { objs } = read(f);
  assert.equal(count(objs, 51), 3, "layer 0 and the drawing's two");
  assert.equal(count(objs, 19), 1);
  assert.equal(count(objs, 17), 2, "an arc given as an arc is never turned into a circle");
  assert.equal(count(objs, 18), 1);
  assert.equal(count(objs, 77), 1);
  const arc = objs.filter(o => o.type === 17)[0];
  entityHead(arc);
  const r = arc.r, bd3 = () => [r.bd(), r.bd(), r.bd()];
  bd3(); r.bd(); r.bit(); r.bit();
  const a0 = r.bd();
  assert.ok(Math.abs(a0 - 1.5 * Math.PI) < 1e-12, "angles are stored within one turn from 0");
  assert.deepEqual(entitiesDwg(ents, [0, 0], [50, 20], { date: DATE }), f);
  assert.ok(read(entitiesDwg([], [0, 0], [0, 0], { date: DATE })).objs.length > 30, "an empty drawing is still a file");
});
