// Check my study (docs/FRS-ai.md AI8, FR-AI-060/061): rules that read a study's set-up before it is solved and its
// results after, each with the step that puts it right. Pure: no model, no page; the texts are English keys.
import type { MatRef } from "../tools/materials";
import type { Study, StudyLoad, StudySupport } from "../sim/types";

export type CheckLevel = "bad" | "warn" | "info" | "ok";
export interface Finding {
  level: CheckLevel;
  /** Stable key, for tests and for the row. */
  key: string;
  /** English text, translated where shown. */
  text: string;
  params?: Record<string, string | number>;
  /** What the fix button does: a Simulation bar command, "surround" (Add surroundings), "solve", or "edit:<item id>". */
  fix?: string;
  /** The fix button's label (English key). */
  fixLabel?: string;
}

export interface StudyResults {
  /** The study changed since it was solved. */
  stale: boolean;
  /** Static. */
  maxVm?: number;
  /** A stress singularity leads the list of peaks. */
  singular?: boolean;
  /** Lowest safety factor against yield (away from singularities), null = no yield strength known. */
  sf?: number | null;
  /** Highest stress away from singularities, MPa. */
  realVm?: number;
  maxU?: number;
  /** Estimated error of the last pass, %. */
  error?: number | null;
  /** Modal. */
  f1?: number | null;
  rigid?: number;
  /** Buckling: the lowest load factor. */
  factor?: number | null;
  /** Thermal. */
  tmax?: number;
  tmin?: number;
}

export interface StudyFacts {
  study: Study;
  asm: boolean;
  /** The study's material (a part), null = none. Assemblies: components bring theirs (not checked). */
  mat: MatRef | null;
  /** Model size (box diagonal), mm. */
  size: number;
  /** Shown names of the study's items by id. */
  names: Record<string, string>;
  solving: boolean;
  /** Results of this study; null = not solved. */
  results: StudyResults | null;
}

/** The safety factor below which a design is called thin, and above which it holds. */
export const SF_THIN = 1.5;
/** Displacement over this share of the model size is large for a linear study. */
export const BIG_MOVE = 0.01;
/** Estimated error above this, %: the result needs more passes. */
export const HIGH_ERROR = 5;
/** A film coefficient outside these, W/(m²·K), is likely a slip of units. */
export const FILM_LOW = 1, FILM_HIGH = 1e5;

/** Load types that need faces (gravity, centrifugal without faces and the whole-study ones do not). */
const LOAD_FACES = new Set(["force", "pressure", "moment", "torque", "bearing", "hydro", "remote", "hflux"]);
/** Support types that hold the part in every direction (with faces). */
const HOLDS = new Set(["fixed", "elastic", "disp"]);
const SHEDS = new Set(["temp", "conv", "rad", "chassis"]);
const ORDER: Record<CheckLevel, number> = { bad: 0, warn: 1, info: 2, ok: 3 };

const num = (n: { v: number } | undefined) => (n ? n.v : NaN);
const round = (v: number, d = 3) => Number(v.toPrecision(d));

function picked(x: StudySupport | StudyLoad): boolean {
  if (x.on === "edges") return (x.edges?.length ?? 0) > 0;
  if (x.on === "points") return (x.points?.length ?? 0) > 0;
  return x.faces.length > 0;
}

const SUPPORT_TYPES = new Set(["fixed", "sliding", "hinge", "dirs", "elastic", "disp", "temp", "conv", "rad", "radx", "chassis", "insul"]);
const isSupport = (x: StudySupport | StudyLoad): x is StudySupport => SUPPORT_TYPES.has(x.type);

/** Whether an item works only with faces (or edges, points) picked. */
function needsPicks(x: StudySupport | StudyLoad, asm: boolean): boolean {
  if (isSupport(x)) return !((x.type === "conv" || x.type === "rad") && x.all);
  if (x.type === "heat") return !x.body || asm;
  return LOAD_FACES.has(x.type);
}

