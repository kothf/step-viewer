// Linkage from a path (docs/FRS-linkage.md FR-LS-001..008): the window `#lk-dlg`. Points on a drawing area and
// in a table, presets, Find linkage in a worker with progress and Stop, up to five results with their numbers,
// the linkage drawn and turned by a slider, and Make assembly.
import { t } from "../i18n";
import { trapFocus } from "../ui";
import { units, UNITS, fmtLen } from "../tools/units";
import { pose, rockerPivot, limitProblem, timingProblem, orientProblem, sliderOrientProblem, MU_WARN, type MechKind, type LimitMiss, type Limits, type Pt, type SynthResult } from "./synth";
import { sketchPathProblem, sketchPoints } from "./fromSketch";
import { sliderTravel } from "./build";
import type { SketchFeature } from "../model/types";
import type { SynthReply, SynthRequest } from "./synth.worker";
import SynthWorker from "./synth.worker?worker";

export const MIN_POINTS = 5;
export const MAX_POINTS = 40;
const STORE = "mc:linkagePath";
const LIM_STORE = "mc:linkageLimits";
const MECH_STORE = "mc:linkageKind";
/** The mechanism chosen last (FR-LS-025). */
export function loadMech(): MechKind {
  try { return localStorage.getItem(MECH_STORE) === "slider" ? "slider" : "four"; } catch { return "four"; }
}
function saveMech(m: MechKind) {
  try { localStorage.setItem(MECH_STORE, m); } catch { /* storage off */ }
}
export const SKETCH_POINTS = 16;
const HIT_PX = 9;

export interface LinkageHost {
  /** Builds the result as a new assembly; returns false (with the reason toasted) when it cannot. */
  make(r: SynthResult, theta: number, oriented?: boolean): boolean;
  /** 2D sketches of the open part (none when no part is open). */
  sketches(): SketchFeature[];
}

/** The limits as set in the window (mm); each kept with its own switch, so turning one off keeps its values. */
export interface LimitSet {
  a0: { on: boolean; p: Pt };
  b0: { on: boolean; p: Pt };
  region: { on: boolean; r: [number, number, number, number] };
  max: { on: boolean; v: number };
  min: { on: boolean; v: number };
}
export function defaultLimits(): LimitSet {
  return { a0: { on: false, p: [0, -60] }, b0: { on: false, p: [80, -60] }, region: { on: false, r: [-40, -120, 120, -20] }, max: { on: false, v: 150 }, min: { on: false, v: 10 } };
}
export function loadLimits(): LimitSet {
  const d = defaultLimits();
  try {
    const v = JSON.parse(localStorage.getItem(LIM_STORE) ?? "null") as Partial<LimitSet> | null;
    if (!v) return d;
    const ok = (a: unknown) => Array.isArray(a) && a.every(Number.isFinite);
    if (v.a0 && ok(v.a0.p) && v.a0.p.length === 2) d.a0 = { on: !!v.a0.on, p: v.a0.p };
    if (v.b0 && ok(v.b0.p) && v.b0.p.length === 2) d.b0 = { on: !!v.b0.on, p: v.b0.p };
    if (v.region && ok(v.region.r) && v.region.r.length === 4) d.region = { on: !!v.region.on, r: v.region.r };
    if (v.max && Number.isFinite(v.max.v)) d.max = { on: !!v.max.on, v: v.max.v };
    if (v.min && Number.isFinite(v.min.v)) d.min = { on: !!v.min.on, v: v.min.v };
  } catch { /* unreadable: defaults */ }
  return d;
}
function saveLimits(l: LimitSet) {
  try { localStorage.setItem(LIM_STORE, JSON.stringify(l)); } catch { /* storage full or off */ }
}
/** The limits the solver gets: only those switched on; undefined when none is. */
export function limitsOf(l: LimitSet): Limits | undefined {
  const o: Limits = {};
  if (l.a0.on) o.a0 = l.a0.p;
  if (l.b0.on) o.b0 = l.b0.p;
  if (l.region.on) o.region = l.region.r;
  if (l.max.on) o.maxLen = l.max.v;
  if (l.min.on) o.minLen = l.min.v;
  return Object.keys(o).length ? o : undefined;
}
/** Plain words for a limitProblem code (FR-LS-016). */
export function limitProblemText(code: string, lim: Limits): string {
  switch (code) {
    case "E-LS-MAXLEN": return t("Longest bar: type a length above 0.");
    case "E-LS-MINLEN": return t("Shortest bar: type a length above 0.");
    case "E-LS-LENS": return t("The shortest bar is set longer than the longest bar.");
    case "E-LS-SAMEPIVOT": return t("The two fixed pivots are at one place.");
    case "E-LS-REGION": return t("The pivot region has no width or no height.");
    case "E-LS-PIVOTOUT": return t("A fixed pivot lies outside the pivot region.");
    case "E-LS-GROUNDLONG": return t("The fixed pivots are farther apart than the longest bar.");
    case "E-LS-GROUNDSHORT": return lim.a0 && lim.b0 ? t("The fixed pivots are closer together than the shortest bar.") : t("The pivot region is smaller than the shortest bar.");
  }
  return code;
}
const MISS_NAMES: Record<LimitMiss, string> = { a0: "crank pivot", b0: "rocker pivot", region: "pivot region", max: "longest bar", min: "shortest bar" };
export const missText = (m: LimitMiss[]) => m.map(k => t(MISS_NAMES[k])).join(", ");

/** The path; `tm`/`or` (degrees, null = not typed) run beside `pts` when crank timing or coupler angles are on (LS3). */
export interface LinkagePath { pts: Pt[]; closed: boolean; timed?: boolean; tm?: (number | null)[]; oriented?: boolean; or?: (number | null)[] }

/** Crank angles spread evenly over the points (deg): a full turn for a closed path, 240° for an open one. */
export function evenTiming(n: number, closed: boolean): number[] {
  return Array.from({ length: n }, (_, i) => round(closed ? (360 * i) / n : n > 1 ? (240 * i) / (n - 1) : 0));
}
/** Keeps the timing and angle columns as long as the points (blanks added, extra dropped). */
export function alignColumns(p: LinkagePath) {
  const fit = (a: (number | null)[] | undefined) => { const b = (a ?? []).slice(0, p.pts.length); while (b.length < p.pts.length) b.push(null); return b; };
  p.tm = fit(p.tm);
  p.or = fit(p.or);
}
/** Removes point i with its timing and angle. */
export function removePoint(p: LinkagePath, i: number) {
  p.pts.splice(i, 1);
  p.tm?.splice(i, 1);
  p.or?.splice(i, 1);
}
/** Why the crank timing cannot be used, or "" (English key). */
export function timingWhy(p: LinkagePath): string {
  if (!p.timed) return "";
  const tm = p.tm ?? [];
  if (p.pts.some((_, i) => tm[i] == null)) return "Give a crank angle for every point, or turn crank timing off.";
  return timingProblem(tm.map(v => ((v as number) * Math.PI) / 180), p.pts.length) ? "Crank angles must rise from point to point and span less than one turn." : "";
}
/** Why the coupler angles cannot be used, or "" (English key). */
export function orientWhy(p: LinkagePath, mech: MechKind = "four"): string {
  if (!p.oriented) return "";
  if (mech === "slider" && sliderOrientProblem(p.pts.map((_, i) => { const v = p.or?.[i]; return v == null ? null : (v * Math.PI) / 180; }))) return "Give the coupler angle at three points or more for a slider-crank.";
  return orientProblem(p.pts.map((_, i) => { const v = p.or?.[i]; return v == null ? null : (v * Math.PI) / 180; }), p.pts.length) ? "Give the coupler angle at two points or more." : "";
}

