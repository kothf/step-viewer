// A heatsink with dense fins in still air (FRS-thermal FR-TBC-004, FR-TBC-006): the air between fins 2 mm apart
// rises slowly (parallel plate channel, Bar-Cohen & Rohsenow) and the fins mostly see each other, so radiation leaves
// only through the envelope. Treated as lone plates the sink read three times too cool.
import { test } from "node:test";
import assert from "node:assert/strict";
import { newStudy } from "../../src/sim/types";
import { runThermal, studyProblem, surfaceViews, thermalSetup, type SimBody } from "../../src/sim/run";
import { naturalH, SIGMA, KELVIN } from "../../src/sim/thermal";

// comb: back plate 0..W along x, 0..B along y, fins t thick every p from B to D, all H tall along z (up)
const W = 59, B = 4, D = 29, H = 40, N = 20, T = 1, P = 3;
function comb(): SimBody {
  const tris: number[] = [], face: number[] = [], names: string[] = [];
  const add = (name: string, q: number[][]) => {
    let i = names.indexOf(name);
    if (i < 0) { names.push(name); i = names.length - 1; }
    // quad a b c d, counter-clockwise seen from outside
    tris.push(...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]);
    face.push(i, i);
  };
  // outline in xy, counter-clockwise
  const out: number[][] = [[0, 0], [W, 0], [W, B]];
  for (let i = N - 1; i >= 0; i--) { const x0 = i * P, x1 = x0 + T; out.push([x1, B], [x1, D], [x0, D], [x0, B]); }
  out.pop(); out.push([0, B]);
  const pts = out.filter((p, i) => i === 0 || p[0] !== out[i - 1][0] || p[1] !== out[i - 1][1]);
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const name = a[1] === 0 && b[1] === 0 ? "back" : "side";
    add(name, [[a[0], a[1], 0], [b[0], b[1], 0], [b[0], b[1], H], [a[0], a[1], H]]);
  }
  // caps: the plate and each fin as rectangles
  const rects = [[0, 0, W, B], ...Array.from({ length: N }, (_, i) => [i * P, B, i * P + T, D])];
  for (const [x0, y0, x1, y1] of rects) {
    add("top", [[x0, y0, H], [x1, y0, H], [x1, y1, H], [x0, y1, H]]);
    add("bottom", [[x0, y0, 0], [x0, y1, 0], [x1, y1, 0], [x1, y0, 0]]);
  }
  return { tris: Float64Array.from(tris), face: Int32Array.from(face), names, lo: [0, 0, 0], hi: [W, D, H] };
}

test("the fins see each other: gap across the channel and little sky", () => {
  const b = comb(), v = surfaceViews(b), side = b.names.indexOf("side"), back = b.names.indexOf("back");
  // "side" holds fin walls (gap 2) and the outer walls (none): the median falls on a fin wall
  assert.ok(Math.abs(v.gap[side] - (P - T)) < 0.05, `gap ${v.gap[side]}`);
  assert.equal(v.gap[back], 0);
  assert.ok(v.sky[side] < 0.5, `sky ${v.sky[side]}`);
  assert.ok(v.sky[back] > 0.99, `back sky ${v.sky[back]}`);
});

test("a narrow upright channel cools far less than a lone plate, a wide one the same", () => {
  const lone = naturalH(0, 50, 40, 10), narrow = naturalH(0, 50, 40, 10, 2), wide = naturalH(0, 50, 40, 10, 40);
  assert.ok(narrow < 0.25 * lone, `${narrow} against ${lone}`);
  assert.ok(wide > 0.98 * lone);
  // horizontal faces are left as they were
  assert.equal(naturalH(1, 50, 40, 10, 2), naturalH(1, 50, 40, 10));
});

/** The hand estimate: the fins at one temperature, channel walls by the parallel plate correlation, the rest as lone plates, radiation from the envelope only. */
function handRise(Q: number, amb: number, eps: number, gap: number) {
  const chan = 2 * (N - 1) * (D - B) * H, floors = (N - 1) * (P - T) * H, outer = 2 * D * H, tips = N * T * H, cap = W * B + N * T * (D - B);
  const env = W * H + 2 * D * H + 2 * W * D;
  let lo = 0.1, hi = 500;
  for (let k = 0; k < 80; k++) {
    const dt = (lo + hi) / 2, t = amb + dt + KELVIN, a = amb + KELVIN;
    const q = (naturalH(0, dt, H, 5, gap) * chan + naturalH(0, dt, H, 5) * (floors + outer + tips) + (naturalH(1, dt, H, 5) + naturalH(-1, dt, H, 5)) * cap) * dt
      + eps * SIGMA * env * (t ** 4 - a ** 4);
    if (q > Q) hi = dt; else lo = dt;
  }
  return (lo + hi) / 2;
}

test("finned heatsink in still air: the rise of a fin array, not of lone plates", () => {
  const b = comb(), Q = 5, amb = 25, eps = 0.85;
  const st = newStudy([], "thermal");
  st.settings.ambient = amb;
  st.loads.push({ id: "l1", type: "heat", faces: [{ name: "back" }], value: { v: Q } });
  const all = [{ name: "side" }, { name: "top" }, { name: "bottom" }];
  st.supports.push({ id: "s1", type: "conv", faces: all, natural: true, h: 10 });
  st.supports.push({ id: "s2", type: "rad", faces: all, emis: eps });
  const mat = { name: "Al", E: 0, nu: 0, rho: 0 };
  const pos = new Float32Array([0, 0, 20, W / 2, D, 20]), nrm = new Float32Array([0, -1, 0, 0, 1, 0]);
  const setup = thermalSetup(st, b);
  assert.deepEqual(setup.problems, []);
  const r = [...runThermal({ body: b, mat, problem: studyProblem(st, b), passes: 2, energyTol: 0, pos, nrm, thermal: { k: 0.2, setup } })].at(-1)!;
  const rise = r.thermal!.max - amb, want = handRise(Q, amb, eps, P - T), lone = handRise(Q, amb, eps, 0);
  console.log(`fins: rise ${rise.toFixed(1)} K, hand ${want.toFixed(1)} K, as lone plates ${lone.toFixed(1)} K`);
  assert.ok(Math.abs(rise / want - 1) < 0.25, `rise ${rise} against ${want}`);
  assert.ok(rise > 1.5 * lone, `rise ${rise} against lone plates ${lone}`);
});
