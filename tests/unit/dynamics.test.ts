// Dynamic motion studies of FRS-mechanisms DY1 (AT-DY1-1…8): the simulator against closed forms.
import { test } from "node:test";
import assert from "node:assert/strict";
import { simulate, G0, type DynBody, type DynInput } from "../../src/motion/dynamics";
import { IDENTITY, applyPoint, rotation, translation } from "../../src/asm/math";
import type { Geo } from "../../src/asm/solver";
import type { AsmDoc, Mate, Tf } from "../../src/asm/types";
import type { PartDoc, V3 } from "../../src/model/types";

const stub = { schema: 1, kind: "part", id: "x", name: "x", units: { length: "mm", decimals: 2 }, props: {}, rollback: null, features: [] } as unknown as PartDoc;
const deg = Math.PI / 180;
type Geos = Record<string, Record<string, Geo>>;
const asm = (parts: string[], comps: { id: string; part: string; tf: Tf; fixed?: boolean }[], mates: Mate[]): AsmDoc => ({
  schema: 1, kind: "assembly", id: "a", name: "A", units: { length: "mm", decimals: 2 },
  parts: Object.fromEntries(parts.map(p => [p, { name: p, file: `${p}.mcadprt`, doc: stub }])),
  components: comps.map(c => ({ ...c, name: `${c.part}<1>` })), mates,
});
const M = (id: string, type: Mate["type"], a: [string, string], b: [string, string], more: Partial<Mate> = {}): Mate => ({ id, name: id, type, a: { comp: a[0], face: a[1] }, b: { comp: b[0], face: b[1] }, ...more });
const geoOf = (g: Geos) => (part: string, face: string) => g[part]?.[face] ?? null;

/** Pendulum: a body turning about the Z axis through the origin, centre of mass d below it (−Y), started at a0. */
// AT-DY1-1…3 bar: steel 7850 kg/m³, 300 (Y) × 20 (X) × 10 (Z) mm, pivot on Z 10 mm from one end.
const BAR_M = 7850e-9 * 300 * 20 * 10, BAR_D = 140, BAR_IC = (BAR_M * (300 * 300 + 20 * 20)) / 12, BAR_IP = BAR_IC + BAR_M * BAR_D * BAR_D;
function pendulum(a0: number, d: number, Ic: number, duration: number, fps = 400, more: Partial<DynInput> = {}) {
  const g: Geos = {
    base: { pin: { k: "axis", p: [0, 0, 0], d: [0, 0, 1], r: 5 }, face: { k: "plane", p: [0, 0, 0], n: [0, 0, 1] } },
    rod: { hole: { k: "axis", p: [0, 0, 0], d: [0, 0, 1], r: 5 }, face: { k: "plane", p: [0, 0, 0], n: [0, 0, -1] } },
  };
  const doc = asm(["base", "rod"], [
    { id: "b", part: "base", tf: IDENTITY, fixed: true },
    { id: "r", part: "rod", tf: rotation([0, 0, 0], [0, 0, 1], a0) },
  ], [M("axis", "concentric", ["b", "pin"], ["r", "hole"]), M("flat", "coincident", ["b", "face"], ["r", "face"])]);
  const bodies: Record<string, DynBody> = { r: { mass: BAR_M, com: [0, -d, 0], inertia: [(BAR_M * (300 * 300 + 100)) / 12, (BAR_M * (400 + 100)) / 12, Ic, 0, 0, 0] } };
  return simulate({ doc, geo: geoOf(g), size: 2 * d, bodies, gravity: [0, -G0, 0], duration, fps, ...more });
}
const angleOf = (tf: Tf, d: number) => { const p = applyPoint(tf, [0, -d, 0]); return Math.atan2(p[0], -p[1]); };
/** Period from the times the angle crosses zero (interpolated), going the same way. */
function period(ts: number[], a: number[]) {
  const ups: number[] = [];
  for (let i = 1; i < a.length; i++) if (a[i - 1] < 0 && a[i] >= 0) ups.push(ts[i - 1] + ((ts[i] - ts[i - 1]) * -a[i - 1]) / (a[i] - a[i - 1]));
  assert.ok(ups.length >= 2, "two upward crossings");
  return (ups[ups.length - 1] - ups[0]) / (ups.length - 1);
}
/** Exact pendulum period factor for amplitude a (complete elliptic integral by the AGM). */
const ellip = (a: number) => { let x = 1, y = Math.cos(a / 2); for (let i = 0; i < 30; i++) [x, y] = [(x + y) / 2, Math.sqrt(x * y)]; return 1 / x; };

