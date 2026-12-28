// Preferences (FR-UI-080): the Modelling and Sketch settings kept per browser in localStorage. Pure apart from
// localStorage, so the controller, the sketch editor and the dialog (prefsUi.ts) read the same values.
// The sketch keys predate the dialog (the sketch quick bar writes them too) and keep their names.
import { DEFAULT_SNAPS, SNAP_KINDS, parseSnaps } from "./sketch/snaps";
import { toRef, validMaterial, type MatRef } from "./tools/materials";

export type PrefKey =
  | "rotateToSketch" | "quality" | "verify" | "autosave" | "lenStep" | "angStep" | "countStep" | "wheelStep" | "livePreview" | "middle" | "wheel"
  | "autoRels" | "showRels" | "modelSnap" | "slotDims" | "addDims" | "grid" | "gridSnap" | "gridStep"
  | "shade" | "snaps" | "importQuality" | "projectFace" | "newMaterial"
  | "tangentEdges" | "autoColors" | "groundShadow" | "statusNumbers" | "projection" | "animateView" | "navCube" | "lasso" | "pickRadius"
  | "diskCache" | "cacheLimit" | "spareKernel" | "kernelWorkers" | "simThreads" | "drawHelper" | "nativeSolver" | "flowGpu"
  | "drwSize" | "drwPortrait" | "drwFormat" | "drwProjection" | "drwText" | "drwArrow" | "drwLines" | "drwLin" | "drwAng" | "drwAuthor" | "drwCompany"
  | "asmCollide" | "toolboxAuto" | "asmFillHoles" | "asmBom" | "asmLightFrom" | "simPasses" | "simAmbient" | "simAuto" | "simSaveResults" | "flowLevel" | "tunnelLevel" | "windSpeed";

