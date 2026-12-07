// Thin walls in modal studies: a modal study may now run degree 2 to 6 (MODAL_PASSES 5) and stops once the
// frequencies settle.
import { test } from "node:test";
import assert from "node:assert/strict";

const L = 100, B = 20, T = 1, E = 70000, rho = 2.7e-9;
const lo = [0, -B / 2, -T / 2], hi = [L, B / 2, T / 2];
const beam = (k: number) => (k * k / (2 * Math.PI)) * Math.sqrt((E * T * T / 12) / (rho * L ** 4));

function rectFace(axis: number, at: number, out: boolean): number[] {
  const a1 = (axis + 1) % 3, a2 = (axis + 2) % 3;
  const P = (u: number, v: number) => { const p = [0, 0, 0]; p[axis] = at; p[a1] = u; p[a2] = v; return p; };
  const A = P(lo[a1], lo[a2]), Bq = P(hi[a1], lo[a2]), C = P(hi[a1], hi[a2]), D = P(lo[a1], hi[a2]);
  return out ? [...A, ...Bq, ...C, ...A, ...C, ...D] : [...A, ...C, ...Bq, ...A, ...D, ...C];
}

// The case itself: a closed box of 1 mm walls held on its floor. The walls cross cells of about 5 mm off their
// middles, so degree 4 reads the lowest panel mode some 40 % high (docs: big test, electronics case 1690 Hz at degree 4, 1043 Hz at degree 6). Still about 1.5 × high at degree 6: cells far thicker than a wall are a
// known limit, shown as a warning in the results.
test("thin-walled box: the passes go on past degree 4 while the frequencies still fall", async () => {
  const { runModal, studyProblem } = await import("../../src/sim/run");
  const { newStudy } = await import("../../src/sim/types");
  const O = [70, 55, 45], W = 1;
  const tris: number[] = [], face: number[] = [], names: string[] = [];
  const box = (blo: number[], bhi: number[], out: boolean, tag: string) => {
    for (let a = 0; a < 3; a++) for (const end of [0, 1]) {
      const a1 = (a + 1) % 3, a2 = (a + 2) % 3, at = end ? bhi[a] : blo[a];
      const P = (u: number, v: number) => { const q = [0, 0, 0]; q[a] = at; q[a1] = u; q[a2] = v; return q; };
      const A = P(blo[a1], blo[a2]), Bq = P(bhi[a1], blo[a2]), C = P(bhi[a1], bhi[a2]), D = P(blo[a1], bhi[a2]);
      const t = (end ? out : !out) ? [...A, ...Bq, ...C, ...A, ...C, ...D] : [...A, ...C, ...Bq, ...A, ...D, ...C];
      names.push(tag + "xyz"[a] + end);
      tris.push(...t);
      for (let k = 0; k < 2; k++) face.push(names.length - 1);
    }
  };
  box([0, 0, 0], O, true, "o");
  box([W, W, W], O.map(v => v - W), false, "i");
  const body = { tris: Float64Array.from(tris), face: Int32Array.from(face), names, lo: [0, 0, 0], hi: O };
  const st = newStudy([], "modal");
  st.supports.push({ id: "s1", type: "fixed", faces: [{ name: "oz0" }] });
  const pos = new Float32Array([O[0] / 2, O[1] / 2, O[2]]), nrm = new Float32Array([0, 0, 1]);
  const passes = [...runModal({ body, mat: { name: "Al", E, nu: 0.33, rho }, problem: studyProblem(st, body), passes: 4, energyTol: st.settings.energyTol, pos, nrm, modal: { count: 1 } })];
  const f = passes.map(p => p.modes![0].hz);
  console.log(passes.map(p => `p ${p.p} ${p.dofs} ${p.modes![0].hz.toFixed(1)} change ${p.change?.toFixed(1)} ${p.ms} ms`).join("\n"));
  assert.equal(passes.length, 4);
  assert.ok(!passes[3].converged && passes[3].done && f[3] < 0.85 * f[2], `degree 5 ${f[3]} vs degree 4 ${f[2]}`);
});

test("thin strip 100 × 20 × 1 through whole cells: settles in two passes, near beam theory", async () => {
  const { runModal, studyProblem, cellSize } = await import("../../src/sim/run");
  const { newStudy, MODAL_PASSES } = await import("../../src/sim/types");
  const tris: number[] = [], face: number[] = [], names: string[] = [];
  for (let a = 0; a < 3; a++) for (const end of [0, 1]) {
    const t = rectFace(a, end ? hi[a] : lo[a], !!end);
    names.push("xyz"[a] + end);
    tris.push(...t);
    for (let k = 0; k < t.length / 9; k++) face.push(names.length - 1);
  }
  const body = { tris: Float64Array.from(tris), face: Int32Array.from(face), names, lo, hi };
  assert.ok(cellSize(body) > 2 * T, `cells ${cellSize(body)}`);
  const st = newStudy([], "modal");
  assert.equal(st.settings.passes, MODAL_PASSES);
  st.supports.push({ id: "s1", type: "fixed", faces: [{ name: "x0" }] });
  const pos = new Float32Array([L, 0, 0]), nrm = new Float32Array([1, 0, 0]);
  const passes = [...runModal({ body, mat: { name: "Al", E, nu: 0.33, rho }, problem: studyProblem(st, body), passes: st.settings.passes, energyTol: st.settings.energyTol, pos, nrm, modal: { count: 2 } })];
  const f = passes.map(p => p.modes![0].hz);
  console.log(passes.map(p => `p ${p.p} ${p.dofs} ${p.modes![0].hz.toFixed(1)} change ${p.change?.toFixed(1)}`).join("\n"), "beam", beam(1.8751).toFixed(1));
  assert.ok(passes.at(-1)!.converged, `${passes.length} passes`);
  assert.ok(Math.abs(f.at(-1)! / beam(1.8751) - 1) < 0.05, `f1 ${f.at(-1)} vs ${beam(1.8751)}`);
});
