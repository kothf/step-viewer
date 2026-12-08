// Contact in dynamic motion studies (FRS-mechanisms DY2, AT-DY2-1…5): bounce, friction, limit stops.
import { test } from "node:test";
import assert from "node:assert/strict";
import { simulate, G0, type DynInput } from "../../src/motion/dynamics";
import { ContactWorld, type ContactMesh } from "../../src/motion/contactWorld";
import { IDENTITY, applyPoint, rotation, translation, compose } from "../../src/asm/math";
import type { Geo } from "../../src/asm/solver";
import type { AsmDoc, Mate, Tf } from "../../src/asm/types";
import type { PartDoc } from "../../src/model/types";

const stub = { schema: 1, kind: "part", id: "x", name: "x", units: { length: "mm", decimals: 2 }, props: {}, rollback: null, features: [] } as unknown as PartDoc;
const deg = Math.PI / 180;
const asm = (comps: { id: string; tf: Tf; fixed?: boolean }[], mates: Mate[] = []): AsmDoc => ({
  schema: 1, kind: "assembly", id: "a", name: "A", units: { length: "mm", decimals: 2 },
  parts: Object.fromEntries(comps.map(c => [c.id, { name: c.id, file: `${c.id}.mcadprt`, doc: stub }])),
  components: comps.map(c => ({ ...c, part: c.id, name: `${c.id}<1>` })), mates,
});

/** A UV sphere of radius r about the origin with poles on Z. */
function sphere(r: number, nu = 32, nv = 16): ContactMesh {
  const pos: number[] = [], index: number[] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i < nu; i++) {
    const v = (Math.PI * j) / nv, u = (2 * Math.PI * i) / nu;
    pos.push(r * Math.sin(v) * Math.cos(u), r * Math.sin(v) * Math.sin(u), r * Math.cos(v));
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * nu + i, b = j * nu + ((i + 1) % nu), c = a + nu, d = b + nu;
    index.push(a, c, b, b, c, d);
  }
  return { pos, index };
}
/** A box from lo to hi, faces outwards. */
function box(lo: number[], hi: number[]): ContactMesh {
  const pos: number[] = [];
  for (let k = 0; k < 8; k++) pos.push(k & 1 ? hi[0] : lo[0], k & 2 ? hi[1] : lo[1], k & 4 ? hi[2] : lo[2]);
  const q = (a: number, b: number, c: number, d: number) => [a, b, c, a, c, d];
  const index = [...q(0, 2, 3, 1), ...q(4, 5, 7, 6), ...q(0, 1, 5, 4), ...q(2, 6, 7, 3), ...q(0, 4, 6, 2), ...q(1, 3, 7, 5)];
  return { pos, index };
}
const solidSphere = (m: number, r: number) => ({ mass: m, com: [0, 0, 0] as [number, number, number], inertia: [0.4 * m * r * r, 0.4 * m * r * r, 0.4 * m * r * r, 0, 0, 0] as [number, number, number, number, number, number] });
const z = (tf: Tf) => applyPoint(tf, [0, 0, 0])[2];

