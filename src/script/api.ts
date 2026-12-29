// Scripting API over the part document (FRS-scripting section 4). Pure: no DOM, no kernel. A script
// changes a working copy through builders that write the same JSON the commands write; the copy
// replaces the document only when the script ends without an error (one undo step).
// Plain numbers are millimetres and degrees; a string may carry a unit ("2 in", "30 deg") or name
// global variables ("W / 2"), and then stays an expression in the document.
import { uid, nextName, FEATURE_TYPES, setSuppressed, dependants, newPart, orderProblem, moved } from "../model/doc";
import { activate, addConfig, removeConfig, configTable, applyConfigTable } from "../model/configs";
import { LIBRARY, toRef, userMaterials, searchMaterials, type Material } from "../tools/materials";
import { evaluate, type Quantity } from "../model/expr";
import { evalVars, refreshExprs, validVarName } from "../model/params";
import { nextDimName } from "../sketch/define";
import { solve, measureDim, ORIGIN } from "../sketch/solver";
import type { AsmDoc, Component, CompPattern, Mate, MateRef, MateType, Tf } from "../asm/types";
import { compose, fromPose, invert, poseAngles } from "../asm/math";
import { mateName } from "../asm/mateName";
import { ASM_HOME } from "../asm/planes";
import type { Feature, FeatureType, GlobalVar, Num, PartDoc, PlaneRef, SketchFeature, SkDim, SkEnt, SkRel, V3, EdgeRef, FaceRef, HoleFeature, LineRef, SweepPath } from "../model/types";
import { applyHoleSize } from "../model/advHole";
import { holeSize, majorOf } from "../model/holes";
import { isSheetBase } from "../sheetmetal/types";
import type { AsmBuilt, AsmBuildInfo } from "./asmBuild";
export type { AsmBuildInfo } from "./asmBuild";
import { studyBriefs, type StudyBrief, type StudyResult } from "./simTypes";
export type { StudyBrief, StudyResult } from "./simTypes";
import { newStudy as newSimStudy, nextId, itemName, GRAVITY, MAX_BUCKLES, MAX_MODES, type Study, type StudySupport, type StudyLoad, type SupportType, type LoadType } from "../sim/types";
import { typedValue, storeFactor } from "../sim/values";
import { EXPORT_FORMATS, EXPORT_QUALITY, TEXT_FILES, exportFileName, type AskRequest, type ExportRequest } from "./ask";

export const API_VERSION = 1;
const DEG = Math.PI / 180;

/** What `part.build()` gives (FR-SC-030): mm, mm², mm³, kg. */
export interface BuildInfo {
  ok: boolean;
  errors: { feature: string; message: string }[];
  volume: number; area: number; mass: number | null;
  com: V3 | null;
  box: { min: V3; max: V3 } | null;
  bodies: number;
  faces: BuildFace[];
  edges: { faces: [string, string]; kind: string; length: number; radius?: number }[];
  /** Mass moments of inertia in kg·mm² (FR-SC-103), null without a material or a closed body. */
  inertia: Inertia | null;
}

/** A face of a build (FR-SC-112): kind plane | cylinder | cone | sphere | torus | other, the feature that made it; `point` = a flat face's centre of area, the middle of a round face's axis, a sphere's centre. */
export interface BuildFace { name: string; kind: string; feature: string | null; area: number; point: V3; normal?: V3; axis?: V3; radius?: number }

/** Inertia at the centre of mass along the part axes, and the principal moments (ascending) with their axes. */
export interface Inertia {
  atCom: { xx: number; yy: number; zz: number; xy: number; yz: number; zx: number };
  principal: V3;
  axes: [V3, V3, V3];
}

/** Builds a working copy in the geometry kernel; asks the person running the macro (SC9a); makes files. */
export interface ScriptHost {
  build(doc: PartDoc): Promise<BuildInfo>;
  /** A question while the run goes on (FR-SC-142): the answer, or null when the person cancels. */
  ask?(q: AskRequest): Promise<unknown>;
  /** Makes a file the run exports (FR-SC-140); the page saves it once the run ended well. */
  exportFile?(r: ExportRequest): Promise<{ name: string; size: number }>;
  /** Solves and weighs an assembly, and checks interference when asked (FR-SC-170..172). */
  buildAsm?(doc: AsmDoc, o: { interference: boolean; touch: boolean }): Promise<AsmBuilt>;
  /** Reads the open vault (FR-SC-181/182). */
  vault?(r: VaultOp): Promise<unknown>;
  /** Solves a study of the part (FR-SC-192): the page builds the part and runs the solver. */
  solve?(doc: PartDoc, study: string): Promise<StudyResult>;
}
/** Study kinds a macro can make and solve. */
export const SCRIPT_STUDIES = ["static", "modal", "buckling", "thermal"];
/** A study support or load as a macro sees it. */
export interface ItemHandle { name: string; type: string }
/** A study of the part (FR-SC-190/191). */
export interface StudyHandle {
  readonly name: string;
  readonly kind: "static" | "modal" | "buckling" | "thermal" | "flow";
  fixed(faces: FaceIn | FaceIn[]): ItemHandle;
  sliding(faces: FaceIn | FaceIn[]): ItemHandle;
  force(faces: FaceIn | FaceIn[], value: number | string | [number, number, number]): ItemHandle;
  pressure(faces: FaceIn | FaceIn[], value: number | string): ItemHandle;
  gravity(dir?: [number, number, number], g?: number): ItemHandle;
  temperature(faces: FaceIn | FaceIn[], t: number): ItemHandle;
  convection(faces: FaceIn | FaceIn[] | "all", h: number, ambient?: number): ItemHandle;
  radiation(faces: FaceIn | FaceIn[] | "all", emissivity?: number): ItemHandle;
  heat(faces: FaceIn | FaceIn[] | "body", watts: number | string): ItemHandle;
  set(o: { passes?: number; modes?: number; ambient?: number; accuracy?: number }): void;
  items(): ItemHandle[];
  remove(name: string | ItemHandle): void;
}
/** What `part.export` and `asm.export` give: the file name and its size in bytes. */
export interface Exported { name: string; size: number }
/** What `mc.ask.file` gives: the file name and its text. */
export interface TextFile { name: string; text: string }

import type { VaultFileInfo, VaultIntro, VaultOp, VaultSearch, VaultTree, VaultVersion } from "./vaultApi";
export type { VaultFileInfo, VaultIntro } from "./vaultApi";
/** Check out and check in of the open vault document, done by the page after the run (FR-SC-183/184). */
export interface VaultActs { checkOut?: boolean; checkIn?: { comment: string; keep: boolean } }
import { drawingHandle, DEFAULT_LABELS, type DrawOp, type DrawingInfo, type DrawState } from "./drawingApi";
export type { DrawOp, DrawingInfo } from "./drawingApi";

/** A script error the console shows as is (no stack). */
export class ScriptError extends Error { constructor(msg: string) { super(msg); this.name = "ScriptError"; } }

/** The part document a part handle works on, and its last build. */
interface Box { doc: PartDoc | null; lastBuild: { key: string; info: BuildInfo } | null }

/** Sheet sizes a macro may ask for (no custom size). */
export const SHEET_SIZES = ["A4", "A3", "A2", "A1", "A0", "ANSI A", "ANSI B", "ANSI C", "ANSI D", "ANSI E"] as const;
/** A drawing a macro asks the page to make after the run (FR-SC-086). */
export interface DrawingRequest {
  of: "part" | "asm";
  size: (typeof SHEET_SIZES)[number];
  format: "iso" | "ansi" | "gost";
  projection: "first" | "third";
  /** "standard" = front, top and side lined up, at a scale that fits; "none" = an empty sheet. */
  views: "standard" | "none";
  name?: string; title?: string; number?: string; material?: string; author?: string;
  exports: { kind: "pdf" | "dxf"; name?: string }[];
  /** What to do on it after the views (FR-SC-150..158), in order. */
  ops: DrawOp[];
  /** The steps are for the drawing open on screen (`mc.activeDrawing`), not a new one. */
  open?: boolean;
}

/** Mate types a script may add with `asm.mate` (FR-SC-083). */
export const SCRIPT_MATES: readonly MateType[] = ["coincident", "parallel", "perpendicular", "tangent", "concentric", "distance", "angle", "lock"];

/** A value that sets a face's size or place (FR-SC-111): pass `name` to `part.setDim`. */
export interface Driver { name: string; value: number; unit: "mm" | "deg"; expr?: string }
/** Which faces `part.faces()` gives (FR-SC-113); every given field must fit. */
export interface FaceFilter {
  kind?: string | string[];
  /** Outward normal of a flat face, within `tol` degrees. */
  normal?: V3;
  /** Axis of a round face, either way, within `tol` degrees. */
  axis?: V3;
  radius?: number;
  feature?: string | FeatureHandle;
  /** Angle tolerance in degrees (default 1). */
  tol?: number;
}
/** What `part.measure` gives (FR-SC-114): mm and degrees; null where it does not apply. */
export interface Measured { distance: number | null; angle: number | null }

const r9 = (v: number) => +v.toPrecision(12);
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const crs = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const unitV = (a: V3, what: string): V3 => {
  if (!Array.isArray(a) || a.length !== 3 || a.some(x => typeof x !== "number" || !Number.isFinite(x))) throw new ScriptError(`${what} must be [x, y, z]`);
  const l = len(a);
  if (l < 1e-12) throw new ScriptError(`${what} must not be [0, 0, 0]`);
  return [a[0] / l, a[1] / l, a[2] / l];
};
/** Angle between two unit directions, degrees 0..180. */
const angleOf = (a: V3, b: V3) => Math.atan2(len(crs(a, b)), dot(a, b)) / DEG;

export function pickFaces(faces: BuildFace[], q: FaceFilter): BuildFace[] {
  if (!q || typeof q !== "object") throw new ScriptError("faces() takes a filter object, like { kind: \"plane\" }");
  for (const k of Object.keys(q)) if (!["kind", "normal", "axis", "radius", "feature", "tol"].includes(k)) throw new ScriptError(`faces(): unknown filter "${k}" (kind, normal, axis, radius, feature, tol)`);
  const tol = q.tol ?? 1;
  const kinds = q.kind == null ? null : Array.isArray(q.kind) ? q.kind : [q.kind];
  const n = q.normal ? unitV(q.normal, "normal") : null, ax = q.axis ? unitV(q.axis, "axis") : null;
  const feat = q.feature == null ? null : typeof q.feature === "string" ? q.feature : q.feature.name;
  return faces.filter(f => {
    if (kinds && !kinds.includes(f.kind)) return false;
    if (n && (!f.normal || f.kind !== "plane" || angleOf(unitV(f.normal, "normal"), n) > tol)) return false;
    if (ax) { if (!f.axis) return false; const a = angleOf(unitV(f.axis, "axis"), ax); if (Math.min(a, 180 - a) > tol) return false; }
    if (q.radius != null && (f.radius == null || Math.abs(f.radius - q.radius) > 1e-6 * Math.max(1, q.radius))) return false;
    if (feat != null && f.feature !== feat) return false;
    return true;
  });
}

type Geo = { k: "point"; p: V3 } | { k: "plane"; p: V3; n: V3 } | { k: "axis"; p: V3; d: V3 };

function geoOf(b: BuildInfo, r: FaceHandle | string | V3): Geo {
  if (Array.isArray(r)) { if (r.length !== 3 || r.some(x => typeof x !== "number" || !Number.isFinite(x))) throw new ScriptError("A point must be [x, y, z]"); return { k: "point", p: r as V3 }; }
  const name = typeof r === "string" ? r : r && typeof r === "object" && typeof (r as FaceHandle).face === "string" ? (r as FaceHandle).face : null;
  if (name == null) throw new ScriptError("measure() takes faces ({ face }), face names or points [x, y, z]");
  const f = b.faces.find(g => g.name === name);
  if (!f) throw new ScriptError(`There is no face "${name}" in the built part`);
  if (f.kind === "plane" && f.normal) return { k: "plane", p: f.point, n: unitV(f.normal, "normal") };
  if ((f.kind === "cylinder" || f.kind === "cone") && f.axis) return { k: "axis", p: f.point, d: unitV(f.axis, "axis") };
  if (f.kind === "sphere") return { k: "point", p: f.point };
  throw new ScriptError(`measure(): ${name} is a ${f.kind} face; it measures flat faces, round faces (by their axis), spheres (by their centre) and points`);
}

const PAR = 1e-9;
/** Distance and angle between flat faces, axes and points. */
export function measureBetween(a: Geo, b: Geo): Measured {
  if (a.k === "point" && b.k !== "point") return measureBetween(b, a);
  if (a.k === "axis" && b.k === "plane") return measureBetween(b, a);
  const out = (d: number | null, g: number | null): Measured => ({ distance: d == null ? null : r9(d), angle: g == null ? null : r9(g) });
  if (a.k === "point" && b.k === "point") return out(len(sub(a.p, b.p)), null);
  if (a.k === "plane" && b.k === "point") return out(Math.abs(dot(a.n, sub(b.p, a.p))), null);
  if (a.k === "axis" && b.k === "point") return out(len(crs(a.d, sub(b.p, a.p))), null);
  if (a.k === "plane" && b.k === "plane") {
    const g = angleOf(a.n, b.n), s = len(crs(a.n, b.n));
    return out(s < PAR ? Math.abs(dot(a.n, sub(b.p, a.p))) : null, g);
  }
  if (a.k === "plane" && b.k === "axis") {
    const c = Math.abs(dot(a.n, b.d));
    return out(c < PAR ? Math.abs(dot(a.n, sub(b.p, a.p))) : null, 90 - Math.acos(Math.min(1, c)) / DEG);
  }
  if (a.k === "axis" && b.k === "axis") {
    const g = angleOf(a.d, b.d), c = crs(a.d, b.d), s = len(c), w = sub(b.p, a.p);
    return out(s < PAR ? len(crs(a.d, w)) : Math.abs(dot(c, w)) / s, Math.min(g, 180 - g));
  }
  return out(null, null);
}

/** Plain JSON copy. */
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

type NumIn = number | string;
type Plane = "XY" | "XZ" | "YZ" | FaceHandle | FeatureHandle;
interface FaceHandle { face: string }
type FaceIn = FaceHandle | FaceRef | string;
type FeatIn = FeatureHandle | string;
type LineIn = "X" | "Y" | "Z" | EdgeRef | FaceHandle | FeatureHandle | string;
interface HoleOpts { kind?: "simple" | "clear" | "tapped" | "cbore" | "csink"; size?: string; fit?: "close" | "normal" | "loose"; diameter?: NumIn; depth?: NumIn; end?: "blind" | "through" | "next"; flat?: boolean; flip?: boolean; name?: string }
interface PatternOpts { dir: LineIn; count: number; spacing?: NumIn; flip?: boolean; dir2?: LineIn; count2?: number; spacing2?: NumIn; flip2?: boolean; skip?: string[]; name?: string }
interface CircularOpts { axis: LineIn; count: number; angle?: NumIn; equal?: boolean; flip?: boolean; skip?: string[]; name?: string }
interface HelixOpts { pitch?: NumIn; revs?: NumIn; height?: NumIn; taper?: NumIn; start?: NumIn; clockwise?: boolean; reverse?: boolean; name?: string }
interface ThreadOpts { size?: string; diameter?: NumIn; pitch?: NumIn; length?: NumIn; internal?: boolean; modelled?: boolean; chamfer?: NumIn; name?: string }
export interface FeatureHandle { id: string; name: string; type: string }

/** Faces and edges picked in the view when a run started (FR-SC-064), by name. */
export interface Selection { faces: string[]; edges: [string, string][]; marks?: import("../ai/visual/marks").Mark[] }

export interface McOptions {
  version: string;
  log(kind: "log" | "warn" | "error", text: string): void;
  selection?: Selection;
  /** Values of a plugin command's parameters (FR-SC-073). */
  params?: Record<string, number | string | boolean>;
  /** The user's own materials (FR-SC-101): the sandbox cannot read them itself. */
  materials?: Material[];
  /** The event that started the run (FR-SC-144), absent when it was started by hand. */
  event?: import("./events").EventInfo;
  /** The page's view labels and the open drawing (FR-SC-150). */
  drawing?: DrawingInfo;
  /** The open vault (SC12c), absent when none is open. */
  vault?: VaultIntro;
}

/** Text of a property value: strings and numbers only. */
const propText = (v: unknown, what: string) => {
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  if (typeof v !== "string") throw new ScriptError(`${what} must be a text`);
  return v;
};
/** Edits (insert, delete, replace, swap two neighbours) between two texts. */
function editDistance(a: string, b: string): number {
  let prev: number[] = [], row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], prev[j - 2] + 1);
    }
    prev = row; row = next;
  }
  return row[b.length];
}
const PROP_KEYS = ["title", "partNumber", "description", "revision", "author"] as const;

/**
 * Makes the `mc` object of one run. `start` is the open part (copied) or null. `finish()` gives the
 * working copy after the script ended, or null when there is no part.
 */
