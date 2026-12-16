// Results over the load steps (program 11c-1): frames kept at each step follow the bilinear bar curve.
import { test } from "node:test";
import assert from "node:assert/strict";
import { solveStatic } from "../../src/sim/static";
import { stepResults } from "../../src/sim/run";

function rectFace(axis: number, at: number, lo: number[], hi: number[], out: boolean): number[] {
  const a1 = (axis + 1) % 3, a2 = (axis + 2) % 3;
  const P = (u: number, v: number) => { const p = [0, 0, 0]; p[axis] = at; p[a1] = u; p[a2] = v; return p; };
  const A = P(lo[a1], lo[a2]), B = P(hi[a1], lo[a2]), C = P(hi[a1], hi[a2]), D = P(lo[a1], hi[a2]);
  return out ? [...A, ...B, ...C, ...A, ...C, ...D] : [...A, ...C, ...B, ...A, ...D, ...C];
}

const E = 210000, nu = 0.3, sy = 250;

test("11c-1: bar frames per load step follow the bilinear curve", () => {
  const L = 100, S = 10, et = 2100;
  const lo = [0, 0, 0], hi = [L, S, S];
  const inBox = (x: number, y: number, z: number) => x >= -1e-12 && x <= L + 1e-12 && y >= -1e-12 && y <= S + 1e-12 && z >= -1e-12 && z <= S + 1e-12;
  const sig = 300, F = sig * S * S;
  // sample points on the loaded end and in the middle, normals out of the end face
  const pos = [L, S / 2, S / 2, L / 2, S / 2, S];
  const nrm = [1, 0, 0, 0, 0, 1];
  const r = solveStatic({
    lo, hi, inside: inBox, h: 10, p: 2, mat: { E, nu, rho: 7.85e-9 },
    fixed: [
      { tris: rectFace(0, 0, lo, hi, false), mode: "sliding" },
      { tris: rectFace(1, 0, lo, hi, false), mode: "sliding" },
      { tris: rectFace(2, 0, lo, hi, false), mode: "sliding" },
    ],
    loads: [{ tris: rectFace(0, L, lo, hi, true), force: [F, 0, 0] }],
    nonlinear: { geo: false, plastic: { sy, et }, frames: { pos, nrm } },
  });
  const fr = r.nonlinear?.frames;
  assert.ok(fr, "frames kept");
  const n = fr.lambda.length;
  assert.ok(n >= 2, `steps ${n}`);
  for (let i = 1; i < n; i++) assert.ok(fr.lambda[i] > fr.lambda[i - 1]);
  assert.ok(Math.abs(fr.lambda[n - 1] - 1) < 1e-9);
  assert.ok(fr.peq && fr.peq.length === n);
  const hp = E * et / (E - et);
  const curve = (s: number) => L * (s / E + Math.max(0, s - sy) / hp);
  for (let i = 0; i < n; i++) {
    const s = fr.lambda[i] * sig, u = fr.u[i][0];
    assert.ok(Math.abs(u - curve(s)) / curve(s) < 0.02, `step ${i} λ ${fr.lambda[i]} u ${u} vs ${curve(s)}`);
    const pe = fr.peq![i][0];
    if (s < 0.98 * sy) assert.ok(pe < 1e-9, `no plastic strain at ${s}: ${pe}`);
    if (s > 1.02 * sy) assert.ok(pe > 0, `plastic strain at ${s}`);
    assert.ok(Math.abs(fr.vm[i][0] - s) / s < 0.03, `vm ${fr.vm[i][0]} vs ${s}`);
  }
  const st = stepResults(fr);
  assert.equal(st.maxU.length, n);
  assert.ok(st.maxU[n - 1] >= st.maxU[0]);
  console.log("frames", n, fr.lambda.map((l) => l.toFixed(3)).join(" "));
});

test("11c-1: first yield, load curve and CSV of the steps", async () => {
  const { firstYield, loadCurve, nlCsv } = await import("../../src/sim/nlsteps");
  const S = { lambda: [0.25, 0.5, 0.75, 1], maxU: [0.1, 0.2, 0.35, 0.6], maxVm: [100, 200, 250, 260], u: [], vm: [], peq: [new Float32Array([0]), new Float32Array([0]), new Float32Array([0.001]), new Float32Array([0.004, 0.002])] };
  assert.equal(firstYield(S, 150), 0.375);
  assert.equal(firstYield(S, 50), 0.125);
  assert.equal(firstYield(S, 300), null);
  assert.equal(firstYield(S, 0), null);
  assert.deepEqual(loadCurve(S), { load: [0, 0.25, 0.5, 0.75, 1], u: [0, 0.1, 0.2, 0.35, 0.6] });
  const csv = nlCsv(S as never, "in", 1 / 25.4).trim().split("\n");
  assert.equal(csv[0], '"Load, %","Largest displacement, in","Highest von Mises stress, MPa","Largest plastic strain, %"');
  assert.equal(csv.length, 5);
  assert.equal(csv[4], `100,${Number((0.6 / 25.4).toPrecision(6))},260,0.4`);
  const plain = nlCsv({ ...S, peq: undefined } as never, "mm", 1).split("\n");
  assert.equal(plain[0].split('","').length, 3);
});
