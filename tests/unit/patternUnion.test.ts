// Pattern copies that run into each other are joined before they are cut, and bosses go on in one Boolean: the result
// must be what one Boolean over every copy gives (face naming 3 still takes that way), with the same face names.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Modeller } from "../../src/kernel/model";
import type { Feature, PartDoc, SkEnt } from "../../src/model/types";
import { occ } from "./occ";

const P = (id: string, x: number, y: number): SkEnt => ({ id, t: "point", x, y });
const sketch = (id: string, plane: unknown, ents: SkEnt[]) => ({ id, type: "sketch", name: id, plane, rels: [], dims: [], ents }) as unknown as Feature;
const poly = (pts: [number, number][]): SkEnt[] => [...pts.map((p, i) => P(`v${i}`, ...p)), ...pts.map((_p, i) => ({ id: `e${i}`, t: "line", a: `v${i}`, b: `v${(i + 1) % pts.length}` }) as SkEnt)];
const disc: Feature[] = [sketch("s1", { std: "XY" }, [P("c", 0, 0), { id: "k", t: "circle", c: "c", r: 60 }]), { id: "f1", type: "extrude", name: "Extrude1", sketch: "s1", op: "boss", end: "blind", depth: { v: 20 } } as Feature];
const plate: Feature[] = [sketch("s1", { std: "XY" }, poly([[0, 0], [100, 0], [100, 40], [0, 40]])), { id: "f1", type: "extrude", name: "Extrude1", sketch: "s1", op: "boss", end: "blind", depth: { v: 10 } } as Feature];
const hole = (pts: [number, number][]): Feature[] => [sketch("s2", { face: { name: "f1:end" } }, pts.map((p, i) => P(`q${i}`, ...p))), { id: "h1", type: "hole", name: "Hole1", sketch: "s2", pts: [], kind: "simple", diameter: { v: 8 }, end: "through", depth: { v: 0 } } as unknown as Feature];
const pat = (o: object): Feature => ({ id: "p1", type: "cpattern", name: "CirPattern1", features: ["h1"], axis: { std: "Z" }, count: 7, angle: { v: 0.6 }, equal: true, ...o }) as unknown as Feature;
const lin = (o: object): Feature => ({ id: "p1", type: "lpattern", name: "LPattern1", features: ["h1"], dir: { std: "X" }, count: 5, spacing: { v: 5 }, ...o }) as unknown as Feature;
const run = async (features: Feature[], naming: 3 | 4) => {
  const m = new Modeller(await occ());
  const doc = { schema: 1, kind: "part", id: "d", name: "t", units: { length: "mm", decimals: 2 }, props: {}, features, rollback: null, naming } as PartDoc;
  const r = m.evaluate(doc);
  return { v: m.props(r.body!).volume, names: r.body!.names, st: r.statuses.at(-1)! };
};
const both = async (features: Feature[], label: string) => {
  const a = await run(features, 4), b = await run(features, 3);
  assert.ok(a.st.ok && b.st.ok, `${label}: ${a.st.message} ${b.st.message}`);
  assert.ok(Math.abs(a.v - b.v) < 1e-6 * b.v, `${label}: ${a.v} against ${b.v}`);
  assert.equal(a.st.warning, b.st.warning, label);
  return { a, b };
};

test("circular pattern of holes that overlap: the same slot as one Boolean makes", async () => {
  const { a } = await both([...disc, ...hole([[45, 0], [0, 45]]), pat({})], "slots");
  for (let i = 1; i < 7; i++) for (const h of [0, 1]) assert.ok(a.names.some(n => n.startsWith(`p1:i${i}s0:h1:h${h}`)), `copy ${i} of hole ${h} has a face`);
});

test("skipped instances and a second direction split the run", async () => {
  await both([...disc, ...hole([[45, 0]]), pat({ skip: ["2", "3"] })], "skip");
  await both([...disc, ...hole([[45, 0]]), pat({ dir2: true, sym: true, count: 4, angle: { v: 0.3 } })], "two ways");
});

test("a boss row and pockets with flat sides, some of them beside the part", async () => {
  const pocket: Feature[] = [sketch("s3", { face: { name: "f1:end" } }, poly([[70, 10], [78, 10], [78, 20], [70, 20]])), { id: "h1", type: "extrude", name: "Cut1", sketch: "s3", op: "cut", end: "blind", depth: { v: 4 } } as Feature];
  // Pockets 8 wide every 5 mm: from x = 70 to the plate's end at 100; the copies from 105 on miss it.
  const { a } = await both([...plate, ...pocket, lin({ count: 9 })], "pockets");
  assert.ok(Math.abs(a.v - (40000 - 30 * 10 * 4)) < 1e-3, `${a.v}`);
  assert.match(a.st.warning ?? "", /^\d of 8 copies fall outside/);
  const boss: Feature[] = [sketch("s3", { face: { name: "f1:end" } }, [P("c", 10, 20), { id: "k", t: "circle", c: "c", r: 3 }]), { id: "h1", type: "extrude", name: "Extrude2", sketch: "s3", op: "boss", end: "blind", depth: { v: 5 } } as Feature];
  const row = await both([...plate, ...boss, lin({ count: 6, spacing: { v: 12 } })], "bosses");
  assert.ok(Math.abs(row.a.v - (40000 + 6 * Math.PI * 9 * 5)) < 1e-3, `${row.a.v}`);
  // One boss past the end floats free: it is left out, as before.
  const off = await both([...plate, ...boss, lin({ count: 6, spacing: { v: 20 } })], "a boss off the plate");
  assert.match(off.a.st.warning ?? "", /1 of 5 copies/);
});