export function makeMc(start: PartDoc | AsmDoc | null, host: ScriptHost, o: McOptions) {
  /** The part a run works on: the open one, or one made by `mc.newPart`. */
  const main: Box = { doc: start && start.kind !== "assembly" ? copy(start) : null, lastBuild: null };
  let isNew = false;
  /** The assembly a run works on (FR-SC-080): the open one, or one made by `mc.newAsm`. */
  let asmDoc: AsmDoc | null = start && start.kind === "assembly" ? copy(start) : null;
  let asmNew = false;
  /** Ids a recording names that were taken here: old → new, so the lines after it follow (FR-SC-063). */
  const idMap = new Map<string, string>();
  const remap = <T>(v: T): T => {
    if (!idMap.size) return v;
    const one = (x: string) => {
      const i = x.indexOf(":"), head = i < 0 ? x : x.slice(0, i);
      const to = idMap.get(head);
      return to ? to + (i < 0 ? "" : x.slice(i)) : x;
    };
    const walk = (x: unknown): unknown => typeof x === "string" ? one(x) : Array.isArray(x) ? x.map(walk)
      : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, y]) => [k, walk(y)])) : x;
    return walk(v) as T;
  };

  // ---------- questions and files (FR-SC-140..142, SC9a) ----------
  const askHost = async (q: AskRequest): Promise<unknown> => {
    if (!host.ask) throw new ScriptError("This run cannot ask questions");
    const a = await host.ask(q);
    if (a === null || a === undefined) throw new ScriptError("Cancelled");
    return a;
  };
  const promptOf = (p: unknown, fallback?: string): string => {
    const s = p == null && fallback ? fallback : p;
    if (typeof s !== "string" || !s.trim()) throw new ScriptError("A question needs its text, like \"Plate width?\"");
    if (s.length > 300) throw new ScriptError("A question is at most 300 characters");
    return s.trim();
  };
  const optsOf = <T extends object>(x: unknown, keys: string[], what: string): Partial<T> => {
    if (x == null) return {};
    if (typeof x !== "object" || Array.isArray(x)) throw new ScriptError(`${what}: options are an object, like { ${keys[0]}: … }`);
    for (const k of Object.keys(x)) if (!keys.includes(k)) throw new ScriptError(`${what}: unknown option "${k}" (${keys.join(", ")})`);
    return x as Partial<T>;
  };
  /** File names exported in this run, lower case. */
  const exported = new Set<string>();
  const exportOf = async (of: "part" | "asm", doc: PartDoc | AsmDoc, format: unknown, o0: unknown): Promise<Exported> => {
    const what = of === "asm" ? "asm.export()" : "part.export()";
    const fmt = typeof format === "string" ? format.toLowerCase() : format;
    if (typeof fmt !== "string" || !(EXPORT_FORMATS as readonly string[]).includes(fmt)) throw new ScriptError(`${what}: format "${String(format)}": use ${of === "asm" ? "\"step\", \"stl\" or \"3mf\"" : "\"step\", \"stl\", \"3mf\" or \"dxf\""}`);
    if (fmt === "dxf" && of === "asm") throw new ScriptError("asm.export(): \"dxf\" is the flat pattern of a sheet metal part; an assembly exports \"step\", \"stl\" or \"3mf\"");
    if (fmt === "dxf" && !(doc as PartDoc).features.some(isSheetBase)) throw new ScriptError(`part.export(): ${doc.name} is not sheet metal; "dxf" saves a flat pattern`);
    const o = optsOf<{ name: string; quality: string }>(o0, ["name", "quality"], what);
    const quality = o.quality ?? "fine";
    if (!(EXPORT_QUALITY as readonly string[]).includes(quality)) throw new ScriptError(`${what}: quality "${String(quality)}": use "coarse", "fine" or "xfine"`);
    let name: string;
    try { name = exportFileName(o.name, doc.name, fmt); } catch (e) { throw new ScriptError(`${what}: ${(e as Error).message}`); }
    if (exported.has(name.toLowerCase())) throw new ScriptError(`${what}: this run saves ${name} already; give the file another name`);
    if (!host.exportFile) throw new ScriptError("Files cannot be saved here");
    exported.add(name.toLowerCase());
    if (of === "part") refreshExprs(doc as PartDoc, "mm");
    return host.exportFile({ of, doc: copy(doc), format: fmt as ExportRequest["format"], name, quality: quality as ExportRequest["quality"] });
  };

  /** The part API over one part document (FR-SC-010..030); assemblies give one per embedded part (FR-SC-081). */
  const partScope = (box: Box) => {
    const D = () => { if (!box.doc) throw new ScriptError(asmDoc ? "An assembly is open: make parts with mc.asm.newPart()" : "No part is open: call mc.newPart() first."); return box.doc; };
    const unit = () => "mm";
    const vals = () => evalVars(D(), unit()).values;

    /** A number for the document: plain = mm or degrees (angles), a string = an expression kept as typed. */
    const num = (x: NumIn, q: Quantity = "length", what = "value"): Num => {
      if (typeof x === "number") {
        if (!Number.isFinite(x)) throw new ScriptError(`${what} is not a number`);
        return { v: q === "angle" ? x * DEG : x };
      }
      if (typeof x !== "string") throw new ScriptError(`${what} must be a number or a text like "20 mm"`);
      let v: number;
      try { v = evaluate(x, q, q === "angle" ? "deg" : unit(), vals()); }
      catch (e) { throw new ScriptError(`${what} "${x}": ${(e as Error).message}`); }
      return /^\s*-?\d+(\.\d+)?\s*$/.test(x) ? { v } : { v, expr: x.trim() };
    };
    const value = (x: NumIn, q: Quantity = "length", what = "value") => num(x, q, what).v;

    const findF = (key: string | FeatureHandle): Feature => {
      const k = typeof key === "string" ? key : key?.id;
      const f = D().features.find(g => g.id === k || g.name === k);
      if (!f) throw new ScriptError(`There is no feature "${typeof key === "string" ? key : key?.name}"`);
      return f;
    };

    const planeOf = (p: Plane): PlaneRef => {
      if (p === "XY" || p === "XZ" || p === "YZ") return { std: p };
      if (p && typeof p === "object" && "face" in p && typeof p.face === "string") return { face: { name: p.face }, ax: 1 };
      if (p && typeof p === "object" && "id" in p) {
        const f = findF(p as FeatureHandle);
        if (f.type !== "plane") throw new ScriptError(`${f.name} is not a plane`);
        return { plane: f.id };
      }
      throw new ScriptError(`A sketch plane is "XY", "XZ", "YZ", a face (feature.face("top")) or a plane feature`);
    };

    const add = <F extends Feature>(f: Omit<F, "id" | "name"> & { name?: string; id?: string }, cut = false, before?: string | FeatureHandle): F => {
      const d = D();
      // A given id is kept while it is free (recordings name faces by their features' ids), else a new one is mapped to it.
      const free = (k: unknown) => typeof k === "string" && /^[\w-]+$/.test(k) && !d.features.some(g => g.id === k);
      const id = free(f.id) ? f.id! : uid("f");
      if (f.id && id !== f.id) idMap.set(f.id, id);
      const name = f.name && !d.features.some(g => g.name === f.name) ? f.name : nextName(d, f.type as FeatureType, cut);
      const g = { ...f, id, name } as unknown as F;
      if (before != null) {
        const at = d.features.indexOf(findF(before));
        d.features.splice(at, 0, g);
        if (d.rollback != null && at < d.rollback) d.rollback++;
      } else if (d.rollback != null) { d.features.splice(d.rollback, 0, g); d.rollback++; } // before a rolled-back bar, like the commands
      else d.features.push(g);
      return g;
    };

    // ---------- handles ----------

    const sketchOf = (s: unknown): SketchFeature => {
      const f = findF(s as FeatureHandle);
      if (f.type !== "sketch") throw new ScriptError(`${f.name} is not a sketch`);
      return f;
    };
    /** Profile curves of a sketch (not construction, not points). */
    const curves = (sk: SketchFeature) => sk.ents.filter(e => e.t !== "point" && !e.cons);

    const featureHandle = (f: Feature) => {
      const h = {
        id: f.id, name: f.name, type: f.type,
        /** A face the feature made: "top" (far end), "bottom" (start), or the side of a sketch entity. */
        face(which: string | { id: string } = "top"): FaceHandle {
          const k = typeof which === "string" ? which : which?.id;
          if (k === "top" || k === "end") return { face: `${f.id}:end` };
          if (k === "bottom" || k === "start") return { face: `${f.id}:start` };
          if (f.type === "extrude" || f.type === "revolve") {
            const sk = sketchOf(f.sketch);
            if (sk.ents.some(e => e.id === k && e.t !== "point")) return { face: `${f.id}:side:${k}` };
          }
          throw new ScriptError(`${f.name} has no face "${k}": use "top", "bottom" or a sketch entity`);
        },
        /** Edges: "sides" = between neighbouring side faces, "top"/"bottom" = round the end faces. */
        edges(which: "sides" | "top" | "bottom" = "sides"): EdgeRef[] {
          if (f.type !== "extrude") throw new ScriptError(`edges() works on extrudes and cuts; use part.edge(faceA, faceB) for ${f.name}`);
          const sk = sketchOf(f.sketch);
          const cs = curves(sk);
          if (which === "top" || which === "bottom") {
            const cap = `${f.id}:${which === "top" ? "end" : "start"}`;
            return cs.map(c => ({ faces: [cap, `${f.id}:side:${c.id}`] as [string, string] }));
          }
          if (which !== "sides") throw new ScriptError(`edges("${which}"): use "sides", "top" or "bottom"`);
          // Lines that share an end point meet along a side edge (round joins are tangent: no edge to round).
          const lines = cs.filter((c): c is SkEnt & { t: "line" } => c.t === "line");
          const out: EdgeRef[] = [];
          for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
            const a = lines[i], b = lines[j];
            if (a.a === b.a || a.a === b.b || a.b === b.a || a.b === b.b) out.push({ faces: [`${f.id}:side:${a.id}`, `${f.id}:side:${b.id}`] });
          }
          return out;
        },
        toString() { return f.name; },
      };
      return h;
    };
    type Handle = ReturnType<typeof featureHandle>;

    /** Per sketch: adds a point tied to the origin (hole positions typed with variables use it). */
    const pinners = new WeakMap<SketchFeature, (x: NumIn, y: NumIn) => string>();
    const sketchHandle = (sk: SketchFeature) => {
      let n = sk.ents.length;
      const id = (p: string) => { let k: string; do k = `${p}${++n}`; while (sk.ents.some(e => e.id === k)); return k; };
      const pt = (x: NumIn, y: NumIn): string => {
        const k = id("p");
        sk.ents.push({ id: k, t: "point", x: value(x, "length", "x"), y: value(y, "length", "y") });
        return k;
      };
      const ent = (e: SkEnt) => { sk.ents.push(e); return e.id; };
      const rel = (t: SkRel["t"], e: string[]) => { sk.rels.push({ id: id("r"), t, e }); };
      const expr = (x: NumIn) => typeof x === "string" && !!num(x).expr;
      const lineOf = (a: string, b: string, cons = false) => ent({ id: id("l"), t: "line", a, b, ...(cons ? { cons } : {}) });
      /** Ties a point to the origin, coordinate by coordinate, so a place typed with variables follows them (0 = on the axis). */
      const pin = (p: string, x: NumIn, y: NumIn) => {
        for (const [v, t, rt, what] of [[x, "hdistance", "vertical", "x"], [y, "vdistance", "horizontal", "y"]] as const) {
          const at = value(v, "length", what);
          if (Math.abs(at) < 1e-9) { rel(rt, [ORIGIN, p]); continue; }
          const val = typeof v === "number" || !expr(v) ? num(Math.abs(at), "length", t) : num(at < 0 ? `-(${v})` : v, "length", t);
          sk.dims.push({ id: id("d"), name: nextDimName(sk), t, e: [ORIGIN, p], val });
        }
      };
      /** A centre: tied to the origin when its place uses variables, else held where it was put. */
      const hold = (p: string, x: NumIn, y: NumIn) => { if (expr(x) || expr(y)) pin(p, x, y); else rel("fix", [p]); };
      pinners.set(sk, (x, y) => { const k = pt(x, y); pin(k, x, y); return k; });
      // ---------- SC7 helpers ----------
      const entOf = (k: string): SkEnt => {
        const e = typeof k === "string" ? sk.ents.find(g => g.id === k) : undefined;
        if (!e) throw new ScriptError(`${sk.name} has no entity "${k}"`);
        return e;
      };
      const kindOf = (k: string) => (k === ORIGIN ? "point" : entOf(k).t);
      const curveOf = (k: string) => { const e = entOf(k); if (e.t === "point" || e.t === "text") throw new ScriptError(`${k} is a ${e.t}, not a curve`); return e; };
      const xy = (k: string): [number, number] => {
        if (k === ORIGIN) return [0, 0];
        const e = entOf(k);
        if (e.t !== "point") throw new ScriptError(`${k} is a ${e.t}, not a point: use ends() or center()`);
        return [e.x, e.y];
      };
      const deg = (a: number) => Math.round((a / DEG) * 1e9) / 1e9;
      const describe = (e: SkEnt) => {
        const base = { id: e.id, type: e.t, ...(e.cons ? { construction: true } : {}) };
        switch (e.t) {
          case "point": return { ...base, at: xy(e.id) };
          case "line": { const a = xy(e.a), b = xy(e.b); return { ...base, points: [e.a, e.b], start: a, end: b, length: Math.hypot(b[0] - a[0], b[1] - a[1]), angle: deg(Math.atan2(b[1] - a[1], b[0] - a[0])) }; }
          case "circle": return { ...base, centerPoint: e.c, center: xy(e.c), radius: e.r };
          case "arc": {
            const c = xy(e.c), a = xy(e.a), b = xy(e.b);
            return { ...base, centerPoint: e.c, points: [e.a, e.b], center: c, radius: Math.hypot(a[0] - c[0], a[1] - c[1]), start: a, end: b, from: deg(Math.atan2(a[1] - c[1], a[0] - c[0])), to: deg(Math.atan2(b[1] - c[1], b[0] - c[0])) };
          }
          case "ellipse": {
            const c = xy(e.c), a = xy(e.a), b = xy(e.b);
            return { ...base, centerPoint: e.c, center: c, radii: [Math.hypot(a[0] - c[0], a[1] - c[1]), Math.hypot(b[0] - c[0], b[1] - c[1])], angle: deg(Math.atan2(a[1] - c[1], a[0] - c[0])) };
          }
          case "spline": return { ...base, points: [...e.pts], at: e.pts.map(xy), ...(e.closed ? { closed: true } : {}) };
          case "text": return { ...base, text: e.text, at: xy(e.p), height: e.h, angle: deg(e.ang ?? 0) };
        }
      };
      const ROUND = ["circle", "arc"], CURVE = ["line", "circle", "arc", "ellipse", "spline"];
      const RELS = ["coincident", "horizontal", "vertical", "parallel", "perpendicular", "collinear", "equal", "tangent", "concentric", "midpoint", "fix", "onCurve", "symmetric", "intersection"];
      const relationOf = (type: string, items: string[]): Omit<SkRel, "id"> => {
        if (!RELS.includes(type)) throw new ScriptError(`relate: "${type}" is not a relation; use ${RELS.join(", ")}`);
        const ks = items.map(kindOf);
        const is = (i: number, ...t: string[]) => t.includes(ks[i]);
        const bad = (want: string) => new ScriptError(`${type} takes ${want}, not ${ks.join(" + ") || "nothing"}`);
        const n = items.length;
        switch (type) {
          case "horizontal": case "vertical":
            if (!((n === 1 && is(0, "line")) || (n === 2 && is(0, "point") && is(1, "point")))) throw bad("a line or two points");
            break;
          case "coincident":
            if (n === 2 && is(0, "point") && is(1, "point")) break;
            if (n === 2 && (is(0, "point") || is(1, "point")) && (is(0, ...CURVE) || is(1, ...CURVE))) return { t: "onCurve", e: is(0, "point") ? items : [items[1], items[0]] };
            throw bad("two points, or a point and a curve");
          case "onCurve":
            if (n === 2 && (is(0, "point") || is(1, "point")) && (is(0, ...CURVE) || is(1, ...CURVE))) return { t: "onCurve", e: is(0, "point") ? items : [items[1], items[0]] };
            throw bad("a point and a curve");
          case "parallel": case "perpendicular": case "collinear":
            if (!(n === 2 && is(0, "line") && is(1, "line"))) throw bad("two lines");
            break;
          case "equal":
            if (!(n === 2 && ((is(0, "line") && is(1, "line")) || (is(0, ...ROUND) && is(1, ...ROUND))))) throw bad("two lines, or two circles or arcs");
            break;
          case "tangent":
            if (!(n === 2 && is(0, "line", ...ROUND, "spline") && is(1, "line", ...ROUND, "spline") && !(is(0, "line") && is(1, "line")))) throw bad("two curves, not both lines");
            break;
          case "concentric":
            if (!(n === 2 && is(0, ...ROUND, "ellipse") && is(1, ...ROUND, "ellipse"))) throw bad("two circles or arcs");
            return { t: "coincident", e: [(entOf(items[0]) as { c: string }).c, (entOf(items[1]) as { c: string }).c] };
          case "midpoint":
            if (n === 2 && is(0, "point") && is(1, "line")) break;
            if (n === 2 && is(1, "point") && is(0, "line")) return { t: "midpoint", e: [items[1], items[0]] };
            throw bad("a point and a line");
          case "fix":
            if (n !== 1 || items[0] === ORIGIN) throw bad("one point or curve");
            break;
          case "symmetric":
            if (!(n === 3 && is(2, "line") && ((is(0, "point") && is(1, "point")) || (is(0, "line") && is(1, "line"))))) throw bad("two points (or two lines) and the line they mirror about");
            break;
          case "intersection":
            if (!(n === 3 && is(0, "point") && is(1, ...CURVE) && is(2, ...CURVE))) throw bad("a point and two curves");
            break;
        }
        return { t: type as SkRel["t"], e: items };
      };
      const DIMS: Record<string, SkDim["t"]> = { distance: "distance", length: "distance", hdistance: "hdistance", vdistance: "vdistance", radius: "radius", diameter: "diameter", angle: "angle" };
      const dimKindOf = (type: string, items: string[]): SkDim["t"] => {
        const t = DIMS[type];
        if (!t) throw new ScriptError(`dimension: "${type}" is not a dimension; use ${Object.keys(DIMS).join(", ")}`);
        const ks = items.map(kindOf), n = items.length;
        const at = (i: number) => ["point", ...ROUND].includes(ks[i]);
        const bad = (want: string) => new ScriptError(`${type} takes ${want}, not ${ks.join(" + ") || "nothing"}`);
        if (type === "length") { if (!(n === 1 && ks[0] === "line")) throw bad("one line"); }
        else if (t === "radius" || t === "diameter") { if (!(n === 1 && ROUND.includes(ks[0]))) throw bad("one circle or arc"); }
        else if (t === "angle") { if (!(n === 2 && ks[0] === "line" && ks[1] === "line")) throw bad("two lines"); }
        else if (t === "distance") { if (!((n === 1 && ks[0] === "line") || (n === 2 && (at(0) || ks[0] === "line") && (at(1) || ks[1] === "line")))) throw bad("a line, or two points, lines, circles or arcs"); }
        else if (!(n === 2 && at(0) && at(1))) throw bad("two points, circles or arcs");
        return t;
      };
      /** Adds a relation or dimension, solves, and takes it back when the sketch cannot hold it (FR-SC-120). */
      const tryAdd = (push: () => void, what: string, dimId?: string) => {
        const keep = copy({ ents: sk.ents, rels: sk.rels, dims: sk.dims });
        push();
        const r = solve(sk);
        const said = (ids: string[]) => ids.map(k => { const d = sk.dims.find(g => g.id === k); if (d) return `${d.name}@${sk.name}`; const q = sk.rels.find(g => g.id === k); return q ? `${q.t} ${q.id}` : k; }).join(", ");
        const back = () => { sk.ents = keep.ents; sk.rels = keep.rels; sk.dims = keep.dims; };
        if (r.status !== "ok") { const msg = `${what} conflicts with the sketch (${said(r.conflicting)})${dimId ? "; pass { driven: true } to read the size only" : ""}`; back(); throw new ScriptError(msg); }
        // A line or arc pulled down to a point solves, but leaves nothing to draw.
        const tiny = 1e-6 * Math.max(1, ...sk.ents.flatMap(e => (e.t === "point" ? [Math.abs(e.x), Math.abs(e.y)] : [])));
        const gone = sk.ents.find(e => (e.t === "line" || e.t === "arc") && Math.hypot(xy(e.a)[0] - xy(e.b)[0], xy(e.a)[1] - xy(e.b)[1]) < tiny);
        if (gone) { back(); throw new ScriptError(`${what} conflicts with the sketch: ${gone.t} ${gone.id} would shrink to nothing`); }
        if (dimId && r.over.includes(dimId)) { back(); throw new ScriptError(`${what}: the other relations and dimensions already set that size; pass { driven: true } to read it only`); }
        return sk.rels[sk.rels.length - 1]?.id;
      };
      /** Copies of lines, circles and arcs `d` to one side (FR-SC-121): + = outwards round a closed chain, else to the left going along the first curve. */
      const offsetCurves = (list: SkEnt[], d: number): string[] => {
        const out: string[] = [];
        for (const e of list) if (!["line", "arc", "circle"].includes(e.t)) throw new ScriptError(`offset takes lines, arcs and circles, not ${e.t} ${e.id}`);
        for (const e of list) if (e.t === "circle") {
          const r = e.r + d;
          if (!(r > 0)) throw new ScriptError(`offset: ${e.id} would get a radius of ${r}`);
          out.push(ent({ id: id("c"), t: "circle", c: pt(...xy(e.c)), r }));
        }
        type Seg = { e: SkEnt & { a: string; b: string }; fwd: boolean };
        // Ends at one place count as joined, though the sketch has two points there.
        const place = new Map<string, string>();
        const canon = (p: string) => { const [x, y] = xy(p), k = `${Math.round(x * 1e6)},${Math.round(y * 1e6)}`; if (!place.has(k)) place.set(k, p); return place.get(k)!; };
        const segs = list.filter((e): e is SkEnt & { t: "line" | "arc"; a: string; b: string } => e.t === "line" || e.t === "arc").map(e => ({ ...e, a: canon(e.a), b: canon(e.b) }));
        const used = new Set<string>();
        const at = (p: string) => segs.filter(s => s.a === p || s.b === p);
        for (const s0 of segs) {
          if (used.has(s0.id)) continue;
          // Walk the chain through s0 back to an open end (or all round), then forwards.
          let start: Seg = { e: s0, fwd: true };
          for (const seen = new Set([s0.id]); ;) {
            const p = start.fwd ? start.e.a : start.e.b;
            const nx = at(p).filter(s => s.id !== start.e.id);
            if (nx.length !== 1 || seen.has(nx[0].id)) break;
            seen.add(nx[0].id);
            start = { e: nx[0], fwd: nx[0].b === p };
          }
          const chain: Seg[] = [start];
          used.add(start.e.id);
          for (;;) {
            const last = chain[chain.length - 1], p = last.fwd ? last.e.b : last.e.a;
            const nx = at(p).filter(s => !used.has(s.id));
            if (at(p).length > 2) throw new ScriptError(`offset: three or more curves meet at ${p}`);
            if (!nx.length) break;
            used.add(nx[0].id);
            chain.push({ e: nx[0], fwd: nx[0].a === p });
          }
          const first = (s: Seg) => (s.fwd ? s.e.a : s.e.b), last = (s: Seg) => (s.fwd ? s.e.b : s.e.a);
          const closed = chain.length > 1 && last(chain[chain.length - 1]) === first(chain[0]);
          // Keep the chain's sense of the first curve given in the list.
          if (!closed) {
            const lead = list.find(q => chain.some(c => c.e.id === q.id))!;
            if (!chain.find(c => c.e.id === lead.id)!.fwd) { chain.reverse(); for (const g of chain) g.fwd = !g.fwd; }
          }
          const sweep = (s: Seg) => { const c = xy((s.e as { c: string }).c), a = xy(s.e.a), b = xy(s.e.b); let w = Math.atan2(b[1] - c[1], b[0] - c[0]) - Math.atan2(a[1] - c[1], a[0] - c[0]); if (w <= 1e-12) w += 2 * Math.PI; return s.fwd ? w : -w; };
          let s = d;
          if (closed) {
            let area = 0;
            for (const g of chain) {
              const p = xy(first(g)), q = xy(last(g));
              area += (p[0] * q[1] - q[0] * p[1]) / 2;
              if (g.e.t === "arc") { const c = xy((g.e as { c: string }).c), r = Math.hypot(p[0] - c[0], p[1] - c[1]), w = sweep(g); area += (r * r * (w - Math.sin(w))) / 2; }
            }
            s = area > 0 ? -d : d; // anticlockwise: outwards is to the right
          }
          /** Left normal of a curve at one of its points, going along the chain. */
          const left = (g: Seg, p: string): [number, number] => {
            if (g.e.t === "line") { const a = xy(first(g)), b = xy(last(g)), L = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; }
            const c = xy((g.e as { c: string }).c), q = xy(p), r = Math.hypot(q[0] - c[0], q[1] - c[1]), k = g.fwd ? -1 : 1;
            return [(k * (q[0] - c[0])) / r, (k * (q[1] - c[1])) / r];
          };
          const n = chain.length, newPt: string[] = [];
          const corner = (gi: Seg | null, go: Seg | null, p: string) => {
            const v = xy(p);
            const ni = gi ? left(gi, p) : null, no = go ? left(go, p) : null;
            const m = ni ?? no!, o = no ?? ni!;
            if (Math.hypot(m[0] - o[0], m[1] - o[1]) < 1e-7) return pt(v[0] + s * m[0], v[1] + s * m[1]);
            if (gi!.e.t !== "line" || go!.e.t !== "line") throw new ScriptError(`offset: ${gi!.e.id} and ${go!.e.id} meet at a corner with an arc; round the corner or offset the curves one by one`);
            const k = 1 + m[0] * o[0] + m[1] * o[1];
            if (k < 1e-6) throw new ScriptError(`offset: ${gi!.e.id} and ${go!.e.id} turn back on each other`);
            return pt(v[0] + (s * (m[0] + o[0])) / k, v[1] + (s * (m[1] + o[1])) / k);
          };
          for (let i = 0; i < n; i++) newPt.push(corner(i > 0 ? chain[i - 1] : closed ? chain[n - 1] : null, chain[i], first(chain[i])));
          if (!closed) newPt.push(corner(chain[n - 1], null, last(chain[n - 1])));
          for (let i = 0; i < n; i++) {
            const g = chain[i], p = newPt[i], q = closed ? newPt[(i + 1) % n] : newPt[i + 1];
            if (g.e.t === "line") { out.push(lineOf(g.fwd ? p : q, g.fwd ? q : p)); continue; }
            const c = (g.e as { c: string }).c, cc = xy(c), r = Math.hypot(xy(p)[0] - cc[0], xy(p)[1] - cc[1]);
            if (!(r > 1e-9)) throw new ScriptError(`offset: arc ${g.e.id} would shrink to nothing`);
            out.push(ent({ id: id("a"), t: "arc", c, a: g.fwd ? p : q, b: g.fwd ? q : p }));
          }
        }
        return out;
      };
      const h = {
        ...featureHandle(sk),
        point(x: NumIn, y: NumIn) { return pt(x, y); },
        line(x1: NumIn, y1: NumIn, x2: NumIn, y2: NumIn) { return lineOf(pt(x1, y1), pt(x2, y2)); },
        centerline(x1: NumIn, y1: NumIn, x2: NumIn, y2: NumIn) { return lineOf(pt(x1, y1), pt(x2, y2), true); },
        polyline(points: [NumIn, NumIn][], closed = true) {
          if (!Array.isArray(points) || points.length < 2) throw new ScriptError("polyline needs at least two points");
          const ps = points.map(p => pt(p[0], p[1]));
          const ls: string[] = [];
          for (let i = 0; i + 1 < ps.length; i++) ls.push(lineOf(ps[i], ps[i + 1]));
          if (closed && ps.length > 2) ls.push(lineOf(ps[ps.length - 1], ps[0]));
          // Corners typed with variables follow them: each coordinate is tied to an earlier corner (or the origin) with the
          // same text, else measured from the origin. Each corner gets two ties, so the outline is fully defined.
          if (points.some(p => expr(p[0]) || expr(p[1]))) {
            const key = (v: NumIn) => (typeof v === "number" ? String(v) : String(v).replace(/\s+/g, ""));
            for (const [ax, t, rt] of [[0, "hdistance", "vertical"], [1, "vdistance", "horizontal"]] as const) {
              const seen = new Map<string, string>([["0", ORIGIN]]);
              points.forEach((p, i) => {
                const v = p[ax], k = key(v), at = seen.get(k);
                if (at) { rel(rt, [at, ps[i]]); return; }
                seen.set(k, ps[i]);
                const x = value(v, "length", ax ? "y" : "x");
                if (Math.abs(x) < 1e-9) { rel(rt, [ORIGIN, ps[i]]); return; }
                const val = typeof v === "number" ? num(Math.abs(v), "length", t) : num(x < 0 ? `-(${v})` : v, "length", t);
                sk.dims.push({ id: id("d"), name: nextDimName(sk), t, e: [ORIGIN, ps[i]], val });
              });
            }
          }
          return ls;
        },
        rect(cx: NumIn, cy: NumIn, w: NumIn, ht: NumIn) {
          const X = value(cx, "length", "cx"), Y = value(cy, "length", "cy"), W = value(w, "length", "width"), H = value(ht, "length", "height");
          if (!(W > 0 && H > 0)) throw new ScriptError("rect: width and height must be above 0");
          const ps = [pt(X - W / 2, Y - H / 2), pt(X + W / 2, Y - H / 2), pt(X + W / 2, Y + H / 2), pt(X - W / 2, Y + H / 2)];
          const ls = [0, 1, 2, 3].map(i => lineOf(ps[i], ps[(i + 1) % 4]));
          rel("horizontal", [ls[0]]); rel("horizontal", [ls[2]]); rel("vertical", [ls[1]]); rel("vertical", [ls[3]]);
          if (expr(w) || expr(ht) || expr(cx) || expr(cy)) {
            // Driven by variables: both sizes dimensioned and the centre held (or tied to the origin when its place uses
            // variables), so a new width grows both ways and keeps the height.
            sk.dims.push({ id: id("d"), name: nextDimName(sk), t: "hdistance", e: [ps[0], ps[1]], val: num(w, "length", "width") });
            sk.dims.push({ id: id("d"), name: nextDimName(sk), t: "vdistance", e: [ps[1], ps[2]], val: num(ht, "length", "height") });
            const c = pt(X, Y), diag = lineOf(ps[0], ps[2], true);
            hold(c, cx, cy); rel("midpoint", [c, diag]);
          }
          return ls;
        },
        circle(cx: NumIn, cy: NumIn, r: NumIn) {
          const R = value(r, "length", "radius");
          if (!(R > 0)) throw new ScriptError("circle: the radius must be above 0");
          const c = pt(cx, cy);
          const k = ent({ id: id("c"), t: "circle", c, r: R });
          // A radius that follows a variable keeps its centre where it was put; a centre typed with variables follows them.
          if (expr(r) || expr(cx) || expr(cy)) {
            sk.dims.push({ id: id("d"), name: nextDimName(sk), t: "radius", e: [k], val: num(r, "length", "radius") });
            hold(c, cx, cy);
          }
          return k;
        },
        arc(cx: NumIn, cy: NumIn, r: NumIn, from: NumIn, to: NumIn) {
          const X = value(cx), Y = value(cy), R = value(r, "length", "radius"), a0 = value(from, "angle", "from"), a1 = value(to, "angle", "to");
          if (!(R > 0)) throw new ScriptError("arc: the radius must be above 0");
          const c = pt(X, Y);
          const a = pt(X + R * Math.cos(a0), Y + R * Math.sin(a0)), b = pt(X + R * Math.cos(a1), Y + R * Math.sin(a1));
          const k = ent({ id: id("a"), t: "arc", c, a, b });
          if (expr(r) || expr(cx) || expr(cy)) {
            sk.dims.push({ id: id("d"), name: nextDimName(sk), t: "radius", e: [k], val: num(r, "length", "radius") });
            hold(c, cx, cy);
          }
          return k;
        },
        polygon(cx: NumIn, cy: NumIn, r: NumIn, sides: number, rotation: NumIn = 0) {
          const n = Math.round(sides);
          if (!(n >= 3 && n <= 200)) throw new ScriptError("polygon: 3 to 200 sides");
          const X = value(cx), Y = value(cy), R = value(r, "length", "radius"), a = value(rotation, "angle", "rotation");
          return h.polyline(Array.from({ length: n }, (_, i) => [X + R * Math.cos(a + (2 * Math.PI * i) / n), Y + R * Math.sin(a + (2 * Math.PI * i) / n)] as [number, number]));
        },
        slot(x1: NumIn, y1: NumIn, x2: NumIn, y2: NumIn, width: NumIn) {
          const A = [value(x1), value(y1)], B = [value(x2), value(y2)], R = value(width, "length", "width") / 2;
          const L = Math.hypot(B[0] - A[0], B[1] - A[1]);
          if (!(L > 0 && R > 0)) throw new ScriptError("slot: the ends must differ and the width be above 0");
          const nx = -(B[1] - A[1]) / L * R, ny = (B[0] - A[0]) / L * R;
          const a1 = pt(A[0] + nx, A[1] + ny), b1 = pt(B[0] + nx, B[1] + ny), b2 = pt(B[0] - nx, B[1] - ny), a2 = pt(A[0] - nx, A[1] - ny);
          const ca = pt(A[0], A[1]), cb = pt(B[0], B[1]);
          const out = [lineOf(a1, b1), ent({ id: id("a"), t: "arc", c: cb, a: b2, b: b1 }), lineOf(b2, a2), ent({ id: id("a"), t: "arc", c: ca, a: a1, b: a2 })];
          if ([x1, y1, x2, y2, width].some(expr)) {
            // Typed with variables: tied like the Slot tool (sides tangent to equal ends), centres from the origin, the
            // width as the ends' radius, so the slot follows its variables.
            const [top, capB, bottom, capA] = out;
            for (const l of [top, bottom]) for (const c of [capA, capB]) rel("tangent", [l, c]);
            rel("equal", [capA, capB]);
            sk.dims.push({ id: id("d"), name: nextDimName(sk), t: "radius", e: [capA], val: expr(width) ? num(`(${width}) / 2`, "length", "radius") : num(R, "length", "radius") });
            pin(ca, x1, y1); pin(cb, x2, y2);
          }
          return out;
        },
        // ---------- SC7: more entities (FR-SC-121) ----------
        spline(points: [NumIn, NumIn][], closed = false) {
          if (!Array.isArray(points) || points.length < (closed ? 3 : 2)) throw new ScriptError(`spline needs at least ${closed ? 3 : 2} points`);
          const pts = points.map(p => pt(p[0], p[1]));
          return ent({ id: id("s"), t: "spline", pts, ...(closed ? { closed: true } : {}) });
        },
        ellipse(cx: NumIn, cy: NumIn, a: NumIn, b: NumIn, angle: NumIn = 0) {
          let A = value(a, "length", "a"), B = value(b, "length", "b"), t = value(angle, "angle", "angle");
          if (!(A > 0 && B > 0)) throw new ScriptError("ellipse: both half axes must be above 0");
          if (B > A) { [A, B] = [B, A]; t += Math.PI / 2; } // the first axis kept is the major one
          const X = value(cx), Y = value(cy), u = [Math.cos(t), Math.sin(t)];
          const c = pt(X, Y), ma = pt(X + A * u[0], Y + A * u[1]), mb = pt(X - B * u[1], Y + B * u[0]);
          return ent({ id: id("e"), t: "ellipse", c, a: ma, b: mb });
        },
        text(x: NumIn, y: NumIn, text: string, height: NumIn, o: { angle?: NumIn; font?: "sans" | "serif" | "mono"; bold?: boolean; italic?: boolean } = {}) {
          if (typeof text !== "string" || !text.trim()) throw new ScriptError("text needs some text");
          const H = value(height, "length", "height");
          if (!(H > 0)) throw new ScriptError("text: the height must be above 0");
          if (o.font != null && !["sans", "serif", "mono"].includes(o.font)) throw new ScriptError(`text: font is "sans", "serif" or "mono", not "${o.font}"`);
          const ang = o.angle == null ? 0 : value(o.angle, "angle", "angle");
          return ent({ id: id("t"), t: "text", p: pt(x, y), text, h: H, ...(ang ? { ang } : {}), ...(o.font && o.font !== "sans" ? { font: o.font } : {}), ...(o.bold ? { bold: true } : {}), ...(o.italic ? { italic: true } : {}) });
        },
        offset(ids: string | string[], distance: NumIn) {
          const list = (Array.isArray(ids) ? ids : [ids]).map(k => curveOf(k));
          const d = value(distance, "length", "distance");
          if (!d) throw new ScriptError("offset: the distance must not be 0");
          return offsetCurves(list, d);
        },

        // ---------- SC7: relations and dimensions (FR-SC-120) ----------
        get origin() { return ORIGIN; },
        relate(type: string, ...items: string[]) {
          const r = relationOf(type, items.flat());
          return tryAdd(() => sk.rels.push({ id: id("r"), ...r }), `${type} on ${items.flat().join(", ")}`);
        },
        dimension(type: string, items: string | string[], val?: NumIn, o: { driven?: boolean } = {}) {
          const list = Array.isArray(items) ? items : [items];
          const t = dimKindOf(type, list);
          const dm: SkDim = { id: id("d"), name: nextDimName(sk), t, e: list, val: { v: 0 } };
          const measured = measureDim(sk, dm);
          if (!Number.isFinite(measured)) throw new ScriptError(`dimension ${type} cannot measure ${list.join(", ")}`);
          if (val == null || o.driven) dm.val = { v: measured };
          else {
            dm.val = num(val, t === "angle" ? "angle" : "length", type);
            if (!(dm.val.v > 0) && !(t === "angle" && dm.val.v === 0)) throw new ScriptError(`dimension ${type}: the value must be above 0`);
          }
          if (o.driven) dm.driven = true;
          const full = `${dm.name}@${sk.name}`;
          tryAdd(() => sk.dims.push(dm), full, dm.id);
          refreshExprs(D(), unit());
          return full;
        },
        removeRelation(rid: string) {
          const n = sk.rels.length;
          sk.rels = sk.rels.filter(r => r.id !== rid);
          if (sk.rels.length === n) throw new ScriptError(`${sk.name} has no relation "${rid}"`);
        },
        removeDimension(name: string) {
          const [dn, skn] = String(name).split("@");
          const n = sk.dims.length;
          if (skn == null || skn === sk.name || skn === sk.id) sk.dims = sk.dims.filter(d => d.name !== dn);
          if (sk.dims.length === n) throw new ScriptError(`${sk.name} has no dimension "${name}"`);
          refreshExprs(D(), unit());
        },
        construction(ids: string | string[], on = true) {
          for (const k of Array.isArray(ids) ? ids : [ids]) {
            const e = entOf(k);
            if (on) e.cons = true; else delete e.cons;
          }
        },

        // ---------- SC7: reading (FR-SC-122) ----------
        at(pid: string): [number, number] { return xy(pid); },
        ends(k: string): [string, string] {
          const e = entOf(k);
          if (e.t === "line" || e.t === "arc") return [e.a, e.b];
          if (e.t === "spline" && !e.closed) return [e.pts[0], e.pts[e.pts.length - 1]];
          if (e.t === "ellipse" && e.p0 && e.p1) return [e.p0, e.p1];
          throw new ScriptError(`${k} (${e.t}) has no ends`);
        },
        center(k: string) {
          const e = entOf(k);
          if (e.t === "circle" || e.t === "arc" || e.t === "ellipse") return e.c;
          throw new ScriptError(`${k} (${e.t}) has no centre`);
        },
        entity(k: string) { return describe(entOf(k)); },
        entities() { return sk.ents.filter(e => !("ref" in e && e.ref)).map(describe); },
        relations() { return sk.rels.filter(r => !r.id.includes("~")).map(r => ({ id: r.id, type: r.t, items: [...r.e] })); },
        dimensions() {
          return sk.dims.map(d => ({
            name: `${d.name}@${sk.name}`, type: d.t, items: [...d.e],
            value: d.t === "angle" ? d.val.v / DEG : d.val.v,
            ...(d.val.expr ? { expr: d.val.expr } : {}), ...(d.driven ? { driven: true } : {}),
          }));
        },
        status() {
          const r = solve(copy(sk));
          const state = r.status !== "ok" ? "conflict" : r.over.length ? "over" : r.dof === 0 ? "fully" : "under";
          const free = sk.ents.filter(e => !("ref" in e && e.ref) && !r.defined.has(e.id)).map(e => e.id);
          return { state, dof: r.dof, free: state === "fully" ? [] : free };
        },
      };
      return h;
    };
    type SketchHandle = ReturnType<typeof sketchHandle>;

    // ---------- extrude options ----------

    interface ExtrudeOpts { depth?: NumIn; end?: "blind" | "through" | "mid"; flip?: boolean; merge?: boolean; name?: string }
    const extrudeOf = (s: SketchHandle | FeatureHandle | string, o: NumIn | ExtrudeOpts | undefined, op: "boss" | "cut") => {
      const sk = sketchOf(s);
      if (!curves(sk).length) throw new ScriptError(`${sk.name} has nothing to ${op === "cut" ? "cut" : "extrude"}`);
      const opt: ExtrudeOpts = typeof o === "object" && o ? o : { depth: o ?? 10 };
      const end = opt.end ?? "blind";
      if (!["blind", "through", "mid"].includes(end)) throw new ScriptError(`end "${end}": use "blind", "through" or "mid"`);
      if (end !== "through" && opt.depth == null) throw new ScriptError("Give a depth");
      const depth = end === "through" ? { v: 0 } : num(opt.depth!, "length", "depth");
      if (end !== "through" && !(depth.v > 0)) throw new ScriptError("The depth must be above 0");
      const f = add({ type: "extrude", sketch: sk.id, op, end, depth, ...(opt.flip ? { flip: true } : {}), ...(op === "boss" && opt.merge === false ? { merge: false } : {}), ...(opt.name ? { name: opt.name } : {}) } as never, op === "cut");
      return featureHandle(f);
    };

    // ---------- typed builder inputs ----------

    /** Faces as references: `feature.face()`, `{ face }`, or a face name. */
    const facesOf = (fs: FaceIn | FaceIn[], empty = false): FaceRef[] => {
      const list = Array.isArray(fs) ? fs : [fs];
      if (!list.length && !empty) throw new ScriptError("No faces given");
      return list.map(x => {
        const n = typeof x === "string" ? x : x && typeof x === "object" ? (x as FaceHandle).face ?? (x as FaceRef).name : undefined;
        if (typeof n !== "string" || !n) throw new ScriptError("A face is feature.face(...), one of await part.faces(...), or a face name");
        return { name: n };
      });
    };
    /** A study's handle (FR-SC-190/191): set-up by plain calls; values in N, MPa, W, °C, W/(m²·K), or a text with a unit ("2 kN", "3 bar"). */
    const studyHandle = (id: string): StudyHandle => {
      const S = (): Study => {
        const st = (D().studies ?? []).find(s => s.id === id);
        if (!st) throw new ScriptError("The study was removed");
        return st;
      };
      const loadNum = (x: unknown, type: LoadType, what: string): Num => {
        if (typeof x === "number") { if (!isFinite(x)) throw new ScriptError(`${what}: give a number`); return { v: x * storeFactor(type) }; }
        if (typeof x !== "string" || !x.trim()) throw new ScriptError(`${what}: give a number or a text such as "2 kN"`);
        try { return typedValue(x, type, vals()); } catch (e) { throw new ScriptError(`${what}: ${(e as Error).message}`); }
      };
      const plain = (x: unknown, what: string, lo = -Infinity, hi = Infinity): number => {
        if (typeof x !== "number" || !isFinite(x) || x < lo || x > hi) throw new ScriptError(`${what}: give a number${lo > -Infinity ? ` from ${lo}` : ""}${hi < Infinity ? ` to ${hi}` : ""}`);
        return x;
      };
      const kinds = (what: string, ok: string[]) => { if (!ok.includes(S().kind)) throw new ScriptError(`${what} is not for a ${S().kind} study`); };
      const sup = (type: SupportType, faces: StudySupport["faces"], more: Partial<StudySupport> = {}): ItemHandle => {
        const st = S(), it: StudySupport = { id: nextId(st, "s"), name: itemName(st, type), type, faces, ...more };
        st.supports.push(it);
        return { name: it.name!, type };
      };
      const load = (type: LoadType, faces: StudyLoad["faces"], more: Partial<StudyLoad> = {}): ItemHandle => {
        const st = S(), it: StudyLoad = { id: nextId(st, "l"), name: itemName(st, type), type, faces, ...more };
        st.loads.push(it);
        return { name: it.name!, type };
      };
      const STRUCT = ["static", "buckling"], HOLDS = ["static", "modal", "buckling"], HEAT = ["thermal"];
      const vec = (x: unknown, what: string): [number, number, number] => {
        if (!Array.isArray(x) || x.length !== 3 || !x.every(c => typeof c === "number" && isFinite(c))) throw new ScriptError(`${what}: give [x, y, z]`);
        return [x[0], x[1], x[2]];
      };
      const allOr = (faces: FaceIn | FaceIn[] | "all") => faces === "all" ? { faces: [] as FaceRef[], all: true } : { faces: facesOf(faces) };
      return {
        get name() { return S().name; },
        get kind() { return S().kind as StudyHandle["kind"]; },
        fixed(faces: FaceIn | FaceIn[]) { kinds("A fixed support", HOLDS); return sup("fixed", facesOf(faces)); },
        sliding(faces: FaceIn | FaceIn[]) { kinds("A sliding support", HOLDS); return sup("sliding", facesOf(faces)); },
        force(faces: FaceIn | FaceIn[], value: number | string | [number, number, number]) {
          kinds("A force", STRUCT);
          if (Array.isArray(value)) { const c = vec(value, "force"); return load("force", facesOf(faces), { comp: [{ v: c[0] }, { v: c[1] }, { v: c[2] }] }); }
          return load("force", facesOf(faces), { normal: true, value: loadNum(value, "force", "force") });
        },
        pressure(faces: FaceIn | FaceIn[], value: number | string) { kinds("A pressure", STRUCT); return load("pressure", facesOf(faces), { value: loadNum(value, "pressure", "pressure") }); },
        gravity(dir: [number, number, number] = [0, 0, -1], g: number = GRAVITY / 1000) {
          kinds("Gravity", STRUCT);
          const d = vec(dir, "gravity"), l = Math.hypot(...d);
          if (!l) throw new ScriptError("gravity: the direction must not be 0, 0, 0");
          const a = plain(g, "gravity: g, m/s²") * 1000 / l;
          return load("gravity", [], { comp: [{ v: d[0] * a }, { v: d[1] * a }, { v: d[2] * a }] });
        },
        temperature(faces: FaceIn | FaceIn[], t: number) { kinds("A fixed temperature", HEAT); return sup("temp", facesOf(faces), { temp: plain(t, "temperature, °C", -273.15) }); },
        convection(faces: FaceIn | FaceIn[] | "all", h: number, ambient?: number) {
          kinds("Convection", HEAT);
          return sup("conv", allOr(faces).faces, { ...(faces === "all" ? { all: true } : {}), h: plain(h, "convection: h, W/(m²·K)", 0), ...(ambient != null ? { ambient: plain(ambient, "convection: ambient, °C", -273.15) } : {}) });
        },
        radiation(faces: FaceIn | FaceIn[] | "all", emissivity = 0.9) {
          kinds("Radiation", HEAT);
          return sup("rad", allOr(faces).faces, { ...(faces === "all" ? { all: true } : {}), emis: plain(emissivity, "radiation: emissivity", 0, 1) });
        },
        heat(faces: FaceIn | FaceIn[] | "body", watts: number | string) {
          kinds("Heat power", HEAT);
          return faces === "body" ? load("heat", [], { body: true, value: loadNum(watts, "heat", "heat") }) : load("heat", facesOf(faces), { value: loadNum(watts, "heat", "heat") });
        },
        set(o: { passes?: number; modes?: number; ambient?: number; accuracy?: number }) {
          const v = optsOf<{ passes: number; modes: number; ambient: number; accuracy: number }>(o, ["passes", "modes", "ambient", "accuracy"], "study.set()");
          const st = S();
          if (v.passes != null) st.settings.passes = Math.round(plain(v.passes, "passes", 1, 6));
          if (v.accuracy != null) st.settings.energyTol = plain(v.accuracy, "accuracy, %", 0, 20);
          if (v.modes != null) { kinds("modes", ["modal", "buckling"]); st.settings.modes = Math.round(plain(v.modes, "modes", 1, st.kind === "buckling" ? MAX_BUCKLES : MAX_MODES)); }
          if (v.ambient != null) { kinds("ambient", HEAT); st.settings.ambient = plain(v.ambient, "ambient, °C", -100, 500); }
        },
        items() { const st = S(); return [...st.supports, ...st.loads].map(i => ({ name: i.name ?? i.id, type: i.type })); },
        remove(name: string | ItemHandle) {
          const st = S(), n = typeof name === "string" ? name : name?.name;
          const s = st.supports.findIndex(i => i.name === n), l = st.loads.findIndex(i => i.name === n);
          if (s >= 0) st.supports.splice(s, 1); else if (l >= 0) st.loads.splice(l, 1); else throw new ScriptError(`No item named ${n} in ${st.name}`);
        },
      };
    };
    /** Features to copy (mirror, patterns): handles or names, none twice. */
    const seedsOf = (fs: FeatIn | FeatIn[], empty = false): string[] => {
      const list = Array.isArray(fs) ? fs : [fs];
      if (!list.length && !empty) throw new ScriptError("Give the features to copy");
      const ids = list.map(x => findF(x as FeatureHandle | string).id);
      if (new Set(ids).size !== ids.length) throw new ScriptError("A feature is given twice");
      return ids;
    };
    /** A direction or axis: "X" | "Y" | "Z", an edge, a flat or round face, or an axis feature. */
    const lineOf = (x: LineIn | undefined, what: string): LineRef => {
      if (x === "X" || x === "Y" || x === "Z") return { std: x };
      if (x && typeof x === "object") {
        if (typeof (x as FaceHandle).face === "string") return { face: { name: (x as FaceHandle).face } };
        if (Array.isArray((x as EdgeRef).faces)) return { edge: edgesOf(x as EdgeRef)[0] };
        if (typeof (x as FeatureHandle).id === "string") {
          const f = findF(x as FeatureHandle);
          if (f.type === "axis") return { axis: f.id };
        }
      }
      if (typeof x === "string") { const f = D().features.find(g => (g.id === x || g.name === x) && g.type === "axis"); if (f) return { axis: f.id }; }
      throw new ScriptError(`${what}: use "X", "Y", "Z", an edge, a face or an axis feature`);
    };
    const pathOf = (x: SketchHandle | FeatureHandle | string): SweepPath => {
      const f = findF(x as FeatureHandle | string);
      if (f.type === "sketch" || f.type === "sketch3d") return { sketch: f.id };
      if (f.type === "helix") return { helix: f.id };
      if (f.type === "curve") return { curve: f.id };
      throw new ScriptError(`${f.name} is not a path: use a sketch, a helix or a curve`);
    };
    const whole = (n: unknown, what: string, min: number): number => {
      if (typeof n !== "number" || !Number.isInteger(n) || n < min) throw new ScriptError(`${what} must be a whole number of ${min} or more`);
      return n;
    };
    /** A plain count that may be an expression ("N"). */
    const numOf = (x: NumIn, what: string): Num => {
      if (typeof x === "number") { if (!Number.isFinite(x)) throw new ScriptError(`${what} is not a number`); return { v: x }; }
      return num(x, "length", what);
    };

    // ---------- the part ----------

    const part = {
      get name() { return D().name; },
      set name(v: string) { D().name = String(v); },
      features() { return D().features.map(f => ({ id: f.id, name: f.name, type: f.type, suppressed: !!f.suppressed })); },
      feature(key: string): Handle | SketchHandle {
        const f = findF(key);
        return f.type === "sketch" ? sketchHandle(f) : featureHandle(f);
      },
      vars() {
        const d = D(), v = evalVars(d, unit()).values;
        return (d.vars ?? []).map(g => {
          const x = v[g.name];
          const n = typeof x === "number" ? x : x?.v ?? NaN;
          return { name: g.name, expr: g.expr, value: g.kind === "angle" ? n / DEG : n };
        });
      },
      setVar(name: string, expr: NumIn, kind?: GlobalVar["kind"]) {
        const d = D();
        if (!validVarName(name)) throw new ScriptError(`"${name}" cannot be a variable name`);
        const text = String(expr);
        const k = kind ?? (/\b(deg|rad)\b|°/.test(text) ? "angle" : "length");
        // check it before it is stored
        try { evaluate(text, k, k === "angle" ? "deg" : unit(), vals()); } catch (e) { throw new ScriptError(`${name} = ${text}: ${(e as Error).message}`); }
        d.vars ??= [];
        const old = d.vars.find(g => g.name === name);
        if (old) { old.expr = text; old.kind = kind ?? old.kind; } else d.vars.push({ name, expr: text, kind: k });
        refreshExprs(d, unit());
      },
      removeVar(name: string) {
        const d = D(), n = (d.vars ?? []).length;
        d.vars = (d.vars ?? []).filter(g => g.name !== name);
        if (d.vars.length === n) throw new ScriptError(`There is no variable "${name}"`);
        refreshExprs(d, unit());
      },
      dim(name: string) {
        const v = vals()[name];
        if (v == null) throw new ScriptError(`There is no dimension or variable "${name}"`);
        return typeof v === "number" ? v : v.v;
      },
      setDim(name: string, x: NumIn) {
        const [dn, skn] = name.split("@");
        const sk = D().features.find((f): f is SketchFeature => f.type === "sketch" && (f.name === skn || f.id === skn));
        const dm = sk?.dims.find(d => d.name === dn);
        if (!sk || !dm) {
          // A feature's own value: "depth@Extrude1" (FR-SC-111).
          const f = D().features.find(g => g.type !== "sketch" && (g.name === skn || g.id === skn)) as Record<string, unknown> | undefined;
          const cur = f?.[dn];
          if (f && dn !== "id" && cur && typeof cur === "object" && typeof (cur as Num).v === "number") {
            f[dn] = num(x, /angle/i.test(dn) ? "angle" : "length", name);
            refreshExprs(D(), unit());
            return;
          }
          throw new ScriptError(`There is no dimension "${name}" (write it as D1@Sketch1, or depth@Extrude1 for a feature's value)`);
        }
        dm.val = num(x, dm.t === "angle" ? "angle" : "length", name);
        const r = solve(sk);
        if (r.status !== "ok") throw new ScriptError(`${name} = ${x}: the sketch cannot take that value`);
        refreshExprs(D(), unit());
      },
      json() { return copy(D()); },

      // ---------- document data (FR-SC-100..104) ----------
      get props() {
        const d = D();
        const o = {} as Record<(typeof PROP_KEYS)[number], string>;
        for (const k of PROP_KEYS) Object.defineProperty(o, k, {
          enumerable: true,
          get: () => d.props[k] ?? "",
          set: (v: unknown) => { const t = propText(v, k); if (t) d.props[k] = t; else delete d.props[k]; },
        });
        return Object.seal(o);
      },
      set props(v: Partial<Record<(typeof PROP_KEYS)[number], string>>) {
        if (!v || typeof v !== "object") throw new ScriptError("props takes an object such as { title: \"Bracket\" }");
        const d = D();
        for (const [k, x] of Object.entries(v)) {
          if (!(PROP_KEYS as readonly string[]).includes(k)) throw new ScriptError(`"${k}" is not a part property (use ${PROP_KEYS.join(", ")}, or part.custom for your own)`);
          const t = propText(x, k);
          if (t) d.props[k as (typeof PROP_KEYS)[number]] = t; else delete d.props[k as (typeof PROP_KEYS)[number]];
        }
      },
      custom: {
        get(name: string): string | null { return D().props.custom?.[String(name)] ?? null; },
        set(name: string, value: string | number) {
          const n = String(name ?? "").trim();
          if (!n) throw new ScriptError("A custom property needs a name");
          const d = D();
          (d.props.custom ??= {})[n] = propText(value, n);
        },
        remove(name: string) {
          const d = D(), c = d.props.custom;
          if (!c || !(String(name) in c)) throw new ScriptError(`There is no custom property "${name}"`);
          delete c[String(name)];
          if (!Object.keys(c).length) delete d.props.custom;
        },
        all(): Record<string, string> { return { ...(D().props.custom ?? {}) }; },
      },
      get material(): string | null { return D().material?.name ?? null; },
      set material(name: string | null) {
        const d = D();
        if (name == null || name === "") { delete d.material; return; }
        d.material = toRef(materialOf(String(name)));
      },
      configs(): string[] { return D().configs?.map(c => c.name) ?? ["Default"]; },
      get config(): string { return D().config ?? "Default"; },
      addConfig(name: string) {
        const n = String(name ?? "").trim(), d = D();
        if (!n) throw new ScriptError("A configuration needs a name");
        if (part.configs().includes(n)) throw new ScriptError(`There is already a configuration "${n}"`);
        addConfig(d, n);
        refreshExprs(d, unit());
      },
      activate(name: string) {
        const d = D();
        if (!part.configs().includes(name)) throw new ScriptError(`There is no configuration "${name}" (there are ${part.configs().join(", ")})`);
        activate(d, name);
        refreshExprs(d, unit());
      },
      removeConfig(name: string) {
        const d = D();
        if (!d.configs?.some(c => c.name === name)) throw new ScriptError(`There is no configuration "${name}"`);
        if (d.configs.length < 2) throw new ScriptError("The last configuration cannot be removed");
        removeConfig(d, name);
        refreshExprs(d, unit());
      },
      configTable(): string { return configTable(D()); },
      setConfigTable(text: string) {
        const d = D();
        let r;
        try { r = applyConfigTable(d, String(text)); } catch (e) { throw new ScriptError((e as Error).message); }
        if (r.unknown.length) throw new ScriptError(`Unknown columns in the table: ${r.unknown.join(", ")}`);
        refreshExprs(d, unit());
        return { added: r.added, changed: r.changed };
      },
      rename(key: string | FeatureHandle, name: string) {
        const f = findF(key), n = String(name ?? "").trim();
        if (!n) throw new ScriptError("A feature needs a name");
        if (D().features.some(g => g !== f && g.name === n)) throw new ScriptError(`There is already a feature named "${n}"`);
        f.name = n;
        return featureHandle(f);
      },
      move(key: string | FeatureHandle, o: { before?: string | FeatureHandle; after?: string | FeatureHandle }) {
        const d = D(), f = findF(key);
        if (!o || (o.before == null) === (o.after == null)) throw new ScriptError("move(feature, { before: other }) or move(feature, { after: other })");
        const t = findF((o.before ?? o.after)!);
        if (t === f) throw new ScriptError(`${f.name} cannot be moved next to itself`);
        const rolled = d.rollback != null ? d.features[d.rollback]?.id : null;
        const rest = d.features.filter(g => g !== f);
        const at = rest.indexOf(t) + (o.after != null ? 1 : 0);
        const next = moved(d.features, [f.id], at);
        const bad = orderProblem(next);
        if (bad) throw new ScriptError(`${bad.feature.name} uses ${bad.parent.name}, so it cannot come before it`);
        d.features = next;
        if (rolled != null) d.rollback = d.features.findIndex(g => g.id === rolled);
      },

      sketch(plane: Plane = "XY", name?: string): SketchHandle {
        const f = add<SketchFeature>({ type: "sketch", plane: planeOf(plane), ents: [], rels: [], dims: [], ...(name ? { name } : {}) });
        return sketchHandle(f);
      },
      extrude(s: SketchHandle | FeatureHandle | string, o?: NumIn | ExtrudeOpts) { return extrudeOf(s, o, "boss"); },
      cut(s: SketchHandle | FeatureHandle | string, o?: NumIn | ExtrudeOpts) {
        // Through all unless a depth or an end is given, also with options such as a name.
        const opt = o == null ? { end: "through" as const } : typeof o === "object" && o.depth == null && !o.end ? { ...o, end: "through" as const } : o;
        return extrudeOf(s, opt, "cut");
      },
      revolve(s: SketchHandle | FeatureHandle | string, o: { axis?: "X" | "Y" | "Z" | string; angle?: NumIn; cut?: boolean; name?: string } = {}) {
        const sk = sketchOf(s);
        const ax = o.axis ?? "Y";
        const angle = num(o.angle ?? 360, "angle", "angle");
        const std = ax === "X" || ax === "Y" || ax === "Z";
        if (!std && !sk.ents.some(e => e.id === ax && e.t === "line")) throw new ScriptError(`axis "${ax}": use "X", "Y", "Z" or a line of ${sk.name}`);
        const f = add({ type: "revolve", sketch: sk.id, op: o.cut ? "cut" : "boss", axis: std ? "" : ax, ...(std ? { axisRef: { std: ax } } : {}), angle, ...(o.name ? { name: o.name } : {}) } as never, !!o.cut);
        return featureHandle(f);
      },
      fillet(edges: EdgeRef | EdgeRef[], r: NumIn, name?: string) {
        const es = edgesOf(edges);
        const f = add({ type: "fillet", radius: num(r, "length", "radius"), edges: es, ...(name ? { name } : {}) } as never);
        return featureHandle(f);
      },
      chamfer(edges: EdgeRef | EdgeRef[], d: NumIn, name?: string) {
        const es = edgesOf(edges);
        const f = add({ type: "chamfer", distance: num(d, "length", "distance"), edges: es, ...(name ? { name } : {}) } as never);
        return featureHandle(f);
      },
      plane(o: { base?: Plane; offset?: NumIn; name?: string } = {}) {
        const f = add({ type: "plane", base: planeOf(o.base ?? "XY"), mode: "offset", offset: num(o.offset ?? 10, "length", "offset"), ...(o.name ? { name: o.name } : {}) } as never);
        return featureHandle(f);
      },
      // ---------- typed builders (FR-SC-130..135) ----------
      hole(on: Plane, at: [NumIn, NumIn] | [NumIn, NumIn][], o: HoleOpts = {}) {
        const pts = (Array.isArray(at) && Array.isArray(at[0]) ? at : [at]) as [NumIn, NumIn][];
        if (!pts.length || pts.some(q => !Array.isArray(q) || q.length !== 2)) throw new ScriptError("hole(face, [x, y]) or hole(face, [[x1, y1], [x2, y2]]): centres on the face, mm");
        const kinds = ["simple", "clear", "tapped", "cbore", "csink"];
        const kind = o.kind ?? (o.size ? "clear" : "simple");
        if (!kinds.includes(kind)) throw new ScriptError(`kind "${kind}": use ${kinds.map(k => `"${k}"`).join(", ")}`);
        if (o.fit && !["close", "normal", "loose"].includes(o.fit)) throw new ScriptError(`fit "${o.fit}": use "close", "normal" or "loose"`);
        const end = o.end ?? (o.depth != null ? "blind" : "through");
        if (!["blind", "through", "next"].includes(end)) throw new ScriptError(`end "${end}": use "blind", "through" or "next"`);
        if (end === "blind" && o.depth == null) throw new ScriptError("A blind hole needs a depth");
        const h = {
          type: "hole", plane: planeOf(on), pts: pts.map(([x, y]) => [value(x, "length", "x"), value(y, "length", "y")]),
          kind, diameter: { v: 6 }, end, depth: o.depth != null ? num(o.depth, "length", "depth") : { v: 10 },
          ...(o.flat ? { flat: true } : {}), ...(o.flip ? { flip: true } : {}), ...(o.name ? { name: o.name } : {}),
        } as unknown as HoleFeature;
        if (end === "blind" && !(h.depth.v > 0)) throw new ScriptError("The depth must be above 0");
        if (o.size != null) {
          if (!holeSize(o.size)) throw new ScriptError(`size "${o.size}": use a size of the hole table, e.g. "M6", "M8x1" or "1/4-20 UNC"`);
          h.size = o.size;
          if (kind !== "simple" && kind !== "tapped") h.fit = o.fit ?? "normal";
          applyHoleSize(h);
          if (o.depth != null) h.depth = num(o.depth, "length", "depth");
          const td = (h as { threadDepth?: { v: number } }).threadDepth;
          if (kind === "tapped" && end === "blind" && td && h.depth.v < td.v) throw new ScriptError(`A depth of ${h.depth.v} mm is shallower than the ${td.v} mm thread: give a deeper hole`);
        } else if (kind !== "simple") throw new ScriptError(`A ${kind} hole needs a size, e.g. { kind: "${kind}", size: "M6" }`);
        if (o.diameter != null) h.diameter = num(o.diameter, "length", "diameter");
        else if (o.size == null) throw new ScriptError("Give a diameter or a size");
        if (!(h.diameter.v > 0)) throw new ScriptError("The diameter must be above 0");
        if (pts.some(([x, y]) => [x, y].some(v => typeof v === "string" && !!num(v).expr))) {
          // Centres typed with variables: a position sketch holds them as points tied to the origin, so they follow.
          const sk = add<SketchFeature>({ type: "sketch", plane: planeOf(on), ents: [], rels: [], dims: [], name: `${o.name ?? "Hole"} positions` });
          sketchHandle(sk);
          for (const [x, y] of pts) pinners.get(sk)!(x, y);
          (h as HoleFeature & { sketch?: string }).sketch = sk.id;
        }
        return featureHandle(add(h as never));
      },
      shell(faces: FaceIn | FaceIn[], thickness: NumIn, o: { outward?: boolean; name?: string } = {}) {
        const t = num(thickness, "length", "thickness");
        if (!(t.v > 0)) throw new ScriptError("The thickness must be above 0");
        return featureHandle(add({ type: "shell", thickness: t, faces: facesOf(faces, true), ...(o.outward ? { outward: true } : {}), ...(o.name ? { name: o.name } : {}) } as never));
      },
      draft(faces: FaceIn | FaceIn[], angle: NumIn, o: { plane?: Plane; flip?: boolean; name?: string } = {}) {
        const a = num(angle, "angle", "angle");
        if (!(Math.abs(a.v) > 0 && Math.abs(a.v) < Math.PI / 2)) throw new ScriptError("The draft angle must be between 0 and 90°");
        return featureHandle(add({ type: "draft", plane: planeOf(o.plane ?? "XY"), faces: facesOf(faces), angle: a, ...(o.flip ? { flip: true } : {}), ...(o.name ? { name: o.name } : {}) } as never));
      },
      mirror(plane: Plane, features: FeatIn | FeatIn[] = [], o: { merge?: boolean; name?: string } = {}) {
        const ids = seedsOf(features, true);
        const f = add({ type: "mirror", plane: planeOf(plane), features: ids, ...(ids.length ? {} : { copy: "bodies", merge: o.merge ?? true }), ...(o.name ? { name: o.name } : {}) } as never);
        return featureHandle(f);
      },
      pattern(features: FeatIn | FeatIn[], o: PatternOpts) {
        if (!o || typeof o !== "object") throw new ScriptError("pattern(features, { dir, count, spacing })");
        const count = whole(o.count, "count", 2);
        const f: Record<string, unknown> = { type: "lpattern", features: seedsOf(features), dir: lineOf(o.dir, "dir"), count, spacing: num(o.spacing ?? 10, "length", "spacing") };
        if ((f.spacing as Num).v <= 0) throw new ScriptError("The spacing must be above 0");
        if (o.flip) f.flip = true;
        if (o.dir2 != null) {
          f.dir2 = lineOf(o.dir2, "dir2");
          f.count2 = whole(o.count2 ?? 2, "count2", 1);
          f.spacing2 = num(o.spacing2 ?? 10, "length", "spacing2");
          if (o.flip2) f.flip2 = true;
        }
        if (o.skip) f.skip = o.skip.map(String);
        if (o.name) f.name = o.name;
        return featureHandle(add(f as never));
      },
      circularPattern(features: FeatIn | FeatIn[], o: CircularOpts) {
        if (!o || typeof o !== "object") throw new ScriptError("circularPattern(features, { axis, count })");
        const count = whole(o.count, "count", 2);
        const angle = num(o.angle ?? 360, "angle", "angle");
        if (!(angle.v > 0)) throw new ScriptError("The angle must be above 0");
        const f: Record<string, unknown> = { type: "cpattern", features: seedsOf(features), axis: lineOf(o.axis, "axis"), count, angle, equal: o.equal ?? true };
        if (o.flip) f.flip = true;
        if (o.skip) f.skip = o.skip.map(String);
        if (o.name) f.name = o.name;
        return featureHandle(add(f as never));
      },
      helix(s: SketchHandle | FeatureHandle | string, o: HelixOpts) {
        const sk = sketchOf(s);
        if (!sk.ents.some(e => e.t === "circle")) throw new ScriptError(`${sk.name} has no circle to wind the helix round`);
        const given = (["pitch", "revs", "height"] as const).filter(k => o?.[k] != null);
        if (given.length !== 2) throw new ScriptError("Give two of pitch, revs and height");
        const mode = o.height == null ? "pitchRev" : o.pitch == null ? "heightRev" : "heightPitch";
        const pitch = num(o.pitch ?? 1, "length", "pitch"), height = num(o.height ?? 1, "length", "height");
        const revs = o.revs != null ? numOf(o.revs, "revs") : { v: 1 };
        for (const [k, v] of [["pitch", pitch], ["revs", revs], ["height", height]] as const) if (given.includes(k) && !(v.v > 0)) throw new ScriptError(`${k} must be above 0`);
        // The value left out follows from the other two, as the command shows it.
        if (mode === "pitchRev") height.v = pitch.v * revs.v;
        if (mode === "heightRev") pitch.v = height.v / revs.v;
        if (mode === "heightPitch") revs.v = height.v / pitch.v;
        const f = add({
          type: "helix", sketch: sk.id, mode, pitch, revs, height,
          ...(o.taper != null ? { taper: num(o.taper, "angle", "taper") } : {}), ...(o.start != null ? { start: num(o.start, "angle", "start") } : {}),
          ...(o.clockwise ? { cw: true } : {}), ...(o.reverse ? { reverse: true } : {}), ...(o.name ? { name: o.name } : {}),
        } as never);
        return featureHandle(f);
      },
      sweep(profile: SketchHandle | FeatureHandle | string | { diameter: NumIn }, path: SketchHandle | FeatureHandle | string, o: { cut?: boolean; orient?: "follow" | "normal"; twist?: NumIn; merge?: boolean; name?: string } = {}) {
        const round = profile && typeof profile === "object" && "diameter" in profile;
        const f: Record<string, unknown> = { type: "sweep", op: o.cut ? "cut" : "boss", path: pathOf(path) };
        if (round) {
          const d = num((profile as { diameter: NumIn }).diameter, "length", "diameter");
          if (!(d.v > 0)) throw new ScriptError("The diameter must be above 0");
          f.circular = d;
        } else {
          const sk = sketchOf(profile);
          if (!curves(sk).length) throw new ScriptError(`${sk.name} has no profile`);
          f.profile = sk.id;
        }
        if (o.orient) { if (o.orient !== "follow" && o.orient !== "normal") throw new ScriptError(`orient "${o.orient}": use "follow" or "normal"`); f.orient = o.orient; }
        if (o.twist != null) f.twist = num(o.twist, "angle", "twist");
        if (!o.cut && o.merge === false) f.merge = false;
        if (o.name) f.name = o.name;
        return featureHandle(add(f as never, !!o.cut));
      },
      loft(profiles: (SketchHandle | FeatureHandle | string)[], o: { cut?: boolean; ruled?: boolean; close?: boolean; merge?: boolean; name?: string } = {}) {
        if (!Array.isArray(profiles) || profiles.length < 2) throw new ScriptError("loft([sketch1, sketch2, ...]): two or more profile sketches in order");
        const ids = profiles.map(s => { const sk = sketchOf(s); if (!curves(sk).length) throw new ScriptError(`${sk.name} has no profile`); return sk.id; });
        if (new Set(ids).size !== ids.length) throw new ScriptError("A sketch is given twice");
        if (o.close && ids.length < 3) throw new ScriptError("close needs three or more profiles");
        const f = add({ type: "loft", op: o.cut ? "cut" : "boss", profiles: ids, ...(o.ruled ? { ruled: true } : {}), ...(o.close ? { close: true } : {}), ...(!o.cut && o.merge === false ? { merge: false } : {}), ...(o.name ? { name: o.name } : {}) } as never, !!o.cut);
        return featureHandle(f);
      },
      thread(edge: EdgeRef, o: ThreadOpts = {}) {
        const [e] = edgesOf(edge);
        const f: Record<string, unknown> = { type: "thread", edge: e, ...(o.internal ? { internal: true } : {}), ...(o.modelled ? { modelled: true } : {}) };
        if (o.size != null) {
          const h = holeSize(o.size);
          if (!h) throw new ScriptError(`size "${o.size}": use a size of the hole table, e.g. "M6" or "M8x1"`);
          // Internal: the major diameter; external: the minor one (ISO 68-1, d1 = d − 1.0825 P), as the command.
          Object.assign(f, { size: h.size, pitch: h.pitch, diameter: { v: o.internal ? majorOf(h) : Math.round((majorOf(h) - 1.0825 * h.pitch) * 1000) / 1000 } });
        }
        if (o.diameter != null) f.diameter = num(o.diameter, "length", "diameter");
        if (o.pitch != null) { const p = value(o.pitch, "length", "pitch"); if (!(p > 0)) throw new ScriptError("The pitch must be above 0"); f.pitch = p; }
        if (!f.diameter) throw new ScriptError("Give a size (\"M6\") or a diameter");
        if (o.modelled && !f.pitch) throw new ScriptError("A modelled thread needs a pitch or a size");
        if (o.length != null) { f.length = num(o.length, "length", "length"); if (!((f.length as Num).v > 0)) throw new ScriptError("The length must be above 0"); }
        else { f.length = { v: 10 }; f.upToEnd = true; }
        if (o.chamfer != null) { if (!o.modelled) throw new ScriptError("chamfer is for modelled threads"); f.chamfer = num(o.chamfer, "length", "chamfer"); }
        if (o.name) f.name = o.name;
        return featureHandle(add(f as never));
      },
      axis(ref: EdgeRef | FaceHandle | [Plane, Plane], name?: string) {
        let f: Record<string, unknown>;
        if (Array.isArray(ref)) {
          if (ref.length !== 2) throw new ScriptError("axis([planeA, planeB]): two planes");
          f = { type: "axis", mode: "planes", planes: ref.map(planeOf) };
        } else if (ref && typeof (ref as FaceHandle).face === "string") f = { type: "axis", mode: "cylinder", face: { name: (ref as FaceHandle).face } };
        else if (ref && Array.isArray((ref as EdgeRef).faces)) f = { type: "axis", mode: "edge", edge: edgesOf(ref as EdgeRef)[0] };
        else throw new ScriptError("axis(edge), axis(roundFace) or axis([planeA, planeB])");
        return featureHandle(add({ ...f, ...(name ? { name } : {}) } as never));
      },
      edge(a: FaceHandle | string, b: FaceHandle | string): EdgeRef {
        const n = (x: FaceHandle | string) => (typeof x === "string" ? x : x?.face);
        if (!n(a) || !n(b)) throw new ScriptError("edge(faceA, faceB) takes two faces");
        return { faces: [n(a), n(b)] };
      },
      add(json: Record<string, unknown>, o: { before?: string | FeatureHandle } = {}) {
        if (!json || typeof json !== "object") throw new ScriptError("add() takes a feature object");
        const type = String(json.type);
        if (!FEATURE_TYPES.includes(type)) throw new ScriptError(`Unknown feature type "${type}"`);
        const { id, ...rest } = remap(copy(json));
        const f = add({ ...rest, ...(typeof id === "string" ? { id } : {}) } as never, false, o.before);
        return f.type === "sketch" ? sketchHandle(f as SketchFeature) : featureHandle(f);
      },
      edit(key: string | FeatureHandle, patch: Record<string, unknown>) {
        const f = findF(key);
        if (!patch || typeof patch !== "object") throw new ScriptError("edit() takes an object of values");
        merge(f as unknown as Record<string, unknown>, remap(patch), f.name);
        refreshExprs(D(), unit());
        return featureHandle(f);
      },
      remove(key: string | FeatureHandle, o: { withChildren?: boolean } = {}) {
        const d = D(), f = findF(key);
        const kids = dependants(d, f.id);
        if (kids.length && !o.withChildren) throw new ScriptError(`${f.name} is used by ${kids.map(k => k.name).join(", ")}: remove(name, { withChildren: true }) removes them too`);
        const gone = new Set([f.id, ...kids.map(k => k.id)]);
        const at = d.features.findIndex(g => g.id === f.id);
        d.features = d.features.filter(g => !gone.has(g.id));
        if (d.rollback != null && at < d.rollback) d.rollback = Math.max(0, d.rollback - [...gone].length);
      },
      suppress(key: string | FeatureHandle, on = true) { setSuppressed(D(), findF(key).id, on); },
      rollTo(key: string | FeatureHandle | null) {
        const d = D();
        if (key == null) { d.rollback = null; return; }
        const i = d.features.indexOf(findF(key));
        d.rollback = i + 1 >= d.features.length ? null : i + 1;
      },
      async build(): Promise<BuildInfo> {
        const d = D();
        refreshExprs(d, unit());
        const key = JSON.stringify(d);
        if (box.lastBuild?.key === key) return copy(box.lastBuild.info);
        const info = await host.build(copy(d));
        box.lastBuild = { key, info };
        return copy(info);
      },

      // ---------- analysis (FR-SC-190..194) ----------
      /** The part's studies: name, kind and how many supports and loads each has. */
      studies(): StudyBrief[] { return studyBriefs(D()); },
      /** A study by name (null = none). */
      study(name: string): StudyHandle | null {
        const st = (D().studies ?? []).find(s => s.name === name || s.id === name);
        return st ? studyHandle(st.id) : null;
      },
      /** A new study: "static" (default), "modal", "buckling" or "thermal". Named "Static n" and so on unless a name is given. */
      newStudy(kind: "static" | "modal" | "buckling" | "thermal" = "static", name?: string): StudyHandle {
        if (!SCRIPT_STUDIES.includes(kind)) throw new ScriptError(`newStudy: the kind is one of ${SCRIPT_STUDIES.join(", ")}`);
        const d = D(), list = d.studies ?? (d.studies = []);
        if (name != null && (typeof name !== "string" || !name.trim())) throw new ScriptError("newStudy: the name is a text");
        if (name && list.some(s => s.name === name)) throw new ScriptError(`There is already a study named ${name}`);
        const st = newSimStudy(list, kind);
        if (name) st.name = name.trim();
        list.push(st);
        return studyHandle(st.id);
      },
      /** Removes a study. */
      removeStudy(name: string | StudyHandle) {
        const d = D(), n = typeof name === "string" ? name : name?.name;
        const i = (d.studies ?? []).findIndex(s => s.name === n || s.id === n);
        if (i < 0) throw new ScriptError(`No study named ${n}`);
        d.studies!.splice(i, 1);
      },
      /** Solves a study of the part and gives its main results (N, mm, MPa, Hz, °C, W). Waits for the solve. */
      async solve(study: string | StudyHandle): Promise<StudyResult> {
        const d = D(), n = typeof study === "string" ? study : study?.name;
        if (!(d.studies ?? []).some(s => s.name === n || s.id === n)) throw new ScriptError(`No study named ${n}`);
        if (!host.solve) throw new ScriptError("This run cannot solve studies");
        refreshExprs(d, unit());
        return host.solve(copy(d), String(n));
      },

      // ---------- files (FR-SC-140, FR-SC-141) ----------
      /** Makes a STEP, STL or 3MF file of the part (DXF = a sheet metal flat pattern); saved when the run ends well. */
      async export(format: "step" | "stl" | "3mf" | "dxf", opts?: { name?: string; quality?: "coarse" | "fine" | "xfine" }): Promise<Exported> {
        return exportOf("part", D(), format, opts);
      },
      /** Asks for a STEP, IGES or BREP file and adds it as an Insert part feature. */
      async insert(prompt?: string, opts?: { heal?: boolean; name?: string }): Promise<Handle> {
        D();
        const o = optsOf<{ heal: boolean; name: string }>(opts, ["heal", "name"], "part.insert()");
        if (o.heal != null && typeof o.heal !== "boolean") throw new ScriptError("part.insert(): heal is true or false");
        const r = await askHost({ kind: "model", prompt: promptOf(prompt, "Choose a STEP, IGES or BREP file to insert") }) as { name: string; brep: string; solids: number; faces: number };
        if (!r || typeof r.brep !== "string" || !r.brep) throw new ScriptError("The file holds no body to insert");
        const heal = o.heal ?? !r.solids;
        const f = add<Extract<Feature, { type: "import" }>>({ type: "import", name: o.name, file: String(r.name), brep: r.brep, tol: { v: 0.1 }, ...(heal ? { heal: true } : {}) });
        return featureHandle(f);
      },

      // ---------- geometry queries (FR-SC-110..114) ----------
      owner(ref: FaceHandle | EdgeRef | string): Handle | null {
        const n = refFaces(ref)[0];
        const id = n.split(":")[0];
        const f = D().features.find(g => g.id === id);
        return f ? featureHandle(f) : null;
      },
      drivers(ref: FaceHandle | EdgeRef | string): Driver[] {
        const out: Driver[] = [], seen = new Set<string>();
        const put = (dv: Driver) => { if (!seen.has(dv.name)) { seen.add(dv.name); out.push(dv); } };
        for (const n of refFaces(ref)) for (const dv of driversOf(n)) put(dv);
        return out;
      },
      async faces(filter: FaceFilter = {}): Promise<FaceHandle[]> {
        return pickFaces((await part.build()).faces, filter).map(f => ({ face: f.name }));
      },
      async face(filter: FaceFilter): Promise<FaceHandle> {
        const got = pickFaces((await part.build()).faces, filter);
        if (got.length !== 1) throw new ScriptError(`face(): ${got.length} faces fit${got.length ? ` (${got.slice(0, 6).map(f => f.name).join(", ")}${got.length > 6 ? ", …" : ""})` : ""}; faces() gives them all`);
        return { face: got[0].name };
      },
      async faceInfo(ref: FaceHandle | string): Promise<BuildFace> {
        const n = refFaces(ref)[0];
        const f = (await part.build()).faces.find(g => g.name === n);
        if (!f) throw new ScriptError(`There is no face "${n}" in the built part`);
        return f;
      },
      async adjacent(ref: FaceHandle | string): Promise<FaceHandle[]> {
        const n = refFaces(ref)[0];
        const b = await part.build();
        if (!b.faces.some(f => f.name === n)) throw new ScriptError(`There is no face "${n}" in the built part`);
        const out: string[] = [];
        for (const e of b.edges) {
          const o = e.faces[0] === n ? e.faces[1] : e.faces[1] === n ? e.faces[0] : null;
          if (o && o !== n && !out.includes(o)) out.push(o);
        }
        return out.map(face => ({ face }));
      },
      async measure(a: FaceHandle | string | V3, b: FaceHandle | string | V3): Promise<Measured> {
        const bi = await part.build();
        return measureBetween(geoOf(bi, a), geoOf(bi, b));
      },
    };

    /** Face names a face, edge or name stands for. */
    const refFaces = (ref: FaceHandle | EdgeRef | string): string[] => {
      if (typeof ref === "string") return [ref];
      if (ref && typeof ref === "object") {
        if (typeof (ref as FaceHandle).face === "string") return [(ref as FaceHandle).face];
        const fs = (ref as EdgeRef).faces;
        if (Array.isArray(fs) && fs.length === 2) return [fs[0], fs[1]];
      }
      throw new ScriptError("Give a face ({ face }), an edge ({ faces: [a, b] }) or a face name");
    };
    /** What sets a face's size and place: its sketch curve's dimensions first, then the feature's own values. */
    const driversOf = (face: string): Driver[] => {
      const d = D(), parts = face.split(":");
      const f = d.features.find(g => g.id === parts[0]);
      if (!f) return [];
      const out: Driver[] = [];
      const skId = (f as { sketch?: unknown }).sketch;
      const sk = typeof skId === "string" ? d.features.find((g): g is SketchFeature => g.type === "sketch" && g.id === skId) : undefined;
      const entId = parts[1]?.startsWith("side") ? parts[2] : undefined;
      const ent = sk && entId ? sk.ents.find(e => e.id === entId) : undefined;
      if (sk && ent) {
        const pts = new Set<string>();
        for (const [k, v] of Object.entries(ent)) {
          if (k === "id" || k === "t") continue;
          if (typeof v === "string") pts.add(v);
          else if (Array.isArray(v)) for (const x of v) if (typeof x === "string") pts.add(x);
        }
        const own = sk.dims.filter(dm => !dm.driven && dm.e.includes(ent.id));
        const near = sk.dims.filter(dm => !dm.driven && !dm.e.includes(ent.id) && dm.e.some(x => pts.has(x)));
        for (const dm of [...own, ...near]) {
          const ang = dm.t === "angle";
          out.push({ name: `${dm.name}@${sk.name}`, value: r9(ang ? dm.val.v / DEG : dm.val.v), unit: ang ? "deg" : "mm", ...(dm.val.expr ? { expr: dm.val.expr } : {}) });
        }
      }
      for (const [k, v] of Object.entries(f)) {
        if (!v || typeof v !== "object" || Array.isArray(v) || typeof (v as Num).v !== "number") continue;
        const ang = /angle/i.test(k), n = v as Num;
        out.push({ name: `${k}@${f.name}`, value: r9(ang ? n.v / DEG : n.v), unit: ang ? "deg" : "mm", ...(n.expr ? { expr: n.expr } : {}) });
      }
      return out;
    };

    /** A material by name, other designation ("AISI 1045") or none: near names in the error. */
    const materialOf = (name: string): Material => {
      const all = [...LIBRARY, ...(o.materials ?? userMaterials())], n = name.trim().toLowerCase();
      const byName = all.find(m => m.name.toLowerCase() === n);
      if (byName) return byName;
      const byEq = all.filter(m => m.eq?.split("·").some(e => e.trim().toLowerCase() === n));
      if (byEq.length === 1) return byEq[0];
      if (byEq.length > 1) throw new ScriptError(`"${name}" is more than one material: ${byEq.map(m => m.name).join(", ")}`);
      let found = searchMaterials(all, name).slice(0, 3);
      // No word matches (a typo): the names nearest by spelling, when near enough.
      if (!found.length) {
        const words = (t: string) => t.toLowerCase().split(/[^\p{L}\p{N}.]+/u).filter(Boolean);
        const q = words(name);
        const score = (m: Material) => { const w = words(`${m.name} ${m.eq ?? ""}`); return q.reduce((sum, x) => sum + Math.min(...w.map(y => editDistance(x, y))), 0); };
        found = all.map(m => [m, score(m)] as const).filter(x => x[1] <= 2).sort((a, b) => a[1] - b[1]).slice(0, 3).map(x => x[0]);
      }
      const near = found.map(m => `"${m.name}"`);
      throw new ScriptError(`There is no material "${name}"${near.length ? `: did you mean ${near.join(", ")}?` : ""}`);
    };

    /** Numbers in a patch replace a `Num`'s value (degrees for angle keys); strings with units become expressions. */
    const merge = (into: Record<string, unknown>, patch: Record<string, unknown>, path: string) => {
      for (const [k, v] of Object.entries(patch)) {
        if (k === "id" || k === "type") throw new ScriptError(`${path}: ${k} cannot be changed`);
        const cur = into[k];
        if (v === null) { delete into[k]; continue; } // null takes a value out
        const isNum = cur && typeof cur === "object" && "v" in (cur as object) && typeof (cur as Num).v === "number";
        if (isNum && (typeof v === "number" || typeof v === "string")) into[k] = num(v, /angle/i.test(k) ? "angle" : "length", `${path}.${k}`);
        else if (cur && v && typeof cur === "object" && typeof v === "object" && !Array.isArray(v) && !Array.isArray(cur) && !isNumObj(v)) merge(cur as Record<string, unknown>, v as Record<string, unknown>, `${path}.${k}`);
        else into[k] = copy(v);
      }
    };
    /** A `Num` written out ({ v, expr? }) replaces the old one whole: merging would keep an old expression. */
    const isNumObj = (v: object) => typeof (v as Num).v === "number" && Object.keys(v).every(k => k === "v" || k === "expr");
    const edgesOf = (e: EdgeRef | EdgeRef[]): EdgeRef[] => {
      const es = (Array.isArray(e) ? e : [e]).flat() as EdgeRef[];
      if (!es.length) throw new ScriptError("No edges given");
      for (const x of es) if (!x || !Array.isArray(x.faces) || x.faces.length !== 2) throw new ScriptError("An edge is part.edge(faceA, faceB) or one of feature.edges()");
      return copy(es);
    };

    return part;
  };
  const part = partScope(main);
  const partApis = new WeakMap<PartDoc, ReturnType<typeof partScope>>();
  /** One handle per embedded part document, so `asm.part(x) === asm.part(x)`. */
  const partFor = (d: PartDoc) => {
    let p = partApis.get(d);
    if (!p) { p = partScope({ doc: d, lastBuild: null }); partApis.set(d, p); }
    return p;
  };

  // ---------- the assembly (FR-SC-080..085) ----------

  /** A copy for the kernel, every part's expressions worked out (sub-assemblies too). */
  const asmCopy = (d: AsmDoc): AsmDoc => { const c = copy(d); refreshAll(c); return c; };
  const topAsm = (): AsmDoc => { if (!asmDoc) throw new ScriptError("No assembly is open: call mc.newAsm() first."); return asmDoc; };
  /** One handle per assembly document: the open one and each sub-assembly inside it (FR-SC-174). */
  const asmApis = new WeakMap<AsmDoc, ReturnType<typeof asmScope>>();
  const asmFor = (d: AsmDoc) => { let h = asmApis.get(d); if (!h) { h = asmScope(() => d, false); asmApis.set(d, h); } return h; };
  function asmScope(A: () => AsmDoc, top: boolean) {
    /** A plain number: mm, or degrees for angles. */
    const plain = (x: unknown, what: string): number => {
      if (typeof x !== "number" || !Number.isFinite(x)) throw new ScriptError(`${what} must be a number`);
      return x;
    };
    const v3 = (x: unknown, what: string): V3 => {
      if (!Array.isArray(x) || x.length !== 3) throw new ScriptError(`${what} is [x, y, z]`);
      return [plain(x[0], `${what}[0]`), plain(x[1], `${what}[1]`), plain(x[2], `${what}[2]`)];
    };
    interface CompHandle { id: string; name: string; part: string; ref(face: FaceHandle | string): MateRef; toString(): string }
    const compOf = (c: unknown): Component => {
      const k = typeof c === "string" ? c : (c as CompHandle)?.id;
      const x = A().components.find(y => y.id === k || y.name === k);
      if (!x) throw new ScriptError(`There is no component "${typeof c === "string" ? c : (c as CompHandle)?.name ?? c}"`);
      return x;
    };
    const compHandle = (c: Component): CompHandle => ({
      id: c.id, name: c.name, part: A().parts[c.part]?.name ?? c.part,
      /** A face of this component for a mate or a pattern direction. */
      ref(face: FaceHandle | string): MateRef {
        const name = typeof face === "string" ? face : face?.face;
        if (typeof name !== "string" || !name) throw new ScriptError(`${c.name}.ref(face): give a face, e.g. extrude.face("top")`);
        const entry = A().parts[c.part];
        if (entry?.asm) throw new ScriptError(`${c.name} is a sub-assembly: mate its parts inside it (asm.sub("${entry.name}").mate(...)), or mate to another component`);
        const head = name.split(":")[0];
        if (name.startsWith("@")) {
          // An origin plane or axis, an edge, a vertex, a path or a cam outline (as the app writes them).
          if (!/^@[oevpc]:./.test(name)) throw new ScriptError(`${c.name} has no reference "${name}"`);
          return { comp: c.id, face: name };
        }
        if (entry && !entry.asm && !entry.doc.features.some(f => f.id === head)) throw new ScriptError(`${c.name} has no face "${name}": its part ${entry.name} has no feature "${head}"`);
        return { comp: c.id, face: name };
      },
      toString() { return c.name; },
    });
    const refOf = (r: unknown, what: string): MateRef => {
      const m = r as MateRef;
      if (!m || typeof m.comp !== "string" || typeof m.face !== "string") throw new ScriptError(`${what} is comp.ref(face)`);
      compOf(m.comp);
      return { comp: m.comp, face: m.face };
    };
    /** The embedded part a part handle stands for. */
    const keyOf = (p: unknown): string => {
      const d = A();
      if (typeof p === "string") {
        const k = d.parts[p] ? p : Object.keys(d.parts).find(x => d.parts[x].name === p);
        if (!k) throw new ScriptError(`The assembly has no part "${p}": make one with asm.newPart("${p}")`);
        return k;
      }
      const k = Object.keys(d.parts).find(x => { const e = d.parts[x]; return e.asm ? asmApis.get(e.asm) === p : partApis.get(e.doc) === p; });
      if (!k) throw new ScriptError("This takes a part or sub-assembly of this assembly: asm.newPart(name), asm.part(name), asm.newSub(name) or asm.sub(name)");
      return k;
    };
    const tfOf = (o: { at?: unknown; rotate?: unknown }, old: Tf | null): Tf => {
      const at = o.at != null ? v3(o.at, "at") : old ? [old[3], old[7], old[11]] as V3 : [0, 0, 0] as V3;
      const rot = o.rotate != null ? v3(o.rotate, "rotate") : old ? poseAngles(old) : [0, 0, 0] as V3;
      return fromPose(at, rot);
    };
    /** Components a pattern adds (one per seed and instance past the first), for the BOM. */
    const instances = (d: AsmDoc) => {
      const out: string[] = [];
      for (const pt of d.patterns ?? []) {
        if (pt.suppressed) continue;
        for (const s of pt.seeds) {
          const c = d.components.find(x => x.id === s);
          if (c && !c.suppressed) for (let i = 1; i < pt.count; i++) out.push(c.part);
        }
      }
      return out;
    };

    const asm = {
      get name() { return A().name; },
      set name(v: string) { A().name = String(v); },
      parts() {
        const d = A();
        return Object.entries(d.parts).map(([key, e]) => ({ key, name: e.name, uses: d.components.filter(c => c.part === key).length, sub: !!e.asm }));
      },
      newPart(name = "Part1") {
        const d = A();
        const pd = newPart(String(name));
        const key = uid("p_");
        d.parts[key] = { name: pd.name, file: `${pd.name}.mcadprt`, doc: pd };
        return partFor(pd);
      },
      /** A part inside the assembly from a whole part document (as `json()` of a part gives it), e.g. from a recording. */
      addPart(json: unknown) {
        const d = A();
        const pd = copy(json) as PartDoc;
        if (!pd || typeof pd !== "object" || !Array.isArray(pd.features) || typeof pd.name !== "string") throw new ScriptError("addPart(json) takes a part document: part.json()");
        if (Object.values(d.parts).some(e => e.name === pd.name)) throw new ScriptError(`There is already a part or sub-assembly "${pd.name}"`);
        check(pd);
        if (!pd.id || Object.values(d.parts).some(e => !e.asm && e.doc.id === pd.id)) pd.id = newPart(pd.name).id;
        d.parts[uid("p_")] = { name: pd.name, file: `${pd.name}.mcadprt`, doc: pd };
        return partFor(pd);
      },
      part(key: string) {
        const e = A().parts[keyOf(key)];
        if (e.asm) throw new ScriptError(`${e.name} is a sub-assembly: use asm.sub("${e.name}")`);
        return partFor(e.doc);
      },
      /** A new sub-assembly kept inside this one (FR-SC-174): build it like an assembly, then insert it; it moves as one. */
      newSub(name = "SubAssembly1") {
        const d = A(), n = String(name);
        if (Object.values(d.parts).some(e => e.name === n)) throw new ScriptError(`There is already a part or sub-assembly "${n}"`);
        const sub: AsmDoc = { schema: 1, kind: "assembly", id: uid("a_"), name: n, units: { ...d.units }, components: [], parts: {} };
        d.parts[uid("p_")] = { name: n, file: `${n}.mcadasm`, doc: newPart(n), asm: sub };
        return asmFor(sub);
      },
      /** A sub-assembly of this one, by name. */
      sub(key: string) {
        const e = A().parts[keyOf(key)];
        if (!e.asm) throw new ScriptError(`${e.name} is a part: use asm.part("${e.name}")`);
        return asmFor(e.asm);
      },
      components() {
        return A().components.map(c => ({ id: c.id, name: c.name, part: A().parts[c.part]?.name ?? c.part, fixed: !!c.fixed, suppressed: !!c.suppressed, at: [c.tf[3], c.tf[7], c.tf[11]] as V3 }));
      },
      component(key: string) { return compHandle(compOf(key)); },
      insert(p: unknown, o: { at?: V3; rotate?: V3; fixed?: boolean; name?: string } = {}) {
        const d = A(), key = keyOf(p), base = d.parts[key].name;
        const n = d.components.filter(c => c.name.startsWith(`${base}<`)).length + 1;
        const first = !d.components.length;
        const name = o.name != null ? String(o.name) : `${base}<${n}>`;
        if (d.components.some(c => c.name === name)) throw new ScriptError(`There is already a component "${name}"`);
        const c: Component = { id: uid("c_"), name, part: key, tf: tfOf(o, null), ...(o.fixed ?? first ? { fixed: true } : {}) };
        d.components.push(c);
        return compHandle(c);
      },
      move(comp: unknown, o: { at?: V3; rotate?: V3 }) {
        const c = compOf(comp);
        if (!o || (o.at == null && o.rotate == null)) throw new ScriptError("move(comp, { at, rotate })");
        c.tf = tfOf(o, c.tf);
      },
      rename(comp: unknown, name: string) {
        const d = A(), c = compOf(comp), n = String(name ?? "").trim();
        if (!n) throw new ScriptError("rename(component, name): give a name");
        if (d.components.some(x => x !== c && x.name === n)) throw new ScriptError(`There is already a component "${n}"`);
        c.name = n;
      },
      fix(comp: unknown, on = true) { const c = compOf(comp); if (on) c.fixed = true; else delete c.fixed; },
      suppress(comp: unknown, on = true) { const c = compOf(comp); if (on) c.suppressed = true; else delete c.suppressed; },
      /** Puts another part or sub-assembly in a component's place (FR-SC-173); mates whose faces the new one lacks go. */
      replace(comp: unknown, p: unknown) {
        const d = A(), c = compOf(comp), key = keyOf(p), old = c.part;
        if (key === old) return { lost: [] as string[] };
        const e = d.parts[key];
        const has = (r?: MateRef) => !r || r.comp !== c.id || r.face.startsWith("@o:") || (!e.asm && e.doc.features.some(f => f.id === r.face.split(":")[0]));
        const lost = (d.mates ?? []).filter(m => !has(m.a) || !has(m.b) || !has(m.c) || !has(m.d)).map(m => m.name);
        if (d.mates) d.mates = d.mates.filter(m => !lost.includes(m.name));
        if (d.patterns) d.patterns = d.patterns.filter(pt => { const ok = has(pt.dir ?? undefined); if (!ok) lost.push(pt.name); return ok; });
        c.part = key;
        if (!d.components.some(x => x.part === old)) delete d.parts[old];
        return { lost };
      },
      remove(comp: unknown) {
        const d = A(), c = compOf(comp);
        d.components = d.components.filter(x => x.id !== c.id);
        const uses = (r?: MateRef) => r?.comp === c.id;
        if (d.mates) d.mates = d.mates.filter(m => !uses(m.a) && !uses(m.b) && !uses(m.c) && !uses(m.d));
        if (d.patterns) d.patterns = d.patterns.map(pt => ({ ...pt, seeds: pt.seeds.filter(s => s !== c.id) })).filter(pt => pt.seeds.length && !uses(pt.dir ?? undefined));
        if (!d.components.some(x => x.part === c.part)) delete d.parts[c.part];
      },
      mate(type: MateType, a: unknown, b: unknown, o?: number | { value?: number; flip?: boolean; align?: "aligned" | "anti"; name?: string }) {
        const d = A();
        if (!SCRIPT_MATES.includes(type)) throw new ScriptError(`Mate type "${type}": use ${SCRIPT_MATES.join(", ")}`);
        const ra = refOf(a, "The first face"), rb = refOf(b, "The second face");
        if (ra.comp === rb.comp) throw new ScriptError("A mate joins two different components");
        const opt = typeof o === "number" ? { value: o } : o ?? {};
        if (opt.align != null && opt.align !== "aligned" && opt.align !== "anti") throw new ScriptError(`align "${opt.align}": use "aligned" or "anti"`);
        d.mates ??= [];
        const name = opt.name != null ? String(opt.name) : mateName(d.mates, type);
        if (d.mates.some(m => m.name === name)) throw new ScriptError(`There is already a mate "${name}"`);
        const m: Mate = { id: uid("m_"), name, type, a: ra, b: rb, // Which of the two counts follows from the references (`alignField`).
          ...(opt.align ? { align: opt.align, way: opt.align } : {}) };
        if (type === "distance" || type === "angle") {
          if (opt.value == null) throw new ScriptError(`A ${type} mate needs a value (${type === "angle" ? "degrees" : "mm"})`);
          const v = plain(opt.value, "value");
          m.value = type === "angle" ? v * DEG : v;
          if (opt.flip) m.flip = true;
        }
        if (type === "lock") m.rel = compose(invert(compOf(ra.comp).tf), compOf(rb.comp).tf);
        d.mates.push(m);
        return { id: m.id, name: m.name, type: m.type };
      },
      pattern(seeds: unknown, o: { kind?: "linear" | "circular"; dir?: MateRef; count?: number; spacing?: number; equal?: boolean; flip?: boolean; name?: string } = {}) {
        const d = A();
        const ss = (Array.isArray(seeds) ? seeds : [seeds]).map(x => compOf(x).id);
        if (!ss.length) throw new ScriptError("pattern() needs a component to repeat");
        const kind = o.kind ?? "linear";
        if (kind !== "linear" && kind !== "circular") throw new ScriptError(`kind "${kind}": use "linear" or "circular"`);
        const count = Math.round(plain(o.count ?? 2, "count"));
        if (!(count >= 2 && count <= 1000)) throw new ScriptError("count: 2 to 1000 instances, the seed included");
        if (o.dir == null) throw new ScriptError(`pattern(): give dir, a face of a component (${kind === "linear" ? "its normal" : "a round face's axis"})`);
        const dir = refOf(o.dir, "dir");
        const sp = plain(o.spacing ?? (kind === "circular" ? 360 / count : 10), "spacing");
        const n = (d.patterns ?? []).filter(x => x.kind === kind).length + 1;
        const pt: CompPattern = { id: uid("cp_"), name: o.name != null ? String(o.name) : kind === "circular" ? `CircPattern${n}` : `LinearPattern${n}`, kind, seeds: ss, dir, count, spacing: kind === "circular" ? sp * DEG : sp, ...(o.equal ? { equal: true } : {}), ...(o.flip ? { flip: true } : {}) };
        (d.patterns ??= []).push(pt);
        return { id: pt.id, name: pt.name, type: "pattern" };
      },
      mates() { return (A().mates ?? []).map(m => ({ id: m.id, name: m.name, type: m.type, a: { ...m.a }, b: { ...m.b }, suppressed: !!m.suppressed })); },
      removeMate(key: string) {
        const d = A(), n = (d.mates ?? []).length;
        d.mates = (d.mates ?? []).filter(m => m.id !== key && m.name !== key);
        if (d.mates.length === n) throw new ScriptError(`There is no mate "${key}"`);
      },
      suppressMate(key: string, on = true) {
        const m = (A().mates ?? []).find(x => x.id === key || x.name === key);
        if (!m) throw new ScriptError(`There is no mate "${key}"`);
        if (on) m.suppressed = true; else delete m.suppressed;
      },
      suppressPattern(key: string, on = true) {
        const q = (A().patterns ?? []).find(x => x.id === key || x.name === key);
        if (!q) throw new ScriptError(`There is no pattern "${key}"`);
        if (on) q.suppressed = true; else delete q.suppressed;
      },
      removePattern(key: string) {
        const d = A(), n = (d.patterns ?? []).length;
        d.patterns = (d.patterns ?? []).filter(x => x.id !== key && x.name !== key);
        if (d.patterns.length === n) throw new ScriptError(`There is no pattern "${key}"`);
      },
      bom() {
        const d = A(), qty = new Map<string, number>();
        const used = [...d.components.filter(c => !c.suppressed).map(c => c.part), ...instances(d)];
        for (const k of used) qty.set(k, (qty.get(k) ?? 0) + 1);
        return [...qty].map(([k, q], i) => ({ item: i + 1, name: d.parts[k]?.name ?? k, qty: q }));
      },
      json() { return copy(A()); },
      /** Solves the mates as the app does and weighs the assembly (FR-SC-170, FR-SC-171); the solved places are kept. */
      async build(): Promise<AsmBuildInfo> {
        const d = A();
        if (!host.buildAsm) throw new ScriptError("Assemblies cannot be built here");
        const r = await host.buildAsm(asmCopy(d), { interference: false, touch: false });
        for (const c of d.components) if (r.tfs[c.id]) c.tf = r.tfs[c.id];
        if (r.mates) d.mates = r.mates;
        return r.info;
      },
      /** Overlapping components after the solve (FR-SC-172): pairs by name with the shared volume in mm³; `touch` also lists pairs that only touch. */
      async interference(opts: { touch?: boolean } = {}): Promise<{ a: string; b: string; volume: number }[]> {
        const d = A();
        if (!host.buildAsm) throw new ScriptError("Assemblies cannot be built here");
        const r = await host.buildAsm(asmCopy(d), { interference: true, touch: !!opts.touch });
        for (const c of d.components) if (r.tfs[c.id]) c.tf = r.tfs[c.id];
        return r.info.interference ?? [];
      },
      /** Makes a STEP, STL or 3MF file of the assembly; saved when the run ends well (FR-SC-140). */
      async export(format: "step" | "stl" | "3mf", opts?: { name?: string; quality?: "coarse" | "fine" | "xfine" }): Promise<Exported> {
        const d = A();
        for (const e of Object.values(d.parts)) if (!e.asm) refreshExprs(e.doc, "mm");
        return exportOf("asm", d, format, opts);
      },
    };
    return asm;
  }
  const asm = asmScope(topAsm, true);

  // ---------- a drawing (FR-SC-086, SC4b) ----------
  // The sandbox has no drawing kernel: the run records what to make, and the page makes the drawing after it.
  let drawingReq: DrawingRequest | null = null;
  const labels = o.drawing?.labels ?? DEFAULT_LABELS, openDrw = o.drawing?.open ?? null;
  const fileName = (n: unknown, ext: string) => {
    if (n == null) return undefined;
    if (typeof n !== "string" || !n.trim() || /[\\/:*?"<>|]/.test(n)) throw new ScriptError(`A file name is text without \\ / : * ? " < > |`);
    return n.trim().toLowerCase().endsWith(ext) ? n.trim() : `${n.trim()}${ext}`;
  };
  const exportsOf = (req: DrawingRequest) => ({
    /** Saves the drawing as PDF once its views are made (all sheets). */
    exportPdf(name?: string) { req.exports.push({ kind: "pdf", name: fileName(name, ".pdf") }); return this; },
    /** Saves the sheet as DXF (AutoCAD 2000) once its views are made. */
    exportDxf(name?: string) { req.exports.push({ kind: "dxf", name: fileName(name, ".dxf") }); return this; },
    json() { return copy(req); },
  });
  const drawing = (opts: Partial<Omit<DrawingRequest, "exports" | "ops" | "open">> = {}) => {
    if (openDrw) throw new ScriptError("A drawing is open: change it with mc.activeDrawing, or close it to make a new one");
    if (drawingReq) throw new ScriptError("A macro makes one drawing per run");
    const of = opts.of ?? (asmDoc ? "asm" : "part");
    if (of !== "part" && of !== "asm") throw new ScriptError(`of "${of}": use "part" or "asm"`);
    if (of === "asm" ? !asmDoc : !main.doc) throw new ScriptError(of === "asm" ? "There is no assembly to draw: open one or call mc.newAsm() first" : "There is no part to draw: open one or call mc.newPart() first");
    const size = opts.size ?? "A3";
    if (!SHEET_SIZES.includes(size)) throw new ScriptError(`size "${size}": use ${SHEET_SIZES.join(", ")}`);
    const format = opts.format ?? (size.startsWith("ANSI") ? "ansi" : "iso");
    if (format !== "iso" && format !== "ansi" && format !== "gost") throw new ScriptError(`format "${format}": use "iso", "ansi" or "gost"`);
    const projection = opts.projection ?? (format === "ansi" ? "third" : "first");
    if (projection !== "first" && projection !== "third") throw new ScriptError(`projection "${projection}": use "first" or "third"`);
    const views = opts.views ?? "standard";
    if (views !== "standard" && views !== "none") throw new ScriptError(`views "${views}": use "standard" or "none"`);
    const text = (x: unknown, what: string) => { if (x != null && typeof x !== "string") throw new ScriptError(`${what} must be text`); return x as string | undefined; };
    const req: DrawingRequest = { of, size, format, projection, views, exports: [], ops: [] };
    for (const k of ["name", "title", "number", "material", "author"] as const) { const v = text(opts[k], k); if (v) req[k] = v; }
    drawingReq = req;
    // The page names the standard views like File ▸ New drawing does: label 1, 2, 3 on an empty drawing.
    const sheet = { name: "Sheet1", size, views: views === "standard" ? [
      { name: `${labels.view}1`, kind: "model" as const, orient: "front" },
      { name: `${labels.view}2`, kind: "projected" as const, of: `${labels.view}1` },
      { name: `${labels.view}3`, kind: "projected" as const, of: `${labels.view}1` },
    ] : [] };
    const st: DrawState = { of, sheets: [sheet], sheet: 0, letters: new Set(), ops: req.ops, labels };
    return drawingHandle(st, { get of() { return req.of; }, get name() { return req.name ?? null; }, get projection() { return req.projection; }, ...exportsOf(req) });
  };
  /** The drawing open on screen (FR-SC-150), one handle per run; null when none is open. */
  let active: ReturnType<typeof drawingHandle> | null = null;
  const activeDrawing = () => {
    if (!openDrw) return null;
    if (active) return active;
    const req: DrawingRequest = { of: openDrw.of === "asm" ? "asm" : "part", size: "A3", format: "iso", projection: openDrw.projection, views: "none", exports: [], ops: [], open: true };
    drawingReq = req;
    const st: DrawState = { of: openDrw.of, sheets: copy(openDrw.sheets), sheet: openDrw.sheet, letters: new Set(openDrw.letters), ops: req.ops, labels };
    active = drawingHandle(st, { get of() { return openDrw.of; }, get name() { return openDrw.name as string | null; }, get projection() { return openDrw.projection; }, ...exportsOf(req) });
    return active;
  };

  // ---------- questions (FR-SC-142) ----------
  const ask = {
    /** Asks for a number: plain or with a unit ("2 in", "30 deg"); gives mm, degrees, or a plain number with unit "none". */
    async value(prompt: string, def?: number, opts?: { unit?: "mm" | "deg" | "none"; min?: number; max?: number }): Promise<number> {
      const o = optsOf<{ unit: string; min: number; max: number }>(opts, ["unit", "min", "max"], "ask.value()");
      const u = o.unit ?? "mm";
      if (u !== "mm" && u !== "deg" && u !== "none") throw new ScriptError(`ask.value(): unit "${String(u)}": use "mm", "deg" or "none"`);
      for (const [k, v] of [["default", def], ["min", o.min], ["max", o.max]] as const) if (v != null && (typeof v !== "number" || !Number.isFinite(v))) throw new ScriptError(`ask.value(): ${k} must be a number`);
      if (o.min != null && o.max != null && o.min > o.max) throw new ScriptError("ask.value(): min is above max");
      const q: AskRequest = { kind: "value", prompt: promptOf(prompt), unit: u, ...(def != null ? { def } : {}), ...(o.min != null ? { min: o.min } : {}), ...(o.max != null ? { max: o.max } : {}) };
      const v = await askHost(q);
      if (typeof v !== "number" || !Number.isFinite(v)) throw new ScriptError("The answer is not a number");
      return v;
    },
    /** Asks for a line of text. */
    async text(prompt: string, def?: string): Promise<string> {
      if (def != null && typeof def !== "string") throw new ScriptError("ask.text(): the default is text");
      return String(await askHost({ kind: "text", prompt: promptOf(prompt), ...(def != null ? { def } : {}) }));
    },
    /** Asks for one of the given options; gives the option. */
    async choice(prompt: string, options: string[], def?: string): Promise<string> {
      if (!Array.isArray(options) || options.length < 2 || options.length > 50 || options.some(x => typeof x !== "string" || !x.trim())) throw new ScriptError("ask.choice(): give 2 to 50 options as texts");
      if (new Set(options).size !== options.length) throw new ScriptError("ask.choice(): an option is listed twice");
      if (def != null && !options.includes(def)) throw new ScriptError(`ask.choice(): the default "${String(def)}" is not one of the options`);
      const v = await askHost({ kind: "choice", prompt: promptOf(prompt), options: [...options], ...(def != null ? { def } : {}) });
      if (!options.includes(v as string)) throw new ScriptError("The answer is not one of the options");
      return v as string;
    },
    /** Asks a yes or no question; gives true for Yes. */
    async yesNo(prompt: string): Promise<boolean> {
      return (await askHost({ kind: "yesno", prompt: promptOf(prompt) })) === true;
    },
    /** Asks to pick faces or edges in the view; gives them like `mc.selection()`. */
    async pick(prompt: string, opts?: { kind?: "face" | "edge" | "any"; count?: number }): Promise<{ faces: FaceHandle[]; edges: EdgeRef[] }> {
      const o = optsOf<{ kind: string; count: number }>(opts, ["kind", "count"], "ask.pick()");
      const what = o.kind ?? "face";
      if (what !== "face" && what !== "edge" && what !== "any") throw new ScriptError(`ask.pick(): kind "${String(what)}": use "face", "edge" or "any"`);
      const count = o.count ?? 1;
      if (typeof count !== "number" || !Number.isInteger(count) || count < 1 || count > 100) throw new ScriptError("ask.pick(): count is a whole number from 1 to 100");
      if (!main.doc) throw new ScriptError("ask.pick(): picking works on a part; open one or call mc.newPart() first");
      const r = await askHost({ kind: "pick", prompt: promptOf(prompt), what, count }) as Selection;
      const faces = Array.isArray(r?.faces) ? r.faces.filter(x => typeof x === "string") : [];
      const edges = Array.isArray(r?.edges) ? r.edges.filter(e => Array.isArray(e) && e.length === 2) : [];
      return { faces: faces.map(face => ({ face })), edges: edges.map(e => ({ faces: [String(e[0]), String(e[1])] as [string, string] })) };
    },
    /** Asks for a text file (CSV, TXT, JSON or TSV, at most 5 MB); gives its name and text. */
    async file(prompt?: string, opts?: { accept?: string[] }): Promise<TextFile> {
      const o = optsOf<{ accept: string[] }>(opts, ["accept"], "ask.file()");
      const acc = (o.accept ?? [...TEXT_FILES]).map(x => typeof x === "string" ? x.replace(/^\./, "").toLowerCase() : x);
      if (!Array.isArray(acc) || !acc.length || acc.some(x => !(TEXT_FILES as readonly unknown[]).includes(x))) throw new ScriptError(`ask.file(): accept lists ${TEXT_FILES.map(x => `"${x}"`).join(", ")}`);
      const r = await askHost({ kind: "file", prompt: promptOf(prompt, "Choose a file to read"), accept: acc as string[] }) as TextFile;
      if (!r || typeof r.text !== "string") throw new ScriptError("The file could not be read");
      return { name: String(r.name), text: r.text };
    },
  };

  // ---------- the vault (SC12c) ----------
  const acts: VaultActs = {};
  const vaultAsk = async (r: VaultOp): Promise<unknown> => {
    if (!host.vault) throw new ScriptError("The vault cannot be read here");
    return host.vault(r);
  };
  const refText = (ref: unknown, what: string) => {
    if (typeof ref === "object" && ref && typeof (ref as { id?: unknown }).id === "string") return (ref as { id: string }).id;
    if (typeof ref !== "string" || !ref.trim()) throw new ScriptError(`vault.${what}(): name the file by its path, name or id`);
    return ref;
  };
  const vi = o.vault;
  const vault = vi ? Object.freeze({
    name: vi.name,
    user: vi.user,
    /** The vault file of the document on screen, or null. */
    current: vi.current ? Object.freeze({ ...vi.current, card: Object.freeze({ ...vi.current.card }) }) as VaultFileInfo : null,
    /** Files the vault's search finds (FR-SC-181). */
    async search(q: string | VaultSearch): Promise<VaultFileInfo[]> { return await vaultAsk({ op: "search", q: q as VaultSearch }) as VaultFileInfo[]; },
    /** Every file in a folder and the folders below it; all files with no folder. */
    async files(folder = ""): Promise<VaultFileInfo[]> {
      if (typeof folder !== "string") throw new ScriptError("vault.files(): the folder is a text");
      return await vaultAsk({ op: "files", folder }) as VaultFileInfo[];
    },
    /** One file by id, path or file name (FR-SC-182). */
    async file(ref: string): Promise<VaultFileInfo> { return await vaultAsk({ op: "file", ref: refText(ref, "file") }) as VaultFileInfo; },
    /** The file's versions, oldest first. */
    async history(ref: string): Promise<VaultVersion[]> { return await vaultAsk({ op: "history", ref: refText(ref, "history") }) as VaultVersion[]; },
    /** The files whose latest version uses this one, up to the top. */
    async whereUsed(ref: string): Promise<VaultTree[]> { return await vaultAsk({ op: "whereUsed", ref: refText(ref, "whereUsed") }) as VaultTree[]; },
    /** The files this one uses, at the versions it was checked in with. */
    async contains(ref: string): Promise<VaultTree[]> { return await vaultAsk({ op: "contains", ref: refText(ref, "contains") }) as VaultTree[]; },
    /** Checks the document on screen out when the run ends well (FR-SC-183). */
    checkOut() {
      const c = vi.current;
      if (!c) throw new ScriptError("vault.checkOut(): the document on screen is not a vault file");
      if (c.checkedOutBy && !c.mine) throw new ScriptError(`vault.checkOut(): ${c.path} is checked out by ${c.checkedOutBy}`);
      if (c.mine) return false;
      if (!vi.canCheckOut) throw new ScriptError(`vault.checkOut(): a file in the state ${c.state} cannot be checked out`);
      if (!vi.latestShown) throw new ScriptError(`vault.checkOut(): the vault has a newer version of ${c.path} than the one on screen; get the latest first`);
      acts.checkOut = true;
      return true;
    },
    /** Checks the document on screen in after the run's changes (FR-SC-184). */
    checkIn(comment = "", opts?: { keep?: boolean }) {
      const c = vi.current;
      if (!c) throw new ScriptError("vault.checkIn(): the document on screen is not a vault file");
      if (typeof comment !== "string") throw new ScriptError("vault.checkIn(): the comment is a text");
      const k = optsOf<{ keep: boolean }>(opts, ["keep"], "vault.checkIn()");
      if (!c.mine && !acts.checkOut) throw new ScriptError(c.checkedOutBy ? `vault.checkIn(): ${c.path} is checked out by ${c.checkedOutBy}` : "vault.checkIn(): check the file out first (vault.checkOut())");
      if (vi.commentRequired && !comment.trim()) throw new ScriptError("vault.checkIn(): this vault needs a comment for every check-in");
      acts.checkIn = { comment: comment.trim(), keep: !!k.keep };
    },
  }) : null;

  const mc = {
    apiVersion: API_VERSION,
    ask,
    /** The vault open in the app (SC12c), or null. */
    vault,
    drawing,
    /** The drawing open on screen (FR-SC-150), or null: read its sheets and views, add views, dimensions, notes, balloons. */
    get activeDrawing() { return activeDrawing(); },
    version: o.version,
    get units() { return main.doc?.units.length ?? asmDoc?.units.length ?? "mm"; },
    get part() { return main.doc ? part : null; },
    get asm() { return asmDoc ? asm : null; },
    newPart(name = "Part1") {
      if (openDrw) throw new ScriptError("A drawing is open: close it to work on parts (mc.activeDrawing changes the drawing)");
      if (asmDoc) throw new ScriptError("An assembly is open: make parts with mc.asm.newPart(name)");
      main.doc = newPart(String(name));
      main.lastBuild = null;
      isNew = true;
      return part;
    },
    newAsm(name = "Assembly1") {
      if (openDrw) throw new ScriptError("A drawing is open: close it to work on assemblies (mc.activeDrawing changes the drawing)");
      asmDoc = { schema: 1, kind: "assembly", id: uid("a_"), name: String(name), units: { length: "mm", decimals: 2 }, components: [], parts: {} };
      asmNew = true;
      return asm;
    },
    log: (...a: unknown[]) => o.log("log", a.map(show).join(" ")),
    /** A plugin command's parameter values by id (FR-SC-073); empty for a macro. Lengths are mm, angles degrees. */
    params: Object.freeze({ ...(o.params ?? {}) }) as Readonly<Record<string, number | string | boolean>>,
    /** The event that started this run (FR-SC-144): `{ kind: "open" | "save" | "vars", part, file?, vars? }`; null when run by hand. */
    event: o.event ? Object.freeze({ ...o.event, ...(o.event.vars ? { vars: Object.freeze([...o.event.vars]) } : {}) }) : null,
    /** What was picked in the view when the run started (FR-SC-064): faces by name, edges as edge references. */
    selection() {
      const s = o.selection ?? { faces: [], edges: [] };
      return { faces: s.faces.map(face => ({ face })), edges: s.edges.map(e => ({ faces: [e[0], e[1]] as [string, string] })) };
    },
    /** Marks the user drew on the model with the Assistant's pen (FR-AIV-014), numbered from 1; [] when none. */
    marks() {
      return (o.selection?.marks ?? []).map(m => JSON.parse(JSON.stringify(m)) as import("../ai/visual/marks").Mark);
    },
  };

  return {
    mc,
    /** The drawing the run asked for (FR-SC-086), or null. */
    drawingRequest: () => drawingReq,
    /** Check out / check in the run asked for (FR-SC-183/184). */
    vaultActs: (): VaultActs | null => (acts.checkOut || acts.checkIn ? { ...acts } : null),
    /** The working copy, checked (FR-SC-045), or null when there is none. */
    finish(): { doc: PartDoc; isNew: boolean } | null {
      const d = main.doc;
      if (!d) return null;
      refreshExprs(d, "mm");
      check(d);
      return { doc: d, isNew };
    },
    /** The assembly working copy, its parts checked, or null when there is none. */
    finishAsm(): { doc: AsmDoc; isNew: boolean } | null {
      if (!asmDoc) return null;
      refreshAll(asmDoc, true);
      return { doc: asmDoc, isNew: asmNew };
    },
  };
}

/** Works out every part's expressions in an assembly and its sub-assemblies; `named` also names entries after their documents and checks them. */
function refreshAll(d: AsmDoc, named = false, depth = 0) {
  if (depth > 8) return;
  for (const e of Object.values(d.parts)) {
    if (e.asm) { refreshAll(e.asm, named, depth + 1); if (named) e.name = e.asm.name; continue; }
    refreshExprs(e.doc, "mm");
    if (named) { check(e.doc); e.name = e.doc.name; }
  }
}

/** How the console writes a value. */
export function show(v: unknown): string {
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : String(+v.toPrecision(10));
  if (typeof v === "string") return v;
  if (v === undefined) return "undefined";
  if (v instanceof Error) return v.message;
  try {
    const s = JSON.stringify(v, (_k, x) => (typeof x === "number" && !Number.isInteger(x) ? +x.toPrecision(10) : x));
    return s === undefined ? String(v) : s.length > 4000 ? s.slice(0, 4000) + "…" : s;
  } catch { return String(v); }
}

/** FR-SC-045: a document the app can take. */
export function check(doc: PartDoc) {
  const ids = new Set<string>();
  for (const f of doc.features) {
    if (!FEATURE_TYPES.includes(f.type)) throw new ScriptError(`Unknown feature type "${f.type}"`);
    if (ids.has(f.id)) throw new ScriptError(`Two features have the id "${f.id}"`);
    ids.add(f.id);
  }
  for (const f of doc.features) {
    const s = (f as { sketch?: unknown }).sketch;
    if (typeof s === "string" && f.type !== "sketch" && !ids.has(s)) throw new ScriptError(`${f.name} uses a sketch that is not in the part`);
  }
  if (doc.rollback != null && (doc.rollback < 0 || doc.rollback > doc.features.length)) doc.rollback = null;
}

/** FR-SC-045 for assemblies: every component names a part, mates and patterns name components, parts are checked. */
export function checkAsm(d: AsmDoc) {
  if (!d || d.kind !== "assembly" || !Array.isArray(d.components) || !d.parts || typeof d.parts !== "object") throw new ScriptError("The assembly is not one the app can open");
  const ids = new Set<string>();
  for (const c of d.components) {
    if (ids.has(c.id)) throw new ScriptError(`Two components have the id "${c.id}"`);
    ids.add(c.id);
    if (!d.parts[c.part]) throw new ScriptError(`${c.name} uses a part that is not in the assembly`);
    if (!Array.isArray(c.tf) || c.tf.length !== 12 || !c.tf.every(Number.isFinite)) throw new ScriptError(`${c.name} has no valid placement`);
  }
  for (const m of d.mates ?? []) for (const r of [m.a, m.b]) if (r.comp !== ASM_HOME && !ids.has(r.comp) && !r.comp.includes("~") && !r.comp.includes("/")) throw new ScriptError(`${m.name} names a component that is not in the assembly`);
  for (const e of Object.values(d.parts)) if (e.asm) checkAsm(e.asm); else check(e.doc);
}

/** What a run changed in an assembly: components added, changed and removed (mates and patterns count as changes). */
export function asmSummary(before: AsmDoc | null, after: AsmDoc): { added: number; changed: number; removed: number } {
  const old = new Map((before?.components ?? []).map(c => [c.id, JSON.stringify(c)]));
  let added = 0, changed = 0;
  for (const c of after.components) {
    const o = old.get(c.id);
    if (o == null) added++; else if (o !== JSON.stringify(c)) changed++;
    old.delete(c.id);
  }
  const rest = (d: AsmDoc | null) => JSON.stringify([d?.mates ?? [], d?.patterns ?? [], Object.values(d?.parts ?? {}).map(e => e.doc)]);
  if (!added && !changed && !old.size && rest(before) !== rest(after)) changed = 1;
  return { added, changed, removed: old.size };
}

/** A short line on what a run changed: "2 features added, 1 changed". */
export function changeSummary(before: PartDoc | null, after: PartDoc): { added: number; changed: number; removed: number } {
  // Features and studies (SC12d) both count: a macro that only adds a study still says it changed something.
  const items = (d: PartDoc | null) => [...(d?.features ?? []), ...(d?.studies ?? []).map(s => ({ ...s, id: `study:${s.id}` }))];
  const old = new Map(items(before).map(f => [f.id, JSON.stringify(f)]));
  let added = 0, changed = 0;
  for (const f of items(after)) {
    const o = old.get(f.id);
    if (o == null) added++;
    else if (o !== JSON.stringify(f)) changed++;
    old.delete(f.id);
  }
  return { added, changed, removed: old.size };
}

export type { FaceRef };