test("AT-DY2-1: ball dropped 100 mm with e 0.5 hits at 0.1428 s and climbs back 25 mm", () => {
  const R = 10, H = 100;
  const doc = asm([{ id: "floor", tf: IDENTITY, fixed: true }, { id: "ball", tf: translation([0, 0, R + H]) }]);
  const world = new ContactWorld({ floor: box([-200, -200, -20], [200, 200, 0]), ball: sphere(R) }, [{ a: "ball", b: "floor", set: "s" }], [{ id: "s", e: 0.5, mus: 0, muk: 0 }]);
  const r = simulate({ doc, geo: () => null, size: 400, bodies: { ball: solidSphere(0.1, R) }, gravity: [0, 0, -G0], duration: 0.45, fps: 2000, contact: world });
  assert.ok(!r.error, JSON.stringify(r.error));
  const hs = r.frames.map(f => z(f.tfs.ball) - R), ts = r.frames.map(f => f.t);
  // The impact: the first lowest frame, a frame (0.5 ms) either side of the exact time.
  const first = hs.findIndex((h, i) => i > 0 && i + 1 < hs.length && h <= hs[i - 1] && h < hs[i + 1]);
  const hit = ts[first], want = Math.sqrt((2 * H) / G0);
  assert.ok(Math.abs(hit / want - 1) < 0.005, `impact ${hit} vs ${want}`);
  assert.ok(hs[first] < 0.5, `lowest ${hs[first]}`);
  const after = hs.slice(first + 20);
  const top = Math.max(...after.slice(0, Math.floor(0.25 * 2000)));
  assert.ok(Math.abs(top / 25 - 1) < 0.03, `rebound ${top}`);
  assert.ok(r.pen < 0.05, `pen ${r.pen}`);
  assert.ok(Math.min(...hs) > -0.05, `below ${Math.min(...hs)}`);
});

/** A 20 mm cube resting on a 30° incline (along X, tilting about Y), static/kinetic friction mus/muk. */
function incline(mus: number, muk: number, duration: number) {
  const a = 30 * deg, S = 20;
  const ramp = box([-300, -100, -20], [300, 100, 0]);
  const tilt = rotation([0, 0, 0], [0, 1, 0], a); // X turns down towards −Z… sign checked below
  const doc = asm([{ id: "ramp", tf: tilt, fixed: true }, { id: "blk", tf: compose(tilt, translation([0, 0, S / 2])) }]);
  const world = new ContactWorld({ ramp, blk: box([-S / 2, -S / 2, -S / 2], [S / 2, S / 2, S / 2]) }, [{ a: "blk", b: "ramp", set: "s" }], [{ id: "s", e: 0, mus, muk }]);
  const m = 7850e-9 * S * S * S, I = (m * 2 * S * S) / 12;
  const r = simulate({ doc, geo: () => null, size: 600, bodies: { blk: { mass: m, com: [0, 0, 0], inertia: [I, I, I, 0, 0, 0] } }, gravity: [0, 0, -G0], duration, fps: 200, contact: world });
  const along = (tf: Tf) => { const p = applyPoint(tf, [0, 0, 0]); return p[0] * Math.cos(a) - p[2] * Math.sin(a); };
  return { r, s: r.frames.map(f => along(f.tfs.blk) - along(r.frames[0].tfs.blk)), t: r.frames.map(f => f.t), a };
}

test("AT-DY2-2: block held on 30° by static friction 0.7", () => {
  const { r, s } = incline(0.7, 0.5, 1);
  assert.ok(!r.error, JSON.stringify(r.error));
  const most = Math.max(...s.map(Math.abs));
  assert.ok(most < 0.01, `moved ${most} mm`);
});

test("AT-DY2-3: block slides with kinetic friction 0.2: a = g (sin 30° − 0.2 cos 30°)", () => {
  const { r, s, t, a } = incline(0.2, 0.2, 0.4);
  assert.ok(!r.error, JSON.stringify(r.error));
  const want = G0 * (Math.sin(a) - 0.2 * Math.cos(a)); // mm/s²
  // Fit s = ½ a t² over the second half (the block settles first).
  const i0 = Math.floor(s.length / 2);
  let num = 0, den = 0;
  for (let i = i0; i < s.length; i++) { const x = 0.5 * t[i] * t[i]; num += Math.abs(s[i]) * x; den += x * x; }
  const got = num / den;
  assert.ok(Math.abs(got / want - 1) < 0.02, `a ${got} vs ${want}`);
});

