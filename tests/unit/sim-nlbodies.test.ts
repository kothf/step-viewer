// Nonlinear studies of parts with several bodies and of bonded assemblies (program item 11c): each body
// yields at its own stress, a bonded joint carries the large-deflection stress across, and what cannot
// be done yet is refused by name.
import { test } from "node:test";
import assert from "node:assert/strict";
import { studyProblem, runStatic, type RunInput } from "../../src/sim/run";
import { newStudy } from "../../src/sim/types";

function rectFace(axis: number, at: number, lo: number[], hi: number[], out: boolean): number[] {
  const a1 = (axis + 1) % 3, a2 = (axis + 2) % 3;
  const P = (u: number, v: number) => { const p = [0, 0, 0]; p[axis] = at; p[a1] = u; p[a2] = v; return p; };
  const A = P(lo[a1], lo[a2]), B = P(hi[a1], lo[a2]), C = P(hi[a1], hi[a2]), D = P(lo[a1], hi[a2]);
  return out ? [...A, ...B, ...C, ...A, ...C, ...D] : [...A, ...C, ...B, ...A, ...D, ...C];
}
function box(lo: number[], hi: number[]) {
  const tris: number[] = [], face: number[] = [], names: string[] = [];
  for (let a = 0; a < 3; a++) for (const end of [0, 1]) {
    const t = rectFace(a, end ? hi[a] : lo[a], lo, hi, !!end);
    names.push("xyz"[a] + end);
    tris.push(...t);
    for (let k = 0; k < t.length / 9; k++) face.push(names.length - 1);
  }
  return { tris: Float64Array.from(tris), face: Int32Array.from(face), names, lo, hi };
}

const E = 210000, nu = 0.3;
const soft = { name: "S235", E, nu, rho: 7.85e-9, sy: 250 }, hard = { name: "S420", E, nu, rho: 7.85e-9, sy: 400 };

test("a bar of two steels pulled past the lower yield: only the softer half flows", () => {
  const L = 100, S = 10, J = 50, sig = 300, et = 2100;
  const body = box([0, 0, 0], [L, S, S]);
  const regions = [{ tris: box([0, 0, 0], [J, S, S]).tris, mat: soft }, { tris: box([J, 0, 0], [L, S, S]).tris, mat: hard }];
  const st = newStudy([]);
  st.settings.plastic = true; st.settings.tangent = et;
  st.supports.push({ id: "s1", type: "sliding", faces: [{ name: "x0" }] }, { id: "s2", type: "sliding", faces: [{ name: "y0" }] }, { id: "s3", type: "sliding", faces: [{ name: "z0" }] });
  st.loads.push({ id: "l1", type: "force", faces: [{ name: "x1" }], comp: [{ v: sig * S * S }, { v: 0 }, { v: 0 }] });
  const pos = new Float32Array([L, S / 2, S / 2]), nrm = new Float32Array([1, 0, 0]);
  const inp: RunInput = { body, mat: soft, regions, problem: studyProblem(st, body), passes: 1, energyTol: 0, pos, nrm };
  const r = [...runStatic(inp)].at(-1)!;
  const hp = E * et / (E - et);
  const ref = J * (sig / E + (sig - soft.sy) / hp) + (L - J) * sig / E;
  console.log(`two steels u ${r.u[0].toFixed(4)} ref ${ref.toFixed(4)}`, r.plastic);
  // the plastic half cannot narrow freely where it meets the elastic one (plastic flow keeps its volume), so
  // about half a bar width beside the joint flows less: the same 0.11 mm short at L 100 and L 300
  assert.ok(r.u[0] < ref && ref - r.u[0] < S * (sig - soft.sy) / hp, `end ${r.u[0]} vs ${ref}`);
  // and far from a bar whose halves both flow
  const both = L * (sig / E + (sig - soft.sy) / hp);
  assert.ok(r.u[0] < 0.6 * both, `end ${r.u[0]} vs both flowing ${both}`);
  // about half the volume has flowed
  assert.ok(r.plastic && r.plastic.yielded > 0.35 && r.plastic.yielded < 0.65, `yielded ${r.plastic?.yielded}`);
});

