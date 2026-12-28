// Peak stress beside small holes: smaller cells around hot hollows (hollows.ts, refined grids in grid.ts) and the stress at a
// free surface held to the traction known there (`meetTraction`, `faceTractions`).
import { test } from "node:test";
import assert from "node:assert/strict";
import { MeshBody, insideOf } from "../../src/sim/body";
import { makeGrid } from "../../src/sim/grid";
import { hollows, splitAt } from "../../src/sim/hollows";
import { faceTractions, runStatic, studyProblem, type SimBody } from "../../src/sim/run";
import { meetTraction, solveStatic } from "../../src/sim/static";
import { newStudy } from "../../src/sim/types";
import { PRINT_DEFAULTS } from "../../src/sim/print";

/** A strip L × W × T about the origin with a round hole of radius R through its middle, wound outwards; faces x0, x1, y0, y1, z0, z1, hole. */
function strip(L: number, W: number, T: number, R: number, N = 126): SimBody {
  const tris: number[] = [], face: number[] = [];
  const add = (f: number, ...p: number[][]) => { for (const q of p) tris.push(...q); face.push(f); };
  const ang = Array.from({ length: N }, (_, i) => (2 * Math.PI * i) / N);
  for (const [x, y] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) ang.push((Math.atan2(y * W, x * L) + 2 * Math.PI) % (2 * Math.PI));
  ang.sort((a, b) => a - b);
  const out = (a: number) => { const c = Math.cos(a), s = Math.sin(a), t = Math.min(Math.abs(c) > 1e-12 ? L / 2 / Math.abs(c) : Infinity, Math.abs(s) > 1e-12 ? W / 2 / Math.abs(s) : Infinity); return [t * c, t * s]; };
  const inn = (a: number) => [R * Math.cos(a), R * Math.sin(a)], z = (p: number[], h: number) => [p[0], p[1], h];
  for (let i = 0; i < ang.length; i++) {
    const A = inn(ang[i]), B = inn(ang[(i + 1) % ang.length]), C = out(ang[(i + 1) % ang.length]), D = out(ang[i]);
    add(5, z(A, T), z(D, T), z(C, T)); add(5, z(A, T), z(C, T), z(B, T));
    add(4, z(A, 0), z(C, 0), z(D, 0)); add(4, z(A, 0), z(B, 0), z(C, 0));
    add(6, z(A, 0), z(A, T), z(B, T)); add(6, z(A, 0), z(B, T), z(B, 0));
    const m = [(C[0] + D[0]) / 2, (C[1] + D[1]) / 2], f = Math.abs(m[0] - L / 2) < 1e-6 ? 1 : Math.abs(m[0] + L / 2) < 1e-6 ? 0 : m[1] > 0 ? 3 : 2;
    add(f, z(D, 0), z(C, 0), z(C, T)); add(f, z(D, 0), z(C, T), z(D, T));
  }
  return { tris: Float64Array.from(tris), face: Int32Array.from(face), names: ["x0", "x1", "y0", "y1", "z0", "z1", "hole"], lo: [-L / 2, -W / 2, 0], hi: [L / 2, W / 2, T] };
}

test("hollows: a hole's wall with its radius; no flat face, no outside round, no sharp inside edge", () => {
  const b = strip(100, 40, 10, 5), h = hollows(b.tris, 20);
  assert.equal(h.length, b.face.filter(f => f === 6).length);
  for (const q of h) {
    assert.ok(Math.abs(q.r / 5 - 1) < 0.03, `radius ${q.r}`);
    assert.ok(q.p[0] * q.n[0] + q.p[1] * q.n[1] < 0, "the way out of the body is towards the hole's axis");
  }
  assert.equal(hollows(b.tris, 4).length, 0, "larger than asked for");
  // the same surface turned inside out: a pin in a box's place, round outwards
  const o = Float64Array.from(b.tris);
  for (let t = 0; t < o.length; t += 9) for (let k = 0; k < 3; k++) { const v = o[t + 3 + k]; o[t + 3 + k] = o[t + 6 + k]; o[t + 6 + k] = v; }
  assert.equal(hollows(o, 20).length, 0);
});

