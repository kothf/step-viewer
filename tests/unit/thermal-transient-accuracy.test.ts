// Transient thermal accuracy (FRS-thermal TH4, test list /mnt/project-files/tests/transient-thermal-tests.md, X2..X10):
// cool-down, a face suddenly held at a temperature, a film at Bi ≈ 1, a ramped heater, the energy over a run, the
// steady end and a small rise, each against its closed-form answer.
import { test } from "node:test";
import assert from "node:assert/strict";
import { solveThermal, transientThermal, type ThermalProblem } from "../../src/sim/thermal";
import { profileFactor, profileBreaks, profileStep, type PowerProfile } from "../../src/sim/transient";

function rectFace(axis: number, at: number, lo: number[], hi: number[], out: boolean): number[] {
  const a1 = (axis + 1) % 3, a2 = (axis + 2) % 3;
  const P = (u: number, v: number) => { const p = [0, 0, 0]; p[axis] = at; p[a1] = u; p[a2] = v; return p; };
  const A = P(lo[a1], lo[a2]), B = P(hi[a1], lo[a2]), C = P(hi[a1], hi[a2]), D = P(lo[a1], hi[a2]);
  return out ? [...A, ...B, ...C, ...A, ...C, ...D] : [...A, ...C, ...B, ...A, ...D, ...C];
}
const boxOf = (lo: number[], hi: number[]) => (x: number, y: number, z: number) => x >= lo[0] && x <= hi[0] && y >= lo[1] && y <= hi[1] && z >= lo[2] && z <= hi[2];
const skinOf = (lo: number[], hi: number[]) => [0, 1, 2].flatMap(a => [...rectFace(a, lo[a], lo, hi, false), ...rectFace(a, hi[a], lo, hi, true)]);

// aluminium: 200 W/(m·K), 2.7 g/cm³, 900 J/(kg·K)
const k = 0.2, rc = 2.7e-6 * 900, alpha = k / rc;

// ---- a small block (Bi ≪ 1): lumped ----
const lo = [0, 0, 0], hi = [40, 10, 10], A = 1800, V = 4000, h = 1e-5;
const block: ThermalProblem = { lo, hi, inside: boxOf(lo, hi), h: 10, p: 2, k, sinks: [{ tris: skinOf(lo, hi), h, ambient: 20 }], sources: [] };
const tau = (rc * V) / (h * A);

function run(pb: ThermalProblem, t0: number, times: number[], prof?: PowerProfile, at: number[] = [20, 5, 5]) {
  const got: number[] = [], put: number[] = [], out: number[] = [];
  const r = transientThermal(pb, {
    rc: [rc], t0, times, factor: (_i, t) => profileFactor(prof, t), breaks: profileBreaks(prof),
    ...(prof && Number.isFinite(profileStep(prof, times[times.length - 1])) ? { maxStep: profileStep(prof, times[times.length - 1]) } : {}),
    frame: (_k, _t, sample, flows, applied) => { got.push(sample(at).temp[0]); put.push(applied); out.push(flows.reduce((a, f) => a + f.out, 0)); },
  });
  return { got, put, out, r };
}

test("X2: a hot block with no heater cools down along the lumped exponential", () => {
  const times = Array.from({ length: 21 }, (_v, i) => (i * 3 * tau) / 20);
  const { got } = run(block, 120, times);
  times.forEach((t, i) => {
    const want = 20 + 100 * Math.exp(-t / tau);
    assert.ok(Math.abs(got[i] - want) <= 0.02 * 100, `t ${t.toFixed(0)}: ${got[i]} vs ${want}`);
  });
});

test("X6: a heater ramped up by a table follows the lumped answer of a ramp", () => {
  const P = 1, rise = P / (h * A), Tr = tau, prof: PowerProfile = { kind: "table", pts: [[0, 0], [Tr, 1]] };
  const end = 3 * tau, times = Array.from({ length: 31 }, (_v, i) => (i * end) / 30);
  const { got } = run({ ...block, sources: [{ power: P }] }, 20, times, prof);
  const at = (t: number) => {
    const ramp = (s: number) => (rise / Tr) * (s - tau * (1 - Math.exp(-s / tau)));
    if (t <= Tr) return 20 + ramp(t);
    return 20 + rise + (ramp(Tr) - rise) * Math.exp(-(t - Tr) / tau);
  };
  times.forEach((t, i) => assert.ok(Math.abs(got[i] - at(t)) <= 0.02 * rise, `t ${t.toFixed(0)}: ${got[i]} vs ${at(t)}`));
});

test("X7: the heat put in less the heat taken away over a run is what the block stored", () => {
  const P = 1, end = 2 * tau, times = Array.from({ length: 81 }, (_v, i) => (i * end) / 80);
  const { got, put, out, r } = run({ ...block, sources: [{ power: P }] }, 20, times);
  let net = 0;
  for (let i = 1; i < times.length; i++) net += 0.5 * ((put[i] - out[i]) + (put[i - 1] - out[i - 1])) * (times[i] - times[i - 1]);
  const stored = r.capacity * (got[got.length - 1] - 20);
  assert.ok(Math.abs(net - stored) <= 0.01 * stored, `net ${net} vs stored ${stored}`);
});