test("AT-DY1-1: small-swing pendulum period", () => {
  const d = BAR_D, Ic = BAR_IC, Ip = BAR_IP;
  const T0 = 2 * Math.PI * Math.sqrt(Ip / (BAR_M * G0 * d));
  const r = pendulum(5 * deg, d, Ic, 2.2 * T0);
  assert.ok(!r.error, JSON.stringify(r.error));
  const T = period(r.frames.map(f => f.t), r.frames.map(f => angleOf(f.tfs.r, d)));
  const want = T0 * ellip(5 * deg);
  assert.ok(Math.abs(T / want - 1) < 0.005, `T ${T} vs ${want}`);
});

test("AT-DY1-2: pendulum at 90° (1.1803 × the small period)", () => {
  const d = BAR_D, Ic = BAR_IC, Ip = BAR_IP;
  const T0 = 2 * Math.PI * Math.sqrt(Ip / (BAR_M * G0 * d));
  const r = pendulum(90 * deg, d, Ic, 2.4 * T0);
  assert.ok(!r.error);
  const T = period(r.frames.map(f => f.t), r.frames.map(f => angleOf(f.tfs.r, d)));
  assert.ok(Math.abs(T / (T0 * 1.18034) - 1) < 0.005, `T ${T} vs ${T0 * 1.18034}`);
});

test("AT-DY1-3: energy kept over 10 periods, hinge reaction at the bottom", () => {
  const d = BAR_D, Ic = BAR_IC, Ip = BAR_IP, a0 = 90 * deg;
  const T0 = 2 * Math.PI * Math.sqrt(Ip / (BAR_M * G0 * d)) * ellip(a0);
  const r = pendulum(a0, d, Ic, 10 * T0, 400);
  assert.ok(!r.error);
  assert.ok(r.drift !== null && r.drift < 0.5, `drift ${r.drift} %`);
  // At the bottom: ω² = 2 m g d (1 − cos a0) / Ip; the pin pulls up with m g + m ω² d.
  let best = r.frames[0];
  for (const f of r.frames) if (Math.abs(angleOf(f.tfs.r, d)) < Math.abs(angleOf(best.tfs.r, d))) best = f;
  const w2 = (2 * BAR_M * G0 * d * (1 - Math.cos(a0))) / Ip, want = BAR_M * (G0 + w2 * d) * 1e-3; // N
  const fy = best.react.axis.f[1] + (best.react.flat?.f[1] ?? 0);
  assert.ok(Math.abs(angleOf(best.tfs.r, d)) < 2 * deg, "frame near the bottom");
  assert.ok(Math.abs(fy / want - 1) < 0.01, `reaction ${fy} vs ${want}`);
});

/** A 1 kg block on a rail along X (coincident axis + parallel side) with a spring to ground, pulled x0 (AT-DY1-4/5). */
function springMass(k: number, c: number, x0: number, duration: number) {
  const g: Geos = {
    base: { rail: { k: "axis", p: [0, 0, 0], d: [1, 0, 0], r: 0 }, side: { k: "plane", p: [0, 0, 0], n: [0, 1, 0] } },
    m: { line: { k: "axis", p: [0, 0, 0], d: [1, 0, 0], r: 0 }, side: { k: "plane", p: [0, 0, 0], n: [0, 1, 0] } },
  };
  const doc = asm(["base", "m"], [{ id: "b", part: "base", tf: IDENTITY, fixed: true }, { id: "m", part: "m", tf: translation([50 + x0, 0, 0]) }],
    [M("rail", "coincident", ["b", "rail"], ["m", "line"]), M("flat", "parallel", ["b", "side"], ["m", "side"])]);
  return simulate({
    doc, geo: geoOf(g), size: 100, bodies: { m: { mass: 1, com: [0, 0, 0], inertia: [100, 100, 100, 0, 0, 0] } }, gravity: [0, 0, -G0],
    loads: [{ id: "s", kind: "spring", a: { comp: null, p: [0, 0, 0] }, b: { comp: "m", p: [0, 0, 0] }, k, c, free: 50 }], duration, fps: 1000,
  });
}
const xs = (r: ReturnType<typeof simulate>) => r.frames.map(f => applyPoint(f.tfs.m, [0, 0, 0])[0] - 50);

