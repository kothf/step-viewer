// Pressure from a flow as a structural load (FR-FCPL-010): the field load acts like the pressure it samples.
import { test } from "node:test";
import assert from "node:assert/strict";
import { solveStatic } from "../../src/sim/static";
import { filmPieces, pieceSamples, pressureField } from "../../src/sim/flowLoad";

const E = 200000;

function rectFace(axis: number, at: number, lo: number[], hi: number[], out: boolean): number[] {
  const a1 = (axis + 1) % 3, a2 = (axis + 2) % 3;
  const P = (u: number, v: number) => { const p = [0, 0, 0]; p[axis] = at; p[a1] = u; p[a2] = v; return p; };
  const A = P(lo[a1], lo[a2]), B = P(hi[a1], lo[a2]), C = P(hi[a1], hi[a2]), D = P(lo[a1], hi[a2]);
  return out ? [...A, ...B, ...C, ...A, ...C, ...D] : [...A, ...C, ...B, ...A, ...D, ...C];
}

test("pressure field on a thick cylinder: Lamé hoop stress, nothing on the dry faces", () => {
  // quarter cylinder a = 10, b = 20, length 10, the bore at 100 MPa as a sampled field over every face
  const a = 10, b = 20, Lz = 10, pr = 100, N = 48, q = Math.PI / 2;
  const arc = (r: number, inward: boolean) => {
    const t: number[] = [];
    for (let i = 0; i < N; i++) {
      const t0 = (q * i) / N, t1 = (q * (i + 1)) / N;
      const P0 = [r * Math.cos(t0), r * Math.sin(t0), 0], P1 = [r * Math.cos(t1), r * Math.sin(t1), 0];
      const Q0 = [P0[0], P0[1], Lz], Q1 = [P1[0], P1[1], Lz];
      t.push(...(inward ? [...P0, ...Q1, ...P1, ...P0, ...Q0, ...Q1] : [...P0, ...P1, ...Q1, ...P0, ...Q1, ...Q0]));
    }
    return t;
  };
  const ring = (z: number, up: boolean) => {
    const t: number[] = [];
    for (let i = 0; i < N; i++) {
      const t0 = (q * i) / N, t1 = (q * (i + 1)) / N;
      const A0 = [a * Math.cos(t0), a * Math.sin(t0), z], A1 = [a * Math.cos(t1), a * Math.sin(t1), z];
      const B0 = [b * Math.cos(t0), b * Math.sin(t0), z], B1 = [b * Math.cos(t1), b * Math.sin(t1), z];
      t.push(...(up ? [...A0, ...B1, ...B0, ...A0, ...A1, ...B1] : [...A0, ...B0, ...B1, ...A0, ...B1, ...A1]));
    }
    return t;
  };
  const sym = (axis: number) => { const l = [0, 0, 0], h = [0, 0, Lz], o = axis === 0 ? 1 : 0; l[o] = a; h[o] = b; return rectFace(axis, 0, l, h, false); };
  const bore = arc(a, true), dry = [...arc(b, false), ...ring(0, false), ...ring(Lz, true), ...sym(0), ...sym(1)];
  // samples: the bore's pieces wet at 100 MPa (as Pa), every other face dry (NaN), as the flow gives them
  const wet = pieceSamples(filmPieces(bore)), dr = pieceSamples(filmPieces(dry));
  const pos = new Float32Array([...wet.pos, ...dr.pos]);
  const pa = new Float32Array(pos.length / 3).fill(NaN).fill(pr * 1e6, 0, wet.pos.length / 3);
  const field = pressureField(pos, pa);
  assert.equal(field.wet, wet.pos.length / 3);
  const all = Float64Array.from([...bore, ...dry]);
  const base = {
    lo: [0, 0, 0], hi: [b, b, Lz], h: 5, p: 3, mat: { E, nu: 0.3 },
    inside: (x: number, y: number, z: number) => { const rr = x * x + y * y; return x >= 0 && y >= 0 && z >= 0 && z <= Lz && rr >= a * a && rr <= b * b; },
    fixed: [{ tris: sym(0), mode: "sliding" as const }, { tris: sym(1), mode: "sliding" as const }, { tris: ring(0, false), mode: "sliding" as const }, { tris: ring(Lz, true), mode: "sliding" as const }],
  };
  const r = solveStatic({ ...base, loads: [{ tris: all, field }] });
  const ref = solveStatic({ ...base, loads: [{ tris: bore, pressure: pr }] });
  const c = Math.SQRT1_2 * a + 1e-6;
  const s = r.stress(c, c, Lz / 2), hoop = (s[0] + s[1]) / 2 - s[3];
  const want = (pr * (b * b + a * a)) / (b * b - a * a);
  assert.ok(Math.abs(hoop - want) / want < 0.03, `hoop ${hoop} vs ${want}`);
  // the load the field puts on the part is the pressure load's within 1 % (pieces next to the bore's edges may take the dry side)
  const F = Math.hypot(...r.applied.force), Fr = Math.hypot(...ref.applied.force);
  assert.ok(Math.abs(F - Fr) / Fr < 0.01, `force ${F} vs ${Fr}`);
});

