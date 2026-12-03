// Structural analysis of 3D printed parts (FRS-structural 8.4, AT-PRT-1..3): a solid skin around a sparse core,
// against the transformed section of beam theory, the solid part at 100 % infill and the skin's volume.
import { test } from "node:test";
import assert from "node:assert/strict";
import { studyProblem, runStatic } from "../../src/sim/run";
import { newStudy } from "../../src/sim/types";
import { cleanPrint, coreStiffness, printField, bedGuess, wallThickness, PRINT_DEFAULTS } from "../../src/sim/print";

function rectFace(axis: number, at: number, lo: number[], hi: number[], out: boolean): number[] {
  const a1 = (axis + 1) % 3, a2 = (axis + 2) % 3;
  const P = (u: number, v: number) => { const p = [0, 0, 0]; p[axis] = at; p[a1] = u; p[a2] = v; return p; };
  const A = P(lo[a1], lo[a2]), B = P(hi[a1], lo[a2]), C = P(hi[a1], hi[a2]), D = P(lo[a1], hi[a2]);
  return out ? [...A, ...B, ...C, ...A, ...C, ...D] : [...A, ...C, ...B, ...A, ...D, ...C];
}
function boxBody(hi: number[]) {
  const lo = [0, 0, 0], tris: number[] = [], face: number[] = [], names: string[] = [];
  for (let a = 0; a < 3; a++) for (const end of [0, 1]) {
    const t = rectFace(a, end ? hi[a] : lo[a], lo, hi, !!end);
    names.push("xyz"[a] + end);
    tris.push(...t);
    for (let k = 0; k < t.length / 9; k++) face.push(names.length - 1);
  }
  return { tris: Float64Array.from(tris), face: Int32Array.from(face), names, lo, hi };
}

const L = 120, B = 20, T = 10, E = 2200, nu = 0.35, F = 10;
const beam = boxBody([L, B, T]);
// a 1 mm skin all round: 2 perimeters of 0.5 mm, 1 mm top and bottom, printed lying flat (up = +Z)
const settings = (infill: number) => cleanPrint({ ...PRINT_DEFAULTS, infill, perimeters: 2, width: 0.5, top: 1, bottom: 1, up: [0, 0, 1] });
const tip = new Float32Array([L, B / 2, T / 2]), tipN = new Float32Array([1, 0, 0]);
function cantilever(print?: ReturnType<typeof settings>, passes = 3) {
  const st = newStudy([]);
  st.supports.push({ id: "s1", type: "fixed", faces: [{ name: "x0" }] });
  st.loads.push({ id: "l1", type: "force", faces: [{ name: "x1" }], comp: [{ v: 0 }, { v: 0 }, { v: -F }] });
  return [...runStatic({ body: beam, mat: { name: "PLA", E, nu, rho: 1.24e-9 }, problem: studyProblem(st, beam), passes, energyTol: 0, pos: tip, nrm: tipN, ...(print ? { print } : {}) })];
}

test("AT-PRT-2: at 100 % infill a print is the solid part", () => {
  const solid = cantilever(undefined, 2).at(-1)!, full = cantilever(settings(100), 2).at(-1)!;
  assert.ok(Math.abs(full.energy / solid.energy - 1) < 1e-9, `${full.energy} against ${solid.energy}`);
  assert.ok(full.print && Math.abs(full.print.skin + full.print.core - L * B * T) < 1e-6 * L * B * T);
});