test("a body with no yield strength is refused with plasticity", () => {
  const body = box([0, 0, 0], [20, 10, 10]);
  const regions = [{ tris: box([0, 0, 0], [10, 10, 10]).tris, mat: soft }, { tris: box([10, 0, 0], [20, 10, 10]).tris, mat: { ...hard, sy: undefined } }];
  const st = newStudy([]);
  st.settings.plastic = true;
  st.supports.push({ id: "s1", type: "fixed", faces: [{ name: "x0" }] });
  st.loads.push({ id: "l1", type: "force", faces: [{ name: "x1" }], comp: [{ v: 1000 }, { v: 0 }, { v: 0 }] });
  const inp: RunInput = { body, mat: soft, regions, problem: studyProblem(st, body), passes: 1, energyTol: 0, pos: new Float32Array(3), nrm: new Float32Array(3) };
  assert.throws(() => [...runStatic(inp)], /E-SIM-NOYIELD/);
});

// cantilever of two bonded halves (an assembly) under a tip load large enough to bend it well past small
// deflection: the tip moves as in one body
test("a bonded two-body cantilever bends as far as one body under large deflection", () => {
  const L = 100, B = 10, T = 4, P = 1000;
  const body = box([0, 0, 0], [L, B, T]);
  const run = (regions?: { tris: Float64Array; mat: typeof soft }[]) => {
    const st = newStudy([]);
    st.settings.large = true;
    st.supports.push({ id: "s1", type: "fixed", faces: [{ name: "x0" }] });
    st.loads.push({ id: "l1", type: "force", faces: [{ name: "x1" }], comp: [{ v: 0 }, { v: 0 }, { v: -P }] });
    const inp: RunInput = { body, mat: soft, regions, problem: studyProblem(st, body), passes: 2, energyTol: 0,
      pos: new Float32Array([L, B / 2, T / 2]), nrm: new Float32Array([1, 0, 0]), ...(regions ? { asm: { gap: 0.1 } } : {}) };
    return [...runStatic(inp)].at(-1)!;
  };
  const one = run();
  const two = run([{ tris: box([0, 0, 0], [L / 2, B, T]).tris, mat: soft }, { tris: box([L / 2, 0, 0], [L, B, T]).tris, mat: { ...soft, name: "Other" } }]);
  const small = P * L ** 3 / (3 * E * B * T ** 3 / 12);
  console.log(`tip one ${one.u[2].toFixed(3)} two ${two.u[2].toFixed(3)} small-deflection ${-small.toFixed(3)}`, one.large, two.large);
  assert.equal(two.large?.reached, 1);
  // well into large deflection: the tip falls short of the linear answer
  assert.ok(-one.u[2] < 0.97 * small, `one ${one.u[2]} vs linear ${small}`);
  assert.ok(Math.abs(two.u[2] / one.u[2] - 1) < 0.02, `two ${two.u[2]} vs one ${one.u[2]}`);
  assert.ok(Math.abs(two.u[0] / one.u[0] - 1) < 0.05, `pull-in two ${two.u[0]} vs one ${one.u[0]}`);
});

test("rigid bodies and sliding joints are refused in a nonlinear study", () => {
  const body = box([0, 0, 0], [20, 10, 10]);
  const base = (extra: Partial<RunInput>, rigid = false) => {
    const st = newStudy([]);
    st.settings.large = true;
    st.supports.push({ id: "s1", type: "fixed", faces: [{ name: "x0" }] });
    st.loads.push({ id: "l1", type: "force", faces: [{ name: "x1" }], comp: [{ v: 1000 }, { v: 0 }, { v: 0 }] });
    return { body, mat: soft, problem: studyProblem(st, body), passes: 1, energyTol: 0, pos: new Float32Array(3), nrm: new Float32Array(3),
      regions: [{ tris: box([0, 0, 0], [10, 10, 10]).tris, mat: soft }, { tris: box([10, 0, 0], [20, 10, 10]).tris, mat: soft, ...(rigid ? { rigid: true } : {}) }], ...extra } as RunInput;
  };
  assert.throws(() => [...runStatic(base({ asm: { gap: 0.1 } }, true))], /E-SIM-NLRIGID/);
  assert.throws(() => [...runStatic(base({ asm: { gap: 0.1, links: [{ a: 0, b: 1, type: "sliding" }] } }))], /E-SIM-NLLINKS/);
});
