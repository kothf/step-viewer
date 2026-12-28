// Patterns and mirrors as the app asks for them (evaluate, mesh, exact values), by stage and by the time of one edit
// after another: `node bench/run.mjs bench/pattern.bench.ts [case …]`. `slots` = a disc with four counterbored holes,
// each copied 6 times within 20° (overlapping copies: Andrey's part, 2026-12-28), `ring` = 24 holes round a disc,
// `grid` = 20 × 10 holes in a plate, `bosses` = 24 bosses, `mirror`.
import { Modeller } from "../src/kernel/model";
import { Kernel } from "../src/kernel/occ";
import { analyzeMesh } from "../src/topology";
import { applyPatch, probe } from "../src/kernel/patch";
import type { Feature, PartDoc, SkEnt } from "../src/model/types";
// @ts-expect-error no types
import init from "opencascade.js/dist/node.js";

const oc = await init();
const P = (id: string, x: number, y: number): SkEnt => ({ id, t: "point", x, y });
const sketch = (id: string, plane: unknown, ents: SkEnt[]) => ({ id, type: "sketch", name: id, plane, rels: [], dims: [], ents }) as unknown as Feature;
const disc = (r: number, h: number): Feature[] => [sketch("s1", { std: "XY" }, [P("c", 0, 0), { id: "k", t: "circle", c: "c", r }]), { id: "f1", type: "extrude", name: "Extrude1", sketch: "s1", op: "boss", end: "blind", depth: { v: h } } as Feature];
const plate = (w: number, d: number, h: number): Feature[] => [sketch("s1", { std: "XY" }, [P("a", 0, 0), P("b", w, 0), P("c", w, d), P("d", 0, d), { id: "l1", t: "line", a: "a", b: "b" }, { id: "l2", t: "line", a: "b", b: "c" }, { id: "l3", t: "line", a: "c", b: "d" }, { id: "l4", t: "line", a: "d", b: "a" }]), { id: "f1", type: "extrude", name: "Extrude1", sketch: "s1", op: "boss", end: "blind", depth: { v: h } } as Feature];
const holes = (pts: [number, number][], extra: object): Feature[] => [sketch("s2", { face: { name: "f1:end" } }, pts.map((p, i) => P(`q${i}`, p[0], p[1]))), { id: "h1", type: "hole", name: "Hole1", sketch: "s2", pts: [], kind: "simple", diameter: { v: 8 }, end: "through", depth: { v: 0 }, ...extra } as unknown as Feature];
const cb = { kind: "cbore", diameter: { v: 6 }, cbDia: { v: 11 }, cbDepth: { v: 6 } };
const cp = (o: object): Feature => ({ id: "p1", type: "cpattern", name: "CirPattern1", features: ["h1"], axis: { std: "Z" }, count: 6, angle: { v: 20 * Math.PI / 180 }, equal: true, ...o }) as unknown as Feature;
const boss: Feature[] = [sketch("s3", { face: { name: "f1:end" } }, [P("bc", 40, 0), { id: "bk", t: "circle", c: "bc", r: 3 }]), { id: "h1", type: "extrude", name: "Extrude2", sketch: "s3", op: "boss", end: "blind", depth: { v: 8 } } as Feature];
const cases: Record<string, [Feature[], (f: any, k: number) => void]> = {
  slots: [[...disc(60, 40), ...holes([[45, 0], [0, 45], [-45, 0], [0, -45]], cb), cp({})], (f, k) => { f.angle.v = (20 + k) * Math.PI / 180; }],
  slots12: [[...disc(60, 40), ...holes([[45, 0], [0, 45], [-45, 0], [0, -45]], cb), cp({ count: 12 })], (f, k) => { f.angle.v = (20 + k) * Math.PI / 180; }],
  ring: [[...disc(60, 20), ...holes([[45, 0]], cb), cp({ count: 24, angle: { v: 2 * Math.PI } })], (f, k) => { f.count = 24 - k; }],
  bosses: [[...disc(60, 20), ...boss, cp({ count: 24, angle: { v: 2 * Math.PI } })], (f, k) => { f.count = 24 - k; }],
  grid: [[...plate(220, 120, 10), ...holes([[10, 10]], {}), { id: "p1", type: "lpattern", name: "LPattern1", features: ["h1"], dir: { std: "X" }, count: 20, spacing: { v: 10 }, dir2: { std: "Y" }, count2: 10, spacing2: { v: 10 } } as unknown as Feature], (f, k) => { f.spacing.v = 10 - k * 0.2; }],
  mirror: [[...disc(60, 20), ...holes([[45, 0], [40, 14], [40, -14]], cb), { id: "p1", type: "mirror", name: "Mirror1", features: ["h1"], plane: { std: "YZ" } } as unknown as Feature], () => {}],
};
const want = process.argv.slice(2);
for (const [name, [features, edit]] of Object.entries(cases)) {
  if (want.length && !want.includes(name)) continue;
  const doc: PartDoc = { schema: 1, kind: "part", id: "d", name, units: { length: "mm", decimals: 2 }, props: {}, features, rollback: null, naming: 4 } as PartDoc;
  const m = new Modeller(oc), k = new Kernel(oc);
  const run = (label: string) => {
    const t: number[] = [performance.now()]; const tick = () => t.push(performance.now());
    const r = m.evaluate(doc); tick();
    m.bodyInfo(r.body!, doc); tick();
    const mesh = m.mesh(r.body!, "x", [0.7, 0.7, 0.7], 1); tick();
    const data = analyzeMesh(mesh); tick();
    k.meshes = [{ shape: r.body!.shape, faces: r.body!.faces, name: "x", color: [0.7, 0.7, 0.7], solid: true }];
    applyPatch(data, k.exact(0, probe(data))); tick();
    const p = m.props(r.body!); tick();
    const d = t.slice(1).map((x, i) => (x - t[i]).toFixed(0).padStart(6));
    console.log(`${name.padEnd(8)} ${label.padEnd(8)} evaluate${d[0]} info${d[1]} mesh${d[2]} analyse${d[3]} exact${d[4]} props${d[5]}  total ${(t.at(-1)! - t[0]).toFixed(0)} ms  faces ${r.body!.faces.length} V ${p.volume.toFixed(6)} ${r.statuses.filter(s => !s.ok || s.message).map(s => s.message).join(" ")}`);
  };
  // The body before the pattern first, so the times are those of the pattern itself.
  doc.rollback = features.length - 1; run("before");
  doc.rollback = null; run("pattern");
  for (let i = 1; i <= 2; i++) { doc.features = structuredClone(doc.features); edit(doc.features.at(-1), i); run(`edit ${i}`); }
}
