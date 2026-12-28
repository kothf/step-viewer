// The parts of tests/human/numfields.mjs: `node bench/run.mjs tests/fixtures/patterns/make.ts` writes tapped-disc.mcadprt
// (Ø 120 × 40 disc, a boss Ø 30 × 10, four M6 tapped holes on Ø 90).
import { writeFileSync } from "node:fs";
import { packPart } from "../../../src/model/file";
import type { Feature, PartDoc, SkEnt } from "../../../src/model/types";
const P = (id: string, x: number, y: number): SkEnt => ({ id, t: "point", x, y });
const sketch = (id: string, plane: unknown, ents: SkEnt[]) => ({ id, type: "sketch", name: `Sketch${id.slice(1)}`, plane, rels: [], dims: [], ents }) as unknown as Feature;
const doc = {
  schema: 1, kind: "part", id: "tapped-disc", name: "Tapped disc", units: { length: "mm", decimals: 2 }, props: {}, rollback: null, naming: 4,
  features: [
    sketch("s1", { std: "XY" }, [P("c", 0, 0), { id: "k", t: "circle", c: "c", r: 60 }]),
    { id: "f1", type: "extrude", name: "Extrude1", sketch: "s1", op: "boss", end: "blind", depth: { v: 40 } },
    sketch("s2", { face: { name: "f1:end" } }, [P("b", 0, 0), { id: "bk", t: "circle", c: "b", r: 15 }]),
    { id: "f2", type: "extrude", name: "Extrude2", sketch: "s2", op: "boss", end: "blind", depth: { v: 10 } },
    sketch("s3", { face: { name: "f1:end" } }, [P("q0", 45, 0), P("q1", 0, 45), P("q2", -45, 0), P("q3", 0, -45)]),
    { id: "h1", type: "hole", name: "Hole1", sketch: "s3", pts: [[45, 0], [0, 45], [-45, 0], [0, -45]], plane: { face: { name: "f1:end" } }, kind: "tapped", size: "M6", diameter: { v: 5 }, major: 6, pitch: 1, end: "blind", depth: { v: 20 }, threadDepth: { v: 15 } },
  ] as unknown as Feature[],
} as PartDoc;
writeFileSync("tests/fixtures/patterns/tapped-disc.mcadprt", await packPart(doc, "MöbiusCAD fixture"));
