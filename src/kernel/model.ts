// Feature evaluation with the full OpenCASCADE kernel (FRS sections 6.3, 9, 9.14).
//
// Runs in the kernel worker. Each feature turns the previous body into a new
// one. Faces carry persistent names: an extruded or revolved face is named after
// the feature and the sketch curve it was swept from (`f3:side:e7`), caps
// `f3:start`/`f3:end`, fillet faces `f5:fillet:<n>`; booleans and fillets pass
// names on through OCCT's Modified() history. Edges are referenced as the edge
// between two named faces, so a fillet stays on "the edge between side e1 and
// side e2" when sizes change.
//
// Works on a raw emscripten instance (`oc: any`), like occ.ts.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { expandCustom, foldStatuses, hasCustom } from "../model/custom";
import { FEATURE_KERNEL_FAILED, occtText } from "./kernelError";
import { areaOf, joinMass, massOf, optimalBox, seedMass, stateAt } from "./memo";
import type { V2, SkEnt } from "../model/types";
import { placePlane, PlaneError, type PlaneCond, type RefGeo } from "../refPlane";
import type { PlacedPart, RouteFeature, FlexFeature, DeformFeature, WrapFeature, DomeFeature, HealFeature, RecognizedHole, RecognizedBlends, SketchPatternFeature, CopySource, UntrimSurfFeature, IntersectFeature, IntersectRegion, PatternSpot, FeatureCopies, Sketch3dFeature, Sk3Geo, Sk3Rel, CurveFeature, SweepSurfFeature, SweepPath, DeleteFaceFeature, MoveFaceFeature, PlaneSurfFeature, ExtrudeSurfFeature, OffsetSurfFeature, KnitFeature, ThickenFeature, ReplaceFaceFeature, RevolveSurfFeature, LoftSurfFeature, TrimSurfFeature, FillSurfFeature, ExtendSurfFeature, ScaleFeature, ImportFeature, FilletFeature, ChamferFeature, CombineFeature, IndentFeature, SplitBodyFeature, DeleteBodyFeature, MoveBodyFeature, SplitFeature, RibFeature, HelixFeature, LoftFeature, SweepFeature, AxisFeature, BodyProps, CsysFeature, CircularPatternFeature, EdgeRef, RefSig, HoleFeature, HoleSink, FaceRef, Feature, FeatureStatus, Frame, LinearPatternFeature, LineRef, MirrorFeature, PartDoc, PlaneFeature, PlaneItem, PlaneRef, PointFeature, ShellFeature, DraftFeature, Num, SketchFeature, ThreadFeature, V3, VertexRef, ExtrudeFeature } from "../model/types";
import { mateGeo, placeByMates, type PlacedMate } from "../model/partMates";
import { dir2Apart, dir2Feature, threadThrough, holeExits, headKind } from "../model/types";
import { featureRefs } from "../model/doc";
import { applyRefFixes, type RefFix } from "../model/refFix";
import { joinMap } from "../model/joined";
import { recognizedHoleFeatures, TAPER } from "../model/holes";
import { holeSketchPoints } from "../model/holePos";
import { advProfile, captiveStack } from "../model/advHole";
import { ctxFrame, type CtxEdgeSeen } from "../model/context";
import { loopPolygon, polyArea, sketchCurves, sketchPath, sketchProfile, type ProfileFace, type Seg } from "../sketch/profile";
import { splineBezierN } from "../sketch/spline";
import { segSpline } from "../sketch/wrap";
import { DeformError, FOLD_MIN, curveMap, curvePoint, curveTouches, deformJacobian, deformMap, deformPoint, deformTouches, mapJacobian, pushMap, pushPoint, pushTooDeep, type DeformMap, type PushMap } from "../model/deform";
import { fraction, freeField, freeSpans, gridOf, keepMoves } from "../model/freeform";
import { FlexError, flexAffine, flexIdle, flexLinear, flexMap, flexPoint, type FlexMap } from "../model/flex";
import { fillPlaces } from "../model/fill";
import { arc3, chain3d, fillets3d, segPoints, solve3d } from "../sketch/sketch3d";
import { applyExt, piercePoint, projectEdge, uvOf, type ModelEdge, followExt } from "../sketch/external";
import { circleEdge, lineEdge } from "../sketch/silhouette";
import { sketchEntEdge } from "../sketch/convert";
import { solve } from "../sketch/solver";
import { evalSheet } from "../sheetmetal/kernel";
import { SheetError, type SheetState } from "../sheetmetal/sheet";
import { isSheet } from "../sheetmetal/types";
import { routeProblem } from "../route/route";
import { cableMetrics, cableProblem } from "../route/cable";
import { evalWeld, isWeld, weldMemoClear, type WeldHost } from "../weldments/kernel";
import { covOfTensor, eigenSym3, type Sym } from "../tools/inertia";

export class FeatureError extends Error {
  constructor(readonly code: string, message: string) { super(message); }
}

/** A body and the names of its faces (parallel arrays). */
export interface Named { shape: any; faces: any[]; names: string[] }

/** What a feature added or removed, so mirror and patterns can copy it: its tool solids and how each was applied. */
type Tool = { shape: Named; op: "fuse" | "cut" };
/** A curve feature's result (helix): the OCCT wire and points along it for the view. */
interface Curve { wire: any; pts: V3[] }
/** How near an edge's middle must lie to a noted seam to be part of it, mm. */
const SEAM_NEAR = 1e-5;
/** One copy a pattern or mirror places: its tool, the instance it belongs to, how it was moved and which seed tool it copies. */
interface Copy { tool: Tool; label: string; trsf?: any; seed?: number }
interface CacheEntry { placed?: PlacedPart; joins?: [string, string][]; seams?: any[]; oldEdges?: CtxEdgeSeen[]; key: string; alt?: string; fixed?: Feature; fixes?: RefFix[]; body: Named | null; sheets: Named | null; status: FeatureStatus; frame?: Frame; tools?: Tool[]; sketch?: SketchFeature; curve?: Curve; regions?: IntersectRegion[]; spots?: PatternSpot[]; copies?: FeatureCopies; sm?: SheetState | null }

export interface ModelMesh {
  name: string;
  color: number[];
  brep_faces: { first: number; last: number; color: number[] | null }[];
  attributes: { position: { array: number[] }; normal: { array: number[] } };
  index: { array: number[] };
}

export interface ModelResult {
  statuses: FeatureStatus[];
  frames: Record<string, Frame>;
  /** Null when no feature has made a body yet. */
  mesh: ModelMesh | null;
  faceNames: string[];
  volume: number;
  area: number;
  com: V3;
}

/** A pocket or boss found on a body: the loop (3D), the face point and normal it lies on, and how far it runs. */
type ExtrudeFind = { p: V3; n: V3; op: "boss" | "cut"; end: "blind" | "through"; depth: number; segs: ({ line: [V3, V3] } | { circle: { c: V3; r: number } } | { arc: { c: V3; a: V3; b: V3; m: V3 } })[] };

export const STD_FRAMES: Record<"XY" | "XZ" | "YZ", Frame> = {
  XY: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], n: [0, 0, 1] },
  XZ: { o: [0, 0, 0], x: [1, 0, 0], y: [0, 0, 1], n: [0, -1, 0] },
  YZ: { o: [0, 0, 0], x: [0, 1, 0], y: [0, 0, 1], n: [1, 0, 0] },
};

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
/** Gap within which touching material is joined when a plain fuse leaves it apart (mm). */
const FUSE_FUZZ = 1e-5;
const d3 = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** `p` turned by `q` about the line through `o` along `d` (Rodrigues). */
const turnAbout = (p: V3, o: V3, d: V3, q: number): V3 => {
  const l = Math.hypot(...d), k = mul(d, 1 / l), v = sub3(p, o), c = Math.cos(q), s = Math.sin(q);
  return add(o, add(add(mul(v, c), mul(cross(k, v), s)), mul(k, dot(k, v) * (1 - c))));
};
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** Rodrigues rotation of v about the unit axis u by angle a. */
const rotate = (v: V3, u: V3, a: number): V3 => {
  const c = Math.cos(a), s = Math.sin(a), k = dot(u, v) * (1 - c), w = cross(u, v);
  return [v[0] * c + w[0] * s + u[0] * k, v[1] * c + w[1] * s + u[1] * k, v[2] * c + w[2] * s + u[2] * k];
};
/** A right-handed frame from an origin, an x direction (made square to n) and the normal. */
function frameFrom(o: V3, x: V3, n: V3): Frame {
  n = unit(n);
  x = unit(add(x, mul(n, -dot(x, n))));
  return { o, x, y: cross(n, x), n };
}

/** Bodies of a part this near to each other are analysed as touching, mm. */
export const BOND_GAP = 1e-3;
/** Turns of a modelled thread swept as one piece (a whole thread as one sweep breaks past a few dozen turns). */
const THREAD_PIECE = 8;
/** Turns in one cell of a long thread: the middle of the thread is copies of one cell (`cutCells`). */
const THREAD_CELL = 6;
/** Whole turns between the two ends from which a thread is built from cells. */
const THREAD_CELLS_FROM = 16;
/** How far, in turns, a groove piece runs past the stretch it is for. */
const THREAD_OVER = 0.75;
/** A helix of more turns than HELIX_WHOLE is a wire of edges HELIX_PIECE turns long (up to it: one edge, as files made before 1.904 have it). */
const HELIX_WHOLE = 32, HELIX_PIECE = 8;
const THREAD_FAIL = "The thread groove could not be cut into the body. Try a shorter thread, or turn off Modelled (helical) thread to keep a cosmetic one.";

/** How far short of a hold line that is also a face edge a held face fillet stops, as a share of the radius. */
const HOLD_SHORT = 1e-4;

/** A feature as its rebuild chain key sees it: its comment, who suppressed it and its own name change nothing built. */
function chainPart(f: object): string {
  return JSON.stringify(f, function (this: Partial<Feature>, k, v) { return this === f && (k === "comment" || k === "supBy" || k === "name" || (k === "size" && this.type === "plane")) ? undefined : v; });
}

export class Modeller {
  private cache: CacheEntry[] = [];
  /** Tools of the features evaluated so far in this evaluation (by feature id). */
  private tools = new Map<string, Tool[]>();
  /** Long threads as copies of one cell (off: the whole groove cut in one Boolean, for tests and benches). */
  threadCells = true;
  /** Curves made by helix features in the current evaluation (FR-FT-083). */
  private curves = new Map<string, Curve>();
  /** Regions each intersect feature found (for its panel). */
  private regions = new Map<string, IntersectRegion[]>();
  /** Instance places of each linear/circular pattern (Instances to skip in the view). */
  private spots = new Map<string, PatternSpot[]>();
  /** Where each inserted part was put (Insert part). */
  private placed = new Map<string, PlacedPart>();
  /** Imported bodies as read, by feature id. */
  private imports = new Map<string, { brep: string; key: number; shape: any; report: string }>();
  private copies = new Map<string, FeatureCopies>();
  /** A warning set while evaluating the current feature. */
  private warning = "";

  constructor(private oc: any) {}

  // ---------- small helpers ----------

  private P(p: V3) { return new this.oc.gp_Pnt_3(p[0], p[1], p[2]); }
  private D(d: V3) { return new this.oc.gp_Dir_4(d[0], d[1], d[2]); }
  private V(d: V3) { return new this.oc.gp_Vec_4(d[0], d[1], d[2]); }
  private xyz(p: any): V3 { return [p.X(), p.Y(), p.Z()]; }
  private w(f: Frame, p: [number, number], off: V3 = [0, 0, 0]): V3 { return add(add(add(f.o, mul(f.x, p[0])), mul(f.y, p[1])), off); }

  private list(l: any): any[] {
    const out: any[] = [];
    // No list iterator in the bindings: walk a copy, keeping a value copy of each shape.
    const copy = new this.oc.TopTools_ListOfShape_3(l);
    while (copy.Size() > 0) { const s = copy.First_1(); out.push(s.Oriented(s.Orientation_1())); copy.RemoveFirst(); }
    copy.delete();
    return out;
  }

  private sub(shape: any, kind: "FACE" | "EDGE" | "SOLID"): any[] {
    const oc = this.oc, A = oc.TopAbs_ShapeEnum;
    const out: any[] = [];
    const map = new oc.TopTools_IndexedMapOfShape_1();
    oc.TopExp.MapShapes_1(shape, kind === "FACE" ? A.TopAbs_FACE : kind === "EDGE" ? A.TopAbs_EDGE : A.TopAbs_SOLID, map);
    for (let i = 1; i <= map.Extent(); i++) out.push(kind === "FACE" ? oc.TopoDS.Face_1(map.FindKey(i)) : kind === "EDGE" ? oc.TopoDS.Edge_1(map.FindKey(i)) : map.FindKey(i));
    return out;
  }

  private subWires(shape: any): any[] {
    const oc = this.oc;
    const out: any[] = [];
    const map = new oc.TopTools_IndexedMapOfShape_1();
    oc.TopExp.MapShapes_1(shape, oc.TopAbs_ShapeEnum.TopAbs_WIRE, map);
    for (let i = 1; i <= map.Extent(); i++) out.push(oc.TopoDS.Wire_1(map.FindKey(i)));
    return out;
  }

  private centroid(face: any): V3 {
    const props = new this.oc.GProp_GProps_1();
    this.oc.BRepGProp.SurfaceProperties_1(face, props, false, false);
    return this.xyz(props.CentreOfMass());
  }

  /** Centre of mass of a solid (uniform density). */
  private centroidOf(shape: any): V3 {
    return massOf(this.oc, shape).com;
  }

  /** The point of a face nearest p. */
  private nearestOn(face: any, p: V3): V3 {
    const oc = this.oc;
    const d = new oc.BRepExtrema_DistShapeShape_2(new oc.BRepBuilderAPI_MakeVertex(this.P(p)).Vertex(), face, oc.Extrema_ExtFlag.Extrema_ExtFlag_MIN, oc.Extrema_ExtAlgo.Extrema_ExtAlgo_Grad, new oc.Message_ProgressRange_1());
    try { return d.IsDone() && d.NbSolution() ? this.xyz(d.PointOnShape2(1)) : p; } finally { d.delete(); }
  }

  /** How far a face's edges reach along a direction from `o`: the largest dot(p − o, d), each edge sampled then refined. */
  private reachAlong(face: any, o: V3, d: V3): number {
    const oc = this.oc;
    let best = -Infinity;
    for (const e of this.sub(face, "EDGE")) {
      const ad = new oc.BRepAdaptor_Curve_2(e);
      const a = ad.FirstParameter(), b = ad.LastParameter(), n = 48;
      const f = (t: number) => dot(sub3(this.xyz(ad.Value(t)), o), d);
      let k = 0, fk = -Infinity;
      for (let i = 0; i <= n; i++) { const v = f(a + ((b - a) * i) / n); if (v > fk) { fk = v; k = i; } }
      // Golden-section search between the best sample's neighbours.
      let lo = a + ((b - a) * Math.max(0, k - 1)) / n, hi = a + ((b - a) * Math.min(n, k + 1)) / n;
      for (let i = 0; i < 60; i++) {
        const m1 = hi - (hi - lo) / 1.618033988749895, m2 = lo + (hi - lo) / 1.618033988749895;
        if (f(m1) < f(m2)) lo = m1; else hi = m2;
      }
      best = Math.max(best, fk, f((lo + hi) / 2));
    }
    return best;
  }

  private edgeMid(edge: any): V3 {
    const props = new this.oc.GProp_GProps_1();
    this.oc.BRepGProp.LinearProperties(edge, props, false, false);
    return this.xyz(props.CentreOfMass());
  }

  /** Face naming version 2 (PartDoc.naming): sweep sides matched to sketch curves by a point on the edge. */
  private pointNaming = false;
  /** Face naming version 3: a revolve's flat faces take the names of the sketch lines they come from. */
  private flatNaming = false;
  /** Face naming version 4: faces a merged boss or a cut leaves flush with the body's are joined (no seam). */
  private joinNaming = false;
  /** The feature being built comes before the place where an older part's seams are joined (PartDoc.joinAfter): its seams are only noted. */
  private joinLater = false;
  /** Those seams: edges between flush faces, joined together after the last of the older features. */
  private seamsLater: any[] = [];
  /** The edges on the joined faces as they were before, for other parts of an assembly that converted one (part coordinates). */
  private oldEdges: CtxEdgeSeen[] = [];
  /** Faces the feature being built joined: [name that went, name of the joined face]. */
  private joins: [string, string][] = [];
  /** The same for every feature evaluated so far. */
  private joined: [string, string][] = [];
  /** The document `evaluate` is building (a line of another sketch is read from it). */
  private evalDoc: PartDoc | null = null;

  /** A point on the edge at its middle parameter (an arc's centre of mass lies off it, inside the circle). */
  private edgeOnPoint(edge: any): V3 {
    const ad = new this.oc.BRepAdaptor_Curve_2(edge);
    return this.xyz(ad.Value((ad.FirstParameter() + ad.LastParameter()) / 2));
  }

  /** Names of a body's faces after an operation, carried over from its inputs. */
  private carry(mk: any, inputs: Named[], result: any, fallback: string): Named {
    const pairs: [any, string][] = [];
    for (const n of inputs) n.faces.forEach((f, i) => {
      if (mk.IsDeleted(f)) return;
      const mods = this.list(mk.Modified(f));
      if (!mods.length) pairs.push([f, n.names[i]]);
      else for (const m of mods) pairs.push([m, n.names[i]]);
    });
    const faces = this.sub(result, "FACE");
    let k = 0;
    const names = faces.map(f => pairs.find(([g]) => g.IsSame(f))?.[1] ?? `${fallback}:new:${k++}`);
    return { shape: result, faces, names };
  }

  // ---------- references ----------

  /**
   * Re-finding references (1.586.0). While `evaluate` runs a feature, a face or edge whose names are gone
   * is looked for again by where it was (`hint`) and what it was (`g`), and every reference that resolved
   * with a new name, place or shape is noted in `fixes`, so the document can take the current one over.
   */
  private refind = false;
  private fixes: RefFix[] = [];

  private r6(v: number): number { const x = Math.round(v * 1e6) / 1e6; return x === 0 ? 0 : x; }

  /** What a face is, for finding it again: plane + normal, cylinder / sphere + radius, or other. */
  private faceSig(face: any): RefSig {
    const oc = this.oc, T = oc.GeomAbs_SurfaceType;
    const ad = new oc.BRepAdaptor_Surface_2(face, true);
    try {
      const ty = ad.GetType();
      if (ty === T.GeomAbs_Plane) {
        let n = this.xyz(ad.Plane().Axis().Direction());
        if (!ad.Plane().Direct()) n = mul(n, -1);
        if (face.Orientation_1() === oc.TopAbs_Orientation.TopAbs_REVERSED) n = mul(n, -1);
        return ["p", this.r6(n[0]), this.r6(n[1]), this.r6(n[2])];
      }
      if (ty === T.GeomAbs_Cylinder) return ["c", this.r6(ad.Cylinder().Radius())];
      if (ty === T.GeomAbs_Sphere) return ["s", this.r6(ad.Sphere().Radius())];
      return ["o"];
    } finally { ad.delete(); }
  }

  /** What an edge is: line + direction (either way), circle + radius, or other. */
  private edgeSig(edge: any): RefSig {
    const oc = this.oc, T = oc.GeomAbs_CurveType;
    const ad = new oc.BRepAdaptor_Curve_2(edge);
    try {
      const ty = ad.GetType();
      if (ty === T.GeomAbs_Line) {
        let d = this.xyz(ad.Line().Direction());
        // One of the two ways along the line, always the same one.
        const k = Math.abs(d[0]) > 1e-9 ? d[0] : Math.abs(d[1]) > 1e-9 ? d[1] : d[2];
        if (k < 0) d = mul(d, -1);
        return ["l", this.r6(d[0]), this.r6(d[1]), this.r6(d[2])];
      }
      if (ty === T.GeomAbs_Circle) return ["c", this.r6(ad.Circle().Radius())];
      return ["o"];
    } finally { ad.delete(); }
  }

  /** How well a found shape's signature fits the stored one: false = another kind of thing. */
  private sigFits(want: RefSig | undefined, got: RefSig): boolean {
    if (!want) return true;
    if (want[0] !== got[0]) return false;
    if (want[0] === "p" || want[0] === "l") {
      const d = (want[1] as number) * (got[1] as number) + (want[2] as number) * (got[2] as number) + (want[3] as number) * (got[3] as number);
      return (want[0] === "l" ? Math.abs(d) : d) > 0.9995;
    }
    if (want[0] === "c" || want[0] === "s") return Math.abs((want[1] as number) - (got[1] as number)) <= 0.02 * Math.abs(want[1] as number) + 1e-6;
    return true;
  }

  private hintOf(p: V3): V3 { return [this.r6(p[0]), this.r6(p[1]), this.r6(p[2])]; }

  /** Notes the reference as it resolved now, when its names, place or shape differ from the stored ones. */
  private noteRef<T extends { hint?: V3; g?: RefSig }>(ref: T, to: T, found: boolean): void {
    if (!this.refind) return;
    const moved = !ref.hint || !to.hint || d3(ref.hint, to.hint) > 1e-3;
    if (!found && !moved && JSON.stringify(ref.g) === JSON.stringify(to.g)) return;
    const from = JSON.stringify(ref), next = JSON.stringify(to);
    if (from === next || this.fixes.some(x => x.from === from)) return;
    this.fixes.push({ from, to: JSON.parse(next), found });
  }

  /** The owner feature of a face name (`f3:side:e7` → `f3`). */
  private ownerOf(name: string): string { const i = name.indexOf(":"); return i < 0 ? name : name.slice(0, i); }

  /**
   * The best of the candidates for a lost reference: nearest to the hint among those of the same kind.
   * `near` = candidates that keep part of the name (looser limit). Null when nothing is near enough or
   * two candidates are about as near (no guessing).
   */
  private nearest<C>(body: Named, cands: { c: C; d: number; near: boolean; fits: boolean }[], hasSig: boolean): C | null {
    const L = this.size(body.shape);
    const tight = Math.max(1e-4, 1e-3 * L);
    const ok = cands.filter(x => x.fits).sort((a, b) => a.d - b.d);
    if (!ok.length) return null;
    const best = ok[0];
    const limit = hasSig ? (best.near ? 0.25 : 0.1) * L : Math.max(0.05, (best.near ? 0.02 : 0.01) * L);
    if (best.d > limit) return null;
    if (best.d > tight && ok.length > 1 && ok[1].d < best.d * 1.5 + tight) return null;
    return best.c;
  }

  /** A face whose name is gone, found again by its place and kind. */
  private refindFace(body: Named, ref: FaceRef): number {
    if (!this.refind || !ref.hint) return -1;
    const owner = this.ownerOf(ref.name);
    const cands = body.faces.map((f, i) => {
      const fits = this.sigFits(ref.g, this.faceSig(f));
      return { c: i, d: fits ? d3(this.centroid(f), ref.hint!) : Infinity, near: this.ownerOf(body.names[i]) === owner, fits };
    });
    return this.nearest(body, cands, !!ref.g) ?? -1;
  }

  /** A face's name now: its own, or that of the face it was joined with (naming 4). */
  private nameNow(body: Named, name: string): string {
    return !this.joined.length || body.names.includes(name) ? name : joinMap(this.joined, body.names)[name] || name;
  }

  resolveFace(body: Named | null, ref: FaceRef): any {
    if (!body) throw new FeatureError("E-TN-LOST", `Reference lost: face ${ref.name}`);
    const name = this.nameNow(body, ref.name);
    const idx = body.names.map((n, i) => (n === name ? i : -1)).filter(i => i >= 0);
    let best = idx[0] ?? -1, found = name !== ref.name;
    if (!idx.length) { best = this.refindFace(body, ref); found = true; }
    if (best < 0) throw new FeatureError("E-TN-LOST", `Reference lost: face ${ref.name}`);
    if (idx.length > 1 && ref.hint) {
      let bd = Infinity;
      for (const i of idx) { const d = d3(this.centroid(body.faces[i]), ref.hint); if (d < bd) { bd = d; best = i; } }
    }
    const face = body.faces[best];
    if (this.refind) this.noteRef(ref, { ...ref, name: body.names[best], hint: this.hintOf(this.centroid(face)), g: this.faceSig(face) }, found);
    return face;
  }

  /** The faces of the body an edge lies on (their indices). */
  private facesOfEdge(body: Named, e: any): number[] {
    const out: number[] = [];
    body.faces.forEach((x, i) => { if (this.sub(x, "EDGE").some(y => y.IsSame(e))) out.push(i); });
    return out;
  }

  /** The exact distance of a point from an edge. */
  private pointEdgeDist(e: any, p: V3): number {
    const oc = this.oc;
    const v = new oc.BRepBuilderAPI_MakeVertex(this.P(p));
    const d = new oc.BRepExtrema_DistShapeShape_2(v.Vertex(), e, oc.Extrema_ExtFlag.Extrema_ExtFlag_MIN, oc.Extrema_ExtAlgo.Extrema_ExtAlgo_Grad, new oc.Message_ProgressRange_1());
    const out = d.IsDone() && d.NbSolution() > 0 ? d.Value() : Infinity;
    d.delete(); v.delete();
    return out;
  }

  /** How far a point is from an edge: the nearest of its centre of mass and points along it. */
  private edgeDist(e: any, p: V3): number {
    let best = d3(this.edgeMid(e), p);
    const ad = new this.oc.BRepAdaptor_Curve_2(e);
    const a = ad.FirstParameter(), b = ad.LastParameter();
    for (let i = 0; i <= 16; i++) best = Math.min(best, d3(this.xyz(ad.Value(a + ((b - a) * i) / 16)), p));
    ad.delete();
    return best;
  }

  /** An edge whose face names are gone (or no longer meet), found again by its place and kind. */
  private refindEdge(body: Named, ref: EdgeRef, fa: any[], fb: any[]): any {
    if (!this.refind || !ref.hint) return null;
    const [na, nb] = ref.faces;
    const owners = [this.ownerOf(na), this.ownerOf(nb)];
    // With one name left, only that face's edges; with none (or both, apart), every edge of the body.
    const one = fa.length && !fb.length ? fa : fb.length && !fa.length ? fb : null;
    const seen: any[] = [];
    for (const f of one ?? body.faces) for (const e of this.sub(f, "EDGE")) if (!seen.some(x => x.IsSame(e))) seen.push(e);
    const cands = seen.map(e => {
      const fits = this.sigFits(ref.g, this.edgeSig(e));
      return { c: e, d: fits ? this.edgeDist(e, ref.hint!) : Infinity, near: false, fits };
    });
    // Only the few nearest need their faces looked up: an edge between faces of the same features is the likelier one.
    cands.sort((x, y) => x.d - y.d);
    // Their distance exactly (the samples lie up to 1/32 of the edge apart: a long edge that faces joined into missed its hint).
    for (const c of cands.slice(0, 6)) if (c.fits) c.d = Math.min(c.d, this.pointEdgeDist(c.c, ref.hint!));
    cands.sort((x, y) => x.d - y.d);
    for (const c of cands.slice(0, 6)) {
      if (!c.fits) continue;
      const ns = this.facesOfEdge(body, c.c).map(i => body.names[i]);
      if (ns.length < 2) { c.fits = false; continue; }
      const os = ns.map(n => this.ownerOf(n));
      c.near = !!one || (os.includes(owners[0]) && os.includes(owners[1]));
    }
    return this.nearest(body, cands.slice(0, 6), !!ref.g);
  }

  resolveEdge(body: Named | null, ref: EdgeRef): any {
    if (!body) throw new FeatureError("E-TN-LOST", "Reference lost: edge (no body)");
    const na = this.nameNow(body, ref.faces[0]), nb = this.nameNow(body, ref.faces[1]);
    const fa = body.faces.filter((_f, i) => body.names[i] === na);
    const fb = body.faces.filter((_f, i) => body.names[i] === nb);
    const cands: any[] = [];
    for (const a of fa) {
      const ea = this.sub(a, "EDGE");
      for (const b of fb) {
        if (a.IsSame(b)) continue;
        for (const e of this.sub(b, "EDGE")) if (ea.some(x => x.IsSame(e)) && !cands.some(c => c.IsSame(e))) cands.push(e);
      }
    }
    let best = cands[0], found = na !== ref.faces[0] || nb !== ref.faces[1];
    if (!cands.length) { best = this.refindEdge(body, ref, fa, fb); found = true; }
    if (!best) throw new FeatureError("E-TN-LOST", `Reference lost: edge between ${na} and ${nb}`);
    if (cands.length > 1 && ref.hint) {
      let bd = Infinity;
      for (const e of cands) { const d = d3(this.edgeMid(e), ref.hint); if (d < bd) { bd = d; best = e; } }
    }
    if (this.refind) {
      let faces = ref.faces;
      if (found) {
        const ns = this.facesOfEdge(body, best).map(i => body.names[i]);
        // The old order where a name is kept, so "first face" meanings (two-distance chamfers) stay.
        faces = ns[1] === na || ns[0] === nb ? [ns[1], ns[0]] : [ns[0], ns[1]];
      }
      this.noteRef(ref, { ...ref, faces, hint: this.hintOf(this.edgeMid(best)), g: this.edgeSig(best) }, found);
    }
    return best;
  }

  /** A shown-edge description of an OCCT edge (for sketch curves that follow it). */
  private modelEdge(e: any): ModelEdge {
    const oc = this.oc;
    const ad = new oc.BRepAdaptor_Curve_2(e);
    const t0 = ad.FirstParameter(), t1 = ad.LastParameter();
    const start = this.xyz(ad.Value(t0)), end = this.xyz(ad.Value(t1)), mid = this.xyz(ad.Value((t0 + t1) / 2));
    const ty = ad.GetType();
    if (ty === oc.GeomAbs_CurveType.GeomAbs_Line) return { type: "line", start, end, mid, closed: false };
    if (ty === oc.GeomAbs_CurveType.GeomAbs_Circle) {
      const c = ad.Circle();
      const closed = Math.abs(t1 - t0 - Math.PI * 2) < 1e-6 || d3(start, end) < 1e-7;
      return { type: closed ? "circle" : "arc", start, end, mid, closed, center: this.xyz(c.Location()), axis: this.xyz(c.Axis().Direction()), radius: c.Radius(), pts: this.curvePts(ad, t0, t1) };
    }
    return { type: "curve", start, end, mid, closed: d3(start, end) < 1e-7, pts: this.curvePts(ad, t0, t1) };
  }

  /** Points along an edge's curve (flat x, y, z), for sketch copies of curves other than lines and circles. */
  private curvePts(ad: any, t0: number, t1: number): number[] {
    const out: number[] = [];
    for (let k = 0; k <= 64; k++) out.push(...this.xyz(ad.Value(t0 + (t1 - t0) * k / 64)));
    return out;
  }

  /**
   * On edge relations (FR-SK-064): moves each converted curve onto its model edge as the body is now,
   * marks the ones whose edge is gone as dangling, and re-solves. Null when nothing changed.
   */
  followEdges(sk: SketchFeature, body: Named | null, frame: Frame, doc?: PartDoc, frames: Record<string, Frame> = {}): SketchFeature | null {
    if (!sk.rels.some(r => r.ext)) return null;
    const out: SketchFeature = structuredClone(sk);
    let lost = 0;
    for (const r of out.rels) {
      if (!r.ext) continue;
      const ent = out.ents.find(e => e.id === r.e[0]);
      let ok = false;
      try {
        // An edge of another component (edit in context, FR-ASM-030): its last seen place, kept by the assembly.
        // A curve of an earlier sketch (Convert Entities): that sketch as it is now, in its own frame.
        if (r.ext.sk) {
          const src = doc?.features.find(x => x.id === r.ext!.sk!.sketch), fr = frames[r.ext.sk.sketch];
          const ed = src?.type === "sketch" && fr && !src.suppressed ? sketchEntEdge(src, r.ext.sk.ent, fr) : null;
          const g = ed && ent && r.t !== "pierce" ? projectEdge(ed, frame) : null;
          ok = !!g && applyExt(out, ent!, g);
        }
        else if (r.ext.ctx) ok = !!ent && r.t !== "pierce" && followExt(out, ent, r.ext, r.ext.ctx.geo, frame);
        else if (r.ext.sil) { const g = body && ent && r.t !== "pierce" ? this.silhouette(body, r.ext, frame) : null; ok = !!g && applyExt(out, ent!, g); }
        else if (r.t === "pierce") ok = !!body && ent?.t === "point" && this.pierce(body, r.ext, frame, ent);
        else ok = !!body && !!ent && followExt(out, ent, r.ext, this.modelEdge(this.resolveEdge(body, r.ext)), frame);
      } catch { ok = false; }
      if (ok) delete r.dangling; else { r.dangling = true; lost++; }
    }
    if (lost) this.warning = "The sketch has dangling references: model edges it follows are gone.";
    if (JSON.stringify(out) === JSON.stringify(sk)) return null;
    solve(out);
    return JSON.stringify(out) === JSON.stringify(sk) ? null : out;
  }

  /**
   * The outline of a round face seen along the sketch normal (`EdgeRef.sil`), projected: for a cylinder or cone
   * lying along the plane the generator square to the normal on the side nearer the hint, over the face's V range;
   * for a sphere the circle round its centre. Null when the face is gone or no longer shows such an outline.
   */
  private silhouette(body: Named, ref: EdgeRef, frame: Frame): ReturnType<typeof projectEdge> {
    const oc = this.oc, T = oc.GeomAbs_SurfaceType;
    const face = this.resolveFace(body, { name: ref.faces[0], hint: ref.hint });
    const ad = new oc.BRepAdaptor_Surface_2(face, true);
    try {
      const ty = ad.GetType();
      if (ty === T.GeomAbs_Sphere) {
        const sp = ad.Sphere();
        return projectEdge(circleEdge(this.xyz(sp.Location()), frame.n, sp.Radius()), frame);
      }
      if (ty !== T.GeomAbs_Cylinder && ty !== T.GeomAbs_Cone) return null;
      const pos = ty === T.GeomAbs_Cylinder ? ad.Cylinder().Position() : ad.Cone().Position();
      const z = this.xyz(pos.Direction()), x = this.xyz(pos.XDirection()), y = this.xyz(pos.YDirection());
      if (Math.abs(dot(z, frame.n)) > 1e-6) return null;
      const s = cross(z, frame.n), sl = Math.hypot(...s);
      const u0 = Math.atan2(dot(s, y) / sl, dot(s, x) / sl);
      const U1 = ad.FirstUParameter(), U2 = ad.LastUParameter(), V1 = ad.FirstVParameter(), V2 = ad.LastVParameter();
      const inU = (u: number) => { let k = u; while (k < U1 - 1e-9) k += 2 * Math.PI; while (k > U1 + 2 * Math.PI) k -= 2 * Math.PI; return k <= U2 + 1e-9 ? k : null; };
      let best: ModelEdge | null = null, bd = Infinity;
      for (const u of [u0, u0 + Math.PI]) {
        const k = inU(u);
        if (k == null) continue;
        const a = this.xyz(ad.Value(k, V1)), b = this.xyz(ad.Value(k, V2));
        const ed = lineEdge(a, b);
        const l = d3(a, b) || 1, d = ref.hint ? Math.hypot(...cross([ref.hint[0] - a[0], ref.hint[1] - a[1], ref.hint[2] - a[2]], [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l])) : 0;
        if (d < bd) { bd = d; best = ed; }
      }
      return best ? projectEdge(best, frame) : null;
    } finally { ad.delete(); }
  }

  /**
   * Pierce (FR-SK-051): moves the point to where the edge crosses the sketch plane (the crossing nearest
   * it). Lines and circles are exact in `piercePoint`; other curves are sampled and each crossing bisected.
   */
  private pierce(body: Named, ref: EdgeRef, frame: Frame, p: { x: number; y: number }): boolean {
    const e = this.resolveEdge(body, ref);
    const me = this.modelEdge(e);
    const near: [number, number] = [p.x, p.y];
    let q: [number, number] | null = null;
    if (me.type !== "curve") q = piercePoint(me, frame, near);
    else {
      const ad = new this.oc.BRepAdaptor_Curve_2(e);
      const t0 = ad.FirstParameter(), t1 = ad.LastParameter();
      const at = (t: number) => this.xyz(ad.Value(t));
      const h = (t: number) => dot(add(at(t), mul(frame.o, -1)), frame.n);
      const N = 256;
      let best = Infinity;
      let ta = t0, ha = h(t0);
      for (let i = 1; i <= N; i++) {
        const tb = t0 + ((t1 - t0) * i) / N, hb = h(tb);
        if (ha === 0 || (ha > 0) !== (hb > 0)) {
          let lo = ta, hi = tb, hl = ha;
          for (let k = 0; k < 60 && hl !== 0; k++) { const m = (lo + hi) / 2, hm = h(m); if ((hm > 0) === (hl > 0)) { lo = m; hl = hm; } else hi = m; }
          const uv = uvOf(frame, at(hl === 0 ? lo : (lo + hi) / 2));
          const d = Math.hypot(uv[0] - near[0], uv[1] - near[1]);
          if (d < best) { best = d; q = uv; }
        }
        ta = tb; ha = hb;
      }
    }
    if (!q) return false;
    p.x = q[0]; p.y = q[1];
    return true;
  }

  /** The frame of a sketch plane. */
  frameOf(sk: SketchFeature, body: Named | null, frames: Record<string, Frame> = {}): Frame {
    const fr = this.planeFrame(sk.plane, body, frames);
    if (!sk.xAxis) return fr;
    // Sketch orientation (FR-SK-002 P2): X along a straight edge, projected onto the plane. An edge that is gone,
    // not straight or square to the plane leaves the natural direction, with a warning.
    try {
      const oc = this.oc;
      const ad = new oc.BRepAdaptor_Curve_2(this.resolveEdge(body, sk.xAxis.edge));
      if (ad.GetType() !== oc.GeomAbs_CurveType.GeomAbs_Line) throw new Error("not straight");
      let d = this.xyz(ad.Line().Direction());
      d = add(d, mul(fr.n, -dot(d, fr.n)));
      if (Math.hypot(...d) < 1e-6) throw new Error("square");
      if (dot(d, fr.x) < -1e-9 || (Math.abs(dot(d, fr.x)) <= 1e-9 && dot(d, fr.y) < 0)) d = mul(d, -1);
      if (sk.xAxis.flip) d = mul(d, -1);
      return frameFrom(fr.o, d, fr.n);
    } catch {
      this.warning = "The sketch X axis edge is gone, not straight or square to the plane: the plane's own direction is used.";
      return fr;
    }
  }

  /** The frame of a plane reference: a standard plane, a flat face, or a reference plane evaluated before. */
  planeFrame(ref: PlaneRef, body: Named | null, frames: Record<string, Frame>): Frame {
    if ("std" in ref) return STD_FRAMES[ref.std];
    if ("plane" in ref) {
      const f = frames[ref.plane];
      if (!f) throw new FeatureError("E-FT-PARENT", "The reference plane is missing or has an error.");
      return f;
    }
    if ("ctx" in ref) {
      // A plane read from the assembly (FR-ASM-030) that has no direction or holds non-numbers cannot carry a sketch.
      const { p, n } = ref.ctx;
      if (![...(p ?? []), ...(n ?? [])].every(Number.isFinite) || (p?.length ?? 0) !== 3 || (n?.length ?? 0) !== 3 || Math.hypot(n[0], n[1], n[2]) < 1e-9)
        throw new FeatureError("E-FT-CTXPLANE", "The face this sketch stands on in the assembly gives no usable plane.");
      return ctxFrame(ref.ctx);
    }
    const oc = this.oc;
    const face = this.resolveFace(body, ref.face);
    const ad = new oc.BRepAdaptor_Surface_2(face, true);
    if (ad.GetType() !== oc.GeomAbs_SurfaceType.GeomAbs_Plane) throw new FeatureError("E-FT-NOTPLANAR", "A sketch needs a flat face or a plane.");
    const pos = ad.Plane().Position();
    let n = this.xyz(pos.Direction());
    let x = this.xyz(pos.XDirection());
    // The face's own normal is du × dv of its surface; a plane made by revolving a straight edge (a revolve's
    // flat end or web face) is a surface of revolution whose du × dv can point against the plane's axis.
    {
      const q = new oc.gp_Pnt_1(), du = new oc.gp_Vec_1(), dv = new oc.gp_Vec_1();
      ad.D1((ad.FirstUParameter() + ad.LastUParameter()) / 2, (ad.FirstVParameter() + ad.LastVParameter()) / 2, q, du, dv);
      const pn = cross(this.xyz(du), this.xyz(dv));
      if (dot(pn, n) < 0) n = mul(n, -1);
    }
    const reversed = face.Orientation_1() === oc.TopAbs_Orientation.TopAbs_REVERSED;
    if (reversed) { n = mul(n, -1); }
    if (ref.ax === 1) {
      // Stable in-plane X (exam #85): the part's X laid onto the face, or its Y on a face square to X.
      const px: V3 = Math.abs(n[0]) > 0.99 ? [0, 1, 0] : [1, 0, 0];
      x = add(px, mul(n, -dot(px, n)));
    }
    let o: V3 = mul(n, dot(this.xyz(pos.Location()), n));
    if (ref.offset) o = add(o, mul(n, ref.offset));
    return frameFrom(o, x, n);
  }

  /** A reference plane: offset along the base's normal, or turned about a straight edge. */
  private refPlane(f: PlaneFeature, body: Named | null, frames: Record<string, Frame>): Frame {
    if (f.mode === "refs") {
      const conds = (f.refs ?? []).map((r): PlaneCond => ({ g: this.planeRefGeo(r, body, frames), how: r.how, v: r.how === "angle" ? f.angle?.v : f.offset.v, flip: r.flip }));
      try { return placePlane(conds); }
      catch (e) { if (e instanceof PlaneError) throw new FeatureError(e.code, e.message); throw e; }
    }
    const base = this.planeFrame(f.base, body, frames);
    const sg = f.flip ? -1 : 1;
    if (f.mode === "offset") {
      const o = add(base.o, mul(base.n, sg * f.offset.v));
      return { o: mul(base.n, dot(o, base.n)), x: base.x, y: base.y, n: base.n };
    }
    const oc = this.oc;
    let p: V3, u: V3;
    if (f.about) ({ o: p, d: u } = this.lineOf(f.about, body, frames, "an axis to turn the plane about"));
    else {
      if (!f.axis) throw new FeatureError("E-REF-AXIS", "Pick a straight edge to turn the plane about.");
      const ad = new oc.BRepAdaptor_Curve_2(this.resolveEdge(body, f.axis));
      if (ad.GetType() !== oc.GeomAbs_CurveType.GeomAbs_Line) throw new FeatureError("E-REF-AXIS", "The plane turns about a straight edge.");
      const lin = ad.Line();
      p = this.xyz(lin.Location());
      u = this.xyz(lin.Direction());
    }
    u = unit(u);
    const a = sg * (f.angle?.v ?? 0);
    const rot = (v: V3) => rotate(v, u, a);
    const n = rot(base.n);
    const x = rot(base.x);
    // Through the edge: the origin is the world origin's projection onto the turned plane.
    return frameFrom(mul(n, dot(p, n)), x, n);
  }

  /** What one reference of a plane is: a plane, a line, a cylinder or circle about its axis, or a point. */
  private planeRefGeo(r: PlaneItem, body: Named | null, frames: Record<string, Frame>): RefGeo {
    if (r.plane) { const fr = this.planeFrame(r.plane, body, frames); return { k: "plane", p: fr.o, n: fr.n, x: fr.x }; }
    if (r.point) return { k: "point", p: this.vertexPos(r.point, body, frames) };
    const { o, d } = this.lineOf(r.line, body, frames, "a line, an axis or a round face");
    const oc = this.oc;
    if (r.line?.edge) {
      const ad = new oc.BRepAdaptor_Curve_2(this.resolveEdge(body, r.line.edge));
      if (ad.GetType() === oc.GeomAbs_CurveType.GeomAbs_Circle) return { k: "axis", p: o, d, r: ad.Circle().Radius(), c: true };
    } else if (r.line?.face) {
      const ad = new oc.BRepAdaptor_Surface_2(this.resolveFace(body, r.line.face), true);
      if (ad.GetType() === oc.GeomAbs_SurfaceType.GeomAbs_Cylinder) return { k: "axis", p: o, d, r: ad.Cylinder().Radius() };
    }
    return { k: "axis", p: o, d, r: 0 };
  }

  /** The axis of a round surface (cylinder, cone, torus, any surface of revolution): a point on it and its direction; null for others. */
  private roundAxis(ad: any): { o: V3; d: V3 } | null {
    const T = this.oc.GeomAbs_SurfaceType, ty = ad.GetType();
    const ax = ty === T.GeomAbs_Cylinder ? ad.Cylinder().Axis() : ty === T.GeomAbs_Cone ? ad.Cone().Axis() : ty === T.GeomAbs_Torus ? ad.Torus().Axis() : ty === T.GeomAbs_SurfaceOfRevolution ? ad.AxeOfRevolution() : null;
    return ax && { o: this.xyz(ax.Location()), d: this.xyz(ax.Direction()) };
  }

  /** A reference axis as a frame: `o` a point on it, `n` its direction. */
  private refAxis(f: AxisFeature, body: Named | null, frames: Record<string, Frame>): Frame {
    const oc = this.oc;
    const line = (o: V3, d: V3) => frameFrom(o, Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], unit(d));
    if (f.mode === "edge") {
      if (!f.edge) throw new FeatureError("E-REF-PICK", "Click a round face, a straight or round edge, or two flat faces: the type follows the click.");
      const ad = new oc.BRepAdaptor_Curve_2(this.resolveEdge(body, f.edge));
      // A round edge: the line through its centre, square to it.
      if (ad.GetType() === oc.GeomAbs_CurveType.GeomAbs_Circle) { const ax = ad.Circle().Axis(); return line(this.xyz(ax.Location()), this.xyz(ax.Direction())); }
      if (ad.GetType() !== oc.GeomAbs_CurveType.GeomAbs_Line) throw new FeatureError("E-REF-PICK", "The axis needs a straight or round edge.");
      return line(this.xyz(ad.Line().Location()), this.xyz(ad.Line().Direction()));
    }
    if (f.mode === "cylinder") {
      if (!f.face) throw new FeatureError("E-REF-PICK", "Pick a cylindrical or conical face.");
      const ad = new oc.BRepAdaptor_Surface_2(this.resolveFace(body, f.face), true);
      const ax = this.roundAxis(ad);
      if (!ax) throw new FeatureError("E-REF-PICK", "The axis needs a round face: a cylinder, a cone, a torus or another turned one.");
      return line(ax.o, ax.d);
    }
    const [a, b] = (f.planes ?? []).map(p => this.planeFrame(p, body, frames));
    if (!a || !b) throw new FeatureError("E-REF-PICK", "Pick two planes or flat faces.");
    const d = cross(a.n, b.n);
    const s = Math.hypot(...d);
    if (s < 1e-9) throw new FeatureError("E-REF-PARALLEL", "The two planes are parallel: they do not meet.");
    // The point on both planes nearest the origin.
    const da = dot(a.o, a.n), db = dot(b.o, b.n);
    const o = mul(add(mul(cross(b.n, d), da), mul(cross(d, a.n), db)), 1 / (s * s));
    return line(o, d);
  }

  /** A reference point as a frame at the point. */
  private refPoint(f: PointFeature, body: Named | null): Frame {
    const oc = this.oc;
    const at = (o: V3): Frame => ({ o, x: [1, 0, 0], y: [0, 1, 0], n: [0, 0, 1] });
    if (f.mode === "face") {
      if (!f.face) throw new FeatureError("E-REF-PICK", "Pick a face.");
      return at(this.centroid(this.resolveFace(body, f.face)));
    }
    if (!f.edge) throw new FeatureError("E-REF-PICK", "Pick an edge.");
    const e = this.resolveEdge(body, f.edge);
    if (f.mode === "mid") return at(this.edgeMid(e));
    const ad = new oc.BRepAdaptor_Curve_2(e);
    if (f.mode === "centre") {
      const ty = ad.GetType();
      if (ty !== oc.GeomAbs_CurveType.GeomAbs_Circle) throw new FeatureError("E-REF-PICK", "The centre needs a circle or an arc.");
      return at(this.xyz(ad.Circle().Location()));
    }
    const p0 = this.xyz(ad.Value(ad.FirstParameter())), p1 = this.xyz(ad.Value(ad.LastParameter()));
    const hint = f.at ?? f.edge.hint ?? p0;
    return at(d3(p0, hint) <= d3(p1, hint) ? p0 : p1);
  }

  /** A reference coordinate system (FR-REF-005): o its origin, x/y its axes, n its Z. */
  private refCsys(f: CsysFeature, body: Named | null, frames: Record<string, Frame>): Frame {
    const o: V3 = f.origin ? this.vertexPos(f.origin, body, frames) : [0, 0, 0];
    const u = (v: V3): V3 => mul(v, 1 / (Math.hypot(...v) || 1));
    let z = f.z ? u(this.lineOf(f.z, body, frames, "the Z direction: an edge, a face or an axis").d) : [0, 0, 1] as V3;
    if (f.flipZ) z = mul(z, -1);
    let x = f.x ? u(this.lineOf(f.x, body, frames, "the X direction: an edge, a face or an axis").d) : null;
    if (!x) x = Math.abs(z[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0];
    if (f.flipX) x = mul(x, -1);
    const sq = add(x, mul(z, -dot(x, z)));
    if (Math.hypot(...sq) < 1e-6) throw new FeatureError("E-REF-PARALLEL", "The X and Z directions are parallel.");
    x = u(sq);
    return { o, x, y: cross(z, x), n: z };
  }

  // ---------- profiles ----------

  /** OCCT faces of a sketch's regions, plus which sketch curve each edge came from. */
  private profileFaces(sk: SketchFeature, frame: Frame, off: V3 = [0, 0, 0], skip?: Set<string>, contours?: V2[]) {
    if (contours?.length) return this.contourFaces(sk, frame, off, skip, contours);
    const oc = this.oc;
    const prof = sketchProfile(sk, skip);
    if (prof.error) throw new FeatureError(prof.error.code, prof.error.message);
    const edgeEnt: [any, string][] = [];
    const edgeOf = (s: Seg) => this.segEdge(s, frame, off);
    const wireOf = (loop: Seg[]) => {
      const mk = new oc.BRepBuilderAPI_MakeWire_1();
      for (const s of loop) mk.Add_1(edgeOf(s));
      if (!mk.IsDone()) throw new FeatureError("E-SK-OPEN", "A sketch contour could not be closed.");
      return mk.Wire();
    };
    const faces = prof.faces.map((pf: ProfileFace) => {
      // The outer loop runs counter-clockwise about the sketch normal and holes clockwise, whichever
      // way the sketch's curves happen to be chained (a hole wire the same way round adds area).
      const oriented = (loop: Seg[], ccw: boolean) => {
        const w = wireOf(loop);
        return (polyArea(loopPolygon(loop)) > 0) === ccw ? w : oc.TopoDS.Wire_1(w.Reversed());
      };
      const mk = new oc.BRepBuilderAPI_MakeFace_15(oriented(pf.outer, true), true);
      for (const h of pf.holes) mk.Add(oriented(h, false));
      const fix = new oc.ShapeFix_Face_2(mk.Face());
      fix.Perform();
      const face = fix.Face();
      // Wire building and healing copy edges: match the face's edges to the sketch curves by position
      // (a point on the edge: an arc's centre of mass sits nearer a smaller concentric arc than its own middle).
      const segs = [pf.outer, ...pf.holes].flat();
      for (const e of this.sub(face, "EDGE")) {
        const p = this.pointNaming ? this.edgeOnPoint(e) : this.edgeMid(e);
        let best = segs[0], bd = Infinity;
        for (const sg of segs) { const d = this.segDist(sg, frame, off, p); if (d < bd) { bd = d; best = sg; } }
        edgeEnt.push([e, best.ent]);
      }
      return face;
    });
    return { faces, edgeEnt };
  }

  /** Ends and extremes of the outer loops of a sketch's regions (to find the profile's middle). */
  private profilePts(sk: SketchFeature): V2[] {
    const prof = sketchProfile(sk);
    if (prof.error) {
      // An open chain (a thin wall): its curves' ends and middles.
      const p = sketchPath(sk);
      if (!p.error && !p.closed && p.segs.length) return p.segs.flatMap(sg => loopPolygon([sg], 2));
      throw new FeatureError(prof.error.code, prof.error.message);
    }
    return prof.faces.flatMap(pf => pf.outer.flatMap(sg => (sg.kind === "circle" ? [[sg.c[0] - sg.r, sg.c[1]], [sg.c[0] + sg.r, sg.c[1]]] : sg.kind === "ellipse" ? [sg.el.c] : sg.kind === "spline" ? [sg.bz[0], sg.bz[sg.bz.length - 1]] : [sg.a, sg.b]))) as V2[];
  }

  /**
   * Selected contours (FR-FT-010): the sketch plane split by every curve of the sketch (crossing and
   * branching curves allowed), keeping the pieces that hold the picked points. Pieces next to each other
   * stay separate faces; the feature's fuse of their tools joins them.
   */
  private contourFaces(sk: SketchFeature, frame: Frame, off: V3, skip: Set<string> | undefined, contours: V2[]) {
    const oc = this.oc;
    const segs = sketchCurves(sk).filter(sg => !skip?.has(sg.ent));
    if (!segs.length) throw new FeatureError("E-SK-EMPTY", "The sketch has no closed region.");
    let span = 10;
    for (const sg of segs) for (const q of loopPolygon([sg], 8)) span = Math.max(span, Math.abs(q[0]), Math.abs(q[1]));
    for (const q of contours) span = Math.max(span, Math.abs(q[0]), Math.abs(q[1]));
    span = span * 2 + 10;
    const poly = new oc.BRepBuilderAPI_MakePolygon_1();
    for (const [u, v] of [[-span, -span], [span, -span], [span, span], [-span, span]] as V2[]) poly.Add_1(this.P(this.w(frame, [u, v], off)));
    poly.Close();
    const plane = new oc.BRepBuilderAPI_MakeFace_15(poly.Wire(), true).Face();
    const sp = new oc.BRepAlgoAPI_Splitter_1();
    const args = new oc.TopTools_ListOfShape_1(), tools = new oc.TopTools_ListOfShape_1();
    args.Append_1(plane);
    for (const sg of segs) tools.Append_1(this.segEdge(sg, frame, off));
    sp.SetArguments(args);
    sp.SetTools(tools);
    sp.SetFuzzyValue(1e-7 * span);
    sp.Build(new oc.Message_ProgressRange_1());
    if (!sp.IsDone() || sp.HasErrors()) throw new FeatureError("E-SK-CONTOUR", "The sketch's regions could not be found.");
    const pieces = this.sub(sp.Shape(), "FACE").map((x: any) => oc.TopoDS.Face_1(x));
    const inside = (face: any, q: V2) => {
      const cl = new oc.BRepClass_FaceClassifier_4(face, this.P(this.w(frame, q, off)), 1e-7 * span, false, 0);
      return cl.State() === oc.TopAbs_State.TopAbs_IN;
    };
    const corner: V2 = [span * 0.999, span * 0.999];
    const picked: any[] = [];
    for (const q of contours) {
      const face = pieces.find(x => inside(x, q));
      if (!face || inside(face, corner)) throw new FeatureError("E-SK-CONTOUR", "A selected contour is no longer a closed region: pick the contours again.");
      if (!picked.some(x => x.IsSame(face))) picked.push(face);
    }
    // Each edge is a piece of one curve: the nearest curve to its middle, measured along the whole curve.
    const lines = segs.map(sg => {
      const q = loopPolygon([sg], 64);
      if (sg.kind === "line" || sg.kind === "arc" || sg.kind === "earc") q.push(sg.b);
      else if (sg.kind === "spline") q.push(sg.bz[sg.bz.length - 1]);
      else q.push(q[0]);
      return q;
    });
    const o = add(frame.o, off);
    const edgeEnt: [any, string][] = [];
    for (const face of picked) for (const e of this.sub(face, "EDGE")) {
      const m3 = add(this.edgeMid(e), mul(o, -1));
      const u = dot(m3, frame.x), v = dot(m3, frame.y);
      let best = 0, bd = Infinity;
      lines.forEach((q, k) => {
        for (let i = 0; i + 1 < q.length; i++) {
          const a = q[i], b = q[i + 1], vx = b[0] - a[0], vy = b[1] - a[1], L = vx * vx + vy * vy || 1;
          const t = Math.max(0, Math.min(1, ((u - a[0]) * vx + (v - a[1]) * vy) / L));
          const d = Math.hypot(u - a[0] - t * vx, v - a[1] - t * vy);
          if (d < bd) { bd = d; best = k; }
        }
      });
      edgeEnt.push([e, segs[best].ent]);
    }
    return { faces: picked, edgeEnt };
  }

  /** One B-spline edge through cubic Bézier poles (3n + 1): joined with triple knots at the chord lengths, then the interior knots dropped (the interpolant is C2). */
  private bezierEdge(bz: V3[]): any {
    const oc = this.oc;
    const n = (bz.length - 1) / 3;
    const poles = new oc.TColgp_Array1OfPnt_2(1, bz.length);
    bz.forEach((q, i) => poles.SetValue(i + 1, this.P(q)));
    const knots = new oc.TColStd_Array1OfReal_2(1, n + 1), mults = new oc.TColStd_Array1OfInteger_2(1, n + 1);
    // Knots at the chord lengths the interpolant was parametrised by, so the joins are C2 in the parameter too.
    let u = 0;
    for (let i = 0; i <= n; i++) {
      if (i) u += d3(bz[3 * i], bz[3 * i - 3]) || 1e-9;
      knots.SetValue(i + 1, u); mults.SetValue(i + 1, i === 0 || i === n ? 4 : 3);
    }
    const curve = new oc.Geom_BSplineCurve_1(poles, knots, mults, 3, false);
    for (let i = n; i >= 2; i--) curve.RemoveKnot(i, 1, 1e-7 * (1 + Math.abs(bz[0][0]) + Math.abs(bz[0][1]) + Math.abs(bz[0][2])));
    return new oc.BRepBuilderAPI_MakeEdge_24(new oc.Handle_Geom_Curve_2(curve)).Edge();
  }

  /** An OCCT edge for a sketch curve placed on its plane (moved by `off`). */
  private segEdge(s: Seg, frame: Frame, off: V3 = [0, 0, 0]): any {
    const oc = this.oc;
    const nrm = this.D(frame.n);
    let e: any;
    if (s.kind === "line") e = new oc.BRepBuilderAPI_MakeEdge_3(this.P(this.w(frame, s.a, off)), this.P(this.w(frame, s.b, off))).Edge();
    else if (s.kind === "spline" && s.rq) {
      // A conic (FR-SK-021): the exact rational quadratic, so mass properties stay exact too.
      const [a, v, b, wt] = s.rq;
      const poles = new oc.TColgp_Array1OfPnt_2(1, 3), wts = new oc.TColStd_Array1OfReal_2(1, 3);
      [a, v, b].forEach((q, i) => { poles.SetValue(i + 1, this.P(this.w(frame, q, off))); wts.SetValue(i + 1, i === 1 ? wt : 1); });
      const knots = new oc.TColStd_Array1OfReal_2(1, 2), mults = new oc.TColStd_Array1OfInteger_2(1, 2);
      knots.SetValue(1, 0); knots.SetValue(2, 1); mults.SetValue(1, 3); mults.SetValue(2, 3);
      const curve = new oc.Geom_BSplineCurve_2(poles, wts, knots, mults, 2, false, false);
      e = new oc.BRepBuilderAPI_MakeEdge_24(new oc.Handle_Geom_Curve_2(curve)).Edge();
    } else if (s.kind === "spline" && s.bs) {
      // A style spline (FR-SK-019 P5): its clamped B-spline as it is.
      const { poles: P, knots: K, mults: M, deg } = s.bs;
      const poles = new oc.TColgp_Array1OfPnt_2(1, P.length);
      P.forEach((q, i) => poles.SetValue(i + 1, this.P(this.w(frame, q, off))));
      const knots = new oc.TColStd_Array1OfReal_2(1, K.length), mults = new oc.TColStd_Array1OfInteger_2(1, K.length);
      K.forEach((u, i) => { knots.SetValue(i + 1, u); mults.SetValue(i + 1, M[i]); });
      const curve = new oc.Geom_BSplineCurve_1(poles, knots, mults, deg, false);
      e = new oc.BRepBuilderAPI_MakeEdge_24(new oc.Handle_Geom_Curve_2(curve)).Edge();
    } else if (s.kind === "spline") {
      e = this.bezierEdge(s.bz.map(q => this.w(frame, q, off)));
    } else if (s.kind === "ellipse" || s.kind === "earc") {
      // gp_Elips wants the major radius first: swap the axes when the "minor" one is longer.
      const { c, u, r1, r2 } = s.el;
      const x: V2 = r1 >= r2 ? u : [-u[1], u[0]];
      const xw = add(this.w(frame, [c[0] + x[0], c[1] + x[1]], off), mul(this.w(frame, c, off), -1));
      const el = new oc.gp_Elips_2(new oc.gp_Ax2_2(this.P(this.w(frame, c, off)), nrm, this.D(xw)), Math.max(r1, r2), Math.min(r1, r2));
      if (s.kind === "ellipse") e = new oc.BRepBuilderAPI_MakeEdge_12(el).Edge();
      else {
        const pa = this.P(this.w(frame, s.a, off)), pb = this.P(this.w(frame, s.b, off));
        e = s.ccw ? new oc.BRepBuilderAPI_MakeEdge_14(el, pa, pb).Edge() : oc.TopoDS.Edge_1(new oc.BRepBuilderAPI_MakeEdge_14(el, pb, pa).Edge().Reversed());
      }
    } else {
      const circ = new oc.gp_Circ_2(new oc.gp_Ax2_2(this.P(this.w(frame, s.c, off)), nrm, this.D(frame.x)), s.r);
      if (s.kind === "circle") e = new oc.BRepBuilderAPI_MakeEdge_8(circ).Edge();
      else {
        const pa = this.P(this.w(frame, s.a, off)), pb = this.P(this.w(frame, s.b, off));
        // Arc from a to b counter-clockwise about the normal, reversed when the loop runs the other way.
        e = s.ccw ? new oc.BRepBuilderAPI_MakeEdge_10(circ, pa, pb).Edge() : oc.TopoDS.Edge_1(new oc.BRepBuilderAPI_MakeEdge_10(circ, pb, pa).Edge().Reversed());
      }
    }
    return e;
  }

  /** Distance from a point to (the middle of) a sketch curve placed in the world. */
  private segDist(s: Seg, frame: Frame, off: V3, p: V3) {
    if (s.kind === "line") return d3(this.w(frame, [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2], off), p);
    if (s.kind === "ellipse" || s.kind === "earc" || s.kind === "spline") {
      // Nearest of a few points along the curve.
      const pts = loopPolygon([s], 16);
      if (s.kind === "earc") pts.push(s.b);
      if (s.kind === "spline") pts.push(s.bz[s.bz.length - 1]);
      return Math.min(...pts.map(q => d3(this.w(frame, q, off), p)));
    }
    const c = this.w(frame, s.c, off);
    if (s.kind === "circle") return Math.abs(d3(c, p) - s.r) + Math.abs((p[0] - c[0]) * frame.n[0] + (p[1] - c[1]) * frame.n[1] + (p[2] - c[2]) * frame.n[2]);
    const a0 = Math.atan2(s.a[1] - s.c[1], s.a[0] - s.c[0]);
    let a1 = Math.atan2(s.b[1] - s.c[1], s.b[0] - s.c[0]);
    if (s.ccw) { while (a1 <= a0) a1 += 2 * Math.PI; } else { while (a1 >= a0) a1 -= 2 * Math.PI; }
    const t = (a0 + a1) / 2;
    return d3(this.w(frame, [s.c[0] + s.r * Math.cos(t), s.c[1] + s.r * Math.sin(t)], off), p);
  }

  // ---------- features ----------

  private sweep(f: Feature & { type: "extrude" | "revolve" }, doc: PartDoc, prev: Named | null, frames: Record<string, Frame>): Named {
    const oc = this.oc;
    const sk = doc.features.find(x => x.id === f.sketch);
    if (!sk || sk.type !== "sketch") throw new FeatureError("E-FT-NOSKETCH", "The feature's sketch is missing.");
    if (sk.suppressed) throw new FeatureError("E-FT-PARENT", "The feature's sketch is suppressed.");
    const frame = frames[sk.id] ?? this.frameOf(sk, prev, frames);
    let tools: Named[] = [];
    let split = false;
    // Start from (FR-FT-013): the profile moves along the sketch normal before it is swept.
    const so = f.type === "extrude" ? mul(frame.n, this.startShift(f, frame, prev, frames)) : [0, 0, 0] as V3;
    if (f.type === "extrude") {
      // Direction 2 with its own end condition (FR-FT-011): a second one-way extrusion the other way,
      // its far cap named as the start cap of a two-way prism; blind both ways stays one prism.
      const apart = dir2Apart(f);
      tools = this.extrudeTools(apart ? { ...f, depth2: undefined } : f, sk, frame, prev, frames, so);
      if (apart) {
        const g = dir2Feature(f);
        // With Direction 2's own draft (FR-FT-014) its side faces are not coplanar with Direction 1's: own names.
        const side = `${f.id}:side:`, side2 = f.draft2 !== undefined;
        const ren = (n: string) => n === `${f.id}:end` ? `${f.id}:start` : n === `${f.id}:start` ? `${f.id}:mid` : n.startsWith(`${f.id}:new:`) ? `${f.id}:new2:${n.slice(f.id.length + 5)}`
          : side2 && n.startsWith(side) ? `${f.id}:side2:${n.slice(side.length)}` : n;
        for (const t of this.extrudeTools(g, sk, frame, prev, frames, so)) tools.push({ ...t, names: t.names.map(ren) });
      }
    } else {
      const { A, dirV, ax } = this.revolveAxis(f, sk, frame, prev, frames);
      const sgn = f.flip ? -1 : 1;
      const upto = f.end === "upto";
      let angle = Math.min(f.angle.v, Math.PI * 2);
      if (upto) angle = this.revolveUpTo(f, sk, frame, A, mul(unit(dirV), sgn), prev, frames);
      // Direction 2 (blind only): the profile turns back first, then sweeps both angles.
      const back = upto ? 0 : f.mid ? angle / 2 : Math.max(0, Math.min(f.angle2?.v ?? 0, Math.PI * 2 - angle));
      if (!(angle > 1e-9)) throw new FeatureError("E-FT-ZERO", "The angle must be more than 0.");
      if (!f.mid) angle += back;
      // A solid profile line may be the axis too (a CAD app allows it): leave the axis out only when the
      // profile closes without it, so a stand-alone line or centreline still works as before.
      const axSkip = ax ? new Set([ax.id]) : undefined;
      const skip = ax && (ax.cons || (!f.contours?.length && !sketchProfile(sk, axSkip).error)) ? axSkip : undefined;
      const open = f.thin && !f.contours?.length ? this.openThin(sk, frame, [0, 0, 0], f.thin, !ax || ax.cons ? undefined : axSkip) : null;
      const { faces, edgeEnt } = open ?? this.profileFaces(sk, frame, [0, 0, 0], skip, f.contours);
      const turned = faces.flatMap(face0 => this.axisSplit(f.thin && !open ? this.thinFace(face0, f.thin) : face0, A, dirV, frame.n, edgeEnt));
      split = turned.length > faces.length;
      for (let face0 of turned) {
        let face = face0;
        if (back > 1e-9 && angle < Math.PI * 2 - 1e-9) {
          const tr = new oc.gp_Trsf_1();
          tr.SetRotation_1(new oc.gp_Ax1_2(this.P(A), this.D(dirV)), -sgn * back);
          const mk = new oc.BRepBuilderAPI_Transform_2(face, tr, false);
          face = mk.Shape();
          face0 = face;
          // Edge names follow the rotated copy.
          for (const pair of edgeEnt) { const m = this.list(mk.Modified(pair[0])); if (m.length) pair[0] = oc.TopoDS.Edge_1(m[0]); }
        }
        const mk = new oc.BRepPrimAPI_MakeRevol_1(face, new oc.gp_Ax1_2(this.P(A), this.D(mul(dirV, sgn))), angle, false);
        mk.Build(new oc.Message_ProgressRange_1());
        if (!mk.IsDone()) throw new FeatureError("E-FT-FAIL", "The revolve failed. Is the profile crossing the axis?");
        tools.push(this.nameSweep(mk, f.id, edgeEnt, mk.Shape()));
      }
    }
    // Several regions: fuse the tools first, in one operation. Picked contours next to each other leave
    // their shared curve as split faces; those halves (same name) are joined again, as one profile would give.
    let tool = this.fuseAll(tools, f.id);
    if (tools.length > 1 && (split || f.contours?.length || (f.type === "extrude" && dir2Apart(f)))) tool = this.unifyAlike(tool);
    if (!(f.type === "extrude" && f.outside)) this.tools.set(f.id, [{ shape: tool, op: f.op === "boss" ? "fuse" : "cut" }]);
    if (f.op === "boss" && prev && f.merge === false) return this.compoundOf([...this.bodyList(prev), tool]);
    // Feature scope (FR-FT-007): only the picked bodies are cut or merged with; the others stay as they are.
    const sc = this.scoped(f, prev);
    if (sc.keep.length) return this.compoundOf([...sc.keep, ...this.bodyList(this.applySwept(f, tool, sc.target, frame, so))]);
    return this.applySwept(f, tool, prev, frame, so);
  }

  /** Feature scope: the picked bodies as one target, and the bodies left alone. */
  private scoped(f: { scope?: FaceRef[] }, prev: Named | null): { target: Named | null; keep: Named[] } {
    if (!prev || !f.scope?.length) return { target: prev, keep: [] };
    const list = this.bodyList(prev);
    if (list.length < 2) return { target: prev, keep: [] };
    const idx = this.pickedBodies(list, prev, f.scope);
    return { target: this.compoundOf(list.filter((_, i) => idx.includes(i))), keep: list.filter((_, i) => !idx.includes(i)) };
  }

  /** A rounded or chamfered body still has about the volume it had (a broken result has none). */
  private sensible(shape: any, before: number) {
    if (!(before > 1e-9)) return true;
    const v = this.volume(shape);
    return Number.isFinite(v) && v > 1e-9 && Math.abs(v - before) <= 0.5 * Math.max(before, 1e-9);
  }

  /** A cut that takes the whole body away leaves nothing to show or build on (an empty compound crashed the mesher). */
  private notEmptied(out: Named) {
    if (this.volume(out.shape) < 1e-9) throw new FeatureError("E-FT-EMPTY", "The cut removes the whole body.");
  }

  /** Joins an extrude or revolve tool to the body, or cuts it out. */
  private applySwept(f: Feature & { type: "extrude" | "revolve" }, tool: Named, prev: Named | null, frame: Frame, so: V3): Named {
    if (f.op === "boss" && prev && f.type === "extrude") {
      // A boss standing on the body (embossed text, a pad on a face): when the body lies wholly behind
      // the plane the tool starts from, the two only touch, and gluing skips the slow intersection of
      // the coplanar faces (a 25-letter emboss: 6 s → 1 s).
      // Both checks together prove it whatever the end condition; a wrong guess only falls back.
      const ahead = mul(frame.n, f.flip ? -1 : 1);
      const back = f.end === "mid" ? f.depth.v / 2 : f.end === "blind" ? f.depth2?.v ?? 0 : 0;
      const start = add(add(frame.o, so), mul(ahead, -back));
      if (!dir2Apart(f) && this.reach(prev.shape, start, ahead) < 1e-5 && this.reach(tool.shape, start, mul(ahead, -1)) < 1e-5) return this.joinFlush(this.bool("fuse", prev, tool, f.id, true), f.id, prev);
    }
    if (f.op === "boss") return prev ? this.joinFlush(this.bool("fuse", prev, tool, f.id), f.id, prev) : tool;
    if (!prev) throw new FeatureError("E-FT-NOBODY", "There is no body to cut yet.");
    const out = this.bool(f.type === "extrude" && f.outside ? "common" : "cut", prev, tool, f.id);
    if (Math.abs(this.volume(out.shape) - this.volume(prev.shape)) < 1e-9) throw new FeatureError("E-FT-NOCHANGE", "The cut does not touch the body.");
    this.notEmptied(out);
    return this.joinFlush(out, f.id, prev);
  }

  /** The tool solids of a one- or two-way (blind) extrusion, one per profile region. */
  private extrudeTools(f: ExtrudeFeature, sk: SketchFeature, frame: Frame, prev: Named | null, frames: Record<string, Frame>, so: V3): Named[] {
    const oc = this.oc;
    if (f.end === "upto" || f.end === "offset") return this.upTo(f, sk, frame, prev, frames, so);
    const tools: Named[] = [];
    // A cut goes into the material (against the sketch normal); Reverse direction flips either.
    let dir = (f.op === "cut" ? -1 : 1) * (f.flip ? -1 : 1);
    let d1 = f.depth.v, d2 = f.depth2?.v ?? 0;
    let target: Named | null = null;
    if (f.end === "mid") { d2 = d1 / 2; d1 = d1 / 2; }
    if (f.end === "vertex") {
      // Up to vertex: as far as the vertex's level, toward it.
      const s = dot(add(this.vertexPos(f.upToVertex, prev, frames), mul(add(frame.o, so), -1)), frame.n);
      if (Math.abs(s) < 1e-7) throw new FeatureError("E-FT-ZERO", "The vertex is level with the start of the extrusion.");
      dir = Math.sign(s); d1 = Math.abs(s); d2 = 0;
    }
    if (f.end === "next") {
      if (!prev) throw new FeatureError("E-FT-NOBODY", "Up to next needs a body.");
      d1 = this.reach(prev.shape, add(frame.o, so), mul(frame.n, dir)) + 1; d2 = 0;
    }
    if (f.end === "body") {
      // Up to body: like up to next, against the picked solid only.
      if (!prev) throw new FeatureError("E-FT-NOBODY", "Up to body needs a body.");
      if (!f.upToBody) throw new FeatureError("E-FT-UPBODY", "Pick the body the extrusion goes up to.");
      const list = this.bodyList(prev);
      target = list[this.bodyIndex(list, prev, f.upToBody)];
      d1 = this.reach(target.shape, add(frame.o, so), mul(frame.n, dir)) + 1; d2 = 0;
    }
    if (f.end === "through" || f.end === "through2") {
      if (!prev) throw new FeatureError("E-FT-NOBODY", "Through all needs a body to cut.");
      d1 = this.size(prev.shape) * 2 + 1;
      // Through all both: as far again behind the sketch plane.
      d2 = f.end === "through2" ? d1 : 0;
    }
    if (!(d1 + d2 > 1e-6)) throw new FeatureError("E-FT-ZERO", "The depth must be more than 0.");
    const off = add(so, mul(frame.n, -d2 * dir));
    const open = f.thin && !f.contours?.length ? this.openThin(sk, frame, off, f.thin) : null;
    const { faces, edgeEnt } = open ?? this.profileFaces(sk, frame, off, undefined, f.contours);
    for (const face0 of faces) {
      const face = f.thin && !open ? this.thinFace(face0, f.thin) : face0;
      const mk = new oc.BRepPrimAPI_MakePrism_1(face, this.V(mul(frame.n, (d1 + d2) * dir)), false, true);
      mk.Build(new oc.Message_ProgressRange_1());
      if (!mk.IsDone()) throw new FeatureError("E-FT-FAIL", "The extrusion failed.");
      let t = this.nameSweep(mk, f.id, edgeEnt, mk.Shape());
      // Draft while extruding: the side faces taper about the sketch plane, away from it.
      if (f.draft && Math.abs(f.draft.angle.v) > 1e-9) {
        const a = f.draft.angle.v;
        if (Math.abs(a) >= Math.PI / 2 - 1e-3) throw new FeatureError("E-DRAFT-ANGLE", "The draft angle must be between 0° and 90°.");
        const sides = t.faces.filter((_x, i) => t.names[i].includes(":side:") || t.names[i].includes(":new:"));
        t = this.applyDraft(t, sides, mul(frame.n, dir), f.draft.outward ? -a : a, add(this.w(frame, [0, 0]), off), f.id);
      }
      if (f.end === "next") t = this.upToNext(t, prev!, f, add(frame.o, so), mul(frame.n, dir), d1);
      if (f.end === "body") t = this.upToNext(t, target!, f, add(frame.o, so), mul(frame.n, dir), d1);
      tools.push(t);
    }
    return tools;
  }

  /**
   * Up to face/plane (FR-FT-011): a long prism toward the target, then the part beyond the
   * target's plane cut away with a slab; the target's face becomes the feature's end face.
   * Flat faces and planes only in P1.
   */
  private upTo(f: Feature & { type: "extrude" }, sk: SketchFeature, frame: Frame, prev: Named | null, frames: Record<string, Frame>, so: V3 = [0, 0, 0]): Named[] {
    const oc = this.oc;
    if (!f.upTo) throw new FeatureError("E-FT-UPTO", "Pick the face or plane the extrusion goes up to.");
    let target: Frame;
    try { target = this.planeFrame(f.upTo, prev, frames); }
    catch (err) {
      if (err instanceof FeatureError && err.code === "E-FT-NOTPLANAR") throw new FeatureError("E-FT-UPTO", "Up to face needs a flat face or a plane.");
      throw err;
    }
    // Where the profile's middle (or the picked contours' middle) meets the target along the sketch normal.
    const pts = f.contours?.length ? f.contours : this.profilePts(sk);
    const mid: [number, number] = [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];
    const c = add(this.w(frame, mid), so);
    const den = dot(frame.n, target.n);
    if (Math.abs(den) < 1e-9) throw new FeatureError("E-FT-UPTO", "The face is parallel to the extrusion direction.");
    let s = dot(add(target.o, mul(c, -1)), target.n) / den;
    if (Math.abs(s) < 1e-7) throw new FeatureError("E-FT-ZERO", "The face is in the sketch plane.");
    if (f.end === "offset") {
      // Offset from surface: stop short of the face by the distance (past it when reversed).
      const o = (f.upToOffset?.v ?? 0) * (f.reverseOffset ? -1 : 1);
      const s2 = s - Math.sign(s) * o;
      if (Math.abs(s2) < 1e-7 || Math.sign(s2) !== Math.sign(s)) throw new FeatureError("E-FT-OFFSET", "The offset is larger than the distance to the face.");
      target = { ...target, o: add(target.o, mul(target.n, (s2 - s) * den)) };
      s = s2;
    }
    const dir = Math.sign(s);
    const big = Math.abs(s) * 2 + (prev ? this.size(prev.shape) : 0) * 2 + 10;
    // Thin walls go up to the face too (closed profiles were not thinned here before 1.782.0).
    const open = f.thin && !f.contours?.length ? this.openThin(sk, frame, so, f.thin) : null;
    const { faces: faces0, edgeEnt } = open ?? this.profileFaces(sk, frame, so, undefined, f.contours);
    const faces = f.thin && !open ? faces0.map(x => this.thinFace(x, f.thin!)) : faces0;
    const tools: Named[] = [];
    for (const face of faces) {
      const mk = new oc.BRepPrimAPI_MakePrism_1(face, this.V(mul(frame.n, big * dir)), false, true);
      mk.Build(new oc.Message_ProgressRange_1());
      if (!mk.IsDone()) throw new FeatureError("E-FT-FAIL", "The extrusion failed.");
      tools.push(this.nameSweep(mk, f.id, edgeEnt, mk.Shape()));
    }
    // The slab: a big square on the target plane, swept away from the sketch.
    const span = big * 4;
    const pf = new oc.BRepBuilderAPI_MakeFace_9(new oc.gp_Pln_2(new oc.gp_Ax3_3(this.P(target.o), this.D(target.n), this.D(target.x))), -span, span, -span, span).Face();
    const away = Math.sign(dot(frame.n, target.n)) * dir;
    const mk = new oc.BRepPrimAPI_MakePrism_1(pf, this.V(mul(target.n, span * away)), false, true);
    mk.Build(new oc.Message_ProgressRange_1());
    const slabFaces = this.sub(mk.Shape(), "FACE");
    const first = this.sub(mk.FirstShape(), "FACE");
    const slab: Named = { shape: mk.Shape(), faces: slabFaces, names: slabFaces.map(x => (first.some(g => g.IsSame(x)) ? `${f.id}:end` : `${f.id}:slab`)) };
    return tools.map(t => {
      const out = this.bool("cut", t, slab, f.id);
      if (out.names.some(n => n === `${f.id}:slab`)) throw new FeatureError("E-FT-UPTO", "The extrusion does not reach that face.");
      return out;
    });
  }

  /** Where a vertex reference is: an edge end or a reference point. */
  private vertexPos(r: VertexRef | undefined, body: Named | null, frames: Record<string, Frame>): V3 {
    if (!r) throw new FeatureError("E-FT-VERTEX", "Pick a vertex.");
    if ("point" in r) {
      const fr = frames[r.point];
      if (!fr) throw new FeatureError("E-FT-PARENT", "The reference point is missing or suppressed.");
      return fr.o;
    }
    return this.refPoint({ id: "", type: "point", name: "", mode: "vertex", edge: r.edge, at: r.at }, body).o;
  }

  /** Start from (FR-FT-013): how far the profile moves along the sketch normal. */
  private startShift(f: ExtrudeFeature, frame: Frame, prev: Named | null, frames: Record<string, Frame>): number {
    if (f.start === "offset") return (f.startOffset?.v ?? 0) * (f.startReverse ? -1 : 1);
    if (f.start === "vertex") return dot(add(this.vertexPos(f.startVertex, prev, frames), mul(frame.o, -1)), frame.n);
    if (f.start !== "surface") return 0;
    if (!f.startRef) throw new FeatureError("E-FT-START", "Pick the face or plane the extrusion starts from.");
    let target: Frame;
    try { target = this.planeFrame(f.startRef, prev, frames); }
    catch (err) {
      if (err instanceof FeatureError && err.code === "E-FT-NOTPLANAR") throw new FeatureError("E-FT-START", "Start from a face needs a flat face or a plane.");
      throw err;
    }
    if (Math.abs(Math.abs(dot(target.n, frame.n)) - 1) > 1e-6) throw new FeatureError("E-FT-START", "The start face must be parallel to the sketch.");
    return dot(add(target.o, mul(frame.o, -1)), target.n) / dot(frame.n, target.n);
  }

  /**
   * Up to next (FR-FT-012): a long tool, then the piece of it next to the profile: for a boss the
   * gap up to the body, for a cut the material up to where it first opens into a void.
   */
  private upToNext(tool: Named, body: Named, f: ExtrudeFeature, start: V3, dirN: V3, len: number): Named {
    const oc = this.oc, A = oc.TopAbs_ShapeEnum;
    const piece = this.bool(f.op === "boss" ? "cut" : "common", tool, body, f.id);
    const level = (s: any) => {
      const map = new oc.TopTools_IndexedMapOfShape_1();
      oc.TopExp.MapShapes_1(s, A.TopAbs_VERTEX, map);
      let lo = Infinity, hi = -Infinity;
      for (let i = 1; i <= map.Extent(); i++) {
        const d = dot(add(this.xyz(oc.BRep_Tool.Pnt(oc.TopoDS.Vertex_1(map.FindKey(i)))), mul(start, -1)), dirN);
        lo = Math.min(lo, d); hi = Math.max(hi, d);
      }
      return [lo, hi];
    };
    let best: any = null, bestLo = Infinity, bestHi = 0;
    for (const ex = new oc.TopExp_Explorer_2(piece.shape, A.TopAbs_SOLID, A.TopAbs_SHAPE); ex.More(); ex.Next()) {
      const s = oc.TopoDS.Solid_1(ex.Current());
      const [lo, hi] = level(s);
      if (Math.abs(lo) < Math.abs(bestLo)) { best = s; bestLo = lo; bestHi = hi; }
    }
    if (!best || Math.abs(bestLo) > 1e-4) throw new FeatureError(f.op === "boss" ? "E-FT-NEXT" : "E-FT-NOCHANGE", f.op === "boss" ? "The profile starts inside the body: there is no gap up to the next face." : "The cut does not touch the body.");
    if (f.op === "boss" && bestHi > len - 1e-3) throw new FeatureError("E-FT-NEXT", "Nothing is in the way: the extrusion never meets the body.");
    const faces = this.sub(best, "FACE");
    const names = faces.map((x, i) => { const j = piece.faces.findIndex(g => g.IsSame(x)); return j >= 0 ? piece.names[j] : `${f.id}:new:${i}`; });
    return { shape: best, faces, names };
  }

  /** Names the faces of a prism or revolution from the sketch curves they were swept from. */
  private nameSweep(mk: any, fid: string, edgeEnt: [any, string][], shape: any): Named {
    const faces = this.sub(shape, "FACE");
    const names: (string | null)[] = faces.map(() => null);
    const count = new Map<string, number>();
    for (const [e, ent] of edgeEnt) {
      for (const g of this.list(mk.Generated(e))) {
        const i = faces.findIndex(f => f.IsSame(g));
        if (i < 0) continue;
        const k = count.get(ent) ?? 0;
        count.set(ent, k + 1);
        names[i] = k ? `${fid}:side:${ent}:${k}` : `${fid}:side:${ent}`;
      }
    }
    const first = mk.FirstShape(), last = mk.LastShape();
    const firstFaces = this.sub(first, "FACE"), lastFaces = this.sub(last, "FACE");
    faces.forEach((f, i) => {
      if (names[i]) return;
      if (firstFaces.some(g => g.IsSame(f))) names[i] = `${fid}:start`;
      else if (lastFaces.some(g => g.IsSame(f))) names[i] = `${fid}:end`;
    });
    // OCCT reports no generated face for a line square to a revolve's axis (the flat ring it sweeps), so
    // such faces had only `:new:k` names, which change when the profile does. From naming version 3 they
    // take their line's name: the unnamed face a point of the line lies on.
    if (this.flatNaming) for (const [e, ent] of edgeEnt) {
      if (this.list(mk.Generated(e)).length) continue;
      const p = this.edgeOnPoint(e);
      let at = -1, best = 1e-6;
      faces.forEach((f, i) => { if (names[i]) return; const d = Math.hypot(...sub3(this.nearestOn(f, p), p)); if (d < best) { best = d; at = i; } });
      if (at < 0) continue;
      const k = count.get(ent) ?? 0;
      count.set(ent, k + 1);
      names[at] = k ? `${fid}:side:${ent}:${k}` : `${fid}:side:${ent}`;
    }
    let k = 0;
    return { shape, faces, names: names.map(n => n ?? `${fid}:new:${k++}`) };
  }

  /** `a` minus a tool solid whose faces are named `<fid>:t<i>` (assembly features, FR-ASM-027). */
  cutBy(a: Named, tool: any, fid: string): Named {
    const faces = this.sub(tool, "FACE");
    return this.bool("cut", a, { shape: tool, faces, names: faces.map((_f, i) => `${fid}:t${i}`) }, fid);
  }

  /**
   * `a` op `b`. `glue` (fuse only) says the two only touch, never overlap: OCCT then skips intersecting
   * faces that lie on each other (BOPAlgo_GlueShift), which is much faster for many coplanar faces.
   */
  private bool(kind: "fuse" | "cut" | "common", a: Named, b: Named, fid: string, glue = false): Named {
    const oc = this.oc;
    if (kind === "cut" && !glue) { const near = this.cutNear(a, b, fid); if (near) return near; }
    const pr = new oc.Message_ProgressRange_1();
    let mk: any;
    if (glue && kind !== "common") {
      mk = kind === "fuse" ? new oc.BRepAlgoAPI_Fuse_1() : new oc.BRepAlgoAPI_Cut_1();
      const A = new oc.TopTools_ListOfShape_1(), B = new oc.TopTools_ListOfShape_1();
      A.Append_1(a.shape); B.Append_1(b.shape);
      mk.SetArguments(A); mk.SetTools(B);
      mk.SetGlue(oc.BOPAlgo_GlueEnum.BOPAlgo_GlueShift);
      mk.Build(pr);
    } else mk = kind === "fuse" ? new oc.BRepAlgoAPI_Fuse_3(a.shape, b.shape, pr)
      : kind === "cut" ? new oc.BRepAlgoAPI_Cut_3(a.shape, b.shape, pr)
      : new oc.BRepAlgoAPI_Common_3(a.shape, b.shape, pr);
    if (!mk.IsDone() || mk.HasErrors()) throw new FeatureError("E-FT-BOOL", kind === "fuse" ? "The new material could not be joined to the body." : "The cut failed.");
    if (kind === "fuse" && !glue) {
      // Material that only touches the body, with a gap of sketch round-off (a few 1e-6 mm, e.g. a boss
      // drawn on a snapped edge), stayed a separate solid (Leuenberger exam #82). When the plain fuse
      // joins nothing, fuse again with a fuzzy value of 1e-5 mm, about a CAD app's modelling tolerance.
      const n = this.solids(mk.Shape());
      if (n > 1 && n >= this.solids(a.shape) + this.solids(b.shape)) {
        const fz = new oc.BRepAlgoAPI_Fuse_1();
        const A = new oc.TopTools_ListOfShape_1(), B = new oc.TopTools_ListOfShape_1();
        A.Append_1(a.shape); B.Append_1(b.shape);
        fz.SetArguments(A); fz.SetTools(B);
        fz.SetFuzzyValue(FUSE_FUZZ);
        fz.Build(new oc.Message_ProgressRange_1());
        if (fz.IsDone() && !fz.HasErrors() && this.solids(fz.Shape()) < n) return this.carry(fz, [a, b], fz.Shape(), fid);
      }
    }
    return this.carry(mk, [a, b], mk.Shape(), fid);
  }

  /**
   * A cut from a body of several solids, made only on the solids the tool's box meets; the others are kept as they
   * are, in their places. A Boolean on the whole compound intersects every solid with every tool: 16 holes drilled
   * in 4 foot plates of a 24-solid weldment took 2.7 s. Null when there is nothing to skip.
   */
  private cutNear(a: Named, b: Named, fid: string): Named | null {
    const oc = this.oc;
    const list = this.bodyList(a);
    if (list.length < 2) return null;
    const boxOf = (shape: any) => { const bx = new oc.Bnd_Box_1(); oc.BRepBndLib.Add(shape, bx, false); bx.Enlarge(1e-4); return bx; };
    // Each tool solid's own box: the union of 16 long through-hole cylinders spans every plate. Each solid is cut by
    // the tools whose boxes meet its own.
    const tools = this.bodyList(b), tbs = tools.map(t => boxOf(t.shape));
    const near = list.map(x => { const bx = boxOf(x.shape); return tools.filter((_t, k) => !tbs[k].IsOut_4(bx)); });
    if (near.every(n => n.length === tools.length) || !near.some(n => n.length)) return null;
    // A solid cut by the same tools as in the last rebuild is taken from then (an early edit rebuilds every hole).
    const cutOne = (x: Named, ts: Named[]): Named => {
      const key = [fid, this.shapeSig(x), ...ts.map(t => this.shapeSig(t))].join("#");
      const hit = this.cutMemo.get(key);
      if (hit) { this.cutMemo.delete(key); this.cutMemo.set(key, hit); return hit; }
      const out = this.bool("cut", x, ts.length === 1 ? ts[0] : this.compoundOf(ts), fid);
      this.cutMemo.set(key, out);
      if (this.cutMemo.size > 400) this.cutMemo.delete(this.cutMemo.keys().next().value as string);
      return out;
    };
    return this.compoundOf(list.flatMap((x, i) => (near[i].length ? this.bodyList(cutOne(x, near[i])) : [x])));
  }

  /** Solid cuts kept by what they were made from (`cutNear`). */
  private cutMemo = new Map<string, Named>();

  /** A body's exact geometry and face names in one string: two bodies with the same one are the same body. */
  private shapeSig(b: Named): string {
    const oc = this.oc;
    const box = new oc.Bnd_Box_1();
    oc.BRepBndLib.Add(b.shape, box, false);
    const lo = box.CornerMin(), hi = box.CornerMax(), r = (x: number) => x.toFixed(6);
    return [b.faces.length, this.sub(b.shape, "EDGE").length, this.volume(b.shape).toPrecision(12), r(lo.X()), r(lo.Y()), r(lo.Z()), r(hi.X()), r(hi.Y()), r(hi.Z()), b.names.join(",")].join("|");
  }

  /**
   * All the tools fused in one operation (the first as the argument, the rest as tools): one pass
   * instead of one per tool, each on a growing result (a 25-letter text: 8 s → 0.3 s).
   */
  /**
   * Cuts every tool from `body` in one Boolean. `touched[i]`: tool i left a face (or a piece of one) in the result.
   * Null when the Boolean fails, so the caller can cut them one by one.
   */
  private cutAll(body: Named, tools: Named[], fid: string): { body: Named; touched: boolean[] } | null {
    const oc = this.oc;
    try {
      const mk = new oc.BRepAlgoAPI_Cut_1();
      const A = new oc.TopTools_ListOfShape_1(), B = new oc.TopTools_ListOfShape_1();
      A.Append_1(body.shape);
      for (const t of tools) B.Append_1(t.shape);
      mk.SetArguments(A); mk.SetTools(B);
      mk.Build(new oc.Message_ProgressRange_1());
      if (!mk.IsDone() || mk.HasErrors()) return null;
      // A copy counts when it leaves a face of its own in the result: one lying wholly outside the body
      // loses every face, and one lying in a hole that is already there shares its faces with the body's.
      const images = (f: any): any[] => { if (mk.IsDeleted(f)) return []; const m = this.list(mk.Modified(f)); return m.length ? m : [f]; };
      const mine = body.faces.flatMap(images);
      const made = this.sub(mk.Shape(), "FACE");
      const touched = tools.map(t => t.faces.some(f => images(f).some(g => made.some(x => x.IsSame(g)) && !mine.some(x => x.IsSame(g)))));
      return { body: this.carry(mk, [body, ...tools], mk.Shape(), fid), touched };
    } catch { return null; }
  }
  /** The boxes of a shape's solids (of the whole shape when it has none), as [x0, y0, z0, x1, y1, z1]. */
  private solidBoxes(shape: any): number[][] {
    const oc = this.oc, solids = this.sub(shape, "SOLID");
    return (solids.length ? solids : [shape]).map(x => {
      const b = new oc.Bnd_Box_1();
      oc.BRepBndLib.Add(x, b, false);
      const r = b.IsVoid() ? [0, 0, 0, -1, -1, -1] : [...this.xyz(b.CornerMin()), ...this.xyz(b.CornerMax())];
      b.delete();
      return r;
    });
  }

  /** Copies whose solids may run into each other (their boxes meet), as lists of indices in order. */
  private clusters(tools: Named[]): number[][] {
    const boxes = tools.map(t => this.solidBoxes(t.shape));
    const meet = (a: number[][], b: number[][]) => a.some(p => b.some(q => p[0] <= q[3] && q[0] <= p[3] && p[1] <= q[4] && q[1] <= p[4] && p[2] <= q[5] && q[2] <= p[5]));
    const of = tools.map((_t, i) => i);
    const root = (i: number): number => (of[i] === i ? i : (of[i] = root(of[i])));
    for (let i = 0; i < tools.length; i++) for (let j = i + 1; j < tools.length; j++) if (root(i) !== root(j) && meet(boxes[i], boxes[j])) of[Math.max(root(i), root(j))] = Math.min(root(i), root(j));
    const out = new Map<number, number[]>();
    tools.forEach((_t, i) => { const r = root(i); if (!out.has(r)) out.set(r, []); out.get(r)!.push(i); });
    return [...out.values()];
  }

  /**
   * Cuts a pattern's copies. Copies that run into each other (a hole copied every few degrees makes a slot) are
   * joined into one tool first: one Boolean over all of them looks at every pair, so 12 such copies took 23 s.
   */
  private cutCopies(body: Named, copies: Copy[], fid: string): { body: Named; touched: boolean[] } | null {
    const tools = copies.map(c => c.tool.shape);
    // Files that keep their seams (face naming before 4) keep the one Boolean and the faces it makes.
    const sets = this.joinNaming && !this.joinLater && tools.length > 2 ? this.clusters(tools) : [];
    if (!sets.some(l => l.length > 2)) return this.cutAll(body, tools, fid);
    const went = new Map<string, string>();
    let joined: Named[];
    try { joined = sets.map(l => this.union(copies, l, fid, went)); } catch { return this.cutAll(body, tools, fid); }
    const r = this.cutAll(body, joined, fid);
    if (!r) return this.cutAll(body, tools, fid);
    // A copy counts when a face of its own is left, or one that was joined with a neighbour's and the copy reaches the body.
    const mine = new Set(body.names), left = new Set(r.body.names.filter(n => !mine.has(n)));
    const now = (n: string) => { for (let k = 0; went.has(n) && k < 64; k++) n = went.get(n)!; return n; };
    const bb = this.solidBoxes(body.shape);
    const reaches = (t: Named) => this.solidBoxes(t.shape).some(p => bb.some(q => [0, 1, 2].every(k => p[k] < q[k + 3] - 1e-5 && q[k] < p[k + 3] - 1e-5)));
    return { body: r.body, touched: tools.map(t => t.names.some(n => left.has(n)) || (t.names.some(n => left.has(now(n))) && reaches(t))) };
  }

  /**
   * Copies `list` as one solid tool, flush faces joined, halves first. Copies a constant step apart (linear and
   * circular patterns) are built by doubling: the union of the next 2ⁿ is the one before it, moved.
   */
  private union(copies: Copy[], list: number[], fid: string, went: Map<string, string>): Named {
    const oc = this.oc;
    const join = (a: Named, b: Named) => {
      const gone: [string, string][] = [];
      const out = this.mergeSides(this.fuseAll([a, b], fid), fid, gone);
      for (const [from, to] of gone) if (from !== to && !went.has(from) && !out.names.includes(from)) went.set(from, to);
      return out;
    };
    const rel = (i: number, j: number) => copies[j].trsf.Multiplied(copies[i].trsf.Inverted());
    const near = (a: any, b: any) => { for (let r = 1; r <= 3; r++) for (let c = 1; c <= 4; c++) if (Math.abs(a.Value(r, c) - b.Value(r, c)) > 1e-9 * (c === 4 ? 1e3 : 1)) return false; return true; };
    const n = list.length;
    const even = copies.every(c => c.trsf) && list.every(i => copies[i].seed === copies[list[0]].seed) && !copies[list[0]].trsf.IsNegative()
      && list.slice(2).every((_x, k) => near(rel(list[k + 1], list[k + 2]), rel(list[0], list[1])));
    if (!even) {
      const half = (l: number[]): Named => (l.length === 1 ? copies[l[0]].tool.shape : join(half(l.slice(0, l.length >> 1)), half(l.slice(l.length >> 1))));
      return half(list);
    }
    // `from(m)`: the first m copies joined; `moved` = a union taken k copies further, its faces named as those copies'.
    const memo = new Map<number, Named>();
    const moved = (u: Named, k: number): Named => {
      const to = new Map<string, string>();
      for (let i = 0; i + k < n; i++) copies[list[i]].tool.shape.names.forEach((nm, q) => to.set(nm, copies[list[i + k]].tool.shape.names[q]));
      for (const [a, b] of [...went]) { const x = to.get(a), y = to.get(b); if (x && y && !went.has(x)) went.set(x, y); }
      const shape = u.shape.Moved(new oc.TopLoc_Location_2(rel(list[0], list[k])), false);
      return { shape, faces: this.sub(shape, "FACE"), names: u.names.map(x => to.get(x) ?? x) };
    };
    const from = (m: number): Named => {
      const have = memo.get(m);
      if (have) return have;
      let out: Named;
      if (m === 1) out = copies[list[0]].tool.shape;
      else { let h = 1; while (h * 2 < m) h *= 2; out = join(from(h), moved(from(m - h), h)); }
      memo.set(m, out);
      return out;
    };
    return from(n);
  }

  /** Joins a pattern's bosses in one Boolean; null when copies meet each other or one floats free, for one at a time. */
  private fuseCopies(body: Named, tools: Named[], fid: string): { body: Named; touched: boolean[] } | null {
    if (this.clusters(tools).some(l => l.length > 1)) return null;
    try {
      const out = this.fuseAll([body, ...tools], fid);
      if (this.solids(out.shape) !== this.solids(body.shape)) return null;
      const left = new Set(out.names);
      return { body: out, touched: tools.map(t => t.names.some(n => left.has(n))) };
    } catch { return null; }
  }

  /** `a` fused with / less every tool in one Boolean; one at a time when that fails. */
  private boolAll(kind: "fuse" | "cut", a: Named, tools: Named[], fid: string, fuzzy = 0): Named {
    if (!tools.length) return a;
    try {
      if (kind === "fuse") return this.fuseAll([a, ...tools], fid, fuzzy);
      const r = this.cutAll(a, tools, fid);
      if (r) return r.body;
    } catch { /* below */ }
    let out = a;
    for (const t of tools) out = this.bool(kind, out, t, fid);
    return out;
  }
  private fuseAll(tools: Named[], fid: string, fuzzy = 0): Named {
    if (tools.length < 2) return tools[0];
    const oc = this.oc;
    const mk = new oc.BRepAlgoAPI_Fuse_1();
    const A = new oc.TopTools_ListOfShape_1(), B = new oc.TopTools_ListOfShape_1();
    A.Append_1(tools[0].shape);
    for (const t of tools.slice(1)) B.Append_1(t.shape);
    mk.SetArguments(A); mk.SetTools(B);
    if (fuzzy > 0) mk.SetFuzzyValue(fuzzy);
    mk.Build(new oc.Message_ProgressRange_1());
    if (!mk.IsDone() || mk.HasErrors()) throw new FeatureError("E-FT-BOOL", "The new material could not be joined to the body.");
    return this.carry(mk, tools, mk.Shape(), fid);
  }

  /** The material a cut took away: the body before it minus the body after it (the cut preview). */
  removed(before: Named, after: Named): Named { return this.bool("cut", before, after, "removed"); }

  private round(f: Feature & { type: "fillet" | "chamfer" }, prev: Named | null): Named {
    const oc = this.oc;
    if (!prev) throw new FeatureError("E-FT-NOBODY", "There is no body yet.");
    if (f.type === "fillet" && f.kind === "full") return this.fullRound(f, prev);
    if (f.type === "fillet" && f.kind === "face") return this.faceFillet(f, prev);
    if (f.type === "chamfer" && f.mode === "vertex") return this.vertexChamfer(f, prev);
    if (!f.edges.length) throw new FeatureError("E-FT-NOEDGES", "Pick at least one edge.");
    const size = f.type === "fillet" ? f.radius.v : f.distance.v;
    if (!(size > 1e-6)) throw new FeatureError("E-FT-ZERO", "The size must be more than 0.");
    const mode = f.type === "chamfer" ? f.mode ?? "equal" : "equal";
    if (f.type === "chamfer" && mode === "two" && !((f.distance2?.v ?? 0) > 1e-6)) throw new FeatureError("E-FT-ZERO", "The size must be more than 0.");
    if (f.type === "chamfer" && mode === "angle" && !((f.angle?.v ?? 0) > 1e-6 && (f.angle?.v ?? 0) < Math.PI / 2)) throw new FeatureError("E-FT-ANGLE", "The chamfer angle must be between 0° and 90°.");
    const edges = f.edges.map(r => this.resolveEdge(prev, r));
    // Multiple radius fillet (FR-FT-031): an edge's own radius, else the feature's.
    const rad = (i: number) => (f.type === "fillet" && f.multi ? f.edges[i].r ?? size : size);
    const vari = f.type === "fillet" && !!f.variable;
    const rad2 = (i: number) => (vari ? (f as FilletFeature).edges[i].r2 ?? rad(i) : rad(i));
    const radV = (i: number) => (vari ? (f as FilletFeature).edges[i].r ?? size : rad(i));
    if (f.type === "fillet" && f.profile && !f.multi && !vari && !f.setbacks?.length) return this.profileFillet(f, prev, edges, size);
    if (f.edges.some((_e, i) => !(radV(i) > 1e-6) || !(rad2(i) > 1e-6) || (vari && (f as FilletFeature).edges[i].mid?.some(m => !(m.r > 1e-6))))) throw new FeatureError("E-FT-ZERO", "The size must be more than 0.");
    const make = (list: number[]) => {
      const mk = f.type === "fillet"
        ? new oc.BRepFilletAPI_MakeFillet(prev.shape, oc.ChFi3d_FilletShape.ChFi3d_Rational)
        : new oc.BRepFilletAPI_MakeChamfer(prev.shape);
      for (const i of list) {
        const e = edges[i];
        if (vari) {
          // Variable radius: r at the end nearer `at` (else the edge's first vertex), r2 at the other.
          const at = (f as FilletFeature).edges[i].at;
          const p0 = this.xyz(oc.BRep_Tool.Pnt(oc.TopExp.FirstVertex(e, true))), p1 = this.xyz(oc.BRep_Tool.Pnt(oc.TopExp.LastVertex(e, true)));
          const swap = !!at && d3(p1, at) < d3(p0, at);
          const mid = ((f as FilletFeature).edges[i].mid ?? []).filter(m => m.t > 1e-6 && m.t < 1 - 1e-6 && m.r > 1e-6);
          if (mid.length) {
            // Radii at points along the edge (FR-FT-032): (curve parameter, radius) pairs from end to end.
            const c = new oc.BRepAdaptor_Curve_2(e);
            const u0 = c.FirstParameter(), u1 = c.LastParameter();
            const len = oc.GCPnts_AbscissaPoint.Length_7(c, u0, u1, 1e-7);
            // `t` runs from the `r` end; that end is the curve's first vertex unless swapped (orientation aside).
            const v0 = this.xyz(oc.BRep_Tool.Pnt(oc.TopExp.FirstVertex(e, false)));
            const fromFirst = d3(v0, swap ? p1 : p0) < d3(v0, swap ? p0 : p1);
            const rows: [number, number][] = [[0, radV(i)], ...mid.map(m => [m.t, m.r] as [number, number]), [1, rad2(i)]]
              .map(([t, r]) => [fromFirst ? t : 1 - t, r] as [number, number]).sort((a, b) => a[0] - b[0]);
            const arr = new oc.TColgp_Array1OfPnt2d_2(1, rows.length);
            rows.forEach(([t, r], k) => {
              const u = t <= 0 ? u0 : t >= 1 ? u1 : new oc.GCPnts_AbscissaPoint_2(c, t * len, u0).Parameter();
              arr.SetValue(k + 1, new oc.gp_Pnt2d_3(u, r));
            });
            (mk as any).Add_5(arr, e);
          } else (mk as any).Add_3(swap ? rad2(i) : radV(i), swap ? radV(i) : rad2(i), e);
        } else if (f.type === "fillet" || mode === "equal") mk.Add_2(rad(i), e);
        else if (mode === "offset") mk.Add_2(this.offsetChamfer(prev, e, f.edges[i], size), e);
        else {
          const r = f.edges[i];
          const face = this.faceOfEdge(prev, e, r.faces[f.type === "chamfer" && f.flip ? 1 : 0]);
          if (mode === "two") mk.Add_3(size, (f as Feature & { type: "chamfer" }).distance2!.v, e, face);
          else mk.AddDA(size, (f as Feature & { type: "chamfer" }).angle!.v, e, face);
        }
      }
      try { mk.Build(new oc.Message_ProgressRange_1()); } catch { /* reported below */ }
      // OCCT can report done with a broken body (a fillet foot on an edge that runs off the body's side left
      // a shell of no volume): such a result counts as failed, so the feature says so instead of later ones.
      return mk.IsDone() && this.sensible(mk.Shape(), v0) ? mk : null;
    };
    const v0 = this.volume(prev.shape);
    const all = edges.map((_e, i) => i);
    let used = all;
    let mk = make(all);
    if (!mk && f.type === "fillet" && f.keepFit) {
      // Keep features that fit: add edges one at a time, skipping those that fail.
      used = [];
      for (const i of all) if (make([...used, i])) used.push(i);
      mk = used.length ? make(used) : null;
      if (mk && used.length < all.length) this.warning = `${all.length - used.length} of ${all.length} edges could not be rounded and were skipped.`;
    }
    if (!mk) {
      throw new FeatureError(f.type === "fillet" ? "E-FT-FILLET" : "E-FT-CHAMFER",
        f.type === "fillet" ? `The fillet radius ${size} mm is too large for the selected edges, or the edges cannot be rounded.` : `The chamfer ${size} mm is too large for the selected edges.`);
    }
    const out = this.carry(mk, [prev], mk.Shape(), f.id);
    // Faces made from each edge: named after the edge.
    used.forEach(i => {
      for (const g of this.list(mk!.Generated(edges[i]))) {
        const j = out.faces.findIndex(x => x.IsSame(g));
        if (j >= 0) out.names[j] = `${f.id}:${f.type}:${i}`;
      }
    });
    if (f.type === "fillet" && f.setbacks?.length) return this.setbackCorners(f, prev, out, edges, used, (i: number) => Math.max(radV(i), rad2(i), ...((f.edges[i].mid ?? []).map(m => m.r))));
    return out;
  }

  /**
   * Setback fillets (FR-FT-033): at each picked corner the fillets of the edges meeting there are cut
   * by planes square to the edges `d` mm from the vertex; the fillet pieces inside and the corner blend
   * are taken out and the opening is filled with one patch (BRepOffsetAPI_MakeFilling) tangent to the
   * faces around it, named `fid:setback:k`.
   */
  private setbackCorners(f: FilletFeature, prev: Named, body: Named, edges: any[], used: number[], rad: (i: number) => number): Named {
    const oc = this.oc;
    const corners = (f.setbacks ?? []).map((s, k) => {
      if ("point" in s.v) throw new FeatureError("E-FT-VERTEX", "Pick a vertex of the body.");
      if (!(s.d > 1e-6)) throw new FeatureError("E-FT-ZERO", "The size must be more than 0.");
      // The corner: the end of a filleted edge nearest the click (the clicked edge may be one the preview made).
      const at = s.v.at;
      let vtx: any = null, best = Infinity;
      for (const i of used) for (const x of [oc.TopExp.FirstVertex(edges[i], false), oc.TopExp.LastVertex(edges[i], false)]) {
        const dd = d3(this.xyz(oc.BRep_Tool.Pnt(x)), at);
        if (dd < best) { best = dd; vtx = x; }
      }
      if (!vtx) throw new FeatureError("E-FT-SETBACK3", "A setback needs a corner where three or more filleted edges meet.");
      const o = this.xyz(oc.BRep_Tool.Pnt(vtx));
      const legs: { i: number; p: V3; t: V3 }[] = [];
      for (const i of used) {
        const e = edges[i];
        // Vertices in curve order (not the edge's orientation), so they match the parameters.
        const first = oc.TopExp.FirstVertex(e, false).IsSame(vtx);
        if (!first && !oc.TopExp.LastVertex(e, false).IsSame(vtx)) continue;
        const c = new oc.BRepAdaptor_Curve_2(e);
        const u0 = first ? c.FirstParameter() : c.LastParameter();
        const len = oc.GCPnts_AbscissaPoint.Length_7(c, c.FirstParameter(), c.LastParameter(), 1e-7);
        if (s.d >= len - 1e-6) throw new FeatureError("E-FT-SETBACK", "The setback is longer than an edge at the corner.");
        const u = new oc.GCPnts_AbscissaPoint_2(c, first ? s.d : -s.d, u0).Parameter();
        const p = new oc.gp_Pnt_1(), v = new oc.gp_Vec_1();
        c.D1(u, p, v);
        legs.push({ i, p: this.xyz(p), t: mul(unit(this.xyz(v)), first ? 1 : -1) });
      }
      if (legs.length < 3) throw new FeatureError("E-FT-SETBACK3", "A setback needs a corner where three or more filleted edges meet.");
      return { k, o, d: s.d, legs, reach: s.d + 2 * Math.max(...legs.map(l => rad(l.i))) };
    });
    // Cut the fillet faces of every leg where its plane crosses them.
    const big = this.size(body.shape) * 2 + 100;
    const seq = new oc.TopTools_SequenceOfShape_1();
    for (const c of corners) for (const l of c.legs) {
      const pl = new oc.BRepBuilderAPI_MakeFace_9(new oc.gp_Pln_3(this.P(l.p), this.D(l.t)), -big, big, -big, big).Face();
      body.faces.forEach((x, j) => {
        if (body.names[j] !== `${f.id}:fillet:${l.i}`) return;
        const sec = new oc.BRepAlgoAPI_Section_3(x, pl, false);
        sec.ComputePCurveOn1(true);
        sec.Approximation(true);
        sec.Build(new oc.Message_ProgressRange_1());
        if (sec.IsDone()) for (const e of this.sub(sec.Shape(), "EDGE")) if (d3(this.edgeMid(e), c.o) < c.reach) seq.Append_1(e);
      });
    }
    if (seq.Length()) {
      const sp = new oc.BRepFeat_SplitShape_2(body.shape);
      sp.Add_1(seq);
      sp.Build(new oc.Message_ProgressRange_1());
      if (!sp.IsDone()) throw new FeatureError("E-FT-SETBACK", "The corner could not be set back.");
      body = this.carry(sp, [body], sp.Shape(), f.id);
    }
    // The faces inside each corner: made by the fillet, on the vertex side of every leg's plane.
    const old = new Set(prev.names);
    const gone = new Set<number>();
    const loops: { k: number; faces: number[] }[] = corners.map(c => {
      const faces: number[] = [];
      body.faces.forEach((x, j) => {
        if (old.has(body.names[j]) || gone.has(j)) return;
        const m = this.centroid(x);
        if (d3(m, c.o) < c.reach && c.legs.every(l => dot(sub3(m, l.p), l.t) < 0)) { faces.push(j); gone.add(j); }
      });
      if (!faces.length) throw new FeatureError("E-FT-SETBACK", "The corner could not be set back.");
      return { k: c.k, faces };
    });
    // Each opening filled with a patch tangent to the faces around it.
    const patches: Named[] = [];
    for (const lp of loops) {
      const bb = new oc.BRep_Builder(), comp = new oc.TopoDS_Compound();
      bb.MakeCompound(comp);
      for (const j of lp.faces) bb.Add(comp, body.faces[j]);
      const wires = this.subWires(new oc.ShapeAnalysis_FreeBounds_3(comp, false, false, false).GetClosedWires());
      if (wires.length !== 1) throw new FeatureError("E-FT-SETBACK", "The corner could not be set back.");
      const mk = new oc.BRepOffsetAPI_MakeFilling(3, 15, 2, false, 1e-5, 1e-4, 1e-2, 0.1, 8, 9);
      for (const e of this.sub(wires[0], "EDGE")) {
        const j = body.faces.findIndex((x, q) => !gone.has(q) && this.sub(x, "EDGE").some(g => g.IsSame(e)));
        if (j >= 0) mk.Add_2(e, body.faces[j], oc.GeomAbs_Shape.GeomAbs_G1, true);
        else mk.Add_1(e, oc.GeomAbs_Shape.GeomAbs_C0, true);
      }
      try { mk.Build(new oc.Message_ProgressRange_1()); } catch { /* reported below */ }
      if (!mk.IsDone()) throw new FeatureError("E-FT-SETBACK", "The corner could not be set back.");
      const faces = this.sub(mk.Shape(), "FACE");
      patches.push({ shape: mk.Shape(), faces, names: faces.map((_, q) => `${f.id}:setback:${lp.k}${q ? `:${q}` : ""}`) });
    }
    // Sew the kept faces and the patches back into solids.
    const sew = new oc.BRepBuilderAPI_Sewing(1e-3, true, true, true, false);
    const kept = body.faces.map((x, j) => ({ x, name: body.names[j] })).filter((_x, j) => !gone.has(j));
    for (const k of kept) sew.Add(k.x);
    for (const p of patches) sew.Add(p.shape);
    sew.Perform(new oc.Message_ProgressRange_1());
    const sewn = sew.SewedShape();
    const bb = new oc.BRep_Builder(), comp = new oc.TopoDS_Compound();
    bb.MakeCompound(comp);
    let open = 0;
    for (const ex = new oc.TopExp_Explorer_2(sewn, oc.TopAbs_ShapeEnum.TopAbs_SHELL, oc.TopAbs_ShapeEnum.TopAbs_SHAPE); ex.More(); ex.Next()) {
      const sh = oc.TopoDS.Shell_1(ex.Current());
      if (!oc.BRep_Tool.IsClosed_1(sh)) { open++; continue; }
      let solid = new oc.ShapeFix_Solid_1().SolidFromShell(sh);
      if (this.volume(solid) < 0) solid = solid.Reversed();
      bb.Add(comp, solid);
    }
    if (open || this.solids(comp) !== this.solids(body.shape)) throw new FeatureError("E-FT-SETBACK", "The corner could not be set back.");
    const shape = this.solids(comp) === 1 ? new oc.TopExp_Explorer_2(comp, oc.TopAbs_ShapeEnum.TopAbs_SOLID, oc.TopAbs_ShapeEnum.TopAbs_SHAPE).Current() : comp;
    // Names: by identity through the sewing, else the nearest centroid.
    const map: [any, string, V3][] = [...kept.map(k => [k.x, k.name] as [any, string]), ...patches.flatMap(p => p.faces.map((x, q) => [x, p.names[q]] as [any, string]))]
      .map(([x, n]) => [sew.IsModified(x) ? sew.Modified(x) : x, n, this.centroid(x)] as [any, string, V3]);
    const faces = this.sub(shape, "FACE");
    let q = 0;
    const names = faces.map(x => {
      const hit = map.find(([g]) => g.IsSame(x));
      if (hit) return hit[1];
      const c = this.centroid(x);
      let best: [any, string, V3] | null = null;
      for (const e of map) if (!best || d3(e[2], c) < d3(best[2], c)) best = e;
      return best && d3(best[2], c) < 1e-2 * (1 + this.size(x)) ? best[1] : `${f.id}:new:${q++}`;
    });
    return { shape, faces, names };
  }

  /** A stable key for an edge: the sorted names of the faces that hold it. */
  private edgeKey(body: Named, e: any): string {
    const names: string[] = [];
    body.faces.forEach((x, i) => { if (this.sub(x, "EDGE").some(y => y.IsSame(e))) names.push(body.names[i]); });
    return names.sort().join("|");
  }

  /** The outward normal of a face at a point on it (orientation-corrected). */
  private normalNear(face: any, p: V3): V3 {
    const oc = this.oc;
    const uv = new oc.ShapeAnalysis_Surface(oc.BRep_Tool.Surface_2(face)).ValueOfUV(this.P(p), 1e-6);
    const ad = new oc.BRepAdaptor_Surface_2(face, true);
    const q = new oc.gp_Pnt_1(), du = new oc.gp_Vec_1(), dv = new oc.gp_Vec_1();
    ad.D1(uv.X(), uv.Y(), q, du, dv);
    const n = unit(cross(this.xyz(du), this.xyz(dv)));
    return face.Orientation_1() === oc.TopAbs_Orientation.TopAbs_REVERSED ? mul(n, -1) : n;
  }

  /**
   * Offset face chamfer (FR-FT-041): both faces move in by `d`; the chamfer runs where their offsets
   * meet, so on each face it is d / tan(θ/2) from the edge (θ = the angle between the faces, in the
   * material). Measured at the middle of the edge.
   */
  private offsetChamfer(prev: Named, e: any, r: EdgeRef, d: number): number {
    const oc = this.oc;
    const c = new oc.BRepAdaptor_Curve_2(e);
    const mid = this.xyz(c.Value((c.FirstParameter() + c.LastParameter()) / 2));
    const n1 = this.normalNear(this.faceOfEdge(prev, e, r.faces[0]), mid), n2 = this.normalNear(this.faceOfEdge(prev, e, r.faces[1]), mid);
    // φ = turn between the outward normals; the faces meet at θ = π − φ, and tan(φ/2) = 1 / tan(θ/2).
    const phi = Math.acos(Math.max(-1, Math.min(1, dot(n1, n2))));
    if (phi < 1e-3 || phi > Math.PI - 1e-3) throw new FeatureError("E-FT-CHAMFER", "An offset face chamfer needs faces that meet at an angle.");
    return d * Math.tan(phi / 2);
  }

  /**
   * Vertex chamfer (FR-FT-041): at each picked corner of three straight edges, the corner is cut off by
   * the plane through the points at distances 1, 2 and 3 along them (the clicked edge first, then the
   * others in name order). The new faces are `fid:vertex:k`.
   */
  private vertexChamfer(f: ChamferFeature, prev: Named): Named {
    const oc = this.oc;
    const vs = f.vertices ?? [];
    if (!vs.length) throw new FeatureError("E-FT-NOVERTEX", "Pick at least one vertex.");
    const ds = [f.distance.v, f.distance2?.v ?? f.distance.v, f.distance3?.v ?? f.distance.v];
    if (ds.some(x => !(x > 1e-6))) throw new FeatureError("E-FT-ZERO", "The size must be more than 0.");
    let body = prev;
    vs.forEach((vr, k) => {
      if ("point" in vr) throw new FeatureError("E-FT-VERTEX", "Pick a vertex of the body.");
      const clicked = this.resolveEdge(body, vr.edge);
      const ends = [oc.TopExp.FirstVertex(clicked, true), oc.TopExp.LastVertex(clicked, true)];
      const vtx = d3(this.xyz(oc.BRep_Tool.Pnt(ends[0])), vr.at) <= d3(this.xyz(oc.BRep_Tool.Pnt(ends[1])), vr.at) ? ends[0] : ends[1];
      const o = this.xyz(oc.BRep_Tool.Pnt(vtx));
      const at: any[] = [];
      for (const e of this.sub(body.shape, "EDGE")) {
        if (oc.BRep_Tool.Degenerated(e) || at.some(x => x.IsSame(e))) continue;
        if (oc.TopExp.FirstVertex(e, true).IsSame(vtx) || oc.TopExp.LastVertex(e, true).IsSame(vtx)) at.push(e);
      }
      if (at.length !== 3) throw new FeatureError("E-FT-VERTEX3", "A vertex chamfer needs a corner where exactly three edges meet.");
      const key = (e: any) => (e.IsSame(clicked) ? "" : this.edgeKey(body, e));
      at.sort((a, b) => key(a).localeCompare(key(b)));
      const pts = at.map((e, i) => {
        const c = new oc.BRepAdaptor_Curve_2(e);
        if (c.GetType() !== oc.GeomAbs_CurveType.GeomAbs_Line) throw new FeatureError("E-FT-VERTEX3", "A vertex chamfer needs a corner where exactly three edges meet.");
        const a = this.xyz(c.Value(c.FirstParameter())), b = this.xyz(c.Value(c.LastParameter()));
        const far = d3(a, o) < d3(b, o) ? b : a, len = d3(far, o);
        if (ds[i] >= len - 1e-6) throw new FeatureError("E-FT-CHAMFER", `The chamfer ${ds[i]} mm is too large for the selected edges.`);
        return add(o, mul(unit(add(far, mul(o, -1))), ds[i]));
      });
      // The corner: a ruled loft from the triangle to the vertex (a tetrahedron).
      const poly = new oc.BRepBuilderAPI_MakePolygon_1();
      for (const p of pts) poly.Add_1(this.P(p));
      poly.Close();
      const mk = new oc.BRepOffsetAPI_ThruSections(true, true, 1e-6);
      mk.AddWire(poly.Wire());
      mk.AddVertex(new oc.BRepBuilderAPI_MakeVertex(this.P(o)).Vertex());
      mk.Build(new oc.Message_ProgressRange_1());
      if (!mk.IsDone()) throw new FeatureError("E-FT-CHAMFER", "The corner could not be chamfered.");
      let tool = mk.Shape();
      if (this.volume(tool) < 0) tool = tool.Reversed();
      const c = mul(add(add(pts[0], pts[1]), add(pts[2], o)), 0.25);
      if (stateAt(oc, body.shape, c, 1e-7) !== "in")
        throw new FeatureError("E-FT-VCONCAVE", "A vertex chamfer works on outside corners.");
      const tri = mk.FirstShape();
      const faces = this.sub(tool, "FACE");
      const named: Named = { shape: tool, faces, names: faces.map(x => (x.IsSame(tri) ? `${f.id}:vertex:${k}` : `${f.id}:vside:${k}`)) };
      body = this.bool("cut", body, named, f.id);
    });
    return body;
  }

  /** A flat face's plane: a point on it and its outward normal; null when it is not flat. */
  private facePlane(face: any): { p: V3; n: V3 } | null {
    const oc = this.oc;
    const ad = new oc.BRepAdaptor_Surface_2(face, true);
    if (ad.GetType() !== oc.GeomAbs_SurfaceType.GeomAbs_Plane) return null;
    const pos = ad.Plane().Position();
    let n = this.xyz(pos.Direction());
    if (face.Orientation_1() === oc.TopAbs_Orientation.TopAbs_REVERSED) n = mul(n, -1);
    return { p: this.centroid(face), n };
  }

  /**
   * Conic and curvature continuous fillets (FR-FT-030 P2). Each straight edge between two flat faces is
   * replaced by a profile swept along it: in the plane square to the edge, P1 and P2 lie r / tan(α/2)
   * from the edge on each face (as a circular fillet of radius r would), and the curve from P1 to P2 is
   * a rational quadratic (conic, weight rho / (1 − rho) on the corner) or a degree-4 Bézier through
   * P1, mid(P1, E), E, mid(E, P2), P2 (tangent and zero curvature at both ends: G2 to the faces). An
   * outside corner is cut, an inside one filled. The region also reaches a little past the faces so no
   * tool face lies on a body face. Corners where filleted edges meet are not blended.
   */
  private profileFillet(f: FilletFeature, prev: Named, edges: any[], r: number): Named {
    const oc = this.oc;
    const conic = f.profile === "conic";
    const rho = f.rho ?? 0.5;
    if (conic && !(rho >= 0.05 && rho <= 0.95)) throw new FeatureError("E-FT-RHO", "The conic rho must be between 0.05 and 0.95.");
    const tooBig = () => new FeatureError("E-FT-FILLET", `The fillet radius ${r} mm is too large for the selected edges, or the edges cannot be rounded.`);
    const onFace = (face: any, p: V3, tol: number) => {
      const cl = new oc.BRepClass_FaceClassifier_4(face, this.P(p), tol, false, 0);
      const st = cl.State();
      return st === oc.TopAbs_State.TopAbs_IN || st === oc.TopAbs_State.TopAbs_ON;
    };
    let body = prev;
    edges.forEach((e: any, i: number) => {
      const ref = f.edges[i];
      const c = new oc.BRepAdaptor_Curve_2(e);
      if (c.GetType() !== oc.GeomAbs_CurveType.GeomAbs_Line) throw new FeatureError("E-FT-PROFILE", "A conic or curvature continuous fillet needs straight edges between flat faces.");
      const A = this.xyz(c.Value(c.FirstParameter())), B = this.xyz(c.Value(c.LastParameter()));
      const len = d3(A, B);
      if (len < 1e-6) throw tooBig();
      const t = unit(sub3(B, A)), mid = mul(add(A, B), 0.5);
      const f1 = this.faceOfEdge(body, e, ref.faces[0]), f2 = this.faceOfEdge(body, e, ref.faces[1]);
      const p1 = this.facePlane(f1), p2 = this.facePlane(f2);
      if (!p1 || !p2) throw new FeatureError("E-FT-PROFILE", "A conic or curvature continuous fillet needs straight edges between flat faces.");
      const eps = Math.min(1e-3 * r, 1e-2);
      // Into each face, square to the edge.
      const into = (face: any, n: V3) => {
        const u = unit(cross(n, t));
        return onFace(face, add(mid, mul(u, eps)), 1e-9) ? u : mul(u, -1);
      };
      const u1 = into(f1, p1.n), u2 = into(f2, p2.n);
      const ca = Math.max(-1, Math.min(1, dot(u1, u2))), alpha = Math.acos(ca);
      if (alpha < 1e-3 || alpha > Math.PI - 1e-3) throw new FeatureError("E-FT-PROFILE", "A conic or curvature continuous fillet needs faces that meet at an angle.");
      const d = r / Math.tan(alpha / 2);
      // Outside corner: the wedge between the faces is material.
      const convex = stateAt(oc, body.shape, add(mid, mul(unit(add(u1, u2)), eps)), 1e-9) === "in";
      // The setback points must lie on the faces at both ends of the edge.
      for (const q of [A, B]) {
        const qa = add(q, mul(t, q === A ? eps : -eps));
        if (!onFace(f1, add(qa, mul(u1, d)), 1e-7) || !onFace(f2, add(qa, mul(u2, d)), 1e-7)) throw tooBig();
      }
      // The profile at A, in 3D.
      const P1 = add(A, mul(u1, d)), P2 = add(A, mul(u2, d));
      let curve: any;
      if (conic) {
        const w = rho / (1 - rho);
        const poles = new oc.TColgp_Array1OfPnt_2(1, 3), wts = new oc.TColStd_Array1OfReal_2(1, 3);
        [P1, A, P2].forEach((q, k) => { poles.SetValue(k + 1, this.P(q)); wts.SetValue(k + 1, k === 1 ? w : 1); });
        const knots = new oc.TColStd_Array1OfReal_2(1, 2), mults = new oc.TColStd_Array1OfInteger_2(1, 2);
        knots.SetValue(1, 0); knots.SetValue(2, 1); mults.SetValue(1, 3); mults.SetValue(2, 3);
        curve = new oc.Geom_BSplineCurve_2(poles, wts, knots, mults, 2, false, false);
      } else {
        const pts = [P1, mul(add(P1, A), 0.5), A, mul(add(A, P2), 0.5), P2];
        const poles = new oc.TColgp_Array1OfPnt_2(1, 5);
        pts.forEach((q, k) => poles.SetValue(k + 1, this.P(q)));
        const knots = new oc.TColStd_Array1OfReal_2(1, 2), mults = new oc.TColStd_Array1OfInteger_2(1, 2);
        knots.SetValue(1, 0); knots.SetValue(2, 1); mults.SetValue(1, 5); mults.SetValue(2, 5);
        curve = new oc.Geom_BSplineCurve_1(poles, knots, mults, 4, false);
      }
      const arc = new oc.BRepBuilderAPI_MakeEdge_24(new oc.Handle_Geom_Curve_2(curve)).Edge();
      // The region: the curve, then out past the faces (outside a cut, into the material for a fill).
      const m = (convex ? 1 : 0.1) * d, s = convex ? 1 : -1;
      const Q2 = add(P2, mul(p2.n, s * m)), QE = add(A, mul(add(p1.n, p2.n), s * m)), Q1 = add(P1, mul(p1.n, s * m));
      const seg = (a: V3, b: V3) => new oc.BRepBuilderAPI_MakeEdge_3(this.P(a), this.P(b)).Edge();
      const wire = new oc.BRepBuilderAPI_MakeWire_1();
      for (const x of [arc, seg(P2, Q2), seg(Q2, QE), seg(QE, Q1), seg(Q1, P1)]) wire.Add_1(x);
      if (!wire.IsDone()) throw tooBig();
      const face = new oc.BRepBuilderAPI_MakeFace_15(wire.Wire(), true).Face();
      const pr = new oc.BRepPrimAPI_MakePrism_1(face, this.V(mul(t, len)), false, true);
      let tool = pr.Shape();
      if (this.volume(tool) < 0) tool = tool.Reversed();
      const swept = this.list(pr.Generated(arc));
      const faces = this.sub(tool, "FACE");
      const named: Named = { shape: tool, faces, names: faces.map(x => (swept.some((g: any) => g.IsSame(x)) ? `${f.id}:fillet:${i}` : `${f.id}:fside:${i}`)) };
      const before = Math.abs(this.volume(body.shape));
      body = this.bool(convex ? "cut" : "fuse", body, named, f.id);
      if (Math.abs(Math.abs(this.volume(body.shape)) - before) < 1e-9 * before) throw tooBig();
    });
    return body;
  }

  /**
   * Face fillet (FR-FT-032): rounds every edge where a face of set 1 meets a face of set 2 with one
   * radius (the rolling ball between the two sets). New faces are named `fid:fillet:i`.
   */
  private faceFillet(f: FilletFeature, prev: Named): Named {
    const oc = this.oc;
    const r = f.radius.v;
    if (!(r > 1e-6) && !f.hold?.length) throw new FeatureError("E-FT-ZERO", "The size must be more than 0.");
    if (!f.faces1?.length || !f.faces2?.length) throw new FeatureError("E-FT-FACESETS", "Pick the faces of face set 1 and face set 2.");
    const a = f.faces1.map(x => this.resolveFace(prev, x)), b = f.faces2.map(x => this.resolveFace(prev, x));
    const eb = b.flatMap(x => this.sub(x, "EDGE"));
    const edges: any[] = [];
    for (const e of a.flatMap(x => this.sub(x, "EDGE"))) if (eb.some(g => g.IsSame(e)) && !edges.some(g => g.IsSame(e))) edges.push(e);
    if (!edges.length) throw new FeatureError("E-FT-FACESETS", "The two face sets do not meet: a face fillet rounds the edges between them.");
    const hold = (f.hold ?? []).map(x => this.resolveEdge(prev, x));
    const plan: { e: any; rows: [number, number][] }[] = [];
    if (!hold.length) for (const e of edges) plan.push({ e, rows: [[0, r]] });
    else {
      // Hold line (FR-FT-032 P2): at points along each edge the radius that makes the fillet touch the
      // nearest hold line, r = d · tan(α/2) (d = distance to it, α = angle between the faces in the material).
      const holdSet = new oc.TopoDS_Compound();
      const bb = new oc.BRep_Builder();
      bb.MakeCompound(holdSet);
      for (const h of hold) bb.Add(holdSet, h);
      const SAMPLES = 9;
      for (const e of edges) {
        const fa = a.find(x => this.sub(x, "EDGE").some(g => g.IsSame(e))), fb = b.find(x => this.sub(x, "EDGE").some(g => g.IsSame(e)));
        const c = new oc.BRepAdaptor_Curve_2(e);
        const u0 = c.FirstParameter(), u1 = c.LastParameter();
        const rows: [number, number][] = [];
        for (let k = 0; k < SAMPLES; k++) {
          const u = u0 + (u1 - u0) * k / (SAMPLES - 1);
          const q = this.xyz(c.Value(u));
          const ds = new oc.BRepExtrema_DistShapeShape_2(new oc.BRepBuilderAPI_MakeVertex(this.P(q)).Vertex(), holdSet, oc.Extrema_ExtFlag.Extrema_ExtFlag_MIN, oc.Extrema_ExtAlgo.Extrema_ExtAlgo_Grad, new oc.Message_ProgressRange_1());
          const d = ds.IsDone() ? ds.Value() : 0;
          const phi = Math.acos(Math.max(-1, Math.min(1, dot(this.normalNear(fa, q), this.normalNear(fb, q)))));
          if (!(d > 1e-6) || phi < 1e-3 || phi > Math.PI - 1e-3) throw new FeatureError("E-FT-HOLD", "The hold line must lie on face set 1 or 2, away from the edges being rounded.");
          // The faces meet at π − φ in the material; tan((π − φ)/2) = 1 / tan(φ/2).
          rows.push([u, d / Math.tan(phi / 2)]);
        }
        const same = rows.every(([, x]) => Math.abs(x - rows[0][1]) < 1e-9 * (1 + rows[0][1]));
        plan.push({ e, rows: same ? [rows[0]] : rows });
      }
    }
    const make = (scale: number) => {
      const m = new oc.BRepFilletAPI_MakeFillet(prev.shape, oc.ChFi3d_FilletShape.ChFi3d_Rational);
      for (const { e, rows } of plan) {
        if (rows.length === 1) m.Add_2(rows[0][1] * scale, e);
        else {
          const arr = new oc.TColgp_Array1OfPnt2d_2(1, rows.length);
          rows.forEach(([u, x], k) => arr.SetValue(k + 1, new oc.gp_Pnt2d_3(u, x * scale)));
          (m as any).Add_5(arr, e);
        }
      }
      try { m.Build(new oc.Message_ProgressRange_1()); } catch { /* reported below */ }
      return m;
    };
    let mk = make(1);
    // A fillet held at a line that is also a face's edge ends exactly on that edge, which OCCT cannot
    // trim to: stop it a hair short (1e-4 of the radius) instead.
    if (!mk.IsDone() && hold.length) mk = make(1 - HOLD_SHORT);
    if (!mk.IsDone()) throw new FeatureError("E-FT-FILLET", hold.length ? "The fillet cannot reach the hold line: pick a hold line closer to the edges." : `The fillet radius ${r} mm is too large for the selected edges, or the edges cannot be rounded.`);
    const out = this.carry(mk, [prev], mk.Shape(), f.id);
    edges.forEach((e, i) => {
      for (const g of this.list(mk.Generated(e))) {
        const j = out.faces.findIndex(x => x.IsSame(g));
        if (j >= 0) out.names[j] = `${f.id}:fillet:${i}`;
      }
    });
    return out;
  }

  /**
   * Full round fillet (FR-FT-032): side face sets 1 and 2 are parallel flat faces facing apart; each
   * flat centre face between them is replaced by a half cylinder of radius half the gap, tangent to
   * both sides. The material under the centre face, down to the cylinder axis, outside the cylinder
   * is cut away. New faces are named `fid:round:k`.
   */
  private fullRound(f: FilletFeature, prev: Named): Named {
    const oc = this.oc;
    if (!f.faces1?.length || !f.faces2?.length || !f.center?.length) throw new FeatureError("E-FT-FACESETS", "Pick side face set 1, the centre face set and side face set 2.");
    const s1 = this.facePlane(this.resolveFace(prev, f.faces1[0])), s2 = this.facePlane(this.resolveFace(prev, f.faces2[0]));
    if (!s1 || !s2) throw new FeatureError("E-FT-FULLROUND", "A full round needs flat, parallel side faces facing apart.");
    if (dot(s1.n, s2.n) > -1 + 1e-6) throw new FeatureError("E-FT-FULLROUND", "A full round needs flat, parallel side faces facing apart.");
    const gap = dot(sub3(s1.p, s2.p), s1.n);
    if (!(gap > 1e-6)) throw new FeatureError("E-FT-FULLROUND", "A full round needs flat, parallel side faces facing apart.");
    const r = gap / 2, mid = add(s1.p, mul(s1.n, -r)), L = this.size(prev.shape) * 2 + 100;
    let tool: Named | null = null;
    for (const ref of f.center) {
      const face = this.resolveFace(prev, ref), c = this.facePlane(face);
      if (!c || Math.abs(dot(c.n, s1.n)) > 1e-6) throw new FeatureError("E-FT-FULLROUND", "The centre faces must be flat and square to the side faces.");
      const a = unit(cross(c.n, s1.n));
      const onMid = sub3(c.p, mul(s1.n, dot(sub3(c.p, mid), s1.n)));
      const axis = add(onMid, mul(c.n, -r));
      const slab = new oc.BRepPrimAPI_MakePrism_1(face, this.V(mul(c.n, -r)), true, true).Shape();
      const cyl = new oc.BRepPrimAPI_MakeCylinder_3(new oc.gp_Ax2_3(this.P(add(axis, mul(a, -L))), this.D(a)), r, 2 * L).Shape();
      const cut = new oc.BRepAlgoAPI_Cut_3(slab, cyl, new oc.Message_ProgressRange_1());
      if (!cut.IsDone() || cut.HasErrors()) throw new FeatureError("E-FT-FULLROUND", "The full round could not be made for these faces.");
      const t: Named = { shape: cut.Shape(), faces: this.sub(cut.Shape(), "FACE"), names: [] };
      t.names = t.faces.map((_x, i) => `${f.id}:round:${i}`);
      tool = tool ? this.bool("fuse", tool, t, f.id) : t;
    }
    const out = this.bool("cut", prev, tool!, f.id);
    if (Math.abs(this.volume(out.shape) - this.volume(prev.shape)) < 1e-9) throw new FeatureError("E-FT-FULLROUND", "The full round could not be made for these faces.");
    let k = 0;
    out.names = out.names.map(n => (n.startsWith(`${f.id}:`) ? `${f.id}:round:${k++}` : n));
    return out;
  }

  /**
   * Scale (FR-BODY-006): the picked bodies (all when none) scaled about the origin or each body's
   * centroid, by one factor or per axis. Faces keep their names.
   */
  private scaleBodies(f: ScaleFeature, prev: Named | null): Named {
    const oc = this.oc;
    if (!prev) throw new FeatureError("E-FT-NOBODY", "There is no body yet.");
    const k: V3 = f.axes ? [f.fx?.v ?? 1, f.fy?.v ?? 1, f.fz?.v ?? 1] : [f.factor.v, f.factor.v, f.factor.v];
    // Per axis −1 on one axis and 1 on the others = a mirror about that axis' plane (opposite hand parts, FR-ASM-022).
    const flipAxis = f.axes && k.filter(x => Math.abs(x + 1) < 1e-12).length === 1 && k.filter(x => Math.abs(x - 1) < 1e-12).length === 2 ? k.findIndex(x => x < 0) : -1;
    if (flipAxis < 0 && k.some(x => !(x > 1e-9))) throw new FeatureError("E-BDY-SCALE", "The scale factor must be more than 0.");
    const list = this.bodyList(prev);
    const picked = f.bodies.length ? this.pickedBodies(list, prev, f.bodies) : list.map((_b, i) => i);
    const out: Named[] = list.map((b, i) => {
      if (!picked.includes(i)) return b;
      let c: V3 = [0, 0, 0];
      if (f.about === "centroid") { const p = new oc.GProp_GProps_1(); oc.BRepGProp.VolumeProperties_1(b.shape, p, true, false, false); c = this.xyz(p.CentreOfMass()); }
      let mk: any;
      if (flipAxis >= 0) {
        const tr = new oc.gp_Trsf_1();
        const n: V3 = [0, 0, 0]; n[flipAxis] = 1;
        tr.SetMirror_3(new oc.gp_Ax2_3(this.P(c), this.D(n)));
        mk = new oc.BRepBuilderAPI_Transform_2(b.shape, tr, true);
      } else if (!f.axes) {
        const tr = new oc.gp_Trsf_1();
        tr.SetScale(this.P(c), k[0]);
        mk = new oc.BRepBuilderAPI_Transform_2(b.shape, tr, true);
      } else {
        const g = new oc.gp_GTrsf_1();
        for (let j = 0; j < 3; j++) g.SetValue(j + 1, j + 1, k[j]);
        g.SetTranslationPart(new oc.gp_XYZ_2(c[0] * (1 - k[0]), c[1] * (1 - k[1]), c[2] * (1 - k[2])));
        mk = new oc.BRepBuilderAPI_GTransform_2(b.shape, g, true);
      }
      const shape = mk.Shape();
      const faces = this.sub(shape, "FACE");
      const names = faces.map((x, n) => { const j = b.faces.findIndex(y => this.list(mk.Modified(y)).some(m => m.IsSame(x))); return j >= 0 ? b.names[j] : `${f.id}:new:${n}`; });
      return { shape, faces, names };
    });
    return this.compoundOf(out);
  }

  /** The face with this name that holds the edge. */
  private faceOfEdge(body: Named, edge: any, name: string): any {
    for (let i = 0; i < body.faces.length; i++) {
      if (body.names[i] !== name) continue;
      if (this.sub(body.faces[i], "EDGE").some(e => e.IsSame(edge))) return body.faces[i];
    }
    throw new FeatureError("E-TN-LOST", `Reference lost: face ${name}`);
  }

  /** An Intersection-join shell is kept only when it is a valid shape larger than the body it grows from. */
  private sharpOk(shape: any, from: any): boolean {
    try {
      if (!new this.oc.BRepCheck_Analyzer(shape, true, false).IsValid_2()) return false;
      return Math.abs(this.volume(shape)) > Math.abs(this.volume(from)) * 1e-3;
    } catch { return false; }
  }

  /** The one solid of a compound holding just one (OCCT's offset fails on some such compounds), else the shape. */
  private soleSolid(shape: any): any {
    const oc = this.oc, solids: any[] = [];
    for (const ex = new oc.TopExp_Explorer_2(shape, oc.TopAbs_ShapeEnum.TopAbs_SOLID, oc.TopAbs_ShapeEnum.TopAbs_SHAPE); ex.More(); ex.Next()) solids.push(ex.Current());
    return solids.length === 1 ? solids[0] : shape;
  }

  /**
   * Inward shell with faces removed when OCCT's open MakeThickSolid fails (a removed face tangent to a
   * fillet it borders): the closed offset solid (the cavity) plus, for each removed flat face, a prism of
   * its offset face run out through the wall, cut from the body. Kept faces keep their names, the offset
   * walls are `fid:off:<face>`, the rest `fid:new:k`. Null when it cannot be made this way.
   */
  private openShell(f: ShellFeature, prev: Named, t: number): Named | null {
    const oc = this.oc;
    try {
      const removed = f.faces.map(r => this.resolveFace(prev, r));
      const planes = removed.map(x => this.facePlane(x));
      if (planes.some(p => !p)) return null;
      const m = new oc.BRepOffsetAPI_MakeThickSolid();
      m.MakeThickSolidByJoin(this.soleSolid(prev.shape), new oc.TopTools_ListOfShape_1(), -t, 1e-3, oc.BRepOffset_Mode.BRepOffset_Skin, false, false, oc.GeomAbs_JoinType.GeomAbs_Arc, false, new oc.Message_ProgressRange_1());
      if (!m.IsDone()) return null;
      let cav = m.Shape();
      if (cav.ShapeType() === oc.TopAbs_ShapeEnum.TopAbs_SHELL) cav = new oc.BRepBuilderAPI_MakeSolid_3(oc.TopoDS.Shell_1(cav)).Solid();
      if (this.volume(cav) < 0) cav = cav.Reversed();
      const faces = this.sub(cav, "FACE");
      const names = faces.map(() => "");
      prev.faces.forEach((pf, i) => {
        for (const g of [...this.list(m.Modified(pf)), ...this.list(m.Generated(pf))]) {
          const k = faces.findIndex(x => x.IsSame(g));
          if (k >= 0 && !names[k]) names[k] = `${f.id}:off:${prev.names[i]}`;
        }
      });
      const tools: Named[] = [{ shape: cav, faces, names }];
      for (let i = 0; i < removed.length; i++) {
        const want = `${f.id}:off:${prev.names[prev.faces.findIndex(y => y.IsSame(removed[i]))]}`;
        const k = names.indexOf(want);
        if (k < 0) return null;
        const pr = new oc.BRepPrimAPI_MakePrism_1(faces[k], this.V(mul(planes[i]!.n, 3 * t)), false, true).Shape();
        tools.push({ shape: pr, faces: this.sub(pr, "FACE"), names: this.sub(pr, "FACE").map(() => "") });
      }
      let out = prev;
      for (const tl of tools) out = this.bool("cut", out, tl, f.id);
      let n = 0;
      out.names = out.names.map(x => x || `${f.id}:new:${n++}`);
      if (!(this.volume(out.shape) > 1e-9)) return null;
      return out;
    } catch { return null; }
  }

  /** Shell (FR-FT-060): MakeThickSolid; kept faces keep their names, the new walls are `fid:off:<face>`. */
  private shell(f: ShellFeature, prev: Named | null): Named {
    const oc = this.oc;
    if (!prev) throw new FeatureError("E-FT-NOBODY", "There is no body yet.");
    const t = f.thickness.v;
    if (!(t > 1e-6)) throw new FeatureError("E-FT-ZERO", "The thickness must be more than 0.");
    const list = new oc.TopTools_ListOfShape_1();
    for (const r of f.faces) list.Append_1(this.resolveFace(prev, r));
    // Outward, other CAD apps keep the outer corners sharp: the offset faces are extended to meet
    // (Intersection join); bodies where that fails fall back to rounded corners (Arc join).
    const thick = (join: unknown) => {
      const m = new oc.BRepOffsetAPI_MakeThickSolid();
      try {
        m.MakeThickSolidByJoin(f.faces.length ? prev.shape : this.soleSolid(prev.shape), list, f.outward ? t : -t, 1e-3, oc.BRepOffset_Mode.BRepOffset_Skin, false, false, join as never, false, new oc.Message_ProgressRange_1());
      } catch { /* reported below */ }
      return m;
    };
    let mk = f.outward ? thick(oc.GeomAbs_JoinType.GeomAbs_Intersection) : thick(oc.GeomAbs_JoinType.GeomAbs_Arc);
    if (f.outward && (!mk.IsDone() || !this.sharpOk(mk.Shape(), prev.shape))) mk = thick(oc.GeomAbs_JoinType.GeomAbs_Arc);
    if (!mk.IsDone() && !f.outward && f.faces.length) {
      const open = this.openShell(f, prev, t);
      if (open) return open;
    }
    if (!mk.IsDone()) throw new FeatureError("E-FT-SHELL", "The shell failed: the wall may be too thick for this body, or a fillet is smaller than the thickness.");
    const result = mk.Shape();
    const faces = this.sub(result, "FACE");
    const names: (string | null)[] = faces.map(() => null);
    prev.faces.forEach((pf, i) => {
      const j = faces.findIndex(x => x.IsSame(pf));
      if (j >= 0) names[j] = prev.names[i];
      for (const m of [...this.list(mk.Modified(pf)), ...this.list(mk.Generated(pf))]) {
        const k = faces.findIndex(x => x.IsSame(m));
        if (k >= 0 && !names[k]) names[k] = j >= 0 ? `${f.id}:off:${prev.names[i]}` : prev.names[i];
      }
    });
    // Outward: the original faces are the inside now; whatever is unnamed is new.
    let n = 0;
    let out: Named = { shape: result, faces, names: names.map(x => x ?? `${f.id}:new:${n++}`) };
    if (!f.faces.length) {
      // No face removed: OCCT gives only the offset solid (the cavity inward, the grown body outward), so
      // the hollow body is the difference, as other CAD apps make it. The offset walls are `fid:off:<face>`.
      const wall: Named = { shape: result, faces, names: faces.map(() => "") };
      prev.faces.forEach((pf, i) => {
        for (const m of [...this.list(mk.Modified(pf)), ...this.list(mk.Generated(pf))]) {
          const k = faces.findIndex(x => x.IsSame(m));
          if (k >= 0 && !wall.names[k]) wall.names[k] = `${f.id}:off:${prev.names[i]}`;
        }
      });
      wall.names = wall.names.map(x => x || `${f.id}:new:${n++}`);
      // Outward, the grown solid comes back inside out (negative volume).
      const whole = result.ShapeType() === oc.TopAbs_ShapeEnum.TopAbs_SHELL ? new oc.BRepBuilderAPI_MakeSolid_3(oc.TopoDS.Shell_1(result)).Solid() : result;
      const solid = this.volume(whole) < 0 ? whole.Reversed() : whole;
      wall.shape = solid;
      const cut = f.outward ? new oc.BRepAlgoAPI_Cut_3(solid, prev.shape, new oc.Message_ProgressRange_1()) : new oc.BRepAlgoAPI_Cut_3(prev.shape, solid, new oc.Message_ProgressRange_1());
      if (!cut.IsDone() || cut.HasErrors()) throw new FeatureError("E-FT-SHELL", "The shell failed: the wall may be too thick for this body, or a fillet is smaller than the thickness.");
      out = this.carry(cut, f.outward ? [wall, prev] : [prev, wall], cut.Shape(), f.id);
    }
    // Multi-thickness (FR-FT-060): each picked wall's offset face moves by its own thickness minus the
    // shell's, out of the material (thicker) or into it (thinner); the walls next to it grow to meet it.
    (f.multi ?? []).forEach((r, i) => {
      if (!(r.t > 1e-6)) throw new FeatureError("E-FT-ZERO", "The thickness must be more than 0.");
      if (f.faces.some(x => x.name === r.name)) throw new FeatureError("E-SH-MULTI", "A face to remove cannot have its own thickness.");
      const wall = `${f.id}:off:${r.name}`;
      const j = out.names.indexOf(wall);
      if (j < 0) throw new FeatureError("E-SH-MULTI", "A multi-thickness face has no wall of its own.");
      if (!this.facePlane(out.faces[j])) throw new FeatureError("E-SH-FLAT", "Multi-thickness faces must be flat.");
      const delta = r.t - t;
      if (Math.abs(delta) < 1e-9) return;
      out = this.moveFaces({ id: `${f.id}:m${i}`, type: "moveface", name: "", faces: [{ name: wall }], distance: { v: Math.abs(delta) }, flip: delta < 0 }, out, {});
    });
    return out;
  }

  /** Delete face (FR-FT-101): BRepAlgoAPI_Defeaturing removes the faces and extends their neighbours to close the gap. */
  private deleteFaces(f: DeleteFaceFeature, prev: Named | null): Named {
    const oc = this.oc;
    if (!prev) throw new FeatureError("E-FT-NOBODY", "There is no body yet.");
    if (!f.faces.length) throw new FeatureError("E-FT-NOFACES", "Click the faces to delete.");
    const picked = f.faces.map(r => { const x = this.resolveFace(prev, r); return prev.faces.findIndex(y => y.IsSame(x)); }).filter(i => i >= 0);
    const run = (idx: number[]) => {
      const mk = new oc.BRepAlgoAPI_Defeaturing();
      mk.SetShape(prev.shape);
      for (const i of idx) mk.AddFaceToRemove(prev.faces[i]);
      mk.SetToFillHistory(true);
      try { mk.Build(new oc.Message_ProgressRange_1()); } catch { /* reported below */ }
      if (!mk.IsDone() || mk.HasErrors()) return null;
      return mk;
    };
    let mk = run(picked);
    // Defeaturing leaves the body as it was when a picked face cannot go alone, as the wall of a blind hole
    // whose floor stays: the faces wholly closed in by the picked ones (the floor) go with them, as in other CAD apps.
    if (mk && this.sub(mk.Shape(), "FACE").length >= prev.faces.length) {
      const more = this.enclosedFaces(prev, picked);
      mk = more.length > picked.length ? run(more) : mk;
      if (mk && this.sub(mk.Shape(), "FACE").length >= prev.faces.length) throw new FeatureError("E-FT-DELNONE", "Nothing was deleted: pick every face of the shape to remove, such as the wall and the floor of a hole.");
    }
    if (!mk) throw new FeatureError("E-FT-DELFACE", "The faces could not be deleted: the faces around them cannot be extended to close the gap.");
    return this.carry(mk, [prev], mk.Shape(), f.id);
  }

  /** The picked faces plus every face all of whose edges lie on picked (or so added) faces, until none is added. */
  private enclosedFaces(body: Named, picked: number[]): number[] {
    const set = new Set(picked);
    for (let grew = true; grew;) {
      grew = false;
      body.faces.forEach((face, i) => {
        if (set.has(i)) return;
        const edges = this.sub(face, "EDGE");
        if (edges.length && edges.every(e => this.facesOfEdge(body, e).every(j => j === i || set.has(j)))) { set.add(i); grew = true; }
      });
    }
    return [...set];
  }

  /**
   * Move face (FR-FT-101), offset: each flat face is pushed out along its normal (a prism of the face
   * fused on) or pulled in (a prism cut away). The moved face keeps its name; the new side faces are `fid:side:k`.
   */
  private moveFaces(f: MoveFaceFeature, prev: Named | null, frames: Record<string, Frame>): Named {
    const oc = this.oc;
    if (!prev) throw new FeatureError("E-FT-NOBODY", "There is no body yet.");
    if (!f.faces.length) throw new FeatureError("E-FT-NOFACES", "Click the faces to move.");
    if (f.mode === "rotate") return this.rotateFaces(f, prev, frames);
    const tr = f.mode === "translate";
    const d = f.distance.v;
    const vec: V3 = [f.dx?.v ?? 0, f.dy?.v ?? 0, f.dz?.v ?? 0];
    if (tr ? !(Math.hypot(...vec) > 1e-6) : !(d > 1e-6)) throw new FeatureError("E-FT-ZERO", "The distance must be more than 0.");
    let body = prev, k = 0;
    for (const r of f.faces) {
      const face = this.resolveFace(body, r), pl = this.facePlane(face);
      if (!pl) throw new FeatureError("E-FT-MOVEFLAT", "Move face works on flat faces.");
      // Translate: only the move along the normal changes a flat face (its neighbours grow with it).
      const along = tr ? dot(vec, pl.n) : f.flip ? -d : d;
      if (Math.abs(along) < 1e-9) continue;
      const dir = mul(pl.n, along);
      const mk = new oc.BRepPrimAPI_MakePrism_1(face, this.V(dir), false, true);
      if (!mk.IsDone()) throw new FeatureError("E-FT-MOVEFACE", "The face could not be moved.");
      let tool = mk.Shape();
      if (this.volume(tool) < 0) tool = tool.Reversed();
      const top = mk.LastShape();
      const faces = this.sub(tool, "FACE");
      const named: Named = { shape: tool, faces, names: faces.map(x => (x.IsSame(top) ? r.name : `${f.id}:side:${k++}`)) };
      // The original face goes inside (fuse) or is cut away; its name moves to the prism's far end.
      const rest: Named = { shape: body.shape, faces: body.faces, names: body.names.map((n, i) => (body.faces[i].IsSame(face) ? `${f.id}:old` : n)) };
      body = this.mergeSides(this.bool(along < 0 ? "cut" : "fuse", rest, named, f.id), f.id);
    }
    if (body === prev) throw new FeatureError("E-MVF-PARALLEL", "The move is parallel to the faces, so it changes nothing.");
    return body;
  }

  /** Move face, rotate: each flat face turns about an axis in its plane, as a draft hinged on that axis. */
  private rotateFaces(f: MoveFaceFeature, prev: Named, frames: Record<string, Frame>): Named {
    const a = f.angle?.v ?? 0;
    if (!(Math.abs(a) > 1e-6) || Math.abs(a) >= Math.PI / 2 - 1e-3) throw new FeatureError("E-MVF-ANGLE", "The angle must be between 0° and 90°.");
    const ax = this.lineOf(f.axis, prev, frames, "an axis to rotate about");
    const tol = 1e-6 * (1 + this.size(prev.shape));
    let body = prev;
    for (const r of f.faces) {
      const face = this.resolveFace(body, r), pl = this.facePlane(face);
      if (!pl) throw new FeatureError("E-FT-MOVEFLAT", "Move face works on flat faces.");
      if (Math.abs(dot(ax.d, pl.n)) > 1e-6 || Math.abs(dot(add(ax.o, mul(pl.p, -1)), pl.n)) > tol) throw new FeatureError("E-MVF-AXIS", "The axis must lie in the plane of each face: pick an edge of the face.");
      // Pull square to the axis in the face's plane: the face is parallel to it, so the draft turns it about the axis.
      const pull = unit(cross(ax.d, pl.n));
      body = this.applyDraft(body, [face], pull, f.flip ? -a : a, ax.o, f.id);
    }
    return body;
  }

  /**
   * Dome (FR-FT-103): each flat face bulges out by the distance at its middle, or in with `flip`. A round
   * face gets an exact spherical cap (or half an ellipsoid of revolution with `elliptical`) revolved about
   * its axis; any other outline a patch (BRepOffsetAPI_MakeFilling) through its outer edges and the peak
   * above its centroid, closed by the face into a solid. The tool is fused on (cut for a dent).
   */
  private dome(f: DomeFeature, prev: Named | null): Named {
    const oc = this.oc;
    if (!prev) throw new FeatureError("E-FT-NOBODY", "There is no body yet.");
    if (!f.faces.length) throw new FeatureError("E-FT-NOFACES", "Click the faces to dome.");
    const h = f.distance.v;
    if (!(h > 1e-6)) throw new FeatureError("E-FT-ZERO", "The distance must be more than 0.");
    let body = prev;
    f.faces.forEach((r, k) => {
      const face = this.resolveFace(body, r), pl = this.facePlane(face);
      if (!pl) throw new FeatureError("E-DOME-FLAT", "Dome works on flat faces.");
      const dn = mul(pl.n, f.flip ? -1 : 1);
      const outer = oc.BRepTools.OuterWire(face);
      const edges = this.sub(outer, "EDGE");
      // A round face: every outer edge on one circle.
      let circ: { c: V3; a: number } | null = null;
      for (const e of edges) {
        const ca = new oc.BRepAdaptor_Curve_2(e);
        if (ca.GetType() !== oc.GeomAbs_CurveType.GeomAbs_Circle) { circ = null; break; }
        const ci = ca.Circle(), c = this.xyz(ci.Location()), a = ci.Radius();
        if (circ && (d3(circ.c, c) > 1e-6 * (1 + a) || Math.abs(circ.a - a) > 1e-6 * (1 + a))) { circ = null; break; }
        circ = { c, a };
      }
      if (f.elliptical && !circ) throw new FeatureError("E-DOME-ELLIPSE", "An elliptical dome needs a round face.");
      let tool: any;
      if (circ) {
        const { c, a } = circ;
        // The profile in the plane through the axis: rim P0, apex A, centre c; turned about the axis.
        const ref = Math.abs(dn[0]) < 0.9 ? [1, 0, 0] as V3 : [0, 1, 0] as V3;
        const u = unit(cross(cross(dn, ref), dn));
        const P0 = add(c, mul(u, a)), A = add(c, mul(dn, h));
        let arc: any;
        if (f.elliptical) {
          // gp_Elips wants the major radius on X; the arc runs counter-clockwise from angle 0 to π/2.
          const major = a >= h;
          const ax = major ? new oc.gp_Ax2_2(this.P(c), this.D(cross(u, dn)), this.D(u)) : new oc.gp_Ax2_2(this.P(c), this.D(cross(dn, u)), this.D(dn));
          const el = new oc.gp_Elips_2(ax, Math.max(a, h), Math.min(a, h));
          arc = major ? new oc.BRepBuilderAPI_MakeEdge_14(el, this.P(P0), this.P(A)).Edge() : new oc.BRepBuilderAPI_MakeEdge_14(el, this.P(A), this.P(P0)).Edge();
        } else {
          // Sphere through the rim and the apex: R = (a² + h²) / 2h, centre on the axis h − R above the face.
          const R = (a * a + h * h) / (2 * h), O = add(c, mul(dn, h - R));
          const ci = new oc.gp_Circ_2(new oc.gp_Ax2_2(this.P(O), this.D(cross(u, dn)), this.D(u)), R);
          arc = new oc.BRepBuilderAPI_MakeEdge_10(ci, this.P(P0), this.P(A)).Edge();
        }
        const w = new oc.BRepBuilderAPI_MakeWire_1();
        w.Add_1(arc);
        w.Add_1(new oc.BRepBuilderAPI_MakeEdge_3(this.P(A), this.P(c)).Edge());
        w.Add_1(new oc.BRepBuilderAPI_MakeEdge_3(this.P(c), this.P(P0)).Edge());
        if (!w.IsDone()) throw new FeatureError("E-DOME-FAIL", "The dome could not be made.");
        const prof = new oc.BRepBuilderAPI_MakeFace_15(w.Wire(), true).Face();
        const mk = new oc.BRepPrimAPI_MakeRevol_1(prof, new oc.gp_Ax1_2(this.P(c), this.D(dn)), 2 * Math.PI, false);
        mk.Build(new oc.Message_ProgressRange_1());
        if (!mk.IsDone()) throw new FeatureError("E-DOME-FAIL", "The dome could not be made.");
        tool = mk.Shape();
      } else {
        // Any outline: a smooth patch through the outer edges and the peak, closed by a copy of the face.
        const mk = new oc.BRepOffsetAPI_MakeFilling(3, 15, 2, false, 1e-5, 1e-4, 1e-2, 0.1, 8, 9);
        for (const e of edges) mk.Add_1(e, oc.GeomAbs_Shape.GeomAbs_C0, true);
        mk.Add_4(this.P(add(this.centroid(face), mul(dn, h))));
        try { mk.Build(new oc.Message_ProgressRange_1()); } catch { /* reported below */ }
        if (!mk.IsDone()) throw new FeatureError("E-DOME-FAIL", "The dome could not be made.");
        const base = new oc.BRepBuilderAPI_MakeFace_15(outer, true).Face();
        const sew = new oc.BRepBuilderAPI_Sewing(1e-4, true, true, true, false);
        sew.Add(base);
        for (const x of this.sub(mk.Shape(), "FACE")) sew.Add(x);
        sew.Perform(new oc.Message_ProgressRange_1());
        const sewn = sew.SewedShape();
        let shell: any = null;
        for (const ex = new oc.TopExp_Explorer_2(sewn, oc.TopAbs_ShapeEnum.TopAbs_SHELL, oc.TopAbs_ShapeEnum.TopAbs_SHAPE); ex.More(); ex.Next()) shell = oc.TopoDS.Shell_1(ex.Current());
        if (!shell) throw new FeatureError("E-DOME-FAIL", "The dome could not be made.");
        tool = new oc.ShapeFix_Solid_1().SolidFromShell(shell);
      }
      if (this.volume(tool) < 0) tool = tool.Reversed();
      const faces = this.sub(tool, "FACE");
      const tol = 1e-5 * (1 + this.size(face));
      let q = 0;
      const named: Named = { shape: tool, faces, names: faces.map(x => {
        const fp = this.facePlane(x);
        const onBase = fp && Math.abs(dot(add(fp.p, mul(pl.p, -1)), pl.n)) < tol && Math.abs(Math.abs(dot(fp.n, pl.n)) - 1) < 1e-9;
        return onBase ? `${f.id}:base:${k}` : `${f.id}:dome:${k}${q++ ? `:${q - 1}` : ""}`;
      }) };
      const rest: Named = { shape: body.shape, faces: body.faces, names: body.names.map((n, i) => (body.faces[i].IsSame(face) ? `${f.id}:old:${k}` : n)) };
      // The patch's edges are the face's own, so the tool shares the face exactly: GlueShift handles that.
      body = this.bool(f.flip ? "cut" : "fuse", rest, named, f.id, !circ);
    });
    return body;
  }

  /**
   * Wrap (FR-FT-104): the sketch's regions mapped onto the cylinder without stretching (across the axis,
   * the sketch distance becomes arc length; along it, distance stays), as faces on the cylinder made from
   * exact 2D B-splines in its (angle, height) parameters (`segSpline`: the map is affine, so the poles move
   * exactly), thickened square to the surface and fused (emboss) or cut (deboss).
   */
  private wrap(f: WrapFeature, doc: PartDoc, prev: Named | null, frames: Record<string, Frame>): Named {
    const oc = this.oc;
    if (!prev) throw new FeatureError("E-FT-NOBODY", "There is no body yet.");
    if (!f.face) throw new FeatureError("E-WRAP-FACE", "Pick the round face to wrap onto.");
    const { sk, frame } = this.sketchOf(f.sketch, doc, prev, frames, "a sketch to wrap");
    const face = this.resolveFace(prev, f.face);
    const ad = new oc.BRepAdaptor_Surface_2(face, true);
    if (ad.GetType() !== oc.GeomAbs_SurfaceType.GeomAbs_Cylinder) throw new FeatureError("E-WRAP-CYL", "Wrap works on cylindrical faces.");
    const cy = ad.Cylinder(), r = cy.Radius();
    const o = this.xyz(cy.Location());
    let d = unit(this.xyz(cy.Axis().Direction()));
    if (Math.abs(dot(frame.n, d)) > 1e-6) throw new FeatureError("E-WRAP-PLANE", "The sketch plane must be parallel to the cylinder's axis.");
    const h = f.depth.v;
    if (!(h > 1e-6)) throw new FeatureError("E-FT-ZERO", "The depth must be more than 0.");
    // Material lies inside a shaft's face, outside a hole's.
    const mid = (() => {
      const u = (ad.FirstUParameter() + ad.LastUParameter()) / 2, v = (ad.FirstVParameter() + ad.LastVParameter()) / 2;
      const p = new oc.gp_Pnt_1(), du = new oc.gp_Vec_1(), dv = new oc.gp_Vec_1();
      ad.D1(u, v, p, du, dv);
      return { p: this.xyz(p), n: cross(this.xyz(du), this.xyz(dv)) };
    })();
    const rel0 = add(mid.p, mul(o, -1));
    const shaft = (dot(mid.n, add(rel0, mul(d, -dot(rel0, d)))) > 0) !== (face.Orientation_1() === oc.TopAbs_Orientation.TopAbs_REVERSED);
    if (f.kind === "deboss" && shaft && h >= r) throw new FeatureError("E-WRAP-DEEP", "The depth must be less than the radius.");
    // u0 points from the axis towards the sketch plane; angles grow towards e = d × u0.
    const nPerp = unit(add(frame.n, mul(d, -dot(frame.n, d))));
    const u0 = dot(add(frame.o, mul(o, -1)), nPerp) < 0 ? mul(nPerp, -1) : nPerp;
    let e = cross(d, u0);
    // Keep the sketch's handedness in (angle, height), so outer loops stay counter-clockwise: the face's axis may point either way.
    if (dot(frame.x, e) * dot(frame.y, d) - dot(frame.y, e) * dot(frame.x, d) < 0) { d = mul(d, -1); e = cross(d, u0); }
    // The surface's angle 0 faces away from the sketch, so the wrapped shapes sit round angle π, clear of the seam.
    const S = new oc.Handle_Geom_Surface_2(new oc.Geom_CylindricalSurface_1(new oc.gp_Ax3_3(this.P(o), this.D(d), this.D(mul(u0, -1))), r));
    const uv = (q: V2): V2 => { const P = add(this.w(frame, q), mul(o, -1)); return [Math.PI + dot(P, e) / r, dot(P, d)]; };
    const edgeOf = (sg: Seg) => {
      const sp = segSpline(sg), n = sp.poles.length;
      const poles = new oc.TColgp_Array1OfPnt2d_2(1, n), wts = new oc.TColStd_Array1OfReal_2(1, n);
      sp.poles.forEach((q, i) => { const m = uv(q); poles.SetValue(i + 1, new oc.gp_Pnt2d_3(m[0], m[1])); wts.SetValue(i + 1, sp.w[i]); });
      const knots = new oc.TColStd_Array1OfReal_2(1, sp.knots.length), mults = new oc.TColStd_Array1OfInteger_2(1, sp.knots.length);
      sp.knots.forEach((k, i) => { knots.SetValue(i + 1, k); mults.SetValue(i + 1, sp.mults[i]); });
      const c2 = new oc.Geom2d_BSplineCurve_2(poles, wts, knots, mults, sp.deg, false);
      const ed = new oc.BRepBuilderAPI_MakeEdge_30(new oc.Handle_Geom2d_Curve_2(c2), S).Edge();
      oc.BRepLib.BuildCurves3d_2(ed);
      return ed;
    };
    const wireOf = (loop: Seg[]) => {
      const mk = new oc.BRepBuilderAPI_MakeWire_1();
      for (const sg of loop) mk.Add_1(edgeOf(sg));
      if (!mk.IsDone()) throw new FeatureError("E-WRAP-FAIL", "The sketch could not be wrapped.");
      return mk.Wire();
    };
    const prof = sketchProfile(sk);
    if (prof.error || !prof.faces.length) throw new FeatureError("E-WRAP-PROFILE", "The sketch must have closed regions to wrap.");
    const out = shaft === (f.kind === "emboss") ? 1 : -1;
    const tools: Named[] = [];
    prof.faces.forEach((pf, k) => {
      const mk = new oc.BRepBuilderAPI_MakeFace_21(S, wireOf(pf.outer), true);
      for (const hl of pf.holes) mk.Add(wireOf(hl));
      if (!mk.IsDone()) throw new FeatureError("E-WRAP-FAIL", "The sketch could not be wrapped.");
      const fix = new oc.ShapeFix_Face_2(mk.Face());
      fix.Perform();
      const wf = oc.TopoDS.Face_1(fix.Face());
      // Thicken square to the cylinder; the sign that moves the solid the right way (out or in): its centroid lies
      // further from the axis than the wrapped face's own (which is inside the radius when the face goes round).
      const fp = new oc.GProp_GProps_1();
      oc.BRepGProp.SurfaceProperties_1(wf, fp, false, false);
      const radOf = (c: V3) => { const rel = add(c, mul(o, -1)); return Math.hypot(...add(rel, mul(d, -dot(rel, d)))); };
      const rf = radOf(this.xyz(fp.CentreOfMass()));
      let solid: any = null;
      for (const sgn of [1, -1]) {
        const th = new oc.BRepOffsetAPI_MakeThickSolid();
        try { th.MakeThickSolidBySimple(wf, sgn * h); } catch { continue; }
        if (!th.IsDone()) continue;
        const sh = th.Shape();
        const props = new oc.GProp_GProps_1();
        oc.BRepGProp.VolumeProperties_1(sh, props, false, false, false);
        if ((radOf(this.xyz(props.CentreOfMass())) - rf) * out > 0) { solid = sh; break; }
      }
      if (!solid) throw new FeatureError("E-WRAP-FAIL", "The sketch could not be wrapped.");
      if (this.volume(solid) < 0) solid = solid.Reversed();
      const faces = this.sub(solid, "FACE");
      let q = 0;
      tools.push({ shape: solid, faces, names: faces.map(x => {
        const a = new oc.BRepAdaptor_Surface_2(x, true);
        if (a.GetType() === oc.GeomAbs_SurfaceType.GeomAbs_Cylinder) {
          const rr = a.Cylinder().Radius();
          if (Math.abs(rr - r) < 1e-6 * (1 + r)) return `${f.id}:base:${k}`;
          if (Math.abs(rr - (r + out * h)) < 1e-6 * (1 + r)) return `${f.id}:top:${k}`;
        }
        return `${f.id}:side:${k}:${q++}`;
      }) });
    });
    let body = prev;
    for (const t of tools) body = this.bool(f.kind === "emboss" ? "fuse" : "cut", body, t, f.id, true);
    return body;
  }

  /**
   * Flex (FR-FT-105): each picked body is split at the trim planes (`hard`, the default); pieces outside
   * them (and a stretched middle) move by the exact affine map of `flexAffine`, the middle's faces are
   * converted to B-splines, refined, and their poles moved so the surface interpolates the map at the
   * Greville points; edges are rebuilt from their pcurves, all faces sewn back into a solid. Faces keep
   * their names (split pieces share one); the cut faces between pieces are dropped.
   */
  private flex(f: FlexFeature, prev: Named | null, frames: Record<string, Frame>): Named {
    const oc = this.oc;
    if (!prev) throw new FeatureError("E-FT-NOBODY", "There is no body yet.");
    const list = this.bodyList(prev);
    const picked = f.bodies.length ? this.pickedBodies(list, prev, f.bodies) : list.map((_b, i) => i);
    const bb = new oc.Bnd_Box_1();
    for (const i of picked) oc.BRepBndLib.AddOptimal(list[i].shape, bb, false, false);
    let m: FlexMap;
    try { m = flexMap(f, [this.xyz(bb.CornerMin()), this.xyz(bb.CornerMax())]); }
    catch (e) { if (e instanceof FlexError) throw new FeatureError(e.code, e.message); throw e; }
    // The triad and trim planes for the view: n = flex axis, x = bend direction; len = s1, s2, the box's half sizes across, and its ends lo, hi along n.
    const lo = this.xyz(bb.CornerMin()), hi = this.xyz(bb.CornerMax());
    const half = (d: V3) => Math.abs(dot(add(hi, mul(lo, -1)), d)) / 2 + 1e-3 * (1 + this.size(prev.shape));
    frames[f.id] = { o: m.o, x: m.b, y: m.c, n: m.a, len: [m.s1, m.s2, half(m.b), half(m.c), m.s1 - (f.trim1?.v ?? 0), m.s2 + (f.trim2?.v ?? 0)] };
    if (flexIdle(m)) return prev;
    const out = list.map((b, i) => (picked.includes(i) ? this.flexBody(f, m, b) : b));
    return this.compoundOf(out);
  }

  /**
   * Deform at a point (FR-FT-106): the body holding the picked face is pushed `distance` along the face normal
   * (or a world axis) at the point, fading to nothing at `radius`; held faces and their rims do not move.
   * Faces out of reach keep their exact surfaces; the others are mapped (B-spline) and sewn back.
   */
  private deform(f: DeformFeature, prev: Named | null, doc: PartDoc, frames: Record<string, Frame>): Named {
    if (!prev) throw new FeatureError("E-FT-NOBODY", "There is no body yet.");
    const kind = f.kind ?? "point";
    if (kind === "push") return this.deformPush(f, prev, frames);
    if (kind === "freeform") return this.deformFree(f, prev, frames);
    const oc = this.oc;
    const list = this.bodyList(prev);
    let bi: number, R = f.radius.v, centre: V3;
    let map: (p: V3) => V3, touches: (lo: V3, hi: V3) => boolean, fold: (p: V3) => boolean, still: boolean;
    let face: any = null;
    const held: any[] = (f.hold ?? []).map(r => this.resolveFace(prev, r));
    const foldErr = () => new FeatureError("E-FT-DEFORMFOLD", "The push is too far for the radius: the body would fold over itself. Make the radius larger or the distance smaller.");
    // Held faces: points on their edges (R/60 apart) and inside (a UV grid), only those near `near`.
    const holdPts = (near: (p: V3) => boolean) => {
      const pts: number[] = [];
      for (const hf of held) {
        for (const e of this.sub(hf, "EDGE")) {
          const ad = new oc.BRepAdaptor_Curve_2(e);
          const t0 = ad.FirstParameter(), t1 = ad.LastParameter();
          const len = oc.GCPnts_AbscissaPoint.Length_5(ad, t0, t1);
          const k = Math.min(4000, Math.max(2, Math.ceil(len / (R / 60))));
          for (let i = 0; i <= k; i++) { const p = this.xyz(ad.Value(t0 + ((t1 - t0) * i) / k)); if (near(p)) pts.push(...p); }
        }
        const sa = new oc.BRepAdaptor_Surface_2(hf, true);
        const u0 = sa.FirstUParameter(), u1 = sa.LastUParameter(), v0 = sa.FirstVParameter(), v1 = sa.LastVParameter();
        const G = 60;
        for (let i = 0; i <= G; i++) for (let j = 0; j <= G; j++) {
          const p = this.xyz(sa.Value(u0 + ((u1 - u0) * i) / G, v0 + ((v1 - v0) * j) / G));
          if (!near(p)) continue;
          const st = new oc.BRepClass_FaceClassifier_4(hf, this.P(p), 1e-6 * (1 + R), false, 0).State();
          if (st === oc.TopAbs_State.TopAbs_IN || st === oc.TopAbs_State.TopAbs_ON) pts.push(...p);
        }
      }
      return Float64Array.from(pts);
    };
    const asFeature = <T,>(make: () => T): T => {
      try { return make(); } catch (e) { if (e instanceof DeformError) throw new FeatureError(e.code, e.message); throw e; }
    };
    if (kind === "curve") {
      if (!f.from?.length) throw new FeatureError("E-DEF-PICK", "Pick the edges to move.");
      if (!f.to) throw new FeatureError("E-DEF-TARGET", "Pick the curve the edges go onto.");
      const edges = f.from.map(r => this.resolveEdge(prev, r));
      bi = list.findIndex(b => this.sub(b.shape, "EDGE").some(x => x.IsSame(edges[0])));
      if (bi < 0) throw new FeatureError("E-TN-LOST", "Reference lost: edge");
      const el = new oc.TopTools_ListOfShape_1();
      for (const e of edges) el.Append_1(e);
      const mw = new oc.BRepBuilderAPI_MakeWire_1();
      mw.Add_3(el);
      if (!mw.IsDone() || this.sub(mw.Wire(), "EDGE").length !== edges.length) throw new FeatureError("E-DEF-CHAIN", "The edges to move must join end to end in one chain.");
      const fromPts = this.wirePts(mw.Wire());
      const toPts = this.wirePts(this.pathWire(f.to, doc, prev, frames));
      const near0 = (p: V3) => fromPts.some(q => d3(p, q) < 2 * R);
      const m = asFeature(() => curveMap(fromPts, toPts, R, !!f.flip, holdPts(near0)));
      map = p => curvePoint(m, p);
      touches = (lo, hi) => curveTouches(m, lo, hi);
      fold = p => mapJacobian(map, p, 1e-4 * R) <= FOLD_MIN;
      centre = fromPts[Math.floor(fromPts.length / 2)];
      still = false;
      const mid = Math.floor(fromPts.length / 2);
      const a = fromPts[Math.max(0, mid - 1)], b = fromPts[Math.min(fromPts.length - 1, mid + 1)];
      const x = unit(add(b, mul(a, -1)));
      const z0: V3 = Math.abs(x[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
      const y = unit(cross(z0, x)), n = cross(x, y);
      frames[f.id] = { o: centre, x, y, n, len: [R] };
    } else {
      if (!f.face || !f.at) throw new FeatureError("E-DEF-PICK", "Click the point on a face to push.");
      bi = this.bodyIndex(list, prev, f.face);
      face = this.resolveFace(prev, f.face);
      const uv = new oc.ShapeAnalysis_Surface(oc.BRep_Tool.Surface_2(face)).ValueOfUV(this.P(f.at), 1e-6);
      const c = this.xyz(new oc.BRepAdaptor_Surface_2(face, true).Value(uv.X(), uv.Y()));
      const axis: Record<string, V3> = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
      let dir = f.dir && f.dir !== "normal" ? axis[f.dir] : this.normalNear(face, c);
      if (f.flip) dir = mul(dir, -1);
      const d = f.distance.v;
      const m: DeformMap = asFeature(() => deformMap(c, dir, d, R, holdPts(p => d3(p, c) < 2 * R)));
      const x0: V3 = Math.abs(m.n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
      const x = unit(cross(m.n, x0)), y = cross(m.n, x);
      frames[f.id] = { o: c, x, y, n: m.n, len: [R] };
      map = p => deformPoint(m, p);
      touches = (lo, hi) => deformTouches(m, lo, hi);
      fold = p => deformJacobian(m, p) <= FOLD_MIN;
      centre = c;
      still = Math.abs(d) < 1e-9;
    }
    if (still) return prev;
    if (face && held.some(h => face.IsSame(h))) throw new FeatureError("E-DEF-HELD", "The face pushed is also held: take it out of Faces to hold.");
    const body = list[bi];
    const faces: { face: any; name: string }[] = [];
    let moved = 0;
    body.faces.forEach((fc, i) => {
      const b = new oc.Bnd_Box_1(); oc.BRepBndLib.Add(fc, b, false);
      const lo = this.xyz(b.CornerMin()), hi = this.xyz(b.CornerMax());
      if (held.some(h => h.IsSame(fc)) || !touches(lo, hi)) { faces.push({ face: fc, name: body.names[i] }); return; }
      moved++;
      const ext = Math.min(d3(lo, hi), 4 * R);
      const out = this.mapFace(oc.TopoDS.Face_1(fc), map, () => Math.min(96, Math.max(2, Math.ceil((10 * ext) / R))),
        "E-DEF-FAIL", "The body could not be deformed.", p => { if (fold(p)) throw foldErr(); });
      faces.push({ face: out, name: body.names[i] });
    });
    if (!moved) return prev;
    const out = this.sewMapped(faces, Math.max(1e-4, 1e-5 * R), f.id, "E-DEF-FAIL", "The body could not be deformed.");
    return this.compoundOf(list.map((b, i) => (i === bi ? out : b)));
  }

  /**
   * Deform "freeform" (10c, FR-FT-107): one four-sided face moved by a grid of control points over its
   * UV box (src/model/freeform.ts). Border points stay, so the edges and the neighbouring faces do not
   * move; `g1` keeps the tangent plane along the edges. `frames[id].sp` = the grid points before the
   * move with their normals (index j·nu + i), `len` = [nu, nv].
   */
  private deformFree(f: DeformFeature, prev: Named, frames: Record<string, Frame>): Named {
    const oc = this.oc, A = oc.TopAbs_ShapeEnum;
    if (!f.face) throw new FeatureError("E-FF-PICK", "Pick the face to shape.");
    const list = this.bodyList(prev);
    const bi = this.bodyIndex(list, prev, f.face);
    const face = this.resolveFace(prev, f.face);
    const [nu, nv] = gridOf(f.grid);
    const shapeErr = () => new FeatureError("E-FF-SHAPE", "Freeform works on a four-sided face with no holes, such as a rectangle or the side of a round part. Split the face first.");
    const conv = new oc.BRepBuilderAPI_NurbsConvert_2(face, true).Shape();
    let cf: any = null;
    for (const ex = new oc.TopExp_Explorer_2(conv, A.TopAbs_FACE, A.TopAbs_SHAPE); ex.More() && !cf; ex.Next()) cf = oc.TopoDS.Face_1(ex.Current());
    if (!cf) throw shapeErr();
    const ad = new oc.BRepAdaptor_Surface_2(cf, true);
    const u0 = ad.FirstUParameter(), u1 = ad.LastUParameter(), v0 = ad.FirstVParameter(), v1 = ad.LastVParameter();
    // One wire, every edge on the UV box's border.
    let wires = 0;
    for (const ex = new oc.TopExp_Explorer_2(cf, A.TopAbs_WIRE, A.TopAbs_SHAPE); ex.More(); ex.Next()) wires++;
    if (wires !== 1) throw shapeErr();
    const tu = 1e-6 * (1 + Math.abs(u1 - u0)), tv = 1e-6 * (1 + Math.abs(v1 - v0));
    for (const e of this.sub(cf, "EDGE")) {
      const c2 = new oc.BRepAdaptor_Curve2d_2(e, cf);
      const a = c2.FirstParameter(), b = c2.LastParameter();
      for (let k = 0; k <= 4; k++) {
        const q = c2.Value(a + ((b - a) * k) / 4);
        const on = Math.abs(q.X() - u0) < tu || Math.abs(q.X() - u1) < tu || Math.abs(q.Y() - v0) < tv || Math.abs(q.Y() - v1) < tv;
        if (!on) throw shapeErr();
      }
    }
    const sp: [V3, V3][] = [];
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const p = this.xyz(ad.Value(u0 + (u1 - u0) * fraction(i, nu), v0 + (v1 - v0) * fraction(j, nv)));
      sp.push([p, this.normalNear(face, p)]);
    }
    const mid = sp[Math.floor(nv / 2) * nu + Math.floor(nu / 2)];
    const xs = unit(add(sp[nu - 1][0], mul(sp[0][0], -1))), n = mid[1];
    const x = unit(add(xs, mul(n, -dot(xs, n))));
    frames[f.id] = { o: mid[0], x, y: cross(n, x), n, len: [nu, nv], sp };
    const field = freeField(nu, nv, keepMoves(f.moves, nu, nv), !!f.g1);
    if (!field.moves.length) return prev;
    const body = list[bi];
    const map = (p: V3, u: number, v: number) => add(p, field.at((u - u0) / (u1 - u0), (v - v0) / (v1 - v0)));
    const faces = body.faces.map((fc, i) => {
      if (!fc.IsSame(face)) return { face: fc, name: body.names[i] };
      return { face: this.mapFace(oc.TopoDS.Face_1(fc), map, () => freeSpans(nu, nv), "E-FF-FAIL", "The face could not be shaped.", undefined, true), name: body.names[i] };
    });
    const out = this.sewMapped(faces, 1e-4 * (1 + this.size(body.shape) * 1e-3), f.id, "E-FF-FAIL", "The face could not be shaped.");
    return this.compoundOf(list.map((b, i) => (i === bi ? out : b)));
  }

  /** Deform "push" (10b): a tool body pressed into the body; covered points go to the tool's far side. */
  private deformPush(f: DeformFeature, prev: Named, frames: Record<string, Frame>): Named {
    const oc = this.oc;
    if (!f.face) throw new FeatureError("E-DEF-PICK", "Pick a face of the body to push into.");
    if (!f.tool) throw new FeatureError("E-DEF-TOOL", "Pick the tool body that pushes.");
    const list = this.bodyList(prev);
    const bi = this.bodyIndex(list, prev, f.face), ti = this.bodyIndex(list, prev, f.tool);
    if (bi === ti) throw new FeatureError("E-DEF-SAME", "The tool must be another body than the one pushed into.");
    const body = list[bi], tool = list[ti];
    const face = this.resolveFace(prev, f.face);
    const c = Math.max(0, f.clearance?.v ?? 0);
    const tc = this.centroidOf(tool.shape);
    const axis: Record<string, V3> = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
    let dir = f.dir && f.dir !== "normal" ? axis[f.dir] : mul(this.normalNear(face, this.nearestOn(face, tc)), -1);
    if (f.flip) dir = mul(dir, -1);
    const grown = c > 1e-9 ? this.grown(tool, c, `${f.id}:g`) : tool;
    // The tool's triangles (a copy, so the body keeps its own display mesh), fine against its size.
    const copy = new oc.BRepBuilderAPI_Copy_2(grown.shape, true, false).Shape();
    const size = this.size(copy);
    new oc.BRepMesh_IncrementalMesh_2(copy, Math.max(size * 2e-4, 1e-4), false, 0.1, false);
    const pos: number[] = [], idx: number[] = [];
    for (const fc of this.sub(copy, "FACE")) {
      const loc = new oc.TopLoc_Location_1();
      const h = oc.BRep_Tool.Triangulation(fc, loc, 0);
      if (h.IsNull()) continue;
      const tri = h.get(), trsf = loc.Transformation(), base = pos.length / 3;
      for (let i = 1; i <= tri.NbNodes(); i++) pos.push(...this.xyz(tri.Node(i).Transformed(trsf)));
      for (let t = 1; t <= tri.NbTriangles(); t++) { const T = tri.Triangle(t); idx.push(base + T.Value(1) - 1, base + T.Value(2) - 1, base + T.Value(3) - 1); }
    }
    let m: PushMap;
    try { m = pushMap(pos, idx, dir); }
    catch (e) { if (e instanceof DeformError) throw new FeatureError(e.code, e.message); throw e; }
    frames[f.id] = { o: tc, x: m.x, y: m.y, n: m.n, len: [size / 2] };
    const deep = () => new FeatureError("E-DEF-DEEP", "The tool goes in too far: past its middle the body would be pulled through it. Move the tool back or push from the other side.");
    const tb = new oc.Bnd_Box_1(); oc.BRepBndLib.Add(copy, tb, false);
    const tlo = this.xyz(tb.CornerMin()), thi = this.xyz(tb.CornerMax());
    const reach = Math.max(1e-6, d3(tlo, thi));
    const faces: { face: any; name: string }[] = [];
    let moved = 0;
    body.faces.forEach((fc, i) => {
      const b = new oc.Bnd_Box_1(); oc.BRepBndLib.Add(fc, b, false);
      const lo = this.xyz(b.CornerMin()), hi = this.xyz(b.CornerMax());
      if ([0, 1, 2].some(k => hi[k] < tlo[k] || lo[k] > thi[k]) || !this.pushHits(m, fc)) { faces.push({ face: fc, name: body.names[i] }); return; }
      moved++;
      const ext = d3(lo, hi);
      const out = this.mapFace(oc.TopoDS.Face_1(fc), p => pushPoint(m, p), () => Math.min(96, Math.max(4, Math.ceil((12 * ext) / reach))),
        "E-DEF-FAIL", "The body could not be deformed.", p => { if (pushTooDeep(m, p)) throw deep(); });
      faces.push({ face: out, name: body.names[i] });
    });
    if (!moved) throw new FeatureError("E-DEF-MISS", "The tool does not reach the body: move it into the body first.");
    const out = this.sewMapped(faces, Math.max(1e-4, 1e-5 * reach), f.id, "E-DEF-FAIL", "The body could not be deformed.");
    if (!(this.volume(out.shape) > 1e-9 * reach ** 3)) throw new FeatureError("E-DEF-FAIL", "The body could not be deformed.");
    return this.compoundOf(list.flatMap((b, i) => (i === bi ? [out] : i === ti && !f.keep ? [] : [b])));
  }

  /** Does a face have points inside the push tool (a 24 × 24 UV sample)? */
  private pushHits(m: PushMap, fc: any): boolean {
    const oc = this.oc;
    const sa = new oc.BRepAdaptor_Surface_2(oc.TopoDS.Face_1(fc), true);
    const u0 = sa.FirstUParameter(), u1 = sa.LastUParameter(), v0 = sa.FirstVParameter(), v1 = sa.LastVParameter();
    const G = 24;
    for (let i = 0; i <= G; i++) for (let j = 0; j <= G; j++) {
      const p = this.xyz(sa.Value(u0 + ((u1 - u0) * i) / G, v0 + ((v1 - v0) * j) / G));
      if (d3(pushPoint(m, p), p) > 0) return true;
    }
    return false;
  }

  private flexBody(f: FlexFeature, m: FlexMap, body: Named): Named {
    const oc = this.oc;
    const sOf = (p: V3) => dot(add(p, mul(m.o, -1)), m.a);
    const range = (shape: any) => {
      const b = new oc.Bnd_Box_1(); oc.BRepBndLib.Add(shape, b, false);
      const lo = this.xyz(b.CornerMin()), hi = this.xyz(b.CornerMax());
      let a = Infinity, z = -Infinity;
      for (let k = 0; k < 8; k++) { const s = sOf([k & 1 ? hi[0] : lo[0], k & 2 ? hi[1] : lo[1], k & 4 ? hi[2] : lo[2]]); a = Math.min(a, s); z = Math.max(z, s); }
      return [a, z];
    };
    const [smin, smax] = range(body.shape);
    const L = m.s2 - m.s1, tol = 1e-6 * (1 + L);
    // Pieces: below, inside and above the region.
    let pieces: Named[] = [body];
    const planes: number[] = [];
    if (f.hard !== false) for (const s of [m.s1, m.s2]) if (s > smin + tol && s < smax - tol) planes.push(s);
    if (planes.length) {
      const big = 4 * (this.size(body.shape) + 1);
      const sp = new oc.BRepAlgoAPI_Splitter_1();
      const args = new oc.TopTools_ListOfShape_1(), tools = new oc.TopTools_ListOfShape_1();
      args.Append_1(body.shape);
      for (const s of planes) {
        const pl = new oc.gp_Pln_3(this.P(add(m.o, mul(m.a, s))), this.D(m.a));
        tools.Append_1(new oc.BRepBuilderAPI_MakeFace_9(pl, -big, big, -big, big).Face());
      }
      sp.SetArguments(args);
      sp.SetTools(tools);
      sp.Build(new oc.Message_ProgressRange_1());
      if (!sp.IsDone() || sp.HasErrors()) throw new FeatureError("E-FLEX-FAIL", "The body could not be flexed.");
      pieces = this.bodyList(this.carry(sp, [body], sp.Shape(), f.id));
    }
    // A face two pieces share is a cut between them: dropped.
    const shared = (x: any, k: number) => pieces.some((p, j) => j !== k && p.faces.some(y => y.IsSame(x)));
    const faces: { face: any; name: string }[] = [];
    pieces.forEach((pc, k) => {
      const [a, z] = range(pc.shape), mid = (a + z) / 2;
      const zone = mid < m.s1 - tol && z < m.s1 + tol ? "low" : mid > m.s2 + tol && a > m.s2 - tol ? "high" : "mid";
      const keep = pc.faces.map((x, i) => ({ x, i })).filter(({ x }) => !shared(x, k));
      if (zone !== "mid" || (flexLinear(m) && a > m.s1 - tol && z < m.s2 + tol)) {
        const { M, t } = flexAffine(m, zone === "low" ? m.s1 - 2 : zone === "high" ? m.s2 + 1 : m.s1);
        const moved = this.affineMove(pc.shape, M, t);
        const mk = moved.mk;
        for (const { x, i } of keep) {
          const g = this.list(mk.Modified(x))[0] ?? x;
          faces.push({ face: g, name: pc.names[i] });
        }
        return;
      }
      for (const { x, i } of keep) faces.push({ face: this.flexFace(m, oc.TopoDS.Face_1(x)), name: pc.names[i] });
    });
    return this.sewMapped(faces, Math.max(1e-4, 1e-5 * L), f.id, "E-FLEX-FAIL", "The body could not be flexed.");
  }

  /** Mapped faces sewn back into one solid, each keeping its name (a face sewing rebuilt takes the nearest one's). */
  private sewMapped(faces: { face: any; name: string }[], tol: number, fid: string, code: string, msg: string): Named {
    const oc = this.oc, A = oc.TopAbs_ShapeEnum;
    // Faces mapped one by one approximate a shared moved edge apart: widen the tolerance until it closes.
    let sewn: any = null;
    for (const k of [1, 10, 100]) {
      const sew = new oc.BRepBuilderAPI_Sewing(tol * k, true, true, true, false);
      for (const x of faces) sew.Add(x.face);
      sew.Perform(new oc.Message_ProgressRange_1());
      sewn = sew.SewedShape();
      if (sew.NbFreeEdges() === 0) break;
    }
    const ms = new oc.BRepBuilderAPI_MakeSolid_1();
    let shells = 0;
    for (const ex = new oc.TopExp_Explorer_2(sewn, A.TopAbs_SHELL, A.TopAbs_SHAPE); ex.More(); ex.Next()) { ms.Add(oc.TopoDS.Shell_1(ex.Current())); shells++; }
    if (shells !== 1) throw new FeatureError(code, msg);
    const fx = new oc.ShapeFix_Solid_1();
    fx.Init(ms.Solid());
    fx.Perform(new oc.Message_ProgressRange_1());
    let shape = fx.Solid();
    if (!new oc.BRepCheck_Analyzer(shape, true, false).IsValid_2()) {
      const fix = new oc.ShapeFix_Shape_2(shape);
      fix.Perform(new oc.Message_ProgressRange_1());
      const fixed = fix.Shape();
      // ShapeFix_Shape may hand back the mended shell alone: make it a solid again.
      const kids = (k: any) => { const r: any[] = []; for (const ex = new oc.TopExp_Explorer_2(fixed, k, A.TopAbs_SHAPE); ex.More(); ex.Next()) r.push(ex.Current()); return r; };
      if (kids(A.TopAbs_SOLID).length) shape = fixed;
      else {
        const sh = kids(A.TopAbs_SHELL);
        if (sh.length === 1) {
          const m2 = new oc.BRepBuilderAPI_MakeSolid_1();
          m2.Add(oc.TopoDS.Shell_1(sh[0]));
          const f2 = new oc.ShapeFix_Solid_1();
          f2.Init(m2.Solid());
          f2.Perform(new oc.Message_ProgressRange_1());
          shape = f2.Solid();
        }
      }
    }
    if (this.volume(shape) < 0) shape = shape.Reversed();
    // Names by the nearest of the moved faces (sewing may rebuild a face).
    const cs = faces.map(x => this.centroid(x.face));
    const out = this.sub(shape, "FACE");
    const names = out.map(x => {
      const j = faces.findIndex(y => y.face.IsSame(x));
      if (j >= 0) return faces[j].name;
      const c = this.centroid(x);
      let best = 0, bd = Infinity;
      cs.forEach((q, k) => { const d = d3(q, c); if (d < bd) { bd = d; best = k; } });
      return faces[best]?.name ?? `${fid}:new`;
    });
    return this.unifyAlike({ shape, faces: out, names });
  }

  /** A shape moved by an affine map (rigid maps keep exact surfaces). */
  private affineMove(shape: any, M: number[], t: V3): { mk: any } {
    const oc = this.oc;
    const col = (j: number): V3 => [M[j], M[3 + j], M[6 + j]];
    const rigid = [0, 1, 2].every(i => [0, 1, 2].every(j => Math.abs(dot(col(i), col(j)) - (i === j ? 1 : 0)) < 1e-9)) && dot(cross(col(0), col(1)), col(2)) > 0;
    if (rigid) {
      const tr = new oc.gp_Trsf_1();
      tr.SetValues(M[0], M[1], M[2], t[0], M[3], M[4], M[5], t[1], M[6], M[7], M[8], t[2]);
      return { mk: new oc.BRepBuilderAPI_Transform_2(shape, tr, true) };
    }
    const g = new oc.gp_GTrsf_1();
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) g.SetValue(i + 1, j + 1, M[3 * i + j]);
    g.SetTranslationPart(new oc.gp_XYZ_2(t[0], t[1], t[2]));
    return { mk: new oc.BRepBuilderAPI_GTransform_2(shape, g, true) };
  }

  /** One face through the flex map: B-spline surface refined, poles fitted to the map at the Greville points, edges from the pcurves. */
  private flexFace(m: FlexMap, face0: any): any {
    return this.mapFace(face0, p => flexPoint(m, p), S => {
      const L = m.s2 - m.s1;
      let a = Infinity, z = -Infinity;
      for (let i = 1; i <= S.NbUPoles(); i++) for (let j = 1; j <= S.NbVPoles(); j++) {
        const s = dot(add(this.xyz(S.Pole(i, j)), mul(m.o, -1)), m.a);
        a = Math.min(a, s); z = Math.max(z, s);
      }
      // The spans run over the whole face at the region's density (a face may reach past the trim planes when not split).
      const along = Math.min(z, m.s2) > Math.max(a, m.s1) ? (z - a) / L : 0;
      const per = m.kind === "taper" ? 6 : 12 * Math.max(1, Math.abs(m.angle) / (Math.PI / 2));
      return Math.min(96, Math.ceil(along * per));
    }, "E-FLEX-FAIL", "The body could not be flexed.");
  }

  /**
   * One face through a point map: B-spline surface (degree ≥ 3) refined by `spans(S)` knots each way, poles
   * fitted to the map at the Greville points, edges rebuilt from the pcurves. `check` sees every target.
   */
  private mapFace(face0: any, map: (p: V3, u: number, v: number) => V3, spans: (S: any) => number, code: string, msg: string, check?: (p: V3) => void, exact = false): any {
    const oc = this.oc, A = oc.TopAbs_ShapeEnum, REV = oc.TopAbs_Orientation.TopAbs_REVERSED;
    const conv = new oc.BRepBuilderAPI_NurbsConvert_2(face0, true).Shape();
    let face: any = null;
    for (const ex = new oc.TopExp_Explorer_2(conv, A.TopAbs_FACE, A.TopAbs_SHAPE); ex.More() && !face; ex.Next()) face = oc.TopoDS.Face_1(ex.Current());
    if (!face) throw new FeatureError(code, msg);
    const bs = new oc.Handle_Geom_BSplineSurface_2(oc.BRep_Tool.Surface_2(face).get()).get();
    if (!bs) throw new FeatureError(code, msg);
    const rat = bs.IsURational() || bs.IsVRational();
    let W: any = null;
    if (rat) { W = new oc.TColStd_Array2OfReal_2(1, bs.NbUPoles(), 1, bs.NbVPoles()); for (let i = 1; i <= bs.NbUPoles(); i++) for (let j = 1; j <= bs.NbVPoles(); j++) W.SetValue(i, j, bs.Weight(i, j)); }
    const S = rat
      ? new oc.Geom_BSplineSurface_2(bs.Poles_2(), W, bs.UKnots_2(), bs.VKnots_2(), bs.UMultiplicities_2(), bs.VMultiplicities_2(), bs.UDegree(), bs.VDegree(), bs.IsUPeriodic(), bs.IsVPeriodic())
      : new oc.Geom_BSplineSurface_1(bs.Poles_2(), bs.UKnots_2(), bs.VKnots_2(), bs.UMultiplicities_2(), bs.VMultiplicities_2(), bs.UDegree(), bs.VDegree(), bs.IsUPeriodic(), bs.IsVPeriodic());
    if (S.IsUPeriodic() || S.IsVPeriodic()) {
      const ad = new oc.BRepAdaptor_Surface_2(face, true);
      S.Segment(ad.FirstUParameter(), ad.LastUParameter(), ad.FirstVParameter(), ad.LastVParameter(), 1e-9, 1e-9);
    }
    S.IncreaseDegree(Math.max(3, S.UDegree()), Math.max(3, S.VDegree()));
    const n = spans(S);
    const knots = (lo: number, hi: number, ins: (x: number) => void) => { for (let k = 1; k < n; k++) ins(lo + ((hi - lo) * k) / n); };
    if (n > 1) {
      knots(S.UKnot(S.FirstUKnotIndex()), S.UKnot(S.LastUKnotIndex()), x => S.InsertUKnot(x, 1, 1e-9, true));
      knots(S.VKnot(S.FirstVKnotIndex()), S.VKnot(S.LastVKnotIndex()), x => S.InsertVKnot(x, 1, 1e-9, true));
    }
    const nu = S.NbUPoles(), nv = S.NbVPoles(), ud = S.UDegree(), vd = S.VDegree();
    const uk = S.UKnotSequence_2(), vk = S.VKnotSequence_2();
    const gre = (k: any, d: number, i: number) => { let x = 0; for (let q = 1; q <= d; q++) x += k.Value(i + q); return x / d; };
    const gu = Array.from({ length: nu }, (_x, i) => gre(uk, ud, i + 1)), gv = Array.from({ length: nv }, (_x, j) => gre(vk, vd, j + 1));
    const tgt = gu.map(u => gv.map(v => { const p = this.xyz(S.Value(u, v)); check?.(p); return map(p, u, v); }));
    for (let i = 1; i <= nu; i++) for (let j = 1; j <= nv; j++) S.SetPole_2(i, j, this.P(map(this.xyz(S.Pole(i, j)), gu[i - 1], gv[j - 1])), S.Weight(i, j));
    // Interpolate at the Greville points (a few Jacobi steps: the collocation matrix is close to I).
    for (let it = 0; it < (exact ? 40 : 4); it++) {
      const d = gu.map((u, i) => gv.map((v, j) => add(tgt[i][j], mul(this.xyz(S.Value(u, v)), -1))));
      if (exact && Math.max(...d.flat().map(x => Math.hypot(...x))) < 1e-7) break;
      for (let i = 1; i <= nu; i++) for (let j = 1; j <= nv; j++) S.SetPole_2(i, j, this.P(add(this.xyz(S.Pole(i, j)), d[i - 1][j - 1])), S.Weight(i, j));
    }
    const HS = new oc.Handle_Geom_Surface_2(S);
    let mk: any = null;
    for (const ex = new oc.TopExp_Explorer_2(face, A.TopAbs_WIRE, A.TopAbs_SHAPE); ex.More(); ex.Next()) {
      const mw = new oc.BRepBuilderAPI_MakeWire_1();
      for (const we = new oc.BRepTools_WireExplorer_3(oc.TopoDS.Wire_1(ex.Current()), face); we.More(); we.Next()) {
        const e = we.Current();
        const c2 = new oc.BRepAdaptor_Curve2d_2(e, face);
        let ne = new oc.BRepBuilderAPI_MakeEdge_31(c2.Curve(), HS, c2.FirstParameter(), c2.LastParameter()).Edge();
        oc.BRepLib.BuildCurves3d_2(ne);
        if (e.Orientation_1() === REV) ne = oc.TopoDS.Edge_1(ne.Reversed());
        mw.Add_1(ne);
      }
      if (!mw.IsDone()) throw new FeatureError(code, msg);
      if (!mk) mk = new oc.BRepBuilderAPI_MakeFace_21(HS, mw.Wire(), true); else mk.Add(mw.Wire());
    }
    if (!mk?.IsDone()) throw new FeatureError(code, msg);
    const fix = new oc.ShapeFix_Face_2(mk.Face());
    fix.Perform();
    const out = fix.Face();
    return face0.Orientation_1() === REV ? out.Reversed() : out;
  }

  // ---------- surfaces (FRS 9.11, FR-FT-100) ----------

  /** The surface bodies: each child of the sheets compound, with its face names. */
  private sheetList(sheets: Named | null): Named[] {
    if (!sheets) return [];
    const oc = this.oc, out: Named[] = [];
    for (const it = new oc.TopoDS_Iterator_2(sheets.shape, true, true); it.More(); it.Next()) {
      const s = it.Value();
      const faces = this.sub(s, "FACE");
      out.push({ shape: s, faces, names: faces.map((x, i) => { const j = sheets.faces.findIndex(g => g.IsSame(x)); return j >= 0 ? sheets.names[j] : `?:${i}`; }) });
    }
    return out;
  }

  /** Surface bodies back into the sheets compound (always a compound, so each child is one surface body). */
  private sheetsOf(parts: Named[]): Named | null {
    if (!parts.length) return null;
    const oc = this.oc, bb = new oc.BRep_Builder(), comp = new oc.TopoDS_Compound();
    bb.MakeCompound(comp);
    for (const p of parts) bb.Add(comp, p.shape);
    return { shape: comp, faces: parts.flatMap(p => p.faces), names: parts.flatMap(p => p.names) };
  }

  /** The connected pieces of a sewn shape (shells, then faces outside them), each named by `nameOf`. */
  private sheetParts(shape: any, nameOf: (face: any, k: number) => string): Named[] {
    const oc = this.oc, A = oc.TopAbs_ShapeEnum, out: Named[] = [];
    let k = 0;
    const add = (s: any) => { const faces = this.sub(s, "FACE"); out.push({ shape: s, faces, names: faces.map(x => nameOf(x, k++)) }); };
    for (const ex = new oc.TopExp_Explorer_2(shape, A.TopAbs_SHELL, A.TopAbs_SHAPE); ex.More(); ex.Next()) add(ex.Current());
    for (const ex = new oc.TopExp_Explorer_2(shape, A.TopAbs_FACE, A.TopAbs_SHELL); ex.More(); ex.Next()) add(ex.Current());
    return out;
  }

  /** A face picked on a surface body or a solid. */
  private resolveAny(body: Named | null, sheets: Named | null, ref: FaceRef): any {
    return sheets && sheets.names.includes(ref.name) ? this.resolveFace(sheets, ref) : this.resolveFace(body, ref);
  }

  /** Which surface body holds a picked face. */
  private sheetIndex(list: Named[], sheets: Named | null, ref: FaceRef): number {
    if (!sheets || !sheets.names.includes(ref.name)) throw new FeatureError("E-SRF-PICK", "Pick a face of a surface body.");
    const face = this.resolveFace(sheets, ref);
    const i = list.findIndex(b => b.faces.some(x => x.IsSame(face)));
    if (i < 0) throw new FeatureError("E-TN-LOST", `Reference lost: face ${ref.name}`);
    return i;
  }

  /** Planar surface: the sketch's closed regions become flat surface bodies. */
  private planeSurf(f: PlaneSurfFeature, doc: PartDoc, body: Named | null, sheets: Named | null, frames: Record<string, Frame>): Named | null {
    const { sk, frame } = this.sketchOf(f.sketch, doc, body, frames, "a sketch with a closed contour");
    const { faces } = this.profileFaces(sk, frame, [0, 0, 0], undefined, f.contours);
    if (!faces.length) throw new FeatureError("E-SRF-EMPTY", "The sketch has no closed contour.");
    return this.sheetsOf([...this.sheetList(sheets), ...faces.map((x, k) => ({ shape: x, faces: [x], names: [`${f.id}:face:${k}`] }))]);
  }

  /** Extruded surface: every sketch curve swept along the normal; touching sheets are sewn into one surface body. */
  private extSurf(f: ExtrudeSurfFeature, doc: PartDoc, body: Named | null, sheets: Named | null, frames: Record<string, Frame>): Named | null {
    const oc = this.oc;
    const { sk, frame } = this.sketchOf(f.sketch, doc, body, frames, "a sketch");
    const segs = sketchCurves(sk);
    if (!segs.length) throw new FeatureError("E-SRF-EMPTY", "The sketch has no curves.");
    const d = f.depth.v;
    if (!(d > 1e-6)) throw new FeatureError("E-FT-ZERO", "The depth must be more than 0.");
    const dir = mul(frame.n, f.flip ? -1 : 1);
    const off: V3 = f.mid ? mul(dir, -d / 2) : [0, 0, 0];
    const sew = new oc.BRepBuilderAPI_Sewing(1e-6, true, true, true, false);
    const pieces: [any, string][] = [];
    for (const sg of segs) {
      const prism = new oc.BRepPrimAPI_MakePrism_1(this.segEdge(sg, frame, off), this.V(mul(dir, d)), false, true).Shape();
      for (const x of this.sub(prism, "FACE")) pieces.push([x, sg.ent]);
      sew.Add(prism);
    }
    sew.Perform(new oc.Message_ProgressRange_1());
    const res = sew.SewedShape();
    const after = pieces.map(([x, ent]) => [sew.IsModified(x) ? sew.Modified(x) : x, ent] as [any, string]);
    const parts = this.sheetParts(res, (x, k) => { const p = after.find(([g]) => g.IsSame(x)); return p ? `${f.id}:side:${p[1]}` : `${f.id}:new:${k}`; });
    return this.sheetsOf([...this.sheetList(sheets), ...parts]);
  }

  /** Offset surface: the picked faces (sewn where they touch) offset along their normals, or copied at 0. */
  private offSurf(f: OffsetSurfFeature, body: Named | null, sheets: Named | null): Named | null {
    const oc = this.oc;
    if (!f.faces.length) throw new FeatureError("E-NOFACES", "Click the faces to offset.");
    const src = f.faces.map(r => [this.resolveAny(body, sheets, r), r.name] as [any, string]);
    const sew = new oc.BRepBuilderAPI_Sewing(1e-6, true, true, true, false);
    for (const [x] of src) sew.Add(x);
    sew.Perform(new oc.Message_ProgressRange_1());
    const joined = sew.SewedShape();
    const mid = src.map(([x, n]) => [sew.IsModified(x) ? sew.Modified(x) : x, n] as [any, string]);
    const d = f.distance.v * (f.flip ? -1 : 1);
    let mk: any;
    if (Math.abs(d) < 1e-9) mk = new oc.BRepBuilderAPI_Copy_2(joined, true, false);
    else {
      mk = new oc.BRepOffsetAPI_MakeOffsetShape();
      try { mk.PerformBySimple(joined, d); } catch { /* reported below */ }
    }
    if (!mk.IsDone()) throw new FeatureError("E-SRF-OFFSET", "The faces could not be offset: try a smaller distance.");
    const res = mk.Shape();
    const map: [any, string][] = [];
    for (const [x, n] of mid) for (const m of this.list(mk.Modified(x))) map.push([m, n]);
    // The simple offset keeps no history but builds the faces in the input's order.
    const inF = this.sub(joined, "FACE"), outF = this.sub(res, "FACE");
    if (!map.length && inF.length === outF.length) inF.forEach((x, i) => { const n = mid.find(([g]) => g.IsSame(x))?.[1]; if (n) map.push([outF[i], n]); });
    const parts = this.sheetParts(res, (x, k) => { const p = map.find(([g]) => g.IsSame(x)); return p ? `${f.id}:off:${p[1]}` : `${f.id}:new:${k}`; });
    if (!parts.length) throw new FeatureError("E-SRF-OFFSET", "The faces could not be offset: try a smaller distance.");
    return this.sheetsOf([...this.sheetList(sheets), ...parts]);
  }

  /** Knit: sews surface bodies into one; with `solid`, a closed result becomes a new solid body. */
  private knit(f: KnitFeature, body: Named | null, sheets: Named | null): { body: Named | null; sheets: Named | null } {
    const oc = this.oc;
    const list = this.sheetList(sheets);
    const idx = [...new Set(f.surfaces.map(r => this.sheetIndex(list, sheets, r)))];
    if (idx.length < (f.solid ? 1 : 2)) throw new FeatureError("E-KNIT-PICK", "Pick two or more surface bodies.");
    const tol = f.tol.v;
    if (!(tol > 0)) throw new FeatureError("E-FT-ZERO", "The tolerance must be more than 0.");
    const sew = new oc.BRepBuilderAPI_Sewing(tol, true, true, true, false);
    for (const i of idx) sew.Add(list[i].shape);
    sew.Perform(new oc.Message_ProgressRange_1());
    const res = sew.SewedShape();
    const map: [any, string][] = idx.flatMap(i => list[i].faces.map((x, j) => [sew.IsModified(x) ? sew.Modified(x) : x, list[i].names[j]] as [any, string]));
    const nameOf = (x: any, k: number) => map.find(([g]) => g.IsSame(x))?.[1] ?? `${f.id}:new:${k}`;
    const rest = list.filter((_, i) => !idx.includes(i));
    if (!f.solid) {
      const parts = this.sheetParts(res, nameOf);
      if (parts.length >= idx.length) throw new FeatureError("E-KNIT-GAP", "The surfaces do not meet: no edges were joined. Try a larger tolerance.");
      return { body, sheets: this.sheetsOf([...rest, ...parts]) };
    }
    const shells = this.sheetParts(res, nameOf);
    const solids: Named[] = [];
    for (const sh of shells) {
      if (sh.shape.ShapeType() !== oc.TopAbs_ShapeEnum.TopAbs_SHELL || !oc.BRep_Tool.IsClosed_1(sh.shape)) throw new FeatureError("E-KNIT-OPEN", "The knitted surfaces do not close a volume, so no solid can be made. Try a larger tolerance.");
      let solid = new oc.ShapeFix_Solid_1().SolidFromShell(oc.TopoDS.Shell_1(sh.shape));
      if (this.volume(solid) < 0) solid = solid.Reversed();
      const faces = this.sub(solid, "FACE");
      solids.push({ shape: solid, faces, names: faces.map((x, k) => { const j = sh.faces.findIndex(g => g.IsSame(x)); return j >= 0 ? sh.names[j] : `${f.id}:new:${k}`; }) });
    }
    return { body: body ? this.compoundOf([...this.bodyList(body), ...solids]) : this.compoundOf(solids), sheets: this.sheetsOf(rest) };
  }

  /** Thicken: a surface body grown into a solid to one side, the other or both; merged with the solids unless `merge` is false. */
  private thicken(f: ThickenFeature, body: Named | null, sheets: Named | null): { body: Named | null; sheets: Named | null } {
    const oc = this.oc;
    if (!f.surface) throw new FeatureError("E-THK-PICK", "Pick the surface to thicken.");
    const list = this.sheetList(sheets);
    const i = this.sheetIndex(list, sheets, f.surface);
    const t = f.thickness.v;
    if (!(t > 1e-6)) throw new FeatureError("E-FT-ZERO", "The thickness must be more than 0.");
    let src = list[i];
    if (f.side === "both") {
      const off = new oc.BRepOffsetAPI_MakeOffsetShape();
      try { off.PerformBySimple(src.shape, -t / 2); } catch { /* reported below */ }
      if (!off.IsDone()) throw new FeatureError("E-THK-FAIL", "The surface could not be thickened: try a smaller thickness.");
      const shape = off.Shape(), faces = this.sub(shape, "FACE");
      const map = src.faces.flatMap((x, j) => this.list(off.Modified(x)).map(m => [m, src.names[j]] as [any, string]));
      if (!map.length && faces.length === src.faces.length) faces.forEach((x, k) => map.push([x, src.names[k]]));
      src = { shape, faces, names: faces.map((x, k) => map.find(([g]) => g.IsSame(x))?.[1] ?? `${f.id}:mid:${k}`) };
    }
    const mk = new oc.BRepOffsetAPI_MakeThickSolid();
    try { mk.MakeThickSolidBySimple(src.shape, f.side === "other" ? -t : t); } catch { /* reported below */ }
    if (!mk.IsDone()) throw new FeatureError("E-THK-FAIL", "The surface could not be thickened: try a smaller thickness.");
    let shape = mk.Shape();
    if (this.volume(shape) < 0) shape = shape.Reversed();
    if (this.solids(shape) < 1 || Math.abs(this.volume(shape)) < 1e-9) throw new FeatureError("E-THK-FAIL", "The surface could not be thickened: try a smaller thickness.");
    const faces = this.sub(shape, "FACE");
    const names: (string | null)[] = faces.map(() => null);
    src.faces.forEach((x, j) => {
      const k = faces.findIndex(g => g.IsSame(x));
      if (k >= 0) names[k] = src.names[j];
      for (const m of [...this.list(mk.Modified(x)), ...this.list(mk.Generated(x))]) {
        const q = faces.findIndex(g => g.IsSame(m));
        if (q >= 0 && !names[q]) names[q] = k >= 0 ? `${f.id}:off:${src.names[j]}` : src.names[j];
      }
    });
    let n = 0;
    const solid: Named = { shape, faces, names: names.map(x => x ?? `${f.id}:new:${n++}`) };
    const rest = this.sheetsOf(list.filter((_, j) => j !== i));
    if (!body) return { body: solid, sheets: rest };
    return { body: f.merge === false ? this.compoundOf([...this.bodyList(body), solid]) : this.bool("fuse", body, solid, f.id), sheets: rest };
  }

  /**
   * The axis of a revolve: a line of its own sketch (`ax`, left out of the profile when it has to be), else
   * `axisRef` (a line of another sketch, a straight edge, a reference or standard axis).
   */
  private revolveAxis(f: { axis: string; axisRef?: LineRef }, sk: SketchFeature, frame: Frame, body: Named | null, frames: Record<string, Frame>): { A: V3; dirV: V3; ax?: SketchFeature["ents"][number] & { t: "line" } } {
    if (f.axisRef && !f.axis) {
      const l = this.lineOf(f.axisRef, body, frames, "the axis: a line of a sketch, a straight edge or an axis");
      return { A: l.o, dirV: l.d };
    }
    const ax = sk.ents.find(e => e.id === f.axis);
    if (!ax || ax.t !== "line") throw new FeatureError("E-FT-AXIS", "Pick a line of the sketch as the axis.");
    const pa = sk.ents.find(e => e.id === ax.a), pb = sk.ents.find(e => e.id === ax.b);
    if (!pa || pa.t !== "point" || !pb || pb.t !== "point") throw new FeatureError("E-FT-AXIS", "The axis line is broken.");
    const A = this.w(frame, [pa.x, pa.y]), B = this.w(frame, [pb.x, pb.y]);
    const dirV = sub3(B, A);
    if (Math.hypot(...dirV) < 1e-9) throw new FeatureError("E-FT-AXIS", "The axis line has no length.");
    return { A, dirV, ax };
  }

  /**
   * A revolve's axis may run through the profile (Andrey 2026-12-03: the axis is construction, as in other CAD
   * apps): the profile is cut along the axis line and each side is turned on its own, so the result is the
   * solid the whole profile sweeps. OCCT fails (or makes a solid through itself) on a face the axis crosses.
   * Only an axis in the sketch plane is looked at; a profile that only touches it is left whole. `edgeEnt`
   * gains the pieces of the cut edges, so the side faces keep their curves' names.
   */
  private axisSplit(face: any, A: V3, d: V3, n: V3, edgeEnt: [any, string][]): any[] {
    const oc = this.oc;
    const u = unit(d);
    if (Math.abs(dot(u, n)) > 1e-6) return [face];
    const w = cross(u, n);
    let lo = 0, hi = 0, size = 0, off = 0;
    for (const e of this.sub(face, "EDGE")) {
      const ad = new oc.BRepAdaptor_Curve_2(e);
      const pts = this.curvePts(ad, ad.FirstParameter(), ad.LastParameter());
      ad.delete();
      for (let i = 0; i < pts.length; i += 3) {
        const v = sub3([pts[i], pts[i + 1], pts[i + 2]], A), s = dot(v, w);
        lo = Math.min(lo, s); hi = Math.max(hi, s); size = Math.max(size, Math.hypot(...v)); off = Math.max(off, Math.abs(dot(v, n)));
      }
    }
    const tol = 1e-6 * Math.max(1, size);
    if (off > tol || !(lo < -tol && hi > tol)) return [face];
    // The half-plane on the +w side of the axis, as a big rectangle in the sketch plane.
    const L = 4 * size + 10;
    const at = (a: number, b: number) => this.P(add(A, add(mul(u, a), mul(w, b))));
    const poly = new oc.BRepBuilderAPI_MakePolygon_1();
    for (const [a, b] of [[-L, 0], [L, 0], [L, L], [-L, L]]) poly.Add_1(at(a, b));
    poly.Close();
    const half = new oc.BRepBuilderAPI_MakeFace_15(poly.Wire(), true).Face();
    const out: any[] = [];
    const pieces = (mk: any) => {
      mk.Build(new oc.Message_ProgressRange_1());
      if (!mk.IsDone() || mk.HasErrors()) throw new FeatureError("E-FT-FAIL", "The revolve failed. Is the profile crossing the axis?");
      for (const g of this.sub(mk.Shape(), "FACE")) out.push(oc.TopoDS.Face_1(g));
      for (const [e, ent] of [...edgeEnt]) for (const p of this.list(mk.Modified(e))) edgeEnt.push([oc.TopoDS.Edge_1(p), ent]);
    };
    pieces(new oc.BRepAlgoAPI_Common_3(face, half, new oc.Message_ProgressRange_1()));
    pieces(new oc.BRepAlgoAPI_Cut_3(face, half, new oc.Message_ProgressRange_1()));
    return out.length ? out : [face];
  }

  /** A curve cut where it crosses a revolve's axis (the axis is construction), so each piece turns on its own. */
  private edgeAtAxis(edge: any, A: V3, d: V3): any[] {
    const oc = this.oc;
    const box = new oc.Bnd_Box_1();
    oc.BRepBndLib.Add(edge, box, false);
    const lo = box.CornerMin(), hi = box.CornerMax();
    const L = 4 * (Math.hypot(hi.X() - lo.X(), hi.Y() - lo.Y(), hi.Z() - lo.Z()) + Math.hypot(...sub3([lo.X(), lo.Y(), lo.Z()], A))) + 10;
    const u = unit(d);
    const tool = new oc.BRepBuilderAPI_MakeEdge_3(this.P(add(A, mul(u, -L))), this.P(add(A, mul(u, L)))).Edge();
    const sp = new oc.BRepAlgoAPI_Splitter_1();
    const args = new oc.TopTools_ListOfShape_1(), tools = new oc.TopTools_ListOfShape_1();
    args.Append_1(edge);
    tools.Append_1(tool);
    sp.SetArguments(args);
    sp.SetTools(tools);
    sp.Build(new oc.Message_ProgressRange_1());
    if (!sp.IsDone() || sp.HasErrors()) return [edge];
    const out = this.sub(sp.Shape(), "EDGE").map((x: any) => oc.TopoDS.Edge_1(x));
    return out.length ? out : [edge];
  }

  /** Revolved surface: each sketch curve but the axis turned about it; touching sheets are sewn into one surface body. */
  private revSurf(f: RevolveSurfFeature, doc: PartDoc, body: Named | null, sheets: Named | null, frames: Record<string, Frame>): Named | null {
    const oc = this.oc;
    const { sk, frame } = this.sketchOf(f.sketch, doc, body, frames, "a sketch");
    const { A, dirV, ax } = this.revolveAxis(f, sk, frame, body, frames);
    const angle = Math.min(f.angle.v, 2 * Math.PI);
    if (!(angle > 1e-9)) throw new FeatureError("E-FT-ZERO", "The angle must be more than 0.");
    const segs = sketchCurves(sk).filter(sg => !ax || sg.ent !== ax.id);
    if (!segs.length) throw new FeatureError("E-SRF-EMPTY", "The sketch has no curves.");
    const axis = new oc.gp_Ax1_2(this.P(A), this.D(mul(dirV, f.flip ? -1 : 1)));
    const sew = new oc.BRepBuilderAPI_Sewing(1e-6, true, true, true, false);
    const pieces: [any, string][] = [];
    for (const sg of segs) for (const e of this.edgeAtAxis(this.segEdge(sg, frame), A, dirV)) {
      const mk = new oc.BRepPrimAPI_MakeRevol_1(e, axis, angle, false);
      mk.Build(new oc.Message_ProgressRange_1());
      if (!mk.IsDone()) throw new FeatureError("E-FT-FAIL", "The revolve failed. Is the profile crossing the axis?");
      const sh = mk.Shape();
      for (const x of this.sub(sh, "FACE")) pieces.push([x, sg.ent]);
      sew.Add(sh);
    }
    sew.Perform(new oc.Message_ProgressRange_1());
    const after = pieces.map(([x, ent]) => [sew.IsModified(x) ? sew.Modified(x) : x, ent] as [any, string]);
    const parts = this.sheetParts(sew.SewedShape(), (x, k) => { const p = after.find(([g]) => g.IsSame(x)); return p ? `${f.id}:side:${p[1]}` : `${f.id}:new:${k}`; });
    return this.sheetsOf([...this.sheetList(sheets), ...parts]);
  }

  /** Lofted surface: ThruSections without caps through each profile's chain of curves. */
  private loftSurf(f: LoftSurfFeature, doc: PartDoc, body: Named | null, sheets: Named | null, frames: Record<string, Frame>): Named | null {
    const oc = this.oc;
    if (f.profiles.length < 2) throw new FeatureError("E-LOFT-PROFILES", "Pick two or more profile sketches.");
    const mk = new oc.BRepOffsetAPI_ThruSections(false, !!f.ruled, 1e-6);
    let firstEdges: [any, string][] = [];
    let closed: boolean | null = null;
    f.profiles.forEach((id, k) => {
      const { sk, frame } = this.sketchOf(id, doc, body, frames, "the profile sketches");
      const path = sketchPath(sk);
      if (path.error) throw new FeatureError("E-LOFT-PROFILE", "Each surface loft profile must be one chain of curves.");
      if (closed != null && closed !== path.closed) throw new FeatureError("E-LOFT-MIX", "The profiles must be all open or all closed.");
      closed = path.closed;
      const w = new oc.BRepBuilderAPI_MakeWire_1();
      const edges = path.segs.map(sg => [this.segEdge(sg, frame), sg.ent] as [any, string]);
      for (const [e] of edges) w.Add_1(e);
      if (!w.IsDone()) throw new FeatureError("E-LOFT-PROFILE", "Each surface loft profile must be one chain of curves.");
      if (k === 0) firstEdges = edges;
      mk.AddWire(w.Wire());
    });
    mk.CheckCompatibility(true);
    try { mk.Build(new oc.Message_ProgressRange_1()); } catch { /* reported below */ }
    if (!mk.IsDone()) throw new FeatureError("E-LOFT-FAIL", "The loft failed. Do the profiles twist, or cross each other?");
    const shape = mk.Shape();
    const named: [any, string][] = [];
    for (const [e, ent] of firstEdges) {
      let g: any = null;
      try { g = mk.GeneratedFace(e); } catch { g = null; }
      if (g && !g.IsNull()) named.push([g, ent]);
    }
    const parts = this.sheetParts(shape, (x, k) => { const p = named.find(([g]) => g.IsSame(x)); return p ? `${f.id}:side:${p[1]}` : `${f.id}:new:${k}`; });
    return this.sheetsOf([...this.sheetList(sheets), ...parts]);
  }

  /** Swept surface (FR-FT-100): the profile sketch's chain of curves moved along the path, no caps. */
  private sweepSurf(f: SweepSurfFeature, doc: PartDoc, body: Named | null, sheets: Named | null, frames: Record<string, Frame>): Named | null {
    const oc = this.oc;
    const spine = this.pathWire(f.path, doc, body, frames);
    const { sk, frame } = this.sketchOf(f.profile, doc, body, frames, "a profile sketch");
    const p = sketchPath(sk);
    if (p.error) throw new FeatureError("E-SWS-PROFILE", "The profile must be one chain of curves, open or closed.");
    const mw = new oc.BRepBuilderAPI_MakeWire_1();
    const edgeEnt: [any, string][] = [];
    for (const sg of p.segs) { const e = this.segEdge(sg, frame); mw.Add_1(e); edgeEnt.push([e, sg.ent]); }
    if (!mw.IsDone()) throw new FeatureError("E-SWS-PROFILE", "The profile must be one chain of curves, open or closed.");
    const mk = new oc.BRepOffsetAPI_MakePipeShell(spine);
    if (f.orient === "normal") {
      const ad = new oc.BRepAdaptor_CompCurve_2(spine, false);
      const p0 = new oc.gp_Pnt_1(), v0 = new oc.gp_Vec_1();
      ad.D1(ad.FirstParameter(), p0, v0);
      mk.SetMode_2(new oc.gp_Ax2_3(p0, this.D(unit(this.xyz(v0)))));
    } else mk.SetMode_1(!!f.path && "helix" in f.path);
    mk.SetTransitionMode(oc.BRepBuilderAPI_TransitionMode.BRepBuilderAPI_RightCorner);
    // The wire's edges are copies: match them back to the sketch curves by position for the names.
    const wire = mw.Wire();
    const wedges = this.sub(wire, "EDGE");
    const named: [any, string][] = wedges.map(e => { const m = this.edgeMid(e); let best = edgeEnt[0][1], bd = Infinity; for (const [g, ent] of edgeEnt) { const d = d3(this.edgeMid(g), m); if (d < bd) { bd = d; best = ent; } } return [e, best] as [any, string]; });
    mk.Add_1(wire, false, false);
    try { mk.Build(new oc.Message_ProgressRange_1()); } catch { /* reported below */ }
    if (!mk.IsDone()) throw new FeatureError("E-SWP-FAIL", "The sweep failed. Is the profile too big for the path's bends, or far from the path?");
    const shape = mk.Shape();
    const gen: [any, string][] = [];
    for (const [e, ent] of named) for (const g of this.list(mk.Generated(e))) gen.push([g, ent]);
    const parts = this.sheetParts(shape, (x, k) => { const q = gen.find(([g]) => g.IsSame(x)); return q ? `${f.id}:side:${q[1]}` : `${f.id}:new:${k}`; });
    return this.sheetsOf([...this.sheetList(sheets), ...parts]);
  }

  /**
   * Trim surface: the surface body split by a plane or a surface into the part on the tool's normal side
   * (common with a long slab: the tool pushed far along its normal) and the rest (cut); the side holding
   * the `keep` faces' hints stays, else the larger one.
   */
  private trimSurf(f: TrimSurfFeature, body: Named | null, sheets: Named | null, frames: Record<string, Frame>): Named | null {
    const oc = this.oc;
    if (!f.surface) throw new FeatureError("E-TRIM-PICK", "Pick the surface to trim.");
    if (!f.tool) throw new FeatureError("E-TRIM-TOOL", "Pick a plane or a surface to trim with.");
    const list = this.sheetList(sheets);
    const i = this.sheetIndex(list, sheets, f.surface);
    const target = list[i];
    const big = this.size(target.shape) * 4 + (body ? this.size(body.shape) : 0) + 100;
    let toolFace: any, n: V3;
    if ("plane" in f.tool) {
      const fr = this.planeFrame(f.tool.plane, body, frames);
      toolFace = new oc.BRepBuilderAPI_MakeFace_9(new oc.gp_Pln_2(new oc.gp_Ax3_3(this.P(fr.o), this.D(fr.n), this.D(fr.x))), -big, big, -big, big).Face();
      n = fr.n;
    } else {
      const ti = this.sheetIndex(list, sheets, f.tool.surface);
      if (ti === i) throw new FeatureError("E-TRIM-SELF", "A surface cannot trim itself.");
      toolFace = list[ti].shape;
      const pl = this.facePlane(list[ti].faces[0]);
      n = pl ? pl.n : this.faceNormalAt(list[ti].faces[0]);
    }
    const slab = new oc.BRepPrimAPI_MakePrism_1(toolFace, this.V(mul(n, big)), false, true).Shape();
    const pr = () => new oc.Message_ProgressRange_1();
    const inMk = new oc.BRepAlgoAPI_Common_3(target.shape, slab, pr());
    const outMk = new oc.BRepAlgoAPI_Cut_3(target.shape, slab, pr());
    if (!inMk.IsDone() || !outMk.IsDone()) throw new FeatureError("E-TRIM-FAIL", "The surface could not be trimmed.");
    const sides = [this.carry(inMk, [target], inMk.Shape(), f.id), this.carry(outMk, [target], outMk.Shape(), f.id)];
    const area = (x: Named) => x.faces.reduce((a, g) => { const p = new oc.GProp_GProps_1(); oc.BRepGProp.SurfaceProperties_1(g, p, false, false); return a + p.Mass(); }, 0);
    const areas = sides.map(area);
    if (areas.some(a => a < 1e-9)) throw new FeatureError("E-TRIM-MISS", "The tool does not cross the surface.");
    let keep = areas[0] >= areas[1] ? 0 : 1;
    const hints = f.keep.map(r => r.hint).filter((h): h is V3 => !!h);
    if (hints.length) {
      const dist = (x: Named) => Math.min(...hints.map(h => Math.min(...x.faces.map(g => d3(this.centroid(g), h)))));
      keep = dist(sides[0]) <= dist(sides[1]) ? 0 : 1;
    }
    const parts = this.sheetParts(sides[keep].shape, (x, k) => { const j = sides[keep].faces.findIndex(g => g.IsSame(x)); return j >= 0 ? sides[keep].names[j] : `${f.id}:new:${k}`; });
    return this.sheetsOf([...list.slice(0, i), ...parts, ...list.slice(i + 1)]);
  }

  /** Filled surface: an n-sided patch (BRepOffsetAPI_MakeFilling) bounded by an open loop of a surface body. */
  private fillSurf(f: FillSurfFeature, sheets: Named | null): Named | null {
    const oc = this.oc;
    if (!f.surface) throw new FeatureError("E-FILL-PICK", "Pick the surface whose opening to fill.");
    const list = this.sheetList(sheets);
    const i = this.sheetIndex(list, sheets, f.surface);
    const src = list[i];
    let loops = this.subWires(new oc.ShapeAnalysis_FreeBounds_3(src.shape, false, false, false).GetClosedWires());
    if (!loops.length) throw new FeatureError("E-FILL-NONE", "The surface has no closed opening to fill.");
    if (f.at) {
      const at = f.at;
      const dist = (w: any) => Math.min(...this.sub(w, "EDGE").map(e => d3(this.edgeMid(e), at)));
      loops = [loops.reduce((a, b) => (dist(b) < dist(a) ? b : a))];
    }
    const patches: Named[] = [];
    loops.forEach((w, k) => {
      const mk = new oc.BRepOffsetAPI_MakeFilling(3, 15, 2, false, 1e-5, 1e-4, 1e-2, 0.1, 8, 9);
      for (const e of this.sub(w, "EDGE")) mk.Add_1(e, oc.GeomAbs_Shape.GeomAbs_C0, true);
      try { mk.Build(new oc.Message_ProgressRange_1()); } catch { /* reported below */ }
      if (!mk.IsDone()) throw new FeatureError("E-FILL-FAIL", "The opening could not be filled.");
      const faces = this.sub(mk.Shape(), "FACE");
      patches.push({ shape: mk.Shape(), faces, names: faces.map((_, q) => `${f.id}:fill:${k}${q ? `:${q}` : ""}`) });
    });
    const rest = list.filter((_, j) => j !== i);
    if (f.merge === false) return this.sheetsOf([...list, ...patches]);
    const sew = new oc.BRepBuilderAPI_Sewing(1e-4, true, true, true, false);
    sew.Add(src.shape);
    for (const p of patches) sew.Add(p.shape);
    sew.Perform(new oc.Message_ProgressRange_1());
    // Sewing may rebuild faces without reporting them as modified, so fall back to the nearest centroid.
    const map: [any, string, V3][] = [src, ...patches].flatMap(n => n.faces.map((x, j) => [sew.IsModified(x) ? sew.Modified(x) : x, n.names[j], this.centroid(x)] as [any, string, V3]));
    const nameOf = (x: any, q: number) => {
      const hit = map.find(([g]) => g.IsSame(x));
      if (hit) return hit[1];
      const c = this.centroid(x);
      let best: [any, string, V3] | null = null;
      for (const e of map) if (!best || d3(e[2], c) < d3(best[2], c)) best = e;
      return best && d3(best[2], c) < 1e-3 * (1 + this.size(x)) ? best[1] : `${f.id}:new:${q}`;
    };
    return this.sheetsOf([...rest, ...this.sheetParts(sew.SewedShape(), nameOf)]);
  }

  /** Extend surface: a one-face surface body's face grown past every side (BRepLib::ExtendFace); it keeps its name. */
  private extendSurf(f: ExtendSurfFeature, sheets: Named | null): Named | null {
    const oc = this.oc;
    if (!f.surface) throw new FeatureError("E-EXT-PICK", "Pick the surface to extend.");
    const list = this.sheetList(sheets);
    const i = this.sheetIndex(list, sheets, f.surface);
    if (list[i].faces.length !== 1) throw new FeatureError("E-EXT-ONE", "Extend works on surface bodies of one face.");
    const d = f.distance.v;
    if (!(d > 1e-6)) throw new FeatureError("E-FT-ZERO", "The distance must be more than 0.");
    const out = new oc.TopoDS_Face();
    try { oc.BRepLib.ExtendFace(list[i].faces[0], d, true, true, true, true, out); } catch { /* reported below */ }
    if (out.IsNull()) throw new FeatureError("E-EXT-FAIL", "The surface could not be extended.");
    const part: Named = { shape: out, faces: [out], names: [list[i].names[0]] };
    return this.sheetsOf([...list.slice(0, i), part, ...list.slice(i + 1)]);
  }

  /** Untrim surface (FR-FT-100): the face rebuilt on its own surface, over its parameter box or inside its outer wire. */
  private untrimSurf(f: UntrimSurfFeature, sheets: Named | null): Named | null {
    const oc = this.oc;
    if (!f.surface) throw new FeatureError("E-UNT-PICK", "Pick the surface to untrim.");
    const list = this.sheetList(sheets);
    const i = this.sheetIndex(list, sheets, f.surface);
    if (list[i].faces.length !== 1) throw new FeatureError("E-UNT-ONE", "Untrim works on surface bodies of one face.");
    const face = list[i].faces[0];
    const surf = oc.BRep_Tool.Surface_2(face);
    let out: any = null;
    try {
      if (f.mode === "holes") {
        const outer = oc.BRepTools.OuterWire(face);
        if (this.subWires(face).length < 2) throw new FeatureError("E-UNT-NOHOLE", "The surface has no holes to fill.");
        const mk = new oc.BRepBuilderAPI_MakeFace_21(surf, outer, true);
        if (mk.IsDone()) out = mk.Face();
      } else {
        const ad = new oc.BRepAdaptor_Surface_2(face, true);
        const mk = new oc.BRepBuilderAPI_MakeFace_14(surf, ad.FirstUParameter(), ad.LastUParameter(), ad.FirstVParameter(), ad.LastVParameter(), 1e-6);
        if (mk.IsDone()) out = mk.Face();
      }
    } catch (e) { if (e instanceof FeatureError) throw e; out = null; }
    if (!out || out.IsNull()) throw new FeatureError("E-UNT-FAIL", "The surface could not be untrimmed.");
    if (face.Orientation_1() === oc.TopAbs_Orientation.TopAbs_REVERSED) out = out.Reversed();
    const fix = new oc.ShapeFix_Face_2(out);
    fix.Perform();
    out = oc.TopoDS.Face_1(fix.Face());
    const part: Named = { shape: out, faces: [out], names: [list[i].names[0]] };
    return this.sheetsOf([...list.slice(0, i), part, ...list.slice(i + 1)]);
  }

  /** A point inside a solid: its centroid when that is inside, else a point just behind its largest face. */
  private insidePoint(solid: any): V3 {
    const oc = this.oc;
    const inside = (p: V3) => {
      const cl = new oc.BRepClass3d_SolidClassifier_3(solid, this.P(p), 1e-7);
      return cl.State() === oc.TopAbs_State.TopAbs_IN;
    };
    const props = new oc.GProp_GProps_1();
    oc.BRepGProp.VolumeProperties_1(solid, props, false, false, false);
    const c = this.xyz(props.CentreOfMass());
    if (inside(c)) return c;
    const faces = this.sub(solid, "FACE").map(x => ({ x, a: (() => { const p = new oc.GProp_GProps_1(); oc.BRepGProp.SurfaceProperties_1(x, p, false, false); return p.Mass(); })() })).sort((a, b) => b.a - a.a);
    const eps = Math.max(1e-4, this.size(solid) * 1e-4);
    for (const { x } of faces) {
      const p = this.centroid(x), n = this.faceNormalAt(x);
      for (const s of [-eps, eps, -10 * eps, 10 * eps]) { const q = add(p, mul(n, s)); if (inside(q)) return q; }
    }
    return c;
  }

  /**
   * Intersect (FR-BODY-007): BOPAlgo_MakerVolume builds every closed region the picked solids and
   * surfaces bound; the regions without an excluded point are kept (fused unless `merge === false`)
   * and replace the picked solids. Faces keep the names of the faces they came from.
   */
  private intersect(f: IntersectFeature, body: Named | null, sheets: Named | null): { body: Named | null; sheets: Named | null } {
    const oc = this.oc;
    const solids = body ? this.bodyList(body) : [], sl = this.sheetList(sheets);
    let si: number[], ti: number[];
    if (!f.bodies.length) { si = solids.map((_, i) => i); ti = sl.map((_, i) => i); }
    else {
      const onSheet = (r: FaceRef) => !!sheets && sheets.names.includes(r.name);
      ti = [...new Set(f.bodies.filter(onSheet).map(r => this.sheetIndex(sl, sheets, r)))];
      si = body ? this.pickedBodies(solids, body, f.bodies.filter(r => !onSheet(r))) : [];
    }
    if (si.length + ti.length < 1 || (si.length + ti.length < 2 && !ti.length)) throw new FeatureError("E-INT-PICK", "Pick the solids and surfaces that bound the regions (at least two, or surfaces alone).");
    const inputs = [...si.map(i => solids[i]), ...ti.map(i => sl[i])];
    const mk = new oc.BOPAlgo_MakerVolume_1();
    const args = new oc.TopTools_ListOfShape_1();
    for (const n of inputs) args.Append_1(n.shape);
    mk.SetArguments(args);
    mk.SetIntersect(true);
    mk.Perform(new oc.Message_ProgressRange_1());
    if (mk.HasErrors()) throw new FeatureError("E-INT-FAIL", "The bodies could not be intersected.");
    const res = this.carry(mk, inputs, mk.Shape(), f.id);
    const regions = this.bodyList(res).filter(r => Math.abs(this.volume(r.shape)) > 1e-9);
    if (!regions.length) throw new FeatureError("E-INT-NONE", "The bodies and surfaces enclose no region.");
    const info: IntersectRegion[] = regions.map(r => ({ c: this.insidePoint(r.shape), v: Math.abs(this.volume(r.shape)), out: false }));
    const contains = (r: Named, p: V3) => stateAt(oc, r.shape, p, 1e-7) === "in";
    regions.forEach((r, k) => { const ex = f.exclude.map((p, i) => contains(r, p) ? i : -1).filter(i => i >= 0); info[k].out = ex.length > 0; if (ex.length) info[k].ex = ex; });
    this.regions.set(f.id, info);
    const kept = regions.filter((_, k) => !info[k].out);
    if (!kept.length) throw new FeatureError("E-INT-ALL", "Every region is excluded: keep at least one.");
    let out = kept;
    if (f.merge !== false && kept.length > 1) {
      let m = kept[0];
      for (const r of kept.slice(1)) m = this.bool("fuse", m, r, f.id);
      out = this.bodyList(m);
    }
    const restSolids = solids.filter((_, i) => !si.includes(i));
    const restSheets = sl.filter((_, i) => !ti.includes(i) || !f.consume);
    return { body: this.compoundOf([...restSolids, ...out]), sheets: this.sheetsOf(restSheets) };
  }

  /** The normal of a face at the middle of its parameter range (orientation-corrected). */
  private faceNormalAt(face: any): V3 {
    const oc = this.oc;
    const ad = new oc.BRepAdaptor_Surface_2(face, true);
    const u = (ad.FirstUParameter() + ad.LastUParameter()) / 2, v = (ad.FirstVParameter() + ad.LastVParameter()) / 2;
    const p = new oc.gp_Pnt_1(), d1u = new oc.gp_Vec_1(), d1v = new oc.gp_Vec_1();
    ad.D1(u, v, p, d1u, d1v);
    let n = unit(cross(this.xyz(d1u), this.xyz(d1v)));
    if (face.Orientation_1() === oc.TopAbs_Orientation.TopAbs_REVERSED) n = mul(n, -1);
    return n;
  }

  /** Delete face, "delete": the faces leave their solid, and what is left of it becomes a surface body. */
  private deleteToSurface(f: { id: string; faces: FaceRef[] }, prev: Named, sheets: Named | null): { body: Named | null; sheets: Named | null } {
    const oc = this.oc;
    const list = this.bodyList(prev);
    const gone = f.faces.map(r => this.resolveFace(prev, r));
    const idx = [...new Set(gone.map(g => list.findIndex(b => b.faces.some(x => x.IsSame(g)))))];
    if (idx.some(k => k < 0)) throw new FeatureError("E-TN-LOST", "Reference lost: a face to delete");
    const parts: Named[] = [];
    for (const k of idx) {
      const b = list[k];
      const sew = new oc.BRepBuilderAPI_Sewing(1e-6, true, true, true, false);
      const kept = b.faces.map((x, j) => [x, b.names[j]] as [any, string]).filter(([x]) => !gone.some(g => g.IsSame(x)));
      if (!kept.length) continue;
      for (const [x] of kept) sew.Add(x);
      sew.Perform(new oc.Message_ProgressRange_1());
      const map = kept.map(([x, nm]) => [sew.IsModified(x) ? sew.Modified(x) : x, nm] as [any, string]);
      parts.push(...this.sheetParts(sew.SewedShape(), (x, q) => map.find(([g]) => g.IsSame(x))?.[1] ?? `${f.id}:new:${q}`));
    }
    const rest = list.filter((_, k) => !idx.includes(k));
    return { body: rest.length ? this.compoundOf(rest) : null, sheets: this.sheetsOf([...this.sheetList(sheets), ...parts]) };
  }

  /**
   * Replace face (FR-FT-101): each picked flat face is pushed far out as a prism (its far end `fid:cap`),
   * the extended body is split by the surface, and the pieces that reach a cap go. What is left meets the
   * surface; the new faces take the first picked face's name and the prism sides merge into their neighbours.
   */
  private replaceFaces(f: ReplaceFaceFeature, prev: Named | null, sheets: Named | null): Named {
    const oc = this.oc;
    if (!prev) throw new FeatureError("E-FT-NOBODY", "There is no body yet.");
    if (!f.faces.length) throw new FeatureError("E-RPF-FACES", "Click the faces to replace.");
    if (!f.surface) throw new FeatureError("E-RPF-SURF", "Pick the replacement surface.");
    const list = this.sheetList(sheets);
    const sheet = list[this.sheetIndex(list, sheets, f.surface)];
    const big = this.size(prev.shape) * 2 + this.size(sheet.shape) + 100;
    const targets = f.faces.map(r => this.resolveFace(prev, r));
    let ext = prev, k = 0;
    for (const face of targets) {
      const pl = this.facePlane(face);
      if (!pl) throw new FeatureError("E-RPF-FLAT", "Replace face works on flat faces.");
      const mk = new oc.BRepPrimAPI_MakePrism_1(face, this.V(mul(pl.n, big)), false, true);
      if (!mk.IsDone()) throw new FeatureError("E-RPF-FAIL", "The faces could not be replaced.");
      let tool = mk.Shape();
      if (this.volume(tool) < 0) tool = tool.Reversed();
      const top = mk.LastShape(), faces = this.sub(tool, "FACE");
      ext = this.bool("fuse", ext, { shape: tool, faces, names: faces.map(x => (x.IsSame(top) ? `${f.id}:cap` : `${f.id}:side:${k++}`)) }, f.id);
    }
    const sp = new oc.BRepAlgoAPI_Splitter_1();
    const args = new oc.TopTools_ListOfShape_1(), tools = new oc.TopTools_ListOfShape_1();
    args.Append_1(ext.shape);
    tools.Append_1(sheet.shape);
    sp.SetArguments(args);
    sp.SetTools(tools);
    sp.Build(new oc.Message_ProgressRange_1());
    if (!sp.IsDone() || sp.HasErrors()) throw new FeatureError("E-RPF-FAIL", "The faces could not be replaced.");
    const named: Named = { shape: sheet.shape, faces: sheet.faces, names: sheet.faces.map(() => f.faces[0].name) };
    const pieces = this.bodyList(this.carry(sp, [ext, named], sp.Shape(), f.id));
    const keep = pieces.filter(p => !p.names.includes(`${f.id}:cap`));
    if (keep.length === pieces.length || !keep.length) throw new FeatureError("E-RPF-MISS", "The surface must cross the faces' whole outline: make it bigger, or extend it.");
    return this.mergeSides(this.compoundOf(keep), f.id);
  }

  /** Joins neighbouring faces that carry the same name and lie on one surface (UnifySameDomain across those edges only). */
  private unifyAlike(b: Named): Named {
    const oc = this.oc;
    const edges = b.faces.map(x => this.sub(x, "EDGE"));
    const u = new oc.ShapeUpgrade_UnifySameDomain_2(b.shape, true, true, false);
    let any = false;
    for (const e of this.sub(b.shape, "EDGE")) {
      const by = b.faces.map((_x, i) => i).filter(i => edges[i].some((x: any) => x.IsSame(e)));
      if (by.length === 2 && b.names[by[0]] === b.names[by[1]]) any = true;
      else u.KeepShape(e);
    }
    if (!any) return b;
    try { u.Build(); } catch { return b; }
    const shape = u.Shape(), h = u.History_1().get();
    const faces = this.sub(shape, "FACE");
    const names: string[] = faces.map(() => "");
    b.faces.forEach((f, i) => {
      const mods = this.list(h.Modified(f));
      for (const m of mods.length ? mods : [f]) { const j = faces.findIndex(x => x.IsSame(m)); if (j >= 0 && !names[j]) names[j] = b.names[i]; }
    });
    return { shape, faces, names: names.map((n, i) => n || `${b.names[0]?.split(":")[0]}:new:${i}`) };
  }

  /** Edges between two faces of one name that the body before the feature did not have between two such faces. */
  private newSeams(b: Named, prev: Named): any[] {
    const seams = (x: Named) => {
      const twice = new Set(x.names.filter((n, i) => x.names.indexOf(n) !== i));
      const met = new Map<number, { e: any; f: number }[]>(), out: any[] = [];
      x.faces.forEach((f, i) => {
        if (!twice.has(x.names[i])) return;
        for (const e of this.sub(f, "EDGE")) {
          const h = e.HashCode(1 << 30), at = met.get(h) ?? [];
          if (at.some(q => q.f !== i && x.names[q.f] === x.names[i] && q.e.IsSame(e))) out.push(e);
          at.push({ e, f: i });
          met.set(h, at);
        }
      });
      return out;
    };
    const now = seams(b);
    if (!now.length) return now;
    const had = seams(prev);
    return had.length ? now.filter(e => { const m = this.edgeMid(e); return !had.some(o => this.pointEdgeDist(o, m) < 1e-5); }) : now;
  }

  /**
   * Face naming 4: the faces a merged boss or a cut `fid` leaves flush with the body's (a bar beside a frame, a pocket
   * floor level with a step) become one face, as in other CAD apps, keeping the body's older name. Nothing else is
   * touched; a result with another solid count or volume is not taken. Where the feature ran into the body, the Boolean
   * also splits the body's own faces along it: those seams go too, seams the body had before (split lines) stay.
   */
  private joinFlush(b: Named, fid: string, prev: Named): Named {
    if (!this.joinNaming) return b;
    const went: [string, string][] = [];
    const seams = this.newSeams(b, prev);
    // Seams noted before go in this trial too: with them left, a face next to several pieces of one side joins none.
    const out = this.mergeSides(b, fid, went, this.joinLater ? [...seams, ...this.notedSeams(b)] : seams);
    if (out === b || out.faces.length === b.faces.length) return b;
    if (this.solids(out.shape) !== this.solids(b.shape)) return b;
    const v0 = this.volume(b.shape), v1 = this.volume(out.shape);
    if (Math.abs(v1 - v0) > 1e-6 * Math.max(1, Math.abs(v0))) return b;
    if (this.joinLater) {
      const left = this.sub(out.shape, "EDGE");
      const own = b.faces.filter((_f, i) => b.names[i].startsWith(`${fid}:`)).flatMap(f => this.sub(f, "EDGE"));
      for (const e of [...own, ...seams]) {
        const m = this.edgeMid(e);
        if (!left.some(o => this.pointEdgeDist(o, m) < SEAM_NEAR) && !this.seamsLater.some(o => o.IsSame(e))) this.seamsLater.push(e);
      }
      return b;
    }
    this.joins.push(...went);
    return out;
  }

  /** The body's edges that lie on a noted seam (a later feature may have cut one shorter). */
  private notedSeams(b: Named): any[] {
    if (!this.seamsLater.length) return [];
    return this.sub(b.shape, "EDGE").filter(e => { const m = this.edgeMid(e); return this.seamsLater.some(o => this.pointEdgeDist(o, m) < SEAM_NEAR); });
  }

  /**
   * Joins the seams the older features left (`seamsLater`) in the body they made together. Those features were built
   * with the seams, so sketches on their edges, fillets and the rest are as they were; what follows sees one face.
   */
  private joinSeams(b: Named, order: string[]): Named {
    const seams = this.notedSeams(b);
    if (!seams.length) return b;
    const age = (n: string) => { const i = order.indexOf(this.ownerOf(n)); return i < 0 ? order.length : i; };
    const went: [string, string][] = [];
    const out = this.mergeSides(b, "", went, seams, age);
    if (out.faces.length === b.faces.length || this.solids(out.shape) !== this.solids(b.shape)) return b;
    const v0 = this.volume(b.shape), v1 = this.volume(out.shape);
    if (Math.abs(v1 - v0) > 1e-6 * Math.max(1, Math.abs(v0))) return b;
    this.joins.push(...went);
    const grown = new Set(went.flat()), met = new Map<number, { e: any; f: number }[]>();
    this.oldEdges = [];
    b.faces.forEach((f, i) => {
      for (const e of this.sub(f, "EDGE")) {
        const h = e.HashCode(1 << 30), at = met.get(h) ?? [], q = at.find(x => x.f !== i && x.e.IsSame(e));
        if (q && (grown.has(b.names[i]) || grown.has(b.names[q.f]))) {
          const { pts, away: _away, ...geo } = this.modelEdge(e);
          this.oldEdges.push({ faces: [b.names[q.f], b.names[i]], geo: { ...geo, ...(geo.type === "curve" ? { pts } : {}) } as CtxEdgeSeen["geo"] });
        }
        at.push({ e, f: i });
        met.set(h, at);
      }
    });
    return out;
  }

  /** The kind of surface a face lies on (`GeomAbs_SurfaceType`). */
  private surfaceKind(face: any): any {
    const ad = new this.oc.BRepAdaptor_Surface_2(face, true);
    try { return ad.GetType(); } finally { ad.delete(); }
  }
  /** Is the face a plane, cylinder, cone, sphere or torus? */
  private elementary(face: any): boolean {
    const T = this.oc.GeomAbs_SurfaceType;
    return [T.GeomAbs_Plane, T.GeomAbs_Cylinder, T.GeomAbs_Cone, T.GeomAbs_Sphere, T.GeomAbs_Torus].includes(this.surfaceKind(face));
  }

  /**
   * Merges the new side faces `fid:side:*` into the coplanar faces next to them (ShapeUpgrade_UnifySameDomain,
   * only across their edges, so split lines and other seams stay). A merged face keeps the older name.
   * With `age` (a name's feature place) and no `fid`, only `seams` are joined.
   */
  private mergeSides(b: Named, fid: string, went?: [string, string][], seams: any[] = [], age?: (name: string) => number): Named {
    const oc = this.oc;
    const own = (n: string) => !!fid && n.startsWith(`${fid}:`);
    const sideEdges = new oc.TopTools_IndexedMapOfShape_1();
    b.faces.forEach((x, i) => { if (own(b.names[i])) oc.TopExp.MapShapes_1(x, oc.TopAbs_ShapeEnum.TopAbs_EDGE, sideEdges); });
    for (const e of seams) sideEdges.Add(e);
    // The groove of a modelled thread (its swept faces, named `…:t<k>`) and the round face it runs through are flush
    // with nothing, and OCCT does not come back from joining the strips the groove leaves of that face: copies of a
    // threaded hole hung the rebuild.
    const groove = new oc.TopTools_IndexedMapOfShape_1(), across = new oc.TopTools_IndexedMapOfShape_1();
    const edgesInto = (x: any, map: any) => oc.TopExp.MapShapes_1(x, oc.TopAbs_ShapeEnum.TopAbs_EDGE, map);
    b.faces.forEach((x, i) => { if (/:t\d+$/.test(b.names[i]) && !this.elementary(x)) edgesInto(x, groove); });
    if (groove.Extent()) for (const x of b.faces) if (this.surfaceKind(x) !== oc.GeomAbs_SurfaceType.GeomAbs_Plane && this.sub(x, "EDGE").some(e => groove.Contains(e))) edgesInto(x, across);
    if (!sideEdges.Extent()) return b;
    const u = new oc.ShapeUpgrade_UnifySameDomain_2(b.shape, true, true, false);
    for (const e of this.sub(b.shape, "EDGE")) if (!sideEdges.Contains(e) || across.Contains(e)) u.KeepShape(e);
    try { u.Build(); } catch { return b; }
    const shape = u.Shape(), h = u.History_1().get();
    const faces = this.sub(shape, "FACE");
    const names: (string | null)[] = faces.map(() => null);
    const at: number[][] = b.faces.map(() => []);
    b.faces.forEach((f, i) => {
      const mods = this.list(h.Modified(f));
      for (const m of mods.length ? mods : [f]) {
        const j = faces.findIndex(x => x.IsSame(m));
        if (j >= 0) at[i].push(j);
        if (j >= 0 && (!names[j] || (own(names[j]!) && !own(b.names[i])) || (age && age(b.names[i]) < age(names[j]!)))) names[j] = b.names[i];
      }
    });
    let k = 0;
    if (went) at.forEach((js, i) => { for (const j of js) if (names[j] && (names[j] !== b.names[i] || at.some((o, k) => k !== i && o.includes(j)))) went.push([b.names[i], names[j]!]); });
    return { shape, faces, names: names.map(n => n ?? `${fid}:new:${k++}`) };
  }

  /**
   * Draft (FR-FT-061): BRepOffsetAPI_DraftAngle tapers each picked face about the neutral plane,
   * pulling along the plane's normal. Drafted faces keep their names.
   */
  private draft(f: DraftFeature, prev: Named | null, frames: Record<string, Frame>): Named {
    if (!prev) throw new FeatureError("E-FT-NOBODY", "There is no body yet.");
    const parting = f.kind === "parting";
    if (!f.plane) throw new FeatureError("E-DRAFT-PLANE", parting ? "Pick the direction of pull: a flat face or a plane." : "Pick the neutral plane: a flat face or a plane.");
    if (parting ? !f.parting?.length : !f.faces.length) throw new FeatureError("E-DRAFT-FACES", parting ? "Click the edges of the parting line." : "Click the faces to draft.");
    const a = f.angle.v;
    if (!(Math.abs(a) > 1e-6) || Math.abs(a) >= Math.PI / 2 - 1e-3) throw new FeatureError("E-DRAFT-ANGLE", "The draft angle must be between 0° and 90°.");
    const fr = this.planeFrame(f.plane, prev, frames);
    const n = f.flip ? mul(fr.n, -1) : fr.n;
    if (!parting) return this.applyDraft(prev, f.faces.map(r => this.resolveFace(prev, r)), n, a, fr.o, f.id);
    // Parting line: each face hinges on its edge (the neutral plane through the edge's middle, square to the pull).
    const items: { face: any; o: V3 }[] = [];
    for (const r of f.parting!) {
      const e = this.resolveEdge(prev, r);
      const face = this.faceOfEdge(prev, e, r.faces[f.other ? 1 : 0]);
      if (items.some(x => x.face.IsSame(face))) continue;
      const c = new this.oc.BRepAdaptor_Curve_2(e);
      items.push({ face, o: this.xyz(c.Value((c.FirstParameter() + c.LastParameter()) / 2)) });
    }
    return this.applyDraftEach(prev, items, n, a, f.id);
  }

  private applyDraft(prev: Named, picked: any[], n: V3, a: number, o: V3, fid: string): Named {
    return this.applyDraftEach(prev, picked.map(face => ({ face, o })), n, a, fid);
  }

  /** Tapers faces of a body by an angle, each about the plane through its `o` normal to the pull direction `n`; faces keep their names. */
  private applyDraftEach(prev: Named, picked: { face: any; o: V3 }[], n: V3, a: number, fid: string): Named {
    const oc = this.oc;
    const mk = new oc.BRepOffsetAPI_DraftAngle_2(prev.shape);
    for (const { face, o } of picked) {
      const pln = new oc.gp_Pln_3(this.P(o), this.D(n));
      try { mk.Add(oc.TopoDS.Face_1(face), this.D(n), a, pln, true); } catch { /* reported below */ }
      if (!mk.AddDone()) throw new FeatureError("E-DRAFT-FACE", "A face can't be drafted about this neutral plane: pick faces that cross it, not parallel to it.");
    }
    try { mk.Build(new oc.Message_ProgressRange_1()); } catch { /* reported below */ }
    if (!mk.IsDone()) throw new FeatureError("E-DRAFT-FAIL", "The draft failed: try a smaller angle or fewer faces.");
    const result = mk.Shape();
    const faces = this.sub(result, "FACE");
    const names: (string | null)[] = faces.map(() => null);
    prev.faces.forEach((pf, i) => {
      const j = faces.findIndex(x => x.IsSame(pf));
      if (j >= 0) { names[j] = prev.names[i]; return; }
      for (const m of [...this.list(mk.Modified(pf)), ...this.list(mk.Generated(pf))]) {
        const k = faces.findIndex(x => x.IsSame(m));
        if (k >= 0 && !names[k]) names[k] = prev.names[i];
      }
    });
    let k = 0;
    return { shape: result, faces, names: names.map(x => x ?? `${fid}:new:${k++}`) };
  }

  /**
   * Revolve up to face or plane (FR-FT-022): the angle from the profile to the first place where it
   * meets the target, which must be flat and contain the axis.
   */
  private revolveUpTo(f: Feature & { type: "revolve" }, sk: SketchFeature, frame: Frame, A: V3, u: V3, prev: Named | null, frames: Record<string, Frame>): number {
    if (!f.upTo) throw new FeatureError("E-FT-UPTO", "Pick the face or plane the revolve goes up to.");
    let target: Frame;
    try { target = this.planeFrame(f.upTo, prev, frames); }
    catch (err) {
      if (err instanceof FeatureError && err.code === "E-FT-NOTPLANAR") throw new FeatureError("E-RV-UPTO", "Up to face for a revolve needs a flat face or plane through the axis.");
      throw err;
    }
    const n = unit(target.n);
    if (Math.abs(dot(n, u)) > 1e-6 || Math.abs(dot(n, add(A, mul(target.o, -1)))) > 1e-4) throw new FeatureError("E-RV-UPTO", "Up to face for a revolve needs a flat face or plane through the axis.");
    const pts = f.contours?.length ? f.contours : this.profilePts(sk);
    const c = this.w(frame, [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length]);
    const w = add(c, mul(A, -1));
    const r0 = add(w, mul(u, -dot(w, u)));
    if (Math.hypot(...r0) < 1e-9) throw new FeatureError("E-RV-UPTO", "Up to face for a revolve needs a flat face or plane through the axis.");
    // r(θ) = r0 cos θ + (u × r0) sin θ lies in the target plane where a cos θ + b sin θ = 0.
    const a = dot(r0, n), b = dot(cross(u, r0), n);
    const t0 = Math.atan2(-a, b);
    const cands = [t0, t0 + Math.PI].map(x => { let y = x % (Math.PI * 2); if (y < 0) y += Math.PI * 2; return y; }).filter(x => x > 1e-6).sort((x, y) => x - y);
    return cands[0] ?? Math.PI;
  }

  /**
   * The band between two open offsets s0 < s1 of an open chain of sketch curves (side +d = n × the chain's
   * start direction), closed straight across both ends: a rib's section, and a thin feature's wall from an
   * open sketch (FR-FT-015). `edgeEnt` names each band edge after the nearest curve and its side.
   */
  private bandFace(segs: Seg[], frame: Frame, offV: V3, s0: number, s1: number, code: string, msg: string): { face: any; edgeEnt: [any, string][] } {
    const oc = this.oc;
    const mw = new oc.BRepBuilderAPI_MakeWire_1();
    for (const sg of segs) mw.Add_1(this.segEdge(sg, frame, offV));
    if (!mw.IsDone()) throw new FeatureError(code, msg);
    const w = mw.Wire();
    const ends = (x: any): [V3, V3] => { const a = new oc.BRepAdaptor_CompCurve_2(x, false); return [this.xyz(a.Value(a.FirstParameter())), this.xyz(a.Value(a.LastParameter()))]; };
    const dirOf = (sg: Seg) => sg.kind === "line" ? unit(add(this.w(frame, sg.b), mul(this.w(frame, sg.a), -1))) : null;
    const t0 = dirOf(segs[0]);
    const straight = !!t0 && segs.every(sg => { const d = dirOf(sg); return !!d && Math.abs(Math.abs(dot(d, t0)) - 1) < 1e-9; });
    const off = (d: number): any => {
      if (Math.abs(d) < 1e-12) return w;
      if (straight) {
        // One straight line (or several in line): OCCT cannot tell its plane, so move it instead.
        const tr = new oc.gp_Trsf_1();
        tr.SetTranslation_1(this.V(mul(cross(frame.n, t0!), d)));
        return oc.TopoDS.Wire_1(new oc.BRepBuilderAPI_Transform_2(w, tr, true).Shape());
      }
      const make = (k: number) => {
        const mk = new oc.BRepOffsetAPI_MakeOffset_3(w, oc.GeomAbs_JoinType.GeomAbs_Intersection, true);
        try { mk.Perform(k, 0); } catch { /* reported below */ }
        if (!mk.IsDone()) throw new FeatureError(code, msg);
        return oc.TopoDS.Wire_1(mk.Shape());
      };
      // OCCT picks the wire's plane normal itself: check the side and offset the other way if needed.
      const o = make(d), [p0] = ends(o);
      const ad = new oc.BRepAdaptor_CompCurve_2(w, false), q = new oc.gp_Pnt_1(), v = new oc.gp_Vec_1();
      ad.D1(ad.FirstParameter(), q, v);
      const side = dot(add(p0, mul(this.xyz(q), -1)), cross(frame.n, unit(this.xyz(v))));
      return side * d > 0 ? o : make(-d);
    };
    const A = off(s1), B = off(s0);
    const [a0, a1] = ends(A), [b0, b1] = ends(B);
    // A forward, across the far end, B backward, back to the start: edges in wire order so MakeWire joins each.
    const ordered = (x: any) => { const o: any[] = []; for (const ex = new oc.BRepTools_WireExplorer_2(x); ex.More(); ex.Next()) o.push(ex.Current()); return o; };
    const mk = new oc.BRepBuilderAPI_MakeWire_1();
    const tags: [any, string][] = [];
    const nearest = (e: any) => {
      const p = this.edgeMid(e);
      let best = segs[0].ent, bd = Infinity;
      for (const sg of segs) for (const q of loopPolygon([sg], 8)) { const dd = d3(p, add(this.w(frame, q), offV)); if (dd < bd) { bd = dd; best = sg.ent; } }
      return best;
    };
    for (const e of ordered(A)) { mk.Add_1(e); tags.push([e, `${nearest(e)}~a`]); }
    if (d3(a1, b1) > 1e-9) { const e = new oc.BRepBuilderAPI_MakeEdge_3(this.P(a1), this.P(b1)).Edge(); mk.Add_1(e); tags.push([e, "cap1"]); }
    for (const e of ordered(B).reverse()) { const r = oc.TopoDS.Edge_1(e.Reversed()); mk.Add_1(r); tags.push([r, `${nearest(e)}~b`]); }
    if (d3(b0, a0) > 1e-9) { const e = new oc.BRepBuilderAPI_MakeEdge_3(this.P(b0), this.P(a0)).Edge(); mk.Add_1(e); tags.push([e, "cap0"]); }
    if (!mk.IsDone()) throw new FeatureError(code, msg);
    const face = new oc.BRepBuilderAPI_MakeFace_15(mk.Wire(), true).Face();
    // The face copies nothing, but match by place to be safe.
    const edgeEnt: [any, string][] = [];
    for (const e of this.sub(face, "EDGE")) {
      const m = this.edgeMid(e);
      let best = "", bd = Infinity;
      for (const [g, n] of tags) { const dd = d3(m, this.edgeMid(g)); if (dd < bd) { bd = dd; best = n; } }
      if (best) edgeEnt.push([e, best]);
    }
    return { face, edgeEnt };
  }

  /**
   * A thin feature on an open sketch (FR-FT-015): one band per open chain, inside = one side, outside =
   * the other, mid = centred. Null when the sketch closes (the usual thin of the profile face then).
   */
  private openThin(sk: SketchFeature, frame: Frame, offV: V3, thin: { t: Num; mode: "inside" | "outside" | "mid" }, skip?: Set<string>): { faces: any[]; edgeEnt: [any, string][] } | null {
    const prof = sketchProfile(sk, skip);
    if (!prof.error) return null;
    const own = skip?.size ? { ...sk, ents: sk.ents.filter(e => !skip.has(e.id)) } : sk;
    const p = sketchPath(own);
    if (p.error || p.closed) return null;
    const t = thin.t.v;
    if (!(t > 1e-6)) throw new FeatureError("E-FT-ZERO", "The wall thickness must be more than 0.");
    const [s0, s1] = thin.mode === "mid" ? [-t / 2, t / 2] : thin.mode === "outside" ? [-t, 0] : [0, t];
    const { face, edgeEnt } = this.bandFace(p.segs, frame, offV, s0, s1, "E-FT-THIN", "The wall could not be offset from the open sketch.");
    return { faces: [face], edgeEnt };
  }

  /**
   * Thin feature (FR-FT-015): the profile face becomes a band of thickness t along its boundary,
   * inside it, outside it or centred on it (2D offsets of the face's wires, then a face boolean).
   */
  private thinFace(face: any, thin: { t: Num; mode: "inside" | "outside" | "mid" }): any {
    const oc = this.oc;
    const t = thin.t.v;
    if (!(t > 1e-6)) throw new FeatureError("E-FT-ZERO", "The wall thickness must be more than 0.");
    const offsetFace = (d: number) => {
      if (Math.abs(d) < 1e-12) return face;
      const mk = new oc.BRepOffsetAPI_MakeOffset_2(oc.TopoDS.Face_1(face), oc.GeomAbs_JoinType.GeomAbs_Arc, false);
      try { mk.Perform(d, 0); } catch { /* reported below */ }
      if (!mk.IsDone()) throw new FeatureError("E-FT-THIN", "The wall is too thick for this profile.");
      const wires = this.subWires(mk.Shape());
      if (!wires.length) throw new FeatureError("E-FT-THIN", "The wall is too thick for this profile.");
      // The largest wire is the outer boundary; the others are holes.
      const area = (w: any) => { const f = new oc.BRepBuilderAPI_MakeFace_15(w, true).Face(); const p = new oc.GProp_GProps_1(); oc.BRepGProp.SurfaceProperties_1(f, p, false, false); return Math.abs(p.Mass()); };
      const sized = wires.map((w: any) => ({ w, a: area(w) })).sort((x: { a: number }, y: { a: number }) => y.a - x.a);
      const mf = new oc.BRepBuilderAPI_MakeFace_15(sized[0].w, true);
      for (const h of sized.slice(1)) mf.Add(h.w);
      const fix = new oc.ShapeFix_Face_2(mf.Face());
      fix.Perform();
      return fix.Face();
    };
    const outer = thin.mode === "outside" ? offsetFace(t) : thin.mode === "mid" ? offsetFace(t / 2) : face;
    const inner = thin.mode === "outside" ? face : thin.mode === "mid" ? offsetFace(-t / 2) : offsetFace(-t);
    const cut = new oc.BRepAlgoAPI_Cut_3(outer, inner, new oc.Message_ProgressRange_1());
    if (!cut.IsDone() || cut.HasErrors()) throw new FeatureError("E-FT-THIN", "The wall is too thick for this profile.");
    const faces = this.sub(cut.Shape(), "FACE");
    if (!faces.length) throw new FeatureError("E-FT-THIN", "The wall is too thick for this profile.");
    if (faces.length === 1) return faces[0];
    // Several bands (a profile with holes): one compound face set.
    const b = new oc.BRep_Builder();
    const comp = new oc.TopoDS_Compound();
    b.MakeCompound(comp);
    for (const x of faces) b.Add(comp, x);
    return comp;
  }

  /**
   * Hole command (FR-FT-050): each hole is a profile in (radius, depth) revolved about its axis,
   * pointing into the material (against the face normal); all holes are cut in one go.
   */
  private hole(f: HoleFeature, prev: Named | null, frames: Record<string, Frame>): { body: Named; frame: Frame } {
    const oc = this.oc;
    if (!prev) throw new FeatureError("E-FT-NOBODY", "There is no body yet.");
    if (!f.plane) throw new FeatureError("E-HOLE-FACE", "Pick a flat face or a plane for the holes.");
    const fr0 = f.sketch && frames[f.sketch] ? frames[f.sketch] : this.planeFrame(f.plane, prev, frames);
    // The panel places holes in this frame, so it is known even before the first hole.
    frames[f.id] = fr0;
    // Reverse direction: the holes go along the plane's normal instead of against it (x, y stay, so do the points).
    const fr: Frame = f.flip ? { ...fr0, n: mul(fr0.n, -1) } : fr0;
    if (!f.pts.length && !f.spots?.length) throw new FeatureError("E-HOLE-PTS", "Click on the face to place the holes.");
    const r = f.diameter.v / 2;
    if (!(r > 1e-6)) throw new FeatureError("E-FT-ZERO", "The diameter must be more than 0.");
    const through = f.end === "through";
    const big = this.size(prev.shape) * 2 + 1;
    // The hole being made: the plane's frame, or a spot's own frame on another (or curved) face.
    let hf: Frame = fr, down = mul(fr.n, -1);
    // The depth at a hole centre: as set, through, to a plane (along the axis) or until the material ends.
    const depthAt = (o: V3): number => {
      if (through) return big;
      if (f.end === "upto" || f.end === "offset") {
        if (!f.upTo) throw new FeatureError("E-HOLE-UPTO", "Pick the face or plane the hole goes up to.");
        const tp = this.planeFrame(f.upTo, prev, frames);
        const den = dot(tp.n, down);
        if (Math.abs(den) < 1e-9) throw new FeatureError("E-HOLE-UPTO", "The face or plane must not be parallel to the hole.");
        let s = dot(sub3(tp.o, o), tp.n) / den;
        // Offset from surface: measured along the hole, short of the face (past it when reversed).
        if (f.end === "offset") s += (f.reverseOffset ? 1 : -1) * (f.upToOffset?.v ?? 0);
        if (!(s > 1e-6)) throw new FeatureError("E-HOLE-UPTO", "The face or plane is behind the hole's face.");
        return s;
      }
      if (f.end === "vertex") {
        if (!f.upToVertex) throw new FeatureError("E-HOLE-VERTEX", "Pick the vertex the hole goes up to.");
        const s = dot(sub3(this.vertexPos(f.upToVertex, prev, frames), o), down);
        if (!(s > 1e-6)) throw new FeatureError("E-HOLE-VERTEX", "The vertex is behind the hole's face.");
        return s;
      }
      if (f.end === "next") {
        // March down the axis, just inside the hole's wall, until it leaves the material; then bisect.
        const inside = (s: number) => stateAt(oc, prev.shape, add(o, mul(down, s)), 1e-7) === "in";
        const step = Math.max(big / 400, 0.05);
        let s = step / 4;
        if (!inside(s)) throw new FeatureError("E-HOLE-NEXT", "There is no material under the hole's face.");
        while (s < big && inside(s + step)) s += step;
        let lo = s, hi = s + step;
        for (let k = 0; k < 30; k++) { const mid = (lo + hi) / 2; if (inside(mid)) lo = mid; else hi = mid; }
        return hi;
      }
      return f.depth.v;
    };
    const lift = Math.max(0.01, r * 0.05);
    // Options: countersinks as (radius, height of the cone) from a diameter and included angle, wider than `inner`.
    const sinkOf = (s: HoleSink | undefined, inner: number): { R: number; h: number; t: number } | null => {
      if (!s) return null;
      const R = s.dia.v / 2, a = s.angle.v;
      if (!(R > inner + 1e-9) || !(a > 0.1 && a < Math.PI - 0.1)) throw new FeatureError("E-HOLE-OPTCS", "An option countersink must be wider than the hole under it, at an angle between 6° and 174°.");
      const t = Math.tan(a / 2);
      return { R, h: (R - inner) / t, t };
    };
    const clear = headKind(f) === "cbore" || headKind(f) === "csink" ? f.headClear?.v ?? 0 : 0;
    if (f.headClear && !(clear >= 0)) throw new FeatureError("E-FT-ZERO", "The head clearance must not be negative.");
    // The top of the hole (or its counterbore) gets the near side countersink: start at its rim above the face.
    const top = (prof: [number, number][], rTop: number) => {
      const s = headKind(f) === "csink" || f.kind === "insert" ? null : sinkOf(f.nearCs, rTop);
      if (s) prof.push([s.R + lift * s.t, lift], [rTop, -s.h]); else prof.push([rTop, lift]);
      return s?.h ?? 0;
    };
    // Remove thread (FR-FT-051): the threaded length is cut to the major diameter.
    const M = f.kind === "tapped" && f.threadMode === "remove" && f.major && f.major / 2 > r + 1e-9 ? f.major / 2 : 0;
    const profile = (depth: number, exit?: number, td = 0): [number, number][] => {
      if (!(depth > 1e-6)) throw new FeatureError("E-FT-ZERO", "The depth must be more than 0.");
      // Profile from the axis outward, starting above the face so the top is cut cleanly.
      const prof: [number, number][] = [[0, lift]];
      if (headKind(f) === "cbore") {
        const R = (f.cbDia?.v ?? 0) / 2, d = (f.cbDepth?.v ?? 0) + clear;
        if (!(R > r) || !(d > 0) || d >= depth) throw new FeatureError("E-HOLE-CBORE", "The counterbore must be wider than the hole and less deep.");
        const hn = top(prof, R);
        if (hn >= d) throw new FeatureError("E-HOLE-OPTCS", "An option countersink must be wider than the hole under it, at an angle between 6° and 174°.");
        prof.push([R, -d]);
        // Under head countersink: a cone from the counterbore's floor into the hole.
        const u = sinkOf(f.underCs, r);
        if (u && !(u.R < R)) throw new FeatureError("E-HOLE-OPTCS", "An option countersink must be wider than the hole under it, at an angle between 6° and 174°.");
        if (u) prof.push([u.R, -d], [r, -d - u.h]); else prof.push([r, -d]);
      } else if (f.kind === "cdrill") {
        // Counterdrill: a wider drill with a conical bottom down to the hole.
        const R = (f.cdDia?.v ?? 0) / 2, d = f.cdDepth?.v ?? 0, a = f.cdAngle?.v ?? (118 * Math.PI) / 180;
        if (!(a > 0.1 && a < Math.PI - 0.1)) throw new FeatureError("E-HOLE-CDRILL", "The counterdrill must be wider than the hole and less deep, at an angle between 6° and 174°.");
        const h = (R - r) / Math.tan(a / 2);
        if (!(R > r) || !(d > 0) || d + h >= depth) throw new FeatureError("E-HOLE-CDRILL", "The counterdrill must be wider than the hole and less deep, at an angle between 6° and 174°.");
        top(prof, R);
        prof.push([R, -d], [r, -d - h]);
      } else if (headKind(f) === "csink") {
        const R = (f.csDia?.v ?? 0) / 2, a = f.csAngle?.v ?? Math.PI / 2;
        if (!(R > r) || !(a > 0.1 && a < Math.PI - 0.1)) throw new FeatureError("E-HOLE-CSINK", "The countersink must be wider than the hole, at an angle between 6° and 174°.");
        const h = (R - r) / Math.tan(a / 2);
        // Head clearance: a cylinder of the countersink's width above the cone.
        if (clear > 0) prof.push([R, lift], [R, -clear], [r, -clear - h]);
        else prof.push([R + lift * Math.tan(a / 2), lift], [r, -h]);
      } else if (f.kind === "ptap") {
        // Tapered tap (pipe thread): a 1:16 cone from the face over the thread length, never narrower than the
        // tap drill (the drill goes in first); Remove thread cuts the cone at the major diameter instead.
        const Rt = (f.threadMode === "remove" && f.major ? f.major : f.taperDia?.v ?? 0) / 2, L = Math.min(td, depth);
        if (!(Rt > r + 1e-9) || !(L > 1e-6)) throw new FeatureError("E-HOLE-TAPER", "The tapered diameter must be wider than the tap drill, with a thread length more than 0.");
        top(prof, Rt);
        // The cone is Rt at the face itself, not at the lift above it.
        if (prof[prof.length - 1][1] > 0) prof.push([Rt, 0]);
        const zc = Math.min(L, (Rt - r) / (TAPER / 2)), Re = Rt - zc * (TAPER / 2);
        if (zc >= depth - 1e-6) { prof.push([Re, -depth], [0, -depth]); return prof; }
        prof.push([Re, -zc]);
        if (Re > r + 1e-9) prof.push([r, -zc]);
      } else if (M && td > 1e-6) {
        top(prof, M);
        if (td >= depth - 1e-6) { prof.push([M, -depth], [0, -depth]); return prof; }
        prof.push([M, -td], [r, -td]);
      } else top(prof, r);
      // Far side countersink: a cone opening onto the face where the hole leaves the material.
      const fs = holeExits(f) ? sinkOf(f.farCs, r) : null;
      if (fs && exit != null) {
        if (!(exit - fs.h > (-prof[prof.length - 1][1]) + 1e-6)) throw new FeatureError("E-HOLE-OPTCS", "An option countersink must be wider than the hole under it, at an angle between 6° and 174°.");
        prof.push([r, -(exit - fs.h)], [fs.R + lift * fs.t, -(exit + lift)]);
        if (depth > exit + 2 * lift) prof.push([r, -(exit + lift)], [r, -depth], [0, -depth]);
        else prof.push([0, -(exit + lift)]);
        return prof;
      }
      const da = f.drillAngle?.v ?? (118 * Math.PI) / 180;
      if (f.end === "blind" && !f.flat && !(da > 0.1 && da < Math.PI - 0.1)) throw new FeatureError("E-HOLE-DRILL", "The drill point angle must be between 6° and 174°.");
      const tipH = f.flat || f.end !== "blind" ? 0 : r / Math.tan(da / 2);
      prof.push([r, -depth], [0, -depth - tipH]);
      return prof;
    };
    const revolve = (o: V3, prof: [number, number][]) => {
      // The profile lies in the plane through the axis and the frame's x: (r, z) → o + x·r + n·z.
      const poly = new oc.BRepBuilderAPI_MakePolygon_1();
      for (const [rr, z] of prof) poly.Add_1(this.P(add(add(o, mul(hf.x, rr)), mul(hf.n, z))));
      poly.Close();
      const face = new oc.BRepBuilderAPI_MakeFace_15(poly.Wire(), true).Face();
      const mk = new oc.BRepPrimAPI_MakeRevol_1(face, new oc.gp_Ax1_2(this.P(o), this.D(hf.n)), 2 * Math.PI, false);
      mk.Build(new oc.Message_ProgressRange_1());
      if (!mk.IsDone()) throw new FeatureError("E-FT-FAIL", "The hole could not be made.");
      return mk.Shape();
    };
    // Thread end Through all: the thread runs as far as the drill meets material, measured on the axis before
    // drilling (through: to where the material last ends, so a cross gap does not stop it).
    const reach = (o: V3): number => f.end !== "through" ? depthAt(o) : reachAt(o);
    const reachAt = (o: V3): number => {
      const inside = (s: number) => stateAt(oc, prev.shape, add(o, mul(down, s)), 1e-7) === "in";
      const step = Math.max(big / 800, 0.05);
      let last = -1;
      for (let s = step / 4; s < big; s += step) if (inside(s)) last = s;
      if (last < 0) return 0;
      let lo = last, hi = last + step;
      for (let k = 0; k < 30; k++) { const mid = (lo + hi) / 2; if (inside(mid)) lo = mid; else hi = mid; }
      return hi;
    };
    const len: number[] = [];
    // Advanced Hole: the element stack's section (z down from the face) turned into the kernel's (r, z up) profile,
    // starting above the face and running past the far face so both are cut cleanly.
    // Captive screw hole: the same as an Advanced Hole with the stack its options make.
    const cap = f.kind === "captive" ? captiveStack(f) : null;
    const nearL = cap?.near ?? f.near ?? [], farL = cap ? cap.far : f.far;
    let short = 0;
    const advK = (o: V3): [number, number][] => {
      const exits = holeExits(f), D = exits && (farL?.length || cap) && through ? reachAt(o) : depthAt(o);
      if (exits && (farL?.length || cap)) len.push(D);
      if (cap?.need && D < cap.need - 1e-6) short = Math.max(short, cap.need - D);
      const main = nearL[nearL.length - 1], da = f.drillAngle?.v ?? (118 * Math.PI) / 180;
      const tip = f.end === "blind" && !f.flat && main ? main.dia.v / 2 / Math.tan(da / 2) : 0;
      let a;
      try { a = advProfile(nearL, farL, D, exits, tip); } catch (e) { throw new FeatureError(cap ? "E-HOLE-CAPTIVE" : "E-HOLE-ADV", cap && /deeper/.test((e as Error).message) ? "The cover is too thin for this captive screw hole: use a shorter screw or a thicker cover." : (e as Error).message); }
      const p = a.prof.map(([rr, z]) => [rr, -z] as [number, number]);
      const first = nearL[0], t0 = first.t === "csink" ? Math.tan((first.angle?.v ?? Math.PI / 2) / 2) : 0;
      const out: [number, number][] = [[0, lift], [p[0][0] + lift * t0, lift], ...p.slice(first.t === "csink" ? 1 : 0)];
      if (exits) {
        const [rl, zl] = out[out.length - 1], last = farL?.[0], tl = last?.t === "csink" ? Math.tan((last.angle?.v ?? Math.PI / 2) / 2) : 0;
        if (farL?.length && last?.t === "csink") out[out.length - 1] = [rl + lift * tl, zl - lift]; else out.push([rl, zl - lift]);
        out.push([0, zl - lift]);
      }
      return out;
    };
    const tools: Named[] = [];
    // Holes on other faces (FR-FT-052): each spot is projected onto its face and drilled square to it there.
    const spots = (f.spots ?? []).map(sp => {
      const face = this.resolveFace(prev, sp.face);
      const uv = new oc.ShapeAnalysis_Surface(oc.BRep_Tool.Surface_2(face)).ValueOfUV(this.P(sp.p), 1e-6);
      const q = this.xyz(new oc.BRepAdaptor_Surface_2(face, true).Value(uv.X(), uv.Y()));
      const n = this.normalNear(face, q);
      const a: V3 = Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], x = unit(cross(a, n));
      return { o: q, F: { o: q, x, y: cross(n, x), n } as Frame };
    });
    const holes = [...f.pts.map(p => ({ o: add(add(fr.o, mul(fr.x, p[0])), mul(fr.y, p[1])), F: fr })), ...spots];
    holes.forEach(({ o, F }, i) => {
      hf = F; down = mul(F.n, -1);
      if (threadThrough(f)) len.push(reach(o));
      const exit = f.farCs && holeExits(f) ? (f.end === "through" ? reachAt(o) : depthAt(o)) : undefined;
      const td = f.kind === "ptap" ? f.threadDepth?.v ?? 0 : !M ? 0 : threadThrough(f) ? len[len.length - 1] : f.threadDepth?.v ?? (f.end === "blind" ? f.depth.v : 2 * f.diameter.v);
      let shape = revolve(o, f.kind === "adv" || f.kind === "captive" ? advK(o) : profile(depthAt(o), exit, td));
      if (f.kind === "slot" && F === fr) {
        // Slot: the hole at both ends of the centre line, joined by the profile swept along it.
        const L = f.slotLen?.v ?? 0;
        if (!(L > 1e-6)) throw new FeatureError("E-HOLE-SLOT", "The slot length must be more than 0.");
        const ang = f.slotAngle?.v ?? 0, u = add(mul(fr.x, Math.cos(ang)), mul(fr.y, Math.sin(ang))), w = cross(fr.n, u);
        const o2 = add(o, mul(u, L));
        const prof = profile(Math.min(depthAt(o), depthAt(o2)));
        const poly = new oc.BRepBuilderAPI_MakePolygon_1();
        const half = [...prof.map(([rr, z]) => add(add(o, mul(w, rr)), mul(fr.n, z))), ...[...prof].reverse().map(([rr, z]) => add(add(o, mul(w, -rr)), mul(fr.n, z)))];
        for (const q of half) poly.Add_1(this.P(q));
        poly.Close();
        const sec = new oc.BRepBuilderAPI_MakeFace_15(poly.Wire(), true).Face();
        const pr = new oc.BRepPrimAPI_MakePrism_1(sec, this.V(mul(u, L)), false, true);
        if (!pr.IsDone()) throw new FeatureError("E-FT-FAIL", "The hole could not be made.");
        const nm = (sh: any): Named => { const fs = this.sub(sh, "FACE"); return { shape: sh, faces: fs, names: fs.map(() => "") }; };
        let joined = this.bool("fuse", nm(shape), nm(pr.Shape()), f.id);
        joined = this.bool("fuse", joined, nm(revolve(o2, prof)), f.id);
        const un = new oc.ShapeUpgrade_UnifySameDomain_2(joined.shape, true, true, false);
        try { un.Build(); shape = un.Shape(); } catch { shape = joined.shape; }
      }
      const faces = this.sub(shape, "FACE");
      tools.push({ shape, faces, names: faces.map((_x, k) => `${f.id}:h${i}:${k}`) });
    });
    // One Boolean joins all the holes' tools (they were fused one after another).
    let tool: Named;
    try { tool = this.fuseAll(tools, f.id); } catch { tool = tools[0]; for (const t of tools.slice(1)) tool = this.bool("fuse", tool, t, f.id); }
    this.tools.set(f.id, [{ shape: tool, op: "cut" }]);
    // Feature scope (FR-FT-007): only the picked bodies are drilled.
    const sc = this.scoped(f, prev);
    let out = this.bool("cut", sc.target!, tool, f.id);
    if (sc.keep.length) out = this.compoundOf([...sc.keep, ...this.bodyList(out)]);
    if (Math.abs(this.volume(out.shape) - this.volume(prev.shape)) < 1e-9) throw new FeatureError("E-FT-NOCHANGE", "The holes do not touch the body.");
    this.notEmptied(out);
    // Retracted screw: the thread hangs below the retaining section and must stay inside the cover.
    if (short > 0) this.warning = `The cover is ${Math.round(short * 100) / 100} mm too thin to hide the retracted screw's thread: add a boss under the hole or use a shorter screw.`;
    if (!len.length && !spots.length) return { body: out, frame: fr0 };
    const frame: Frame = { ...fr0, ...(len.length ? { len } : {}), ...(spots.length ? { sp: spots.map(s => [s.F.o, s.F.n] as [V3, V3]) } : {}) };
    frames[f.id] = frame;
    return { body: out, frame };
  }

  /**
   * Modelled thread (FR-FT-055): a 60° V groove swept along a helix on the cylinder the edge bounds and cut
   * from the body. Internal threads cut outward from the tap drill to the major diameter, external ones inward
   * from the shaft to the minor diameter. The helix starts a pitch outside the end so the groove runs out cleanly.
   */
  private helicalThread(f: ThreadFeature, prev: Named, edge: any): Named {
    const oc = this.oc;
    const ad = new oc.BRepAdaptor_Curve_2(edge);
    if (ad.GetType() !== oc.GeomAbs_CurveType.GeomAbs_Circle) throw new FeatureError("E-THR-EDGE", "A thread needs a round edge of a cylinder.");
    const circ = ad.Circle();
    const c = this.xyz(circ.Location()), a = unit(this.xyz(circ.Axis().Direction())), r = circ.Radius();
    const P = f.pitch ?? 0;
    if (!(P > 1e-6)) throw new FeatureError("E-THR-PITCH", "A modelled thread needs a pitch: pick a standard size.");
    // Which way the cylinder runs from the edge, and whether it is a hole: probe just inside the material
    // and just outside it. A shaft has material under its surface and none over it; a hole the other way
    // round. At a shoulder both sides of the edge hold material under the surface, and only the shaft's
    // side has none over it.
    const xd = unit(cross(a, Math.abs(a[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
    const inside = (q: V3) => stateAt(oc, prev.shape, q, 1e-7) === "in";
    const probe = (d: V3, rr: number, s: number) => inside(add(add(c, mul(d, s)), mul(xd, rr)));
    const eps = Math.min(P * 0.25, r * 0.05);
    let dir: V3 | null = null, internal = false;
    for (const d of [a, mul(a, -1)] as V3[]) {
      if (probe(d, r + eps, eps) && !probe(d, r - eps, eps)) { dir = d; internal = true; break; }
      if (probe(d, r - eps, eps) && !probe(d, r + eps, eps)) { dir = d; internal = false; break; }
    }
    if (!dir) throw new FeatureError("E-THR-EDGE", "A thread needs a round edge of a cylinder.");
    // Length: as set, or as far as the cylinder runs.
    const size = this.size(prev.shape);
    const rr = internal ? r + eps : r - eps, rf = internal ? r - eps : r + eps;
    const cham = f.chamfer?.v ?? 0;
    // Where the cylinder ends: at a wall (a shoulder, the floor of a blind hole; the groove stops short of it) or
    // free. A slot or cross hole under the probe is not the end while the surface goes on elsewhere round the axis.
    const yd0 = cross(a, xd);
    const surfaceAt = (s: number) => {
      for (let k = 0; k < 8; k++) {
        const an = (k * Math.PI) / 4, u = add(mul(xd, Math.cos(an)), mul(yd0, Math.sin(an)));
        const q = (rad: number) => inside(add(add(c, mul(dir!, s)), mul(u, rad)));
        if (k === 0 && q(rf)) return "wall";
        if (q(rr) && !q(rf)) return "on";
      }
      return "off";
    };
    const reach = f.upToEnd ? size * 2 : f.length.v + Math.max(cham, 1e-3);
    let full = 0, farWall = false, freeEnd = false;
    for (let s = eps; ; s = Math.min(s + P / 4, reach)) {
      if (surfaceAt(s) === "on") { full = s; if (s >= reach) break; continue; }
      // The end lies in this last step: halved down to it, so a thread up to the end really gets there (it
      // stopped up to a quarter pitch short, and its end chamfer cut a ring inside the hole).
      let hi = s;
      while (hi - full > 1e-6) { const mid = (full + hi) / 2; if (surfaceAt(mid) === "on") full = mid; else hi = mid; }
      full = hi;
      if (surfaceAt(hi + 1e-5) === "wall") farWall = true; else freeEnd = true;
      break;
    }
    // A set length never runs past the cylinder, as the dashed circles of the cosmetic thread show it.
    const L = f.upToEnd ? full : Math.min(f.length.v, full);
    farWall = farWall && L > full - 1e-6;
    const nearWall = probe(dir, rf, -eps) && probe(dir, rr, -eps);
    if (!(L > P * 0.5)) throw new FeatureError("E-FT-ZERO", "The thread length must be more than half a pitch.");
    // Groove depth: to the other diameter of the thread, else ISO's 0.5413 P (internal) / 0.6134 P (external).
    const other = f.diameter.v / 2;
    const h = internal ? (other > r + 1e-6 && other - r < P ? other - r : 0.5413 * P) : (other < r - 1e-6 && r - other < P ? r - other : 0.6134 * P);
    const over = P * 0.1, t30 = Math.tan(Math.PI / 6);
    const half = Math.min((h + over) * t30, P * 0.45);
    // The helix runs from one pitch before the end face (so the groove runs out cleanly) to the far end; next
    // to a shoulder it starts or stops half a groove short. One sweep along all of it breaks past a few dozen
    // turns (OCCT throws, or the cut comes back empty or with a broken groove), so the groove's side faces are
    // swept along a few turns and copied along the axis: the helix is a straight line on the cylinder, so
    // each copy starts exactly where the one before ends. A last piece takes what is left, and all are sewn
    // into one solid with the two end faces.
    // End chamfers first (a real screw's point, a nut's countersink): a 45° cone at each end of the thread
    // that is a free end of the cylinder, so the groove then runs out over it. A set length gets the far one
    // too when the thread runs out there, or stops within the chamfer of it.
    const ends = cham > 1e-9 ? [nearWall ? null : 0, freeEnd ? full : null] : [null, null];
    const coneTools: Tool[] = [];
    if (ends[0] !== null || ends[1] !== null) {
      if (!(cham < (internal ? r : r - 1e-3)) || !(cham * ends.filter(x => x !== null).length < L - P * 0.5)) throw new FeatureError("E-THR-CHAMFER", "The end chamfer is too large for this thread: keep it under the thread's radius and its length.");
      const e = Math.max(P * 0.05, r * 0.02), io = internal ? 1 : -1;
      const cones = ends.flatMap((s, k) => {
        if (s === null) return [];
        // In a plane through the axis: (radius, distance into the thread). The slanted side runs from the end
        // face, `cham` in from the surface, to the surface `cham` along it, a little past both.
        const way = k ? -1 : 1;
        const pt = (rad: number, ax: number) => this.P(add(add(c, mul(dir, s + way * ax)), mul(xd, rad)));
        const poly = new oc.BRepBuilderAPI_MakePolygon_1();
        poly.Add_1(pt(r + io * (cham + e), -e)); poly.Add_1(pt(r - io * e, cham + e)); poly.Add_1(pt(r - io * e, -e));
        poly.Close();
        const face = new oc.BRepBuilderAPI_MakeFace_15(poly.Wire(), true).Face();
        const shape = new oc.BRepPrimAPI_MakeRevol_1(face, new oc.gp_Ax1_2(this.P(c), this.D(dir)), 2 * Math.PI, false).Shape();
        const faces = this.sub(shape, "FACE");
        return [{ shape, faces, names: faces.map(() => `${f.id}:chamfer${k ? 2 : ""}`) } as Named];
      });
      prev = this.boolAll("cut", prev, cones, f.id);
      // A pattern or mirror of the thread copies its chamfers too.
      coneTools.push(...cones.map(x => ({ shape: x, op: "cut" as const })));
    }
    const s0 = nearWall ? half : -P, s1 = farWall ? L - half : L, turns = (s1 - s0) / P;
    if (!(turns > 0.25)) throw new FeatureError("E-FT-ZERO", "The thread length must be more than half a pitch.");
    const start = add(c, mul(dir, s0));
    const ax3 = new oc.gp_Ax3_3(this.P(start), this.D(dir), this.D(xd));
    const surf = new oc.Handle_Geom_Surface_2(new oc.Geom_CylindricalSurface_1(ax3, r));
    const line = new oc.Handle_Geom2d_Curve_2(new oc.Geom2d_Line_3(new oc.gp_Pnt2d_3(0, 0), new oc.gp_Dir2d_4(2 * Math.PI, P)));
    // The V profile in a plane through the axis, `q` turns along the helix: wide end beyond the surface, tip at depth h.
    const yd = cross(dir, xd);
    const out = internal ? -1 : 1;
    const profile = (q: number): any => {
      const an = 2 * Math.PI * q, rd = add(mul(xd, Math.cos(an)), mul(yd, Math.sin(an)));
      const o = add(add(start, mul(dir, q * P)), mul(rd, r));
      const pt = (rad: number, ax: number) => this.P(add(add(o, mul(rd, rad)), mul(dir, ax)));
      const poly = new oc.BRepBuilderAPI_MakePolygon_1();
      poly.Add_1(pt(out * over, -half)); poly.Add_1(pt(out * over, half)); poly.Add_1(pt(-out * h, 0));
      poly.Close();
      return poly.Wire();
    };
    /** The groove's three side faces along `k` turns from the helix start (no ends). */
    const piece = (k: number): any[] => {
      const helix = new oc.BRepBuilderAPI_MakeEdge_31(line, surf, 0, k * Math.hypot(2 * Math.PI, P)).Edge();
      oc.BRepLib.BuildCurves3d_2(helix);
      const sweep = new oc.BRepOffsetAPI_MakePipeShell(new oc.BRepBuilderAPI_MakeWire_2(helix).Wire());
      sweep.SetMode_1(true);
      sweep.Add_1(profile(0), false, false);
      sweep.Build(new oc.Message_ProgressRange_1());
      if (!sweep.IsDone()) throw new FeatureError("E-THR-FAIL", THREAD_FAIL);
      return this.sub(sweep.Shape(), "FACE");
    };
    const at = (sh: any, j: number) => {
      if (!j) return sh;
      const tr = new oc.gp_Trsf_1();
      tr.SetTranslation_1(new oc.gp_Vec_4(dir[0] * P * j, dir[1] * P * j, dir[2] * P * j));
      return sh.Moved(new oc.TopLoc_Location_2(tr), false);
    };
    // The groove's section in the material (a V of depth h), turned round its centroid, along the length
    // it runs in the material: a broken cut takes far less (or everything), so it is caught here.
    const w = 2 * half * (h / (h + over));
    const turn = 0.5 * w * h * 2 * Math.PI * (internal ? r + h / 3 : r - h / 3);
    const expect = turn * ((s1 - Math.max(s0, 0)) / P);
    // Over an end chamfer the groove finds less material, down to none.
    const chamTurns = ends.filter(x => x !== null).length * cham / P;
    const before = this.volume(prev.shape);
    /** A groove solid: side faces sewn with the end profiles at turns `q0` and `q1`. `fix` = ShapeFix (surest, slower). */
    const grooveOf = (sides: any[], q0: number, q1: number, fix = true): Named => {
      const sew = new oc.BRepBuilderAPI_Sewing(1e-4, true, true, true, false);
      for (const face of sides) sew.Add(face);
      for (const q of [q0, q1]) sew.Add(new oc.BRepBuilderAPI_MakeFace_15(profile(q), true).Face());
      sew.Perform(new oc.Message_ProgressRange_1());
      const ms = new oc.BRepBuilderAPI_MakeSolid_1();
      let shells = 0;
      const SE = oc.TopAbs_ShapeEnum;
      for (const ex = new oc.TopExp_Explorer_2(sew.SewedShape(), SE.TopAbs_SHELL, SE.TopAbs_SHAPE); ex.More(); ex.Next()) { ms.Add(oc.TopoDS.Shell_1(ex.Current())); shells++; }
      if (shells !== 1) throw new FeatureError("E-THR-FAIL", THREAD_FAIL);
      let shape = ms.Solid();
      if (fix) {
        const fx = new oc.ShapeFix_Solid_1();
        fx.Init(shape);
        fx.Perform(new oc.Message_ProgressRange_1());
        shape = fx.Solid();
      }
      if (this.volume(shape) < 0) shape = shape.Reversed();
      const faces = this.sub(shape, "FACE");
      return { shape, faces, names: faces.map((_x, k) => `${f.id}:t${k}`) };
    };
    const checked = (res: Named): Named => {
      const removed = before - this.volume(res.shape);
      if (!(removed > (expect - turn * (1 + chamTurns)) * 0.8 && removed < expect * 1.3 + turn)) throw new FeatureError("E-THR-FAIL", THREAD_FAIL);
      return res;
    };
    /** The body less the groove made of pieces `K` turns long, sewn into one solid with the two end faces. */
    const cutWith = (K: number): Named => {
      const whole = Math.floor(turns / K + 1e-9), rest = turns - whole * K;
      const one = whole > 0 ? piece(K) : [];
      const sides: any[] = [];
      for (let j = 0; j < whole; j++) for (const face of one) sides.push(at(face, j * K));
      if (rest > 1e-6) for (const face of piece(rest)) sides.push(at(face, whole * K));
      const tool = grooveOf(sides, 0, turns);
      const res = checked(this.bool("cut", prev, tool, f.id));
      this.tools.set(f.id, [...coneTools, { shape: tool, op: "cut" }]);
      return res;
    };
    /**
     * A long external thread on a plain shaft: cutting the groove costs time by its length (0.1 to 0.15 s a
     * turn), and every turn of it is the same. So the body's two ends are cut as before, and between them the
     * shaft's own length is taken out and put back as copies of one cell a few turns long, cut once from a
     * plain rod. Each groove piece overruns its stretch by a turn, so ends and cells show the same section
     * where they meet, and their faces are sewn there into one solid (no Boolean). Null when the thread is
     * short, internal, or anything but the shaft's own surface lies along the middle.
     */
    const cutCells = (): Named | null => {
      if (internal || this.bodyList(prev).length !== 1) return null;
      // Clear of both ends: half a pitch, and past an end chamfer.
      const clear = (on: number | null) => Math.max(0.5 * P, on === null ? 0 : cham + 0.1 * P);
      const i0 = Math.ceil((Math.max(s0, 0) + clear(ends[0]) - s0) / P - 1e-9);
      const avail = Math.floor((s1 - clear(ends[1]) - s0) / P + 1e-9) - i0;
      if (avail < THREAD_CELLS_FROM) return null;
      let U = THREAD_CELL;
      for (const u of [THREAD_CELL, THREAD_CELL - 1, THREAD_CELL + 1, THREAD_CELL - 2, THREAD_CELL + 2]) if (avail % u < avail % U) U = u;
      const n = Math.floor(avail / U), i1 = i0 + n * U, m0 = s0 + i0 * P, m1 = s0 + i1 * P;
      // The shaft's surface (one face, or a few on one cylinder), and nothing else, along the middle.
      const ST = oc.GeomAbs_SurfaceType;
      const R = r + over + P * 0.1;
      const pa = add(c, mul(dir, m0 + 1e-4)), pb = add(c, mul(dir, m1 - 1e-4));
      const slabBox = new oc.Bnd_Box_1();
      const ext = dir.map(d => R * Math.sqrt(Math.max(0, 1 - d * d)));
      slabBox.Update_1(Math.min(pa[0], pb[0]) - ext[0], Math.min(pa[1], pb[1]) - ext[1], Math.min(pa[2], pb[2]) - ext[2], Math.max(pa[0], pb[0]) + ext[0], Math.max(pa[1], pb[1]) + ext[1], Math.max(pa[2], pb[2]) + ext[2]);
      let shaftName: string | null = null;
      for (let i = 0; i < prev.faces.length; i++) {
        const face = prev.faces[i];
        const sa = new oc.BRepAdaptor_Surface_2(face, true);
        let own = false;
        try {
          if (sa.GetType() === ST.GeomAbs_Cylinder) {
            const cy = sa.Cylinder(), ca = this.xyz(cy.Axis().Direction()), cl = this.xyz(cy.Location());
            const off = sub3(cl, c), across = sub3(off, mul(dir, dot(off, dir)));
            own = Math.abs(cy.Radius() - r) < 1e-6 && Math.abs(Math.abs(dot(ca, dir)) - 1) < 1e-9 && Math.hypot(...across) < 1e-6;
          }
        } finally { sa.delete(); }
        if (own) { shaftName ??= prev.names[i]; continue; }
        const bx = new oc.Bnd_Box_1();
        oc.BRepBndLib.Add(face, bx, false);
        if (!bx.IsOut_4(slabBox)) return null;
      }
      if (shaftName === null) return null;
      /** The groove from turn `a` (whole) to turn `b`; `ones` = from one-turn pieces (a single sweep that starts at a shoulder cuts nothing). */
      const span = (a: number, b: number, ones = false): Named => {
        if (!ones) return grooveOf(piece(b - a).map(face => at(face, a)), a, b);
        const sides: any[] = [], one = piece(1), full = Math.floor(b - a + 1e-9), rest = b - a - full;
        for (let j = 0; j < full; j++) for (const face of one) sides.push(at(face, a + j));
        if (rest > 1e-6) for (const face of piece(rest)) sides.push(at(face, a + full));
        return grooveOf(sides, a, b);
      };
      const cut = `${f.id}:cell`;
      const cylAt = (s: number, rad: number, len: number) => new oc.BRepPrimAPI_MakeCylinder_3(new oc.gp_Ax2_3(this.P(add(c, mul(dir, s))), this.D(dir)), rad, len).Shape();
      const plain = (shape: any, side: string): Named => {
        const faces = this.sub(shape, "FACE");
        return { shape, faces, names: faces.map(x => { const q = new oc.BRepAdaptor_Surface_2(x, true); try { return q.GetType() === ST.GeomAbs_Cylinder ? side : cut; } finally { q.delete(); } }) };
      };
      // The middle out of the body, then the two ends, each groove a turn into the gap.
      let body = this.bool("cut", prev, plain(cylAt(m0, R, m1 - m0), cut), f.id);
      body = this.boolAll("cut", body, [span(0, i0 + THREAD_OVER, true), span(i1 - 1, turns, true)], f.id);
      const cell = this.bool("cut", plain(cylAt(m0, r, U * P), shaftName), span(i0 - 1, i0 + U + THREAD_OVER), f.id);
      const pieces: [any, string][] = [];
      body.faces.forEach((x, k) => { if (body.names[k] !== cut) pieces.push([x, body.names[k]]); });
      for (let j = 0; j < n; j++) cell.faces.forEach((x, k) => { if (cell.names[k] !== cut) pieces.push([at(x, j * U), cell.names[k]]); });
      const sew = new oc.BRepBuilderAPI_Sewing(1e-4, true, true, true, false);
      for (const [x] of pieces) sew.Add(x);
      sew.Perform(new oc.Message_ProgressRange_1());
      if (sew.NbFreeEdges() > 0) return null;
      const ms = new oc.BRepBuilderAPI_MakeSolid_1();
      let shells = 0;
      const SE = oc.TopAbs_ShapeEnum;
      for (const ex = new oc.TopExp_Explorer_2(sew.SewedShape(), SE.TopAbs_SHELL, SE.TopAbs_SHAPE); ex.More(); ex.Next()) { ms.Add(oc.TopoDS.Shell_1(ex.Current())); shells++; }
      if (shells !== 1) return null;
      let shape = ms.Solid();
      const after = pieces.map(([x, name]) => [sew.IsModified(x) ? sew.Modified(x) : x, name] as [any, string]);
      // Sewing keeps the faces' sides; should it have turned the shell over, a face of the body shows it.
      const first = this.sub(shape, "FACE").find(x => x.IsSame(after[0][0]));
      if (first && first.Orientation_1() !== after[0][0].Orientation_1()) shape = shape.Reversed();
      const faces = this.sub(shape, "FACE");
      let k = 0;
      const names = faces.map(x => { const hit = after.find(q => q[0].IsSame(x)); return !hit ? "" : hit[1].startsWith(`${f.id}:t`) ? `${f.id}:t${k++}` : hit[1]; });
      if (names.includes("")) return null;
      // Mass and area from the pieces (the cells fill the gap exactly): measuring every copy again costs seconds.
      const mb = massOf(oc, body.shape), mc = massOf(oc, cell.shape);
      const open = (b: Named) => areaOf(oc, b.shape) - b.faces.reduce((sum, x, q) => sum + (b.names[q] === cut ? areaOf(oc, x) : 0), 0);
      const step = mul(dir, U * P);
      seedMass(oc, shape, joinMass([mb, ...Array.from({ length: n }, (_x, j) => ({ ...mc, com: add(mc.com, mul(step, j)) }))]), open(body) + n * open(cell));
      const res = checked({ shape, faces, names });
      // The whole groove, for a pattern or mirror of the thread: made when one asks for it.
      let whole: Named | null = null;
      const tool: Tool = { op: "cut", get shape() {
        if (!whole) {
          const sides: any[] = [], full = Math.floor(turns / THREAD_PIECE + 1e-9), rest = turns - full * THREAD_PIECE;
          const one = full > 0 ? piece(THREAD_PIECE) : [];
          for (let j = 0; j < full; j++) for (const face of one) sides.push(at(face, j * THREAD_PIECE));
          if (rest > 1e-6) for (const face of piece(rest)) sides.push(at(face, full * THREAD_PIECE));
          whole = grooveOf(sides, 0, turns);
        }
        return whole;
      } };
      this.tools.set(f.id, [...coneTools, tool]);
      return res;
    };
    // Anything that goes wrong on the quick way leaves the thread to the whole cut below.
    if (this.threadCells) { try { const fast = cutCells(); if (fast) return fast; } catch { /* the whole cut */ } }
    // Pieces of 8 turns cut fastest; one turn each is the surest, so it is the second try.
    try { return cutWith(THREAD_PIECE); } catch (err) {
      if (turns <= 1) throw err instanceof FeatureError ? err : new FeatureError("E-THR-FAIL", THREAD_FAIL);
    }
    try { return cutWith(1); } catch (err) { throw err instanceof FeatureError ? err : new FeatureError("E-THR-FAIL", THREAD_FAIL); }
  }

  // ---------- P3: helix, sweep, loft (FRS 9.9) ----------

  /** A sketch feature evaluated before `doc`'s current feature, with its frame. */
  private sketchOf(id: string | undefined, doc: PartDoc, body: Named | null, frames: Record<string, Frame>, what: string): { sk: SketchFeature; frame: Frame } {
    const sk = id ? doc.features.find(x => x.id === id) : undefined;
    if (!sk || sk.type !== "sketch") throw new FeatureError("E-FT-NOSKETCH", `Pick ${what}.`);
    if (sk.suppressed) throw new FeatureError("E-FT-PARENT", "A sketch this feature uses is suppressed.");
    return { sk, frame: frames[sk.id] ?? this.frameOf(sk, body, frames) };
  }

  /**
   * Helix / spiral (FR-FT-083): on a cylinder (or a cone, with taper) through the sketch's circle, as a
   * Geom2d line on the surface, so the curve is exact.
   */
  private helix(f: HelixFeature, doc: PartDoc, body: Named | null, frames: Record<string, Frame>): Curve {
    const oc = this.oc;
    const { sk, frame } = this.sketchOf(f.sketch, doc, body, frames, "a sketch with a circle");
    const circ = (sk.ents.find(e => e.t === "circle" && !e.cons) ?? sk.ents.find(e => e.t === "circle")) as (SketchFeature["ents"][number] & { t: "circle" }) | undefined;
    if (!circ) throw new FeatureError("E-HLX-CIRCLE", "A helix starts from a circle in its sketch.");
    const cp = sk.ents.find(e => e.id === circ.c);
    if (!cp || cp.t !== "point") throw new FeatureError("E-HLX-CIRCLE", "A helix starts from a circle in its sketch.");
    const r = circ.r;
    if (f.vpitch?.length) return this.helixVariable(f, frame, this.w(frame, [cp.x, cp.y]));
    let P = f.pitch.v, N = f.revs.v, H = f.height.v;
    if (f.mode === "pitchRev") H = P * N;
    else if (f.mode === "heightRev") P = H / N;
    else N = H / P;
    if (!(P > 1e-6 && N > 1e-6 && H > 1e-6)) throw new FeatureError("E-HLX-VALUES", "Height, pitch and revolutions must be more than 0.");
    if (N > 2000) throw new FeatureError("E-HLX-VALUES", "A helix can have at most 2000 revolutions.");
    const ta = f.taper?.v ?? 0;
    if (Math.abs(ta) >= (80 * Math.PI) / 180) throw new FeatureError("E-HLX-TAPER", "The taper angle must be less than 80°.");
    if (r + H * Math.tan(ta) <= 1e-6) throw new FeatureError("E-HLX-TAPER", "The taper closes the helix before its end: use a smaller angle.");
    const dir = mul(frame.n, f.reverse ? -1 : 1);
    const s0 = f.start?.v ?? 0;
    const xd = unit(add(mul(frame.x, Math.cos(s0)), mul(frame.y, Math.sin(s0))));
    const yd = cross(dir, xd);
    const c = this.w(frame, [cp.x, cp.y]);
    const sg = f.cw ? -1 : 1;
    const ax3 = new oc.gp_Ax3_3(this.P(c), this.D(dir), this.D(xd));
    const cone = Math.abs(ta) > 1e-9;
    const surf = new oc.Handle_Geom_Surface_2(cone ? new oc.Geom_ConicalSurface_1(ax3, ta, r) : new oc.Geom_CylindricalSurface_1(ax3, r));
    // Along a cone's generator the parameter is the slant length: z = v·cos(taper).
    const dv = cone ? P / Math.cos(ta) : P;
    const line = new oc.Handle_Geom2d_Curve_2(new oc.Geom2d_Line_3(new oc.gp_Pnt2d_3(0, 0), new oc.gp_Dir2d_4(sg * 2 * Math.PI, dv)));
    // A long helix is several edges: the 3D curve of one long edge is too rough for sweeps (a 60-turn spring
    // came out with half its volume, 150 turns failed).
    const per = Math.hypot(2 * Math.PI, dv), nEdges = N > HELIX_WHOLE ? Math.ceil(N / HELIX_PIECE - 1e-9) : 1;
    const mw = new oc.BRepBuilderAPI_MakeWire_1();
    for (let k = 0; k < nEdges; k++) {
      const edge = new oc.BRepBuilderAPI_MakeEdge_31(line, surf, (k * N * per) / nEdges, ((k + 1) * N * per) / nEdges).Edge();
      oc.BRepLib.BuildCurves3d_2(edge);
      mw.Add_1(edge);
    }
    if (!mw.IsDone()) throw new FeatureError("E-HLX-VALUES", "The helix could not be made with these values.");
    const wire = mw.Wire();
    const pts: V3[] = [];
    const n = Math.max(16, Math.min(8000, Math.ceil(N * 72)));
    for (let k = 0; k <= n; k++) {
      const tt = (k / n) * N, z = tt * P, rr = r + z * Math.tan(ta), th = sg * 2 * Math.PI * tt;
      pts.push(add(add(c, mul(dir, z)), add(mul(xd, rr * Math.cos(th)), mul(yd, rr * Math.sin(th)))));
    }
    return { wire, pts };
  }

  /**
   * Variable pitch helix (FR-FT-083, P5): pitch and diameter run linearly between the rows' heights;
   * the turn angle is the integral of 2π/pitch over the height. One C2 spline edge through points
   * every 10°, which is close enough for sweeps (and keeps Frenet frames smooth).
   */
  private helixVariable(f: HelixFeature, frame: Frame, c: V3): Curve {
    const rows = f.vpitch!.map(q => ({ h: q.h.v, p: q.p.v, d: q.d.v }));
    if (rows.length < 2) throw new FeatureError("E-HLX-VALUES", "A variable pitch helix needs two or more rows.");
    rows[0].h = 0;
    for (let i = 0; i < rows.length; i++) {
      if (!(rows[i].p > 1e-6 && rows[i].d > 1e-6)) throw new FeatureError("E-HLX-VALUES", "Every row's pitch and diameter must be more than 0.");
      if (i && !(rows[i].h > rows[i - 1].h + 1e-9)) throw new FeatureError("E-HLX-ROWS", "Each row's height must be more than the row above.");
    }
    const dir = mul(frame.n, f.reverse ? -1 : 1);
    const s0 = f.start?.v ?? 0;
    const xd = unit(add(mul(frame.x, Math.cos(s0)), mul(frame.y, Math.sin(s0))));
    const yd = cross(dir, xd);
    const sg = f.cw ? -1 : 1;
    // Angle at each height, by the exact integral of 1/(p0 + k·z) on each segment.
    const at = (z: number) => {
      let th = 0;
      for (let i = 0; i + 1 < rows.length; i++) {
        const a = rows[i], b = rows[i + 1], dz = Math.min(z, b.h) - a.h;
        if (dz <= 0) break;
        const k = (b.p - a.p) / (b.h - a.h);
        th += Math.abs(k) < 1e-12 ? dz / a.p : Math.log((a.p + k * dz) / a.p) / k;
      }
      return 2 * Math.PI * th;
    };
    const rad = (z: number) => {
      for (let i = 0; i + 1 < rows.length; i++) if (z <= rows[i + 1].h) return (rows[i].d + ((rows[i + 1].d - rows[i].d) * (z - rows[i].h)) / (rows[i + 1].h - rows[i].h)) / 2;
      return rows[rows.length - 1].d / 2;
    };
    const H = rows[rows.length - 1].h, turns = at(H) / (2 * Math.PI);
    if (turns > 2000) throw new FeatureError("E-HLX-VALUES", "A helix can have at most 2000 revolutions.");
    // Points every 10° of turn: invert the angle by bisection on each step.
    const n = Math.max(8, Math.min(20000, Math.ceil(turns * 36)));
    const zs: number[] = [0];
    for (let k = 1; k < n; k++) {
      const want = (at(H) * k) / n;
      let lo = zs[k - 1], hi = H;
      for (let it = 0; it < 50; it++) { const m = (lo + hi) / 2; if (at(m) < want) lo = m; else hi = m; }
      zs.push((lo + hi) / 2);
    }
    zs.push(H);
    const pts: V3[] = zs.map(z => {
      const th = sg * at(z), rr = rad(z);
      return add(add(c, mul(dir, z)), add(mul(xd, rr * Math.cos(th)), mul(yd, rr * Math.sin(th))));
    });
    const wire = new this.oc.BRepBuilderAPI_MakeWire_2(this.bezierEdge(splineBezierN(pts))).Wire();
    return { wire, pts };
  }

  /**
   * Auxiliary spine for a twisted sweep: points beside the path, turned about it by `twist` in
   * proportion to the length run, on rotation-minimising frames (double reflection). Each point lies
   * in the plane square to the path, which is how MakePipeShell matches them without curvilinear
   * equivalence.
   */
  private twistSpine(spine: any, twist: number): any {
    const oc = this.oc;
    const ad = new oc.BRepAdaptor_CompCurve_2(spine, false);
    const t0 = ad.FirstParameter(), t1 = ad.LastParameter();
    const n = Math.max(24, Math.min(600, Math.ceil(Math.abs(twist) / (Math.PI / 18)) + 24 * this.sub(spine, "EDGE").length));
    const P: V3[] = [], T: V3[] = [];
    for (let k = 0; k <= n; k++) {
      const p = new oc.gp_Pnt_1(), v = new oc.gp_Vec_1();
      ad.D1(t0 + ((t1 - t0) * k) / n, p, v);
      P.push(this.xyz(p)); T.push(unit(this.xyz(v)));
    }
    const len: number[] = [0];
    for (let k = 1; k <= n; k++) len.push(len[k - 1] + d3(P[k], P[k - 1]));
    const L = len[n] || 1, off = 0.1 * L + 1;
    // A start normal square to the tangent.
    const a: V3 = Math.abs(T[0][0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    let r = unit(cross(cross(T[0], a), T[0]));
    const aux: V3[] = [];
    for (let k = 0; k <= n; k++) {
      if (k) {
        const v1 = sub3(P[k], P[k - 1]), c1 = dot(v1, v1);
        if (c1 > 1e-18) {
          const rL = sub3(r, mul(v1, (2 / c1) * dot(v1, r))), tL = sub3(T[k - 1], mul(v1, (2 / c1) * dot(v1, T[k - 1])));
          const v2 = sub3(T[k], tL), c2 = dot(v2, v2);
          r = unit(c2 > 1e-18 ? sub3(rL, mul(v2, (2 / c2) * dot(v2, rL))) : rL);
        }
      }
      const th = (twist * len[k]) / L;
      const b = cross(T[k], r);
      aux.push(add(P[k], mul(add(mul(r, Math.cos(th)), mul(b, Math.sin(th))), off)));
    }
    return new oc.BRepBuilderAPI_MakeWire_2(this.bezierEdge(splineBezierN(aux))).Wire();
  }

  /**
   * Scale law for a guided sweep: the guide's distance from the path, in planes square to the path,
   * over its distance at the start. The guide must start off the path (on the profile's edge).
   */
  private guideLaw(spine: any, guide: any): any {
    const oc = this.oc;
    const ad = new oc.BRepAdaptor_CompCurve_2(spine, false), ag = new oc.BRepAdaptor_CompCurve_2(guide, false);
    const t0 = ad.FirstParameter(), t1 = ad.LastParameter(), g0 = ag.FirstParameter(), g1 = ag.LastParameter();
    const m = Math.max(200, 80 * this.sub(guide, "EDGE").length);
    const G: V3[] = [];
    for (let k = 0; k <= m; k++) G.push(this.xyz(ag.Value(g0 + ((g1 - g0) * k) / m)));
    const n = Math.max(16, Math.min(200, 16 * this.sub(spine, "EDGE").length));
    const vals: [number, number][] = [];
    let j = 0;
    for (let k = 0; k <= n; k++) {
      const t = t0 + ((t1 - t0) * k) / n, p = new oc.gp_Pnt_1(), v = new oc.gp_Vec_1();
      ad.D1(t, p, v);
      const P = this.xyz(p), T = unit(this.xyz(v));
      // The guide's crossing of the plane square to the path, searched onward from the last one.
      let hit: V3 | null = null;
      for (let i = Math.max(0, j - 2); i < m && !hit; i++) {
        const a = dot(sub3(G[i], P), T), b = dot(sub3(G[i + 1], P), T);
        if ((a <= 0 && b >= 0) || (a >= 0 && b <= 0)) { const u = Math.abs(a - b) < 1e-15 ? 0 : a / (a - b); hit = add(G[i], mul(sub3(G[i + 1], G[i]), u)); j = i; }
      }
      if (!hit) hit = k === 0 ? G[0] : G[m];
      vals.push([t, d3(hit, P)]);
    }
    const d0 = vals[0][1];
    if (!(d0 > 1e-6)) throw new FeatureError("E-SWP-GUIDE", "The guide curve must start on the profile's edge, away from the path.");
    if (vals.some(([, d]) => !(d > 1e-6))) throw new FeatureError("E-SWP-GUIDE", "The guide curve meets the path: the profile would shrink to nothing.");
    const arr = new oc.TColgp_Array1OfPnt2d_2(1, vals.length);
    vals.forEach(([t, d], i) => arr.SetValue(i + 1, new oc.gp_Pnt2d_3(t, d / d0)));
    const li = new oc.Law_Interpol();
    li.Set_1(arr, false);
    return new oc.Handle_Law_Function_2(li);
  }

  /** The wire of a sweep path: a helix or curve feature, or a sketch's chain of curves. */
  private pathWire(path: SweepPath | undefined, doc: PartDoc, body: Named | null, frames: Record<string, Frame>): any {
    const oc = this.oc;
    if (!path) throw new FeatureError("E-SWP-PATH", "Pick a path: a sketch, a helix or a curve.");
    if ("helix" in path || "curve" in path) {
      const c = this.curves.get("helix" in path ? path.helix : path.curve);
      if (!c) throw new FeatureError("E-FT-PARENT", "helix" in path ? "The helix is missing or has an error." : "The curve is missing or has an error.");
      if (!c.wire) throw new FeatureError("E-SWP-PATH", "A 3D sketch path must be one chain of lines, arcs and splines.");
      return c.wire;
    }
    const { sk, frame } = this.sketchOf(path.sketch, doc, body, frames, "a path sketch");
    const p = sketchPath(sk);
    if (p.error) throw new FeatureError(p.error.code, p.error.message);
    const mk = new oc.BRepBuilderAPI_MakeWire_1();
    for (const sg of p.segs) mk.Add_1(this.segEdge(sg, frame));
    if (!mk.IsDone()) throw new FeatureError("E-SWP-PATH", "The path's curves do not join end to end.");
    return mk.Wire();
  }

  /**
   * A 3D sketch's points held on 2D sketch points (`Sk3Point.at`) moved to where those points are now, then the sketch solved
   * again, so a 3D sketch drawn on a frame sketch follows it (weldments exam #6). Null when nothing moved.
   */
  follow3d(f: Sketch3dFeature, doc: PartDoc, frames: Record<string, Frame>, body: Named | null = null): Sketch3dFeature | null {
    const held = (r: Sk3Rel) => (r.t === "onFace" && !!r.face) || (r.t === "onEdge" && !!r.edge) || (r.t === "onVertex" && !!r.vertex);
    if (!f.pts.some(q => q.at) && !f.rels.some(held)) return null;
    const next: Sketch3dFeature = structuredClone(f);
    let lost = 0, changed = false;
    // Points on model faces, edges and vertices: measure what they are on as the body is now.
    for (const r of next.rels) {
      if (!held(r)) continue;
      const q = next.pts.find(p => p.id === r.e[0]);
      if (!q) continue;
      let g: Sk3Geo;
      try { g = this.geo3(r, body, frames, q.p); } catch { lost++; continue; }
      if (JSON.stringify(g) !== JSON.stringify(r.geo)) { r.geo = g; changed = true; }
    }
    if (!changed && next.rels.some(r => held(r) && r.geo) && solve3d(next).residual > 1e-9) changed = true;
    for (const q of next.pts) {
      if (!q.at) continue;
      const sk = doc.features.find(g => g.id === q.at!.sketch), fr = frames[q.at.sketch];
      const e = sk?.type === "sketch" && !sk.suppressed ? sk.ents.find(x => x.id === q.at!.pt) : undefined;
      if (!fr || e?.t !== "point") { lost++; continue; }
      const w: V3 = [0, 1, 2].map(k => fr.o[k] + fr.x[k] * e.x + fr.y[k] * e.y) as V3;
      if (Math.hypot(w[0] - q.p[0], w[1] - q.p[1], w[2] - q.p[2]) > 1e-9) { q.p = w; changed = true; }
      q.fixed = true;
    }
    if (lost) this.warning = "Some 3D sketch points lost the sketch points, model faces or edges they were on; they stay where they were.";
    if (!changed) return null;
    const r = solve3d(next);
    if (!r.ok) throw new FeatureError("E-3D-FOLLOW", "The 3D sketch cannot follow the sketch points it is on: its relations or dimensions conflict.");
    for (const q of next.pts) if (r.pts[q.id]) q.p = r.pts[q.id];
    return next;
  }

  /** What a 3D sketch point is held on (a model face, edge or vertex) as the body is now, for the solver. */
  private geo3(r: Sk3Rel, body: Named | null, frames: Record<string, Frame>, p: V3): Sk3Geo {
    const oc = this.oc, T = oc.GeomAbs_SurfaceType, q = (v: V3): V3 => v.map(x => Math.round(x * 1e9) / 1e9) as V3;
    if (r.t === "onVertex") return { k: "point", o: q(this.vertexPos(r.vertex, body, frames)) };
    if (r.t === "onEdge") {
      const me = this.modelEdge(this.resolveEdge(body, r.edge!));
      if (me.type === "line") return { k: "line", o: q(me.start), d: q(unit(sub3(me.end, me.start))) };
      if ((me.type === "circle" || me.type === "arc") && me.center && me.axis && me.radius) return { k: "circle", o: q(me.center), n: q(me.axis), r: me.radius };
      const pts: V3[] = [];
      for (let i = 0; i + 2 < (me.pts ?? []).length; i += 3) pts.push(q([me.pts![i], me.pts![i + 1], me.pts![i + 2]]));
      return { k: "poly", pts };
    }
    const face = this.resolveFace(body, r.face!);
    const ad = new oc.BRepAdaptor_Surface_2(face, true);
    try {
      const ty = ad.GetType();
      if (ty === T.GeomAbs_Plane) { const pl = ad.Plane(); return { k: "plane", o: q(this.xyz(pl.Location())), n: q(this.xyz(pl.Axis().Direction())) }; }
      if (ty === T.GeomAbs_Cylinder) { const c = ad.Cylinder(); return { k: "cyl", o: q(this.xyz(c.Location())), d: q(this.xyz(c.Axis().Direction())), r: c.Radius() }; }
      if (ty === T.GeomAbs_Sphere) { const c = ad.Sphere(); return { k: "sphere", o: q(this.xyz(c.Location())), r: c.Radius() }; }
    } finally { ad.delete(); }
    // Other surfaces: the plane touching the face at the point nearest where the point is.
    const d = new oc.BRepExtrema_DistShapeShape_2(new oc.BRepBuilderAPI_MakeVertex(this.P(p)).Vertex(), face, oc.Extrema_ExtFlag.Extrema_ExtFlag_MIN, oc.Extrema_ExtAlgo.Extrema_ExtAlgo_Grad, new oc.Message_ProgressRange_1());
    const o = d.IsDone() && d.NbSolution() ? this.xyz(d.PointOnShape2(1)) : p;
    return { k: "plane", o: q(o), n: q(this.normalNear(face, o)) };
  }

  /** 3D sketch (FR-SK-080): its lines and splines as one wire when they form a chain (a sweep path); drawn from the document. */
  private sketch3d(f: Sketch3dFeature): Curve {
    const oc = this.oc;
    if (!f.segs.some(s => s.pts.length >= 2)) throw new FeatureError("E-3D-EMPTY", "The 3D sketch has no lines, arcs or splines.");
    const ch = chain3d(f);
    if ("error" in ch) return { wire: null, pts: [] };
    const P = (id: string): V3 => f.pts.find(p => p.id === id)?.p ?? [0, 0, 0];
    const fl = fillets3d(f);
    if (fl.error) throw new FeatureError("E-3D-FILLET", fl.error);
    const round = new Map(fl.list.map(x => [x.pt, x]));
    const mk = new oc.BRepBuilderAPI_MakeWire_1();
    ch.order.forEach((ids, k) => {
      let q = ids.map(P);
      const seg = f.segs.find(s => s.pts.length === ids.length && (s.pts.every((x, i) => x === ids[i]) || s.pts.every((x, i) => x === ids[ids.length - 1 - i])));
      if (seg?.t === "line") { q = segPoints(f, seg); if (seg.pts[0] !== ids[0]) q.reverse(); }
      const g3 = seg?.t === "arc" && q.length === 3 ? arc3(q[0], q[1], q[2]) : null;
      const e = g3 ? new oc.BRepBuilderAPI_MakeEdge_24(new oc.Handle_Geom_Curve_2(new oc.GC_MakeArcOfCircle_4(this.P(q[0]), this.P(q[1]), this.P(q[2])).Value().get())).Edge()
        : seg?.t === "spline" && q.length > 2 ? this.bezierEdge(splineBezierN(q)) : new oc.BRepBuilderAPI_MakeEdge_3(this.P(q[0]), this.P(q[q.length - 1])).Edge();
      mk.Add_1(e);
      // A sketch fillet at the corner after this segment: its arc joins this line to the next one.
      const r = round.get(ids[ids.length - 1]);
      if (r && seg && (k < ch.order.length - 1 || ch.closed)) {
        const [a, b] = r.segs[0] === seg.id ? [r.t1, r.t2] : [r.t2, r.t1];
        const arc = new oc.GC_MakeArcOfCircle_4(this.P(a), this.P(r.m), this.P(b)).Value();
        mk.Add_1(new oc.BRepBuilderAPI_MakeEdge_24(new oc.Handle_Geom_Curve_2(arc.get())).Edge());
      }
    });
    if (!mk.IsDone()) return { wire: null, pts: [] };
    return { wire: mk.Wire(), pts: [] };
  }

  /**
   * Route (FRS-mechanisms RT1, FR-RTE-003/005): the hollow round section along the path's wire, piece by piece: a prism
   * per line and a revolve per arc, so the faces are exact cylinders and tori. Bent = the pieces joined into one body;
   * elbows = each piece its own body. Faces `<id>:s<k>:side:outer|inner`, `:start`, `:end` (k = piece along the path).
   */
  private route(f: RouteFeature, prev: Named | null): Named {
    const oc = this.oc;
    if (f.kind === "cable") return this.cable(f, prev);
    const bad = routeProblem(f);
    if (bad) throw new FeatureError(bad.code, bad.text.replace(/\{(\w+)\}/g, (_m, k) => String(bad.params?.[k] ?? "")));
    const wire = this.curves.get(f.path)?.wire;
    if (!wire) throw new FeatureError("E-RTE-PATH", "The route's path must be one chain of lines with rounded corners.");
    const ro = f.size.od / 2, ri = ro - f.size.wall;
    const pieces: Named[] = [];
    let k = 0;
    for (const ex = new oc.BRepTools_WireExplorer_2(wire); ex.More(); ex.Next()) {
      const e = ex.Current(), ad = new oc.BRepAdaptor_Curve_2(e);
      const rev = e.Orientation_1() === oc.TopAbs_Orientation.TopAbs_REVERSED;
      const t0 = ad.FirstParameter(), t1 = ad.LastParameter();
      const p = new oc.gp_Pnt_1(), v = new oc.gp_Vec_1();
      ad.D1(rev ? t1 : t0, p, v);
      const start = this.xyz(p), dir = mul(unit(this.xyz(v)), rev ? -1 : 1);
      const ax = new oc.gp_Ax2_3(this.P(start), this.D(dir));
      const eo = new oc.BRepBuilderAPI_MakeEdge_8(new oc.gp_Circ_2(ax, ro)).Edge();
      const ei = new oc.BRepBuilderAPI_MakeEdge_8(new oc.gp_Circ_2(ax, ri)).Edge();
      const mf = new oc.BRepBuilderAPI_MakeFace_15(new oc.BRepBuilderAPI_MakeWire_2(eo).Wire(), true);
      mf.Add(oc.TopoDS.Wire_1(new oc.BRepBuilderAPI_MakeWire_2(ei).Wire().Reversed()));
      const face = mf.Face();
      const ty = ad.GetType();
      let mk: any;
      if (ty === oc.GeomAbs_CurveType.GeomAbs_Line) {
        ad.D0(rev ? t0 : t1, p);
        mk = new oc.BRepPrimAPI_MakePrism_1(face, this.V(sub3(this.xyz(p), start)), false, true);
      } else if (ty === oc.GeomAbs_CurveType.GeomAbs_Circle) {
        const c = ad.Circle(), n = this.xyz(c.Axis().Direction());
        if (c.Radius() < ro - 1e-7) throw new FeatureError("E-RTE-RADIUS", "A bend of the path is tighter than the pipe's own radius.");
        mk = new oc.BRepPrimAPI_MakeRevol_1(face, new oc.gp_Ax1_2(c.Location(), this.D(mul(n, rev ? -1 : 1))), t1 - t0, false);
      } else throw new FeatureError("E-RTE-PATH", "The route's path must be one chain of lines with rounded corners.");
      if (!mk.IsDone()) throw new FeatureError("E-RTE-BUILD", "The route could not be built along its path.");
      let shape = mk.Shape();
      if (this.volume(shape) < 0) shape = shape.Reversed();
      pieces.push(this.nameSweep(mk, `${f.id}:s${++k}`, [[eo, "outer"], [ei, "inner"]], shape));
    }
    if (!pieces.length) throw new FeatureError("E-RTE-PATH", "The route's path must be one chain of lines with rounded corners.");
    let mine: Named[] = pieces;
    if (f.bend.mode === "bent" && pieces.length > 1) mine = [this.routePipe(f, wire, ro, ri) ?? this.fuseAll(pieces, f.id)];
    return this.compoundOf([...(prev ? this.bodyList(prev) : []), ...mine]);
  }

  /**
   * Cable (FRS-mechanisms RT2, FR-RTE-020): the bundle's round section swept along the path's spline, one solid body.
   * Faces `<id>:s1:side:outer`, `:s1:start`, `:s1:end`.
   */
  private cable(f: RouteFeature, prev: Named | null): Named {
    const sk = this.evalDoc?.features.find(x => x.id === f.path);
    const m = sk?.type === "sketch3d" ? cableMetrics(sk) : null;
    const bad = cableProblem(f, m);
    if (bad) throw new FeatureError(bad.code, bad.text.replace(/\{(\w+)\}/g, (_m, k) => String(bad.params?.[k] ?? "")));
    const wire = this.curves.get(f.path)?.wire;
    if (!wire || !m) throw new FeatureError("E-RTE-PATH", "The cable's path must be one spline or one line.");
    const one = this.routePipe(f, wire, f.size.od / 2, 0);
    if (!one) throw new FeatureError("E-RTE-BUILD", "The cable could not be built along its path. Move a clip or an end so that it bends less sharply.");
    return this.compoundOf([...(prev ? this.bodyList(prev) : []), one]);
  }

  /** A bent route as one sweep of the section (solid when `ri` is 0) along the whole wire (no Booleans); null when the sweep fails. */
  private routePipe(f: RouteFeature, wire: any, ro: number, ri: number): Named | null {
    const oc = this.oc;
    try {
      const ad = new oc.BRepAdaptor_CompCurve_2(wire, false);
      const p0 = new oc.gp_Pnt_1(), v0 = new oc.gp_Vec_1();
      ad.D1(ad.FirstParameter(), p0, v0);
      const ax = new oc.gp_Ax2_3(p0, this.D(unit(this.xyz(v0))));
      const eo = new oc.BRepBuilderAPI_MakeEdge_8(new oc.gp_Circ_2(ax, ro)).Edge();
      const ei = ri > 0 ? new oc.BRepBuilderAPI_MakeEdge_8(new oc.gp_Circ_2(ax, ri)).Edge() : null;
      const mf = new oc.BRepBuilderAPI_MakeFace_15(new oc.BRepBuilderAPI_MakeWire_2(eo).Wire(), true);
      if (ei) mf.Add(oc.TopoDS.Wire_1(new oc.BRepBuilderAPI_MakeWire_2(ei).Wire().Reversed()));
      const mk = new oc.BRepOffsetAPI_MakePipe_1(wire, mf.Face());
      if (!mk.IsDone()) return null;
      let shape = mk.Shape();
      if (this.solids(shape) !== 1) return null;
      if (this.volume(shape) < 0) shape = shape.Reversed();
      const faces = this.sub(shape, "FACE"), names: (string | null)[] = faces.map(() => null);
      let k = 0;
      for (const ex = new oc.BRepTools_WireExplorer_2(wire); ex.More(); ex.Next()) {
        k++;
        for (const [e, tag] of (ei ? [[eo, "outer"], [ei, "inner"]] : [[eo, "outer"]]) as [any, string][]) {
          const g = mk.Generated_2(ex.Current(), e);
          const i = g.IsNull() ? -1 : faces.findIndex(x => x.IsSame(g));
          if (i >= 0) names[i] = `${f.id}:s${k}:side:${tag}`;
        }
      }
      const first = this.sub(mk.FirstShape(), "FACE"), last = this.sub(mk.LastShape(), "FACE");
      faces.forEach((x, i) => {
        if (names[i]) return;
        if (first.some(g => g.IsSame(x))) names[i] = `${f.id}:s1:start`;
        else if (last.some(g => g.IsSame(x))) names[i] = `${f.id}:s${k}:end`;
      });
      if (names.some(n => !n)) return null;
      return { shape, faces, names: names as string[] };
    } catch { return null; }
  }

  /** Points along a wire, in order, for drawing it. */
  private wirePts(wire: any): V3[] {
    const oc = this.oc;
    const ad = new oc.BRepAdaptor_CompCurve_2(wire, false);
    const t0 = ad.FirstParameter(), t1 = ad.LastParameter();
    const n = Math.max(32, Math.min(4000, 48 * this.sub(wire, "EDGE").length));
    const pts: V3[] = [];
    for (let k = 0; k <= n; k++) pts.push(this.xyz(ad.Value(t0 + ((t1 - t0) * k) / n)));
    return pts;
  }

  /**
   * 3D curves (FR-FT-085): through XYZ points (the sketch splines' C2 chord-length interpolant, one
   * B-spline edge), composite (model edges joined into one wire) or projected (a sketch chain projected
   * along its normal onto faces; the nearest piece in front of the sketch is kept).
   */
  private curve(f: CurveFeature, doc: PartDoc, body: Named | null, sheets: Named | null, frames: Record<string, Frame>): Curve {
    const oc = this.oc;
    if (f.kind === "xyz") {
      const pts = (f.pts ?? []).filter((q, i, a) => !i || d3(q, a[i - 1]) > 1e-9);
      if (f.closed && pts.length > 2 && d3(pts[0], pts[pts.length - 1]) < 1e-9) pts.pop();
      if (pts.length < 2) throw new FeatureError("E-CRV-POINTS", "A curve needs at least two different points.");
      if (f.closed && pts.length < 3) throw new FeatureError("E-CRV-POINTS", "A closed curve needs at least three points.");
      const edge = pts.length === 2 ? new oc.BRepBuilderAPI_MakeEdge_3(this.P(pts[0]), this.P(pts[1])).Edge() : this.bezierEdge(splineBezierN(pts, !!f.closed));
      const wire = new oc.BRepBuilderAPI_MakeWire_2(edge).Wire();
      return { wire, pts: this.wirePts(wire) };
    }
    if (f.kind === "composite") {
      if (!f.edges?.length) throw new FeatureError("E-CRV-EDGES", "Pick the edges to join.");
      const list = new oc.TopTools_ListOfShape_1();
      for (const r of f.edges) list.Append_1(this.resolveEdge(body, r));
      const mk = new oc.BRepBuilderAPI_MakeWire_1();
      mk.Add_3(list);
      if (!mk.IsDone() || this.sub(mk.Wire(), "EDGE").length !== f.edges.length) throw new FeatureError("E-CRV-JOIN", "The edges do not join end to end into one chain.");
      const wire = mk.Wire();
      return { wire, pts: this.wirePts(wire) };
    }
    const { sk, frame } = this.sketchOf(f.sketch, doc, body, frames, "a sketch to project");
    const p = sketchPath(sk);
    if (p.error) throw new FeatureError(p.error.code, p.error.message);
    const mw = new oc.BRepBuilderAPI_MakeWire_1();
    for (const sg of p.segs) mw.Add_1(this.segEdge(sg, frame));
    if (!mw.IsDone()) throw new FeatureError("E-SWP-PATH", "The path's curves do not join end to end.");
    let target: any;
    if (f.faces?.length) {
      const bb = new oc.BRep_Builder(), comp = new oc.TopoDS_Compound();
      bb.MakeCompound(comp);
      for (const r of f.faces) bb.Add(comp, this.resolveAny(body, sheets, r));
      target = comp;
    } else {
      target = body?.shape ?? sheets?.shape;
      if (!target) throw new FeatureError("E-FT-NOBODY", "There is no body to project onto.");
    }
    // The projection runs both ways along the line: the piece nearest in front of the sketch wins,
    // looking along the normal first (against it with `flip`), then the other way.
    for (const sg of f.flip ? [-1, 1] : [1, -1]) {
      const dir = mul(frame.n, sg);
      const pr = new oc.BRepProj_Projection_1(mw.Wire(), target, this.D(dir));
      let best: Curve | null = null, bd = Infinity;
      for (pr.Init(); pr.More(); pr.Next()) {
        const w = pr.Current();
        const pts = this.wirePts(w);
        const dist = pts.reduce((acc, q) => acc + dot(sub3(q, frame.o), dir), 0) / pts.length;
        if (dist < -1e-6 || dist >= bd) continue;
        bd = dist; best = { wire: w, pts };
      }
      if (best) return best;
    }
    throw new FeatureError("E-CRV-MISS", "The sketch does not project onto the faces.");
  }

  /** Sweep (FR-FT-080/081): profile regions (or a circle) along a path, with MakePipeShell. */
  private sweepAlong(f: SweepFeature, doc: PartDoc, prev: Named | null, frames: Record<string, Frame>): Named {
    const oc = this.oc;
    const spine = this.pathWire(f.path, doc, prev, frames);
    const helixPath = !!f.path && "helix" in f.path;
    const guide = f.guide ? this.pathWire(f.guide, doc, prev, frames) : null;
    const twist = !guide && f.orient !== "normal" && f.twist && Math.abs(f.twist.v) > 1e-9 ? this.twistSpine(spine, f.twist.v) : null;
    const law = guide ? this.guideLaw(spine, guide) : null;
    // End tangency "path tangent" (P5): a second section at the path's end, the profile turned square to the
    // path there (the least turn from the profile's plane to the end tangent), so the sweep ends square.
    let endSection: ((w: any) => any) | null = null;
    let endVertex: any = null;
    const profN = !f.circular && f.profile ? this.sketchOf(f.profile, doc, prev, frames, "a profile sketch").frame.n : null;
    if (f.endTangent && profN && !law && !oc.BRep_Tool.IsClosed_1(spine)) {
      const ad = new oc.BRepAdaptor_CompCurve_2(spine, false);
      const p0 = new oc.gp_Pnt_1(), v0 = new oc.gp_Vec_1(), p1 = new oc.gp_Pnt_1(), v1 = new oc.gp_Vec_1();
      ad.D1(ad.FirstParameter(), p0, v0);
      ad.D1(ad.LastParameter(), p1, v1);
      const t0 = unit(this.xyz(v0)), t1 = unit(this.xyz(v1));
      const n = dot(profN, t0) >= 0 ? profN : mul(profN, -1);
      const P0 = this.xyz(p0), P1 = this.xyz(p1);
      const ax: V3 = [n[1] * t1[2] - n[2] * t1[1], n[2] * t1[0] - n[0] * t1[2], n[0] * t1[1] - n[1] * t1[0]];
      const ang = Math.atan2(Math.hypot(...ax), dot(n, t1));
      const rot = new oc.gp_Trsf_1();
      if (Math.hypot(...ax) > 1e-9) rot.SetRotation_1(new oc.gp_Ax1_2(this.P(P0), this.D(unit(ax))), ang);
      else if (ang > 1) rot.SetMirror_2(new oc.gp_Ax1_2(this.P(P0), this.D(Math.abs(n[2]) < 0.9 ? unit([n[1], -n[0], 0]) : unit([0, n[2], -n[1]]))));
      const tr = new oc.gp_Trsf_1();
      tr.SetTranslation_1(this.V(sub3(P1, P0)));
      tr.Multiply(rot);
      endSection = (w: any) => oc.TopoDS.Wire_1(new oc.BRepBuilderAPI_Transform_2(w, tr, true).Shape());
      const va = new oc.TopoDS_Vertex(), vb = new oc.TopoDS_Vertex();
      oc.TopExp.Vertices_2(spine, va, vb);
      endVertex = vb;
    }
    const curvedCorner = this.curvedCorner(spine);
    const pipe = (w: any, edgeEnt: [any, string][]): Named => {
      const mk = new oc.BRepOffsetAPI_MakePipeShell(spine);
      if (guide) {
        // Guide curve: the guide turns the profile (as an auxiliary spine) and a scale law keeps it touching.
        mk.SetMode_5(guide, false, oc.BRepFill_TypeOfContact.BRepFill_NoContact);
      } else if (twist) {
        mk.SetMode_5(twist, false, oc.BRepFill_TypeOfContact.BRepFill_NoContact);
      } else if (f.orient === "normal") {
        // Keep normal constant: the profile keeps its start orientation all along.
        const ad = new oc.BRepAdaptor_CompCurve_2(spine, false);
        const p0 = new oc.gp_Pnt_1(), v0 = new oc.gp_Vec_1();
        ad.D1(ad.FirstParameter(), p0, v0);
        const t0 = unit(this.xyz(v0));
        mk.SetMode_2(new oc.gp_Ax2_3(p0, this.D(t0)));
      } else mk.SetMode_1(helixPath);
      // Sharp corners (3D sketch and composite paths) get mitred, not stretched.
      mk.SetTransitionMode(oc.BRepBuilderAPI_TransitionMode.BRepBuilderAPI_RightCorner);
      // Path tangent at the start: OCCT turns the profile square to the path (WithCorrection).
      const fix = !!f.startTangent && !f.circular;
      if (law) mk.SetLaw_1(w, law, false, fix); else mk.Add_1(w, false, fix);
      if (endSection) mk.Add_2(endSection(w), endVertex, false, false);
      mk.Build(new oc.Message_ProgressRange_1());
      if (!mk.IsDone()) throw new FeatureError("E-SWP-FAIL", "The sweep failed. Is the profile too big for the path's bends, or far from the path?");
      if (!mk.MakeSolid()) throw new FeatureError("E-SWP-FAIL", "The sweep did not close into a solid.");
      let shape = mk.Shape();
      // A sharp corner next to an arc or spline: OCCT's mitre gives a broken solid there (volume wrong or 0).
      if (curvedCorner && !new oc.BRepCheck_Analyzer(shape, true, false).IsValid_2())
        throw new FeatureError("E-SWP-CORNER", "The path has a sharp corner next to an arc or spline: make that join tangent (select both and add Tangent).");
      if (this.volume(shape) < 0) shape = shape.Reversed();
      return this.nameSweep(mk, f.id, edgeEnt, shape);
    };
    const tools: Named[] = [];
    if (f.circular) {
      const d = f.circular.v;
      if (!(d > 1e-6)) throw new FeatureError("E-FT-ZERO", "The diameter must be more than 0.");
      const ad = new oc.BRepAdaptor_CompCurve_2(spine, false);
      const p0 = new oc.gp_Pnt_1(), v0 = new oc.gp_Vec_1();
      ad.D1(ad.FirstParameter(), p0, v0);
      const e = new oc.BRepBuilderAPI_MakeEdge_8(new oc.gp_Circ_2(new oc.gp_Ax2_3(p0, this.D(unit(this.xyz(v0)))), d / 2)).Edge();
      tools.push(pipe(new oc.BRepBuilderAPI_MakeWire_2(e).Wire(), [[e, "circle"]]));
    } else {
      const { sk, frame } = this.sketchOf(f.profile, doc, prev, frames, "a profile sketch");
      const { faces, edgeEnt } = this.profileFaces(sk, frame);
      for (const face of faces) {
        const wires = this.subWires(face);
        const outer = oc.BRepTools.OuterWire(face);
        let t = pipe(outer, edgeEnt);
        // Holes in the profile: their sweeps are cut out of the outer one.
        for (const h of wires) if (!h.IsSame(outer)) t = this.bool("cut", t, pipe(h, edgeEnt), f.id);
        tools.push(t);
      }
    }
    return this.applyTool(f, tools, prev);
  }

  /** Whether a path wire has a sharp corner (tangents more than 0.1° apart) where an arc or spline meets the next edge. */
  private curvedCorner(spine: any): boolean {
    const oc = this.oc;
    const ends: { a: V3; b: V3; line: boolean }[] = [];
    for (const ex = new oc.BRepTools_WireExplorer_2(spine); ex.More(); ex.Next()) {
      const e = ex.Current(), ad = new oc.BRepAdaptor_Curve_2(e);
      const p = new oc.gp_Pnt_1(), v0 = new oc.gp_Vec_1(), v1 = new oc.gp_Vec_1();
      ad.D1(ad.FirstParameter(), p, v0); ad.D1(ad.LastParameter(), p, v1);
      let a = unit(this.xyz(v0)), b = unit(this.xyz(v1));
      if (e.Orientation_1() === oc.TopAbs_Orientation.TopAbs_REVERSED) [a, b] = [mul(b, -1), mul(a, -1)];
      ends.push({ a, b, line: ad.GetType() === oc.GeomAbs_CurveType.GeomAbs_Line });
    }
    const closed = oc.BRep_Tool.IsClosed_1(spine);
    for (let i = 0; i < ends.length; i++) {
      const j = i + 1 < ends.length ? i + 1 : closed ? 0 : -1;
      if (j < 0 || (ends[i].line && ends[j].line)) continue;
      if (dot(ends[i].b, ends[j].a) < Math.cos(Math.PI / 1800)) return true;
    }
    return false;
  }

  /** Loft (FR-FT-082): through the profiles' outer contours in order, with ThruSections. */
  private loft(f: LoftFeature, doc: PartDoc, prev: Named | null, frames: Record<string, Frame>): Named {
    const oc = this.oc;
    if (f.profiles.length < 2) throw new FeatureError("E-LOFT-PROFILES", "Pick two or more profile sketches.");
    if (f.boundary) return this.boundary(f, doc, prev, frames);
    if (f.centerline) return this.loftAlong(f, doc, prev, frames);
    const mk = new oc.BRepOffsetAPI_ThruSections(true, !!f.ruled, 1e-6);
    let firstEdges: [any, string][] = [];
    const wires: any[] = [];
    const starts: (V3 | undefined)[] = [];
    f.profiles.forEach((id, k) => {
      const { sk, frame } = this.sketchOf(id, doc, prev, frames, "the profile sketches");
      const { faces, edgeEnt } = this.profileFaces(sk, frame);
      if (faces.length !== 1) throw new FeatureError("E-LOFT-PROFILE", "Each loft profile must be one closed region.");
      const w = oc.BRepTools.OuterWire(faces[0]);
      if (k === 0) firstEdges = edgeEnt;
      wires.push(w);
      const cid = f.connectors?.[k];
      const cp = cid ? sk.ents.find(e => e.id === cid && e.t === "point") : undefined;
      if (cp && cp.t === "point") starts[k] = add(add(frame.o, mul(frame.x, cp.x)), mul(frame.y, cp.y));
    });
    // Connectors (FR-FT-082): each profile starts at its picked point, all wound the same way, so the loft
    // joins those points instead of letting OCCT line the profiles up.
    const connected = starts.some(Boolean);
    if (connected) {
      const d = sub3(this.wireCentre(wires[wires.length - 1]), this.wireCentre(wires[0]));
      wires.forEach((w, k) => { wires[k] = this.startWire(w, starts[k] ?? null, d); });
    }
    if (f.close && wires.length >= 3) wires.push(wires[0]);
    // Guide curves (FR-FT-082, P5): sections of the free loft between the profiles, stretched to the guides.
    const guided = !!f.guides?.length && !f.ruled && !f.close;
    if (guided) {
      const ns = f.profiles.map(id => this.sketchOf(id, doc, prev, frames, "the profile sketches").frame.n);
      wires.splice(0, wires.length, ...this.guidedSections(f, wires, ns, doc, prev, frames));
    }
    // Start / end normal to profile (FR-FT-082): a copy of the end profile a little way along its normal
    // (towards the next one) makes the smooth loft leave it square; the tangent length scales that step.
    if (!guided && !f.ruled && !f.close && (f.startNormal || f.endNormal)) {
      const norm = (id: string) => this.sketchOf(id, doc, prev, frames, "the profile sketches").frame.n;
      const cen = (w: any) => { const g = new oc.GProp_GProps_1(); oc.BRepGProp.LinearProperties(w, g, false, false); return this.xyz(g.CentreOfMass()); };
      const guide = (w: any, next: any, n: V3, len: number) => {
        const gap = add(cen(next), mul(cen(w), -1));
        const along = dot(gap, n) >= 0 ? n : mul(n, -1);
        const step = Math.max(Math.abs(dot(gap, n)), Math.hypot(...gap) * 0.5) * 0.25 * len;
        if (!(step > 1e-6)) throw new FeatureError("E-LOFT-FAIL", "The loft failed. Do the profiles twist, or cross each other?");
        const tr = new oc.gp_Trsf_1();
        tr.SetTranslation_1(this.V(mul(along, step)));
        return oc.TopoDS.Wire_1(new oc.BRepBuilderAPI_Transform_2(w, tr, true).Shape());
      };
      const L = wires.length;
      const first = f.startNormal ? guide(wires[0], wires[1], norm(f.profiles[0]), f.startLen ?? 1) : null;
      const last = f.endNormal ? guide(wires[L - 1], wires[L - 2], norm(f.profiles[L - 1]), f.endLen ?? 1) : null;
      if (first) wires.splice(1, 0, first);
      if (last) wires.splice(wires.length - 1, 0, last);
    }
    for (const w of wires) mk.AddWire(w);
    mk.CheckCompatibility(!connected);
    mk.Build(new oc.Message_ProgressRange_1());
    if (!mk.IsDone()) throw new FeatureError("E-LOFT-FAIL", "The loft failed. Do the profiles twist, or cross each other?");
    let shape = mk.Shape();
    if (this.volume(shape) < 0) shape = shape.Reversed();
    // Faces from the first profile's curves are named after them; the end caps start/end.
    const faces = this.sub(shape, "FACE");
    const names: (string | null)[] = faces.map(() => null);
    for (const [e, ent] of firstEdges) {
      let g: any = null;
      try { g = mk.GeneratedFace(e); } catch { g = null; }
      if (!g || g.IsNull()) continue;
      const i = faces.findIndex(x => x.IsSame(g));
      if (i >= 0 && !names[i]) names[i] = `${f.id}:side:${ent}`;
    }
    const first = this.sub(mk.FirstShape(), "FACE"), last = this.sub(mk.LastShape(), "FACE");
    faces.forEach((x, i) => { if (!names[i] && first.some(g => g.IsSame(x))) names[i] = `${f.id}:start`; else if (!names[i] && last.some(g => g.IsSame(x))) names[i] = `${f.id}:end`; });
    let k = 0;
    const tool: Named = { shape, faces, names: names.map(n => n ?? `${f.id}:new:${k++}`) };
    return this.applyTool(f, [tool], prev);
  }

  /**
   * Boundary Boss/Cut (FRS P5): closed profiles in Direction 1 and two or more curves in Direction 2 that
   * cross every profile make a net; each cell of it (between two neighbouring profiles and two neighbouring
   * curves) is filled by one Coons patch (`GeomFill_BSplineCurves`) whose edges are those four pieces, so the
   * body passes exactly through every curve of both directions (a guided loft only meets its guides at
   * the sections). With fewer than two curves it is a loft (with the one curve as a guide).
   */
  private boundary(f: LoftFeature, doc: PartDoc, prev: Named | null, frames: Record<string, Frame>): Named {
    const oc = this.oc;
    const A = oc.TopAbs_ShapeEnum;
    if (f.profiles.length < 2) throw new FeatureError("E-LOFT-PROFILES", "Pick two or more profile sketches.");
    const dir2 = f.guides ?? [];
    if (dir2.length < 2) return this.loft({ ...f, boundary: undefined, ruled: undefined, close: undefined, centerline: undefined }, doc, prev, frames);
    const caps: any[] = [];
    const profWires = f.profiles.map(id => {
      const { sk, frame } = this.sketchOf(id, doc, prev, frames, "the profile sketches");
      const { faces } = this.profileFaces(sk, frame);
      if (faces.length !== 1) throw new FeatureError("E-LOFT-PROFILE", "Each loft profile must be one closed region.");
      caps.push(faces[0]);
      return oc.BRepTools.OuterWire(faces[0]);
    });
    const curveWires = dir2.map(g => this.pathWire(g, doc, prev, frames));
    // Dense samples of each wire: points, the adaptor parameter and the length along it.
    type Poly = { ad: any; u: number[]; s: number[]; p: V3[]; len: number; closed: boolean };
    const polyOf = (w: any, closed: boolean): Poly => {
      const ad = new oc.BRepAdaptor_CompCurve_2(w, false);
      const u0 = ad.FirstParameter(), u1 = ad.LastParameter(), n = 600;
      const u: number[] = [], p: V3[] = [], s: number[] = [];
      for (let k = 0; k <= n; k++) { const t = u0 + ((u1 - u0) * k) / n; u.push(t); p.push(this.xyz(ad.Value(t))); s.push(k ? s[k - 1] + d3(p[k], p[k - 1]) : 0); }
      return { ad, u, s, p, len: s[n], closed };
    };
    const reversed = (q: Poly): Poly => ({ ...q, u: [...q.u].reverse(), p: [...q.p].reverse(), s: q.s.map(x => q.len - x).reverse() });
    const at = (q: Poly, s: number): V3 => {
      // The exact curve point at length s (parameter interpolated between the samples).
      if (q.closed) s = ((s % q.len) + q.len) % q.len;
      s = Math.max(0, Math.min(q.len, s));
      let k = 1;
      while (k < q.s.length - 1 && q.s[k] < s) k++;
      const a = q.s[k - 1], b = q.s[k], w = b > a ? (s - a) / (b - a) : 0;
      return this.xyz(q.ad.Value(q.u[k - 1] + (q.u[k] - q.u[k - 1]) * w));
    };
    const near = (q: Poly, x: V3): { s: number; d: number } => {
      let best = { s: 0, d: Infinity };
      for (let k = 1; k < q.p.length; k++) {
        const a = q.p[k - 1], e = sub3(q.p[k], a), l2 = dot(e, e) || 1e-30, t = Math.max(0, Math.min(1, dot(sub3(x, a), e) / l2));
        const d = d3(add(a, mul(e, t)), x);
        if (d < best.d) best = { s: q.s[k - 1] + (q.s[k] - q.s[k - 1]) * t, d };
      }
      return best;
    };
    let profs = profWires.map(w => polyOf(w, true));
    let curves = curveWires.map(w => polyOf(w, false));
    // Every profile wound the same way about the boundary's run (first profile to last).
    const cen = (q: Poly): V3 => mul(q.p.reduce((a, b) => add(a, b), [0, 0, 0] as V3), 1 / q.p.length);
    const run = sub3(cen(profs[profs.length - 1]), cen(profs[0]));
    const span = Math.max(1, Math.hypot(...run), ...profs.map(q => q.len / Math.PI));
    const tol = Math.max(1e-3, span * 1e-3);
    profs = profs.map(q => { let a: V3 = [0, 0, 0]; for (let k = 1; k < q.p.length; k++) a = add(a, cross(q.p[k - 1], q.p[k])); return dot(a, run) < 0 ? reversed(q) : q; });
    // Where each curve crosses each profile: one corner per pair, on the profile.
    const C: V3[][] = profs.map(() => []), S: number[][] = profs.map(() => []), T: number[][] = profs.map(() => []);
    profs.forEach((q, i) => curveWires.forEach((cw, j) => {
      const ext = new oc.BRepExtrema_DistShapeShape_2(profWires[i], cw, oc.Extrema_ExtFlag.Extrema_ExtFlag_MIN, oc.Extrema_ExtAlgo.Extrema_ExtAlgo_Grad, new oc.Message_ProgressRange_1());
      if (!ext.IsDone() || ext.Value() > tol) throw new FeatureError("E-BND-CROSS", "Each Direction 2 curve must touch every profile.");
      const x = this.xyz(ext.PointOnShape1(1));
      C[i][j] = x; S[i][j] = near(q, x).s; T[i][j] = near(curves[j], x).s;
    }));
    // Curves run from the first profile to the last.
    curves = curves.map((q, j) => { if (T[0][j] > T[profs.length - 1][j]) { profs.forEach((_, i) => { T[i][j] = q.len - T[i][j]; }); return reversed(q); } return q; });
    for (let j = 0; j < curves.length; j++) for (let i = 1; i < profs.length; i++) if (!(T[i][j] > T[i - 1][j] + 1e-9)) throw new FeatureError("E-BND-ORDER", "The Direction 2 curves must cross the profiles in the profiles' order.");
    // The curves in the order they go round the first profile; every profile must meet them in the same turn.
    const order = curves.map((_, j) => j).sort((a, b) => S[0][a] - S[0][b]);
    const M = order.length;
    profs.forEach((_, i) => {
      const o = curves.map((__, j) => j).sort((a, b) => S[i][a] - S[i][b]);
      const r = o.indexOf(order[0]);
      if (order.some((j, k) => o[(r + k) % M] !== j)) throw new FeatureError("E-BND-ORDER", "The Direction 2 curves must go round every profile in the same order.");
    });
    // A piece of a curve as one B-spline (points on the exact curve, the corners snapped), as a Geom handle.
    const piece = (q: Poly, s0: number, s1: number, a: V3, b: V3): any => {
      let ds = s1 - s0;
      if (q.closed && ds <= 0) ds += q.len;
      const n = 24, pts: V3[] = [];
      for (let k = 0; k <= n; k++) pts.push(k === 0 ? a : k === n ? b : at(q, s0 + (ds * k) / n));
      const e = this.bezierEdge(splineBezierN(pts));
      const c = new oc.BRepAdaptor_Curve_2(e);
      return c.BSpline();
    };
    const style = oc.GeomFill_FillingStyle.GeomFill_CoonsStyle;
    const faces: { face: any; name: string }[] = [];
    for (let i = 0; i + 1 < profs.length; i++) {
      for (let k = 0; k < M; k++) {
        const j = order[k], j2 = order[(k + 1) % M];
        const c1 = piece(profs[i], S[i][j], S[i][j2], C[i][j], C[i][j2]);
        const c2 = piece(curves[j2], T[i][j2], T[i + 1][j2], C[i][j2], C[i + 1][j2]);
        const c3 = piece(profs[i + 1], S[i + 1][j], S[i + 1][j2], C[i + 1][j], C[i + 1][j2]);
        const c4 = piece(curves[j], T[i][j], T[i + 1][j], C[i][j], C[i + 1][j]);
        let srf: any;
        try { srf = new oc.GeomFill_BSplineCurves_2(c1, c2, c3, c4, style).Surface(); } catch { throw new FeatureError("E-BND-FAIL", "The boundary could not be filled between these curves."); }
        const face = new oc.BRepBuilderAPI_MakeFace_8(new oc.Handle_Geom_Surface_2(srf.get()), 1e-6).Face();
        faces.push({ face, name: `${f.id}:side:${i}:${k}` });
      }
    }
    faces.push({ face: caps[0], name: `${f.id}:start` }, { face: caps[caps.length - 1], name: `${f.id}:end` });
    const sew = new oc.BRepBuilderAPI_Sewing(Math.max(1e-4, span * 1e-6), true, true, true, false);
    for (const x of faces) sew.Add(x.face);
    sew.Perform(new oc.Message_ProgressRange_1());
    const sewn = sew.SewedShape();
    const ms = new oc.BRepBuilderAPI_MakeSolid_1();
    let shells = 0;
    for (const ex = new oc.TopExp_Explorer_2(sewn, A.TopAbs_SHELL, A.TopAbs_SHAPE); ex.More(); ex.Next()) { ms.Add(oc.TopoDS.Shell_1(ex.Current())); shells++; }
    if (shells !== 1) throw new FeatureError("E-BND-FAIL", "The boundary could not be filled between these curves.");
    const fx = new oc.ShapeFix_Solid_1();
    fx.Init(ms.Solid());
    fx.Perform(new oc.Message_ProgressRange_1());
    let shape = fx.Solid();
    if (this.volume(shape) < 0) shape = shape.Reversed();
    if (!(Math.abs(this.volume(shape)) > 1e-9)) throw new FeatureError("E-BND-FAIL", "The boundary could not be filled between these curves.");
    const cs = faces.map(x => this.centroid(x.face));
    const out = this.sub(shape, "FACE");
    const names = out.map(x => {
      const j = faces.findIndex(y => y.face.IsSame(x));
      if (j >= 0) return faces[j].name;
      const c = this.centroid(x);
      let best = 0, bd = Infinity;
      cs.forEach((q, k) => { const d = d3(q, c); if (d < bd) { bd = d; best = k; } });
      return faces[best].name;
    });
    return this.applyTool(f, [{ shape, faces: out, names }], prev);
  }

  /**
   * A closed wire rebuilt to start at the vertex nearest `at` (when given) and to wind counter-clockwise
   * about `d`, keeping its edges (so names from them still resolve).
   */
  private startWire(w: any, at: V3 | null, d: V3): any {
    const oc = this.oc;
    let edges: any[] = [], verts: V3[] = [];
    for (const ex = new oc.BRepTools_WireExplorer_2(w); ex.More(); ex.Next()) { edges.push(ex.Current()); verts.push(this.xyz(oc.BRep_Tool.Pnt(ex.CurrentVertex()))); }
    if (edges.length < 2) return w;
    // Winding from the polygon of the vertices and the edge middles (arcs count).
    const pts: V3[] = [];
    edges.forEach((e, i) => {
      pts.push(verts[i]);
      const c = new oc.BRepAdaptor_Curve_2(e), u = (c.FirstParameter() + c.LastParameter()) / 2;
      pts.push(this.xyz(c.Value(u)));
    });
    let area: V3 = [0, 0, 0];
    for (let i = 0; i < pts.length; i++) area = add(area, cross(pts[i], pts[(i + 1) % pts.length]));
    if (dot(area, d) < 0) {
      // Reverse: the edges in the other order, each reversed; edge i then starts where it used to end.
      const n = edges.length;
      const rev = edges.map((_, i) => edges[n - 1 - i].Reversed());
      const rv = edges.map((_, i) => verts[(n - i) % n]);
      edges = rev.map(e => oc.TopoDS.Edge_1(e)); verts = rv;
    }
    if (at) {
      let k = 0;
      verts.forEach((v, i) => { if (d3(v, at) < d3(verts[k], at)) k = i; });
      edges = [...edges.slice(k), ...edges.slice(0, k)];
    }
    const mw = new oc.BRepBuilderAPI_MakeWire_1();
    for (const e of edges) mw.Add_1(e);
    return mw.IsDone() ? mw.Wire() : w;
  }

  /** The centre of a wire's length. */
  private wireCentre(w: any): V3 {
    const g = new this.oc.GProp_GProps_1();
    this.oc.BRepGProp.LinearProperties(w, g, false, false);
    return this.xyz(g.CentreOfMass());
  }

  /**
   * Guide curves for a loft (FR-FT-082, P5). ThruSections has no guides, so the free loft is cut by
   * planes between each pair of profiles and every cut is stretched in its plane (about its centre)
   * until it passes through the guides there: a uniform scale for one guide, the smallest change of
   * shape that reaches them for more. The profiles with those sections in between are lofted again.
   */
  private guidedSections(f: LoftFeature, wires: any[], ns: V3[], doc: PartDoc, prev: Named | null, frames: Record<string, Frame>): any[] {
    const oc = this.oc;
    const guides = f.guides!.map(g => this.pathWire(g, doc, prev, frames));
    const cens = wires.map(w => this.wireCentre(w));
    let span = 0;
    for (let i = 1; i < cens.length; i++) span = Math.max(span, d3(cens[i], cens[0]));
    const tol = Math.max(1e-3, span * 1e-3);
    const dist = (a: any, b: any) => {
      const d = new oc.BRepExtrema_DistShapeShape_2(a, b, oc.Extrema_ExtFlag.Extrema_ExtFlag_MIN, oc.Extrema_ExtAlgo.Extrema_ExtAlgo_Grad, new oc.Message_ProgressRange_1());
      return d.IsDone() ? d : null;
    };
    for (const g of guides) for (const w of wires) {
      const d = dist(g, w);
      if (!d || d.Value() > tol) throw new FeatureError("E-LOFT-GUIDE", "Each guide curve must touch every profile.");
    }
    const samples = guides.map(g => {
      const ag = new oc.BRepAdaptor_CompCurve_2(g, false), a = ag.FirstParameter(), b = ag.LastParameter();
      const m = Math.max(400, 120 * this.sub(g, "EDGE").length), pts: V3[] = [];
      for (let k = 0; k <= m; k++) pts.push(this.xyz(ag.Value(a + ((b - a) * k) / m)));
      return pts;
    });
    // The free loft the sections are cut from.
    const free = new oc.BRepOffsetAPI_ThruSections(true, false, 1e-6);
    for (const w of wires) free.AddWire(w);
    free.CheckCompatibility(!f.connectors?.some(Boolean));
    free.Build(new oc.Message_ProgressRange_1());
    if (!free.IsDone()) throw new FeatureError("E-LOFT-FAIL", "The loft failed. Do the profiles twist, or cross each other?");
    const solid = free.Shape();
    const K = 5, out: any[] = [wires[0]];
    for (let i = 0; i + 1 < wires.length; i++) {
      const gap = sub3(cens[i + 1], cens[i]);
      const n0 = dot(ns[i], gap) >= 0 ? ns[i] : mul(ns[i], -1), n1 = dot(ns[i + 1], gap) >= 0 ? ns[i + 1] : mul(ns[i + 1], -1);
      for (let k = 1; k <= K; k++) {
        const t = k / (K + 1);
        const c0 = add(cens[i], mul(gap, t)), n = unit(add(mul(n0, 1 - t), mul(n1, t)));
        const sec = new oc.BRepAlgoAPI_Section_5(solid, new oc.gp_Pln_3(this.P(c0), this.D(n)), true);
        const list = new oc.TopTools_ListOfShape_1();
        for (const e of this.sub(sec.Shape(), "EDGE")) list.Append_1(e);
        const mw = new oc.BRepBuilderAPI_MakeWire_1();
        if (list.Size() > 0) mw.Add_3(list);
        if (list.Size() === 0 || !mw.IsDone()) throw new FeatureError("E-LOFT-FAIL", "The loft failed. Do the profiles twist, or cross each other?");
        const w = mw.Wire(), c = this.wireCentre(w);
        const u = unit(Math.abs(n[0]) < 0.9 ? cross(n, [1, 0, 0]) : cross(n, [0, 1, 0])), v = cross(n, u);
        const F: [number, number][] = [], G: [number, number][] = [];
        samples.forEach(pts => {
          let hit: V3 | null = null, best = Infinity;
          for (let j = 0; j + 1 < pts.length; j++) {
            const a = dot(sub3(pts[j], c), n), b = dot(sub3(pts[j + 1], c), n);
            if ((a <= 0 && b >= 0) || (a >= 0 && b <= 0)) {
              const s = Math.abs(a - b) < 1e-15 ? 0 : a / (a - b), p = add(pts[j], mul(sub3(pts[j + 1], pts[j]), s));
              if (d3(p, c) < best) { best = d3(p, c); hit = p; }
            }
          }
          if (!hit) throw new FeatureError("E-LOFT-GUIDE", "Each guide curve must run from the first profile to the last.");
          const d = dist(new oc.BRepBuilderAPI_MakeVertex(this.P(hit)).Vertex(), w);
          if (!d) throw new FeatureError("E-LOFT-FAIL", "The loft failed. Do the profiles twist, or cross each other?");
          const q = sub3(this.xyz(d.PointOnShape2(1)), c), h = sub3(hit, c);
          F.push([dot(q, u), dot(q, v)]);
          G.push([dot(h, u), dot(h, v)]);
        });
        // A = I + (G − F) F⁺ (for one guide, a uniform scale instead).
        let A = [[1, 0], [0, 1]];
        const ff = F.reduce((s, q) => s + q[0] * q[0] + q[1] * q[1], 0);
        if (!(ff > 1e-18)) throw new FeatureError("E-LOFT-GUIDE", "A guide curve meets the middle of the loft: the section would shrink to nothing.");
        if (F.length === 1) {
          const s = (F[0][0] * G[0][0] + F[0][1] * G[0][1]) / ff;
          A = [[s, 0], [0, s]];
        } else {
          const M = [[0, 0], [0, 0]];
          for (const q of F) { M[0][0] += q[0] * q[0]; M[0][1] += q[0] * q[1]; M[1][0] += q[1] * q[0]; M[1][1] += q[1] * q[1]; }
          const det = M[0][0] * M[1][1] - M[0][1] * M[1][0];
          const Mi = det > 1e-9 * ff * ff ? [[M[1][1] / det, -M[0][1] / det], [-M[1][0] / det, M[0][0] / det]] : [[1 / ff, 0], [0, 1 / ff]];
          for (let r = 0; r < 2; r++) for (let cc = 0; cc < 2; cc++) {
            let sum = 0;
            F.forEach((q, j) => { const pinv = q[0] * Mi[0][cc] + q[1] * Mi[1][cc]; sum += (G[j][r] - q[r]) * pinv; });
            A[r][cc] += sum;
          }
        }
        if (!(A[0][0] * A[1][1] - A[0][1] * A[1][0] > 1e-9)) throw new FeatureError("E-LOFT-GUIDE", "A guide curve meets the middle of the loft: the section would shrink to nothing.");
        const U = [u, v];
        const A3 = [0, 1, 2].map(r => [0, 1, 2].map(cc => (r === cc ? 1 : 0) + [0, 1].reduce((s, a) => s + [0, 1].reduce((s2, b) => s2 + U[a][r] * (A[a][b] - (a === b ? 1 : 0)) * U[b][cc], 0), 0)));
        const g = new oc.gp_GTrsf_1();
        for (let r = 0; r < 3; r++) for (let cc = 0; cc < 3; cc++) g.SetValue(r + 1, cc + 1, A3[r][cc]);
        const tr = [0, 1, 2].map(r => c[r] - (A3[r][0] * c[0] + A3[r][1] * c[1] + A3[r][2] * c[2]));
        g.SetTranslationPart(new oc.gp_XYZ_2(tr[0], tr[1], tr[2]));
        const moved = new oc.BRepBuilderAPI_GTransform_2(w, g, true).Shape();
        out.push(oc.TopoDS.Wire_1(moved));
      }
      out.push(wires[i + 1]);
    }
    return out;
  }

  /**
   * Loft with a centreline (FR-FT-082, P5): MakePipeShell along the centreline through every
   * profile in order, so the loft follows the path between them.
   */
  private loftAlong(f: LoftFeature, doc: PartDoc, prev: Named | null, frames: Record<string, Frame>): Named {
    const oc = this.oc;
    const spine = this.pathWire(f.centerline, doc, prev, frames);
    const mk = new oc.BRepOffsetAPI_MakePipeShell(spine);
    mk.SetMode_1(false);
    let firstEdges: [any, string][] = [];
    f.profiles.forEach((id, k) => {
      const { sk, frame } = this.sketchOf(id, doc, prev, frames, "the profile sketches");
      const { faces, edgeEnt } = this.profileFaces(sk, frame);
      if (faces.length !== 1) throw new FeatureError("E-LOFT-PROFILE", "Each loft profile must be one closed region.");
      if (k === 0) firstEdges = edgeEnt;
      mk.Add_1(oc.BRepTools.OuterWire(faces[0]), false, false);
    });
    mk.Build(new oc.Message_ProgressRange_1());
    if (!mk.IsDone()) throw new FeatureError("E-LOFT-FAIL", "The loft failed. Do the profiles sit across the centreline, in its order?");
    if (!mk.MakeSolid()) throw new FeatureError("E-LOFT-FAIL", "The loft did not close into a solid.");
    let shape = mk.Shape();
    if (this.volume(shape) < 0) shape = shape.Reversed();
    return this.applyTool(f, [this.nameSweep(mk, f.id, firstEdges, shape)], prev);
  }

  /**
   * Rib (FR-FT-062): the open chain thickened (a 2D region from open offsets for Normal to sketch, a
   * slab along the normal for Parallel to sketch), run out a long way, minus the body; the pieces
   * that touch the sketch and stop at the body are joined to it. The first direction that reaches
   * the body wins; `flip` tries the other one first.
   */
  private rib(f: RibFeature, doc: PartDoc, prev: Named | null, frames: Record<string, Frame>): Named {
    const oc = this.oc;
    if (!prev) throw new FeatureError("E-FT-NOBODY", "A rib needs a body to stand on.");
    const { sk, frame } = this.sketchOf(f.sketch, doc, prev, frames, "an open sketch");
    const p = sketchPath(sk);
    if (p.error) throw new FeatureError(p.error.code, p.error.message);
    if (p.closed) throw new FeatureError("E-RIB-OPEN", "A rib needs an open sketch: lines or arcs that do not close.");
    const t = f.thickness.v;
    if (!(t > 1e-6)) throw new FeatureError("E-FT-ZERO", "The thickness must be more than 0.");
    const mw = new oc.BRepBuilderAPI_MakeWire_1();
    for (const sg of p.segs) mw.Add_1(this.segEdge(sg, frame));
    if (!mw.IsDone()) throw new FeatureError("E-RIB-OPEN", "The rib's curves do not join end to end.");
    const w = mw.Wire();
    const [s0, s1] = f.side === "mid" ? [-t / 2, t / 2] : f.side === "other" ? [-t, 0] : [0, t];
    const big = this.size(prev.shape) * 3 + 100;
    const ends = (x: any): [V3, V3] => { const a = new oc.BRepAdaptor_CompCurve_2(x, false); return [this.xyz(a.Value(a.FirstParameter())), this.xyz(a.Value(a.LastParameter()))]; };
    const [a, b] = ends(w);
    const edges = (x: any) => this.sub(x, "EDGE");
    const named = (shape0: any): Named => { const shape = this.volume(shape0) < 0 ? shape0.Reversed() : shape0; const faces = this.sub(shape, "FACE"); return { shape, faces, names: faces.map((_, i) => `${f.id}:side:${i}`) }; };
    const fuseAll = (shapes: any[]) => {
      let out: Named = named(shapes[0]);
      for (const x of shapes.slice(1)) out = this.bool("fuse", out, named(x), f.id);
      return out;
    };
    let along: V3;
    const tool = (sgn: number): Named => {
      if (f.dir === "parallel") {
        // In the plane, square to the chord; thickness along the normal.
        along = mul(unit(cross(frame.n, add(b, mul(a, -1)))), sgn);
        const tr = new oc.gp_Trsf_1();
        tr.SetTranslation_1(this.V(mul(frame.n, s0)));
        const w0 = new oc.BRepBuilderAPI_Transform_2(w, tr, true).Shape();
        const solids = edges(w0).map(e => {
          const face = new oc.BRepPrimAPI_MakePrism_1(e, this.V(mul(along, big)), true, true).Shape();
          return new oc.BRepPrimAPI_MakePrism_1(face, this.V(mul(frame.n, s1 - s0)), true, true).Shape();
        });
        return fuseAll(solids);
      }
      // Normal to sketch: the region between two open offsets of the chain, run along the normal.
      along = mul(frame.n, sgn);
      const face = this.bandFace(p.segs, frame, [0, 0, 0], s0, s1, "E-RIB-FAIL", "The rib's thickness could not be offset from the sketch.").face;
      return named(new oc.BRepPrimAPI_MakePrism_1(face, this.V(mul(along, big)), true, true).Shape());
    };
    for (const sgn of f.flip ? [-1, 1] : [1, -1]) {
      let piece: Named;
      try { piece = this.bool("cut", tool(sgn), prev, f.id); } catch (e) { if (e instanceof FeatureError && e.code === "E-RIB-FAIL") throw e; continue; }
      const keep: any[] = [];
      for (const ex = new oc.TopExp_Explorer_2(piece.shape, oc.TopAbs_ShapeEnum.TopAbs_SOLID, oc.TopAbs_ShapeEnum.TopAbs_SHAPE); ex.More(); ex.Next()) {
        const s = oc.TopoDS.Solid_1(ex.Current());
        const dist = new oc.BRepExtrema_DistShapeShape_2(s, w, oc.Extrema_ExtFlag.Extrema_ExtFlag_MIN, oc.Extrema_ExtAlgo.Extrema_ExtAlgo_Grad, new oc.Message_ProgressRange_1());
        if (!dist.IsDone() || dist.Value() > 1e-4) continue;
        if (Math.max(this.reach(s, a, along!), this.reach(s, b, along!)) > big * 0.9) continue;
        keep.push(s);
      }
      if (!keep.length) continue;
      const faces: any[] = [], names: string[] = [];
      for (const s of keep) for (const x of this.sub(s, "FACE")) {
        const j = piece.faces.findIndex(g => g.IsSame(x));
        faces.push(x); names.push(j >= 0 ? piece.names[j] : `${f.id}:new:${names.length}`);
      }
      let rib: Named = { shape: keep[0], faces: this.sub(keep[0], "FACE"), names: [] };
      if (keep.length === 1) rib = { shape: keep[0], faces, names };
      else {
        const bb = new oc.BRep_Builder(), comp = new oc.TopoDS_Compound();
        bb.MakeCompound(comp);
        for (const s of keep) bb.Add(comp, s);
        rib = { shape: comp, faces, names };
      }
      const da = f.draft?.v ?? 0;
      if (Math.abs(da) > 1e-9) {
        // Rib draft (FR-FT-062): the walls along the growth taper about the sketch plane; faces lying on the body stay.
        if (f.dir !== "normal") throw new FeatureError("E-RIB-DRAFT", "Draft works on ribs normal to the sketch.");
        if (Math.abs(da) >= Math.PI / 4) throw new FeatureError("E-DRAFT-ANGLE", "The draft angle must be between 0° and 45°.");
        const walls = rib.faces.filter(x => {
          const pl = this.facePlane(x);
          if (pl && Math.abs(dot(pl.n, along!)) > 1e-6) return false;
          const c = this.centroid(x);
          return stateAt(oc, prev.shape, c, 1e-6) !== "on";
        });
        rib = this.applyDraft(rib, walls, along!, f.draftOut ? -da : da, frame.o, f.id);
      }
      this.tools.set(f.id, [{ shape: rib, op: "fuse" }]);
      return this.joinFlush(this.bool("fuse", prev, rib, f.id), f.id, prev);
    }
    throw new FeatureError("E-RIB-MISS", "The rib does not reach the body. Does the sketch sit next to the part, or should the direction flip?");
  }

  /**
   * Split line (FR-FT-084): the sketch's curves run out both ways along its normal into sheets; their
   * sections with the picked faces (or the whole body) split those faces with BRepFeat_SplitShape.
   * The pieces keep the face's name (their hints tell them apart).
   */
  private splitLine(f: SplitFeature, doc: PartDoc, prev: Named | null, frames: Record<string, Frame>): Named {
    const oc = this.oc;
    if (!prev) throw new FeatureError("E-FT-NOBODY", "There is no body to split yet.");
    const { sk, frame } = this.sketchOf(f.sketch, doc, prev, frames, "a sketch to project");
    const segs = sketchCurves(sk);
    if (!segs.length) throw new FeatureError("E-SPL-EMPTY", "The sketch has no curves to project.");
    const big = this.size(prev.shape) * 2 + 100;
    const bb = new oc.BRep_Builder(), sheets = new oc.TopoDS_Compound();
    bb.MakeCompound(sheets);
    for (const sg of segs) {
      const e = this.segEdge(sg, frame, mul(frame.n, -big));
      bb.Add(sheets, new oc.BRepPrimAPI_MakePrism_1(e, this.V(mul(frame.n, 2 * big)), false, true).Shape());
    }
    const targets = f.faces.length ? f.faces.map(r => this.resolveFace(prev, r)) : [prev.shape];
    const seq = new oc.TopTools_SequenceOfShape_1();
    for (const tgt of targets) {
      const sec = new oc.BRepAlgoAPI_Section_3(tgt, sheets, false);
      sec.ComputePCurveOn1(true);
      sec.Approximation(true);
      sec.Build(new oc.Message_ProgressRange_1());
      if (!sec.IsDone()) throw new FeatureError("E-SPL-FAIL", "The sketch could not be projected onto the faces.");
      for (const e of this.sub(sec.Shape(), "EDGE")) seq.Append_1(e);
    }
    if (!seq.Length()) throw new FeatureError("E-SPL-MISS", "The projected sketch does not cross the faces.");
    const sp = new oc.BRepFeat_SplitShape_2(prev.shape);
    sp.Add_1(seq);
    sp.Build(new oc.Message_ProgressRange_1());
    if (!sp.IsDone()) throw new FeatureError("E-SPL-FAIL", "The faces could not be split.");
    const out = this.carry(sp, [prev], sp.Shape(), f.id);
    if (out.faces.length === prev.faces.length) throw new FeatureError("E-SPL-MISS", "The projected sketch does not cross the faces.");
    return out;
  }

  /** Imported body (FR-FT-130): read the BREP text; with `heal`, sew and fix it (FR-FT-131). A body already there stays: this is another body. */
  private importBody(f: ImportFeature, prev: Named | null, frames: Record<string, Frame>): Named {
    const oc = this.oc;
    if (!f.brep) throw new FeatureError("E-IMP-EMPTY", "The imported body has no geometry.");
    // The body as read (and healed) is kept: moving it, or a changed mate, does not read it again.
    const key = f.heal ? f.tol?.v ?? 0.1 : -1;
    let got = this.imports.get(f.id);
    if (!got || got.brep !== f.brep || got.key !== key) {
      const path = `/imp-${f.id}.brep`;
      oc.FS.writeFile(path, f.brep);
      let shape = new oc.TopoDS_Shape();
      const ok = oc.BRepTools.Read_2(shape, path, new oc.BRep_Builder(), new oc.Message_ProgressRange_1());
      oc.FS.unlink(path);
      if (!ok || shape.IsNull()) throw new FeatureError("E-IMP-READ", "The imported body could not be read.");
      if (f.heal) shape = this.healShape(shape, f.tol?.v ?? 0.1, false).shape;
      this.imports.set(f.id, got = { brep: f.brep, key, shape, report: this.warning });
    } else if (got.report) this.warning = got.report;
    const faces = this.sub(got.shape, "FACE");
    const named = f.names?.length === faces.length ? f.names : null;
    const mine: Named = { shape: got.shape, faces, names: faces.map((_, i) => `${f.id}:${named ? named[i] : `f${i}`}`) };
    const put = this.placeImport(f, mine, prev, frames);
    return prev ? this.compoundOf([prev, put]) : put;
  }

  /** Insert part: the body moved to where its mates hold it, solved from the stored place. */
  private placeImport(f: ImportFeature, mine: Named, prev: Named | null, frames: Record<string, Frame>): Named {
    const oc = this.oc, tf0 = f.tf?.length === 12 && f.tf.every(Number.isFinite) ? f.tf : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
    const mates: PlacedMate[] = [], lost: string[] = [];
    for (const m of f.mates ?? []) {
      if (!m.a || !m.b) continue;
      try { mates.push({ m, ga: mateGeo(this.planeRefGeo({ ...m.a, how: "coincident" }, mine, {})), gb: mateGeo(this.planeRefGeo({ ...m.b, how: "coincident" }, prev, frames)) }); }
      catch (e) { if (!(e instanceof FeatureError)) throw e; lost.push(m.id); }
    }
    const box = new oc.Bnd_Box_1();
    oc.BRepBndLib.Add(mine.shape, box, false);
    const lo = this.xyz(box.CornerMin()), hi = this.xyz(box.CornerMax());
    const at = { ...placeByMates(mates, tf0, { centre: mul(add(lo, hi), 0.5), size: Math.max(d3(lo, hi), prev ? this.size(prev.shape) : 0) || 100 }), lost };
    this.placed.set(f.id, at);
    const name = (id: string) => String((f.mates ?? []).findIndex(m => m.id === id) + 1);
    if (at.bad.length) this.warning = `These mates cannot hold together, so the body was not moved: ${at.bad.map(name).join(", ")}.`;
    else if (lost.length) this.warning = `The face, edge or plane of these mates is gone: ${lost.map(name).join(", ")}.`;
    if (at.tf.every((v, i) => Math.abs(v - (i % 5 === 0 ? 1 : 0)) < 1e-14)) return mine;
    const trsf = new oc.gp_Trsf_1(), t = at.tf;
    trsf.SetValues(t[0], t[1], t[2], t[3], t[4], t[5], t[6], t[7], t[8], t[9], t[10], t[11]);
    const shape = new oc.BRepBuilderAPI_Transform_2(mine.shape, trsf, true).Shape();
    return { shape, faces: this.sub(shape, "FACE"), names: mine.names };
  }

  /**
   * Check and heal (FR-FT-131): sew faces closer than `tol`, run ShapeFix_Shape, turn closed shells
   * outside solids into solids and optionally merge faces lying on one surface. The report (free
   * edges, validity and solid count before and after) goes in the warning, which `statusText` translates.
   */
  private healShape(shape: any, tol: number, unify: boolean): { shape: any } {
    const oc = this.oc;
    if (!(tol > 0)) throw new FeatureError("E-FT-ZERO", "The tolerance must be more than 0.");
    const before = this.freeEdges(shape, 1e-6);
    const valid0 = new oc.BRepCheck_Analyzer(shape, true, false).IsValid_2();
    const sew = new oc.BRepBuilderAPI_Sewing(tol, true, true, true, false);
    sew.Add(shape);
    sew.Perform(new oc.Message_ProgressRange_1());
    let healed = sew.SewedShape();
    const fix = new oc.ShapeFix_Shape_2(healed);
    fix.SetPrecision(Math.min(tol, 1e-4));
    fix.SetMaxTolerance(tol);
    fix.Perform(new oc.Message_ProgressRange_1());
    healed = fix.Shape();
    // Closed shells outside solids become solids.
    const bb = new oc.BRep_Builder(), comp = new oc.TopoDS_Compound();
    bb.MakeCompound(comp);
    for (const ex = new oc.TopExp_Explorer_2(healed, oc.TopAbs_ShapeEnum.TopAbs_SOLID, oc.TopAbs_ShapeEnum.TopAbs_SHAPE); ex.More(); ex.Next()) bb.Add(comp, ex.Current());
    for (const ex = new oc.TopExp_Explorer_2(healed, oc.TopAbs_ShapeEnum.TopAbs_SHELL, oc.TopAbs_ShapeEnum.TopAbs_SOLID); ex.More(); ex.Next()) {
      const sh = oc.TopoDS.Shell_1(ex.Current());
      if (oc.BRep_Tool.IsClosed_1(sh)) {
        let solid = new oc.ShapeFix_Solid_1().SolidFromShell(sh);
        if (this.volume(solid) < 0) solid = solid.Reversed();
        bb.Add(comp, solid);
      } else bb.Add(comp, sh);
    }
    let out: any = comp;
    if (unify) {
      const un = new oc.ShapeUpgrade_UnifySameDomain_2(out, true, true, false);
      try { un.Build(); out = un.Shape(); } catch { /* keep the faces as they are */ }
    }
    const after = this.freeEdges(out, 1e-6);
    const valid1 = new oc.BRepCheck_Analyzer(out, true, false).IsValid_2();
    this.warning = `Check and heal: ${before} free edges before, ${after} after; ${valid0 ? "valid" : "not valid"} before, ${valid1 ? "valid" : "not valid"} after; ${this.solids(out)} solid bodies.`;
    return { shape: out };
  }

  /**
   * Check and heal as a feature (FR-FT-131): the whole body healed, faces keeping their names where
   * they are the same or (rebuilt by the healing) have the same centroid; merged faces take the name
   * of the largest face they cover.
   */
  private heal(f: HealFeature, prev: Named | null): Named {
    if (!prev) throw new FeatureError("E-FT-NOBODY", "There is no body to check.");
    const { shape } = this.healShape(prev.shape, f.tol.v, !!f.unify);
    const oc = this.oc;
    const area = (x: any) => { const g = new oc.GProp_GProps_1(); oc.BRepGProp.SurfaceProperties_1(x, g, false, false); return g.Mass(); };
    const old = prev.faces.map((x, i) => ({ x, name: prev.names[i], c: this.centroid(x), a: area(x) }));
    const faces = this.sub(shape, "FACE");
    let k = 0;
    const names = faces.map(x => {
      const same = old.find(o => o.x.IsSame(x));
      if (same) return same.name;
      const c = this.centroid(x), tol = 1e-3 * (1 + this.size(x));
      let best: typeof old[number] | null = null;
      for (const o of old) if (d3(o.c, c) < tol && (!best || d3(o.c, c) < d3(best.c, c))) best = o;
      if (best) return best.name;
      // A merged face: the largest old face whose centroid lies on it.
      const on = (p: V3) => {
        const d = new oc.BRepExtrema_DistShapeShape_2(new oc.BRepBuilderAPI_MakeVertex(this.P(p)).Vertex(), x, oc.Extrema_ExtFlag.Extrema_ExtFlag_MIN, oc.Extrema_ExtAlgo.Extrema_ExtAlgo_Grad, new oc.Message_ProgressRange_1());
        return d.IsDone() && d.Value() < tol;
      };
      const inside = old.filter(o => on(o.c)).sort((a, b) => b.a - a.a);
      return inside[0]?.name ?? `${f.id}:new:${k++}`;
    });
    return { shape, faces, names };
  }

  /** Edges on one face only (gaps and open boundaries), counted by a sewing pass that joins nothing new. */
  private freeEdges(shape: any, tol: number): number {
    const sew = new this.oc.BRepBuilderAPI_Sewing(tol, true, true, true, false);
    sew.Add(shape);
    sew.Perform(new this.oc.Message_ProgressRange_1());
    return sew.NbFreeEdges();
  }

  // ---------- multibody (FRS 9.10) ----------

  /** The solids of a body, each with the body's face names. */
  /**
   * Structural analysis of a multibody part (FRS-structural SA2): the solids joined wherever they touch,
   * as one piece of material ("bonded"). Faces keep their names; a face wholly in a contact is gone.
   * `parts` = solids of `body`, `solids` = pieces left (more than 1: some bodies touch nothing).
   */
  bonded(body: Named): { body: Named; parts: number; solids: number } {
    const list = this.bodyList(body);
    if (list.length < 2) return { body, parts: list.length, solids: list.length };
    let fused = this.fuseAll(list, "bond");
    let solids = this.bodyList(fused).length;
    if (solids > 1) {
      // bodies a hair apart (a sketch that ends 2e-5 mm short of the other body) are touching for an analysis
      try {
        const near = this.fuseAll(list, "bond", BOND_GAP);
        const n = this.bodyList(near).length;
        if (n < solids) { fused = near; solids = n; }
      } catch { /* as joined without the gap */ }
    }
    return { body: fused, parts: list.length, solids };
  }

  private bodyList(body: Named): Named[] {
    const oc = this.oc, out: Named[] = [];
    for (const ex = new oc.TopExp_Explorer_2(body.shape, oc.TopAbs_ShapeEnum.TopAbs_SOLID, oc.TopAbs_ShapeEnum.TopAbs_SHAPE); ex.More(); ex.Next()) {
      const solid = oc.TopoDS.Solid_1(ex.Current());
      const faces = this.sub(solid, "FACE");
      out.push({ shape: solid, faces, names: faces.map((x, i) => { const j = body.faces.findIndex(g => g.IsSame(x)); return j >= 0 ? body.names[j] : `?:${i}`; }) });
    }
    return out;
  }

  /**
   * The Bodies folder (FR-BODY-001): each solid with a stable key (the id of the earliest feature that
   * named one of its faces, `#k` for later bodies of the same feature), a face to name it by, and its
   * volume. One solid is the whole body as it is (no face matching needed).
   */
  bodyInfo(body: Named, doc: PartDoc): { key: string; ref: FaceRef; volume: number; part: Named }[] {
    const n = this.solids(body.shape);
    if (!n) return [];
    const parts = n === 1 ? [body] : this.bodyList(body);
    const order = new Map(doc.features.map((f, i) => [f.id, i]));
    const seen = new Map<string, number>();
    return parts.map(part => {
      let best = "", bi = Infinity;
      for (const nm of part.names) { const id = nm.split(":")[0], i = order.get(id) ?? Infinity; if (i < bi) { bi = i; best = id; } }
      const k = seen.get(best) ?? 0;
      seen.set(best, k + 1);
      const j = part.names.findIndex(x => x.startsWith(`${best}:`));
      const face = part.faces[Math.max(0, j)];
      return { key: k ? `${best}#${k + 1}` : best, ref: { name: part.names[Math.max(0, j)], hint: this.centroid(face) }, volume: this.volume(part.shape), part };
    });
  }

  /** The bodies that are shown, back into one shape for the view. */
  shownBodies(parts: Named[]): Named { return this.compoundOf(parts); }

  /** A body as BREP text (Insert part, FR-BODY-005: another part's result kept in this one). */
  /**
   * Feature recognition (FR-FT-102): round holes in the body at the end of the document. A hole is a
   * set of cylinder faces (material outside) on one axis, open on a flat face square to it at one end
   * (blind, with a flat or 118° drilled bottom) or both (through). The faces to fill come back with,
   * for each hole, its plane (the opening face, as it is after the fill) and centre in that frame.
   */
  recognizeHoles(doc: PartDoc): { faces: FaceRef[]; holes: RecognizedHole[]; sinks?: string[]; cuts?: Feature[] } {
    const oc = this.oc;
    const r = this.evaluate(doc);
    const body = r.body;
    if (!body) return { faces: [], holes: [] };
    const tol = Math.max(1e-4, this.size(body.shape) * 1e-6);
    type Cyl = { i: number; o: V3; d: V3; r: number; v0: number; v1: number; du: number };
    type Pln = { i: number; o: V3; n: V3 };
    type Cone = { i: number; o: V3; d: V3; ends: V3[] };
    const cyls: Cyl[] = [], plns: Pln[] = [], cones: Cone[] = [];
    // Material outside a round face: its normal points at the axis.
    const hollow = (ad: any, face: any, o: V3, d: V3): boolean => {
      const u = (ad.FirstUParameter() + ad.LastUParameter()) / 2, v = (ad.FirstVParameter() + ad.LastVParameter()) / 2;
      const pp = new oc.gp_Pnt_1(), du = new oc.gp_Vec_1(), dv = new oc.gp_Vec_1();
      ad.D1(u, v, pp, du, dv);
      let n = unit(cross(this.xyz(du), this.xyz(dv)));
      if (face.Orientation_1() === oc.TopAbs_Orientation.TopAbs_REVERSED) n = mul(n, -1);
      const rel = sub3(this.xyz(pp), o), radial = sub3(rel, mul(d, dot(rel, d)));
      return dot(n, radial) < 0;
    };
    body.faces.forEach((face, i) => {
      const ad = new oc.BRepAdaptor_Surface_2(face, true);
      const ty = ad.GetType();
      if (ty === oc.GeomAbs_SurfaceType.GeomAbs_Cylinder) {
        const c = ad.Cylinder(), ax = c.Axis();
        const o = this.xyz(ax.Location()), d = unit(this.xyz(ax.Direction()));
        if (!hollow(ad, face, o, d)) return;
        const vs = [ad.FirstVParameter(), ad.LastVParameter()];
        cyls.push({ i, o, d, r: c.Radius(), v0: Math.min(...vs), v1: Math.max(...vs), du: Math.abs(ad.LastUParameter() - ad.FirstUParameter()) });
      } else if (ty === oc.GeomAbs_SurfaceType.GeomAbs_Plane) {
        plns.push({ i, o: this.xyz(ad.Plane().Location()), n: this.faceNormalAt(face) });
      } else if (ty === oc.GeomAbs_SurfaceType.GeomAbs_Cone) {
        const ax = ad.Cone().Axis();
        const o = this.xyz(ax.Location()), d = unit(this.xyz(ax.Direction()));
        if (!hollow(ad, face, o, d)) return;
        const u = ad.FirstUParameter();
        cones.push({ i, o, d, ends: [ad.FirstVParameter(), ad.LastVParameter()].map(v => this.xyz(ad.Value(u, v))) });
      }
    });
    const onAxis = (p: V3, o: V3, d: V3) => { const q = sub3(p, o); return Math.hypot(...sub3(q, mul(d, dot(q, d)))) < tol * 10; };
    // Group the cylinder faces of one hole (a full round is often two half faces).
    const groups: { o: V3; d: V3; r: number; lo: number; hi: number; faces: number[]; du: number }[] = [];
    for (const c of cyls) {
      const g = groups.find(g => Math.abs(g.r - c.r) < tol * 10 && Math.abs(Math.abs(dot(g.d, c.d)) - 1) < 1e-6 && onAxis(c.o, g.o, g.d));
      const s = (v: number) => dot(sub3(add(c.o, mul(c.d, v)), g ? g.o : c.o), g ? g.d : c.d);
      const a = s(c.v0), b = s(c.v1);
      if (g) { g.lo = Math.min(g.lo, a, b); g.hi = Math.max(g.hi, a, b); g.faces.push(c.i); g.du += c.du; }
      else groups.push({ o: c.o, d: c.d, r: c.r, lo: Math.min(a, b), hi: Math.max(a, b), faces: [c.i], du: c.du });
    }
    type Found = { faces: number[]; open: number; at: V3; end: "blind" | "through"; depth: number; flat: boolean; r: number;
      d: V3; floor?: number; caps: number[]; cs?: { dia: number; angle: number; faces: number[] }; cb?: { dia: number; depth: number } };
    const found: Found[] = [], crossH: { faces: number[]; o: V3; d: V3; r: number }[] = [];
    const crossB: { faces: number[]; at: V3; d: V3; r: number; depth: number; flat: boolean }[] = [];
    for (const g of groups) {
      const at = (s: number): V3 => add(g.o, mul(g.d, s));
      // A flat face square to the axis through a point, facing `out`; of coplanar ones (the floors of two
      // counterbores side by side) the one that reaches the hole's rim there.
      const side = unit(Math.abs(g.d[0]) < 0.9 ? cross(g.d, [1, 0, 0]) : cross(g.d, [0, 1, 0]));
      const plane = (P: V3, out: V3, rim = g.r) => {
        const ps = plns.filter(p => Math.abs(dot(sub3(P, p.o), p.n)) < tol * 10 && dot(p.n, out) > 1 - 1e-6);
        if (ps.length < 2) return ps[0];
        const v = new oc.BRepBuilderAPI_MakeVertex(this.P(add(P, mul(side, rim)))).Vertex();
        const gap = (p: Pln) => {
          const d = new oc.BRepExtrema_DistShapeShape_2(v, body.faces[p.i], oc.Extrema_ExtFlag.Extrema_ExtFlag_MIN, oc.Extrema_ExtAlgo.Extrema_ExtAlgo_Grad, new oc.Message_ProgressRange_1());
          return d.IsDone() ? d.Value() : Infinity;
        };
        const best = ps.map(p => ({ p, d: gap(p) })).sort((a, b) => a.d - b.d)[0];
        return best.d < tol * 10 ? best.p : undefined;
      };
      // The cone faces on this axis, each end as (position along the axis, radius).
      const conesHere = cones.filter(c => Math.abs(Math.abs(dot(c.d, g.d)) - 1) < 1e-6 && onAxis(c.o, g.o, g.d)).map(c => ({
        i: c.i, ends: c.ends.map(p => { const q = sub3(p, g.o), s = dot(q, g.d); return { s, r: Math.hypot(...sub3(q, mul(g.d, s))) }; }),
      }));
      // What closes the hole at one end (s, going out along sign): open on a face, a countersink up to a face, a flat floor or a drill point.
      const endAt = (s: number, sign: number) => {
        const out = mul(g.d, sign);
        const cap = plane(at(s), out);
        if (cap) return { kind: "open" as const, s, cap: cap.i, faces: [] as number[] };
        for (const c of conesHere) {
          const k = c.ends.findIndex(e => Math.abs(e.s - s) < tol * 10 && Math.abs(e.r - g.r) < tol * 10);
          if (k < 0) continue;
          const w = c.ends[1 - k], h = (w.s - s) * sign;
          // A round cone often comes as two half faces: take every face of the same cone.
          const near = (e: { s: number; r: number }, f: { s: number; r: number }) => Math.abs(e.s - f.s) < tol * 10 && Math.abs(e.r - f.r) < tol * 10;
          const faces = conesHere.filter(x => x.ends.some(e => near(e, c.ends[k])) && x.ends.some(e => near(e, w))).map(x => x.i);
          if (h > tol && w.r > g.r + tol) {
            const top = plane(at(w.s), out, w.r);
            if (top) return { kind: "open" as const, s: w.s, cap: top.i, faces, cs: { dia: 2 * w.r, angle: 2 * Math.atan2(w.r - g.r, h), faces } };
          } else if (h > tol && w.r < tol * 10) return { kind: "drill" as const, s, faces };
        }
        const floor = plane(at(s), mul(out, -1));
        if (floor) return { kind: "floor" as const, s, floor: floor.i, faces: [floor.i] };
        return null;
      };
      const e0 = endAt(g.lo, -1), e1 = endAt(g.hi, 1);
      if (!e0 || !e1) {
        // A hole right through that comes out on a curved face (a cross hole in a shaft): a full round
        // whose ends are both outside the body, each either curved or plainly open on a flat face.
        const plainOr = (e: typeof e0) => !e || (e.kind === "open" && !e.cs);
        const out = (s: number) => stateAt(oc, body.shape, at(s), 1e-7) === "out";
        const eps = Math.max(tol * 100, g.r * 1e-3);
        if (plainOr(e0) && plainOr(e1) && Math.abs(g.du - 2 * Math.PI) < 1e-6 && out(g.lo - eps) && out(g.hi + eps))
          crossH.push({ faces: g.faces, o: g.o, d: g.d, r: g.r });
        // A blind cross hole: it comes out on a curved face at one end and stops at a flat floor or a drill
        // point at the other. It is drilled from the plane square to it through the farthest point of its rim
        // (the plane tangent to a shaft), so a reference plane carries it.
        const [shut, bare] = !e0 ? [e1, -1] : [e0, 1];
        if ((!e0 !== !e1) && shut && (shut.kind === "floor" || shut.kind === "drill") && Math.abs(g.du - 2 * Math.PI) < 1e-6) {
          // The face's parameter range is loose: measure the rim's farthest point from the edges.
          const s = bare * Math.max(...g.faces.map(i => this.reachAlong(body.faces[i], g.o, mul(g.d, bare))));
          if (out(s + bare * eps)) crossB.push({ faces: [...g.faces, ...shut.faces], at: at(s), d: mul(g.d, -bare), r: g.r, depth: Math.abs(shut.s - s), flat: shut.kind === "floor" });
        }
        continue;
      }
      if (e0.kind === "open" && e1.kind === "open") {
        // Through: it opens on the countersunk end, else the lower one.
        const [a, b] = e1.cs && !e0.cs ? [e1, e0] : [e0, e1];
        found.push({ faces: [...g.faces, ...a.faces, ...b.faces], open: a.cap, at: at(a.s), end: "through", depth: Math.abs(b.s - a.s), flat: true, r: g.r,
          d: g.d, caps: [a.cap, b.cap], ...(a.cs ? { cs: a.cs } : {}) });
        continue;
      }
      const a = e0.kind === "open" ? e0 : e1.kind === "open" ? e1 : null, b = a === e0 ? e1 : e0;
      if (!a || a.kind !== "open" || b.kind === "open") continue;
      found.push({ faces: [...g.faces, ...a.faces, ...b.faces], open: a.cap, at: at(a.s), end: "blind", depth: Math.abs(b.s - a.s), flat: b.kind === "floor", r: g.r,
        d: g.d, caps: [a.cap], ...(b.kind === "floor" ? { floor: b.floor } : {}), ...(a.cs ? { cs: a.cs } : {}) });
    }
    // Counterbores: a wider flat-bottomed hole whose floor is where a narrower one on its axis opens.
    for (const A of [...found]) {
      if (A.end !== "blind" || A.floor === undefined || A.cs || A.cb) continue;
      const B = found.find(h => h !== A && !h.cs && !h.cb && h.r < A.r - tol && h.caps.includes(A.floor!) && Math.abs(Math.abs(dot(h.d, A.d)) - 1) < 1e-6 && onAxis(h.at, A.at, A.d));
      if (!B) continue;
      found.splice(found.indexOf(B), 1);
      const far = B.end === "through" ? B.caps.find(c => c !== A.floor) : undefined;
      found.splice(found.indexOf(A), 1, { ...A, faces: [...A.faces, ...B.faces], end: B.end, depth: A.depth + B.depth, flat: B.flat, r: B.r,
        floor: B.floor, caps: far !== undefined ? [A.open, far] : [A.open], cb: { dia: 2 * A.r, depth: A.depth } });
    }
    // A face another hole fills cannot hold a hole.
    const filled = new Set(found.flatMap(h => h.faces));
    const keep = found.filter(h => !filled.has(h.open));
    const upto = doc.features.slice(0, doc.rollback ?? doc.features.length);
    const ref = (i: number): FaceRef => ({ name: body.names[i], hint: this.centroid(body.faces[i]) });
    // Cross holes come back as a circle on the standard plane square to the hole, cut Through All both
    // ways (other CAD apps' recognition makes them cut-extrudes too); one is kept only when it gives the same volume.
    const v0 = crossH.length || crossB.length ? this.volume(body.shape) : 0;
    const cuts: Feature[] = [], crossFaces: FaceRef[] = [];
    const tryPair = (pair: Feature[], fs: FaceRef[]) => {
      try {
        const r = this.evaluate({ ...doc, rollback: null, features: [...upto, { id: "__cross", type: "delface", name: "", faces: fs } as Feature, ...pair] });
        if (!r.body || r.statuses.slice(-(pair.length + 1)).some(x => x.ok === false)) return;
        const same = Math.abs(this.volume(r.body.shape) - v0) <= 1e-6 * Math.abs(v0) + 1e-9 || this.sameVolume(r.body.shape, body.shape);
        if (!same) return;
      } catch { return; }
      cuts.push(...pair);
      crossFaces.push(...fs);
    };
    const newId = () => `f_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
    const frames: Record<string, Frame> = {};
    const squareTo = (d: V3) => this.squarePlane(d, body, frames);
    // Blind cross holes: a reference plane offset from the plane square to the hole, through the rim's
    // farthest point, and a Hole feature on it (reversed when it runs along the plane's normal).
    for (const c of crossB) {
      const sq = squareTo(c.d);
      if (!sq) continue;
      const F = sq.fr, h = dot(sub3(c.at, F.o), F.n), pid = newId();
      const q = sub3(c.at, F.o);
      const pair: Feature[] = [...sq.feats,
        { id: pid, type: "plane", name: "", base: sq.ref, mode: "offset", offset: { v: Math.abs(h) }, ...(h < 0 ? { flip: true } : {}) } as Feature,
        { id: `${pid}h`, type: "hole", name: "", plane: { plane: pid }, pts: [[dot(q, F.x), dot(q, F.y)]], kind: "simple", diameter: { v: 2 * c.r }, end: "blind",
          depth: { v: c.depth }, ...(c.flat ? { flat: true } : {}), ...(dot(c.d, F.n) > 0 ? { flip: true } : {}) } as Feature];
      tryPair(pair, c.faces.map(ref));
    }
    for (const c of crossH) {
      const sq = squareTo(c.d);
      if (!sq) continue;
      const F = sq.fr, q = sub3(c.o, F.o), sid = newId();
      const pair: Feature[] = [...sq.feats,
        { id: sid, type: "sketch", name: "", plane: sq.ref, rels: [], dims: [], ents: [{ id: `${sid}c`, t: "point", x: dot(q, F.x), y: dot(q, F.y) }, { id: `${sid}k`, t: "circle", c: `${sid}c`, r: c.r }] } as Feature,
        { id: `${sid}x`, type: "extrude", name: "", sketch: sid, op: "cut", end: "through2", depth: { v: 10 } } as Feature];
      tryPair(pair, c.faces.map(ref));
    }
    if (!keep.length) return cuts.length ? { faces: crossFaces, holes: [], cuts } : { faces: [], holes: [] };
    const faces = [...keep.flatMap(h => h.faces.map(ref)), ...crossFaces];
    // The planes are measured after the fill, which is what the hole features will be built on.
    const del: Feature = { id: "__recog", type: "delface", name: "", faces };
    const after = this.evaluate({ ...doc, rollback: null, features: [...upto, del] });
    if (after.statuses.at(-1)?.ok === false || !after.body) return { faces: [], holes: [] };
    const holes: RecognizedHole[] = keep.map(h => {
      const plane: PlaneRef = { face: { name: body.names[h.open], hint: h.at } };
      const fr = this.planeFrame(plane, after.body, after.frames);
      const q = sub3(h.at, fr.o);
      return { plane, pt: [dot(q, fr.x), dot(q, fr.y)], diameter: 2 * h.r, end: h.end, depth: h.depth, flat: h.flat, ...(h.cb ? { cb: h.cb } : {}), ...(h.cs ? { cs: { dia: h.cs.dia, angle: h.cs.angle } } : {}) };
    });
    // The countersink cones, so Recognize Features does not take them for chamfers first.
    return { faces, holes, sinks: keep.flatMap(h => h.cs ? h.cs.faces.map(i => body.names[i]) : []), ...(cuts.length ? { cuts } : {}) };
  }

  /**
   * Feature recognition (FR-FT-102): fillets and chamfers on the body at the end of the document. A
   * fillet is a cylinder face (straight edge) or a torus face (round edge) tangent to its neighbour
   * across each of its two long edges; a chamfer is a narrow flat face leaning the same way against
   * the two faces along its long edges. Corner patches (spheres) between fillets go with them. A find
   * counts only when deleting the faces and making the fillets and chamfers again gives the same solid.
   * A blend that runs over another one (a fillet round a filleted corner) is found first; the one under
   * it comes in the next round, on the body without the first. The features come back in the order
   * to add them: the Delete Faces of each round, then the blends from the last round to the first.
   */
  recognizeBlends(doc: PartDoc, skip: string[] = []): Feature[] {
    const rounds: RecognizedBlends[] = [];
    const upto = doc.features.slice(0, doc.rollback ?? doc.features.length);
    const id = () => `f_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
    const at = (fs: Feature[]): PartDoc => ({ ...doc, rollback: null, features: [...upto, ...fs] });
    const dels: Feature[] = [];
    for (let k = 0; k < 8; k++) {
      const r = this.blendRound(at(dels), skip);
      if (!r.faces.length) break;
      rounds.push(r);
      dels.push({ id: id(), type: "delface", name: "", faces: r.faces } as Feature);
    }
    if (rounds.length < 2) return rounds.length ? [dels[0], ...this.blendFeatures(rounds[0], id)] : [];
    // The blends go back on from the last round to the first. A blend of an earlier round may end on a
    // face a later round deleted and made again under another name: its edges are found again by place.
    const start = this.evaluate(at([])).body;
    if (!start) return [];
    const v0 = this.volume(start.shape), tol = Math.max(1e-4, this.size(start.shape) * 1e-6) * 100;
    const out = [...dels];
    for (let k = rounds.length - 1; k >= 0; k--) {
      const body = this.evaluate(at(out)).body;
      if (!body) return [];
      const es = this.sub(body.shape, "EDGE").map(e => ({ e, m: this.edgeMid(e) }));
      const again = (r: EdgeRef, first?: V3): EdgeRef | null => {
        let best: typeof es[0] | null = null, bd = tol;
        for (const x of es) { const d = d3(x.m, r.hint!); if (d < bd) { bd = d; best = x; } }
        const names = best ? this.edgeKey(body, best.e).split("|") : [];
        if (names.length !== 2) return null;
        // A two-distance chamfer measures its first distance on the first face: keep that face first.
        if (first) {
          const lean = (n: string) => { const i = body.names.indexOf(n); return i < 0 ? -2 : dot(this.normalNear(body.faces[i], best!.m), first); };
          if (lean(names[1]) > lean(names[0])) names.reverse();
        }
        return { faces: [names[0], names[1]], hint: best!.m };
      };
      const r = rounds[k];
      const fix = <T extends { edges: EdgeRef[]; first?: V3[] }>(g: T): T => ({ ...g, edges: g.edges.map((e, n) => { const a = again(e, g.first?.[n]); return a && { ...e, ...a }; }).filter((x): x is EdgeRef => !!x) });
      const fixed: RecognizedBlends = { faces: r.faces, fillets: r.fillets.map(fix), chamfers: r.chamfers.map(fix) };
      if ([...fixed.fillets, ...fixed.chamfers].some((g, n) => g.edges.length !== [...r.fillets, ...r.chamfers][n].edges.length)) return [];
      out.push(...this.blendFeatures(fixed, id));
    }
    const fin = this.evaluate(at(out));
    if (!fin.body || fin.statuses.slice(-out.length).some(s => s.ok === false)) return [];
    return Math.abs(this.volume(fin.body.shape) - v0) <= 1e-6 * Math.abs(v0) + 1e-9 ? out : [];
  }

  /**
   * Feature recognition (FR-FT-102): prismatic pockets and bosses on the body at the end of the document.
   * An inner loop of a flat face whose side faces all run square to it (flat faces and cylinders along the
   * normal) is a cut when the sides go into the material, down to a flat floor (blind) or out through a
   * face on the other side (through all), and a boss when they stand up to a flat top. The faces are
   * removed with Delete Face and each loop comes back as a sketch on the face with an Extrude. Round
   * pockets are left to Recognize Holes. A find counts only when the body comes back with the same volume.
   */
  recognizeExtrudes(doc: PartDoc, base = true): Feature[] {
    const upto = doc.features.slice(0, doc.rollback ?? doc.features.length);
    const at = (fs: Feature[]): PartDoc => ({ ...doc, rollback: null, features: [...upto, ...fs] });
    // A pocket in the floor of another pocket (or in a boss) comes off first; the one around it is found in the
    // next round, on the body without it. They go back on from the last round to the first.
    // Keyways in a shaft have no flat face to sketch on: they come off first and go back last, on reference planes.
    let K = { faces: [] as FaceRef[], feats: [] as Feature[] };
    try { K = this.keyways(at([])); } catch { /* none */ }
    const kDel: Feature[] = K.faces.length ? [{ id: `f_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`, type: "delface", name: "", faces: K.faces } as Feature] : [];
    const rounds: ExtrudeFind[][] = [], dels: Feature[] = [...kDel];
    let first: Feature[] = [];
    for (let k = 0; k < 6; k++) {
      const r = this.extrudeRound(at(dels));
      if (!r) break;
      rounds.push(r.finds);
      dels.push(r.feats[0]);
      if (!k) first = r.feats;
    }
    if (base) {
      try { const b = this.baseExtrude(upto, at, dels, rounds, K.feats); if (b) return b; } catch { /* without the base */ }
      try { const b = this.baseRevolve(upto, at, dels, rounds, K.feats); if (b) return b; } catch { /* without the base */ }
      try { const b = rounds.length || K.feats.length ? null : this.baseSweep(upto, at) ?? this.baseSweepAny(upto, at) ?? this.baseLoft(upto, at) ?? this.baseHelix(upto, at) ?? this.baseCurve(upto, at); if (b) return b; } catch { /* without the base */ }
    }
    if (rounds.length < 2) return [...kDel, ...first, ...K.feats];
    try {
      const start = this.evaluate(at([])).body;
      if (!start) return [];
      const v0 = this.volume(start.shape);
      const out = [...dels];
      for (let k = rounds.length - 1; k >= 0; k--) {
        const r = this.evaluate(at(out));
        const fs = r.body ? this.extrudeFeatures(rounds[k], r.body, r.frames) : null;
        if (!fs) return [...kDel, ...first, ...K.feats];
        out.push(...fs);
      }
      out.push(...K.feats);
      const fin = this.evaluate(at(out));
      if (fin.body && !fin.statuses.slice(-out.length).some(s => s.ok === false) && Math.abs(this.volume(fin.body.shape) - v0) <= 1e-6 * Math.abs(v0) + 1e-9) return out;
    } catch { /* the first round alone */ }
    // The rounds do not go back together: the first one alone is still a good find.
    return [...kDel, ...first, ...K.feats];
  }

  /**
   * Keyways and other closed pockets in a curved face (FR-FT-102): a flat floor with one outline whose every
   * edge is under a wall square to it (planes, cylinders along its normal) rising into curved faces only, so
   * there is no flat face to sketch on. As in other CAD apps it comes back as a reference plane square to the
   * floor through the walls' farthest point (tangent to a shaft) with the floor's outline sketched on it and a
   * blind cut down to the floor. The floor must face a standard axis. A keyway may run out through the shaft's
   * end: outline lines on a flat face square to the floor that goes on below it and faces away from the floor
   * are open sides, sketched where they are and left out of the Delete Face. Each find is kept only when
   * Delete Face plus the cut gives the same volume.
   */
  private keyways(doc: PartDoc): { faces: FaceRef[]; feats: Feature[] } {
    const oc = this.oc;
    const none = { faces: [] as FaceRef[], feats: [] as Feature[] };
    const body = this.evaluate(doc).body;
    if (!body || this.solids(body.shape) < 1) return none;
    const at = (fs: Feature[]): PartDoc => ({ ...doc, rollback: null, features: [...doc.features.slice(0, doc.rollback ?? doc.features.length), ...fs] });
    const v0 = this.volume(body.shape);
    const tol = Math.max(1e-4, this.size(body.shape) * 1e-6) * 10;
    const S = oc.GeomAbs_SurfaceType, C = oc.GeomAbs_CurveType;
    const emap = new oc.TopTools_IndexedMapOfShape_1();
    oc.TopExp.MapShapes_1(body.shape, oc.TopAbs_ShapeEnum.TopAbs_EDGE, emap);
    const users: number[][] = Array.from({ length: emap.Extent() + 1 }, () => []);
    const edges = body.faces.map((f, i) => this.sub(f, "EDGE").map(e => { const k = emap.FindIndex(e); if (k > 0 && !users[k].includes(i)) users[k].push(i); return { e, k }; }));
    const across = (i: number, k: number) => users[k]?.find(j => j !== i) ?? -1;
    const kinds = body.faces.map(face => {
      const ad = new oc.BRepAdaptor_Surface_2(face, true), ty = ad.GetType();
      if (ty === S.GeomAbs_Plane) return { pln: this.faceNormalAt(face) };
      if (ty === S.GeomAbs_Cylinder) return { cyl: unit(this.xyz(ad.Cylinder().Axis().Direction())) };
      return {};
    }) as { pln?: V3; cyl?: V3 }[];
    const id = () => `f_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
    const ref = (i: number): FaceRef => ({ name: body.names[i], hint: this.centroid(body.faces[i]) });
    const out = { faces: [] as FaceRef[], feats: [] as Feature[] };
    body.faces.forEach((face, i) => {
      const n = kinds[i].pln;
      if (!n) return;
      const std = (["XY", "XZ", "YZ"] as const).find(k => Math.abs(Math.abs(dot(STD_FRAMES[k].n, n)) - 1) < 1e-9);
      if (!std) return;
      const wmap = new oc.TopTools_IndexedMapOfShape_1();
      oc.TopExp.MapShapes_1(face, oc.TopAbs_ShapeEnum.TopAbs_WIRE, wmap);
      if (wmap.Extent() !== 1) return;
      const segs: ExtrudeFind["segs"] = [], walls: number[] = [], open: number[] = [];
      let P: V3 | null = null;
      const fc = this.centroid(face);
      // A face that goes on below the floor: an open end (the shaft's end face) when it is flat, square to the floor and faces away from it.
      const below = (j: number, Q: V3) => edges[j].some(({ e }) => {
        const ca = new oc.BRepAdaptor_Curve_2(e);
        return [ca.FirstParameter(), ca.LastParameter()].some(t => dot(sub3(this.xyz(ca.Value(t)), Q), n) < -tol);
      });
      for (const e of this.sub(wmap.FindKey(1), "EDGE")) {
        const j = across(i, emap.FindIndex(e)), k = j >= 0 ? kinds[j] : {} as { pln?: V3; cyl?: V3 };
        if (!(k.pln && Math.abs(dot(k.pln, n)) < 1e-6) && !(k.cyl && Math.abs(Math.abs(dot(k.cyl, n)) - 1) < 1e-6)) return;
        const ca = new oc.BRepAdaptor_Curve_2(e), t0 = ca.FirstParameter(), t1 = ca.LastParameter(), ct = ca.GetType();
        const a = this.xyz(ca.Value(t0)), b = this.xyz(ca.Value(t1)), m = this.xyz(ca.Value((t0 + t1) / 2));
        P ??= a;
        if (k.pln && below(j, a)) {
          if (!(dot(k.pln, sub3(fc, m)) < -tol) || ct !== C.GeomAbs_Line) return;
          segs.push({ line: [a, b] });
          if (!open.includes(j)) open.push(j);
          continue;
        }
        if (ct === C.GeomAbs_Line) segs.push({ line: [a, b] });
        else if (ct === C.GeomAbs_Circle) {
          const c = this.xyz(ca.Circle().Location());
          if (Math.abs(Math.abs(t1 - t0) - 2 * Math.PI) < 1e-9) segs.push({ circle: { c, r: ca.Circle().Radius() } });
          else segs.push({ arc: { c, a, b, m } });
        } else return;
        if (!walls.includes(j)) walls.push(j);
      }
      if (!P || !walls.length || walls.some(j => open.includes(j))) return;
      // The walls rise from the floor into curved faces only (a flat top is an ordinary pocket), over air.
      for (const j of walls) for (const { e } of edges[j]) {
        const ca = new oc.BRepAdaptor_Curve_2(e);
        for (const t of [ca.FirstParameter(), ca.LastParameter()]) if (dot(sub3(this.xyz(ca.Value(t)), P), n) < -tol) return;
      }
      const far = [...new Set(walls.flatMap(j => edges[j].map(x => across(j, x.k))))].filter(j => j >= 0 && j !== i && !walls.includes(j) && !open.includes(j));
      if (!far.length || far.some(j => kinds[j].pln)) return;
      const c = this.centroid(face);
      if (stateAt(oc, body.shape, add(c, mul(n, tol * 10)), 1e-7) !== "out") return;
      const h = Math.max(...walls.map(j => this.reachAlong(body.faces[j], P!, n)));
      if (!(h > tol)) return;
      const F = STD_FRAMES[std], top = add(P, mul(n, h)), hs = dot(sub3(top, F.o), F.n);
      const fr: Frame = { o: mul(F.n, hs), x: F.x, y: F.y, n: F.n };
      const up = (p: V3) => add(p, mul(n, h - dot(sub3(p, P!), n)));
      const lifted = segs.map(sg => "line" in sg ? { line: [up(sg.line[0]), up(sg.line[1])] as [V3, V3] }
        : "circle" in sg ? { circle: { c: up(sg.circle.c), r: sg.circle.r } } : { arc: { c: up(sg.arc.c), a: up(sg.arc.a), b: up(sg.arc.b), m: up(sg.arc.m) } });
      const pid = id(), sid = id();
      const feats: Feature[] = [
        { id: pid, type: "plane", name: "", base: { std }, mode: "offset", offset: { v: Math.abs(hs) }, ...(hs < 0 ? { flip: true } : {}) } as Feature,
        { id: sid, type: "sketch", name: "", plane: { plane: pid }, ents: this.loopEnts(sid, fr, lifted).ents, rels: [], dims: [] } as Feature,
        { id: id(), type: "extrude", name: "", sketch: sid, op: "cut", end: "blind", depth: { v: h }, ...(dot(n, F.n) < 0 ? { flip: true } : {}) } as Feature];
      const faces = [i, ...walls].map(ref);
      try {
        const r = this.evaluate(at([{ id: "__key", type: "delface", name: "", faces } as Feature, ...feats]));
        if (!r.body || r.statuses.slice(-4).some(x => x.ok === false)) return;
        if (Math.abs(this.volume(r.body.shape) - v0) > 1e-6 * Math.abs(v0) + 1e-9 && !this.sameVolume(r.body.shape, body.shape)) return;
      } catch { return; }
      out.faces.push(...faces);
      out.feats.push(...feats);
    });
    return out;
  }

  /**
   * Recognize Features (FR-FT-102), automatic feature recognition in one go: fillets and chamfers, holes,
   * then pockets, bosses and the base, each found on the body with the earlier finds taken off. The tree
   * comes back in modelling order: the base and extrudes, then the holes, then the fillets and chamfers,
   * their faces and edges found again by place on the body the extrudes make. When the base is found the
   * Delete Faces of the fillets and holes are left out. Kept only when it rebuilds to the same volume;
   * otherwise the finds are stacked one after another (blends, holes, extrudes), as the single commands do.
   */
  recognizeFeatures(doc: PartDoc): Feature[] {
    const upto = doc.features.slice(0, doc.rollback ?? doc.features.length);
    const at = (fs: Feature[]): PartDoc => ({ ...doc, rollback: null, features: [...upto, ...fs] });
    const id = () => `f_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
    const start = this.evaluate(at([])).body;
    if (!start) return [];
    const v0 = this.volume(start.shape), tol = Math.max(1e-4, this.size(start.shape) * 1e-6) * 100;
    const B = this.recognizeBlends(at([]), this.recognizeHoles(at([])).sinks ?? []);
    const bDel = B.filter(f => f.type === "delface"), blends = B.filter(f => f.type !== "delface");
    const H = this.recognizeHoles(at(bDel));
    const hDel: Feature[] = H.faces.length ? [{ id: id(), type: "delface", name: "", faces: H.faces } as Feature] : [];
    // Cross holes (cut-extrudes on a standard plane) go back after the hole features.
    const holes = recognizedHoleFeatures(H.holes, id), cuts = H.cuts ?? [];
    const E = this.recognizeExtrudes(at([...bDel, ...hDel]));
    const good = (fs: Feature[]): boolean => {
      try {
        const r = this.evaluate(at(fs));
        return !!r.body && !r.statuses.slice(-fs.length).some(x => x.ok === false) && this.solids(r.body.shape) === this.solids(start.shape)
          && (Math.abs(this.volume(r.body.shape) - v0) <= 1e-6 * Math.abs(v0) + 1e-9 || this.sameVolume(r.body.shape, start.shape));
      } catch { return false; }
    };
    // Holes and blends go back on where they were, on the faces the body has by then.
    const replace = (head: Feature[]): Feature[] | null => {
      const out = [...head];
      if (holes.length) {
        const ref = this.evaluate(at([...bDel, ...hDel])).body, body = this.evaluate(at(out)).body;
        if (!ref || !body) return null;
        for (const h of holes) {
          const fr = this.planeFrame(h.plane!, ref, {});
          const pts3 = h.pts.map(([x, y]) => add(fr.o, add(mul(fr.x, x), mul(fr.y, y))));
          const i = this.flatFaceAt(body, pts3[0], fr.n, tol);
          if (i < 0) return null;
          const plane: PlaneRef = { face: { name: body.names[i] } };
          const nf = this.planeFrame(plane, body, {});
          out.push({ ...h, plane, pts: pts3.map(p => { const q = sub3(p, nf.o); return [dot(q, nf.x), dot(q, nf.y)] as [number, number]; }) });
        }
      }
      out.push(...cuts);
      for (const g of blends) {
        const f = g as FilletFeature | ChamferFeature;
        // The body this blend was found on: a two-distance chamfer keeps its first face by its normal there.
        const before = f.type === "chamfer" && f.mode === "two" ? this.evaluate(at(B.slice(0, B.indexOf(g)))).body : null;
        const body = this.evaluate(at(out)).body;
        if (!body) return null;
        const es = this.sub(body.shape, "EDGE").map(e => ({ e, m: this.edgeMid(e) }));
        const edges: EdgeRef[] = [];
        for (const r of f.edges) {
          if (!r.hint) return null;
          let best: typeof es[0] | null = null, bd = tol;
          for (const x of es) { const d = d3(x.m, r.hint); if (d < bd) { bd = d; best = x; } }
          const names = best ? this.edgeKey(body, best.e).split("|") : [];
          if (names.length !== 2) return null;
          if (before) {
            const k = before.names.indexOf(r.faces[0]);
            const first = k >= 0 ? this.normalNear(before.faces[k], r.hint) : null;
            const lean = (n: string) => { const i = body.names.indexOf(n); return i < 0 || !first ? -2 : dot(this.normalNear(body.faces[i], best!.m), first); };
            if (first && lean(names[1]) > lean(names[0])) names.reverse();
          }
          edges.push({ ...r, faces: [names[0], names[1]], hint: best!.m });
        }
        out.push({ ...f, edges } as Feature);
      }
      return out;
    };
    if (!B.length && !holes.length && !cuts.length && !E.length) return [];
    // A base alone was checked by its own finder (a free-curve sweep only to 1e-3 of the volume, which `good` would refuse).
    if (!B.length && !holes.length && !cuts.length && E.some(f => f.type === "delbody")) return E;
    try {
      if (E.some(f => f.type === "delbody")) {
        // The base replaces the imported body: the Delete Faces before it are not needed.
        const lean = replace(E);
        if (lean && good(lean)) return lean;
      }
      const full = replace([...bDel, ...hDel, ...E]);
      if (full && good(full)) return full;
    } catch { /* stacked below */ }
    // Stacked: each command's finds on the body the earlier ones leave, as running them one by one does.
    const out: Feature[] = [...B];
    const H2 = this.recognizeHoles(at(out));
    if (H2.faces.length) out.push({ id: id(), type: "delface", name: "", faces: H2.faces } as Feature, ...recognizedHoleFeatures(H2.holes, id), ...(H2.cuts ?? []));
    out.push(...this.recognizeExtrudes(at(out)));
    return out.length && good(out) ? out : [];
  }

  /**
   * The base of an imported body (FR-FT-102): when the body without its pockets and bosses is one plain prism
   * (two flat ends, every other face a flat wall square to them or a cylinder along their normal), it is made
   * again as a sketch on one end with an Extrude that adds a new body, the imported body is deleted, and the
   * finds go back on the new one. No Delete Face is needed then.
   */
  private baseExtrude(upto: Feature[], at: (fs: Feature[]) => PartDoc, dels: Feature[], rounds: ExtrudeFind[][], tail: Feature[] = []): Feature[] | null {
    const oc = this.oc;
    const imports = upto.filter(f => f.type === "import" && !f.suppressed).map(f => `${f.id}:`);
    if (!imports.length) return null;
    const start = this.evaluate(at([]));
    const body = dels.length ? this.evaluate(at(dels)).body : start.body;
    if (!start.body || !body || this.solids(start.body.shape) !== 1 || this.solids(body.shape) !== 1) return null;
    if (body.names.some(n => !imports.some(p => n.startsWith(p)))) return null;
    const v0 = this.volume(start.body.shape);
    const tol = Math.max(1e-4, this.size(body.shape) * 1e-6) * 10;
    const S = oc.GeomAbs_SurfaceType, C = oc.GeomAbs_CurveType;
    const kinds = body.faces.map(face => {
      const ad = new oc.BRepAdaptor_Surface_2(face, true), ty = ad.GetType();
      if (ty === S.GeomAbs_Plane) return { pln: this.faceNormalAt(face) };
      if (ty === S.GeomAbs_Cylinder) return { cyl: unit(this.xyz(ad.Cylinder().Axis().Direction())) };
      return {} as { pln?: V3; cyl?: V3 };
    }) as { pln?: V3; cyl?: V3 }[];
    const area = (i: number): number => { const g = new oc.GProp_GProps_1(); oc.BRepGProp.SurfaceProperties_1(body.faces[i], g, false, false); return g.Mass(); };
    let best = -1, far = -1, ba = 0;
    kinds.forEach((k, i) => {
      const n = k.pln;
      if (!n) return;
      let j = -1, ok = true;
      kinds.forEach((q, x) => {
        if (x === i || !ok) return;
        if (q.pln && dot(q.pln, n) < -1 + 1e-6 && j < 0) j = x;
        else if (!(q.pln && Math.abs(dot(q.pln, n)) < 1e-6) && !(q.cyl && Math.abs(Math.abs(dot(q.cyl, n)) - 1) < 1e-6)) ok = false;
      });
      if (!ok || j < 0) return;
      const a = area(i);
      if (a > ba * (1 + 1e-9)) { ba = a; best = i; far = j; }
    });
    if (best < 0) return null;
    const n = kinds[best].pln!;
    const depth = Math.abs(dot(sub3(this.centroid(body.faces[far]), this.centroid(body.faces[best])), n));
    if (depth < tol) return null;
    const segs: ExtrudeFind["segs"] = [], pts: V3[] = [];
    for (const e of this.sub(body.faces[best], "EDGE")) {
      const ca = new oc.BRepAdaptor_Curve_2(e), t0 = ca.FirstParameter(), t1 = ca.LastParameter(), ct = ca.GetType();
      const a = this.xyz(ca.Value(t0)), b = this.xyz(ca.Value(t1)), m = this.xyz(ca.Value((t0 + t1) / 2));
      pts.push(a, m);
      if (ct === C.GeomAbs_Line) segs.push({ line: [a, b] });
      else if (ct === C.GeomAbs_Circle) {
        const c = this.xyz(ca.Circle().Location()), r = ca.Circle().Radius();
        if (Math.abs(Math.abs(t1 - t0) - 2 * Math.PI) < 1e-9) segs.push({ circle: { c, r } });
        else segs.push({ arc: { c, a, b, m } });
      } else return null;
    }
    // The sketch goes on the imported body as it is: the end face is found there by place.
    const p = pts.find(q => this.flatFaceAt(start.body!, q, n, tol) >= 0);
    if (!p) return null;
    const made = this.extrudeFeatures([{ p, n, op: "boss", end: "blind", depth, segs }], start.body, start.frames);
    if (!made) return null;
    const fi = this.flatFaceAt(start.body, p, n, tol);
    const id = `f_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
    const out: Feature[] = [made[0], { ...made[1], merge: false, flip: true } as Feature,
      { id, type: "delbody", name: "", bodies: [{ name: start.body.names[fi], hint: this.centroid(start.body.faces[fi]) }] } as Feature];
    for (let k = rounds.length - 1; k >= 0; k--) {
      const r = this.evaluate(at(out));
      const fs = r.body && !r.statuses.slice(-out.length).some(s => s.ok === false) ? this.extrudeFeatures(rounds[k], r.body, r.frames) : null;
      if (!fs) return null;
      out.push(...fs);
    }
    out.push(...tail);
    const fin = this.evaluate(at(out));
    if (!fin.body || this.solids(fin.body.shape) !== 1 || fin.statuses.slice(-out.length).some(s => s.ok === false)) return null;
    // Keyways (tail) put back on curved faces need the adaptive volume (the quick one is a few 1e-6 off there).
    return Math.abs(this.volume(fin.body.shape) - v0) <= 1e-6 * Math.abs(v0) + 1e-9 || (tail.length && this.sameVolume(fin.body.shape, start.body.shape)) ? out : null;
  }

  /** The flat face of a body that holds point `p` and faces along `n`. */
  private flatFaceAt(body: Named, p: V3, n: V3, tol: number): number {
    const oc = this.oc;
    const v = new oc.BRepBuilderAPI_MakeVertex(this.P(p)).Vertex();
    let best = -1, bd = tol;
    body.faces.forEach((face, i) => {
      const ad = new oc.BRepAdaptor_Surface_2(face, true);
      if (ad.GetType() !== oc.GeomAbs_SurfaceType.GeomAbs_Plane) return;
      if (dot(this.faceNormalAt(face), n) < 1 - 1e-6 || Math.abs(dot(sub3(p, this.xyz(ad.Plane().Location())), n)) > tol) return;
      const d = new oc.BRepExtrema_DistShapeShape_2(v, face, oc.Extrema_ExtFlag.Extrema_ExtFlag_MIN, oc.Extrema_ExtAlgo.Extrema_ExtAlgo_Grad, new oc.Message_ProgressRange_1());
      if (d.IsDone() && d.Value() < bd) { bd = d.Value(); best = i; }
    });
    return best;
  }

  /** Sketch entities in frame `fr` for curves given in 3D; `pt` adds (or finds) the point at a place. */
  private loopEnts(sid: string, fr: Frame, segs: ExtrudeFind["segs"]): { ents: SkEnt[]; pt: (p: V3) => string } {
    const ents: SkEnt[] = [], pts = new Map<string, string>();
    const pt = (p: V3): string => {
      const q = sub3(p, fr.o), x = dot(q, fr.x), y = dot(q, fr.y), k = `${x.toFixed(5)},${y.toFixed(5)}`;
      let pid = pts.get(k);
      if (!pid) { pid = `${sid}p${pts.size + 1}`; pts.set(k, pid); ents.push({ id: pid, t: "point", x, y }); }
      return pid;
    };
    segs.forEach((sg, k) => {
      const eid = `${sid}e${k + 1}`;
      if ("line" in sg) ents.push({ id: eid, t: "line", a: pt(sg.line[0]), b: pt(sg.line[1]) });
      else if ("circle" in sg) ents.push({ id: eid, t: "circle", c: pt(sg.circle.c), r: sg.circle.r });
      else {
        const { c: cc, a, b, m } = sg.arc;
        const ccw = dot(cross(sub3(a, cc), sub3(m, cc)), fr.n) > 0;
        ents.push({ id: eid, t: "arc", c: pt(cc), a: pt(ccw ? a : b), b: pt(ccw ? b : a) });
      }
    });
    return { ents, pt };
  }

  /**
   * The base of an imported body of revolution (FR-FT-102): when every face of the body without its pockets and
   * bosses turns about one axis (flat faces square to it, cylinders, cones and tori on it, spheres centred on it)
   * and the axis lies in a standard plane or parallel to one, the half section in that plane becomes a sketch
   * with a centreline, a Revolve makes a new body from it and the imported body is deleted.
   */
  private baseRevolve(upto: Feature[], at: (fs: Feature[]) => PartDoc, dels: Feature[], rounds: ExtrudeFind[][], tail: Feature[] = []): Feature[] | null {
    const oc = this.oc;
    const imports = upto.filter(f => f.type === "import" && !f.suppressed).map(f => `${f.id}:`);
    if (!imports.length) return null;
    const start = this.evaluate(at([]));
    const body = dels.length ? this.evaluate(at(dels)).body : start.body;
    if (!start.body || !body || this.solids(start.body.shape) !== 1 || this.solids(body.shape) !== 1) return null;
    if (body.names.some(n => !imports.some(p => n.startsWith(p)))) return null;
    const v0 = this.volume(start.body.shape), size = this.size(body.shape);
    const tol = Math.max(1e-4, size * 1e-6) * 10;
    const S = oc.GeomAbs_SurfaceType, C = oc.GeomAbs_CurveType;
    // What each face says about the axis: a direction (flat), a line (cylinder, cone, torus) or a point (sphere).
    const says = body.faces.map(face => {
      const ad = new oc.BRepAdaptor_Surface_2(face, true), ty = ad.GetType();
      const ax = (a: any) => ({ p: this.xyz(a.Location()), d: unit(this.xyz(a.Direction())) });
      if (ty === S.GeomAbs_Plane) return { n: this.faceNormalAt(face) };
      if (ty === S.GeomAbs_Cylinder) return { ax: ax(ad.Cylinder().Axis()) };
      if (ty === S.GeomAbs_Cone) return { ax: ax(ad.Cone().Axis()) };
      if (ty === S.GeomAbs_Torus) return { ax: ax(ad.Torus().Axis()) };
      if (ty === S.GeomAbs_Sphere) return { c: this.xyz(ad.Sphere().Location()) };
      return null;
    }) as ({ n?: V3; ax?: { p: V3; d: V3 }; c?: V3 } | null)[];
    if (says.some(q => !q)) return null;
    const lead = says.find(q => q!.ax)?.ax;
    if (!lead) return null;
    const A = lead.p, d = lead.d;
    const off = (p: V3): number => { const q = sub3(p, A); return Math.hypot(...sub3(q, mul(d, dot(q, d)))); };
    for (const q of says) {
      if (q!.n && Math.abs(Math.abs(dot(q!.n, d)) - 1) > 1e-6) return null;
      if (q!.ax && (Math.abs(Math.abs(dot(q!.ax.d, d)) - 1) > 1e-6 || off(q!.ax.p) > tol)) return null;
      if (q!.c && off(q!.c) > tol) return null;
    }
    // The sketch plane: a standard plane that holds the axis, or one moved along its normal up to the axis.
    const id = () => `f_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
    let plane: PlaneRef | null = null, fr: Frame | null = null, ref: Feature | null = null;
    for (const std of ["XY", "XZ", "YZ"] as const) {
      const F = STD_FRAMES[std];
      if (Math.abs(dot(d, F.n)) > 1e-9) continue;
      const h = dot(A, F.n);
      if (Math.abs(h) <= tol) { plane = { std }; fr = F; break; }
      if (!ref) {
        ref = { id: id(), type: "plane", name: "", base: { std }, mode: "offset", offset: { v: Math.abs(h) }, flip: h < 0 } as Feature;
        plane = { plane: ref.id };
        fr = { o: mul(F.n, h), x: F.x, y: F.y, n: F.n };
      }
    }
    const lead2: Feature[] = [];
    if (!plane || !fr) {
      // A skew axis (FR-FT-102): a plane at an angle about Z that holds the axis's direction (its normal is the
      // horizontal square to it), moved along its normal up to the axis when it misses it.
      const Z: V3 = [0, 0, 1], hz = sub3(d, mul(Z, d[2]));
      if (Math.hypot(...hz) < 1e-9) return null;
      const m = unit(cross(Z, unit(hz)));
      const base = Math.abs(m[0]) >= Math.abs(m[1]) ? "YZ" as const : "XZ" as const, n0 = STD_FRAMES[base].n;
      const mm = dot(n0, m) < 0 ? mul(m, -1) : m, ang = Math.atan2(dot(mm, cross(Z, n0)), dot(mm, n0));
      const p1 = { id: id(), type: "plane", name: "", base: { std: base }, mode: "angle", offset: { v: 0 }, angle: { v: Math.abs(ang) }, about: { std: "Z" }, ...(ang < 0 ? { flip: true } : {}) } as PlaneFeature;
      const f1 = this.refPlane(p1, body, {});
      if (Math.abs(dot(f1.n, d)) > 1e-9) return null;
      lead2.push(p1);
      const h = dot(sub3(A, f1.o), f1.n);
      if (Math.abs(h) <= tol) { plane = { plane: p1.id }; fr = f1; }
      else {
        const p2 = { id: id(), type: "plane", name: "", base: { plane: p1.id }, mode: "offset", offset: { v: Math.abs(h) }, ...(h < 0 ? { flip: true } : {}) } as PlaneFeature;
        fr = this.refPlane(p2, body, { [p1.id]: f1 });
        lead2.push(p2);
        plane = { plane: p2.id };
      }
    }
    // Half of the section through the axis: the body cut by a big rectangle that starts on the axis.
    const u = unit(cross(fr.n, d)), L = size * 4 + 1;
    const corner = (a: number, b: number) => this.P(add(add(A, mul(d, a * L)), mul(u, b * L)));
    const poly = new oc.BRepBuilderAPI_MakePolygon_1();
    poly.Add_1(corner(-1, 0)); poly.Add_1(corner(1, 0)); poly.Add_1(corner(1, 1)); poly.Add_1(corner(-1, 1));
    poly.Close();
    const half = new oc.BRepBuilderAPI_MakeFace_15(poly.Wire(), true).Face();
    const cut = new oc.BRepAlgoAPI_Common_3(half, body.shape, new oc.Message_ProgressRange_1());
    if (!cut.IsDone() || cut.HasErrors()) return null;
    const segs: ExtrudeFind["segs"] = [];
    let lo = Infinity, hi = -Infinity;
    for (const e of this.sub(cut.Shape(), "EDGE")) {
      const ca = new oc.BRepAdaptor_Curve_2(e), t0 = ca.FirstParameter(), t1 = ca.LastParameter(), ct = ca.GetType();
      const a = this.xyz(ca.Value(t0)), b = this.xyz(ca.Value(t1)), m = this.xyz(ca.Value((t0 + t1) / 2));
      for (const p of [a, b, m]) { const t = dot(sub3(p, A), d); lo = Math.min(lo, t); hi = Math.max(hi, t); }
      if (ct === C.GeomAbs_Line) segs.push({ line: [a, b] });
      else if (ct === C.GeomAbs_Circle) {
        const c = this.xyz(ca.Circle().Location()), r = ca.Circle().Radius();
        if (Math.abs(Math.abs(t1 - t0) - 2 * Math.PI) < 1e-9) segs.push({ circle: { c, r } });
        else segs.push({ arc: { c, a, b, m } });
      } else return null;
    }
    if (!segs.length || !(hi - lo > tol)) return null;
    const sid = id(), { ents, pt } = this.loopEnts(sid, fr, segs);
    // The centreline runs a little past the profile, so it shares no point with it.
    const pad = Math.max(1, (hi - lo) * 0.1), axis = `${sid}ax`;
    ents.push({ id: axis, t: "line", a: pt(add(A, mul(d, lo - pad))), b: pt(add(A, mul(d, hi + pad))), cons: true });
    const out: Feature[] = [...(lead2.length ? lead2 : ref ? [ref] : []),
      { id: sid, type: "sketch", name: "", plane, ents, rels: [], dims: [] } as Feature,
      { id: id(), type: "revolve", name: "", sketch: sid, op: "boss", merge: false, axis, angle: { v: Math.PI * 2 } } as Feature,
      { id: id(), type: "delbody", name: "", bodies: [{ name: start.body.names[0], hint: this.centroid(start.body.faces[0]) }] } as Feature];
    for (let k = rounds.length - 1; k >= 0; k--) {
      const r = this.evaluate(at(out));
      const fs = r.body && !r.statuses.slice(-out.length).some(s => s.ok === false) ? this.extrudeFeatures(rounds[k], r.body, r.frames) : null;
      if (!fs) return null;
      out.push(...fs);
    }
    out.push(...tail);
    const fin = this.evaluate(at(out));
    if (!fin.body || this.solids(fin.body.shape) !== 1 || fin.statuses.slice(-out.length).some(s => s.ok === false)) return null;
    // Keyways (tail) put back on curved faces need the adaptive volume (the quick one is a few 1e-6 off there).
    return Math.abs(this.volume(fin.body.shape) - v0) <= 1e-6 * Math.abs(v0) + 1e-9 || (tail.length && this.sameVolume(fin.body.shape, start.body.shape)) ? out : null;
  }

  /**
   * The base of a bent tube or rod (FR-FT-102): two flat end faces bounded by circles (one, or two concentric for
   * a tube) and between them only cylinders and tori of those radii, whose circle edges' centres chain from one
   * end to the other along straight runs and bends, all in one plane. As in other CAD apps it comes back as a
   * path sketch (lines and arcs) on the standard plane holding it (or an offset plane), a profile sketch on the
   * first end face, a Sweep making a new body and a Delete Body of the import. Kept only at the same volume.
   */
  private baseSweep(upto: Feature[], at: (fs: Feature[]) => PartDoc): Feature[] | null {
    const oc = this.oc;
    const imports = upto.filter(f => f.type === "import" && !f.suppressed).map(f => `${f.id}:`);
    if (!imports.length) return null;
    const start = this.evaluate(at([]));
    const body = start.body;
    if (!body || this.solids(body.shape) !== 1 || body.names.some(n => !imports.some(p => n.startsWith(p)))) return null;
    const size = this.size(body.shape), tol = Math.max(1e-4, size * 1e-6) * 10;
    const S = oc.GeomAbs_SurfaceType, C = oc.GeomAbs_CurveType;
    const key = (p: V3) => p.map(x => Math.round(x / tol)).join(",");
    /** Centres and radii of a face's circle edges. */
    const circles = (face: any) => {
      const out: { c: V3; r: number; n: V3 }[] = [];
      for (const e of this.sub(face, "EDGE")) {
        const ca = new oc.BRepAdaptor_Curve_2(e);
        if (ca.GetType() !== C.GeomAbs_Circle) continue;
        const ci = ca.Circle();
        out.push({ c: this.xyz(ci.Location()), r: ci.Radius(), n: unit(this.xyz(ci.Axis().Direction())) });
      }
      return out;
    };
    const caps: { i: number; c: V3; n: V3; rs: number[] }[] = [];
    type Seg = { line: [V3, V3] } | { arc: { c: V3; a: V3; b: V3; m: V3 } };
    const segs = new Map<string, { a: V3; b: V3; seg: Seg; r: Set<number> }>();
    for (let i = 0; i < body.faces.length; i++) {
      const face = body.faces[i], ad = new oc.BRepAdaptor_Surface_2(face, true), ty = ad.GetType();
      const cs = circles(face);
      if (ty === S.GeomAbs_Plane) {
        // An end face: only circle edges, all on one centre.
        if (cs.length !== this.sub(face, "EDGE").length || !cs.length || cs.some(q => Math.hypot(...sub3(q.c, cs[0].c)) > tol)) return null;
        caps.push({ i, c: cs[0].c, n: this.faceNormalAt(face), rs: [...new Set(cs.map(q => +q.r.toFixed(6)))] });
        continue;
      }
      // The section circles (a torus' seam is a circle about its axis: left out by radius).
      const minor = ty === S.GeomAbs_Cylinder ? ad.Cylinder().Radius() : ty === S.GeomAbs_Torus ? ad.Torus().MinorRadius() : NaN;
      const cen: V3[] = [];
      for (const q of cs) if (Math.abs(q.r - minor) <= tol && !cen.some(p => Math.hypot(...sub3(p, q.c)) <= tol)) cen.push(q.c);
      if (cen.length !== 2) return null;
      const [a, b] = cen, k = [key(a), key(b)].sort().join("|");
      let r: number, seg: Seg;
      if (ty === S.GeomAbs_Cylinder) {
        const d = unit(this.xyz(ad.Cylinder().Axis().Direction())), ab = sub3(b, a);
        if (Math.hypot(...cross(d, ab)) > tol) return null;
        r = ad.Cylinder().Radius();
        seg = { line: [a, b] };
      } else if (ty === S.GeomAbs_Torus) {
        const T = ad.Torus(), O = this.xyz(T.Location()), d = unit(this.xyz(T.Axis().Direction())), R = T.MajorRadius();
        r = T.MinorRadius();
        if (Math.abs(Math.hypot(...sub3(a, O)) - R) > tol || Math.abs(Math.hypot(...sub3(b, O)) - R) > tol || Math.abs(dot(sub3(a, O), d)) > tol) return null;
        // The bend's middle: the face's middle major angle, put on the centre circle.
        const sp = ad.Value((ad.FirstUParameter() + ad.LastUParameter()) / 2, (ad.FirstVParameter() + ad.LastVParameter()) / 2);
        const q = sub3(this.xyz(sp), O), h = sub3(q, mul(d, dot(q, d)));
        if (Math.hypot(...h) < tol) return null;
        seg = { arc: { c: O, a, b, m: add(O, mul(unit(h), R)) } };
      } else return null;
      const got = segs.get(k);
      if (got) got.r.add(+r.toFixed(6));
      else segs.set(k, { a, b, seg, r: new Set([+r.toFixed(6)]) });
    }
    if (caps.length !== 2 || !segs.size || caps[0].rs.length > 2) return null;
    if (caps[0].rs.join() !== caps[1].rs.join()) return null;
    const radii = new Set(caps[0].rs);
    for (const g of segs.values()) for (const r of g.r) if (![...radii].some(x => Math.abs(x - r) <= tol)) return null;
    // Chain the runs from the first end's centre to the other's.
    const chain: Seg[] = [], left = [...segs.values()];
    let cur = caps[0].c;
    while (left.length) {
      const k = left.findIndex(g => Math.hypot(...sub3(g.a, cur)) <= tol || Math.hypot(...sub3(g.b, cur)) <= tol);
      if (k < 0) return null;
      const g = left.splice(k, 1)[0], next = Math.hypot(...sub3(g.a, cur)) <= tol ? g.b : g.a;
      chain.push(g.seg);
      cur = next;
    }
    if (Math.hypot(...sub3(cur, caps[1].c)) > tol || chain.every(g => "line" in g)) return null;
    return this.sweepOut(body, chain, caps[0].c, caps[0].i, caps[0].rs.map(r => ({ circle: { c: caps[0].c, r } })), at, tol, size);
  }

  /**
   * The base of a bar or tube of any line/arc profile bent along lines and arcs in one plane (FR-FT-102): from a
   * flat end face whose outline matches another flat face's, the section marches along the body. A run whose
   * faces at the section all hold its direction (planes along it, cylinders along it) is straight, as far as the
   * nearest of those faces reaches; a run with a cylinder, cone or torus whose axis lies across the direction is
   * a bend about that axis, as far round as the nearest face turns. Done when the section lands on another flat
   * face facing along it. Comes back like `baseSweep` (path through the end face's centroid), kept at the same volume.
   */
  private baseSweepAny(upto: Feature[], at: (fs: Feature[]) => PartDoc): Feature[] | null {
    const oc = this.oc;
    const imports = upto.filter(f => f.type === "import" && !f.suppressed).map(f => `${f.id}:`);
    if (!imports.length) return null;
    const start = this.evaluate(at([]));
    const body = start.body;
    if (!body || this.solids(body.shape) !== 1 || body.names.some(n => !imports.some(p => n.startsWith(p)))) return null;
    const size = this.size(body.shape), tol = Math.max(1e-4, size * 1e-6) * 10;
    const S = oc.GeomAbs_SurfaceType, C = oc.GeomAbs_CurveType;
    type Prof = ExtrudeFind["segs"];
    /** Sample points of each edge of each face, per edge. */
    const samples = body.faces.map(face => this.sub(face, "EDGE").map(e => {
      const ca = new oc.BRepAdaptor_Curve_2(e), t0 = ca.FirstParameter(), t1 = ca.LastParameter();
      return [0, 0.25, 0.5, 0.75, 1].map(u => this.xyz(ca.Value(t0 + (t1 - t0) * u)));
    }));
    const surf = body.faces.map(face => {
      const ad = new oc.BRepAdaptor_Surface_2(face, true), ty = ad.GetType();
      if (ty === S.GeomAbs_Plane) return { pln: this.faceNormalAt(face), o: this.xyz(ad.Plane().Location()) };
      const ax = ty === S.GeomAbs_Cylinder ? ad.Cylinder().Axis() : ty === S.GeomAbs_Cone ? ad.Cone().Axis() : ty === S.GeomAbs_Torus ? ad.Torus().Axis() : null;
      return ax ? { ax: { o: this.xyz(ax.Location()), d: unit(this.xyz(ax.Direction())) } } : {};
    }) as { pln?: V3; o?: V3; ax?: { o: V3; d: V3 } }[];
    const area = (i: number): number => { const g = new oc.GProp_GProps_1(); oc.BRepGProp.SurfaceProperties_1(body.faces[i], g, false, false); return g.Mass(); };
    const profile = (i: number): Prof | null => {
      const segs: Prof = [];
      for (const e of this.sub(body.faces[i], "EDGE")) {
        const ca = new oc.BRepAdaptor_Curve_2(e), t0 = ca.FirstParameter(), t1 = ca.LastParameter(), ct = ca.GetType();
        const a = this.xyz(ca.Value(t0)), b = this.xyz(ca.Value(t1)), m = this.xyz(ca.Value((t0 + t1) / 2));
        if (ct === C.GeomAbs_Line) segs.push({ line: [a, b] });
        else if (ct === C.GeomAbs_Circle) {
          const c = this.xyz(ca.Circle().Location()), r = ca.Circle().Radius();
          segs.push(Math.abs(Math.abs(t1 - t0) - 2 * Math.PI) < 1e-9 ? { circle: { c, r } } : { arc: { c, a, b, m } });
        } else return null;
      }
      return segs;
    };
    const turn = (v: V3, d: V3, th: number): V3 => add(add(mul(v, Math.cos(th)), mul(cross(d, v), Math.sin(th))), mul(d, dot(d, v) * (1 - Math.cos(th))));
    const flats = surf.map((q, i) => q.pln ? i : -1).filter(i => i >= 0);
    const areas = new Map(flats.map(i => [i, area(i)]));
    const cands = flats.filter(i => flats.some(j => j !== i && samples[j].length === samples[i].length && Math.abs(areas.get(j)! - areas.get(i)!) <= 1e-6 * areas.get(i)!))
      .sort((a, b) => areas.get(a)! - areas.get(b)!);
    for (const cap of cands) {
      const prof = profile(cap);
      if (!prof) continue;
      const c0 = this.centroid(body.faces[cap]);
      const reach = Math.max(...samples[cap].flat().map(p => Math.hypot(...sub3(p, c0)))) * 1.01 + tol;
      let c = c0, n = mul(surf[cap].pln!, -1), done = false;
      const chain: ({ line: [V3, V3] } | { arc: { c: V3; a: V3; b: V3; m: V3 } })[] = [];
      for (let step = 0; step < 40 && !done; step++) {
        if (chain.length && flats.some(j => j !== cap && dot(surf[j].pln!, n) > 1 - 1e-6 && Math.abs(dot(sub3(c, surf[j].o!), n)) <= tol
          && samples[j].flat().some(p => Math.hypot(...sub3(p, c)) <= reach))) { done = true; break; }
        // The faces leaving the section: an edge lying on it near the centre, and points in front.
        const on = (p: V3) => Math.abs(dot(sub3(p, c), n)) <= tol && Math.hypot(...sub3(p, c)) <= reach;
        const touch = body.faces.map((_, i) => i).filter(i => i !== cap && samples[i].some(es => es.every(on)) && samples[i].some(es => es.some(p => dot(sub3(p, c), n) > tol)));
        if (!touch.length || touch.some(i => !surf[i].pln && !surf[i].ax)) break;
        const bend = touch.map(i => surf[i].ax).find(ax => ax && Math.abs(dot(ax.d, n)) < 1 - 1e-6);
        if (!bend) {
          if (touch.some(i => surf[i].pln ? Math.abs(dot(surf[i].pln!, n)) > 1e-6 : Math.abs(dot(surf[i].ax!.d, n)) < 1 - 1e-6)) break;
          const L = Math.min(...touch.map(i => Math.max(...samples[i].flat().map(p => dot(sub3(p, c), n)))));
          if (!(L > tol)) break;
          const e = add(c, mul(n, L));
          chain.push({ line: [c, e] });
          c = e;
          continue;
        }
        if (Math.abs(dot(bend.d, n)) > 1e-6) break;
        const coaxial = (ax: { o: V3; d: V3 }) => Math.abs(Math.abs(dot(ax.d, bend.d)) - 1) <= 1e-6 && Math.hypot(...cross(sub3(ax.o, bend.o), bend.d)) <= tol;
        if (touch.some(i => surf[i].pln ? Math.abs(Math.abs(dot(surf[i].pln!, bend.d)) - 1) > 1e-6 : !coaxial(surf[i].ax!))) break;
        const q = sub3(c, bend.o), O = add(bend.o, mul(bend.d, dot(q, bend.d))), h = sub3(c, O);
        if (Math.hypot(...h) <= tol) break;
        const d = dot(cross(bend.d, h), n) < 0 ? mul(bend.d, -1) : bend.d;
        const ang = (p: V3) => {
          const w = sub3(p, O), hp = sub3(w, mul(d, dot(w, d)));
          let a = Math.atan2(dot(cross(h, hp), d), dot(h, hp));
          if (a < 0) a += 2 * Math.PI;
          return a > 2 * Math.PI - 1e-7 ? 0 : a;
        };
        const phi = Math.min(...touch.map(i => Math.max(...samples[i].flat().map(ang))));
        if (!(phi > 1e-6) || phi >= 2 * Math.PI - 1e-6) break;
        const e = add(O, turn(h, d, phi));
        chain.push({ arc: { c: O, a: c, b: e, m: add(O, turn(h, d, phi / 2)) } });
        c = e;
        n = unit(turn(n, d, phi));
      }
      if (!done || chain.every(g => "line" in g)) continue;
      const out = this.sweepOut(body, chain, c0, cap, prof, at, tol, size);
      if (out) return out;
    }
    return null;
  }

  /**
   * The base of a lofted body (FR-FT-102): two flat end faces of one outline each (lines, arcs, circles) with every
   * other face reaching from one end's plane to the other's. The ends become profile sketches on those faces and a
   * new-body Loft joins them, first as OCCT lines them up, else starting both at the ends of a straight side edge;
   * the imported body is deleted. Kept at the same volume.
   */
  private baseLoft(upto: Feature[], at: (fs: Feature[]) => PartDoc): Feature[] | null {
    const oc = this.oc;
    const imports = upto.filter(f => f.type === "import" && !f.suppressed).map(f => `${f.id}:`);
    if (!imports.length) return null;
    const start = this.evaluate(at([]));
    const body = start.body;
    if (!body || this.solids(body.shape) !== 1 || body.names.some(n => !imports.some(p => n.startsWith(p)))) return null;
    const size = this.size(body.shape), tol = Math.max(1e-4, size * 1e-6) * 10;
    const S = oc.GeomAbs_SurfaceType, C = oc.GeomAbs_CurveType;
    type Prof = ExtrudeFind["segs"];
    const samples = body.faces.map(face => this.sub(face, "EDGE").map(e => {
      const ca = new oc.BRepAdaptor_Curve_2(e), t0 = ca.FirstParameter(), t1 = ca.LastParameter();
      return { line: ca.GetType() === C.GeomAbs_Line, pts: [0, 0.25, 0.5, 0.75, 1].map(u => this.xyz(ca.Value(t0 + (t1 - t0) * u))) };
    }));
    const planes = body.faces.map(face => {
      const ad = new oc.BRepAdaptor_Surface_2(face, true);
      return ad.GetType() === S.GeomAbs_Plane ? { n: this.faceNormalAt(face), o: this.xyz(ad.Plane().Location()) } : null;
    });
    const profile = (i: number): Prof | null => {
      if (this.sub(oc.BRepTools.OuterWire(body.faces[i]), "EDGE").length !== this.sub(body.faces[i], "EDGE").length) return null;
      const segs: Prof = [];
      for (const e of this.sub(body.faces[i], "EDGE")) {
        const ca = new oc.BRepAdaptor_Curve_2(e), t0 = ca.FirstParameter(), t1 = ca.LastParameter(), ct = ca.GetType();
        const a = this.xyz(ca.Value(t0)), b = this.xyz(ca.Value(t1)), m = this.xyz(ca.Value((t0 + t1) / 2));
        if (ct === C.GeomAbs_Line) segs.push({ line: [a, b] });
        else if (ct === C.GeomAbs_Circle) {
          const c = this.xyz(ca.Circle().Location()), r = ca.Circle().Radius();
          segs.push(Math.abs(Math.abs(t1 - t0) - 2 * Math.PI) < 1e-9 ? { circle: { c, r } } : { arc: { c, a, b, m } });
        } else return null;
      }
      return segs;
    };
    const onPlane = (p: V3, q: { n: V3; o: V3 }) => Math.abs(dot(sub3(p, q.o), q.n)) <= tol;
    const flats = planes.map((q, i) => q ? i : -1).filter(i => i >= 0);
    const area = (i: number): number => { const g = new oc.GProp_GProps_1(); oc.BRepGProp.SurfaceProperties_1(body.faces[i], g, false, false); return g.Mass(); };
    const areas = new Map(flats.map(i => [i, area(i)]));
    flats.sort((a, b) => areas.get(b)! - areas.get(a)!);
    const id = () => `f_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
    for (let x = 0; x < flats.length; x++) for (let y = x + 1; y < flats.length; y++) {
      const A = flats[x], B = flats[y], pa = planes[A]!, pb = planes[B]!;
      // The ends face away from each other, and every other face runs from one to the other.
      if (dot(pa.n, pb.n) > -1e-6) continue;
      const others = body.faces.map((_, k) => k).filter(k => k !== A && k !== B);
      if (!others.length || others.some(k => {
        const all = samples[k].flatMap(es => es.pts);
        return !all.some(p => onPlane(p, pa)) || !all.some(p => onPlane(p, pb)) || (planes[k] && (Math.abs(Math.abs(dot(planes[k]!.n, pa.n)) - 1) < 1e-9 || Math.abs(Math.abs(dot(planes[k]!.n, pb.n)) - 1) < 1e-9));
      })) continue;
      const profA = profile(A), profB = profile(B);
      if (!profA || !profB) continue;
      const refA: PlaneRef = { face: { name: body.names[A], hint: this.centroid(body.faces[A]) } }, refB: PlaneRef = { face: { name: body.names[B], hint: this.centroid(body.faces[B]) } };
      const fa = this.planeFrame(refA, body, {}), fb = this.planeFrame(refB, body, {});
      const sa = id(), sb = id(), la = this.loopEnts(sa, fa, profA), lb = this.loopEnts(sb, fb, profB);
      // Connector pairs: the ends of straight side edges that join a corner of each end.
      const corners = (prof: Prof) => prof.flatMap(g => "line" in g ? g.line : "arc" in g ? [g.arc.a, g.arc.b] : []);
      const ca = corners(profA), cb = corners(profB), near = (p: V3, ps: V3[]) => ps.find(q => Math.hypot(...sub3(p, q)) <= tol);
      const joins: [string, string][] = [];
      for (const k of others) for (const es of samples[k]) {
        if (!es.line) continue;
        const p = es.pts[0], q = es.pts[4];
        const [u, v] = onPlane(p, pa) ? [p, q] : [q, p];
        const cu = near(u, ca), cv = near(v, cb);
        if (cu && cv && !joins.some(j => j[0] === la.pt(cu))) joins.push([la.pt(cu), lb.pt(cv)]);
      }
      for (const join of [null, ...joins.slice(0, 2)]) {
        const out: Feature[] = [
          { id: sa, type: "sketch", name: "", plane: refA, ents: la.ents, rels: [], dims: [] } as Feature,
          { id: sb, type: "sketch", name: "", plane: refB, ents: lb.ents, rels: [], dims: [] } as Feature,
          { id: id(), type: "loft", name: "", op: "boss", merge: false, profiles: [sa, sb], ...(join ? { connectors: join } : {}) } as Feature,
          { id: id(), type: "delbody", name: "", bodies: [{ name: body.names[0], hint: this.centroid(body.faces[0]) }] } as Feature];
        let fin: ReturnType<Modeller["evaluate"]>;
        try { fin = this.evaluate(at(out)); } catch { continue; }
        if (!fin.body || this.solids(fin.body.shape) !== 1 || fin.statuses.slice(-out.length).some(st => st.ok === false)) continue;
        if (this.sameVolume(fin.body.shape, body.shape)) return out;
      }
    }
    return null;
  }

  /** Features for a plane square to `d`: a standard plane; else a plane at an angle to one about the standard axis square
   * to `d`; else (a compound angle) a plane about Z, the axis where it meets XY and a plane about that axis. Frames of the
   * new features go into `frames`. `snapAng` rounds a measured angle; with `angTol` (radians) `d` is a measured direction. */
  private squarePlane(d: V3, body: Named | null, frames: Record<string, Frame>, snapAng: (a: number) => number = a => a, angTol?: number): { feats: Feature[]; ref: PlaneRef; fr: Frame } | null {
    const newId = () => `f_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
    const turned = (base: PlaneRef, n: V3, about: LineRef, u: V3, d: V3): { pf: PlaneFeature; fr: Frame } => {
      const dd = dot(n, d) < 0 ? mul(d, -1) : d, a = Math.atan2(dot(dd, cross(u, n)), dot(dd, n));
      const pf = { id: newId(), type: "plane", name: "", base, mode: "angle", offset: { v: 0 }, angle: { v: snapAng(Math.abs(a)) }, about, ...(a < 0 ? { flip: true } : {}) } as PlaneFeature;
      return { pf, fr: this.refPlane(pf, body, frames) };
    };
    const along = (n: V3, v: V3) => angTol ? Math.hypot(...cross(n, v)) < angTol : Math.abs(Math.abs(dot(n, v)) - 1) < 1e-9;
    const STD = ["XY", "XZ", "YZ"] as const;
    const std = STD.find(k => along(STD_FRAMES[k].n, d));
    if (std) return { feats: [], ref: { std }, fr: STD_FRAMES[std] };
    const axes = [["X", [1, 0, 0]], ["Y", [0, 1, 0]], ["Z", [0, 0, 1]]] as [("X" | "Y" | "Z"), V3][];
    const ax = axes.find(([, A]) => Math.abs(dot(A, d)) < (angTol ?? 1e-9));
    let out: { feats: Feature[]; ref: PlaneRef; fr: Frame };
    if (ax) {
      // Of the two standard planes holding the axis, the one nearer square to the hole.
      const base = STD.filter(k => Math.abs(dot(STD_FRAMES[k].n, ax[1])) < 1e-9)
        .sort((a, b) => Math.abs(dot(STD_FRAMES[b].n, d)) - Math.abs(dot(STD_FRAMES[a].n, d)))[0];
      const { pf, fr } = turned({ std: base }, STD_FRAMES[base].n, { std: ax[0] }, ax[1], d);
      out = { feats: [pf], ref: { plane: pf.id }, fr };
    } else {
      const Z: V3 = [0, 0, 1], h = unit(sub3(d, mul(Z, d[2])));
      // Plane 1 is square to the hole's direction seen from above (turned about Z from YZ or XZ); it meets XY
      // along the horizontal line square to the hole, which plane 2 turns about until it is square to it.
      const base = Math.abs(h[0]) >= Math.abs(h[1]) ? "YZ" as const : "XZ" as const;
      const p1 = turned({ std: base }, STD_FRAMES[base].n, { std: "Z" }, Z, h);
      frames[p1.pf.id] = p1.fr;
      const aid = newId();
      const axis = { id: aid, type: "axis", name: "", mode: "planes", planes: [{ std: "XY" }, { plane: p1.pf.id }] } as AxisFeature;
      const af = this.refAxis(axis, body, frames);
      frames[aid] = af;
      const p2 = turned({ plane: p1.pf.id }, p1.fr.n, { axis: aid }, unit(af.n), d);
      frames[p2.pf.id] = p2.fr;
      out = { feats: [p1.pf, axis, p2.pf], ref: { plane: p2.pf.id }, fr: p2.fr };
    }
    return along(out.fr.n, d) ? out : null;
  }

  /**
   * A round tube or rod (FR-FT-102): two flat ends bounded by one circle each (or a spline on one) of one radius,
   * one side face closed in one parameter. Returns the radius and the section centres along the other parameter
   * (K + 1 of them, from one end's centre to the other's), or null.
   */
  private tubeCentres(body: Named, tol: number): { r: number; cen: V3[]; K: number } | null {
    const oc = this.oc;
    const S = oc.GeomAbs_SurfaceType;
    const caps: { c: V3; r: number }[] = [];
    const sides: any[] = [];
    for (const face of body.faces) {
      const ad = new oc.BRepAdaptor_Surface_2(face, true);
      if (ad.GetType() === S.GeomAbs_Plane) {
        const es = this.sub(face, "EDGE");
        if (es.length !== 1) return null;
        // A circle, or a spline lying on one (a pipe's end): around the face's centroid.
        const ca = new oc.BRepAdaptor_Curve_2(es[0]), t0 = ca.FirstParameter(), t1 = ca.LastParameter();
        const c = this.centroid(face), ds = Array.from({ length: 16 }, (_, k) => Math.hypot(...sub3(this.xyz(ca.Value(t0 + ((t1 - t0) * k) / 16)), c)));
        const rr = ds.reduce((x, y) => x + y, 0) / ds.length;
        if (ds.some(x => Math.abs(x - rr) > Math.max(tol, rr * 1e-4))) return null;
        caps.push({ c, r: rr });
      } else sides.push(ad);
    }
    if (caps.length !== 2 || sides.length !== 1 || Math.abs(caps[0].r - caps[1].r) > tol) return null;
    const r = caps[0].r, ad = sides[0];
    // The tube's sections: the parameter that runs round the profile closes on itself.
    const u0 = ad.FirstUParameter(), u1 = ad.LastUParameter(), v0 = ad.FirstVParameter(), v1 = ad.LastVParameter();
    const P = (u: number, v: number) => this.xyz(ad.Value(u, v));
    const uRound = Math.hypot(...sub3(P(u0, (v0 + v1) / 2), P(u1, (v0 + v1) / 2))) <= tol;
    const vRound = Math.hypot(...sub3(P((u0 + u1) / 2, v0), P((u0 + u1) / 2, v1))) <= tol;
    if (uRound === vRound) return null;
    const K = 240, M = 12;
    const cen: V3[] = [];
    for (let k = 0; k <= K; k++) {
      const pts: V3[] = [];
      for (let j = 0; j < M; j++) {
        const a = j / M;
        pts.push(uRound ? P(u0 + (u1 - u0) * a, v0 + (v1 - v0) * k / K) : P(u0 + (u1 - u0) * k / K, v0 + (v1 - v0) * a));
      }
      // The section circle's centre: circumcentres of evenly spread triples (the samples need not be even in angle).
      const cc = (a: V3, b: V3, e: V3): V3 => {
        const u = sub3(b, a), w = sub3(e, a), n = cross(u, w), nn = dot(n, n);
        return add(a, mul(add(mul(cross(n, u), dot(w, w)), mul(cross(w, n), dot(u, u))), 1 / (2 * nn)));
      };
      const c = mul([0, 1, 2, 3].map(j => cc(pts[j], pts[j + 4], pts[j + 8])).reduce((s, p) => add(s, p), [0, 0, 0] as V3), 1 / 4);
      if (pts.some(p => Math.abs(Math.hypot(...sub3(p, c)) - r) > Math.max(tol, r * 1e-3))) return null;
      cen.push(c);
    }
    // Run from the cap the first section sits on.
    const near = (p: V3) => caps.findIndex(q => Math.hypot(...sub3(p, q.c)) <= Math.max(tol, r * 1e-3));
    if (near(cen[0]) < 0 || near(cen[K]) < 0 || near(cen[0]) === near(cen[K])) return null;
    cen[0] = caps[near(cen[0])].c; cen[K] = caps[near(cen[K])].c;
    return { r, cen, K };
  }

  /**
   * The base of a coil spring (FR-FT-102, a sweep path out of one plane): two flat ends bounded by one circle
   * each of one radius and one swept side face around which the tube runs. The tube's centreline (the middle of
   * the side face's sections) must be a helix of constant radius and pitch about an axis along a standard axis:
   * its unit tangents keep one angle to the axis, its points one distance from it, and its height grows evenly
   * with the turn. Comes back as a circle sketch on the standard plane (or an offset plane) through the start,
   * a Helix, a circular-profile Sweep with Merge result off and Delete Body of the import; kept when its helix runs
   * through the centreline turning the same way and the volume matches.
   */
  private baseHelix(upto: Feature[], at: (fs: Feature[]) => PartDoc): Feature[] | null {
    const imports = upto.filter(f => f.type === "import" && !f.suppressed).map(f => `${f.id}:`);
    if (!imports.length) return null;
    const start = this.evaluate(at([]));
    const body = start.body;
    if (!body || this.solids(body.shape) !== 1 || body.names.some(n => !imports.some(p => n.startsWith(p)))) return null;
    const size = this.size(body.shape), tol = Math.max(1e-4, size * 1e-6) * 10;
    const tube = this.tubeCentres(body, tol);
    if (!tube) return null;
    const { r, cen, K } = tube;
    // The axis: square to every difference of unit tangents (they all keep one angle to it).
    const T = cen.slice(0, K).map((c, k) => unit(sub3(cen[k + 1], c)));
    let ax: V3 | null = null, best = 0;
    for (const [i, j] of [[K / 4, K / 2], [K / 3, (2 * K) / 3], [K / 6, K / 3], [K / 2, (3 * K) / 4], [K / 12, K / 6]]) {
      const c = cross(sub3(T[i], T[0]), sub3(T[j], T[0])), l = Math.hypot(...c);
      if (l > best) { best = l; ax = mul(c, 1 / l); }
    }
    if (!ax || best < 1e-3) return null;
    if (dot(ax, sub3(cen[K], cen[0])) < 0) ax = mul(ax, -1);
    // The plane square to the axis: a standard plane, else reference planes turned to it (angles to 0.01° taken as meant).
    const frames: Record<string, Frame> = {};
    const degSnap = (a: number) => { const g = (a * 180) / Math.PI, k = Math.round(g * 100) / 100; return Math.abs(g - k) <= 2e-3 ? (k * Math.PI) / 180 : a; };
    const sq = this.squarePlane(ax, body, frames, degSnap, 1e-4);
    if (!sq) return null;
    const F = sq.fr, d = mul(F.n, Math.sign(dot(F.n, ax)));
    if (sq.feats.length) frames[sq.feats[sq.feats.length - 1].id] ??= F;
    // The circle the centreline lies on, seen along the axis (least squares).
    const xy = cen.map(c => [dot(sub3(c, F.o), F.x), dot(sub3(c, F.o), F.y)] as [number, number]);
    const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], b = [0, 0, 0];
    for (const [x, y] of xy) {
      const row = [x, y, 1], z = -(x * x + y * y);
      for (let i = 0; i < 3; i++) { b[i] += row[i] * z; for (let j = 0; j < 3; j++) A[i][j] += row[i] * row[j]; }
    }
    const det = (m: number[][]) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
    const D0 = det(A);
    if (Math.abs(D0) < 1e-12) return null;
    const sol = [0, 1, 2].map(i => det(A.map((row, k) => row.map((v, j) => j === i ? b[k] : v))) / D0);
    const ox = -sol[0] / 2, oy = -sol[1] / 2, R = Math.sqrt(ox * ox + oy * oy - sol[2]);
    if (!(R > r) || xy.some(([x, y]) => Math.abs(Math.hypot(x - ox, y - oy) - R) > Math.max(tol, R * 1e-3))) return null;
    // Turn and height: height even in the turn.
    const th: number[] = [];
    for (const [x, y] of xy) {
      let a = Math.atan2(y - oy, x - ox);
      if (th.length) { const pr = th[th.length - 1]; while (a - pr > Math.PI) a -= 2 * Math.PI; while (a - pr < -Math.PI) a += 2 * Math.PI; }
      th.push(a);
    }
    const hs = cen.map(c => dot(c, d)), turn = th[K] - th[0], H = hs[K] - hs[0];
    if (Math.abs(turn) < Math.PI || !(H > tol)) return null;
    if (th.some((a, k) => Math.abs(hs[k] - hs[0] - (H * (a - th[0])) / turn) > Math.max(tol, H * 2e-3))) return null;
    // Measured values carry the spline fit's noise: whole ten-thousandths are taken as meant.
    const snap = (x: number) => { const k = Math.round(x * 1e4) / 1e4; return Math.abs(x - k) <= 1e-5 * Math.max(1, Math.abs(x)) ? k : x; };
    const id = () => `f_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
    const h0 = dot(sub3(cen[0], F.o), F.n);
    const lead: Feature[] = [...sq.feats];
    let plane: PlaneRef = sq.ref, fr = F;
    if (Math.abs(h0) > tol) {
      const ref = { id: id(), type: "plane", name: "", base: sq.ref, mode: "offset", offset: { v: snap(Math.abs(h0)) }, ...(h0 < 0 ? { flip: true } : {}) } as PlaneFeature;
      lead.push(ref);
      plane = { plane: ref.id };
      fr = this.refPlane(ref, body, frames);
    }
    // The sketch circle in the plane's own frame (an offset plane may turn it).
    const o3 = add(F.o, add(add(mul(F.x, ox), mul(F.y, oy)), mul(F.n, h0))), q = sub3(o3, fr.o);
    const sid = id(), hid = id();
    const sk = { id: sid, type: "sketch", name: "", plane, rels: [], dims: [], ents: [
      { id: `${sid}c`, t: "point", x: snap(dot(q, fr.x)), y: snap(dot(q, fr.y)) }, { id: `${sid}k`, t: "circle", c: `${sid}c`, r: snap(R) }] } as unknown as Feature;
    const v0p = this.volume(body.shape);
    const goal = sub3(cen[0], o3), aim = Math.atan2(dot(goal, fr.y), dot(goal, fr.x));
    const reverse = dot(fr.n, d) < 0;
    // Which way it turns about the way it runs.
    const cw = (turn > 0) !== (dot(F.n, d) > 0);
    for (const st of [aim, -aim, Math.PI - aim, aim + Math.PI]) {
      const hx = { id: hid, type: "helix", name: "", sketch: sid, mode: "heightRev", pitch: { v: snap((2 * Math.PI * H) / Math.abs(turn)) }, revs: { v: snap(Math.abs(turn) / (2 * Math.PI)) },
        height: { v: snap(H) }, ...(snap(st) ? { start: { v: snap(st) } } : {}), ...(cw ? { cw: true } : {}), ...(reverse ? { reverse: true } : {}) } as unknown as Feature;
      const probe = this.evaluate(at([...lead, sk, hx]));
      const pts = probe.curves[hid];
      if (!pts?.length || Math.hypot(...sub3(pts[0], cen[0])) > Math.max(tol, R * 1e-3) || Math.hypot(...sub3(pts[pts.length - 1], cen[K])) > Math.max(tol, R * 1e-3)) continue;
      // It turns the same way as it climbs (a mirror image ends in the same place only after whole half turns).
      let pa = th[0], bad = false;
      for (const p of pts) {
        let a = Math.atan2(dot(sub3(p, F.o), F.y) - oy, dot(sub3(p, F.o), F.x) - ox);
        while (a - pa > Math.PI) a -= 2 * Math.PI;
        while (a - pa < -Math.PI) a += 2 * Math.PI;
        pa = a;
        if (Math.abs(dot(p, d) - hs[0] - (H * (a - th[0])) / turn) > Math.max(tol, H * 2e-3)) { bad = true; break; }
      }
      if (bad) continue;
      const out: Feature[] = [...lead, sk, hx,
        { id: id(), type: "sweep", name: "", op: "boss", merge: false, circular: { v: snap(2 * r) }, path: { helix: hid } } as Feature,
        { id: id(), type: "delbody", name: "", bodies: [{ name: body.names[0], hint: this.centroid(body.faces[0]) }] } as Feature];
      const fin = this.evaluate(at(out));
      if (!fin.body || this.solids(fin.body.shape) !== 1 || fin.statuses.slice(-out.length).some(x => x.ok === false)) return null;
      if (Math.abs(this.volume(fin.body.shape) - v0p) > 1e-4 * v0p) return null;
      return out;
    }
    return null;
  }

  /**
   * The base of a round tube or rod swept along a free 3D curve (FR-FT-102), tried after `baseHelix`: the section
   * centres become a 3D sketch spline through every 8th of them (fixed points), a circular new-body Sweep follows it
   * and the import is deleted. The spline only runs through samples of the centreline, so the volume is kept within
   * 1e-3 rather than exactly. A straight rod is left to the extrude.
   */
  private baseCurve(upto: Feature[], at: (fs: Feature[]) => PartDoc): Feature[] | null {
    const imports = upto.filter(f => f.type === "import" && !f.suppressed).map(f => `${f.id}:`);
    if (!imports.length) return null;
    const start = this.evaluate(at([]));
    const body = start.body;
    if (!body || this.solids(body.shape) !== 1 || body.names.some(n => !imports.some(p => n.startsWith(p)))) return null;
    const size = this.size(body.shape), tol = Math.max(1e-4, size * 1e-6) * 10;
    const tube = this.tubeCentres(body, tol);
    if (!tube) return null;
    const { r, cen, K } = tube;
    const chord = sub3(cen[K], cen[0]), L = Math.hypot(...chord);
    if (L > tol && cen.every(c => Math.hypot(...cross(sub3(c, cen[0]), mul(chord, 1 / L))) <= tol)) return null;
    const snap = (x: number) => { const k = Math.round(x * 1e4) / 1e4; return Math.abs(x - k) <= 1e-5 * Math.max(1, Math.abs(x)) ? k : x; };
    const id = () => `f_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
    const sid = id(), step = 8;
    const idx: number[] = [];
    for (let k = 0; k < K; k += step) idx.push(k);
    idx.push(K);
    const pts = idx.map((k, i) => ({ id: `${sid}p${i}`, p: cen[k].map(snap) as V3, fixed: true }));
    const sk: Sketch3dFeature = { id: sid, type: "sketch3d", name: "", pts, segs: [{ id: `${sid}s`, t: "spline", pts: pts.map(q => q.id) }], rels: [], dims: [] };
    const out: Feature[] = [sk,
      { id: id(), type: "sweep", name: "", op: "boss", merge: false, circular: { v: snap(2 * r) }, path: { curve: sid } } as Feature,
      { id: id(), type: "delbody", name: "", bodies: [{ name: body.names[0], hint: this.centroid(body.faces[0]) }] } as Feature];
    const v0 = this.volume(body.shape), fin = this.evaluate(at(out));
    if (!fin.body || this.solids(fin.body.shape) !== 1 || fin.statuses.slice(-out.length).some(x => x.ok === false)) return null;
    if (Math.abs(this.volume(fin.body.shape) - v0) > 1e-3 * v0) return null;
    return out;
  }

  /** Path sketch (with its plane) + profile sketch on end face `capI` + a new-body Sweep + Delete Body of the import, kept at the same volume. */
  private sweepOut(body: Named, chain: ({ line: [V3, V3] } | { arc: { c: V3; a: V3; b: V3; m: V3 } })[], c0: V3, capI: number, prof: ExtrudeFind["segs"],
    at: (fs: Feature[]) => PartDoc, tol: number, size: number): Feature[] | null {
    // The path's plane: from the points and bend centres.
    const P: V3[] = [c0];
    for (const g of chain) if ("line" in g) P.push(g.line[1], g.line[0]); else P.push(g.arc.a, g.arc.b, g.arc.c, g.arc.m);
    let n: V3 | null = null;
    for (let i = 1; i < P.length && !n; i++) for (let j = i + 1; j < P.length && !n; j++) {
      const c = cross(sub3(P[i], P[0]), sub3(P[j], P[0]));
      if (Math.hypot(...c) > tol * size) n = unit(c);
    }
    if (!n || P.some(p => Math.abs(dot(sub3(p, P[0]), n!)) > tol)) return null;
    const id = () => `f_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
    let plane: PlaneRef | null = null, fr: Frame | null = null;
    const lead: Feature[] = [];
    for (const std of ["XY", "XZ", "YZ"] as const) {
      const F = STD_FRAMES[std];
      if (Math.abs(Math.abs(dot(n, F.n)) - 1) > 1e-9) continue;
      const h = dot(P[0], F.n);
      if (Math.abs(h) <= tol) { plane = { std }; fr = F; break; }
      const ref = { id: id(), type: "plane", name: "", base: { std }, mode: "offset", offset: { v: Math.abs(h) }, ...(h < 0 ? { flip: true } : {}) } as PlaneFeature;
      fr = this.refPlane(ref, body, {});
      lead.push(ref);
      plane = { plane: ref.id };
      break;
    }
    if (!plane || !fr) return null;
    const pathId = id(), { ents: pathEnts } = this.loopEnts(pathId, fr, chain);
    const capPlane: PlaneRef = { face: { name: body.names[capI], hint: this.centroid(body.faces[capI]) } };
    const cfr = this.planeFrame(capPlane, body, {});
    const profId = id(), { ents: profEnts } = this.loopEnts(profId, cfr, prof);
    const out: Feature[] = [...lead,
      { id: pathId, type: "sketch", name: "", plane, ents: pathEnts, rels: [], dims: [] } as Feature,
      { id: profId, type: "sketch", name: "", plane: capPlane, ents: profEnts, rels: [], dims: [] } as Feature,
      { id: id(), type: "sweep", name: "", op: "boss", merge: false, profile: profId, path: { sketch: pathId } } as Feature,
      { id: id(), type: "delbody", name: "", bodies: [{ name: body.names[0], hint: this.centroid(body.faces[0]) }] } as Feature];
    const fin = this.evaluate(at(out));
    if (!fin.body || this.solids(fin.body.shape) !== 1 || fin.statuses.slice(-out.length).some(st => st.ok === false)) return null;
    return this.sameVolume(fin.body.shape, body.shape) ? out : null;
  }

  /** Sketch + extrude pairs for finds, each on the flat face of `body` its loop lies on. */
  private extrudeFeatures(finds: ExtrudeFind[], body: Named, frames: Record<string, Frame>): Feature[] | null {
    const id = () => `f_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
    const tol = Math.max(1e-4, this.size(body.shape) * 1e-6) * 10;
    const feats: Feature[] = [];
    for (const c of finds) {
      const fi = this.flatFaceAt(body, c.p, c.n, tol);
      if (fi < 0) return null;
      const plane: PlaneRef = { face: { name: body.names[fi], hint: this.centroid(body.faces[fi]) } };
      const fr = this.planeFrame(plane, body, frames);
      const sid = id(), { ents } = this.loopEnts(sid, fr, c.segs);
      feats.push({ id: sid, type: "sketch", name: "", plane, ents, rels: [], dims: [] } as Feature,
        { id: id(), type: "extrude", name: "", sketch: sid, op: c.op, end: c.end, depth: { v: c.depth } } as Feature);
    }
    return feats;
  }

  /** One round of Recognize Extrudes on the body at the end of `doc`: the Delete Face, then the sketch + extrude pairs, checked by volume. */
  private extrudeRound(doc: PartDoc): { feats: Feature[]; finds: ExtrudeFind[] } | null {
    const oc = this.oc;
    const at = (fs: Feature[]): PartDoc => ({ ...doc, features: [...doc.features, ...fs] });
    const body = this.evaluate(doc).body;
    if (!body || this.solids(body.shape) < 1) return null;
    const v0 = this.volume(body.shape);
    const tol = Math.max(1e-4, this.size(body.shape) * 1e-6) * 10;
    const S = oc.GeomAbs_SurfaceType, C = oc.GeomAbs_CurveType;
    const emap = new oc.TopTools_IndexedMapOfShape_1();
    oc.TopExp.MapShapes_1(body.shape, oc.TopAbs_ShapeEnum.TopAbs_EDGE, emap);
    const users: number[][] = Array.from({ length: emap.Extent() + 1 }, () => []);
    const edges = body.faces.map((f, i) => this.sub(f, "EDGE").map(e => { const k = emap.FindIndex(e); if (k > 0 && !users[k].includes(i)) users[k].push(i); return { e, k }; }));
    const across = (i: number, k: number) => users[k]?.find(j => j !== i) ?? -1;
    const neighbours = (i: number) => [...new Set(edges[i].map(x => across(i, x.k)).filter(j => j >= 0))];
    type Kind = { pln?: V3; cyl?: { o: V3; d: V3; r: number } };
    const kinds: Kind[] = body.faces.map(face => {
      const ad = new oc.BRepAdaptor_Surface_2(face, true), ty = ad.GetType();
      if (ty === S.GeomAbs_Plane) return { pln: this.faceNormalAt(face) };
      if (ty === S.GeomAbs_Cylinder) { const ax = ad.Cylinder().Axis(); return { cyl: { o: this.xyz(ax.Location()), d: unit(this.xyz(ax.Direction())), r: ad.Cylinder().Radius() } }; }
      return {};
    });
    const ends = (e: any): { a: V3; b: V3; m: V3; ca: any } => {
      const ca = new oc.BRepAdaptor_Curve_2(e), t0 = ca.FirstParameter(), t1 = ca.LastParameter();
      return { a: this.xyz(ca.Value(t0)), b: this.xyz(ca.Value(t1)), m: this.xyz(ca.Value((t0 + t1) / 2)), ca };
    };
    type Seg = ExtrudeFind["segs"][0];
    type Cand = ExtrudeFind & { face: number; del: number[]; key: string; rank?: number };
    const cands: Cand[] = [];
    const areaOf = (i: number): number => { const g = new oc.GProp_GProps_1(); oc.BRepGProp.SurfaceProperties_1(body.faces[i], g, false, false); return g.Mass(); };
    body.faces.forEach((face, i) => {
      const n = kinds[i].pln;
      if (!n) return;
      const wmap = new oc.TopTools_IndexedMapOfShape_1();
      oc.TopExp.MapShapes_1(face, oc.TopAbs_ShapeEnum.TopAbs_WIRE, wmap);
      if (wmap.Extent() < 2) return;
      const outer = oc.BRepTools.OuterWire(face);
      for (let w = 1; w <= wmap.Extent(); w++) {
        const wire = wmap.FindKey(w);
        if (wire.IsSame(outer)) continue;
        const segs: Seg[] = [], walls: number[] = [];
        let ok = true, P: V3 | null = null;
        for (const e of this.sub(wire, "EDGE")) {
          const j = across(i, emap.FindIndex(e));
          const k = j >= 0 ? kinds[j] : {};
          if (!(k.pln && Math.abs(dot(k.pln, n)) < 1e-6) && !(k.cyl && Math.abs(Math.abs(dot(k.cyl.d, n)) - 1) < 1e-6)) { ok = false; break; }
          const x = ends(e), ct = x.ca.GetType();
          P ??= x.a;
          if (ct === C.GeomAbs_Line) segs.push({ line: [x.a, x.b] });
          else if (ct === C.GeomAbs_Circle) {
            const c = this.xyz(x.ca.Circle().Location()), r = x.ca.Circle().Radius();
            if (Math.abs(Math.abs(x.ca.LastParameter() - x.ca.FirstParameter()) - 2 * Math.PI) < 1e-9) segs.push({ circle: { c, r } });
            else segs.push({ arc: { c, a: x.a, b: x.b, m: x.m } });
          } else { ok = false; break; }
          if (!walls.includes(j)) walls.push(j);
        }
        if (!ok || !P || !walls.length) continue;
        // How far the side faces run from the face, and which way.
        let lo = 0, hi = 0;
        for (const j of walls) for (const { e } of edges[j]) { const x = ends(e); for (const p of [x.a, x.b, x.m]) { const h = dot(sub3(p, P), n); lo = Math.min(lo, h); hi = Math.max(hi, h); } }
        if ((lo < -tol) === (hi > tol)) continue;
        const up = hi > tol, depth = up ? hi : -lo;
        const reach = (j: number) => { let m = 0; for (const { e } of edges[j]) { const x = ends(e); for (const p of [x.a, x.b]) m = Math.max(m, Math.abs(dot(sub3(p, P!), n))); } return m; };
        if (walls.some(j => Math.abs(reach(j) - depth) > tol)) continue;
        const far = [...new Set(walls.flatMap(neighbours))].filter(j => j !== i && !walls.includes(j));
        if (!far.length) continue;
        const enclosed = far.every(j => kinds[j].pln && dot(kinds[j].pln!, n) > 1 - 1e-6 && neighbours(j).every(q => walls.includes(q)));
        let cand: Cand | null = null;
        const key = [...walls].sort((a, b) => a - b).join(",");
        if (enclosed) cand = { face: i, p: P, n, op: up ? "boss" : "cut", end: "blind", depth, del: [...walls, ...far], segs, key };
        else if (!up && far.length === 1 && kinds[far[0]].pln && dot(kinds[far[0]].pln!, n) < -1 + 1e-6) cand = { face: i, p: P, n, op: "cut", end: "through", depth, del: walls, segs, key };
        if (!cand) continue;
        // A round pocket is a hole: Recognize Holes makes it a Hole feature.
        const c0 = kinds[walls[0]].cyl;
        if (cand.op === "cut" && c0 && walls.every(j => { const c = kinds[j].cyl; return !!c && Math.abs(c.r - c0.r) < tol && Math.hypot(...cross(sub3(c.o, c0.o), c0.d)) < tol; })) continue;
        if (!cands.some(c => c.key === key)) cands.push(cand);
      }
    });
    // Cuts open to the side (a step, a slot across a face, a notch at an edge): a flat floor with one outline,
    // some of its edges under walls that stand square to it up to one flat top, the others on the outside of
    // the body. The floor's outline, lifted to the top, is the sketch of a blind cut.
    body.faces.forEach((face, i) => {
      const n = kinds[i].pln;
      if (!n) return;
      const wmap = new oc.TopTools_IndexedMapOfShape_1();
      oc.TopExp.MapShapes_1(face, oc.TopAbs_ShapeEnum.TopAbs_WIRE, wmap);
      if (wmap.Extent() !== 1) return;
      const raw: Seg[] = [], walls: number[] = [];
      let P: V3 | null = null, open = 0, h = 0;
      for (const e of this.sub(wmap.FindKey(1), "EDGE")) {
        const j = across(i, emap.FindIndex(e));
        if (j < 0) return;
        const x = ends(e), ct = x.ca.GetType();
        P ??= x.a;
        if (ct === C.GeomAbs_Line) raw.push({ line: [x.a, x.b] });
        else if (ct === C.GeomAbs_Circle) {
          if (Math.abs(Math.abs(x.ca.LastParameter() - x.ca.FirstParameter()) - 2 * Math.PI) < 1e-9) return;
          raw.push({ arc: { c: this.xyz(x.ca.Circle().Location()), a: x.a, b: x.b, m: x.m } });
        } else return;
        const k = kinds[j];
        let lo = 0, hi = 0;
        for (const { e: we } of edges[j]) { const y = ends(we); for (const p of [y.a, y.b, y.m]) { const d = dot(sub3(p, P), n); lo = Math.min(lo, d); hi = Math.max(hi, d); } }
        const square = (k.pln && Math.abs(dot(k.pln, n)) < 1e-6) || (k.cyl && Math.abs(Math.abs(dot(k.cyl.d, n)) - 1) < 1e-6);
        if (square && hi > tol && lo > -tol) {
          if (h && Math.abs(hi - h) > tol) return;
          h = hi;
          if (!walls.includes(j)) walls.push(j);
        } else if (lo < -tol) open++;
        else return;
      }
      if (!P || !walls.length || !open || walls.includes(i)) return;
      // Every wall ends under a flat top at that height.
      const isTop = (j: number) => j !== i && !walls.includes(j) && !!kinds[j].pln && dot(kinds[j].pln!, n) > 1 - 1e-6
        && Math.abs(dot(sub3(ends(edges[j][0].e).a, P!), n) - h) < tol;
      const tops = [...new Set(walls.flatMap(neighbours))].filter(isTop);
      if (!tops.length || walls.some(j => !neighbours(j).some(q => tops.includes(q)))) return;
      const up = (p: V3): V3 => [p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h];
      const segs: Seg[] = raw.map(sg => "line" in sg ? { line: [up(sg.line[0]), up(sg.line[1])] }
        : "arc" in sg ? { arc: { c: up(sg.arc.c), a: up(sg.arc.a), b: up(sg.arc.b), m: up(sg.arc.m) } } : sg);
      const key = [i, ...walls].sort((a, b) => a - b).join(",") + "|open";
      const top = edges[tops[0]].map(x => across(tops[0], x.k)).some(j => walls.includes(j)) ? ends(edges[tops[0]].find(x => walls.includes(across(tops[0], x.k)))!.e).m : up(P);
      cands.push({ face: tops[0], p: top, n, op: "cut", end: "blind", depth: h, del: [i, ...walls], segs, key, rank: tops.reduce((a, j) => a + areaOf(j), 0) });
    });
    // Notches cut right through at the outline of a flat face: a run of side walls joined by inside corners
    // (or round inside walls), reaching the opposite face. The run, closed along the outline the neighbours
    // would have without it, is the sketch of a through cut.
    const near = (p: V3, q: V3) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < tol;
    body.faces.forEach((face, i) => {
      const n = kinds[i].pln;
      if (!n) return;
      type OE = { j: number; a: V3; b: V3; m: V3; seg: Seg | null; line: boolean; wall: boolean; inCyl: boolean };
      const raw: OE[] = [];
      for (const e of this.sub(oc.BRepTools.OuterWire(face), "EDGE")) {
        const j = across(i, emap.FindIndex(e));
        if (j < 0) return;
        const x = ends(e), ct = x.ca.GetType(), k = kinds[j];
        let seg: Seg | null = null;
        if (ct === C.GeomAbs_Line) seg = { line: [x.a, x.b] };
        else if (ct === C.GeomAbs_Circle && Math.abs(Math.abs(x.ca.LastParameter() - x.ca.FirstParameter()) - 2 * Math.PI) > 1e-9) seg = { arc: { c: this.xyz(x.ca.Circle().Location()), a: x.a, b: x.b, m: x.m } };
        const wall = !!seg && (!!(k.pln && Math.abs(dot(k.pln, n)) < 1e-6) || !!(k.cyl && Math.abs(Math.abs(dot(k.cyl.d, n)) - 1) < 1e-6));
        // A round wall with the material outside it.
        const inCyl = wall && !!k.cyl && dot(this.normalNear(body.faces[j], x.m), sub3(x.m, k.cyl.o)) - dot(this.normalNear(body.faces[j], x.m), k.cyl.d) * dot(sub3(x.m, k.cyl.o), k.cyl.d) < 0;
        raw.push({ j, a: x.a, b: x.b, m: x.m, seg, line: ct === C.GeomAbs_Line, wall, inCyl });
      }
      if (raw.length < 4) return;
      // In order round the outline, each edge running a → b.
      const ord: OE[] = [raw[0]], left = raw.slice(1);
      if (!left.some(e => near(e.a, raw[0].b) || near(e.b, raw[0].b))) ord[0] = { ...raw[0], a: raw[0].b, b: raw[0].a };
      while (left.length) {
        const last = ord[ord.length - 1];
        const k = left.findIndex(e => near(e.a, last.b) || near(e.b, last.b));
        if (k < 0) return;
        const e = left.splice(k, 1)[0];
        ord.push(near(e.a, last.b) ? e : { ...e, a: e.b, b: e.a });
      }
      const N = ord.length;
      // The corner after edge k: inside (the walls close on each other), smooth onto a round inside wall, or outside.
      const inside = ord.map((e, k) => {
        const f = ord[(k + 1) % N];
        if (!e.wall || !f.wall || e.j === f.j) return e.wall && f.wall && e.j === f.j && e.inCyl;
        const d = dot(this.normalNear(body.faces[f.j], e.b), sub3(e.m, e.b));
        if (d > tol * 1e-2 && d > 1e-6 * Math.hypot(...sub3(e.m, e.b))) return true;
        return Math.abs(d) <= 1e-6 * Math.hypot(...sub3(e.m, e.b)) + tol * 1e-2 && (e.inCyl || f.inCyl);
      });
      if (inside.every(Boolean)) return;
      const start = inside.findIndex((v, k) => !v && (inside[(k + 1) % N] || ord[(k + 1) % N].inCyl));
      if (start < 0) return;
      for (let s = 1; s <= N; s++) {
        const k0 = (start + s) % N;
        if (inside[(k0 - 1 + N) % N] || !(inside[k0] || ord[k0].inCyl)) continue;
        let len = 1;
        while (len < N && inside[(k0 + len - 1) % N]) len++;
        const run = Array.from({ length: len }, (_, q) => ord[(k0 + q) % N]);
        if (len >= N - 1 || run.some(e => !e.wall || !e.seg)) continue;
        const walls = [...new Set(run.map(e => e.j))];
        const P = run[0].a;
        const reach = (j: number) => { let m = 0, up = 0; for (const { e } of edges[j]) { const x = ends(e); for (const p of [x.a, x.b]) { const h = dot(sub3(p, P), n); m = Math.max(m, -h); up = Math.max(up, h); } } return up > tol ? -1 : m; };
        const depth = reach(walls[0]);
        if (!(depth > tol) || walls.some(j => Math.abs(reach(j) - depth) > tol)) continue;
        const far = [...new Set(walls.flatMap(neighbours))].filter(j => j !== i && !walls.includes(j));
        const bottoms = far.filter(j => kinds[j].pln && dot(kinds[j].pln!, n) < -1 + 1e-6);
        if (bottoms.length !== 1 || far.some(j => kinds[j].pln && dot(kinds[j].pln!, n) > 1 - 1e-6) || walls.some(j => !neighbours(j).includes(bottoms[0]))) continue;
        // Closing the run: along the neighbours' lines to where they meet, else straight across.
        const S = run[0].a, T = run[len - 1].b, prev = ord[(k0 - 1 + N) % N], next = ord[(k0 + len) % N];
        const segs: Seg[] = run.map(e => e.seg!);
        let X: V3 | null = null;
        if (prev.line && next.line) {
          const u = unit(sub3(prev.b, prev.a)), v = unit(sub3(next.b, next.a)), w = sub3(T, S), cuv = cross(u, v), den = dot(cuv, cuv);
          if (den > 1e-12) { const t = dot(cross(w, v), cuv) / den; X = [S[0] + u[0] * t, S[1] + u[1] * t, S[2] + u[2] * t]; }
        }
        if (X && !near(X, S) && !near(X, T)) segs.push({ line: [T, X] }, { line: [X, S] });
        else segs.push({ line: [T, S] });
        const key = [...walls].sort((a, b) => a - b).join(",");
        if (!cands.some(c => c.key === key)) cands.push({ face: i, p: run[0].m, n, op: "cut", end: "through", depth, del: walls, segs, key, rank: areaOf(i) });
      }
    });
    // A face two finds would delete, or one a find stands on, goes to one of them only.
    // A notch reads two ways (through from one face, blind and open from the next): the larger sketch face wins.
    const order = [...cands.filter(c => c.rank === undefined), ...cands.filter(c => c.rank !== undefined).sort((a, b) => b.rank! - a.rank!)];
    const picked: Cand[] = [];
    for (const c of order) if (!picked.some(p => p.del.some(j => c.del.includes(j) || j === c.face) || c.del.includes(p.face))) picked.push(c);
    if (!picked.length) return null;
    const ref = (i: number): FaceRef => ({ name: body.names[i], hint: this.centroid(body.faces[i]) });
    const attempt = (cs: Cand[]): Feature[] | null => {
      try {
        const del: Feature = { id: `f_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`, type: "delface", name: "", faces: cs.flatMap(c => c.del).map(ref) } as Feature;
        const after = this.evaluate(at([del]));
        if (after.statuses.at(-1)?.ok === false || !after.body) return null;
        const made = this.extrudeFeatures(cs, after.body, after.frames);
        if (!made) return null;
        const feats = [del, ...made];
        const fin = this.evaluate(at(feats));
        if (!fin.body || fin.statuses.slice(-feats.length).some(s => s.ok === false)) return null;
        return Math.abs(this.volume(fin.body.shape) - v0) <= 1e-6 * Math.abs(v0) + 1e-9 ? feats : null;
      } catch { return null; }
    };
    const whole = attempt(picked);
    if (whole) return { feats: whole, finds: picked };
    if (picked.length === 1) return null;
    // Not all of them: the ones that come back the same on their own are added one at a time.
    let got: Cand[] = [], out: Feature[] | null = null;
    for (const c of picked.slice(0, 40)) { const r = attempt([...got, c]); if (r) { got = [...got, c]; out = r; } }
    return out ? { feats: out, finds: got } : null;
  }

  private blendFeatures(r: RecognizedBlends, id: () => string): Feature[] {
    return [
      ...r.chamfers.map(g => ({ id: id(), type: "chamfer", name: "", distance: { v: g.distance }, ...(g.distance2 ? { mode: "two", distance2: { v: g.distance2 } } : {}), edges: g.edges }) as Feature),
      ...r.fillets.map(g => ({ id: id(), type: "fillet", name: "", radius: { v: g.radius }, ...(g.variable ? { variable: true } : {}), edges: g.edges }) as Feature)];
  }

  /**
   * A variable radius fillet (FR-FT-032, FR-FT-102): a B-spline face with four edges, tangent to the faces
   * across two of them and ending on the faces across the other two. Each end edge is a section of the
   * blend: its ends touch the two tangent faces, whose normals there differ by the arc's angle φ, so the
   * radius at that end is the chord over 2·sin(φ/2). Two equal ends make a plain fillet of that radius.
   */
  private variableBlend(body: Named, i: number, nbr: number[], tol: number): { i: number; kind: "fillet"; r: number; r2?: number; at?: V3; sides: [number, number]; mid: V3 } | null {
    const face = body.faces[i], es = this.sub(face, "EDGE");
    if (es.length !== 4 || nbr.some(j => j < 0)) return null;
    const tang: number[] = [], ends: number[] = [];
    es.forEach((e, n) => {
      const m = this.edgeMid(e);
      (dot(this.normalNear(face, m), this.normalNear(body.faces[nbr[n]], m)) > 1 - 1e-4 ? tang : ends).push(n);
    });
    if (tang.length !== 2 || ends.length !== 2 || nbr[tang[0]] === nbr[tang[1]]) return null;
    const [A, B] = [nbr[tang[0]], nbr[tang[1]]];
    const oc = this.oc, ends2 = (e: any): [V3, V3] => [this.xyz(oc.BRep_Tool.Pnt(oc.TopExp.FirstVertex(e, true))), this.xyz(oc.BRep_Tool.Pnt(oc.TopExp.LastVertex(e, true)))];
    const onA = ends2(es[tang[0]]);
    const radius = (n: number) => {
      let [p, q] = ends2(es[n]);
      // p is the end on the first tangent face (it is a vertex of the edge shared with it).
      if (Math.min(...onA.map(v => d3(v, q))) < Math.min(...onA.map(v => d3(v, p)))) [p, q] = [q, p];
      const c = Math.max(-1, Math.min(1, dot(this.normalNear(body.faces[A], p), this.normalNear(body.faces[B], q))));
      const phi = Math.acos(c);
      if (phi < 0.05 || phi > Math.PI - 0.05) return NaN;
      return { r: d3(p, q) / (2 * Math.sin(phi / 2)), at: mul(add(p, q), 0.5) };
    };
    const e0 = radius(ends[0]), e1 = radius(ends[1]);
    if (typeof e0 === "number" || typeof e1 === "number" || !(e0.r > tol) || !(e1.r > tol)) return null;
    const mid = this.centroid(face);
    if (Math.abs(e0.r - e1.r) <= 1e-4 * Math.max(e0.r, e1.r)) return { i, kind: "fillet", r: (e0.r + e1.r) / 2, sides: [A, B], mid };
    return { i, kind: "fillet", r: e0.r, r2: e1.r, at: e0.at, sides: [A, B], mid };
  }

  /** `skip` = names of faces that are not blends (countersinks Recognize Features gives to the holes). */
  private blendRound(doc: PartDoc, skip: string[] = []): RecognizedBlends {
    const oc = this.oc;
    const none: RecognizedBlends = { faces: [], fillets: [], chamfers: [] };
    const body = this.evaluate(doc).body;
    if (!body || this.solids(body.shape) < 1) return none;
    const v0 = this.volume(body.shape);
    const tol = Math.max(1e-4, this.size(body.shape) * 1e-6);
    const emap = new oc.TopTools_IndexedMapOfShape_1();
    oc.TopExp.MapShapes_1(body.shape, oc.TopAbs_ShapeEnum.TopAbs_EDGE, emap);
    const users: number[][] = Array.from({ length: emap.Extent() + 1 }, () => []);
    const edges = body.faces.map((f, i) => this.sub(f, "EDGE").map(e => { const k = emap.FindIndex(e); if (k > 0) users[k].push(i); return { e, k }; }));
    const across = (i: number, k: number) => users[k]?.find(j => j !== i) ?? -1;
    const area = (x: any) => { const g = new oc.GProp_GProps_1(); oc.BRepGProp.SurfaceProperties_1(x, g, false, false); return Math.abs(g.Mass()); };
    type Cand = { i: number; kind: "fillet" | "chamfer"; r: number; r2?: number; first?: V3; at?: V3; sides: [number, number]; mid: V3 };
    const cands: Cand[] = [], spheres: number[] = [];
    const S = oc.GeomAbs_SurfaceType, C = oc.GeomAbs_CurveType;
    body.faces.forEach((face, i) => {
      const ad = new oc.BRepAdaptor_Surface_2(face, true);
      const ty = ad.GetType();
      if (ty === S.GeomAbs_Sphere) { spheres.push(i); return; }
      const cyl = ty === S.GeomAbs_Cylinder, tor = ty === S.GeomAbs_Torus, pln = ty === S.GeomAbs_Plane, cone = ty === S.GeomAbs_Cone;
      if (skip.includes(body.names[i])) return;
      if (ty === S.GeomAbs_BSplineSurface) { const c = this.variableBlend(body, i, edges[i].map(x => across(i, x.k)), tol); if (c) cands.push(c); return; }
      if (!cyl && !tor && !pln && !cone) return;
      const axis = cyl ? unit(this.xyz(ad.Cylinder().Axis().Direction())) : tor ? unit(this.xyz(ad.Torus().Axis().Direction())) : cone ? unit(this.xyz(ad.Cone().Axis().Direction())) : null;
      // The long edges: straight along the axis (cylinder), circles about the axis (torus), straight (flat).
      const sides: { j: number; m: V3; d: V3; nj: V3; ni: V3; r?: number; z?: number }[] = [];
      for (const { e, k } of edges[i]) {
        const j = across(i, k);
        if (j < 0) continue;
        const ca = new oc.BRepAdaptor_Curve_2(e), ct = ca.GetType();
        let d: V3, r: number | undefined, z: number | undefined;
        if (tor || cone) {
          if (ct !== C.GeomAbs_Circle) continue;
          d = unit(this.xyz(ca.Circle().Axis().Direction()));
          if (Math.abs(Math.abs(dot(d, axis!)) - 1) > 1e-6) continue;
          r = ca.Circle().Radius();
          z = dot(this.xyz(ca.Circle().Location()), axis!);
        } else {
          if (ct !== C.GeomAbs_Line) continue;
          d = unit(this.xyz(ca.Line().Direction()));
          if (cyl && Math.abs(Math.abs(dot(d, axis!)) - 1) > 1e-6) continue;
        }
        const m = this.xyz(ca.Value((ca.FirstParameter() + ca.LastParameter()) / 2));
        sides.push({ j, m, d, nj: this.normalNear(body.faces[j], m), ni: this.normalNear(face, m), r, z });
      }
      if (cone) {
        // A chamfer on a round edge: a cone leaning equally on the faces across its two circles (several arcs of one circle count once).
        const rings: typeof sides = [];
        for (const sd of sides) if (!rings.some(q => q.j === sd.j && Math.abs(q.r! - sd.r!) < tol && Math.abs(q.z! - sd.z!) < tol)) rings.push(sd);
        if (rings.length !== 2 || rings[0].j === rings[1].j) return;
        const [A, B] = rings, ca = dot(A.ni, A.nj), cb = dot(B.ni, B.nj);
        if (Math.abs(ca - cb) > 1e-6 || ca < 0.05 || ca > 0.999) return;
        const dist = Math.hypot(A.r! - B.r!, A.z! - B.z!) / (2 * ca);
        if (!(dist > tol)) return;
        cands.push({ i, kind: "chamfer", r: dist, sides: [A.j, B.j], mid: this.centroid(face) });
        return;
      }
      if (!pln) {
        const tang = sides.filter(s => dot(s.ni, s.nj) > 1 - 1e-5);
        if (tang.length !== 2 || tang[0].j === tang[1].j) return;
        const span = tor ? Math.abs(ad.LastVParameter() - ad.FirstVParameter()) : Math.abs(ad.LastUParameter() - ad.FirstUParameter());
        if (span > Math.PI - 1e-3) return;
        cands.push({ i, kind: "fillet", r: cyl ? ad.Cylinder().Radius() : ad.Torus().MinorRadius(), sides: [tang[0].j, tang[1].j], mid: this.centroid(face) });
        return;
      }
      // A chamfer leans against both neighbours along parallel edges and is the smallest face of the three.
      const pairs: [typeof sides[0], typeof sides[0]][] = [];
      for (let a = 0; a < sides.length; a++) for (let b = a + 1; b < sides.length; b++) {
        const A = sides[a], B = sides[b];
        if (A.j === B.j || Math.abs(Math.abs(dot(A.d, B.d)) - 1) > 1e-6) continue;
        const ca = dot(A.ni, A.nj), cb = dot(B.ni, B.nj);
        if (ca < 0.05 || ca > 0.999 || cb < 0.05 || cb > 0.999) continue;
        pairs.push([A, B]);
      }
      if (pairs.length !== 1) return;
      const [A, B] = pairs[0];
      const a0 = area(face);
      if (a0 > 0.9 * Math.min(area(body.faces[A.j]), area(body.faces[B.j]))) return;
      const q = sub3(B.m, A.m), w = Math.hypot(...sub3(q, mul(A.d, dot(q, A.d))));
      // In the section square to the edge the chamfer, of width w, closes a triangle with the two faces: it turns
      // by a from the first face and by b from the second, so the distances along them are w·sin b and w·sin a over sin(a + b).
      const a = Math.acos(dot(A.ni, A.nj)), b = Math.acos(dot(B.ni, B.nj));
      if (a + b > Math.PI - 0.05) return;
      const d1 = w * Math.sin(b) / Math.sin(a + b), d2 = w * Math.sin(a) / Math.sin(a + b);
      if (!(d1 > tol) || !(d2 > tol)) return;
      if (Math.abs(d1 - d2) <= 1e-6 * Math.max(d1, d2)) cands.push({ i, kind: "chamfer", r: d1, sides: [A.j, B.j], mid: this.centroid(face) });
      else cands.push({ i, kind: "chamfer", r: d1, r2: d2, first: A.nj, sides: [A.j, B.j], mid: this.centroid(face) });
    });
    // A blend another blend ends on waits for the next round.
    const under = new Set(cands.flatMap(c => c.sides));
    for (let k = cands.length - 1; k >= 0; k--) if (under.has(cands[k].i)) cands.splice(k, 1);
    if (!cands.length) return none;
    // Corner patches: spheres with fillets on every side.
    const isFillet = new Set(cands.filter(c => c.kind === "fillet").map(c => c.i));
    const corners = spheres.filter(i => { const ns = edges[i].map(x => across(i, x.k)).filter(j => j >= 0); return ns.length > 0 && ns.every(j => isFillet.has(j)); });
    // Groups of blends that touch each other are tried together.
    const all = [...cands.map(c => c.i), ...corners];
    const parent = new Map(all.map(i => [i, i]));
    const root = (i: number): number => { let p = parent.get(i)!; while (p !== parent.get(p)!) p = parent.get(p)!; parent.set(i, p); return p; };
    for (const i of all) for (const { k } of edges[i]) { const j = across(i, k); if (j >= 0 && parent.has(j)) parent.set(root(i), root(j)); }
    const upto = doc.features.slice(0, doc.rollback ?? doc.features.length);
    const ref = (i: number): FaceRef => ({ name: body.names[i], hint: this.centroid(body.faces[i]) });
    const attempt = (cs: Cand[], extra: number[]): RecognizedBlends | null => {
      const faces = [...cs.map(c => c.i), ...extra].map(ref);
      const del: Feature = { id: "__rb", type: "delface", name: "", faces };
      try {
        const after = this.evaluate({ ...doc, rollback: null, features: [...upto, del] });
        if (after.statuses.at(-1)?.ok === false || !after.body) return null;
        const fil = new Map<string, RecognizedBlends["fillets"][0]>(), ch = new Map<string, RecognizedBlends["chamfers"][0]>();
        for (const c of cs) {
          const pair: [string, string] = [body.names[c.sides[0]], body.names[c.sides[1]]];
          const er: EdgeRef = { faces: pair, hint: this.edgeMid(this.resolveEdge(after.body, { faces: pair, hint: c.mid })) };
          const key = c.r.toFixed(5) + (c.r2 ? `|${c.r2.toFixed(5)}` : "");
          if (c.kind === "fillet" && c.r2) {
            // Variable radius fillets go in one feature; each edge keeps its own end radii.
            const g = fil.get("var");
            const ev = { ...er, r: c.r, r2: c.r2, at: c.at! };
            if (g) g.edges.push(ev); else fil.set("var", { radius: c.r, variable: true, edges: [ev] });
          } else if (c.kind === "fillet") { const g = fil.get(key); if (g) g.edges.push(er); else fil.set(key, { radius: c.r, edges: [er] }); }
          else {
            let g = ch.get(key);
            if (!g) ch.set(key, g = c.r2 ? { distance: c.r, distance2: c.r2, edges: [], first: [] } : { distance: c.r, edges: [] });
            g.edges.push(er);
            if (c.first) g.first!.push(c.first);
          }
        }
        const out: RecognizedBlends = { faces, fillets: [...fil.values()], chamfers: [...ch.values()] };
        const feats: Feature[] = [
          ...out.chamfers.map((g, k) => ({ id: `__rc${k}`, type: "chamfer", name: "", distance: { v: g.distance }, ...(g.distance2 ? { mode: "two", distance2: { v: g.distance2 } } : {}), edges: g.edges }) as Feature),
          ...out.fillets.map((g, k) => ({ id: `__rf${k}`, type: "fillet", name: "", radius: { v: g.radius }, ...(g.variable ? { variable: true } : {}), edges: g.edges }) as Feature)];
        const fin = this.evaluate({ ...doc, rollback: null, features: [...upto, del, ...feats] });
        if (!fin.body || fin.statuses.slice(-feats.length).some(s => s.ok === false)) return null;
        return Math.abs(this.volume(fin.body.shape) - v0) <= 1e-6 * Math.abs(v0) + 1e-9 ? out : null;
      } catch { return null; }
    };
    const whole = attempt(cands, corners);
    if (whole) return whole;
    // Not all of them: keep the groups that come back the same on their own, then try those together.
    const groups = new Map<number, { cs: Cand[]; extra: number[] }>();
    const groupOf = (i: number) => { const r = root(i); let g = groups.get(r); if (!g) groups.set(r, g = { cs: [], extra: [] }); return g; };
    for (const c of cands) groupOf(c.i).cs.push(c);
    for (const i of corners) groupOf(i).extra.push(i);
    const good: { g: { cs: Cand[]; extra: number[] }; out: RecognizedBlends }[] = [];
    for (const g of [...groups.values()].slice(0, 60)) { const out = g.cs.length ? attempt(g.cs, g.extra) : null; if (out) good.push({ g, out }); }
    if (!good.length) return none;
    if (good.length === 1) return good[0].out;
    return attempt(good.flatMap(x => x.g.cs), good.flatMap(x => x.g.extra)) ?? good.sort((a, b) => b.out.faces.length - a.out.faces.length)[0].out;
  }

  /** The face names of a body in the order its BREP text gives them back (Insert part). */
  textNames(body: Named): string[] {
    const seen = new Map<number, number[]>();
    body.faces.forEach((x, i) => { const h = x.HashCode(1 << 30), l = seen.get(h); if (l) l.push(i); else seen.set(h, [i]); });
    return this.sub(body.shape, "FACE").map((x, k) => { const i = seen.get(x.HashCode(1 << 30))?.find(j => body.faces[j].IsSame(x)); return i === undefined ? `f${k}` : body.names[i]; });
  }

  brepText(body: Named): { brep: string; solids: number; faces: number } {
    const oc = this.oc as any;
    const path = `/part${Date.now()}${Math.floor(Math.random() * 1e6)}.brep`;
    oc.BRepTools.Write_4(body.shape, path, false, false, oc.TopTools_FormatVersion.TopTools_FormatVersion_CURRENT, new oc.Message_ProgressRange_1());
    const brep = oc.FS.readFile(path, { encoding: "utf8" }) as string;
    oc.FS.unlink(path);
    return { brep, solids: this.solids(body.shape), faces: body.faces.length };
  }

  /**
   * A body as BREP text plus where each named face sits in the shape's face map (1-based; negative
   * when the named face is the map's face reversed), so another kernel worker can rebuild the same
   * named body with `fromTransport` (parallel assembly builds). Null when a face is not in the map.
   */
  toTransport(body: Named): { brep: string; order: number[] } | null {
    const oc = this.oc;
    const map = new oc.TopTools_IndexedMapOfShape_1();
    oc.TopExp.MapShapes_1(body.shape, oc.TopAbs_ShapeEnum.TopAbs_FACE, map);
    const order: number[] = [];
    for (const f of body.faces) {
      const i = map.FindIndex(f);
      if (i < 1) return null;
      order.push(map.FindKey(i).Orientation_1() === f.Orientation_1() ? i : -i);
    }
    return { brep: this.brepText(body).brep, order };
  }

  /** The named body `toTransport` wrote (in this worker's OCCT). */
  fromTransport(brep: string, order: number[], names: string[]): Named {
    const oc = this.oc;
    const path = `/xfer${Date.now()}${Math.floor(Math.random() * 1e6)}.brep`;
    oc.FS.writeFile(path, brep);
    const shape = new oc.TopoDS_Shape();
    const ok = oc.BRepTools.Read_2(shape, path, new oc.BRep_Builder(), new oc.Message_ProgressRange_1());
    oc.FS.unlink(path);
    if (!ok || shape.IsNull()) throw new Error("The part body could not be read.");
    const map = new oc.TopTools_IndexedMapOfShape_1();
    oc.TopExp.MapShapes_1(shape, oc.TopAbs_ShapeEnum.TopAbs_FACE, map);
    const faces = order.map(i => {
      if (Math.abs(i) > map.Extent()) throw new Error("The part body does not match its faces.");
      const k = map.FindKey(Math.abs(i));
      return oc.TopoDS.Face_1(i < 0 ? k.Reversed() : k);
    });
    return { shape, faces, names };
  }

  /** Bodies back into one shape: a compound when there are several. */
  private compoundOf(parts: Named[]): Named {
    if (parts.length === 1) return parts[0];
    const oc = this.oc, bb = new oc.BRep_Builder(), comp = new oc.TopoDS_Compound();
    bb.MakeCompound(comp);
    for (const p of parts) bb.Add(comp, p.shape);
    return { shape: comp, faces: parts.flatMap(p => p.faces), names: parts.flatMap(p => p.names) };
  }

  /** Which body holds the face a body pick names. */
  private bodyIndex(list: Named[], body: Named, ref: FaceRef): number {
    const face = this.resolveFace(body, ref);
    const i = list.findIndex(b => b.faces.some(x => x.IsSame(face)));
    if (i < 0) throw new FeatureError("E-TN-LOST", `Reference lost: face ${ref.name}`);
    return i;
  }

  private pickedBodies(list: Named[], body: Named, refs: FaceRef[]): number[] {
    return [...new Set(refs.map(r => this.bodyIndex(list, body, r)))];
  }

  /** Combine (FR-BODY-002). */
  private combine(f: CombineFeature, prev: Named | null): Named {
    if (!prev) throw new FeatureError("E-FT-NOBODY", "There is no body yet.");
    const list = this.bodyList(prev);
    if (!f.main) throw new FeatureError("E-CMB-BODIES", "Pick the main body and at least one other body.");
    const mi = this.bodyIndex(list, prev, f.main);
    let ti = this.pickedBodies(list, prev, f.tools).filter(i => i !== mi);
    if (!ti.length) throw new FeatureError("E-CMB-BODIES", "Pick the main body and at least one other body.");
    // A kept shape that came as several solids: its largest solid is the tool, its other solids go.
    const own = f.tools.map(t => t.name.split(":")[0] + ":");
    const sibs = f.largest ? list.map((b, i) => i).filter(i => i !== mi && list[i].names.length > 0 && list[i].names.every(n => own.some(o => n.startsWith(o)))) : [];
    if (sibs.length > 1) {
      const vols = sibs.map(i => this.volume(list[i].shape));
      ti = [sibs[vols.indexOf(Math.max(...vols))]];
    }
    let out = list[mi];
    for (const i of ti) out = this.bool(f.op === "add" ? "fuse" : f.op === "subtract" ? "cut" : "common", out, list[i], f.id);
    if (f.op !== "subtract" && this.volume(out.shape) < 1e-9) throw new FeatureError("E-CMB-EMPTY", "The bodies share no material.");
    let made = this.bodyList(out);
    if (f.largest && made.length > 1) {
      const vols = made.map(b => this.volume(b.shape));
      const k = vols.indexOf(Math.max(...vols));
      made = [made[k]];
    }
    return this.compoundOf([...list.filter((_, i) => i !== mi && !ti.includes(i) && !sibs.includes(i)), ...made]);
  }

  /** A solid grown (or shrunk) by `d`, with rounded corners; faces named `<tag>:<k>`. */
  private grown(b: Named, d: number, tag: string): Named {
    const oc = this.oc;
    if (Math.abs(d) < 1e-9) return { shape: b.shape, faces: b.faces, names: b.faces.map((_, k) => `${tag}:${k}`) };
    const mk = new oc.BRepOffsetAPI_MakeOffsetShape();
    try { mk.PerformByJoin(b.shape, d, 1e-4, oc.BRepOffset_Mode.BRepOffset_Skin, false, false, oc.GeomAbs_JoinType.GeomAbs_Arc, false, new oc.Message_ProgressRange_1()); } catch { /* reported below */ }
    if (!mk.IsDone()) throw new FeatureError("E-IND-OFFSET", "The tool body could not be offset: try a smaller clearance or thickness.");
    let sh = mk.Shape();
    if (sh.ShapeType() !== oc.TopAbs_ShapeEnum.TopAbs_SOLID) {
      const map = new oc.TopTools_IndexedMapOfShape_1();
      oc.TopExp.MapShapes_1(sh, oc.TopAbs_ShapeEnum.TopAbs_SHELL, map);
      const shells: any[] = [];
      for (let k = 1; k <= map.Extent(); k++) shells.push(map.FindKey(k));
      if (shells.length !== 1) throw new FeatureError("E-IND-OFFSET", "The tool body could not be offset: try a smaller clearance or thickness.");
      sh = new oc.BRepBuilderAPI_MakeSolid_3(oc.TopoDS.Shell_1(shells[0])).Solid();
      const fix = new oc.ShapeFix_Solid_1(); fix.Init(sh); fix.Perform(new oc.Message_ProgressRange_1()); sh = fix.Solid();
    }
    const faces = this.sub(sh, "FACE");
    return { shape: sh, faces, names: faces.map((_, k) => `${tag}:${k}`) };
  }

  /** Indent (FR-BODY-007). */
  private indent(f: IndentFeature, prev: Named | null): Named {
    const oc = this.oc;
    if (!prev) throw new FeatureError("E-FT-NOBODY", "There is no body yet.");
    const list = this.bodyList(prev);
    if (!f.main) throw new FeatureError("E-IND-BODIES", "Pick the target body and at least one tool body.");
    const mi = this.bodyIndex(list, prev, f.main);
    const ti = this.pickedBodies(list, prev, f.tools).filter(i => i !== mi);
    if (!ti.length) throw new FeatureError("E-IND-BODIES", "Pick the target body and at least one tool body.");
    const c = Math.max(0, f.clearance.v), t = f.thickness.v;
    if (!f.cut && !(t > 1e-6)) throw new FeatureError("E-IND-THICK", "Give a thickness.");
    const centre = (sh: any): V3 => { const p = new oc.GProp_GProps_1(); oc.BRepGProp.VolumeProperties_1(sh, p, true, false, false); return this.xyz(p.CentreOfMass()); };
    let target = list[mi];
    for (const i of ti) {
      const tool = list[i];
      const common = this.bool("common", tool, target, f.id);
      if (this.volume(common.shape) < 1e-9) throw new FeatureError("E-IND-MISS", "A tool body does not touch the target body.");
      if (!f.cut) {
        // The tools press in from the side where they stick out: the wall grows away from there.
        const out = this.bool("cut", tool, target, f.id);
        let d: V3 = [0, 0, 0];
        if (this.volume(out.shape) > 1e-9) {
          const a = centre(out.shape), b = centre(common.shape), v = sub3(b, a), l = Math.hypot(...v);
          if (l > 1e-9) d = mul(v, 1 / l);
        }
        const outer = this.grown(tool, c + t, `${f.id}:w${i}`);
        let region = target;
        if (Math.hypot(...d) > 0) for (let k = 1; k <= 4; k++) {
          const tr = new oc.gp_Trsf_1();
          tr.SetTranslation_1(this.V(mul(d, (c + t) * k / 4)));
          const mv = new oc.BRepBuilderAPI_Transform_2(target.shape, tr, true).Shape();
          const faces = this.sub(mv, "FACE");
          region = this.bool("fuse", region, { shape: mv, faces, names: faces.map((_, j) => `${f.id}:r:${j}`) }, f.id);
        }
        else {
          const box = new oc.Bnd_Box_1(); oc.BRepBndLib.Add(target.shape, box, false);
          box.Enlarge(c + t);
          const lo = this.xyz(box.CornerMin()), hi = this.xyz(box.CornerMax());
          const bx = new oc.BRepPrimAPI_MakeBox_4(this.P(lo), this.P(hi)).Shape(), faces = this.sub(bx, "FACE");
          region = { shape: bx, faces, names: faces.map((_, j) => `${f.id}:r:${j}`) };
        }
        const wall = this.bool("common", outer, region, f.id);
        if (this.volume(wall.shape) > 1e-9) target = this.bool("fuse", target, wall, f.id);
      }
      target = this.bool("cut", target, this.grown(tool, c, `${f.id}:c${i}`), f.id);
    }
    if (this.volume(target.shape) < 1e-9) throw new FeatureError("E-IND-EMPTY", "Nothing is left of the target body.");
    return this.compoundOf([...list.filter((_, i) => i !== mi), ...this.bodyList(target)]);
  }

  /** Split body (FR-BODY-003): the bodies the plane crosses (or the picked ones) become separate pieces. */
  private splitBody(f: SplitBodyFeature, prev: Named | null, frames: Record<string, Frame>): Named {
    const oc = this.oc;
    if (!prev) throw new FeatureError("E-FT-NOBODY", "There is no body yet.");
    if (!f.plane) throw new FeatureError("E-BSP-PLANE", "Pick a plane or a flat face to split with.");
    const fr = this.planeFrame(f.plane, prev, frames);
    const list = this.bodyList(prev);
    const picked = f.bodies.length ? this.pickedBodies(list, prev, f.bodies) : list.map((_, i) => i);
    const big = this.size(prev.shape) * 2 + 100;
    const face = new oc.BRepBuilderAPI_MakeFace_9(new oc.gp_Pln_2(new oc.gp_Ax3_3(this.P(fr.o), this.D(fr.n), this.D(fr.x))), -big, big, -big, big).Face();
    const out: Named[] = [];
    let cut = false;
    list.forEach((b, i) => {
      if (!picked.includes(i)) { out.push(b); return; }
      const mk = new oc.BRepAlgoAPI_Splitter_1();
      const args = new oc.TopTools_ListOfShape_1(), tools = new oc.TopTools_ListOfShape_1();
      args.Append_1(b.shape);
      tools.Append_1(face);
      mk.SetArguments(args);
      mk.SetTools(tools);
      mk.Build(new oc.Message_ProgressRange_1());
      if (!mk.IsDone() || mk.HasErrors()) throw new FeatureError("E-BSP-FAIL", "The body could not be split.");
      const pieces = this.bodyList(this.carry(mk, [b], mk.Shape(), f.id));
      if (pieces.length > 1) cut = true;
      out.push(...pieces);
    });
    if (!cut) throw new FeatureError("E-BSP-MISS", "The plane does not cut the bodies.");
    return this.compoundOf(out);
  }

  /** Delete/Keep bodies (FR-BODY-001). */
  private deleteBodies(f: DeleteBodyFeature, prev: Named | null): Named {
    if (!prev) throw new FeatureError("E-FT-NOBODY", "There is no body yet.");
    if (!f.bodies.length) throw new FeatureError("E-BDY-PICK", "Pick the bodies.");
    const list = this.bodyList(prev);
    const picked = this.pickedBodies(list, prev, f.bodies);
    const rest = list.filter((_, i) => picked.includes(i) === !!f.keep);
    if (!rest.length) throw new FeatureError("E-BDY-NONE", "Nothing would be left: keep at least one body.");
    return this.compoundOf(rest);
  }

  /** Move/Copy body (FR-BODY-004): rotation about the axis, then the translation. Moved faces keep their names. */
  private moveBodies(f: MoveBodyFeature, prev: Named | null, frames: Record<string, Frame>): Named {
    const oc = this.oc;
    if (!prev) throw new FeatureError("E-FT-NOBODY", "There is no body yet.");
    if (!f.bodies.length) throw new FeatureError("E-BDY-PICK", "Pick the bodies.");
    const list = this.bodyList(prev);
    const picked = this.pickedBodies(list, prev, f.bodies);
    const trsf = new oc.gp_Trsf_1();
    if (f.axis && f.angle && Math.abs(f.angle.v) > 1e-12) {
      const ax = this.lineOf(f.axis, prev, frames, "an axis");
      trsf.SetRotation_1(new oc.gp_Ax1_2(this.P(ax.o), this.D(ax.d)), f.angle.v);
    }
    const tr = new oc.gp_Trsf_1();
    tr.SetTranslation_1(this.V([f.dx.v, f.dy.v, f.dz.v]));
    const all = tr.Multiplied(trsf);
    if (all.Form() === oc.gp_TrsfForm.gp_Identity && !f.copy) throw new FeatureError("E-BDY-NOMOVE", "Give a distance or an angle.");
    this.copies.set(f.id, { tf: [this.rows(all)], of: this.makersOf(picked.map(i => list[i])), ...(f.copy ? {} : { move: true as const }) });
    const out: Named[] = [];
    list.forEach((b, i) => {
      if (!picked.includes(i)) { out.push(b); return; }
      const t = this.transformed({ shape: b, op: "fuse" }, all, f.id, "c").shape;
      if (f.copy) { out.push(b, t); return; }
      // A move keeps the names: the body is the same one, somewhere else.
      const mk = new oc.BRepBuilderAPI_Transform_2(b.shape, all, true);
      const faces = this.sub(mk.Shape(), "FACE");
      const names = faces.map((x, k) => { const j = b.faces.findIndex(g => this.list(mk.Modified(g)).some(m => m.IsSame(x))); return j >= 0 ? b.names[j] : `${f.id}:new:${k}`; });
      out.push({ shape: mk.Shape(), faces, names });
    });
    return this.compoundOf(out);
  }

  /** Boss or cut with a feature's tool solids; the tools are kept for mirror and patterns. */
  private applyTool(f: { id: string; op: "boss" | "cut"; merge?: boolean; scope?: FaceRef[] }, tools: Named[], prev: Named | null): Named {
    const tool = this.fuseAll(tools, f.id);
    this.tools.set(f.id, [{ shape: tool, op: f.op === "boss" ? "fuse" : "cut" }]);
    // Merge result off (sweep, loft): the tool is a new body.
    if (f.op === "boss" && prev && f.merge === false) return this.compoundOf([...this.bodyList(prev), tool]);
    const sc = this.scoped(f, prev);
    if (sc.keep.length) return this.compoundOf([...sc.keep, ...this.bodyList(this.applyTool({ ...f, scope: undefined }, [tool], sc.target))]);
    if (f.op === "boss") return prev ? this.joinFlush(this.bool("fuse", prev, tool, f.id), f.id, prev) : tool;
    if (!prev) throw new FeatureError("E-FT-NOBODY", "There is no body to cut yet.");
    const out = this.bool("cut", prev, tool, f.id);
    if (Math.abs(this.volume(out.shape) - this.volume(prev.shape)) < 1e-9) throw new FeatureError("E-FT-NOCHANGE", "The cut does not touch the body.");
    this.notEmptied(out);
    return this.joinFlush(out, f.id, prev);
  }

  /** A direction or an axis from a line reference: point and unit direction. */
  private lineOf(ref: LineRef | undefined, body: Named | null, frames: Record<string, Frame>, what: string): { o: V3; d: V3 } {
    const oc = this.oc;
    if (!ref) throw new FeatureError("E-PAT-DIR", `Pick ${what}.`);
    if (ref.std) return { o: [0, 0, 0], d: ref.std === "X" ? [1, 0, 0] : ref.std === "Y" ? [0, 1, 0] : [0, 0, 1] };
    if (ref.sk) {
      // A line of another sketch (an axis drawn on its own): its ends in that sketch's frame.
      const sk = this.evalDoc?.features.find(x => x.id === ref.sk!.sketch);
      if (!sk || sk.type !== "sketch") throw new FeatureError("E-FT-PARENT", "The sketch of the axis line is missing.");
      if (sk.suppressed) throw new FeatureError("E-FT-PARENT", "A sketch this feature uses is suppressed.");
      const ln = sk.ents.find(e => e.id === ref.sk!.ent);
      const pa = ln?.t === "line" ? sk.ents.find(e => e.id === ln.a) : undefined, pb = ln?.t === "line" ? sk.ents.find(e => e.id === ln.b) : undefined;
      if (pa?.t !== "point" || pb?.t !== "point") throw new FeatureError("E-FT-AXIS", "The axis line is gone from its sketch.");
      const fr = frames[sk.id] ?? this.frameOf(sk, body, frames);
      const A = this.w(fr, [pa.x, pa.y]), B = this.w(fr, [pb.x, pb.y]), d = sub3(B, A);
      if (Math.hypot(...d) < 1e-9) throw new FeatureError("E-FT-AXIS", "The axis line has no length.");
      return { o: A, d: unit(d) };
    }
    if (ref.axis) {
      const fr = frames[ref.axis];
      if (!fr) throw new FeatureError("E-FT-PARENT", "The reference axis is missing or has an error.");
      return { o: fr.o, d: unit(fr.n) };
    }
    if (ref.edge) {
      const ad = new oc.BRepAdaptor_Curve_2(this.resolveEdge(body, ref.edge));
      const ty = ad.GetType();
      if (ty === oc.GeomAbs_CurveType.GeomAbs_Line) return { o: this.xyz(ad.Line().Location()), d: this.xyz(ad.Line().Direction()) };
      if (ty === oc.GeomAbs_CurveType.GeomAbs_Circle) { const ax = ad.Circle().Axis(); return { o: this.xyz(ax.Location()), d: this.xyz(ax.Direction()) }; }
      throw new FeatureError("E-PAT-DIR", "Use a straight or round edge.");
    }
    if (ref.face) {
      const face = this.resolveFace(body, ref.face);
      const ad = new oc.BRepAdaptor_Surface_2(face, true);
      const ty = ad.GetType();
      const ax = this.roundAxis(ad);
      if (ax) return ax;
      if (ty === oc.GeomAbs_SurfaceType.GeomAbs_Plane) {
        let n = this.xyz(ad.Plane().Position().Direction());
        if (face.Orientation_1() === oc.TopAbs_Orientation.TopAbs_REVERSED) n = mul(n, -1);
        return { o: this.centroid(face), d: n };
      }
      throw new FeatureError("E-PAT-DIR", "Use a flat or round face.");
    }
    throw new FeatureError("E-PAT-DIR", `Pick ${what}.`);
  }

  /** The tools of the seed features, in feature order. */
  private seedTools(ids: string[], doc: PartDoc): Tool[] {
    if (!ids.length) throw new FeatureError("E-PAT-SEED", "Pick the features to copy.");
    const out: Tool[] = [];
    let cosmetic = false;
    for (const id of ids) {
      const f = doc.features.find(x => x.id === id);
      if (!f) throw new FeatureError("E-PAT-SEED", "A feature to copy is missing.");
      if (f.suppressed) continue;
      // A cosmetic thread is no geometry: it goes along with the hole or shaft it is on (`copies`).
      if (f.type === "thread" && !f.modelled) { cosmetic = true; continue; }
      const t = this.tools.get(id);
      if (!t) throw new FeatureError("E-PAT-SEED", "Only extrudes, cuts, revolves, holes, mirrors and patterns can be copied for now.");
      out.push(...t);
    }
    if (!out.length && cosmetic) throw new FeatureError("E-PAT-SEED", "Pick the hole or shaft the cosmetic thread is on: its thread is copied with it.");
    if (!out.length) throw new FeatureError("E-PAT-SEED", "All the features to copy are suppressed.");
    return out;
  }

  /** A transform as its 3 × 4 rows. */
  private rows(trsf: any): number[] {
    const out: number[] = [];
    for (let r = 1; r <= 3; r++) for (let c = 1; c <= 4; c++) out.push(trsf.Value(r, c));
    return out;
  }

  /** The features whose faces some bodies carry. */
  private makersOf(bodies: Named[]): string[] { return [...new Set(bodies.flatMap(b => b.names.map(n => n.split(":")[0])))]; }

  private transformed(t: Tool, trsf: any, fid: string, tag: string): Tool {
    const oc = this.oc;
    const mk = new oc.BRepBuilderAPI_Transform_2(t.shape.shape, trsf, true);
    const shape = mk.Shape();
    const faces = this.sub(shape, "FACE");
    const names: string[] = faces.map((_f, i) => `${fid}:${tag}:new:${i}`);
    t.shape.faces.forEach((f, i) => {
      for (const m of this.list(mk.Modified(f))) { const j = faces.findIndex(x => x.IsSame(m)); if (j >= 0) names[j] = `${fid}:${tag}:${t.shape.names[i]}`; }
    });
    return { shape: { shape, faces, names }, op: t.op };
  }

  private solids(shape: any) {
    const oc = this.oc;
    let n = 0;
    for (const ex = new oc.TopExp_Explorer_2(shape, oc.TopAbs_ShapeEnum.TopAbs_SOLID, oc.TopAbs_ShapeEnum.TopAbs_SHAPE); ex.More(); ex.Next()) n++;
    return n;
  }

  /**
   * Applies copies of tools to the body; a copy that adds nothing (a cut beside the part, a boss
   * floating free of it) is skipped and listed in a warning (FR-FT-075).
   */
  private applyCopies(body: Named | null, copies: Copy[], fid: string, seeds: Tool[] = []): Named {
    if (!body) throw new FeatureError("E-FT-NOBODY", "There is no body yet.");
    const prev = body;
    const skipped: string[] = [];
    const used: Tool[] = [];
    // Copies that all cut go into one Boolean: one cut per copy made a pattern of n holes cost n whole-body cuts
    // (a flywheel's six spokes took 0.85 s). A copy none of whose faces is left in the result did not touch the body.
    const op = copies.every(c => c.tool.op === "cut") ? "cut" as const : copies.every(c => c.tool.op === "fuse") ? "fuse" as const : null;
    const batch = copies.length > 1 && op ? (op === "cut" ? this.cutCopies(body, copies, fid) : this.fuseCopies(body, copies.map(c => c.tool.shape), fid)) : null;
    if (batch) {
      copies.forEach((c, i) => { if (batch.touched[i]) used.push(c.tool); else skipped.push(c.label); });
      if (used.length && Math.abs(this.volume(batch.body.shape) - this.volume(body.shape)) >= 1e-9) body = batch.body;
      else { used.length = 0; skipped.length = 0; }
    }
    if (!used.length) for (const c of copies) {
      try {
        const before = this.volume(body.shape), solids = this.solids(body.shape);
        const out = this.bool(c.tool.op, body, c.tool.shape, fid);
        const after = this.volume(out.shape);
        if (Math.abs(after - before) < 1e-9 || (c.tool.op === "fuse" && this.solids(out.shape) > solids)) { skipped.push(c.label); continue; }
        body = out;
        used.push(c.tool);
      } catch { skipped.push(c.label); }
    }
    if (!used.length) throw new FeatureError("E-PAT-NONE", "No copy touches the body.");
    // Copying this feature later copies its seeds too (a mirror of a pattern mirrors every instance).
    this.tools.set(fid, [...seeds, ...used]);
    if (skipped.length) this.warning = `${skipped.length} of ${copies.length} copies fall outside the body and were skipped: ${[...new Set(skipped)].join("; ")}.`;
    return this.joinFlush(body, fid, prev);
  }

  /**
   * What a mirror or pattern copies (FR-FT-070..073): feature tools (the default), the boss or cut that
   * picked faces bound, or picked bodies. `whole` (a mirror with nothing picked) copies the whole body.
   */
  private seedSet(f: CopySource & { id: string; features: string[] }, doc: PartDoc, prev: Named | null, whole = false): { tools: Tool[]; seeds: Tool[]; list: Named[]; idx: number[] } {
    if (!prev) throw new FeatureError("E-FT-NOBODY", "There is no body yet.");
    if (f.copy === "bodies") {
      if (!f.bodies?.length) throw new FeatureError("E-PAT-BODIES", "Pick the bodies to copy.");
      const list = this.bodyList(prev);
      return { tools: [], seeds: [], list, idx: this.pickedBodies(list, prev, f.bodies) };
    }
    if (f.copy === "faces") { const t = this.faceTool(f.faces, prev, f.id); return { tools: [t], seeds: [t], list: [], idx: [] }; }
    if (whole && !f.features.length) return { tools: [{ shape: prev, op: "fuse" }], seeds: [], list: [], idx: [] };
    const tools = this.seedTools(f.features, doc);
    return { tools, seeds: tools, list: [], idx: [] };
  }

  /**
   * The boss or cut some faces bound (FR-FT-070 faces): the faces are deleted (their neighbours grow to
   * close the gap) and the difference from the body is the tool, fused when the faces stood out, cut when
   * they went in.
   */
  private faceTool(refs: FaceRef[] | undefined, prev: Named, fid: string): Tool {
    const oc = this.oc;
    if (!refs?.length) throw new FeatureError("E-PAT-FACES", "Pick the faces to copy.");
    const mk = new oc.BRepAlgoAPI_Defeaturing();
    mk.SetShape(prev.shape);
    for (const r of refs) mk.AddFaceToRemove(this.resolveFace(prev, r));
    try { mk.Build(new oc.Message_ProgressRange_1()); } catch { /* reported below */ }
    const bad = () => new FeatureError("E-PAT-FACESET", "The faces could not be copied: pick all the faces of one boss or cut.");
    if (!mk.IsDone() || mk.HasErrors()) throw bad();
    const shape = mk.Shape(), faces = this.sub(shape, "FACE");
    const rest: Named = { shape, faces, names: faces.map((_, i) => `${fid}:rest:${i}`) };
    const vb = this.volume(prev.shape), vr = this.volume(shape);
    if (Math.abs(vb - vr) < 1e-9 * Math.max(1, vb)) throw bad();
    return vr < vb ? { shape: this.bool("cut", prev, rest, fid), op: "fuse" } : { shape: this.bool("cut", rest, prev, fid), op: "cut" };
  }

  /** The seed's centre for the instance dots, or null when it cannot be measured (an empty seed set). */
  private spotCentre(set: { tools: Tool[]; list: Named[]; idx: number[] }, prev: Named | null): V3 | null {
    try {
      // A cut's tool runs past the body (through all, up to next): its part inside the body's box is where the instance shows.
      if (!set.idx.length && prev && set.tools.some(t => t.op === "cut")) {
        const oc = this.oc, p = new oc.GProp_GProps_1();
        // The body already has the seed's cut, so the tool is clipped by the body's box instead.
        const bb = new oc.Bnd_Box_1(); oc.BRepBndLib.Add(prev.shape, bb, false);
        const bx = new oc.BRepPrimAPI_MakeBox_4(this.P(this.xyz(bb.CornerMin())), this.P(this.xyz(bb.CornerMax()))).Shape(), bf = this.sub(bx, "FACE");
        const boxN: Named = { shape: bx, faces: bf, names: bf.map((_, j) => `spot:${j}`) };
        for (const t of set.tools) {
          let sh = t.shape.shape;
          if (t.op === "cut") { try { const c = this.bool("common", boxN, t.shape, "spot").shape; if (Math.abs(this.volume(c)) > 1e-9) sh = c; } catch { /* keep the tool */ } }
          const q = new oc.GProp_GProps_1(); oc.BRepGProp.VolumeProperties_1(sh, q, true, false, false); p.Add(q, 1);
        }
        const c = this.xyz(p.CentreOfMass());
        if (c.every(Number.isFinite)) return c;
      }
      const c = this.seedCentre(set);
      return c.every(Number.isFinite) ? c : null;
    } catch { return null; }
  }

  /** The centre of what a pattern copies (the reference point of a sketch-driven pattern). */
  private seedCentre(set: { tools: Tool[]; list: Named[]; idx: number[] }): V3 {
    const oc = this.oc, p = new oc.GProp_GProps_1();
    const shapes = set.idx.length ? set.idx.map(i => set.list[i].shape) : set.tools.map(t => t.shape.shape);
    for (const sh of shapes) { const q = new oc.GProp_GProps_1(); oc.BRepGProp.VolumeProperties_1(sh, q, true, false, false); p.Add(q, 1); }
    return this.xyz(p.CentreOfMass());
  }

  /**
   * Applies a mirror or pattern's transforms. Bodies: each copy becomes a new body (a mirror with merge
   * joins it to its original). Otherwise the tools are applied as bosses and cuts (see `applyCopies`).
   */
  private copyBy(f: CopySource & { id: string; type: string; merge?: boolean; features?: string[] }, prev: Named, set: { tools: Tool[]; seeds: Tool[]; list: Named[]; idx: number[] }, xfs: { trsf: any; tag: (k: number) => string; label: string }[], ctx?: { doc: PartDoc; frames: Record<string, Frame> }): Named {
    this.copies.set(f.id, { tf: xfs.map(x => this.rows(x.trsf)), of: f.copy === "bodies" ? this.makersOf(set.idx.map(i => set.list[i])) : f.copy === "faces" ? [] : f.features?.length ? f.features : ["*"], ...(f.copy === "faces" ? { faces: (f as { faces?: FaceRef[] }).faces ?? [] } : {}) });
    if (f.vary && (f.copy ?? "features") === "features" && ctx && f.features?.length) return this.varyCopies(f as CopySource & { id: string; features: string[] }, prev, set, xfs, ctx.doc, ctx.frames);
    if (f.copy === "bodies") {
      const out = [...set.list];
      for (const xf of xfs) for (const i of set.idx) {
        const c = this.transformed({ shape: set.list[i], op: "fuse" }, xf.trsf, f.id, xf.tag(i)).shape;
        if (f.merge) out[i] = this.bool("fuse", out[i], c, f.id);
        else out.push(c);
      }
      return this.compoundOf(out.flatMap(b => this.solids(b.shape) > 1 ? this.bodyList(b) : [b]));
    }
    const copies = xfs.flatMap(xf => set.tools.map((t, k) => ({ tool: this.transformed(t, xf.trsf, f.id, xf.tag(k)), label: xf.label, trsf: xf.trsf, seed: k })));
    return this.applyCopies(prev, copies, f.id, set.seeds);
  }

  /**
   * Instances re-evaluated (FR-FT-074, geometry pattern off): each extrude or revolve seed is built again
   * from its sketch moved by the instance transform, against the body as it stands, so end conditions
   * (up to face, up to next, through all) hold at every place. Other seeds are copied as geometry.
   */
  private varyCopies(f: CopySource & { id: string; features: string[] }, prev: Named, set: { seeds: Tool[] }, xfs: { trsf: any; tag: (k: number) => string; label: string }[], doc: PartDoc, frames: Record<string, Frame>): Named {
    const oc = this.oc;
    let body = prev;
    const skipped: string[] = [];
    const used: Tool[] = [];
    let total = 0;
    const tfP = (trsf: any, p: V3): V3 => this.xyz(this.P(p).Transformed(trsf));
    const tfD = (trsf: any, d: V3): V3 => { const v = this.V(d).Transformed(trsf); return [v.X(), v.Y(), v.Z()]; };
    for (const xf of xfs) {
      for (const [k, id] of f.features.entries()) {
        const seed = doc.features.find(x => x.id === id);
        if (!seed || seed.suppressed) continue;
        total++;
        const before = this.volume(body.shape), solids = this.solids(body.shape);
        try {
          let out: Named;
          const iid = `${f.id}:${xf.tag(k)}`;
          if (seed.type === "extrude" || seed.type === "revolve") {
            const sk = doc.features.find(x => x.id === seed.sketch);
            if (!sk || sk.type !== "sketch") throw new Error("no sketch");
            const fr = frames[sk.id] ?? this.frameOf(sk, body, frames);
            const moved: Frame = { o: tfP(xf.trsf, fr.o), x: tfD(xf.trsf, fr.x), y: tfD(xf.trsf, fr.y), n: tfD(xf.trsf, fr.n) };
            out = this.sweep({ ...seed, id: iid, merge: true } as typeof seed, doc, body, { ...frames, [sk.id]: moved });
            used.push(...(this.tools.get(iid) ?? []));
            this.tools.delete(iid);
          } else {
            const ts = this.tools.get(id);
            if (!ts) throw new Error("no tool");
            out = body;
            for (const t of ts) { const c = this.transformed(t, xf.trsf, f.id, xf.tag(k)); out = this.bool(c.op, out, c.shape, f.id); used.push(c); }
          }
          const after = this.volume(out.shape);
          const boss = seed.type === "extrude" || seed.type === "revolve" ? seed.op === "boss" : false;
          if (Math.abs(after - before) < 1e-9 || (boss && this.solids(out.shape) > solids)) { skipped.push(xf.label); continue; }
          body = out;
        } catch { skipped.push(xf.label); }
      }
    }
    if (!used.length || skipped.length === total) throw new FeatureError("E-PAT-NONE", "No copy touches the body.");
    this.tools.set(f.id, [...set.seeds, ...used]);
    if (skipped.length) this.warning = `${skipped.length} of ${total} copies fall outside the body and were skipped: ${[...new Set(skipped)].join("; ")}.`;
    void oc;
    return body;
  }

  /** Mirror (FR-FT-072): the seed features' tools reflected in a plane, or the whole body joined to its reflection. */
  private mirror(f: MirrorFeature, doc: PartDoc, prev: Named | null, frames: Record<string, Frame>): Named {
    const oc = this.oc;
    if (!prev) throw new FeatureError("E-FT-NOBODY", "There is no body yet.");
    if (!f.plane) throw new FeatureError("E-MIR-PLANE", "Pick a plane or a flat face to mirror about.");
    const fr = this.planeFrame(f.plane, prev, frames);
    const trsf = new oc.gp_Trsf_1();
    trsf.SetMirror_3(new oc.gp_Ax2_3(this.P(fr.o), this.D(fr.n)));
    const set = this.seedSet(f, doc, prev, true);
    return this.copyBy(f, prev, set, [{ trsf, tag: k => f.copy === "bodies" ? `mb${k}` : `m${k}`, label: "1" }], { doc, frames });
  }

  /** Linear pattern (FR-FT-070): count × count2 copies; instance (0, 0) is the seed. */
  private linearPattern(f: LinearPatternFeature, doc: PartDoc, prev: Named | null, frames: Record<string, Frame>): Named {
    const oc = this.oc;
    const set = this.seedSet(f, doc, prev);
    const d1 = mul(this.lineOf(f.dir, prev, frames, "a direction: an edge, a face or an axis").d, f.flip ? -1 : 1);
    const n1 = Math.max(1, Math.round(f.count)), n2 = f.dir2 ? Math.max(1, Math.round(f.count2 ?? 1)) : 1;
    const d2 = f.dir2 ? mul(this.lineOf(f.dir2, prev, frames, "the second direction").d, f.flip2 ? -1 : 1) : [0, 0, 0] as V3;
    if (n1 * n2 < 2) throw new FeatureError("E-PAT-COUNT", "The pattern needs at least 2 instances.");
    if ((!f.upTo && !(f.spacing.v > 1e-6)) || (f.dir2 && n2 > 1 && !f.upTo2 && !((f.spacing2?.v ?? 0) > 1e-6))) throw new FeatureError("E-FT-ZERO", "The spacing must be more than 0.");
    const skip = new Set(f.skip ?? []);
    const xfs: { trsf: any; tag: (k: number) => string; label: string }[] = [];
    const c = this.spotCentre(set, prev), spots: PatternSpot[] = [];
    // Up to distance: the typed distance reaches the last instance.
    // Up to reference: the reach from the seed's centre along the direction to the plane, less the offset.
    const reach = (ref: PlaneRef, d: V3, off: number) => {
      let pf: Frame;
      try { pf = this.planeFrame(ref, prev, frames); } catch { throw new FeatureError("E-FT-PARENT", "A sketch or plane this feature uses has an error."); }
      const den = dot(d, pf.n);
      if (!c || Math.abs(den) < 1e-9) throw new FeatureError("E-PAT-REFPAR", "The reference must cross the pattern direction (not lie along it).");
      const t = dot(sub3(pf.o, c), pf.n) / den - off;
      if (!(t > 1e-6)) throw new FeatureError("E-PAT-REFBACK", "The reference lies behind the seed: reverse the direction.");
      return t;
    };
    const s1 = f.upTo ? reach(f.upTo, d1, f.upToOffset?.v ?? 0) / Math.max(1, n1 - 1) : f.total ? f.spacing.v / Math.max(1, n1 - 1) : f.spacing.v;
    const s2 = f.dir2 && f.upTo2 ? reach(f.upTo2, d2, f.upToOffset2?.v ?? 0) / Math.max(1, n2 - 1) : f.total2 ? (f.spacing2?.v ?? 0) / Math.max(1, n2 - 1) : (f.spacing2?.v ?? 0);
    for (let j = 0; j < n2; j++) for (let i = 0; i < n1; i++) {
      if (i === 0 && j === 0) continue;
      if (f.seedOnly && i > 0 && j > 0) continue;
      const key = f.dir2 ? `${i},${j}` : `${i}`;
      const v = add(mul(d1, i * s1), mul(d2, j * s2));
      if (c) spots.push({ key, p: add(c, v) });
      if (skip.has(key)) continue;
      const trsf = new oc.gp_Trsf_1();
      trsf.SetTranslation_1(this.V(v));
      const tk = key.replace(",", "_");
      xfs.push({ trsf, tag: k => f.copy === "bodies" ? `i${tk}b${k}` : `i${tk}s${k}`, label: key });
    }
    // Where each direction runs from, for its arrow in the view (a CAD app's direction callouts).
    if (c) { spots.push({ key: "@1", p: c, d: d1 }); if (f.dir2) spots.push({ key: "@2", p: c, d: d2 }); }
    this.spots.set(f.id, spots);
    return this.copyBy(f, prev!, set, xfs, { doc, frames });
  }

  /** Circular pattern (FR-FT-071): copies turned about an axis; equal spacing spreads them over the angle. */
  private circularPattern(f: CircularPatternFeature, doc: PartDoc, prev: Named | null, frames: Record<string, Frame>): Named {
    const oc = this.oc;
    const set = this.seedSet(f, doc, prev);
    const ax = this.lineOf(f.axis, prev, frames, "an axis: a round edge or face, a straight edge or a reference axis");
    const n = Math.max(1, Math.round(f.count));
    if (n < 2) throw new FeatureError("E-PAT-COUNT", "The pattern needs at least 2 instances.");
    const total = f.angle.v;
    if (!(total > 1e-9)) throw new FeatureError("E-FT-ZERO", "The angle must be more than 0.");
    const stepOf = (tot: number, cnt: number, eq: boolean) => eq ? tot / (Math.abs(tot - 2 * Math.PI) < 1e-9 ? cnt : cnt - 1) : tot;
    const step = stepOf(total, n, f.equal);
    // Direction 2 turns the other way: its own count and angle, or direction 1's when symmetric.
    const n2 = f.dir2 ? Math.max(1, Math.round(f.sym ? n : f.count2 ?? n)) : 1;
    const step2 = f.sym ? step : stepOf(f.angle2?.v ?? total, n2, f.equal2 ?? f.equal);
    if (f.dir2 && n2 > 1 && !(step2 > 1e-9)) throw new FeatureError("E-FT-ZERO", "The angle must be more than 0.");
    const skip = new Set(f.skip ?? []);
    const xfs: { trsf: any; tag: (k: number) => string; label: string }[] = [];
    const c = this.spotCentre(set, prev), spots: PatternSpot[] = [];
    const turns: { key: string; q: number; tk: string }[] = [];
    for (let i = 1; i < n; i++) turns.push({ key: String(i), q: (f.flip ? -1 : 1) * step * i, tk: String(i) });
    for (let i = 1; i < n2; i++) turns.push({ key: `-${i}`, q: (f.flip ? 1 : -1) * step2 * i, tk: `m${i}` });
    for (const { key, q, tk } of turns) {
      // A second-direction copy landing on a first-direction one (a full turn) is left out.
      if (key.startsWith("-") && turns.some(o => !o.key.startsWith("-") && Math.abs(Math.cos(o.q - q) - 1) < 1e-12)) continue;
      if (c) spots.push({ key, p: turnAbout(c, ax.o, ax.d, q) });
      if (skip.has(key)) continue;
      const trsf = new oc.gp_Trsf_1();
      trsf.SetRotation_1(new oc.gp_Ax1_2(this.P(ax.o), this.D(ax.d)), q);
      xfs.push({ trsf, tag: k => f.copy === "bodies" ? `i${tk}b${k}` : `i${tk}s${k}`, label: key });
    }
    this.spots.set(f.id, spots);
    return this.copyBy(f, prev!, set, xfs, { doc, frames });
  }

  /**
   * Sketch-driven / table-driven pattern (FR-FT-073): a copy moved from the seed's reference point to each
   * free point of a sketch (points that are not ends or centres of curves, construction or not), or by
   * each table row's X/Y offset in a coordinate system.
   */
  private sketchPattern(f: SketchPatternFeature, doc: PartDoc, prev: Named | null, frames: Record<string, Frame>): Named {
    const oc = this.oc;
    if (f.src === "curve") return this.curvePattern(f, doc, prev, frames);
    if (f.src === "fill") return this.fillPattern(f, doc, prev, frames);
    const set = this.seedSet(f, doc, prev);
    const offs: V3[] = [];
    if (f.src === "table") {
      const fr = f.csys ? frames[f.csys] : { o: [0, 0, 0] as V3, x: [1, 0, 0] as V3, y: [0, 1, 0] as V3, n: [0, 0, 1] as V3 };
      if (!fr) throw new FeatureError("E-FT-PARENT", "The coordinate system is missing or has an error.");
      for (const r of f.table ?? []) offs.push(add(mul(fr.x, r.x.v), mul(fr.y, r.y.v)));
    } else {
      const sk = doc.features.find(x => x.id === f.sketch);
      if (!sk || sk.type !== "sketch") throw new FeatureError("E-SPAT-SKETCH", "Pick a sketch with points.");
      const fr = frames[sk.id];
      if (!fr) throw new FeatureError("E-FT-PARENT", "A sketch or plane this feature uses has an error.");
      const used = new Set<string>();
      for (const e of sk.ents) if (e.t !== "point") for (const k of ["a", "b", "c", "p0", "p1", "p"] as const) { const v = (e as Record<string, unknown>)[k]; if (typeof v === "string") used.add(v); }
      for (const e of sk.ents) if (e.t === "spline") for (const q of e.pts) used.add(q);
      const pts = sk.ents.filter(e => e.t === "point" && !used.has(e.id) && e.id !== f.refPt) as { id: string; x: number; y: number }[];
      const ref = f.refPt ? sk.ents.find(e => e.id === f.refPt && e.t === "point") as { x: number; y: number } | undefined : undefined;
      let r: [number, number];
      if (ref) r = [ref.x, ref.y];
      else { const c = sub3(this.seedCentre(set), fr.o); r = [dot(c, fr.x), dot(c, fr.y)]; }
      for (const q of pts) offs.push(add(mul(fr.x, q.x - r[0]), mul(fr.y, q.y - r[1])));
    }
    const xfs: { trsf: any; tag: (k: number) => string; label: string }[] = [];
    offs.forEach((v, i) => {
      if (Math.hypot(...v) < 1e-6) return;
      const trsf = new oc.gp_Trsf_1();
      trsf.SetTranslation_1(this.V(v));
      xfs.push({ trsf, tag: k => f.copy === "bodies" ? `p${i}b${k}` : `p${i}s${k}`, label: String(i + 1) });
    });
    if (!xfs.length) throw new FeatureError("E-SPAT-NONE", f.src === "table" ? "Add table rows with offsets other than 0, 0." : "The sketch has no free points away from the seed.");
    return this.copyBy(f, prev!, set, xfs, { doc, frames });
  }

  /**
   * Fill pattern: the flat face `region` is sampled into 2D loops in its plane, the seed's outline (its
   * edges seen along the face normal) round its centre, and `fillPlaces` keeps the grid places where a copy
   * lies wholly inside the face. The seed's own opening in the face is left out of the loops, so the grid can
   * run next to it.
   */
  private fillPattern(f: SketchPatternFeature, doc: PartDoc, prev: Named | null, frames: Record<string, Frame>): Named {
    const oc = this.oc;
    const set = this.seedSet(f, doc, prev);
    if (!f.region) throw new FeatureError("E-FPAT-REGION", "Pick the flat face to fill.");
    const face = this.resolveFace(prev, f.region);
    const pl = this.facePlane(face);
    if (!pl) throw new FeatureError("E-FPAT-FLAT", "The face to fill must be flat.");
    const n = unit(pl.n);
    let ux = sub3([1, 0, 0], mul(n, n[0]));
    if (Math.hypot(...ux) < 0.1) ux = sub3([0, 1, 0], mul(n, n[1]));
    const U = unit(ux), Vv = cross(n, U);
    const c = this.spotCentre(set, prev);
    if (!c) throw new FeatureError("E-PAT-NONE", "No copy touches the body.");
    const o = sub3(c, mul(n, dot(sub3(c, pl.p), n)));
    const to2 = (q: V3): [number, number] => { const d = sub3(q, o); return [dot(d, U), dot(d, Vv)]; };
    const edgeSamples = (e: any, k: number): V3[] => {
      const ad = new oc.BRepAdaptor_Curve_2(e), a = ad.FirstParameter(), b = ad.LastParameter(), out: V3[] = [];
      const lin = ad.GetType() === oc.GeomAbs_CurveType.GeomAbs_Line;
      const m = lin ? 1 : k;
      for (let i = 0; i <= m; i++) out.push(this.xyz(ad.Value(a + ((b - a) * i) / m)));
      ad.delete();
      return out;
    };
    // The seed's outline: every edge of what is copied, flattened onto the face's plane.
    const shapes = set.idx.length ? set.idx.map(i => set.list[i].shape) : set.tools.map(t => t.shape.shape);
    const foot: [number, number][] = [];
    for (const sh of shapes) for (const e of this.sub(sh, "EDGE")) for (const q of edgeSamples(e, 32)) foot.push(to2(q));
    if (!foot.length) throw new FeatureError("E-PAT-NONE", "No copy touches the body.");
    let fx0 = Infinity, fy0 = Infinity, fx1 = -Infinity, fy1 = -Infinity;
    for (const q of foot) { fx0 = Math.min(fx0, q[0]); fy0 = Math.min(fy0, q[1]); fx1 = Math.max(fx1, q[0]); fy1 = Math.max(fy1, q[1]); }
    const ft = 1e-4 * Math.max(1, fx1 - fx0, fy1 - fy0);
    const loops: [number, number][][] = [];
    for (const e of this.sub(face, "EDGE")) {
      const pts = edgeSamples(e, 48).map(to2);
      // The seed's own opening (every point within its outline's box) is not a boundary.
      if (pts.every(q => q[0] > fx0 - ft && q[0] < fx1 + ft && q[1] > fy0 - ft && q[1] < fy1 + ft)) continue;
      loops.push(pts);
    }
    const sp = f.spacing?.v ?? 0, row = (f.spacing2 ?? f.spacing)?.v ?? 0;
    const stag = f.layout === "stagger", st = f.stagger?.v ?? Math.PI / 3;
    if (!(sp > 1e-6) || (!stag && !(row > 1e-6))) throw new FeatureError("E-FT-ZERO", "The spacing must be more than 0.");
    if (stag && !(st > 0.0175 && st < Math.PI - 0.0175)) throw new FeatureError("E-FPAT-STAGGER", "The stagger angle must be between 1° and 179°.");
    const { places, many } = fillPlaces(loops, foot, { layout: stag ? "stagger" : "square", spacing: sp, row, stagger: st, angle: f.angle?.v ?? 0, margin: f.margin?.v ?? 0 });
    if (many) throw new FeatureError("E-FPAT-MANY", "More than 2000 copies fit: make the spacing larger.");
    const skip = new Set(f.skip ?? []);
    const at = (p: [number, number]): V3 => add(o, add(mul(U, p[0]), mul(Vv, p[1])));
    const spots: PatternSpot[] = [];
    const xfs: { trsf: any; tag: (k: number) => string; label: string }[] = [];
    for (const q of places) {
      const w = at(q.p);
      spots.push({ key: q.key, p: add(c, sub3(w, o)) });
      if (skip.has(q.key)) continue;
      const trsf = new oc.gp_Trsf_1();
      trsf.SetTranslation_1(this.V(sub3(w, o)));
      xfs.push({ trsf, tag: k => f.copy === "bodies" ? `f${q.i}_${q.j}b${k}` : `f${q.i}_${q.j}s${k}`, label: q.key });
    }
    const a = f.angle?.v ?? 0;
    spots.push({ key: "@1", p: c, d: add(mul(U, Math.cos(a)), mul(Vv, Math.sin(a))) });
    this.spots.set(f.id, spots);
    if (!xfs.length) throw new FeatureError("E-FPAT-NONE", places.length ? "Every instance is skipped." : "No copy fits inside the face: make the spacing or the margin smaller.");
    return this.copyBy(f, prev!, set, xfs, { doc, frames });
  }

  /**
   * Curve driven pattern (FR-FT-076): the curve sampled into a polyline with arc lengths; the seed sits at the
   * point nearest its centre, copies go `spacing` (or the length shared out with `equal`) further along, the
   * other way with `flip`; a closed curve wraps round, an open one stops at its end. With `align` each copy is
   * turned by the rotation-minimising frame carried from the seed's place to its own, so it keeps its pose to
   * the curve; else it only moves.
   */
  private curvePattern(f: SketchPatternFeature, doc: PartDoc, prev: Named | null, frames: Record<string, Frame>): Named {
    const oc = this.oc;
    const set = this.seedSet(f, doc, prev);
    if (!f.path) throw new FeatureError("E-CPAT-PATH", "Pick the curve to follow: a sketch, a helix or a curve.");
    const wire = this.pathWire(f.path, doc, prev, frames);
    const n = Math.max(1, Math.round(f.count ?? 0));
    if (n < 2) throw new FeatureError("E-PAT-COUNT", "The pattern needs at least 2 instances.");
    const ad = new oc.BRepAdaptor_CompCurve_2(wire, false);
    const t0 = ad.FirstParameter(), t1 = ad.LastParameter();
    const m = Math.max(256, Math.min(8000, 200 * this.sub(wire, "EDGE").length));
    const P: V3[] = [], T: V3[] = [];
    for (let k = 0; k <= m; k++) {
      const p = new oc.gp_Pnt_1(), v = new oc.gp_Vec_1();
      ad.D1(t0 + ((t1 - t0) * k) / m, p, v);
      P.push(this.xyz(p));
      const tv = this.xyz(v);
      T.push(Math.hypot(...tv) > 1e-12 ? unit(tv) : k ? T[k - 1] : unit(sub3(P[1] ?? tv, P[0])));
      p.delete(); v.delete();
    }
    ad.delete();
    const len: number[] = [0];
    for (let k = 1; k <= m; k++) len.push(len[k - 1] + d3(P[k], P[k - 1]));
    const L = len[m];
    if (!(L > 1e-6)) throw new FeatureError("E-CPAT-PATH", "Pick the curve to follow: a sketch, a helix or a curve.");
    const closed = d3(P[0], P[m]) < 1e-6 * Math.max(1, L);
    // Rotation-minimising frames along the curve (double reflection), from an arbitrary normal at the start.
    const a: V3 = Math.abs(T[0][0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    const R: V3[] = [unit(cross(cross(T[0], a), T[0]))];
    for (let k = 1; k <= m; k++) {
      let r = R[k - 1];
      const v1 = sub3(P[k], P[k - 1]), c1 = dot(v1, v1);
      if (c1 > 1e-18) {
        const rL = sub3(r, mul(v1, (2 / c1) * dot(v1, r))), tL = sub3(T[k - 1], mul(v1, (2 / c1) * dot(v1, T[k - 1])));
        const v2 = sub3(T[k], tL), c2 = dot(v2, v2);
        r = unit(c2 > 1e-18 ? sub3(rL, mul(v2, (2 / c2) * dot(v2, rL))) : rL);
      }
      R.push(r);
    }
    // The place, tangent and normal at an arc length.
    const at = (s: number): { p: V3; t: V3; r: V3 } => {
      let lo = 0, hi = m;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (len[mid] <= s) lo = mid; else hi = mid; }
      const w = len[hi] > len[lo] ? (s - len[lo]) / (len[hi] - len[lo]) : 0;
      const lerp = (A: V3, B: V3) => add(mul(A, 1 - w), mul(B, w));
      const t = unit(lerp(T[lo], T[hi]));
      const r0 = lerp(R[lo], R[hi]);
      return { p: lerp(P[lo], P[hi]), t, r: unit(sub3(r0, mul(t, dot(r0, t)))) };
    };
    const c = this.spotCentre(set, prev);
    if (!c) throw new FeatureError("E-PAT-NONE", "No copy touches the body.");
    // The seed's place: the nearest point of the polyline to its centre.
    let s0 = 0, best = Infinity;
    for (let k = 0; k < m; k++) {
      const A = P[k], B = P[k + 1], ab = sub3(B, A), q = dot(ab, ab);
      const u = q > 1e-18 ? Math.min(1, Math.max(0, dot(sub3(c, A), ab) / q)) : 0;
      const dd = d3(c, add(A, mul(ab, u)));
      if (dd < best) { best = dd; s0 = len[k] + u * (len[k + 1] - len[k]); }
    }
    const step = f.equal ? L / (closed ? n : n - 1) : f.spacing?.v ?? 0;
    if (!(step > 1e-6)) throw new FeatureError("E-FT-ZERO", "The spacing must be more than 0.");
    const sign = f.flip ? -1 : 1;
    const F0 = at(s0), B0 = cross(F0.t, F0.r);
    const skip = new Set(f.skip ?? []);
    const xfs: { trsf: any; tag: (k: number) => string; label: string }[] = [];
    const spots: PatternSpot[] = [];
    let past = 0;
    for (let i = 1; i < n; i++) {
      let s = s0 + sign * step * i;
      if (closed) s = ((s % L) + L) % L;
      else if (s < -1e-9 || s > L + 1e-9) { past++; continue; }
      s = Math.min(L, Math.max(0, s));
      const Fi = at(s), key = String(i);
      let M: number[];
      if (f.align) {
        // R maps the seed's frame (t, r, b) onto this place's.
        const Bi = cross(Fi.t, Fi.r);
        M = [0, 1, 2].flatMap(row => [0, 1, 2].map(col => Fi.t[row] * F0.t[col] + Fi.r[row] * F0.r[col] + Bi[row] * B0[col]));
      } else M = [1, 0, 0, 0, 1, 0, 0, 0, 1];
      const Mp = (v: V3): V3 => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]];
      // The seed's centre keeps its offset from the curve point, turned along.
      const tr = sub3(Fi.p, Mp(F0.p));
      spots.push({ key, p: add(Mp(c), tr) });
      if (skip.has(key)) continue;
      const trsf = new oc.gp_Trsf_1();
      trsf.SetValues(M[0], M[1], M[2], tr[0], M[3], M[4], M[5], tr[1], M[6], M[7], M[8], tr[2]);
      xfs.push({ trsf, tag: k => f.copy === "bodies" ? `c${i}b${k}` : `c${i}s${k}`, label: key });
    }
    spots.push({ key: "@1", p: F0.p, d: mul(F0.t, sign) });
    this.spots.set(f.id, spots);
    if (!xfs.length) throw new FeatureError("E-CPAT-PAST", past ? "Every copy runs past the end of the curve: reverse the direction or lower the spacing." : "Every instance is skipped.");
    const out = this.copyBy(f, prev!, set, xfs, { doc, frames });
    if (past && !this.warning) this.warning = `${past} of ${n - 1} copies run past the end of the curve and were left out.`;
    return out;
  }

  private size(shape: any) {
    const oc = this.oc;
    const box = new oc.Bnd_Box_1();
    oc.BRepBndLib.Add(shape, box, false);
    const a = this.xyz(box.CornerMin()), b = this.xyz(box.CornerMax());
    return d3(a, b);
  }

  /** How far the shape reaches from a point along a direction (0 when all of it is behind). */
  private reach(shape: any, from: V3, d: V3) {
    const oc = this.oc;
    const box = new oc.Bnd_Box_1();
    oc.BRepBndLib.Add(shape, box, false);
    const a = this.xyz(box.CornerMin()), b = this.xyz(box.CornerMax());
    let r = 0;
    for (let i = 0; i < 8; i++) r = Math.max(r, dot(add([i & 1 ? b[0] : a[0], i & 2 ? b[1] : a[1], i & 4 ? b[2] : a[2]], mul(from, -1)), d));
    return r;
  }

  private volume(shape: any) {
    return massOf(this.oc, shape).volume;
  }

  /**
   * Same volume by OCCT's adaptive integration (to 1e-9): the quick `volume` can be ~4e-6 off on faces such
   * as the saddle where a cross hole meets a shaft, so a recognition that the quick check refuses is weighed again.
   */
  private sameVolume(a: any, b: any): boolean {
    const v = (x: any) => { const p = new this.oc.GProp_GProps_1(); this.oc.BRepGProp.VolumeProperties_2(x, p, 1e-9, false, false); return p.Mass(); };
    const va = v(a), vb = v(b);
    return Math.abs(va - vb) <= 1e-6 * Math.abs(vb) + 1e-9;
  }

  // ---------- evaluation ----------

  /** Evaluates the document; unchanged leading features come from the cache. */
  /** Verification on rebuild (FR-UI-080): check the body after every feature that changes it. */
  private verify = false;
  /** Turns verification on or off; the cached results were made the other way, so they are dropped. */
  setVerify(on: boolean) { if (on !== this.verify) { this.verify = on; this.cache = []; this.cutMemo.clear(); weldMemoClear(this.oc); } }

  /** Called before each feature that is built again (not from the cache): the worker reports rebuild progress (exam #16). */
  onFeature?: (i: number, of: number, name: string) => void;

  /**
   * Builds the part. Custom features (scripting SC11) are built as their kept output: the statuses come
   * back one per feature of `doc`, and sketches or references inside an output are not handed back.
   */
  evaluate(doc: PartDoc): { placed: Record<string, PlacedPart>; joins: Record<string, string>; oldEdges: CtxEdgeSeen[]; body: Named | null; sheets: Named | null; statuses: FeatureStatus[]; frames: Record<string, Frame>; sketches: Record<string, SketchFeature | Sketch3dFeature>; refs: Record<string, RefFix[]>; curves: Record<string, V3[]>; regions: Record<string, IntersectRegion[]>; spots: Record<string, PatternSpot[]>; copies: Record<string, FeatureCopies>; took: Record<string, number>; sheet: SheetState | null } {
    if (!hasCustom(doc)) return this.evaluateFlat(doc);
    const ex = expandCustom(doc);
    const r = this.evaluateFlat(ex.doc);
    const inner = (id: string) => id.includes("~");
    for (const k of Object.keys(r.sketches)) if (inner(k)) delete r.sketches[k];
    for (const k of Object.keys(r.refs)) if (inner(k)) delete r.refs[k];
    return { ...r, statuses: foldStatuses(doc, ex, r.statuses) };
  }

  private evaluateFlat(doc: PartDoc): { placed: Record<string, PlacedPart>; joins: Record<string, string>; oldEdges: CtxEdgeSeen[]; body: Named | null; sheets: Named | null; statuses: FeatureStatus[]; frames: Record<string, Frame>; sketches: Record<string, SketchFeature | Sketch3dFeature>; refs: Record<string, RefFix[]>; curves: Record<string, V3[]>; regions: Record<string, IntersectRegion[]>; spots: Record<string, PatternSpot[]>; copies: Record<string, FeatureCopies>; took: Record<string, number>; sheet: SheetState | null } {
    const end = doc.rollback ?? doc.features.length;
    // Sketches whose On edge curves moved with the model (FR-SK-064): later features use the moved copy.
    doc = { ...doc, features: [...doc.features] };
    this.evalDoc = doc;
    const sketches: Record<string, SketchFeature | Sketch3dFeature> = {};
    // References that resolved under other names or at another place than stored (per feature), for the document to take over.
    const refs: Record<string, RefFix[]> = {};
    let body: Named | null = null;
    // Surface bodies (FRS 9.11): open sheets, kept apart from the solids.
    let sheets: Named | null = null;
    // Sheet metal (FR-FT-120): the panels and bends made so far.
    let sm: SheetState | null = null;
    // Face naming version (exam #77): part of the cache key, since it changes the names a sweep gives.
    this.pointNaming = (doc.naming ?? 0) >= 2;
    this.flatNaming = (doc.naming ?? 0) >= 3;
    this.joinNaming = (doc.naming ?? 0) >= 4 || !!doc.joinFaces;
    let chain = (this.flatNaming ? "n3" : this.pointNaming ? "n2" : "") + (this.joinNaming ? "j" : "");
    // An older part's seams are joined after the last of the features it had then; until then they stay.
    const olds = new Set(doc.joinFaces && doc.joinAfter ? doc.joinAfter : []);
    let lateAt = -1;
    if (olds.size) doc.features.forEach((f, i) => { if (olds.has(f.id)) lateAt = i; });
    if (lateAt >= 0) chain += "l";
    this.seamsLater = [];
    this.joinLater = false;
    this.oldEdges = [];
    const statuses: FeatureStatus[] = [];
    const frames: Record<string, Frame> = {};
    const failed = new Set<string>();
    const next: CacheEntry[] = [];
    const joins: [string, string][] = this.joined = [];
    this.tools = new Map();
    this.curves = new Map();
    this.regions = new Map();
    this.spots = new Map();
    this.placed = new Map();
    this.copies = new Map();
    // How long each feature built now took (ms); the ones from the cache are not in it.
    const took: Record<string, number> = {};
    // Freeze bar (FR-HIS-024): features up to it keep their cached result even when they changed.
    const frozen = doc.freezeAfter ? doc.features.findIndex(f => f.id === doc.freezeAfter) + 1 : 0;
    doc.features.forEach((f, i) => {
      if (i >= end) { statuses.push({ id: f.id, ok: true, code: "rolled-back" }); return; }
      const hit = this.cache[i];
      const keep = i < frozen && hit && hit.status.id === f.id && next.length === i;
      const prior = chain;
      // A feature comment (gap list M5), who suppressed it and its own name (a rename) change nothing built; names
      // inside the feature (face references) still count.
      chain = keep ? hit.key : `${chain}|${chainPart(f)}${i === lateAt ? "|join" : ""}`;
      if (hit && (hit.key === chain || (hit.alt !== undefined && hit.alt === chain))) {
        // The document may already hold the references as they resolved (`alt`): the same result, the same chain on.
        chain = hit.key;
        if (hit.fixed) { doc.features[i] = hit.fixed; if (hit.fixes) refs[f.id] = hit.fixes; }
        next.push(hit);
        statuses.push(hit.status);
        if (hit.frame) frames[f.id] = hit.frame;
        if (hit.tools) this.tools.set(f.id, hit.tools);
        if (hit.sketch) { doc.features[i] = hit.sketch; sketches[f.id] = hit.sketch; }
        if (hit.curve) this.curves.set(f.id, hit.curve);
        if (hit.regions) this.regions.set(f.id, hit.regions);
        if (hit.spots) this.spots.set(f.id, hit.spots);
        if (hit.placed) this.placed.set(f.id, hit.placed);
        if (hit.copies) this.copies.set(f.id, hit.copies);
        if (hit.joins) joins.push(...hit.joins);
        if (hit.seams) this.seamsLater.push(...hit.seams);
        if (hit.oldEdges) this.oldEdges = hit.oldEdges;
        if (!hit.status.ok) failed.add(f.id);
        body = hit.body;
        sheets = hit.sheets;
        sm = hit.sm ?? null;
        return;
      }
      this.joinLater = i <= lateAt;
      const noted = this.seamsLater.length;
      let status: FeatureStatus = { id: f.id, ok: true };
      let frame: Frame | undefined;
      let moved: SketchFeature | undefined;
      if (f.suppressed) status = { id: f.id, ok: true, code: "suppressed" };
      else {
        this.onFeature?.(i, end, f.name);
        const since = performance.now();
        try {
          if (featureRefs(f).features.some(p => failed.has(p))) throw new FeatureError("E-FT-PARENT", "A sketch or plane this feature uses has an error.");
          this.warning = "";
          this.fixes = [];
          this.joins = [];
          this.refind = true;
          const before = body;
          if (f.type === "sketch") {
            frame = this.frameOf(f, body, frames);
            frames[f.id] = frame;
            moved = this.followEdges(f, body, frame, doc, frames) ?? undefined;
            if (moved) { doc.features[i] = moved; sketches[f.id] = moved; }
          } else if (f.type === "plane") { frame = this.refPlane(f, body, frames); frames[f.id] = frame; }
          else if (f.type === "axis") { frame = this.refAxis(f, body, frames); frames[f.id] = frame; }
          else if (f.type === "point") { frame = this.refPoint(f, body); frames[f.id] = frame; }
          else if (f.type === "csys") { frame = this.refCsys(f, body, frames); frames[f.id] = frame; }
          else if (f.type === "extrude" || f.type === "revolve") body = this.sweep(f, doc, body, frames);
          else if (f.type === "fillet" || f.type === "chamfer") body = this.round(f, body);
          else if (f.type === "shell") body = this.shell(f, body);
          else if (f.type === "delface" && f.mode === "delete") { if (!body) throw new FeatureError("E-FT-NOBODY", "There is no body yet."); if (!f.faces.length) throw new FeatureError("E-FT-NOFACES", "Click the faces to delete."); ({ body, sheets } = this.deleteToSurface(f, body, sheets)); }
          else if (f.type === "delface") body = this.deleteFaces(f, body);
          else if (f.type === "revsurf") sheets = this.revSurf(f, doc, body, sheets, frames);
          else if (f.type === "loftsurf") sheets = this.loftSurf(f, doc, body, sheets, frames);
          else if (f.type === "trimsurf") sheets = this.trimSurf(f, body, sheets, frames);
          else if (f.type === "fillsurf") sheets = this.fillSurf(f, sheets);
          else if (f.type === "extendsurf") sheets = this.extendSurf(f, sheets);
          else if (f.type === "untrimsurf") sheets = this.untrimSurf(f, sheets);
          else if (f.type === "intersect") ({ body, sheets } = this.intersect(f, body, sheets));
          else if (f.type === "moveface") body = this.moveFaces(f, body, frames);
          else if (f.type === "dome") body = this.dome(f, body);
          else if (f.type === "wrap") body = this.wrap(f, doc, body, frames);
          else if (f.type === "flex") body = this.flex(f, body, frames);
          else if (f.type === "deform") body = this.deform(f, body, doc, frames);
          else if (f.type === "planesurf") sheets = this.planeSurf(f, doc, body, sheets, frames);
          else if (f.type === "extsurf") sheets = this.extSurf(f, doc, body, sheets, frames);
          else if (f.type === "offsurf") sheets = this.offSurf(f, body, sheets);
          else if (f.type === "knit") ({ body, sheets } = this.knit(f, body, sheets));
          else if (f.type === "replaceface") body = this.replaceFaces(f, body, sheets);
          else if (f.type === "thicken") ({ body, sheets } = this.thicken(f, body, sheets));
          else if (f.type === "draft") body = this.draft(f, body, frames);
          else if (f.type === "hole") {
            // Positions from a sketch (Hole command Positions): its points as they are now (On edge relations may have moved them), in its frame.
            let hf = f;
            if (f.sketch) {
              const sk = doc.features.find(x => x.id === f.sketch);
              if (sk?.type !== "sketch") throw new FeatureError("E-HOLE-SKETCH", "The hole's position sketch is missing.");
              hf = { ...f, plane: sk.plane, pts: holeSketchPoints(sk).map(p => [p.x, p.y] as [number, number]) };
              if (!hf.pts.length && !f.spots?.length) throw new FeatureError("E-HOLE-SKPTS", "The position sketch has no points: add sketch points for the holes.");
            }
            const h = this.hole(hf, body, frames); body = h.body; frame = h.frame; frames[f.id] = frame;
          }
          else if (f.type === "mirror") body = this.mirror(f, doc, body, frames);
          else if (f.type === "helix") this.curves.set(f.id, this.helix(f, doc, body, frames));
          else if (f.type === "sketch3d") {
            const moved3 = this.follow3d(f, doc, frames, body);
            if (moved3) { doc.features[i] = moved3; sketches[f.id] = moved3; }
            this.curves.set(f.id, this.sketch3d(moved3 ?? f));
          }
          else if (f.type === "curve") this.curves.set(f.id, this.curve(f, doc, body, sheets, frames));
          else if (f.type === "sweepsurf") sheets = this.sweepSurf(f, doc, body, sheets, frames);
          else if (f.type === "route") body = this.route(f, body);
          else if (f.type === "sweep") body = this.sweepAlong(f, doc, body, frames);
          else if (f.type === "loft") body = this.loft(f, doc, body, frames);
          else if (f.type === "rib") body = this.rib(f, doc, body, frames);
          else if (isSheet(f)) ({ body, sm } = evalSheet(this.sheetApi(frames), f, doc, body, sm, sk => this.frameOf(sk, body, frames)));
          else if (isWeld(f)) body = evalWeld(this as unknown as WeldHost, f, doc, body, frames);
          else if (f.type === "split") body = this.splitLine(f, doc, body, frames);
          else if (f.type === "import") body = this.importBody(f, body, frames);
          else if (f.type === "heal") body = this.heal(f, body);
          else if (f.type === "combine") body = this.combine(f, body);
          else if (f.type === "indent") body = this.indent(f, body);
          else if (f.type === "bsplit") body = this.splitBody(f, body, frames);
          else if (f.type === "delbody") body = this.deleteBodies(f, body);
          else if (f.type === "movebody") body = this.moveBodies(f, body, frames);
          else if (f.type === "scale") body = this.scaleBodies(f, body);
          else if (f.type === "lpattern") body = this.linearPattern(f, doc, body, frames);
          else if (f.type === "cpattern") body = this.circularPattern(f, doc, body, frames);
          else if (f.type === "spattern") body = this.sketchPattern(f, doc, body, frames);
          else if (f.type === "thread") {
            // Cosmetic only: the edge must still be there; the body is unchanged.
            if (!body) throw new FeatureError("E-FT-NOBODY", "There is no body yet.");
            if (!f.edge) throw new FeatureError("E-FT-NOEDGES", "Pick a round edge of a cylinder.");
            const e = this.resolveEdge(body, f.edge);
            if (f.modelled) body = this.helicalThread(f, body, e);
          }
          if (this.verify && body && body !== before && !this.warning && !new this.oc.BRepCheck_Analyzer(body.shape, true, false).IsValid_2())
            this.warning = "The body did not pass the check after this feature (verification on rebuild).";
          // A heal that leaves no free edge and a valid body is a report, not a warning.
          const clean = this.warning && /^Check and heal: \d+ free edges before, 0 after; (?:not )?valid before, valid after;/.test(this.warning);
          if (this.warning) status = { id: f.id, ok: true, code: clean ? "note" : "warning", warning: this.warning };
        } catch (err) {
          const e = err as Error;
          const coded = e instanceof FeatureError || e instanceof SheetError;
          if (!coded) console.warn(`${f.name}: ${typeof err === "number" ? `OpenCASCADE exception ${err} ${occtText(this.oc, err)}` : e?.message ?? err}`);
          status = { id: f.id, ok: false, code: coded ? (e as FeatureError).code : "E-KRN", message: coded ? e.message : FEATURE_KERNEL_FAILED };
          failed.add(f.id);
          this.fixes = [];
        }
        this.refind = false;
        took[f.id] = performance.now() - since;
      }
      // References found again or moved: later features and the cache see the feature as it resolved.
      let fixed: Feature | undefined, alt: string | undefined;
      const fixes = this.fixes;
      this.fixes = [];
      if (fixes.length) {
        fixed = applyRefFixes(doc.features[i], fixes);
        alt = `${prior}|${chainPart(applyRefFixes(f, fixes))}${i === lateAt ? "|join" : ""}`;
        doc.features[i] = fixed;
        if (moved) { moved = fixed as SketchFeature; sketches[f.id] = moved; }
        refs[f.id] = fixes;
      }
      statuses.push(status);
      if (!status.ok) { this.joins = []; this.seamsLater.length = noted; }
      const seams = this.seamsLater.slice(noted);
      if (i === lateAt && body && this.seamsLater.length) body = this.joinSeams(body, doc.features.map(x => x.id));
      const joined = this.joins.length ? this.joins : undefined;
      this.joins = [];
      if (joined) joins.push(...joined);
      next.push({ placed: this.placed.get(f.id), joins: joined, seams: seams.length ? seams : undefined, oldEdges: i === lateAt && this.oldEdges.length ? this.oldEdges : undefined, key: chain, alt, fixed, fixes: fixes.length ? fixes : undefined, body, sheets, status, frame: frame ?? frames[f.id], tools: this.tools.get(f.id), sketch: moved, curve: this.curves.get(f.id), regions: this.regions.get(f.id), spots: this.spots.get(f.id), copies: this.copies.get(f.id), sm });
    });
    this.cache = next;
    const curves: Record<string, V3[]> = {};
    for (const [id, c] of this.curves) curves[id] = c.pts;
    return { oldEdges: this.oldEdges, body, sheets, statuses, frames, sketches, refs, curves, regions: Object.fromEntries(this.regions), spots: Object.fromEntries(this.spots), placed: Object.fromEntries(this.placed), copies: Object.fromEntries(this.copies), took, sheet: sm, joins: joinMap(joins, body ? (body as Named).names : []) };
  }

  /** The helpers sheet metal (src/sheetmetal) builds its solids with. */
  private sheetApi(frames: Record<string, Frame> = {}) {
    return { vertex: (b: Named | null, r: VertexRef) => this.vertexPos(r, b, frames), oc: this.oc, bool: this.bool.bind(this), boolAll: (kind: "fuse" | "cut", a: Named, tools: Named[], fid: string, fuzzy?: number) => this.boolAll(kind, a, tools, fid, fuzzy), segEdge: (s: Seg, fr: Frame) => this.segEdge(s, fr), sub: this.sub.bind(this), centroid: this.centroid.bind(this), face: (b: Named | null, r: FaceRef) => this.resolveFace(b, r), edge: (b: Named | null, r: EdgeRef) => this.resolveEdge(b, r) };
  }

  /** Triangles of the body in occt-import-js's layout (one range per B-rep face, in face order). */
  private meshQuality = 1;
  mesh(body: Named, name: string, color: [number, number, number], quality = 1): ModelMesh {
    const oc = this.oc;
    // A coarser quality than the shape was meshed at needs the old triangles gone (BRepMesh keeps finer ones).
    if (quality !== this.meshQuality) { oc.BRepTools.Clean(body.shape, true); this.meshQuality = quality; }
    const lin = Math.max(this.size(body.shape) * 4e-4 * quality, 1e-3);
    new oc.BRepMesh_IncrementalMesh_2(body.shape, lin, false, 0.35 * quality, false);
    const pos: number[] = [], nrm: number[] = [], idx: number[] = [];
    const ranges: ModelMesh["brep_faces"] = [];
    for (const face of body.faces) {
      const loc = new oc.TopLoc_Location_1();
      const h = oc.BRep_Tool.Triangulation(face, loc, 0);
      const first = idx.length / 3;
      if (!h.IsNull()) {
        const tri = h.get();
        const trsf = loc.Transformation();
        const base = pos.length / 3;
        const nn = tri.NbNodes();
        const fpos: V3[] = [];
        for (let i = 1; i <= nn; i++) { const p = this.xyz(tri.Node(i).Transformed(trsf)); fpos.push(p); pos.push(...p); }
        const fn = new Float64Array(nn * 3);
        const rev = face.Orientation_1() === oc.TopAbs_Orientation.TopAbs_REVERSED;
        for (let t = 1; t <= tri.NbTriangles(); t++) {
          const T = tri.Triangle(t);
          let a = T.Value(1) - 1, b = T.Value(2) - 1;
          const c = T.Value(3) - 1;
          if (rev) [a, b] = [b, a];
          idx.push(base + a, base + b, base + c);
          const A = fpos[a], B = fpos[b], C = fpos[c];
          const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
          const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
          for (const v of [a, b, c]) for (let k = 0; k < 3; k++) fn[v * 3 + k] += n[k];
        }
        for (let i = 0; i < nn; i++) {
          const l = Math.hypot(fn[3 * i], fn[3 * i + 1], fn[3 * i + 2]) || 1;
          nrm.push(fn[3 * i] / l, fn[3 * i + 1] / l, fn[3 * i + 2] / l);
        }
      }
      ranges.push({ first, last: idx.length / 3 - 1, color: null });
    }
    return { name, color, brep_faces: ranges, attributes: { position: { array: pos }, normal: { array: nrm } }, index: { array: idx } };
  }

  /** Volume, area, centre of mass and principal moments of inertia (density 1) of the body. */
  props(body: Named): BodyProps {
    const oc = this.oc;
    // Mass, area and box are kept per shape (memo.ts): a rebuild that changed nothing, or a few faces, pays little.
    const mass = massOf(oc, body.shape);
    const { values, vectors } = eigenSym3(mass.inertia.map(r => [...r]));
    // The exact box: the mesh's own is a little small on round faces (a Ø15 cylinder read 14.995; exam #12).
    let box: [V3, V3] | undefined;
    try { box = optimalBox(oc, body.shape, body.faces) ?? undefined; } catch { /* no box: the view's is used */ }
    return { volume: mass.volume, area: areaOf(oc, body.shape), com: [...mass.com], moments: values as V3, axes: vectors as [V3, V3, V3], bodies: this.solids(body.shape), ...(box ? { box } : {}) };
  }

  /** One body's area, centre of mass and covariance about it for unit density (src/tools/inertia.ts), for per-body materials. */
  bodyMass(body: Named): { area: number; com: V3; cov: Sym } {
    const oc = this.oc;
    const mass = massOf(oc, body.shape), s = Math.sign(mass.volume) || 1;
    return { area: areaOf(oc, body.shape), com: [...mass.com], cov: covOfTensor(mass.inertia.map(r => r.map(v => v * s))) };
  }

  /** Drops cached shapes (a new document). */
  reset() { this.cache = []; this.imports.clear(); this.cutMemo.clear(); weldMemoClear(this.oc); }
}

/** The sketch a feature is built from, if any. */
export function parentOf(f: Feature): string | null {
  return f.type === "extrude" || f.type === "revolve" ? f.sketch : null;
}

export { eigenSym3 };
