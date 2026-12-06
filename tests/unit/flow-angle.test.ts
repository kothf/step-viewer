// Flow analysis: wind at an angle in the wind tunnel (src/flow/tunnel.ts, FR-FTUN-001): the wind's own axes,
// the shadow along it, what the angles do to the box and the symmetry plane, and a box in a crosswind against
// the same box turned in a straight wind.
import { test } from "node:test";
import assert from "node:assert/strict";
import { boxTris, sphereTris } from "../../src/flow/cases";
import { fieldOf, modelBox, planeSlice, streamlines, surfaceValues, type FlowSolution } from "../../src/flow/plots";
import { parseAngle, symmetryFits, tunnelAngle } from "../../src/flow/study";
import { TUNNEL_SIZE, angleProblem, runTunnel, symmetryProblem, tunnelBox, windAxes, windShadow, type TunnelSetup } from "../../src/flow/tunnel";

const setup: TunnelSetup = { wind: { axis: 0, sign: 1 }, up: { axis: 2, sign: 1 }, ground: "none", size: TUNNEL_SIZE };
const near = (a: number, b: number, tol = 1e-12) => Math.abs(a - b) <= tol;
const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

test("the wind's axes: attack tilts it towards up, slip towards up × wind; the three stay square", () => {
  const z = windAxes(setup);
  assert.deepEqual([z.wind, z.lift, z.side], [[1, 0, 0], [0, 0, 1], [0, 1, 0]]);
  const a = windAxes({ ...setup, angle: { attack: 30, slip: 0 } });
  assert.ok(near(a.wind[0], Math.cos(Math.PI / 6)) && near(a.wind[2], 0.5) && near(a.wind[1], 0));
  assert.ok(near(a.lift[0], -0.5, 1e-9) && near(a.lift[2], Math.cos(Math.PI / 6), 1e-9));
  const b = windAxes({ ...setup, angle: { attack: 0, slip: 20 } });
  assert.ok(near(b.wind[1], Math.sin(20 * Math.PI / 180)) && near(b.lift[2], 1) && near(b.side[1], Math.cos(20 * Math.PI / 180), 1e-9));
  const c = windAxes({ wind: { axis: 1, sign: -1 }, up: { axis: 0, sign: 1 }, angle: { attack: 12, slip: -33 } });
  for (const [p, q] of [[c.wind, c.lift], [c.wind, c.side], [c.lift, c.side]]) assert.ok(Math.abs(dot(p, q)) < 1e-12);
  for (const p of [c.wind, c.lift, c.side]) assert.ok(near(dot(p, p), 1, 1e-12));
});

test("angles: up to 45°, no attack over a ground; a study drops the attack over a ground and reads typed degrees", () => {
  assert.equal(angleProblem({ ...setup, angle: { attack: 10, slip: -45 } }), "");
  assert.equal(angleProblem({ ...setup, angle: { attack: 46, slip: 0 } }), "range");
  assert.equal(angleProblem({ ...setup, ground: "fixed", angle: { attack: 5, slip: 0 } }), "ground");
  assert.equal(angleProblem({ ...setup, ground: "fixed", angle: { attack: 0, slip: 15 } }), "");
  assert.deepEqual(tunnelAngle({ ground: "moving", angle: { attack: 5, slip: 10 } }), { attack: 0, slip: 10 });
  assert.equal(tunnelAngle({ ground: "moving", angle: { attack: 5, slip: 0 } }), undefined);
  assert.equal(parseAngle("5"), 5); assert.equal(parseAngle(" -2,5 ° "), -2.5); assert.equal(parseAngle("7 deg"), 7); assert.equal(parseAngle("fast"), null);
});

