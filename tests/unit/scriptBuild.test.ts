// Macro API, typed builders (docs/FRS-scripting.md SC8b, AT-SC8b-1..7): hole, shell, draft, mirror,
// patterns, sweep, loft, helix, thread and axis write the commands' JSON and build to the expected volumes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Modeller } from "../../src/kernel/model";
import { analyzeMesh } from "../../src/topology";
import type { PartDoc } from "../../src/model/types";
import { buildInfo } from "../../src/script/buildInfo";
import { runMacro } from "../../src/script/run";
import type { ScriptHost } from "../../src/script/api";
import { occ } from "./occ";

let modeller: Modeller | null = null;
const host: ScriptHost = {
  async build(doc: PartDoc) {
    modeller ??= new Modeller(await occ());
    const r = modeller.evaluate(doc);
    const data = r.body ? analyzeMesh(modeller.mesh(r.body, doc.name, [0.7, 0.7, 0.7]) as never) : null;
    return buildInfo(doc, { statuses: r.statuses, data, faceNames: r.body?.names ?? [], props: r.body ? modeller.props(r.body) : null });
  },
};
const run = (code: string) => runMacro(code, null, host, () => {});
// Block 100 × 60 × 20 centred on the origin.
const BLOCK = `const p = mc.newPart("Block");
const s = p.sketch("XY");
const sides = s.rect(0, 0, 100, 60);
const box = p.extrude(s, 20);
`;
const V0 = 100 * 60 * 20;
const val = async (code: string) => {
  const r = await run(BLOCK + code);
  assert.ok(r.ok, r.error);
  return JSON.parse(r.value!);
};
const near = (a: number, b: number, tol: number, what = "") => assert.ok(Math.abs(a - b) <= tol, `${what} ${a} vs ${b}`);
const fails = async (code: string, re: RegExp) => {
  const r = await run(BLOCK + code);
  assert.ok(!r.ok && re.test(r.error ?? ""), r.error);
};

test("AT-SC8b-1 holes from the table: clearance, tapped, counterbore", async () => {
  const v = await val(`
    const h = p.hole(box.face("top"), [[20, 10], [-20, -10]], { size: "M6" });
    const b = await p.build();
    const cyl = await p.faces({ kind: "cylinder" });
    const t = p.hole(box.face("top"), [30, -20], { kind: "tapped", size: "M8", depth: 18 });
    const c = p.hole(box.face("top"), [-35, 15], { kind: "cbore", size: "M5" });
    const b2 = await p.build();
    const js = p.json().features;
    return { ok: b.ok, vol: b.volume, n: cyl.length, x: cyl.map(f => b.faces.find(g => g.name === f.face).point.slice(0, 2).map(Math.round)), ok2: b2.ok, errs: b2.errors,
      h: js.find(f => f.id === h.id), t: js.find(f => f.id === t.id), c: js.find(f => f.id === c.id) };`);
  assert.ok(v.ok);
  assert.equal(v.h.kind, "clear");
  assert.equal(v.h.diameter.v, 6.6);
  near(v.vol, V0 - 2 * Math.PI * 3.3 * 3.3 * 20, 1, "volume");
  assert.equal(v.n, 2);
  assert.deepEqual(v.x.map((q: number[]) => q.join(",")).sort(), ["-20,-10", "20,10"]);
  assert.ok(v.ok2, JSON.stringify(v.errs));
  assert.equal(v.t.diameter.v, 6.8);
  assert.equal(v.t.major, 8);
  assert.equal(v.t.end, "blind");
  assert.equal(v.t.depth.v, 18);
  assert.ok(v.c.cbDia.v > 9 && v.c.cbDepth.v > 4, JSON.stringify(v.c));
  await fails(`p.hole(box.face("top"), [0, 0], { kind: "cbore" });`, /needs a size/);
  await fails(`p.hole(box.face("top"), [0, 0], { size: "M99" });`, /size "M99"/);
  await fails(`p.hole(box.face("top"), [0, 0], { diameter: 5, end: "blind" });`, /needs a depth/);
  await fails(`p.hole(box.face("top"), [0, 0], { kind: "tapped", size: "M8", depth: 10 });`, /shallower than the 16 mm thread/);
});

