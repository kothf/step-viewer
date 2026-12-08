// Mechanical mates of FRS-mechanisms MM1 (AT-MM1-1…8): rack and pinion, linear coupler, universal joint, path.
import { test } from "node:test";
import assert from "node:assert/strict";
import { solve, type Geo } from "../../src/asm/solver";
import { IDENTITY, applyPoint, applyDir, translation, rotation, compose, invert } from "../../src/asm/math";
import { makePath, pathNearest } from "../../src/asm/pathCurve";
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

/** Drives the fixed component `drv` through `angles` (deg, about `axis` through `o`) step by step, solving each time. */
function drive(d: AsmDoc, g: Geos, drv: string, o: V3, axis: V3, angles: number[], size = 200) {
  const out: Record<string, Tf>[] = [];
  let start: Record<string, Tf> = {};
  const base = d.components.find(c => c.id === drv)!.tf;
  for (const a of angles) {
    const doc = { ...d, components: d.components.map(c => (c.id === drv ? { ...c, tf: compose(rotation(o, axis, a * deg), base) } : c)) };
    const r = solve({ doc, geo: geoOf(g), size, start: { ...start, [drv]: doc.components.find(c => c.id === drv)!.tf }, dof: false });
    assert.ok(r.ok, `solve at ${a}°: ${r.bad.join(",")}`);
    start = r.tfs;
    out.push(r.tfs);
  }
  return out;
}
const steps = (to: number, by = 5) => { const s: number[] = []; for (let a = 0; Math.abs(a) <= Math.abs(to) + 1e-9; a += Math.sign(to) * by) s.push(a); if (Math.abs(s[s.length - 1] - to) > 1e-9) s.push(to); return s; };

// Base: a pinion hole on Z, a rack guide along X at y = −20, the top face.
const rackGeos: Geos = {
  base: { hole: { k: "axis", p: [0, 0, 0], d: [0, 0, 1], r: 20 }, top: { k: "plane", p: [0, 0, 0], n: [0, 0, 1] }, guide: { k: "axis", p: [0, -20, 5], d: [1, 0, 0], r: 0 } },
  pinion: { pitch: { k: "axis", p: [0, 0, 0], d: [0, 0, 1], r: 20 }, under: { k: "plane", p: [0, 0, 0], n: [0, 0, -1] } },
  rack: { edge: { k: "axis", p: [0, 0, 0], d: [1, 0, 0], r: 0 }, face: { k: "plane", p: [0, 0, 0], n: [0, 0, 1] } },
};
const rackMates = (fixedPinion: boolean): { d: AsmDoc } => {
  const rack0 = translation([0, -20, 5]);
  const d = asm(["base", "pinion", "rack"], [
    { id: "b", part: "base", tf: IDENTITY, fixed: true },
    { id: "p", part: "pinion", tf: IDENTITY, fixed: fixedPinion },
    { id: "r", part: "rack", tf: rack0 },
  ], [
    M("c1", "concentric", ["b", "hole"], ["p", "pitch"]),
    M("c2", "coincident", ["b", "top"], ["p", "under"], { align: "anti" }),
    M("c3", "coincident", ["b", "guide"], ["r", "edge"]),
    M("c4", "parallel", ["b", "top"], ["r", "face"]),
    M("rp", "rack", ["p", "pitch"], ["r", "edge"], { ratio: 20, t0: [IDENTITY, rack0] }),
  ]);
  return { d };
};
const rackX = (t: Tf) => applyPoint(t, [0, 0, 0])[0];

