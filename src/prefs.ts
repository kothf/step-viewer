// Preferences (FR-UI-080): the Modelling and Sketch settings kept per browser in localStorage. Pure apart from
// localStorage, so the controller, the sketch editor and the dialog (prefsUi.ts) read the same values.
// The sketch keys predate the dialog (the sketch quick bar writes them too) and keep their names.
import { DEFAULT_SNAPS, SNAP_KINDS, parseSnaps } from "./sketch/snaps";
import { toRef, validMaterial, type MatRef } from "./tools/materials";

export type PrefKey =
  | "rotateToSketch" | "quality" | "verify" | "autosave" | "lenStep" | "angStep" | "middle" | "wheel"
  | "autoRels" | "showRels" | "modelSnap" | "slotDims" | "addDims" | "grid" | "gridSnap" | "gridStep"
  | "shade" | "snaps" | "importQuality" | "projectFace" | "newMaterial"
  | "tangentEdges" | "projection" | "animateView" | "navCube" | "lasso" | "pickRadius";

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
}

/** The canonical stored text of a set of snaps (menu order), so equal sets compare equal. */
export function snapsText(on: Iterable<string>) {
  const set = new Set(on);
  return JSON.stringify(SNAP_KINDS.map(([k]) => k).filter(k => set.has(k)));
}

export const DEFAULT_PREFS: Prefs = {
  rotateToSketch: true, projectFace: false, quality: "normal", verify: false, autosave: 1, lenStep: 1, angStep: 5, middle: "pan", wheel: "normal",
  autoRels: true, showRels: true, modelSnap: true,
  // Off: new curves stay under defined (blue) until the user dimensions them; Add dimensions turns it on.
  slotDims: false, addDims: false,
  grid: false, gridSnap: false, gridStep: 0,
  shade: true, snaps: snapsText(DEFAULT_SNAPS), importQuality: "normal", newMaterial: "",
  tangentEdges: true, projection: "orthographic", animateView: true, navCube: true, lasso: false, pickRadius: 15,
};

/** Range of the pick distance in screen pixels. */
export const PICK_RADIUS: [number, number] = [5, 40];

/** localStorage key of each preference. Booleans that default to on are stored "0" when off, the others "1" when on. */
export const PREF_STORE: Record<PrefKey, string> = {
  rotateToSketch: "mc:skRotate", projectFace: "mc:skProjectFace", quality: "mc:quality", verify: "mc:verify", autosave: "mc:autosave",
  lenStep: "mc:lenStep", angStep: "mc:angStep", middle: "mc:middle", wheel: "mc:wheel",
  autoRels: "mc:autoRels", showRels: "mc:skRels", modelSnap: "mc:modelSnap", slotDims: "mc:slotDims", addDims: "mc:skAutoDims",
  grid: "mc:skGrid", gridSnap: "mc:skGridSnap", gridStep: "mc:skGridStep",
  shade: "mc:skShade", snaps: "mc:skSnaps", importQuality: "mc:importQuality", newMaterial: "mc:newMaterial",
  tangentEdges: "mc:tangentEdges", projection: "sv:proj", animateView: "mc:animateView", navCube: "mc:navCube", lasso: "mc:lasso", pickRadius: "mc:pickRadius",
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
    if (!Number.isFinite(n) || n < 0) return def;
    if ((k === "lenStep" || k === "angStep") && n <= 0) return def;
    if (k === "pickRadius") return Math.min(PICK_RADIUS[1], Math.max(PICK_RADIUS[0], Math.round(n))) as Prefs[K];
    return n as Prefs[K];
  }
  if (k === "quality") return (["coarse", "normal", "fine"].includes(raw) ? raw : def) as Prefs[K];
  if (k === "middle") return (raw === "rotate" || raw === "pan" ? raw : def) as Prefs[K];
  if (k === "importQuality") return (["draft", "normal", "fine"].includes(raw) ? raw : def) as Prefs[K];
  if (k === "snaps") return snapsText(parseSnaps(raw)) as Prefs[K];
  if (k === "newMaterial") { const m = materialText(raw); return (m === null ? def : m) as Prefs[K]; }
  if (k === "projection") return (raw === "perspective" || raw === "orthographic" ? raw : def) as Prefs[K];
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

/** Spin / arrow-key step for a value shown in `unit` (lengths) or degrees (angles). One unit in inches is 0.1. */
export function stepFor(kind: "length" | "angle", unit = "mm") {
  if (kind === "angle") return getPref("angStep");
  const s = getPref("lenStep");
  return s === 1 && unit === "in" ? 0.1 : s;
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
