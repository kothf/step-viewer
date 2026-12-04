// Flow plots (FR-FRES-010/011): cut planes and streamlines read from a solution on its grid.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildMesh } from "../../src/flow/mesh";
import { fieldOf, fluidCell, lidSeeds, planeSlice, rampColor, streamlines } from "../../src/flow/plots";

/** A box of 8 × 4 × 4 cells, 0.1 m each, with a uniform flow along +X and a pressure falling along it. */
function uniform() {
  const mesh = buildMesh({ n: [8, 4, 4], h: [0.1, 0.1, 0.1], o: [0, 0, 0] }, {});
  const u = new Float64Array(mesh.nc).fill(2), v = new Float64Array(mesh.nc), w = new Float64Array(mesh.nc), p = new Float64Array(mesh.nc);
  for (let c = 0; c < mesh.nc; c++) p[c] = 10 * (0.8 - mesh.cx[3 * c]);
  return fieldOf({ mesh, u, v, w, p });
}

test("a cut plane of a uniform flow reads its speed everywhere and the pressure along it", () => {
  const f = uniform();
  assert.equal(f.top, 2);
  assert.deepEqual(f.box.lo, [0, 0, 0]);
  assert.ok(Math.abs(f.box.hi[0] - 0.8) < 1e-12 && Math.abs(f.box.hi[1] - 0.4) < 1e-12);
  const s = planeSlice(f, 2, 0.2, 41);
  assert.equal(s.a, 0); assert.equal(s.b, 1);
  assert.equal(s.na, 41); assert.equal(s.nb, 21);
  assert.ok(s.n > 0.9 * s.na * s.nb, `points in the fluid ${s.n}`);
  let worst = 0, worstP = 0;
  for (let j = 1; j < s.nb - 1; j++) for (let i = 4; i < s.na - 4; i++) {
    const k = j * s.na + i, x = s.lo[0] + (s.hi[0] - s.lo[0]) * i / (s.na - 1);
    worst = Math.max(worst, Math.abs(s.speed[k] - 2)); worstP = Math.max(worstP, Math.abs(s.p[k] - 10 * (0.8 - x)));
  }
  assert.ok(worst < 1e-6, `speed off by ${worst}`);
  assert.ok(worstP < 1e-6, `pressure off by ${worstP}`);
  // a plane beside the fluid holds nothing
  const out = planeSlice(f, 2, 0.9, 21);
  assert.equal(out.n, 0);
  assert.ok(Number.isNaN(out.speed[0]));
});

test("streamlines of a uniform flow run straight from their seeds to the far end", () => {
  const f = uniform();
  const seeds = lidSeeds([0, 0.2, 0.2], [-1, 0, 0], 0.15, 12, 0.02);
  assert.equal(seeds.length, 36);
  for (let i = 0; i < seeds.length; i += 3) { assert.ok(Math.abs(seeds[i] - 0.02) < 1e-12); assert.ok(Math.hypot(seeds[i + 1] - 0.2, seeds[i + 2] - 0.2) < 0.15); }
  const L = streamlines(f, seeds);
  assert.equal(L.counts.length, 12);
  assert.equal(L.vmax, 2);
  let at = 0;
  for (let l = 0; l < 12; l++) {
    const n = L.counts[l], y0 = L.pts[4 * at + 1], z0 = L.pts[4 * at + 2], last = at + n - 1;
    assert.ok(L.pts[4 * last] > 0.75, `line ${l} ends at x ${L.pts[4 * last]}`);
    assert.ok(Math.abs(L.pts[4 * last + 1] - y0) < 1e-6 && Math.abs(L.pts[4 * last + 2] - z0) < 1e-6, "straight");
    at += n;
  }
  // a seed outside the fluid gives no line; backwards the lines run to the near end
  assert.equal(streamlines(f, [2, 0.2, 0.2]).counts.length, 0);
  const B = streamlines(f, [0.6, 0.2, 0.2], { back: true });
  assert.ok(B.pts[4 * (B.counts[0] - 1)] < 0.05);
});

test("in a cell the wall cuts, only the fluid side counts", () => {
  // fluid below the plane z = 0.25 in a box of cells 0.1 high
  const mesh = buildMesh({ n: [4, 4, 4], h: [0.1, 0.1, 0.1], o: [0, 0, 0] }, { fluid: (_x, _y, z) => z < 0.25, k: 8 });
  assert.ok(fluidCell(mesh, 0.15, 0.15, 0.22) >= 0);
  assert.equal(fluidCell(mesh, 0.15, 0.15, 0.28), -1);
  assert.equal(fluidCell(mesh, 0.15, 0.15, 0.35), -1);
});

test("the colour scale runs from blue to red", () => {
  const a = [0, 0, 0], b = [0, 0, 0];
  rampColor(0, a); rampColor(1, b);
  assert.ok(a[2] > a[0] && b[0] > b[2]);
  rampColor(NaN, a);
  assert.ok(a[2] > a[0]);
});

test("a cut plane can be taken over a window, and streamlines end at a box", () => {
  const f = uniform();
  const whole = planeSlice(f, 2, 0.2, 41);
  const win = planeSlice(f, 2, 0.2, 41, { lo: [0.2, 0.1, 0], hi: [0.6, 0.3, 0.4] });
  assert.ok(win.lo[0] >= 0.2 - 1e-12 && win.hi[0] <= 0.6 + 1e-12 && win.hi[0] - win.lo[0] < whole.hi[0] - whole.lo[0]);
  assert.ok(win.speed.some(v => Number.isFinite(v)));
  const all = streamlines(f, [0.05, 0.2, 0.2]);
  const cut = streamlines(f, [0.05, 0.2, 0.2], { within: { lo: [0, 0, 0], hi: [0.5, 0.4, 0.4] } });
  const lastX = (L: { pts: Float32Array | number[]; counts: Uint32Array | number[] }) => L.pts[(L.counts[0] - 1) * 4];
  assert.ok(lastX(cut) <= 0.5 + 0.1 && lastX(all) > lastX(cut));
});
