// Toolbox (FR-ASM-028): indicator tubes against their drawings: outside sizes, pins and the place of the figure.
// QA=1/3 (…3/3) builds every size instead of the extreme ones of each card.
import { test } from "node:test";
import assert from "node:assert/strict";
import { occ } from "./occ";
import { Modeller } from "../../src/kernel/model";
import { activate } from "../../src/model/configs";
import { refreshExprs } from "../../src/model/params";
import { FASTENERS, fastenerPart, fastenerSizes, searchFasteners, sizeInSearch, type FastenerKind } from "../../src/asm/fasteners";
import { INDICATOR_KINDS, INDICATOR_TABLES, indicatorNeeds, indicatorSteps, pinCount, type IndicatorKind } from "../../src/asm/indicators";
import { fastenerShape, shapeSvg } from "../../src/asm/toolboxShape";
import { RU } from "../../src/i18n.ru";

const KINDS = INDICATOR_KINDS.map(k => k[0]);
const near = (a: number, b: number, tol: number, what: string) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b}`);
let mod: Modeller | null = null;
async function build(pd: ReturnType<typeof fastenerPart>) {
  const oc = await occ();
  mod ??= new Modeller(oc);
  const r = mod.evaluate(pd), bad = r.statuses.filter(s => !s.ok || (s.code && s.code !== "suppressed"));
  assert.ok(!bad.length, `${pd.name}: ${JSON.stringify(bad)}`);
  const b = new oc.Bnd_Box_1();
  oc.BRepBndLib.AddOptimal(r.body!.shape, b, false, false);
  const p = b.CornerMin(), q = b.CornerMax(), m = mod.props(r.body!);
  return { v: m.volume, bodies: m.bodies ?? 1, lo: [p.X(), p.Y(), p.Z()], hi: [q.X(), q.Y(), q.Z()] };
}
/** The box a size must fill by its drawing. */
function outline(k: IndicatorKind, x: Record<string, number>) {
  if (k === "minitron") return { lo: [-x.BodyW / 2, -x.BodyL / 2, -x.PinL], hi: [x.BodyW / 2, x.BodyL / 2, x.BodyT] };
  const R = Math.max(x.Dia ?? 0, x.BaseDia ?? 0, x.FootDia ?? 0) / 2, W = x.FlatW ? x.FlatW / 2 : x.BodyW ? x.BodyW / 2 : R, T = x.BodyT ? x.BodyT / 2 : x.FootT ? x.Dia / 2 : R;
  return { lo: [-W, -(x.SideTip ? (x.BodyT ? T : x.Dia / 2) + x.SideTip : T), -Math.max(x.PinL, x.KeyL ?? 0, x.StubL ?? 0)], hi: [W, T, x.SeatedH + (x.TopPins ?? 0)] };
}
const picked = (k: IndicatorKind) => {
  const all = Object.entries(INDICATOR_TABLES[k]);
  if (process.env.QA) { const [i, n] = process.env.QA.split("/").map(Number); return all.map(a => a[0]).filter((_, j) => j % n === i - 1); }
  const by = (f: (x: Record<string, number>) => number) => [...all].sort((a, b) => f(a[1].x) - f(b[1].x));
  return [...new Set([by(x => x.SeatedH ?? 0)[0][0], by(x => x.Dia ?? 0).at(-1)![0]])];
};
for (const k of KINDS) test(`toolbox: ${k} has the outside sizes of its drawing, in one piece`, async () => {
  for (const s of picked(k)) {
    const x = INDICATOR_TABLES[k][s].x, b = await build(fastenerPart(k, s)), want = outline(k, x);
    assert.equal(b.bodies, 1, `${k} ${s} is one body`);
    // The mark on the glass may take 0.3 mm off the very front or the top of the dome.
    for (let i = 0; i < 3; i++) { near(b.lo[i], want.lo[i], i === 1 ? 0.32 : 0.02, `${k} ${s} low ${"XYZ"[i]}`); near(b.hi[i], want.hi[i], i === 2 && !x.SeatedH ? 0.02 : 0.45, `${k} ${s} high ${"XYZ"[i]}`); }
    near(b.hi[0], want.hi[0], 0.02, `${k} ${s} X`);
    // Between a cylinder's volume less its rounded ends and flats, and the full outline.
    if (x.Dia) { const A = (Math.PI * x.Dia ** 2) / 4, H = x.BodyH ?? x.SeatedH; assert.ok(b.v > 0.6 * A * H && b.v < 1.75 * A * x.SeatedH, `${k} ${s} volume ${b.v}`); }
  }
});
test("toolbox: an indicator switched to another size is that size", async () => {
  for (const [k, a, b] of [["nixs", "IN-14", "IN-18"], ["nixt", "ZM1020", "IN-2"], ["dekb", "OG-4", "A-101"], ["eyeb", "6E5C", "6E5"], ["nixbox", "IN-20", "IN-26"], ["dekg", "A-201", "A-107"], ["nixr", "ZM1162", "IN-12A"], ["vfd", "IV-1", "IV-4"], ["neon", "NE-2", "IN-3"], ["nixbar", "IN-13", "IN-9"], ["numit", "IV-9", "DR2000"]] as [IndicatorKind, string, string][]) {
    const pd = fastenerPart(k, a);
    activate(pd, b);
    refreshExprs(pd);
    near((await build(pd)).v, (await build(fastenerPart(k, b))).v, 0.5, `${a} switched to ${b}`);
  }
});

test("toolbox: every indicator's pins stand apart, inside its glass or base, and its figure lies on the glass", () => {
  const names = new Map<string, string>();
  let total = 0;
  for (const k of KINDS) for (const [s, r] of Object.entries(INDICATOR_TABLES[k])) {
    const x = r.x, steps = indicatorSteps(k, x).filter(q => !q.off), at = `${k} ${s}`;
    total++;
    assert.ok(Object.values(x).every(v => Number.isFinite(v) && v >= 0), `${at}: ${JSON.stringify(x)}`);
    assert.ok(r.src, `${at} has a source`);
    for (const nm of [s, ...(r.also?.split(", ") ?? [])]) { assert.ok(!names.has(nm), `${nm} is in ${names.get(nm)} and ${at}`); names.set(nm, at); }
    const pins = steps.filter(q => q.name === "Pins");
    assert.equal(pins.length, 1, `${at} has its own pins only`);
    const { at: P, d } = pins[0].pins! as { at: [number, number][]; d: number }, R = (x.BaseDia || x.FootDia || x.Dia) / 2;
    P.forEach(([a, b], i) => {
      if (R) assert.ok(Math.hypot(a, b) + d / 2 < R, `${at}: pin ${i + 1} inside the base`);
      if (x.FlatW) assert.ok(Math.abs(a) + d / 2 < x.FlatW / 2, `${at}: pin ${i + 1} inside the flats`);
      for (const [e, f] of P.slice(i + 1)) assert.ok(Math.hypot(a - e, b - f) - d > 0.4, `${at}: pins ${Math.hypot(a - e, b - f) - d} mm apart`);
      const core = x.KeyL ? x.KeyDia : x.StubL ? x.StubDia : 0;
      if (core) assert.ok(Math.hypot(a, b) - d / 2 > core / 2 + 0.2, `${at}: pin ${i + 1} clear of the middle`);
    });
    if (x.ShowZ !== undefined) {
      assert.ok(x.ShowZ > (x.BaseH ?? x.FootH ?? 0) && x.ShowZ + x.ShowH <= (x.BodyH || x.SeatedH) + 0.01, `${at}: figure within the glass`);
      if (x.Dia) assert.ok(x.ShowW < 0.85 * x.Dia, `${at}: figure narrower than the glass`);
    }
    if (x.BodyH && x.SeatedH) assert.ok(x.BodyH <= x.SeatedH, `${at} heights`);
    if (x.BaseH) assert.ok(x.BaseH < x.SeatedH / 2, `${at} base`);
    assert.ok(!shapeSvg(fastenerShape(k, s), { w: 200, h: 120, dims: true }).includes("NaN"), s);
    for (const [key, v] of indicatorNeeds(k, r)) { assert.ok(RU[key], `Russian for ${key}`); assert.ok(Object.values(v).every(q => q !== undefined && !Number.isNaN(q))); }
  }
  assert.ok(total >= 130, `${total} tubes`);
});

// Electrodes and leads as the data sheets count them.
test("toolbox: the pin counts are the data sheets'", () => {
  const want: Partial<Record<IndicatorKind, Record<string, number>>> = {
    nixs: { "IN-8": 11, "IN-8-2": 12, "IN-14": 13, "IN-16": 13, "IN-18": 14, "IN-19A": 9, "IN-23": 14, ZM1000: 16, ZM1030: 9, ZM1040: 13, ZM1080: 13, ZM1210: 13, Z568M: 17, "B-5440": 14, "B-5750": 14, "B-5855": 13, "B-7971": 17, CK8754: 14 },
    nixt: { "IN-2": 11, "IN-4": 14, ZM1020: 13, "7009": 11, B7094: 17 }, nixr: { "IN-12A": 14, "IN-17": 11, ZM1162: 14 }, nixbt: { "IN-1": 11, CD12: 12 }, nixbar: { "IN-9": 2, "IN-13": 3 }, nixbox: { "IN-20": 7, "IN-26": 5 },
    vfd: { "IV-3": 13, "IV-3A": 11, "IV-4": 21, "IV-6": 12, "IV-11": 11, "IV-12": 10, LD8035: 12 }, vfdm: { "IV-18": 21, "IV-21": 19 }, vfdr: { "IV-22": 12 }, numit: { "IV-9": 14, "IV-13": 9, DR2000: 9, DR2100: 9 }, minitron: { "3015F": 16 },
    dekb: { "A-101": 13, "OG-4": 8, GC10B: 8, GS10C: 12, "6476": 12 }, dekg: { "A-107": 12, "A-110": 13, "A-201": 14 }, eyeb: { "6E5C": 8, "6E5": 6, "6AF6-G": 7, "6AL7-GT": 8 }, eye9: { EM84: 9 }, eyes: { DM71: 8, DM160: 4, "6977": 4, "1E4A": 4 }, neon: { "NE-2": 2, "MTX-90": 3 },
  };
  for (const [k, t] of Object.entries(want)) for (const [s, c] of Object.entries(t!)) assert.equal(pinCount(k as IndicatorKind, s), c, s);
});

test("toolbox: an indicator is found by its Latin and Russian names, with its source in the part", () => {
  const find = (q: string): [FastenerKind, string | null][] => searchFasteners(q).map(f => [f.kind, sizeInSearch(f.kind, q)]);
  for (const [q, k, s] of [["ин-14", "nixs", "IN-14"], ["ИН-9", "nixbar", "IN-9"], ["in-13", "nixbar", "IN-13"], ["ив-11", "vfd", "IV-11"], ["6е5с", "eyeb", "6E5C"], ["em87", "eye9", "EM87"], ["мтх-90", "neon", "MTX-90"], ["zm1042", "nixs", "ZM1040"], ["z566m", "nixs", "Z566M"]]) assert.deepEqual(find(q)[0], [k, s], q);
  assert.equal(FASTENERS.filter(f => f.group === "Indicators").length, KINDS.length);
  const p = fastenerPart("nixs", "IN-23").props!.custom!;
  assert.equal(p["Size source"], "Handbook 1985");
  assert.match(p["Size note"], /does not place/);
  assert.ok(!fastenerPart("nixs", "IN-14").props!.custom!["Size note"]);
  assert.equal(fastenerSizes("nixs")[0], "B-5440");
});

// Clock builders' footprints and the makers' sheets: circles and pitches of the leads.
test("toolbox: the leads of the common tubes stand where circuit boards have them", () => {
  const at = (k: IndicatorKind, s: string) => indicatorSteps(k, INDICATOR_TABLES[k][s].x).find(q => q.name === "Pins" && !q.off)!.pins!.at;
  const on = (k: IndicatorKind, s: string, dia: number, step: number) => {
    const P = at(k, s), a = P.map(([x, y]) => (Math.atan2(y, x) * 180) / Math.PI);
    for (const [x, y] of P) near(2 * Math.hypot(x, y), dia, 0.01, `${s} circle`);
    near((a[1] - a[0] + 360) % 360, step, 0.01, `${s} pitch`);
  };
  on("nixs", "IN-14", 11.5, 360 / 13); on("nixs", "IN-16", 7.5, 360 / 13); on("nixs", "IN-8-2", 9.5, 360 / 13); on("vfd", "IV-12", 11.9, 34);
  // ИН-17: 5.5 mm between the long rows, 11 mm between the short ones, 2.5 mm from lead to lead.
  const P = at("nixr", "IN-17");
  near(Math.max(...P.map(p => p[0])) * 2, 5.5, 0.01, "IN-17 rows"); near(Math.max(...P.map(p => p[1])) * 2, 11, 0.01, "IN-17 ends");
  // ИН-19: symmetrical about the anode, lead 8, at the back.
  const Q = at("nixs", "IN-19A");
  assert.ok(Q.every(([x, y]) => Q.some(([a, b]) => Math.hypot(a + x, b - y) < 1e-3)) && Q.some(([x, y]) => Math.abs(x) < 1e-3 && y > 0));
});
