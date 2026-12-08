// Cam follower and profile centre mates of FRS-mechanisms MM2 (AT-MM2-1…5).
import { test } from "node:test";
import assert from "node:assert/strict";
import { camOff, solve, mateDefaults, placeGeo, type Geo } from "../../src/asm/solver";
import { IDENTITY, applyPoint, applyDir, translation, rotation, compose } from "../../src/asm/math";
import { camFromLoop, planeAxes, type CamProfile } from "../../src/asm/camProfile";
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

/** The cam (fixed, turned to each angle about Z through the origin), the follower solved each time; its x per angle. */
function lifts(cam: Geo, follower: Record<string, Geo>, foll: string, start: number, angles: number[], more: Partial<Mate> = {}) {
  const g: Geos = {
    base: { guide: { k: "axis", p: [0, 0, 0], d: [1, 0, 0], r: 0 }, top: { k: "plane", p: [0, 0, 0], n: [0, 0, 1] } },
    cam: { cam },
    fol: { line: { k: "axis", p: [0, 0, 0], d: [1, 0, 0], r: 0 }, face: { k: "plane", p: [0, 0, 0], n: [0, 0, 1] }, ...follower },
  };
  const f0 = translation([start, 0, 0]);
  const def = mateDefaults("cam", placeGeo(cam, IDENTITY), placeGeo(g.fol[foll], f0));
  const d = asm(["base", "cam", "fol"], [
    { id: "b", part: "base", tf: IDENTITY, fixed: true },
    { id: "c", part: "cam", tf: IDENTITY, fixed: true },
    { id: "f", part: "fol", tf: f0 },
  ], [
    M("slot", "coincident", ["b", "guide"], ["f", "line"]),
    M("flat", "parallel", ["b", "top"], ["f", "face"]),
    M("cam", "cam", ["c", "cam"], ["f", foll], { ...def, ...more }),
  ]);
  let tfs: Record<string, Tf> = {};
  const out: number[] = [];
  for (const a of angles) {
    const turned = rotation([0, 0, 0], [0, 0, 1], a * deg);
    const doc = { ...d, components: d.components.map(c => (c.id === "c" ? { ...c, tf: turned } : c)) };
    const r = solve({ doc, geo: geoOf(g), size: 100, start: { ...tfs, c: turned }, dof: false });
    assert.ok(r.ok, `solve at ${a}°: ${r.bad.join(",")}`);
    tfs = r.tfs;
    out.push(applyPoint(r.tfs.f, [0, 0, 0])[0]);
  }
  return out;
}
const sweep = (n = 36) => Array.from({ length: n + 1 }, (_, i) => (360 * i) / n);

// Disc R 30 whose centre is e 10 off the turning axis (+X at 0°), 10 mm thick about z = 0.
const R = 30, e = 10;
const [u, v] = planeAxes([0, 0, 1]);
const disc: CamProfile = { o: [0, 0, 0], d: [0, 0, 1], u, v, h0: -5, h1: 5, circle: { x: e * u[0], y: e * v[0], r: R } };
const discGeo: Geo = { k: "cam", cam: disc, p: [0, 0, 0] };

test("AT-MM2-1: knife-edge follower on an eccentric disc", () => {
  const A = sweep(), s = lifts(discGeo, { tip: { k: "point", p: [0, 0, 0], r: 0 } }, "tip", 40, A);
  A.forEach((a, i) => { const want = e * Math.cos(a * deg) + Math.sqrt(R * R - e * e * Math.sin(a * deg) ** 2); assert.ok(Math.abs(s[i] - want) < 0.01, `${a}°: ${s[i]} vs ${want}`); });
});

test("AT-MM2-2: roller follower r 8 on the same cam", () => {
  const r = 8, A = sweep(), s = lifts(discGeo, { roller: { k: "axis", p: [0, 0, 0], d: [0, 0, 1], r } }, "roller", 48, A);
  A.forEach((a, i) => { const want = e * Math.cos(a * deg) + Math.sqrt((R + r) ** 2 - e * e * Math.sin(a * deg) ** 2); assert.ok(Math.abs(s[i] - want) < 0.01, `${a}°: ${s[i]} vs ${want}`); });
});

test("AT-MM2-3: flat-faced follower square to the slot", () => {
  const A = sweep(), s = lifts(discGeo, { flat: { k: "plane", p: [0, 0, 0], n: [-1, 0, 0] } }, "flat", 41, A);
  A.forEach((a, i) => { const want = e * Math.cos(a * deg) + R; assert.ok(Math.abs(s[i] - want) < 0.01, `${a}°: ${s[i]} vs ${want}`); });
});

test("AT-MM2-3b: a cylinder face as the cam (exact circle, no height) gives the same lift", () => {
  const cyl: Geo = { k: "axis", p: [e, 0, 0], d: [0, 0, 1], r: R };
  const A = sweep(12), s = lifts(cyl, { tip: { k: "point", p: [0, 0, 0], r: 0 } }, "tip", 40, A);
  A.forEach((a, i) => { const want = e * Math.cos(a * deg) + Math.sqrt(R * R - e * e * Math.sin(a * deg) ** 2); assert.ok(Math.abs(s[i] - want) < 0.01, `${a}°: ${s[i]} vs ${want}`); });
});