test("AT-PRT-1: a printed cantilever bends as its transformed section says", () => {
  const s = settings(20), k = coreStiffness(s);
  assert.ok(k > 0.04 && k < 0.08, `k ${k}`);
  const solid = cantilever().at(-1)!, printed = cantilever(s).at(-1)!;
  // bending EI of the outer section less the core, plus the core at k; shear in the side walls and the core
  const I = (b: number, t: number) => (b * t ** 3) / 12, G = E / (2 * (1 + nu));
  const Ic = I(B - 2, T - 2), Io = I(B, T);
  const bend = (EI: number) => (F * L ** 3) / (3 * EI), shear = (GA: number) => (F * L) / GA;
  const solidD = bend(E * Io) + shear((5 / 6) * G * B * T);
  const printD = bend(E * (Io - Ic + k * Ic)) + shear(G * (2 * 1 * T + k * (B - 2) * (T - 2)));
  const ratio = Math.abs(printed.maxU / solid.maxU), want = printD / solidD;
  assert.ok(Math.abs(ratio / want - 1) < 0.03, `printed/solid ${ratio.toFixed(4)} against ${want.toFixed(4)}`);
  // the skin carries the bending; the core's stress is its share
  assert.ok(printed.print!.skinVm > 5 * printed.print!.coreVm, `skin ${printed.print!.skinVm} core ${printed.print!.coreVm}`);
});

test("AT-PRT-3: the skin of a printed cube is the box less its core box", () => {
  const cube = boxBody([40, 40, 40]), s = cleanPrint({ ...PRINT_DEFAULTS, infill: 20, perimeters: 2, width: 0.45, top: 0.8, bottom: 0.6 });
  const W = wallThickness(s), want = 40 ** 3 - (40 - 2 * W) ** 2 * (40 - s.top - s.bottom);
  const st = newStudy([]);
  st.supports.push({ id: "s1", type: "fixed", faces: [{ name: "z0" }] });
  st.loads.push({ id: "l1", type: "force", faces: [{ name: "z1" }], comp: [{ v: 0 }, { v: 0 }, { v: -100 }] });
  const r = [...runStatic({ body: cube, mat: { name: "PLA", E, nu, rho: 1.24e-9 }, problem: studyProblem(st, cube), passes: 1, energyTol: 0, pos: tip, nrm: tipN, print: s })].at(-1)!;
  assert.ok(Math.abs(r.print!.skin / want - 1) < 0.01, `skin ${r.print!.skin} against ${want}`);
  assert.ok(Math.abs((r.print!.skin + r.print!.core) / 40 ** 3 - 1) < 1e-6);
});

test("skin test: walls, top and bottom by their own thickness", () => {
  const cube = boxBody([40, 40, 40]), f = printField(cube.tris, cleanPrint({ ...PRINT_DEFAULTS, perimeters: 2, width: 0.5, top: 3, bottom: 1 }));
  assert.equal(f.skin(20, 20, 20), false);
  assert.equal(f.skin(0.9, 20, 20), true);
  assert.equal(f.skin(1.1, 20, 20), false);
  assert.equal(f.skin(20, 20, 37.2), true); // under the top: 3 mm
  assert.equal(f.skin(20, 20, 36.8), false);
  assert.equal(f.skin(20, 20, 0.9), true); // over the bottom: 1 mm
  assert.equal(f.skin(20, 20, 1.2), false);
  assert.equal(f.maybeSkin([10, 10, 10], [30, 30, 30]), false);
  assert.equal(f.maybeSkin([0.5, 10, 10], [5, 30, 30]), true);
  // the bed: the largest flat face (a long bar lies on its broad side)
  assert.deepEqual(bedGuess(beam.tris, beam.face, beam.names).up.map(v => Math.round(v) + 0), [0, 0, 1]);
});

