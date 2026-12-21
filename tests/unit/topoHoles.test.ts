// Topology optimisation, kept fastener holes (FR-TOP-021): round holes are found among picked faces, a ring of
// material stays around each, and the shown surface holds the volume the optimisation kept.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MeshBody } from "../../src/sim/body";
import { roundHoles, nearHole } from "../../src/topo/holes";
import { voxelise, RING_SHARE } from "../../src/topo/voxel";
import { matchIso, nodeField, shareAt } from "../../src/topo/iso";
import { optimise } from "../../src/topo/simp";
import type { StudyProblem } from "../../src/sim/run";

type P = [number, number, number];

/** A triangle with its normal turned towards `out`. */
function tri(o: number[], a: P, b: P, c: P, out: P): void {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] >= 0) o.push(...a, ...b, ...c); else o.push(...a, ...c, ...b);
}

/** The wall of a round face about a Z line at (cx, cy): from angle a0 over `sweep`; `sign` −1 = a hole's wall. */
function wall(cx: number, cy: number, r: number, z0: number, z1: number, a0 = 0, sweep = 2 * Math.PI, sign = -1, n = 32): number[] {
  const o: number[] = [], m = Math.max(2, Math.round((n * sweep) / (2 * Math.PI)));
  for (let i = 0; i < m; i++) {
    const p = a0 + (sweep * i) / m, q = a0 + (sweep * (i + 1)) / m, h = (p + q) / 2;
    const A: P = [cx + r * Math.cos(p), cy + r * Math.sin(p), z0], B: P = [cx + r * Math.cos(q), cy + r * Math.sin(q), z0];
    const C: P = [B[0], B[1], z1], D: P = [A[0], A[1], z1], out: P = [sign * Math.cos(h), sign * Math.sin(h), 0];
    tri(o, A, B, C, out); tri(o, A, C, D, out);
  }
  return o;
}

/** A square plate of side 2·half and thickness t about the origin's Z line, with a round hole of radius r through it. */
function plate(half: number, t: number, r: number, n = 32): { all: Float64Array; bore: Float64Array; left: Float64Array; right: Float64Array } {
  const o: number[] = [], left: number[] = [], right: number[] = [];
  const rim = (p: number): [number, number] => { const c = Math.cos(p), s = Math.sin(p), k = half / Math.max(Math.abs(c), Math.abs(s)); return [c * k, s * k]; };
  for (let i = 0; i < n; i++) {
    const p = (2 * Math.PI * i) / n, q = (2 * Math.PI * (i + 1)) / n, [ax, ay] = rim(p), [bx, by] = rim(q);
    for (const [z, s] of [[0, -1], [t, 1]] as const) {
      const a: P = [r * Math.cos(p), r * Math.sin(p), z], b: P = [r * Math.cos(q), r * Math.sin(q), z];
      tri(o, a, b, [bx, by, z], [0, 0, s]); tri(o, a, [bx, by, z], [ax, ay, z], [0, 0, s]);
    }
    const mx = (ax + bx) / 2, my = (ay + by) / 2, out: P = Math.abs(mx) > Math.abs(my) ? [Math.sign(mx), 0, 0] : [0, Math.sign(my), 0];
    const side = out[0] < 0 ? left : out[0] > 0 ? right : o;
    tri(side, [ax, ay, 0], [bx, by, 0], [bx, by, t], out); tri(side, [ax, ay, 0], [bx, by, t], [ax, ay, t], out);
  }
  const bore = wall(0, 0, r, 0, t, 0, 2 * Math.PI, -1, n);
  return { all: Float64Array.from([...o, ...left, ...right, ...bore]), bore: Float64Array.from(bore), left: Float64Array.from(left), right: Float64Array.from(right) };
}

test("a bore is found with its radius, axis and ends", () => {
  const hs = roundHoles(wall(10, 5, 4, 2, 12));
  assert.equal(hs.length, 1);
  const h = hs[0];
  assert.ok(Math.abs(h.r - 4) < 0.04, `r ${h.r}`);
  assert.ok(Math.abs(Math.abs(h.axis[2]) - 1) < 1e-6, `axis ${h.axis}`);
  assert.ok(Math.hypot(h.c[0] - 10, h.c[1] - 5, h.c[2] - 7) < 0.05, `centre ${h.c}`);
  assert.ok(Math.abs(h.t1 - h.t0 - 10) < 1e-6);
  assert.ok(nearHole(h, 10 + 5, 5, 7, 1.5, 0) && !nearHole(h, 10 + 6, 5, 7, 1.5, 0) && !nearHole(h, 10, 5, 13, 1.5, 0.5));
});