export interface Prefs {
  /** Turn the view normal to the sketch plane when a sketch opens. */
  rotateToSketch: boolean;
  /** A new sketch on a model face starts with the face's edges as construction geometry tied to them. */
  projectFace: boolean;
  /** Tessellation of the part on screen: coarse is faster, fine is smoother. */
  quality: "coarse" | "normal" | "fine";
  /** Check the body after each feature (BRepCheck), as a CAD app's verification on rebuild. */
  verify: boolean;
  /** Seconds after the last change before the recovery journal is written; 0 = off. */
  autosave: number;
  /** Arrow-key / spin step of lengths in the shown unit, and of angles in degrees. */
  lenStep: number;
  angStep: number;
  /** Step of whole numbers (instances, teeth, passes). */
  countStep: number;
  /** What the mouse wheel does over a number field: changes the one being edited, any under the pointer, or none. */
  wheelStep: "active" | "hover" | "off";
  /** What a feature command shows before ✓: Automatic outlines a pattern's copies when they take long to build. */
  livePreview: "auto" | "full" | "quick" | "off";
  /** What a middle-button drag does outside sketches (in a sketch it always rotates). */
  middle: "pan" | "rotate";
  /** Wheel zoom direction: "reverse" zooms in when the wheel turns towards you. */
  wheel: "normal" | "reverse";
  autoRels: boolean;
  showRels: boolean;
  modelSnap: boolean;
  slotDims: boolean;
  /** New lines, rectangles, circles, arcs and polygons get their sizes as dimensions and the Modify box. */
  addDims: boolean;
  grid: boolean;
  gridSnap: boolean;
  /** Millimetres between grid lines; 0 follows the zoom. */
  gridStep: number;
  /** Fill closed sketch regions while sketching. */
  shade: boolean;
  /** Sketch snaps that are on, as a JSON list of `SnapKind`s in menu order (`snapsText`). */
  snaps: string;
  /** Mesh of STEP/IGES/BREP files when they are opened (the exact geometry is unchanged). */
  importQuality: "draft" | "normal" | "fine";
  /** Material of new parts as stored `MatRef` JSON ("" = none); read with `newPartMaterial`. */
  newMaterial: string;
  /** Draw the edges between faces that meet smoothly (fillets, seams). */
  tangentEdges: boolean;
  /** Draw parts without a colour in their material's colour, or in a soft tone of their own (viewer/autoColor.ts). */
  autoColors: boolean;
  /** A light shadow on the ground under a shaded model (viewer/Ground.ts). */
  groundShadow: boolean;
  /** Model counts, rebuild time and frames per second in the status bar. */
  statusNumbers: boolean;
  /** Camera of the 3D view (the toolbar and P / O change it too). */
  projection: "orthographic" | "perspective";
  /** Move the camera smoothly to a new view (off: at once; reduced motion is always at once). */
  animateView: boolean;
  /** Show the view cube in the top right corner of the 3D view. */
  navCube: boolean;
  /** A drag from empty space draws a lasso instead of a box (the heads-up bar toggles it too). */
  lasso: boolean;
  /** Screen pixels within which the pointer snaps to a point or an edge. */
  pickRadius: number;
  /** Keep built geometry in the browser's disk cache, so reopening a document skips the kernel (buildCache.ts). */
  diskCache: boolean;
  /** Disk cache size in MB before the oldest entries go; 0 = automatic (by the device's memory). */
  cacheLimit: number;
  /** Keep one set-up kernel worker waiting, so the next document starts at once (kernel/spare.ts). */
  spareKernel: boolean;
  /** Extra kernel workers for assemblies and patterns; −1 = automatic, 0 = none (kernel/pool.ts). */
  kernelWorkers: number;
  /** Threads an analysis may use; 0 = automatic (all cores less one). */
  simThreads: number;
  /** A second drawing worker for exact views on machines with 4+ threads (drawing/client.ts). */
  drawHelper: boolean;
  /** Desktop app: the native reader and solvers instead of WebAssembly. */
  nativeSolver: boolean;
  /** Desktop app: flow solves run on the graphics card (checked against the processor on first use); off by default. */
  flowGpu: boolean;
  /** New drawings (Settings ▸ Drawings): sheet size, upright, title block ("iso" | "ansi" | "gost" | "user:<id>"), projection. */
  drwSize: string;
  drwPortrait: boolean;
  drwFormat: string;
  drwProjection: "first" | "third";
  /** New drawings' drafting style: text height and line group in mm, arrowheads, decimals (−1 = automatic). */
  drwText: number;
  drwArrow: "filled" | "open" | "dot" | "tick";
  drwLines: number;
  drwLin: number;
  drwAng: number;
  /** Title block fields new drawings start with ("" = empty). */
  drwAuthor: string;
  drwCompany: string;
  /** Assemblies: a dragged component stops where it touches another (the assembly bar switches it too). */
  asmCollide: boolean;
  /** Assemblies: a Toolbox part dropped on a hole takes the hole's size. */
  toolboxAuto: boolean;
  /** Assemblies: once a part is held in a hole, offer it for the other matching holes. */
  asmFillHoles: boolean;
  /** Assemblies: what the bill of materials lists first: top-level components or every part. */
  asmBom: "top" | "parts";
  /** Assemblies: open from this many shown components lightweight (drawn from the saved display meshes, parts built when a command needs them); 0 = never. */
  asmLightFrom: number;
  /** Analysis: passes of a new static or thermal study (1..6). */
  simPasses: number;
  /** Analysis: ambient temperature of a new thermal study, °C. */
  simAmbient: number;
  /** Analysis: new thermal studies solve again after each change. */
  simAuto: boolean;
  /** Analysis: results are saved in the model's file. */
  simSaveResults: boolean;
  /** Analysis: grid level of a new internal flow study (1..7). */
  flowLevel: number;
  /** Analysis: grid level of a new wind tunnel study (1..7). */
  tunnelLevel: number;
  /** Analysis: wind speed of a new wind tunnel study, m/s. */
  windSpeed: number;
}

/** The canonical stored text of a set of snaps (menu order), so equal sets compare equal. */
export function snapsText(on: Iterable<string>) {
  const set = new Set(on);
  return JSON.stringify(SNAP_KINDS.map(([k]) => k).filter(k => set.has(k)));
}