test("a symmetry plane must hold the wind: a crosswind rules out the plane across it, an angle of attack the level one", () => {
  const lo = [-50, -50, -50], hi = [50, 50, 50];
  assert.equal(symmetryProblem({ ...setup, symmetry: { axis: 1, at: 0 }, angle: { attack: 10, slip: 0 } }, lo, hi), "");
  assert.equal(symmetryProblem({ ...setup, symmetry: { axis: 1, at: 0 }, angle: { attack: 0, slip: 10 } }, lo, hi), "wind");
  assert.equal(symmetryProblem({ ...setup, symmetry: { axis: 2, at: 0 }, angle: { attack: 10, slip: 0 } }, lo, hi), "wind");
  assert.ok(symmetryFits({ ...setup, angle: { attack: 10, slip: 0 } }, 1) && !symmetryFits({ ...setup, angle: { attack: 0, slip: 10 } }, 1));
  // over a ground the attack is not used, so the level plane's rule is the ground's
  assert.ok(symmetryFits({ ...setup, ground: "fixed", angle: { attack: 10, slip: 0 } }, 1));
});

test("the tunnel gives the wake room where the wind carries it; the shadow is taken along the wind", () => {
  const lo = [-50, -20, -10], hi = [50, 20, 10], L = 100;
  const b0 = tunnelBox(lo, hi, setup), b = tunnelBox(lo, hi, { ...setup, angle: { attack: 0, slip: 30 } });
  assert.equal(b0.hi[1], 20 + 3 * L);
  assert.ok(near(b.hi[1], 20 + 8 * 0.5 * L, 1e-9) && b.lo[1] === b0.lo[1] && b.hi[2] === b0.hi[2] && b.hi[0] === b0.hi[0]);
  const tris = boxTris(lo, hi), s0 = windShadow(tris, setup), s = windShadow(tris, { ...setup, angle: { attack: 0, slip: 30 } });
  assert.ok(Math.abs(s0.area / (40 * 20) - 1) < 5e-3 && near(s0.length, 100));
  // a box turned 30° shows its front and its flank: 20 × (40 cos + 100 sin)
  const want = 20 * (40 * Math.cos(Math.PI / 6) + 100 * 0.5);
  assert.ok(Math.abs(s.area / want - 1) < 5e-3, `shadow ${s.area} against ${want}`);
  assert.ok(near(s.length, 100 * Math.cos(Math.PI / 6) + 40 * 0.5, 1e-9));
});

test("a sphere in a wind at 20° of side-slip and 15° of attack: the drag of the straight wind within 3 %, no lift or side force", () => {
  const D = 100, lo = [-D / 2, -D / 2, -D / 2], hi = [D / 2, D / 2, D / 2], speed = 1, rho = 1, mu = rho * speed * D * 1e-3 / 100;
  const inp = { ...setup, tris: sphereTris(D), lo, hi, speed, rho, mu, level: 1 };
  const a = runTunnel(inp), b = runTunnel({ ...inp, angle: { attack: 15, slip: 20 } });
  console.log(`sphere Re 100 level 1: straight Cd ${a.cd.toFixed(4)}; at an angle Cd ${b.cd.toFixed(4)}, Cl ${b.cl.toFixed(4)}, Cs ${b.cs.toFixed(4)}, ${b.cells} cells, ${b.iterations} iterations`);
  assert.ok(a.converged && b.converged);
  assert.ok(Math.abs(b.cd / a.cd - 1) < 0.03, `Cd ${b.cd} against ${a.cd}`);
  assert.ok(Math.abs(b.cl) < 0.03 && Math.abs(b.cs) < 0.03);
  assert.ok(Math.abs(b.frontal / a.frontal - 1) < 5e-3 && Math.abs(b.length / a.length - 1) < 5e-3);
});

