// "Tidy up my model" (docs/FRS-ai.md AI9, FR-AI-070..072): what keeps a part's design intent hard to read or easy to
// break, found by rules on the document alone, and the fixes, each a change of a copy of the document. Pure: no DOM,
// no kernel; names are given through `tr`, so they come out in the interface language.
import { dependants, isDefaultName } from "../model/doc";
import type { Feature, Num, PartDoc, SketchFeature } from "../model/types";
import { renameEverywhere, validVarName } from "../model/params";
import { solve } from "../sketch/solver";
import { fullyDefineSketch } from "../sketch/define";

export type Tr = (key: string, params?: Record<string, string | number>) => string;
/** A plain formatter for tests: fills {name} in the English key. */
export const plainTr: Tr = (k, p = {}) => k.replace(/\{(\w+)\}/g, (_, n) => String(p[n] ?? ""));

/** One place a length is typed: a feature value (`key` = its field) or a sketch dimension (`key` = the dimension id). */
export interface Place { id: string; key: string; label: string }

export type Finding =
  | { kind: "name"; id: string; name: string; to: string }
  | { kind: "define"; id: string; name: string; dof: number }
  | { kind: "conflict"; id: string; name: string }
  | { kind: "lost"; id: string; name: string }
  | { kind: "repeat"; id: string; value: number; places: Place[] }
  | { kind: "unused"; id: string; name: string }
  | { kind: "empty"; id: string; name: string }
  | { kind: "folder"; id: string; name: string };

/** Worst first: what breaks a rebuild, then what hides the intent, then housekeeping. */
export const ORDER: Finding["kind"][] = ["conflict", "lost", "define", "name", "repeat", "unused", "empty", "folder"];

const UNIT_F: Record<string, number> = { mm: 1, cm: 0.1, m: 0.001, in: 1 / 25.4, ft: 1 / 304.8 };
/** A length in the document's unit, at most 3 decimals ("10 mm", "0.25 in"). */
export function lengthText(mm: number, unit: string, tr: Tr = plainTr) {
  const v = +(mm * (UNIT_F[unit] ?? 1)).toFixed(3);
  return `${v} ${tr(unit)}`;
}
const plain = (mm: number, unit: string) => String(+(mm * (UNIT_F[unit] ?? 1)).toFixed(3));
const num = (n: Num | undefined) => (n ? n.v : 0);

/** Keys of feature values that are not lengths (angles, factors, ratios…): never offered as repeated sizes. */
const NOT_LENGTH = /angle|factor|ratio|rho|rpm|scale|twist|share|weight|^k$|pitchang|turns|count/i;

/** Curves a person drew in a sketch: not points, not hidden copies of model edges. */
const curves = (sk: SketchFeature) => sk.ents.filter(e => e.t !== "point" && !("ref" in e && e.ref));
/** Anything drawn at all, construction included. */
const drawn = (sk: SketchFeature) => sk.ents.filter(e => !("ref" in e && e.ref)).length + (sk.pictures?.length ?? 0);

/** Features the rules look at: built ones (not suppressed, above the rollback bar). */
function live(doc: PartDoc): Feature[] {
  const end = doc.rollback ?? doc.features.length;
  return doc.features.filter((f, i) => i < end && !f.suppressed);
}

/** The name a feature's work suggests ("Boss 10 mm"), or null when no rule fits. */
export function ruleName(f: Feature, doc: PartDoc, tr: Tr = plainTr): string | null {
  const u = doc.units?.length ?? "mm", L = (n: Num | undefined) => lengthText(num(n), u, tr);
  switch (f.type) {
    case "extrude": {
      const through = f.end === "through" || f.end === "through2";
      if (f.op === "cut") return through ? tr("Cut through") : f.end === "blind" ? tr("Cut {d} deep", { d: L(f.depth) }) : tr("Cut");
      return f.end === "blind" ? tr("Boss {d}", { d: L(f.depth) }) : tr("Boss");
    }
    case "revolve": {
      const a = +num(f.angle).toFixed(2);
      return f.op === "cut" ? tr("Revolve cut {a}°", { a }) : tr("Revolve {a}°", { a });
    }
    case "fillet": return f.kind ? null : f.multi || f.variable ? tr("Fillet") : tr("Fillet R{r}", { r: plain(num(f.radius), u) });
    case "chamfer": return tr("Chamfer {d}", { d: L(f.distance) });
    case "hole": {
      const n = f.pts?.length ?? 0, size = f.size && f.kind !== "simple" ? f.size : `Ø${plain(num(f.diameter), u)}`;
      return n > 1 ? tr("Hole {size} ×{n}", { size, n }) : tr("Hole {size}", { size });
    }
    case "shell": return tr("Shell {d}", { d: L(f.thickness) });
    case "lpattern": return tr("Linear pattern ×{n}", { n: f.count * (f.count2 && f.dir2 ? f.count2 : 1) });
    case "cpattern": return tr("Circular pattern ×{n}", { n: f.count });
    case "mirror": return tr("Mirror");
    default: return null;
  }
}

