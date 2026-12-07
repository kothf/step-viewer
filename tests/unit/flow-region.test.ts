import { test } from "node:test";
import assert from "node:assert/strict";
import { internalRegion, type Lid } from "../../src/flow/region";
import { lidWithin } from "../../src/flow/lids";
import { solveFlow, type FlowBc } from "../../src/flow/solve";

/** A tube of inner radius R, wall t, length L from the origin along the unit axis `ax`, with an optional hole in the wall and a closed bubble in it. */
function tube(R: number, t: number, L: number, ax: [number, number, number], hole = 0) {
  const side = Math.abs(ax[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const s = [ax[1] * side[2] - ax[2] * side[1], ax[2] * side[0] - ax[0] * side[2], ax[0] * side[1] - ax[1] * side[0]];
  const sl = Math.hypot(s[0], s[1], s[2]);
  return (x: number, y: number, z: number) => {
    const a = x * ax[0] + y * ax[1] + z * ax[2];
    if (a < 0 || a > L) return false;
    const r = Math.sqrt(Math.max(0, x * x + y * y + z * z - a * a));
    if (r < R || r > R + t) return false;
    if (hole) {
      // A round hole through the wall half way along, on the `s` side.
      const b = (x * s[0] + y * s[1] + z * s[2]) / sl;
      if (b > 0 && Math.abs(a - L / 2) < hole && r * r - b * b < hole * hole) return false;
    }
    return true;
  };
}

const lidsOf = (R: number, L: number, ax: [number, number, number]): Lid[] => [
  { o: [0, 0, 0], n: [-ax[0], -ax[1], -ax[2]], r: R + 1e-6 },
  { o: [L * ax[0], L * ax[1], L * ax[2]], n: ax, r: R + 1e-6 },
];

function boxOf(R: number, t: number, L: number, ax: [number, number, number]) {
  const lo: [number, number, number] = [0, 0, 0], hi: [number, number, number] = [0, 0, 0];
  for (let q = 0; q < 3; q++) { lo[q] = Math.min(0, L * ax[q]) - (R + t); hi[q] = Math.max(0, L * ax[q]) + (R + t); }
  return { lo, hi };
}

for (const [name, ax] of [["along x", [1, 0, 0]], ["tilted", [Math.cos(0.4), Math.sin(0.4) * Math.cos(0.3), Math.sin(0.4) * Math.sin(0.3)]]] as [string, [number, number, number]][]) {
  test(`internal region of a tube ${name}: volume, lid areas, laminar pressure drop`, () => {
    const R = 0.5, t = 0.2, L = 8;
    const rg = internalRegion(tube(R, t, L, ax), lidsOf(R, L, ax), { ...boxOf(R, t, L, ax), h: 0.25, wallLevel: 1 });
    assert.equal(rg.leak, undefined);
    assert.equal(rg.pockets, 0);
    const V = Math.PI * R * R * L, A = Math.PI * R * R;
    assert.ok(Math.abs(rg.volume / V - 1) < 0.02, `volume ${rg.volume} of ${V}`);
    for (const a of rg.lidArea) assert.ok(Math.abs(a / A - 1) < 0.03, `lid area ${a} of ${A}`);
    // Re 20 on the diameter: developed after about one diameter.
    const rho = 1, U = 1, mu = rho * U * 2 * R / 20;
    const bc: FlowBc[] = [...Array(6).fill({ kind: "wall" }), { kind: "inlet", u: [U * ax[0], U * ax[1], U * ax[2]] }, { kind: "outlet", p: 0 }];
    const r = solveFlow({ mesh: rg.mesh, rho, mu, bc }, { iterations: 400, tol: 1e-5 });
    const m = rg.mesh;
    let qin = 0, qout = 0;
    for (let b = 0; b < m.nb; b++) { if (m.bpatch[b] === 6) qin -= r.bflux[b]; if (m.bpatch[b] === 7) qout += r.bflux[b]; }
    assert.ok(Math.abs(qout / qin - 1) < 1e-3, `out ${qout} in ${qin}`);
    // Pressure gradient between 40 % and 80 % of the length against Poiseuille's 8 μ Q / (π R⁴).
    const mean = (a0: number, a1: number) => {
      let s = 0, v = 0;
      for (let c = 0; c < m.nc; c++) {
        const a = m.cx[3 * c] * ax[0] + m.cx[3 * c + 1] * ax[1] + m.cx[3 * c + 2] * ax[2];
        if (a >= a0 && a < a1) { s += r.p[c] * m.vol[c]; v += m.vol[c]; }
      }
      return s / v;
    };
    const dp = (mean(0.4 * L - 0.25, 0.4 * L + 0.25) - mean(0.8 * L - 0.25, 0.8 * L + 0.25)) / (0.4 * L);
    const exact = 8 * mu * (qin / rho) / (Math.PI * R ** 4);
    console.log(`tube ${name}: ${m.nc} cells, ${r.iterations} iterations, dp/dx ${dp.toFixed(4)} exact ${exact.toFixed(4)} (${((dp / exact - 1) * 100).toFixed(1)} %), Q ${qin.toFixed(4)}`);
    assert.ok(Math.abs(dp / exact - 1) < 0.08, `pressure gradient ${dp} against ${exact}`);
  });
}

test("a hole in the tube wall is a leak with a path to the outside", () => {
  const R = 0.5, t = 0.2, L = 4, ax: [number, number, number] = [1, 0, 0];
  const rg = internalRegion(tube(R, t, L, ax, 0.2), lidsOf(R, L, ax), { ...boxOf(R, t, L, ax), h: 0.25, wallLevel: 1 });
  assert.ok(rg.leak && rg.leak.length >= 6);
  // The path passes through the hole: some point of it lies in the wall's shell near the middle.
  let through = false;
  for (let i = 0; i < rg.leak!.length; i += 3) {
    const r = Math.hypot(rg.leak![i + 1], rg.leak![i + 2]);
    if (r > R - 0.15 && r < R + t + 0.15 && Math.abs(rg.leak![i] - L / 2) < 0.4) through = true;
  }
  assert.ok(through);
});

test("a missing lid is a leak; a closed bubble in the wall is a pocket", () => {
  const R = 0.5, t = 0.4, L = 4, ax: [number, number, number] = [1, 0, 0], solid = tube(R, t, L, ax);
  const open = internalRegion(solid, lidsOf(R, L, ax).slice(0, 1), { ...boxOf(R, t, L, ax), h: 0.25, wallLevel: 1 });
  assert.ok(open.leak);
  const bubble = (x: number, y: number, z: number) => solid(x, y, z) && Math.hypot(x - 2, y - 0.7, z) > 0.13;
  const rg = internalRegion(bubble, lidsOf(R, L, ax), { ...boxOf(R, t, L, ax), h: 0.25, wallLevel: 2 });
  assert.equal(rg.leak, undefined);
  assert.equal(rg.pockets, 1);
  assert.ok(Math.abs(rg.pocketVolume / (4 / 3 * Math.PI * 0.13 ** 3) - 1) < 0.15, `pocket ${rg.pocketVolume}`);
});

test("internal region behind a wall thinner than the cells: closes with thin-wall splitting, leaks without", () => {
  // a tube of wall t = h/20 (a 2 mm sheet in a 40 mm cell): a cell holding the sheet has fluid of both sides
  const R = 0.5, t = 0.0125, L = 4, ax: [number, number, number] = [1, 0, 0];
  const o = { ...boxOf(R, t, L, ax), h: 0.25, wallLevel: 1 };
  const open = internalRegion(tube(R, t, L, ax), lidsOf(R, L, ax), o);
  assert.ok(open.leak, "the plain grid joins the two sides of the sheet");
  // the walls' box test (a mesh body's `hint` in the app): does the box meet the shell R..R+t?
  const cut = (lo: number[], hi: number[]) => {
    if (hi[0] < 0 || lo[0] > L) return false;
    const near = Math.hypot(Math.max(lo[1], 0, -hi[1]), Math.max(lo[2], 0, -hi[2]));
    const far = Math.hypot(Math.max(Math.abs(lo[1]), Math.abs(hi[1])), Math.max(Math.abs(lo[2]), Math.abs(hi[2])));
    return near <= R + t && far >= R;
  };
  const rg = internalRegion(tube(R, t, L, ax), lidsOf(R, L, ax), { ...o, thin: 3, cut });
  assert.equal(rg.leak, undefined);
  const V = Math.PI * R * R * L;
  assert.ok(Math.abs(rg.volume / V - 1) < 0.03, `volume ${rg.volume} of ${V}`);
  // the quick region check: cells holding the sheet are left out, none is split
  const quick = internalRegion(tube(R, t, L, ax), lidsOf(R, L, ax), { ...o, thinClose: true, cut });
  assert.equal(quick.leak, undefined);
  assert.ok(quick.mesh.vol.length <= open.mesh.vol.length, `cells ${quick.mesh.vol.length} of ${open.mesh.vol.length}`);
  assert.ok(quick.volume < V && quick.volume > 0.5 * V, `volume ${quick.volume} of ${V}`);
});

test("thin-walled box with a small round hole and a long slot: the region closes (the slot's plate covers its long sides)", () => {
  // The fan test chamber in small: cells are sized by the round hole, so the slot is many cells long and its
  // plate, grown by a cell, must reach a cell past its long sides as well.
  const W = 20, H = 14, D = 6, t = 0.2, R = 0.9, sy = 6, sz = 0.93;
  const solid = (x: number, y: number, z: number) => {
    if (Math.abs(x) > W / 2 || Math.abs(y) > H / 2 || z < 0 || z > D) return false;
    if (Math.abs(x) < W / 2 - t && Math.abs(y) < H / 2 - t && z > t && z < D - t) return false;
    if (z > D - t && Math.hypot(x + 6, y) < R) return false;
    if (x > W / 2 - t && Math.abs(y) < sy && Math.abs(z - D / 2) < sz) return false;
    return true;
  };
  const pts = new Float64Array([W / 2, -sy, D / 2 - sz, W / 2, sy, D / 2 - sz, W / 2, sy, D / 2 + sz, W / 2, -sy, D / 2 + sz]);
  const slot = { o: [W / 2, 0, D / 2] as [number, number, number], n: [1, 0, 0] as [number, number, number], r: Math.hypot(sy, sz), area: 4 * sy * sz, pts };
  const h = 2 * R / 6, on = lidWithin(slot, 1e-6), plate = lidWithin(slot, h);
  const lids: Lid[] = [{ o: [-6, 0, D], n: [0, 0, 1], r: R + 1e-6 }, { o: slot.o, n: slot.n, within: on, cover: plate }];
  const rg = internalRegion(solid, lids, { lo: [-W / 2, -H / 2, 0], hi: [W / 2, H / 2, D], h, wallLevel: 1 });
  assert.equal(rg.leak, undefined, rg.leak && Array.from(rg.leak, v => v.toFixed(2)).join(" "));
  const V = (W - 2 * t) * (H - 2 * t) * (D - 2 * t);
  assert.ok(Math.abs(rg.volume / V - 1) < 0.02, `volume ${rg.volume} of ${V}`);
  assert.ok(Math.abs(rg.lidArea[1] / (4 * sy * sz) - 1) < 0.03, `slot ${rg.lidArea[1]}`);
});