test("AT-SC8b-2 shell and draft", async () => {
  const v = await val(`
    p.shell(box.face("top"), 2);
    const b = await p.build();
    return { ok: b.ok, vol: b.volume };`);
  assert.ok(v.ok);
  near(v.vol, V0 - 96 * 56 * 18, 1, "shell");
  const d = await val(`
    p.draft(sides.map(e => box.face(e)), 5, { plane: "XY" });
    const b = await p.build();
    return { ok: b.ok, vol: b.volume };`);
  assert.ok(d.ok);
  // Each side leans 20·tan 5° in (or out) at the top: a prismatoid V = h/6 (A1 + A2 + 4 Am).
  const k = 20 * Math.tan(5 * Math.PI / 180);
  const pz = (s: number) => (20 / 6) * (100 * 60 + (100 + 2 * s * k) * (60 + 2 * s * k) + 4 * (100 + s * k) * (60 + s * k));
  assert.ok(Math.min(Math.abs(d.vol - pz(-1)), Math.abs(d.vol - pz(1))) < 5, String(d.vol));
  await fails(`p.draft(box.face("top"), 95);`, /between 0 and 90/);
});

test("AT-SC8b-3 mirror and linear patterns", async () => {
  const v = await val(`
    const k = p.sketch(box.face("top"));
    k.circle(30, 0, 5);
    const boss = p.extrude(k, 10);
    p.mirror("YZ", [boss]);
    const b = await p.build();
    const k2 = p.sketch(box.face("top"));
    k2.circle(-40, -20, 2);
    const hole = p.cut(k2);
    p.pattern(hole, { dir: "X", count: 5, spacing: 20, dir2: "Y", count2: 3, spacing2: 20 });
    const b2 = await p.build();
    return { ok: b.ok, vol: b.volume, ok2: b2.ok, vol2: b2.volume, errs: b2.errors };`);
  const boss = Math.PI * 25 * 10;
  assert.ok(v.ok);
  near(v.vol, V0 + 2 * boss, 1, "mirror");
  assert.ok(v.ok2, JSON.stringify(v.errs));
  near(v.vol2, V0 + 2 * boss - 15 * Math.PI * 4 * 20, 1, "pattern");
  await fails(`p.pattern(box, { dir: "W", count: 3 });`, /dir: use "X"/);
  await fails(`p.pattern(box, { dir: "X", count: 1.5 });`, /whole number/);
});

test("AT-SC8b-4 circular pattern about an axis feature and about Z", async () => {
  const r = await run(`const p = mc.newPart("Disc");
    const s = p.sketch("XY"); const c = s.circle(0, 0, 50);
    const disc = p.extrude(s, 10);
    const k = p.sketch(disc.face("top")); k.circle(30, 0, 3);
    const hole = p.cut(k);
    const ax = p.axis(disc.face(c));
    p.circularPattern(hole, { axis: ax, count: 6 });
    const b = await p.build();
    const k2 = p.sketch(disc.face("top")); k2.circle(15, 0, 2);
    const h2 = p.cut(k2);
    p.circularPattern(h2, { axis: "Z", count: 4, angle: 90, equal: false });
    const b2 = await p.build();
    return { ok: b.ok, vol: b.volume, ok2: b2.ok, vol2: b2.volume };`);
  assert.ok(r.ok, r.error);
  const v = JSON.parse(r.value!);
  const V = Math.PI * 2500 * 10 - 6 * Math.PI * 9 * 10;
  assert.ok(v.ok);
  near(v.vol, V, 2, "six holes");
  assert.ok(v.ok2);
  near(v.vol2, V - 4 * Math.PI * 4 * 10, 2, "four holes 90° apart");
});

test("AT-SC8b-5 sweep, loft and helix", async () => {
  const r = await run(`const p = mc.newPart("Sweeps");
    const path = p.sketch("XZ"); path.line(0, 0, 0, 50);
    const rod = p.sweep({ diameter: 4 }, path);
    const b = await p.build();
    const a = p.sketch("XY"); a.rect(100, 0, 20, 20);
    const top = p.plane({ base: "XY", offset: 30 });
    const t = p.sketch(top); t.rect(100, 0, 10, 10);
    p.loft([a, t]);
    const b2 = await p.build();
    const c = p.sketch("XY"); c.circle(-100, 0, 10);
    const hx = p.helix(c, { pitch: 5, revs: 4 });
    p.sweep({ diameter: 2 }, hx);
    const b3 = await p.build();
    return { ok: [b.ok, b2.ok, b3.ok], v: [b.volume, b2.volume, b3.volume], hx: p.json().features.find(f => f.id === hx.id) };`);
  assert.ok(r.ok, r.error);
  const v = JSON.parse(r.value!);
  assert.deepEqual(v.ok, [true, true, true]);
  const rod = Math.PI * 4 * 50;
  near(v.v[0], rod, 0.5, "rod");
  const loft = (30 / 6) * (400 + 100 + 4 * 225);
  near(v.v[1] - rod, loft, 1, "loft");
  assert.equal(v.hx.mode, "pitchRev");
  assert.equal(v.hx.height.v, 20);
  const len = 4 * Math.hypot(2 * Math.PI * 10, 5);
  near(v.v[2] - v.v[1], Math.PI * len, Math.PI * len * 0.01, "coil");
  await fails(`p.helix(s, { pitch: 5 });`, /no circle|two of/);
  await fails(`p.loft([s]);`, /two or more/);
});