test("a pressure that varies along a face gives its integral", () => {
  // a 40 × 10 × 10 bar, its top face pressed by p = 1 + x/40 MPa (a drop along a channel): the total is 10 · ∫(1 + x/40) dx = 600 N
  const lo = [0, 0, 0], hi = [40, 10, 10], top = rectFace(2, 10, lo, hi, true);
  const s = pieceSamples(filmPieces(top)), p = new Float32Array(s.pos.length / 3);
  for (let i = 0; i < p.length; i++) p[i] = (1 + s.pos[3 * i] / 40) * 1e6;
  const r = solveStatic({
    lo, hi, h: 5, p: 2, mat: { E, nu: 0.3 },
    inside: (x, y, z) => x >= 0 && x <= 40 && y >= 0 && y <= 10 && z >= 0 && z <= 10,
    fixed: [{ tris: rectFace(2, 0, lo, hi, false) }],
    loads: [{ tris: Float64Array.from(top), field: pressureField(s.pos, p) }],
  });
  assert.ok(Math.abs(-r.applied.force[2] - 600) / 600 < 0.01, `${r.applied.force[2]}`);
  // its moment about y: ∫ 10 x (1 + x/40) dx over 0..40 = 8000 + 5333 = 13333 N·mm (sign: the force points down)
  assert.ok(Math.abs(r.applied.moment[1] - 13333.3) / 13333 < 0.02, `${r.applied.moment[1]}`);
});

// ---------- the whole way: a tube's flow sampled on its faces, the part stressed by it ----------
import { Modeller } from "../../src/kernel/model";
import { simGeometry } from "../../src/kernel/simgeo";
import { faceLoops, lidAt } from "../../src/flow/lids";
import { runFlow } from "../../src/flow/run";
import { fieldOf, surfaceValues, type FlowSolution } from "../../src/flow/plots";
import { MeshBody } from "../../src/sim/body";
import type { Feature, PartDoc, SketchFeature } from "../../src/model/types";
import { occ } from "./occ";