test("AT-MM2-4: spline cam against its exact polar radius", () => {
  const rad = (p: number) => 30 + 4 * Math.cos(p) + 2 * Math.sin(2 * p);
  // A loop through 120 points of the curve (the edges of an extruded spline at the fine mesh).
  const pts: [number, number][] = [];
  for (let i = 0; i < 120; i++) { const p = (2 * Math.PI * i) / 120; pts.push([rad(p) * Math.cos(p), rad(p) * Math.sin(p)]); }
  const cam = camFromLoop([0, 0, 0], [0, 0, 1], pts.map(([x, y]) => { const w: V3 = [x, y, 0]; return [w[0] * u[0] + w[1] * u[1], w[0] * v[0] + w[1] * v[1]] as [number, number]; }), -5, 5);
  // Angles between the loop's points: the follower on +X sees the profile at φ = −θ.
  const A = sweep(36).map(a => a + 1.5), s = lifts({ k: "cam", cam, p: [0, 0, 0] }, { tip: { k: "point", p: [0, 0, 0], r: 0 } }, "tip", rad(0), A);
  A.forEach((a, i) => { const want = rad(-a * deg); assert.ok(Math.abs(s[i] - want) < 0.02, `${a}°: ${s[i]} vs ${want}`); });
});

test("E-MMT-CAMOFF: a follower that cannot reach the cam's height fails", () => {
  const g: Geos = { cam: { cam: discGeo }, fol: { tip: { k: "point", p: [0, 0, 0], r: 0 } }, base: { guide: { k: "axis", p: [0, 0, 20], d: [1, 0, 0], r: 0 } } };
  const d = asm(["base", "cam", "fol"], [
    { id: "b", part: "base", tf: IDENTITY, fixed: true },
    { id: "c", part: "cam", tf: IDENTITY, fixed: true },
    { id: "f", part: "fol", tf: translation([40, 0, 20]) },
  ], [M("slot", "coincident", ["b", "guide"], ["f", "tip"]), M("cam", "cam", ["c", "cam"], ["f", "tip"])]);
  const r = solve({ doc: d, geo: geoOf(g), size: 100, dof: false });
  assert.ok(!r.ok && r.bad.includes("cam"));
});

test("AT-MM2-5: profile centre of rectangles, then of circle edges", () => {
  const g: Geos = {
    base: { face: { k: "plane", p: [0, 0, 0], n: [0, 0, 1], pc: [5, 3, 0], pe: [1, 0, 0], pp: Math.PI / 2 }, ring: { k: "axis", p: [-20, 8, 0], d: [0, 0, 1], r: 10, c: true } },
    block: { under: { k: "plane", p: [0, 0, 0], n: [0, 0, -1], pc: [0, 0, 0], pe: [1, 0, 0], pp: Math.PI / 2 }, ring: { k: "axis", p: [0, 0, 0], d: [0, 0, -1], r: 6, c: true } },
  };
  const t0 = compose(translation([20, 10, 5]), rotation([0, 0, 0], [0, 0, 1], 17 * deg));
  for (const lockRot of [false, true]) {
    const d = asm(["base", "block"], [{ id: "b", part: "base", tf: IDENTITY, fixed: true }, { id: "k", part: "block", tf: t0 }],
      [M("pc", "pcentre", ["b", "face"], ["k", "under"], { align: "anti", value: 0, ...(lockRot ? { lockRot } : {}) })]);
    const r = solve({ doc: d, geo: geoOf(g), size: 100, dof: false });
    assert.ok(r.ok);
    const c = applyPoint(r.tfs.k, [0, 0, 0]);
    assert.ok(Math.hypot(c[0] - 5, c[1] - 3, c[2]) < 1e-3, String(c));
    if (lockRot) {
      const x = applyDir(r.tfs.k, [1, 0, 0]), a = Math.atan2(x[1], x[0]) / deg, off = a - 90 * Math.round(a / 90);
      assert.ok(Math.abs(off) < 0.01, `edges ${a}°`);
    }
  }
  // Offset 4 along the face's normal: the block's face 4 mm above.
  const d2 = asm(["base", "block"], [{ id: "b", part: "base", tf: IDENTITY, fixed: true }, { id: "k", part: "block", tf: t0 }], [M("pc", "pcentre", ["b", "face"], ["k", "under"], { align: "anti", value: 4 })]);
  const r2 = solve({ doc: d2, geo: geoOf(g), size: 100, dof: false });
  assert.ok(r2.ok && Math.abs(applyPoint(r2.tfs.k, [0, 0, 0])[2] - 4) < 1e-3);
  // Circle edges.
  const d3 = asm(["base", "block"], [{ id: "b", part: "base", tf: IDENTITY, fixed: true }, { id: "k", part: "block", tf: t0 }], [M("pc", "pcentre", ["b", "ring"], ["k", "ring"], { value: 0 })]);
  const r3 = solve({ doc: d3, geo: geoOf(g), size: 100, dof: false });
  assert.ok(r3.ok);
  const c3 = applyPoint(r3.tfs.k, [0, 0, 0]);
  assert.ok(Math.hypot(c3[0] + 20, c3[1] - 8, c3[2]) < 1e-3, String(c3));
});

test("camOff names only a point follower beyond the cam's height", () => {
  const high: Geo = { k: "point", p: [40, 0, 20], r: 0 }, level: Geo = { k: "point", p: [40, 0, 0], r: 0 };
  const roller: Geo = { k: "axis", p: [48, 0, 50], d: [0, 0, 1], r: 8 };
  assert.equal(camOff(discGeo, high), true);
  assert.equal(camOff(discGeo, level), false);
  assert.equal(camOff(discGeo, roller), false);
});