test("AT-DY1-4: spring-mass 1 kg, 1 N/mm = 5.033 Hz", () => {
  const r = springMass(1, 0, 10, 1);
  assert.ok(!r.error);
  const x = xs(r);
  for (const v of x) assert.ok(Math.abs(v) < 10 * 1.005, `amplitude ${v}`);
  assert.ok(Math.max(...x.slice(-250)) > 10 * 0.995, "amplitude held over 5 cycles");
  const T = period(r.frames.map(f => f.t), xs(r).map(x => -x));
  const f = 1 / T, want = Math.sqrt(1000) / (2 * Math.PI);
  assert.ok(Math.abs(f / want - 1) < 0.005, `f ${f} vs ${want}`);
  assert.ok(r.drift !== null && r.drift < 0.1, `drift ${r.drift}`);
});

test("AT-DY1-5: damper ζ 0.1, ratio of successive peaks", () => {
  const z = 0.1, c = (2 * z * Math.sqrt(1000)) * 1e-3; // N·s/mm
  const r = springMass(1, c, 10, 0.8);
  const x = xs(r), peaks: number[] = [];
  for (let i = 1; i + 1 < x.length; i++) if (x[i] > x[i - 1] && x[i] >= x[i + 1]) peaks.push(x[i]);
  assert.ok(peaks.length >= 2);
  const want = Math.exp((-2 * Math.PI * z) / Math.sqrt(1 - z * z));
  assert.ok(Math.abs(peaks[1] / peaks[0] / want - 1) < 0.02, `${peaks[1] / peaks[0]} vs ${want}`);
});

test("AT-DY1-7: free fall 0.5 s = 1225.83 mm", () => {
  const doc = asm(["m"], [{ id: "m", part: "m", tf: IDENTITY }], []);
  const r = simulate({ doc, geo: () => null, size: 100, bodies: { m: { mass: 2, com: [5, 0, 0], inertia: [10, 10, 10, 0, 0, 0] } }, gravity: [0, 0, -G0], duration: 0.5, fps: 50 });
  const z = applyPoint(r.frames[r.frames.length - 1].tfs.m, [5, 0, 0])[2];
  assert.ok(Math.abs(-z / 1225.83 - 1) < 0.001, `${-z}`);
});

test("AT-DY1-6: slider-crank motor torque = F · ds/dθ", () => {
  const r0 = 50, l = 150, F = 100, w = 2 * Math.PI; // 60 rpm
  const Z = (p: V3): Geo => ({ k: "axis", p, d: [0, 0, 1], r: 3 });
  const g: Geos = {
    base: { pin: Z([0, 0, 0]), face: { k: "plane", p: [0, 0, 0], n: [0, 0, 1] }, guide: { k: "axis", p: [0, 0, 0], d: [1, 0, 0], r: 0 }, side: { k: "plane", p: [0, 0, 0], n: [0, 1, 0] } },
    crank: { hole: Z([0, 0, 0]), pin: Z([r0, 0, 0]), face: { k: "plane", p: [0, 0, 0], n: [0, 0, -1] } },
    rod: { a: Z([0, 0, 0]), b: Z([l, 0, 0]), face: { k: "plane", p: [0, 0, 0], n: [0, 0, -1] } },
    slider: { pin: Z([0, 0, 0]), line: { k: "axis", p: [0, 0, 0], d: [1, 0, 0], r: 0 }, side: { k: "plane", p: [0, 0, 0], n: [0, 1, 0] } },
  };
  const doc = asm(["base", "crank", "rod", "slider"], [
    { id: "b", part: "base", tf: IDENTITY, fixed: true },
    { id: "c", part: "crank", tf: IDENTITY },
    { id: "r", part: "rod", tf: translation([r0, 0, 0]) },
    { id: "s", part: "slider", tf: translation([r0 + l, 0, 0]) },
  ], [
    M("m1", "concentric", ["b", "pin"], ["c", "hole"]), M("m2", "coincident", ["b", "face"], ["c", "face"]),
    M("m3", "concentric", ["c", "pin"], ["r", "a"]), M("m4", "coincident", ["b", "face"], ["r", "face"]),
    M("m5", "concentric", ["r", "b"], ["s", "pin"]), M("m6", "coincident", ["b", "guide"], ["s", "line"]),
    M("m7", "parallel", ["b", "side"], ["s", "side"]),
  ]);
  const light: DynBody = { mass: 1e-3, com: [0, 0, 0], inertia: [1, 1, 1, 0, 0, 0] };
  const lock = (t: number): Mate => ({ id: "m1~motor", name: "", type: "lock", a: { comp: "b", face: "" }, b: { comp: "c", face: "" }, rel: rotation([0, 0, 0], [0, 0, 1], w * t), keep: "rot", along: [0, 0, 1] });
  const r = simulate({
    doc, geo: geoOf(g), size: 250, gravity: null, duration: 1, fps: 36,
    bodies: { c: light, r: { ...light, com: [l / 2, 0, 0] }, s: light },
    loads: [{ id: "f", kind: "force", comp: "s", p: [0, 0, 0], dir: [-1, 0, 0], moving: false, mag: () => F }],
    extra: t => [lock(t)], drives: [{ id: "mot", lock: "m1~motor", comp: "c", other: "b", p: [0, 0, 0], d: [0, 0, 1], rotary: true }],
  });
  assert.ok(!r.error, JSON.stringify(r.error));
  for (const f of r.frames) {
    const th = w * f.t, sn = Math.sin(th);
    const ds = -r0 * sn - (r0 * r0 * sn * Math.cos(th)) / Math.sqrt(l * l - r0 * r0 * sn * sn);
    // Power balance q ω + F_vec · v = 0 with F_vec = −F x̂: the motor brakes while the force helps the slider along.
    const want = F * ds, q = f.drive.mot.q;
    assert.ok(Math.abs(q - want) < 0.01 * F * r0, `${f.t.toFixed(3)} s: ${q} vs ${want}`);
    assert.ok(Math.abs(f.drive.mot.p - (q * w) * 1e-3) < 1e-6 + 1e-3 * Math.abs(q * w * 1e-3), "power = q ω");
    const sx = applyPoint(f.tfs.s, [0, 0, 0])[0], wantS = r0 * Math.cos(th) + Math.sqrt(l * l - r0 * r0 * sn * sn);
    assert.ok(Math.abs(sx - wantS) < 1e-3, `slider ${sx} vs ${wantS}`);
  }
});