export const DEFAULT_PREFS: Prefs = {
  rotateToSketch: true, projectFace: false, quality: "normal", verify: false, autosave: 1, lenStep: 1, angStep: 5, countStep: 1, wheelStep: "active", livePreview: "auto", middle: "rotate", wheel: "normal",
  autoRels: true, showRels: true, modelSnap: true,
  // Off: new curves stay under defined (blue) until the user dimensions them; Add dimensions turns it on.
  slotDims: false, addDims: false,
  grid: false, gridSnap: false, gridStep: 0,
  shade: true, snaps: snapsText(DEFAULT_SNAPS), importQuality: "normal", newMaterial: "",
  tangentEdges: true, autoColors: true, groundShadow: true, statusNumbers: false, projection: "orthographic", animateView: true, navCube: true, lasso: false, pickRadius: 15,
  diskCache: true, cacheLimit: 0, spareKernel: true, kernelWorkers: -1, simThreads: 0, drawHelper: true, nativeSolver: true, flowGpu: false,
  drwSize: "A3", drwPortrait: false, drwFormat: "iso", drwProjection: "first", drwText: 3.5, drwArrow: "filled", drwLines: 0.35, drwLin: -1, drwAng: -1,
  drwAuthor: "", drwCompany: "",
  asmCollide: false, toolboxAuto: true, asmFillHoles: true, asmBom: "top", asmLightFrom: 300,
  simPasses: 3, simAmbient: 25, simAuto: true, simSaveResults: true, flowLevel: 4, tunnelLevel: 2, windSpeed: 10,
};

/** What a new analysis study starts with (Settings ▸ Analysis). */
export function studyDefaults(p: Prefs = loadPrefs()) {
  return { passes: p.simPasses, ambient: p.simAmbient, auto: p.simAuto, flowLevel: p.flowLevel, tunnelLevel: p.tunnelLevel, wind: p.windSpeed };
}

/** Sheet sizes, text heights and line groups Settings ▸ Drawings offers (the drawing's own sheet panel offers the same). */
export const DRW_SIZES = ["A4", "A3", "A2", "A1", "A0", "ANSI A", "ANSI B", "ANSI C", "ANSI D", "ANSI E"];
export const DRW_TEXT = [2.5, 3.5, 5];
export const DRW_LINES = [0.25, 0.35, 0.5, 0.7];
export const DRW_ARROWS = ["filled", "open", "dot", "tick"];

/** What a new drawing starts with: sheet fields, drafting style (only what differs from the drawing's own defaults) and title block fields. */
export function drawingDefaults(p: Prefs = loadPrefs()) {
  const sheet = { size: p.drwSize, projection: p.drwProjection, format: p.drwFormat.startsWith("user:") ? "iso" : p.drwFormat, ...(p.drwPortrait ? { portrait: true } : {}) };
  const style: Record<string, number | string> = {};
  if (p.drwText !== 3.5) style.text = p.drwText;
  if (p.drwArrow !== "filled") style.arrow = p.drwArrow;
  if (p.drwLines !== 0.35) style.lines = p.drwLines;
  if (p.drwLin >= 0) style.lin = p.drwLin;
  if (p.drwAng >= 0) style.ang = p.drwAng;
  const props: Record<string, string> = {};
  if (p.drwAuthor) props.author = p.drwAuthor;
  if (p.drwCompany) props.company = p.drwCompany;
  return { sheet, style, props, userFormat: p.drwFormat.startsWith("user:") ? p.drwFormat.slice(5) : null };
}

/** Disk cache sizes offered in Settings (MB; 0 = automatic). */
export const CACHE_CHOICES = [0, 250, 500, 1024, 2048, 4096];
/** Most kernel workers and analysis threads Settings offers. */
export const MAX_WORKERS = 8, MAX_THREADS = 64;
/** Settings that only take effect when the app starts again (workers already running keep their count). */
export const RESTART_KEYS: PrefKey[] = ["spareKernel", "kernelWorkers", "simThreads", "drawHelper", "nativeSolver"];

