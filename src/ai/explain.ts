// Explain my model (docs/FRS-ai.md AI7, FR-AI-050..054): which features fail and why, grouped by the feature that
// started it, with a cause and a next step for each, and a plain outline of the part. Pure: no key, no kernel.
import type { Feature, FeatureStatus, PartDoc, PlaneRef } from "../model/types";
import { featureRefs } from "../model/doc";

/** What kind of trouble a kernel code means (FR-AI-051). */
export type Cause = "value" | "reference" | "profile" | "toobig" | "empty" | "nobody" | "parent" | "kernel" | "other";

/** Message keys (English, translated by the caller) per cause: what it means and what to try. */
export const CAUSES: Record<Cause, { label: string; hint: string; action: string }> = {
  value: { label: "Value", hint: "A size, angle or count it was given cannot be used.", action: "Edit it and type another value" },
  reference: { label: "Lost pick", hint: "A face, edge or sketch it was picked on is gone, or none was picked.", action: "Edit it and pick again" },
  profile: { label: "Sketch", hint: "Its sketch does not give a shape it can use: a gap, a crossing or no closed outline.", action: "Edit the sketch: close the gaps and remove crossings" },
  toobig: { label: "Too big", hint: "The size is too big for the geometry around it.", action: "Try a smaller size" },
  empty: { label: "Nothing made", hint: "It leaves nothing, or changes nothing on the body.", action: "Check its direction, side and depth" },
  nobody: { label: "No body", hint: "There is no body before it to work on.", action: "Fix the feature above that makes the body, or move this one after it" },
  parent: { label: "Uses a broken item", hint: "A sketch, plane or other item it uses is suppressed or has an error.", action: "Turn on or fix the item it uses" },
  kernel: { label: "Kernel", hint: "The geometry kernel could not build it with these sizes.", action: "Change a size a little, or make the shape another way" },
  other: { label: "Error", hint: "", action: "Edit it" },
};

/** The cause of a kernel code. Codes come in families, so new ones mostly fall in the right place. */
export function causeOf(code: string | undefined): Cause {
  const c = code ?? "";
  if (c === "E-FT-PARENT") return "parent";
  if (c === "E-FT-NOBODY") return "nobody";
  if (c === "E-FT-ZERO" || /-(VALUES?|SIZE|ANGLE|COUNT|RANGE|RATIO)$/.test(c)) return "value";
  if (c === "E-FT-FILLET" || c === "E-FT-CHAMFER" || c === "E-FT-FULLROUND" || c === "E-FT-SHELL" || /^E-FT-SETBACK/.test(c) || /^E-SH-/.test(c) || /-TOOBIG$/.test(c)) return "toobig";
  if (c === "E-TN-LOST" || /^E-REF/.test(c) || /-(PICK|MISS|NOFACES|NOEDGES|NOVERTEX|NOSKETCH|NOFACE|NOEDGE)$/.test(c)) return "reference";
  if (c === "E-FT-PROFILE" || /^E-SK-/.test(c) || /-(PROFILE|SKETCH|OPEN|CONTOUR)$/.test(c)) return "profile";
  if (c === "E-FT-EMPTY" || c === "E-FT-NOCHANGE" || /-(EMPTY|NONE)$/.test(c)) return "empty";
  if (/^E-KRN/.test(c) || /-FAIL$/.test(c) || c === "E-FT-BOOL") return "kernel";
  return "other";
}

export interface Knock { id: string; name: string; code?: string }
/** A failure that does not come from another one, with the failures it brings down (FR-AI-050). */
export interface Root extends Knock { type: Feature["type"]; message: string; cause: Cause; knock: Knock[] }
export interface Warn { id: string; name: string; message: string }
export interface Explanation { total: number; failed: number; roots: Root[]; warnings: Warn[]; rolled: number; suppressed: number }

/**
 * Failures grouped by the feature that started them. A failed feature comes from an earlier failed one when it
 * uses it (a sketch, plane, axis or curve: `featureRefs`), when one of its picked faces or edges was made by it
 * (face names start with the owner's id), or, when it has no body or lost a pick, from the nearest failed
 * feature above it. The chain is followed to the first.
 */
export function explainFailures(doc: PartDoc, statuses: FeatureStatus[]): Explanation {
  const st = new Map(statuses.map(s => [s.id, s]));
  const order = new Map(doc.features.map((f, i) => [f.id, i]));
  const failed = doc.features.filter(f => st.get(f.id) && !st.get(f.id)!.ok);
  const bad = new Set(failed.map(f => f.id));
  const from = new Map<string, string>();
  for (const f of failed) {
    const i = order.get(f.id)!, before = (id: string) => bad.has(id) && order.get(id)! < i;
    const refs = featureRefs(f);
    let up = refs.features.find(before)
      ?? refs.faces.map(n => n.split(":")[0]).find(before);
    const code = st.get(f.id)!.code;
    if (!up && (code === "E-FT-NOBODY" || code === "E-TN-LOST" || code === "E-FT-PARENT")) {
      const prev = failed.filter(g => order.get(g.id)! < i);
      up = prev.length ? prev[prev.length - 1].id : undefined;
    }
    if (up) from.set(f.id, up);
  }
  const rootOf = (id: string) => { let r = id; const seen = new Set<string>(); while (from.has(r) && !seen.has(r)) { seen.add(r); r = from.get(r)!; } return r; };
  const roots: Root[] = [];
  for (const f of failed) {
    if (rootOf(f.id) !== f.id) continue;
    const s = st.get(f.id)!;
    roots.push({ id: f.id, name: f.name, type: f.type, code: s.code, message: s.message ?? "", cause: causeOf(s.code), knock: [] });
  }
  for (const f of failed) {
    const r = rootOf(f.id);
    if (r !== f.id) roots.find(x => x.id === r)?.knock.push({ id: f.id, name: f.name, code: st.get(f.id)!.code });
  }
  const warnings = doc.features.filter(f => st.get(f.id)?.code === "warning").map(f => ({ id: f.id, name: f.name, message: st.get(f.id)!.warning ?? "" }));
  const rolled = statuses.filter(s => s.code === "rolled-back").length, suppressed = statuses.filter(s => s.code === "suppressed").length;
  return { total: doc.features.length, failed: failed.length, roots, warnings, rolled, suppressed };
}