test("a refined grid holds the body's volume and carries plain tension exactly", () => {
  const b = strip(60, 40, 10, 5), inside = insideOf(new MeshBody(b.tris)), list = hollows(b.tris, 20);
  const split = splitAt(list, list.map(() => 1), b.lo, b.hi, 10, () => true)!;
  assert.ok(split && split.levels >= 2, "halved at least twice beside a hole half as large as a cell");
  const g = makeGrid(b.lo, b.hi, 10, inside, { q: 3, depth: 3, fit: 5, split });
  const sizes = new Set(g.cells.map(c => c.m));
  assert.ok(sizes.size >= 2, `${[...sizes]}`);
  const vol = 10 * (60 * 40 - (126 / 2) * 25 * Math.sin((2 * Math.PI) / 126));
  assert.ok(Math.abs(g.volume / vol - 1) < 2e-3, `${g.volume} vs ${vol}`);
  // every place of a larger cell names it, and neighbours of two sizes share the smaller one's face
  g.cells.forEach((c, i) => { for (let w = 0; w < c.m; w++) assert.equal(g.at(c.ijk[0] + w, c.ijk[1] + w, c.ijk[2] + w), i); });
  const mixed = g.cells.findIndex((c, i) => g.beyond(i, 0).some(o => g.cells[o].m < c.m));
  assert.ok(mixed >= 0);
  const o = g.beyond(mixed, 0).find(q => g.cells[q].m < g.cells[mixed].m)!;
  assert.deepEqual(g.between(mixed, o, 0).lo, g.cells[o].lo);
  // uniform pull on a solid block with the same uneven cells: a linear field, met to rounding
  const box = (x: number, y: number, z: number) => Math.abs(x) <= 30 && Math.abs(y) <= 20 && z >= 0 && z <= 10;
  const grid = makeGrid(b.lo, b.hi, 10, box, { q: 3, depth: 3, fit: 5, split });
  const quad = (ax: number, at: number, s: number) => { const P = (u: number, v: number) => { const p = [0, 0, 0]; p[ax] = at; p[(ax + 1) % 3] = u; p[(ax + 2) % 3] = v; return p; }; const L = [b.lo[(ax + 1) % 3], b.hi[(ax + 1) % 3]], M = [b.lo[(ax + 2) % 3], b.hi[(ax + 2) % 3]]; const [A, B, C, D] = [P(L[0], M[0]), P(L[1], M[0]), P(L[1], M[1]), P(L[0], M[1])]; return s > 0 ? [...A, ...B, ...C, ...A, ...C, ...D] : [...A, ...C, ...B, ...A, ...D, ...C]; };
  const r = solveStatic({ lo: b.lo, hi: b.hi, inside: box, h: 10, p: 2, grid, mat: { E: 210000, nu: 0.3 }, fixed: [{ tris: quad(0, -30, -1), mode: "sliding" }, { tris: quad(1, -20, -1), mode: "sliding" }, { tris: quad(2, 0, -1), mode: "sliding" }], loads: [{ tris: quad(0, 30, 1), force: [4000, 0, 0] }] });
  const s = r.sample([0, 0, 5, 7, 3, 2, 25, -15, 9, -4, 4, 6]);
  for (const v of s.vm) assert.ok(Math.abs(v - 10) < 1e-5, `${v}`);
});

test("stress at a free surface: no traction left, the strains along the surface kept", () => {
  const nu = 0.3, r = nu / (1 - nu), n = [2 / 3, -1 / 3, 2 / 3], S0 = [40, -12, 7, 9, -5, 3], S = S0.slice();
  for (const t of [0, -6]) {
    S.splice(0, 6, ...S0);
    meetTraction(S, n[0], n[1], n[2], t, r);
    const M = (q: number[]) => [[q[0], q[3], q[5]], [q[3], q[1], q[4]], [q[5], q[4], q[2]]];
    M(S).forEach((row, i) => assert.ok(Math.abs(row[0] * n[0] + row[1] * n[1] + row[2] * n[2] - t * n[i]) < 1e-12));
    // ε = ((1 + ν) σ − ν tr σ) / E along two directions in the surface and between them
    const u = [1 / Math.sqrt(5), 2 / Math.sqrt(5), 0], v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
    const eps = (q: number[], a: number[], b: number[], same: boolean) => (1 + nu) * M(q).reduce((x, row, i) => x + a[i] * (row[0] * b[0] + row[1] * b[1] + row[2] * b[2]), 0) - (same ? nu * (q[0] + q[1] + q[2]) : 0);
    for (const [a, b, same] of [[u, u, true], [v, v, true], [u, v, false]] as [number[], number[], boolean][]) assert.ok(Math.abs(eps(S, a, b, same) - eps(S0, a, b, same)) < 1e-12);
  }
});