test("X9: a long run ends at the steady temperature", () => {
  const P = 1, end = 12 * tau, times = Array.from({ length: 13 }, (_v, i) => (i * end) / 12);
  const { got } = run({ ...block, sources: [{ power: P }] }, 20, times);
  const s = solveThermal({ ...block, sources: [{ power: P }] }).temp(20, 5, 5);
  assert.ok(Math.abs(got[got.length - 1] - s) <= 0.005 * (s - 20), `end ${got[got.length - 1]} vs steady ${s}`);
});

test("X10: a heater giving only a small rise is still stepped finely enough (2 % of the rise)", () => {
  const P = 0.02, rise = P / (h * A), end = 3 * tau, times = Array.from({ length: 31 }, (_v, i) => (i * end) / 30);
  assert.ok(rise < 2);
  const { got } = run({ ...block, sources: [{ power: P }] }, 20, times);
  times.forEach((t, i) => {
    const want = 20 + rise * (1 - Math.exp(-t / tau));
    assert.ok(Math.abs(got[i] - want) <= 0.02 * rise, `t ${t.toFixed(0)}: ${got[i]} vs ${want}`);
  });
});

// ---- a slab 40 mm thick along x, insulated but for its x = 0 face: conduction inside matters ----
const L = 40, slo = [0, 0, 0], shi = [L, 10, 10];
const face0 = rectFace(0, 0, slo, shi, false);
const slab = (sink: ThermalProblem["sinks"][0]): ThermalProblem => ({ lo: slo, hi: shi, inside: boxOf(slo, shi), h: 5, p: 3, k, sinks: [sink], sources: [] });

test("X3: a face suddenly held at 100 °C heats a slab as the Fourier series says", () => {
  const Ts = 100, T0 = 20, fo = (t: number) => (alpha * t) / (L * L);
  const series = (x: number, t: number) => {
    let s = 0;
    for (let n = 0; n < 60; n++) { const m = ((2 * n + 1) * Math.PI) / 2; s += (2 / m) * Math.sin((m * x) / L) * Math.exp(-m * m * fo(t)); }
    return Ts + (T0 - Ts) * s;
  };
  const times = [0, 5, 10, 20, 40, 60];
  const far: number[] = [], mid: number[] = [];
  transientThermal(slab({ tris: face0, temp: Ts }), {
    rc: [rc], t0: T0, times, factor: () => 1,
    frame: (_k, _t, sample) => { far.push(sample([L, 5, 5]).temp[0]); mid.push(sample([L / 2, 5, 5]).temp[0]); },
  });
  times.forEach((t, i) => {
    if (fo(t) < 0.1) return;
    assert.ok(Math.abs(far[i] - series(L, t)) <= 0.02 * (Ts - T0), `far t ${t}: ${far[i]} vs ${series(L, t)}`);
    assert.ok(Math.abs(mid[i] - series(L / 2, t)) <= 0.02 * (Ts - T0), `mid t ${t}: ${mid[i]} vs ${series(L / 2, t)}`);
  });
});

test("X4: a film with Bi = 1 heats a slab as the series with λ tan λ = Bi says", () => {
  const Bi = 1, hc = (Bi * k) / L, Tinf = 100, T0 = 20, fo = (t: number) => (alpha * t) / (L * L);
  const lams: number[] = [];
  for (let n = 0; n < 40; n++) {
    let a = n * Math.PI + 1e-9, b = n * Math.PI + Math.PI / 2 - 1e-9;
    for (let it = 0; it < 200; it++) { const m = (a + b) / 2; if (m * Math.tan(m) - Bi > 0) b = m; else a = m; }
    lams.push((a + b) / 2);
  }
  // x measured from the insulated face (x = L in the model)
  const series = (xFromHeld: number, t: number) => {
    const xi = (L - xFromHeld) / L;
    let s = 0;
    for (const l of lams) s += ((4 * Math.sin(l)) / (2 * l + Math.sin(2 * l))) * Math.cos(l * xi) * Math.exp(-l * l * fo(t));
    return Tinf + (T0 - Tinf) * s;
  };
  const times = [0, 10, 20, 40, 80, 160];
  const far: number[] = [], near: number[] = [];
  transientThermal(slab({ tris: face0, h: hc, ambient: Tinf }), {
    rc: [rc], t0: T0, times, factor: () => 1,
    frame: (_k, _t, sample) => { far.push(sample([L, 5, 5]).temp[0]); near.push(sample([0, 5, 5]).temp[0]); },
  });
  times.forEach((t, i) => {
    if (fo(t) < 0.1) return;
    assert.ok(Math.abs(far[i] - series(L, t)) <= 0.03 * (Tinf - T0), `far t ${t}: ${far[i]} vs ${series(L, t)}`);
    assert.ok(Math.abs(near[i] - series(0, t)) <= 0.03 * (Tinf - T0), `near t ${t}: ${near[i]} vs ${series(0, t)}`);
  });
});