/** Reads the study before and after it is solved; the worst findings first. Flow studies have their own checks. */
export function checkStudy(f: StudyFacts): Finding[] {
  const st = f.study, out: Finding[] = [];
  if (st.kind === "flow") return out;
  const off = new Set(st.suppressed ?? []);
  const sups = st.supports.filter(s => !off.has(s.id)), loads = st.loads.filter(l => !off.has(l.id));
  const thermal = st.kind === "thermal", m = f.mat;
  const name = (id: string) => f.names[id] ?? id;

  // ---- material
  if (!f.asm) {
    if (!m) out.push({ level: "bad", key: "mat", text: "No material: the solve needs one", fix: "mat", fixLabel: "Pick a material" });
    else if (thermal && !(m.k! > 0)) out.push({ level: "bad", key: "matk", text: "{name} has no thermal conductivity", params: { name: m.name }, fix: "mat", fixLabel: "Pick a material" });
    else if (!thermal && !(m.E! > 0 && m.nu != null)) out.push({ level: "bad", key: "matE", text: "{name} has no stiffness (E and Poisson's ratio)", params: { name: m.name }, fix: "mat", fixLabel: "Pick a material" });
    else if ((st.kind === "static" || st.kind === "buckling") && !(m.sy! > 0)) out.push({ level: "warn", key: "noyield", text: "{name} has no yield strength: no safety factor can be given", params: { name: m.name }, fix: "mat", fixLabel: "Pick a material" });
  }

  // ---- items with nothing picked
  for (const x of [...sups, ...loads]) {
    if (needsPicks(x, f.asm) && !picked(x)) out.push({ level: "bad", key: `pick:${x.id}`, text: "{name} has nothing picked", params: { name: name(x.id) }, fix: `edit:${x.id}`, fixLabel: "Pick faces" });
    if (x.type === "radx" && !(x as StudySupport).faces2?.length && x.faces.length) out.push({ level: "bad", key: `pick2:${x.id}`, text: "{name} has no second set of faces", params: { name: name(x.id) }, fix: `edit:${x.id}`, fixLabel: "Pick faces" });
  }

  if (thermal) {
    const temps = sups.filter(s => s.type === "temp").length;
    if (!loads.length && temps < 2) out.push({ level: "bad", key: "heat", text: "No heat source: nothing warms the part", fix: "heat", fixLabel: "Add heat power" });
    if (!sups.some(s => SHEDS.has(s.type))) out.push({ level: "bad", key: "out", text: "The heat has no way out", fix: "surround", fixLabel: "Add surroundings" });
    for (const s of sups) if (s.type === "conv" && !s.natural && !s.forced && !s.flow && s.rth == null && s.h != null && (s.h < FILM_LOW || s.h > FILM_HIGH))
      out.push({ level: "warn", key: `film:${s.id}`, text: "{name}: a film coefficient of {h} W/(m²·K) is outside {lo} to {hi}. Check the units", params: { name: name(s.id), h: round(s.h), lo: FILM_LOW, hi: FILM_HIGH }, fix: `edit:${s.id}`, fixLabel: "Edit" });
  } else {
    // ---- supports
    if (st.kind !== "modal") {
      if (!sups.length && !st.settings.relief) out.push({ level: "bad", key: "support", text: "Nothing holds the part: add a support", fix: "fixed", fixLabel: "Add a fixed support" });
      else if (sups.length && !st.settings.relief && !sups.some(s => HOLDS.has(s.type) || (s.type === "dirs" && s.dirs?.every(Boolean))) && sups.every(s => !isThermalSup(s)))
        out.push({ level: "warn", key: "sliding", text: "Only sliding, hinge or partial supports: the part may still move. If the solve says it is free, add a fixed support" });
    } else if (!sups.length) out.push({ level: "info", key: "freemodes", text: "No supports: the first six modes are rigid-body modes at 0 Hz" });
    // ---- loads
    if (st.kind !== "modal" && !loads.length && !sups.some(s => s.type === "disp")) out.push({ level: "bad", key: "load", text: "No load: nothing pushes the part", fix: "force", fixLabel: "Add a force" });
    for (const l of loads) {
      if ((l.type === "gravity" || l.type === "centrifugal") && m && !(m.density > 0)) out.push({ level: "bad", key: `dens:${l.id}`, text: "{name} needs a density: {mat} has none", params: { name: name(l.id), mat: m.name }, fix: "mat", fixLabel: "Pick a material" });
      if (l.type === "pressure" && m?.sy && Math.abs(num(l.value)) > m.sy) out.push({ level: "warn", key: `bigp:${l.id}`, text: "{name}: {p} MPa is more than the yield strength ({sy} MPa). Pressures are in MPa: 1 bar = 0.1 MPa", params: { name: name(l.id), p: round(num(l.value)), sy: round(m.sy) }, fix: `edit:${l.id}`, fixLabel: "Edit" });
    }
    for (const x of [...sups, ...loads]) if (x.on === "edges" || x.on === "points")
      out.push({ level: "warn", key: `sing:${x.id}`, text: x.on === "edges" ? "{name} is on edges: the stress there grows without end as the solve refines. Read the stress a little away from them" : "{name} is on points: the stress there grows without end as the solve refines. Read the stress a little away from them", params: { name: name(x.id) } });
  }
  if (off.size) out.push({ level: "info", key: "off", text: "{n} item left out of the solve|{n} items left out of the solve", params: { n: off.size } });

  // ---- results
  const r = f.results, blocking = out.some(x => x.level === "bad");
  if (f.solving) out.push({ level: "info", key: "solving", text: "Solving…" });
  else if (!r) out.push({ level: "info", key: "unsolved", text: blocking ? "Not solved yet: put the problems above right first" : "Not solved yet", ...(blocking ? {} : { fix: "solve", fixLabel: "Solve" }) });
  else if (r.stale) out.push({ level: "warn", key: "stale", text: "The study changed since it was solved: these results are out of date", ...(blocking ? {} : { fix: "solve", fixLabel: "Solve again" }) });
  if (r && !f.solving) out.push(...readResults(st.kind, r, f.size));
  return out.sort((a, b) => ORDER[a.level] - ORDER[b.level]);
}

