// Join points on long thin facets (1.797.0): `sliverGauss` puts Gauss lines along the longest edge of a sliver.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Points, triangleRule, sliverGauss } from "../../src/sim/quad";

const integrate = (P: Points, f: (x: number, y: number, z: number) => number) => {
  let s = 0;
  for (let k = 0; k < P.n; k++) s += P.a[4 * k + 3] * f(P.a[4 * k], P.a[4 * k + 1], P.a[4 * k + 2]);
  return s;
};

test("a sliver rule integrates polynomials to degree 4 like a symmetric rule, whichever edge is longest", () => {
  const pts = [[0, 0, 0], [10, 0.3, 0.1], [3, 0.08, 0.05]];
  for (let rot = 0; rot < 3; rot++) {
    const [a, b, c] = [pts[rot], pts[(rot + 1) % 3], pts[(rot + 2) % 3]];
    const S = new Points(), R = new Points();
    sliverGauss(a, b, c, 5, 3, S);
    triangleRule(a, b, c, 8, R);
    assert.equal(S.n, 15);
    for (let i = 0; i <= 4; i++) for (let j = 0; i + j <= 4; j++) {
      const f = (x: number, y: number, z: number) => x ** i * (y + z) ** j;
      const want = integrate(R, f), got = integrate(S, f);
      assert.ok(Math.abs(got - want) <= 1e-10 * Math.max(1, Math.abs(want)), `x^${i} (y+z)^${j}: ${got} for ${want}`);
    }
    for (let k = 0; k < S.n; k++) assert.ok(S.a[4 * k + 3] > 0);
  }
});

test("a degenerate sliver gives no points", () => {
  const S = new Points();
  sliverGauss([0, 0, 0], [1, 0, 0], [2, 0, 0], 4, 3, S);
  assert.equal(S.n, 0);
});