test("AT-MM1-1: rack travel = −r·θ through 90°, 360° and −1000°", () => {
  const { d } = rackMates(true);
  for (const [to, want] of [[90, -31.416], [360, -125.664], [-1000, 349.066]] as const) {
    const fr = drive(d, rackGeos, "p", [0, 0, 0], [0, 0, 1], steps(to, 10));
    const x = rackX(fr[fr.length - 1].r);
    assert.ok(Math.abs(x - want) < 1e-3, `${to}°: ${x} vs ${want}`);
  }
  // Reverse: the other way.
  const rev = { ...d, mates: d.mates!.map(m => (m.id === "rp" ? { ...m, flip: true } : m)) };
  const fr = drive(rev, rackGeos, "p", [0, 0, 0], [0, 0, 1], steps(90, 10));
  assert.ok(Math.abs(rackX(fr[fr.length - 1].r) - 31.416) < 1e-3);
  // The rack driven (pinion free): the pinion turns back the other way.
  const free = rackMates(false).d;
  free.components[2].fixed = true;
  free.components[2].tf = translation([-31.4159265, -20, 5]);
  const r = solve({ doc: free, geo: geoOf(rackGeos), size: 200 });
  assert.ok(r.ok);
  const xdir = applyDir(r.tfs.p, [1, 0, 0]);
  assert.ok(Math.abs(Math.atan2(xdir[1], xdir[0]) / deg - 90) < 1e-3, String(Math.atan2(xdir[1], xdir[0]) / deg));
});

test("AT-MM1-2: a pinion on its hole and a rack on its guide with a rack mate have one freedom", () => {
  const r = solve({ doc: rackMates(false).d, geo: geoOf(rackGeos), size: 200 });
  assert.ok(r.ok);
  assert.equal(r.free, 1);
});

test("AT-MM1-3: linear coupler ratio 2.5, and reversed", () => {
  const g: Geos = {
    base: { gx: { k: "axis", p: [0, 0, 0], d: [1, 0, 0], r: 0 }, gy: { k: "axis", p: [100, 0, 0], d: [0, 1, 0], r: 0 }, top: { k: "plane", p: [0, 0, 0], n: [0, 0, 1] } },
    slide: { edge: { k: "axis", p: [0, 0, 0], d: [1, 0, 0], r: 0 }, face: { k: "plane", p: [0, 0, 0], n: [0, 0, 1] } },
    slide2: { edge: { k: "axis", p: [0, 0, 0], d: [0, 1, 0], r: 0 }, face: { k: "plane", p: [0, 0, 0], n: [0, 0, 1] } },
  };
  const b0 = translation([100, 0, 0]);
  const mk = (ax: number, flip = false) => asm(["base", "slide", "slide2"], [
    { id: "b", part: "base", tf: IDENTITY, fixed: true },
    { id: "a", part: "slide", tf: translation([ax, 0, 0]), fixed: true },
    { id: "c", part: "slide2", tf: b0 },
  ], [
    M("m1", "coincident", ["b", "gy"], ["c", "edge"]),
    M("m2", "parallel", ["b", "top"], ["c", "face"]),
    M("k", "coupler", ["a", "edge"], ["c", "edge"], { ratio: 2.5, flip, t0: [IDENTITY, b0] }),
  ]);
  for (const [ax, want] of [[12, 30], [-40, -100]] as const) {
    const r = solve({ doc: mk(ax), geo: geoOf(g), size: 200 });
    assert.ok(r.ok);
    assert.ok(Math.abs(applyPoint(r.tfs.c, [0, 0, 0])[1] - want) < 1e-3, `${ax}: ${applyPoint(r.tfs.c, [0, 0, 0])[1]}`);
  }
  const r = solve({ doc: mk(12, true), geo: geoOf(g), size: 200 });
  assert.ok(Math.abs(applyPoint(r.tfs.c, [0, 0, 0])[1] + 30) < 1e-3);
});