test("AT-SC8b-6 thread from the table and axes", async () => {
  const r = await run(`const p = mc.newPart("Shaft");
    const s = p.sketch("XY"); const c = s.circle(0, 0, 5);
    const shaft = p.extrude(s, 30);
    const th = p.thread(p.edge(shaft.face("top"), shaft.face(c)), { size: "M10", length: 15 });
    const a1 = p.axis(shaft.face(c));
    const a2 = p.axis(["XZ", "YZ"]);
    const b = await p.build();
    const js = p.json().features;
    return { ok: b.ok, errs: b.errors, th: js.find(f => f.id === th.id), a1: js.find(f => f.id === a1.id).mode, a2: js.find(f => f.id === a2.id).mode };`);
  assert.ok(r.ok, r.error);
  const v = JSON.parse(r.value!);
  assert.ok(v.ok, JSON.stringify(v.errs));
  assert.equal(v.th.size, "M10");
  assert.equal(v.th.pitch, 1.5);
  near(v.th.diameter.v, 10 - 1.0825 * 1.5, 1e-3, "minor diameter");
  assert.equal(v.th.length.v, 15);
  assert.equal(v.a1, "cylinder");
  assert.equal(v.a2, "planes");
  await fails(`p.thread(p.edge(box.face("top"), box.face(sides[0])), {});`, /size .* or a diameter/);
});

test("AT-SC8b-7 a modelled thread cuts the shaft", async () => {
  const r = await run(`const p = mc.newPart("Bolt");
    const s = p.sketch("XY"); const c = s.circle(0, 0, 4);
    const shaft = p.extrude(s, 12);
    const before = (await p.build()).volume;
    p.thread(p.edge(shaft.face("top"), shaft.face(c)), { size: "M8", length: 6, modelled: true });
    const b = await p.build();
    return { ok: b.ok, errs: b.errors, cut: before - b.volume };`);
  assert.ok(r.ok, r.error);
  const v = JSON.parse(r.value!);
  assert.ok(v.ok, JSON.stringify(v.errs));
  assert.ok(v.cut > 5 && v.cut < 60, String(v.cut));
});

test("a polyline typed with variables follows them (fully defined L profile)", async () => {
  const code = (h: string) => `const p = mc.newPart("L");
p.setVar("L", "60 mm"); p.setVar("H", "30 mm"); p.setVar("T", "4 mm");
const s = p.sketch("XZ");
s.polyline([[0, 0], ["L", 0], ["L", "H"], ["L - T", "H"], ["L - T", "T"], [0, "T"]], true);
p.extrude(s, 40);
${h}
const b = await p.build();
return JSON.stringify({ v: b.volume, st: s.status().state });`;
  const a = JSON.parse((await run(code("")).then(r => { assert.ok(r.ok, r.error); return r; })).value!);
  near(a.v, (60 * 4 + 4 * 26) * 40, 1e-6, "first");
  const b = JSON.parse((await run(code(`p.setVar("H", "40 mm");`)).then(r => { assert.ok(r.ok, r.error); return r; })).value!);
  near(b.v, (60 * 4 + 4 * 36) * 40, 1e-6, "H 40");
  assert.equal(a.st, "fully");
});

test("a polyline centred on the origin with negative variable corners grows both ways", async () => {
  const code = (w: string) => `const p = mc.newPart("C");
p.setVar("W", "20 mm"); p.setVar("H", "10 mm");
const s = p.sketch("XY");
s.polyline([["-W/2", 0], ["W/2", 0], ["W/2", "H"], ["-W/2", "H"]], true);
p.setVar("W", "${w}");
p.extrude(s, 5);
const b = await p.build();
return JSON.stringify({ v: b.volume, box: b.box, st: s.status().state });`;
  for (const w of [20, 50]) {
    const r = await run(code(`${w} mm`)); assert.ok(r.ok, r.error);
    const o = JSON.parse(r.value!);
    near(o.v, w * 10 * 5, 1e-6, `W ${w}`);
    assert.equal(o.st, "fully");
  }
});
