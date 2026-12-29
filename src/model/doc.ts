// Document store: every change goes through `change()` (a command with a label),
// which gives undo/redo, dirty tracking and autosave in one place (FRS 6.2, 7.4).
// Undo keeps whole snapshots: part documents are small JSON, and snapshots can't drift.
import { weldRefs } from "../weldments/refs";
import { SCHEMA, pathId, dir2Apart, type Feature, type FeatureType, type PartDoc, type LineRef, type PlaneRef, type VertexRef } from "./types";
import { snap, restore, sameSnap, isSnapOf, snapSize, type Snap } from "../undoSnap";

const UNDO_DEPTH = 200;

export const uid = (p = "") => p + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);

export function newPart(name = "Part1"): PartDoc {
  return {
    schema: SCHEMA, kind: "part", id: uid("d_"), name,
    units: { length: "mm", decimals: 2 },
    props: {},
    features: [],
    rollback: null,
    naming: 4,
  };
}

/** English base names; shown translated, stored as is. */
const BASE: Record<FeatureType, string> = { sketch: "Sketch", extrude: "Extrude", revolve: "Revolve", fillet: "Fillet", chamfer: "Chamfer", plane: "Plane", axis: "Axis", point: "Point", csys: "Coordinate system", shell: "Shell", draft: "Draft", mirror: "Mirror", lpattern: "LPattern", cpattern: "CirPattern", hole: "Hole", thread: "Thread", helix: "Helix", sweep: "Sweep", route: "Route", loft: "Loft", rib: "Rib", split: "Split Line", combine: "Combine", indent: "Indent", bsplit: "Split", delbody: "Body-Delete/Keep", movebody: "Body-Move/Copy", import: "Imported", heal: "Check-Heal", scale: "Scale", delface: "DeleteFace", moveface: "MoveFace", dome: "Dome", wrap: "Wrap", flex: "Flex", deform: "Deform", planesurf: "Surface-Plane", extsurf: "Surface-Extrude", offsurf: "Surface-Offset", knit: "Surface-Knit", thicken: "Thicken", replaceface: "ReplaceFace", revsurf: "Surface-Revolve", loftsurf: "Surface-Loft", trimsurf: "Surface-Trim", fillsurf: "Surface-Fill", extendsurf: "Surface-Extend", curve: "Curve", sweepsurf: "Surface-Sweep", sketch3d: "3DSketch", untrimsurf: "Surface-Untrim", intersect: "Intersect", member: "Structural Member", trimext: "Trim/Extend", endcap: "End cap", gusset: "Gusset", weldbead: "Fillet Bead", spattern: "SketchPattern", smloft: "Lofted-Bend", smbase: "Base-Flange", smflange: "Edge-Flange", smhem: "Hem", smbend: "Sketched-Bend", smjog: "Jog", smtab: "Tab", smcross: "Cross-Break", smvent: "Vent", smcut: "Normal-Cut", smconvert: "Convert-Solid", sminsert: "Insert-Bends", smform: "Form-Tool", smunfold: "Unfold", smfold: "Fold", smrelief: "Corner-Relief", smgusset: "Sheet-Metal-Gusset", smcorner: "Break-Corner", smclosed: "Closed-Corner", smmiter: "Miter-Flange", smswept: "Swept-Flange", smflat: "Flat-Pattern", smtabslot: "Tab-and-Slot", smrip: "Rip", custom: "Custom" };
/** Every feature type this version knows: a file with another one needs a newer app. */
export const FEATURE_TYPES: readonly string[] = Object.keys(BASE);

export function nextName(doc: PartDoc, type: FeatureType, cut = false, own?: string) {
  const base = own ?? (cut ? (type === "revolve" ? "Revolve cut" : type === "sweep" ? "Cut-Sweep" : type === "loft" ? "Cut-Loft" : "Cut") : BASE[type]);
  let n = 1;
  const names = new Set(doc.features.map(f => f.name));
  while (names.has(`${base}${n}`)) n++;
  return `${base}${n}`;
}