test("AT-PRT-1: turned off the grid's axes (cells cut by the skin's edge and the surface), the same beam bends the same", () => {
  const th = (25 * Math.PI) / 180, c = Math.cos(th), s = Math.sin(th);
  const rot = (x: number, y: number, z: number) => [x, y * c - z * s, y * s + z * c];
  const t = beam.tris.slice();
  for (let i = 0; i < t.length; i += 3) { const r = rot(t[i], t[i + 1], t[i + 2]); t[i] = r[0]; t[i + 1] = r[1]; t[i + 2] = r[2]; }
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < t.length; i++) { lo[i % 3] = Math.min(lo[i % 3], t[i]); hi[i % 3] = Math.max(hi[i % 3], t[i]); }
  const body = { ...beam, tris: t, lo, hi };
  const down = rot(0, 0, -F), up = rot(0, 0, 1) as [number, number, number];
  const run = (print?: ReturnType<typeof settings>) => {
    const st = newStudy([]);
    st.supports.push({ id: "s1", type: "fixed", faces: [{ name: "x0" }] });
    st.loads.push({ id: "l1", type: "force", faces: [{ name: "x1" }], comp: down.map(v => ({ v })) });
    return [...runStatic({ body, mat: { name: "PLA", E, nu, rho: 1.24e-9 }, problem: studyProblem(st, body), passes: 3, energyTol: 0, pos: new Float32Array(rot(L, B / 2, T / 2)), nrm: tipN, ...(print ? { print: { ...print, up } } : {}) })].at(-1)!;
  };
  const k = coreStiffness(settings(20)), I = (b: number, h: number) => (b * h ** 3) / 12, G = E / (2 * (1 + nu));
  const Ic = I(B - 2, T - 2), Io = I(B, T);
  const want = ((F * L ** 3) / (3 * E * (Io - Ic + k * Ic)) + (F * L) / (G * (2 * T + k * (B - 2) * (T - 2)))) / ((F * L ** 3) / (3 * E * Io) + (F * L) / ((5 / 6) * G * B * T));
  const ratio = run(settings(20)).maxU / run().maxU;
  assert.ok(Math.abs(ratio / want - 1) < 0.04, `printed/solid ${ratio.toFixed(4)} against ${want.toFixed(4)}`);
});

test("FR-PRT-011: what fails first, and the printed mass", async () => {
  const { printCheck, bedFace } = await import("../../src/sim/print");
  const s = settings(20), mat = { density: 1.24, sy: 50.8, sz: 37.6 };
  // stress across the layers near the bond strength: the layers govern
  const c = printCheck({ skin: 1000, core: 3000, skinVm: 20, coreVm: 0.5, bond: 30 }, s, mat);
  assert.equal(c.governs, "bond");
  assert.ok(Math.abs(c.bond! - 37.6 / 30) < 1e-12 && Math.abs(c.skin! - 50.8 / 20) < 1e-12);
  assert.ok(Math.abs(c.mass - 1.24e-6 * (1000 + 0.2 * 3000)) < 1e-15);
  assert.equal(c.bondEstimate, false);
  // no bond strength: half the yield, said to be an estimate
  assert.equal(printCheck({ skin: 1, core: 1, skinVm: 1, coreVm: 0, bond: 1 }, s, { density: 1, sy: 40 }).bondEstimate, true);
  assert.deepEqual(bedFace([{ type: "plane", area: 4, normal: [0, 0, 1] }, { type: "plane", area: 4, normal: [0, 0, -1] }, { type: "cylinder", area: 9 }])!, { up: [0, 0, 1], face: 1 });
});

test("a thick skin, a cell or less deep, stays stiff at high degrees (source points spread enough)", () => {
  // walls and top/bottom 3 mm: the cells near the surface are about twice the skin deep, so their source points come
  // from a shallow octree; with one level they held only 4 places a direction and degree-5 cells had strains that vanished at all
  // of them, which made the matrix indefinite (the energy fell and went negative in the local passes)
  const thick = cleanPrint({ ...PRINT_DEFAULTS, infill: 20, perimeters: 6, width: 0.5, top: 3, bottom: 3, up: [0, 0, 1] });
  const r = cantilever(thick, 5);
  for (let i = 0; i < r.length; i++) {
    assert.ok(r[i].energy > 0, `pass ${i + 1}: energy ${r[i].energy}`);
    if (i) assert.ok(r[i].energy >= r[i - 1].energy * (1 - 1e-6), `pass ${i + 1}: energy ${r[i].energy} after ${r[i - 1].energy}`);
  }
});