/** Range of the pick distance in screen pixels. */
export const PICK_RADIUS: [number, number] = [5, 40];

/** localStorage key of each preference. Booleans that default to on are stored "0" when off, the others "1" when on. */
export const PREF_STORE: Record<PrefKey, string> = {
  rotateToSketch: "mc:skRotate", projectFace: "mc:skProjectFace", quality: "mc:quality", verify: "mc:verify", autosave: "mc:autosave",
  lenStep: "mc:lenStep", angStep: "mc:angStep", countStep: "mc:countStep", wheelStep: "mc:wheelStep", livePreview: "mc:livePreview", middle: "mc:middle", wheel: "mc:wheel",
  autoRels: "mc:autoRels", showRels: "mc:skRels", modelSnap: "mc:modelSnap", slotDims: "mc:slotDims", addDims: "mc:skAutoDims",
  grid: "mc:skGrid", gridSnap: "mc:skGridSnap", gridStep: "mc:skGridStep",
  shade: "mc:skShade", snaps: "mc:skSnaps", importQuality: "mc:importQuality", newMaterial: "mc:newMaterial",
  tangentEdges: "mc:tangentEdges", autoColors: "mc:autoColors", groundShadow: "mc:groundShadow", statusNumbers: "mc:statusNumbers", projection: "sv:proj", animateView: "mc:animateView", navCube: "mc:navCube", lasso: "mc:lasso", pickRadius: "mc:pickRadius",
  diskCache: "mc:diskCache", cacheLimit: "mc:cacheLimit", spareKernel: "mc:spareKernel", kernelWorkers: "mc:kernelWorkers",
  simThreads: "mc:simThreads", drawHelper: "mc:drawHelper", nativeSolver: "mc:native", flowGpu: "mc:flowGpu",
  drwSize: "mc:drwSize", drwPortrait: "mc:drwPortrait", drwFormat: "mc:drwFormat", drwProjection: "mc:drwProjection", drwText: "mc:drwText",
  drwArrow: "mc:drwArrow", drwLines: "mc:drwLines", drwLin: "mc:drwLin", drwAng: "mc:drwAng", drwAuthor: "mc:drwAuthor", drwCompany: "mc:drwCompany",
  // the assembly bar, the Toolbox panel and the BOM dialog write the first three themselves
  asmCollide: "mc:asmCollide", toolboxAuto: "mc:toolboxAuto", asmFillHoles: "mc:asmFillHoles", asmBom: "mc:asmBom", asmLightFrom: "mc:asmLightFrom",
  simPasses: "mc:simPasses", simAmbient: "mc:simAmbient", simAuto: "mc:simAuto", simSaveResults: "mc:simSaveResults", flowLevel: "mc:flowLevel", tunnelLevel: "mc:tunnelLevel", windSpeed: "mc:windSpeed",
};

/** Seconds offered for the recovery journal (0 = off). */
export const AUTOSAVE_CHOICES = [1, 10, 30, 60, 300, 0];

/** Mesh quality factor for the kernel (smaller = finer). */
export function qualityFactor(q: Prefs["quality"]) { return q === "coarse" ? 2 : q === "fine" ? 0.5 : 1; }