/** Bases of the names features get when made ("Extrude", "Cut", …), longest first so "Revolve cut" wins over "Revolve". */
const DEFAULT_BASES = [...new Set([...Object.values(BASE), "Cut", "Revolve cut", "Cut-Sweep", "Cut-Loft", "TablePattern", "CurvePattern", "FillPattern", "Boundary-Boss", "Cut-Boundary"])].sort((a, b) => b.length - a.length);
/** True for a name a feature got when it was made (Extrude2), not one a person typed. */
export function isDefaultName(name: string): boolean {
  return DEFAULT_BASES.some(b => name.length > b.length && name.startsWith(b) && /^\d+$/.test(name.slice(b.length)));
}

export class DocStore {
  private undoStack: { doc: Snap; label: string; seq?: number }[] = [];
  private redoStack: { doc: Snap; label: string }[] = [];
  private seq = 0;
  /** Counts edits (changes, undo and redo), not what a rebuild refreshes by itself: document tabs compare it. */
  rev = 0;
  private listeners: ((why: string) => void)[] = [];
  /** Snapshot at the last save, to tell whether there are unsaved changes. */
  private savedAt: Snap;
  doc: PartDoc;
  /** Runs on every change before it is stored (re-evaluates equations). */
  normalize: ((d: PartDoc) => void) | null = null;

  constructor(doc: PartDoc) {
    this.doc = doc;
    this.savedAt = snap(doc);
  }

  onChange(fn: (why: string) => void) { this.listeners.push(fn); }
  private emit(why: string) { for (const l of this.listeners) l(why); }

  /** Applies a change; the label names it in the undo button ("Undo Extrude1 depth"). */
  change(label: string, fn: (d: PartDoc) => void) {
    const before = snap(this.doc);
    const next = restore<PartDoc>(before);
    fn(next);
    this.normalize?.(next);
    if (sameSnap(snap(next), before)) return false;
    this.undoStack.push({ doc: before, label, seq: ++this.seq });
    if (this.undoStack.length > UNDO_DEPTH) this.undoStack.shift();
    this.redoStack = [];
    this.doc = next;
    this.rev++;
    this.emit(label);
    return true;
  }

  /**
   * Updates the document in place without an undo step or a change event: results the rebuild
   * derives from it (On edge curves that followed the model). Undo goes back to a document the
   * next rebuild derives the same way.
   */
  amend(fn: (d: PartDoc) => void) { fn(this.doc); }

  /** Like `amend`, and a saved document stays saved: what changes is only what the next rebuild would derive again. */
  amendQuiet(fn: (d: PartDoc) => void) {
    const clean = !this.dirty;
    fn(this.doc);
    if (clean) this.savedAt = snap(this.doc);
  }

  /** A parked part takes another version of its document as one undo step, without telling the listeners (its tab is not shown). */
  takeQuiet(label: string, doc: PartDoc) {
    this.undoStack.push({ doc: snap(this.doc), label, seq: ++this.seq });
    if (this.undoStack.length > UNDO_DEPTH) this.undoStack.shift();
    this.redoStack = [];
    this.doc = doc;
    this.rev++;
  }

  /** Replaces the document without an undo step (opening a file). */
  reset(doc: PartDoc) {
    this.rev++;
    this.doc = doc;
    this.undoStack = [];
    this.redoStack = [];
    this.savedAt = snap(doc);
    this.emit("open");
  }

  /** A mark for `collapse`: steps made after it can be merged into one. */
  mark() { return this.seq + 1; }

  /** Merges the undo steps made since `mark` into one (leaving a sketch: FR-UND-003). */
  collapse(mark: number, label: string) {
    const i = this.undoStack.findIndex(s => (s.seq ?? 0) >= mark);
    if (i < 0) return;
    const first = this.undoStack[i];
    this.undoStack.splice(i, this.undoStack.length - i, { doc: first.doc, label, seq: first.seq });
  }

  /**
   * Throws away the steps made since `mark` (a command cancelled after it changed the document, such as a hole
   * whose position sketch was made in it): the document goes back to before them, with no redo. False when none.
   */
  discardSince(mark: number) {
    const i = this.undoStack.findIndex(s => (s.seq ?? 0) >= mark);
    if (i < 0) return false;
    this.doc = restore<PartDoc>(this.undoStack[i].doc);
    this.undoStack.splice(i);
    this.redoStack = [];
    this.rev++;
    this.emit("discard");
    return true;
  }

