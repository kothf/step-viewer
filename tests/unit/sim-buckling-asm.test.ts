// Buckling of an assembly (QA round 2026-12-23, F3): a column made of two bodies bonded end to end buckles at Euler's
// load of the whole column, as one body does, and two materials give the load of a stepped column.
import { test } from "node:test";
import assert from "node:assert/strict";
import { studyProblem, runBuckling, type RunInput } from "../../src/sim/run";
import { newStudy } from "../../src/sim/types";

function rectFace(axis: number, at: number, lo: number[], hi: number[], out: boolean): number[] {
  const a1 = (axis + 1) % 3, a2 = (axis + 2) % 3;
  const P = (u: number, v: number) => { const p = [0, 0, 0]; p[axis] = at; p[a1] = u; p[a2] = v; return p; };
  const A = P(lo[a1], lo[a2]), B = P(hi[a1], lo[a2]), C = P(hi[a1], hi[a2]), D = P(lo[a1], hi[a2]);
  return out ? [...A, ...B, ...C, ...A, ...C, ...D] : [...A, ...C, ...B, ...A, ...D, ...C];
}
function box(lo: number[], hi: number[], tag = "") {
  const tris: number[] = [], face: number[] = [], names: string[] = [];
  for (let a = 0; a < 3; a++) for (const end of [0, 1]) {
    const t = rectFace(a, end ? hi[a] : lo[a], lo, hi, !!end);
    names.push(tag + "xyz"[a] + end);
    tris.push(...t);
    for (let k = 0; k < t.length / 9; k++) face.push(names.length - 1);
  }
  return { tris: Float64Array.from(tris), face: Int32Array.from(face), names, lo, hi };
}

const L = 200, S = 10, J = 100, E = 210000;
const I = S ** 4 / 12;
const steel = { name: "Steel", E, nu: 0.3, rho: 7.85e-9 }, alu = { name: "Aluminium", E: 70000, nu: 0.33, rho: 2.7e-9 };

function column(top: typeof steel) {
  const body = box([0, -S / 2, -S / 2], [L, S / 2, S / 2]);
  const regions = [{ tris: box([0, -S / 2, -S / 2], [J, S / 2, S / 2]).tris, mat: steel }, { tris: box([J, -S / 2, -S / 2], [L, S / 2, S / 2]).tris, mat: top }];
  const st = newStudy([], "buckling");
  st.supports.push({ id: "s1", type: "fixed", faces: [{ name: "x0" }] });
  st.loads.push({ id: "l1", type: "force", faces: [{ name: "x1" }], comp: [{ v: -1000 }, { v: 0 }, { v: 0 }] });
  const inp: RunInput = { body, mat: steel, regions, asm: { gap: 0.1 }, problem: studyProblem(st, body), passes: 3, energyTol: 0, buckling: { count: 2 }, pos: new Float32Array(3), nrm: new Float32Array(3) };
  return [...runBuckling(inp)].at(-1)!;
}

test("a column of two bonded steel halves buckles at Euler's load of the whole column", () => {
  const euler = Math.PI ** 2 * E * I / (4 * L * L);
  const r = column(steel);
  const f = r.modes![0].factor!;
  console.log(`two steel halves: factor ${f.toFixed(3)}, Euler ${(euler / 1000).toFixed(3)}`);
  assert.ok(Math.abs(f - euler / 1000) / (euler / 1000) < 0.03, `factor ${f}`);
});

test("steel below, aluminium above: the stepped column's load (exact stepped cantilever)", () => {
  // fixed-free column, EI1 on 0..J, EI2 on J..L: the exact critical load solves
  // tan(k1 J) tan(k2 (L − J)) = k2 / k1  with k_i = sqrt(P / EI_i)
  const EI1 = E * I, EI2 = alu.E * I;
  const g = (P: number) => { const k1 = Math.sqrt(P / EI1), k2 = Math.sqrt(P / EI2); return Math.tan(k1 * J) * Math.tan(k2 * (L - J)) - k2 / k1; };
  let a = 1, b = Math.PI ** 2 * EI1 / (4 * L * L); // between the all-aluminium and all-steel loads, below any pole
  for (let i = 0; i < 200; i++) { const m = (a + b) / 2; if (g(a) * g(m) <= 0) b = m; else a = m; }
  const exact = (a + b) / 2;
  const r = column(alu);
  const f = r.modes![0].factor!;
  console.log(`steel + aluminium: factor ${f.toFixed(3)}, exact ${(exact / 1000).toFixed(3)}`);
  assert.ok(Math.abs(f - exact / 1000) / (exact / 1000) < 0.03, `factor ${f} vs ${exact / 1000}`);
});