test("a bore split into two halves is one hole per half; half a bore counts", () => {
  assert.equal(roundHoles(wall(0, 0, 4, 0, 10, 0, Math.PI)).length, 1);
});

test("fillets, bosses and slots are not holes", () => {
  assert.equal(roundHoles(wall(0, 0, 4, 0, 10, 0, Math.PI / 2)).length, 0, "a quarter round (fillet)");
  assert.equal(roundHoles(wall(0, 0, 4, 0, 10, 0, (2 * Math.PI) / 3)).length, 0, "a third of a round");
  assert.equal(roundHoles(wall(0, 0, 4, 0, 10, 0, 2 * Math.PI, 1)).length, 0, "a boss");
  // a slot: two half rounds 12 apart joined by flat walls tangent to them
  const o = [...wall(-6, 0, 4, 0, 10, Math.PI / 2, Math.PI), ...wall(6, 0, 4, 0, 10, -Math.PI / 2, Math.PI)];
  for (const y of [4, -4]) { tri(o, [-6, y, 0], [6, y, 0], [6, y, 10], [0, -y, 0]); tri(o, [-6, y, 0], [6, y, 10], [-6, y, 10], [0, -y, 0]); }
  assert.equal(roundHoles(o).length, 0, "a slot");
});

const pl = plate(20, 6, 4);
const body = new MeshBody(pl.all);
const pb = (): StudyProblem => ({ fixed: [{ tris: pl.left }], loads: [{ tris: pl.right, force: [0, -100, 0] }], problems: [], supportIds: ["s1"] });

test("a kept hole gets a ring of kept cells half its radius wide", () => {
  const free = voxelise(body, pb(), 70000, 0.33, 6000);
  assert.equal(free.holes, 0);
  const v = voxelise(body, pb(), 70000, 0.33, 6000, undefined, [pl.bore], { target: 0.6 });
  assert.equal(v.holes, 1);
  assert.ok(v.rings > 0, "ring cells");
  const g = v.grid, kind = v.problem!.kind;
  let bad = 0, far = 0;
  for (let k = 0; k < g.nz; k++) for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
    const e = i + g.nx * (j + g.ny * k);
    if (!kind[e]) continue;
    const x = g.o[0] + (i + 0.5) * g.h, y = g.o[1] + (j + 0.5) * g.h, d = Math.hypot(x, y);
    if (d <= 6 - 1e-9 && kind[e] !== 2) bad++;
    if (d > 6 + g.h && Math.abs(x) < 20 - 2 * g.h && kind[e] === 2) far++;
  }
  assert.equal(bad, 0, "cells within half a radius of the wall that are not kept");
  assert.equal(far, 0, "kept cells beyond the ring");
});

test("the ring narrows when it would take most of what may be kept", () => {
  const wide = voxelise(body, pb(), 70000, 0.33, 6000, undefined, [pl.bore], { target: 0.6 });
  const tight = voxelise(body, pb(), 70000, 0.33, 6000, undefined, [pl.bore], { target: 0.12 });
  // The cells the hole wall passes through are kept anyway, so the narrowest ring may add none.
  assert.ok(tight.rings < wide.rings, `${tight.rings} against ${wide.rings}`);
});

test("the shown surface holds what the optimisation kept, and kept cells stay whole at any threshold", () => {
  const v = voxelise(body, pb(), 70000, 0.33, 6000, undefined, [pl.bore], { target: 0.5 });
  const r = optimise(v.problem!, { target: 0.5, maxIt: 40, rmin: 1.5 });
  const g = v.grid, kind = v.problem!.kind;
  const iso = matchIso(g, r.x, kind);
  const f = nodeField(g, r.x, kind);
  assert.ok(Math.abs(shareAt(g, kind, f, iso) - r.vol) < 0.02, `share ${shareAt(g, kind, f, iso)} against ${r.vol} at ${iso}`);
  // every corner of a kept cell reads 1, so no threshold cuts into it
  let low = 0;
  for (let k = 0; k < g.nz; k++) for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
    if (kind[i + g.nx * (j + g.ny * k)] !== 2) continue;
    for (let c = 0; c < 8; c++) {
      const n = i + (c & 1) + f.pad + f.mx * (j + ((c >> 1) & 1) + f.pad + f.my * (k + (c >> 2) + f.pad));
      if (f.f[n] < 1) low++;
    }
  }
  assert.equal(low, 0);
});
