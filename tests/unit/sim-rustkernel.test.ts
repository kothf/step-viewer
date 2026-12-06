// Structural analysis: the element matrix loops in WebAssembly (native/sim-kernel, Rust) give the same numbers as the
// TypeScript loops, bit for bit, on a body that cuts cells (so the penalty measuring runs too) with local passes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { studyProblem, runStatic, runThermal, thermalSetup } from "../../src/sim/run";
import { dropFactors } from "../../src/sim/static";
import { setSimKernel, simKernelCalls } from "../../src/sim/simwasm";
import { newStudy } from "../../src/sim/types";

// a 100 × 20 × 10 bar turned about two axes, so its faces cut the grid's cells
const ang = 0.37, bng = 0.21;
const turn = (p: number[]) => {
  const [x, y, z] = p, y1 = y * Math.cos(ang) - z * Math.sin(ang), z1 = y * Math.sin(ang) + z * Math.cos(ang);
  return [x * Math.cos(bng) - y1 * Math.sin(bng), x * Math.sin(bng) + y1 * Math.cos(bng), z1];
};
function rectFace(axis: number, at: number, lo: number[], hi: number[], out: boolean): number[] {
  const a1 = (axis + 1) % 3, a2 = (axis + 2) % 3;
  const P = (u: number, v: number) => { const p = [0, 0, 0]; p[axis] = at; p[a1] = u; p[a2] = v; return turn(p); };
  const A = P(lo[a1], lo[a2]), B = P(hi[a1], lo[a2]), C = P(hi[a1], hi[a2]), D = P(lo[a1], hi[a2]);
  return out ? [...A, ...B, ...C, ...A, ...C, ...D] : [...A, ...C, ...B, ...A, ...D, ...C];
}
const lo0 = [0, 0, 0], hi0 = [100, 20, 10];
const tris: number[] = [], face: number[] = [], names: string[] = [];
for (let a = 0; a < 3; a++) for (const end of [0, 1]) {
  const t = rectFace(a, end ? hi0[a] : lo0[a], lo0, hi0, !!end);
  names.push("xyz"[a] + end);
  tris.push(...t);
  for (let k = 0; k < t.length / 9; k++) face.push(names.length - 1);
}
const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
for (let i = 0; i < tris.length; i++) { lo[i % 3] = Math.min(lo[i % 3], tris[i]); hi[i % 3] = Math.max(hi[i % 3], tris[i]); }
const body = { tris: Float64Array.from(tris), face: Int32Array.from(face), names, lo, hi };
const st = newStudy([], "static");
st.supports.push({ id: "s1", type: "fixed", faces: [{ name: "x0" }] });
st.loads.push({ id: "l1", type: "force", faces: [{ name: "x1" }], comp: [{ v: 0 }, { v: 0 }, { v: -1000 }] });
const tip = turn([100, 10, 5]);
const run = () => {
  dropFactors();
  return [...runStatic({ body, mat: { name: "Steel", E: 210000, nu: 0.3, rho: 7.85e-9 }, problem: studyProblem(st, body), passes: 4, energyTol: 0,
    pos: new Float32Array(tip), nrm: new Float32Array([1, 0, 0]), cells: 24 })];
};

test("the Rust kernel and the TypeScript loops give the same static results, bit for bit", () => {
  setSimKernel(false);
  const before = simKernelCalls(), plain = run();
  assert.equal(simKernelCalls(), before, "the kernel stays off");
  setSimKernel(true);
  const fast = run();
  assert.ok(simKernelCalls() > before, "the kernel ran");
  assert.equal(fast.length, plain.length);
  for (let i = 0; i < plain.length; i++) {
    const a = plain[i] as any, b = fast[i] as any;
    assert.equal(b.energy, a.energy, `energy of pass ${i + 1}`);
    assert.deepEqual(Array.from(b.vm), Array.from(a.vm), `stresses of pass ${i + 1}`);
    assert.deepEqual(Array.from(b.u), Array.from(a.u), `displacements of pass ${i + 1}`);
    // the error estimate (strain energy of the change, per element) is made by the kernel too
    assert.deepEqual(b.errors, a.errors, `error estimate of pass ${i + 1}`);
    assert.equal(b.raised, a.raised, `elements raised in pass ${i + 1}`);
  }
  assert.ok(plain.some((r: any) => r.raised), "a local pass ran");
});

test("the Rust kernel and the TypeScript loops give the same thermal results, bit for bit", () => {
  const th = newStudy([], "thermal");
  th.supports.push({ id: "t1", type: "temp", faces: [{ name: "x0" }], temp: 100 });
  th.supports.push({ id: "t2", type: "conv", faces: ["x1", "y0", "y1", "z0", "z1"].map(name => ({ name })), h: 800, ambient: 25 });
  const pos = new Float32Array([...tip, ...turn([50, 10, 5])]), nrm = new Float32Array(6);
  const go = () => [...runThermal({ body, mat: { name: "Steel", E: 0, nu: 0, rho: 0 }, problem: studyProblem(th, body), passes: 4, cells: 24, energyTol: -1, pos, nrm,
    thermal: { k: 0.05, setup: thermalSetup(th, body) } })];
  setSimKernel(false);
  const before = simKernelCalls(), plain = go();
  assert.equal(simKernelCalls(), before, "the kernel stays off");
  setSimKernel(true);
  const fast = go();
  assert.ok(simKernelCalls() > before, "the kernel ran");
  assert.equal(fast.length, plain.length);
  for (let i = 0; i < plain.length; i++) {
    const a = plain[i] as any, b = fast[i] as any;
    assert.deepEqual(Array.from(b.vm), Array.from(a.vm), `temperatures of pass ${i + 1}`);
    assert.deepEqual(Array.from(b.u), Array.from(a.u), `heat flux of pass ${i + 1}`);
  }
});

