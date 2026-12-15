// Hole centres from a drawing's own lines (docs/improvements-program.md item 1, cases R1-1..R1-4, R1-6, R1-7): PDFs
// drawn here with jsPDF go through PDF.js and the hole finder; vendor drawings are checked by the numbers read off
// them by hand (the files themselves are not in the repo).
import { test } from "node:test";
import assert from "node:assert/strict";
import { jsPDF } from "jspdf";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import worker from "pdfjs-dist/legacy/build/pdf.worker.mjs?url";
import { dxfVector, vectorOfPage, type PageVector } from "../../src/ai/pdfVector";
import { fillHoles, findHoles, holeRow, stockOf } from "../../src/ai/holeFind";
import { newRow, parsePts, type DrawingTable } from "../../src/ai/drawingIn";

(pdfjs as unknown as { GlobalWorkerOptions: { workerSrc: string } }).GlobalWorkerOptions.workerSrc = worker;

async function vectorOf(pdf: jsPDF): Promise<PageVector> {
  const data = new Uint8Array(pdf.output("arraybuffer"));
  const doc = await pdfjs.getDocument({ data, verbosity: 0 }).promise;
  const v = await vectorOfPage((await doc.getPage(1)) as never);
  await doc.destroy();
  return v;
}

/** An A4 sheet (mm, y down) with a border, a title block and a dimension line, like a real drawing. */
function sheet(unit: "mm" | "in" = "mm"): jsPDF {
  const pdf = new jsPDF({ unit, format: "a4", orientation: "landscape" });
  const k = unit === "mm" ? 1 : 1 / 25.4;
  pdf.setLineWidth(0.5 * k);
  pdf.rect(10 * k, 10 * k, 277 * k, 190 * k);
  pdf.rect(187 * k, 170 * k, 100 * k, 30 * k);
  pdf.setLineWidth(0.18 * k);
  pdf.line(20 * k, 150 * k, 120 * k, 150 * k);
  pdf.text("100", 65 * k, 148 * k);
  return pdf;
}

/** A plate's top view: lower left corner at (x, y) on the sheet (y down), mm on paper; `s` = paper mm per part mm. */
function plate(pdf: jsPDF, x: number, y: number, L: number, W: number, holes: [number, number, number][], s = 1, k = 1) {
  pdf.setLineWidth(0.5 * k);
  const X = (u: number) => (x + u * s) * k, Y = (v: number) => (y - v * s) * k;
  pdf.line(X(0), Y(0), X(L), Y(0)); pdf.line(X(L), Y(0), X(L), Y(W));
  pdf.line(X(L), Y(W), X(0), Y(W)); pdf.line(X(0), Y(W), X(0), Y(0));
  for (const [u, v, d] of holes) pdf.circle(X(u), Y(v), (d / 2) * s * k);
}