  get canUndo() { return this.undoStack.length > 0; }
  get canRedo() { return this.redoStack.length > 0; }
  get undoLabel() { return this.undoStack.at(-1)?.label ?? ""; }
  get redoLabel() { return this.redoStack.at(-1)?.label ?? ""; }

  /** Names of the steps Undo / Redo would take, newest first (FR-UND-005). */
  history(n = 20) { return { undo: this.undoStack.slice(-n).reverse().map(s => s.label), redo: this.redoStack.slice(-n).reverse().map(s => s.label) }; }

  undo() {
    const s = this.undoStack.pop();
    if (!s) return;
    this.redoStack.push({ doc: snap(this.doc), label: s.label });
    this.doc = this.keepViews(restore<PartDoc>(s.doc));
    this.rev++;
    this.emit("undo");
  }

  redo() {
    const s = this.redoStack.pop();
    if (!s) return;
    this.undoStack.push({ doc: snap(this.doc), label: s.label });
    this.doc = this.keepViews(restore<PartDoc>(s.doc));
    this.rev++;
    this.emit("redo");
  }

  /** Named views are view data (FR-UI-104, FR-UND-004): undo and redo keep the current ones. */
  private keepViews(d: PartDoc) {
    if (this.doc.views?.length) d.views = this.doc.views; else delete d.views;
    return d;
  }

  get dirty() { return !isSnapOf(this.doc, this.savedAt); }
  /** What the undo history holds, long strings counted once (tests, debug handle). */
  historySize() { return snapSize([...this.undoStack.map(s => s.doc), ...this.redoStack.map(s => s.doc), this.savedAt]); }
  markSaved() { this.savedAt = snap(this.doc); this.emit("saved"); }
  /** Recovered work: unsaved until saved, whatever it holds. */
  markUnsaved() { this.savedAt = ""; this.emit("Recover"); }
  /** Marks a parked document saved without telling the listeners (its tab is not shown). */
  markSavedQuiet() { this.savedAt = snap(this.doc); }
  /** Marks a parked document unsaved without telling the listeners. */
  markUnsavedQuiet() { this.savedAt = ""; }

  /** A feature by id; an id inside a custom feature's output (`<id>~<k>`) gives that custom feature (SC11). */
  feature(id: string): Feature | undefined {
    const own = id.split("~")[0];
    return this.doc.features.find(f => f.id === own);
  }
}