/** A sentence key and its values; the caller translates. */
export interface Line { id: string; key: string; params: Record<string, string | number>; state: "ok" | "bad" | "warn" | "off" | "rolled" }

const num = (n: { v: number } | undefined) => (n ? +n.v.toFixed(3) : 0);

/** Plain outline of the part, one sentence per feature (FR-AI-052). */
export function outline(doc: PartDoc, statuses: FeatureStatus[]): Line[] {
  const st = new Map(statuses.map(s => [s.id, s]));
  const name = (id: string) => doc.features.find(f => f.id === id)?.name ?? id;
  const plane = (p: PlaneRef | undefined): string => (!p ? "?" : "std" in p ? `${p.std}` : "plane" in p ? name(p.plane) : "face" in p ? "@face" : "@other");
  return doc.features.map(f => {
    const s = st.get(f.id);
    const state: Line["state"] = f.suppressed || s?.code === "suppressed" ? "off" : s?.code === "rolled-back" ? "rolled" : s && !s.ok ? "bad" : s?.code === "warning" ? "warn" : "ok";
    const p: Record<string, string | number> = { name: f.name };
    let key = "{name}: {kind}";
    switch (f.type) {
      case "sketch": {
        const n = f.ents.filter(e => e.t !== "point" && !e.cons && !("ref" in e && e.ref)).length;
        p.n = n; p.on = plane(f.plane);
        key = p.on === "@face" ? "{name}: a sketch on a face with {n} curve|{name}: a sketch on a face with {n} curves" : "{name}: a sketch on {on} with {n} curve|{name}: a sketch on {on} with {n} curves";
        break;
      }
      case "extrude":
        p.sketch = name(f.sketch); p.d = num(f.depth);
        key = f.op === "cut"
          ? (f.end === "blind" ? "{name}: cuts {sketch} {d} mm deep" : f.end === "through" || f.end === "through2" ? "{name}: cuts {sketch} through all" : "{name}: cuts {sketch}")
          : (f.end === "blind" ? "{name}: extrudes {sketch} {d} mm" : "{name}: extrudes {sketch}");
        break;
      case "revolve":
        p.sketch = name(f.sketch); p.a = num(f.angle);
        key = f.op === "cut" ? "{name}: cuts by turning {sketch} {a}°" : "{name}: turns {sketch} {a}° about an axis";
        break;
      case "fillet":
        p.n = f.edges.length; p.r = num(f.radius);
        key = "{name}: rounds {n} edge at R {r} mm|{name}: rounds {n} edges at R {r} mm";
        break;
      case "chamfer":
        p.n = f.edges.length; p.d = num(f.distance);
        key = "{name}: chamfers {n} edge by {d} mm|{name}: chamfers {n} edges by {d} mm";
        break;
      case "hole":
        p.n = f.pts?.length ?? 0;
        key = "{name}: {n} hole|{name}: {n} holes";
        break;
      case "shell":
        p.d = num(f.thickness);
        key = "{name}: hollows the body, walls {d} mm";
        break;
      default:
        p.kind = KIND[f.type] ?? "a feature";
    }
    return { id: f.id, key, params: p, state };
  });
}

/** Plain names of other feature types for the outline (English keys). */
const KIND: Partial<Record<Feature["type"], string>> = {
  plane: "a reference plane", axis: "a reference axis", point: "a reference point", csys: "a coordinate system", draft: "draft on faces",
  mirror: "a mirror copy", lpattern: "a linear pattern", cpattern: "a circular pattern", spattern: "a sketch or table pattern", thread: "a thread",
  helix: "a helix", sweep: "a sweep", loft: "a loft", rib: "a rib", split: "a split line", import: "an inserted body", combine: "combines bodies",
  bsplit: "splits a body", delbody: "deletes or keeps bodies", movebody: "moves or copies bodies", scale: "scales bodies", delface: "deletes faces",
  moveface: "moves faces", heal: "checks and heals the body", dome: "a dome", wrap: "wraps a sketch onto a face", flex: "bends or twists bodies",
  sketch3d: "a 3D sketch", curve: "a curve", indent: "an indent", intersect: "intersects bodies",
};

/** What goes to the model for "Explain in words" (FR-AI-053): the outline, the failures and the warnings. */
export function explainMessage(lines: string[], problems: string[], warnings: string[], language = "English"): string {
  return [
    "The part, feature by feature:", ...lines.map(l => `- ${l}`),
    "", problems.length ? "What fails:" : "Everything builds.", ...problems.map(l => `- ${l}`),
    ...(warnings.length ? ["", "Warnings:", ...warnings.map(l => `- ${l}`)] : []),
    "", `Answer in ${language}.`,
  ].join("\n");
}

export const EXPLAIN_PROMPT = `You explain a part in a CAD app to the person who designs it. You get its features in order and what fails.
Answer in plain sentences, in the language named at the end of the message, in at most 8 sentences: first what the part is, then, if something fails, why and the one change most likely to fix it.
Do not write code or macros. Do not invent features that are not listed. Name features by the names given.`;
