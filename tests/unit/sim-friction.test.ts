// Friction on separating contact (FRS-verification V3, AT-FC-1, -2, -4): a pressed stack with a side load
// stays stuck while the side load is under μN, slips past it and then carries μN; μ = 0 is frictionless.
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

function solve(set: (st: Study) => void, link: { type: "contact" | "bonded"; mu?: number } | null, passes = 2, at?: { pos: number[]; nrm: number[] }) {
  const m = boxes([{ id: "a", lo: [0, 0, 0], hi: [40, 40, 20] }, { id: "b", lo: [0, 0, 20], hi: [40, 40, 40] }]);
  const st = newStudy([]);
  set(st);
  const inp: RunInput = {
    body: m.body, mat: STEEL, regions: m.parts.map(tris => ({ tris, mat: STEEL })),
    asm: { gap: 0.1, links: link && link.type === "contact" ? [{ a: 0, b: 1, type: "contact", mu: link.mu }] : [] },
    problem: studyProblem(st, m.body), passes, energyTol: 0,
    pos: Float32Array.from(at?.pos ?? [0, 20, 30]), nrm: Float32Array.from(at?.nrm ?? [-1, 0, 0]),
  };
  return [...runStatic(inp)].at(-1)!;
}
// a held at its floor; b pressed down with N and pushed along +X with T; b kept from turning sideways by a soft
// spring on its far face (kt only matters along X: it takes what the contact does not)
const load = (N: number, T: number, spring = 0) => (st: Study) => {
  st.supports.push({ id: "s1", type: "fixed", faces: [{ name: "a@z0" }] },
    { id: "s3", type: "dirs", faces: [{ name: "b@y0" }], dirs: [false, true, false] });
  if (spring) st.supports.push({ id: "s2", type: "elastic", faces: [{ name: "b@x1" }], kn: spring, kt: 1e-6 });
  st.loads.push({ id: "l1", type: "force", faces: [{ name: "b@z1" }], comp: [{ v: 0 }, { v: 0 }, { v: -N }] },
    { id: "l2", type: "force", faces: [{ name: "b@x0" }], comp: [{ v: T }, { v: 0 }, { v: 0 }] });
};

test("AT-FC-1: a side load under μN sticks: same as the bonded stack, nothing slips", () => {
  const r = solve(load(10000, 1000), { type: "contact", mu: 0.2 });
  const b = solve(load(10000, 1000), { type: "bonded" });
  const c = r.contacts![0];
  assert.equal(r.contactSettled, true);
  assert.ok((c.slip ?? 0) < 1, `slip ${c.slip}`);
  assert.ok(Math.abs(r.u[0] / b.u[0] - 1) < 0.01, `u ${r.u[0]} bonded ${b.u[0]}`);
});

test("AT-FC-2: past μN the stack slips and the contact carries μN, the spring the rest", () => {
  const r = solve(load(10000, 3000, 50), { type: "contact", mu: 0.2 });
  const c = r.contacts![0];
  assert.equal(r.contactSettled, true);
  assert.ok((c.slip ?? 0) > 1500, `slip ${c.slip} stick ${c.stick}`);
  const fx = Math.abs(c.force![0]);
  assert.ok(Math.abs(fx / 2000 - 1) < 0.02, `tangential ${fx}`);
});

test("AT-FC-4: μ 0 gives the frictionless answer", () => {
  const r0 = solve(load(10000, 1000, 50), { type: "contact", mu: 0 });
  const rf = solve(load(10000, 1000, 50), { type: "contact" });
  assert.ok(Math.abs(r0.u[0] - rf.u[0]) <= 1e-9 * Math.abs(rf.u[0]) + 1e-15, `${r0.u[0]} ${rf.u[0]}`);
});

test("E-SIM-FRICTION for a μ out of range", () => {
  assert.throws(() => solve(load(10000, 1000), { type: "contact", mu: -0.1 }), /E-SIM-FRICTION/);
});

test("contact state on the plot: slipping where the stack slips, none away from the joint", () => {
  // a point in the middle of the joint (on b's floor, looking down) and one on b's far side
  const at = { pos: [20, 20, 20, 20, 20, 40], nrm: [0, 0, -1, 0, 0, 1] };
  const slip = solve(load(10000, 3000, 50), { type: "contact", mu: 0.2 }, 2, at);
  assert.equal(slip.cstate![0], 2);
  assert.ok(Number.isNaN(slip.cstate![1]));
  const stick = solve(load(10000, 1000), { type: "contact", mu: 0.2 }, 2, at);
  assert.equal(stick.cstate![0], 1);
});

test("a block on a bent one settles: slip spreads from the most loaded places, no E-SIM-SLIDING", () => {
  // a held only at its x1 end (a cantilever bending under the shear), b pressed down and pushed back along −X
  const set = (st: Study) => {
    st.supports.push({ id: "s1", type: "fixed", faces: [{ name: "a@x1" }] });
    st.loads.push({ id: "l1", type: "force", faces: [{ name: "b@z1" }], comp: [{ v: 0 }, { v: 0 }, { v: -1000 }] },
      { id: "l2", type: "force", faces: [{ name: "b@x1" }], comp: [{ v: -100 }, { v: 0 }, { v: 0 }] });
  };
  const r = solve(set, { type: "contact", mu: 0.2 });
  const c = r.contacts![0];
  assert.equal(r.contactSettled, true);
  assert.ok((c.stick ?? 0) > 0, `stick ${c.stick} slip ${c.slip}`);
});