/** A preference from its stored text (null = not stored), checked against its kind; bad values give the default. */
export function parsePref<K extends PrefKey>(k: K, raw: string | null): Prefs[K] {
  const def = DEFAULT_PREFS[k];
  if (raw === null || raw === "") return def;
  if (typeof def === "boolean") return (raw === "1" || raw === "true" ? true : raw === "0" || raw === "false" ? false : def) as Prefs[K];
  if (typeof def === "number") {
    const n = Number(raw);
    if (k === "drwLin" || k === "drwAng") return (Number.isInteger(n) && n >= -1 && n <= 4 ? n : def) as Prefs[K];
    if (k === "drwText") return (DRW_TEXT.includes(n) ? n : def) as Prefs[K];
    if (k === "drwLines") return (DRW_LINES.includes(n) ? n : def) as Prefs[K];
    if (k === "simAmbient") return (Number.isFinite(n) && n >= -100 && n <= 500 ? n : def) as Prefs[K];
    if (k === "simPasses") return (Number.isInteger(n) && n >= 1 && n <= 6 ? n : def) as Prefs[K];
    if (k === "flowLevel" || k === "tunnelLevel") return (Number.isInteger(n) && n >= 1 && n <= 7 ? n : def) as Prefs[K];
    if (k === "windSpeed") return (Number.isFinite(n) && n > 0 && n <= 1000 ? n : def) as Prefs[K];
    if (k === "asmLightFrom") return (Number.isInteger(n) && n >= 0 && n <= 100000 ? n : def) as Prefs[K];
    if (k === "kernelWorkers") return (Number.isFinite(n) && n >= 0 ? Math.min(MAX_WORKERS, Math.round(n)) : def) as Prefs[K];
    if (!Number.isFinite(n) || n < 0) return def;
    if ((k === "lenStep" || k === "angStep") && n <= 0) return def;
    if (k === "countStep") return (Number.isInteger(n) && n >= 1 && n <= 1000 ? n : def) as Prefs[K];
    if (k === "simThreads") return Math.min(MAX_THREADS, Math.round(n)) as Prefs[K];
    if (k === "cacheLimit") return (n === 0 ? 0 : Math.min(65536, Math.max(100, Math.round(n)))) as Prefs[K];
    if (k === "pickRadius") return Math.min(PICK_RADIUS[1], Math.max(PICK_RADIUS[0], Math.round(n))) as Prefs[K];
    return n as Prefs[K];
  }
  if (k === "wheelStep") return (["active", "hover", "off"].includes(raw) ? raw : def) as Prefs[K];
  if (k === "livePreview") return (["auto", "full", "quick", "off"].includes(raw) ? raw : def) as Prefs[K];
  if (k === "quality") return (["coarse", "normal", "fine"].includes(raw) ? raw : def) as Prefs[K];
  if (k === "middle") return (raw === "rotate" || raw === "pan" ? raw : def) as Prefs[K];
  if (k === "importQuality") return (["draft", "normal", "fine"].includes(raw) ? raw : def) as Prefs[K];
  if (k === "snaps") return snapsText(parseSnaps(raw)) as Prefs[K];
  if (k === "newMaterial") { const m = materialText(raw); return (m === null ? def : m) as Prefs[K]; }
  if (k === "projection") return (raw === "perspective" || raw === "orthographic" ? raw : def) as Prefs[K];
  if (k === "drwSize") return (DRW_SIZES.includes(raw) ? raw : def) as Prefs[K];
  if (k === "drwFormat") return (["iso", "ansi", "gost"].includes(raw) || /^user:.{1,40}$/s.test(raw) ? raw : def) as Prefs[K];
  if (k === "drwProjection") return (raw === "first" || raw === "third" ? raw : def) as Prefs[K];
  if (k === "drwArrow") return (DRW_ARROWS.includes(raw) ? raw : def) as Prefs[K];
  if (k === "drwAuthor" || k === "drwCompany") return raw.slice(0, 80) as Prefs[K];
  if (k === "asmBom") return (raw === "top" || raw === "parts" ? raw : def) as Prefs[K];
  if (k === "wheel") return (raw === "reverse" || raw === "normal" ? raw : def) as Prefs[K];
  return def;
}

/** The stored text of a value. */
export function prefText(v: Prefs[PrefKey]): string {
  return typeof v === "boolean" ? (v ? "1" : "0") : String(v);
}

export function getPref<K extends PrefKey>(k: K): Prefs[K] {
  let raw: string | null = null;
  try { raw = localStorage.getItem(PREF_STORE[k]); } catch { /* private mode */ }
  return parsePref(k, raw);
}

export function loadPrefs(): Prefs {
  const out = { ...DEFAULT_PREFS } as Record<PrefKey, unknown>;
  for (const k of Object.keys(DEFAULT_PREFS) as PrefKey[]) out[k] = getPref(k);
  return out as unknown as Prefs;
}

