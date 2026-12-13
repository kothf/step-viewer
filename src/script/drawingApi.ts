// Drawings from macros (FR-SC-150..158, SC10): the sandbox has no drawing kernel, so a drawing handle keeps a small
// picture of the drawing's sheets and views (names, kinds, letters) and records what to do as `DrawOp`s; the page runs
// them in order on the drawing after the run, as one Undo step.
import type { DisplayStyle } from "../drawing/types";

/** A script error the console shows as is (same class name as api.ts's, kept here so this module stands alone). */
export class DrawingScriptError extends Error { constructor(msg: string) { super(msg); this.name = "ScriptError"; } }

type P2 = [number, number];
type P3 = [number, number, number];
/** Where a projected or section view goes from the view it is made from, on the sheet. */
export type ViewSide = "right" | "left" | "above" | "below";
export type ViewKind = "model" | "projected" | "section" | "detail" | "aux";
/** Named model view orientations a macro may place. */
export const SCRIPT_ORIENTS = ["front", "back", "left", "right", "top", "bottom", "iso"] as const;
export type ScriptOrient = (typeof SCRIPT_ORIENTS)[number];
const STYLES: DisplayStyle[] = ["hlv", "hlr", "wire", "shaded", "shadedEdges"];
const SIZES = ["A4", "A3", "A2", "A1", "A0", "ANSI A", "ANSI B", "ANSI C", "ANSI D", "ANSI E"];

/** One step the page runs on the drawing. Views are named by `name`; sheet points are mm from the bottom-left corner, y up. */
export type DrawOp =
  | { op: "sheet"; size?: string }
  | { op: "use"; sheet: number }
  | { op: "std3"; names: [string, string, string]; /** Scales to try, largest first (the drawing assistant's retries). */ scales?: [number, number][]; gap?: number }
  | { op: "view"; name: string; orient: ScriptOrient; at?: P2; scale?: P2; style?: DisplayStyle }
  | { op: "projected"; name: string; of: string; side: ViewSide; at?: P2 }
  | { op: "section"; name: string; letter: string; of: string; through: P3; dir: "h" | "v"; side: ViewSide; /** Side not asked: the other side is used when this one has no room. */ auto?: true; at?: P2 }
  | { op: "detail"; name: string; letter: string; of: string; center: P3; radius: number; scale?: P2; at?: P2 }
  | { op: "dims"; view?: string }
  | { op: "note"; text: string; at: P2 }
  | { op: "balloons"; view: string }
  | { op: "bom"; mode: "top" | "parts" }
  | { op: "move"; view: string; at: P2 }
  | { op: "scale"; view: string; scale: P2 | null }
  | { op: "remove"; view: string }
  | { op: "props"; props: Record<string, string> };

/** A view as a macro sees it. */
export interface ViewRec { name: string; kind: ViewKind; orient?: string; of?: string; letter?: string; scale?: string }
/** A sheet as a macro sees it. */
export interface SheetRec { name: string; size: string; views: ViewRec[] }
/** What the page tells the sandbox about drawings (FR-SC-150): its view labels, and the open drawing, if any. */
export interface DrawingInfo {
  /** "Drawing View", "Section View", "Detail View" in the page's language: views are named like the app names them. */
  labels: { view: string; section: string; detail: string };
  open: null | { name: string; of: "part" | "asm" | "file"; projection: "first" | "third"; sheet: number; sheets: SheetRec[]; letters: string[] };
}
export const DEFAULT_LABELS = { view: "Drawing View", section: "Section View", detail: "Detail View" };

const LETTERS = "ABCDEFGHJKLMNPRSTUVWXYZ";
const isNum = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const pt2 = (x: unknown, what: string): P2 => {
  if (!Array.isArray(x) || x.length !== 2 || !x.every(isNum)) throw new DrawingScriptError(`${what}: give [x, y] in mm on the sheet`);
  return [x[0], x[1]];
};
const pt3 = (x: unknown, what: string): P3 => {
  if (!Array.isArray(x) || x.length !== 3 || !x.every(isNum)) throw new DrawingScriptError(`${what}: give [x, y, z] in model mm`);
  return [x[0], x[1], x[2]];
};
/** "1:2", "2:1", or a number (2 = 2:1, 0.5 = 1:2). */
export function scaleOf(x: unknown, what: string): P2 {
  if (isNum(x) && x > 0) return x >= 1 ? [+x.toPrecision(6), 1] : [1, +(1 / x).toPrecision(6)];
  if (typeof x === "string") {
    const m = /^\s*(\d+(?:\.\d+)?)\s*[:/]\s*(\d+(?:\.\d+)?)\s*$/.exec(x);
    if (m && +m[1] > 0 && +m[2] > 0) return [+m[1], +m[2]];
  }
  throw new DrawingScriptError(`${what}: give a scale like "1:2" or a number (2 = 2:1)`);
}
const opts = (x: unknown, keys: string[], what: string): Record<string, unknown> => {
  if (x == null) return {};
  if (typeof x !== "object" || Array.isArray(x)) throw new DrawingScriptError(`${what}: options are an object`);
  for (const k of Object.keys(x)) if (!keys.includes(k)) throw new DrawingScriptError(`${what}: unknown option "${k}" (use ${keys.join(", ")})`);
  return x as Record<string, unknown>;
};
const sideOf = (x: unknown, what: string, allowed: ViewSide[] = ["right", "left", "above", "below"]): ViewSide => {
  if (typeof x !== "string" || !(allowed as string[]).includes(x)) throw new DrawingScriptError(`${what}: side "${String(x)}": use ${allowed.map(s => `"${s}"`).join(", ")}`);
  return x as ViewSide;
};

