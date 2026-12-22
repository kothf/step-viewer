/** Topology optimisation, part for milling (FR-TOP-016): pocket outlines and the part made from them. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { occ } from "./occ";
import { Modeller } from "../../src/kernel/model";
import { MeshBody } from "../../src/sim/body";
import { boxTris } from "../../src/flow/cases";
import { newStudy, type Study } from "../../src/sim/types";
import { voxelise } from "../../src/topo/voxel";
import { optimise } from "../../src/topo/simp";
import { millPockets, millShare, MILL_CORNER } from "../../src/topo/mill";
import { milledDoc } from "../../src/topo/makePart";
import type { Feature, PartDoc, SketchFeature } from "../../src/model/types";

const L = 100, W = 40, T = 10;

/** The plate 100 × 40 × 10: a rectangle on XY extruded along Z. */
function plateDoc(): PartDoc {
  const sk: SketchFeature = {
    id: "s1", type: "sketch", name: "Sketch1", plane: { std: "XY" }, rels: [], dims: [],
    ents: [
      { id: "a", t: "point", x: 0, y: 0 }, { id: "b", t: "point", x: L, y: 0 }, { id: "c", t: "point", x: L, y: W }, { id: "d", t: "point", x: 0, y: W },
      { id: "l1", t: "line", a: "a", b: "b" }, { id: "l2", t: "line", a: "b", b: "c" }, { id: "l3", t: "line", a: "c", b: "d" }, { id: "l4", t: "line", a: "d", b: "a" },
    ],
  };
  const ex: Feature = { id: "f1", type: "extrude", name: "Extrude1", sketch: "s1", op: "boss", end: "blind", depth: { v: T } };
  return { schema: 1, kind: "part", id: "plate", name: "Plate", units: { length: "mm", decimals: 2 }, props: {}, features: [sk, ex], rollback: null };
}

function study(): Study {
  const st = newStudy([], "topology");
  st.supports.push({ id: "s1", type: "fixed", faces: [{ name: "f1:side:l4" }] });
  st.loads.push({ id: "l1", type: "force", faces: [{ name: "f1:side:l2" }], comp: [{ v: 0 }, { v: -1000 }, { v: 0 }] } as Study["loads"][number]);
  st.topo = { target: 0.35, level: "coarse" };
  return st;
}

/** The plate held at x = 0, 1 kN along −Y at x = 100, 35 % kept, the same through the thickness. */
function solved() {
  const lo = [0, 0, 0], hi = [L, W, T], all = boxTris(lo, hi);
  const face = (a: number, s: number) => { const v = s ? hi[a] : lo[a], o: number[] = []; for (let t = 0; t < all.length; t += 9) if ([0, 3, 6].every(q => Math.abs(all[t + q + a] - v) < 1e-12)) o.push(...all.slice(t, t + 9)); return Float64Array.from(o); };
  const v = voxelise(new MeshBody(all), { fixed: [{ tris: face(0, 0) }], loads: [{ tris: face(0, 1), force: [0, -1000, 0] }], problems: [], supportIds: ["s"] }, 210000, 0.3, 8000);
  const free = optimise(v.problem!, { target: 0.35, maxIt: 200, settle: 0.002, project: 8 });
  const r = optimise(v.problem!, { target: 0.35, maxIt: 200, settle: 0.002, project: 8, along: 2 });
  return { v, r, free };
}