/** Pendulum on a hinge with a limit angle stop at 0 ≤ angle ≤ 60°, let go at 60° above the stop's lower end. */
function stopped(e: number, more: Partial<DynInput> = {}, lim = true, block = false) {
  const g: Record<string, Record<string, Geo>> = {
    base: { pin: { k: "axis", p: [0, 0, 0], d: [0, 0, 1], r: 5 }, face: { k: "plane", p: [0, 0, 0], n: [0, 0, 1] }, side: { k: "plane", p: [0, 0, 0], n: [1, 0, 0] } },
    rod: { hole: { k: "axis", p: [0, 0, 0], d: [0, 0, 1], r: 5 }, face: { k: "plane", p: [0, 0, 0], n: [0, 0, -1] }, side: { k: "plane", p: [0, 0, 0], n: [1, 0, 0] } },
  };
  const M = (id: string, type: Mate["type"], a: string, b: string, more: Partial<Mate> = {}): Mate => ({ id, name: id, type, a: { comp: "base", face: a }, b: { comp: "rod", face: b }, ...more });
  // Rod hangs along −Y; the stop holds its X side plane between 20° and 90° from the base's, so it swings down from 60° onto 20°.
  const doc: AsmDoc = {
    schema: 1, kind: "assembly", id: "a", name: "A", units: { length: "mm", decimals: 2 },
    parts: { base: { name: "base", file: "b", doc: stub }, rod: { name: "rod", file: "r", doc: stub } },
    components: [{ id: "b", part: "base", name: "b", tf: IDENTITY, fixed: true }, { id: "r", part: "rod", name: "r", tf: rotation([0, 0, 0], [0, 0, 1], 60 * deg) },
      ...(block ? [{ id: "blk", part: "base", name: "blk", tf: IDENTITY, fixed: true }] : [])],
    mates: [
      { ...M("axis", "concentric", "pin", "hole"), a: { comp: "b", face: "pin" }, b: { comp: "r", face: "hole" } },
      { ...M("flat", "coincident", "face", "face"), a: { comp: "b", face: "face" }, b: { comp: "r", face: "face" } },
      ...(!lim ? [] : [{ ...M("lim", "limitangle", "side", "side", { min: 20 * deg, max: 90 * deg, value: 60 * deg }), a: { comp: "b", face: "side" }, b: { comp: "r", face: "side" } }]),
    ],
  };
  const m = 0.5, d = 100, I = m * d * d;
  return simulate({ doc, geo: (p, f) => g[p]?.[f] ?? null, size: 200, bodies: { r: { mass: m, com: [0, -d, 0], inertia: [I, I, I / 10 + m * 1, 0, 0, 0] } }, gravity: [0, -G0, 0], duration: 0.6, fps: 1000, stopE: e, ...more } as DynInput);
}
const ang = (tf: Tf) => { const p = applyPoint(tf, [0, -100, 0]); return Math.atan2(p[0], -p[1]); };

test("AT-DY2-4b: hinged arm, limit angle stop with e 0 stops dead", () => {
  const r = stopped(0);
  assert.ok(!r.error, JSON.stringify(r.error));
  const a = r.frames.map(f => ang(f.tfs.r));
  const S = 20 * deg, lo = Math.min(...a);
  assert.ok(lo > S - 0.01 / 100, `past the stop by ${(S - lo) * 100} mm at the bob`);
  const i = a.findIndex(v => v < S + 1e-4);
  assert.ok(i > 0, "reaches the stop");
  for (let k = i + 2; k < a.length; k++) assert.ok(Math.abs(a[k] - S) < 1e-4, `stays at the stop (${k}: ${a[k] / deg}°)`);
  assert.ok(r.pen < 0.01, `pen ${r.pen}`);
  assert.ok(r.mateErr < 1e-3, `mate error ${r.mateErr}`);
});