const near = (a: number, b: number, tol: number, what: string) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b}`);

test("R1-1: a plate's four holes at 1:1 and at 1:2", async () => {
  const want: [number, number][] = [[10, 10], [90, 10], [10, 50], [90, 50]];
  for (const s of [1, 0.5]) {
    const pdf = sheet();
    plate(pdf, 40, 120, 100, 60, want.map(([u, v]) => [u, v, 6.6]), s);
    // A front view below it: 100 × 10, no holes.
    plate(pdf, 40, 160, 100, 10, [], s);
    const f = findHoles(await vectorOf(pdf), { kind: "block", L: 100, W: 60 });
    assert.ok(f, `found at ${s}`);
    assert.equal(f.groups.length, 1);
    near(f.groups[0].d, 6.6, 0.01, "d");
    const at = f.groups[0].at;
    assert.equal(at.length, 4);
    want.forEach((p, i) => { near(at[i][0], p[0], 0.05, "x"); near(at[i][1], p[1], 0.05, "y"); });
  }
});

test("R1-2: a bore and six holes on a circle", async () => {
  const pdf = sheet();
  const holes: [number, number, number][] = [[60, 40, 20]];
  for (let i = 0; i < 6; i++) holes.push([60 + 20 * Math.cos(i * Math.PI / 3), 40 + 20 * Math.sin(i * Math.PI / 3), 5.5]);
  plate(pdf, 40, 130, 120, 80, holes);
  const f = findHoles(await vectorOf(pdf), { kind: "block", L: 120, W: 80 });
  assert.ok(f);
  const six = f.groups.find(g => Math.abs(g.d - 5.5) < 0.05), bore = f.groups.find(g => Math.abs(g.d - 20) < 0.05);
  assert.ok(six && bore, JSON.stringify(f.groups.map(g => g.d)));
  assert.equal(six.at.length, 6);
  for (const [x, y] of six.at) near(Math.hypot(x - 60, y - 40), 20, 0.05, "pcd");
  near(bore.at[0][0], 60, 0.05, "bore x");
  near(bore.at[0][1], 40, 0.05, "bore y");
});

test("R1-3: a flange's bolt holes from its centre", async () => {
  const pdf = sheet();
  pdf.setLineWidth(0.5);
  pdf.circle(100, 90, 40);
  pdf.circle(100, 90, 15);
  for (let i = 0; i < 4; i++) pdf.circle(100 + 30 * Math.cos(i * Math.PI / 2 + Math.PI / 4), 90 - 30 * Math.sin(i * Math.PI / 2 + Math.PI / 4), 4.5);
  const f = findHoles(await vectorOf(pdf), { kind: "cylinder", D: 80 });
  assert.ok(f);
  const four = f.groups.find(g => Math.abs(g.d - 9) < 0.05);
  assert.ok(four, JSON.stringify(f.groups.map(g => g.d)));
  assert.equal(four.at.length, 4);
  for (const [x, y] of four.at) near(Math.hypot(x, y), 30, 0.05, "pcd");
  near(Math.atan2(four.at[0][1], four.at[0][0]) * 180 / Math.PI, -135, 0.1, "first angle");
});

test("R1-7: an inch drawing gives millimetres", async () => {
  const pdf = sheet("in");
  // 4 × 2.5 in plate, Ø0.25 holes 0.5 in from the edges, drawn in inches.
  const mm = 25.4;
  plate(pdf, 40 / mm, 140 / mm, 4, 2.5, [[0.5, 0.5, 0.25], [3.5, 0.5, 0.25], [0.5, 2, 0.25], [3.5, 2, 0.25]], 1, 1);
  const f = findHoles(await vectorOf(pdf), { kind: "block", L: 4 * mm, W: 2.5 * mm });
  assert.ok(f);
  near(f.groups[0].d, 6.35, 0.01, "d");
  near(f.groups[0].at[0][0], 12.7, 0.05, "x");
  near(f.groups[0].at[3][1], 50.8, 0.05, "y");
});

test("R1-8: no outline at that size, no holes", async () => {
  const pdf = sheet();
  plate(pdf, 40, 120, 100, 60, [[10, 10, 6.6]]);
  assert.equal(findHoles(await vectorOf(pdf), { kind: "block", L: 70, W: 60 }), null);
});

test("a DXF's own lines", () => {
  const shapes = [
    { t: "line" as const, a: [0, 0] as [number, number], b: [50, 0] as [number, number] },
    { t: "line" as const, a: [50, 0] as [number, number], b: [50, 30] as [number, number] },
    { t: "line" as const, a: [50, 30] as [number, number], b: [0, 30] as [number, number] },
    { t: "line" as const, a: [0, 30] as [number, number], b: [0, 0] as [number, number] },
    { t: "circle" as const, c: [8, 7] as [number, number], r: 2 },
    { t: "arc" as const, c: [42, 23] as [number, number], r: 2, a0: 0, a1: Math.PI },
    { t: "arc" as const, c: [42, 23] as [number, number], r: 2, a0: Math.PI, a1: 2 * Math.PI },
  ];
  const f = findHoles(dxfVector(shapes), { kind: "block", L: 50, W: 30 });
  assert.ok(f);
  assert.deepEqual(f.groups[0].at, [[8, 7], [42, 23]]);
  near(f.groups[0].d, 4, 0.001, "d");
});

// Vendor drawings: what the finder reads on each was checked by hand against the printed dimensions.
// 40 mm fan (CFM-40): holes Ø4.3 at 4 / 36; TI TO-220 (NDG0003F): Ø3.84 hole 2.8 from the tab end; onsemi TO-220 and
// TI SOIC-8 drawings are not to scale or have no hole, so nothing is filled (the table keeps "missing").

function table(rows: DrawingTable["rows"]): DrawingTable { return { units: "mm", scaled: false, projection: "", rows } as DrawingTable; }

test("filling the table: missing centres, a confirmed diameter, extra groups offered", () => {
  const block = newRow("block");
  block.cells.L = { v: "100", mark: "verified" }; block.cells.W = { v: "60", mark: "verified" }; block.cells.H = { v: "10", mark: "verified" };
  const h = newRow("hole");
  h.cells.d = { v: "6.6", mark: "inferred" };
  const own = newRow("hole");
  own.cells.d = { v: "20", mark: "verified" }; own.cells.at = { v: "50, 30", mark: "verified" };
  const t = table([block, h, own]);
  assert.deepEqual(stockOf(t), { kind: "block", L: 100, W: 60 });
  const found = { scale: 1, view: { box: [0, 0, 100, 60] as [number, number, number, number], rotated: false }, groups: [
    { d: 6.6, at: [[10, 10], [90, 10]] as [number, number][] },
    { d: 20, at: [[49, 31]] as [number, number][] },
    { d: 3, at: [[5, 55]] as [number, number][] },
  ] };
  const r = fillHoles(t, found);
  assert.deepEqual(r.rows, [1]);
  assert.deepEqual(r.checked, [1]);
  assert.equal(r.table.rows[1].cells.at.mark, "inferred");
  assert.deepEqual(parsePts(r.table.rows[1].cells.at.v), [[10, 10], [90, 10]]);
  assert.equal(r.table.rows[1].cells.d.mark, "verified");
  // The model's own centres stay.
  assert.equal(r.table.rows[2].cells.at.v, "50, 30");
  assert.equal(r.extra.length, 1);
  assert.equal(holeRow(r.extra[0]).cells.d.v, "3");
  // The table given in is not changed.
  assert.equal(t.rows[1].cells.at.mark, "missing");
});

test("one bare hole row takes the one group left", () => {
  const block = newRow("block");
  block.cells.L = { v: "40", mark: "verified" }; block.cells.W = { v: "40", mark: "verified" }; block.cells.H = { v: "5", mark: "verified" };
  const r = fillHoles(table([block, newRow("hole")]), { scale: 1, view: { box: [0, 0, 1, 1], rotated: false }, groups: [{ d: 4.3, at: [[4, 4], [36, 36]] }] });
  assert.equal(r.table.rows[1].cells.d.v, "4.3");
  assert.equal(r.table.rows[1].cells.d.mark, "inferred");
  assert.deepEqual(r.rows, [1]);
  assert.equal(r.extra.length, 0);
});

test("a sketch not to scale: the sizes disagree, nothing is taken", () => {
  const block = newRow("block");
  block.cells.L = { v: "10.1", mark: "verified" }; block.cells.W = { v: "15.12", mark: "verified" }; block.cells.H = { v: "4.5", mark: "verified" };
  const h = newRow("hole");
  h.cells.d = { v: "3.67", mark: "verified" };
  // onsemi TO-220 case 221A: the drawn tab hole reads Ø4.54 against the printed 3.61 to 3.73.
  const r = fillHoles(table([block, h]), { scale: 3.68, view: { box: [0, 0, 1, 1], rotated: false }, groups: [{ d: 4.54, at: [[5.03, 11.93]] }] });
  assert.equal(r.offScale, true);
  assert.deepEqual(r.rows, []);
  assert.equal(r.extra.length, 0);
  assert.equal(r.table.rows[1].cells.at.mark, "missing");
});