/** The presets (FR-LS-003), in mm. */
export function presetPath(k: string): LinkagePath | null {
  const pts: Pt[] = [];
  if (k === "line") {
    for (let i = 0; i < 10; i++) pts.push([round((100 * i) / 9), 0]);
    return { pts, closed: false };
  }
  if (k === "oval") {
    for (let i = 0; i < 16; i++) pts.push([round(50 * Math.cos((2 * Math.PI * i) / 16)), round(25 * Math.sin((2 * Math.PI * i) / 16))]);
    return { pts, closed: true };
  }
  if (k === "step") {
    for (let i = 0; i < 8; i++) pts.push([round(80 - (80 * i) / 8), 0]);
    for (let i = 0; i < 8; i++) pts.push([round((80 * i) / 8), round(30 * Math.sin((Math.PI * i) / 8))]);
    return { pts, closed: true };
  }
  if (k === "arc") {
    for (let i = 0; i < 9; i++) { const a = Math.PI * (0.25 + (0.5 * i) / 8); pts.push([round(80 * Math.cos(a)), round(80 * Math.sin(a) - 60)]); }
    return { pts, closed: false };
  }
  return null;
}
const round = (x: number) => Math.round(x * 1000) / 1000;

export function loadPath(): LinkagePath {
  try {
    const v = JSON.parse(localStorage.getItem(STORE) ?? "null") as LinkagePath | null;
    if (v && Array.isArray(v.pts) && v.pts.every(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))) {
      const col = (a: unknown) => Array.isArray(a) ? a.map(x => typeof x === "number" && Number.isFinite(x) ? x : null) : undefined;
      const p: LinkagePath = { pts: v.pts.slice(0, MAX_POINTS), closed: !!v.closed, timed: !!v.timed, tm: col(v.tm), oriented: !!v.oriented, or: col(v.or) };
      alignColumns(p);
      return p;
    }
  } catch { /* stored value unreadable: start from the preset */ }
  return presetPath("step")!;
}
function savePath(p: LinkagePath) {
  try { localStorage.setItem(STORE, JSON.stringify(p)); } catch { /* storage full or off */ }
}

/** Reads a typed coordinate in the shown unit; null when it is not a number. */
export function readCoord(s: string): number | null {
  const v = Number(s.trim().replace(",", ".").replace(/\s+/g, ""));
  return s.trim() && Number.isFinite(v) ? v / UNITS[units.current].f : null;
}
const shown = (mm: number) => String(round(mm * UNITS[units.current].f));
/** A length in the display unit without the unit (the column head names it). */
const num = (mm: number) => (mm * UNITS[units.current].f).toFixed(Math.min(3, units.decimals ?? UNITS[units.current].d));

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const deg = (r: number) => `${Math.round((r * 180) / Math.PI)}°`;
/** An angle to a tenth of a degree. */
const degs = (r: number) => `${((r * 180) / Math.PI).toFixed(1)}°`;

/** Size of the target points: their box diagonal (FRS D). */
export function pathSize(pts: Pt[]): number {
  if (!pts.length) return 0;
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  return Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
}

/** Text for one result's line in the list. */
export function resultLine(r: SynthResult, i: number): string {
  return t("Linkage {n}: {dev} off at the points, smallest transmission angle {mu}", { n: i + 1, dev: fmtLen(r.pointDev), mu: deg(r.minMu) });
}

interface State {
  path: LinkagePath;
  sel: number;
  results: SynthResult[];
  pick: number;
  theta: number;
  running: boolean;
  progress: number;
  note: { text: string; kind: "info" | "warn" | "error" } | null;
  undo: LinkagePath | null;
  bad: string;
  playing: boolean;
  lim: LimitSet;
  /** Limit fields holding text that is not a number, by field key. */
  limBad: Set<string>;
  /** Number of points taken from a sketch. */
  skN: number;
  /** The shown results were found with limits (their column shows). */
  limited: boolean;
  /** The shown results were found with crank timing / coupler angles. */
  timedRes: boolean;
  orientRes: boolean;
  /** Four-bar or slider-crank (FR-LS-025); `slidRes` = the shown results are slider-cranks. */
  mech: MechKind;
  slidRes: boolean;
}

let open: { close(): void } | null = null;
/** Debug view for tests (`__sv.linkage()`). */
export const linkageState: { s: State | null } = { s: null };

