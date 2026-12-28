// Part modelling UI (FRS phases P0/P1): the command bar over the view, the
// Features tab (Feature tree and the property panel of the open command), the
// ✓/✕ confirm corner, sketch editing, picking faces and edges, and part files.
//
// The document (DocStore) is the source of truth; every rebuild sends it to the
// kernel worker and shows the returned body with the viewer's own pipeline, so
// the measuring tools work on modelled parts unchanged.
import { canJoin } from "./joined";
import { chev, icon, iconSet, same } from "../icons";
import { menuIcon } from "../menuIcons";
import { syncReadOnlyBar, readOnlySaveToast } from "../pdm/roBar";
import { tApp } from "../desktop";
import { docRowHtml, docRows, type DocRow, type OpenDoc } from "../openDocs";
import { askFile } from "../pickFile";
import { commandFor, comboOf, loadShortcuts } from "../shortcuts";
import { showSelStatus } from "../selStatus";
import type { ExportMesh } from "../kernel/occ";
import { fixRefsIn } from "./refFix";
import { fullyDefineSketch } from "../sketch/define";
import type { VaultTie } from "../pdm/panel";
import type { CustomFeature, NamedView, V2 } from "./types";
import { customKey } from "./custom";
import type { NamedViews } from "../viewer/navigation";
import * as THREE from "three";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import type { Viewer } from "../viewer/Viewer";
import { materialTone, NO_COLOR } from "../viewer/autoColor";
import type { EdgeInfo, FaceInfo, PartData } from "../topology";
import { pickFacts, NO_PICK, type Pick } from "../ai/pick";
import { edgeLoop, sameEdges, tangentChain } from "./chain";
import { absorbedBy, absorbs, featureNameProblem, renameFeature, tidyPart } from "./partRows";
import { setStdName, STD_LABEL, type StdKey } from "./stdNames";
import { stdLabel } from "../stdLabel";
import { renameField } from "../renameField";
import { DocStore, dependants, featureRefs, moved, newPart, nextName, orderProblem, parents, setSuppressed, uid } from "./doc";
import { hasHolePoints, holeSketchPoints, syncHole } from "./holePos";
import { canCopy, copyClip, pasteClip, type Clip } from "./paste";
import { activate, addConfig, applyConfigTable, configTable, nextConfigName, removeConfig, renameConfig } from "./configs";
import { download } from "../tools/exporters";
import { evaluate, ExprError, isPlain } from "./expr";
import { packPart, unpackPart, unpackPartFile, PART_EXT } from "./file";
import { overwriteAsk, saveFailText, writeHandle } from "../saveFile";
import { journalDrop, journalKeep, journalList, type JournalEntry } from "./journal";
import { resultsOf, takeResults } from "../sim/resultsFile";
import { decodePreview, encodePreview } from "./preview";
import { copyPlaces } from "./copyPlaces";
import { carryThreads, onWall, threadOwners, type OwnedThread } from "./threads";
import { snapshotList, snapshotRead, snapshotSave, SNAPSHOT_KEEP } from "./snapshots";
import { KERNEL_MEMORY, KERNEL_OFFLINE_TEXT, kernelOffline, ModelKernel, type Rebuild, type MeshSolidReport } from "./kernelClient";
import { pathId, hasDir2, dir2Apart, dir2Blind, clearDir2, threadThrough, holeExits, headKind, holeCount, DIR2_ENDS, type Dir2End } from "./types";
import { defaultToward } from "./flex";
import { GRID_MAX, GRID_MIN, gridOf, inner as ffInner, keepMoves, moveOf, setMove, type FreeMove } from "./freeform";
import { parseXyz } from "./curves";
import { textPolys, TEXT_FONTS } from "../sketch/text";
import { allCtxRefs, ctxMark, moveEdgeGeo, readCtxLook, CTX_LOOKS, type AnyCtxRef, type CtxLook, type PartContext } from "./context";
import type { ModelEdge } from "../sketch/external";
import { edgeLoops, loopOf, sketchEntEdge, type ConvItem } from "../sketch/convert";
import { silhouettes } from "../sketch/silhouette";
import { applyDir as tfDir, applyPoint as tfPoint, invert as tfInvert } from "../asm/math";
import { filletCorner, fillets3d, arc3, arcAt, geoNearest, inferAxis, lineAngle, linePlaneAngle, onAxis, segPoints, solve3d } from "../sketch/sketch3d";
import type { SkEnt, SketchPatternFeature, FeatureFolder, ThreadFeature, Sketch3dFeature, Sk3Rel, Sk3Geo, Sk3Seg, Sk3Point, CurveFeature, SweepSurfFeature, SweepPath,
  AxisFeature, ChamferFeature, CsysFeature, CircularPatternFeature, EdgeRef, ExtrudeFeature, Feature, FeatureStatus, FilletFeature, ScaleFeature, Frame, LinearPatternFeature, LineRef,
  GlobalVar, HelixFeature, LoftFeature, RibFeature, SplitFeature, FaceRef, RecognizedHole, ImportFeature, HealFeature, DomeFeature, WrapFeature, FlexFeature, DeformFeature, HoleSink, HoleElem, CombineFeature, IndentFeature, SplitBodyFeature, DeleteBodyFeature, MoveBodyFeature, DeleteFaceFeature, MoveFaceFeature, PlaneSurfFeature, ExtrudeSurfFeature, OffsetSurfFeature, KnitFeature, ThickenFeature, ReplaceFaceFeature, RevolveSurfFeature, LoftSurfFeature, TrimSurfFeature, FillSurfFeature, ExtendSurfFeature, UntrimSurfFeature, IntersectFeature, SweepFeature, HoleFeature, MirrorFeature, Num, PartDoc, PlaneFeature, PlaneItem, PlaneRef, PointFeature, RevolveFeature, ShellFeature, DraftFeature, SketchFeature, V3, VertexRef,
} from "./types";
import { hexRgb, toRef, type MatRef } from "../tools/materials";
import { pickMaterial } from "../materialPicker";
import { holeCallout, holeDiagram, holeIcon, holeSection, HOLE_KINDS } from "./holeView";
import { advDefault, advProfile, advSync, applyHoleSize, captiveStack, elemFor, ELEM_KINDS } from "./advHole";
import { keepTapDepth, tapDepthLinked, tapTooShallow } from "./tapDepth";
import { ISO_METRIC, HEAT_INSERTS, HOLE_STANDARDS, SCREW_TYPES, defaultScrew, headPocket, screwTypes, threadClasses, holeSize, insertSize, majorOf, recognizedHoleFeatures, standardOf, taperSize, TAPER_STANDARDS, type HoleStandard } from "./holes";

/** What a hole favourite keeps: the definition, not the placement. */
/** Drag data of a Features tree row (FR-HIS-014: Ctrl+drag onto a face or plane pastes a copy). */
const FEATURE_DRAG = "application/x-mcad-feature";
const HOLE_DEF_KEYS = ["kind", "standard", "size", "fit", "diameter", "end", "depth", "flat", "cbDia", "cbDepth", "csDia", "csAngle", "threadDepth", "threadEnd", "nearCs", "underCs", "farCs", "headClear", "drillAngle", "major", "pitch", "cdDia", "cdDepth", "cdAngle", "slotLen", "slotAngle", "slotHead", "taperDia", "screw", "tclass", "threadMode", "near", "far"] as const;
interface HoleFav { name: string; def: Partial<HoleFeature> }
function loadFavs(): HoleFav[] { try { const v = JSON.parse(localStorage.getItem("mc:holeFavs") ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; } }
function saveFavs(list: HoleFav[]) { try { localStorage.setItem("mc:holeFavs", JSON.stringify(list)); } catch { /* storage blocked: kept for this page only */ } }
/** A hole's thread/screw standard: the stored one, else the one its size belongs to. */
function holeStd(f: HoleFeature): HoleStandard { return f.standard && f.standard !== "bspt" ? f.standard : f.size ? standardOf(f.size) : "iso"; }
function holeTitle(f: HoleFeature) { return `${f.size ?? `Ø${trimNum(f.diameter.v, 2)}`} ${f.kind}`; }

import { evalVars, exprTargets, renameEverywhere, validVarName } from "./params";
import { changedVars, startsVarsEvent } from "../script/events";
import { STD_FRAMES } from "../kernel/model";
import { faceAxis } from "../topology";
import { guessHows, HOW_ICON, HOW_LABEL, howsOf, shapeOf, type PlaneHow, type RefGeo } from "../refPlane";
import { itemKey, planeItems, setPlaneItems } from "./planeRefs";
import { wireClearBox } from "../boxClearUi";
import { bindPlaneResize, cornerArt, disposeArt, planeArt, PLANE_COLORS, type SizedPlane } from "../viewer/planeArt";
import { ellOf, ellParam, ellPts, ellSweep } from "../sketch/ellipse";
import { entBezier } from "../sketch/conic";
import { bezPts } from "../sketch/spline";
import { hoverKindOfSketch, type HoverKind } from "../hoverCursor";
import { SketchEditor, REL_NAME, relName, trimNum, type EntityProps, type SkTool } from "../sketch/editor";
import { relIcon, relPic, type RelIconKind } from "../sketch/relIcons";
import { SNAP_KINDS, parseSnaps } from "../sketch/snaps";
import { ORIGIN, isOver, repairs, solve } from "../sketch/solver";
import { sketchPath, sketchProfile, textPath } from "../sketch/profile";
import { blockFile, readBlockFile } from "../sketch/blocks";
import type { SketchBlock } from "./types";
import { regionAt, regionPoint, sketchRegions, type Region } from "../sketch/regions";
import { SEL_FILTER, SNAP_FILTERS } from "../tools/Snapper";
import { lassoMode, mergeSel, rectRegion, regionInside, regionProbe, regionTaken, type Rect, type Region as SelArea } from "../boxSelect";
import { SelDrag } from "../selDrag";
import { bodyMasses, combine } from "../tools/inertia";
import { units, UNITS, type Unit } from "../tools/units";
import { edgeLabel, edgePairs, faceTris, type OtherKinds, type OtherPick } from "../selectOther";
import { csys } from "../tools/csys";
import { COACH, coachFirst } from "../coach";
import { setTips } from "../hints";
import { askSaveBodies } from "./saveBodiesUi";
import { freeNames, safeName, saveBodiesInto, type BodyOut } from "./saveBodies";
import { fsaDir, memDir } from "../asm/refs";
import { folderAccess, foldersOk, pickFolder } from "../asm/folders";
import { packAsm } from "../asm/file";
import { zip } from "./zip";
import { pickColour } from "../colorPick";
import { askFileName, askNote, bindTabs, confirmModal, focusPanel, toast, trapFocus } from "../ui";
import { cmTab, onCmTab, selectCmTab } from "../commandBar";
import { rememberWeld } from "../weldments/defaults";
import { WELD_ICONS, WELD_TOOLS, WELD_TOOL_SET, bindWeldPanel, cornerSpots, cutListRows, locateSpots, isWeldFeature, showCutList, weldChange, weldSymbols, weldDraft, weldFocus, weldMissing, weldPanel, weldPick, type WeldCtx, type WeldTool } from "../weldments/ui";
import type { EndCapFeature, GussetFeature } from "../weldments/types";
import { capDir, splitSubs } from "../weldments/types";
import { showSheetProps } from "../sheetmetal/propsUi";
import { bindSmPanel, smCheck, smDraft, smPanel, SM_BASES, SM_ICONS, SM_TOOLS } from "../sheetmetal/ui";
import { isSheet, isSheetBase, type SmBaseFeature, type SmHemFeature, type SmFlangeFeature, type SmFormFeature, type SmUnfoldFeature, type SmReliefFeature, type SmGussetFeature, type SmConvertFeature, type SmInsertFeature, type SmTabSlotFeature } from "../sheetmetal/types";
import { apply as smApply, applyDir as smApplyDir, bendOfFace, flatPatternDoc, type SheetState, reliefCorners, crossBreakLines, flatBendLines, flatFormLines, flatPointOn, panelOfFace, placedState, unfoldBendLines } from "../sheetmetal/sheet";
import { flatDrawing, flatDxf } from "../sheetmetal/flat";
import { modelItems, type ModelItem } from "../drawing/items";
import { ModifyBox } from "../modifyBox";
import { checkSketch, SKETCH_USES, type CheckResult, type SketchUse } from "../sketch/check";
import { lang, onLangChange, t, withLang } from "../i18n";
import { gestureSlot, loadGestures, GESTURE_SHOW, type GestureMode } from "../gestures";
import { isLongPress } from "../longPress";
import { gestureGuide } from "../gestureUi";
import { onViewItems, viewItemShown } from "../viewItems";
import { loadMacros } from "../script/macros";
import { boxFilled, boxItems, boxKeys, clearBox, removeBoxItem, type BoxItem } from "./boxClear";
import type { Study } from "../sim/types";
import { lightenedDoc, milledDoc } from "../topo/makePart";
import type { MillResult } from "../topo/mill";
import { autosaveDelay, getPref, loadPrefs, newPartMaterial, onPrefs, qualityFactor, setPrefs, stepFor, type Prefs } from "../prefs";

/** A drag handle in the view: an arrow, or the revolve angle grip (`ang`: centre on the axis, unit axis, radius vector at 0°). */
type DragArrow = { obj: THREE.Group; pick: THREE.Mesh; base: THREE.Vector3; dir: THREE.Vector3; scale: number; mid: boolean; key: string; label?: HTMLElement; ang?: { c: THREE.Vector3; u: THREE.Vector3; r: THREE.Vector3; arc: THREE.Line; head: THREE.Group } };

/** The name a journal entry goes by on the recovery list: its file, else its name with the kind's extension, so a drawing
 * and its part (both "Part1" until saved) can be told apart. */
const recoverName = (j: JournalEntry) => j.fileName || (j.kind === "drawing" ? `${j.doc.name}.mcaddrw` : j.kind === "assembly" ? `${j.doc.name}.mcadasm` : j.doc.name);

export interface ModelHost {
  /** Documents open in other tabs, for Insert body. */
  openDocs?(): OpenDoc[];
  /** Opens an assembly or a drawing kept by the autosave journal (the start screen's recovery list); false = not opened. */
  recover?(j: JournalEntry): Promise<boolean>;
  /** Runs a custom feature's plugin command again (SC11): its new output, or why not. */
  customRun?(doc: PartDoc, f: CustomFeature): Promise<{ made?: Feature[]; error?: string; params?: Record<string, string> }>;
  /** Asks a custom feature's values again (its plugin's values window), or null when cancelled or not installed. */
  customParams?(f: CustomFeature): Promise<Record<string, number | string | boolean> | null>;
  /** Opens Settings at a page (FR-UI-080). */
  openSettings?(page: "general" | "units" | "view" | "mouse" | "modelling" | "sketch"): void;
  /** Runs a saved macro from its quick bar button (FR-SC-065). */
  runMacro?(id: string): void;
  /** Opens the assistant's quick prompt at a screen point with these picks (docs/FRS-ai.md FR-AI-011). */
  assist?(x: number, y: number, prefill: string, pick: Pick): void;
  /** Opens the Assistant's Explain my model section (AI7). */
  explain?(): void;
  viewer: Viewer;
  /** Opens an assembly file just written into a folder (Save bodies). */
  openAsmIn?(name: string, bytes: Uint8Array, folder: FileSystemDirectoryHandle, docId: string): Promise<void>;
  /** A part was saved to a file (File ▸ recent documents). */
  saved?(name: string, bytes: Uint8Array): void;
  /** Runs the event macros of a part event (FR-SC-143); resolves when they are done. */
  macroEvent?(info: import("../script/events").EventInfo): Promise<void>;
  vp: HTMLElement;
  /** Shows the part's body (null: no body yet) with the viewer pipeline; `first` resets the view and tools. */
  show(data: PartData | null, name: string, first: boolean): void;
  /** Face (index into the shown part's faces) under a screen point. */
  faceAt(clientX: number, clientY: number): { faceId: number; point: V3 } | null;
  /** Every face under a screen point, front to back (to reach a face behind a surface). */
  facesUnder?(clientX: number, clientY: number): { faceId: number; point: V3 }[];
  /** Select other (FR-SEL-004): how many faces and edges lie under a screen point, hidden ones included. */
  othersUnder?(clientX: number, clientY: number, kinds?: OtherKinds): number;
  /** Opens the list of those faces and edges; the one chosen is picked as if it had been clicked. */
  selectOther?(clientX: number, clientY: number, kinds?: OtherKinds): void;
  /** Picks the i-th face under the point (front to back, going round) as if it had been clicked. */
  pickBehind?(clientX: number, clientY: number, i: number): void;
  /** True while such a pick runs: every pick answers with the chosen face or edge, so nothing drawn in front may take the click. */
  forced?(): boolean;
  /** Edge under a screen point (snapping), or the face when no edge is close. */
  edgeAt(clientX: number, clientY: number): { edge?: EdgeInfo; faceId?: number } | null;
  /** The nearest visible edge within the snap radius of a screen point, even where a point snap would win; `px` = its distance. */
  edgeNear?(clientX: number, clientY: number): { edge: EdgeInfo; px: number } | null;
  /** Whether nothing opaque hides a world point. */
  visibleAt?(p: V3): boolean;
  /** A snap point near a screen point (vertex, arc centre, midpoint, quadrant, face centre), if any. */
  snapAt?(clientX: number, clientY: number): { point: V3; kind: string } | null;
  /** The face picked with Smart measure, if any (used as the sketch plane). */
  selectedFace(): number | null;
  /** Clears Smart measure's pick and highlights. */
  clearPick(): void;
  setDoc(label: string): void;
  selectLeftTab(tab: "features" | "tree"): void;
  /** The edge picked with Smart measure, if any (pre-selection for fillet and chamfer). */
  selectedEdge?(): EdgeInfo | null;
  /** The measuring tool in use ("select" = Smart measure). */
  measureTool?(): string;
  /** Clears the Smart measure result (measuring inside a command ends). */
  clearMeasure?(): void;
  /** The part's material changed (or a part opened): preset the mass properties panel. */
  setMaterial?(m: MatRef | undefined): void;
  /** The open part's length unit became the display unit (FR-UI-116). */
  setUnits?(u: PartDoc["units"]["length"]): void;
  /** Normal to the picked flat face (the view's "8"). */
  normalTo?(normal?: V3): void;
  /** A standard view by name (front, top, iso, ..., "normal", "fit"), for mouse gestures. */
  view?(name: string): void;
  /** Makes a coordinate system feature the active measurement and export frame (null: back to global); `src` is its feature id. */
  setCsys?(c: { name: string; src: string; o: V3; x: V3; z: V3 } | null, quiet?: boolean): void;
  /** Section view at the sketch plane (FR-SK-006): cuts away what lies in front of the plane; null removes it. */
  sketchSection?(plane: { o: V3; n: V3 } | null): void;
  /** Another document kind gives way (an open assembly closes). */
  leaveOthers?(): void;
  /** A part was opened or made (document tabs). */
  opened?(label: string): void;
  /** Names of the documents open in tabs, so a new part does not take one of them. */
  openNames?(): string[];
  appVersion: string;
}

type Mode =
  | { kind: "none" }
  /** Picking a sketch plane: for a new sketch, or for an existing one (`edit`: Edit sketch plane, FR-SK-007). */
  | { kind: "plane"; edit?: { id: string; plane: PlaneRef; xAxis?: SketchFeature["xAxis"]; pickX?: boolean } }
  | { kind: "sketch"; id: string; editor: SketchEditor; entry: string; isNew: boolean }
  | { kind: "feature"; draft: Feature; index: number; isNew: boolean; focus?: Focus; instant?: boolean; tried?: boolean; /** The copies take long to build: Automatic preview outlines them. */ slow?: number; /** What ✓ found missing, for the draft it was pressed on. */ lack?: { draft: string; text: string } }
  | { kind: "props"; draft: PartDoc }
  | { kind: "eq"; draft: GlobalVar[] }
  | { kind: "cfg" };

/** Which selection box of the feature panel the next click in the view fills. */
/** Features that take a Feature scope (FR-FT-007). */
type ScopedFeature = ExtrudeFeature | RevolveFeature | SweepFeature | LoftFeature | HoleFeature;
const isScoped = (f: Feature): f is ScopedFeature => f.type === "extrude" || f.type === "revolve" || f.type === "sweep" || f.type === "loft" || f.type === "hole";
/** The Plane panel's boxes and conditions (shared words with the assembly's Plane command). */
const PLANE_SLOTS = ["First reference", "Second reference", "Third reference"];
type Focus = "pr1" | "pr2" | "wbodies" | "wbound" | "wfaces" | "wf1" | "wf2" | "tsurf" | "ttool" | "keep" | "fs1" | "fs2" | "fc" | "main" | "bodies" | "base" | "axis" | "upto" | "start" | "origin" | "cx" | "cz" | "seeds" | "psketch" | "hupto" | "upbody" | "upto2" | "upbody2" | "mthick" | "dir" | "dir2" | "mplane" | "faces" | "hplane" | "hsketch" | "pts" | "nplane" | "sbv" | "contours" | "skip" | "pref" | "pref2" | "scope" | "smvertex" | "cpath" | "fregion" | "hold" | "dfrom" | "dtool";
type CopyFeature = MirrorFeature | LinearPatternFeature | CircularPatternFeature | SketchPatternFeature;
type BodyFeature = IntersectFeature | CombineFeature | IndentFeature | SplitBodyFeature | DeleteBodyFeature | MoveBodyFeature | ScaleFeature | FlexFeature;
/** A fillet or chamfer has what it needs to preview: edges, or the face sets of a face fillet / full round. */
/** FR-UI-110: the panel fields shown as value callouts on the model, in this order, and the features that have handles instead. */
const VALUE_KEYS = ["thickness", "depth", "distance", "offset", "angle", "radius", "spacing", "count", "spacing2", "count2", "pitch", "height", "length", "factor"];
/** Feature values shown with its dimensions on the model (FR-UI-115): key, quantity, English label. */
const INSTANT_VALUES: [string, "length" | "angle" | "count", string][] = [
  ["angle", "angle", "Angle"], ["angle2", "angle", "Angle"], ["radius", "length", "Radius"], ["diameter", "length", "Diameter"],
  ["distance", "length", "Distance"], ["distance2", "length", "Distance"], ["thickness", "length", "Thickness"], ["depth", "length", "Depth"],
  ["offset", "length", "Offset"], ["spacing", "length", "Spacing"], ["count", "count", "Instances"], ["spacing2", "length", "Spacing"],
  ["count2", "count", "Instances"], ["pitch", "length", "Pitch"], ["height", "length", "Height"], ["length", "length", "Length"]];
/** Features with a `flip` the Modify box can reverse. */
const FLIP_TYPES = new Set(["extrude", "revolve", "plane", "moveface", "dome", "draft", "lpattern", "hole"]);
const VALUE_CALLOUT_SKIP = new Set(["extrude", "revolve", "fillet", "chamfer", "endcap", "gusset", "smflange", "smhem", "sketch", "sketch3d"]);
const roundReady = (f: FilletFeature | ChamferFeature) => f.type === "fillet" && f.kind
  ? !!f.faces1?.length && !!f.faces2?.length && (f.kind !== "full" || !!f.center?.length)
  : f.type === "chamfer" && f.mode === "vertex" ? !!f.vertices?.length : f.edges.length > 0;
const isBodyOp = (f: Feature): f is BodyFeature => f.type === "intersect" || f.type === "combine" || f.type === "indent" || f.type === "bsplit" || f.type === "delbody" || f.type === "movebody" || f.type === "scale" || f.type === "flex";
const isCopy = (f: Feature): f is CopyFeature => f.type === "mirror" || f.type === "lpattern" || f.type === "cpattern" || f.type === "spattern";
/** A sketch's free points (not the ends or centres of its curves): where a sketch-driven pattern puts copies. */
function freePoints(sk: Feature): { id: string; x: number; y: number }[] {
  if (sk.type !== "sketch") return [];
  const used = new Set<string>();
  for (const e of sk.ents) if (e.t !== "point") for (const k of ["a", "b", "c", "p0", "p1", "p"] as const) { const v = (e as Record<string, unknown>)[k]; if (typeof v === "string") used.add(v); }
  for (const e of sk.ents) if (e.t === "spline") for (const q of e.pts) used.add(q);
  return sk.ents.filter(e => e.t === "point" && !used.has(e.id)) as { id: string; x: number; y: number }[];
}
/** A cosmetic thread in the view: `both` = a ring at each end with four lines between (a Cosmetic thread), else one at the start. */
interface ViewThread { c: V3; ax: V3; r: number; d: number; L: number; pitch: number; internal: boolean; both?: boolean }
/** Features whose result mirror and patterns can copy. */
const SEED_TYPES = new Set(["extrude", "revolve", "mirror", "lpattern", "cpattern", "spattern", "hole"]);
const canSeed = (f: Feature | undefined) => !!f && (SEED_TYPES.has(f.type) || f.type === "thread");

const DEFAULT_COLOR: V3 = NO_COLOR;
/** Tree icons by feature type. */
/** Feature commands that never take a plane: the standard planes stay out of the view while they are open. */
const NO_PLANES = new Set<string>(["smbase", "smflange", "smhem", "smflat", "smtab", "smbend", "smjog", "smcorner", "smclosed", "smmiter", "smswept", "smloft", "smcross", "smvent", "smform", "smunfold", "smfold", "smrelief", "smgusset", "smcut", "smconvert", "sminsert", "smtabslot", "smrip", "member", "endcap", "gusset", "weldbead", "trimext", "extrude", "revolve", "fillet", "chamfer", "shell", "thread", "sweep", "loft", "rib", "delface", "moveface", "dome", "wrap", "deform", "combine", "indent", "delbody", "movebody", "scale", "heal", "import", "sketch3d", "custom", "helix", "curve", "point", "csys", "lpattern", "cpattern", "spattern", "flex", "intersect", "split", "knit", "thicken", "offsurf", "extendsurf", "untrimsurf", "fillsurf", "loftsurf", "sweepsurf", "planesurf", "extsurf", "revsurf", "replaceface"]);
/** Commands whose preview can be turned off (Settings ▸ Modelling); the others need the built result to work on. */
const PREVIEW_TYPES = new Set<string>(["extrude", "revolve", "fillet", "chamfer", "shell", "draft", "mirror", "lpattern", "cpattern", "spattern", "thread", "sweep", "loft", "rib", "dome", "wrap", "scale", "movebody", "combine", "indent", "moveface", "thicken"]);
/** Commands whose new faces are tinted yellow while their panel is open, besides extrude, revolve and sheet metal. */
const TINTED = new Set<string>(["mirror", "lpattern", "cpattern", "spattern", "sweep", "loft", "rib", "dome", "wrap", "movebody", "indent"]);
/** From this many milliseconds on, Automatic preview outlines a pattern's copies instead of building them at each change. */
const SLOW_COPIES = 700;
/** Commands built on a sketch: one selected before the command that they cannot use is said, not dropped in silence. */
const SKETCH_TAKERS = new Set<string>(["extrude", "revolve", "helix", "sweep", "loft", "rib", "split", "wrap", "planesurf", "extsurf", "revsurf", "loftsurf", "sweepsurf", "curve", "spattern", "member", "smbase", "smtab", "smbend", "smjog", "smmiter", "smswept", "smloft", "smvent", "smcut"]);
/** A sketch with something to extrude, revolve or follow: not only points or construction lines. */
const hasCurves = (s: SketchFeature) => s.ents.some(e => e.t !== "point" && !e.cons && !("ref" in e && e.ref));

const ICONS: Record<string, string> = {
  ...iconSet(same(
    "custom", "sketch3d", "curve", "sweepsurf", "helix", "sweep", "loft", "rib", "split", "import", "combine",
    "indent", "intersect", "untrimsurf", "bsplit", "delbody", "movebody", "moveface", "dome", "wrap", "delface",
    "planesurf", "extsurf", "offsurf", "knit", "thicken", "replaceface", "revsurf", "loftsurf", "trimsurf",
    "fillsurf", "extendsurf", "scale", "flex", "deform", "thread", "hole", "sketch", "extrude", "cut", "revolve",
    "fillet", "chamfer", "plane", "axis", "point", "csys", "shell", "draft", "mirror", "lpattern", "cpattern",
    "spattern", "part", "material", "heal",
  )),
  route: icon("pipe"), ...SM_ICONS, ...WELD_ICONS,
};
const BASES = [...SM_BASES, "Revolve cut", "Sketch", "Extrude", "Cut", "Revolve", "Fillet", "Chamfer", "Plane", "Axis", "Point", "Coordinate system", "Shell", "Draft", "Mirror", "LPattern", "CirPattern", "Hole", "Thread", "Cut-Sweep", "Cut-Loft", "Helix", "Sweep", "Loft", "Rib", "Split Line", "Combine", "Split", "Body-Delete/Keep", "Body-Move/Copy", "Imported", "Scale", "DeleteFace", "MoveFace", "Surface-Plane", "Surface-Extrude", "Surface-Offset", "Surface-Knit", "Thicken", "ReplaceFace", "Surface-Revolve", "Surface-Loft", "Surface-Trim", "Structural Member", "Trim/Extend", "End cap", "Gusset", "Fillet Bead", "SketchPattern", "TablePattern", "CurvePattern"];

const d3v = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
/** Selection box colours (FR-SEL-011), in box order: orange, blue, green, purple (3:1 on the model grey and the background). */
const BOX_COLORS = [0xe8590c, 0x1971c2, 0x2b8a3e, 0x9c36b5];
/** Eye icons for the tree's show/hide buttons (FR-HIS-013). */
const EYE = icon("show", 16);
const EYE_OFF = icon("hide", 16);
const eyeButton = (hidden: boolean, name: string) => {
  const tip = hidden ? t("Show") : t("Hide");
  return `<button class="icon ft-eye${hidden ? " off" : ""}" tabindex="-1" data-a="eye" title="${esc(tip)}" aria-label="${esc(tip)}: ${esc(name)}" aria-pressed="${!hidden}">${hidden ? EYE_OFF : EYE}</button>`;
};

/** A feature's picture in a tree (a markup string). */
export const featureGlyph = (f: Feature) => (f.type === "extrude" && f.op === "cut" ? ICONS.cut : f.type === "custom" && f.icon ? esc(f.icon) : ICONS[f.type] ?? icon("body"));

/** The standard plane or origin a tree row shows. */
const stdOfRow = (id: string): StdKey | null => (id === "origin" ? "O" : id.startsWith("std:") ? id.slice(4) as StdKey : null);

/** A default feature name ("Extrude2") in the interface language; renamed features stay as typed. */
export function featureLabel(name: string) {
  for (const b of BASES) { const m = name.match(new RegExp(`^${b}(\\d+)$`)); if (m) return `${t(b)}${m[1]}`; }
  return name;
}

/** The sketch editor settings from Preferences (FR-UI-080). */
function sketchPrefs(ed: SketchEditor, p: Prefs) {
  ed.modelSnap = p.modelSnap; ed.autoRels = p.autoRels; ed.showRels = p.showRels; ed.slotDims = p.slotDims; ed.addDims = p.addDims;
  ed.shadeRegions = p.shade; ed.snaps = parseSnaps(p.snaps);
  ed.setGrid({ show: p.grid, snap: p.gridSnap, spacing: p.gridStep });
}

/** Kernel messages are fixed English sentences; a lost reference names internal ids, so it gets a plain one. */
export function statusText(s: FeatureStatus) {
  if ((s.code === "warning" || s.code === "note") && s.warning) {
    const m = s.warning.match(/^(\d+) of (\d+) edges/);
    if (m) return t("{n} of {m} edges could not be rounded and were skipped.", { n: m[1], m: m[2] });
    const h = s.warning.match(/^Check and heal: (\d+) free edges before, (\d+) after; (valid|not valid) before, (valid|not valid) after; (\d+) solid bodies\.$/);
    if (h) return t("Check and heal: {a} free edges before, {b} after; {v0} before, {v1} after; {n} solid bodies.", { a: h[1], b: h[2], v0: t(h[3]), v1: t(h[4]), n: h[5] });
    const cv = s.warning.match(/^The cover is ([\d.]+) mm too thin to hide the retracted screw's thread/);
    if (cv) return t("The cover is {d} mm too thin to hide the retracted screw's thread: add a boss under the hole or use a shorter screw.", { d: cv[1] });
    const pc = s.warning.match(/^(\d+) of (\d+) copies run past the end of the curve/);
    if (pc) return t("{n} of {m} copies run past the end of the curve and were left out.", { n: pc[1], m: pc[2] });
    const cr = s.warning.match(/^Could not run again: ([\s\S]*)$/);
    if (cr) return t("Could not run again: {why}", { why: t(cr[1]) });
    const c = s.warning.match(/^(\d+) of (\d+) copies fall outside the body and were skipped: (.*)\.$/);
    return c ? t("{n} of {m} copies fall outside the body and were skipped (instances {list}).", { n: c[1], m: c[2], list: c[3] }) : t(s.warning);
  }
  if (s.code === "E-TN-LOST") return t("A face or edge this feature used is gone (reference lost).");
  if (s.code === "E-KRN-CRASH") return kernelOffline(s.message) ? t(KERNEL_OFFLINE_TEXT) : t("The geometry kernel stopped; it was restarted.");
  if (s.code === "E-KRN-MEMORY") return t("The geometry kernel ran out of memory and was restarted. Undo the last change or suppress the features after it.");
  return t(s.message ?? "Error");
}

/** A part kept in a document tab while another document is shown. */
export interface PartTab { store: DocStore; fileName: string; handle: FileSystemFileHandle | null; vault: ModelController["vault"]; context: PartContext | null; sel: string | null }

/**
 * Hole positions in the panel (FR-FT-052): on a face square to a world axis they show as the world coordinates
 * of the other two axes (a face square to Y shows X and Z), so a typed value means what the drawing says
 * whatever way the face's own sketch axes point; on any other face, the face's sketch X/Y.
 */
/** Two sketch frames with the same plane and axes (a view turned for one needs no second turn). */
function sameFrame(a: Frame, b: Frame) {
  const near = (u: number[], v: number[]) => Math.abs(u[0] - v[0]) + Math.abs(u[1] - v[1]) + Math.abs(u[2] - v[2]) < 1e-6;
  return near(a.n, b.n) && near(a.x, b.x) && Math.abs((a.o[0] - b.o[0]) * a.n[0] + (a.o[1] - b.o[1]) * a.n[1] + (a.o[2] - b.o[2]) * a.n[2]) < 1e-6;
}

function holeAxes(fr: Frame | undefined): { names: string[]; show: (p: [number, number]) => [number, number]; store: (q: [number, number]) => [number, number] } {
  const plain = { names: ["X", "Y"], show: (p: [number, number]) => [p[0], p[1]] as [number, number], store: (q: [number, number]) => [q[0], q[1]] as [number, number] };
  if (!fr) return plain;
  const k = [0, 1, 2].find(a => Math.abs(Math.abs(fr.n[a]) - 1) < 1e-9);
  if (k === undefined) return plain;
  const [a, b] = [0, 1, 2].filter(x => x !== k);
  // World (a, b) = o + x·fx + y·fy restricted to the two axes; fx, fy lie in that plane.
  const m = [[fr.x[a], fr.y[a]], [fr.x[b], fr.y[b]]], det = m[0][0] * m[1][1] - m[0][1] * m[1][0];
  if (Math.abs(det) < 1e-12) return plain;
  const q = (x: number) => Math.abs(x) < 1e-9 ? 0 : Math.round(x * 1e9) / 1e9;
  return {
    names: ["XYZ"[a], "XYZ"[b]],
    show: p => [q(fr.o[a] + fr.x[a] * p[0] + fr.y[a] * p[1]), q(fr.o[b] + fr.x[b] * p[0] + fr.y[b] * p[1])],
    store: w => { const u = w[0] - fr.o[a], v = w[1] - fr.o[b]; return [q((u * m[1][1] - v * m[0][1]) / det), q((m[0][0] * v - m[1][0] * u) / det)]; },
  };
}

/** Property panel header: title with ✓ and ✕ on the right. The panel pins it (sticky), so they never scroll away. */
function okHead(title: string, o: { ok?: string; okKey?: string; cancelKey?: string; noTranslate?: boolean } = {}) {
  const ok = o.ok ?? t("OK (Enter)"), cancel = t("Cancel (Esc)");
  return `<div class="pm-head pm-top"><h3${o.noTranslate ? ' translate="no"' : ""}>${esc(title)}</h3><span class="pm-okc">`
    + `<button class="pm-ok" data-a="${o.okKey ?? "ok"}" title="${esc(ok)}" aria-label="${esc(ok)}">✓</button>`
    + `<button class="pm-cancel" data-a="${o.cancelKey ?? "cancel"}" title="${esc(cancel)}" aria-label="${esc(cancel)}">✕</button></span></div>`;
}

/**
 * Recognised sketches come back dimensioned, as feature recognition in other CAD apps gives them (FR-FT-102): Fully define sketch
 * (FR-SK-045) adds horizontal/vertical relations, diameters/radii and dimensions from the sketch origin.
 */
function defineRecognised(feats: Feature[]) {
  feats.forEach((f, i) => {
    if (f.type !== "sketch") return;
    try { feats[i] = fullyDefineSketch(f, { sizes: true }).sketch; } catch { /* keep it as found */ }
  });
}

/** Tree rows that Ctrl+click picks together: bodies and cut list items. */
const multiRow = (id: string | null) => !!id && (id.startsWith("body:") || id.startsWith("cut:"));

export class ModelController {
  store: DocStore | null = null;
  private kernel: ModelKernel;
  private last: Rebuild | null = null;
  /** Structural analysis (src/sim/ui.ts): takes view clicks and Enter/Esc while a support or load panel is open; told when the document changes. */
/** True while the Assistant's pen draws on the model: a press off the part then starts no box selection. */
  penOn: (() => boolean) | null = null;
  simHook: { active(): boolean; click(e: PointerEvent): boolean; key(e: KeyboardEvent): boolean; changed(): void; plotting(): boolean; /** Study commands for the face under a right-click while the Simulation tab is on. */ menu?(faceId: number): [string, () => void][] } | null = null;
  private mode: Mode = { kind: "none" };
  private fileName = "";
  private handle: FileSystemFileHandle | null = null;
  /**
   * The open part came from a vault (FR-PDM-010/081): saving writes the working copy there, only while it is
   * checked out here; the title shows the version and a read-only bar offers Check out.
   */
  vault: VaultTie | null = null;

  /** Ties (or unties) the open part to a vault file and refreshes the title and read-only bar. */
  setVault(v: ModelController["vault"]) {
    this.vault = v;
    if (this.store) this.host.setDoc(this.docLabel());
    this.renderVaultBar();
  }

  private renderVaultBar() {
    // Check out only where it would work: not in a released state, nor on a file someone else holds.
    syncReadOnlyBar("mc-ro", this.store ? this.vault : null, bar => document.getElementById("tab-features")!.prepend(bar));
  }

  /** The bytes of the open part, as saved (for the vault); `results` false leaves its simulation results out (Pack and Go puts them beside). */
  async partBytes(results = true) {
    if (!this.store) return null;
    if (this.mode.kind === "sketch") this.ok();
    return packPart(this.doc, `MöbiusCAD ${this.host.appVersion}`, undefined, this.previewBytes(), results ? await resultsOf(this.doc) : null);
  }

  /** The display mesh to keep in the saved file: the body last shown whole, else the one the file came with. */
  private previewBytes(): Uint8Array | null {
    if (this.fullData) return encodePreview(this.fullData);
    return this.store && !this.store.dirty ? this.filePreview : null;
  }

  /**
   * The assembly this part was opened from (FR-ASM-007), and how to show it again. Set by the document tabs, which
   * keep the two documents in step (src/docLinks.ts).
   */
  returnTo: { label: string; back(): void } | null = null;
  setReturn(r: { label: string; back(): void } | null) {
    const same = this.returnTo?.label === r?.label && !!document.getElementById("mc-ret") === !!r;
    this.returnTo = r;
    if (!same) this.renderReturnBar();
  }

  /** Opens a component's part for editing; `unsaved` = the assembly holds changes its file does not have yet. */
  editIn(doc: PartDoc, fileName: string, ctx?: PartContext, handle?: FileSystemFileHandle, first?: PlaneRef, unsaved = false) {
    // a part the assembly references: Save writes its own file
    this.load(doc, fileName, handle ?? null);
    if (unsaved) this.store!.markUnsaved(); else this.store!.markSaved();
    this.setContext(ctx ?? null);
    // Insert part in place (FR-ASM-031): the first sketch on the face clicked in the assembly.
    if (first) { this.warm(); void this.createSketch(first); }
  }

  /** A feature being edited from the assembly's tree: `back` shows the assembly again once its panel or sketch closes. */
  private fromAsm: { ids: string[]; open: boolean; back(): void } | null = null;

  /**
   * Edit feature / Edit sketch on a part's feature in the assembly's tree (FR-ASM-007): opens it here at once. ✓ and ✕
   * lead back to the assembly, unless another feature was taken up meanwhile.
   */
  editFor(id: string, sketch: boolean, back: () => void) {
    const f = this.store?.feature(id);
    if (!f) return;
    if (this.mode.kind !== "none") this.settle();
    this.selected = id;
    this.fromAsm = { ids: [id, ...(f.type === "hole" && f.sketch ? [f.sketch] : [])], open: false, back };
    if (sketch) void this.editSketch(id); else this.editFeature(id);
  }

  /** After every change of mode: the edit asked for in the assembly is over, or the work has moved on to something else. */
  private followAsmEdit() {
    const e = this.fromAsm, m = this.mode;
    if (!e) return;
    const id = m.kind === "sketch" ? m.id : m.kind === "feature" ? m.draft.id : m.kind === "plane" ? m.edit?.id : undefined;
    if (m.kind !== "none") { if (id && e.ids.includes(id)) e.open = true; else this.fromAsm = null; return; }
    // The mode may be none only between two steps of one command (Hole and its position sketch).
    if (e.open) queueMicrotask(() => { if (this.fromAsm === e && this.mode.kind === "none") { this.fromAsm = null; e.back(); } });
  }

  /**
   * Edit in context (FR-ASM-030): the assembly around the part, drawn see-through in the part's own
   * coordinates. Its flat faces take sketches (external references, `{ ctx }` planes).
   */
  private context: PartContext | null = null;
  private ctxView = new THREE.Group();

  /** Edit in context on a part that is open already: the assembly around it as it is now (null = the part alone). */
  showContext(ctx: PartContext | null) {
    if (!this.store || (!ctx && !this.context)) return;
    this.setContext(ctx);
    this.renderReturnBar();
  }

  private setContext(ctx: PartContext | null) {
    this.context = ctx;
    this.ctxView.traverse(o => { const m = o as THREE.Mesh; if (m.geometry) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
    this.ctxView.clear();
    const v = this.host.viewer;
    if (!ctx) { v.modeListeners.delete(this.ctxModeFn); v.invalidate(); return; }
    if (!this.ctxView.parent) v.scene.add(this.ctxView);
    v.modeListeners.add(this.ctxModeFn);
    const inv = tfInvert(ctx.tf), e = inv;
    const mat = new THREE.Matrix4().set(e[0], e[1], e[2], e[3], e[4], e[5], e[6], e[7], e[8], e[9], e[10], e[11], 0, 0, 0, 1);
    // The section planes are a new array after every change: each context object takes the current one as it is drawn.
    const clip = (o: THREE.Object3D) => { o.onBeforeRender = (_r, _s, _c, _g, m) => { (m as THREE.Material).clippingPlanes = v.clipPlanes; }; };
    for (const c of ctx.comps) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(c.positions, 3));
      g.setIndex(new THREE.BufferAttribute(c.index, 1));
      g.computeVertexNormals();
      // Every pointer move asks several times what lies in front of what.
      (g as unknown as { computeBoundsTree(o: object): void }).computeBoundsTree({ indirect: true });
      const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0x8c99a6, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
      m.matrixAutoUpdate = false;
      m.matrix.copy(mat);
      m.userData.ctx = c;
      clip(m);
      this.ctxView.add(m);
    }
    // Their edges, so they can be seen and converted into sketches (in a group: `ctxAt` raycasts the meshes only).
    const lines = new THREE.Group();
    lines.matrixAutoUpdate = false;
    lines.matrix.copy(mat);
    for (const c of ctx.comps) {
      const seg: number[] = [];
      for (const ed of c.edges ?? []) for (let k = 3; k < ed.pts.length; k += 3) seg.push(ed.pts[k - 3], ed.pts[k - 2], ed.pts[k - 1], ed.pts[k], ed.pts[k + 1], ed.pts[k + 2]);
      if (!seg.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(seg, 3));
      const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x5b6670 }));
      l.userData.ctxEdges = c.comp;
      clip(l);
      lines.add(l);
    }
    if (lines.children.length) this.ctxView.add(lines);
    this.ctxView.updateMatrixWorld(true);
    this.applyCtxLook();
  }

  /** How the assembly around a part edited in context is drawn: see-through, solid, or not at all (kept for the next time). */
  private ctxLook: CtxLook = readCtxLook();
  private ctxModeFn = () => this.applyCtxLook();

  setCtxLook(look: CtxLook) {
    this.ctxLook = look;
    try { localStorage.setItem("mc:ctxLook", look); } catch { /* view only */ }
    this.applyCtxLook();
    this.renderReturnBar();
  }

  /** Puts the context in step with its look and the view's display mode (shaded, edges, wireframe, hidden lines, x-ray). */
  private applyCtxLook() {
    const v = this.host.viewer, mode = v.mode, look = this.ctxLook;
    const hidden = look === "hidden";
    this.ctxView.visible = !hidden;
    const solid = look === "solid";
    const xray = mode === "xray";
    const op = xray ? (solid ? 0.22 : 0.12) : solid ? 1 : 0.3;
    // Hidden lines: solid context faces hide the lines behind them without being drawn; see-through ones are left out.
    const faces = !hidden && mode !== "wireframe" && !(mode === "hlr" && !solid);
    const edges = !hidden && mode !== "shaded";
    for (const o of this.ctxView.children) {
      const m = o as THREE.Mesh;
      if (!m.isMesh) continue;
      const mat = m.material as THREE.MeshLambertMaterial;
      m.visible = faces;
      mat.opacity = op;
      mat.transparent = op < 1;
      mat.depthWrite = op >= 1 || mode === "hlr";
      mat.colorWrite = mode !== "hlr";
      m.renderOrder = op < 1 ? 2 : 0;
      mat.needsUpdate = true;
    }
    this.ctxView.traverse(o => {
      const l = o as THREE.LineSegments;
      if (!l.isLineSegments) return;
      const mat = l.material as THREE.LineBasicMaterial;
      l.visible = edges;
      mat.opacity = xray ? 0.5 : solid ? 1 : 0.7;
      mat.transparent = mat.opacity < 1;
      mat.depthWrite = !mat.transparent;
      l.renderOrder = mat.transparent ? 2 : 0;
      mat.needsUpdate = true;
    });
    v.invalidate();
  }

  /** For tests: how the context is drawn now. */
  ctxState() {
    const mesh = this.ctxView.children.find(o => (o as THREE.Mesh).isMesh) as THREE.Mesh | undefined;
    let line: THREE.LineSegments | undefined;
    this.ctxView.traverse(o => { if (!line && (o as THREE.LineSegments).isLineSegments) line = o as THREE.LineSegments; });
    const fm = mesh?.material as THREE.MeshLambertMaterial | undefined, lm = line?.material as THREE.LineBasicMaterial | undefined;
    return {
      look: this.ctxLook, shown: this.ctxView.visible, pickable: this.ctxPickable,
      faces: mesh ? { visible: mesh.visible, opacity: fm!.opacity, colorWrite: fm!.colorWrite, depthWrite: fm!.depthWrite, clip: fm!.clippingPlanes?.length ?? 0 } : null,
      edges: line ? { visible: line.visible, opacity: lm!.opacity, clip: lm!.clippingPlanes?.length ?? 0 } : null,
    };
  }

  /** Whether the context can be picked at all (not while it is hidden). */
  private get ctxPickable() { return !!this.context && this.ctxLook !== "hidden" && this.ctxView.children.length > 0; }

  /** The first context face under the pointer that a section plane has not cut away. */
  private ctxHit(x: number, y: number): THREE.Intersection | null {
    if (!this.ctxPickable) return null;
    if (this.host.forced?.()) return this.ctxForced?.hit ?? null;
    return this.ctxHits(x, y)[0] ?? null;
  }

  /** Every context face along the ray under the pointer, front to back, but for what a section plane cuts away. */
  private ctxHits(x: number, y: number): THREE.Intersection[] {
    const v = this.host.viewer, r = v.renderer.domElement.getBoundingClientRect();
    const rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), v.camera);
    const hits = rc.intersectObjects(this.ctxView.children.filter(o => (o as THREE.Mesh).isMesh), false);
    return hits.filter(h => h.faceIndex != null && this.ctxKept(h.point));
  }

  /** The context face or edge chosen in Select other, while it is being picked. */
  private ctxForced: { hit?: THREE.Intersection; edge?: ModelEdge } | null = null;
  forceContext(p: OtherPick | null) { this.ctxForced = p ? this.ctxPicks.get(p) ?? null : null; }
  private ctxPicks = new WeakMap<OtherPick, { hit?: THREE.Intersection; edge?: ModelEdge }>();

  /** Faces and edges of the other components under the pointer while editing in context, for Select other. */
  contextUnder(x: number, y: number, px = 8): OtherPick[] {
    if (!this.ctxPickable) return [];
    const out: OtherPick[] = [], seen = new Set<unknown>(), v = this.host.viewer, look = v.camera.getWorldDirection(new THREE.Vector3());
    const deep = (q: THREE.Vector3) => q.clone().sub(v.camera.position).dot(look);
    if (SEL_FILTER.faces) for (const hit of this.ctxHits(x, y)) {
      const c = hit.object.userData.ctx as PartContext["comps"][number], f = c.faces.find(g => hit.faceIndex! >= g.triStart && hit.faceIndex! < g.triStart + g.triCount);
      if (!f?.name || seen.has(f)) continue;
      seen.add(f);
      const p: OtherPick = { kind: "face", label: f.plane ? t("Planar face") : t("Face"), owner: c.label, dist: deep(hit.point), shape: () => faceTris(hit.object as THREE.Mesh, f.triStart, f.triCount) };
      this.ctxPicks.set(p, { hit });
      out.push(p);
    }
    if (SEL_FILTER.edges) for (const edge of this.ctxEdgesAt(x, y, px)) {
      const P = edge.pts!, near = this.linePx(P, x, y);
      const p: OtherPick = { kind: "edge", label: edgeLabel(edge), owner: this.ctxEdgeRefs.get(edge)?.ctx?.label ?? "", dist: deep(new THREE.Vector3(...(near.at ?? edge.mid))), shape: () => edgePairs(P) };
      this.ctxPicks.set(p, { edge });
      out.push(p);
    }
    return out;
  }

  /** The feature that made a face, for Select other. */
  faceOwner(faceId: number): string {
    const f = this.store?.feature(this.last?.faceNames[faceId]?.split(":")[0] ?? "");
    return f ? featureLabel(f.name) : "";
  }
  /** A face the open command itself made (its preview): the command cannot take it, so Select other leaves it out. */
  ownPreview(faceId: number): boolean { const m = this.mode; return m.kind === "feature" && !!this.last?.faceNames[faceId]?.startsWith(`${m.draft.id}:`); }
  /** What a pick in the open command would change (null = no command open): the same before and after = the command did not take it. */
  pickState(): string | null { const m = this.mode; return m.kind === "feature" ? JSON.stringify([m.draft, m.focus ?? null]) : null; }

  /** Alt+click in a command (FR-SEL-004): the next face behind; at the same spot again the one picked before is let go first. */
  private altAt: { x: number; y: number; i: number; m: Mode; was: string } | null = null;
  private altPick(e: PointerEvent) {
    const m = this.mode, a = this.altAt, same = !!a && a.m === m && Math.hypot(a.x - e.clientX, a.y - e.clientY) <= 4;
    const n = this.host.othersUnder?.(e.clientX, e.clientY, "face") ?? 0;
    if (!n) return;
    const i = same ? (a.i + 1) % n : Math.min(1, n - 1);
    const was = same ? a.was : this.pickState() ?? "";
    if (same && m.kind === "feature") {
      const [d, f] = JSON.parse(was) as [Feature, Focus | null], cur = m.draft as unknown as Record<string, unknown>;
      for (const k of Object.keys(cur)) delete cur[k];
      Object.assign(cur, d);
      m.focus = f ?? undefined;
    }
    this.altAt = { x: e.clientX, y: e.clientY, i, m, was };
    this.host.pickBehind?.(e.clientX, e.clientY, i);
    if (n > 1) toast(t("Face {i} of {n} under the cursor (Alt+click for the next)", { i: i + 1, n }));
  }

  /** "Select other…" for a right-click menu, when more than one face or edge lies under the pointer. */
  private otherRow(e: MouseEvent, kinds?: OtherKinds): [string, () => void, string?][] {
    const x = e.clientX, y = e.clientY;
    return (this.host.othersUnder?.(x, y, kinds) ?? 0) > 1 ? [[t("Select other…"), () => this.host.selectOther!(x, y, kinds)]] : [];
  }

  /** A point of the context (world axes) on the kept side of every section plane. */
  private ctxKept(p: THREE.Vector3) { return this.host.viewer.clipPlanes.every(pl => pl.distanceToPoint(p) >= -1e-6); }

  /** A flat face of a context component under the pointer, as an external reference, and how far it is. */
  private ctxAt(x: number, y: number): { ref: PlaneRef | null; dist: number } | null {
    const hit = this.ctxHit(x, y);
    if (!hit || !this.context) return null;
    const c = hit.object.userData.ctx as PartContext["comps"][number];
    const face = c.faces.find(f => hit.faceIndex! >= f.triStart && hit.faceIndex! < f.triStart + f.triCount);
    if (!face?.plane || !face.name) return { ref: null, dist: hit.distance };
    const inv = tfInvert(this.context.tf);
    const ref = { ctx: { comp: c.comp, face: face.name, host: this.context.host, label: c.label, p: tfPoint(inv, face.plane.p), n: tfDir(inv, face.plane.n) } };
    return { ref, dist: hit.distance };
  }

  /** References of the context edges handed to the sketcher (FR-ASM-030), by the edge objects it gets. */
  private ctxEdgeRefs = new WeakMap<object, EdgeRef>();
  /** Silhouette edges of the shown part's round faces for one sketch normal (kept until the part or the normal changes). */
  private silCache: { data: PartData; n: string; list: { ed: ModelEdge; face: number }[] } | null = null;
  /** The On edge reference of each silhouette edge handed to the sketch editor. */
  private silRefs = new WeakMap<object, EdgeRef>();

  /** The silhouettes (outline lines and circles that are no model edge) of the shown part's round faces seen along n. */
  private silhouettesFor(n: V3) {
    const data = this.host.viewer.parts[0]?.data, key = n.map(x => x.toFixed(9)).join(",");
    if (!data) return [];
    if (this.silCache?.data === data && this.silCache.n === key) return this.silCache.list;
    const list: { ed: ModelEdge; face: number }[] = [];
    for (const f of data.faces) {
      const kind = f.surface ?? f.type;
      if (kind !== "cylinder" && kind !== "cone" && kind !== "sphere") continue;
      const tris = new Float32Array(f.triCount * 9);
      for (let t = 0; t < f.triCount; t++) for (let k = 0; k < 3; k++) {
        const v = data.index[(f.triStart + t) * 3 + k] * 3;
        tris.set([data.positions[v], data.positions[v + 1], data.positions[v + 2]], t * 9 + k * 3);
      }
      const edges = f.edges.map(i => data.edges[i]).filter(Boolean);
      for (const ed of silhouettes({ kind, axis: f.axis, center: f.center, radius: f.radius, tris, edges }, n)) list.push({ ed, face: f.id });
    }
    this.silCache = { data, n: key, list };
    return list;
  }

  /**
   * The silhouette edge within snap reach of a screen point and seen (not behind other material), nearest first,
   * with its On edge reference (the face's name, `sil`); `px` = its distance on screen.
   */
  private silhouetteAt(x: number, y: number, n: V3): { ed: ModelEdge; px: number } | null {
    const v = this.host.viewer, part = v.parts[0], names = this.last?.faceNames ?? [];
    if (!part) return null;
    const r = v.renderer.domElement.getBoundingClientRect();
    const scr = (p: V3) => { const q = v.toWorld(part, p).project(v.camera); return q.z > 1 ? null : [r.left + ((q.x + 1) / 2) * r.width, r.top + ((1 - q.y) / 2) * r.height]; };
    let best: { ed: ModelEdge; px: number; at: V3; face: number } | null = null;
    for (const { ed, face } of this.silhouettesFor(n)) {
      const P = ed.pts ?? [];
      for (let i = 3; i + 2 < P.length; i += 3) {
        const a: V3 = [P[i - 3], P[i - 2], P[i - 1]], b: V3 = [P[i], P[i + 1], P[i + 2]];
        const sa = scr(a), sb = scr(b);
        if (!sa || !sb) continue;
        const dx = sb[0] - sa[0], dy = sb[1] - sa[1], l2 = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((x - sa[0]) * dx + (y - sa[1]) * dy) / l2));
        const px = Math.hypot(sa[0] + dx * t - x, sa[1] + dy * t - y);
        if (px <= 12 && (!best || px < best.px)) best = { ed, px, face, at: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t] };
      }
    }
    if (!best || !names[best.face]) return null;
    const w = v.toWorld(part, best.at);
    if (this.host.visibleAt && !this.host.visibleAt([w.x, w.y, w.z])) return null;
    if (!this.silRefs.has(best.ed)) this.silRefs.set(best.ed, { faces: [names[best.face], names[best.face]], hint: best.ed.mid.slice() as V3, sil: true });
    return { ed: best.ed, px: best.px };
  }

  /**
   * Edges of context components near the pointer (within `px` screen pixels), nearest first, in this part's
   * coordinates; each carries its external reference for the sketcher (`edgeRef`). With `face`, every edge of
   * the context face under the pointer when none is near. With `centre` > 0, also circles and arcs whose centre is
   * within that many pixels (a hole's centre lies away from its rim).
   */
  private ctxEdgesAt(x: number, y: number, px = 8, face = false, centre = 0): ModelEdge[] {
    const ctx = this.context;
    if (!ctx || !this.ctxPickable || !ctx.comps.some(c => c.edges?.length)) return [];
    if (this.host.forced?.() && !(face && this.ctxForced?.hit)) return this.ctxForced?.edge ? [this.ctxForced.edge] : [];
    const v = this.host.viewer, r = v.renderer.domElement.getBoundingClientRect();
    const inv = tfInvert(ctx.tf), q = new THREE.Vector3();
    // A point a section plane cuts away is not on screen.
    const scr = (a: number, b: number, c: number): [number, number] | null => {
      q.set(...tfPoint(inv, [a, b, c]));
      if (!this.ctxKept(q)) return null;
      q.project(v.camera);
      return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height];
    };
    const segDist = (a: [number, number], b: [number, number]) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
      const t = l2 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)) : 0;
      return Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y);
    };
    const near: { c: PartContext["comps"][number]; ed: NonNullable<PartContext["comps"][number]["edges"]>[number]; d: number }[] = [];
    for (const c of ctx.comps) for (const ed of c.edges ?? []) {
      let best = Infinity, prev: [number, number] | null = null;
      for (let k = 0; k < ed.pts.length; k += 3) {
        const s2 = scr(ed.pts[k], ed.pts[k + 1], ed.pts[k + 2]);
        if (prev && s2) best = Math.min(best, segDist(prev, s2));
        prev = s2;
      }
      if (centre && ed.center && SNAP_FILTERS.center && !(best <= px)) {
        const s2 = scr(...ed.center), d = s2 ? Math.hypot(s2[0] - x, s2[1] - y) : Infinity;
        if (d <= centre) { near.push({ c, ed, d }); continue; }
      }
      if (best <= px) near.push({ c, ed, d: best });
    }
    near.sort((a, b) => a.d - b.d);
    let list = near.map(n => ({ c: n.c, ed: n.ed }));
    if (!list.length && face) {
      // Every edge of the context face under the pointer.
      const hit = this.ctxHit(x, y);
      const c = hit?.object.userData.ctx as PartContext["comps"][number] | undefined;
      const f = c && c.faces.find(g => hit!.faceIndex! >= g.triStart && hit!.faceIndex! < g.triStart + g.triCount);
      if (c && f?.name) list = (c.edges ?? []).filter(ed => ed.faces.includes(f.name)).map(ed => ({ c, ed }));
    }
    // An edge this part hides counts as farther than one that is seen, so what is on screen wins.
    return list.map(({ c, ed }, i) => {
      const me = this.ctxEdge(c, ed);
      me.away = i < 24 && this.ctxSeen(me, x, y) ? 2 : 6;
      const at = me.away === 2 ? this.linePx(me.pts!, x, y).at : null;
      const behind = at && (!this.host.visibleAt || this.host.visibleAt(at)) ? this.coverPx(me, x, y) : 0;
      if (behind !== null) me.behind = behind;
      return me;
    });
  }

  /**
   * Whether another component stands in front of an edge at its point nearest the pointer: null = no, 0 = a solid one
   * hides it, else a see-through one does and Select takes the edge only within that many pixels, since the face in
   * front is what a click there means.
   */
  private coverPx(ed: { pts?: ArrayLike<number> }, x: number, y: number): number | null {
    const v = this.host.viewer;
    if (!ed.pts || !this.ctxPickable || v.mode === "wireframe" || v.mode === "xray") return null;
    const at = this.linePx(ed.pts, x, y).at;
    if (!at) return null;
    const w = new THREE.Vector3(...at), q = w.clone().project(v.camera), rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2(q.x, q.y), v.camera);
    const far = w.clone().sub(rc.ray.origin).dot(rc.ray.direction), gap = 1e-3 * v.modelSize;
    const front = rc.intersectObjects(this.ctxView.children.filter(o => (o as THREE.Mesh).isMesh), false).some(h => h.distance < far - gap && this.ctxKept(h.point));
    return !front ? null : this.ctxLook === "solid" ? 0 : 3;
  }

  /** Whether this part leaves another component's edge in sight at its point nearest the pointer (or at its centre). */
  private ctxSeen(ed: ModelEdge, x: number, y: number): boolean {
    if (!this.host.visibleAt || !ed.pts) return true;
    const near = this.linePx(ed.pts, x, y);
    // A hole half behind this part counts as seen when its centre is.
    return !near.at || this.host.visibleAt(near.at) || (!!ed.center && this.host.visibleAt(ed.center));
  }

  /** How far the pointer is on screen from a polyline of this part's coordinates, and the polyline's point there. */
  private linePx(P: ArrayLike<number>, x: number, y: number): { px: number; at: V3 | null } {
    const v = this.host.viewer, r = v.renderer.domElement.getBoundingClientRect(), q = new THREE.Vector3();
    let px = Infinity, at: V3 | null = null, prev: [number, number] | null = null;
    for (let k = 0; k + 2 < P.length; k += 3) {
      q.set(P[k], P[k + 1], P[k + 2]).project(v.camera);
      const s: [number, number] = [r.left + ((q.x + 1) / 2) * r.width, r.top + ((1 - q.y) / 2) * r.height];
      if (prev) {
        const dx = s[0] - prev[0], dy = s[1] - prev[1], l2 = dx * dx + dy * dy, u = l2 ? Math.max(0, Math.min(1, ((x - prev[0]) * dx + (y - prev[1]) * dy) / l2)) : 0;
        const d = Math.hypot(prev[0] + dx * u - x, prev[1] + dy * u - y);
        if (d < px) { px = d; at = [0, 1, 2].map(j => P[k - 3 + j] + (P[k + j] - P[k - 3 + j]) * u) as V3; }
      }
      prev = s;
    }
    return { px, at };
  }

  /** The vertex, midpoint or hole centre of another component within `px` screen pixels, in this part's coordinates (status bar snap boxes apply). */
  private ctxPointAt(x: number, y: number, px = 9): V3 | null {
    const v = this.host.viewer, r = v.renderer.domElement.getBoundingClientRect();
    let best: V3 | null = null, bd = px;
    for (const ed of this.ctxEdgesAt(x, y, px, false, px)) {
      const pts = [...(SNAP_FILTERS.vertex && !ed.closed ? [ed.start, ed.end] : []), ...(SNAP_FILTERS.midpoint && !ed.closed ? [ed.mid] : []), ...(SNAP_FILTERS.center && ed.center ? [ed.center] : [])];
      for (const p of pts) {
        const q = new THREE.Vector3(...p).project(v.camera);
        const d = Math.hypot(r.left + ((q.x + 1) / 2) * r.width - x, r.top + ((1 - q.y) / 2) * r.height - y);
        if (d < bd) { bd = d; best = p.slice() as V3; }
      }
    }
    return best;
  }

  /** A context component's edge in this part's coordinates, with its external reference kept for `edgeRef`. */
  private ctxEdge(c: PartContext["comps"][number], ed: NonNullable<PartContext["comps"][number]["edges"]>[number]): ModelEdge {
    const ctx = this.context!, inv = tfInvert(ctx.tf);
    const geo = moveEdgeGeo(ed, p => tfPoint(inv, p), d => tfDir(inv, d));
    const pts: number[] = [];
    for (let k = 0; k + 2 < ed.pts.length; k += 3) pts.push(...tfPoint(inv, [ed.pts[k], ed.pts[k + 1], ed.pts[k + 2]]));
    const me: ModelEdge = { ...geo, pts };
    this.ctxEdgeRefs.set(me, { faces: [ed.faces[0], ed.faces[1]], hint: ed.hint.slice() as V3, ctx: { comp: c.comp, host: ctx.host, label: c.label, geo } });
    return me;
  }

  /**
   * Convert Entities (FR-SK-035): what a click picks, as other CAD apps do. An edge only when the pointer is
   * within a few pixels of it (this part's, a silhouette, another component's or a curve of an earlier shown
   * sketch, nearest first); with `chain`, the loop of edges round the face that edge bounds which faces the
   * sketch most; else the face under the pointer with all its loops (outer first).
   */
  private convertPickAt(x: number, y: number, chain: boolean, n: V3, before: number): ConvItem | null {
    // An edge chosen in Select other is taken whatever lies nearer the pointer.
    const forced = !!this.host.forced?.(), EDGE_PX = forced ? 12 : 6;
    const v = this.host.viewer, part = v.parts[0], data = part?.data, r = v.renderer.domElement.getBoundingClientRect();
    const toScr = (w: THREE.Vector3) => { const q = w.project(v.camera); return q.z > 1 ? null : [r.left + ((q.x + 1) / 2) * r.width, r.top + ((1 - q.y) / 2) * r.height] as [number, number]; };
    const polyPx = (P: ArrayLike<number>, world: (a: number, b: number, c: number) => THREE.Vector3) => {
      let best = Infinity, prev: [number, number] | null = null;
      for (let k = 0; k + 2 < P.length; k += 3) {
        const s2 = toScr(world(P[k], P[k + 1], P[k + 2]));
        if (s2 && prev) {
          const dx = s2[0] - prev[0], dy = s2[1] - prev[1], l2 = dx * dx + dy * dy;
          const u = l2 ? Math.max(0, Math.min(1, ((x - prev[0]) * dx + (y - prev[1]) * dy) / l2)) : 0;
          best = Math.min(best, Math.hypot(prev[0] + dx * u - x, prev[1] + dy * u - y));
        }
        prev = s2;
      }
      return best;
    };
    const ownW = (a: number, b: number, c: number) => (part ? v.toWorld(part, [a, b, c]) : new THREE.Vector3(a, b, c));
    const plainW = (a: number, b: number, c: number) => new THREE.Vector3(a, b, c);
    const r5 = (p: V3) => p.map(q => Math.round(q * 1e4)).join(",");
    type Cand = { d: number; item: () => ConvItem | null };
    const cands: Cand[] = [];
    // A curve of an earlier sketch shown in the view.
    const doc = this.doc;
    for (const g of doc.features.slice(0, before)) {
      if (forced || g.type !== "sketch" || g.suppressed || !this.sketchShown(g)) continue;
      const fr = this.frameOf(g);
      for (const e of g.ents) {
        if (e.t === "point" || e.t === "text" || e.id.includes("~")) continue;
        const ed = sketchEntEdge(g, e.id, fr);
        if (!ed?.pts) continue;
        const d = polyPx(ed.pts, plainW);
        if (d <= EDGE_PX) cands.push({ d, item: () => ({ key: `k:${g.id}:${e.id}`, kind: "sketch", label: t("Curve of {sketch}", { sketch: g.name }), loops: [[{ ed, ref: { faces: ["", ""], sk: { sketch: g.id, ent: e.id } } }]] }) });
      }
    }
    // The outline of a round face seen side-on.
    const sil = forced ? null : this.silhouetteAt(x, y, n);
    if (sil && sil.px <= EDGE_PX) cands.push({ d: sil.px, item: () => ({ key: `s:${r5(sil.ed.mid)}`, kind: "edge", label: t("Silhouette edge"), loops: [[{ ed: sil.ed, ref: this.silRefs.get(sil.ed) ?? null }]] }) });
    // This part's own edge right under the pointer.
    const hit = this.host.edgeAt(x, y);
    const own = hit?.edge ?? this.host.edgeNear?.(x, y)?.edge;
    if (own && data) {
      const d = polyPx(own.pts, ownW);
      if (d <= (forced ? EDGE_PX : this.coverPx(own, x, y) ?? EDGE_PX)) cands.push({ d, item: () => {
        if (chain) {
          const loop = this.ownChain(own, n);
          if (loop.length > 1) return { key: `c:${loop.map(e => e.id).sort((a, b) => a - b).join(",")}`, kind: "chain", label: t("Chain of {n} edges", { n: loop.length }), loops: [loop.map(ed => ({ ed, ref: this.refOfEdge(ed) }))] };
        }
        return { key: `e:${own.id}`, kind: "edge", label: t("Edge"), loops: [[{ ed: own, ref: this.refOfEdge(own) }]] };
      } });
    }
    // Another component's edge (edit in context).
    const ctx = this.context;
    if (ctx) {
      const cx = this.ctxEdgesAt(x, y, EDGE_PX).find(q => forced || q.behind === undefined || (!!q.pts && polyPx(q.pts, plainW) < q.behind));
      const ref = cx ? this.ctxEdgeRefs.get(cx) : undefined;
      if (cx && ref?.ctx) {
        const c = ctx.comps.find(q => q.comp === ref.ctx!.comp);
        const src = c?.edges?.find(q => q.faces[0] === ref.faces[0] && q.faces[1] === ref.faces[1] && q.hint.every((h, k) => Math.abs(h - ref.hint![k]) < 1e-9));
        const d = cx.pts ? polyPx(cx.pts, plainW) : 0;
        cands.push({ d, item: () => {
          if (chain && c && src) {
            const loop = this.ctxChain(c, src, n);
            if (loop.length > 1) return { key: `xc:${c.comp}:${loop.map(q => r5(q.hint)).sort().join(";")}`, kind: "chain", label: t("Chain of {n} edges", { n: loop.length }), loops: [loop.map(q => { const ed = this.ctxEdge(c, q); return { ed, ref: this.ctxEdgeRefs.get(ed) ?? null }; })] };
          }
          return { key: `x:${ref.ctx!.comp}:${ref.faces.join("|")}:${r5(ref.hint!)}`, kind: "edge", label: t("Edge of {comp}", { comp: ref.ctx!.label ?? ref.ctx!.comp }), loops: [[{ ed: cx, ref }]] };
        } });
      }
    }
    cands.sort((a, b) => a.d - b.d);
    for (const c of cands) { const it = c.item(); if (it) return it; }
    // A face: this part's, or another component's when that one is nearer the eye.
    const fh = this.host.faceAt(x, y);
    const cf = ctx ? this.ctxFaceAt(x, y) : null;
    const eye = v.camera.position;
    const ownDist = fh ? new THREE.Vector3(...fh.point).distanceTo(eye) : Infinity;
    if (cf && cf.dist < ownDist) {
      const list = (cf.c.edges ?? []).filter(q => q.faces.includes(cf.name));
      if (!list.length) return null;
      const loops = edgeLoops(list.map(q => this.ctxEdge(cf.c, q)));
      return { key: `xf:${cf.c.comp}:${cf.name}`, kind: "face", label: t("Face of {comp}", { comp: cf.c.label }), loops: loops.map(l => l.map(ed => ({ ed, ref: this.ctxEdgeRefs.get(ed) ?? null }))) };
    }
    if (fh && data) {
      const list = data.edges.filter(q => q.faces.includes(fh.faceId));
      if (!list.length) return null;
      return { key: `f:${fh.faceId}`, kind: "face", label: t("Face"), loops: edgeLoops(list).map(l => l.map(ed => ({ ed, ref: this.refOfEdge(ed) }))) };
    }
    return null;
  }

  /** The face of a context component under the pointer and how far it is from the eye. */
  private ctxFaceAt(x: number, y: number): { c: PartContext["comps"][number]; name: string; dist: number } | null {
    const hit = this.ctxHit(x, y);
    const c = hit?.object.userData.ctx as PartContext["comps"][number] | undefined;
    const f = c && c.faces.find(g => hit!.faceIndex! >= g.triStart && hit!.faceIndex! < g.triStart + g.triCount);
    return c && f?.name ? { c, name: f.name, dist: hit!.point.distanceTo(this.host.viewer.camera.position) } : null;
  }

  /** Select chain on this part: the loop holding `ed` on whichever of its two faces faces the sketch most. */
  private ownChain(ed: EdgeInfo, n: V3): EdgeInfo[] {
    const data = this.host.viewer.parts[0]?.data;
    if (!data) return [ed];
    const facing = (fid: number) => { const f = data.faces[fid]; return f?.type === "plane" && f.normal ? Math.abs(f.normal[0] * n[0] + f.normal[1] * n[1] + f.normal[2] * n[2]) : 0; };
    const fid = facing(ed.faces[1]) > facing(ed.faces[0]) ? ed.faces[1] : ed.faces[0];
    return loopOf(data.edges.filter(q => q.faces.includes(fid)), ed) ?? [ed];
  }

  /** Select chain on another component, the same way (its faces' planes are in world axes; `n` is in this part's). */
  private ctxChain(c: PartContext["comps"][number], ed: NonNullable<PartContext["comps"][number]["edges"]>[number], n: V3) {
    const nw = tfDir(this.context!.tf, n);
    const facing = (name: string) => { const p = c.faces.find(f => f.name === name)?.plane; return p ? Math.abs(p.n[0] * nw[0] + p.n[1] * nw[1] + p.n[2] * nw[2]) : 0; };
    const name = facing(ed.faces[1]) > facing(ed.faces[0]) ? ed.faces[1] : ed.faces[0];
    return loopOf((c.edges ?? []).filter(q => q.faces.includes(name)), ed) ?? [ed];
  }

  /** Shows the assembly the part was opened from; the part stays open in its tab. */
  returnToAssembly() { if (this.store) this.returnTo?.back(); }

  /** Closes a sketch or command that is open, as leaving the tab does (an open sketch is kept). */
  settle() {
    if (!this.store) return;
    if (this.mode.kind === "sketch") this.ok();
    else if (this.mode.kind !== "none") this.exitMode(false);
  }

  private renderReturnBar() {
    let bar = document.getElementById("mc-ret");
    if (!this.store || !this.returnTo) { bar?.remove(); return; }
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "mc-ret";
      bar.className = "mc-ro";
      bar.setAttribute("role", "status");
      document.getElementById("tab-features")!.prepend(bar);
    }
    const names: Record<CtxLook, string> = { see: "See-through", solid: "Solid", hidden: "Off" };
    // The look of the assembly around the part (the view's display mode alone draws it shaded, wire or hidden lines).
    const look = this.context ? `<fieldset class="mc-ctxlook"><legend>${esc(t("Assembly"))}</legend>${CTX_LOOKS.map(k => `<label><input type="radio" name="mc-ctxlook" value="${k}"${this.ctxLook === k ? " checked" : ""}>${esc(t(names[k]))}</label>`).join("")}</fieldset>` : "";
    bar.innerHTML = `<span>${esc(this.context ? t("Editing a part in the context of {asm}", { asm: this.returnTo.label }) : t("Editing a part of {asm}", { asm: this.returnTo.label }))}</span><button class="btn small primary" data-a="ret">${esc(t("Return to assembly"))}</button>${look}`;
    bar.querySelector("[data-a=ret]")!.addEventListener("click", () => this.returnToAssembly());
    for (const r of bar.querySelectorAll<HTMLInputElement>("input[name=mc-ctxlook]")) r.addEventListener("change", () => {
      if (!r.checked) return;
      this.setCtxLook(r.value as CtxLook);
      document.querySelector<HTMLInputElement>(`#mc-ret input[name=mc-ctxlook][value=${r.value}]`)?.focus();
    });
  }

  /** Marks the open part saved (the vault wrote it). */
  markSaved() { if (!this.store) return; this.store.markSaved(); journalDrop(this.doc.id); }
  private selected: string | null = null;
  /** Extrude/Cut/Revolve waiting on the sketch being drawn for it. */
  private afterSketch: "extrude" | "cut" | "revolve" | null = null;
  private journalTimer = 0;
  /** The variables as the last change left them: a change of one of them starts "vars" event macros (FR-SC-143). */
  private varsSeen: GlobalVar[] = [];
  private shownOnce = false;
  private decor = new THREE.Group();
  /** Hover link (FR-UI-061): the feature whose faces are lit because the pointer is on its tree row or on one of its faces. */
  private hoverGroup = new THREE.Group();
  /** The sketch region under the pointer while Selected Contours has focus, and its index (-1 none, -2 = redraw). */
  private ctHoverGroup = new THREE.Group();
  private ctHover = -1;
  private hoverId: string | null = null;
  private hoverFrom: "tree" | "view" | null = null;
  private hoverRaf = 0;
  private planeMeshes: THREE.Mesh[] = [];
  private lineMats: LineMaterial[] = [];
  private down: { x: number; y: number } | null = null;
  private busyCount = 0;
  /** The last whole model shown, and whether the view now shows a rolled-back one (a sketch being edited): while the
   *  rebuild after it runs, the old model stays on screen greyed (exam #16). */
  private fullData: PartData | null = null;
  /** The display mesh the opened file kept, until the first rebuild of this document replaces it (`preview.bin`). */
  private filePreview: Uint8Array | null = null;
  /** The file's display mesh is on screen and no rebuild has replaced it yet. */
  previewShown = false;
  private shownRolled = false;
  private rebuildGen = 0;
  /** The feature draft the last finished rebuild showed (JSON), so ✓ knows the panel's error is current. */
  private shownDraft = "";
  /** What the body before a command was built from, while only that is shown (Preview off or outlines). */
  private shownBase = "";
  /** The draft ✓ is having built before it goes in, when the preview does not build it. */
  private buildNow = "";

  /** Whether the kernel builds the open draft now though the preview leaves it out: ✓ was pressed on it. */
  private draftBuilding(m: Extract<Mode, { kind: "feature" }>) { return !!this.buildNow && this.buildNow === JSON.stringify(m.draft); }

  /**
   * What the open command shows before ✓ (Preview in its panel, Settings ▸ Modelling): "full" = the built result, "quick"
   * = the body before it with the copies outlined (patterns and mirrors only), "off" = the body before it.
   */
  private previewHow(m: Extract<Mode, { kind: "feature" }>): "full" | "quick" | "off" {
    const f = m.draft, p = getPref("livePreview");
    if (!PREVIEW_TYPES.has(f.type) || p === "full") return "full";
    if (p === "off") return "off";
    return (p === "quick" || m.slow) && this.quickPlaces(f) ? "quick" : "full";
  }

  /** Where the open pattern or mirror puts its copies, when the page can tell and the view shows what it copies. */
  private quickPlaces(f: Feature, all = false) {
    if (f.type !== "mirror" && f.type !== "lpattern" && f.type !== "cpattern") return null;
    const geo = { line: (r: LineRef | undefined) => this.lineGeo(r), plane: (r: PlaneRef | undefined) => { const g = r ? this.planeItemGeo({ plane: r, how: "coincident" }) : null; return g?.k === "plane" ? { o: g.p, n: g.n } : null; } };
    const at = copyPlaces(all && f.type !== "mirror" ? { ...f, skip: [] } : f, geo);
    return at && this.seedFaces(f).length ? at : null;
  }

  /** The shown faces of what a pattern or mirror copies. */
  private seedFaces(f: CopyFeature): number[] {
    const names = this.last?.faceNames ?? [], all = names.map((_n, i) => i), mine = `${f.id}:`;
    const keep = (test: (n: string, i: number) => boolean) => all.filter(i => !!names[i] && !names[i].startsWith(mine) && test(names[i], i));
    if (f.copy === "faces") { const s = new Set((f.faces ?? []).map(x => x.name)); return keep(n => s.has(n)); }
    if (f.copy === "bodies") {
      const bodies = this.last?.bodies ?? [], refs = new Set((f.bodies ?? []).map(x => x.name));
      const keys = bodies.filter(b => { const on = bodyFaces(bodies, [b.key]); return names.some((n, i) => on(i) && refs.has(n)); }).map(b => b.key), on = bodyFaces(bodies, keys);
      return keep((_n, i) => on(i));
    }
    if (f.type === "mirror" && !f.features.length) return keep(() => true);
    // A pattern copied by this one brings along what it copied.
    const ids = new Set<string>(), add = (id: string) => { if (ids.has(id)) return; ids.add(id); const g = this.store?.feature(id); if (g && isCopy(g) && (g.copy ?? "features") === "features") g.features.forEach(add); };
    f.features.forEach(add);
    return keep(n => ids.has(n.split(":")[0]));
  }

  /** The copies of the open pattern or mirror as see-through outlines of what they copy, at once and without the kernel. */
  private drawQuickCopies() {
    const m = this.mode, part = this.host.viewer.parts[0];
    if (m.kind !== "feature" || !isCopy(m.draft) || !part || this.previewHow(m) !== "quick" || this.draftBuilding(m)) return;
    const f = m.draft, places = this.quickPlaces(f);
    if (!places?.length) return;
    const faces = new Set(this.seedFaces(f)), data = part.data, pos: number[] = [];
    for (const i of faces) { const fc = data.faces[i]; if (fc) for (let k = fc.triStart * 3; k < (fc.triStart + fc.triCount) * 3; k++) { const v = data.index[k] * 3; pos.push(data.positions[v], data.positions[v + 1], data.positions[v + 2]); } }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    const mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0xffd43b, transparent: true, opacity: 0.35, depthWrite: false, depthTest: false, side: THREE.DoubleSide }), places.length);
    const M = new THREE.Matrix4(), lines: number[] = [], P = new THREE.Vector3();
    const segs: number[] = [];
    for (const e of data.edges) if (faces.has(e.faces[0]) || faces.has(e.faces[1])) for (let k = 0; k + 5 < e.pts.length; k += 3) segs.push(...e.pts.slice(k, k + 6));
    places.forEach((q, i) => {
      M.set(q.m[0], q.m[1], q.m[2], q.m[3], q.m[4], q.m[5], q.m[6], q.m[7], q.m[8], q.m[9], q.m[10], q.m[11], 0, 0, 0, 1);
      mesh.setMatrixAt(i, M);
      // Past a few hundred thousand points the edges cost more than they show.
      if (segs.length * places.length < 6e5) for (let k = 0; k < segs.length; k += 3) { P.set(segs[k], segs[k + 1], segs[k + 2]).applyMatrix4(M); lines.push(P.x, P.y, P.z); }
    });
    mesh.frustumCulled = false;
    mesh.renderOrder = 2350;
    mesh.raycast = () => {};
    mesh.userData.quickCopies = places.length;
    this.decor.add(mesh);
    if (lines.length) {
      const eg = new THREE.BufferGeometry();
      eg.setAttribute("position", new THREE.Float32BufferAttribute(lines, 3));
      const l = new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: 0xe8a800, transparent: true, opacity: 0.9, depthTest: false }));
      l.renderOrder = 2351;
      l.frustumCulled = false;
      l.raycast = () => {};
      this.decor.add(l);
    }
  }

  /** The instance dots and direction arrows of outlined copies, which the kernel otherwise sends with the result. */
  private quickSpots() {
    const m = this.mode;
    if (m.kind !== "feature" || !this.last || !isCopy(m.draft) || m.draft.type === "mirror" || this.previewHow(m) !== "quick" || this.draftBuilding(m)) return;
    const f = m.draft, places = this.quickPlaces(f, true), data = this.host.viewer.parts[0]?.data;
    if (!places || !data) return;
    const b = new THREE.Box3(), P = new THREE.Vector3();
    for (const i of this.seedFaces(f)) for (const k of data.faces[i]?.edges ?? []) { const p = data.edges[k]?.pts ?? []; for (let j = 0; j + 2 < p.length; j += 3) b.expandByPoint(P.set(p[j], p[j + 1], p[j + 2])); }
    if (b.isEmpty()) return;
    const c = b.getCenter(new THREE.Vector3()), at = (q: number[]): V3 => [0, 1, 2].map(i => q[4 * i] * c.x + q[4 * i + 1] * c.y + q[4 * i + 2] * c.z + q[4 * i + 3]) as V3;
    const spots = places.map(q => ({ key: q.key, p: at(q.m) })) as { key: string; p: V3; d?: V3 }[];
    if (f.type === "lpattern") for (const [key, ref, flip] of [["@1", f.dir, f.flip], ["@2", f.dir2, f.flip2]] as const) { const l = this.lineGeo(ref); if (l) spots.push({ key, p: [c.x, c.y, c.z], d: l.d.map(x => (flip ? -x : x)) as V3 }); }
    this.last.spots = { ...this.last.spots, [f.id]: spots };
  }

  /** The Preview row of a command panel, with what it means now. */
  private previewField(m: Extract<Mode, { kind: "feature" }>): string {
    const f = m.draft;
    if (!PREVIEW_TYPES.has(f.type)) return "";
    const p = getPref("livePreview"), copies = f.type === "mirror" || f.type === "lpattern" || f.type === "cpattern";
    const opts: [string, string][] = copies ? [["auto", t("Automatic")], ["full", t("Full")], ["quick", t("Outlines")], ["off", t("Off")]] : [["auto", t("On")], ["off", t("Off")]];
    const how = this.previewHow(m), cur = copies || p === "off" ? p : "auto";
    const help = how === "off" ? t("The result shows after ✓.") : how === "quick" ? (p === "auto" && m.slow ? t("Building the copies takes {n} s, so they are outlined; ✓ builds them.", { n: trimNum(m.slow / 1000, 1) }) : t("The copies are outlined; ✓ builds them.")) : "";
    return `<label class="pm-field"><span>${esc(t("Preview"))}</span><select data-k="livePreview"${help ? ' aria-describedby="mc-pvhelp"' : ""}>${opts.map(([v, l]) => `<option value="${v}"${v === cur ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`
      + (help ? `<p class="pm-help muted" id="mc-pvhelp" data-v="preview">${esc(help)}</p>` : "");
  }
  private staleTimer = 0;
  private rebuildMs = 0;
  /** Undo mark taken when a sketch was opened: leaving it merges its steps (FR-UND-003). */
  private sketchMark = 0;
  /** The depth arrow of an extrude (FR-FT-017): its mesh, and the drag in progress. */
  /** Drag handle: the extrude depth arrow, or the revolve angle handle (`ang` set: centre on the axis, unit axis, radius vector at 0°). */
  /** `key`: the feature's number it drags; `label`: its value button. Several may show (gusset legs); `arrow` is the one in use. */
  private arrow: DragArrow | null = null;
  private arrows: DragArrow[] = [];
  /** Push/pull (gap list M1): the flat face picked with Smart measure, which shows a drag arrow; and while dragging, where the arrow starts. */
  private pushFace: number | null = null;
  private pushAt: { base: THREE.Vector3; dir: THREE.Vector3 } | null = null;
  private arrowDrag: { start: number; depth: number; moved: boolean; raw?: number; key?: string } | null = null;

  constructor(private host: ModelHost, occtBase: string) {
    this.kernel = new ModelKernel(occtBase);
    document.getElementById("ft-search")?.addEventListener("input", () => this.renderTree());
    this.kernel.onProgress = p => this.showProgress(p.i, p.of, p.name);
    this.kernel.onCrash = msg => toast(KERNEL_MEMORY.test(msg) ? t("The geometry kernel ran out of memory and was restarted. Undo the last change or suppress the features after it.")
      : kernelOffline(msg) ? t(KERNEL_OFFLINE_TEXT) : t("The geometry kernel stopped; it was restarted."), "warn");
    // A result shown from the disk cache that the kernel's own build did not match (it never should): build again.
    this.kernel.onStale = () => void this.rebuild();
    host.viewer.scene.add(this.decor);
    // Hide/Show item types from the heads-up bar (gap list M4): redraw the planes, axes, sketches… at once.
    onViewItems(() => {
      const on = viewItemShown("planes");
      if (on !== this.planesWere) { this.planesWere = on; this.planesAsked = on; if (this.store) this.renderTree(); }
      if (this.store) this.drawDecor();
    });
    // Pinned macros show on the quick bar (FR-SC-065): the Macros window says when the list changes.
    window.addEventListener("mc-macros", () => this.renderQuick());
    // Shown sketches and curves count in Zoom to fit and the view's clip range, so a big frame sketch
    // with no body yet fits the view and does not vanish when panned (weldments exam #1).
    host.viewer.extraBounds = () => {
      if (!this.store) return null;
      const m = this.mode, box = this.shownBox.clone();
      const sk = m.kind === "sketch" ? m.editor.sketchBox() : null;
      if (sk && !sk.isEmpty()) box.union(sk);
      return box.isEmpty() ? null : box;
    };
    // The wheel over a handle or callout (they sit over the canvas) still zooms the view (weldments exam #8).
    document.getElementById("mc-layer")?.addEventListener("wheel", e => {
      if (!(e.target as HTMLElement).closest?.(".mc-handle")) return;
      e.preventDefault();
      host.viewer.renderer.domElement.dispatchEvent(new WheelEvent("wheel", e));
    }, { passive: false });
    host.viewer.scene.add(this.hoverGroup, this.ctHoverGroup);
    this.ghostGroup.visible = false;
    host.viewer.scene.add(this.ghostGroup);
    this.bindHover();
    // Preferences (FR-UI-080): an open sketch takes the new sketch settings; quality and verification rebuild.
    onPrefs((p, changed) => {
      const m = this.mode;
      if (m.kind === "sketch") {
        const ed = m.editor;
        sketchPrefs(ed, p);
        const pm = document.getElementById("mc-pm");
        const box = (a: string, v: boolean) => { const i = pm?.querySelector<HTMLInputElement>(`[data-a=${a}]`); if (i) i.checked = v; };
        box("slotdims", ed.slotDims); box("adddims", ed.addDims);
        ed.render();
        this.renderQuick();
      }
      if (this.store && (changed.includes("quality") || changed.includes("verify"))) void this.rebuild();
    });
    onCmTab(() => { if (this.store && !this.inBar) { this.renderBar(); } });
    matchMedia("(max-width: 767px)").addEventListener("change", () => this.syncFlyTree());
    host.viewer.beforeRender.push(() => {
      for (const m of this.lineMats) m.resolution.set(host.viewer.size.x, host.viewer.size.y);
      this.sizeArrow();
      this.placeCallouts();
    });
    this.bindDom();
    onLangChange(() => {
      if (this.active) { this.renderBar(); this.renderTree(); this.renderPanel(); this.renderStatus(); }
      if (this.mode.kind === "sketch") { this.mode.editor.render(); this.mode.editor.statusHint(); }
      this.renderRecovery();
    });
    this.renderRecovery();
  }

  get active() { return !!this.store; }
  /** A command is taking clicks in the view (Smart measure leaves them alone). */
  get picking() { return (this.mode.kind !== "none" && !this.measuring) || !!this.arrowDrag || (this.mode.kind === "none" && !!this.simHook?.active()); }
  /** What the structural analysis UI needs from the open part. */
  simAccess() {
    return {
      doc: () => this.store?.doc ?? null,
      change: (label: string, fn: (d: PartDoc) => void) => { this.store?.change(label, fn); },
      /** New analysis results: there is something to save, though the document did not change. */
      markUnsaved: () => { if (!this.store || this.vault?.readOnly) return; this.store.markUnsavedQuiet(); this.host.setDoc(this.docLabel()); },
      faceNames: () => this.last?.faceNames ?? [],
      simGeo: (lin: number, ang: number) => this.kernel.simGeo(lin, ang),
      bodies: () => (this.last?.bodies ?? []).map(b => ({ key: b.key, name: this.bodyName(b.key) })),
      idle: () => this.mode.kind === "none",
      redraw: () => { if (this.store) this.drawDecor(); },
      /** Faces picked before a study command (Smart measure, Ctrl+click), as the command takes them (pre-selection). */
      picked: () => { const f = this.mode.kind === "none" ? this.pickedFace() : null; return [...new Set([...(f != null ? [f] : []), ...(this.multi?.faces ?? [])])]; },
      /** Lets go of that selection: the measurement label and the context bar must not sit on a face the command picks. */
      clearPick: () => { this.multi = null; this.ctxPick = null; this.pushFace = null; this.hideShortcutBar(); this.hideCrumbs(); this.host.clearMeasure?.(); if (this.store) this.drawDecor(); },
    };
  }
  /**
   * Measure inside a command (gap list M8): while on, clicks in the view go to Smart measure, not to the open
   * feature's boxes. The 📏 button in the panel head (or M) turns it on and off; Esc or closing the panel ends it.
   */
  measuring = false;
  setMeasuring(on: boolean) {
    on &&= this.mode.kind === "feature";
    if (this.measuring === on) return;
    this.measuring = on;
    if (!on) this.host.clearMeasure?.();
    this.renderPanel();
    this.renderStatus();
  }
  get editingSketch() { return this.mode.kind === "sketch"; }
  /** A sketch, feature or plane pick is open (the bodies shown are rolled back to it). */
  get editing() { return this.mode.kind !== "none"; }
  private get doc() { return this.store!.doc; }
  /** The open part and its file name (null when no part is open). */
  openPart() { return this.store ? { doc: this.store.doc, fileName: this.fileName } : null; }

  /** Why a macro cannot change the open part now (FR-SC-044), or null. */
  macroBlocked(): string | null {
    return this.store && this.mode.kind !== "none" ? "Close the open command or sketch first" : null;
  }

  /** Faces and edges picked in the view, by name, for `mc.selection()` (FR-SC-064). */
  macroSelection(): { faces: string[]; edges: [string, string][] } {
    const names = this.last?.faceNames ?? [];
    if (!this.store || this.mode.kind !== "none") return { faces: [], edges: [] };
    const f = this.pickedFace(), se = this.host.selectedEdge?.() ?? null;
    const faces = [...new Set([...(f != null ? [f] : []), ...(this.multi?.faces ?? [])])].map(i => names[i]).filter((n): n is string => !!n);
    const edges: [string, string][] = [];
    for (const ed of [...(se ? [se] : []), ...(this.multi?.edges ?? [])]) {
      const r = this.refOfEdge(ed);
      if (r && !edges.some(e => e[0] === r.faces[0] && e[1] === r.faces[1])) edges.push([r.faces[0], r.faces[1]]);
    }
    return { faces: [...new Set(faces)], edges };
  }

  /** The picks the assistant sends (docs/FRS-ai.md FR-AI-011): Smart measure pick + Ctrl picks, or a right-clicked
   *  face/edge (with the Ctrl picks only when the clicked one is among them). */
  aiSelection(hit?: { faceId?: number; edge?: EdgeInfo } | null): Pick {
    if (!this.store || this.mode.kind !== "none" || !this.last) return NO_PICK;
    const data = this.host.viewer.parts[0]?.data;
    let faces: number[], edges: EdgeInfo[];
    const f = this.pickedFace(), se = this.host.selectedEdge?.() ?? null;
    faces = [...(f != null ? [f] : []), ...(this.multi?.faces ?? [])];
    edges = [...(se ? [se] : []), ...(this.multi?.edges ?? [])];
    if (hit && (hit.edge || hit.faceId != null)) {
      const inside = hit.edge ? edges.includes(hit.edge) : faces.includes(hit.faceId!);
      if (!inside) { faces = hit.edge ? [] : [hit.faceId!]; edges = hit.edge ? [hit.edge] : []; }
    }
    const owner = (name: string) => { const ft = this.store!.feature(name.split(":")[0]); return ft ? ft.name : null; };
    return pickFacts(data, this.last.faceNames, [...new Set(faces)].filter(f => f != null), [...new Set(edges)].filter(Boolean), owner);
  }

  /** What the manufacturability check reads (docs/FRS-ai.md AI3): the shown body, its face names, the sheet metal
   *  state; `token` changes with every rebuild, so a list made from an older one reads as out of date. */
  /** Failing features of the last build, "Feature: message" (the Assistant's handles check a value with it). */
  buildProblems(): string[] {
    if (!this.last || !this.store) return [];
    return this.last.statuses.filter(s => !s.ok).map(s => `${this.store!.feature(s.id)?.name ?? s.id}: ${s.message ?? s.code ?? "failed"}`);
  }

  /** True while a rebuild runs (the shown model is not the document's yet). */
  get building() { return this.busyCount > 0; }

  dfmFacts(): { data: PartData; names: string[]; sheet: { T: number; bends: { id: string; r: number }[] } | null; token: object } | null {
    const data = this.host.viewer.parts[0]?.data;
    if (!this.store || this.mode.kind !== "none" || !this.last || !data || !data.faces.length) return null;
    const st = this.last.sheet;
    return { data, names: this.last.faceNames, sheet: st ? { T: st.T, bends: st.bends.map(b => ({ id: b.id, r: b.r })) } : null, token: this.last };
  }

  /** What Explain my model reads (docs/FRS-ai.md AI7): the document, the last rebuild's statuses and their shown
   *  texts; `token` changes with every rebuild. Null while no part is shown or a command is open. */
  explainFacts(): { doc: PartDoc; statuses: FeatureStatus[]; texts: Record<string, string>; token: object } | null {
    if (!this.store || this.mode.kind !== "none" || !this.last) return null;
    const texts: Record<string, string> = {};
    for (const s of this.last.statuses) if (!s.ok || s.code === "warning") texts[s.id] = statusText(s);
    return { doc: this.store.doc, statuses: this.last.statuses, texts, token: this.last };
  }

  /** One undo step from Tidy up my model (docs/FRS-ai.md AI9); only while no command is open. */
  tidyChange(label: string, fn: (d: PartDoc) => boolean): boolean {
    if (!this.store || this.mode.kind !== "none") return false;
    let ok = false;
    const changed = this.store.change(label, d => { ok = fn(d); });
    return ok && changed;
  }

  /** Selects a feature in the tree and scrolls to it (as a click in the What's wrong list). */
  selectFeature(id: string) {
    if (!this.store?.feature(id)) return;
    this.selected = id; this.renderTree(); this.drawDecor();
    $("#mc-tree").querySelector<HTMLElement>(`.ft-row[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "nearest" });
  }

  /** Lights up faces as the selection and turns the view to them (Locate on a manufacturability finding). */
  showFaces(faces: number[]) {
    const part = this.host.viewer.parts[0];
    if (!this.store || this.mode.kind !== "none" || !part) return;
    this.host.clearPick();
    this.hideShortcutBar();
    this.multi = faces.length ? { faces: [...faces], edges: [] } : null;
    this.drawDecor();
    const box = new THREE.Box3(), d = part.data, I = d.index, P = d.positions;
    for (const i of faces) {
      const f = d.faces[i];
      if (!f) continue;
      for (let k = 3 * f.triStart; k < 3 * (f.triStart + f.triCount); k++) box.expandByPoint(this.host.viewer.toWorld(part, [P[3 * I[k]], P[3 * I[k] + 1], P[3 * I[k] + 2]]));
    }
    if (box.isEmpty()) return;
    // Some of the part round it stays in sight.
    box.expandByScalar(Math.max(box.getSize(new THREE.Vector3()).length() / 2, this.host.viewer.modelSize / 6));
    this.host.viewer.fit(true, box);
  }

  // ---------- custom features (scripting SC11) ----------

  /** A plugin feature command was run: adds its custom feature at the rollback bar; its script runs from `syncCustom`. */
  addCustom(plugin: { name: string; release?: string }, cmd: { id: string; label: string; icon?: string }, params: Record<string, number | string | boolean>): boolean {
    if (!this.store || this.mode.kind !== "none") return false;
    const used = new Set(this.doc.features.map(f => f.name));
    let n = 1;
    while (used.has(`${cmd.label}${n}`)) n++;
    const f: CustomFeature = { id: `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, type: "custom", name: `${cmd.label}${n}`, plugin: plugin.name, command: cmd.id, ...(plugin.release ? { release: plugin.release } : {}), ...(cmd.icon ? { icon: cmd.icon } : {}), params, made: [] };
    return this.store.change(t("Add {name}", { name: f.name }), d => {
      const at = d.rollback ?? d.features.length;
      d.features.splice(at, 0, f);
      if (d.rollback !== null) d.rollback = at + 1;
    });
  }

  private customBusy = false;
  /** Keys a run already failed on, by feature (no retry until something changes). */
  private customTried = new Map<string, string>();
  /** Freeform deform (10c): the grid point picked in the view (view only, for the open draft). */
  private ffSel: { id: string; i: number; j: number } | null = null;
  /** Custom features whose script is running now (for the tree's note). */
  customRunning = "";

  /** Runs the first custom feature whose part before it or values changed since its output was made, one at a time. */
  private syncCustom() {
    const store = this.store;
    if (this.customBusy || !store || !this.host.customRun) return;
    const doc = store.doc;
    const end = doc.rollback ?? doc.features.length;
    let key = "";
    const f = doc.features.find((g, i): g is CustomFeature => {
      if (i >= end || g.type !== "custom" || g.suppressed) return false;
      key = customKey(doc, g);
      return key !== g.key && this.customTried.get(g.id) !== key;
    });
    if (!f) return;
    this.customBusy = true;
    this.customRunning = f.id;
    this.renderTree();
    void this.host.customRun(JSON.parse(JSON.stringify(doc)) as PartDoc, f).then(r => {
      if (this.store !== store) return;
      const now = store.feature(f.id);
      if (!now || now.type !== "custom" || customKey(store.doc, now) !== key) return;
      if (r.made) {
        this.customTried.delete(f.id);
        store.amend(d => { const g = d.features.find(x => x.id === f.id) as CustomFeature; g.made = r.made!; g.key = key; delete g.error; });
      } else {
        this.customTried.set(f.id, key);
        const error = r.error ?? "The script failed";
        store.amend(d => { const g = d.features.find(x => x.id === f.id) as CustomFeature; g.error = t(error, r.params); });
        toast(`${now.name}: ${t(error, r.params)}`, "warn");
      }
      void this.rebuild();
    }, (e: unknown) => { this.customTried.set(f.id, key); toast(`${f.name}: ${e instanceof Error ? e.message : String(e)}`, "error"); }).finally(() => {
      this.customBusy = false;
      this.customRunning = "";
      if (this.store === store) { this.renderTree(); this.syncCustom(); }
    });
  }

  /** Edit of a custom feature (SC11): its plugin's values window, then one undo step; the script runs again. */
  private async editCustom(f: CustomFeature) {
    if (!this.host.customParams) return;
    const got = await this.host.customParams(f);
    if (!got || !this.store) return;
    this.store.change(t("Edit {name}", { name: f.name }), d => { const g = d.features.find(x => x.id === f.id); if (g?.type === "custom") g.params = got; });
  }

  /** Puts a macro's working copy in place as one undo step (FR-SC-044), or opens it as a new part. */
  applyMacro(doc: PartDoc, isNew: boolean, label: string): boolean {
    if (isNew || !this.store) { this.load(doc, "", null); this.warm(); return true; }
    if (this.mode.kind !== "none") return false;
    const ok = this.store.change(label, d => {
      const id = d.id;
      for (const k of Object.keys(d)) delete (d as unknown as Record<string, unknown>)[k];
      Object.assign(d, JSON.parse(JSON.stringify(doc)), { id });
    });
    this.renderTree();
    return ok;
  }

  // ---------- opening and closing ----------

  /** Starts a new, empty part. */
  newPart(base?: string, quiet = false) {
    let n = 1;
    const used = new Set([...journalList().filter(j => j.kind === "part").map(j => j.doc.name), ...(this.host.openNames?.() ?? [])]);
    const name = (k: number) => (base ? (k === 1 ? base : `${base} ${k}`) : `Part${k}`);
    while (used.has(name(n))) n++;
    const doc = newPart(name(n));
    // Settings ▸ Materials: new parts start with the chosen material
    const mat = newPartMaterial();
    if (mat) doc.material = mat;
    this.load(doc, "", null);
    this.warm();
    // The tutorial (FR-HLP-003) names its part and gives the directions itself; a Help Try it (quiet) opens its command at once.
    if (!base && !quiet) toast(t("New part: click Sketch, pick a plane and draw a closed profile, then Extrude."));
    return doc.id;
  }

  warm() { this.kernel.warm(); }

  /**
   * A part from an opened model file (STEP, IGES, BREP): the file's bodies become one Imported feature, kept exact,
   * so features can be added and the result saved as a part. False when the file could not be read.
   */
  async fromModel(buffer: ArrayBuffer, fileName: string): Promise<boolean> {
    if (buffer.byteLength > 100 * 1024 * 1024) { toast(t("The file is too large to import (over 100 MB)."), true); return false; }
    let r: { brep: string; solids: number; faces: number };
    try { r = await this.kernel.importBody(buffer, fileName); }
    catch (err) { toast(t("The file could not be read: {msg}", { msg: (err as Error).message }), true); return false; }
    if (!r.faces) { toast(t("No faces or solids were found in the file."), true); return false; }
    const stem = fileName.replace(/\.[^.]+$/, "");
    const doc = newPart(stem);
    doc.features.push({ id: uid("f_"), type: "import", name: "Imported1", file: fileName, brep: r.brep, tol: { v: 0.1 }, ...(r.solids ? {} : { heal: true }) });
    this.load(doc, "", null);
    return true;
  }

  /**
   * A part from an opened mesh file (STL, OBJ, 3MF; FR-MESH-001/002): the shown triangles are welded, wound one way,
   * holes filled and made a faceted solid, kept as one Imported feature. False when no solid could be made.
   */
  async fromMesh(pos: Float32Array, index: Uint32Array | null, fileName: string): Promise<(MeshSolidReport & { faces: number }) | null> {
    let r: { brep: string; solids: number; faces: number; report: MeshSolidReport };
    try { r = await this.kernel.meshBody(pos, index); }
    catch (err) {
      const msg = (err as Error).message;
      toast(msg === "E-MESH-EMPTY" ? t("The file has no triangles to make a solid from.") : t("No solid could be made from the mesh: {msg}", { msg }), true);
      return null;
    }
    const stem = fileName.replace(/\.[^.]+$/, "");
    const doc = newPart(stem);
    doc.features.push({ id: uid("f_"), type: "import", name: "Imported1", file: fileName, brep: r.brep, tol: { v: 0.1 } });
    this.load(doc, "", null);
    return { ...r.report, faces: r.faces };
  }

  /**
   * Topology optimisation TO2 (FR-TOP-008/009): the kept shape of study `st` (triangles in this part's mm) becomes a
   * faceted solid, and a new part = this part + that solid as an Imported body + a Combine common, with a static
   * study holding the topology study's supports and loads. The new part opens on its own tab; this one stays.
   */
  async fromTopology(tris: Float32Array, st: Study): Promise<boolean> {
    const src = this.store?.doc;
    if (!src) return false;
    let r: { brep: string };
    try { r = await this.kernel.meshBody(tris, null, false); }
    catch (err) {
      const msg = (err as Error).message;
      toast(msg === "E-MESH-EMPTY" ? t("The result keeps nothing to make a part from.") : t("No part could be made from the shape: {msg}", { msg }), true);
      return false;
    }
    let doc: PartDoc;
    try {
      doc = lightenedDoc(src, st, r.brep, { part: t("{name} lightened", { name: src.name }), study: t("{name} check", { name: st.name }) });
    } catch {
      toast(t("The study names no face, so no part could be made."), true);
      return false;
    }
    this.load(doc, "", null);
    toast(t("Made {name}: solve its study to check it.", { name: doc.name }));
    return true;
  }

  /**
   * The milling variant (FR-TOP-016): a new part = this part + a sketch of the pockets on the plane square to the
   * tool + a cut through all both ways, with the same check study. No kernel call here: the sketch is plain lines and arcs.
   */
  async fromMilling(mills: MillResult | MillResult[], st: Study): Promise<boolean> {
    // with several tool axes every entry carries the share all the pockets leave together
    const mill = Array.isArray(mills) ? mills[0] ?? null : mills;
    const src = this.store?.doc;
    if (!src) return false;
    let doc: PartDoc;
    try {
      doc = milledDoc(src, st, mills, { part: t("{name} lightened", { name: src.name }), study: t("{name} check", { name: st.name }) });
    } catch (err) {
      const msg = (err as Error).message;
      toast(msg === "E-TOP-APART" ? t("Pockets for this cutter would cut the part in two. Keep more, or pick a smaller cutter.")
        : msg === "E-TOP-NOPOCKET" ? t("No pocket this cutter can make fits the result. Keep less, or pick a smaller cutter.")
        : t("The study names no face, so no part could be made."), true);
      return false;
    }
    this.load(doc, "", null);
    const a = mill ? Math.round(mill.share * 100) : 0, b = mill ? Math.round(mill.target * 100) : 0;
    toast(a - b >= 2
      ? Array.isArray(mills) && mills.length > 1
        ? t("Made {name}. It keeps {a} %, not the {b} % asked for: pockets go right through, so each cutter leaves what the others need. Solve its study to check it.", { name: doc.name, a, b })
        : t("Made {name}. It keeps {a} %, not the {b} % asked for: a round cutter cannot follow the shape closer. Solve its study to check it.", { name: doc.name, a, b })
      : t("Made {name}: solve its study to check it.", { name: doc.name }));
    return true;
  }

  isPartName(name: string) { return name.toLowerCase().endsWith(PART_EXT); }

  async openFile(file: File | { name: string; data: ArrayBuffer }, handle: FileSystemFileHandle | null = null) {
    const buf = file instanceof File ? await file.arrayBuffer() : file.data;
    let doc: PartDoc, preview: Uint8Array | null, results: Uint8Array | null, lost: boolean;
    try { ({ doc, preview, results, lost } = await unpackPartFile(buf)); }
    catch (err) { toast(t("Could not open {name}: {err}", { name: file.name, err: t((err as Error).message) }), true); return; }
    this.load(doc, file.name, handle);
    this.showPreview(preview);
    // the simulation results saved with the part come back with it
    void takeResults(doc.id, results, lost);
    // Macros set to run when a part opens (FR-SC-143).
    void this.host.macroEvent?.({ kind: "open", part: doc.name, file: file.name });
  }

  /**
   * Shows the display mesh the file kept while the kernel rebuilds the features: the body is on screen at once,
   * the real one (with faces to pick and exact values) replaces it when the rebuild comes. Nothing when the
   * rebuild already answered (the disk cache).
   */
  private showPreview(bytes: Uint8Array | null) {
    this.filePreview = bytes;
    if (!bytes || this.shownOnce || !this.store?.doc.features.length) return;
    const data = decodePreview(bytes, this.fileStem());
    if (!data) return;
    this.shownOnce = true;
    this.previewShown = true;
    this.host.show(data, this.fileStem(), true);
    this.host.setDoc(this.docLabel());
    this.drawDecor();
  }

  /** Document tabs (FR-DOC-003): the open part with its undo history, kept while another document is shown. */
  park(): PartTab | null {
    if (!this.store) return null;
    this.settle();
    const tab: PartTab = { store: this.store, fileName: this.fileName, handle: this.handle, vault: this.vault, context: this.context, sel: this.selected };
    this.close();
    return tab;
  }

  /** Shows a parked part again, history and all. */
  resume(tab: PartTab) {
    this.load(tab.store.doc, tab.fileName, tab.handle, tab.store);
    this.vault = tab.vault;
    this.renderVaultBar();
    this.setContext(tab.context);
    this.host.setDoc(this.docLabel());
    // The row that was selected when the tab was left (FR-DOC-003).
    if (tab.sel && (tab.sel.includes(":") || this.store?.feature(tab.sel))) { this.selected = tab.sel; this.renderTree(); this.drawDecor(); }
  }

  /** Save writes a file or vault of its own (else the part lives in the assembly it was opened from). */
  get savesItself() { return !!(this.handle || this.vault); }
  /** Whether the part has unsaved changes. */
  get dirty() { return !!this.store?.dirty; }
  /** The unsaved part for the autosave journal (FR-STO-003); null when it is saved. */
  journalEntry(): { doc: PartDoc; fileName: string } | null { return this.store?.dirty ? { doc: this.doc, fileName: this.fileName } : null; }

  private load(doc: PartDoc, fileName: string, handle: FileSystemFileHandle | null, keep?: DocStore) {
    // The same part coming in again from the vault (saved, checked in) keeps the user on the Vault tab.
    const again = !keep && !!this.store && this.store.doc.id === doc.id && !!document.getElementById("tab-vault")?.classList.contains("on");
    this.host.leaveOthers?.();
    this.exitMode(false);
    this.vault = null;
    this.renderVaultBar();
    this.returnTo = null;
    this.fromAsm = null;
    this.renderReturnBar();
    this.setContext(null);
    this.setContext(null);
    this.fileName = fileName;
    this.handle = handle;
    this.selected = null;
    this.shownOnce = false;
    this.previewShown = false;
    this.filePreview = null;
    this.fullData = null;
    this.last = null;
    // A parked part keeps its own store (its undo history); a new document gets a fresh one, so a parked store is never reused.
    this.varsSeen = JSON.parse(JSON.stringify((keep?.doc ?? doc).vars ?? [])) as GlobalVar[];
    if (keep) this.store = keep;
    else {
      this.store = new DocStore(doc);
      this.store.onChange(why => { this.changed(why); this.simHook?.changed(); });
      // Equations: every change re-evaluates the kept expressions (FR-PAR-002/003).
      this.store.normalize = tidyPart;
    }
    // A part saved rolled back reopens rolled back, with a notice (FR-HIS-012); a parked tab keeps its own state.
    if (!keep) { this.rollNotice = doc.rollback != null; this.rollPrev = undefined; this.closedFeats.clear(); }
    this.clearGhosts();
    document.getElementById("app")!.classList.add("model");
    // The start card goes at once, not when the kernel's first rebuild comes back (that can take seconds).
    $("#empty").hidden = true;
    this.host.viewer.emptySize = 50;
    $("#t-features").hidden = false;
    if (!again) this.host.selectLeftTab("features");
    this.host.setMaterial?.(doc.material);
    // The part's units are the display units while it is open (FR-UI-116).
    if (doc.units.length !== units.current) this.host.setUnits?.(doc.units.length);
    this.renderAll();
    this.simHook?.changed();
    this.host.opened?.(this.docLabel());
    if (!doc.features.length) {
      // A new part needs no kernel to show: the origin and the three planes go up at once (the kernel
      // still loads in the background for the first feature).
      this.shownOnce = true;
      this.host.show(null, this.fileStem(), true);
      this.host.setDoc(this.docLabel());
      this.host.viewer.viewFrom(new THREE.Vector3(1, -1, 0.8), false);
      this.drawDecor();
    }
    this.joinTry = !keep && (doc.naming ?? 0) < 4;
    void this.rebuild();
    this.syncCustom();
  }

  /** Another file was opened in the viewer: leave modelling (the journal keeps unsaved work). */
  close() {
    if (!this.store) return;
    this.fromAsm = null;
    this.exitMode(false);
    // The see-through assembly around a part edited in context goes with the part.
    this.setContext(null);
    if (this.store.dirty) journalKeep(this.doc, this.fileName);
    if (csys.active?.src) this.host.setCsys?.(null, true);
    this.store = null;
    this.selected = null;
    this.multi = null;
    document.getElementById("mc-sellist")?.remove();
    if (this.multiStatus) { this.multiStatus = false; showSelStatus([], []); }
    // Hide the part bar and the empty-part card, or they show through in the assembly after New assembly.
    $("#mc-bar").hidden = true;
    $("#mc-confirm").hidden = true;
    document.getElementById("mc-crumbs")?.remove();
    this.syncFlyTree();
    this.renderEmpty();
    this.renderQuick();
    this.vault = null;
    this.renderVaultBar();
    this.returnTo = null;
    this.renderReturnBar();
    this.instant = null;
    this.instantDoc = null;
    this.last = null;
    this.clearDecor();
    this.hoverId = null; this.drawHover();
    this.kernel.stop();
    document.getElementById("app")!.classList.remove("model");
    this.host.viewer.emptySize = 1;
    $("#t-features").hidden = true;
    this.simHook?.changed();
    this.host.selectLeftTab("tree");
    this.renderRecovery();
  }

  /** The open part's file name ("" when none is open). */
  get partName() { return this.store ? this.displayName() : ""; }

  /** The part's file name without its extension (its own name before the first save): the tree, the view and downloads call it so. */
  fileStem() { return this.fileName ? this.fileName.replace(/\.[^.]+$/, "") : this.store?.doc.name || "Part"; }
  private displayName() { return this.fileName || `${this.store?.doc.name ?? ""}${PART_EXT}`; }

  // ---------- document changes and rebuilds ----------

  private changed(why: string) {
    const m = this.mode;
    if (m.kind === "sketch") {
      const sk = this.store!.feature(m.id);
      if (!sk || sk.type !== "sketch") { this.exitMode(false); void this.rebuild(); }
      else if (why === "undo" || why === "redo") m.editor.setSketch(sk, this.frameOf(sk));
      // A hole waiting on this sketch previews live: the holes follow each point and dimension.
      if (sk && this.holeParked?.sketch === m.id) { clearTimeout(this.holeSkTimer); this.holeSkTimer = window.setTimeout(() => { const mm = this.mode; if (mm.kind === "sketch" && mm.id === m.id) void this.rebuild(); }, 120); }
      this.renderPanel();
    } else if (m.kind === "feature" && (why === "undo" || why === "redo")) {
      this.exitMode(false);
      void this.rebuild();
    } else void this.rebuild();
    this.renderTree();
    this.renderBar();
    this.renderEmpty();
    this.host.setDoc(this.docLabel());
    if (why === "undo" || why === "redo" || why.startsWith("Properties")) this.host.setMaterial?.(this.doc.material);
    // A variable given another value starts the macros set to run then (FR-SC-143); undo and redo do not.
    const vars = changedVars(this.varsSeen, this.doc.vars);
    if (vars.length) {
      this.varsSeen = JSON.parse(JSON.stringify(this.doc.vars ?? [])) as GlobalVar[];
      if (startsVarsEvent(why)) void this.host.macroEvent?.({ kind: "vars", part: this.doc.name, ...(this.fileName ? { file: this.fileName } : {}), vars });
    }
    if (this.doc.units.length !== units.current) this.host.setUnits?.(this.doc.units.length);
    if (why !== "saved" && why !== "open") {
      clearTimeout(this.journalTimer);
      const wait = autosaveDelay();
      if (wait !== null) this.journalTimer = window.setTimeout(() => { if (this.store?.dirty) journalKeep(this.doc, this.fileName); }, wait);
    }
    this.syncCustom();
  }

  private docLabel() { return `${this.displayName()}${this.vault ? ` · ${this.vault.label}` : ""}${this.store?.dirty ? " •" : ""}`; }

  /** The document as shown: with the open command's draft, rolled back while a sketch or a pick is open. */
  private displayDoc(): PartDoc {
    const m = this.mode;
    // A value typed in the Modify box of a feature dimension, rebuilt before it is accepted (FR-UI-115).
    if (m.kind === "none" && this.instantDoc) return structuredClone(this.instantDoc);
    const d: PartDoc = structuredClone(this.doc);
    if (m.kind === "sketch") {
      const i = d.features.findIndex(f => f.id === m.id);
      d.rollback = i + 1;
      // The hole waiting on its position sketch shows behind it, so the holes move as points are placed and dimensioned.
      const park = this.holeParked?.sketch === m.id ? this.holeParked : null;
      if (park && i >= 0) {
        const h = structuredClone(park.draft);
        h.sketch = m.id;
        syncHole(d, h);
        const j = park.isNew ? -1 : d.features.findIndex(f => f.id === h.id);
        if (j > i) { d.features[j] = h; d.rollback = j + 1; } else if (h.pts.length || h.spots?.length) { d.features.splice(i + 1, 0, h); d.rollback = i + 2; }
      }
    } else if (m.kind === "plane" && m.edit) {
      // Edit sketch plane: rolled back to the sketch, which shows on the plane picked so far.
      const i = d.features.findIndex(f => f.id === m.edit!.id);
      const sk = d.features[i];
      if (sk?.type === "sketch") {
        sk.plane = m.edit.plane; sk.hidden = false; d.rollback = i + 1;
        if (m.edit.xAxis) sk.xAxis = m.edit.xAxis; else delete sk.xAxis;
      }
    } else if (m.kind === "feature") {
      const f = structuredClone(m.draft);
      if (m.isNew) d.features.splice(m.index, 0, f); else d.features[m.index] = f;
      // Preview off, or the copies only outlined: the body before the command.
      if (this.previewHow(m) !== "full" && !this.draftBuilding(m)) { d.rollback = m.index; return d; }
      // Fillet and chamfer pick edges on the body before them; extrude, revolve and planes preview live.
      // Delete body shows the bodies before it, the doomed ones tinted (drawDelBodies), so a pick can be clicked again.
      d.rollback = f.type === "fillet" || f.type === "chamfer" || f.type === "smconvert" || f.type === "sminsert" || f.type === "delbody" ? m.index : m.index + 1;
    } else if (m.kind === "props") d.color = m.draft.color;
    return d;
  }

  private async rebuild() {
    if (!this.store) return;
    this.noteDraft();
    const doc = this.displayDoc();
    // An empty part has nothing to build: no busy sign while the kernel loads behind it.
    const quiet = !doc.features.length;
    if (!quiet) this.setBusy(1);
    const m = this.mode;
    const d = m.kind === "feature" ? m.draft : null;
    const plain = m.kind === "feature" && this.previewHow(m) !== "full" && !this.draftBuilding(m);
    // The same body before the command is on screen already: only the outlines move.
    const base = plain ? JSON.stringify([doc.features.slice(0, m.index), doc.vars, doc.bodies, doc.color, doc.faceColors, doc.featureColors]) : "";
    if (plain && base === this.shownBase && this.last) {
      if (!quiet) this.setBusy(-1);
      this.shownDraft = JSON.stringify(d);
      this.drawDecor();
      this.renderPanel();
      return;
    }
    const previewAt = m.kind === "feature" && !plain && d && (((d.type === "fillet" || d.type === "chamfer") && roundReady(d)) || ((d.type === "smconvert" || d.type === "sminsert") && !!d.face.name) || ((d.type === "extrude" || d.type === "revolve" || d.type === "sweep" || d.type === "loft") && d.op === "cut")) ? m.index : undefined;
    const gen = ++this.rebuildGen;
    const rolled = m.kind === "sketch" || m.kind === "plane";
    clearTimeout(this.staleTimer);
    if (m.kind === "none" && this.shownRolled && this.fullData && !quiet) {
      // Leaving a sketch of a slow part: show the model as it was, greyed, until the new one comes (exam #16).
      const old = this.fullData;
      this.staleTimer = window.setTimeout(() => { if (gen === this.rebuildGen && this.store) { this.host.show(old, this.fileStem(), false); this.setStale(true); } }, 250);
    }
    const r = await this.kernel.rebuild(doc, doc.color ?? DEFAULT_COLOR, qualityFactor(getPref("quality")), previewAt, getPref("verify"));
    if (!quiet) this.setBusy(-1);
    if (gen === this.rebuildGen) { clearTimeout(this.staleTimer); if (r) this.setStale(false); }
    if (!r || !this.store) return;
    this.last = r;
    // Face numbers change with a rebuild: the push/pull arrow waits for the next pick.
    if (!this.arrowDrag) this.pushFace = null;
    if (gen === this.rebuildGen) {
      this.shownDraft = d ? JSON.stringify(d) : "";
      this.shownBase = base;
      if (m.kind === "feature") { const ms = r.took?.[m.draft.id]; if (ms !== undefined) m.slow = ms > SLOW_COPIES ? ms : undefined; }
      this.shownRolled = rolled;
      if (m.kind === "none" && !this.instantDoc) this.fullData = r.data;
    }
    this.multi = null;
    this.followEdges(r);
    this.takeRefs(r);
    this.rebuildMs = r.ms.eval + r.ms.mesh;
    this.syncCsys();
    const first = !this.shownOnce;
    this.shownOnce = true;
    this.previewShown = false;
    this.host.show(r.data, this.fileStem(), first);
    this.host.setDoc(this.docLabel());
    if (first && !r.data) this.host.viewer.viewFrom(new THREE.Vector3(1, -1, 0.8), false);
    this.drawDecor();
    this.renderTree();
    this.renderStatus();
    this.renderEmpty();
    if (this.mode.kind === "feature" && !this.arrowDrag) this.renderPanel();
    const hm = this.mode;
    if (this.pendingHole.length && hm.kind === "feature" && hm.draft.type === "hole") {
      // A rebuild started before the face was picked has no frame yet: keep waiting for the next one.
      const fr = r.frames[hm.draft.id];
      if (fr) { const ws = this.pendingHole; this.pendingHole = []; for (const w of ws) this.placeHole(hm.draft, this.holeSnap(w.at, fr) ?? w.p, fr); }
    } else this.pendingHole = [];
    if (this.joinTry && gen === this.rebuildGen) void this.joinOlder(r);
  }

  /** An older part just opened: its flush faces are still to be joined (`joinOlder`). */
  private joinTry = false;

  /**
   * Parts made before face naming 4 kept a seam between flush faces of merged features. Once such a part is open it is
   * built with them joined too, and takes that over (no undo step, a saved part stays saved) when nothing else changes
   * (`mayJoin`); otherwise it stays as it was.
   */
  private async joinOlder(shown: Rebuild) {
    const store = this.store, doc = store?.doc;
    if (!store || !doc || this.mode.kind !== "none" || this.instantDoc) return;
    this.joinTry = false;
    if (!shown.data || !canJoin(doc)) return;
    const was = JSON.stringify(doc), gen = this.rebuildGen;
    this.kernel.flushStore();
    let got: PartDoc | null;
    try { got = await this.kernel.joinOlder(JSON.parse(was) as PartDoc); } catch { return; }
    if (this.store !== store) return;
    // Edited meanwhile: looked at again after the rebuild that follows.
    if (gen !== this.rebuildGen || JSON.stringify(store.doc) !== was) { this.joinTry = true; return; }
    if (!got) return;
    store.amendQuiet(d => { Object.assign(d, got); });
    void this.rebuild();
  }

  /**
   * Takes over the references the rebuild resolved under other names or at another place (no undo step):
   * a face or edge whose names an earlier edit changed is stored as found, so the feature keeps it.
   */
  private takeRefs(r: Rebuild) {
    const found: string[] = [];
    for (const [id, fixes] of Object.entries(r.refs ?? {})) {
      const cur = this.store!.feature(id);
      let n = 0;
      if (cur) this.store!.amendQuiet(() => { n = fixRefsIn(cur, fixes); });
      const m = this.mode;
      if (m.kind === "feature" && m.draft.id === id) fixRefsIn(m.draft, fixes);
      if (m.kind === "sketch" && m.id === id) fixRefsIn(m.editor.sk, fixes);
      if (cur && n && fixes.some(x => x.found)) found.push(featureLabel(cur.name));
    }
    if (found.length) toast(t("References found again after the change: {names}.", { names: [...new Set(found)].join(", ") }));
  }

  /** Takes over the sketches the rebuild moved onto their model edges or marked dangling (FR-SK-064). */
  private followEdges(r: Rebuild) {
    const upd = r.sketches ?? {};
    for (const [id, sk] of Object.entries(upd)) {
      const cur = this.store!.feature(id);
      if (sk.type === "sketch3d") {
        // A 3D sketch moved onto the sketch points, model faces and edges it is on: take over its point positions (no undo step), also in an open panel.
        if (cur?.type !== "sketch3d") continue;
        const pos = new Map(sk.pts.map(q => [q.id, q.p]));
        const m = this.mode, open = m.kind === "feature" && m.draft.id === id && m.draft.type === "sketch3d" ? m.draft : null;
        const geo = new Map(sk.rels.filter(x => x.geo).map(x => [x.id, x.geo!]));
        const move = (g: Sketch3dFeature) => {
          let ch = false;
          for (const q of g.pts) { const p = pos.get(q.id); if (p && p.some((c, k) => Math.abs(c - q.p[k]) > 1e-9)) { q.p = [...p] as V3; ch = true; } }
          // What points on model faces and edges are held on, as the rebuild measured it.
          for (const x of g.rels) { const n = geo.get(x.id); if (n && JSON.stringify(n) !== JSON.stringify(x.geo)) { x.geo = structuredClone(n); ch = true; } }
          return ch;
        };
        const next = structuredClone(cur);
        if (move(next)) this.store!.amend(d => { const i = d.features.findIndex(f => f.id === id); if (i >= 0) d.features[i] = next; });
        if (open && move(open)) this.drawDecor();
        continue;
      }
      if (!cur || cur.type !== "sketch") continue;
      const m = this.mode;
      const editing = m.kind === "sketch" && m.id === id;
      // Only the parts the rebuild owns: point positions of followed curves and dangling marks, on the sketch as it is now.
      const next: SketchFeature = structuredClone(editing ? m.editor.sk : cur);
      const before = JSON.stringify(next);
      const pts = new Set<string>();
      for (const rel of next.rels) {
        const src = sk.rels.find(x => x.id === rel.id);
        if (!src || !rel.ext) continue;
        if (src.dangling) rel.dangling = true; else delete rel.dangling;
        const e = next.ents.find(x => x.id === rel.e[0]);
        if (e?.t === "point") pts.add(e.id);
        else if (e?.t === "line") { pts.add(e.a); pts.add(e.b); }
        else if (e?.t === "arc") { pts.add(e.c); pts.add(e.a); pts.add(e.b); }
        else if (e?.t === "circle") { pts.add(e.c); const r = sk.ents.find(x => x.id === e.id); if (r?.t === "circle") e.r = r.r; }
        else if (e?.t === "spline") for (const p of e.pts) pts.add(p);
      }
      for (const e of next.ents) {
        const src = e.t === "point" && pts.has(e.id) ? sk.ents.find(x => x.id === e.id) : null;
        if (e.t === "point" && src?.t === "point") { e.x = src.x; e.y = src.y; }
      }
      const changed = JSON.stringify(next) !== before;
      if (changed) solve(next);
      if (!changed) continue;
      this.store!.amend(d => { const i = d.features.findIndex(f => f.id === id); if (i >= 0) d.features[i] = structuredClone(next); });
      if (editing && !m.editor.busy) m.editor.setSketch(next, this.frameOf(next));
    }
  }

  /** Rebuild (Ctrl+B), or force a rebuild of every feature with a fresh kernel (Ctrl+Q). */
  forceRebuild(all: boolean) {
    if (!this.store) return;
    if (all) { this.kernel.stop(); this.kernel.bypassCache(); }
    void this.rebuild();
    toast(all ? t("Rebuilt all features") : t("Rebuilt"));
  }

  private setBusy(d: number) {
    this.busyCount += d;
    const el = $("#mc-busy");
    el.hidden = this.busyCount <= 0;
    if (el.hidden) { el.textContent = t("Rebuilding…"); el.style.removeProperty("--p"); }
  }

  /** "Rebuilding… Trim/Extend3 (12 of 33)" with a bar under it, while a long rebuild runs (exam #16). */
  private showProgress(i: number, of: number, name: string) {
    const el = $("#mc-busy");
    if (el.hidden) return;
    el.textContent = t("Rebuilding… {name} ({n} of {m})", { name: featureLabel(name), n: i + 1, m: of });
    el.style.setProperty("--p", `${Math.round((i / Math.max(1, of)) * 100)}%`);
  }

  /** The view shows the model from before the change while it rebuilds. */
  private setStale(on: boolean) {
    this.host.viewer.renderer.domElement.classList.toggle("mc-stale", on);
  }

  /** World frame of a sketch: standard planes are fixed, face sketches come from the last rebuild. */
  private frameOf(sk: SketchFeature): Frame {
    if ("std" in sk.plane) return STD_FRAMES[sk.plane.std];
    return this.last?.frames[sk.id] ?? STD_FRAMES.XY;
  }

  /**
   * A revolve's axis when the profile is picked: its own centreline, else the line of a sketch before it that
   * holds nothing but that line (an axis drawn on its own, as in other CAD apps), else a line of its own sketch.
   */
  private autoAxis(f: RevolveFeature | RevolveSurfFeature, sk: SketchFeature, before: number) {
    const lines = sk.ents.filter(e => e.t === "line");
    const own = lines.find(l => l.cons && !l.ref);
    delete f.axisRef;
    f.axis = "";
    if (own) { f.axis = own.id; return; }
    const lone = this.doc.features.slice(0, before).filter((g): g is SketchFeature => g.type === "sketch" && !g.suppressed && g.id !== sk.id && !!loneLine(g)).at(-1);
    if (lone) { f.axisRef = { sk: { sketch: lone.id, ent: loneLine(lone)! } }; return; }
    // Else a line lying on the sketch's own X or Y axis (a half profile drawn on the axis), else the first line.
    const P = (id: string) => sk.ents.find(e => e.id === id) as { x: number; y: number } | undefined;
    const tol = 1e-6 * Math.max(1, ...sk.ents.map(e => e.t === "point" ? Math.max(Math.abs(e.x), Math.abs(e.y)) : 0));
    const onAxis = lines.find(l => { const a = P(l.a), b = P(l.b); return !l.ref && !!a && !!b && ((Math.abs(a.y) < tol && Math.abs(b.y) < tol) || (Math.abs(a.x) < tol && Math.abs(b.x) < tol)); });
    f.axis = (onAxis ?? lines.find(l => !l.ref) ?? lines[0])?.id ?? "";
  }

  /** The Axis list of a revolve: lines of its sketch, lines of the sketches before it, reference and standard axes. */
  private axisOptions(f: RevolveFeature | RevolveSurfFeature, sk: SketchFeature | undefined, before: number): string {
    const cur = axisValue(f);
    const o = (v: string, label: string) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(label)}</option>`;
    const lineLabel = (l: { cons?: boolean }, i: number) => t("Line {n}", { n: i + 1 }) + (l.cons ? ` (${t("construction")})` : "");
    const lines = (g: SketchFeature) => g.ents.filter((e): e is SketchFeature["ents"][number] & { t: "line" } => e.t === "line" && !e.id.includes("~"));
    let html = cur ? "" : `<option value="" selected>${esc(t("Pick an axis"))}</option>`;
    if (sk) { const ls = lines(sk); if (ls.length) html += `<optgroup label="${esc(t("Profile sketch"))}">${ls.map((l, i) => o(l.id, lineLabel(l, i))).join("")}</optgroup>`; }
    const fs = this.doc.features.slice(0, before);
    for (const g of fs) {
      if (g.type !== "sketch" || g.suppressed || g.id === sk?.id) continue;
      const ls = lines(g);
      if (ls.length) html += `<optgroup label="${esc(featureLabel(g.name))}">${ls.map((l, i) => o(`sk:${g.id}:${l.id}`, `${featureLabel(g.name)}: ${lineLabel(l, i)}`)).join("")}</optgroup>`;
    }
    const axes = fs.filter(g => g.type === "axis" && !g.suppressed);
    html += `<optgroup label="${esc(t("Axes"))}">${axes.map(g => o(`ax:${g.id}`, featureLabel(g.name))).join("")}${(["X", "Y", "Z"] as const).map(a => o(`std:${a}`, t("{a} axis", { a }))).join("")}</optgroup>`;
    if (cur === "edge" || cur === "face") html += o(cur, cur === "face" ? this.lineLabel(f.axisRef) : t("Edge (picked in the view)"));
    return html;
  }

  /** Whether a face reference is to a round face, whose axis is then meant. */
  private roundRef(r: FaceRef): boolean {
    const names = this.last?.faceNames ?? [], i = names.indexOf(r.name);
    return i >= 0 && !!faceAxis(this.host.viewer.parts[0]?.data.faces[i]);
  }

  /** Where a direction or axis reference runs in the shown part: a point on it and its unit direction. */
  private lineGeo(r: LineRef | undefined): { o: V3; d: V3 } | null {
    if (!r) return null;
    if (r.sk) {
      const g = this.store?.feature(r.sk.sketch), l = g?.type === "sketch" ? g.ents.find(e => e.id === r.sk!.ent) : undefined;
      if (g?.type !== "sketch" || l?.t !== "line") return null;
      const pa = g.ents.find(e => e.id === l.a), pb = g.ents.find(e => e.id === l.b);
      if (pa?.t !== "point" || pb?.t !== "point") return null;
      const fr = this.frameOf(g), dx = pb.x - pa.x, dy = pb.y - pa.y, n = Math.hypot(dx, dy);
      return n < 1e-9 ? null : { o: [0, 1, 2].map(k => fr.o[k] + fr.x[k] * pa.x + fr.y[k] * pa.y) as V3, d: [0, 1, 2].map(k => (fr.x[k] * dx + fr.y[k] * dy) / n) as V3 };
    }
    const g = this.planeItemGeo({ line: r, how: "coincident" });
    if (g?.k === "axis") return { o: g.p, d: g.d };
    const p = r.face ? this.planeItemGeo({ plane: { face: r.face }, how: "coincident" }) : null;
    return p?.k === "plane" ? { o: p.p, d: p.n } : null;
  }

  /**
   * What a click means where an axis is asked for, the same in every command: a sketch line near the pointer,
   * a straight or round edge, a reference axis, a round face (its axis), and with `flat` a flat face (its normal).
   */
  private axisAt(e: { clientX: number; clientY: number }, before: number, own: (name: string) => boolean = () => false, flat = false): LineRef | null {
    const sl = this.sketchLineAt(e.clientX, e.clientY, before);
    if (sl) return { sk: sl };
    const hit = this.host.edgeAt(e.clientX, e.clientY);
    if (hit?.edge) {
      const er = ["line", "circle", "arc"].includes(hit.edge.type) ? this.refOfEdge(hit.edge) : null;
      if (er && !er.faces.some(own)) return { edge: er };
    }
    const ax = this.refAxisAt(e.clientX, e.clientY, before);
    if (ax) return { axis: ax };
    const id = hit?.faceId ?? this.host.faceAt(e.clientX, e.clientY)?.faceId;
    const face = id != null ? this.host.viewer.parts[0]?.data.faces[id] : undefined, fr = id != null ? this.faceRef(id) : null;
    return fr && !own(fr.name) && (faceAxis(face) || (flat && face?.type === "plane")) ? { face: fr } : null;
  }

  /** The axis the open command turns about, as a dashed line through the part, so a picked face shows which line it means. */
  private drawAxisPick() {
    const m = this.mode;
    if (m.kind !== "feature") return;
    const f = m.draft, ref = f.type === "cpattern" ? f.axis : f.type === "movebody" ? f.axis : f.type === "moveface" && f.mode === "rotate" ? f.axis : undefined, l = this.lineGeo(ref);
    if (!l) return;
    const box = this.host.viewer.computeBounds(), h = box.isEmpty() ? 50 : Math.max(10, box.getSize(new THREE.Vector3()).length() * 0.6);
    const o = new THREE.Vector3(...l.o), d = new THREE.Vector3(...l.d), c = box.isEmpty() ? o : o.clone().addScaledVector(d, box.getCenter(new THREE.Vector3()).sub(o).dot(d));
    this.lines([...c.clone().addScaledVector(d, -h).toArray(), ...c.clone().addScaledVector(d, h).toArray()], 0xf08c00, 2.2, true);
    this.decor.children[this.decor.children.length - 1].userData.axisPick = true;
  }

  /** The reference axis drawn in the view within 8 px of the pointer. */
  private refAxisAt(x: number, y: number, before: number): string | null {
    if (this.host.forced?.() || !viewItemShown("axes")) return null;
    const v = this.host.viewer, r = v.renderer.domElement.getBoundingClientRect();
    const scr = (p: THREE.Vector3) => { const q = p.project(v.camera); return q.z > 1 ? null : [((q.x + 1) / 2) * r.width + r.left, ((1 - q.y) / 2) * r.height + r.top]; };
    const box = v.computeBounds(), c = box.getCenter(new THREE.Vector3()), s = Math.max(box.getSize(new THREE.Vector3()).length() * 0.5, 1);
    let best: string | null = null, bd = 8;
    for (const f of this.doc.features.slice(0, before)) {
      const fr = f.type === "axis" && !f.suppressed && !f.hidden ? this.last?.frames[f.id] : undefined;
      if (!fr) continue;
      const o = new THREE.Vector3(...fr.o), n = new THREE.Vector3(...fr.n), m = o.clone().addScaledVector(n, c.clone().sub(o).dot(n));
      const a = scr(m.clone().addScaledVector(n, -s)), b = scr(m.clone().addScaledVector(n, s));
      if (!a || !b) continue;
      const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy, u = L > 0 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L)) : 0;
      const d = Math.hypot(a[0] + dx * u - x, a[1] + dy * u - y);
      if (d < bd) { bd = d; best = f.id; }
    }
    return best;
  }

  /** The straight line of a sketch drawn in the view nearest the pointer (within 8 px), among the sketches before `before`. */
  private sketchLineAt(x: number, y: number, before: number, only?: Set<string>): { sketch: string; ent: string } | null {
    if (this.host.forced?.()) return null;
    const v = this.host.viewer, r = v.renderer.domElement.getBoundingClientRect();
    const scr = (p: V3) => { const q = new THREE.Vector3(...p).project(v.camera); return q.z > 1 ? null : [((q.x + 1) / 2) * r.width + r.left, ((1 - q.y) / 2) * r.height + r.top]; };
    let best: { sketch: string; ent: string } | null = null, bd = 8;
    for (const g of this.doc.features.slice(0, before)) {
      if (g.type !== "sketch" || g.suppressed || !(only?.has(g.id) || this.sketchShown(g))) continue;
      const fr = this.frameOf(g), W = (px: number, py: number) => [0, 1, 2].map(k => fr.o[k] + fr.x[k] * px + fr.y[k] * py) as V3;
      for (const e of g.ents) {
        if (e.t !== "line" || e.id.includes("~")) continue;
        const pa = g.ents.find(q => q.id === e.a), pb = g.ents.find(q => q.id === e.b);
        if (pa?.t !== "point" || pb?.t !== "point") continue;
        const a = scr(W(pa.x, pa.y)), b = scr(W(pb.x, pb.y));
        if (!a || !b) continue;
        const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
        const u = L > 0 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L)) : 0;
        const d = Math.hypot(a[0] + dx * u - x, a[1] + dy * u - y);
        if (d < bd) { bd = d; best = { sketch: g.id, ent: e.id }; }
      }
    }
    return best;
  }

  /** The sketch drawn in the view whose curve is nearest the pointer (within 8 px), among those before `before`. */
  private sketchAt(x: number, y: number, before: number, only?: Set<string>): string | null {
    if (this.host.forced?.()) return null;
    const v = this.host.viewer, r = v.renderer.domElement.getBoundingClientRect();
    const scr = (p: number[], i: number) => { const q = new THREE.Vector3(p[i], p[i + 1], p[i + 2]).project(v.camera); return q.z > 1 ? null : [((q.x + 1) / 2) * r.width + r.left, ((1 - q.y) / 2) * r.height + r.top]; };
    let best: string | null = null, bd = 8;
    for (const g of this.doc.features.slice(0, before)) {
      if (g.type !== "sketch" || g.suppressed || !(only?.has(g.id) || this.sketchShown(g))) continue;
      const fr = this.frameOf(g);
      for (const pos of [sketchSegments(g, fr), sketchSegments(g, fr, true)]) {
        for (let i = 0; i + 5 < pos.length; i += 6) {
          const a = scr(pos, i), b = scr(pos, i + 3);
          if (!a || !b) continue;
          const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
          const u = L > 0 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L)) : 0;
          const d = Math.hypot(a[0] + dx * u - x, a[1] + dy * u - y);
          if (d < bd) { bd = d; best = g.id; }
        }
      }
    }
    return best;
  }

  /**
   * A click on a sketch while an Extrude or Revolve is open (Andrey 2026-12-03, as other CAD apps): a sketch with a
   * profile becomes the profile; for a revolve a line of its own sketch, a construction line or a sketch holding only a
   * line becomes the axis. True when the click was taken.
   */
  private pickSketchIn(e: PointerEvent, f: ExtrudeFeature | RevolveFeature | RevolveSurfFeature, index: number): boolean {
    const refd = new Set(featureRefs(f).features);
    const rev = f.type !== "extrude";
    const sl = rev ? this.sketchLineAt(e.clientX, e.clientY, index, refd) : null;
    const id = this.sketchAt(e.clientX, e.clientY, index, refd);
    if (!id && !sl) return false;
    const sid = id ?? sl!.sketch;
    const g = this.store!.feature(sid) as SketchFeature;
    if (rev && sl && sl.sketch === sid) {
      const ln = g.ents.find(x => x.id === sl.ent);
      const axisLike = sid === f.sketch || !!ln?.cons || loneLine(g) === sl.ent || (!profileOk(g) && f.sketch !== "");
      if (axisLike) {
        if (sid === f.sketch) { f.axis = sl.ent; delete f.axisRef; } else { f.axis = ""; f.axisRef = { sk: sl }; }
        this.draftChanged();
        return true;
      }
    }
    if (sid === f.sketch || !profileOk(g)) return false;
    // A sketch holding only one line sets the axis of a revolve whose profile is picked, never the profile.
    if (rev && f.sketch && loneLine(g)) { f.axis = ""; f.axisRef = { sk: { sketch: sid, ent: loneLine(g)! } }; this.draftChanged(); return true; }
    f.sketch = sid;
    if (rev) {
      const keep = f.axisRef && !f.axis && f.axisRef.sk?.sketch !== sid;
      if (!keep) this.autoAxis(f, g, index);
    }
    this.draftChanged();
    return true;
  }

  /** Extrude, Revolve and Revolved Surface take a sketch clicked in the view (an extrude not while a box waits for a face, an end or contours). */
  private sketchPickable(m: Mode): boolean {
    if (m.kind !== "feature") return false;
    const f = m.draft;
    if (f.type === "extrude") return !this.extrudeTarget(f, m.focus) && m.focus !== "scope" && m.focus !== "contours";
    return f.type === "revolve" || f.type === "revsurf";
  }

  /** A sketch curve under the pointer that a click would take. */
  private sketchUnder(e: PointerEvent, f: ExtrudeFeature | RevolveFeature | RevolveSurfFeature, index: number): boolean {
    const refd = new Set(featureRefs(f).features);
    return !!this.sketchAt(e.clientX, e.clientY, index, refd);
  }

  /** A revolve's axis in world coordinates as a segment (for the angle grip and the highlight), else null. */
  private revAxisLine(f: RevolveFeature | RevolveSurfFeature): [V3, V3] | null {
    const ends = (g: SketchFeature | undefined, id: string): [V3, V3] | null => {
      const l = g?.ents.find(e => e.id === id);
      if (!g || l?.t !== "line") return null;
      const pa = g.ents.find(e => e.id === l.a), pb = g.ents.find(e => e.id === l.b);
      if (pa?.t !== "point" || pb?.t !== "point") return null;
      const fr = this.frameOf(g), W = (px: number, py: number) => [0, 1, 2].map(k => fr.o[k] + fr.x[k] * px + fr.y[k] * py) as V3;
      return [W(pa.x, pa.y), W(pb.x, pb.y)];
    };
    const sk = (id: string) => { const g = this.store?.feature(id); return g?.type === "sketch" ? g : undefined; };
    if (f.axis || !f.axisRef) return f.axis ? ends(sk(f.sketch), f.axis) : null;
    const a = f.axisRef;
    if (a.sk) return ends(sk(a.sk.sketch), a.sk.ent);
    if (a.edge && this.edgeOf(a.edge)?.type === "line") { const ed = this.edgeOf(a.edge); if (!ed || ed.pts.length < 6) return null; const n = ed.pts.length; return [[ed.pts[0], ed.pts[1], ed.pts[2]], [ed.pts[n - 3], ed.pts[n - 2], ed.pts[n - 1]]]; }
    const box = this.host.viewer.computeBounds(), h = box.isEmpty() ? 50 : Math.max(10, box.getSize(new THREE.Vector3()).length() * 0.6);
    const l = this.lineGeo(a);
    if (!l) return null;
    const { o, d } = l;
    return [[o[0] - d[0] * h, o[1] - d[1] * h, o[2] - d[2] * h], [o[0] + d[0] * h, o[1] + d[1] * h, o[2] + d[2] * h]];
  }

  /** A click in the view on a revolve: a sketch line, or a straight edge (not with Up to, where a click picks the end), becomes the axis. */
  private pickRevAxis(e: PointerEvent, f: RevolveFeature | RevolveSurfFeature, index: number): boolean {
    const refd = new Set(featureRefs(f).features);
    const sl = this.sketchLineAt(e.clientX, e.clientY, index, refd);
    if (sl) {
      if (sl.sketch === f.sketch) { f.axis = sl.ent; delete f.axisRef; } else { f.axis = ""; f.axisRef = { sk: sl }; }
      this.draftChanged();
      return true;
    }
    if (f.type === "revolve" && f.end === "upto") return false;
    const ref = this.axisAt(e, index, n => n.startsWith(`${f.id}:`));
    if (ref) { f.axis = ""; f.axisRef = ref; this.draftChanged(); return true; }
    if (this.host.edgeAt(e.clientX, e.clientY)) toast(t("Pick a round face or edge, a straight edge, a sketch line or an axis."));
    return false;
  }

  // ---------- commands ----------

  /** The features Ctrl+C took (FR-HIS-014); kept for this window only, like a CAD app's clipboard. */
  private clip: Clip | null = null;

  /** Ctrl+C on the selected tree row: a sketch, an extrude or revolve (with its sketch) or a hole. */
  copyFeature(id = this.selected, quiet = false): boolean {
    const f = id ? this.store?.feature(id) : undefined;
    if (!this.store || !f || !canCopy(f)) return false;
    this.clip = copyClip(this.doc, f.id);
    if (this.clip && !quiet) toast(t("Copied {name}: select a plane or a flat face and press Ctrl+V.", { name: featureLabel(f.name) }));
    return !!this.clip;
  }

  /** The plane a paste or a new sketch goes on: the picked flat face, else the selected plane in the tree. */
  private targetPlane(): PlaneRef | null {
    const cp = this.ctxPick?.plane;
    if (cp) return cp;
    const fid = this.pickedFace();
    if (fid != null) return this.planeOfFace(fid);
    if (this.selected?.startsWith("std:")) return { std: this.selected.slice(4) as "XY" };
    const pl = this.selected ? this.store?.feature(this.selected) : undefined;
    return pl?.type === "plane" && !pl.suppressed ? { plane: pl.id } : null;
  }

  /** Ctrl+V: the copied features on the selected plane or face, as one undo step (FR-HIS-014). */
  pasteFeature(plane: PlaneRef | null = this.targetPlane()) {
    if (!this.store || !this.clip) return;
    if (this.isFrozen(this.doc.features[(this.doc.rollback ?? this.doc.features.length) - 1]?.id ?? "")) { this.frozenToast(); return; }
    if (!plane) { toast(t("Select a plane or a flat face to paste on."), true); return; }
    const { feats, lost } = pasteClip(this.doc, this.clip, plane);
    this.store.change("Paste", d => {
      const at = d.rollback ?? d.features.length;
      d.features.splice(at, 0, ...feats);
      if (d.rollback != null) d.rollback += feats.length;
    });
    this.selected = feats[feats.length - 1].id;
    this.ctxPick = null;
    this.host.clearPick();
    this.renderTree();
    toast(lost.length ? t("Pasted. References that could not follow: {list}", { list: lost.map(x => t(x)).join("; ") }) : t("Pasted {name}.", { name: featureLabel(feats[feats.length - 1].name) }), lost.length > 0);
  }

  /** Sketch: on the picked flat face or the selected plane; otherwise asks for one. */
  startSketch(face?: number | null) {
    if (!this.store) return;
    this.exitMode(false);
    const cp = this.ctxPick?.plane;
    if (cp && "ctx" in cp) { void this.createSketch(cp); return; }
    const fid = face !== undefined ? face : this.pickedFace();
    const pr = fid != null ? this.planeOfFace(fid) : null;
    if (pr) {
      // Project the face's edges (gap list S12, Settings ▸ Sketch): taken now, while the face numbers are these.
      const data = this.host.viewer.parts[0]?.data;
      const project = getPref("projectFace") && data ? data.edges.filter(x => x.faces.includes(fid!)).map(ed => ({ ed, ref: this.refOfEdge(ed) })) : undefined;
      void this.createSketch(pr, project);
      return;
    }
    const sel = this.selected && this.selected.startsWith("std:") ? this.selected.slice(4) as "XY" | "XZ" | "YZ" : null;
    if (sel) { void this.createSketch({ std: sel }); return; }
    const pl = this.selected ? this.store.feature(this.selected) : undefined;
    if (pl?.type === "plane" && !pl.suppressed) { void this.createSketch({ plane: pl.id }); return; }
    this.mode = { kind: "plane" };
    this.renderAll();
    this.drawDecor();
    // the clicked button is gone with the bar's redraw: the keyboard goes to the panel, not the page (Tab, Esc)
    this.panelFocus();
  }

  private planeOfFace(faceId: number): PlaneRef | null {
    const name = this.last?.faceNames[faceId];
    const face = this.host.viewer.parts[0]?.data.faces[faceId];
    if (!name || !face) return null;
    if (face.type !== "plane") { toast(t("Pick a flat face or a plane: this one is curved."), true); return null; }
    return { face: { name, hint: face.centroid }, ax: 1 };
  }

  private async createSketch(plane: PlaneRef, project?: { ed: EdgeInfo; ref: EdgeRef | null }[]) {
    const id = uid("f_");
    const before = JSON.stringify(this.doc);
    const mark = this.store!.mark();
    this.mode = { kind: "none" };
    this.store!.change("New sketch", d => {
      const at = d.rollback ?? d.features.length;
      d.features.splice(at, 0, { id, type: "sketch", name: nextName(d, "sketch"), plane, ents: [], rels: [], dims: [] });
      if (d.rollback != null) d.rollback++;
    });
    await this.editSketch(id, before, true, mark, project);
  }

  async editSketch(id: string, entry = JSON.stringify(this.doc), isNew = false, mark = this.store?.mark() ?? 0, project?: { ed: EdgeInfo; ref: EdgeRef | null }[], turn = true) {
    const sk = this.store?.feature(id);
    if (!sk || sk.type !== "sketch") return;
    if (!isNew && this.isFrozen(id)) { this.frozenToast(); return; }
    this.exitMode(false);
    this.sketchMark = mark;
    this.host.clearPick();
    // Face sketches need the face's frame from a rebuild up to the sketch.
    const editor: SketchEditor = new SketchEditor({
      viewer: this.host.viewer,
      layer: $("#sk-layer"),
      commit: (label, next) => this.store!.change(label, d => { const i = d.features.findIndex(f => f.id === id); if (i >= 0) d.features[i] = next; }),
      status: text => { $("#mc-status").textContent = text; },
      toast: (msg, kind) => toast(msg, kind ?? "info"),
      unit: () => ({ mm: 1 / UNITS[units.current].f, name: units.current, decimals: units.decimals ?? this.doc.units.decimals }),
      vars: () => evalVars(this.doc, units.current).values,
      onSelection: () => this.renderPanel(),
      forced: () => !!this.host.forced?.(),
      modelEdges: e => {
        if (this.host.forced?.()) { const one = this.host.edgeAt(e.clientX, e.clientY)?.edge; return one ? [one] : this.ctxEdgesAt(e.clientX, e.clientY); }
        const hit = this.host.edgeAt(e.clientX, e.clientY);
        const data = this.host.viewer.parts[0]?.data;
        // The outline of a round face seen side-on (no model edge) right under the pointer, else the nearest edge.
        const sil = this.silhouetteAt(e.clientX, e.clientY, editor.frame.n);
        const near = hit?.edge ? null : this.host.edgeNear?.(e.clientX, e.clientY);
        if (sil && (sil.px < 4 || !(hit?.edge || near))) return [sil.ed];
        // This part's edge or one of another component (FR-ASM-030), whichever is nearer the pointer.
        const own = hit?.edge ?? near?.edge, cx = this.ctxEdgesAt(e.clientX, e.clientY)[0];
        if (cx && (!own || this.linePx(cx.pts!, e.clientX, e.clientY).px + (cx.away ?? 0) < this.linePx(own.pts, e.clientX, e.clientY).px)) return [cx];
        if (own) return [own];
        if (hit && data && hit.faceId != null) return data.edges.filter(x => x.faces.includes(hit.faceId!));
        const cf = this.ctxEdgesAt(e.clientX, e.clientY, 8, true);
        return cf.length ? cf : null;
      },
      modelFace: e => {
        const hit = this.host.faceAt(e.clientX, e.clientY);
        const data = this.host.viewer.parts[0]?.data;
        const face = hit && data ? data.faces[hit.faceId] : undefined;
        if (!face || !data) return null;
        const tri = new Float32Array(face.triCount * 9);
        for (let t = 0; t < face.triCount; t++) for (let k = 0; k < 3; k++) {
          const v = data.index[(face.triStart + t) * 3 + k] * 3;
          tri.set([data.positions[v], data.positions[v + 1], data.positions[v + 2]], t * 9 + k * 3);
        }
        return { tri, type: face.type, axis: face.axis, center: face.center, radius: face.radius };
      },
      edgeRef: ed => this.ctxEdgeRefs.get(ed) ?? this.silRefs.get(ed) ?? this.refOfEdge(ed as EdgeInfo),
      convertPick: (e, chain): ConvItem | null => this.convertPickAt(e.clientX, e.clientY, chain, editor.frame.n, Math.max(0, this.doc.features.findIndex(f => f.id === id))),
      modelEdge: (e, reach = 9): ModelEdge[] => {
        // The edge under the pointer, then every edge that ends or is centred at the snapped point (a vertex
        // snap may name an edge square to the sketch, which projects to nothing).
        const out: ModelEdge[] = [];
        const hit = this.host.edgeAt(e.clientX, e.clientY);
        if (this.host.forced?.()) return hit?.edge ? [hit.edge] : this.ctxEdgesAt(e.clientX, e.clientY);
        // The outline of a round face seen side-on (a fillet, a pin lying along the sketch: no model edge there).
        const sil = this.silhouetteAt(e.clientX, e.clientY, editor.frame.n);
        if (sil && sil.px < 4) out.push(sil.ed);
        if (hit?.edge) out.push(hit.edge);
        // A point snap with no edge (a narrow face's centre, a fillet's virtual corner) may beat the edge beside it.
        else { const near = this.host.edgeNear?.(e.clientX, e.clientY); if (near) out.push(near.edge); }
        if (sil && !out.includes(sil.ed)) out.push(sil.ed);
        const sp = this.host.snapAt?.(e.clientX, e.clientY), data = this.host.viewer.parts[0]?.data;
        if (sp && data) {
          const near = (q?: V3) => !!q && Math.hypot(q[0] - sp.point[0], q[1] - sp.point[1], q[2] - sp.point[2]) < 1e-4 * (1 + Math.hypot(...sp.point));
          for (const x of data.edges) if (!out.includes(x) && (near(x.start) || near(x.end) || near(x.center) || near(x.mid))) out.push(x);
        }
        // With Select, another component in front of this part's edge takes the click.
        const seen: ModelEdge[] = editor.tool === "select" ? out.filter(q => { const px = this.coverPx(q, e.clientX, e.clientY); return px === null || this.linePx(q.pts!, e.clientX, e.clientY).px < px; }) : out;
        return [...seen, ...this.ctxEdgesAt(e.clientX, e.clientY, 8, false, reach)];
      },
      renamedDim: (from, to) => this.store!.change("Rename dimension", d => renameEverywhere(d, from, to)),
    }, sk, this.frameOf(sk));
    sketchPrefs(editor, loadPrefs());
    editor.onQuickSnap = () => this.renderQuick();
    editor.onForCons = () => { this.renderBar(); this.renderPanel(); };
    editor.onConvert = () => { this.renderBar(); this.renderPanel(); };
    this.mode = { kind: "sketch", id, editor, entry, isNew };
    document.getElementById("app")!.classList.add("sketching");
    this.renderAll();
    editor.statusHint();
    this.panelFocus();
    // Normal to the sketch, framing the model and the whole sketch, which may reach past the body (exam #96).
    const face = (f: Frame) => { if (turn && getPref("rotateToSketch")) this.host.viewer.viewFrom(new THREE.Vector3(...f.n), true, editor.sketchBox()); };
    // A frame known before the rebuild (standard plane, a sketch already built) turns the view at once: right
    // after start-up the rebuild waits seconds for the kernel to start, and drawing needs only the frame.
    const known = "std" in sk.plane ? STD_FRAMES[sk.plane.std] : this.last?.frames[sk.id];
    if (known) face(known);
    const viewSet = this.host.viewer.viewKey();
    await this.rebuild();
    const m = this.mode as Mode;
    if (m.kind === "sketch" && m.id === id) {
      const f = this.frameOf(sk);
      m.editor.setSketch(this.store!.feature(id) as SketchFeature, f);
      if (project?.length) m.editor.projectEdges(project);
      // Frame again with what the rebuild drew (the shown sketches count), unless the view was moved meanwhile;
      // the first rebuild of an opened part fits the view to the model, so turn back to the sketch then too.
      const v = this.host.viewer, away = v.viewDir().dot(new THREE.Vector3(...f.n)) > -0.9999;
      if (!known || !sameFrame(known, f) || away || v.viewKey() === viewSet) face(f);
    }
  }

  /**
   * Preselection (gap list M10): what was picked before a command fills it, for the commands the draft
   * builders leave empty: faces → fillet/chamfer (all their edges), draft (faces to draft when several),
   * offset surface, split, body commands (one face per body); a flat face → mirror plane; a straight edge or
   * a flat/round face → pattern direction or axis.
   */
  private preselect(draft: Feature, sel: { edge: EdgeInfo | null; face: number | null; faces: number[]; edges: EdgeInfo[] }) {
    const data = this.host.viewer.parts[0]?.data;
    if (!data) return;
    const faceIds = sel.faces.length ? sel.faces : sel.face != null && !sel.edges.length && !sel.edge ? [sel.face] : [];
    const refs = (ids: number[]) => ids.map(i => this.faceRef(i)).filter((r): r is FaceRef => !!r);
    const lineOf = (): LineRef | null => {
      const ed = sel.edge ?? (sel.edges.length === 1 ? sel.edges[0] : null);
      if (ed && (ed.type === "line" || ed.type === "circle" || ed.type === "arc")) { const r = this.refOfEdge(ed); if (r) return { edge: r }; }
      const fi = faceIds.length === 1 ? faceIds[0] : null, f = fi != null ? data.faces[fi] : undefined;
      if (fi != null && f && (f.type === "plane" || faceAxis(f))) { const r = this.faceRef(fi); if (r) return { face: r }; }
      const row = this.selected ? this.store?.feature(this.selected) : undefined;
      return !ed && !faceIds.length && row?.type === "axis" ? { axis: row.id } : null;
    };
    switch (draft.type) {
      case "fillet": case "chamfer": {
        if (draft.edges.length || !faceIds.length || ("mode" in draft && draft.mode === "vertex")) return;
        const seen = new Set<number>();
        for (const fi of faceIds) for (const ei of data.faces[fi]?.edges ?? []) {
          if (seen.has(ei)) continue;
          seen.add(ei);
          const ed = data.edges[ei], r = ed ? this.refOfEdge(ed) : null;
          if (r) draft.edges.push(r);
        }
        return;
      }
      case "draft": if (!draft.faces.length && sel.faces.length > 1) { draft.faces = refs(sel.faces); delete draft.plane; } return;
      case "offsurf": if (sel.faces.length > 1) draft.faces = refs(sel.faces); return;
      case "split": if (!draft.faces.length) draft.faces = refs(faceIds); return;
      case "mirror": {
        const row = this.selected;
        if (!draft.plane && !faceIds.length && row?.startsWith("std:")) draft.plane = { std: row.slice(4) as "XY" };
        else if (!draft.plane && !faceIds.length && row && this.store?.feature(row)?.type === "plane") draft.plane = { plane: row };
        if (draft.plane || faceIds.length !== 1 || data.faces[faceIds[0]]?.type !== "plane") return;
        const pr = this.planeOfFace(faceIds[0]);
        if (pr) draft.plane = pr;
        return;
      }
      case "lpattern": if (!draft.dir) { const l = lineOf(); if (l) draft.dir = l; } return;
      case "cpattern": if (!draft.axis) { const l = lineOf(); if (l) draft.axis = l; } return;
      case "delbody": case "movebody": case "scale": case "flex": case "intersect": case "bsplit": {
        if (draft.bodies.length || !faceIds.length) return;
        const keys = new Set<string>(), bodies = this.last?.bodies ?? [];
        const keyOf = (fi: number) => { let at = 0; for (const b of bodies) { const n = b.faces ?? 0; if (fi >= at && fi < at + n) return b.key; at += n; } return String(fi); };
        for (const fi of faceIds) {
          const k = keyOf(fi);
          if (keys.has(k)) continue;
          keys.add(k);
          const r = this.faceRef(fi);
          if (r) draft.bodies.push(r);
        }
        return;
      }
      case "combine": case "indent": {
        if (draft.main || !faceIds.length) return;
        const [first, ...rest] = refs(faceIds);
        if (first) { draft.main = first; draft.tools.push(...rest); }
        return;
      }
      default: return;
    }
  }

  /** Extrude / Cut / Revolve / Fillet / Chamfer: opens the property panel with a draft. */
  startFeature(type: "extrude" | "cut" | "revolve" | "fillet" | "chamfer" | "plane" | "axis" | "point" | "csys" | "shell" | "draft" | "mirror" | "lpattern" | "cpattern" | "spattern" | "tpattern" | "cvpattern" | "fpattern" | "hole" | "thread" | "helix" | "sweep" | "sweepcut" | "loft" | "loftcut" | "boundary" | "boundarycut" | "rib" | "split" | "combine" | "indent" | "intersect" | "bsplit" | "delbody" | "movebody" | "scale" | "flex" | "delface" | "moveface" | "dome" | "wrap" | "deform" | "heal" | "smbase" | "smloft" | "smflange" | "smhem" | "smbend" | "smjog" | "smcorner" | "smclosed" | "smrelief" | "smgusset" | "smcross" | "smvent" | "smcut" | "smconvert" | "sminsert" | "smform" | "smunfold" | "smfold" | "smmiter" | "smswept" | "smtabslot" | "smrip" | CurveTool | SurfTool | WeldTool) {
    if (!this.store) return;
    if (!this.settleOpen()) return;
    // Starting a feature from inside a sketch exits the sketch and uses it (FR-SK-004).
    this.afterSketch = null;
    const fromSketch = this.mode.kind === "sketch" ? this.mode.id : null;
    if (fromSketch) {
      this.ok();
      // a hole's position sketch hands back to the hole's panel: that one is settled too
      if (this.mode.kind === "feature") { this.draftStart = ""; if (!this.settleOpen()) return; }
      else this.selected = fromSketch;
    }
    // Pre-selected edges for fillet and chamfer (FR-SEL-006): the edge picked with Smart measure.
    const selEdge = (type === "fillet" || type === "chamfer") ? this.pickedEdge() : null;
    const threadEdge = type === "thread" ? this.pickedEdge() : null;
    const smEdge = type === "smflange" || type === "smhem" || type === "smcorner" || type === "smmiter" || type === "smswept" || type === "smtabslot" || type === "smrip" ? this.pickedEdge() : null;
    const pre = selEdge ? this.refOfEdge(selEdge) : null;
    // Ctrl+click selections (FR-SEL-007): every picked edge for fillet/chamfer, every picked face for face commands.
    const multi = this.multi;
    const multiEdges = (type === "fillet" || type === "chamfer") && multi?.edges.length ? multi.edges.map(ed => this.refOfEdge(ed)).filter((r): r is EdgeRef => !!r) : null;
    const multiFaces = multi?.faces.length ? multi.faces.map(f => this.faceRef(f)).filter((r): r is FaceRef => !!r) : null;
    // What was selected before the command, for the commands below that take it too (gap list M10).
    const preSel = { edge: this.pickedEdge(), face: this.pickedFace(), faces: multi?.faces.slice() ?? [], edges: multi?.edges.slice() ?? [] };
    this.multi = null;
    const preFace = type === "plane" ? this.pickedFace() : null;
    // Axis and point take a picked edge or face too.
    const refEdge = type === "axis" || type === "point" ? this.pickedEdge() : null;
    const refFace = type === "axis" || type === "point" ? this.pickedFace() : null;
    const csysEdge = type === "csys" ? this.pickedEdge() : null;
    const shellFace = type === "fpattern" || type === "shell" || type === "hole" || type === "draft" || type === "delface" || type === "moveface" || type === "dome" || type === "wrap" || type === "deform" || type === "offsurf" || type === "knit" || type === "thicken" || type === "replaceface" || type === "trimsurf" || type === "fillsurf" || type === "extendsurf" || type === "untrimsurf" ? this.pickedFace() : null;
    const weldFace = WELD_TOOL_SET.has(type) ? this.pickedFace() : null;
    const seedSel = this.pickedFeatures().filter(x => canSeed(this.store!.feature(x)));
    this.exitMode(false);
    const d = this.doc;
    const end = d.rollback ?? d.features.length;
    const sketches = d.features.slice(0, end).filter((f): f is SketchFeature => f.type === "sketch");
    const used = new Set(d.features.flatMap(f => (f.type === "extrude" || f.type === "revolve" ? [f.sketch] : [])));
    // A sketch holding only one line is an axis drawn on its own: never the profile picked for you (Andrey 2026-12-03).
    // Nor is one with only points: it places holes and patterns.
    const drawn = sketches.filter(hasCurves);
    const selSketch = this.selected ? sketches.find(s => s.id === this.selected) : undefined;
    const chosen = (this.selected && drawn.find(s => s.id === this.selected)) || [...drawn].reverse().find(s => !used.has(s.id) && !loneLine(s)) || [...drawn].reverse().find(s => !used.has(s.id));
    // Nothing to use (no sketch picked, every one already used): sketch the profile first on the picked face or a
    // plane the user picks, and the command carries on when the sketch is closed (it used to re-use the last
    // sketch, so Cut cut its own Extrude's profile through the whole part).
    if (!chosen && (type === "extrude" || type === "cut" || type === "revolve")) {
      this.startSketch(preSel.face);
      this.afterSketch = type;
      toast(t("Sketch the profile; the command goes on when you close the sketch."));
      return;
    }
    const pick = chosen;
    let draft: Feature;
    const id = uid("f_");
    if (type === "extrude" || type === "cut") {
      if (!pick) { toast(t("Draw a sketch first."), true); return; }
      const cut = type === "cut";
      draft = { id, type: "extrude", name: nextName(d, "extrude", cut), sketch: pick.id, op: cut ? "cut" : "boss", end: cut && this.last?.data ? "through" : "blind", depth: { v: 10 } } satisfies ExtrudeFeature;
      // A cut goes against the sketch normal, which suits a sketch on a face. From a plane beside the part that may
      // point away from it and cut nothing: when the whole body lies on the normal's side, start reversed (exam #24).
      if (cut && this.last?.data && this.host.viewer.parts.length) {
        const fr = this.frameOf(pick), b = this.host.viewer.computeBounds(), tol = 1e-6 * Math.max(1, b.getSize(new THREE.Vector3()).length());
        let lo = Infinity;
        for (let i = 0; i < 8; i++) lo = Math.min(lo, ((i & 1 ? b.max.x : b.min.x) - fr.o[0]) * fr.n[0] + ((i & 2 ? b.max.y : b.min.y) - fr.o[1]) * fr.n[1] + ((i & 4 ? b.max.z : b.min.z) - fr.o[2]) * fr.n[2]);
        if (lo > -tol && !b.isEmpty()) (draft as ExtrudeFeature).flip = true;
      }
    } else if (type === "revolve") {
      if (!pick) { toast(t("Draw a sketch first."), true); return; }
      // A sketch holding only one line is the axis, never the profile: the profile is then the latest sketch with one.
      const lone = loneLine(pick) ? pick : null;
      const prof = lone ? (sketches.filter(s => s !== lone && !loneLine(s) && profileOk(s) && !used.has(s.id)).at(-1) ?? sketches.filter(s => s !== lone && !loneLine(s) && profileOk(s)).at(-1) ?? pick) : pick;
      const rv: RevolveFeature = { id, type: "revolve", name: nextName(d, "revolve"), sketch: prof.id, op: "boss", axis: "", angle: { v: 2 * Math.PI } };
      this.autoAxis(rv, prof, end);
      if (lone && prof !== lone) { rv.axis = ""; rv.axisRef = { sk: { sketch: lone.id, ent: loneLine(lone)! } }; }
      draft = rv;
    } else if (type === "plane") {
      const selPlane = this.selected?.startsWith("std:") ? { std: this.selected.slice(4) as "XY" } : this.selected && this.store.feature(this.selected)?.type === "plane" ? { plane: this.selected } : null;
      const pre = (preFace != null ? this.planeOfFace(preFace) : null) ?? selPlane, base: PlaneRef = pre ?? { std: "XY" };
      this.planeFresh = pre ? null : id;
      this.planeTouched = null;
      this.planeCount = 1;
      draft = { id, type: "plane", name: nextName(d, "plane"), base, mode: "offset", offset: { v: 10 } } satisfies PlaneFeature;
    } else if (type === "axis") {
      const a: AxisFeature = { id, type: "axis", name: nextName(d, "axis"), mode: "edge" };
      const fr = refFace != null ? this.faceRef(refFace) : null;
      if (refEdge?.type === "line") a.edge = this.refOfEdge(refEdge) ?? undefined;
      else if (refEdge && (refEdge.type === "circle" || refEdge.type === "arc")) a.edge = this.refOfEdge(refEdge) ?? undefined;
      else if (fr && faceAxis(this.host.viewer.parts[0]?.data.faces[refFace!])) { a.mode = "cylinder"; a.face = fr; }
      draft = a;
    } else if (type === "point") {
      const pt: PointFeature = { id, type: "point", name: nextName(d, "point"), mode: "vertex" };
      if (refEdge) { pt.edge = this.refOfEdge(refEdge) ?? undefined; pt.mode = refEdge.type === "circle" || refEdge.type === "arc" ? "centre" : "mid"; }
      else if (refFace != null) { const fr = this.faceRef(refFace); if (fr) { pt.mode = "face"; pt.face = fr; } }
      draft = pt;
    } else if (type === "csys") {
      const cs: CsysFeature = { id, type: "csys", name: nextName(d, "csys") };
      // A picked straight edge: the origin at its start, X along it.
      const er = csysEdge?.type === "line" ? this.refOfEdge(csysEdge) : null;
      if (er && csysEdge) { 
        cs.origin = { edge: er, at: csysEdge.start };
        // an edge along Z gives the Z axis: as X it would lie along the Z the panel starts with
        const d3 = csysEdge.start.map((q, i) => csysEdge.end[i] - q), len = Math.hypot(...d3);
        if (Math.abs(d3[2]) > 0.999 * len) cs.z = { edge: er }; else cs.x = { edge: er };
      }
      draft = cs;
    } else if (type === "hole") {
      if (!this.last?.data) { toast(t("There is no body yet."), true); return; }
      const h: HoleFeature = { id, type: "hole", name: nextName(d, "hole"), pts: [], kind: "simple", size: "M6", fit: "normal", diameter: { v: 6.6 }, end: "through", depth: { v: 10 } };
      const fid = shellFace;
      const face = fid != null ? this.host.viewer.parts[0]?.data.faces[fid] : undefined;
      if (fid != null && face?.type === "plane") { const pr = this.planeOfFace(fid); if (pr) h.plane = pr; }
      // A sketch with points selected first places the holes (Hole command on existing sketch points).
      const psk = this.selected ? this.store!.feature(this.selected) : undefined;
      if (psk?.type === "sketch" && hasHolePoints(psk)) { h.sketch = psk.id; syncHole(d, h); }
      else if (psk?.type === "sketch") toast(t("{name} has no points for holes. Pick a face, or add points to the sketch.", { name: featureLabel(psk.name) }), "warn");
      else if (!h.plane) {
        // A sketch of points drawn just before, used by nothing yet: made for this hole, as Extrude takes the last profile.
        const last = d.features.slice(0, d.rollback ?? d.features.length).at(-1);
        if (last?.type === "sketch" && !last.suppressed && hasHolePoints(last) && last.ents.every(e => e.t === "point" || e.cons)) { h.sketch = last.id; syncHole(d, h); }
      }
      draft = h;
    } else if (type === "thread") {
      if (!this.last?.data) { toast(t("There is no body yet."), true); return; }
      const th: ThreadFeature = { id, type: "thread", name: nextName(d, "thread"), diameter: { v: 6 }, length: { v: 10 }, upToEnd: true };
      if (threadEdge) this.setThreadEdge(th, threadEdge);
      draft = th;
    } else if (type === "heal") {
      if (!this.last?.data) { toast(t("There is no body yet."), true); return; }
      draft = { id, type: "heal", name: nextName(d, "heal"), tol: { v: 0.01 } } satisfies HealFeature;
    } else if (type === "combine" || type === "indent" || type === "intersect" || type === "bsplit" || type === "delbody" || type === "movebody" || type === "scale" || type === "flex") {
      if (!this.last?.data) { toast(t("There is no body yet."), true); return; }
      const nm = nextName(d, type);
      draft = type === "intersect" ? { id, type, name: nm, bodies: [], exclude: [] } satisfies IntersectFeature
        : type === "combine" ? { id, type, name: nm, op: "add", tools: [] } satisfies CombineFeature
        : type === "indent" ? { id, type, name: nm, tools: [], thickness: { v: 2 }, clearance: { v: 0 } } satisfies IndentFeature
        : type === "bsplit" ? { id, type, name: nm, bodies: [] } satisfies SplitBodyFeature
        : type === "delbody" ? { id, type, name: nm, bodies: [] } satisfies DeleteBodyFeature
        : type === "scale" ? { id, type, name: nm, bodies: [], about: "centroid", factor: { v: 1 } } satisfies ScaleFeature
        : type === "flex" ? { id, type, name: nm, bodies: [], kind: "bend", axis: this.longAxis(), angle: { v: Math.PI / 2 } } satisfies FlexFeature
        : { id, type, name: nm, bodies: [], dx: { v: 0 }, dy: { v: 0 }, dz: { v: 0 } } satisfies MoveBodyFeature;
    } else if (type === "wrap") {
      if (!this.last?.data) { toast(t("There is no body yet."), true); return; }
      // The selected closed sketch, else the last unused one; the picked round face (a CAD app: sketch, then Wrap).
      const sel = this.selected ? sketches.find(s => s.id === this.selected && sketchProfileOk(s)) : undefined;
      const sk = sel ?? sketches.filter(s => !used.has(s.id) && sketchProfileOk(s)).at(-1);
      const fr = shellFace != null && this.host.viewer.parts[0]?.data.faces[shellFace]?.type === "cylinder" ? this.faceRef(shellFace) : null;
      draft = { id, type: "wrap", name: nextName(d, "wrap"), sketch: sk?.id ?? "", kind: "emboss", depth: { v: 1 }, ...(fr ? { face: fr } : {}) } satisfies WrapFeature;
    } else if (type === "deform") {
      if (!this.last?.data) { toast(t("There is no body yet."), true); return; }
      // The face picked before the command and the point on it (its middle); else the panel asks for a click.
      const fr = shellFace != null ? this.faceRef(shellFace) : null;
      const box = this.last?.props?.box;
      const diag = box ? Math.hypot(box[1][0] - box[0][0], box[1][1] - box[0][1], box[1][2] - box[0][2]) : 40;
      const nice = (v: number) => { const e = 10 ** Math.floor(Math.log10(Math.max(v, 1e-6))); return Math.round(v / e) * e; };
      draft = { id, type: "deform", name: nextName(d, "deform"), kind: "point", ...(fr?.hint ? { face: fr, at: fr.hint } : {}), distance: { v: nice(diag / 20) }, radius: { v: nice(diag / 4) } } satisfies DeformFeature;
    } else if (type === "split") {
      if (!this.last?.data) { toast(t("There is no body yet."), true); return; }
      const hasCurves = (s: SketchFeature) => s.ents.some(e => !e.cons && e.t !== "point");
      const sel = this.selected ? sketches.find(s => s.id === this.selected && hasCurves(s)) : undefined;
      const sk = sel ?? sketches.filter(s => !used.has(s.id) && hasCurves(s)).at(-1);
      draft = { id, type: "split", name: nextName(d, "split"), sketch: sk?.id ?? "", faces: [] } satisfies SplitFeature;
    } else if (type === "rib") {
      if (!this.last?.data) { toast(t("There is no body yet."), true); return; }
      // The selected open sketch, else the last unused one (a CAD app: sketch the rib line, then Rib).
      const sel = this.selected ? sketches.find(s => s.id === this.selected && sketchOpenOk(s)) : undefined;
      const sk = sel ?? sketches.filter(s => !used.has(s.id) && sketchOpenOk(s)).at(-1);
      draft = { id, type: "rib", name: nextName(d, "rib"), sketch: sk?.id ?? "", thickness: { v: 5 }, side: "mid", dir: "parallel" } satisfies RibFeature;
    } else if (type === "smbase" || type === "smloft" || type === "smflange" || type === "smhem" || type === "smbend" || type === "smjog" || type === "smcorner" || type === "smclosed" || type === "smrelief" || type === "smgusset" || type === "smcross" || type === "smvent" || type === "smcut" || type === "smconvert" || type === "sminsert" || type === "smform" || type === "smunfold" || type === "smfold" || type === "smmiter" || type === "smswept" || type === "smtabslot" || type === "smrip") {
      // Sheet metal (FR-FT-120): src/sheetmetal/ui.ts makes the draft.
      const smFace = type === "smtabslot" || type === "smconvert" || type === "sminsert" || type === "smclosed" || type === "smgusset" || type === "smcross" || type === "smform" || type === "smunfold" || type === "smfold" ? this.pickedFace() : null;
      const sm = smDraft(type, { id, doc: d, sketches, used, selected: this.selected, name: ty => nextName(d, ty), edge: smEdge ? this.refOfEdge(smEdge) : null, face: smFace != null ? this.faceRef(smFace) : null, hasBody: !!this.last?.data, sheet: this.last?.sheet });
      if (typeof sm === "string") { toast(sm, true); return; }
      draft = sm;
    } else if (type === "sketch3d") {
      draft = { id, type: "sketch3d", name: nextName(d, "sketch3d"), pts: [], segs: [], rels: [], dims: [] } satisfies Sketch3dFeature;
      this.sk3 = { id, tool: "line", plane: "XY", anchor: null, spline: null, sel: [] };
    } else if (type === "xyzcurve" || type === "compcurve" || type === "projcurve") {
      const cf: CurveFeature = { id, type: "curve", name: nextName(d, "curve"), kind: type === "xyzcurve" ? "xyz" : type === "compcurve" ? "composite" : "projected" };
      if (cf.kind === "xyz") cf.pts = [[0, 0, 0], [20, 10, 20], [40, 0, 40]];
      else if (cf.kind === "composite") {
        if (!this.last?.data) { toast(t("There is no body yet."), true); return; }
        const ed = this.pickedEdge(), r = ed ? this.refOfEdge(ed) : null;
        cf.edges = r ? [r] : [];
      } else {
        if (!this.last?.data) { toast(t("There is no body yet."), true); return; }
        // The selected sketch with one chain of curves, else the last unused one.
        const chain = (s: SketchFeature) => !sketchPath(s).error;
        const sel = this.selected ? sketches.find(s => s.id === this.selected && chain(s)) : undefined;
        const sk = sel ?? sketches.filter(s => !used.has(s.id) && !d.features.some(g => absorbs(g, s.id)) && chain(s)).at(-1);
        cf.sketch = sk?.id ?? ""; cf.faces = [];
      }
      draft = cf;
    } else if (type === "helix" || type === "sweep" || type === "sweepcut" || type === "loft" || type === "loftcut" || type === "boundary" || type === "boundarycut") {
      const p3 = this.p3Draft(type, id, sketches, used);
      if (!p3) return;
      draft = p3;
    } else if (WELD_TOOL_SET.has(type)) {
      // Weldments (FR-FT-121).
      const wf = weldDraft(this.weldCtx(end), type as WeldTool, id, nextName(d, type as WeldTool), weldFace);
      if (!wf) return;
      draft = wf;
    } else if (SURF_TYPES.has(type)) {
      const sf = this.surfDraft(type as SurfTool, id, sketches, used, shellFace);
      if (!sf) return;
      draft = sf;
    } else if (type === "draft") {
      if (!this.last?.data) { toast(t("There is no body yet."), true); return; }
      // CAD app order: the neutral plane first (a picked flat face), then the faces to draft.
      const dr: DraftFeature = { id, type: "draft", name: nextName(d, "draft"), faces: [], angle: { v: Math.PI / 180 } };
      const face = shellFace != null ? this.host.viewer.parts[0]?.data.faces[shellFace] : undefined;
      if (shellFace != null && face?.type === "plane") { const pr = this.planeOfFace(shellFace); if (pr) dr.plane = pr; }
      draft = dr;
    } else if (type === "shell" || type === "mirror" || type === "lpattern" || type === "cpattern" || type === "spattern" || type === "tpattern" || type === "cvpattern" || type === "fpattern" || type === "delface" || type === "moveface" || type === "dome") {
      if (!this.last?.data) { toast(t("There is no body yet."), true); return; }
      const seeds = seedSel;
      if (type === "delface" || type === "moveface" || type === "dome") {
        const fr = shellFace != null ? this.faceRef(shellFace) : null;
        const fs = multiFaces ?? (fr ? [fr] : []);
        draft = type === "delface" ? { id, type, name: nextName(d, type), faces: fs } satisfies DeleteFaceFeature
          : type === "dome" ? { id, type, name: nextName(d, type), faces: fs, distance: { v: 5 } } satisfies DomeFeature
          : { id, type, name: nextName(d, type), faces: fs, distance: { v: 5 } } satisfies MoveFaceFeature;
      } else if (type === "shell") {
        const fr = shellFace != null ? this.faceRef(shellFace) : null;
        draft = { id, type: "shell", name: nextName(d, "shell"), thickness: { v: 2 }, faces: multiFaces ?? (fr ? [fr] : []) } satisfies ShellFeature;
      } else if (type === "mirror") draft = { id, type: "mirror", name: nextName(d, "mirror"), features: seeds } satisfies MirrorFeature;
      else if (type === "lpattern") draft = { id, type: "lpattern", name: nextName(d, "lpattern"), features: seeds, spacing: { v: 10 }, count: 3 } satisfies LinearPatternFeature;
      else if (type === "cvpattern") {
        // Curve driven: the last sketch, helix or curve feature that makes one chain is offered as the curve.
        const path = [...d.features.slice(0, end).filter(x => x !== selSketch), ...(selSketch ? [selSketch] : [])].reverse().find(x => (x.type === "sketch" && !freePoints(x).length && x.ents.some(e => e.t !== "point" && !("ref" in e && e.ref))) || x.type === "helix" || x.type === "curve" || x.type === "sketch3d");
        const pth: SweepPath | undefined = !path ? undefined : path.type === "sketch" ? { sketch: path.id } : path.type === "helix" ? { helix: path.id } : { curve: path.id };
        draft = { id, type: "spattern", name: nextName(d, "spattern").replace("SketchPattern", "CurvePattern"), features: seeds, src: "curve", count: 4, spacing: { v: 10 }, align: true, ...(pth ? { path: pth } : {}) } satisfies SketchPatternFeature;
      }
      else if (type === "fpattern") {
        // Fill pattern: a face picked before the command is the region when it is flat.
        const flat = shellFace != null && this.host.viewer.parts[0]?.data.faces[shellFace]?.type === "plane" ? this.faceRef(shellFace) : null;
        draft = { id, type: "spattern", name: nextName(d, "spattern").replace("SketchPattern", "FillPattern"), features: seeds, src: "fill", layout: "square", spacing: { v: 10 }, spacing2: { v: 10 }, stagger: { v: Math.PI / 3 }, angle: { v: 0 }, margin: { v: 0 }, ...(flat ? { region: flat } : {}) } satisfies SketchPatternFeature;
      }
      else if (type === "spattern" || type === "tpattern") {
        // Sketch-driven: the last sketch with free points; table-driven: two rows to start from.
        const sk = type === "spattern" ? [...d.features.slice(0, end).filter(x => x !== selSketch), ...(selSketch ? [selSketch] : [])].reverse().find(x => x.type === "sketch" && freePoints(x).length) : undefined;
        draft = type === "spattern" ? { id, type: "spattern", name: nextName(d, "spattern"), features: seeds, src: "sketch", ...(sk ? { sketch: sk.id } : {}) } satisfies SketchPatternFeature
          : { id, type: "spattern", name: nextName(d, "spattern").replace("SketchPattern", "TablePattern"), features: seeds, src: "table", table: [{ x: { v: 20 }, y: { v: 0 } }, { x: { v: 40 }, y: { v: 0 } }] } satisfies SketchPatternFeature;
      }
      else draft = { id, type: "cpattern", name: nextName(d, "cpattern"), features: seeds, count: 4, angle: { v: 2 * Math.PI }, equal: true } satisfies CircularPatternFeature;
    } else {
      if (!this.last?.data) { toast(t("There is no body yet."), true); return; }
      draft = type === "fillet"
        ? { id, type: "fillet", name: nextName(d, "fillet"), radius: { v: 2 }, edges: [] } satisfies FilletFeature
        : { id, type: "chamfer", name: nextName(d, "chamfer"), distance: { v: 1 }, edges: [] } satisfies ChamferFeature;
      if (multiEdges?.length) (draft as FilletFeature).edges = multiEdges;
      else if (pre) (draft as FilletFeature).edges = [pre];
    }
    this.preselect(draft, preSel);
    if (selSketch && !fromSketch) this.leftOut(selSketch, draft);
    this.recallOptions(type, draft);
    // An open chain can only make a wall (a CAD app turns Thin on by itself).
    if ((draft.type === "extrude" || draft.type === "revolve") && pick?.type === "sketch" && !draft.thin && openProfile(pick, draft.type === "revolve" ? draft.axis || undefined : undefined)) draft.thin = { t: { v: 2 }, mode: "inside" };
    // The flat pattern stays last (a CAD app): new features go in before it.
    const index = d.features[end - 1]?.type === "smflat" ? end - 1 : end;
    const focus: Focus | undefined = type === "plane" ? (this.planeFresh ? "base" : "pr1") : type === "shell" || type === "delface" || type === "moveface" || type === "dome" || type === "offsurf" || (type === "wrap" && !(draft as WrapFeature).face) || (type === "deform" && !(draft as DeformFeature).face) ? "faces" : type === "trimsurf" ? ((draft as TrimSurfFeature).surface ? "ttool" : "tsurf") : type === "draft" ? ((draft as DraftFeature).plane ? "faces" : "nplane") : type === "hole" ? ((draft as HoleFeature).plane ? "pts" : "hplane")
      : type === "mirror" ? "mplane"
      : type === "lpattern" || type === "cpattern" ? ((draft as CopyFeature).features.length ? "dir" : "seeds")
      : type === "spattern" ? ((draft as SketchPatternFeature).sketch || (draft as CopyFeature).features.length ? "seeds" : "psketch")
      : type === "tpattern" ? "seeds"
      : type === "fpattern" ? (!(draft as CopyFeature).features.length ? "seeds" : (draft as SketchPatternFeature).region ? "skip" : "fregion")
      : type === "cvpattern" ? ((draft as SketchPatternFeature).path && (draft as CopyFeature).features.length ? "skip" : (draft as CopyFeature).features.length ? "cpath" : "seeds")
      : type === "csys" ? ((draft as CsysFeature).origin ? "cz" : "origin")
      : type === "combine" || type === "indent" ? ((draft as CombineFeature).main ? "bodies" : "main") : type === "bsplit" ? "mplane" : type === "delbody" || type === "movebody" || type === "scale" || type === "flex" || type === "intersect" ? "bodies"
      : WELD_TOOL_SET.has(type) ? weldFocus(draft) as Focus | undefined : undefined;
    this.mode = { kind: "feature", draft, index, isNew: true, focus: this.openFocus(draft, focus) };
    this.draftStart = JSON.stringify(draft);
    this.flowWas.set(this.mode, this.boxFlow(draft).filter(b => b.filled).map(b => b.focus).join(","));
    this.host.clearPick();
    this.renderAll();
    this.panelFocus();
    if (draft.type === "extrude" || draft.type === "revolve") {
      // The cursor starts in Depth (or Angle), so a typed size goes there (a CAD app; exam #7).
      const inp = $("#mc-pm").querySelector<HTMLInputElement>("input[data-num=depth], input[data-num=angle]");
      if (inp) { inp.focus(); inp.select(); }
      // Seen straight on, an extrude shows no depth: turn to the three-quarter view on the sketch's side (exam #8).
      const sk = draft.type === "extrude" ? this.store.feature(draft.sketch) : undefined;
      if (sk?.type === "sketch" && getPref("rotateToSketch")) {
        const n = new THREE.Vector3(...this.frameOf(sk).n), v = this.host.viewer, look = v.camera.position.clone().sub(v.controls.target).normalize();
        if (Math.abs(look.dot(n)) > 0.985) {
          let best = new THREE.Vector3(1, -1, 0.8), top = -Infinity;
          for (const z of [0.8, -0.8]) for (const [x, y] of [[1, -1], [-1, -1], [1, 1], [-1, 1]]) {
            const c = new THREE.Vector3(x, y, z), d = c.clone().normalize().dot(n) * Math.sign(look.dot(n) || 1);
            if (d > top + 1e-9) { top = d; best = c; }
          }
          v.viewFrom(best);
        }
      }
    }
    void this.rebuild();
  }

  /** A sketch picked for a command that has no use for it: said, with the panel's step telling what it needs instead. */
  private leftOut(sk: SketchFeature, draft: Feature) {
    if (!SKETCH_TAKERS.has(draft.type) || (draft.type === "spattern" && draft.src !== "sketch" && draft.src !== "curve") || (draft.type === "curve" && draft.kind !== "projected")) return;
    if (JSON.stringify(draft).includes(`"${sk.id}"`)) return;
    toast(t("{name} does not fit this command, so it was left out.", { name: featureLabel(sk.name) }), "warn");
  }

  /**
   * New helix, sweep or loft (FRS 9.9) with sensible picks: a helix on the selected (or last) sketch with a
   * circle; a sweep along the last helix or a path sketch, with the last unused closed sketch as its
   * profile (else a circular profile); a loft through the last two unused sketches.
   */
  private p3Draft(type: "helix" | "sweep" | "sweepcut" | "loft" | "loftcut" | "boundary" | "boundarycut", id: string, sketches: SketchFeature[], used: Set<string>): Feature | null {
    const d = this.doc;
    const end = d.rollback ?? d.features.length;
    const sel = this.selected ? sketches.find(s => s.id === this.selected) : undefined;
    const closed = (s: SketchFeature) => !sketchProfile(s).error;
    if (type === "helix") {
      const withCircle = sketches.filter(s => s.ents.some(e => e.t === "circle"));
      const sk = (sel && withCircle.includes(sel) ? sel : null) ?? withCircle.at(-1);
      if (!sk) { toast(t("Draw a sketch with a circle first: the helix starts on it."), true); return null; }
      return { id, type: "helix", name: nextName(d, "helix"), sketch: sk.id, mode: "pitchRev", pitch: { v: 5 }, revs: { v: 4 }, height: { v: 20 } } satisfies HelixFeature;
    }
    const cut = type === "sweepcut" || type === "loftcut" || type === "boundarycut";
    if (cut && !this.last?.data) { toast(t("There is no body yet."), true); return null; }
    const free = sketches.filter(s => !used.has(s.id) && !d.features.some(g => (g.type === "sweep" && (g.profile === s.id || (g.path && "sketch" in g.path && g.path.sketch === s.id))) || (g.type === "loft" && g.profiles.includes(s.id)) || (g.type === "helix" && g.sketch === s.id)));
    if (type === "loft" || type === "loftcut") {
      const profs = free.filter(closed).slice(-2);
      return { id, type: "loft", name: nextName(d, "loft", cut), op: cut ? "cut" : "boss", profiles: profs.map(s => s.id) } satisfies LoftFeature;
    }
    if (type === "boundary" || type === "boundarycut") {
      // Boundary Boss/Cut (FRS 2.3): the last two closed sketches across, the curves made since them along.
      const profs = free.filter(closed).slice(-2);
      const at = profs.length ? Math.max(...profs.map(s => d.features.indexOf(s))) : -1;
      const along = d.features.slice(0, end).filter((g, i) => (g.type === "curve" || g.type === "sketch3d" || (g.type === "sketch" && !closed(g) && hasCurves(g) && !used.has(g.id))) && !g.suppressed && (i > at || profs.length < 2));
      const guides = along.map(g => g.type === "sketch" ? { sketch: g.id } : { curve: g.id });
      return { id, type: "loft", name: nextName(d, "loft", cut, cut ? "Cut-Boundary" : "Boundary-Boss"), op: cut ? "cut" : "boss", boundary: true, profiles: profs.map(s => s.id), ...(guides.length ? { guides } : {}) } satisfies LoftFeature;
    }
    // The last helix or 3D curve is the likely path (FR-FT-083/085).
    const helix = d.features.slice(0, end).filter(f => (f.type === "helix" || f.type === "curve" || f.type === "sketch3d") && !f.suppressed).at(-1);
    const profile = (sel && closed(sel) ? sel : null) ?? free.filter(closed).at(-1);
    const pathSk = free.filter(s => s !== profile && !closed(s) && hasCurves(s)).at(-1);
    const sw: SweepFeature = { id, type: "sweep", name: nextName(d, "sweep", cut), op: cut ? "cut" : "boss" };
    if (helix) sw.path = helix.type === "helix" ? { helix: helix.id } : { curve: helix.id }; else if (pathSk) sw.path = { sketch: pathSk.id };
    if (profile && !(helix?.type === "helix" && profile.id === helix.sketch)) sw.profile = profile.id; else sw.circular = { v: 2 };
    return sw;
  }

  editFeature(id: string) {
    const i = this.doc.features.findIndex(f => f.id === id);
    const f = this.doc.features[i];
    if (!f) return;
    if (this.isFrozen(id)) { this.frozenToast(); return; }
    if (f.type === "sketch") { void this.editSketch(id); return; }
    if (f.type === "custom") { void this.editCustom(f); return; }
    if (f.type === "route") { toast(t("A route's size and bends are set in its assembly: right-click the route there and choose Edit route. To move its corners, edit the Path1 sketch here.")); return; }
    this.exitMode(false);
    const draft = structuredClone(f);
    if (draft.type === "sketch3d") this.sk3 = { id: draft.id, tool: null, plane: "XY", anchor: null, spline: null, sel: [] };
    this.mode = { kind: "feature", draft, index: i, isNew: false, focus: this.openFocus(draft, undefined) };
    this.draftStart = JSON.stringify(draft);
    if (!this.mode.focus) delete this.mode.focus;
    this.flowWas.set(this.mode, this.boxFlow(draft).filter(b => b.filled).map(b => b.focus).join(","));
    this.host.clearPick();
    this.renderAll();
    this.panelFocus();
    void this.rebuild();
  }

  /** ✓: keeps the sketch or the feature. */
  /** The open feature's draft as its panel opened it: a panel left as it opened holds nothing to lose. */
  private draftStart = "";

  /**
   * Another command while a feature's panel is open (walkthrough WT2: the hole was lost when Fillet was
   * clicked): a panel left as it opened just closes; one with picks or values is applied as ✓ would, and
   * says so; one that is not ready keeps its panel and says what is missing (ok's own message).
   */
  private settleOpen(): boolean {
    const m = this.mode;
    if (m.kind !== "feature" || m.instant) return true;
    if (JSON.stringify(m.draft) === this.draftStart) return true;
    const name = m.draft.name, isNew = m.isNew;
    this.ok();
    if (this.mode.kind === "feature") return false;
    toast(t(isNew ? "{name} added." : "{name} changed.", { name }), "success");
    return true;
  }

  ok(repeat = false) {
    const m = this.mode;
    // ✓ tried on a command that still lacks something: from now on the panel says it as an error.
    if (m.kind === "feature" && m.isNew && !m.tried) { m.tried = true; queueMicrotask(() => { if (this.mode === m) this.renderPanel(); }); }
    if (m.kind === "sketch") {
      // Picks waiting in Convert entities go in, as the sketch's ✓ would in other CAD apps.
      if (m.editor.tool === "convert" && m.editor.converting?.items.length) m.editor.convertOk();
      // So does the offset shown; one that cannot be made keeps the sketch open and says why.
      if (m.editor.offsetting?.ids.size && !m.editor.offsetOk()) return;
      if (m.editor.sk.editBlock) m.editor.finishEditBlock();
      const sk = this.store!.feature(m.id);
      const park = this.holeParked?.sketch === m.id ? this.holeParked : null;
      // Positions are part of the Hole command: ✓ finishes the hole itself. With no point yet it says so and stays.
      if (park && !hasHolePoints(sk) && !park.draft.spots?.length) { this.holeMissed = true; this.renderPanel(); return; }
      this.exitMode(true);
      if (sk) this.store!.collapse(this.sketchMark, m.isNew ? `Add ${sk.name}` : `Edit ${sk.name}`);
      if (park) {
        const st = this.last?.statuses.find(x => x.id === park.draft.id);
        this.resumeHole(park);
        // A hole the preview shows failing stays open with the reason, as any other feature does.
        if (!st || st.ok) this.ok(repeat);
        return;
      }
      this.renderBar();
      void this.rebuild();
      // Extrude/Cut/Revolve started with no sketch to use: the new sketch goes straight into it, as in other CAD apps.
      const then = this.afterSketch;
      this.afterSketch = null;
      if (then && sk && m.isNew) { this.selected = sk.id; this.startFeature(then); }
      return;
    }
    if (m.kind === "plane" && m.edit) {
      const { id, plane, xAxis } = m.edit;
      this.mode = { kind: "none" };
      this.store!.change("Edit sketch plane", d => {
        const f = d.features.find(x => x.id === id);
        if (f?.type !== "sketch") return;
        f.plane = plane;
        if (xAxis) f.xAxis = xAxis; else delete f.xAxis;
      });
      this.clearDecor();
      this.renderAll();
      void this.rebuild();
      return;
    }
    if (m.kind === "plane") { toast(t("Pick a plane or a flat face for the sketch.")); return; }
    if (m.kind === "cfg") { this.mode = { kind: "none" }; this.renderAll(); return; }
    if (m.kind === "eq") {
      const names = new Set<string>();
      for (const v of m.draft) {
        if (!validVarName(v.name)) { toast(t("“{name}” is not a valid name: use letters, digits and _ , starting with a letter.", { name: v.name }), true); return; }
        if (names.has(v.name)) { toast(t("Two variables are called “{name}”.", { name: v.name }), true); return; }
        names.add(v.name);
      }
      const errs = evalVars({ ...this.doc, vars: m.draft }, units.current).errors;
      const bad = Object.entries(errs)[0];
      if (bad) { toast(`${bad[0]}: ${t(bad[1].key, bad[1].params)}`, true); return; }
      const dr = m.draft;
      this.mode = { kind: "none" };
      this.store!.change("Equations", d => { if (dr.length) d.vars = dr; else delete d.vars; });
      this.renderAll();
      void this.rebuild();
      return;
    }
    if (m.kind === "props") {
      const dr = m.draft;
      this.mode = { kind: "none" };
      this.store!.change("Properties", d => { d.name = dr.name; d.props = dr.props; d.material = dr.material; d.color = dr.color; if (!dr.material) delete d.material; if (!dr.color) delete d.color; if (dr.massOverride) d.massOverride = dr.massOverride; else delete d.massOverride; });
      this.renderAll();
      void this.rebuild();
      return;
    }
    if (m.kind !== "feature") return;
    const f = m.draft;
    if ((f.type === "fillet" || f.type === "chamfer") && !roundReady(f)) { this.missing(m, t(f.type === "fillet" && f.kind === "full" ? "Pick side face set 1, the centre face set and side face set 2." : f.type === "fillet" && f.kind === "face" ? "Pick the faces of face set 1 and face set 2." : f.type === "chamfer" && f.mode === "vertex" ? "Pick at least one vertex." : "Pick at least one edge.")); return; }
    if (f.type === "revolve" && !f.axis && !f.axisRef) { this.missing(m, t("Pick the axis: a line of a sketch, a straight edge or an axis.")); return; }
    if (f.type === "revolve" && f.end === "upto" && !f.upTo) { this.missing(m, t("Pick the face or plane the revolve goes up to.")); return; }
    if (f.type === "extrude" && (f.end === "upto" || f.end === "offset") && !f.upTo) { this.missing(m, t("Pick the face or plane the extrusion goes up to.")); return; }
    if (f.type === "extrude" && f.end === "vertex" && !f.upToVertex) { this.missing(m, t("Pick the vertex the extrusion goes up to.")); return; }
    if (f.type === "extrude" && ((f.start === "surface" && !f.startRef) || (f.start === "vertex" && !f.startVertex))) { this.missing(m, t("Pick where the extrusion starts.")); return; }
    if (f.type === "axis" && !(f.mode === "edge" ? f.edge : f.mode === "cylinder" ? f.face : (f.planes?.length ?? 0) >= 2)) { this.missing(m, t(f.mode === "planes" ? "Pick two planes or flat faces." : f.mode === "edge" ? "Pick a straight edge." : "Pick a cylindrical or conical face.")); return; }
    if (f.type === "thread" && !f.edge) { this.missing(m, t("Pick a round edge of a cylinder.")); return; }
    if (f.type === "hole" && f.end === "upto" && !f.upTo) { this.missing(m, t("Pick the face or plane the hole goes up to.")); return; }
    if (f.type === "extrude" && f.end === "body" && !f.upToBody) { this.missing(m, t("Pick the body the extrusion goes up to.")); return; }
    if (f.type === "extrude" && dir2Apart(f)) {
      const e2 = f.end2;
      if ((e2 === "upto" || e2 === "offset") && !f.upTo2) { this.missing(m, t("Pick the face or plane direction 2 goes up to.")); return; }
      if (e2 === "vertex" && !f.upToVertex2) { this.missing(m, t("Pick the vertex direction 2 goes up to.")); return; }
      if (e2 === "body" && !f.upToBody2) { this.missing(m, t("Pick the body direction 2 goes up to.")); return; }
    }
    if (f.type === "hole" && (!f.plane || !holeCount(f))) { this.missing(m, t(f.plane ? "Click on the face to place the holes." : "Pick a flat face or a plane for the holes.")); return; }
    if (f.type === "mirror" && !f.plane) { this.missing(m, t("Pick a plane or a flat face to mirror about.")); return; }
    if ((f.type === "lpattern" || f.type === "cpattern" || f.type === "spattern") && (f.copy ?? "features") === "features" && !f.features.length) { this.missing(m, t("Pick the features to copy.")); return; }
    if (isCopy(f) && f.copy === "faces" && !f.faces?.length) { this.missing(m, t("Pick the faces to copy.")); return; }
    if (isCopy(f) && f.copy === "bodies" && !f.bodies?.length) { this.missing(m, t("Pick the bodies to copy.")); return; }
    if (f.type === "spattern" && f.src === "sketch" && !f.sketch) { this.missing(m, t("Pick a sketch with points.")); return; }
    if (f.type === "spattern" && f.src === "fill" && !f.region) { this.missing(m, t("Pick the flat face to fill.")); return; }
    if (f.type === "spattern" && f.src === "curve" && !f.path) { this.missing(m, t("Pick the curve to follow: a sketch, a helix or a curve.")); return; }
    if (f.type === "spattern" && f.src === "table" && !f.table?.length) { this.missing(m, t("Add table rows with offsets other than 0, 0.")); return; }
    if (f.type === "lpattern" && !f.dir) { this.missing(m, t("Pick a direction: an edge, a face or an axis.")); return; }
    if (f.type === "cpattern" && !f.axis) { this.missing(m, t("Pick an axis: a round edge or face, a straight edge or a reference axis.")); return; }
    if ((f.type === "sweep" || f.type === "sweepsurf") && !f.path) { this.missing(m, t("Pick a path: a sketch, a helix or a curve.")); return; }
    if (f.type === "sweepsurf" && !f.profile) { this.missing(m, t("Pick a profile sketch.")); return; }
    if (f.type === "sketch3d" && !f.segs.length) { this.missing(m, t("Draw at least one line or spline.")); return; }
    if (f.type === "curve" && f.kind === "xyz" && (f.pts?.length ?? 0) < 2) { this.missing(m, t("A curve needs at least two different points.")); return; }
    if (f.type === "curve" && f.kind === "composite" && !f.edges?.length) { this.missing(m, t("Pick the edges to join.")); return; }
    if (f.type === "curve" && f.kind === "projected" && !f.sketch) { this.missing(m, t("Pick a sketch to project.")); return; }
    if (f.type === "sweep" && !f.profile && !f.circular) { this.missing(m, t("Pick a profile sketch, or use a circular profile.")); return; }
    if (f.type === "combine" && (!f.main || !f.tools.length)) { this.missing(m, t("Pick the main body and at least one other body.")); return; }
    if (f.type === "indent" && (!f.main || !f.tools.length)) { this.missing(m, t("Pick the target body and at least one tool body.")); return; }
    if (f.type === "bsplit" && !f.plane) { this.missing(m, t("Pick a plane or a flat face to split with.")); return; }
    if ((f.type === "delbody" || f.type === "movebody") && !f.bodies.length) { this.missing(m, t("Pick the bodies.")); return; }
    if ((f.type === "delface" || f.type === "moveface" || f.type === "dome") && !f.faces.length) { this.missing(m, t("Pick the faces.")); return; }
    if (f.type === "split" && !f.sketch) { this.missing(m, t("Pick the sketch to project.")); return; }
    if (f.type === "wrap" && !f.sketch) { this.missing(m, t("Pick a sketch.")); return; }
    if (f.type === "wrap" && !f.face) { this.missing(m, t("Pick the round face to wrap onto.")); return; }
    if (f.type === "deform") {
      const k = f.kind ?? "point";
      if (k === "point" && (!f.face || !f.at)) { this.missing(m, t("Click the point on a face to push.")); return; }
      if (k === "curve" && !f.from?.length) { this.missing(m, t("Pick the edges to move.")); return; }
      if (k === "curve" && !f.to) { this.missing(m, t("Pick the curve the edges go onto.")); return; }
      if (k === "push" && !f.face) { this.missing(m, t("Pick a face of the body to push into.")); return; }
      if (k === "push" && !f.tool) { this.missing(m, t("Pick the tool body that pushes.")); return; }
      if (k === "freeform" && !f.face) { this.missing(m, t("Pick the face to shape.")); return; }
    }
    if ((f.type === "planesurf" || f.type === "extsurf") && !f.sketch) { this.missing(m, t("Pick a sketch.")); return; }
    if (f.type === "offsurf" && !f.faces.length) { this.missing(m, t("Pick the faces.")); return; }
    if (f.type === "knit" && f.surfaces.length < (f.solid ? 1 : 2)) { this.missing(m, t("Pick two or more surface bodies.")); return; }
    if (f.type === "thicken" && !f.surface) { this.missing(m, t("Pick the surface to thicken.")); return; }
    if ((f.type === "revsurf" || f.type === "loftsurf") && (f.type === "revsurf" ? !f.sketch : f.profiles.length < 2)) { this.missing(m, t(f.type === "revsurf" ? "Pick a sketch." : "Pick two or more profile sketches.")); return; }
    if (f.type === "untrimsurf" && !f.surface) { this.missing(m, t("Pick the surface to untrim.")); return; }
    if ((f.type === "fillsurf" || f.type === "extendsurf") && !f.surface) { this.missing(m, t(f.type === "fillsurf" ? "Pick the surface whose opening to fill." : "Pick the surface to extend.")); return; }
    if (f.type === "trimsurf" && (!f.surface || !f.tool)) { this.missing(m, t(f.surface ? "Pick a plane or a surface to trim with." : "Pick the surface to trim.")); return; }
    if (f.type === "replaceface" && (!f.faces.length || !f.surface)) { this.missing(m, t(f.faces.length ? "Pick the replacement surface." : "Click the faces to replace.")); return; }
    const wm = weldMissing(f);
    if (wm) { this.missing(m, t(wm)); return; }
    if (f.type === "rib" && !f.sketch) { this.missing(m, t("Pick an open sketch: the line the rib is built on.")); return; }
    if (f.type === "loft" && f.profiles.length < 2) { this.missing(m, t("Pick two or more profile sketches.")); return; }
    const smWhy = smCheck(f);
    if (smWhy) { this.missing(m, smWhy); return; }
    if (f.type === "point" && !(f.mode === "face" ? f.face : f.edge)) { this.missing(m, t(f.mode === "face" ? "Pick a face." : "Pick an edge.")); return; }
    // A new or changed feature that the view shows failing is not made: the panel stays open with the
    // reason, as in other CAD apps (an unchanged feature that fails because of an edit above can still be OK'd).
    const failing = this.draftFailure(f, m.isNew ? null : this.store!.feature(f.id) ?? null);
    if (failing) { this.missing(m, failing); return; }
    // Preview off or outlines: the feature is built first, so one that cannot be made stays open with its reason.
    const same = !m.isNew && JSON.stringify(this.store!.feature(f.id)) === JSON.stringify(f);
    if (this.previewHow(m) !== "full" && !same && !(this.draftBuilding(m) && this.shownDraft === this.buildNow && !this.shownBase)) {
      this.buildNow = JSON.stringify(f);
      this.shownDraft = "";
      void this.rebuild().then(() => { if (this.mode === m && this.draftBuilding(m) && this.shownDraft === this.buildNow) this.ok(repeat); });
      return;
    }
    this.buildNow = "";
    this.mode = { kind: "none" };
    this.store!.change(m.isNew ? `Add ${f.name}` : `Edit ${f.name}`, d => {
      if (m.isNew) d.features.splice(m.index, 0, f); else d.features[m.index] = f;
      if (m.isNew && d.rollback != null) d.rollback++;
      // Number of planes: the others at equal steps, all one undo step.
      if (m.isNew && f.type === "plane" && f.mode === "offset") for (let k = 2; k <= this.planeCount; k++) {
        d.features.splice(m.index + k - 1, 0, { ...structuredClone(f), id: uid("f"), name: nextName(d, "plane"), offset: { v: f.offset.v * k, ...(f.offset.expr ? { expr: `(${f.offset.expr})*${k}` } : {}) } });
        if (d.rollback != null) d.rollback++;
      }
    });
    // A hole and the position sketch made or edited in its command are one undo step.
    if (f.type === "hole" && this.holeCmd?.id === f.id) { this.store!.collapse(this.holeCmd.mark, m.isNew ? `Add ${f.name}` : `Edit ${f.name}`); }
    if (f.type === "hole") this.holeCmd = null;
    // After OK nothing stays selected (FR-SEL-012), as in other CAD apps: the new feature's faces are not lit.
    this.selected = null;
    this.clearDecor();
    this.renderAll();
    // Pushpin or Ctrl+Enter: the same command again once the part has rebuilt (FR-UI-106).
    if (m.isNew && this.activeCmd) this.rememberOptions(this.activeCmd, f);
    if (m.isNew && isWeldFeature(f)) rememberWeld(f);
    const again = m.isNew && (repeat || this.pinned) ? this.activeCmd : null;
    void Promise.resolve(this.rebuild()).then(() => { if (again && this.mode.kind === "none") this.command(again); });
  }

  /** The error of the shown draft (the same one the panel shows), when it is current and the feature is new or changed. */
  private draftFailure(f: Feature, was: Feature | null): string | null {
    if (this.shownDraft !== JSON.stringify(f)) return null;
    if (was && JSON.stringify(was) === this.shownDraft) return null;
    const status = (f.type === "fillet" || f.type === "chamfer") ? this.last?.preview?.status as FeatureStatus | undefined : this.last?.statuses.find(s => s.id === f.id);
    return status && !status.ok ? statusText(status) : null;
  }

  /**
   * Options a new feature panel starts with: the ones used last for that command (FR-UI-043). Only
   * choices are kept (end condition, merge, side...), never sizes or picked geometry.
   */
  private static readonly OPTION_KEYS: Record<string, { keys: string[]; ok?: (k: string, v: unknown) => boolean }> = {
    extrude: { keys: ["end", "merge"], ok: (k, v) => k !== "end" || ["blind", "through", "mid", "through2"].includes(String(v)) },
    cut: { keys: ["end", "flip", "outside"], ok: (k, v) => k !== "end" || ["blind", "through", "mid", "through2"].includes(String(v)) },
    revolve: { keys: ["mid", "merge"] },
    fillet: { keys: ["keepFit"] },
    chamfer: { keys: ["mode"] },
    shell: { keys: ["outward"] },
    rib: { keys: ["side", "dir"] },
    cpattern: { keys: ["equal"] },
  };
  private rememberOptions(cmd: string, f: Feature) {
    const spec = ModelController.OPTION_KEYS[cmd];
    if (!spec) return;
    const g = f as unknown as Record<string, unknown>;
    const keep: Record<string, unknown> = {};
    for (const k of spec.keys) if (g[k] !== undefined && (spec.ok?.(k, g[k]) ?? true)) keep[k] = g[k];
    try { localStorage.setItem(`mc:opts:${cmd}`, JSON.stringify(keep)); } catch { /* storage blocked: not remembered */ }
  }
  private recallOptions(cmd: string, f: Feature) {
    const spec = ModelController.OPTION_KEYS[cmd];
    if (!spec) return;
    let saved: Record<string, unknown> = {};
    try { saved = JSON.parse(localStorage.getItem(`mc:opts:${cmd}`) ?? "{}"); } catch { return; }
    const g = f as unknown as Record<string, unknown>;
    for (const k of spec.keys) if (k in saved && (spec.ok?.(k, saved[k]) ?? true) && ["string", "boolean"].includes(typeof saved[k])) g[k] = saved[k];
    // A chamfer mode needs its second value.
    if (f.type === "chamfer") { if (f.mode === "two") f.distance2 ??= { v: f.distance.v }; if (f.mode === "angle") f.angle ??= { v: Math.PI / 4 }; }
  }

  /** Undo/redo step names in the UI language; null when a name has no translation (FR-UND-005). */
  private stepName(label: string): string | null {
    // A step with its own translation ("Delete sketch items") is used whole, not as Delete + a feature name.
    const tr = t(label);
    if (tr !== label) return tr;
    const m = /^(Add|Edit|Delete|Rename) (.+)$/.exec(label);
    if (m) return t(`${m[1]} {name}`, { name: Object.values(STD_LABEL).includes(m[2]) ? t(m[2]) : featureLabel(m[2]) });
    return tr === label && lang() !== "en" ? null : tr;
  }
  private undoTip(redo = false) {
    const s = this.store;
    const label = s ? (redo ? s.redoLabel : s.undoLabel) : "";
    const name = label ? this.stepName(label) : null;
    return name ? t(redo ? "Redo: {what} (Ctrl+Y)" : "Undo: {what} (Ctrl+Z)", { what: name }) : t(redo ? "Redo (Ctrl+Y)" : "Undo (Ctrl+Z)");
  }

  /** The Undo ▾ list: the last steps by name; picking one undoes (or redoes) back to it. */
  private historyMenu(at: HTMLElement) {
    if (!this.store) return;
    const h = this.store.history(20);
    const items: ([string, () => void, string?] | null)[] = [];
    h.undo.forEach((l, i) => items.push([this.stepName(l) ?? t("Step {n}", { n: i + 1 }), () => { for (let k = 0; k <= i; k++) this.undo(); }, "↶"]));
    if (h.undo.length && h.redo.length) items.push(null);
    h.redo.forEach((l, i) => items.push([this.stepName(l) ?? t("Step {n}", { n: i + 1 }), () => { for (let k = 0; k <= i; k++) this.redo(); }, "↷"]));
    if (!items.length) { toast(t("Nothing to undo.")); return; }
    const r = at.getBoundingClientRect();
    this.showMenu(items, r.left - 40, r.bottom + 4, () => $("#mc-tools").querySelector<HTMLElement>('[data-fly="undo"]')?.focus());
  }

  /** Whether the open sketch differs from what it was; how a face or edge was last seen (noted by a rebuild) is no change. */
  private sketchChanged(m: Extract<Mode, { kind: "sketch" }>) {
    const plain = (d: unknown) => JSON.stringify(d, (k, v) => (k === "g" || k === "hint" ? undefined : v));
    if (JSON.stringify(this.doc) === m.entry) return false;
    const now = this.sketchEmpty(m) ? { ...this.doc, features: this.doc.features.filter(f => f.id !== m.id) } : this.doc;
    return plain({ ...now, rollback: null }) !== plain({ ...JSON.parse(m.entry), rollback: null });
  }
  /** A sketch made by this command with nothing drawn in it yet. */
  private sketchEmpty(m: Extract<Mode, { kind: "sketch" }>) {
    const sk = this.store?.feature(m.id);
    return m.isNew && sk?.type === "sketch" && !sk.ents.length && !sk.pictures?.length;
  }

  /** ✕: closes without changes (a sketch asks before throwing its edits away). */
  async cancel() {
    const m = this.mode;
    if (m.kind === "sketch" || m.kind === "plane") this.afterSketch = null;
    if (m.kind === "sketch") {
      const changed = this.sketchChanged(m);
      const park = this.holeParked?.sketch === m.id ? this.holeParked : null;
      if (changed && !(await confirmModal(t(park ? "Discard this hole and its positions?" : "Discard the changes made to this sketch?"), t("Discard"), t(park ? "Discard the hole" : "Exit sketch")))) return;
      this.exitMode(false);
      if (changed) {
        const entry = JSON.parse(m.entry) as PartDoc;
        this.store!.change("Discard sketch changes", d => { d.features = entry.features; d.rollback = entry.rollback; });
      } else if (!park) {
        // A new sketch left with nothing in it leaves no row and no undo step behind.
        if (this.sketchEmpty(m)) {
          if (!this.store!.discardSince(this.sketchMark)) this.store!.change("Discard sketch changes", d => { d.features = d.features.filter(f => f.id !== m.id); });
        }
        else void this.rebuild();
      }
      // Positions are part of the Hole command: ✕ leaves the whole command.
      if (park) { this.resumeHole(park); await this.cancel(); }
      return;
    }
    if (m.kind === "none") return;
    // Cancel leaves no selection either (FR-SEL-012).
    if (m.kind === "feature") this.selected = null;
    this.exitMode(false);
    // A hole command takes its position sketch (made or edited in it) away with it.
    const hc = m.kind === "feature" && m.draft.type === "hole" && this.holeCmd?.id === m.draft.id ? this.holeCmd : null;
    if (m.kind === "feature" && m.draft.type === "hole") this.holeCmd = null;
    if (hc && this.store!.discardSince(hc.mark)) return;
    void this.rebuild();
  }

  private exitMode(_keep: boolean) {
    // The colour legend has been seen in this sketch: later ones start with it folded, unless it was set by hand.
    if (this.mode.kind === "sketch") { try { if (localStorage.getItem("mc:skLegend") === null) this.keepLegend(false); } catch { /* view only */ } }
    const m = this.mode;
    if (m.kind === "sketch") {
      if (this.holeParked?.sketch === m.id) this.holeParked = null;
      clearTimeout(this.holeSkTimer);
      m.editor.dispose();
      $("#mc-status").textContent = "";
      document.getElementById("app")!.classList.remove("sketching");
    }
    this.mode = { kind: "none" };
    this.arrowDrag = null;
    this.clearDecor();
    if (this.store) { this.renderAll(); this.renderEmpty(); }
  }

  /** Features before this index are frozen (FR-HIS-024). */
  private frozenCount() { const d = this.doc; return d.freezeAfter ? d.features.findIndex(f => f.id === d.freezeAfter) + 1 : 0; }
  private isFrozen(id: string) { const i = this.doc.features.findIndex(f => f.id === id); return i >= 0 && i < this.frozenCount(); }
  private frozenToast() { toast(t("This feature is above the freeze bar. Move the bar above it to change it."), true); }

  /** Freezes the features up to and including `id` (null: unfreeze all). */
  setFreeze(id: string | null) {
    if (!this.store) return;
    if (this.mode.kind !== "none") this.exitMode(false);
    if (id && this.doc.rollback != null && this.doc.features.findIndex(f => f.id === id) >= this.doc.rollback) { toast(t("Roll forward past the feature before freezing it."), true); return; }
    this.store.change(id ? "Freeze" : "Unfreeze", d => { if (id) d.freezeAfter = id; else delete d.freezeAfter; });
  }

  /** Puts a feature into a folder (a new one when `folder` is null), out of any other. */
  addToFolder(id: string, folder: string | null) {
    if (!this.store) return;
    const f = this.store.feature(id);
    if (!f) return;
    this.store.change(folder ? "Add to folder" : "Add to new folder", d => {
      const fs = d.folders ?? (d.folders = []);
      for (const g of fs) g.ids = g.ids.filter(x => x !== id);
      if (folder) fs.find(g => g.id === folder)?.ids.push(id);
      else {
        let n = 1;
        while (fs.some(g => g.name === `Folder${n}`)) n++;
        fs.push({ id: uid("fd"), name: `Folder${n}`, ids: [id] });
      }
    });
  }
  removeFromFolder(id: string) { this.store?.change("Remove from folder", d => { for (const g of d.folders ?? []) g.ids = g.ids.filter(x => x !== id); }); }
  deleteFolder(fid: string) { this.store?.change("Delete folder", d => { d.folders = (d.folders ?? []).filter(g => g.id !== fid); }); }
  /** The cut list as shown: the last rebuild's items split by sub-weldment (`splitSubs`); tree rows `cut:<i>` index it. */
  cutItems() { return splitSubs(this.last?.cutList ?? [], this.doc.subWelds); }
  /** Body and cut list rows picked with Ctrl+click beside `selected` (exam #12). */
  private treePicks = new Set<string>();
  /** The last plain click on a feature's name, and the rename a second slow one starts. */
  private slowClick: { id: string; at: number } | null = null;
  private slowTimer = 0;
  /** Rows that can be picked together: bodies and cut list items, or features. */
  private multiKind(id: string | null) { return !id ? null : multiRow(id) ? "body" : this.store?.feature(id) ? "feature" : null; }
  /** The sketch Esc has told about its changes: once is enough, Esc is pressed by habit. */
  private escTold: Mode | null = null;

  /** Suppresses or unsuppresses several features in one undo step. */
  private suppressMany(ids: string[], on: boolean) {
    if (ids.some(id => this.isFrozen(id))) { this.frozenToast(); return; }
    let along: string[] = [];
    this.store!.change(on ? "Suppress features" : "Unsuppress features", d => { along = ids.flatMap(id => setSuppressed(d, id, on)); });
    const names = new Set(ids.map(id => this.store!.feature(id)?.name));
    along = [...new Set(along)].filter(n => !names.has(n));
    if (along.length) toast(t(on ? "Also suppressed: {list}." : "Also unsuppressed: {list}.", { list: along.map(featureLabel).join(", ") }));
  }
  private folderMany(ids: string[]) {
    this.store!.change("Add to new folder", d => {
      const fs = d.folders ?? (d.folders = []);
      for (const g of fs) g.ids = g.ids.filter(x => !ids.includes(x));
      let n = 1;
      while (fs.some(g => g.name === `Folder${n}`)) n++;
      fs.push({ id: uid("fd"), name: `Folder${n}`, ids: d.features.map(f => f.id).filter(x => ids.includes(x)) });
    });
  }
  /** The picked feature rows in tree order (the selected one alone when none are picked beside it). */
  private pickedFeatures(): string[] {
    const ids = new Set([this.selected, ...this.treePicks]);
    return this.doc.features.map(f => f.id).filter(x => ids.has(x));
  }
  /** The bodies a cut list row, body row or sub-weldment row stands for (only bodies the cut list knows). */
  private cutBodies(id: string): string[] {
    const known = new Set((this.last?.cutList ?? []).flatMap(c => c.bodies));
    if (id.startsWith("cut:")) return this.cutItems()[+id.slice(4)]?.bodies ?? [];
    if (id.startsWith("body:")) return known.has(id.slice(5)) ? [id.slice(5)] : [];
    if (id.startsWith("wsub:")) return this.doc.subWelds?.find(x => x.id === id.slice(5))?.bodies.filter(b => known.has(b)) ?? [];
    return [];
  }
  /**
   * Moves bodies into a sub-weldment (a CAD app's Create Sub-weldment): `sub` null makes a new one, "" takes them out of
   * every one. One undo step; sub-weldments left empty by a move stay until dissolved.
   */
  moveToSub(bodies: string[], sub: string | null) {
    if (!this.store || !bodies.length) return;
    let made = "";
    this.store.change(sub === null ? "Create sub-weldment" : sub ? "Add to sub-weldment" : "Remove from sub-weldment", d => {
      const all = (d.subWelds ?? []).map(x => ({ ...x, bodies: x.bodies.filter(b => !bodies.includes(b)) }));
      if (sub === null) {
        let n = 1;
        while (all.some(g => g.name === `Sub-weldment${n}`)) n++;
        made = uid("sw");
        all.push({ id: made, name: `Sub-weldment${n}`, bodies: [...bodies] });
      } else if (sub) all.find(x => x.id === sub)?.bodies.push(...bodies);
      if (all.length) d.subWelds = all; else delete d.subWelds;
    });
    if (made) { this.selected = `wsub:${made}`; this.closedFolders.delete("cutlist"); this.renderTree(); }
  }
  /** Dissolve sub-weldment: its items go back to the top of the cut list. */
  dissolveSub(id: string) {
    this.store?.change("Dissolve sub-weldment", d => {
      const all = (d.subWelds ?? []).filter(x => x.id !== id);
      if (all.length) d.subWelds = all; else delete d.subWelds;
    });
  }
  /** Fillet/chamfer picking adds the tangent chain of an edge (FR-SEL-005). */
  private tangentProp = true;
  /** Hole panel tab (view-only) and the draft it belongs to: a new hole panel opens on Type. */
  private holeTab: "type" | "pos" = "type";
  private holeTabOf?: HoleFeature;
  /**
   * A hole command waiting while its position sketch is edited (Hole command Positions): the draft, where it goes,
   * the sketch it waits on, and what it used before (so ✕ on the sketch puts it back).
   */
  private holeParked: { draft: HoleFeature; isNew: boolean; index: number; base: number; sketch: string; prev?: string } | null = null;
  /** The open hole command's first undo mark: ✓ folds the position sketch and the hole into one step, ✕ throws both away. */
  /** ✓ was tried on the hole's positions with no point placed. */
  private holeMissed = false;
  private holeCmd: { id: string; mark: number } | null = null;
  private holeSkTimer = 0;
  /** Folders collapsed in the tree (view state, not saved). */
  private closedFolders = new Set<string>();
  /** Features whose absorbed sketch rows are folded away (view state, FR-HIS-013). */
  private closedFeats = new Set<string>();
  /** Where the rollback bar was before it last moved (FR-HIS-012 Roll to previous); undefined: not moved yet. */
  private rollPrev: number | null | undefined = undefined;
  /** The part opened rolled back: the notice above the tree shows until it is rolled to the end (FR-HIS-012). */
  private rollNotice = false;

  /** Moves the rollback bar: features from `index` on are not evaluated (null: none). */
  setRollback(index: number | null) {
    if (!this.store) return;
    if (index != null && index < this.frozenCount()) { toast(t("The rollback bar can't go above the freeze bar."), true); return; }
    if (this.mode.kind !== "none") this.exitMode(false);
    const n = this.doc.features.length;
    const rb = index == null || index >= n ? null : Math.max(0, index);
    if (rb === this.doc.rollback) return;
    this.rollPrev = this.doc.rollback;
    this.store.change(rb == null ? "Roll to end" : "Roll back", d => { d.rollback = rb; });
  }

  /** Roll to previous (FR-HIS-012): back to where the bar was before its last move, else one feature up. */
  rollToPrevious() {
    if (!this.store) return;
    const cur = this.doc.rollback ?? this.doc.features.length;
    const to = this.rollPrev !== undefined && this.rollPrev !== this.doc.rollback ? this.rollPrev : Math.max(this.frozenCount(), cur - 1);
    this.setRollback(to);
  }

  /** The notice of a part opened rolled back (AT-UX-14): how many features are not shown, and Roll to end. */
  private renderRollNotice() {
    let bar = document.getElementById("mc-rolled");
    const n = this.store && this.doc.rollback != null ? this.doc.features.length - this.doc.rollback : 0;
    if (!n) this.rollNotice = false;
    if (!this.rollNotice) { bar?.remove(); return; }
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "mc-rolled";
      bar.className = "mc-ro";
      bar.setAttribute("role", "status");
      document.getElementById("tab-features")!.prepend(bar);
    }
    bar.innerHTML = `<span>${esc(t("The part is rolled back: {n} feature is not shown|The part is rolled back: {n} features are not shown", { n }))}</span><button class="btn small primary" data-a="rollend">${esc(t("Roll to end"))}</button>`;
    bar.querySelector("button")!.addEventListener("click", () => this.setRollback(null));
  }

  /** Units from the status bar (FR-UI-116): the part's length unit, as one undo step; values stay in mm. */
  setDocUnits(u: PartDoc["units"]["length"]) {
    if (!this.store || this.doc.units.length === u) return;
    this.store.change(`Units: ${u}`, d => { d.units = { ...d.units, length: u }; });
  }

  /**
   * Hide/show under the cursor (FR-UI-105). Hidden bodies are not meshed, so each one keeps the triangles it had
   * when it was hidden (world coordinates) as a see-through ghost: Shift+Tab shows the one under the cursor, and
   * holding Ctrl+Shift+Tab draws them all so one can be clicked.
   */
  private ghostGroup = new THREE.Group();
  private pointerIn = false;

  private keepGhost(key: string) {
    const m = this.featureFaceMesh(`body:${key}`, 0x8c99a6, 0.28);
    if (!m) return;
    this.dropGhost(key);
    m.userData.ghost = key;
    m.raycast = THREE.Mesh.prototype.raycast;
    this.ghostGroup.add(m);
  }

  private dropGhost(key: string) {
    for (const o of [...this.ghostGroup.children]) if (o.userData.ghost === key) { this.ghostGroup.remove(o); const m = o as THREE.Mesh; m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
  }

  private clearGhosts() { for (const o of [...this.ghostGroup.children]) this.dropGhost(o.userData.ghost); this.showGhosts(false); }

  private showGhosts(on: boolean) {
    if (this.ghostGroup.visible === on) return;
    this.ghostGroup.visible = on;
    this.host.viewer.invalidate();
  }

  /** The hidden body whose ghost is under a screen point (only bodies that are still hidden). */
  private ghostAt(x: number, y: number): string | null {
    const v = this.host.viewer, r = v.renderer.domElement.getBoundingClientRect();
    const rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), v.camera);
    const live = this.ghostGroup.children.filter(o => this.doc.bodies?.[o.userData.ghost]?.hidden);
    return (rc.intersectObjects(live, false)[0]?.object.userData.ghost as string | undefined) ?? null;
  }

  /** The shown body under a screen point. */
  /** The part's named views (FR-UI-104): stored in the document, out of the undo history. */
  namedViews(): NamedViews | null {
    const st = this.store;
    if (!st) return null;
    const set = (list: NamedView[]) => { st.amend(d => { if (list.length) d.views = list; else delete d.views; }); this.host.setDoc(this.docLabel()); };
    return {
      list: () => [...(st.doc.views ?? [])],
      save: v => set([...(st.doc.views ?? []).filter(x => x.name !== v.name), v]),
      remove: name => set((st.doc.views ?? []).filter(x => x.name !== name)),
    };
  }

  bodyAt(x: number, y: number): string | null {
    const hit = this.host.faceAt(x, y), bodies = this.last?.bodies ?? [];
    if (!hit) return null;
    let at = 0;
    for (const b of bodies) { const n = b.faces ?? 0; if (hit.faceId >= at && hit.faceId < at + n) return b.key; at += n; }
    return null;
  }

  /** Tab / Shift+Tab / Ctrl+Shift+Tab over the view; false when the keys are not for it. */
  private tabKey(e: KeyboardEvent): boolean {
    if (e.key !== "Tab" || e.altKey || this.mode.kind !== "none" || !this.pointerIn || !this.pointer) return false;
    const tg = e.target as HTMLElement;
    if (!(tg === document.body || tg === document.documentElement || tg === this.host.viewer.renderer.domElement || tg.id === "viewport")) return false;
    const { x, y } = this.pointer;
    if ((e.ctrlKey || e.metaKey) && e.shiftKey) { this.showGhosts(true); return true; }
    if (e.ctrlKey || e.metaKey) return false;
    if (e.shiftKey) {
      const key = this.ghostAt(x, y);
      if (key) this.setBody(key, { hidden: false });
      else toast(t("No hidden body under the cursor."));
      return true;
    }
    const key = this.bodyAt(x, y);
    if (key) this.setBody(key, { hidden: true });
    return !!key;
  }

  /** Shift+C (FR-HIS-013): folds every folder and every feature's absorbed sketch. */
  collapseAll() {
    if (!this.store) return;
    for (const g of this.doc.folders ?? []) this.closedFolders.add(g.id);
    this.closedFolders.add("bodies");
    this.closedFolders.add("cutlist");
    for (const f of this.doc.features) if (f.type === "extrude" || f.type === "revolve") this.closedFeats.add(f.id);
    this.renderTree();
  }

  rename(id: string, name: string) {
    if (id.startsWith("body:")) { const key = id.slice(5), v = name.trim(); if (v && v !== this.bodyName(key)) this.setBody(key, { name: v }); return; }
    if (id.startsWith("wsub:")) {
      const g = this.doc.subWelds?.find(x => `wsub:${x.id}` === id), v = name.trim();
      if (g && v && v !== g.name) this.store!.change(`Rename ${g.name}`, d => { d.subWelds!.find(x => x.id === g.id)!.name = v; });
      return;
    }
    if (id.startsWith("folder:")) {
      const g = this.doc.folders?.find(x => `folder:${x.id}` === id), v = name.trim();
      if (g && v && v !== g.name) this.store!.change(`Rename ${g.name}`, d => { d.folders!.find(x => x.id === g.id)!.name = v; });
      return;
    }
    const std = stdOfRow(id);
    if (std) {
      const old = this.doc.stdNames?.[std] ?? STD_LABEL[std];
      if (name.trim() !== stdLabel(this.doc, std)) this.store!.change(`Rename ${old}`, d => setStdName(d, std, name, t(STD_LABEL[std])));
      return;
    }
    const f = this.store?.feature(id);
    const v = name.trim();
    if (!f || !v || v === featureLabel(f.name)) return;
    this.store!.change(`Rename ${f.name}`, d => renameFeature(d, id, v));
  }

  /** Whether a sketch shows in the view: by its own choice, else until a feature uses it (a CAD app absorbs it). */
  private sketchShown(f: SketchFeature) {
    return !(f.hidden ?? this.doc.features.some(g => absorbs(g, f.id)));
  }

  /** Whether a click on a plane means something to the open command now; the planes then stand in the view. */
  private takesPlane(f: Feature, focus?: Focus): boolean {
    if (focus === "upto" || focus === "upto2" || focus === "start" || focus === "hupto" || focus === "pref" || focus === "pref2") return true;
    switch (f.type) {
      case "mirror": case "bsplit": return focus === "mplane" || !f.plane;
      case "draft": return focus === "nplane" || !f.plane;
      case "axis": return f.mode === "planes";
      default: return !NO_PLANES.has(f.type);
    }
  }

  /** Whether the view shows a body or a surface now. */
  private hasBody() { return !!this.last?.faceNames.length; }

  /** View menu ▸ Planes switched on by hand: every standard plane shows, also over a body (view only). */
  private planesAsked = false;
  private planesWere = viewItemShown("planes");

  /**
   * Whether a standard plane stays in the view by itself: always on an empty part, and only when asked for once there
   * is a body, which the planes would cover. Commands that take a plane, the tree and the selection show it anyway.
   */
  private stdOn(k: "XY" | "XZ" | "YZ") {
    if (this.doc.stdHidden?.includes(k)) return false;
    return !this.hasBody() || this.planesAsked || !!this.doc.stdShown?.includes(k);
  }

  toggleHidden(id: string) {
    // what is hidden does not stay lit as the selected row
    if (this.selected === id && (id.startsWith("std:") ? this.stdOn(id.slice(4) as "XY") : this.shownRow(id))) { this.selected = null; this.instant = null; }
    if (id.startsWith("std:")) {
      const k = id.slice(4) as "XY" | "XZ" | "YZ";
      const show = !this.stdOn(k), body = this.hasBody();
      this.store!.change(show ? `Show ${k}` : `Hide ${k}`, d => {
        const hidden = (d.stdHidden ?? []).filter(x => x !== k), shown = (d.stdShown ?? []).filter(x => x !== k);
        // With a body a plane is off by itself, so hiding it there only takes back that it was asked for.
        if (show && body) shown.push(k); else if (!show && !body) hidden.push(k);
        if (hidden.length) d.stdHidden = hidden; else delete d.stdHidden;
        if (shown.length) d.stdShown = shown; else delete d.stdShown;
      });
      return;
    }
    const f = this.store?.feature(id);
    if (f?.type === "sketch") {
      const show = !this.sketchShown(f);
      this.store!.change(show ? `Show ${f.name}` : `Hide ${f.name}`, d => { (d.features.find(x => x.id === id) as SketchFeature).hidden = !show; });
      return;
    }
    if (f?.type !== "plane" && f?.type !== "axis" && f?.type !== "point" && f?.type !== "csys" && f?.type !== "helix" && f?.type !== "curve" && f?.type !== "sketch3d") return;
    this.store!.change(f.hidden ? `Show ${f.name}` : `Hide ${f.name}`, d => {
      const g = d.features.find(x => x.id === id) as PlaneFeature | AxisFeature | PointFeature | CsysFeature | HelixFeature | CurveFeature | Sketch3dFeature;
      if (g.hidden) delete g.hidden; else g.hidden = true;
    });
  }

  private shownRow(id: string) {
    const f = this.store?.feature(id);
    return f?.type === "sketch" ? this.sketchShown(f) : !(f as { hidden?: boolean } | undefined)?.hidden;
  }

  /** Nothing selected in the tree, nothing lit in the view (Esc, a click on empty space); the keyboard stays on its row. */
  private letGo() {
    if (!this.selected && !this.treePicks.size) return;
    const row = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>("#mc-tree .ft-row")?.dataset.id;
    this.selected = null;
    this.treePicks.clear();
    this.renderTree();
    this.drawDecor();
    if (row) $("#mc-tree").querySelector<HTMLElement>(`.ft-row[data-id="${CSS.escape(row)}"]`)?.focus({ preventScroll: true });
  }

  /** Part properties and material (FR-DOC-007, FR-MAT-001/003). */
  /** Equations (FR-PAR-001/005): global variables and every expression in the part, in the panel. */
  editEquations() {
    if (!this.store) return;
    this.exitMode(false);
    this.mode = { kind: "eq", draft: structuredClone(this.doc.vars ?? []) };
    this.renderAll();
  }

  /** Sketch picture (FRS 2.2): an image into the open sketch, at most 2048 px on its longer side. */
  insertPicture(file?: File) {
    const m = this.mode;
    if (m.kind !== "sketch") return;
    const run = async (f: File) => {
      if (f.size > 30 * 1024 * 1024) { toast(t("The image is too large (over 30 MB)."), true); return; }
      const url = await new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => bad(r.error); r.readAsDataURL(f); });
      const img = new Image();
      try { img.src = url; await img.decode(); } catch { toast(t("The image could not be read."), true); return; }
      let src = url, w = img.naturalWidth, h = img.naturalHeight;
      const k = Math.min(1, 2048 / Math.max(w, h));
      if (k < 1 || f.size > 2 * 1024 * 1024) {
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
        c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
        src = f.type === "image/png" || f.type === "image/gif" ? c.toDataURL("image/png") : c.toDataURL("image/jpeg", 0.9);
      }
      if (this.mode !== m) return;
      m.editor.addPicture(src, w, h, f.name);
      toast(t("Picture added; set its size and place in the panel."), "success");
      this.renderPanel();
    };
    if (file) { void run(file); return; }
    askFile("image/png,image/jpeg,image/gif,image/bmp,image/webp,image/svg+xml", f => void run(f));
  }

  /** Blocks of every sketch of the part, one per name and contents (the open sketch's own first). */
  private partBlocks(ed: SketchEditor): SketchBlock[] {
    const out: SketchBlock[] = [], seen = new Set<string>();
    const sketches = [ed.sk, ...this.doc.features.filter((f): f is SketchFeature => f.type === "sketch" && f.id !== ed.sk.id)];
    for (const sk of sketches) for (const b of sk.blocks ?? []) {
      const key = `${b.name}|${JSON.stringify(b.ents)}`;
      if (!seen.has(key)) { seen.add(key); out.push(b); }
    }
    return out;
  }

  /** Insert Block (FRS 2.2): a menu of the part's blocks and From file…; the copy lands on the sketch origin. */
  insertBlockMenu(file?: File) {
    const m = this.mode;
    if (m.kind !== "sketch") return;
    const ed = m.editor;
    const fromFile = (f: File) => void f.text().then(txt => {
      let def: SketchBlock;
      try { def = readBlockFile(txt); } catch { toast(t("This is not a MöbiusCAD block file."), true); return; }
      if (this.mode !== m) return;
      ed.insertBlock(def);
      toast(t("Block inserted at the sketch origin; drag it into place."), "success");
      this.renderPanel();
    });
    if (file) { fromFile(file); return; }
    const pick = () => askFile(".mcadblk,.json", fromFile);
    const defs = this.partBlocks(ed);
    if (!defs.length) { pick(); return; }
    const b = document.querySelector<HTMLElement>('#mc-tools [data-c="skinsblk"]')?.getBoundingClientRect();
    this.showMenu([...defs.map(d => [d.name, () => { ed.insertBlock(d); toast(t("Block inserted at the sketch origin; drag it into place."), "success"); this.renderPanel(); }] as [string, () => void]), null, [t("From file…"), pick]], b ? b.left : innerWidth / 2, b ? b.bottom + 4 : innerHeight / 3, () => {});
  }

  /** The selected block instance: definition name, place, angle, scale, Explode, Save to a file. */
  private blockBox(ed: SketchEditor): string {
    const eb = ed.sk.editBlock;
    if (eb) {
      const ins = ed.sk.inserts?.find(i => i.id === eb.insert), def = ins && ed.sk.blocks?.find(b => b.id === ins.block);
      return `<div class="pm-sec pm-block pm-blkedit" role="status"><h4>${esc(t("Editing block"))} <span translate="no">${esc(def?.name ?? "")}</span></h4>`
        + `<p class="pm-help muted">${esc(t("Drag, dimension and relate the block's entities, or draw new ones; they join the block. Every copy follows when you finish."))}</p>`
        + `<div class="pm-rels"><button class="btn small primary" data-blk="finish">${esc(t("Finish editing block"))}</button></div></div>`;
    }
    const ins = ed.selectedInsert();
    const def = ins && ed.sk.blocks?.find(b => b.id === ins.block);
    if (!ins || !def) return "";
    const f = UNITS[units.current].f, u: string = units.current;
    const num = (k: string, label: string, v: number, unit: string) => `<label class="pm-field"><span>${esc(label)}</span><span class="pm-in"><input type="text" inputmode="decimal" class="pm-n" data-blk="${k}" value="${trimNum(v, 4)}" /><span class="muted">${esc(unit)}</span></span></label>`;
    const count = (ed.sk.inserts ?? []).filter(i => i.block === def.id).length;
    return `<div class="pm-sec pm-block"><h4>${esc(t("Block"))}</h4>`
      + `<label class="pm-field"><span>${esc(t("Name"))}</span><input type="text" data-blk="name" value="${esc(def.name)}" spellcheck="false" translate="no" /></label>`
      + num("x", "X", ins.x * f, u) + num("y", "Y", ins.y * f, u)
      + num("ang", t("Angle"), ((ins.ang ?? 0) * 180) / Math.PI, "°") + num("scale", t("Scale"), ins.scale ?? 1, "×")
      + `<p class="pm-help muted">${esc(t("{n} copies of this block in the sketch. Drag the block to move it; relations and dimensions can tie it to other geometry.", { n: count }))}</p>`
      + `<div class="pm-rels"><button class="btn small" data-blk="edit" title="${esc(t("Change the block's entities in place; every copy follows"))}">${esc(t("Edit block"))}</button><button class="btn small" data-blk="explode" title="${esc(t("Turn this copy back into ordinary sketch entities"))}">${esc(t("Explode block"))}</button><button class="btn small" data-blk="save">${esc(t("Save block…"))}</button></div></div>`;
  }

  private bindBlockBox(pm: HTMLElement, ed: SketchEditor) {
    const f = UNITS[units.current].f;
    pm.querySelectorAll<HTMLInputElement | HTMLButtonElement>("[data-blk]").forEach(el => {
      const k = el.dataset.blk!;
      const ins = () => ed.selectedInsert();
      if (el instanceof HTMLButtonElement) {
        el.addEventListener("click", () => {
          if (k === "finish") { ed.finishEditBlock(); this.renderPanel(); return; }
          const i = ins();
          if (!i) return;
          if (k === "edit") { ed.editBlock(i.id); this.renderPanel(); return; }
          if (k === "explode") { ed.explodeBlock(i.id); this.renderPanel(); return; }
          const def = ed.sk.blocks?.find(b => b.id === i.block);
          if (def) downloadBlob(new Blob([blockFile(def)], { type: "application/json" }), `${def.name.replace(/[\\/:*?"<>|]+/g, "_") || "block"}.mcadblk`);
        });
        return;
      }
      el.addEventListener("change", () => {
        const i = ins();
        if (!i) return;
        if (k === "name") { const v = el.value.trim(); if (v) ed.renameBlock(i.block, v); this.renderPanel(); return; }
        const v = parseFloat(el.value.replace(",", "."));
        if (!isFinite(v)) { this.renderPanel(); return; }
        if (k === "x") ed.setInsert(i.id, { x: v / f });
        else if (k === "y") ed.setInsert(i.id, { y: v / f });
        else if (k === "ang") ed.setInsert(i.id, { ang: (v * Math.PI) / 180 });
        else if (k === "scale") { if (v > 0) ed.setInsert(i.id, { scale: v }); else toast(t("The value must be more than 0."), true); }
        this.renderPanel();
      });
    });
  }

  /** DXF into the open sketch (FR-SK-040, AT-P2-5): lines, circles, arcs and polylines, in the file's units. */
  importDxf(file?: File) {
    const m = this.mode;
    if (m.kind !== "sketch") return;
    const run = async (f: File) => {
      if (f.size > 20 * 1024 * 1024) { toast(t("The DXF file is too large (over 20 MB)."), true); return; }
      const { readDxf } = await import("../sketch/dxf");
      const r = readDxf(await f.text());
      const n = r.shapes.length ? m.editor.importShapes(r.shapes) : 0;
      if (!n) { toast(t("No lines, arcs or circles were found in the DXF file."), true); return; }
      toast(r.skipped ? t("Imported {n} entities; {k} other entities were skipped.", { n, k: r.skipped }) : t("Imported {n} entities.", { n }), r.skipped ? "warn" : "success");
      this.renderPanel();
      this.renderBar();
    };
    if (file) { void run(file); return; }
    askFile(".dxf", f => void run(f));
  }

  /**
   * Insert body (FR-FT-130, FR-BODY-005): a STEP, IGES or BREP file read by the kernel into BREP text,
   * kept in the document as an Imported feature at the rollback bar, then opened for Check and heal.
   */
  importBodyFile(file?: File) {
    if (!this.store) return;
    const run = async (f: File) => {
      if (f.size > 100 * 1024 * 1024) { toast(t("The file is too large to import (over 100 MB)."), true); return; }
      if (this.mode.kind !== "none") this.exitMode(false);
      this.setBusy(1);
      let r: { brep: string; solids: number; faces: number };
      try {
        // Insert part (FR-BODY-005): a MöbiusCAD part's result, evaluated on its own.
        r = f.name.toLowerCase().endsWith(PART_EXT) ? await this.kernel.partBody(await unpackPart(await f.arrayBuffer())) : await this.kernel.importBody(await f.arrayBuffer(), f.name);
      }
      catch (err) { toast(t("The file could not be read: {msg}", { msg: (err as Error).message }), true); return; }
      finally { this.setBusy(-1); }
      if (!r.faces) { toast(t("No faces or solids were found in the file."), true); return; }
      const id = uid("f_");
      const name = nextName(this.doc, "import");
      // Faces without solids (a surface model or a broken file): heal it from the start.
      const feat: ImportFeature = { id, type: "import", name, file: f.name, brep: r.brep, tol: { v: 0.1 }, ...(r.solids ? {} : { heal: true }) };
      this.store!.change(`Add ${name}`, d => { const at = d.rollback ?? d.features.length; d.features.splice(at, 0, feat); if (d.rollback != null) d.rollback++; });
      this.editFeature(id);
    };
    if (file) { void run(file); return; }
    const browse = () => askFile(`.step,.stp,.iges,.igs,.brep,${PART_EXT}`, f => void run(f));
    // Documents open in other tabs come first, as in Insert component.
    const open = (this.host.openDocs?.() ?? []).filter(o => !o.asm);
    if (!open.length) { browse(); return; }
    const r = document.querySelector<HTMLElement>('#mc-tools [data-c="import"], #mc-tools [data-fly="bodies"]')?.getBoundingClientRect();
    const back = document.activeElement as HTMLElement | null;
    this.showMenu([
      ...docRows(open, o => o.part && !o.part.features.length ? "the part is empty" : "",
        o => void (async () => run(new File([o.part ? (await packPart(o.part, "")) as BlobPart : o.data!], o.name)))()),
      [t("Browse…"), browse],
    ], r?.width ? r.left : innerWidth / 2, r?.width ? r.bottom + 4 : innerHeight / 3, () => back?.focus());
  }

  /**
   * Feature recognition (FR-FT-102), like feature recognition in other CAD apps: round holes in the body (an imported one above
   * all) are filled with a Delete Face and made again as Hole features, so their sizes can be edited.
   */
  async recognizeHoles() {
    if (!this.store) return;
    if (!this.last?.data) { toast(t("There is no body yet."), true); return; }
    if (this.mode.kind !== "none") this.exitMode(false);
    this.setBusy(1);
    let rec: { faces: FaceRef[]; holes: RecognizedHole[]; cuts?: Feature[] };
    try { rec = await this.kernel.recognizeHoles(this.doc); }
    catch (err) { toast(t("Feature recognition failed: {msg}", { msg: t(String((err as Error)?.message ?? err)) }), true); return; }
    finally { this.setBusy(-1); }
    const cuts = rec.cuts ?? [], n = rec.holes.length + cuts.filter(f => f.type === "hole" || f.type === "extrude").length;
    if (!n) { toast(t("No holes were found to recognise.")); return; }
    const holes = recognizedHoleFeatures(rec.holes, () => uid("f_"));
    this.store.change("Recognize holes", d => {
      let at = d.rollback ?? d.features.length;
      const add = (f: Feature) => { d.features.splice(at++, 0, f); if (d.rollback != null) d.rollback++; };
      add({ id: uid("f_"), type: "delface", name: nextName(d, "delface"), faces: rec.faces } satisfies DeleteFaceFeature);
      for (const h of holes) add({ ...h, name: nextName(d, "hole") });
      // Cross holes through a shaft come back as a sketch and a Through All cut.
      for (const f of cuts) add({ ...f, name: nextName(d, f.type, f.type === "extrude") } as Feature);
    });
    toast(t("{n} hole recognised|{n} holes recognised", { n }));
  }

  /**
   * Feature recognition (FR-FT-102): the body's fillets and chamfers are removed with Delete Face and
   * made again as Fillet and Chamfer features, so their sizes can be edited or the features deleted.
   */
  async recognizeBlends() {
    if (!this.store) return;
    if (!this.last?.data) { toast(t("There is no body yet."), true); return; }
    if (this.mode.kind !== "none") this.exitMode(false);
    this.setBusy(1);
    let feats: Feature[];
    try { feats = await this.kernel.recognizeBlends(this.doc); }
    catch (err) { toast(t("Feature recognition failed: {msg}", { msg: t(String((err as Error)?.message ?? err)) }), true); return; }
    finally { this.setBusy(-1); }
    const made = feats.filter(f => f.type === "fillet" || f.type === "chamfer");
    if (!made.length) { toast(t("No fillets or chamfers were found to recognise.")); return; }
    this.store.change("Recognize fillets", d => {
      let at = d.rollback ?? d.features.length;
      for (const f of feats) {
        f.name = nextName(d, f.type);
        d.features.splice(at++, 0, f);
        if (d.rollback != null) d.rollback++;
      }
    });
    const n = made.reduce((a, f) => a + (f as FilletFeature | ChamferFeature).edges.length, 0);
    toast(t("Fillets and chamfers recognised: {n} edge|Fillets and chamfers recognised: {n} edges", { n }));
  }

  /**
   * Feature recognition (FR-FT-102): prismatic pockets and bosses are removed with Delete Face and made
   * again as sketches with Extruded Cut / Boss features, so their shape and depth can be edited.
   */
  async recognizeExtrudes() {
    if (!this.store) return;
    if (!this.last?.data) { toast(t("There is no body yet."), true); return; }
    if (this.mode.kind !== "none") this.exitMode(false);
    this.setBusy(1);
    let feats: Feature[];
    try { feats = await this.kernel.recognizeExtrudes(this.doc); }
    catch (err) { toast(t("Feature recognition failed: {msg}", { msg: t(String((err as Error)?.message ?? err)) }), true); return; }
    finally { this.setBusy(-1); }
    const rev = feats.some(f => f.type === "revolve");
    const n = feats.filter(f => f.type === "extrude" || f.type === "revolve").length;
    if (!n) { toast(t("No pockets or bosses were found to recognise.")); return; }
    defineRecognised(feats);
    this.store.change("Recognize extrudes", d => {
      let at = d.rollback ?? d.features.length;
      for (const f of feats) {
        f.name = nextName(d, f.type);
        d.features.splice(at++, 0, f);
        if (d.rollback != null) d.rollback++;
      }
    });
    toast(rev ? t("{n} feature recognised|{n} features recognised", { n }) : t("{n} extrude recognised|{n} extrudes recognised", { n }));
  }

  /**
   * Recognize Features (FR-FT-102), like the automatic feature recognition of other CAD apps: the base, pockets and bosses, holes,
   * fillets and chamfers all at once, added as one undo step in modelling order.
   */
  async recognizeFeatures() {
    if (!this.store) return;
    if (!this.last?.data) { toast(t("There is no body yet."), true); return; }
    if (this.mode.kind !== "none") this.exitMode(false);
    this.setBusy(1);
    let feats: Feature[];
    try { feats = await this.kernel.recognizeFeatures(this.doc); }
    catch (err) { toast(t("Feature recognition failed: {msg}", { msg: t(String((err as Error)?.message ?? err)) }), true); return; }
    finally { this.setBusy(-1); }
    const n = feats.filter(f => f.type !== "sketch" && f.type !== "delface" && f.type !== "delbody" && f.type !== "plane" && f.type !== "axis").length;
    if (!n) { toast(t("No features were found to recognise.")); return; }
    defineRecognised(feats);
    this.store.change("Recognize features", d => {
      let at = d.rollback ?? d.features.length;
      for (const f of feats) {
        f.name = nextName(d, f.type, f.type === "extrude" && f.op === "cut");
        d.features.splice(at++, 0, f);
        if (d.rollback != null) d.rollback++;
      }
    });
    toast(t("{n} feature recognised|{n} features recognised", { n }));
  }

  /** Configurations (FR-CFG-001/002): list, switch, add, rename, delete. */
  editConfigs() {
    if (!this.store) return;
    this.exitMode(false);
    this.mode = { kind: "cfg" };
    this.renderAll();
  }

  /** Makes a configuration active; the part rebuilds with its values. */
  setConfig(name: string) {
    if (!this.store || (this.doc.config ?? "Default") === name) return;
    this.store.change(`Configuration ${name}`, d => activate(d, name));
    this.renderAll();
    void this.rebuild();
  }

  /**
   * Moves a feature (and the sketch only it uses) to before position `to` of the other features
   * (FR-HIS-006). Refused, with the reason, when a feature would come before something it uses.
   */
  moveFeature(id: string, to: number) {
    if (!this.store) return false;
    const d = this.doc;
    const f = d.features.find(x => x.id === id);
    if (!f) return false;
    const ids = [id];
    if (f.type === "extrude" || f.type === "revolve") {
      const own = d.features.filter(x => (x.type === "extrude" || x.type === "revolve") && x.sketch === f.sketch).length === 1;
      if (own) ids.unshift(f.sketch);
    }
    const next = moved(d.features, ids, to);
    if (next.every((x, i) => x.id === d.features[i].id)) return false;
    const fz = this.frozenCount();
    if (fz && next.some((x, i) => (i < fz) !== (d.features.findIndex(y => y.id === x.id) < fz))) { this.frozenToast(); return false; }
    const bad = orderProblem(next);
    if (bad) { toast(t("{a} can't come before {b}: it uses {b}.", { a: featureLabel(bad.feature.name), b: featureLabel(bad.parent.name) }), true); return false; }
    this.store.change(`Move ${f.name}`, dd => { dd.features = moved(dd.features, ids, to); });
    this.selected = id;
    this.renderAll();
    void this.rebuild();
    return true;
  }

  /** Position among the other features for a move of `id` to just before (or after) feature `target`. */
  private dropIndex(id: string, target: string, after: boolean) {
    const d = this.doc;
    const f = d.features.find(x => x.id === id)!;
    const block = new Set([id]);
    if ((f.type === "extrude" || f.type === "revolve") && d.features.filter(x => (x.type === "extrude" || x.type === "revolve") && x.sketch === f.sketch).length === 1) block.add(f.sketch);
    const rest = d.features.filter(x => !block.has(x.id));
    const i = rest.findIndex(x => x.id === target);
    return i < 0 ? -1 : i + (after ? 1 : 0);
  }

  editProps() {
    if (!this.store) return;
    this.exitMode(false);
    this.mode = { kind: "props", draft: structuredClone(this.doc) };
    this.renderAll();
  }

  toggleSuppress(id: string) {
    const f = this.store?.feature(id);
    if (!f) return;
    if (this.isFrozen(id)) { this.frozenToast(); return; }
    // As in other CAD apps, the features that use it go with it (a pattern of a suppressed hole, a
    // fillet on its edges), and come back with it; unsuppressing a feature brings back what it needs.
    const was = !!f.suppressed;
    let along: string[] = [];
    this.store!.change(was ? `Unsuppress ${f.name}` : `Suppress ${f.name}`, d => { along = setSuppressed(d, id, !was); });
    if (along.length) toast(t(!was ? "Also suppressed: {list}." : "Also unsuppressed: {list}.", { list: along.map(featureLabel).join(", ") }));
  }

  /** Deletes several features (and what uses them, after asking) in one undo step. */
  private async deleteMany(ids: string[]) {
    if (ids.length < 2) { if (ids[0]) await this.deleteFeature(ids[0]); return; }
    if (ids.some(id => this.isFrozen(id))) { this.frozenToast(); return; }
    const gone = new Set(ids), deps = [...new Map(ids.flatMap(id => dependants(this.doc, id)).filter(x => !gone.has(x.id)).map(x => [x.id, x])).values()];
    if (deps.length && !(await confirmModal(
      t("The {n} features are used by {list}. Delete them too?", { n: ids.length, list: deps.map(x => featureLabel(x.name)).join(", ") }),
      t("Delete"), t("Delete features")))) return;
    for (const x of deps) gone.add(x.id);
    this.selected = null;
    this.treePicks.clear();
    this.store!.change("Delete features", d => { d.features = d.features.filter(x => !gone.has(x.id)); d.rollback = null; });
  }

  async deleteFeature(id: string) {
    const f = this.store?.feature(id);
    if (!f) return;
    if (this.isFrozen(id)) { this.frozenToast(); return; }
    const deps = dependants(this.doc, id);
    if (deps.length && !(await confirmModal(
      t("{name} is used by {list}. Delete them too?", { name: featureLabel(f.name), list: deps.map(x => featureLabel(x.name)).join(", ") }),
      t("Delete"), t("Delete feature")))) return;
    const gone = new Set([id, ...deps.map(x => x.id)]);
    if (this.selected && gone.has(this.selected)) this.selected = null;
    this.store!.change(`Delete ${f.name}`, d => { d.features = d.features.filter(x => !gone.has(x.id)); d.rollback = null; });
  }

  // While a sketch waits for its plane nothing has been made yet: Ctrl+Z / Ctrl+Y cancel that pick and leave the
  // document's history alone (Ctrl+Z used to cancel it and undo the feature before, unseen).
  undo() { if (this.mode.kind === "feature") { this.stepDraft(-1); return; } if (this.mode.kind === "plane") { this.exitMode(false); return; } if (this.mode.kind === "sketch" && this.mode.editor.offsetDrop()) return; this.store?.undo(); }
  redo() { if (this.mode.kind === "feature") { this.stepDraft(1); return; } if (this.mode.kind === "plane") { this.exitMode(false); return; } this.store?.redo(); }

  /**
   * Undo inside a command (FR-UI-108): every state of the open feature's draft (picks, values, options, the box in
   * focus) is kept per command; Ctrl+Z / Ctrl+Y step through them without leaving the panel, and the document's own
   * undo stack is not touched until OK.
   */
  private drafts = new WeakMap<object, { snaps: string[]; at: number }>();

  private draftSnap(m: Extract<Mode, { kind: "feature" }>) { return JSON.stringify({ d: m.draft, f: m.focus ?? null }); }

  /** Records the draft's state when it differs from the last one kept. */
  private noteDraft() {
    const m = this.mode;
    if (m.kind !== "feature") return;
    const snap = this.draftSnap(m), h = this.drafts.get(m);
    if (!h) { this.drafts.set(m, { snaps: [snap], at: 0 }); return; }
    if (h.snaps[h.at] === snap) return;
    h.snaps.length = h.at + 1;
    h.snaps.push(snap);
    if (h.snaps.length > 100) h.snaps.shift();
    h.at = h.snaps.length - 1;
    this.renderQuick();
  }

  /** Whether the open command has a step to undo (-1) or redo (+1). */
  draftCan(dir: -1 | 1) {
    const m = this.mode, h = m.kind === "feature" ? this.drafts.get(m) : undefined;
    return !!h && (dir < 0 ? h.at > 0 : h.at < h.snaps.length - 1);
  }

  private stepDraft(dir: -1 | 1) {
    const m = this.mode;
    if (m.kind !== "feature") return;
    this.noteDraft();
    const h = this.drafts.get(m)!;
    const to = h.at + dir;
    if (to < 0 || to >= h.snaps.length) { toast(dir < 0 ? t("Nothing to undo in this command.") : t("Nothing to redo in this command.")); return; }
    h.at = to;
    const { d, f } = JSON.parse(h.snaps[to]) as { d: Feature; f: Focus | null };
    // The draft object keeps its identity: view state keyed by it (3D sketch tools) stays.
    const dr = m.draft as unknown as Record<string, unknown>;
    for (const k of Object.keys(dr)) delete dr[k];
    Object.assign(dr, d);
    if (f) m.focus = f; else delete m.focus;
    this.renderQuick();
    this.renderPanel();
    this.drawDecor();
    void this.rebuild();
  }

  // ---------- files ----------

  async save(as = false) {
    if (!this.store) return;
    if (this.mode.kind === "sketch") this.ok();
    const preview = this.previewBytes();
    const pack = async () => packPart(this.doc, `MöbiusCAD ${this.host.appVersion}`, undefined, preview, await resultsOf(this.doc));
    if (this.vault && !as) {
      // A vaulted part saves into the vault's working copy, and only while checked out here (FR-PDM-081).
      if (this.vault.readOnly) { readOnlySaveToast(this.vault); return; }
      await this.beforeSave(this.fileName);
      if (!this.store) return;
      try { await this.vault.save(await pack()); }
      catch (err) { toast(t("Could not save: {err}", { err: t((err as Error).message) }), true); return; }
      this.store.markSaved();
      journalDrop(this.doc.id);
      toast(t("Saved {name}", { name: this.fileName }), "success");
      return;
    }
    if (as && this.vault) this.setVault(null);
    const suggested = this.fileName || `${this.doc.name}${PART_EXT}`;
    // The part takes the name of the file it is saved as, as in other CAD apps (exam #69): its tab, its title and
    // Insert component's list of open documents then show that name, not "Part1".
    const named = (file: string) => {
      const base = file.replace(/\.[^.]+$/, "");
      if (base && base !== this.doc.name) this.store!.amend(d => { d.name = base; });
    };
    // The file is asked for first and packed after: packing analysis results takes seconds, and the save
    // dialog must open at once (and while the key press still counts as the user's action).
    const w = window as Window & { showSaveFilePicker?: (o: unknown) => Promise<FileSystemFileHandle> };
    let bytes: Uint8Array;
    try {
      if (w.showSaveFilePicker) {
        if (!this.handle || as) {
          this.handle = await w.showSaveFilePicker({ suggestedName: suggested, types: [{ description: "MöbiusCAD part", accept: { "application/zip": [PART_EXT] } }] });
        } else {
          const c = await overwriteAsk(this.handle, this.handle.name);
          if (c === "as") { await this.save(true); return; }
          if (!c) return;
        }
        named(this.handle.name);
        await this.beforeSave(this.handle.name);
        if (!this.store) return;
        bytes = await pack();
        await writeHandle(this.handle, new Blob([bytes as BlobPart], { type: "application/zip" }));
        this.fileName = this.handle.name;
      } else {
        // No save dialog in this browser: ask for the name on the first save and on Save as (exam #9).
        const file = this.fileName && !as ? this.fileName : await askFileName(suggested, PART_EXT);
        if (!file) return;
        named(file);
        await this.beforeSave(file);
        if (!this.store) return;
        bytes = await pack();
        downloadBlob(new Blob([bytes], { type: "application/zip" }), file);
        this.fileName = file;
      }
    } catch (err) {
      if ((err as Error).name === "AbortError") return;
      // the work stays unsaved (and in the journal); the old file is untouched
      toast(saveFailText(err, this.handle?.name || this.fileName || suggested), true, { label: t("Save as…"), run: () => void this.save(true) });
      return;
    }
    this.store.markSaved();
    journalDrop(this.doc.id);
    // Automatic snapshot of every save outside a vault (FR-STO-005).
    void snapshotSave(this.doc.id, bytes);
    this.host.saved?.(this.fileName, bytes);
    // The title and the document tab drop the unsaved mark and show the file's name.
    this.host.setDoc(this.docLabel());
    this.renderTree?.();
    toast(t("Saved {name}", { name: this.fileName }), "success");
  }

  /**
   * Macros set to run before a part is saved (FR-SC-143), after the file is chosen (the save dialog must open while
   * the key press still counts) and before the part is packed, so what they change is saved.
   */
  private async beforeSave(file: string) {
    if (!this.store || !this.host.macroEvent) return;
    await this.host.macroEvent({ kind: "save", part: this.doc.name, ...(file ? { file } : {}) });
  }

  /** Snapshots of the open part (FR-STO-005): restore one, or open it as a copy. */
  /**
   * External references (FR-ASM-030): every in-context plane of the part, with the component face it
   * follows and its state; each can be locked, and Lock all freezes them all (`PartDoc.ctxLocked`).
   */
  showExtRefs() {
    if (!this.store) return;
    let d = document.getElementById("mc-xref") as HTMLDialogElement | null;
    if (!d) {
      d = document.createElement("dialog");
      d.id = "mc-xref";
      d.className = "modal v-dlg";
      d.setAttribute("aria-labelledby", "mc-xref-title");
      document.body.appendChild(d);
      trapFocus(d, () => d!.open);
    }
    const dlg = d;
    const draw = () => {
      const refs = allCtxRefs(this.doc), all = !!this.doc.ctxLocked;
      const found = (r: AnyCtxRef) => !!this.context?.comps.some(c => c.comp === r.comp && (r.kind === "plane" ? c.faces.some(f => f.name === r.key) : !!c.edges?.some(e => [...e.faces].sort().join("|") === r.key))) || (r.kind === "plane" && !!this.context?.planes?.includes(`${r.comp}|${r.key}`));
      const state = (r: AnyCtxRef) => (all || r.locked ? t("Locked") : !this.context ? t("Out of context") : found(r) ? t("In context") : t("Missing"));
      dlg.innerHTML = `<h3 id="mc-xref-title">${esc(t("External References"))}</h3>`
        + `<p class="muted">${esc(t("Planes and converted edges this part takes from other components, made while editing it in the context of an assembly. Unlocked ones follow the components when the assembly changes."))}</p>`
        + (refs.length ? `<div class="v-scroll"><table class="v-table"><thead><tr><th>${esc(t("Feature"))}</th><th>${esc(t("Component"))}</th><th>${esc(t("Type"))}</th><th>${esc(t("State"))}</th><th>${esc(t("Lock"))}</th></tr></thead><tbody>${refs.map((ref, i) => { const f = ref.f; return  `<tr><td translate="no">${esc(featureLabel(f.name))}</td><td translate="no">${esc(ref.label ?? ref.comp)}</td><td>${esc(ref.kind === "plane" ? t("Sketch plane") : t("Converted edge"))}</td><td>${esc(state(ref))}</td><td><input type="checkbox" data-xlock="${i}"${ref.locked || all ? " checked" : ""}${all ? " disabled" : ""} aria-label="${esc(t("Lock"))} ${esc(featureLabel(f.name))}" /></td></tr>`; }).join("")}</tbody></table></div>`
          : `<p>${esc(t("This part has no external references. Edit it in context from an assembly (right-click a component) and sketch on another component's face to make one."))}</p>`)
        + `<div class="row end">${refs.length ? `<button class="btn" data-a="lockall">${esc(all ? t("Unlock all") : t("Lock all"))}</button>` : ""}<button class="btn" data-a="close">${esc(t("Close"))}</button></div>`;
      dlg.querySelector("[data-a=close]")!.addEventListener("click", () => dlg.close());
      dlg.querySelector("[data-a=lockall]")?.addEventListener("click", () => {
        this.store!.change(all ? "Unlock external references" : "Lock external references", doc => { if (all) delete doc.ctxLocked; else doc.ctxLocked = true; });
        draw();
      });
      dlg.querySelectorAll<HTMLInputElement>("[data-xlock]").forEach(b => b.addEventListener("change", () => {
        const i = +b.dataset.xlock!, on = b.checked;
        this.store!.change(on ? "Lock external reference" : "Unlock external reference", doc => { allCtxRefs(doc)[i]?.set(on); });
        draw();
      }));
    };
    draw();
    if (!dlg.open) dlg.showModal();
  }

  async showSnapshots() {
    if (!this.store) return;
    if (this.vault) { toast(t("This part is in a vault: its versions are in the Vault tab's History.")); return; }
    const id = this.doc.id;
    const list = await snapshotList(id);
    let d = document.getElementById("mc-snaps") as HTMLDialogElement | null;
    if (!d) {
      d = document.createElement("dialog");
      d.id = "mc-snaps";
      d.className = "modal v-dlg";
      d.setAttribute("aria-labelledby", "mc-snaps-title");
      document.body.appendChild(d);
      trapFocus(d, () => d!.open);
    }
    const dlg = d;
    const kb = (n: number) => (n < 1024 ? `${n} B` : `${(n / 1024).toFixed(1)} KB`);
    dlg.innerHTML = `<h3 id="mc-snaps-title">${esc(t("Snapshots"))}</h3>`
      + `<p class="muted">${esc(tApp("Every save keeps a snapshot of the part in this browser (the last {n}).", "Every save keeps a snapshot of the part in the app (the last {n}).", { n: SNAPSHOT_KEEP }))}</p>`
      + (list.length ? `<div class="v-scroll"><table class="v-table"><thead><tr><th>${esc(t("Saved"))}</th><th>${esc(t("Size"))}</th><th></th></tr></thead><tbody>${list.map((x, i) => `<tr><td>${esc(x.at.toLocaleString())}</td><td>${kb(x.size)}</td><td class="v-acts"><button class="btn small" data-snap-restore="${i}">${esc(t("Restore"))}</button><button class="btn small" data-snap-copy="${i}">${esc(t("Open as copy"))}</button></td></tr>`).join("")}</tbody></table></div>`
        : `<p>${esc(t("No snapshots yet: they are kept each time you save the part."))}</p>`)
      + `<div class="row end"><button class="btn" data-a="close">${esc(t("Close"))}</button></div>`;
    const read = async (i: number) => {
      const buf = await snapshotRead(id, list[i].name);
      if (!buf) { toast(t("The snapshot could not be read."), true); return null; }
      try { return await unpackPart(buf); } catch (err) { toast(t("Could not open {name}: {err}", { name: t("Snapshot"), err: t((err as Error).message) }), true); return null; }
    };
    dlg.querySelector("[data-a=close]")!.addEventListener("click", () => dlg.close());
    dlg.querySelectorAll<HTMLElement>("[data-snap-restore]").forEach(b => b.addEventListener("click", async () => {
      const snap = await read(+b.dataset.snapRestore!);
      if (!snap || !this.store) return;
      dlg.close();
      this.exitMode(false);
      // One undoable step: the whole document goes back to the snapshot.
      this.store.change("Restore snapshot", doc => {
        const keep = doc.id;
        for (const k of Object.keys(doc)) delete (doc as unknown as Record<string, unknown>)[k];
        Object.assign(doc, snap, { id: keep });
      });
      toast(t("Restored the snapshot of {time}", { time: list[+b.dataset.snapRestore!].at.toLocaleString() }), "success");
    }));
    dlg.querySelectorAll<HTMLElement>("[data-snap-copy]").forEach(b => b.addEventListener("click", async () => {
      const snap = await read(+b.dataset.snapCopy!);
      if (!snap) return;
      dlg.close();
      snap.id = uid("d_");
      this.load(snap, `${snap.name} (copy)${PART_EXT}`, null);
    }));
    dlg.showModal();
    dlg.querySelector<HTMLElement>("button")?.focus();
  }

  /** Export triangles of the shown bodies at a chord deviation `lin` mm and angle `ang` rad (view part 0), or null. */
  async exportMeshes(lin: number, ang: number): Promise<Map<number, ExportMesh> | null> {
    if (!this.store || !this.last?.data) return null;
    const r = await this.kernel.exportMesh("part", lin, ang);
    return new Map(r.map(m => [0, m.mesh]));
  }

  async exportStep() {
    if (!this.store) return;
    if (!this.last?.data) { toast(t("There is no body to export yet."), true); return; }
    try {
      const bytes = await this.kernel.step(this.doc.name, this.doc.color ?? DEFAULT_COLOR);
      downloadBlob(new Blob([bytes as BlobPart], { type: "model/step" }), `${this.fileStem()}.step`);
      toast(t("Saved as STEP"), "success");
    } catch (err) { toast(t("Export failed: {err}", { err: t(String((err as Error)?.message ?? err)) }), true); }
  }

  /** Unsaved parts from an earlier session (FR-STO-003): offered on the start screen. */
  private renderRecovery() {
    const box = $("#mc-recover");
    if (!box) return;
    const list = journalList().slice(0, 3);
    box.hidden = !list.length;
    box.innerHTML = list.length ? `<p class="muted">${esc(t("Unsaved work from an earlier session:"))}</p>` + list.map((j, i) =>
      `<div class="mc-rec"><button class="btn small" data-rec="${i}">${esc(t("Recover {name}", { name: recoverName(j) }))}</button><span class="muted">${esc(new Date(j.at).toLocaleString())}</span><button class="icon" data-drop="${i}" title="${esc(t("Discard"))}" aria-label="${esc(t("Discard"))}">✕</button></div>`).join("") : "";
    box.querySelectorAll<HTMLElement>("[data-rec]").forEach(b => b.addEventListener("click", () => this.recover(list[+b.dataset.rec!])));
    box.querySelectorAll<HTMLElement>("[data-drop]").forEach(b => b.addEventListener("click", () => { journalDrop(list[+b.dataset.drop!].doc.id); this.renderRecovery(); }));
  }

  private async recover(j: JournalEntry) {
    const name = recoverName(j);
    if (j.kind === "part") {
      this.load(j.doc, j.fileName, null);
      // Recovered work is unsaved until saved again.
      this.store!.markUnsaved();
      this.host.setDoc(this.docLabel());
      this.warm();
    } else if (!this.host.recover || !(await this.host.recover(j))) return;
    toast(t("Recovered {name}. Save it to keep it.", { name }));
  }

  // ---------- pointer and keys ----------

  /** Capture-phase handlers on the viewport: sketching takes left clicks; pick modes take clicks. */
  private bindDom() {
    const vp = this.host.vp;
    const canvas = this.host.viewer.renderer.domElement;
    const onCanvas = (e: Event) => e.target === canvas;
    // In a sketch the left button draws, so the middle button orbits (as in other CAD apps) and the right one pans.
    // Ctrl+drag of a tree row onto a flat face or a plane pastes a copy there (FR-HIS-014), before the file drop.
    const featDrag = (e: DragEvent) => !!e.dataTransfer?.types.includes(FEATURE_DRAG) && this.mode.kind === "none";
    vp.addEventListener("dragover", e => {
      if (!featDrag(e)) return;
      e.preventDefault(); e.stopPropagation();
      if (e.dataTransfer) e.dataTransfer.dropEffect = e.ctrlKey ? "copy" : "none";
    }, true);
    vp.addEventListener("drop", e => {
      if (!featDrag(e)) return;
      e.preventDefault(); e.stopPropagation();
      const id = e.dataTransfer!.getData(FEATURE_DRAG);
      if (!e.ctrlKey || !id) return;
      const plane = this.pickRef(e as unknown as PointerEvent);
      if (!plane) { toast(t("Select a plane or a flat face to paste on."), true); return; }
      if (this.copyFeature(id, true)) this.pasteFeature(plane);
    }, true);
    vp.addEventListener("pointerdown", e => {
      // Middle button as in other CAD apps: with Ctrl it pans (the controls pan a rotate button held with Ctrl), with Shift it zooms.
      const mb = this.host.viewer.controls.mouseButtons;
      if (e.button === 1 && e.shiftKey && e.target === this.host.viewer.renderer.domElement) { e.stopPropagation(); e.preventDefault(); this.host.viewer.dragZoom(e.clientY, 1); return; }
      mb.MIDDLE = e.ctrlKey || e.metaKey || this.mode.kind === "sketch" || getPref("middle") === "rotate" ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN;
    }, true);
    vp.addEventListener("pointerdown", e => {
      if (!onCanvas(e)) return;
      this.down = { x: e.clientX, y: e.clientY };
      const m = this.mode;
      // The edge under a right-click, taken before the view controls react to the button.
      this.rightHit = e.button === 2 && m.kind === "feature" && (m.draft.type === "fillet" || m.draft.type === "chamfer") ? this.host.edgeAt(e.clientX, e.clientY) : null;
      // Mouse gestures (FR-UI-024): a right-drag runs a command; the view controls never see this button.
      if (e.button === 2 && this.gestureStart(e)) { e.stopPropagation(); e.preventDefault(); return; }
      if (m.kind === "sketch" && m.editor.pointerDown(e)) { e.stopPropagation(); e.preventDefault(); return; }
      if (e.button === 0 && m.kind === "feature" && m.draft.type === "sketch3d" && this.drag3dStart(e, m.draft)) { e.stopPropagation(); e.preventDefault(); return; }
      if (e.button === 0 && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && m.kind === "none" && this.planeDragStart(e)) { e.stopPropagation(); e.preventDefault(); return; }
      if (e.button === 0 && this.arrowHit(e)) {
        // Dragging the depth arrow: the orbit controls never see this button.
        e.stopPropagation();
        e.preventDefault();
        this.startArrowDrag(e);
      }
    }, true);
    vp.addEventListener("pointermove", e => { this.pointer = { x: e.clientX, y: e.clientY }; this.pointerIn = e.target === this.host.viewer.renderer.domElement; }, true);
    vp.addEventListener("pointerleave", () => { this.pointerIn = false; if (this.mode.kind === "sketch") this.mode.editor.pointerGone(); });
    // Box selection (FR-SEL-008): a left drag from empty space draws a box instead of orbiting.
    this.bindPlaneSizing();
    window.addEventListener("pointerdown", e => this.boxDown(e), true);
    window.addEventListener("pointermove", e => this.boxMove(e), true);
    window.addEventListener("pointerup", e => this.boxUp(e), true);
    // Ctrl+Shift+Tab held (FR-UI-105): a click on a see-through hidden body shows it.
    window.addEventListener("pointerdown", e => {
      if (!this.ghostGroup.visible || e.button !== 0 || e.target !== this.host.viewer.renderer.domElement) return;
      const key = this.ghostAt(e.clientX, e.clientY);
      if (!key) return;
      e.preventDefault(); e.stopPropagation();
      this.setBody(key, { hidden: false });
    }, true);
    window.addEventListener("keyup", e => { if (this.ghostGroup.visible && (e.key === "Tab" || e.key === "Control" || e.key === "Shift" || e.key === "Meta")) this.showGhosts(false); });
    window.addEventListener("blur", () => this.showGhosts(false));
    vp.addEventListener("pointermove", e => {
      if (this.arrowDrag) { e.stopPropagation(); this.moveArrow(e); return; }
      if (!onCanvas(e)) return;
      const m = this.mode;
      if (m.kind === "feature" && m.draft.type === "sketch3d" && !e.buttons) this.move3d(e, m.draft);
      if (m.kind === "sketch" && m.editor.pointerMove(e)) e.stopPropagation();
      else if (!e.buttons && (this.arrow || this.sketchPickable(m))) {
        // The grab hand over a drag arrow; a pointer over a sketch a click would take (profile or axis).
        canvas.style.cursor = this.arrow && this.arrowHit(e) ? "grab" : m.kind === "feature" && this.sketchPickable(m) && this.sketchUnder(e, m.draft as ExtrudeFeature, m.index) ? "pointer" : "";
      }
    }, true);
    vp.addEventListener("pointerup", e => {
      if (this.arrowDrag) { e.stopPropagation(); this.endArrowDrag(); return; }
      if (!onCanvas(e)) return;
      const m = this.mode;
      if (m.kind === "sketch") {
        const d0 = this.down;
        this.down = null;
        // Right-click without a drag: the sketch menu (FR-SK-045). Not stopped: the view controls must see the button go up.
        if (e.button === 2 && d0 && Math.hypot(e.clientX - d0.x, e.clientY - d0.y) <= 4) { this.sketchMenu(e); return; }
        if (m.editor.pointerUp(e)) e.stopPropagation();
        return;
      }
      const d = this.down;
      this.down = null;
      // Not stopped either: the view controls must see the right button go up.
      if (e.button === 2 && d && Math.hypot(e.clientX - d.x, e.clientY - d.y) <= 4) { if (!this.edgeMenu(e)) this.commandMenu(e); return; }
      if (e.button !== 0 || !d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4) return;
      // Measuring inside the command: Smart measure takes the click (main.ts), the feature does not.
      if (m.kind === "feature" && this.measuring) return;
      if (e.altKey && !this.host.forced?.() && (m.kind === "feature" || m.kind === "plane")) { this.altPick(e); return; }
      // Not stopped: the orbit controls must see the button go up. Smart measure skips these clicks (`picking`).
      if (m.kind === "none" && this.simHook?.active()) { this.simHook.click(e); return; }
      if (m.kind === "none" && this.multi && !e.ctrlKey && !e.metaKey) { this.multi = null; this.drawDecor(); }
      if (m.kind === "none") { if (e.detail < 2) this.hideInstant(); const at = { x: e.clientX, y: e.clientY }, alt = e.altKey; setTimeout(() => this.showContextBar(at, alt), 0); }
      else if (m.kind === "plane") this.pickPlane(e);
      else if (m.kind === "feature" && m.draft.type === "fillet" && m.draft.kind === "face" && m.focus === "hold") this.pickEdge(e);
      else if (m.kind === "feature" && m.draft.type === "fillet" && m.draft.kind) this.pickFaceSet(e, m.draft);
      else if (m.kind === "feature" && m.draft.type === "chamfer" && m.draft.mode === "vertex") this.pickChamferVertex(e, m.draft);
      else if (m.kind === "feature" && m.draft.type === "fillet" && m.focus === "sbv") this.pickSetback(e, m.draft);
      else if (m.kind === "feature" && (m.draft.type === "fillet" || m.draft.type === "chamfer" || (m.draft.type === "curve" && m.draft.kind === "composite"))) this.pickEdge(e);
      else if (m.kind === "feature" && m.draft.type === "smflange" && m.draft.end === "vertex" && (m.focus === "smvertex" || (!m.draft.vertex && m.draft.edges.length > 0))) {
        const v = this.pickVertex(e);
        if (v) { m.draft.vertex = v; m.focus = undefined; this.draftChanged(); }
      } else if (m.kind === "feature" && (m.draft.type === "smflange" || m.draft.type === "smhem" || m.draft.type === "smcorner" || m.draft.type === "smrip" || m.draft.type === "smmiter" || m.draft.type === "smswept")) this.pickSmEdge(e, m.draft);
      else if (m.kind === "feature" && (m.draft.type === "smclosed" || m.draft.type === "smcross")) this.pickSmFace(e, m.draft);
      else if (m.kind === "feature" && m.draft.type === "smform") this.placeForm(e, m.draft);
      else if (m.kind === "feature" && (m.draft.type === "smunfold" || m.draft.type === "smfold")) this.pickUnfold(e, m.draft);
      else if (m.kind === "feature" && m.draft.type === "smrelief") this.pickRelief(e, m.draft);
      else if (m.kind === "feature" && m.draft.type === "smgusset") this.pickGusset(e, m.draft);
      else if (m.kind === "feature" && m.draft.type === "smtabslot") this.pickTabSlot(e, m.draft);
      else if (m.kind === "feature" && (m.draft.type === "smconvert" || m.draft.type === "sminsert")) this.pickConvert(e, m.draft);
      else if (m.kind === "feature" && m.draft.type === "curve" && m.draft.kind === "projected") this.pickCopy(e);
      else if (m.kind === "feature" && m.draft.type === "sketch3d") this.pick3d(e, m.draft);
      else if (m.kind === "feature" && isScoped(m.draft) && m.focus === "scope") this.pickScope(e, m.draft);
      else if (m.kind === "feature" && hasContours(m.draft) && m.focus === "contours") this.pickContour(e, m.draft);
      else if (m.kind === "feature" && m.draft.type === "plane") {
        this.pickPlaneItem(e, m.draft);
      } else if (m.kind === "feature" && m.draft.type === "extrude" && this.extrudeTarget(m.draft, m.focus)) {
        const f = m.draft, tg = this.extrudeTarget(f, m.focus)!;
        if (tg === "body") {
          const h = this.host.faceAt(e.clientX, e.clientY);
          const fr = h ? this.faceRef(h.faceId) : null;
          if (!fr || fr.name.startsWith(`${f.id}:`)) { toast(t("Click a face of a body.")); return; }
          f.upToBody = fr;
        } else if (tg === "body2") {
          const h = this.host.faceAt(e.clientX, e.clientY);
          const fr = h ? this.faceRef(h.faceId) : null;
          if (!fr || fr.name.startsWith(`${f.id}:`)) { toast(t("Click a face of a body.")); return; }
          f.upToBody2 = fr;
        } else if (tg === "start-vertex" || tg === "vertex" || tg === "vertex2") {
          const v = this.pickVertex(e);
          if (!v) return;
          if (tg === "vertex") f.upToVertex = v; else if (tg === "vertex2") f.upToVertex2 = v; else { f.startVertex = v; m.focus = "upto"; }
        } else {
          // The sketch's own plane is never an end: a click through it takes the face behind (a reference plane
          // drawn above the body would otherwise always win and fail with "The face is in the sketch plane").
          const own = (this.store?.feature(f.sketch) as SketchFeature | undefined)?.plane;
          const r = this.pickRef(e, tg === "start-surface" ? undefined : own);
          if (!r) return;
          if (tg === "upto") f.upTo = r; else if (tg === "upto2") f.upTo2 = r; else { f.startRef = r; m.focus = "upto"; }
        }
        this.draftChanged();
      } else if (m.kind === "feature" && (m.draft.type === "revolve" || m.draft.type === "revsurf") && (this.pickSketchIn(e, m.draft, m.index) || this.pickRevAxis(e, m.draft, m.index))) {
        // a sketch clicked: the profile or the axis; a straight edge: the axis
      } else if (m.kind === "feature" && m.draft.type === "extrude" && this.pickSketchIn(e, m.draft, m.index)) {
        // another sketch clicked: the profile
      } else if (m.kind === "feature" && m.draft.type === "revolve" && m.draft.end === "upto") {
        const r = this.pickRef(e, (this.store?.feature(m.draft.sketch) as SketchFeature | undefined)?.plane);
        if (r) { m.draft.upTo = r; this.draftChanged(); }
      } else if (m.kind === "feature" && (m.draft.type === "axis" || m.draft.type === "point")) this.pickRefGeometry(e, m.draft);
      else if (m.kind === "feature" && m.draft.type === "csys") this.pickCsys(e, m.draft);
      else if (m.kind === "feature" && isBodyOp(m.draft)) this.pickBody(e);
      else if (m.kind === "feature" && (m.draft.type === "shell" || m.draft.type === "draft" || m.draft.type === "split" || m.draft.type === "delface" || m.draft.type === "moveface" || m.draft.type === "dome" || m.draft.type === "wrap" || m.draft.type === "deform" || m.draft.type === "offsurf" || isCopy(m.draft))) this.pickCopy(e);
      else if (m.kind === "feature" && (m.draft.type === "knit" || m.draft.type === "thicken" || m.draft.type === "replaceface" || m.draft.type === "trimsurf" || m.draft.type === "fillsurf" || m.draft.type === "extendsurf" || m.draft.type === "untrimsurf")) this.pickSurface(e);
      else if (m.kind === "feature" && isWeldFeature(m.draft)) { m.focus = weldPick(this.weldCtx(m.index), e, m.draft, m.focus) as Focus | undefined; this.draftChanged(); }
      else if (m.kind === "feature" && m.draft.type === "hole") this.pickHole(e, m.draft);
      else if (m.kind === "feature" && m.draft.type === "thread") {
        const hit = this.host.edgeAt(e.clientX, e.clientY);
        if (hit?.edge && this.setThreadEdge(m.draft, hit.edge)) this.draftChanged();
        else toast(t("Pick a round edge of a cylinder."));
      }
    }, true);
    vp.addEventListener("contextmenu", e => {
      // The edge helpers open on the button going up without a drag (a right-drag pans).
      const m = this.mode;
      // A finger held still (FR-UI-091) opens what a right-click without a drag opens; lifting it then picks nothing.
      if (isLongPress(e) && onCanvas(e) && this.active) {
        e.preventDefault();
        this.down = null;
        if (m.kind === "sketch") this.sketchMenu(e);
        else if (m.kind === "none") { if (!this.geometryMenu(e)) this.showContextBar({ x: e.clientX, y: e.clientY }, false); }
        else { this.rightHit = m.kind === "feature" && (m.draft.type === "fillet" || m.draft.type === "chamfer") ? this.host.edgeAt(e.clientX, e.clientY) : null; if (!this.edgeMenu(e)) this.commandMenu(e); }
        return;
      }
      if (onCanvas(e) && (m.kind === "sketch" || (m.kind === "feature" && (m.draft.type === "fillet" || m.draft.type === "chamfer")))) e.preventDefault();
    }, true);
    vp.addEventListener("dblclick", e => {
      const m = this.mode;
      if (onCanvas(e) && m.kind === "sketch" && m.editor.doubleClick()) e.stopPropagation();
      else if (onCanvas(e) && m.kind === "none") this.showInstant(e.clientX, e.clientY);
    }, true);
    window.addEventListener("keydown", e => this.key(e), true);
    // Closing the window with unsaved work: main.ts asks and keeps every unsaved document (open or in a tab).

    $("#new-part").addEventListener("click", () => this.newPart());
    $("#empty-new").addEventListener("click", () => this.newPart());
    // The corner mirrors the panel: a sketch pattern / move / rotate panel takes its own ✓ and ✕ first.
    const inner = (k: string) => this.mode.kind === "sketch" && (this.mode.editor.pattern || (this.mode.editor.tool === "convert" && this.mode.editor.converting) || this.mode.editor.offsetting) ? $("#mc-pm").querySelector<HTMLButtonElement>(`[data-a=${k}]`) : null;
    $("#mc-ok").addEventListener("click", () => { const b = inner("pok"); if (b) b.click(); else this.ok(); });
    document.querySelectorAll<HTMLElement>("#mc-empty [data-plane]").forEach(b => b.addEventListener("click", () => void this.createSketch({ std: b.dataset.plane as "XY" })));
    // A first click in a value field selects the whole value, so typing replaces it; the next click places the caret.
    let fresh: HTMLInputElement | null = null;
    document.addEventListener("pointerdown", e => { const i = e.target as HTMLInputElement; fresh = i.matches?.("#mc-pm input[data-num], #mc-pm input[data-int], #mc-pm input.pm-n") && document.activeElement !== i ? i : null; }, true);
    document.addEventListener("click", e => { const i = fresh; fresh = null; if (i && e.target === i && i.selectionStart === i.selectionEnd) i.select(); });
    // The menu closes on a click elsewhere, Esc, scrolling or resizing.
    document.addEventListener("pointerdown", e => { if (!(e.target as HTMLElement).closest?.("#mc-menu")) this.closeMenu(); }, true);
    window.addEventListener("resize", () => this.closeMenu());
    $("#mc-cancel").addEventListener("click", () => { const b = inner("pcancel"); if (b) b.click(); else void this.cancel(); });
  }

  private key(e: KeyboardEvent) {
    if (!this.store) return;
    // An open drawing owns the keyboard: Ctrl+Z there undid the part's last feature (drawings exam #1).
    if (document.getElementById("app")?.classList.contains("drawing")) return;
    const tg = e.target as HTMLElement;
    const k = e.key.toLowerCase();
    const mod = e.ctrlKey || e.metaKey;
    // A list of the Study tab keeps the focus after a change, and has no undo of its own: Ctrl+Z / Ctrl+Y still reach the document.
    const studyList = mod && (k === "z" || k === "y") && (!!tg.matches?.("#sim-tree select")
      // …and so does a field of the Study tab that holds what the document holds (nothing typed in it to undo)
      || (!!tg.matches?.("#sim-tree input") && ((tg as HTMLInputElement).type !== "text" || (tg as HTMLInputElement).value === (tg as HTMLInputElement).defaultValue)));
    if ((tg.matches?.("input, select, textarea") && !studyList) || tg.closest?.("dialog, .ai-hdl")) return;
    // A menu open over a command handles its own keys (Esc closes it, not the command), and so does a selection box (Delete clears it).
    if ((tg.closest?.("#mc-menu") && this.mode.kind !== "none") || tg.closest?.("#sel-other")) return;
    if (tg.matches?.(".pm-box[data-clearable]") && (e.key === "Delete" || e.key === "Backspace" || e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey))) return;
    const stop = () => { e.preventDefault(); e.stopPropagation(); };
    if (this.tabKey(e)) { stop(); return; }
    if (this.mode.kind === "none" && this.simHook?.active() && this.simHook.key(e)) { stop(); return; }
    // Custom shortcuts (gap list U1) before the built-in letters, in a part or a sketch.
    const custom = (this.mode.kind === "none" || this.mode.kind === "sketch") && !e.repeat ? commandFor(loadShortcuts(), comboOf(e)) : null;
    if (custom) { stop(); if (custom === "import") this.importBodyFile(); else this.command(custom); return; }
    if (mod && k === "s") { stop(); void this.save(e.shiftKey); return; }
    if (mod && !e.shiftKey && k === "z") { stop(); this.undo(); return; }
    if (mod && (k === "y" || (e.shiftKey && k === "z"))) { stop(); this.redo(); return; }
    // In a sketch Ctrl+B keeps it and leaves, as in other CAD apps.
    if (mod && k === "b") { stop(); if (this.mode.kind === "sketch") this.ok(); else this.forceRebuild(false); return; }
    if (mod && k === "k" && !e.shiftKey && !e.altKey) { stop(); this.commandSearch(); return; }
    if (mod && k === "q") { stop(); this.forceRebuild(true); return; }
    // Copy and paste features (FR-HIS-014): Ctrl+C on a tree row, Ctrl+V with a plane or flat face selected.
    // Ctrl+C / Ctrl+V of sketch entities, as in a CAD app's sketcher: the copy lands at the pointer.
    if (mod && !e.shiftKey && !e.altKey && k === "c" && this.mode.kind === "sketch") { const n = this.mode.editor.copySelection(); if (n) { stop(); toast(t("Copied {n} sketch entities. Ctrl+V pastes them at the pointer.", { n })); } return; }
    if (mod && !e.shiftKey && !e.altKey && k === "v" && this.mode.kind === "sketch" && this.mode.editor.canPaste) { stop(); this.mode.editor.paste(); this.renderPanel(); return; }
    if (mod && !e.shiftKey && !e.altKey && k === "c" && this.mode.kind === "none" && !window.getSelection()?.toString()) { if (this.copyFeature()) stop(); return; }
    if (mod && !e.shiftKey && !e.altKey && k === "v" && this.mode.kind === "none" && this.clip) { stop(); this.pasteFeature(); return; }
    // Ctrl+Enter: OK and the same command again in a feature; leaves a sketch (FR-UI-044, FR-UI-106).
    if (mod && k === "enter" && !e.altKey && (this.mode.kind === "feature" || this.mode.kind === "sketch")) { stop(); this.ok(this.mode.kind === "feature"); return; }
    // Ctrl+A in a sketch selects every sketch entity, as in other CAD apps, not the page's text (exam #91).
    if (mod && k === "a" && !e.shiftKey && !e.altKey && this.mode.kind === "sketch") { stop(); this.mode.editor.selectAll(); this.renderPanel(); return; }
    if (mod || e.altKey) return;
    if (e.key === "F5") { stop(); this.toggleFilterBar(); return; }
    // Esc closes the magnifying glass first (FR-SEL-010; its own listener takes it).
    if (k === "escape" && document.querySelector(".mag-lens")) return;
    // Measuring inside a command (gap list M8): Esc goes back to picking; M turns it on and off.
    if (k === "escape" && this.measuring) { stop(); this.setMeasuring(false); return; }
    if (k === "m" && this.mode.kind === "feature" && !e.repeat) { stop(); this.setMeasuring(!this.measuring); return; }
    // Shift+D: breadcrumbs and the confirmation corner to the cursor (FR-SEL-009; D stays the distance tool).
    if (k === "d" && e.shiftKey && this.pointerIn && (document.getElementById("mc-crumbs") || this.mode.kind !== "none")) { stop(); this.crumbsToCursor(); return; }
    if (k === "escape" && this.mode.kind === "none" && !document.querySelector("#mc-menu:not([hidden])")) this.letGo();
    if (k === "escape" && this.mode.kind === "none") { this.hideCrumbs(); if (this.multi || this.pushFace != null) { this.multi = null; this.pushFace = null; this.drawDecor(); } }
    if (k === "escape" && document.querySelector("#mc-sbar")) { stop(); this.hideShortcutBar(); return; }
    // The context bar belongs to the face or edge just picked: one Esc drops both, so Smart measure's result clears too.
    if (k === "escape" && document.querySelector("#mc-cbar")) { this.hideShortcutBar(); if (this.mode.kind !== "none") { stop(); return; } }
    if (k === "escape" && this.instant && this.mode.kind === "none" && !document.querySelector("#mc-menu:not([hidden])")) { stop(); this.hideInstant(); return; }
    const m = this.mode;
    // S: the shortcut bar at the cursor (CAD app habit, FR-UI-023).
    if (k === "s" && !e.shiftKey && (m.kind === "sketch" || m.kind === "none")) { stop(); this.showShortcutBar(); return; }
    if (m.kind === "sketch") {
      if (k === "enter" && m.editor.tool === "convert" && m.editor.converting?.items.length) { stop(); m.editor.convertOk(); this.renderBar(); this.renderPanel(); return; }
      if (k === "enter" && m.editor.pattern) { stop(); m.editor.patternOk(); this.renderPanel(); return; }
      if (k === "enter" && m.editor.offsetting) { stop(); m.editor.offsetOk(); this.renderBar(); this.renderPanel(); return; }
      if (k === "enter") { stop(); this.ok(); return; }
      // Offset: digits typed over the sketch are the distance.
      if (m.editor.offsetting && /^[0-9.]$/.test(e.key)) {
        const inp = $("#mc-pm").querySelector<HTMLInputElement>("[data-a=od]");
        if (inp) { stop(); inp.focus(); inp.value = e.key; inp.dispatchEvent(new Event("input", { bubbles: true })); return; }
      }
      // K: Add relation (FR-UI-054): the relations valid for the selection in a menu at the cursor.
      if (k === "k" && !e.shiftKey) { stop(); this.relationMenu(); return; }
      // A tool key also refreshes the panel: the fillet radius, chamfer and offset distances show there.
      if (m.editor.key(e)) { stop(); this.renderBar(); this.renderPanel(); return; }
      // In a new sketch with nothing drawn yet Esc does nothing: it is pressed by habit, and ✕ leaves.
      // Esc with nothing left to clear leaves an unchanged sketch; a changed one stays open (✕ discards), so a stray Esc
      // followed by Enter can't throw the sketch away (exam bug 44).
      if (k === "escape") { stop(); if (this.sketchEmpty(m)) return; if (!this.sketchChanged(m)) void this.cancel(); else if (this.escTold !== m) { this.escTold = m; toast(t("The sketch has changes: ✓ keeps them, ✕ discards them.")); } }
      return;
    }
    if (m.kind === "feature" && m.draft.type === "sketch3d") {
      // 3D sketch (FR-SK-080): Tab turns the sketch plane, Esc ends the chain, Delete removes the selection.
      const s3 = this.s3(m.draft);
      if (k === "tab") { stop(); s3.plane = s3.plane === "XY" ? "YZ" : s3.plane === "YZ" ? "ZX" : "XY"; this.renderPanel(); this.drawDecor(); return; }
      if (k === "escape" && (s3.anchor || s3.tool)) { stop(); if (s3.arcEnd) s3.arcEnd = null; else if (s3.anchor) { s3.anchor = null; s3.spline = null; } else s3.tool = null; this.cursor3d = null; this.renderPanel(); this.drawDecor(); return; }
      if (k === "escape" && s3.sel.length) { stop(); s3.sel = []; this.renderPanel(); this.drawDecor(); return; }
      // Esc with nothing left to clear leaves an unchanged 3D sketch; a changed one stays open (✕ discards it), as in the 2D sketch.
      if (k === "escape" && this.changed3d(m.draft)) { stop(); toast(t("The sketch has changes: ✓ keeps them, ✕ discards them.")); return; }
      if ((k === "delete" || k === "backspace") && s3.sel.length) { stop(); this.delete3d(m.draft); return; }
    }
    if (m.kind === "feature" || m.kind === "plane" || m.kind === "props" || m.kind === "eq" || m.kind === "cfg") {
      if (k === "escape") { stop(); void this.cancel(); }
      else if (k === "enter" && !tg.closest?.("#mc-tree")) { stop(); this.ok(); }
      // A number typed right after the command opened goes into its first value (Depth, Radius…), as in other CAD apps.
      else if (m.kind === "feature" && !mod && !e.altKey && /^[0-9.]$/.test(e.key) && tg.id === "mc-pm") {
        const inp = VALUE_KEYS.map(q => tg.querySelector<HTMLInputElement>(`input[data-num="${q}"], input[data-int="${q}"]`)).find(x => !!x && !x.disabled && !x.closest("[hidden]"));
        if (inp) { e.stopImmediatePropagation(); inp.focus(); inp.select(); }
      }
      return;
    }
    const inTree = !!tg.closest?.("#tab-features");
    // Enter with no command running repeats the last feature command (FR-UI-111).
    if (k === "enter" && !inTree && !e.shiftKey && this.lastCmd && !tg.matches?.("button, a, summary, [role=treeitem], [role=tab], [role=menuitem]")) { stop(); toast(t("Repeat: {name}", { name: this.cmdLabel(this.lastCmd) })); this.command(this.lastCmd); return; }
    // Shift+C folds the whole tree (FR-HIS-013).
    if (k === "c" && e.shiftKey && m.kind === "none") { stop(); this.collapseAll(); return; }
    const feat = this.selected ? this.store.feature(this.selected) : undefined;
    if ((k === "delete" || k === "backspace") && feat && inTree) { stop(); void this.deleteMany(this.pickedFeatures()); }
    // Delete on a body or folder row does what its menu's Delete does (it did nothing).
    else if ((k === "delete" || k === "backspace") && inTree && m.kind === "none" && this.selected?.startsWith("body:")) { stop(); this.deleteBody(this.selected.slice(5)); }
    else if ((k === "delete" || k === "backspace") && inTree && m.kind === "none" && this.selected?.startsWith("folder:") && this.selected !== "folder:bodies" && this.selected !== "folder:cutlist") { stop(); this.deleteFolder(this.selected.slice(7)); }
    else if (k === "f2" && (feat || (m.kind === "none" && this.renamable(this.selected)))) { stop(); this.startRename(this.selected!); }
  }

  private pickPlane(e: PointerEvent) {
    const m = this.mode;
    if (m.kind === "plane" && m.edit?.pickX) { this.pickSketchX(e, m.edit); return; }
    const r = this.pickRef(e);
    if (r) this.planePicked(r);
  }

  /** A plane picked while asking for one: a new sketch on it, or the new plane of the sketch being edited. */
  private planePicked(r: PlaneRef) {
    const m = this.mode;
    if (m.kind !== "plane") return;
    if (!m.edit) { void this.createSketch(r); return; }
    const i = this.doc.features.findIndex(f => f.id === m.edit!.id);
    if ("plane" in r && (r.plane === m.edit.id || this.doc.features.findIndex(f => f.id === r.plane) > i)) { toast(t("That plane comes after the sketch in the tree."), true); return; }
    m.edit.plane = r;
    this.renderPanel();
    void this.rebuild();
  }

  /** Sketch orientation (FR-SK-002 P2): a straight model edge clicked while choosing the X axis. */
  private pickSketchX(e: PointerEvent, ed: NonNullable<Extract<Mode, { kind: "plane" }>["edit"]>) {
    const hit = this.host.edgeAt(e.clientX, e.clientY);
    if (!hit?.edge || hit.edge.type !== "line") { toast(t("Click a straight edge for the sketch X axis."), true); return; }
    const ref = this.refOfEdge(hit.edge);
    if (!ref) return;
    ed.xAxis = { edge: ref, ...(ed.xAxis?.flip ? { flip: true } : {}) };
    ed.pickX = false;
    this.renderPanel();
    this.renderBar();
    void this.rebuild();
  }

  /** Edit sketch plane (FR-SK-007): pick another plane or flat face; the sketch keeps its geometry in its own coordinates. */
  editSketchPlane(id: string) {
    const sk = this.store?.feature(id);
    if (!sk || sk.type !== "sketch") return;
    if (this.isFrozen(id)) { this.frozenToast(); return; }
    this.exitMode(false);
    this.mode = { kind: "plane", edit: { id, plane: structuredClone(sk.plane), ...(sk.xAxis ? { xAxis: structuredClone(sk.xAxis) } : {}) } };
    this.selected = id;
    this.renderAll();
    this.panelFocus();
    void this.rebuild();
  }

  /** A plane under the pointer: a standard or reference plane drawn in the view, or a flat model face, whichever is nearer. */
  private pickRef(e: PointerEvent, skip?: PlaneRef): PlaneRef | null {
    const v = this.host.viewer, r = v.renderer.domElement.getBoundingClientRect();
    const rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), v.camera);
    // `skip`: a plane that cannot be the answer (an extrude's own sketch plane): the click goes through it to what lies behind.
    const skipKey = skip ? JSON.stringify(skip) : "";
    const ph = (this.host.forced?.() ? [] : rc.intersectObjects(this.planeMeshes, false)).find(h => !skipKey || JSON.stringify(h.object.userData.ref) !== skipKey);
    const f = this.host.faceAt(e.clientX, e.clientY);
    const fd = f ? new THREE.Vector3(...f.point).distanceTo(rc.ray.origin) : Infinity;
    // A face beats the standard planes (drawn over the whole model); reference planes count when nearer.
    // A face of another component (edit in context) counts when nothing of the part is nearer.
    const cx = this.ctxAt(e.clientX, e.clientY);
    if (cx && cx.dist < fd && (!ph || "std" in (ph.object.userData.ref as PlaneRef) || cx.dist <= ph.distance)) {
      if (!cx.ref) toast(t("A sketch needs a flat face or a plane."), true);
      return cx.ref;
    }
    if (f && (!ph || "std" in (ph.object.userData.ref as PlaneRef) || fd <= ph.distance + 1e-6)) return this.planeOfFace(f.faceId);
    return ph ? (ph.object.userData.ref as PlaneRef) : null;
  }

  // ---------- Plane: up to three references (FR-REF-002) ----------

  /** The plane draft whose conditions someone set by hand (its id): picks no longer change them. */
  private planeTouched: string | null = null;
  /** The plane a new draft starts from only because it needs one (its id): the first pick replaces it. */
  private planeFresh: string | null = null;
  /** How many planes ✓ makes, at equal steps (a new plane at a distance from one other). */
  private planeCount = 1;

  /** Where a plane's reference is now, as the shown model has it; null when it is gone. */
  private planeItemGeo(i: PlaneItem): RefGeo | null {
    const data = this.host.viewer.parts[0]?.data, names = this.last?.faceNames ?? [];
    const face = (r: FaceRef) => {
      let best: FaceInfo | null = null, bd = Infinity;
      names.forEach((n, k) => { const f = data?.faces[k]; if (n !== r.name || !f) return; const d = r.hint ? Math.hypot(f.centroid[0] - r.hint[0], f.centroid[1] - r.hint[1], f.centroid[2] - r.hint[2]) : 0; if (d < bd) { bd = d; best = f; } });
      return best as FaceInfo | null;
    };
    const frame = (f: Frame | undefined): RefGeo | null => (f ? { k: "plane", p: f.o, n: f.n, x: f.x } : null);
    if (i.plane) {
      const p = i.plane;
      if ("std" in p) return frame(STD_FRAMES[p.std]);
      if ("plane" in p) return frame(this.last?.frames[p.plane]);
      if ("ctx" in p) return { k: "plane", p: p.ctx.p, n: p.ctx.n };
      const f = face(p.face);
      return f?.normal ? { k: "plane", p: f.centroid, n: f.normal } : null;
    }
    if (i.point) {
      if ("point" in i.point) { const f = this.last?.frames[i.point.point]; return f ? { k: "point", p: f.o } : null; }
      return { k: "point", p: i.point.at };
    }
    const l = i.line;
    if (l?.std) return { k: "axis", p: [0, 0, 0], d: l.std === "X" ? [1, 0, 0] : l.std === "Y" ? [0, 1, 0] : [0, 0, 1], r: 0 };
    if (l?.axis) { const f = this.last?.frames[l.axis]; return f ? { k: "axis", p: f.o, d: f.n, r: 0 } : null; }
    if (l?.edge) {
      const e = this.edgeOf(l.edge);
      if (e?.type === "line" && e.dir) return { k: "axis", p: e.mid, d: e.dir, r: 0 };
      return e && (e.type === "circle" || e.type === "arc") && e.center && e.axis ? { k: "axis", p: e.center, d: e.axis, r: e.radius ?? 0, c: true } : null;
    }
    if (l?.face) {
      const f = face(l.face);
      const a = faceAxis(f ?? undefined);
      return a && { k: "axis", p: a.o, d: a.d, r: a.r };
    }
    return null;
  }

  private setPlane(f: PlaneFeature, items: PlaneItem[]) {
    setPlaneItems(f, items, i => { const g = this.planeItemGeo(i); return g?.k === "axis" && !g.c; });
  }
  private planeSlot(focus: Focus | undefined) { return focus === "pr2" ? 2 : focus === "pr1" ? 1 : 0; }

  /** A reference picked for the open plane: into the box in focus, or out again when it is in one. */
  private takePlaneItem(f: PlaneFeature, item: Omit<PlaneItem, "how">) {
    const m = this.mode;
    if (m.kind !== "feature") return;
    let items = this.planeFresh === f.id ? [] : planeItems(f);
    this.planeFresh = null;
    const it: PlaneItem = { ...item, how: "coincident" }, geo = this.planeItemGeo(it);
    if (!geo) { toast(t("Pick a plane, a flat or round face, a straight or round edge, or a vertex."), true); return; }
    const same = items.findIndex(x => itemKey(x) === itemKey(it)), slot = Math.min(this.planeSlot(m.focus), items.length);
    if (same >= 0) items.splice(same, 1);
    else if (items.length < 3 && slot >= items.length) items.push(it);
    else items[slot] = it;
    const at = items.indexOf(it), gs = items.map(x => this.planeItemGeo(x));
    if (gs.every(g => g)) {
      const hows = guessHows(gs as RefGeo[]);
      items = items.map((x, k) => (this.planeTouched === f.id && k !== at ? x : { ...x, how: hows[k], flip: hows[k] === x.how ? x.flip : undefined }));
    }
    if (items.length > 1) this.planeCount = 1;
    this.setPlane(f, items);
    m.focus = (["base", "pr1", "pr2"] as Focus[])[Math.min(items.length, 2)];
    this.draftChanged();
  }

  /** A click in the view: a vertex or an edge right under the pointer, else what a plane pick takes, else a round face. */
  private pickPlaneItem(e: PointerEvent, f: PlaneFeature) {
    const v = this.host.viewer, r = v.renderer.domElement.getBoundingClientRect(), ed = this.host.edgeAt(e.clientX, e.clientY)?.edge;
    if (ed) {
      const scr = (p: V3): [number, number] => { const q = v.parts[0] ? v.toWorld(v.parts[0], p).project(v.camera) : new THREE.Vector3(...p).project(v.camera); return [r.left + ((q.x + 1) / 2) * r.width, r.top + ((1 - q.y) / 2) * r.height]; };
      const away = (p: V3) => { const s = scr(p); return Math.hypot(s[0] - e.clientX, s[1] - e.clientY); };
      const ref = this.refOfEdge(ed);
      if (ref && !ed.closed && Math.min(away(ed.start), away(ed.end)) <= 7) { this.takePlaneItem(f, { point: { edge: ref, at: away(ed.start) <= away(ed.end) ? ed.start : ed.end } }); return; }
      let near = Infinity;
      for (let k = 0; k + 5 < ed.pts.length; k += 3) {
        const a = scr([ed.pts[k], ed.pts[k + 1], ed.pts[k + 2]]), b = scr([ed.pts[k + 3], ed.pts[k + 4], ed.pts[k + 5]]), dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
        const u = L ? Math.max(0, Math.min(1, ((e.clientX - a[0]) * dx + (e.clientY - a[1]) * dy) / L)) : 0;
        near = Math.min(near, Math.hypot(a[0] + u * dx - e.clientX, a[1] + u * dy - e.clientY));
      }
      if (ref && near <= 4 && (ed.type === "line" || ed.type === "circle" || ed.type === "arc")) { this.takePlaneItem(f, { line: { edge: ref } }); return; }
    }
    const h = this.host.faceAt(e.clientX, e.clientY), fi = h ? v.parts[0]?.data.faces[h.faceId] : undefined, fr = h && faceAxis(fi ?? undefined) ? this.faceRef(h.faceId) : null;
    if (fr) { this.takePlaneItem(f, { line: { face: fr } }); return; }
    const p = this.pickRef(e);
    if (p) this.takePlaneItem(f, { plane: p });
  }

  private planeItemText(i: PlaneItem): string {
    if (i.plane) return this.refLabel(i.plane);
    if (i.point) return "point" in i.point ? featureLabel(this.store?.feature(i.point.point)?.name ?? "?") : t("Vertex");
    if (i.line?.std) return t(`${i.line.std} axis`);
    if (i.line?.axis) return featureLabel(this.store?.feature(i.line.axis)?.name ?? "?");
    const g = this.planeItemGeo(i), sh = g ? shapeOf(g) : null;
    return i.line?.edge ? (sh === "circle" ? t("Circular edge") : t("Straight edge")) : sh === "cylinder" ? t("Cylindrical face") : t("Round face");
  }

  /** The Plane panel's boxes: each reference with its condition, value and side, and the next empty one. */
  private planePanel(f: PlaneFeature, focus: Focus | undefined, isNew: boolean, group: (l: string, inner: string, extra?: string) => string, numField: (key: string, label: string, n: Num, q: "length" | "angle") => string): string {
    const items = planeItems(f), st = this.last?.statuses.find(x => x.id === f.id), on = Math.min(this.planeSlot(focus), items.length);
    const more = !items.length || st?.code === "E-PLN-MORE";
    const state = !items.length ? t("Click a face, an edge, a vertex or a plane in the view or the tree.") : more ? t("These references leave the plane free: add another one.") : st?.ok ? t("The plane is fully defined.") : "";
    const slot = (k: number) => {
      const it = items[k], g = it && this.planeItemGeo(it), text = it ? this.planeItemText(it) : "";
      const how = (h: PlaneHow) => `<button type="button" class="btn small${it.how === h ? " on" : ""}" data-how="${h}" data-i="${k}" aria-pressed="${it.how === h}"><span aria-hidden="true">${icon(HOW_ICON[h])}</span> ${esc(t(HOW_LABEL[h]))}</button>`;
      return group(t(PLANE_SLOTS[k]), `<div class="pm-field pm-wide"><button type="button" class="pm-box${on === k ? " focus" : ""}" data-pref="${k}" aria-label="${esc(t(PLANE_SLOTS[k]))}${text ? `: ${esc(text)}` : ""}" translate="no">${esc(text)}</button></div>`
        + (it && g ? `<div class="pm-mates" role="group" aria-label="${esc(t("Condition"))}">${howsOf(g).map(how).join("")}</div>` : "")
        + (it?.how === "offset" ? numField("offset", t("Distance"), f.offset, "length") : it?.how === "angle" ? numField("angle", t("Angle"), f.angle ?? { v: Math.PI / 4 }, "angle") : "")
        + (it && ["offset", "angle", "tangent", "mid"].includes(it.how) && !(it.how === "mid" && k > 0) ? `<label class="chk pm-chk"><input type="checkbox" data-pflip="${k}"${it.flip ? " checked" : ""} />${esc(t("Reverse"))}</label>` : "")
        + (isNew && k === 0 && items.length === 1 && it.how === "offset" ? `<label class="pm-field"><span>${esc(t("Number of planes"))}</span><input type="number" min="1" max="100" step="1" data-pcount value="${this.planeCount}" /></label>` : "")
        + (!it ? `<label class="pm-field"><span>${esc(t("Or an axis"))}</span><select data-paxis><option value=""></option>${(["X", "Y", "Z"] as const).map(a => `<option value="${a}">${esc(t(`${a} axis`))}</option>`).join("")}</select></label>` : ""));
    };
    return (state ? `<p class="pm-help" role="status" data-v="plstate">${esc(state)}</p>` : "") + [0, 1, 2].filter(k => k <= items.length).map(slot).join("");
  }

  private bindPlanePanel(pm: HTMLElement, f: PlaneFeature) {
    const m = this.mode;
    if (m.kind !== "feature") return;
    const put = (items: PlaneItem[]) => { this.planeFresh = null; this.setPlane(f, items); this.draftChanged(); };
    pm.querySelectorAll<HTMLElement>("[data-pref]").forEach(b => {
      const k = Number(b.dataset.pref), go = () => { m.focus = (["base", "pr1", "pr2"] as Focus[])[k]; this.renderPanel(); };
      b.addEventListener("click", go);
      wireClearBox(b, { key: `pl${k}`, name: t(PLANE_SLOTS[k]), filled: k < planeItems(f).length, clear: () => { const l = planeItems(f); l.splice(k, 1); m.focus = (["base", "pr1", "pr2"] as Focus[])[Math.min(k, l.length)]; put(l); }, pick: go });
    });
    pm.querySelectorAll<HTMLElement>("[data-how]").forEach(b => b.addEventListener("click", () => {
      const l = planeItems(f), k = Number(b.dataset.i), was = l[k].how, how = b.dataset.how as PlaneHow;
      this.planeTouched = f.id;
      l[k] = { ...l[k], how, flip: undefined };
      // A mid plane is a condition on both; leaving it, the other reference keeps the plane's direction.
      const o = l.findIndex((x, j) => j !== k && x.plane);
      if (o >= 0 && how === "mid") l[o] = { ...l[o], how: "mid" };
      else if (o >= 0 && was === "mid") {
        const a = this.planeItemGeo(l[k]), c = this.planeItemGeo(l[o]);
        const par = a?.k === "plane" && c?.k === "plane" && Math.abs(a.n[0] * c.n[0] + a.n[1] * c.n[1] + a.n[2] * c.n[2]) > 1 - 1e-6;
        l[o] = { ...l[o], how: par ? "parallel" : "perpendicular" };
      }
      put(l);
    }));
    pm.querySelectorAll<HTMLInputElement>("[data-pflip]").forEach(b => b.addEventListener("change", () => { const l = planeItems(f), k = Number(b.dataset.pflip); l[k] = { ...l[k], flip: b.checked || undefined }; put(l); }));
    pm.querySelector<HTMLInputElement>("[data-pcount]")?.addEventListener("change", e => {
      const i = e.target as HTMLInputElement, n = Number(i.value);
      if (!Number.isInteger(n) || n < 1 || n > 100) { i.setAttribute("aria-invalid", "true"); toast(t("Type a whole number from 1 to 100."), true); return; }
      this.planeCount = n; this.drawDecor();
    });
    pm.querySelector<HTMLSelectElement>("[data-paxis]")?.addEventListener("change", e => { const v = (e.target as HTMLSelectElement).value; if (v) this.takePlaneItem(f, { line: { std: v as "X" } }); });
  }

  /** The open feature's draft changed: panel, decorations and preview. */
  /** What the weldment panels and picks see (FR-FT-121); `index` is where the edited feature goes. */
  private weldCtx(index: number): WeldCtx {
    return {
      doc: this.doc, before: this.doc.features.slice(0, index), selected: this.selected, last: this.last,
      faceAt: (x, y) => this.host.faceAt(x, y), faceRef: id => this.faceRef(id), faceType: id => this.host.viewer.parts[0]?.data.faces[id]?.type,
      toScreen: p => {
        const v = this.host.viewer, r = v.renderer.domElement.getBoundingClientRect(), q = new THREE.Vector3(...p).project(v.camera);
        return q.z > 1 ? null : [r.left + ((q.x + 1) / 2) * r.width, r.top + ((1 - q.y) / 2) * r.height];
      },
      changed: () => this.draftChanged(),
    };
  }
  private draftChanged() { this.flowFocus(); this.renderPanel(); this.drawDecor(); void this.rebuild(); }

  /**
   * FR-UI-109: the required selection boxes of a panel in order. `one` = the box is done with one item (a plane, an
   * edge, a body), so focus moves on by itself once it has it; boxes that take many items keep focus.
   */
  /** The sketch regions an extrude or revolve can pick from (FR-FT-010): the axis of a revolve left out when it is construction. */
  private contourRegions(f: ContourFeature): { sk: SketchFeature; regions: Region[] } | null {
    const sk = this.store?.feature(f.sketch);
    if (sk?.type !== "sketch") return null;
    const ax = f.type === "revolve" ? sk.ents.find(e => e.id === f.axis) : undefined;
    return { sk, regions: sketchRegions(sk, new Set(ax?.cons ? [ax.id] : [])) };
  }

  /** The sketch does not make plain closed regions (crossing or branching curves), but its curves still bound some: the contours must be picked. */
  private needsContours(f: ContourFeature): boolean {
    const sk = this.store?.feature(f.sketch);
    if (sk?.type !== "sketch" || !sketchProfile(sk).error) return false;
    return !!this.contourRegions(f)?.regions.length;
  }

  /** The sketch region under a screen point (FR-FT-010), -1 when the pointer is outside every region. */
  private contourAt(x: number, y: number, f: ContourFeature): { cr: { sk: SketchFeature; regions: Region[] }; i: number } | null {
    const cr = this.contourRegions(f);
    if (!cr) return null;
    const fr = this.frameOf(cr.sk);
    const v = this.host.viewer, r = v.renderer.domElement.getBoundingClientRect();
    const rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), v.camera);
    const n = new THREE.Vector3(...fr.n), o = new THREE.Vector3(...fr.o);
    const hit = rc.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(n, o), new THREE.Vector3());
    const at: V2 | null = hit ? [hit.clone().sub(o).dot(new THREE.Vector3(...fr.x)), hit.clone().sub(o).dot(new THREE.Vector3(...fr.y))] : null;
    return { cr, i: at ? regionAt(cr.regions, at) : -1 };
  }

  /** A click while Selected Contours has focus: the region under the pointer is added, or taken off when picked already. */
  private pickContour(e: PointerEvent, f: ContourFeature) {
    const hit = this.contourAt(e.clientX, e.clientY, f);
    if (!hit) return;
    const { cr, i } = hit;
    if (i < 0) { toast(t("Click inside a closed region of the sketch.")); return; }
    const list = (f.contours ?? []).filter(q => regionAt(cr.regions, q) >= 0);
    const k = list.findIndex(q => regionAt(cr.regions, q) === i);
    if (k >= 0) list.splice(k, 1); else list.push(regionPoint(cr.regions[i]));
    if (list.length) f.contours = list; else delete f.contours;
    this.ctHover = -2;
    this.draftChanged();
  }

  /** Hovering while Selected Contours has focus (a CAD app's region pre-highlight): the region under the pointer lights up blue. */
  private hoverContour(x: number | null, y = 0) {
    const m = this.mode;
    const f = m.kind === "feature" && m.focus === "contours" && hasContours(m.draft) ? m.draft : null;
    const hit = f && x !== null ? this.contourAt(x, y, f) : null;
    const i = hit?.i ?? -1;
    if (i === this.ctHover) return;
    this.ctHover = i;
    for (const c of [...this.ctHoverGroup.children]) {
      this.ctHoverGroup.remove(c);
      (c as THREE.Mesh).geometry?.dispose();
      ((c as THREE.Mesh).material as THREE.Material | undefined)?.dispose();
    }
    if (hit && i >= 0) {
      const fr = this.frameOf(hit.cr.sk);
      const mesh = this.regionMesh(hit.cr.regions[i], fr, 0x339af0, 0.3);
      mesh.userData.contourHover = i;
      this.ctHoverGroup.add(mesh);
    }
    this.host.viewer.renderer.domElement.style.cursor = f && i >= 0 ? "pointer" : "";
    this.host.viewer.invalidate();
  }

  /** A sketch region as a flat see-through fill on its sketch plane, drawn over the model. */
  private regionMesh(rg: Region, fr: Frame, color: number, opacity: number): THREE.Mesh {
    const mtx = new THREE.Matrix4().makeBasis(new THREE.Vector3(...fr.x), new THREE.Vector3(...fr.y), new THREE.Vector3(...fr.n)).setPosition(...fr.o);
    const shape = new THREE.Shape(rg.outer.map(p => new THREE.Vector2(p[0], p[1])));
    shape.holes = rg.holes.map(h => new THREE.Path(h.map(p => new THREE.Vector2(p[0], p[1]))));
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthTest: false, depthWrite: false }));
    mesh.applyMatrix4(mtx);
    mesh.renderOrder = 2400;
    return mesh;
  }

  /** Selected contours on the sketch plane: the sketch while they are picked, and the picked regions filled. */
  private drawContours(f: ContourFeature, picking: boolean, dark: boolean) {
    if (!picking && !f.contours?.length) return;
    const cr = this.contourRegions(f);
    if (!cr) return;
    const fr = this.frameOf(cr.sk);
    if (picking) this.lines(sketchSegments(cr.sk, fr), dark ? 0x8ab4ff : 0x1d4ed8, 1.4);
    const picked = new Set((f.contours ?? []).map(q => regionAt(cr.regions, q)).filter(i => i >= 0));
    // A cut's regions take the cut preview's yellow, so a picked region never reads as material being added.
    const cut = f.type !== "planesurf" && f.op === "cut";
    const [fill, edge] = cut ? CONTOUR_CUT : CONTOUR_BOSS;
    const outline: number[] = [];
    const at = (p: [number, number]) => [0, 1, 2].map(k => fr.o[k] + fr.x[k] * p[0] + fr.y[k] * p[1]);
    for (const i of picked) {
      const rg = cr.regions[i];
      const mesh = this.regionMesh(rg, fr, fill, picking ? 0.35 : 0.18);
      mesh.userData.contour = i;
      mesh.userData.contourCut = cut;
      this.decor.add(mesh);
      // Its outline in a darker shade, so neighbouring picked regions stay apart.
      for (const loop of [rg.outer, ...rg.holes]) loop.forEach((p, k) => outline.push(...at(p), ...at(loop[(k + 1) % loop.length])));
    }
    this.lines(outline, edge, picking ? 2 : 1.4);
  }

  /** The Selected Contours box (FR-FT-010): how many regions are picked, or that the whole sketch is used. */
  /**
   * Feature scope (FR-FT-007): for a cut, or a boss with Merge result, in a part with several bodies,
   * All bodies or the bodies picked in the view.
   */
  private scopeGroup(f: ScopedFeature, focus: Focus | undefined): string {
    const op = f.type === "hole" ? "cut" : f.op;
    if (f.type !== "hole" && f.op === "boss" && f.merge === false) return "";
    if ((this.last?.bodies?.length ?? 0) < 2 && f.scope === undefined) return "";
    const all = f.scope === undefined, n = f.scope?.length ?? 0, on = focus === "scope";
    const label = n ? t("{n} body|{n} bodies", { n }) : t("None");
    return `<fieldset class="pm-group"><legend>${esc(t("Feature scope"))}</legend>`
      + `<label class="chk pm-chk"><input type="checkbox" data-k="scopeAll"${all ? " checked" : ""} />${esc(t("All bodies"))}</label>`
      + (all ? "" : `<div class="pm-field"><span>${esc(t("Bodies"))}</span><button class="pm-box${on ? " focus" : ""}" data-focus="scope" aria-label="${esc(t("Feature scope"))}: ${esc(label)}" translate="no">${esc(label)}</button></div>`
        + `<p class="pm-help muted pm-ask">${esc(op === "cut" ? t("Click a face of each body to cut; the other bodies are left as they are.") : t("Click a face of each body to merge with; the other bodies are left as they are."))}</p>`)
      + `</fieldset>`;
  }

  /** Feature scope: a click on a body's face adds it, a click on a picked body takes it off. */
  private pickScope(e: PointerEvent, f: ScopedFeature) {
    const hit = this.host.faceAt(e.clientX, e.clientY);
    const fr = hit ? this.faceRef(hit.faceId) : null;
    if (!fr || fr.name.startsWith(`${f.id}:`)) { toast(t("Click a face of a body.")); return; }
    const list = f.scope ?? (f.scope = []);
    const j = list.findIndex(x => x.name === fr.name);
    if (j >= 0) list.splice(j, 1); else list.push(fr);
    this.draftChanged();
  }

  private contoursGroup(f: ContourFeature, focus: Focus | undefined): string {
    const n = f.contours?.length ?? 0, need = this.needsContours(f), on = focus === "contours";
    const label = n ? t("{n} region|{n} regions", { n }) : t("All regions");
    return `<fieldset class="pm-group"><legend>${esc(t("Selected Contours"))}</legend>`
      + `<div class="pm-field"><span>${esc(t("Contours"))}</span><button class="pm-box${on ? " focus" : ""}" data-focus="contours" data-k="focus-contours" aria-label="${esc(t("Selected Contours"))}: ${esc(label)}">${esc(label)}</button></div>`
      + (on || need ? `<p class="pm-help muted">${esc(need && !n ? t("The sketch's curves cross or branch: click the regions to use in the view.") : t("Click regions of the sketch in the view; click a picked one again to take it off."))}</p>` : "")
      + (n ? `<button class="btn small" data-k="clearContours">${esc(t("Use all regions"))}</button>` : "")
      + `</fieldset>`;
  }

  private boxFlow(d: Feature): { focus: Focus; filled: boolean; one: boolean }[] {
    const seeds = (f: CopyFeature) => f.copy === "faces" ? !!f.faces?.length : f.copy === "bodies" ? !!f.bodies?.length : f.features.length > 0;
    switch (d.type) {
      // The boxes fill in order by themselves (`takePlaneItem`).
      case "plane": return [];
      case "draft": return [{ focus: "nplane", filled: !!d.plane, one: true }, { focus: "faces", filled: d.kind === "parting" ? !!d.parting?.length : d.faces.length > 0, one: false }];
      case "hole": return [{ focus: "hplane", filled: !!d.plane, one: true }, ...(d.end === "upto" || d.end === "offset" ? [{ focus: "hupto" as Focus, filled: !!d.upTo, one: true }] : d.end === "vertex" ? [{ focus: "hupto" as Focus, filled: !!d.upToVertex, one: true }] : []), { focus: "pts", filled: holeCount(d) > 0, one: false }];
      case "mirror": return [{ focus: "mplane", filled: !!d.plane, one: true }, { focus: "seeds", filled: seeds(d), one: false }];
      case "lpattern": return [{ focus: "seeds", filled: seeds(d), one: false }, { focus: "dir", filled: !!d.dir, one: true }];
      case "cpattern": return [{ focus: "seeds", filled: seeds(d), one: false }, { focus: "dir", filled: !!d.axis, one: true }];
      case "spattern": return d.src === "fill" ? [{ focus: "seeds", filled: seeds(d), one: false }, { focus: "fregion", filled: !!d.region, one: true }] : [];
      case "csys": return [{ focus: "origin", filled: !!d.origin, one: true }, { focus: "cz", filled: !!d.z, one: true }, { focus: "cx", filled: !!d.x, one: true }];
      case "combine": case "indent": return [{ focus: "main", filled: !!d.main, one: true }, { focus: "bodies", filled: d.tools.length > 0, one: false }];
      case "trimsurf": return [{ focus: "tsurf", filled: !!d.surface, one: true }, { focus: "ttool", filled: !!d.tool, one: true }];
      case "revolve": case "planesurf": return this.needsContours(d) ? [{ focus: "contours", filled: !!d.contours?.length, one: false }] : [];
      case "extrude": return [
        ...(this.needsContours(d) ? [{ focus: "contours" as Focus, filled: !!d.contours?.length, one: false }] : []),
        ...(d.start === "surface" ? [{ focus: "start" as Focus, filled: !!d.startRef, one: true }] : d.start === "vertex" ? [{ focus: "start" as Focus, filled: !!d.startVertex, one: true }] : []),
        ...(d.end === "upto" || d.end === "offset" ? [{ focus: "upto" as Focus, filled: !!d.upTo, one: true }] : d.end === "vertex" ? [{ focus: "upto" as Focus, filled: !!d.upToVertex, one: true }] : d.end === "body" ? [{ focus: "upbody" as Focus, filled: !!d.upToBody, one: true }] : []),
        ...(!dir2Apart(d) ? [] : d.end2 === "upto" || d.end2 === "offset" ? [{ focus: "upto2" as Focus, filled: !!d.upTo2, one: true }] : d.end2 === "vertex" ? [{ focus: "upto2" as Focus, filled: !!d.upToVertex2, one: true }] : d.end2 === "body" ? [{ focus: "upbody2" as Focus, filled: !!d.upToBody2, one: true }] : [])];
      default: return [];
    }
  }
  private flowWas = new WeakMap<object, string>();
  /** Moves focus to the next empty required box when the focused one-item box has just been filled (FR-UI-109). */
  private flowFocus() {
    const m = this.mode;
    if (m.kind !== "feature") return;
    const flow = this.boxFlow(m.draft);
    const key = flow.filter(b => b.filled).map(b => b.focus).join(",");
    const was = this.flowWas.get(m);
    this.flowWas.set(m, key);
    if (was == null) return;
    const i = flow.findIndex(b => b.focus === m.focus);
    if (i < 0 || !flow[i].one || !flow[i].filled || was.split(",").includes(flow[i].focus)) return;
    const next = flow.slice(i + 1).find(b => !b.filled) ?? flow.slice(0, i).find(b => !b.filled);
    if (next) m.focus = next.focus;
  }
  /** The box a panel opens on (FR-UI-109): the given one, unless it is a filled one-item box, then the first empty required box. */
  /** A panel that opens takes the keyboard (WCAG 2.4.3): Tab goes on from it, not from the top of the page. The panel itself, not a button, so Enter does not press anything. */
  private panelFocus() {
    const a = document.activeElement;
    if (a && a !== document.body && (a as HTMLElement).isConnected && !(a as HTMLElement).closest("#cm, #mc-tree, #mc-bar")) return;
    const pm = document.getElementById("mc-pm");
    if (!pm || pm.hidden) return;
    focusPanel(pm);
  }

  private openFocus(d: Feature, focus: Focus | undefined): Focus | undefined {
    const flow = this.boxFlow(d);
    const cur = flow.find(b => b.focus === focus);
    if (focus && (!cur || !cur.filled || !cur.one)) return focus;
    return flow.find(b => !b.filled)?.focus ?? focus;
  }

  /** A plane reference in words: "Top (XY)", "Plane1", "Face of Extrude1". */
  /** What a click in the view sets while an extrude is edited (FR-FT-012/013). */
  private extrudeTarget(f: ExtrudeFeature, focus: Focus | undefined): "start-surface" | "start-vertex" | "upto" | "vertex" | "body" | "upto2" | "vertex2" | "body2" | null {
    const e2 = dir2Apart(f) ? f.end2 : undefined;
    const t2 = e2 === "upto" || e2 === "offset" ? "upto2" : e2 === "vertex" ? "vertex2" : e2 === "body" ? "body2" : null;
    const filled2 = t2 === "upto2" ? !!f.upTo2 : t2 === "vertex2" ? !!f.upToVertex2 : !!f.upToBody2;
    if (t2 && (focus === "upto2" || focus === "upbody2")) return t2;
    if (f.start === "surface" && (focus === "start" || !f.startRef)) return "start-surface";
    if (f.start === "vertex" && (focus === "start" || !f.startVertex)) return "start-vertex";
    const t1 = f.end === "upto" || f.end === "offset" ? "upto" : f.end === "vertex" ? "vertex" : f.end === "body" ? "body" : null;
    const filled1 = t1 === "upto" ? !!f.upTo : t1 === "vertex" ? !!f.upToVertex : !!f.upToBody;
    // Direction 1's box unless it is filled and Direction 2 still waits for its reference.
    if (t1 && !(t2 && filled1 && !filled2)) return t1;
    return t2;
  }

  /** A vertex under the pointer: the end of the edge under it nearer the click on screen. */
  private pickVertex(e: PointerEvent): VertexRef | null {
    const ed = this.host.edgeAt(e.clientX, e.clientY)?.edge;
    if (!ed) { toast(t("Pick a vertex: click near the end of an edge.")); return null; }
    const ref = this.refOfEdge(ed);
    if (!ref) return null;
    const v = this.host.viewer, r = v.renderer.domElement.getBoundingClientRect();
    const scr = (p: V3) => { const q = new THREE.Vector3(...p).project(v.camera); return Math.hypot(r.left + ((q.x + 1) / 2) * r.width - e.clientX, r.top + ((1 - q.y) / 2) * r.height - e.clientY); };
    return { edge: ref, at: scr(ed.start) <= scr(ed.end) ? ed.start : ed.end };
  }

  /** Vertex chamfer (FR-FT-041): a click near an edge end toggles that corner. */
  private pickChamferVertex(e: PointerEvent, f: ChamferFeature) {
    const v = this.pickVertex(e);
    if (!v || "point" in v) return;
    const list = (f.vertices ??= []);
    const i = list.findIndex(x => !("point" in x) && Math.hypot(x.at[0] - v.at[0], x.at[1] - v.at[1], x.at[2] - v.at[2]) < 1e-6);
    if (i >= 0) list.splice(i, 1); else list.push(v);
    this.drawDecor(); this.renderPanel(); void this.rebuild();
  }

  /** Setback fillet (FR-FT-033): a click near an edge end toggles that corner, set back twice the radius to start with. */
  private pickSetback(e: PointerEvent, f: FilletFeature) {
    const v = this.pickVertex(e);
    if (!v || "point" in v) return;
    const list = (f.setbacks ??= []);
    const i = list.findIndex(x => !("point" in x.v) && Math.hypot(x.v.at[0] - v.at[0], x.v.at[1] - v.at[1], x.v.at[2] - v.at[2]) < 1e-6);
    if (i >= 0) list.splice(i, 1); else list.push({ v, d: 2 * f.radius.v });
    if (!list.length) delete f.setbacks;
    this.drawDecor(); this.renderPanel(); void this.rebuild();
  }

  private vertexLabel(r: VertexRef | undefined): string {
    if (!r) return t("None");
    if ("point" in r) { const f = this.store?.feature(r.point); return f ? featureLabel(f.name) : t("Missing"); }
    return t("Vertex ({x}, {y}, {z})", { x: trimNum(r.at[0], 3), y: trimNum(r.at[1], 3), z: trimNum(r.at[2], 3) });
  }

  private refLabel(r: PlaneRef | undefined): string {
    if (!r) return t("None");
    if ("std" in r) return stdLabel(this.doc, r.std);
    if ("plane" in r) { const f = this.store?.feature(r.plane); return f ? featureLabel(f.name) : t("Missing"); }
    // A plane of the assembly or of a component is named itself; a face by what it is on.
    if ("ctx" in r) return r.ctx.face.startsWith("@") ? t("{name} (external)", { name: r.ctx.label ?? r.ctx.comp }) : t("Face of {name} (external)", { name: r.ctx.label ?? r.ctx.comp });
    const owner = this.store?.feature(r.face.name.split(":")[0]);
    return owner ? t("Face of {name}", { name: featureLabel(owner.name) }) : t("Face");
  }

  /**
   * Fillet profile (FR-FT-030 P2): circular, conic with its rho, or curvature continuous. Straight edges
   * between flat faces only; the kernel says so for others.
   */
  private profileFields(f: FilletFeature): string {
    const p = f.profile ?? "";
    const opts = ([["", t("Circular")], ["conic", t("Conic")], ["curvature", t("Curvature continuous")]] as const)
      .map(([v, l]) => `<option value="${v}"${p === v ? " selected" : ""}>${esc(l)}</option>`).join("");
    let html = `<label class="pm-field"><span>${esc(t("Cross section"))}</span><select data-k="fprofile">${opts}</select></label>`;
    if (p === "conic") html += `<label class="pm-field"><span>${esc(t("Rho"))}</span><span class="pm-in"><input type="text" inputmode="decimal" data-rho="1" value="${esc(trimNum(f.rho ?? 0.5, 4))}" aria-describedby="mc-rhobad mc-rhohelp" spellcheck="false" /></span></label>`
      + `<p class="pm-help pm-warn" role="alert" id="mc-rhobad" data-v="rhobad" hidden></p>`
      + `<p class="pm-help muted" id="mc-rhohelp">${esc(t("Rho from 0.05 to 0.95: smaller is flatter, larger runs closer to the corner; 0.41 is about a circle."))}</p>`;
    if (p === "curvature") html += `<p class="pm-help muted">${esc(t("The curve meets both faces with no jump in curvature, so the reflections run on smoothly."))}</p>`;
    if (p) html += `<p class="pm-help muted">${esc(t("Straight edges between flat faces only."))}</p>`;
    return html;
  }

  /**
   * Face fillet and full round (FR-FT-032): a click toggles a face in the focused face set; the first
   * face of a set moves the focus on (set 1, then the centre for a full round, then set 2).
   */
  private pickFaceSet(e: PointerEvent, f: FilletFeature) {
    const m = this.mode;
    if (m.kind !== "feature") return;
    const hit = this.host.faceAt(e.clientX, e.clientY);
    const fr = hit ? this.faceRef(hit.faceId) : null;
    if (!fr || fr.name.startsWith(`${f.id}:`)) { toast(t("Pick a face.")); return; }
    const focus = m.focus === "fs2" || m.focus === "fc" ? m.focus : "fs1";
    const list = focus === "fs2" ? (f.faces2 ??= []) : focus === "fc" ? (f.center ??= []) : (f.faces1 ??= []);
    const i = list.findIndex(x => x.name === fr.name && (!x.hint || !fr.hint || Math.hypot(x.hint[0] - fr.hint[0], x.hint[1] - fr.hint[1], x.hint[2] - fr.hint[2]) < 1e-3));
    if (i >= 0) list.splice(i, 1);
    else {
      // A face sits in one set only.
      for (const other of [f.faces1, f.faces2, f.center]) if (other && other !== list) { const j = other.findIndex(x => x.name === fr.name); if (j >= 0) other.splice(j, 1); }
      list.push(fr);
      if (list.length === 1) m.focus = focus === "fs1" ? (f.kind === "full" && !f.center?.length ? "fc" : f.faces2?.length ? focus : "fs2") : focus === "fc" && !f.faces2?.length ? "fs2" : focus;
    }
    this.draftChanged();
  }

  /** Edge flange and hem (FR-FT-120): a click toggles a straight sheet edge; edges the draft itself made are skipped. */
  /** Closed corner: a click toggles a flange end face (a side face across the sheet's thickness). */
  private pickSmFace(e: PointerEvent, f: { id: string; type: string; faces: { name: string; hint?: V3 }[] }) {
    const hit = this.host.faceAt(e.clientX, e.clientY);
    const fr = hit ? this.faceRef(hit.faceId) : null;
    if (f.type === "smcross") {
      // Cross break: a flat face of a panel, its top or bottom.
      if (!fr || fr.name.startsWith(`${f.id}:`) || !/:p\d+:(top|bot)$/.test(fr.name)) { toast(t("Pick a flat face of the sheet (its top or bottom).")); return; }
    } else if (!fr || fr.name.startsWith(`${f.id}:`) || /:(top|bot|in|out)$/.test(fr.name) || !/:p\d+:/.test(fr.name)) { toast(t("Pick an end face of a flange (a side face across its thickness).")); return; }
    const i = f.faces.findIndex(x => x.name === fr.name);
    if (i >= 0) f.faces.splice(i, 1); else f.faces.push(fr);
    this.draftChanged();
  }

  /** Forming tool: a click on a panel's top or bottom face adds a tool there (a click on another face starts over on it). */
  private placeForm(e: PointerEvent, f: SmFormFeature) {
    const hit = this.host.faceAt(e.clientX, e.clientY);
    const fr = hit ? this.faceRef(hit.faceId) : null;
    const st = this.last?.sheet;
    if (!hit || !fr || !st || fr.name.startsWith(`${f.id}:`) || !/:p\d+:(top|bot)$/.test(fr.name)) { toast(t("Pick a flat face of the sheet (its top or bottom).")); return; }
    const p = flatPointOn(st, fr.name, hit.point);
    if (!p) { toast(t("Pick a flat face of the sheet (its top or bottom).")); return; }
    if (fr.name !== f.face.name) { f.face = fr; f.pts = []; }
    f.pts.push([p[0], p[1]]);
    this.draftChanged();
  }

  /** Sheet metal gusset: a click on a bend puts the rib there (centred when the panel says so). */
  private pickGusset(e: PointerEvent, f: SmGussetFeature) {
    const hit = this.host.faceAt(e.clientX, e.clientY);
    const fr = hit ? this.faceRef(hit.faceId) : null;
    const st = this.last?.sheet;
    const b = fr && st ? bendOfFace(st, fr.name) : undefined;
    if (!b || !hit) { toast(t("Pick a bend for the gusset.")); return; }
    if (f.bend !== b.id) f.bend = b.id;
    if (f.at) {
      const l = Math.hypot(b.a1[0] - b.a0[0], b.a1[1] - b.a0[1]), e2 = [(b.a1[0] - b.a0[0]) / l, (b.a1[1] - b.a0[1]) / l];
      const p0 = smApply(b.M, [b.a0[0], b.a0[1], 0]), d = smApplyDir(b.M, [e2[0], e2[1], 0]);
      const at = (hit.point[0] - p0[0]) * d[0] + (hit.point[1] - p0[1]) * d[1] + (hit.point[2] - p0[2]) * d[2];
      const w = f.width.v / 2;
      f.at = { v: Math.round(Math.min(Math.max(at, w), l - w) * 100) / 100 };
    }
    this.draftChanged();
  }

  /** Tab and slot: a click on a straight outline edge of a flat sheet face sets the tab edge; a click on a face sets the slot face. */
  private pickTabSlot(e: PointerEvent, f: SmTabSlotFeature) {
    const ed = this.host.edgeAt(e.clientX, e.clientY)?.edge;
    const ref = ed && ed.type === "line" ? this.edgeRefs([ed])[0] : undefined;
    if (ref && !ref.faces.some(n => n.startsWith(`${f.id}:`)) && ref.faces.some(n => /:p\d+:(top|bot)$/.test(n)) && ref.faces.some(n => /:p\d+:(?!top$|bot$)[^:]+$/.test(n))) {
      f.edge = ref;
      this.draftChanged();
      return;
    }
    const hit = this.host.faceAt(e.clientX, e.clientY);
    const fr = hit ? this.faceRef(hit.faceId) : null;
    if (!fr || fr.name.startsWith(`${f.id}:`)) { toast(f.edge ? t("Pick the face the tabs go through.") : t("Pick a straight edge of the sheet for the tabs.")); return; }
    f.face = fr;
    this.draftChanged();
  }

  /** Convert to Sheet Metal: the first click picks the fixed face; then clicks on its straight edges toggle bend edges
   * (a click on another face makes that the fixed face). Picks are on the solid before the feature. */
  private pickConvert(e: PointerEvent, f: SmConvertFeature | SmInsertFeature) {
    const ed = f.type === "smconvert" && f.face.name ? this.host.edgeAt(e.clientX, e.clientY)?.edge : undefined;
    const ref = ed && ed.type === "line" ? this.edgeRefs([ed])[0] : undefined;
    // An edge of the fixed face, or a wall's far edge (it shares a face with a picked edge): a further wall.
    if (f.type === "smconvert" && ref && (ref.faces.includes(f.face.name) || f.edges.some(x => x.faces.some(n => n !== f.face.name && ref.faces.includes(n))))) {
      const key = (r: EdgeRef) => [...r.faces].sort().join("|");
      const i = f.edges.findIndex(x => key(x) === key(ref));
      if (i >= 0) f.edges.splice(i, 1); else f.edges.push(ref);
      this.draftChanged();
      return;
    }
    const hit = this.host.faceAt(e.clientX, e.clientY);
    const fr = hit ? this.faceRef(hit.faceId) : null;
    if (!fr || fr.name.startsWith(`${f.id}:`)) { toast(f.face.name && f.type === "smconvert" ? t("Pick a straight edge of the fixed face, or another flat face to stay fixed.") : t("Pick a flat face of the solid to stay fixed.")); return; }
    if (fr.name !== f.face.name) { f.face = fr; if (f.type === "smconvert") f.edges = []; }
    this.draftChanged();
  }

  /** Corner relief: a click near a two-bend corner toggles it (none picked = every corner). */
  private pickRelief(e: PointerEvent, f: SmReliefFeature) {
    const hit = this.host.faceAt(e.clientX, e.clientY);
    const st = this.last?.sheet;
    const all = st && !st.faceted ? reliefCorners(st) : [];
    let best: (typeof all)[number] | undefined, bd = Infinity;
    if (hit) for (const c of all) {
      const q = smApply(c.M, [c.c0[0] + (c.oa[0] * c.baA + c.ob[0] * c.baB) / 2, c.c0[1] + (c.oa[1] * c.baA + c.ob[1] * c.baB) / 2, st!.T / 2]);
      const d = Math.hypot(hit.point[0] - q[0], hit.point[1] - q[1], hit.point[2] - q[2]);
      if (d < bd) { bd = d; best = c; }
    }
    if (!best || bd > 4 * (best.baA + best.baB + st!.T)) { toast(t("Click near a corner where two bends meet.")); return; }
    const i = f.corners.indexOf(best.key);
    if (i >= 0) f.corners.splice(i, 1); else f.corners.push(best.key);
    this.draftChanged();
  }

  /** Unfold / Fold: a click on a bend (folded or flat) toggles it; for Unfold, a click on a flat face makes it the fixed face. */
  private pickUnfold(e: PointerEvent, f: SmUnfoldFeature) {
    const hit = this.host.faceAt(e.clientX, e.clientY);
    const fr = hit ? this.faceRef(hit.faceId) : null;
    const st = this.last?.sheet;
    const bend = fr && st ? bendOfFace(st, fr.name) : undefined;
    if (bend) {
      const i = f.bends.indexOf(bend.id);
      if (i >= 0) f.bends.splice(i, 1); else f.bends.push(bend.id);
      this.draftChanged();
      return;
    }
    if (f.type === "smunfold" && fr && st && /:(top|bot)$/.test(fr.name) && panelOfFace(st, fr.name)) { f.face = fr; this.draftChanged(); return; }
    toast(f.type === "smunfold" ? t("Pick a bend, or a flat face of the sheet to stay fixed.") : t("Pick an unfolded bend."));
  }

  private pickSmEdge(e: PointerEvent, f: { id: string; type: string; edges: EdgeRef[] }) {
    // Break corner takes the short edges across the thickness, between two side faces.
    const corner = f.type === "smcorner";
    const msg = corner ? t("Pick an edge across the thickness at an outside corner.") : f.type === "smrip" ? t("Pick a straight edge where two flat walls meet.") : t("Pick a straight edge of the sheet.");
    const hit = this.host.edgeAt(e.clientX, e.clientY);
    if (!hit?.edge || hit.edge.type !== "line") { toast(msg); return; }
    const ref = this.edgeRefs([hit.edge])[0];
    if (!ref || ref.faces.some(n => n.startsWith(`${f.id}:`))) { toast(msg); return; }
    if (corner && ref.faces.some(n => /:(top|bot)$/.test(n))) { toast(msg); return; }
    const key = (r: EdgeRef) => [...r.faces].sort().join("|");
    const i = f.edges.findIndex(x => key(x) === key(ref));
    if (i >= 0) f.edges.splice(i, 1); else f.edges.push(ref);
    this.draftChanged();
  }

  /** Flatten (FR-FT-120): shows the flat pattern (a Flat-Pattern feature kept last), or folds the part back. */
  private toggleFlat() {
    if (!this.store) return;
    const d = this.doc;
    if (!d.features.some(isSheetBase)) { toast(t("Make a base flange first."), true); return; }
    if (this.mode.kind !== "none") this.exitMode(false);
    const fp = d.features.find(f => f.type === "smflat");
    if (fp) this.store.change(fp.suppressed ? "Flatten" : "Fold", dd => { const x = dd.features.find(g => g.id === fp.id)!; if (x.suppressed) delete x.suppressed; else x.suppressed = true; });
    else this.store.change("Flatten", dd => { dd.features.push({ id: uid("f_"), type: "smflat", name: nextName(dd, "smflat") }); if (dd.rollback != null) dd.rollback = null; });
  }

  /** Sheet metal cut-list properties (FR-FT-120): bounding box, thickness, cutting lengths, bends, mass. */
  /**
   * The sheet state with the flat pattern's real outline: folded, cuts by other features are known only once the
   * part is flattened, so a flattened copy is built for them (sheet metal exam #14: cut outs counted 1).
   */
  private async flatSheet(): Promise<SheetState | undefined> {
    const st = this.last?.sheet ?? undefined;
    if (!st || st.flatEdges) return st;
    const fs = this.doc.features, at = fs.findIndex(isSheetBase);
    const cuts = fs.slice(at + 1).some(f => !f.suppressed && (f.type === "smvent" || f.type === "smcut" || f.type === "smrelief" || f.type === "smform" || (!isSheet(f) && f.type !== "sketch" && f.type !== "plane")));
    const d = cuts ? flatPatternDoc(this.doc) : null;
    if (!d) return st;
    toast(t("Making the flat pattern…"));
    try { return (await this.kernel.flatState(d)) ?? st; } catch { return st; }
  }

  /**
   * Save bodies (FR-BODY-008): each solid body as a part file of its own (exact imported geometry at its place,
   * the body's material and colour), with an assembly file that puts them together; into a chosen folder, or as
   * one ZIP where the browser has no folder dialog. The files are copies, not linked to this part.
   */
  private async saveBodies() {
    if (this.mode.kind !== "none" || !this.store) return;
    const list = this.last?.bodies ?? [];
    if (!list.length) { toast(t("There is no solid body to save yet."), "warn"); return; }
    const d = this.doc, folderWay = foldersOk();
    const names = freeNames(list.map(b => this.bodyName(b.key)));
    const pick = await askSaveBodies(list.map((b, i) => ({ key: b.key, name: names[i], volume: b.volume })), d.name, folderWay);
    if (!pick) return;
    let folder: FileSystemDirectoryHandle | null = null;
    if (folderWay) {
      folder = await pickFolder();
      if (!folder) return;
      if (await folderAccess(folder, true) !== "granted") { toast(t("MöbiusCAD may not use that folder."), true); return; }
    }
    const busy = document.querySelector<HTMLElement>("#mc-busy");
    if (busy) busy.hidden = false;
    try {
      const breps = await this.kernel.bodyBreps();
      const bodies: BodyOut[] = [];
      for (const b of pick.bodies) {
        const got = breps.find(x => x.key === b.key);
        if (!got) throw new Error("The bodies changed meanwhile. Run the command again.");
        const st = d.bodies?.[b.key];
        bodies.push({ key: b.key, name: b.name, brep: got.brep, ...(st?.material ? { material: st.material } : {}), ...(st?.color ? { color: st.color } : {}) });
      }
      const app = `MöbiusCAD ${this.host.appVersion}`, mem = memDir();
      const out = await saveBodiesInto(folder ? fsaDir(folder) : mem, d, bodies, pick.asm, app);
      for (const r of out.renamed) toast(t("{from} is another document's file there: saved as {to}.", r), "warn");
      const n = out.parts.length;
      if (folder) {
        toast(out.asm ? t("Saved {n} part file and {asm} in {folder}|Saved {n} part files and {asm} in {folder}", { n, asm: out.asm, folder: folder.name }) : t("Saved {n} part file in {folder}|Saved {n} part files in {folder}", { n, folder: folder.name }), "success");
        if (out.asm && out.doc && this.host.openAsmIn) await this.host.openAsmIn(out.asm, await packAsm(out.doc, app), folder, out.doc.id);
      } else {
        const file = `${safeName(d.name) || "Part"} bodies.zip`;
        downloadBlob(new Blob([await zip([...mem.files].map(([name, data]) => ({ name, data }))) as BlobPart], { type: "application/zip" }), file);
        toast(out.asm ? t("{file} holds {n} part file and {asm}|{file} holds {n} part files and {asm}", { file, n, asm: out.asm }) : t("{file} holds {n} part file|{file} holds {n} part files", { file, n }), "success");
      }
    } catch (err) { toast(t("Could not save the bodies: {err}", { err: t((err as Error).message) }), true); }
    finally { if (busy) busy.hidden = true; }
  }

  private async sheetProps() {
    const st = await this.flatSheet();
    const d = this.doc, vol = this.last?.props?.volume, rho = d.material?.density;
    // Bodies with their own material weigh by it; the rest by the part's. A typed mass override wins.
    const own = d.bodies && Object.values(d.bodies).some(b => b.material);
    const shown = (this.last?.bodies ?? []).filter(b => b.faces);
    const mats = own && shown.length ? shown.map(b => d.bodies?.[b.key]?.material ?? d.material) : [d.material];
    const names = [...new Set(mats.map(m => m?.name).filter((n): n is string => !!n))];
    const dens = [...new Set(mats.map(m => m?.density))];
    const mass = d.massOverride?.mass != null ? d.massOverride.mass * 1000
      : own && mats.every(m => m) ? (() => { const bs = this.bodyMasses(rho ?? 0); return bs ? combine(bs).mass : undefined; })()
      : vol != null && rho != null ? vol * rho / 1000 : undefined;
    showSheetProps(st, d.name, mass, { name: names.length ? names.join(", ") : undefined, density: dens.length === 1 ? dens[0] : undefined });
  }

  /** The flat pattern with its bend lines as DXF (R12, mm). */
  private async exportFlatDxf(kind: "dxf" | "dwg" = "dxf") {
    const st = await this.flatSheet();
    if (!st) { toast(t("Make a base flange first."), true); return; }
    if (kind === "dwg") {
      try {
        const { entitiesDwg } = await import("../drawing/dwg");
        const d = flatDrawing(st);
        downloadBlob(new Blob([entitiesDwg(d.entities, d.min, d.max) as BlobPart], { type: "application/acad" }), `${this.fileStem()}-flat.dwg`);
        toast(t("Flat pattern saved as DWG."));
      } catch (err) { toast(t("Export failed: {err}", { err: (err as Error).message }), true); }
      return;
    }
    downloadBlob(new Blob([flatDxf(st, this.doc.name)], { type: "image/vnd.dxf" }), `${this.fileStem()}-flat.dxf`);
    toast(t("Flat pattern saved as DXF."));
  }

  /** The edge list a click toggles: fillet and chamfer edges, or a composite curve's (FR-FT-085). */
  private pickedEdges(): { edges: EdgeRef[] } | null {
    const m = this.mode;
    if (m.kind !== "feature") return null;
    const f = m.draft;
    if (f.type === "fillet" && f.kind === "face" && m.focus === "hold") return { edges: (f.hold ??= []) };
    if (f.type === "fillet" || f.type === "chamfer") return f;
    if (f.type === "curve" && f.kind === "composite") { f.edges ??= []; return f as { edges: EdgeRef[] }; }
    return null;
  }

  private pickEdge(e: PointerEvent) {
    if (!this.pickedEdges()) return;
    const hit = this.host.edgeAt(e.clientX, e.clientY);
    const data = this.host.viewer.parts[0]?.data;
    if (!hit || !data) return;
    let edges = hit.edge ? [hit.edge] : data.edges.filter(x => x.faces.includes(hit.faceId!));
    // Tangent propagation (FR-SEL-005, on by default as in other CAD apps): an edge brings its smooth chain.
    if (hit.edge && this.tangentProp) edges = tangentChain(data.edges, hit.edge);
    this.toggleEdges(edges);
  }

  /**
   * Right-click on an edge while picking fillet or chamfer edges: the selection helpers (FR-SEL-005),
   * Select loop (the face boundary through it), Select tangency, and the edges of the same size.
   */
  private rightHit: { edge?: EdgeInfo; faceId?: number } | null = null;
  /** The thickness the next multi-thickness face gets: the last one typed. */
  private multiT: number | null = null;
  private edgeMenu(e: MouseEvent) {
    const m = this.mode;
    if (m.kind !== "feature" || (m.draft.type !== "fillet" && m.draft.type !== "chamfer")) return false;
    const hit = this.rightHit?.edge ? this.rightHit : this.host.edgeAt(e.clientX, e.clientY);
    this.rightHit = null;
    const data = this.host.viewer.parts[0]?.data;
    if (!hit?.edge || !data) return false;
    const ed = hit.edge;
    const face = hit.faceId != null && ed.faces.includes(hit.faceId) ? hit.faceId : ed.faces[0];
    const round = (ed.type === "circle" || ed.type === "arc") && !!ed.radius && !ed.ellipse;
    const back = () => this.host.viewer.renderer.domElement.focus();
    this.showMenu([
      ...this.okItems(),
      ...this.otherRow(e),
      [t("Select loop"), () => this.addEdges(edgeLoop(data.edges, ed, face))],
      [t("Select tangency"), () => this.addEdges(tangentChain(data.edges, ed))],
      [round ? t("Select round edges of the same radius") : t("Select straight edges of the same length"), () => this.addEdges(sameEdges(data.edges, ed))],
    ], e.clientX, e.clientY, back);
    return true;
  }

  /** A command's name as the toolbar shows it. */
  private cmdLabel(c: string) {
    const fixed: Record<string, string> = { extrude: "Extrude", cut: "Cut", revolve: "Revolve", fillet: "Fillet", chamfer: "Chamfer", plane: "Plane", axis: "Axis", point: "Point", csys: "Coordinate system", shell: "Shell", draft: "Draft", mirror: "Mirror", lpattern: "Linear pattern", cpattern: "Circular pattern", hole: "Hole", thread: "Thread", sketch: "Sketch" };
    if (fixed[c]) return t(fixed[c]);
    const hit = [...P3_TOOLS(), ...SURF_TOOLS()].find(x => x[0] === c);
    return hit ? hit[1] : c;
  }

  /** Commands Ctrl+K can run now: [id, label in the UI language, English label]. */
  private searchable(kind: Mode["kind"] = this.mode.kind): [string, string, string][] {
    const m = { kind };
    if (m.kind !== "none" && m.kind !== "sketch") return [];
    let fixed: [string, string][] = [["sketch", "Sketch"], ["extrude", "Extrude"], ["cut", "Cut"], ["revolve", "Revolve"], ["fillet", "Fillet"], ["chamfer", "Chamfer"], ["hole", "Hole"], ["thread", "Thread"], ["shell", "Shell"], ["draft", "Draft"], ["mirror", "Mirror"], ["lpattern", "Linear pattern"], ["cpattern", "Circular pattern"], ["plane", "Plane"], ["axis", "Axis"], ["point", "Point"], ["csys", "Coordinate system"], ["import", "Insert body"], ["save", "Save"], ["step", "Export STEP"], ["filter", "Selection filter"], ["undo", "Undo"], ["redo", "Redo"]];
    // In a sketch: Exit sketch, then the features, which exit the sketch and use it (FR-SK-004).
    if (m.kind === "sketch") fixed = [["exit", "Exit sketch"], ...fixed.filter(([id]) => !FROM_SKETCH_SKIP.has(id))];
    let en = withLang("en", () => [...P3_TOOLS(), ...SURF_TOOLS(), ...SM_TOOLS(), ...WELD_TOOLS()].map(x => [x[0], x[1]] as [string, string]));
    if (m.kind === "sketch") en = en.filter(([id]) => !FROM_SKETCH_SKIP.has(id));
    const loc = new Map([...P3_TOOLS(), ...SURF_TOOLS(), ...SM_TOOLS(), ...WELD_TOOLS()].map(x => [x[0] as string, x[1]]));
    return [...fixed.map(([id, l]) => [id, t(l), l] as [string, string, string]), ...en.map(([id, l]) => [id, loc.get(id) ?? l, l] as [string, string, string])];
  }

  /** Help "Try it" (1.879.0): why the part command `id` can't start now, or null. With no part open, the caller starts one first. */
  helpCommandWhy(id: string): string | null {
    if (this.store && this.mode.kind !== "none" && this.mode.kind !== "sketch") return t("Finish the current command first.");
    return this.searchable("none").some(([c]) => c === id) ? null : t("Not available now");
  }
  /** Runs a part command for Help "Try it", as its command bar button does. */
  helpCommand(id: string) { if (id === "import") this.importBodyFile(); else this.command(id); }

  /** Commands a custom keyboard shortcut can run (Settings ▸ Keyboard, gap list U1). */
  commandList(): [string, string, string][] { return this.searchable("none").filter(([id]) => id !== "undo" && id !== "redo" && id !== "save"); }

  /** Command search (FR-UI-014, Ctrl+K): type part of a command's name, in English or Russian, and run it. */
  commandSearch() {
    document.getElementById("mc-cmdk")?.remove();
    const all = this.searchable();
    if (!all.length) { toast(t("Finish the current command first.")); return; }
    const back = document.activeElement as HTMLElement | null;
    const box = document.createElement("div");
    box.id = "mc-cmdk";
    box.className = "mc-cmdk";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-label", t("Command search"));
    box.innerHTML = `<input type="search" role="combobox" aria-expanded="true" aria-controls="mc-cmdk-l" aria-autocomplete="list" placeholder="${esc(t("Type a command (Ctrl+K)"))}" aria-label="${esc(t("Command search"))}" /><ul id="mc-cmdk-l" role="listbox"></ul>`;
    document.body.appendChild(box);
    const inp = box.querySelector("input")!, list = box.querySelector("ul")!;
    let shown: [string, string, string][] = [], cur = 0;
    const close = () => { box.remove(); back?.focus?.(); };
    const run = (id: string) => { close(); if (id === "import") this.importBodyFile(); else this.command(id); };
    const draw = () => {
      const q = inp.value.trim().toLowerCase();
      shown = all.filter(([, l, e]) => !q || l.toLowerCase().includes(q) || e.toLowerCase().includes(q)).slice(0, 12);
      cur = Math.min(cur, Math.max(0, shown.length - 1));
      list.innerHTML = shown.length ? shown.map(([id, l], i) => `<li role="option" id="mc-cmdk-${i}" aria-selected="${i === cur}" data-id="${esc(id)}"><span class="mc-i" aria-hidden="true">${ICON_SVG[id] ?? ""}</span>${esc(l)}</li>`).join("")
        : `<li class="muted" role="option" aria-disabled="true">${esc(t("No command matches."))}</li>`;
      inp.setAttribute("aria-activedescendant", shown.length ? `mc-cmdk-${cur}` : "");
      list.querySelectorAll<HTMLElement>("[data-id]").forEach(li => li.addEventListener("pointerdown", e => { e.preventDefault(); run(li.dataset.id!); }));
    };
    inp.addEventListener("input", () => { cur = 0; draw(); });
    inp.addEventListener("keydown", e => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (shown.length) { cur = (cur + (e.key === "ArrowDown" ? 1 : -1) + shown.length) % shown.length; draw(); } }
      else if (e.key === "Enter") { e.preventDefault(); if (shown[cur]) run(shown[cur][0]); }
      else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
    });
    inp.addEventListener("blur", () => setTimeout(() => { if (document.activeElement !== inp) box.remove(); }, 0));
    draw();
    inp.focus();
  }

  /** The right-drag in progress (FR-UI-024). */
  private gesture: { x: number; y: number; slot: number; guide: ReturnType<typeof gestureGuide> | null; end: () => void } | null = null;

  /**
   * Starts a mouse gesture on a right-button press in a part or a sketch when the preference is on (FR-UI-024).
   * A release without a drag is left to the viewport (the right-click menu); a drag shows the radial guide and
   * a release past `GESTURE_RUN` runs the slot's command. Esc cancels.
   */
  private gestureStart(e: PointerEvent): boolean {
    const m = this.mode;
    const mode: GestureMode | null = m.kind === "sketch" ? (m.editor.pattern ? null : "sketch") : m.kind === "none" && this.store ? "part" : null;
    if (!mode) return false;
    const cfg = loadGestures();
    if (!cfg.on) return false;
    this.gesture?.end();
    this.hideShortcutBar();
    this.closeMenu();
    const canvas = this.host.viewer.renderer.domElement;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
    let done = false;
    const g = {
      x: e.clientX, y: e.clientY, slot: -1, guide: null as ReturnType<typeof gestureGuide> | null,
      end: () => {
        if (done) return;
        done = true;
        g.guide?.remove();
        window.removeEventListener("pointermove", move, true);
        window.removeEventListener("pointerup", up, true);
        window.removeEventListener("keydown", key, true);
        try { canvas.releasePointerCapture(e.pointerId); } catch { /* gone */ }
        if (this.gesture === g) this.gesture = null;
      },
    };
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - g.x, dy = ev.clientY - g.y;
      if (!g.guide && Math.hypot(dx, dy) >= GESTURE_SHOW) g.guide = gestureGuide(g.x, g.y, mode, cfg);
      if (g.guide) { g.slot = gestureSlot(dx, dy, cfg.n); g.guide.set(g.slot); }
      ev.stopPropagation();
    };
    const up = (ev: PointerEvent) => {
      if (ev.button !== 2) return;
      const shown = !!g.guide, slot = g.slot;
      g.end();
      // A right-click: the viewport's own handler opens the menu.
      if (!shown && Math.hypot(ev.clientX - g.x, ev.clientY - g.y) <= 4) return;
      ev.stopPropagation();
      this.down = null;
      const id = slot >= 0 ? cfg[mode][slot] : "";
      if (id) this.runGesture(id);
    };
    const key = (ev: KeyboardEvent) => { if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); g.end(); this.down = null; } };
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("keydown", key, true);
    this.gesture = g;
    return true;
  }

  /** Runs a gesture's command (ids from `GESTURE_CMDS`). */
  private runGesture(id: string) {
    const m = this.mode;
    if (id.startsWith("view:")) { this.host.view?.(id.slice(5)); return; }
    if (id.startsWith("sk:") && m.kind !== "sketch") return;
    if (id === "exit" && m.kind !== "sketch") return;
    if (m.kind === "sketch" && !id.startsWith("sk:") && id !== "exit" && id !== "undo" && id !== "redo") return;
    this.command(id);
    if (id.startsWith("sk:")) this.renderPanel();
  }

  /** OK / Cancel at the top of a right-click menu while a command runs (FR-UI-107). */
  private okItems(): ([string, () => void, string?] | null)[] {
    return [[t("OK"), () => this.ok(), "✓"], [t("Cancel"), () => void this.cancel(), "✕"], null];
  }

  /** The sketch right-click menu (FR-SK-045): the editor's rows, then Exit sketch and Discard. */
  private sketchMenu(e: MouseEvent) {
    const m = this.mode;
    if (m.kind !== "sketch") return;
    // A Mirror, pattern or Move panel open: its OK and Cancel, and the chain under the cursor as more items.
    if (m.editor.pattern) {
      const ed = m.editor, press = (a: string) => document.querySelector<HTMLElement>(`#mc-pm [data-a=${a}]`)?.click();
      const chain = ed.chainRow(e);
      const items: ([string, () => void, string?] | null)[] = [[t("OK"), () => press("pok"), "✓"], [t("Cancel"), () => press("pcancel"), "✕"]];
      if (chain.length) items.unshift(...chain, null);
      this.showMenu(items, e.clientX, e.clientY, () => this.host.viewer.renderer.domElement.focus());
      return;
    }
    const rows = m.editor.contextMenu(e);
    if (!rows) return;
    // Quick snaps (FR-SK-046) while a drawing tool runs: a second menu picks the snap for the next point.
    if (m.editor.drawing) {
      if (rows.length && rows.at(-1) !== null) rows.push(null);
      rows.push([t("Quick snaps") + " ▸", () => this.quickSnapMenu(e.clientX, e.clientY, () => this.host.viewer.renderer.domElement.focus())]);
    }
    // What the tool can take from the model: Select and Dimension its edges, Intersection curve a face, Convert both.
    const kinds: OtherKinds | null = m.editor.tool === "select" || m.editor.tool === "dim" ? "edge" : m.editor.tool === "intersect" ? "face" : m.editor.tool === "convert" ? "both" : null;
    if (kinds) { const other = this.otherRow(e, kinds); if (other.length) rows.unshift(...other, null); }
    if (rows.length && rows.at(-1) !== null) rows.push(null);
    // Features straight from the open sketch (FR-SK-004): it is exited and used as the profile.
    for (const id of ["extrude", "cut", "revolve"] as const) rows.push([this.cmdInfo(id)[0], () => this.command(id), ICON_SVG[id]]);
    rows.push(null);
    rows.push([t("Exit sketch"), () => this.ok(), "✓"], [t("Discard"), () => void this.cancel(), "✕"]);
    this.showMenu(rows, e.clientX, e.clientY, () => this.host.viewer.renderer.domElement.focus());
  }

  /** Add relation on K (FR-UI-054, FR-SK-054): a menu of the relations valid for the selection, at the pointer. */
  private relationMenu() {
    const m = this.mode;
    if (m.kind !== "sketch" || m.editor.pattern) return;
    const ed = m.editor;
    if (!ed.selection.size) { toast(t("Select sketch items first, then press K to add a relation.")); return; }
    const rows = ed.relationRows();
    if (!rows.length) { toast(t("No relation fits the selection.")); return; }
    const r = this.host.viewer.renderer.domElement.getBoundingClientRect();
    const at = this.pointerIn && this.pointer ? this.pointer : { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    this.showMenu(rows, at.x, at.y, () => this.host.viewer.renderer.domElement.focus());
    document.getElementById("mc-menu")?.insertAdjacentHTML("afterbegin", `<div class="mc-menu-h" role="presentation">${esc(t("Add relation"))}</div>`);
  }

  /** The quick snap menu (FR-SK-046): one snap type for the next point; the active one first offers Clear. */
  private quickSnapMenu(x: number, y: number, back: () => void) {
    const m = this.mode;
    if (m.kind !== "sketch") return;
    const ed = m.editor;
    const rows: ([string, () => void, string?] | null)[] = SNAP_KINDS.map(([k, label]) => [t(label), () => ed.setQuickSnap(k), ed.quickSnap === k ? "✓" : undefined] as [string, () => void, string?]);
    if (ed.quickSnap) rows.push(null, [t("Clear quick snap"), () => ed.setQuickSnap(null), "✕"]);
    this.showMenu(rows, x, y, back);
  }

  /** World box of the selected sketch items while sketching (Zoom to selection), else null. */
  sketchSelectionBox() { return this.mode.kind === "sketch" ? this.mode.editor.selectionBox() : null; }

  /** Right-click without a drag while a feature or plane pick runs: OK and Cancel. */
  private commandMenu(e: MouseEvent) {
    const m = this.mode;
    if (m.kind === "none") return this.emptyMenu(e) || this.geometryMenu(e);
    if (m.kind !== "feature" && m.kind !== "plane") return false;
    const items = this.okItems(), other = this.otherRow(e);
    if (other.length) items.push(...other); else items.pop();
    this.showMenu(items, e.clientX, e.clientY, () => this.host.viewer.renderer.domElement.focus());
    return true;
  }

  /**
   * Right-click on empty space with no command running (FR-UI-113): the last 5 commands ("Recent commands"),
   * newest first, above Zoom to fit and the standard views.
   */
  private emptyMenu(e: MouseEvent) {
    if (!this.store || this.host.faceAt(e.clientX, e.clientY)) return false;
    const items: ([string, () => void, string?] | null)[] = this.recent.map(c => [this.cmdLabel(c), () => this.command(c), ICON_SVG[c]] as [string, () => void, string?]);
    if (items.length) items.push(null);
    items.push([t("Zoom to fit"), () => this.host.view?.("fit")], [t("Isometric"), () => this.host.view?.("iso")], [t("Normal to"), () => this.host.view?.("normal")]);
    this.showMenu(items, e.clientX, e.clientY, () => this.host.viewer.renderer.domElement.focus());
    const menu = document.getElementById("mc-menu");
    if (menu && this.recent.length) menu.insertAdjacentHTML("afterbegin", `<div class="mc-menu-h" role="presentation">${esc(t("Recent commands"))}</div>`);
    return true;
  }

  /** Ctrl+click selection (FR-SEL-007): faces and edges picked one by one with no command running. */
  private multi: { faces: number[]; edges: EdgeInfo[] } | null = null;
  /** The status bar shows the Ctrl+click selection's sizes (gap list M3). */
  private multiStatus = false;
  /** The Ctrl+click selection: how many faces and edges (tests). */
  get multiCount() { return { faces: this.multi?.faces.length ?? 0, edges: this.multi?.edges.length ?? 0 }; }

  /**
   * Ctrl+click on the part with no command running (FR-SEL-007): adds the face or edge under the pointer to the
   * selection, or takes it out again. The Smart measure pick made before is the first item. True when handled.
   */
  ctrlPick(e: MouseEvent): boolean {
    if (!this.active || !this.store || !this.last || this.mode.kind !== "none") return false;
    const hit = this.host.edgeAt(e.clientX, e.clientY);
    if (!hit || (!hit.edge && hit.faceId == null)) return true;
    this.pushFace = null;
    if (!this.multi) {
      const m = { faces: [] as number[], edges: [] as EdgeInfo[] };
      const se = this.host.selectedEdge?.() ?? null, sf = se ? null : this.host.selectedFace();
      if (se) m.edges.push(se);
      else if (sf != null) m.faces.push(sf);
      this.multi = m;
    }
    const m = this.multi;
    if (hit.edge) {
      const i = m.edges.indexOf(hit.edge);
      if (i >= 0) m.edges.splice(i, 1); else m.edges.push(hit.edge);
    } else {
      const i = m.faces.indexOf(hit.faceId!);
      if (i >= 0) m.faces.splice(i, 1); else m.faces.push(hit.faceId!);
    }
    this.host.clearPick();
    if (!m.faces.length && !m.edges.length) this.multi = null;
    this.drawDecor();
    const n = m.faces.length + m.edges.length;
    const st = document.getElementById("st-hint");
    if (st && n) st.textContent = t("{n} selected: Ctrl+click adds or removes, Esc clears", { n });
    return true;
  }

  /** Selects a set of edges (added to what is selected already), as Ctrl+clicking each would. */
  private pickEdgeSet(edges: EdgeInfo[]) {
    const m = this.multi ??= { faces: [], edges: [] };
    for (const ed of edges) if (!m.edges.includes(ed)) m.edges.push(ed);
    this.pushFace = null;
    this.hideShortcutBar();
    this.host.clearPick();
    this.drawDecor();
    const st = document.getElementById("st-hint");
    if (st) st.textContent = t("{n} selected: Ctrl+click adds or removes, Esc clears", { n: m.edges.length + m.faces.length });
  }

  /** A box being dragged for box selection (FR-SEL-008). */
  private boxDrag: SelDrag | null = null;

  /** Left press on empty space with Smart measure and no command: the orbit controls sit this drag out. */
  private boxDown(e: PointerEvent) {
    const v = this.host.viewer, canvas = v.renderer.domElement;
    if (e.button !== 0 || e.pointerType !== "mouse" || e.target !== canvas || e.altKey || e.shiftKey) return;
    if (!this.active || !this.store || !this.last || this.mode.kind !== "none" || this.ghostGroup.visible) return;
    if ((this.host.measureTool?.() ?? "select") !== "select" || !v.controls.enabled || !v.controls.enableRotate || !v.parts[0]) return;
    // an open study command takes the click itself (it says what to click when the click lands on nothing)
    if (this.simHook?.active()) return;
    // drawing marks for the Assistant: the pen answers a press off the part itself
    if (this.penOn?.()) return;
    if (this.emptyAt(e.clientX, e.clientY) === false) return;
    v.controls.enabled = false;
    this.boxDrag = new SelDrag(e.clientX, e.clientY, e.ctrlKey || e.metaKey, lassoMode());
  }

  /**
   * The hover glyph (FR-SEL-012) this controller decides: in a sketch the sketch entity under the cursor
   * ("sketch"/"point", undefined when none, so model snaps still show), else "plane" over a shown plane
   * with no part in front, else undefined.
   */
  hoverGlyph(x: number, y: number): HoverKind | undefined {
    if (this.mode.kind === "sketch") return hoverKindOfSketch(this.mode.editor.hoverHitKind()) ?? undefined;
    if (!this.store) return undefined;
    const v = this.host.viewer, r = v.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    const planes = this.planeMeshes.filter(m => m.visible);
    if (!planes.length || v.pickMeshes(ndc)) return undefined;
    const rc = new THREE.Raycaster();
    rc.setFromCamera(ndc, v.camera);
    return rc.intersectObjects(planes, false).length ? "plane" : undefined;
  }

  /** True when nothing of the part or a plane lies under a screen point. */
  private emptyAt(x: number, y: number): boolean {
    const v = this.host.viewer, r = v.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    if (v.pickMeshes(ndc)) return false;
    const rc = new THREE.Raycaster();
    rc.setFromCamera(ndc, v.camera);
    if (rc.intersectObjects(this.planeMeshes.filter(m => m.visible), false).length) return false;
    const h = this.host.edgeAt(x, y);
    return !h || (!h.edge && h.faceId == null);
  }

  /** A selected plane's corners resize it. */
  private bindPlaneSizing() {
    bindPlaneResize(this.host.viewer, () => (this.store && this.mode.kind === "none" ? this.sized : null),
      (id, half) => { this.resizing = half === null ? null : { id, half }; this.drawDecor(); },
      (id, half) => this.store?.change("Resize plane", d => { const f = d.features.find(x => x.id === id); if (f?.type === "plane") f.size = half; }));
  }

  private boxMove(e: PointerEvent) {
    this.boxDrag?.move(e.clientX, e.clientY);
  }

  private boxUp(e: PointerEvent) {
    const b = this.boxDrag;
    if (!b || e.button !== 0) return;
    this.boxDrag = null;
    this.host.viewer.controls.enabled = true;
    if (!b.drawn) { if (!b.add) this.letGo(); return; } // a click: the usual empty-space click clears the selection
    const got = b.end(e.clientX, e.clientY);
    // The click handlers must not take the end of a drag.
    e.stopPropagation();
    this.down = null;
    if (got) this.boxSelect(got.area, got.crossing, b.add);
  }

  /**
   * Selects the faces and edges a box holds (FR-SEL-008), as the Ctrl+click selection: left to right those wholly
   * inside, right to left those it touches; only what is seen (not behind other faces) and allowed by the filter.
   */
  boxSelect(where: Rect | SelArea, crossing: boolean, add: boolean) {
    const box: SelArea = "has" in where ? where : rectRegion(where);
    const v = this.host.viewer, part = v.parts[0];
    if (!part || this.mode.kind !== "none") return;
    this.pushFace = null;
    const cr = v.renderer.domElement.getBoundingClientRect(), cam = v.camera, mw = part.mesh.matrixWorld;
    const data = part.data, geo = part.mesh.geometry as THREE.BufferGeometry, pos = geo.getAttribute("position"), idx = geo.getIndex();
    const triFace = new Int32Array(idx ? idx.count / 3 : pos.count / 3).fill(-1);
    for (const f of data.faces) triFace.fill(f.id, f.triStart, f.triStart + f.triCount);
    const tmp = new THREE.Vector3();
    const toScreen = (x: number, y: number, z: number): [number, number, number] => {
      tmp.set(x, y, z).applyMatrix4(mw);
      const d = tmp.distanceTo(cam.position);
      tmp.project(cam);
      return [cr.left + (tmp.x + 1) / 2 * cr.width, cr.top + (1 - tmp.y) / 2 * cr.height, d];
    };
    const rayAt = (x: number, y: number) => v.pickMeshes(new THREE.Vector2(((x - cr.left) / cr.width) * 2 - 1, -((y - cr.top) / cr.height) * 2 + 1));
    const faceOfHit = (h: THREE.Intersection | null) => (h && h.object === part.mesh && h.faceIndex != null ? triFace[h.faceIndex] ?? -1 : -1);
    // Faces seen through the box.
    const seen = new Set<number>();
    for (const [x, y] of regionProbe(box)) { const f = faceOfHit(rayAt(x, y)); if (f >= 0) seen.add(f); }
    const tol = 1e-3 * v.modelSize;
    const faces: number[] = [], edges: EdgeInfo[] = [];
    if (SEL_FILTER.faces) {
      for (const f of data.faces) {
        if (crossing) { if (seen.has(f.id)) faces.push(f.id); continue; }
        const pts: number[] = [];
        for (let t = f.triStart; t < f.triStart + f.triCount; t++) for (let q = 0; q < 3; q++) {
          const vi = idx ? idx.getX(t * 3 + q) : t * 3 + q;
          const [sx, sy] = toScreen(pos.getX(vi), pos.getY(vi), pos.getZ(vi));
          pts.push(sx, sy);
        }
        if (!regionInside(box, pts)) continue;
        let vis = seen.has(f.id);
        // A small face the probe grid missed: look at a few triangle middles.
        for (let k = 0; !vis && k < Math.min(6, f.triCount); k++) {
          const tt = f.triStart + Math.floor((k * f.triCount) / Math.min(6, f.triCount));
          const o = (tt - f.triStart) * 6;
          vis = faceOfHit(rayAt((pts[o] + pts[o + 2] + pts[o + 4]) / 3, (pts[o + 1] + pts[o + 3] + pts[o + 5]) / 3)) === f.id;
        }
        if (vis) faces.push(f.id);
      }
    }
    if (SEL_FILTER.edges) {
      for (const ed of data.edges) {
        const sp: number[] = [], dist: number[] = [];
        for (let i = 0; i + 2 < ed.pts.length; i += 3) { const [x, y, d] = toScreen(ed.pts[i], ed.pts[i + 1], ed.pts[i + 2]); sp.push(x, y); dist.push(d); }
        if (!regionTaken(box, sp, crossing)) continue;
        // Seen: a sample inside the box is not behind another face.
        // Points along the edge (each piece cut in 8) that fall inside the box, at most about 24 of them.
        const n = dist.length, samples: [number, number, number][] = [];
        for (let i = 0; i < Math.max(1, n - 1); i++) for (let k = 0; k < (n > 1 ? 8 : 1); k++) {
          const j = Math.min(i + 1, n - 1), u = k / 8;
          const x = sp[i * 2] + (sp[j * 2] - sp[i * 2]) * u, y = sp[i * 2 + 1] + (sp[j * 2 + 1] - sp[i * 2 + 1]) * u;
          if (box.has(x, y)) samples.push([x, y, dist[i] + (dist[j] - dist[i]) * u]);
        }
        const step = Math.max(1, Math.floor(samples.length / 24));
        let vis = false;
        for (let i = 0; !vis && i < samples.length; i += step) {
          const [x, y, d] = samples[i];
          const h = rayAt(x, y), f = faceOfHit(h);
          vis = !h || f === ed.faces[0] || f === ed.faces[1] || h.distance >= d - tol;
        }
        if (vis) edges.push(ed);
      }
    }
    const old = this.multi ?? { faces: [] as number[], edges: [] as EdgeInfo[] };
    if (add && !this.multi) {
      const se = this.host.selectedEdge?.() ?? null, sf = se ? null : this.host.selectedFace();
      if (se) old.edges.push(se); else if (sf != null) old.faces.push(sf);
    }
    const m = { faces: mergeSel(old.faces, faces, add), edges: mergeSel(old.edges, edges, add) };
    this.host.clearPick();
    this.hideShortcutBar();
    this.multi = m.faces.length || m.edges.length ? m : null;
    this.drawDecor();
    const total = m.faces.length + m.edges.length;
    const st = document.getElementById("st-hint");
    if (st) st.textContent = total ? t("{n} selected: Ctrl+click adds or removes, Esc clears", { n: total }) : t("Nothing in the box");
  }

  /**
   * The selection list (gap list U2): one row per Ctrl+clicked face or edge with its kind and the feature that
   * made it, × takes it out; Clear empties the selection. Shown in the view's lower left while there is one.
   */
  private renderSelList() {
    const m = this.multi, data = this.host.viewer.parts[0]?.data;
    let el = document.getElementById("mc-sellist");
    if (!m || !data || !this.last) { el?.remove(); return; }
    const owner = (fid: number) => {
      const f = this.store?.feature(this.last!.faceNames[fid]?.split(":")[0] ?? "");
      return f ? featureLabel(f.name) : "";
    };
    const faceKind = (fid: number) => { const ty = data.faces[fid]?.type; return ty === "plane" ? t("Planar face") : ty === "cylinder" ? t("Cylindrical face") : ty === "sphere" ? t("Spherical face") : t("Face"); };
    const edgeKind = (e: EdgeInfo) => e.type === "line" ? t("Line edge") : e.type === "circle" ? t("Circular edge") : e.type === "arc" ? t("Arc edge") : t("Edge");
    const row = (key: string, label: string, own: string) =>
      `<li data-sel="${key}"><span class="sl-k">${esc(label)}</span>${own ? `<span class="sl-o" translate="no">${esc(own)}</span>` : ""}<button type="button" data-slx="${key}" aria-label="${esc(t("Remove from selection"))}" title="${esc(t("Remove from selection"))}">×</button></li>`;
    const rows = [
      ...m.faces.map(f => row(`f:${f}`, faceKind(f), owner(f))),
      ...m.edges.map(e => row(`e:${e.id}`, edgeKind(e), owner(e.faces[0]))),
    ];
    if (!el) {
      el = document.createElement("div");
      el.id = "mc-sellist";
      el.className = "mc-sellist";
      el.setAttribute("role", "region");
      el.addEventListener("click", ev => {
        const b = (ev.target as Element).closest<HTMLElement>("[data-slx],[data-slclear]");
        const mm = this.multi;
        if (!b || !mm) return;
        if (b.dataset.slclear != null) this.multi = null;
        else {
          const [k, v] = b.dataset.slx!.split(":"), n = Number(v);
          if (k === "f") mm.faces = mm.faces.filter(f => f !== n); else mm.edges = mm.edges.filter(e => e.id !== n);
          if (!mm.faces.length && !mm.edges.length) this.multi = null;
        }
        this.drawDecor();
        this.host.viewer.renderer.domElement.focus();
      });
      document.getElementById("viewport")?.appendChild(el);
    }
    el.setAttribute("aria-label", t("Selection"));
    el.innerHTML = `<div class="sl-h"><b>${esc(t("Selection"))}</b> <span class="muted">${rows.length}</span><button type="button" data-slclear>${esc(t("Clear"))}</button></div><ul>${rows.join("")}</ul>`;
  }

  /** The Ctrl+click selection in the view: edges as thick lines, faces as a see-through overlay. */
  private drawMulti() {
    const m = this.multi;
    if (!m || this.mode.kind !== "none") {
      if (this.multiStatus) { this.multiStatus = false; showSelStatus([], []); }
      document.getElementById("mc-sellist")?.remove();
      return;
    }
    const pd = this.host.viewer.parts[0]?.data;
    showSelStatus(m.edges, pd ? m.faces.map(i => pd.faces[i]).filter(Boolean) : []);
    this.multiStatus = true;
    this.renderSelList();
    const col = 0x1c7ed6;
    if (m.edges.length) {
      const pos: number[] = [];
      for (const ed of m.edges) pushEdge(pos, ed);
      this.lines(pos, col, 4);
    }
    const part = this.host.viewer.parts[0];
    if (!m.faces.length || !part) return;
    const geo = part.mesh.geometry as THREE.BufferGeometry, pos = geo.getAttribute("position"), idx = geo.getIndex();
    const out: number[] = [];
    for (const i of m.faces) {
      const fc = part.data.faces[i];
      if (!fc) continue;
      for (let tri = fc.triStart; tri < fc.triStart + fc.triCount; tri++) for (let q = 0; q < 3; q++) {
        const vi = idx ? idx.getX(tri * 3 + q) : tri * 3 + q;
        out.push(pos.getX(vi), pos.getY(vi), pos.getZ(vi));
      }
    }
    if (!out.length) return;
    const gm = new THREE.BufferGeometry();
    gm.setAttribute("position", new THREE.Float32BufferAttribute(out, 3));
    const mesh = new THREE.Mesh(gm, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide }));
    mesh.applyMatrix4(part.mesh.matrixWorld);
    mesh.renderOrder = 2310;
    mesh.raycast = () => {};
    mesh.userData.multi = true;
    this.decor.add(mesh);
  }

  /**
   * Right-click on a face or an edge with no command running (FR-UI-025): the context toolbar's icons above the
   * pointer and a text menu at it, headed by the feature that made the face: Edit feature, Edit sketch, Suppress,
   * Hide body, Normal to (flat faces), Zoom to fit, Delete.
   */
  /** A right-click on a measurement label lying on the part: the menu of the geometry under it (labels sit where the pick was). */
  labelMenu(e: MouseEvent) {
    return this.active && this.mode.kind === "none" && this.geometryMenu(e);
  }

  private geometryMenu(e: MouseEvent) {
    if (!this.store || !this.last) return false;
    const hit = this.host.edgeAt(e.clientX, e.clientY);
    if (!hit || (hit.faceId == null && !hit.edge)) return false;
    const aiPick = this.host.assist ? this.aiSelection(hit) : NO_PICK;
    this.showContextBar({ x: e.clientX, y: e.clientY }, false);
    const pick = this.ctxPick;
    const names = this.last.faceNames;
    const fid = hit.edge ? hit.edge.faces[0] : hit.faceId!;
    const fRaw = names[fid]?.split(":")[0];
    const f = fRaw ? this.store.feature(fRaw) : undefined;
    const items: ([string, () => void, string?] | null)[] = [];
    // The Simulation tab on: supports and loads for this face first, as other CAD apps offer them on the geometry.
    const study = !hit.edge && hit.faceId != null ? this.simHook?.menu?.(hit.faceId) ?? [] : [];
    if (study.length) items.push(...study, null);
    const other = this.otherRow(e);
    if (other.length) items.push(...other, null);
    if (hit.edge && this.host.viewer.parts[0]) {
      // More edges from this one, for the next command (Fillet, Chamfer).
      const data = this.host.viewer.parts[0].data, ed = hit.edge, over = this.host.faceAt(e.clientX, e.clientY)?.faceId;
      // The loop of the face the pointer is on.
      const face = over != null && ed.faces.includes(over) ? over : edgeLoop(data.edges, ed, ed.faces[0]).length > 1 ? ed.faces[0] : ed.faces[1];
      const chain = tangentChain(data.edges, ed), loop = edgeLoop(data.edges, ed, face);
      if (chain.length > 1) items.push([t("Select tangency"), () => this.pickEdgeSet(chain)]);
      if (loop.length > 1) items.push([t("Select loop"), () => this.pickEdgeSet(loop)]);
      if (chain.length > 1 || loop.length > 1) items.push(null);
    }
    if (f) {
      const sk = "sketch" in f && typeof f.sketch === "string" ? this.store.feature(f.sketch) : undefined;
      items.push([t("Edit feature"), () => this.editFeature(f.id)]);
      if (sk) items.push([t("Edit sketch"), () => this.editFeature(sk.id)]);
      items.push([f.suppressed ? t("Unsuppress") : t("Suppress"), () => this.toggleSuppress(f.id)]);
      items.push(null);
    }
    if (this.host.assist && (aiPick.faces.length || aiPick.edges.length)) {
      const x = e.clientX, y = e.clientY;
      items.push([t("Edit with Assistant…"), () => this.host.assist!(x, y, "", aiPick)]);
      if (aiPick.edges.length) items.push([t("Round or chamfer with Assistant…"), () => this.host.assist!(x, y, t("Round these edges") + " ", aiPick)]);
      items.push(null);
    }
    const body = this.bodyAt(e.clientX, e.clientY);
    if (body) items.push([t("Hide body"), () => this.setBody(body, { hidden: true })]);
    // Appearance (gap list M2): a colour for the face under the pointer, or for every face of its feature.
    const fname = hit.edge ? undefined : names[fid];
    if (fname) items.push([t("Face colour…"), () => this.pickAppearance("face", fname)]);
    if (f) items.push([t("Feature colour…"), () => this.pickAppearance("feature", f.id)]);
    if ((fname && this.doc.faceColors?.[fname]) || (f && this.doc.featureColors?.[f.id])) items.push([t("Remove appearance"), () => {
      if (fname && this.doc.faceColors?.[fname]) this.setAppearance("face", fname, null);
      else if (f) this.setAppearance("feature", f.id, null);
    }]);
    const face = !hit.edge && hit.faceId != null ? this.host.viewer.parts[0]?.data.faces[hit.faceId] : undefined;
    if (face?.type === "plane") items.push([t("Normal to"), () => { this.ctxPick = pick; this.command("normal"); this.ctxPick = null; }]);
    items.push([t("Zoom to fit"), () => this.host.view?.("fit")]);
    if (f) items.push(null, [t("Delete"), () => void this.deleteFeature(f.id)]);
    this.showMenu(items, e.clientX, e.clientY, () => this.host.viewer.renderer.domElement.focus());
    const menu = document.getElementById("mc-menu");
    if (menu && f) menu.insertAdjacentHTML("afterbegin", `<div class="mc-menu-h" role="presentation" translate="no">${esc(featureLabel(f.name))}</div>`);
    return true;
  }

  /** Opens the browser's colour picker for a face or feature appearance (gap list M2). */
  private pickAppearance(kind: "face" | "feature", key: string) {
    const cur = (kind === "face" ? this.doc.faceColors?.[key] : this.doc.featureColors?.[key]) ?? this.doc.color ?? materialTone(this.doc.material) ?? DEFAULT_COLOR;
    pickColour(cur, c => this.setAppearance(kind, key, c));
  }

  /** The part's own colour (null = the default one) as one undo step. */
  setPartColor(color: V3 | null) { this.store?.change("Part colour", d => { if (color) d.color = color; else delete d.color; }); }

  /** Sets (or with null removes) a face's or a feature's colour as one undo step. */
  setAppearance(kind: "face" | "feature", key: string, color: V3 | null) {
    if (!this.store) return;
    const label = color ? (kind === "face" ? "Face colour" : "Feature colour") : "Remove appearance";
    this.store.change(label, d => {
      const field = kind === "face" ? "faceColors" : "featureColors";
      const map = { ...(d[field] ?? {}) };
      if (color) map[key] = color; else delete map[key];
      if (Object.keys(map).length) d[field] = map; else delete d[field];
    });
  }

  /** The last feature commands, newest first (FR-UI-113). */
  private recent: string[] = [];
  private noteRecent(c: string) {
    this.recent = [c, ...this.recent.filter(x => x !== c)].slice(0, 5);
  }

  /** Adds edges to the fillet/chamfer list (the helpers only add). */
  private addEdges(edges: EdgeInfo[]) {
    const m = this.mode;
    if (m.kind !== "feature" || (m.draft.type !== "fillet" && m.draft.type !== "chamfer")) return;
    const refs = this.edgeRefs(edges);
    if (!refs.length) { toast(t("That edge cannot be rounded (it is not between two faces).")); return; }
    const list = m.draft.edges;
    const same = (x: EdgeRef, y: EdgeRef) => this.edgeOf(x) === this.edgeOf(y) && this.edgeOf(x) != null;
    for (const r of refs) if (!list.some(x => same(x, r))) list.push(r);
    this.draftChanged();
  }

  private edgeRefs(edges: EdgeInfo[]): EdgeRef[] {
    const names = this.last?.faceNames ?? [];
    const refs: EdgeRef[] = [];
    for (const ed of edges) {
      const [a, b] = ed.faces;
      if (a === b || !names[a] || !names[b]) continue;
      refs.push({ faces: [names[a], names[b]], hint: ed.mid });
    }
    return refs;
  }

  /** One edge toggles; several add (or all go when they are all in already). */
  private toggleEdges(edges: EdgeInfo[]) {
    const dr = this.pickedEdges();
    if (!dr) return;
    const refs = this.edgeRefs(edges);
    if (!refs.length) { toast(t("That edge cannot be rounded (it is not between two faces).")); return; }
    const list = dr.edges;
    const same = (x: EdgeRef, y: EdgeRef) => this.edgeOf(x) === this.edgeOf(y) && this.edgeOf(x) != null;
    // One edge toggles; a face adds its edges (or removes them when all are in).
    if (refs.length === 1 && list.some(x => same(x, refs[0]))) dr.edges = list.filter(x => !same(x, refs[0]));
    else if (refs.every(r => list.some(x => same(x, r)))) dr.edges = list.filter(x => !refs.some(r => same(x, r)));
    else for (const r of refs) if (!list.some(x => same(x, r))) list.push(r);
    this.drawDecor();
    this.renderPanel();
    void this.rebuild();
  }

  /**
   * Shell, mirror and patterns: a click fills the focused box. Faces toggle in Shell's list; for the
   * features to copy, a face picks the feature that made it; a direction or axis takes an edge or a face.
   */
  private pickCopy(e: PointerEvent) {
    const m = this.mode;
    if (m.kind !== "feature") return;
    const f = m.draft;
    const own = (n: string | undefined) => !!n && n.startsWith(`${f.id}:`);
    if (f.type === "draft" && (m.focus === "nplane" || !f.plane)) {
      const r = this.pickRef(e);
      if (!r || ("face" in r && own(r.face.name))) return;
      f.plane = r;
      // The neutral face itself is not drafted.
      if ("face" in r) f.faces = f.faces.filter(x => x.name !== r.face.name);
      m.focus = "faces";
      this.draftChanged();
      return;
    }
    if (f.type === "draft" && f.kind === "parting") {
      // Parting line draft: a click toggles an edge of the parting line.
      const hit = this.host.edgeAt(e.clientX, e.clientY);
      const er = hit?.edge ? this.refOfEdge(hit.edge) : null;
      if (!er || er.faces.some(own)) { toast(t("Click an edge of the parting line.")); return; }
      const list = (f.parting ??= []);
      const same = (x: EdgeRef) => this.edgeOf(x) === this.edgeOf(er) && this.edgeOf(x) != null;
      const i = list.findIndex(same);
      if (i >= 0) list.splice(i, 1); else list.push(er);
      this.draftChanged();
      return;
    }
    if (f.type === "moveface" && f.mode === "rotate" && m.focus === "axis") {
      const ref = this.axisAt(e, m.index, own);
      if (!ref) { toast(t("Pick a straight edge, a sketch line or an axis that lies in the face.")); return; }
      f.axis = ref;
      m.focus = "faces";
      this.draftChanged();
      return;
    }
    if (f.type === "curve") {
      const hit = this.host.faceAt(e.clientX, e.clientY);
      const fr = hit ? this.faceRef(hit.faceId) : null;
      if (!fr) { toast(t("Pick a face.")); return; }
      const list = (f.faces ??= []);
      const i = list.findIndex(x => x.name === fr.name && (!x.hint || !fr.hint || Math.hypot(x.hint[0] - fr.hint[0], x.hint[1] - fr.hint[1], x.hint[2] - fr.hint[2]) < 1e-3));
      if (i >= 0) list.splice(i, 1); else list.push(fr);
      this.draftChanged();
      return;
    }
    if (f.type === "deform" && f.kind === "curve" && m.focus !== "hold") {
      // Deform along a curve (10b): a click toggles a model edge of the chain that moves.
      const hit = this.host.edgeAt(e.clientX, e.clientY);
      const er = hit?.edge ? this.refOfEdge(hit.edge) : null;
      if (!er || er.faces.some(own)) { toast(t("Click an edge of the body.")); return; }
      const list = (f.from ??= []);
      const same = (x: EdgeRef) => this.edgeOf(x) === this.edgeOf(er) && this.edgeOf(x) != null;
      const i = list.findIndex(same);
      if (i >= 0) list.splice(i, 1); else list.push(er);
      if (!list.length) delete f.from;
      this.draftChanged();
      return;
    }
    if (f.type === "shell" || f.type === "draft" || f.type === "split" || f.type === "delface" || f.type === "moveface" || f.type === "dome" || f.type === "wrap" || f.type === "deform" || f.type === "offsurf") {
      const hit = this.host.faceAt(e.clientX, e.clientY);
      const fr = hit ? this.faceRef(hit.faceId) : null;
      if (!fr || own(fr.name)) { toast(t("Pick a face.")); return; }
      if (f.type === "deform") {
        // Faces to hold: a click toggles a face (never the one pushed). Otherwise the click is the point pushed.
        if (f.kind === "push") {
          // Push (10b): the Tool body box takes a face of the tool; otherwise the click names the face pushed into.
          if (m.focus === "dtool" || (f.face && !f.tool)) {
            if (f.face?.name === fr.name) { toast(t("The tool must be another body than the one pushed into.")); return; }
            f.tool = fr;
          } else {
            if (f.tool?.name === fr.name) { toast(t("The tool must be another body than the one pushed into.")); return; }
            f.face = fr;
          }
          m.focus = !f.face ? "faces" : !f.tool ? "dtool" : undefined;
          this.draftChanged();
          return;
        }
        if (f.kind === "freeform") {
          // Freeform (10c): the click names the face to shape; another face starts its points over.
          if (f.face?.name !== fr.name) { delete f.moves; this.ffSel = null; }
          f.face = fr;
          delete f.at;
          m.focus = undefined;
          this.draftChanged();
          return;
        }
        if (m.focus === "hold") {
          if (f.face?.name === fr.name) { toast(t("The face pushed cannot be held.")); return; }
          const list = (f.hold ??= []);
          const j = list.findIndex(x => x.name === fr.name);
          if (j >= 0) list.splice(j, 1); else list.push(fr);
          if (!list.length) delete f.hold;
        } else {
          f.face = fr;
          f.at = hit!.point.map(v => Math.round(v * 1e6) / 1e6) as V3;
          if (f.hold) { f.hold = f.hold.filter(x => x.name !== fr.name); if (!f.hold.length) delete f.hold; }
          m.focus = undefined;
        }
        this.draftChanged();
        return;
      }
      if (f.type === "wrap") {
        if (this.host.viewer.parts[0]?.data.faces[hit!.faceId]?.type !== "cylinder") { toast(t("Pick a cylindrical face.")); return; }
        f.face = fr;
        m.focus = undefined;
        this.draftChanged();
        return;
      }
      if (f.type === "shell" && m.focus === "mthick") {
        // Multi-thickness (FR-FT-060): a click toggles a face with its own wall thickness.
        const list = (f.multi ??= []);
        const j = list.findIndex(x => x.name === fr.name);
        if (j >= 0) list.splice(j, 1);
        else { list.push({ ...fr, t: this.multiT ?? f.thickness.v * 2 }); const k = f.faces.findIndex(x => x.name === fr.name); if (k >= 0) f.faces.splice(k, 1); }
        if (!list.length) delete f.multi;
        this.draftChanged();
        return;
      }
      const i = f.faces.findIndex(x => x.name === fr.name && (!x.hint || !fr.hint || Math.hypot(x.hint[0] - fr.hint[0], x.hint[1] - fr.hint[1], x.hint[2] - fr.hint[2]) < 1e-3));
      if (i >= 0) f.faces.splice(i, 1); else f.faces.push(fr);
      this.draftChanged();
      return;
    }
    if (!isCopy(f)) return;
    if (m.focus === "skip") { toast(t("Click the dots to skip instances, or another box to pick again.")); return; }
    if (f.type === "spattern" && f.src === "fill" && m.focus === "fregion") {
      // Fill pattern: the flat face whose outline holds the copies.
      const h = this.host.faceAt(e.clientX, e.clientY);
      const fr = h ? this.faceRef(h.faceId) : null;
      if (!fr || own(fr.name) || this.host.viewer.parts[0]?.data.faces[h!.faceId]?.type !== "plane") { toast(t("Pick the flat face to fill.")); return; }
      f.region = fr;
      m.focus = "skip";
      this.draftChanged();
      return;
    }
    if ((m.focus === "pref" || m.focus === "pref2") && f.type === "lpattern") {
      const r = this.pickRef(e);
      if (!r || ("face" in r && own(r.face.name))) return;
      if (m.focus === "pref2") f.upTo2 = r; else f.upTo = r;
      this.draftChanged();
      return;
    }
    if (m.focus === "mplane" && f.type === "mirror") {
      const r = this.pickRef(e);
      if (!r) return;
      if ("face" in r && own(r.face.name)) return;
      f.plane = r;
      if (!f.features.length) m.focus = "seeds";
      this.draftChanged();
      return;
    }
    if (m.focus === "dir" || m.focus === "dir2") {
      const ref = this.axisAt(e, m.index, own, true);
      if (!ref) { toast(t("Pick a round face or edge, a straight edge, a flat face, a sketch line or an axis.")); return; }
      if (f.type === "cpattern") f.axis = ref;
      else if (m.focus === "dir2" && f.type === "lpattern") f.dir2 = ref;
      else if (f.type === "lpattern") f.dir = ref;
      this.draftChanged();
      return;
    }
    if (f.copy === "faces" || f.copy === "bodies") {
      // Faces of a boss or cut, or bodies (any face names its body).
      const h = this.host.faceAt(e.clientX, e.clientY);
      const fr = h ? this.faceRef(h.faceId) : null;
      if (!fr || own(fr.name)) { toast(t(f.copy === "faces" ? "Pick a face." : "Click a face of a body.")); return; }
      const list = f.copy === "faces" ? (f.faces ??= []) : (f.bodies ??= []);
      const i = list.findIndex(x => x.name === fr.name && (!x.hint || !fr.hint || Math.hypot(x.hint[0] - fr.hint[0], x.hint[1] - fr.hint[1], x.hint[2] - fr.hint[2]) < 1e-3));
      if (i >= 0) list.splice(i, 1); else list.push(fr);
      this.draftChanged();
      return;
    }
    if (f.type === "spattern" && m.focus === "psketch") { toast(t("Pick the sketch in the Features tree.")); return; }
    // Features to copy: the feature that made the clicked face.
    const hit = this.host.faceAt(e.clientX, e.clientY);
    const name = hit ? this.last?.faceNames[hit.faceId] : undefined;
    const owner = name?.split(":")[0];
    const sf = owner ? this.store?.feature(owner) : undefined;
    if (!sf || sf.id === f.id || !canSeed(sf)) { toast(t("Pick a face made by an extrude, a cut, a revolve, a mirror or a pattern.")); return; }
    this.toggleSeed(f, sf.id);
  }

  /** Whether a face of the view belongs to a surface body (they come after the solids' faces). */
  private isSheetFace(faceId: number): boolean {
    const r = this.last;
    return !!r && faceId >= r.faceNames.length - (r.sheetFaces ?? 0);
  }

  /** Knit and Thicken (FRS 9.11): a surface body is picked by clicking any face of it. */
  private pickSurface(e: PointerEvent) {
    const m = this.mode;
    if (m.kind !== "feature" || (m.draft.type !== "knit" && m.draft.type !== "thicken" && m.draft.type !== "replaceface" && m.draft.type !== "trimsurf" && m.draft.type !== "fillsurf" && m.draft.type !== "extendsurf" && m.draft.type !== "untrimsurf")) return;
    const f = m.draft;
    if (f.type === "fillsurf" || f.type === "extendsurf" || f.type === "untrimsurf") {
      // Fill: the clicked point says which opening; Extend: the surface body to grow.
      const h = this.host.faceAt(e.clientX, e.clientY);
      const fr = h ? this.faceRef(h.faceId) : null;
      if (!fr || !this.isSheetFace(h!.faceId) || fr.name.startsWith(`${f.id}:`)) { toast(t("Pick a surface body.")); return; }
      f.surface = fr;
      if (f.type === "fillsurf") f.at = h!.point;
      this.draftChanged();
      return;
    }
    if (f.type === "trimsurf") {
      // Trim: the surface, then the tool (a plane or flat face, or another surface), then the pieces to keep.
      const focus = m.focus ?? "tsurf";
      if (focus === "ttool" && f.toolKind !== "surface") {
        const r = this.pickRef(e);
        if (!r) { toast(t("Pick a plane or a flat face.")); return; }
        f.tool = { plane: r };
        m.focus = "keep";
        this.draftChanged();
        return;
      }
      const h = this.host.faceAt(e.clientX, e.clientY);
      const fr = h ? this.faceRef(h.faceId) : null;
      if (!fr || !this.isSheetFace(h!.faceId)) { toast(t("Pick a surface body.")); return; }
      if (focus === "tsurf") { f.surface = fr; m.focus = "ttool"; }
      else if (focus === "ttool") { f.tool = { surface: fr }; m.focus = "keep"; }
      else { const i = f.keep.findIndex(x => x.name === fr.name && !!x.hint && !!fr.hint && d3v(x.hint, fr.hint) < 1e-3); if (i >= 0) f.keep.splice(i, 1); else f.keep = [fr]; }
      this.draftChanged();
      return;
    }
    let hit = this.host.faceAt(e.clientX, e.clientY);
    if (f.type === "replaceface") {
      // Replace face: a surface face picks the replacement, a solid face toggles the faces to replace. The surface
      // usually lies over those faces, so a click on the picked surface takes the solid face behind it.
      if (hit && f.surface && this.isSheetFace(hit.faceId) && this.faceRef(hit.faceId)?.name === f.surface.name) {
        const behind = this.host.facesUnder?.(e.clientX, e.clientY).find(h => !this.isSheetFace(h.faceId));
        if (behind) hit = behind;
      }
      const fr = hit ? this.faceRef(hit.faceId) : null;
      if (!fr || fr.name.startsWith(`${f.id}:`)) { toast(t("Pick a face.")); return; }
      if (this.isSheetFace(hit!.faceId)) f.surface = fr;
      else {
        const i = f.faces.findIndex(x => x.name === fr.name);
        if (i >= 0) f.faces.splice(i, 1); else f.faces.push(fr);
      }
      this.draftChanged();
      return;
    }
    const fr = hit ? this.faceRef(hit.faceId) : null;
    // The live result shows the thickened or knitted solid: its faces keep the surfaces' names.
    const known = (n: string) => (f.type === "thicken" ? f.surface?.name === n : f.surfaces.some(x => x.name === n));
    if (!fr || fr.name.startsWith(`${f.id}:`) || (!this.isSheetFace(hit!.faceId) && !known(fr.name))) { toast(t("Pick a surface body.")); return; }
    if (f.type === "thicken") f.surface = fr;
    else {
      const i = f.surfaces.findIndex(x => x.name === fr.name);
      if (i >= 0) f.surfaces.splice(i, 1); else f.surfaces.push(fr);
    }
    this.draftChanged();
  }

  /** New surface feature (FRS 9.11) with sensible picks: the selected or last unused sketch, the picked face. */
  private surfDraft(type: SurfTool, id: string, sketches: SketchFeature[], used: Set<string>, face: number | null): Feature | null {
    const d = this.doc;
    const nm = nextName(d, type);
    const sel = this.selected ? sketches.find(s => s.id === this.selected) : undefined;
    const curves = (s: SketchFeature) => s.ents.some(e => !e.cons && e.t !== "point");
    if (type === "planesurf" || type === "extsurf") {
      const ok = type === "planesurf" ? sketchRegionsOk : curves;
      const sk = (sel && ok(sel) ? sel : undefined) ?? sketches.filter(s => !used.has(s.id) && !this.doc.features.some(g => absorbs(g, s.id)) && ok(s)).at(-1) ?? sketches.filter(ok).at(-1);
      if (!sk) { toast(t(type === "planesurf" ? "Draw a closed sketch first." : "Draw a sketch first."), true); return null; }
      return type === "planesurf" ? { id, type, name: nm, sketch: sk.id } satisfies PlaneSurfFeature
        : { id, type, name: nm, sketch: sk.id, depth: { v: 10 } } satisfies ExtrudeSurfFeature;
    }
    if (type === "revsurf") {
      const hasLine = (s: SketchFeature) => s.ents.some(e => e.t === "line") && s.ents.filter(e => !e.cons && e.t !== "point").length > 0;
      // A sketch holding only one line is the axis, so the profile is another sketch when there is one.
      const prof = (s: SketchFeature) => hasLine(s) && !loneLine(s);
      const pick = (sel && hasLine(sel) ? sel : undefined) ?? sketches.filter(s => !used.has(s.id) && !this.doc.features.some(g => absorbs(g, s.id)) && prof(s)).at(-1) ?? sketches.filter(hasLine).at(-1);
      const sk = pick && loneLine(pick) ? (sketches.filter(s => s !== pick && s.ents.some(e => !e.cons && e.t !== "point") && !loneLine(s)).at(-1) ?? pick) : pick;
      if (!sk) { toast(t("Draw a sketch with a line for the axis first."), true); return null; }
      const rs: RevolveSurfFeature = { id, type, name: nm, sketch: sk.id, axis: "", angle: { v: 2 * Math.PI } };
      this.autoAxis(rs, sk, this.doc.rollback ?? this.doc.features.length);
      if (pick && sk !== pick) { rs.axis = ""; rs.axisRef = { sk: { sketch: pick.id, ent: loneLine(pick)! } }; }
      return rs;
    }
    if (type === "sweepsurf") {
      // Profile: the selected (or last unused) chain sketch; path: the last helix or curve, else another unused sketch.
      const chain = (s: SketchFeature) => !sketchPath(s).error;
      const free = sketches.filter(s => !used.has(s.id) && !this.doc.features.some(g => absorbs(g, s.id)) && chain(s));
      const sel = this.selected ? sketches.find(s => s.id === this.selected && chain(s)) : undefined;
      const end = this.doc.rollback ?? this.doc.features.length;
      const curve = this.doc.features.slice(0, end).filter(g => (g.type === "helix" || g.type === "curve" || g.type === "sketch3d") && !g.suppressed).at(-1);
      const profile = sel ?? (curve ? free.at(-1) : free.at(-2) ?? free.at(-1));
      if (!profile) { toast(t("Draw a profile sketch first: one chain of curves, open or closed."), true); return null; }
      const pathSk = free.filter(s => s !== profile).at(-1);
      const sw: SweepSurfFeature = { id, type, name: nm, profile: profile.id };
      if (curve) sw.path = curve.type === "helix" ? { helix: curve.id } : { curve: curve.id }; else if (pathSk) sw.path = { sketch: pathSk.id };
      return sw;
    }
    if (type === "loftsurf") {
      const chain = (s: SketchFeature) => !sketchPath(s).error;
      const free = sketches.filter(s => !used.has(s.id) && !this.doc.features.some(g => absorbs(g, s.id)) && chain(s));
      return { id, type, name: nm, profiles: free.slice(-2).map(s => s.id) } satisfies LoftSurfFeature;
    }
    if (!this.last?.data) { toast(t("There is no body yet."), true); return null; }
    const fr = face != null ? this.faceRef(face) : null;
    if (type === "offsurf") return { id, type, name: nm, faces: fr ? [fr] : [], distance: { v: 5 } } satisfies OffsetSurfFeature;
    const onSheet = fr && face != null && this.isSheetFace(face) ? fr : null;
    if (!(this.last.sheetFaces ?? 0)) { toast(t("There are no surface bodies yet."), true); return null; }
    if (type === "knit") return { id, type, name: nm, surfaces: onSheet ? [onSheet] : [], tol: { v: 0.01 } } satisfies KnitFeature;
    if (type === "trimsurf") return { id, type, name: nm, surface: onSheet ?? undefined, keep: [] } satisfies TrimSurfFeature;
    if (type === "fillsurf") return { id, type, name: nm, surface: onSheet ?? undefined } satisfies FillSurfFeature;
    if (type === "extendsurf") return { id, type, name: nm, surface: onSheet ?? undefined, distance: { v: 5 } } satisfies ExtendSurfFeature;
    if (type === "untrimsurf") return { id, type, name: nm, surface: onSheet ?? undefined } satisfies UntrimSurfFeature;
    if (type === "replaceface") return { id, type, name: nm, faces: fr && !onSheet ? [fr] : [], surface: onSheet ?? undefined } satisfies ReplaceFaceFeature;
    return { id, type, name: nm, surface: onSheet ?? undefined, thickness: { v: 2 }, side: "one" } satisfies ThickenFeature;
  }

  /** Property panel groups for the surface features (FRS 9.11). */
  private surfPanel(f: PlaneSurfFeature | ExtrudeSurfFeature | OffsetSurfFeature | KnitFeature | ThickenFeature | ReplaceFaceFeature | RevolveSurfFeature | LoftSurfFeature | TrimSurfFeature | FillSurfFeature | ExtendSurfFeature | UntrimSurfFeature, sketches: SketchFeature[], group: (legend: string, inner: string) => string,
    numField: (key: string, label: string, n: Num, q: "length" | "angle") => string, chk: (k: string, on: boolean | undefined, label: string) => string): { title: string; body: string } {
    const opt = (v: string, l: string, cur: string) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(l)}</option>`;
    const sel = (k: string, label: string, inner: string) => `<label class="pm-field"><span>${esc(label)}</span><select data-k="${k}">${inner}</select></label>`;
    const skOpts = (list: SketchFeature[], cur: string) => list.map(s => `<option value="${esc(s.id)}"${s.id === cur ? " selected" : ""} translate="no">${esc(featureLabel(s.name))}</option>`).join("");
    const help = (s: string) => `<p class="pm-help muted">${esc(s)}</p>`, ask = (s: string) => `<p class="pm-help muted pm-ask">${esc(s)}</p>`;
    if (f.type === "planesurf") {
      const list = sketches.filter(s => sketchRegionsOk(s) || s.id === f.sketch);
      const ct = this.contoursGroup(f, this.mode.kind === "feature" ? this.mode.focus : undefined);
      return { title: t("Planar Surface"), body: (this.needsContours(f) ? ct : "") + group(t("Bounding entities"), sel("sketch", t("Sketch"), skOpts(list, f.sketch))) + (this.needsContours(f) ? "" : ct) + help(t("A closed sketch becomes a flat surface body: no volume, ready to knit or thicken.")) };
    }
    if (f.type === "extsurf") {
      const list = sketches.filter(s => s.ents.some(e => !e.cons && e.t !== "point") || s.id === f.sketch);
      return { title: t("Surface-Extrude"), body: group(t("Direction 1"), sel("sketch", t("Sketch"), skOpts(list, f.sketch)) + numField("depth", t("Depth"), f.depth, "length")
          + chk("mid", f.mid, t("Mid plane")) + chk("flip", f.flip, t("Reverse direction")))
        + help(t("Every curve of the sketch, open or closed, is swept along the sketch normal into a surface.")) };
    }
    if (f.type === "offsurf") {
      return { title: t("Offset Surface"), body: group(t("Offset parameters"), numField("distance", t("Distance"), f.distance, "length") + chk("flip", f.flip, t("Reverse direction")))
        + group(t("Faces to offset"), `<p class="pm-count">${esc(t("{n} face|{n} faces", { n: f.faces.length }))}</p>`
          + (f.faces.length ? `<button class="btn small" data-k="clearFaces">${esc(t("Clear faces"))}</button>` : "")
          + ask(t("Click faces of solids or surfaces; a distance of 0 copies them."))) };
    }
    if (f.type === "knit") {
      return { title: t("Knit Surface"), body: group(t("Selections"), `<p class="pm-count">${esc(t("{n} surface|{n} surfaces", { n: f.surfaces.length }))}</p>`
          + (f.surfaces.length ? `<button class="btn small" data-k="clearSurfaces">${esc(t("Clear selections"))}</button>` : "")
          + chk("solid", f.solid, t("Create solid")))
        + group(t("Gap control"), numField("tol", t("Knit tolerance"), f.tol, "length"))
        + ask(t("Click the surface bodies to sew together along their shared edges. With Create solid, surfaces that close a volume become a solid body.")) };
    }
    if (f.type === "revsurf") {
      const list = sketches.filter(s => s.ents.some(e => e.t === "line") || s.id === f.sketch);
      const sk = sketches.find(s => s.id === f.sketch);
      const m0 = this.mode.kind === "feature" ? this.mode.index : this.doc.features.length;
      return { title: t("Surface-Revolve"), body: group(t("Axis of revolution"), sel("sketch", t("Sketch"), skOpts(list, f.sketch))
          + `<label class="pm-field"><span>${esc(t("Axis"))}</span><select data-k="rsaxis">${this.axisOptions(f, sk, m0)}</select></label>` + `<p class="pm-help muted">${esc(t("Or click a sketch line, a straight edge or an axis in the view."))}</p>`)
        + group(t("Direction 1"), numField("angle", t("Angle"), f.angle, "angle") + chk("flip", f.flip, t("Reverse direction")))
        + help(t("Every curve of the sketch but the axis turns about it into a surface.")) };
    }
    if (f.type === "loftsurf") {
      const chains = sketches.filter(s => !sketchPath(s).error || f.profiles.includes(s.id));
      const pick = (cur: string, none: string) => (cur ? "" : `<option value="" selected>${esc(none)}</option>`) + chains.map(s => `<option value="${esc(s.id)}"${s.id === cur ? " selected" : ""} translate="no">${esc(featureLabel(s.name))}</option>`).join("");
      const rows = f.profiles.map((id, i) => sel(`lp${i}`, `${t("Profile")} ${i + 1}`, `<option value="">${esc(t("Remove"))}</option>` + pick(id, ""))).join("")
        + sel(`lp${f.profiles.length}`, t("Add profile"), pick("", "—"));
      return { title: t("Surface-Loft"), body: group(t("Profiles"), rows) + group(t("Options"), chk("ruled", f.ruled, t("Ruled surface")))
        + help(t("Each profile is one chain of curves, open or closed; the surface runs through them in order.")) };
    }
    if (f.type === "trimsurf") {
      const m = this.mode.kind === "feature" ? this.mode : null;
      const fc = m?.focus ?? "tsurf";
      const box = (focus: string, label: string, value: string) => `<div class="pm-field"><span>${esc(label)}</span><button class="pm-box${fc === focus ? " focus" : ""}" data-focus="${focus}" translate="no">${esc(value)}</button></div>`;
      const toolLabel = !f.tool ? t("None") : "plane" in f.tool ? this.refLabel(f.tool.plane) : t("Surface picked");
      return { title: t("Trim Surface"), body: group(t("Trim tool"), box("tsurf", t("Surface to trim"), f.surface ? t("Surface picked") : t("None"))
          + sel("toolKind", t("Trim with"), opt("plane", t("Plane or flat face"), f.toolKind ?? "plane") + opt("surface", t("Surface"), f.toolKind ?? "plane"))
          + box("ttool", t("Trim tool"), toolLabel) + box("keep", t("Piece to keep"), f.keep.length ? t("Picked") : t("Larger piece")))
        + help(fc === "tsurf" ? t("Click the surface body to trim.") : fc === "ttool" ? t("Click a plane or flat face, or a surface, that crosses it.") : t("Click the piece to keep; the other side of the tool goes.")) };
    }
    if (f.type === "fillsurf") {
      return { title: t("Filled Surface"), body: group(t("Patch boundary"), `<div class="pm-field"><span>${esc(t("Surface"))}</span><button class="pm-box focus" data-clear="surf" translate="no">${esc(f.surface ? t("Surface picked") : t("None"))}</button></div>`
          + chk("merge", f.merge !== false, t("Merge result")))
        + ask(t("Click a surface body next to the opening to fill: the patch runs through its edges. With Merge result the patch is sewn to the surface.")) };
    }
    if (f.type === "untrimsurf") {
      const o = (v: string, l: string) => `<option value="${v}"${(f.mode ?? "all") === v ? " selected" : ""}>${esc(l)}</option>`;
      return { title: t("Untrim Surface"), body: group(t("Selections"), `<div class="pm-field"><span>${esc(t("Surface"))}</span><button class="pm-box focus" data-clear="surf" translate="no">${esc(f.surface ? t("Surface picked") : t("None"))}</button></div>`
          + `<label class="pm-field"><span>${esc(t("Type"))}</span><select data-k="untrimMode">${o("all", t("All edges (natural bounds)"))}${o("holes", t("Internal edges (fill holes)"))}</select></label>`)
        + ask(t("Click a surface body of one face: it goes back to the bounds of its underlying surface, or only its holes are filled.")) };
    }
    if (f.type === "extendsurf") {
      return { title: t("Extend Surface"), body: group(t("End condition"), `<div class="pm-field"><span>${esc(t("Surface"))}</span><button class="pm-box focus" data-clear="surf" translate="no">${esc(f.surface ? t("Surface picked") : t("None"))}</button></div>`
          + numField("distance", t("Distance"), f.distance, "length"))
        + ask(t("Click a surface body of one face: it grows past all its edges by this distance, following its own shape.")) };
    }
    if (f.type === "replaceface") {
      return { title: t("Replace Face"), body: group(t("Replace face parameters"), `<div class="pm-field"><span>${esc(t("Target faces"))}</span><button class="pm-box" data-clear="rfaces" translate="no">${esc(t("{n} face|{n} faces", { n: f.faces.length }))}</button></div>`
          + `<div class="pm-field"><span>${esc(t("Replacement surface"))}</span><button class="pm-box" data-clear="surf" translate="no">${esc(f.surface ? t("Surface picked") : t("None"))}</button></div>`
          + (f.faces.length ? `<button class="btn small" data-k="clearFaces">${esc(t("Clear faces"))}</button>` : ""))
        + ask(t("Click the surface body, then the flat faces of the solid to replace; a click on the picked surface takes the face behind it. The faces around them grow or shrink to meet the surface, which must cover their whole outline.")) };
    }
    return { title: t("Thicken"), body: group(t("Thicken parameters"), `<div class="pm-field"><span>${esc(t("Surface"))}</span><button class="pm-box focus" data-clear="surf" translate="no">${esc(f.surface ? t("Surface picked") : t("None"))}</button></div>`
        + sel("side", t("Direction"), opt("one", t("Side 1"), f.side) + opt("other", t("Side 2"), f.side) + opt("both", t("Both sides"), f.side))
        + numField("thickness", t("Thickness"), f.thickness, "length")
        + (this.last?.props ? chk("merge", f.merge !== false, t("Merge result")) : ""))
      + ask(t("Click a surface body: it grows into a solid of this thickness.")) };
  }

  /** Multibody features (FRS 9.10): a body is picked by clicking any face of it. */
  private pickBody(e: PointerEvent) {
    const m = this.mode;
    if (m.kind !== "feature" || !isBodyOp(m.draft)) return;
    const f = m.draft;
    const own = (n: string) => n.startsWith(`${f.id}:`);
    if (f.type === "bsplit" && (m.focus === "mplane" || !f.plane)) {
      const r = this.pickRef(e);
      if (!r || ("face" in r && own(r.face.name))) return;
      f.plane = r;
      m.focus = "bodies";
      this.draftChanged();
      return;
    }
    if (f.type === "movebody" && m.focus === "axis") {
      const ref = this.axisAt(e, m.index, own, true);
      if (!ref) { toast(t("Pick a round face or edge, a straight edge, a flat face, a sketch line or an axis.")); return; }
      f.axis = ref;
      f.angle ??= { v: Math.PI / 2 };
      this.draftChanged();
      return;
    }
    const hit = this.host.faceAt(e.clientX, e.clientY);
    const fr = hit ? this.faceRef(hit.faceId) : null;
    if (!fr || own(fr.name)) { toast(t("Click a face of a body.")); return; }
    if ((f.type === "combine" || f.type === "indent") && (m.focus === "main" || !f.main)) { f.main = fr; m.focus = "bodies"; this.draftChanged(); return; }
    const list = f.type === "combine" || f.type === "indent" ? f.tools : f.bodies;
    const near = (x: FaceRef) => x.name === fr.name && (!x.hint || !fr.hint || Math.hypot(x.hint[0] - fr.hint[0], x.hint[1] - fr.hint[1], x.hint[2] - fr.hint[2]) < 1e-3);
    const i = list.findIndex(near);
    if (i >= 0) list.splice(i, 1); else list.push(fr);
    this.draftChanged();
  }

  /** The sketch before feature `before`, shown in the view, that has a hole point within a few pixels of the pointer. */
  private pointSketchAt(x: number, y: number, before: number): string | null {
    const v = this.host.viewer, r = v.renderer.domElement.getBoundingClientRect(), used = this.doc.features.filter(g => g.type === "sketch" && this.doc.features.some(f => absorbs(f, g.id))).map(g => g.id);
    let best: string | null = null, near = 9;
    for (const sk of this.doc.features.slice(0, before)) {
      if (sk.type !== "sketch" || sk.suppressed || (sk.hidden ?? used.includes(sk.id))) continue;
      const fr = this.frameOf(sk);
      for (const p of holeSketchPoints(sk)) {
        const s = new THREE.Vector3(fr.o[0] + p.x * fr.x[0] + p.y * fr.y[0], fr.o[1] + p.x * fr.x[1] + p.y * fr.y[1], fr.o[2] + p.x * fr.x[2] + p.y * fr.y[2]).project(v.camera);
        const d = Math.hypot(r.left + ((s.x + 1) / 2) * r.width - x, r.top + ((1 - s.y) / 2) * r.height - y);
        if (d < near) { near = d; best = sk.id; }
      }
    }
    return best;
  }

  /** Hole: the face first, then each click on it places a hole there (a click on a hole removes it). */
  private pickHole(e: PointerEvent, f: HoleFeature) {
    const m = this.mode;
    if (m.kind !== "feature") return;
    const own = (n: string) => n.startsWith(`${f.id}:`);
    if (m.focus === "hupto" && f.end === "vertex") {
      const v = this.pickVertex(e);
      if (!v) return;
      f.upToVertex = v;
      m.focus = "pts";
      this.draftChanged();
      return;
    }
    if (m.focus === "hupto" && (f.end === "upto" || f.end === "offset")) {
      const r = this.pickRef(e);
      if (!r || ("face" in r && own(r.face.name))) return;
      f.upTo = r;
      m.focus = "pts";
      this.draftChanged();
      return;
    }
    // A point of a sketch shown in the view: its points are the hole centres.
    if (!f.sketch && !f.pts.length) {
      const sk = this.pointSketchAt(e.clientX, e.clientY, m.index);
      if (sk) { f.sketch = sk; syncHole(this.doc, f); m.focus = "pts"; this.draftChanged(); return; }
    }
    if ((m.focus === "hplane" && !f.sketch) || (!f.plane && !f.sketch)) {
      const r = this.pickRef(e);
      if (!r || ("face" in r && own(r.face.name))) return;
      f.plane = r;
      f.pts = [];
      m.focus = "pts";
      // The first click on a face opens the hole's position sketch there with a point where it was clicked
      // (a CAD app's hole command Positions), so the holes can be dimensioned.
      const hit = this.host.faceAt(e.clientX, e.clientY);
      // Snapped as later clicks are (origin, vertices, centres on the face): the face's plane stands in for the sketch frame.
      const fc = hit ? this.host.viewer.parts[0]?.data.faces[hit.faceId] : undefined;
      const sn = hit && fc?.normal ? this.holeSnap(e, { o: fc.centroid, n: fc.normal, x: [1, 0, 0], y: [0, 1, 0] }) : null;
      void this.holePositions(hit && "face" in r ? sn ?? hit.point : undefined, e);
      return;
    }
    const hit = this.host.faceAt(e.clientX, e.clientY);
    const fr = this.last?.frames[f.id];
    // A vertex, midpoint or hole centre of another component (edit in context) places a hole over it, seen past this part or not.
    const cp = fr && !(hit && this.holeSnap(e, fr)) ? this.ctxPointAt(e.clientX, e.clientY) : null;
    if (cp) { void this.holePositions(cp, e); return; }
    if (!hit) return;
    // A face other than the hole's face (FR-FT-052): a hole there, square to that face where it was clicked (curved faces too).
    const other = f.plane && "face" in f.plane ? this.faceRef(hit.faceId) : null;
    if (other && !other.name.startsWith(`${f.id}:`) && "face" in f.plane! && other.name !== f.plane.face.name) { this.toggleSpot(f, other, hit.point); return; }
    // On the hole's face: into the position sketch, with a point here.
    if (fr) { void this.holePositions(this.holeSnap(e, fr) ?? hit.point, e); return; }
    // Clicks made before the plane's frame arrives are placed once it does.
    if (!fr || this.pendingHole.length) { this.pendingHole.push({ p: hit.point, at: { clientX: e.clientX, clientY: e.clientY } }); return; }
    this.placeHole(f, this.holeSnap(e, fr) ?? hit.point, fr);
  }

  /** Hole panel preview (FR-FT-051 UX): the half section of the hole in a plate and the callout it gets on drawings. */
  /** Advanced Hole (FR-FT-051): the near side and far side element lists, each element with its type, size and values. */
  private advGroups(f: HoleFeature, numField: (key: string, label: string, n: Num, q: "length" | "angle") => string, group: (title: string, body: string) => string): string {
    const names: Record<HoleElem["t"], string> = { cbore: t("Counterbore"), csink: t("Countersink"), straight: t("Straight"), tapped: t("Straight tap") };
    const rows = (side: "near" | "far", list: HoleElem[]) => list.map((e, i) => {
      const main = side === "near" && i === list.length - 1;
      const kinds = main ? (["straight", "tapped"] as const) : ELEM_KINDS;
      const opt = (v: string, l: string, cur: string) => `<option value="${v}"${v === cur ? " selected" : ""}>${esc(l)}</option>`;
      const label = `${side === "near" ? t("Near side") : t("Far side")} ${i + 1}`;
      // The main hole stays last on the near side: it neither moves nor goes away.
      const up = !main && i > 0, down = !main && (side === "far" ? i < list.length - 1 : i < list.length - 2);
      const btn = (a: string, sym: string, tip: string, on: boolean) => `<button type="button" class="icon" ${a} title="${esc(tip)}" aria-label="${esc(tip)}: ${esc(label)}"${on ? "" : " disabled"}>${sym}</button>`;
      const diaLabel = e.t === "cbore" ? t("Counterbore diameter") : e.t === "csink" ? t("Countersink diameter") : e.t === "tapped" ? t("Tap drill diameter") : t("Diameter");
      return `<div class="pm-aelem" data-aelem="${side}:${i}"><div class="pm-aehead"><span class="pm-aen">${i + 1}</span><span>${esc(main ? t("Main hole") : names[e.t])}</span>`
        + btn(`data-aemv="${side}:${i}:-1"`, "↑", t("Move up"), up) + btn(`data-aemv="${side}:${i}:1"`, "↓", t("Move down"), down) + btn(`data-aerm="${side}:${i}"`, "✕", t("Remove"), !main) + `</div>`
        + `<label class="pm-field"><span>${esc(t("Element"))}</span><select data-ae="${side}:${i}:t" aria-label="${esc(label)}">${kinds.map(k => opt(k, names[k], e.t)).join("")}</select></label>`
        + `<label class="pm-field"><span>${esc(t("Size"))}</span><select data-ae="${side}:${i}:size" aria-label="${esc(label)} ${esc(t("Size"))}">${opt("", t("Custom"), e.size ?? "")}${ISO_METRIC.map(h => opt(h.size, h.size, e.size ?? "")).join("")}</select></label>`
        + numField(`${side}.${i}.dia`, diaLabel, e.dia, "length")
        + (e.t === "csink" ? numField(`${side}.${i}.angle`, t("Countersink angle"), e.angle ?? { v: Math.PI / 2 }, "angle")
          : main && e.t === "straight" ? "" : numField(`${side}.${i}.depth`, main ? t("Thread depth") : t("Depth"), e.depth ?? { v: e.dia.v }, "length"))
        + `</div>`;
    }).join("");
    const near = f.near ?? [], far = f.far ?? [];
    let bad = "";
    try { if (near.length) advProfile(near, far, f.end === "blind" ? f.depth.v : 1e6, holeExits(f)); } catch (e) { bad = (e as Error).message; }
    return group(t("Near side"), rows("near", near) + `<button class="btn small" data-aeadd="near">${esc(t("Add element"))}</button>`
        + `<p class="pm-help muted">${esc(t("Elements from the face down; the last one is the main hole and runs to the end condition."))}</p>`)
      + (holeExits(f) ? group(t("Far side"), rows("far", far) + `<button class="btn small" data-aeadd="far">${esc(t("Add element"))}</button>`
        + `<p class="pm-help muted">${esc(t("Elements from the face where the hole comes out, inwards."))}</p>`) : "")
      + (bad ? `<p class="pm-help pm-warn" role="alert">${esc(t(bad))}</p>` : "");
  }

  /** Captive screw hole: retaining style, its lengths, Retracted screw and the head counterbore. */
  private captiveGroup(f: HoleFeature, numField: (key: string, label: string, n: Num, q: "length" | "angle") => string, group: (title: string, body: string) => string, chk: (k: string, on: boolean | undefined, label: string) => string): string {
    const opt = (v: string, l: string) => `<option value="${v}"${(f.capStyle ?? "") === v ? " selected" : ""}>${esc(l)}</option>`;
    const M = f.major ?? f.diameter.v;
    const c = captiveStack(f);
    return group(t("Hole specification"), `<label class="pm-field"><span>${esc(t("Held by"))}</span><select data-k="capStyle">${opt("", t("Thread in the cover"))}${opt("ring", t("Retaining ring under the cover"))}</select></label>`
        + numField("diameter", t("Clearance diameter"), f.diameter, "length")
        + (f.capStyle === "ring" ? numField("ringDia", t("Retaining ring diameter"), f.ringDia ?? { v: 2 * M }, "length") + numField("ringT", t("Retaining ring thickness"), f.ringT ?? { v: 1 }, "length")
          : f.retract ? numField("capHold", t("Retaining thread length"), f.capHold ?? { v: M }, "length") : "")
        + chk("retract", f.retract, t("Retracted screw: room for its thread inside the cover"))
        + (f.retract ? numField("capThread", t("Screw thread length"), f.capThread ?? { v: 2 * M }, "length")
          + `<p class="pm-help muted">${esc(t("With the screw pulled up its thread stays inside the cover, so the cover sits flat on the box. Cover thickness needed: {d} mm.", { d: trimNum(c.need, 2) }))}</p>` : "")
        + chk("capHead", !!f.cbDia, t("Head counterbore"))
        + (f.cbDia ? numField("cbDia", t("Counterbore diameter"), f.cbDia, "length") + numField("cbDepth", t("Counterbore depth"), f.cbDepth ?? { v: M }, "length") : ""));
  }

  private holePreview(f: HoleFeature): string {
    const fu = UNITS[units.current].f, dec = units.decimals ?? this.doc.units.decimals;
    const len = (v: number) => trimNum(v * fu, Math.max(dec, 2)), ang = (v: number) => trimNum(v, 2);
    const s = holeSection(f), lines = holeCallout(f, len, ang, x => t(x), holeCount(f));
    return `<div class="pm-hpreview" data-hpreview>${s ? holeDiagram(s) : ""}<div class="pm-hcallout" translate="no" aria-label="${esc(t("Callout"))}">${lines.map(l => `<div>${esc(l)}</div>`).join("")}</div>`
      + `</div>`;
  }

  /**
   * Where a hole click snaps (CAD-app-style): the origin (projected onto the hole's face), or a
   * vertex, arc centre or midpoint of the model lying in that face, when within a few pixels.
   */
  private holeSnap(e: { clientX: number; clientY: number }, fr: Frame): V3 | null {
    const v = this.host.viewer, r = v.renderer.domElement.getBoundingClientRect();
    const onScreen = (w: V3) => { const s = new THREE.Vector3(...w).project(v.camera); return [r.left + ((s.x + 1) / 2) * r.width, r.top + ((1 - s.y) / 2) * r.height]; };
    const dn = -(fr.o[0] * fr.n[0] + fr.o[1] * fr.n[1] + fr.o[2] * fr.n[2]);
    const origin: V3 = [-fr.n[0] * dn, -fr.n[1] * dn, -fr.n[2] * dn];
    const [ox, oy] = onScreen(origin);
    if (Math.hypot(ox - e.clientX, oy - e.clientY) <= 10) return origin;
    const s = this.host.snapAt?.(e.clientX, e.clientY);
    if (s && ["vertex", "circleCenter", "midpoint", "faceCenter", "quadrant", "intersection"].includes(s.kind)) {
      const off = (s.point[0] - fr.o[0]) * fr.n[0] + (s.point[1] - fr.o[1]) * fr.n[1] + (s.point[2] - fr.o[2]) * fr.n[2];
      if (Math.abs(off) < 1e-4 * Math.max(1, Math.hypot(...s.point))) return s.point;
    }
    return null;
  }

  /**
   * Hole command Positions (FR-FT-050): the hole waits while its position sketch is open with the Point tool (made on
   * the hole's face when it has none, holding the positions it had as points), so hole centres are placed,
   * dimensioned and constrained like any sketch points; ✓ on the sketch comes back to the hole. `at` = a point
   * clicked on the face: the first new point.
   */
  private async holePositions(at?: V3, ev?: PointerEvent) {
    const m = this.mode;
    if (m.kind !== "feature" || m.draft.type !== "hole" || !this.store) return;
    const f = m.draft;
    if (!f.plane && !f.sketch) { toast(t("Pick a flat face or a plane for the holes."), true); return; }
    if (this.holeCmd?.id !== f.id) this.holeCmd = { id: f.id, mark: this.store.mark() };
    const prev = f.sketch, base = m.index;
    let sid = f.sketch && this.store.feature(f.sketch)?.type === "sketch" ? f.sketch : undefined;
    if (sid && this.isFrozen(sid)) { this.frozenToast(); return; }
    const entry = JSON.stringify(this.doc), mark = this.store.mark();
    let index = base, made = false;
    if (!sid) {
      const id = uid("f_"), plane = structuredClone(f.plane!);
      const ents: SkEnt[] = f.pts.map(p => ({ id: uid("p"), t: "point", x: p[0], y: p[1] }));
      this.mode = { kind: "none" };
      this.store.change("New sketch", d => {
        d.features.splice(base, 0, { id, type: "sketch", name: nextName(d, "sketch"), plane, ents, rels: [], dims: [] });
        if (d.rollback != null && d.rollback >= base) d.rollback++;
      });
      sid = id; made = true; index = base + 1;
    }
    f.sketch = sid;
    this.holeParked = { draft: f, isNew: m.isNew, index, base, sketch: sid, prev };
    this.holeTab = "pos";
    // The view stays as it is (a CAD app's Positions tab places holes on the model as seen).
    await this.editSketch(sid, entry, made, mark, undefined, false);
    const mm = this.mode;
    if (mm.kind !== "sketch" || mm.id !== sid) { if (this.holeParked?.sketch === sid && mm.kind !== "sketch") this.holeParked = null; return; }
    mm.editor.setTool("point");
    if (at) {
      const fr = mm.editor.frame, d: V3 = [at[0] - fr.o[0], at[1] - fr.o[1], at[2] - fr.o[2]];
      mm.editor.addPointAt([d[0] * fr.x[0] + d[1] * fr.x[1] + d[2] * fr.x[2], d[0] * fr.y[0] + d[1] * fr.y[1] + d[2] * fr.y[2]], ev);
    }
    this.renderPanel();
    this.renderBar();
  }

  /** Back to the hole command after its position sketch: the hole takes the sketch's points (or what it had, when the sketch was thrown away). */
  private resumeHole(p: NonNullable<ModelController["holeParked"]>, tab: "type" | "pos" = "pos") {
    const f = p.draft;
    let index = p.index;
    if (this.store?.feature(p.sketch)?.type === "sketch") f.sketch = p.sketch;
    else { if (p.prev) f.sketch = p.prev; else delete f.sketch; index = p.base; }
    if (!p.isNew) { const j = this.doc.features.findIndex(x => x.id === f.id); if (j >= 0) index = j; }
    if (f.sketch) syncHole(this.doc, f);
    this.mode = { kind: "feature", draft: f, index, isNew: p.isNew, focus: "pts" };
    this.holeTab = tab;
    this.holeTabOf = f;
    this.renderAll();
    void this.rebuild();
  }

  /** The Type tab while the positions are open: the points stay, and the hole's settings come back. */
  private holeType() {
    const m = this.mode;
    if (m.kind !== "sketch" || this.holeParked?.sketch !== m.id) return;
    const sk = this.store!.feature(m.id), park = this.holeParked;
    this.exitMode(true);
    if (sk) this.store!.collapse(this.sketchMark, m.isNew ? `Add ${sk.name}` : `Edit ${sk.name}`);
    this.resumeHole(park, "type");
  }

  /** A first hole waiting for the hole's plane frame (it comes with the next rebuild). */
  private pendingHole: { p: V3; at: { clientX: number; clientY: number } }[] = [];

  /** A hole on another face: added where clicked, or removed when the click is on one already there. */
  private toggleSpot(f: HoleFeature, face: FaceRef, w: V3) {
    const list = f.spots ?? [];
    const q = (x: number) => Math.round(x * 1000) / 1000;
    const i = list.findIndex(s => Math.hypot(s.p[0] - w[0], s.p[1] - w[1], s.p[2] - w[2]) < Math.max(f.diameter.v * 0.75, 1));
    if (i >= 0) list.splice(i, 1); else list.push({ face: { name: face.name, ...(face.hint ? { hint: face.hint } : {}) }, p: [q(w[0]), q(w[1]), q(w[2])] });
    if (list.length) f.spots = list; else delete f.spots;
    this.draftChanged();
  }

  private placeHole(f: HoleFeature, w: V3, fr: Frame) {
    const d: V3 = [w[0] - fr.o[0], w[1] - fr.o[1], w[2] - fr.o[2]];
    const p: [number, number] = [d[0] * fr.x[0] + d[1] * fr.x[1] + d[2] * fr.x[2], d[0] * fr.y[0] + d[1] * fr.y[1] + d[2] * fr.y[2]];
    // Round to 0.01 mm so typed-in feel values stay tidy (snapped points are exact).
    const q = (x: number) => Math.abs(x) < 1e-9 ? 0 : Math.round(x * 100) / 100;
    const near = f.pts.findIndex(o => Math.hypot(o[0] - p[0], o[1] - p[1]) < Math.max(f.diameter.v * 0.75, 1));
    if (near >= 0) f.pts.splice(near, 1); else f.pts.push([q(p[0]), q(p[1])]);
    this.draftChanged();
  }

  private toggleSeed(f: CopyFeature, id: string) {
    const m = this.mode;
    const i = f.features.indexOf(id);
    if (i >= 0) f.features.splice(i, 1);
    else {
      // Only features before this one.
      const at = m.kind === "feature" ? m.index : this.doc.features.length;
      if (this.doc.features.findIndex(x => x.id === id) >= at) return;
      f.features.push(id);
      // Fill pattern: once there is a seed, the next click picks the face to fill.
      if (m.kind === "feature" && f.type === "spattern" && f.src === "fill" && !f.region) m.focus = "fregion";
    }
    this.draftChanged();
  }

  /** Coordinate system: the origin (a vertex), then the Z and X directions (an edge or a face). */
  private pickCsys(e: PointerEvent, f: CsysFeature) {
    const m = this.mode;
    if (m.kind !== "feature") return;
    const focus = m.focus ?? "origin";
    if (focus === "origin") {
      const v = this.pickVertex(e);
      if (!v) return;
      f.origin = v;
      m.focus = f.z ? "cx" : "cz";
      this.draftChanged();
      return;
    }
    const ref = this.axisAt(e, m.index, n => n.startsWith(`${f.id}:`), true);
    if (!ref) { toast(t("Pick a round face or edge, a straight edge, a flat face, a sketch line or an axis.")); return; }
    if (focus === "cz") { f.z = ref; if (!f.x) m.focus = "cx"; } else f.x = ref;
    this.draftChanged();
  }

  /** The active measurement frame follows its coordinate system feature through rebuilds (FR-REF-005). */
  private syncCsys() {
    const src = csys.active?.src;
    if (!src || !this.store) return;
    const f = this.store.feature(src);
    const fr = this.last?.frames[src];
    const end = this.doc.rollback ?? this.doc.features.length;
    if (f?.type !== "csys" || f.suppressed || !fr || this.doc.features.indexOf(f) >= end) { this.host.setCsys?.(null, true); return; }
    this.host.setCsys?.({ name: featureLabel(f.name), src, o: fr.o, x: fr.x, z: fr.n }, true);
  }

  /** The part's coordinate system features that are built (not suppressed or rolled back), with their frames. */
  csysList(): { id: string; name: string; o: V3; x: V3; z: V3 }[] {
    if (!this.store || !this.last) return [];
    const end = this.doc.rollback ?? this.doc.features.length;
    return this.doc.features.slice(0, end).flatMap(f => {
      const fr = f.type === "csys" && !f.suppressed ? this.last!.frames[f.id] : undefined;
      return fr ? [{ id: f.id, name: featureLabel(f.name), o: fr.o, x: fr.x, z: fr.n }] : [];
    });
  }

  /** Makes a coordinate system feature the measurement and export frame, or goes back to the global one. */
  useCsys(id: string | null) {
    if (!id) { this.host.setCsys?.(null); return; }
    const f = this.store?.feature(id);
    const fr = this.last?.frames[id];
    if (f?.type !== "csys" || !fr) { toast(t("This coordinate system has an error or is rolled back."), true); return; }
    this.host.setCsys?.({ name: featureLabel(f.name), src: id, o: fr.o, x: fr.x, z: fr.n });
  }

  /** A direction or axis reference in words. */
  private lineLabel(r: LineRef | undefined): string {
    if (!r) return t("None");
    if (r.axis) { const f = this.store?.feature(r.axis); return f ? featureLabel(f.name) : t("Missing"); }
    if (r.edge) { const k = this.edgeOf(r.edge)?.type; return k === "circle" || k === "arc" ? t("Axis of a round edge") : t("Edge picked"); }
    if (r.std) return t("{a} axis", { a: r.std });
    if (r.sk) { const g = this.store?.feature(r.sk.sketch); return g ? t("Line of {name}", { name: featureLabel(g.name) }) : t("Missing"); }
    const owner = r.face ? this.store?.feature(r.face.name.split(":")[0]) : undefined;
    if (r.face && this.roundRef(r.face)) return owner ? t("Axis of {name}", { name: featureLabel(owner.name) }) : t("Round face");
    return owner ? t("Face of {name}", { name: featureLabel(owner.name) }) : t("Face");
  }

  /** A persistent reference to a shown face. */
  private faceRef(faceId: number): { name: string; hint?: V3 } | null {
    const name = this.last?.faceNames[faceId];
    const face = this.host.viewer.parts[0]?.data.faces[faceId];
    return name && face ? { name, hint: face.centroid } : null;
  }

  /** Axis and point: a click in the view fills the selection for the chosen type. */
  private pickRefGeometry(e: PointerEvent, f: AxisFeature | PointFeature) {
    if (f.type === "axis" && f.mode === "planes") {
      const r = this.pickRef(e);
      if (!r) return;
      // Two planes: a third pick replaces the older one.
      f.planes = [...(f.planes ?? []), r].slice(-2);
      this.draftChanged();
      return;
    }
    const hit = this.host.edgeAt(e.clientX, e.clientY);
    if (f.type === "axis") {
      // The click says what the axis is made from: a round face, a straight or round edge, else a flat face (one of two).
      const face = hit?.faceId != null ? this.host.viewer.parts[0]?.data.faces[hit.faceId] : undefined;
      if (faceAxis(face)) f.mode = "cylinder";
      else if (hit?.edge) f.mode = "edge";
      else if (face?.type === "plane") {
        const p = this.planeOfFace(hit!.faceId!);
        if (p) { f.mode = "planes"; delete f.edge; delete f.face; f.planes = [p]; this.draftChanged(); return; }
      }
      if (f.mode === "edge") delete f.face; else delete f.edge;
      delete f.planes;
    }
    const wantsFace = (f.type === "axis" && f.mode === "cylinder") || (f.type === "point" && f.mode === "face");
    if (wantsFace) {
      const fr = hit?.faceId != null ? this.faceRef(hit.faceId) : null;
      if (!fr) { toast(t("Pick a face.")); return; }
      f.face = fr;
    } else {
      const ed = hit?.edge;
      if (!ed) { toast(t("Pick an edge.")); return; }
      if (f.type === "axis" && ed.type !== "line" && ed.type !== "circle" && ed.type !== "arc") { toast(t("The axis needs a straight or round edge."), true); return; }
      if (f.type === "point" && f.mode === "centre" && ed.type !== "circle" && ed.type !== "arc") { toast(t("The centre needs a circle or an arc."), true); return; }
      const ref = this.refOfEdge(ed);
      if (!ref) return;
      f.edge = ref;
      if (f.type === "point" && f.mode === "vertex") {
        // The end nearer the click on screen.
        const v = this.host.viewer, r = v.renderer.domElement.getBoundingClientRect();
        const scr = (p: V3) => { const q = new THREE.Vector3(...p).project(v.camera); return Math.hypot(r.left + ((q.x + 1) / 2) * r.width - e.clientX, r.top + ((1 - q.y) / 2) * r.height - e.clientY); };
        f.at = scr(ed.start) <= scr(ed.end) ? ed.start : ed.end;
      }
    }
    this.draftChanged();
  }

  /** A persistent reference to a shown edge (between two named faces). */
  private refOfEdge(ed: EdgeInfo): EdgeRef | null {
    const names = this.last?.faceNames ?? [];
    const [a, b] = ed.faces;
    if (a === b || !names[a] || !names[b]) return null;
    return { faces: [names[a], names[b]], hint: ed.mid };
  }

  /** A face or edge of the shown part by its persistent names (for measurements that follow rebuilds). */
  entityRef(e: { edge?: EdgeInfo; faceId?: number }): { edge?: EdgeRef; face?: { name: string; hint: V3 } } | null {
    if (!this.active || !this.last) return null;
    if (e.edge) { const r = this.refOfEdge(e.edge); return r ? { edge: r } : null; }
    if (e.faceId != null) {
      const name = this.last.faceNames[e.faceId], f = this.host.viewer.parts[0]?.data.faces[e.faceId];
      return name && f ? { face: { name, hint: [...f.center] as V3 } } : null;
    }
    return null;
  }

  /** What an entityRef points at after a rebuild, if it still exists. */
  resolveRef(r: { edge?: EdgeRef; face?: { name: string; hint: V3 } }): { edge?: EdgeInfo; faceId?: number } | null {
    const data = this.host.viewer.parts[0]?.data, names = this.last?.faceNames;
    // Names gone (an earlier feature was edited): the same thing at the same place, when there is exactly one.
    const tol = data ? Math.max(1e-3, 1e-3 * Math.hypot(data.bboxMax[0] - data.bboxMin[0], data.bboxMax[1] - data.bboxMin[1], data.bboxMax[2] - data.bboxMin[2])) : 0;
    const far = (a: V3 | number[], b: V3 | number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    if (r.edge) {
      const ed = this.edgeOf(r.edge);
      if (ed || !data || !r.edge.hint) return ed ? { edge: ed } : null;
      const near = data.edges.filter(x => far(x.mid, r.edge!.hint!) <= tol);
      return near.length === 1 ? { edge: near[0] } : null;
    }
    if (!r.face || !data || !names) return null;
    let best = -1, bd = Infinity;
    names.forEach((n, i) => {
      if (n !== r.face!.name || !data.faces[i]) return;
      const d = far(data.faces[i].center, r.face!.hint);
      if (d < bd) { bd = d; best = i; }
    });
    if (best < 0) {
      const near = data.faces.map((f, i) => (f && far(f.center, r.face!.hint) <= tol ? i : -1)).filter(i => i >= 0);
      if (near.length === 1) best = near[0];
    }
    return best >= 0 ? { faceId: best } : null;
  }

  /** The shown edge an edge reference points at (same face names, nearest to the hint). */
  private edgeOf(ref: EdgeRef): EdgeInfo | null {
    const data = this.host.viewer.parts[0]?.data;
    const names = this.last?.faceNames;
    if (!data || !names) return null;
    let best: EdgeInfo | null = null, bd = Infinity;
    for (const ed of data.edges) {
      const n = [names[ed.faces[0]], names[ed.faces[1]]];
      if (!(n.includes(ref.faces[0]) && n.includes(ref.faces[1]) && ref.faces[0] !== ref.faces[1]) && !(n[0] === ref.faces[0] && n[1] === ref.faces[1])) continue;
      const d = ref.hint ? Math.hypot(ed.mid[0] - ref.hint[0], ed.mid[1] - ref.hint[1], ed.mid[2] - ref.hint[2]) : 0;
      if (d < bd) { bd = d; best = ed; }
    }
    return best;
  }

  // ---------- 3D decorations: sketches, planes, picked edges ----------

  /** The box of the sketches and curves `drawDecor` drew last (`boxing` while it draws them). */
  private shownBox = new THREE.Box3();
  private boxing = false;

  private clearDecor() {
    this.shownBox.makeEmpty();
    for (const c of [...this.decor.children]) {
      const o = c as THREE.Mesh;
      if (c.userData.planeArt) disposeArt(c);
      o.geometry?.dispose();
      ((o.material as THREE.MeshBasicMaterial)?.map)?.dispose?.();
      (o.material as THREE.Material)?.dispose?.();
    }
    this.decor.clear();
    this.arrow = null;
    this.arrows = [];
    document.getElementById("mc-layer")?.replaceChildren();
    this.planeMeshes = [];
    this.sized = null;
    this.lineMats = [];
    this.host.viewer.invalidate();
  }

  private lines(pos: number[], color: number, width: number, dashed = false, depthTest = false) {
    if (!pos.length) return;
    if (this.boxing) for (let i = 0; i + 2 < pos.length; i += 3) this.shownBox.expandByPoint(new THREE.Vector3(pos[i], pos[i + 1], pos[i + 2]));
    this.decor.add(this.mkLines(pos, color, width, dashed, depthTest));
  }

  /** Fat line segments (not yet added to the scene). */
  private mkLines(pos: number[], color: number, width: number, dashed = false, depthTest = false) {
    const g = new LineSegmentsGeometry();
    g.setPositions(pos);
    const mat = new LineMaterial({ color, linewidth: width, worldUnits: false, depthTest, transparent: true, dashed, dashSize: 3, gapSize: 2 });
    mat.resolution.set(this.host.viewer.size.x, this.host.viewer.size.y);
    const l = new LineSegments2(g, mat);
    if (dashed) l.computeLineDistances();
    l.renderOrder = 2500;
    this.lineMats.push(mat);
    return l;
  }

  private drawDecor() {
    this.clearDecor();
    this.drawHover();
    if (!this.store) return;
    const dark = document.documentElement.dataset.theme === "dark";
    const m = this.mode;
    // Sketches no feature uses yet are shown (a CAD app shows unabsorbed sketches).
    const used = new Set(this.doc.features.flatMap(f => this.doc.features.filter(g => g.type === "sketch" && absorbs(f, g.id)).map(g => g.id)));
    // The open feature's own sketches (profile, path, guides, a revolve's axis line) stay drawn while it is open,
    // even when used or hidden, so they can be seen and picked again, as in other CAD apps.
    const mine = new Set(m.kind === "feature" ? [...featureRefs(m.draft).features, ...this.doc.features.filter(g => g.type === "sketch" && absorbs(m.draft, g.id)).map(g => g.id)] : []);
    const end = this.doc.rollback ?? this.doc.features.length;
    this.boxing = true;
    this.doc.features.slice(0, end).forEach(f => {
      if (f.type !== "sketch" || f.suppressed || (m.kind === "sketch" && m.id === f.id)) return;
      // Edit sketch plane: the sketch shows on the plane picked so far, highlighted.
      const moving = m.kind === "plane" && m.edit?.id === f.id;
      const own = mine.has(f.id);
      if (((f.hidden ?? used.has(f.id)) || !viewItemShown("sketches")) && !moving && !own) return;
      const g = moving ? { ...f, plane: m.edit!.plane } : f;
      const col = moving ? 0xf08c00 : own ? (dark ? 0x74c0fc : 0x1971c2) : dark ? 0x8ab4ff : 0x1d4ed8;
      this.lines(sketchSegments(g, this.frameOf(g)), col, moving ? 2.2 : own ? 2 : 1.4);
      // Centrelines and other construction curves, dashed (an axis drawn in its own sketch was invisible: Andrey 2026-12-03).
      const cs = sketchSegments(g, this.frameOf(g), true);
      if (cs.length) this.lines(cs, col, 1.2, true);
    });
    // A revolve's axis: drawn over everything in orange, whatever it is.
    if (m.kind === "feature" && (m.draft.type === "revolve" || m.draft.type === "revsurf")) {
      const ax = this.revAxisLine(m.draft);
      if (ax) this.lines([...ax[0], ...ax[1]], 0xf08c00, 3, true);
    }
    if (m.kind === "feature" && hasContours(m.draft)) this.drawContours(m.draft, m.focus === "contours", dark);
    if (m.kind === "feature" && m.draft.type === "flex") this.drawFlexPlanes(m.draft.id);
    if (m.kind === "feature" && m.draft.type === "deform" && m.draft.kind !== "push" && m.draft.kind !== "freeform") this.drawDeformRing(m.draft.id);
    if (!(m.kind === "feature" && m.focus === "contours") && this.ctHover !== -1) this.hoverContour(null);
    // Helix and 3D curves (FR-FT-083, FR-FT-085): drawn like sketch curves; the one being edited highlighted.
    for (const [id, pts] of Object.entries(this.last?.curves ?? {})) {
      const hf = this.doc.features.find(x => x.id === id);
      const editing = m.kind === "feature" && m.draft.id === id;
      if (!editing && ((hf?.type !== "helix" && hf?.type !== "curve") || hf.hidden || hf.suppressed || !viewItemShown("curves"))) continue;
      const pos: number[] = [];
      for (let i = 0; i + 1 < pts.length; i++) pos.push(...pts[i], ...pts[i + 1]);
      this.lines(pos, editing ? 0xf08c00 : dark ? 0x8ab4ff : 0x1d4ed8, editing ? 2.2 : 1.4);
    }
    this.draw3dSketches();
    this.boxing = false;
    // Flattened sheet metal (FR-FT-120): bend lines on the flat pattern, up bends one colour, down the other.
    const fp = this.doc.features.find(f => f.type === "smflat");
    const fpAt = fp ? this.doc.features.indexOf(fp) : -1;
    if (fp && !fp.suppressed && fpAt < end && this.last?.sheet && this.last.statuses.find(s => s.id === fp.id)?.ok) {
      for (const up of [true, false]) {
        const pos: number[] = [];
        for (const b of flatBendLines(this.last.sheet)) if (b.up === up) pos.push(...b.a, ...b.b);
        if (pos.length) this.lines(pos, up ? 0x2f9e44 : 0xc2255c, 1.6);
      }
      // Forming tools are left out of the flat pattern: their footprints are drawn on it, as in the DXF.
      const forms = flatFormLines(this.last.sheet);
      if (forms.length) this.lines(forms.flat(), 0xe8590c, 1.4);
    }
    // Cross breaks: crossed lines on the faces (or the flat pattern), dashed look by a lighter colour.
    if (this.last?.sheet?.crosses?.length) {
      const flat = !!fp && !fp.suppressed && fpAt < end && !!this.last.statuses.find(s => s.id === fp.id)?.ok;
      const pos: number[] = [];
      for (const c of crossBreakLines(flat ? this.last.sheet : placedState(this.last.sheet), flat)) pos.push(...c.a, ...c.b);
      if (pos.length) this.lines(pos, 0x7048e8, 1.4);
    }
    // Unfolded bends: their bend lines on the flat strips.
    if (this.last?.sheet?.unfold) {
      for (const up of [true, false]) {
        const pos: number[] = [];
        for (const b of unfoldBendLines(this.last.sheet)) if (b.up === up) pos.push(...b.a, ...b.b);
        if (pos.length) this.lines(pos, up ? 0x2f9e44 : 0xc2255c, 1.6);
      }
    }
    const picksPlanes = m.kind === "plane" || (m.kind === "feature" && (m.draft.type === "plane" || (m.draft.type === "extrude" && ["upto", "upto2", "start-surface"].includes(this.extrudeTarget(m.draft, m.focus) ?? "")) || (m.draft.type === "revolve" && m.draft.end === "upto") || (m.draft.type === "lpattern" && (m.focus === "pref" || m.focus === "pref2"))));
    this.drawPlanes(picksPlanes);
    this.drawHoles();
    this.drawThreads();
    this.drawThreadBag();
    this.drawWeldSymbols();
    this.drawCornerCallouts();
    this.quickSpots();
    this.drawQuickCopies();
    this.drawAxisPick();
    this.drawPatternSpots();
    this.drawFreePoints();
    this.drawFeatureErrors();
    this.drawInstant();
    if (m.kind === "feature" && (m.draft.type === "fillet" || m.draft.type === "chamfer")) {
      // The picked edges are drawn by drawBoxPicks in the Edges box's colour (FR-SEL-011).
      this.drawRoundPreview(m.draft);
    }
    if (m.kind === "feature" && m.draft.type === "curve" && m.draft.kind === "composite") {
      const pos: number[] = [];
      for (const r of m.draft.edges ?? []) { const ed = this.edgeOf(r); if (ed) pushEdge(pos, ed); }
      this.lines(pos, 0xf08c00, 4);
    }
    if (m.kind === "feature" && (m.draft.type === "extrude" || m.draft.type === "revolve") && m.draft.op === "cut") this.drawCutPreview();
    if (m.kind === "feature" && (m.draft.type === "axis" || m.draft.type === "point") && m.draft.edge) {
      const ed = this.edgeOf(m.draft.edge);
      if (ed) { const pos: number[] = []; pushEdge(pos, ed); this.lines(pos, 0xf08c00, 4); }
    }
    if (m.kind === "feature" && m.draft.type === "plane") for (const it of planeItems(m.draft)) {
      const ed = it.line?.edge ? this.edgeOf(it.line.edge) : null;
      if (ed) { const pos: number[] = []; pushEdge(pos, ed); this.lines(pos, 0xf08c00, 4); }
    }
    this.drawArrow();
    this.drawFeatureFaces();
    this.drawBoxPicks();
    this.drawDelBodies();
    this.drawMulti();
    this.drawValueCallouts();
    this.host.viewer.invalidate();
  }

  /**
   * Value callouts (FR-UI-110): the main values of the open feature (thickness, angle, distance, spacing, count…)
   * in small labels on the model by its result, as in other CAD apps. A click opens the Modify box; the value goes
   * through the panel's own field, so both stay in step. A ⇄ beside the first one reverses the direction.
   * Features with drag handles or their own callouts (extrude, revolve, fillet, chamfer, end cap, gusset, flange) keep those.
   */
  private drawValueCallouts() {
    const layer = document.getElementById("mc-layer");
    layer?.querySelectorAll(".mc-vcall, .mc-mtcall").forEach(x => x.remove());
    const m = this.mode, pm = document.getElementById("mc-pm");
    if (m.kind !== "feature" || !layer || !pm || !this.last) return;
    const f = m.draft;
    if (VALUE_CALLOUT_SKIP.has(f.type)) return;
    // A push/pull drag shows its own value by the arrow.
    if (m.instant && this.pushAt) return;
    // Picking instances to skip: the instance dots stand where the callouts would, so the callouts step aside.
    if (m.focus === "skip") return;
    const fields = VALUE_KEYS.map(k => pm.querySelector<HTMLInputElement>(`input[data-num="${k}"], input[data-int="${k}"]`)).filter((x): x is HTMLInputElement => !!x && !x.closest("[hidden]"));
    if (!fields.length) return;
    const at = this.calloutPoint(f);
    if (!at) return;
    const flip = pm.querySelector<HTMLInputElement>('input[type=checkbox][data-k="flip"]');
    fields.forEach((inp, row) => {
      const lab = inp.closest(".pm-field")?.querySelector("span")?.textContent ?? "";
      const unit = inp.parentElement?.querySelector(".muted")?.textContent ?? "";
      const key = inp.dataset.num ?? inp.dataset.int!;
      const el = document.createElement("span");
      el.className = "mc-callout mc-vcall";
      el.dataset.at = JSON.stringify(at);
      el.dataset.row = String(row);
      el.dataset.v = key;
      const b = document.createElement("button");
      b.className = "mc-handle";
      b.title = t("Click to type the value");
      b.textContent = `${lab}: ${inp.value}${unit === "°" ? "°" : unit ? ` ${unit}` : ""}`;
      b.addEventListener("click", () => {
        const r = b.getBoundingClientRect();
        new ModifyBox({
          at: { x: r.right, y: r.top + r.height / 2 }, title: lab, value: inp.value,
          step: inp.dataset.int ? getPref("countStep") : stepFor(inp.dataset.q === "angle" ? "angle" : "length", units.current),
          accept: text => {
            inp.value = text;
            inp.dispatchEvent(new Event("change"));
            return inp.getAttribute("aria-invalid") !== "true";
          },
          cancel: () => {},
        });
      });
      el.append(b);
      if (row === 0 && flip) {
        const fb = document.createElement("button");
        fb.className = "mc-handle mc-vflip";
        fb.innerHTML = icon("flip", 16);
        fb.title = t("Reverse direction");
        fb.setAttribute("aria-label", t("Reverse direction"));
        fb.addEventListener("click", () => { flip.click(); });
        el.append(fb);
      }
      layer.append(el);
    });
    // Multi-thickness shell: each wall with its own thickness shows it on the wall; a click types it.
    if (f.type === "shell" && f.multi?.length) {
      const data = this.host.viewer.parts[0]?.data, names = this.last.faceNames;
      f.multi.forEach((x, i) => {
        const fi = names?.indexOf(x.name) ?? -1, fc = fi >= 0 ? data?.faces[fi] : undefined;
        const inp = pm.querySelector<HTMLInputElement>(`input[data-mt="${i}"]`);
        if (!fc || !inp) return;
        const b = document.createElement("button");
        b.className = "mc-handle mc-callout mc-mtcall";
        b.dataset.at = JSON.stringify(fc.center);
        b.dataset.mt = String(i);
        b.title = t("Click to type the value");
        b.textContent = `${t("Thickness")}: ${inp.value} ${units.current}`;
        b.addEventListener("click", () => { inp.focus(); inp.select(); });
        layer.append(b);
      });
    }
    this.placeCallouts();
  }

  /** Where a feature's value callouts sit: the middle of its own faces in the last rebuild, else of the faces it picked. */
  private calloutPoint(f: Feature): V3 | null {
    const data = this.host.viewer.parts[0]?.data, names = this.last?.faceNames;
    if (!data || !names) return null;
    const pre = `${f.id}:`, own: number[] = [];
    names.forEach((n, i) => { if (n?.startsWith(pre)) own.push(i); });
    if (!own.length) {
      const refs = ((f as { faces?: FaceRef[] }).faces ?? []);
      for (const r of refs) { const i = names.indexOf(r.name); if (i >= 0) own.push(i); }
    }
    if (!own.length && isCopy(f)) own.push(...this.seedFaces(f));
    if (!own.length) return null;
    const c = [0, 0, 0];
    for (const i of own) { const fc = data.faces[i]; if (!fc) continue; c[0] += fc.center[0]; c[1] += fc.center[1]; c[2] += fc.center[2]; }
    return [c[0] / own.length, c[1] / own.length, c[2] / own.length];
  }

  /**
   * Colour-coded selection boxes (FR-SEL-011): each selection box of the open feature's panel has its own colour,
   * its picks are drawn in that colour in the view, with a small tag naming the box at the first one.
   */
  private boxPicks(d: Feature): { focus: string; label: string; faces?: FaceRef[]; edges?: EdgeRef[]; sel?: string }[] {
    const pf = (p?: PlaneRef) => (p && "face" in p ? [p.face] : []);
    switch (d.type) {
      case "fillet":
        if (d.kind === "face" || d.kind === "full") return [
          { focus: "fs1", label: d.kind === "full" ? t("Side face set 1") : t("Face set 1"), faces: d.faces1 ?? [] },
          ...(d.kind === "full" ? [{ focus: "fc", label: t("Center face set"), faces: d.center ?? [] }] : []),
          { focus: "fs2", label: d.kind === "full" ? t("Side face set 2") : t("Face set 2"), faces: d.faces2 ?? [] },
          ...(d.kind === "face" ? [{ focus: "hold", label: t("Hold line"), edges: d.hold ?? [] }] : [])];
        return [{ focus: "edges", label: t("Edges"), edges: d.edges, sel: ".pm-count" }];
      case "chamfer": return d.mode === "vertex" ? [] : [{ focus: "edges", label: t("Edges"), edges: d.edges, sel: ".pm-count" }];
      case "draft": return [{ focus: "nplane", label: d.kind === "parting" ? t("Direction of pull") : t("Neutral plane"), faces: pf(d.plane) },
        d.kind === "parting" ? { focus: "faces", label: t("Parting line"), edges: d.parting ?? [] } : { focus: "faces", label: t("Faces to draft"), faces: d.faces }];
      case "shell": return [{ focus: "faces", label: t("Faces to remove"), faces: d.faces }, ...(d.multi?.length ? [{ focus: "mthick", label: t("Multi-thickness settings"), faces: d.multi.map(x => ({ name: x.name, ...(x.hint ? { hint: x.hint } : {}) })) }] : [])];
      case "delface": case "moveface": case "dome": case "offsurf": case "replaceface": case "split":
        return [{ focus: "faces", label: t("Faces"), faces: d.faces }];
      case "wrap": return [{ focus: "faces", label: t("Face"), faces: d.face ? [d.face] : [] }];
      case "deform": return (d.kind ?? "point") === "curve" ? [{ focus: "dfrom", label: t("Edges to move"), edges: d.from ?? [] }, { focus: "hold", label: t("Faces to hold"), faces: d.hold ?? [] }]
        : d.kind === "push" ? [{ focus: "faces", label: t("Face pushed into"), faces: d.face ? [d.face] : [] }, { focus: "dtool", label: t("Tool body"), faces: d.tool ? [d.tool] : [] }]
        : d.kind === "freeform" ? [{ focus: "faces", label: t("Face to shape"), faces: d.face ? [d.face] : [] }]
        : [{ focus: "faces", label: t("Face to push"), faces: d.face ? [d.face] : [] }, { focus: "hold", label: t("Faces to hold"), faces: d.hold ?? [] }];
      // End and start references (AT-UX-6): the target face in the Up to box's colour, named by its tag.
      case "extrude": return [
        ...(d.start === "surface" ? [{ focus: "start", label: t("Start at"), faces: pf(d.startRef) }] : []),
        ...(d.end === "upto" || d.end === "offset" ? [{ focus: "upto", label: t("Up to"), faces: pf(d.upTo) }] : []),
        ...(d.end === "body" ? [{ focus: "upbody", label: t("Body"), faces: d.upToBody ? [d.upToBody] : [] }] : []),
        ...(dir2Apart(d) && (d.end2 === "upto" || d.end2 === "offset") ? [{ focus: "upto2", label: t("Up to (direction 2)"), faces: pf(d.upTo2) }] : []),
        ...(dir2Apart(d) && d.end2 === "body" ? [{ focus: "upbody2", label: t("Body (direction 2)"), faces: d.upToBody2 ? [d.upToBody2] : [] }] : [])];
      case "revolve": return d.end === "upto" ? [{ focus: "upto", label: t("Up to"), faces: pf(d.upTo), sel: '.pm-box[data-k="focus-upto"]' }] : [];
      case "hole": return [{ focus: "hplane", label: t("Face"), faces: holeCount(d) ? [] : pf(d.plane) },
        ...(d.end === "upto" || d.end === "offset" ? [{ focus: "hupto", label: t("Up to"), faces: pf(d.upTo) }] : [])];
      case "mirror": return [{ focus: "mplane", label: t("Plane"), faces: pf(d.plane) },
        ...(d.copy === "faces" ? [{ focus: "faces", label: t("Faces"), faces: d.faces ?? [] }] : [])];
      case "lpattern": case "cpattern": case "spattern":
        return [...(d.copy === "faces" ? [{ focus: "faces", label: t("Faces"), faces: d.faces ?? [] }] : []),
          ...(d.type === "spattern" && d.src === "fill" ? [{ focus: "fregion", label: t("Face"), faces: d.region ? [d.region] : [] }] : [])];
      case "bsplit": return [{ focus: "mplane", label: t("Plane"), faces: pf(d.plane) }];
      default: return [];
    }
  }

  /** The panel's selection boxes take their colours (also after a panel re-render). */
  private tintBoxes() {
    const m = this.mode, pm = document.getElementById("mc-pm");
    pm?.querySelectorAll<HTMLElement>("[data-boxc]").forEach(el => { el.style.removeProperty("--box-c"); delete el.dataset.boxc; });
    if (m.kind !== "feature" || !pm) return;
    this.boxPicks(m.draft).forEach((g, k) => {
      const el = pm.querySelector<HTMLElement>(g.sel ?? `.pm-box[data-focus="${g.focus}"]`);
      if (el) { el.style.setProperty("--box-c", `#${BOX_COLORS[k % BOX_COLORS.length].toString(16).padStart(6, "0")}`); el.dataset.boxc = String(k); }
    });
  }

  /** Body-Delete/Keep: the bodies that go are tinted red over the body before the feature. */
  private drawDelBodies() {
    const m = this.mode;
    if (m.kind !== "feature" || m.draft.type !== "delbody" || !m.draft.bodies.length) return;
    const f = m.draft, names = this.last?.faceNames ?? [], bodies = this.last?.bodies ?? [];
    const picked = new Set<string>();
    for (const r of f.bodies) {
      const i = names.indexOf(r.name);
      let at = 0;
      for (const b of bodies) { const n = b.faces ?? 0; if (i >= at && i < at + n) { picked.add(b.key); break; } at += n; }
    }
    for (const b of bodies) {
      if (picked.has(b.key) === !!f.keep) continue;
      const mesh = this.featureFaceMesh(`body:${b.key}`, 0xe03131, 0.45);
      if (!mesh) continue;
      mesh.renderOrder = 2310;
      mesh.raycast = () => {};
      mesh.userData.delBody = b.key;
      this.decor.add(mesh);
    }
  }

  private drawBoxPicks() {
    const m = this.mode;
    this.tintBoxes();
    // A push/pull drag: the arrow and the moving face say it all.
    if (m.kind !== "feature" || (m.instant && this.pushAt)) return;
    const part = this.host.viewer.parts[0], names = this.last?.faceNames;
    const groups = this.boxPicks(m.draft);
    groups.forEach((g, k) => {
      const col = BOX_COLORS[k % BOX_COLORS.length];
      const css = `#${col.toString(16).padStart(6, "0")}`;
      let at: V3 | null = null;
      // Edges in the box's colour (the fillet/chamfer edges keep their usual width).
      if (g.edges?.length) {
        const pos: number[] = [];
        for (const r of g.edges) { const ed = this.edgeOf(r); if (ed) { pushEdge(pos, ed); at ??= ed.mid; } }
        if (pos.length) this.lines(pos, col, 4);
      }
      // Faces: a see-through overlay in the colour.
      if (g.faces?.length && part && names) {
        const want = new Set(g.faces.map(f => f.name));
        const geo = part.mesh.geometry as THREE.BufferGeometry, pos = geo.getAttribute("position"), idx = geo.getIndex();
        const out: number[] = [];
        part.data.faces.forEach((fc, i) => {
          if (!want.has(names[i] ?? "")) return;
          for (let tri = fc.triStart; tri < fc.triStart + fc.triCount; tri++) for (let q = 0; q < 3; q++) {
            const vi = idx ? idx.getX(tri * 3 + q) : tri * 3 + q;
            out.push(pos.getX(vi), pos.getY(vi), pos.getZ(vi));
          }
          if (!at && fc.center) at = new THREE.Vector3(...fc.center).applyMatrix4(part.mesh.matrixWorld).toArray() as V3;
        });
        if (out.length) {
          const gm = new THREE.BufferGeometry();
          gm.setAttribute("position", new THREE.Float32BufferAttribute(out, 3));
          const mesh = new THREE.Mesh(gm, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide }));
          mesh.applyMatrix4(part.mesh.matrixWorld);
          mesh.renderOrder = 2310;
          mesh.raycast = () => {};
          mesh.userData.boxPick = g.focus;
          this.decor.add(mesh);
        }
      }
      if (!at || groups.length < 2 && !g.faces?.length) return;
      const tag = document.createElement("span");
      tag.className = "mc-callout mc-boxtag";
      tag.dataset.box = g.focus;
      tag.style.setProperty("--box-c", css);
      tag.textContent = g.label;
      tag.dataset.at = JSON.stringify(at);
      $("#mc-layer").appendChild(tag);
    });
    this.placeCallouts();
  }

  /** Standard planes (when picking one) and the reference planes, as see-through squares. */
  /** Cosmetic threads (FR-FT-053): a dashed circle of the thread's major diameter on each tapped hole; the hole being placed gets crosses. */
  /** The cylinder a round edge bounds, with the thread's direction along it and whether it is a hole. */
  private threadGeom(ed: EdgeInfo) {
    const data = this.host.viewer.parts[0]?.data;
    if (!data || !ed.center || !ed.axis || !ed.radius || (ed.type !== "circle" && ed.type !== "arc")) return null;
    const cyl = ed.faces.map(i => data.faces[i]).find(f => f && (f.type === "cylinder" || f.surface === "cylinder"));
    if (!cyl) return null;
    const a = ed.axis, c = ed.center;
    const w = [cyl.center[0] - c[0], cyl.center[1] - c[1], cyl.center[2] - c[2]];
    const along = w[0] * a[0] + w[1] * a[1] + w[2] * a[2];
    const dir: V3 = along < 0 ? [-a[0], -a[1], -a[2]] : [a[0], a[1], a[2]];
    // A hole's surface normals point at the axis.
    const k = data.index[cyl.triStart * 3];
    const p = [data.positions[k * 3], data.positions[k * 3 + 1], data.positions[k * 3 + 2]];
    const nrm = [data.normals[k * 3], data.normals[k * 3 + 1], data.normals[k * 3 + 2]];
    const q = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
    const t0 = q[0] * a[0] + q[1] * a[1] + q[2] * a[2];
    const rad = [q[0] - a[0] * t0, q[1] - a[1] * t0, q[2] - a[2] * t0];
    const internal = rad[0] * nrm[0] + rad[1] * nrm[1] + rad[2] * nrm[2] < 0;
    return { c, dir, r: ed.radius, internal, full: Math.abs(along) * 2 };
  }

  /** Takes a picked round edge for a cosmetic thread: the nearest ISO size fills in the values. */
  private setThreadEdge(f: ThreadFeature, ed: EdgeInfo) {
    const g = this.threadGeom(ed);
    const ref = this.refOfEdge(ed);
    if (!g || !ref) return false;
    f.edge = ref;
    f.internal = g.internal;
    const d = g.r * 2;
    const best = ISO_METRIC.reduce((b, h) => (Math.abs((g.internal ? h.tap : majorOf(h)) - d) < Math.abs((g.internal ? b.tap : majorOf(b)) - d) ? h : b));
    this.applyThreadSize(f, best.size);
    if (!f.upToEnd) f.length = { v: Math.min(f.length.v, g.full) };
    return true;
  }

  private applyThreadSize(f: ThreadFeature, size: string | undefined) {
    const h = holeSize(size);
    if (!h) { delete f.size; delete f.pitch; return; }
    f.size = h.size;
    f.pitch = h.pitch;
    // Internal: the major diameter; external: the minor one (ISO 68-1, d1 = d − 1.0825 P).
    f.diameter = { v: f.internal ? majorOf(h) : Math.round((majorOf(h) - 1.0825 * h.pitch) * 1000) / 1000 };
  }

  /** Cosmetic threads (FR-FT-054): dashed circles at both ends and four lines along the cylinder. */
  /** Weld symbols (FR-FT-121): a one-line ISO 2553 callout on every fillet bead's weld face; a click edits the bead. */
  private drawWeldSymbols() {
    const data = this.host.viewer.parts[0]?.data, names = this.last?.faceNames;
    if (!data || !names) return;
    const m = this.mode, draft = m.kind === "feature" && m.draft.type === "weldbead" ? m.draft : null;
    const end = this.doc.rollback ?? this.doc.features.length;
    const ok = new Set((this.last?.statuses ?? []).filter(s => s.ok).map(s => s.id));
    for (const { id, text } of weldSymbols(this.doc.features.slice(0, end), draft, ok)) {
      // The weld face of its first piece (any of its faces when that one is gone).
      let i = names.findIndex(n => n.startsWith(`${id}:`) && n.endsWith(":face"));
      if (i < 0) i = names.findIndex(n => n.startsWith(`${id}:`));
      const fi = i >= 0 ? data.faces[i] : undefined;
      if (!fi) continue;
      const label = document.createElement("button");
      label.className = "mc-handle mc-callout wld-sym";
      label.dataset.weld = id;
      label.textContent = text;
      label.title = t("Weld symbol: click to edit the bead");
      label.dataset.at = JSON.stringify(fi.center);
      label.addEventListener("click", () => { if (this.mode.kind === "none") this.editFeature(id); });
      $("#mc-layer").appendChild(label);
    }
    this.placeCallouts();
  }

  /**
   * Feature errors on the model (gap list M9): a failed feature's sketch is drawn red where it lies, with a
   * ⚠ callout naming the feature and the error; a click on it edits the feature. Only in mode none.
   */
  private drawFeatureErrors() {
    if (this.mode.kind !== "none" || !this.last) return;
    const end = this.doc.rollback ?? this.doc.features.length;
    const st = new Map(this.last.statuses.map(x => [x.id, x]));
    const feats = this.doc.features.slice(0, end);
    let row = 0;
    for (const f of feats) {
      const s = st.get(f.id);
      if (!s || s.ok || f.suppressed) continue;
      const sks = feats.filter((g): g is SketchFeature => g.type === "sketch" && !g.suppressed && (g.id === f.id || absorbs(f, g.id)));
      const pos: number[] = [];
      for (const g of sks) pos.push(...sketchSegments(g, this.frameOf(g)));
      if (!pos.length) continue;
      this.lines(pos, 0xe03131, 2.6);
      const c: V3 = [0, 0, 0];
      for (let k = 0; k < pos.length; k += 3) { c[0] += pos[k]; c[1] += pos[k + 1]; c[2] += pos[k + 2]; }
      const n = pos.length / 3;
      const label = document.createElement("button");
      label.className = "mc-handle mc-callout mc-ferr";
      label.dataset.ferr = f.id;
      label.dataset.at = JSON.stringify([c[0] / n, c[1] / n, c[2] / n]);
      label.dataset.row = String(row++ % 3);
      label.textContent = `⚠ ${featureLabel(f.name)}`;
      label.title = `${featureLabel(f.name)}: ${statusText(s)}`;
      label.setAttribute("aria-label", label.title);
      label.addEventListener("click", () => { if (this.mode.kind === "none") this.editFeature(f.id); });
      $("#mc-layer").appendChild(label);
    }
    this.placeCallouts();
  }

  /**
   * Corner callouts of an open structural member (FR-FT-121, a CAD app's corner spheres): the treatment at
   * each corner where its segments meet; a click offers the treatments for that corner alone.
   */
  /** The Locate profile focus the view was last zoomed for (zoom once per start). */
  private locateFit: string | null = null;
  private drawCornerCallouts() {
    const m = this.mode;
    if (m.kind !== "feature" || m.draft.type !== "member") { this.locateFit = null; return; }
    const f = m.draft, ctx = this.weldCtx(m.index);
    // Locate profile: the profile's points at the start of the group's first segment; a click puts that point on the path.
    const fo = m.focus as string | undefined;
    if (!fo?.startsWith("wlocate")) this.locateFit = null;
    if (fo?.startsWith("wlocate")) {
      const gi = fo === "wlocate" ? 0 : +fo.slice(8);
      const spots = locateSpots(ctx, f, gi);
      // Zoom to the profile once when locating starts, looking at it face on (seen from the side its points would
      // fall on one another), so its points are far enough apart to click (weldments exam #8).
      if (this.locateFit !== fo && spots.length) {
        this.locateFit = fo;
        const b = new THREE.Box3();
        for (const p of spots) b.expandByPoint(new THREE.Vector3(...p.at));
        b.expandByScalar(Math.max(1, b.getSize(new THREE.Vector3()).length() / 2));
        const v = this.host.viewer, n = new THREE.Vector3(...spots[0].n);
        if (n.dot(v.camera.position.clone().sub(v.controls.target)) < 0) n.negate();
        v.fit(true, b, n.lengthSq() > 1e-12 ? n : undefined);
      }
      for (const p of spots) {
        const dot = document.createElement("button");
        dot.className = `mc-handle wld-pierce${p.cur ? " cur" : ""}`;
        dot.dataset.pierce = p.key;
        dot.dataset.at = JSON.stringify(p.at);
        dot.title = p.label;
        dot.setAttribute("aria-label", t("Locate profile: {point}", { point: p.label }));
        dot.addEventListener("click", e => {
          e.stopPropagation();
          const fn = weldChange(f, gi ? `wganchor:${gi - 1}` : "anchor", p.key, ctx);
          if (fn) { fn(); m.focus = undefined; this.renderPanel(); this.drawDecor(); this.renderBar(); void this.rebuild(); }
        });
        $("#mc-layer").appendChild(dot);
      }
    }
    for (const c of cornerSpots(ctx, f)) {
      const label = document.createElement("button");
      label.className = `mc-handle mc-callout wld-corner${c.own ? " own" : ""}`;
      label.dataset.corner = c.key;
      label.dataset.at = JSON.stringify(c.at);
      label.textContent = c.text;
      label.title = t("Corner {corner}: click to change its treatment", { corner: c.label });
      label.setAttribute("aria-haspopup", "menu");
      label.addEventListener("pointerdown", e => e.stopPropagation());
      label.addEventListener("click", e => {
        e.stopPropagation();
        const r = label.getBoundingClientRect();
        this.showMenu(c.opts.map(([v, l]): [string, () => void] => [(v === c.cur ? "✓ " : "") + l, () => {
          const fn = weldChange(f, `wcorner:${c.key}`, v, ctx);
          if (fn) { fn(); this.renderPanel(); this.drawDecor(); this.renderBar(); void this.rebuild(); }
        }]), r.left, r.bottom + 4, () => label.focus());
      });
      $("#mc-layer").appendChild(label);
    }
    this.placeCallouts();
  }

  /**
   * Instances to skip (FR-FT-070/071, a CAD app's pink dots): while the box has focus, a dot at each instance of
   * the linear or circular pattern being edited; a click skips the instance or brings it back.
   */
  private drawPatternSpots() {
    const m = this.mode;
    if (m.kind !== "feature" || m.focus !== "skip" || (m.draft.type !== "lpattern" && m.draft.type !== "cpattern" && !(m.draft.type === "spattern" && (m.draft.src === "curve" || m.draft.src === "fill")))) return;
    const f = m.draft;
    const spots = (this.last?.spots?.[f.id] ?? []).filter(s => !s.key.startsWith("@"));
    const skip = new Set(f.skip ?? []);
    for (const s of spots) {
      const off = skip.has(s.key);
      const dot = document.createElement("button");
      dot.className = `mc-handle pat-spot${off ? " off" : ""}`;
      dot.dataset.spot = s.key;
      dot.dataset.at = JSON.stringify(s.p);
      dot.setAttribute("aria-pressed", String(off));
      const label = t("Instance {n}", { n: s.key });
      dot.title = `${label}: ${off ? t("skipped, click to bring it back") : t("click to skip it")}`;
      dot.setAttribute("aria-label", t("Skip {instance}", { instance: label }));
      dot.addEventListener("pointerdown", e => e.stopPropagation());
      dot.addEventListener("click", e => {
        e.stopPropagation();
        const list = (f.skip ?? []).filter(k => k !== s.key);
        if (!off) list.push(s.key);
        list.sort((a, b) => { const pa = a.split(",").map(Number), pb = b.split(",").map(Number); return (pa[1] ?? 0) - (pb[1] ?? 0) || pa[0] - pb[0]; });
        if (list.length) f.skip = list; else delete f.skip;
        this.draftChanged();
        $("#mc-layer").querySelector<HTMLElement>(`.pat-spot[data-spot="${s.key}"]`)?.focus();
      });
      $("#mc-layer").appendChild(dot);
    }
    this.placeCallouts();
  }

  /** Freeform (10c): sets one component of a grid point's move: "ffn" along the face normal there, else X/Y/Z. */
  private ffMoveTo(f: DeformFeature, i: number, j: number, k: string, v: number) {
    const [nu] = gridOf(f.grid);
    const d: V3 = [...moveOf(f.moves, i, j)];
    if (k === "ffn") {
      const n = this.last?.frames[f.id]?.sp?.[j * nu + i]?.[1];
      if (!n) return;
      const now = d[0] * n[0] + d[1] * n[1] + d[2] * n[2];
      for (let q = 0; q < 3; q++) d[q] += (v - now) * n[q];
    } else d["xyz".indexOf(k[2])] = v;
    const r = d.map(c => Math.round(c * 1e6) / 1e6) as V3;
    const mv: FreeMove[] = setMove(f.moves, i, j, r);
    if (mv.length) f.moves = mv; else delete f.moves;
  }

  /** Freeform (10c): the picked point's move along the face normal there (0 with none picked). */
  private ffAlong(f: DeformFeature): number {
    const s = this.ffPick(f), [nu] = gridOf(f.grid);
    const n = s ? this.last?.frames[f.id]?.sp?.[s.j * nu + s.i]?.[1] : undefined;
    if (!s || !n) return 0;
    const d = moveOf(f.moves, s.i, s.j), l = Math.hypot(...n) || 1;
    return (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) / l;
  }

  /** Freeform (10c): the picked grid point of the open draft, when it still is an inner point of its grid. */
  private ffPick(f: DeformFeature): { i: number; j: number } | null {
    const s = this.ffSel;
    if (!s || s.id !== f.id || (f.kind ?? "point") !== "freeform") return null;
    const [nu, nv] = gridOf(f.grid);
    return ffInner(s, nu, nv) ? { i: s.i, j: s.j } : null;
  }

  /**
   * Freeform (10c): the face's control points on the model (border ones greyed: they keep the edges in
   * place), the control net through the moved points, and a click picks a point for its arrow and fields.
   */
  private drawFreePoints() {
    const m = this.mode;
    if (m.kind !== "feature" || m.draft.type !== "deform" || m.draft.kind !== "freeform" || !m.draft.face) return;
    const f = m.draft;
    const fr = this.last?.frames[f.id];
    const [nu, nv] = gridOf(f.grid);
    if (!fr?.sp || fr.len?.[0] !== nu || fr.len?.[1] !== nv || fr.sp.length !== nu * nv) return;
    const sel = this.ffPick(f);
    const at = (i: number, j: number): V3 => { const [p] = fr.sp![j * nu + i]; const d = moveOf(f.moves, i, j); return [p[0] + d[0], p[1] + d[1], p[2] + d[2]]; };
    const net: number[] = [];
    const seg = (a: V3, b: V3) => net.push(...a, ...b);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      if (i + 1 < nu) seg(at(i, j), at(i + 1, j));
      if (j + 1 < nv) seg(at(i, j), at(i, j + 1));
    }
    this.lines(net, 0x7048e8, 1);
    const last = this.decor.children.at(-1);
    if (last) last.userData.freeNet = nu * nv;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const free = ffInner({ i, j }, nu, nv);
      const d = moveOf(f.moves, i, j);
      const moved = d.some(v => Math.abs(v) > 1e-9);
      const cur = !!sel && sel.i === i && sel.j === j;
      const dot = document.createElement("button");
      dot.className = `mc-handle ff-pt${free ? "" : " edge"}${moved ? " moved" : ""}${cur ? " cur" : ""}`;
      dot.dataset.ff = `${i},${j}`;
      dot.dataset.at = JSON.stringify(at(i, j));
      const label = t("Point {i}, {j}", { i: i + 1, j: j + 1 });
      if (!free) { dot.disabled = true; dot.title = `${label}: ${t("on the border, stays in place")}`; }
      else dot.title = `${label}: ${t("click to move it")}`;
      dot.setAttribute("aria-label", label);
      if (free) dot.setAttribute("aria-pressed", String(cur));
      dot.addEventListener("pointerdown", e => e.stopPropagation());
      dot.addEventListener("click", e => {
        e.stopPropagation();
        if (!free) return;
        this.ffSel = cur ? null : { id: f.id, i, j };
        this.renderPanel();
        this.drawDecor();
        $("#mc-layer").querySelector<HTMLElement>(`.ff-pt[data-ff="${i},${j}"]`)?.focus();
      });
      $("#mc-layer").appendChild(dot);
    }
    this.placeCallouts();
  }

  private drawThreads() {
    const m = this.mode;
    const end = this.doc.rollback ?? this.doc.features.length;
    const list = this.doc.features.slice(0, end).filter((f): f is ThreadFeature => f.type === "thread" && !f.suppressed);
    if (m.kind === "feature" && m.draft.type === "thread") { const i = list.findIndex(x => x.id === m.draft.id); if (i >= 0) list[i] = m.draft; else list.push(m.draft); }
    for (const f of list) {
      if (f.modelled) continue;
      const ed = f.edge ? this.edgeOf(f.edge) : null;
      const g = ed ? this.threadGeom(ed) : null;
      if (!g) continue;
      const L = f.upToEnd ? g.full : Math.min(f.length.v, g.full);
      const at = this.doc.features.findIndex(x => x.id === f.id);
      this.threadBag.push({ of: threadOwners(this.doc.features, f.edge!.faces), at: at >= 0 ? at : end, fixed: true,
        t: { c: g.c, ax: g.dir, r: g.r, d: f.diameter.v, L, pitch: f.pitch ?? Math.max(0.25, f.diameter.v * 0.15), internal: g.internal, both: true } });
    }
  }

  /** The cosmetic threads of the features drawn so far (`drawHoles`, `drawThreads`), before their copies are added. */
  private threadBag: OwnedThread<ViewThread>[] = [];

  /** Every cosmetic thread, those of pattern, mirror and body copies included: dashed rings and the thread's shading. */
  private drawThreadBag() {
    const own = this.threadBag;
    this.threadBag = [];
    if (!own.length) return;
    const m = this.mode, feats = [...this.doc.features];
    // The open pattern or mirror copies threads as it copies the holes.
    if (m.kind === "feature") { if (m.isNew) feats.splice(m.index, 0, m.draft); else feats[m.index] = m.draft; }
    if (m.kind === "feature" && m.isNew) for (const o of own) if (o.at >= m.index) o.at++;
    const walls = (this.host.viewer.parts[0]?.data.faces ?? []).filter(f => f.type === "cylinder" && f.axis && f.radius).map(f => ({ o: f.center, d: f.axis!, r: f.radius! }));
    const segs: number[] = [];
    // Outlined copies carry their threads too, before there is a wall to find them by.
    const f = m.kind === "feature" && isCopy(m.draft) && this.previewHow(m) === "quick" && !this.draftBuilding(m) ? m.draft : null, at = f && this.quickPlaces(f);
    const copies = f && at ? { ...this.last?.copies, [f.id]: { tf: at.map(q => q.m), of: f.copy === "bodies" ? [] : f.copy === "faces" ? [] : f.features.length ? f.features : ["*"], ...(f.copy === "faces" ? { faces: f.faces ?? [] } : {}) } } : this.last?.copies;
    for (const g of carryThreads(feats, own, copies, f && at ? undefined : onWall(walls))) {
      segs.push(...threadRings(g));
      if (g.L > 0) this.threadShade(g.c, g.ax, g.r, g.L, g.pitch, g.internal);
    }
    if (segs.length) { const before = this.decor.children.length; this.lines(segs, 0x2b8a3e, 1.6, true); for (const o of this.decor.children.slice(before)) { o.userData.thread = true; o.userData.rings = segs.length; } }
  }

  /** The outline of one thread feature's thread; empty for a modelled one or with its edge gone. */
  private threadLines(f: ThreadFeature): number[] {
    const ed = f.edge && !f.modelled ? this.edgeOf(f.edge) : null, g = ed ? this.threadGeom(ed) : null;
    return g ? threadRings({ c: g.c, ax: g.dir, d: f.diameter.v, L: f.upToEnd ? g.full : Math.min(f.length.v, g.full), both: true }) : [];
  }

  /** Diagonal stripes, one per tile: repeated a turn around by a pitch along, they read as a helix. */
  private static threadTex: THREE.CanvasTexture | null = null;

  /**
   * Shaded cosmetic thread (FR-FT-054, a CAD app's thread texture): a helically striped sleeve just off the
   * cylinder (inside it for a hole), from c along dir for length L.
   */
  private threadShade(c: V3, dir: V3, r: number, L: number, pitch: number, internal: boolean) {
    if (!(L > 0) || !(r > 0)) return;
    let base = ModelController.threadTex;
    if (!base) {
      const cv = document.createElement("canvas");
      cv.width = cv.height = 64;
      const g = cv.getContext("2d")!;
      g.strokeStyle = "rgba(20, 24, 32, 0.55)";
      g.lineWidth = 14;
      for (const k of [-1, 0, 1]) { g.beginPath(); g.moveTo(-8, 64 * k + 72); g.lineTo(72, 64 * k - 8); g.stroke(); }
      base = ModelController.threadTex = new THREE.CanvasTexture(cv);
      base.wrapS = base.wrapT = THREE.RepeatWrapping;
      base.colorSpace = THREE.SRGBColorSpace;
    }
    const tex = base.clone();
    tex.needsUpdate = true;
    tex.repeat.set(1, Math.min(L / pitch, 2000));
    const off = Math.max(r * 0.004, 0.005);
    const geo = new THREE.CylinderGeometry(r + (internal ? -off : off), r + (internal ? -off : off), L, 64, 1, true);
    geo.translate(0, L / 2, 0);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...dir).normalize());
    mesh.position.set(...c);
    mesh.renderOrder = 2300;
    mesh.userData.threadShade = true;
    this.decor.add(mesh);
  }

  private drawHoles() {
    const m = this.mode;
    const end = this.doc.rollback ?? this.doc.features.length;
    const list = this.doc.features.slice(0, end).filter((f): f is HoleFeature => f.type === "hole" && !f.suppressed);
    if (m.kind === "feature" && m.draft.type === "hole") { const i = list.findIndex(x => x.id === m.draft.id); if (i >= 0) list[i] = m.draft; else list.push(m.draft); }
    const marks: number[] = [];
    for (const h of list) {
      const fr = this.last?.frames[h.id];
      if (!fr) continue;
      const place = this.doc.features.findIndex(x => x.id === h.id), into = (h.flip ? fr.n : [-fr.n[0], -fr.n[1], -fr.n[2]]) as V3;
      const put = (c: V3, ax: V3, r: number, d: number, L: number, pitch: number) => this.threadBag.push({ of: [h.id], at: place >= 0 ? place : end, t: { c, ax, r, d, L, pitch, internal: true } });
      const at = (p: [number, number], dx: number, dy: number) => [0, 1, 2].map(i => fr.o[i] + fr.x[i] * (p[0] + dx) + fr.y[i] * (p[1] + dy));
      h.pts.forEach((p, i) => {
        // Advanced Hole: each tapped element's thread from its own depth down.
        const stack = h.kind === "captive" ? captiveStack(h) : h.kind === "adv" && h.near?.length ? { near: h.near, far: h.far } : null;
        if (stack) {
          const exits = holeExits(h), D = exits ? fr.len?.[i] ?? 1e5 : h.depth.v;
          let threads: ReturnType<typeof advProfile>["threads"] = [];
          try { threads = advProfile(stack.near, stack.far, D, exits).threads; } catch { /* the panel says what is wrong */ }
          const dir = into;
          for (const th of threads) {
            const o = at(p, 0, 0).map((x, k) => x + dir[k] * th.z0) as V3;
            put(o, dir, th.r, 2 * th.R, th.z1 - th.z0, th.pitch ?? Math.max(0.25, th.R * 0.3));
          }
        }
        if (h.kind === "tapped" && h.major && !h.threadMode) {
          const td = threadThrough(h) ? fr.len?.[i] ?? 0 : h.threadDepth?.v ?? (h.end === "through" ? 0 : h.depth.v);
          put(at(p, 0, 0) as V3, into, h.diameter.v / 2, h.major, td, h.pitch ?? Math.max(0.25, h.major * 0.15));
        }
        if (m.kind === "feature" && m.draft === h) {
          const c = Math.max(h.diameter.v * 0.8, 1.5);
          marks.push(...at(p, -c, 0), ...at(p, c, 0), ...at(p, 0, -c), ...at(p, 0, c));
        }
      });
      // Holes on other faces: their own point and normal from the rebuild; a tapped one gets its thread ring and shading.
      (fr.sp ?? []).forEach(([o, n]) => {
        const a: V3 = Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
        const xr = new THREE.Vector3(...a).cross(new THREE.Vector3(...n)).normalize(), yr = new THREE.Vector3(...n).cross(xr);
        const P = (dx: number, dy: number) => [0, 1, 2].map(k => o[k] + xr.getComponent(k) * dx + yr.getComponent(k) * dy);
        if (h.kind === "tapped" && h.major && !h.threadMode) {
          const td = h.threadDepth?.v ?? (h.end === "through" ? 0 : h.depth.v);
          put(o as V3, [-n[0], -n[1], -n[2]], h.diameter.v / 2, h.major, td, h.pitch ?? Math.max(0.25, h.major * 0.15));
        }
        if (m.kind === "feature" && m.draft === h) { const c = Math.max(h.diameter.v * 0.8, 1.5); marks.push(...P(-c, 0), ...P(c, 0), ...P(0, -c), ...P(0, c)); }
      });
    }
    if (marks.length) this.lines(marks, 0xf08c00, 2);
  }

  /** The selected plane, when its corners can be dragged, and the size it is dragged to. */
  private sized: SizedPlane | null = null;
  private resizing: { id: string; half: number } | null = null;

  /** Where and how big a plane is drawn, with its name: a standard plane's row or a plane feature's. */
  private planeOf(id: string): (SizedPlane & { name: string }) | null {
    const v = this.host.viewer, b = v.parts.length ? v.bounds : null, ok = !!b && !b.isEmpty();
    const s = ok ? Math.max(b!.getSize(new THREE.Vector3()).length() * 0.45, 20) : 60;
    if (id.startsWith("std:")) { const k = id.slice(4) as "XY" | "XZ" | "YZ", f = STD_FRAMES[k]; return f ? { id, frame: f, centre: new THREE.Vector3(), half: s, name: stdLabel(this.doc, k) } : null; }
    const f = this.store?.feature(id), fr = this.last?.frames[id];
    if (f?.type !== "plane" || !fr) return null;
    const c = ok ? b!.getCenter(new THREE.Vector3()) : new THREE.Vector3(), n = new THREE.Vector3(...fr.n);
    return { id, frame: fr, centre: c.clone().addScaledVector(n, new THREE.Vector3(...fr.o).sub(c).dot(n)), half: f.size ?? s, name: featureLabel(f.name) };
  }

  private drawPlanes(std: boolean) {
    const v = this.host.viewer;
    const b = v.parts.length ? v.bounds : null;
    const s = b && !b.isEmpty() ? Math.max(b.getSize(new THREE.Vector3()).length() * 0.45, 20) : 60;
    const m = this.mode;
    const square = (f: Frame, color: number, ref: PlaneRef, opacity: number, pick: boolean, centre?: THREE.Vector3, depth = false, name?: string, half = s) => {
      const art = planeArt(v, f, { centre: centre ?? new THREE.Vector3(...f.o), half: [half, half], color, opacity, depth, name, width: name && !std ? 2 : 1.2 });
      art.userData.planeArt = true;
      this.decor.add(art);
      const mesh = art.children[0] as THREE.Mesh;
      if (pick) { mesh.userData.ref = ref; this.planeMeshes.push(mesh); }
    };
    // Standard planes: always while picking a plane; otherwise unless hidden, fainter, and clickable (context bar).
    const colors = { XY: 0x2f6fed, XZ: 0x2f9e44, YZ: 0xe8590c };
    // A command that can take a plane keeps them in reach.
    const placed = m.kind === "feature" && m.draft.type === "hole" && !!(m.draft.plane || m.draft.sketch) && m.focus !== "hplane" && m.focus !== "hupto";
    const wanted = m.kind === "feature" && !placed && this.takesPlane(m.draft, m.focus);
    // a result plot is read by its colours: planes stay off it unless they are being picked or are selected
    const plot = !std && !!this.simHook?.plotting();
    for (const k of ["XY", "XZ", "YZ"] as const) {
      const sel = this.selected === `std:${k}`;
      if (std || sel || (!plot && viewItemShown("planes") && (this.stdOn(k) || (wanted && !this.doc.stdHidden?.includes(k))))) square(STD_FRAMES[k], sel ? 0xf08c00 : colors[k], { std: k }, std ? 0.12 : sel ? 0.14 : 0.05, true, undefined, !std && !sel, std || sel ? stdLabel(this.doc, k) : undefined);
    }
    // Reference planes, centred where the model's centre projects onto them.
    const centre = b && !b.isEmpty() ? b.getCenter(new THREE.Vector3()) : new THREE.Vector3();
    const onPlane = (f: Frame) => { const n = new THREE.Vector3(...f.n); return centre.clone().addScaledVector(n, new THREE.Vector3(...f.o).sub(centre).dot(n)); };
    const end = this.doc.rollback ?? this.doc.features.length;
    const draftId = m.kind === "feature" && m.draft.type === "plane" ? m.draft.id : null;
    this.doc.features.slice(0, end).forEach(f => {
      if (f.type !== "plane" || f.suppressed || (f.hidden && this.selected !== f.id) || f.id === draftId || (!std && (plot || !viewItemShown("planes")) && this.selected !== f.id)) return;
      const fr = this.last?.frames[f.id];
      if (!fr) return;
      const sel = this.selected === f.id, at = onPlane(fr), half = this.resizing?.id === f.id ? this.resizing.half : f.size ?? s;
      square(fr, sel ? PLANE_COLORS.on : PLANE_COLORS.other, { plane: f.id }, sel ? 0.16 : 0.08, true, at, false, sel || std ? featureLabel(f.name) : undefined, half);
      // The selected plane's corners resize it.
      if (sel && m.kind === "none") { this.sized = { id: f.id, frame: fr, centre: at, half }; const c = cornerArt(this.sized); this.decor.add(c); }
    });
    if (draftId && m.kind === "feature") {
      const fr = this.last?.frames[draftId], f = m.draft as PlaneFeature;
      if (fr) {
        const at = onPlane(fr);
        square(fr, PLANE_COLORS.on, { plane: draftId }, 0.18, false, at, false, featureLabel(f.name), f.size ?? s);
        // The other planes of Number of planes, at equal steps.
        if (m.isNew && f.mode === "offset") for (let k = 2; k <= Math.min(this.planeCount, 40); k++) square(fr, PLANE_COLORS.on, { plane: draftId }, 0.05, false, at.clone().addScaledVector(new THREE.Vector3(...fr.n), (f.flip ? -1 : 1) * f.offset.v * (k - 1)));
      }
    }
    // Coordinate systems: a red/green/blue triad.
    const openCs = m.kind === "feature" && m.draft.type === "csys" ? m.draft.id : null;
    const css = this.doc.features.slice(0, end).filter(f => f.type === "csys" && !f.suppressed && ((viewItemShown("csys") && !f.hidden) || this.selected === f.id) && f.id !== openCs).map(f => f.id);
    if (openCs) css.push(openCs);
    for (const id of css) {
      const fr = this.last?.frames[id];
      if (!fr) continue;
      const o = new THREE.Vector3(...fr.o);
      const k = this.host.viewer.pxWorld(o) * (id === openCs || this.selected === id ? 60 : 45);
      ([[fr.x, 0xe03131], [fr.y, 0x2f9e44], [fr.n, 0x1c7ed6]] as [V3, number][]).forEach(([d, col]) => this.lines([...o.toArray(), ...o.clone().addScaledVector(new THREE.Vector3(...d), k).toArray()], col, id === openCs || this.selected === id ? 3 : 2));
    }
    // Reference axes (dash-dot lines through the model) and points (small crosses).
    const open = m.kind === "feature" && (m.draft.type === "axis" || m.draft.type === "point") ? m.draft.id : null;
    const list = this.doc.features.slice(0, end).filter(f => (f.type === "axis" || f.type === "point") && !f.suppressed && ((viewItemShown(f.type === "axis" ? "axes" : "points") && !f.hidden) || this.selected === f.id) && f.id !== open);
    if (open) list.push(m.kind === "feature" ? m.draft : list[0]);
    for (const f of list) {
      const fr = this.last?.frames[f.id];
      if (!fr) continue;
      const col = f.id === open || this.selected === f.id ? 0xf08c00 : 0x7c8594;
      const o = new THREE.Vector3(...fr.o);
      if (f.type === "axis") {
        const n = new THREE.Vector3(...fr.n);
        const c = o.clone().addScaledVector(n, centre.clone().sub(o).dot(n));
        const a = c.clone().addScaledVector(n, -s * 1.1), z = c.clone().addScaledVector(n, s * 1.1);
        this.lines([...a.toArray(), ...z.toArray()], col, f.id === open ? 2.4 : 1.6, true);
      } else {
        const k = this.host.viewer.pxWorld(o) * 7;
        const pos: number[] = [];
        for (const d of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) pos.push(...o.clone().addScaledVector(new THREE.Vector3(...d), -k).toArray(), ...o.clone().addScaledVector(new THREE.Vector3(...d), k).toArray());
        this.lines(pos, col, 2.2);
      }
    }
  }

  // ---------- extrude depth arrow (FR-FT-017, FR-UI-027) ----------

  /** The extrude or revolve being edited, or the one selected in the tree (dragging it edits it at once). */
  private arrowFeature(): ExtrudeFeature | RevolveFeature | EndCapFeature | GussetFeature | SmFlangeFeature | SmHemFeature | SmBaseFeature | FlexFeature | DeformFeature | LinearPatternFeature | PlaneFeature | null {
    const m = this.mode;
    // Sheet metal flanges show their arrow while folded only (the flat pattern hides where the flange stands).
    const folded = () => !this.doc.features.some(x => x.type === "smflat" && !x.suppressed);
    const ok = (f: Feature | undefined): f is ExtrudeFeature | RevolveFeature | EndCapFeature | GussetFeature | SmFlangeFeature | SmHemFeature | SmBaseFeature | FlexFeature | DeformFeature | PlaneFeature => (f?.type === "plane" && planeItems(f).some(x => x.how === "offset")) || f?.type === "revolve" || (f?.type === "extrude" && (f.end === "blind" || f.end === "mid" || dir2Blind(f)))
      || (f?.type === "endcap" && f.faces.length > 0) || (f?.type === "gusset" && !!f.face1 && !!f.face2) || ((f?.type === "smflange" || f?.type === "smhem") && f.edges.length > 0 && folded() && !(f.type === "smflange" && f.end === "vertex"))
      || (f?.type === "smbase" && folded() && this.smOpenBase(f))
      || (f?.type === "flex" && (this.last?.frames[f.id]?.len?.length ?? 0) >= 6)
      || (f?.type === "deform" && (f.kind ?? "point") === "point" && !!f.face && !!this.last?.frames[f.id])
      || (f?.type === "deform" && f.kind === "freeform" && this.mode.kind === "feature" && !!this.ffPick(f) && !!this.last?.frames[f.id]?.sp);
    // A linear pattern shows its direction arrows while its panel is open (drag = spacing, click = reverse).
    if (m.kind === "feature" && m.draft.type === "lpattern") return this.last?.spots?.[m.draft.id]?.some(x => x.key === "@1") ? m.draft : null;
    if (m.kind === "feature") return ok(m.draft) ? m.draft : null;
    // A part that was closed or handed back to its assembly has no store; its last selection must not draw (exam bug 40).
    if (m.kind !== "none" || !this.selected || !this.store) return null;
    const f = this.store.feature(this.selected);
    const st = this.last?.statuses.find(x => x.id === f?.id);
    const end = this.doc.rollback ?? this.doc.features.length;
    const i = this.doc.features.findIndex(x => x.id === f?.id);
    return ok(f) && !f.suppressed && st?.ok && i < end ? f : null;
  }

  private drawArrow() {
    // While dragging, the redrawn arrows keep the one in use (a gusset has two).
    const using = this.arrowDrag?.key;
    this.drawArrows();
    if (using) this.arrow = this.arrows.find(a => a.key === using) ?? this.arrow;
  }

  private drawArrows() {
    this.arrow = null;
    this.arrows = [];
    const f = this.arrowFeature();
    if (!f) { this.drawPushArrow(); return; }
    if (f.type === "endcap") { this.drawCapArrow(f); return; }
    if (f.type === "gusset") { this.drawGussetArrows(f); return; }
    if (f.type === "smflange" || f.type === "smhem") { this.drawFlangeArrow(f); return; }
    if (f.type === "smbase") { this.drawBaseArrow(f); return; }
    if (f.type === "flex") { this.drawFlexArrows(f); return; }
    if (f.type === "plane") { this.drawPlaneArrow(f); return; }
    if (f.type === "deform" && f.kind === "freeform") {
      // The picked control point moves along the face's normal there; X/Y/Z moves stay in the panel.
      const s = this.ffPick(f)!, fr = this.last!.frames[f.id];
      const [nu] = gridOf(f.grid);
      const sp = fr.sp![s.j * nu + s.i];
      if (!sp) return;
      const n = new THREE.Vector3(...sp[1]).normalize(), d = new THREE.Vector3(...moveOf(f.moves, s.i, s.j));
      const along = d.dot(n);
      const base = new THREE.Vector3(...sp[0]).add(d).addScaledVector(n, -along);
      this.placeArrow(base, n, along, false, "ffn");
      this.handleLabel(f.id, "ffn", t("Drag the arrow to move the point; click to type it"));
      return;
    }
    if (f.type === "deform") {
      const fr = this.last!.frames[f.id];
      this.placeArrow(new THREE.Vector3(...fr.o), new THREE.Vector3(...fr.n), f.distance.v, false, "distance");
      this.handleLabel(f.id, "distance", t("Drag the arrow to change the distance; click to type it"));
      return;
    }
    if (f.type === "lpattern") { this.drawPatternArrows(f); return; }
    const sk = this.store!.feature(f.sketch);
    if (sk?.type !== "sketch") return;
    const fr = this.frameOf(sk);
    const pts = sk.ents.filter(e => e.t === "point") as { x: number; y: number }[];
    if (!pts.length) return;
    const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length, cy = pts.reduce((a, p) => a + p.y, 0) / pts.length;
    const W = (x: number, y: number) => new THREE.Vector3(...fr.o).addScaledVector(new THREE.Vector3(...fr.x), x).addScaledVector(new THREE.Vector3(...fr.y), y);
    const base = W(cx, cy);
    if (f.type === "revolve") { if (f.end !== "upto") this.drawAngleHandle(f, sk, W); return; }
    if (f.start === "offset") base.addScaledVector(new THREE.Vector3(...fr.n), (f.startOffset?.v ?? 0) * (f.startReverse ? -1 : 1));
    const dir = new THREE.Vector3(...fr.n).multiplyScalar((f.op === "cut" ? -1 : 1) * (f.flip ? -1 : 1));
    const mid = f.end === "mid";
    if (f.end === "blind" || mid) {
      this.placeArrow(base.clone(), dir.clone(), f.depth.v, mid, "depth");
      this.handleLabel(f.id, "depth", t("Drag the arrow to change the depth; click to type it"));
    }
    // Direction 2 (FR-FT-011): its own arrow the other way, as a CAD app shows one per direction.
    if (dir2Blind(f)) {
      this.placeArrow(base.clone(), dir.clone().negate(), f.depth2!.v, false, "depth2");
      this.handleLabel(f.id, "depth2", t("Drag the arrow to change the depth in direction 2; click to type it"));
    }
  }

  /** The distance arrow of a plane: from the reference it is offset from to the plane. */
  private drawPlaneArrow(f: PlaneFeature) {
    const it = planeItems(f).find(x => x.how === "offset"), g = it && this.planeItemGeo(it), pl = this.planeOf(f.id);
    if (!it || g?.k !== "plane") return;
    const dir = new THREE.Vector3(...g.n).normalize().multiplyScalar(it.flip ? -1 : 1), v = this.host.viewer;
    const c = pl?.centre ?? (v.parts.length && !v.bounds.isEmpty() ? v.bounds.getCenter(new THREE.Vector3()) : new THREE.Vector3());
    const base = c.clone().addScaledVector(dir, new THREE.Vector3(...g.p).sub(c).dot(dir));
    this.placeArrow(base, dir, f.offset.v, false, "offset");
    this.handleLabel(f.id, "offset", t("Drag the arrow to change the distance; click to type it"));
  }

  /** The thickness arrow of an end cap (FR-FT-121): from the first capped face, outwards (or into the member). */
  private drawCapArrow(f: EndCapFeature) {
    const data = this.host.viewer.parts[0]?.data, names = this.last?.faceNames, out = capDir(f) === "out";
    // Inward / internal caps sit inside the old end: the arrow runs from the plate's outer face into the member.
    const ref = out ? f.faces[0] : { name: `${f.id}:c0:start` };
    if (!data || !names || !ref) return;
    let best = -1, bd = Infinity;
    names.forEach((n, i) => {
      const fi = data.faces[i];
      if (n !== ref.name || fi?.type !== "plane" || !fi.normal) return;
      const d = ref.hint ? Math.hypot(fi.center[0] - ref.hint[0], fi.center[1] - ref.hint[1], fi.center[2] - ref.hint[2]) : 0;
      if (d < bd) { bd = d; best = i; }
    });
    if (best < 0) return;
    const fi = data.faces[best];
    const base = new THREE.Vector3(...fi.center);
    const dir = new THREE.Vector3(...fi.normal!).normalize().multiplyScalar(out ? 1 : -1);
    this.placeArrow(base, dir, f.thickness.v, false, "thickness");
    this.handleLabel(f.id, "thickness", t("Drag the arrow to change the thickness; click to type it"));
  }

  /** A base flange drawn from an open sketch (its lines become walls), not a closed plate. */
  private smOpenBase(f: SmBaseFeature) {
    const sk = this.store?.feature(f.sketch);
    return sk?.type === "sketch" && !!sketchProfile(sk).error;
  }

  /** The depth arrow of a base flange from an open profile (FR-FT-120): from the sketch along its normal, as an extrude's. */
  private drawBaseArrow(f: SmBaseFeature) {
    const sk = this.store!.feature(f.sketch);
    if (sk?.type !== "sketch") return;
    const fr = this.frameOf(sk);
    const pts = sk.ents.filter(e => e.t === "point") as { x: number; y: number }[];
    if (!pts.length) return;
    const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length, cy = pts.reduce((a, p) => a + p.y, 0) / pts.length;
    const base = new THREE.Vector3(...fr.o).addScaledVector(new THREE.Vector3(...fr.x), cx).addScaledVector(new THREE.Vector3(...fr.y), cy);
    const dir = new THREE.Vector3(...fr.n).multiplyScalar(f.flip && !f.mid ? -1 : 1);
    this.placeArrow(base, dir, f.depth.v, !!f.mid, "depth");
    this.handleLabel(f.id, "depth", t("Drag the arrow to change the depth; click to type it"));
  }

  /** The length arrow of an edge flange or a hem (FR-FT-120): at the tip of its first flange, pointing away from the bend. */
  private drawFlangeArrow(f: SmFlangeFeature | SmHemFeature) {
    const st = this.last?.sheet;
    const p = st?.panels.find(x => x.id === `${f.id}:p0`);
    const tip = p?.outer.find(s => s.ent === "tip"), att = p?.outer.find(s => s.ent === "att");
    if (!st || !p || tip?.kind !== "line" || att?.kind !== "line") return;
    const mid = (s: { a: [number, number]; b: [number, number] }): [number, number] => [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2];
    const m1 = mid(tip), m0 = mid(att), l = Math.hypot(m1[0] - m0[0], m1[1] - m0[1]);
    if (!(l > 1e-9)) return;
    const end = new THREE.Vector3(...smApply(p.M, [m1[0], m1[1], st.T / 2]));
    const dir = new THREE.Vector3(...smApplyDir(p.M, [(m1[0] - m0[0]) / l, (m1[1] - m0[1]) / l, 0])).normalize();
    // The arrow's tip sits on the flange's tip at the current length; dragging moves the tip with the pointer.
    this.placeArrow(end.clone().addScaledVector(dir, -f.length.v), dir, f.length.v, false, "length");
    this.handleLabel(f.id, "length", t("Drag the arrow to change the flange length; click to type it"));
  }

  /** The leg arrows of a gusset (FR-FT-121): from the inner corner along each supporting face. */
  private drawGussetArrows(f: GussetFeature) {
    const data = this.host.viewer.parts[0]?.data, names = this.last?.faceNames;
    if (!data || !names) return;
    const faceOf = (name: string) => { const i = names.indexOf(name); const fi = i >= 0 ? data.faces[i] : undefined; return fi?.type === "plane" && fi.normal ? fi : null; };
    // The plate's faces lying on face 1 and face 2 (their normals point away from those faces).
    const on1 = faceOf(`${f.id}:on1`), on2 = faceOf(`${f.id}:on2`);
    if (!on1 || !on2) return;
    const n1 = new THREE.Vector3(...on1.normal!).negate(), n2 = new THREE.Vector3(...on2.normal!).negate();
    const L = n1.clone().cross(n2);
    if (L.length() < 1e-6) return;
    L.normalize();
    const leg = (n: THREE.Vector3, other: THREE.Vector3) => { const d = L.clone().cross(n).normalize(); return d.dot(other) < 0 ? d.negate() : d; };
    const u1 = leg(n1, n2), u2 = leg(n2, n1);
    const c = Math.min(f.chamfer?.v ?? 0, Math.min(f.d1.v, f.d2.v) * 0.9);
    // Each face runs from the chamfer (or the corner) to the leg's end along its leg: its centre is half way.
    const P = new THREE.Vector3(...on1.center).addScaledVector(u1, -(c + f.d1.v) / 2);
    const P2 = new THREE.Vector3(...on2.center).addScaledVector(u2, -(c + f.d2.v) / 2);
    P.add(P2).multiplyScalar(0.5);
    this.placeArrow(P.clone(), u1, f.d1.v, false, "d1");
    this.handleLabel(f.id, "d1", t("Drag the arrow to change the length along face 1; click to type it"));
    this.placeArrow(P.clone(), u2, f.d2.v, false, "d2");
    this.handleLabel(f.id, "d2", t("Drag the arrow to change the length along face 2; click to type it"));
  }

  /** Flex (FR-FT-105): an arrow on each trim plane, from the bodies' end inwards, dragging its offset. */
  private drawFlexArrows(f: FlexFeature) {
    const fr = this.last?.frames[f.id];
    if (!fr?.len || fr.len.length < 6) return;
    const o = new THREE.Vector3(...fr.o), n = new THREE.Vector3(...fr.n);
    this.placeArrow(o.clone().addScaledVector(n, fr.len[4]), n.clone(), f.trim1?.v ?? 0, false, "trim1");
    this.handleLabel(f.id, "trim1", t("Drag the arrow to move trim plane 1; click to type it"));
    this.placeArrow(o.clone().addScaledVector(n, fr.len[5]), n.clone().negate(), f.trim2?.v ?? 0, false, "trim2");
    this.handleLabel(f.id, "trim2", t("Drag the arrow to move trim plane 2; click to type it"));
    // Triad handles (a CAD app drags the triad): one short arrow per world axis from the triad's point.
    if (this.mode.kind !== "feature") return;
    const at = f.origin ?? fr.o;
    (["x", "y", "z"] as const).forEach((c, i) => {
      const dir = new THREE.Vector3(i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0);
      this.placeArrow(o.clone().addScaledVector(dir, -at[i]), dir, at[i], false, `o${c}`);
    });
  }

  /** A straight drag arrow from `base` along `dir`, its tip at `value` (Mid plane: half of it), dragging the number `key`. */
  /**
   * Linear pattern direction arrows (FR-FT-070), as other CAD apps show them: one per direction from the seed's
   * centre to the first copy (to the last one for Up to distance). Drag one to change the spacing, click it to
   * reverse that direction; the label opens the spacing in the panel.
   */
  private drawPatternArrows(f: LinearPatternFeature) {
    const spots = this.last?.spots?.[f.id] ?? [];
    for (const k of [1, 2] as const) {
      const s = spots.find(x => x.key === `@${k}`);
      if (!s?.d) continue;
      const key = k === 1 ? "spacing" : "spacing2";
      const sp = (k === 1 ? f.spacing : f.spacing2)?.v ?? 0;
      const upTo = k === 1 ? f.upTo : f.upTo2;
      // Up to reference: the spacing follows the reference, so the arrow points to the first copy.
      const first = upTo ? spots.find(x => x.key === (f.dir2 ? (k === 1 ? "1,0" : "0,1") : "1")) : null;
      const value = first ? new THREE.Vector3(...first.p).distanceTo(new THREE.Vector3(...s.p)) : sp;
      this.placeArrow(new THREE.Vector3(...s.p), new THREE.Vector3(...s.d).normalize(), value, false, key);
      if (!upTo) this.handleLabel(f.id, key, t("Drag to change the spacing; click the arrow to reverse the direction."));
    }
    this.sizeArrow();
  }

  private placeArrow(base: THREE.Vector3, dir: THREE.Vector3, value: number, mid: boolean, key: string) {
    const obj = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0xf08c00, depthTest: false, transparent: true });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 10).translate(0, 0.5, 0), mat);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.5, 18).translate(0, 1.25, 0), mat);
    const pick = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 1.6, 8).translate(0, 0.8, 0), new THREE.MeshBasicMaterial({ visible: false }));
    obj.add(shaft, head, pick);
    obj.position.copy(base).addScaledVector(dir, mid ? value / 2 : value);
    obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    obj.renderOrder = shaft.renderOrder = head.renderOrder = 2600;
    this.decor.add(obj);
    this.arrow = { obj, pick, base, dir, scale: 1, mid, key };
    this.arrows.push(this.arrow);
  }

  private handleLabel(id: string, num: string, title: string) {
    const label = document.createElement("button");
    label.className = "mc-handle";
    label.title = title;
    label.addEventListener("click", () => {
      if (this.mode.kind !== "feature") this.editFeature(id);
      setTimeout(() => ($("#mc-pm").querySelector<HTMLInputElement>(`input[data-num=${num}], input[data-k=${num}]`))?.focus(), 0);
    });
    $("#mc-layer").appendChild(label);
    const a = this.arrows.at(-1);
    if (a) a.label = label;
    this.sizeArrow();
  }

  /** Revolve angle handle (FR-FT-030): an arc swept about the axis through the profile's centre, with a grip at the end angle. */
  private drawAngleHandle(f: RevolveFeature, sk: SketchFeature, W: (x: number, y: number) => THREE.Vector3) {
    const seg = this.revAxisLine(f);
    if (!seg) return;
    const A = new THREE.Vector3(...seg[0]), u = new THREE.Vector3(...seg[1]).sub(A);
    if (u.length() < 1e-9) return;
    u.normalize().multiplyScalar(f.flip ? -1 : 1);
    // Profile centre: the points of the sketch other than the axis's own.
    const ax = f.axis ? sk.ents.find(e => e.id === f.axis) : undefined;
    const ae = ax?.t === "line" ? [ax.a, ax.b] : [];
    const pts = sk.ents.filter(e => e.t === "point" && !ae.includes(e.id)) as { x: number; y: number }[];
    if (!pts.length) return;
    const P = W(pts.reduce((a, p) => a + p.x, 0) / pts.length, pts.reduce((a, p) => a + p.y, 0) / pts.length);
    const c = A.clone().addScaledVector(u, P.clone().sub(A).dot(u));
    const r = P.clone().sub(c);
    if (r.length() < 1e-6) return;
    const mat = new THREE.MeshBasicMaterial({ color: 0xf08c00, depthTest: false, transparent: true });
    const arc = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xf08c00, depthTest: false, transparent: true }));
    arc.renderOrder = 2600;
    const head = new THREE.Group();
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.5, 18).translate(0, 0.25, 0), mat);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 10), mat);
    const pick = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
    cone.renderOrder = ball.renderOrder = 2600;
    head.add(cone, ball, pick);
    const obj = new THREE.Group();
    obj.add(arc, head);
    this.decor.add(obj);
    this.arrow = { obj, pick, base: c, dir: u, scale: 1, mid: !!f.mid, key: "angle", ang: { c, u, r, arc, head } };
    this.arrows.push(this.arrow);
    this.placeAngle(f.angle.v);
    this.handleLabel(f.id, "angle", t("Drag the handle to change the angle; click to type it"));
  }

  /** Moves the angle handle's arc and grip to a revolve angle (half of it each way for Mid plane). */
  private placeAngle(angle: number) {
    const a = this.arrow?.ang;
    if (!a) return;
    const from = this.arrow!.mid ? -angle / 2 : 0, to = this.arrow!.mid ? angle / 2 : angle;
    const at = (q: number) => a.c.clone().add(a.r.clone().applyAxisAngle(a.u, q));
    const n = Math.max(8, Math.ceil(((to - from) * 48) / Math.PI));
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= n; i++) pts.push(at(from + ((to - from) * i) / n));
    a.arc.geometry.dispose();
    a.arc.geometry = new THREE.BufferGeometry().setFromPoints(pts);
    a.head.position.copy(at(to));
    // The cone points along the sweep (the tangent at the end).
    a.head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.u.clone().cross(a.r.clone().applyAxisAngle(a.u, to)).normalize());
  }

  /** Signed angle of the pointer about the revolve axis, from the radius at 0°. */
  private pointerAngle(e: PointerEvent) {
    const a = this.arrow!.ang!;
    const ray = this.ray(e).ray;
    const den = ray.direction.dot(a.u);
    let q: THREE.Vector3;
    if (Math.abs(den) > 1e-6) q = ray.origin.clone().addScaledVector(ray.direction, a.c.clone().sub(ray.origin).dot(a.u) / den).sub(a.c);
    else q = ray.closestPointToPoint(a.c, new THREE.Vector3()).sub(a.c);
    q.addScaledVector(a.u, -q.dot(a.u));
    const x = a.r.clone().normalize(), y = a.u.clone().cross(x);
    return Math.atan2(q.dot(y), q.dot(x));
  }

  /** Keeps the arrow a constant size on screen and its value label beside the tip. */
  private sizeArrow() {
    const v = this.host.viewer;
    const f = this.arrowFeature();
    for (const a of this.arrows) {
    const holder = a.ang ? a.ang.head : a.obj;
    const px = v.pxWorld(holder.position);
    a.scale = px * 70;
    holder.scale.setScalar(a.scale);
    const label = a.label;
    if (label && f) {
      const tip = a.ang ? a.ang.head.position.clone().add(a.ang.head.position.clone().sub(a.ang.c).setLength(a.scale * 0.9)) : a.obj.position.clone().addScaledVector(a.dir, a.scale * 1.5);
      const s = tip.clone().project(v.camera);
      // An arrow pointing left on screen gets its label on the left of the tip, so it never covers the shaft.
      const b = (a.ang ? a.ang.c : a.obj.position).clone().project(v.camera);
      label.classList.toggle("left", s.x < b.x);
      label.style.left = `${((s.x + 1) / 2) * v.size.x}px`;
      label.style.top = `${((1 - s.y) / 2) * v.size.y}px`;
      const val = a.key === "ffn" && f.type === "deform" ? this.ffAlong(f) : (f as unknown as Record<string, Num | undefined>)[a.key]?.v ?? 0;
      label.textContent = a.key === "angle" ? `${trimNum((val * 180) / Math.PI, 2)}°`
        : `${trimNum(val * UNITS[units.current].f, units.decimals ?? this.doc.units.decimals)} ${units.current}`;
    }
    }
  }

  private ray(e: PointerEvent) {
    const v = this.host.viewer, r = v.renderer.domElement.getBoundingClientRect();
    const rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), v.camera);
    return rc;
  }

  /** Whether the pointer is on a drag arrow; the one hit becomes the arrow in use. */
  private arrowHit(e: PointerEvent) {
    if (this.host.forced?.()) return false;
    const ray = this.ray(e);
    for (const a of this.arrows) {
      // Ctrl/Meta+click adds to the selection: the push arrow on a picked face must not take it.
      if (a.key === "push" && this.mode.kind === "none" && (e.ctrlKey || e.metaKey)) continue;
      a.obj.updateMatrixWorld(true);
      if (ray.intersectObject(a.pick, false).length) { this.arrow = a; return true; }
    }
    return false;
  }

  /** Distance along the arrow's axis to the point nearest the pointer's ray. */
  private axisParam(e: PointerEvent) {
    const a = this.arrow!;
    const ray = this.ray(e).ray;
    const w0 = a.base.clone().sub(ray.origin);
    const b = a.dir.dot(ray.direction), d = a.dir.dot(w0), ee = ray.direction.dot(w0);
    const den = 1 - b * b;
    return Math.abs(den) < 1e-9 ? 0 : (b * ee - d) / den;
  }

  /** Push/pull arrow (gap list M1): on the flat face picked in Smart measure, or the one a push/pull drag is moving. */
  private drawPushArrow() {
    const m = this.mode;
    if (m.kind === "feature" && m.instant && m.draft.type === "moveface" && this.pushAt) {
      const v = (m.draft.flip ? -1 : 1) * m.draft.distance.v;
      this.placeArrow(this.pushAt.base, this.pushAt.dir, v, false, "push");
      this.sizeArrow();
      if (this.arrowDrag?.key === "push" && v) this.showPushValue(v);
      return;
    }
    if (m.kind !== "none" || this.pushFace == null || !this.last || this.multi) return;
    const part = this.host.viewer.parts[0], face = part?.data.faces[this.pushFace];
    if (!part || face?.type !== "plane" || !face.normal || !this.last.faceNames[this.pushFace]) { this.pushFace = null; return; }
    const v = this.host.viewer;
    this.placeArrow(v.toWorld(part, new THREE.Vector3(...face.center)), v.dirToWorld(part, face.normal).normalize(), 0, false, "push");
    this.sizeArrow();
  }

  /** Starts a push/pull: a new Move Face of the picked face, built live while the arrow is dragged, added on release. */
  private startPushDrag(e: PointerEvent) {
    const fid = this.pushFace, a = this.arrow;
    if (fid == null || !a || !this.store) return;
    const ref = this.faceRef(fid);
    if (!ref) return;
    const d = this.doc, end = d.rollback ?? d.features.length;
    const draft: MoveFaceFeature = { id: uid("f_"), type: "moveface", name: nextName(d, "moveface"), faces: [ref], distance: { v: 0 } };
    this.pushAt = { base: a.base.clone(), dir: a.dir.clone() };
    this.pushFace = null;
    this.hideShortcutBar();
    this.activeCmd = null;
    this.mode = { kind: "feature", draft, index: d.features[end - 1]?.type === "smflat" ? end - 1 : end, isNew: true, instant: true };
    this.arrowDrag = { start: this.axisParam(e), depth: 0, moved: false, key: "push" };
    this.renderAll();
    this.arrow = this.arrows.find(x => x.key === "push") ?? this.arrow;
    const canvas = this.host.viewer.renderer.domElement;
    canvas.style.cursor = "grabbing";
    try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic event */ }
  }

  /** Push/pull drag: the signed distance along the face normal, out (pull) or in (push). */
  private movePush(e: PointerEvent, f: MoveFaceFeature, d: NonNullable<typeof this.arrowDrag>) {
    const a = this.arrow!;
    let v = d.depth + (this.axisParam(e) - d.start);
    const px = this.host.viewer.pxWorld(a.obj.position) * (e.shiftKey ? 1 : 6);
    const step = 10 ** Math.floor(Math.log10(Math.max(px, 1e-6)));
    const fu = UNITS[units.current].f;
    v = (Math.round((v * fu) / step) * step) / fu;
    if (Math.abs(v) < 1e-9) return;
    const cur = (f.flip ? -1 : 1) * f.distance.v;
    if (Math.abs(v - cur) < 1e-12) return;
    d.moved = true;
    f.distance = { v: Math.abs(v) };
    if (v < 0) f.flip = true; else delete f.flip;
    a.obj.position.copy(a.base).addScaledVector(a.dir, v);
    this.sizeArrow();
    this.showPushValue(v);
    // The panel's Distance follows the drag.
    const inp = document.querySelector<HTMLInputElement>('#mc-pm input[data-num="distance"]');
    if (inp && document.activeElement !== inp) inp.value = trimNum(Math.abs(v) * UNITS[units.current].f, 6);
    void this.rebuild();
  }

  /** The signed distance beside the push/pull arrow while it is dragged (drawn again after every rebuild clears the layer). */
  private showPushValue(v: number) {
    const a = this.arrow;
    if (!a) return;
    const fu = UNITS[units.current].f;
    const label = this.pushLabel();
    label.textContent = `${v < 0 ? "−" : ""}${trimNum(Math.abs(v) * fu, units.decimals ?? this.doc.units.decimals)} ${units.current}`;
    const s = a.obj.position.clone().addScaledVector(a.dir, a.scale * 1.5).project(this.host.viewer.camera);
    label.style.left = `${((s.x + 1) / 2) * this.host.viewer.size.x}px`;
    label.style.top = `${((1 - s.y) / 2) * this.host.viewer.size.y}px`;
  }

  /** The distance label beside the push/pull arrow while it is dragged. */
  private pushLabel(): HTMLElement {
    let el = document.getElementById("mc-pushval");
    if (!el) { el = document.createElement("span"); el.id = "mc-pushval"; el.className = "mc-handle"; $("#mc-layer").append(el); }
    return el;
  }

  /**
   * Ctrl+drag on a shown plane with no part in front makes a plane offset from it, as in other CAD apps: the Plane
   * command opens with the offset following the pointer and stays open for the value. A Ctrl+click is an ordinary one.
   */
  private planeDragStart(e: PointerEvent): boolean {
    const v = this.host.viewer, canvas = v.renderer.domElement;
    if (!this.store || e.target !== canvas || (this.host.measureTool?.() ?? "select") !== "select" || this.host.forced?.()) return false;
    const rayAt = (q: PointerEvent) => {
      const r = canvas.getBoundingClientRect(), rc = new THREE.Raycaster();
      rc.setFromCamera(new THREE.Vector2(((q.clientX - r.left) / r.width) * 2 - 1, -((q.clientY - r.top) / r.height) * 2 + 1), v.camera);
      return rc;
    };
    const r = canvas.getBoundingClientRect();
    if (v.pickMeshes(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1))) return false;
    const hit = rayAt(e).intersectObjects(this.planeMeshes.filter(x => x.visible), false)[0];
    const ref = hit?.object.userData.ref as PlaneRef | undefined;
    const row = ref && "std" in ref ? `std:${ref.std}` : ref && "plane" in ref ? ref.plane : null;
    const fr = row && this.last ? ("std" in ref! ? STD_FRAMES[(ref as { std: "XY" | "XZ" | "YZ" }).std].n : this.last.frames[row]?.n) : null;
    if (!hit || !row || !fr) return false;
    const n = new THREE.Vector3(...fr), p0 = hit.point.clone();
    let on = false;
    const move = (q: PointerEvent) => {
      if (!on) {
        if (Math.hypot(q.clientX - e.clientX, q.clientY - e.clientY) < 5) return;
        on = true;
        this.selected = row;
        this.startFeature("plane");
      }
      const m = this.mode;
      if (m.kind !== "feature" || m.draft.type !== "plane") return;
      q.stopPropagation();
      // The place on the plane's normal through the grabbed point nearest the pointer's ray.
      const { origin, direction: d } = rayAt(q).ray, w = p0.clone().sub(origin), b = n.dot(d), den = 1 - b * b;
      if (den < 1e-6) return;
      const raw = (b * d.dot(w) - n.dot(w)) / den, f = UNITS[units.current].f;
      const step = 10 ** Math.floor(Math.log10(Math.max(v.pxWorld(p0) * 6, 1e-6))), off = Math.round((raw * f) / step) * step / f;
      if (Math.abs(off) < 1e-9) return;
      m.draft.offset = { v: Math.abs(off) };
      if (off < 0) m.draft.flip = true; else delete m.draft.flip;
      this.draftChanged();
    };
    const up = (q: PointerEvent) => {
      if (q.button !== 0) return;
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      if (on) { q.stopPropagation(); this.down = null; }
    };
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    return true;
  }

  private startArrowDrag(e: PointerEvent) {
    if (this.mode.kind === "none" && this.arrow?.key === "push") { this.startPushDrag(e); return; }
    const f = this.arrowFeature();
    if (!f || !this.arrow) return;
    const key = this.arrow.key;
    // Selected in the tree (no command open): dragging edits the feature and applies on release (Drag handles).
    if (this.mode.kind === "none") {
      const i = this.doc.features.findIndex(x => x.id === f.id);
      this.mode = { kind: "feature", draft: structuredClone(f), index: i, isNew: false, instant: true };
      this.renderAll();
      // The arrows were drawn again: keep dragging the same one.
      this.arrow = this.arrows.find(a => a.key === key) ?? this.arrow;
    }
    this.arrowDrag = f.type === "revolve"
      ? { start: 0, depth: f.angle.v, moved: false, raw: this.pointerAngle(e), key }
      : f.type === "flex" && /^o[xyz]$/.test(key)
        ? { start: this.axisParam(e), depth: (f.origin ?? this.last?.frames[f.id]?.o ?? [0, 0, 0])["xyz".indexOf(key[1])], moved: false, key }
        : key === "ffn" && f.type === "deform"
          ? { start: this.axisParam(e), depth: this.ffAlong(f), moved: false, key }
          : { start: this.axisParam(e), depth: (f as unknown as Record<string, Num | undefined>)[key]?.v ?? 0, moved: false, key };
    const canvas = this.host.viewer.renderer.domElement;
    canvas.style.cursor = "grabbing";
    // Keep getting the moves and the release when the pointer leaves the view.
    try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic event */ }
  }

  private moveArrow(e: PointerEvent) {
    const m = this.mode, d = this.arrowDrag, a = this.arrow;
    if (m.kind === "feature" && m.draft.type === "revolve" && d && a?.ang) { this.moveAngle(e, m.draft, d); return; }
    if (m.kind === "feature" && m.draft.type === "moveface" && d?.key === "push" && a) { this.movePush(e, m.draft, d); return; }
    if (m.kind !== "feature" || (m.draft.type !== "extrude" && m.draft.type !== "endcap" && m.draft.type !== "gusset" && m.draft.type !== "smflange" && m.draft.type !== "smhem" && m.draft.type !== "smbase" && m.draft.type !== "flex" && m.draft.type !== "deform" && m.draft.type !== "lpattern" && m.draft.type !== "plane") || !d || !a) return;
    // Up to reference: the spacing follows the plane; the arrow only reverses on a click.
    if (m.draft.type === "lpattern" && (a.key === "spacing" ? m.draft.upTo : m.draft.upTo2)) return;
    const key = a.key;
    const k = a.mid ? 2 : 1;
    let v = d.depth + (this.axisParam(e) - d.start) * k;
    // Round to a step that suits the zoom (Shift: finer).
    const px = this.host.viewer.pxWorld(a.obj.position) * (e.shiftKey ? 1 : 6);
    const step = 10 ** Math.floor(Math.log10(Math.max(px, 1e-6)));
    const fu = UNITS[units.current].f;
    v = (Math.round((v * fu) / step) * step) / fu;
    if (m.draft.type === "flex" && /^o[xyz]$/.test(key)) {
      // The triad's point moves along a world axis; the box stops following the bodies' centre.
      const f = m.draft, i = "xyz".indexOf(key[1]);
      const o: V3 = [...(f.origin ?? this.last?.frames[f.id]?.o ?? [0, 0, 0])];
      if (Math.abs(v - o[i]) < 1e-12) return;
      d.moved = true;
      o[i] = v;
      f.origin = o;
      const pm = $("#mc-pm");
      const box = pm.querySelector<HTMLInputElement>("input[data-k=tcentre]");
      if (box?.checked) { this.renderPanel(); }
      else { const inp = pm.querySelector<HTMLInputElement>(`input[data-k=${key}]`); if (inp) inp.value = trimNum(v * fu, 6); }
      a.obj.position.copy(a.base).addScaledVector(a.dir, v);
      this.sizeArrow();
      void this.rebuild();
      return;
    }
    if (m.draft.type === "deform" && key === "ffn") {
      // A control point may go in or out of the face: no lower limit.
      const f = m.draft, s = this.ffPick(f);
      if (!s || Math.abs(v - this.ffAlong(f)) < 1e-12) return;
      d.moved = true;
      this.ffMoveTo(f, s.i, s.j, "ffn", v);
      const inp = $("#mc-pm").querySelector<HTMLInputElement>("input[data-k=ffn]");
      if (inp) inp.value = trimNum(v * fu, 6);
      a.obj.position.copy(a.base).addScaledVector(a.dir, v);
      this.sizeArrow();
      void this.rebuild();
      return;
    }
    if (m.draft.type === "flex") {
      // Trim offsets run from 0 (the bodies' end) up to leaving a step between the planes.
      const len = this.last?.frames[m.draft.id]?.len;
      const other = (key === "trim1" ? m.draft.trim2 : m.draft.trim1)?.v ?? 0;
      const room = len && len.length >= 6 ? len[5] - len[4] - other - step / fu : Infinity;
      v = Math.max(0, Math.min(v, room));
    } else if (!(v > 1e-6) && m.draft.type !== "plane") v = step / fu;
    const draft = m.draft as unknown as Record<string, Num | undefined>;
    if (Math.abs(v - (draft[key]?.v ?? 0)) < 1e-12) return;
    d.moved = true;
    draft[key] = { v };
    const inp = $("#mc-pm").querySelector<HTMLInputElement>(`input[data-num=${key}]`);
    if (inp) inp.value = trimNum(v * fu, 6);
    a.obj.position.copy(a.base).addScaledVector(a.dir, a.mid ? v / 2 : v);
    this.sizeArrow();
    void this.rebuild();
  }

  /** Dragging the revolve grip: the angle follows the pointer round the axis, unwrapped so it can reach 360°. */
  private moveAngle(e: PointerEvent, f: RevolveFeature, d: NonNullable<typeof this.arrowDrag>) {
    const raw = this.pointerAngle(e);
    let delta = raw - d.raw!;
    delta -= Math.round(delta / (2 * Math.PI)) * 2 * Math.PI;
    d.raw = raw;
    d.depth += delta * (this.arrow!.mid ? 2 : 1);
    // 1° steps (Shift: 0.1°), between a step and a full turn.
    const step = ((e.shiftKey ? 0.1 : 1) * Math.PI) / 180;
    let v = Math.round(d.depth / step) * step;
    v = Math.min(Math.max(v, step), 2 * Math.PI);
    if (Math.abs(v - f.angle.v) < 1e-12) return;
    d.moved = true;
    f.angle = { v };
    const inp = $("#mc-pm").querySelector<HTMLInputElement>("input[data-num=angle]");
    if (inp) inp.value = trimNum((v * 180) / Math.PI, 6);
    this.placeAngle(v);
    this.sizeArrow();
    void this.rebuild();
  }

  private endArrowDrag() {
    const m = this.mode, d = this.arrowDrag;
    // Dragged past its reference: the plane is on the other side (Reverse), the distance stays positive.
    if (m.kind === "feature" && m.draft.type === "plane" && m.draft.offset.v < 0) {
      const f = m.draft;
      f.offset = { v: -f.offset.v };
      this.setPlane(f, planeItems(f).map(x => (x.how === "offset" ? { ...x, flip: x.flip ? undefined : true } : x)));
      if (!m.instant) { this.arrowDrag = null; this.draftChanged(); }
    }
    this.arrowDrag = null;
    this.host.viewer.renderer.domElement.style.cursor = "";
    if (d?.key === "push") {
      document.getElementById("mc-pushval")?.remove();
      this.pushAt = null;
      if (m.kind === "feature" && d.moved) this.ok(); else { this.exitMode(false); void this.rebuild(); }
      return;
    }
    if (m.kind === "feature" && m.instant) {
      if (d?.moved) this.ok(); else { this.exitMode(false); void this.rebuild(); }
      return;
    }
    // A click on a pattern direction arrow (no drag) reverses that direction.
    if (m.kind === "feature" && m.draft.type === "lpattern" && d && !d.moved) {
      if (d.key === "spacing2") { if (m.draft.flip2) delete m.draft.flip2; else m.draft.flip2 = true; }
      else if (m.draft.flip) delete m.draft.flip; else m.draft.flip = true;
      this.draftChanged();
      return;
    }
    this.renderPanel();
  }

  /** The faces made by the feature selected in the tree (FR-HIS-003). */
  private drawFeatureFaces() {
    const m = this.mode;
    // While an extrude, a pattern or another feature that adds faces is open, they are tinted yellow like a CAD app preview.
    const draft = m.kind === "feature" && (m.draft.type === "extrude" || m.draft.type === "revolve" || isSheet(m.draft) || TINTED.has(m.draft.type)) ? m.draft.id : null;
    const id = draft ?? (m.kind === "none" ? this.selected : null);
    if (!id) return;
    if (draft) { const mesh = this.featureFaceMesh(id, 0xffd43b, 0.5); if (mesh) this.decor.add(mesh); return; }
    for (const p of new Set([id, ...this.treePicks])) for (const o of this.rowLight(p, 0x4dabf7, 0.45, 3.5)) this.decor.add(o);
  }

  /**
   * What a row of the Features tree lights up in the view: the faces the feature made; a sketch, helix, curve or thread
   * its lines, also while it is hidden; the origin its point; a command that makes no faces of its own (Move/Copy Body,
   * Scale, Combine) the bodies or faces it works on. (Planes and axes are drawn by drawPlanes.)
   */
  private rowLight(id: string, color: number, opacity: number, width: number): THREE.Object3D[] {
    const mesh = this.featureFaceMesh(id, color, opacity);
    if (mesh) return [mesh];
    if (id === "origin") {
      const g = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0], 3));
      const dot = new THREE.Points(g, new THREE.PointsMaterial({ color: 0x1c7ed6, size: 13, sizeAttenuation: false, depthTest: false, transparent: true }));
      dot.renderOrder = 2600;
      return [dot];
    }
    const i = this.doc.features.findIndex(x => x.id === id), f = this.doc.features[i];
    if (!f || f.suppressed || i >= (this.doc.rollback ?? this.doc.features.length)) return [];
    const line = (pos: number[], dashed = false) => (pos.length ? [this.mkLines(pos, 0x1c7ed6, width, dashed)] : []);
    if (f.type === "sketch") { const fr = this.frameOf(f); return [...line(sketchSegments(f, fr)), ...line(sketchSegments(f, fr, true), true)]; }
    if (f.type === "thread") return line(this.threadLines(f));
    const pts = this.last?.curves?.[id];
    if (pts) return line(pts.slice(1).flatMap((p, k) => [...pts[k], ...p]));
    const refs = f as unknown as { bodies?: FaceRef[]; main?: FaceRef; tools?: FaceRef[]; faces?: FaceRef[] };
    const bodies = [...(refs.main ? [refs.main] : []), ...(refs.bodies ?? []), ...(refs.main ? refs.tools ?? [] : [])].map(x => x.name);
    const on = bodies.length || refs.bodies ? this.facesMesh(this.facesOfBodies(bodies), color, opacity) : refs.faces?.length ? this.facesMesh((_, name) => refs.faces!.some(x => x.name === name), color, opacity) : null;
    return on ? [on] : [];
  }

  /** Whether a face lies on one of the bodies these faces name; no names = every body. */
  private facesOfBodies(names: string[]): (i: number) => boolean {
    const bodies = this.last?.bodies ?? [], all = this.last?.faceNames ?? [];
    if (!names.length || bodies.length < 2) return () => true;
    const at = names.map(n => all.indexOf(n)).filter(i => i >= 0);
    return bodyFaces(bodies, bodies.filter(b => { const on = bodyFaces(bodies, [b.key]); return at.some(on); }).map(b => b.key));
  }

  /** A see-through overlay of the faces a feature made (or a body / cut list item's faces), in world space; null when it has none. */
  private featureFaceMesh(id: string, color: number, opacity: number): THREE.Mesh | null {
    const pre = `${id}:`;
    // A body or a cut list item selected in the tree lights up its bodies' faces.
    const keys = id.startsWith("body:") ? [id.slice(5)] : id.startsWith("cut:") || id.startsWith("wsub:") ? this.cutBodies(id) : null;
    return this.facesMesh(keys ? bodyFaces(this.last?.bodies ?? [], keys) : (_, name) => name.startsWith(pre), color, opacity);
  }

  /** A see-through overlay of the faces `on` picks, in world space; null when it picks none. */
  private facesMesh(on: (i: number, name: string) => boolean, color: number, opacity: number): THREE.Mesh | null {
    const part = this.host.viewer.parts[0];
    const names = this.last?.faceNames;
    if (!part || !names) return null;
    const geo = part.mesh.geometry as THREE.BufferGeometry;
    const pos = geo.getAttribute("position"), idx = geo.getIndex();
    const out: number[] = [];
    part.data.faces.forEach((fc, i) => {
      if (!on(i, names[i] ?? "")) return;
      for (let tri = fc.triStart; tri < fc.triStart + fc.triCount; tri++) for (let k = 0; k < 3; k++) {
        const vi = idx ? idx.getX(tri * 3 + k) : tri * 3 + k;
        out.push(pos.getX(vi), pos.getY(vi), pos.getZ(vi));
      }
    });
    if (!out.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(out, 3));
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide }));
    mesh.applyMatrix4(part.mesh.matrixWorld);
    mesh.renderOrder = 2300;
    mesh.raycast = () => {};
    return mesh;
  }

  /** Tree rows and the view light each other up on hover (FR-UI-061), only while no command is open. */
  private bindHover() {
    const tree = document.getElementById("mc-tree");
    tree?.addEventListener("pointerover", e => {
      if (e.pointerType === "touch") return;
      const row = (e.target as HTMLElement).closest?.<HTMLElement>(".ft-row[data-id]");
      this.setHover(row?.dataset.id ?? null, "tree");
    });
    tree?.addEventListener("pointerleave", () => { if (this.hoverFrom === "tree") this.setHover(null, "tree"); });
    const canvas = this.host.viewer.renderer.domElement;
    canvas.addEventListener("pointermove", e => {
      if (e.buttons || e.pointerType === "touch") { if (this.hoverFrom === "view") this.setHover(null, "view"); this.hoverContour(null); return; }
      const x = e.clientX, y = e.clientY;
      if (this.hoverRaf) cancelAnimationFrame(this.hoverRaf);
      this.hoverRaf = requestAnimationFrame(() => { this.hoverRaf = 0; this.setHover(this.featureAt(x, y), "view"); this.hoverContour(x, y); });
    });
    canvas.addEventListener("pointerleave", () => {
      if (this.hoverRaf) { cancelAnimationFrame(this.hoverRaf); this.hoverRaf = 0; }
      this.hoverContour(null);
      if (this.hoverFrom === "view") this.setHover(null, "view");
    });
  }

  /** The (unsuppressed) feature that made the face under a screen point. */
  featureAt(x: number, y: number): string | null {
    if (!this.store || !this.last || this.mode.kind !== "none") return null;
    const hit = this.host.faceAt(x, y);
    const id = hit ? this.last.faceNames[hit.faceId]?.split(":")[0] : undefined;
    const f = id ? this.store.feature(id) : undefined;
    return f && !f.suppressed ? f.id : null;
  }

  /** The hovered feature: from the tree its faces light up in the view (unless it is the selected one); from the view its tree row is marked. */
  setHover(id: string | null, from: "tree" | "view") {
    if (this.mode.kind !== "none" || !this.store) id = null;
    if (id === this.hoverId && (id === null || from === this.hoverFrom)) return;
    this.hoverId = id;
    this.hoverFrom = id ? from : null;
    this.drawHover();
  }

  private drawHover() {
    for (const c of [...this.hoverGroup.children]) {
      this.hoverGroup.remove(c);
      if (c.userData.planeArt) disposeArt(c);
      const m = c as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    }
    const tree = document.getElementById("mc-tree");
    tree?.querySelectorAll(".ft-row.hover").forEach(r => r.classList.remove("hover"));
    const id = this.mode.kind === "none" ? this.hoverId : null;
    if (id && this.hoverFrom === "view") tree?.querySelector(`.ft-row[data-id="${CSS.escape(id)}"]`)?.classList.add("hover");
    // Geometry under the pointer only marks its row; the view itself already shows what is hovered.
    if (id && this.hoverFrom === "tree" && id !== this.selected) {
      for (const o of this.rowLight(id, 0x74c0fc, 0.3, 2.2)) this.hoverGroup.add(o);
      // A plane's row shows the plane faintly with its name, also while it is hidden.
      const pl = this.planeOf(id);
      if (pl) { const art = planeArt(this.host.viewer, pl.frame, { centre: pl.centre, half: [pl.half, pl.half], color: 0x74c0fc, opacity: 0.12, name: pl.name }); art.userData.planeArt = true; this.hoverGroup.add(art); }
    }
    this.host.viewer.invalidate();
  }

  /**
   * Live preview of a fillet or chamfer (CAD app style): its new faces in see-through yellow over the
   * body the edges are picked on, and a callout with the size at the first edge (FR-FT-031).
   */
  /** Flex (FR-FT-105): the two trim planes (see-through orange) and the triad, from the frame the rebuild returned. */
  private drawFlexPlanes(id: string) {
    const fr = this.last?.frames[id];
    if (!fr?.len || fr.len.length < 4) return;
    const [s1, s2, hu, hw] = fr.len;
    const P = (s: number, u: number, w: number) => new THREE.Vector3(...fr.o).addScaledVector(new THREE.Vector3(...fr.n), s).addScaledVector(new THREE.Vector3(...fr.x), u * hu * 1.15).addScaledVector(new THREE.Vector3(...fr.y), w * hw * 1.15);
    for (const s of [s1, s2]) {
      const c = [P(s, -1, -1), P(s, 1, -1), P(s, 1, 1), P(s, -1, 1)];
      const g = new THREE.BufferGeometry().setFromPoints([c[0], c[1], c[2], c[0], c[2], c[3]]);
      const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xf08c00, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }));
      mesh.renderOrder = 2340;
      mesh.raycast = () => {};
      mesh.userData.flexPlane = true;
      this.decor.add(mesh);
      this.lines([c[0], c[1], c[1], c[2], c[2], c[3], c[3], c[0]].flatMap(v => [v.x, v.y, v.z]), 0xf08c00, 1.6);
    }
    // Triad: flex axis (blue), bend direction (red), the third (green), each a fifth of the box across.
    const k = Math.max(hu, hw) * 0.6, o = new THREE.Vector3(...fr.o);
    ([[fr.n, 0x1c7ed6], [fr.x, 0xe03131], [fr.y, 0x2f9e44]] as [V3, number][]).forEach(([d, col]) => {
      const e = o.clone().addScaledVector(new THREE.Vector3(...d), k);
      this.lines([o.x, o.y, o.z, e.x, e.y, e.z], col, 2.4);
      const last = this.decor.children.at(-1);
      if (last) last.userData.flexTriad = true;
    });
  }

  /** Deform: an orange ring of the radius round the point pushed, square to the push, and a dot on the point. */
  private drawDeformRing(id: string) {
    const fr = this.last?.frames[id];
    if (!fr?.len?.length) return;
    const R = fr.len[0], o = new THREE.Vector3(...fr.o), x = new THREE.Vector3(...fr.x), y = new THREE.Vector3(...fr.y);
    const pts: number[] = [];
    for (let i = 0; i < 96; i++) for (const k of [i, i + 1]) {
      const a = (k / 96) * 2 * Math.PI;
      const p = o.clone().addScaledVector(x, R * Math.cos(a)).addScaledVector(y, R * Math.sin(a));
      pts.push(p.x, p.y, p.z);
    }
    this.lines(pts, 0xf08c00, 2);
    const last = this.decor.children.at(-1);
    if (last) last.userData.deformRing = R;
  }

  /** The material an open cut removes, as a see-through yellow body (a CAD app's cut preview). */
  private drawCutPreview() {
    const pv = this.last?.preview;
    if (!pv?.position.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pv.position, 3));
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffd43b, transparent: true, opacity: 0.35, depthWrite: false, depthTest: false, side: THREE.DoubleSide }));
    mesh.renderOrder = 2350;
    mesh.raycast = () => {};
    mesh.userData.cutPreview = true;
    this.decor.add(mesh);
    // Its outline, so the shape reads through the body.
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(g, 30), new THREE.LineBasicMaterial({ color: 0xe8a800, depthTest: false, transparent: true, opacity: 0.9 }));
    e.renderOrder = 2351;
    e.raycast = () => {};
    this.decor.add(e);
  }

  /** Radii between the ends of a variable radius fillet edge (FR-FT-032): rows of position % and radius, and + Point. */
  private varPoints(e: FilletFeature["edges"][number], i: number, unit: Unit): string {
    const fu = UNITS[unit].f;
    const rows = (e.mid ?? []).map((m, k) => `<span class="pm-vr-p" data-vp="${i}:${k}"><span class="pm-vr-t" aria-hidden="true">${k + 1}</span>`
      + `<span class="pm-in"><input type="text" inputmode="decimal" data-vt="${i}:${k}" value="${esc(trimNum(m.t * 100, 3))}" aria-label="${esc(t("Position along the edge"))} ${k + 1}, ${esc(t("Edge {n}", { n: i + 1 }))}" spellcheck="false" /><span class="muted">%</span></span>`
      + `<span class="pm-in"><input type="text" inputmode="decimal" data-vr="${i}:${k}" value="${esc(trimNum(m.r * fu, 6))}" aria-label="${esc(t("Radius"))} ${k + 1}, ${esc(t("Edge {n}", { n: i + 1 }))}" spellcheck="false" /><span class="muted">${unit}</span></span>`
      + `<button class="icon" data-vrm="${i}:${k}" title="${esc(t("Remove point"))}" aria-label="${esc(t("Remove point"))} ${k + 1}, ${esc(t("Edge {n}", { n: i + 1 }))}">✕</button></span>`).join("");
    return `<span class="pm-vr-pts">${rows}<button class="btn small" data-vadd="${i}">${esc(t("+ Point"))}</button></span>`;
  }

  /** The point a share `t` of the edge's length from `from` (its start or end), on its polyline. */
  private alongEdge(e: EdgeInfo, fromStart: boolean, t: number): V3 {
    const p = e.pts, n = p.length / 3;
    if (n < 2) return e.mid;
    const idx = (k: number) => (fromStart ? k : n - 1 - k) * 3;
    let total = 0;
    for (let k = 1; k < n; k++) { const a = idx(k - 1), b = idx(k); total += Math.hypot(p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]); }
    let goal = t * total;
    for (let k = 1; k < n; k++) {
      const a = idx(k - 1), b = idx(k), l = Math.hypot(p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]);
      if (goal <= l || k === n - 1) { const u = l > 0 ? Math.min(1, goal / l) : 0; return [p[a] + (p[b] - p[a]) * u, p[a + 1] + (p[b + 1] - p[a + 1]) * u, p[a + 2] + (p[b + 2] - p[a + 2]) * u]; }
      goal -= l;
    }
    return e.mid;
  }

  private drawRoundPreview(f: FilletFeature | ChamferFeature) {
    const pv = this.last?.preview;
    if (pv?.position.length && roundReady(f)) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pv.position, 3));
      g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffd43b, transparent: true, opacity: 0.55, depthWrite: false, depthTest: false, side: THREE.DoubleSide }));
      // Drawn over the un-rounded body so the whole new face shows, as a see-through yellow ghost.
      mesh.renderOrder = 2350;
      mesh.raycast = () => {};
      this.decor.add(mesh);
    }
    const fu = UNITS[units.current].f, dec = units.decimals ?? this.doc.units.decimals;
    const size = (v: number) => `${trimNum(v * fu, dec)} ${units.current}`;
    if (f.type === "fillet" && f.variable) {
      // Variable radius: a callout at each end of every edge; `at` fixes which end is the start.
      let fixed = false;
      f.edges.forEach((r, i) => {
        const e = this.edgeOf(r);
        if (!e) return;
        if (!r.at) { r.at = e.start; fixed = true; }
        const startAt = Math.hypot(e.start[0] - r.at[0], e.start[1] - r.at[1], e.start[2] - r.at[2]) <= Math.hypot(e.end[0] - r.at[0], e.end[1] - r.at[1], e.end[2] - r.at[2]) ? e.start : e.end;
        const other = startAt === e.start ? e.end : e.start;
        ([[startAt, r.r ?? f.radius.v, "er", "a"], [other, r.r2 ?? r.r ?? f.radius.v, "er2", "b"]] as const).forEach(([p, v, key, tag]) => {
          const label = document.createElement("button");
          label.className = "mc-handle mc-callout";
          label.textContent = `R${i + 1}${tag}: ${size(v)}`;
          label.title = t("Click to type the size");
          label.dataset.at = JSON.stringify(p);
          label.addEventListener("click", () => { const inp = $("#mc-pm").querySelector<HTMLInputElement>(`input[data-${key}="${i}"]`); inp?.focus(); inp?.select(); });
          $("#mc-layer").appendChild(label);
        });
        (r.mid ?? []).forEach((m, k) => {
          const label = document.createElement("button");
          label.className = "mc-handle mc-callout";
          label.dataset.vp = `${i}:${k}`;
          label.textContent = `R${i + 1}·${k + 1}: ${size(m.r)}`;
          label.title = t("Click to type the size");
          label.dataset.at = JSON.stringify(this.alongEdge(e, startAt === e.start, m.t));
          label.addEventListener("click", () => { const inp = $("#mc-pm").querySelector<HTMLInputElement>(`input[data-vr="${i}:${k}"]`); inp?.focus(); inp?.select(); });
          $("#mc-layer").appendChild(label);
        });
      });
      this.placeCallouts();
      if (fixed) void this.rebuild();
      return;
    }
    if (f.type === "fillet" && f.multi) {
      // Multiple radius: a callout on every edge, each opening its own field.
      f.edges.forEach((r, i) => {
        const e = this.edgeOf(r);
        if (!e) return;
        const label = document.createElement("button");
        label.className = "mc-handle mc-callout";
        label.textContent = `R${i + 1}: ${size(r.r ?? f.radius.v)}`;
        label.title = t("Click to type the size");
        label.dataset.at = JSON.stringify(e.mid);
        label.addEventListener("click", () => { const inp = $("#mc-pm").querySelector<HTMLInputElement>(`input[data-er="${i}"]`); inp?.focus(); inp?.select(); });
        $("#mc-layer").appendChild(label);
      });
      this.placeCallouts();
      return;
    }
    const ed = f.edges.length ? this.edgeOf(f.edges[0]) : null;
    if (!ed) return;
    const cm = f.type === "chamfer" ? f.mode ?? "equal" : "equal";
    if (f.type === "chamfer" && (cm === "two" || cm === "angle")) {
      // Two distances, or distance and angle: each value on the face it is measured on, as in other CAD apps,
      // so Flip direction visibly swaps them. Distance 1 runs on the edge's first face (its second when flipped).
      const sides = this.chamferSides(f.edges[0], ed, f.flip);
      const items: [string, string, string][] = cm === "two"
        ? [[`D1: ${size(f.distance.v)}`, "distance", "d1"], [`D2: ${size(f.distance2?.v ?? f.distance.v)}`, "distance2", "d2"]]
        : [[`D: ${size(f.distance.v)}`, "distance", "d1"], [`${trimNum(((f.angle?.v ?? 0) * 180) / Math.PI, 2)}°`, "angle", "a"]];
      items.forEach(([text, key, tag], k) => {
        const b = document.createElement("button");
        b.className = "mc-handle mc-callout";
        b.textContent = text;
        b.title = t("Click to type the size");
        b.dataset.at = JSON.stringify(sides?.[k] ?? ed.mid);
        b.dataset.side = tag;
        if (!sides) b.dataset.row = String(k);
        b.addEventListener("click", () => { const inp = $("#mc-pm").querySelector<HTMLInputElement>(`input[data-num="${key}"]`); inp?.focus(); inp?.select(); });
        $("#mc-layer").appendChild(b);
      });
      this.placeCallouts();
      return;
    }
    const label = document.createElement("button");
    label.className = "mc-handle mc-callout";
    label.textContent = f.type === "fillet" ? `${t("Radius")}: ${size(f.radius.v)}`
      : (f.mode ?? "equal") === "two" ? `${size(f.distance.v)} × ${size(f.distance2?.v ?? f.distance.v)}`
      : (f.mode ?? "equal") === "angle" ? `${size(f.distance.v)} × ${trimNum(((f.angle?.v ?? 0) * 180) / Math.PI, 2)}°`
      : `${t("Distance")}: ${size(f.distance.v)}`;
    label.title = t("Click to type the size");
    label.dataset.at = JSON.stringify(ed.mid);
    label.addEventListener("click", () => ($("#mc-pm").querySelector<HTMLInputElement>(f.type === "fillet" ? "input[data-num=radius]" : "input[data-num=distance]"))?.focus());
    $("#mc-layer").appendChild(label);
    this.placeCallouts();
  }

  /**
   * Where a two-sided chamfer's values sit: a point on each face of the edge, off its middle and square to it
   * (Distance 1's face first). Null when the faces cannot be told apart.
   */
  private chamferSides(ref: EdgeRef, ed: EdgeInfo, flip?: boolean): [V3, V3] | null {
    const data = this.host.viewer.parts[0]?.data, names = this.last?.faceNames;
    if (!data || !names) return null;
    const first = ref.faces[flip ? 1 : 0];
    const k = names[ed.faces[0]] === first ? 0 : names[ed.faces[1]] === first ? 1 : -1;
    if (k < 0) return null;
    const td = [ed.end[0] - ed.start[0], ed.end[1] - ed.start[1], ed.end[2] - ed.start[2]];
    const tl = Math.hypot(...td) || 1;
    const tu = td.map(x => x / tl);
    const away = (fi: number): V3 | null => {
      const c = data.faces[fi]?.centroid;
      if (!c) return null;
      const d = [c[0] - ed.mid[0], c[1] - ed.mid[1], c[2] - ed.mid[2]];
      const a = d[0] * tu[0] + d[1] * tu[1] + d[2] * tu[2];
      const q = [d[0] - a * tu[0], d[1] - a * tu[1], d[2] - a * tu[2]];
      const ql = Math.hypot(...q);
      if (ql < 1e-9) return null;
      // Most of the way to the face's middle, at most a third of the edge, so the two labels stand apart but near the edge.
      const s = Math.min(ql * 0.6, Math.max(tl * 0.3, 2));
      return [ed.mid[0] + (q[0] / ql) * s, ed.mid[1] + (q[1] / ql) * s, ed.mid[2] + (q[2] / ql) * s];
    };
    const own = k === 0 ? 0 : 1;
    const p1 = away(ed.faces[own]), p2 = away(ed.faces[1 - own]);
    return p1 && p2 ? [p1, p2] : null;
  }

  private placeCallouts() {
    const v = this.host.viewer;
    $("#mc-layer").querySelectorAll<HTMLElement>(".mc-fdim").forEach(el => {
      const s = new THREE.Vector3(...(JSON.parse(el.dataset.at!) as V3)).project(v.camera);
      el.style.left = `${((s.x + 1) / 2) * v.size.x}px`;
      el.style.top = `${((1 - s.y) / 2) * v.size.y}px`;
    });
    $("#mc-layer").querySelectorAll<HTMLElement>(".wld-pierce, .pat-spot, .ff-pt").forEach(el => {
      const s = new THREE.Vector3(...(JSON.parse(el.dataset.at!) as V3)).project(v.camera);
      el.style.left = `${((s.x + 1) / 2) * v.size.x}px`;
      el.style.top = `${((1 - s.y) / 2) * v.size.y}px`;
    });
    $("#mc-layer").querySelectorAll<HTMLElement>(".sk3-rel, .sk3-dim, .sk3-plane").forEach(el => {
      const s = new THREE.Vector3(...(JSON.parse(el.dataset.at!) as V3)).project(v.camera);
      const rel = el.classList.contains("sk3-rel");
      el.style.left = `${((s.x + 1) / 2) * v.size.x + (rel ? 6 : 0)}px`;
      el.style.top = `${((1 - s.y) / 2) * v.size.y + (rel ? 6 : -16)}px`;
    });
    $("#mc-layer").querySelectorAll<HTMLElement>(".mc-callout").forEach(el => {
      const s = new THREE.Vector3(...(JSON.parse(el.dataset.at!) as V3)).project(v.camera);
      el.style.left = `${((s.x + 1) / 2) * v.size.x}px`;
      el.style.top = `${((1 - s.y) / 2) * v.size.y - 24 + 32 * Number(el.dataset.row ?? 0)}px`;
    });
    // Two callouts on one spot (a value and its neighbour's, a box tag on a value) move apart: the later one goes down.
    const taken: DOMRect[] = [];
    $("#mc-layer").querySelectorAll<HTMLElement>(".mc-callout, .mc-fdim").forEach(el => {
      if (el.hidden || el.offsetParent === null) return;
      for (let k = 0; k < 8; k++) {
        const r = el.getBoundingClientRect();
        const hit = taken.find(o => r.left < o.right + 2 && r.right > o.left - 2 && r.top < o.bottom + 3 && r.bottom > o.top - 3);
        if (!hit) break;
        el.style.top = `${parseFloat(el.style.top || "0") + (hit.bottom + 4 - r.top)}px`;
      }
      taken.push(el.getBoundingClientRect());
    });
  }

  /** What to do now in the Hole command, one line under its title. */
  private holeStep(f: HoleFeature) {
    const psk = f.sketch ? this.store?.feature(f.sketch) : undefined, n = holeCount(f);
    if (!f.plane && !psk) return t("Click the flat face for the holes, or a sketch with points.");
    if (!n) return t("Click on the face where each hole goes.");
    return psk ? t("{n} hole at the points of {name}. Click the face to add more.|{n} holes at the points of {name}. Click the face to add more.", { n, name: featureLabel(psk.name) }) : t("{n} hole. Click the face to add more.|{n} holes. Click the face to add more.", { n });
  }

  /** What a command just opened still needs picked (the panel's step line), "" once it has it. */
  private asking = "";
  /** What the focused selection box takes, moved from its group to the step line so it is said once (`oneStep`). */
  private boxAsk = "";
  /** The panel shows an error: the step line does not also say that the view shows the result. */
  private stepOff = false;

  /**
   * One instruction at a time: a `.pm-ask` line says what a click puts in the box of its group. The focused box's line
   * becomes the panel's step; the others wait as their box's tooltip until that box is clicked.
   */
  private oneStep() {
    const pm = $("#mc-pm");
    let ask = "";
    const lines = [...pm.querySelectorAll<HTMLElement>(".pm-ask")].map(p => ({ p, text: p.textContent!.trim(), boxes: [...(p.closest("fieldset")?.querySelectorAll<HTMLElement>(".pm-box") ?? [])] }));
    for (const { text, boxes } of lines) {
      if (!ask && boxes.some(b => b.classList.contains("focus"))) ask = text;
      for (const b of boxes) if (!b.title) b.title = text;
    }
    // a list without a box of its own (faces to move, edges to join) takes every click: its line is the step
    ask ||= lines.find(l => !l.boxes.length && l.text)?.text ?? "";
    for (const { p } of lines) p.remove();
    this.boxAsk = ask;
  }

  /** ✓ on a command that lacks something: the panel says what, in red, and stays open. */
  private missing(m: Extract<Mode, { kind: "feature" }>, text: string) {
    // the words the panel used for it before ✓, so one thing is not asked for in two ways
    const st = this.shownDraft === JSON.stringify(m.draft) ? this.last?.statuses.find(x => x.id === m.draft.id) : undefined;
    if (st && !st.ok && /^(Pick|Click|Select) /.test(st.message ?? "")) text = statusText(st);
    m.lack = { draft: JSON.stringify(m.draft), text };
    this.renderPanel();
    document.querySelector("#mc-pm .pm-err")?.scrollIntoView({ block: "nearest" });
  }

  /** The status bar line of the open command: what a click in the view does now (it follows the focused box). */
  private syncModeStatus() {
    const m = this.mode;
    if (m.kind !== "sketch") {
      $("#mc-status").textContent = m.kind === "plane" ? t(m.edit?.pickX ? "Click a straight edge for the sketch X axis." : m.edit ? "Pick the new plane or flat face for the sketch." : this.afterSketch ? "Pick a plane or a flat face for the sketch, or a sketch in the tree." : "Pick a plane or a flat face for the sketch.")
        : m.kind === "feature" && m.draft.type === "fillet" && m.draft.kind ? t(m.focus === "hold" ? "Click the edge the fillet must end at; click again to remove." : m.focus === "fs2" ? (m.draft.kind === "full" ? "Click the faces of side face set 2; click again to remove." : "Click the faces of face set 2; click again to remove.") : m.focus === "fc" ? "Click the centre faces; click again to remove." : m.draft.kind === "full" ? "Click the faces of side face set 1; click again to remove." : "Click the faces of face set 1; click again to remove.")
        : m.kind === "feature" && m.draft.type === "fillet" && m.focus === "sbv" ? t("Click near a corner where three or more filleted edges meet.")
        : m.kind === "feature" && m.draft.type === "chamfer" && m.draft.mode === "vertex" ? t("Click an edge near the corner to cut off; click again to remove.")
        : m.kind === "feature" && (m.draft.type === "fillet" || m.draft.type === "chamfer") ? t("Click edges, or a face for all its edges; click again to remove.")
        : m.kind === "feature" && m.draft.type === "shell" ? this.boxAsk || t("Click the faces to leave open; none makes a closed hollow body.")
        : m.kind === "feature" && m.draft.type === "sketch3d" ? $("#mc-status").textContent
        : m.kind === "feature" && m.draft.type === "delbody" ? t("Red bodies are deleted. Click a face to pick or drop one.")
        : m.kind === "feature" && m.draft.type === "hole" && m.focus !== "hupto" ? this.holeStep(m.draft)
        : m.kind === "feature" && (m.draft.type === "combine" || m.draft.type === "indent") && m.draft.main && !m.draft.tools.length ? t(m.draft.type === "indent" ? "Click a face of each tool body." : "Click a face of each body to combine with the main body.")
        : m.kind === "feature" ? this.boxAsk || m.isNew && !m.tried && this.asking || (this.stepOff ? "" : t("Set the values; the view shows the result.")) : "";
      // The open panel says it under its title, so the view stays free; screen readers still hear it from here.
      const quiet = (m.kind === "plane" && !m.edit?.pickX) || (m.kind === "feature" && m.draft.type !== "sketch3d");
      $("#mc-status").classList.toggle("sr-only", quiet);
      const step = document.querySelector("#mc-pm .pm-step");
      if (step && quiet) { step.textContent = $("#mc-status").textContent; (step as HTMLElement).hidden = !step.textContent || !!document.querySelector("#mc-pm [data-lack]"); }
    } else $("#mc-status").classList.remove("sr-only");
  }

  /** "Start a sketch on a plane" over an empty part (FR-HLP-005). */
  private renderEmpty() {
    const el = $("#mc-empty");
    if (el) el.hidden = !this.store || this.mode.kind !== "none" || this.doc.features.length > 0;
  }

  // ---------- DOM: command bar, tree, panel ----------

  private renderAll() { this.renderBar(); this.renderTree(); this.renderPanel(); this.renderEmpty(); }

  /** Label and tooltip of a part command, for the command bar, its flyouts and Ctrl+K. */
  private cmdInfo(id: string): [string, string] {
    const base: Record<string, [string, string]> = {
      sketch: [t("Sketch"), t("Sketch on a plane or a flat face")],
      extrude: [t("Extrude"), t("Extruded boss: adds material from a sketch")],
      cut: [t("Cut"), t("Extruded cut: removes material")],
      revolve: [t("Revolve"), t("Revolve a sketch around a line")],
      fillet: [t("Fillet"), t("Round edges")],
      chamfer: [t("Chamfer"), t("Bevel edges")],
      hole: [t("Hole"), t("Hole: simple, counterbore, countersink and tapped holes at points on a face")],
      thread: [t("Cosmetic thread"), t("Cosmetic thread: thread data on a round edge of a cylinder, drawn as dashed circles")],
      shell: [t("Shell"), t("Shell: hollow the body, leaving picked faces open")],
      draft: [t("Draft"), t("Draft: taper faces by an angle about a neutral plane")],
      lpattern: [t("Linear pattern"), t("Linear pattern: copies of features along one or two directions")],
      cpattern: [t("Circular pattern"), t("Circular pattern: copies of features about an axis")],
      mirror: [t("Mirror"), t("Mirror features, or the whole body, about a plane")],
      spattern: [t("Sketch driven pattern"), t("Sketch driven pattern: a copy at each point of a sketch")],
      tpattern: [t("Table driven pattern"), t("Table driven pattern: copies at X/Y offsets from a table")],
      cvpattern: [t("Curve driven pattern"), t("Curve driven pattern: copies along a sketch curve, a helix or a 3D curve")],
      fpattern: [t("Fill pattern"), t("Fill pattern: copies a hole or a cut over a flat face, in a square or staggered grid")],
      plane: [t("Plane"), t("Reference plane: offset from a plane or face, or at an angle about an edge")],
      axis: [t("Axis"), t("Reference axis: a straight edge, a round face's axis, or two planes")],
      point: [t("Point"), t("Reference point: a vertex, an arc centre, a face centre or an edge midpoint")],
      csys: [t("Coordinate system"), t("Coordinate system: an origin and X and Z directions, for measurements and export")],
      extrefs: [t("External References"), t("External references: the faces of other components this part was built on in context; lock or unlock them")],
    };
    if (base[id]) return base[id];
    const hit = [...P3_TOOLS(), ...SURF_TOOLS(), ...SM_TOOLS(), ...WELD_TOOLS()].find(x => x[0] === id);
    return hit ? [hit[1], hit[2]] : [id, id];
  }

  /** The command a running feature belongs to, to mark its button. */
  private openCmd(d: Feature): string {
    if (d.type === "loft" && d.boundary) return d.op === "cut" ? "boundarycut" : "boundary";
    if ((d.type === "sweep" || d.type === "loft") && d.op === "cut") return `${d.type}cut`;
    if (d.type === "extrude" && d.op === "cut") return "cut";
    if (d.type === "spattern" && d.src === "table") return "tpattern";
    if (d.type === "spattern" && d.src === "curve") return "cvpattern";
    if (d.type === "spattern" && d.src === "fill") return "fpattern";
    if (d.type === "smtab") return "smbase";
    return d.type;
  }

  /** Quick commands at the right of the tab strip (a CAD app keeps them in the menu bar): filter, undo, save. */
  private renderQuick() {
    // the Macros tab's plugin commands go on and off with the mode, as the quick bar's macro buttons do
    queueMicrotask(() => window.dispatchEvent(new Event("mc-quick")));
    const q = $("#mc-quick");
    if (!this.store) { q.hidden = true; q.innerHTML = ""; return; }
    q.hidden = false;
    const m = this.mode, busy = m.kind !== "none" && m.kind !== "sketch", sk = m.kind === "sketch";
    // A disabled button says why (FR-UI-112): `data-why` shows in its tooltip.
    const btn = (id: string, label: string, title: string, on = false, dis = false, why = "") =>
      `<button class="mc-b${on ? " on" : ""}" data-c="${id}" title="${esc(title)}"${on ? ' aria-pressed="true"' : ""}${dis ? " disabled" : ""}${dis && why ? ` data-why="${esc(why)}"` : ""}><span class="mc-i" aria-hidden="true">${ICON_SVG[id] ?? ""}</span><span class="mc-l">${esc(label)}</span></button>`;
    // Inside a feature command, Undo / Redo step the panel's own changes (FR-UI-108).
    const inCmd = m.kind === "feature";
    const canUndo = sk ? this.store.canUndo : inCmd ? this.draftCan(-1) : !busy && this.store.canUndo, canRedo = sk ? this.store.canRedo : inCmd ? this.draftCan(1) : !busy && this.store.canRedo;
    const whyNot = (redo: boolean) => busy && !inCmd ? t("Finish or cancel the command first.") : inCmd ? t(redo ? "Nothing to redo in this command." : "Nothing to undo in this command.") : t(redo ? "Nothing to redo." : "Nothing to undo.");
    q.innerHTML = (sk ? "" : btn("filter", t("Filter"), t("Selection filter: faces, edges, vertices (F5)"), !!document.getElementById("mc-filter") || !(SEL_FILTER.faces && SEL_FILTER.edges && SEL_FILTER.vertices)) + `<div class="mc-sep"></div>`)
      + `<span class="mc-fly">${btn("undo", t("Undo"), inCmd ? t("Undo in this command (Ctrl+Z)") : this.undoTip(), false, !canUndo, whyNot(false))}${sk ? "" : `<button class="mc-caret" data-fly="undo" aria-haspopup="menu" title="${esc(t("Undo list"))}" aria-label="${esc(t("Undo list"))}"${busy || !(this.store.canUndo || this.store.canRedo) ? " disabled" : ""}>${chev("down")}</button>`}</span>`
      + btn("redo", t("Redo"), inCmd ? t("Redo in this command (Ctrl+Y)") : this.undoTip(true), false, !canRedo, whyNot(true))
      + (sk && m.kind === "sketch" ? this.quickSnapButton(m.editor) + this.sketchToggles(m.editor) : "")
      + (sk ? "" : `<div class="mc-sep"></div><span class="mc-fly">${btn("save", t("Save"), t("Save the part as .mcadprt (Ctrl+S)"))}<button class="mc-caret" data-fly="save" aria-haspopup="menu" title="${esc(t("More save options"))}" aria-label="${esc(t("More save options"))}">${chev("down")}</button></span>` + btn("step", t("STEP"), t("Export the body as STEP")))
      + (sk ? "" : this.macroButtons(busy));
    q.querySelectorAll<HTMLButtonElement>("[data-c]").forEach(b => b.addEventListener("click", () => this.command(b.dataset.c!)));
    q.querySelector<HTMLElement>('[data-fly="undo"]')?.addEventListener("click", e => this.historyMenu(e.currentTarget as HTMLElement));
    q.querySelectorAll<HTMLButtonElement>("[data-qt]").forEach(b => b.addEventListener("click", () => this.sketchToggle(b.dataset.qt as "grid" | "gridsnap" | "autorels" | "adddims" | "shade" | "showdims")));
    q.querySelectorAll<HTMLButtonElement>("[data-macro]").forEach(b => b.addEventListener("click", () => this.host.runMacro?.(b.dataset.macro!)));
    q.querySelector<HTMLElement>("[data-qset]")?.addEventListener("click", () => this.host.openSettings?.("sketch"));
    q.querySelector<HTMLElement>('[data-fly="qsnap"]')?.addEventListener("click", e => {
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
      this.quickSnapMenu(r.left, r.bottom + 4, () => $("#mc-quick").querySelector<HTMLElement>('[data-fly="qsnap"]')?.focus());
    });
    q.querySelector<HTMLElement>('[data-fly="save"]')?.addEventListener("click", e => {
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
      this.showMenu([[t("Save as…"), () => void this.save(true)], [t("Snapshots…"), () => void this.showSnapshots()]], r.left - 40, r.bottom + 4,
        () => $("#mc-quick").querySelector<HTMLElement>('[data-fly="save"]')?.focus());
    });
  }

  /** Buttons of the macros pinned to the quick bar (FR-SC-065). */
  private macroButtons(busy: boolean): string {
    const pinned = loadMacros().filter(m => m.pinned);
    if (!pinned.length) return "";
    const why = t("Finish or cancel the command first.");
    return `<div class="mc-sep"></div>` + pinned.map(m => `<button class="mc-b mc-macro" data-macro="${esc(m.id)}" title="${esc(t("Run macro {name}", { name: m.name }))}"${busy ? ` disabled data-why="${esc(why)}"` : ""}><span class="mc-i" aria-hidden="true">${icon("play")}</span><span class="mc-l" translate="no">${esc(m.name)}</span></button>`).join("");
  }

  /** The quick snap button in the quick access bar while sketching (FR-SK-046); shows the active snap. */
  private quickSnapButton(ed: SketchEditor): string {
    const on = ed.quickSnap ? SNAP_KINDS.find(k => k[0] === ed.quickSnap)![1] : null;
    const title = t("Quick snaps: pick one snap type for the next point");
    return `<div class="mc-sep"></div><button class="mc-b mc-qsnap${on ? " on" : ""}" data-fly="qsnap" aria-haspopup="menu" title="${esc(title)}"${on ? ' aria-pressed="true"' : ""}><span class="mc-i" aria-hidden="true">${icon("quickSnap")}</span><span class="mc-l">${esc(on ? t(on) : t("Quick snaps"))} ${chev("down")}</span></button>`;
  }

  /** Grid, snap to grid and automatic relations toggles in the quick access bar while sketching (FR-UI-055). */
  private sketchToggles(ed: SketchEditor): string {
    const tg = (k: string, icon: string, label: string, title: string, on: boolean) =>
      `<button class="mc-b mc-qt${on ? " on" : ""}" data-qt="${k}" title="${esc(title)}" aria-pressed="${on}"><span class="mc-i" aria-hidden="true">${icon}</span><span class="mc-l">${esc(label)}</span></button>`;
    return tg("grid", icon("grid"), t("Grid"), t("Show grid"), ed.grid)
      + tg("gridsnap", icon("gridsnap"), t("Snap to grid"), t("Points that snap to nothing else go to the nearest grid point; hold Ctrl to place freely."), ed.gridSnap)
      + tg("autorels", icon("autorels"), t("Inferences"), t("Lines snap horizontal, vertical, perpendicular, parallel or tangent and keep that relation; hold Ctrl to draw without them."), ed.autoRels)
      + tg("adddims", icon("adddims"), t("Add dimensions"), t("New lines, rectangles, circles and arcs get their sizes as dimensions and the Modify box opens on each."), ed.addDims)
      + tg("shade", icon("shade"), t("Shade"), t("Fill closed regions while sketching, so an outline that does not close shows at once."), ed.shadeRegions)
      + tg("showdims", icon("showdims"), t("Show dimensions"), t("Dimensions on the sketch; off hides them (a selected one still shows) to see the shape."), ed.showDims)
      + (this.host.openSettings ? `<button class="mc-b mc-qset" data-qset="sketch" title="${esc(t("Sketch settings: relations, snaps, grid and display (Ctrl+,)"))}"><span class="mc-i" aria-hidden="true">${icon("settings")}</span><span class="mc-l">${esc(t("Settings"))}</span></button>` : "");
  }

  /** Flips one sketch toggle, remembers it, and keeps the quick bar and the sketch panel in step. */
  private sketchToggle(k: "grid" | "gridsnap" | "autorels" | "adddims" | "shade" | "showdims") {
    const m = this.mode;
    if (m.kind !== "sketch") return;
    const ed = m.editor;
    if (k === "grid") ed.setGrid({ show: !ed.grid });
    else if (k === "gridsnap") ed.setGrid({ snap: !ed.gridSnap, show: ed.gridSnap ? undefined : true });
    else if (k === "adddims") ed.addDims = !ed.addDims;
    else if (k === "shade") { ed.shadeRegions = !ed.shadeRegions; ed.render(); }
    else if (k === "showdims") { ed.showDims = !ed.showDims; ed.render(); }
    else ed.autoRels = !ed.autoRels;
    try {
      // Only the toggle that changed is stored, so the others keep following their defaults.
      if (k === "adddims") localStorage.setItem("mc:skAutoDims", ed.addDims ? "1" : "0");
      else if (k === "shade") localStorage.setItem("mc:skShade", ed.shadeRegions ? "1" : "0");
      else if (k === "showdims") localStorage.setItem("mc:skDims", ed.showDims ? "1" : "0");
      else if (k === "grid") localStorage.setItem("mc:skGrid", ed.grid ? "1" : "0");
      else if (k === "gridsnap") { localStorage.setItem("mc:skGridSnap", ed.gridSnap ? "1" : "0"); localStorage.setItem("mc:skGrid", ed.grid ? "1" : "0"); }
      else localStorage.setItem("mc:autoRels", ed.autoRels ? "1" : "0");
    } catch { /* private mode */ }
    const pm = document.getElementById("mc-pm");
    const box = (a: string, v: boolean) => { const i = pm?.querySelector<HTMLInputElement>(`[data-a=${a}]`); if (i) i.checked = v; };
    box("adddims", ed.addDims);
    this.renderQuick();
    $("#mc-quick").querySelector<HTMLElement>(`[data-qt="${k}"]`)?.focus();
  }

  private wasSketch = false;
  private inBar = false;
  private wasCmd = false;
  /** The fly-out tree is folded to its title row, as a CAD app shows it, until opened (kept per browser). */
  private flyClosed = (() => { try { return localStorage.getItem("mc:flyTree") !== "1"; } catch { return true; } })();

  /**
   * Fly-out tree (FR-UI-003, a CAD app's fly-out feature tree): while a panel is open it fills the Features tab,
   * and the tree itself moves to the top left of the view, so planes and features can still be picked from it.
   * The same `#mc-tree` element moves, so its rows, listeners and selectors stay as they are. Phones keep it in the panel.
   */
  private syncFlyTree() {
    const tree = document.getElementById("mc-tree"), tab = document.getElementById("tab-features");
    if (!tree || !tab) return;
    const fly0 = document.getElementById("mc-treefly");
    const on = !!this.store && this.mode.kind !== "none" && !$("#mc-bar").hidden && !matchMedia("(max-width: 767px)").matches;
    tab.classList.toggle("pm-full", on);
    if (!on) {
      if (fly0) { document.getElementById("ft-search")?.after(tree); fly0.remove(); }
      tree.hidden = false;
      return;
    }
    let fly = fly0;
    if (!fly) {
      fly = document.createElement("div");
      fly.id = "mc-treefly";
      fly.className = "mc-treefly";
      fly.innerHTML = `<button type="button" class="mc-treefly-h" data-a="fly"><span class="mc-treefly-tw" aria-hidden="true"></span><span class="mc-treefly-n" translate="no"></span></button>`;
      fly.querySelector("[data-a=fly]")!.addEventListener("click", () => {
        this.flyClosed = !this.flyClosed;
        try { localStorage.setItem("mc:flyTree", this.flyClosed ? "0" : "1"); } catch { /* private mode */ }
        this.syncFlyTree();
      });
      $("#mc-bar").append(fly);
    }
    if (tree.parentElement !== fly) fly.append(tree);
    const h = fly.querySelector<HTMLElement>("[data-a=fly]")!;
    h.setAttribute("aria-expanded", String(!this.flyClosed));
    h.title = this.flyClosed ? t("Show the feature tree") : t("Fold the feature tree");
    fly.querySelector(".mc-treefly-tw")!.innerHTML = chev(this.flyClosed ? "right" : "down");
    fly.querySelector(".mc-treefly-n")!.textContent = this.fileStem();
    fly.classList.toggle("closed", this.flyClosed);
    tree.hidden = this.flyClosed;
  }

  /** The sketch's state in the status bar: Under Defined (blue), Fully Defined (black) or Over Defined (red). */
  private syncSketchStatus() {
    const el = document.getElementById("st-skdef");
    if (!el) return;
    const m = this.mode;
    if (m.kind !== "sketch" || m.editor.pattern) { el.hidden = true; return; }
    const info = m.editor.info;
    const state = m.editor.empty ? "empty" : isOver(info) ? "over" : info.dof === 0 ? "full" : "under";
    el.hidden = false;
    el.dataset.state = state;
    el.textContent = state === "empty" ? t("Nothing drawn yet") : state === "over" ? t("Over defined") : state === "full" ? t("Fully defined") : t("Under defined, {n} DOF", { n: info.dof });
    el.title = state === "under" ? t("Under defined, {n} DOF", { n: info.dof }) + " · " + t("Blue: under defined, can still move") : state === "full" ? t("Fully defined by dimensions and relations") : t("Red: over defined, relations or dimensions conflict");
  }

  private renderBar() {
    this.followAsmEdit();
    this.syncSketchStatus();
    const bar = $("#mc-bar");
    if (!this.store) { bar.hidden = true; $("#mc-confirm").hidden = true; this.renderQuick(); return; }
    bar.hidden = false;
    const m = this.mode;
    // Entering a sketch selects the Sketch tab; leaving it goes back to Features (FR-UI-013).
    if ((m.kind === "sketch") !== this.wasSketch) {
      this.wasSketch = m.kind === "sketch";
      this.inBar = true;
      selectCmTab(this.wasSketch ? "sketch" : "features");
      this.inBar = false;
    }
    document.getElementById("app")!.classList.toggle("mc-cmd", m.kind !== "none");
    // A command takes the left panel to the Feature tab (FR-UI-003), once as it starts.
    if ((m.kind !== "none") !== this.wasCmd) { this.wasCmd = m.kind !== "none"; if (this.wasCmd) this.host.selectLeftTab("features"); }
    this.syncFlyTree();
    this.syncSketchSection();
    this.syncModeStatus();
    $("#mc-confirm").hidden = m.kind === "none";
    if (m.kind !== "none") document.getElementById("mc-crumbs")?.remove();
    if (m.kind !== this.crumbMode) { this.crumbMode = m.kind; this.crumbAt = null; this.placeCrumbs(); }
    $("#mc-ok").title = m.kind === "sketch" ? t("Exit sketch (Enter)") : t("OK (Enter)");
    $("#mc-ok").setAttribute("aria-label", $("#mc-ok").title);
    const btn = (id: string, label: string, title: string, on = false, dis = false) =>
      `<button class="mc-b${on ? " on" : ""}" data-c="${id}" title="${esc(title)}"${on ? ' aria-pressed="true"' : ""}${dis ? " disabled" : ""}><span class="mc-i" aria-hidden="true">${ICON_SVG[id] ?? ""}</span><span class="mc-l">${esc(label)}</span></button>`;
    let html: string;
    // While a sketch is open the Sketch tab shows its tools; the other tabs keep their commands, and picking one
    // exits the sketch and starts the feature on it (FR-SK-004).
    if (m.kind === "sketch" && cmTab() === "sketch") {
      const tool = m.editor.tool;
      const tools: [SkTool, string, string][] = [
        ["select", t("Select"), t("Select and drag (Esc)")], ["line", t("Line"), t("Line (L)")], ["cline", t("Centerline"), t("Centerline: construction lines for mirrors, revolve axes and symmetry")], ["mline", t("Midpoint line"), t("Midpoint line: the middle, then one end")], ["rect", t("Rectangle"), t("Corner rectangle (R)")],
        ["crect", t("Centre rect"), t("Centre rectangle")],
        ["rect3", t("3-pt rectangle"), t("3-point corner rectangle: two corners, then the width")], ["crect3", t("3-pt centre rect"), t("3-point centre rectangle: centre, middle of a side, then a corner")], ["pgram", t("Parallelogram"), t("Parallelogram: three corners")], ["circle", t("Circle"), t("Circle (C)")], ["circle3", t("3-pt circle"), t("Circle through three points")], ["pcircle", t("Perimeter circle"), t("Perimeter circle: click three points or curves; it touches the lines, circles and arcs")],
        ["arc", t("Arc"), t("Centre-point arc (A)")], ["arc3", t("3-pt arc"), t("Arc through start, end and a point on it")], ["tarc", t("Tangent arc"), t("Tangent arc: from the end of a line or arc, tangent to it")],
        ["polygon", t("Polygon"), t("Polygon: centre, then a corner")], ["slot", t("Slot"), t("Straight slot: two centres, then the width (W)")],
        ["cslot", t("Centre slot"), t("Centerpoint straight slot: the centre, one end, then the width")], ["aslot", t("Arc slot"), t("Centerpoint arc slot: the arc's centre, start, end, then the width")],
        ["aslot3", t("3-pt arc slot"), t("3-point arc slot: start, end, a point on the arc, then the width")],
        ["spline", t("Spline"), t("Spline: click points it passes through; double-click ends it")], ["sspline", t("Style spline"), t("Style spline: click its control points; double-click ends it")], ["ellipse", t("Ellipse"), t("Ellipse: centre, end of the major axis, then a point on it")], ["earc", t("Partial ellipse"), t("Partial ellipse: centre, major axis, start, then end")], ["parabola", t("Parabola"), t("Parabola: focus, vertex, then the start and the end")], ["conic", t("Conic"), t("Conic: start, end, the top vertex, then a point that sets rho")], ["eqn", t("Equation curve"), t("Equation driven curve: y = f(x), or x(t) and y(t)")], ["point", t("Point"), t("Point (P)")], ["text", t("Text"), t("Text: letters for embossing or engraving, from the bundled fonts")],
        ["trim", t("Trim"), t("Trim: click the piece of a curve to remove (T)")], ["extend", t("Extend"), t("Extend a line or arc to the next curve (E)")], ["split", t("Split"), t("Split a line or arc where you click")], ["jog", t("Jog line"), t("Jog line: click a line where the jog starts, then where it ends and how far it steps out")], ["segment", t("Segment"), t("Segment: divide a line, arc or circle into equal pieces")],
        ["fillet", t("Fillet"), t("Sketch fillet: click a corner where two lines meet")], ["chamfer", t("Chamfer"), t("Sketch chamfer: click a corner where two lines meet")],
        ["offset", t("Offset"), t("Offset entities: copies curves at a distance, on the side you choose (O)")], ["convert", t("Convert"), t("Convert entities: copy model edges into the sketch")], ["intersect", t("Intersection curve"), t("Intersection curve: where the sketch plane cuts model faces")],
        ["dim", t("Dimension"), t("Smart dimension (D)")],
        ["hord", t("Horizontal ordinate"), t("Horizontal ordinate dimensions: X distances from one base")], ["vord", t("Vertical ordinate"), t("Vertical ordinate dimensions: Y distances from one base")],
      ];
      // Related tools share one button with a flyout (CAD-app-style): the button shows the last one used.
      const groups: SkTool[][] = [["select"], ["dim", "hord", "vord"], ["line", "cline", "mline", "spline", "sspline", "eqn"], ["rect", "crect", "rect3", "crect3", "pgram", "polygon"], ["circle", "circle3", "pcircle", "ellipse", "earc", "parabola", "conic"], ["arc", "arc3", "tarc"], ["slot", "cslot", "aslot", "aslot3"], ["point", "text"], ["trim", "extend", "split", "jog", "segment"], ["fillet", "chamfer"], ["offset", "convert", "intersect"]];
      const info = new Map(tools.map(x => [x[0], x]));
      html = `<div class="mc-g" role="group" aria-label="${esc(t("Sketch"))}">${groups.map(g => {
        const cur = g.includes(tool) ? tool : (this.flyLast.get(g[0]) as SkTool | undefined) ?? g[0];
        const [id, l, ti] = info.get(cur)!;
        if (g.length === 1) return btn(`sk:${id}`, l, ti, tool === id);
        return `<span class="mc-fly">${btn(`sk:${id}`, l, ti, tool === id)}<button class="mc-caret" data-fly="${g[0]}" aria-haspopup="menu" title="${esc(t("More tools like this"))}" aria-label="${esc(t("More tools like this"))}: ${esc(l)}">${chev("down")}</button></span>`;
      }).join("")}</div>`
        + `<div class="mc-sep"></div><div class="mc-g">${btn("cons", t("Construction"), t("Construction geometry (Q): turns the selected curves into dashed construction lines or back; with nothing selected, the curves you draw next are construction lines"), m.editor.forCons)}`
        // What changes or brings in curves: three named menus (the first two show the command used last).
        + (["skmirror", "skmove"] as const).map(key => {
          const on = key === "skmirror" && !!m.editor.dynMirror, cur = on ? "skdynmirror" : this.flyLast.get(key) ?? key, [l, ti] = this.skCmd(cur);
          return `<span class="mc-fly">${btn(cur, l, ti, on)}<button class="mc-caret" data-fly="${key}" aria-haspopup="menu" title="${esc(t("More tools like this"))}" aria-label="${esc(t("More tools like this"))}: ${esc(l)}">${chev("down")}</button></span>`;
        }).join("")
        + `<button class="mc-b" data-fly="skins" aria-haspopup="menu" title="${esc(t("Insert a drawing, a picture or a block into the sketch"))}"><span class="mc-i" aria-hidden="true">${ICON_SVG.skpic}</span><span class="mc-l">${esc(t("Insert"))} ${chev("down")}</span></button>`
        + `${btn("sksec", ...this.skCmd("sksec"), this.skSection)}</div>`
        + `<div class="mc-sep"></div><div class="mc-g mc-keepg" role="group" aria-label="${esc(t("Features from this sketch"))}">${(["extrude", "cut", "revolve"] as const).map(id => { const [l, ti] = this.cmdInfo(id); return btn(id, l, ti); }).join("")}</div>`
        + `<div class="mc-sep"></div><div class="mc-g mc-keepg">${btn("exit", t("Exit sketch"), t("Exit sketch (Enter)"))}</div>`;
    } else {
      // Command manager tabs (FR-UI-010): Features, Sketch, Surfaces, Weldments; Evaluate is main.ts's pane.
      const open = m.kind === "feature" ? this.openCmd(m.draft) : m.kind === "plane" ? "sketch" : null;
      const one = (id: string) => { const [l, ti] = this.cmdInfo(id); return btn(id, l, ti, open === id); };
      const fly = (key: string) => {
        const ids = CM_FLY[key];
        const cur = ids.find(id => id === open) ?? ids.find(id => id === this.flyLast.get(key)) ?? ids[0];
        const [l, ti] = this.cmdInfo(cur);
        return `<span class="mc-fly">${btn(cur, l, ti, open === cur)}<button class="mc-caret" data-fly="${key}" aria-haspopup="menu" title="${esc(t("More tools like this"))}" aria-label="${esc(t("More tools like this"))}: ${esc(l)}">${chev("down")}</button></span>`;
      };
      const group = (label: string, inner: string) => `<div class="mc-g" role="group" aria-label="${esc(label)}">${inner}</div>`;
      const sep = `<div class="mc-sep"></div>`;
      const tab = cmTab();
      html = tab === "sketch" ? group(t("Sketch"), one("sketch") + one("sketch3d"))
        + `<p class="cm-note muted">${esc(t("Pick a plane or a flat face, then Sketch; the sketch tools show here while you draw."))}</p>`
        : tab === "surfaces" ? group(t("Surfaces"), SURF_TOOLS().map(([id]) => one(id)).join(""))
        : tab === "sheetmetal" ? (() => {
          // Sheet metal tab (FR-FT-120): Flatten stays pressed while the flat pattern shows.
          const flat = this.doc.features.some(f => f.type === "smflat" && !f.suppressed);
          return group(t("Sheet Metal"), SM_TOOLS().map(([id]) => id === "smflat" ? (() => { const [l, ti] = this.cmdInfo(id); return btn(id, l, ti, flat); })() : one(id)).join(""));
        })()
        : tab === "weldments" ? group(t("Weldments"), WELD_TOOLS().map(([id]) => one(id)).join(""))
        : group(t("Sketch"), one("sketch")) + sep
          + group(t("Boss"), one("extrude") + one("revolve") + fly("sweep")) + sep
          + group(t("Cut"), one("cut") + one("hole") + fly("sweepcut")) + sep
          + group(t("Features"), one("fillet") + one("chamfer") + fly("pattern") + one("rib") + one("shell") + one("draft") + one("thread")) + sep
          + group(t("Reference geometry"), fly("plane") + fly("curves")) + sep
          + group(t("Bodies"), fly("bodies") + fly("direct"));
    }
    $("#mc-tools").innerHTML = html;
    this.renderQuick();
    $("#mc-tools").querySelectorAll<HTMLButtonElement>("[data-c]").forEach(b => b.addEventListener("click", () => this.command(b.dataset.c!)));
    $("#mc-tools").querySelectorAll<HTMLButtonElement>("[data-fly]").forEach(b => b.addEventListener("click", () => {
      const mm = this.mode;
      const key = b.dataset.fly!;
      if (CM_FLY[key] && (mm.kind !== "sketch" || cmTab() !== "sketch")) {
        const r = b.getBoundingClientRect();
        this.showMenu(CM_FLY[key].map(id => [this.cmdInfo(id)[0], () => { if (id !== "cutlist") this.flyLast.set(key, id); this.command(id); }, ICON_SVG[id]] as [string, () => void, string]), r.left - 40, r.bottom + 4,
          () => $("#mc-tools").querySelector<HTMLElement>(`[data-fly="${key}"]`)?.focus());
        return;
      }
      if (mm.kind !== "sketch" || cmTab() !== "sketch") return;
      if (SK_FLY[key]) {
        const r = b.getBoundingClientRect();
        this.showMenu(SK_FLY[key].map(id => [this.skCmd(id)[0], () => { if (key !== "skins") this.flyLast.set(key, id); this.command(id); this.renderBar(); }, ICON_SVG[id]] as [string, () => void, string]), r.left - 40, r.bottom + 4,
          () => $("#mc-tools").querySelector<HTMLElement>(`[data-fly="${key}"]`)?.focus());
        return;
      }
      const g = ({ line: ["line", "cline", "mline", "spline", "sspline", "eqn"], rect: ["rect", "crect", "rect3", "crect3", "pgram", "polygon"], circle: ["circle", "circle3", "pcircle", "ellipse", "earc", "parabola", "conic"], arc: ["arc", "arc3", "tarc"], slot: ["slot", "cslot", "aslot", "aslot3"], trim: ["trim", "extend", "split", "jog", "segment"], fillet: ["fillet", "chamfer"], offset: ["offset", "convert", "intersect"], dim: ["dim", "hord", "vord"], point: ["point", "text"] } as Record<string, SkTool[]>)[key];
      const label: Record<string, string> = { point: t("Point"), text: t("Text"), line: t("Line"), cline: t("Centerline"), mline: t("Midpoint line"), spline: t("Spline"), sspline: t("Style spline"), rect: t("Corner rectangle"), crect: t("Centre rectangle"), rect3: t("3-point corner rectangle"), crect3: t("3-point centre rectangle"), pgram: t("Parallelogram"), polygon: t("Polygon"), circle: t("Circle"), circle3: t("3-point circle"), pcircle: t("Perimeter circle"), arc: t("Centre-point arc"), arc3: t("3-point arc"), tarc: t("Tangent arc"), slot: t("Straight slot"), cslot: t("Centerpoint straight slot"), aslot: t("Centerpoint arc slot"), aslot3: t("3-point arc slot"), ellipse: t("Ellipse"), earc: t("Partial ellipse"), parabola: t("Parabola"), conic: t("Conic"), eqn: t("Equation driven curve"), trim: t("Trim"), extend: t("Extend"), split: t("Split"), jog: t("Jog line"), segment: t("Segment"), fillet: t("Sketch fillet"), chamfer: t("Sketch chamfer"), offset: t("Offset entities"), convert: t("Convert entities"), intersect: t("Intersection curve"), dim: t("Smart dimension"), hord: t("Horizontal ordinate"), vord: t("Vertical ordinate") };
      const r = b.getBoundingClientRect();
      this.showMenu(g.map(id => [label[id], () => { this.flyLast.set(g[0], id); mm.editor.setTool(id); this.renderBar(); this.renderPanel(); }, ICON_SVG[`sk:${id}`]] as [string, () => void, string]), r.left - 40, r.bottom + 4,
        () => $("#mc-tools").querySelector<HTMLElement>(`[data-fly="${b.dataset.fly}"]`)?.focus());
    }));
  }

  /** A sketch command's name and tooltip. */
  private skCmd(id: string): [string, string] {
    switch (id) {
      case "skmirror": return [t("Mirror"), t("Mirror entities about a line; select them first or after")];
      case "skdynmirror": return [t("Dynamic mirror"), t("Dynamic mirror: select a line, click, then draw; each new entity is mirrored about it")];
      case "sklpat": return [t("Linear pattern"), t("Linear sketch pattern: select entities, then set count and spacing")];
      case "skcpat": return [t("Circular pattern"), t("Circular sketch pattern: select entities (and a centre point), then set count and angle")];
      case "skmove": return [t("Move"), t("Move or copy entities by a distance")];
      case "skrot": return [t("Rotate"), t("Rotate entities about a point")];
      case "skscale": return [t("Scale"), t("Scale entities about a point")];
      case "skstretch": return [t("Stretch"), t("Stretch entities: select points or one end of a shape, then move them; lines ending there stretch")];
      case "skdxf": return [t("DXF"), t("Import a DXF drawing into the sketch")];
      case "skpic": return [t("Sketch Picture"), t("Sketch picture: an image on the sketch plane to trace over")];
      case "skblock": return [t("Make Block"), t("Make block: the selected entities become one block you can insert again, move, turn and scale")];
      case "skinsblk": return [t("Insert Block"), t("Insert block: another copy of a block of this part, or one saved to a file")];
      default: return [t("Section"), t("Section view at the sketch plane: hides the material in front of it")];
    }
  }

  /** Last pointer position over the view (where the shortcut bar opens). */
  private pointer: { x: number; y: number } | null = null;

  /** The feature whose dimensions are shown on the model (FR-UI-115), and the document a Modify box previews. */
  private instant: string | null = null;
  private instantDoc: PartDoc | null = null;

  /** The dimensions a feature shows on the model: its sketch's driving dimensions and its own depth. */
  private instantItems(f: Feature): ModelItem[] {
    if (!this.last) return [];
    const sk = "sketch" in f && typeof f.sketch === "string" ? f.sketch : f.type === "sketch" ? f.id : null;
    let items: ModelItem[] = [];
    try { items = modelItems(this.doc, this.last.frames).items; } catch { return []; }
    return items.filter(it => (sk && it.src.startsWith(`${sk}:`)) || it.src === `${f.id}:depth`);
  }

  /** A feature's own values shown beside its dimensions (FR-UI-115): angles, radii, thicknesses, counts… */
  private featureValues(f: Feature): { key: string; q: "length" | "angle" | "count"; label: string }[] {
    if (f.type === "sketch" || f.type === "sketch3d" || f.suppressed) return [];
    const g = f as unknown as Record<string, unknown>, out: { key: string; q: "length" | "angle" | "count"; label: string }[] = [];
    for (const [key, q, label] of INSTANT_VALUES) {
      if (f.type === "extrude" && key === "depth") continue;
      // The revolve angle has its own drag handle with the value on it.
      if (f.type === "revolve" && key === "angle") continue;
      if (key === "depth" && typeof g.end === "string" && g.end !== "blind") continue;
      const v = g[key];
      if (q === "count" ? typeof v === "number" : !!v && typeof v === "object" && typeof (v as Num).v === "number") out.push({ key, q, label: t(label) });
    }
    return out;
  }

  private hasInstant(f: Feature) { return this.instantItems(f).length > 0 || this.featureValues(f).length > 0; }

  /** Double-click on the model: the dimensions of the feature that made the face or edge show on it, as in other CAD apps; again: its sketch opens. */
  showInstant(x: number, y: number) {
    if (!this.store || !this.last || this.mode.kind !== "none") return;
    const hit = this.host.edgeAt(x, y);
    const faceId = hit?.edge ? hit.edge.faces[0] : hit?.faceId;
    const id = faceId != null ? this.last.faceNames[faceId]?.split(":")[0] : undefined;
    const f = id ? this.store.feature(id) : undefined;
    if (!f || f.suppressed) { this.hideInstant(); return; }
    this.hideShortcutBar();
    // Again on a face of the feature whose dimensions show (or one with none to show): its sketch opens (gap list M6).
    const sk = (f as { sketch?: unknown }).sketch;
    const own = typeof sk === "string" && this.store.feature(sk)?.type === "sketch" ? sk : null;
    // The first click of this double-click has just hidden them: that counts as still shown.
    const shown = this.instant ?? (this.instantGone && performance.now() - this.instantGone.at < 900 ? this.instantGone.id : null);
    if (own && (shown === f.id || !this.hasInstant(f))) { this.hideInstant(); void this.editSketch(own); return; }
    if (!this.hasInstant(f)) { this.hideInstant(); toast(t("{name} has no dimensions to show on the model.", { name: f.name })); return; }
    this.instant = f.id;
    this.selected = f.id;
    this.renderTree();
    this.drawDecor();
  }

  /** The feature whose dimensions were hidden last, and when (a double-click's first click hides them). */
  private instantGone: { id: string; at: number } | null = null;
  hideInstant() {
    if (!this.instant) return;
    this.instantGone = { id: this.instant, at: performance.now() };
    this.instant = null;
    this.drawDecor();
  }

  /** Draws the shown feature's dimensions: lines in the view and a value label on each. */
  private drawInstant() {
    const f = this.instant ? this.store?.feature(this.instant) : undefined;
    if (!f || this.mode.kind !== "none") { if (this.mode.kind !== "none") this.instant = null; return; }
    const dark = document.documentElement.dataset.theme === "dark";
    const fu = UNITS[units.current].f, dec = units.decimals ?? this.doc.units.decimals;
    const pos: number[] = [];
    const layer = $("#mc-layer");
    for (const it of this.instantItems(f)) {
      const [a, b] = it.p;
      let mid: V3;
      if (it.k === "lin") {
        // Along a direction: the dimension line runs from the first point along it, with a leg to the second.
        let e = b;
        if (it.dir) { const k = (b[0] - a[0]) * it.dir[0] + (b[1] - a[1]) * it.dir[1] + (b[2] - a[2]) * it.dir[2]; e = [a[0] + it.dir[0] * k, a[1] + it.dir[1] * k, a[2] + it.dir[2] * k]; pos.push(...e, ...b); }
        pos.push(...a, ...e);
        mid = [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2, (a[2] + e[2]) / 2];
      } else {
        const o: V3 = it.k === "dia" ? [2 * a[0] - b[0], 2 * a[1] - b[1], 2 * a[2] - b[2]] : a;
        pos.push(...o, ...b);
        mid = b;
      }
      const el = document.createElement("button");
      el.type = "button";
      el.className = "mc-fdim";
      el.dataset.src = it.src;
      el.dataset.at = JSON.stringify(mid);
      el.setAttribute("translate", "no");
      el.textContent = `${it.k === "rad" ? "R" : it.k === "dia" ? "Ø" : ""}${trimNum(it.value * fu, dec)}`;
      el.title = t("{name}: click to change", { name: it.name });
      el.addEventListener("click", ev => { ev.stopPropagation(); this.editInstant(it.src, el); });
      layer.appendChild(el);
    }
    this.lines(pos, dark ? 0x8ab4ff : 0x1d4ed8, 1.4);
    // The feature's own values (angle, radius, thickness, count…) stacked by the middle of its faces.
    const at = this.calloutPoint(f), g = f as unknown as Record<string, unknown>;
    if (at) this.featureValues(f).forEach((fv, row) => {
      const v = g[fv.key] as Num | number;
      const el = document.createElement("span");
      el.className = "mc-callout mc-ival";
      el.dataset.at = JSON.stringify(at);
      el.dataset.row = String(row);
      el.dataset.v = fv.key;
      const b = document.createElement("button");
      b.type = "button";
      b.className = "mc-handle";
      b.dataset.src = `${f.id}:${fv.key}`;
      b.textContent = `${fv.label}: ${typeof v === "number" ? v : fv.q === "angle" ? `${trimNum(v.v * 180 / Math.PI, dec)}°` : trimNum(v.v * fu, dec)}`;
      b.title = t("{name}: click to change", { name: fv.label });
      b.addEventListener("click", ev => { ev.stopPropagation(); this.editInstant(`${f.id}:${fv.key}`, b); });
      el.append(b);
      layer.appendChild(el);
    });
    this.placeCallouts();
  }

  /** Opens the Modify box on a shown feature dimension; ⟲ rebuilds with the typed value, ✓ keeps it as one undo step. */
  private editInstant(src: string, el: HTMLElement) {
    if (!this.store) return;
    const [fid, key] = src.split(":");
    const f = this.store.feature(fid);
    if (!f) return;
    const fu = UNITS[units.current].f;
    let num: Num, title: string, q: "length" | "angle" | "count" = "length";
    const fv = f.type === "extrude" && key === "depth" ? undefined : this.featureValues(f).find(x => x.key === key);
    if (key === "depth" && f.type === "extrude") { num = f.depth; title = `${t("Depth")}@${f.name}`; }
    else if (fv) {
      const raw = (f as unknown as Record<string, unknown>)[key] as Num | number;
      num = typeof raw === "number" ? { v: raw } : raw;
      q = fv.q;
      title = `${fv.label}@${f.name}`;
    } else if (f.type === "sketch") {
      const d = f.dims.find(x => x.id === key);
      if (!d) return;
      num = d.val;
      title = `${d.name}@${f.name}`;
    } else return;
    const value = num.expr ?? (q === "count" ? String(num.v) : trimNum(q === "angle" ? num.v * 180 / Math.PI : num.v * fu, 6));
    const canFlip = FLIP_TYPES.has(f.type) && (key === "depth" || key === "distance" || key === "offset" || key === "angle" || key === "spacing");
    let flipped = false;
    // The document with the typed value (and the direction reversed, when asked), or an error.
    const docWith = (text: string): PartDoc | string | null => {
      let v: number;
      if (q === "count") {
        v = Number(text.trim());
        if (!Number.isInteger(v) || v < 1) return t("Enter a whole number of 1 or more.");
        if (v === num.v && !flipped) return null;
      } else {
        try { v = q === "angle" ? evaluate(text, "angle", "deg", evalVars(this.doc, units.current).values) : evaluate(text, "length", units.current, evalVars(this.doc, units.current).values); }
        catch (err) { return t((err as ExprError).key ?? String(err), (err as ExprError).params); }
        if (!(v > 0)) return t("The value must be more than 0.");
      }
      const val: Num = q === "count" || isPlain(text) ? { v } : { v, expr: text.trim() };
      if (!flipped && q !== "count" && Math.abs(v - num.v) < 1e-12 && (num.expr ?? "") === (val.expr ?? "")) return null;
      const d = structuredClone(this.doc);
      const g = d.features.find(x => x.id === fid)!;
      if (flipped) { const gf = g as { flip?: boolean }; if (gf.flip) delete gf.flip; else gf.flip = true; }
      if (fv) (g as unknown as Record<string, unknown>)[key] = q === "count" ? v : val;
      else if (g.type === "extrude") g.depth = val;
      else if (g.type === "sketch") {
        g.dims.find(x => x.id === key)!.val = val;
        if (solve(g).status !== "ok") return t("That value cannot be reached with the other relations and dimensions.");
      }
      return d;
    };
    const unpreview = () => { if (this.instantDoc) { this.instantDoc = null; void this.rebuild(); } };
    el.classList.add("on");
    const r = el.getBoundingClientRect();
    new ModifyBox({
      at: { x: r.right, y: r.top + r.height / 2 },
      title,
      value,
      step: q === "count" ? getPref("countStep") : stepFor(q, units.current),
      incKey: q,
      // Reverse direction (FR-UI-114) for features that have one: previewed with the value, kept by ✓.
      ...(canFlip ? { reverse: () => { flipped = !flipped; } } : {}),
      preview: text => {
        const d = docWith(text);
        if (typeof d === "string") { toast(d, "error"); return; }
        if (!d) { unpreview(); return; }
        this.instantDoc = d;
        void this.rebuild();
      },
      accept: text => {
        el.classList.remove("on");
        if (!this.store) return true;
        const d = docWith(text);
        if (typeof d === "string") { toast(d, "error"); unpreview(); return true; }
        if (!d) { unpreview(); return true; }
        this.instantDoc = null;
        const g = d.features.find(x => x.id === fid)!;
        this.store.change(`Change ${title}`, doc => { const i = doc.features.findIndex(x => x.id === fid); if (i >= 0) doc.features[i] = structuredClone(g); });
        return true;
      },
      cancel: () => { el.classList.remove("on"); unpreview(); },
    });
  }

  /** Where Shift+D put the breadcrumbs and the confirmation corner (FR-SEL-009); null = their usual places. */
  private crumbAt: { x: number; y: number } | null = null;
  private crumbMode = "none";

  /**
   * Selection breadcrumbs (FR-SEL-009): after a pick, the chain from the picked face or edge up to the part (face →
   * feature → sketch → body → part) at the top left of the view. Hovering a crumb lights it up, a click selects it as
   * in the tree, a right-click opens its tree menu.
   */
  private showCrumbs(pick: { edge?: EdgeInfo; faceId?: number; plane?: PlaneRef } | null) {
    const list: { id: string; icon: string; label: string }[] = [];
    if (this.mode.kind === "none" && this.store && this.last && pick) {
      const fid = pick.edge ? pick.edge.faces[0] : pick.faceId;
      if (fid != null) {
        list.push({ id: "", icon: icon(pick.edge ? "edge" : "face"), label: pick.edge ? t("Edge") : t("Face") });
        const f = this.store.feature(this.last.faceNames[fid]?.split(":")[0] ?? "");
        if (f) {
          list.push({ id: f.id, icon: f.type === "extrude" && f.op === "cut" ? ICONS.cut : ICONS[f.type] ?? icon("body"), label: featureLabel(f.name) });
          const sk = "sketch" in f && typeof f.sketch === "string" ? this.store.feature(f.sketch) : undefined;
          if (sk) list.push({ id: sk.id, icon: ICONS.sketch, label: featureLabel(sk.name) });
        }
        let at = 0;
        for (const b of this.last.bodies ?? []) {
          const n = b.faces ?? 0;
          if (fid >= at && fid < at + n) { list.push({ id: `body:${b.key}`, icon: icon("body"), label: this.bodyName(b.key) }); break; }
          at += n;
        }
      } else if (pick.plane && ("std" in pick.plane || "plane" in pick.plane)) {
        list.push({ id: "std" in pick.plane ? `std:${pick.plane.std}` : pick.plane.plane, icon: ICONS.plane, label: this.refLabel(pick.plane) });
      }
      if (list.length) list.push({ id: "part", icon: ICONS.part, label: this.displayName() });
    }
    let el = document.getElementById("mc-crumbs");
    if (!list.length) { el?.remove(); if (this.mode.kind === "none") this.crumbAt = null; return; }
    if (!el) {
      el = document.createElement("nav");
      el.id = "mc-crumbs";
      el.className = "mc-crumbs";
      el.setAttribute("aria-label", t("Selection breadcrumbs"));
      $("#mc-bar").append(el);
    }
    el.innerHTML = list.map((c, i) => (i ? `<span class="mc-crumb-sep" aria-hidden="true">›</span>` : "")
      + `<button class="mc-crumb${c.id ? "" : " here"}"${c.id ? ` data-id="${esc(c.id)}"` : ` aria-current="true"`} translate="no">${c.icon}${esc(c.label)}</button>`).join("");
    this.placeCrumbs();
    el.querySelectorAll<HTMLElement>(".mc-crumb[data-id]").forEach(b => {
      const id = b.dataset.id!;
      b.addEventListener("pointerenter", () => this.setHover(id, "tree"));
      b.addEventListener("pointerleave", () => { if (this.hoverId === id) this.setHover(null, "tree"); });
      b.addEventListener("click", () => this.selectRow(id));
      b.addEventListener("contextmenu", e => { e.preventDefault(); this.selectRow(id); this.openMenu(id, e.clientX, e.clientY); });
    });
  }

  private hideCrumbs() { this.showCrumbs(null); }

  /** Selects a Features tree row as a click on it would (opening folded folders on the way). */
  private selectRow(id: string) {
    this.setHover(null, "tree");
    this.selected = id;
    if (id.startsWith("body:")) this.closedFolders.delete("bodies");
    this.renderTree();
    this.drawDecor();
    document.querySelector(`#mc-tree .ft-row[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "nearest" });
  }

  /** Shift+D: the breadcrumbs and the confirmation corner come to the cursor (FR-SEL-009). */
  private crumbsToCursor() {
    if (!this.pointer) return;
    this.crumbAt = { ...this.pointer };
    this.placeCrumbs();
  }

  private placeCrumbs() {
    const vr = this.host.vp.getBoundingClientRect(), at = this.crumbAt;
    for (const el of [document.getElementById("mc-crumbs"), document.getElementById("mc-confirm")]) {
      if (!el) continue;
      el.classList.toggle("at-cursor", !!at);
      if (!at) { el.style.left = el.style.top = ""; continue; }
      const crumbs = el.id === "mc-crumbs", w = el.offsetWidth || 120, h = el.offsetHeight || 40;
      // The crumbs sit just below-right of the cursor, the corner just above-right, both kept inside the view.
      const x = Math.max(vr.left + 4, Math.min(at.x + 12, vr.right - w - 4));
      const y = Math.max(vr.top + 4, Math.min(at.y + (crumbs ? 16 : -h - 12), vr.bottom - h - 4));
      el.style.left = `${x}px`; el.style.top = `${y}px`;
    }
  }


  /** The S-key shortcut bar: the commands for the current mode in a small bar at the cursor. */
  showShortcutBar() {
    const m = this.mode;
    this.hideShortcutBar();
    this.ctxPick = null;
    const items: [string, string][] = m.kind === "sketch"
      ? [["sk:line", t("Line")], ["sk:rect", t("Rectangle")], ["sk:circle", t("Circle")], ["sk:arc", t("Arc")], ["sk:slot", t("Slot")], ["sk:trim", t("Trim")], ["sk:offset", t("Offset")], ["sk:fillet", t("Fillet")], ["sk:dim", t("Dimension")], ["sk:select", t("Select")]]
      : [["sketch", t("Sketch")], ["extrude", t("Extrude")], ["cut", t("Cut")], ["revolve", t("Revolve")], ["fillet", t("Fillet")], ["chamfer", t("Chamfer")], ["plane", t("Plane")]];
    const vr = this.host.vp.getBoundingClientRect();
    this.popBar("mc-sbar", t("Shortcut bar"), items, this.pointer ?? { x: vr.left + vr.width / 2, y: vr.top + vr.height / 2 }, false);
  }

  /**
   * The context toolbar (FR-UI-026): after a click picks a face or an edge, the commands for it in a small
   * bar by the cursor, as in other CAD apps. It fades as the pointer moves away and goes at 160 px.
   */
  showContextBar(at: { x: number; y: number }, other = false) {
    this.hideShortcutBar();
    if (this.mode.kind !== "none" || !this.store || !this.last) return;
    const items: [string, string][] = [];
    const names = this.last.faceNames;
    const owner = (faceId: number) => {
      const id = names[faceId]?.split(":")[0];
      const f = id ? this.store!.feature(id) : undefined;
      return f && !f.suppressed ? f : undefined;
    };
    const addOwner = (f: Feature | undefined) => {
      if (!f) return;
      if ("sketch" in f && typeof f.sketch === "string" && this.store!.feature(f.sketch)) items.push([`editsk:${f.sketch}`, t("Edit sketch")]);
      items.push([`edit:${f.id}`, t("Edit feature")]);
    };
    // The entity under the click: with one entity already picked, Smart measure keeps that one as its selection.
    // Select other (Alt+click) picks a face behind the one under the cursor: the bar follows that pick.
    const sf = other ? this.host.selectedFace() : null;
    const hit = other ? (sf != null ? { faceId: sf } : null) : this.host.edgeAt(at.x, at.y);
    const edge = hit?.edge ?? null;
    const fid = edge ? null : hit?.faceId ?? null;
    this.ctxPick = { edge: edge ?? undefined, faceId: fid ?? undefined };
    const pushWas = this.pushFace;
    this.pushFace = !other && fid != null && this.host.viewer.parts[0]?.data.faces[fid]?.type === "plane" && !!names[fid] ? fid : null;
    if (pushWas !== this.pushFace) this.drawDecor();
    if (edge) {
      items.push(["fillet", t("Fillet")], ["chamfer", t("Chamfer")]);
      const a = owner(edge.faces[0]), b = owner(edge.faces[1]);
      addOwner(a);
      if (b && b !== a) addOwner(b);
    } else if (fid != null) {
      const face = this.host.viewer.parts[0]?.data.faces[fid];
      if (face?.type === "plane") items.push(["sketch", t("Sketch")], ["normal", t("Normal to")]);
      addOwner(owner(fid));
    } else {
      // A standard or reference plane drawn in the view: select it (as in the tree) and offer Sketch, Normal to.
      const v = this.host.viewer, r = v.renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(((at.x - r.left) / r.width) * 2 - 1, -((at.y - r.top) / r.height) * 2 + 1);
      // Only off the model: a click on the body (even one the selection filter skips) never picks a plane behind it.
      const body = v.pickMeshes(ndc);
      const rc = new THREE.Raycaster();
      rc.setFromCamera(ndc, v.camera);
      const ph = body ? undefined : rc.intersectObjects(this.planeMeshes, false)[0];
      const ref = ph?.object.userData.ref as PlaneRef | undefined;
      const cx = body ? null : this.ctxAt(at.x, at.y);
      if (cx?.ref && (!ph || cx.dist <= ph.distance)) {
        this.ctxPick = { plane: cx.ref };
        items.push(["sketch", t("Sketch")]);
      } else if (ref && ("std" in ref || "plane" in ref)) {
        this.selected = "std" in ref ? `std:${ref.std}` : ref.plane;
        this.ctxPick = { plane: ref };
        this.renderTree();
        this.drawDecor();
        items.push(["sketch", t("Sketch")], ["normal", t("Normal to")]);
      }
    }
    this.showCrumbs(this.ctxPick);
    const seen = new Set<string>();
    const list = items.filter(([c]) => !seen.has(c) && !!seen.add(c));
    if (list.length) this.popBar("mc-cbar", t("Context toolbar"), list, at, true);
    else this.ctxPick = null;
  }

  /**
   * The selection filter bar (FR-SEL-003, F5): toggles for faces, edges and vertices that limit what a click
   * picks, in Smart measure and in the modelling commands alike. Closing the bar keeps the filter; Clear resets it.
   */
  toggleFilterBar(show = !document.getElementById("mc-filter")) {
    document.getElementById("mc-filter")?.remove();
    if (show) {
      const bar = document.createElement("div");
      bar.id = "mc-filter";
      bar.className = "mc-filter";
      bar.setAttribute("role", "toolbar");
      bar.setAttribute("aria-label", t("Selection filter"));
      $("#mc-bar").prepend(bar);
      this.renderFilterBar();
    }
    this.renderBar();
  }

  private renderFilterBar() {
    const bar = document.getElementById("mc-filter");
    if (!bar) return;
    const items: [keyof typeof SEL_FILTER, string][] = [["faces", t("Faces")], ["edges", t("Edges")], ["vertices", t("Vertices")]];
    bar.innerHTML = `<span class="mc-filter-t">${esc(t("Selection filter"))}</span>`
      + items.map(([k, l]) => `<button data-f="${k}" aria-pressed="${SEL_FILTER[k]}" class="${SEL_FILTER[k] ? "on" : ""}" title="${esc(l)}"><span aria-hidden="true">${ICON_SVG[`sel:${k}`]}</span>${esc(l)}</button>`).join("")
      + `<button data-f="clear" title="${esc(t("Clear the filter: pick anything"))}">${esc(t("Clear"))}</button>`
      + `<button data-f="close" class="x" title="${esc(t("Close (F5)"))}" aria-label="${esc(t("Close (F5)"))}">✕</button>`;
    bar.querySelectorAll<HTMLButtonElement>("[data-f]").forEach(b => b.addEventListener("click", () => {
      const f = b.dataset.f!;
      if (f === "close") { this.toggleFilterBar(false); return; }
      if (f === "clear") { SEL_FILTER.faces = SEL_FILTER.edges = SEL_FILTER.vertices = true; }
      else {
        const k = f as keyof typeof SEL_FILTER;
        SEL_FILTER[k] = !SEL_FILTER[k];
        // Never filter everything out.
        if (!SEL_FILTER.faces && !SEL_FILTER.edges && !SEL_FILTER.vertices) SEL_FILTER[k] = true;
      }
      this.renderFilterBar();
      this.renderBar();
      bar.querySelector<HTMLElement>(`[data-f="${f}"]`)?.focus();
    }));
  }

  /** What the context toolbar was opened for: its commands act on that, not on Smart measure's first pick. */
  private ctxPick: { edge?: EdgeInfo; faceId?: number; plane?: PlaneRef } | null = null;
  private pickedEdge() { return this.ctxPick ? this.ctxPick.edge ?? null : this.host.selectedEdge?.() ?? null; }
  private pickedFace() { return this.ctxPick ? this.ctxPick.faceId ?? null : this.host.selectedFace(); }

  /** A small bar of icon buttons near a screen point; `fade` dims it as the pointer leaves. */
  private popBar(id: string, label: string, items: [string, string][], at: { x: number; y: number }, fade: boolean) {
    const bar = document.createElement("div");
    bar.id = id;
    bar.className = "mc-sbar";
    bar.setAttribute("role", "toolbar");
    bar.setAttribute("aria-label", label);
    bar.innerHTML = items.map(([c, l]) => `<button data-c="${esc(c)}" title="${esc(l)}" aria-label="${esc(l)}"><span aria-hidden="true">${ICON_SVG[c.split(":")[0]] ?? ICON_SVG[c] ?? ""}</span></button>`).join("");
    document.body.appendChild(bar);
    const r = bar.getBoundingClientRect();
    const dx0 = fade ? 14 : -r.width / 2;
    bar.style.left = `${Math.max(4, Math.min(at.x + dx0, innerWidth - r.width - 4))}px`;
    bar.style.top = `${Math.max(4, Math.min(at.y - r.height - 12, innerHeight - r.height - 4))}px`;
    const btns = [...bar.querySelectorAll<HTMLButtonElement>("button")];
    btns.forEach(b => b.addEventListener("click", () => { this.hideShortcutBar(true); this.command(b.dataset.c!); this.ctxPick = null; }));
    bar.addEventListener("keydown", e => {
      const k = btns.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); btns[(k + (e.key === "ArrowRight" ? 1 : -1) + btns.length) % btns.length].focus(); }
      else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); this.hideShortcutBar(); }
    });
    // It goes when the pointer moves well away from it, or on a click elsewhere.
    const away = (e: PointerEvent) => {
      const b = bar.getBoundingClientRect();
      const dx = Math.max(b.left - e.clientX, 0, e.clientX - b.right), dy = Math.max(b.top - e.clientY, 0, e.clientY - b.bottom);
      const d = Math.hypot(dx, dy);
      if (d > 160) this.hideShortcutBar();
      else if (fade) bar.style.opacity = String(Math.max(0.15, 1 - Math.max(0, d - 20) / 140));
    };
    const outside = (e: PointerEvent) => { if (!bar.contains(e.target as Node)) this.hideShortcutBar(); };
    window.addEventListener("pointermove", away);
    window.addEventListener("pointerdown", outside, true);
    this.sbarOff = () => { window.removeEventListener("pointermove", away); window.removeEventListener("pointerdown", outside, true); };
    // The S bar takes the focus for the keyboard; the context bar must not steal it from the view.
    if (!fade) btns[0]?.focus({ preventScroll: true });
  }

  private sbarOff: (() => void) | null = null;
  /** Removes the S bar and the context bar; `keepPick` keeps what the context bar was for (its command runs next). */
  hideShortcutBar(keepPick = false) {
    if (!keepPick) this.ctxPick = null;
    this.sbarOff?.();
    this.sbarOff = null;
    document.getElementById("mc-sbar")?.remove();
    document.getElementById("mc-cbar")?.remove();
  }

  /** The tool each sketch flyout shows (the last one picked from it). */
  private flyLast = new Map<string, string>();
  /** The last feature command (Enter repeats it, FR-UI-111) and the one whose panel is open. */
  private lastCmd: string | null = null;
  private activeCmd: string | null = null;
  /** Keep visible pushpin (FR-UI-106): OK opens the same command again. */
  private pinned = (() => { try { return localStorage.getItem("mc:pin") === "1"; } catch { return false; } })();

  private command(c: string) {
    const m = this.mode;
    if (c.startsWith("sk:") && m.kind === "sketch") { m.editor.setTool(c.slice(3) as SkTool); this.renderBar(); this.renderPanel(); return; } // the panel shows the tool's fields (fillet radius, exam #89)
    switch (c) {
      case "cons": if (m.kind === "sketch") m.editor.toggleConstruction(); break;
      case "skmirror": if (m.kind === "sketch") { m.editor.mirrorSelection(); this.renderPanel(); } break;
      case "skdynmirror": if (m.kind === "sketch") { m.editor.toggleDynMirror(); this.renderBar(); this.renderPanel(); } break;
      case "skdxf": if (m.kind === "sketch") this.importDxf(); break;
      case "skpic": if (m.kind === "sketch") this.insertPicture(); break;
      case "skblock": if (m.kind === "sketch") { const err = m.editor.makeBlock(); if (err) toast(t(err), true); else toast(t("Block made; drag it to move it, or set its place in the panel."), "success"); this.renderPanel(); } break;
      case "skinsblk": if (m.kind === "sketch") this.insertBlockMenu(); break;
      case "sksec": if (m.kind === "sketch") { this.skSection = !this.skSection; this.renderBar(); } break;
      case "sklpat": case "skcpat": case "skmove": case "skrot": case "skscale": case "skstretch":
        if (m.kind === "sketch" && m.editor.startPattern(({ sklpat: "linear", skcpat: "circular", skmove: "move", skrot: "rotate", skscale: "scale", skstretch: "stretch" } as const)[c])) this.renderPanel();
        break;
      case "exit": this.ok(); break;
      case "sketch": this.noteRecent(c); if (this.settleOpen()) this.startSketch(); break;
      case "extrude": case "cut": case "revolve": case "fillet": case "chamfer": case "plane": case "axis": case "point": case "csys": case "shell": case "draft": case "mirror": case "lpattern": case "cpattern": case "spattern": case "tpattern": case "cvpattern": case "fpattern": case "hole": case "thread": case "helix": case "sweep": case "sweepcut": case "loft": case "loftcut": case "boundary": case "boundarycut": case "rib": case "split": case "combine": case "indent": case "intersect": case "bsplit": case "delbody": case "movebody": case "scale": case "flex": case "delface": case "moveface": case "dome": case "wrap": case "deform": case "heal": case "planesurf": case "extsurf": case "offsurf": case "knit": case "thicken": case "replaceface": case "revsurf": case "loftsurf": case "trimsurf": case "fillsurf": case "extendsurf": case "untrimsurf": case "sweepsurf": case "xyzcurve": case "compcurve": case "projcurve": case "sketch3d": case "member": case "trimext": case "endcap": case "gusset": case "weldbead": this.lastCmd = this.activeCmd = c; this.noteRecent(c); this.startFeature(c); break;
      case "cutlist": if (m.kind === "sketch") this.ok(); this.cutList(); break;
      case "import": if (m.kind === "sketch") this.ok(); this.importBodyFile(); break;
      case "smbase": case "smloft": case "smflange": case "smhem": case "smbend": case "smjog": case "smcorner": case "smclosed": case "smrelief": case "smgusset": case "smcross": case "smvent": case "smcut": case "smconvert": case "sminsert": case "smform": case "smunfold": case "smfold": case "smmiter": case "smswept": case "smtabslot": case "smrip": this.startFeature(c); break;
      case "smflat": if (m.kind === "sketch") this.ok(); this.toggleFlat(); break;
      case "smdxf": if (m.kind === "sketch") this.ok(); void this.exportFlatDxf(); break;
      case "smdwg": if (m.kind === "sketch") this.ok(); void this.exportFlatDxf("dwg"); break;
      case "smprops": if (m.kind === "sketch") this.ok(); void this.sheetProps(); break;
      case "recognize": if (m.kind === "sketch") this.ok(); void this.recognizeHoles(); break;
      case "savebodies": if (m.kind === "sketch") this.ok(); void this.saveBodies(); break;
      case "recblend": if (m.kind === "sketch") this.ok(); void this.recognizeBlends(); break;
      case "recext": if (m.kind === "sketch") this.ok(); void this.recognizeExtrudes(); break;
      case "recall": if (m.kind === "sketch") this.ok(); void this.recognizeFeatures(); break;
      case "extrefs": if (m.kind === "sketch") this.ok(); this.showExtRefs(); break;
      case "undo": this.undo(); break;
      case "redo": this.redo(); break;
      case "save": void this.save(); break;
      case "step": void this.exportStep(); break;
      case "filter": this.toggleFilterBar(); break;
      case "normal": {
        const f = this.ctxPick?.faceId != null ? this.host.viewer.parts[0]?.data.faces[this.ctxPick.faceId] : undefined;
        const pl = this.ctxPick?.plane;
        const fr = pl ? ("std" in pl ? STD_FRAMES[pl.std] : "plane" in pl ? this.last?.frames[pl.plane] : undefined) : undefined;
        this.host.normalTo?.(f?.type === "plane" ? f.normal : fr ? fr.n : undefined);
        break;
      }
      default:
        if ((c.startsWith("edit:") || c.startsWith("editsk:")) && this.store?.feature(c.slice(c.indexOf(":") + 1))) this.editFeature(c.slice(c.indexOf(":") + 1));
    }
  }

  private renderStatus() {
    const st = this.last?.statuses ?? [];
    this.renderWhatsWrong(st);
    const p = this.last?.props;
    const stats = $("#st-stats");
    if (this.store && this.mode.kind !== "sketch") {
      const f = this.doc.features.length;
      stats.textContent = [t("{n} feature|{n} features", { n: f }), p ? `V ${trimNum(p.volume * UNITS[units.current].f ** 3, 3)} ${units.current}³` : t("no body"), `${t("rebuild")} ${t("{n} ms", { n: Math.round(this.rebuildMs) })}`].join(" · ");
    }
  }

  /** Opened What's wrong list (view state). */
  private wrongOpen = false;

  /**
   * What's wrong (FR-HIS-022): above the tree, the count of features with errors and warnings; opening it
   * lists each with its message, and a click selects the feature (double click edits it).
   */
  private renderWhatsWrong(st: FeatureStatus[]) {
    const el = $("#mc-errors");
    const items = st.filter(s => !s.ok || s.code === "warning").map(s => ({ s, f: this.store?.feature(s.id) })).filter(x => x.f);
    const nBad = items.filter(x => !x.s.ok).length, nWarn = items.length - nBad;
    el.hidden = !items.length;
    if (!items.length) { el.innerHTML = ""; this.wrongOpen = false; return; }
    const head = [nBad ? t("{n} feature with errors|{n} features with errors", { n: nBad }) : "", nWarn ? t("{n} warning|{n} warnings", { n: nWarn }) : ""].filter(Boolean).join(", ");
    el.className = `pm-err pad mc-wrong${nBad ? "" : " warn"}`;
    el.innerHTML = `<button type="button" class="mc-wrong-h" aria-expanded="${this.wrongOpen}">${esc(head)} · ${esc(t("What's wrong"))} ${chev(this.wrongOpen ? "up" : "down")}</button>`
      + (this.wrongOpen ? `<ul class="mc-wrong-l">${items.map(({ s, f }) => `<li><button type="button" data-wid="${esc(f!.id)}" class="${s.ok ? "warn" : "bad"}" title="${esc(t("Click to select, double-click to edit"))}"><b>${esc(featureLabel(f!.name))}</b>: ${esc(statusText(s))}</button></li>`).join("")}</ul>`
        + (this.host.explain ? `<button type="button" class="btn small mc-wrong-x" data-a="wexplain">${esc(t("Explain with Assistant"))}</button>` : "") : "");
    el.querySelector(".mc-wrong-h")!.addEventListener("click", () => { this.wrongOpen = !this.wrongOpen; this.renderWhatsWrong(this.last?.statuses ?? []); });
    el.querySelector("[data-a=wexplain]")?.addEventListener("click", () => this.host.explain?.());
    el.querySelectorAll<HTMLElement>("[data-wid]").forEach(b => {
      const id = b.dataset.wid!;
      b.addEventListener("click", () => this.selectFeature(id));
      b.addEventListener("dblclick", () => { if (this.mode.kind === "none") this.editFeature(id); });
    });
  }

  private renderTree() {
    const box = $("#mc-tree");
    this.renderRollNotice();
    if (!this.store) { box.innerHTML = ""; return; }
    const kind = this.multiKind(this.selected);
    for (const x of [...this.treePicks]) if (!kind || this.multiKind(x) !== kind) this.treePicks.delete(x);
    const d = this.doc;
    const st = new Map((this.last?.statuses ?? []).map(s => [s.id, s]));
    const m = this.mode;
    const row = (id: string, icon: string, label: string, extra = "", cls = "", aria = "") =>
      `<div class="ft-row${cls}${this.selected === id || this.treePicks.has(id) ? " sel" : ""}" role="treeitem" aria-selected="${this.selected === id || this.treePicks.has(id)}"${aria} tabindex="${this.selected === id ? 0 : -1}" data-id="${esc(id)}"><span class="ft-ico" aria-hidden="true">${icon}</span><span class="ft-name" translate="no">${esc(label)}</span>${extra}</div>`;
    let html = row("part", ICONS.part, this.fileStem(), "", " ft-root");
    html += `<div class="ft-group" role="group">`;
    html += row("material", ICONS.material, d.material ? t(d.material.name) : t("Material <not specified>"), "", " ft-plane");
    html += row("configs", icon("config"), t("Configuration: {name}", { name: d.config ?? "Default" }), "", " ft-plane");
    html += row("equations", icon("equations"), d.vars?.length ? t("Equations ({n})", { n: d.vars.length }) : t("Equations"), "", " ft-plane");
    for (const std of ["XZ", "XY", "YZ"] as const) {
      const hid = !this.stdOn(std);
      html += row(`std:${std}`, icon(`plane${std}`), stdLabel(d, std), `<span class="ft-tools">${eyeButton(hid, stdLabel(d, std))}</span>`, ` ft-plane${hid ? " hid" : ""}`);
    }
    html += row("origin", icon("origin"), stdLabel(d, "O"), "", " ft-plane");
    html += this.bodiesRows(row);
    html += cutListRows(this.cutItems(), !this.closedFolders.has("cutlist"), row, this.doc.cutProps, this.doc.subWelds);
    html += `</div>`;
    const end = d.rollback ?? d.features.length;
    // A sketch used by exactly one later feature is shown under it (absorbed, FR-HIS-008).
    const absorbed = absorbedBy(d);
    // Parent/child (FR-HIS-007): with a feature selected, what it uses and what uses it are marked.
    const selF = this.selected ? d.features.find(x => x.id === this.selected) : undefined;
    const par = new Set(selF ? parents(d, selF) : []);
    const kids = new Set(selF ? d.features.filter(g => g.id !== selF.id && parents(d, g).includes(selF.id)).map(g => g.id) : []);
    const featRow = (f: Feature, i: number, child: boolean) => {
      const s = st.get(f.id);
      const rel = par.has(f.id) ? " ft-parent" : kids.has(f.id) ? " ft-child" : "";
      const relTip = par.has(f.id) ? t("Used by the selected feature") : kids.has(f.id) ? t("Uses the selected feature") : "";
      const editing = (m.kind === "sketch" && m.id === f.id) || (m.kind === "feature" && !m.isNew && m.index === i);
      const glyph = featureGlyph(f);
      const badge = s && !s.ok ? `<span class="ft-err" title="${esc(statusText(s))}" role="img" aria-label="${esc(t("Error"))}: ${esc(statusText(s))}">⚠</span>`
        : s?.code === "warning" ? `<span class="ft-warn" title="${esc(statusText(s))}" role="img" aria-label="${esc(t("Warning"))}: ${esc(statusText(s))}">⚠</span>` : "";
      const hid = this.isHidden(f);
      const tools = `<span class="ft-tools">${hid == null ? "" : eyeButton(hid, featureLabel(f.name))}<button class="icon" tabindex="-1" data-a="sup" title="${esc(f.suppressed ? t("Unsuppress") : t("Suppress"))}" aria-label="${esc(f.suppressed ? t("Unsuppress") : t("Suppress"))}">${icon(f.suppressed ? "unsuppress" : "suppress", 16)}</button><button class="icon" tabindex="-1" data-a="del" title="${esc(t("Delete"))}" aria-label="${esc(t("Delete"))}">✕</button></span>`;
      const runMark = this.customRunning === f.id ? `<span class="ft-run" title="${esc(t("Running the script…"))}" role="img" aria-label="${esc(t("Running the script…"))}">⟳</span>` : "";
      const relMark = rel ? `<span class="ft-rel" title="${esc(relTip)}" role="img" aria-label="${esc(relTip)}">${par.has(f.id) ? "↑" : "↓"}</span>` : "";
      const note = f.comment ? `<span class="ft-note" data-a="note" title="${esc(f.comment)}" role="img" aria-label="${esc(t("Comment"))}: ${esc(f.comment)}">${icon("comment", 14)}</span>` : "";
      const ice = i < frozen ? `<span class="ft-ice" title="${esc(t("Frozen"))}" role="img" aria-label="${esc(t("Frozen"))}">${icon("freeze", 14)}</span>` : "";
      // External reference (FR-ASM-030): -> in context, ->* locked, ->? out of context (a CAD app marks).
      const xk = ctxMark(d, f);
      const xm = xk === "none" ? null : xk === "locked" ? ["->*", t("External reference (locked)")] : this.context ? ["->", t("External reference")] : ["->?", t("External reference (out of context)")];
      const ext = xm ? `<span class="ft-ext" title="${esc(xm[1])}" role="img" aria-label="${esc(xm[1])}" translate="no">${xm[0]}</span>` : "";
      // A feature with an absorbed sketch folds it away (FR-HIS-013).
      const kidsOf = [...absorbed.values()].includes(i), open = !this.closedFeats.has(f.id);
      const twist = kidsOf ? `<button class="icon ft-twist" tabindex="-1" data-a="twist" aria-expanded="${open}" title="${esc(open ? t("Collapse") : t("Expand"))}" aria-label="${esc(open ? t("Collapse") : t("Expand"))}">${chev(open ? "down" : "right")}</button>` : "";
      return row(f.id, glyph, featureLabel(f.name), runMark + ext + relMark + note + ice + badge + tools, `${hid ? " hid" : ""}${child ? " child" : ""}${inFolder ? " infolder" : ""}${f.suppressed ? " sup" : ""}${i >= end ? " rolled" : ""}${i < frozen ? " frozen" : ""}${editing ? " editing" : ""}${s && !s.ok ? " bad" : ""}${rel}${kidsOf ? " ft-parentrow" : ""}`, ` data-i="${i}"${f.comment ? ` title="${esc(`${featureLabel(f.name)}\n${f.comment}`)}"` : ""} draggable="${m.kind === "none" && i >= frozen}"${kidsOf ? ` aria-expanded="${open}"` : ""}`).replace('<span class="ft-ico"', `${twist}<span class="ft-ico"`);
    };
    // Folders (FR-HIS-009): a folder row comes before its first member; closed folders hide their members.
    const frozen = this.frozenCount();
    const folderOf = new Map<string, FeatureFolder>();
    for (const g of d.folders ?? []) for (const x of g.ids) folderOf.set(x, g);
    const shownFolder = new Set<string>();
    let inFolder = false;
    const freezeBar = `<div class="ft-freeze" role="separator" aria-label="${esc(t("Freeze bar"))}" title="${esc(t("Freeze bar: the features above it are not rebuilt"))}"><span>${icon("freeze", 14)} ${esc(t("Freeze bar"))}</span></div>`;
    const bar = `<div class="ft-rollback" role="treeitem" tabindex="0" aria-selected="false" aria-label="${esc(t("Rollback bar: drag, or use the arrow keys"))}" title="${esc(t("Rollback bar: drag, or use the arrow keys"))}"></div>`;
    d.features.forEach((f, i) => {
      if (i === end) html += bar;
      if (i === frozen && frozen > 0) html += freezeBar;
      if (absorbed.has(i)) return;
      const g = folderOf.get(f.id);
      inFolder = !!g;
      if (g && !shownFolder.has(g.id)) {
        shownFolder.add(g.id);
        const open = !this.closedFolders.has(g.id);
        html += row(`folder:${g.id}`, chev(open ? "down" : "right"), g.name, `<span class="muted ft-count">${g.ids.length}</span>`, " ft-folder", ` aria-expanded="${open}"`);
      }
      if (g && this.closedFolders.has(g.id)) return;
      html += featRow(f, i, false);
      if (!this.closedFeats.has(f.id)) for (const [si, ui] of absorbed) if (ui === i) html += featRow(d.features[si], si, true);
    });
    if (frozen >= d.features.length && frozen > 0) html += freezeBar;
    if (end >= d.features.length) html += bar;
    // A row that had the keyboard keeps it through the redraw (a rebuild redraws the tree while Alt+↑/↓ moves a feature).
    const had = (document.activeElement as HTMLElement | null)?.closest?.("#mc-tree .ft-row") as HTMLElement | null;
    box.innerHTML = html;
    if (had?.dataset.id) box.querySelector<HTMLElement>(`.ft-row[data-id="${CSS.escape(had.dataset.id)}"]`)?.focus({ preventScroll: true });
    const flyName = document.querySelector("#mc-treefly .mc-treefly-n");
    if (flyName) flyName.textContent = d.name;
    if (this.hoverId && this.hoverFrom === "view") box.querySelector(`.ft-row[data-id="${CSS.escape(this.hoverId)}"]`)?.classList.add("hover");
    // Name filter (FR-HIS-011): feature rows whose name doesn't match hide; a folder stays while a member matches.
    const q = (document.getElementById("ft-search") as HTMLInputElement | null)?.value.trim().toLowerCase() ?? "";
    if (q) {
      const keep = new Set<string>();
      for (const r of box.querySelectorAll<HTMLElement>(".ft-row[data-i]")) {
        const hit = (r.querySelector(".ft-name")?.textContent ?? "").toLowerCase().includes(q);
        r.hidden = !hit;
        const g = folderOf.get(r.dataset.id!);
        if (hit && g) keep.add(g.id);
      }
      for (const r of box.querySelectorAll<HTMLElement>(".ft-folder")) r.hidden = !keep.has(r.dataset.id!.slice(7)) && !(r.querySelector(".ft-name")?.textContent ?? "").toLowerCase().includes(q);
    }
    this.bindTree(box);
  }

  private bindTree(box: HTMLElement) {
    // Drag a feature row onto another to reorder (FR-HIS-006): the upper half drops before it, the lower half after.
    let dragId: string | null = null;
    const clearDrop = () => box.querySelectorAll(".drop-before, .drop-after").forEach(x => x.classList.remove("drop-before", "drop-after"));
    box.querySelectorAll<HTMLElement>('.ft-row[draggable="true"]').forEach(r => {
      const id = r.dataset.id!;
      r.addEventListener("dragstart", e => {
        dragId = id;
        e.dataTransfer?.setData("text/plain", id);
        // Ctrl+drag onto a flat face in the view pastes a copy there (FR-HIS-014).
        if (canCopy(this.store?.feature(id))) e.dataTransfer?.setData(FEATURE_DRAG, id);
        if (e.dataTransfer) e.dataTransfer.effectAllowed = "copyMove";
        r.classList.add("dragging");
      });
      r.addEventListener("dragend", () => { dragId = null; r.classList.remove("dragging"); clearDrop(); });
      r.addEventListener("dragover", e => {
        if (!dragId || dragId === id) return;
        e.preventDefault();
        const after = e.offsetY > r.offsetHeight / 2;
        clearDrop();
        r.classList.add(after ? "drop-after" : "drop-before");
      });
      r.addEventListener("dragleave", () => r.classList.remove("drop-before", "drop-after"));
      r.addEventListener("drop", e => {
        e.preventDefault();
        const from = dragId ?? e.dataTransfer?.getData("text/plain");
        const after = r.classList.contains("drop-after") || (!r.classList.contains("drop-before") && e.offsetY > r.offsetHeight / 2);
        clearDrop();
        if (!from || from === id) return;
        const to = this.dropIndex(from, id, after);
        if (to >= 0) this.moveFeature(from, to);
      });
    });
    box.querySelectorAll<HTMLInputElement>("input[data-bcolor]").forEach(inp => inp.addEventListener("change", () => {
      const key = inp.closest<HTMLElement>(".ft-row")!.dataset.id!.slice(5), h = inp.value;
      this.setBody(key, { color: [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255) as V3 });
    }));
    box.querySelectorAll<HTMLElement>(".ft-row").forEach(r => {
      const id = r.dataset.id!;
      r.addEventListener("click", e => {
        const a = (e.target as HTMLElement).closest<HTMLElement>("[data-a]")?.dataset.a;
        // Ctrl+click picks several bodies or cut list items, so the menu's Hide, Material… and sub-weldment act on all (exam #12).
        const kind = !a && this.mode.kind === "none" ? this.multiKind(id) : null;
        // Two slow clicks on a name rename the row, as in other CAD apps and file managers (two quick ones edit it).
        const was = this.slowClick, plain = !e.ctrlKey && !e.metaKey && !e.shiftKey && !!(e.target as HTMLElement).closest(".ft-name");
        clearTimeout(this.slowTimer);
        this.slowClick = plain && !a && this.mode.kind === "none" && this.renamable(id) ? { id, at: e.timeStamp } : null;
        if (plain && was?.id === id && this.selected === id && this.slowClick && e.detail === 1 && e.timeStamp - was.at > 600 && e.timeStamp - was.at < 2500)
          this.slowTimer = window.setTimeout(() => { if (this.mode.kind === "none" && this.selected === id) this.startRename(id); }, 450);
        if (kind) {
          // Shift+click takes every row from the selected one to this one.
          if (e.shiftKey && this.selected && this.multiKind(this.selected) === kind) {
            const ids = [...box.querySelectorAll<HTMLElement>(".ft-row")].map(x => x.dataset.id!), i = ids.indexOf(this.selected), j = ids.indexOf(id);
            if (i >= 0 && j >= 0) {
              this.treePicks = new Set(ids.slice(Math.min(i, j), Math.max(i, j) + 1).filter(x => x !== this.selected && this.multiKind(x) === kind));
              this.renderTree(); this.drawDecor(); return;
            }
          }
          if ((e.ctrlKey || e.metaKey) && this.multiKind(this.selected) === kind) {
            if (id === this.selected) { const nx = [...this.treePicks][0]; if (nx) { this.treePicks.delete(nx); this.selected = nx; } }
            else if (this.treePicks.has(id)) this.treePicks.delete(id); else this.treePicks.add(id);
            this.renderTree(); this.drawDecor(); return;
          }
          this.treePicks.clear();
        }
        if (a === "sup") { this.toggleSuppress(id); return; }
        if (a === "note") { void this.editComment(id); return; }
        if (a === "eye") { this.toggleHidden(id); return; }
        if (a === "twist") { this.toggleFeat(id); return; }
        if (a === "del") { void this.deleteFeature(id); return; }
        if (id.startsWith("body:")) {
          const key = id.slice(5);
          if (a === "bhide") { this.setBody(key, { hidden: !this.doc.bodies?.[key]?.hidden }); return; }
          if (a === "bdel") { this.deleteBody(key); return; }
          if ((e.target as HTMLElement).matches("input")) return;
          this.selected = id;
          this.renderTree();
          this.drawDecor();
          return;
        }
        if ((e.target as HTMLElement).matches("input")) return;
        const mm = this.mode;
        // Extrude/Cut/Revolve waiting on a sketch: a sketch picked in the tree is its profile (contours of a used sketch too).
        if (mm.kind === "plane" && !mm.edit && this.afterSketch && this.store!.feature(id)?.type === "sketch") { const then = this.afterSketch; this.exitMode(false); this.selected = id; this.startFeature(then); return; }
        if (mm.kind === "plane" && id.startsWith("std:")) { this.planePicked({ std: id.slice(4) as "XY" }); return; }
        if (mm.kind === "plane" && this.store!.feature(id)?.type === "plane") { this.planePicked({ plane: id }); return; }
        // Planes picked from the tree while a command needs one.
        const asRef: PlaneRef | null = id.startsWith("std:") ? { std: id.slice(4) as "XY" } : this.store!.feature(id)?.type === "plane" ? { plane: id } : null;
        if (mm.kind === "feature" && mm.draft.type === "plane" && mm.draft.id !== id) {
          const ty = this.store!.feature(id)?.type, item = asRef ? { plane: asRef } : ty === "axis" ? { line: { axis: id } } : ty === "point" ? { point: { point: id } } : null;
          if (item && !asRef || item && this.doc.features.findIndex(x => x.id === id) < mm.index) {
            if (this.doc.features.findIndex(x => x.id === id) >= mm.index) { toast(t("A plane can only stand on planes above it in the tree."), true); return; }
            this.takePlaneItem(mm.draft, item!); return;
          }
        }
        if (mm.kind === "feature" && mm.draft.type === "extrude") {
          const tg = this.extrudeTarget(mm.draft, mm.focus), pt = this.store!.feature(id)?.type === "point" ? { point: id } : null;
          if (asRef && tg === "start-surface") { mm.draft.startRef = asRef; mm.focus = "upto"; this.draftChanged(); return; }
          if (asRef && tg === "upto") { mm.draft.upTo = asRef; this.draftChanged(); return; }
          if (asRef && tg === "upto2") { mm.draft.upTo2 = asRef; this.draftChanged(); return; }
          if (pt && tg === "vertex2") { mm.draft.upToVertex2 = pt; this.draftChanged(); return; }
          if (pt && tg === "start-vertex") { mm.draft.startVertex = pt; mm.focus = "upto"; this.draftChanged(); return; }
          if (pt && tg === "vertex") { mm.draft.upToVertex = pt; this.draftChanged(); return; }
        }
        if (mm.kind === "feature" && mm.draft.type === "csys") {
          const ty = this.store!.feature(id)?.type;
          const fc = mm.focus ?? "origin";
          if (ty === "point" && fc === "origin") { mm.draft.origin = { point: id }; mm.focus = mm.draft.z ? "cx" : "cz"; this.draftChanged(); return; }
          if (ty === "axis" && (fc === "cx" || fc === "cz")) { if (fc === "cz") { mm.draft.z = { axis: id }; if (!mm.draft.x) mm.focus = "cx"; } else mm.draft.x = { axis: id }; this.draftChanged(); return; }
        }
        if (mm.kind === "feature" && asRef && mm.draft.type === "revolve" && mm.draft.end === "upto") { mm.draft.upTo = asRef; this.draftChanged(); return; }
        if (mm.kind === "feature" && asRef && mm.draft.type === "axis" && mm.draft.mode === "planes") { mm.draft.planes = [...(mm.draft.planes ?? []), asRef].slice(-2); this.draftChanged(); return; }
        // Hole positions from the points of an existing sketch before it (Hole command: pick a sketch of points).
        if (mm.kind === "feature" && mm.draft.type === "hole" && this.store!.feature(id)?.type === "sketch" && mm.focus !== "hupto") {
          const si = this.doc.features.findIndex(x => x.id === id);
          if (si >= mm.index) { toast(t("Pick a sketch made before the hole."), true); return; }
          if (!hasHolePoints(this.store!.feature(id))) { toast(t("This sketch has no points for holes: add sketch points."), true); return; }
          mm.draft.sketch = id;
          syncHole(this.doc, mm.draft);
          mm.focus = "pts";
          this.draftChanged();
          return;
        }
        if (mm.kind === "feature" && mm.draft.type === "hole" && asRef && mm.focus === "hupto" && (mm.draft.end === "upto" || mm.draft.end === "offset")) { mm.draft.upTo = asRef; mm.focus = "pts"; this.draftChanged(); return; }
        if (mm.kind === "feature" && mm.draft.type === "hole" && mm.focus === "hupto" && mm.draft.end === "vertex" && this.store!.feature(id)?.type === "point") { mm.draft.upToVertex = { point: id }; mm.focus = "pts"; this.draftChanged(); return; }
        if (mm.kind === "feature" && mm.draft.type === "hole" && asRef && (mm.focus === "hplane" || !mm.draft.plane)) { mm.draft.plane = asRef; mm.draft.pts = []; mm.focus = "pts"; this.draftChanged(); return; }
        if (mm.kind === "feature" && mm.draft.type === "draft" && asRef && (mm.focus === "nplane" || !mm.draft.plane)) { mm.draft.plane = asRef; mm.focus = "faces"; this.draftChanged(); return; }
        if (mm.kind === "feature" && mm.draft.type === "lpattern" && asRef && (mm.focus === "pref" || mm.focus === "pref2")) { if (mm.focus === "pref2") mm.draft.upTo2 = asRef; else mm.draft.upTo = asRef; this.draftChanged(); return; }
        if (mm.kind === "feature" && mm.draft.type === "bsplit" && asRef && (mm.focus === "mplane" || !mm.draft.plane)) { mm.draft.plane = asRef; mm.focus = "bodies"; this.draftChanged(); return; }
        if (mm.kind === "feature" && mm.draft.type === "mirror" && asRef && (mm.focus === "mplane" || !mm.draft.plane)) { mm.draft.plane = asRef; if (!mm.draft.features.length) mm.focus = "seeds"; this.draftChanged(); return; }
        if (mm.kind === "feature" && (mm.draft.type === "lpattern" || mm.draft.type === "cpattern") && (mm.focus === "dir" || mm.focus === "dir2") && this.store!.feature(id)?.type === "axis") {
          const ref: LineRef = { axis: id };
          if (mm.draft.type === "cpattern") mm.draft.axis = ref; else if (mm.focus === "dir2") mm.draft.dir2 = ref; else mm.draft.dir = ref;
          this.draftChanged();
          return;
        }
        if (mm.kind === "feature" && this.store!.feature(id)?.type === "axis" && mm.focus === "axis" && (mm.draft.type === "movebody" || mm.draft.type === "moveface")) {
          mm.draft.axis = { axis: id };
          if (mm.draft.type === "movebody") mm.draft.angle ??= { v: Math.PI / 2 }; else mm.focus = "faces";
          this.draftChanged();
          return;
        }
        if (mm.kind === "feature" && mm.draft.type === "spattern" && mm.draft.src === "sketch" && this.store!.feature(id)?.type === "sketch" && (mm.focus === "psketch" || !mm.draft.sketch)) {
          mm.draft.sketch = id; delete mm.draft.refPt; mm.focus = "seeds"; this.draftChanged(); return;
        }
        if (mm.kind === "feature" && mm.draft.type === "spattern" && mm.draft.src === "curve" && (mm.focus === "cpath" || !mm.draft.path) && ["sketch", "helix", "curve", "sketch3d"].includes(this.store!.feature(id)?.type ?? "")) {
          const ty = this.store!.feature(id)!.type;
          mm.draft.path = ty === "sketch" ? { sketch: id } : ty === "helix" ? { helix: id } : { curve: id };
          mm.focus = mm.draft.features.length ? "skip" : "seeds"; this.draftChanged(); return;
        }
        if (mm.kind === "feature" && mm.draft.type === "spattern" && mm.draft.src === "table" && this.store!.feature(id)?.type === "csys") { mm.draft.csys = id; this.draftChanged(); return; }
        if (mm.kind === "feature" && isCopy(mm.draft) && (mm.draft.copy ?? "features") === "features" && canSeed(this.store!.feature(id)) && id !== mm.draft.id) { this.toggleSeed(mm.draft, id); return; }
        // Revolve: a reference axis picked in the tree is the axis, and so is a sketch holding just one line (an axis
        // drawn on its own), unless the profile is not picked yet.
        if (mm.kind === "feature" && (mm.draft.type === "revolve" || mm.draft.type === "revsurf")) {
          const g = this.store!.feature(id);
          if (g?.type === "axis") { mm.draft.axis = ""; mm.draft.axisRef = { axis: id }; this.draftChanged(); return; }
          const lone = g?.type === "sketch" ? loneLine(g) : null;
          if (g?.type === "sketch" && lone && id !== mm.draft.sketch && mm.draft.sketch) { mm.draft.axis = ""; mm.draft.axisRef = { sk: { sketch: id, ent: lone } }; this.draftChanged(); return; }
        }
        if (mm.kind === "feature" && (mm.draft.type === "extrude" || mm.draft.type === "revolve") && this.store!.feature(id)?.type === "sketch") {
          mm.draft.sketch = id;
          if (mm.draft.type === "revolve") this.autoAxis(mm.draft, this.store!.feature(id) as SketchFeature, mm.index);
          this.draftChanged();
          return;
        }
        // A folder row opens or closes it.
        if (id.startsWith("folder:")) { this.toggleFolder(id.slice(7)); return; }
        // Equations is not geometry to select: a click opens it.
        if (id === "equations") { this.editEquations(); return; }
        if (id === "configs") { this.editConfigs(); return; }
        // A feature picked in the tree shows its dimensions and values on the model, as in other CAD apps (FR-UI-115).
        if (mm.kind === "none") { const f = this.store!.feature(id); this.instant = f && !f.suppressed && this.hasInstant(f) ? id : null; }
        this.selected = id;
        this.renderTree();
        this.drawDecor();
        // The tree was drawn again: the clicked row keeps the keyboard, so Alt+↑/↓, Enter and F2 act on it.
        $("#mc-tree").querySelector<HTMLElement>(`.ft-row[data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
      });
      r.addEventListener("dblclick", e => {
        if ((e.target as HTMLElement).matches("input")) return;
        if (id === "part" || id === "material") { this.editProps(); return; }
        clearTimeout(this.slowTimer);
        if (id === "equations") { this.editEquations(); return; }
        if (id === "folder:bodies" || id === "folder:cutlist") return;
        if (id.startsWith("cut:")) { this.cutList(); return; }
        if (id.startsWith("folder:") || id.startsWith("body:") || id.startsWith("wsub:")) { if (id.startsWith("folder:")) this.toggleFolder(id.slice(7)); this.startRename(id); return; }
        if (this.store!.feature(id)) this.editFeature(id);
      });
      r.addEventListener("contextmenu", e => {
        e.preventDefault();
        // A right-click on one of several picked rows keeps them all picked for the menu.
        if (!this.treePicks.has(id)) { this.selected = id; this.renderTree(); this.drawDecor(); }
        this.openMenu(id, e.clientX, e.clientY);
      });
      r.addEventListener("keydown", e => {
        if ((e.target as HTMLElement).matches("input")) return;
        const rows = [...box.querySelectorAll<HTMLElement>(".ft-row")];
        const i = rows.indexOf(r);
        const go = (n: HTMLElement) => { n.focus(); this.selected = n.dataset.id!; rows.forEach(x => x.classList.toggle("sel", x === n)); this.drawDecor(); };
        if (!e.altKey && (e.key === "ArrowDown" || e.key === "ArrowUp")) { e.preventDefault(); go(rows[Math.max(0, Math.min(rows.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))]); }
        else if (e.key === "Home" || e.key === "End") { e.preventDefault(); go(rows[e.key === "Home" ? 0 : rows.length - 1]); }
        else if (e.key === "Enter" && (id === "part" || id === "material")) { e.preventDefault(); this.editProps(); }
        else if (e.key === "Enter" && id === "equations") { e.preventDefault(); this.editEquations(); }
        else if (e.key === "Enter" && id === "configs") { e.preventDefault(); this.editConfigs(); }
        else if (id.startsWith("folder:") && (e.key === "Enter" || (e.key === "ArrowLeft") === !this.closedFolders.has(id.slice(7)) && (e.key === "ArrowLeft" || e.key === "ArrowRight"))) { e.preventDefault(); this.toggleFolder(id.slice(7)); $("#mc-tree").querySelector<HTMLElement>(`.ft-row[data-id="${CSS.escape(id)}"]`)?.focus(); }
        else if (r.classList.contains("ft-parentrow") && (e.key === "ArrowLeft") === !this.closedFeats.has(id) && (e.key === "ArrowLeft" || e.key === "ArrowRight")) { e.preventDefault(); this.toggleFeat(id); $("#mc-tree").querySelector<HTMLElement>(`.ft-row[data-id="${CSS.escape(id)}"]`)?.focus(); }
        else if ((id.startsWith("folder:") || id.startsWith("wsub:") || id.startsWith("body:") || (!!stdOfRow(id) && this.mode.kind === "none")) && e.key === "F2") { e.preventDefault(); this.startRename(id); }
        else if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown") && this.store!.feature(id)) {
          // Alt+↑/↓ moves the feature past its neighbour (keyboard reorder).
          e.preventDefault();
          e.stopPropagation();
          const fs = this.doc.features;
          const i = fs.findIndex(x => x.id === id);
          const nb = fs[i + (e.key === "ArrowUp" ? -1 : 1)];
          if (nb) { const to = this.dropIndex(id, nb.id, e.key === "ArrowDown"); if (to >= 0 && this.moveFeature(id, to)) $("#mc-tree").querySelector<HTMLElement>(`.ft-row[data-id="${id}"]`)?.focus(); }
          return;
        }
        else if (e.key === "Enter" && this.store!.feature(id)) { e.preventDefault(); this.editFeature(id); }
        else if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) { e.preventDefault(); const b = r.getBoundingClientRect(); this.openMenu(id, b.left + 30, b.bottom); }
      });
    });
    // The rollback bar: drag it between rows, or move it with the arrow keys (FR-HIS-005).
    const bar = box.querySelector<HTMLElement>(".ft-rollback");
    if (!bar) return;
    const n = this.doc.features.length;
    const cur = this.doc.rollback ?? n;
    bar.addEventListener("keydown", e => {
      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault();
        this.setRollback(Math.max(0, Math.min(n, cur + (e.key === "ArrowDown" ? 1 : -1))));
        setTimeout(() => $("#mc-tree").querySelector<HTMLElement>(".ft-rollback")?.focus(), 0);
      } else if (e.key === "End") { e.preventDefault(); this.setRollback(null); }
      else if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) { e.preventDefault(); const b = bar.getBoundingClientRect(); this.barMenu(b.left + 30, b.bottom); }
    });
    bar.addEventListener("contextmenu", e => { e.preventDefault(); this.barMenu(e.clientX, e.clientY); });
    bar.addEventListener("pointerdown", e => {
      if (e.button !== 0) return;
      e.preventDefault();
      bar.setPointerCapture(e.pointerId);
      bar.classList.add("drag");
      const rows = [...box.querySelectorAll<HTMLElement>(".ft-row[data-i]")];
      let target = cur;
      const move = (ev: PointerEvent) => {
        // The bar goes before the first feature row whose middle is below the pointer.
        target = n;
        for (const r of rows) {
          const b = r.getBoundingClientRect();
          if (ev.clientY < b.top + b.height / 2) { target = Math.min(target, +r.dataset.i!); break; }
        }
        rows.forEach(r => r.classList.toggle("drop-target", +r.dataset.i! === target && !r.classList.contains("child")));
      };
      const up = () => {
        bar.removeEventListener("pointermove", move);
        bar.removeEventListener("pointerup", up);
        bar.classList.remove("drag");
        rows.forEach(r => r.classList.remove("drop-target"));
        this.setRollback(target);
      };
      bar.addEventListener("pointermove", move);
      bar.addEventListener("pointerup", up);
    });
  }

  // ---------- context menu and rename ----------

  private openMenu(id: string, x: number, y: number) {
    if (!this.store) return;
    const f = this.store.feature(id);
    const i = this.doc.features.findIndex(g => g.id === id);
    const end = this.doc.rollback ?? this.doc.features.length;
    const items: ([string, () => void] | null)[] = [];
    if (id === "part" || id === "material") items.push([t("Properties…"), () => this.editProps()]);
    // Rows picked together (Ctrl+click): the menu acts on all of them.
    const rows = this.treePicks.size && (id === this.selected || this.treePicks.has(id)) ? [this.selected!, ...this.treePicks] : [id];
    if (rows.length > 1 && f) {
      const ids = this.pickedFeatures(), on = ids.some(x => !this.store!.feature(x)?.suppressed);
      this.showMenu([
        [on ? t("Suppress {n} features", { n: ids.length }) : t("Unsuppress {n} features", { n: ids.length }), () => this.suppressMany(ids, on)],
        [t("Add to new folder"), () => this.folderMany(ids)],
        null,
        [t("Delete {n} features", { n: ids.length }), () => void this.deleteMany(ids)],
      ], x, y, () => $("#mc-tree").querySelector<HTMLElement>(".ft-row.sel")?.focus());
      return;
    }
    if (rows.length > 1) {
      const keys = [...new Set(rows.flatMap(r => r.startsWith("body:") ? [r.slice(5)] : this.cutBodies(r)))];
      if (keys.length) {
        const hide = keys.some(k => !this.doc.bodies?.[k]?.hidden);
        items.push([hide ? t("Hide bodies") : t("Show bodies"), () => this.setBody(keys, { hidden: hide })]);
        items.push([t("Material…"), () => void this.pickBodyMaterial(keys)]);
      }
    } else if (id.startsWith("body:")) {
      const key = id.slice(5);
      items.push([this.doc.bodies?.[key]?.hidden ? t("Show body") : t("Hide body"), () => this.setBody(key, { hidden: !this.doc.bodies?.[key]?.hidden })]);
      items.push([t("Rename"), () => this.startRename(id)]);
      items.push([t("Material…"), () => void this.pickBodyMaterial(key)]);
      if (this.doc.bodies?.[key]?.color) items.push([t("Reset colour"), () => this.setBody(key, { color: undefined })]);
      items.push([t("Delete body"), () => this.deleteBody(key)]);
    }
    if (id === "folder:cutlist" || id.startsWith("cut:") || id.startsWith("wsub:")) items.push([t("Cut List…"), () => this.cutList()]);
    // Sub-weldments (a CAD app): a cut list item or a weldment body goes into a new or an existing one.
    const wb = [...new Set(rows.flatMap(r => this.cutBodies(r)))];
    if (wb.length && !id.startsWith("wsub:")) {
      const subs = this.doc.subWelds ?? [];
      const inSub = subs.filter(x => wb.some(b => x.bodies.includes(b)));
      items.push([t("Create sub-weldment"), () => this.moveToSub(wb, null)]);
      for (const x of subs) if (!(inSub.length === 1 && inSub[0] === x)) items.push([t("Add to {name}", { name: x.name }), () => this.moveToSub(wb, x.id)]);
      if (inSub.length) items.push([t("Remove from sub-weldment"), () => this.moveToSub(wb, "")]);
    }
    if (id.startsWith("wsub:")) {
      items.push([t("Rename"), () => this.startRename(id)]);
      items.push([t("Dissolve sub-weldment"), () => this.dissolveSub(id.slice(5))]);
    }
    if (id.startsWith("folder:") && id !== "folder:bodies" && id !== "folder:cutlist") {
      items.push([t("Rename"), () => this.startRename(id)]);
      items.push([t("Delete folder (keep features)"), () => this.deleteFolder(id.slice(7))]);
    }
    if (this.clip && (id.startsWith("std:") || (f?.type === "plane" && !f.suppressed))) items.push([t("Paste (Ctrl+V)"), () => this.pasteFeature(id.startsWith("std:") ? { std: id.slice(4) as "XY" } : { plane: id })]);
    if (id.startsWith("std:") || f?.type === "plane") items.push([t("Sketch on this plane"), () => void this.createSketch(id.startsWith("std:") ? { std: id.slice(4) as "XY" } : { plane: id })]);
    if (id.startsWith("std:")) items.push([!this.stdOn(id.slice(4) as "XY") ? t("Show") : t("Hide"), () => this.toggleHidden(id)]);
    if (stdOfRow(id) && this.mode.kind === "none") items.push([t("Rename"), () => this.startRename(id)]);
    if (f?.type === "sketch") items.push([this.sketchShown(f) ? t("Hide") : t("Show"), () => this.toggleHidden(f.id)]);
    if (f) {
      items.push([f.type === "sketch" ? t("Edit sketch") : t("Edit feature"), () => this.editFeature(f.id)]);
      if (f.type === "extrude" || f.type === "revolve") items.push([t("Edit sketch"), () => void this.editSketch(f.sketch)]);
      if (f.type === "hole" && f.sketch && this.store!.feature(f.sketch)) items.push([t("Edit position sketch"), () => void this.editSketch(f.sketch!)]);
      if (f.type === "sketch") items.push([t("Edit sketch plane"), () => this.editSketchPlane(f.id)]);
      if (canCopy(f)) items.push([t("Copy (Ctrl+C)"), () => { this.copyFeature(f.id); }]);
      // Appearance (gap list M2): features that make faces take a colour of their own.
      if ((this.last?.faceNames ?? []).some(n => n.split(":")[0] === f.id)) {
        items.push([t("Feature colour…"), () => this.pickAppearance("feature", f.id)]);
        if (this.doc.featureColors?.[f.id]) items.push([t("Remove appearance"), () => this.setAppearance("feature", f.id, null)]);
      }
      items.push([t("Rename"), () => this.startRename(f.id)]);
      items.push([f.comment ? t("Edit comment…") : t("Add comment…"), () => void this.editComment(f.id)]);
      items.push([f.suppressed ? t("Unsuppress") : t("Suppress"), () => this.toggleSuppress(f.id)]);
      if (f.type === "plane" || f.type === "axis" || f.type === "point" || f.type === "csys" || f.type === "helix" || f.type === "curve" || f.type === "sketch3d") items.push([f.hidden ? t("Show") : t("Hide"), () => this.toggleHidden(f.id)]);
      if (f.type === "plane" && f.size) items.push([t("Size to the model"), () => this.store!.change("Resize plane", d => { const q = d.features.find(x => x.id === f.id); if (q?.type === "plane") delete q.size; })]);
      if (f.type === "csys") items.push(csys.active?.src === f.id ? [t("Back to the global coordinate system"), () => this.useCsys(null)] : [t("Use for measurements and export"), () => this.useCsys(f.id)]);
      items.push(null);
      items.push(...this.rollItems(i, end));
      items.push([t("Freeze up to here"), () => this.setFreeze(f.id)]);
      if (this.doc.freezeAfter) items.push([t("Unfreeze all"), () => this.setFreeze(null)]);
      items.push(null);
      // Folders: a new one, the neighbour's (the row above or below), or out of its folder.
      const fd = this.doc.folders ?? [];
      const mine = fd.find(g => g.ids.includes(f.id));
      items.push([t("Add to new folder"), () => this.addToFolder(f.id, null)]);
      for (const nb of [this.doc.features[i - 1], this.doc.features[i + 1]]) {
        const g = nb && fd.find(x => x.ids.includes(nb.id));
        if (g && g !== mine && !items.some(it => it?.[0] === t("Add to {name}", { name: g.name }))) items.push([t("Add to {name}", { name: g.name }), () => this.addToFolder(f.id, g.id)]);
      }
      if (mine) items.push([t("Remove from folder"), () => this.removeFromFolder(f.id)]);
      items.push(null);
      items.push([t("Delete"), () => void this.deleteFeature(f.id)]);
    }
    if (!items.length) return;
    this.showMenu(items, x, y, () => $("#mc-tree").querySelector<HTMLElement>(".ft-row.sel")?.focus());
  }

  /** A feature's comment (gap list M5): typed in a small dialog, one undo step; nothing is rebuilt for it. */
  async editComment(id: string) {
    const f = this.store?.feature(id);
    if (!f) return;
    const text = await askNote(featureLabel(f.name), f.comment ?? "");
    if (text === null || text === (f.comment ?? "")) return;
    this.store!.change(text ? t("Comment on {name}", { name: featureLabel(f.name) }) : t("Remove comment"), d => {
      const g = d.features.find(x => x.id === id);
      if (!g) return;
      if (text) g.comment = text; else delete g.comment;
    });
  }

  /** The rollback bar's own menu: Roll to previous and Roll to end. */
  private barMenu(x: number, y: number) {
    const items = this.rollItems(null, this.doc.rollback ?? this.doc.features.length);
    if (items.length) this.showMenu(items, x, y, () => $("#mc-tree").querySelector<HTMLElement>(".ft-rollback")?.focus());
  }

  /** Rollback commands of the tree menu (FR-HIS-012): Roll back to here, Roll to previous, Roll forward past this, Roll to end. */
  private rollItems(i: number | null, end: number): [string, () => void][] {
    const items: [string, () => void][] = [];
    if (i != null && i !== end) items.push([t("Roll back to here"), () => this.setRollback(i)]);
    if (this.doc.rollback != null || this.rollPrev !== undefined) items.push([t("Roll to previous"), () => this.rollToPrevious()]);
    if (i != null && (i < end - 1 || i >= end)) items.push([t("Roll forward past this"), () => this.setRollback(i + 1)]);
    if (this.doc.rollback != null) items.push([t("Roll to end"), () => this.setRollback(null)]);
    return items;
  }

  /** A pop-up menu at x, y; Esc or Tab closes it and calls `back` (focus returns there). */
  private showMenu(items: ([string, () => void, string?] | DocRow | null)[], x: number, y: number, back: () => void) {
    const menu = $("#mc-menu");
    const heading = items.some(it => it && typeof it[2] === "object") ? `<div class="mc-menu-h" role="presentation">${esc(t("Open documents"))}</div>` : "";
    menu.innerHTML = heading + items.map((it, k) => {
      if (!it) return `<hr role="separator" />`;
      const at = `role="menuitem" tabindex="-1" data-k="${k}"`;
      return typeof it[2] === "object" ? docRowHtml(it[0], it[2], at)
        : `<button ${at}><span class="mc-i" aria-hidden="true">${it[2] || menuIcon(it[0])}</span>${esc(it[0])}</button>`;
    }).join("");
    menu.hidden = false;
    const r = menu.getBoundingClientRect();
    menu.style.left = `${Math.min(x, innerWidth - r.width - 8)}px`;
    menu.style.top = `${Math.min(y, innerHeight - r.height - 8)}px`;
    const btns = [...menu.querySelectorAll<HTMLButtonElement>("button")];
    btns.forEach(b => b.addEventListener("click", () => { const it = items[+b.dataset.k!]!; if (typeof it[2] === "object" && it[2].why) return; this.closeMenu(); it[1](); }));
    menu.onkeydown = e => {
      const k = btns.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); btns[(k + (e.key === "ArrowDown" ? 1 : -1) + btns.length) % btns.length].focus(); }
      else if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); e.stopPropagation(); this.closeMenu(); back(); }
    };
    (btns.find(b => !b.hasAttribute("aria-disabled")) ?? btns[0])?.focus();
  }

  private closeMenu() { const m = document.getElementById("mc-menu"); if (m && !m.hidden) { m.hidden = true; m.innerHTML = ""; } }

  /** A body's name in the Bodies folder: the user's, else the feature that made it (with [k] for its later bodies). */
  bodyName(key: string): string {
    const own = this.doc.bodies?.[key]?.name;
    if (own) return own;
    const [id, k] = key.split("#");
    const f = this.store?.feature(id);
    return `${f ? featureLabel(f.name) : t("Body")}${k ? `[${k}]` : ""}`;
  }

  /** The Solid Bodies folder (FR-BODY-001): one row per body with show/hide, colour and delete. */
  private bodiesRows(row: (id: string, icon: string, label: string, extra?: string, cls?: string, aria?: string) => string): string {
    const list = this.last?.bodies ?? [];
    if (!list.length) return "";
    const open = !this.closedFolders.has("bodies");
    let html = row("folder:bodies", chev(open ? "down" : "right"), t("Solid Bodies ({n})", { n: list.length }), "", " ft-bodies", ` aria-expanded="${open}"`);
    if (!open) return html;
    const st = this.doc.bodies ?? {};
    const hex = (c?: V3) => "#" + (c ?? this.doc.color ?? materialTone(this.doc.material) ?? DEFAULT_COLOR).map(x => Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, "0")).join("");
    for (const b of list) {
      const hidden = !!st[b.key]?.hidden, name = this.bodyName(b.key);
      const tools = `<span class="ft-tools"><button class="icon ft-eye${hidden ? " off" : ""}" tabindex="-1" data-a="bhide" title="${esc(hidden ? t("Show body") : t("Hide body"))}" aria-label="${esc(hidden ? t("Show body") : t("Hide body"))}: ${esc(name)}">${hidden ? EYE_OFF : EYE}</button>`
        + `<input type="color" class="ft-color" tabindex="-1" data-bcolor value="${hex(st[b.key]?.color)}" title="${esc(t("Body colour"))}" aria-label="${esc(t("Body colour"))}: ${esc(name)}" />`
        + `<button class="icon" tabindex="-1" data-a="bdel" title="${esc(t("Delete body"))}" aria-label="${esc(t("Delete body"))}: ${esc(name)}">✕</button></span>`;
      html += row(`body:${b.key}`, icon("body"), name, tools, ` infolder ft-body${hidden ? " sup hid" : ""}`);
    }
    return html;
  }

  /** Bodies folder actions: show/hide and colour are display state (one undo step each), delete adds a Body-Delete feature. */
  /** Changes one body, or several as one undo step (bodies picked together in the tree). */
  setBody(keys: string | string[], ch: { name?: string; hidden?: boolean; color?: V3; material?: MatRef }) {
    if (!this.store) return;
    const all = typeof keys === "string" ? [keys] : keys;
    // A body being hidden leaves a see-through copy, so Shift+Tab / Ctrl+Shift+Tab can find it again (FR-UI-105).
    // (A shown body keeps its ghost: undo may hide it again; only still-hidden bodies are picked.)
    if (ch.hidden === true) for (const key of all) this.keepGhost(key);
    this.store.change(ch.hidden != null ? (ch.hidden ? "Hide body" : "Show body") : "color" in ch ? "Body colour" : "material" in ch ? "Body material" : "Rename body", d => {
      for (const key of all) {
      const cur = { ...(d.bodies?.[key] ?? {}), ...ch };
      if (!cur.hidden) delete cur.hidden;
      if (!cur.name) delete cur.name;
      if (!cur.color) delete cur.color;
      if (!cur.material) delete cur.material;
      d.bodies = { ...(d.bodies ?? {}), [key]: cur };
      if (!Object.keys(cur).length) delete d.bodies[key];
      if (!Object.keys(d.bodies).length) delete d.bodies;
      }
    });
    this.renderTree();
    void this.rebuild();
  }

  /** A body's own material from the library (FR-MAT-001); None gives it the part's again. */
  async pickBodyMaterial(keys: string | string[]) {
    const key = typeof keys === "string" ? keys : keys[0];
    const r = await pickMaterial({ current: this.doc.bodies?.[key]?.material ?? this.doc.material ?? null, allowNone: true });
    if (r) this.setBody(keys, { material: r.material ? toRef(r.material) : undefined });
  }

  /**
   * The bodies for mass properties when any has its own material: shown ones (all with `hidden`), each
   * with its density, `fallback` for bodies without one. Null when no body has a material.
   */
  bodyMasses(fallback: number, hidden = false) {
    const st = this.store?.doc.bodies;
    if (!st || !Object.values(st).some(b => b.material)) return null;
    return bodyMasses((this.last?.bodies ?? []).filter(b => hidden || b.faces), k => st[k]?.material?.density, fallback);
  }

  deleteBody(key: string) {
    const b = this.last?.bodies?.find(x => x.key === key);
    if (!this.store || !b) return;
    const d = this.doc, id = uid("f_"), name = nextName(d, "delbody");
    const feat: DeleteBodyFeature = { id, type: "delbody", name, bodies: [b.ref] };
    this.store.change(`Add ${name}`, x => { const at = x.rollback ?? x.features.length; x.features.splice(at, 0, feat); if (x.rollback != null) x.rollback++; });
    this.renderAll();
    void this.rebuild();
  }

  /** Folds or unfolds a feature's absorbed sketch row (FR-HIS-013). */
  private toggleFeat(id: string) {
    if (this.closedFeats.has(id)) this.closedFeats.delete(id); else this.closedFeats.add(id);
    this.selected = id;
    this.renderTree();
  }

  /** Whether a feature is hidden in the view (eye button, FR-HIS-013); null: it can't be hidden. */
  private isHidden(f: Feature): boolean | null {
    if (f.type === "sketch") return !this.sketchShown(f);
    if (f.type === "plane" || f.type === "axis" || f.type === "point" || f.type === "csys" || f.type === "helix" || f.type === "curve" || f.type === "sketch3d") return !!f.hidden;
    return null;
  }

  private toggleFolder(fid: string) {
    if (this.closedFolders.has(fid)) this.closedFolders.delete(fid); else this.closedFolders.add(fid);
    this.selected = `folder:${fid}`;
    this.renderTree();
  }

  /** Rows whose name can be changed: features, planes and the origin, bodies, folders and sub-weldments. */
  private renamable(id: string | null) { return !!id && id !== "folder:bodies" && id !== "folder:cutlist" && (!!stdOfRow(id) || /^(folder|body|wsub):/.test(id) || !!this.store?.feature(id)); }

  /** Rename in place (F2, the menu, or a second slow click). */
  startRename(id: string) {
    const folder = id.startsWith("folder:") ? this.doc.folders?.find(g => `folder:${g.id}` === id) : undefined;
    const body = id.startsWith("body:") ? id.slice(5) : null;
    const sw = id.startsWith("wsub:") ? this.doc.subWelds?.find(x => `wsub:${x.id}` === id) : undefined;
    const f = this.store?.feature(id), std = stdOfRow(id);
    const row = $("#mc-tree").querySelector<HTMLElement>(`.ft-row[data-id="${CSS.escape(id)}"]`);
    const name = row?.querySelector<HTMLElement>(".ft-name");
    if ((!f && !folder && !body && !sw && !std) || !row || !name) return;
    clearTimeout(this.slowTimer);
    renameField(name, {
      value: folder ? folder.name : sw ? sw.name : body ? this.bodyName(body) : std ? stdLabel(this.doc, std) : featureLabel(f!.name),
      empty: std ? t(STD_LABEL[std]) : undefined,
      problem: f && (v => { const p = featureNameProblem(this.doc, id, v, featureLabel); return p ? t(p.key, p.params) : ""; }),
      done: v => {
        if (v !== null) this.rename(id, v);
        this.renderTree();
        $("#mc-tree").querySelector<HTMLElement>(`.ft-row[data-id="${CSS.escape(id)}"]`)?.focus();
      },
    });
  }

  // ---------- Property panel ----------

  /** The command whose first-use coach mark shows in the panel (gap list U5), until Got it or the panel closes. */
  private coachKey: string | null = null;
  private renderPanel() {
    // A selection box with the focus keeps it across the redraw (after a clear, or a pick that redraws the panel).
    const act = document.activeElement as HTMLElement | null;
    const keep = act?.closest("#mc-pm") ? act.dataset.clearable ?? act.dataset.boxx : undefined;
    this.renderPanel0();
    this.oneStep();
    this.boxClears();
    if (keep) this.refocusBox(keep);
    this.measureButton();
    this.coach();
    if (this.mode.kind === "feature") this.syncModeStatus();
  }

  /** The focus key a selection box stands for (see boxClear.ts), or "" when it has none. */
  private boxFocus(b: HTMLElement): string {
    const k = b.dataset.k ?? "";
    return b.dataset.clear ?? b.dataset.focus ?? (k.startsWith("focus-") ? k.slice(6) : k === "sbfocus" ? "sbv" : "");
  }

  /**
   * Every selection box of a feature panel can be emptied: an × in the box when it holds something, a right-click
   * menu (Clear selections, Remove one item, Pick with this box) and Delete or Backspace on the focused box.
   */
  private boxClears() {
    const m = this.mode;
    if (m.kind !== "feature") return;
    const pm = $("#mc-pm"), f = m.draft as unknown as Parameters<typeof boxKeys>[0];
    pm.querySelectorAll<HTMLElement>(".pm-box").forEach(b => {
      const focus = this.boxFocus(b);
      if (!focus || !boxKeys(f, focus).length) return;
      b.dataset.clearable = focus;
      const name = (b.closest(".pm-field")?.querySelector(":scope > span")?.textContent ?? b.closest("fieldset")?.querySelector("legend")?.textContent ?? "").trim();
      if (boxFilled(f, focus)) {
        const wrap = document.createElement("span");
        wrap.className = "pm-boxw";
        b.replaceWith(wrap);
        wrap.append(b);
        const x = document.createElement("button");
        x.type = "button";
        x.className = "pm-boxx";
        x.dataset.boxx = focus;
        x.textContent = "×";
        const tip = name ? t("Clear {box}", { box: name }) : t("Clear selections");
        x.title = `${tip} (Delete)`;
        x.setAttribute("aria-label", tip);
        x.addEventListener("click", e => { e.stopPropagation(); this.clearBoxNow(b, focus); });
        wrap.append(x);
        b.setAttribute("aria-keyshortcuts", "Delete");
      }
      b.addEventListener("keydown", e => {
        if ((e.key === "Delete" || e.key === "Backspace") && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); e.stopPropagation(); this.clearBoxNow(b, focus); }
        else if (e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey)) { e.preventDefault(); const r = b.getBoundingClientRect(); this.boxMenu(b, focus, r.left, r.bottom + 2); }
      });
      b.addEventListener("contextmenu", e => { e.preventDefault(); e.stopPropagation(); this.boxMenu(b, focus, e.clientX, e.clientY); });
    });
    // Counts with their own Clear button (fillet edges, faces to delete, faces to copy): the same right-click menu.
    pm.querySelectorAll<HTMLElement>(".pm-count").forEach(c => {
      const clear = c.parentElement?.querySelector<HTMLButtonElement>('button[data-k^="clear"], button[data-k="wclear"]');
      if (!clear) return;
      c.addEventListener("contextmenu", e => { e.preventDefault(); e.stopPropagation(); this.showMenu([[t("Clear selections"), () => clear.click(), "×"]], e.clientX, e.clientY, () => clear.focus()); });
    });
  }

  /** The focus a box gives the panel when picked again after a clear. */
  private setBoxFocus(b: HTMLElement) {
    const m = this.mode;
    if (m.kind !== "feature") return;
    const k = b.dataset.k ?? "";
    const fc = b.dataset.focus || (k.startsWith("focus-") ? k.slice(6) : k === "sbfocus" ? "sbv" : "");
    if (fc && fc !== "ref") m.focus = fc as Focus;
  }

  private clearBoxNow(b: HTMLElement, focus: string) {
    const m = this.mode;
    if (m.kind !== "feature") return;
    this.setBoxFocus(b);
    if (!clearBox(m.draft as unknown as Parameters<typeof clearBox>[0], focus)) { this.renderPanel(); this.drawDecor(); }
    else this.draftChanged();
    this.refocusBox(focus);
  }

  private refocusBox(focus: string) { $("#mc-pm").querySelector<HTMLElement>(`.pm-box[data-clearable="${focus}"]`)?.focus(); }

  /** The name of one item of a box, for its Remove row. */
  private boxItemName(it: BoxItem): string {
    const n = it.index + 1;
    switch (it.kind) {
      case "feature": { const sf = it.id ? this.store?.feature(it.id) : undefined; return sf ? featureLabel(sf.name) : t("Feature {n}", { n }); }
      case "instance": return t("Instance {n}", { n: it.id ?? n });
      case "edge": return t("Edge {n}", { n });
      case "body": return t("Body {n}", { n });
      case "vertex": return t("Vertex {n}", { n });
      case "region": return t("Region {n}", { n });
      case "piece": return t("Piece {n}", { n });
      case "reference": return t("Reference {n}", { n });
      case "hole": return t("Hole {n}", { n });
      default: return t("Face {n}", { n });
    }
  }

  private boxMenu(b: HTMLElement, focus: string, x: number, y: number) {
    const m = this.mode;
    if (m.kind !== "feature") return;
    const f = m.draft as unknown as Parameters<typeof clearBox>[0];
    const items: ([string, () => void, string?] | null)[] = [];
    if (boxFilled(f, focus)) items.push([t("Clear selections"), () => this.clearBoxNow(b, focus), "×"]);
    const list = boxItems(f, focus);
    if (list.length) {
      items.push(null);
      list.forEach(it => items.push([t("Remove {name} from the list", { name: this.boxItemName(it) }), () => {
        if (m.kind !== "feature") return;
        this.setBoxFocus(b);
        if (removeBoxItem(m.draft as unknown as Parameters<typeof clearBox>[0], it)) this.draftChanged();
        this.refocusBox(focus);
      }]));
    }
    if (items.length) items.push(null);
    items.push([t("Pick with this box"), () => { b.click(); this.refocusBox(focus); }]);
    this.showMenu(items, x, y, () => this.refocusBox(focus));
  }

  /** The 📏 Measure toggle in a feature panel's head (gap list M8). */
  private measureButton() {
    const m = this.mode;
    if (m.kind !== "feature") { this.measuring = false; return; }
    const pm = $("#mc-pm");
    pm.classList.toggle("pm-measuring", this.measuring);
    const okc = pm.querySelector(":scope > .pm-head .pm-okc");
    if (!okc || okc.querySelector(".pm-meas")) return;
    if (this.measuring) {
      const note = document.createElement("p");
      note.className = "pm-measnote";
      note.setAttribute("role", "status");
      note.textContent = t("Measuring: clicks in the view measure. Esc or the ruler goes back to picking.");
      okc.closest(".pm-head")!.after(note);
    }
    const b = document.createElement("button");
    b.className = "icon pm-meas";
    b.dataset.a = "pmmeasure";
    b.setAttribute("aria-pressed", String(this.measuring));
    const tip = this.measuring ? t("Back to picking (Esc)") : t("Measure without leaving the command (M)");
    b.title = tip;
    b.setAttribute("aria-label", tip);
    b.innerHTML = icon("measure");
    b.addEventListener("click", () => this.setMeasuring(!this.measuring));
    okc.prepend(b);
  }

  private coach() {
    const m = this.mode;
    const key = m.kind === "sketch" ? "sketch" : m.kind === "feature" ? (m.draft.type === "extrude" && m.draft.op === "cut" ? "cut" : m.draft.type) : null;
    if (!key) { this.coachKey = null; return; }
    if (this.coachKey !== key) {
      this.coachKey = null;
      if (!coachFirst(key)) return;
      this.coachKey = key;
    }
    const pm = $("#mc-pm");
    if (pm.hidden || pm.querySelector(".pm-coach")) return;
    const [title, how] = COACH[key];
    const card = document.createElement("div");
    card.className = "pm-coach";
    card.setAttribute("role", "note");
    card.innerHTML = `<div class="pm-coach-h"><span aria-hidden="true">${icon("bulb")}</span> <b>${esc(t(title))}</b></div><p>${esc(t(how))}</p>`
      + `<div class="pm-coach-a"><button class="btn small" data-coach="ok">${esc(t("Got it"))}</button><button class="btn small ghost" data-coach="off">${esc(t("Turn off tips"))}</button></div>`;
    card.addEventListener("click", e => {
      const a = (e.target as HTMLElement).closest<HTMLElement>("[data-coach]")?.dataset.coach;
      if (!a) return;
      if (a === "off") setTips(false);
      this.coachKey = null;
      card.remove();
    });
    const head = pm.querySelector(":scope > .pm-head");
    if (head) head.after(card); else pm.prepend(card);
  }

  private renderPanel0() {
    const pm = $("#mc-pm");
    const m = this.mode;
    if (!this.store || m.kind === "none") { pm.hidden = true; pm.innerHTML = ""; return; }
    pm.hidden = false;
    this.noteDraft();
    // Selection box colours (FR-SEL-011) once the panel's markup is in.
    queueMicrotask(() => { this.tintBoxes(); this.drawValueCallouts(); });
    const head = (title: string, help: string, ok = false) => (ok ? okHead(title) : `<div class="pm-head"><h3>${esc(title)}</h3></div>`) + `<p class="pm-help muted">${esc(help)}</p>`;
    if (m.kind === "plane") {
      const ed = m.edit, sk = ed ? this.store.feature(ed.id) : undefined;
      pm.innerHTML = (ed ? head(t("Sketch plane"), t("Pick another plane or flat face for {name}. The sketch keeps its shape; relations to model edges that no longer resolve become dangling.", { name: featureLabel(sk?.name ?? "") }), true)
        + `<p class="pm-help"><b>${esc(t("Plane"))}:</b> <span data-a="cur" translate="no">${esc(this.refLabel(ed.plane))}</span></p>`
        + `<div class="pm-field"><span>${esc(t("X axis"))}</span><button class="pm-box${ed.pickX ? " focus" : ""}" data-a="xpick" title="${esc(t("Click, then click a straight edge: the sketch X axis runs along it"))}">${esc(ed.xAxis ? t("Edge") : t("Plane direction"))}</button></div>`
        + (ed.xAxis ? `<label class="chk pm-chk"><input type="checkbox" data-a="xflip"${ed.xAxis.flip ? " checked" : ""} />${esc(t("Reverse X axis"))}</label><button class="btn small" data-a="xclear">${esc(t("Use the plane direction"))}</button>` : "")
        : head(t("Sketch"), this.afterSketch ? t("Pick a plane or a flat face for the sketch, or a sketch in the tree.") : t("Pick a plane or a flat face for the sketch.")))
        + `<div class="pm-planes">${(["XY", "XZ", "YZ"] as const).map(s => `<button class="btn small" data-std="${s}">${esc(stdLabel(this.doc, s))}</button>`).join("")}</div>`;
      pm.querySelectorAll<HTMLElement>("[data-std]").forEach(b => b.addEventListener("click", () => this.planePicked({ std: b.dataset.std as "XY" })));
      pm.querySelector("[data-a=ok]")?.addEventListener("click", () => this.ok());
      pm.querySelector("[data-a=cancel]")?.addEventListener("click", () => void this.cancel());
      if (ed) {
        pm.querySelector("[data-a=xpick]")?.addEventListener("click", () => { ed.pickX = !ed.pickX; this.renderPanel(); this.renderBar(); });
        pm.querySelector<HTMLInputElement>("[data-a=xflip]")?.addEventListener("change", ev => { if (ed.xAxis) { if ((ev.target as HTMLInputElement).checked) ed.xAxis.flip = true; else delete ed.xAxis.flip; } this.renderPanel(); void this.rebuild(); });
        pm.querySelector("[data-a=xclear]")?.addEventListener("click", () => { delete ed.xAxis; ed.pickX = false; this.renderPanel(); void this.rebuild(); });
      }
      return;
    }
    if (m.kind === "sketch") { this.renderSketchPanel(pm, m.editor); return; }
    if (m.kind === "props") { this.renderPropsPanel(pm, m.draft); return; }
    if (m.kind === "eq") { this.renderEqPanel(pm, m.draft); return; }
    if (m.kind === "cfg") { this.renderCfgPanel(pm); return; }
    const f = m.draft;
    const sketches = this.doc.features.slice(0, m.index).filter((x): x is SketchFeature => x.type === "sketch");
    const unit = units.current;
    const numField = (key: string, label: string, n: Num, q: "length" | "angle") => {
      const shown = n.expr ?? (q === "angle" ? trimNum((n.v * 180) / Math.PI, 4) : trimNum(n.v * UNITS[unit].f, 6));
      return `<label class="pm-field"><span>${esc(label)}</span><span class="pm-in"><input type="text" inputmode="decimal" data-num="${key}" data-q="${q}" value="${esc(shown)}" spellcheck="false" /><span class="muted">${q === "angle" ? "°" : unit}</span></span></label>`;
    };
    // A revolve's Profile list leaves out sketches holding only one line: such a sketch is an axis (Andrey 2026-12-03).
    const sketchSel = (cur: string, rev = false) => `<label class="pm-field"><span>${esc(t("Sketch"))}</span><select data-k="sketch">${sketches.filter(s => !rev || s.id === cur || !loneLine(s)).map(s => `<option value="${s.id}"${s.id === cur ? " selected" : ""}>${esc(featureLabel(s.name))}</option>`).join("")}</select></label>`;
    const name = `<label class="pm-field"><span>${esc(t("Name"))}</span><input type="text" data-k="name" value="${esc(featureLabel(f.name))}" spellcheck="false" translate="no" /></label>`;
    const status = (f.type === "fillet" || f.type === "chamfer") ? this.last?.preview?.status as FeatureStatus | undefined : this.last?.statuses.find(s => s.id === f.id);
    // A command just opened is only waiting for its first pick: that is the panel's step, not an error, until ✓ is tried.
    const asks = m.isNew && !m.tried && !!status && !status.ok && /^(Pick|Click|Select) /.test(status.message ?? "");
    // What ✓ found missing is said once, in the panel; it goes with the next change of the draft.
    const lack = m.lack && m.lack.draft === JSON.stringify(f) ? m.lack.text : "";
    const err = lack ? `<p class="pm-err" role="alert" data-lack>⚠ ${esc(lack)}</p>` : status && !status.ok && !asks ? `<p class="pm-err" role="alert">⚠ ${esc(statusText(status))}</p>` : "";
    this.stepOff = !!err;
    if (asks !== !!this.asking || asks) { this.asking = asks ? statusText(status!) : ""; this.syncModeStatus(); }
    let body = "";
    let title = "";
    // Property panel-style group boxes (FR-UI-040).
    const group = (legend: string, inner: string, extra = "") => `<fieldset class="pm-group"${extra}><legend>${esc(legend)}</legend>${inner}</fieldset>`;
    const chk = (k: string, on: boolean | undefined, label: string) => `<label class="chk pm-chk"><input type="checkbox" data-k="${k}"${on ? " checked" : ""} />${esc(label)}</label>`;
    const opSel = (op: string) => `<label class="pm-field"><span>${esc(t("Operation"))}</span><select data-k="op"><option value="boss"${op === "boss" ? " selected" : ""}>${esc(t("Add material"))}</option><option value="cut"${op === "cut" ? " selected" : ""}>${esc(t("Remove material"))}</option></select></label>`;
    if (f.type === "extrude") {
      title = f.op === "cut" ? t("Cut") : t("Extrude");
      const ends: [string, string][] = [["blind", t("Blind")], ["mid", t("Mid plane")], ["through", t("Through all")], ...(f.op === "cut" ? [["through2", t("Through all - both")] as [string, string]] : []), ["next", t("Up to next")], ["vertex", t("Up to vertex")], ["upto", t("Up to face or plane")], ["offset", t("Offset from surface")], ["body", t("Up to body")]];
      const tg = this.extrudeTarget(f, m.focus);
      const starts: [string, string][] = [["sketch", t("Sketch plane")], ["offset", t("Offset")], ["surface", t("Surface/Face/Plane")], ["vertex", t("Vertex")]];
      const startSel = `<label class="pm-field"><span>${esc(t("Start from"))}</span><select data-k="start">${starts.map(([v, l]) => `<option value="${v}"${(f.start ?? "sketch") === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`
        + (f.start === "offset" ? numField("startOffset", t("Start offset"), f.startOffset ?? { v: 10 }, "length") + chk("startReverse", f.startReverse, t("Reverse direction")) : "")
        + (f.start === "surface" || f.start === "vertex" ? `<div class="pm-field"><span>${esc(t("Start at"))}</span><button class="pm-box${tg?.startsWith("start") ? " focus" : ""}" data-focus="start" translate="no">${esc(f.start === "surface" ? this.refLabel(f.startRef) : this.vertexLabel(f.startVertex))}</button></div>` : "");
      const endSel = `<label class="pm-field"><span>${esc(t("End condition"))}</span><select data-k="end">${ends.map(([v, l]) => `<option value="${v}"${f.end === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`;
      const upto = f.end === "upto" || f.end === "offset";
      const openSk = this.store?.feature(f.sketch);
      const thinOpen = openSk?.type === "sketch" && openProfile(openSk);
      const thinSel = f.thin ? `<label class="pm-field"><span>${esc(t("Type"))}</span><select data-k="thinMode">${([["inside", thinOpen ? t("Side 1") : t("Inside the profile")], ["outside", thinOpen ? t("Side 2") : t("Outside the profile")], ["mid", t("Mid-plane")]] as const).map(([v, l]) => `<option value="${v}"${f.thin!.mode === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>` + numField("thin.t", t("Thickness"), f.thin.t, "length")
        + (thinOpen ? `<p class="pm-help muted">${esc(t("Side 1 is on the left of the chain's first line; the preview shows it."))}</p>` : "") : "";
      // Direction 2 (FR-FT-011): its own end condition, as a CAD app offers (no mid plane or through all - both).
      const e2 = f.end2 ?? "blind";
      const bodyName = (r: FaceRef | undefined) => r ? t("Body of {name}", { name: featureLabel(this.store?.feature(r.name.split(":")[0])?.name ?? "?") }) : t("None");
      const draft2On = !!f.draft2 && Math.abs(f.draft2.angle.v) > 1e-9;
      const dir2Body = `<label class="pm-field"><span>${esc(t("End condition"))}</span><select data-k="end2">${DIR2_ENDS.map(v => `<option value="${v}"${e2 === v ? " selected" : ""}>${esc(ends.find(x => x[0] === v)![1])}</option>`).join("")}</select></label>`
        + (e2 === "upto" || e2 === "offset" ? `<div class="pm-field"><span>${esc(t("Up to"))}</span><button class="pm-box${tg === "upto2" ? " focus" : ""}" data-focus="upto2" aria-label="${esc(t("Up to (direction 2)"))}: ${esc(this.refLabel(f.upTo2))}" translate="no">${esc(this.refLabel(f.upTo2))}</button></div>` : "")
        + (e2 === "vertex" ? `<div class="pm-field"><span>${esc(t("Up to"))}</span><button class="pm-box${tg === "vertex2" ? " focus" : ""}" data-focus="upto2" translate="no">${esc(this.vertexLabel(f.upToVertex2))}</button></div>` : "")
        + (e2 === "body" ? `<div class="pm-field"><span>${esc(t("Body"))}</span><button class="pm-box${tg === "body2" ? " focus" : ""}" data-focus="upbody2" translate="no">${esc(bodyName(f.upToBody2))}</button></div>` : "")
        + (e2 === "offset" ? numField("upToOffset2", t("Offset distance"), f.upToOffset2 ?? { v: 5 }, "length") + chk("reverseOffset2", f.reverseOffset2, t("Reverse offset")) : "")
        + (e2 === "blind" ? numField("depth2", t("Depth 2"), f.depth2 ?? f.depth, "length")
          // Direction 2's own draft (FR-FT-014), as a CAD app: off at 0°.
          + chk("draft2On", draft2On, t("Draft on/off")) + (draft2On ? numField("draft2.angle", t("Draft angle"), f.draft2!.angle, "angle") + chk("draft2Out", f.draft2!.outward, t("Draft outward")) : "") : "");
      // Selected Contours comes first when the sketch needs it, as a CAD app opens that box.
      const needCt = this.needsContours(f);
      body = (needCt ? this.contoursGroup(f, m.focus) : "") + group(t("From"), sketchSel(f.sketch) + opSel(f.op) + (f.op === "boss" && this.last?.data ? chk("merge", f.merge !== false, t("Merge result")) : "") + startSel)
        + group(t("Direction 1"), endSel
          + (upto ? `<div class="pm-field"><span>${esc(t("Up to"))}</span><button class="pm-box${tg === "upto" ? " focus" : ""}" data-k="focus-upto" data-focus="upto" aria-label="${esc(t("Up to"))}: ${esc(this.refLabel(f.upTo))}" translate="no">${esc(this.refLabel(f.upTo))}</button></div><p class="pm-help muted pm-ask">${esc(t("Click a flat face or a plane in the view or the tree."))}</p>` : "")
          + (f.end === "vertex" ? `<div class="pm-field"><span>${esc(t("Up to"))}</span><button class="pm-box${tg === "vertex" ? " focus" : ""}" data-focus="upto" translate="no">${esc(this.vertexLabel(f.upToVertex))}</button></div><p class="pm-help muted pm-ask">${esc(t("Click near the end of an edge, or a reference point in the tree."))}</p>` : "")
          + (f.end === "next" ? `<p class="pm-help muted">${esc(t("Stops at the next face the profile meets."))}</p>` : "")
          + (f.end === "body" ? `<div class="pm-field"><span>${esc(t("Body"))}</span><button class="pm-box${tg === "body" ? " focus" : ""}" data-focus="upbody" translate="no">${esc(f.upToBody ? t("Body of {name}", { name: featureLabel(this.store?.feature(f.upToBody.name.split(":")[0])?.name ?? "?") }) : t("None"))}</button></div><p class="pm-help muted pm-ask">${esc(t("Click any face of the body the extrusion stops at."))}</p>` : "")
          + (f.end === "offset" ? numField("upToOffset", t("Offset distance"), f.upToOffset ?? { v: 5 }, "length") + chk("reverseOffset", f.reverseOffset, t("Reverse offset")) : "")
          + (f.end === "through" || f.end === "through2" || f.end === "next" || f.end === "vertex" || f.end === "body" || upto ? "" : numField("depth", t("Depth"), f.depth, "length"))
          + (upto || f.end === "vertex" ? "" : chk("flip", f.flip, t("Reverse direction")))
          + (f.op === "cut" ? chk("outside", f.outside, t("Flip side to cut (keep inside the profile)")) : "")
          + (f.end === "blind" || f.end === "mid" ? chk("draftOn", !!f.draft, t("Draft on/off")) + (f.draft ? numField("draft.angle", t("Draft angle"), f.draft.angle, "angle") + chk("draftOut", f.draft.outward, t("Draft outward")) : "") : "")
          + (f.end === "blind" || f.end === "mid" ? `<p class="pm-help muted">${esc(t("Or drag the orange arrow in the view."))}</p>` : ""))
        + (f.end !== "mid" && f.end !== "through2" ? group(t("Direction 2"), chk("dir2", hasDir2(f), t("Direction 2")) + (hasDir2(f) ? dir2Body : "")) : "")
        + group(t("Thin feature"), chk("thinOn", !!f.thin, t("Thin feature")) + thinSel)
        + (needCt ? "" : this.contoursGroup(f, m.focus)) + this.scopeGroup(f, m.focus);
    } else if (f.type === "revolve") {
      title = t("Revolve");
      const sk = this.store.feature(f.sketch) as SketchFeature | undefined;
      const rvEnd = f.end === "upto" ? "upto" : f.mid ? "mid" : "blind";
      body = group(t("Axis of revolution"), `<label class="pm-field"><span>${esc(t("Axis"))}</span><select data-k="axis">${this.axisOptions(f, sk, m.index)}</select></label>`
          + `<p class="pm-help muted">${esc(t("Or click a sketch line, a straight edge or an axis in the view."))}</p>`)
        + group(t("Direction 1"), `<label class="pm-field"><span>${esc(t("Revolve type"))}</span><select data-k="rvEnd">${([["blind", t("Blind")], ["mid", t("Mid plane")], ["upto", t("Up to face or plane")]] as const).map(([v, l]) => `<option value="${v}"${rvEnd === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`
          + (rvEnd === "upto" ? `<div class="pm-field"><span>${esc(t("Up to"))}</span><button class="pm-box focus" data-k="focus-upto" aria-label="${esc(t("Up to"))}: ${esc(this.refLabel(f.upTo))}" translate="no">${esc(this.refLabel(f.upTo))}</button></div><p class="pm-help muted pm-ask">${esc(t("Click a flat face or a plane through the axis, in the view or the tree."))}</p>`
            : numField("angle", t("Angle"), f.angle, "angle"))
          + chk("flip", f.flip, t("Reverse direction")) + (rvEnd === "upto" ? "" : `<p class="pm-help muted">${esc(t("Or drag the orange handle in the view."))}</p>`))
        + (rvEnd === "blind" ? group(t("Direction 2"), chk("dir2", !!(f.angle2 && f.angle2.v > 0), t("Direction 2")) + (f.angle2 && f.angle2.v > 0 ? numField("angle2", t("Angle 2"), f.angle2, "angle") : "")) : "")
        + group(t("Profile"), sketchSel(f.sketch, true) + opSel(f.op) + (f.op === "boss" && this.last?.data ? chk("merge", f.merge !== false, t("Merge result")) : ""))
        + group(t("Thin feature"), chk("thinOn", !!f.thin, t("Thin feature")) + (f.thin ? `<label class="pm-field"><span>${esc(t("Type"))}</span><select data-k="thinMode">${([["inside", sk && openProfile(sk, f.axis || undefined) ? t("Side 1") : t("Inside the profile")], ["outside", sk && openProfile(sk, f.axis || undefined) ? t("Side 2") : t("Outside the profile")], ["mid", t("Mid-plane")]] as const).map(([v, l]) => `<option value="${v}"${f.thin!.mode === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>` + numField("thin.t", t("Thickness"), f.thin.t, "length") : ""))
        + this.contoursGroup(f, m.focus) + this.scopeGroup(f, m.focus);
    } else if (f.type === "fillet" || f.type === "chamfer") {
      title = f.type === "fillet" ? t("Fillet") : t("Chamfer");
      const cm = f.type === "chamfer" ? f.mode ?? "equal" : "equal";
      const multi = f.type === "fillet" && !!f.multi;
      const vari = f.type === "fillet" && !!f.variable;
      const rIn = (key: string, i: number, v: number, label: string) => `<span class="pm-in"><input type="text" inputmode="decimal" data-${key}="${i}" value="${esc(trimNum(v * UNITS[unit].f, 6))}" aria-label="${esc(label)} ${esc(t("Edge {n}", { n: i + 1 }))}" spellcheck="false" /><span class="muted">${unit}</span></span>`;
      const fu = UNITS[unit].f;
      const items = `<ul class="pm-items" aria-label="${esc(t("Edges"))}">${f.edges.map((e, i) => `<li${vari ? ' class="pm-vr"' : ""}><span>${esc(t("Edge {n}", { n: i + 1 }))}</span>${vari ? `<span class="pm-vr-r"><span class="pm-vr-t" aria-hidden="true" title="${esc(t("Start radius"))}">a</span>${rIn("er", i, (e as { r?: number }).r ?? (f as FilletFeature).radius.v, t("Start radius"))}<span class="pm-vr-t" aria-hidden="true" title="${esc(t("End radius"))}">b</span>${rIn("er2", i, (e as { r2?: number; r?: number }).r2 ?? (e as { r?: number }).r ?? (f as FilletFeature).radius.v, t("End radius"))}</span>${this.varPoints(e as FilletFeature["edges"][number], i, unit)}` : ""}${multi ? `<span class="pm-in"><input type="text" inputmode="decimal" data-er="${i}" value="${esc(trimNum(((e as { r?: number }).r ?? (f as FilletFeature).radius.v) * fu, 6))}" aria-label="${esc(t("Radius"))} ${esc(t("Edge {n}", { n: i + 1 }))}" spellcheck="false" /><span class="muted">${unit}</span></span>` : ""}<button class="icon" data-rm="${i}" title="${esc(t("Remove"))}" aria-label="${esc(t("Remove"))} ${esc(t("Edge {n}", { n: i + 1 }))}">✕</button></li>`).join("")}</ul>`
        + (f.edges.length ? `<button class="btn small" data-k="clear">${esc(t("Clear edges"))}</button>` : "");
      const sizes = (f.type === "chamfer" ? `<label class="pm-field"><span>${esc(t("Type"))}</span><select data-k="mode"><option value="equal"${cm === "equal" ? " selected" : ""}>${esc(t("Equal distance"))}</option><option value="two"${cm === "two" ? " selected" : ""}>${esc(t("Two distances"))}</option><option value="angle"${cm === "angle" ? " selected" : ""}>${esc(t("Distance and angle"))}</option><option value="offset"${cm === "offset" ? " selected" : ""}>${esc(t("Offset face"))}</option><option value="vertex"${cm === "vertex" ? " selected" : ""}>${esc(t("Vertex"))}</option></select></label>` : "")
        + (f.type === "fillet" ? numField("radius", multi ? t("Default radius") : t("Radius"), f.radius, "length") + chk("multi", f.multi, t("Multiple radius fillet")) + chk("variable", f.variable, t("Variable radius fillet")) + (!multi && !vari ? this.profileFields(f as FilletFeature) : "") + (multi ? `<p class="pm-help muted">${esc(t("Type each edge's radius in the list, or click its callout in the view."))}</p>` : "") + (vari ? `<p class="pm-help muted">${esc(t("Each edge goes from its start radius (a) to its end radius (b): type them in the list or click the callouts at the edge ends."))} ${esc(t("+ Point adds a radius between the ends; its position is a share of the edge length from end a."))}</p>` : "") : numField("distance", t("Distance"), f.distance, "length"))
        + (f.type === "chamfer" && (cm === "two" || cm === "vertex") ? numField("distance2", t("Distance 2"), f.distance2 ?? { v: f.distance.v }, "length") : "")
        + (f.type === "chamfer" && cm === "vertex" ? numField("distance3", t("Distance 3"), f.distance3 ?? { v: f.distance.v }, "length") + `<p class="pm-help muted">${esc(t("Distance 1 runs along the edge you clicked next to the corner; 2 and 3 along the other two edges."))}</p>` : "")
        + (f.type === "chamfer" && cm === "offset" ? `<p class="pm-help muted">${esc(t("Both faces move in by the distance; the chamfer runs where they meet, so it stays even on faces that are not square."))}</p>` : "")
        + (f.type === "chamfer" && cm === "angle" ? numField("angle", t("Angle"), f.angle ?? { v: Math.PI / 4 }, "angle") : "")
        + (f.type === "chamfer" && (cm === "two" || cm === "angle") ? chk("flip", f.flip, t("Flip direction")) : "");
      const kindSel = f.type === "fillet" ? group(t("Fillet type"), `<label class="pm-field"><span>${esc(t("Type"))}</span><select data-k="kind">${([["edge", t("Edge fillet")], ["face", t("Face fillet")], ["full", t("Full round fillet")]] as const).map(([v, l]) => `<option value="${v}"${(f.kind ?? "edge") === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`) : "";
      if (f.type === "fillet" && f.kind) {
        const fbox = (fc: Focus, label: string, n: number) => `<div class="pm-field"><span>${esc(label)}</span><button class="pm-box${m.focus === fc ? " focus" : ""}" data-focus="${fc}" translate="no">${esc(n ? t("{n} face|{n} faces", { n }) : t("None"))}</button></div>`;
        const full = f.kind === "full";
        body = kindSel + group(t("Items to fillet"), fbox("fs1", full ? t("Side face set 1") : t("Face set 1"), f.faces1?.length ?? 0)
            + (full ? fbox("fc", t("Center face set"), f.center?.length ?? 0) : "")
            + fbox("fs2", full ? t("Side face set 2") : t("Face set 2"), f.faces2?.length ?? 0)
            + (full ? "" : `<div class="pm-field"><span>${esc(t("Hold line"))}</span><button class="pm-box${m.focus === "hold" ? " focus" : ""}" data-focus="hold" translate="no">${esc(f.hold?.length ? t("{n} edge|{n} edges", { n: f.hold.length }) : t("None"))}</button></div>`)
            + `<button class="btn small" data-k="clearSets">${esc(t("Clear selections"))}</button>`
            + `<p class="pm-help muted pm-ask">${esc(full ? t("Pick the faces on one side, the centre faces between them, then the faces on the other side. The centre becomes a half round touching both sides.") : t("Pick the faces of set 1, then set 2: the edges where they meet are rounded."))}</p>`
            + (full ? "" : `<p class="pm-help muted">${esc(t("A hold line (optional) is an edge on one of the faces where the fillet must end: the radius then changes along the edges to reach it."))}</p>`))
          + (full ? "" : group(t("Fillet parameters"), f.hold?.length ? `<p class="pm-help muted">${esc(t("The hold line sets the radius."))}</p>` : numField("radius", t("Radius"), f.radius, "length")));
      } else if (f.type === "chamfer" && cm === "vertex") {
        const vs = f.vertices ?? [];
        body = group(t("Items to chamfer"), `<p class="pm-count">${esc(t("{n} vertex|{n} vertices", { n: vs.length }))}</p><ul class="pm-items" aria-label="${esc(t("Vertices"))}">${vs.map((v, i) => `<li><span translate="no">${esc(this.vertexLabel(v))}</span><button class="icon" data-rmv="${i}" title="${esc(t("Remove"))}" aria-label="${esc(t("Remove"))} ${esc(this.vertexLabel(v))}">✕</button></li>`).join("")}</ul>`
            + `<p class="pm-help muted pm-ask">${esc(t("Click near a corner on one of its edges: the corner of three straight edges is cut off."))}</p>`)
          + group(t("Chamfer parameters"), sizes);
      } else
      body = kindSel + group(f.type === "fillet" ? t("Items to fillet") : t("Items to chamfer"), `<p class="pm-count">${esc(t("{n} edge|{n} edges", { n: f.edges.length }))}</p>` + items)
        + group(f.type === "fillet" ? t("Fillet parameters") : t("Chamfer parameters"), sizes)
        + (f.type === "fillet" ? group(t("Setback parameters"), `<div class="pm-field"><span>${esc(t("Setback vertices"))}</span><button class="pm-box${m.focus === "sbv" ? " focus" : ""}" data-k="sbfocus" aria-pressed="${m.focus === "sbv"}" translate="no">${esc(f.setbacks?.length ? t("{n} vertex|{n} vertices", { n: f.setbacks.length }) : t("None"))}</button></div>`
          + (f.setbacks?.length ? `<ul class="pm-items" aria-label="${esc(t("Setback vertices"))}">${f.setbacks.map((s, i) => `<li><span translate="no">${esc(this.vertexLabel(s.v))}</span><span class="pm-in"><input type="text" inputmode="decimal" data-sb="${i}" value="${esc(trimNum(s.d * fu, 6))}" aria-label="${esc(t("Setback distance"))} ${i + 1}" spellcheck="false" /><span class="muted">${unit}</span></span><button class="icon" data-rmsb="${i}" title="${esc(t("Remove"))}" aria-label="${esc(t("Remove"))} ${esc(this.vertexLabel(s.v))}">✕</button></li>`).join("")}</ul>` : "")
          + `<p class="pm-help muted pm-ask">${esc(t("Click near a corner where three or more filleted edges meet: the fillets stop the setback distance from the corner and one smooth patch blends it."))}</p>`) : "")
        + group(f.type === "fillet" ? t("Fillet options") : t("Chamfer options"), `<label class="chk pm-chk"><input type="checkbox" data-ui="tangent"${this.tangentProp ? " checked" : ""} />${esc(t("Tangent propagation"))}</label>` + (f.type === "fillet" ? chk("keepFit", f.keepFit, t("Keep features that fit (skip edges that fail)")) : ""));
    }
    if (f.type === "axis" || f.type === "point") {
      title = f.type === "axis" ? t("Axis") : t("Point");
      const opts: [string, string][] = f.type === "axis"
        ? [["edge", t("Straight or round edge")], ["cylinder", t("Round face")], ["planes", t("Two planes")]]
        : [["vertex", t("Vertex")], ["centre", t("Arc centre")], ["face", t("Centre of face")], ["mid", t("Midpoint of edge")]];
      const picked = f.type === "axis" && f.mode === "planes" ? (f.planes ?? []).map(p => this.refLabel(p)).join(", ") || t("None")
        : (f.type === "axis" && f.mode === "cylinder") || (f.type === "point" && f.mode === "face") ? (f.face ? t("Face picked") : t("None"))
        : f.edge ? t("Edge picked") : t("None");
      const help = f.type === "axis" && f.mode === "planes" ? t("Click two planes or flat faces in the view or the tree.")
        : (f.type === "axis" && f.mode === "cylinder") || (f.type === "point" && f.mode === "face") ? t(f.type === "axis" ? "Click a round face, a straight or round edge, or two flat faces: the type follows the click." : "Click a face of the model.")
        : f.type === "point" && f.mode === "vertex" ? t("Click an edge near the end you want.") : t(f.type === "axis" ? "Click a round face, a straight or round edge, or two flat faces: the type follows the click." : "Click an edge of the model.");
      body = group(t("Selections"), `<label class="pm-field"><span>${esc(t("Type"))}</span><select data-k="mode">${opts.map(([v, l]) => `<option value="${v}"${f.mode === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`
        + `<div class="pm-field"><span>${esc(t("Reference"))}</span><button class="pm-box focus" data-k="focus-ref" translate="no">${esc(picked)}</button></div>`)
        + `<p class="pm-help muted pm-ask">${esc(help)}</p>`;
    }
    if (f.type === "csys") {
      title = t("Coordinate system");
      const fc = m.focus ?? "origin";
      const box = (focus: Focus, label: string, value: string) => `<div class="pm-field"><span>${esc(label)}</span><button class="pm-box${fc === focus ? " focus" : ""}" data-focus="${focus}" translate="no">${esc(value)}</button></div>`;
      body = group(t("Selections"), box("origin", t("Origin"), f.origin ? this.vertexLabel(f.origin) : t("Part origin"))
          + box("cx", t("X axis"), f.x ? this.lineLabel(f.x) : t("Global X")) + chk("flipX", f.flipX, t("Reverse X direction"))
          + box("cz", t("Z axis"), f.z ? this.lineLabel(f.z) : t("Global Z")) + chk("flipZ", f.flipZ, t("Reverse Z direction")))
        + `<p class="pm-help muted pm-ask">${esc(fc === "origin" ? t("Click near the end of an edge, or a reference point in the tree.") : t("Click a straight or round edge, a flat or round face, or an axis in the tree."))}</p>`
        + `<p class="pm-help muted">${esc(t("Right-click it in the tree to use it for measurements, mass properties and mesh export."))}</p>`;
    }
    if (f.type === "thread") {
      title = f.modelled ? t("Thread") : t("Cosmetic thread");
      const sizes: [string, string][] = [["", t("Custom")], ...ISO_METRIC.map(h => [h.size, h.size] as [string, string])];
      body = group(t("Thread settings"), `<div class="pm-field"><span>${esc(t("Edge"))}</span><button class="pm-box focus" data-clear="tedge" translate="no">${esc(f.edge ? t("Edge picked") : t("None"))}</button></div>`
          + `<p class="pm-help muted${f.edge ? "" : " pm-ask"}">${esc(f.edge ? (f.internal ? t("Internal thread (in a hole)") : t("External thread (on a shaft)")) : t("Click a round edge of a cylinder."))}</p>`
          + `<label class="pm-field"><span>${esc(t("Size"))}</span><select data-k="size">${sizes.map(([v, l]) => `<option value="${v}"${(f.size ?? "") === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`
          + numField("diameter", f.internal ? t("Major diameter") : t("Minor diameter"), f.diameter, "length")
          + chk("upToEnd", f.upToEnd, t("Up to the end of the cylinder"))
          + (f.upToEnd ? "" : numField("length", t("Length"), f.length, "length"))
          + (f.pitch ? `<p class="pm-help muted">${esc(t("Pitch {p} mm", { p: trimNum(f.pitch, 3) }))}</p>` : "")
          + chk("modelled", f.modelled, t("Modelled (helical) thread"))
          + (f.modelled ? `<p class="pm-help muted">${esc(t("Cuts the real thread form into the body, for 3D printing. Slower to rebuild than a cosmetic thread."))}</p>`
            + chk("threadChamfer", !!f.chamfer, t("Chamfer the thread ends"))
            + (f.chamfer ? numField("chamfer", t("Chamfer size"), f.chamfer, "length") : "")
            + `<p class="pm-help muted">${esc(f.internal ? t("A 45° countersink at each open end it reaches, like on a nut.") : t("A 45° chamfer at each free end of the thread, like the point of a screw."))}</p>` : ""));
    }
    if (f.type === "hole") {
      title = t("Hole");
      const sel = (k: string, label: string, opts: [string, string][], cur: string) => `<label class="pm-field"><span>${esc(label)}</span><select data-k="${k}">${opts.map(([v, l]) => `<option value="${v}"${v === cur ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`;
      const hbox = (focus: Focus, label: string, value: string) => `<div class="pm-field"><span>${esc(label)}</span><button class="pm-box${m.focus === focus ? " focus" : ""}" data-focus="${focus}" translate="no">${esc(value)}</button></div>`;
      const favs = loadFavs();
      // FR-FT-051 UX: Type and Positions tabs as in other CAD apps; view picks work on either tab.
      if (this.holeTabOf !== f) { this.holeTabOf = f; this.holeTab = "type"; }
      const tab = this.holeTab;
      const kindNames: Record<HoleFeature["kind"], string> = { simple: t("Simple hole"), clear: t("Clearance hole"), cbore: t("Counterbore"), cdrill: t("Counterdrill"), csink: t("Countersink"), tapped: t("Tapped hole"), ptap: t("Tapered tap"), slot: t("Slot"), insert: t("Heat-set insert"), adv: t("Advanced hole"), captive: t("Captive screw") };
      const favOpen = (() => { try { return localStorage.getItem("mc:holeFavOpen") === "1"; } catch { return false; } })();
      const typeTab = this.holePreview(f)
        + `<details class="pm-group pm-favs" data-ui="favs"${favOpen ? " open" : ""}><summary>${esc(t("Favourites"))}${favs.length ? ` <span class="muted">(${favs.length})</span>` : ""}</summary><label class="pm-field"><span>${esc(t("Favourite"))}</span><select data-ui="fav"><option value="">${esc(t("None"))}</option>${favs.map((x, i) => `<option value="${i}" translate="no">${esc(x.name)}</option>`).join("")}</select></label>`
          + `<label class="pm-field"><span>${esc(t("Name"))}</span><input type="text" data-ui="favName" value="${esc(holeTitle(f))}" spellcheck="false" translate="no" /></label>`
          + `<div class="pm-rels"><button class="btn small" data-ui="favSave">${esc(t("Save as favourite"))}</button>${favs.length ? `<button class="btn small" data-ui="favDel">${esc(t("Delete favourite"))}</button>` : ""}</div></details>`
        + group(t("Hole type"), `<div class="pm-hkinds" role="group" aria-label="${esc(t("Hole type"))}">${HOLE_KINDS.map(k => `<button type="button" class="pm-hkind${f.kind === k ? " on" : ""}" data-hkind="${k}" aria-pressed="${f.kind === k}" title="${esc(kindNames[k])}" aria-label="${esc(kindNames[k])}">${holeIcon(k)}</button>`).join("")}</div>` + sel("kind", t("Type"), [["simple", t("Simple hole")], ["clear", t("Clearance hole")], ["cbore", t("Counterbore")], ["cdrill", t("Counterdrill")], ["csink", t("Countersink")], ["tapped", t("Tapped hole")], ["ptap", t("Tapered tap")], ["slot", t("Slot")], ["insert", t("Heat-set insert")], ["adv", t("Advanced hole")], ["captive", t("Captive screw")]], f.kind)
          + (f.kind === "adv" ? "" : f.kind === "ptap" ? sel("standard", t("Standard"), [["npt", t("ANSI NPT (pipe taper)")], ["bspt", t("ISO 7 Rc (BSPT)")]], f.standard === "bspt" ? "bspt" : "npt")
            : f.kind !== "insert" ? sel("standard", t("Standard"), [["iso", t("ISO metric")], ["isofine", t("ISO metric fine")], ["unc", t("ANSI inch UNC")], ["unf", t("ANSI inch UNF")]], holeStd(f)) : "")
          + (f.kind === "adv" ? "" : sel("size", t("Size"), [["", t("Custom")], ...(f.kind === "insert" ? HEAT_INSERTS : f.kind === "ptap" ? TAPER_STANDARDS[f.standard === "bspt" ? "bspt" : "npt"] : HOLE_STANDARDS[holeStd(f)]).map(h => [h.size, h.size] as [string, string])], f.size ?? ""))
          + (f.kind === "insert" && insertSize(f.size) ? `<p class="pm-help muted" data-insert>${esc(t("Insert length {l} mm; keep at least {w} mm of wall around the hole (boss Ø {b} mm).", { l: trimNum(insertSize(f.size)!.length, 2), w: trimNum(insertSize(f.size)!.wall, 2), b: trimNum(insertSize(f.size)!.hole + 2 * insertSize(f.size)!.wall, 2) }))}</p>` : "")
          + ((headKind(f) === "cbore" || headKind(f) === "csink" || f.kind === "cdrill") && f.size && screwTypes(f.size, headKind(f) === "csink" ? "csink" : "cbore").length > 1
            ? sel("screw", t("Screw type"), screwTypes(f.size, headKind(f) === "csink" ? "csink" : "cbore").map(k => [k, t(SCREW_TYPES.find(x => x.key === k)!.label)] as [string, string]), f.screw ?? defaultScrew(headKind(f) === "csink" ? "csink" : "cbore")) : "")
          + (f.kind !== "tapped" && f.kind !== "ptap" && f.kind !== "insert" && f.size ? sel("fit", t("Clearance fit"), [["close", t("Close fit")], ["normal", t("Normal fit")], ["loose", t("Loose fit")]], f.fit ?? "normal") : ""))
        + (f.kind === "adv" ? this.advGroups(f, numField, group) : f.kind === "captive" ? this.captiveGroup(f, numField, group, chk) : group(t("Hole specification"), numField("diameter", f.kind === "tapped" || f.kind === "ptap" ? t("Tap drill diameter") : t("Diameter"), f.diameter, "length")
          + (f.kind === "ptap" ? numField("taperDia", t("Tapered diameter at the face"), f.taperDia ?? { v: f.diameter.v * 1.1 }, "length") : "")
          + (headKind(f) === "cbore" ? numField("cbDia", t("Counterbore diameter"), f.cbDia ?? { v: f.diameter.v * 1.7 }, "length") + numField("cbDepth", t("Counterbore depth"), f.cbDepth ?? { v: f.diameter.v }, "length") : "")
          + (headKind(f) === "csink" ? numField("csDia", t("Countersink diameter"), f.csDia ?? { v: f.diameter.v * 2 }, "length") + numField("csAngle", t("Countersink angle"), f.csAngle ?? { v: Math.PI / 2 }, "angle") : "")
          + (f.kind === "cdrill" ? numField("cdDia", t("Counterdrill diameter"), f.cdDia ?? { v: f.diameter.v * 1.7 }, "length") + numField("cdDepth", t("Counterdrill depth"), f.cdDepth ?? { v: f.diameter.v }, "length") + numField("cdAngle", t("Counterdrill angle"), f.cdAngle ?? { v: (118 * Math.PI) / 180 }, "angle") : "")
          + (f.kind === "slot" ? sel("slotHead", t("Slot type"), [["", t("Straight slot")], ["cbore", t("Counterbored slot")], ["csink", t("Countersunk slot")]], f.slotHead ?? "") : "")
          + (f.kind === "slot" ? numField("slotLen", t("Slot length"), f.slotLen ?? { v: f.diameter.v * 2 }, "length") + numField("slotAngle", t("Slot angle"), f.slotAngle ?? { v: 0 }, "angle") : "")))
        + group(t("End condition"), sel("end", t("End condition"), [["blind", t("Blind")], ["through", t("Through all")], ["next", t("Up to next")], ["vertex", t("Up to vertex")], ["upto", t("Up to face or plane")], ["offset", t("Offset from surface")]], f.end)
          + (f.end === "upto" || f.end === "offset" ? hbox("hupto", t("Up to"), this.refLabel(f.upTo)) + `<p class="pm-help muted pm-ask">${esc(t("Click a flat face or a plane in the view or the tree."))}</p>` : "")
          + (f.end === "offset" ? numField("upToOffset", t("Offset distance"), f.upToOffset ?? { v: 5 }, "length") + chk("reverseOffset", f.reverseOffset, t("Reverse offset")) : "")
          + (f.end === "vertex" ? hbox("hupto", t("Up to"), this.vertexLabel(f.upToVertex)) + `<p class="pm-help muted pm-ask">${esc(t("Click near the end of an edge, or a reference point in the tree."))}</p>` : "")
          + (f.end === "next" ? `<p class="pm-help muted">${esc(t("Each hole stops where it leaves the material."))}</p>` : "")
          + (f.end === "blind" ? numField("depth", t("Depth"), f.depth, "length") + chk("flat", f.flat, t("Flat bottom (no drill point)")) + (f.flat ? "" : numField("drillAngle", t("Drill angle"), f.drillAngle ?? { v: (118 * Math.PI) / 180 }, "angle")) : "")
          // The thread's own end condition sits under the hole's, as in a CAD app's End Condition box.
          + (f.kind === "tapped" && holeExits(f) ? sel("threadEnd", t("Thread"), [["blind", t("Blind")], ["through", t("Through all")]], f.threadEnd ?? "blind") : "")
          + (f.kind === "tapped" && !threadThrough(f) ? numField("threadDepth", t("Thread depth"), f.threadDepth ?? { v: f.diameter.v * 2 }, "length") : "")
          + (f.kind === "ptap" ? numField("threadDepth", t("Thread length"), f.threadDepth ?? { v: f.diameter.v }, "length") : "")
          + (tapTooShallow(f) !== null ? `<p class="pm-help pm-warn" role="alert" data-warn="tapdepth">${esc(t("The drill must go deeper than the thread: at least {n} for the tap's lead.", { n: `${trimNum(Math.ceil(tapTooShallow(f)! * 10) / 10 * UNITS[units.current].f, Math.max(units.decimals ?? this.doc.units.decimals, 2))} ${units.current}` }))}</p>` : "")
          + chk("flip", f.flip, t("Reverse direction")))
        + (f.kind === "insert" || f.kind === "adv" || f.kind === "captive" ? "" : group(t("Options"),
          (f.kind === "ptap" ? sel("threadMode", t("Thread display"), [["", t("Cosmetic thread")], ["remove", t("Remove thread")]], f.threadMode ?? "") : "")
          + (f.kind === "tapped" ? sel("threadMode", t("Thread display"), [["", t("Cosmetic thread")], ["remove", t("Remove thread")], ["none", t("No cosmetic thread")]], f.threadMode ?? "")
            + (f.size ? sel("tclass", t("Thread class"), threadClasses(f.size).map(c => [c, c] as [string, string]), f.tclass ?? threadClasses(f.size)[0]) : "") : "")
          + (headKind(f) === "cbore" || headKind(f) === "csink" ? chk("optHead", !!f.headClear, t("Head clearance")) + (f.headClear ? numField("headClear", t("Head clearance"), f.headClear, "length") : "") : "")
          + (headKind(f) !== "csink" ? chk("optNear", !!f.nearCs, t("Near side countersink")) + (f.nearCs ? numField("nearCs.dia", t("Diameter"), f.nearCs.dia, "length") + numField("nearCs.angle", t("Angle"), f.nearCs.angle, "angle") : "") : "")
          + (headKind(f) === "cbore" ? chk("optUnder", !!f.underCs, t("Under head countersink")) + (f.underCs ? numField("underCs.dia", t("Diameter"), f.underCs.dia, "length") + numField("underCs.angle", t("Angle"), f.underCs.angle, "angle") : "") : "")
          + (holeExits(f) && f.kind !== "slot" ? chk("optFar", !!f.farCs, t("Far side countersink")) + (f.farCs ? numField("farCs.dia", t("Diameter"), f.farCs.dia, "length") + numField("farCs.angle", t("Angle"), f.farCs.angle, "angle") : "") : "")));
      const psk = f.sketch ? this.store!.feature(f.sketch) : undefined;
      const ha = holeAxes(this.last?.frames[f.id]);
      // Positions from a sketch (Hole command Positions): the points' coordinates show; they change in the sketch.
      const skList = psk && f.pts.length ? `<ul class="pm-items pm-hpts pm-hskpts" aria-label="${esc(t("Hole positions"))}">${f.pts.map((p, i) => `<li><span>${i + 1}</span>${ha.names.map((ax, j) => `<span class="pm-in"><span class="muted">${ax}</span><span data-hpv="${i}:${j}" translate="no">${esc(trimNum(ha.show(p)[j] * UNITS[unit].f, 4))}</span></span>`).join("")}</li>`).join("")}</ul>` : "";
      const posTab = group(t("Positions"), (psk ? hbox("hsketch", t("Position sketch"), featureLabel(psk.name)) : hbox("hplane", t("Face"), this.refLabel(f.plane))) + hbox("pts", t("Hole positions"), t("{n} hole|{n} holes", { n: holeCount(f) }))
          + (f.plane || psk ? `<button class="btn small pm-hpos" data-k="hpos">${esc(psk ? t("Edit positions") : t("Place holes"))}</button>` : "")
          + skList
          + (!psk && f.pts.length ? `<ul class="pm-items pm-hpts" aria-label="${esc(t("Hole positions"))}">${f.pts.map((p, i) => `<li><span>${i + 1}</span>${holeAxes(this.last?.frames[f.id]).names.map((ax, j) => `<span class="pm-in"><span class="muted">${ax}</span><input type="text" inputmode="decimal" data-hp="${i}:${j}" value="${esc(trimNum(holeAxes(this.last?.frames[f.id]).show(p)[j] * UNITS[unit].f, 6))}" aria-label="${esc(t("Hole {n}", { n: i + 1 }))} ${ax}" spellcheck="false" /></span>`).join("")}<button class="icon" data-rmh="${i}" title="${esc(t("Remove"))}" aria-label="${esc(t("Remove"))} ${esc(t("Hole {n}", { n: i + 1 }))}">✕</button></li>`).join("")}</ul>` : "")
          + (f.plane && !psk && f.pts.length ? `<button class="btn small" data-k="addPt">${esc(t("Add hole"))}</button> ` : "")
          + (f.spots?.length ? `<ul class="pm-items pm-hpts" aria-label="${esc(t("Holes on other faces"))}">${f.spots.map((sp, i) => `<li><span>${f.pts.length + i + 1}</span><span class="muted" translate="no">${esc(this.refLabel({ face: sp.face }))}</span><button class="icon" data-rms="${i}" title="${esc(t("Remove"))}" aria-label="${esc(t("Remove"))} ${esc(t("Hole {n}", { n: f.pts.length + i + 1 }))}">✕</button></li>`).join("")}</ul>` : "")
          + ((psk ? f.spots?.length : holeCount(f)) ? `<button class="btn small" data-k="clearPts">${esc(psk ? t("Clear holes on other faces") : t("Clear holes"))}</button>` : "")
          + (f.plane && "face" in f.plane ? `<p class="pm-help muted pm-ask">${esc(t("Click another face, flat or curved, for a hole square to it there."))}</p>` : ""));
      const tabBtn = (k: "type" | "pos", label: string) => `<button type="button" role="tab" data-tab="${k}" data-htab="${k}" class="${tab === k ? "on" : ""}" aria-selected="${tab === k}" tabindex="${tab === k ? 0 : -1}">${esc(label)}</button>`;
      body = `<div class="tabs pm-htabs" role="tablist" aria-label="${esc(t("Hole"))}">${tabBtn("type", t("Type"))}${tabBtn("pos", holeCount(f) ? `${t("Positions")} (${holeCount(f)})` : t("Positions"))}</div>`
        + `<div class="pm-htab" data-hpane="type"${tab === "type" ? "" : " hidden"}>${typeTab}</div><div class="pm-htab" data-hpane="pos"${tab === "pos" ? "" : " hidden"}>${posTab}</div>`;
    }
    if (f.type === "draft") {
      title = t("Draft");
      const dbox = (focus: Focus, label: string, value: string) => `<div class="pm-field"><span>${esc(label)}</span><button class="pm-box${m.focus === focus ? " focus" : ""}" data-focus="${focus}" translate="no">${esc(value)}</button></div>`;
      const parting = f.kind === "parting";
      const kindSel = `<label class="pm-field"><span>${esc(t("Type of draft"))}</span><select data-k="dkind"><option value="neutral"${parting ? "" : " selected"}>${esc(t("Neutral plane"))}</option><option value="parting"${parting ? " selected" : ""}>${esc(t("Parting line"))}</option></select></label>`;
      if (parting) body = group(t("Type of draft"), kindSel) + group(t("Draft angle"), numField("angle", t("Angle"), f.angle, "angle"))
        + group(t("Direction of pull"), dbox("nplane", t("Plane"), this.refLabel(f.plane)) + chk("flip", f.flip, t("Reverse direction")))
        + group(t("Parting line"), dbox("faces", t("Edges"), t("{n} edge|{n} edges", { n: f.parting?.length ?? 0 }))
          + (f.parting?.length ? `<button class="btn small" data-k="clearParting">${esc(t("Clear edges"))}</button>` : "") + chk("other", f.other, t("Other face"))
          + `<p class="pm-help muted pm-ask">${esc(m.focus === "nplane" || !f.plane ? t("Click a plane or a flat face in the view or the tree.") : t("Click the edges of the parting line: the face on one side of each tapers from it. Other face drafts the face on the far side."))}</p>`);
      else
      body = group(t("Type of draft"), kindSel) + group(t("Draft angle"), numField("angle", t("Angle"), f.angle, "angle"))
        + group(t("Neutral plane"), dbox("nplane", t("Plane"), this.refLabel(f.plane)) + chk("flip", f.flip, t("Reverse direction"))
          + `<p class="pm-help muted">${esc(t("The faces keep their size where they cross this plane and taper away from it."))}</p>`)
        + group(t("Faces to draft"), dbox("faces", t("Faces"), t("{n} face|{n} faces", { n: f.faces.length }))
          + (f.faces.length ? `<button class="btn small" data-k="clearFaces">${esc(t("Clear faces"))}</button>` : "")
          + `<p class="pm-help muted pm-ask">${esc(m.focus === "nplane" || !f.plane ? t("Click a plane or a flat face in the view or the tree.") : t("Click the faces to draft; click a face again to remove it."))}</p>`);
    }
    if (f.type === "dome") {
      title = t("Dome");
      body = group(t("Parameters"), numField("distance", t("Distance"), f.distance, "length") + chk("flip", f.flip, t("Reverse direction"))
          + chk("elliptical", f.elliptical, t("Elliptical dome")))
        + group(t("Faces to dome"), `<p class="pm-count">${esc(t("{n} face|{n} faces", { n: f.faces.length }))}</p>`
          + (f.faces.length ? `<button class="btn small" data-k="clearFaces">${esc(t("Clear faces"))}</button>` : "")
          + `<p class="pm-help muted pm-ask">${esc(t("Click flat faces to dome; click a face again to remove it. A round face gets a spherical cap, or an elliptical one."))}</p>`);
    }
    if (f.type === "wrap") {
      title = t("Wrap");
      const sel = (k: string, label: string, opts: [string, string][], cur: string) => `<label class="pm-field"><span>${esc(label)}</span><select data-k="${k}">${opts.map(([v, l]) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`;
      const closed = sketches.filter(s => sketchProfileOk(s) || s.id === f.sketch);
      body = group(t("Wrap type"), sel("kind", t("Type"), [["emboss", t("Emboss")], ["deboss", t("Deboss")]], f.kind))
        + group(t("Wrap parameters"), `<div class="pm-field"><span>${esc(t("Face"))}</span><button class="pm-box${m.focus === "faces" ? " focus" : ""}" data-focus="faces" translate="no">${esc(f.face ? this.refLabel({ face: f.face }) : t("None"))}</button></div>`
          + sel("sketch", t("Source sketch"), [...(f.sketch ? [] : [["", t("None")] as [string, string]]), ...closed.map(s => [s.id, featureLabel(s.name)] as [string, string])], f.sketch)
          + numField("depth", t("Depth"), f.depth, "length"))
        + `<p class="pm-help muted">${esc(t("Sketch closed shapes on a plane parallel to the cylinder's axis, then pick the round face: the shapes wrap around it without stretching and stand out of it (emboss) or sink into it (deboss)."))}</p>`;
    }
    if (f.type === "deform") {
      title = t("Deform");
      const kind = f.kind ?? "point";
      const dirSel = `<label class="pm-field"><span>${esc(t("Direction"))}</span><select data-k="ddir">${([["normal", t("Face normal")], ["x", "X"], ["y", "Y"], ["z", "Z"]] as const).map(([v, l]) => `<option value="${v}"${(f.dir ?? "normal") === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`;
      const fbox = (k: Focus, label: string, text: string) => `<div class="pm-field"><span>${esc(label)}</span><button class="pm-box${m.focus === k ? " focus" : ""}" data-focus="${k}" translate="no">${esc(text)}</button></div>`;
      const kindSel = `<label class="pm-field pm-col"><span>${esc(t("Type"))}</span><select data-k="defkind">${([["point", t("Push at a point")], ["curve", t("Along a curve")], ["push", t("Push with a body")], ["freeform", t("Freeform: control points")]] as const).map(([v, l]) => `<option value="${v}"${kind === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`;
      const holdGroup = group(t("Faces to hold"), fbox("hold", t("Faces"), t("{n} face|{n} faces", { n: f.hold?.length ?? 0 }))
          + `<p class="pm-help muted">${esc(t("Held faces do not move; the push fades out before it reaches them. Click the box, then the faces."))}</p>`);
      if (kind === "curve") {
        const at = this.mode.kind === "feature" ? this.mode.index : this.doc.features.length;
        const curves = this.doc.features.slice(0, at).filter(g => g.type === "helix" || g.type === "curve" || g.type === "sketch3d");
        const cur = f.to ? pathKey(f.to) : "";
        const o = (v: string, l: string) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(l)}</option>`;
        const toSel = `<label class="pm-field"><span>${esc(t("Target curve"))}</span><select data-k="dto">${o("", t("None"))}${curves.map(h => o(`${h.type === "helix" ? "h" : "c"}:${h.id}`, featureLabel(h.name))).join("")}${sketches.map(s => o(`s:${s.id}`, featureLabel(s.name))).join("")}</select></label>`;
        body = group(t("Deform type"), kindSel)
          + group(t("Curves"), fbox("dfrom", t("Edges to move"), t("{n} edge|{n} edges", { n: f.from?.length ?? 0 })) + toSel + chk("flip", f.flip, t("Reverse curve direction"))
            + `<p class="pm-help muted pm-ask">${esc(t("Click the body's edges to move, then pick the curve they should lie on: a sketch, a 3D curve or a helix."))}</p>`)
          + group(t("Parameters"), numField("radius", t("Radius"), f.radius, "length"))
          + holdGroup
          + `<p class="pm-help muted">${esc(t("The edges move onto the curve; the body around them follows smoothly and stops moving at the radius."))}</p>`;
      } else if (kind === "freeform") {
        const [nu, nv] = gridOf(f.grid);
        const nsel = (k: string, label: string, v: number) => `<label class="pm-field"><span>${esc(label)}</span><select data-k="${k}">${Array.from({ length: GRID_MAX - GRID_MIN + 1 }, (_, q) => GRID_MIN + q).map(n => `<option value="${n}"${n === v ? " selected" : ""}>${n}</option>`).join("")}</select></label>`;
        const g1 = f.g1 !== false;
        const edgeSel = `<label class="pm-field"><span>${esc(t("Edges"))}</span><select data-k="ffg1"><option value="0"${g1 ? "" : " selected"}>${esc(t("Stay in place"))}</option><option value="1"${g1 ? " selected" : ""}>${esc(t("Stay in place and smooth"))}</option></select></label>`;
        const pick = this.ffPick(f);
        const moved = (f.moves ?? []).length;
        const fmt = (v: number) => trimNum(v * UNITS[unit].f, 6);
        let pointGroup: string;
        if (pick) {
          const d = moveOf(f.moves, pick.i, pick.j);
          const n = this.last?.frames[f.id]?.sp?.[pick.j * nu + pick.i]?.[1];
          const along = n ? d[0] * n[0] + d[1] * n[1] + d[2] * n[2] : 0;
          const tf = (k: string, label: string, v: number) => `<label class="pm-field"><span>${esc(label)}</span><span class="pm-in"><input type="text" inputmode="decimal" data-k="${k}" value="${esc(fmt(v))}" spellcheck="false" /><span class="muted">${unit}</span></span></label>`;
          pointGroup = group(t("Point {i}, {j}", { i: pick.i + 1, j: pick.j + 1 }),
            (n ? tf("ffn", t("Along the normal"), along) : "") + tf("ffx", t("Move X"), d[0]) + tf("ffy", t("Move Y"), d[1]) + tf("ffz", t("Move Z"), d[2])
            + `<button class="btn small" data-ffa="clear"${d.some(v => v !== 0) ? "" : " disabled"}>${esc(t("Clear point"))}</button>`);
        } else pointGroup = group(t("Point"), `<p class="pm-help muted" data-v="ffnone">${esc(f.face ? t("Click a point on the face to move it.") : t("Pick the face first."))}</p>`);
        body = group(t("Deform type"), kindSel)
          + group(t("Face to shape"), fbox("faces", t("Face"), f.face ? this.refLabel({ face: f.face }) : t("None"))
            + `<p class="pm-help muted pm-ask">${esc(t("Click the face to shape; its control points appear on it."))}</p>`)
          + group(t("Control points"), nsel("ffnu", t("Points across"), nu) + nsel("ffnv", t("Points along"), nv) + edgeSel
            + `<p class="pm-count" data-v="ffmoved">${esc(t("{n} point moved|{n} points moved", { n: moved }))}</p>`
            + `<button class="btn small" data-ffa="reset"${moved ? "" : " disabled"}>${esc(t("Reset all points"))}</button>`)
          + pointGroup
          + `<p class="pm-help muted">${esc(t("Border points stay, so the face's edges do not move. Click a point, then drag its arrow or type its move."))}</p>`;
      } else if (kind === "push") {
        body = group(t("Deform type"), kindSel)
          + group(t("Bodies"), fbox("faces", t("Face pushed into"), f.face ? this.refLabel({ face: f.face }) : t("None")) + fbox("dtool", t("Tool body"), f.tool ? this.refLabel({ face: f.tool }) : t("None"))
            + `<p class="pm-help muted pm-ask">${esc(t("Click a face of the body to change, then a face of the body that pushes into it."))}</p>`)
          + group(t("Parameters"), numField("clearance", t("Clearance"), f.clearance ?? { v: 0 }, "length") + numField("radius", t("Radius"), f.radius, "length") + dirSel + chk("flip", f.flip, t("Reverse direction")) + chk("keep", f.keep, t("Keep the tool body")))
          + `<p class="pm-help muted">${esc(t("The target body is pushed aside so the tool fits with the clearance; the body around it follows smoothly up to the radius."))}</p>`;
      } else {
        body = group(t("Deform type"), kindSel)
          + group(t("Point to push"), fbox("faces", t("Face"), f.face ? this.refLabel({ face: f.face }) : t("None"))
            + `<p class="pm-help muted pm-ask">${esc(m.focus === "faces" || !f.face ? t("Click the point on the model to push.") : t("Click the Face box, then another point, to move the push."))}</p>`)
          + group(t("Parameters"), numField("distance", t("Distance"), f.distance, "length") + numField("radius", t("Radius"), f.radius, "length") + dirSel + chk("flip", f.flip, t("Reverse direction")))
          + holdGroup
          + `<p class="pm-help muted">${esc(t("The point moves by the distance; the body around it follows smoothly and stops moving at the radius. Drag the arrow to change the distance."))}</p>`;
      }
    }
    if (f.type === "delface" || f.type === "moveface") {
      title = f.type === "delface" ? t("Delete Face") : t("Move Face");
      const mvMode = f.type === "moveface" ? f.mode ?? "offset" : "offset";
      const mvSel = f.type === "moveface" ? `<label class="pm-field"><span>${esc(t("Type"))}</span><select data-k="mvmode">${([["offset", t("Offset")], ["translate", t("Translate")], ["rotate", t("Rotate")]] as const).map(([v, l]) => `<option value="${v}"${mvMode === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>` : "";
      const mvParams = f.type !== "moveface" ? ""
        : mvMode === "translate" ? numField("dx", t("Delta X"), f.dx ?? { v: 0 }, "length") + numField("dy", t("Delta Y"), f.dy ?? { v: 0 }, "length") + numField("dz", t("Delta Z"), f.dz ?? { v: 0 }, "length")
        : mvMode === "rotate" ? `<div class="pm-field"><span>${esc(t("Axis"))}</span><button class="pm-box${m.focus === "axis" ? " focus" : ""}" data-focus="axis" translate="no">${esc(f.axis ? this.lineLabel(f.axis) : t("None"))}</button></div>` + numField("angle", t("Angle"), f.angle ?? { v: Math.PI / 18 }, "angle") + chk("flip", f.flip, t("Reverse direction"))
        : numField("distance", t("Distance"), f.distance, "length") + chk("flip", f.flip, t("Reverse direction"));
      const dfSel = f.type === "delface" ? group(t("Options"), `<label class="pm-field"><span>${esc(t("Type"))}</span><select data-k="dfmode">${([["patch", t("Delete and patch")], ["delete", t("Delete (leave a surface)")]] as const).map(([v, l]) => `<option value="${v}"${(f.mode ?? "patch") === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`) : "";
      body = dfSel + (f.type === "moveface" ? group(t("Parameters"), mvSel + mvParams) : "")
        + group(f.type === "delface" ? t("Faces to delete") : t("Faces to move"), `<p class="pm-count">${esc(t("{n} face|{n} faces", { n: f.faces.length }))}</p>`
          + (f.faces.length ? `<button class="btn small" data-k="clearFaces">${esc(t("Clear faces"))}</button>` : "")
          + `<p class="pm-help muted pm-ask">${esc(f.type === "delface" ? (f.mode === "delete" ? t("Click the faces to remove; the rest of the solid becomes an open surface body.") : t("Click the faces to remove; the faces around them grow to close the gap."))
            : mvMode === "rotate" ? (m.focus === "axis" ? t("Click the edge to turn about: an edge of the face, or a reference axis in the tree.") : t("Click flat faces to turn them about the axis; the faces around them follow."))
            : mvMode === "translate" ? t("Click flat faces to move them; only the part of the move along each face's normal changes it.")
            : t("Click flat faces to move them along their normals; out adds material, reversed removes it."))}</p>`);
    }
    if (f.type === "shell" || isCopy(f)) {
      const box = (focus: Focus, label: string, value: string) => `<div class="pm-field"><span>${esc(label)}</span><button class="pm-box${m.focus === focus ? " focus" : ""}" data-focus="${focus}" translate="no">${esc(value)}</button></div>`;
      const intField = (key: string, label: string, v: number) => `<label class="pm-field"><span>${esc(label)}</span><span class="pm-in"><input type="text" inputmode="numeric" data-int="${key}" value="${v}" spellcheck="false" /></span></label>`;
      const seeds = isCopy(f) ? (f.features.map(id => this.store!.feature(id)).filter(Boolean).map(x => featureLabel(x!.name)).join(", ") || t("None")) : "";
      const what = isCopy(f) ? f.copy ?? "features" : "features";
      const whatSel = isCopy(f) ? `<label class="pm-field"><span>${esc(t("Copy"))}</span><select data-k="copyKind">${([["features", t("Features")], ["faces", t("Faces")], ["bodies", t("Bodies")]] as const).map(([v, l]) => `<option value="${v}"${what === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>` : "";
      const picked = isCopy(f) ? (what === "faces" ? f.faces ?? [] : f.bodies ?? []) : [];
      const seedGroup = !isCopy(f) ? "" : what === "features" ? group(f.type === "mirror" ? t("Features to mirror") : t("Features to pattern"), whatSel + box("seeds", t("Features"), seeds)
        + `<p class="pm-help muted pm-ask">${esc(f.type === "mirror" ? t("Click faces of the features (or rows in the tree); none mirrors the whole body.") : t("Click faces of the features, or rows in the tree."))}</p>`
        + chk("geometry", !f.vary, t("Geometry pattern"))
        + `<p class="pm-help muted">${esc(t("Off: each instance is built again where it lands, so end conditions such as up to face hold there."))}</p>`)
        : group(what === "faces" ? t("Faces to copy") : t("Bodies to copy"), whatSel + `<p class="pm-count">${esc(what === "faces" ? t("{n} face|{n} faces", { n: picked.length }) : t("{n} body|{n} bodies", { n: picked.length }))}</p>`
          + (picked.length ? `<button class="btn small" data-k="clearCopy">${esc(what === "faces" ? t("Clear faces") : t("Clear bodies"))}</button>` : "")
          + (f.type === "mirror" && what === "bodies" ? chk("merge", f.merge, t("Merge solids")) : "")
          + `<p class="pm-help muted pm-ask">${esc(what === "faces" ? t("Click all the faces of a boss or a cut: the copies add or remove the same shape.") : t("Click a face of each body to copy; the copies become new bodies."))}</p>`);
      const skipping = f.type === "lpattern" || f.type === "cpattern" || (f.type === "spattern" && (f.src === "curve" || f.src === "fill"));
      const skipN = skipping ? (f.skip ?? []).length : 0;
      const skip = skipping ? group(t("Instances to skip"), box("skip", t("Instances"), skipN ? t("{n} skipped", { n: skipN }) : t("None"))
        + `<p class="pm-help muted pm-ask">${esc(t("Click the dots in the view: a filled dot is an instance, a hollow one is skipped."))}</p>`
        + `<label class="pm-field"><span>${esc(t("Skip"))}</span><input type="text" data-k="skip" value="${esc((f.skip ?? []).join("; "))}" spellcheck="false" placeholder="${(f.type === "lpattern" && f.dir2) || (f.type === "spattern" && f.src === "fill") ? "1,1; -2,0" : "2; 3"}" /></label><p class="pm-help muted">${esc(f.type === "spattern" && f.src === "fill" ? t("Instance places as column,row around the seed (the seed is 0,0; left and down are negative), separated by semicolons.") : f.type === "lpattern" && f.dir2 ? t("Instance numbers as column,row from 0 (the seed is 0,0), separated by semicolons.") : f.type === "cpattern" && f.dir2 ? t("Instance numbers from 0 (the seed is 0), direction 2 as -1, -2…, separated by semicolons.") : t("Instance numbers from 0 (the seed is 0), separated by semicolons."))}</p>`) : "";
      if (f.type === "shell") {
        title = t("Shell");
        body = group(t("Parameters"), numField("thickness", t("Thickness"), f.thickness, "length") + chk("outward", f.outward, t("Shell outward")))
          + group(t("Faces to remove"), `<div class="pm-field"><span>${esc(t("Faces"))}</span><button class="pm-box${m.focus !== "mthick" ? " focus" : ""}" data-focus="faces" translate="no">${esc(f.faces.length ? t("{n} face|{n} faces", { n: f.faces.length }) : t("None"))}</button></div>`
            + (f.faces.length ? `<button class="btn small" data-k="clearFaces">${esc(t("Clear faces"))}</button>` : "")
            + `<p class="pm-help muted pm-ask">${esc(t("Click the faces to leave open; none makes a closed hollow body."))}</p>`)
          + group(t("Multi-thickness settings"), `<div class="pm-field"><span>${esc(t("Faces"))}</span><button class="pm-box${m.focus === "mthick" ? " focus" : ""}" data-focus="mthick" translate="no">${esc(f.multi?.length ? t("{n} face|{n} faces", { n: f.multi.length }) : t("None"))}</button></div>`
            + `<ul class="pm-items" aria-label="${esc(t("Multi-thickness faces"))}">${(f.multi ?? []).map((x, i) => `<li><span>${esc(t("Face {n}", { n: i + 1 }))}</span><span class="pm-in"><input type="text" inputmode="decimal" data-mt="${i}" value="${esc(trimNum(x.t * UNITS[unit].f, 6))}" aria-label="${esc(t("Thickness"))} ${esc(t("Face {n}", { n: i + 1 }))}" spellcheck="false" /><span class="muted">${unit}</span></span><button class="icon" data-rmt="${i}" title="${esc(t("Remove"))}" aria-label="${esc(t("Remove"))} ${esc(t("Face {n}", { n: i + 1 }))}">✕</button></li>`).join("")}</ul>`
            + `<p class="pm-help muted pm-ask">${esc(t("Click flat faces whose walls need their own thickness; type each one in the list."))}</p>`);
      } else if (f.type === "mirror") {
        title = t("Mirror");
        body = group(t("Mirror face/plane"), box("mplane", t("Plane"), this.refLabel(f.plane)) + `<p class="pm-help muted pm-ask">${esc(t("Click a plane or a flat face in the view or the tree."))}</p>`) + seedGroup;
      } else if (f.type === "lpattern") {
        title = t("Linear pattern");
        // Spacing and instances, or Up to distance (the distance from the seed to the last instance), per direction.
        const how = (k: "total" | "total2", cur: string) => `<label class="pm-field"><span>${esc(t("Spacing"))}</span><select data-k="${k}">${([["", t("Spacing and instances")], ["1", t("Up to distance")], ["ref", t("Up to reference")]] as const).map(([v, l]) => `<option value="${v}"${cur === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`;
        // Up to reference: a plane or flat face to stop at, an offset short of it, and the spacing that follows.
        const refPart = (two: boolean) => {
          const ref = two ? f.upTo2 : f.upTo, off = (two ? f.upToOffset2 : f.upToOffset) ?? { v: 0 };
          return box(two ? "pref2" : "pref", t("Reference"), this.refLabel(ref)) + numField(two ? "upToOffset2" : "upToOffset", t("Offset distance"), off, "length")
            + `<p class="pm-help muted pm-ask">${esc(t("Click a plane or flat face across the direction: the last instance stops the offset short of it, measured from the seed's centre."))}</p>`;
        };
        const mode1 = f.upTo || m.focus === "pref" ? "ref" : f.total ? "1" : "", mode2 = f.upTo2 || m.focus === "pref2" ? "ref" : f.total2 ? "1" : "";
        body = group(t("Direction 1"), box("dir", t("Direction"), this.lineLabel(f.dir)) + how("total", mode1) + (mode1 === "ref" ? refPart(false) : numField("spacing", f.total ? t("Distance") : t("Spacing"), f.spacing, "length")) + intField("count", t("Instances"), f.count) + chk("flip", f.flip, t("Reverse direction")))
          + group(t("Direction 2"), chk("useDir2", !!f.dir2 || m.focus === "dir2", t("Direction 2"))
            + (f.dir2 || m.focus === "dir2" ? box("dir2", t("Direction"), this.lineLabel(f.dir2)) + how("total2", mode2) + (mode2 === "ref" ? refPart(true) : numField("spacing2", f.total2 ? t("Distance") : t("Spacing"), f.spacing2 ?? { v: f.spacing.v }, "length")) + intField("count2", t("Instances"), f.count2 ?? 2) + chk("flip2", f.flip2, t("Reverse direction"))
              + chk("seedOnly", f.seedOnly, t("Pattern seed only")) : ""))
          + seedGroup + skip
          + `<p class="pm-help muted pm-ask">${esc(t("For a direction, click a straight or round edge, a flat face (its normal), a round face (its axis) or a reference axis."))}</p>`;
      } else if (f.type === "spattern") {
        title = f.src === "table" ? t("Table driven pattern") : f.src === "curve" ? t("Curve driven pattern") : f.src === "fill" ? t("Fill pattern") : t("Sketch driven pattern");
        if (f.src === "fill") {
          const rf = f.region ? this.refLabel({ face: f.region }) : t("None");
          const stag = f.layout === "stagger";
          body = group(t("Fill boundary"), box("fregion", t("Face"), rf)
            + numField("margin", t("Margin"), f.margin ?? { v: 0 }, "length")
            + `<p class="pm-help muted pm-ask">${esc(t("Click the flat face to fill. Copies keep the margin clear of its edges and of holes already in it."))}</p>`)
            + group(t("Layout"), `<label class="pm-field"><span>${esc(t("Type"))}</span><select data-k="layout">${([["square", t("Square")], ["stagger", t("Staggered")]] as const).map(([v, l]) => `<option value="${v}"${(f.layout ?? "square") === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`
              + numField("spacing", t("Spacing"), f.spacing ?? { v: 10 }, "length")
              + (stag ? numField("stagger", t("Stagger angle"), f.stagger ?? { v: Math.PI / 3 }, "angle") : numField("spacing2", t("Row spacing"), f.spacing2 ?? f.spacing ?? { v: 10 }, "length"))
              + numField("angle", t("Direction"), f.angle ?? { v: 0 }, "angle")
              + `<p class="pm-help muted">${esc(stag ? t("Each row is shifted so the copies sit at the stagger angle to the row before: 60° makes equal triangles.") : t("Rows run at this angle from the face's X axis; the seed stays where it is."))}</p>`)
            + seedGroup + skip;
        } else if (f.src === "curve") {
          const pf = f.path ? this.store!.feature(pathId(f.path)) : undefined;
          body = group(t("Direction 1"), box("cpath", t("Curve"), pf ? featureLabel(pf.name) : t("None"))
            + intField("count", t("Instances"), f.count ?? 4)
            + chk("equal", f.equal, t("Equal spacing"))
            + (f.equal ? "" : numField("spacing", t("Spacing"), f.spacing ?? { v: 10 }, "length"))
            + chk("flip", f.flip, t("Reverse direction"))
            + chk("align", f.align, t("Align to curve"))
            + `<p class="pm-help muted pm-ask">${esc(t("Pick a sketch, a helix or a 3D curve in the Features tree. Copies go along it from the point nearest the seed; Equal spacing spreads them over the whole curve, Align to curve turns each one with the curve."))}</p>`)
            + seedGroup + skip;
        } else if (f.src === "sketch") {
          const sk = sketches.find(x => x.id === f.sketch);
          const pts = sk ? freePoints(sk) : [];
          const u = { mm: 1 / UNITS[this.doc.units.length].f, label: this.doc.units.length };
          body = group(t("Selections"), box("psketch", t("Reference sketch"), sk ? featureLabel(sk.name) : t("None"))
            + `<label class="pm-field"><span>${esc(t("Reference point"))}</span><select data-k="refPt"><option value="">${esc(t("Centroid"))}</option>${pts.map(q => `<option value="${q.id}"${f.refPt === q.id ? " selected" : ""}>${esc(`(${trimNum(q.x / u.mm, 3)}, ${trimNum(q.y / u.mm, 3)})`)}</option>`).join("")}</select></label>`
            + `<p class="pm-count">${esc(t("{n} point|{n} points", { n: pts.length }))}</p>`
            + `<p class="pm-help muted pm-ask">${esc(t("Pick a sketch in the Features tree: a copy goes to each of its points (not the ends of lines and arcs), moved from the seed's reference point."))}</p>`)
            + seedGroup;
        } else {
          const u = { mm: 1 / UNITS[this.doc.units.length].f, label: this.doc.units.length };
          const rows = (f.table ?? []).map(r => `${trimNum(r.x.v / u.mm, 6)}, ${trimNum(r.y.v / u.mm, 6)}`).join("\n");
          const csyss = this.doc.features.slice(0, m.index).filter(x => x.type === "csys");
          body = group(t("Coordinate system"), `<label class="pm-field"><span>${esc(t("Axes"))}</span><select data-k="csys"><option value="">${esc(t("Part origin"))}</option>${csyss.map(c => `<option value="${c.id}"${f.csys === c.id ? " selected" : ""} translate="no">${esc(featureLabel(c.name))}</option>`).join("")}</select></label>`)
            + group(t("Points"), `<label class="pm-field pm-col"><span>${esc(t("X, Y offsets ({u}), one row per copy", { u: u.label }))}</span><textarea data-k="tableText" rows="5" spellcheck="false">${esc(rows)}</textarea></label>`
              + `<p class="pm-help muted">${esc(t("Each row moves a copy of the seed by X and Y along the coordinate system's axes."))}</p>`)
            + seedGroup;
        }
      } else {
        title = t("Circular pattern");
        body = group(t("Parameters"), box("dir", t("Axis"), this.lineLabel(f.axis)) + numField("angle", f.equal ? t("Total angle") : t("Angle between copies"), f.angle, "angle") + intField("count", t("Instances"), f.count)
          + chk("equal", f.equal, t("Equal spacing")) + chk("flip", f.flip, t("Reverse direction")))
          + group(t("Direction 2"), chk("cdir2", f.dir2, t("Direction 2"))
            + (f.dir2 ? chk("sym", f.sym, t("Symmetric"))
              + (f.sym ? "" : numField("angle2", t("Angle"), f.angle2 ?? f.angle, "angle") + intField("count2", t("Instances"), f.count2 ?? f.count) + chk("equal2", f.equal2 ?? f.equal, t("Equal spacing")))
              + `<p class="pm-help muted">${esc(t("Copies turned the other way about the same axis."))}</p>` : ""))
          + seedGroup + skip
          + `<p class="pm-help muted pm-ask">${esc(t("For the axis, click a round edge or face, a straight edge, or a reference axis in the tree."))}</p>`;
      }
    }
    if (f.type === "sketch3d") ({ title, body } = this.sk3Panel(f, group));
    if (f.type === "helix" || f.type === "sweep" || f.type === "loft" || f.type === "rib" || f.type === "split" || f.type === "curve" || f.type === "sweepsurf") ({ title, body } = this.p3Panel(f, sketches, group, numField, chk));
    if (f.type === "sweep" || f.type === "loft" || f.type === "hole") body += this.scopeGroup(f, m.focus);
    if (isBodyOp(f)) ({ title, body } = this.bodyPanel(f, m.focus, group, numField, chk));
    if (isSheet(f)) ({ title, body } = smPanel(f, { esc, group, numField, chk, sketches, label: featureLabel, sheet: this.last?.sheet, unit, f: UNITS[unit].f, focus: m.kind === "feature" ? m.focus : undefined }));
    if (isWeldFeature(f)) ({ title, body } = weldPanel(f, this.weldCtx(m.index), m.focus, group, numField, chk));
    if (f.type === "planesurf" || f.type === "extsurf" || f.type === "offsurf" || f.type === "knit" || f.type === "thicken" || f.type === "replaceface" || f.type === "revsurf" || f.type === "loftsurf" || f.type === "trimsurf" || f.type === "fillsurf" || f.type === "extendsurf" || f.type === "untrimsurf") ({ title, body } = this.surfPanel(f, sketches, group, numField, chk));
    if (f.type === "import") {
      const st = this.last?.statuses.find(x => x.id === f.id);
      title = t("Imported body");
      body = group(t("File"), `<p class="pm-count" translate="no">${esc(f.file)}</p>`)
        + group(t("Check and heal"), chk("heal", f.heal, t("Check and heal (sew gaps into solids)")) + (f.heal ? numField("tol", t("Tolerance"), f.tol ?? { v: 0.1 }, "length") : "")
          + ((st?.code === "warning" || st?.code === "note") && st.warning ? `<p class="pm-help" role="status" data-heal>${esc(statusText(st))}</p>` : "")
          + `<p class="pm-help muted">${esc(t("Healing sews faces whose edges are closer than the tolerance and closes the result into solids."))}</p>`);
    }
    if (f.type === "heal") {
      const st = this.last?.statuses.find(x => x.id === f.id);
      title = t("Check-Heal");
      body = group(t("Check and heal"), numField("tol", t("Tolerance"), f.tol, "length") + chk("unify", f.unify, t("Merge faces that lie on one surface"))
          + ((st?.code === "warning" || st?.code === "note") && st.warning ? `<p class="pm-help" role="status" data-heal>${esc(statusText(st))}</p>` : "")
          + `<p class="pm-help muted">${esc(t("Every body is checked: faces whose edges are closer than the tolerance are sewn, faulty faces fixed and closed shells made solid. The report compares before and after."))}</p>`);
    }
    if (f.type === "plane") {
      title = t("Plane");
      body = this.planePanel(f, m.focus, m.isNew, group, numField);
    }
    // CAD app habit: ✓ and ✕ at the top of the panel, then the message box, then the groups.
    // A rebuild re-renders the panel; keep what is being typed (and the caret) instead of the stored value.
    const typing = new Map<string, { value: string; focus: boolean; a: number | null; b: number | null }>();
    pm.querySelectorAll<HTMLInputElement>("input[data-num], input[data-int], input[type=text][data-k], input[data-hp]").forEach(inp => {
      const key = inp.dataset.num ? `n:${inp.dataset.num}` : inp.dataset.int ? `i:${inp.dataset.int}` : inp.dataset.hp ? `h:${inp.dataset.hp}` : `k:${inp.dataset.k}`;
      const focus = document.activeElement === inp;
      if (focus || inp.value !== inp.defaultValue) typing.set(key, { value: inp.value, focus, a: inp.selectionStart, b: inp.selectionEnd });
    });
    pm.innerHTML = `<div class="pm-head pm-top"><h3>${esc(title)}</h3><span class="pm-okc"><button class="pm-pin${this.pinned ? " on" : ""}" data-k="pin" aria-pressed="${this.pinned}" title="${esc(t("Keep visible: OK starts the same command again (Ctrl+Enter does it once)"))}" aria-label="${esc(t("Keep visible"))}">${icon("pushpin")}</button><button class="pm-ok" data-k="ok" title="${esc(t("OK (Enter)"))}" aria-label="${esc(t("OK (Enter)"))}">✓</button><button class="pm-cancel" data-k="cancel" title="${esc(t("Cancel (Esc)"))}" aria-label="${esc(t("Cancel (Esc)"))}">✕</button></span></div>`
      + err + `<p class="pm-help muted pm-step">${esc(m.draft.type === "sketch3d" ? t("Set the values; the view shows the result.") : $("#mc-status").textContent ?? "")}</p>`
      + name + this.previewField(m) + body;
    typing.forEach((st, key) => {
      const inp = pm.querySelector<HTMLInputElement>(key.startsWith("n:") ? `input[data-num="${key.slice(2)}"]` : key.startsWith("i:") ? `input[data-int="${key.slice(2)}"]` : key.startsWith("h:") ? `input[data-hp="${key.slice(2)}"]` : `input[type=text][data-k="${key.slice(2)}"]`);
      if (!inp) return;
      inp.value = st.value;
      if (st.focus) { inp.focus(); try { inp.setSelectionRange(st.a, st.b); } catch { /* not a text input */ } }
    });
    const upd = (fn: () => void, structural = false) => { fn(); if (structural) this.renderPanel(); this.drawDecor(); this.renderBar(); void this.rebuild(); };
    pm.querySelectorAll<HTMLInputElement>("input[data-num]").forEach(inp => {
      const apply = () => {
        const key = inp.dataset.num!, q = inp.dataset.q as "length" | "angle";
        let v: number;
        try { v = evaluate(inp.value, q, q === "angle" ? "deg" : unit, evalVars(this.doc, unit).values); }
        catch (err) { inp.setAttribute("aria-invalid", "true"); toast(t((err as ExprError).key ?? String(err), (err as ExprError).params), true); return; }
        // Helix start angle and taper may be 0 or negative.
        if (!(v > 0) && !(key === "start" || key === "span.start" || key === "taper" || key === "twist" || (f.type === "spattern" && (key === "angle" || (key === "margin" && v >= 0))) || ((key === "angle" || /^groups\.\d+\.angle$/.test(key)) && f.type === "member") || /^vpitch\.0\.h$/.test(key)) && !(key === "clearance" && (f.type === "indent" || f.type === "deform") && v === 0) && !(f.type === "flex" && (key === "angle" || key === "distance" || ((key === "trim1" || key === "trim2") && v >= 0)))) { inp.setAttribute("aria-invalid", "true"); toast(t("The value must be more than 0."), true); return; }
        inp.removeAttribute("aria-invalid");
        const n: Num = isPlain(inp.value) ? { v } : { v, expr: inp.value.trim() };
        // "thin.t" and "draft.angle" live one level down, "vpitch.0.h" two.
        const path = key.split("."), last = path.pop()!;
        const host = path.reduce<Record<string, unknown> | undefined>((o, p) => o?.[p] as Record<string, unknown> | undefined, f as unknown as Record<string, unknown>) as Record<string, Num | undefined> | undefined;
        const cur = host?.[last];
        if (cur && cur.v === n.v && cur.expr === n.expr) return;
        // A drill depth still at its automatic value follows the thread depth (and a typed diameter's thread).
        const tapLinked = f.type === "hole" && (key === "threadDepth" || key === "diameter") && tapDepthLinked(f);
        upd(() => {
          // Head sizes still at their automatic values (the size's ISO table, or the custom defaults) follow
          // a typed diameter: a Ø3.2 countersink kept the M6 head (Ø13.44) before.
          if (f.type === "hole" && key === "diameter" && cur && cur.v > 0) {
            const auto: HoleFeature = JSON.parse(JSON.stringify(f));
            if (f.size) applyHoleSize(auto);
            else {
              const d0 = cur.v;
              auto.cbDia = { v: Math.round(d0 * 17) / 10 }; auto.cbDepth = { v: d0 }; auto.csDia = { v: d0 * 2 }; auto.threadDepth = { v: d0 * 2 };
              auto.cdDia = { v: Math.round(d0 * 17) / 10 }; auto.cdDepth = { v: d0 }; auto.slotLen = { v: Math.round(d0 * 20) / 10 };
            }
            const k = n.v / cur.v;
            for (const h of ["cbDia", "cbDepth", "csDia", "threadDepth", "cdDia", "cdDepth", "slotLen"] as const) {
              const x = f[h], a = auto[h];
              if (x && a && !x.expr && Math.abs(x.v - a.v) < 1e-9) f[h] = { v: Math.round(x.v * k * 100) / 100 };
            }
          }
          (host as Record<string, Num>)[last] = n;
          if (f.type === "hole" && (key === "threadDepth" || key === "diameter")) keepTapDepth(f, tapLinked);
          // A typed size makes the hole custom (a CAD app's "Show custom sizing").
          if (f.type === "hole" && key !== "depth" && key !== "threadDepth" && key !== "headClear" && key !== "drillAngle" && key !== "upToOffset" && !/^(near|under|far)Cs\./.test(key) && !(f.kind === "captive" && /^(capHold|capThread|ringDia|ringT|cbDia|cbDepth|diameter)$/.test(key)) && f.size) { delete f.size; delete f.fit; }
          if (f.type === "thread" && key === "diameter") { delete f.size; delete f.pitch; }
          // Advanced Hole: a typed diameter or angle makes that element custom; the main hole's Ø is the feature's.
          if (f.type === "hole" && f.kind === "adv") { const e = /^(near|far)\.(\d+)\.(dia|angle)$/.exec(key); if (e) delete f[e[1] as "near" | "far"]?.[+e[2]]?.size; advSync(f); }
        }, f.type === "hole" || f.type === "thread");
      };
      inp.addEventListener("change", apply);
      inp.addEventListener("keydown", e => {
        if (e.key === "Enter") { e.preventDefault(); apply(); this.ok(); }
        else if (e.key === "Escape") { e.preventDefault(); void this.cancel(); }
      });
    });
    pm.querySelectorAll<HTMLInputElement | HTMLSelectElement>("[data-k]").forEach(el => {
      const k = el.dataset.k!;
      if (el instanceof HTMLButtonElement) return;
      el.addEventListener("change", () => {
        const val = el instanceof HTMLInputElement && el.type === "checkbox" ? el.checked : el.value;
        const g = f as unknown as Record<string, unknown>;
        if (k === "livePreview") { setPrefs({ livePreview: String(val) as Prefs["livePreview"] }); this.shownBase = ""; this.draftChanged(); return; }
        if (k === "name") { const s = String(val).trim(); if (s) f.name = s === featureLabel(f.name) ? f.name : s; this.renderPanel(); return; }
        if (k === "mode" && (f.type === "axis" || f.type === "point")) { upd(() => { (f as { mode: string }).mode = String(val); delete f.edge; delete f.face; if (f.type === "axis") delete f.planes; if (f.type === "point") delete f.at; }, true); return; }
        if (f.type === "flex" && /^o[xyz]$/.test(k)) {
          let v: number;
          try { v = evaluate(String(val), "length", unit, evalVars(this.doc, unit).values); }
          catch (err) { el.setAttribute("aria-invalid", "true"); toast(t((err as ExprError).key ?? String(err), (err as ExprError).params), true); return; }
          el.removeAttribute("aria-invalid");
          upd(() => { const o: V3 = [...(f.origin ?? [0, 0, 0])]; o["xyz".indexOf(k[1])] = v; f.origin = o; });
          return;
        }
        if (f.type === "deform" && k === "defkind") {
          upd(() => {
            const kd = String(val) as "point" | "curve" | "push" | "freeform";
            f.kind = kd;
            if (kd === "freeform") { f.grid ??= [5, 5]; if (f.g1 === undefined) f.g1 = true; }
            if (kd === "curve") { f.from ??= []; m.focus = f.from.length ? undefined : "dfrom"; }
            else m.focus = f.face ? (kd === "push" && !f.tool ? "dtool" : undefined) : "faces";
            if (kd !== "point") delete f.at;
          }, true);
          return;
        }
        if (f.type === "deform" && (k === "ffnu" || k === "ffnv")) {
          upd(() => {
            const [nu, nv] = gridOf(f.grid);
            const g: [number, number] = k === "ffnu" ? [Number(val), nv] : [nu, Number(val)];
            f.grid = gridOf(g);
            // Moves stay with their point when it is still inside the new grid.
            const keep = keepMoves(f.moves, f.grid[0], f.grid[1]);
            if (keep.length) f.moves = keep; else delete f.moves;
            if (this.ffSel && !ffInner(this.ffSel, f.grid[0], f.grid[1])) this.ffSel = null;
          }, true);
          return;
        }
        if (f.type === "deform" && k === "ffg1") { upd(() => { f.g1 = val === "1"; }); return; }
        if (f.type === "deform" && /^ff[nxyz]$/.test(k)) {
          const pick = this.ffPick(f);
          if (!pick) return;
          let v: number;
          try { v = evaluate(String(val), "length", unit, evalVars(this.doc, unit).values); }
          catch (err) { el.setAttribute("aria-invalid", "true"); toast(t((err as ExprError).key ?? String(err), (err as ExprError).params), true); return; }
          el.removeAttribute("aria-invalid");
          upd(() => { this.ffMoveTo(f, pick.i, pick.j, k, v); }, true);
          return;
        }
        if (f.type === "deform" && k === "dto") { upd(() => { const p = pathOf(String(val)); if (p) f.to = p; else delete f.to; }, true); return; }
        if (f.type === "deform" && k === "ddir") { upd(() => { if (val === "normal") delete f.dir; else f.dir = val as "x" | "y" | "z"; }); return; }
        if (f.type === "flex" && (k === "hard" || k === "kind" || k === "axis" || k === "tcentre")) {
          upd(() => {
            // Unticked, the triad starts where it is (the bodies' centre), so nothing jumps.
            if (k === "tcentre") { if (val) delete f.origin; else f.origin = [...(this.last?.frames[f.id]?.o ?? [0, 0, 0])].map(c => Math.round(c * 1e6) / 1e6) as V3; return; }
            if (k === "hard") { if (val) delete f.hard; else f.hard = false; return; }
            if (k === "kind") {
              f.kind = String(val) as FlexFeature["kind"];
              if (f.kind === "taper") f.factor ??= { v: 0.5 };
              if (f.kind === "stretch") f.distance ??= { v: 10 };
              return;
            }
            f.axis = String(val) as FlexFeature["axis"];
            if (f.toward === f.axis) delete f.toward;
          }, true);
          return;
        }
        if (k === "dkind" && f.type === "draft") { upd(() => { if (val === "parting") { f.kind = "parting"; f.parting ??= []; f.faces = []; } else { delete f.kind; delete f.parting; delete f.other; } m.focus = f.plane ? "faces" : "nplane"; }, true); return; }
        if (k === "endTan" && f.type === "sweep") { upd(() => { if (val === "path") f.endTangent = true; else delete f.endTangent; }, true); return; }
        if (k === "startTan" && f.type === "sweep") { upd(() => { if (val === "path") f.startTangent = true; else delete f.startTangent; }, true); return; }
        if (k === "ribDraft" && f.type === "rib") { upd(() => { if (val) f.draft = { v: Math.PI / 180 }; else { delete f.draft; delete f.draftOut; } }, true); return; }
        if ((k === "startC" || k === "endC") && f.type === "loft") { upd(() => { const key = k === "startC" ? "startNormal" : "endNormal"; if (val === "normal") f[key] = true; else delete f[key]; }, true); return; }
        if ((k === "startLen" || k === "endLen") && f.type === "loft") {
          const v = Number(String(val).replace(",", "."));
          if (!(v > 0 && v <= 10)) { toast(t("The tangent length must be between 0 and 10."), true); this.renderPanel(); return; }
          upd(() => { if (v === 1) delete f[k]; else f[k] = v; });
          return;
        }
        if (k === "mode" && f.type === "chamfer") { upd(() => { f.mode = val as NonNullable<ChamferFeature["mode"]>; if (f.mode === "two" || f.mode === "vertex") f.distance2 ??= { v: f.distance.v }; if (f.mode === "vertex") { f.distance3 ??= { v: f.distance.v }; f.vertices ??= []; } if (f.mode === "angle") f.angle ??= { v: Math.PI / 4 }; }, true); return; }
        if (f.type === "fillet" && k === "kind") {
          upd(() => {
            if (val === "face" || val === "full") {
              f.kind = val; f.faces1 ??= []; f.faces2 ??= []; f.edges = [];
              if (val === "full") f.center ??= []; else delete f.center;
              delete f.multi; delete f.variable; delete f.keepFit;
              m.focus = "fs1";
              delete f.profile; delete f.rho;
              if (val === "full") delete f.hold;
            } else { delete f.kind; delete f.faces1; delete f.faces2; delete f.center; delete f.hold; m.focus = undefined; }
          }, true);
          return;
        }
        if (f.type === "fillet" && k === "fprofile") { upd(() => { if (val === "conic" || val === "curvature") { f.profile = val; if (val === "conic") f.rho ??= 0.5; else delete f.rho; } else { delete f.profile; delete f.rho; } }, true); return; }
        if (f.type === "fillet" && k === "multi") { upd(() => { if (val) { f.multi = true; delete f.variable; delete f.profile; delete f.rho; f.edges.forEach(e => { delete e.r2; delete e.at; }); } else { delete f.multi; f.edges.forEach(e => delete e.r); } }, true); return; }
        if (f.type === "fillet" && k === "variable") { upd(() => { if (val) { f.variable = true; delete f.multi; delete f.profile; delete f.rho; } else { delete f.variable; f.edges.forEach(e => { delete e.r; delete e.r2; delete e.at; }); } }, true); return; }
        if (f.type === "hole" && k === "threadEnd") { upd(() => { if (val === "through") f.threadEnd = "through"; else { delete f.threadEnd; f.threadDepth ??= { v: Math.round((f.major ?? f.diameter.v) * 20) / 10 }; } }, true); return; }
        if (f.type === "thread" && k === "size") { upd(() => this.applyThreadSize(f, String(val) || undefined), true); return; }
        if (f.type === "hole" && (k === "optHead" || k === "optNear" || k === "optUnder" || k === "optFar")) {
          upd(() => {
            // Defaults: 1 mm of head clearance; countersinks 1 mm wider than what they open, at 90°.
            const sink = (d: number): HoleSink => ({ dia: { v: Math.round((d + 1) * 100) / 100 }, angle: { v: Math.PI / 2 } });
            const topDia = headKind(f) === "cbore" ? f.cbDia?.v ?? f.diameter.v : f.kind === "cdrill" ? f.cdDia?.v ?? f.diameter.v : f.diameter.v;
            if (k === "optHead") { if (val) f.headClear = { v: 1 }; else delete f.headClear; }
            if (k === "optNear") { if (val) f.nearCs = sink(topDia); else delete f.nearCs; }
            if (k === "optUnder") { if (val) f.underCs = sink(f.diameter.v); else delete f.underCs; }
            if (k === "optFar") { if (val) f.farCs = sink(f.diameter.v); else delete f.farCs; }
          }, true);
          return;
        }
        if (f.type === "hole" && k === "standard" && f.kind === "ptap") {
          upd(() => {
            // The size nearest the old one by major diameter, as for the straight threads.
            const list = TAPER_STANDARDS[val === "bspt" ? "bspt" : "npt"], d = taperSize(f.size)?.major ?? 13;
            f.size = list.reduce((b, h) => (Math.abs(h.major - d) < Math.abs(b.major - d) ? h : b)).size;
            applyHoleSize(f);
          }, true);
          return;
        }
        if (f.type === "hole" && k === "standard") {
          upd(() => {
            if (val === "iso") delete f.standard; else f.standard = val as Exclude<HoleStandard, "iso">;
            // The size nearest the old one by diameter, as a CAD app keeps a size when the standard changes.
            const list = HOLE_STANDARDS[val as HoleStandard] ?? HOLE_STANDARDS.iso, old = holeSize(f.size), d = old ? majorOf(old) : 6;
            f.size = list.reduce((b, h) => (Math.abs(majorOf(h) - d) < Math.abs(majorOf(b) - d) ? h : b)).size;
            applyHoleSize(f);
          }, true);
          return;
        }
        if (f.type === "hole" && f.kind === "captive" && (k === "capStyle" || k === "retract" || k === "capHead")) {
          upd(() => {
            const M = f.major ?? f.diameter.v;
            if (k === "capStyle") { if (val) f.capStyle = "ring"; else delete f.capStyle; }
            if (k === "retract") { if (val) f.retract = true; else delete f.retract; }
            if (k === "capHead") {
              if (!val) { delete f.cbDia; delete f.cbDepth; }
              else { const p = headPocket(f.size, undefined, "cbore"); f.cbDia = { v: p?.[0] ?? Math.round(M * 18) / 10 }; f.cbDepth = { v: p?.[1] ?? M }; }
            }
            f.capHold ??= { v: M }; f.capThread ??= { v: 2 * M };
            if (f.capStyle === "ring") { f.ringDia ??= { v: Math.round(M * 22) / 10 }; f.ringT ??= { v: 1 }; }
          }, true);
          return;
        }
        if (f.type === "hole" && k === "slotHead") {
          upd(() => {
            if (val) f.slotHead = val as HoleFeature["slotHead"]; else { delete f.slotHead; delete f.screw; delete f.headClear; delete f.underCs; }
            delete f.cbDia; delete f.cbDepth; delete f.csDia; delete f.csAngle;
            if (f.slotHead === "csink") { delete f.nearCs; delete f.underCs; }
            if (f.size) applyHoleSize(f);
            if (f.slotHead === "cbore") { f.cbDia ??= { v: Math.round(f.diameter.v * 17) / 10 }; f.cbDepth ??= { v: f.diameter.v }; }
            if (f.slotHead === "csink") { f.csDia ??= { v: f.diameter.v * 2 }; f.csAngle ??= { v: Math.PI / 2 }; }
          }, true);
          return;
        }
        if (f.type === "hole" && (k === "screw" || k === "tclass" || k === "threadMode")) {
          upd(() => {
            if (k === "screw") { if (val) f.screw = val as HoleFeature["screw"]; else delete f.screw; if (f.size) applyHoleSize(f); }
            if (k === "tclass") { if (val && val !== threadClasses(f.size)[0]) f.tclass = String(val); else delete f.tclass; }
            if (k === "threadMode") { if (val) f.threadMode = val as HoleFeature["threadMode"]; else delete f.threadMode; }
          }, true);
          return;
        }
        if (f.type === "hole" && (k === "kind" || k === "size" || k === "fit")) {
          const tapLinked = tapDepthLinked(f);
          upd(() => {
            if (k === "kind") {
              f.kind = val as HoleFeature["kind"];
              if (f.size && !(f.kind === "insert" ? insertSize(f.size) : f.kind === "ptap" ? taperSize(f.size) : holeSize(f.size))) delete f.size;
              if (f.kind === "insert") f.size ??= "M3";
              if (f.kind === "ptap") f.size ??= "1/4-18 NPT";
              else { delete f.taperDia; if (f.standard === "bspt") delete f.standard; }
              if (f.kind !== "tapped" && f.kind !== "ptap") delete f.threadMode;
              // Advanced Hole: starts as the size's counterbore over its clearance hole; its elements carry the sizes.
              if (f.kind === "adv") {
                f.near ??= advDefault(f.size && holeSize(f.size) ? f.size : "M6");
                for (const x of ["size", "fit", "standard", "cbDia", "cbDepth", "csDia", "csAngle", "cdDia", "cdDepth", "cdAngle", "threadDepth", "threadEnd", "major", "pitch", "screw", "tclass", "nearCs", "underCs", "farCs", "headClear", "slotHead"] as const) delete f[x];
                advSync(f);
              } else { delete f.near; delete f.far; }
              // Captive screw: through the cover, M4 unless a size is kept; leaving it drops its own values.
              if (f.kind === "captive") {
                if (!f.size || !holeSize(f.size)) f.size = "M4";
                for (const x of ["cbDia", "cbDepth", "csDia", "csAngle", "cdDia", "cdDepth", "cdAngle", "threadDepth", "threadEnd", "screw", "tclass", "nearCs", "underCs", "farCs", "headClear", "slotHead"] as const) delete f[x];
                if (f.end === "blind" || f.end === "vertex" || f.end === "offset") f.end = "through";
              } else for (const x of ["capStyle", "retract", "capHold", "capThread", "ringDia", "ringT"] as const) delete f[x];
            }
            if (k === "size") { if (val) f.size = String(val); else delete f.size; }
            if (k === "fit") f.fit = val as HoleFeature["fit"];
            if (f.size) applyHoleSize(f);
            else {
              if (headKind(f) === "cbore") { f.cbDia ??= { v: Math.round(f.diameter.v * 17) / 10 }; f.cbDepth ??= { v: f.diameter.v }; }
              if (headKind(f) === "csink") { f.csDia ??= { v: f.diameter.v * 2 }; f.csAngle ??= { v: Math.PI / 2 }; }
              if (f.kind === "tapped") f.threadDepth ??= { v: f.diameter.v * 2 };
              if (f.kind === "ptap") { f.taperDia ??= { v: Math.round(f.diameter.v * 11) / 10 }; f.threadDepth ??= { v: f.diameter.v }; }
              if (f.kind === "cdrill") { f.cdDia ??= { v: Math.round(f.diameter.v * 17) / 10 }; f.cdDepth ??= { v: f.diameter.v }; f.cdAngle ??= { v: (118 * Math.PI) / 180 }; }
            }
            if (f.kind === "slot") { f.slotLen ??= { v: Math.round(f.diameter.v * 20) / 10 }; f.slotAngle ??= { v: 0 }; } else { delete f.slotLen; delete f.slotAngle; delete f.slotHead; }
            if (f.kind === "clear" && !f.size) { f.size = "M6"; applyHoleSize(f); }
            keepTapDepth(f, tapLinked);
          }, true);
          return;
        }
        if (k === "copyKind" && isCopy(f)) {
          upd(() => { if (val === "features") delete f.copy; else f.copy = val as "faces" | "bodies"; delete f.faces; delete f.bodies; delete (f as MirrorFeature).merge; f.features = []; m.focus = "seeds"; }, true);
          return;
        }
        if (k === "geometry" && isCopy(f)) { upd(() => { if (val) delete f.vary; else f.vary = true; }, true); return; }
        if (k === "merge" && f.type === "mirror") { upd(() => { if (val) f.merge = true; else delete f.merge; }, true); return; }
        if (f.type === "spattern" && (k === "equal" || k === "align" || k === "flip")) { upd(() => { if (val) f[k] = true; else delete f[k]; }, true); return; }
        if (f.type === "spattern" && k === "layout") { upd(() => { f.layout = val === "stagger" ? "stagger" : "square"; }, true); return; }
        if (f.type === "spattern" && (k === "refPt" || k === "csys")) { upd(() => { if (val) f[k] = String(val); else delete f[k]; }, true); return; }
        if (f.type === "spattern" && k === "tableText") {
          const u = { mm: 1 / UNITS[this.doc.units.length].f, label: this.doc.units.length };
          const rows = String(val).split(/\n/).map(l => l.trim()).filter(Boolean).map(l => l.split(/[\s,;]+/).map(x => parseFloat(x)));
          if (rows.some(r => r.length < 2 || !r.slice(0, 2).every(Number.isFinite))) { el.setAttribute("aria-invalid", "true"); toast(t("Write one row per copy: X and Y, like 20, 0."), true); return; }
          el.removeAttribute("aria-invalid");
          upd(() => { f.table = rows.map(r => ({ x: { v: r[0] * u.mm }, y: { v: r[1] * u.mm } })); }, true);
          return;
        }
        if (k === "skip" && (f.type === "lpattern" || f.type === "cpattern" || f.type === "spattern")) {
          const list = String(val).split(/[;\s]+/).map(x => x.trim()).filter(Boolean);
          const ok = list.every(x => (f.type === "spattern" && f.src === "fill" ? /^-?\d+,-?\d+$/ : f.type === "lpattern" && f.dir2 ? /^\d+,\d+$/ : f.type === "cpattern" && f.dir2 ? /^-?\d+$/ : /^\d+$/).test(x));
          if (!ok) { el.setAttribute("aria-invalid", "true"); toast(t("Write instance numbers like 2; 3 (or 1,1; 2,0 with two directions)."), true); return; }
          el.removeAttribute("aria-invalid");
          upd(() => { if (list.length) f.skip = list; else delete f.skip; });
          return;
        }
        if ((k === "total" || k === "total2") && f.type === "lpattern") {
          const two = k === "total2";
          upd(() => {
            if (val === "1") f[k] = true; else delete f[k];
            if (val !== "ref") { if (two) { delete f.upTo2; delete f.upToOffset2; } else { delete f.upTo; delete f.upToOffset; } if (m.focus === (two ? "pref2" : "pref")) m.focus = undefined; }
            else m.focus = two ? "pref2" : "pref";
          }, true);
          return;
        }
        if (k === "cdir2" && f.type === "cpattern") {
          upd(() => { if (val) { f.dir2 = true; f.sym = true; } else { delete f.dir2; delete f.sym; delete f.count2; delete f.angle2; delete f.equal2; if (f.skip) { f.skip = f.skip.filter(x => !x.startsWith("-")); if (!f.skip.length) delete f.skip; } } }, true);
          return;
        }
        if (k === "sym" && f.type === "cpattern") { upd(() => { if (val) { f.sym = true; delete f.count2; delete f.angle2; delete f.equal2; } else { delete f.sym; f.count2 = f.count; f.angle2 = { ...f.angle }; f.equal2 = f.equal; } }, true); return; }
        if (k === "equal2" && f.type === "cpattern") { upd(() => { f.equal2 = !!val; }, true); return; }
        if (k === "useDir2" && f.type === "lpattern") {
          upd(() => { if (val) { m.focus = "dir2"; f.spacing2 ??= { v: f.spacing.v }; f.count2 ??= 2; } else { delete f.dir2; delete f.spacing2; delete f.count2; delete f.flip2; if (m.focus === "dir2") m.focus = "dir"; } }, true);
          return;
        }
        if (f.type === "extrude" && (k === "draft2On" || k === "draft2Out")) {
          upd(() => {
            if (k === "draft2On") { if (val) f.draft2 = { angle: { v: (5 * Math.PI) / 180 } }; else f.draft2 = { angle: { v: 0 } }; }
            if (k === "draft2Out" && f.draft2) { if (val) f.draft2.outward = true; else delete f.draft2.outward; }
          }, true);
          return;
        }
        if (f.type === "extrude" && (k === "thinOn" || k === "thinMode" || k === "draftOn" || k === "draftOut")) {
          upd(() => {
            if (k === "thinOn") { if (val) f.thin = { t: { v: 2 }, mode: "inside" }; else delete f.thin; }
            if (k === "thinMode" && f.thin) f.thin.mode = val as "inside" | "outside" | "mid";
            if (k === "draftOn") { if (val) f.draft = { angle: { v: (5 * Math.PI) / 180 } }; else delete f.draft; }
            // Turning the draft on with Direction 2 on drafts each direction on its own (FR-FT-014).
            if (k === "draftOn" && val && hasDir2(f)) f.draft2 ??= { angle: { v: 0 } };
            if (k === "draftOut" && f.draft) { if (val) f.draft.outward = true; else delete f.draft.outward; }
          }, true);
          return;
        }
        if (f.type === "revolve" && (k === "thinOn" || k === "thinMode" || k === "dir2" || k === "rvEnd")) {
          upd(() => {
            if (k === "thinOn") { if (val) f.thin = { t: { v: 2 }, mode: "inside" }; else delete f.thin; }
            if (k === "thinMode" && f.thin) f.thin.mode = val as "inside" | "outside" | "mid";
            if (k === "dir2") { if (val) f.angle2 = { v: Math.PI / 4 }; else delete f.angle2; }
            if (k === "rvEnd") {
              if (val === "mid") f.mid = true; else delete f.mid;
              if (val === "upto") f.end = "upto"; else { delete f.end; delete f.upTo; }
              if (val !== "blind") delete f.angle2;
            }
          }, true);
          return;
        }
        if (k === "start" && f.type === "extrude") {
          upd(() => {
            if (val === "sketch") delete f.start; else f.start = val as "offset" | "surface" | "vertex";
            if (val === "offset") f.startOffset ??= { v: 10 }; else { delete f.startOffset; delete f.startReverse; }
            if (val !== "surface") delete f.startRef;
            if (val !== "vertex") delete f.startVertex;
            if (val === "surface" || val === "vertex") m.focus = "start";
          }, true);
          return;
        }
        if (f.type === "helix" && (k === "taperOn" || k === "mode" || k === "hsketch" || k === "vpitchOn")) {
          upd(() => {
            if (k === "vpitchOn") {
              if (!val) delete f.vpitch;
              else {
                // Start from the plain helix: its pitch at the bottom and top, the circle's diameter.
                const sk = sketches.find(s => s.id === f.sketch), c = sk?.ents.find(e => e.t === "circle") as { r: number } | undefined;
                const P = f.mode === "heightRev" ? f.height.v / f.revs.v : f.pitch.v, H = f.mode === "pitchRev" ? f.pitch.v * f.revs.v : f.height.v, d = 2 * (c?.r ?? 10);
                f.vpitch = [{ h: { v: 0 }, p: { v: P }, d: { v: d } }, { h: { v: H }, p: { v: P }, d: { v: d } }];
              }
            }
            if (k === "taperOn") { if (val) f.taper = { v: (5 * Math.PI) / 180 }; else delete f.taper; }
            if (k === "mode") f.mode = val as HelixFeature["mode"];
            if (k === "hsketch") f.sketch = String(val);
          }, true);
          return;
        }
        if (f.type === "sweep" && (k === "profileKind" || k === "swProfile" || k === "swPath" || k === "orient" || k === "swGuide" || k === "twistOn")) {
          upd(() => {
            if (k === "swGuide") { const p = pathOf(String(val)); if (p) { f.guide = p; delete f.twist; delete f.orient; } else delete f.guide; }
            if (k === "twistOn") { if (val) f.twist = { v: Math.PI / 2 }; else delete f.twist; }
            if (k === "orient" && val === "normal") delete f.twist;
            if (k === "profileKind") { if (val === "circular") { f.circular ??= { v: 2 }; delete f.profile; } else { delete f.circular; f.profile = sketches.find(s => sketchProfileOk(s))?.id; if (!f.profile) delete f.profile; } }
            if (k === "swProfile") { if (val) f.profile = String(val); else delete f.profile; }
            if (k === "swPath") { const p = pathOf(String(val)); if (p) f.path = p; else delete f.path; }
            if (k === "orient") { if (val === "normal") f.orient = "normal"; else delete f.orient; }
          }, true);
          return;
        }
        if (f.type === "sweepsurf" && (k === "swProfile" || k === "swPath" || k === "orient")) {
          upd(() => {
            if (k === "swProfile") f.profile = String(val);
            if (k === "swPath") { const p = pathOf(String(val)); if (p) f.path = p; else delete f.path; }
            if (k === "orient") { if (val === "normal") f.orient = "normal"; else delete f.orient; }
          }, true);
          return;
        }
        if (f.type === "revsurf" && k === "rsaxis") { upd(() => setAxisValue(f, String(val)), true); return; }
        if (f.type === "revsurf" && k === "sketch") {
          const sk = this.store!.feature(String(val)) as SketchFeature;
          upd(() => { f.sketch = String(val); this.autoAxis(f, sk, m.index); }, true);
          return;
        }
        if (f.type === "untrimsurf" && k === "untrimMode") { upd(() => { if (val === "holes") f.mode = "holes"; else delete f.mode; }, true); return; }
        if (f.type === "trimsurf" && k === "toolKind") { upd(() => { if (val === "surface") f.toolKind = "surface"; else delete f.toolKind; delete f.tool; m.focus = "ttool"; }, true); return; }
        if (f.type === "loftsurf" && /^lp\d+$/.test(k)) {
          upd(() => { const i = +k.slice(2); if (val) f.profiles[i] = String(val); else f.profiles.splice(i, 1); f.profiles = f.profiles.filter(Boolean); }, true);
          return;
        }
        if (f.type === "loft" && k === "lcPath") { upd(() => { const p = pathOf(String(val)); if (p) { f.centerline = p; delete f.ruled; delete f.close; delete f.guides; } else delete f.centerline; }, true); return; }
        if (f.type === "loft" && /^lg\d+$/.test(k)) {
          upd(() => {
            const i = +k.slice(2), gs = [...(f.guides ?? [])], p = pathOf(String(val));
            if (p) gs[i] = p; else gs.splice(i, 1);
            if (gs.length) { f.guides = gs.filter(Boolean); delete f.ruled; delete f.close; delete f.startNormal; delete f.endNormal; } else delete f.guides;
          }, true);
          return;
        }
        if (f.type === "loft" && /^lp\d+$/.test(k)) {
          upd(() => {
            const i = +k.slice(2);
            if (val) { f.profiles[i] = String(val); if (f.connectors) f.connectors[i] = ""; } else { f.profiles.splice(i, 1); f.connectors?.splice(i, 1); }
            f.profiles = f.profiles.filter(Boolean);
            if (f.connectors && !f.connectors.some(Boolean)) delete f.connectors;
          }, true);
          return;
        }
        if (f.type === "loft" && /^lc\d+$/.test(k)) {
          upd(() => {
            const cs = f.profiles.map((_, i) => f.connectors?.[i] ?? "");
            cs[+k.slice(2)] = String(val);
            if (cs.some(Boolean)) f.connectors = cs; else delete f.connectors;
          }, true);
          return;
        }
        if (k === "dfmode" && f.type === "delface") { upd(() => { if (val === "delete") f.mode = "delete"; else delete f.mode; }, true); return; }
        if (k === "mvmode" && f.type === "moveface") {
          upd(() => {
            if (val === "offset") delete f.mode; else f.mode = val as "translate" | "rotate";
            if (val === "translate") { f.dx ??= { v: 0 }; f.dy ??= { v: 0 }; f.dz ??= { v: f.distance.v } }
            if (val === "rotate") { f.angle ??= { v: Math.PI / 18 }; m.focus = f.axis ? "faces" : "axis"; } else m.focus = "faces";
          }, true);
          return;
        }
        if (isWeldFeature(f)) { const fn = weldChange(f, k, val, this.weldCtx(m.index)); if (fn) { upd(fn, true); return; } }
        if (k === "merge") { upd(() => { if (val) delete (f as ExtrudeFeature).merge; else (f as ExtrudeFeature).merge = false; }); return; }
        if (k === "scopeAll" && isScoped(f)) {
          upd(() => { if (val) { delete f.scope; if (m.focus === "scope") m.focus = undefined; } else { f.scope = []; m.focus = "scope"; } }, true);
          return;
        }
        if (k === "dir2") {
          upd(() => {
            const x = f as ExtrudeFeature;
            if (val) { x.depth2 = { v: x.depth.v }; if (x.end !== "blind") x.end2 = "blind"; x.draft2 = { angle: { v: 0 } }; }
            else { delete x.depth2; clearDir2(x); }
          }, true);
          return;
        }
        if (k === "end2" && f.type === "extrude") {
          upd(() => {
            const e2 = String(val) as Dir2End;
            if (e2 === "blind" && f.end === "blind") delete f.end2; else f.end2 = e2;
            if (e2 !== "upto" && e2 !== "offset") delete f.upTo2;
            if (e2 !== "vertex") delete f.upToVertex2;
            if (e2 !== "body") delete f.upToBody2;
            if (e2 === "offset") f.upToOffset2 ??= { v: 5 }; else { delete f.upToOffset2; delete f.reverseOffset2; }
            if (e2 !== "blind") delete f.draft;
            if (e2 === "upto" || e2 === "offset" || e2 === "vertex") m.focus = "upto2";
            if (e2 === "body") m.focus = "upbody2";
          }, true);
          return;
        }
        if (k === "sketch" && f.type === "revolve") {
          const sk = this.store!.feature(String(val)) as SketchFeature;
          upd(() => { f.sketch = String(val); this.autoAxis(f, sk, m.index); }, true);
          return;
        }
        if (k === "axis" && f.type === "revolve") { upd(() => setAxisValue(f, String(val)), true); return; }
        if (k === "threadChamfer" && f.type === "thread") {
          // About the thread depth, as on standard screws: 0.65 of the pitch, rounded up to 0.05 mm.
          upd(() => { if (val) f.chamfer = { v: f.pitch ? Math.ceil(f.pitch * 0.65 * 20 - 1e-9) / 20 : 0.5 }; else delete f.chamfer; }, true);
          return;
        }
        upd(() => {
          if (typeof val === "boolean" && !val) delete g[k]; else g[k] = val;
          if (k === "op" && val !== "cut") delete g.outside;
          if (k === "end" && val !== "upto" && val !== "offset") delete g.upTo;
          if (k === "end" && val !== "vertex") delete g.upToVertex;
          if (k === "end" && (val === "upto" || val === "offset" || val === "vertex")) m.focus = f.type === "hole" ? "hupto" : "upto";
          if (k === "end" && val !== "body") delete g.upToBody;
          if (k === "end" && val === "body") m.focus = "upbody";
          if (k === "end" && val === "offset") g.upToOffset ??= { v: 5 };
          if (k === "end" && val !== "offset") { delete g.upToOffset; delete g.reverseOffset; }
          if (k === "end" && val !== "blind" && val !== "mid") delete g.draft;
          // Direction 2 stays on when Direction 1 leaves blind: it keeps its own (blind) end condition.
          if (k === "end" && f.type === "extrude" && f.depth2 && f.depth2.v > 0 && val !== "blind") f.end2 ??= "blind";
          if (k === "end" && f.type === "extrude" && (val === "mid" || val === "through2")) { delete f.depth2; clearDir2(f); }
          if (k === "op" && val !== "cut" && g.end === "through2") g.end = "through";
          // A tapped hole turned blind drills past its thread (it kept the through hole's depth before).
          if (f.type === "hole" && (k === "end" || k === "threadEnd")) keepTapDepth(f, false);
        }, k === "end" || k === "op" || k === "sketch" || k === "modelled" || k === "axes" || (k === "cut" && f.type === "indent"));
      });
    });
    if (isSheet(f)) bindSmPanel(pm, f, upd, kind => void this.exportFlatDxf(kind), msg => toast(msg, true), UNITS[units.current].f, this.last?.sheet?.T ?? 1);
    pm.querySelectorAll<HTMLInputElement>("input[data-rho]").forEach(inp => {
      const msg = pm.querySelector<HTMLElement>("[data-v=rhobad]");
      const apply = () => {
        if (f.type !== "fillet") return;
        const v = Number(inp.value.trim().replace(",", "."));
        if (!(v >= 0.05 && v <= 0.95)) {
          inp.setAttribute("aria-invalid", "true");
          if (msg) { msg.textContent = t("Rho must be between 0.05 and 0.95."); msg.hidden = false; }
          return;
        }
        inp.removeAttribute("aria-invalid");
        if (msg) { msg.textContent = ""; msg.hidden = true; }
        if (f.rho === v) return;
        f.rho = v;
        this.drawDecor(); void this.rebuild();
      };
      inp.addEventListener("change", apply);
      inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); apply(); } });
    });
    pm.querySelectorAll<HTMLInputElement>("input[data-er2]").forEach(inp => {
      const apply = () => {
        if (f.type !== "fillet") return;
        let v: number;
        try { v = evaluate(inp.value, "length", unit, evalVars(this.doc, unit).values); }
        catch (err) { inp.setAttribute("aria-invalid", "true"); toast(t((err as ExprError).key ?? String(err), (err as ExprError).params), true); return; }
        if (!(v > 0)) { inp.setAttribute("aria-invalid", "true"); toast(t("The value must be more than 0."), true); return; }
        inp.removeAttribute("aria-invalid");
        const e = f.edges[+inp.dataset.er2!];
        if (!e || e.r2 === v) return;
        e.r2 = v;
        this.drawDecor(); void this.rebuild();
      };
      inp.addEventListener("change", apply);
      inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); apply(); } });
    });
    pm.querySelectorAll<HTMLInputElement>("input[data-er]").forEach(inp => {
      const apply = () => {
        if (f.type !== "fillet") return;
        let v: number;
        try { v = evaluate(inp.value, "length", unit, evalVars(this.doc, unit).values); }
        catch (err) { inp.setAttribute("aria-invalid", "true"); toast(t((err as ExprError).key ?? String(err), (err as ExprError).params), true); return; }
        if (!(v > 0)) { inp.setAttribute("aria-invalid", "true"); toast(t("The value must be more than 0."), true); return; }
        inp.removeAttribute("aria-invalid");
        const e = f.edges[+inp.dataset.er!];
        if (!e || e.r === v) return;
        e.r = v;
        this.drawDecor(); void this.rebuild();
      };
      inp.addEventListener("change", apply);
      inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); apply(); } });
    });
    // Radii between the ends of a variable radius edge: position %, radius, add and remove.
    const vpoint = (key: string) => { const [i, k] = key.split(":").map(Number); return f.type === "fillet" ? { e: f.edges[i], i, k } : null; };
    pm.querySelectorAll<HTMLInputElement>("input[data-vt], input[data-vr]").forEach(inp => {
      const apply = () => {
        const at = vpoint(inp.dataset.vt ?? inp.dataset.vr!);
        const m = at?.e?.mid?.[at.k];
        if (!at || !m) return;
        let v: number;
        try { v = inp.dataset.vt != null ? evaluate(inp.value, "number", unit, evalVars(this.doc, unit).values) / 100 : evaluate(inp.value, "length", unit, evalVars(this.doc, unit).values); }
        catch (err) { inp.setAttribute("aria-invalid", "true"); toast(t((err as ExprError).key ?? String(err), (err as ExprError).params), true); return; }
        if (inp.dataset.vt != null ? !(v > 0 && v < 1) : !(v > 0)) { inp.setAttribute("aria-invalid", "true"); toast(t(inp.dataset.vt != null ? "The position must be between 0 and 100 %." : "The value must be more than 0."), true); return; }
        inp.removeAttribute("aria-invalid");
        if (inp.dataset.vt != null) { if (m.t === v) return; m.t = v; at.e.mid!.sort((a, b) => a.t - b.t); this.renderPanel(); }
        else { if (m.r === v) return; m.r = v; }
        this.drawDecor(); void this.rebuild();
      };
      inp.addEventListener("change", apply);
      inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); apply(); } });
    });
    pm.querySelectorAll<HTMLElement>("[data-vadd]").forEach(b => b.addEventListener("click", () => {
      if (f.type !== "fillet") return;
      const e = f.edges[+b.dataset.vadd!];
      if (!e) return;
      // The middle of the widest gap between the ends and the points there are; radius = straight between its neighbours.
      const r0 = e.r ?? f.radius.v, r1 = e.r2 ?? r0;
      const stops = [{ t: 0, r: r0 }, ...(e.mid ?? []), { t: 1, r: r1 }];
      let g = 0;
      for (let k = 1; k < stops.length; k++) if (stops[k].t - stops[k - 1].t > stops[g + 1].t - stops[g].t) g = k - 1;
      const a = stops[g], c = stops[g + 1];
      (e.mid ??= []).push({ t: (a.t + c.t) / 2, r: (a.r + c.r) / 2 });
      e.mid.sort((x, y) => x.t - y.t);
      const k = e.mid.findIndex(x => x.t === (a.t + c.t) / 2);
      this.renderPanel(); this.drawDecor(); void this.rebuild();
      const inp = $("#mc-pm").querySelector<HTMLInputElement>(`input[data-vr="${b.dataset.vadd}:${k}"]`); inp?.focus(); inp?.select();
    }));
    pm.querySelectorAll<HTMLElement>("[data-vrm]").forEach(b => b.addEventListener("click", () => {
      const at = vpoint(b.dataset.vrm!);
      if (!at?.e?.mid) return;
      at.e.mid.splice(at.k, 1);
      if (!at.e.mid.length) delete at.e.mid;
      this.renderPanel(); this.drawDecor(); void this.rebuild();
    }));
    pm.querySelector("[data-k=clearParting]")?.addEventListener("click", () => { if (f.type === "draft") { f.parting = []; this.draftChanged(); } });
    pm.querySelector("[data-k=sbfocus]")?.addEventListener("click", () => { if (m.kind === "feature") { m.focus = m.focus === "sbv" ? undefined : "sbv"; this.renderPanel(); this.drawDecor(); } });
    pm.querySelectorAll<HTMLElement>("[data-rmsb]").forEach(b => b.addEventListener("click", () => {
      if (f.type !== "fillet" || !f.setbacks) return;
      f.setbacks.splice(+b.dataset.rmsb!, 1);
      if (!f.setbacks.length) delete f.setbacks;
      this.drawDecor(); this.renderPanel(); void this.rebuild();
    }));
    pm.querySelectorAll<HTMLInputElement>("input[data-sb]").forEach(inp => {
      const apply = () => {
        if (f.type !== "fillet" || !f.setbacks) return;
        let v: number;
        try { v = evaluate(inp.value, "length", unit, evalVars(this.doc, unit).values); }
        catch (err) { inp.setAttribute("aria-invalid", "true"); toast(t((err as ExprError).key ?? String(err), (err as ExprError).params), true); return; }
        if (!(v > 0)) { inp.setAttribute("aria-invalid", "true"); toast(t("The value must be more than 0."), true); return; }
        inp.removeAttribute("aria-invalid");
        const s = f.setbacks[+inp.dataset.sb!];
        if (!s || s.d === v) return;
        s.d = v;
        void this.rebuild();
      };
      inp.addEventListener("change", apply);
      inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); apply(); } });
    });
    pm.querySelectorAll<HTMLElement>("[data-rmv]").forEach(b => b.addEventListener("click", () => {
      if (f.type !== "chamfer" || !f.vertices) return;
      f.vertices.splice(+b.dataset.rmv!, 1);
      this.drawDecor(); this.renderPanel(); void this.rebuild();
    }));
    pm.querySelectorAll<HTMLElement>("[data-rmt]").forEach(b => b.addEventListener("click", () => {
      if (f.type !== "shell" || !f.multi) return;
      f.multi.splice(+b.dataset.rmt!, 1);
      if (!f.multi.length) delete f.multi;
      this.draftChanged();
    }));
    pm.querySelectorAll<HTMLInputElement>("input[data-mt]").forEach(inp => {
      const apply = () => {
        if (f.type !== "shell" || !f.multi) return;
        let v: number;
        try { v = evaluate(inp.value, "length", unit, evalVars(this.doc, unit).values); }
        catch (err) { inp.setAttribute("aria-invalid", "true"); toast(t((err as ExprError).key ?? String(err), (err as ExprError).params), true); return; }
        if (!(v > 0)) { inp.setAttribute("aria-invalid", "true"); toast(t("The value must be more than 0."), true); return; }
        inp.removeAttribute("aria-invalid");
        const e = f.multi[+inp.dataset.mt!];
        if (!e || e.t === v) return;
        e.t = v; this.multiT = v;
        void this.rebuild();
      };
      inp.addEventListener("change", apply);
      inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); apply(); } });
    });
    pm.querySelectorAll<HTMLElement>("[data-rm]").forEach(b => b.addEventListener("click", () => {
      if (f.type !== "fillet" && f.type !== "chamfer") return;
      f.edges.splice(+b.dataset.rm!, 1);
      this.drawDecor(); this.renderPanel(); void this.rebuild();
    }));
    if (isWeldFeature(f)) bindWeldPanel(pm, f, this.weldCtx(m.index));
    pm.querySelector<HTMLInputElement>("[data-ui=tangent]")?.addEventListener("change", e => { this.tangentProp = (e.target as HTMLInputElement).checked; });
    pm.querySelector("[data-k=clearContours]")?.addEventListener("click", () => { if (hasContours(f)) { delete f.contours; this.draftChanged(); } });
    pm.querySelector("[data-k=clear]")?.addEventListener("click", () => { if (f.type === "fillet" || f.type === "chamfer") { f.edges = []; this.drawDecor(); this.renderPanel(); void this.rebuild(); } });
    if (f.type === "plane") this.bindPlanePanel(pm, f);
    pm.querySelector("[data-k=focus-axis]")?.addEventListener("click", () => { if (m.kind === "feature") { m.focus = "axis"; this.renderPanel(); this.drawDecor(); } });
    pm.querySelectorAll<HTMLElement>("[data-focus]").forEach(b => b.addEventListener("click", () => { if (m.kind === "feature") { m.focus = b.dataset.focus as Focus; this.renderPanel(); this.drawDecor(); } }));
    // Hole favourites (FR-FT-056): a saved definition (type, size, diameters, end) applied in one go; kept in this browser.
    if (f.type === "hole") {
      const tabs = pm.querySelector<HTMLElement>(".pm-htabs");
      if (tabs) bindTabs(tabs, k => {
        this.holeTab = k === "pos" ? "pos" : "type";
        pm.querySelectorAll<HTMLElement>("[data-hpane]").forEach(p => { p.hidden = p.dataset.hpane !== this.holeTab; });
      });
      pm.querySelectorAll<HTMLButtonElement>("[data-hkind]").forEach(b => b.addEventListener("click", () => {
        const s = pm.querySelector<HTMLSelectElement>("select[data-k=kind]");
        if (!s || s.value === b.dataset.hkind) return;
        s.value = b.dataset.hkind!;
        s.dispatchEvent(new Event("change", { bubbles: true }));
      }));
      pm.querySelector<HTMLDetailsElement>("[data-ui=favs]")?.addEventListener("toggle", e => { try { localStorage.setItem("mc:holeFavOpen", (e.target as HTMLDetailsElement).open ? "1" : "0"); } catch { /* private window */ } });
      const favSel = pm.querySelector<HTMLSelectElement>("[data-ui=fav]");
      favSel?.addEventListener("change", () => {
        const fav = loadFavs()[+favSel.value];
        if (!fav || favSel.value === "") return;
        Object.assign(f, structuredClone(fav.def));
        for (const k of HOLE_DEF_KEYS) if (!(k in fav.def)) delete (f as unknown as Record<string, unknown>)[k];
        this.draftChanged();
      });
      pm.querySelector("[data-ui=favSave]")?.addEventListener("click", () => {
        const name = pm.querySelector<HTMLInputElement>("[data-ui=favName]")?.value ?? "";
        if (!name.trim()) { toast(t("Type a name for the favourite."), true); return; }
        const def: Record<string, unknown> = {};
        for (const k of HOLE_DEF_KEYS) if ((f as unknown as Record<string, unknown>)[k] !== undefined) def[k] = structuredClone((f as unknown as Record<string, unknown>)[k]);
        saveFavs([...loadFavs().filter(x => x.name !== name.trim()), { name: name.trim(), def: def as Partial<HoleFeature> }]);
        toast(t("Saved favourite {name}", { name: name.trim() }));
        this.renderPanel();
      });
      pm.querySelector("[data-ui=favDel]")?.addEventListener("click", () => {
        const i = favSel?.value ?? "";
        if (i === "") { toast(t("Choose the favourite to delete first.")); return; }
        saveFavs(loadFavs().filter((_x, k) => String(k) !== i));
        this.renderPanel();
      });
      // Advanced Hole elements: type and size selects, move, remove, add (one undo step each through the draft).
      const elemAt = (key: string) => { const [side, i] = key.split(":"); const list = side === "far" ? (f.far ??= []) : (f.near ??= []); return { side, i: +i, list }; };
      const advDone = () => { if (f.far && !f.far.length) delete f.far; advSync(f); this.draftChanged(); };
      pm.querySelectorAll<HTMLSelectElement>("select[data-ae]").forEach(el => el.addEventListener("change", () => {
        const { i, list } = elemAt(el.dataset.ae!), what = el.dataset.ae!.split(":")[2], e = list[i];
        if (!e) return;
        const keep = e.t !== "csink" && e.depth ? e.depth.v : undefined;
        const main = list === f.near && i === list.length - 1;
        if (what === "t") list[i] = elemFor(el.value as HoleElem["t"], e.size, el.value === "tapped" ? undefined : keep);
        else list[i] = elemFor(e.t, el.value || undefined, e.t === "tapped" ? undefined : keep);
        if (!el.value && what === "size") { list[i] = { ...e }; delete list[i].size; }
        // The main hole of a hole that is not blind runs to the end condition: no depth of its own unless tapped.
        if (main && list[i].t === "straight") delete list[i].depth;
        advDone();
      }));
      pm.querySelectorAll<HTMLButtonElement>("[data-aemv]").forEach(b => b.addEventListener("click", () => {
        const [side, i, d] = b.dataset.aemv!.split(":"), { list } = elemAt(`${side}:${i}`), j = +i + +d;
        if (j < 0 || j >= list.length) return;
        [list[+i], list[j]] = [list[j], list[+i]];
        advDone();
      }));
      pm.querySelectorAll<HTMLButtonElement>("[data-aerm]").forEach(b => b.addEventListener("click", () => {
        const { i, list } = elemAt(b.dataset.aerm!);
        if (list === f.near && i === list.length - 1) return;
        list.splice(i, 1);
        advDone();
      }));
      pm.querySelectorAll<HTMLButtonElement>("[data-aeadd]").forEach(b => b.addEventListener("click", () => {
        const main = f.near?.[f.near.length - 1];
        // Near side: a counterbore above the stack (a countersink when there already is one); far side: a countersink.
        if (b.dataset.aeadd === "far") (f.far ??= []).push(elemFor("csink", main?.size));
        else { f.near ??= advDefault(); f.near.splice(f.near.length - 1, 0, elemFor(f.near.some(e => e.t === "cbore") ? "csink" : "cbore", main?.size)); }
        advDone();
      }));
    }
    if (f.type === "curve") this.bindCurvePanel(pm, f, unit, upd);
    if (f.type === "helix") {
      pm.querySelector<HTMLButtonElement>("[data-vpadd]")?.addEventListener("click", () => upd(() => {
        const rows = f.vpitch!, a = rows[rows.length - 1], b = rows[rows.length - 2];
        rows.push({ h: { v: a.h.v + (a.h.v - b.h.v || 10) }, p: { v: a.p.v }, d: { v: a.d.v } });
      }, true));
      pm.querySelectorAll<HTMLButtonElement>("[data-vpdel]").forEach(b => b.addEventListener("click", () => upd(() => {
        f.vpitch!.splice(+b.dataset.vpdel!, 1);
        f.vpitch![0].h = { v: 0 };
      }, true)));
    }
    if (f.type === "sketch3d") this.bindSk3Panel(pm, f, unit);
    pm.querySelector("[data-k=clearSets]")?.addEventListener("click", () => { if (f.type === "fillet") { f.faces1 = []; f.faces2 = []; if (f.kind === "full") f.center = []; delete f.hold; if (m.kind === "feature") m.focus = "fs1"; this.draftChanged(); } });
    pm.querySelector("[data-k=clearPts]")?.addEventListener("click", () => { if (f.type === "hole") { if (!f.sketch) f.pts = []; delete f.spots; this.draftChanged(); } });
    pm.querySelector("[data-k=hpos]")?.addEventListener("click", () => { if (f.type === "hole") void this.holePositions(); });
    pm.querySelectorAll<HTMLButtonElement>("[data-rms]").forEach(b => b.addEventListener("click", () => { if (f.type === "hole" && f.spots) { f.spots.splice(+b.dataset.rms!, 1); if (!f.spots.length) delete f.spots; this.draftChanged(); } }));
    // Hole positions typed as X/Y in the face's sketch axes (FR-FT-052): a clicked position can be made exact.
    pm.querySelector("[data-k=addPt]")?.addEventListener("click", () => {
      if (f.type !== "hole") return;
      const last = f.pts.at(-1);
      f.pts.push(last ? [last[0] + Math.max(f.diameter.v * 2, 5), last[1]] : [0, 0]);
      this.draftChanged();
      setTimeout(() => { const inp = $("#mc-pm").querySelector<HTMLInputElement>(`input[data-hp="${f.pts.length - 1}:0"]`); inp?.focus(); inp?.select(); }, 0);
    });
    pm.querySelectorAll<HTMLElement>("[data-rmh]").forEach(b => b.addEventListener("click", () => {
      if (f.type !== "hole") return;
      f.pts.splice(+b.dataset.rmh!, 1);
      this.draftChanged();
    }));
    pm.querySelectorAll<HTMLInputElement>("input[data-hp]").forEach(inp => {
      const apply = () => {
        if (f.type !== "hole") return;
        const [i, j] = inp.dataset.hp!.split(":").map(Number);
        let v: number;
        try { v = evaluate(inp.value, "length", unit, evalVars(this.doc, unit).values); }
        catch (err) { inp.setAttribute("aria-invalid", "true"); toast(t((err as ExprError).key ?? String(err), (err as ExprError).params), true); return; }
        inp.removeAttribute("aria-invalid");
        const p = f.pts[i];
        if (!p) return;
        const ha = holeAxes(this.last?.frames[f.id]), shown = ha.show(p);
        if (shown[j] === v) return;
        shown[j] = v;
        f.pts[i] = ha.store(shown);
        this.draftChanged();
      };
      inp.addEventListener("change", apply);
      // Enter applies and goes on to the next coordinate (X, Y, then the next hole), so a table of holes is typed in one go.
      inp.addEventListener("keydown", e => {
        if (e.key !== "Enter") return;
        e.preventDefault(); e.stopPropagation();
        const [i, j] = inp.dataset.hp!.split(":").map(Number);
        const next = j === 0 ? `${i}:1` : `${i + 1}:0`;
        apply();
        setTimeout(() => { const n = $("#mc-pm").querySelector<HTMLInputElement>(`input[data-hp="${next}"]`); n?.focus(); n?.select(); }, 0);
      });
    });
    pm.querySelectorAll<HTMLButtonElement>("[data-ffa]").forEach(b => b.addEventListener("click", () => {
      if (f.type !== "deform") return;
      const pick = this.ffPick(f);
      upd(() => {
        if (b.dataset.ffa === "reset") delete f.moves;
        else if (pick) { const mv = setMove(f.moves, pick.i, pick.j, [0, 0, 0]); if (mv.length) f.moves = mv; else delete f.moves; }
      }, true);
    }));
    pm.querySelector("[data-k=clearSurfaces]")?.addEventListener("click", () => { if (f.type === "knit") { f.surfaces = []; this.draftChanged(); } });
    pm.querySelector("[data-k=clearCopy]")?.addEventListener("click", () => { if (isCopy(f)) { if (f.copy === "faces") f.faces = []; else f.bodies = []; this.draftChanged(); } });
    pm.querySelector("[data-k=clearFaces]")?.addEventListener("click", () => { if (f.type === "shell" || f.type === "draft" || f.type === "split" || f.type === "delface" || f.type === "moveface" || f.type === "dome" || f.type === "offsurf" || f.type === "replaceface") { f.faces = []; this.draftChanged(); }
      if (isBodyOp(f)) { if (f.type === "combine" || f.type === "indent") f.tools = []; else f.bodies = []; if (f.type === "intersect") f.exclude = []; this.draftChanged(); } });
    if (f.type === "intersect") {
      pm.querySelector<HTMLButtonElement>('[data-k="keepAll"]')?.addEventListener("click", () => upd(() => { f.exclude = []; }, true));
      pm.querySelectorAll<HTMLInputElement>("input[data-rgn]").forEach(inp => inp.addEventListener("change", () => {
        const r = this.last?.regions?.[f.id]?.[+inp.dataset.rgn!];
        if (!r) return;
        upd(() => {
          if (inp.checked) f.exclude = f.exclude.filter((_, i) => !(r.ex ?? []).includes(i));
          else f.exclude.push(r.c);
        }, true);
      }));
    }
    pm.querySelectorAll<HTMLInputElement>("input[data-int]").forEach(inp => {
      const apply = () => {
        const v = Math.round(Number(inp.value.trim()));
        if (!Number.isFinite(v) || v < 1 || v > 500) { inp.setAttribute("aria-invalid", "true"); toast(t("Enter a whole number from 1 to 500."), true); return; }
        inp.removeAttribute("aria-invalid");
        const g = f as unknown as Record<string, number>;
        if (g[inp.dataset.int!] === v) return;
        upd(() => { g[inp.dataset.int!] = v; });
      };
      inp.addEventListener("change", apply);
      inp.addEventListener("keydown", e => {
        if (e.key === "Enter") { e.preventDefault(); apply(); this.ok(); }
        else if (e.key === "Escape") { e.preventDefault(); void this.cancel(); }
      });
    });
    pm.querySelector("[data-k=ok]")!.addEventListener("click", () => this.ok());
    pm.querySelector("[data-k=pin]")?.addEventListener("click", e => {
      this.pinned = !this.pinned;
      try { localStorage.setItem("mc:pin", this.pinned ? "1" : "0"); } catch { /* storage blocked: this page only */ }
      const b = e.currentTarget as HTMLElement;
      b.classList.toggle("on", this.pinned);
      b.setAttribute("aria-pressed", String(this.pinned));
    });
    pm.querySelector("[data-k=cancel]")!.addEventListener("click", () => void this.cancel());
  }

  /** Equations panel: variables (name, value or expression, kind, result, comment) and the part's expressions. */
  private renderEqPanel(pm: HTMLElement, vars: GlobalVar[]) {
    const unit = units.current;
    const res = evalVars({ ...this.doc, vars }, unit);
    const shown = (v: GlobalVar) => {
      if (res.errors[v.name]) return `⚠ ${t(res.errors[v.name].key, res.errors[v.name].params)}`;
      const x = res.values[v.name];
      const n = typeof x === "number" ? x : x?.v;
      if (n == null) return "";
      return v.kind === "angle" ? `${trimNum((n * 180) / Math.PI, 4)}°` : v.kind === "length" ? `${trimNum(n * UNITS[unit].f, 6)} ${unit}` : trimNum(n, 6);
    };
    const kinds: [GlobalVar["kind"], string][] = [["length", t("Length")], ["angle", t("Angle")], ["number", t("Number")]];
    const rows = vars.map((v, i) => `<div class="eq-row" data-i="${i}">
        <input type="text" data-e="name" value="${esc(v.name)}" aria-label="${esc(t("Name"))}" spellcheck="false" translate="no" placeholder="${esc(t("Name"))}" />
        <input type="text" data-e="expr" value="${esc(v.expr)}" aria-label="${esc(t("Value or equation"))}" spellcheck="false" translate="no" placeholder="${esc(t("Value or equation"))}" />
        <select data-e="kind" aria-label="${esc(t("Type"))}">${kinds.map(([k, l]) => `<option value="${k}"${v.kind === k ? " selected" : ""}>${esc(l)}</option>`).join("")}</select>
        <span class="eq-val${res.errors[v.name] ? " err" : ""}" translate="no">${esc(shown(v))}</span>
        <button class="icon" data-e="rm" title="${esc(t("Remove"))}" aria-label="${esc(t("Remove"))} ${esc(v.name)}">✕</button>
        <input type="text" data-e="comment" class="eq-c" value="${esc(v.comment ?? "")}" aria-label="${esc(t("Comment"))}" placeholder="${esc(t("Comment"))}" />
      </div>`).join("");
    const used = exprTargets(this.doc).map(x => `<li><span translate="no">${esc(featureLabel(x.owner.name))} · ${esc(x.key)}</span> = <code translate="no">${esc(x.num.expr!)}</code> → ${esc(x.q === "angle" ? `${trimNum((x.num.v * 180) / Math.PI, 4)}°` : `${trimNum(x.num.v * UNITS[unit].f, 6)} ${unit}`)}</li>`).join("");
    pm.innerHTML = `<div class="pm-head pm-top"><h3>${esc(t("Equations"))}</h3><span class="pm-okc"><button class="pm-ok" data-a="ok" title="${esc(t("OK (Enter)"))}" aria-label="${esc(t("OK (Enter)"))}">✓</button><button class="pm-cancel" data-a="cancel" title="${esc(t("Cancel (Esc)"))}" aria-label="${esc(t("Cancel (Esc)"))}">✕</button></span></div>`
      + `<p class="pm-help muted">${esc(t("Global variables can be used by name in any value box, like Width/2. Dimensions are named like D1@Sketch1."))}</p>`
      + `<fieldset class="pm-group"><legend>${esc(t("Global variables"))}</legend><div class="eq-list">${rows || `<p class="pm-help muted">${esc(t("No variables yet."))}</p>`}</div><button class="btn small" data-a="add">${esc(t("Add variable"))}</button></fieldset>`
      + `<fieldset class="pm-group"><legend>${esc(t("Equations in the part"))}</legend>${used ? `<ul class="eq-used">${used}</ul>` : `<p class="pm-help muted">${esc(t("Type a variable's name or an expression in a value box to drive it."))}</p>`}</fieldset>`;
    pm.querySelectorAll<HTMLElement>(".eq-row").forEach(r => {
      const v = vars[+r.dataset.i!];
      r.querySelectorAll<HTMLInputElement | HTMLSelectElement>("[data-e]").forEach(el => {
        const k = el.dataset.e!;
        if (k === "rm") { el.addEventListener("click", () => { vars.splice(+r.dataset.i!, 1); this.renderEqPanel(pm, vars); }); return; }
        el.addEventListener("change", () => {
          const val = el.value.trim();
          if (k === "name") v.name = val;
          else if (k === "expr") v.expr = val;
          else if (k === "kind") v.kind = val as GlobalVar["kind"];
          else if (val) v.comment = val; else delete v.comment;
          if (k !== "comment") { this.renderEqPanel(pm, vars); pm.querySelector<HTMLElement>(`.eq-row[data-i="${r.dataset.i}"] [data-e="${k}"]`)?.focus(); }
        });
        el.addEventListener("keydown", e => { if ((e as KeyboardEvent).key === "Enter") { e.preventDefault(); (el as HTMLElement).dispatchEvent(new Event("change")); } });
      });
    });
    pm.querySelector("[data-a=add]")!.addEventListener("click", () => {
      let n = vars.length + 1;
      while (vars.some(v => v.name === `Var${n}`)) n++;
      vars.push({ name: `Var${n}`, expr: "10", kind: "length" });
      this.renderEqPanel(pm, vars);
      pm.querySelector<HTMLInputElement>(`.eq-row[data-i="${vars.length - 1}"] [data-e="name"]`)?.select();
    });
    pm.querySelector("[data-a=ok]")!.addEventListener("click", () => this.ok());
    pm.querySelector("[data-a=cancel]")!.addEventListener("click", () => void this.cancel());
  }

  /** Configurations panel: the active one is marked; switching rebuilds at once. */
  private renderCfgPanel(pm: HTMLElement) {
    const d = this.doc;
    const list = d.configs?.length ? d.configs.map(c => c.name) : ["Default"];
    const act = d.config ?? "Default";
    const rows = list.map((n, i) => `<div class="cfg-row${n === act ? " on" : ""}" data-i="${i}">
        <button class="cfg-act" data-c="act" aria-pressed="${n === act}" title="${esc(t("Make active"))}" aria-label="${esc(t("Make active"))}: ${esc(n)}">${n === act ? "●" : "○"}</button>
        <input type="text" data-c="name" value="${esc(n)}" aria-label="${esc(t("Name"))}" spellcheck="false" translate="no" />
        ${list.length > 1 ? `<button class="icon" data-c="rm" title="${esc(t("Delete"))}" aria-label="${esc(t("Delete"))} ${esc(n)}">✕</button>` : ""}
      </div>`).join("");
    pm.innerHTML = `<div class="pm-head pm-top"><h3>${esc(t("Configurations"))}</h3><span class="pm-okc"><button class="pm-ok" data-a="ok" title="${esc(t("OK (Enter)"))}" aria-label="${esc(t("OK (Enter)"))}">✓</button></span></div>`
      + `<p class="pm-help muted">${esc(t("Each configuration keeps its own dimension and parameter values, variables, suppressed features and material. Change values while a configuration is active to set them for it."))}</p>`
      + `<fieldset class="pm-group"><legend>${esc(t("Configurations"))}</legend><div class="cfg-list">${rows}</div><button class="btn small" data-a="add">${esc(t("Add configuration"))}</button></fieldset>`
      + `<fieldset class="pm-group"><legend>${esc(t("Configuration table"))}</legend><p class="pm-help muted">${esc(t("One row per configuration and one column per value, as CSV: lengths in mm, angles in degrees, S or U to suppress, expressions allowed. Rows with a new name add configurations."))}</p>`
      + `<div class="cfg-tbl"><button class="btn small" data-a="cfgcsv">${esc(t("Export table"))}</button><button class="btn small" data-a="cfgin">${esc(t("Import table…"))}</button></div></fieldset>`;
    pm.querySelectorAll<HTMLElement>(".cfg-row").forEach(r => {
      const name = list[+r.dataset.i!];
      r.querySelector("[data-c=act]")!.addEventListener("click", () => this.setConfig(name));
      r.querySelector("[data-c=rm]")?.addEventListener("click", async () => {
        if (!(await confirmModal(t("Delete the configuration “{name}”?", { name }), t("Delete")))) return;
        this.store!.change(`Delete configuration ${name}`, dd => removeConfig(dd, name));
        this.renderAll();
        void this.rebuild();
      });
      const inp = r.querySelector<HTMLInputElement>("[data-c=name]")!;
      const commit = () => {
        const to = inp.value.trim();
        if (!to || to === name) { inp.value = name; return; }
        if (!d.configs?.length) {
          // Renaming the only (implicit) configuration makes it explicit.
          this.store!.change("Rename configuration", dd => { addConfig(dd, to); removeConfig(dd, "Default"); });
        } else if (d.configs.some(c => c.name === to)) { toast(t("There is already a configuration called “{name}”.", { name: to }), true); inp.value = name; return; }
        else this.store!.change("Rename configuration", dd => { renameConfig(dd, name, to); });
        this.renderAll();
      };
      inp.addEventListener("change", commit);
      inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); commit(); } });
    });
    pm.querySelector("[data-a=cfgcsv]")!.addEventListener("click", () => download(new Blob([configTable(this.doc)], { type: "text/csv" }), `${this.fileStem()}-configurations.csv`));
    pm.querySelector("[data-a=cfgin]")!.addEventListener("click", () => askFile(".csv,.txt", async f => this.importConfigTable(await f.text())));
    pm.querySelector("[data-a=add]")!.addEventListener("click", () => {
      const name = nextConfigName(d);
      this.store!.change(`Add configuration ${name}`, dd => addConfig(dd, name));
      this.renderAll();
      pm.querySelector<HTMLInputElement>(".cfg-row.on [data-c=name]")?.select();
    });
    pm.querySelector("[data-a=ok]")!.addEventListener("click", () => this.ok());
  }

  /** Section at the sketch plane (FR-SK-006): on while sketching; it stays on for the next sketch until turned off. */
  skSection = false;
  private skSectionKey = "";
  private syncSketchSection() {
    const m = this.mode;
    const f = m.kind === "sketch" && this.skSection ? m.editor.frame : null;
    const key = f ? JSON.stringify([f.o, f.n]) : "";
    if (key === this.skSectionKey) return;
    this.skSectionKey = key;
    this.host.sketchSection?.(f ? { o: [...f.o] as V3, n: [...f.n] as V3 } : null);
  }

  /** Configuration table (FR-CFG-003): one undo step; the active configuration's row rebuilds the part. */
  importConfigTable(text: string) {
    let res: ReturnType<typeof applyConfigTable> | null = null;
    try { this.store!.change("Import configuration table", dd => { res = applyConfigTable(dd, text); }); }
    catch (e) { toast(t((e as Error).message), true); return null; }
    const r = res as ReturnType<typeof applyConfigTable> | null;
    if (!r) return null;
    toast(t("Configuration table: {n} updated, {m} added.", { n: r.changed.length, m: r.added.length }) + (r.unknown.length ? " " + t("Columns not found: {cols}", { cols: r.unknown.join(", ") }) : ""), !!r.unknown.length);
    this.renderAll();
    void this.rebuild();
    return r;
  }

  /** The configuration whose own properties the Part properties panel shows (view only). */
  private propsConfig = "";

  /** Custom properties and the configuration-specific ones (docs/model-properties.md): name/value rows drawings read by name. */
  private propTables(d: PartDoc): string {
    const table = (scope: string, rec: Record<string, string> | undefined, label: string) => {
      const rows = Object.entries(rec ?? {});
      return `<table class="pm-props" data-scope="${scope}" aria-label="${esc(label)}"><thead><tr><th scope="col">${esc(t("Name"))}</th><th scope="col">${esc(t("Value"))}</th><th><span class="sr-only">${esc(t("Remove"))}</span></th></tr></thead><tbody>`
        + (rows.length ? rows.map(([n, v], i) => `<tr><td><input type="text" data-cp="name" data-i="${i}" value="${esc(n)}" aria-label="${esc(t("Property name"))}" spellcheck="false" translate="no" /></td><td><input type="text" data-cp="value" data-i="${i}" value="${esc(v)}" aria-label="${esc(t("Value of {name}", { name: n }))}" spellcheck="false" translate="no" /></td><td><button type="button" class="pm-x" data-cpx="${i}" aria-label="${esc(t("Remove property {name}", { name: n }))}">×</button></td></tr>`).join("")
          : `<tr class="pm-none"><td colspan="3" class="muted">${esc(t("None yet"))}</td></tr>`)
        + `</tbody></table><p class="pm-bad" data-v="cpbad" id="pm-cpbad-${scope}" hidden></p><button type="button" class="btn small" data-a="cpadd" data-scope="${scope}">${esc(t("Add property"))}</button>`;
    };
    const cfgs = d.configs ?? [];
    if (!cfgs.some(c => c.name === this.propsConfig)) this.propsConfig = d.config ?? cfgs[0]?.name ?? "";
    const cfg = cfgs.find(c => c.name === this.propsConfig);
    return `<fieldset class="pm-group pm-cprops"><legend>${esc(t("Custom properties"))}</legend>`
      + `<p class="pm-help muted">${esc(t("Drawings show these in title blocks and notes by name, e.g. Finish."))} <a href="#" data-help-topic="drawing-sheet">${esc(t("How it works"))}</a></p>`
      + table("custom", d.props.custom, t("Custom properties")) + `</fieldset>`
      + (cfg ? `<fieldset class="pm-group pm-cfgprops"><legend>${esc(t("Configuration-specific properties"))}</legend>`
        + `<label class="pm-field"><span>${esc(t("Configuration"))}</span><select data-a="cpcfg" translate="no">${cfgs.map(c => `<option value="${esc(c.name)}"${c === cfg ? " selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label>`
        + `<p class="pm-help muted">${esc(t("A drawing view of this configuration shows these instead of the custom properties of the same name."))}</p>`
        + table("config", cfg.props, t("Properties of {name}", { name: cfg.name })) + `</fieldset>` : "");
  }

  private bindPropTables(pm: HTMLElement, d: PartDoc) {
    const recOf = (scope: string): Record<string, string> | undefined => scope === "config" ? d.configs?.find(c => c.name === this.propsConfig)?.props : d.props.custom;
    const setRec = (scope: string, rec: Record<string, string>) => {
      const empty = !Object.keys(rec).length;
      if (scope === "config") { const c = d.configs?.find(c => c.name === this.propsConfig); if (!c) return; if (empty) delete c.props; else c.props = rec; }
      else if (empty) delete d.props.custom; else d.props.custom = rec;
    };
    const redraw = (focus?: string) => {
      this.renderPanel();
      if (focus) document.getElementById("mc-pm")?.querySelector<HTMLInputElement>(focus)?.focus();
    };
    pm.querySelectorAll<HTMLTableElement>("table.pm-props").forEach(tb => {
      const scope = tb.dataset.scope!, bad = pm.querySelector<HTMLElement>(`#pm-cpbad-${scope}`)!;
      tb.addEventListener("change", e => {
        const el = e.target as HTMLInputElement;
        if (!el.dataset.cp) return;
        const names = [...tb.querySelectorAll<HTMLInputElement>("[data-cp=name]")], vals = [...tb.querySelectorAll<HTMLInputElement>("[data-cp=value]")];
        const seen = new Set<string>(), rec: Record<string, string> = {};
        let msg = "", at: HTMLInputElement | null = null;
        names.forEach((n, i) => {
          const name = n.value.trim(), k = name.toLowerCase().replace(/[^a-z0-9а-яё]/g, "");
          n.removeAttribute("aria-invalid"); n.removeAttribute("aria-describedby");
          if (!k) { msg ||= t("Give the property a name."); at ??= n; return; }
          if (seen.has(k)) { msg ||= t("Another property already has this name."); at ??= n; return; }
          seen.add(k);
          rec[name] = vals[i].value.trim();
        });
        if (at) { (at as HTMLInputElement).setAttribute("aria-invalid", "true"); (at as HTMLInputElement).setAttribute("aria-describedby", bad.id); }
        bad.textContent = msg; bad.hidden = !msg;
        if (msg) return;
        setRec(scope, rec);
      });
      tb.addEventListener("click", e => {
        const b = (e.target as HTMLElement).closest<HTMLElement>("[data-cpx]");
        if (!b) return;
        const rec = { ...recOf(scope) }, name = Object.keys(rec)[Number(b.dataset.cpx)];
        if (name == null) return;
        delete rec[name];
        setRec(scope, rec);
        redraw(`table[data-scope=${scope}] [data-cpx="${Math.max(0, Number(b.dataset.cpx) - 1)}"]`) ;
        if (!Object.keys(rec).length) document.getElementById("mc-pm")?.querySelector<HTMLElement>(`[data-a=cpadd][data-scope=${scope}]`)?.focus();
      });
    });
    pm.querySelectorAll<HTMLButtonElement>("[data-a=cpadd]").forEach(b => b.addEventListener("click", () => {
      const scope = b.dataset.scope!, rec = { ...recOf(scope) };
      let n = Object.keys(rec).length + 1;
      while (Object.keys(rec).some(k => k.toLowerCase() === `property${n}`)) n++;
      rec[`Property${n}`] = "";
      setRec(scope, rec);
      const i = Object.keys(rec).length - 1;
      redraw(`table[data-scope=${scope}] [data-cp=name][data-i="${i}"]`);
      document.getElementById("mc-pm")?.querySelector<HTMLInputElement>(`table[data-scope=${scope}] [data-cp=name][data-i="${i}"]`)?.select();
    }));
    pm.querySelector<HTMLSelectElement>("[data-a=cpcfg]")?.addEventListener("change", e => { this.propsConfig = (e.target as HTMLSelectElement).value; redraw("[data-a=cpcfg]"); });
  }

  /** Part properties, material and colour (FR-DOC-007, FR-MAT-001/003). */
  private renderPropsPanel(pm: HTMLElement, d: PartDoc) {
    const text = (k: string, label: string, v: string | undefined) => `<label class="pm-field"><span>${esc(label)}</span><input type="text" data-p="${k}" value="${esc(v ?? "")}" spellcheck="false" translate="no" /></label>`;
    const col = d.color ?? materialTone(d.material) ?? DEFAULT_COLOR;
    const hex = `#${col.map(c => Math.round(c * 255).toString(16).padStart(2, "0")).join("")}`;
    pm.innerHTML = okHead(t("Part properties"))
      // a saved part is named after its file: a name typed here would differ from the one on its tab
      + (this.fileName ? `<label class="pm-field"><span>${esc(t("Name"))}</span><input type="text" data-v="partname" value="${esc(this.fileStem())}" readonly aria-describedby="pm-namehelp" translate="no" /></label><p class="pm-help muted" id="pm-namehelp">${esc(t("Taken from the file name. Save as gives it another one."))}</p>` : text("name", t("Name"), d.name))
      + text("title", t("Title"), d.props.title) + text("partNumber", t("Part number"), d.props.partNumber)
      + text("description", t("Description"), d.props.description) + text("revision", t("Revision"), d.props.revision) + text("author", t("Author"), d.props.author)
      + this.propTables(d)
      + `<div class="pm-field"><span>${esc(t("Material"))}</span><button type="button" class="btn small pm-mat" data-a="matpick" title="${esc(t("Choose a material from the library"))}"><span translate="no">${esc(d.material ? t(d.material.name) : t("Not specified"))}</span> …</button></div>`
      + (d.material ? `<label class="pm-field"><span>${esc(t("Density"))}</span><span class="pm-in"><input type="text" inputmode="decimal" data-p="density" value="${d.material.density}" /><span class="muted">g/cm³</span></span></label>` : "")
      + `<label class="pm-field"><span>${esc(t("Colour"))}</span><input type="color" data-p="color" value="${hex}" /></label>`
      + `<fieldset class="pm-group"><legend>${esc(t("Mass properties"))}</legend><label class="chk pm-chk"><input type="checkbox" data-p="ovr"${d.massOverride ? " checked" : ""} />${esc(t("Override mass properties"))}</label>`
      + (d.massOverride ? `<label class="pm-field"><span>${esc(t("Mass"))}</span><span class="pm-in"><input type="text" inputmode="decimal" data-p="ovrMass" value="${d.massOverride.mass ?? ""}" placeholder="${esc(t("calculated"))}" /><span class="muted">kg</span></span></label>`
        + (["x", "y", "z"] as const).map((a, i) => `<label class="pm-field"><span>${esc(t("Centre of mass"))} ${a.toUpperCase()}</span><span class="pm-in"><input type="text" inputmode="decimal" data-p="ovrCom" data-i="${i}" value="${d.massOverride!.com ? trimNum(d.massOverride!.com[i], 6) : ""}" placeholder="${esc(t("calculated"))}" /><span class="muted">mm</span></span></label>`).join("")
        + `<p class="pm-help muted">${esc(t("For purchased parts: the entered values replace the calculated ones in Mass properties. Leave the centre of mass empty to keep it calculated."))}</p>` : "")
      + `</fieldset>`;
    pm.querySelectorAll<HTMLInputElement | HTMLSelectElement>("[data-p]").forEach(el => el.addEventListener("change", () => {
      const k = el.dataset.p!, v = el.value;
      if (k === "name") { if (v.trim()) d.name = v.trim(); }
      else if (k === "density") {
        const x = parseFloat(v.replace(",", "."));
        if (!(x > 0)) { el.setAttribute("aria-invalid", "true"); toast(t("Density must be a number greater than 0 g/cm³."), true); return; }
        el.removeAttribute("aria-invalid");
        d.material = { ...(d.material ?? { name: "Custom" }), density: x };
      } else if (k === "color") {
        d.color = [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16) / 255) as V3;
        void this.rebuild();
      } else if (k === "ovr") {
        if ((el as HTMLInputElement).checked) d.massOverride = {}; else delete d.massOverride;
        this.renderPanel();
      } else if (k === "ovrMass" || k === "ovrCom") {
        const o = d.massOverride ??= {};
        const x = parseFloat(v.replace(",", "."));
        const blank = v.trim() === "";
        if (!blank && (!isFinite(x) || (k === "ovrMass" && !(x > 0)))) { el.setAttribute("aria-invalid", "true"); toast(t(k === "ovrMass" ? "The mass must be a number greater than 0 kg." : "Enter a number in mm."), true); return; }
        el.removeAttribute("aria-invalid");
        if (k === "ovrMass") { if (blank) delete o.mass; else o.mass = x; }
        else {
          // The centre of mass is all three or none.
          const ins = [...pm.querySelectorAll<HTMLInputElement>('[data-p="ovrCom"]')].map(i => i.value.trim());
          if (ins.every(s => s === "")) delete o.com;
          else if (ins.every(s => isFinite(parseFloat(s.replace(",", "."))))) o.com = ins.map(s => parseFloat(s.replace(",", "."))) as V3;
        }
      } else {
        const p = d.props as Record<string, string | undefined>;
        if (v.trim()) p[k] = v.trim(); else delete p[k];
      }
    }));
    this.bindPropTables(pm, d);
    pm.querySelector("[data-a=matpick]")!.addEventListener("click", () => void pickMaterial({ current: d.material, allowNone: true, colour: true }).then(r => {
      if (!r || this.mode.kind !== "props" || this.mode.draft !== d) return;
      if (r.material) d.material = toRef(r.material); else delete d.material;
      if (r.colour && r.material?.color) { d.color = hexRgb(r.material.color); void this.rebuild(); }
      this.renderPanel();
      pm.querySelector<HTMLElement>("[data-a=matpick]")?.focus();
    }));
    pm.querySelector("[data-a=ok]")!.addEventListener("click", () => this.ok());
    pm.querySelector("[data-a=cancel]")!.addEventListener("click", () => void this.cancel());
  }

  /** The sketch colour legend is open in the first sketch ever, then folded; opening or closing it by hand is kept. */
  private legendOpen() { try { return (localStorage.getItem("mc:skLegend") ?? "open") === "open"; } catch { return true; } }
  private keepLegend(open: boolean) { try { localStorage.setItem("mc:skLegend", open ? "open" : "closed"); } catch { /* view only */ } }

  private renderSketchPanel(pm: HTMLElement, ed: SketchEditor) {
    if (ed.pattern) { this.renderPatternPanel(pm, ed); return; }
    if (ed.tool === "convert" && ed.converting && !ed.reattaching && !ed.piercing) { this.renderConvertPanel(pm, ed); return; }
    if (ed.offsetting) { this.renderOffsetPanel(pm, ed); return; }
    const sk = ed.sk;
    const info = ed.info;
    const def = ed.empty ? t("Nothing drawn yet") : isOver(info) ? t("Over defined") : info.dof === 0 ? t("Fully defined") : t("Under defined, {n} DOF", { n: info.dof });
    const rels = ed.validRelations();
    const picks = ed.modelPicks;
    const nSel = ed.selection.size;
    const plane = this.refLabel(sk.plane);
    this.syncSketchStatus();
    // The hole's positions: the same Hole panel with its Positions tab, so ✓ finishes the hole and Type is one click away.
    const hole = this.holeParked && this.mode.kind === "sketch" && this.holeParked.sketch === this.mode.id ? this.holeParked.draft : null;
    const nHole = hole ? holeSketchPoints(this.store?.feature(this.holeParked!.sketch)).length + (hole.spots?.length ?? 0) : 0;
    if (nHole) this.holeMissed = false;
    const htab = (k: "type" | "pos", label: string) => `<button type="button" role="tab" data-tab="${k}" data-hsk="${k}" class="${k === "pos" ? "on" : ""}" aria-selected="${k === "pos"}" tabindex="${k === "pos" ? 0 : -1}">${esc(label)}</button>`;
    pm.innerHTML = (hole ? okHead(t("Hole"), { ok: t("OK (Enter)") })
        + (this.holeMissed ? `<p class="pm-err" role="alert">⚠ ${esc(t("Click on the face to place the holes."))}</p>`
          : `<p class="pm-help muted pm-step">${esc(nHole ? t("Click to add holes. Drag the points or add dimensions to place them.") : t("Click on the face where each hole goes."))}</p>`)
        + `<div class="tabs pm-htabs" role="tablist" aria-label="${esc(t("Hole"))}">${htab("type", t("Type"))}${htab("pos", nHole ? `${t("Positions")} (${nHole})` : t("Positions"))}</div>`
      : okHead(featureLabel(sk.name), { ok: t("Exit sketch (Enter)"), noTranslate: true }))
      + `<p class="pm-help muted">${esc(t("Plane"))}: <span class="pm-skplane" translate="no">${esc(plane)}</span> · <b class="pm-def" data-state="${ed.empty ? "empty" : isOver(info) ? "over" : info.dof === 0 ? "full" : "under"}">${esc(def)}</b>${!isOver(info) && info.dof > 0 ? ` <button class="btn small" data-a="fulldef" title="${esc(t("Add horizontal/vertical relations and dimensions from the origin until nothing is free"))}">${esc(t("Fully define sketch"))}</button>` : ""}</p>`
      + `<details class="pm-colours"${this.legendOpen() ? " open" : ""}><summary>${esc(t("Colours"))}</summary><ul class="pm-legend"><li><i class="sw under"></i>${esc(t("Blue: under defined, can still move"))}</li><li><i class="sw full"></i><span class="on-light">${esc(t("Black: fully defined by dimensions and relations"))}</span><span class="on-dark">${esc(t("White: fully defined by dimensions and relations"))}</span></li><li><i class="sw over"></i>${esc(t("Red: over defined, relations or dimensions conflict"))}</li><li><i class="sw cons"></i>${esc(t("Dashed: construction geometry, not in profiles"))}</li><li><i class="sw hot"></i>${esc(t("Thick turquoise: under the cursor, what a click takes"))}</li><li><i class="sw sel"></i>${esc(t("Orange: selected"))}</li><li><i class="sw fill"></i>${esc(t("Light blue fill: a closed region a feature can use"))}</li><li><i class="sw open"></i>${esc(t("Orange dot: an open end, joined to nothing"))}</li></ul></details>`
      + `<div class="pm-sec"><h4>${esc(t("Selected"))}: ${nSel + picks.length}</h4>`
      + (picks.length ? `<ul class="pm-convlist" translate="no">${picks.map(it => `<li data-pick="${esc(it.key)}"><span>${esc(it.label)}</span><button type="button" class="pm-x" data-pickx="${esc(it.key)}" aria-label="${esc(t("Remove {name} from the list", { name: it.label }))}">×</button></li>`).join("")}</ul>` : "")
      + (nSel ? `<div class="pm-rels">${rels.map(r => `<button class="btn small rel-btn" data-rel="${r}" title="${esc(t(REL_NAME[r]))}">${relPic(r)}<span>${esc(t(REL_NAME[r]))}</span></button>`).join("")}</div>`
        + `<div class="pm-rels"><button class="btn small" data-a="cons">${esc(t("Construction"))}</button>${ed.canMerge() ? `<button class="btn small rel-btn" data-a="merge" title="${esc(t("Merge the two points into one"))}">${relPic("merge")}<span>${esc(t("Merge points"))}</span></button>` : ""}<button class="btn small danger" data-a="del">${esc(t("Delete"))}</button></div>`
        : picks.length ? "" : `<p class="muted">${esc(t("Select sketch items or model edges to add relations (Ctrl+click for more)."))}</p>`)
      + (ed.piercing ? `<p class="muted pm-pierce" role="status">${esc(t("Click a model edge that crosses the sketch plane: the point moves to where it pierces the plane."))}</p>` : "")
      + `</div>`
      + this.entityBox(ed)
      + this.textBox(ed)
      + this.curveBox(ed)
      + this.pictureBox(ed)
      + this.blockBox(ed)
      + (["line", "cline", "mline", "tarc", "rect", "crect", "rect3", "crect3", "pgram", "circle", "circle3", "pcircle", "arc", "arc3", "polygon"].includes(ed.tool) ? `<label class="chk pm-chk" title="${esc(t("New lines, rectangles, circles and arcs get their sizes as dimensions and the Modify box opens on each."))}"><input type="checkbox" data-a="adddims"${ed.addDims ? " checked" : ""} />${esc(t("Add dimensions"))}</label>` : "")
      + (ed.drawing || ["line", "cline", "mline", "tarc", "rect", "crect", "rect3", "crect3", "pgram", "circle", "circle3", "pcircle", "arc", "arc3", "polygon", "slot", "cslot", "aslot", "aslot3", "ellipse", "earc", "spline", "sspline", "conic", "parabola"].includes(ed.tool) ? `<label class="chk pm-chk" title="${esc(t("New curves are construction geometry: dashed, used for relations and dimensions but not in profiles (Q)."))}"><input type="checkbox" data-a="forcons"${ed.forCons ? " checked" : ""} />${esc(t("For construction"))}</label>` : "")
      + (["slot", "cslot", "aslot", "aslot3"].includes(ed.tool) ? `<label class="chk pm-chk" title="${esc(t("Slots get width and length (or radius) dimensions, and the Modify box opens on them."))}"><input type="checkbox" data-a="slotdims"${ed.slotDims ? " checked" : ""} />${esc(t("Add dimensions"))}</label>` : "")
      + (ed.tool === "polygon" ? `<label class="pm-field"><span>${esc(t("Sides"))}</span><input type="text" inputmode="numeric" class="pm-n" data-a="sides" value="${ed.polySides}" /></label>` : "")
      + (ed.tool === "fillet" ? `<label class="pm-field"><span>${esc(t("Radius"))}</span><span class="pm-in"><input type="text" inputmode="decimal" class="pm-n" data-a="fr" value="${trimNum(ed.filletRadius * UNITS[units.current].f, 4)}" /><span class="muted">${units.current}</span></span></label>` : "")
      + (ed.tool === "segment" ? `<label class="pm-field"><span>${esc(t("Number of pieces"))}</span><input type="text" inputmode="numeric" class="pm-n" data-a="segn" value="${ed.segCount}" /></label>`
        + `<label class="pm-field"><span>${esc(t("Mark with"))}</span><select data-a="segmode">${(["points", "segments"] as const).map(k => `<option value="${k}"${ed.segMode === k ? " selected" : ""}>${esc(t(k === "points" ? "Sketch points" : "Sketch segments"))}</option>`).join("")}</select></label>` : "")
      + (ed.tool === "chamfer" ? `<label class="pm-field"><span>${esc(t("Distance"))}</span><span class="pm-in"><input type="text" inputmode="decimal" class="pm-n" data-a="cd" value="${trimNum(ed.chamferDist * UNITS[units.current].f, 4)}" /><span class="muted">${units.current}</span></span></label>` : "")
      + this.danglingBox(ed)
      + this.dimNameBox(ed)
      + this.assistant(ed)
      + (hole ? "" : this.checkBox(ed))
      + `<div class="pm-sec"><h4>${esc(t("Relations"))}</h4>${this.relationList(ed)}</div>`
      + `<div class="pm-sec"><h4>${esc(t("Dimensions"))}</h4>${sk.dims.length ? `<label class="chk pm-chk"><input type="checkbox" data-a="shownames"${ed.showNames ? " checked" : ""} />${esc(t("Show dimension names"))}</label><ul class="pm-dims">${sk.dims.map(d => `<li><button class="link" data-dim="${d.id}" translate="no" title="${esc(`${d.name}@${sk.name}`)}">${esc(d.name)}</button> <span class="muted">${esc(d.val.expr ?? (d.t === "angle" ? `${trimNum((d.val.v * 180) / Math.PI, 3)}°` : `${trimNum(d.val.v * UNITS[units.current].f, 4)} ${units.current}`))}${d.driven ? ` (${esc(t("reference"))})` : ""}</span></li>`).join("")}</ul>` : `<p class="muted">${esc(t("None yet: use Dimension (D)."))}</p>`}</div>`;
    pm.querySelectorAll<HTMLElement>("[data-rel]").forEach(b => b.addEventListener("click", () => { ed.addRelation(b.dataset.rel as never); this.renderPanel(); }));
    pm.querySelectorAll<HTMLElement>("[data-pickx]").forEach(b => b.addEventListener("click", () => ed.dropPick(b.dataset.pickx!)));
    pm.querySelector("[data-a=cons]")?.addEventListener("click", () => ed.toggleConstruction());
    pm.querySelector<HTMLInputElement>("[data-a=forcons]")?.addEventListener("change", e => ed.setForCons((e.target as HTMLInputElement).checked));
    pm.querySelector("[data-a=merge]")?.addEventListener("click", () => { ed.mergePoints(); this.renderPanel(); });
    pm.querySelector("[data-hsk=type]")?.addEventListener("click", () => this.holeType());
    pm.querySelector(".pm-htabs")?.addEventListener("keydown", e => { if (["ArrowLeft", "ArrowRight"].includes((e as KeyboardEvent).key)) { e.preventDefault(); this.holeType(); } });
    pm.querySelector<HTMLDetailsElement>(".pm-colours")?.addEventListener("toggle", e => { const open = (e.target as HTMLDetailsElement).open; if (open !== this.legendOpen()) this.keepLegend(open); });
    pm.querySelector("[data-a=fulldef]")?.addEventListener("click", () => { ed.fullyDefineUi(); this.renderPanel(); });
    pm.querySelector("[data-a=del]")?.addEventListener("click", () => { ed.deleteSelection(); this.renderPanel(); });
    pm.querySelectorAll<HTMLElement>("[data-dim]").forEach(b => b.addEventListener("click", () => ed.editDim(b.dataset.dim!)));
    pm.querySelectorAll<HTMLElement>("[data-delrel]").forEach(b => b.addEventListener("click", () => { ed.deleteItems([b.dataset.delrel!]); this.renderPanel(); }));
    pm.querySelectorAll<HTMLElement>("[data-selrel]").forEach(b => b.addEventListener("click", () => { ed.select([b.dataset.selrel!]); this.renderPanel(); }));
    pm.querySelectorAll<HTMLElement>("[data-reattach]").forEach(b => b.addEventListener("click", () => { ed.select([b.dataset.reattach!]); ed.startReattach(b.dataset.reattach!); this.renderBar(); this.renderPanel(); }));
    pm.querySelector("[data-a=deldangling]")?.addEventListener("click", () => { ed.deleteItems(ed.danglingRels().map(r => r.id)); this.renderPanel(); });
    pm.querySelector<HTMLInputElement>("[data-a=shownames]")?.addEventListener("change", e => { ed.showNames = (e.target as HTMLInputElement).checked; ed.render(); });
    pm.querySelector<HTMLInputElement>("[data-a=slotdims]")?.addEventListener("change", e => { ed.slotDims = (e.target as HTMLInputElement).checked; try { localStorage.setItem("mc:slotDims", ed.slotDims ? "1" : "0"); } catch { /* private mode */ } });
    pm.querySelector<HTMLInputElement>("[data-a=adddims]")?.addEventListener("change", e => { ed.addDims = (e.target as HTMLInputElement).checked; try { localStorage.setItem("mc:skAutoDims", ed.addDims ? "1" : "0"); } catch { /* private mode */ } this.renderQuick(); });
    this.bindPictureBox(pm, ed);
    this.bindBlockBox(pm, ed);
    this.bindEntityBox(pm, ed);

    pm.querySelector<HTMLInputElement>("[data-a=dimname]")?.addEventListener("change", e => {
      const inp = e.target as HTMLInputElement;
      const err = ed.renameDim(inp.dataset.id!, inp.value);
      if (err) { toast(t(err), true); inp.value = ed.sk.dims.find(d => d.id === inp.dataset.id)?.name ?? ""; return; }
      this.renderPanel();
    });
    pm.querySelectorAll<HTMLElement>("[data-fixshow]").forEach(b => b.addEventListener("click", () => { ed.select(b.dataset.fixshow!.split(",")); this.renderPanel(); }));
    pm.querySelectorAll<HTMLElement>("[data-fixapply]").forEach(b => b.addEventListener("click", () => {
      ed.deleteItems(b.dataset.fixapply!.split(","));
      if (ed.info.status === "ok") toast(t(ed.info.over.length ? "The sketch solves again." : "The sketch is no longer over defined."), "success");
      this.renderPanel();
    }));
    pm.querySelectorAll<HTMLElement>("[data-mkdriven]").forEach(b => b.addEventListener("click", () => {
      ed.makeDriven(b.dataset.mkdriven!.split(","));
      if (!isOver(ed.info)) toast(t("The sketch is no longer over defined."), "success");
      this.renderPanel();
    }));
    this.bindTextBox(pm, ed);
    this.bindCurveBox(pm, ed);
    pm.querySelector<HTMLInputElement>("[data-a=sides]")?.addEventListener("change", e => {
      const n = Math.round(+(e.target as HTMLInputElement).value);
      if (n >= 3 && n <= 64) ed.polySides = n; else { toast(t("A polygon has 3 to 64 sides."), true); (e.target as HTMLInputElement).value = String(ed.polySides); }
    });
    for (const [k, set] of [["fr", (v: number) => { ed.filletRadius = v; }], ["cd", (v: number) => { ed.chamferDist = v; }]] as const) {
      pm.querySelector<HTMLInputElement>(`[data-a=${k}]`)?.addEventListener("change", e => {
        try { const v = evaluate((e.target as HTMLInputElement).value, "length", units.current); if (v > 0) set(v); else throw new ExprError("The value must be more than 0."); }
        catch (err) { toast(t((err as Error).message), true); }
      });
    }
    pm.querySelector<HTMLInputElement>("[data-a=segn]")?.addEventListener("change", e => {
      const n = Math.round(+(e.target as HTMLInputElement).value);
      if (n >= 2 && n <= 100) ed.segCount = n; else { toast(t("Divide into 2 to 100 pieces."), true); (e.target as HTMLInputElement).value = String(ed.segCount); }
    });
    pm.querySelector<HTMLSelectElement>("[data-a=segmode]")?.addEventListener("change", e => { ed.segMode = (e.target as HTMLSelectElement).value as typeof ed.segMode; });
    pm.querySelector<HTMLSelectElement>("[data-a=chkuse]")?.addEventListener("change", e => { this.checkUse = (e.target as HTMLSelectElement).value as SketchUse; this.renderPanel(); });
    pm.querySelector("[data-a=check]")?.addEventListener("click", () => {
      this.checkMemo = { key: JSON.stringify(ed.sk.ents), use: this.checkUse, res: checkSketch(ed.sk, this.checkUse) };
      this.renderPanel();
      pm.querySelector<HTMLElement>("[data-a=check]")?.focus();
    });
    pm.querySelectorAll<HTMLElement>("[data-chk]").forEach(b => b.addEventListener("click", () => { ed.select(b.dataset.chk!.split(",")); this.renderPanel(); }));
    pm.querySelector("[data-a=ok]")!.addEventListener("click", () => this.ok());
    pm.querySelector("[data-a=cancel]")!.addEventListener("click", () => void this.cancel());
  }

  /**
   * Sketch text (FR-SK-020): with the Text tool, what the next click places; with one text selected, its
   * own text, font, height and angle (each change remakes the outline as one undo step).
   */
  /** The sketch's pictures: place, size, angle, transparency, flip, delete (FRS 2.2). */
  private pictureBox(ed: SketchEditor): string {
    const pics = ed.sk.pictures ?? [];
    if (!pics.length) return "";
    const f = UNITS[units.current].f, u: string = units.current;
    const num = (id: string, k: string, label: string, v: number, unit: string) => `<label class="pm-field"><span>${esc(label)}</span><span class="pm-in"><input type="text" inputmode="decimal" class="pm-n" data-pic="${esc(id)}:${k}" value="${trimNum(v, 4)}" /><span class="muted">${esc(unit)}</span></span></label>`;
    return `<div class="pm-sec pm-pics"><h4>${esc(t("Sketch pictures"))}</h4>${pics.map((p, i) => `<details class="pm-pic"${i === pics.length - 1 ? " open" : ""}><summary translate="no">${esc(p.name ?? `${t("Picture")} ${i + 1}`)}</summary>`
      + num(p.id, "x", "X", p.c[0] * f, u) + num(p.id, "y", "Y", p.c[1] * f, u)
      + num(p.id, "w", t("Width"), p.w * f, u) + num(p.id, "h", t("Height"), p.h * f, u)
      + `<label class="chk pm-chk"><input type="checkbox" data-pic="${esc(p.id)}:lock"${p.free ? "" : " checked"} />${esc(t("Lock aspect ratio"))}</label>`
      + num(p.id, "ang", t("Angle"), ((p.ang ?? 0) * 180) / Math.PI, "°")
      + num(p.id, "alpha", t("Transparency"), (p.alpha ?? 0) * 100, "%")
      + `<label class="chk pm-chk"><input type="checkbox" data-pic="${esc(p.id)}:flip"${p.flip ? " checked" : ""} />${esc(t("Flip horizontal"))}</label>`
      + `<button class="btn small" data-pic="${esc(p.id)}:del">${esc(t("Delete picture"))}</button></details>`).join("")}</div>`;
  }

  private bindPictureBox(pm: HTMLElement, ed: SketchEditor) {
    const f = UNITS[units.current].f;
    pm.querySelectorAll<HTMLInputElement | HTMLButtonElement>("[data-pic]").forEach(el => {
      const [id, k] = el.dataset.pic!.split(":");
      if (el instanceof HTMLButtonElement) { el.addEventListener("click", () => { ed.removePicture(id); this.renderPanel(); }); return; }
      el.addEventListener("change", () => {
        const p = ed.sk.pictures?.find(x => x.id === id);
        if (!p) return;
        if (k === "lock") ed.setPicture(id, { free: !el.checked });
        else if (k === "flip") ed.setPicture(id, { flip: el.checked });
        else {
          const v = parseFloat(el.value.replace(",", "."));
          if (!isFinite(v)) { this.renderPanel(); return; }
          if (k === "x") ed.setPicture(id, { c: [v / f, p.c[1]] });
          else if (k === "y") ed.setPicture(id, { c: [p.c[0], v / f] });
          else if (k === "w" || k === "h") { if (v > 0) ed.setPicture(id, { [k]: v / f }); }
          else if (k === "ang") ed.setPicture(id, { ang: (v * Math.PI) / 180 });
          else if (k === "alpha") ed.setPicture(id, { alpha: Math.min(1, Math.max(0, v / 100)) });
        }
        this.renderPanel();
      });
    });
  }

  private textBox(ed: SketchEditor): string {
    const sel = ed.selection.size === 1 ? ed.sk.ents.find(e => e.id === [...ed.selection][0] && e.t === "text") as Extract<SkEnt, { t: "text" }> | undefined : undefined;
    if (ed.tool !== "text" && !sel) return "";
    const o = sel ? { text: sel.text, h: sel.h, font: sel.font ?? "sans", bold: !!sel.bold, italic: !!sel.italic, ang: sel.ang ?? 0 } : { ...ed.textOpts, ang: 0 };
    const f = UNITS[units.current].f;
    return `<div class="pm-sec pm-text"><h4>${esc(t("Text"))}</h4>`
      + `<label class="pm-field"><span>${esc(t("Text"))}</span><input type="text" data-tx="text" value="${esc(o.text)}" spellcheck="false" /></label>`
      + `<label class="pm-field"><span>${esc(t("Font"))}</span><select data-tx="font">${TEXT_FONTS.map(([k, l]) => `<option value="${k}"${o.font === k ? " selected" : ""}>${esc(t(l))}</option>`).join("")}</select></label>`
      + `<label class="chk pm-chk"><input type="checkbox" data-tx="bold"${o.bold ? " checked" : ""} />${esc(t("Bold"))}</label><label class="chk pm-chk"><input type="checkbox" data-tx="italic"${o.italic ? " checked" : ""} />${esc(t("Italic"))}</label>`
      + `<label class="pm-field"><span>${esc(t("Height"))}</span><span class="pm-in"><input type="text" inputmode="decimal" class="pm-n" data-tx="h" value="${trimNum(o.h * f, 4)}" /><span class="muted">${units.current}</span></span></label>`
      + (sel && !sel.along ? `<label class="pm-field"><span>${esc(t("Angle"))}</span><span class="pm-in"><input type="text" inputmode="decimal" class="pm-n" data-tx="ang" value="${trimNum((o.ang * 180) / Math.PI, 4)}" /><span class="muted">°</span></span></label>` : "")
      + (sel ? this.alongField(ed, sel) : "")
      + `<p class="pm-help muted">${esc(sel ? t("The height is that of a capital letter. Drag the text by its start point; dimension or relate that point like any other.") : t("Click in the sketch where the text starts (the left end of its baseline)."))}</p></div>`;
  }

  /**
   * Conics and equation curves (FR-SK-021): with the Equation curve tool, the equation to add; with one
   * conic or equation curve selected, its rho or its equation.
   */
  /** Gap list S4: the selected point, line, circle or arc's positions and sizes, typed to move it. */
  private entityBox(ed: SketchEditor): string {
    const pr = ed.entityProps();
    if (!pr) return "";
    const f = UNITS[units.current].f;
    const LABEL: Record<string, string> = { x: "X", y: "Y", x1: "Start X", y1: "Start Y", x2: "End X", y2: "End Y", len: "Length", ang: "Angle", cx: "Centre X", cy: "Centre Y", r: "Radius", sweep: "Arc angle" };
    const TITLE: Record<EntityProps["kind"], string> = { point: "Point", line: "Line", circle: "Circle", arc: "Arc" };
    // A model edge picked for a relation: it is named as such and its values are only read.
    const comp = ed.refOf(pr.id);
    const field = (k: string) => {
      const angle = k === "ang" || k === "sweep";
      const val = angle ? trimNum((pr.v[k] * 180) / Math.PI, 4) : trimNum(pr.v[k] * f, 4);
      const ro = k === "sweep" || comp != null;
      return `<label class="pm-field"><span>${esc(t(LABEL[k]))}</span><span class="pm-in"><input type="text" inputmode="decimal" class="pm-n" data-ep="${k}" value="${val}"${ro ? " readonly" : ""} /><span class="muted">${angle ? "°" : units.current}</span></span></label>`;
    };
    return `<div class="pm-sec pm-entprops"><h4>${esc(comp == null ? t(TITLE[pr.kind]) : comp ? pr.kind === "point" ? `${t("Point")} · ${comp}` : t("Edge of {comp}", { comp }) : t(pr.kind === "point" ? "Point" : "Edge"))}</h4>${Object.keys(pr.v).map(field).join("")}`
      + (comp != null ? "</div>" : `<p class="muted pm-help">${esc(t("Type a value to move it; relations and dimensions still hold."))}</p></div>`);
  }

  private bindEntityBox(pm: HTMLElement, ed: SketchEditor) {
    pm.querySelectorAll<HTMLInputElement>("[data-ep]").forEach(inp => inp.addEventListener("change", () => {
      const k = inp.dataset.ep!;
      const angle = k === "ang";
      let v: number;
      try { v = evaluate(inp.value, angle ? "angle" : "length", angle ? "deg" : units.current); }
      catch (err) { toast(t((err as Error).message), true); this.renderPanel(); return; }
      if (!ed.setEntityProp(k, v)) toast(t("It cannot go there: relations or dimensions hold it."), true);
      this.renderPanel();
      pm.querySelector<HTMLInputElement>(`[data-ep="${k}"]`)?.focus();
    }));
  }

  private curveBox(ed: SketchEditor): string {
    const one = ed.selection.size === 1 ? ed.sk.ents.find(e => e.id === [...ed.selection][0]) : undefined;
    const sel = one && one.t === "spline" && one.kind ? one : undefined;
    if (sel && (sel.kind === "conic" || sel.kind === "parabola")) {
      return `<div class="pm-sec pm-curve"><h4>${esc(t(sel.kind === "conic" ? "Conic" : "Parabola"))}</h4>`
        + `<label class="pm-field"><span>${esc(t("Rho"))}</span><input type="text" inputmode="decimal" class="pm-n" data-cq="rho" value="${trimNum(sel.kind === "parabola" ? 0.5 : sel.rho ?? 0.5, 4)}" /></label>`
        + `<p class="pm-help muted">${esc(t("Rho below 0.5 makes an ellipse, 0.5 a parabola, above 0.5 a hyperbola. Drag the ends or the top vertex to shape it."))}</p></div>`;
    }
    const eq = sel?.kind === "eqn" ? sel.eq : ed.tool === "eqn" ? ed.eqDraft : undefined;
    if (!eq) return "";
    const v = (k: string, label: string, val: string) => `<label class="pm-field"><span>${esc(label)}</span><input type="text" data-cq="${k}" value="${esc(val)}" spellcheck="false" translate="no" /></label>`;
    const xy = eq.mode === "xy";
    return `<div class="pm-sec pm-curve"><h4>${esc(t("Equation driven curve"))}</h4>`
      + `<label class="pm-field"><span>${esc(t("Type"))}</span><select data-cq="mode"><option value="xy"${xy ? " selected" : ""}>${esc(t("Explicit: y = f(x)"))}</option><option value="param"${xy ? "" : " selected"}>${esc(t("Parametric: x(t), y(t)"))}</option></select></label>`
      + (xy ? v("y", "y(x) =", eq.y) : v("x", "x(t) =", eq.x ?? "t") + v("y", "y(t) =", eq.y))
      + v("t0", xy ? t("From x") : t("From t"), eq.t0) + v("t1", xy ? t("To x") : t("To t"), eq.t1)
      + `<p class="pm-help muted">${esc(t("Lengths in millimetres, angles in radians; sin, cos, sqrt, ^ and pi work. The end points are fixed where the equation puts them."))}</p>`
      + (sel ? "" : `<div class="pm-actions"><button class="btn primary small" data-cq="add">${esc(t("Add curve"))}</button></div>`)
      + `</div>`;
  }

  private bindCurveBox(pm: HTMLElement, ed: SketchEditor) {
    const one = ed.selection.size === 1 ? ed.sk.ents.find(e => e.id === [...ed.selection][0]) : undefined;
    const sel = one && one.t === "spline" && one.kind ? one : undefined;
    const fields = () => {
      const eq = { ...(sel?.kind === "eqn" && sel.eq ? sel.eq : ed.eqDraft) };
      pm.querySelectorAll<HTMLInputElement | HTMLSelectElement>("[data-cq]").forEach(el => {
        const k = el.dataset.cq!;
        if (k === "mode") eq.mode = el.value === "param" ? "param" : "xy";
        else if (k === "x" || k === "y" || k === "t0" || k === "t1") eq[k] = el.value;
      });
      if (eq.mode === "param" && eq.x === undefined) eq.x = "t";
      if (eq.mode === "xy") delete eq.x;
      return eq;
    };
    pm.querySelectorAll<HTMLInputElement | HTMLSelectElement>("[data-cq]").forEach(el => {
      const k = el.dataset.cq!;
      if (k === "add") { el.addEventListener("click", () => { const err = ed.addEquation(fields()); if (err) toast(t(err), true); this.renderPanel(); }); return; }
      el.addEventListener("change", () => {
        if (k === "rho" && sel) {
          let r: number;
          try { r = evaluate(el.value, "number"); } catch (err) { toast(t((err as Error).message), true); return; }
          const err = ed.setCurve(sel.id, { rho: r });
          if (err) { el.setAttribute("aria-invalid", "true"); toast(t(err), true); return; }
          this.renderPanel();
          return;
        }
        const eq = fields();
        if (!sel) {
          // A new type starts from an example of it.
          if (k === "mode") Object.assign(eq, eq.mode === "param" ? { x: "10*cos(t)", y: "5*sin(t)", t0: "0", t1: "pi" } : { y: "x^2/40", t0: "-20", t1: "20" });
          ed.eqDraft = eq; if (k === "mode") this.renderPanel(); return;
        }
        const err = ed.setCurve(sel.id, { eq });
        if (err) { el.setAttribute("aria-invalid", "true"); toast(t(err), true); return; }
        this.renderPanel();
      });
    });
  }

  /** Text along a curve (FR-SK-020): pick a curve of the sketch for the baseline, and the side the letters stand on. */
  private alongField(ed: SketchEditor, sel: Extract<SkEnt, { t: "text" }>): string {
    const KINDS: Partial<Record<SkEnt["t"], string>> = { line: t("Line"), arc: t("Arc"), circle: t("Circle"), spline: t("Spline"), ellipse: t("Ellipse") };
    const seen = new Map<string, number>();
    const opts = ed.sk.ents.filter(e => KINDS[e.t]).map(e => { const n = (seen.get(e.t) ?? 0) + 1; seen.set(e.t, n); return `<option value="${e.id}"${sel.along === e.id ? " selected" : ""}>${esc(`${KINDS[e.t]} ${n}`)}</option>`; }).join("");
    return `<label class="pm-field"><span>${esc(t("Along curve"))}</span><select data-tx="along"><option value="">${esc(t("None"))}</option>${opts}</select></label>`
      + (sel.along ? `<label class="chk pm-chk"><input type="checkbox" data-tx="flip"${sel.flip ? " checked" : ""} />${esc(t("Flip side"))}</label>` : "");
  }

  private bindTextBox(pm: HTMLElement, ed: SketchEditor) {
    const sel = ed.selection.size === 1 ? ed.sk.ents.find(e => e.id === [...ed.selection][0] && e.t === "text") : undefined;
    pm.querySelectorAll<HTMLInputElement | HTMLSelectElement>("[data-tx]").forEach(el => el.addEventListener("change", () => {
      const k = el.dataset.tx!;
      let v: string | number | boolean = el instanceof HTMLInputElement && el.type === "checkbox" ? el.checked : el.value;
      if (k === "h" || k === "ang") {
        try { v = k === "h" ? evaluate(String(v), "length", units.current) : evaluate(String(v), "angle"); }
        catch (err) { el.setAttribute("aria-invalid", "true"); toast(t((err as Error).message), true); return; }
        if (k === "h" && !(v > 0)) { el.setAttribute("aria-invalid", "true"); toast(t("The value must be more than 0."), true); return; }
        el.removeAttribute("aria-invalid");
      }
      if (sel) void ed.setText(sel.id, { [k]: v }).then(() => this.renderPanel());
      else (ed.textOpts as Record<string, unknown>)[k] = v;
    }));
  }

  private checkUse: SketchUse = "region";
  private checkMemo: { key: string; use: SketchUse; res: CheckResult } | null = null;

  /** Check sketch for feature (FR-SK-073): pick what the sketch is for and list what stops it, each with Show. */
  private checkBox(ed: SketchEditor) {
    const m = this.checkMemo;
    const res = m && m.use === this.checkUse && m.key === JSON.stringify(ed.sk.ents) ? m.res : null;
    return `<div class="pm-sec pm-skchk"><h4>${esc(t("Check sketch for feature"))}</h4>`
      + `<div class="pm-check-row"><select data-a="chkuse" aria-label="${esc(t("Feature"))}">${SKETCH_USES.map(([k, l]) => `<option value="${k}"${k === this.checkUse ? " selected" : ""}>${esc(t(l))}</option>`).join("")}</select>`
      + `<button class="btn small" data-a="check">${esc(t("Check"))}</button></div>`
      + (res ? `<p class="pm-check-r ${res.ok ? "ok" : "bad"}" role="status">${res.ok ? "✓" : "⚠"} ${esc(t(res.summary.message, res.summary.params))}</p>`
        + (res.issues.length ? `<ul class="pm-rel-list pm-check-l">${res.issues.map(i => `<li><span>${esc(t(i.message, i.params))}</span>${i.ents.length ? `<button class="btn small" data-chk="${esc(i.ents.join(","))}">${esc(t("Show"))}</button>` : ""}</li>`).join("")}</ul>` : "")
        : "")
      + `</div>`;
  }

  /** Sketch pattern property panel (FR-SK-038): values preview live, ✓ adds the instances. */
  /** Convert Entities (as in other CAD apps): picked faces, edges, chains and sketch curves, a green preview, ✓ copies them in one step. */
  private renderConvertPanel(pm: HTMLElement, ed: SketchEditor) {
    const cv = ed.converting!;
    const chk = (k: string, on: boolean, label: string, help: string) => `<label class="chk pm-chk" title="${esc(t(help))}"><input type="checkbox" data-a="${k}"${on ? " checked" : ""} />${esc(t(label))}</label>`;
    const n = ed.convertCount();
    const rows = cv.items.map(it => `<li data-conv="${esc(it.key)}"><span>${esc(it.label)}</span><button type="button" class="pm-x" data-convx="${esc(it.key)}" aria-label="${esc(t("Remove {name} from the list", { name: it.label }))}">×</button></li>`).join("");
    const count = !cv.items.length ? t("Nothing picked yet")
      : n.endOn ? t("{n} curves to copy, {m} seen end-on left out", { n: n.curves, m: n.endOn })
      : t("{n} curves to copy", { n: n.curves });
    pm.innerHTML = okHead(t("Convert entities"), { okKey: "pok", cancelKey: "pcancel" })
      + `<p class="pm-help muted pm-ask">${esc(t("Click faces, edges or curves of other sketches. A face gives all its edges. Click a pick again to drop it. The curves are copied onto the sketch plane: a face off it lights up where it is, with dashes where its curves land."))}</p>`
      + `<fieldset class="pm-group"><legend>${esc(t("Entities to convert"))}</legend>`
      + (rows ? `<ul class="pm-convlist" translate="no">${rows}</ul>` : "")
      + `<p class="muted" data-v="convcount" role="status">${esc(count)}</p></fieldset>`
      + `<fieldset class="pm-group"><legend>${esc(t("Options"))}</legend>`
      + chk("cinner", ed.convertInner, "Inner loops", "A face also gives the edges of its holes")
      + chk("cchain", ed.convertChain, "Select chain", "An edge click takes every edge joined to it end to end")
      + chk("ccons", ed.forCons, "For construction", "The copies become construction geometry")
      + `</fieldset>`;
    pm.querySelectorAll<HTMLButtonElement>("[data-convx]").forEach(b => b.addEventListener("click", () => ed.dropConvert(b.dataset.convx!)));
    const box = (k: string) => pm.querySelector<HTMLInputElement>(`[data-a=${k}]`)!;
    box("cinner").addEventListener("change", e => ed.setConvertOption("inner", (e.target as HTMLInputElement).checked));
    box("cchain").addEventListener("change", e => ed.setConvertOption("chain", (e.target as HTMLInputElement).checked));
    box("ccons").addEventListener("change", e => ed.setForCons((e.target as HTMLInputElement).checked));
    pm.querySelector("[data-a=pok]")!.addEventListener("click", () => { ed.convertOk(); this.renderBar(); this.renderPanel(); });
    pm.querySelector("[data-a=pcancel]")!.addEventListener("click", () => { ed.convertCancel(); this.renderBar(); this.renderPanel(); });
  }

  /** Offset entities: curves picked, distance and side with the preview following, ✓ makes the copies in one step. */
  private renderOffsetPanel(pm: HTMLElement, ed: SketchEditor) {
    const chk = (k: string, on: boolean, label: string, help = "") => `<label class="chk pm-chk"${help ? ` title="${esc(t(help))}"` : ""}><input type="checkbox" data-a="${k}"${on ? " checked" : ""} />${esc(t(label))}</label>`;
    const name = (r: ReturnType<SketchEditor["offsetRows"]>[number]) => r.n > 1 ? t(r.closed ? "Closed chain, {n} curves" : "Open chain, {n} curves", { n: r.n }) : t(r.t === "circle" ? "Circle" : r.t === "arc" ? "Arc" : "Line");
    const list = ed.offsetRows(), rows = list.map(r => `<li data-off="${esc(r.id)}"><span>${esc(name(r))}</span><button type="button" class="pm-x" data-offx="${esc(r.id)}" aria-label="${esc(t("Remove {name} from the list", { name: name(r) }))}">×</button></li>`).join("");
    pm.innerHTML = okHead(t("Offset entities"), { okKey: "pok", cancelKey: "pcancel" })
      + `<p class="pm-help muted pm-ask">${esc(t("Click the curves, then the side they go to."))}</p>`
      + `<fieldset class="pm-group"><legend>${esc(t("Curves"))}</legend>`
      + (rows ? `<ul class="pm-convlist" translate="no">${rows}</ul>` : `<p class="muted" data-v="offnone">${esc(t("Nothing picked yet"))}</p>`)
      + chk("ochain", ed.offsetting!.chain, "Select chain", "A click takes every line and arc joined to the curve end to end") + `</fieldset>`
      + `<fieldset class="pm-group"><legend>${esc(t("Size and side"))}</legend>`
      + `<label class="pm-field"><span>${esc(t("Distance"))}</span><span class="pm-in"><input type="text" inputmode="decimal" class="pm-n" data-a="od" aria-describedby="off-why" value="${trimNum(ed.offsetDist * UNITS[units.current].f, 4)}" /><span class="muted">${units.current}</span></span></label>`
      + `<p class="pm-err" id="off-why" data-v="offwhy" role="alert" hidden></p>`
      + (ed.offsetBoth ? "" : `<button type="button" class="btn small" data-a="orev"${list.length ? "" : ` disabled title="${esc(t("Pick a curve first."))}"`}>${esc(t("Reverse"))}</button>`)
      + chk("oboth", ed.offsetBoth, "Both sides")
      + (ed.offsetBoth ? `<label class="pm-field"><span>${esc(t("Cap ends"))}</span><select data-a="ocap">${(["none", "arc", "line"] as const).map(k => `<option value="${k}"${ed.offsetCap === k ? " selected" : ""}>${esc(t(k === "none" ? "None" : k === "arc" ? "Arcs" : "Lines"))}</option>`).join("")}</select></label>` : "")
      + `</fieldset><fieldset class="pm-group"><legend>${esc(t("Options"))}</legend>`
      + chk("olink", ed.offsetLink, "Follow the source (offset relations)")
      + chk("ocons", ed.forCons, "For construction", "The copies become construction geometry") + `</fieldset>`;
    const q = <T extends HTMLElement>(k: string) => pm.querySelector<T>(`[data-a=${k}]`);
    const on = (k: string, set: (v: boolean) => void) => q<HTMLInputElement>(k)!.addEventListener("change", e => set((e.target as HTMLInputElement).checked));
    const dist = q<HTMLInputElement>("od")!, why = pm.querySelector<HTMLElement>("[data-v=offwhy]")!;
    // The reason stands under the distance: a value that is no length, else what the picked curves say.
    let bad = "";
    const say = () => {
      if (!pm.contains(why)) return;
      const text = bad || (ed.offsetting?.why ? t(ed.offsetting.why) : "");
      why.hidden = !text;
      why.textContent = text && `⚠ ${text}`;
      if (text) dist.setAttribute("aria-invalid", "true"); else dist.removeAttribute("aria-invalid");
    };
    ed.onOffsetWhy = say;
    const read = () => {
      try { const v = evaluate(dist.value, "length", units.current); if (!(v > 0)) throw new ExprError("The value must be more than 0."); bad = ""; ed.offsetDist = v; }
      catch (err) { bad = t((err as ExprError).key ?? String(err), (err as ExprError).params); }
      say();
      return !bad;
    };
    const ok = () => { if (read() && ed.offsetOk()) { this.renderBar(); this.renderPanel(); } };
    // The preview follows each key; a value half typed is not called wrong before the field is left.
    dist.addEventListener("input", () => { try { const v = evaluate(dist.value, "length", units.current); if (v > 0) { bad = ""; ed.offsetDist = v; ed.offsetRefresh(); say(); } } catch { /* still being typed */ } });
    dist.addEventListener("change", () => { if (read()) ed.offsetRefresh(); });
    dist.addEventListener("keydown", e => {
      if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); if (list.length) ok(); else read(); }
      else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); dist.value = trimNum(ed.offsetDist * UNITS[units.current].f, 4); bad = ""; say(); dist.blur(); }
    });
    pm.querySelectorAll<HTMLElement>("[data-offx]").forEach(b => b.addEventListener("click", () => ed.offsetRemove(b.dataset.offx!)));
    on("ochain", v => ed.setOffsetChain(v));
    on("oboth", v => { ed.offsetBoth = v; ed.offsetRefresh(); this.renderPanel(); });
    on("olink", v => { ed.offsetLink = v; });
    on("ocons", v => ed.setForCons(v));
    q("orev")?.addEventListener("click", () => ed.offsetReverse());
    q<HTMLSelectElement>("ocap")?.addEventListener("change", e => { ed.offsetCap = (e.target as HTMLSelectElement).value as typeof ed.offsetCap; ed.offsetRefresh(); });
    q("pok")!.addEventListener("click", ok);
    q("pcancel")!.addEventListener("click", () => { ed.offsetCancel(); this.renderBar(); this.renderPanel(); });
    say();
  }

  private renderPatternPanel(pm: HTMLElement, ed: SketchEditor) {
    const p = ed.pattern!;
    const f = UNITS[units.current].f, u = units.current;
    const len = (k: string, label: string, v: number) => `<label class="pm-field"><span>${esc(label)}</span><span class="pm-in"><input type="text" inputmode="decimal" class="pm-n" data-p="${k}" data-q="length" value="${trimNum(v * f, 6)}" /><span class="muted">${u}</span></span></label>`;
    const ang = (k: string, label: string, v: number) => `<label class="pm-field"><span>${esc(label)}</span><span class="pm-in"><input type="text" inputmode="decimal" class="pm-n" data-p="${k}" data-q="angle" value="${trimNum((v * 180) / Math.PI, 4)}" /><span class="muted">°</span></span></label>`;
    const cnt = (k: string, label: string, v: number) => `<label class="pm-field"><span>${esc(label)}</span><input type="text" inputmode="numeric" class="pm-n" data-p="${k}" data-q="count" value="${v}" /></label>`;
    const group = (legend: string, inner: string) => `<fieldset class="pm-group"><legend>${esc(legend)}</legend>${inner}</fieldset>`;
    const chkP = (k: string, on: boolean, label: string) => `<label class="chk pm-chk"><input type="checkbox" data-p="${k}"${on ? " checked" : ""} />${esc(label)}</label>`;
    const centre = (c: [number, number]) => len("cx", t("Centre X"), c[0]) + len("cy", t("Centre Y"), c[1]);
    const opts = (copy: boolean, keep: boolean) => group(t("Options"), chkP("copy", copy, t("Copy")) + (copy ? "" : chkP("keep", keep, t("Keep relations"))));
    const n = ed.patternCount(), got = n ? t("{n} picked", { n }) : t("None");
    const box = (focus: "items" | "axis", label: string, value: string, on: boolean) => `<div class="pm-field"><span>${esc(label)}</span><button class="pm-box${on ? " focus" : ""}" data-pf="${focus}" aria-label="${esc(label)}: ${esc(value)}" aria-pressed="${on}">${esc(value)}</button></div>`;
    const picks = p.kind === "mirror"
      ? group(t("Selection"), (p.dyn ? "" : box("items", t("Entities to mirror"), got, p.focus === "items")) + box("axis", t("Mirror about"), p.axis ? t("Line picked") : t("None"), p.focus === "axis"))
      : `<p class="pm-field"><span>${esc(t(p.kind === "stretch" ? "Points to move" : "Entities"))}</span><span data-v="pcount">${esc(got)}</span></p>`;
    const body = p.kind === "mirror" ? "" : p.kind === "linear"
      ? group(t("Direction 1"), len("d", t("Spacing"), p.d) + cnt("n", t("Instances"), p.n) + ang("angle", t("Angle"), p.angle))
        + group(t("Direction 2"), len("d2", t("Spacing"), p.d2) + cnt("n2", t("Instances"), p.n2) + ang("angle2", t("Angle"), p.angle2))
      : p.kind === "circular" ? group(t("Parameters"), centre(p.c) + cnt("n", t("Instances"), p.n) + ang("total", t("Total angle"), p.total) + chkP("equal", p.equal, t("Equal spacing")))
      : p.kind === "move" ? group(t("Parameters"), len("dx", t("Delta X"), p.dx) + len("dy", t("Delta Y"), p.dy)) + opts(p.copy, p.keep)
      : p.kind === "stretch" ? group(t("Parameters"), len("dx", t("Delta X"), p.dx) + len("dy", t("Delta Y"), p.dy))
      : p.kind === "rotate" ? group(t("Parameters"), centre(p.c) + ang("angle", t("Angle"), p.angle)) + opts(p.copy, p.keep)
      : group(t("Parameters"), centre(p.c) + `<label class="pm-field"><span>${esc(t("Scale factor"))}</span><input type="text" inputmode="decimal" class="pm-n" data-p="k" data-q="factor" value="${trimNum(p.k, 6)}" /></label>`) + opts(p.copy, p.keep);
    const titles = { linear: "Linear sketch pattern", circular: "Circular sketch pattern", move: "Move entities", rotate: "Rotate entities", scale: "Scale entities", stretch: "Stretch entities", mirror: p.kind === "mirror" && p.dyn ? "Dynamic mirror" : "Mirror entities" } as const;
    const help = p.kind === "linear" || p.kind === "circular" ? "The green preview shows the instances. Copies keep equal relations to the selected entities."
      : p.kind === "mirror" ? (p.dyn ? "Click the line; what you draw next gets its mirror image at once." : "Copies stay symmetric to the originals about the line.")
      : p.kind === "stretch" ? "The selected points move; lines and arcs ending on them stretch. Dimensions across the stretch take the new sizes."
      : "The green preview shows where the entities go.";
    pm.innerHTML = okHead(t(titles[p.kind]), { okKey: "pok", cancelKey: "pcancel" })
      + `<p class="pm-help muted">${esc(t(help))}</p>`
      + picks + body;
    pm.querySelectorAll<HTMLInputElement>("[data-p]").forEach(inp => inp.addEventListener("change", () => {
      const k = inp.dataset.p!, q = inp.dataset.q;
      const pp = ed.pattern as unknown as Record<string, unknown> & { c?: [number, number] };
      if (!pp) return;
      try {
        if (inp.type === "checkbox") { pp[k] = inp.checked; if (k === "copy") { ed.render(); this.renderPanel(); return; } }
        else if (q === "factor") { const v = evaluate(inp.value, "number"); if (!(v > 1e-6)) throw new ExprError("The value must be more than 0."); pp.k = v; }
        else if (q === "count") {
          const n = Math.round(+inp.value);
          if (!(n >= 1 && n <= 500) || (k === "n" && n < 2 && p.kind === "circular")) throw new ExprError("Instances must be a whole number from 1 to 500.");
          pp[k] = n;
        } else {
          const v = q === "angle" ? evaluate(inp.value, "angle", "deg") : evaluate(inp.value, "length", units.current);
          if (k === "cx" || k === "cy") pp.c![k === "cx" ? 0 : 1] = v;
          else if (k === "d" || k === "d2") { if (!(Math.abs(v) > 1e-9)) throw new ExprError("The value must be more than 0."); pp[k] = v; }
          else pp[k] = v;
        }
      } catch (err) { toast(t((err as Error).message), true); this.renderPanel(); return; }
      ed.render();
    }));
    pm.querySelectorAll<HTMLElement>("[data-pf]").forEach(b => b.addEventListener("click", () => { if (ed.pattern?.kind === "mirror") { ed.pattern.focus = b.dataset.pf as "items" | "axis"; ed.statusHint(); this.renderPanel(); } }));
    pm.querySelector("[data-a=pok]")!.addEventListener("click", () => { ed.patternOk(); this.renderPanel(); });
    pm.querySelector("[data-a=pcancel]")!.addEventListener("click", () => { ed.cancelPattern(); this.renderPanel(); });
  }

  private assistMemo: { key: string; sets: string[][] } | null = null;

  /** Sketch assistant (FR-SLV-009): ways out of an over-defined sketch, each shown on the sketch first or applied at once. */
  private assistant(ed: SketchEditor) {
    const sk = ed.sk;
    if (ed.info.status === "ok") {
      // Solves, but some driving dimensions add nothing: over defined all the same, as other CAD apps say.
      if (!ed.info.over.length) return "";
      return `<div class="pm-sec pm-assist"><h4>${esc(t("Sketch assistant"))}</h4><p class="muted">${esc(t("These dimensions add nothing the sketch does not already say. Make them driven (a reference) or delete them:"))}</p><ul class="pm-rel-list">`
        + ed.info.over.map(id => `<li><span translate="no">${esc(sk.dims.find(d => d.id === id)?.name ?? id)}</span><span><button class="btn small" data-fixshow="${id}">${esc(t("Show"))}</button> <button class="btn small" data-mkdriven="${id}">${esc(t("Make driven"))}</button> <button class="btn small" data-fixapply="${id}">${esc(t("Delete"))}</button></span></li>`).join("")
        + `</ul></div>`;
    }
    const key = JSON.stringify([sk.ents, sk.rels, sk.dims]);
    if (this.assistMemo?.key !== key) this.assistMemo = { key, sets: repairs(sk) };
    const sets = this.assistMemo.sets;
    const name = (id: string) => { const r = sk.rels.find(x => x.id === id); if (r) return t(relName(r)); return sk.dims.find(x => x.id === id)?.name ?? id; };
    const sel = ed.selection;
    return `<div class="pm-sec pm-assist"><h4>${esc(t("Sketch assistant"))}</h4>`
      + (sets.length ? `<p class="muted">${esc(t("The sketch is over-defined. Deleting one of these makes it solve again:"))}</p><ul class="pm-rel-list">`
        + sets.map(s => `<li${s.every(id => sel.has(id)) && sel.size === s.length ? ' class="pm-on"' : ""}><span translate="no">${esc(s.map(name).join(" + "))}</span><span><button class="btn small" data-fixshow="${s.join(",")}">${esc(t("Show"))}</button> <button class="btn small" data-fixapply="${s.join(",")}">${esc(t("Delete"))}</button></span></li>`).join("") + `</ul>`
        : `<p class="muted">${esc(t("No single relation or dimension fixes it. Delete the ones marked conflicting until the sketch solves."))}</p>`)
      + `</div>`;
  }

  /** All relations of the sketch with their state (FR-SK-055): select or delete each. */
  /** Property panel groups for helix, sweep and loft (FRS 9.9). */
  private p3Panel(f: HelixFeature | SweepFeature | LoftFeature | RibFeature | SplitFeature | CurveFeature | SweepSurfFeature, sketches: SketchFeature[], group: (legend: string, inner: string) => string,
    numField: (key: string, label: string, n: Num, q: "length" | "angle") => string, chk: (k: string, on: boolean | undefined, label: string) => string): { title: string; body: string } {
    const opt = (v: string, l: string, cur: string) => `<option value="${esc(v)}"${v === cur ? " selected" : ""} translate="no">${esc(l)}</option>`;
    const skOpts = (list: SketchFeature[], cur: string, none?: string) => (none != null ? opt("", none, cur) : "") + list.map(s => opt(s.id, featureLabel(s.name), cur)).join("");
    const sel = (k: string, label: string, inner: string) => `<label class="pm-field"><span>${esc(label)}</span><select data-k="${k}">${inner}</select></label>`;
    if (f.type === "helix") {
      const withCircle = sketches.filter(s => s.ents.some(e => e.t === "circle"));
      const modes: [HelixFeature["mode"], string][] = [["pitchRev", t("Pitch and revolution")], ["heightRev", t("Height and revolution")], ["heightPitch", t("Height and pitch")]];
      const fields = f.mode === "pitchRev" ? numField("pitch", t("Pitch"), f.pitch, "length") + this.countField("revs", t("Revolutions"), f.revs)
        : f.mode === "heightRev" ? numField("height", t("Height"), f.height, "length") + this.countField("revs", t("Revolutions"), f.revs)
        : numField("height", t("Height"), f.height, "length") + numField("pitch", t("Pitch"), f.pitch, "length");
      const u = UNITS[this.doc.units.length], cell = (n: Num, key: string, label: string, i: number) => `<td><input type="text" inputmode="decimal" class="pm-n" data-num="vpitch.${i}.${key}" data-q="length" value="${esc(n.expr ?? trimNum(n.v * u.f, 6))}" aria-label="${esc(label)} ${i + 1}" spellcheck="false"${key === "h" && i === 0 ? " disabled" : ""} /></td>`;
      const table = f.vpitch ? `<table class="pm-pts"><thead><tr><th>${esc(t("Height"))}</th><th>${esc(t("Pitch"))}</th><th>${esc(t("Diameter"))}</th><th></th></tr></thead><tbody>${f.vpitch.map((r, i) => `<tr>${cell(r.h, "h", t("Height"), i)}${cell(r.p, "p", t("Pitch"), i)}${cell(r.d, "d", t("Diameter"), i)}<td>${f.vpitch!.length > 2 ? `<button class="icon" data-vpdel="${i}" title="${esc(t("Remove"))}" aria-label="${esc(t("Remove"))} ${i + 1}">✕</button>` : ""}</td></tr>`).join("")}</tbody></table><button class="btn small" data-vpadd="1">${esc(t("Add row"))}</button>` : "";
      const params = f.vpitch ? table + chk("reverse", f.reverse, t("Reverse direction")) + numField("start", t("Start angle"), f.start ?? { v: 0 }, "angle") + chk("cw", f.cw, t("Clockwise"))
        : fields + chk("reverse", f.reverse, t("Reverse direction")) + numField("start", t("Start angle"), f.start ?? { v: 0 }, "angle") + chk("cw", f.cw, t("Clockwise"));
      return { title: t("Helix/Spiral"), body: group(t("Defined by"), sel("hsketch", t("Sketch with a circle"), skOpts(withCircle, f.sketch)) + (f.vpitch ? "" : sel("mode", t("Type"), modes.map(([v, l]) => `<option value="${v}"${v === f.mode ? " selected" : ""}>${esc(l)}</option>`).join(""))) + chk("vpitchOn", !!f.vpitch, t("Variable pitch")))
        + group(t("Parameters"), params)
        + (f.vpitch ? "" : group(t("Taper helix"), chk("taperOn", !!f.taper, t("Taper helix")) + (f.taper ? numField("taper", t("Angle"), f.taper, "angle") : "")))
        + `<p class="pm-help muted">${esc(t("The helix starts on the sketch's circle and runs along the sketch normal. Use it as a sweep path for springs and threads."))}</p>` };
    }
    if (f.type === "split") {
      const withCurves = sketches.filter(s => s.ents.some(e => !e.cons && e.t !== "point") || s.id === f.sketch);
      return { title: t("Split Line"), body: group(t("Sketch to project"), sel("sketch", t("Sketch"), skOpts(withCurves, f.sketch, f.sketch ? undefined : t("None"))))
        + group(t("Faces to split"), `<p class="pm-count">${esc(f.faces.length ? t("{n} face|{n} faces", { n: f.faces.length }) : t("All faces it crosses"))}</p>`
          + (f.faces.length ? `<button class="btn small" data-k="clearFaces">${esc(t("Clear faces"))}</button>` : ""))
        + `<p class="pm-help muted">${esc(t("The sketch is projected along its normal, both ways. Click faces to split only those; the body keeps its shape."))}</p>` };
    }
    if (f.type === "rib") {
      const open = sketches.filter(s => sketchOpenOk(s) || s.id === f.sketch);
      const o = (v: string, l: string, cur: string) => `<option value="${v}"${v === cur ? " selected" : ""}>${esc(l)}</option>`;
      return { title: t("Rib"), body: group(t("Parameters"), sel("sketch", t("Sketch"), skOpts(open, f.sketch, f.sketch ? undefined : t("None")))
        + sel("side", t("Thickness"), o("one", t("First side"), f.side) + o("mid", t("Both sides"), f.side) + o("other", t("Second side"), f.side))
        + numField("thickness", t("Rib thickness"), f.thickness, "length")
        + sel("dir", t("Extrusion direction"), o("parallel", t("Parallel to sketch"), f.dir) + o("normal", t("Normal to sketch"), f.dir))
        + chk("flip", f.flip, t("Flip material side")))
        + (f.dir === "normal" ? group(t("Draft"), chk("ribDraft", !!f.draft, t("Draft on")) + (f.draft ? numField("draft", t("Draft angle"), f.draft, "angle") + chk("draftOut", f.draftOut, t("Draft outward")) : "")) : "")
        + `<p class="pm-help muted">${esc(t("Sketch an open line or arc chain beside the part: the rib runs from it to the body, which closes it. Parallel grows it in the sketch plane, Normal along the sketch normal."))}</p>` };
    }
    if (f.type === "curve") return this.curvePanel(f, sketches, group, chk, sel, skOpts);
    const orient = (o: "follow" | "normal" | undefined) => sel("orient", t("Profile orientation"), `<option value="follow"${o === "normal" ? "" : " selected"}>${esc(t("Follow path"))}</option><option value="normal"${o === "normal" ? " selected" : ""}>${esc(t("Keep normal constant"))}</option>`);
    if (f.type === "sweep" || f.type === "sweepsurf") {
      const at = this.mode.kind === "feature" ? this.mode.index : this.doc.features.length;
      const curves = this.doc.features.slice(0, at).filter(g => g.type === "helix" || g.type === "curve" || g.type === "sketch3d");
      const closed = sketches.filter(sketchProfileOk);
      const pathCur = f.path ? pathKey(f.path) : "";
      const paths = opt("", t("None"), pathCur) + curves.map(h => opt(`${h.type === "helix" ? "h" : "c"}:${h.id}`, featureLabel(h.name), pathCur)).join("") + sketches.filter(s => s.id !== f.profile).map(s => opt(`s:${s.id}`, featureLabel(s.name), pathCur)).join("");
      if (f.type === "sweepsurf") {
        const chains = sketches.filter(s => !sketchPath(s).error || s.id === f.profile);
        return { title: t("Swept Surface"), body: group(t("Profile and path"), sel("swProfile", t("Profile sketch"), skOpts(chains, f.profile, f.profile ? undefined : t("None"))) + sel("swPath", t("Path"), paths))
          + group(t("Options"), orient(f.orient))
          + `<p class="pm-help muted">${esc(t("The profile's curves, open or closed, move along the path into an open surface."))}</p>` };
      }
      return { title: f.op === "cut" ? t("Cut-Sweep") : t("Sweep"), body: group(t("Profile and path"),
        `<label class="pm-field"><span>${esc(t("Profile"))}</span><select data-k="profileKind"><option value="sketch"${f.circular ? "" : " selected"}>${esc(t("Sketch profile"))}</option><option value="circular"${f.circular ? " selected" : ""}>${esc(t("Circular profile"))}</option></select></label>`
        + (f.circular ? numField("circular", t("Diameter"), f.circular, "length") : sel("swProfile", t("Profile sketch"), skOpts(closed, f.profile ?? "", t("None"))))
        + sel("swPath", t("Path"), paths))
        + group(t("Guide curve"), sel("swGuide", t("Guide curve"), opt("", t("None"), f.guide ? pathKey(f.guide) : "") + curves.map(h => opt(`${h.type === "helix" ? "h" : "c"}:${h.id}`, featureLabel(h.name), f.guide ? pathKey(f.guide) : "")).join("") + sketches.filter(s => s.id !== f.profile && (!f.path || !("sketch" in f.path) || s.id !== f.path.sketch)).map(s => opt(`s:${s.id}`, featureLabel(s.name), f.guide ? pathKey(f.guide) : "")).join(""))
          + (f.guide ? `<p class="pm-help muted">${esc(t("The profile grows, shrinks and turns so that its edge keeps touching the guide curve. Start the guide on the profile."))}</p>` : ""))
        + (f.circular ? "" : group(t("Start and End Tangency"), `<label class="pm-field"><span>${esc(t("Start tangency"))}</span><select data-k="startTan"><option value=""${f.startTangent ? "" : " selected"}>${esc(t("None"))}</option><option value="path"${f.startTangent ? " selected" : ""}>${esc(t("Path tangent"))}</option></select></label>`
          + (f.startTangent ? `<p class="pm-help muted">${esc(t("The profile is turned square to the path where the path starts."))}</p>` : "")
          + `<label class="pm-field"><span>${esc(t("End tangency"))}</span><select data-k="endTan"><option value=""${f.endTangent ? "" : " selected"}>${esc(t("None"))}</option><option value="path"${f.endTangent ? " selected" : ""}>${esc(t("Path tangent"))}</option></select></label>`
          + (f.endTangent ? `<p class="pm-help muted">${esc(t("The sweep ends with the profile square to the path. Not with a guide curve or a closed path."))}</p>` : "")))
        + group(t("Options"), (f.guide ? "" : orient(f.orient)) + (f.guide || f.orient === "normal" ? "" : chk("twistOn", !!f.twist, t("Twist along path")) + (f.twist ? numField("twist", t("Twist angle"), f.twist, "angle") : ""))
          + (f.op === "boss" && this.last?.data ? chk("merge", f.merge !== false, t("Merge result")) : ""))
        + `<p class="pm-help muted">${esc(t("The profile moves along the path. A circular profile needs no sketch: it is centred on the start of the path, square to it."))}</p>` };
    }
    const closed = sketches.filter(sketchProfileOk);
    if (f.boundary) {
      // Boundary Boss/Cut (FRS 2.3): Direction 1 = profiles, Direction 2 = curves crossing every one of them.
      const at = this.mode.kind === "feature" ? this.mode.index : this.doc.features.length;
      const curves = this.doc.features.slice(0, at).filter(g => g.type === "curve" || g.type === "sketch3d");
      const gs = f.guides ?? [];
      const opts = (cur: string, none: string) => opt("", none, cur) + curves.map(h => opt(`c:${h.id}`, featureLabel(h.name), cur)).join("")
        + sketches.filter(s => !f.profiles.includes(s.id) && !sketchProfileOk(s)).map(s => opt(`s:${s.id}`, featureLabel(s.name), cur)).join("");
      return { title: f.op === "cut" ? t("Boundary Cut") : t("Boundary Boss/Base"),
        body: group(t("Direction 1"), f.profiles.map((id, i) => sel(`lp${i}`, `${t("Profile")} ${i + 1}`, skOpts(closed, id, t("Remove")))).join("")
          + sel(`lp${f.profiles.length}`, t("Add profile"), skOpts(closed.filter(s => !f.profiles.includes(s.id)), "", "—"))
          + `<p class="pm-help muted">${esc(t("Closed profiles, joined in this order."))}</p>`)
        + group(t("Direction 2"), gs.map((g, i) => sel(`lg${i}`, `${t("Direction 2 curve")} ${i + 1}`, opts(pathKey(g), t("Remove")))).join("")
          + sel(`lg${gs.length}`, t("Add curve"), opts("", "—"))
          + `<p class="pm-help muted">${esc(t("Each curve runs from the first profile to the last through a point of every one. Between two curves the surface follows both directions; with fewer than two it lofts."))}</p>`)
        + (f.op === "boss" && this.last?.data ? group(t("Options"), chk("merge", f.merge !== false, t("Merge result"))) : "") };
    }
    const rows = f.profiles.map((id, i) => sel(`lp${i}`, `${t("Profile")} ${i + 1}`, skOpts(closed, id, t("Remove")))).join("")
      + sel(`lp${f.profiles.length}`, t("Add profile"), skOpts(closed.filter(s => !f.profiles.includes(s.id)), "", "—"));
    return { title: f.op === "cut" ? t("Cut-Loft") : t("Loft"), body: group(t("Profiles"), rows + `<p class="pm-help muted">${esc(t("Profiles are joined in this order. Each is one closed region, usually on parallel planes."))}</p>`)
      + group(t("Centerline"), (() => {
        const at = this.mode.kind === "feature" ? this.mode.index : this.doc.features.length;
        const curves = this.doc.features.slice(0, at).filter(g => g.type === "helix" || g.type === "curve" || g.type === "sketch3d");
        const cur = f.centerline ? pathKey(f.centerline) : "";
        return sel("lcPath", t("Centerline"), opt("", t("None"), cur) + curves.map(h => opt(`${h.type === "helix" ? "h" : "c"}:${h.id}`, featureLabel(h.name), cur)).join("") + sketches.filter(s => !f.profiles.includes(s.id) && !sketchProfileOk(s)).map(s => opt(`s:${s.id}`, featureLabel(s.name), cur)).join(""))
          + (f.centerline ? `<p class="pm-help muted">${esc(t("The loft follows the centreline between its profiles. Each profile should sit across it, in its order."))}</p>` : "");
      })())
      + (f.centerline || f.profiles.length < 2 ? "" : group(t("Connectors"), f.profiles.map((id, i) => {
        const sk = sketches.find(x => x.id === id);
        const cur = f.connectors?.[i] ?? "";
        const pts = (sk?.ents ?? []).filter(e => e.t === "point" && sk!.ents.some(c => c.t === "line" && !c.cons && (c.a === e.id || c.b === e.id)));
        return sel(`lc${i}`, `${t("Start point")} ${i + 1}`, opt("", t("Automatic"), cur) + pts.map(e => e.t === "point" ? `<option value="${esc(e.id)}"${e.id === cur ? " selected" : ""}>(${esc(trimNum(e.x, 2))}, ${esc(trimNum(e.y, 2))})</option>` : "").join(""));
      }).join("") + `<p class="pm-help muted">${esc(t("The loft joins the start points of the profiles. Pick matching corners to stop it twisting."))}</p>`))
      + (f.centerline ? "" : group(t("Guide curves"), (() => {
        const at = this.mode.kind === "feature" ? this.mode.index : this.doc.features.length;
        const curves = this.doc.features.slice(0, at).filter(g => g.type === "curve" || g.type === "sketch3d");
        const gs = f.guides ?? [];
        const opts = (cur: string, none: string) => opt("", none, cur) + curves.map(h => opt(`c:${h.id}`, featureLabel(h.name), cur)).join("")
          + sketches.filter(s => !f.profiles.includes(s.id) && !sketchProfileOk(s)).map(s => opt(`s:${s.id}`, featureLabel(s.name), cur)).join("");
        return gs.map((g, i) => sel(`lg${i}`, `${t("Guide curve")} ${i + 1}`, opts(pathKey(g), t("Remove")))).join("")
          + sel(`lg${gs.length}`, t("Add guide curve"), opts("", "—"))
          + `<p class="pm-help muted">${esc(t("Each guide touches every profile. The loft's sections grow and shrink so that they pass through the guides."))}</p>`;
      })()))
      + (f.centerline || f.ruled || f.close || f.guides?.length ? "" : group(t("Start/End Constraints"), (["start", "end"] as const).map(w => {
        const on = w === "start" ? !!f.startNormal : !!f.endNormal, len = (w === "start" ? f.startLen : f.endLen) ?? 1;
        return sel(`${w}C`, w === "start" ? t("Start constraint") : t("End constraint"), `<option value="none"${on ? "" : " selected"}>${esc(t("None"))}</option><option value="normal"${on ? " selected" : ""}>${esc(t("Normal to profile"))}</option>`)
          + (on ? `<label class="pm-field"><span>${esc(t("Tangent length"))}</span><input type="text" inputmode="decimal" data-k="${w}Len" value="${esc(trimNum(len, 3))}" spellcheck="false" /></label>` : "");
      }).join("")))
      + (f.centerline || f.guides?.length ? "" : group(t("Options"), chk("ruled", f.ruled, t("Straight sections (ruled)")) + (f.profiles.length >= 3 ? chk("close", f.close, t("Close loft")) : "")
        + (f.op === "boss" && this.last?.data ? chk("merge", f.merge !== false, t("Merge result")) : ""))) };
  }

  /** 3D sketch editing state (view-only): tool, sketch plane, the chain's last point, the spline being drawn, selection. */
  private sk3: { id: string; tool: "line" | "spline" | "arc" | "convert" | null; plane: "XY" | "YZ" | "ZX"; anchor: string | null; spline: string | null; sel: string[]; /** Arc tool: the end point clicked after the start, waiting for the point the arc passes through. */ arcEnd?: string | null } = { id: "", tool: null, plane: "XY", anchor: null, spline: null, sel: [] };
  private s3(f: Sketch3dFeature) {
    if (this.sk3.id !== f.id) this.sk3 = { id: f.id, tool: f.segs.length ? null : "line", plane: "XY", anchor: null, spline: null, sel: [] };
    return this.sk3;
  }

  /** A change to the 3D sketch, then a solve; a change that leaves the relations unsolvable is undone (FR-SK-080). */
  private change3d(f: Sketch3dFeature, fn: () => void) {
    const before = JSON.stringify({ pts: f.pts, segs: f.segs, rels: f.rels, dims: f.dims });
    fn();
    // A sketch fillet whose corner is gone (a line deleted, a third one drawn from it) goes with it.
    const lost = f.dims.filter(d => d.t === "fillet" && !filletCorner(f, d.e[0]));
    if (lost.length) f.dims = f.dims.filter(d => !lost.includes(d));
    const r = solve3d(f);
    if (!r.ok) {
      Object.assign(f, JSON.parse(before));
      toast(t(r.fillet ?? "The relations and dimensions conflict; the change was undone."), true);
    } else {
      for (const p of f.pts) p.p = r.pts[p.id];
      if (lost.length) toast(t("The fillet at {p} was removed: its corner is no longer two lines.|The fillets at {p} were removed: their corners are no longer two lines.", { n: lost.length, p: lost.map(d => `P${f.pts.findIndex(q => q.id === d.e[0]) + 1}`).join(", ") }));
    }
    const s3 = this.s3(f);
    s3.sel = s3.sel.filter(id => f.pts.some(p => p.id === id) || f.segs.some(g => g.id === id));
    this.renderPanel();
    this.draftChanged();
  }

  /** Where a click in the view puts a 3D sketch point: an existing point, a snap point, a face, else the sketch plane through the last point. */
  private click3d(e: PointerEvent, f: Sketch3dFeature): { id?: string; p?: V3; at?: { sketch: string; pt: string }; axis?: "alongX" | "alongY" | "alongZ"; model?: Omit<Sk3Rel, "id" | "e"> } | null {
    const v = this.host.viewer, r = v.renderer.domElement.getBoundingClientRect();
    const scr = (p: V3) => { const q = new THREE.Vector3(...p).project(v.camera); return [((q.x + 1) / 2) * r.width + r.left, ((1 - q.y) / 2) * r.height + r.top]; };
    const near = f.pts.find(p => { const [x, y] = scr(p.p); return Math.hypot(x - e.clientX, y - e.clientY) < 8; });
    if (near) return { id: near.id };
    // A point of a shown 2D sketch before the 3D sketch: the new point stays on it when that sketch changes (exam #6).
    const on = this.sketchPointAt(e.clientX, e.clientY, f.id, scr);
    if (on) return on;
    // On the model: a vertex, an edge or a face holds the new point (On vertex / On edge / On face, as other CAD apps add
    // while drawing); Ctrl places it there with no relation. Midpoints and centres only place it.
    const free = e.ctrlKey || e.metaKey;
    const snap = this.host.snapAt?.(e.clientX, e.clientY);
    if (snap) {
      const ed = snap.kind === "vertex" && !free ? this.host.edgeAt(e.clientX, e.clientY)?.edge : undefined;
      const ref = ed ? this.edgeRefs([ed])[0] : undefined;
      return ref ? { p: snap.point, model: { t: "onVertex", vertex: { edge: ref, at: snap.point }, geo: { k: "point", o: snap.point } } } : { p: snap.point };
    }
    // A vertex, midpoint or hole centre of another component (edit in context) places it there.
    const cp = this.ctxPointAt(e.clientX, e.clientY);
    if (cp) return { p: cp };
    const eh = free ? null : this.host.edgeAt(e.clientX, e.clientY);
    if (eh?.edge) {
      const on = this.edgeClick(eh.edge, e.clientX, e.clientY, scr), ref = this.edgeRefs([eh.edge])[0];
      if (on && ref) return { p: on, model: { t: "onEdge", edge: { ...ref, hint: on }, geo: this.edgeGeo3(eh.edge) } };
    }
    const face = this.host.faceAt(e.clientX, e.clientY);
    if (face) {
      const ref = free ? null : this.faceRef(face.faceId), fi = this.host.viewer.parts[0]?.data.faces[face.faceId];
      return ref ? { p: face.point, model: { t: "onFace", face: { ...ref, hint: face.point }, ...(fi ? { geo: this.faceGeo3(fi, face.point) } : {}) } } : { p: face.point };
    }
    const s3 = this.s3(f);
    const o = (s3.anchor && f.pts.find(p => p.id === s3.anchor)?.p) || [0, 0, 0];
    const n = s3.plane === "XY" ? [0, 0, 1] : s3.plane === "YZ" ? [1, 0, 0] : [0, 1, 0];
    const rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), v.camera);
    const hit = rc.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(...n), new THREE.Vector3(...o)), new THREE.Vector3());
    if (!hit) return null;
    const q: V3 = [hit.x, hit.y, hit.z];
    // The point stays on the plane: round the in-plane coordinates to 0.01 mm.
    const p = q.map((c, i) => n[i] ? o[i] : Math.round(c * 100) / 100) as V3;
    // A line drawn close to an axis snaps onto it and gets Along X/Y/Z, as in other CAD apps; Ctrl draws it as it is.
    const axis = s3.tool === "line" && s3.anchor && !e.ctrlKey && !e.metaKey ? inferAxis(o, p) : null;
    return axis ? { p: onAxis(o, p, axis), axis } : { p };
  }

  /** The point of a model edge's polyline nearest the pointer on screen. */
  private edgeClick(ed: EdgeInfo, x: number, y: number, scr: (p: V3) => number[]): V3 | null {
    let best: V3 | null = null, bd = Infinity;
    for (let i = 0; i + 5 < ed.pts.length; i += 3) {
      const a: V3 = [ed.pts[i], ed.pts[i + 1], ed.pts[i + 2]], b: V3 = [ed.pts[i + 3], ed.pts[i + 4], ed.pts[i + 5]];
      const [ax, ay] = scr(a), [bx, by] = scr(b), ux = bx - ax, uy = by - ay, l2 = ux * ux + uy * uy || 1e-9;
      const tt = Math.max(0, Math.min(1, ((x - ax) * ux + (y - ay) * uy) / l2)), d = Math.hypot(x - ax - ux * tt, y - ay - uy * tt);
      if (d < bd) { bd = d; best = a.map((v, k) => v + (b[k] - v) * tt) as V3; }
    }
    if (!best) return null;
    // Straight and round edges: the point put exactly on the curve.
    return geoNearest(this.edgeGeo3(ed), best);
  }

  /** A shown model edge as the 3D sketch solver holds points on it (until the rebuild measures it exactly). */
  private edgeGeo3(ed: EdgeInfo): Sk3Geo {
    if (ed.type === "line") return { k: "line", o: ed.start, d: ed.dir ?? (ed.end.map((v, k) => v - ed.start[k]) as V3) };
    if (ed.center && ed.axis && ed.radius) return { k: "circle", o: ed.center, n: ed.axis, r: ed.radius };
    const pts: V3[] = [];
    for (let i = 0; i + 2 < ed.pts.length; i += 3) pts.push([ed.pts[i], ed.pts[i + 1], ed.pts[i + 2]]);
    return { k: "poly", pts };
  }

  /** A shown model face as the 3D sketch solver holds points on it: planes, cylinders and spheres exactly, other faces by the plane touching them at `p`. */
  private faceGeo3(fi: FaceInfo, p: V3): Sk3Geo {
    const kind = fi.surface ?? fi.type;
    if (kind === "plane" && fi.normal) return { k: "plane", o: fi.centroid, n: fi.normal };
    if (kind === "cylinder" && fi.axis && fi.radius) return { k: "cyl", o: fi.center, d: fi.axis, r: fi.radius };
    if (kind === "sphere" && fi.radius) return { k: "sphere", o: fi.center, r: fi.radius };
    return { k: "plane", o: p, n: fi.normal ?? [0, 0, 1] };
  }

  /** The 3D sketch point or segment under the pointer (points first, within 8 px; segments within 6 px). */
  private hit3d(x: number, y: number, f: Sketch3dFeature): string | undefined {
    const v = this.host.viewer, r = v.renderer.domElement.getBoundingClientRect();
    const scr = (p: V3) => { const q = new THREE.Vector3(...p).project(v.camera); return [((q.x + 1) / 2) * r.width + r.left, ((1 - q.y) / 2) * r.height + r.top]; };
    let id: string | undefined, bp = 8;
    for (const p of f.pts) { const [sx, sy] = scr(p.p), d = Math.hypot(sx - x, sy - y); if (d < bp) { bp = d; id = p.id; } }
    if (id) return id;
    let bd = 6;
    for (const sg of f.segs) {
      const line = segPoints(f, sg).map(scr);
      for (let i = 0; i + 1 < line.length; i++) {
        const [ax, ay] = line[i], [bx, by] = line[i + 1], ux = bx - ax, uy = by - ay, l2 = ux * ux + uy * uy || 1e-9;
        const tt = Math.max(0, Math.min(1, ((x - ax) * ux + (y - ay) * uy) / l2));
        const d = Math.hypot(x - ax - ux * tt, y - ay - uy * tt);
        if (d < bd) { bd = d; id = sg.id; }
      }
    }
    return id;
  }

  /** Whether the 3D sketch differs from the one in the document (or, for a new one, has anything in it). */
  private changed3d(f: Sketch3dFeature): boolean {
    const g = (x: Sketch3dFeature | undefined) => JSON.stringify(x ? { pts: x.pts, segs: x.segs, rels: x.rels, dims: x.dims } : { pts: [], segs: [], rels: [], dims: [] });
    const cur = this.doc.features.find(x => x.id === f.id);
    return g(f) !== g(cur?.type === "sketch3d" ? cur : undefined);
  }

  /** The pointer over the 3D sketch being edited: the rubber band and the point a click would place, or the item a click would select (FR-SK-080). */
  private cursor3d: { p: V3; id?: string; axis?: string; on?: boolean } | null = null;
  private prev3d: THREE.Object3D[] = [];
  private move3d(e: PointerEvent, f: Sketch3dFeature) {
    const s3 = this.s3(f);
    for (const o of this.prev3d) { o.removeFromParent(); (o as THREE.Mesh).geometry?.dispose(); ((o as THREE.Mesh).material as THREE.Material)?.dispose?.(); }
    this.prev3d = [];
    document.getElementById("sk3-infer")?.remove();
    const add = (o: THREE.Object3D) => { o.userData.sk3Preview = true; this.prev3d.push(o); this.decor.add(o); };
    const dot = (p: V3, color: number, size: number, hover = false) => {
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([...p], 3));
      const o = new THREE.Points(g, new THREE.PointsMaterial({ color, size, sizeAttenuation: false, depthTest: false, transparent: true }));
      o.renderOrder = 2700;
      if (hover) o.userData.sk3Hover = true;
      add(o);
    };
    const HOVER = 0x12b886;
    if (!s3.tool) {
      // Select: light what a click takes.
      this.cursor3d = null;
      const id = this.hit3d(e.clientX, e.clientY, f);
      const pt = id ? f.pts.find(p => p.id === id) : undefined, sg = id ? f.segs.find(g => g.id === id) : undefined;
      if (pt) dot(pt.p, HOVER, 11, true);
      if (sg) { const q = segPoints(f, sg), pos: number[] = []; for (let i = 0; i + 1 < q.length; i++) pos.push(...q[i], ...q[i + 1]); const l = this.mkLines(pos, HOVER, 4.5); l.userData.sk3Hover = true; add(l); }
      this.host.viewer.renderer.domElement.style.cursor = pt && !pt.fixed ? "move" : id ? "pointer" : "";
      this.host.viewer.invalidate();
      return;
    }
    if (s3.tool === "convert") {
      // Convert edges: light the model edge a click takes.
      this.cursor3d = null;
      const ed = this.host.edgeAt(e.clientX, e.clientY)?.edge;
      if (ed) { const pos: number[] = []; for (let i = 0; i + 5 < ed.pts.length; i += 3) pos.push(...ed.pts.slice(i, i + 6)); const l = this.mkLines(pos, HOVER, 4.5); l.userData.sk3Hover = true; add(l); }
      this.host.viewer.renderer.domElement.style.cursor = ed ? "pointer" : "";
      this.host.viewer.invalidate();
      return;
    }
    const at = this.click3d(e, f);
    const p = at ? (at.id ? f.pts.find(q => q.id === at.id)?.p : at.p) : undefined;
    this.cursor3d = p ? { p, id: at!.id, axis: at!.axis, on: !!at!.id || !!at!.at || !!at!.model } : null;
    if (!p) { this.host.viewer.invalidate(); return; }
    const a = s3.anchor ? f.pts.find(q => q.id === s3.anchor)?.p : undefined;
    if (a) {
      let pos: number[] = [];
      if (s3.tool === "line") pos = [...a, ...p];
      else if (s3.tool === "arc") {
        // Arc: a line to the end point first; once the end is down, the arc through the pointer.
        const en = s3.arcEnd ? f.pts.find(q => q.id === s3.arcEnd)?.p : undefined;
        const g = en ? arc3(a, p, en) : null;
        if (en && g) { let prev = a; for (let i = 1; i <= 48; i++) { const q = arcAt(g, (g.sweep * i) / 48); pos.push(...prev, ...q); prev = q; } }
        else pos = en ? [...a, ...en] : [...a, ...p];
      }
      else {
        const sg = s3.spline ? f.segs.find(x => x.id === s3.spline) : undefined;
        const ids = sg ? sg.pts : [s3.anchor!];
        const tmp: Sketch3dFeature = { ...f, pts: [...f.pts, { id: "~c", p }], segs: [] };
        const q = segPoints(tmp, { id: "~s", t: "spline", pts: [...ids, "~c"] });
        for (let i = 0; i + 1 < q.length; i++) pos.push(...q[i], ...q[i + 1]);
      }
      add(this.mkLines(pos, 0xf08c00, 2, true));
    }
    // The point: green on an existing point (the chain joins it), else orange.
    dot(p, this.cursor3d!.on ? HOVER : 0xf08c00, this.cursor3d!.on ? 11 : 8, this.cursor3d!.on);
    if (at!.axis) {
      const r = this.host.viewer.renderer.domElement.getBoundingClientRect();
      const tag = document.createElement("span");
      tag.id = "sk3-infer";
      tag.className = "sk-infer sk3-infer";
      tag.innerHTML = relIcon(at!.axis as RelIconKind);
      tag.style.left = `${e.clientX - r.left + 14}px`;
      tag.style.top = `${e.clientY - r.top + 10}px`;
      document.getElementById("mc-layer")?.appendChild(tag);
    }
    this.host.viewer.renderer.domElement.style.cursor = "crosshair";
    this.host.viewer.invalidate();
  }

  /** Select tool: a press on a point that is not fixed drags it in the view plane; the solver keeps the relations (FR-SK-080). */
  private drag3dStart(e: PointerEvent, f: Sketch3dFeature): boolean {
    const s3 = this.s3(f);
    if (s3.tool) return false;
    const id = this.hit3d(e.clientX, e.clientY, f);
    const pt = id ? f.pts.find(p => p.id === id) : undefined;
    if (!pt || pt.fixed) return false;
    const v = this.host.viewer, x0 = e.clientX, y0 = e.clientY;
    const n = v.camera.getWorldDirection(new THREE.Vector3());
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, new THREE.Vector3(...pt.p));
    let moved = false;
    const move = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 4) return;
      moved = true;
      const r = v.renderer.domElement.getBoundingClientRect();
      const rc = new THREE.Raycaster();
      rc.setFromCamera(new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1), v.camera);
      const hit = rc.ray.intersectPlane(plane, new THREE.Vector3());
      if (!hit) return;
      const to: V3 = [hit.x, hit.y, hit.z];
      // Held where the pointer is when the relations allow it, else as near as they allow.
      for (const hold of [true, false]) {
        const trial = structuredClone(f), q = trial.pts.find(p => p.id === pt.id)!;
        q.p = to;
        if (hold) q.fixed = true;
        const res = solve3d(trial);
        if (!res.ok) continue;
        for (const p of f.pts) p.p = res.pts[p.id];
        break;
      }
      this.drawDecor();
    };
    const up = () => {
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      if (!moved) return;
      s3.sel = [pt.id];
      this.renderPanel();
      this.draftChanged();
    };
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    return true;
  }

  /** The nearest point (within 8 px) of a shown, unsuppressed 2D sketch earlier in the tree than the feature `before`, as a world point and its reference. */
  private sketchPointAt(x: number, y: number, before: string, scr: (p: V3) => number[]): { p: V3; at: { sketch: string; pt: string } } | null {
    const fs = this.doc.features, end = fs.findIndex(g => g.id === before);
    let best: { p: V3; at: { sketch: string; pt: string } } | null = null, bd = 8;
    for (const g of end >= 0 ? fs.slice(0, end) : fs) {
      if (g.type !== "sketch" || g.suppressed || !this.sketchShown(g)) continue;
      const fr = this.last?.frames[g.id];
      if (!fr) continue;
      for (const e of g.ents) {
        if (e.t !== "point" || e.id.includes("~")) continue;
        const w = [0, 1, 2].map(k => fr.o[k] + fr.x[k] * e.x + fr.y[k] * e.y) as V3;
        const [sx, sy] = scr(w), d = Math.hypot(sx - x, sy - y);
        if (d < bd) { bd = d; best = { p: w, at: { sketch: g.id, pt: e.id } }; }
      }
    }
    return best;
  }

  private pick3d(e: PointerEvent, f: Sketch3dFeature) {
    const s3 = this.s3(f);
    if (!s3.tool) {
      // Select: a point, else the nearest segment on screen. A click selects just that item; Ctrl/Shift+click adds or removes it.
      const id = this.hit3d(e.clientX, e.clientY, f);
      const add = e.ctrlKey || e.metaKey || e.shiftKey;
      if (!id) { if (!add) s3.sel = []; } else s3.sel = add ? (s3.sel.includes(id) ? s3.sel.filter(x => x !== id) : [...s3.sel, id]) : [id];
      this.renderPanel(); this.drawDecor();
      return;
    }
    if (s3.tool === "convert") { this.convert3d(e, f); return; }
    const at = this.click3d(e, f);
    if (!at) return;
    this.change3d(f, () => {
      let pid = at.id;
      if (!pid) {
        pid = uid("p"); f.pts.push({ id: pid, p: at.p!, ...(at.at ? { fixed: true, at: at.at } : {}) });
        if (at.model) f.rels.push({ id: uid("r"), e: [pid], ...at.model } as Sk3Rel);
      }
      const a = s3.anchor;
      if (s3.tool === "arc" && a && a !== pid) {
        // 3-point arc: start (the anchor), end, then a point it passes through; the end becomes the next start.
        if (!s3.arcEnd) { s3.arcEnd = pid; return; }
        if (pid === s3.arcEnd) return;
        const e = s3.arcEnd, P = (id: string) => f.pts.find(q => q.id === id)!.p;
        if (!arc3(P(a), P(pid), P(e))) { toast(t("The three points lie on one line: click a point off the line from the start to the end."), true); f.pts = f.pts.filter(q => q.id !== pid || at.id); return; }
        f.segs.push({ id: uid("a"), t: "arc", pts: [a, pid, e] });
        s3.arcEnd = null; s3.anchor = e;
        return;
      }
      if (a && a !== pid) {
        if (s3.tool === "line") {
          const lid = uid("l");
          f.segs.push({ id: lid, t: "line", pts: [a, pid] });
          if (at.axis) f.rels.push({ id: uid("r"), t: at.axis, e: [lid] });
        }
        else {
          const sg = s3.spline ? f.segs.find(x => x.id === s3.spline) : undefined;
          if (sg) sg.pts.push(pid); else { const sid = uid("s"); f.segs.push({ id: sid, t: "spline", pts: [a, pid] }); s3.spline = sid; }
        }
      }
      s3.anchor = pid;
    });
  }

  /** Convert Entities in a 3D sketch: the model edge under the pointer becomes a line, an arc (a full circle two arcs) or a spline
   *  whose ends are held on the edge's vertices and whose other points are held on the edge, so it follows the model. */
  private convert3d(e: PointerEvent, f: Sketch3dFeature) {
    const ed = this.host.edgeAt(e.clientX, e.clientY)?.edge;
    if (!ed) { toast(t("Click a model edge to convert it.")); return; }
    const ref = this.edgeRefs([ed])[0];
    if (!ref) return;
    const geo = this.edgeGeo3(ed), poly: V3[] = [];
    for (let i = 0; i + 2 < ed.pts.length; i += 3) poly.push([ed.pts[i], ed.pts[i + 1], ed.pts[i + 2]]);
    if (poly.length < 2) return;
    // Points along the edge's polyline by arc length (u in 0..1), put on the curve.
    const lens = [0];
    for (let i = 1; i < poly.length; i++) lens.push(lens[i - 1] + Math.hypot(...([0, 1, 2].map(k => poly[i][k] - poly[i - 1][k]) as V3)));
    const L = lens[lens.length - 1] || 1;
    const along = (u: number): V3 => {
      const s = u * L; let i = 1;
      while (i < poly.length - 1 && lens[i] < s) i++;
      const a = poly[i - 1], b = poly[i], tt = (s - lens[i - 1]) / ((lens[i] - lens[i - 1]) || 1);
      return geoNearest(geo, a.map((v, k) => v + (b[k] - v) * tt) as V3);
    };
    const tol = 1e-6 * Math.max(1, L);
    const same = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < tol;
    const closed = ed.closed || same(ed.start, ed.end);
    const kind: Sk3Seg["t"] = ed.type === "line" ? "line" : ed.center && ed.axis && ed.radius ? "arc" : "spline";
    // A segment of that kind already on these end points: the edge was converted before.
    const ends = (g: Sk3Seg) => [g.pts[0], g.pts[g.pts.length - 1]].map(id => f.pts.find(q => q.id === id)?.p);
    if (!closed && f.segs.some(g => g.t === kind && (([a, b]) => !!a && !!b && ((same(a, ed.start) && same(b, ed.end)) || (same(a, ed.end) && same(b, ed.start))))(ends(g)))) { toast(t("That edge is converted already.")); return; }
    this.change3d(f, () => {
      // An end: an existing point there, else a new point held on the edge's vertex.
      const vertex = (p: V3): string => {
        const hit = f.pts.find(q => same(q.p, p));
        if (hit) return hit.id;
        const id = uid("p");
        f.pts.push({ id, p });
        f.rels.push({ id: uid("r"), e: [id], t: "onVertex", vertex: { edge: ref, at: p }, geo: { k: "point", o: p } });
        return id;
      };
      const onEdge = (p: V3): string => {
        const id = uid("p");
        f.pts.push({ id, p });
        f.rels.push({ id: uid("r"), e: [id], t: "onEdge", edge: { ...ref, hint: p }, geo: structuredClone(geo) });
        return id;
      };
      const made: string[] = [];
      if (kind === "line") { const id = uid("l"); f.segs.push({ id, t: "line", pts: [vertex(ed.start), vertex(ed.end)] }); made.push(id); }
      else if (kind === "arc") {
        const a = vertex(ed.start);
        if (closed) {
          // A full circle: two half arcs from its seam vertex.
          const h = onEdge(along(0.5));
          const g1 = uid("a"), g2 = uid("a");
          f.segs.push({ id: g1, t: "arc", pts: [a, onEdge(along(0.25)), h] }, { id: g2, t: "arc", pts: [h, onEdge(along(0.75)), a] });
          made.push(g1, g2);
        } else { const id = uid("a"); f.segs.push({ id, t: "arc", pts: [a, onEdge(along(0.5)), vertex(ed.end)] }); made.push(id); }
      } else {
        // Other curves: a spline through points along the edge (a closed one as two halves).
        const n = Math.max(3, Math.min(9, Math.round(L / 5) + 1));
        const part = (u0: number, u1: number, a: string, b: string) => {
          const ids = [a];
          for (let i = 1; i < n - 1; i++) ids.push(onEdge(along(u0 + ((u1 - u0) * i) / (n - 1))));
          const id = uid("s"); f.segs.push({ id, t: "spline", pts: [...ids, b] }); made.push(id);
        };
        const a = vertex(ed.start);
        if (closed) { const h = onEdge(along(0.5)); part(0, 0.5, a, h); part(0.5, 1, h, a); }
        else part(0, 1, a, vertex(ed.end));
      }
      this.s3(f).sel = made;
    });
  }

  /** Deletes the selected points (with the segments on them) and segments, and the relations and dimensions on them. */
  private delete3d(f: Sketch3dFeature) {
    const s3 = this.s3(f), sel = new Set(s3.sel);
    this.change3d(f, () => {
      const gone = f.segs.filter(g => sel.has(g.id) || g.pts.some(q => sel.has(q)));
      f.segs = f.segs.filter(g => !gone.includes(g));
      // Points of removed segments go too when nothing else uses them.
      const used = new Set(f.segs.flatMap(g => g.pts)), loose = new Set(gone.flatMap(g => g.pts).filter(q => !used.has(q)));
      f.pts = f.pts.filter(p => !sel.has(p.id) && !loose.has(p.id));
      const ids = new Set([...f.pts.map(p => p.id), ...f.segs.map(g => g.id)]);
      f.rels = f.rels.filter(r => r.e.every(x => ids.has(x)));
      f.dims = f.dims.filter(d => d.e.every(x => ids.has(x)));
      s3.sel = [];
      if (s3.anchor && !ids.has(s3.anchor)) { s3.anchor = null; s3.spline = null; }
      if (s3.arcEnd && !ids.has(s3.arcEnd)) s3.arcEnd = null;
    });
  }

  /** 3D sketches in the view: shown ones in the sketch colour, the one being edited with its points, selection and plane. */
  private draw3dSketches() {
    const m = this.mode, dark = document.documentElement.dataset.theme === "dark";
    const end = this.doc.rollback ?? this.doc.features.length;
    const editing = m.kind === "feature" && m.draft.type === "sketch3d" ? m.draft : null;
    const list = this.doc.features.slice(0, end).filter((g): g is Sketch3dFeature => g.type === "sketch3d" && !g.suppressed && !g.hidden && viewItemShown("curves") && g.id !== editing?.id);
    const segPos = (f: Sketch3dFeature, only?: (id: string) => boolean) => {
      const pos: number[] = [];
      for (const sg of f.segs) { if (only && !only(sg.id)) continue; const q = segPoints(f, sg); for (let i = 0; i + 1 < q.length; i++) pos.push(...q[i], ...q[i + 1]); }
      // Sketch fillets: the arcs between the trimmed lines (with the unselected lines).
      if (!only || only("~fillets")) for (const fl of fillets3d(f).list) for (let i = 0; i + 1 < fl.arc.length; i++) pos.push(...fl.arc[i], ...fl.arc[i + 1]);
      return pos;
    };
    for (const f of list) this.lines(segPos(f), dark ? 0x8ab4ff : 0x1d4ed8, 1.6);
    if (!editing) return;
    const s3 = this.s3(editing), sel = new Set(s3.sel);
    this.lines(segPos(editing, id => !sel.has(id)), dark ? 0x8ab4ff : 0x1d4ed8, 2);
    this.lines(segPos(editing, id => sel.has(id)), 0xf08c00, 3.5);
    const ptsGeo = (list: V3[]) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(list.flat(), 3)); return g; };
    const dots = (list: V3[], color: number, size: number) => {
      if (!list.length) return;
      const o = new THREE.Points(ptsGeo(list), new THREE.PointsMaterial({ color, size, sizeAttenuation: false, depthTest: false, transparent: true }));
      o.renderOrder = 2600;
      this.decor.add(o);
    };
    dots(editing.pts.filter(p => !sel.has(p.id) && !p.fixed).map(p => p.p), dark ? 0xe5e7eb : 0x111827, 6);
    dots(editing.pts.filter(p => !sel.has(p.id) && p.fixed).map(p => p.p), 0x16a34a, 7);
    dots(editing.pts.filter(p => sel.has(p.id)).map(p => p.p), 0xf08c00, 8);
    if (s3.tool) {
      // The sketch plane through the last point: a dashed square.
      const o = (s3.anchor && editing.pts.find(p => p.id === s3.anchor)?.p) || [0, 0, 0];
      const [u, w]: [V3, V3] = s3.plane === "XY" ? [[1, 0, 0], [0, 1, 0]] : s3.plane === "YZ" ? [[0, 1, 0], [0, 0, 1]] : [[0, 0, 1], [1, 0, 0]];
      const h = 25, c = (a: number, b: number) => o.map((x, i) => x + a * h * u[i] + b * h * w[i]);
      const sq = [c(-1, -1), c(1, -1), c(1, 1), c(-1, 1)];
      const pos: number[] = [];
      for (let i = 0; i < 4; i++) pos.push(...sq[i], ...sq[(i + 1) % 4]);
      this.lines(pos, 0xf08c00, 1, true);
      // The plane's name by its corner, so the square says which plane the next point lands on.
      const tag = document.createElement("span");
      tag.className = "sk-infer sk3-plane";
      tag.setAttribute("translate", "no");
      tag.textContent = s3.plane;
      tag.dataset.at = JSON.stringify(sq[2]);
      document.getElementById("mc-layer")?.appendChild(tag);
    }
    this.labels3d(editing);
  }

  /** Relation glyphs and dimension values on the 3D sketch being edited, as in a 2D sketch (FR-SK-080). */
  private labels3d(f: Sketch3dFeature) {
    const layer = document.getElementById("mc-layer");
    if (!layer) return;
    const P = (id: string) => f.pts.find(p => p.id === id)?.p ?? [0, 0, 0] as V3;
    const mid = (id: string): V3 => { const sg = f.segs.find(g => g.id === id); if (!sg) return P(id); const q = segPoints(f, sg); return q[Math.floor(q.length / 2)] ?? P(sg.pts[0]); };
    const half = (a: V3, b: V3) => a.map((v, k) => (v + b[k]) / 2) as V3;
    const s3 = this.s3(f), sel = new Set(s3.sel);
    // One glyph box per segment or point, holding every relation on it.
    const at = new Map<string, { p: V3; rels: Sk3Rel[] }>();
    for (const r of f.rels) {
      const key = r.e[0];
      const p = f.pts.some(q => q.id === key) ? P(key) : mid(key);
      const box = at.get(key) ?? { p, rels: [] };
      box.rels.push(r);
      at.set(key, box);
    }
    for (const [key, box] of at) {
      const el = document.createElement("span");
      el.className = `sk-rel sk3-rel${box.rels.some(r => r.e.some(x => sel.has(x))) ? " sel" : ""}`;
      el.dataset.at = JSON.stringify(box.p);
      el.dataset.rel = key;
      el.innerHTML = box.rels.map(r => relIcon((r.t === "onLine" ? "onCurve" : r.t === "onFace" ? "onPlane" : r.t === "onEdge" ? "edge" : r.t === "onVertex" ? "coincident" : r.t) as RelIconKind)).join("");
      el.title = box.rels.map(r => this.relLabel3d(r)).join(", ");
      el.addEventListener("click", () => { s3.sel = [...new Set(box.rels.flatMap(r => r.e))]; this.renderPanel(); this.drawDecor(); });
      layer.appendChild(el);
    }
    const u = UNITS[units.current].f;
    const round = new Map(fillets3d(f).list.map(x => [x.id, x]));
    f.dims.forEach((d, i) => {
      const p = d.t === "fillet" ? (round.get(d.id)?.m ?? P(d.e[0])) : d.t === "length" ? mid(d.e[0]) : d.t === "distance" ? half(P(d.e[0]), P(d.e[1])) : d.t === "planeDist" ? P(d.e[0]) : d.t === "planeAngle" || d.t === "radius" ? mid(d.e[0]) : (() => {
        // Angle: by the shared end of the two lines, else between their middles.
        const a = f.segs.find(g => g.id === d.e[0]), b = f.segs.find(g => g.id === d.e[1]);
        const common = a?.pts.find(q => b?.pts.includes(q));
        return common ? P(common) : half(mid(d.e[0]), mid(d.e[1]));
      })();
      const el = document.createElement("button");
      el.type = "button";
      el.className = `sk-dim sk3-dim${d.e.some(x => sel.has(x)) ? " sel" : ""}`;
      el.dataset.at = JSON.stringify(p);
      el.dataset.dim = d.id;
      el.setAttribute("translate", "no");
      el.textContent = d.t === "angle" || d.t === "planeAngle" ? `${trimNum((d.val.v * 180) / Math.PI, 2)}°` : d.t === "fillet" || d.t === "radius" ? `R${trimNum(d.val.v * u, 3)}` : trimNum(d.val.v * u, 3);
      el.title = `D${i + 1}${d.t === "planeDist" ? ` (${t("Distance to {p}", { p: d.plane ?? "XY" })})` : d.t === "planeAngle" ? ` (${t("Angle to {p}", { p: d.plane ?? "XY" })})` : ""}: ${t("Click to type the size")}`;
      el.addEventListener("click", () => this.editDim3d(f, d.id, el));
      layer.appendChild(el);
    });
  }

  private relLabel3d(r: Sk3Rel): string {
    return r.t === "alongX" ? t("Along X") : r.t === "alongY" ? t("Along Y") : r.t === "alongZ" ? t("Along Z") : r.t === "parallelPlane" ? t("Parallel to {p}", { p: r.plane ?? "XY" })
      : r.t === "parallel" ? t("Parallel") : r.t === "perpendicular" ? t("Perpendicular") : r.t === "equal" ? t("Equal") : r.t === "midpoint" ? t("Midpoint") : r.t === "onLine" ? t("On line") : r.t === "tangent" ? t("Tangent") : r.t === "onPlane" ? t("On {p}", { p: r.plane ?? "XY" }) : r.t === "onFace" ? t("On face") : r.t === "onEdge" ? t("On edge") : r.t === "onVertex" ? t("On model vertex") : t("Coincident");
  }

  /** The Modify box for a 3D sketch dimension clicked in the view: the sketch follows as you type, ✓ keeps it. */
  private editDim3d(f: Sketch3dFeature, id: string, el: HTMLElement) {
    const d = f.dims.find(x => x.id === id);
    if (!d) return;
    const angle = d.t === "angle" || d.t === "planeAngle", unit = units.current, u = UNITS[unit].f, i = f.dims.indexOf(d);
    const before = JSON.stringify(f.pts), val0 = { ...d.val };
    const value = d.val.expr ?? (angle ? trimNum((d.val.v * 180) / Math.PI, 4) : trimNum(d.val.v * u, 4));
    const read = (text: string): number | null => {
      try { const v = evaluate(text, angle ? "angle" : "length", (angle ? "deg" : unit) as never, evalVars(this.doc, unit as never).values); return v > 0 && (!angle || v < Math.PI) ? v : null; }
      catch { return null; }
    };
    const r = el.getBoundingClientRect();
    new ModifyBox({
      at: { x: r.right, y: r.top + r.height / 2 }, title: `D${i + 1}@${f.name}${d.t === "fillet" ? ` (${t("Fillet")})` : ""}`, value, step: angle ? 1 : 1, incKey: angle ? "angle" : "length", live: true,
      preview: text => {
        const v = read(text);
        if (v == null) return;
        const trial = structuredClone(f);
        trial.dims.find(x => x.id === id)!.val = { v };
        const res = solve3d(trial);
        if (res.ok) { for (const p of f.pts) p.p = res.pts[p.id]; if (d.t === "fillet") d.val = { ...d.val, v }; this.drawDecor(); }
      },
      accept: text => {
        const v = read(text);
        if (v == null) { toast(t(angle ? "The angle must be between 0° and 180°." : "The value must be more than 0."), true); return false; }
        f.pts.forEach((p, k) => { p.p = (JSON.parse(before) as Sk3Point[])[k].p; });
        d.val = val0;
        this.change3d(f, () => { d.val = isPlain(text) ? { v } : { v, expr: text.trim() }; });
        return true;
      },
      cancel: () => { f.pts.forEach((p, k) => { p.p = (JSON.parse(before) as Sk3Point[])[k].p; }); d.val = val0; this.drawDecor(); },
    });
  }

  /** Property panel for the 3D sketch: tools and plane, points, segments, relations and dimensions (FR-SK-080). */
  private sk3Panel(f: Sketch3dFeature, group: (legend: string, inner: string) => string): { title: string; body: string } {
    const s3 = this.s3(f), u = UNITS[units.current].f, sel = new Set(s3.sel);
    const pIdx = (id: string) => f.pts.findIndex(p => p.id === id) + 1;
    const segName = (id: string) => { const sg = f.segs.find(g => g.id === id); if (!sg) return "?"; const k = f.segs.filter(g => g.t === sg.t).indexOf(sg) + 1; return sg.t === "line" ? t("Line {n}", { n: k }) : sg.t === "arc" ? t("Arc {n}", { n: k }) : t("Spline {n}", { n: k }); };
    const entName = (id: string) => f.pts.some(p => p.id === id) ? `P${pIdx(id)}` : segName(id);
    const tb = (id: string, label: string, on: boolean) => `<button class="btn small${on ? " primary" : ""}" data-s3t="${id}" aria-pressed="${on}">${esc(label)}</button>`;
    const tools = `<div class="pm-rels">${tb("select", t("Select"), !s3.tool)}${tb("line", t("Line"), s3.tool === "line")}${tb("arc", t("Arc"), s3.tool === "arc")}${tb("spline", t("Spline"), s3.tool === "spline")}${tb("convert", t("Convert edges"), s3.tool === "convert")}${s3.anchor ? `<button class="btn small" data-s3a="end">${esc(t("End chain"))}</button>` : ""}</div>`
      + `<label class="pm-field"><span>${esc(t("Sketch plane"))}</span><select data-s3p translate="no">${(["XY", "YZ", "ZX"] as const).map(p => `<option value="${p}"${p === s3.plane ? " selected" : ""}>${p}</option>`).join("")}</select></label>`
      + `<p class="pm-help muted pm-ask">${esc(t("Click to place points; each click draws to the last one. Points land on model vertices, edges and faces and stay on them, else on the sketch plane through the last point. A line close to an axis snaps onto it (Ctrl draws it as it is). Tab turns the plane, Esc ends the chain. With Select, drag a point to move it. Convert edges turns clicked model edges into sketch lines, arcs and splines."))}</p>`;
    const rows = f.pts.map((p, i) => `<tr${sel.has(p.id) ? ' class="on"' : ""}><th scope="row"><button class="link" data-s3sel="${p.id}" translate="no">P${i + 1}</button></th>${p.p.map((v, j) => `<td><input type="text" inputmode="decimal" class="pm-n" data-s3x="${i}:${j}" value="${trimNum(v * u, 4)}" aria-label="${"XYZ"[j]}${i + 1}" /></td>`).join("")}<td><input type="checkbox" data-s3f="${i}"${p.fixed ? " checked" : ""} title="${esc(t("Fixed"))}" aria-label="${esc(t("Fixed"))} P${i + 1}" /></td></tr>`).join("");
    const pts = f.pts.length ? `<table class="pm-pts"><thead><tr><th>#</th><th>X</th><th>Y</th><th>Z</th><th>${esc(t("Fixed"))}</th></tr></thead><tbody>${rows}</tbody></table>` : `<p class="pm-help muted">${esc(t("None yet."))}</p>`;
    const L = (sg: Sketch3dFeature["segs"][number]) => { const a = f.pts.find(p => p.id === sg.pts[0])?.p, b = f.pts.find(p => p.id === sg.pts[sg.pts.length - 1])?.p; return a && b ? Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) : 0; };
    const segs = f.segs.length ? `<ul class="pm-dims">${f.segs.map(sg => `<li><button class="link${sel.has(sg.id) ? " on" : ""}" data-s3sel="${sg.id}" aria-pressed="${sel.has(sg.id)}">${esc(segName(sg.id))}</button> <span class="muted" translate="no">${sg.pts.map(q => `P${pIdx(q)}`).join("–")}${sg.t === "line" ? ` · ${trimNum(L(sg) * u, 3)} ${units.current}` : ""}</span></li>`).join("")}</ul>` : "";
    // Relations and dimensions that fit the selection.
    const lines = s3.sel.filter(id => f.segs.find(g => g.id === id)?.t === "line"), points = s3.sel.filter(id => f.pts.some(p => p.id === id));
    const splines = s3.sel.filter(id => { const g = f.segs.find(x => x.id === id); return g?.t === "spline" || g?.t === "arc"; });
    const rb = (k: string, label: string) => { const ic = k.split(":")[0]; return `<button class="btn small${ic === "dim" ? "" : " rel-btn"}" data-s3r="${k}">${ic === "dim" ? "" : relIcon(ic as RelIconKind)}<span>${esc(label)}</span></button>`; };
    let add = "";
    if (splines.length) {
      // A spline and a line or another spline sharing an end: Tangent (a sweep path runs on smoothly there).
      const two = [...splines, ...lines].map(id => f.segs.find(g => g.id === id)!);
      if (two.length === 2 && !points.length && [two[0].pts[0], two[0].pts[two[0].pts.length - 1]].some(q => q === two[1].pts[0] || q === two[1].pts[two[1].pts.length - 1])) add = rb("tangent", t("Tangent"));
      if (two.length === 1 && two[0].t === "arc" && !points.length && !f.dims.some(d => d.t === "radius" && d.e[0] === two[0].id)) add = rb("dim:radius", t("Radius"));
    } else if (lines.length === 1 && !points.length) add = rb("alongX", t("Along X")) + rb("alongY", t("Along Y")) + rb("alongZ", t("Along Z")) + (["XY", "YZ", "ZX"] as const).map(p => rb(`parallelPlane:${p}`, t("Parallel to {p}", { p }))).join("") + rb("dim:length", t("Length")) + (["XY", "YZ", "ZX"] as const).map(p => rb(`dim:pangle:${p}`, t("Angle to {p}", { p }))).join("");
    if (lines.length === 2 && !points.length) add = rb("parallel", t("Parallel")) + rb("perpendicular", t("Perpendicular")) + rb("equal", t("Equal")) + rb("dim:angle", t("Angle"));
    if (lines.length === 1 && points.length === 1) add = rb("midpoint", t("Midpoint")) + rb("onCurve:onLine", t("On line"));
    if (points.length === 2 && !lines.length) add = rb("coincident", t("Coincident")) + rb("dim:distance", t("Distance"));
    if (points.length === 1 && !s3.sel.some(id => f.segs.some(g => g.id === id))) add = (["XY", "YZ", "ZX"] as const).map(p => rb(`onPlane:${p}`, t("On {p}", { p }))).join("") + (["XY", "YZ", "ZX"] as const).map(p => rb(`dim:plane:${p}`, t("Distance to {p}", { p }))).join("");
    if (points.length === 1 && !s3.sel.some(id => f.segs.some(g => g.id === id)) && filletCorner(f, points[0]) && !f.dims.some(d => d.t === "fillet" && d.e[0] === points[0])) add = `<button class="btn small" data-s3r="fillet" title="${esc(t("Round the corner where the two lines meet; the lines keep their sharp corner for dimensions."))}">${esc(t("Fillet"))}</button>` + add;
    if (points.length && !s3.sel.some(id => f.segs.some(g => g.id === id))) add += rb("fix", points.every(id => f.pts.find(p => p.id === id)?.fixed) ? t("Unfix") : t("Fix"));
    if (s3.sel.length) add += `<button class="btn small danger" data-s3a="del">${esc(t("Delete"))}</button>`;
    const relLabel = (r: Sk3Rel) => this.relLabel3d(r);
    const rels = f.rels.map(r => `<li><span class="rel-row">${relPic((r.t === "onLine" ? "onCurve" : r.t) as RelIconKind)}${esc(relLabel(r))}</span> <span class="muted" translate="no">${r.e.map(entName).join(", ")}</span> <button class="icon" data-s3rdel="${r.id}" title="${esc(t("Delete"))}" aria-label="${esc(t("Delete"))}">✕</button></li>`).join("");
    const dims = f.dims.map((d, i) => `<li class="s3dim"><label class="pm-field"><span translate="no">D${i + 1} (${d.t === "fillet" ? `<span translate="yes">${esc(t("Fillet"))}</span> ` : ""}${esc(d.e.map(entName).join(", "))}${d.t === "planeDist" || d.t === "planeAngle" ? ` – ${d.plane ?? "XY"}` : ""})</span><input type="text" inputmode="decimal" class="pm-n" data-s3dim="${d.id}" value="${esc(d.val.expr ?? (d.t === "angle" || d.t === "planeAngle" ? trimNum((d.val.v * 180) / Math.PI, 4) : trimNum(d.val.v * u, 4)))}" />${d.t === "angle" || d.t === "planeAngle" ? "°" : ""}</label> <button class="icon" data-s3ddel="${d.id}" title="${esc(t("Delete"))}" aria-label="${esc(t("Delete"))}">✕</button></li>`).join("");
    // The status line says what a click does now (FR-SK-080).
    const ms = document.getElementById("mc-status");
    if (ms) ms.textContent = !s3.tool ? t("Select: click a point or line, Ctrl+click adds; drag a point to move it.")
      : s3.tool === "convert" ? t("Convert edges: click model edges; each becomes a line, arc or spline held on the edge.")
      : s3.tool === "arc" && s3.arcEnd ? t("Arc: click a point the arc passes through, on plane {p} (Tab turns it).", { p: s3.plane })
      : s3.tool === "arc" && s3.anchor ? t("Arc: click where the arc ends, on plane {p} (Tab turns it); Esc ends the chain.", { p: s3.plane })
      : t(s3.anchor ? "{tool}: click the next point on plane {p} (Tab turns it); Esc ends the chain." : "{tool}: click the first point on plane {p} (Tab turns it).", { tool: s3.tool === "line" ? t("Line") : s3.tool === "arc" ? t("Arc") : t("Spline"), p: s3.plane });
    const st = solve3d(f);
    const status = !st.ok ? t("The relations and dimensions conflict.") : st.dof === 0 ? t("Fully defined") : t("{n} degree of freedom left|{n} degrees of freedom left", { n: st.dof });
    return { title: t("3D Sketch"), body: group(t("Tools"), tools)
      + group(t("Points"), pts)
      + group(t("Lines, arcs and splines"), segs || `<p class="pm-help muted">${esc(t("None yet."))}</p>`)
      + group(t("Relations"), (s3.sel.length ? `<p class="pm-help" data-s3picked>${esc(t("Selected"))}: <span translate="no">${esc(s3.sel.map(entName).join(", "))}</span></p>` : "") + (add ? `<div class="pm-rels">${add}</div>` : `<p class="pm-help muted pm-ask">${esc(t("Select a line, two lines, two points, a point and a line, or a spline and the segment it joins (in the view or above; Ctrl+click adds) to add relations and dimensions. Select one point to put it on a standard plane or give its distance from one; select a corner point to round it with a fillet."))}</p>`) + (rels ? `<ul class="pm-dims">${rels}</ul>` : ""))
      + group(t("Dimensions"), dims ? `<ul class="pm-dims">${dims}</ul>` : `<p class="pm-help muted">${esc(t("None yet."))}</p>`)
      + `<p class="pm-help" role="status" data-s3status>${esc(status)}</p>` };
  }

  private bindSk3Panel(pm: HTMLElement, f: Sketch3dFeature, unit: string) {
    const s3 = this.s3(f);
    const num = (inp: HTMLInputElement): number | null => {
      try { const v = evaluate(inp.value, "length", unit as never, evalVars(this.doc, unit as never).values); inp.removeAttribute("aria-invalid"); return v; }
      catch (err) { inp.setAttribute("aria-invalid", "true"); toast(t((err as ExprError).key ?? String(err), (err as ExprError).params), true); return null; }
    };
    pm.querySelectorAll<HTMLButtonElement>("[data-s3t]").forEach(b => b.addEventListener("click", () => { const k = b.dataset.s3t; s3.tool = k === "line" || k === "spline" || k === "arc" || k === "convert" ? k : null; s3.spline = null; s3.arcEnd = null; if (!s3.tool) s3.anchor = null; this.renderPanel(); this.drawDecor(); }));
    pm.querySelector<HTMLSelectElement>("[data-s3p]")?.addEventListener("change", ev => { s3.plane = (ev.target as HTMLSelectElement).value as "XY" | "YZ" | "ZX"; this.drawDecor(); });
    // A click selects just that item; Ctrl/Shift+click adds or removes it (weldments exam #7: plain clicks toggled a hidden multi-selection).
    pm.querySelectorAll<HTMLButtonElement>("[data-s3sel]").forEach(b => b.addEventListener("click", ev => { const id = b.dataset.s3sel!; s3.sel = ev.ctrlKey || ev.metaKey || ev.shiftKey ? (s3.sel.includes(id) ? s3.sel.filter(x => x !== id) : [...s3.sel, id]) : [id]; this.renderPanel(); this.drawDecor(); }));
    pm.querySelectorAll<HTMLInputElement>("input[data-s3x]").forEach(inp => {
      const apply = () => { const [i, j] = inp.dataset.s3x!.split(":").map(Number); const v = num(inp); const p = f.pts[i]; if (v == null || !p || p.p[j] === v) return; this.change3d(f, () => { p.p = p.p.map((c, k) => k === j ? v : c) as V3; delete p.at; }); };
      inp.addEventListener("change", apply);
      inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); apply(); } });
    });
    pm.querySelectorAll<HTMLInputElement>("input[data-s3f]").forEach(inp => inp.addEventListener("change", () => { const p = f.pts[+inp.dataset.s3f!]; if (p) this.change3d(f, () => { if (inp.checked) p.fixed = true; else { delete p.fixed; delete p.at; } }); }));
    pm.querySelectorAll<HTMLButtonElement>("[data-s3r]").forEach(b => b.addEventListener("click", () => {
      const k = b.dataset.s3r!;
      const lines = s3.sel.filter(id => f.segs.some(g => g.id === id)), points = s3.sel.filter(id => f.pts.some(p => p.id === id));
      this.change3d(f, () => {
        if (k === "fix") { const all = points.every(id => f.pts.find(p => p.id === id)?.fixed); for (const id of points) { const p = f.pts.find(q => q.id === id)!; if (all) { delete p.fixed; delete p.at; } else p.fixed = true; } return; }
        if (k === "dim:angle") { const a = lineAngle(f, lines[0], lines[1]); if (a != null && a > 1e-6 && a < Math.PI - 1e-6) f.dims.push({ id: uid("d"), t: "angle", e: lines.slice(0, 2), val: { v: Math.round(((a * 180) / Math.PI) * 1000) / 1000 * (Math.PI / 180) } }); else toast(t("The lines are parallel: an angle needs lines at an angle."), true); return; }
        if (k === "fillet") {
          // A radius that leaves most of the shorter line: a third of it as the tangent length, rounded.
          const pt = points[0], corner = filletCorner(f, pt)!, P = (id: string) => f.pts.find(p => p.id === id)!.p, c0 = P(pt);
          const dirs = corner.map(id => { const sg = f.segs.find(g => g.id === id)!; const q = P(sg.pts[0] === pt ? sg.pts[1] : sg.pts[0]); const v = q.map((x, j) => x - c0[j]); const l = Math.hypot(...v); return { v: v.map(x => x / l), l }; });
          const th = Math.acos(Math.max(-1, Math.min(1, dirs[0].v.reduce((s, x, j) => s + x * dirs[1].v[j], 0))));
          const tl = Math.min(dirs[0].l, dirs[1].l) / 3, raw = tl * Math.tan(th / 2);
          const nice = raw >= 10 ? Math.round(raw) : raw >= 1 ? Math.round(raw * 2) / 2 : Math.round(raw * 100) / 100;
          const id = uid("d");
          f.dims.push({ id, t: "fillet", e: [pt], val: { v: nice > 0 ? nice : raw } });
          // Ask for the radius at once, as other CAD apps do.
          queueMicrotask(() => { const el = document.querySelector<HTMLElement>(`.sk3-dim[data-dim="${id}"]`); if (el && f.dims.some(d => d.id === id)) this.editDim3d(f, id, el); });
          return;
        }
        if (k === "midpoint" || k === "onCurve:onLine") { f.rels.push({ id: uid("r"), t: k === "midpoint" ? "midpoint" : "onLine", e: [points[0], lines[0]] }); return; }
        if (k === "dim:radius") {
          const sg = f.segs.find(g => g.t === "arc" && s3.sel.includes(g.id)), P = (id: string) => f.pts.find(p => p.id === id)!.p, g = sg && arc3(P(sg.pts[0]), P(sg.pts[1]), P(sg.pts[2]));
          if (sg && g) f.dims.push({ id: uid("d"), t: "radius", e: [sg.id], val: { v: Math.round(g.r * 1000) / 1000 } });
          return;
        }
        if (k.startsWith("dim:pangle:")) {
          const plane = k.slice(11) as "XY" | "YZ" | "ZX", a = linePlaneAngle(f, lines[0], plane);
          if (a == null || a < 1e-6 || a > Math.PI / 2 - 1e-6) { toast(t(a != null && a > 1e-6 ? "The line is square to {p}: use Along {a} instead." : "The line lies along {p}: use Parallel to {p} instead.", { p: plane, a: "ZXY"["XY YZ ZX".split(" ").indexOf(plane)] }), true); return; }
          f.dims.push({ id: uid("d"), t: "planeAngle", e: [lines[0]], plane, val: { v: Math.round(((a * 180) / Math.PI) * 1000) / 1000 * (Math.PI / 180) } });
          return;
        }
        if (k.startsWith("dim:plane:")) {
          const plane = k.slice(10) as "XY" | "YZ" | "ZX", c = Math.abs(f.pts.find(p => p.id === points[0])!.p[{ XY: 2, YZ: 0, ZX: 1 }[plane]]);
          if (c < 1e-6) { toast(t("The point lies on {p}: use On {p} instead.", { p: plane }), true); return; }
          f.dims.push({ id: uid("d"), t: "planeDist", e: [points[0]], plane, val: { v: Math.round(c * 1000) / 1000 } });
          return;
        }
        if (k.startsWith("dim:")) {
          const P = (id: string) => f.pts.find(p => p.id === id)!.p;
          const sg = f.segs.find(g => g.id === lines[0]);
          const [a, c] = k === "dim:length" && sg ? [P(sg.pts[0]), P(sg.pts[sg.pts.length - 1])] : [P(points[0]), P(points[1])];
          f.dims.push({ id: uid("d"), t: k === "dim:length" ? "length" : "distance", e: k === "dim:length" ? [lines[0]] : points.slice(0, 2), val: { v: Math.round(Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]) * 1000) / 1000 } });
          return;
        }
        const [tp, plane] = k.split(":");
        const r: Sk3Rel = { id: uid("r"), t: tp as Sk3Rel["t"], e: tp === "coincident" ? points.slice(0, 2) : tp === "tangent" ? s3.sel.filter(id => f.segs.some(g => g.id === id)).slice(0, 2) : tp === "onPlane" ? points.slice(0, 1) : lines.slice(0, tp.startsWith("along") || tp === "parallelPlane" ? 1 : 2) };
        if (plane) r.plane = plane as Sk3Rel["plane"];
        f.rels.push(r);
      });
    }));
    pm.querySelector("[data-s3a=end]")?.addEventListener("click", () => { s3.anchor = null; s3.spline = null; s3.arcEnd = null; this.renderPanel(); this.drawDecor(); });
    pm.querySelector("[data-s3a=del]")?.addEventListener("click", () => this.delete3d(f));
    pm.querySelectorAll<HTMLButtonElement>("[data-s3rdel]").forEach(b => b.addEventListener("click", () => this.change3d(f, () => { f.rels = f.rels.filter(r => r.id !== b.dataset.s3rdel); })));
    pm.querySelectorAll<HTMLButtonElement>("[data-s3ddel]").forEach(b => b.addEventListener("click", () => this.change3d(f, () => { f.dims = f.dims.filter(d => d.id !== b.dataset.s3ddel); })));
    pm.querySelectorAll<HTMLInputElement>("input[data-s3dim]").forEach(inp => {
      const apply = () => {
        const d = f.dims.find(x => x.id === inp.dataset.s3dim);
        if (!d) return;
        let v: number | null;
        if (d.t === "angle" || d.t === "planeAngle") {
          try { v = evaluate(inp.value, "angle", "deg" as never, evalVars(this.doc, unit as never).values); inp.removeAttribute("aria-invalid"); }
          catch (err) { inp.setAttribute("aria-invalid", "true"); toast(t((err as ExprError).key ?? String(err), (err as ExprError).params), true); return; }
          if (!(v > 0 && v < Math.PI)) { inp.setAttribute("aria-invalid", "true"); toast(t("The angle must be between 0° and 180°."), true); return; }
        } else v = num(inp);
        if (v == null) return;
        if (!(v > 0)) { inp.setAttribute("aria-invalid", "true"); toast(t("The value must be more than 0."), true); return; }
        this.change3d(f, () => { d.val = isPlain(inp.value) ? { v } : { v, expr: inp.value.trim() }; });
      };
      inp.addEventListener("change", apply);
      inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); apply(); } });
    });
  }

  /** Property panel for 3D curves (FR-FT-085): a point table with CSV import, picked edges, or a sketch projected onto faces. */
  private curvePanel(f: CurveFeature, sketches: SketchFeature[], group: (legend: string, inner: string) => string, chk: (k: string, on: boolean | undefined, label: string) => string,
    sel: (k: string, label: string, inner: string) => string, skOpts: (list: SketchFeature[], cur: string, none?: string) => string): { title: string; body: string } {
    if (f.kind === "xyz") {
      const u = UNITS[units.current].f;
      const rows = (f.pts ?? []).map((q, i) => `<tr><th scope="row">${i + 1}</th>${q.map((v, j) => `<td><input type="text" inputmode="decimal" class="pm-n" data-cx="${i}:${j}" value="${trimNum(v * u, 4)}" aria-label="${"XYZ"[j]}${i + 1}" /></td>`).join("")}<td><button class="icon" data-crvdel="${i}" title="${esc(t("Delete point"))}" aria-label="${esc(t("Delete point"))} ${i + 1}">✕</button></td></tr>`).join("");
      return { title: t("Curve Through XYZ Points"), body: group(t("Points"), `<table class="pm-pts"><thead><tr><th>#</th><th>X</th><th>Y</th><th>Z</th><th></th></tr></thead><tbody>${rows}</tbody></table>`
          + `<div class="pm-rels"><button class="btn small" data-crv="add">${esc(t("Add point"))}</button><button class="btn small" data-crv="csv">${esc(t("Import CSV…"))}</button></div>`
          + chk("closed", f.closed, t("Closed curve")))
        + `<p class="pm-help muted">${esc(t("A smooth curve through the points in order, in part coordinates ({u}). A CSV or text file has one point per line: x, y, z.", { u: units.current }))}</p>` };
    }
    if (f.kind === "composite") {
      const n = f.edges?.length ?? 0;
      return { title: t("Composite Curve"), body: group(t("Edges to join"), `<p class="pm-count">${esc(n ? t("{n} edge|{n} edges", { n }) : t("None"))}</p>` + (n ? `<button class="btn small" data-crv="clear">${esc(t("Clear edges"))}</button>` : ""))
        + `<p class="pm-help muted pm-ask">${esc(t("Click edges of the model, in any order: they must join end to end into one chain. Use the curve as a sweep path."))}</p>` };
    }
    const chains = sketches.filter(s => !sketchPath(s).error || s.id === f.sketch);
    const nf = f.faces?.length ?? 0;
    return { title: t("Projected Curve"), body: group(t("Sketch to project"), sel("sketch", t("Sketch"), skOpts(chains, f.sketch ?? "", f.sketch ? undefined : t("None"))) + chk("flip", f.flip, t("Reverse projection")))
      + group(t("Faces to project onto"), `<p class="pm-count">${esc(nf ? t("{n} face|{n} faces", { n: nf }) : t("All faces of the part"))}</p>` + (nf ? `<button class="btn small" data-crv="clearf">${esc(t("Clear faces"))}</button>` : ""))
      + `<p class="pm-help muted">${esc(t("The sketch's chain of curves is projected along its normal onto the faces; the nearest piece is kept. Click faces to project onto only those."))}</p>` };
  }

  private bindCurvePanel(pm: HTMLElement, f: CurveFeature, unit: string, upd: (fn: () => void, structural?: boolean) => void) {
    pm.querySelectorAll<HTMLInputElement>("input[data-cx]").forEach(inp => {
      const apply = () => {
        const [i, j] = inp.dataset.cx!.split(":").map(Number);
        let v: number;
        try { v = evaluate(inp.value, "length", unit as never, evalVars(this.doc, unit as never).values); }
        catch (err) { inp.setAttribute("aria-invalid", "true"); toast(t((err as ExprError).key ?? String(err), (err as ExprError).params), true); return; }
        inp.removeAttribute("aria-invalid");
        const q = f.pts?.[i];
        if (!q || q[j] === v) return;
        upd(() => { q[j] = v; });
      };
      inp.addEventListener("change", apply);
      inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); apply(); } });
    });
    pm.querySelectorAll<HTMLButtonElement>("[data-crvdel]").forEach(b => b.addEventListener("click", () => upd(() => { f.pts?.splice(+b.dataset.crvdel!, 1); }, true)));
    pm.querySelectorAll<HTMLButtonElement>("[data-crv]").forEach(b => b.addEventListener("click", () => {
      const a = b.dataset.crv;
      if (a === "add") upd(() => { const pts = (f.pts ??= []); const last = pts.at(-1) ?? [0, 0, 0]; pts.push([last[0] + 10, last[1], last[2]]); }, true);
      else if (a === "clear") upd(() => { f.edges = []; }, true);
      else if (a === "clearf") upd(() => { f.faces = []; }, true);
      else if (a === "csv") {
        askFile(".csv,.txt,.xyz", async file => {
          const pts = parseXyz(await file.text(), 1 / UNITS[units.current].f);
          if (pts.length < 2) { toast(t("The file has fewer than two points (x, y, z per line)."), true); return; }
          upd(() => { f.pts = pts; }, true);
          toast(t("{n} point read|{n} points read", { n: pts.length }));
        });
      }
    }));
  }

  /** Property panel for Combine, Split body, Delete/Keep body and Move/Copy body (FRS 9.10). */
  private bodyPanel(f: BodyFeature, focus: Focus | undefined, group: (legend: string, inner: string) => string,
    numField: (key: string, label: string, n: Num, q: "length" | "angle") => string, chk: (k: string, on: boolean | undefined, label: string) => string): { title: string; body: string } {
    const box = (fc: Focus, label: string, value: string) => `<div class="pm-field"><span>${esc(label)}</span><button class="pm-box${focus === fc ? " focus" : ""}" data-focus="${fc}" translate="no">${esc(value)}</button></div>`;
    const n = (k: number) => t("{n} body|{n} bodies", { n: k });
    const list = f.type === "combine" || f.type === "indent" ? f.tools : f.bodies;
    const clear = list.length ? `<button class="btn small" data-k="clearFaces">${esc(t("Clear bodies"))}</button>` : "";
    const count = this.last?.props?.bodies;
    const status = count ? `<p class="pm-help muted">${esc(t("The part has {n} body|The part has {n} bodies", { n: count }))}</p>` : "";
    const help = `<p class="pm-help muted pm-ask">${esc(t("Click any face of a body to pick it; click it again to drop it."))}</p>`;
    if (f.type === "combine") {
      const o = (v: string, l: string) => `<option value="${v}"${f.op === v ? " selected" : ""}>${esc(l)}</option>`;
      return { title: t("Combine"), body: group(t("Operation type"), `<label class="pm-field"><span>${esc(t("Operation"))}</span><select data-k="op">${o("add", t("Add"))}${o("subtract", t("Subtract"))}${o("common", t("Common"))}</select></label>`)
        + group(t("Main body"), box("main", t("Body"), f.main ? t("Body picked") : t("None")))
        + group(f.op === "subtract" ? t("Bodies to subtract") : t("Bodies to combine"), box("bodies", t("Bodies"), n(f.tools.length)) + clear) + help + status };
    }
    if (f.type === "indent") {
      return { title: t("Indent"), body: group(t("Selections"), box("main", t("Target body"), f.main ? t("Body picked") : t("None"))
          + box("bodies", t("Tool bodies"), n(f.tools.length)) + clear)
        + group(t("Parameters"), chk("cut", f.cut, t("Cut (no wall)")) + (f.cut ? "" : numField("thickness", t("Thickness"), f.thickness, "length")) + numField("clearance", t("Clearance"), f.clearance, "length"))
        + `<p class="pm-help muted">${esc(t("The target body takes the shape of the tool bodies: they are cut out, grown by the clearance, and a wall of the thickness follows them on the side they press into. The tool bodies stay."))}</p>` + help + status };
    }
    if (f.type === "intersect") {
      const regions = this.last?.regions?.[f.id] ?? [];
      const u = UNITS[this.doc.units.length], vol = (v: number) => `${trimNum(v * u.f ** 3, 2)} ${this.doc.units.length}³`;
      const rows = regions.length ? `<ul class="pm-items" aria-label="${esc(t("Regions"))}">${regions.map((r, i) => `<li><label class="chk pm-chk"><input type="checkbox" data-rgn="${i}"${r.out ? "" : " checked"} />${esc(t("Region {n}", { n: i + 1 }))}</label><span class="muted" translate="no">${esc(vol(r.v))}</span></li>`).join("")}</ul>` : `<p class="pm-count">${esc(t("No regions yet"))}</p>`;
      return { title: t("Intersect"), body: group(t("Selections"), box("bodies", t("Bodies and surfaces"), list.length ? t("{n} picked", { n: list.length }) : t("All bodies and surfaces")) + clear)
        + group(t("Regions to keep"), rows + (f.exclude.length ? `<button class="btn small" data-k="keepAll">${esc(t("Keep all"))}</button>` : ""))
        + group(t("Options"), chk("merge", f.merge !== false, t("Merge result")) + chk("consume", f.consume, t("Consume surfaces")))
        + `<p class="pm-help muted">${esc(t("Solids and surfaces cut each other into closed regions. Untick the regions to leave out; the rest replace the picked solids."))}</p>` + status };
    }
    if (f.type === "bsplit") {
      return { title: t("Split"), body: group(t("Trim tool"), box("mplane", t("Plane"), this.refLabel(f.plane)) + `<p class="pm-help muted pm-ask">${esc(t("Click a plane or a flat face in the view or the tree."))}</p>`)
        + group(t("Target bodies"), box("bodies", t("Bodies"), f.bodies.length ? n(f.bodies.length) : t("All bodies it cuts")) + clear) + status };
    }
    if (f.type === "delbody") {
      return { title: t("Body-Delete/Keep"), body: group(t("Type"), chk("keep", f.keep, t("Keep these bodies (delete the rest)")))
        + group(t("Bodies"), box("bodies", t("Picked"), t("{n} picked", { n: f.bodies.length }))
          + (f.bodies.length ? `<button class="btn small" data-k="clearFaces">${esc(t("Clear"))}</button>` : ""))
        + `<p class="pm-help muted pm-ask">${esc(t("Click a face to pick its solid; click again to drop it."))}</p>` + status };
    }
    if (f.type === "scale") {
      const o = (v: string, l: string) => `<option value="${v}"${f.about === v ? " selected" : ""}>${esc(l)}</option>`;
      return { title: t("Scale"), body: group(t("Bodies to scale"), box("bodies", t("Bodies"), f.bodies.length ? n(f.bodies.length) : t("All bodies")) + clear)
        + group(t("Scale parameters"), `<label class="pm-field"><span>${esc(t("Scale about"))}</span><select data-k="about">${o("centroid", t("Centroid"))}${o("origin", t("Origin"))}</select></label>`
          + chk("axes", f.axes, t("Non-uniform (per axis)"))
          + (f.axes ? this.countField("fx", "X", f.fx ?? { v: 1 }) + this.countField("fy", "Y", f.fy ?? { v: 1 }) + this.countField("fz", "Z", f.fz ?? { v: 1 }) : this.countField("factor", t("Scale factor"), f.factor)))
        + help + status };
    }
    if (f.type === "flex") return this.flexPanel(f, box, clear, group, numField, chk, help, status);
    return { title: t("Body-Move/Copy"), body: group(t("Bodies to move/copy"), box("bodies", t("Bodies"), n(f.bodies.length)) + clear + chk("copy", f.copy, t("Copy")))
      + group(t("Translate"), numField("dx", "ΔX", f.dx, "length") + numField("dy", "ΔY", f.dy, "length") + numField("dz", "ΔZ", f.dz, "length"))
      + group(t("Rotate"), box("axis", t("Axis"), this.lineLabel(f.axis)) + (f.axis ? numField("angle", t("Angle"), f.angle ?? { v: Math.PI / 2 }, "angle") : ""))
      + help + status };
  }

  /** The axis the picked bodies are longest along (Flex starts with it as the flex axis). */
  private longAxis(): FlexFeature["axis"] {
    const b = this.last?.props?.box;
    if (!b) return "x";
    const d = [b[1][0] - b[0][0], b[1][1] - b[0][1], b[1][2] - b[0][2]];
    return (["x", "y", "z"] as const)[d.indexOf(Math.max(...d))];
  }

  /** Flex (FR-FT-105) property panel. */
  private flexPanel(f: FlexFeature, box: (fc: Focus, label: string, value: string) => string, clear: string, group: (legend: string, inner: string) => string,
    numField: (key: string, label: string, n: Num, q: "length" | "angle") => string, chk: (k: string, on: boolean | undefined, label: string) => string, help: string, status: string) {
    const o = (v: string, l: string, cur: string) => `<option value="${v}"${cur === v ? " selected" : ""}>${esc(l)}</option>`;
    const sel = (k: string, label: string, opts: [string, string][], cur: string) => `<label class="pm-field"><span>${esc(label)}</span><select data-k="${k}">${opts.map(([v, l]) => o(v, l, cur)).join("")}</select></label>`;
    const axes: [string, string][] = [["x", t("X axis")], ["y", t("Y axis")], ["z", t("Z axis")]];
    const toward = f.toward ?? defaultToward(f.axis);
    // The region's length from the trim planes the rebuild placed (the body's own box is already flexed).
    const len = this.last?.frames[f.id]?.len;
    const L = len && len.length >= 2 ? len[1] - len[0] : 0;
    const u = UNITS[this.doc.units.length];
    const radius = f.kind === "bend" && L > 0 && Math.abs(f.angle.v) > 1e-9 ? `<p class="pm-help muted">${esc(t("Bend radius: {r}", { r: `${trimNum((L / Math.abs(f.angle.v)) * u.f, 3)} ${this.doc.units.length}` }))}</p>` : "";
    const params = f.kind === "bend" || f.kind === "twist" ? numField("angle", t("Angle"), f.angle, "angle") + radius
      : f.kind === "taper" ? this.countField("factor", t("Taper factor"), f.factor ?? { v: 0.5 })
      : numField("distance", t("Distance"), f.distance ?? { v: 10 }, "length");
    return { title: t("Flex"), body: group(t("Flex input"), box("bodies", t("Bodies for flex"), f.bodies.length ? t("{n} body|{n} bodies", { n: f.bodies.length }) : t("All bodies")) + clear
        + sel("kind", t("Type"), [["bend", t("Bending")], ["twist", t("Twisting")], ["taper", t("Tapering")], ["stretch", t("Stretching")]], f.kind)
        + params + chk("hard", f.hard !== false, t("Hard edges")))
      + group(t("Trim planes"), numField("trim1", t("Trim plane 1 offset"), f.trim1 ?? { v: 0 }, "length") + numField("trim2", t("Trim plane 2 offset"), f.trim2 ?? { v: 0 }, "length"))
      + group(t("Triad"), sel("axis", t("Flex axis"), axes, f.axis)
        + (f.kind === "bend" ? sel("toward", t("Bend towards"), axes.filter(([v]) => v !== f.axis), toward) : "")
        + chk("tcentre", !f.origin, t("Triad at the centre of the bodies"))
        + (f.origin ? f.origin.map((c, i) => `<label class="pm-field"><span>${esc(t("Triad {a}", { a: "XYZ"[i] }))}</span><span class="pm-in"><input type="text" inputmode="decimal" data-k="o${"xyz"[i]}" value="${esc(trimNum(c * UNITS[units.current].f, 6))}" spellcheck="false" /><span class="muted">${esc(units.current)}</span></span></label>`).join("") : ""))
      + `<p class="pm-help muted">${esc(t("The bodies change between the trim planes (orange); past them they move along as solid pieces. Drag the arrows to move the trim planes. The triad stays put."))}</p>` + help + status };
  }

  /** A positive number field that takes fractions (revolutions). */
  private countField(key: string, label: string, n: Num) {
    return `<label class="pm-field"><span>${esc(label)}</span><span class="pm-in"><input type="text" inputmode="decimal" data-num="${key}" data-q="number" value="${esc(n.expr ?? trimNum(n.v, 6))}" spellcheck="false" /></span></label>`;
  }

  /** Dangling On edge relations (FR-SK-064): what to do about them. */
  private danglingBox(ed: SketchEditor) {
    const n = ed.sk.rels.filter(r => r.ext && r.dangling).length;
    if (!n) return "";
    const first = ed.danglingRels()[0];
    return `<div class="pm-sec pm-dangling" role="status"><p>⚠ ${esc(t("{n} converted curves lost their model edge (dangling). Re-attach them to another edge, or delete the relations to keep the curves free.", { n }))}</p>`
      + `<div class="pm-rels"><button class="btn small" data-reattach="${first.id}">${esc(t("Re-attach"))}</button><button class="btn small danger" data-a="deldangling">${esc(t("Delete dangling relations"))}</button></div>`
      + (ed.reattaching ? `<p class="muted">${esc(t("Click the model edge the curve should follow now."))}</p>` : "")
      + `</div>`;
  }

  /** One dimension selected: its name, as expressions use it (FR-SK-065). */
  private dimNameBox(ed: SketchEditor) {
    const ids = [...ed.selection];
    const d = ids.length === 1 ? ed.sk.dims.find(x => x.id === ids[0]) : undefined;
    if (!d) return "";
    return `<div class="pm-sec"><h4>${esc(t("Dimension"))}</h4><label class="pm-field"><span>${esc(t("Name"))}</span><span class="pm-in"><input type="text" data-a="dimname" data-id="${d.id}" value="${esc(d.name)}" spellcheck="false" translate="no" /><span class="muted" translate="no">@${esc(ed.sk.name)}</span></span></label></div>`;
  }

  private relationList(ed: SketchEditor) {
    const sk = ed.sk;
    const bad = new Set(ed.info.conflicting ?? []);
    // A block instance's holding fix is not the user's relation.
    const rels = sk.rels.filter(r => !(r.t === "fix" && r.id.includes("~") && sk.inserts?.some(i => r.id === `${i.id}~fix`)));
    if (!rels.length) return `<p class="muted">${esc(t("None yet."))}</p>`;
    const sel = ed.selection;
    const shown = sel.size ? rels.filter(r => sel.has(r.id) || r.e.some(x => sel.has(x))) : rels;
    return (sel.size ? `<p class="muted">${esc(t("Relations of the selection:"))}</p>` : "")
      + `<ul class="pm-rel-list">${shown.map(r => `<li${bad.has(r.id) ? ' class="pm-err"' : r.dangling ? ' class="pm-dangling"' : ""}><span class="rel-row">${relPic(r.ext ? "edge" : r.t)}<button class="link" data-selrel="${r.id}">${esc(t(relName(r)))}</button>${bad.has(r.id) ? ` · ${esc(t("conflicting"))}` : r.dangling ? ` · ${esc(t("dangling"))} <button class="link" data-reattach="${r.id}">${esc(t("Re-attach"))}</button>` : ""}</span><button class="icon" data-delrel="${r.id}" title="${esc(t("Delete"))}" aria-label="${esc(t("Delete"))} ${esc(t(relName(r)))}">✕</button></li>`).join("")}</ul>`;
  }

  /** Exact body properties from the last rebuild (density 1). */
  bodyProps() { return this.last?.props ?? null; }

  /** The part's mass property override (FR-MAT-004), if any. */
  /** The weldment Cut List dialog; typed item properties go into `PartDoc.cutProps` as one undo step each. */
  cutList() {
    showCutList(this.cutItems(), this.doc, (key, p) => this.store?.change("Cut list properties", d => {
      const all = { ...(d.cutProps ?? {}) };
      if (Object.keys(p).length) all[key] = p; else delete all[key];
      if (Object.keys(all).length) d.cutProps = all; else delete d.cutProps;
    }), s => this.store?.change("Stock bar length", d => {
      if (Object.keys(s).length) d.stock = s; else delete d.stock;
    }));
  }

  massOverride() { return this.store?.doc.massOverride ?? null; }

  /** The part's material (null = not specified), for the mass panel's note. */
  partMaterial() { return this.store?.doc.material ?? null; }

  /** The open sketch's normal (Normal to). */
  sketchNormal(): V3 | null { const m = this.mode; return m.kind === "sketch" ? m.editor.frame.n : null; }

  /** The normal of the standard or reference plane selected in the tree or the view, if any. */
  selectedPlaneNormal(): V3 | null {
    const id = this.selected;
    if (!id) return null;
    if (id.startsWith("std:")) return STD_FRAMES[id.slice(4) as "XY" | "XZ" | "YZ"]?.n ?? null;
    return this.store?.feature(id)?.type === "plane" ? this.last?.frames[id]?.n ?? null : null;
  }

  /** Test and debug handle. */
  debug() {
    const self = this;
    return { get store() { return self.store; }, last: () => this.last, mode: () => this.mode, sk3: () => this.sk3, editor: () => (this.mode.kind === "sketch" ? this.mode.editor : null), rebuild: () => this.rebuild(), panel: () => this.renderPanel(), kernel: this.kernel,
      faceName: (x: number, y: number) => { const h = this.host.faceAt(x, y); return h ? this.faceRef(h.faceId)?.name ?? null : null; } };
  }
}

// ---------- helpers ----------

function downloadBlob(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

function pushEdge(pos: number[], ed: EdgeInfo) {
  const p = ed.pts;
  for (let i = 0; i + 5 < p.length; i += 3) pos.push(p[i], p[i + 1], p[i + 2], p[i + 3], p[i + 4], p[i + 5]);
}

/** Line segments of a sketch's curves in world space (for sketches shown outside the sketcher); `cons` = only its construction curves. */
function sketchSegments(sk: SketchFeature, f: Frame, cons = false): number[] {
  const pts = new Map<string, [number, number]>([[ORIGIN, [0, 0]]]);
  for (const e of sk.ents) if (e.t === "point") pts.set(e.id, [e.x, e.y]);
  const w = (p: [number, number]) => [f.o[0] + f.x[0] * p[0] + f.y[0] * p[1], f.o[1] + f.x[1] * p[0] + f.y[1] * p[1], f.o[2] + f.x[2] * p[0] + f.y[2] * p[1]];
  const out: number[] = [];
  const seg = (a: [number, number], b: [number, number]) => out.push(...w(a), ...w(b));
  const arc = (c: [number, number], r: number, a0: number, a1: number) => {
    const n = Math.max(8, Math.ceil(((a1 - a0) / (2 * Math.PI)) * 64));
    for (let i = 0; i < n; i++) {
      const u = a0 + ((a1 - a0) * i) / n, v = a0 + ((a1 - a0) * (i + 1)) / n;
      seg([c[0] + r * Math.cos(u), c[1] + r * Math.sin(u)], [c[0] + r * Math.cos(v), c[1] + r * Math.sin(v)]);
    }
  };
  for (const e of sk.ents) {
    if (!e.cons !== !cons || ("ref" in e && e.ref) || e.t === "point") continue;
    if (e.t === "line") seg(pts.get(e.a)!, pts.get(e.b)!);
    else if (e.t === "circle") arc(pts.get(e.c)!, e.r, 0, 2 * Math.PI);
    else if (e.t === "arc") {
      const c = pts.get(e.c)!, a = pts.get(e.a)!, b = pts.get(e.b)!;
      const a0 = Math.atan2(a[1] - c[1], a[0] - c[0]);
      let a1 = Math.atan2(b[1] - c[1], b[0] - c[0]);
      while (a1 <= a0) a1 += 2 * Math.PI;
      arc(c, Math.hypot(a[0] - c[0], a[1] - c[1]), a0, a1);
    } else if (e.t === "ellipse") {
      const E = ellOf(pts.get(e.c)!, pts.get(e.a)!, pts.get(e.b)!);
      const t0 = e.p0 && e.p1 ? ellParam(E, pts.get(e.p0)!) : 0;
      const line = e.p0 && e.p1 ? ellPts(E, t0, ellSweep(t0, ellParam(E, pts.get(e.p1)!)), 48) : ellPts(E, 0, 2 * Math.PI, 64);
      for (let i = 0; i + 1 < line.length; i++) seg(line[i], line[i + 1]);
    } else if (e.t === "spline" && e.pts.length >= 2) {
      const line = bezPts(entBezier(e, q => pts.get(q)!), 16);
      for (let i = 0; i + 1 < line.length; i++) seg(line[i], line[i + 1]);
    }
    else if (e.t === "text") for (const line of textPolys(e, pts.get(e.p)!, textPath(sk.ents, e))) for (let i = 0; i + 1 < line.length; i++) seg(line[i], line[i + 1]);
  }
  return out;
}

/** A cosmetic thread's rings as line segments: one at the start, and with `both` one at the end and four lines along it. */
function threadRings(g: { c: V3; ax: V3; d: number; L: number; both?: boolean }): number[] {
  const n = g.ax, r = g.d / 2, segs: number[] = [], ref: V3 = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const x: V3 = [n[1] * ref[2] - n[2] * ref[1], n[2] * ref[0] - n[0] * ref[2], n[0] * ref[1] - n[1] * ref[0]], l = Math.hypot(...x);
  const u: V3 = [x[0] / l, x[1] / l, x[2] / l], v: V3 = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  const at = (a: number, s: number) => [0, 1, 2].map(i => g.c[i] + n[i] * s + r * (u[i] * Math.cos(a) + v[i] * Math.sin(a)));
  for (const s of g.both ? [0, g.L] : [0]) for (let k = 0; k < 48; k++) segs.push(...at((k / 48) * Math.PI * 2, s), ...at(((k + 1) / 48) * Math.PI * 2, s));
  if (g.both) for (let k = 0; k < 4; k++) segs.push(...at((k * Math.PI) / 2, 0), ...at((k * Math.PI) / 2, g.L));
  return segs;
}

/** Whether view face i belongs to one of the bodies `keys` (the worker lists shown faces body by body). */
function bodyFaces(bodies: { key: string; faces?: number }[], keys: string[]): (i: number) => boolean {
  const ranges: [number, number][] = [];
  let at = 0;
  for (const b of bodies) { const n = b.faces ?? 0; if (keys.includes(b.key)) ranges.push([at, at + n]); at += n; }
  return i => ranges.some(([a, z]) => i >= a && i < z);
}

/** A sketch with closed regions (usable as a sweep or loft profile). */
const sketchProfileOk = (s: SketchFeature) => !sketchProfile(s).error;
/** A sketch a Planar Surface can use: closed profiles, or curves that cross or branch but still bound regions to pick (FR-FT-010). */
const sketchRegionsOk = (s: SketchFeature) => sketchProfileOk(s) || sketchRegions(s).length > 0;
/** Features with Selected Contours (FR-FT-010). */
type ContourFeature = ExtrudeFeature | RevolveFeature | PlaneSurfFeature;
/** Fill and outline of picked Selected Contours: orange for material added, the cut preview's yellow for a cut. */
const CONTOUR_BOSS = [0xf08c00, 0xd9480f] as const;
const CONTOUR_CUT = [0xffd43b, 0xe8a800] as const;
const hasContours = (f: Feature): f is ContourFeature => f.type === "extrude" || f.type === "revolve" || f.type === "planesurf";
/** A sketch that is one open chain of curves (a rib line). */
const sketchOpenOk = (s: SketchFeature) => { const p = sketchPath(s); return !p.error && !p.closed; };
/** A sketch with no closed region whose curves (less the revolve axis) make one open chain: a thin wall's profile. */
const openProfile = (s: SketchFeature, axis?: string) => {
  const skip = axis ? new Set([axis]) : undefined;
  // A revolve keeps a line on the axis when the profile only closes with it (kernel axSkip): closed, no thin wall.
  if (!sketchProfile(s, skip).error || (axis && !sketchProfile(s).error)) return false;
  const own = axis ? { ...s, ents: s.ents.filter(e => e.id !== axis) } : s;
  return sketchOpenOk(own);
};

/** A sketch that can be a profile: closed regions, or one chain of curves (a thin wall). */
const profileOk = (s: SketchFeature) => !sketchProfile(s).error || !sketchPath(s).error;
/** The id of the one line a sketch holds when it holds nothing else (points aside): an axis drawn on its own. */
function loneLine(s: SketchFeature): string | null {
  const curves = s.ents.filter(e => e.t !== "point" && !("ref" in e && e.ref));
  return curves.length === 1 && curves[0].t === "line" ? curves[0].id : null;
}
/** The value of a revolve's axis in its Axis list. */
function axisValue(f: { axis: string; axisRef?: LineRef }): string {
  if (f.axis || !f.axisRef) return f.axis;
  const a = f.axisRef;
  return a.sk ? `sk:${a.sk.sketch}:${a.sk.ent}` : a.axis ? `ax:${a.axis}` : a.std ? `std:${a.std}` : a.edge ? "edge" : "";
}
/** Sets a revolve's axis from its Axis list. */
function setAxisValue(f: { axis: string; axisRef?: LineRef }, v: string) {
  if (v === "edge" || v === axisValue(f)) return;
  f.axis = "";
  delete f.axisRef;
  if (v.startsWith("sk:")) { const i = v.indexOf(":", 3); f.axisRef = { sk: { sketch: v.slice(3, i), ent: v.slice(i + 1) } }; }
  else if (v.startsWith("ax:")) f.axisRef = { axis: v.slice(3) };
  else if (v.startsWith("std:")) f.axisRef = { std: v.slice(4) as "X" };
  else f.axis = v;
}

/** The sweep flyout's commands (FRS 9.9). */
/** Flyout buttons of the Features tab (FR-UI-011): related commands share one button that shows the last one used. */
/** Commands Ctrl+K leaves out while a sketch is open (the rest exit the sketch and start on it). */
const FROM_SKETCH_SKIP = new Set(["sketch", "import", "save", "step", "filter", "undo", "redo", "smflat", "smdxf", "smdwg", "smprops"]);

/** The sketch bar's menus of commands (the drawing tools have their own groups). */
const SK_FLY: Record<string, string[]> = {
  skmirror: ["skmirror", "skdynmirror", "sklpat", "skcpat"], skmove: ["skmove", "skrot", "skscale", "skstretch"], skins: ["skdxf", "skpic", "skblock", "skinsblk"],
};
const CM_FLY: Record<string, string[]> = {
  sweep: ["sweep", "loft", "boundary"],
  sweepcut: ["sweepcut", "loftcut", "boundarycut"],
  pattern: ["lpattern", "cpattern", "mirror", "spattern", "tpattern", "cvpattern", "fpattern"],
  plane: ["plane", "axis", "point", "csys", "extrefs"],
  curves: ["helix", "sketch3d", "xyzcurve", "compcurve", "projcurve", "split"],
  bodies: ["import", "heal", "combine", "indent", "dome", "wrap", "intersect", "bsplit", "movebody", "delbody", "scale", "flex", "deform", "savebodies"],
  direct: ["moveface", "delface", "recall", "recognize", "recblend", "recext"],
};

const P3_TOOLS = (): [string, string, string][] => [
  ["sweep", t("Sweep"), t("Swept boss: a profile (or a circle) along a path")],
  ["sweepcut", t("Cut-Sweep"), t("Swept cut: removes a profile moved along a path")],
  ["loft", t("Loft"), t("Lofted boss: through two or more profiles")],
  ["loftcut", t("Cut-Loft"), t("Lofted cut: removes material through two or more profiles")],
  ["boundary", t("Boundary Boss/Base"), t("Boundary boss: profiles one way, curves the other, the surface follows both")],
  ["boundarycut", t("Boundary Cut"), t("Boundary cut: removes material bounded by profiles and curves")],
  ["helix", t("Helix/Spiral"), t("Helix: a curve round a sketch circle, for springs and threads")],
  ["sketch3d", t("3D Sketch"), t("3D sketch: lines and splines in space, for sweep paths")],
  ["xyzcurve", t("Curve Through XYZ Points"), t("3D curve through points typed in or read from a CSV file")],
  ["compcurve", t("Composite Curve"), t("Composite curve: model edges joined into one curve")],
  ["projcurve", t("Projected Curve"), t("Projected curve: a sketch projected onto faces")],
  ["rib", t("Rib"), t("Rib: a thin wall from an open sketch line to the body")],
  ["split", t("Split Line"), t("Split line: project a sketch onto faces to split them")],
  ["import", t("Insert body"), t("Insert body: a part, STEP, IGES or BREP file into this part, with check and heal")],
  ["heal", t("Check-Heal"), t("Check and heal: sew gaps, fix faces and close shells into solids, with a before and after report")],
  ["combine", t("Combine"), t("Combine bodies: add, subtract or keep the common part")],
  ["savebodies", t("Save Bodies"), t("Save bodies: each solid body becomes a part file, with an assembly that puts them together")],
  ["indent", t("Indent"), t("Indent: a body takes the shape of tool bodies pressed into it, with a wall or as a cut")],
  ["dome", t("Dome"), t("Dome: a flat face bulges out (or in) by a distance, round faces as a spherical or elliptical cap")],
  ["wrap", t("Wrap"), t("Wrap: a closed sketch wrapped round a cylindrical face, raised (emboss) or sunk (deboss)")],
  ["intersect", t("Intersect"), t("Intersect: solids and surfaces cut each other into regions; keep the ones you want")],
  ["bsplit", t("Split"), t("Split bodies with a plane into separate bodies")],
  ["movebody", t("Body-Move/Copy"), t("Move or copy bodies: translate and rotate")],
  ["delbody", t("Body-Delete/Keep"), t("Delete bodies, or keep only the picked ones")],
  ["scale", t("Scale"), t("Scale bodies: uniform or per axis, about the centroid or the origin")],
  ["flex", t("Flex"), t("Flex: bend, twist, taper or stretch bodies between two trim planes")],
  ["deform", t("Deform"), t("Deform: push a face at a point, move edges onto a curve, push one body with another, or shape a face by its control points")],
  ["moveface", t("Move Face"), t("Move face: push flat faces out or in along their normals, on any body")],
  ["delface", t("Delete Face"), t("Delete face: remove faces and heal the gap, on any body")],
  ["recall", t("Recognize Features"), t("Recognize features: the body's base, pockets, bosses, holes, fillets and chamfers become features you can edit, in modelling order")],
  ["recognize", t("Recognize Holes"), t("Recognize holes: round holes in the body become Hole features you can edit")],
  ["recblend", t("Recognize Fillets"), t("Recognize fillets and chamfers: the body's fillets and chamfers become Fillet and Chamfer features you can edit")],
  ["recext", t("Recognize Extrudes"), t("Recognize extrudes: pockets and bosses of the body become sketches with Extrude features you can edit")],
];

/** The surface flyout's commands (FRS 9.11). */
type SurfTool = "planesurf" | "extsurf" | "offsurf" | "knit" | "thicken" | "replaceface" | "revsurf" | "loftsurf" | "sweepsurf" | "trimsurf" | "fillsurf" | "extendsurf" | "untrimsurf";
const SURF_TYPES: ReadonlySet<string> = new Set(["planesurf", "extsurf", "offsurf", "knit", "thicken", "replaceface", "revsurf", "loftsurf", "sweepsurf", "trimsurf", "fillsurf", "extendsurf", "untrimsurf"]);
/** The 3D curve commands in Sweep ▾ (FR-FT-085). */
type CurveTool = "xyzcurve" | "compcurve" | "projcurve" | "sketch3d";
/** A sweep path's select value: h:/c:/s: + id. */
const pathKey = (p: SweepPath) => `${"helix" in p ? "h" : "curve" in p ? "c" : "s"}:${pathId(p)}`;
const pathOf = (v: string): SweepPath | null => !v ? null : v.startsWith("h:") ? { helix: v.slice(2) } : v.startsWith("c:") ? { curve: v.slice(2) } : { sketch: v.slice(2) };
const SURF_TOOLS = (): [SurfTool, string, string][] => [
  ["extsurf", t("Extruded Surface"), t("Extruded surface: sketch curves swept into open surfaces")],
  ["revsurf", t("Revolved Surface"), t("Revolved surface: sketch curves turned about a line")],
  ["loftsurf", t("Lofted Surface"), t("Lofted surface: an open surface through profile sketches")],
  ["sweepsurf", t("Swept Surface"), t("Swept surface: sketch curves, open or closed, moved along a path")],
  ["planesurf", t("Planar Surface"), t("Planar surface: a flat surface inside a closed sketch")],
  ["offsurf", t("Offset Surface"), t("Offset surface: copies of faces at a distance")],
  ["fillsurf", t("Filled Surface"), t("Filled surface: a patch across an opening of a surface")],
  ["trimsurf", t("Trim Surface"), t("Trim a surface with a plane or another surface")],
  ["extendsurf", t("Extend Surface"), t("Extend a surface past its edges")],
  ["untrimsurf", t("Untrim Surface"), t("Untrim a surface: back to its natural bounds, or fill its holes")],
  ["knit", t("Knit Surface"), t("Knit surfaces into one, or into a solid when they close a volume")],
  ["thicken", t("Thicken"), t("Thicken a surface into a solid")],
  ["replaceface", t("Replace Face"), t("Replace faces of a solid with a surface")],
];

/** The command icons (icons/set.ts has the pictures): most commands carry their picture's name. */
const ICON_SVG: Record<string, string> = {
  ...SM_ICONS,
  ...iconSet(same(
    "extsurf", "planesurf", "offsurf", "knit", "revsurf", "loftsurf", "trimsurf", "fillsurf", "extendsurf",
    "untrimsurf", "intersect", "replaceface", "thicken", "sweep", "sweepcut", "loft", "loftcut", "boundary",
    "boundarycut", "import", "combine", "indent", "bsplit", "movebody", "scale", "flex", "deform", "delbody", "dome",
    "wrap", "moveface", "savebodies", "heal", "recognize", "recblend", "recall", "recext", "delface", "split", "rib",
    "sketch3d", "compcurve", "projcurve", "sweepsurf", "helix", "sketch", "extrude", "cut", "revolve", "fillet",
    "chamfer", "undo", "redo", "save", "exit", "normal", "edit", "editsk", "thread", "hole", "shell", "draft",
    "mirror", "lpattern", "spattern", "tpattern", "fpattern", "cvpattern", "cpattern", "filter", "skdynmirror",
    "skmirror", "sklpat", "skcpat", "skscale", "skstretch", "sksec", "skinsblk", "axis", "point", "csys", "plane",
  )),
  ...iconSet({
    xyzcurve: "curve", step: "export", "sel:faces": "face", "sel:edges": "edge", "sel:vertices": "vertex",
    skmove: "move", skrot: "rotate", skblock: "block", skpic: "picture", skdxf: "dxf", cons: "construction",
    "sk:select": "select", "sk:line": "skline", "sk:rect": "skrect", "sk:crect": "skcrect", "sk:circle": "skcircle",
    "sk:arc": "skarc", "sk:point": "skpoint", "sk:text": "sktext", "sk:pcircle": "skpcircle",
    "sk:circle3": "skcircle3", "sk:tarc": "sktarc", "sk:cline": "skcline", "sk:mline": "skmline",
    "sk:arc3": "skarc3", "sk:polygon": "skpolygon", "sk:trim": "trim", "sk:spline": "skspline",
    "sk:ellipse": "skellipse", "sk:sspline": "sksspline", "sk:parabola": "skparabola", "sk:conic": "skconic",
    "sk:eqn": "skeqn", "sk:earc": "skearc", "sk:slot": "skslot", "sk:rect3": "skrect3", "sk:crect3": "skcrect3",
    "sk:pgram": "skpgram", "sk:cslot": "skcslot", "sk:aslot": "skaslot", "sk:aslot3": "skaslot3",
    "sk:extend": "skextend", "sk:split": "splitEnt", "sk:segment": "sksegment", "sk:jog": "skjog",
    "sk:chamfer": "skchamfer", "sk:offset": "skoffset", "sk:intersect": "skintersect", "sk:convert": "skconvert",
    "sk:fillet": "skfillet", "sk:dim": "dim", "sk:hord": "skhord", "sk:vord": "skvord",
  }),
};
Object.assign(ICON_SVG, WELD_ICONS);
