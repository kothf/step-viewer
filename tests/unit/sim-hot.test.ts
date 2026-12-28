// Hot spots and stress singularities (FRS-structural FR-RES-004, FR-SOL-015, FR-RES-012).
import { test } from "node:test";
import assert from "node:assert/strict";
import { hotSpots, singularPlaces, outlinePoints } from "../../src/sim/hotspots";
import { refineMesh } from "../../src/sim/plotmesh";
import { runStatic, studyProblem, type SimBody } from "../../src/sim/run";
import { newStudy } from "../../src/sim/types";
import { Modeller } from "../../src/kernel/model";
import { simGeometry } from "../../src/kernel/simgeo";
import type { Feature, PartDoc, SketchFeature, SkEnt } from "../../src/model/types";
import { occ } from "./occ";

/** Flat normals of a triangle soup, 3 per vertex. */
function flatNormals(tris: ArrayLike<number>): number[] {
  const nrm: number[] = [];
  for (let o = 0; o < tris.length; o += 9) {
    const t = tris, u = [t[o + 3] - t[o], t[o + 4] - t[o + 1], t[o + 5] - t[o + 2]], w = [t[o + 6] - t[o], t[o + 7] - t[o + 1], t[o + 8] - t[o + 2]];
    const c = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...c) || 1;
    for (let k = 0; k < 3; k++) nrm.push(c[0] / l, c[1] / l, c[2] / l);
  }
  return nrm;
}

/** `singularPlaces` of a solved study: inside edges plus the outlines of its supports and loads. */
function places(mesh: { pos: Float32Array; nrm: Float32Array; index: Uint32Array }, problem: ReturnType<typeof studyProblem>, tol: number) {
  const marks: number[] = [];
  for (const s of problem.fixed) outlinePoints(s.tris, tol, marks);
  for (const l of problem.loads) outlinePoints(l.tris, tol, marks);
  return singularPlaces(mesh.pos, mesh.nrm, mesh.index, marks, tol);
}

/** A prism: the ccw outline in (x, z) pushed along y from 0 to `t`. Faces e0, e1, … per outline edge, then y0, y1. */
function prism(pts: [number, number][], t: number, caps: [number, number, number][]): SimBody {
  const tris: number[] = [], face: number[] = [], names: string[] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % n];
    // outward of a ccw outline in (x, z), seen from −y: (dz, −dx)
    tris.push(ax, 0, az, ax, t, az, bx, t, bz, ax, 0, az, bx, t, bz, bx, 0, bz);
    names.push(`e${i}`); face.push(i, i);
  }
  for (const [y, name] of [[0, "y0"], [t, "y1"]] as const) {
    names.push(name);
    for (const [a, b, c] of caps) {
      const P = [pts[a], pts[b], pts[c]];
      // a ccw triangle in (x, z) faces −y
      const o = y ? [0, 2, 1] : [0, 1, 2];
      for (const k of o) tris.push(P[k][0], y, P[k][1]);
      face.push(names.length - 1);
    }
  }
  const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]);
  const b: SimBody = { tris: Float64Array.from(tris), face: Int32Array.from(face), names, lo: [Math.min(...xs), 0, Math.min(...zs)], hi: [Math.max(...xs), t, Math.max(...zs)] };
  return b;
}

/** An L bracket, 60 × 60, legs 20 thick, 20 deep; `r` rounds the inside corner with `seg` chords. */
function bracket(r: number, seg = 12): { body: SimBody; top: string; end: string } {
  const pts: [number, number][] = [[0, 0], [60, 0], [60, 20]];
  if (r > 0) for (let i = 0; i <= seg; i++) { const a = -Math.PI / 2 - (Math.PI / 2) * (i / seg); pts.push([20 + r + r * Math.cos(a), 20 + r + r * Math.sin(a)]); }
  else pts.push([20, 20]);
  pts.push([20, 60], [0, 60]);
  const n = pts.length, caps: [number, number, number][] = [];
  // a fan from the outside corner (0, 0) sees every vertex of the L
  for (let i = 1; i + 1 < n; i++) caps.push([0, i, i + 1]);
  return { body: prism(pts, 20, caps), top: `e${n - 2}`, end: "e1" };
}

