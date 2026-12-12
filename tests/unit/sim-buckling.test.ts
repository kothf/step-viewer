// Linear buckling (FR-STU-005): load factors against Euler's column formulas.
import { test } from "node:test";
import assert from "node:assert/strict";
import { solveStatic } from "../../src/sim/static";

function rectFace(axis: number, at: number, lo: number[], hi: number[], out: boolean): number[] {
  const a1 = (axis + 1) % 3, a2 = (axis + 2) % 3;
  const P = (u: number, v: number) => { const p = [0, 0, 0]; p[axis] = at; p[a1] = u; p[a2] = v; return p; };
  const A = P(lo[a1], lo[a2]), B = P(hi[a1], lo[a2]), C = P(hi[a1], hi[a2]), D = P(lo[a1], hi[a2]);
  return out ? [...A, ...B, ...C, ...A, ...C, ...D] : [...A, ...C, ...B, ...A, ...D, ...C];
}

const L = 200, S = 10, E = 210000;
const lo = [0, -S / 2, -S / 2], hi = [L, S / 2, S / 2];
const inBox = (x: number, y: number, z: number) => x >= -1e-12 && x <= L + 1e-12 && Math.abs(y) <= S / 2 + 1e-12 && Math.abs(z) <= S / 2 + 1e-12;
const I = S ** 4 / 12;
const euler = Math.PI ** 2 * E * I / (4 * L * L); // fixed-free column, N

test("cantilever column 10 × 10 × 200 under 1000 N: factor = Euler load / 1000", () => {
  let start: Float64Array[] | undefined, grid;
  for (const p of [2, 3, 4]) {
    const t0 = Date.now();
    const r = solveStatic({
      lo, hi, inside: inBox, h: 10, p, grid, mat: { E, nu: 0.3, rho: 7.85e-9 },
      fixed: [{ tris: rectFace(0, 0, lo, hi, false) }],
      loads: [{ tris: rectFace(0, L, lo, hi, true), force: [-1000, 0, 0] }],
      buckling: { count: 4, start },
    });
    grid = r.grid; start = r.space;
    const b = r.buckles!;
    console.log(`p ${p} dofs ${r.dofs} ${Date.now() - t0} ms`, b.map(v => v.factor.toFixed(3)).join(" "), "reversed", r.reversed, "euler", (euler / 1000).toFixed(3));
    if (p >= 3) {
      // two equal first factors (square section), within 2 % of Euler
      for (const k of [0, 1]) assert.ok(Math.abs(b[k].factor - euler / 1000) / (euler / 1000) < 0.02, `factor ${b[k].factor}`);
      // second pair: 9 × the first (3/4 wave)
      assert.ok(Math.abs(b[2].factor / b[0].factor - 9) < 0.5, `ratio ${b[2].factor / b[0].factor}`);
      r.use!(0);
      const u = r.disp(L - 1e-6, 0, 0);
      assert.ok(Math.hypot(u[1], u[2]) > 10 * Math.abs(u[0]));
    }
  }
});

test("tension only: no positive factor, the reversed load is reported", () => {
  const r = solveStatic({
    lo, hi, inside: inBox, h: 10, p: 3, mat: { E, nu: 0.3, rho: 7.85e-9 },
    fixed: [{ tris: rectFace(0, 0, lo, hi, false) }],
    loads: [{ tris: rectFace(0, L, lo, hi, true), force: [1000, 0, 0] }],
    buckling: { count: 2 },
  });
  console.log("tension", r.buckles!.map(v => v.factor), r.reversed);
  assert.equal(r.buckles!.length, 0);
  assert.ok(Math.abs(-r.reversed! - euler / 1000) / (euler / 1000) < 0.03);
});
