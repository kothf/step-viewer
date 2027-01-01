// Assembly mode (FRS 10, P4 slice 1): the assembly tree, Insert component, move/rotate (drag in the
// view or type the pose), fixed/floating, hide, delete, save and open .mcadasm. The kernel places the
// components (src/kernel/assembly.ts) and the viewer shows one part per component, so the measuring
// tools work across components as for an imported assembly.
import { chev, icon, iconSet } from "../icons";
import { canJoin, settleJoins } from "../model/joined";
import { menuIcon } from "../menuIcons";
import { syncReadOnlyBar, readOnlySaveToast } from "../pdm/roBar";
import { wireClearBox } from "../boxClearUi";
import { getPref, setPrefs } from "../prefs";
import type { ExportMesh } from "../kernel/occ";
import type { VaultTie } from "../pdm/panel";
import type { NamedViews } from "../viewer/navigation";
import { MATE_LABEL, mateName } from "./mateName";
import type { NamedView } from "../model/types";
import * as THREE from "three";
import { penetrates } from "./clash";
import { KERNEL_OFFLINE_TEXT, kernelOffline, ModelKernel, type ImportedBody } from "../model/kernelClient";
import type { ModelSnap } from "../drawing/drawing.worker";
import { dependants, newPart, setSuppressed as suppressFeature, uid } from "../model/doc";
import { PART_EXT, toJson, unpackPart } from "../model/file";
import { journalDrop } from "../model/journal";
import { overwriteAsk, saveFailText, writeHandle } from "../saveFile";
import { t, onLangChange } from "../i18n";
import { featureGlyph, featureLabel, statusText } from "../model/controller";
import { setStdName, STD_LABEL } from "../model/stdNames";
import { stdLabel } from "../stdLabel";
import { renameField } from "../renameField";
import { deleteFeature as dropFeature, featureNameProblem, flatRows, frozenFeature, onlyImported, partRows, renameFeature, tidyPart, type PartRow } from "../model/partRows";
import { panelLack, askFileName, confirmModal, focusPanel, toast, untoast } from "../ui";
import { pickColour } from "../colorPick";
import { askAsmProps } from "./propsDlg";
import { ModifyBox } from "../modifyBox";
import { ASM_EXT, packAsm, unpackAsm, unpackAsmFile } from "./file";
import { encodeAsmPreview, packAsmPreview, placedPreview, placedText, readAsmPreview } from "./preview";
import { encodePreview } from "../model/preview";
import { asmCtxMark, BAD_FILE_CHARS, nextPartName } from "./inPlace";
import { barHtml, hideCtxBar, ctxBarTakes, showCtxBar, type BarItem } from "./ctxBar";
import { copyDoc, entryAt, linkPath } from "../docLinks";
import { IDENTITY, applyDir, applyPoint, compose, fromPose, invert, poseAngles, reflection, rotation, translation } from "./math";
import { activateState, addState, deleteState } from "./states";
import { stepName } from "./steps";
import { activateConfig, addConfig, deleteConfig, partUsed } from "./configs";
import { activate as activatePartConfig } from "../model/configs";
import { refreshExprs } from "../model/params";
import { ctxEdgeParts, holdsAssembly, syncAsmContext } from "./ctxSync";
import { moveEdgeGeo, type CtxComp, type CtxEdgeSeen, type PartContext } from "../model/context";
import { followMateRefs } from "./mateRefind";
import { partRefs, refKind, edgeRef, originOf, pathGeo, pathRefOf, ORIGIN_REFS, type OriginRef } from "./refGeo";
import { routeMetrics, routeOf, routePart, withRoute } from "../route/route";
import { sizeForHole as pipeForHole, sizeRow, sizesOf } from "../route/sizes";
import { cableDraftOf, cableDraftProblem, cableFeature, cablePath, cableWarnings, newCable, seatClips, type CableDraft } from "../route/asmCable";
import { cablePanelHtml, showCableCuts } from "../route/cablePanel";
import { cableMetrics, cablePart, cableSketch, clipOf, clipPart, clipSize, clipTf, isClip, routePoints } from "../route/cable";
import { draftFeature, draftPath, draftProblem, routeBom, syncRoute, type RouteDraft } from "../route/asmRoute";
import { routePanelHtml, showRouteCuts, shownDesc } from "../route/panel";
import { arrangePicks } from "./matePicks";
import { alignField, alignNow, camOff, dirOf, mateDefaults, mechFits, typesFor, placeGeo, tangentSide, tangentSides, type Geo, type SolveResult } from "./solver";
import { pathNearestWorld } from "./pathCurve";
import { matchingHoles, partHoles, swapRef, usedFaces, type HoleInfo } from "./similarHoles";
import { camLoop, camRefOf, camGeoOf } from "./camProfile";
import { folderPath, hashBytes, planLinks, type LinkFile } from "./links";
import { baseFrom, joinPath, liftLinks, fileIn, folderIn, fsaDir, hasRefs, resolveRefs, findMoved, writeRefs, rebase, type RefBase, type ResolveResult } from "./refs";
import { asmFolder, folderAccess, foldersOk, pickFolder, rememberAsmFolder } from "./folders";
import { folderOf } from "../desktop";
import { docRowHtml, docRows, type DocRow, type OpenDoc } from "../openDocs";
import { askFile, askFiles } from "../pickFile";
import { packResults, resultsHead, resultsName, resultsOf, stableJson, takeResults } from "../sim/resultsFile";
import { MCMASTER, mcmasterPart, tagVendor, vendorOf } from "./vendor";
import { pickMaterial } from "../materialPicker";
import { evaluate } from "../model/expr";
import { keepPlace } from "../keepFocus";
import { isLongPress } from "../longPress";
import { lassoMode, mergeSel, rectRegion, regionProbe, type Rect, type Region as SelArea } from "../boxSelect";
import { SelDrag } from "../selDrag";
import { findMaterial, toRef, type MatRef } from "../tools/materials";
import { FASTENERS, STANDARD_FAMILIES, TOOLBOX_GROUPS, defaultLength, familyOf, fastenerInfo, fastenerOfId, fastenerLengths, fastenerName, fastenerPart, fastenerSizes, lengthFor, lengthLabel, searchFasteners, sizeForHole, sizeInSearch, sizeForThread, type FastenerKind, type Row, type StandardFamily, type ToolboxGroup } from "./fasteners";
import { utsName } from "./toolboxTables";
import { FROM_INSIDE } from "./panelParts";
import type { PRow } from "./panelSteps";
import { isSocketKind, socketFamily, type SocketKind } from "./sockets";
import { isTransformerKind, transformerNeeds } from "./transformers";
import { CHASSIS_ON_HOLE, chassisNeeds, isChassisKind } from "./chassisParts";
import { indicatorNeeds, isIndicatorKind } from "./indicators";
import { plugOf, socketTakes, socketsFor, tubeInSocket } from "./socketFit";
import { ON_SCREW_HOLE, connectorNeeds, isConnectorKind } from "./connectors";
import { fastenerShape, shapeSvg, shapeVolume, withTube, type ToolShape } from "./toolboxShape";
import { fanById, fanRatings } from "../flow/fans";
import { ASM_HOME, planeIdOf, placePlanes, stdKeyOf, STD_PLANES, usersOf, withPlanes, worldRef, type StdPlane } from "./planes";
import { onViewItems } from "../viewItems";
import { componentPlanes, featRow, PlaneTool, rowFeature, rowRef } from "./planeTool";
import { solveAsm } from "./solveAsm";
import { applySolved, autoExplode, expandPatterns, explodeAt, explodeOffsets, flattenSubs, mirrorAxis, mirrorTf, patternSteps, solveView, topOf, type Expanded } from "./patterns";
import { STOPPED, type AsmFeatureStatus } from "../model/kernelClient";
import type { AsmComponentStatus, AsmDoc, AsmFeature, AsmPlane, CompPattern, Component, ExplodeStep, ExplodeView, Mate, MateRef, MirrorHand, MateType, Tf } from "./types";
import type { BodyProps, Feature, Frame, PartDoc, PlaneRef, RouteEnd, V3 } from "../model/types";
import { bodyMasses, combine, rotateSym, type MassBody, type OwnBody } from "../tools/inertia";
import type { PartData, TreeNode } from "../topology";
import type { Viewer } from "../viewer/Viewer";
import { materialTone, NO_COLOR, type AutoPart } from "../viewer/autoColor";
import { snap, restore, sameSnap, isSnapOf, snapSize, type Snap } from "../undoSnap";

/** Open part, Edit in context, Insert part in place or Open sub-assembly: the document that gets a tab of its own. */
export interface OpenRequest {
  doc: PartDoc | AsmDoc;
  fileName: string;
  /** The entry in the assembly's `parts` (`<key>/<key>` inside a sub-assembly). */
  key: string;
  /** The assembly around the part (Edit in context). */
  ctx?: PartContext;
  /** Its own file, when the assembly's folder is open: Save writes there. */
  handle?: FileSystemFileHandle;
  /** The assembly holds changes that file does not have yet. */
  unsaved?: boolean;
  /** A sub-assembly's folder and its files as last read. */
  folder?: FileSystemDirectoryHandle;
  refBase?: RefBase;
  /** A new part: the plane its first sketch goes on, and the component it becomes. */
  first?: PlaneRef;
  place?: { id: string };
  /** A feature or sketch of the part to edit at once; the assembly is shown again when that is done. */
  edit?: { feature: string; sketch: boolean };
}

export interface AsmHost {
  viewer: Viewer;
  /** Names of the open documents (tab labels less the extension), so a new assembly takes a free name. */
  openNames?(): string[];
  /** An assembly was saved to a file (File ▸ recent documents). */
  saved?(name: string, bytes: Uint8Array): void;
  /** The assembly wrote these part files: open tabs of the same parts save to them from now on. */
  partFiles?(files: { id: string; json: string; name: string; handle: FileSystemFileHandle }[], subs: AsmDoc[]): void;
  vp: HTMLElement;
  /** Shows the placed components (one part each); `first` fits the view like a newly opened file. */
  show(parts: PartData[], tree: TreeNode, first: boolean): void;
  /** The component part index under a screen point, if any. */
  partAt(x: number, y: number): { idx: number; face: number; point: V3 } | null;
  /** The edge (or, with `end`, the vertex at its start 0 / end 1) close to a screen point, for mate references. */
  edgeAt?(x: number, y: number): { idx: number; edge: number; end?: 0 | 1 } | null;
  /** Every component face along the ray under a screen point, front to back (Select Other). */
  facesAt?(x: number, y: number): { idx: number; face: number }[];
  /** Select other (FR-SEL-004), as in the part controller: how many faces and edges lie under a point, the list of them, and whether one is being picked. */
  othersUnder?(x: number, y: number): number;
  selectOther?(x: number, y: number): void;
  forced?(): boolean;
  setDoc(label: string): void;
  selectLeftTab(tab: string): void;
  /** Another document kind takes over (the part modeller closes). */
  leaveOthers(): void;
  /** An assembly was opened or made (document tabs). */
  opened?(label: string): void;
  /** Parts, assemblies and models open in other document tabs, for Insert and Replace component. */
  openDocs?(): OpenDoc[];
  /** Shows a component's part or sub-assembly in a tab of its own (the one it is open in already, if any). */
  openLinked?(r: OpenRequest): void;
  /** The part open in the modeller, if any (Make assembly from part). */
  openPart?(): { doc: PartDoc; fileName: string } | null;
  /** Looks square at a plane (again: from behind), and cuts the view there. */
  normalTo?(n: V3): void;
  sectionAt?(o: V3, n: V3): void;
  /** The Smart measure tool in use ("select" = the default); box selection only runs with it. */
  measureTool?(): string;
  /** A panel that picks in the view opened (true) or closed: the host clears a measurement and says what to pick. */
  picking?(on: boolean): void;
  /** What Smart measure has picked now (up to two), as indices into the shown parts, with where it was clicked. */
  measured?(): SeenPick[];
  /** Lets the last measurement go: its label would lie over the next face to pick. */
  clearMeasure?(): void;
  appVersion: string;
}

const unit = (v: V3): V3 => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T;
/** Writes one tree row: id, picture, name, classes, what follows the name, what stands before the picture. */
type TreeRow = (id: string, icon: string, label: string, cls?: string, extra?: string, pre?: string) => string;
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
/** A component's document: a part, or the assembly of a sub-assembly. */
interface Source { pd: PartDoc; asm?: AsmDoc }
type PopupItem = [string, () => void] | DocRow;
const SOURCE_TYPES = `${PART_EXT},${ASM_EXT},.step,.stp,.iges,.igs,.brep`;
const FOREIGN = /\.(step|stp|iges|igs|brep)$/i;
const MATE_TYPES: MateType[] = ["coincident", "parallel", "perpendicular", "tangent", "concentric", "lock", "distance", "angle"];
const ADV_TYPES: MateType[] = ["symmetric", "width", "limitdist", "limitangle"];
const MECH_TYPES: MateType[] = ["hinge", "slot", "gear", "screw", "rack", "coupler", "ujoint", "path", "cam", "pcentre"];
const MATE_ICON: Record<MateType, string> = iconSet<MateType>({
  coincident: "mCoincident", parallel: "mParallel", perpendicular: "mPerpendicular", tangent: "mTangent",
  concentric: "mConcentric", lock: "lock", distance: "mDistance", angle: "mAngle", symmetric: "mSymmetric",
  width: "mWidth", limitdist: "mLimitDist", limitangle: "mLimitAngle", hinge: "mHinge", slot: "mSlot", gear: "gear",
  screw: "thread", rack: "mRack", coupler: "mCoupler", ujoint: "mUjoint", path: "mPath", cam: "mCam",
  pcentre: "mPcentre",
});
/** Mates that take a third (and fourth) reference after the first two. */
/** Names of a component's origin references in the mate panel. */
const ORIGIN_LABEL: Record<OriginRef, string> = { XY: "Origin plane XY", YZ: "Origin plane YZ", ZX: "Origin plane ZX", X: "Origin axis X", Y: "Origin axis Y", Z: "Origin axis Z", O: "Origin point" };
/** Commands that need built parts (faces, exact values) and what the toast calls them, when a large assembly is open lightweight (FR-ASM-041). */
const LIGHT_BUILDS: Record<string, string> = { mate: "mates", plane: "the plane", pattern: "the pattern", amirror: "the mirror", afeat: "the assembly feature", route: "the route", interfere: "interference detection", motion: "the motion study", bom: "the bill of materials", step: "the STEP export", fastener: "the Toolbox", newpart: "the new part", insert: "the new component" };
/** The Mate panel's selections 1 to 4 in the view. */
const PICK_COLORS = [0x1f78ff, 0xa23cff, 0x2fb344, 0xf08c00];
const MORE_REFS: ReadonlySet<MateType> = new Set(["symmetric", "width", "hinge", "slot"]);
const advFits = (a: Geo["k"], b: Geo["k"]): MateType[] => a === "point" || b === "point" ? (a === b ? ["symmetric"] : []) : [...(a === b ? ["symmetric" as const] : []), ...(a === "plane" ? ["width" as const] : []), "limitdist", ...(a === b ? ["limitangle" as const] : [])];
/** Every mate type that fits two references, the likely one first; Width and Slot also when the tab or pin was picked first. */
function mateFits(ga: Geo, gb: Geo): Set<MateType> {
  if (ga.k === "curve" || gb.k === "curve") return new Set(mechFits(ga, gb));
  const swap = ga.k === "axis" && gb.k === "plane" ? (["width", "slot"] as const) : [];
  return new Set([...typesFor(ga, gb), ...advFits(ga.k, gb.k), ...mechFits(ga, gb), ...swap]);
}
/** A face or an edge someone clicked in the view, before any command was started. */
interface SeenPick { idx: number; face?: number; edge?: number; end?: 0 | 1; point: V3 }
/** A reference picked before Mate; `loose` = not on a selected component (a plane, a pattern's copy), so only clearing the selection drops it. */
interface EarlyRef { top: string; ref: MateRef; point?: V3; loose?: boolean }
/** The mate being made or edited in the Mate panel. */
interface MateDraft { edit?: string; a?: MateRef; b?: MateRef; c?: MateRef; d?: MateRef; type?: MateType; align?: "aligned" | "anti"; alignSet?: boolean; typeSet?: boolean; value?: number; flip?: boolean; min?: number; max?: number; ratio?: number; pathMode?: "dist" | "pct"; follow?: boolean; lockRot?: boolean; problem?: string; added?: string; same?: string;
  /** What was picked before the command: another mate type sorts the same picks into its own selections. */
  early?: MateRef[];
  /** How the two references lie in the preview, for a mate whose alignment nobody has set. */
  now?: "aligned" | "anti"; inside?: boolean;
  /** A type picked before the references (or kept from the edited mate) that does not fit them. */
  misfit?: MateType;
  /** Typed values that were refused, by field: the text stays in the field with the reason under it. */
  bad?: Record<string, { text: string; msg: string }> }

/** An assembly kept in a document tab while another document is shown. */
/** The Mate panel's message when a mate cannot be solved even from turned starts. */
/** Mates that only bound a motion: they take away no freedom, so they are never refused as repeats. */
const LIMIT_TYPES = new Set(["limitdist", "limitangle"]);
/** E-MMT-CAMOFF: a cam mate whose follower cannot stay within the cam's height. */
const CAM_OFF = "The follower cannot reach the cam within its thickness. Move it level with the cam, or pick a follower that lies across it.";
const MATE_FAILS = "This mate cannot be solved with the others: the assembly would be over-defined, or the components stand too far from where the mate puts them. Move them closer and try again.";

/** The components Ctrl+C copied, with their part entries (a clipboard across assemblies). */
let compClip: { comps: Component[]; parts: Record<string, AsmDoc["parts"][string]> } | null = null;

/** Why a part file's copy is shown: its file holds another part, or could not be read. */
type RefWhy = "foreign" | "damaged";

export interface AsmTab { doc: AsmDoc; fileName: string; handle: FileSystemFileHandle | null; undo: Snap[]; redo: Snap[]; savedAt: Snap; sel: string | null; whole?: boolean; vault: VaultTie | null; folder: FileSystemDirectoryHandle | null; refBase: RefBase; light?: Map<string, Uint8Array> | null; preview?: Uint8Array | null;
  /** Counts edits (docLinks.ts). */
  rev: number;
  /** Face geometry of the parts as last built, so mates can follow a face an edit renames. */
  geo?: Map<string, Map<string, Geo>> }

/** Opacity of the components left out by Make others transparent. */
const ISO_FADE = 0.12;

/** A matching hole the offer would fill: the move from the first hole and the copied mates. */
interface FillCand { face: string; shift: V3; mates: Mate[]; on: boolean }
/** An offer to put a part held in a hole (and its stack) into the other holes that match. */
interface FillOffer { key: string; host: string; group: string[]; names: string; cands: FillCand[] }
/** Mates the offer copies to other holes; a stack held by any other kind is not offered. */
const COPY_MATES = new Set<MateType>(["concentric", "coincident", "distance", "parallel", "perpendicular", "tangent", "hinge", "angle"]);
/** At most this many holes in one offer. */
const FILL_MAX = 500;

export class AsmController {
  doc: AsmDoc | null = null;
  private undoStack: Snap[] = [];
  private redoStack: Snap[] = [];
  private savedAt: Snap = "";
  /** Counts edits (changes, undo and redo): the document tabs compare it (src/docLinks.ts). */
  rev = 0;
  private fileName = "";
  private handle: FileSystemFileHandle | null = null;
  /** The folder the assembly is saved in: its part and sub-assembly files are read from and written to it. */
  private folder: FileSystemDirectoryHandle | null = null;
  /** Each referenced file's document as last read or written (refs.ts `RefBase`). */
  private refBase: RefBase = new Map();
  private refsBusy = false;
  private kernel: ModelKernel;
  /** The components shown, in viewer part order. */
  private shownIds: string[] = [];
  private statuses: AsmComponentStatus[] = [];
  props: BodyProps | null = null;
  /**
   * The selected tree row. Whatever sets it, the view shows the same thing: a component, a pattern's copies, a mate's
   * faces or a feature's cut lights up (`drawPicked`), so no caller has to remember to draw it.
   */
  private selectedId: string | null = null;
  private get selected() { return this.selectedId; }
  private set selected(id: string | null) { this.selectedId = id; this.whole = true; this.tintSoon(); }
  /** The selected component lights up as a whole; not after a click in the view, which marks the face clicked, nor when just inserted or coloured. */
  private whole = true;
  /** Keeps the row selected without its light in the view. */
  private unlit() { this.whole = false; this.tintSoon(); }
  private tintAsked = false;
  private tintSoon() {
    if (this.tintAsked) return;
    this.tintAsked = true;
    queueMicrotask(() => { this.tintAsked = false; this.drawPicked(); });
  }
  /** View mates: the Mates folder shows only this top-level component's mates (view only). */
  private viewMates: string | null = null;
  /** The move panel's component, when open. */
  private moving: string | null = null;
  /** The rotation angles last typed in the Move panel, per component (kept while they still give its rotation). */
  private typedAngles = new Map<string, V3>();
  private building = false;
  private again = false;
  private gen = 0;
  private first = true;
  /** The last build's components and shown meshes: what Save keeps as the parts' display meshes. */
  /** Counts finished builds: part of the token that says a board-in-enclosure check is out of date. */
  private builtN = 0;
  private lastBuilt: { comps: Component[]; parts: { id: string; data: PartData; partColors?: Float32Array }[] } | null = null;
  /** The display meshes the opened file kept, until a build of this document replaces them. */
  private filePreview: Uint8Array | null = null;
  /** The file's display meshes are on screen and no build has replaced them yet. */
  previewShown = false;
  /**
   * Lightweight (FR-ASM-041): the components are drawn from the file's display meshes (by part key) and no part is
   * built until something needs its faces or exact values; then `resolve` builds them all. Null = built as usual.
   */
  private light: Map<string, Uint8Array> | null = null;
  /** The parts as they were opened: a lightweight assembly whose parts change is built. */
  private lightParts = "";
  /** Opened lightweight and not built yet. */
  get isLight() { return !!this.light; }
  /** Building the parts of a lightweight assembly; its strip stays up, saying so, until the build ends. */
  private resolving = false;
  private drag: { id: string; idx: number; plane: THREE.Plane; start: THREE.Vector3; delta: THREE.Vector3; moved: boolean; mated: boolean; result?: Record<string, Tf>; frame?: Record<string, Tf> | null; touching?: Set<string>; stopped?: boolean; grab?: MateRef; axis?: { o: V3; u: V3 } | null } | null = null;
  /** Collision detection while dragging (FR-MATE-002): the drag stops where a component would enter another. */
  /** Collision detection while dragging (Settings ▸ Assemblies and the Move panel share `mc:asmCollide`). */
  get collide() { return getPref("asmCollide"); }
  set collide(on: boolean) { setPrefs({ asmCollide: on }); }
  /** Mate geometry of each part's faces, in part coordinates, learnt from the shown meshes (by part key, face name). */
  private geo = new Map<string, Map<string, Geo>>();
  /** Edges of parts whose edges a part edited in context converted (FR-ASM-030), in part coordinates, by part key. */
  private edgeGeo = new Map<string, CtxEdgeSeen[]>();
  private centres = new Map<string, V3>();
  /** The transforms the shown meshes were made with, and their face names. */
  private shownTf: Record<string, Tf> = {};
  /** The top-level transforms the shown meshes were built with (sub-assembly children follow theirs). */
  private builtTf: Record<string, Tf> = {};
  private faceNames: string[][] = [];
  /** Rebuilds in a row that moved in-context references (stops a part chasing its own faces). */
  private ctxPasses = 0;
  /** The last mate solve: degrees of freedom and failing mates. */
  solved: SolveResult | null = null;
  mating: MateDraft | null = null;
  /** Interference detection results while its panel is open (FR-ASM-020). */
  interfere: { touch: boolean; pairs: { a: string; b: string; volume: number; position: number[] }[] | null; sel: number;
    /** Clearance check (FR-ASM-021): the minimum (mm) and the pairs closer than it. */
    clear: number; near: { a: string; b: string; distance: number; p1: number[]; p2: number[] }[] | null } | null = null;
  private overlay = new THREE.Group();
  /** Dashed explode lines of the shown exploded view (gap list A3). */
  private explodeLines = new THREE.Group();
  /** The pattern being made or edited (FR-ASM-022). */
  patterning: (Omit<CompPattern, "id" | "name"> & { edit?: string; focus: "seeds" | "dir" }) | null = null;
  /** The exploded view being made or edited, and the one shown (FR-ASM-023). */
  exploding: { edit?: string; name: string; steps: ExplodeStep[]; sel: string[]; axis: string; /** The direction of the edge or face picked (`axis` "pick"). */ vec?: V3; picking?: boolean; dist: number; lines?: boolean } | null = null;
  exploded: string | null = null;
  private explodeT = 0;
  private explodeAnim = 0;
  /** The last expansion of the patterns (derived instances). */
  expanded: Expanded | null = null;
  /** Volume (mm³) of each part, from its shown mesh, for the BOM. */
  private volumes = new Map<string, number>();
  /** Bodies of the shown components whose part has a body with its own material (FR-MAT-001), as built, by shown id. */
  private ownBodies = new Map<string, OwnBody[]>();
  /** The same per part key (volumes only matter there: the BOM). */
  private partBodies = new Map<string, OwnBody[]>();
  private mateDown: { x: number; y: number } | null = null;
  /** The last Select Other pick in the Mate panel: where, which face, and the draft before it. */
  private mateOther: { x: number; y: number; i: number; before: MateDraft; draft: MateDraft } | null = null;
  /** Toolbox panel (FR-ASM-028): the standard part a click on a hole inserts; `auto` = its size follows the hole. */
  fastening: { kind: FastenerKind; size: string; length: number; placed: number; auto: boolean; by: "type" | "std"; cat: ToolboxGroup; std: StandardFamily; q: string; socket: boolean; model: string } | null = null;
  /** The see-through part shown on the hole under the pointer (or a dragged card) while the Toolbox is open. */
  private toolGhost = new THREE.Group();
  private ghostKey = "";
  /** The standard of the library card being dragged (dragover cannot read the drag data). */
  dragKind: FastenerKind | null = null;
  /** Mate reference panel (FR-MATE-011): the component, the reference's name and its faces (up to three). */
  refing: { comp: string; name: string; faces: string[] } | null = null;
  /** The Route panel (FRS-mechanisms RT1). */
  routing: (RouteDraft & { note?: number }) | null = null;
  /** The Cable panel (FRS-mechanisms RT2). */
  cabling: CableDraft | null = null;
  /** Assembly feature panel (FR-ASM-027): the hole or cut being made or edited; `at`/`n`/`x` in `ref.comp`'s coordinates. */
  featuring: { edit?: string; type: "hole" | "cut"; ref?: MateRef; at?: V3; n?: V3; x?: V3; dia: number; w: number; h: number; depth: number | null; comps: string[] | null } | null = null;
  /** Assembly feature results of the last build. */
  featStatus: AsmFeatureStatus[] = [];
  /** Mates to add once a just inserted component's faces are known (after its first build). */
  private autoMates: ({ comp: string; on: string } | { comp: string; hole: { axis: MateRef; seat: MateRef } } | { comp: string; target: string; name: string })[] = [];
  /** Resolves when the rebuild in flight and any queued one are done (tests wait on it). */
  idle: Promise<void> = Promise.resolve();

  constructor(private host: AsmHost, occtBase: string) {
    this.kernel = new ModelKernel(occtBase);
    this.kernel.onCrash = msg => toast(kernelOffline(msg) ? t(KERNEL_OFFLINE_TEXT) : t("The geometry kernel stopped; it was restarted."), "warn");
    this.bindDom();
    host.viewer.scene.add(this.overlay);
    host.viewer.scene.add(this.toolGhost);
    this.planes = new PlaneTool({
      viewer: host.viewer, doc: () => (document.getElementById("app")?.classList.contains("asm") ? this.doc : null), geo: this.partGeo, find: id => this.anyComp(id) ?? undefined,
      change: fn => this.change(fn), selected: () => (this.picked.length > 1 ? null : this.selected), select: id => { this.selected = id; }, refText: r => this.refText(r),
      // With parts on screen the tree is where the standard planes are picked (its rows light them up); three squares over the model hid it.
      wantsPlane: () => !host.viewer.parts.length && (!!this.planes.draft || !!this.placing),
      marks: () => this.planeMarks(), partAt: (x, y) => host.partAt(x, y), shown: comp => this.shownIds.flatMap((x, i) => (x === comp || x.startsWith(`${comp}/`) ? [i] : [])),
      renderPanel: () => this.renderPanel(), close: () => this.closeTools(), free: () => !this.picking && !this.moving, startFrom: r => this.startPlane(undefined, r), ctrlClicked: key => this.pickPlaneEarly(key),
    });
    onViewItems(() => this.planes.draw());
    host.viewer.scene.add(this.explodeLines);
    host.viewer.onRender(() => this.placeMateValue());
    this.bindTabHide();
    // Name filter of the assembly tree: the tree is the assembly's only one, so it filters like the part's Features tree.
    document.getElementById("asm-search")?.addEventListener("input", () => this.renderTree());
    // Box selection of components (FR-SEL-008).
    // A part file saved in another program or tab comes in when the window gets the focus back.
    window.addEventListener("focus", () => { if (this.doc && this.folder) void this.refreshRefs(); });
    window.addEventListener("pointerdown", e => this.boxDown(e), true);
    window.addEventListener("pointermove", e => this.boxMove(e), true);
    window.addEventListener("pointerup", e => this.boxUp(e), true);
    this.bindToolbox();
    this.bindPlaneRows();
    onLangChange(() => { delete $("#asm-pm").dataset.id; if (this.doc) this.renderAll(); });
    const apm = document.getElementById("asm-pm");
    if (apm) this.bindPanelOk(apm);
  }

  /**
   * ✓ / ✕ in the panel work on the first click after typing a value: pressing them keeps the focus in the field, so
   * its change (which redraws the panel) does not replace the button under the pointer; ✓ then commits the typed value
   * before its own handler runs (engine motion test, Edit mate needed two clicks).
   */
  private bindPanelOk(pm: HTMLElement) {
    const btn = (e: Event) => (e.target as Element | null)?.closest?.(".pm-ok, .pm-cancel, [data-a=ok], [data-a=cancel]");
    pm.addEventListener("pointerdown", e => { if (e.button === 0 && btn(e)) e.preventDefault(); }, true);
    pm.addEventListener("click", e => {
      const b = btn(e), f = document.activeElement;
      if (!b || b.matches(".pm-cancel, [data-a=cancel]") || !(f instanceof HTMLInputElement) || !pm.contains(f)) return;
      if (f.type !== "checkbox" && f.type !== "radio" && f.value !== f.defaultValue) f.dispatchEvent(new Event("change"));
    }, true);
  }

  get active() { return !!this.doc; }

  // ---------- structural analysis (FRS-structural SA3) ----------

  /** The Simulation tab's hooks: clicks in the view while one of its panels is open, and document changes. */
  simHook: { active(): boolean; click(e: PointerEvent): boolean; changed(): void } | null = null;
  private simDown: { x: number; y: number } | null = null;
  private simKey: { doc: AsmDoc; key: string } | null = null;
  /** What a study of this assembly needs of it. */
  simAccess() {
    return {
      doc: () => this.doc,
      /** A study change is an undo step, but nothing is built again. */
      change: (fn: (d: AsmDoc) => void) => {
        if (!this.doc) return;
        const before = snap(this.doc), next = restore<AsmDoc>(before);
        fn(next);
        if (sameSnap(snap(next), before)) return;
        this.undoStack.push(before);
        if (this.undoStack.length > 100) this.undoStack.shift();
        this.redoStack = [];
        // the model is the same: its key stays
        if (this.simKey?.doc === this.doc) this.simKey.doc = next;
        this.doc = next;
        this.host.setDoc(this.label());
        this.renderBar();
        this.simHook?.changed();
      },
      /** New analysis results: there is something to save, though the document did not change. */
      markUnsaved: () => { if (!this.doc || this.vault?.readOnly) return; this.savedAt = ""; this.host.setDoc(this.label()); },
      /** The shown components, in the view's part order, with their face names. */
      shown: () => this.shownIds.map((id, idx) => ({ idx, id, faces: this.faceNames[idx] ?? [] })),
      idle: () => !this.picking && !this.moving,
      building: () => this.building,
      /** The mates that let two components turn on each other (hinge, concentric): a study proposes a sliding connection for them (FR-CON-008). */
      mates: () => (this.doc?.mates ?? []).filter(m => !m.suppressed && (m.type === "hinge" || m.type === "concentric")).map(m => ({ a: m.a.comp, b: m.b.comp, type: m.type, name: m.name })),
      /** The shown components, once each, with their parts' material names. */
      comps: () => {
        const ex = this.expanded?.doc ?? this.doc;
        return [...new Set(this.shownIds)].map(id => {
          const c = ex?.components.find(x => x.id === id), pd = c && ex?.parts[c.part]?.doc, f = fastenerOfId(pd?.id);
          // a toolbox screw, nut or washer: its axis, for the bolts of a study (FR-CON-020)
          const fastener = c && f?.role ? { role: f.role, d: f.d, pitch: f.pitch, o: applyPoint(c.tf, [0, 0, 0]), z: applyDir(c.tf, [0, 0, 1]) } : undefined;
          // a toolbox axial fan: where it sits and which way it blows (its frame on z = 0 to its thickness, air towards +Z)
          const model = c && f && /^(fan|blower)\d+$/.test(f.kind) ? fanById(pd?.config ?? f.size) : undefined;
          const fan = c && model && !model.kind ? { model: model.id, o: applyPoint(c.tf, [0, 0, 0]), z: applyDir(c.tf, [0, 0, 1]), size: model.size, thick: model.thick } : undefined;
          return { id, name: c?.name ?? id, material: (pd && pd.material?.name) || "", k: (pd && pd.material?.k) ?? null, ...(fastener ? { fastener } : {}), ...(fan ? { fan } : {}), ...(model?.kind === "blower" ? { blower: true } : {}) };
        });
      },
      /** A fingerprint of everything but the studies and the view's own data. */
      stateKey: () => {
        const d = this.doc;
        if (!d) return "";
        if (this.simKey?.doc !== d) {
          const { studies: _s, motions: _m, views: _v, explodes: _e, states: _t, name: _n, stdNames: _sn, ...rest } = d as AsmDoc & { states?: unknown };
          // a component's colour and transparency are looks: results stay valid when a display state changes them;
          // the names and places of the files (set by a save into the folder) and the parts' own studies do not
          // change the model either, so results kept with the file still fit when it is opened again
          const parts = Object.fromEntries(Object.entries(rest.parts).map(([k, { file: _f, link: _l, doc, ...p }]) => { const { studies: _ps, stdNames: _pn, ...pd } = doc; return [k, { ...p, doc: pd }]; }));
          const text = stableJson({ ...rest, parts, components: rest.components.map(({ color: _c, opacity: _o, ...c }) => c) });
          let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
          for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
          this.simKey = { doc: d, key: `${d.id}:${text.length}:${(h1 >>> 0).toString(36)}${(h2 >>> 0).toString(36)}` };
        }
        return this.simKey.key;
      },
      /** The solver's geometry: every shown component, each solid with its material (its body's own, else its part's). */
      simGeo: async (lin: number, ang: number) => {
        if (this.light) await this.resolve("the study");
        const doc = this.doc;
        if (!doc) throw new Error("E-SIM-NOBODY");
        const ex = this.expand(doc).doc, r = await this.kernel.asmSimGeo(ex, lin, ang);
        const many = new Map<string, number>();
        for (const q of r.regions) many.set(q.comp, (many.get(q.comp) ?? 0) + 1);
        return {
          geo: r.geo, solids: 1,
          regions: r.regions.map(q => {
            const pd = ex.parts[q.part]?.doc, own = q.mat ? Object.values(pd?.bodies ?? {}).find(b => b.material?.name === q.mat)?.material : null;
            const name = ex.components.find(c => c.id === q.comp)?.name ?? q.comp, n = many.get(q.comp)!;
            // the names a package may call the body by: the one typed in the Bodies folder, its key, the feature that made it
            const fid = q.body?.split("#")[0], body = q.body ? [pd?.bodies?.[q.body]?.name, q.body, pd?.features.find(f => f.id === fid)?.name].filter((x): x is string => !!x) : undefined;
            return { key: n > 1 ? `${q.comp}#${q.solid}` : q.comp, tris: q.tris, mat: own ?? pd?.material ?? null, name: n > 1 ? `${name} (${q.solid + 1})` : name, ...(body?.length ? { body } : {}) };
          }),
        };
      },
    };
  }
  /** Clicks in the view pick mate faces (Smart measure leaves them alone). */
  get picking() { return !!this.mating || !!this.patterning || !!this.exploding || !!this.fastening || !!this.refing || !!this.featuring || !!this.placing || !!this.routing || !!this.cabling || !!this.planes.draft; }

  /** A part's learnt geometry by reference name. */
  private partGeo = (part: string, face: string): Geo | null => this.geo.get(part)?.get(face) ?? null;
  /** Where a pattern's or mirror's reference stands in `doc`, the assembly's own planes included. */
  private refsIn(doc: AsmDoc) { const placed = placePlanes(doc, this.partGeo); return (ref: { comp: string; face: string }) => worldRef(doc, this.partGeo, ref, placed); }

  /** The document with pattern instances added (what the kernel builds and the BOM counts). */
  private expand(doc: AsmDoc): Expanded {
    const p = expandPatterns(doc, this.refsIn(doc));
    // Sub-assemblies go in flattened (rigid): their parts are built like any other.
    const e: Expanded = { ...p, doc: flattenSubs(p.doc) };
    if (doc === this.doc) this.patterned = p.doc;
    if (doc === this.doc) this.expanded = e;
    return e;
  }
  /** Save writes a file or vault of its own. */
  get savesItself() { return !!(this.handle || this.vault); }
  get dirty() { return !!this.doc && !isSnapOf(this.doc, this.savedAt); }
  /** The unsaved assembly for the autosave journal (FR-STO-003); null when it is saved. */
  journalEntry(): { doc: AsmDoc; fileName: string } | null { return this.doc && this.dirty ? { doc: this.doc, fileName: this.fileName } : null; }
  /** Opens an assembly kept by the autosave journal; it stays unsaved until it is saved again. */
  recover(doc: AsmDoc, fileName: string) {
    this.load(doc, fileName, null, null, new Map());
    this.savedAt = "";
    this.renderAll();
  }

  /**
   * A drawing of this assembly (FR-DRW-030): the shown components' shape from this kernel, which has built the parts
   * already, so the drawing worker need not build them again (engine: ~11 s → ~0.1 s). Null unless `flat` is what
   * the kernel builds now (asking for another document would make it rebuild and lose its cache for the 3D view).
   */
  async drawingSnap(flat: AsmDoc): Promise<ModelSnap | null> {
    if (flat.id !== this.doc?.id) return null;
    if (this.light) await this.resolve("the drawing");
    do await this.idle; while (this.building);
    const e = this.expanded;
    if (!e || flat.id !== e.doc.id || (flat !== e.doc && JSON.stringify(flat) !== JSON.stringify(e.doc))) return null;
    return this.kernel.drawingSnap(e.doc);
  }
  isAsmName(name: string) { return name.toLowerCase().endsWith(ASM_EXT); }

  // ---------- open, new, close ----------

  /** Assembly1, Assembly2, …: the first name no open document has, as new parts do. */
  private freeAsmName() {
    const used = new Set(this.host.openNames?.() ?? []);
    let n = 1;
    while (used.has(`Assembly${n}`)) n++;
    return `Assembly${n}`;
  }

  newAssembly() {
    this.load({ schema: 1, kind: "assembly", id: uid("a_"), name: this.freeAsmName(), units: { length: "mm", decimals: 2 }, components: [], parts: {} }, "", null);
    toast(t("New assembly: insert a part or a STEP model as the first component; it is fixed at the origin."));
  }

  /** Why a macro cannot change the assembly now (FR-SC-080), or null. */
  macroBlocked(): string | null {
    return this.doc && (this.picking || this.moving) ? "Close the open panel first" : null;
  }

  /**
   * Puts a macro's assembly in place as one undo step (FR-SC-080), or opens it as a new assembly. Its mates are
   * solved as usual: now with the faces known, and again after the build for parts made in the run.
   */
  applyMacro(doc: AsmDoc, isNew: boolean): boolean {
    if (isNew || !this.doc) { this.load(JSON.parse(JSON.stringify(doc)) as AsmDoc, "", null); this.savedAt = ""; this.renderAll(); return true; }
    if (this.picking || this.moving) return false;
    const before = JSON.stringify(this.doc);
    this.change(d => {
      const id = d.id;
      for (const k of Object.keys(d)) delete (d as unknown as Record<string, unknown>)[k];
      Object.assign(d, JSON.parse(JSON.stringify(doc)), { id });
    });
    return JSON.stringify(this.doc) !== before;
  }

  /** Make assembly from part (CAD app File → Make Assembly from Part): a new assembly with the open part fixed at the origin. */
  fromPart() {
    const open = this.host.openPart?.();
    if (!open) return;
    const pd = JSON.parse(JSON.stringify(open.doc)) as PartDoc;
    const file = open.fileName || `${pd.name}.mcadprt`;
    this.load({ schema: 1, kind: "assembly", id: uid("a_"), name: this.freeAsmName(), units: { length: "mm", decimals: 2 }, components: [], parts: {} }, "", null);
    this.insertPart(pd, file);
    this.undoStack = [];
    toast(t("New assembly with {name} fixed at the origin. Insert more components from the Assembly tab.", { name: file }));
  }

  /**
   * An assembly from a model file (FR-TSTU-004): one component per body of the file, each fixed where the file has it,
   * the import kept exact. Returns the component ids in the file's body order (null for a body with no faces).
   */
  async fromModel(buffer: ArrayBuffer, fileName: string, mats: (MatRef | null)[] = [], names: string[] = [], extra: { name: string; doc: PartDoc; tf: Tf; mat?: MatRef | null; color?: V3 }[] = []): Promise<(string | null)[] | null> {
    let bodies: ImportedBody[];
    try { bodies = await this.kernel.importBodies(buffer, fileName); }
    catch (err) { toast(t("The file could not be read: {msg}", { msg: (err as Error).message }), true); return null; }
    if (!bodies.some(b => b.faces)) { toast(t("No faces or solids were found in the file."), true); return null; }
    const stem = fileName.replace(/\.[^.]+$/, "");
    const doc: AsmDoc = { schema: 1, kind: "assembly", id: uid("a_"), name: stem, units: { length: "mm", decimals: 2 }, components: [], parts: {} };
    const ids: (string | null)[] = [], seen = new Map<string, number>();
    bodies.forEach((b, i) => {
      if (!b.faces) { ids.push(null); return; }
      const base = (names[i] || b.name || `${stem} ${i + 1}`).trim(), n = (seen.get(base) ?? 0) + 1;
      seen.set(base, n);
      const pd = newPart(base);
      pd.features.push({ id: "i", type: "import", name: "Imported1", file: fileName, brep: b.brep, ...(b.solid ? {} : { heal: true, tol: { v: 0.1 } }) });
      if (mats[i]) pd.material = mats[i]!;
      const key = uid("p_"), id = uid("c_");
      doc.parts[key] = { name: base, file: fileName, doc: pd };
      doc.components.push({ id, name: `${base}<${n}>`, part: key, tf: IDENTITY, fixed: true, ...(b.color ? { color: b.color } : {}) });
      ids.push(id);
    });
    // more parts made here (stand-ins for bodies the file lacks), placed by their transforms; ids follow the file's
    for (const x of extra) {
      const pd = x.doc;
      if (x.mat) pd.material = x.mat;
      const key = uid("p_"), id = uid("c_"), n = (seen.get(x.name) ?? 0) + 1;
      seen.set(x.name, n);
      doc.parts[key] = { name: x.name, file: `${x.name}.mcadprt`, doc: pd };
      doc.components.push({ id, name: `${x.name}<${n}>`, part: key, tf: x.tf, fixed: true, ...(x.color ? { color: x.color } : {}) });
      ids.push(id);
    }
    this.load(doc, "", null);
    return ids;
  }

  async openFile(file: File | { name: string; data: ArrayBuffer }, handle: FileSystemFileHandle | null = null) {
    const buf = file instanceof File ? await file.arrayBuffer() : file.data;
    let opened: Awaited<ReturnType<typeof unpackAsmFile>>;
    let light: Map<string, Uint8Array> | null = null;
    try { opened = await unpackAsmFile(buf); light = this.lightFor(opened.doc, opened.preview); this.load(opened.doc, file.name, handle, null, new Map(), light); }
    catch (err) { toast(t("Could not open {name}: {err}", { name: file.name, err: t((err as Error).message) }), true); return; }
    if (light) this.filePreview = opened.preview; else this.showPreview(opened.preview);
    // simulation results saved inside the file; results beside it in its folder come in with the folder
    void takeResults(opened.doc.id, opened.results, opened.lost);
    // the desktop app knows the folder the file came from: its part files are read from there without asking
    const dir = folderOf(handle);
    if (dir) await rememberAsmFolder(opened.doc.id, dir);
    await this.attachFolder();
  }

  /** What the shown parts' automatic colours go by, in `shownIds` order: a part used many times is one tone. */
  autoParts(): AutoPart[] {
    const doc = this.expanded?.doc ?? this.doc;
    const by = new Map(doc?.components.map(c => [c.id, c]));
    return this.shownIds.map(id => {
      const c = by.get(id), d = c ? doc!.parts[c.part]?.doc : undefined;
      return { key: d?.id ?? c?.part ?? id, own: !!(c?.color ?? d?.color), material: d?.material };
    });
  }

  /**
   * Draws every component from the display meshes the file kept, at its place, while the kernel builds the parts;
   * the built assembly replaces them (with faces to pick and exact values). Nothing when a build already answered.
   */
  private showPreview(bytes: Uint8Array | null) {
    this.filePreview = bytes;
    if (!bytes || !this.first || !this.doc) return;
    const kept = readAsmPreview(bytes);
    if (!kept.size) return;
    const comps = this.expand(this.doc).doc.components.filter(c => !c.suppressed && !c.hidden);
    const shown = placedPreview(comps, kept);
    if (!shown.length) return;
    this.shownIds = shown.map(p => p.id);
    const tree: TreeNode = { name: this.fileStem(), parts: [], children: shown.map((p, i) => ({ name: p.data.name, parts: [i], children: [] })) };
    this.host.show(shown.map(p => p.data), tree, true);
    this.first = false;
    this.previewShown = true;
    this.applyOpacity();
  }

  /**
   * The display meshes to open `doc` lightweight with (FR-ASM-041), or null to build it: from Settings ▸ Assemblies
   * "Open lightweight from" shown components (`?light` = always, `?nolight` = never), when the file keeps a mesh for
   * every shown component and no pattern waits on faces to be learnt.
   */
  private lightFor(doc: AsmDoc, bytes: Uint8Array | null): Map<string, Uint8Array> | null {
    const q = new URLSearchParams(location.search);
    const from = q.has("light") ? 1 : q.has("nolight") ? 0 : getPref("asmLightFrom");
    if (!from || !bytes) return null;
    try {
      const p = expandPatterns(doc, () => null);
      if (p.bad.length) return null;
      // hidden components count too (FR-ASM-043): a file saved with only a region shown still opens lightweight,
      // and a hidden component's part is loaded when it is shown
      const all = flattenSubs(p.doc).components.filter(c => !c.suppressed);
      if (all.length < from) return null;
      const kept = readAsmPreview(bytes);
      return all.filter(c => !c.hidden).every(c => kept.has(c.part)) ? kept : null;
    } catch { return null; }
  }

  /**
   * Builds every part of a lightweight assembly (FR-ASM-041): from the strip's button, or when a command needs faces
   * or exact values (`why` says which, in a toast). Resolves once the build is done.
   */
  async resolve(why = "") {
    if (!this.light || !this.doc) return;
    this.light = null;
    this.lightParts = "";
    this.resolving = true;
    if (why) toast(t("Building the parts for {what}…", { what: t(why) }));
    const b = document.querySelector<HTMLButtonElement>('#asm-light [data-light="build"]');
    if (b) { b.disabled = true; b.textContent = t("Building the parts…"); }
    this.kernel.warm();
    this.renderAll();
    this.rebuild();
    try { do await this.idle; while (this.building); }
    finally { this.resolving = false; document.getElementById("asm-light")?.remove(); }
  }

  /** Parts loaded on their own while lightweight (FR-ASM-043): a count for tests. */
  private lightLoads = 0;
  /** Parts being loaded for components just shown (the strip says so while it runs). */
  private lightLoading = 0;

  /**
   * Builds `keys` alone, each at the origin with no mates (FR-ASM-043), and keeps their meshes in `kept` in the part's
   * axes, as the file keeps them. Any part that cannot be kept leaves the caller to build the whole assembly.
   */
  private async loadParts(doc: AsmDoc, keys: string[], kept: Map<string, Uint8Array>): Promise<boolean> {
    const parts: AsmDoc["parts"] = {};
    for (const k of keys) { const e = doc.parts[k]; if (!e || e.asm) return false; parts[k] = e; }
    const sub: AsmDoc = {
      schema: 1, kind: "assembly", id: `${doc.id}:load`, name: doc.name, units: doc.units, parts,
      components: keys.map((k, i) => ({ id: `load${i}`, name: k, part: k, tf: [...IDENTITY] as Tf, fixed: true })),
    };
    this.lightLoading = keys.length;
    this.renderLightBar();
    try {
      const r = await this.kernel.assembly(sub);
      const byId = new Map(r.parts.map(p => [p.id, p.data]));
      keys.forEach((k, i) => { const d = byId.get(`load${i}`), b = d ? encodePreview(d) : null; if (b) kept.set(k, b); });
      this.lightLoads++;
      return keys.every(k => kept.has(k));
    } catch (err) {
      if ((err as Error).message === STOPPED) throw err;
      return false;
    } finally {
      this.lightLoading = 0;
      this.renderLightBar();
    }
  }

  /** A change a lightweight assembly can show without building: no part, mate, pattern or feature changes, and no mated component moves. */
  private lightSafe(a: AsmDoc, b: AsmDoc) {
    const rest = (d: AsmDoc) => JSON.stringify({ ...d, components: 0, name: 0, props: 0, views: 0, explodes: 0, states: 0, activeState: 0, motions: 0, studies: 0, stdShown: 0, stdNames: 0 });
    if (rest(a) !== rest(b)) return false;
    const mated = new Set<string>();
    for (const m of b.mates ?? []) if (!m.suppressed) for (const r of JSON.stringify(m).matchAll(/"comp":"([^"]*)"/g)) mated.add(topOf(r[1]));
    const old = new Map(a.components.map(c => [c.id, c]));
    return b.components.every(c => {
      const o = old.get(c.id);
      if (!o || o.part !== c.part) return false;
      return !mated.has(c.id) || JSON.stringify(o.tf) === JSON.stringify(c.tf);
    });
  }

  /** The parts' display meshes to keep in the saved file: from the last build, else the ones the file came with. */
  private previewBytes(): Uint8Array | null {
    // lightweight: the meshes the file came with plus every part loaded since (FR-ASM-043)
    if (this.light) return packAsmPreview(this.light) ?? this.filePreview;
    if (this.lastBuilt) return encodeAsmPreview(this.lastBuilt.comps, this.lastBuilt.parts, k => this.doc?.parts[k]?.doc?.color);
    return this.doc && !this.dirty ? this.filePreview : null;
  }

  /** `placed.json` for a saved file: where the shown components of `doc` sit (null when nothing is placed). */
  private placedFor(doc: AsmDoc | null): string | null {
    if (!doc) return null;
    try {
      const comps = this.expand(doc).doc.components.filter(c => !c.suppressed && !c.hidden);
      return comps.length ? placedText(comps) : null;
    } catch { return null; }
  }

  /** Document tabs (FR-DOC-003): the open assembly with its undo history, kept while another document is shown. */
  park(): AsmTab | null {
    this.mateLabel?.remove(); this.mateLabel = null;
    if (!this.doc) return null;
    this.closeTools();
    this.hideCrumbs();
    const tab: AsmTab = { doc: this.doc, fileName: this.fileName, handle: this.handle, undo: this.undoStack, redo: this.redoStack, savedAt: this.savedAt, sel: this.selected, whole: this.whole, vault: this.vault, folder: this.folder, refBase: this.refBase, light: this.light, preview: this.light ? this.filePreview : null, rev: this.rev, geo: new Map(this.geo) };
    this.close();
    return tab;
  }

  /** Shows a parked assembly again. */
  resume(tab: AsmTab) {
    this.load(tab.doc, tab.fileName, tab.handle, tab.folder, tab.refBase, tab.light ?? null);
    if (tab.light) this.filePreview = tab.preview ?? null;
    for (const [k, g] of tab.geo ?? []) this.geo.set(k, g);
    this.rev = tab.rev;
    this.undoStack = tab.undo;
    this.redoStack = tab.redo;
    this.savedAt = tab.savedAt;
    this.selected = tab.sel;
    if (tab.whole === false) this.unlit();
    this.vault = tab.vault;
    this.renderAll();
    // parts saved in their own tabs meanwhile come in
    if (this.folder) void this.refreshRefs();
  }

  /**
   * The open assembly came from a vault (FR-PDM-010/081): Save writes the working copy there, only while it is
   * checked out here; the title shows the version and the lock.
   */
  vault: VaultTie | null = null;
  setVault(v: VaultTie | null) {
    this.vault = v;
    if (this.doc) this.renderAll();
  }
  /** Marks the open assembly saved (the vault wrote it). */
  markSaved() {
    if (!this.doc) return;
    this.savedAt = snap(this.doc); journalDrop(this.doc.id);
    this.renderAll();
  }

  private load(doc: AsmDoc, fileName: string, handle: FileSystemFileHandle | null, folder: FileSystemDirectoryHandle | null = null, refBase: RefBase = new Map(), light: Map<string, Uint8Array> | null = null) {
    this.host.leaveOthers();
    this.folder = folder;
    this.refBase = refBase;
    this.missingLinks.clear();
    this.refWhy.clear();
    document.getElementById("asm-refs")?.remove();
    this.motion?.close();
    this.doc = doc;
    this.savedAt = snap(doc);
    this.undoStack = [];
    this.redoStack = [];
    this.fileName = fileName;
    this.handle = handle;
    this.vault = null;
    this.selected = null;
    this.picked = [];
    this.host.viewer.tint.clear();
    this.moving = null;
    this.mating = null;
    this.interfere = null;
    this.patterning = null;
    this.exploding = null;
    this.exploded = null;
    this.drawExplodeLines(null, 0);
    this.removeMateBar();
    this.expanded = null;
    this.clearOverlay();
    this.solved = null;
    this.geo.clear();
    this.centres.clear();
    this.first = true;
    this.lastBuilt = null;
    this.filePreview = null;
    this.previewShown = false;
    this.light = light;
    this.lightParts = light ? JSON.stringify(doc.parts) : "";
    this.lightClosed = false;
    this.endRegion();
    document.getElementById("app")!.classList.add("asm");
    $("#empty").hidden = true;
    this.host.viewer.emptySize = 50;
    $("#t-asm").hidden = false;
    this.host.selectLeftTab("asm");
    if (!light) this.kernel.warm();
    this.renderAll();
    this.host.opened?.(this.label());
    this.rebuild();
  }

  close() {
    this.mateLabel?.remove(); this.mateLabel = null;
    if (!this.doc) return;
    this.planes.clear();
    this.planes.hover = null;
    this.dropFill();
    this.fillFrom = null;
    this.hideCrumbs();
    this.isolated = null;
    this.isoHid.clear();
    document.getElementById("asm-iso")?.remove();
    document.getElementById("asm-refs")?.remove();
    document.getElementById("asm-light")?.remove();
    hideCtxBar();
    this.light = null;
    for (const o of [...this.ghostGroup.children]) this.dropGhost(o.userData.ghost);
    this.ghostGroup.visible = false;
    this.picked = [];
    this.host.viewer.tint.clear();
    this.motion?.close();
    this.doc = null;
    this.simHook?.changed();
    this.vault = null;
    this.renderVaultBar();
    this.drag = null;
    this.mating = null;
    this.interfere = null;
    this.patterning = null;
    this.exploding = null;
    this.exploded = null;
    this.drawExplodeLines(null, 0);
    this.removeMateBar();
    this.clearOverlay();
    this.gen++;
    this.building = false;
    this.again = false;
    $("#asm-busy").hidden = true;
    this.kernel.stop();
    document.getElementById("app")!.classList.remove("asm");
    this.host.viewer.emptySize = 1;
    $("#t-asm").hidden = true;
    $("#asm-bar").hidden = true;
    $("#asm-quick").hidden = true;
    this.host.selectLeftTab("tree");
  }

  /**
   * The assembly's file name without its extension (its document name before the first save): what the tree, the
   * window title and downloads call it, so they never differ from the document tab.
   */
  fileStem() { return this.fileName ? this.fileName.replace(/\.[^.]+$/, "") : this.doc?.name || "Assembly"; }

  /** The assembly takes the name of the file it is saved as, as a part does: no undo step of its own. */
  private takeName(file: string) {
    const base = file.replace(/\.[^.]+$/, "");
    if (base && this.doc) this.doc.name = base;
  }

  private label() { return `${this.fileName || `${this.doc!.name}${ASM_EXT}`}${this.vault ? ` · ${this.vault.label}` : ""}${this.dirty ? " •" : ""}`; }

  // ---------- changes, undo ----------

  /** Applies a change as one undo step and rebuilds. */
  /** Assembly properties (title block fields and custom properties for drawings), one undo step. */
  async editProps() {
    if (!this.doc) return;
    const p = await askAsmProps(this.fileStem(), this.doc.props);
    if (!p || JSON.stringify(p) === JSON.stringify(this.doc.props ?? {})) return;
    this.change(d => { if (Object.keys(p).length) d.props = p; else delete d.props; });
  }

  change(fn: (d: AsmDoc) => void) {
    if (!this.doc) return;
    this.dropFill();
    const before = snap(this.doc);
    const next = restore<AsmDoc>(before);
    fn(next);
    // A part edited meanwhile may have come back with its flush faces joined: mates and external references follow.
    settleJoins(this.doc, next);
    // A lightweight assembly builds its parts first when the change needs their faces (FR-ASM-041).
    if (this.light && !this.lightSafe(restore<AsmDoc>(before), next)) { this.light = null; this.lightParts = ""; this.kernel.warm(); }
    if (!this.light) {
      this.applySolve(next);
      this.syncContext(next);
      this.syncRoutes(next);
    }
    if (this.interfere?.pairs) { this.interfere.pairs = null; this.clearOverlay(); }
    if (sameSnap(snap(next), before)) { this.renderTree(); return; }
    this.undoStack.push(before);
    if (this.undoStack.length > 100) this.undoStack.shift();
    this.redoStack = [];
    this.doc = next;
    this.rev++;
    this.renderAll();
    this.rebuild();
  }

  /** The Undo / Redo tip names the step (exam #73). */
  private undoTip(redo: boolean) {
    const top = (redo ? this.redoStack : this.undoStack).at(-1);
    if (!top || !this.doc) return t(redo ? "Redo (Ctrl+Y)" : "Undo (Ctrl+Z)");
    const other = restore<AsmDoc>(top);
    const n = redo ? stepName(this.doc, other) : stepName(other, this.doc);
    const say = (v: string | number) => (Object.values(STD_LABEL).includes(String(v)) ? t(String(v)) : featureLabel(String(v)));
    if (n.params?.old !== undefined) n.params = { old: say(n.params.old), name: say(n.params.name) };
    else if (n.params?.name !== undefined && Object.values(STD_LABEL).includes(String(n.params.name))) n.params = { ...n.params, name: t(String(n.params.name)) };
    return t(redo ? "Redo: {what} (Ctrl+Y)" : "Undo: {what} (Ctrl+Z)", { what: t(n.key, n.params) });
  }

  /** The assembly's named views (FR-UI-104). */
  namedViews(): NamedViews | null {
    if (!this.doc) return null;
    const set = (list: NamedView[]) => { if (!this.doc) return; if (list.length) this.doc.views = list; else delete this.doc.views; this.host.setDoc(this.label()); };
    return {
      list: () => [...(this.doc?.views ?? [])],
      save: v => set([...(this.doc?.views ?? []).filter(x => x.name !== v.name), v]),
      remove: name => set((this.doc?.views ?? []).filter(x => x.name !== name)),
    };
  }
  /** What the undo history holds, long strings counted once (tests, debug handle). */
  historySize() { return snapSize([...this.undoStack, ...this.redoStack, this.savedAt]); }
  undo() { this.step(this.undoStack, this.redoStack); }
  redo() { this.step(this.redoStack, this.undoStack); }
  private step(from: Snap[], to: Snap[]) {
    const s = from.pop();
    if (!s || !this.doc) return;
    this.dropFill();
    this.fillFrom = null;
    this.rev++;
    to.push(snap(this.doc));
    const views = this.doc.views;
    this.doc = restore<AsmDoc>(s);
    // Named views are view data (FR-UI-104): undo keeps the current ones.
    if (views?.length) this.doc!.views = views; else delete this.doc!.views;
    // Typed angles belong to the pose undone; the Move panel shows the restored pose afresh (exam #73).
    this.typedAngles.clear();
    const pm = document.getElementById("asm-pm");
    if (pm && this.moving) delete pm.dataset.id;
    if (this.moving && !this.doc!.components.some(c => c.id === this.moving)) this.moving = null;
    this.renderAll();
    this.rebuild();
  }

  // ---------- rebuild ----------

  /** Places the components in the kernel and shows them; while one runs, the newest request waits. */
  rebuild() {
    if (!this.doc) return;
    if (this.building) { this.again = true; return; }
    this.building = true;
    // Closing or parking the assembly starts a new generation: a build still in flight then just ends.
    const gen = this.gen;
    this.idle = (async () => {
      do {
        this.again = false;
        const doc = this.doc;
        if (!doc) break;
        $("#asm-busy").hidden = false;
        try {
          const ex = this.expand(doc);
          if (this.light) {
            const comps = ex.doc.components.filter(c => !c.suppressed && !c.hidden), kept = this.light;
            const same = !ex.bad.length && JSON.stringify(doc.parts) === this.lightParts;
            // a component shown whose part has no kept mesh: build only those parts and stay lightweight (FR-ASM-043)
            const missing = [...new Set(comps.map(c => c.part).filter(k => !kept.has(k)))];
            if (same && missing.length) {
              await this.loadParts(ex.doc, missing, kept);
              if (gen !== this.gen) return;
              if (this.light !== kept) continue;
            }
            if (same && comps.every(c => kept.has(c.part))) {
              const shown = placedPreview(comps, kept);
              this.shownIds = shown.map(p => p.id);
              const tree: TreeNode = { name: this.fileStem(), parts: [], children: shown.map((p, i) => ({ name: p.data.name, parts: [i], children: [] })) };
              this.host.show(shown.map(p => p.data), tree, this.first && shown.length > 0);
              if (shown.length) this.first = false;
              this.previewShown = true;
              this.applyOpacity();
              this.drawPicked();
              continue;
            }
            // the parts changed, or one could not be loaded on its own: build them all
            this.light = null;
            this.lightParts = "";
            this.kernel.warm();
          }
          const r = await this.kernel.assembly(ex.doc);
          if (gen !== this.gen) return;
          if (this.doc !== doc && this.again) continue;
          this.statuses = r.statuses;
          this.featStatus = r.features ?? [];
          this.props = r.props;
          this.shownIds = r.parts.map(p => p.id);
          this.learn(ex.doc, r.parts);
          const tree: TreeNode = { name: this.fileStem(), parts: [], children: r.parts.map((p, i) => ({ name: p.data.name, parts: [i], children: [] })) };
          this.host.show(r.parts.map(p => p.data), tree, this.first && r.parts.length > 0);
          if (r.parts.length) this.first = false;
          this.previewShown = false;
          this.lastBuilt = { comps: ex.doc.components, parts: r.parts.map(p => ({ id: p.id, data: p.data, ...(p.partColors ? { partColors: p.partColors } : {}) })) };
          this.builtN++;
          this.applyOpacity();
          this.drawPicked();
        } catch (err) {
          if (gen !== this.gen || (err as Error).message === STOPPED) return;
          toast(t("The assembly could not be rebuilt: {err}", { err: t(String((err as Error)?.message ?? err)) }), true);
        }
      } while (this.again);
      $("#asm-busy").hidden = true;
      this.building = false;
      // Panels that read the built assembly (the Assistant's Board in enclosure) redraw on this.
      window.dispatchEvent(new Event("mc-asm-built"));
      // Lightweight: nothing was built, so nothing new is known about faces (FR-ASM-041).
      if (this.light) { this.renderTree(); this.renderBar(); if (this.exploded || this.exploding) this.applyExplode(); return; }
      // Fasteners and parts with mate references get their mates once their faces are known.
      if (this.autoMates.length && this.addAutoMates()) return;
      // A part's geometry may have changed under its mates (AT-P4-2): solve again, as part of the same state.
      if (this.doc && needsSolve(this.doc)) {
        const r = this.solveDoc(this.doc);
        this.solved = r;
        if (r.ok && r.moved) { applySolved(this.doc, r.tfs); this.renderTree(); this.rebuild(); return; }
      }
      // In-context parts (FR-ASM-030) follow the faces they reference, now that the faces are known.
      if (this.doc && this.syncContext(this.doc)) {
        if (++this.ctxPasses <= 3) { this.renderTree(); this.rebuild(); return; }
      } else this.ctxPasses = 0;
      // Routes (FR-RTE-007) follow a reference the rebuild moved inside its part.
      if (this.doc && this.syncRoutes(this.doc)) { if (++this.routePasses <= 2) { this.renderTree(); this.rebuild(); return; } } else this.routePasses = 0;
      // Patterns whose direction was learnt only now: build again with their instances.
      const before = this.expanded?.bad.length ?? 0;
      if (this.doc?.patterns?.length && before && this.expand(this.doc).bad.length < before) { this.rebuild(); return; }
      this.renderTree();
      this.renderBar();
      if (this.mating || this.patterning || this.exploding) this.drawPicks();
      if (this.patterning) this.drawPatternPreview();
      if (this.exploded || this.exploding) this.applyExplode();
      this.motionLooks.clear();
      this.motion?.rebuilt();
      if (this.fillFrom) this.offerFill(); else if (this.fillOffer) this.drawFill();
      void this.joinOlderParts();
    })();
  }

  /** Older parts looked at for flush faces, by how ("early" | "late") and their JSON: with them joined, or null when they keep their seams. */
  private joinedParts = new Map<string, PartDoc | null>();

  /**
   * Parts made before face naming 4 get their flush faces joined here as when they are opened on their own (src/model/joined.ts):
   * no undo step, a saved assembly stays saved. Mates and external references follow. A part one of them would lose an
   * edge of is joined after its last feature instead, and one that needs a seam even then keeps them.
   */
  private async joinOlderParts() {
    const doc = this.doc, gen = this.gen;
    if (!doc) return;
    const older = (a: AsmDoc): PartDoc[] => Object.values(a.parts).flatMap(e => (e.asm ? older(e.asm) : e.doc && canJoin(e.doc) ? [e.doc] : []));
    const parts = [...new Set(older(doc).map(p => JSON.stringify(p)))];
    if (!parts.length) return;
    const how = new Map(parts.map(p => [p, "early" as "early" | "late" | "no"]));
    const was = restore<AsmDoc>(snap(doc));
    let next = doc;
    for (;;) {
      for (const [json, h] of how) {
        const key = `${h}|${json}`;
        if (h === "no" || this.joinedParts.has(key)) continue;
        let got: PartDoc | null = null;
        try { got = await this.kernel.joinOlder(JSON.parse(json) as PartDoc, h === "late"); } catch (err) { if ((err as Error).message === STOPPED) return; }
        // Changed or closed meanwhile: the build that follows looks again.
        if (gen !== this.gen || this.doc !== doc || this.building) return;
        this.joinedParts.set(key, got);
      }
      next = restore<AsmDoc>(snap(doc));
      const put = (a: AsmDoc) => {
        for (const e of Object.values(a.parts)) {
          if (e.asm) { put(e.asm); continue; }
          const json = e.doc && canJoin(e.doc) ? JSON.stringify(e.doc) : "", h = how.get(json);
          if (h === "no") e.doc.joinFaces = false;
          const got = h && this.joinedParts.get(`${h}|${json}`);
          if (got) e.doc = structuredClone(got);
        }
      };
      put(next);
      settleJoins(was, next);
      let again = false;
      const look = (a: AsmDoc, b: AsmDoc) => {
        for (const [k, e] of Object.entries(a.parts)) {
          const o = b.parts[k], json = o?.doc && canJoin(o.doc) ? JSON.stringify(o.doc) : "", h = how.get(json);
          if (e.asm && o?.asm) look(e.asm, o.asm);
          else if (e.doc?.joinFaces === false && h && h !== "no") { how.set(json, h === "early" ? "late" : "no"); again = true; }
        }
      };
      look(next, was);
      if (!again) break;
    }
    if (JSON.stringify(next.parts) === JSON.stringify(doc.parts)) return;
    const clean = !this.dirty;
    this.doc = next;
    rebase(this.refBase, was, next);
    if (clean) this.savedAt = snap(next);
    this.rebuild();
  }

  // ---------- interference, BOM, STEP (FR-ASM-020/024, AT-P4-4..6) ----------

  /** Interference detection: every overlapping pair with its volume; the overlaps are drawn red. */
  async runInterference(touch = this.interfere?.touch ?? false) {
    if (!this.doc) return;
    if (!this.interfere) this.closeTools();
    const clear = this.interfere?.clear ?? 1;
    const it = this.interfere = { touch, pairs: null, sel: -1, clear, near: null } as NonNullable<AsmController["interfere"]>;
    this.renderAll();
    $("#asm-busy").hidden = false;
    try {
      const doc = this.expand(this.doc).doc;
      const pairs = await this.kernel.interference(doc, touch);
      if (this.interfere !== it) return;
      it.pairs = pairs;
      // Show the interferences at once; the clearance rows follow.
      this.drawOverlay();
      this.renderPanel();
      // Clearance: pairs closer than the minimum that do not already interfere.
      const near = clear > 0 ? await this.kernel.clearance(doc, clear) : [];
      if (this.interfere !== it) return;
      const hit = new Set(pairs.map(p => `${p.a}|${p.b}`));
      it.near = near.filter(p => p.distance > 1e-6 && !hit.has(`${p.a}|${p.b}`));
      this.drawOverlay();
    } catch (err) {
      // The panel was closed while the clearance rows were still being worked out (opening a part stops the kernel): nothing failed for the user (exam #95).
      if (this.interfere === it) toast(t("Interference detection failed: {err}", { err: t(String((err as Error)?.message ?? err)) }), true);
    }
    finally { $("#asm-busy").hidden = true; }
    this.renderPanel();
  }

  closeInterference() {
    this.interfere = null;
    this.clearOverlay();
    this.renderAll();
  }

  private drawOverlay() {
    this.clearOverlay();
    const it = this.interfere;
    it?.pairs?.forEach((p, i) => {
      if (!p.position.length) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(p.position, 3));
      const on = it.sel === i || it.sel < 0;
      const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xe03131, transparent: true, opacity: on ? 0.85 : 0.25, side: THREE.DoubleSide, depthTest: false, depthWrite: false }));
      mesh.renderOrder = 10;
      this.overlay.add(mesh);
    });
    // Clearance: an orange line between the nearest points of each close pair.
    const n0 = it?.pairs?.length ?? 0;
    it?.near?.forEach((p, i) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute([...p.p1, ...p.p2], 3));
      const on = it.sel === n0 + i || it.sel < 0;
      const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xf08c00, transparent: true, opacity: on ? 1 : 0.3, depthTest: false }));
      line.renderOrder = 11;
      this.overlay.add(line);
    });
    this.host.viewer.invalidate();
  }

  private clearOverlay() {
    const geoms = new Set<THREE.BufferGeometry>();
    for (const o of [...this.overlay.children]) { this.overlay.remove(o); geoms.add((o as THREE.Mesh).geometry); }
    for (const g of geoms) g.dispose();
    this.host.viewer.invalidate();
  }

  private renderInterference() {
    const pm = $("#asm-pm"), it = this.interfere!;
    pm.hidden = false;
    pm.dataset.id = "interfere";
    const name = (id: string) => this.comp(id)?.name ?? "?";
    const vol = (v: number) => `${v.toLocaleString(undefined, { maximumFractionDigits: 3 })} mm³`;
    const rows = it.pairs?.map((p, i) => `<button class="pm-box${it.sel === i ? " focus" : ""}" data-pair="${i}" translate="no">${esc(name(p.a))} ↔ ${esc(name(p.b))}: ${esc(p.volume > 0 ? vol(p.volume) : t("touching"))}</button>`).join("") ?? "";
    const total = it.pairs?.reduce((s, p) => s + p.volume, 0) ?? 0;
    const n0 = it.pairs?.length ?? 0;
    const mm = (v: number) => `${v.toLocaleString(undefined, { maximumFractionDigits: 3 })} mm`;
    const nearRows = it.near?.map((p, i) => `<button class="pm-box${it.sel === n0 + i ? " focus" : ""}" data-pair="${n0 + i}" translate="no">${esc(name(p.a))} ↔ ${esc(name(p.b))}: ${esc(mm(p.distance))}</button>`).join("") ?? "";
    pm.innerHTML = `<div class="pm-head pm-top"><h3>${esc(t("Interference detection"))}</h3><span class="pm-okc"><button class="pm-ok" data-a="ok" title="${esc(t("OK (Enter)"))}" aria-label="${esc(t("OK (Enter)"))}">✓</button></span></div>`
      + `<fieldset class="pm-group"><legend>${esc(t("Results"))}</legend>`
      + (it.pairs === null ? `<p class="pm-help muted" role="status">${esc(t("Checking…"))}</p>`
        : it.pairs.length ? `<p class="pm-help" role="status" data-istatus>${esc(t("{n} interference|{n} interferences", { n: it.pairs.length }))} · ${esc(vol(total))}</p><div class="pm-items">${rows}</div>`
        : `<p class="pm-help" role="status" data-istatus>${esc(t("No interference."))}</p>`)
      + `</fieldset><fieldset class="pm-group"><legend>${esc(t("Clearance check"))}</legend>`
      + `<label class="pm-field"><span>${esc(t("Minimum clearance"))}</span><span class="pm-in"><input type="text" inputmode="decimal" data-clear value="${esc(String(it.clear))}" spellcheck="false" /><span class="muted">mm</span></span></label>`
      + (it.near === null ? "" : it.near.length ? `<p class="pm-help" role="status" data-cstatus>${esc(t("{n} pair closer than the minimum|{n} pairs closer than the minimum", { n: it.near.length }))}</p><div class="pm-items">${nearRows}</div>`
        : `<p class="pm-help" role="status" data-cstatus>${esc(t("No clearance below the minimum."))}</p>`)
      + `</fieldset><fieldset class="pm-group"><legend>${esc(t("Options"))}</legend><label class="pm-field pm-check"><input type="checkbox" data-a="touch"${it.touch ? " checked" : ""} /> ${esc(t("Treat coincidence as interference"))}</label><p class="pm-help muted">${esc(t("Hidden components are left out."))}</p><button class="btn small" data-a="again">${esc(t("Calculate"))}</button></fieldset>`;
    pm.querySelector("[data-a=ok]")!.addEventListener("click", () => this.closeInterference());
    pm.querySelector("[data-a=again]")!.addEventListener("click", () => void this.runInterference());
    const ci = pm.querySelector<HTMLInputElement>("[data-clear]")!;
    ci.addEventListener("change", () => {
      const v = Number(ci.value.replace(",", "."));
      if (!Number.isFinite(v) || v < 0) { ci.setAttribute("aria-invalid", "true"); return; }
      it.clear = v;
      void this.runInterference();
    });
    ci.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); ci.dispatchEvent(new Event("change")); } });
    pm.querySelector<HTMLInputElement>("[data-a=touch]")!.addEventListener("change", e => void this.runInterference((e.target as HTMLInputElement).checked));
    pm.querySelectorAll<HTMLElement>("[data-pair]").forEach(b => b.addEventListener("click", () => { it.sel = it.sel === Number(b.dataset.pair) ? -1 : Number(b.dataset.pair); this.drawOverlay(); this.renderPanel(); }));
  }

  /** Density (g/cm³) of the part material of shown part `i` (FR-MAT-002 assembly mass properties); null when its part has no material. */
  partDensity(i: number): number | null {
    const c = this.anyComp(this.shownIds[i] ?? null);
    if (!c) return null;
    const e = this.expanded?.doc.parts[c.part] ?? this.doc?.parts[c.part];
    return e?.doc?.material?.density ?? null;
  }

  /**
   * Shown part `i` as bodies with their own densities, when a body of its part has its own material
   * (FR-MAT-001): the others take the part's material, else `fallback`. Null for every other part.
   */
  partMasses(i: number, fallback: number): MassBody[] | null {
    const id = this.shownIds[i], own = id ? this.ownBodies.get(id) : undefined, c = this.anyComp(id ?? null);
    if (!own || !c) return null;
    const d = (this.expanded?.doc.parts[c.part] ?? this.doc?.parts[c.part])?.doc;
    return d ? bodyMasses(own, k => d.bodies?.[k]?.material?.density, d.material?.density ?? fallback) : null;
  }

  /** Mass in kg of one instance of part `k` from its bodies' own materials; undefined when it has none, null when a body has no material at all. */
  private bodiesKg(k: string, d: PartDoc | undefined): number | null | undefined {
    const own = this.partBodies.get(k);
    if (!own || !d) return undefined;
    let kg = 0;
    for (const b of own) {
      const rho = d.bodies?.[b.key]?.material?.density ?? d.material?.density;
      if (rho === undefined) return null;
      kg += (b.volume / 1e6) * rho;
    }
    return kg;
  }

  /** BOM rows (FR-ASM-024): one per part, in the order first used, with quantity and mass. */
  /** BOM type: top level (sub-assemblies as one row) or parts only (flattened, FR-ASM-024). */
  /** What the BOM dialog lists (Settings ▸ Assemblies; the dialog's own choice is kept there too). */
  get bomMode(): "top" | "parts" { return getPref("asmBom"); }
  set bomMode(m: "top" | "parts") { setPrefs({ asmBom: m }); }
  private patterned: AsmDoc | null = null;

  /** BOM rows (FR-ASM-024): one per part or sub-assembly, in the order first used, with quantity and unit mass. */
  bom(mode = this.bomMode) {
    if (!this.doc) return [];
    const ex = this.expand(this.doc), flat = ex.doc, top = this.patterned ?? this.doc;
    const entry = (k: string) => flat.parts[k] ?? top.parts[k];
    const unit = (k: string): number | null => {
      const p = entry(k);
      if (!p) return null;
      if (p.asm) {
        let sum = 0;
        for (const [fk, fp] of Object.entries(flat.parts)) {
          if (!fk.startsWith(`${k}/`)) continue;
          const n = flat.components.filter(c => c.part === fk && !c.suppressed && c.id.split("/").length > 1).length / Math.max(1, top.components.filter(c => c.part === k && !c.suppressed).length);
          const own = this.bodiesKg(fk, fp.doc);
          if (own === null) return null;
          if (own !== undefined) { sum += n * own; continue; }
          const v = this.volumes.get(fk);
          if (v === undefined || !fp.doc.material) return null;
          sum += n * (v / 1e6) * fp.doc.material.density;
        }
        return sum;
      }
      const own = this.bodiesKg(k, p.doc);
      if (own !== undefined) return own;
      const v = this.volumes.get(k);
      return v !== undefined && p.doc.material ? (v / 1e6) * p.doc.material.density : null;
    };
    const rows: { item: number; part: string; number: string; description: string; material: string; qty: number; mass: number | null; vendor: string; url: string; route?: boolean }[] = [];
    const routes: PartDoc[] = [];
    const at = new Map<string, number>(), same = new Map<string, string>();
    // Parts only: the same part used at the top and inside sub-assemblies is one row.
    const group = (k: string) => {
      if (mode !== "parts") return k;
      let g = same.get(k);
      if (g === undefined) { const p = entry(k); g = p ? JSON.stringify(p.doc) : k; same.set(k, g); }
      return g;
    };
    for (const c of (mode === "parts" ? flat : top).components) {
      if (c.suppressed) continue;
      // Routes are listed after the parts as pipe by size with its total length, and elbows by angle (FR-RTE-009).
      const rd = entry(c.part)?.doc;
      if (rd && !entry(c.part)!.asm && routeOf(rd)) { routes.push(rd); continue; }
      const gk = group(c.part);
      let i = at.get(gk);
      if (i === undefined) {
        const p = entry(c.part);
        if (!p) continue;
        const d = p.asm ? null : p.doc;
        i = rows.length;
        at.set(gk, i);
        const vd = vendorOf(d);
        rows.push({ item: i + 1, part: p.name, number: d?.props?.partNumber ?? "", description: d?.props?.description ?? "", material: d?.material?.name ?? "", qty: 0, mass: unit(c.part), vendor: vd?.vendor ?? "", url: vd?.url ?? "" });
      }
      rows[i].qty++;
    }
    for (const r of routeBom(routes)) rows.push({ item: rows.length + 1, part: r.part, number: "", description: "", material: r.material, qty: r.qty, mass: r.mass, vendor: "", url: "", route: true });
    return rows;
  }

  showBom() {
    const dlg = $<HTMLDialogElement>("#asm-bom"), rows = this.bom();
    const sel = dlg.querySelector<HTMLSelectElement>("#asm-bom-type");
    if (sel) { sel.value = this.bomMode; sel.onchange = () => { this.bomMode = sel.value as "top" | "parts"; dlg.close(); this.showBom(); }; }
    const kg = (m: number | null) => (m === null ? "" : m.toLocaleString(undefined, { maximumFractionDigits: 4 }));
    $("#asm-bom-body").innerHTML = `<table class="v-table"><thead><tr><th>${esc(t("Item"))}</th><th>${esc(t("Part"))}</th><th>${esc(t("Part number"))}</th><th>${esc(t("Description"))}</th><th>${esc(t("Material"))}</th><th>${esc(t("Qty"))}</th><th>${esc(t("Mass (kg)"))}</th><th>${esc(t("Vendor"))}</th></tr></thead><tbody>`
      + rows.map(r => `<tr><td>${r.item}</td><td translate="no"${r.route ? " data-route" : ""}>${esc(r.route ? shownDesc(r.part) : r.part)}</td><td translate="no">${esc(r.number)}</td><td translate="no">${esc(r.description)}</td><td>${esc(r.material ? t(r.material) : "")}</td><td>${r.qty}</td><td>${kg(r.mass)}</td>`
        + `<td translate="no">${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer" data-buy>${esc(r.vendor)}</a>` : ""}</td></tr>`).join("") + `</tbody></table>`;
    const done = () => dlg.close();
    dlg.querySelector<HTMLButtonElement>("[data-a=close]")!.onclick = done;
    dlg.querySelector<HTMLButtonElement>("[data-a=csv]")!.onclick = () => this.bomCsv();
    dlg.showModal();
  }

  /** The BOM as CSV (English headers, like the other exports). */
  bomCsvText() {
    const q = (v: string | number) => { const s = String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const lines = [["Item", "Part", "Part number", "Description", "Material", "Qty", "Mass (kg)", "Vendor", "Vendor URL"].join(",")];
    for (const r of this.bom()) lines.push([r.item, r.part, r.number, r.description, r.material, r.qty, r.mass === null ? "" : r.mass.toFixed(6), r.vendor, r.url].map(q).join(","));
    return `${lines.join("\r\n")}\r\n`;
  }

  private bomCsv() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([this.bomCsvText()], { type: "text/csv" }));
    a.download = `${this.fileStem()}-bom.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  /** STEP of the assembly (AT-P4-6): reopens with one named part per component, in place. */
  async exportStep() {
    if (!this.doc) return;
    $("#asm-busy").hidden = false;
    try {
      const bytes = await this.kernel.assemblyStep(this.expand(this.doc).doc);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "model/step" }));
      a.download = `${this.fileStem()}.step`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      toast(t("Saved as STEP"), "success");
    } catch (err) { toast(t("Export failed: {err}", { err: t(String((err as Error)?.message ?? err)) }), true); }
    finally { $("#asm-busy").hidden = true; }
  }

  /** Export triangles per shown component at a chord deviation `lin` mm and angle `ang` rad, by view part index. */
  async exportMeshes(lin: number, ang: number): Promise<Map<number, ExportMesh> | null> {
    if (!this.doc) return null;
    const r = await this.kernel.exportMesh("asm", lin, ang, this.expand(this.doc).doc);
    const out = new Map<number, ExportMesh>();
    for (const m of r) { const i = this.shownIds.indexOf(String(m.id)); if (i >= 0) out.set(i, m.mesh); }
    return out;
  }

  /** The STEP bytes, for tests. */
  stepBytes() { return this.doc ? this.kernel.assemblyStep(this.expand(this.doc).doc) : null; }

  // ---------- component patterns and exploded views (FR-ASM-022/023) ----------

  // ---------- fastener library and mate references (FR-ASM-028, FR-MATE-011) ----------

  /** Toolbox "Size from the hole", kept per browser. */
  private get fastenAuto() { return getPref("toolboxAuto"); }

  startFasteners() {
    if (!this.doc) return;
    this.closeTools();
    this.fastening = { kind: "iso4762", size: "M6", length: defaultLength("iso4762", "M6"), placed: 0, auto: this.fastenAuto, by: localStorage.getItem("mc:toolboxBy") === "std" ? "std" : "type", cat: "Screws", std: "ISO", q: "", socket: localStorage.getItem("mc:toolboxSocket") !== "off", model: "" };
    this.renderAll();
    // the panel takes the focus (the bar's button is redrawn), so Tab goes through the library and Esc closes it
    requestAnimationFrame(() => { const pm = document.querySelector<HTMLElement>("#asm-pm"); if (pm && !pm.hidden && !pm.contains(document.activeElement)) { focusPanel(pm); } });
  }

  /** A fastener of the panel's kind, size and length; the same one again shares its part (and BOM row). */
  private fastenerDoc(): PartDoc {
    const f = this.fastening!;
    const pd = fastenerPart(f.kind, f.size, fastenerInfo(f.kind).screw ? f.length : undefined);
    pd.id = `fastener:${f.kind}:${f.size}${fastenerInfo(f.kind).screw ? `x${f.length}` : ""}`;
    return pd;
  }

  /** Inserts the panel's fastener: at `tf`, mated to a hole when one is given. */
  insertFastener(tf?: Tf, hole?: { axis: MateRef; seat: MateRef }) {
    const f = this.fastening;
    if (!this.doc || !f) return;
    const pd = this.fastenerDoc(), base = fastenerName(f.kind, f.size, f.length);
    const key = this.sourceKey(pd), id = uid("c_"), firstOne = !this.doc.components.length;
    let at = tf;
    if (!at) {
      const box = this.host.viewer.parts.length ? this.host.viewer.computeBounds() : null;
      // Clear of the model by a little, whatever its size: a share of its width put each next part twice as far away.
      const wide = Math.max(...fastenerShape(f.kind, f.size, f.length).solids.map(s => (s.t === "rev" || s.t === "plate" ? Math.max(...s.pts.map(q => Math.abs(q[0]))) : s.t === "hex" ? s.s / Math.sqrt(3) : s.x / 2)));
      at = firstOne || !box ? IDENTITY : translation([box.max.x + wide + 10, 0, 0]);
    }
    this.change(d => {
      d.parts[key] ??= { name: base, file: `${base}.mcadprt`, doc: pd };
      const n = d.components.filter(c => c.part === key).length + 1;
      d.components.push({ id, name: `${base}<${n}>`, part: key, tf: at!, ...(firstOne ? { fixed: true } : {}) });
    });
    if (hole) this.autoMates.push({ comp: id, hole });
    f.placed++;
    this.selected = id;
    this.unlit();
    this.renderAll();
  }

  /**
   * A click on a hole: its cylinder gives the axis, the end nearer the click the flat face the fastener
   * seats on (the one facing out of the hole there). The fastener goes in along the axis from that face.
   */
  private pickHole(x: number, y: number) {
    const on = this.socketAt(x, y);
    if (on) {
      if ("err" in on) { toast(on.err, true); return; }
      this.hideGhost();
      this.insertOn(on.comp, on.tf);
      return;
    }
    const hit = this.holeNear(x, y) ?? this.host.partAt(x, y);
    if (hit) this.fastenHole(hit.idx, hit.face, hit.point);
  }

  /**
   * The hole under (x, y), or one whose wall is within 8 px of it (a pointer on the rim, on the face round
   * the hole), as a hit on its cylinder that `holeSpot` can place the panel's part on.
   */
  private holeNear(x: number, y: number): { idx: number; face: number; point: V3 } | null {
    const ok = (h: { idx: number; face: number; point: V3 } | null) => !!h && this.host.viewer.parts[h.idx]?.data.faces[h.face]?.type === "cylinder" && !("err" in this.holeSpot(h.idx, h.face, h.point));
    const h0 = this.host.partAt(x, y);
    if (ok(h0)) return this.seenEnd(h0!);
    let flat = h0;
    for (const r of [3, 6, 8]) for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4, h = this.host.partAt(x + r * Math.cos(a), y + r * Math.sin(a));
      // Beside the hole, the face pointed at says which end is meant.
      if (ok(h)) return h0 && h0.idx === h!.idx ? { ...h!, point: h0.point } : this.seenEnd(h!);
      flat ??= h;
    }
    // Seen straight along a hole no ray meets its wall: a click on the face beside the rim takes the hole there.
    if (flat) {
      const at = flat, v = this.host.viewer, part = v.parts[at.idx], P = new THREE.Vector3(...at.point);
      let best: { idx: number; face: number; point: V3 } | null = null, bd = Infinity;
      part?.data.faces.forEach((f, j) => {
        if (f.type !== "cylinder" || !f.axis || !f.radius) return;
        const o = v.toWorld(part, new THREE.Vector3(...f.center)), ax = v.dirToWorld(part, new THREE.Vector3(...f.axis)).normalize();
        const w = P.clone().sub(o), d = w.sub(ax.clone().multiplyScalar(w.dot(ax))).length() - f.radius;
        const h = { idx: at.idx, face: j, point: at.point };
        if (d >= -1e-6 && d < 0.6 * f.radius && d < bd && ok(h)) { bd = d; best = h; }
      });
      if (best) return best;
    }
    return null;
  }

  /**
   * A hit on a hole's wall, moved to the end that faces the view when the hole is shorter than it is wide: in a
   * thin panel only the far half of the wall can be seen, and the part went onto the side turned away.
   */
  private seenEnd(h: { idx: number; face: number; point: V3 }) {
    const v = this.host.viewer, part = v.parts[h.idx], d = part.data, f = d.faces[h.face];
    if (!f.axis || !f.radius) return h;
    const [cx, cy, cz] = f.center, [ax, ay, az] = f.axis;
    let lo = Infinity, hi = -Infinity;
    for (let i = f.triStart * 3; i < (f.triStart + f.triCount) * 3; i++) {
      const q = d.index[i] * 3, s = (d.positions[q] - cx) * ax + (d.positions[q + 1] - cy) * ay + (d.positions[q + 2] - cz) * az;
      if (s < lo) lo = s;
      if (s > hi) hi = s;
    }
    if (hi - lo >= 2 * f.radius) return h;
    const s = v.dirToWorld(part, new THREE.Vector3(ax, ay, az)).dot(v.camera.getWorldDirection(new THREE.Vector3())) < 0 ? hi : lo;
    return { ...h, point: v.toWorld(part, new THREE.Vector3(cx + ax * s, cy + ay * s, cz + az * s)).toArray() as V3 };
  }

  // ---------- a tube and its socket ----------

  /** The socket the panel puts under its tube: the one picked, else the first that takes it; null when none does. */
  private tubeSocket(): { kind: SocketKind; model: string } | null {
    const f = this.fastening!, kinds = socketsFor(f.kind, f.size);
    if (!kinds.length) return null;
    const own = kinds.find(k => fastenerInfo(k).table[f.model]);
    return own ? { kind: own, model: f.model } : { kind: kinds[0], model: fastenerInfo(kinds[0]).first ?? fastenerSizes(kinds[0])[0] };
  }

  /** The Toolbox socket under (x, y) with the panel's tube standing in it, or why it does not go in; null when it is no socket or the panel holds no tube. */
  private socketAt(x: number, y: number): { comp: string; tf: Tf; name: string } | { err: string } | null {
    const f = this.fastening, hit = f && plugOf(f.kind, f.size) ? this.host.partAt(x, y) : null;
    const c = hit ? this.comp(this.shownIds[hit.idx]) : null, own = c && fastenerOfId(this.doc?.parts[c.part]?.doc?.id);
    if (!f || !c || !own || !isSocketKind(own.kind)) return null;
    const name = fastenerName(f.kind, f.size, f.length);
    if (!socketTakes(own.kind, f.kind, f.size)) {
      const s = this.tubeSocket();
      return { err: s ? t("{tube} does not fit the socket {model}. It takes {right}.", { tube: name, model: own.size, right: s.model }) : t("{tube} does not fit the socket {model}.", { tube: name, model: own.size }) };
    }
    return { comp: c.id, tf: compose(c.tf, tubeInSocket(own.kind, own.size, f.kind, f.size)), name: own.size };
  }

  /** Puts the panel's tube in the socket `on`, held there. */
  private insertOn(on: string, tf: Tf) {
    this.insertFastener(tf);
    this.autoMates.push({ comp: this.selected!, on });
  }

  /** Runs `fn` with the panel holding the tube's socket instead of the tube. */
  private asSocket<T>(s: { kind: SocketKind; model: string }, fn: () => T): T {
    const f = this.fastening!, was = { kind: f.kind, size: f.size, auto: f.auto };
    Object.assign(f, { kind: s.kind, size: s.model, auto: false });
    try { return fn(); } finally { Object.assign(f, was); }
  }

  /** The socket that goes under the tube on a plain hole, when the panel says so. */
  private withSocket() { const f = this.fastening; return f?.socket ? this.tubeSocket() : null; }

  /** Inserts the panel's fastener on the hole whose cylinder is face `face` of shown part `idx`; `point` picks the end. */
  fastenHole(idx: number, faceIdx: number, point: V3) {
    if (!this.fastening) return;
    const sock = this.withSocket(), f = this.fastening;
    if (sock) {
      const at = this.asSocket(sock, () => this.holeSpot(idx, faceIdx, point));
      if ("err" in at) { toast(at.err, true); return; }
      this.hideGhost();
      // One undo step for the two of them.
      this.asSocket(sock, () => this.insertFastener(at.tf, { axis: at.axis, seat: at.seat }));
      const mark = this.undoStack.length;
      this.insertOn(this.selected!, compose(at.tf, tubeInSocket(sock.kind, sock.model, f.kind, f.size)));
      this.undoStack.length = Math.min(this.undoStack.length, mark);
      return;
    }
    const spot = this.holeSpot(idx, faceIdx, point);
    if ("err" in spot) { toast(spot.err, true); return; }
    if (spot.size !== this.fastening.size) this.setFastener({ size: spot.size });
    this.hideGhost();
    this.insertFastener(spot.tf, { axis: spot.axis, seat: spot.seat });
  }

  /**
   * Where the panel's fastener goes on the hole whose cylinder is face `faceIdx` of shown part `idx`: its
   * placement (Z out of the hole at the seat face of the end nearer `point`), the faces it mates to and its
   * size (the hole's, with Size from the hole), or why it cannot go there.
   */
  private holeSpot(idx: number, faceIdx: number, point: V3): { tf: Tf; axis: MateRef; seat: MateRef; size: string; dia: number } | { err: string } {
    const f = this.fastening!;
    const id = this.shownIds[idx], face = this.faceNames[idx]?.[faceIdx], c = this.comp(id);
    const notHole = { err: t("Click the cylindrical face of a hole.") };
    if (!c || !face) return notHole;
    const g = this.worldGeo({ comp: id, face });
    if (g?.k !== "axis" || this.host.viewer.parts[idx]?.data.faces[faceIdx]?.type !== "cylinder") return notHole;
    // How far the cylinder runs along its axis, from its triangles.
    const data = this.host.viewer.parts[idx]?.data, fi = data?.faces[faceIdx];
    if (!data || !fi) return notHole;
    let lo = Infinity, hi = -Infinity;
    for (let i = fi.triStart * 3; i < (fi.triStart + fi.triCount) * 3; i++) {
      const v = data.index[i] * 3;
      const s = (data.positions[v] - g.p[0]) * g.d[0] + (data.positions[v + 1] - g.p[1]) * g.d[1] + (data.positions[v + 2] - g.p[2]) * g.d[2];
      if (s < lo) lo = s;
      if (s > hi) hi = s;
    }
    // The size follows the hole (or a bearing's bore), when the panel says so and one fits.
    // The threaded bore of a toolbox nut, insert or standoff takes the screw of that thread.
    const own = fastenerOfId(this.doc?.parts[c.part]?.doc?.id), inside = own && ["Nuts", "Inserts", "Spacers"].includes(fastenerInfo(own.kind).group) && Math.abs(2 * g.r - own.d) < 1e-3;
    const size = (f.auto ? (inside ? sizeForThread(f.kind, own.d) : null) ?? sizeForHole(f.kind, 2 * g.r, f.size) : null) ?? f.size;
    const tc = (point[0] - g.p[0]) * g.d[0] + (point[1] - g.p[1]) * g.d[1] + (point[2] - g.p[2]) * g.d[2];
    const ends = Math.abs(tc - hi) <= Math.abs(tc - lo) ? [hi, lo] : [lo, hi];
    // Potentiometers, switches and jacks: the shaft comes out of the side pointed at, the body goes behind the panel.
    if (FROM_INSIDE.includes(f.kind)) ends.reverse();
    const tol = Math.max(1e-3, this.size() * 1e-5);
    for (const end of ends) {
      const out: V3 = end === hi ? g.d : [-g.d[0], -g.d[1], -g.d[2]];
      const at: V3 = [g.p[0] + g.d[0] * end, g.p[1] + g.d[1] * end, g.p[2] + g.d[2] * end];
      // The flat face of the same component at that end, facing out; or a little further out, past a
      // countersink or chamfer (up to the hole's diameter), the nearest one.
      let seat: string | null = null, ahead = Infinity;
      for (const [name, pg] of this.geo.get(c.part) ?? []) {
        if (pg.k !== "plane" || refKind(name) !== "face") continue;
        const w = placeGeo(pg, c.tf) as Geo & { k: "plane" };
        if (w.n[0] * out[0] + w.n[1] * out[1] + w.n[2] * out[2] < 0.999) continue;
        const off = (w.p[0] - at[0]) * out[0] + (w.p[1] - at[1]) * out[1] + (w.p[2] - at[2]) * out[2];
        if (off < -tol || off > 2 * g.r + tol || off >= ahead) continue;
        seat = name;
        ahead = Math.max(0, off);
      }
      if (!seat) continue;
      for (let k = 0; k < 3; k++) at[k] += out[k] * ahead;
      // Z of the fastener along `out`, its origin on the axis at the seat.
      const u: V3 = Math.abs(out[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
      const xa = (() => { const k = u[0] * out[0] + u[1] * out[1] + u[2] * out[2]; const v: V3 = [u[0] - k * out[0], u[1] - k * out[1], u[2] - k * out[2]]; const l = Math.hypot(...v); return v.map(q => q / l) as V3; })();
      const ya: V3 = [out[1] * xa[2] - out[2] * xa[1], out[2] * xa[0] - out[0] * xa[2], out[0] * xa[1] - out[1] * xa[0]];
      const tf: Tf = [xa[0], ya[0], out[0], at[0], xa[1], ya[1], out[1], at[1], xa[2], ya[2], out[2], at[2]];
      return { tf, axis: { comp: id, face }, seat: { comp: id, face: seat }, size, dia: 2 * g.r };
    }
    return { err: t("No flat face around the end of that hole to seat the fastener on.") };
  }

  // ---------- library preview: the part on the hole under the pointer, and cards dragged onto the view ----------

  private bindToolbox() {
    const cv = this.host.viewer.renderer.domElement;
    let raf = 0, at: { x: number; y: number } | null = null;
    cv.addEventListener("pointermove", e => {
      if (!this.fastening || e.buttons) { if (this.ghostKey) this.hideGhost(); return; }
      at = { x: e.clientX, y: e.clientY };
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (at && this.fastening) this.previewAt(at.x, at.y); });
    });
    cv.addEventListener("pointerleave", () => { at = null; this.hideGhost(); });
  }

  /** Shows the panel's part on the hole under (x, y), sized as it would be placed; false when there is no hole there. */
  previewAt(x: number, y: number): boolean {
    const f = this.fastening;
    const on = this.socketAt(x, y);
    if (f && on) {
      if ("err" in on) { this.hideGhost(); this.fastenStatus(on.err); return false; }
      this.showGhost(on.tf, fastenerShape(f.kind, f.size, f.length), `${f.kind}|${f.size}|${f.length}`);
      this.fastenStatus(t("{tube} in the socket {model}: click to place it.", { tube: fastenerName(f.kind, f.size, f.length), model: on.name }));
      return true;
    }
    const sock = this.withSocket();
    const hit = f && this.holeNear(x, y);
    if (f && sock && hit) {
      const at = this.asSocket(sock, () => this.holeSpot(hit.idx, hit.face, hit.point));
      if (!("err" in at)) {
        this.showGhost(at.tf, withTube(fastenerShape(sock.kind, sock.model, 0), fastenerShape(f.kind, f.size, f.length), tubeInSocket(sock.kind, sock.model, f.kind, f.size)), `${sock.kind}|${sock.model}|${f.kind}|${f.size}`);
        const need = fastenerInfo(sock.kind).table[sock.model].D, d = +at.dia.toFixed(2), tube = fastenerName(f.kind, f.size, f.length);
        this.fastenStatus(need && need > at.dia + 0.05 ? t("The socket {model} needs a Ø{a} mm hole, this one is Ø{b} mm.", { model: sock.model, a: need, b: d }) : t("{tube} with the socket {model} on a Ø{d} hole: click to place them.", { tube, model: sock.model, d }));
        return true;
      }
    }
    const spot = hit ? this.holeSpot(hit.idx, hit.face, hit.point) : null;
    if (!f || !spot || "err" in spot) { this.hideGhost(); this.fastenStatus(); return false; }
    const L = lengthFor(f.kind, spot.size, f.length);
    this.showGhost(spot.tf, fastenerShape(f.kind, spot.size, L), `${f.kind}|${spot.size}|${L}`);
    this.fastenStatus(t("{name} on a Ø{d} hole: click to place it.", { name: fastenerName(f.kind, spot.size, L), d: +spot.dia.toFixed(2) }));
    return true;
  }

  /** What a part needs around it (the hole to print, the panel, its screws), or "". */
  private fastenerUse(kind: FastenerKind, r: Row, size: string): string {
    const mm = (v: number) => +v.toFixed(2);
    if (isSocketKind(kind)) {
      const x = r.x!, fam = socketFamily(kind), screws = { d: r.D!, s: x.HoleDia, p: x.HolePitch ?? x.HoleDiag };
      if (fam === "ring") return t("Panel hole Ø{d} mm. Its ring holds it from below: no screws.", screws);
      if (fam === "plate") return t("Two Ø{s} mm holes {p} mm apart. Its contacts stand out {h} mm behind.", { ...screws, h: x.LugL });
      if (fam === "square") return t("Four Ø{s} mm holes, {p} mm apart across the corners. Its contacts stand out {h} mm behind.", { ...screws, h: x.LugL });
      if (fam === "shell") return t("Panel hole Ø{d} mm for the contacts, four Ø{s} mm holes, {p} mm apart across.", screws);
      if (fam === "round") return t("Two Ø{s} mm holes {p} mm apart. It stands on the panel.", screws);
      if (fam === "disc") return t("Panel hole Ø{d} mm, two Ø{s} mm holes {p} mm apart.", screws);
      if (fam === "insert") return t("Panel hole Ø{d} mm. Click it from the outside: it goes in from below, a clamp ring holds it.", screws);
      if (fam === "clamp") return `${t("Panel hole Ø{d} mm, two M3 screws {a} to {b} mm apart through its clamp.", { ...screws, a: x.PitchMin, b: x.PitchMax })} ${t("Click the hole from the outside: it goes in from below.")}`;
      if (fam === "block" || fam === "board") return x.HoleDia ? t("Solders into a circuit board, two Ø{s} mm holes {x} x {y} mm apart.", { ...screws, x: x.HoleX, y: x.HoleY }) : t("Solders into a circuit board.");
      if (fam === "oval") return `${x.HoleX ? t("Opening {w} x {l} mm, two Ø{s} mm holes {p} mm apart along it and {q} mm across.", { ...screws, w: x.FaceW, l: x.FaceDia, q: 2 * x.HoleX }) : t("Opening {w} x {l} mm, two Ø{s} mm holes {p} mm apart.", { ...screws, w: x.FaceW, l: x.FaceDia })} ${t("Click the hole from the outside: it goes in from below.")}`;
      if (fam === "gu50") return t("Panel hole Ø{d} mm. Goes in from below, screws in the three slots of its edge.", screws);
      return x.HoleL > x.HoleDia ? t("Panel hole Ø{d} mm, two {s} x {l} mm slots {p} mm apart.", { ...screws, l: x.HoleL }) + (fam === "below" ? ` ${t("Click the hole from the outside: it goes in from below.")}` : "")
        : t("Panel hole Ø{d} mm, two Ø{s} mm holes {p} mm apart.", screws) + (fam === "below" || fam === "saddle" ? ` ${t("Click the hole from the outside: it goes in from below.")}` : "");
    }
    if (isTransformerKind(kind)) return t(...transformerNeeds(r as PRow));
    if (isChassisKind(kind)) return chassisNeeds(kind, r as PRow, size).map(([key, p]) => t(key, p)).join(" ");
    if (isIndicatorKind(kind)) return indicatorNeeds(kind, r as PRow).map(([key, p]) => t(key, p)).join(" ");
    if (isConnectorKind(kind)) return connectorNeeds(kind, r as PRow).map(([key, p]) => t(key, p)).join(" ");
    switch (kind) {
      case "insert": return t("Print the hole Ø{d} mm and {h} mm deep, with at least {w} mm of wall around it.", { d: r.D!, h: +(r.B! + 1).toFixed(1), w: r.wall! });
      case "gland": return t("For cables Ø{a} to Ø{b} mm.", { a: r.cl!, b: r.d1! });
      case "ms35489": return t("For a Ø{d} mm hole in a panel about {g} mm thick.", { d: mm(r.D!), g: mm(r.B!) });
      case "foot": case "footw": return t("Takes a {s} screw.", { s: utsName(r.d) });
      case "handle": return t("Two {s} screws, {w} mm apart.", { s: utsName(r.d), w: mm(r.w!) });
      case "bracket": return t("{s} thread in the foot, Ø{d} mm hole in the upright.", { s: utsName(r.d), d: mm(r.d1!) });
      case "bumper": case "bumperd": return t("Sticks on: no hole needed.");
      case "inlet": return t("Cut-out {w} x {h} mm, two Ø{d} mm holes {p} mm apart.", { w: 28, h: 20, d: r.x!.HoleDia, p: r.x!.HolePitch });
      case "xlr": return t("Panel hole Ø{d} mm, two Ø{s} mm holes {x} x {y} mm apart.", { d: r.D!, s: r.x!.HoleDia, x: r.x!.HoleX, y: r.x!.HoleY });
      case "fuse": case "phono": return t("Panel hole Ø{d} mm.", { d: r.D! });
      case "jack63": case "pot": case "toggle": case "toggle2": return t("Panel hole Ø{d} mm. Click the hole from the outside: the body goes behind the panel.", { d: r.D! });
      default: return fastenerInfo(kind).group === "Tubes" ? kind === "tubew8" || kind === "tubew5" || kind === "tubenu" ? t("Soldered in by its leads: no socket.") : t("Largest size of the tube.") : "";
    }
  }

  /** The status line of the Toolbox panel: `text`, else what to do next. */
  private fastenStatus(text?: string) {
    const f = this.fastening, el = document.querySelector<HTMLElement>("#asm-pm [data-fstatus]");
    if (!f || !el) return;
    const sock = this.withSocket(), need = sock && fastenerInfo(sock.kind).table[sock.model].D;
    el.textContent = text ?? (f.placed ? t("{n} part placed. Click more holes, or ✓ to finish.|{n} parts placed. Click more holes, or ✓ to finish.", { n: f.placed })
      : sock ? need ? t("Click a Ø{d} mm hole: the socket {model} goes in with the tube.", { d: need, model: sock.model }) : t("Insert it without a hole: the socket {model} goes in with it.", { model: sock.model })
      : fastenerInfo(f.kind).fit || ["Tubes", "Indicators"].includes(fastenerInfo(f.kind).group) || ["foot", "footw", "handle", "bracket", ...ON_SCREW_HOLE, ...CHASSIS_ON_HOLE].includes(f.kind) || isTransformerKind(f.kind) ? t("Click the cylindrical face of a hole near the end the part goes in, or drag a card onto it.") : t("Insert it without a hole, then mate it."));
    // The panel's foot is often scrolled out of sight: the status bar says the same.
    this.host.picking?.(true);
  }

  private showGhost(tf: Tf, sh: ToolShape, key: string) {
    const g = this.toolGhost;
    if (key !== this.ghostKey) {
      this.clearGhost();
      const mat = new THREE.MeshStandardMaterial({ color: 0xf2b134, transparent: true, opacity: 0.6, roughness: 0.5, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false });
      // The part inside the hole shows faintly through the model.
      const xray = new THREE.MeshBasicMaterial({ color: 0xf2b134, transparent: true, opacity: 0.22, depthTest: false, depthWrite: false });
      for (const s of sh.solids) {
        if ("neg" in s && s.neg) continue;
        let geo: THREE.BufferGeometry;
        if (s.t === "rev") {
          geo = new THREE.LatheGeometry(s.pts.map(([r, z]) => new THREE.Vector2(r, z)).concat([new THREE.Vector2(s.pts[0][0], s.pts[0][1])]), 48);
          geo.rotateX(Math.PI / 2);
        } else if (s.t === "hex") {
          const R = s.s / Math.sqrt(3), shp = new THREE.Shape();
          for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + (i * Math.PI) / 3; if (i) shp.lineTo(R * Math.cos(a), R * Math.sin(a)); else shp.moveTo(R * Math.cos(a), R * Math.sin(a)); }
          if (s.ri) { const h = new THREE.Path(); h.absarc(0, 0, s.ri, 0, 2 * Math.PI, true); shp.holes.push(h); }
          geo = new THREE.ExtrudeGeometry(shp, { depth: s.z1 - s.z0, bevelEnabled: false, curveSegments: 32 });
          geo.translate(0, 0, s.z0);
        } else if (s.t === "plate") {
          geo = new THREE.ExtrudeGeometry(new THREE.Shape(s.pts.map(([x, z]) => new THREE.Vector2(x, z))), { depth: s.y, bevelEnabled: false });
          geo.rotateX(Math.PI / 2);
          geo.translate(0, s.y / 2, 0);
        } else { geo = new THREE.BoxGeometry(s.x, s.y, s.z1 - s.z0); geo.translate(0, 0, (s.z0 + s.z1) / 2); }
        geo.computeVertexNormals();
        const m = new THREE.Mesh(geo, mat), x = new THREE.Mesh(geo, xray);
        m.renderOrder = 5;
        x.renderOrder = 6;
        g.add(m, x);
      }
      this.ghostKey = key;
    }
    g.matrixAutoUpdate = false;
    g.matrix.set(tf[0], tf[1], tf[2], tf[3], tf[4], tf[5], tf[6], tf[7], tf[8], tf[9], tf[10], tf[11], 0, 0, 0, 1);
    g.matrixWorldNeedsUpdate = true;
    g.visible = true;
    this.host.viewer.invalidate();
  }

  private clearGhost() {
    const mats = new Set<THREE.Material>();
    const geos = new Set<THREE.BufferGeometry>();
    for (const o of [...this.toolGhost.children]) { this.toolGhost.remove(o); const m = o as THREE.Mesh; geos.add(m.geometry); mats.add(m.material as THREE.Material); }
    for (const g of geos) g.dispose();
    for (const m of mats) m.dispose();
    this.ghostKey = "";
  }

  private hideGhost() {
    if (!this.toolGhost.visible && !this.ghostKey) return;
    this.toolGhost.visible = false;
    this.host.viewer.invalidate();
  }

  /** A library card dragged over the view: picks its standard and previews it on the hole under the pointer. */
  toolboxDragOver(x: number, y: number) {
    if (!this.doc) return;
    if (!this.fastening) this.startFasteners();
    if (this.dragKind && this.fastening!.kind !== this.dragKind) this.setFastener({ kind: this.dragKind });
    this.previewAt(x, y);
  }

  toolboxDragLeave() { this.hideGhost(); }

  /** A library card dropped on the view: on a hole it is sized and mated there; elsewhere it is inserted where it was dropped. */
  toolboxDrop(x: number, y: number) {
    if (!this.doc) return;
    this.toolboxDragOver(x, y);
    this.dragKind = null;
    this.hideGhost();
    const near = this.holeNear(x, y);
    if (near) { this.fastenHole(near.idx, near.face, near.point); return; }
    const hit = this.host.partAt(x, y);
    this.insertFastener(hit ? translation(hit.point) : undefined);
  }

  /**
   * The Toolbox panel (FR-ASM-028), a design library: search, category tiles, a card per standard (with its
   * side view; drag one onto a hole), then the picked standard's side view with dimensions, size chips,
   * length, designation and mass.
   */
  /** The panel's group on the tube's socket: which one takes its pins, the hole that needs, and whether it goes in with the tube. */
  private socketGroup(): string {
    const f = this.fastening!, plug = plugOf(f.kind, f.size);
    if (!plug || f.kind === "minitron") return "";
    const head = `<fieldset class="pm-group tb-sock"><legend>${esc(t("Socket"))}</legend>`, s = this.tubeSocket();
    if (!s) return `${head}<p class="pm-help" data-v="sockno">${esc(t("The Toolbox has no socket for this base."))}</p></fieldset>`;
    const row = fastenerInfo(s.kind).table[s.model];
    const groups = socketsFor(f.kind, f.size).map(k => `<optgroup label="${esc(t(fastenerInfo(k).label))}">${fastenerSizes(k).map(m => `<option value="${esc(m)}"${m === s.model ? " selected" : ""} translate="no">${esc(m)}</option>`).join("")}</optgroup>`).join("");
    return `${head}<label class="pm-field"><span>${esc(t("Fits its {n} pins", { n: plug.pins.length }))}</span><select data-a="model">${groups}</select></label>`
      + `<p class="pm-help" data-v="sockuse">${esc(this.fastenerUse(s.kind, row, s.model))}</p>`
      + (row.est ? `<p class="pm-help" data-v="sockest">${esc(t("No drawing of this model found, sizes of a like one: measure yours."))}</p>` : row.half ? `<p class="pm-help" data-v="sockest">${esc(t("Cut-out and screws from the maker, the rest of the body is drawn."))}</p>` : "")
      + `<label class="pm-field pm-check"><input type="checkbox" data-a="socket"${f.socket ? " checked" : ""} /> ${esc(t("Insert it with the tube"))}</label>`
      + `<button class="btn small" data-a="opensocket">${esc(t("Show this socket"))}</button></fieldset>`;
  }

  /** Insert without a hole: the tube on its socket when the panel says so. */
  private insertAlone() {
    const s = this.withSocket(), f = this.fastening!;
    if (!s) { this.insertFastener(); return; }
    this.asSocket(s, () => this.insertFastener());
    const mark = this.undoStack.length, on = this.selected!;
    this.insertOn(on, compose(this.comp(on)!.tf, tubeInSocket(s.kind, s.model, f.kind, f.size)));
    this.undoStack.length = Math.min(this.undoStack.length, mark);
  }

  private renderFastenerPanel() {
    const pm = $("#asm-pm"), f = this.fastening!;
    const cardsAt = pm.querySelector(".tb-cards")?.scrollTop ?? 0;
    pm.hidden = false;
    pm.dataset.id = "fastener";
    const info = fastenerInfo(f.kind);
    const opt = (v: string, label: string, on: boolean) => `<option value="${esc(v)}"${on ? " selected" : ""}>${esc(label)}</option>`;
    const tile = (attr: string, id: string, label: string, n: number, on: boolean) =>
      `<button class="tb-cat${on ? " on" : ""}" data-${attr}="${id}" title="${esc(label)}" role="tab" aria-selected="${on}"><span>${esc(label)}</span><span class="tb-n">${n}</span></button>`;
    const cats = f.by === "std"
      ? STANDARD_FAMILIES.map(st => tile("std", st, st === "Maker" ? t("Makers' own") : st, FASTENERS.filter(x => familyOf(x) === st).length, !f.q && f.std === st)).join("")
      : TOOLBOX_GROUPS.map(gr => tile("cat", gr, t(gr), FASTENERS.filter(x => x.group === gr).length, !f.q && f.cat === gr)).join("");
    const by = (v: "type" | "std", label: string) => `<button data-by="${v}" class="${f.by === v ? "on" : ""}" aria-pressed="${f.by === v}">${esc(label)}</button>`;
    const L = info.screw ? f.length : 0, shape = fastenerShape(f.kind, f.size, L);
    const brass = info.group === "Inserts", mat = info.mat ? findMaterial(info.mat) : undefined, grams = shapeVolume(shape) * (mat?.density ?? 7.85) * 1e-3, gText = grams < 10 ? +grams.toFixed(2) : +grams.toFixed(1);
    const row = info.table[f.size], use = this.fastenerUse(f.kind, row, f.size);
    pm.innerHTML = `<div class="pm-head pm-top"><h3>${esc(t("Toolbox"))}</h3><span class="pm-okc"><button class="pm-ok" data-a="ok" title="${esc(t("OK (Enter)"))}" aria-label="${esc(t("OK (Enter)"))}">✓</button></span></div>`
      + `<input type="search" class="tb-q" data-f="q" value="${esc(f.q)}" placeholder="${esc(t("Search: M6 nut, 4762, Torx…"))}" aria-label="${esc(t("Search the library"))}" />`
      + `<div class="tb-by" role="group" aria-labelledby="tb-by-l"><span id="tb-by-l">${esc(t("Filter by"))}</span>${by("type", t("Type"))}${by("std", t("Standard"))}</div>`
      + `<div class="tb-cats"${f.q ? " hidden" : ""} role="tablist" aria-label="${esc(f.by === "std" ? t("Standards") : t("Categories"))}">${cats}</div>`
      + `<div class="tb-cards" data-cards>${this.fastenerCards()}</div>`
      + `<fieldset class="pm-group tb-pick"><legend>${esc(t(info.label))}</legend>`
      + `<div class="tb-view">${shapeSvg(shape, { w: 248, h: 150, dims: true, cls: "tb-svg", label: esc(fastenerName(f.kind, f.size, f.length)) })}</div>`
      + `<div class="tb-sizes" role="group" aria-label="${esc(t("Size"))}" translate="no">${fastenerSizes(f.kind).map(x => `<button class="tb-size${x === f.size ? " on" : ""}" data-size="${esc(x)}" aria-pressed="${x === f.size}">${esc(x)}</button>`).join("")}</div>`
      + (info.screw ? `<label class="pm-field"><span>${esc(t("Length"))}</span><select data-f="length" translate="no">${fastenerLengths(f.kind, f.size).map(x => opt(String(x), lengthLabel(f.kind, x), x === f.length)).join("")}</select></label>` : "")
      + (info.fit ? `<label class="pm-field pm-check"><input type="checkbox" data-a="auto"${f.auto ? " checked" : ""} /> ${esc(t("Size from the hole"))}</label>` : "")
      + `<p class="tb-desig"><span>${esc(t("Designation"))}</span> <b translate="no">${esc(fastenerName(f.kind, f.size, f.length))}</b></p>`
      + (info.group === "Fans" ? this.fanSpecs(f.size) : info.mixed ? "" : `<p class="pm-help muted">${esc(mat ? t("{m}, about {g} g", { m: t(mat.name), g: gText }) : t("Steel, about {g} g", { g: gText }))}</p>`)
      + (use ? `<p class="pm-help" data-v="${brass ? "inserthole" : "tbuse"}">${esc(use)}</p>` : "")
      + (row.also ? `<p class="pm-help muted" data-v="tbalso">${esc(t("Also:"))} <span translate="no">${esc(row.also)}</span></p>` : "")
      + (row.half ? `<p class="pm-help" data-v="tbhalf">${esc(t("Cut-out and screws from the maker, the rest of the body is drawn."))}</p>` : "")
      + (row.loose ? `<p class="pm-help" data-v="tbloose">${esc(t("The drawing does not place the pins or leads: measure yours."))}</p>` : "")
      + (row.est ? `<p class="pm-help" data-v="tbest">${esc(info.group === "Tubes" ? t("Usual size for this base, not from this tube's drawing: measure yours.") : t("No drawing of this model found, sizes of a like one: measure yours."))}</p>` : row.src ? `<p class="pm-help muted" data-v="tbsrc">${esc(t("Sizes from:"))} <span translate="no">${esc(row.src.replace("K&L", "Katsnelson & Larionov 1974,").replace("Handbook 1985", info.group === "Indicators" ? t("Soviet handbook of indicator tubes, 1985") : "Handbook 1985"))}</span></p>` : "") + `</fieldset>` + this.socketGroup()
      + `<p class="pm-help" role="status" data-fstatus></p>`
      + `<button class="btn small" data-a="insert">${esc(t("Insert without a hole"))}</button>`;
    this.fastenStatus();
    pm.querySelector("[data-a=ok]")!.addEventListener("click", () => this.closeTools());
    pm.querySelector("[data-a=insert]")!.addEventListener("click", () => this.insertAlone());
    pm.querySelector<HTMLSelectElement>("[data-a=model]")?.addEventListener("change", e => { f.model = (e.target as HTMLSelectElement).value; this.renderPanel(); });
    pm.querySelector<HTMLInputElement>("[data-a=socket]")?.addEventListener("change", e => {
      f.socket = (e.target as HTMLInputElement).checked;
      try { localStorage.setItem("mc:toolboxSocket", f.socket ? "on" : "off"); } catch { /* private window: kept until the panel closes */ }
      this.renderPanel();
    });
    pm.querySelector("[data-a=opensocket]")?.addEventListener("click", () => { const s = this.tubeSocket(); if (s) { f.q = ""; this.setFastener({ kind: s.kind, size: s.model }); } });
    pm.querySelector<HTMLInputElement>("[data-a=auto]")?.addEventListener("change", e => {
      f.auto = (e.target as HTMLInputElement).checked;
      setPrefs({ toolboxAuto: f.auto });
    });
    pm.querySelectorAll<HTMLSelectElement>("select[data-f]").forEach(sel => sel.addEventListener("change", () => this.setFastener({ [sel.dataset.f!]: sel.dataset.f === "length" ? Number(sel.value) : sel.value })));
    pm.querySelectorAll<HTMLButtonElement>("[data-size]").forEach(b => b.addEventListener("click", () => this.setFastener({ size: b.dataset.size })));
    // Leaving a search, a tile or the other way to sort shows a group; its first part is picked unless the picked one is in it.
    const showGroup = () => {
      f.q = "";
      const list = FASTENERS.filter(x => (f.by === "std" ? familyOf(x) === f.std : x.group === f.cat));
      if (list.some(x => x.kind === f.kind)) this.renderPanel(); else this.setFastener({ kind: list[0].kind });
    };
    const again = (sel: string) => pm.querySelector<HTMLElement>(sel)?.focus();
    pm.querySelectorAll<HTMLButtonElement>("[data-cat]").forEach(b => b.addEventListener("click", () => { f.cat = b.dataset.cat as ToolboxGroup; showGroup(); again(".tb-cat.on"); }));
    pm.querySelectorAll<HTMLButtonElement>("[data-std]").forEach(b => b.addEventListener("click", () => { f.std = b.dataset.std as StandardFamily; showGroup(); again(".tb-cat.on"); }));
    pm.querySelectorAll<HTMLButtonElement>("[data-by]").forEach(b => b.addEventListener("click", () => {
      f.by = b.dataset.by as "type" | "std";
      localStorage.setItem("mc:toolboxBy", f.by);
      f.cat = info.group;
      f.std = familyOf(info);
      showGroup();
      again("[data-by].on");
    }));
    const q = pm.querySelector<HTMLInputElement>("[data-f=q]")!;
    q.addEventListener("input", () => {
      f.q = q.value;
      pm.querySelectorAll(".tb-cat").forEach(b => { const d = (b as HTMLElement).dataset, on = !f.q && (d.std ? d.std === f.std : d.cat === f.cat); b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on)); });
      pm.querySelector<HTMLElement>(".tb-cats")!.hidden = !!f.q;
      pm.querySelector("[data-cards]")!.innerHTML = this.fastenerCards();
      this.bindCards();
    });
    this.bindCards();
    // The cards stay where they were scrolled to, with the picked one in sight.
    const box = pm.querySelector<HTMLElement>(".tb-cards")!, on = box.querySelector<HTMLElement>(".tb-card.on");
    box.scrollTop = cardsAt;
    if (on) {
      const a = box.getBoundingClientRect(), b = on.getBoundingClientRect();
      if (b.top < a.top) box.scrollTop -= a.top - b.top + 4; else if (b.bottom > a.bottom) box.scrollTop += b.bottom - a.bottom + 4;
    }
  }

  /** A fan's published ratings under its picture, and where a flow study uses them. */
  private fanSpecs(id: string): string {
    const fan = fanById(id);
    if (!fan) return "";
    const r = fanRatings(fan), dash = "—";
    const row = (k: string, v: string) => `<dt>${esc(t(k))}</dt><dd translate="no">${esc(v)}</dd>`;
    return `<dl class="tb-specs" data-fan="${esc(id)}">`
      + row("Airflow", `${r.flow} m³/h`) + row("Static pressure", `${r.pressure} Pa`) + row("Speed", r.rpm ? `${r.rpm} rpm` : dash)
      + row("Noise", r.noise !== null ? `${r.noise} dB(A)` : dash) + row("Power", `${r.power} W, ${r.volt} V`) + `</dl>`
      + `<p class="pm-help muted">${esc((fan.kind === "blower" ? t("Source: {s}. In a flow study, pick this blower on a fan opening at its outlet: its P-Q curve drives the flow.", { s: t(fan.source) }) : t("Source: {s}. In a flow study, pick this fan on a fan opening: its P-Q curve drives the flow.", { s: t(fan.source) })))}</p>`;
  }

  /** The cards of the panel's category, or of the search matches. */
  private fastenerCards(): string {
    const f = this.fastening!;
    const list = f.q.trim() ? searchFasteners(f.q, t) : FASTENERS.filter(x => (f.by === "std" ? familyOf(x) === f.std : x.group === f.cat));
    if (!list.length) return `<p class="pm-help muted">${esc(t("Nothing in the library matches that."))}</p>`;
    return list.map(x => {
      const sz = fastenerSizes(x.kind), size = (f.q.trim() && sizeInSearch(x.kind, f.q)) || (sz.includes(f.size) ? f.size : sz[Math.floor(sz.length / 2)]);
      // Two short lines: a transformer's card leaves out the word its category says, so what tells the cards apart shows.
      const label = t(x.label.replace(/ transformer(?=,|$)/, "")).replace(/\s*\([^)]*\)\s*$/, "");
      return `<button class="tb-card${x.kind === f.kind ? " on" : ""}" data-kind="${x.kind}" draggable="true" aria-pressed="${x.kind === f.kind}" title="${esc(t(x.label))}">`
        + `${shapeSvg(fastenerShape(x.kind, size, defaultLength(x.kind, size)), { w: 44, h: 34, cls: "tb-pic" })}`
        + (x.label.startsWith(x.name) || x.group === "Tubes" || x.group === "Indicators" || x.group === "Tube sockets" || x.group === "Connectors" || x.group === "Transformers" || isChassisKind(x.kind) ? "" : `<span class="tb-cn" translate="no">${esc(x.name.replace(/^(ISO|DIN) /, ""))}</span>`) + `<span class="tb-cl">${esc(label)}</span></button>`;
    }).join("");
  }

  private bindCards() {
    $("#asm-pm").querySelectorAll<HTMLButtonElement>("[data-kind]").forEach(b => {
      const kind = b.dataset.kind as FastenerKind;
      b.addEventListener("click", () => { const f = this.fastening, size = f?.q.trim() ? sizeInSearch(kind, f.q) : null; if (f && (kind !== f.kind || (size && size !== f.size))) this.setFastener({ kind, ...(size ? { size } : {}) }); });
      b.addEventListener("dragstart", e => {
        this.dragKind = kind;
        e.dataTransfer?.setData(TOOLBOX_MIME, kind);
        if (e.dataTransfer) e.dataTransfer.effectAllowed = "copy";
      });
      b.addEventListener("dragend", () => { this.dragKind = null; this.hideGhost(); });
    });
  }

  /** Changes the panel's fastener; a size or standard without the length picks the nearest preferred one. */
  setFastener(v: { kind?: string; size?: string; length?: number }) {
    const f = this.fastening;
    if (!f) return;
    if (v.kind) {
      f.kind = v.kind as FastenerKind;
      if (!f.q) { f.cat = fastenerInfo(f.kind).group; f.std = familyOf(fastenerInfo(f.kind)); }
      if (!fastenerSizes(f.kind).includes(f.size)) f.size = fastenerInfo(f.kind).first ?? (fastenerSizes(f.kind).includes("M6") ? (f.kind === "insert" ? "M3" : "M6") : fastenerInfo(f.kind).group === "Fans" ? fastenerSizes(f.kind).at(-1)! : fastenerSizes(f.kind).find(x => x === "ST4.2" || x === "#10-32" || x === "#10-24") ?? fastenerSizes(f.kind)[0]);
      if (fastenerInfo(f.kind).usual) f.length = fastenerInfo(f.kind).usual!;
    }
    if (v.size) f.size = v.size;
    if (v.length) f.length = v.length;
    const ls = fastenerLengths(f.kind, f.size);
    if (!ls.includes(f.length)) f.length = ls.length ? ls.reduce((b, l) => (Math.abs(l - f.length) < Math.abs(b - f.length) ? l : b), ls[0]) : defaultLength(f.kind, f.size);
    this.renderPanel();
  }

  /** Mate references of a component's part: edit the first one (or a new "Default"). */
  startMateRef(compId: string) {
    const c = this.comp(compId), pd = c && this.doc?.parts[c.part]?.doc;
    if (!c || !pd) return;
    this.closeTools();
    const r = pd.mateRefs?.[0];
    this.refing = { comp: compId, name: r?.name ?? "Default", faces: r ? [...r.faces] : [] };
    this.renderAll();
    this.drawPicks();
  }

  private pickRefFace(x: number, y: number) {
    const r = this.refing, hit = this.host.partAt(x, y);
    if (!r || !hit) return;
    const id = this.shownIds[hit.idx], face = this.faceNames[hit.idx]?.[hit.face];
    if (id !== r.comp) { toast(t("Pick faces of the component the reference belongs to."), true); return; }
    const c = this.comp(id);
    if (!c || !face || !this.geo.get(c.part)?.get(face)) { toast(t("Pick a flat or cylindrical face."), true); return; }
    const i = r.faces.indexOf(face);
    if (i >= 0) r.faces.splice(i, 1);
    else if (r.faces.length < 3) r.faces.push(face);
    else r.faces[2] = face;
    this.drawPicks();
    this.renderPanel();
  }

  /** Saves the reference into the component's part (replacing one of the same name). */
  okMateRef() {
    const r = this.refing, c = r && this.comp(r.comp);
    if (!r || !c) return;
    const name = r.name.trim() || "Default";
    this.change(d => {
      const pd = d.parts[c.part]?.doc;
      if (!pd) return;
      const rest = (pd.mateRefs ?? []).filter(x => x.name !== name);
      pd.mateRefs = r.faces.length ? [...rest, { name, faces: [...r.faces] }] : rest;
      if (!pd.mateRefs.length) delete pd.mateRefs;
    });
    this.refing = null;
    this.clearPicks();
    this.renderAll();
  }

  private renderRefPanel() {
    const pm = $("#asm-pm"), r = this.refing!, c = this.comp(r.comp);
    pm.hidden = false;
    pm.dataset.id = "mateRef";
    const kinds = ["Primary", "Secondary", "Tertiary"];
    const others = (c && this.doc?.parts[c.part]?.doc.mateRefs?.filter(x => x.name !== r.name).map(x => x.name)) ?? [];
    pm.innerHTML = `<div class="pm-head pm-top"><h3>${esc(t("Mate reference"))}</h3><span class="pm-okc"><button class="pm-ok" data-a="ok" title="${esc(t("OK (Enter)"))}" aria-label="${esc(t("OK (Enter)"))}">✓</button><button class="pm-cancel" data-a="cancel" title="${esc(t("Cancel (Esc)"))}" aria-label="${esc(t("Cancel (Esc)"))}">✕</button></span></div>`
      + `<fieldset class="pm-group"><legend>${esc(t("Reference"))}</legend><label class="pm-field"><span>${esc(t("Name"))}</span><input type="text" data-rn value="${esc(r.name)}" spellcheck="false" translate="no" /></label>`
      + kinds.map((k, i) => `<div class="pm-field"><span>${esc(t(k))}</span><button class="pm-box${i === r.faces.length ? " focus" : ""}" data-rf="${i}" translate="no">${esc(r.faces[i] ? this.refText({ comp: r.comp, face: r.faces[i] }) : "")}</button></div>`).join("")
      + `<p class="pm-help muted">${esc(t("Click up to three faces of this component. Inserting a part with a reference of the same name mates it to this one: flat faces coincident, cylinders concentric."))}</p>`
      + (others.length ? `<p class="pm-help muted" translate="no">${esc(t("Other references: {names}", { names: others.join(", ") }))}</p>` : "")
      + `</fieldset>`;
    pm.querySelector("[data-a=ok]")!.addEventListener("click", () => this.okMateRef());
    pm.querySelector("[data-a=cancel]")!.addEventListener("click", () => this.closeTools());
    const ni = pm.querySelector<HTMLInputElement>("[data-rn]")!;
    ni.addEventListener("input", () => { r.name = ni.value; });
    ni.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); this.okMateRef(); } });
    pm.querySelectorAll<HTMLElement>("[data-rf]").forEach(b => {
      const i = Number(b.dataset.rf);
      wireClearBox(b, { key: `rf${i}`, name: b.closest(".pm-field")?.querySelector(":scope > span")?.textContent ?? "", filled: !!r.faces[i], pick: null, clear: () => { r.faces.splice(i, 1); this.drawPicks(); this.renderPanel(); } });
    });
  }

  /** Queues mates for a just inserted part whose mate references match another component's (selected first, else the latest). */
  private queueRefMates(id: string, pd: PartDoc) {
    if (!pd.mateRefs?.length || !this.doc) return;
    const sel = this.comp(this.selected);
    for (const r of pd.mateRefs) {
      const has = (c: Component) => c.id !== id && !c.suppressed && !!this.doc!.parts[c.part]?.doc.mateRefs?.some(x => x.name === r.name);
      const target = sel && has(sel) ? sel : [...this.doc.components].reverse().find(has);
      if (target) { this.autoMates.push({ comp: id, target: target.id, name: r.name }); return; }
    }
  }

  /** Adds the queued mates whose faces are known now; true when the document changed (it rebuilds). */
  private addAutoMates(): boolean {
    if (!this.doc) return false;
    const mates: Mate[] = [], left: typeof this.autoMates = [];
    const used = new Set<string>();
    const named = (type: MateType) => { const name = mateName(this.doc!.mates ?? [], type, used); used.add(name); return name; };
    const pair = (a: MateRef, b: MateRef, ga: Geo, gb: Geo, align: "anti" | "aligned" = "anti") => {
      const type: MateType = ga.k === "axis" && gb.k === "axis" ? "concentric" : "coincident";
      mates.push({ id: uid("m_"), name: named(type), type, a, b, ...(type === "coincident" && ga.k === "plane" && gb.k === "plane" ? { align } : {}) });
    };
    for (const q of this.autoMates) {
      const c = this.comp(q.comp), geo = c && this.geo.get(c.part);
      if (!c) continue;
      if (!geo) { left.push(q); continue; }
      if ("on" in q) {
        // A tube stands in its socket: locked where it was put, by its seat and the socket's own.
        const base = this.comp(q.on), flat = (m: Map<string, Geo>) => [...m].find(([, g]) => g.k === "plane" && Math.abs(g.n[2]) > 0.999 && Math.abs(g.p[2]) < 1e-6)?.[0];
        const bg = base && this.geo.get(base.part);
        if (base && !bg) { left.push(q); continue; }
        const a = bg && flat(bg), b = flat(geo);
        if (base && a && b) mates.push({ id: uid("m_"), name: named("lock"), type: "lock", a: { comp: base.id, face: a }, b: { comp: c.id, face: b }, rel: compose(invert(base.tf), c.tf) });
        continue;
      }
      if ("hole" in q) {
        // The part's axis (its smallest cylinder on Z) and its seat: the flat face on z = 0 facing -Z, or,
        // for parts that go in flush, the top face on z = 0 facing +Z (aligned with the hole's face).
        let axis: string | null = null, r = Infinity, seat: string | null = null, flush: string | null = null;
        for (const [name, g] of geo) {
          if (g.k === "axis" && Math.abs(g.d[2]) > 0.999 && Math.hypot(g.p[0], g.p[1]) < 1e-6 && g.r < r) { axis = name; r = g.r; }
          if (g.k === "plane" && Math.abs(g.p[2]) < 1e-6) { if (g.n[2] < -0.999) seat = name; else if (g.n[2] > 0.999) flush = name; }
        }
        const ga = this.worldGeo(q.hole.axis), gs = this.worldGeo(q.hole.seat), face = seat ?? flush;
        if (axis && ga) pair(q.hole.axis, { comp: c.id, face: axis }, ga, geo.get(axis)!);
        if (face && gs) pair(q.hole.seat, { comp: c.id, face }, gs, geo.get(face)!, seat ? "anti" : "aligned");
        continue;
      }
      const tc = this.comp(q.target), tgeo = tc && this.geo.get(tc.part);
      const ra = tc && this.doc.parts[tc.part]?.doc.mateRefs?.find(x => x.name === q.name), rb = this.doc.parts[c.part]?.doc.mateRefs?.find(x => x.name === q.name);
      if (!tc || !tgeo || !ra || !rb) continue;
      for (let i = 0; i < Math.min(ra.faces.length, rb.faces.length); i++) {
        const ga = tgeo.get(ra.faces[i]), gb = geo.get(rb.faces[i]);
        if (ga && gb) pair({ comp: tc.id, face: ra.faces[i] }, { comp: c.id, face: rb.faces[i] }, ga, gb);
      }
    }
    this.autoMates = left;
    if (!mates.length) return false;
    this.change(d => { d.mates = [...(d.mates ?? []), ...mates]; });
    // A Toolbox part dropped in a hole is held at once: offer it in the other holes after the build.
    this.fillFrom = [...new Set(mates.map(m => m.b.comp))];
    return true;
  }

  // ---------- matching holes (FR-ASM-031) ----------

  /** Holes of each part in part coordinates, from its first shown instance. */
  private holeInfo = new Map<string, HoleInfo[]>();
  /** Components a mate just went to: the end of the next build looks for other holes to offer them in. */
  private fillFrom: string[] | null = null;
  private fillOffer: FillOffer | null = null;
  /** Offers turned down this session (No): `<hole component>|<parts>`, never offered again. */
  private fillNo = new Set<string>();
  private fillGroup = new THREE.Group();
  private fillDown: { x: number; y: number; i: number } | null = null;
  private fillHover = false;
  private fillOn = new THREE.MeshBasicMaterial({ color: 0x2f9e44, transparent: true, opacity: 0.5, depthTest: false, depthWrite: false });
  private fillOff = new THREE.MeshBasicMaterial({ color: 0x8a8a8a, transparent: true, opacity: 0.14, depthTest: false, depthWrite: false });

  /** Looks for an offer from the components a mate just went to (the end of a build). */
  private offerFill() {
    const from = this.fillFrom;
    this.fillFrom = null;
    if (!from || !this.doc || !getPref("asmFillHoles")) return;
    if (this.mating?.a || this.patterning || this.exploding || this.refing || this.featuring || this.placing || this.routing || this.cabling || this.moving) return;
    for (const id of from) {
      const o = this.fillPlan(id);
      if (o) { this.fillOffer = o; this.drawFill(); this.renderFillBar(); return; }
    }
  }

  /**
   * What a part held in a hole would be copied as: the part with the parts stacked on it (washers, nuts on the
   * same hole or on it), the other holes that match (`matchingHoles`) and each copy's mates, the hole's faces
   * swapped for the other hole's. Null unless the part has an axis mate in a hole and a mate that fixes its depth.
   */
  private fillPlan(seed: string): FillOffer | null {
    const doc = this.doc!;
    const mates = (doc.mates ?? []).filter(m => !m.suppressed);
    const top = (id: string) => doc.components.find(c => c.id === id);
    const refs = (m: Mate) => [m.a, m.b, m.c, m.d].filter((r): r is MateRef => !!r);
    const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    for (const m0 of mates) {
      if (m0.type !== "concentric" && m0.type !== "hinge") continue;
      const own = m0.a.comp === seed ? m0.a : m0.b.comp === seed ? m0.b : null, other = own === m0.a ? m0.b : m0.a;
      if (!own) continue;
      const H = top(other.comp), holes = H && !doc.parts[H.part]?.asm ? this.holeInfo.get(H.part) : undefined;
      if (!H || !holes || H.id === seed) continue;
      const faces = other.face.startsWith("@e:") ? other.face.slice(3).split("|") : [other.face];
      const hole = holes.find(h => faces.includes(h.face));
      if (!hole) continue;
      const onHole = (m: Mate) => (m.type === "concentric" || m.type === "hinge") && refs(m).some(r => r.comp === H.id && (r.face === hole.face || (r.face.startsWith("@e:") && r.face.slice(3).split("|").includes(hole.face))));
      // The stack: the part, what is mated to it (a nut on the screw), and what sits in the same hole.
      const group = new Set([seed]);
      for (let grew = true; grew;) {
        grew = false;
        for (const m of mates) {
          const cs = refs(m).map(r => r.comp);
          if (cs.includes(H.id) ? !onHole(m) : !cs.some(c => group.has(c))) continue;
          for (const c of cs) if (c !== H.id && !group.has(c)) { group.add(c); grew = true; }
        }
      }
      const gm = mates.filter(m => refs(m).some(r => group.has(r.comp)));
      if (group.size > 8 || [...group].some(id => { const c = top(id); return !c || c.fixed || c.suppressed || !!doc.parts[c.part]?.asm; })) continue;
      if (gm.some(m => !COPY_MATES.has(m.type) || refs(m).some(r => !group.has(r.comp) && r.comp !== H.id))) continue;
      // Held: an axis mate in the hole (m0) and one that fixes the depth, on a flat face square to the hole.
      const hgeo = this.geo.get(H.part)!;
      let seat: string | undefined;
      for (const m of gm) {
        if (m.type !== "coincident" && m.type !== "distance" && m.type !== "hinge") continue;
        const r = m.type === "hinge" ? [m.c, m.d].find(x => x?.comp === H.id) : refs(m).find(x => x.comp === H.id);
        const g = r && hgeo.get(r.face);
        if (r && g?.k === "plane" && Math.abs(dot(g.n, hole.d)) > 0.999) { seat = r.face; break; }
      }
      if (!seat) continue;
      const parts = [...group].map(id => top(id)!.part);
      const key = `${H.id}|${[...new Set(parts)].sort().join(",")}`;
      if (this.fillNo.has(key)) return null;
      const used = usedFaces(mates.flatMap(m => refs(m).filter(r => r.comp === H.id).map(r => r.face)));
      const types = new Map((doc.parts[H.part]?.doc.features ?? []).map(f => [f.id, f.type] as [string, string]));
      const S = top(seed)!;
      const at = applyPoint(invert(H.tf), [S.tf[3], S.tf[7], S.tf[11]]);
      const found = matchingHoles({ holes, geo: hgeo, hole: hole.face, seat, at, used, types, size: this.size() }).slice(0, FILL_MAX);
      const tol = Math.max(1e-4, this.size() * 1e-6);
      const cands: FillCand[] = [];
      for (const f of found) {
        const map = new Map([[hole.face, f.face], ...(f.seat ? [[seat, f.seat] as [string, string]] : [])]);
        // A face of the hole's component the copy keeps: a flat face the move runs along.
        const keep = (r: MateRef): MateRef | null => {
          if (r.comp !== H.id) return r;
          const s = swapRef(r.face, map);
          if (s) return { comp: H.id, face: s };
          const g = hgeo.get(r.face);
          return g?.k === "plane" && Math.abs(dot(g.n, f.shift)) < tol ? r : null;
        };
        const copy: Mate[] = [];
        for (const m of gm) {
          const a = keep(m.a), b = keep(m.b), c = m.c ? keep(m.c) : undefined, d = m.d ? keep(m.d) : undefined;
          if (!a || !b || c === null || d === null) continue;
          copy.push({ ...(JSON.parse(JSON.stringify(m)) as Mate), a, b, ...(c ? { c } : {}), ...(d ? { d } : {}) });
        }
        cands.push({ face: f.face, shift: applyDir(H.tf, f.shift), mates: copy, on: true });
      }
      if (!cands.length) return null;
      const names = [...new Set([...group].map(id => { const c = top(id)!; return doc.parts[c.part]?.name || c.name.replace(/<\d+>$/, ""); }))].join(", ");
      return { key, host: H.id, group: [...group], names, cands };
    }
    return null;
  }

  /** The previews: the part (and its stack) in each matching hole, amber when it will be added, faint when left out. */
  private drawFill() {
    const v = this.host.viewer, g = this.fillGroup, o = this.fillOffer;
    if (!g.parent) v.scene.add(g);
    g.clear();
    if (o) o.cands.forEach((c, i) => {
      const t = new THREE.Matrix4().makeTranslation(c.shift[0], c.shift[1], c.shift[2]);
      this.shownIds.forEach((sid, j) => {
        const p = v.parts[j];
        if (!p || !o.group.includes(topOf(sid)) || !p.group.visible) return;
        p.mesh.updateMatrixWorld(true);
        const m = new THREE.Mesh(p.mesh.geometry, c.on ? this.fillOn : this.fillOff);
        m.matrixAutoUpdate = false;
        m.matrix.copy(p.mesh.matrixWorld).multiply(t);
        m.renderOrder = 2300;
        m.userData.fill = i;
        g.add(m);
      });
    });
    v.invalidate();
  }

  /** The preview under the pointer (its hole's index in the offer), or -1. */
  fillAt(x: number, y: number): number {
    if (!this.fillOffer || !this.fillGroup.children.length) return -1;
    const v = this.host.viewer, r = v.renderer.domElement.getBoundingClientRect();
    const rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), v.camera);
    this.fillGroup.updateMatrixWorld(true);
    const hit = rc.intersectObjects(this.fillGroup.children, false)[0];
    return hit ? (hit.object.userData.fill as number) : -1;
  }

  /** A click on a preview leaves that hole out, or puts it back. */
  private toggleFill(i: number) {
    const c = this.fillOffer?.cands[i];
    if (!c) return;
    c.on = !c.on;
    this.drawFill();
    this.renderFillBar();
  }

  /** The offer's bar: how many holes and what goes in them, Add / No / Stop offering. Never takes the focus. */
  private renderFillBar() {
    const o = this.fillOffer;
    let bar = document.getElementById("asm-fillbar");
    if (!o) { bar?.remove(); return; }
    const n = o.cands.length, k = o.cands.filter(c => c.on).length;
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "asm-fillbar";
      bar.className = "asm-fillbar";
      bar.setAttribute("role", "group");
      bar.setAttribute("aria-label", t("Matching holes"));
      bar.innerHTML = `<div class="fb-txt" aria-live="polite"><span class="fb-t"></span><span class="fb-h muted"></span></div>`
        + `<button type="button" class="btn small primary" data-fb="add"></button><button type="button" class="btn small" data-fb="no" title="${esc(t("Not for these holes (Esc)"))}">${esc(t("No"))}</button>`
        + `<button type="button" class="btn small" data-fb="stop" title="${esc(t("Turn the offer off. Settings ▸ Assemblies turns it back on."))}">${esc(t("Stop offering"))}</button>`;
      bar.querySelector("[data-fb=add]")!.addEventListener("click", () => this.addFill());
      bar.querySelector("[data-fb=no]")!.addEventListener("click", () => this.declineFill());
      bar.querySelector("[data-fb=stop]")!.addEventListener("click", () => this.stopFill());
      this.host.vp.appendChild(bar);
    }
    bar.querySelector(".fb-t")!.innerHTML = `${esc(t("{n} more matching hole|{n} more matching holes", { n }))}: <b translate="no">${esc(o.names)}</b>`;
    bar.querySelector(".fb-h")!.textContent = k < n ? t("{k} of {n} chosen. Click a preview to leave it out or put it back.", { k, n }) : t("Click a preview to leave a hole out.");
    const add = bar.querySelector<HTMLButtonElement>("[data-fb=add]")!;
    add.textContent = t("Add {n}", { n: k });
    add.disabled = !k;
    const why = k ? "" : t("Every hole is left out. Click a preview to put one back.");
    add.title = why;
    if (why) add.setAttribute("aria-description", why); else add.removeAttribute("aria-description");
  }

  /** Takes the offer away (the document changed, the assembly closed, or it was answered). */
  private dropFill() {
    if (!this.fillOffer) return;
    this.fillOffer = null;
    this.fillDown = null;
    this.fillGroup.clear();
    this.host.viewer.invalidate();
    this.renderFillBar();
    if (this.fillHover) { this.fillHover = false; this.host.viewer.renderer.domElement.style.cursor = ""; }
  }

  /** Add: a copy of the part (and its stack) in every chosen hole with its mates, as one undo step. */
  private addFill() {
    const o = this.fillOffer;
    if (!o || !this.doc) return;
    const chosen = o.cands.filter(c => c.on);
    this.dropFill();
    if (!chosen.length) return;
    this.change(d => {
      d.mates ??= [];
      for (const c of chosen) {
        const ids = new Map<string, string>();
        for (const gid of o.group) {
          const src = d.components.find(x => x.id === gid);
          if (!src) continue;
          const base = d.parts[src.part]?.name || src.name.replace(/<\d+>$/, "");
          const taken = new Set(d.components.map(x => x.name));
          let n = d.components.filter(x => x.name.startsWith(`${base}<`)).length + 1;
          while (taken.has(`${base}<${n}>`)) n++;
          const tf = [...src.tf] as Tf;
          tf[3] += c.shift[0]; tf[7] += c.shift[1]; tf[11] += c.shift[2];
          const id = uid("c_");
          const { id: _i, name: _n, tf: _t, fixed: _f, ...rest } = JSON.parse(JSON.stringify(src)) as Component;
          d.components.push({ ...rest, id, name: `${base}<${n}>`, tf });
          ids.set(gid, id);
        }
        const re = (r: MateRef): MateRef => ({ ...r, comp: ids.get(r.comp) ?? r.comp });
        for (const m of c.mates) {
          const name = mateName(d.mates, m.type);
          d.mates.push({ ...m, id: uid("m_"), name, a: re(m.a), b: re(m.b), ...(m.c ? { c: re(m.c) } : {}), ...(m.d ? { d: re(m.d) } : {}) });
        }
      }
    });
    toast(t("Added to {n} hole|Added to {n} holes", { n: chosen.length }), "info", { label: t("Undo"), run: () => this.undo() });
  }

  /** No: not for these holes, and never again for this part on this component. */
  private declineFill() {
    if (this.fillOffer) this.fillNo.add(this.fillOffer.key);
    this.dropFill();
  }

  /** Stop offering: the preference off (Settings ▸ Assemblies turns it back on). */
  private stopFill() {
    this.dropFill();
    setPrefs({ asmFillHoles: false });
    toast(t("Matching holes will not be offered. Settings ▸ Assemblies turns it back on."), "info", { label: t("Undo"), run: () => setPrefs({ asmFillHoles: true }) });
  }

  // ---------- assembly features (FR-ASM-027) ----------

  /** Hole or cut extrude through components; `edit` reopens an existing one. */
  startFeature(edit?: AsmFeature) {
    if (!this.doc) return;
    this.closeTools();
    this.featuring = edit
      ? { edit: edit.id, type: edit.type, ref: { ...edit.ref }, at: [...edit.at] as V3, n: [...edit.n] as V3, x: [...edit.x] as V3, dia: edit.dia ?? 6, w: edit.w ?? 10, h: edit.h ?? 10, depth: edit.depth ?? null, comps: edit.comps ? [...edit.comps] : null }
      : { type: "hole", dia: 6, w: 10, h: 10, depth: null, comps: null };
    this.renderAll();
    this.drawFeaturePreview();
  }

  /** A click on a flat face: where the feature starts, going into that face. */
  private pickFeatureFace(x: number, y: number) {
    const f = this.featuring, hit = this.host.partAt(x, y);
    if (!f || !hit) return;
    const id = this.shownIds[hit.idx], face = this.faceNames[hit.idx]?.[hit.face], c = this.comp(id);
    const g = c && face ? this.geo.get(c.part)?.get(face) : null;
    if (!c || !face || g?.k !== "plane") { panelLack($("#asm-pm"), t("Click a flat face where the feature starts.")); return; }
    const inv = invert(c.tf);
    f.ref = { comp: id, face };
    f.at = applyPoint(inv, hit.point);
    f.n = g.n;
    // The rectangle's width along the part's X (or Y when X is square to the face).
    const ax: V3 = Math.abs(g.n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    f.x = ax;
    this.renderPanel();
    this.drawFeaturePreview();
  }

  /** The feature the panel describes, or null while it has no start face or a bad size. */
  private draftFeature(): AsmFeature | null {
    const f = this.featuring;
    if (!f?.ref || !f.at || !f.n || !f.x) return null;
    const old = f.edit ? this.doc?.features?.find(x => x.id === f.edit) : undefined;
    const n = (this.doc?.features ?? []).filter(x => x.type === f.type).length + 1;
    const feat: AsmFeature = { id: f.edit ?? uid("af_"), name: old && old.type === f.type ? old.name : `${f.type === "hole" ? "Hole" : "Cut-Extrude"}${n}`, type: f.type, ref: f.ref, at: f.at, n: f.n, x: f.x };
    if (f.type === "hole") { if (!(f.dia > 0)) return null; feat.dia = f.dia; }
    else { if (!(f.w > 0 && f.h > 0)) return null; feat.w = f.w; feat.h = f.h; }
    if (f.depth !== null) { if (!(f.depth > 0)) return null; feat.depth = f.depth; }
    if (f.comps) feat.comps = [...f.comps];
    if (old?.suppressed) feat.suppressed = true;
    return feat;
  }

  okFeature() {
    const feat = this.draftFeature();
    if (!feat) { panelLack($("#asm-pm"), t("Click a flat face where the feature starts.")); return; }
    this.featuring = null;
    this.clearOverlay();
    this.change(d => {
      d.features ??= [];
      const i = d.features.findIndex(x => x.id === feat.id);
      if (i >= 0) d.features[i] = feat; else d.features.push(feat);
    });
  }

  deleteFeature(id: string) {
    this.change(d => { d.features = (d.features ?? []).filter(x => x.id !== id); if (!d.features.length) delete d.features; });
  }

  /** The tool, translucent red, where the feature will cut (through all: as deep as the assembly is big). */
  private drawFeaturePreview() {
    this.clearOverlay();
    const f = this.featuring, c = f?.ref && this.comp(f.ref.comp);
    if (!f || !c || !f.at || !f.n || !f.x) { this.host.viewer.invalidate(); return; }
    const at = applyPoint(c.tf, f.at), n = unit(applyDir(c.tf, f.n));
    let x = applyDir(c.tf, f.x);
    const k = x[0] * n[0] + x[1] * n[1] + x[2] * n[2];
    x = unit([x[0] - k * n[0], x[1] - k * n[1], x[2] - k * n[2]]);
    const y: V3 = [n[1] * x[2] - n[2] * x[1], n[2] * x[0] - n[0] * x[2], n[0] * x[1] - n[1] * x[0]];
    const H = f.depth ?? this.size() * 2;
    const geo = f.type === "hole" ? new THREE.CylinderGeometry(f.dia / 2, f.dia / 2, H, 48) : new THREE.BoxGeometry(f.w, H, f.h);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xe03131, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }));
    // Geometry axis Y → -n (into the material), centred half the depth below the face.
    const m4 = new THREE.Matrix4().makeBasis(new THREE.Vector3(...x), new THREE.Vector3(-n[0], -n[1], -n[2]), new THREE.Vector3(...y));
    m4.setPosition(at[0] - n[0] * H / 2, at[1] - n[1] * H / 2, at[2] - n[2] * H / 2);
    mesh.applyMatrix4(m4);
    mesh.renderOrder = 10;
    this.overlay.add(mesh);
    this.host.viewer.invalidate();
  }

  private renderFeaturePanel() {
    const pm = $("#asm-pm"), f = this.featuring!;
    pm.hidden = false;
    pm.dataset.id = "afeat";
    const hole = f.type === "hole";
    const num = (k: string, label: string, v: number) => `<label class="pm-field"><span>${esc(t(label))}</span><span class="pm-in"><input type="text" inputmode="decimal" data-fv="${k}" value="${esc(String(Math.round(v * 1e6) / 1e6))}" spellcheck="false" /><span class="muted">mm</span></span></label>`;
    const comps = this.doc!.components.filter(c => !c.suppressed);
    pm.innerHTML = `<div class="pm-head pm-top"><h3>${esc(hole ? t("Assembly hole") : t("Assembly cut extrude"))}</h3><span class="pm-okc"><button class="pm-ok" data-a="ok" title="${esc(t("OK (Enter)"))}" aria-label="${esc(t("OK (Enter)"))}">✓</button><button class="pm-cancel" data-a="cancel" title="${esc(t("Cancel (Esc)"))}" aria-label="${esc(t("Cancel (Esc)"))}">✕</button></span></div>`
      + `<fieldset class="pm-group"><legend>${esc(t("Type"))}</legend><div class="pm-mates"><button class="btn small${hole ? " on" : ""}" data-ft="hole" aria-pressed="${hole}">⌀ ${esc(t("Hole"))}</button><button class="btn small${hole ? "" : " on"}" data-ft="cut" aria-pressed="${!hole}">▭ ${esc(t("Cut extrude"))}</button></div></fieldset>`
      + `<fieldset class="pm-group"><legend>${esc(t("Start face"))}</legend><div class="pm-field"><span>${esc(t("Face"))}</span><button class="pm-box${f.ref ? "" : " focus"}" data-fref translate="no">${esc(f.ref ? this.refText(f.ref) : t("Click a flat face"))}</button></div>`
      + `<p class="pm-help muted">${esc(t("The feature goes into the material from the point you click."))}</p></fieldset>`
      + `<fieldset class="pm-group"><legend>${esc(t("Size"))}</legend>` + (hole ? num("dia", "Diameter", f.dia) : num("w", "Width", f.w) + num("h", "Height", f.h))
      + `<label class="pm-field pm-check"><input type="checkbox" data-a="through"${f.depth === null ? " checked" : ""} /> ${esc(t("Through all"))}</label>`
      + (f.depth === null ? "" : num("depth", "Depth", f.depth)) + `</fieldset>`
      + `<fieldset class="pm-group"><legend>${esc(t("Feature scope"))}</legend><label class="pm-field pm-check"><input type="checkbox" data-a="allc"${f.comps === null ? " checked" : ""} /> ${esc(t("All components it reaches"))}</label>`
      + (f.comps === null ? "" : `<div class="pm-items">${comps.map(c => `<label class="pm-field pm-check" translate="no"><input type="checkbox" data-fc="${esc(c.id)}"${f.comps!.includes(c.id) ? " checked" : ""} /> ${esc(c.name)}</label>`).join("")}</div>`)
      + `</fieldset>`;
    pm.querySelector("[data-a=ok]")!.addEventListener("click", () => this.okFeature());
    pm.querySelector("[data-a=cancel]")!.addEventListener("click", () => this.closeTools());
    const refBox = pm.querySelector<HTMLElement>("[data-fref]");
    if (refBox) wireClearBox(refBox, { key: "fref", name: t("Start face"), filled: !!f.ref, pick: null, clear: () => { f.ref = f.at = f.n = f.x = undefined; this.renderPanel(); this.drawFeaturePreview(); } });
    pm.querySelectorAll<HTMLElement>("[data-ft]").forEach(b => b.addEventListener("click", () => { f.type = b.dataset.ft as "hole" | "cut"; this.renderPanel(); this.drawFeaturePreview(); }));
    pm.querySelectorAll<HTMLInputElement>("[data-fv]").forEach(i => {
      i.addEventListener("change", () => {
        const v = Number(i.value.replace(",", "."));
        if (!Number.isFinite(v) || v <= 0) { i.setAttribute("aria-invalid", "true"); return; }
        i.removeAttribute("aria-invalid");
        const k = i.dataset.fv!;
        if (k === "depth") f.depth = v; else f[k as "dia" | "w" | "h"] = v;
        this.drawFeaturePreview();
      });
      i.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); i.dispatchEvent(new Event("change")); this.okFeature(); } });
    });
    pm.querySelector<HTMLInputElement>("[data-a=through]")!.addEventListener("change", e => { f.depth = (e.target as HTMLInputElement).checked ? null : 10; this.renderPanel(); this.drawFeaturePreview(); });
    pm.querySelector<HTMLInputElement>("[data-a=allc]")!.addEventListener("change", e => { f.comps = (e.target as HTMLInputElement).checked ? null : comps.map(c => c.id); this.renderPanel(); });
    pm.querySelectorAll<HTMLInputElement>("[data-fc]").forEach(i => i.addEventListener("change", () => {
      const id = i.dataset.fc!;
      f.comps = i.checked ? [...new Set([...(f.comps ?? []), id])] : (f.comps ?? []).filter(x => x !== id);
    }));
  }

  // ---------- routes: pipes and tubes (FRS-mechanisms RT1) ----------

  /** Start route (FR-RTE-001): the panel opens and the view picks the two connection points. */
  startRoute(kind: "pipe" | "tube") {
    if (!this.doc) return;
    this.closeTools();
    const row = sizesOf(kind)[kind === "pipe" ? 2 : 4];
    this.routing = { kind, dn: row.dn, od: row.od, wall: row.wall, mode: kind === "pipe" ? "elbow" : "bent", r: null, ends: [null, null], focus: 0 };
    this.renderAll();
  }

  /** Edit route (FR-RTE-012): the panel with the route's size and bends; its path is kept unless an end is picked again. */
  editRoute(id: string) {
    const c = this.comp(id), r = c && routeOf(this.doc?.parts[c.part]?.doc);
    if (!c || !r) return;
    this.closeTools();
    const f = r.f;
    if (f.kind === "cable") { this.editCable(id); return; }
    this.routing = { kind: f.kind, edit: id, dn: sizeRow(f.kind, f.size.dn) ? f.size.dn! : "", od: f.size.od, wall: f.size.wall, mode: f.bend.mode, r: f.bend.mode === "bent" && f.bend.r != null ? f.bend.r : null, ends: [{ ...f.ends[0] }, { ...f.ends[1] }], focus: 0, sized: true, keep: r.sk };
    this.selected = id;
    this.renderAll();
    this.drawRoutePreview();
  }

  private routeOfComp(id: string) { const c = this.comp(id); return c ? routeOf(this.doc?.parts[c.part]?.doc) : null; }

  /** The connection point under the pointer: the end of a hole or boss, the centre of a round edge, or a vertex. */
  private routeEndAt(x: number, y: number): { end: RouteEnd; dia?: number } | { err: string } {
    const none = { err: t("Click the wall of a hole or boss, a round edge or a vertex of a component.") };
    const eh = this.host.edgeAt?.(x, y) ?? null, edge = eh ? this.edgeRefName(eh) : null;
    const hit = this.host.partAt(x, y);
    const idx = edge ? eh!.idx : hit?.idx;
    if (idx === undefined) return none;
    const id = this.shownIds[idx], c = this.comp(id);
    if (!c) return this.comp(topOf(id)) ? { err: t("Routes start on part components, not inside a sub-assembly.") } : none;
    if (routeOf(this.doc?.parts[c.part]?.doc)) return { err: t("Pick a connection point on another component, not on a route.") };
    const cam = this.host.viewer.camera, look = new THREE.Vector3();
    cam.getWorldDirection(look);
    const local = (at: V3, dir: V3) => { const inv = invert(c.tf); return { at: applyPoint(inv, at), dir: applyDir(inv, dir) }; };
    const made = (at: V3, dir: V3, ref: string, dia?: number) => ({ end: { at, dir, comp: id, ref, local: local(at, dir) } as RouteEnd, dia });
    if (edge) {
      const g = this.worldGeo({ comp: id, face: edge });
      if (g?.k === "point") return made(g.p, [0, 0, 0], edge);
      // a round edge: its centre, leaving along the axis on the side seen
      if (g?.k === "axis" && g.c) { const s = g.d[0] * look.x + g.d[1] * look.y + g.d[2] * look.z <= 0 ? 1 : -1; return made(g.p, [g.d[0] * s, g.d[1] * s, g.d[2] * s], edge, 2 * g.r); }
    }
    if (!hit) return none;
    const face = this.faceNames[hit.idx]?.[hit.face], data = this.host.viewer.parts[hit.idx]?.data, fi = data?.faces[hit.face];
    const g = face ? this.worldGeo({ comp: id, face }) : null;
    if (!face || !data || !fi || g?.k !== "axis" || fi.type !== "cylinder") return none;
    // the cylinder's end nearer the click, the way out of it
    let lo = Infinity, hi = -Infinity;
    for (let i = fi.triStart * 3; i < (fi.triStart + fi.triCount) * 3; i++) {
      const v = data.index[i] * 3;
      const s = (data.positions[v] - g.p[0]) * g.d[0] + (data.positions[v + 1] - g.p[1]) * g.d[1] + (data.positions[v + 2] - g.p[2]) * g.d[2];
      if (s < lo) lo = s;
      if (s > hi) hi = s;
    }
    const tc = (hit.point[0] - g.p[0]) * g.d[0] + (hit.point[1] - g.p[1]) * g.d[1] + (hit.point[2] - g.p[2]) * g.d[2];
    const top = Math.abs(tc - hi) <= Math.abs(tc - lo), s = top ? hi : lo, k = top ? 1 : -1;
    return made([g.p[0] + g.d[0] * s, g.p[1] + g.d[1] * s, g.p[2] + g.d[2] * s], [g.d[0] * k, g.d[1] * k, g.d[2] * k], face, 2 * g.r);
  }

  private pickRouteEnd(x: number, y: number) {
    const d = this.routing;
    if (!d) return;
    const e = this.routeEndAt(x, y);
    if ("err" in e) { toast(e.err, true); return; }
    const other = d.ends[1 - d.focus];
    if (other && Math.hypot(other.at[0] - e.end.at[0], other.at[1] - e.end.at[1], other.at[2] - e.end.at[2]) < 1e-6) { toast(t("The route's two ends are on the same point. Pick another connection point."), true); return; }
    d.ends[d.focus] = e.end;
    delete d.keep;
    delete d.note;
    // the size follows the first hole until the user picks one (FR-RTE-003)
    if (!d.sized && d.focus === 0 && e.dia) {
      const s = pipeForHole(d.kind, e.dia);
      if (s) { d.dn = s.dn; d.od = s.od; d.wall = s.wall; } else d.note = e.dia;
    }
    if (d.focus === 0 && !d.ends[1]) d.focus = 1;
    this.renderPanel();
    this.drawRoutePreview();
  }

  /** The path's centreline and its two ends, drawn over the model while the panel is open. */
  private drawRoutePreview() {
    this.clearOverlay();
    const d = this.routing;
    if (!d) return;
    const p = draftPath(d), mat = { depthTest: false, transparent: true };
    const add = (o: THREE.Object3D, tag: string) => { o.userData.route = tag; o.renderOrder = 11; this.overlay.add(o); };
    if (p && p.pts.length > 1) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(p.pts.flat(), 3));
      add(new THREE.Line(g, new THREE.LineBasicMaterial({ ...mat, color: p.m.error ? 0xe03131 : 0xf08c00 })), "path");
    }
    d.ends.forEach((e, i) => {
      if (!e) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(e.at, 3));
      add(new THREE.Points(g, new THREE.PointsMaterial({ ...mat, color: i ? 0x1c7ed6 : 0x2f9e44, size: 12, sizeAttenuation: false })), i ? "end" : "start");
    });
    this.host.viewer.invalidate();
  }

  /** ✓: makes the route part (fixed, at the assembly's origin), or writes the edited size, bends and ends back. */
  okRoute() {
    const d = this.routing;
    if (!d || !this.doc) return;
    const [a, b] = d.ends;
    if (!a || !b) { panelLack($("#asm-pm"), t("Pick both connection points first.")); return; }
    const p = draftPath(d), pr = draftProblem(d, p);
    if (pr || !p) { this.renderPanel(); this.host.selectLeftTab("asm"); $("#asm-pm [data-v=rerr]")?.scrollIntoView({ block: "nearest" }); return; }
    const f = { ...draftFeature(d), ends: [a, b] as [RouteEnd, RouteEnd] };
    if (d.edit) {
      const c = this.comp(d.edit), key = c?.part;
      this.routing = null;
      this.clearOverlay();
      if (key) this.change(doc => { const e = doc.parts[key], r = routeOf(e?.doc); if (e && r) e.doc = withRoute(e.doc, { ...r.f, ...f }, { ...p.sk, id: r.sk.id, name: r.sk.name }); });
      this.renderAll();
      return;
    }
    const word = d.kind === "pipe" ? "Pipe" : "Tube";
    let n = 1;
    while (Object.values(this.doc.parts).some(e => e.name === `${word}${n}`)) n++;
    const name = `${word}${n}`, pd = routePart(name, f, p.pts);
    const m = findMaterial(d.kind === "pipe" ? "Steel (carbon)" : "Copper");
    if (m) pd.material = toRef(m);
    const key = uid("p_"), id = uid("c_");
    this.routing = null;
    this.clearOverlay();
    this.change(doc => {
      doc.parts[key] = { name, file: `${name}${PART_EXT}`, doc: pd };
      doc.components.push({ id, name: `${name}<1>`, part: key, tf: IDENTITY, fixed: true });
    });
    this.selected = id;
    this.unlit();
    this.renderAll();
    toast(t("{name} added. Right-click it for Edit route, Edit path and Cut list.", { name }));
  }

  /**
   * Routes follow the components their ends are on (FR-RTE-007): an end goes where its component took it, back onto
   * the axis or point of its reference; a reference that is gone leaves it where it was (E-RTE-LOST).
   */
  private syncRoutes(doc: AsmDoc): boolean {
    let any = false;
    const relaid: string[] = [];
    for (const rc of doc.components) {
      const e = doc.parts[rc.part];
      if (!e || e.asm || !routeOf(e.doc)) continue;
      const inv = invert(rc.tf);
      const r = syncRoute(e.doc, end => {
        const c = doc.components.find(x => x.id === end.comp);
        if (!c || c.suppressed) return "lost";
        const geo = this.geo.get(c.part);
        if (!geo) return null;
        const g = geo.get(end.ref!);
        if (!g) return "lost";
        const w = placeGeo(g, c.tf);
        let at = end.local ? applyPoint(c.tf, end.local.at) : applyPoint(rc.tf, end.at), dir = end.local ? applyDir(c.tf, end.local.dir) : applyDir(rc.tf, end.dir);
        if (w.k === "point") at = w.p;
        else if (w.k === "axis") {
          const s = w.c ? 0 : (at[0] - w.p[0]) * w.d[0] + (at[1] - w.p[1]) * w.d[1] + (at[2] - w.p[2]) * w.d[2];
          at = [w.p[0] + w.d[0] * s, w.p[1] + w.d[1] * s, w.p[2] + w.d[2] * s];
          const k = dir[0] * w.d[0] + dir[1] * w.d[1] + dir[2] * w.d[2] < 0 ? -1 : 1;
          dir = [w.d[0] * k, w.d[1] * k, w.d[2] * k];
        }
        const snap = (v: V3) => v.map(q => Math.round(q * 1e9) / 1e9 + 0) as V3;
        return { at: snap(applyPoint(inv, at)), dir: snap(applyDir(inv, dir)) };
      });
      if (!r) continue;
      e.doc = r.doc;
      any = true;
      if (r.relaid) relaid.push(e.name);
    }
    if (relaid.length && this.doc) toast(t("{names}: the path could not follow its ends, so it was laid out again.", { names: relaid.join(", ") }));
    return any;
  }

  /** The cut list of a route (FR-RTE-008): pipe pieces by length, elbows by angle, CSV. */
  showRouteCutList(id: string) {
    const c = this.comp(id), r = this.routeOfComp(id);
    if (!c || !r) return;
    const name = this.doc!.parts[c.part].name;
    if (r.f.kind === "cable") { showCableCuts(name, r.f, cableMetrics(r.sk)); return; }
    const m = routeMetrics(r.sk);
    showRouteCuts(name, r.f, m);
  }

  private renderRoutePanel() {
    const pm = $("#asm-pm"), d = this.routing!;
    pm.hidden = false;
    pm.dataset.id = "route";
    const p = draftPath(d), pr = draftProblem(d, p);
    const lost = d.ends.map(e => !!e?.lost);
    pm.innerHTML = routePanelHtml(d, p, pr, [0, 1].map(i => { const e = d.ends[i]; return e ? (e.comp && e.ref && !lost[i] ? this.refText({ comp: e.comp, face: e.ref }) : t("Reference lost")) : ""; }));
    pm.querySelector("[data-a=ok]")!.addEventListener("click", () => this.okRoute());
    pm.querySelector("[data-a=cancel]")!.addEventListener("click", () => this.closeTools());
    const again = (keepFocus?: string) => { this.renderPanel(); this.drawRoutePreview(); if (keepFocus) pm.querySelector<HTMLElement>(keepFocus)?.focus(); };
    pm.querySelectorAll<HTMLElement>("[data-re]").forEach(b => b.addEventListener("click", () => { d.focus = Number(b.dataset.re) as 0 | 1; again(`[data-re="${d.focus}"]`); }));
    this.routeEndClears(pm, d, () => again());
    pm.querySelector<HTMLSelectElement>("[data-r=size]")?.addEventListener("change", ev => {
      const v = (ev.target as HTMLSelectElement).value, row = sizeRow(d.kind, v);
      d.dn = row ? row.dn : "";
      if (row) { d.od = row.od; d.wall = row.wall; }
      d.sized = true;
      delete d.note;
      if (d.mode === "elbow" && !row) d.mode = "bent";
      again("[data-r=size]");
    });
    pm.querySelector<HTMLSelectElement>("[data-r=mode]")?.addEventListener("change", ev => { d.mode = (ev.target as HTMLSelectElement).value as "elbow" | "bent"; again("[data-r=mode]"); });
    pm.querySelectorAll<HTMLInputElement>("input[data-r]").forEach(i => {
      const take = () => {
        const k = i.dataset.r as "od" | "wall" | "radius", text = i.value.trim().replace(",", "."), v = Number(text);
        if (k === "radius") d.r = text === "" || !Number.isFinite(v) || v <= 0 ? null : v;
        else if (Number.isFinite(v) && v > 0) { d[k] = v; d.sized = true; }
        again(`input[data-r=${k}]`);
      };
      i.addEventListener("change", take);
      i.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); take(); if (!draftProblem(d, draftPath(d))) this.okRoute(); } });
    });
    pm.querySelector("[data-a=rcut]")?.addEventListener("click", () => { if (p) showRouteCuts(d.edit ? this.doc!.parts[this.comp(d.edit)!.part].name : t(d.kind === "pipe" ? "Pipe" : "Tube"), { ...draftFeature(d) }, p.m); });
    pm.querySelector("[data-a=rpath]")?.addEventListener("click", () => { const id = d.edit!; this.closeTools(); this.renderAll(); this.editRoutePath(id); });
  }

  /** Edit path (FR-RTE-002): the route part opens with the other components around it; its Path sketch is the centreline. */
  editRoutePath(id: string) {
    this.editPart(id, true);
    toast(t("Double-click Path1 in the tree to move or add corners. The ends stay on their connection points."));
  }

  // ---------- routes: cables (FRS-mechanisms RT2) ----------

  /** Start cable route (FR-RTE-020): the panel opens; the view picks the two ends, then the faces its clips sit on. */
  startCable() {
    if (!this.doc) return;
    this.closeTools();
    this.cabling = newCable();
    this.renderAll();
  }

  /** Edit cable: the panel with the route's cables, ends and clips; the path is laid again from them. */
  editCable(id: string) {
    const c = this.comp(id), r = c && routeOf(this.doc?.parts[c.part]?.doc);
    if (!c || !r || r.f.kind !== "cable") return;
    this.closeTools();
    this.cabling = cableDraftOf(id, r.f, comp => { const k = this.comp(comp); return clipOf(k ? this.doc?.parts[k.part]?.doc : undefined)?.d ?? null; });
    this.selected = id;
    this.renderAll();
    this.drawCablePreview();
  }

  private pickCable(x: number, y: number) {
    const d = this.cabling;
    if (!d) return;
    if (d.focus !== "clip") {
      const e = this.routeEndAt(x, y);
      if ("err" in e) { toast(e.err, true); return; }
      const other = d.ends[1 - d.focus];
      if (other && Math.hypot(other.at[0] - e.end.at[0], other.at[1] - e.end.at[1], other.at[2] - e.end.at[2]) < 1e-6) { toast(t("The route's two ends are on the same point. Pick another connection point."), true); return; }
      d.ends[d.focus] = e.end;
      d.focus = d.focus === 0 && !d.ends[1] ? 1 : "clip";
      this.renderPanel();
      this.drawCablePreview();
      return;
    }
    const hit = this.host.partAt(x, y);
    if (!hit) { toast(t("Click a flat face for a new clip, or a clip that is already there."), true); return; }
    const id = this.shownIds[hit.idx], c = this.comp(id), pd = c ? this.doc?.parts[c.part]?.doc : undefined;
    const prev = d.clips.length ? d.clips[d.clips.length - 1].at : d.ends[0]?.at;
    const along = (at: V3): V3 => (prev ? [at[0] - prev[0], at[1] - prev[1], at[2] - prev[2]] : [1, 0, 0]);
    if (c && isClip(pd)) {
      const k = d.clips.findIndex(q => q.comp === id);
      if (k >= 0) d.clips.splice(k, 1);
      else {
        const at: V3 = [c.tf[3], c.tf[7], c.tf[11]], z: V3 = [c.tf[2], c.tf[6], c.tf[10]], w = along(at);
        const s = z[0] * w[0] + z[1] * w[1] + z[2] * w[2] < 0 ? -1 : 1;
        d.clips.push({ comp: id, at, dir: [z[0] * s, z[1] * s, z[2] * s], open: clipOf(pd)?.d ?? 0 });
      }
    } else {
      if (c && routeOf(pd)) { toast(t("Clips sit on other components, not on a route."), true); return; }
      const face = this.faceNames[hit.idx]?.[hit.face], g = face ? this.worldGeo({ comp: id, face }) : null;
      if (g?.k !== "plane") { toast(t("Click a flat face for a new clip, or a clip that is already there."), true); return; }
      const look = new THREE.Vector3();
      this.host.viewer.camera.getWorldDirection(look);
      const s = g.n[0] * look.x + g.n[1] * look.y + g.n[2] * look.z > 0 ? -1 : 1, n: V3 = [g.n[0] * s, g.n[1] * s, g.n[2] * s];
      const seat: V3 = [hit.point[0], hit.point[1], hit.point[2]];
      d.clips.push({ at: seat, dir: [1, 0, 0], seat: { seat, n, dir: along(seat) }, open: 0 });
      seatClips(d);
    }
    this.renderPanel();
    this.drawCablePreview();
  }

  /** The cable's centreline, its ends, its clips and its tightest bend when that is too tight. */
  private drawCablePreview() {
    this.clearOverlay();
    const d = this.cabling;
    if (!d) return;
    const p = cablePath(d), mat = { depthTest: false, transparent: true };
    const add = (o: THREE.Object3D, tag: string) => { o.userData.route = tag; o.renderOrder = 11; this.overlay.add(o); };
    const dots = (pts: V3[], color: number, size: number, tag: string) => {
      if (!pts.length) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pts.flat(), 3));
      add(new THREE.Points(g, new THREE.PointsMaterial({ ...mat, color, size, sizeAttenuation: false })), tag);
    };
    if (p && p.m.pts.length > 1) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(p.m.pts.flat(), 3));
      add(new THREE.Line(g, new THREE.LineBasicMaterial({ ...mat, color: p.m.error ? 0xe03131 : 0xf08c00 })), "path");
    }
    if (d.ends[0]) dots([d.ends[0].at], 0x2f9e44, 12, "start");
    if (d.ends[1]) dots([d.ends[1].at], 0x1c7ed6, 12, "end");
    dots(d.clips.map(c => c.at), 0x7048e8, 10, "clip");
    const w = cableWarnings(d, p);
    if (w.tight) dots([w.tight.at], 0xe03131, 16, "tight");
    this.host.viewer.invalidate();
  }

  /** ✓: adds the new clips and the cable part (fixed, at the assembly's origin), or writes the edited route back. */
  okCable() {
    const d = this.cabling;
    if (!d || !this.doc) return;
    const [a, b] = d.ends;
    if (!a || !b) { panelLack($("#asm-pm"), t("Pick both connection points first.")); return; }
    seatClips(d);
    const p = cablePath(d), pr = cableDraftProblem(d, p);
    if (pr || !p) { this.renderPanel(); this.host.selectLeftTab("asm"); $("#asm-pm [data-v=rerr]")?.scrollIntoView({ block: "nearest" }); return; }
    const cf = cableFeature(d), size = clipSize(cf.size.od);
    const fresh: { id: string; tf: number[] }[] = [];
    const via: RouteEnd[] = d.clips.map(c => {
      if (c.comp) {
        const k = this.comp(c.comp);
        return { at: c.at, dir: c.dir, comp: c.comp, ref: "@o:Z", local: { at: [0, 0, 0], dir: k ? applyDir(invert(k.tf), c.dir) : [0, 0, 1] }, ...(c.lost ? { lost: true } : {}) } as RouteEnd;
      }
      const id = uid("c_");
      fresh.push({ id, tf: clipTf({ ...c.seat!, dir: c.dir }, size) });
      return { at: c.at, dir: c.dir, comp: id, ref: "@o:Z", local: { at: [0, 0, 0], dir: [0, 0, 1] } } as RouteEnd;
    });
    const f = { ...cf, ends: [a, b] as [RouteEnd, RouteEnd], ...(via.length ? { via } : {}) };
    const edit = d.edit ? this.comp(d.edit) : null;
    let name = edit ? this.doc.parts[edit.part]?.name ?? "" : "";
    if (!edit) { let n = 1; while (Object.values(this.doc.parts).some(e => e.name === `Cable${n}`)) n++; name = `Cable${n}`; }
    const key = edit ? edit.part : uid("p_"), id = edit ? edit.id : uid("c_");
    const before = edit ? (routeOf(this.doc.parts[edit.part]?.doc)?.f.via ?? []).map(v => v.comp!).filter(Boolean) : [];
    this.cabling = null;
    this.clearOverlay();
    this.change(doc => {
      if (fresh.length) {
        const cp = clipPart(size);
        const ck = Object.entries(doc.parts).find(([, e]) => !e.asm && e.doc.id === cp.id)?.[0] ?? uid("p_");
        doc.parts[ck] ??= { name: cp.name, file: `${cp.name}${PART_EXT}`, doc: cp };
        for (const c of fresh) {
          const n = doc.components.filter(x => x.part === ck).length + 1;
          doc.components.push({ id: c.id, name: `${cp.name}<${n}>`, part: ck, tf: c.tf, fixed: true });
        }
      }
      if (edit) {
        const e = doc.parts[key], r = routeOf(e?.doc);
        if (e && r) {
          const { via: _old, minBend: _m, allow: _a, ...keep } = r.f;
          const nf = { ...keep, ...f } as typeof r.f;
          e.doc = withRoute(e.doc, nf, cableSketch(r.sk.id, r.sk.name, routePoints(nf)));
        }
        // clips the cable no longer passes go with it, unless another cable uses them
        const used = new Set<string>();
        for (const c of doc.components) for (const v of routeOf(doc.parts[c.part]?.doc)?.f.via ?? []) if (v.comp) used.add(v.comp);
        const gone = before.filter(q => !used.has(q) && isClip(doc.parts[doc.components.find(c => c.id === q)?.part ?? ""]?.doc));
        if (gone.length) {
          doc.components = doc.components.filter(c => !gone.includes(c.id));
          if (doc.mates) { doc.mates = doc.mates.filter(m => ![m.a, m.b, m.c, m.d].some(r => r && gone.includes(topOf(r.comp)))); if (!doc.mates.length) delete doc.mates; }
          for (const k of Object.keys(doc.parts)) if (!partUsed(doc, k)) delete doc.parts[k];
        }
      } else {
        doc.parts[key] = { name, file: `${name}${PART_EXT}`, doc: cablePart(name, f, p.pts) };
        doc.components.push({ id, name: `${name}<1>`, part: key, tf: IDENTITY, fixed: true });
      }
    });
    this.selected = id;
    this.unlit();
    this.renderAll();
    if (!edit) toast(t("{name} added. Right-click it for Edit cable and Cut list.", { name }));
  }

  private renderCablePanel() {
    const pm = $("#asm-pm"), d = this.cabling!;
    pm.hidden = false;
    pm.dataset.id = "route";
    const p = cablePath(d), pr = cableDraftProblem(d, p);
    const ends = [0, 1].map(i => { const e = d.ends[i]; return e ? (e.comp && e.ref && !e.lost ? this.refText({ comp: e.comp, face: e.ref }) : t("Reference lost")) : ""; });
    const clips = d.clips.map((c, i) => (c.lost ? t("Reference lost") : c.comp ? this.comp(c.comp)?.name ?? t("Reference lost") : t("New clip {n}", { n: i + 1 })));
    pm.innerHTML = cablePanelHtml(d, p, pr, ends, clips);
    pm.querySelector("[data-a=ok]")!.addEventListener("click", () => this.okCable());
    pm.querySelector("[data-a=cancel]")!.addEventListener("click", () => this.closeTools());
    const again = (focus?: string) => { seatClips(d); this.renderPanel(); this.drawCablePreview(); if (focus) pm.querySelector<HTMLElement>(focus)?.focus(); };
    pm.querySelectorAll<HTMLElement>("[data-re]").forEach(b => b.addEventListener("click", () => { d.focus = b.dataset.re === "clip" ? "clip" : (Number(b.dataset.re) as 0 | 1); again(`[data-re="${b.dataset.re}"]`); }));
    this.routeEndClears(pm, d, () => again());
    pm.querySelectorAll<HTMLInputElement>("input[data-c]").forEach(i => {
      const k = i.dataset.c!, sel = i.dataset.i !== undefined ? `input[data-c=${k}][data-i="${i.dataset.i}"]` : `input[data-c=${k}]`;
      const take = () => {
        const text = i.value.trim().replace(",", "."), v = Number(text), row = d.cables[Number(i.dataset.i)];
        if (k === "name") row.name = i.value;
        else if (k === "od") row.od = Number.isFinite(v) && v > 0 ? v : 0;
        else if (k === "qty") row.qty = Number.isFinite(v) && v >= 1 ? Math.min(999, Math.floor(v)) : 1;
        else if (k === "minbend") d.minBend = text === "" || !Number.isFinite(v) || v <= 0 ? null : v;
        else if (k === "allow") d.allow.v = Number.isFinite(v) && v > 0 ? v : 0;
        again(sel);
      };
      i.addEventListener("change", take);
      i.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); take(); if (!cableDraftProblem(d, cablePath(d)) && d.ends[0] && d.ends[1]) this.okCable(); } });
    });
    pm.querySelector<HTMLSelectElement>("[data-c=allowmode]")?.addEventListener("change", ev => { d.allow.mode = (ev.target as HTMLSelectElement).value as "pct" | "mm"; again("[data-c=allowmode]"); });
    pm.querySelector("[data-a=cadd]")?.addEventListener("click", () => { d.cables.push({ name: `Cable ${d.cables.length + 1}`, od: d.cables[d.cables.length - 1].od, qty: 1 }); again(`input[data-c=name][data-i="${d.cables.length - 1}"]`); });
    pm.querySelectorAll<HTMLElement>("[data-crm]").forEach(b => b.addEventListener("click", () => { d.cables.splice(Number(b.dataset.crm), 1); again("[data-a=cadd]"); }));
    pm.querySelectorAll<HTMLElement>("[data-cturn]").forEach(b => b.addEventListener("click", () => { const c = d.clips[Number(b.dataset.cturn)]; c.turn = !c.turn; again(`[data-cturn="${b.dataset.cturn}"]`); }));
    pm.querySelectorAll<HTMLElement>("[data-clrm]").forEach(b => b.addEventListener("click", () => { d.clips.splice(Number(b.dataset.clrm), 1); again('[data-re="clip"]'); }));
    pm.querySelector("[data-a=rcut]")?.addEventListener("click", () => { if (p) showCableCuts(d.edit ? this.doc!.parts[this.comp(d.edit)!.part].name : t("Cable"), cableFeature(d), p.m); });
  }

  /** Closes whichever tool panel is open (mate, pattern, explode, interference, move). */
  closeTools() {
    if (this.mating) this.cancelMate();
    if (this.patterning) { this.patterning = null; this.clearOverlay(); this.clearPicks(); }
    if (this.exploding) { this.exploding = null; this.clearPicks(); this.applyExplode(); }
    if (this.interfere) { this.interfere = null; this.clearOverlay(); }
    if (this.refing) { this.refing = null; this.clearPicks(); }
    if (this.routing) { this.routing = null; this.clearOverlay(); }
    if (this.cabling) { this.cabling = null; this.clearOverlay(); }
    if (this.featuring) { this.featuring = null; this.clearOverlay(); }
    if (this.planes.draft) { this.planes.draft = null; this.clearPicks(); }
    if (this.placing) { this.placing = null; this.clearPicks(); this.host.viewer.renderer.domElement.style.cursor = ""; }
    this.fastening = null;
    this.hideGhost();
    this.moving = null;
    this.renderAll();
  }

  startPattern(edit?: CompPattern, kind: CompPattern["kind"] = "linear") {
    if (!this.doc) return;
    this.closeTools();
    const sel = this.selection().map(id => this.comp(id)).filter((c): c is Component => !!c);
    this.patterning = edit ? { edit: edit.id, kind: edit.kind, seeds: [...edit.seeds], dir: edit.dir ? { ...edit.dir } : null, count: edit.count, spacing: edit.spacing, equal: edit.equal, flip: edit.flip, hands: edit.hands ? JSON.parse(JSON.stringify(edit.hands)) : undefined, focus: "dir" }
      : { kind, seeds: sel.map(c => c.id), dir: null, count: kind === "mirror" ? 2 : 3, spacing: 20, focus: sel.length ? "dir" : "seeds" };
    this.renderAll();
    this.drawPicks();
    this.drawPatternPreview();
  }

  private pickPattern(x: number, y: number) {
    const p = this.patterning, hit = this.host.partAt(x, y);
    if (!p) return;
    if (!hit) { const pl = p.focus === "dir" ? this.planes.planeAt(x, y) : null; if (pl) this.takeDirRef(rowRef(this.doc!, pl)!); return; }
    const id = this.shownIds[hit.idx], c = this.comp(id), eh = p.focus === "dir" && p.kind !== "mirror" ? this.host.edgeAt?.(x, y) ?? null : null;
    // A straight or round edge near the pointer gives a direction or an axis as a face does.
    const edge = eh && eh.end === undefined ? this.edgeRefName(eh) : null;
    if (edge && this.comp(this.shownIds[eh!.idx])) { this.takeDirRef({ comp: this.shownIds[eh!.idx], face: edge }); return; }
    const face = this.faceNames[hit.idx]?.[hit.face];
    if (!c) return;
    if (p.focus === "seeds") {
      p.seeds = p.seeds.includes(id) ? p.seeds.filter(s => s !== id) : [...p.seeds, id];
      if (p.seeds.length && !p.dir) p.focus = "dir";
    } else {
      if (!face) return;
      this.takeDirRef({ comp: id, face });
      return;
    }
    this.drawPicks();
    this.drawPatternPreview();
    this.renderPanel();
  }

  /** The pattern's direction, axis or mirror plane: a face clicked, or a plane or origin axis from the tree. */
  private takeDirRef(ref: MateRef) {
    const p = this.patterning!, g = this.worldGeo(ref);
    {
      if (!g || g.k === "point" || (p.kind === "circular" && g.k !== "axis") || (p.kind === "mirror" && g.k !== "plane")) { toast(p.kind === "circular" ? t("Pick a round face or edge, or a straight edge, for the axis.") : p.kind === "mirror" ? t("Pick a flat face for the mirror plane.") : t("Pick a flat or round face, or a straight or round edge."), true); return; }
      p.dir = { comp: ref.comp, face: ref.face };
      if (p.kind === "mirror") delete p.hands;
      if (!p.seeds.length) p.focus = "seeds";
    }
    this.drawPicks();
    this.drawPatternPreview();
    this.renderPanel();
  }

  /** The mirror plane of the open mirror pattern in world coordinates, or null. */
  private mirrorPlane(): { p: V3; n: V3 } | null {
    const p = this.patterning, g = p?.dir && this.worldGeo(p.dir);
    return g && g.k === "plane" ? { p: g.p, n: g.n } : null;
  }

  /**
   * How each seed of the open mirror pattern is mirrored (FR-ASM-022): the hand kept for it, else a copy; the axis is the
   * part axis nearest the plane's normal and `at` the middle of the part's box, in part coordinates.
   */
  private mirrorHands(): Record<string, MirrorHand> {
    const p = this.patterning, pl = this.mirrorPlane(), out: Record<string, MirrorHand> = {};
    if (!p || !pl) return out;
    for (const sid of p.seeds) {
      const c = this.comp(sid);
      if (!c) continue;
      const old = p.hands?.[sid];
      if (old) { out[sid] = old; continue; }
      const i = this.shownIds.indexOf(sid), d = this.host.viewer.parts[i]?.data;
      const mid: V3 = d ? [(d.bboxMin[0] + d.bboxMax[0]) / 2, (d.bboxMin[1] + d.bboxMax[1]) / 2, (d.bboxMin[2] + d.bboxMax[2]) / 2] : applyPoint(c.tf, [0, 0, 0]);
      const at = applyPoint(invert(this.shownTf[sid] ?? c.tf), mid).map(v => Math.round(v * 1e6) / 1e6) as V3;
      out[sid] = { hand: "copy", axis: mirrorAxis(c.tf, pl.n), at };
    }
    return out;
  }

  /** See-through copies of the seeds where the instances will go (before ✓). */
  private drawPatternPreview() {
    this.clearOverlay();
    const p = this.patterning, doc = this.doc;
    if (!p || !doc || !p.dir || !p.seeds.length) return;
    const g0 = this.worldGeo(p.dir);
    if (!g0) return;
    const pl = p.kind === "mirror" ? this.mirrorPlane() : null, hands = pl ? this.mirrorHands() : {};
    if (p.kind === "mirror" && !pl) return;
    // A mirror preview of the opposite hand is the seed's mesh mirrored (a matrix that mirrors; three.js turns the faces round).
    const stepsOf = (sid: string): Tf[] => !pl ? patternSteps({ id: "", name: "", ...p }, g0)
      : hands[sid]?.hand === "opposite" ? [reflection(pl.p, pl.n)] : [compose(mirrorTf(pl, this.comp(sid)!.tf, hands[sid]), invert(this.comp(sid)!.tf))];
    for (const sid of p.seeds) {
      const i = this.shownIds.indexOf(sid), part = this.host.viewer.parts[i];
      if (!part) continue;
      const geom = new THREE.BufferGeometry();
      geom.setAttribute("position", new THREE.BufferAttribute(part.data.positions, 3));
      geom.setIndex(new THREE.BufferAttribute(part.data.index, 1));
      const mat = new THREE.MeshBasicMaterial({ color: 0xf2b705, transparent: true, opacity: 0.4, depthWrite: false });
      for (const st of stepsOf(sid)) {
        const M = compose(st, compose(this.comp(sid)!.tf, invert(this.shownTf[sid] ?? this.comp(sid)!.tf)));
        const mesh = new THREE.Mesh(geom, mat);
        mesh.matrixAutoUpdate = false;
        mesh.matrix.set(M[0], M[1], M[2], M[3], M[4], M[5], M[6], M[7], M[8], M[9], M[10], M[11], 0, 0, 0, 1);
        mesh.userData.keepGeom = true;
        this.overlay.add(mesh);
      }
    }
    this.host.viewer.invalidate();
  }

  okPattern() {
    const p = this.patterning;
    if (!p || !this.doc) return;
    if (!p.seeds.length || !p.dir) { panelLack($("#asm-pm"), !p.dir ? t(p.kind === "mirror" ? "Click the mirror plane: a flat face, or a plane in the view or the tree." : "Click a flat or cylindrical face for the direction.") : t(p.kind === "mirror" ? "Click the components to mirror." : "Click the components to pattern.")); return; }
    const kind = p.kind, n = (this.doc.patterns ?? []).filter(x => x.kind === kind).length + 1;
    const old = p.edit ? this.doc.patterns?.find(x => x.id === p.edit) : undefined;
    const pat: CompPattern = { id: p.edit ?? uid("cp_"), name: old && old.kind === kind ? old.name : kind === "circular" ? `CircPattern${n}` : kind === "mirror" ? `MirrorComponents${n}` : `LinearPattern${n}`, kind, seeds: p.seeds, dir: p.dir, count: kind === "mirror" ? 2 : Math.max(2, Math.round(p.count)), spacing: kind === "mirror" ? 0 : p.spacing };
    if (kind === "mirror") pat.hands = this.mirrorHands();
    if (p.equal) pat.equal = true;
    if (p.flip) pat.flip = true;
    if (old?.suppressed) pat.suppressed = true;
    this.patterning = null;
    this.clearOverlay();
    this.clearPicks();
    this.change(d => { d.patterns ??= []; const i = d.patterns.findIndex(x => x.id === pat.id); if (i >= 0) d.patterns[i] = pat; else d.patterns.push(pat); });
    this.renderAll();
  }

  deletePattern(id: string) {
    this.change(d => { d.patterns = (d.patterns ?? []).filter(x => x.id !== id); if (!d.patterns.length) delete d.patterns; });
  }

  /** The mirror pattern's panel (FR-ASM-022): plane, components, and per component the same part or the opposite hand. */
  private renderMirrorPanel() {
    const pm = $("#asm-pm"), p = this.patterning!, doc = this.doc!;
    pm.hidden = false;
    pm.dataset.id = "mirror";
    const seeds = p.seeds.map(id => this.comp(id)?.name ?? "?").join(", ") || t("Click components in the view");
    const hands = this.mirrorHands();
    const rows = p.seeds.map(id => {
      const c = this.comp(id), sub = !!(c && doc.parts[c.part]?.asm), on = hands[id]?.hand === "opposite";
      return `<li><label class="pm-check" title="${esc(sub ? t("A sub-assembly is always mirrored as the same parts.") : "")}"><input type="checkbox" data-hand="${esc(id)}"${on ? " checked" : ""}${sub ? " disabled" : ""} /> <span translate="no">${esc(c?.name ?? "?")}</span></label></li>`;
    }).join("");
    pm.innerHTML = `<div class="pm-head pm-top"><h3>${esc(t("Mirror components"))}</h3><span class="pm-okc"><button class="pm-ok" data-a="ok" title="${esc(t("OK (Enter)"))}" aria-label="${esc(t("OK (Enter)"))}">✓</button><button class="pm-cancel" data-a="cancel" title="${esc(t("Cancel (Esc)"))}" aria-label="${esc(t("Cancel (Esc)"))}">✕</button></span></div>`
      + `<fieldset class="pm-group"><legend>${esc(t("Mirror plane"))}</legend><div class="pm-field"><span>${esc(t("Reference"))}</span><button class="pm-box${p.focus === "dir" ? " focus" : ""}" data-focus="dir" translate="no">${esc(p.dir ? this.refText(p.dir) : t("Click a face"))}</button></div>`
      + `<p class="pm-help muted">${esc(t("Click a flat face, or a plane in the view or the tree."))}</p>`
      + `<div class="pm-planes" role="group" aria-label="${esc(t("Planes of the assembly"))}">${STD_PLANES.map(([k, f]) => `<button class="btn small${p.dir?.comp === ASM_HOME && p.dir.face === f ? " on" : ""}" data-mporg="${f}" aria-pressed="${p.dir?.comp === ASM_HOME && p.dir.face === f}">${esc(stdLabel(this.doc, k))}</button>`).join("")}</div>`
      + `</fieldset>`
      + `<fieldset class="pm-group"><legend>${esc(t("Components to mirror"))}</legend><div class="pm-field"><span>${esc(t("Seeds"))}</span><button class="pm-box${p.focus === "seeds" ? " focus" : ""}" data-focus="seeds" translate="no">${esc(seeds)}</button></div></fieldset>`
      + (p.seeds.length ? `<fieldset class="pm-group"><legend>${esc(t("Opposite hand"))}</legend><ul class="pm-list asm-hands">${rows}</ul><p class="pm-help muted">${esc(t("Ticked: a mirrored version (left and right hand), made from the part and updated with it. Not ticked: the same part, turned round."))}</p></fieldset>` : "");
    pm.querySelector("[data-a=ok]")!.addEventListener("click", () => this.okPattern());
    pm.querySelector("[data-a=cancel]")!.addEventListener("click", () => this.closeTools());
    pm.querySelectorAll<HTMLElement>("[data-focus]").forEach(b => b.addEventListener("click", () => { p.focus = b.dataset.focus as "seeds" | "dir"; this.renderPanel(); }));
    const redraw = () => { this.drawPicks(); this.drawPatternPreview(); this.renderPanel(); };
    pm.querySelectorAll<HTMLElement>("[data-mporg]").forEach(b => b.addEventListener("click", () => {
      this.takeDirRef({ comp: ASM_HOME, face: b.dataset.mporg! });
    }));
    pm.querySelectorAll<HTMLInputElement>("[data-hand]").forEach(i => i.addEventListener("change", () => {
      const h = this.mirrorHands(), id = i.dataset.hand!;
      if (h[id]) h[id] = { ...h[id], hand: i.checked ? "opposite" : "copy" };
      p.hands = h;
      this.drawPatternPreview();
    }));
    const dirBox = pm.querySelector<HTMLElement>("[data-focus=dir]"), seedBox = pm.querySelector<HTMLElement>("[data-focus=seeds]");
    if (dirBox) wireClearBox(dirBox, { key: "dir", name: t("Mirror plane"), filled: !!p.dir, clear: () => { p.dir = null; p.focus = "dir"; delete p.hands; redraw(); }, pick: () => { p.focus = "dir"; this.renderPanel(); } });
    if (seedBox) wireClearBox(seedBox, {
      key: "seeds", name: t("Seeds"), filled: p.seeds.length > 0,
      clear: () => { p.seeds = []; p.focus = "seeds"; redraw(); },
      items: p.seeds.map(id => ({ name: this.comp(id)?.name ?? "?", remove: () => { p.seeds = p.seeds.filter(s => s !== id); redraw(); } })),
      pick: () => { p.focus = "seeds"; this.renderPanel(); },
    });
  }

  private renderPatternPanel() {
    const pm = $("#asm-pm"), p = this.patterning!;
    if (p.kind === "mirror") { this.renderMirrorPanel(); return; }
    pm.hidden = false;
    pm.dataset.id = "pattern";
    const circ = p.kind === "circular";
    const dirText = p.dir ? this.refText(p.dir) : t("Click a face");
    const seeds = p.seeds.map(id => this.comp(id)?.name ?? "?").join(", ") || t("Click components in the view");
    const num = (k: string, label: string, v: number, unit: string) => `<label class="pm-field"><span>${esc(label)}</span><span class="pm-in"><input type="text" inputmode="decimal" data-pn="${k}" value="${esc(String(Math.round(v * 1e6) / 1e6))}" spellcheck="false" /><span class="muted">${unit}</span></span></label>`;
    pm.innerHTML = `<div class="pm-head pm-top"><h3>${esc(circ ? t("Circular component pattern") : t("Linear component pattern"))}</h3><span class="pm-okc"><button class="pm-ok" data-a="ok" title="${esc(t("OK (Enter)"))}" aria-label="${esc(t("OK (Enter)"))}">✓</button><button class="pm-cancel" data-a="cancel" title="${esc(t("Cancel (Esc)"))}" aria-label="${esc(t("Cancel (Esc)"))}">✕</button></span></div>`
      + `<fieldset class="pm-group"><legend>${esc(t("Pattern type"))}</legend><div class="pm-mates"><button class="btn small${circ ? "" : " on"}" data-pk="linear" aria-pressed="${!circ}">${esc(t("Linear"))}</button><button class="btn small${circ ? " on" : ""}" data-pk="circular" aria-pressed="${circ}">${esc(t("Circular"))}</button></div></fieldset>`
      + `<fieldset class="pm-group"><legend>${esc(circ ? t("Axis") : t("Direction"))}</legend><div class="pm-field"><span>${esc(circ ? t("Axis") : t("Direction"))}</span><button class="pm-box${p.focus === "dir" ? " focus" : ""}" data-focus="dir" translate="no">${esc(dirText)}</button></div>`
      + `<p class="pm-help muted">${esc(circ ? t("Click a round face or edge, or a straight edge: the pattern turns about its axis.") : t("Click a straight edge, a flat face (along its normal) or a round face (along its axis)."))}</p>`
      + `<label class="pm-field pm-check"><input type="checkbox" data-a="flip"${p.flip ? " checked" : ""} /> ${esc(t("Reverse direction"))}</label>`
      + (circ ? num("spacing", p.equal ? t("Total angle") : t("Angle"), (p.spacing * 180) / Math.PI, "°") + `<label class="pm-field pm-check"><input type="checkbox" data-a="equal"${p.equal ? " checked" : ""} /> ${esc(t("Equal spacing"))}</label>` : num("spacing", t("Spacing"), p.spacing, "mm"))
      + num("count", t("Instances"), p.count, "").replace('inputmode="decimal"', 'inputmode="numeric" data-min="2" data-max="500"') + `</fieldset>`
      + `<fieldset class="pm-group"><legend>${esc(t("Components to pattern"))}</legend><div class="pm-field"><span>${esc(t("Seeds"))}</span><button class="pm-box${p.focus === "seeds" ? " focus" : ""}" data-focus="seeds" translate="no">${esc(seeds)}</button></div></fieldset>`;
    pm.querySelector("[data-a=ok]")!.addEventListener("click", () => this.okPattern());
    pm.querySelector("[data-a=cancel]")!.addEventListener("click", () => this.closeTools());
    pm.querySelectorAll<HTMLElement>("[data-focus]").forEach(b => b.addEventListener("click", () => { p.focus = b.dataset.focus as "seeds" | "dir"; this.renderPanel(); }));
    const redraw = () => { this.drawPicks(); this.drawPatternPreview(); this.renderPanel(); };
    const dirBox = pm.querySelector<HTMLElement>("[data-focus=dir]"), seedBox = pm.querySelector<HTMLElement>("[data-focus=seeds]");
    if (dirBox) wireClearBox(dirBox, { key: "dir", name: circ ? t("Axis") : t("Direction"), filled: !!p.dir, clear: () => { p.dir = null; p.focus = "dir"; redraw(); }, pick: () => { p.focus = "dir"; this.renderPanel(); } });
    if (seedBox) wireClearBox(seedBox, {
      key: "seeds", name: t("Seeds"), filled: p.seeds.length > 0,
      clear: () => { p.seeds = []; p.focus = "seeds"; redraw(); },
      items: p.seeds.map(id => ({ name: this.comp(id)?.name ?? "?", remove: () => { p.seeds = p.seeds.filter(s => s !== id); redraw(); } })),
      pick: () => { p.focus = "seeds"; this.renderPanel(); },
    });
    pm.querySelectorAll<HTMLElement>("[data-pk]").forEach(b => b.addEventListener("click", () => {
      const k = b.dataset.pk as "linear" | "circular";
      if (k === p.kind) return;
      p.kind = k;
      if (k === "circular") { p.spacing = 2 * Math.PI; p.equal = true; p.count = 4; if (p.dir && this.worldGeo(p.dir)?.k !== "axis") p.dir = null; }
      else { p.spacing = 20; delete p.equal; }
      this.drawPicks();
      this.drawPatternPreview();
      this.renderPanel();
    }));
    pm.querySelector<HTMLInputElement>("[data-a=flip]")!.addEventListener("change", e => { p.flip = (e.target as HTMLInputElement).checked; this.drawPatternPreview(); });
    pm.querySelector<HTMLInputElement>("[data-a=equal]")?.addEventListener("change", e => { p.equal = (e.target as HTMLInputElement).checked; p.spacing = p.equal ? 2 * Math.PI : Math.PI / 2; this.drawPatternPreview(); this.renderPanel(); });
    pm.querySelectorAll<HTMLInputElement>("[data-pn]").forEach(i => i.addEventListener("change", () => {
      const v = Number(i.value.replace(",", "."));
      if (!Number.isFinite(v) || v <= 0) { i.setAttribute("aria-invalid", "true"); return; }
      if (i.dataset.pn === "count") p.count = Math.max(2, Math.min(500, Math.round(v)));
      else p.spacing = circ ? (v * Math.PI) / 180 : v;
      this.drawPatternPreview();
    }));
  }

  startExplode(edit?: ExplodeView) {
    if (!this.doc) return;
    this.closeTools();
    const n = (this.doc.explodes?.length ?? 0) + 1;
    this.exploding = edit ? { edit: edit.id, name: edit.name, steps: edit.steps.map(s => ({ ...s, comps: [...s.comps] })), sel: [], axis: "z", dist: 20, lines: edit.lines } : { name: `Exploded${n}`, steps: [], sel: [], axis: "z", dist: Math.round(Math.max(10, this.host.viewer.modelSize * 0.3)) };
    this.renderAll();
    this.applyExplode();
  }

  private pickExplode(x: number, y: number) {
    const ex = this.exploding, hit = this.host.partAt(x, y);
    if (!ex || !hit) return;
    if (ex.picking) {
      const eh = this.host.edgeAt?.(x, y) ?? null, name = eh && eh.end === undefined ? this.edgeRefName(eh) : null;
      const ref = name ? { comp: this.shownIds[eh!.idx], face: name } : { comp: this.shownIds[hit.idx], face: this.faceNames[hit.idx]?.[hit.face] ?? "" };
      const g = this.worldGeo(ref), d = g?.k === "plane" ? g.n : g?.k === "axis" ? g.d : null;
      if (!d) { toast(t("Pick a flat or round face, or a straight or round edge."), true); return; }
      ex.vec = d.map(v => (Math.abs(v) < 1e-9 ? 0 : v)) as V3;
      ex.picking = false;
      this.applyExplode();
      this.renderPanel();
      return;
    }
    const id = this.shownIds[hit.idx];
    if (!id) return;
    ex.sel = ex.sel.includes(id) ? ex.sel.filter(s => s !== id) : [...ex.sel, id];
    this.drawPicks();
    this.renderPanel();
  }

  /** The direction of the step being made: one of the axes, or the picked edge's or face's. */
  private explodeDir(): V3 {
    const ex = this.exploding!;
    return ex.axis.endsWith("pick") ? ((ex.vec ?? [0, 0, 1]).map(v => (ex.axis === "-pick" ? -v : v)) as V3) : this.axisVec(ex.axis);
  }

  private axisVec(a: string): V3 { const s = a.startsWith("-") ? -1 : 1, k = a.replace("-", ""); return [k === "x" ? s : 0, k === "y" ? s : 0, k === "z" ? s : 0]; }

  /** Moves the shown components to the exploded positions (the view being edited, else the shown one), animated. */
  private applyExplode(animate = false) {
    const doc = this.doc;
    if (!doc) return;
    const view = this.exploding ? { id: "", name: "", lines: this.exploding.lines, steps: [...this.exploding.steps, ...(this.exploding.sel.length ? [{ comps: this.exploding.sel, dir: this.explodeDir(), dist: this.exploding.dist }] : [])] } : doc.explodes?.find(v => v.id === this.exploded);
    const off = view ? explodeOffsets(view) : new Map<string, V3>();
    const target = view ? 1 : 0;
    const draw = (k: number) => {
      this.explodeT = k;
      const tfs: Record<string, Tf> = {};
      for (const id of this.shownIds) {
        const base = this.anyComp(id)?.tf ?? this.shownTf[id], o = off.get(id) ?? [0, 0, 0];
        if (base) tfs[id] = compose(translation([o[0] * k, o[1] * k, o[2] * k]), base);
      }
      this.previewTfs(tfs);
      this.drawExplodeLines(view?.lines ? off : null, k);
    };
    cancelAnimationFrame(this.explodeAnim);
    if (!animate) { draw(target); return; }
    const from = this.explodeT, t0 = performance.now(), ms = 500;
    if (!view) { const last = this.lastOffsets; if (last) for (const [k, v] of last) off.set(k, v); }
    const step = () => {
      const u = Math.min(1, (performance.now() - t0) / ms), e = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
      draw(view ? from + (1 - from) * e : from * (1 - e));
      if (u < 1) this.explodeAnim = requestAnimationFrame(step);
    };
    step();
    if (view) this.lastOffsets = off;
  }
  private lastOffsets: Map<string, V3> | null = null;

  /** Dashed lines from each moved component's centre where it is assembled to where the view moves it, `k` of the way. */
  private drawExplodeLines(off: Map<string, V3> | null, k: number) {
    const g = this.explodeLines, v = this.host.viewer;
    for (const c of [...g.children]) { g.remove(c); const l = c as THREE.Line; l.geometry?.dispose(); (l.material as THREE.Material)?.dispose(); }
    if (off && k > 1e-6) {
      const pts: THREE.Vector3[] = [];
      this.shownIds.forEach((id, i) => {
        const o = off.get(id), part = v.parts[i];
        if (!o || !part || !part.group.visible || Math.hypot(o[0], o[1], o[2]) < 1e-9) return;
        const d = part.data;
        part.group.updateMatrixWorld(true);
        const c1 = v.toWorld(part, [(d.bboxMin[0] + d.bboxMax[0]) / 2, (d.bboxMin[1] + d.bboxMax[1]) / 2, (d.bboxMin[2] + d.bboxMax[2]) / 2]);
        pts.push(c1.clone().sub(new THREE.Vector3(o[0] * k, o[1] * k, o[2] * k)), c1.clone());
      });
      if (pts.length) {
        const dash = Math.max(v.modelSize * 0.015, 1e-3);
        const line = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: 0xe8590c, dashSize: dash, gapSize: dash * 0.6, depthTest: false, transparent: true }));
        line.computeLineDistances();
        line.renderOrder = 999;
        line.userData.explodeLines = pts.length / 2;
        g.add(line);
      }
    }
    v.invalidate();
  }

  /** Turns the explode lines of a saved exploded view on or off (one undo step). */
  setExplodeLines(id: string, on: boolean) {
    this.change(d => { const x = d.explodes?.find(v => v.id === id); if (!x) return; if (on) x.lines = true; else delete x.lines; });
    if (this.exploded === id) queueMicrotask(() => this.applyExplode());
  }

  toggleExplode(id: string) {
    this.exploded = this.exploded === id ? null : id;
    this.applyExplode(true);
    this.renderTree();
  }

  okExplode() {
    const ex = this.exploding;
    if (!ex || !this.doc) return;
    if (ex.sel.length) { ex.steps.push({ comps: ex.sel, dir: this.explodeDir(), dist: ex.dist }); ex.sel = []; }
    if (!ex.steps.length) { this.closeTools(); return; }
    const view: ExplodeView = { id: ex.edit ?? uid("x_"), name: ex.name, steps: ex.steps, ...(ex.lines ? { lines: true } : {}) };
    this.exploding = null;
    this.clearPicks();
    this.exploded = view.id;
    this.change(d => { d.explodes ??= []; const i = d.explodes.findIndex(v => v.id === view.id); if (i >= 0) d.explodes[i] = view; else d.explodes.push(view); });
    this.applyExplode();
  }

  deleteExplode(id: string) {
    if (this.exploded === id) { this.exploded = null; this.applyExplode(); }
    this.change(d => { d.explodes = (d.explodes ?? []).filter(v => v.id !== id); if (!d.explodes.length) delete d.explodes; });
  }

  private renderExplodePanel() {
    const pm = $("#asm-pm"), ex = this.exploding!;
    pm.hidden = false;
    pm.dataset.id = "explode";
    const name = (id: string) => this.anyComp(id)?.name ?? "?";
    const AX: [string, string][] = [["x", "X"], ["y", "Y"], ["z", "Z"], ["-x", "−X"], ["-y", "−Y"], ["-z", "−Z"]];
    const dirName = (d: V3) => AX.find(([k]) => { const v = this.axisVec(k); return v[0] === d[0] && v[1] === d[1] && v[2] === d[2]; })?.[1] ?? d.map(v => v.toFixed(2)).join(", ");
    const steps = ex.steps.map((s, i) => `<div class="pm-field"><span>${esc(t("Step {n}", { n: i + 1 }))}</span><span class="pm-in" translate="no">${esc(s.comps.map(name).join(", "))} · ${esc(dirName(s.dir))} ${esc(String(s.dist))} mm<button class="icon" data-delstep="${i}" title="${esc(t("Delete step"))}" aria-label="${esc(t("Delete step"))}">✕</button></span></div>`).join("");
    pm.innerHTML = `<div class="pm-head pm-top"><h3>${esc(t("Explode"))}</h3><span class="pm-okc"><button class="pm-ok" data-a="ok" title="${esc(t("OK (Enter)"))}" aria-label="${esc(t("OK (Enter)"))}">✓</button><button class="pm-cancel" data-a="cancel" title="${esc(t("Cancel (Esc)"))}" aria-label="${esc(t("Cancel (Esc)"))}">✕</button></span></div>`
      + `<fieldset class="pm-group"><legend>${esc(t("Explode steps"))}</legend>${steps || `<p class="pm-help muted">${esc(t("No steps yet."))}</p>`}<button class="btn small" data-a="auto">${esc(t("Auto explode"))}</button></fieldset>`
      + `<fieldset class="pm-group"><legend>${esc(t("Add step"))}</legend><div class="pm-field"><span>${esc(t("Components"))}</span><button class="pm-box focus" data-exsel translate="no">${esc(ex.sel.map(name).join(", ") || t("Click components in the view"))}</button></div>`
      + `<label class="pm-field"><span>${esc(t("Direction"))}</span><select data-a="axis">${AX.map(([k, l]) => `<option value="${k}"${ex.axis === k ? " selected" : ""}>${l}</option>`).join("")}<option value="pick"${ex.axis === "pick" ? " selected" : ""}>${esc(t("Face or edge"))}</option><option value="-pick"${ex.axis === "-pick" ? " selected" : ""}>${esc(`−${t("Face or edge")}`)}</option></select></label>`
      + (ex.axis.endsWith("pick") ? `<div class="pm-field"><span>${esc(t("Reference"))}</span><button class="pm-box${ex.picking ? " focus" : ""}" data-a="expick">${esc(ex.vec ? dirName(ex.vec) : t("Click a face or edge"))}</button></div>` : "")
      + `<label class="pm-field"><span>${esc(t("Distance"))}</span><span class="pm-in"><input type="text" inputmode="decimal" data-a="dist" value="${esc(String(ex.dist))}" spellcheck="false" /><span class="muted">mm</span></span></label>`
      + `<button class="btn small" data-a="add"${ex.sel.length ? "" : " disabled"}>${esc(t("Add step"))}</button></fieldset>`
      + `<fieldset class="pm-group"><legend>${esc(t("Options"))}</legend><label class="pm-field pm-check"><input type="checkbox" data-a="lines"${ex.lines ? " checked" : ""} /> ${esc(t("Explode lines"))}</label></fieldset>`;
    pm.querySelector("[data-a=ok]")!.addEventListener("click", () => this.okExplode());
    pm.querySelector("[data-a=cancel]")!.addEventListener("click", () => this.closeTools());
    pm.querySelector("[data-a=auto]")!.addEventListener("click", () => {
      const comps = this.shownIds.map((id, i) => { const d = this.host.viewer.parts[i].data, c = this.anyComp(id); const ctr: V3 = [(d.bboxMin[0] + d.bboxMax[0]) / 2, (d.bboxMin[1] + d.bboxMax[1]) / 2, (d.bboxMin[2] + d.bboxMax[2]) / 2]; return { id, centre: ctr, fixed: !!c?.fixed && !this.expanded?.instances.has(id) }; });
      ex.steps = autoExplode(comps, this.host.viewer.modelSize);
      this.applyExplode();
      this.renderPanel();
    });
    const selBox = pm.querySelector<HTMLElement>("[data-exsel]");
    if (selBox) wireClearBox(selBox, {
      key: "exsel", name: t("Components"), filled: ex.sel.length > 0, pick: null,
      clear: () => { ex.sel = []; this.drawPicks(); this.renderPanel(); },
      items: ex.sel.map(id => ({ name: name(id), remove: () => { ex.sel = ex.sel.filter(s => s !== id); this.drawPicks(); this.renderPanel(); } })),
    });
    pm.querySelector("[data-a=add]")!.addEventListener("click", () => { ex.steps.push({ comps: ex.sel, dir: this.axisVec(ex.axis), dist: ex.dist }); ex.sel = []; this.drawPicks(); this.applyExplode(); this.renderPanel(); });
    pm.querySelector<HTMLInputElement>("[data-a=lines]")!.addEventListener("change", e => { ex.lines = (e.target as HTMLInputElement).checked; this.applyExplode(); });
    pm.querySelector<HTMLSelectElement>("[data-a=axis]")!.addEventListener("change", e => { ex.axis = (e.target as HTMLSelectElement).value; ex.picking = ex.axis.endsWith("pick") && !ex.vec; this.applyExplode(); this.renderPanel(); });
    pm.querySelector("[data-a=expick]")?.addEventListener("click", () => { ex.picking = !ex.picking; this.renderPanel(); });
    const di = pm.querySelector<HTMLInputElement>("[data-a=dist]")!;
    di.addEventListener("change", () => { const v = Number(di.value.replace(",", ".")); if (!Number.isFinite(v)) { di.setAttribute("aria-invalid", "true"); return; } ex.dist = v; this.applyExplode(); });
    pm.querySelectorAll<HTMLElement>("[data-delstep]").forEach(b => b.addEventListener("click", () => { ex.steps.splice(Number(b.dataset.delstep), 1); this.applyExplode(); this.renderPanel(); }));
  }

  // ---------- mates (FR-MATE-003/008) ----------

  /** Records each part's face geometry in part coordinates from the first shown instance. */
  private learn(doc: AsmDoc, parts: { id: string; data: PartData; faces: string[]; oldEdges?: CtxEdgeSeen[]; planes?: Record<string, Frame>; bodies?: OwnBody[] }[]) {
    this.faceNames = parts.map(p => p.faces);
    this.ownBodies.clear();
    this.partBodies.clear();
    this.shownTf = {};
    this.builtTf = {};
    for (const c of this.doc?.components ?? []) this.builtTf[c.id] = c.tf.slice();
    const seen = new Set<string>();
    // Parts with an edge that an in-context part converted (only those are worth keeping edges for).
    const edgeParts = ctxEdgeParts(this.doc ?? doc, doc);
    for (const p of parts) {
      const c = doc.components.find(x => x.id === p.id);
      if (!c) continue;
      this.shownTf[c.id] = c.tf.slice();
      if (p.bodies) { this.ownBodies.set(p.id, p.bodies); this.partBodies.set(c.part, p.bodies); }
      const again = seen.has(c.part);
      seen.add(c.part);
      const inv = invert(c.tf), m = again ? this.geo.get(c.part) ?? new Map<string, Geo>() : new Map<string, Geo>();
      // Faces, edges, vertices and the part's origin (FR-MATE-001), in part coordinates.
      for (const [name, g] of partRefs(p.data, p.faces, q => applyPoint(inv, q), q => applyDir(inv, q))) if (!(again && m.has(name))) m.set(name, g);
      // The part's reference planes (FR-ASM-044).
      for (const [fid, f] of Object.entries(p.planes ?? {})) m.set(`@pl:${fid}`, { k: "plane", p: f.o, n: f.n });
      // Paths (FR-MMT-004) only for the mates that use them: built from the edges each time.
      for (const r of [...(doc.mates ?? []).flatMap(x => [x.a, x.b]), this.mating?.a, this.mating?.b]) {
        if (!r || refKind(r.face) !== "path" || m.has(r.face) || this.anyCompIn(doc, r.comp)?.part !== c.part) continue;
        const g = pathGeo(p.data, p.faces, r.face, q => applyPoint(inv, q));
        if (g) m.set(r.face, g);
      }
      // Cam profiles (FR-MMT-005) the same way: the side faces read again on each build.
      for (const r of [...(doc.mates ?? []).flatMap(x => [x.a, x.b]), this.mating?.a, this.mating?.b]) {
        if (!r || refKind(r.face) !== "cam" || m.has(r.face) || this.anyCompIn(doc, r.comp)?.part !== c.part) continue;
        const cam = camGeoOf(p.data, p.faces, r.face, q => applyPoint(inv, q));
        if (cam) m.set(r.face, { k: "cam", cam, p: cam.o });
      }
      if (!again && edgeParts.has(c.part)) {
        const list: CtxEdgeSeen[] = [];
        for (const e of p.data.edges) {
          const a = p.faces[e.faces[0]], b = p.faces[e.faces[1]];
          if (!a || !b) continue;
          list.push({ faces: [a, b], geo: moveEdgeGeo(e, q => applyPoint(inv, q), q => applyDir(inv, q)) });
        }
        // Edges of an older part's faces from before they were joined: what was converted from one still follows it.
        if (p.oldEdges) list.push(...p.oldEdges);
        this.edgeGeo.set(c.part, list);
      }
      if (!again) this.followRefs(c.part, this.geo.get(c.part), m, p.data);
      this.geo.set(c.part, m);
      if (again) continue;
      this.holeInfo.set(c.part, partHoles(p.data, p.faces, q => applyPoint(inv, q), q => applyDir(inv, q)));
      this.volumes.set(c.part, p.data.volume);
      const b0 = p.data.bboxMin, b1 = p.data.bboxMax;
      this.centres.set(c.part, applyPoint(inv, [(b0[0] + b1[0]) / 2, (b0[1] + b1[1]) / 2, (b0[2] + b1[2]) / 2]));
    }
  }

  /**
   * Mates keep their faces through a part edit (exam #84, references stress test): a face, edge or vertex whose
   * name went away is followed to the one of the same kind nearest to where it was (`mateRefind.ts`). Where
   * each reference is noted on the document; that alone does not make a saved document unsaved.
   */
  private followRefs(part: string, prev: Map<string, Geo> | undefined, now: Map<string, Geo>, data: PartData) {
    const doc = this.doc;
    if (!doc?.mates?.length) return;
    const comps = new Set([...doc.components, ...(this.expanded?.doc.components ?? [])].filter(x => x.part === part).map(x => x.id));
    if (!comps.size) return;
    const clean = !this.dirty;
    const b0 = data.bboxMin, b1 = data.bboxMax;
    const r = followMateRefs(doc, comps, now, Math.max(1, Math.hypot(b1[0] - b0[0], b1[1] - b0[1], b1[2] - b0[2])), prev);
    if (r.found.length) {
      this.refound.push(...r.found);
      queueMicrotask(() => {
        if (!this.refound.length) return;
        toast(t("Mates found their faces again: {names}", { names: [...new Set(this.refound)].join(", ") }));
        this.refound = [];
        this.renderAll();
      });
    } else if (r.noted && clean) this.savedAt = snap(doc);
  }
  private refound: string[] = [];

  private size() { return Math.max(10, this.host.viewer.parts.length ? this.host.viewer.modelSize : 100); }
  private solveDoc(doc0: AsmDoc, extra: Mate[] = [], start0?: Record<string, Tf>, dof = true, held?: Record<string, Tf>) {
    // Flexible sub-assemblies (FR-ASM-006) put their own components and mates into the solve.
    const doc = solveView(doc0);
    let start = start0;
    if (start0 && doc !== doc0) {
      start = { ...start0 };
      for (const c of doc0.components) {
        if (!c.flexible || !start0[c.id]) continue;
        const move = compose(start0[c.id], invert(c.tf));
        for (const x of doc.components) if (x.id.startsWith(`${c.id}/`) && !start[x.id]) start[x.id] = compose(move, x.tf);
      }
    }
    return solveAsm({ doc, extra, start, geo: this.partGeo, faces: part => [...(this.geo.get(part) ?? [])].filter(([k]) => refKind(k) === "face").map(([, g]) => g), centre: part => this.centres.get(part) ?? [0, 0, 0], size: this.size(), dof, held }, d => new Map(this.placedCopies(d).map(c => [c.id, c])));
  }

  /** The components the patterns and mirrors of `d` add, where they stand, parts inside a sub-assembly's copy included. */
  private placedCopies(d: AsmDoc): Component[] {
    const e = expandPatterns(d, this.refsIn(d));
    return flattenSubs({ ...e.doc, components: e.doc.components.filter(c => e.instances.has(c.id)) }).components;
  }

  /** Whether a mate holds top-level component `id`: itself, something inside it, or a plane that stands on it. */
  private mateOn(m: Mate, id: string) { return [m.a, m.b, m.c, m.d].some(r => !!r && (topOf(r.comp) === id || this.refHome(r) === id)); }

  /** Solves a changed document's mates into its transforms; when they conflict nothing moves. */
  private applySolve(d: AsmDoc) {
    if (!needsSolve(d)) { this.solved = null; return; }
    const r = this.solveDoc(d);
    this.solved = r;
    if (r.ok) applySolved(d, r.tfs);
  }

  /** Alt-drag drop (FR-MATE-007): a cylinder on a cylinder makes a concentric mate, a flat face on a flat face a coincident one. */
  private inferMate(grab: MateRef, ray: THREE.Ray, dropped: Record<string, Tf>): boolean {
    if (!this.doc) return false;
    const v = this.host.viewer, rc = new THREE.Raycaster(ray.origin, ray.direction);
    let best: { i: number; face: string; dist: number } | null = null;
    v.parts.forEach((p, i) => {
      if (topOf(this.shownIds[i]) === grab.comp || !p.mesh.visible || !this.comp(this.shownIds[i])) return;
      p.mesh.updateWorldMatrix(true, false);
      const h = rc.intersectObject(p.mesh, false)[0];
      if (!h || h.faceIndex == null || (best && h.distance >= best.dist)) return;
      const j = p.data.faces.findIndex(f => h.faceIndex! >= f.triStart && h.faceIndex! < f.triStart + f.triCount), face = this.faceNames[i]?.[j];
      if (face) best = { i, face, dist: h.distance };
    });
    const hit = best as { i: number; face: string; dist: number } | null;
    if (!hit) return false;
    const target: MateRef = { comp: this.shownIds[hit.i], face: hit.face };
    const ga = this.worldGeo(target), gb = this.worldGeo(grab);
    if (!ga || !gb || ga.k !== gb.k) return false;
    const type: MateType = ga.k === "axis" ? "concentric" : "coincident";
    const mate: Mate = { id: uid("m_"), name: mateName(this.doc.mates ?? [], type), type, a: target, b: grab, ...(type === "coincident" ? { align: "anti" as const } : {}) };
    const start = { ...dropped };
    const r = this.solveDoc(this.doc, [mate], start);
    if (!r.ok) { toast(t("This mate cannot be solved with the others: the assembly would be over-defined."), true); return false; }
    this.change(d => { d.mates ??= []; d.mates.push(mate); applySolved(d, r.tfs); });
    toast(t("{name} added.", { name: mate.name }));
    return true;
  }

  /**
   * Pairs of shown parts ("i:j", i < j) whose meshes intersect where they are shown now; only pairs with a part in `only`
   * when given. `deep`: only parts that enter one another (motion interference), not ones that touch; a collision drag
   * stops at the first touch.
   */
  private clashes(only?: Set<number>, deep = false, memo?: Map<string, boolean>): Set<string> {
    const parts = this.host.viewer.parts, out = new Set<string>();
    const boxes = parts.map(p => { p.mesh.updateWorldMatrix(true, false); p.mesh.geometry.boundingBox ?? p.mesh.geometry.computeBoundingBox(); return p.mesh.visible ? p.mesh.geometry.boundingBox!.clone().applyMatrix4(p.mesh.matrixWorld) : null; });
    const m = new THREE.Matrix4();
    // Each part's size: a clash must go deeper than the meshes' own error (a pin turning in a bore of its size crosses
    // it by a chord's sag, up to about 1e-3 of the part's size at the import's quality).
    const size = boxes.map(b => (b ? b.min.distanceTo(b.max) : 0));
    for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
      if (only && !only.has(i) && !only.has(j)) continue;
      // Parts of one sub-assembly move together and never collide with each other.
      if (topOf(this.shownIds[i]) === topOf(this.shownIds[j])) continue;
      const a = boxes[i], b = boxes[j];
      if (!a || !b || !a.intersectsBox(b)) continue;
      const bvh = parts[i].mesh.geometry.boundsTree, other = parts[j].mesh.geometry.boundsTree;
      if (!bvh || !other) continue;
      m.copy(parts[i].mesh.matrixWorld).invert().multiply(parts[j].mesh.matrixWorld);
      // Parts that only touch (a face mated onto a face) are not a clash: their triangles meet without entering.
      if (!deep) { if (bvh.intersectsGeometry(parts[j].mesh.geometry, m)) out.add(`${i}:${j}`); continue; }
      // Over a study a pair keeps one relative placement for many frames (parts turning together): one answer each.
      const key = memo ? `${i}:${j}:${m.elements.map(v => Math.round(v * 1e5)).join(",")}` : "";
      let hit = memo?.get(key);
      if (hit === undefined) {
        // Meshes whose triangles never meet cannot enter one another; that test stops at the first meeting pair.
        hit = bvh.intersectsGeometry(parts[j].mesh.geometry, m) && penetrates(bvh, other, m, Math.max(0.005, 1e-3 * (size[i] + size[j])));
        memo?.set(key, hit);
      }
      if (hit) out.add(`${i}:${j}`);
    }
    return out;
  }

  /** Whether the shown parts at these transforms enter one another (pairs already touching when the drag began do not count). */
  private wouldClash(tfs: Record<string, Tf>, touching: Set<string>) {
    this.previewTfs(tfs);
    const moved = new Set<number>();
    this.shownIds.forEach((id, i) => { const c = this.comp(topOf(id)); if (c && tfs[c.id] && tfs[c.id].some((v, k) => Math.abs(v - c.tf[k]) > 1e-12)) moved.add(i); });
    if (!moved.size) return false;
    for (const k of this.clashes(moved)) if (!touching.has(k)) return true;
    return false;
  }

  /** Moves the shown meshes to these transforms without a rebuild (drag and mate previews). */
  private previewTfs(tfs: Record<string, Tf>) {
    const v = this.host.viewer;
    this.shownIds.forEach((id, i) => {
      const part = v.parts[i], t0 = this.shownTf[id], top = topOf(id);
      let M: Tf | null = null;
      if (tfs[id] && t0) M = compose(tfs[id], invert(t0));
      else if (top !== id && tfs[top] && this.builtTf[top]) M = compose(tfs[top], invert(this.builtTf[top]));
      if (!part || !M) return;
      new THREE.Matrix4().set(M[0], M[1], M[2], M[3], M[4], M[5], M[6], M[7], M[8], M[9], M[10], M[11], 0, 0, 0, 1).decompose(part.group.position, part.group.quaternion, part.group.scale);
    });
    if (this.doc?.planes?.length) this.planes.draw(tfs);
    v.invalidate();
  }

  /** The distance or angle mate whose value shows in the view: the selected mate row, while no tool is open (FR-MATE). */
  private valueMate(): Mate | null {
    const m = this.selected ? this.doc?.mates?.find(x => x.id === this.selected) : undefined;
    if (!m || m.suppressed || this.mating || (m.type !== "distance" && m.type !== "angle")) return null;
    return m;
  }

  private mateLabel: HTMLButtonElement | null = null;

  /** Puts the selected distance/angle mate's value on the model; a double-click on it edits the value in place. */
  private syncMateValue() {
    const m = this.valueMate();
    if (!m) { this.mateLabel?.remove(); this.mateLabel = null; return; }
    let el = this.mateLabel;
    if (!el) {
      el = document.createElement("button");
      el.type = "button";
      el.className = "mc-fdim asm-mval";
      el.addEventListener("dblclick", e => { e.stopPropagation(); this.editMateValue(); });
      el.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === "F2") { e.preventDefault(); this.editMateValue(); } });
      this.host.vp.appendChild(el);
      this.mateLabel = el;
    }
    const deg = m.type === "angle", v = this.mateShown(m);
    el.dataset.mate = m.id;
    el.textContent = `${v}${deg ? "°" : " mm"}`;
    el.title = t("{name}: double-click to change the value", { name: m.name });
    el.setAttribute("aria-label", el.title);
    this.placeMateValue();
  }

  /** The mate's value as shown: mm, or degrees for an angle. */
  private mateShown(m: Mate): number {
    const deg = m.type === "angle";
    return Math.round((deg ? ((m.value ?? 0) * 180) / Math.PI : m.value ?? 0) * 1e6) / 1e6;
  }

  /** Places the value label between the mate's two references, on screen. */
  private placeMateValue() {
    const el = this.mateLabel, m = el && this.valueMate();
    if (!el || !m) return;
    const pts = [m.a, m.b].map(r => this.worldGeo(r)).filter((g): g is Geo => !!g).map(g => g.p);
    if (!pts.length) { el.hidden = true; return; }
    const v = this.host.viewer, cr = v.renderer.domElement.getBoundingClientRect(), vr = this.host.vp.getBoundingClientRect();
    const q = new THREE.Vector3(0, 0, 0);
    for (const p of pts) q.add(new THREE.Vector3(...p));
    q.multiplyScalar(1 / pts.length).project(v.camera);
    el.hidden = q.z < -1 || q.z > 1;
    el.style.left = `${cr.left - vr.left + ((q.x + 1) / 2) * cr.width}px`;
    el.style.top = `${cr.top - vr.top + ((1 - q.y) / 2) * cr.height}px`;
  }

  /** Modify box on the mate's value: the assembly moves with ✓ as one undo step; a value the mates cannot reach is refused. */
  private editMateValue() {
    const m = this.valueMate(), el = this.mateLabel;
    if (!m || !el || !this.doc) return;
    const deg = m.type === "angle", r = el.getBoundingClientRect();
    new ModifyBox({
      at: { x: r.right, y: r.top + r.height / 2 },
      title: m.name,
      value: String(this.mateShown(m)),
      incKey: deg ? "mate-angle" : "mate-dist",
      accept: text => {
        const n = Number(text.trim().replace(",", ".").replace(/\s*(mm|°|deg)$/i, ""));
        if (!Number.isFinite(n) || (!deg && n < 0)) { toast(t(deg ? "Type an angle in degrees." : "Type a distance of 0 mm or more."), "warn"); return false; }
        const value = deg ? (n * Math.PI) / 180 : n, doc = this.doc!;
        const others = { ...doc, mates: (doc.mates ?? []).filter(x => x.id !== m.id) };
        const res = this.solveMate(others, { ...m, value });
        if (!res.ok) { toast(t("The mates cannot reach {value}: nothing moved.", { value: `${n}${deg ? "°" : " mm"}` }), "warn"); return false; }
        this.change(d => { const x = d.mates?.find(y => y.id === m.id); if (x) x.value = value; applySolved(d, res.tfs); });
        return true;
      },
      cancel: () => {},
    });
  }

  private worldGeo(ref: MateRef): Geo | null {
    return this.planes.world(ref);
  }

  /** The assembly's planes: drawn, picked, and the Plane command (FR-ASM-044). */
  readonly planes: PlaneTool;
  /** The component a reference moves with; a plane of the assembly that stands on one component moves with that one. */
  private refHome(ref: MateRef): string {
    const id = ref.comp === ASM_HOME ? planeIdOf(ref.face) : null;
    if (id) return this.planes.placed().get(id)?.home ?? ASM_HOME;
    // A pattern's copy stays where its pattern puts it; a part inside a rigid sub-assembly moves with the whole of it.
    if (ref.comp.includes("~")) return ASM_HOME;
    const top = topOf(ref.comp);
    return top === ref.comp || this.comp(top)?.flexible ? ref.comp : top;
  }
  /** That component, or the assembly itself standing at its origin. */
  private refComp(ref: MateRef): Pick<Component, "id" | "name" | "tf" | "fixed"> | null {
    const id = this.refHome(ref);
    return id === ASM_HOME ? { id, name: t("Assembly"), tf: IDENTITY, fixed: true } : this.anyComp(id);
  }

  /** The world axis a dragged component may turn about: its side of a concentric, hinge or screw mate. */
  private dragAxis(id: string): { o: V3; u: V3 } | null {
    const c = this.comp(id);
    if (!c || !this.doc) return null;
    for (const m of this.doc.mates ?? []) {
      if (m.suppressed || (m.type !== "concentric" && m.type !== "hinge" && m.type !== "screw")) continue;
      const ref = [m.a, m.b].find(r => this.refHome(r) === id), w = ref && this.worldGeo(ref);
      if (!w || w.k !== "axis") continue;
      const l = Math.hypot(...w.d);
      if (l > 0) return { o: w.p, u: [w.d[0] / l, w.d[1] / l, w.d[2] / l] };
    }
    return null;
  }

  /**
   * Turns a component by `deg` about the axis of its concentric, hinge or screw mate (exam #51). Each step of at most
   * 60° is solved with a lock that holds the component's orientation against a fixed one (as a motion study's motor
   * holds a turn), so the parts coupled to it follow instead of pulling it back, and a screw counts whole turns.
   */
  private turnOnAxis(id: string, deg: number): Record<string, Tf> | null {
    const doc = this.doc, c = this.comp(id), ax = this.dragAxis(id);
    const base = doc?.components.find(x => x.fixed && !x.suppressed && x.id !== id);
    if (!doc || !c || !ax || !base || c.fixed || !Number.isFinite(deg)) return null;
    const n = Math.max(1, Math.ceil(Math.abs(deg) / 60)), step = (deg * Math.PI) / 180 / n;
    let work: AsmDoc = doc, tfs: Record<string, Tf> | null = null;
    for (let k = 0; k < n; k++) {
      const now = work.components.find(x => x.id === id)!.tf, want = compose(rotation(ax.o, ax.u, step), now);
      const lock: Mate = { id: `${id}~turn`, name: "", type: "lock", a: { comp: base.id, face: "" }, b: { comp: id, face: "" }, rel: compose(invert(base.tf), want), keep: "rot" };
      const start: Record<string, Tf> = {};
      for (const x of work.components) start[x.id] = x.id === id ? want : x.tf;
      const r = this.solveDoc(work, [lock], start, false);
      if (!r.ok) return null;
      tfs = r.tfs;
      const got = tfs;
      work = { ...work, components: work.components.map(x => (got[x.id] ? { ...x, tf: got[x.id] } : x)) };
    }
    return tfs;
  }

  private mateLive(id: string) { return (this.doc?.mates ?? []).some(m => !m.suppressed && this.mateOn(m, id)); }

  /** Mate (FR-MATE-003/006): pick two faces, the likely mate type is chosen and previewed. */
  startMate(edit?: Mate) {
    if (!this.doc) return;
    const early = edit ? null : this.earlyPicks();
    this.closeTools();
    this.mating = edit ? { edit: edit.id, a: { ...edit.a }, b: { ...edit.b }, ...(edit.c ? { c: { ...edit.c } } : {}), ...(edit.d ? { d: { ...edit.d } } : {}), type: edit.type, align: this.wayOf(edit), value: edit.value, flip: edit.flip, min: edit.min, max: edit.max, ratio: edit.ratio, pathMode: edit.pathMode, lockRot: edit.lockRot, typeSet: true } : {};
    if (early) {
      const m = this.mating;
      m.early = early.refs;
      const got = this.sortEarly();
      // Their colours show the picks now; the whole components need not be lit as well.
      this.clearPicked();
      if (early.point) {
        const v = this.host.viewer, q = new THREE.Vector3(...early.point).project(v.camera), r = v.renderer.domElement.getBoundingClientRect();
        this.mateAt = [r.left + ((q.x + 1) / 2) * r.width, r.top + ((1 - q.y) / 2) * r.height];
      }
      if (got) this.typeTo(got, false); else this.matePicked();
    }
    this.ctrlFaces = [];
    this.renderAll();
    this.drawPicks();
    this.previewMate();
  }

  /** Puts the picks made before Mate into its selections, as mate type `want` needs them; returns the type they can only mean. */
  private sortEarly(want?: MateType): MateType | undefined {
    const m = this.mating!, refs = m.early ?? [], geos = refs.map(x => this.worldGeo(x));
    const got = geos.every(Boolean) ? arrangePicks(refs.map((x, i) => ({ home: this.refHome(x), g: geos[i]! })), want, (a, b) => (!want || !mateFits(a, b).has(want) ? 0 : typesFor(a, b)[0] === want ? 2 : 1)) : null;
    if (!got) { m.early = undefined; return undefined; }
    const at = (i?: number) => (i === undefined ? undefined : { ...refs[i] });
    m.a = at(got.a); m.b = at(got.b); m.c = at(got.c); m.d = at(got.d);
    return got.type;
  }

  cancelMate() {
    this.removeMateBar();
    if (!this.mating) return;
    this.mating = null;
    this.clearPicks();
    this.previewTfs(this.shownTf);
    this.renderAll();
  }

  /**
   * Solves with one more mate; when that fails from where the parts stand, tries again with a component of the mate
   * turned about its own axes (the mates' cylinders, else the world axes through its centre) by 90°, 180° and 270°,
   * because the solver only finds the nearest solution: a mate made half a turn away is not over-defined (exam #63).
   */
  private solveMate(doc: AsmDoc, mate: Mate): SolveResult {
    const over = this.turnedOver(doc, mate);
    if (over?.ok) return over;
    const r = this.solveDoc(doc, [mate]);
    if (r.ok || r.missing.includes(mate.id)) return r;
    const t0 = performance.now();
    for (const id of new Set([this.refHome(mate.b), this.refHome(mate.a)])) {
      const c = doc.components.find(x => x.id === id);
      if (!c || c.fixed) continue;
      const axes: { o: V3; u: V3 }[] = [];
      for (const x of [...(doc.mates ?? []), mate]) {
        if (x.suppressed) continue;
        for (const ref of [x.a, x.b]) { const g = this.refHome(ref) === id ? this.worldGeo(ref) : null; if (g?.k === "axis" && !axes.some(q => Math.abs(new THREE.Vector3(...q.u).dot(new THREE.Vector3(...g.d))) > 0.999 && new THREE.Vector3(...g.p).sub(new THREE.Vector3(...q.o)).cross(new THREE.Vector3(...q.u)).length() < 1e-6)) axes.push({ o: g.p, u: g.d }); }
      }
      if (!axes.length) { const o = applyPoint(c.tf, this.centres.get(c.part) ?? [0, 0, 0]); axes.push({ o, u: [0, 0, 1] }, { o, u: [1, 0, 0] }, { o, u: [0, 1, 0] }); }
      for (const ax of axes) for (const deg of [180, 90, 270]) {
        if (performance.now() - t0 > 4000) return r;
        const start: Record<string, Tf> = { [id]: compose(rotation(ax.o, ax.u, (deg * Math.PI) / 180), c.tf) };
        for (const x of doc.components) start[x.id] ??= x.tf;
        const rr = this.solveDoc(doc, [mate], start);
        if (rr.ok) return rr;
      }
    }
    return r;
  }

  /**
   * A mate that asks a component to turn right over: half a turn about one of the assembly's axes, so its sides stay
   * square to the others. From where it stands the solver sees no slope and leaves on a chance axis, which set the part
   * askew. Null when nothing has to turn over.
   */
  private turnedOver(doc: AsmDoc, mate: Mate): SolveResult | null {
    const c = mate.type === "hinge" && !!mate.c && !!mate.d, ra = c ? mate.c! : mate.a, rb = c ? mate.d! : mate.b;
    const ga = this.worldGeo(ra), gb = this.worldGeo(rb), k = ga && gb ? alignField(mate.type, ga, gb) : null, way = k && (mate[k] ?? (k === "align" && mate.type !== "distance" ? "anti" : undefined));
    if (!ga || !gb || !way || mate.type === "tangent") return null;
    const da = dirOf(ga), db = dirOf(gb), cos = da[0] * db[0] + da[1] * db[1] + da[2] * db[2];
    if (cos * (way === "aligned" ? 1 : -1) > -0.999) return null;
    for (const id of new Set([this.refHome(rb), this.refHome(ra)])) {
      const comp = doc.components.find(x => x.id === id);
      if (!comp || comp.fixed) continue;
      const start: Record<string, Tf> = Object.fromEntries(doc.components.map(x => [x.id, x.tf]));
      start[id] = compose(rotation(applyPoint(comp.tf, this.centres.get(comp.part) ?? [0, 0, 0]), this.turnAxis(ra, rb, da), Math.PI), comp.tf);
      const r = this.solveDoc(doc, [mate], start);
      if (r.ok) return r;
    }
    return null;
  }

  /** The draft as a mate, when it has both faces and a type that fits them. */
  private draftMate(): Mate | null {
    const m = this.mating;
    if (!m?.a || !m.b || !m.type || !this.doc) return null;
    const old = m.edit ? this.doc.mates?.find(x => x.id === m.edit) : undefined;
    const mate: Mate = { id: m.edit ?? uid("m_"), name: old && old.type === m.type ? old.name : mateName((this.doc.mates ?? []).filter(x => x.id !== m.edit), m.type), type: m.type, a: m.a, b: m.b };
    const gA = this.worldGeo(m.a), gB = this.worldGeo(m.b);
    const way = gA && gB ? alignField(m.type, gA, gB) : null;
    if (m.align && way) mate[way] = m.align;
    if (m.type === "tangent" && m.flip && gA && gB && tangentSides(gA, gB) === "inside") mate.flip = true;
    if (m.type === "distance" || m.type === "angle") { mate.value = m.value ?? 0; if (m.flip) mate.flip = true; }
    // Angle: signed about a × b as the faces stand now (kept when edited), so +θ and −θ differ (exam #72).
    if (m.type === "angle" && gA?.k === gB?.k) {
      if (old?.type === "angle" && old.about) mate.about = old.about;
      else {
        const ga = this.worldGeo(m.a), gb = this.worldGeo(m.b), ca = this.refComp(m.a);
        if (ga && gb && ca) {
          const da = dirOf(ga), db0 = dirOf(gb), sg = m.flip ? -1 : 1;
          const c = new THREE.Vector3(...da).cross(new THREE.Vector3(...db0).multiplyScalar(sg));
          if (c.length() > 1e-6) { c.normalize(); mate.about = applyDir(invert(ca.tf), [c.x, c.y, c.z]); }
          // The two lie along one line: the angle turns about an axis their other mates leave free, else any across it.
          else mate.about = applyDir(invert(ca.tf), this.turnAxis(m.a, m.b, da));
        }
      }
    }
    if (m.type === "lock") { const a = this.refComp(m.a), b = this.refComp(m.b); if (a && b) mate.rel = compose(invert(a.tf), b.tf); }
    if (m.type === "limitdist" || m.type === "limitangle") { mate.min = m.min ?? 0; mate.max = Math.max(mate.min, m.max ?? mate.min); if (m.flip) mate.flip = true; }
    if (m.type === "symmetric" || m.type === "width" || m.type === "slot" || m.type === "hinge") {
      if (!m.c || (m.type === "width" && this.worldGeo(m.b)?.k === "plane" && !m.d) || (m.type === "hinge" && !m.d)) return null;
      mate.c = m.c;
      if ((m.type === "width" || m.type === "hinge") && m.d) mate.d = m.d;
    }
    if (m.type === "pcentre") { mate.value = m.value ?? 0; if (m.flip) mate.flip = true; }
    if (m.type === "cam" && m.flip) mate.flip = true;
    if ((m.type === "concentric" || m.type === "pcentre") && m.lockRot) {
      mate.lockRot = true;
      const a = this.refComp(m.a), b = this.refComp(m.b);
      const keep = old?.type === m.type && old.lockRot ? old.t0 : undefined;
      if (keep) mate.t0 = keep; else if (a && b) mate.t0 = [a.tf.slice(), b.tf.slice()];
    }
    if (m.type === "path") {
      if (m.pathMode) { mate.pathMode = m.pathMode; mate.value = m.value ?? 0; }
      if (m.flip && m.pathMode) mate.flip = true;
      if (m.c) mate.c = m.c;
    }
    if (m.type === "ujoint" && m.flip) mate.flip = true;
    if (m.type === "gear" || m.type === "screw" || m.type === "rack" || m.type === "coupler" || m.type === "ujoint") {
      const a = this.refComp(m.a), b = this.refComp(m.b);
      if (m.type !== "ujoint") mate.ratio = m.ratio ?? 1;
      if (m.flip) mate.flip = true;
      // Motion is measured from where the parts are when the mate is made (an edited mate keeps its start).
      const keep = old?.type === m.type ? old.t0 : undefined;
      if (keep) mate.t0 = keep; else if (a && b) mate.t0 = [a.tf.slice(), b.tf.slice()];
    }
    return mate;
  }

  /** An axis square to `d` that one of the two components already turns on (its hinge or shaft), else one square to `d`. */
  private turnAxis(a: MateRef, b: MateRef, d: V3): V3 {
    const across = (u: V3) => Math.abs(u[0] * d[0] + u[1] * d[1] + u[2] * d[2]) < 1e-3;
    const ids = [this.refHome(b), this.refHome(a)];
    for (const m of this.doc?.mates ?? []) {
      if (m.suppressed || m.id === this.mating?.edit || !["concentric", "hinge", "coincident"].includes(m.type) || !ids.some(id => this.mateOn(m, id))) continue;
      const g = this.worldGeo(m.a), h = this.worldGeo(m.b);
      if (g?.k === "axis" && h?.k === "axis" && across(g.d)) return g.d;
    }
    // The part's own way: of the world's axes the one most square to d, made exactly square.
    const e = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(v => v as V3).sort((p, q) => Math.abs(p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) - Math.abs(q[0] * d[0] + q[1] * d[1] + q[2] * d[2]))[0];
    const k = e[0] * d[0] + e[1] * d[1] + e[2] * d[2];
    return unit([e[0] - k * d[0], e[1] - k * d[1], e[2] - k * d[2]]);
  }

  private withoutEdited(): AsmDoc {
    const d = { ...this.doc! };
    if (this.mating?.edit) d.mates = (d.mates ?? []).filter(x => x.id !== this.mating!.edit);
    return d;
  }

  private previewMate() {
    const m = this.mating, mate = this.draftMate();
    if (!m) return;
    m.problem = undefined;
    if (!mate) { this.previewTfs(this.shownTf); this.renderPanel(); return; }
    let r = this.solveMate(this.withoutEdited(), mate);
    // Face-to-face is only a first guess: when it can't be solved and the other alignment can (the part can't turn
    // over, e.g. a pin on an axis), take that one, as a CAD app does (exam #74). A choice made in the panel stays.
    if (!r.ok && mate.type === "coincident" && mate.align && !m.alignSet && !m.edit) {
      const other = { ...mate, align: mate.align === "anti" ? "aligned" as const : "anti" as const };
      const r2 = this.solveMate(this.withoutEdited(), other);
      if (r2.ok) { m.align = other.align; r = r2; }
    }
    // Two flat faces start as Coincident; when the parts are already held so that it cannot be solved either way but
    // Parallel can (two side faces of a part held by its other mates), start with Parallel (exam #27).
    if (!r.ok && mate.type === "coincident" && mate.align && !m.typeSet && !m.alignSet && !m.edit) {
      const par: Mate = { id: mate.id, name: mateName(this.doc?.mates ?? [], "parallel"), type: "parallel", a: mate.a, b: mate.b };
      const r3 = this.solveMate(this.withoutEdited(), par);
      if (r3.ok) { m.type = "parallel"; m.align = undefined; r = r3; }
    }
    if (r.ok) this.previewTfs(r.tfs);
    if (!r.ok || (!m.edit && this.allStill(mate))) { this.previewTfs(this.shownTf); m.problem = this.whyNot(this.withoutEdited(), this.draftMate() ?? mate, r); }
    const ga = this.geoAt(mate.a, r.ok ? r.tfs : null), gb = this.geoAt(mate.b, r.ok ? r.tfs : null);
    m.now = ga && gb ? (m.type === "tangent" && tangentSides(ga, gb) === "plane" ? tangentSide(ga, gb) : alignNow(ga, gb)) : undefined;
    this.renderPanel();
  }

  /** A reference's geometry with the components where `tfs` puts them (null = where they stand). */
  private geoAt(ref: MateRef, tfs: Record<string, Tf> | null): Geo | null {
    const g = this.worldGeo(ref), c = this.refComp(ref), to = c && tfs?.[c.id];
    return g && c && to ? placeGeo(g, compose(to, invert(c.tf))) : g;
  }

  /** ✓: adds (or replaces) the mate and keeps the panel open for the next one; with nothing picked it closes. */
  okMate() {
    const m = this.mating;
    if (!m || !this.doc) return;
    if (!m.a && !m.b) { this.cancelMate(); return; }
    // A refused value is still in its field: ✓ would add the mate with the old one.
    const bad = Object.keys(m.bad ?? {})[0];
    if (bad) { document.querySelector<HTMLInputElement>(`#asm-pm [data-mk="${bad}"]`)?.focus(); return; }
    const mate = this.draftMate();
    if (!mate) { panelLack($("#asm-pm"), this.mateStep(m) || t("Pick two faces on different components, and a mate type that fits them.")); return; }
    const r = this.solveMate(this.withoutEdited(), mate);
    if (!r.ok || (!m.edit && this.allStill(mate))) { m.problem = this.whyNot(this.withoutEdited(), mate, r); this.renderPanel(); return; }
    // A new mate that takes away no freedom repeats what the others already hold (a second coincident of the
    // same faces): other CAD apps mark the assembly over defined, so it is refused here with the reason.
    if (!m.edit && !LIMIT_TYPES.has(mate.type) && !mate.suppressed) {
      const before = this.solveDoc(this.withoutEdited());
      if (before.ok && r.free === before.free) {
        m.problem = t("This mate adds nothing: the other mates already hold {name} that way. Edit or delete one of them instead.", { name: this.comp(this.refHome(mate.b))?.name ?? this.comp(this.refHome(mate.a))?.name ?? "" });
        this.renderPanel(); return;
      }
    }
    untoast([t(MATE_FAILS), t(CAM_OFF), t("This mate cannot be solved with the others: the assembly would be over-defined.")]);
    const edit = m.edit;
    // Autokey (FR-FT-122): only the value of a distance or angle mate changed while a motion study is open and
    // keying: the mate keeps its value and the new one becomes a key at the playhead.
    const old = edit ? this.doc.mates?.find(x => x.id === edit) : undefined;
    if (old && edit && (old.type === "distance" || old.type === "angle") && onlyValue(old, mate) && this.motion?.canKeyMate?.(edit)) {
      this.cancelMate();
      this.motion.mateKey?.(edit, mate.value ?? 0);
      return;
    }
    this.mating = edit ? {} : { added: mate.name };
    this.mateOther = null;
    this.clearPicks();
    this.change(d => {
      d.mates ??= [];
      const i = edit ? d.mates.findIndex(x => x.id === edit) : -1;
      if (i >= 0) d.mates[i] = mate; else d.mates.push(mate);
      // Where the solve found it (perhaps from a turned start): the document's own solve goes on from there.
      applySolved(d, r.tfs);
    });
    // Once the build is in, a part now held in a hole may be offered in the other holes that match.
    if (!edit) this.fillFrom = [...new Set([topOf(this.refHome(mate.a)), topOf(this.refHome(mate.b))])].filter(x => x !== ASM_HOME);
    if (edit) this.cancelMate();
  }

  /** A click in the view while the Mate panel is open: the face goes into the next empty selection. */
  private pickMateFace(x: number, y: number, other = false) {
    const m = this.mating;
    if (!m) return;
    let hit: { idx: number; face: number } | null = this.host.partAt(x, y);
    const pl = hit ? null : this.planes.planeAt(x, y);
    if (pl) { this.takeMateRef(rowRef(this.doc!, pl)!); return; }
    // Select Other (Alt+click): the next face behind, cycling at the same spot; the face it replaces
    // is the one the previous Alt+click there picked (FR-SEL-004).
    if (other && this.host.facesAt) {
      const faces = this.host.facesAt(x, y);
      if (!faces.length) return;
      const o = this.mateOther, same = o && o.draft === m && Math.hypot(o.x - x, o.y - y) <= 4;
      const i = same ? (o!.i + 1) % faces.length : Math.min(1, faces.length - 1);
      const before = same ? o!.before : { ...m };
      for (const k of ["a", "b", "c", "d", "type", "align", "alignSet", "typeSet", "value", "flip", "min", "max", "ratio", "pathMode", "follow", "misfit", "bad", "now"] as const) delete m[k];
      Object.assign(m, before);
      this.mateOther = { x, y, i, before, draft: m };
      hit = faces[i];
      toast(t("Face {i} of {n} under the cursor (Alt+click for the next)", { i: i + 1, n: faces.length }));
    } else this.mateOther = null;
    // An edge or a vertex close to the pointer comes before the face under it (FR-MATE-001).
    const eh = other ? null : this.host.edgeAt?.(x, y) ?? null;
    const at: V3 = [0, 0, 0], ref = (eh && this.refOfPick({ ...eh, point: at })) ?? (hit && this.refOfPick({ ...hit, point: at }));
    if (!hit && !ref) return;
    m.added = undefined;
    this.mateAt = [x, y];
    if (!ref) { toast(t("Pick a flat, cylindrical, conical or spherical face, a straight or round edge, or a vertex."), true); return; }
    this.takeMateRef(ref);
  }

  /** A picked reference goes into the Mate panel: a face or edge clicked in the view, or a plane or origin from the tree. */
  private takeMateRef(ref: MateRef) {
    const m = this.mating!, id = this.refHome(ref);
    m.early = undefined;
    // Follow path: the axis of the moving component to keep along the path's tangent.
    if (m.a && m.b && m.type === "path" && m.follow) {
      const g = this.worldGeo(ref)!, mover = this.worldGeo(m.a)?.k === "curve" ? m.b : m.a;
      if (id !== this.refHome(mover) || g.k !== "axis") { toast(t("Pick a straight edge, an axis or a cylinder on the component that runs along the path."), true); return; }
      m.c = ref;
      m.follow = undefined;
      this.drawPicks();
      this.previewMate();
      return;
    }
    // Symmetric and width take more references after the first two.
    if (m.a && m.b && m.type && MORE_REFS.has(m.type)) {
      const g = this.worldGeo(ref)!;
      // Width and slot faces face each other: a second face not parallel to the first measures nothing.
      const across = (p: MateRef | undefined) => { const q = p ? this.worldGeo(p) : null; return g.k === "plane" && q?.k === "plane" && Math.abs(q.n[0] * g.n[0] + q.n[1] * g.n[1] + q.n[2] * g.n[2]) < 1 - 1e-6; };
      if (!m.c) {
        if (g.k !== "plane") { toast(t("Pick a flat face."), true); return; }
        if ((m.type === "width" || m.type === "slot") && across(m.a)) { toast(t("Pick a flat face parallel to the first one (Alt+click again for the next face)."), true); return; }
        m.c = ref;
      } else if (((m.type === "width" && this.worldGeo(m.b)?.k === "plane") || m.type === "hinge") && !m.d) {
        if (g.k !== "plane") { toast(t("Pick a flat face."), true); return; }
        if (m.type === "width" && across(m.b)) { toast(t("Pick a flat face parallel to the first one (Alt+click again for the next face)."), true); return; }
        m.d = ref;
        this.hingeWay();
      } else { m.c = ref; m.d = undefined; }
      this.drawPicks();
      this.previewMate();
      return;
    }
    m.follow = undefined;
    m.same = undefined;
    if (m.a && !m.b && this.refHome(m.a) !== id) m.b = ref;
    // Both faces on one component (tests list A10): the new face takes the first one's place and the panel says why.
    else if (m.a && !m.b) { m.a = ref; m.same = this.refComp(ref)?.name ?? ""; }
    else { m.a = ref; m.b = undefined; }
    this.matePicked();
    this.drawPicks();
    this.previewMate();
  }

  /** A hinge's faces touch the nearer way round, as a coincident mate's (the pin's top flush in the hole, or its head on the face). */
  private hingeWay() {
    const m = this.mating!, gc = m.c && this.worldGeo(m.c), gd = m.d && this.worldGeo(m.d);
    if (m.type === "hinge" && !m.alignSet && gc?.k === "plane" && gd?.k === "plane") m.align = gc.n[0] * gd.n[0] + gc.n[1] * gd.n[1] + gc.n[2] * gd.n[2] >= 0 ? "aligned" : "anti";
  }

  /**
   * The two references changed: a type chosen by hand (or the edited mate's) stays, with its value, while it fits them;
   * otherwise the likely one is taken and the panel says so.
   */
  private matePicked() {
    const m = this.mating!;
    m.bad = m.misfit = undefined;
    if (!m.typeSet) m.type = undefined;
    if (!m.a || !m.b) { m.c = m.d = undefined; return; }
    const ga = this.worldGeo(m.a), gb = this.worldGeo(m.b);
    if (!ga || !gb) return;
    const want = m.type;
    if (want && mateFits(ga, gb).has(want)) {
      const keep = { value: m.value, min: m.min, max: m.max, ratio: m.ratio, lockRot: m.lockRot }, was = m.edit ? this.doc?.mates?.find(x => x.id === m.edit) : undefined;
      this.typeTo(want);
      // An edited mate keeps what was typed for it; a new one starts from how the parts stand.
      if (was?.type === want) for (const k of ["value", "min", "max", "ratio", "lockRot"] as const) if (keep[k] !== undefined) Object.assign(m, { [k]: keep[k] });
      return;
    }
    m.typeSet = undefined;
    m.c = m.d = m.pathMode = undefined;
    this.typeTo(typesFor(ga, gb)[0], false);
    if (want && m.type) m.misfit = want;
  }

  /**
   * × / Delete / right-click Clear on the mate's selection boxes (Andrey 2026-12-10). Clearing selection 1 moves
   * selection 2 up, since picks fill the boxes in order; either clears the mate type and the extra references.
   */
  /** × / Delete / right-click menu on a route's or cable's start and end boxes. */
  private routeEndClears(pm: HTMLElement, d: { ends: (unknown | null)[]; focus: unknown }, again: () => void) {
    for (const i of [0, 1]) {
      const b = pm.querySelector<HTMLElement>(`[data-re="${i}"]`);
      if (!b) continue;
      wireClearBox(b, {
        key: `re${i}`, name: document.getElementById(`rte-e${i}`)?.textContent ?? "", filled: !!d.ends[i],
        clear: () => { d.ends[i] = null; d.focus = i; again(); },
        pick: () => { d.focus = i; again(); },
      });
    }
  }

  private mateBoxClears(pm: HTMLElement, m: NonNullable<AsmController["mating"]>) {
    const done = () => { this.drawPicks(); this.previewMate(); };
    const label = (b: HTMLElement) => { const s = b.closest(".pm-field")?.querySelector(":scope > span")?.textContent?.trim() ?? ""; return /^\d$/.test(s) ? t("Selection {n}", { n: s }) : s; };
    pm.querySelectorAll<HTMLElement>(".pm-box[data-a]").forEach(b => {
      const k = b.dataset.a!;
      if (!/^s[abcd]$/.test(k)) return;
      const slot = k[1] as "a" | "b" | "c" | "d";
      wireClearBox(b, {
        key: k, name: label(b), filled: !!m[slot], pick: null,
        clear: () => {
          m.early = undefined;
          if (slot === "a" || slot === "b") {
            if (slot === "a") m.a = m.b;
            m.b = undefined;
            m.c = m.d = m.follow = m.same = undefined;
            this.matePicked();
          } else if (slot === "c") m.c = m.d = undefined;
          else m.d = undefined;
          done();
        },
      });
    });
  }

  /** Replaces the last mate pick with its component's origin plane, axis or point (FR-MATE-001). */
  private pickOrigin(k: OriginRef) {
    const m = this.mating;
    const last = m?.b ? "b" : m?.a ? "a" : null;
    if (!m || !last) return;
    m.early = undefined;
    m[last] = { comp: m[last]!.comp, face: `@o:${k}` };
    m.c = m.d = undefined;
    this.matePicked();
    this.drawPicks();
    this.previewMate();
  }

  /** Whether a part's named face is a cone (its mate geometry is an axis, as a cylinder's). */
  private isCone(part: string, face: string): boolean {
    const i = this.shownIds.findIndex(id => this.anyComp(id)?.part === part), j = this.faceNames[i]?.indexOf(face) ?? -1;
    return !!this.host.viewer.parts[i]?.data.faces[j]?.cone;
  }

  /** The mate reference name of a picked edge (`@e:`) or vertex (`@v:`), or null when the part has none there. */
  private edgeRefName(h: { idx: number; edge: number; end?: 0 | 1 }): string | null {
    const id = this.shownIds[h.idx], names = this.faceNames[h.idx], e = this.host.viewer.parts[h.idx]?.data.edges[h.edge];
    const c = id ? this.comp(id) ?? this.anyComp(id) : null;
    if (!c || !names || !e) return null;
    const geo = this.geo.get(c.part);
    if (h.end === undefined) {
      const a = names[e.faces[0]], b = names[e.faces[1]];
      const key = a && b && a !== b ? edgeRef(a, b) : null;
      return key && geo?.has(key) ? key : null;
    }
    // A vertex: the learnt vertex nearest the edge's end, as the shown mesh is placed.
    const p = h.end ? e.end : e.start, tf = this.shownTf[id] ?? c.tf;
    let best: string | null = null, far = Infinity;
    for (const [k, g] of geo ?? []) {
      if (refKind(k) !== "vertex") continue;
      const q = applyPoint(tf, g.p), dd = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
      if (dd < far) { far = dd; best = k; }
    }
    // A closed edge's seam end is no vertex of the part (two faces only): the click is on the edge.
    return best && far <= 1e-3 * this.size() ? best : this.edgeRefName({ idx: h.idx, edge: h.edge });
  }

  /** The path reference running on from edge `edge` of shown part `idx`, its curve learnt; null when it has none. */
  private pathRefAt(idx: number, edge: number): string | null {
    const id = this.shownIds[idx], names = this.faceNames[idx], data = this.host.viewer.parts[idx]?.data;
    const c = id ? this.comp(id) ?? this.anyComp(id) : null;
    if (!c || !names || !data) return null;
    const key = pathRefOf(data, names, edge);
    if (!key) return null;
    const geo = this.geo.get(c.part);
    if (!geo) return null;
    if (!geo.has(key)) {
      const inv = invert(this.shownTf[id] ?? c.tf), g = pathGeo(data, names, key, q => applyPoint(inv, q));
      if (!g) return null;
      geo.set(key, g);
    }
    return key;
  }

  /** The cam reference of face `face` of shown part `idx`, its profile learnt; null when the face bounds no profile. */
  private camRefAt(idx: number, face: number): string | null {
    const id = this.shownIds[idx], names = this.faceNames[idx], data = this.host.viewer.parts[idx]?.data;
    const c = id ? this.comp(id) ?? this.anyComp(id) : null, geo = c && this.geo.get(c.part);
    if (!c || !names || !data || !geo) return null;
    const key = camRefOf(data, names, face);
    if (!key) return null;
    if (!geo.has(key)) {
      const inv = invert(this.shownTf[id] ?? c.tf), cam = camGeoOf(data, names, key, q => applyPoint(inv, q));
      if (!cam) return null;
      geo.set(key, { k: "cam", cam, p: cam.o });
    }
    return key;
  }

  /** A cylinder face reference turned into the cam profile it bounds (so the follower stays on the cam's height). */
  private camFromFaceRef(ref: MateRef): MateRef | null {
    const idx = this.shownIds.indexOf(ref.comp), j = this.faceNames[idx]?.indexOf(ref.face) ?? -1;
    const key = j >= 0 ? this.camRefAt(idx, j) : null;
    return key ? { comp: ref.comp, face: key } : null;
  }

  /** A straight or round edge reference turned into the path that runs on from it. */
  private pathFromEdgeRef(ref: MateRef): MateRef | null {
    const idx = this.shownIds.indexOf(ref.comp), names = this.faceNames[idx], data = this.host.viewer.parts[idx]?.data;
    if (idx < 0 || !names || !data) return null;
    const j = data.edges.findIndex(e => { const a = names[e.faces[0]], b = names[e.faces[1]]; return a && b && a !== b && edgeRef(a, b) === ref.face; });
    const key = j >= 0 ? this.pathRefAt(idx, j) : null;
    return key ? { comp: ref.comp, face: key } : null;
  }

  /** A round edge (circle or arc): the follower of a path rather than the path. */
  private roundRef(r: MateRef | undefined): boolean { const g = r && this.worldGeo(r); return !!g && g.k === "axis" && !!g.c; }

  private setMateType(type: MateType) {
    const m = this.mating;
    if (!m) return;
    m.misfit = undefined;
    if (m.early) this.sortEarly(type);
    this.typeTo(type);
    this.previewMate();
  }

  /** Puts a type on the draft with its starting values; `byHand` = someone chose it, so later picks keep it. */
  private typeTo(type: MateType, byHand = true) {
    const m = this.mating!;
    m.bad = undefined;
    // Width and Slot want a side of the slot first: the tab or pin picked first changes places with it.
    if ((type === "width" || type === "slot") && m.a && m.b && this.worldGeo(m.a)?.k === "axis" && this.worldGeo(m.b)?.k === "plane") { [m.a, m.b] = [m.b, m.a]; queueMicrotask(() => { if (this.mating === m) this.drawPicks(); }); }
    // Path: an edge picked as selection 2 (or 1) becomes the path running on from it.
    // Only one of the two becomes a path: the other is the follower (a vertex, a round edge or an origin).
    if (type === "path" && ![m.a, m.b].some(r => r && refKind(r.face) === "path"))
      for (const k of (this.roundRef(m.b) ? ["a", "b"] : ["b", "a"]) as ("a" | "b")[]) { const r = m[k]; if (r && refKind(r.face) === "edge") { const p = this.pathFromEdgeRef(r); if (p) { m[k] = p; break; } } }
    // Cam: a cylinder face picked as the cam becomes the profile it bounds (its height limits the follower).
    if (type === "cam" && ![m.a, m.b].some(r => r && refKind(r.face) === "cam"))
      for (const k of ["a", "b"] as const) { const r = m[k], g = r && refKind(r.face) === "face" ? this.worldGeo(r) : null; if (r && g?.k === "axis" && g.r > 0 && !g.c) { const c = this.camFromFaceRef(r); if (c) { m[k] = c; break; } } }
    m.type = type;
    m.typeSet = byHand || undefined;
    m.alignSet = undefined;
    const ga = m.a && this.worldGeo(m.a), gb = m.b && this.worldGeo(m.b);
    if (ga && gb) {
      const d = mateDefaults(type, ga, gb);
      m.align = d.align ?? (type === "coincident" && ga.k === "plane" && gb.k === "plane" ? "anti" : undefined);
      if (type === "distance" || type === "angle" || type === "pcentre" || type === "cam" || type === "tangent") { m.value = d.value; m.flip = d.flip; } else { m.value = undefined; m.flip = undefined; }
      if (type !== "pcentre" && type !== "concentric") m.lockRot = undefined;
      // Limits start from 0 up to where the references are now.
      if (type === "limitdist" || type === "limitangle") { const now = mateDefaults(type === "limitdist" ? "distance" : "angle", ga, gb); m.min = 0; m.max = now.value ?? 0; m.flip = now.flip; if (type === "limitdist") m.align = now.align; }
      if (!MORE_REFS.has(type)) m.c = m.d = undefined;
      if (type === "gear" || type === "screw" || type === "rack" || type === "coupler") { m.ratio = d.ratio; m.flip = undefined; } else m.ratio = undefined;
      if (type === "ujoint") m.flip = undefined;
      if (type !== "path") m.pathMode = undefined;
      if (type === "coincident" && ga.k === "plane" && gb.k === "plane") m.align = "anti";
      this.hingeWay();
    }
  }

  /** Coloured faces for the picked references (on the parts' groups, so they follow previews). */
  private drawPicks() {
    this.clearPicks();
    const whole = this.patterning?.seeds ?? this.exploding?.sel ?? [];
    for (const id of whole) {
      const part = this.host.viewer.parts[this.shownIds.indexOf(id)];
      if (!part) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(part.data.positions, 3));
      g.setIndex(new THREE.BufferAttribute(part.data.index, 1));
      const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x1f78ff, transparent: true, opacity: 0.35, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false }));
      mesh.userData.matePick = true;
      part.group.add(mesh);
    }
    const rf = this.refing, refAt = (i: number) => (rf?.faces[i] ? { comp: rf.comp, face: rf.faces[i] } : undefined);
    const pr = this.planes.draft?.refs;
    const row = this.picking ? null : this.selected, mate = row ? this.doc?.mates?.find(x => x.id === row) : undefined;
    // An assembly feature's row lights the faces it cut in every component, a part feature's row those it made in its own.
    const of = row && !this.picked.length ? this.doc?.features?.some(x => x.id === row) ? { comp: "", feature: row } : this.rowFaces(row) : null;
    if (of) this.faceNames.forEach((names, i) => { if (!of.comp || this.shownIds[i] === of.comp) names.forEach((n, j) => { if (n.startsWith(`${of.feature}:`)) this.lightFace(i, j, 0x1c7ed6, true, of.feature); }); });
    const m = mate ?? this.mating ?? (pr ? { a: pr[0] ?? undefined, b: pr[1] ?? undefined, c: pr[2] ?? undefined, d: undefined } : this.patterning?.dir ? { a: undefined, b: this.patterning.dir } : rf ? { a: refAt(0), b: refAt(1), c: refAt(2), d: undefined } : null);
    this.planes.draw();
    // Faces, edges and planes picked for the next mate show in the colours the Mate panel will give them.
    const list = m ? [m.a, m.b, ...("c" in m ? [m.c, m.d] : [])] : this.picking ? [] : this.ctrlFaces.map(q => q.ref);
    list.map((ref, i) => [ref, PICK_COLORS[i % 4]] as const).forEach(([ref, color]) => {
      if (!ref || this.isPlaneMark(ref)) return;
      const i = this.shownIds.indexOf(ref.comp), part = this.host.viewer.parts[i];
      if (part && refKind(ref.face) !== "face") { this.drawRefMark(part, ref, color); return; }
      this.lightFace(i, this.faceNames[i]?.indexOf(ref.face) ?? -1, color, !!mate, undefined, !m);
    });
    this.host.viewer.invalidate();
  }

  /** Colours face j of shown part i, on the part's group; `through` also shows it faintly where other parts cover it (mated faces lie on each other). */
  private lightFace(i: number, j: number, color: number, through = false, feature?: string, strong = false) {
    const part = this.host.viewer.parts[i], f = part?.data.faces[j];
    if (!part || !f) return;
    const P = part.data.positions, I = part.data.index, pos: number[] = [];
    for (let tr = f.triStart; tr < f.triStart + f.triCount; tr++) for (let k = 0; k < 3; k++) { const v = I[tr * 3 + k]; pos.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); }
    const add = (o: THREE.MeshBasicMaterialParameters, order: number) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, depthWrite: false, ...o }));
      mesh.userData.matePick = true;
      mesh.renderOrder = order;
      part.group.add(mesh);
    };
    // Picks made before a command lie over the tint of their selected component.
    add({ opacity: strong ? 0.8 : 0.55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, strong ? 2205 : 5);
    if (feature) part.group.children.at(-1)!.userData.feature = feature;
    if (through) add({ opacity: 0.3, depthTest: false }, 2210);
  }

  /** A plane or origin of the assembly, or a component's own plane: drawn by the plane tool. */
  private isPlaneMark(ref: MateRef) { return ref.comp === ASM_HOME || refKind(ref.face) === "plane" || (refKind(ref.face) === "origin" && this.worldGeo(ref)?.k === "plane"); }
  private planeMarks(): [MateRef, number][] {
    const m = this.mating ?? (this.picking ? undefined : this.doc?.mates?.find(x => x.id === this.selected)), pr = this.planes.draft?.refs, BLUE = 0x1f78ff, VIOLET = 0xa23cff;
    if (!m && !this.picking && this.ctrlFaces.length) return this.ctrlFaces.map((q, i): [MateRef, number] => [q.ref, PICK_COLORS[i % 4]]).filter(([r]) => this.isPlaneMark(r));
    const all: [MateRef | null | undefined, number][] = m ? [[m.a, BLUE], [m.b, VIOLET], [m.c, 0x2fb344], [m.d, 0xf08c00]] : pr ? [[pr[0], BLUE], [pr[1], VIOLET], [pr[2], 0x2fb344]] : this.patterning ? [[this.patterning.dir, VIOLET]] : [];
    return all.filter((x): x is [MateRef, number] => !!x[0] && this.isPlaneMark(x[0]));
  }

  /** A picked edge, vertex or origin reference drawn on the part's group (shown mesh coordinates). */
  private drawRefMark(part: { data: PartData; group: THREE.Group }, ref: MateRef, color: number) {
    const i = this.shownIds.indexOf(ref.comp), c = this.anyComp(ref.comp), g = c && this.geo.get(c.part)?.get(ref.face);
    if (!c || !g) return;
    const tf = this.shownTf[ref.comp] ?? c.tf, at = (q: V3) => applyPoint(tf, q), along = (q: V3) => applyDir(tf, q);
    const mat = { color, depthTest: false, transparent: true };
    const add = (o: THREE.Object3D) => { o.userData.matePick = true; o.renderOrder = 6; part.group.add(o); };
    const line = (pts: number[], loop = false) => { const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3)); add(loop ? new THREE.LineLoop(geo, new THREE.LineBasicMaterial(mat)) : new THREE.Line(geo, new THREE.LineBasicMaterial(mat))); };
    const dot = (q: V3) => { const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(q, 3)); add(new THREE.Points(geo, new THREE.PointsMaterial({ ...mat, size: 11, sizeAttenuation: false }))); };
    const kind = refKind(ref.face);
    if (kind === "edge") {
      const names = this.faceNames[i] ?? [];
      const e = part.data.edges.find(x => names[x.faces[0]] && names[x.faces[1]] && edgeRef(names[x.faces[0]], names[x.faces[1]]) === ref.face);
      if (e) line(e.pts);
      return;
    }
    if (g.k === "point") { dot(at(g.p)); return; }
    if (g.k === "cam") {
      const c = g.cam, L = camLoop(c);
      for (const h of [c.h0, c.h1]) { const pts: number[] = []; for (let k = 0; k < L.length; k += 2) pts.push(...at([c.o[0] + c.u[0] * L[k] + c.v[0] * L[k + 1] + c.d[0] * h, c.o[1] + c.u[1] * L[k] + c.v[1] * L[k + 1] + c.d[1] * h, c.o[2] + c.u[2] * L[k] + c.v[2] * L[k + 1] + c.d[2] * h])); line(pts, true); }
      return;
    }
    if (g.k === "curve") { const P = g.path.pts, q: number[] = []; for (let k = 0; k < P.length; k += 3) q.push(...at([P[k], P[k + 1], P[k + 2]])); line(q, g.path.closed); return; }
    // Origin planes and axes: sized by the part.
    const d = part.data, size = 0.35 * Math.max(1, Math.hypot(d.bboxMax[0] - d.bboxMin[0], d.bboxMax[1] - d.bboxMin[1], d.bboxMax[2] - d.bboxMin[2]));
    const o = at(g.p);
    if (g.k === "axis") { const u = along(g.d); line([o[0] - u[0] * size, o[1] - u[1] * size, o[2] - u[2] * size, o[0] + u[0] * size, o[1] + u[1] * size, o[2] + u[2] * size]); return; }
    const n = along(g.n), a: V3 = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    const u = unit([n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]]), v: V3 = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
    const corner = (su: number, sv: number) => [o[0] + (u[0] * su + v[0] * sv) * size, o[1] + (u[1] * su + v[1] * sv) * size, o[2] + (u[2] * su + v[2] * sv) * size];
    line([...corner(-1, -1), ...corner(1, -1), ...corner(1, 1), ...corner(-1, 1)], true);
  }

  private clearPicks() {
    for (const p of this.host.viewer.parts) for (const o of [...p.group.children]) if (o.userData.matePick) { p.group.remove(o); (o as THREE.Mesh).geometry.dispose(); }
    this.host.viewer.invalidate();
  }

  /** Whether a mate has another way round (Flip mate alignment, in the tree, the bar by the pointer and the panel). */
  private canFlip(m: Pick<Mate, "type" | "a" | "b" | "c" | "d">): boolean {
    const ga = this.worldGeo(m.a), gb = this.worldGeo(m.b);
    if (m.type === "hinge") return !!m.d;
    return !!ga && !!gb && (!!alignField(m.type, ga, gb) || (m.type === "tangent" && !!tangentSides(ga, gb)));
  }
  /** The way round a mate says its references lie, wherever the mate keeps it. */
  private wayOf(m: Mate): "aligned" | "anti" | undefined {
    const ga = this.worldGeo(m.a), gb = this.worldGeo(m.b), k = ga && gb ? alignField(m.type, ga, gb) : null;
    return k ? m[k] : undefined;
  }
  /** What turns the mate the other way round, seen from how its parts stand now (`now` = in the preview). */
  private flipped(m: Mate, now?: "aligned" | "anti"): Pick<Mate, "align" | "way" | "flip"> {
    const ga = this.worldGeo(m.a), gb = this.worldGeo(m.b), k = ga && gb ? alignField(m.type, ga, gb) : null;
    if (!ga || !gb) return {};
    if (!k) return { flip: m.flip ? undefined : true };
    const is = m[k] ?? now ?? (m.type === "hinge" ? "anti" : m.type === "tangent" ? tangentSide(ga, gb) : alignNow(ga, gb));
    return { [k]: is === "aligned" ? "anti" : "aligned" };
  }

  /** Flip mate alignment from the tree: the part turns over at once, or nothing changes and the message says why. */
  private flipMate(id: string) {
    const m = this.doc?.mates?.find(x => x.id === id);
    if (!m) return;
    const ch = this.flipped(m), next = { ...m, ...ch };
    if (m.suppressed) { this.setMate(id, ch); return; }
    const others = { ...this.doc!, mates: this.doc!.mates!.filter(x => x.id !== id) }, r = this.solveMate(others, next);
    if (!r.ok) { toast(this.whyNot(others, next, r), "warn"); return; }
    this.change(d => { const x = d.mates!.find(y => y.id === id)!; Object.assign(x, ch); if (!x.flip) delete x.flip; applySolved(d, r.tfs); });
  }

  private suppressMate(id: string, on: boolean) {
    const m = this.doc?.mates?.find(x => x.id === id);
    if (!m) return;
    if (on) { this.setMate(id, { suppressed: true }); return; }
    // Back on from where the parts stand now, turned over when that is what it takes, as when the mate was made.
    const others = { ...this.doc!, mates: this.doc!.mates!.filter(x => x.id !== id) }, live = { ...m, suppressed: undefined }, r = this.solveMate(others, live);
    this.change(d => { const x = d.mates!.find(y => y.id === id); if (x) delete x.suppressed; if (r.ok) applySolved(d, r.tfs); });
    if (!r.ok && !r.missing.includes(id)) toast(this.whyNot(others, live, r), "warn");
  }

  /**
   * Why a mate cannot be solved, naming the mates that stand in its way: each one that, left out alone, lets it hold.
   * Fixed parts and a cam's follower off its cam have their own reason.
   */
  private whyNot(doc: AsmDoc, mate: Mate, r: SolveResult): string {
    if (r.missing.includes(mate.id)) return t("A face of this mate is missing.");
    if (this.camOffNow(mate)) return t(CAM_OFF);
    if (this.allStill(mate)) return t("Neither part can move: both are fixed or stand on the assembly itself. Float one of them (right-click it), then add the mate.");
    // Mates that reach this one's parts, nearest first; the time is bounded, since each one is a solve.
    const near = new Set([mate.a, mate.b, mate.c, mate.d].flatMap(x => (x ? [topOf(this.refHome(x))] : [])));
    const others = (doc.mates ?? []).filter(m => !m.suppressed && [...near].some(id => this.mateOn(m, id)));
    const names: string[] = [], t0 = performance.now();
    for (const m of others) {
      if (performance.now() - t0 > 1200 || names.length > 3) break;
      if (this.solveDoc({ ...doc, mates: doc.mates!.filter(x => x !== m) }, [mate], undefined, false).ok) names.push(m.name);
    }
    // None alone: they stand in its way together.
    if (!names.length && others.length > 1 && others.length <= 4 && this.solveDoc({ ...doc, mates: doc.mates!.filter(x => !others.includes(x)) }, [mate], undefined, false).ok) names.push(...others.map(m => m.name));
    if (names.length) return t("This mate does not fit together with {names}. Change its value or alignment, or edit or suppress {names}.", { names: names.join(", ") });
    return t(MATE_FAILS);
  }

  /** Whether nothing of a mate can move: fixed components, the assembly's own planes and patterns' copies. */
  private allStill(mate: Mate): boolean {
    return [mate.a, mate.b, mate.c, mate.d].every(x => { const h = x && this.refComp(x); return !h || !!h.fixed || h.id === ASM_HOME; });
  }

  setMate(id: string, ch: Partial<Mate>) {
    this.change(d => { const m = d.mates?.find(x => x.id === id); if (m) { Object.assign(m, ch); for (const k of Object.keys(ch) as (keyof Mate)[]) if (ch[k] === undefined) delete m[k]; } });
  }

  async deleteMate(id: string) {
    const m = this.doc?.mates?.find(x => x.id === id);
    if (!m) return;
    this.change(d => { d.mates = (d.mates ?? []).filter(x => x.id !== id); if (!d.mates.length) delete d.mates; });
    if (this.selected === id) this.selected = null;
    this.renderAll();
  }

  // ---------- commands ----------

  /** Insert component (FR-ASM-002): a part or a STEP/IGES/BREP model, embedded. */
  insertComponent(file?: File) {
    if (!this.doc) return;
    const run = (src: Source, name: string) => this.insertPart(src.pd, name, src.asm);
    if (file) { void this.readSource(file).then(src => { if (src) run(src, file.name); }); return; }
    const r = document.querySelector<HTMLElement>('#asm-tools [data-ac="insert"]')?.getBoundingClientRect();
    this.askSource(run, r?.width ? r.left : innerWidth / 2, r?.width ? r.bottom + 4 : innerHeight / 3);
  }

  /**
   * Asks where a component comes from: the documents open in other tabs come first, as a CAD app lists them (FR-DOC-003),
   * then a file. One that cannot go in stays in the list and says why. With nothing else open, the file dialog at once.
   */
  private askSource(run: (src: Source, name: string) => void, x: number, y: number) {
    const browse = () => askFile(SOURCE_TYPES, f => void this.readSource(f).then(src => { if (src && this.doc) run(src, f.name); }));
    const open = this.host.openDocs?.() ?? [];
    if (!open.length) { browse(); return; }
    const copy = <T,>(v: T) => JSON.parse(JSON.stringify(v)) as T;
    this.popup([
      ...docRows(open, o => o.part && !o.part.features.length ? "the part is empty"
        : o.asm && !o.asm.components.length ? "the assembly is empty"
        : o.asm && holdsAssembly(o.asm, this.doc!.id) ? "it contains this assembly" : "", o => {
        if (o.part) run({ pd: copy(o.part) }, o.name);
        else if (o.asm) run({ pd: newPart(o.asm.name), asm: copy(o.asm) }, o.name);
        else if (o.data) void this.readSource(new File([o.data], o.name)).then(src => { if (src && this.doc) run(src, o.name); });
      }),

      [t("Browse…"), browse],
    ], x, y);
  }

  /** Adds a component of this part (or sub-assembly) document, named after its file. */
  /** Deletes what is selected in the tree (the Delete key). */
  private deleteSelected() {
    const id = this.selected, d = this.doc;
    if (!id || !d) return;
    if (this.picked.length > 1) { void this.deleteComponents(this.selection()); return; }
    if (d.mates?.some(x => x.id === id)) void this.deleteMate(id);
    else if (d.components.some(x => x.id === id)) void this.deleteComponent(id);
    else if (d.patterns?.some(x => x.id === id)) this.deletePattern(id);
    else if (d.explodes?.some(x => x.id === id)) this.deleteExplode(id);
    else if (d.features?.some(x => x.id === id)) this.deleteFeature(id);
    else if (d.planes?.some(x => x.id === id)) void this.deletePlane(id);
    else { const rf = rowFeature(id); if (rf) void this.deleteFeatureOf(rf.comp, rf.feature); }
  }

  /** Where a new component goes: beside the middle of the view, so it is on screen to be mated (exam #68). */
  private insertPoint(): V3 {
    const v = this.host.viewer, cam = v.camera as THREE.PerspectiveCamera & THREE.OrthographicCamera;
    const target = v.controls.target;
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0).normalize();
    let half: number;
    if ((cam as THREE.OrthographicCamera).isOrthographicCamera) half = (cam.right - cam.left) / (2 * (cam.zoom || 1));
    else half = cam.position.distanceTo(target) * Math.tan(((cam.fov || 45) * Math.PI) / 360) * (cam.aspect || 1);
    const p = target.clone().add(right.multiplyScalar(0.45 * half));
    return [p.x, p.y, p.z];
  }

  insertPart(pd: PartDoc, fileName: string, asm?: AsmDoc) {
    if (!this.doc) return;
    {
      const f = { name: fileName };
      // Components are named after their file, as in other CAD apps.
      const base = f.name.replace(/\.[^.]+$/, "") || pd.name;
      // The same document again shares its source (FR-ASM-005).
      const key = this.sourceKey(pd, asm, f.name);
      // Numbered by the file name, so the first insert of a file is <1> even when it shares a part with another file (exam #70).
      const n = this.doc!.components.filter(c => c.name.startsWith(`${base}<`)).length + 1;
      const id = uid("c_");
      const firstOne = !this.doc!.components.length;
      // Later components go into the view, right of its middle.
      const at: V3 = firstOne || !this.host.viewer.parts.length ? [0, 0, 0] : this.insertPoint();
      this.change(d => {
        d.parts[key] ??= { name: base, file: f.name, doc: pd, ...(asm ? { asm } : {}) };
        d.components.push({ id, name: `${base}<${n}>`, part: key, tf: firstOne ? IDENTITY : translation(at), ...(firstOne ? { fixed: true } : {}) });
      });
      // Mate references (FR-MATE-011): a reference of the same name on another component mates it at once.
      this.queueRefMates(id, pd);
      this.selected = id;
      this.unlit();
      this.renderTree();
      this.renderStatus();
    }
  }

  /**
   * The McMaster-Carr catalogue in a new tab (FR-ASM-028). Their terms allow downloading a part's model to
   * decide on and buy it, not fetching or framing their site, so the user downloads the 3-D STEP file there
   * and drops it here.
   */
  openMcMaster() {
    window.open("https://www.mcmaster.com/", "_blank", "noopener,noreferrer");
    toast(t("Download a part's 3-D STEP file from {vendor} and drop it on the assembly.", { vendor: MCMASTER }));
  }

  /** Dropped files (FR-ASM-028): parts and STEP/IGES/BREP models become components, one after another. */
  async dropFiles(files: File[]) {
    for (const f of files) {
      const src = await this.readSource(f);
      if (src && this.doc) this.insertPart(src.pd, f.name, src.asm);
    }
  }

  /** A file as a component source: a part, an assembly (sub-assembly) or a foreign model as an imported part. */
  private async readSource(f: File): Promise<Source | null> {
    try {
      const low = f.name.toLowerCase();
      if (low.endsWith(PART_EXT)) return { pd: await unpackPart(await f.arrayBuffer()) };
      if (low.endsWith(ASM_EXT)) {
        const asm = await unpackAsm(await f.arrayBuffer());
        if (this.doc && holdsAssembly(asm, this.doc.id)) { toast(t("An assembly cannot contain itself."), true); return null; }
        return { pd: newPart(asm.name), asm };
      }
      if (FOREIGN.test(f.name)) {
        if (f.size > 100 * 1024 * 1024) { toast(t("The file is too large to import (over 100 MB)."), true); return null; }
        $("#asm-busy").hidden = false;
        const r = await this.kernel.importBody(await f.arrayBuffer(), f.name);
        if (!r.faces) { toast(t("No faces or solids were found in the file."), true); return null; }
        const pd = newPart(f.name.replace(/\.[^.]+$/, ""));
        pd.features.push({ id: "i", type: "import", name: "Imported1", file: f.name, brep: r.brep, ...(r.solids ? {} : { heal: true, tol: { v: 0.1 } }) });
        // A McMaster-Carr download keeps its part number and a link to buy it.
        const head = /\.(step|stp)$/i.test(f.name) ? new TextDecoder().decode(await f.slice(0, 65536).arrayBuffer()) : "";
        const v = mcmasterPart(f.name, head);
        if (v) { tagVendor(pd, v); toast(t("{vendor} part {number}: the BOM lists it with a link to buy it.", { vendor: v.vendor, number: v.number })); }
        return { pd };
      }
      toast(t("Insert a MöbiusCAD part or assembly, or a STEP, IGES or BREP model."), true);
      return null;
    } catch (err) { toast(t("{name} could not be read: {msg}", { name: f.name, msg: t((err as Error).message) }), true); return null; }
    finally { $("#asm-busy").hidden = true; }
  }

  /**
   * The key of an embedded source with this content, or a new one (FR-ASM-005). With `file`, only a source read from a file
   * of that name is shared: another file is another part even when its content is the same, as in other CAD apps (exam #87).
   */
  private sourceKey(pd: PartDoc, asm?: AsmDoc, file?: string) {
    const json = JSON.stringify(asm ?? pd);
    return Object.entries(this.doc!.parts).find(([, p]) => JSON.stringify(p.asm ?? p.doc) === json && !!p.asm === !!asm && (file === undefined || p.file === file))?.[0] ?? uid(asm ? "s_" : "p_");
  }

  /** Replace component (FR-ASM-008): another file in its place; mates find their faces by name where they can. */
  replaceComponent(id: string, file?: File) {
    const run = async (src: Source, file: string) => {
      if (!this.doc) return;
      const key = this.sourceKey(src.pd, src.asm, file), base = file.replace(/\.[^.]+$/, "") || src.pd.name;
      this.change(d => {
        d.parts[key] ??= { name: base, file, doc: src.pd, ...(src.asm ? { asm: src.asm } : {}) };
        const c = d.components.find(x => x.id === id);
        if (!c) return;
        c.part = key;
        // The next free number: the same file inserted before may be another part entry.
        const used = new Set(d.components.filter(x => x !== c).map(x => x.name));
        let n = 1;
        while (used.has(`${base}<${n}>`)) n++;
        c.name = `${base}<${n}>`;
        for (const k of Object.keys(d.parts)) if (!partUsed(d, k)) delete d.parts[k];
      });
      // The new part's faces are known once it is built: count the lost mates then, not against the old faces (exam #88).
      do await this.idle; while (this.building);
      if (!this.doc) return;
      const missing = this.solveDoc(this.doc).missing;
      const lost = (this.doc.mates ?? []).filter(m => this.mateOn(m, id) && missing.includes(m.id)).length;
      if (lost) toast(t("{n} mate could not find its face on the new component.|{n} mates could not find their faces on the new component.", { n: lost }), "warn");
    };
    if (file) { void this.readSource(file).then(src => { if (src) void run(src, file.name); }); return; }
    this.askSource((src, name) => void run(src, name), ...this.popupAt);
  }

  // ---------- linked components (FR-ASM-003, FR-IO-011) ----------

  /** Parts whose linked file was not found the last time links were updated (view state). */
  private missingLinks = new Set<string>();
  /** Why a reference in `missingLinks` shows its copy, when not simply missing. */
  private refWhy = new Map<string, RefWhy>();
  private linkCount() { return Object.values(this.doc?.parts ?? {}).filter(p => p.link).length; }
  private pickFile(run: (f: File) => void) { askFile(SOURCE_TYPES, run); }

  /** Link a component's part to a file: its document is read from the file now and on every Update links. */
  linkComponent(id: string, file?: File) {
    const run = async (f: File) => {
      const c = this.comp(id);
      if (!c || !this.doc) return;
      const hash = await hashBytes(await f.arrayBuffer());
      const src = await this.readSource(f);
      if (!src || !this.doc) return;
      if (!!this.doc.parts[c.part]?.asm !== !!src.asm) { toast(t("Link a part to a part file and a sub-assembly to an assembly file."), true); return; }
      const path = folderPath((f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name);
      this.missingLinks.delete(c.part);
      this.change(d => {
        const p = d.parts[c.part];
        if (!p) return;
        p.doc = src.pd;
        if (src.asm) p.asm = src.asm;
        p.file = f.name;
        p.link = { path, hash };
        delete p.virtual;
      });
      toast(t("{name} is linked to {file}.", { name: c.name, file: path }));
    };
    if (file) void run(file); else this.pickFile(f => void run(f));
  }

  /** Embed: the part keeps its current document and forgets the file. */
  /** Make virtual: the component lives in the assembly's file from now on; off: the next Save gives it a file again. */
  setVirtual(key: string, on: boolean) {
    const name = this.doc?.parts[key]?.name ?? "";
    this.missingLinks.delete(key);
    this.change(d => {
      const p = d.parts[key];
      if (!p) return;
      if (on) { if (p.asm && p.link) liftLinks(p.asm, p.link.path); delete p.link; p.virtual = true; } else delete p.virtual;
    });
    this.renderTree();
    toast(on ? t("{name} is stored in the assembly now. Changes to its own file no longer reach it.", { name }) : t("{name} gets its own file when the assembly is saved.", { name }), undefined, { label: t("Undo"), run: () => this.undo() });
  }

  setLink(key: string, link: { path: string; hash: string } | null) {
    this.missingLinks.delete(key);
    this.change(d => { const p = d.parts[key]; if (!p) return; if (link) p.link = link; else delete p.link; });
    this.renderTree();
  }

  /**
   * Update links (FR-IO-011): pick the assembly's folder; each linked file is found by its path (or by its
   * name), read again when its content changed, and marked missing when it is not there.
   */
  updateLinks(files?: File[]) {
    const run = async (list: File[]) => {
      if (!this.doc) return;
      const want = new Set(Object.values(this.doc.parts).filter(p => p.link).map(p => p.link!.path.split("/").at(-1)!.toLowerCase()));
      let found: (LinkFile & { file: File })[] = [];
      $("#asm-busy").hidden = false;
      try {
        // Only files that could be a link are read and hashed.
        found = await Promise.all(list.filter(f => want.has(f.name.toLowerCase())).map(async f =>
          ({ path: folderPath((f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name), hash: await hashBytes(await f.arrayBuffer()), file: f })));
      } finally { $("#asm-busy").hidden = true; }
      const plan = planLinks(this.doc.parts, found);
      const fresh = new Map<string, { pd: PartDoc; asm?: AsmDoc; link: LinkFile; name: string }>();
      for (const [key, lf] of plan.update) {
        const f = found.find(x => x.path === lf.path)!.file;
        const src = await this.readSource(f);
        if (src && this.doc && !!src.asm === !!this.doc.parts[key]?.asm) fresh.set(key, { ...src, link: lf, name: f.name });
        else plan.missing.push(key);
      }
      this.missingLinks = new Set(plan.missing);
      this.refWhy.clear();
      if (fresh.size) this.change(d => { for (const [key, v] of fresh) { const p = d.parts[key]; if (!p) continue; p.doc = v.pd; if (v.asm) p.asm = v.asm; p.file = v.name; p.link = v.link; } });
      else this.renderTree();
      toast(t("Links: {u} updated, {s} unchanged, {m} missing.", { u: fresh.size, s: plan.same.length, m: plan.missing.length }), plan.missing.length ? "warn" : undefined);
    };
    if (files) { void run(files); return; }
    askFiles({ folder: true }, fs => void run(fs));
  }

  setSuppressed(id: string, on: boolean) {
    this.change(d => { const c = d.components.find(x => x.id === id); if (c) { if (on) c.suppressed = true; else delete c.suppressed; } });
    // a part whose file is missing is asked for again once a component of it is back
    if (this.folder && this.missingLinks.size) this.renderRefsBar();
  }
  /** Transparency (FR-ASM-025): the shown parts of each component take its opacity. */
  private applyOpacity() {
    const v = this.host.viewer, comps = new Map((this.expanded?.doc.components ?? []).map(c => [c.id, c]));
    const iso = this.isolated;
    this.shownIds.forEach((id, i) => {
      const p = v.parts[i];
      if (!p) return;
      // Isolate (gap list A1/A2): the others are hidden or faded, view only.
      const out = !!iso && !iso.ids.has(topOf(id));
      let op = comps.get(id)?.opacity ?? 1;
      if (out && iso!.mode === "trans") op = Math.min(op, ISO_FADE);
      let changed = p.opacity !== op;
      p.opacity = op;
      if (out && iso!.mode === "hide" && p.visible) { p.visible = false; this.isoHid.add(p); changed = true; }
      else if (!(out && iso!.mode === "hide") && this.isoHid.has(p)) { p.visible = true; this.isoHid.delete(p); changed = true; }
      if (changed) v.applyPartAppearance(p);
    });
    v.invalidate();
  }

  /** Isolate (gap list A1/A2): top-level components kept; the rest hidden or see-through until Exit Isolate. View only. */
  private isolated: { ids: Set<string>; mode: "hide" | "trans" } | null = null;
  private isoHid = new Set<object>();

  isolate(ids: string[] | null, mode: "hide" | "trans" = "hide") {
    const keep = (ids ?? []).filter(id => this.comp(id));
    this.isolated = keep.length ? { ids: new Set(keep), mode } : null;
    this.applyOpacity();
    this.renderIsoBar();
  }

  isolation() { return this.isolated ? { ids: [...this.isolated.ids], mode: this.isolated.mode } : null; }

  private renderIsoBar() {
    document.getElementById("asm-iso")?.remove();
    const iso = this.isolated;
    if (!iso || !this.doc) return;
    const bar = document.createElement("div");
    bar.id = "asm-iso";
    bar.className = "asm-iso";
    bar.setAttribute("role", "group");
    bar.setAttribute("aria-label", t("Isolate"));
    bar.innerHTML = `<span>${esc(t("Isolated: {n}", { n: iso.ids.size }))}</span>`
      + `<select data-iso="mode" aria-label="${esc(t("The others"))}"><option value="hide"${iso.mode === "hide" ? " selected" : ""}>${esc(t("Others hidden"))}</option><option value="trans"${iso.mode === "trans" ? " selected" : ""}>${esc(t("Others transparent"))}</option></select>`
      + `<button type="button" data-iso="exit">${esc(t("Exit Isolate"))}</button>`;
    // The focus leaves the select after a choice: Chrome keeps Esc for a focused select, and Esc must exit Isolate.
    bar.querySelector("select")!.addEventListener("change", e => { const sel = e.target as HTMLSelectElement; this.isolate([...iso.ids], sel.value as "hide" | "trans"); sel.blur(); });
    bar.querySelector("button")!.addEventListener("click", () => this.isolate(null));
    document.getElementById("viewport")?.append(bar);
  }
  setOpacity(id: string, op: number | null) { this.change(d => { const c = d.components.find(x => x.id === id); if (c) { if (op !== null && op < 1) c.opacity = op; else delete c.opacity; } }); }

  /** Assembly configurations (FR-ASM-026). */
  addAsmConfig() {
    const n = (this.doc?.configs?.length ?? 1) + 1;
    let id = "";
    this.change(d => { id = addConfig(d, `${t("Configuration")} ${n}`, uid("cf_")); });
    return id;
  }
  activateAsmConfig(id: string) { if (this.doc?.activeConfig !== id) this.change(d => { activateConfig(d, id); }); }
  deleteAsmConfig(id: string) {
    if ((this.doc?.configs?.length ?? 0) < 2) { toast(t("An assembly keeps at least one configuration."), true); return; }
    this.change(d => { deleteConfig(d, id); });
  }

  /** The part configurations a component can use (its part's own list), and the one it uses. */
  partConfigs(id: string): { names: string[]; current: string | null } {
    const c = this.comp(id), pd = c && this.doc?.parts[c.part]?.doc;
    return { names: pd?.configs?.map(x => x.name) ?? [], current: pd?.config ?? null };
  }

  /** Uses another configuration of the component's part: a part entry with that configuration active (FR-ASM-026). */
  setComponentConfig(id: string, name: string) {
    const c = this.comp(id), entry = c && this.doc?.parts[c.part];
    if (!c || !entry || entry.asm || entry.doc.config === name || !entry.doc.configs?.some(x => x.name === name)) return;
    const pd = structuredClone(entry.doc);
    activatePartConfig(pd, name);
    refreshExprs(pd);
    const key = this.sourceKey(pd);
    this.change(d => {
      d.parts[key] ??= { ...structuredClone(entry), doc: pd };
      const x = d.components.find(q => q.id === id);
      if (x) x.part = key;
      for (const k of Object.keys(d.parts)) if (!partUsed(d, k)) delete d.parts[k];
    });
  }

  /** Display states (FR-ASM-025). */
  addDisplayState() {
    const n = (this.doc?.states?.length ?? 1) + 1;
    let id = "";
    this.change(d => { id = addState(d, `${t("Display State")} ${n}`, uid("ds_")); });
    return id;
  }
  activateDisplayState(id: string) { if (this.doc?.activeState !== id) this.change(d => { activateState(d, id); }); }
  deleteDisplayState(id: string) {
    if ((this.doc?.states?.length ?? 0) < 2) { toast(t("An assembly keeps at least one display state."), true); return; }
    this.change(d => { deleteState(d, id); });
  }
  /** The name a tree row can change, and how: the assembly's planes, components, mates and every other named item, and what a component holds (its planes, origin and features). */
  private nameOf(id: string): { value: string; empty?: string; problem?(v: string): string; set(v: string): void } | null {
    const doc = this.doc;
    if (!doc) return null;
    const ref = rowRef(doc, id), std = ref && stdKeyOf(ref.face), rf = rowFeature(id);
    /** What a component holds, changed in the entry itself: every copy of it follows. */
    const inside = (comp: string, fn: (d: PartDoc | AsmDoc) => void) => {
      const key = this.entryOf(comp)?.c.part;
      if (key) this.change(a => { const e = entryAt(a, key); if (e) fn(e.asm ?? e.doc); });
    };
    if (ref && std) {
      const e = ref.comp === ASM_HOME ? null : this.entryOf(ref.comp)?.e, at = ref.comp === ASM_HOME ? doc : e?.asm ?? e?.doc;
      return at ? { value: stdLabel(at, std), empty: t(STD_LABEL[std]), set: v => (at === doc ? this.change(d => setStdName(d, std, v, t(STD_LABEL[std]))) : inside(ref.comp, d => setStdName(d, std, v, t(STD_LABEL[std])))) } : null;
    }
    if (rf && !id.startsWith("cg:")) {
      const ft = this.featureOf(rf.comp, rf.feature), pl = ft ? undefined : this.entryOf(rf.comp)?.e.asm?.planes?.find(p => p.id === rf.feature);
      if (pl) return { value: pl.name, set: v => inside(rf.comp, d => { const p = (d as AsmDoc).planes?.find(x => x.id === pl.id); if (p) p.name = v; }) };
      return ft && {
        value: featureLabel(ft.f.name),
        problem: v => { const p = featureNameProblem(ft.d, rf.feature, v, featureLabel); return p ? t(p.key, p.params) : ""; },
        set: v => this.changePart(rf.comp, d => renameFeature(d, rf.feature, v)),
      };
    }
    const named = (d: AsmDoc): { name: string } | undefined => [d.states, d.configs, d.mates, d.components, d.patterns, d.explodes, d.features, d.planes].flatMap(l => (l ?? []) as { id: string; name: string }[]).find(x => x.id === id);
    const it = named(doc);
    return it ? { value: it.name, set: v => this.change(d => { const x = named(d); if (x) x.name = v; }) } : null;
  }

  /** Rename in place (F2, the menu, or a second slow click on the name). */
  private renameState(id: string) {
    const name = $("#asm-tree").querySelector<HTMLElement>(`.ft-row[data-id="${CSS.escape(id)}"] .ft-name`), n = this.nameOf(id);
    if (!name || !n) return;
    clearTimeout(this.slowTimer);
    hideCtxBar();
    renameField(name, {
      value: n.value, empty: n.empty, problem: n.problem,
      done: v => {
        if (v !== null && v !== n.value && (v || n.empty)) n.set(v);
        else this.renderTree();
        $("#asm-tree").querySelector<HTMLElement>(`.ft-row[data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
      },
    });
  }

  /** The assembly this sub-assembly was opened from, and how to show it again (set by the document tabs). */
  returnTo: { label: string; back(): void } | null = null;
  setReturn(r: { label: string; back(): void } | null) {
    this.returnTo = r;
    let bar = document.getElementById("asm-ret");
    if (!r || !this.doc) { bar?.remove(); return; }
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "asm-ret";
      bar.className = "mc-ro";
      bar.setAttribute("role", "status");
      document.getElementById("tab-asm")!.prepend(bar);
      bar.addEventListener("click", e => { if ((e.target as Element).closest("[data-a=ret]")) this.returnTo?.back(); });
    }
    if (bar.dataset.of === r.label + t("Return to assembly")) return;
    bar.dataset.of = r.label + t("Return to assembly");
    bar.innerHTML = `<span>${esc(t("Opened from {asm}", { asm: r.label }))}</span><button class="btn small primary" data-a="ret">${esc(t("Return to assembly"))}</button>`;
  }

  /** The part entry a shown component stands for, sub-assembly components included; null for a derived one (a mirrored copy). */
  /** A sub-assembly inside a sub-assembly: the flat list the view shows holds only the parts in it. */
  private nestedAsm(id: string): Component | null {
    const steps = id.split("/");
    let d: AsmDoc | undefined = this.doc ?? undefined, c: Component | undefined, key = "";
    if (steps.length < 2) return null;
    for (const s of steps) { c = d?.components.find(x => x.id === s); if (!c) return null; key = key ? `${key}/${c.part}` : c.part; d = d!.parts[c.part]?.asm; }
    return d && c ? { ...c, id, part: key } : null;
  }

  private entryOf(id: string) {
    const c = this.anyComp(id) ?? this.nestedAsm(id);
    if (!c || !this.doc) return null;
    // An opposite-hand copy is made from the part it mirrors: that is the document to open and edit.
    const e = entryAt(this.doc, c.part), src = e ? null : c.part.replace(/~m\d$/, ""), from = src && entryAt(this.doc, src);
    return e ? { c, e } : from ? { c: { ...c, part: src! }, e: from } : null;
  }

  /**
   * Open part, Edit in context and Open sub-assembly (FR-ASM-007): the document gets a tab of its own beside the
   * assembly's. What is edited there is in the assembly as soon as the assembly is shown again, as one undo step.
   */
  editPart(id: string, inContext = false, edit?: OpenRequest["edit"]) {
    const doc = this.doc, got = this.entryOf(id);
    if (!doc || !got || !this.host.openLinked) return;
    const { c, e } = got, key = c.part, ext = e.asm ? ASM_EXT : PART_EXT;
    // the ghosts are taken while the view still shows this assembly
    const ctx = inContext && !e.asm ? this.contextOf(c.id) : undefined;
    void (async () => {
      const path = linkPath(doc, key), at = path && this.folder && await folderAccess(this.folder, false) === "granted" ? this.folder : null;
      const handle = at ? await fileIn(at, path!) : null, folder = at && e.asm ? await folderIn(at, path!) : null;
      if (this.doc !== doc) return;
      const own = copyDoc(e.asm ?? e.doc), was = path ? this.refBase.get(path.toLowerCase()) : undefined;
      this.host.openLinked!({
        doc: own, key, ctx, edit, handle: handle ?? undefined, folder: folder ?? undefined,
        refBase: folder ? baseFrom(this.refBase, path!) : undefined,
        fileName: handle?.name ?? (e.file?.toLowerCase().endsWith(ext) ? e.file.split("/").at(-1)! : `${e.name}${ext}`),
        unsaved: !!handle && was !== undefined && was !== toJson(own),
      });
    })();
  }

  /** A sub-assembly of another open assembly, in this tab: Save writes its own file when it has one. */
  openLinked(r: OpenRequest) {
    this.load(r.doc as AsmDoc, r.fileName, r.handle ?? null, r.folder ?? null, r.refBase ?? new Map());
    if (r.unsaved) { this.savedAt = ""; this.renderAll(); }
    if (r.folder) { void rememberAsmFolder(r.doc.id, r.folder); void this.refreshRefs(); }
  }

  /** Whether the entry's copy in the assembly is what its file holds, as last read or written. */
  private static fileHolds(base: RefBase, doc: AsmDoc, key: string) {
    const path = linkPath(doc, key), e = entryAt(doc, key);
    return !!path && !!e && base.get(path.toLowerCase()) === toJson(e.asm ?? e.doc);
  }
  static savedEntry(tab: AsmTab, key: string) { return AsmController.fileHolds(tab.refBase, tab.doc, key); }

  /** Edit in context on a part open in a tab: the components around it as this assembly shows them now. */
  freshContext(host: string): PartContext | null { return this.building || !this.comp(host) ? null : this.contextOf(host) ?? null; }

  // ---------- Insert part in place (FR-ASM-031) ----------

  /** New part in place: the name typed in its panel and what is wrong with it. */
  private placing: { name: string; err?: string } | null = null;

  /** A part name no part of this assembly uses: Part1, Part2… */
  private freePartName() {
    return nextPartName(this.usedPartNames());
  }

  private usedPartNames() {
    const used = new Set<string>();
    for (const p of Object.values(this.doc?.parts ?? {})) {
      used.add(p.name.toLowerCase());
      if (p.file) used.add(p.file.replace(/\.[^.]+$/, "").replace(/^.*\//, "").toLowerCase());
    }
    return used;
  }

  /** What is wrong with a new part's name (it becomes its file name), or "". */
  private partNameProblem(name: string) {
    const n = name.trim();
    if (!n) return t("Type a name for the part.");
    if (BAD_FILE_CHARS.test(n)) return t("A file name cannot hold \\ / : * ? \" < > |.");
    if (this.usedPartNames().has(n.toLowerCase())) return t("A part of this assembly is already called {name}.", { name: n });
    return "";
  }

  /**
   * Insert part in place (FR-ASM-031), as in other CAD apps: a new part is made inside the assembly and opened in
   * the context of the others. A flat face clicked first takes its first sketch (an external reference that
   * follows the face); with none, the part starts at the assembly origin. The part's origin is the assembly's
   * origin and the component is fixed there (the in-place mate). Nothing is added until the part comes back with
   * something in it, so cancelling leaves the assembly as it was.
   */
  startPlacing() {
    if (!this.doc) return;
    this.closeTools();
    this.placing = { name: this.freePartName() };
    this.renderAll();
    requestAnimationFrame(() => { const i = document.querySelector<HTMLInputElement>("#asm-pm [data-pn]"); i?.focus(); i?.select(); });
  }

  private renderPlacePanel() {
    const pm = $("#asm-pm"), r = this.placing!;
    pm.hidden = false;
    pm.dataset.id = "placePart";
    pm.innerHTML = `<div class="pm-head pm-top"><h3>${esc(t("Insert part in place"))}</h3><span class="pm-okc"><button class="pm-ok" data-a="ok" title="${esc(t("Place at the assembly origin (Enter)"))}" aria-label="${esc(t("Place at the assembly origin (Enter)"))}">✓</button><button class="pm-cancel" data-a="cancel" title="${esc(t("Cancel (Esc)"))}" aria-label="${esc(t("Cancel (Esc)"))}">✕</button></span></div>`
      + `<fieldset class="pm-group"><legend>${esc(t("New part"))}</legend><label class="pm-field"><span>${esc(t("Name"))}</span><input type="text" data-pn value="${esc(r.name)}" spellcheck="false" translate="no" aria-describedby="asm-pn-err"${r.err ? ' aria-invalid="true"' : ""} /></label>`
      + `<p id="asm-pn-err" class="pm-err" role="alert"${r.err ? "" : " hidden"}>${esc(r.err ?? "")}</p>`
      + `<p class="pm-help muted">${esc(this.doc?.components.length ? t("Click a flat face of a component: the first sketch goes on it and follows it.") : t("No component to sketch on yet: use a plane of the assembly origin."))}</p>`
      + `<p class="pm-help muted">${esc(t("Or sketch on a plane of the assembly origin:"))}</p>`
      + `<div class="pm-planes">${(["XY", "XZ", "YZ"] as const).map(s => `<button class="btn small" data-std="${s}">${esc(stdLabel(this.doc, s))}</button>`).join("")}</div>`
      + `<div class="pm-bare"><button class="btn small" data-a="origin">${esc(t("Start without a sketch"))}</button></div>`
      + `<p class="pm-help muted">${esc(t("It opens in its own tab. Return to assembly adds it, fixed in place, and Save writes its own file beside the assembly."))}</p></fieldset>`;
    const ni = pm.querySelector<HTMLInputElement>("[data-pn]")!;
    ni.addEventListener("input", () => {
      r.name = ni.value;
      if (r.err) { r.err = this.partNameProblem(r.name) || undefined; const e = pm.querySelector<HTMLElement>("#asm-pn-err")!; e.textContent = r.err ?? ""; e.hidden = !r.err; if (r.err) ni.setAttribute("aria-invalid", "true"); else ni.removeAttribute("aria-invalid"); }
    });
    ni.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); this.placePart(); } else if (e.key === "Escape") { e.preventDefault(); this.closeTools(); } });
    pm.querySelector("[data-a=ok]")!.addEventListener("click", () => this.placePart());
    pm.querySelector("[data-a=origin]")!.addEventListener("click", () => this.placePart());
    pm.querySelectorAll<HTMLElement>("[data-std]").forEach(b => b.addEventListener("click", () => this.placePart({ std: b.dataset.std as "XY" | "XZ" | "YZ" })));
    pm.querySelector("[data-a=cancel]")!.addEventListener("click", () => this.closeTools());
  }

  /** While placing: the flat face under the pointer is lit, so it is clear what a click takes. */
  private placeHover = 0;
  private hoverPlace(x: number, y: number) {
    if (!this.placing || this.placeHover) return;
    this.placeHover = requestAnimationFrame(() => {
      this.placeHover = 0;
      if (!this.placing) return;
      this.clearPicks();
      const hit = this.host.partAt(x, y);
      const sid = hit && this.shownIds[hit.idx], face = hit && this.faceNames[hit.idx]?.[hit.face], c = sid ? this.anyComp(sid) : undefined;
      const ok = !!(c && face && this.geo.get(c.part)?.get(face)?.k === "plane");
      this.host.viewer.renderer.domElement.style.cursor = ok ? "pointer" : "";
      if (!ok || !hit) return;
      const part = this.host.viewer.parts[hit.idx], f = part?.data.faces[hit.face];
      if (!part || !f) return;
      const P = part.data.positions, I = part.data.index, pos: number[] = [];
      for (let tr = f.triStart; tr < f.triStart + f.triCount; tr++) for (let k = 0; k < 3; k++) { const v = I[tr * 3 + k]; pos.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x1f78ff, transparent: true, opacity: 0.45, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false }));
      mesh.userData.matePick = true;
      mesh.userData.placeHover = true;
      mesh.renderOrder = 5;
      part.group.add(mesh);
      this.host.viewer.invalidate();
    });
  }

  /** A click while placing: a flat face of a component takes the first sketch. */
  private pickPlaceFace(x: number, y: number) {
    const hit = this.host.partAt(x, y);
    const pl = hit || !this.placing ? null : this.planes.planeAt(x, y);
    if (pl) { this.placeOn(rowRef(this.doc!, pl)!); return; }
    if (!this.placing || !hit) return;
    const sid = this.shownIds[hit.idx], face = this.faceNames[hit.idx]?.[hit.face], c = this.anyComp(sid);
    const g = c && face ? this.geo.get(c.part)?.get(face) : undefined;
    if (!c || !face || g?.k !== "plane") { toast(t("Pick a flat face: the first sketch goes on it."), true); return; }
    const w = placeGeo(g, c.tf) as { p: V3; n: V3 };
    this.placePart({ comp: sid, face, label: c.name, p: w.p, n: unit(w.n) });
  }

  /** Insert part in place with its first sketch on a plane of the assembly or of a component. */
  private placeOn(ref: MateRef) {
    const s = ref.comp === ASM_HOME ? STD_PLANES.find(x => x[1] === ref.face) : null;
    if (s) { this.placePart({ std: s[0] }); return; }
    const f = this.planes.frame(ref);
    if (!f) { toast(t("Pick a flat face: the first sketch goes on it."), true); return; }
    this.placePart({ comp: ref.comp, face: ref.face, label: `${ref.comp === ASM_HOME ? t("Assembly") : this.anyComp(ref.comp)?.name ?? ""}: ${this.planes.name(ref)}`, p: f.o, n: f.n });
  }

  /** The Plane command: a click takes what is under the pointer, an edge or a vertex before the face, a plane where no component is. */
  private pickForPlane(x: number, y: number) {
    const eh = this.host.edgeAt?.(x, y) ?? null, hit = this.host.partAt(x, y), idx = eh?.idx ?? hit?.idx;
    const name = eh ? this.edgeRefName(eh) : null;
    const pl = hit || name ? null : this.planes.planeAt(x, y);
    const ref = pl ? rowRef(this.doc!, pl) : idx === undefined ? null : name ? { comp: this.shownIds[idx], face: name } : hit && this.faceNames[hit.idx]?.[hit.face] ? { comp: this.shownIds[hit.idx], face: this.faceNames[hit.idx][hit.face] } : null;
    if (ref) this.takePlaneRef(ref);
  }
  private takePlaneRef(ref: MateRef) { if (this.planes.take(ref)) { this.drawPicks(); this.renderPanel(); } }

  /** A plane or origin row of the tree clicked while a command picks: it goes where a face would. */
  private takeRow(ref: MateRef): boolean {
    if (this.planes.draft) this.takePlaneRef(ref);
    else if (this.mating) this.takeMateRef(ref);
    else if (this.patterning) { if (this.patterning.focus !== "dir") this.patterning.focus = "dir"; this.takeDirRef(ref); }
    else if (this.placing) this.placeOn(ref);
    else return false;
    return true;
  }

  startPlane(edit?: AsmPlane, first?: MateRef) {
    if (!this.doc) return;
    // A plane or origin selected before the command is its first reference, as elsewhere.
    const sel = !edit && !first && this.selected ? rowRef(this.doc, this.selected) : null;
    this.closeTools();
    this.planes.start(edit, first ?? sel ?? undefined);
    this.renderAll();
    this.drawPicks();
  }

  /** Shows or hides a plane of the assembly in the view (one undo step). */
  private togglePlane(id: string) {
    // what is hidden does not stay lit as the selected row
    if (this.selected === id && !this.planeHidden(id)) this.selected = null;
    this.change(d => {
      if (id.startsWith("std:")) {
        const k = id.slice(4) as StdPlane, l = (d.stdShown ?? []).filter(x => x !== k);
        if (l.length === (d.stdShown ?? []).length) l.push(k);
        if (l.length) d.stdShown = l; else delete d.stdShown;
        return;
      }
      const p = d.planes?.find(x => x.id === id);
      if (p) { if (p.hidden) delete p.hidden; else p.hidden = true; }
    });
  }
  private planeHidden(id: string) { return id.startsWith("std:") ? !this.doc?.stdShown?.includes(id.slice(4) as StdPlane) : !!this.doc?.planes?.find(p => p.id === id)?.hidden; }

  /** Deletes a plane with what cannot stand without it, after asking when there is something. */
  private async deletePlane(id: string) {
    const d0 = this.doc, p = d0?.planes?.find(x => x.id === id);
    if (!d0 || !p) return;
    const hit = (r: MateRef) => r.comp === ASM_HOME && planeIdOf(r.face) === id, u = usersOf(d0, hit);
    const names = [...u.planes.map(x => x.name), ...(d0.mates ?? []).filter(m => u.mates.includes(m.id)).map(m => m.name), ...(d0.patterns ?? []).filter(x => u.patterns.includes(x.id)).map(x => x.name)];
    if (names.length && !(await confirmModal(t("Delete {name}? What stands on it goes too: {names}.", { name: p.name, names: names.join(", ") })))) return;
    this.change(d => {
      const gone = new Set([id, ...u.planes.map(x => x.id)]);
      d.planes = d.planes!.filter(x => !gone.has(x.id)); if (!d.planes.length) delete d.planes;
      if (d.mates) { d.mates = d.mates.filter(m => !u.mates.includes(m.id)); if (!d.mates.length) delete d.mates; }
      if (d.patterns) { d.patterns = d.patterns.filter(x => !u.patterns.includes(x.id)); if (!d.patterns.length) delete d.patterns; }
    });
    if (this.selected === id) this.selected = null;
    this.renderAll();
  }

  /** The normal of the selected plane, for Normal to (N). */
  selectedPlaneNormal(): V3 | null { const r = this.doc && this.selected ? rowRef(this.doc, this.selected) : null; return r ? this.planes.frame(r)?.n ?? null : null; }

  /** What can be done with a plane row: icons for the toolbar, and the right-click menu's list. */
  private planeItems(id: string): [string, () => void][] {
    const doc = this.doc!, ref = rowRef(doc, id)!, own = doc.planes?.find(p => p.id === id), f = this.planes.frame(ref);
    if (id === "origin" || id.endsWith("|@o:O")) return [[t("Rename"), () => this.renameState(id)]];
    // A part's own reference plane is a feature of that part as well.
    const rf = rowFeature(id), feat = rf ? this.featureItems(rf.comp, rf.feature) as [string, () => void][] : [];
    return [
      ...feat.slice(0, 1),
      ...(own ? [[t("Edit plane"), () => this.startPlane(own)] as [string, () => void]] : []),
      ...(ref.comp === ASM_HOME ? [[this.planeHidden(id) ? t("Show") : t("Hide"), () => this.togglePlane(id)] as [string, () => void]] : []),
      ...(f ? [[t("Normal to"), () => this.host.normalTo?.(f.n)], [t("Offset plane…"), () => this.startPlane(undefined, ref)], [t("Section view here"), () => this.host.sectionAt?.(f.o, f.n)], [t("New part on this plane"), () => { this.startPlacing(); this.placeOn(ref); }]] as [string, () => void][] : []),
      ...(own?.size ? [[t("Size to the model"), () => this.change(d => { const p = d.planes?.find(x => x.id === id); if (p) delete p.size; })] as [string, () => void]] : []),
      ...(feat.length ? [] : [[t("Rename"), () => this.renameState(id)] as [string, () => void]]),
      ...(own ? [[t("Delete"), () => void this.deletePlane(id)] as [string, () => void]] : []),
      ...feat.slice(1),
    ];
  }

  /** The tree by keyboard, a plane's faint outline while its row is under the pointer, and clicks on planes in the view. */
  private bindPlaneRows() {
    const tree = $("#asm-tree"), canvas = this.host.viewer.renderer.domElement;
    const hover = (id: string | null) => { if (this.planes.hover !== id) { this.planes.hover = id; this.planes.draw(); } };
    tree.addEventListener("pointerover", e => { const id = (e.target as HTMLElement).closest<HTMLElement>(".ft-row")?.dataset.id ?? ""; hover(this.doc && rowRef(this.doc, id) ? id : null); });
    tree.addEventListener("pointerleave", () => hover(null));
    tree.addEventListener("keydown", e => {
      const r = e.target as HTMLElement;
      if (!r.classList.contains("ft-row") || e.ctrlKey || e.metaKey || e.altKey) return;
      const rows = [...tree.querySelectorAll<HTMLElement>(".ft-row[data-id]")].filter(x => x.offsetParent), i = rows.indexOf(r);
      const to = e.key === "ArrowDown" ? rows[i + 1] : e.key === "ArrowUp" ? rows[i - 1] : e.key === "Home" ? rows[0] : e.key === "End" ? rows[rows.length - 1] : undefined;
      if (to) { e.preventDefault(); r.tabIndex = -1; to.tabIndex = 0; to.focus(); return; }
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        const tw = r.querySelector<HTMLElement>("[data-a=twist]");
        if (tw && (tw.getAttribute("aria-expanded") === "true") !== (e.key === "ArrowRight")) { e.preventDefault(); tw.click(); }
        return;
      }
      if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
        e.preventDefault();
        const b = r.getBoundingClientRect();
        r.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: b.left + 30, clientY: b.bottom }));
        return;
      }
      if (e.key !== "Enter" && e.key !== " ") return;
      // While a command picks, Enter on a row it already took (or cannot take) is the command's ✓.
      const id = r.dataset.id!, ref = this.doc && rowRef(this.doc, id);
      if (this.picking && e.key === "Enter" && (!ref || this.planeMarks().some(([m]) => m.comp === ref.comp && m.face === ref.face))) return;
      e.preventDefault(); e.stopPropagation();
      // Enter edits a feature, as in the part's own tree; Space selects it.
      const rf = rowFeature(id);
      if (rf && e.key === "Enter" && !this.picking) { this.editFeatureOf(rf.comp, rf.feature); return; }
      r.click();
    });
    let d: { x: number; y: number; id: string } | null = null;
    window.addEventListener("pointerdown", e => {
      d = null;
      if (e.button !== 0 || e.target !== canvas || !this.doc || this.picking || this.moving || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || this.simHook?.active() || (this.host.measureTool?.() ?? "select") !== "select") return;
      const id = this.planes.planeAt(e.clientX, e.clientY);
      if (id) d = { x: e.clientX, y: e.clientY, id };
    }, true);
    window.addEventListener("pointerup", e => {
      const k = d;
      d = null;
      if (k && e.button === 0 && Math.hypot(e.clientX - k.x, e.clientY - k.y) < 4) setTimeout(() => { if (this.doc && !this.picking) this.selectPlane(k.id, k); }, 0);
      // A click beside everything lets a selected plane go.
      else if (e.button === 0 && e.target === canvas && this.doc && !this.picking && this.selected && rowRef(this.doc, this.selected) && !this.host.partAt(e.clientX, e.clientY) && this.lastDown && Math.hypot(e.clientX - this.lastDown.x, e.clientY - this.lastDown.y) < 4) { this.selected = null; this.renderTree(); this.renderBar(); }
    }, true);
    window.addEventListener("pointerdown", e => { this.lastDown = { x: e.clientX, y: e.clientY }; }, true);
  }
  private lastDown: { x: number; y: number } | null = null;

  /** Selects a plane's row and shows its toolbar. */
  private selectPlane(id: string, at?: { x: number; y: number }) {
    this.clearPicked();
    this.selected = id;
    this.renderTree();
    this.renderBar();
    const items = this.planeItems(id).filter(([l]) => l !== t("Rename") && l !== t("Delete") && l !== t("Size to the model")).map(([label, run]) => ({ label, run }));
    if (at) { showCtxBar(items, at); return; }
    const row = $("#asm-tree").querySelector<HTMLElement>(`.ft-row[data-id="${CSS.escape(id)}"]`), box = $("#asm-tree").parentElement;
    if (row && box && !this.moving) { const r = row.getBoundingClientRect(); showCtxBar(items, { x: box.getBoundingClientRect().right, y: r.top + r.height / 2 }, true); }
  }

  /** Makes the new part and opens it in context; `on` = the face its first sketch goes on (world mm). */
  private placePart(on?: { comp: string; face: string; label: string; p: V3; n: V3 } | { std: "XY" | "XZ" | "YZ" }) {
    const r = this.placing, doc = this.doc;
    if (!r || !doc || !this.host.openLinked) return;
    const err = this.partNameProblem(r.name);
    if (err) { r.err = err; this.renderPanel(); document.querySelector<HTMLInputElement>("#asm-pm [data-pn]")?.focus(); return; }
    const name = r.name.trim(), file = `${name}${PART_EXT}`;
    const pd = newPart(name), key = uid("p_"), id = uid("c_");
    // The ghosts are taken while the view still shows this assembly.
    const ctx = this.contextOf(id, { tf: IDENTITY, part: key });
    this.placing = null;
    this.clearPicks();
    this.host.viewer.renderer.domElement.style.cursor = "";
    this.renderAll();
    // The part's origin is the assembly's, so an assembly origin plane is the part's own standard plane.
    const first: PlaneRef | undefined = !on ? undefined : "std" in on ? { std: on.std } : { ctx: { comp: on.comp, face: on.face, host: id, label: on.label, p: on.p, n: on.n } };
    this.host.openLinked({ doc: pd, fileName: file, key, ctx, first, place: { id } });
  }

  /**
   * Edit in context (FR-ASM-030): the other shown components as the modeller sees them, in world mm, with
   * their face names and the planes of their flat faces. Components that use the same part are left out
   * (a part cannot reference itself).
   */
  private contextOf(id: string, fresh?: { tf: Tf; part: string }): PartContext | undefined {
    const c = fresh ? { id, tf: fresh.tf, part: fresh.part } : this.comp(id);
    if (!c) return undefined;
    const comps: CtxComp[] = [];
    const v = new THREE.Vector3();
    this.shownIds.forEach((sid, i) => {
      const top = this.comp(topOf(sid)), part = this.host.viewer.parts[i], names = this.faceNames[i];
      const own = this.anyComp(sid);
      if (!top || top.id === c.id || !part || !names || !part.mesh.visible || own?.part === c.part) return;
      part.mesh.updateMatrixWorld(true);
      const m = part.mesh.matrixWorld, src = part.data.positions, pos = new Float32Array(src.length);
      for (let k = 0; k < src.length; k += 3) { v.set(src[k], src[k + 1], src[k + 2]).applyMatrix4(m); pos[k] = v.x; pos[k + 1] = v.y; pos[k + 2] = v.z; }
      const nm = new THREE.Matrix3().getNormalMatrix(m);
      const faces = part.data.faces.map((f, j) => {
        const out: CtxComp["faces"][number] = { triStart: f.triStart, triCount: f.triCount, name: names[j] ?? "" };
        if (f.type === "plane" && f.normal) {
          const p = new THREE.Vector3(...f.centroid).applyMatrix4(m), n = new THREE.Vector3(...f.normal).applyMatrix3(nm).normalize();
          out.plane = { p: [p.x, p.y, p.z], n: [n.x, n.y, n.z] };
        }
        return out;
      });
      // Its edges (lines, circles, arcs and other curves) for Convert Entities in context, with the middle in its own part coordinates.
      const w = (q: V3): V3 => { v.set(q[0], q[1], q[2]).applyMatrix4(m); return [v.x, v.y, v.z]; };
      const wd = (q: V3): V3 => { const n = new THREE.Vector3(q[0], q[1], q[2]).applyMatrix3(nm).normalize(); return [n.x, n.y, n.z]; };
      const back = own ? invert(own.tf) : null;
      const edges: NonNullable<CtxComp["edges"]> = [];
      for (const e of part.data.edges) {
        const a = names[e.faces[0]], b = names[e.faces[1]];
        if (!a || !b || !back) continue;
        const g = moveEdgeGeo(e, w, wd), pts = new Float32Array(e.pts.length);
        for (let k = 0; k < e.pts.length; k += 3) pts.set(w([e.pts[k], e.pts[k + 1], e.pts[k + 2]]), k);
        edges.push({ ...g, faces: [a, b], pts, hint: applyPoint(back, g.mid) });
      }
      comps.push({ comp: sid, label: own?.name ?? sid, positions: pos, index: part.data.index.slice(), faces, edges });
    });
    const planes = [...(this.doc?.planes ?? []).map(p => `${ASM_HOME}|@pl:${p.id}`), ...(this.doc?.components ?? []).flatMap(x => componentPlanes(this.doc!, x).map(p => `${x.id}|${p.face}`))];
    return { host: c.id, tf: c.tf.slice(), comps, planes };
  }

  /**
   * Moves the unlocked external references of in-context parts (FR-ASM-030) to where their faces are now:
   * the face's plane from the learnt part geometry, placed by its component, seen from the host component.
   * Returns whether a part changed (the document is changed in place).
   */
  private syncContext(doc: AsmDoc): boolean {
    // The flattened document of this very state: a change moves sub-assemblies before the build learns it.
    const flat = (doc === this.doc && this.expanded ? this.expanded : this.expand(doc)).doc;
    return syncAsmContext(doc, flat, { face: (k, f) => this.geo.get(k)?.get(f), edges: k => this.edgeGeo.get(k) }).changed > 0;
  }

  /** A component of `doc` by id, pattern and sub-assembly instances included. */
  private anyCompIn(doc: AsmDoc, id: string): Component | undefined {
    return (doc === this.doc ? this.anyComp(id) : doc.components.find(x => x.id === id) ?? this.anyComp(id)) ?? undefined;
  }

  setColor(id: string, color: V3 | null) { this.setColors([id], color); }

  /** Colours the components (null = back to their parts' own colours) as one undo step. */
  setColors(ids: string[], color: V3 | null) {
    this.change(d => { for (const c of d.components) if (ids.includes(c.id)) { if (color) c.color = [...color]; else delete c.color; } });
    // still selected, but the new colour is what there is to see now
    this.unlit();
  }

  private pickColor(cs: Component[]) {
    const c = cs[0];
    const d = c && this.doc?.parts[c.part]?.doc;
    if (c) pickColour(c.color ?? d?.color ?? materialTone(d?.material) ?? NO_COLOR, v => this.setColors(cs.map(x => x.id), v));
  }

  /** The components whose colour the shown parts `idx` take (a pattern's copies follow their seed), and every shown part that follows them. */
  colourOwners(idx: number[]): { ids: string[]; parts: number[] } {
    const owner = (i: number) => {
      let id = topOf(this.shownIds[i] ?? "");
      while (id && !this.comp(id) && id.includes("~")) id = id.split("~")[1] ?? "";
      return this.comp(id) ? id : "";
    };
    const ids = [...new Set(idx.map(owner).filter(Boolean))];
    return { ids, parts: this.shownIds.map((_, i) => i).filter(i => ids.includes(owner(i))) };
  }

  private comp(id: string | null) { return id ? this.doc?.components.find(c => c.id === id) ?? null : null; }
  /** The pointer over the view canvas (client px), for Shift+D. */
  private pointer: { x: number; y: number } | null = null;
  /** Where Shift+D put the breadcrumbs; null = top left of the view. */
  private crumbAt: { x: number; y: number } | null = null;

  /**
   * Selection breadcrumbs (FR-SEL-009) for assemblies: after a click on the model, the chain from the face up to the
   * assembly (face → part feature → component → its sub-assemblies → assembly) at the top left of the view. A click
   * on a component selects it as in the tree, a right-click opens its menu.
   */
  private showCrumbs(hit: { idx: number; face: number } | null) {
    const list: { id: string; icon: string; label: string; info?: boolean }[] = [];
    const sid = hit ? this.shownIds[hit.idx] : undefined;
    if (this.doc && sid && hit) {
      const src = this.expanded?.doc ?? this.doc, own = this.anyComp(sid) ?? src.components.find(x => x.id === sid);
      list.push({ id: "", icon: icon("face"), label: t("Face") });
      const part = own ? src.parts[own.part]?.doc : undefined, fid = this.faceNames[hit.idx]?.[hit.face]?.split(":")[0];
      const f = fid ? part?.features.find(x => x.id === fid) : undefined;
      if (f) list.push({ id: featRow(sid, f.id), icon: featureGlyph(f), label: featureLabel(f.name) });
      const parts = sid.split("/");
      for (let k = parts.length; k >= 1; k--) {
        const id = parts.slice(0, k).join("/"), c = this.anyComp(id) ?? src.components.find(x => x.id === id);
        if (c) list.push({ id, icon: k === parts.length && !src.parts[c.part]?.asm ? icon("part") : icon("subasm"), label: c.name });
      }
      list.push({ id: "asm", icon: icon("assembly"), label: this.fileStem() });
    }
    let el = document.getElementById("asm-crumbs");
    if (list.length < 3) { el?.remove(); this.crumbAt = null; return; }
    if (!el) {
      el = document.createElement("nav");
      el.id = "asm-crumbs";
      el.className = "mc-crumbs";
      el.setAttribute("aria-label", t("Selection breadcrumbs"));
      $("#asm-bar").append(el);
    }
    el.innerHTML = list.map((c, i) => (i ? `<span class="mc-crumb-sep" aria-hidden="true">›</span>` : "")
      + (c.id ? `<button class="mc-crumb" data-id="${esc(c.id)}" translate="no">` : `<span class="mc-crumb here"${i ? "" : ` aria-current="true"`} translate="no">`)
      + `${c.icon}${esc(c.label)}${c.id ? "</button>" : "</span>"}`).join("");
    this.placeCrumbs();
    el.querySelectorAll<HTMLElement>(".mc-crumb[data-id]").forEach(b => {
      const id = b.dataset.id!;
      b.addEventListener("click", () => this.selectCrumb(id));
      b.addEventListener("contextmenu", e => {
        e.preventDefault();
        this.selectCrumb(id);
        const c = this.comp(id), rf = rowFeature(id);
        if (rf) this.popup(this.featureItems(rf.comp, rf.feature), e.clientX, e.clientY);
        else if (c) this.menu(c, e.clientX, e.clientY);
      });
    });
  }

  private hideCrumbs() { this.showCrumbs(null); }

  /** Selects what a breadcrumb names, as a click on its tree row does. */
  private selectCrumb(id: string) {
    const rf = rowFeature(id);
    if (rf) { this.showFeature(rf.comp, rf.feature); return; }
    this.selected = this.anyComp(id) ? id : null;
    this.renderTree();
    this.renderBar();
    document.querySelector(`#asm-tree .ft-row[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "nearest" });
  }

  private placeCrumbs() {
    const el = document.getElementById("asm-crumbs"), at = this.crumbAt;
    if (!el) return;
    el.classList.toggle("at-cursor", !!at);
    if (!at) { el.style.left = el.style.top = ""; return; }
    const vr = this.host.vp.getBoundingClientRect(), w = el.offsetWidth || 120, h = el.offsetHeight || 40;
    el.style.left = `${Math.max(vr.left + 4, Math.min(at.x + 12, vr.right - w - 4))}px`;
    el.style.top = `${Math.max(vr.top + 4, Math.min(at.y + 16, vr.bottom - h - 4))}px`;
  }

  /** A component or a pattern instance. */
  private anyComp(id: string | null) { return id ? this.comp(id) ?? this.expanded?.doc.components.find(c => c.id === id) ?? null : null; }

  /** Flexible sub-assembly (FR-ASM-006): its own mates solve in this assembly; rigid puts its parts back where it has them. */
  setFlexible(id: string, on: boolean) {
    this.change(d => { const c = d.components.find(x => x.id === id); if (!c || !d.parts[c.part]?.asm) return; if (on) c.flexible = true; else { delete c.flexible; delete c.subTfs; } });
  }
  setFixed(id: string, fixed: boolean) { this.change(d => { const c = d.components.find(x => x.id === id); if (c) { if (fixed) c.fixed = true; else delete c.fixed; } }); }
  /**
   * Hide/show under the cursor (FR-UI-105): Tab hides the component under the cursor, Shift+Tab shows a hidden one
   * there, holding Ctrl+Shift+Tab draws the hidden ones see-through so a click shows one. Hidden components are not
   * shown, so each keeps a ghost of the meshes it had when it was hidden.
   */
  private ghostGroup = new THREE.Group();
  private tabPointer: { x: number; y: number; in: boolean } = { x: 0, y: 0, in: false };

  private bindTabHide() {
    const v = this.host.viewer, cv = v.renderer.domElement;
    this.ghostGroup.visible = false;
    v.scene.add(this.ghostGroup);
    cv.addEventListener("pointermove", e => { this.tabPointer = { x: e.clientX, y: e.clientY, in: true }; });
    cv.addEventListener("pointerleave", () => { this.tabPointer.in = false; });
    const showGhosts = (on: boolean) => { if (this.ghostGroup.visible !== on) { this.ghostGroup.visible = on; v.invalidate(); } };
    window.addEventListener("keydown", e => {
      if (e.key !== "Tab" || e.altKey || !this.doc || this.picking || this.moving || !this.tabPointer.in) return;
      const tg = e.target as HTMLElement;
      if (!(tg === document.body || tg === document.documentElement || tg === cv || tg.id === "viewport")) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && !e.shiftKey) return;
      e.preventDefault(); e.stopPropagation();
      if (mod) { showGhosts(true); return; }
      const { x, y } = this.tabPointer;
      if (e.shiftKey) {
        const id = this.ghostAt(x, y);
        if (id) this.setHidden(id, false); else toast(t("No hidden component under the cursor."));
        return;
      }
      const hit = this.host.partAt(x, y), id = hit ? topOf(this.shownIds[hit.idx] ?? "") : "";
      if (id && this.comp(id)) this.setHidden(id, true);
    }, true);
    window.addEventListener("keyup", e => { if (e.key === "Tab" || e.key === "Control" || e.key === "Shift" || e.key === "Meta") showGhosts(false); });
    window.addEventListener("blur", () => showGhosts(false));
    window.addEventListener("pointerdown", e => {
      if (!this.ghostGroup.visible || e.button !== 0 || e.target !== cv) return;
      const id = this.ghostAt(e.clientX, e.clientY);
      if (!id) return;
      e.preventDefault(); e.stopPropagation();
      this.setHidden(id, false);
    }, true);
  }

  /**
   * Several components at once (FR-SEL-007/008): Ctrl+click in the tree or the view adds or removes one, and a left
   * drag from empty space in the view draws a box (left to right: components wholly inside; right to left: those
   * it touches; Ctrl adds). Empty = the one `selected` component, as before. Picked components are tinted blue.
   */
  private picked: string[] = [];
  private boxDrag: SelDrag | null = null;

  /** The components a command acts on: the picked ones, else the selected one. */
  /** Ctrl+C: the selected top-level components (their parts go along, so they paste into another assembly too). */
  private copyComponents(): boolean {
    const doc = this.doc, ids = this.selection().filter(id => !id.includes("/"));
    if (!doc || !ids.length) return false;
    const comps = ids.map(id => doc.components.find(c => c.id === id)).filter((c): c is Component => !!c);
    compClip = { comps: JSON.parse(JSON.stringify(comps)) as Component[], parts: Object.fromEntries(comps.map(c => [c.part, JSON.parse(JSON.stringify(doc.parts[c.part]))])) };
    toast(t("Copied {n} components. Ctrl+V adds them again.", { n: comps.length }));
    return true;
  }

  /** Ctrl+V: new instances of the copied components, as a CAD app pastes them: free (not fixed, no mates), turned as the
   *  originals and moved together so the first lands where a new component goes. */
  private pasteComponents() {
    const clip = compClip;
    if (!this.doc || !clip?.comps.length) return;
    const at = this.host.viewer.parts.length ? this.insertPoint() : [0, 0, 0];
    const o = clip.comps[0].tf;
    this.addCopies(clip, [at[0] - o[3], at[1] - o[7], at[2] - o[11]]);
  }

  /** New free instances of components, moved by d, as one undo step; they end up selected. */
  private addCopies(clip: NonNullable<typeof compClip>, d: number[]) {
    const made: string[] = [];
    this.change(doc => {
      for (const c of clip.comps) {
        doc.parts[c.part] ??= JSON.parse(JSON.stringify(clip.parts[c.part]));
        const base = doc.parts[c.part]?.name || c.name.replace(/<\d+>$/, "");
        const n = doc.components.filter(x => x.name.startsWith(`${base}<`)).length + 1;
        const tf = [...c.tf] as Tf;
        tf[3] += d[0]; tf[7] += d[1]; tf[11] += d[2];
        const id = uid("c_");
        doc.components.push({ id, name: `${base}<${n}>`, part: c.part, tf, ...(c.color ? { color: c.color } : {}), ...(c.opacity !== undefined ? { opacity: c.opacity } : {}) });
        made.push(id);
      }
    });
    this.selected = made[0];
    this.picked = made.length > 1 ? made : [];
    this.renderTree();
    this.renderStatus();
  }

  selection(): string[] {
    const ok = this.picked.filter(id => this.comp(id));
    if (ok.length) return ok;
    return this.selected && this.comp(this.selected) ? [this.selected] : [];
  }

  /** Makes `ids` the picked components (the last one is also the selected one) and redraws the tint and the tree. */
  setPicked(ids: string[]) {
    const order = new Map((this.doc?.components ?? []).map((c, i) => [c.id, i]));
    this.picked = [...new Set(ids)].filter(id => order.has(id));
    this.ctrlFaces = this.ctrlFaces.filter(q => q.loose || this.picked.includes(q.top));
    if (this.picked.length) this.selected = this.picked[this.picked.length - 1];
    else if (this.selected && this.comp(this.selected) && ids.length === 0) this.selected = null;
    this.drawPicked();
    this.renderTree();
    this.renderBar();
  }

  /** Nothing selected, in the tree and in the view (Esc, a click on empty space). */
  private unselect() {
    if (!this.picked.length && !this.selected && !this.ctrlFaces.length) return;
    this.ctrlFaces = [];
    this.selected = null;
    hideCtxBar();
    this.setPicked([]);
    this.renderStatus();
  }

  /** Faces, edges, vertices and planes Ctrl+clicked before a command, in order: Mate starts with them. */
  private ctrlFaces: EarlyRef[] = [];
  /** The face of the last plain click on a component: with that component selected, the first of the Ctrl+clicked ones. */
  private lastFace: EarlyRef | null = null;
  private faceSeen(x: number, y: number): EarlyRef | null {
    const hit = this.host.partAt(x, y), eh = this.host.edgeAt?.(x, y) ?? null;
    // An edge counts a few pixels beside its part too, where no face is under the pointer.
    const at = hit?.point ?? [0, 0, 0], ref = (eh && (!hit || eh.idx === hit.idx) ? this.refOfPick({ ...eh, point: at }) : null) ?? (hit && this.refOfPick({ idx: hit.idx, face: hit.face, point: at }));
    if (!ref) return null;
    const top = topOf(ref.comp);
    return { top, ref, ...(hit ? { point: hit.point } : {}), ...(this.comp(top) ? {} : { loose: true }) };
  }
  private sameRef(a: MateRef, b: MateRef) { return a.comp === b.comp && a.face === b.face; }

  /** The first pick, made with a plain click: the selected component's face, or the selected plane's row. */
  private takeFirstPick() {
    if (this.ctrlFaces.length || this.picked.length > 1) return;
    const plane = this.doc && this.selected ? rowRef(this.doc, this.selected) : null, measured = this.selected ? [] : this.host.measured?.() ?? [];
    let first: EarlyRef | null = plane ? { top: "", ref: plane, loose: true } : this.lastFace?.top === this.selected ? this.lastFace : null;
    // An edge clicked just beside its part selects no component, but it is measured.
    if (measured.length === 1) { const ref = this.refOfPick(measured[0]); if (ref) first = { top: topOf(ref.comp), ref, point: measured[0].point, loose: true }; }
    if (first) this.ctrlFaces = [first];
  }

  /**
   * Ctrl+click on a component in the view: adds it to the selection with the face, edge or vertex under the pointer, a
   * further face of a picked component too; the same place again takes that one out, and the component with its last one.
   */
  private ctrlPick(x: number, y: number, id: string) {
    this.takeFirstPick();
    const sel = this.selection(), f = this.faceSeen(x, y), i = f ? this.ctrlFaces.findIndex(q => this.sameRef(q.ref, f.ref)) : -1, had = this.ctrlFaces.some(q => q.top === id);
    if (i >= 0) this.ctrlFaces.splice(i, 1);
    else if (f && (had || !sel.includes(id))) this.ctrlFaces.push(f);
    else if (sel.includes(id)) this.ctrlFaces = this.ctrlFaces.filter(q => q.top !== id);
    const stays = this.ctrlFaces.some(q => q.top === id) || !sel.includes(id);
    this.host.clearMeasure?.();
    this.setPicked(stays ? [...sel.filter(q => q !== id), id] : sel.filter(q => q !== id));
    this.renderStatus();
  }

  /** Ctrl+click on a plane (its row or in the view) or on a pattern's copy: picked for the next mate, or taken out again. */
  private toggleEarly(p: EarlyRef) {
    if (this.picking) return;
    this.takeFirstPick();
    const i = this.ctrlFaces.findIndex(q => this.sameRef(q.ref, p.ref));
    if (i >= 0) this.ctrlFaces.splice(i, 1); else this.ctrlFaces.push({ ...p, loose: true });
    // A plane's row picked first is one of the picks now, not the selected row.
    if (this.selected && !this.comp(this.selected)) this.selected = null;
    hideCtxBar();
    this.drawPicks();
    this.renderTree();
    this.renderStatus();
  }
  private pickPlaneEarly(key: string) { const ref = this.doc && rowRef(this.doc, key); if (ref) this.toggleEarly({ top: "", ref }); }

  /**
   * The mate reference of a clicked edge, vertex or face, or null when the solver has no use for it. A curved edge is a
   * path (FR-MMT-004), a face with no plane, axis or point a cam profile when it bounds one (FR-MMT-005).
   */
  private refOfPick(p: SeenPick): MateRef | null {
    const id = this.shownIds[p.idx], c = id ? this.anyComp(id) : null, geo = c && this.geo.get(c.part);
    if (!c || !geo) return null;
    let key: string | null = null;
    if (p.edge !== undefined && p.edge >= 0) key = this.edgeRefName({ idx: p.idx, edge: p.edge, ...(p.end !== undefined ? { end: p.end } : {}) }) ?? this.pathRefAt(p.idx, p.edge);
    else if (p.face !== undefined && p.face >= 0) { const name = this.faceNames[p.idx]?.[p.face]; key = name && geo.has(name) ? name : this.camRefAt(p.idx, p.face); }
    else {
      // A measured point: the vertex there, else the round edge it is the centre of.
      const tf = this.shownTf[id] ?? c.tf, near = (q: V3) => Math.hypot(...applyPoint(tf, q).map((v, i) => v - p.point[i])) <= 1e-3 * this.size();
      for (const [k, g] of geo) { if (refKind(k) === "vertex" && near(g.p)) { key = k; break; } if (!key && refKind(k) === "edge" && g.k === "axis" && g.c && near(g.p)) key = k; }
    }
    return key && geo.has(key) ? { comp: id, face: key } : null;
  }

  /**
   * What was picked before Mate (Ctrl+clicked, or two measured one after the other), when two of the picks are on different
   * components: the mate starts with them, as in other CAD apps. One alone is left out: it may only have been a look at it.
   */
  private earlyPicks(): { refs: MateRef[]; point?: V3 } | null {
    const list: { ref: MateRef; point?: V3 }[] = this.ctrlFaces.length > 1 ? this.ctrlFaces : this.selection().length > 1 ? [] : (this.host.measured?.() ?? []).flatMap(p => { const ref = this.refOfPick(p); return ref ? [{ ref, point: p.point }] : []; });
    if (new Set(list.map(q => this.refHome(q.ref))).size < 2) return null;
    return { refs: list.map(q => ({ ...q.ref })), point: list.filter(q => q.point).at(-1)?.point };
  }

  /** Ctrl+click on a row: adds the component to the selection, or takes it out. */
  private togglePick(id: string) {
    const cur = this.selection();
    this.setPicked(cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id]);
  }

  /**
   * Ctrl+press on a component: a click picks it with the others (or takes it out), a drag makes a copy, as in other CAD
   * apps. All the picked components are copied when the pressed one is among them.
   */
  private ctrlDown(e: PointerEvent, id: string, start: THREE.Vector3, ray: (e: PointerEvent) => THREE.Ray) {
    const v = this.host.viewer, x0 = e.clientX, y0 = e.clientY, sel = this.selection();
    const ids = (sel.includes(id) ? sel : [id]).filter(x => this.comp(x));
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(v.camera.getWorldDirection(new THREE.Vector3()), start);
    const d = new THREE.Vector3();
    let ghost: THREE.Group | null = null;
    const move = (m: PointerEvent) => {
      if (!ghost) {
        if (Math.hypot(m.clientX - x0, m.clientY - y0) < 5) return;
        ghost = new THREE.Group();
        ghost.userData.copyDrag = ids.length;
        const mat = new THREE.MeshLambertMaterial({ color: 0x4dabf7, transparent: true, opacity: 0.55 });
        this.shownIds.forEach((s, i) => {
          const part = v.parts[i];
          if (!part || !ids.includes(topOf(s)) || !part.group.visible) return;
          const g = new THREE.Mesh(part.mesh.geometry, mat);
          part.mesh.updateWorldMatrix(true, false);
          g.matrixAutoUpdate = false;
          g.matrix.copy(part.mesh.matrixWorld);
          ghost!.add(g);
        });
        v.scene.add(ghost);
      }
      m.stopPropagation();
      const q = ray(m).intersectPlane(plane, new THREE.Vector3());
      if (q) { d.copy(q).sub(start); ghost.position.copy(d); }
      v.invalidate();
    };
    const end = (drop: boolean) => {
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("keydown", esc, true);
      const was = ghost;
      if (ghost) { v.scene.remove(ghost); (ghost.children[0] as THREE.Mesh | undefined)?.material && ((ghost.children[0] as THREE.Mesh).material as THREE.Material).dispose(); ghost = null; v.invalidate(); }
      if (!drop || !this.doc) return;
      if (!was) { this.ctrlPick(x0, y0, id); return; }
      const comps = ids.map(x => this.comp(x)!).filter(Boolean);
      this.addCopies({ comps: JSON.parse(JSON.stringify(comps)) as Component[], parts: {} }, [d.x, d.y, d.z]);
    };
    const up = (m: PointerEvent) => { if (m.button !== 0) return; m.stopPropagation(); end(true); };
    const esc = (k: KeyboardEvent) => { if (k.key !== "Escape") return; k.stopPropagation(); k.preventDefault(); end(false); };
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("keydown", esc, true);
  }

  private clearPicked() {
    if (!this.picked.length && !this.ctrlFaces.length) return;
    this.picked = [];
    if (this.ctrlFaces.length) { this.ctrlFaces = []; this.renderStatus(); }
    this.drawPicked();
  }

  /** Whether a shown component belongs to a tree row: itself, a child of a sub-assembly, or a copy a pattern made. */
  private lit(sid: string, row: string) { return sid === row || sid.startsWith(`${row}/`) || sid.startsWith(`${row}~`); }

  /**
   * Shows the selected tree rows in the view: components, a pattern's copies and what an exploded view moves tinted, the
   * faces of a mate in the Mate panel's colours, the faces an assembly feature cut.
   */
  private drawPicked() {
    const v = this.host.viewer, d = this.doc;
    if (!d) return;
    const picked = this.whole ? this.picked : [], row = this.whole && !picked.length ? this.selected : null;
    const on = picked.length ? picked : row && (this.anyComp(row) || d.patterns?.some(p => p.id === row)) ? [row] : d.explodes?.find(x => x.id === row)?.steps.flatMap(x => x.comps) ?? [];
    v.tint.show(on.length ? this.shownIds.flatMap((sid, i) => { const name = on.find(r => this.lit(sid, r)), part = v.parts[i]; return name && part ? [{ part, name }] : []; }) : []);
    if (!this.picking) this.drawPicks();
  }

  /** Left press on empty space with Smart measure and no tool open: the orbit controls sit this drag out. */
  private boxDown(e: PointerEvent) {
    const v = this.host.viewer, canvas = v.renderer.domElement;
    if (e.button !== 0 || e.pointerType !== "mouse" || e.target !== canvas || e.altKey || e.shiftKey) return;
    // Show a region… takes a box from anywhere, on parts too (FR-ASM-043)
    if (this.regioning && this.doc && !this.picking) {
      v.controls.enabled = false;
      this.boxDrag = new SelDrag(e.clientX, e.clientY, false, lassoMode());
      return;
    }
    if (!this.doc || !document.getElementById("app")?.classList.contains("asm") || this.picking || this.moving || this.ghostGroup.visible) return;
    if ((this.host.measureTool?.() ?? "select") !== "select" || !v.controls.enabled || !v.controls.enableRotate || !v.parts.length) return;
    if (this.host.partAt(e.clientX, e.clientY)) return;
    v.controls.enabled = false;
    this.boxDrag = new SelDrag(e.clientX, e.clientY, e.ctrlKey || e.metaKey, lassoMode());
  }

  private boxMove(e: PointerEvent) {
    this.boxDrag?.move(e.clientX, e.clientY);
  }

  private boxUp(e: PointerEvent) {
    const b = this.boxDrag;
    if (!b || e.button !== 0) return;
    this.boxDrag = null;
    this.host.viewer.controls.enabled = true;
    if (this.regioning) {
      if (!b.drawn) return;
      const area = b.end(e.clientX, e.clientY);
      e.stopPropagation();
      if (area) this.showRegion(area.area);
      return;
    }
    // A click on empty space ends a selection of several components.
    if (!b.drawn) {
      const edge = b.add ? this.faceSeen(e.clientX, e.clientY) : null;
      if (edge) { if (edge.loose) this.toggleEarly(edge); else this.ctrlPick(e.clientX, e.clientY, edge.top); } else if (!b.add) this.unselect();
      return;
    }
    const got = b.end(e.clientX, e.clientY);
    e.stopPropagation();
    if (got) this.boxSelect(got.area, got.crossing, b.add);
  }

  /** The top-level components a screen box takes: wholly inside (window) or touched (crossing). Hidden ones are left out. */
  boxComponents(where: Rect | SelArea, crossing: boolean): string[] {
    const r: SelArea = "has" in where ? where : rectRegion(where);
    const v = this.host.viewer, cr = v.renderer.domElement.getBoundingClientRect(), cam = v.camera, q = new THREE.Vector3();
    const all = new Map<string, boolean>(), touch = new Set<string>();
    this.shownIds.forEach((sid, i) => {
      const id = topOf(sid), p = v.parts[i];
      if (!p || !this.comp(id) || !p.group.visible) return;
      p.mesh.updateMatrixWorld(true);
      const pos = p.mesh.geometry.getAttribute("position"), m = p.mesh.matrixWorld;
      let whole = true, any = false;
      for (let k = 0; k < pos.count; k++) {
        q.set(pos.getX(k), pos.getY(k), pos.getZ(k)).applyMatrix4(m).project(cam);
        const ok = q.z >= -1 && q.z <= 1 && r.has(cr.left + ((q.x + 1) / 2) * cr.width, cr.top + ((1 - q.y) / 2) * cr.height);
        if (ok) any = true; else whole = false;
        if (crossing ? any : !whole) break;
      }
      if (!pos.count) whole = false;
      all.set(id, (all.get(id) ?? true) && whole);
      if (any) touch.add(id);
    });
    // A face larger than the box has no corner in it: probe what is seen inside.
    if (crossing) for (const [x, y] of regionProbe(r, 400, 6)) {
      const hit = this.host.partAt(x, y), id = hit ? topOf(this.shownIds[hit.idx] ?? "") : "";
      if (id && this.comp(id)) touch.add(id);
    }
    const take = (id: string) => crossing ? touch.has(id) || all.get(id) === true : all.get(id) === true;
    return (this.doc?.components ?? []).map(c => c.id).filter(take);
  }

  boxSelect(r: Rect | SelArea, crossing: boolean, add: boolean) {
    const ids = this.boxComponents(r, crossing);
    this.setPicked(mergeSel(add ? this.selection() : [], ids, add));
    if (!ids.length && !add) toast(t("Nothing in the box"));
  }

  /** The menu for several picked components: each command acts on all of them, as one undo step. */
  private multiMenu(ids: string[], x: number, y: number) {
    const each = (f: (c: Component) => void) => this.change(d => { for (const c of d.components) if (ids.includes(c.id)) f(c); });
    const cs = ids.map(id => this.comp(id)!).filter(Boolean);
    const n = cs.length;
    this.popup([
      ...(cs.some(c => !c.hidden) ? [[t("Hide components ({n})", { n }), () => { for (const c of cs) if (!c.hidden) this.keepGhost(c.id); each(c => { c.hidden = true; }); }] as [string, () => void]] : []),
      ...(cs.some(c => c.hidden) ? [[t("Show components ({n})", { n }), () => each(c => { delete c.hidden; })] as [string, () => void]] : []),
      ...(cs.some(c => !c.fixed) ? [[t("Fix"), () => each(c => { c.fixed = true; })] as [string, () => void]] : []),
      ...(cs.some(c => c.fixed) ? [[t("Float"), () => each(c => { delete c.fixed; })] as [string, () => void]] : []),
      ...(cs.some(c => !c.suppressed) ? [[t("Suppress"), () => each(c => { c.suppressed = true; })] as [string, () => void]] : []),
      ...(cs.some(c => c.suppressed) ? [[t("Unsuppress"), () => each(c => { delete c.suppressed; })] as [string, () => void]] : []),
      [t("Isolate"), () => this.isolate(ids, "hide")],
      [t("Make others transparent"), () => this.isolate(ids, "trans")],
      [t("Component colour ({n})…", { n }), () => this.pickColor(cs)],
      ...(cs.some(c => c.color) ? [[t("Reset colour"), () => this.setColors(ids, null)] as [string, () => void]] : []),
      [t("Delete components ({n})", { n }), () => void this.deleteComponents(ids)],
    ], x, y);
  }

  /** The right-click menu in the view: the picked components' when one of them is under the pointer, else that component's. */
  /** The name of the component a shown part belongs to, for Select other. */
  shownName(idx: number): string { return this.anyComp(this.shownIds[idx] ?? "")?.name ?? this.comp(topOf(this.shownIds[idx] ?? ""))?.name ?? ""; }

  /** "Select other…" when more than one face or edge lies under the pointer. */
  private otherRow(x: number, y: number): [string, () => void][] {
    return (this.host.othersUnder?.(x, y) ?? 0) > 1 ? [[t("Select other…"), () => this.host.selectOther!(x, y)]] : [];
  }

  /** Right-click while a panel picks in the view: its ✓ and ✕, and Select other for a face hidden behind the front one. */
  private pickMenu(x: number, y: number) {
    const btn = (k: string) => document.querySelector<HTMLButtonElement>(`#asm-pm .pm-top .pm-${k}`), ok = btn("ok");
    this.popup([
      ...(ok && !ok.disabled ? [[t("OK"), () => btn("ok")?.click()] as [string, () => void]] : []),
      [t("Cancel"), () => this.closeTools()],
      ...this.otherRow(x, y),
    ], x, y);
  }

  private viewMenu(x: number, y: number) {
    const hit = this.host.partAt(x, y), at = hit ? this.shownIds[hit.idx] ?? "" : "", id = topOf(at), c = this.comp(id);
    const pl = hit ? null : this.planes.planeAt(x, y);
    if (pl) { this.selectPlane(pl); this.popup(this.planeItems(pl), x, y); return; }
    if (!c && hit && this.entryOf(at)) {
      // A pattern or mirrored copy: what its row in the tree offers.
      this.clearPicked();
      this.selected = at;
      this.renderTree();
      this.renderBar();
      this.popup([...this.otherRow(x, y), ...this.faceFeatureItems(hit, at)], x, y, this.compIcons(at, x, y));
      return;
    }
    if (!c) return;
    if (this.picked.length > 1 && this.picked.includes(id)) { this.multiMenu(this.selection(), x, y); return; }
    this.clearPicked();
    this.selected = id;
    this.renderTree();
    this.renderBar();
    this.menu(c, x, y, at, [...this.otherRow(x, y), ...this.faceFeatureItems(hit!, at)]);
  }

  /** Deletes several components with their mates as one undo step. */
  async deleteComponents(ids: string[]) {
    const cs = ids.filter(id => this.comp(id));
    if (cs.length === 1) { await this.deleteComponent(cs[0]); return; }
    if (!cs.length || !(await confirmModal(t("Delete the selected components ({n}) from the assembly?", { n: cs.length })))) return;
    const gone = new Set(cs);
    this.change(d => {
      const lost = new Set(usersOf(d, r => gone.has(topOf(r.comp))).mates);
      d.components = d.components.filter(x => !gone.has(x.id));
      if (d.mates) { d.mates = d.mates.filter(m => !lost.has(m.id)); if (!d.mates.length) delete d.mates; }
      if (d.patterns) { for (const p of d.patterns) { p.seeds = p.seeds.filter(x => !gone.has(x)); if (p.dir && gone.has(p.dir.comp)) p.dir = null; } d.patterns = d.patterns.filter(p => p.seeds.length); if (!d.patterns.length) delete d.patterns; }
      if (d.explodes) for (const v of d.explodes) { for (const st of v.steps) st.comps = st.comps.filter(x => !gone.has(x) && ![...gone].some(g => x.includes(`~${g}~`))); v.steps = v.steps.filter(st => st.comps.length); }
      for (const k of Object.keys(d.parts)) if (!partUsed(d, k)) delete d.parts[k];
    });
    if (this.moving && gone.has(this.moving)) this.moving = null;
    if (this.selected && gone.has(this.selected)) this.selected = null;
    this.picked = [];
    this.drawPicked();
    this.renderAll();
  }

  /** Keeps see-through copies of the shown meshes of top-level component `id`. */
  private keepGhost(id: string) {
    this.dropGhost(id);
    const parts = this.host.viewer.parts;
    this.shownIds.forEach((sid, i) => {
      const p = parts[i];
      if (topOf(sid) !== id || !p) return;
      p.mesh.updateMatrixWorld(true);
      const g = p.mesh.geometry.clone();
      g.applyMatrix4(p.mesh.matrixWorld);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x8c99a6, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }));
      m.userData.ghost = id;
      m.renderOrder = 2300;
      this.ghostGroup.add(m);
    });
  }

  private dropGhost(id: string) {
    for (const o of [...this.ghostGroup.children]) if (o.userData.ghost === id) { this.ghostGroup.remove(o); const m = o as THREE.Mesh; m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
  }

  /** The still-hidden component whose ghost is under a screen point. */
  private ghostAt(x: number, y: number): string | null {
    const v = this.host.viewer, r = v.renderer.domElement.getBoundingClientRect();
    const rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), v.camera);
    const live = this.ghostGroup.children.filter(o => this.comp(o.userData.ghost)?.hidden);
    return (rc.intersectObjects(live, false)[0]?.object.userData.ghost as string | undefined) ?? null;
  }

  setHidden(id: string, hidden: boolean) {
    if (hidden) this.keepGhost(id);
    this.change(d => { const c = d.components.find(x => x.id === id); if (c) { if (hidden) c.hidden = true; else delete c.hidden; } });
  }

  async deleteComponent(id: string, confirm = true) {
    const c = this.comp(id);
    const mates = this.doc ? usersOf(this.doc, r => topOf(r.comp) === id).mates.length : 0;
    if (!confirm && !c) return;
    const ask = mates ? t("Delete {name} from the assembly? Its {n} mate goes too.|Delete {name} from the assembly? Its {n} mates go too.", { name: c?.name ?? "", n: mates }) : t("Delete {name} from the assembly?", { name: c?.name ?? "" });
    if (!c || (confirm && !(await confirmModal(ask)))) return;
    this.change(d => {
      const lost = new Set(usersOf(d, r => topOf(r.comp) === id).mates);
      d.components = d.components.filter(x => x.id !== id);
      if (d.mates) { d.mates = d.mates.filter(m => !lost.has(m.id)); if (!d.mates.length) delete d.mates; }
      if (d.patterns) { for (const p of d.patterns) { p.seeds = p.seeds.filter(x => x !== id); if (p.dir?.comp === id) p.dir = null; } d.patterns = d.patterns.filter(p => p.seeds.length); if (!d.patterns.length) delete d.patterns; }
      if (d.explodes) for (const v of d.explodes) { for (const st of v.steps) st.comps = st.comps.filter(x => x !== id && !x.includes(`~${id}~`)); v.steps = v.steps.filter(st => st.comps.length); }
      // A part no component uses any more leaves the file.
      for (const k of Object.keys(d.parts)) if (!partUsed(d, k)) delete d.parts[k];
    });
    if (this.moving === id) this.moving = null;
    if (this.selected === id) this.selected = null;
    this.renderAll();
  }

  /** The move panel (FR-MATE-002): position and rotation typed, or the component dragged in the view. */
  moveComponent(id: string) {
    if (!this.comp(id)) return;
    this.moving = id;
    this.selected = id;
    this.picked = [];
    this.drawPicked();
    this.renderAll();
  }

  // ---------- part files beside the assembly (references) ----------

  /** The assembly just opened references part files: read them from its folder, or ask for the folder. */
  private async attachFolder() {
    const doc = this.doc;
    if (doc && !hasRefs(doc) && foldersOk()) {
      // no part files to read: the results beside it only when the folder is known and open to us without asking
      const h = await asmFolder(doc.id);
      if (h && this.doc === doc && await folderAccess(h, false) === "granted") await this.resultsBeside(h);
      return;
    }
    if (!doc || !hasRefs(doc) || !foldersOk()) { if (doc && hasRefs(doc)) this.renderRefsBar(); return; }
    const h = await asmFolder(doc.id);
    if (this.doc !== doc) return;
    if (h && await folderAccess(h, true) === "granted") {
      this.folder = h;
      await this.refreshRefs(true);
      await this.resultsBeside(h);
      return;
    }
    this.folder = null;
    this.renderRefsBar(h);
  }

  /** The simulation results saved beside the assembly file in its folder ("<name>.mcadres"), read back. */
  private async resultsBeside(folder: FileSystemDirectoryHandle) {
    const doc = this.doc, name = this.fileName;
    if (!doc || !name) return;
    let bytes: Uint8Array | null = null;
    try { bytes = await fsaDir(folder).read(resultsName(name)); } catch { bytes = null; }
    if (bytes && this.doc === doc) await takeResults(doc.id, bytes);
  }

  /** Reads the referenced files again and takes in the ones that changed (on open quietly, else as an undo step). */
  async refreshRefs(opening = false): Promise<ResolveResult | null> {
    const doc = this.doc, folder = this.folder;
    if (!doc || !folder || this.refsBusy || !hasRefs(doc)) return null;
    if (await folderAccess(folder, false) !== "granted") return null;
    this.refsBusy = true;
    let r: ResolveResult;
    let moved: string[] = [];
    try {
      const dir = fsaDir(folder);
      r = await resolveRefs(doc, dir, this.refBase);
      // files renamed or moved within the folder take over their references
      // (a file that holds another part may mean ours was moved and another took its name)
      if (r.missing.length || r.foreign.length) {
        const m = await findMoved(r.doc, dir, [...r.missing, ...r.foreign]);
        if (m.found.length) {
          moved = m.found;
          const again = await resolveRefs(m.doc, dir, this.refBase);
          r = { ...again, updated: [...new Set([...r.updated, ...again.updated])], conflicts: [...new Set([...r.conflicts, ...again.conflicts])] };
        }
      }
    }
    catch { return null; }
    finally { this.refsBusy = false; }
    if (this.doc !== doc) return null;
    this.takeParts(r, opening, moved.length > 0);
    if (moved.length) toast(t("Found part files that were renamed or moved: {names}. Save the assembly to keep the new places.", { names: moved.join(", ") }), "success");
    return r;
  }

  /** Puts the parts read from files into the assembly and says what happened. */
  private takeParts(r: ResolveResult, opening: boolean, moved = false) {
    if (!this.doc) return;
    const clean = !this.dirty;
    this.missingLinks = new Set([...r.missing, ...r.foreign, ...r.damaged]);
    this.refWhy = new Map([...r.foreign.map(k => [k, "foreign"] as const), ...r.damaged.map(k => [k, "damaged"] as const)]);
    // moved files: an undo step, so the assembly asks to be saved with the new places
    if ((r.updated.length && !(opening && clean)) || moved) this.change(d => { d.parts = r.doc.parts; });
    else {
      // hashes moved on, or the assembly was just opened: no undo step, and an unsaved assembly stays unsaved
      const changed = JSON.stringify(r.doc.parts) !== JSON.stringify(this.doc.parts);
      const was = { ...this.doc };
      this.doc.parts = r.doc.parts;
      settleJoins(was, this.doc);
      if (clean) this.savedAt = snap(this.doc);
      if (changed && r.updated.length) this.rebuild();
      this.renderAll();
    }
    if (r.updated.length) toast(t("Updated from their files: {names}", { names: r.updated.join(", ") }), "success");
    if (r.conflicts.length) toast(t("Changed both here and in their files: {names}. Saving the assembly writes this version.", { names: r.conflicts.join(", ") }), "warn");
    this.renderRefsBar();
  }

  /** The strip was closed with its ✕ (until the next file opens). */
  private lightClosed = false;

  /**
   * The strip over the view while a large assembly is open lightweight (FR-ASM-041): how many components show,
   * Show a region… / Show all (FR-ASM-043) and Build all parts. Redrawn with the rest; its text changes only when it must.
   */
  private renderLightBar() {
    const old = document.getElementById("asm-light");
    if (!this.doc || (!this.light && !this.resolving) || this.lightClosed) { old?.remove(); return; }
    if (this.resolving) return;
    const all = this.doc.components.filter(c => !c.suppressed), shown = all.filter(c => !c.hidden).length, hidden = all.length - shown;
    const text = hidden
      ? t("Lightweight: {n} of {m} components shown, from their saved display meshes. Showing one loads only its part. Mates, measuring and other commands build all the parts first.", { n: shown, m: all.length })
      : t("Opened lightweight: {n} components shown from their saved display meshes. Mates, measuring and other commands build the parts first.", { n: all.length });
    const html = `<span role="status">${esc(this.lightLoading ? t("Loading {n} parts for the components just shown…", { n: this.lightLoading }) : text)}</span>`
      + `<button type="button" class="btn small" data-light="region" aria-pressed="${this.regioning}">${esc(this.regioning ? t("Drag a box…") : t("Show a region…"))}</button>`
      + (hidden ? `<button type="button" class="btn small" data-light="all">${esc(t("Show all ({n})", { n: hidden }))}</button>` : "")
      + `<button type="button" class="btn small primary" data-light="build">${esc(t("Build all parts"))}</button><button type="button" class="btn small" data-light="x" aria-label="${esc(t("Close"))}">✕</button>`;
    let bar = old;
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "asm-light";
      bar.className = "asm-iso asm-light";
      bar.addEventListener("click", e => {
        const b = (e.target as Element).closest<HTMLButtonElement>("[data-light]");
        switch (b?.dataset.light) {
          case "x": this.endRegion(); this.lightClosed = true; bar!.remove(); break;
          case "build": this.endRegion(); void this.resolve(); break;
          case "region": if (this.regioning) this.endRegion(); else this.startRegion(); break;
          case "all": this.showAllHidden(); break;
        }
      });
      document.getElementById("viewport")?.append(bar);
    }
    if (bar.dataset.html !== html) {
      const focus = (document.activeElement as HTMLElement | null)?.closest?.("#asm-light [data-light]") as HTMLElement | null;
      const key = focus?.dataset.light;
      bar.innerHTML = html;
      bar.dataset.html = html;
      if (key) (bar.querySelector<HTMLElement>(`[data-light="${key}"]`) ?? bar.querySelector<HTMLElement>('[data-light="region"]'))?.focus();
    }
  }

  /** Show a region… (FR-ASM-043): the next box dragged in the view keeps what it touches shown and hides the rest. */
  regioning = false;

  startRegion() {
    if (!this.light || !this.doc) return;
    this.regioning = true;
    this.host.picking?.(true);
    this.renderLightBar();
  }

  endRegion() {
    if (!this.regioning) return;
    this.regioning = false;
    this.boxDrag = null;
    this.host.viewer.controls.enabled = true;
    this.host.picking?.(false);
    this.renderLightBar();
  }

  /** What the status bar says while a region is being picked. */
  regionHint() { return t("Show a region") + ": " + t("drag a box around the components to keep shown; it keeps what it touches. Esc cancels."); }

  /** Keeps the top-level components the box touches shown and hides the others, as one undo step. */
  showRegion(area: Rect | SelArea) {
    const keep = new Set(this.boxComponents(area, true));
    if (!keep.size) { toast(t("Nothing in the box")); return; }
    const hide = (this.doc?.components ?? []).filter(c => !c.suppressed && !c.hidden && !keep.has(c.id)).map(c => c.id);
    this.endRegion();
    if (!hide.length) { toast(t("Every shown component is in the box")); return; }
    this.change(d => { for (const c of d.components) if (hide.includes(c.id)) c.hidden = true; });
    toast(t("Shown: {n}. Hidden: {k}.", { n: keep.size, k: hide.length }), "success", { label: t("Undo"), run: () => this.undo() });
  }

  /** Shows every hidden component (their parts load as needed), as one undo step. */
  showAllHidden() {
    if (!this.doc?.components.some(c => c.hidden && !c.suppressed)) return;
    this.endRegion();
    this.change(d => { for (const c of d.components) if (!c.suppressed) delete c.hidden; });
  }

  /** Lightweight state for tests: whether light, part meshes kept, parts loaded on their own, full builds. */
  lightState() { return { light: !!this.light, kept: this.light?.size ?? 0, loads: this.lightLoads, built: this.builtN, regioning: this.regioning }; }

  /** The bar over the view: the folder to read the part files from, or the part files that are missing. */
  private renderRefsBar(known?: FileSystemDirectoryHandle | null) {
    document.getElementById("asm-refs")?.remove();
    const doc = this.doc;
    if (!doc || !hasRefs(doc)) return;
    // a part whose components are all suppressed is not asked for (other CAD apps do the same)
    const gone = [...this.missingLinks].filter(k => doc.parts[k] && doc.components.some(c => c.part === k && !c.suppressed));
    const names = (why?: RefWhy) => gone.filter(k => this.refWhy.get(k) === why).map(k => doc.parts[k].file || doc.parts[k].name).join(", ");
    let text = "", act = "";
    if (!this.folder) {
      text = known ? t("This assembly reads its parts from the folder {name}.", { name: known.name }) : t("This assembly's parts are files beside it. Choose its folder to read the latest.");
      act = known ? t("Read the part files") : t("Choose folder…");
    } else if (gone.length) {
      const lost = names(), other = names("foreign"), bad = names("damaged");
      text = [
        lost && t("Part files not found: {names}.", { names: lost }),
        other && t("These files now hold another part: {names}.", { names: other }),
        bad && t("These part files could not be read: {names}.", { names: bad }),
        t("The assembly shows the last copy."),
      ].filter(Boolean).join(" ");
      act = t("Choose folder…");
    } else return;
    const bar = document.createElement("div");
    bar.id = "asm-refs";
    bar.className = "asm-iso asm-refs";
    bar.setAttribute("role", "status");
    const lost = this.folder && gone.length > 0, find = lost && typeof (window as unknown as { showOpenFilePicker?: unknown }).showOpenFilePicker === "function";
    bar.innerHTML = `<span>${esc(text)}</span>`
      + (find ? `<button type="button" class="btn small primary" data-refs="find">${esc(t("Find file…"))}</button>` : "")
      + (lost ? `<button type="button" class="btn small" data-refs="sup">${esc(gone.length > 1 ? t("Suppress them") : t("Suppress"))}</button>` : "")
      + `<button type="button" class="btn small${find ? "" : " primary"}" data-refs="go">${esc(act)}</button><button type="button" class="btn small" data-refs="x" aria-label="${esc(t("Close"))}">✕</button>`;
    bar.querySelector<HTMLButtonElement>('[data-refs="x"]')!.addEventListener("click", () => bar.remove());
    bar.querySelector<HTMLButtonElement>('[data-refs="go"]')!.addEventListener("click", () => void this.chooseFolder(known && !this.folder ? known : null));
    bar.querySelector<HTMLButtonElement>('[data-refs="find"]')?.addEventListener("click", ev => {
      if (gone.length === 1) { void this.findPartFile(gone[0]); return; }
      const r = (ev.currentTarget as HTMLElement).getBoundingClientRect();
      this.popup(gone.map(k => [doc.parts[k].file || doc.parts[k].name, () => void this.findPartFile(k)] as [string, () => void]), r.left, r.bottom + 2);
    });
    bar.querySelector<HTMLButtonElement>('[data-refs="sup"]')?.addEventListener("click", () => this.suppressMissing(gone));
    document.getElementById("viewport")?.append(bar);
  }

  /** Suppress every component of the parts whose files are missing (one undo step). */
  private suppressMissing(keys: string[]) {
    const set = new Set(keys);
    this.change(d => { for (const c of d.components) if (set.has(c.part)) c.suppressed = true; });
    this.renderRefsBar();
    toast(t("Suppressed the components whose part files are missing. Unsuppress them once the files are back."), "success");
  }

  /**
   * Point a missing (or unreadable, or replaced) part file at another file (other CAD apps: Browse for the file).
   * A file inside the assembly's folder is referenced where it is; one outside is copied into the folder.
   * A file holding another part is taken only when the person says so.
   */
  async findPartFile(key: string) {
    const doc = this.doc, e = doc?.parts[key], folder = this.folder;
    if (!doc || !e?.link || !folder) return;
    const ext = e.asm ? ASM_EXT : PART_EXT;
    const pick = (window as unknown as { showOpenFilePicker?: (o: unknown) => Promise<FileSystemFileHandle[]> }).showOpenFilePicker;
    if (!pick) { this.updateLinks(); return; }
    let h: FileSystemFileHandle;
    try { [h] = await pick({ startIn: folder, id: "mc-asm-parts", types: [{ description: t(e.asm ? "Assembly" : "Part"), accept: { "application/octet-stream": [ext] } }] }); }
    catch { return; }
    if (!h || this.doc !== doc) return;
    const f = await h.getFile();
    if (!f.name.toLowerCase().endsWith(ext)) { toast(t("Choose a {ext} file.", { ext }), true); return; }
    const src = await this.readSource(f);
    if (!src) { toast(t("{file} could not be read.", { file: f.name }), true); return; }
    const want = e.asm?.id ?? e.doc?.id, has = src.asm?.id ?? src.pd.id, other = !!want && want !== has;
    if (other && !(await confirmModal(t("{file} holds another part ({name}). Use it in place of {old}?", { file: f.name, name: src.asm?.name ?? src.pd.name, old: e.name }), t("Use this file"), t("Another part")))) return;
    if (this.doc !== doc) return;
    const dir = fsaDir(folder);
    let path = (await (folder as FileSystemDirectoryHandle & { resolve(h: FileSystemHandle): Promise<string[] | null> }).resolve(h))?.join("/") ?? "";
    if (!path) {
      // outside the folder: a copy goes in beside the assembly, under a free name
      const stem = f.name.slice(0, -ext.length);
      path = f.name;
      for (let n = 2; await dir.read(path).catch(() => null); n++) path = `${stem} (${n})${ext}`;
      await dir.write(path, new Uint8Array(await f.arrayBuffer()));
      toast(t("{file} is outside the assembly's folder: a copy was put in as {path}.", { file: f.name, path }), "success");
    }
    this.missingLinks.delete(key);
    this.refWhy.delete(key);
    this.change(d => {
      const p = d.parts[key];
      if (!p) return;
      p.link = { path, hash: "" };
      p.file = path.split("/").at(-1)!;
      if (other) { p.doc = src.pd; if (src.asm) p.asm = src.asm; else delete p.asm; }
    });
    await this.refreshRefs();
  }

  /** Read the part files from a folder: the remembered one (asked for access) or one picked now. */
  async chooseFolder(known: FileSystemDirectoryHandle | null = null) {
    if (!this.doc) return;
    if (!foldersOk()) { this.updateLinks(); return; }
    const h = known ?? await pickFolder(this.folder);
    if (!h || !this.doc) return;
    if (await folderAccess(h, true) !== "granted") { toast(t("MöbiusCAD may not use that folder."), true); return; }
    if (!this.folder || !(await (this.folder as FileSystemDirectoryHandle & { isSameEntry(o: FileSystemHandle): Promise<boolean> }).isSameEntry(h))) this.refBase = new Map();
    this.folder = h;
    void rememberAsmFolder(this.doc.id, h);
    const r = await this.refreshRefs();
    await this.resultsBeside(h);
    if (r && !r.updated.length && !r.missing.length) toast(t("The part files are up to date."), "success");
  }

  /** Save into the assembly's folder: the assembly file and every part and sub-assembly file it references. */
  private async saveToFolder(as: boolean): Promise<boolean> {
    if (!this.doc) return false;
    let name = this.fileName.toLowerCase().endsWith(ASM_EXT) ? this.fileName : `${this.doc.name}${ASM_EXT}`;
    if (as) { const n = await askFileName(name, ASM_EXT); if (!n) return false; name = n; }
    let folder = as ? null : this.folder;
    if (!folder) {
      folder = await pickFolder(this.folder);
      if (!folder) return false;
    }
    if (await folderAccess(folder, true) !== "granted") { toast(t("MöbiusCAD may not use that folder."), true); return false; }
    if (as && this.vault) this.setVault(null);
    if (folder !== this.folder) this.refBase = new Map();
    this.takeName(name);
    const doc = this.doc, app = `MöbiusCAD ${this.host.appVersion}`, dir = fsaDir(folder);
    $("#asm-busy").hidden = false;
    this.refsBusy = true;
    let bytes: Uint8Array, written: string[];
    try {
      // files changed meanwhile come in first; then what changed here goes out
      const pre = await resolveRefs(doc, dir, this.refBase);
      if (pre.updated.length) toast(t("Updated from their files: {names}", { names: pre.updated.join(", ") }), "success");
      if (pre.conflicts.length) toast(t("Changed both here and in their files: {names}. This assembly's version was saved.", { names: pre.conflicts.join(", ") }), "warn");
      const w = await writeRefs(pre.doc, dir, this.refBase, app, "", name, resultsOf);
      // simulation results go beside the assembly file (an assembly with no part files keeps them inside, since it
      // is opened without its folder)
      const inside = !hasRefs(w.doc), results = await resultsOf(doc, inside);
      bytes = await packAsm(w.doc, app, this.previewBytes(), inside ? results : null, this.placedFor(w.doc));
      await dir.write(name, bytes);
      const beside = resultsName(name);
      if (results && !inside) await dir.write(beside, results);
      // none any more (deleted, or turned off): an older file beside must not bring them back
      else if (!inside && (await resultsHead((await dir.read(beside)) ?? new Uint8Array(0)))?.doc === doc.id) await dir.write(beside, await packResults({ doc: doc.id, model: doc.name, saved: new Date().toISOString(), studies: [] }, app));
      written = w.written;
      for (const r of w.renamed.filter(x => x.to && x.from.toLowerCase() !== x.to.toLowerCase())) toast(t("{name} was saved as {file}: {taken} is another part's file.", { name: r.name, file: r.to, taken: r.from }), "warn");
      if (this.doc !== doc) return false;
      if (pre.updated.length) this.change(d => { d.parts = w.doc.parts; });
      else this.doc.parts = w.doc.parts;
    } catch (err) { toast(saveFailText(err, name, true), true, { label: t("Save as…"), run: () => void this.save(true) }); return false; }
    finally { $("#asm-busy").hidden = true; this.refsBusy = false; }
    this.folder = folder;
    this.fileName = name;
    this.handle = await fileIn(folder, name);
    this.missingLinks.clear();
    this.refWhy.clear();
    void rememberAsmFolder(this.doc.id, folder);
    this.savedAt = snap(this.doc); journalDrop(this.doc.id);
    this.renderAll();
    this.renderRefsBar();
    this.host.saved?.(name, bytes);
    await this.tieOpenParts(folder);
    toast(written.length ? t("Saved {name} and {n} part files in {folder}", { name, n: written.length, folder: folder.name }) : t("Saved {name}", { name }), "success");
    return true;
  }

  /** Ties open tabs of this assembly's parts to the files it references (other CAD apps hold one document per file). */
  private async tieOpenParts(folder: FileSystemDirectoryHandle) {
    if (!this.doc || !this.host.partFiles) return;
    const files: { id: string; json: string; name: string; handle: FileSystemFileHandle }[] = [];
    const subs: AsmDoc[] = [];
    const level = async (doc: AsmDoc, at: string) => {
      for (const e of Object.values(doc.parts)) {
        if (!e.link) continue;
        const path = joinPath(at, e.link.path);
        if (e.asm) { subs.push(e.asm); await level(e.asm, path.split("/").slice(0, -1).join("/")); continue; }
        const handle = e.doc ? await fileIn(folder, path).catch(() => null) : null;
        if (handle) files.push({ id: e.doc.id, json: toJson(e.doc), name: handle.name, handle });
      }
    };
    await level(this.doc, "");
    if (files.length || subs.length) this.host.partFiles(files, subs);
  }

  async save(as = false) {
    if (!this.doc) return;
    // The file or folder is asked for first and packed after: packing analysis results takes seconds, and the
    // save dialog must open at once (and while the key press still counts as the user's action).
    const pack = async () => packAsm(this.doc!, `MöbiusCAD ${this.host.appVersion}`, this.previewBytes(), await resultsOf(this.doc!, true), this.placedFor(this.doc));
    if (this.vault && !as) {
      // A vaulted assembly saves into the vault's working copy, and only while checked out here (FR-PDM-081).
      if (this.vault.readOnly) { readOnlySaveToast(this.vault); return; }
      try { await this.vault.save(await pack()); }
      catch (err) { toast(t("Could not save: {err}", { err: t((err as Error).message) }), true); return; }
      this.savedAt = snap(this.doc); journalDrop(this.doc.id);
      this.renderAll();
      toast(t("Saved {name}", { name: this.title }), "success");
      return;
    }
    // Chrome and Edge save into a folder: the assembly beside its part files, which it references, and the results beside it.
    if (foldersOk()) { await this.saveToFolder(as); return; }
    if (as && this.vault) this.setVault(null);
    const suggested = this.fileName || `${this.doc.name}${ASM_EXT}`;
    const w = window as Window & { showSaveFilePicker?: (o: unknown) => Promise<FileSystemFileHandle> };
    let bytes: Uint8Array;
    try {
      if (w.showSaveFilePicker) {
        if (!this.handle || as) this.handle = await w.showSaveFilePicker({ suggestedName: suggested, types: [{ description: "MöbiusCAD assembly", accept: { "application/zip": [ASM_EXT] } }] });
        else {
          const c = await overwriteAsk(this.handle, this.handle.name);
          if (c === "as") { await this.save(true); return; }
          if (!c) return;
        }
        this.takeName(this.handle.name);
        bytes = await pack();
        await writeHandle(this.handle, new Blob([bytes as BlobPart], { type: "application/zip" }));
        this.fileName = this.handle.name;
      } else {
        // No save dialog in this browser: ask for the name on the first save and on Save as (exam #9).
        const file = this.fileName && !as ? this.fileName : await askFileName(suggested, ASM_EXT);
        if (!file) return;
        this.takeName(file);
        bytes = await pack();
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/zip" }));
        a.download = file;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        this.fileName = file;
      }
    } catch (err) { if ((err as Error).name !== "AbortError") toast(saveFailText(err, this.handle?.name || this.fileName || suggested), true, { label: t("Save as…"), run: () => void this.save(true) }); return; }
    this.savedAt = snap(this.doc); journalDrop(this.doc.id);
    this.renderAll();
    this.host.saved?.(this.fileName, bytes);
    toast(t("Saved {name}", { name: this.fileName }), "success");
  }

  /** The open assembly's file name (for the File menu and Pack and Go). */
  get title() { return this.doc ? this.fileName || `${this.doc.name}${ASM_EXT}` : ""; }

  /** The bytes of the open assembly, as saved; `results` false leaves its simulation results out (Pack and Go puts them beside). */
  async bytes(results = true) { return this.doc ? packAsm(this.doc, `MöbiusCAD ${this.host.appVersion}`, this.previewBytes(), results ? await resultsOf(this.doc, true) : null, this.placedFor(this.doc)) : null; }

  // ---------- view dragging (FR-MATE-001) ----------

  private bindDom() {
    // New ▾: the part / assembly menu beside New part.
    const more = document.getElementById("new-more"), menu = document.getElementById("new-menu");
    const shut = () => { if (menu) menu.hidden = true; more?.setAttribute("aria-expanded", "false"); };
    more?.addEventListener("click", () => {
      if (!menu) return;
      if (!menu.hidden) { shut(); return; }
      const r = more.getBoundingClientRect();
      menu.style.left = `${Math.max(4, r.right - 190)}px`;
      const fp = document.getElementById("new-asm-part");
      if (fp) fp.hidden = !this.host.openPart?.();
      menu.style.top = `${r.bottom + 4}px`;
      menu.hidden = false;
      more.setAttribute("aria-expanded", "true");
      menu.querySelector<HTMLButtonElement>("button")?.focus();
    });
    document.addEventListener("pointerdown", e => { if (menu && !menu.hidden && !menu.contains(e.target as Node) && !more?.contains(e.target as Node)) shut(); });
    menu?.addEventListener("keydown", e => { if (e.key === "Escape") { shut(); more?.focus(); } });
    document.getElementById("new-menu-part")?.addEventListener("click", () => { shut(); document.getElementById("new-part")?.click(); });
    document.getElementById("new-asm")?.addEventListener("click", () => { shut(); this.newAssembly(); });
    document.getElementById("new-asm-part")?.addEventListener("click", () => { shut(); this.fromPart(); });
    document.getElementById("empty-asm")?.addEventListener("click", () => this.newAssembly());
    document.addEventListener("keydown", e => {
      // An open drawing owns the keyboard: its Ctrl+Z / Delete must not reach the assembly behind it (drawings exam #1).
      if (document.getElementById("app")?.classList.contains("drawing")) return;
      // Esc ends Show a region… first (FR-ASM-043).
      if (this.regioning && e.key === "Escape" && !(e.target as HTMLElement).closest("input, textarea, select, dialog[open]")) {
        e.preventDefault(); e.stopImmediatePropagation(); this.endRegion(); return;
      }
      // Esc answers the matching holes offer first (No), before it closes a panel.
      if (this.fillOffer && e.key === "Escape" && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target as HTMLElement).closest("input, textarea, select, dialog[open]") && !document.querySelector(".mag-lens, #asm-menu")) {
        e.preventDefault(); e.stopImmediatePropagation(); this.declineFill(); return;
      }
      // A command open (picking, Move component, Interference): Ctrl+Z / Ctrl+Y close it and leave the assembly as it is
      // (they undid the step before the command), and Esc closes Move and Interference too, as their ✕ says.
      const cmdOpen = this.picking || !!this.interfere || !!this.moving;
      if (this.doc && cmdOpen && !e.altKey && !(e.target as HTMLElement).closest("input, textarea, select, dialog[open]")
        && (((e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key)) || (e.key === "Escape" && !this.picking && !e.ctrlKey && !e.metaKey && !document.querySelector(".mag-lens, #asm-menu")))) {
        e.preventDefault(); e.stopImmediatePropagation(); this.closeTools(); return;
      }
      // (a menu open over the panel keeps its own keys)
      if (this.doc && this.picking && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target as HTMLElement).closest("input, textarea, select, dialog[open], .mc-menu")) {
        if (e.key === "Enter") { e.preventDefault(); if (this.mating) this.okMate(); else if (this.patterning) this.okPattern(); else if (this.exploding) this.okExplode(); else if (this.refing) this.okMateRef(); else if (this.featuring) this.okFeature(); else if (this.planes.draft) { if (this.planes.ok()) this.closeTools(); } else if (this.placing) this.placePart(); else if (this.routing) this.okRoute(); else if (this.cabling) this.okCable(); else this.closeTools(); return; }
        if (e.key === "Escape") { e.preventDefault(); this.closeTools(); return; }
      }
      // Delete removes the item selected in the tree (a mate, component, pattern, exploded view or feature) (exam #67).
      if (this.doc && (e.key === "Delete" || e.key === "Backspace") && !e.ctrlKey && !e.metaKey && !e.altKey && !this.picking && !this.moving && this.selected) {
        const tg = e.target as HTMLElement;
        if (!tg.closest("input, textarea, select, [contenteditable=true], dialog[open]") && (tg === document.body || tg.closest("#asm-tree") || tg === this.host.viewer.renderer.domElement)) {
          e.preventDefault();
          this.deleteSelected();
          return;
        }
      }
      // F2 renames the item selected in the tree, as in the part tree and a CAD app's feature tree.
      if (this.doc && e.key === "F2" && !e.ctrlKey && !e.metaKey && !e.altKey && !this.picking && this.selected) {
        const tg = e.target as HTMLElement;
        if (!tg.closest("input, textarea, select, [contenteditable=true], dialog[open]") && (tg === document.body || tg.closest("#asm-tree") || tg === this.host.viewer.renderer.domElement)) {
          e.preventDefault();
          this.renameState(this.selected);
          return;
        }
      }
      // Esc on the Isolate bar's button exits Isolate too.
      if (e.key === "Escape" && this.isolated && e.target instanceof Element && e.target.closest("#asm-iso")) { this.isolate(null); return; }
      if (this.doc && !this.picking && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target instanceof Element && e.target.closest("input, textarea, select, dialog[open]"))) {
        // Breadcrumbs (FR-SEL-009): Esc hides them, Shift+D brings them to the cursor.
        if (e.key === "Escape" && document.getElementById("asm-crumbs") && !document.querySelector(".mag-lens")) this.hideCrumbs();
        if (e.key === "Escape" && this.viewMates && !document.querySelector(".mag-lens, #asm-menu")) this.showMatesOf(null);
        if (e.key === "Escape" && !this.moving && (this.picked.length || this.selected || this.ctrlFaces.length) && !ctxBarTakes(e) && !document.querySelector(".mag-lens, #asm-menu")) this.unselect();
        else if (e.key === "Escape" && this.isolated && !document.querySelector(".mag-lens, #asm-menu")) this.isolate(null);
        if (e.key.toLowerCase() === "d" && e.shiftKey && this.pointer && document.getElementById("asm-crumbs")) { e.preventDefault(); e.stopImmediatePropagation(); this.crumbAt = { ...this.pointer }; this.placeCrumbs(); return; }
      }
      if (!this.doc || !(e.ctrlKey || e.metaKey) || e.altKey) return;
      const tg = e.target as HTMLElement;
      if (tg.closest("input, textarea, select, [contenteditable=true], dialog[open]")) return;
      const k = e.key.toLowerCase();
      if (this.picking && !(e.ctrlKey || e.metaKey)) return;
      if (k === "z" && !e.shiftKey) { e.preventDefault(); this.undo(); }
      else if (k === "y" || (k === "z" && e.shiftKey)) { e.preventDefault(); this.redo(); }
      else if (k === "s") { e.preventDefault(); void this.save(e.shiftKey); }
      // Copy/paste of components only when no other pane (the motion timeline's keys, a menu) took the keys.
      else if ((k === "c" || k === "v") && (e.defaultPrevented || tg.closest("#motion, .mc-menu"))) return;
      else if (k === "c" && !e.shiftKey && !this.picking && !window.getSelection()?.toString()) { if (this.copyComponents()) e.preventDefault(); }
      else if (k === "v" && !e.shiftKey && !this.picking && compClip) { e.preventDefault(); this.pasteComponents(); }
    });
    const vp = this.host.vp;
    const canvas = () => this.host.viewer.renderer.domElement;
    const ray = (e: PointerEvent) => {
      const r = canvas().getBoundingClientRect();
      const rc = new THREE.Raycaster();
      rc.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.host.viewer.camera);
      return rc.ray;
    };
    vp.addEventListener("pointerdown", e => {
      if (!this.doc || e.button !== 0 || e.target !== canvas()) return;
      // A click on a matching hole's preview leaves that hole out (or puts it back); a drag still orbits.
      if (this.fillOffer) { const i = this.fillAt(e.clientX, e.clientY); if (i >= 0) { this.fillDown = { x: e.clientX, y: e.clientY, i }; return; } }
      // The Mate panel picks faces on a click (the view still orbits on a drag).
      if (this.picking) { this.mateDown = { x: e.clientX, y: e.clientY }; return; }
      // a study's panel picks faces on a click too
      if (this.simHook?.active()) { this.simDown = { x: e.clientX, y: e.clientY }; return; }
      const hit = this.host.partAt(e.clientX, e.clientY);
      if (!hit) { this.hideCrumbs(); return; }
      // A sub-assembly moves as one (FR-ASM-006): its children drag their top component.
      const id = topOf(this.shownIds[hit.idx]), c = this.comp(id);
      if (!c) {
        // A pattern's copy cannot be selected, but a mate may stand on its faces: a Ctrl+click picks the one there.
        if (e.ctrlKey || e.metaKey) window.addEventListener("pointerup", u => { const f = Math.hypot(u.clientX - e.clientX, u.clientY - e.clientY) < 4 ? this.faceSeen(e.clientX, e.clientY) : null; if (f) this.toggleEarly(f); }, { once: true });
        return;
      }
      // Ctrl+click adds the component to the selection, or takes it out (FR-SEL-007); it never drags.
      if ((e.ctrlKey || e.metaKey) && !e.altKey) { e.stopPropagation(); e.preventDefault(); this.ctrlDown(e, id, new THREE.Vector3(...hit.point), ray); return; }
      this.clearPicked();
      this.selected = id;
      this.unlit();
      this.showCrumbs(hit);
      this.renderStatus();
      if (c.fixed || this.host.forced?.()) { this.renderTree(); return; }
      // An open motion study shows the mechanism where the mates put it: dragging a part the mates move would change the
      // assembly under the study, so the drag orbits the view instead.
      if (this.motion?.holdsDrag?.(id)) {
        this.renderTree();
        // Told once, and only when the pointer really drags (a plain click just selects).
        if (!this.heldTold) {
          const x0 = e.clientX, y0 = e.clientY;
          const move = (m: PointerEvent) => {
            if (Math.hypot(m.clientX - x0, m.clientY - y0) < 4 || this.heldTold) return;
            this.heldTold = true;
            toast(t("The motion study moves this part. Drag a part no mate holds, or close the study to move it."));
            end();
          };
          const end = () => { window.removeEventListener("pointermove", move, true); window.removeEventListener("pointerup", end, true); };
          window.addEventListener("pointermove", move, true);
          window.addEventListener("pointerup", end, true);
        }
        return;
      }
      // Left-drag on a floating component moves it in the view plane; the orbit controls never see it.
      e.stopPropagation();
      e.preventDefault();
      const n = this.host.viewer.camera.getWorldDirection(new THREE.Vector3());
      const p = new THREE.Vector3(...hit.point);
      const mated = this.mateLive(id);
      // Motion study with Autokey: the drag starts where the study shows the component and ends as a placement key.
      const frame = mated ? null : this.motion?.dragFrom?.(id) ?? null;
      this.drag = { id, idx: hit.idx, frame, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(n, p), start: p, delta: new THREE.Vector3(), moved: false, mated, axis: mated ? this.dragAxis(id) : null, ...(this.collide ? { touching: this.clashes() } : {}) };
      // Alt-drag (FR-MATE-007): the grabbed face is mated to the face it is dropped on.
      const face = this.faceNames[hit.idx]?.[hit.face], own = this.shownIds[hit.idx];
      if (e.altKey && face && own === id && this.geo.get(c.part)?.get(face)) this.drag.grab = { comp: id, face };
      canvas().setPointerCapture?.(e.pointerId);
    }, true);
    // Right-click on a component without a drag (FR-UI-025): its menu, or the menu of every picked component.
    let rdown: { x: number; y: number } | null = null;
    // A plain click on a component brings up its context toolbar once the button is up (a drag moves or orbits).
    let ldown: { x: number; y: number; id: string } | null = null;
    vp.addEventListener("pointerdown", e => {
      ldown = null;
      if (e.button !== 0 || e.target !== canvas() || !this.doc || this.picking || this.moving || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || (this.host.measureTool?.() ?? "select") !== "select" || document.querySelector("#motion:not([hidden])")) return;
      const hit = this.host.partAt(e.clientX, e.clientY), id = hit && this.shownIds[hit.idx];
      if (id) ldown = { x: e.clientX, y: e.clientY, id };
    }, true);
    window.addEventListener("pointerup", e => {
      const d = ldown;
      ldown = null;
      if (d && e.button === 0 && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) { this.lastFace = this.picking ? null : this.faceSeen(e.clientX, e.clientY); setTimeout(() => this.showCompBar(d.id, d), 0); }
    }, true);
    vp.addEventListener("pointerdown", e => { rdown = e.button === 2 && e.target === canvas() ? { x: e.clientX, y: e.clientY } : null; }, true);
    canvas().addEventListener("contextmenu", e => { if (!isLongPress(e) || !this.doc || this.moving) return; if (this.picking) { this.mateDown = null; this.pickMenu(e.clientX, e.clientY); } else this.viewMenu(e.clientX, e.clientY); });
    vp.addEventListener("pointerup", e => {
      const d0 = rdown;
      rdown = null;
      if (e.button !== 2 || !d0 || !this.doc || this.moving || Math.hypot(e.clientX - d0.x, e.clientY - d0.y) > 4) return;
      if (this.picking) { this.pickMenu(e.clientX, e.clientY); return; }
      this.viewMenu(e.clientX, e.clientY);
    }, true);
    vp.addEventListener("pointermove", e => {
      this.pointer = e.target === canvas() ? { x: e.clientX, y: e.clientY } : null;
      if (this.placing && e.buttons === 0) this.hoverPlace(e.clientX, e.clientY);
      // A pointer over a matching hole's preview says it can be clicked.
      if (this.fillOffer && e.buttons === 0 && e.target === canvas()) {
        const over = this.fillAt(e.clientX, e.clientY) >= 0;
        if (over !== this.fillHover) { this.fillHover = over; canvas().style.cursor = over ? "pointer" : ""; }
      }
    });
    vp.addEventListener("pointerleave", () => { this.pointer = null; });
    vp.addEventListener("pointermove", e => {
      const d = this.drag;
      if (!d) return;
      e.stopPropagation();
      const q = ray(e).intersectPlane(d.plane, new THREE.Vector3());
      if (!q) return;
      const c = this.comp(d.id);
      if (!c || !this.doc) return;
      const doc = this.doc;
      const at = (delta: THREE.Vector3): Record<string, Tf> | null => {
        const tfs: Record<string, Tf> = {};
        for (const x of doc.components) tfs[x.id] = d.frame?.[x.id] ?? x.tf;
        tfs[d.id] = compose(translation([delta.x, delta.y, delta.z]), d.frame?.[d.id] ?? c.tf);
        // A mated component moves only where its mates let it (FR-MATE-001): solved from the dragged position.
        if (!d.mated) return tfs;
        const r = this.solveDoc(doc, [], tfs, false, d.result);
        // On an axis (concentric, hinge, screw) it may turn instead, as a wheel does in CAD apps: the grabbed
        // point turned towards the pointer about that axis, solved too; the one that follows the pointer better wins.
        const ax = d.axis;
        if (!ax) return r.ok ? r.tfs : null;
        const to = d.start.clone().add(delta), u = new THREE.Vector3(...ax.u), o = new THREE.Vector3(...ax.o);
        const v0 = d.start.clone().sub(o), v1 = to.clone().sub(o);
        v0.sub(u.clone().multiplyScalar(v0.dot(u))); v1.sub(u.clone().multiplyScalar(v1.dot(u)));
        if (v0.lengthSq() < 1e-12 || v1.lengthSq() < 1e-12) return r.ok ? r.tfs : null;
        const ang = Math.atan2(u.dot(v0.clone().cross(v1)), v0.dot(v1));
        const turned = { ...tfs, [d.id]: compose(rotation(ax.o, ax.u, ang), c.tf) };
        const rr = this.solveDoc(doc, [], turned, false, d.result);
        if (!rr.ok) return r.ok ? r.tfs : null;
        if (!r.ok) return rr.tfs;
        const grab = applyPoint(invert(c.tf), [d.start.x, d.start.y, d.start.z]);
        const miss = (x: Record<string, Tf>) => to.distanceTo(new THREE.Vector3(...applyPoint(x[d.id], grab)));
        return miss(rr.tfs) < miss(r.tfs) ? rr.tfs : r.tfs;
      };
      const want = q.clone().sub(d.start), next = at(want);
      if (!next) return;
      // Collision detection: walk from where it was towards the pointer in small steps (so a fast drag
      // cannot jump through a thin part), and stop at the first contact.
      let hitAt = -1;
      const from = d.delta.clone(), n = Math.min(60, Math.max(1, Math.ceil(want.distanceTo(from) / (this.size() * 0.02))));
      if (d.touching) {
        for (let k = 1; k <= n; k++) {
          const tf = k === n ? next : at(from.clone().lerp(want, k / n));
          if (tf && this.wouldClash(tf, d.touching)) { hitAt = k / n; break; }
        }
        if (hitAt < 0) this.previewTfs(next);
      }
      if (hitAt > 0 && d.touching) {
        // Stop at the contact: the furthest point before it that is clear.
        let lo = hitAt - 1 / n, hi = hitAt, best: Record<string, Tf> | null = lo > 0 ? at(from.clone().lerp(want, lo)) : null;
        for (let k = 0; k < 10; k++) {
          const mid = (lo + hi) / 2, tf = at(from.clone().lerp(want, mid));
          if (tf && !this.wouldClash(tf, d.touching)) { lo = mid; best = tf; } else hi = mid;
        }
        if (best) { d.delta.lerp(want, lo); d.result = best; }
        d.stopped = true;
        this.previewTfs(d.result ?? this.shownTf);
        d.moved = d.delta.lengthSq() > 1e-12;
        return;
      }
      d.delta.copy(want);
      d.moved = d.delta.lengthSq() > 1e-12;
      d.result = next;
      this.previewTfs(next);
    }, true);
    vp.addEventListener("pointerup", e => {
      const fd = this.fillDown;
      this.fillDown = null;
      if (fd && e.button === 0 && Math.hypot(e.clientX - fd.x, e.clientY - fd.y) <= 4 && this.fillAt(e.clientX, e.clientY) === fd.i) { this.toggleFill(fd.i); return; }
      const sd = this.simDown;
      this.simDown = null;
      if (sd && e.button === 0 && e.target === canvas() && Math.hypot(e.clientX - sd.x, e.clientY - sd.y) <= 4 && this.simHook?.active()) { this.simHook.click(e); return; }
      const md = this.mateDown;
      this.mateDown = null;
      if (this.picking && md && e.button === 0 && e.target === canvas() && Math.hypot(e.clientX - md.x, e.clientY - md.y) <= 4) {
        if (this.mating) this.pickMateFace(e.clientX, e.clientY, e.altKey);
        else if (this.patterning) this.pickPattern(e.clientX, e.clientY);
        else if (this.exploding) this.pickExplode(e.clientX, e.clientY);
        else if (this.fastening) this.pickHole(e.clientX, e.clientY);
        else if (this.refing) this.pickRefFace(e.clientX, e.clientY);
        else if (this.featuring) this.pickFeatureFace(e.clientX, e.clientY);
        else if (this.placing) this.pickPlaceFace(e.clientX, e.clientY);
        else if (this.routing) this.pickRouteEnd(e.clientX, e.clientY);
        else if (this.cabling) this.pickCable(e.clientX, e.clientY);
        else if (this.planes.draft) this.pickForPlane(e.clientX, e.clientY);
        return;
      }
      const d = this.drag;
      if (!d) return;
      e.stopPropagation();
      this.drag = null;
      // A fully constrained component snaps back where it was: no undo step, nothing modified.
      if (d.frame) {
        if (d.moved && d.result?.[d.id] && !this.motion?.dragged?.(d.id, d.result[d.id])) this.motion?.rebuilt();
        return;
      }
      const res0 = d.result, still = !!res0 && (this.doc?.components ?? []).every(c => !res0[c.id] || res0[c.id].every((v, i) => Math.abs(v - c.tf[i]) < 1e-9 * (i % 4 === 3 ? 1 + this.size() : 1)));
      if (!d.moved || !d.result || (still && !d.grab)) { if (still) this.previewTfs(this.shownTf); this.renderTree(); this.renderBar(); return; }
      if (d.grab && this.inferMate(d.grab, ray(e), d.result)) return;
      const res = d.result;
      this.change(doc => { for (const c of doc.components) if (res[c.id]) c.tf = res[c.id]; });
    }, true);
  }

  // ---------- rendering ----------

  private routePasses = 0;
  private wasPicking = false;
  /** What the status bar says while a panel picks in the view (FR-UI: the prompt sits where the user looks for it). */
  pickHint(): string {
    const step = this.fastening && document.querySelector("#asm-pm [data-fstatus]")?.textContent;
    if (step) return t("Toolbox") + ": " + step;
    const m = this.mating;
    if (m) {
      if (!m.a) return t("Mate") + ": " + t("click a face, edge or vertex on the first component");
      if (!m.b) return t("Mate") + ": " + t("click a face, edge or vertex on a second component");
      if (m.problem) return t("Mate") + ": " + m.problem;
      if (m.follow || (m.type && MORE_REFS.has(m.type) && !this.draftMate())) return t("Mate") + ": " + this.mateStep(m);
      return t("Mate") + ": " + t("pick the mate type above the model, then press Enter or ✓");
    }
    if (this.planes.draft) return t("Plane") + ": " + t("click a face, edge, vertex or plane in the view or the tree, then press Enter or ✓");
    const r = this.routing;
    if (r) return t("Route") + ": " + (!r.ends[0] ? t("click the hole, boss, round edge or vertex the route starts on") : !r.ends[1] ? t("click the connection point the route ends on") : t("check the size and bends, then press Enter or ✓"));
    const cb = this.cabling;
    if (cb) return t("Cable") + ": " + (cb.focus === 0 ? t("click the hole, boss, round edge or vertex the cable starts on") : cb.focus === 1 ? t("click the connection point the cable ends on") : t("click flat faces for clips in the order the cable passes them, then press Enter or ✓"));
    return t("click in the view as the panel says; Enter accepts, Esc cancels");
  }

  /** A read-only vault assembly says why above its tree and offers Check out there. */
  private renderVaultBar() {
    syncReadOnlyBar("asm-ro", this.doc ? this.vault : null, bar => document.getElementById("tab-asm")!.prepend(bar));
  }

  renderAll() {
    this.tintSoon();
    this.renderVaultBar();
    this.renderLightBar();
    if (!this.doc) return;
    this.renderBar();
    this.renderTree();
    this.renderPanel();
    this.host.setDoc(this.label());
    document.title = `${this.fileStem()} · MöbiusCAD`;
    this.simHook?.changed();
  }

  private renderBar() {
    const bar = $("#asm-bar");
    bar.hidden = !this.doc;
    if (!this.doc || this.picking || this.moving) this.hideCrumbs();
    if (!this.doc) return;
    const sel = this.comp(this.selected);
    const n0 = this.doc.components.length;
    const b = (c: string, label: string, title: string, dis = false, on = false) => `<button class="mc-b${on ? " on" : ""}" data-ac="${c}" title="${esc(title)}"${dis ? " disabled" : ""}${on ? ' aria-pressed="true"' : ""}><span class="mc-i" aria-hidden="true">${ASM_ICONS[c] ?? ""}</span><span class="mc-l">${esc(label)}</span></button>`;
    const g = (label: string, inner: string) => `<div class="mc-g" role="group" aria-label="${esc(label)}">${inner}</div>`;
    const sep = `<div class="mc-sep"></div>`;
    // Assembly tab of the command bar (FR-UI-010): components, mates and moves, patterns and cuts, explode and motion, checks.
    $("#asm-tools").innerHTML = g(t("Components"), b("insert", t("Insert component"), t("Insert component: a part, STEP, IGES or BREP model"))
        + b("newpart", t("New part"), t("Insert part in place: a new part made in the assembly, sketched on a face of another component"), false, !!this.placing)
        + b("fastener", t("Toolbox"), t("Toolbox: standard screws, nuts, inserts, washers, pins, keys, bearings and fans, placed on a hole"), false, !!this.fastening)
        + b("mcmaster", t("McMaster-Carr"), t("Open the McMaster-Carr catalogue. Download a part's 3-D STEP file there and drop it on the assembly: it comes in with its part number and a link to buy it."))) + sep
      + g(t("Mate"), b("mate", t("Mate"), t("Mate: pick two faces to position components relative to each other"), n0 < 2, !!this.mating)
        + b("move", t("Move component"), t("Move or rotate the selected component (or drag it in the view)"), !sel || !!sel.fixed)
        + b("fix", sel?.fixed ? t("Float") : t("Fix"), t("Fix or float the selected component"), !sel)) + sep
      + g(t("Features"), b("pattern", t("Pattern"), t("Component pattern: linear or circular copies of components"), !n0, !!this.patterning && this.patterning.kind !== "mirror")
        + b("amirror", t("Mirror"), t("Mirror components: copies on the other side of a flat face, or mirrored versions of the parts (left and right hand)"), !n0, this.patterning?.kind === "mirror")
        + b("plane", t("Plane"), t("Reference plane: offset from, at an angle to or between faces, edges, points and planes"), false, !!this.planes.draft)
        + b("afeat", t("Assembly cut"), t("Assembly feature: a hole or cut extrude through several components, kept in the assembly only"), !n0, !!this.featuring)
        + b("route", t("Route"), t("Route: a pipe, tube or cable from one hole, boss or point to another, with bends, lengths and a cut list"), !n0, !!this.routing || !!this.cabling).replace("<button ", '<button aria-haspopup="menu" ')) + sep
      + g(t("Presentation"), b("explode", t("Explode"), t("Exploded view: move components apart in steps"), !n0, !!this.exploding)
        + b("motion", t("Motion study"), t("Motion study: animate mates with keys and motors, explode and camera, record a video"), !n0)) + sep
      + g(t("Check"), b("interfere", t("Interference"), t("Interference detection: components whose solids overlap"), n0 < 2, !!this.interfere)
        + b("bom", t("BOM"), t("Bill of materials: parts and quantities, CSV export"), !n0));
    $("#asm-tools").querySelectorAll<HTMLButtonElement>("[data-ac]").forEach(x => x.addEventListener("click", () => this.command(x.dataset.ac!)));
    const q = $("#asm-quick");
    q.hidden = false;
    q.innerHTML = b("undo", t("Undo"), this.undoTip(false), !this.undoStack.length) + b("redo", t("Redo"), this.undoTip(true), !this.redoStack.length) + sep
      + b("save", t("Save"), t("Save the assembly (.mcadasm)")) + b("step", t("STEP"), t("Export the assembly as STEP, one named part per component"), !n0);
    q.querySelectorAll<HTMLButtonElement>("[data-ac]").forEach(x => x.addEventListener("click", () => this.command(x.dataset.ac!)));
    this.renderStatus();
  }

  /** A CAD app's status: fully defined, under defined or over defined. */
  private renderStatus() {
    if (!this.doc) return;
    // The numbers of the part shown before do not belong to this assembly.
    $("#st-stats").textContent = "";
    const n = this.doc.components.length;
    const k = this.picked.filter(id => this.comp(id)).length;
    $("#asm-status").textContent = n ? `${t("{n} component|{n} components", { n })} · ${this.defText()}${k > 1 ? ` · ${t("Selected: {n}", { n: k })}` : ""}${this.ctrlFaces.length ? ` · ${t("Picked for a mate: {n}", { n: this.ctrlFaces.length })}` : ""}` : t("Insert a part or a STEP model to start.");
  }

  /** The status text: the state with the assembly's free degrees of freedom, and the selected component's. */
  private defText() {
    const st = this.defState(), s = this.solved;
    if (st !== "Under defined") return t(st);
    // No mates to solve: every floating component keeps its 6 freedoms.
    const loose = this.doc!.components.filter(c => !c.fixed && !c.suppressed);
    const dofOf = (id: string) => s ? s.dof[id] : 6;
    const sel = this.comp(this.selected), one = sel && !sel.fixed && !sel.suppressed && dofOf(sel.id) !== undefined ? ` · ${t("{name}: {n} DOF", { name: sel.name, n: dofOf(sel.id) })}` : "";
    return t("Under defined, {n} DOF", { n: s ? s.free : 6 * loose.length }) + one;
  }

  private defState() {
    const s = this.solved;
    if (s && (!s.ok || s.missing.length)) return "Over defined";
    const free = this.doc!.components.filter(c => !c.fixed && !c.suppressed);
    return free.every(c => s?.dof[c.id] === 0) ? "Fully defined" : "Under defined";
  }

  command(c: string) {
    // Commands that work on faces, exact values or built parts build a lightweight assembly first (FR-ASM-041).
    if (this.light && LIGHT_BUILDS[c]) { void this.resolve(LIGHT_BUILDS[c]).then(() => { if (this.doc) this.command(c); }); return; }
    const sel = this.comp(this.selected);
    if (c === "insert") this.insertComponent();
    else if (c === "newpart") { if (this.placing) this.closeTools(); else this.startPlacing(); }
    else if (c === "plane") { if (this.planes.draft) this.closeTools(); else this.startPlane(); }
    else if (c === "afeat") { if (this.featuring) this.closeTools(); else this.startFeature(); }
    else if (c === "fastener") { if (this.fastening) this.closeTools(); else this.startFasteners(); }
    else if (c === "mcmaster") this.openMcMaster();
    else if (c === "route") {
      if (this.routing || this.cabling) { this.closeTools(); this.renderAll(); }
      else { const r = document.querySelector<HTMLElement>('#asm-tools [data-ac="route"]')?.getBoundingClientRect(); this.popup([[t("Pipe"), () => this.startRoute("pipe")], [t("Tube"), () => this.startRoute("tube")], [t("Cable"), () => this.startCable()]], r?.left ?? 0, r?.bottom ?? 0); }
    }
    // With faces picked, the Mate button starts the next mate afresh; an empty panel closes.
    else if (c === "mate") { const m = this.mating; if (m && !m.edit && (m.a || m.b)) { this.mateOther = null; this.mating = {}; this.drawPicks(); this.previewMate(); this.renderAll(); } else if (m) this.cancelMate(); else this.startMate(); }
    else if (c === "pattern") { if (this.patterning && this.patterning.kind !== "mirror") this.closeTools(); else this.startPattern(); }
    else if (c === "amirror") { if (this.patterning?.kind === "mirror") this.closeTools(); else this.startPattern(undefined, "mirror"); }
    else if (c === "explode") { if (this.exploding) this.closeTools(); else this.startExplode(); }
    else if (c === "interfere") { if (this.interfere) this.closeInterference(); else void this.runInterference(); }
    else if (c === "motion") this.motion?.open();
    else if (c === "bom") this.showBom();
    else if (c === "step") void this.exportStep();
    else if (c === "move" && sel) this.moveComponent(sel.id);
    else if (c === "fix" && sel) this.setFixed(sel.id, !sel.fixed);
    else if (c === "undo") this.undo();
    else if (c === "redo") this.redo();
    else if (c === "save") void this.save();
  }

  private renderTree() {
    const box = $("#asm-tree"), at = document.activeElement instanceof HTMLElement && box.contains(document.activeElement) ? document.activeElement.closest<HTMLElement>(".ft-row")?.dataset.id : undefined;
    this.renderTree0();
    // A redraw while the keyboard is in the tree leaves it on the same row.
    if (at) box.querySelector<HTMLElement>(`.ft-row[data-id="${CSS.escape(at)}"]`)?.focus();
    this.syncMateValue();
    this.planes.draw();
  }

  /** Shows only the rows whose name holds the filter text, with the folder or component they sit under, like the part's Features filter. */
  private filterTree(box: HTMLElement, text: string) {
    const q = text.trim().toLowerCase();
    if (!q) return;
    const hit = (r: Element) => (r.querySelector(".ft-name")?.textContent ?? r.textContent ?? "").toLowerCase().includes(q);
    let any = false;
    const walk = (parent: Element): boolean => {
      let shown = false;
      for (const el of Array.from(parent.children) as HTMLElement[]) {
        if (el.classList.contains("ft-row")) {
          const next = el.nextElementSibling as HTMLElement | null, group = next?.classList.contains("ft-group") ? next : null;
          const own = hit(el), kids = group ? (own ? true : walk(group)) : false;
          if (group && own) group.querySelectorAll<HTMLElement>(".ft-row, .ft-group").forEach(x => { x.hidden = false; });
          el.hidden = !own && !kids;
          if (group) group.hidden = el.hidden;
          if (!el.hidden) { shown = true; if (own) any = true; }
        } else if (!el.classList.contains("ft-group")) el.hidden = true;
      }
      return shown;
    };
    walk(box);
    if (!any) box.insertAdjacentHTML("beforeend", `<p class="pm-help muted pad" role="status">${esc(t("Nothing in the tree matches “{q}”.", { q: text.trim() }))}</p>`);
  }

  /** Components whose features and planes are listed under them, and features or folders whose own rows are folded (view only). */
  private openComps = new Set<string>();
  private folded = new Set<string>();

  /** The rows of a part's features under its component, as in the part's own tree: a used sketch under its feature, folders. */
  private featureRows(c: Component, d: PartDoc, row: TreeRow, all: boolean): string {
    const fails = new Map((this.statuses.find(s => s.id === c.id)?.fails ?? []).map(s => [s.id, s]));
    const twist = (id: string) => { const open = all || !this.folded.has(id), l = open ? t("Collapse") : t("Expand"); return { open, html: `<button class="ft-twist icon" tabindex="-1" data-a="twist" aria-expanded="${open}" title="${esc(l)}" aria-label="${esc(l)}">${chev(open ? "down" : "right")}</button>` }; };
    const one = (f: Feature, rolled: boolean, sketches: Feature[]): string => {
      const s = f.suppressed || rolled ? undefined : fails.get(f.id), why = s ? statusText(s) : "";
      const err = s ? `<span class="ft-err" title="${esc(why)}" role="img" aria-label="${esc(t("Error"))}: ${esc(why)}">⚠</span>` : "";
      // A reference plane keeps its plane row, so mates, sections and offsets take it here too.
      const plane = f.type === "plane" && !f.suppressed && !rolled, id = plane ? `cp:${c.id}|@pl:${f.id}` : featRow(c.id, f.id), tw = sketches.length ? twist(id) : null;
      return row(id, featureGlyph(f), featureLabel(f.name), `${plane ? " ft-plane ft-cplane" : ""} ft-feat${f.suppressed ? " sup" : ""}${rolled ? " rolled" : ""}${s ? " bad" : ""}`, err, tw?.html ?? "")
        + (tw?.open ? `<div class="ft-group" role="group">${sketches.map(k => one(k, rolled, [])).join("")}</div>` : "");
    };
    const list = (rows: PartRow[]): string => rows.map(x => {
      if ("feature" in x) return one(x.feature, x.rolled, x.sketches);
      const id = `cg:${c.id}|${x.folder.id}`, tw = twist(id);
      return row(id, icon("folder"), x.folder.name, " ft-pfolder", "", tw.html) + (tw.open ? `<div class="ft-group" role="group">${list(x.rows)}</div>` : "");
    }).join("");
    const note = !d.features.length ? [t("No features yet"), t("Open the part to add its first sketch.")]
      : onlyImported(d) ? [t("No features to edit"), t("This part was read from a file, which keeps its shape but not the steps that made it. Open the part to add features, or to find its holes and fillets with Recognize features.")] : null;
    return list(partRows(d)) + (note ? `<div class="ft-row ft-empty muted" role="treeitem" aria-selected="false" title="${esc(note[1])}">${esc(note[0])}</div>` : "");
  }

  /** What unfolds under a component: its planes and origin, then its features, or a sub-assembly's planes. */
  private innerRows(c: Component, e: AsmDoc["parts"][string], row: TreeRow, all: boolean): string {
    return componentPlanes(this.doc!, { ...c, part: c.part.replace(/~m\d$/, "") }).filter(p => p.std || e.asm).map(p => row(`cp:${c.id}|${p.face}`, icon(p.face === "@o:O" ? "origin" : p.face === "@o:XY" ? "planeXY" : p.face === "@o:ZX" ? "planeXZ" : p.face === "@o:YZ" ? "planeYZ" : "plane"), p.label, " ft-plane ft-cplane")).join("")
      + (e.asm ? "" : this.featureRows(c, e.doc, row, all));
  }

  /** The components of a sub-assembly, however deep, each with its features. */
  private childRows(id: string, asm: AsmDoc, row: TreeRow, q: string): string {
    return asm.components.map(k => {
      const kid = `${id}/${k.id}`, got = this.entryOf(kid);
      if (!got) return "";
      const { html, open } = this.twistFor(kid, got.e, q), sub = got.e.asm;
      return row(kid, icon(sub ? "subasm" : "part"), k.name, ` ft-inst${got.c.hidden || got.c.suppressed ? " sup" : ""}`, this.failMark(kid, got.e), html)
        + (open ? `<div class="ft-group" role="group">${sub ? this.childRows(kid, sub, row, q) : this.innerRows(got.c, got.e, row, !!q)}</div>` : "");
    }).join("");
  }

  /** The ▸ of a component. A filter that finds one of its features unfolds it. */
  private twistFor(id: string, e: AsmDoc["parts"][string], q: string): { html: string; open: boolean } {
    const has = (x: AsmDoc["parts"][string]): boolean => x.asm ? x.asm.components.some(k => k.name.toLowerCase().includes(q) || has(x.asm!.parts[k.part])) : x.doc.features.some(f => featureLabel(f.name).toLowerCase().includes(q));
    const open = this.openComps.has(id) || (!!q && !!e && has(e)), nested = !!e.asm && id.includes("/");
    const l = e.asm ? (nested ? (open ? t("Hide its components") : t("Show its components")) : open ? t("Hide its planes") : t("Show its planes")) : open ? t("Hide its features") : t("Show its features");
    return { open, html: `<button class="ft-twist icon" tabindex="-1" data-a="twist" aria-expanded="${open}" title="${esc(l)}" aria-label="${esc(l)}">${chev(open ? "down" : "right")}</button>` };
  }

  /** ⚠ on a component whose part has a feature that failed, seen while its rows are folded too. */
  private failMark(id: string, e: AsmDoc["parts"][string]): string {
    const s = this.statuses.find(x => x.id === id);
    if (!s || e.asm || (s.ok && !s.fails?.length)) return "";
    const why = s.fails?.length ? s.fails.map(x => `${featureLabel(e.doc.features.find(f => f.id === x.id)?.name ?? "")}: ${statusText(x)}`).join("\n") : t(s.message ?? "Error");
    return `<span class="ft-err" title="${esc(why)}" role="img" aria-label="${esc(t("Error"))}: ${esc(why)}">⚠</span>`;
  }

  // ---------- Features of a component's part (FR-ASM-007) ----------

  private featureOf(comp: string, feature: string) {
    const got = this.entryOf(comp), f = got?.e.asm ? undefined : got?.e.doc.features.find(x => x.id === feature);
    return got && f ? { ...got, f, d: got.e.doc } : null;
  }

  /** Changes a component's part from the assembly's tree: one undo step here, every copy of the part follows. */
  private changePart(comp: string, fn: (d: PartDoc) => void) {
    const key = this.entryOf(comp)?.c.part;
    if (key) this.change(a => { const e = entryAt(a, key); if (e && !e.asm) { fn(e.doc); tidyPart(e.doc); } });
  }

  /** Edit feature / Edit sketch: opens the part in its place in the assembly with that panel or sketch open. ✓ or ✕ comes back here. */
  editFeatureOf(comp: string, feature: string) {
    const got = this.featureOf(comp, feature);
    if (!got) return;
    const { f, d } = got, rt = routeOf(d), top = this.comp(comp);
    hideCtxBar();
    if (top && rt?.f.id === f.id) { if (rt.f.kind === "cable") this.editCable(top.id); else this.editRoute(top.id); return; }
    if (frozenFeature(d, f.id)) { toast(t("This feature is above the freeze bar. Move the bar above it to change it."), true); return; }
    this.selected = f.type === "plane" && !f.suppressed ? `cp:${comp}|@pl:${f.id}` : featRow(comp, f.id);
    this.editPart(comp, !!top, { feature: f.id, sketch: f.type === "sketch" });
  }

  private suppressFeatureOf(comp: string, feature: string) {
    const got = this.featureOf(comp, feature);
    if (!got) return;
    if (frozenFeature(got.d, feature)) { toast(t("This feature is above the freeze bar. Move the bar above it to change it."), true); return; }
    const on = !got.f.suppressed;
    let along: string[] = [];
    this.selected = featRow(comp, feature);
    this.changePart(comp, d => { along = suppressFeature(d, feature, on); });
    if (along.length) toast(t(on ? "Also suppressed: {list}." : "Also unsuppressed: {list}.", { list: along.map(featureLabel).join(", ") }));
  }

  private async deleteFeatureOf(comp: string, feature: string) {
    const got = this.featureOf(comp, feature);
    if (!got) return;
    if (frozenFeature(got.d, feature)) { toast(t("This feature is above the freeze bar. Move the bar above it to change it."), true); return; }
    const name = featureLabel(got.f.name), deps = dependants(got.d, feature);
    if (deps.length && !(await confirmModal(t("{name} is used by {list}. Delete them too?", { name, list: deps.map(x => featureLabel(x.name)).join(", ") }), t("Delete"), t("Delete feature")))) return;
    this.selected = comp;
    this.changePart(comp, d => dropFeature(d, feature));
    const at = this.rev;
    this.focusRow();
    toast(t("{name} deleted from {part}", { name, part: got.c.name.replace(/<\d+>$/, "") }), "info", { label: t("Undo"), run: () => { if (this.rev === at) this.undo(); } });
  }

  /** A feature's commands: the first ones stand on the toolbar beside its row, all of them in the right-click menu. */
  private featureItems(comp: string, feature: string, bar = false): PopupItem[] {
    const got = this.featureOf(comp, feature);
    if (!got) return [];
    const { f, d } = got, sks = f.type === "sketch" ? [] : flatRows(d).find(x => x.feature.id === feature)?.sketches ?? [];
    const word = (k: Feature) => (f.type === "hole" ? t("Edit position sketch") : sks.length > 1 ? `${t("Edit sketch")}: ${featureLabel(k.name)}` : t("Edit sketch"));
    return [
      [f.type === "sketch" ? t("Edit sketch") : f.type === "plane" ? t("Edit plane") : t("Edit feature"), () => this.editFeatureOf(comp, feature)],
      ...sks.map(k => [word(k), () => this.editFeatureOf(comp, k.id)] as PopupItem),
      [f.suppressed ? t("Unsuppress") : t("Suppress"), () => this.suppressFeatureOf(comp, feature)],
      ...(bar ? [] : [[t("Rename"), () => this.renameState(this.selected!)], [t("Delete"), () => void this.deleteFeatureOf(comp, feature)]] as PopupItem[]),
    ];
  }

  /** On a face of a component: the feature that made it, and the sketch behind that, open from the view too. */
  private faceFeatureItems(hit: { idx: number; face: number }, comp: string): [string, () => void][] {
    const got = this.featureOf(comp, this.faceNames[hit.idx]?.[hit.face]?.split(":")[0] ?? "");
    if (!got) return [];
    const rows = flatRows(got.d), sk = rows.find(x => x.feature.id === got.f.id)?.sketches ?? [];
    return [[`${t("Edit feature")}: ${featureLabel(got.f.name)}`, () => { this.showFeature(comp, got.f.id); this.editFeatureOf(comp, got.f.id); }],
      ...(sk.length === 1 ? [[`${got.f.type === "hole" ? t("Edit position sketch") : t("Edit sketch")}: ${featureLabel(sk[0].name)}`, () => { this.showFeature(comp, sk[0].id); this.editFeatureOf(comp, sk[0].id); }] as [string, () => void]] : [])];
  }

  private slowClick: { id: string; at: number } | null = null;
  private slowTimer = 0;

  /** Selects a feature's row and unfolds everything above it. */
  private showFeature(comp: string, feature: string) {
    const got = this.featureOf(comp, feature);
    if (!got) return;
    const steps = comp.split("/");
    steps.forEach((_, k) => { if (k) this.openComps.add(steps.slice(0, k + 1).join("/")); });
    this.openComps.add(comp);
    const user = flatRows(got.d).find(x => x.sketches.some(k => k.id === feature)), top = user?.feature.id ?? feature;
    if (user) this.folded.delete(featRow(comp, top));
    for (const g of got.d.folders ?? []) if (g.ids.includes(top)) this.folded.delete(`cg:${comp}|${g.id}`);
    this.clearPicked();
    this.selected = got.f.type === "plane" && !got.f.suppressed ? `cp:${comp}|@pl:${feature}` : featRow(comp, feature);
    this.renderTree();
    this.renderBar();
    $("#asm-tree").querySelector(`.ft-row[data-id="${CSS.escape(this.selected)}"]`)?.scrollIntoView({ block: "nearest" });
  }

  /** The keyboard goes to the selected row, as after an edit that was started from it. */
  focusRow() {
    if (!this.doc || !this.selected) return;
    const r = $("#asm-tree").querySelector<HTMLElement>(`.ft-row[data-id="${CSS.escape(this.selected)}"]`);
    r?.scrollIntoView({ block: "nearest" });
    r?.focus({ preventScroll: true });
  }

  /** The faces a part feature's row stands for (a used sketch: those of its feature): the shown component and the feature. */
  private rowFaces(row: string | null): { comp: string; feature: string } | null {
    const rf = rowFeature(row), got = rf && this.featureOf(rf.comp, rf.feature);
    if (!rf || !got) return null;
    return { comp: rf.comp, feature: flatRows(got.d).find(x => x.sketches.some(k => k.id === rf.feature))?.feature.id ?? rf.feature };
  }

  private renderTree0() {
    const box = $("#asm-tree"), search = $<HTMLInputElement>("#asm-search"), q = search.value.trim().toLowerCase();
    search.hidden = !this.doc?.components.length;
    if (!this.doc) { box.innerHTML = ""; search.value = ""; return; }
    const st = new Map(this.statuses.map(s => [s.id, s]));
    const doc = this.doc;
    const isSel = (id: string) => this.selected === id || this.picked.includes(id);
    // One row is always reachable with Tab: the selected one, else the first (the arrows go on from there).
    const top = this.selected ?? "asm";
    const row = (id: string, icon: string, label: string, cls = "", extra = "", pre = "") =>
      `<div class="ft-row${cls}${isSel(id) ? " sel" : ""}" role="treeitem" aria-selected="${isSel(id)}" tabindex="${top === id ? 0 : -1}" data-id="${esc(id)}">${pre}<span class="ft-ico" aria-hidden="true">${icon}</span><span class="ft-name" translate="no">${esc(label)}</span>${extra}</div>`;
    const lt = t("Lightweight: shown from the saved display meshes. Parts are built when a command needs them.");
    let html = row("asm", icon("assembly"), this.fileStem(), " ft-root", this.light ? `<span class="ft-flex muted" data-v="light" title="${esc(lt)}">${esc(t("lightweight"))}</span>` : "");
    // The assembly's own planes above its components, as in other CAD apps (FR-ASM-044); a hidden one is greyed.
    const eye = (id: string) => { const off = this.planeHidden(id), l = off ? t("Show") : t("Hide"); return `<button class="icon${off ? " off" : ""}" tabindex="-1" data-a="peye" title="${esc(l)}" aria-label="${esc(l)}">${icon(off ? "hide" : "show", 16)}</button>`; };
    const pls = this.planes.placed();
    html += `<div class="ft-group" role="group">${STD_PLANES.map(([k]) => row(`std:${k}`, icon(`plane${k}`), stdLabel(doc, k), ` ft-plane${this.planeHidden(`std:${k}`) ? " off" : ""}`, `<span class="ft-tools">${eye(`std:${k}`)}</span>`)).join("")}${row("origin", icon("origin"), stdLabel(doc, "O"), " ft-plane")}</div>`;
    for (const p of doc.planes ?? []) {
      // While the parts are not built yet a face has no place: that is no error.
      const e = this.light || (this.building && !this.geo.size) ? undefined : pls.get(p.id)?.error, msg = e ? t(e.message) : "";
      const warn = e ? `<span class="ft-err" title="${esc(msg)}" role="img" aria-label="${esc(t("Error"))}: ${esc(msg)}">⚠</span>` : "";
      html += row(p.id, icon("plane"), p.name, ` ft-plane ft-rplane${p.hidden ? " off" : ""}${e ? " bad" : ""}`, `${warn}<span class="ft-tools">${eye(p.id)}<button class="icon" tabindex="-1" data-a="del" title="${esc(t("Delete"))}" aria-label="${esc(t("Delete"))}">✕</button></span>`);
    }
    for (const c of this.doc.components) {
      const s = st.get(c.id);
      // A CAD app marks: (f) fixed, (-) under defined, (+) over defined, none when fully defined.
      const sv = this.solved, over = !!sv && (doc.mates ?? []).some(m => (sv.bad.includes(m.id) || sv.missing.includes(m.id)) && this.mateOn(m, c.id));
      const mark = c.fixed ? "(f) " : over ? "(+) " : sv && sv.dof[c.id] === 0 ? "" : "(-) ";
      const err = s ? this.failMark(c.id, doc.parts[c.part]) : "";
      const tools = `<span class="ft-tools"><button class="icon${c.hidden ? " off" : ""}" tabindex="-1" data-a="hide" title="${esc(c.hidden ? t("Show component") : t("Hide component"))}" aria-label="${esc(c.hidden ? t("Show component") : t("Hide component"))}">${icon(c.hidden ? "hide" : "show", 16)}</button><button class="icon" tabindex="-1" data-a="del" title="${esc(t("Delete"))}" aria-label="${esc(t("Delete"))}">✕</button></span>`;
      const sub = !!doc.parts[c.part]?.asm, { html: twist, open } = this.twistFor(c.id, doc.parts[c.part], q);
      const lk = doc.parts[c.part]?.link, gone = this.missingLinks.has(c.part), why = this.refWhy.get(c.part);
      const ltxt = lk ? (!gone ? t("Linked to {file}", { file: lk.path })
        : why === "foreign" ? t("{file} now holds another part. The last loaded copy is shown.", { file: lk.path })
        : why === "damaged" ? t("{file} could not be read. The last loaded copy is shown.", { file: lk.path })
        : t("Linked file not found: {file}. The last loaded copy is shown.", { file: lk.path })) : "";
      const link = lk ? `<span class="ft-link${gone ? " ft-err" : " muted"}" title="${esc(ltxt)}" role="img" aria-label="${esc(ltxt)}">${gone ? "⚠" : icon("link", 14)}</span>` : doc.parts[c.part]?.virtual ? `<span class="ft-virtual muted" title="${esc(t("Virtual: stored in the assembly, not in a file of its own"))}">${esc(t("virtual"))}</span>` : "";
      const rt = sub ? null : routeOf(doc.parts[c.part]?.doc);
      const rlost = (rt?.f.ends.some(e => e.lost) || rt?.f.via?.some(e => e.lost)) ? `<span class="ft-err" data-v="rlost" title="${esc(t("A connection point of this route is gone, so that end stays where it was. Edit the route and pick it again."))}" role="img" aria-label="${esc(t("A connection point of this route is gone, so that end stays where it was. Edit the route and pick it again."))}">⚠</span>` : "";
      const flex = sub && c.flexible ? `<span class="ft-flex muted" title="${esc(t("Flexible: its own mates solve in this assembly"))}">${esc(t("flexible"))}</span>` : "";
      const pcfg = !sub && (doc.parts[c.part]?.doc.configs?.length ?? 0) > 1 ? ` (${doc.parts[c.part].doc.config})` : "";
      // Made in context (FR-ASM-031): -> in context, ->* locked, ->? out of context, as in the part's own tree.
      const xm = !sub && doc.parts[c.part] ? asmCtxMark(doc.parts[c.part].doc, c.id, id => (id === ASM_HOME ? t("Assembly") : this.anyComp(id)?.name)) : null;
      const xt = !xm ? "" : xm.kind === "out" ? t("External references out of context") : xm.kind === "locked" ? t("External references (locked) to {names}", { names: xm.names.join(", ") }) : t("External references to {names}", { names: xm.names.join(", ") });
      const ext = xm ? `<span class="ft-ext" title="${esc(xt)}" role="img" aria-label="${esc(xt)}" translate="no">${xm.kind === "out" ? "->?" : xm.kind === "locked" ? "->*" : "->"}</span>` : "";
      html += row(c.id, icon(sub ? "subasm" : "part"), mark + c.name + pcfg, `${c.hidden || c.suppressed ? " sup" : ""}${this.light ? " ft-light" : ""} ft-comp${sub ? " ft-sub" : ""}${sub && c.flexible ? " ft-flexible" : ""}`, ext + link + flex + rlost + err + tools, twist);
      const inner = (open ? this.innerRows(c, doc.parts[c.part], row, !!q) : "") + (sub ? this.childRows(c.id, doc.parts[c.part].asm!, row, q) : "");
      if (inner) html += `<div class="ft-group" role="group">${inner}</div>`;
    }
    if (this.viewMates && !doc.components.some(c => c.id === this.viewMates)) this.viewMates = null;
    if (doc.mates?.length) {
      const vm = this.viewMates, of = vm ? doc.components.find(c => c.id === vm) : null;
      const shown = vm ? doc.mates.filter(m => this.mateOn(m, vm)) : doc.mates;
      const clear = of ? `<span class="ft-tools ft-vm"><button class="icon" tabindex="-1" data-a="vmclear" title="${esc(t("Show all mates"))}" aria-label="${esc(t("Show all mates"))}">✕</button></span>` : "";
      html += row("folder:mates", icon("mate"), of ? t("Mates of {name}", { name: of.name }) : t("Mates"), ` ft-mates${of ? " ft-vmates" : ""}`, clear);
      html += `<div class="ft-group" role="group">`;
      if (of && !shown.length) html += `<div class="ft-row ft-empty muted" role="treeitem" aria-selected="false">${esc(t("No mates on this component."))}</div>`;
      for (const m of shown) {
        const sv = this.solved, bad = !!sv && (sv.bad.includes(m.id) || sv.missing.includes(m.id));
        const nm = (r: MateRef) => (r.comp === ASM_HOME ? this.planes.name(r) : this.anyComp(r.comp)?.name ?? "?"), names = `${nm(m.a)}, ${nm(m.b)}`;
        const msg = sv?.missing.includes(m.id) ? t("A face of this mate is missing.") : t("This mate cannot be solved with the others: the assembly would be over-defined.");
        const rests = !m.suppressed && !!sv?.asleep.includes(m.id), why = rests ? t("Rests while a component of it is suppressed") : "";
        const err = bad ? `<span class="ft-err" title="${esc(msg)}" role="img" aria-label="${esc(t("Error"))}: ${esc(msg)}">⚠</span>` : rests ? `<span class="muted ft-rests" title="${esc(why)}" role="img" aria-label="${esc(why)}">⏸</span>` : "";
        const tools = `<span class="ft-tools"><button class="icon" tabindex="-1" data-a="del" title="${esc(t("Delete"))}" aria-label="${esc(t("Delete"))}">✕</button></span>`;
        html += row(m.id, MATE_ICON[m.type], `${m.name} (${names})`, `${m.suppressed || rests ? " sup" : ""} ft-mate${bad ? " bad" : ""}`, err + tools);
      }
      html += `</div>`;
    }
    if (doc.patterns?.length) {
      const bad = new Set(this.expanded?.bad ?? []);
      for (const p of doc.patterns) {
        const err = bad.has(p.id) ? `<span class="ft-err" title="${esc(t("The pattern direction is missing or does not fit."))}" role="img" aria-label="${esc(t("Error"))}">⚠</span>` : "";
        const tools = `<span class="ft-tools"><button class="icon" tabindex="-1" data-a="del" title="${esc(t("Delete"))}" aria-label="${esc(t("Delete"))}">✕</button></span>`;
        html += row(p.id, icon(p.kind === "circular" ? "cpattern" : p.kind === "mirror" ? "mirror" : "lpattern"), p.name, `${p.suppressed ? " sup" : ""} ft-pattern`, err + tools);
        const inst = [...(this.expanded?.instances ?? [])].filter(([, v]) => v.pattern === p.id).map(([id]) => this.anyComp(id)).filter((c): c is Component => !!c);
        if (inst.length) html += `<div class="ft-group" role="group">${inst.map(c => {
          const got = this.entryOf(c.id), part = got && !got.e.asm ? got : null, tw = part && this.twistFor(c.id, part.e, "");
          return row(c.id, icon(got?.e.asm ? "subasm" : "part"), c.name, " ft-inst", "", tw?.html ?? "") + (tw?.open ? `<div class="ft-group" role="group">${this.innerRows(c, part!.e, row, false)}</div>` : "");
        }).join("")}</div>`;
      }
    }
    if (doc.features?.length) {
      html += row("folder:features", icon("afeat"), t("Assembly features"), " ft-mates");
      html += `<div class="ft-group" role="group">`;
      for (const f of doc.features) {
        const fs = this.featStatus.find(x => x.id === f.id), bad = !!fs && !fs.ok && !f.suppressed;
        const msg = fs?.message ? t(fs.message) : "";
        const err = bad ? `<span class="ft-err" title="${esc(msg)}" role="img" aria-label="${esc(t("Error"))}: ${esc(msg)}">⚠</span>` : "";
        const tools = `<span class="ft-tools"><button class="icon" tabindex="-1" data-a="del" title="${esc(t("Delete"))}" aria-label="${esc(t("Delete"))}">✕</button></span>`;
        html += row(f.id, icon(f.type === "hole" ? "hole" : "cut"), f.name, `${f.suppressed ? " sup" : ""} ft-afeat${bad ? " bad" : ""}`, err + tools);
      }
      html += `</div>`;
    }
    if (doc.explodes?.length) {
      html += row("folder:explodes", icon("explode"), t("Exploded views"), " ft-mates");
      html += `<div class="ft-group" role="group">${doc.explodes.map(v => row(v.id, icon("explode"), v.name, ` ft-explode${this.exploded === v.id ? " on" : ""}`, `<span class="ft-tools"><button class="icon" tabindex="-1" data-a="xp" title="${esc(this.exploded === v.id ? t("Collapse") : t("Explode"))}" aria-label="${esc(this.exploded === v.id ? t("Collapse") : t("Explode"))}">${icon(this.exploded === v.id ? "collapse" : "explode", 16)}</button><button class="icon" tabindex="-1" data-a="del" title="${esc(t("Delete"))}" aria-label="${esc(t("Delete"))}">✕</button></span>`)).join("")}</div>`;
    }
    if (doc.configs?.length) {
      html += row("folder:configs", icon("config"), t("Configurations"), " ft-mates");
      html += `<div class="ft-group" role="group">${doc.configs.map(s => row(s.id, s.id === doc.activeConfig ? icon("radioOn") : icon("radioOff"), s.id === "cf_default" && s.name === "Default" ? t("Default") : s.name, ` ft-config${s.id === doc.activeConfig ? " on" : ""}`, `<span class="ft-tools"><button class="icon" tabindex="-1" data-a="del" title="${esc(t("Delete"))}" aria-label="${esc(t("Delete"))}">✕</button></span>`)).join("")}</div>`;
    }
    if (doc.states?.length) {
      html += row("folder:states", icon("state"), t("Display states"), " ft-mates");
      html += `<div class="ft-group" role="group">${doc.states.map(s => row(s.id, s.id === doc.activeState ? icon("radioOn") : icon("radioOff"), s.id === "ds_default" && s.name === "Default" ? t("Default") : s.name, ` ft-state${s.id === doc.activeState ? " on" : ""}`, `<span class="ft-tools"><button class="icon" tabindex="-1" data-a="del" title="${esc(t("Delete"))}" aria-label="${esc(t("Delete"))}">✕</button></span>`)).join("")}</div>`;
    }
    if (!this.doc.components.length) html += `<p class="pm-help muted pad">${esc(t("Insert a part or a STEP model to start."))}</p>`;
    box.innerHTML = html;
    this.filterTree(box, search.value);
    box.querySelectorAll<HTMLElement>(".ft-row").forEach(r => {
      const id = r.dataset.id!;
      r.addEventListener("click", e => {
        const a = (e.target as HTMLElement).closest<HTMLElement>("[data-a]")?.dataset.a;
        // Two slow clicks on a name rename the row, as in a part's tree (two quick ones edit it).
        const was = this.slowClick, plain = !a && !this.picking && !e.ctrlKey && !e.metaKey && !e.shiftKey && !!(e.target as HTMLElement).closest(".ft-name") && !!this.nameOf(id);
        clearTimeout(this.slowTimer);
        this.slowClick = plain ? { id, at: e.timeStamp } : null;
        if (plain && was?.id === id && e.detail === 1 && e.timeStamp - was.at > 600 && e.timeStamp - was.at < 2500) this.slowTimer = window.setTimeout(() => { if (!this.picking) this.renameState(id); }, 450);
        if (a === "vmclear") { this.showMatesOf(null); return; }
        if (a === "twist") { const set = /^c[fgp]:/.test(id) ? this.folded : this.openComps; if (!set.delete(id)) set.add(id); this.renderTree(); return; }
        if (id.startsWith("cg:")) { this.selected = id; this.renderTree(); return; }
        const rf = id.startsWith("cf:") ? rowFeature(id) : null;
        if (rf) {
          if (this.picking) return;
          this.clearPicked();
          this.selected = id; this.renderTree(); this.renderBar();
          if (e.detail < 2) this.showFeatureBar(id);
          return;
        }
        const ref = this.doc && rowRef(this.doc, id);
        if (ref) {
          if (a === "peye") this.togglePlane(id);
          else if (a === "del") void this.deletePlane(id);
          else if (!this.picking && (e.ctrlKey || e.metaKey)) this.pickPlaneEarly(id);
          else if (!this.picking || !this.takeRow(ref)) this.selectPlane(id);
          return;
        }
        const c = this.comp(id), mt = this.doc?.mates?.find(x => x.id === id), pt = this.doc?.patterns?.find(x => x.id === id), xv = this.doc?.explodes?.find(x => x.id === id);
        // Ctrl+click adds a component to the selection, or takes it out (FR-SEL-007).
        if (c && !a && (e.ctrlKey || e.metaKey)) { this.togglePick(id); return; }
        if (!a || !c) { this.clearPicked(); }
        const ds = this.doc?.states?.find(x => x.id === id);
        if (ds) { if (a === "del") this.deleteDisplayState(id); else this.activateDisplayState(id); return; }
        const cf = this.doc?.configs?.find(x => x.id === id);
        if (cf) { if (a === "del") this.deleteAsmConfig(id); else this.activateAsmConfig(id); return; }
        const af = this.doc?.features?.find(x => x.id === id);
        if (af) { if (a === "del") this.deleteFeature(id); else { this.selected = id; this.renderTree(); this.renderBar(); } return; }
        if (pt && a === "del") { this.deletePattern(id); return; }
        if (xv && a === "del") { this.deleteExplode(id); return; }
        if (xv && a === "xp") { this.toggleExplode(id); return; }
        if (pt || xv || this.anyComp(id) || this.entryOf(id)) { this.selected = id; this.renderTree(); this.renderBar(); if (!c) { if (!pt && !xv) this.showRowBar(id); return; } }
        if (mt && a === "del") { void this.deleteMate(id); return; }
        if (mt) { this.selected = id; this.renderTree(); this.renderBar(); return; }
        if (c && a === "hide") { this.setHidden(id, !c.hidden); return; }
        if (c && a === "del") { void this.deleteComponent(id); return; }
        this.selected = c ? id : null;
        this.renderTree();
        this.renderBar();
        if (c && e.detail < 2) this.showRowBar(id);
      });
      r.addEventListener("dblclick", e => {
        clearTimeout(this.slowTimer);
        if ((e.target as HTMLElement).matches("input")) return;
        const c = this.comp(id), mt = this.doc?.mates?.find(x => x.id === id), pt = this.doc?.patterns?.find(x => x.id === id), xv = this.doc?.explodes?.find(x => x.id === id);
        const af = this.doc?.features?.find(x => x.id === id);
        if (af) { this.startFeature(af); return; }
        const rf = rowFeature(id);
        if (rf) { if (!this.picking) this.editFeatureOf(rf.comp, rf.feature); return; }
        const pl = this.doc?.planes?.find(x => x.id === id);
        if (pl && !this.picking) { hideCtxBar(); this.startPlane(pl); return; }
        if (mt) this.startMate(mt); else if (pt) this.startPattern(pt); else if (xv) this.toggleExplode(id); else if (c && !c.fixed) this.moveComponent(id);
      });
      r.addEventListener("contextmenu", e => {
        e.preventDefault();
        const c = this.comp(id), mt = this.doc?.mates?.find(x => x.id === id);
        const rf = id.startsWith("cf:") ? rowFeature(id) : null;
        if (rf) { if (!this.picking) { this.clearPicked(); this.selected = id; this.renderTree(); this.renderBar(); hideCtxBar(); this.popup(this.featureItems(rf.comp, rf.feature), e.clientX, e.clientY); } return; }
        const items = this.doc && rowRef(this.doc, id) ? this.planeItems(id) : [];
        if (items.length) { if (!this.picking) { this.selectPlane(id); hideCtxBar(); } this.popup(items, e.clientX, e.clientY); return; }
        if (c && this.picked.length > 1 && this.picked.includes(id)) { this.multiMenu(this.selection(), e.clientX, e.clientY); return; }
        // The menu acts on this row, so the row is the selection now, here and in the view.
        if (!this.picking && (this.anyComp(id) || mt || [this.doc?.features, this.doc?.patterns, this.doc?.explodes].some(l => l?.some(x => x.id === id)))) {
          this.clearPicked();
          this.selected = id;
          this.renderTree();
          this.renderBar();
        }
        if (c) this.menu(c, e.clientX, e.clientY);
        // a component of a sub-assembly or a pattern copy: its document opens too
        const inner = c ? null : this.entryOf(id);
        if (inner) { this.popup([], e.clientX, e.clientY, this.compIcons(id, e.clientX, e.clientY)); return; }
        const ds = this.doc?.states?.find(x => x.id === id);
        if (ds) { this.popup([[t("Activate"), () => this.activateDisplayState(id)], [t("Rename"), () => this.renameState(id)], [t("Add display state"), () => this.addDisplayState()], [t("Delete"), () => this.deleteDisplayState(id)]], e.clientX, e.clientY); return; }
        const cf = this.doc?.configs?.find(x => x.id === id);
        if (cf) { this.popup([[t("Activate"), () => this.activateAsmConfig(id)], [t("Rename"), () => this.renameState(id)], [t("Add configuration"), () => this.addAsmConfig()], [t("Delete"), () => this.deleteAsmConfig(id)]], e.clientX, e.clientY); return; }
        if (id === "folder:configs") { this.popup([[t("Add configuration"), () => this.addAsmConfig()]], e.clientX, e.clientY); return; }
        if (id === "asm") { this.popup([[t("Properties…"), () => void this.editProps()], [t("Add configuration"), () => this.addAsmConfig()], [t("Add display state"), () => this.addDisplayState()], ...(this.linkCount() ? [[t("Update links…"), () => this.updateLinks()] as [string, () => void]] : [])], e.clientX, e.clientY); return; }
        const af = this.doc?.features?.find(x => x.id === id);
        if (af) { this.popup([[t("Edit feature"), () => this.startFeature(af)], [t("Rename"), () => this.renameState(id)], [af.suppressed ? t("Unsuppress") : t("Suppress"), () => this.change(d => { const q = d.features?.find(x => x.id === id); if (q) { if (q.suppressed) delete q.suppressed; else q.suppressed = true; } })], [t("Delete"), () => this.deleteFeature(id)]], e.clientX, e.clientY); return; }
        if (id === "folder:states") { this.popup([[t("Add display state"), () => this.addDisplayState()]], e.clientX, e.clientY); return; }
        const pt = this.doc?.patterns?.find(x => x.id === id), xv = this.doc?.explodes?.find(x => x.id === id);
        if (pt) this.popup([[t("Edit pattern"), () => this.startPattern(pt)], [t("Rename"), () => this.renameState(id)], [pt.suppressed ? t("Unsuppress") : t("Suppress"), () => this.change(d => { const q = d.patterns?.find(x => x.id === id); if (q) { if (q.suppressed) delete q.suppressed; else q.suppressed = true; } })], [t("Delete"), () => this.deletePattern(id)]], e.clientX, e.clientY);
        else if (xv) this.popup([[this.exploded === id ? t("Collapse") : t("Explode"), () => this.toggleExplode(id)], [t("Edit exploded view"), () => this.startExplode(xv)], [t("Rename"), () => this.renameState(id)], [xv.lines ? t("Hide explode lines") : t("Show explode lines"), () => this.setExplodeLines(id, !xv.lines)], [t("Delete"), () => this.deleteExplode(id)]], e.clientX, e.clientY);
        else if (mt) this.popup([
          [t("Edit mate"), () => this.startMate(mt)],
          [t("Rename"), () => this.renameState(mt.id)],
          ...(this.canFlip(mt) ? [[t("Flip mate alignment"), () => this.flipMate(mt.id)] as [string, () => void]] : []),
          [mt.suppressed ? t("Unsuppress") : t("Suppress"), () => this.suppressMate(mt.id, !mt.suppressed)],
          [t("Delete"), () => void this.deleteMate(mt.id)],
        ], e.clientX, e.clientY);
      });
    });
  }

  /** Sets (or clears) the material of a component's part from the assembly, as a CAD app's Edit Material does:
   *  every instance of that part follows, and the BOM and mass properties with it. One undo step. */
  setPartMaterial(id: string, m: ReturnType<typeof toRef> | null) {
    this.change(d => {
      const c = d.components.find(x => x.id === id), e = c && d.parts[c.part];
      if (!e || e.asm || !e.doc) return;
      if (m) e.doc.material = m; else delete e.doc.material;
    });
  }

  async pickPartMaterial(id: string) {
    const c = this.doc?.components.find(x => x.id === id), e = c && this.doc?.parts[c.part];
    if (!e || e.asm) return;
    const r = await pickMaterial({ current: e.doc?.material ?? null, allowNone: true });
    if (r) this.setPartMaterial(id, r.material ? toRef(r.material) : null);
  }

  /** View mates (FR-MATE): the Mates folder lists only the mates on component `id`; null shows them all again. */
  showMatesOf(id: string | null) {
    this.viewMates = id;
    this.renderTree();
    const r = document.querySelector<HTMLElement>('#asm-tree [data-id="folder:mates"]');
    if (id) r?.scrollIntoView({ block: "nearest" });
  }

  /** What Open can open from a component: itself, then the sub-assemblies it lies in, the nearest first. */
  private openable(id: string) {
    const steps = id.split("/"), out: { id: string; name: string; asm: boolean }[] = [];
    for (let k = steps.length; k; k--) { const g = this.entryOf(steps.slice(0, k).join("/")); if (g) out.push({ id: steps.slice(0, k).join("/"), name: g.c.name, asm: !!g.e.asm }); }
    return out;
  }

  /**
   * The context toolbar's icons for a component (FR-ASM-007): Open first, with ▾ for the sub-assemblies around a part
   * inside one, then Edit in context and the switches used most. The rest act on the top-level component.
   */
  private compIcons(id: string, x: number, y: number): BarItem[] {
    const list = this.openable(id), c = this.comp(topOf(id)), first = list[0], out: BarItem[] = [];
    const word = (o: { asm: boolean }) => (o.asm ? t("Open sub-assembly") : t("Open part"));
    if (first) out.push({ label: word(first), tip: `${word(first)}: ${first.name}`, run: () => this.editPart(first.id) });
    if (list.length > 1) out.push({ label: t("Choose what to open"), caret: true, run: () => this.popup(list.map(o => [`${word(o)}: ${o.name}`, () => this.editPart(o.id)] as PopupItem), x, y) });
    if (!c || id !== c.id && !this.expanded?.instances.has(id) && !id.startsWith(`${c.id}/`)) return out;
    if (id === c.id && first && !first.asm) out.push({ label: t("Edit in context"), run: () => this.editPart(c.id, true) });
    const nested = id !== c.id, on = (label: string, run: () => void, gap = false) => out.push({ label, run, gap, ...(nested ? { tip: `${label.replace("…", "")}: ${c.name}` } : {}) });
    on(c.hidden ? t("Show component") : t("Hide component"), () => this.setHidden(c.id, !c.hidden), true);
    on(c.opacity !== undefined && c.opacity < 1 ? t("Make opaque") : t("Change transparency"), () => this.setOpacity(c.id, c.opacity !== undefined && c.opacity < 1 ? null : 0.35));
    on(c.suppressed ? t("Unsuppress") : t("Suppress"), () => this.setSuppressed(c.id, !c.suppressed));
    on(c.fixed ? t("Float") : t("Fix"), () => this.setFixed(c.id, !c.fixed));
    on(t("View mates"), () => this.showMatesOf(c.id), true);
    on(t("Component colour…"), () => this.pickColor([c]));
    return out;
  }

  /** The context toolbar beside a component just clicked, in the view or at the edge of the tree. */
  private showCompBar(id: string, at: { x: number; y: number }, beside = false) {
    if (!this.doc || this.picking || this.moving || this.picked.length > 1) return;
    showCtxBar(this.compIcons(id, at.x, at.y), at, beside);
  }

  /** Part file ▸ (FR-ASM-003): where the component's document is kept, seldom changed, so not in the main menu. */
  private fileItems(c: Component): PopupItem[] {
    const e = this.doc?.parts[c.part];
    return [
      ...(e?.virtual ? [[t("Keep in its own file"), () => this.setVirtual(c.part, false)] as PopupItem] : [[t("Make virtual (store in assembly)"), () => this.setVirtual(c.part, true)] as PopupItem]),
      ...(e?.link ? [] : [[t("Link to file…"), () => this.linkComponent(c.id)] as PopupItem]),
      ...(e?.link ? [[t("Update links…"), () => this.updateLinks()] as PopupItem] : []),
    ];
  }

  /** The context toolbar of a feature's row: Edit feature first. */
  private showFeatureBar(id: string) {
    const rf = rowFeature(id), row = $("#asm-tree").querySelector<HTMLElement>(`.ft-row[data-id="${CSS.escape(id)}"]`), box = $("#asm-tree").parentElement;
    if (!rf || !row || !box || this.moving) return;
    const r = row.getBoundingClientRect();
    showCtxBar(this.featureItems(rf.comp, rf.feature, true).map(([label, run]) => ({ label, run })), { x: box.getBoundingClientRect().right, y: r.top + r.height / 2 }, true);
  }

  /** The context toolbar beside a tree row: at the tree's edge, so it covers no other row. */
  private showRowBar(id: string) {
    const row = $("#asm-tree").querySelector<HTMLElement>(`.ft-row[data-id="${CSS.escape(id)}"]`), box = $("#asm-tree").parentElement;
    if (!row || !box) return;
    const r = row.getBoundingClientRect();
    this.showCompBar(id, { x: box.getBoundingClientRect().right, y: r.top + r.height / 2 }, true);
  }

  /** The right-click menu; `at` = the component under the pointer when it lies inside `c`. */
  private menu(c: Component, x: number, y: number, at = c.id, first: [string, () => void][] = []) {
    this.popup([
      ...first,
      ...(routeOf(this.doc?.parts[c.part]?.doc)?.f.kind === "cable" ? [[t("Edit cable…"), () => this.editCable(c.id)], [t("Cut list…"), () => this.showRouteCutList(c.id)]] as [string, () => void][]
        : routeOf(this.doc?.parts[c.part]?.doc) ? [[t("Edit route…"), () => this.editRoute(c.id)], [t("Edit path"), () => this.editRoutePath(c.id)], [t("Cut list…"), () => this.showRouteCutList(c.id)]] as [string, () => void][] : []),
      ...(this.doc?.parts[c.part]?.asm ? [[c.flexible ? t("Make rigid") : t("Make flexible"), () => this.setFlexible(c.id, !c.flexible)] as [string, () => void]] : []),
      ...(this.doc?.parts[c.part]?.asm ? [] : [[t("Mate references…"), () => this.startMateRef(c.id)] as [string, () => void]]),
      ...(this.partConfigs(c.id).names.length > 1 ? [[t("Configuration…"), () => this.popup(this.partConfigs(c.id).names.map(n => [`${n === this.partConfigs(c.id).current ? "● " : ""}${n}`, () => this.setComponentConfig(c.id, n)] as [string, () => void]), x, y)] as [string, () => void]] : []),
      ...(c.fixed ? [] : [[t("Move component"), () => this.moveComponent(c.id)] as [string, () => void]]),
      ...(c.hidden || c.suppressed ? [] : [[t("Isolate"), () => this.isolate([c.id], "hide")], [t("Make others transparent"), () => this.isolate([c.id], "trans")]] as [string, () => void][]),
      ...(this.doc?.parts[c.part]?.asm ? [] : [[t("Material…"), () => void this.pickPartMaterial(c.id)] as [string, () => void]]),
      ...(c.color ? [[t("Reset colour"), () => this.setColor(c.id, null)] as [string, () => void]] : []),
      [t("Replace component…"), () => this.replaceComponent(c.id)],
      ...((v => (v ? [[t("Buy at {vendor}", { vendor: v.vendor }), () => window.open(v.url, "_blank", "noopener,noreferrer")] as [string, () => void]] : []))(vendorOf(this.doc?.parts[c.part]?.doc))),
      [`${this.doc?.parts[c.part]?.asm ? t("Sub-assembly file") : t("Part file")} ▸`, () => this.popup(this.fileItems(c), x, y)],
      [t("Rename"), () => this.renameState(c.id)],
      [t("Delete"), () => void this.deleteComponent(c.id)],
    ], x, y, this.compIcons(at, x, y));
  }

  /** Where the last menu opened, for a command that follows it with its own. */
  private popupAt: [number, number] = [0, 0];
  private popup(items: PopupItem[], x: number, y: number, icons: BarItem[] = []) {
    hideCtxBar();
    this.popupAt = [x, y];
    document.getElementById("asm-menu")?.remove();
    const m = document.createElement("div");
    m.id = "asm-menu";
    m.className = "mc-menu";
    m.setAttribute("role", "menu");
    const heading = items.some(it => it[2]) ? `<div class="mc-menu-h" role="presentation">${esc(t("Open documents"))}</div>` : "";
    // the context toolbar's icons on top, as in other CAD apps
    const row = icons.length ? `<div class="mc-ctxrow" role="group" aria-label="${esc(t("Context toolbar"))}">${barHtml(icons, i => `role="menuitem" data-c="${i}"`)}</div>` : "";
    m.innerHTML = row + heading + items.map(([l, , d], i) => d ? docRowHtml(l, d, `role="menuitem" data-i="${i}"`)
      : `<button role="menuitem" data-i="${i}"><span class="mc-i" aria-hidden="true">${menuIcon(l)}</span>${esc(l)}</button>`).join("");
    m.style.left = `${x}px`;
    m.style.top = `${y}px`;
    document.body.appendChild(m);
    // Kept inside the window: a menu on the tree's last rows opens upwards, and scrolls when taller than the window (exam #66).
    const r = m.getBoundingClientRect(), H = window.innerHeight, W = window.innerWidth;
    if (r.height > H - 8) { m.style.maxHeight = `${H - 8}px`; m.style.overflowY = "auto"; }
    const h = Math.min(r.height, H - 8);
    if (y + h > H - 4) m.style.top = `${Math.max(4, Math.min(y - h, H - 4 - h))}px`;
    if (x + r.width > W - 4) m.style.left = `${Math.max(4, W - 4 - r.width)}px`;
    m.querySelectorAll<HTMLButtonElement>("button").forEach(b => b.addEventListener("click", () => { if (b.dataset.c) { m.remove(); icons[Number(b.dataset.c)].run(); return; } const it = items[Number(b.dataset.i)]; if (it[2]?.why) return; m.remove(); it[1](); }));
    // Esc closes the menu and gives the focus back; the arrows move through its items
    const opener = document.activeElement as HTMLElement | null;
    m.addEventListener("keydown", ev => {
      const bs = [...m.querySelectorAll<HTMLButtonElement>("button")], i = bs.indexOf(document.activeElement as HTMLButtonElement);
      if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); m.remove(); if (opener?.isConnected) opener.focus(); }
      else if (ev.key === "ArrowRight" || ev.key === "ArrowLeft") { if (i >= 0 && i < icons.length) { ev.preventDefault(); bs[(i + (ev.key === "ArrowRight" ? 1 : icons.length - 1)) % icons.length].focus(); } }
      else if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
        // up and down step over the icons as one row
        ev.preventDefault();
        const down = ev.key === "ArrowDown", n = icons.length, last = bs.length - 1;
        const to = i < n ? (down ? (n > last ? 0 : n) : last) : down ? (i === last ? 0 : i + 1) : i === n && n ? 0 : i ? i - 1 : last;
        bs[to]?.focus();
      }
    });
    setTimeout(() => document.addEventListener("pointerdown", ev => { if (!m.contains(ev.target as Node)) m.remove(); }, { once: true }), 0);
    m.querySelector<HTMLButtonElement>("button:not([aria-disabled])")?.focus();
  }

  private wasCmd = false;
  private renderPanel() {
    if (this.picking !== this.wasPicking || this.picking) { this.wasPicking = this.picking; this.host.picking?.(this.picking); }
    // a command's panel lives in the Assembly tab: it comes to the front when a command starts (the Study tab may be there)
    const cmd = this.picking || !!this.interfere || !!this.moving;
    if (cmd !== this.wasCmd) {
      this.wasCmd = cmd;
      if (cmd) {
        this.host.selectLeftTab("asm");
        // the panel takes the focus (the bar's button is redrawn), so Enter, Esc and Tab reach it
        requestAnimationFrame(() => {
          const pm = document.querySelector<HTMLElement>("#asm-pm"), a = document.activeElement as HTMLElement | null;
          if (!pm || pm.hidden || (a && pm.contains(a)) || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return;
          focusPanel(pm);
        });
      }
    }
    if (!this.mating) this.removeMateBar();
    if (this.mating) { this.renderMatePanel(); return; }
    if (this.patterning) { this.renderPatternPanel(); return; }
    if (this.exploding) { this.renderExplodePanel(); return; }
    if (this.interfere) { this.renderInterference(); return; }
    if (this.fastening) { this.renderFastenerPanel(); return; }
    if (this.refing) { this.renderRefPanel(); return; }
    if (this.featuring) { this.renderFeaturePanel(); return; }
    if (this.placing) { this.renderPlacePanel(); return; }
    if (this.planes.draft) { this.planes.renderPanel($("#asm-pm")); return; }
    if (this.routing) { this.renderRoutePanel(); return; }
    if (this.cabling) { this.renderCablePanel(); return; }
    const pm = $("#asm-pm");
    if (pm.dataset.id === "mate") delete pm.dataset.id;
    const c = this.comp(this.moving);
    pm.hidden = !c;
    if (!c) { pm.innerHTML = ""; delete pm.dataset.id; return; }
    const p: V3 = [c.tf[3], c.tf[7], c.tf[11]], r = poseAngles(c.tf, this.typedAngles.get(c.id));
    const now: Record<string, number> = { x: p[0], y: p[1], z: p[2], rx: r[0], ry: r[1], rz: r[2] };
    const fmt = (v: number) => String(Math.round(v * 1e6) / 1e6);
    // The same component: refresh the values in place, so typing on into the next box is not lost.
    if (pm.dataset.id === c.id) {
      pm.querySelectorAll<HTMLInputElement>("input[data-pose]").forEach(i => { if (i !== document.activeElement && Number(i.value.replace(",", ".")) !== now[i.dataset.pose!]) i.value = fmt(now[i.dataset.pose!]); });
      return;
    }
    pm.dataset.id = c.id;
    const f = (k: string, label: string, v: number, unit: string) => `<label class="pm-field"><span>${esc(label)}</span><span class="pm-in"><input type="text" inputmode="decimal" data-pose="${k}" value="${esc(fmt(v))}" spellcheck="false" /><span class="muted">${unit}</span></span></label>`;
    pm.innerHTML = `<div class="pm-head"><h3>${esc(t("Move component"))}</h3><button class="icon" data-a="ok" title="${esc(t("OK (Enter)"))}" aria-label="${esc(t("OK (Enter)"))}">✓</button></div>`
      + `<p class="pm-help" translate="no">${esc(c.name)}</p>`
      + `<fieldset class="pm-sec"><legend>${esc(t("Position"))}</legend>${f("x", "X", p[0], "mm")}${f("y", "Y", p[1], "mm")}${f("z", "Z", p[2], "mm")}</fieldset>`
      + `<fieldset class="pm-sec"><legend>${esc(t("Rotation"))}</legend>${f("rx", t("About X"), r[0], "°")}${f("ry", t("About Y"), r[1], "°")}${f("rz", t("About Z"), r[2], "°")}</fieldset>`
      + (this.dragAxis(c.id) ? `<fieldset class="pm-sec"><legend>${esc(t("Turn on its mate axis"))}</legend><label class="pm-field"><span>${esc(t("Turn by"))}</span><span class="pm-in"><input type="text" inputmode="decimal" data-turn value="0" spellcheck="false" /><span class="muted">°</span></span></label><p class="pm-help muted">${esc(t("Enter turns the component by this angle about the axis of its concentric, hinge or screw mate; the parts mated to it follow."))}</p></fieldset>` : "")
      + `<label class="pm-field pm-check"><input type="checkbox" data-a="collide"${this.collide ? " checked" : ""} /> ${esc(t("Collision detection"))}</label>`
      + `<p class="pm-help muted">${esc(t("Or drag the component in the view."))}${this.collide ? ` ${esc(t("The drag stops where it would touch another component."))}` : ""}</p><p class="pm-help muted">${esc(t("Hold Alt while dragging a face onto a face of another component to mate them."))}</p>`;
    pm.querySelector("[data-a=ok]")!.addEventListener("click", () => { this.moving = null; this.renderPanel(); });
    pm.querySelector<HTMLInputElement>("[data-a=collide]")!.addEventListener("change", e => {
      this.collide = (e.target as HTMLInputElement).checked;
      delete pm.dataset.id;
      this.renderPanel();
    });
    pm.onkeydown = e => { if (e.key === "Escape") { this.moving = null; this.renderPanel(); } };
    const turn = pm.querySelector<HTMLInputElement>("input[data-turn]");
    turn?.addEventListener("keydown", e => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      e.stopPropagation();
      const deg = Number(turn.value.replace(",", "."));
      if (!Number.isFinite(deg)) { turn.setAttribute("aria-invalid", "true"); return; }
      turn.removeAttribute("aria-invalid");
      if (!deg) return;
      const res = this.turnOnAxis(c.id, deg);
      if (!res) { toast(t("The mates do not let the component turn that far."), true); return; }
      this.typedAngles.delete(c.id);
      this.change(d => { for (const x of d.components) if (res[x.id]) x.tf = res[x.id]; });
      turn.select();
    });
    pm.querySelectorAll<HTMLInputElement>("input[data-pose]").forEach(inp => {
      const apply = () => {
        const vals: Record<string, number> = {};
        for (const i of pm.querySelectorAll<HTMLInputElement>("input[data-pose]")) {
          const v = Number(i.value.replace(",", "."));
          if (!Number.isFinite(v)) { i.setAttribute("aria-invalid", "true"); return; }
          i.removeAttribute("aria-invalid");
          vals[i.dataset.pose!] = v;
        }
        const tf = fromPose([vals.x, vals.y, vals.z], [vals.rx, vals.ry, vals.rz]);
        this.typedAngles.set(c.id, [vals.rx, vals.ry, vals.rz]);
        this.change(d => { const x = d.components.find(k => k.id === c.id); if (x) x.tf = tf; });
      };
      inp.addEventListener("change", apply);
      // Enter applies and goes on to the next box, as Tab does; on the last one it closes the panel (exam #65).
      inp.addEventListener("keydown", e => {
        if (e.key !== "Enter") return;
        e.preventDefault();
        apply();
        const all = [...pm.querySelectorAll<HTMLInputElement>("input[data-pose]")], next = all[all.indexOf(inp) + 1];
        if (next) { next.focus(); next.select(); } else { this.moving = null; this.renderPanel(); }
      });
    });
  }

  private refText(ref?: MateRef) {
    if (!ref) return t("Click a face");
    if (ref.comp === ASM_HOME && (refKind(ref.face) === "plane" || ref.face === "@o:O" || this.worldGeo(ref)?.k === "plane")) return `${t("Assembly")}: ${this.planes.name(ref)}`;
    const c = this.anyComp(ref.comp) ?? (ref.comp === ASM_HOME ? { name: t("Assembly"), part: ASM_HOME } : null), g = c && this.geo.get(c.part)?.get(ref.face);
    const kind = refKind(ref.face), o = originOf(ref.face);
    if (kind === "plane") return `${c?.name ?? "?"}: ${this.planes.name(ref)}`;
    // A standard plane or origin someone named is called that.
    const std = stdKeyOf(ref.face), e = std && this.entryOf(ref.comp)?.e;
    if (std && e && (e.asm ?? e.doc).stdNames?.[std]) return `${c?.name ?? "?"}: ${stdLabel(e.asm ?? e.doc, std)}`;
    const what = o ? t(ORIGIN_LABEL[o])
      : kind === "vertex" ? t("Vertex")
        : kind === "cam" ? (g?.k === "cam" ? t("Cam profile, {n} mm high", { n: String(Math.round((g.cam.h1 - g.cam.h0) * 100) / 100) }) : t("Cam profile"))
        : kind === "path" ? (g?.k === "curve" ? t("Path, {n} mm", { n: String(Math.round(g.path.length * 100) / 100) }) : t("Path"))
        : kind === "edge" ? (g?.k === "axis" && g.c ? t("Circular edge") : t("Straight edge"))
          : g?.k === "point" ? t("Spherical face") : g?.k === "axis" ? (g.r > 0 && this.isCone(c!.part, ref.face) ? t("Conical face") : t("Cylindrical face")) : t("Flat face");
    return `${c?.name ?? "?"}: ${what}`;
  }

  /** Where the last mate face was clicked (client px), for the mate bar (gap list A4). */
  private mateAt: [number, number] | null = null;

  private removeMateBar() { document.getElementById("asm-matebar")?.remove(); }

  /**
   * Mate pop-up toolbar (gap list A4): once two faces are picked, the mate types that fit them, the alignment flip,
   * the value of a distance/angle mate and ✓/✕ sit beside the last click, as in other CAD apps; the panel stays the full version.
   */
  private renderMateBar(fits: Set<MateType>) {
    const m = this.mating, vp = document.getElementById("viewport");
    if (!m?.a || !m.b || !vp || !this.mateAt) { this.removeMateBar(); return; }
    let bar = document.getElementById("asm-matebar");
    const keep = bar?.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.mb : undefined;
    if (!bar) { bar = document.createElement("div"); bar.id = "asm-matebar"; bar.className = "asm-matebar"; bar.setAttribute("role", "toolbar"); bar.setAttribute("aria-label", t("Mate")); vp.appendChild(bar); }
    const types = [...MATE_TYPES, "path" as const].filter(k => fits.has(k));
    const canAlign = !!m.type && this.canFlip({ type: m.type, a: m.a, b: m.b, d: m.d });
    const deg = m.type === "angle", badV = m.bad?.mv;
    const val = m.type === "distance" || deg ? Math.round((deg ? ((m.value ?? 0) * 180) / Math.PI : m.value ?? 0) * 1e6) / 1e6 : null;
    bar.innerHTML = types.map(k => `<button class="mb-t${m.type === k ? " on" : ""}" data-mbt="${k}" aria-pressed="${m.type === k}" title="${esc(t(MATE_LABEL[k]))}" aria-label="${esc(t(MATE_LABEL[k]))}">${MATE_ICON[k]}</button>`).join("")
      + (val != null ? `<span class="mb-val"><input type="text" inputmode="decimal" data-mb="val" value="${esc(badV ? badV.text : String(val))}" spellcheck="false" aria-label="${esc(t(deg ? "Angle" : "Distance"))}"${badV ? ` aria-invalid="true" title="${esc(badV.msg)}"` : ""} /><span class="muted">${deg ? "°" : "mm"}</span></span>` : "")
      + (canAlign && m.type ? `<button data-mb="flip" title="${esc(t("Flip mate alignment"))}" aria-label="${esc(t("Flip mate alignment"))}">${icon("flip")}</button>` : "")
      + `<button class="mb-ok" data-mb="ok" title="${esc(t("OK (Enter)"))}" aria-label="${esc(t("OK (Enter)"))}">✓</button><button class="mb-x" data-mb="cancel" title="${esc(t("Clear selections"))}" aria-label="${esc(t("Clear selections"))}">✕</button>`;
    const r = vp.getBoundingClientRect(), [cx, cy] = this.mateAt;
    const w = bar.offsetWidth || 240, h = bar.offsetHeight || 34;
    bar.style.left = `${Math.max(4, Math.min(r.width - w - 4, cx - r.left + 18))}px`;
    bar.style.top = `${Math.max(4, Math.min(r.height - h - 4, cy - r.top + 18))}px`;
    bar.querySelectorAll<HTMLButtonElement>("[data-mbt]").forEach(b => b.addEventListener("click", () => this.setMateType(b.dataset.mbt as MateType)));
    bar.querySelector("[data-mb=flip]")?.addEventListener("click", () => { const f = this.flipped(this.draftMate() ?? ({ type: m.type!, a: m.a!, b: m.b! } as Mate), m.now), to = f.align ?? f.way; if (to) m.align = to; else m.flip = f.flip; m.alignSet = true; this.previewMate(); });
    bar.querySelector("[data-mb=ok]")!.addEventListener("click", () => this.okMate());
    bar.querySelector("[data-mb=cancel]")!.addEventListener("click", () => this.clearMatePicks());
    const vi = bar.querySelector<HTMLInputElement>("[data-mb=val]");
    if (vi) {
      const shown = vi.value;
      let taken = false;
      const take = () => { taken = true; return this.takeMateValue("mv", vi.value); };
      vi.addEventListener("change", () => { if (!taken) { take(); this.previewMate(); } });
      vi.addEventListener("keydown", e => { if (e.key !== "Enter") return; e.preventDefault(); e.stopPropagation(); if (vi.value === shown && !badV) { this.okMate(); return; } const ok = take(); this.previewMate(); if (ok) this.okMate(); });
      if (keep === "val") { vi.focus(); vi.select(); }
    }
  }

  /** The path mate's fields: where along the path, from which end, and the axis kept along it (FR-MMT-004). */
  private pathFields(m: MateDraft): string {
    const unit = m.pathMode === "pct" ? "%" : "mm";
    return `<label class="pm-field"><span>${esc(t("Position"))}</span><select data-a="pmode"><option value=""${m.pathMode ? "" : " selected"}>${esc(t("Free"))}</option><option value="dist"${m.pathMode === "dist" ? " selected" : ""}>${esc(t("Distance"))}</option><option value="pct"${m.pathMode === "pct" ? " selected" : ""}>${esc(t("Percent"))}</option></select></label>`
      + (m.pathMode ? this.mateField("pval", "Along path", m.value ?? 0, unit, 'data-a="pval"')
        + `<label class="pm-field pm-check"><input type="checkbox" data-a="flip"${m.flip ? " checked" : ""} /> ${esc(t("From the other end"))}</label>` : "")
      + `<div class="pm-field"><span id="pm-pfollow">${esc(t("Follow path"))}</span><button class="pm-box${m.follow ? " focus" : ""}" data-a="pfollow" aria-pressed="${!!m.follow}" aria-labelledby="pm-pfollow pm-pfollow-v" translate="no"><span id="pm-pfollow-v">${esc(m.c ? this.refText(m.c) : t("None"))}</span></button></div>`
      + (m.c ? `<button class="btn small" data-a="pnofollow">${esc(t("Let it turn freely"))}</button>` : "")
      + `<p class="pm-help muted">${esc(t("The point or circle centre runs along the path. Free leaves it to slide; a distance or percent holds it there, and a motor or key moves it. Follow path turns the picked axis with the path's direction."))}</p>`;
  }

  private bindPathFields(pm: HTMLElement, m: MateDraft) {
    const sel = pm.querySelector<HTMLSelectElement>("[data-a=pmode]");
    sel?.addEventListener("change", () => {
      const mode = (sel.value || undefined) as MateDraft["pathMode"];
      // Start where the point is now on the path, so choosing a mode does not move it.
      const at = this.pathPlace();
      m.pathMode = mode;
      m.value = mode && at ? Math.round((mode === "pct" ? (100 * at.s) / at.len : at.s) * 1e3) / 1e3 : undefined;
      m.flip = undefined;
      this.previewMate();
      pm.querySelector<HTMLSelectElement>("[data-a=pmode]")?.focus();
    });
    pm.querySelector("[data-a=pfollow]")?.addEventListener("click", () => { m.follow = !m.follow || undefined; this.renderPanel(); });
    pm.querySelector("[data-a=pnofollow]")?.addEventListener("click", () => { m.c = undefined; m.follow = undefined; this.drawPicks(); this.previewMate(); });
  }

  /** The cam mate's fields: which side a flat follower rides on (FR-MMT-005). */
  /** The cam mate fails because its point follower is above or below the cam (not because of other mates). */
  private camOffNow(mate: Mate): boolean {
    if (mate.type !== "cam") return false;
    const ga = this.worldGeo(mate.a), gb = this.worldGeo(mate.b);
    return !!ga && !!gb && camOff(ga, gb);
  }

  private camFields(m: MateDraft, ga?: Geo | null, gb?: Geo | null): string {
    const flat = ga?.k === "plane" || gb?.k === "plane";
    return (flat ? `<label class="pm-field pm-check"><input type="checkbox" data-a="flip"${m.flip ? " checked" : ""} /> ${esc(t("Follower on the other side"))}</label>` : "")
      + `<p class="pm-help muted">${esc(t("The follower stays on the cam's side faces as the cam turns: a vertex or ball on the profile, a roller (cylinder) rolling on it, or a flat face touching it. Turn the cam with a hinge or a motor."))}</p>`;
  }

  /** The profile centre mate's fields: offset along the first face's normal, side and rotation lock (FR-MMT-006). */
  private centreFields(m: MateDraft, ga?: Geo | null, gb?: Geo | null): string {
    const lockable = !!ga && !!gb;
    return this.mateField("mv", "Offset", m.value ?? 0, "mm", "data-mv")
      + `<label class="pm-field pm-check"><input type="checkbox" data-a="flip"${m.flip ? " checked" : ""} /> ${esc(t("Flip offset"))}</label>`
      + (lockable ? `<label class="pm-field pm-check"><input type="checkbox" data-a="lockrot"${m.lockRot ? " checked" : ""} /> ${esc(t("Lock rotation"))}</label>` : "")
      + `<p class="pm-help muted">${esc(t("Puts the centre of the second outline on the centre of the first: circles, rectangles and regular polygons, as faces or circular edges. Lock rotation lines up their edges."))}</p>`;
  }

  /** Where the picked point lies on the picked path now: arc length and the path's length (mm). */
  private pathPlace(): { s: number; len: number } | null {
    const m = this.mating;
    if (!m?.a || !m.b) return null;
    const ga = this.worldGeo(m.a), gb = this.worldGeo(m.b);
    const cv = ga?.k === "curve" ? ga : gb?.k === "curve" ? gb : null, pt = cv === ga ? gb : ga;
    if (!cv || cv.k !== "curve" || !pt) return null;
    const r = pathNearestWorld(cv.path, cv.t ?? IDENTITY, pt.p);
    return { s: r.s, len: cv.path.length };
  }

  /** The Mate panel's next step, as one sentence (its status line and what ✓ says while something is missing). */
  private mateStep(m: MateDraft): string {
    const tabPlane = m.b && this.worldGeo(m.b)?.k === "plane";
    if (!m.a) return m.added ? t("{name} added. Click two faces for the next mate, or ✓ to close the panel.", { name: m.added }) : t("Click a face, an edge or a vertex on the first component.");
    if (!m.b) return m.same ? t("Both faces are on {name}: the new face replaces the first. Click a face on another component.", { name: m.same }) : t("Click a face on another component.");
    if (!m.type) return t("Pick a mate type below.");
    if (m.type === "symmetric" && !m.c) return t("Click the symmetry plane.");
    if (m.type === "hinge" && (!m.c || !m.d)) return t("Click a flat face on each component to touch.");
    if (m.type === "slot" && !m.c) return t("Click the other side face of the slot.");
    if (m.type === "path" && m.follow) return t("Click a straight edge, an axis or a cylinder of the component that runs along the path.");
    if (m.type === "width" && (!m.c || (tabPlane && !m.d))) return t("Click the second width face, then the second tab face.");
    if (m.bad) return t("Correct the value marked in red. Until then the view keeps the last good one.");
    if (m.misfit) return t("{a} does not fit these two picks, so {b} is previewed instead.", { a: t(MATE_LABEL[m.misfit]), b: t(MATE_LABEL[m.type]) });
    return m.edit ? t("Previewed in the view. ✓ keeps the change.") : t("Previewed in the view. ✓ adds the mate; the panel stays open for the next one.");
  }

  /** Empties the Mate panel's selections and the type with them. */
  private clearMatePicks() {
    const m = this.mating;
    if (!m) return;
    for (const k of Object.keys(m) as (keyof MateDraft)[]) if (k !== "edit") delete m[k];
    this.mateOther = null;
    this.drawPicks();
    this.previewMate();
  }

  /** A number field of the Mate panel: a refused text stays in it with the reason underneath. */
  private mateField(k: string, label: string, v: number, unit: string, attrs: string): string {
    const bad = this.mating?.bad?.[k];
    return `<label class="pm-field"><span>${esc(t(label))}</span><span class="pm-in"><input type="text" inputmode="decimal" data-mk="${k}" ${attrs} value="${esc(bad ? bad.text : String(Math.round(v * 1e6) / 1e6))}" spellcheck="false"${bad ? ` aria-invalid="true" aria-describedby="mate-bad-${k}"` : ""} />${unit ? `<span class="muted">${esc(unit)}</span>` : ""}</span></label>`
      + (bad ? `<p class="pm-err" id="mate-bad-${k}" role="alert">${esc(bad.msg)}</p>` : "");
  }

  /** Takes a typed value of the Mate panel or bar (arithmetic and units allowed); a refused one is kept with its reason. */
  private takeMateValue(k: string, text: string): boolean {
    const m = this.mating!;
    const refuse = (msg: string) => { m.bad = { ...m.bad, [k]: { text, msg } }; return false; };
    const angle = (k === "mv" && m.type === "angle") || ((k === "min" || k === "max") && m.type === "limitangle");
    const plain = (k === "ratio" && m.type !== "screw" && m.type !== "rack") || (k === "pval" && m.pathMode === "pct");
    let v: number;
    try { v = evaluate(text, angle ? "angle" : plain ? "number" : "length"); } catch { v = NaN; }
    if (!Number.isFinite(v)) return refuse(angle || plain ? t("Type a number, such as 30 or 45/2.") : t("Type a number, such as 12.5, 30/2 or 1in."));
    const D = 180 / Math.PI, done = () => { if (m.bad) { delete m.bad[k]; if (!Object.keys(m.bad).length) m.bad = undefined; } return true; };
    if (k === "ratio") { if (v <= 0) return refuse(t("Type a number above 0. Reverse turns the motion round.")); m.ratio = v; return done(); }
    if (k === "pval") {
      const max = m.pathMode === "pct" ? 100 : this.pathPlace()?.len ?? Infinity;
      if (v < 0 || v > max + 1e-9) return refuse(m.pathMode === "pct" ? t("Type a percent from 0 to 100.") : t("Type a distance from 0 to the path's length, {n} mm.", { n: String(Math.round(max * 100) / 100) }));
      m.value = v;
      return done();
    }
    if (k === "min" || k === "max") {
      if (v < 0) return refuse(t("Type 0 or more. Flip dimension measures to the other side."));
      if (angle && v > Math.PI + 1e-9) return refuse(t("Type an angle from 0° to 180°."));
      const other = k === "min" ? m.max : m.min;
      if (k === "max" && v < (other ?? 0) - 1e-9) return refuse(t("The maximum must be the minimum ({n}) or more.", { n: String(Math.round((other ?? 0) * (angle ? D : 1) * 1e6) / 1e6) }));
      // A minimum over the maximum takes the maximum along: the next field is where it is typed.
      if (k === "min" && v > (other ?? 0)) m.max = v;
      m[k] = v;
      return done();
    }
    if (angle) {
      const ga = m.a && this.worldGeo(m.a), gb = m.b && this.worldGeo(m.b), mixed = !!ga && !!gb && ga.k !== gb.k;
      if (mixed && Math.abs(v) > Math.PI / 2 + 1e-9) return refuse(t("An axis stands off a flat face by 0° to 90°."));
      if (Math.abs(v) > Math.PI + 1e-9) return refuse(t("Type an angle from −180° to 180°."));
      if (mixed && v < 0) { m.flip = !m.flip || undefined; v = -v; }
      m.value = v;
      return done();
    }
    // A negative distance measures to the other side, as Flip dimension does (exam #64).
    if (v < 0) { m.flip = !m.flip; v = -v; }
    m.value = v;
    return done();
  }

  /** Enter takes the value and adds the mate, Tab goes on to the next control although the panel is drawn again. */
  private bindMateField(pm: HTMLElement, inp: HTMLInputElement) {
    const k = inp.dataset.mk!, shown = inp.value;
    let taken = false;
    const take = () => { taken = true; const ok = this.takeMateValue(k, inp.value); this.previewMate(); return ok; };
    inp.addEventListener("change", () => { if (!taken) take(); });
    inp.addEventListener("keydown", e => {
      if (e.key === "Enter") { e.preventDefault(); if (inp.value === shown && !this.mating?.bad?.[k] ? true : take()) this.okMate(); return; }
      if (e.key !== "Tab" || inp.value === shown) return;
      e.preventDefault();
      take();
      const all = [...pm.querySelectorAll<HTMLElement>("button, input, select")].filter(x => !(x as HTMLButtonElement).disabled && x.offsetParent), i = all.findIndex(x => x.dataset.mk === k);
      const to = this.mating?.bad?.[k] ? all[i] : all[i + (e.shiftKey ? -1 : 1)];
      to?.focus();
      if (to instanceof HTMLInputElement && to.type === "text") to.select();
    });
  }

  /** The Mate property panel: selections, standard mates, alignment and value, with a live preview. */
  private renderMatePanel() {
    const pm = $("#asm-pm"), m = this.mating!;
    pm.hidden = false;
    pm.dataset.id = "mate";
    const ga = m.a && this.worldGeo(m.a), gb = m.b && this.worldGeo(m.b);
    const fits = ga && gb ? mateFits(ga, gb) : new Set<MateType>();
    // More than two picks made before the command: every type two of them on different components take.
    if (m.early && m.early.length > 2) for (const p of m.early) for (const q of m.early) { const x = this.worldGeo(p), y = this.worldGeo(q); if (p !== q && this.refHome(p) !== this.refHome(q) && x && y) for (const k of mateFits(x, y)) fits.add(k); }
    const lim = m.type === "limitdist" || m.type === "limitangle", deg = m.type === "limitangle";
    const limIn = (k: "min" | "max", label: string) => this.mateField(k, label, (m[k] ?? 0) * (deg ? 180 / Math.PI : 1), deg ? "°" : "mm", `data-lim="${k}"`);
    const tabPlane = gb?.k === "plane";
    const extra = m.type === "symmetric"
      ? `<div class="pm-field"><span>${esc(t("Symmetry plane"))}</span><button class="pm-box${m.a && m.b && !m.c ? " focus" : ""}" data-a="sc" translate="no">${esc(this.refText(m.c))}</button></div>`
      : m.type === "width"
        ? `<div class="pm-field"><span>${esc(t("Width face 2"))}</span><button class="pm-box${m.a && m.b && !m.c ? " focus" : ""}" data-a="sc" translate="no">${esc(this.refText(m.c))}</button></div>`
          + (tabPlane ? `<div class="pm-field"><span>${esc(t("Tab face 2"))}</span><button class="pm-box${m.c && !m.d ? " focus" : ""}" data-a="sd" translate="no">${esc(this.refText(m.d))}</button></div>` : "")
          + `<p class="pm-help muted">${esc(t("Selection 1 and the second width face are the slot; selection 2 (and the second tab face) is the tab centred in it."))}</p>`
        : "";
    const ratioIn = (label: string, unit: string) => this.mateField("ratio", label, m.ratio ?? 1, unit, "data-ratio")
      + `<label class="pm-field pm-check"><input type="checkbox" data-a="flip"${m.flip ? " checked" : ""} /> ${esc(t("Reverse"))}</label>`;
    const mech = m.type === "hinge"
      ? `<div class="pm-field"><span>${esc(t("Coincident face 1"))}</span><button class="pm-box${m.a && m.b && !m.c ? " focus" : ""}" data-a="sc" translate="no">${esc(this.refText(m.c))}</button></div>`
        + `<div class="pm-field"><span>${esc(t("Coincident face 2"))}</span><button class="pm-box${m.c && !m.d ? " focus" : ""}" data-a="sd" translate="no">${esc(this.refText(m.d))}</button></div>`
        + `<p class="pm-help muted">${esc(t("The two cylinders share an axis and the two flat faces touch: one turn is left."))}</p>`
      : m.type === "slot"
        ? `<div class="pm-field"><span>${esc(t("Slot face 2"))}</span><button class="pm-box${m.a && m.b && !m.c ? " focus" : ""}" data-a="sc" translate="no">${esc(this.refText(m.c))}</button></div>`
          + `<p class="pm-help muted">${esc(t("Selection 1 and slot face 2 are the sides of the slot; the pin (selection 2) stays centred between them and slides along, up to the slot's rounded ends."))}</p>`
        : m.type === "gear" ? ratioIn("Ratio", "") + `<p class="pm-help muted">${esc(t("Turns of selection 2 per turn of selection 1 (the radius ratio to start with). External gears turn opposite ways; Reverse makes them turn the same way."))}</p>`
          : m.type === "screw" ? ratioIn("Distance per revolution", "mm") + `<p class="pm-help muted">${esc(t("The two cylinders share an axis; turning one moves it along by this distance per turn."))}</p>`
            : m.type === "rack" ? ratioIn("Pitch radius", "mm") + `<p class="pm-help muted">${esc(t("The rack moves along its edge by 2π × the pitch radius per turn of the pinion. Place the two parts with other mates: this one only ties their motion."))}</p>`
              : m.type === "coupler" ? ratioIn("Ratio", "") + `<p class="pm-help muted">${esc(t("Selection 2 moves along its direction by the ratio times the travel of selection 1 along its own."))}</p>`
                : m.type === "ujoint" ? `<label class="pm-field pm-check"><input type="checkbox" data-a="flip"${m.flip ? " checked" : ""} /> ${esc(t("Reverse"))}</label><p class="pm-help muted">${esc(t("The shafts turn together through a cross joint where their axes meet. At an angle the output runs faster and slower twice a turn."))}</p>`
                  : m.type === "path" ? this.pathFields(m)
                    : m.type === "cam" ? this.camFields(m, ga, gb)
                      : m.type === "pcentre" ? this.centreFields(m, ga, gb) : "";
    // Before both references are there any type may be chosen; after that the ones that do not fit say so.
    const typeBtn = (k: MateType) => `<button class="btn small${m.type === k ? " on" : ""}" data-mt="${k}" aria-pressed="${m.type === k}"${!m.a || !m.b || fits.has(k) ? "" : ` disabled title="${esc(t("Does not fit the two picked references"))}"`}><span aria-hidden="true">${MATE_ICON[k]}</span> ${esc(t(MATE_LABEL[k]))}</button>`;
    const val = m.type === "distance" ? this.mateField("mv", "Distance", m.value ?? 0, "mm", "data-mv")
      : m.type === "angle" ? this.mateField("mv", "Angle", ((m.value ?? 0) * 180) / Math.PI, "°", "data-mv") : "";
    const canAlign = !!m.type && !!m.a && !!m.b && this.canFlip({ type: m.type, a: m.a, b: m.b, d: m.d }), inside = m.type === "tangent" && !!ga && !!gb && tangentSides(ga, gb) === "inside";
    const same = m.type === "tangent" ? (inside ? !m.flip : (m.align ?? m.now) === "aligned") : (m.align ?? m.now ?? "anti") === "aligned";
    const sides = inside ? ["Outside", "Inside"] : m.type === "tangent" ? ["In front of the face", "Behind the face"] : ["Aligned", "Anti-aligned"];
    const step = this.mateStep(m);
    // The picked component's own origin planes, axes and point (FR-MATE-001) replace the last pick.
    const last = m.b ?? m.a;
    const origin = last ? `<div class="pm-field asm-morg"><span>${esc(t("Origin"))}</span><span class="pm-mates">${ORIGIN_REFS.map(k => `<button class="btn small${last.face === `@o:${k}` ? " on" : ""}" data-morg="${k}" title="${esc(t(ORIGIN_LABEL[k]))}" aria-label="${esc(t(ORIGIN_LABEL[k]))}" translate="no">${k === "O" ? "⊙" : k}</button>`).join("")}</span></div>` : "";
    keepPlace(pm, () => { pm.innerHTML = `<div class="pm-head pm-top"><h3>${esc(m.edit ? t("Edit mate") : t("Mate"))}</h3><span class="pm-okc"><button class="pm-ok" data-a="ok" title="${esc(t("OK (Enter)"))}" aria-label="${esc(t("OK (Enter)"))}">✓</button><button class="pm-cancel" data-a="cancel" title="${esc(t("Cancel (Esc)"))}" aria-label="${esc(t("Cancel (Esc)"))}">✕</button></span></div>`
      + `<p class="${m.problem ? "pm-err" : "pm-help muted pm-step"}" role="status" data-mstatus>${esc(m.problem ?? step)}</p>`
      + `<fieldset class="pm-group"><legend>${esc(t("Mate selections"))}</legend>`
      + `<div class="pm-field"><span>1</span><button class="pm-box${!m.a ? " focus" : ""}" data-a="sa" translate="no">${esc(this.refText(m.a))}</button></div>`
      + `<div class="pm-field"><span>2</span><button class="pm-box${m.a && !m.b ? " focus" : ""}" data-a="sb" translate="no">${esc(this.refText(m.b))}</button></div>`
      + origin
      + `<p class="pm-help muted">${esc(t("Alt+click picks a face hidden behind."))}</p>`
      + `<button class="btn small" data-a="clear"${m.a || m.b ? "" : " disabled"}>${esc(t("Clear selections"))}</button></fieldset>`
      + `<fieldset class="pm-group"><legend>${esc(t("Standard mates"))}</legend><div class="pm-mates">${MATE_TYPES.map(typeBtn).join("")}</div>${val}`
      + (m.type === "distance" || m.type === "angle" ? `<label class="pm-field pm-check"><input type="checkbox" data-a="flip"${m.flip ? " checked" : ""} /> ${esc(t("Flip dimension"))}</label>` : "")
      + (m.type === "concentric" && (!ga || ga.k === "axis") ? `<label class="pm-field pm-check"><input type="checkbox" data-a="lockrot"${m.lockRot ? " checked" : ""} /> ${esc(t("Lock rotation"))}</label>` : "")
      + `</fieldset>`
      + (canAlign ? `<fieldset class="pm-group"><legend>${esc(t(m.type === "tangent" ? "Side" : "Mate alignment"))}</legend><div class="pm-mates"><button class="btn small${same ? " on" : ""}" data-al="aligned" aria-pressed="${same}">${esc(t(sides[0]))}</button><button class="btn small${same ? "" : " on"}" data-al="anti" aria-pressed="${!same}">${esc(t(sides[1]))}</button></div></fieldset>` : "")
      + `<fieldset class="pm-group"><legend>${esc(t("Advanced mates"))}</legend><div class="pm-mates">${ADV_TYPES.map(typeBtn).join("")}</div>${extra}`
      + (lim ? limIn("min", "Minimum") + limIn("max", "Maximum") + `<label class="pm-field pm-check"><input type="checkbox" data-a="flip"${m.flip ? " checked" : ""} /> ${esc(t("Flip dimension"))}</label>` : "")
      + `</fieldset>`
      + `<fieldset class="pm-group"><legend>${esc(t("Mechanical mates"))}</legend><div class="pm-mates">${MECH_TYPES.map(typeBtn).join("")}</div>${mech}</fieldset>`; });
    this.renderMateBar(fits);
    pm.querySelector("[data-a=ok]")!.addEventListener("click", () => this.okMate());
    pm.querySelector("[data-a=cancel]")!.addEventListener("click", () => this.cancelMate());
    pm.querySelector("[data-a=clear]")?.addEventListener("click", () => this.clearMatePicks());
    this.mateBoxClears(pm, m);
    pm.querySelectorAll<HTMLInputElement>("input[data-mk]").forEach(inp => this.bindMateField(pm, inp));
    pm.querySelectorAll<HTMLButtonElement>("[data-mt]").forEach(b => b.addEventListener("click", () => this.setMateType(b.dataset.mt as MateType)));
    pm.querySelectorAll<HTMLButtonElement>("[data-morg]").forEach(b => b.addEventListener("click", () => this.pickOrigin(b.dataset.morg as OriginRef)));
    pm.querySelectorAll<HTMLButtonElement>("[data-al]").forEach(b => b.addEventListener("click", () => { const to = b.dataset.al as "aligned" | "anti"; if (inside) m.flip = to === "anti" || undefined; else m.align = to; m.alignSet = true; this.previewMate(); }));
    pm.querySelector<HTMLInputElement>("[data-a=flip]")?.addEventListener("change", e => { m.flip = (e.target as HTMLInputElement).checked; this.previewMate(); });
    this.bindPathFields(pm, m);
    pm.querySelector<HTMLInputElement>("[data-a=lockrot]")?.addEventListener("change", e => { m.lockRot = (e.target as HTMLInputElement).checked || undefined; this.previewMate(); });
  }

  // ---------- motion studies (FR-FT-122): the API src/motion uses ----------

  /** The motion manager: opened from the bar, told when the document is rebuilt, replaced or closed. */
  /** The motion study refused a drag once already (its toast is shown once per session). */
  private heldTold = false;
  motion: {
    open(): void; rebuilt(): void; close(): void;
    /** True while the study is open and its mates move `id`, so a view drag must not move it. */
    holdsDrag?(id: string): boolean;
    /** Autokey: the component transforms shown now when a drag of `id` should become a placement key, else null. */
    dragFrom?(id: string): Record<string, Tf> | null;
    /** Autokey: takes the dragged component's new transform as a placement key; true when it did. */
    dragged?(id: string, tf: Tf): boolean;
    /** Autokey: true when a new value typed for distance or angle mate `id` should become a key at the playhead. */
    canKeyMate?(id: string): boolean;
    /** Autokey: puts `v` (mm or radians) as a key on mate `id`'s track at the playhead. */
    mateKey?(id: string, v: number): void;
  } | null = null;

  /** The shown component under a screen point (client coordinates), its top-level component and the world point hit (motion trace paths). */
  shownAt(x: number, y: number): { id: string; top: string; point: V3 } | null {
    const hit = this.host.partAt(x, y), id = hit ? this.shownIds[hit.idx] : undefined;
    return hit && id ? { id, top: topOf(id), point: hit.point } : null;
  }

  /** A mate reference's face geometry in its component's own coordinates. */
  localGeo(ref: MateRef): Geo | null { if (ref.comp === ASM_HOME) return this.worldGeo(ref); const c = this.anyComp(ref.comp); return (c && withPlanes(this.doc!, this.partGeo, new Map())(c.part, ref.face)) ?? null; }

  /** Every solved component's transform at rest (flexible sub-assembly children included), as the solver sees them. */
  restTfs(): Record<string, Tf> {
    const out: Record<string, Tf> = {};
    if (this.doc) for (const c of solveView(this.doc).components) out[c.id] = c.tf.slice();
    return out;
  }

  /** Solves the mates with these values and extra mates, starting from `start` (the previous frame). Nothing is stored. */
  motionSolve(values: Record<string, number>, extra: Mate[], start?: Record<string, Tf>): { ok: boolean; tfs: Record<string, Tf>; bad: string[] } {
    const doc = this.doc;
    if (!doc) return { ok: false, tfs: {}, bad: [] };
    if (!needsSolve(doc) && !extra.length) return { ok: true, tfs: start ?? this.restTfs(), bad: [] };
    const d: AsmDoc = { ...doc, mates: (doc.mates ?? []).map(m => (m.id in values ? { ...m, value: values[m.id] } : m)) };
    const r = this.solveDoc(d, extra, start, false);
    return { ok: r.ok, tfs: r.ok ? r.tfs : { ...(start ?? this.restTfs()) }, bad: [...r.bad, ...r.missing] };
  }

  /**
   * What a dynamic motion study needs from the assembly (FRS-mechanisms DY1): the solver's view of the document, the
   * mates' geometry, rest places and the mass properties of every component that can move, in its own coordinates.
   * `masses` = typed kg by component; `noMass` lists the moving components with neither a material nor a typed mass.
   */
  motionDyn(masses: Record<string, number> = {}, withMeshes = false): { doc: AsmDoc; geo: Record<string, Record<string, Geo>>; faces: Record<string, Geo[]>; rest: Record<string, Tf>; size: number; bodies: Record<string, { mass: number; com: V3; inertia: [number, number, number, number, number, number] }>; noMass: string[]; meshes?: Record<string, { pos: Float32Array; index: Uint32Array }> } | null {
    if (!this.doc) return null;
    const doc = solveView(this.doc), ids = new Set(doc.components.map(c => c.id));
    const geo: Record<string, Record<string, Geo>> = {}, faces: Record<string, Geo[]> = {};
    for (const [part, m] of this.geo) {
      geo[part] = Object.fromEntries(m);
      faces[part] = [...m].filter(([k]) => refKind(k) === "face").map(([, g]) => g);
    }
    // References the solver names itself: planes, parts inside a rigid sub-assembly, a pattern's copies.
    const named = withPlanes(this.doc, this.partGeo, placePlanes(this.doc, this.partGeo), new Map(this.placedCopies(this.doc).map(c => [c.id, c])));
    for (const m of doc.mates ?? []) for (const r of [m.a, m.b, m.c, m.d]) {
      const part = r && doc.components.find(c => c.id === r.comp)?.part;
      if (!r || !part || !r.face || geo[part]?.[r.face]) continue;
      const g = named(part, r.face);
      if (g) (geo[part] ??= {})[r.face] = g;
    }
    // Shown parts grouped by the solver component they move with (a rigid sub-assembly's parts with it).
    const groups = new Map<string, { bodies: MassBody[]; known: boolean }>();
    const v = this.host.viewer;
    // Contact sets (DY2) need every shown component's mesh, fixed ones too, in its solver component's coordinates.
    const parts = new Map<string, { pos: Float32Array; index: Uint32Array }[]>();
    v.parts.forEach((p, i) => {
      let id = this.shownIds[i];
      while (id && !ids.has(id)) id = id.includes("/") ? id.slice(0, id.lastIndexOf("/")) : "";
      if (!id) return;
      const c = doc.components.find(x => x.id === id);
      if (!c || c.suppressed) return;
      if (withMeshes && p.data.positions?.length) {
        const inv = invert(this.builtTf[id] ?? this.shownTf[id] ?? c.tf), src = p.data.positions, pos = new Float32Array(src.length);
        for (let k = 0; k < src.length; k += 3) { const q = applyPoint(inv, [src[k], src[k + 1], src[k + 2]]); pos[k] = q[0]; pos[k + 1] = q[1]; pos[k + 2] = q[2]; }
        const list = parts.get(id) ?? [];
        list.push({ pos, index: p.data.index });
        parts.set(id, list);
      }
      if (c.fixed) return;
      const g = groups.get(id) ?? { bodies: [], known: true };
      groups.set(id, g);
      const d = p.data, rho = this.partDensity(i);
      const own = rho != null ? this.partMasses(i, rho) : null;
      if (own) for (const b of own) g.bodies.push(b);
      else { if (rho == null) g.known = false; g.bodies.push({ volume: d.volume, area: d.area, com: d.com, cov: d.inertia, density: rho ?? 1 }); }
    });
    const bodies: Record<string, { mass: number; com: V3; inertia: [number, number, number, number, number, number] }> = {};
    const noMass: string[] = [];
    for (const [id, g] of groups) {
      const r = combine(g.bodies), typed = masses[id];
      if (!(typed > 0) && (!g.known || !(r.mass > 0))) { noMass.push(id); continue; }
      const k = typed > 0 && r.mass > 0 ? (typed * 1000) / r.mass : 1, kg = typed > 0 ? typed : r.mass / 1000;
      // The meshes are where the last build put them: back to the component's own coordinates.
      const T = this.builtTf[id] ?? this.shownTf[id] ?? doc.components.find(x => x.id === id)!.tf, inv = invert(T);
      const Rt = [[inv[0], inv[1], inv[2]], [inv[4], inv[5], inv[6]], [inv[8], inv[9], inv[10]]];
      const C = rotateSym(r.cov, Rt).map(x => (x * k) / 1000);
      bodies[id] = { mass: kg, com: applyPoint(inv, r.com), inertia: [C[1] + C[2], C[0] + C[2], C[0] + C[1], -C[3], -C[4], -C[5]] };
    }
    let meshes: Record<string, { pos: Float32Array; index: Uint32Array }> | undefined;
    if (withMeshes) {
      meshes = {};
      for (const [id, list] of parts) {
        if (list.length === 1) { meshes[id] = { pos: list[0].pos, index: Uint32Array.from(list[0].index) }; continue; }
        const nv = list.reduce((a, m) => a + m.pos.length, 0), ni = list.reduce((a, m) => a + m.index.length, 0);
        const pos = new Float32Array(nv), index = new Uint32Array(ni);
        let o = 0, oi = 0;
        for (const m of list) { pos.set(m.pos, o); for (let k = 0; k < m.index.length; k++) index[oi + k] = m.index[k] + o / 3; o += m.pos.length; oi += m.index.length; }
        meshes[id] = { pos, index };
      }
    }
    return { doc, geo, faces, rest: this.restTfs(), size: this.size(), bodies, noMass, ...(meshes ? { meshes } : {}) };
  }

  /** Shows the components at solved transforms, with exploded views applied at their progress (0..1). */
  motionShow(tfs: Record<string, Tf>, explode: { id: string; k: number; seq?: boolean }[] = []) {
    const doc = this.doc;
    if (!doc) return;
    // Pattern instances follow their moved seeds.
    let inst: Map<string, Tf> | null = null;
    if (doc.patterns?.length) {
      const moved: AsmDoc = { ...doc, components: doc.components.map(c => (tfs[c.id] ? { ...c, tf: tfs[c.id] } : c)) };
      const ex = expandPatterns(moved, this.refsIn(moved));
      inst = new Map(ex.doc.components.map(c => [c.id, c.tf]));
    }
    const off = new Map<string, V3>();
    for (const e of explode) {
      const v = doc.explodes?.find(x => x.id === e.id);
      if (!v || e.k <= 0) continue;
      for (const [id, o] of explodeAt(v, e.k, e.seq)) { const p = off.get(id) ?? [0, 0, 0]; off.set(id, [p[0] + o[0], p[1] + o[1], p[2] + o[2]]); }
    }
    const all: Record<string, Tf> = {};
    for (const id of this.shownIds) {
      const top = topOf(id);
      let base = tfs[id] ?? inst?.get(id) ?? null;
      if (!base && top !== id && tfs[top] && this.builtTf[top] && this.shownTf[id]) base = compose(tfs[top], compose(invert(this.builtTf[top]), this.shownTf[id]));
      base ??= this.shownTf[id];
      if (!base) continue;
      const o = off.get(id) ?? off.get(top);
      all[id] = o ? compose(translation(o), base) : base;
    }
    this.previewTfs(all);
  }

  /** Top-level components whose shown meshes enter one another where they are shown now (motion interference check). */
  motionClashes(memo?: Map<string, boolean>): [string, string][] {
    const out = new Map<string, [string, string]>();
    for (const k of this.clashes(undefined, true, memo)) {
      const [i, j] = k.split(":").map(Number), a = topOf(this.shownIds[i]), b = topOf(this.shownIds[j]);
      if (a && b && a !== b) out.set(a < b ? `${a}|${b}` : `${b}|${a}`, a < b ? [a, b] : [b, a]);
    }
    return [...out.values()];
  }

  /**
   * Smallest distance (mm) between the meshes of two top-level components where they are shown now (motion
   * proximity result): 0 when they touch or overlap, NaN when either has no mesh.
   */
  motionGap(a: string, b: string): number {
    return this.motionGapPts(a, b)?.d ?? NaN;
  }

  /** The same with the two nearest points (world mm), or null when either component has no mesh. */
  motionGapPts(a: string, b: string): { d: number; p: [[number, number, number], [number, number, number]] } | null {
    const parts = this.host.viewer.parts, m = new THREE.Matrix4();
    const of = (c: string) => parts.map((_, i) => i).filter(i => topOf(this.shownIds[i]) === c);
    const ia = of(a), ib = of(b);
    let best = Infinity, out: { d: number; p: [[number, number, number], [number, number, number]] } | null = null;
    const t1 = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 }, t2 = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
    for (const i of ia) for (const j of ib) {
      const bvh = parts[i].mesh.geometry.boundsTree;
      if (!bvh) continue;
      parts[i].mesh.updateWorldMatrix(true, false);
      parts[j].mesh.updateWorldMatrix(true, false);
      m.copy(parts[i].mesh.matrixWorld).invert().multiply(parts[j].mesh.matrixWorld);
      // target1 comes back in part i's mesh coordinates, target2 in part j's.
      // Under 1e-4 mm counts as touching: the search stops there instead of combing a whole sliding contact.
      const hit = bvh.closestPointToGeometry(parts[j].mesh.geometry, m, t1, t2, 1e-4, best);
      if (hit && hit.distance < best) {
        best = hit.distance;
        const p1 = t1.point.clone().applyMatrix4(parts[i].mesh.matrixWorld), p2 = t2.point.clone().applyMatrix4(parts[j].mesh.matrixWorld);
        out = { d: best, p: [[p1.x, p1.y, p1.z], [p2.x, p2.y, p2.z]] };
      }
    }
    return out;
  }

  /**
   * What the board-in-enclosure check (src/ai/enclosure.ts) needs: the shown top-level components with their
   * meshes placed as drawn, and a token that changes when anything moves or is built again. Null with no
   * assembly; `why` says why a check cannot run now (building, exploded).
   */
  enclosureFacts(): { comps: { id: string; name: string; meshes: { geo: THREE.BufferGeometry; m: THREE.Matrix4; data: PartData }[] }[]; token: string; why: string } | null {
    if (!this.doc) return null;
    const parts = this.host.viewer.parts, by = new Map<string, { id: string; name: string; meshes: { geo: THREE.BufferGeometry; m: THREE.Matrix4; data: PartData }[] }>();
    let key = `${this.builtN}`;
    parts.forEach((p, i) => {
      const id = this.shownIds[i];
      if (!id || !p.group.visible || !p.mesh.visible) return;
      const top = topOf(id), c = this.comp(top);
      if (!c || c.suppressed) return;
      p.mesh.updateWorldMatrix(true, false);
      const m = p.mesh.matrixWorld.clone();
      key += "|" + i + ":" + m.elements.map(v => v.toFixed(4)).join(",");
      let e = by.get(top);
      if (!e) by.set(top, e = { id: top, name: c.name, meshes: [] });
      e.meshes.push({ geo: p.mesh.geometry, m, data: p.data });
    });
    const why = this.building ? "The assembly is being built" : this.exploded ? "Collapse the exploded view first" : "";
    return { comps: [...by.values()], token: key, why };
  }

  /** Selects these top-level components (the board-in-enclosure check's Locate). */
  pickComponents(ids: string[]) { this.setPicked(ids); }

  /**
   * What Check my assembly (src/ai/asmCheck.ts) needs: the top-level components, the mates with their references
   * and the last solve, plus the same token and reason as `enclosureFacts`. Null with no assembly.
   */
  assemblyCheckFacts(): { comps: { id: string; name: string; part: string; fixed: boolean; suppressed: boolean; tf: number[] }[]; mates: { id: string; name: string; type: string; refs: string[]; comps: [string, string]; suppressed: boolean }[]; solved: { ok: boolean; bad: string[]; missing: string[]; dof: Record<string, number>; free: number } | null; token: string; why: string } | null {
    const d = this.doc;
    if (!d) return null;
    const ref = (r?: { comp: string; face: string }) => (r ? `${r.comp}|${r.face}` : "");
    const comps = d.components.map(c => ({ id: c.id, name: c.name, part: c.part, fixed: !!c.fixed, suppressed: !!c.suppressed, tf: [...c.tf] }));
    const mates = (d.mates ?? []).map(m => ({
      id: m.id, name: m.name, type: m.type, suppressed: !!m.suppressed,
      refs: [ref(m.a), ref(m.b), ...(m.c ? [ref(m.c)] : []), ...(m.d ? [ref(m.d)] : [])],
      comps: [topOf(m.a.comp), topOf(m.b.comp)] as [string, string],
    }));
    const s = this.solved;
    const solved = s ? { ok: s.ok, bad: [...s.bad], missing: [...s.missing], dof: { ...s.dof }, free: s.free } : null;
    const token = `${this.builtN}|${JSON.stringify(d.components.map(c => [c.id, c.tf, c.fixed, c.suppressed, c.part]))}|${JSON.stringify(d.mates ?? [])}`;
    const why = this.building ? "The assembly is being built" : this.exploded ? "Collapse the exploded view first" : "";
    return { comps, mates, solved, token, why };
  }

  /** The top-level component a shown id belongs to: a pattern copy counts as itself, a sub-assembly child as its parent. */
  private checkTop(id: string) { return topOf(id); }

  /** Every overlapping pair of the shown assembly, from the kernel (Check my assembly's Check for clashes). Names by id. */
  async clashCheck(): Promise<{ pairs: { a: string; b: string; volume: number; position: number[] }[]; names: Record<string, string> } | null> {
    if (!this.doc) return null;
    const doc = this.expand(this.doc).doc;
    const names: Record<string, string> = {};
    for (const c of doc.components) names[c.id] = c.name;
    const pairs = await this.kernel.interference(doc, false);
    return { pairs: pairs.map(p => ({ ...p, a: this.checkTop(p.a), b: this.checkTop(p.b) })), names };
  }

  /** Picks these components and fits the view to them (pattern copies by their own meshes). */
  focusComponents(ids: string[]) {
    const want = new Set(ids), v = this.host.viewer, box = new THREE.Box3();
    v.parts.forEach((p, i) => {
      const id = this.shownIds[i];
      if (!id || !p.group.visible || !(want.has(id) || want.has(topOf(id)))) return;
      box.expandByObject(p.mesh);
    });
    this.setPicked(ids.filter(id => this.comp(id)));
    if (!box.isEmpty()) v.fit(true, box);
  }

  /** Fixes, unfixes, suppresses or deletes from Check my assembly; each one undo step. */
  checkFix(kind: "fix" | "suppress" | "delmate" | "delcomp" | "editmate" | "mate", id: string) {
    if (kind === "fix") this.setFixed(id, true);
    else if (kind === "suppress") this.setMate(id, { suppressed: true });
    else if (kind === "delmate") void this.deleteMate(id);
    else if (kind === "delcomp") void this.deleteComponent(id, false);
    else if (kind === "editmate") { const m = this.doc?.mates?.find(x => x.id === id); if (m) this.startMate(m); }
    else if (kind === "mate") { this.setPicked([id]); this.selected = id; this.startMate(); }
  }

  /** Parts whose look a motion study changed: viewer part index → what it had. */
  private motionLooks = new Map<number, { visible: boolean; opacity: number; color: number; vc: boolean }>();

  /**
   * Shows components at these opacities and colours (`tint`, #rrggbb) by component id (a top-level id covers
   * its sub-assembly's and pattern-free children); 0 hides. Components left out get their own look back.
   */
  motionLook(op: Record<string, number>, tint: Record<string, string> = {}) {
    const v = this.host.viewer;
    this.shownIds.forEach((id, i) => {
      const p = v.parts[i];
      if (!p) return;
      const k = op[id] ?? op[topOf(id)], c = tint[id] ?? tint[topOf(id)];
      const was = this.motionLooks.get(i), m = p.material;
      if (k == null && c == null) {
        if (!was) return;
        p.visible = was.visible; p.opacity = was.opacity; this.motionLooks.delete(i);
        m.color.setHex(was.color); m.vertexColors = was.vc;
        v.applyPartAppearance(p);
        return;
      }
      if (!was) this.motionLooks.set(i, { visible: p.visible, opacity: p.opacity, color: m.color.getHex(), vc: m.vertexColors });
      const base = this.motionLooks.get(i)!;
      if (c != null) { m.color.set(c); m.vertexColors = false; } else { m.color.setHex(base.color); m.vertexColors = base.vc; }
      p.visible = base.visible && (k ?? 1) > 0.005;
      p.opacity = k == null ? base.opacity : Math.min(base.opacity, k) >= 0.999 ? 1 : k;
      v.applyPartAppearance(p);
      if (p.opacity < 1) { p.edgeMaterial.transparent = true; p.edgeMaterial.opacity = Math.min(p.edgeMaterial.opacity, p.opacity); }
    });
    v.invalidate();
  }

  /** Puts the components back where the document has them (and the shown exploded view). */
  motionRestore() {
    this.motionLook({});
    cancelAnimationFrame(this.explodeAnim);
    this.previewTfs(this.shownTf);
    if (this.exploded) this.applyExplode();
  }

  /** Changes the motion studies as one undo step, without placing the components again. */
  /** The last motion change that later ones of the same property may join (see `changeMotions`). */
  private motionMerge: { key: string; len: number; top: Snap | undefined; at: number } | null = null;

  changeMotions(fn: (d: AsmDoc) => void, merge?: string) {
    if (!this.doc) return;
    const before = snap(this.doc);
    const next = restore<AsmDoc>(before);
    fn(next);
    if (sameSnap(snap(next), before)) return;
    // The same property changed again within a moment (a spin box turned by the wheel) stays in the step before it.
    const now = performance.now(), m = this.motionMerge;
    const same = !!merge && !!m && m.key === merge && m.len === this.undoStack.length && m.top === this.undoStack[this.undoStack.length - 1] && now - m.at < 1500 && !this.redoStack.length;
    if (!same) {
      this.undoStack.push(before);
      if (this.undoStack.length > 100) this.undoStack.shift();
    }
    this.motionMerge = merge ? { key: merge, len: this.undoStack.length, top: this.undoStack[this.undoStack.length - 1], at: now } : null;
    this.redoStack = [];
    this.doc = next;
    this.host.setDoc(this.label());
    this.renderBar();
  }
}

/** The mates need solving: the assembly has some, or a flexible sub-assembly brings its own (FR-ASM-006). */
function needsSolve(d: AsmDoc) {
  return !!d.mates?.length || d.components.some(c => c.flexible && !!d.parts[c.part]?.asm?.mates?.length);
}

/** Assembly command icons (FR-UI-015; icons/set.ts has the pictures). */
/** Drag data type of a Toolbox library card (its standard). */
export const TOOLBOX_MIME = "application/x-mcad-toolbox";

const ASM_ICONS: Record<string, string> = iconSet({
  plane: "plane", insert: "insert", newpart: "newpart", fastener: "fastener", route: "pipe", mate: "mate", move: "move", fix: "lock",
  pattern: "pattern", amirror: "mirror", afeat: "afeat", explode: "explode", motion: "motion",
  interfere: "interfere", bom: "bom", undo: "undo", redo: "redo", save: "save", step: "export", mcmaster: "buy",
});

/** True when two mates differ only in `value` (and it did change). */
function onlyValue(a: Mate, b: Mate) {
  if ((a.value ?? 0) === (b.value ?? 0)) return false;
  const norm = (m: Mate) => { const o: Record<string, unknown> = { ...m }; delete o.value; for (const k of Object.keys(o)) if (o[k] === undefined || o[k] === false) delete o[k]; return JSON.stringify(Object.keys(o).sort().map(k => [k, o[k]])); };
  return norm(a) === norm(b);
}