/** Names of model faces and features a feature refers to (for dependants and repair). */
export function featureRefs(f: Feature): { faces: string[]; features: string[] } {
  const faces: string[] = [], features: string[] = [];
  const plane = (p: PlaneRef | undefined) => {
    if (!p) return;
    if ("face" in p) faces.push(p.face.name);
    else if ("plane" in p) features.push(p.plane);
  };
  if (f.type === "extrude" || f.type === "revolve") features.push(f.sketch);
  if (f.type === "extrude" || f.type === "revolve") plane(f.upTo);
  if (f.type === "extrude" || f.type === "revolve" || f.type === "sweep" || f.type === "loft" || f.type === "hole") faces.push(...(f.scope ?? []).map(x => x.name));
  if (f.type === "extrude") {
    const vtx = (v: VertexRef | undefined) => { if (v) { if ("point" in v) features.push(v.point); else faces.push(...v.edge.faces); } };
    if (f.end === "vertex") vtx(f.upToVertex);
    if (f.end === "body" && f.upToBody) faces.push(f.upToBody.name);
    if (f.start === "surface") plane(f.startRef);
    if (f.start === "vertex") vtx(f.startVertex);
    // Direction 2's own end (FR-FT-011).
    if (dir2Apart(f)) {
      if (f.end2 === "upto" || f.end2 === "offset") plane(f.upTo2);
      if (f.end2 === "vertex") vtx(f.upToVertex2);
      if (f.end2 === "body" && f.upToBody2) faces.push(f.upToBody2.name);
    }
  }
  if (f.type === "thread" && f.edge) faces.push(...f.edge.faces);
  if (f.type === "sketch") {
    plane(f.plane);
    if (f.xAxis) faces.push(...f.xAxis.edge.faces);
    // Curves converted from another sketch follow it, so that sketch is a parent.
    for (const r of f.rels) if (r.ext?.sk && !features.includes(r.ext.sk.sketch)) features.push(r.ext.sk.sketch);
  }
  if (f.type === "sketch3d") for (const q of f.pts) if (q.at) features.push(q.at.sketch);
  if (f.type === "plane" && f.mode !== "refs") { plane(f.base); if (f.axis) faces.push(...f.axis.faces); }
  if (f.type === "axis" || f.type === "point") { if (f.edge) faces.push(...f.edge.faces); if (f.face) faces.push(f.face.name); }
  if (f.type === "axis") for (const p of f.planes ?? []) plane(p);
  if (f.type === "csys" && f.origin) { if ("point" in f.origin) features.push(f.origin.point); else faces.push(...f.origin.edge.faces); }
  if (f.type === "fillet" || f.type === "chamfer") for (const e of f.edges) faces.push(...e.faces);
  if (f.type === "chamfer") for (const v of f.vertices ?? []) { if ("point" in v) features.push(v.point); else faces.push(...v.edge.faces); }
  if (f.type === "shell") faces.push(...(f.multi ?? []).map(x => x.name));
  if (f.type === "fillet") for (const x of [...(f.faces1 ?? []), ...(f.faces2 ?? []), ...(f.center ?? [])]) faces.push(x.name);
  const line = (l: LineRef | undefined) => {
    if (!l) return;
    if (l.edge) faces.push(...l.edge.faces);
    if (l.face) faces.push(l.face.name);
    if (l.axis) features.push(l.axis);
    if (l.sk) features.push(l.sk.sketch);
  };
  if (f.type === "revolve" || f.type === "revsurf") line(f.axisRef);
  if (f.type === "csys") { line(f.x); line(f.z); }
  if (f.type === "plane") {
    line(f.about);
    for (const r of f.refs ?? []) { plane(r.plane); line(r.line); if (r.point) { if ("point" in r.point) features.push(r.point.point); else faces.push(...r.point.edge.faces); } }
  }
  // An inserted part's own faces (`a`) are its own output; what it is mated to stands before it.
  if (f.type === "import") for (const m of f.mates ?? []) { plane(m.b?.plane); line(m.b?.line); const v = m.b?.point; if (v) { if ("point" in v) features.push(v.point); else faces.push(...v.edge.faces); } }
  if (f.type === "moveface") line(f.axis);
  if (f.type === "wrap") { features.push(f.sketch); if (f.face) faces.push(f.face.name); }
  if (f.type === "hole") { if (f.sketch) features.push(f.sketch); else plane(f.plane); if (f.end === "upto") plane(f.upTo); }
  if (f.type === "shell" || f.type === "delface" || f.type === "moveface" || f.type === "dome") faces.push(...f.faces.map(x => x.name));
  if (f.type === "draft") { plane(f.plane); faces.push(...f.faces.map(x => x.name)); for (const e of f.parting ?? []) faces.push(...e.faces); }
  if (f.type === "mirror" || f.type === "lpattern" || f.type === "cpattern" || f.type === "spattern") faces.push(...(f.faces ?? []).map(x => x.name), ...(f.bodies ?? []).map(x => x.name));
  if (f.type === "spattern") { features.push(...f.features); if (f.sketch) features.push(f.sketch); if (f.csys) features.push(f.csys); if (f.path) features.push(pathId(f.path)); }
  if (f.type === "mirror") { plane(f.plane); features.push(...f.features); }
  if (f.type === "lpattern") { line(f.dir); line(f.dir2); plane(f.upTo); plane(f.upTo2); features.push(...f.features); }
  if (f.type === "cpattern") { line(f.axis); features.push(...f.features); }
  if (f.type === "helix") features.push(f.sketch);
  if (f.type === "route") features.push(f.path);
  if (f.type === "sweep") { if (f.profile) features.push(f.profile); if (f.path) features.push(pathId(f.path)); if (f.guide) features.push(pathId(f.guide)); }
  if (f.type === "sweepsurf") { features.push(f.profile); if (f.path) features.push(pathId(f.path)); }
  if (f.type === "curve") { if (f.sketch) features.push(f.sketch); for (const e of f.edges ?? []) faces.push(...e.faces); faces.push(...(f.faces ?? []).map(x => x.name)); }
  if (f.type === "loft") { features.push(...f.profiles); if (f.centerline) features.push(pathId(f.centerline)); for (const g of f.guides ?? []) features.push(pathId(g)); }
  if (f.type === "rib") features.push(f.sketch);
  if (f.type === "smloft") features.push(f.sketch1, f.sketch2);
  if (f.type === "smbase" || f.type === "smbend" || f.type === "smjog" || f.type === "smtab" || f.type === "smmiter" || f.type === "smswept" || f.type === "smvent" || f.type === "smcut") features.push(f.sketch);
  if (f.type === "smflange" || f.type === "smhem" || f.type === "smcorner" || f.type === "smmiter" || f.type === "smswept") for (const e of f.edges) faces.push(...e.faces);
  if (f.type === "smflange" && f.end === "vertex" && f.vertex) { if ("point" in f.vertex) features.push(f.vertex.point); else faces.push(...f.vertex.edge.faces); }
  if (f.type === "smclosed" || f.type === "smcross") faces.push(...f.faces.map(x => x.name));
  if (f.type === "smform" && f.face) faces.push(f.face.name);
  if (f.type === "smconvert") { if (f.face.name) faces.push(f.face.name); for (const e of f.edges) faces.push(...e.faces); }
  if (f.type === "sminsert" && f.face.name) faces.push(f.face.name);
  if (f.type === "smrip") for (const e of f.edges) faces.push(...e.faces);
  if (f.type === "smtabslot") { if (f.edge) faces.push(...f.edge.faces); if (f.face) faces.push(f.face.name); }
  if (f.type === "smunfold" && f.face) faces.push(f.face.name);
  if (f.type === "smgusset" && f.bend) faces.push(`${f.bend}:in`);
  if (f.type === "smrelief") for (const k of f.corners) faces.push(...k.split("+").map(b => `${b}:in`));
  if (f.type === "combine" || f.type === "indent") { if (f.main) faces.push(f.main.name); faces.push(...f.tools.map(x => x.name)); }
  if (f.type === "bsplit") { plane(f.plane); faces.push(...f.bodies.map(x => x.name)); }
  if (f.type === "scale" || f.type === "flex") faces.push(...f.bodies.map(x => x.name));
  if (f.type === "deform") faces.push(...(f.face ? [f.face.name] : []), ...(f.hold ?? []).map(x => x.name));
  if (f.type === "delbody") faces.push(...f.bodies.map(x => x.name));
  if (f.type === "movebody") { faces.push(...f.bodies.map(x => x.name)); line(f.axis); }
  if (f.type === "split") { features.push(f.sketch); faces.push(...f.faces.map(x => x.name)); }
  if (f.type === "planesurf" || f.type === "extsurf") features.push(f.sketch);
  if (f.type === "offsurf") faces.push(...f.faces.map(x => x.name));
  if (f.type === "knit") faces.push(...f.surfaces.map(x => x.name));
  if (f.type === "thicken" && f.surface) faces.push(f.surface.name);
  if (f.type === "revsurf") features.push(f.sketch);
  if (f.type === "loftsurf") features.push(...f.profiles);
  if (f.type === "trimsurf") { if (f.surface) faces.push(f.surface.name); if (f.tool) { if ("plane" in f.tool) plane(f.tool.plane); else faces.push(f.tool.surface.name); } faces.push(...f.keep.map(x => x.name)); }
  if ((f.type === "fillsurf" || f.type === "extendsurf" || f.type === "untrimsurf") && f.surface) faces.push(f.surface.name);
  if (f.type === "intersect") faces.push(...f.bodies.map(x => x.name));
  if (f.type === "replaceface") { faces.push(...f.faces.map(x => x.name)); if (f.surface) faces.push(f.surface.name); }
  weldRefs(f, faces, features);
  // A custom feature (SC11) uses what its output uses, less its own output.
  if (f.type === "custom") for (const g of f.made) {
    const r = featureRefs(g);
    const own = (x: string) => x.split(":")[0].split("~")[0] === f.id;
    faces.push(...r.faces.filter(x => !own(x)));
    features.push(...r.features.filter(x => !own(x)));
  }
  return { faces, features };
}