test("AT-DY1-8: gear pair ratio 2 under a torque, α = T / (I_in + 4 I_out)", () => {
  const Z = (p: V3): Geo => ({ k: "axis", p, d: [0, 0, 1], r: 5 });
  const P = (n: V3): Geo => ({ k: "plane", p: [0, 0, 0], n });
  const g: Geos = { base: { a: Z([0, 0, 0]), b: Z([60, 0, 0]), face: P([0, 0, 1]) }, gin: { shaft: Z([0, 0, 0]), face: P([0, 0, -1]) }, gout: { shaft: Z([0, 0, 0]), face: P([0, 0, -1]) } };
  const tOut = translation([60, 0, 0]);
  const doc = asm(["base", "gin", "gout"], [
    { id: "b", part: "base", tf: IDENTITY, fixed: true }, { id: "i", part: "gin", tf: IDENTITY }, { id: "o", part: "gout", tf: tOut },
  ], [
    M("h1", "concentric", ["b", "a"], ["i", "shaft"]), M("p1", "coincident", ["b", "face"], ["i", "face"]),
    M("h2", "concentric", ["b", "b"], ["o", "shaft"]), M("p2", "coincident", ["b", "face"], ["o", "face"]),
    M("g", "gear", ["i", "shaft"], ["o", "shaft"], { ratio: 2, t0: [IDENTITY, tOut] }),
  ]);
  const Iin = 2000, Iout = 1000, T = 1000; // kg·mm², N·mm (1 N·m)
  const r = simulate({
    doc, geo: geoOf(g), size: 100, gravity: null, duration: 0.1, fps: 20,
    bodies: { i: { mass: 0.5, com: [0, 0, 0], inertia: [Iin, Iin, Iin, 0, 0, 0] }, o: { mass: 0.5, com: [0, 0, 0], inertia: [Iout, Iout, Iout, 0, 0, 0] } },
    loads: [{ id: "t", kind: "torque", comp: "i", dir: [0, 0, 1], moving: false, mag: () => T }],
  });
  assert.ok(!r.error);
  const last = r.frames[r.frames.length - 1];
  const alpha = (T * 1e3) / (Iin + 4 * Iout), want = 0.5 * alpha * 0.01;
  const ai = Math.atan2(last.tfs.i[4], last.tfs.i[0]), ao = Math.atan2(last.tfs.o[4], last.tfs.o[0]);
  assert.ok(Math.abs(ai / want - 1) < 0.005, `input ${ai} vs ${want}`);
  assert.ok(Math.abs(ao / (-2 * want) - 1) < 0.005, `output ${ao} vs ${-2 * want}`);
  });