test("milling: uniform columns, pockets of lines and arcs with corner radii, one prismatic body", async () => {
  const { v, r, free } = solved(), g = v.grid, kind = v.problem!.kind;
  // every column has one density through the thickness
  let spread = 0;
  for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
    let a = Infinity, b = -Infinity;
    for (let k = 0; k < g.nz; k++) { const e = i + g.nx * (j + g.ny * k); if (kind[e] === 1) { a = Math.min(a, r.x[e]); b = Math.max(b, r.x[e]); } }
    if (b >= a) spread = Math.max(spread, b - a);
  }
  assert.ok(spread < 1e-9, `spread ${spread}`);
  // the price of the constraint: within 15 % of the free shape
  assert.ok(r.c / free.c < 1.15, `compliance ${r.c / free.c} of the free shape`);

  const oc = await occ();
  for (const R of [2, 3]) {
    const m = millPockets(g, r.x, kind, { along: 2, radius: R });
    assert.equal(m.apart, false);
    assert.deepEqual([m.u, m.v], [0, 1]);
    // a 4 mm cutter follows the shape; a 6 mm one cannot enter the narrow ends of the pockets and leaves a few points more
    assert.ok(R === 2 ? Math.abs(m.share - 0.35) < 0.02 : m.share > 0.35 && m.share < 0.43, `R ${R}: kept ${m.share}`);
    for (const l of m.loops) l.segs.forEach((s, i) => {
      const n = l.segs[(i + 1) % l.segs.length];
      assert.ok(Math.hypot(s.b[0] - n.a[0], s.b[1] - n.a[1]) < 1e-9, "pieces join");
      if (s.t === "arc") {
        assert.ok(Math.abs(Math.hypot(s.a[0] - s.c[0], s.a[1] - s.c[1]) - s.r) < 1e-6 && Math.abs(Math.hypot(s.b[0] - s.c[0], s.b[1] - s.c[1]) - s.r) < 1e-6, "arc ends on its circle");
        // an inside corner of the material is one the cutter has to fit into
        if (s.ccw) assert.ok(s.r >= R * MILL_CORNER - 1e-9, `R ${R}: inside radius ${s.r}`);
      }
    });
    const doc = milledDoc(plateDoc(), study(), m, { part: "Plate for milling", study: "Topology 1 check" });
    assert.deepEqual(doc.features.map(f => f.type), ["sketch", "extrude", "sketch", "extrude"]);
    assert.equal(doc.studies![0].kind, "static");
    const res = new Modeller(oc).evaluate(doc);
    assert.ok(res.statuses.every(s => s.ok !== false), JSON.stringify(res.statuses));
    const count = (what: any) => { let n = 0; const ex = new oc.TopExp_Explorer_2(res.body!.shape, what, oc.TopAbs_ShapeEnum.TopAbs_SHAPE); for (; ex.More(); ex.Next()) n++; return n; };
    assert.equal(count(oc.TopAbs_ShapeEnum.TopAbs_SOLID), 1, "one body");
    const p = new oc.GProp_GProps_1(); oc.BRepGProp.VolumeProperties_1(res.body!.shape, p, false, false, false);
    const share = p.Mass() / (L * W * T);
    assert.ok(Math.abs(share - m.share) < 0.05 * 0.35 + 0.01, `R ${R}: made ${share} against ${m.share}`);
    // planes and cylinders only
    const ex = new oc.TopExp_Explorer_2(res.body!.shape, oc.TopAbs_ShapeEnum.TopAbs_FACE, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
    for (; ex.More(); ex.Next()) {
      const t = new oc.BRepAdaptor_Surface_2(oc.TopoDS.Face_1(ex.Current()), true).GetType();
      assert.ok(t === oc.GeomAbs_SurfaceType.GeomAbs_Plane || t === oc.GeomAbs_SurfaceType.GeomAbs_Cylinder, "plane or cylinder");
    }
    // the faces the study names are still there
    for (const n of ["f1:side:l4", "f1:side:l2"]) assert.ok(res.body!.names.includes(n), n);
    console.log(`R ${R}: ${m.pockets} pockets, kept ${m.share.toFixed(3)}, made ${share.toFixed(3)}, faces ${count(oc.TopAbs_ShapeEnum.TopAbs_FACE)}`);
  }
  // a cutter too big for the asked share leaves more rather than cutting the load off
  const big = millPockets(g, r.x, kind, { along: 2, radius: 5 });
  assert.equal(big.apart, false);
  assert.ok(big.share > 0.35 && big.share < 0.65, `R 5 kept ${big.share}`);
});

/** A box of the given sizes: a rectangle on XY extruded along Z. */
function boxDoc(s: number[]): PartDoc {
  const d = plateDoc(), sk = d.features[0] as SketchFeature;
  for (const e of sk.ents) if (e.t === "point") { e.x = e.x ? s[0] : 0; e.y = e.y ? s[1] : 0; }
  (d.features[1] as any).depth = { v: s[2] };
  return d;
}