test("which faces have a known traction: free ones 0, pressed ones −p, held, loaded and joined ones not", () => {
  const st = newStudy([]);
  st.supports.push({ id: "s1", type: "fixed", faces: [{ name: "a" }] }, { id: "s2", type: "sliding", faces: [{ name: "g" }] });
  st.loads.push({ id: "l1", type: "pressure", faces: [{ name: "b" }], value: { v: 5 } }, { id: "l2", type: "pressure", faces: [{ name: "b" }], value: { v: 2 }, flip: true }, { id: "l3", type: "force", faces: [{ name: "c" }], comp: [{ v: 1 }, { v: 0 }, { v: 0 }] },
    { id: "l4", type: "centrifugal", faces: [{ name: "d" }], value: { v: 100 } });
  st.masses = [{ id: "m1", type: "mass", faces: [{ name: "e" }], mass: 1 }];
  st.suppressed = ["s2"];
  assert.deepEqual([...faceTractions(st, ["a", "b", "c", "d", "e", "f", "g"])], [NaN, -3, NaN, 0, NaN, 0, 0]);
  st.settings.relief = true;
  assert.equal(faceTractions(st, ["a"])[0], 0, "inertia relief leaves the supports out");
});

test("a hole in a strip: the peak is CalculiX's within 4 %, where even cells miss it by far more", () => {
  const b = strip(100, 40, 10, 5), st = newStudy([]);
  st.settings.relief = true;
  st.loads.push({ id: "l1", type: "force", faces: [{ name: "x1" }], comp: [{ v: 4000 }, { v: 0 }, { v: 0 }] }, { id: "l2", type: "force", faces: [{ name: "x0" }], comp: [{ v: -4000 }, { v: 0 }, { v: 0 }] });
  const pos: number[] = [], nrm: number[] = [];
  for (let j = 1; j < 8; j++) for (let i = 0; i < 120; i++) { const a = (2 * Math.PI * i) / 120; pos.push(5 * Math.cos(a), 5 * Math.sin(a), (10 * j) / 8); nrm.push(-Math.cos(a), -Math.sin(a), 0); }
  const run = (finer: boolean) => [...runStatic({ body: b, mat: { name: "Steel", E: 210000, nu: 0.3, rho: 7.85e-9 }, problem: studyProblem(st, b), passes: 2, energyTol: 0, pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), finer, ...(finer ? { wall: new Float32Array(pos.length / 3) } : {}) })].at(-1)!;
  // 32.35 MPa: CalculiX 2.21, C3D10, 0.5 mm at the hole (bench/simhole.py)
  const r = run(true);
  assert.ok(Math.abs(r.maxVm / 32.35 - 1) < 0.04, `peak ${r.maxVm}`);
  const plain = run(false), at90 = plain.vm[3 * 120 + 30];
  assert.ok(Math.abs(at90 / 32.1 - 1) > 0.1, `without them ${at90} beside the hole`);
});

// The same hole in the studies with other laws (bench/simhole.bench.ts HOLE_KIND, bench/simhole.py KIND)
const wall = () => {
  const pos: number[] = [], nrm: number[] = [];
  for (let j = 0; j < 9; j++) for (let i = 0; i < 60; i++) { const a = (2 * Math.PI * i) / 60; pos.push(5 * Math.cos(a), 5 * Math.sin(a), (10 * j) / 8); nrm.push(-Math.cos(a), -Math.sin(a), 0); }
  return { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), wall: new Float32Array(pos.length / 3) };
};
const steel = { name: "Steel", E: 210000, nu: 0.3, rho: 7.85e-9 };