test("a box in a 20° crosswind is solved as the same box turned 20° in a straight wind: the same forces", () => {
  const lo = [-50, -20, -20], hi = [50, 20, 20], beta = 20 * Math.PI / 180, speed = 1, rho = 1, mu = rho * speed * 0.1 / 100;
  const tris = boxTris(lo, hi), turned = new Float64Array(tris.length), c = Math.cos(beta), s = Math.sin(beta);
  // turned by −β about up: the straight wind then meets it as the crosswind meets the first
  const tlo = [Infinity, Infinity, -20], thi = [-Infinity, -Infinity, 20];
  for (let i = 0; i < tris.length; i += 3) {
    turned[i] = c * tris[i] + s * tris[i + 1]; turned[i + 1] = -s * tris[i] + c * tris[i + 1]; turned[i + 2] = tris[i + 2];
    for (let a = 0; a < 2; a++) { tlo[a] = Math.min(tlo[a], turned[i + a]); thi[a] = Math.max(thi[a], turned[i + a]); }
  }
  const base = { ...setup, speed, rho, mu, level: Number(process.env.ANG_LEVEL ?? 1), area: 0.04 * 0.04, length: 0.1 };
  const a = runTunnel({ ...base, tris, lo, hi, angle: { attack: 0, slip: 20 } }), b = runTunnel({ ...base, tris: turned, lo: tlo, hi: thi });
  console.log(`box at 20°: crosswind Cd ${a.cd.toFixed(4)} Cs ${a.cs.toFixed(4)} (${a.cells} cells); turned Cd ${b.cd.toFixed(4)} Cs ${b.cs.toFixed(4)} (${b.cells} cells)`);
  // since 1.857.0 a wind at an angle turns the model, so both runs solve the same grid
  assert.ok(Math.abs(a.cd / b.cd - 1) < 1e-6, `Cd ${a.cd} against ${b.cd}`);
  assert.ok(Math.abs(b.cs) > 0.2 && Math.abs(a.cs / b.cs - 1) < 1e-6, `Cs ${a.cs} against ${b.cs}`);
  assert.ok(Math.abs(a.frontal / b.frontal - 1) < 0.01);
});

test("a plate at 10° of attack: forces come back in model axes, plots are taken and given in model axes", () => {
  const lo = [-50, -40, -4], hi = [50, 40, 4], speed = 1, rho = 1, mu = rho * speed * 0.1 / 100;
  let sol: FlowSolution | undefined;
  const r = runTunnel({ ...setup, tris: boxTris(lo, hi), lo, hi, speed, rho, mu, level: 1, angle: { attack: 10, slip: 0 } }, () => {}, s => { sol = s; });
  const ax = windAxes({ ...setup, angle: { attack: 10, slip: 0 } });
  assert.ok(r.lift > 0 && r.cl > 0.1, `lift ${r.lift}`);
  assert.ok(near(dot(r.force, ax.wind), r.drag, 1e-9 * Math.abs(r.drag) + 1e-15) && near(dot(r.force, ax.lift), r.lift, 1e-9 * Math.abs(r.lift) + 1e-15));
  assert.deepEqual(r.about, [0, 0, 0]);
  // the tunnel's box holds the model in model axes
  for (let a = 0; a < 3; a++) assert.ok(r.box.lo[a] < lo[a] && r.box.hi[a] > hi[a]);
  assert.ok(sol?.turn, "the solution says how the model was turned");
  const f = fieldOf(sol!), mb = modelBox(f);
  assert.ok(Math.abs(mb.lo[0] * 1e3 - r.box.lo[0]) < 1e-6 && Math.abs(mb.hi[2] * 1e3 - r.box.hi[2]) < 1e-6);
  // a slice across the span: far ahead of the plate the air runs along the tilted wind
  const sl = planeSlice(f, 1, 0, 80, { lo: [-0.3, -0.1, -0.2], hi: [0.3, 0.1, 0.2] });
  const i = Math.floor(sl.nb / 2) * sl.na + 2, ang = Math.atan2(sl.va[i], sl.vb[i]) * 180 / Math.PI; // across y: a = z, b = x
  assert.ok(Math.abs(ang - 10) < 2, `air ahead runs at ${ang}°`);
  // a streamline started ahead and below goes up along the wind, in model axes
  const st = streamlines(f, Float32Array.from([-0.2, 0.02, -0.06]), {});
  const n = st.counts[0], z0 = st.pts[2], x1 = st.pts[4 * (n - 1)], z1 = st.pts[4 * (n - 1) + 2];
  assert.ok(n > 5 && x1 > -0.1 && z1 > z0, `streamline ${n} points to ${x1}, ${z1}`);
  // pressure on the plate's faces in model axes: higher on the lower face (the one the wind meets)
  const sv = surfaceValues(f, Float32Array.from([0, 0, 0.004, 0, 0, -0.004]), Float32Array.from([0, 0, 1, 0, 0, -1]));
  assert.ok(Number.isFinite(sv.p[0]) && sv.p[1] > sv.p[0], `top ${sv.p[0]} bottom ${sv.p[1]}`);
});