/** A sketch name that stays usable in equations ("D1@Sketch_Boss_10mm"): letters, digits, "_" and ".". */
export function safeName(s: string): string {
  return s.replace(/(\d) (?=[a-zа-яё])/gi, "$1").replace(/ё/g, "е").replace(/Ё/g, "Е").replace(/[^\wа-я.]+/gi, "_").replace(/_+/g, "_").replace(/^_|_$/g, "");
}

/** The feature that uses a sketch as its profile (or holes' positions), if one does. */
function consumer(doc: PartDoc, sk: SketchFeature): Feature | null {
  return doc.features.find(f => f.id !== sk.id && (f as { sketch?: unknown }).sketch === sk.id) ?? null;
}

/** Suggested names for every default-named live feature a rule fits; unique within the part. */
export function suggestNames(doc: PartDoc, tr: Tr = plainTr): Map<string, string> {
  const out = new Map<string, string>();
  const taken = new Set(doc.features.filter(f => !isDefaultName(f.name)).map(f => f.name));
  const unique = (base: string) => { let n = base, k = 2; while (taken.has(n)) n = `${base} (${k++})`; taken.add(n); return n; };
  const feats = live(doc);
  // Features first: a sketch takes its name from the feature that uses it.
  for (const f of feats) {
    if (f.type === "sketch" || !isDefaultName(f.name)) continue;
    const to = ruleName(f, doc, tr);
    if (to) out.set(f.id, unique(to));
  }
  for (const f of feats) {
    if (f.type !== "sketch" || !isDefaultName(f.name)) continue;
    const c = consumer(doc, f);
    if (!c) continue;
    const cname = out.get(c.id) ?? (isDefaultName(c.name) ? null : c.name);
    if (!cname) continue;
    const base = safeName(`${tr("Sketch")} ${cname}`);
    let n = base, k = 2;
    while (taken.has(n)) n = `${base}_${k++}`;
    taken.add(n);
    out.set(f.id, n);
  }
  for (const [id, n] of out) if (doc.features.find(f => f.id === id)?.name === n) out.delete(id);
  return out;
}

/** Repeated plain lengths: the same value typed in two or more places across two or more features. */
export function repeats(doc: PartDoc, tr: Tr = plainTr): Extract<Finding, { kind: "repeat" }>[] {
  const by = new Map<string, Place[]>();
  const add = (v: number, p: Place) => {
    if (!(v >= 0.1)) return;
    const k = v.toFixed(6);
    by.set(k, [...(by.get(k) ?? []), p]);
  };
  for (const f of live(doc)) {
    if (f.type === "sketch") {
      for (const d of f.dims) if (!d.driven && d.t !== "angle" && !d.val.expr && !d.ord) add(d.val.v, { id: f.id, key: d.id, label: `${d.name}@${f.name}` });
      continue;
    }
    if (f.type === "sketch3d") continue;
    for (const [k, v] of Object.entries(f)) {
      if (!v || typeof v !== "object" || !("v" in v) || typeof (v as Num).v !== "number" || (v as Num).expr || NOT_LENGTH.test(k)) continue;
      add((v as Num).v, { id: f.id, key: k, label: tr("{key} of {name}", { key: tr(keyLabel(k)), name: f.name }) });
    }
  }
  const out: Extract<Finding, { kind: "repeat" }>[] = [];
  for (const [k, places] of by) {
    if (places.length < 2 || new Set(places.map(p => p.id)).size < 2) continue;
    out.push({ kind: "repeat", id: `r:${k}`, value: +k, places });
  }
  return out.sort((a, b) => b.places.length - a.places.length || b.value - a.value);
}

/** Plain words for the feature value names repeats list (English keys). */
const KEY_LABELS: Record<string, string> = { depth: "depth", depth2: "depth 2", radius: "radius", distance: "distance", distance2: "distance 2", thickness: "thickness", diameter: "diameter", spacing: "spacing", spacing2: "spacing 2", offset: "offset", height: "height", pitch: "pitch", width: "width", length: "length" };
export const keyLabel = (k: string) => KEY_LABELS[k] ?? k;

/** Every finding for the part, worst first. */
export function findIntent(doc: PartDoc, tr: Tr = plainTr): Finding[] {
  const out: Finding[] = [];
  const feats = live(doc), last = doc.features[doc.features.length - 1];
  for (const [id, to] of suggestNames(doc, tr)) out.push({ kind: "name", id, name: doc.features.find(f => f.id === id)!.name, to });
  for (const f of feats) {
    if (f.type !== "sketch") continue;
    if (!drawn(f)) {
      if (!dependants(doc, f.id).length) out.push({ kind: "empty", id: f.id, name: f.name });
      continue;
    }
    if (f.rels.some(r => r.dangling)) out.push({ kind: "lost", id: f.id, name: f.name });
    if (curves(f).length) {
      const r = solve(JSON.parse(JSON.stringify(f)) as SketchFeature);
      if (r.status !== "ok" || r.over.length) out.push({ kind: "conflict", id: f.id, name: f.name });
      else if (r.dof > 0) out.push({ kind: "define", id: f.id, name: f.name, dof: r.dof });
      if (f !== last && !dependants(doc, f.id).length) out.push({ kind: "unused", id: f.id, name: f.name });
    }
  }
  out.push(...repeats(doc, tr));
  const ids = new Set(doc.features.map(f => f.id));
  for (const g of doc.folders ?? []) if (!g.ids.some(i => ids.has(i))) out.push({ kind: "folder", id: g.id, name: g.name });
  return out.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
}