test("the hole in a strip pushed against a block through contact: the plain strip's peak within 4 %", () => {
  const b = strip(100, 40, 10, 5), own = b.tris, t2: number[] = [], face = [...b.face];
  const c = (x: number, i: number) => [x, [-20, 20, 20, -20][i], [0, 0, 10, 10][i]];
  const quad = (f: number, p: number[], q: number[], r: number[], s: number[]) => { t2.push(...p, ...q, ...r, ...p, ...r, ...s); face.push(f, f); };
  quad(7, c(50, 3), c(50, 2), c(50, 1), c(50, 0)); quad(8, c(70, 0), c(70, 1), c(70, 2), c(70, 3));
  for (let i = 0; i < 4; i++) quad(9, c(50, i), c(50, (i + 1) % 4), c(70, (i + 1) % 4), c(70, i));
  const both: SimBody = { ...b, tris: Float64Array.from([...own, ...t2]), face: Int32Array.from(face), names: [...b.names, "b0", "b1", "bs"], hi: [70, 20, 10] };
  const st = newStudy([]);
  st.loads.push({ id: "l1", type: "force", faces: [{ name: "x0" }], comp: [{ v: 4000 }, { v: 0 }, { v: 0 }] });
  st.supports.push({ id: "s1", type: "fixed", faces: [{ name: "b1" }] },
    { id: "s2", type: "dirs", on: "points", faces: [], dirs: [false, true, true], points: [{ faces: ["x0", "y0", "z0"], at: [-50, -20, 0] }] } as never,
    { id: "s3", type: "dirs", on: "points", faces: [], dirs: [false, false, true], points: [{ faces: ["x0", "y1", "z0"], at: [-50, 20, 0] }] } as never);
  const run = (finer: boolean) => [...runStatic({ body: both, mat: steel, problem: studyProblem(st, both), passes: 2, energyTol: 0, ...wall(), finer,
    regions: [{ tris: own, mat: steel }, { tris: Float64Array.from(t2), mat: steel }], asm: { gap: 0.1, links: [{ a: 0, b: 1, type: "contact" }] } } as never)].at(-1)!;
  const r = run(true), plain = run(false);
  assert.ok(r.contactSettled && Math.abs(r.maxVm / 32.35 - 1) < 0.04, `peak ${r.maxVm}`);
  // with even cells it read a fifth to a quarter too low there
  assert.ok(plain.maxVm < 0.8 * 32.35, `without them ${plain.maxVm}`);
});

test("the hole in a strip with large deflection, and 3D printed", () => {
  const b = strip(100, 40, 10, 5), st = newStudy([]);
  st.settings.large = true;
  st.loads.push({ id: "l1", type: "force", faces: [{ name: "x1" }], comp: [{ v: 4000 }, { v: 0 }, { v: 0 }] });
  st.supports.push({ id: "s1", type: "sliding", faces: [{ name: "x0" }] },
    { id: "s2", type: "dirs", on: "points", faces: [], dirs: [false, true, true], points: [{ faces: ["x0", "y0", "z0"], at: [-50, -20, 0] }] } as never,
    { id: "s3", type: "dirs", on: "points", faces: [], dirs: [false, false, true], points: [{ faces: ["x0", "y1", "z0"], at: [-50, 20, 0] }] } as never);
  const run = (more: object) => [...runStatic({ body: b, mat: steel, problem: studyProblem(st, b), passes: 2, energyTol: 0, ...wall(), ...more } as never)].at(-1)!;
  // 32.39 MPa: CalculiX with NLGEOM
  const large = run({});
  assert.ok(large.large?.reached === 1 && Math.abs(large.maxVm / 32.39 - 1) < 0.04, `large deflection ${large.maxVm}`);
  st.settings.large = false;
  // 20 % gyroid within 0.9 mm walls, 0.7 mm top and bottom: 102.2 MPa in CalculiX with the two materials meshed
  const print = run({ print: { ...PRINT_DEFAULTS, infill: 20, perimeters: 2, width: 0.45, top: 0.7, bottom: 0.7 } });
  assert.ok(Math.abs(print.maxVm / 102.2 - 1) < 0.1, `printed ${print.maxVm}`);
});