function solve(r: number, passes: number) {
  const { body, top, end } = bracket(r);
  const st = newStudy([]);
  st.supports.push({ id: "s1", type: "fixed", faces: [{ name: top }] });
  st.loads.push({ id: "l1", type: "force", faces: [{ name: end }], comp: [{ v: 0 }, { v: 0 }, { v: -1000 }] });
  const mesh = refineMesh(body.tris, flatNormals(body.tris), null, 60 / 40);
  const problem = studyProblem(st, body);
  const ps = [...runStatic({ body, mat: { name: "Steel", E: 210000, nu: 0.3, rho: 0 }, problem, passes, energyTol: 0, pos: mesh.pos, nrm: mesh.nrm })];
  return { mesh, ps, may: places(mesh, problem, 60 / 40) };
}

test("hot spots: a sharp inside corner is a singularity, a rounded one is a real peak", () => {
  const sharp = solve(0, 4);
  const hs = hotSpots(sharp.mesh.pos, sharp.mesh.index, sharp.ps, 6, 5, Infinity, sharp.may);
  // the inside corner line is a place for one, the outside corner and the middle of a leg are not
  const mayAt = (x: number, z: number) => { const p = sharp.mesh.pos; for (let i = 0; i < p.length / 3; i++) if (Math.abs(p[3 * i] - x) < 1e-6 && Math.abs(p[3 * i + 2] - z) < 1e-6 && Math.abs(p[3 * i + 1] - 10) < 1) return sharp.may[i]; return -1; };
  assert.equal(mayAt(20, 20), 1);
  assert.equal(mayAt(0, 0), 0);
  assert.deepEqual(hotSpots(sharp.mesh.pos, sharp.mesh.index, sharp.ps, 6), hs);
  // the corner line x = 20, z = 20 leads the list and is flagged; the bending stress of the legs follows
  assert.ok(hs[0].singular, JSON.stringify(hs[0]));
  assert.ok(Math.abs(hs[0].at[0] - 20) < 1 && Math.abs(hs[0].at[2] - 20) < 1);
  assert.ok(hs[0].growth! > 1.1);
  const real = hs.filter(h => !h.singular);
  assert.ok(real.length >= 3 && real.length <= 5);
  // 1000 N at 30 to 40 mm on a 20 × 20 section: 6 M / b h² = 22 to 30 MPa plus the corner's rise
  assert.ok(real[0].vm > 25 && real[0].vm < 60, `real peak ${real[0].vm}`);
  for (let i = 1; i < hs.length; i++) assert.ok(hs[i].vm <= hs[i - 1].vm);
  for (let i = 0; i < hs.length; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(...hs[i].at.map((x, k) => x - hs[j].at[k])) >= 6);
  // one pass or two: nothing can be flagged yet
  assert.ok(hotSpots(sharp.mesh.pos, sharp.mesh.index, sharp.ps.slice(0, 2), 6).every(h => !h.singular));
  assert.deepEqual(hotSpots(sharp.mesh.pos, sharp.mesh.index, [], 6), []);

  const round = solve(6, 4);
  const hr = hotSpots(round.mesh.pos, round.mesh.index, round.ps, 6, 5, Infinity, round.may);
  // (the end the bracket is held by, at z = 60, may be flagged: a clamped edge is a singular place)
  assert.ok(hr.every(h => !h.singular || h.at[2] > 59), JSON.stringify(hr));
  // the fillet carries the highest stress
  assert.ok(hr[0].at[0] < 27 && hr[0].at[2] < 27 && hr[0].at[0] >= 20 - 1e-6);
});

