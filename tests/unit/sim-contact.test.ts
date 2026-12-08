// Separating contact between parts (FRS-verification V2, AT-NC-1..3): faces that touch carry pressure only,
// open where they are pulled apart, and a starting gap carries nothing until it has closed. References:
// bonded stacks, the closed form, and CalculiX (bench/contactref.py, docs/verification-manual.md VM-S30 on).
import { test } from "node:test";
import assert from "node:assert/strict";
import { studyProblem, runStatic, type RunInput } from "../../src/sim/run";
import { newStudy, type Study } from "../../src/sim/types";

const STEEL = { name: "Steel", E: 210000, nu: 0.3 };

function rectFace(axis: number, at: number, lo: number[], hi: number[], out: boolean): number[] {
  const a1 = (axis + 1) % 3, a2 = (axis + 2) % 3;
  const P = (u: number, v: number) => { const p = [0, 0, 0]; p[axis] = at; p[a1] = u; p[a2] = v; return p; };
  const A = P(lo[a1], lo[a2]), B = P(hi[a1], lo[a2]), C = P(hi[a1], hi[a2]), D = P(lo[a1], hi[a2]);
  return out ? [...A, ...B, ...C, ...A, ...C, ...D] : [...A, ...C, ...B, ...A, ...D, ...C];
}
function boxes(list: { id: string; lo: number[]; hi: number[] }[]) {
  const tris: number[] = [], face: number[] = [], names: string[] = [], parts: Float64Array[] = [];
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const b of list) {
    const own: number[] = [];
    for (let a = 0; a < 3; a++) for (const end of [0, 1]) {
      const t = rectFace(a, end ? b.hi[a] : b.lo[a], b.lo, b.hi, !!end);
      names.push(`${b.id}@${"xyz"[a]}${end}`);
      own.push(...t);
      for (let k = 0; k < t.length / 9; k++) face.push(names.length - 1);
    }
    tris.push(...own);
    parts.push(Float64Array.from(own));
    for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], b.lo[a]); hi[a] = Math.max(hi[a], b.hi[a]); }
  }
  return { body: { tris: Float64Array.from(tris), face: Int32Array.from(face), names, lo, hi }, parts };
}

function solve(top: number, set: (st: Study) => void, type: "contact" | "bonded" = "contact", passes = 2) {
  const m = boxes([{ id: "a", lo: [0, 0, 0], hi: [40, 40, 20] }, { id: "b", lo: [0, 0, top], hi: [40, 40, top + 20] }]);
  const st = newStudy([]);
  set(st);
  const inp: RunInput = {
    body: m.body, mat: STEEL, regions: m.parts.map(tris => ({ tris, mat: STEEL })),
    asm: { gap: 0.1, links: type === "contact" ? [{ a: 0, b: 1, type: "contact" }] : [] }, problem: studyProblem(st, m.body), passes, energyTol: 0,
    pos: Float32Array.from([20, 20, top + 20]), nrm: Float32Array.from([0, 0, 1]),
  };
  return [...runStatic(inp)].at(-1)!;
}
const sideways = (st: Study) => st.supports.push({ id: "s1", type: "fixed", faces: [{ name: "a@z0" }] },
  { id: "s2", type: "dirs", faces: [{ name: "b@x0" }], dirs: [true, false, false] }, { id: "s3", type: "dirs", faces: [{ name: "b@y0" }], dirs: [false, true, false] });

test("AT-NC-1: a pressed stack carries its load over the whole face, with the bonded stack's top displacement", () => {
  const press = (st: Study) => { sideways(st); st.loads.push({ id: "l1", type: "force", faces: [{ name: "b@z1" }], comp: [{ v: 0 }, { v: 0 }, { v: -10000 }] }); };
  const r = solve(20, press), c = r.contacts![0];
  assert.equal(r.contactSettled, true);
  assert.ok(Math.abs(c.closed! - 1600) < 1, `closed ${c.closed}`);
  assert.ok(Math.abs(r.reactions[0].force[2] - 10000) < 10, `reaction ${r.reactions[0].force[2]}`);
  // CalculiX with contact: −0.0011465 mm at the top's middle (C3D10, 2.5 mm)
  assert.ok(Math.abs(r.u[2] / -0.0011465 - 1) < 0.01, `top ${r.u[2]}`);
});

test("AT-NC-2: a stack pulled apart opens and passes no force", () => {
  const pull = (st: Study) => {
    st.supports.push({ id: "s1", type: "fixed", faces: [{ name: "a@z0" }] }, { id: "s2", type: "elastic", faces: [{ name: "b@z1" }], kn: 1, kt: 1 });
    st.loads.push({ id: "l1", type: "force", faces: [{ name: "b@z1" }], comp: [{ v: 0 }, { v: 0 }, { v: 1000 }] });
  };
  const r = solve(20, pull), c = r.contacts![0];
  assert.equal(r.contactSettled, true);
  assert.ok(Math.abs(r.reactions[0].force[2]) < 1, `force through the contact ${r.reactions[0].force[2]}`);
  assert.ok((c.closed ?? 0) < 1 && (c.opening ?? 0) > 0, `closed ${c.closed}, opening ${c.opening}`);
});

test("AT-NC-2: pulled apart with nothing else holding the upper part = E-SIM-APART", () => {
  const pull = (st: Study) => {
    sideways(st);
    st.loads.push({ id: "l1", type: "force", faces: [{ name: "b@z1" }], comp: [{ v: 0 }, { v: 0 }, { v: 1000 }] });
  };
  assert.throws(() => solve(20, pull), /E-SIM-APART/);
});

test("AT-NC-3: a 0.05 mm gap carries nothing until it closes, then the force of CalculiX", () => {
  const push = (d: number) => (st: Study) => {
    sideways(st);
    st.supports.push({ id: "s4", type: "disp", faces: [{ name: "b@z1" }], dirs: [false, false, true], disp: [0, 0, d] });
  };
  const open = solve(20.05, push(-0.03)), c0 = open.contacts![0];
  assert.ok(Math.abs(open.reactions[0].force[2]) < 1, `force before closing ${open.reactions[0].force[2]}`);
  assert.ok((c0.closed ?? 0) < 1 && Math.abs(c0.gap0! - 0.05) < 1e-4, `closed ${c0.closed}, gap ${c0.gap0}`);
  // closed: CalculiX 432,271 N for 0.1 mm down
  const shut = solve(20.05, push(-0.1));
  assert.ok(Math.abs(shut.reactions[0].force[2] / 432271 - 1) < 0.01, `force ${shut.reactions[0].force[2]}`);
});
