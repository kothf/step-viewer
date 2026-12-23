// Plasticity in a bonded assembly with a round joint (QA round 2026-12-23, E3): a round aluminium post on a steel plate.
// The cut faces between cells carried fitted points off the body, where the yield test is meaningless; at degree 4
// they yielded under a load far below yield and the Newton steps stalled (the post-plastic case against CalculiX
// reached 23 % of its load in 97 min). With points inside the body the elastic load needs no Newton step.
import assert from "node:assert/strict";
import { test } from "node:test";
import { studyProblem, runStatic, type RunInput } from "../../src/sim/run";
import { newStudy } from "../../src/sim/types";
function rectFace(axis: number, at: number, lo: number[], hi: number[], out: boolean): number[] {
  const a1 = (axis + 1) % 3, a2 = (axis + 2) % 3;
  const P = (u: number, v: number) => { const p = [0, 0, 0]; p[axis] = at; p[a1] = u; p[a2] = v; return p; };
  const A = P(lo[a1], lo[a2]), B = P(hi[a1], lo[a2]), C = P(hi[a1], hi[a2]), D = P(lo[a1], hi[a2]);
  return out ? [...A, ...B, ...C, ...A, ...C, ...D] : [...A, ...C, ...B, ...A, ...D, ...C];
}
type S = { tris: number[]; face: number[]; names: string[] };
function addBox(s: S, tag: string, lo: number[], hi: number[]) {
  for (let a = 0; a < 3; a++) for (const end of [0, 1]) { const t = rectFace(a, end ? hi[a] : lo[a], lo, hi, !!end); s.names.push(tag + "xyz"[a] + end); s.tris.push(...t); for (let k = 0; k < t.length / 9; k++) s.face.push(s.names.length - 1); }
}
function addCyl(s: S, tag: string, r: number, z0: number, z1: number, n = 64) {
  const fi = (nm: string) => { s.names.push(tag + nm); return s.names.length - 1; };
  const side = fi("side"), bot = fi("bot"), top = fi("top");
  for (let i = 0; i < n; i++) {
    const a = (2 * Math.PI * i) / n, b = (2 * Math.PI * (i + 1)) / n;
    const A = [r * Math.cos(a), r * Math.sin(a)], B = [r * Math.cos(b), r * Math.sin(b)];
    s.tris.push(A[0], A[1], z0, B[0], B[1], z0, B[0], B[1], z1, A[0], A[1], z0, B[0], B[1], z1, A[0], A[1], z1); s.face.push(side, side);
    s.tris.push(0, 0, z0, B[0], B[1], z0, A[0], A[1], z0); s.face.push(bot);
    s.tris.push(0, 0, z1, A[0], A[1], z1, B[0], B[1], z1); s.face.push(top);
  }
}
const steel = { name: "S", E: 210000, nu: 0.3, rho: 7.85e-9, sy: 235 }, alu = { name: "A", E: 70000, nu: 0.33, rho: 2.7e-9, sy: 150 };
test("a post on a plate under a load below yield: no yield and no Newton step at degree 4", () => {
  const s: S = { tris: [], face: [], names: [] }, p: S = { tris: [], face: [], names: [] }, c: S = { tris: [], face: [], names: [] };
  addBox(s, "p", [-40, -40, -10], [40, 40, 0]); addBox(p, "p", [-40, -40, -10], [40, 40, 0]);
  addCyl(s, "c", 10, 0, 60); addCyl(c, "c", 10, 0, 60);
  const body = { tris: Float64Array.from(s.tris), face: Int32Array.from(s.face), names: s.names, lo: [-40, -40, -10], hi: [40, 40, 60] };
  const regions = [{ tris: Float64Array.from(p.tris), mat: steel }, { tris: Float64Array.from(c.tris), mat: alu }];
  const st = newStudy([]); st.settings.plastic = true; st.settings.tangent = 700;
  st.supports.push({ id: "s1", type: "fixed", faces: [{ name: "pz0" }] });
  st.loads.push({ id: "l1", type: "force", faces: [{ name: "ctop" }], comp: [{ v: 300 }, { v: 0 }, { v: 0 }] });
  const inp: RunInput = { body, mat: alu, regions, asm: { gap: 0.1 }, problem: studyProblem(st, body), passes: 3, energyTol: 0, cells: 60, pos: new Float32Array([0, 0, 60]), nrm: new Float32Array([0, 0, 1]) };
  const r = [...runStatic(inp)].at(-1)!;
  console.log("post on a plate, degree", r.p, JSON.stringify(r.plastic));
  assert.equal(r.p, 4);
  assert.ok(r.plastic && r.plastic.reached === 1 && r.plastic.newton === 0 && r.plastic.yielded === 0, JSON.stringify(r.plastic));
});