test("AT-DY2-5: hinged arm, limit angle stop with e 0.5 bounces back", () => {
  const r = stopped(0.5);
  assert.ok(!r.error, JSON.stringify(r.error));
  const a = r.frames.map(f => ang(f.tfs.r));
  const S = 20 * deg, i = a.findIndex((v, k) => k > 0 && k + 1 < a.length && v <= a[k - 1] && v < a[k + 1]);
  assert.ok(i > 0 && a[i] < S + 1 * deg && a[i] > S - 1e-4, "bounces off the stop");
  assert.ok(r.impacts >= 1, "an impact counted");
  const next = a.findIndex((v, k) => k > i + 1 && v < a[k - 1]);
  const back = a[next - 1];
  // Energy after: e² of before: cos S − cos back = 0.25 (cos S − cos 60°).
  const want = Math.acos(Math.cos(S) - 0.25 * (Math.cos(S) - Math.cos(60 * deg)));
  assert.ok(Math.abs(back / want - 1) < 0.05, `bounce ${back / deg}° vs ${want / deg}°`);
  assert.ok(r.mateErr < 1e-3, `mate error ${r.mateErr}`);
});

test("AT-DY2-4: slider hits a limit distance stop with e 0 and stays", () => {
  const g: Record<string, Record<string, Geo>> = {
    base: { rail: { k: "axis", p: [0, 0, 0], d: [1, 0, 0], r: 0 }, side: { k: "plane", p: [0, 0, 0], n: [0, 1, 0] }, end: { k: "plane", p: [0, 0, 0], n: [1, 0, 0] } },
    s: { line: { k: "axis", p: [0, 0, 0], d: [1, 0, 0], r: 0 }, side: { k: "plane", p: [0, 0, 0], n: [0, 1, 0] }, end: { k: "plane", p: [0, 0, 0], n: [1, 0, 0] } },
  };
  const Mt = (id: string, type: Mate["type"], a: string, b: string, more: Partial<Mate> = {}): Mate => ({ id, name: id, type, a: { comp: "base", face: a }, b: { comp: "s", face: b }, ...more });
  const doc = asm([{ id: "base", tf: IDENTITY, fixed: true }, { id: "s", tf: translation([20, 0, 0]) }],
    [Mt("rail", "coincident", "rail", "line"), Mt("flat", "parallel", "side", "side"), Mt("lim", "limitdist", "end", "end", { min: 0, max: 80, value: 20 })]);
  // Pushed along +X at 200 mm/s with gravity across the rail: it reaches 80 mm after 0.3 s.
  const r = simulate({ doc, geo: (p, f) => g[p]?.[f] ?? null, size: 200, bodies: { s: { mass: 1, com: [0, 0, 0], inertia: [100, 100, 100, 0, 0, 0] } }, gravity: [0, 0, -G0], duration: 0.6, fps: 1000, init: { s: { v: [200, 0, 0] } }, stopE: 0 });
  assert.ok(!r.error, JSON.stringify(r.error));
  const x = r.frames.map(f => applyPoint(f.tfs.s, [0, 0, 0])[0]);
  assert.ok(Math.max(...x) < 80 + 0.01, `past the end by ${Math.max(...x) - 80} mm`);
  const i = x.findIndex(v => v > 80 - 1e-3);
  assert.ok(i > 0 && Math.abs(r.frames[i].t - 0.3) < 0.002, `reaches the end at ${r.frames[i]?.t}`);
  for (let k = i + 1; k < x.length; k++) assert.ok(Math.abs(x[k] - 80) < 1e-3, `stays (${k}: ${x[k]})`);
});

test("AT-DY2-6: hinged arm swings into a block through contact, e 0.5: the hinge holds", () => {
  const world = new ContactWorld({ r: box([-10, -150, -5], [10, -50, 5]), blk: box([-60, -160, -20], [-12, -40, 20]) }, [{ a: "r", b: "blk", set: "s" }], [{ id: "s", e: 0.5, mus: 0.3, muk: 0.2 }]);
  const r = stopped(0, { contact: world }, false, true);
  assert.ok(!r.error, JSON.stringify(r.error));
  assert.ok(r.impacts >= 1, `impacts ${r.impacts}`);
  assert.ok(r.mateErr < 1e-3, `mate error ${r.mateErr}`);
  assert.ok(r.pen < 0.05, `pen ${r.pen}`);
  const a = r.frames.map(f => ang(f.tfs.r));
  assert.ok(Math.min(...a) > -3 * deg, `went through the block: ${Math.min(...a) / deg}°`);
});