// The same plate turned so that its thickness lies along X, then along Y: the pockets must land where the optimiser
// left no material, whichever standard plane the sketch is on.
for (const along of [0, 1] as const) {
  test(`milling along ${"XY"[along]}: the pockets are cut where the result is empty`, async () => {
    // long axis l, width (load) axis w = Z, thickness = the tool axis
    const l = along === 0 ? 1 : 0, s = [0, 0, 0];
    s[along] = T; s[l] = L; s[2] = W;
    const all = boxTris([0, 0, 0], s);
    const face = (a: number, v: number) => { const o: number[] = []; for (let t = 0; t < all.length; t += 9) if ([0, 3, 6].every(q => Math.abs(all[t + q + a] - v) < 1e-12)) o.push(...all.slice(t, t + 9)); return o; };
    const v = voxelise(new MeshBody(all), { fixed: [{ tris: face(l, 0) }], loads: [{ tris: face(l, L), force: [0, 0, -1000] }], problems: [], supportIds: ["s"] }, 210000, 0.3, 8000);
    const r = optimise(v.problem!, { target: 0.35, maxIt: 200, settle: 0.002, project: 8, along });
    const g = v.grid, kind = v.problem!.kind;
    const m = millPockets(g, r.x, kind, { along, radius: 2 });
    assert.equal(m.apart, false);
    assert.equal(3 - m.u - m.v, along);
    assert.ok(Math.abs(m.share - 0.35) < 0.03, `kept ${m.share}`);
    const doc = milledDoc(boxDoc(s), study(), m, { part: "Plate for milling", study: "check" });
    assert.equal((doc.features[2] as SketchFeature).plane && ((doc.features[2] as SketchFeature).plane as any).std, ["YZ", "XZ"][along]);
    const oc = await occ();
    const res = new Modeller(oc).evaluate(doc);
    assert.ok(res.statuses.every(x => x.ok !== false), JSON.stringify(res.statuses));
    const p = new oc.GProp_GProps_1(); oc.BRepGProp.VolumeProperties_1(res.body!.shape, p, false, false, false);
    assert.ok(Math.abs(p.Mass() / (L * W * T) - m.share) < 0.03, `made ${p.Mass() / (L * W * T)} against ${m.share}`);
    // cell by cell: clearly full cells lie in the part, clearly empty ones outside it
    let full = 0, empty = 0, wrong = 0;
    for (let k = 0; k < g.nz; k++) for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
      const e = i + g.nx * (j + g.ny * k);
      if (kind[e] !== 1 || (r.x[e] > 0.02 && r.x[e] < 0.98)) continue;
      // only cells whose neighbours across the tool agree (away from pocket walls)
      const nb = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].every(d => {
        const a = i + d[0], b = j + d[1], c = k + d[2];
        if (a < 0 || b < 0 || c < 0 || a >= g.nx || b >= g.ny || c >= g.nz) return true;
        const q = a + g.nx * (b + g.ny * c);
        return kind[q] === 0 || Math.abs(r.x[q] - r.x[e]) < 0.5;
      });
      if (!nb) continue;
      const pt = new oc.gp_Pnt_3(g.o[0] + (i + 0.5) * g.h, g.o[1] + (j + 0.5) * g.h, g.o[2] + (k + 0.5) * g.h);
      const cl = new oc.BRepClass3d_SolidClassifier_3(res.body!.shape, pt, 1e-6);
      const inside = cl.State() === oc.TopAbs_State.TopAbs_IN;
      if (r.x[e] >= 0.98) { full++; if (!inside) wrong++; } else { empty++; if (inside) wrong++; }
      cl.delete(); pt.delete();
    }
    assert.ok(full > 200 && empty > 200, `cells ${full} ${empty}`);
    assert.ok(wrong / (full + empty) < 0.03, `${wrong} of ${full + empty} cells on the wrong side`);
    console.log(`along ${"XY"[along]}: ${m.pockets} pockets, kept ${m.share.toFixed(3)}, cells ${full}/${empty}, wrong ${wrong}`);
  });
}

/** An angle: legs 80 × 8 and 8 × 60 in XY, 40 along Z. Triangles with outward normals, and the part that makes it. */
function angle() {
  const P: [number, number][] = [[0, 0], [80, 0], [80, 8], [8, 8], [8, 60], [0, 60]], H = 40, t: number[] = [];
  const tri = (a: number[], b: number[], c: number[]) => t.push(...a, ...b, ...c);
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    tri([a[0], a[1], 0], [b[0], b[1], 0], [b[0], b[1], H]); tri([a[0], a[1], 0], [b[0], b[1], H], [a[0], a[1], H]);
  }
  for (const [x0, y0, x1, y1] of [[0, 0, 80, 8], [0, 8, 8, 60]]) {
    tri([x0, y0, H], [x1, y0, H], [x1, y1, H]); tri([x0, y0, H], [x1, y1, H], [x0, y1, H]);
    tri([x0, y0, 0], [x1, y1, 0], [x1, y0, 0]); tri([x0, y0, 0], [x0, y1, 0], [x1, y1, 0]);
  }
  const d = plateDoc(), sk = d.features[0] as SketchFeature;
  sk.ents = [...P.map((p, i) => ({ id: `p${i}`, t: "point" as const, x: p[0], y: p[1] })), ...P.map((_, i) => ({ id: `l${i}`, t: "line" as const, a: `p${i}`, b: `p${(i + 1) % P.length}` }))];
  (d.features[1] as any).depth = { v: H };
  return { tris: t, doc: d, volume: (80 * 8 + 8 * 52) * H };
}

