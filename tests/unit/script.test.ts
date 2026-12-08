// Scripting API acceptance checks (docs/FRS-scripting.md, AT-SC1-1..5, 8..10) on the kernel, without the UI.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Modeller } from "../../src/kernel/model";
import { analyzeMesh } from "../../src/topology";
import { newPart } from "../../src/model/doc";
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
const close = (a: number, b: number, rel = 1e-6) => assert.ok(Math.abs(a - b) <= Math.abs(b) * rel, `${a} ≠ ${b}`);

async function run(code: string, start: PartDoc | null = newPart("T")) {
  const logs: string[] = [];
  const r = await runMacro(code, start, host, (k, t) => logs.push(`${k}: ${t}`));
  return { ...r, logs };
}

test("AT-SC1-1 plate with four holes", async () => {
  const r = await run(`
    const s = part.sketch("XY");
    s.rect(0, 0, 100, 60);
    const base = part.extrude(s, 20);
    const h = part.sketch(base.face("top"));
    for (const [x, y] of [[40, 20], [-40, 20], [40, -20], [-40, -20]]) h.circle(x, y, 4);
    part.cut(h);
    const b = await part.build();
    log(b.volume);
    return b;
  `);
  assert.ok(r.ok, r.error);
  assert.equal(r.doc!.features.length, 4);
  const b = JSON.parse(r.value!);
  assert.equal(b.ok, true);
  close(b.volume, 120000 - 4 * Math.PI * 16 * 20, 1e-5);
  assert.ok(b.faces.some((f: { name: string }) => f.name.endsWith(":end")));
});

test("AT-SC1-2 fillet the vertical edges of a box", async () => {
  const r = await run(`
    const s = part.sketch("XY"); s.rect(0, 0, 50, 50);
    const box = part.extrude(s, 50);
    part.fillet(box.edges("sides"), 5);
    return (await part.build()).volume;
  `);
  assert.ok(r.ok, r.error);
  close(+r.value!, 125000 - 4 * (25 - 25 * Math.PI / 4) * 50, 1e-5);
});

test("AT-SC1-3 a variable drives the width", async () => {
  const r = await run(`
    part.setVar("W", "80 mm");
    const s = part.sketch("XY"); s.rect(0, 0, "W", 60);
    part.extrude(s, 20);
    const a = (await part.build()).volume;
    part.setVar("W", "120");
    const b = (await part.build()).volume;
    return [a, b];
  `);
  assert.ok(r.ok, r.error);
  const [a, b] = JSON.parse(r.value!);
  close(a, 96000, 1e-6); close(b, 144000, 1e-6);
  assert.equal(r.doc!.vars![0].expr, "120");
});

test("AT-SC1-4 revolve a rectangle about Y", async () => {
  const r = await run(`
    const s = part.sketch("XY"); s.rect(25, 20, 10, 40);
    part.revolve(s, { axis: "Y" });
    return (await part.build()).volume;
  `);
  assert.ok(r.ok, r.error);
  close(+r.value!, Math.PI * (30 ** 2 - 20 ** 2) * 40, 1e-5);
});

test("AT-SC1-5 size table", async () => {
  const r = await run(`
    part.setVar("W", "40");
    const s = part.sketch("XY"); s.rect(0, 0, "W", 60);
    part.extrude(s, 20);
    for (let w = 40; w <= 100; w += 20) { part.setVar("W", String(w)); log(w, (await part.build()).volume); }
  `);
  assert.ok(r.ok, r.error);
  const lines = r.logs.filter(l => l.startsWith("log:"));
  assert.equal(lines.length, 4);
  lines.forEach((l, i) => { const [, w, v] = l.split(" "); assert.equal(+w, 40 + 20 * i); close(+v, +w * 60 * 20, 1e-6); });
});

test("AT-SC1-8 an error on line 3 names the line and gives no document", async () => {
  const r = await run(`const s = part.sketch("XY");
s.rect(0, 0, 10, 10);
throw new Error("stop here");`);
  assert.equal(r.ok, false);
  assert.equal(r.error, "stop here");
  assert.equal(r.line, 3);
  assert.equal(r.doc, undefined);
});

test("AT-SC1-10 clear errors from add and edit", async () => {
  const a = await run(`part.add({ type: "nosuch" });`);
  assert.equal(a.ok, false); assert.match(a.error!, /Unknown feature type "nosuch"/);
  const b = await run(`part.edit("Nope", {});`);
  assert.equal(b.ok, false); assert.match(b.error!, /There is no feature "Nope"/);
  const c = await run(`mc.part.sketch();`, null);
  assert.equal(c.ok, false); assert.match(c.error!, /null|newPart/);
});

test("new part, edit, suppress, remove and the change summary", async () => {
  const r = await run(`
    const p = mc.newPart("Block");
    const s = p.sketch("XY"); s.rect(0, 0, 40, 20);
    const e = p.extrude(s, { depth: 10, name: "Body" });
    p.edit("Body", { depth: 15 });
    const c = p.chamfer(e.edges("top"), 1);
    p.suppress(c);
    p.remove(c);
    return [(await p.build()).volume, p.features().map(f => f.name)];
  `, null);
  assert.ok(r.ok, r.error);
  const [v, names] = JSON.parse(r.value!);
  close(v, 40 * 20 * 15);
  assert.deepEqual(names, ["Sketch1", "Body"]);
  assert.equal(r.isNew, true);
  assert.deepEqual(r.summary, { added: 2, changed: 0, removed: 0 });
});

test("a variable radius keeps the circle's centre", async () => {
  const r = await run(`
    part.setVar("R", "5");
    const s = part.sketch("XY"); s.circle(30, 10, "R");
    part.extrude(s, 10);
    part.setVar("R", "8");
    return (await part.build()).box;
  `);
  assert.ok(r.ok, r.error);
  const box = JSON.parse(r.value!);
  close(box.min[0], 22, 1e-6); close(box.max[0], 38, 1e-6); close(box.min[1], 2, 1e-6);
});

test("every example runs", async () => {
  const { EXAMPLES } = await import("../../src/script/macros");
  let last: PartDoc | null = null;
  for (const ex of EXAMPLES) {
    const r = await run(ex.code, ex.id === "list" ? last : null);
    assert.ok(r.ok, `${ex.name}: ${r.error}`);
    if (r.doc) last = r.doc;
    assert.ok(r.logs.length > 0, ex.name);
    // What the examples say they make (FR-SC-092): the last number of the first line logged.
    const want: Record<string, [number, number]> = {
      washer: [900 * Math.PI, 3e-4], pulley: [2 * Math.PI * (52 / 3) * 270, 1e-4], nut: [574, 2e-3],
      slots: [32000 - (320 + 16 * Math.PI) * 10 + (1200 + 200 * Math.PI) * 10, 1e-4], standoff: [36000 + 1080 * Math.PI, 1e-4],
    };
    if (want[ex.id]) close(+r.logs[0].replace(/^log: /, "").split(" ")[2], ...want[ex.id]);
  }
  const f = await run(EXAMPLES.find(e => e.id === "flange")!.code, null);
  close(+f.logs[0].split(" ").at(-1)!, Math.PI * (60 ** 2 - 30 ** 2) * 12, 1e-5);
});

test("a macro cannot import code", async () => {
  const r = await run(`log(1);\nawait import("https://example.com/x.js");`);
  assert.equal(r.ok, false); assert.equal(r.line, 2); assert.match(r.error!, /cannot import/);
});