const listeners = new Set<(p: Prefs, changed: PrefKey[]) => void>();

/** Runs `fn` after preferences change (from the dialog or `setPrefs`). Returns the unsubscribe function. */
export function onPrefs(fn: (p: Prefs, changed: PrefKey[]) => void) { listeners.add(fn); return () => listeners.delete(fn); }

/** Stores the given values and tells the listeners which ones changed. */
export function setPrefs(p: Partial<Prefs>) {
  const before = loadPrefs();
  const changed: PrefKey[] = [];
  for (const [k, v] of Object.entries(p) as [PrefKey, Prefs[PrefKey]][]) {
    if (v === undefined) continue;
    const val = parsePref(k, prefText(v));
    if (val !== before[k]) changed.push(k);
    try { localStorage.setItem(PREF_STORE[k], prefText(val)); } catch { /* private mode */ }
  }
  if (!changed.length) return changed;
  const now = loadPrefs();
  for (const fn of listeners) fn(now, changed);
  return changed;
}

/** Steps Settings ▸ Units offers for the arrows on number fields; any other can be typed. */
export const LEN_STEPS = [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10], ANG_STEPS = [0.5, 1, 5, 10, 15, 30, 45, 90], COUNT_STEPS = [1, 2, 5, 10];
/** The first length step (1) in a larger unit, so an arrow does not add a whole metre. */
const UNIT_STEP: Record<string, number> = { in: 0.1, ft: 0.1, m: 0.01, cm: 0.1 };

/** Spin / arrow-key step for a value shown in `unit` (lengths) or degrees (angles). */
export function stepFor(kind: "length" | "angle", unit = "mm") {
  if (kind === "angle") return getPref("angStep");
  const s = getPref("lenStep");
  return s === 1 ? UNIT_STEP[unit] ?? 1 : s;
}

/** Milliseconds from the last change to the recovery journal write, or null when it is off. */
export function autosaveDelay(): number | null {
  const s = getPref("autosave");
  return s <= 0 ? null : s === 1 ? 800 : s * 1000;
}

/** Whether a setting's texts (label, help, group, in any language shown) hold every word of the search. */
export function settingMatches(query: string, texts: string[]) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = texts.join(" ").toLowerCase();
  return words.every(w => hay.includes(w));
}

/** The stored text of a material for `newMaterial`: its `MatRef` JSON, "" for none, null when unusable. */
export function materialText(raw: string): string | null {
  if (!raw) return "";
  try {
    const o = JSON.parse(raw) as MatRef;
    const m = validMaterial(o);
    if (!m) return null;
    return JSON.stringify({ ...toRef(m), ...(typeof o.cat === "string" && o.cat !== "custom" ? { cat: o.cat } : {}) });
  } catch { return null; }
}

/** The material new parts get (Settings ▸ Materials), or null. */
export function newPartMaterial(): MatRef | null {
  const s = getPref("newMaterial");
  try { return s ? JSON.parse(s) as MatRef : null; } catch { return null; }
}

/** Analysis threads when Settings says Automatic: all the cores less one from 4 up. */
export const threadsFor = (cores: number) => (cores >= 4 ? cores - 1 : Math.max(1, cores));

/** Threads asked for an analysis: `?simthreads=<n>` (tests), else Settings ▸ Performance; 0 = automatic. */
export function askedThreads(): number {
  const q = typeof location !== "undefined" ? Number(new URLSearchParams(location.search).get("simthreads")) : 0;
  return q > 0 ? q : getPref("simThreads");
}

/** Desktop native code: `?nonative` / `?native` (tests) first, then Settings; null = the app decides (on). */
export function nativeWanted(): boolean | null {
  const q = typeof location !== "undefined" ? new URLSearchParams(location.search) : null;
  if (q?.has("nonative")) return false;
  if (q?.has("native")) return true;
  return getPref("nativeSolver") ? null : false;
}