/** A block 100 × 60 × 20 with a Ø`2r` hole through its thickness in the middle. */
function holedDoc(r: number): PartDoc {
  const P = (k: string, x: number, y: number): SkEnt => ({ id: k, t: "point", x, y });
  const sk: SketchFeature = {
    id: "s1", type: "sketch", name: "Sketch1", plane: { std: "XY" }, rels: [], dims: [],
    ents: [
      P("p1", -50, -30), P("p2", 50, -30), P("p3", 50, 30), P("p4", -50, 30),
      { id: "l1", t: "line", a: "p1", b: "p2" }, { id: "l2", t: "line", a: "p2", b: "p3" },
      { id: "l3", t: "line", a: "p3", b: "p4" }, { id: "l4", t: "line", a: "p4", b: "p1" },
      P("c", 0, 0), { id: "k", t: "circle", c: "c", r },
    ],
  };
  const ex: Feature = { id: "f1", type: "extrude", name: "Extrude1", sketch: "s1", op: "boss", end: "blind", depth: { v: 20 } };
  return { schema: 1, kind: "part", id: "h", name: "holed", units: { length: "mm", decimals: 2 }, props: {}, features: [sk, ex], rollback: null };
}

test("hot spots: the rim of a hole is no singularity, the edge of a held face can be", async () => {
  const oc = await occ();
  const m = new Modeller(oc);
  const r = m.evaluate(holedDoc(10));
  const geo = simGeometry(oc, r.body!.shape, r.body!.faces, 0.002, 0.05);
  const body: SimBody = { tris: Float64Array.from(geo.tris), face: Int32Array.from(geo.face), names: r.body!.names, lo: geo.lo, hi: geo.hi };
  // a plate pulled along X: the hole's rim carries about 2.4 × the net-section stress (Kt of a Ø20 hole in a 60 wide plate)
  const st = newStudy([]);
  st.supports.push({ id: "s1", type: "fixed", faces: [{ name: "f1:side:l4" }] });
  st.loads.push({ id: "l1", type: "force", faces: [{ name: "f1:side:l2" }], comp: [{ v: 24000 }, { v: 0 }, { v: 0 }] });
  const mesh = refineMesh(body.tris, flatNormals(body.tris), null, 100 / 70);
  const problem = studyProblem(st, body);
  const ps = [...runStatic({ body, mat: { name: "Steel", E: 210000, nu: 0.3, rho: 0 }, problem, passes: 3, energyTol: 0, pos: mesh.pos, nrm: mesh.nrm })];
  const may = places(mesh, problem, 100 / 70), radius = 120 / 12;
  const hs = hotSpots(mesh.pos, mesh.index, ps, radius, 5, Infinity, may);
  console.log(JSON.stringify(hs.map(h => ({ at: h.at.map(x => +x.toFixed(1)), vm: +h.vm.toFixed(1), g: h.growth && +h.growth.toFixed(3), s: h.singular }))));
  const rim = hs.filter(h => Math.hypot(h.at[0], h.at[1]) < 12);
  assert.ok(rim.length >= 1, "a peak at the hole");
  assert.ok(rim.every(h => !h.singular), JSON.stringify(rim));
  // net section 24000 / (40 × 20) = 30 MPa, Kt ≈ 2.4: 60 to 90 MPa
  assert.ok(rim[0].vm > 55 && rim[0].vm < 95, `rim ${rim[0].vm}`);
  // no plot point on the rim may hold a singularity; every point of the held face's outline may
  let rimMay = 0, rimN = 0, edgeMay = 0, edgeN = 0;
  for (let i = 0; i < mesh.pos.length / 3; i++) {
    const x = mesh.pos[3 * i], y = mesh.pos[3 * i + 1], z = mesh.pos[3 * i + 2];
    if (Math.abs(Math.hypot(x, y) - 10) < 0.05 && (z < 1e-6 || z > 20 - 1e-6)) { rimN++; rimMay += may[i]; }
    if (Math.abs(x + 50) < 1e-6 && (Math.abs(Math.abs(y) - 30) < 1e-6 || z < 1e-6 || z > 20 - 1e-6)) { edgeN++; edgeMay += may[i]; }
  }
  assert.ok(rimN > 10 && rimMay === 0, `rim ${rimMay} of ${rimN}`);
  assert.ok(edgeN > 10 && edgeMay === edgeN, `held edge ${edgeMay} of ${edgeN}`);
  // without the places the rim's growth could flag it (the bug this guards against): print what it does
  console.log(JSON.stringify(hotSpots(mesh.pos, mesh.index, ps, radius).map(h => ({ at: h.at.map(x => +x.toFixed(1)), s: h.singular }))));
});