// Universal joint: input shaft on Z, output shaft on a bearing tilted β about Y, both through the origin.
function ujoint(beta: number) {
  const b = beta * deg, dOut: V3 = [Math.sin(b), 0, Math.cos(b)];
  const g: Geos = {
    base: { out: { k: "axis", p: [0, 0, 0], d: dOut, r: 5 } },
    shaft: { axis: { k: "axis", p: [0, 0, 0], d: [0, 0, 1], r: 5 } },
  };
  const tOut = rotation([0, 0, 0], [0, 1, 0], b);
  const d = asm(["base", "shaft"], [
    { id: "b", part: "base", tf: IDENTITY, fixed: true },
    { id: "i", part: "shaft", tf: IDENTITY, fixed: true },
    { id: "o", part: "shaft", tf: tOut },
  ], [
    M("c", "concentric", ["b", "out"], ["o", "axis"]),
    M("u", "ujoint", ["i", "axis"], ["o", "axis"], { t0: [IDENTITY, tOut] }),
  ]);
  return { d, g, tOut, dOut };
}
/** The output's turn (deg, unwrapped by the caller) about its axis since t0. */
const turnOf = (t: Tf, t0: Tf, d: V3) => {
  const v = applyDir(compose(t, invert(t0)), applyDir(t0, [1, 0, 0])), u = applyDir(t0, [1, 0, 0]);
  const c: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  return Math.atan2(c[0] * d[0] + c[1] * d[1] + c[2] * d[2], u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / deg;
};

test("AT-MM1-4/5: universal joint output follows tan θb = tan θa / cos β", () => {
  for (const beta of [30, 0]) {
    const { d, g, tOut, dOut } = ujoint(beta);
    const angles = steps(400, 5);
    const fr = drive(d, g, "i", [0, 0, 0], [0, 0, 1], angles);
    let prev = 0, unwrapped = 0;
    const want = (a: number) => { const w = Math.atan2(Math.sin(a * deg), Math.cos(a * deg) * Math.cos(beta * deg)) / deg; return a + (((w - a + 540) % 360) - 180); };
    fr.forEach((tfs, k) => {
      const now = turnOf(tfs.o, tOut, dOut);
      unwrapped += ((now - prev + 540) % 360) - 180;
      prev = now;
      if ([0, 45, 90, 135, 400].includes(angles[k])) assert.ok(Math.abs(unwrapped - want(angles[k])) < 0.01, `β ${beta} θa ${angles[k]}: ${unwrapped} vs ${want(angles[k])}`);
    });
    if (beta === 30) assert.ok(Math.abs(unwrapped - 404.095) < 0.01, String(unwrapped));
    // The shafts stay joined at the centre.
    assert.ok(Math.hypot(...applyPoint(fr[fr.length - 1].o, [0, 0, 0])) < 1e-5);
  }
});

// A helix r 50, pitch 20, 3 turns, as an edge's display polyline (a point every 5°).
const helix = (t: number): V3 => [50 * Math.cos(t), 50 * Math.sin(t), (20 * t) / (2 * Math.PI)];
const helixPts = () => { const p: V3[] = []; for (let a = 0; a <= 3 * 360; a += 5) p.push(helix(a * deg)); return p; };
const helixGap = (q: V3) => {
  // Distance from q to the true helix (nearest of a fine scan, then refined).
  let best = Infinity, bt = 0;
  for (let t = 0; t <= 6 * Math.PI; t += 0.001) { const h = helix(t), dd = Math.hypot(q[0] - h[0], q[1] - h[1], q[2] - h[2]); if (dd < best) { best = dd; bt = t; } }
  for (let h = 0.001; h > 1e-9; h /= 2) for (const t of [bt - h, bt + h]) { const p = helix(t), dd = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); if (dd < best) { best = dd; bt = t; } }
  return { gap: best, t: bt };
};

