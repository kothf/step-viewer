// Picked faces and edges as the assistant sends them (docs/FRS-ai.md FR-AI-011). Pure.
import type { PartData, EdgeInfo } from "../topology";
import type { V3 } from "../model/types";
import { type Mark, marksText } from "./visual/marks";

export interface PickFace { name: string; kind: string; feature: string | null; centre: V3; normal?: V3; axis?: V3; radius?: number; area: number }
export interface PickEdge { faces: [string, string]; kind: string; length: number; mid: V3; radius?: number; dir?: V3 }
/** `marks` = drawn on the model with the pen (AIV2). */
export interface Pick { faces: PickFace[]; edges: PickEdge[]; marks?: Mark[] }

export const NO_PICK: Pick = { faces: [], edges: [] };

const r4 = (v: number) => +v.toFixed(4);
const v3 = (v: V3): V3 => [r4(v[0]), r4(v[1]), r4(v[2])];

/** The facts of the picked faces (indices into `data.faces`) and edges, by the faces' persistent names. */
export function pickFacts(data: PartData | null | undefined, names: string[], faces: number[], edges: EdgeInfo[], owner: (face: string) => string | null): Pick {
  const out: Pick = { faces: [], edges: [] };
  if (!data) return out;
  for (const i of faces) {
    const f = data.faces[i], name = names[i];
    if (!f || !name || out.faces.some(x => x.name === name)) continue;
    const kind = f.surface === "freeform" ? "other" : f.surface ?? f.type;
    out.faces.push({
      name, kind, feature: owner(name), centre: v3(f.center), area: r4(f.area),
      ...(f.normal ? { normal: v3(f.normal) } : {}),
      ...(f.axis && kind !== "plane" ? { axis: v3(f.axis) } : {}),
      ...(f.radius != null ? { radius: r4(f.radius) } : {}),
    });
  }
  for (const e of edges) {
    const a = names[e.faces[0]], b = names[e.faces[1]];
    if (!a || !b || a === b || out.edges.some(x => x.faces[0] === a && x.faces[1] === b)) continue;
    out.edges.push({
      faces: [a, b], kind: e.type, length: r4(e.length), mid: v3(e.mid),
      ...(e.radius != null ? { radius: r4(e.radius) } : {}),
      ...(e.dir && e.type === "line" ? { dir: v3(e.dir) } : {}),
    });
  }
  return out;
}

export const pickCount = (p: Pick) => p.faces.length + p.edges.length;

/** What `mc.selection()` gets in the sandbox: names only. */
export function pickSelection(p: Pick): { faces: string[]; edges: [string, string][]; marks?: Mark[] } {
  return { faces: p.faces.map(f => f.name), edges: p.edges.map(e => e.faces), ...(p.marks?.length ? { marks: p.marks } : {}) };
}

/** The part of the system message about the picks; "" when nothing is picked. */
export function pickText(p: Pick): string {
  return pickedText(p) + marksText(p.marks ?? []);
}

function pickedText(p: Pick): string {
  if (!pickCount(p)) return "";
  return `\n\nPicked in the view (when the user says "this", "these", "here", they mean these):\n${JSON.stringify(p)}\n` +
    "In the script, mc.selection() returns them: { faces: [{ face: name }], edges: [{ faces: [a, b] }] }. Pass them straight to p.fillet, p.chamfer or p.sketch.";
}

/** Rough size of a request in tokens: characters ÷ 4, rounded to 100 (FR-AI-005). */
export function tokenEstimate(chars: number): number {
  return Math.max(100, Math.round(chars / 4 / 100) * 100);
}