/** Why a variable name cannot be used (an English key), or "" when it can. */
export function varNameProblem(doc: PartDoc, name: string): string {
  const v = name.trim();
  if (!v) return "Type a name";
  if (!validVarName(v)) return "Start with a letter; use letters, digits and _";
  if ((doc.vars ?? []).some(x => x.name.toLowerCase() === v.toLowerCase())) return "A variable has this name";
  return "";
}

/** A free variable name "Size1", "Size2"… */
export function nextVarName(doc: PartDoc, base = "Size"): string {
  const used = new Set((doc.vars ?? []).map(v => v.name.toLowerCase()));
  let n = 1;
  while (used.has(`${base}${n}`.toLowerCase())) n++;
  return `${base}${n}`;
}

// ---- Fixes: each changes the document passed in (a copy the store hands over) ----

export function applyRename(d: PartDoc, id: string, to: string) {
  const f = d.features.find(x => x.id === id);
  if (!f || !to.trim() || f.name === to.trim()) return false;
  const from = f.name;
  f.name = to.trim();
  if (f.type === "sketch") for (const dm of f.dims) renameEverywhere(d, `${dm.name}@${from}`, `${dm.name}@${f.name}`);
  return true;
}
/** Fully defines a sketch; returns the relations and dimensions added (0 = nothing could be added). */
export function applyDefine(d: PartDoc, id: string): number {
  const i = d.features.findIndex(x => x.id === id);
  const sk = d.features[i];
  if (!sk || sk.type !== "sketch") return 0;
  const r = fullyDefineSketch(sk);
  if (r.added) d.features[i] = r.sketch;
  return r.added;
}

/** Makes a global variable holding the value and every place use it. */
export function applyLink(d: PartDoc, rep: Extract<Finding, { kind: "repeat" }>, name: string) {
  const unit = d.units?.length ?? "mm";
  const v = +rep.value.toFixed(6);
  (d.vars ??= []).push({ name, expr: unit === "mm" ? String(v) : `${v} mm`, kind: "length" });
  for (const p of rep.places) {
    const f = d.features.find(x => x.id === p.id);
    if (!f) continue;
    if (f.type === "sketch") { const dm = f.dims.find(x => x.id === p.key); if (dm) dm.val = { v: dm.val.v, expr: name }; continue; }
    const n = (f as unknown as Record<string, Num>)[p.key];
    if (n && typeof n === "object") (f as unknown as Record<string, Num>)[p.key] = { ...n, expr: name };
  }
}

/** Deletes a sketch nothing uses. */
export function applyDelete(d: PartDoc, id: string) {
  const i = d.features.findIndex(x => x.id === id);
  if (i < 0 || dependants(d, id).length) return false;
  d.features.splice(i, 1);
  if (d.rollback != null && i < d.rollback) d.rollback--;
  for (const g of d.folders ?? []) g.ids = g.ids.filter(x => x !== id);
  return true;
}

export function applyRemoveFolder(d: PartDoc, id: string) {
  const n = d.folders?.length ?? 0;
  d.folders = (d.folders ?? []).filter(g => g.id !== id);
  return d.folders.length < n;
}

/** Clean up all: renames, Fully define where it adds something, empty sketches, empty folders. Counts what changed. */
export function applyAll(d: PartDoc, findings: Finding[]) {
  const done = { renamed: 0, defined: 0, deleted: 0, folders: 0 };
  // Sketches first, so a feature renamed later still finds its sketch's dims by their old names: renames touch names only.
  for (const f of findings) if (f.kind === "define" && applyDefine(d, f.id)) done.defined++;
  for (const f of findings) if (f.kind === "empty" && applyDelete(d, f.id)) done.deleted++;
  for (const f of findings) if (f.kind === "folder" && applyRemoveFolder(d, f.id)) done.folders++;
  for (const f of findings) if (f.kind === "name" && applyRename(d, f.id, f.to)) done.renamed++;
  return done;
}

/** What "Name with Assistant" puts in the box: the features in order with what they do. */
export function nameRequest(doc: PartDoc, findings: Finding[], tr: Tr = plainTr): string {
  const names = findings.filter((f): f is Extract<Finding, { kind: "name" }> => f.kind === "name");
  const list = names.map(n => `${n.name} (${n.to})`).join(", ");
  return tr("Give these features names that say what they are for in this part, then rename them: {list}", { list });
}