test("AT-MM1-6/7: path mate on a helix, free and by percent", () => {
  const path = makePath(helixPts(), false);
  assert.ok(Math.abs(path.length - 944.39) / 944.39 < 1e-3, String(path.length));
  const g: Geos = { base: { path: { k: "curve", path, p: helix(0) } }, ball: { c: { k: "point", p: [0, 0, 0], r: 0 } } };
  const mk = (tf: Tf, more: Partial<Mate> = {}) => asm(["base", "ball"], [{ id: "b", part: "base", tf: IDENTITY, fixed: true }, { id: "p", part: "ball", tf }], [M("pm", "path", ["p", "c"], ["b", "path"], more)]);
  // Free: dragged to a few places near the helix, it lands on it.
  for (const t of [0.3, 2, 7.7, 15]) {
    const h = helix(t), r = solve({ doc: mk(translation([h[0] + 3, h[1] - 2, h[2] + 1.5])), geo: geoOf(g), size: 200 });
    assert.ok(r.ok);
    const q = applyPoint(r.tfs.p, [0, 0, 0]);
    assert.ok(helixGap(q).gap < 1e-3, `t ${t}: ${helixGap(q).gap}`);
  }
  // A free point keeps 4 freedoms (along the path and 3 turns).
  assert.equal(solve({ doc: mk(translation(helix(1))), geo: geoOf(g), size: 200 }).free, 4);
  // Percent: arc length from the start within 0.1 % of the asked share.
  for (const pct of [0, 25, 50, 100]) {
    const r = solve({ doc: mk(translation([0, 0, 0]), { pathMode: "pct", value: pct }), geo: geoOf(g), size: 200 });
    assert.ok(r.ok);
    const { t, gap } = helixGap(applyPoint(r.tfs.p, [0, 0, 0]));
    const s = 944.39 * (t / (6 * Math.PI));
    assert.ok(gap < 1e-3 && Math.abs(s - 9.4439 * pct) <= 0.001 * 944.39 + 1e-9, `${pct}%: s ${s} gap ${gap}`);
  }
  // Distance from the end.
  const r = solve({ doc: mk(IDENTITY, { pathMode: "dist", value: 100, flip: true }), geo: geoOf(g), size: 200 });
  const { t } = helixGap(applyPoint(r.tfs.p, [0, 0, 0]));
  assert.ok(Math.abs(944.39 * (1 - t / (6 * Math.PI)) - 100) < 1, String(t));
});

test("AT-MM1-8: Follow path keeps the picked axis along the tangent", () => {
  const pts: V3[] = [];
  for (let a = 0; a <= 90; a += 5) pts.push([100 * Math.cos(a * deg), 100 * Math.sin(a * deg), 0]);
  const path = makePath(pts, false);
  const g: Geos = { base: { path: { k: "curve", path, p: pts[0] } }, cart: { c: { k: "point", p: [0, 0, 0], r: 0 }, x: { k: "axis", p: [0, 0, 0], d: [1, 0, 0], r: 0 } } };
  const d = asm(["base", "cart"], [{ id: "b", part: "base", tf: IDENTITY, fixed: true }, { id: "p", part: "cart", tf: translation([60, 60, 3]) }],
    [{ ...M("pm", "path", ["p", "c"], ["b", "path"], { pathMode: "pct", value: 50 }), c: { comp: "p", face: "x" } }]);
  const r = solve({ doc: d, geo: geoOf(g), size: 200 });
  assert.ok(r.ok);
  const x = applyDir(r.tfs.p, [1, 0, 0]), tan: V3 = [-Math.sin(45 * deg), Math.cos(45 * deg), 0];
  const ang = Math.acos(Math.min(1, Math.abs(x[0] * tan[0] + x[1] * tan[1] + x[2] * tan[2]))) / deg;
  assert.ok(ang < 0.05, String(ang));
  const p = applyPoint(r.tfs.p, [0, 0, 0]);
  assert.ok(Math.abs(Math.hypot(p[0], p[1]) - 100) < 1e-3 && Math.abs(Math.atan2(p[1], p[0]) / deg - 45) < 0.05, JSON.stringify(p));
});

test("path curves: nearest point and closed loops", () => {
  const pts: V3[] = [];
  for (let a = 0; a < 360; a += 10) pts.push([30 * Math.cos(a * deg), 30 * Math.sin(a * deg), 0]);
  const c = makePath(pts, true);
  assert.ok(Math.abs(c.length - 2 * Math.PI * 30) < 0.01, String(c.length));
  const n = pathNearest(c, [0, 40, 0]);
  assert.ok(Math.abs(n.p[1] - 30) < 1e-3 && Math.abs(n.p[0]) < 1e-3);
});
