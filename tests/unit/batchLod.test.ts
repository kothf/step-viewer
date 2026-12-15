// Simpler meshes while turning (FR-ASM-042): vertex clustering keeps a recognisable shape with fewer triangles.
import { test } from "node:test";
import assert from "node:assert/strict";
import { coarseIndex } from "../../src/viewer/batch";

/** A sphere of n × m quads (radius 10) as PartData enough for coarseIndex. */
function sphere(n: number, m: number) {
  const P: number[] = [], I: number[] = [];
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    const a = Math.PI * i / n, b = 2 * Math.PI * j / m;
    P.push(10 * Math.sin(a) * Math.cos(b), 10 * Math.sin(a) * Math.sin(b), 10 * Math.cos(a));
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const k = i * (m + 1) + j;
    I.push(k, k + m + 1, k + 1, k + 1, k + m + 1, k + m + 2);
  }
  return { positions: new Float32Array(P), index: new Uint32Array(I) } as never;
}

test("a fine sphere gets far fewer triangles, each made of its own vertices, none folded", () => {
  const d = sphere(80, 160), full = (d as { index: Uint32Array }).index, c = coarseIndex(d);
  assert.ok(c.length > 0 && c.length % 3 === 0);
  assert.ok(c.length < full.length / 10, `${c.length / 3} of ${full.length / 3}`);
  const nv = (d as { positions: Float32Array }).positions.length / 3;
  for (let t = 0; t < c.length; t += 3) {
    assert.ok(c[t] < nv && c[t + 1] < nv && c[t + 2] < nv);
    assert.ok(c[t] !== c[t + 1] && c[t + 1] !== c[t + 2] && c[t] !== c[t + 2]);
  }
  assert.equal(coarseIndex(d), c, "kept per part data");
});

test("a mesh already coarser than the grid keeps its triangles", () => {
  const d = sphere(4, 6), full = (d as { index: Uint32Array }).index, c = coarseIndex(d);
  // poles fold, the rest stays
  assert.ok(c.length >= full.length * 0.6, `${c.length} of ${full.length}`);
});