test("milling from two sides: an angle gets pockets along X in one leg and along Y in the other", async () => {
  const a = angle(), all = a.tris;
  const face = (ax: number, v: number) => { const o: number[] = []; for (let t = 0; t < all.length; t += 9) if ([0, 3, 6].every(q => Math.abs(all[t + q + ax] - v) < 1e-12)) o.push(...all.slice(t, t + 9)); return o; };
  // held on the end of the upright leg (y = 60), pushed along Z on the end of the other (x = 80): both legs work in their planes
  const v = voxelise(new MeshBody(all), { fixed: [{ tris: face(1, 60) }], loads: [{ tris: face(0, 80), force: [0, 0, -500] }], problems: [], supportIds: ["s"] }, 210000, 0.3, 8000, { supports: ["s"], loads: ["l"] }, [], { target: 0.45, wall: 3 });
  const p = v.problem!, g = v.grid, kind = p.kind;
  const r = optimise(p, { target: 0.45, maxIt: 200, settle: 0.002, project: 8, along: [0, 1] });
  assert.ok(r.fields && r.fields.length === 2);
  assert.ok(Math.abs(r.vol - 0.45) < 0.02, `kept ${r.vol}`);
  // each field is the same along its own axis, and the result is their product
  const step = [1, g.nx, g.nx * g.ny], dims = [g.nx, g.ny, g.nz];
  let off = 0;
  for (let e = 0; e < kind.length; e++) {
    if (kind[e] !== 1) continue;
    off = Math.max(off, Math.abs(r.x[e] - r.fields![0][e] * r.fields![1][e]));
    for (const q of [0, 1]) {
      const i = Math.floor(e / step[q]) % dims[q];
      if (i + 1 < dims[q] && kind[e + step[q]] === 1) off = Math.max(off, Math.abs(r.fields![q][e] - r.fields![q][e + step[q]]));
    }
  }
  assert.ok(off < 1e-6, `fields off by ${off}`);
  const mills = [0, 1].map(q => millPockets(g, r.fields![q], kind, { along: q as 0 | 1, radius: 2 }));
  console.log(`angle: kept ${r.vol.toFixed(3)}, c/cFull ${(r.c / r.cFull).toFixed(2)}, pockets X ${mills[0].pockets} Y ${mills[1].pockets}, steps ${r.steps.length}`);
  assert.ok(mills[0].pockets > 0 && mills[1].pockets > 0, "pockets from both sides");
  assert.ok(mills.every(m => !m.apart));
  const est = millShare(g, kind, mills);
  const doc = milledDoc(a.doc, study(), mills, { part: "Angle for milling", study: "check" });
  assert.deepEqual(doc.features.map(f => f.name).slice(2), ["Pockets X", "Lighten X", "Pockets Y", "Lighten Y"]);
  const oc = await occ();
  const res = new Modeller(oc).evaluate(doc);
  assert.ok(res.statuses.every(x => x.ok !== false), JSON.stringify(res.statuses));
  let solids = 0;
  const ex = new oc.TopExp_Explorer_2(res.body!.shape, oc.TopAbs_ShapeEnum.TopAbs_SOLID, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
  for (; ex.More(); ex.Next()) solids++;
  assert.equal(solids, 1, "one body");
  const gp = new oc.GProp_GProps_1(); oc.BRepGProp.VolumeProperties_1(res.body!.shape, gp, false, false, false);
  const made = gp.Mass() / a.volume;
  console.log(`angle: made ${made.toFixed(3)}`);
  assert.ok(Math.abs(made - 0.45) < 0.1, `made ${made}`);
  // the share told before the part is built is the built part's, within 3 points
  assert.ok(Math.abs(est - made) < 0.03, `estimated ${est} against ${made}`);
  // clearly full cells lie in the part, clearly empty ones outside it
  let full = 0, empty = 0, wrong = 0;
  for (let k = 1; k < g.nz - 1; k++) for (let j = 1; j < g.ny - 1; j++) for (let i = 1; i < g.nx - 1; i++) {
    const e = i + g.nx * (j + g.ny * k);
    if (kind[e] !== 1 || (r.x[e] > 0.02 && r.x[e] < 0.98)) continue;
    if (![1, -1, g.nx, -g.nx, g.nx * g.ny, -g.nx * g.ny].every(d => kind[e + d] === 0 || Math.abs(r.x[e + d] - r.x[e]) < 0.5)) continue;
    const pt = new oc.gp_Pnt_3(g.o[0] + (i + 0.5) * g.h, g.o[1] + (j + 0.5) * g.h, g.o[2] + (k + 0.5) * g.h);
    const cl = new oc.BRepClass3d_SolidClassifier_3(res.body!.shape, pt, 1e-6), inside = cl.State() === oc.TopAbs_State.TopAbs_IN;
    if (r.x[e] >= 0.98) { full++; if (!inside) wrong++; } else { empty++; if (inside) wrong++; }
    cl.delete(); pt.delete();
  }
  console.log(`angle: cells ${full}/${empty}, wrong ${wrong}`);
  assert.ok(full > 100 && empty > 100, `cells ${full} ${empty}`);
  assert.ok(wrong / (full + empty) < 0.05, `${wrong} of ${full + empty} cells on the wrong side`);
});
