// Radiation inside a closed case (FRS-thermal FR-TBC-007): faces shut in by a case send nothing to the room; they
// exchange with the case's inside, and only the case's outside radiates to the room. Reference: two grey surfaces,
// Q = σ(T1⁴ − T2⁴) / ((1 − ε1)/(ε1 A1) + 1/(A1 F) + (1 − ε2)/(ε2 A2)), F = 1 for a convex body in a cavity.
import { test } from "node:test";
import assert from "node:assert/strict";
import { newStudy } from "../../src/sim/types";
import { enclosedSets, runThermal, studyProblem, surfaceViews, thermalSetup } from "../../src/sim/run";
import { SIGMA, KELVIN } from "../../src/sim/thermal";

function rectFace(axis: number, at: number, lo: number[], hi: number[], out: boolean): number[] {
  const a1 = (axis + 1) % 3, a2 = (axis + 2) % 3;
  const P = (u: number, v: number) => { const p = [0, 0, 0]; p[axis] = at; p[a1] = u; p[a2] = v; return p; };
  const A = P(lo[a1], lo[a2]), B = P(hi[a1], lo[a2]), C = P(hi[a1], hi[a2]), D = P(lo[a1], hi[a2]);
  return out ? [...A, ...B, ...C, ...A, ...C, ...D] : [...A, ...C, ...B, ...A, ...D, ...C];
}
/** A box; `inward` = the walls of a cavity (normals into the box). */
function box(l: number[], h: number[], comp: string, tag = "", inward = false) {
  const t: number[] = [], f: number[] = [], n: string[] = [];
  for (let a = 0; a < 3; a++) for (const end of [0, 1]) {
    const q = rectFace(a, end ? h[a] : l[a], l, h, inward ? !end : !!end);
    n.push(`${comp}@${tag}${"xyz"[a]}${end}`);
    t.push(...q);
    for (let k = 0; k < q.length / 9; k++) f.push(n.length - 1);
  }
  return { tris: t, face: f, names: n };
}
function join(parts: ReturnType<typeof box>[], lo: number[], hi: number[]) {
  const tris: number[] = [], face: number[] = [], names: string[] = [];
  for (const p of parts) { face.push(...p.face.map(i => i + names.length)); names.push(...p.names); tris.push(...p.tris); }
  return { tris: Float64Array.from(tris), face: Int32Array.from(face), names, lo, hi };
}

// a 20 mm block floating in a case 60 mm outside, 50 mm inside
const BLK = box([20, 20, 20], [40, 40, 40], "blk");
const OUT = box([0, 0, 0], [60, 60, 60], "case", "o"), IN = box([5, 5, 5], [55, 55, 55], "case", "i", true);
const CASE = { tris: [...OUT.tris, ...IN.tris], face: [...OUT.face, ...IN.face.map(i => i + OUT.names.length)], names: [...OUT.names, ...IN.names] };
const model = join([BLK, CASE], [0, 0, 0], [60, 60, 60]);
const mat = { name: "m", E: 0, nu: 0, rho: 0 };
const EPS = 0.8, AMB = 25, Q = 2;

function study() {
  const st = newStudy([], "thermal");
  st.settings.ambient = AMB;
  st.loads.push({ id: "l1", type: "heat", faces: [{ name: "blk@x0" }], body: true, value: { v: Q } });
  st.supports.push({ id: "s1", type: "rad", faces: [], all: true, emis: EPS });
  return st;
}

test("the faces a case shuts in: the block's and the case's inside, never its outside", () => {
  const fv = surfaceViews(model), all = Array.from({ length: model.face.length }, (_x, i) => i);
  const enc = enclosedSets(model, fv, all, () => EPS)!;
  assert.ok(enc);
  assert.equal(enc.a.length, 12);
  assert.equal(enc.b.length, 12);
  assert.equal(enc.inside.size, 24);
  assert.ok(enc.a.every(t => model.names[model.face[t]].startsWith("blk@")));
  assert.ok(enc.b.every(t => model.names[model.face[t]].startsWith("case@i")));
  assert.equal(enc.ea, EPS);
});

test("two bodies in the open are no enclosure", () => {
  const A1 = box([0, 0, 0], [60, 20, 20], "c1"), A2 = box([60, 0, 0], [100, 20, 20], "c2");
  const two = join([A1, A2], [0, 0, 0], [100, 20, 20]);
  const all = Array.from({ length: two.face.length }, (_x, i) => i);
  assert.equal(enclosedSets(two, surfaceViews(two), all, () => EPS), null);
  // a block beside an open channel (three walls) is none either
  const st = study();
  const s = thermalSetup(st, two, ["c1", "c2"]);
  assert.equal(s.exchanges?.length ?? 0, 0);
});

test("a heated block in a closed case: case and block against the two-surface formula", () => {
  const st = study();
  const set = thermalSetup(st, model, ["blk", "case"]);
  assert.equal(set.problems.length, 0);
  assert.equal(set.exchanges!.length, 1);
  // only the case's outside radiates to the room
  const area = set.sinks.reduce((a, s) => a + s.tris.length / 9, 0);
  assert.equal(area, 12);
  const regions = [{ tris: Float64Array.from(BLK.tris), mat }, { tris: Float64Array.from(CASE.tris), mat }];
  const pos = new Float32Array([20, 30, 30, 0, 30, 30]), nrm = new Float32Array([-1, 0, 0, -1, 0, 0]);
  const r = [...runThermal({ body: model, mat, problem: studyProblem(st, model), passes: 2, energyTol: 0, pos, nrm, regions, thermal: { k: 0.2, setup: set, ks: [0.2, 0.2], gap: 0.1 } })].at(-1)!;
  const th = r.thermal!;
  // by hand: the case's outside sheds Q, the block sits above it by the two-surface resistance
  const ta = AMB + KELVIN, Aout = 6 * 60 * 60, A1 = 6 * 20 * 20, A2 = 6 * 50 * 50;
  const tc = Math.pow(ta ** 4 + Q / (EPS * SIGMA * Aout), 0.25);
  const R = (1 - EPS) / (EPS * A1) + 1 / A1 + (1 - EPS) / (EPS * A2);
  const tb = Math.pow(tc ** 4 + Q * R / SIGMA, 0.25);
  const cs = th.comps!;
  assert.ok(Math.abs(cs[1].mean - (tc - KELVIN)) < 0.5, `case ${cs[1].mean} against ${tc - KELVIN}`);
  assert.ok(Math.abs(cs[0].mean - (tb - KELVIN)) < 0.02 * (tb - tc) + 0.5, `block ${cs[0].mean} against ${tb - KELVIN}`);
  // all the heat leaves through the one study item
  assert.equal(th.flows.length, 1);
  assert.ok(Math.abs(th.flows[0].out - Q) < 0.02 * Q, `out ${th.flows[0].out}`);
  assert.ok(Math.abs(th.exchanges![0].heat - Q) < 0.02 * Q, `exchange ${th.exchanges![0].heat}`);
});