const isThermalSup = (s: StudySupport) => SHEDS.has(s.type) || s.type === "radx" || s.type === "insul";

/** What the results say, in a sentence or two each (FR-AI-061). */
export function readResults(kind: Study["kind"], r: StudyResults, size: number): Finding[] {
  const out: Finding[] = [];
  if (kind === "static") {
    const sf = r.sf;
    if (sf == null) out.push({ level: "info", key: "nosf", text: "Highest stress {vm} MPa. With no yield strength there is no verdict", params: { vm: round(r.realVm ?? r.maxVm ?? 0) } });
    else if (sf < 1) out.push({ level: "bad", key: "fails", text: "Fails: the stress passes the yield strength (safety factor {sf})", params: { sf: round(sf) } });
    else if (sf < SF_THIN) out.push({ level: "warn", key: "thin", text: "Thin margin: safety factor {sf}, under {lim}", params: { sf: round(sf), lim: SF_THIN } });
    else out.push({ level: "ok", key: "holds", text: "Holds: safety factor {sf}", params: { sf: round(sf) } });
    if (r.singular) out.push({ level: "warn", key: "singular", text: "The highest stress is at a sharp corner or an edge load and grows as the solve refines. The verdict uses the highest stress away from it ({vm} MPa)", params: { vm: round(r.realVm ?? 0) } });
    if (r.maxU != null && size > 0 && r.maxU > BIG_MOVE * size) out.push({ level: "warn", key: "bigmove", text: "It moves {u} mm, {p} % of its size: a linear study reads large moves roughly", params: { u: round(r.maxU), p: round((100 * r.maxU) / size, 2) } });
    if (r.error != null && r.error > HIGH_ERROR) out.push({ level: "warn", key: "error", text: "Estimated error {e} %: give the solve more passes in Accuracy", params: { e: round(r.error, 2) } });
  } else if (kind === "modal") {
    if (r.f1 != null) out.push({ level: "ok", key: "f1", text: "Lowest natural frequency {hz} Hz", params: { hz: round(r.f1) } });
    if (r.rigid) out.push({ level: "info", key: "rigid", text: "{n} rigid-body mode at 0 Hz: the part is not held that way|{n} rigid-body modes at 0 Hz: the part is not held that way", params: { n: r.rigid } });
  } else if (kind === "buckling" && r.factor != null) {
    if (r.factor < 1) out.push({ level: "bad", key: "buckles", text: "Buckles under these loads: load factor {f}", params: { f: round(r.factor) } });
    else out.push({ level: r.factor < SF_THIN ? "warn" : "ok", key: "nobuckle", text: "Buckles at {f} times these loads", params: { f: round(r.factor) } });
  } else if (kind === "thermal" && r.tmax != null) {
    out.push({ level: "ok", key: "temps", text: "Hottest {max} °C, coolest {min} °C", params: { max: round(r.tmax), min: round(r.tmin ?? r.tmax) } });
  }
  return out;
}

/** The instruction that goes with Set up from words (FR-AI-062): a study by macro, never solved. */
export const SETUP_NOTE = `

The request is to set up an analysis study on the open part. Use \`const s = part.newStudy(kind, name)\` (kind "static", "modal", "thermal" or "buckling") and the study's methods (s.fixed, s.sliding, s.force, s.pressure, s.gravity, s.temperature, s.convection, s.radiation, s.heat, s.set). Find faces with \`await part.faces()\` and pick them by their kind, normal, position or owner feature. Values: N, MPa, mm/s², °C, W, W/(m²·K). Set a material with \`part.material = "…"\` only if the part has none and the words name one. Do not change the geometry. The study is solved later by the user: there is no way to solve it from the script.`;