test("the Rust moment sums equal the TypeScript ones, bit for bit, for points in lines and loose points", async () => {
  const { fitPoints, MOM_SIZE } = await import("../../src/sim/quad");
  const a: number[] = [];
  // lines along each axis (what volumePoints gives), then loose points
  for (let v = 0; v < 3; v++) for (let l = 0; l < 7; l++) {
    const p = [Math.random(), Math.random(), Math.random()];
    for (let t = 0; t < 9; t++) { const q = [...p]; q[v] = t / 9; a.push(q[0], q[1], q[2], Math.random() * 1e-3); }
  }
  for (let t = 0; t < 50; t++) a.push(Math.random(), Math.random(), Math.random(), Math.random() * 1e-3);
  const P = { a: Float64Array.from(a), n: a.length / 4 };
  for (const [q, have] of [[5, 0], [9, 5], [13, 0], [13, 9]]) {
    const run = (on: boolean) => { setSimKernel(on); const mom = new Float64Array(MOM_SIZE); if (have) fitPoints(P as any, [0, 0, 0], [1, 1, 1], have, mom, 0); const r = fitPoints(P as any, [0, 0, 0], [1, 1, 1], q, mom, have); return [Array.from(mom), Array.from(r.a.subarray(0, 4 * r.n))]; };
    const plain = run(false), fast = run(true);
    assert.deepEqual(fast, plain, `q ${q} from ${have}`);
  }
  // without kept moments (the first fit of a cut cell) the sums go point by point, also in Rust
  for (const q of [3, 5, 9, 13, 15]) {
    const run = (on: boolean) => { setSimKernel(on); const r = fitPoints(P as any, [0, 0, 0], [1, 1, 1], q); return Array.from(r.a.subarray(0, 4 * r.n)); };
    assert.deepEqual(run(true), run(false), `q ${q} without kept moments`);
  }
  // points on a face square to each axis (cut faces between cells)
  const { fitFacePoints } = await import("../../src/sim/quad");
  for (const axis of [0, 1, 2]) for (const q of [3, 7, 13]) {
    const run = (on: boolean) => { setSimKernel(on); const r = fitFacePoints(P as any, axis, 0.5, [0, 0, 0], [1, 1, 1], q); return Array.from(r.a.subarray(0, 4 * r.n)); };
    assert.deepEqual(run(true), run(false), `face along ${axis}, q ${q}`);
  }
  setSimKernel(true);
});

test("cells are cut the same in the Rust kernel as in TypeScript, bit for bit", async () => {
  const { MeshBody, insideOf } = await import("../../src/sim/body");
  const { volumePoints, boxState, Points } = await import("../../src/sim/quad");
  const { sphereTris, boxTris } = await import("../../src/flow/cases");
  // a sphere (curved, many triangles) and a long thin plate (its inside test runs across the thickness)
  const shapes = [sphereTris(10, 5), boxTris([0, 0, 0], [80, 30, 1.5])];
  for (const T of shapes) {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < T.length; i++) { lo[i % 3] = Math.min(lo[i % 3], T[i]); hi[i % 3] = Math.max(hi[i % 3], T[i]); }
    const cut = (on: boolean) => {
      setSimKernel(on);
      const ins = insideOf(new MeshBody(T)), res: number[][] = [];
      const n = 5, h = [0, 1, 2].map(a => (hi[a] - lo[a]) / n * 1.02);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) {
        const clo = [lo[0] - 0.01 + i * h[0], lo[1] - 0.01 + j * h[1], lo[2] - 0.01 + k * h[2]], chi = clo.map((v, a) => v + h[a]);
        const s = boxState(clo, chi, ins);
        res.push([s]);
        if (s === 0) continue;
        for (const [q, depth] of [[3, 2], [5, 0], [4, 3]]) {
          const P = volumePoints(clo, chi, q, ins, s === -1 ? depth : 0, new Points(), s, 3, 5);
          res.push(Array.from(P.a.subarray(0, 4 * P.n)));
        }
      }
      setSimKernel(true);
      return res;
    };
    const before = simKernelCalls(), a = cut(true);
    assert.ok(simKernelCalls() > before, "the kernel cut the cells");
    const b = cut(false);
    assert.equal(a.length, b.length);
    for (let i = 0; i < a.length; i++) assert.deepEqual(a[i], b[i], `entry ${i}`);
  }
});

test("the matrix key hashed in the Rust kernel equals the TypeScript one", async () => {
  const { BlockMatrix, matrixKey } = await import("../../src/sim/sparse");
  // big enough to go through the kernel in several pieces
  const A = new BlockMatrix(60, 24);
  let r = 7;
  for (let a = 0; a < 60; a++) for (let b = 0; b < 60; b += 1 + (a % 3)) {
    const B = A.block(a, b);
    for (let i = 0; i < B.length; i++) { r = (r * 1103515245 + 12345) % 2147483648; B[i] = (r / 2147483648 - 0.5) * 1e3; }
  }
  setSimKernel(true);
  const on = matrixKey(A);
  setSimKernel(false);
  const off = matrixKey(A);
  setSimKernel(true);
  assert.equal(on, off);
});