/** The feature a face name or feature id belongs to: `<id>:…` and a custom feature's `<id>~<k>` (SC11). */
export function ownerId(name: string): string { return name.split(":")[0].split("~")[0]; }

/** Features that use this one (a sketch's extrude, a face's sketch on it...). */
export function dependants(doc: PartDoc, id: string): Feature[] {
  const out: Feature[] = [];
  const idx = doc.features.findIndex(f => f.id === id);
  const uses = (f: Feature, x: string) => {
    const r = featureRefs(f);
    return r.features.some(n => ownerId(n) === x) || r.faces.some(n => ownerId(n) === x);
  };
  const ids = new Set([id]);
  for (const f of doc.features.slice(idx + 1)) if ([...ids].some(x => uses(f, x))) { out.push(f); ids.add(f.id); }
  return out;
}

/**
 * Suppress or unsuppress a feature as other CAD apps do (FR-HIS-004): the features that use it are
 * suppressed with it (marked `supBy`) and come back with it; unsuppressing a feature also brings back
 * the suppressed features it needs. Returns the names of the other features changed.
 */
export function setSuppressed(d: PartDoc, id: string, on: boolean): string[] {
  const byId = (x: string) => d.features.find(g => g.id === x);
  const along: string[] = [];
  const f = byId(id);
  if (!f) return along;
  if (on) {
    f.suppressed = true;
    for (const c of dependants(d, id)) {
      if (c.suppressed) continue;
      c.suppressed = true;
      c.supBy = id;
      along.push(c.name);
    }
    return along;
  }
  const back = new Set<string>();
  const wake = (x: string) => {
    const g = byId(x);
    if (!g || back.has(x)) return;
    back.add(x);
    for (const p of parents(d, g)) if (byId(p)?.suppressed) wake(p);
  };
  wake(id);
  for (const x of [...back]) for (const g of d.features) if (g.supBy === x) back.add(g.id);
  for (const x of back) {
    const g = byId(x)!;
    if (x !== id && g.suppressed) along.push(g.name);
    delete g.suppressed;
    delete g.supBy;
  }
  return along;
}