test("tube under a flow at 1 bar: the bore takes the flow's pressure, the hoop stress is Lamé's", async () => {
  const oc = await occ();
  const sk: SketchFeature = {
    id: "s1", type: "sketch", name: "Sketch1", plane: { std: "XY" }, rels: [], dims: [],
    ents: [{ id: "c", t: "point", x: 0, y: 0 }, { id: "ko", t: "circle", c: "c", r: 10 }, { id: "ki", t: "circle", c: "c", r: 6 }],
  };
  const ex: Feature = { id: "f1", type: "extrude", name: "Extrude1", sketch: "s1", op: "boss", end: "blind", depth: { v: 80 } };
  const doc: PartDoc = { schema: 1, kind: "part", id: "t", name: "tube", units: { length: "mm", decimals: 2 }, props: {}, features: [sk, ex], rollback: null };
  const r = new Modeller(oc).evaluate(doc);
  const geo = simGeometry(oc, r.body!.shape, r.body!.faces, 0.01, 0.05), names = r.body!.names;
  const side = (rr: number) => names.findIndex((n, i) => n.includes(":side:") && Math.abs(faceLoops(geo.tris, geo.face, i, 1e-5)[0].r - rr) < 0.1);
  const bore = side(6), outer = side(10), end = names.indexOf("f1:end");
  const lids = [lidAt(geo.tris, geo.face, bore, [6, 0, 3], 80)!, lidAt(geo.tris, geo.face, end, [8, 0, 80], 80)!];
  // water, 0.5 L/min in at the bottom, out at the top into 1 bar (gauge)
  const P0 = Number(process.env.P0 ?? 1e5), Q = 0.5e-3 / 60;
  let sol: FlowSolution | null = null;
  const fr = runFlow({ tris: geo.tris, lo: geo.lo, hi: geo.hi, lids, openings: [{ type: "flow", value: Q }, { type: "pressure", value: P0 }], rho: 998, mu: 1e-3, level: 4 }, () => {}, s => { sol = s; });
  console.log(`flow: ${fr.cells} cells, ${fr.iterations} it, converged ${fr.converged}, history ${fr.history.filter((_, i) => i % 100 === 0).map(v => v.toExponential(1)).join(" ")}`);
  assert.ok(sol);
  // every face of the part sampled in pieces, as the app does
  const T = filmPieces(geo.tris), smp = pieceSamples(T), n = smp.pos.length / 3;
  const m = new Float32Array(smp.pos.length);
  for (let i = 0; i < m.length; i++) m[i] = smp.pos[i] * 1e-3;
  const sv = surfaceValues(fieldOf(sol!), m, smp.nrm, false);
  // which face each piece is on, by its place and normal
  const faceOfPiece = (i: number) => {
    const x = smp.pos[3 * i], y = smp.pos[3 * i + 1], z = smp.pos[3 * i + 2], rr = Math.hypot(x, y), nz = smp.nrm[3 * i + 2];
    return Math.abs(nz) > 0.9 ? (z > 40 ? end : -2) : rr < 8 ? bore : outer;
  };
  let nb = 0, wb = 0, dryWet = 0;
  for (let i = 0; i < n; i++) {
    const f = faceOfPiece(i), v = sv.p[i];
    if (f === bore) { nb++; if (v === v) wb++; }
    else if ((f === outer || f === end) && v === v) dryWet++;
  }
  const field = pressureField(smp.pos, sv.p, 0, T);
  // mid-length bore pressure, from the field
  let pm = 0, k = 0;
  for (let i = 0; i < n; i++) if (field.p[i] === field.p[i] && Math.abs(smp.pos[3 * i + 2] - 40) < 4 && Math.hypot(smp.pos[3 * i], smp.pos[3 * i + 1]) < 7) { pm += field.p[i]; k++; }
  pm /= k;
  console.log(`tube flow: ${fr.cells} cells, ${fr.iterations} iterations, drop ${fr.drop?.toFixed(2)} Pa; bore wet ${wb}/${nb}, dry faces wet ${dryWet}; mid bore ${(pm * 1e6).toFixed(1)} Pa`);
  assert.ok(wb / nb > 0.98, `bore wet ${wb}/${nb}`);
  assert.equal(dryWet, 0);
  // the mid-length pressure on the bore is the fluid's there (cells within 4 mm of mid-length), within 2 % of the drop
  const drop = fr.drop ?? 0, gm = sol!.mesh;
  let cp = 0, cv = 0;
  for (let c = 0; c < gm.nc; c++) if (Math.abs(gm.cx[3 * c + 2] - 0.04) < 0.004) { cp += sol!.p[c] * gm.vol[c]; cv += gm.vol[c]; }
  assert.ok(Math.abs(pm * 1e6 - cp / cv) < 0.02 * drop + 1e-6 * P0, `mid ${pm * 1e6} vs fluid ${cp / cv}`);
  // the tube held at its start and against moving along it at its end, stressed by that field
  // (the structural side reads a coarser tessellation of the same faces: the flow's fine one made the solve crawl)
  const g2 = simGeometry(oc, r.body!.shape, r.body!.faces, 0.05, 0.3);
  const body = new MeshBody(g2.tris), start = names.indexOf("f1:start");
  const facesOf = (f: number) => { const out: number[] = []; for (let t = 0; t < g2.face.length; t++) if (g2.face[t] === f) for (let j = 0; j < 9; j++) out.push(g2.tris[9 * t + j]); return Float64Array.from(out); };
  console.log(`static: ${g2.tris.length / 9} triangles (flow side ${geo.tris.length / 9})`);
  const t0 = Date.now();
  const st = solveStatic({
    lo: [geo.lo[0] - 1.3, geo.lo[1] - 1.3, geo.lo[2] - 1.3], hi: [geo.hi[0] + 1.3, geo.hi[1] + 1.3, geo.hi[2] + 1.3], h: 3, p: 3, mat: { E, nu: 0.3 }, inside: (x, y, z) => body.inside(x, y, z),
    fixed: [{ tris: facesOf(start) }, { tris: facesOf(end), mode: "sliding" }],
    loads: [{ tris: Float64Array.from(g2.tris), field }],
  });
  console.log(`static solved in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  // radial balance: the field's resultant is nearly zero; the hoop stress at the bore, mid-length, is Lamé's for pm
  const s = st.stress(6.05, 0, 40), hoop = s[1], a = 6, b = 10, want = (pm * (b * b + a * a)) / (b * b - a * a);
  console.log(`hoop ${hoop.toFixed(4)} MPa, Lamé ${want.toFixed(4)} MPa, resultant ${st.applied.force.map(v => v.toFixed(3)).join(" ")} N`);
  assert.ok(Math.abs(hoop - want) / want < 0.05, `hoop ${hoop} vs ${want}`);
});
