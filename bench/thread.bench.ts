// Modelled thread speed: a thread along a shaft of LEN mm (default 100, R 5, PITCH 1.5) up to its shoulder.
// FROM=shoulder starts at the shoulder, SLOW=1 cuts the whole groove in one Boolean, N = runs, EXTRA = thread JSON.
import { Modeller } from "../src/kernel/model";
import type { Feature, PartDoc, SketchFeature } from "../src/model/types";
// @ts-expect-error no types for the node entry
import init from "opencascade.js/dist/node.js";

const circle = (id: string, r: number, plane: SketchFeature["plane"]): SketchFeature => ({
  id, type: "sketch", name: id, plane, rels: [], dims: [],
  ents: [{ id: `${id}c`, t: "point", x: 0, y: 0 }, { id: `${id}k`, t: "circle", c: `${id}c`, r }],
});
const doc = (features: Feature[]): PartDoc => ({ schema: 1, kind: "part", id: "d", name: "t", units: { length: "mm", decimals: 2 }, props: {}, features, rollback: null });
const len = Number(process.env.LEN ?? 100), rad = Number(process.env.R ?? 5), pitch = Number(process.env.PITCH ?? 1.5);
const extra = JSON.parse(process.env.EXTRA ?? "{}");
const s1 = circle("s1", rad, { std: "XY" });
const ex: Feature = { id: "f1", type: "extrude", name: "Extrude1", sketch: "s1", op: "boss", end: "blind", depth: { v: len } };
const s2 = circle("s2", rad * 1.4, { face: { name: "f1:end" } } as SketchFeature["plane"]);
const ex2: Feature = { id: "f2", type: "extrude", name: "Extrude2", sketch: "s2", op: "boss", end: "blind", depth: { v: 3 } };
const edge = { faces: [process.env.FROM === "shoulder" ? "f2:start" : "f1:start", "f1:side:s1k"] };
const th = { id: "t", type: "thread", name: "Thread1", edge, size: `M${rad * 2}`, pitch, diameter: { v: 2 * rad - 1.0825 * pitch }, length: { v: 10 }, upToEnd: true, internal: false, modelled: true, ...extra } as Feature;
const m = new Modeller(await init());
const oc0 = (m as any).oc;
const base = m.evaluate(doc([s1, ex, s2, ex2]));
const v0 = m.props(base.body!).volume;
for (let i = 0; i < Number(process.env.N ?? 1); i++) {
  const m2 = new Modeller((m as any).oc); if (process.env.SLOW) m2.threadCells = false;
  const t0 = performance.now();
  const r = m2.evaluate(doc([s1, ex, s2, ex2, th]));
  const ms = performance.now() - t0;
  let t1 = performance.now();
  m2.mesh(r.body!, "t", [0.7, 0.7, 0.7], 1); const tMesh = performance.now() - t1;
  t1 = performance.now(); const pr = m2.props(r.body!); const tProps = performance.now() - t1;
  const oc = oc0; const valid = new oc.BRepCheck_Analyzer(r.body!.shape, true, false).IsValid_2();
  const vp = new oc.GProp_GProps_1(); oc.BRepGProp.VolumeProperties_1(r.body!.shape, vp, true, false, false);
  const sp = new oc.GProp_GProps_1(); oc.BRepGProp.SurfaceProperties_1(r.body!.shape, sp, false, false);
  console.log(`  mesh ${tMesh.toFixed(0)} ms, props ${tProps.toFixed(0)} ms, valid ${valid}, volume ${pr.volume.toFixed(3)} (measured again ${vp.Mass().toFixed(3)}), area ${pr.area.toFixed(3)} (${sp.Mass().toFixed(3)})`);
  console.log(`${len} mm: ${r.statuses.filter(s => !s.ok).map(s => s.message).join(";") || "ok"} removed ${(v0 - m2.props(r.body!).volume).toFixed(2)} faces ${r.body ? (m2 as any).sub(r.body.shape, "FACE").length : 0} in ${ms.toFixed(0)} ms`);
}