/** Features this one needs (directly): earlier features whose faces or results it refers to. */
export function parents(doc: PartDoc, f: Feature): string[] {
  const r = featureRefs(f);
  const ids = new Set(r.features);
  for (const n of r.features) ids.add(ownerId(n));
  for (const n of r.faces) ids.add(ownerId(n));
  return doc.features.filter(g => ids.has(g.id)).map(g => g.id);
}

/**
 * Reorder check (FR-HIS-006): the first feature that would come before something it uses,
 * or null when every feature still follows its parents.
 */
export function orderProblem(features: Feature[]): { feature: Feature; parent: Feature } | null {
  const seen = new Set<string>();
  const ids = new Set(features.map(f => f.id));
  for (const f of features) {
    const r = featureRefs(f);
    const need = new Set([...r.features, ...r.faces].map(ownerId));
    for (const p of need) if (ids.has(p) && !seen.has(p) && p !== f.id) return { feature: f, parent: features.find(g => g.id === p)! };
    seen.add(f.id);
  }
  return null;
}

/** Features in a new order: `ids` (kept together, in their order) moved to before index `to` of the others. */
export function moved(features: Feature[], ids: string[], to: number): Feature[] {
  const block = features.filter(f => ids.includes(f.id));
  const rest = features.filter(f => !ids.includes(f.id));
  rest.splice(Math.max(0, Math.min(rest.length, to)), 0, ...block);
  return rest;
}