/** A drawing handle's state: the sheets as the macro sees them, the steps so far and the exports asked for. */
export interface DrawState {
  of: "part" | "asm" | "file";
  sheets: SheetRec[];
  sheet: number;
  letters: Set<string>;
  ops: DrawOp[];
  labels: DrawingInfo["labels"];
}

/** The handle `mc.drawing()` and `mc.activeDrawing` give (FR-SC-150..158). */
export function drawingHandle(st: DrawState, extra: Record<string, unknown>) {
  const all = () => st.sheets.flatMap(s => s.views);
  const cur = () => st.sheets[st.sheet];
  const find = (ref: unknown, what: string): ViewRec => {
    const name = typeof ref === "string" ? ref : ref && typeof ref === "object" && typeof (ref as { name?: unknown }).name === "string" ? (ref as { name: string }).name : null;
    if (!name) throw new DrawingScriptError(`${what}: give a view or its name`);
    const v = all().find(x => x.name === name);
    if (!v) throw new DrawingScriptError(`${what}: there is no view "${name}"${all().length ? ` (views: ${all().map(x => x.name).join(", ")})` : ""}`);
    return v;
  };
  const onSheet = (v: ViewRec, what: string) => {
    if (!cur().views.includes(v)) throw new DrawingScriptError(`${what}: "${v.name}" is on another sheet; use useSheet() first`);
  };
  const viewNumber = () => { const names = new Set(all().map(v => v.name)); let n = 1; while (names.has(`${st.labels.view}${n}`)) n++; return n; };
  const letter = () => { for (let n = 0; ; n++) for (const ch of LETTERS) { const l = n ? ch + n : ch; if (!st.letters.has(l)) { st.letters.add(l); return l; } } };
  const freeName = (x: unknown, made: () => string, what: string): string => {
    if (x == null) return made();
    if (typeof x !== "string" || !x.trim()) throw new DrawingScriptError(`${what}: name is a text`);
    if (all().some(v => v.name === x.trim())) throw new DrawingScriptError(`${what}: a view is named "${x.trim()}" already`);
    return x.trim();
  };
  const put = (v: ViewRec) => { cur().views.push(v); return handle(v); };
  const handle = (v: ViewRec) => ({
    get name() { return v.name; },
    get kind() { return v.kind; },
    get letter() { return v.letter ?? null; },
    get sheet() { return st.sheets.find(s => s.views.includes(v))?.name ?? null; },
    move(at: P2) { return api.move(v.name, at); },
    setScale(s: string | number | null) { return api.setScale(v.name, s); },
    remove() { api.remove(v.name); },
    dimensions() { return api.dimensions(v.name); },
    balloons() { return api.balloons(v.name); },
  });
  type Handle = ReturnType<typeof handle>;
  const api = {
    /** The sheets: names, sizes and the views on each. */
    get sheets() { return st.sheets.map(s => ({ name: s.name, size: s.size, views: s.views.map(v => v.name) })); },
    /** The sheet steps go to now. */
    get sheet() { return cur().name; },
    /** A view by name (any sheet), or null. */
    view(name: string): Handle | null { const v = all().find(x => x.name === name); return v ? handle(v) : null; },
    /** Every view on the current sheet. */
    views(): Handle[] { return cur().views.map(handle); },
    /** Adds a sheet (same size and format unless `size` is given) and makes it current. */
    addSheet(o?: { size?: string }) {
      const a = opts(o, ["size"], "addSheet()");
      if (a.size != null && !SIZES.includes(a.size as string)) throw new DrawingScriptError(`addSheet(): size "${String(a.size)}": use ${SIZES.join(", ")}`);
      const names = new Set(st.sheets.map(s => s.name)); let n = st.sheets.length + 1; while (names.has(`Sheet${n}`)) n++;
      st.sheets.push({ name: `Sheet${n}`, size: (a.size as string) ?? cur().size, views: [] });
      st.sheet = st.sheets.length - 1;
      st.ops.push({ op: "sheet", ...(a.size ? { size: a.size as string } : {}) });
      return api;
    },
    /** Makes a sheet current, by name or number (1 = the first). */
    useSheet(s: string | number) {
      const i = typeof s === "number" ? s - 1 : st.sheets.findIndex(x => x.name === s);
      if (!Number.isInteger(i) || i < 0 || i >= st.sheets.length) throw new DrawingScriptError(`useSheet(): there is no sheet ${JSON.stringify(s)} (sheets: ${st.sheets.map(x => x.name).join(", ")})`);
      st.sheet = i;
      st.ops.push({ op: "use", sheet: i });
      return api;
    },
    /** Front, top and side lined up at a scale that fits, on an empty sheet; gives the three views. */
    standard(): [Handle, Handle, Handle] {
      if (cur().views.length) throw new DrawingScriptError("standard(): the sheet has views already; use addSheet() first, or view() and projected()");
      const n = viewNumber(), names = [0, 1, 2].map(k => `${st.labels.view}${n + k}`) as [string, string, string];
      st.ops.push({ op: "std3", names });
      const f = put({ name: names[0], kind: "model", orient: "front" });
      return [f, put({ name: names[1], kind: "projected", of: names[0] }), put({ name: names[2], kind: "projected", of: names[0] })];
    },
    /** A model view: "front", "back", "left", "right", "top", "bottom" or "iso". Without `at` it goes to free room on the sheet. */
    modelView(orient: string, o?: { at?: P2; scale?: string | number; style?: string; name?: string }): Handle {
      const a = opts(o, ["at", "scale", "style", "name"], "modelView()");
      if (!(SCRIPT_ORIENTS as readonly string[]).includes(orient)) throw new DrawingScriptError(`modelView(): orient "${String(orient)}": use ${SCRIPT_ORIENTS.map(x => `"${x}"`).join(", ")}`);
      if (a.style != null && !STYLES.includes(a.style as DisplayStyle)) throw new DrawingScriptError(`modelView(): style "${String(a.style)}": use ${STYLES.map(x => `"${x}"`).join(", ")}`);
      const name = freeName(a.name, () => `${st.labels.view}${viewNumber()}`, "modelView()");
      const op: DrawOp = { op: "view", name, orient: orient as ScriptOrient };
      if (a.at != null) op.at = pt2(a.at, "modelView(): at");
      if (a.scale != null) op.scale = scaleOf(a.scale, "modelView(): scale");
      if (a.style != null) op.style = a.style as DisplayStyle;
      st.ops.push(op);
      return put({ name, kind: "model", orient, ...(op.scale ? { scale: op.scale.join(":") } : {}) });
    },
    /** A view projected from another view of this sheet; `side` = where it goes ("right", "left", "above", "below"). */
    projected(of: string | Handle, side: ViewSide, o?: { at?: P2; name?: string }): Handle {
      const a = opts(o, ["at", "name"], "projected()");
      const p = find(of, "projected()"); onSheet(p, "projected()");
      if (p.kind === "detail" || p.kind === "section") throw new DrawingScriptError("projected(): project from a model, projected or auxiliary view");
      const op: DrawOp = { op: "projected", name: freeName(a.name, () => `${st.labels.view}${viewNumber()}`, "projected()"), of: p.name, side: sideOf(side, "projected()") };
      if (a.at != null) op.at = pt2(a.at, "projected(): at");
      st.ops.push(op);
      return put({ name: op.name, kind: "projected", of: p.name });
    },
    /** A section view (FR-SC-151): cut through a model point, the line across the view ("h") or up it ("v"). */
    section(of: string | Handle, o: { through: P3; dir?: "h" | "v"; side?: ViewSide; at?: P2; name?: string }): Handle {
      const a = opts(o, ["through", "dir", "side", "at", "name"], "section()");
      const p = find(of, "section()"); onSheet(p, "section()");
      if (p.kind === "detail") throw new DrawingScriptError("section(): cut a model, projected, section or auxiliary view");
      const dir = a.dir ?? "h";
      if (dir !== "h" && dir !== "v") throw new DrawingScriptError(`section(): dir "${String(dir)}": use "h" (a line across) or "v" (a line up)`);
      const side = a.side == null ? (dir === "h" ? "below" : "right") : sideOf(a.side, "section()", dir === "h" ? ["above", "below"] : ["left", "right"]);
      const L = letter();
      const op: DrawOp = { op: "section", name: freeName(a.name, () => `${st.labels.section} ${L}-${L}`, "section()"), letter: L, of: p.name, through: pt3(a.through, "section(): through"), dir, side };
      if (a.side == null) op.auto = true;
      if (a.at != null) op.at = pt2(a.at, "section(): at");
      st.ops.push(op);
      return put({ name: op.name, kind: "section", of: p.name, letter: L });
    },
    /** A detail view (FR-SC-151): a circle about a model point, drawn larger (twice its parent's scale by default). */
    detail(of: string | Handle, o: { center: P3; radius: number; scale?: string | number; at?: P2; name?: string }): Handle {
      const a = opts(o, ["center", "radius", "scale", "at", "name"], "detail()");
      const p = find(of, "detail()"); onSheet(p, "detail()");
      if (p.kind === "detail") throw new DrawingScriptError("detail(): make it from a model, projected, section or auxiliary view");
      if (!isNum(a.radius) || a.radius <= 0) throw new DrawingScriptError("detail(): radius is a number above 0 (model mm)");
      const L = letter();
      const op: DrawOp = { op: "detail", name: freeName(a.name, () => `${st.labels.detail} ${L}`, "detail()"), letter: L, of: p.name, center: pt3(a.center, "detail(): center"), radius: a.radius };
      if (a.scale != null) op.scale = scaleOf(a.scale, "detail(): scale");
      if (a.at != null) op.at = pt2(a.at, "detail(): at");
      st.ops.push(op);
      return put({ name: op.name, kind: "detail", of: p.name, letter: L, ...(op.scale ? { scale: op.scale.join(":") } : {}) });
    },
    /** Moves a view's centre to a sheet point (views projected from it follow, as when dragged). */
    move(view: string | Handle, at: P2) {
      const v = find(view, "move()");
      st.ops.push({ op: "move", view: v.name, at: pt2(at, "move(): at") });
      return api;
    },
    /** Sets a view's own scale ("1:2", 2), or null = the sheet's. */
    setScale(view: string | Handle, s: string | number | null) {
      const v = find(view, "setScale()");
      if (v.kind === "projected" || v.kind === "section") throw new DrawingScriptError("setScale(): a projected or section view keeps its parent's scale");
      const sc = s == null ? null : scaleOf(s, "setScale()");
      st.ops.push({ op: "scale", view: v.name, scale: sc });
      if (sc) v.scale = sc.join(":"); else delete v.scale;
      return api;
    },
    /** Removes a view and the views made from it. */
    remove(view: string | Handle) {
      const v = find(view, "remove()");
      const gone = new Set([v.name]);
      for (let grew = true; grew;) { grew = false; for (const w of all()) if (w.of && gone.has(w.of) && !gone.has(w.name)) { gone.add(w.name); grew = true; } }
      for (const s of st.sheets) s.views = s.views.filter(w => !gone.has(w.name));
      st.ops.push({ op: "remove", view: v.name });
    },
    /** The model's dimensions (FR-SC-152), each once where it reads best; with a view, only those that fit in it. */
    dimensions(view?: string | Handle) {
      const v = view == null ? null : find(view, "dimensions()");
      if (v) onSheet(v, "dimensions()");
      st.ops.push({ op: "dims", ...(v ? { view: v.name } : {}) });
      return api;
    },
    /** A note at a sheet point (mm from the bottom-left corner). */
    note(text: string, at: P2) {
      if (typeof text !== "string" || !text.trim()) throw new DrawingScriptError("note(): the text is not empty");
      st.ops.push({ op: "note", text, at: pt2(at, "note(): at") });
      return api;
    },
    /** Balloons on a view (FR-SC-153): one per item it shows (BOM items of an assembly, item 1 of a part). */
    balloons(view: string | Handle) {
      const v = find(view, "balloons()"); onSheet(v, "balloons()");
      if (v.kind === "detail") throw new DrawingScriptError("balloons(): put them on a model, projected, section or auxiliary view");
      st.ops.push({ op: "balloons", view: v.name });
      return api;
    },
    /** A bill of materials on the title block (FR-SC-153): "top" = top-level components, "parts" = every part. Assemblies only. */
    bom(o?: { mode?: "top" | "parts" }) {
      const a = opts(o, ["mode"], "bom()");
      if (st.of !== "asm") throw new DrawingScriptError("bom(): a bill of materials is for drawings of an assembly");
      const mode = a.mode ?? "top";
      if (mode !== "top" && mode !== "parts") throw new DrawingScriptError(`bom(): mode "${String(mode)}": use "top" or "parts"`);
      st.ops.push({ op: "bom", mode });
      return api;
    },
    /** Title block fields: title, number, revision, material, author, checked, approved, company. */
    setProps(p: Record<string, string>) {
      const a = opts(p, ["title", "number", "revision", "material", "author", "checked", "approved", "company"], "setProps()");
      const props: Record<string, string> = {};
      for (const [k, v] of Object.entries(a)) { if (typeof v !== "string") throw new DrawingScriptError(`setProps(): ${k} is a text`); props[k] = v; }
      st.ops.push({ op: "props", props });
      return api;
    },
    ...extra,
  };
  return api;
}