/** Opens the window (one at a time). */
export function openLinkage(host: LinkageHost) {
  if (open) return;
  const s: State = { path: loadPath(), sel: -1, results: [], pick: 0, theta: 0, running: false, progress: 0, note: null, undo: null, bad: "", playing: false, lim: loadLimits(), limBad: new Set(), skN: SKETCH_POINTS, limited: false, timedRes: false, orientRes: false, mech: loadMech(), slidRes: false };
  linkageState.s = s;
  const d = document.createElement("dialog");
  d.id = "lk-dlg";
  const sketches = host.sketches();
  function sketchOpts() {
    if (!sketches.length) return "";
    return `<optgroup label="${esc(t("Sketches in the open part"))}">` + sketches.map(f => `<option value="sk:${esc(f.id)}" translate="no">${esc(f.name)}</option>`).join("") + `</optgroup>`;
  }
  function limitsHtml() {
    const u = units.current;
    const fld = (k: string, label: string) => `<label class="lk-lf"><span>${esc(label)}</span><input type="text" inputmode="decimal" data-lkl="${k}" aria-describedby="lk-limbad" /></label>`;
    const sw = (k: string, label: string) => `<label class="lk-check"><input type="checkbox" data-lkon="${k}" /> <span>${esc(label)}</span></label>`;
    return `<details class="lk-lim" data-v="lklim"><summary>${esc(t("Limits (optional)"))} <span class="muted lk-small" data-v="lklimn"></span></summary>`
      + `<p class="muted lk-small">${esc(t("Lengths in {u}. A limit that is switched off keeps its values.", { u }))}</p>`
      + `<div class="lk-lrow">${sw("a0", t("Fixed crank pivot"))}${fld("a0x", "X")}${fld("a0y", "Y")}</div>`
      + `<div class="lk-lrow" data-v="lkb0row">${sw("b0", t("Fixed rocker pivot"))}${fld("b0x", "X")}${fld("b0y", "Y")}</div>`
      + `<div class="lk-lrow">${sw("region", t("Pivots inside a region"))}${fld("rx0", t("X from"))}${fld("rx1", t("X to"))}${fld("ry0", t("Y from"))}${fld("ry1", t("Y to"))}</div>`
      + `<div class="lk-lrow">${sw("max", t("Longest bar"))}${fld("max", t("At most"))}</div>`
      + `<div class="lk-lrow">${sw("min", t("Shortest bar"))}${fld("min", t("At least"))}</div>`
      + `<p class="sim-fbad" id="lk-limbad" data-v="lklimbad" role="alert" hidden></p></details>`;
  }
  d.className = "modal lk-dlg";
  d.setAttribute("aria-labelledby", "lk-title");
  d.innerHTML = `<div class="modal-head"><h3 id="lk-title">${esc(t("Linkage from path"))}</h3><button class="btn small" type="button" data-lk="close" aria-label="${esc(t("Close"))}">✕</button></div>`
    + `<p class="muted lk-intro">${esc(t("Give the points a coupler point should pass through. The app finds four-bar linkages or slider-cranks with a crank that turns all the way round, and builds the one you choose as an assembly."))}</p>`
    + `<div class="lk-body"><div class="lk-left">`
    + `<canvas class="lk-canvas" width="520" height="380" tabindex="0" role="img" aria-describedby="lk-canvas-help"></canvas>`
    + `<p class="muted lk-help" id="lk-canvas-help">${esc(t("Click to add a point, drag a point to move it, right-click a point to remove it. With the drawing focused, the arrow keys move the chosen point and Delete removes it."))}</p>`
    + `<div class="lk-crank" data-v="lkcrank" hidden><label for="lk-theta">${esc(t("Crank angle"))}</label><input type="range" id="lk-theta" data-lk="theta" min="0" max="359" step="1" /><output data-v="lktheta"></output>`
    + `<button class="btn small" type="button" data-lk="play" aria-pressed="false">${esc(t("Play"))}</button></div>`
    + `</div><div class="lk-right">`
    + `<div class="lk-row"><label for="lk-mech">${esc(t("Mechanism"))}</label><select id="lk-mech" data-lk="mech"><option value="four">${esc(t("Four-bar"))}</option><option value="slider">${esc(t("Slider-crank"))}</option></select></div>`
    + `<div class="lk-row"><label for="lk-preset">${esc(t("Start from"))}</label><select id="lk-preset" data-lk="preset"><option value="">${esc(t("Choose a shape…"))}</option>`
    + `<option value="line">${esc(t("Straight line"))}</option><option value="arc">${esc(t("Arc"))}</option><option value="oval">${esc(t("Oval"))}</option><option value="step">${esc(t("Step: straight, then lifted back"))}</option>${sketchOpts()}</select></div>`
    + (sketches.length ? `<div class="lk-row lk-skn"><label for="lk-skn">${esc(t("Points from a sketch"))}</label><input type="number" id="lk-skn" data-lk="skn" min="${MIN_POINTS}" max="${MAX_POINTS}" step="1" value="${SKETCH_POINTS}" /></div>` : "")
    + `<label class="lk-check"><input type="checkbox" data-lk="closed" /> <span>${esc(t("The path closes on itself"))}</span></label>`
    + `<p class="muted lk-small" data-v="lkkind"></p>`
    + `<label class="lk-check"><input type="checkbox" data-lk="timed" /> <span>${esc(t("Crank timing: the crank angle at each point"))}</span></label>`
    + `<label class="lk-check"><input type="checkbox" data-lk="oriented" /> <span>${esc(t("Coupler angle at the points (tool direction)"))}</span></label>`
    + `<p class="muted lk-small" data-v="lkcols" hidden></p>`
    + `<div class="lk-ptswrap"><table class="v-table lk-pts"><caption class="sr-only">${esc(t("Points"))}</caption><thead><tr><th scope="col">#</th><th scope="col" data-v="lkxh"></th><th scope="col" data-v="lkyh"></th><th scope="col" data-v="lkth" hidden>${esc(t("Crank, °"))}</th><th scope="col" data-v="lkoh" hidden>${esc(t("Coupler, °"))}</th><th scope="col"><span class="sr-only">${esc(t("Remove"))}</span></th></tr></thead><tbody></tbody></table></div>`
    + `<p class="sim-fbad" id="lk-bad" data-v="lkbad" role="alert" hidden></p>`
    + `<div class="lk-row"><button class="btn small" type="button" data-lk="add">${esc(t("Add point"))}</button><button class="btn small" type="button" data-lk="clear">${esc(t("Remove all"))}</button><span class="muted lk-small" data-v="lkcount"></span></div>`
    + limitsHtml()
    + `<div class="lk-find"><button class="btn primary" type="button" data-lk="find">${esc(t("Find linkage"))}</button><button class="btn" type="button" data-lk="stop" hidden>${esc(t("Stop"))}</button>`
    + `<progress data-v="lkprog" max="1" value="0" hidden aria-label="${esc(t("Finding linkages"))}"></progress></div>`
    + `<p class="muted lk-small" data-v="lkwhy" hidden></p>`
    + `<div class="lk-note" data-v="lknote" role="status" aria-live="polite"></div>`
    + `<fieldset class="lk-res" data-v="lkres" hidden><legend>${esc(t("Results, best first: closest to the path, then good angles and small size"))}</legend><div data-v="lklist"></div></fieldset>`
    + `<dl class="lk-facts" data-v="lkfacts" hidden></dl>`
    + `</div></div>`
    + `<div class="row end"><button class="btn" type="button" data-lk="cancel">${esc(t("Close"))}</button><button class="btn primary" type="button" data-lk="make" disabled>${esc(t("Make assembly"))}</button></div>`;
  document.body.appendChild(d);
  trapFocus(d, () => d.open);
  const opener = document.activeElement as HTMLElement | null;
  const q = <T extends HTMLElement>(sel: string) => d.querySelector<T>(sel)!;
  const cv = q<HTMLCanvasElement>("canvas.lk-canvas");
  let worker: Worker | null = null, job = 0, anim = 0, view: { s: number; ox: number; oy: number } | null = null, drag = -1, frozen = false, over = false;

  // ---------- drawing ----------
  const curve = () => s.results[s.pick]?.curve ?? null;
  const fitView = () => {
    const ps: Pt[] = [...s.path.pts];
    if (L.a0.on) ps.push(L.a0.p);
    if (L.b0.on && s.mech !== "slider") ps.push(L.b0.p);
    if (L.region.on) { const g = L.region.r; ps.push([g[0], g[1]], [g[2], g[3]]); }
    const r = s.results[s.pick];
    if (r) {
      ps.push(...r.curve, r.linkage.a0, rockerPivot(r.linkage));
      for (let i = 0; i < 24; i++) { const p = pose(r.linkage, (2 * Math.PI * i) / 24); if (Number.isFinite(p.B[0])) ps.push(p.A, p.B); }
    }
    let x0 = -20, x1 = 120, y0 = -50, y1 = 50;
    if (ps.length) {
      x0 = Math.min(...ps.map(p => p[0])); x1 = Math.max(...ps.map(p => p[0]));
      y0 = Math.min(...ps.map(p => p[1])); y1 = Math.max(...ps.map(p => p[1]));
      const m = Math.max(10, 0.12 * Math.max(x1 - x0, y1 - y0));
      x0 -= m; x1 += m; y0 -= m; y1 += m;
    }
    const sc = Math.min(cv.width / (x1 - x0), cv.height / (y1 - y0));
    view = { s: sc, ox: cv.width / 2 - (sc * (x0 + x1)) / 2, oy: cv.height / 2 + (sc * (y0 + y1)) / 2 };
  };
  const toPx = (p: Pt): Pt => [view!.ox + view!.s * p[0], view!.oy - view!.s * p[1]];
  const toMm = (x: number, y: number): Pt => [(x - view!.ox) / view!.s, (view!.oy - y) / view!.s];
  const gridStep = () => {
    const want = 40 / view!.s;
    const e = 10 ** Math.floor(Math.log10(want));
    return [1, 2, 5, 10].map(k => k * e).find(v => v >= want)!;
  };
  const css = (name: string, fb: string) => getComputedStyle(d).getPropertyValue(name).trim() || fb;
  const draw = () => {
    if (!frozen || !view) fitView();
    const g = cv.getContext("2d");
    if (!g) return;
    const g2 = g;
    const fg = css("--fg", "#222"), muted = css("--muted", "#888"), line = css("--border", "#ccc"), acc = css("--accent", "#1c7ed6");
    g.clearRect(0, 0, cv.width, cv.height);
    g.lineWidth = 1;
    const st = gridStep();
    const [ax0, ay1] = toMm(0, 0), [ax1, ay0] = toMm(cv.width, cv.height);
    g.strokeStyle = line;
    g.globalAlpha = 0.6;
    g.beginPath();
    for (let x = Math.ceil(ax0 / st) * st; x <= ax1; x += st) { const [px] = toPx([x, 0]); g.moveTo(px, 0); g.lineTo(px, cv.height); }
    for (let y = Math.ceil(ay0 / st) * st; y <= ay1; y += st) { const [, py] = toPx([0, y]); g.moveTo(0, py); g.lineTo(cv.width, py); }
    g.stroke();
    g.globalAlpha = 1;
    g.fillStyle = muted;
    g.font = "11px sans-serif";
    g.fillText(fmtLen(st), 6, cv.height - 6);
    // the limits: region dashed, fixed pivots as open triangles with their names
    if (L.region.on) {
      const g = L.region.r, [x0, y0] = toPx([Math.min(g[0], g[2]), Math.max(g[1], g[3])]), [x1, y1] = toPx([Math.max(g[0], g[2]), Math.min(g[1], g[3])]);
      g2.strokeStyle = acc; g2.setLineDash([6, 4]); g2.lineWidth = 1.5; g2.strokeRect(x0, y0, x1 - x0, y1 - y0); g2.setLineDash([]);
      g2.fillStyle = acc; g2.fillText(t("Pivot region"), x0 + 4, y0 + 13);
    }
    for (const [on, p, name] of [[L.a0.on, L.a0.p, "A0"], [L.b0.on && s.mech !== "slider", L.b0.p, "B0"]] as [boolean, Pt, string][]) {
      if (!on) continue;
      const [x, y] = toPx(p);
      g2.strokeStyle = acc; g2.lineWidth = 2;
      g2.beginPath(); g2.moveTo(x, y); g2.lineTo(x - 9, y + 13); g2.lineTo(x + 9, y + 13); g2.closePath(); g2.stroke();
      g2.fillStyle = acc; g2.fillText(name, x + 11, y + 12);
    }
    g2.lineWidth = 1;
    // the target path
    const pts = s.path.pts;
    if (pts.length > 1) {
      g.strokeStyle = muted;
      g.setLineDash([4, 4]);
      g.beginPath();
      pts.forEach((p, i) => { const [x, y] = toPx(p); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
      if (s.path.closed) g.closePath();
      g.stroke();
      g.setLineDash([]);
    }
    // the coupler curve and the linkage
    const c = curve(), r = s.results[s.pick];
    if (c && r) {
      g.strokeStyle = "#e8590c";
      g.lineWidth = 2;
      g.beginPath();
      c.forEach((p, i) => { const [x, y] = toPx(p); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
      g.closePath();
      g.stroke();
      const P = pose(r.linkage, s.theta), A0 = r.linkage.a0, B0 = rockerPivot(r.linkage);
      if (Number.isFinite(P.B[0])) {
        g.lineWidth = 3;
        g.strokeStyle = fg;
        const seg = (a: Pt, b: Pt) => { const [x0, y0] = toPx(a), [x1, y1] = toPx(b); g.moveTo(x0, y0); g.lineTo(x1, y1); };
        g.beginPath(); seg(A0, P.A); if (!r.linkage.slider) seg(B0, P.B); g.stroke();
        g.strokeStyle = acc;
        g.fillStyle = acc;
        g.globalAlpha = 0.18;
        g.beginPath(); [P.A, P.B, P.P].forEach((p, i) => { const [x, y] = toPx(p); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); g.fill();
        g.globalAlpha = 1;
        g.stroke();
        for (const p of [P.A, P.B]) { const [x, y] = toPx(p); g.beginPath(); g.arc(x, y, 4, 0, 2 * Math.PI); g.fillStyle = css("--bg", "#fff"); g.fill(); g.stroke(); }
        const [px, py] = toPx(P.P); g.beginPath(); g.arc(px, py, 5, 0, 2 * Math.PI); g.fillStyle = "#e8590c"; g.fill();
      }
      if (r.linkage.slider) {
        // the slider line over the stroke and a little past it, and the block at B
        const [lo, hi] = sliderTravel(r.linkage), m = 0.15 * Math.max(hi - lo, r.linkage.a), ux = Math.cos(r.linkage.th0), uy = Math.sin(r.linkage.th0);
        const end = (x: number): Pt => [B0[0] + x * ux, B0[1] + x * uy];
        g.strokeStyle = muted; g.lineWidth = 1.5; g.setLineDash([8, 4]);
        g.beginPath(); { const [x0, y0] = toPx(end(lo - m)), [x1, y1] = toPx(end(hi + m)); g.moveTo(x0, y0); g.lineTo(x1, y1); } g.stroke();
        g.setLineDash([]);
        if (Number.isFinite(P.B[0])) {
          const [bx, by] = toPx(P.B), ang = -r.linkage.th0;
          g.save(); g.translate(bx, by); g.rotate(ang); g.strokeStyle = fg; g.lineWidth = 2; g.strokeRect(-10, -6, 20, 12); g.restore();
        }
      }
      g.fillStyle = fg;
      for (const p of r.linkage.slider ? [A0] : [A0, B0]) { const [x, y] = toPx(p); g.beginPath(); g.moveTo(x, y); g.lineTo(x - 7, y + 10); g.lineTo(x + 7, y + 10); g.closePath(); g.fill(); }
    }
    // the target points
    g.lineWidth = 2;
    pts.forEach((p, i) => {
      const [x, y] = toPx(p);
      g.beginPath();
      g.arc(x, y, i === s.sel ? 6 : 4.5, 0, 2 * Math.PI);
      g.fillStyle = i === s.sel ? acc : css("--bg", "#fff");
      g.fill();
      g.strokeStyle = i === s.sel ? acc : fg;
      g.stroke();
      g.fillStyle = fg;
      g.fillText(String(i + 1), x + 7, y - 7);
    });
    cv.setAttribute("aria-label", t("Path drawing: {n} points", { n: pts.length }) + (r ? `. ${resultLine(r, s.pick)}` : ""));
  };

  // ---------- the side ----------
  const unit = units.current;
  q("[data-v=lkxh]").textContent = `X, ${unit}`;
  q("[data-v=lkyh]").textContent = `Y, ${unit}`;
  const renderTable = () => {
    const keep = document.activeElement as HTMLElement | null, kk = keep?.dataset.lkx ?? keep?.dataset.lky ?? keep?.dataset.lkt ?? keep?.dataset.lko;
    const kind = keep?.dataset.lkx != null ? "x" : keep?.dataset.lky != null ? "y" : keep?.dataset.lkt != null ? "t" : keep?.dataset.lko != null ? "o" : "";
    alignColumns(s.path);
    const P = s.path;
    q("[data-v=lkth]").hidden = !P.timed;
    q("[data-v=lkoh]").hidden = !P.oriented;
    const ang = (v: number | null | undefined) => v == null ? "" : String(round(v));
    q("table.lk-pts tbody").innerHTML = s.path.pts.map((p, i) => `<tr data-pt="${i}"${i === s.sel ? ` class="sel"` : ""}><th scope="row">${i + 1}</th>`
      + `<td><input type="text" inputmode="decimal" data-lkx="${i}" value="${esc(shown(p[0]))}" aria-label="${esc(t("Point {n}, X", { n: i + 1 }))}" /></td>`
      + `<td><input type="text" inputmode="decimal" data-lky="${i}" value="${esc(shown(p[1]))}" aria-label="${esc(t("Point {n}, Y", { n: i + 1 }))}" /></td>`
      + (P.timed ? `<td><input type="text" inputmode="decimal" data-lkt="${i}" value="${esc(ang(P.tm![i]))}" aria-label="${esc(t("Point {n}, crank angle in degrees", { n: i + 1 }))}" /></td>` : "")
      + (P.oriented ? `<td><input type="text" inputmode="decimal" data-lko="${i}" value="${esc(ang(P.or![i]))}" placeholder="${esc(t("any"))}" aria-label="${esc(t("Point {n}, coupler angle in degrees (blank = any)", { n: i + 1 }))}" /></td>` : "")
      + `<td><button class="btn small" type="button" data-lkrm="${i}" aria-label="${esc(t("Remove point {n}", { n: i + 1 }))}">✕</button></td></tr>`).join("");
    if (kind && kk != null) d.querySelector<HTMLInputElement>(`[data-lk${kind}="${kk}"]`)?.focus();
  };
  // ---------- limits ----------
  const L = s.lim;
  const FIELDS: Record<string, { of: keyof LimitSet; get(): number; set(v: number): void }> = {
    a0x: { of: "a0", get: () => L.a0.p[0], set: v => { L.a0.p[0] = v; } },
    a0y: { of: "a0", get: () => L.a0.p[1], set: v => { L.a0.p[1] = v; } },
    b0x: { of: "b0", get: () => L.b0.p[0], set: v => { L.b0.p[0] = v; } },
    b0y: { of: "b0", get: () => L.b0.p[1], set: v => { L.b0.p[1] = v; } },
    rx0: { of: "region", get: () => L.region.r[0], set: v => { L.region.r[0] = v; } },
    ry0: { of: "region", get: () => L.region.r[1], set: v => { L.region.r[1] = v; } },
    rx1: { of: "region", get: () => L.region.r[2], set: v => { L.region.r[2] = v; } },
    ry1: { of: "region", get: () => L.region.r[3], set: v => { L.region.r[3] = v; } },
    max: { of: "max", get: () => L.max.v, set: v => { L.max.v = v; } },
    min: { of: "min", get: () => L.min.v, set: v => { L.min.v = v; } },
  };
  const LIM_NAMES: Record<keyof LimitSet, string> = { a0: "Fixed crank pivot", b0: "Fixed rocker pivot", region: "Pivots inside a region", max: "Longest bar", min: "Shortest bar" };
  const fillLimits = () => {
    for (const [k, f] of Object.entries(FIELDS)) {
      const el = d.querySelector<HTMLInputElement>(`[data-lkl="${k}"]`)!;
      if (!s.limBad.has(k)) el.value = shown(f.get());
    }
  };
  /** Why the limits cannot be used as set, or "". */
  /** The limits that apply to the chosen mechanism: a slider-crank has no rocker pivot. */
  const limNow = (): Limits | undefined => {
    const l = limitsOf(L);
    if (l && s.mech === "slider") { delete l.b0; return Object.keys(l).length ? l : undefined; }
    return l;
  };
  const limOn = (k: keyof LimitSet) => L[k].on && !(k === "b0" && s.mech === "slider");
  const limWhy = () => {
    const bad = [...s.limBad].find(k => limOn(FIELDS[k].of));
    if (bad) return t("{name}: type a number.", { name: t(LIM_NAMES[FIELDS[bad].of]) });
    const lim = limNow(), code = limitProblem(lim);
    return code && lim ? limitProblemText(code, lim) : "";
  };
  const renderLimits = () => {
    let n = 0;
    for (const k of Object.keys(L) as (keyof LimitSet)[]) {
      const on = L[k].on;
      if (limOn(k)) n++;
      d.querySelector<HTMLInputElement>(`[data-lkon="${k}"]`)!.checked = on;
      for (const [fk, f] of Object.entries(FIELDS)) if (f.of === k) {
        const el = d.querySelector<HTMLInputElement>(`[data-lkl="${fk}"]`)!;
        el.disabled = !on || s.running;
        if (s.limBad.has(fk) && on) el.setAttribute("aria-invalid", "true"); else el.removeAttribute("aria-invalid");
      }
    }
    q("[data-v=lkb0row]").hidden = s.mech === "slider";
    q("[data-v=lklimn]").textContent = n ? t("{n} on", { n }) : "";
    const w = limWhy(), bad = q("[data-v=lklimbad]");
    bad.hidden = !w;
    bad.textContent = w;
    if (w) q<HTMLDetailsElement>("details.lk-lim").open = true;
  };
  const pointsWhy = () => s.path.pts.length < MIN_POINTS ? t("Give at least {n} points.", { n: MIN_POINTS }) : "";
  const colsWhy = () => { const k = timingWhy(s.path) || orientWhy(s.path, s.mech); return k ? t(k) : ""; };
  const why = () => pointsWhy() || colsWhy() || limWhy();
  const renderSide = () => {
    const n = s.path.pts.length;
    q<HTMLInputElement>("[data-lk=closed]").checked = s.path.closed;
    const mech = q<HTMLSelectElement>("[data-lk=mech]");
    mech.value = s.mech;
    mech.disabled = s.running;
    q("[data-v=lkkind]").textContent = s.path.closed ? t("The point goes round the points once per crank turn.") : t("The point passes the points in order within one crank turn, then comes back.");
    q("[data-v=lkcount]").textContent = t("{n} of up to {max} points", { n, max: MAX_POINTS });
    q<HTMLButtonElement>("[data-lk=add]").disabled = n >= MAX_POINTS || s.running;
    q<HTMLButtonElement>("[data-lk=clear]").disabled = !n || s.running;
    const w = why(), find = q<HTMLButtonElement>("[data-lk=find]");
    find.disabled = !!w || s.running;
    if (w) find.setAttribute("aria-description", w); else find.removeAttribute("aria-description");
    renderLimits();
    q<HTMLInputElement>("[data-lk=timed]").checked = !!s.path.timed;
    q<HTMLInputElement>("[data-lk=oriented]").checked = !!s.path.oriented;
    const cols = q("[data-v=lkcols]");
    cols.hidden = !s.path.timed && !s.path.oriented;
    cols.textContent = [s.path.timed ? t("Crank angles count from the first point, in the turning direction.") : "", s.path.oriented ? t("Coupler angles are from the X axis; leave a point blank where any angle will do.") : ""].filter(Boolean).join(" ");
    const pw = pointsWhy() || colsWhy();
    q("[data-v=lkwhy]").hidden = !pw;
    q("[data-v=lkwhy]").textContent = pw;
    q("[data-lk=stop]").hidden = !s.running;
    const pr = q<HTMLProgressElement>("[data-v=lkprog]");
    pr.hidden = !s.running;
    pr.value = s.progress;
    const bad = q("[data-v=lkbad]");
    bad.hidden = !s.bad;
    bad.textContent = s.bad;
    const note = q("[data-v=lknote]");
    note.className = `lk-note${s.note ? ` ${s.note.kind}` : ""}`;
    note.innerHTML = s.note ? `<span>${esc(s.note.text)}</span>${s.undo ? ` <button class="btn small" type="button" data-lk="undo">${esc(t("Undo"))}</button>` : ""}` : "";
    const res = q("[data-v=lkres]");
    res.hidden = !s.results.length;
    // One row per result: the figures the ranking weighs side by side, so "best first" can be checked.
    q("[data-v=lklist]").innerHTML = s.results.length
      ? `<table class="v-table lk-rtab"><thead><tr><th scope="col">${esc(t("Linkage"))}</th><th scope="col">${esc(s.timedRes ? t("At their crank angles") : t("At the points"))}, ${unit}</th><th scope="col">${esc(t("Along the path"))}, ${unit}</th><th scope="col">${esc(t("Smallest angle"))}</th><th scope="col">${esc(t("Longest bar"))}, ${unit}</th>${s.orientRes ? `<th scope="col">${esc(t("Coupler angle off"))}</th>` : ""}${s.limited ? `<th scope="col">${esc(t("Limits"))}</th>` : ""}</tr></thead><tbody>`
        + s.results.map((r, i) => `<tr class="lk-ritem${r.minMu < MU_WARN || !r.grashof || r.misses.length ? " warn" : ""}${i === s.pick ? " sel" : ""}" data-lk-r="${i}"><th scope="row"><label><input type="radio" name="lk-r" value="${i}"${i === s.pick ? " checked" : ""} /> ${i + 1}</label></th>`
          + `<td>${num(s.timedRes ? r.timeDev : r.pointDev)}</td><td>${num(r.pathDev)}</td><td>${esc(deg(r.minMu))}</td><td>${num(Math.max(r.linkage.a, r.linkage.b, r.linkage.c, r.linkage.d))}</td>${s.orientRes ? `<td data-v="lkangoff">${esc(degs(r.angleDev))}</td>` : ""}${s.limited ? `<td data-v="lkmiss">${esc(r.misses.length ? t("Misses: {list}", { list: missText(r.misses) }) : t("Kept"))}</td>` : ""}</tr>`).join("")
        + `</tbody></table>`
      : "";
    const r = s.results[s.pick], facts = q("[data-v=lkfacts]");
    facts.hidden = !r;
    if (r) {
      const L = r.linkage, size = pathSize(s.path.pts);
      const row = (k: string, v: string, attr = "") => `<dt>${esc(k)}</dt><dd${attr}>${esc(v)}</dd>`;
      const travel = L.slider ? sliderTravel(L) : null;
      facts.innerHTML = (L.slider
        ? row(t("Crank"), fmtLen(L.a)) + row(t("Connecting rod"), fmtLen(L.b)) + row(t("Slider offset"), fmtLen(L.e ?? 0), ` data-v="lkoff"`) + row(t("Slider stroke"), fmtLen(travel![1] - travel![0]), ` data-v="lkstroke"`)
        : row(t("Crank"), fmtLen(L.a)) + row(t("Coupler"), fmtLen(L.b)) + row(t("Rocker"), fmtLen(L.c)) + row(t("Ground"), fmtLen(L.d)))
        + row(t("Coupler point"), L.slider ? t("{p} from the crank pin, {a} from the connecting rod", { p: fmtLen(L.p), a: deg(L.al) }) : t("{p} from the crank pin, {a} from the coupler", { p: fmtLen(L.p), a: deg(L.al) }))
        + row(t("Off at the points"), `${fmtLen(r.pointDev)} (${(100 * r.pointDev / Math.max(size, 1e-9)).toFixed(1)} %)`, ` data-v="lkdev"`)
        + row(t("Off along the path"), `${fmtLen(r.pathDev)} (${(100 * r.pathDev / Math.max(size, 1e-9)).toFixed(1)} %)`, ` data-v="lkpath"`)
        + (s.timedRes ? row(t("Off at the crank angles"), `${fmtLen(r.timeDev)} (${(100 * r.timeDev / Math.max(size, 1e-9)).toFixed(1)} %)`, ` data-v="lktime"`) : "")
        + (s.orientRes ? row(t("Coupler angle off"), degs(r.angleDev), ` data-v="lkangle"`) + row(t("Tool direction on the coupler"), t("{a} from the coupler line", { a: degs(r.beta) }), ` data-v="lkbeta"`) : "")
        + row(t("Smallest transmission angle"), deg(r.minMu), ` data-v="lkmu"`)
        + row(t("Crank turns all the way round"), r.grashof ? t("Yes") : t("No"), ` data-v="lkgrashof"`)
        + (r.minMu < MU_WARN ? `<dd class="lk-warn" data-v="lkmuwarn">${esc(t("Below 30° the linkage can bind or run rough near that crank angle. Try another result or add points."))}</dd>` : "");
    }
    q("[data-v=lkcrank]").hidden = !r;
    if (r) {
      const sl = q<HTMLInputElement>("[data-lk=theta]");
      const a = ((s.theta % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      if (document.activeElement !== sl) sl.value = String(Math.round((a * 180) / Math.PI));
      q("[data-v=lktheta]").textContent = deg(a);
      const pl = q<HTMLButtonElement>("[data-lk=play]");
      pl.setAttribute("aria-pressed", String(s.playing));
      pl.textContent = s.playing ? t("Pause") : t("Play");
    }
    q<HTMLButtonElement>("[data-lk=make]").disabled = !r || s.running;
    if (!r) q("[data-lk=make]").setAttribute("aria-description", t("Find a linkage first")); else q("[data-lk=make]").removeAttribute("aria-description");
  };
  const render = (table = true) => { if (table) renderTable(); renderSide(); draw(); };

  // ---------- changes ----------
  const stopPlay = () => { if (anim) cancelAnimationFrame(anim); anim = 0; s.playing = false; };
  const changed = (undo: LinkagePath | null = null, note: string | null = null) => {
    savePath(s.path);
    stopPlay();
    const had = s.results.length > 0;
    s.results = [];
    s.pick = 0;
    s.undo = undo;
    s.note = note ? { text: note, kind: "info" } : had ? { text: t("The points changed: find the linkage again."), kind: "info" } : null;
    render();
  };
  const copyPath = (): LinkagePath => ({ pts: s.path.pts.map(p => [p[0], p[1]] as Pt), closed: s.path.closed, timed: s.path.timed, tm: s.path.tm?.slice(), oriented: s.path.oriented, or: s.path.or?.slice() });

  /** A new set of points keeps the timing / angle switches; timing is spread evenly again. */
  const withSwitches = (p: LinkagePath): LinkagePath => {
    const q2: LinkagePath = { ...p, timed: s.path.timed, oriented: s.path.oriented, tm: s.path.timed ? evenTiming(p.pts.length, p.closed) : [], or: [] };
    alignColumns(q2);
    return q2;
  };
  const hitPoint = (x: number, y: number) => {
    let best = -1, bd = HIT_PX;
    s.path.pts.forEach((p, i) => { const [px, py] = toPx(p); const dd = Math.hypot(px - x, py - y); if (dd <= bd) { bd = dd; best = i; } });
    return best;
  };
  const local = (e: MouseEvent): [number, number] => {
    const b = cv.getBoundingClientRect();
    return [((e.clientX - b.left) * cv.width) / b.width, ((e.clientY - b.top) * cv.height) / b.height];
  };
  const snap = (p: Pt): Pt => { const st = gridStep() / 10; return [round(Math.round(p[0] / st) * st), round(Math.round(p[1] / st) * st)]; };
  cv.addEventListener("pointerdown", e => {
    if (e.button !== 0 || s.running) return;
    const [x, y] = local(e);
    const i = hitPoint(x, y);
    frozen = true;
    if (i >= 0) { s.sel = i; drag = i; cv.setPointerCapture(e.pointerId); render(); return; }
    if (s.path.pts.length >= MAX_POINTS) { s.note = { text: t("A path takes at most {n} points.", { n: MAX_POINTS }), kind: "warn" }; renderSide(); return; }
    s.path.pts.push(snap(toMm(x, y)));
    s.sel = s.path.pts.length - 1;
    drag = s.sel;
    cv.setPointerCapture(e.pointerId);
    changed();
  });
  cv.addEventListener("pointermove", e => {
    const [x, y] = local(e);
    if (drag < 0) { cv.style.cursor = hitPoint(x, y) >= 0 ? "move" : "crosshair"; return; }
    s.path.pts[drag] = snap(toMm(x, y));
    if (s.results.length) changed(); else { render(); }
  });
  // The view keeps its scale while the pointer is over the drawing, so a new point stays under the cursor and can be
  // taken again at once; it fits the path again when the pointer leaves.
  const endDrag = () => { frozen = over; if (drag >= 0) { drag = -1; savePath(s.path); render(); } };
  cv.addEventListener("pointerenter", () => { over = true; frozen = !!view; });
  cv.addEventListener("pointerleave", () => { over = false; if (drag < 0) { frozen = false; draw(); } });
  cv.addEventListener("pointerup", endDrag);
  cv.addEventListener("pointercancel", endDrag);
  cv.addEventListener("contextmenu", e => {
    e.preventDefault();
    const [x, y] = local(e);
    const i = hitPoint(x, y);
    if (i < 0 || s.running) return;
    removePoint(s.path, i);
    s.sel = Math.min(s.sel, s.path.pts.length - 1);
    changed();
  });
  cv.addEventListener("keydown", e => {
    if (s.running) return;
    const n = s.path.pts.length;
    if (!n) return;
    const mv: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    if (e.key in mv) {
      e.preventDefault();
      if (s.sel < 0) { s.sel = 0; render(); return; }
      const st = (gridStep() / 10) * (e.shiftKey ? 10 : 1);
      const p = s.path.pts[s.sel];
      s.path.pts[s.sel] = [round(p[0] + mv[e.key][0] * st), round(p[1] + mv[e.key][1] * st)];
      changed();
    } else if (e.key === "PageDown" || e.key === "PageUp") {
      e.preventDefault();
      s.sel = ((s.sel < 0 ? 0 : s.sel + (e.key === "PageDown" ? 1 : -1)) + n) % n;
      render();
    } else if ((e.key === "Delete" || e.key === "Backspace") && s.sel >= 0) {
      e.preventDefault();
      removePoint(s.path, s.sel);
      s.sel = Math.min(s.sel, s.path.pts.length - 1);
      changed();
    }
  });

  const limitsChanged = () => {
    saveLimits(L);
    stopPlay();
    if (s.results.length) { s.results = []; s.pick = 0; s.note = { text: t("The limits changed: find the linkage again."), kind: "info" }; }
    renderSide();
    draw();
  };
  const fromSketch = (id: string) => {
    const sk = sketches.find(f => f.id === id);
    if (!sk) return;
    const pr = sketchPathProblem(sk);
    if (pr) { s.note = { text: t("Sketch {name} gives no path: {why}", { name: sk.name, why: t(pr) }), kind: "warn" }; renderSide(); return; }
    let got: { pts: Pt[]; closed: boolean };
    try { got = sketchPoints(sk, s.skN); } catch (err) { s.note = { text: t("Sketch {name} gives no path: {why}", { name: sk.name, why: t(err instanceof Error ? err.message : String(err)) }), kind: "warn" }; renderSide(); return; }
    const before = copyPath();
    s.path = withSwitches({ pts: got.pts.map(p => [round(p[0]), round(p[1])] as Pt), closed: got.closed });
    s.sel = -1;
    changed(before.pts.length ? before : null, t("{n} points from sketch {name}, in the sketch's own axes.", { n: got.pts.length, name: sk.name }));
  };
  d.addEventListener("change", e => {
    const el = e.target as HTMLInputElement;
    const on = el.dataset.lkon as keyof LimitSet | undefined;
    if (on) { L[on].on = el.checked; limitsChanged(); return; }
    const lk = el.dataset.lkl;
    if (lk) {
      const v = readCoord(el.value);
      if (v == null) s.limBad.add(lk); else { s.limBad.delete(lk); FIELDS[lk].set(v); }
      limitsChanged();
      return;
    }
    if (el.dataset.lk === "skn") {
      const n = Math.round(Number(el.value));
      s.skN = Number.isFinite(n) ? Math.max(MIN_POINTS, Math.min(MAX_POINTS, n)) : SKETCH_POINTS;
      el.value = String(s.skN);
      return;
    }
    if (el.dataset.lk === "mech") {
      s.mech = el.value === "slider" ? "slider" : "four";
      saveMech(s.mech);
      stopPlay();
      s.results = [];
      s.note = null;
      render(false);
      return;
    }
    if (el.dataset.lk === "closed") { s.path.closed = el.checked; changed(); return; }
    if (el.dataset.lk === "timed") {
      s.path.timed = el.checked;
      alignColumns(s.path);
      if (el.checked && s.path.tm!.every(v => v == null)) s.path.tm = evenTiming(s.path.pts.length, s.path.closed);
      changed();
      return;
    }
    if (el.dataset.lk === "oriented") { s.path.oriented = el.checked; alignColumns(s.path); changed(); return; }
    const it = el.dataset.lkt ?? el.dataset.lko;
    if (it != null) {
      const i = Number(it), txt = el.value.trim();
      const v = Number(txt.replace(",", ".").replace(/°$/, ""));
      const blank = !txt;
      if ((!blank && !Number.isFinite(v))) {
        s.bad = t("Point {n}: type an angle in degrees.", { n: i + 1 });
        el.setAttribute("aria-invalid", "true");
        el.setAttribute("aria-describedby", "lk-bad");
        renderSide();
        return;
      }
      el.removeAttribute("aria-invalid");
      s.bad = "";
      alignColumns(s.path);
      (el.dataset.lkt != null ? s.path.tm! : s.path.or!)[i] = blank ? null : round(v);
      s.sel = i;
      changed();
      return;
    }
    if (el.dataset.lk === "preset") {
      if (el.value.startsWith("sk:")) { const id = el.value.slice(3); el.value = ""; fromSketch(id); return; }
      const p = presetPath(el.value);
      el.value = "";
      if (!p) return;
      const before = copyPath();
      s.path = withSwitches(p);
      s.sel = -1;
      changed(before.pts.length ? before : null, t("Points from the shape."));
      return;
    }
    if (el.name === "lk-r") { stopPlay(); s.pick = Number(el.value); s.theta = s.results[s.pick].thetas[0]; s.note = null; render(false); return; }
    const ix = el.dataset.lkx, iy = el.dataset.lky;
    if (ix == null && iy == null) return;
    const i = Number(ix ?? iy), v = readCoord(el.value);
    if (v == null) {
      s.bad = t("Point {n}: type a number.", { n: i + 1 });
      el.setAttribute("aria-invalid", "true");
      el.setAttribute("aria-describedby", "lk-bad");
      renderSide();
      return;
    }
    el.removeAttribute("aria-invalid");
    s.bad = "";
    s.path.pts[i][ix != null ? 0 : 1] = v;
    s.sel = i;
    changed();
  });
  d.addEventListener("input", e => {
    const el = e.target as HTMLInputElement;
    if (el.dataset.lk !== "theta") return;
    stopPlay();
    s.theta = (Number(el.value) * Math.PI) / 180;
    renderSide();
    draw();
  });
  d.addEventListener("focusin", e => {
    const el = e.target as HTMLElement, i = el.dataset.lkx ?? el.dataset.lky ?? el.dataset.lkt ?? el.dataset.lko;
    if (i != null && Number(i) !== s.sel) { s.sel = Number(i); draw(); }
  });

  // ---------- find ----------
  const stopFind = () => {
    worker?.terminate();
    worker = null;
    job++;
    s.running = false;
  };
  const find = () => {
    if (why() || s.running) return;
    stopPlay();
    const lim = limNow();
    s.running = true;
    s.slidRes = s.mech === "slider";
    s.limited = !!lim;
    s.timedRes = !!s.path.timed;
    s.orientRes = !!s.path.oriented;
    s.progress = 0;
    s.results = [];
    s.undo = null;
    s.note = { text: t("Finding linkages…"), kind: "info" };
    render(false);
    worker = new SynthWorker();
    const id = ++job;
    worker.onmessage = (e: MessageEvent<SynthReply>) => {
      const m = e.data;
      if (m.id !== job) return;
      if ("progress" in m) { s.progress = m.progress; q<HTMLProgressElement>("[data-v=lkprog]").value = m.progress; return; }
      stopFind();
      if ("error" in m) { s.note = { text: t("The search failed: {msg}", { msg: m.error }), kind: "error" }; render(false); return; }
      s.results = m.results;
      s.pick = 0;
      const r = m.results[0];
      s.theta = r ? r.thetas[0] : 0;
      const size = pathSize(s.path.pts);
      s.note = !r ? { text: t("No linkage found. Move the points or add some."), kind: "warn" }
        : r.misses.length ? { text: t("No linkage keeps every limit; the nearest are shown. The best one misses: {list}. Loosen the limits or move the points.", { list: missText(r.misses) }), kind: "warn" }
        : (s.timedRes ? r.timeDev : r.pointDev) > 0.05 * size ? { text: s.slidRes
          ? (s.timedRes ? t("No slider-crank meets these points at these crank angles closely; the nearest are shown. Try other crank angles, turn timing off or try a four-bar.") : t("No slider-crank follows these points closely; the nearest are shown. Try a four-bar, or add points where the path turns."))
          : s.timedRes ? t("No four-bar meets these points at these crank angles closely; the nearest are shown. Try other crank angles or turn timing off.") : t("No four-bar follows these points closely; the nearest are shown. Smooth sharp corners or add points where the path turns."), kind: "warn" }
        : s.orientRes && r.angleDev > (5 * Math.PI) / 180 ? { text: s.slidRes ? t("No slider-crank holds these coupler angles closely; the nearest are shown (off by {a}).", { a: degs(r.angleDev) }) : t("No four-bar holds these coupler angles closely; the nearest are shown (off by {a}).", { a: degs(r.angleDev) }), kind: "warn" }
        : { text: m.results.length === 1 ? t("One linkage found.") : t("{n} linkages found.", { n: m.results.length }), kind: "info" };
      render(false);
      q<HTMLInputElement>("input[name=lk-r]")?.focus();
    };
    worker.onerror = () => { if (id !== job) return; stopFind(); s.note = { text: t("The search stopped with an error."), kind: "error" }; render(false); };
    const rad = (v: number | null) => v == null ? null : (v * Math.PI) / 180;
    const timing = s.path.timed ? s.path.tm!.map(v => rad(v) as number) : undefined;
    const orient = s.path.oriented ? s.path.or!.map(rad) : undefined;
    worker.postMessage({ id, pts: s.path.pts, closed: s.path.closed, seed: 1, limits: lim, timing, orient, kind: s.mech } satisfies SynthRequest);
  };

  const play = () => {
    if (s.playing) { stopPlay(); renderSide(); return; }
    s.playing = true;
    let last = performance.now();
    const step = (now: number) => {
      if (!s.playing) return;
      const r = s.results[s.pick];
      s.theta += ((r?.dir ?? 1) * 2 * Math.PI * (now - last)) / 4000;
      last = now;
      renderSide();
      draw();
      anim = requestAnimationFrame(step);
    };
    anim = requestAnimationFrame(step);
    renderSide();
  };

  d.addEventListener("click", e => {
    // A click anywhere on a result row picks it, as a click on its radio does.
    const tr = (e.target as HTMLElement).closest<HTMLElement>("tr[data-lk-r]");
    if (tr && !(e.target as HTMLElement).closest("label, input")) {
      const radio = tr.querySelector<HTMLInputElement>("input[name=lk-r]");
      if (radio && !radio.checked) radio.click();
      return;
    }
    const b = (e.target as HTMLElement).closest<HTMLElement>("button");
    if (!b || !d.contains(b)) return;
    const a = b.dataset.lk;
    if (b.dataset.lkrm != null) {
      const i = Number(b.dataset.lkrm);
      removePoint(s.path, i);
      s.sel = -1;
      changed();
      (d.querySelector<HTMLElement>(`[data-lkrm="${Math.min(i, s.path.pts.length - 1)}"]`) ?? q("[data-lk=add]")).focus();
      return;
    }
    if (a === "close" || a === "cancel") d.close();
    else if (a === "add") {
      const p = s.path.pts, last = p.at(-1);
      const nx: Pt = last ? [round(last[0] + 10), last[1]] : [0, 0];
      p.push(nx);
      s.sel = p.length - 1;
      changed();
      d.querySelector<HTMLInputElement>(`[data-lkx="${s.sel}"]`)?.focus();
    } else if (a === "clear") {
      const before = copyPath();
      s.path.pts = [];
      s.path.tm = [];
      s.path.or = [];
      s.sel = -1;
      changed(before, t("All points removed."));
      q<HTMLButtonElement>("[data-lk=undo]")?.focus();
    } else if (a === "undo" && s.undo) {
      s.path = s.undo;
      s.sel = -1;
      changed(null, t("Points put back."));
      q<HTMLElement>("canvas.lk-canvas").focus();
    } else if (a === "find") find();
    else if (a === "stop") { stopFind(); s.note = { text: t("Stopped."), kind: "info" }; render(false); q<HTMLButtonElement>("[data-lk=find]").focus(); }
    else if (a === "play") play();
    else if (a === "make") {
      const r = s.results[s.pick];
      if (r && host.make(r, s.theta, s.orientRes)) d.close();
    }
  });

  d.addEventListener("close", () => {
    stopFind();
    stopPlay();
    d.remove();
    open = null;
    linkageState.s = null;
    opener?.focus?.();
  });
  open = { close: () => d.close() };
  d.showModal();
  fillLimits();
  if (limitsOf(L)) q<HTMLDetailsElement>("details.lk-lim").open = true;
  render();
  q<HTMLElement>(s.path.pts.length >= MIN_POINTS ? "[data-lk=find]" : "canvas.lk-canvas").focus();
}
