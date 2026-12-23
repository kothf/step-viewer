// Drawing workspace (FRS section 11): a full-window sheet editor over the 3D view.
// Views are placed like in CAD apps: a model view follows the cursor with its
// lines as a live preview, then projected views come off it as the cursor moves
// around (Esc or ✓ ends); views drag on the sheet and projected ones stay lined up
// with their parent. Lines come from the drawing worker (exact HLR).
import { seamed, settleDrawing } from "../model/joined";
import { MI, menuIcon } from "../menuIcons";
import { syncReadOnlyBar, readOnlySaveToast } from "../pdm/roBar";
import { keepPlace } from "../keepFocus";
import { canPaint, paintFormat } from "./formatPaint";
import { alignDim, rapidRow, rapidSlots, spaceDims } from "./dimAlign";
import type { VaultTie } from "../pdm/panel";
import fontUrl from "dejavu-fonts-ttf/ttf/DejaVuSans.ttf?url";
import { viewAxes, type MEdge, type Projection, type ViewDir } from "../kernel/drawing";
import { AUTO_LAYERS, TEXT_H, endOnRadius, canHold, isGtolHost, arrowOutside, withCut, ringTopo, coneMid, coneOutline, wholeCircle, edgeOnSeg, outlineSeg, clineSegs, cloudPrims, dimGeo, factsCtx, holeEdges, ringDist, holeRows, dimPrims, dimText, edgeFoot, edgeRef, holeText, placeItems, projector, refEdge, refPoint, sheetNotes, stackItem, edgeItem, weldItem, cutDesc, useProps, useStyle, viewAnnots, type AnnotCtx } from "./annot";
import type { PartDoc } from "../model/types";
import type { AsmDoc } from "../asm/types";
import { BALLOON_R, BOM_COLS, BOM_MAT_COL, autoBalloons, bomMats, compOfKey, sheetBom, subsOf, type BalloonItems, type Bom } from "./bom";
import { t, onLangChange, lang } from "../i18n";
import { toast, confirmModal } from "../ui";
import { DROPPED, OUT_OF_MEMORY, DrawingKernel, type ModelFacts } from "./client";
import { NO_FAST_LINES } from "../kernel/drawing";
import type { ModelSnap } from "./drawing.worker";
import { BREAK_GAP, composeSheet, fromSheet, HATCH_PATTERNS, hatchOf, inPoly, nextLetter, polyBox, placement, toSheet, viewBody, viewPrims, viewRect, type Placement } from "./compose";
import { DrawingStore, newSheet, uid } from "./doc";
import { followRefs, type FollowResult } from "./refFollow";
import { DRAWING_EXT, packDrawing, savedViewsText, unpackDrawing, type SavedViews, type SheetPicture } from "./file";
import { journalDrop } from "../model/journal";
import { overwriteAsk, saveFailText, writeHandle } from "../saveFile";
import { drawnSymbols, printHtml, sheetDxf, sheetDxf2000, sheetPng, sheetSvg, sheetsPdf, svgBody, FONT } from "./output";
import type { Prim } from "./prims";
import { editTitleBlock } from "./tbEditor";
import { editGtol, editHole, editWeld, gtolPicture, surfIcon, weldIcon } from "./annotDlg";
import { loadFormats, saveFormat } from "./formats";
import { drawingDefaults, setPrefs } from "../prefs";
import { FIELD_LABEL, isoFormat, editableOf, SIZES, fieldAt, formatPrims, frameOf, sheetSize, tbSize, titleBlockAt, type Fields } from "./sheet";
import type { Annot, ArcCond, BalloonAnnot, CLineAnnot, GtolAnnot, HoleAnnot, NoteAnnot, DatumTargetAnnot, DimAnnot, SketchAnnot, SkPen, WeldSide, WeldAnnot, DisplayStyle, DraftStyle, DrawingDoc, DrawingProps, DrawingView, GeoRef, GRow, HatchPattern, Orient, Sheet, SheetSize, SurfLay, TableAnnot, TangentEdges, Tol } from "./types";
import { SURF_LAYS, cellLabel } from "./gdt";
import { WELD_SYM_NAMES, beadWeld } from "./weld";
import { SK_PENS, SK_PEN_NAMES, orthoSnap, skPoints, skPrims } from "./sheetSketch";
import { fitLimits, splitFit } from "./iso286";
import { drawingSource, fieldFromModel, modelProps, propViewOf, type PropMap } from "./modelProps";
import { FLAT_CONFIG, ORIENTS, ORIENT_NAMES, SCALES, viewConfig, viewOnly, topoOnly, altReq, alignAxis, alignedLegs, cutLegs, dirKey, findView, fitScale, std3Layout, lookDir, parseScale, projectedDir, scaleText, sideOf, switchProjection, viewDir, viewReq, viewScale } from "./views";
import { PALETTE, PALETTE_MIME, thumbPath } from "./palette";
import "./drawing.css";
import type { DrawOp, DrawingInfo, ViewKind, ViewSide } from "../script/drawingApi";
import { makeGrip } from "../resize";
import { bindCommandTips } from "../tooltip";
import { isSheetBase } from "../sheetmetal/types";
import { clashes, overallSize, sectionPlans, titleFill, today, type AxisView, type Clash } from "./assist";
import { askAssist, type AssistItem, type AssistKey } from "./assistDlg";
import { textWidth } from "./textWidth";

export interface DrawingModel {
  name: string;
  part?: PartDoc;
  file?: { name: string; bytes: Uint8Array };
  /** An assembly (FR-DRW-030): its document, and with patterns and sub-assemblies expanded. */
  asm?: { doc: AsmDoc; flat: AsmDoc };
  /** Title block facts from the model. */
  info: { title?: string; number?: string; revision?: string; author?: string; material?: string; density?: number };
}

export interface DrawingHost {
  appVersion: string;
  /** A drawing was saved (File ▸ recent documents). */
  saved?(name: string, bytes: Uint8Array): void;
  /**
   * A drawing not in a vault yet whose part or assembly is a file of the open vault goes in beside it on Save
   * (checked out); returns the tie, or null when the model is not in a vault.
   */
  intoVault?(name: string, bytes: Uint8Array, source: DrawingDoc["source"]): Promise<VaultTie | null>;
  /** The File menu under the drawing's File button. */
  fileMenu?(btn: HTMLElement): void;
  /** Opens Help at the page for what the drawing window is doing (F1). */
  help?(): void;
  occtBase: string;
  /** The model open now (a part, or the STEP of the open file), or null. */
  currentModel(): Promise<DrawingModel | null>;
  /**
   * The Model button of a drawing whose model is not the 3D document shown under it: opens the drawing's own copy
   * (a parked tab of that part or assembly, else a new tab) and answers true; false when the model is already there.
   */
  openModel?(m: { part?: PartDoc; asm?: AsmDoc; file?: { name: string; bytes: Uint8Array }; name: string }): Promise<boolean>;
  /** The part document with this id open in the modeller now, if any. */
  livePart(id: string): PartDoc | null;
  /** The assembly with this id open now, if any (with patterns and sub-assemblies expanded). */
  liveAsm?(id: string): { doc: AsmDoc; flat: AsmDoc } | null;
  /** The shape of this flattened assembly from the open assembly's kernel, when it is the one built there; else null. */
  asmSnap?(flat: AsmDoc): Promise<ModelSnap | null>;
  /** Runs after every change of the part open in the modeller. */
  onPartChange(fn: () => void): void;
  /** Direction of the 3D camera (for "Current 3D view"). */
  currentView(): ViewDir | null;
  download(blob: Blob, name: string): void;
  /** Called when the workspace opens or closes (the 3D view's keys and header step aside). */
  onToggle?(open: boolean): void;
  /** Document tabs: a drawing is about to open (the one shown now is parked first), and one opened. */
  beforeOpen?(): void;
  opened?(label: string): void;
}

/** Title block fields a note can link to with $PRP:"key" (FR-DRW-023). */
const NOTE_PROP_KEYS: [string, string][] = [["title", "Title"], ["number", "Part number"], ["revision", "Revision"], ["material", "Material"], ["mass", "Mass"], ["company", "Company"], ["author", "Author"], ["checked", "Checked"], ["approved", "Approved"], ["date", "Date"], ["scale", "Scale"], ["sheet", "Sheet"], ["size", "Size"]];

type Mode =
  | { kind: "none" }
  /** A model view follows the cursor. */
  | { kind: "model"; orient: Orient; dir: ViewDir; at: [number, number] | null; /** Flat pattern view (FR-FT-120): FLAT_CONFIG. */ cfg?: string }
  /** Projected views come off `parent`. */
  | { kind: "projected"; parent: string | null; at: [number, number] | null }
  /** Section view (FR-DRW-012): pick the cutting line on a view (horizontal, vertical or through two points), then place the view. */
  | { kind: "section"; how: "h" | "v" | "2p" | "off" | "half" | "aligned"; parent: string | null; p1: Pt | null; line: Line4 | null; at: Pt | null; pts?: Pt[]; path?: number[] }
  /** Detail view (FR-DRW-013): click the centre, then the radius, then place. */
  | { kind: "detail"; parent: string | null; c: Pt | null; r: number | null; at: Pt | null; prof?: boolean; pts?: Pt[]; outline?: number[] }
  /** Auxiliary view (FR-DRW-014): click a straight edge, then place the view square to it. */
  | { kind: "aux"; parent: string | null; line: Line4 | null; at: Pt | null }
  /** Crop view (FR-DRW-015): two corners of the rectangle on the selected view (model view axes). */
  | { kind: "crop"; view: string; p1: Pt | null; at: Pt | null }
  /** Break view (FR-DRW-015): the two ends of the band to leave out, along u (vertical lines) or v. */
  | { kind: "break"; view: string; axis: "u" | "v"; a: number | null; at: Pt | null }
  /** Broken-out section (FR-DRW-015): the outline's corners on the selected view (model view axes); Enter or a click on the first corner closes it. */
  | { kind: "brokenout"; view: string; pts: Pt[]; at: Pt | null }
  /** Alternate position (FR-DRW-015): click a component on the view, then where that point goes. */
  | { kind: "altpos"; view: string; comp: string | null; from: Pt | null; at: Pt | null }
  | AnnotMode;
type Pt = [number, number];
/** A pick for a dimension: a point (edge end or circle centre), a line or a circle, in a view. */
/** `seg`: the line a pick stands for in view axes, when it is not the edge's own (a circle seen edge-on, a cylinder's outline);
 *  `side`: a cylinder outline pick (+1/−1, which of the two outline lines; `GeoRef.s`). */
interface Pick { kind: "pt" | "line" | "circle"; ref: GeoRef; e: MEdge; seg?: [Pt, Pt]; side?: 1 | -1 }
type AnnotMode =
  /** Smart dimension (FR-DRW-021): pick one or two entities, then place. */
  | { kind: "dim"; view: string | null; picks: Pick[]; at: Pt | null }
  /** Chain, baseline or ordinate dimensions (FR-DRW-021): the first point is the base, each further point adds dimensions at once. */
  | { kind: "dimset"; how: "chain" | "base" | "ord"; view: string | null; picks: GeoRef[]; axis: "h" | "v" | null; at: Pt | null;
      /** Where the set's first row runs (view model axes), fixed by the placement click after the second point. */
      row?: number;
      /** The second point while the set waits for its placement click. */
      pend?: GeoRef | null }
  /** Hole table (FR-DRW-024): click the origin on a view (its end-on holes are taken), then place the table. */
  | { kind: "htable"; view: string | null; origin: GeoRef | null; holes: GeoRef[]; at: Pt | null }
  /** Bend table (FR-FT-120): click a flat pattern view, then place the table. */
  | { kind: "btable"; view: string | null; at: Pt | null }
  /** Weld table (FR-FT-121): click a view of a weldment part with fillet beads, then place the table. */
  | { kind: "wtable"; view: string | null; at: Pt | null }
  /** Cut list table (FR-FT-121): click a view of a weldment part, then place the table. */
  | { kind: "ctable"; view: string | null; at: Pt | null }
  /** Hole callout (FR-DRW-022): pick a round edge, then place. */
  | { kind: "hole"; view: string | null; e: MEdge | null; at: Pt | null; s?: 1 | -1 }
  /** Note: click the place (first clicking an edge gives it a leader). */
  | { kind: "note"; view: string | null; leader: GeoRef | null; at: Pt | null }
  /** Centreline (two parallel edges or two points) or centre mark (a round edge), placed at the last click (FR-DRW-023). */
  | { kind: "cline"; how: "line" | "mark"; view: string | null; picks: Pick[]; at: Pt | null }
  /** Revision cloud: corners clicked on the sheet; the first corner again or Enter closes it. */
  | { kind: "cloud"; view: null; pts: Pt[]; at: Pt | null }
  /** Geometric tolerance (FR-DRW-023): optionally click an edge for the leader, then place the frame. */
  | { kind: "gtol"; view: string | null; leader: GeoRef | null; circle?: boolean; at: Pt | null }
  /** Weld symbol (ISO 2553): optionally click the joint's edge for the arrow, then place the knee. */
  | { kind: "weld"; view: string | null; leader: GeoRef | null; at: Pt | null }
  /** Sheet sketch entity: line (2 clicks), rectangle (2 corners), circle (centre, then a point on it), polyline (Enter ends). */
  | { kind: "sk"; k: SketchAnnot["k"]; view: null; pts: Pt[]; at: Pt | null }
  /** Datum target (ISO 5459): optionally click the target on an edge, then place the frame circle. */
  | { kind: "dtarget"; view: string | null; leader: GeoRef | null; tp: Pt | null; at: Pt | null }
  /** Datum feature: click an edge (or a dimension or tolerance frame: `on`), then place the letter. */
  | { kind: "datum"; view: string | null; ref: GeoRef | null; on?: string | null; at: Pt | null }
  /** Surface finish: click an edge (or a dimension: `on`), then place the symbol (on the line, or away from it with a leader). */
  | { kind: "surf"; view: string | null; ref: GeoRef | null; on?: string | null; at: Pt | null }
  /** Balloon (FR-DRW-030): click an edge of a component, then place the balloon. */
  | { kind: "balloon"; view: string | null; ref: GeoRef | null; at: Pt | null };
/** What each lay symbol of ISO 1302 says about the direction of the surface pattern. */
const LAY_NAMES: Record<string, string> = { "": "None", "=": "Parallel to the view plane", "⊥": "Perpendicular to the view plane", X: "Crossed", M: "Multi-directional", C: "Circular", R: "Radial", P: "Particulate, no direction" };
/** The annotation Ctrl+C copied (kept across drawings, as a clipboard): the annotation, its place on the sheet, its drawing. */
let clipAnnot: { a: Annot; at: Pt; drawing: string } | null = null;
const ANNOT_KINDS = new Set(["dim", "dimset", "htable", "btable", "wtable", "ctable", "hole", "note", "gtol", "datum", "surf", "balloon", "cloud", "cline", "weld", "dtarget", "sk"]);
const isAnnotMode = (m: Mode): m is AnnotMode => ANNOT_KINDS.has(m.kind);
/** What a re-found annotation is called in the toast (English keys, translated). */
const ANNOT_KIND: Record<string, string> = { dim: "Dimension", note: "Note", hole: "Hole callout", gtol: "Geometric tolerance", datum: "Datum feature", surf: "Surface finish", balloon: "Balloon", htable: "Hole table", cline: "Centerline", weld: "Weld symbol", dtarget: "Datum target" };
type Line4 = [number, number, number, number];

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const SVGNS = "http://www.w3.org/2000/svg";
/** Quick view previews (FR-DRW-016): for models with this many edges, or once an exact view took this long (ms). */
const PREVIEW_EDGES = 80, PREVIEW_MS = 400;
/** How long a save waits for views on other sheets to be projected before it draws the sheet pictures without them. */
const PICTURE_WAIT_MS = 4000;
const SIZE_LIST = Object.keys(SIZES) as Exclude<SheetSize, "custom">[];
const I = (d: string) => `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
/** Annotation tool icons (16 × 16, stroke = currentColor), one per tool in `ANNOT_GROUPS`. */
const TBL = '<rect x="1.5" y="2.5" width="13" height="11"/><path d="M1.5 5.8h13"/>';
const AICON: Record<string, string> = {
  dim: I('<path d="M2 4v8M14 4v8M2 8h12"/><path d="m4.5 6.5-2.5 1.5 2.5 1.5M11.5 6.5 14 8l-2.5 1.5"/>'),
  chain: I('<path d="M1.5 4v8M8 4v8M14.5 4v8M1.5 8h13"/><path d="m3.5 7-2 1 2 1M6 7l2 1-2 1M10 7 8 8l2 1M12.5 7l2 1-2 1"/>'),
  base: I('<path d="M2 2.5v11M8.5 7v6.5M14 2.5v11M2 10h6.5M2 5h12"/><path d="m4 9-2 1 2 1M6.5 9l2 1-2 1M12 4l2 1-2 1"/>'),
  ord: I('<path d="M2 14.5h12.5M3 13V4M8 13V7M13 13V9.5"/><path d="M3 2.5v.01M8 5.5v.01M13 8v.01" stroke-width="2"/>'),
  items: I('<path d="M2 6.5 5 4.5h7l-3 2zM2 6.5v7h7v-7M9 6.5l3-2v7l-3 2"/><path d="M14.5 2.5v4" stroke-dasharray="1.2 1"/>'),
  hole: I('<circle cx="5" cy="10.5" r="3.5"/><path d="M7.6 8 11 4.5h3.5"/><path d="M3.8 11.8 6.2 9.2"/>'),
  note: I('<path d="m2 13 3-8.5 3 8.5M3.1 10h3.8"/><path d="M10 5.5h4.5M10 8.5h4.5M10 11.5h3"/>'),
  balloon: I('<circle cx="10" cy="6" r="4.5"/><path d="M6.8 9.2 2 14"/><path d="M9.2 4.6 10.2 3.8v4.4"/>'),
  auto: I('<circle cx="5" cy="5" r="3"/><circle cx="11.5" cy="11" r="3"/><path d="M7 7.3 9.6 9.4"/><path d="M14 2v3M12.5 3.5h3"/>'),
  surf: I('<path d="m1.5 8.5 3 5 5.5-11h4.5"/><path d="M1.5 8.5h5.5"/>'),
  weld: I('<path d="M1.5 14 6 6.5h8.5"/><path d="M9 6.5v-3l3 3"/>'),
  cloud: I('<path d="M4.2 12.5a2.2 2.2 0 0 1-1.6-3.6 2.2 2.2 0 0 1 2.2-3.4 2.4 2.4 0 0 1 4.2-1.3 2.2 2.2 0 0 1 3.6 1.6 2.2 2.2 0 0 1 .6 4.1 2.2 2.2 0 0 1-2.7 2.6 2.4 2.4 0 0 1-3.6.4 2.2 2.2 0 0 1-2.9-.4z"/>'),
  gtol: I('<rect x="1.5" y="5" width="13" height="6"/><path d="M6 5v6M10.5 5v6"/><path d="m2.8 9.8 1.4-3.6M4.3 9.8l1.4-3.6" stroke-width="1"/>'),
  datum: I('<rect x="4" y="1.5" width="8" height="6"/><path d="M8 7.5v3"/><path d="M5.5 14.5h5L8 10.5z" fill="currentColor"/>'),
  dtarget: I('<circle cx="9.5" cy="6" r="4.5"/><path d="M5 6h9M6.3 9.2 2 14"/>'),
  cline: I('<path d="M1.5 3.5h13M1.5 12.5h13"/><path d="M1 8h14" stroke-dasharray="4 1.4 1 1.4"/>'),
  cmark: I('<circle cx="8" cy="8" r="4.5"/><path d="M8 1v4.5M8 10.5V15M1 8h4.5M10.5 8H15M7 8h2M8 7v2"/>'),
  htable: I(`${TBL}<path d="M6 5.8v7.7"/><circle cx="10.3" cy="9.6" r="2"/>`),
  btable: I(`${TBL}<path d="M6 5.8v7.7"/><path d="M8.5 12V10a2 2 0 0 1 2-2h2" stroke-dasharray="1.4 1"/>`),
  wtable: I(`${TBL}<path d="M6 5.8v7.7"/><path d="M8.5 12h4.5L8.5 8z"/>`),
  ctable: I(`${TBL}<path d="M6 5.8v7.7"/><path d="M8.5 8h4.5M8.5 12h4.5M10.8 8v4"/>`),
  bom: I(`${TBL}<path d="M5 5.8v7.7M1.5 9.7h13"/><path d="M3.2 7v1.6M3.2 10.9v1.6"/>`),
  rev: I(`${TBL}<path d="M1.5 9.7h13M6 5.8v7.7"/><path d="M2.4 8.6h2.7L3.75 6.6z"/>`),
  table: I(`${TBL}<path d="M1.5 9.7h13M6 5.8v7.7M10.3 5.8v7.7"/>`),
  skline: I('<path d="M3 13 13 3"/><circle cx="3" cy="13" r="1.2"/><circle cx="13" cy="3" r="1.2"/>'),
  skrect: I('<rect x="2" y="3.5" width="12" height="9"/>'),
  skcircle: I('<circle cx="8" cy="8" r="6"/><path d="M8 8h.01" stroke-width="2"/>'),
  skpoly: I('<path d="M2 13 5 5l4.5 5.5L14 3"/>'),
};
/** The annotation tools (FR-UI-072, the same commands as Dimension and Annotate ▾), grouped as in a CAD app's
 *  Annotation tab: [key, label, tooltip]. Key "dim" is the Smart dimension button (`data-a="dim"`), the rest `data-an`. */
const ANNOT_GROUPS: { name: string; tools: [string, string, string][] }[] = [
  { name: "Dimensions", tools: [
    ["dim", "Dimension", "Smart dimension: click an edge, a circle or two points, then place the dimension (D)"],
    ["chain", "Chain dimension", "Dimensions from point to point: click the base point, then each next point"],
    ["base", "Baseline dimension", "Dimensions from one base point: click the base, then each point"],
    ["ord", "Ordinate dimension", "Ordinate dimensions from a zero point: click the zero, then each point"],
    ["items", "Model items", "Bring the model's sketch dimensions and depths onto the views"],
  ] },
  { name: "Notes and symbols", tools: [
    ["note", "Note", "Text on the sheet; click an edge first to give it a leader"],
    ["hole", "Hole callout", "Click a round edge of a hole, then place its size and depth"],
    ["balloon", "Balloon", "Click a component's edge, then place its item number"],
    ["auto", "Auto balloon", "Balloon every item of the selected view"],
    ["surf", "Surface finish", "Click an edge, then place the surface texture symbol"],
    ["weld", "Weld symbol", "Optionally click the joint's edge, then place the weld symbol"],
    ["cloud", "Revision cloud", "Click the corners round a change; the first corner or Enter closes it"],
  ] },
  { name: "Geometric tolerancing", tools: [
    ["gtol", "Geometric tolerance", "Feature control frame: optionally click an edge for the leader, then place it"],
    ["datum", "Datum feature", "Click an edge, then place the datum letter"],
    ["dtarget", "Datum target", "Optionally click the target on an edge, then place the frame circle"],
  ] },
  { name: "Centerlines", tools: [
    ["cline", "Centerline", "Click two parallel edges or two points"],
    ["cmark", "Center mark", "Click a round edge seen end-on"],
  ] },
  { name: "Tables", tools: [
    ["bom", "Bill of materials", "Insert the assembly's bill of materials"],
    ["htable", "Hole table", "Click the origin on a view, then place the table of its holes"],
    ["rev", "Revision table", "Insert a revision table at the top right corner"],
    ["table", "General table", "Insert a table you fill in"],
    ["btable", "Bend table", "Click a flat pattern view, then place its bend table"],
    ["wtable", "Weld table", "Click a view of a weldment, then place its weld table"],
    ["ctable", "Cut list table", "Click a view of a weldment, then place its cut list"],
  ] },
  { name: "Sheet sketch", tools: [
    ["skline", "Line", "Two clicks on the sheet"],
    ["skrect", "Rectangle", "Two opposite corners"],
    ["skcircle", "Circle", "The centre, then a point on the circle"],
    ["skpoly", "Polyline", "Click each corner; Enter ends it"],
  ] },
];
/**
 * The command bar's tabs, as in other CAD apps: views on View Layout, every annotation tool on Annotation (the less used
 * dimension kinds and the tables under a ▾ each), the sheet's own lines on Sketch. Each tool has one place; the side
 * panel keeps the view palette, the tree and the properties.
 */
const CMD_TABS: [string, string][] = [["layout", "View Layout"], ["annot", "Annotation"], ["sketch", "Sketch"]];
type BarMenu = { menu: string; icon: string; label: string; tip: string; tools: string[] };
const SKETCH_TOOLS = ["skline", "skrect", "skcircle", "skpoly"];
const toolDef = (k: string) => ANNOT_GROUPS.flatMap(g => g.tools).find(y => y[0] === k)!;
const BAR_LAYOUT: (string | BarMenu)[] = [
  "dim", { menu: "dims", icon: AICON.chain, label: "Dimensions", tip: "More dimensions: chain, baseline and ordinate", tools: ["chain", "base", "ord"] }, "items", "dspace", "|",
  "note", "hole", "balloon", "auto", "surf", "weld", "cloud", "|",
  "gtol", "datum", "dtarget", "|",
  "cline", "cmark", "|",
  { menu: "tables", icon: AICON.table, label: "Tables", tip: "Tables: bill of materials, hole, revision, general, bend, weld and cut list tables", tools: ["bom", "htable", "rev", "table", "btable", "wtable", "ctable"] },
];
/** A command bar button: icon over its label, like the 3D command bar's `.mc-b`; `title` feeds the rich tooltip. */
const cmdButton = (attrs: string, icon: string, label: string, tip: string, menu = false) =>
  `<button class="drw-cb" ${attrs}${menu ? ' aria-haspopup="menu" aria-expanded="false"' : ""} title="${esc(t(tip))}">${icon}<span class="mc-l">${menu ? `<span>${esc(t(label))}</span> ▾` : esc(t(label))}</span></button>`;
/** An annotation tool as an icon menu row under a ▾ of the Annotation tab. */
const annotButton = ([k, label]: [string, string, string]) =>
  `<button role="menuitem" ${k === "dim" ? 'data-a="dim"' : `data-an="${k}"`}>${AICON[k]}<span>${esc(t(label))}</span></button>`;

const ICON = {
  std3: I('<rect x="1.5" y="1.5" width="6" height="5"/><rect x="1.5" y="9.5" width="6" height="5"/><rect x="9.5" y="1.5" width="5" height="5"/>'),
  assist: I('<rect x="1.5" y="1.5" width="13" height="13"/><path d="M4 11h4M4 8.5h6"/><path d="M11.5 4.2l.6 1.3 1.3.6-1.3.6-.6 1.3-.6-1.3-1.3-.6 1.3-.6z"/>'),
  model: I('<path d="M8 1.8 13.5 5v6L8 14.2 2.5 11V5z"/><path d="M8 8v6.2M8 8l5.5-3M8 8 2.5 5"/>'),
  proj: I('<rect x="1.5" y="5" width="6" height="6"/><rect x="10" y="5" width="4.5" height="6" stroke-dasharray="1.6 1.2"/><path d="M7.5 8h2.5"/>'),
  undo: I('<path d="M5 3 2 6l3 3"/><path d="M2 6h7a4.5 4.5 0 0 1 0 9H6"/>'),
  redo: I('<path d="m11 3 3 3-3 3"/><path d="M14 6H7a4.5 4.5 0 0 0 0 9h3"/>'),
  save: I('<path d="M2.5 2.5h9l2 2v9h-11z"/><path d="M5 2.5v4h6v-4M5 13.5v-4h6v4"/>'),
  exp: I('<path d="M8 10V2M5 5l3-3 3 3M3 9.5v4h10v-4"/>'),
  fit: I('<path d="M2 6V2h4M14 6V2h-4M2 10v4h4M14 10v4h-4"/>'),
  back: I('<path d="M10 3 5 8l5 5"/>'),
  hlv: I('<rect x="2.5" y="2.5" width="11" height="11"/><path d="M6 2.5v11" stroke-dasharray="1.6 1.2"/>'),
  hlr: I('<rect x="2.5" y="2.5" width="11" height="11"/>'),
  wire: I('<rect x="2.5" y="2.5" width="11" height="11"/><path d="M6 2.5v11"/>'),
  shaded: I('<rect x="2.5" y="2.5" width="11" height="11" fill="currentColor" fill-opacity=".45" stroke="none"/>'),
  shadedEdges: I('<rect x="2.5" y="2.5" width="11" height="11" fill="currentColor" fill-opacity=".45"/>'),
  ok: I('<path d="m3 8.5 3.2 3L13 4.5"/>'),
  section: I('<rect x="3" y="3.5" width="10" height="9"/><path d="M3 12.5l4-9M6.5 12.5l4-9M10 12.5l3-6.5" stroke-width="1"/><path d="M1 8h14" stroke-dasharray="3 1.2 1 1.2"/>'),
  detail: I('<circle cx="6.5" cy="6.5" r="4"/><path d="m9.5 9.5 4 4"/>'),
  annot: I('<path d="M2.5 3h11M2.5 6.5h11M2.5 10h7"/><path d="m11 13 2-2"/>'),
  aux: I('<path d="M2 12 9 3"/><path d="m7.5 9.5 4 3.2M11.5 12.7l-.4-2.6M11.5 12.7l-2.5.3"/>'),
  brokenout: I('<rect x="1.5" y="2.5" width="13" height="11"/><path d="M4.8 6.3c1.6-1.8 4.4-1.4 5.6.4s.3 3.9-1.8 4.3-4.8-.6-3.8-4.7z"/><path d="m6.2 9.6 2.6-2.6M7.6 10.6l2.6-2.6" stroke-width="1"/>'),
  vbreak: I('<path d="M5.5 3H1.5v10h4M10.5 3h4v10h-4"/><path d="m5.5 3-1 2.5 2 2.5-2 2.5 1 2.5M10.5 3l-1 2.5 2 2.5-2 2.5 1 2.5" stroke-width="1"/>'),
  hbreak: I('<path d="M3 5.5V1.5h10v4M3 10.5v4h10v-4"/><path d="m3 5.5 2.5-1 2.5 2 2.5-2 2.5 1M3 10.5l2.5-1 2.5 2 2.5-2 2.5 1" stroke-width="1"/>'),
  crop: I('<path d="M4.5 1.5v10h10M1.5 4.5h10v10"/>'),
  altpos: I('<rect x="1.5" y="8.5" width="7" height="6"/><path d="m6.6 2 6.2 1.4-1.4 6-6.2-1.4z" stroke-dasharray="1.6 1.2"/><path d="M9.5 12.5c2.2 0 3.6-.8 4.2-2.6" stroke-width="1"/>'),
  valign: I('<rect x="1.5" y="1.5" width="5" height="5"/><rect x="9.5" y="9.5" width="5" height="5"/><path d="M4 6.5v2.5M12 9.5V7" /><path d="M4 11v3.5M12 5V1.5" stroke-dasharray="1.2 1.1"/>'),
  dspace: I('<path d="M2 2v12M14 2v12M2 4.5h12M2 8h12M2 11.5h12"/><path d="m3.6 3.6-1.6.9 1.6.9M12.4 3.6l1.6.9-1.6.9" stroke-width="1"/>'),
  delview: I('<path d="M2.5 4h11M6 4V2.5h4V4M4 4l.8 10h6.4L12 4M6.8 6.5v5M9.2 6.5v5"/>'),
};
/** Commands that act on the selected view (on the View Layout tab; Space dimensions on the Annotation tab): `data-a` → reason it is off, "" = on. */
type ViewTool = "brokenout" | "break" | "crop" | "altpos" | "valign" | "dspace" | "delview";

/** A drawing kept in a document tab while another document is shown. */
export interface DrawingTab { store: DrawingStore; model: Uint8Array | undefined; fileName: string; handle?: FileSystemFileHandle | null; info: DrawingModel["info"]; modelKey: string; sheetIdx: number; vault: VaultTie | null }

/** Undo step and toast for a tolerance frame attached to a dimension, hole callout or note. */
const hostStep = (h: Annot) => h.t === "dim" ? "Attach to dimension" : h.t === "hole" ? "Attach to hole callout" : "Attach to note";
const hostToast = (h: Annot) => h.t === "dim" ? "Attached to the dimension: it moves with it." : h.t === "hole" ? "Attached to the hole callout: it moves with it." : "Attached to the note: it moves with it.";

export class DrawingWorkspace {
  readonly el: HTMLElement;
  private svg!: SVGSVGElement;
  private kernel: DrawingKernel;
  private store: DrawingStore | null = null;
  private facts: ModelFacts | null = null;
  private model: Uint8Array | undefined;
  private fileName = "";
  /** The file the drawing was opened from or saved to (save dialog browsers and the desktop app): Save writes there again. */
  private handle: FileSystemFileHandle | null = null;
  private sheetIdx = 0;
  /** The listeners on `el` itself are on (see `build`). */
  private bound = false;
  /** The palette view being dragged onto the sheet. */
  private palDragged: Orient | null = null;
  private sel: string | null = null;
  private hover: string | null = null;
  private mode: Mode = { kind: "none" };
  private vb = { x: 0, y: 0, w: 420, h: 297 };
  private placements = new Map<string, Placement>();
  /** Text boxes of the drawn annotations (sheet mm), for picking. */
  private annotHits: { id: string; box: [number, number, number, number]; view?: string; ring?: number[]; band?: number; open?: boolean }[] = [];
  private dangling = new Set<string>();
  /** The selected annotation (views and annotations select one at a time). */
  private selA: string | null = null;
  /** Align (gap list D2): the dimension whose line the next clicks put other dimensions on. */
  private aligner: DimAnnot | null = null;
  /** Format painter (gap list D1): the annotation whose look the next clicks copy onto others of its kind; Esc or a click on empty sheet ends it. */
  private painter: Annot | null = null;
  private adrag: { id: string; start: Pt; orig: Pt; s: number; moved: boolean } | null = null;
  private drag: { id: string; start: [number, number]; orig: Map<string, [number, number]>; moved: boolean } | null = null;
  private pan: { x: number; y: number; vb: { x: number; y: number; w: number; h: number }; b?: number } | null = null;
  private loading = 0;
  private stale = false;
  private updateTimer = 0;
  private fontReady: Promise<void> | null = null;

  constructor(private host: DrawingHost) {
    this.kernel = new DrawingKernel(host.occtBase);
    this.kernel.onRestart = () => this.renderStatus();
    this.el = document.createElement("div");
    this.el.id = "drw";
    this.el.className = "drw";
    this.el.hidden = true;
    this.el.setAttribute("role", "region");
    this.el.setAttribute("aria-label", "Drawing");
    document.getElementById("app")!.appendChild(this.el);
    host.onPartChange(() => this.partChanged());
    onLangChange(() => { if (this.store) this.renderAll(); });
    window.addEventListener("keydown", e => this.onKey(e), true);
  }

  /** Which model the drawing was made from (set by the app: part id or file key). */
  modelKey = "";

  get open() { return !this.el.hidden; }
  get hasDrawing() { return !!this.store; }
  /** The drawing's document id, name and model (File ▸ Open drawing), or null. */
  get current(): { id: string; name: string; source: DrawingDoc["source"] } | null { return this.store ? { id: this.doc.id, name: this.title, source: this.doc.source } : null; }
  private get doc() { return this.store!.doc; }
  private get sheet() { return this.doc.sheets[Math.min(this.sheetIdx, this.doc.sheets.length - 1)]; }
  /** What the drawing window is doing now, for F1 in Help: the mode's kind ("none" when idle), or null with no drawing. */
  get toolKind(): string | null { return this.store ? this.mode.kind : null; }
  /** Why a Help "Try it" drawing command can't run now, or null (`helpCommand`). */
  helpCommandWhy(k: string): string | null {
    if (!this.store) return t("Start a drawing first: File ▸ New drawing");
    if (k === "std3") return null;
    if (!this.sheet.views.length) return t("Place a view on the sheet first");
    if ((k === "bom" || k === "auto") && this.doc.source?.kind !== "asm") return t("Make a drawing of an assembly first");
    return null;
  }
  /** Starts a drawing command from Help, on its command bar tab: std3, section, detail, dim, or an annotation tool's `data-an`. */
  helpCommand(k: string) {
    if (this.helpCommandWhy(k)) return;
    this.cancelMode(); this.closeMenus();
    const b = this.el.querySelector<HTMLElement>(`.drw-cmds [data-a="${k}"], .drw-cmds [data-an="${k}"]`);
    const pane = b?.closest<HTMLElement>("[data-cpane]")?.dataset.cpane;
    if (pane) this.showCmdTab(pane, true);
    if (k === "std3") this.standard3();
    else if (k === "section") this.startKind("section", "h");
    else if (k === "detail") this.startKind("detail");
    else if (k === "dim") this.startAnnot("dim");
    else b?.click();
  }

  // ---------- opening ----------

  /**
   * A new drawing of the model open now: an empty sheet beside the view palette, as in other CAD apps; views are
   * dragged from the palette, or placed with Standard 3 views.
   */
  /**
   * A new drawing of the model on screen (File ▸ New drawing). `o` (macros, FR-SC-086) sets the sheet, the title block
   * fields and the name. False when there is no model or it did not load.
   */
  async newFromModel(o: { sheet?: Partial<Sheet>; props?: DrawingProps; name?: string } = {}): Promise<boolean> {
    const m = await this.host.currentModel();
    if (!m) { toast(t("Open a part, an assembly or a STEP, IGES or BREP model first."), true); return false; }
    const today = new Date().toISOString().slice(0, 10);
    // Settings ▸ Drawings: sheet, title block, drafting style and the names new drawings start with; a macro's values win.
    const def = drawingDefaults();
    const tb = def.userFormat ? loadFormats().find(f => f.id === def.userFormat) : undefined;
    const doc: DrawingDoc = {
      schema: 1, kind: "drawing", id: uid("dr_"), name: o.name ?? m.name.replace(/\.[^.]+$/, ""),
      sheets: [newSheet(1, { ...def.sheet, ...(tb && !o.sheet?.format ? { tb } : {}), ...o.sheet } as Partial<Sheet>)], props: { date: today, ...def.props, ...o.props },
      ...(Object.keys(def.style).length ? { style: def.style as DraftStyle } : {}),
      source: m.part ? { kind: "part", doc: m.part, name: m.name } : m.asm ? { kind: "asm", doc: m.asm.doc, flat: m.asm.flat, name: m.name } : { kind: "file", name: m.file!.name },
    };
    this.info = m.info;
    this.load(doc, m.file?.bytes, "");
    return !!(await this.loadModel());
  }

  /**
   * A drawing a macro asked for (FR-SC-086): a new drawing of the model on screen with that sheet, the standard three
   * views unless `views` is "none", then each export once the views are made. Returns the files saved.
   */
  async fromMacro(req: { size: Sheet["size"]; format: Sheet["format"]; projection: Sheet["projection"]; views: "standard" | "none"; name?: string; props: DrawingProps; exports: { kind: "pdf" | "dxf"; name?: string }[]; ops?: DrawOp[] }): Promise<string[]> {
    if (!(await this.newFromModel({ sheet: { size: req.size, format: req.format, projection: req.projection }, props: req.props, name: req.name }))) throw new Error("The drawing's model could not be loaded");
    if (req.views === "standard") this.standard3(true);
    if (req.ops?.length) await this.runOps(req.ops, true);
    return this.exportsFor(req.exports);
  }

  /** A macro's steps on the drawing open on screen (FR-SC-150): one Undo step, then its exports. */
  async macroOps(ops: DrawOp[], exports: { kind: "pdf" | "dxf"; name?: string }[]): Promise<string[]> {
    if (!this.open || !this.store) throw new Error("No drawing is open");
    if (ops.length) await this.runOps(ops, false);
    return this.exportsFor(exports);
  }

  private async exportsFor(exports: { kind: "pdf" | "dxf"; name?: string }[]): Promise<string[]> {
    const saved: string[] = [];
    for (const x of exports) { const n = await this.exportAs(x.kind === "pdf" ? "pdf" : "dxf2000", x.name); if (!n) throw new Error(x.kind === "pdf" ? "The PDF export failed" : "The DXF export failed"); saved.push(n); }
    return saved;
  }

  /** What a macro sees of the open drawing (FR-SC-150): sheets, views by name, letters taken; null when none is open. */
  macroInfo(): DrawingInfo["open"] {
    if (!this.open || !this.store) return null;
    const d = this.doc, byId = new Map(d.sheets.flatMap(s => s.views.map(v => [v.id, v] as const)));
    const kindOf = (v: DrawingView): ViewKind => v.kind === "section" || v.kind === "detail" || v.kind === "aux" ? v.kind : v.parent ? "projected" : "model";
    const letters = d.sheets.flatMap(s => [...s.views.map(v => v.letter ?? ""), ...(s.annots ?? []).map(a => (a.t === "datum" ? a.letter : ""))]).filter(Boolean);
    return {
      name: d.name, of: d.source.kind, projection: this.sheet.projection, sheet: this.sheetIdx, letters,
      sheets: d.sheets.map(s => ({ name: s.name, size: s.size, views: s.views.map(v => ({
        name: v.name, kind: kindOf(v), ...(v.orient ? { orient: v.orient } : {}), ...(v.parent && byId.get(v.parent) ? { of: byId.get(v.parent)!.name } : {}),
        ...(v.letter ? { letter: v.letter } : {}), ...(v.scale ? { scale: v.scale.join(":") } : {}),
      })) })),
    };
  }

  /**
   * Runs a macro's drawing steps in order (FR-SC-150..158). Each step is a store change labelled "Macro" folded into
   * one Undo step (`fresh` = a drawing the macro made: its steps join the drawing's own first steps). A step that
   * cannot be done puts the drawing back as it was and throws an English message.
   */
  private async runOps(ops: DrawOp[], fresh: boolean, label = "Macro") {
    if (!this.facts) throw new Error("The drawing's model is still loading");
    const store = this.store!, before = JSON.stringify(store.doc), sheetBefore = this.sheetIdx;
    let first = !fresh;
    const step = (fn: (d: DrawingDoc) => void) => { const done = store.change(label, fn, !first); if (done) first = false; this.renderSheet(); };
    const idOf = (name: string) => {
      for (const s of this.doc.sheets) { const v = s.views.find(w => w.name === name); if (v) return v.id; }
      throw new Error(`There is no view "${name}"`);
    };
    const here = (name: string) => { const id = idOf(name); if (!findView(this.sheet, id)) throw new Error(`"${name}" is on another sheet`); return id; };
    const rectOf = (id: string) => { const pl = this.placements.get(id); if (!pl) throw new Error("A view has no place on the sheet"); return viewRect(pl); };
    const S = (d: DrawingDoc) => d.sheets[this.sheetIdx];
    const gap = 20;
    // Pushes a view, then moves it so its centre is at `at` or, without one, where `place` puts it once its size is known.
    const putView = (v: DrawingView, place: (w: number, h: number) => Pt) => {
      step(d => { S(d).views.push(v); });
      const r = rectOf(v.id), w = r[2] - r[0], h = r[3] - r[1], [x, y] = place(w, h);
      step(d => { const u = S(d).views.find(q => q.id === v.id)!; u.x = round(x); u.y = round(y); });
    };
    const OTHER: Record<ViewSide, ViewSide> = { right: "left", left: "right", above: "below", below: "above" };
    const beside = (parent: string, side: ViewSide, flip = false) => (w: number, h: number): Pt => {
      const r = rectOf(parent), cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2;
      const at = (k: number): Pt => side === "right" ? [r[2] + gap + k + w / 2, cy] : side === "left" ? [r[0] - gap - k - w / 2, cy] : side === "above" ? [cx, r[3] + gap + k + h / 2] : [cx, r[1] - gap - k - h / 2];
      // Lined up with the parent, but past any view already on that side (a section below the front clears the top view).
      for (let k = 0; k < 600; k += 5) { const p = at(k); if (this.clearAt(p, w, h, 6)) return p; if (!this.onFrame(p, w, h)) break; }
      // No room on that side: the other side when the macro did not ask for one, else beside the parent anyway.
      return flip ? beside(parent, OTHER[side])(w, h) : at(0);
    };
    try {
      for (const op of ops) {
        switch (op.op) {
          case "sheet": {
            step(d => { const n = newSheet(d.sheets.length + 1, d.sheets[this.sheetIdx]); n.views = []; n.annots = []; if (op.size) n.size = op.size as SheetSize; d.sheets.push(n); });
            this.sheetIdx = this.doc.sheets.length - 1; this.renderSheet();
            break;
          }
          case "use": this.sheetIdx = op.sheet; this.renderSheet(); break;
          case "std3": {
            const n0 = this.nextViewNumber();
            this.standard3(true, { scales: op.scales, gap: op.gap });
            // standard3 is its own step: fold it in, and name the views as the macro was told.
            const sh = this.sheet, made = sh.views.slice(-3);
            const names = op.names;
            store.undo(); first = !fresh && JSON.stringify(store.doc) === before;
            step(d => { const vs = S(d).views; vs.push(...made.map((v, i) => ({ ...v, name: names[i] ?? `${t("Drawing View")}${n0 + i}` }))); S(d).scale = sh.scale; });
            break;
          }
          case "view": {
            const id = uid("v_");
            const v: DrawingView = { id, name: op.name, orient: op.orient as Orient, x: 0, y: 0, style: op.style ?? (op.orient === "iso" ? "hlr" : "hlv"), ...(op.scale ? { scale: op.scale } : {}) };
            putView(v, (w, h) => op.at ?? this.freeSpot(w, h));
            break;
          }
          case "projected": {
            const pid = here(op.of), par = findView(this.sheet, pid)!;
            const side: [number, number] = op.side === "right" ? [1, 0] : op.side === "left" ? [-1, 0] : op.side === "above" ? [0, 1] : [0, -1];
            const p = this.placements.get(pid)!;
            const v: DrawingView = { id: uid("v_"), name: op.name, parent: pid, side, x: p.x, y: p.y, style: par.style, tangent: par.tangent };
            putView(v, (w, h) => {
              const at = op.at ?? beside(pid, op.side)(w, h);
              // Projected views stay lined up with their parent (as when placed by hand).
              return op.side === "right" || op.side === "left" ? [at[0], p.y] : [p.x, at[1]];
            });
            break;
          }
          case "section": {
            const pid = here(op.of), par = findView(this.sheet, pid)!;
            const m = projector(viewDir(this.sheet, par)).P(op.through), line = this.cutLine(pid, op.dir, m);
            let at = op.at;
            if (!at) {
              // The section's own size from the model box seen its way, so it is placed clear of the views beside it.
              const r = rectOf(pid), first = beside(pid, op.side)(r[2] - r[0], r[3] - r[1]);
              const v0 = this.sideViewAt("section", pid, line, first), [w, h] = this.boxSize(v0, par);
              at = beside(pid, op.side, !!op.auto)(w, h);
            }
            const v = this.sideViewAt("section", pid, line, at);
            step(d => { S(d).views.push({ ...v, id: uid("v_"), name: op.name, letter: op.letter, x: round(v.x), y: round(v.y) }); });
            break;
          }
          case "detail": {
            const pid = here(op.of), par = findView(this.sheet, pid)!;
            const c = projector(viewDir(this.sheet, par)).P(op.center);
            const scale: [number, number] = op.scale ?? (() => { const k = viewScale(this.sheet, par) * 2; return k >= 1 ? [+k.toPrecision(6), 1] : [1, +(1 / k).toPrecision(6)]; })();
            const v: DrawingView = { id: uid("v_"), name: op.name, kind: "detail", parent: pid, c: [round(c[0]), round(c[1])], r: op.radius, letter: op.letter, scale, x: 0, y: 0, style: par.style, tangent: par.tangent };
            putView(v, (w, h) => op.at ?? this.freeSpot(w, h));
            break;
          }
          case "dims": {
            const only = op.view ? here(op.view) : null;
            const add = placeItems(this.sheet, this.facts.items, v => (!only || v.id === only ? this.placements.get(v.id)?.box ?? null : null), () => uid("a_"), v => viewScale(this.sheet, v));
            if (add.length) step(d => { (S(d).annots ??= []).push(...add); });
            break;
          }
          case "note": step(d => { (S(d).annots ??= []).push({ id: uid("a_"), t: "note", pos: [round(op.at[0]), round(op.at[1])], text: op.text }); }); break;
          case "balloons": {
            if (!this.bom && !this.cuts && !this.single) throw new Error("Balloons are for drawings of an assembly or of a weldment part");
            const v = findView(this.sheet, here(op.view))!;
            const add = await this.balloonsOf(v);
            if (!add) throw new Error(`The lines of "${op.view}" could not be projected`);
            if (add.length) step(d => { (S(d).annots ??= []).push(...add); });
            break;
          }
          case "bom": {
            if (!this.bom) throw new Error("A bill of materials is for drawings of an assembly");
            if ((this.sheet.annots ?? []).some(a => a.t === "table" && a.kind === "bom")) throw new Error("The sheet has a bill of materials already");
            const [bx, by] = titleBlockAt(this.sheet), [tw, th] = tbSize(this.sheet);
            step(d => { (S(d).annots ??= []).push({ id: uid("a_"), t: "table", kind: "bom", anchor: "br", pos: [bx + tw, by + th], cols: [...BOM_COLS], rows: [], ...(op.mode === "parts" ? { mode: "parts" as const } : {}) }); });
            break;
          }
          case "move": {
            const id = idOf(op.view), sh = this.doc.sheets.find(s => s.views.some(v => v.id === id))!, v = sh.views.find(w => w.id === id)!;
            const dx = op.at[0] - v.x, dy = op.at[1] - v.y;
            // The views made from it come along, so they stay lined up.
            const moved = new Set([id]);
            for (let grew = true; grew;) { grew = false; for (const w of sh.views) if (w.parent && moved.has(w.parent) && !moved.has(w.id) && w.kind !== "detail") { moved.add(w.id); grew = true; } }
            step(d => { for (const s of d.sheets) for (const w of s.views) if (moved.has(w.id)) { w.x = round(w.x + dx); w.y = round(w.y + dy); } });
            break;
          }
          case "scale": {
            const id = idOf(op.view);
            step(d => { for (const s of d.sheets) for (const w of s.views) if (w.id === id) { if (op.scale) w.scale = op.scale; else delete w.scale; } });
            break;
          }
          case "remove": {
            const gone = new Set([idOf(op.view)]);
            const all = this.doc.sheets.flatMap(s => s.views);
            for (let grew = true; grew;) { grew = false; for (const w of all) if (w.parent && gone.has(w.parent) && !gone.has(w.id)) { gone.add(w.id); grew = true; } }
            if (this.sel && gone.has(this.sel)) this.sel = null;
            step(d => { for (const s of d.sheets) { s.views = s.views.filter(v => !gone.has(v.id)); if (s.annots) s.annots = s.annots.filter(a => !a.view || !gone.has(a.view)); } });
            break;
          }
          case "props": step(d => { d.props = { ...d.props, ...op.props }; }); break;
        }
      }
    } catch (e) {
      // Put the drawing back as it was before the run.
      while (JSON.stringify(store.doc) !== before && store.undoLabel) store.undo();
      this.sheetIdx = Math.min(sheetBefore, this.doc.sheets.length - 1);
      this.renderAll();
      throw e;
    }
    this.renderAll();
    this.fit();
  }

  /** The centre of free room on the sheet for a view of w × h mm: clear of the views, annotations and the title block. */
  /** Sheet size of the model box seen as view v would see it (v not on the sheet yet), at its parent's scale. */
  private boxSize(v: DrawingView, par: DrawingView): [number, number] {
    const sh = { ...this.sheet, views: [...this.sheet.views, v] }, k = viewScale(this.sheet, par);
    const P = projector(viewDir(sh, v)).P, [lo, hi] = this.facts!.box;
    let u0 = Infinity, u1 = -Infinity, w0 = Infinity, w1 = -Infinity;
    for (const x of [lo[0], hi[0]]) for (const y of [lo[1], hi[1]]) for (const z of [lo[2], hi[2]]) {
      const q = P([x, y, z]); u0 = Math.min(u0, q[0]); u1 = Math.max(u1, q[0]); w0 = Math.min(w0, q[1]); w1 = Math.max(w1, q[1]);
    }
    return [(u1 - u0) * k, (w1 - w0) * k];
  }

  /** True when a w × h box centred at p keeps m mm from every view, annotation and the title block. */
  private clearAt(p: Pt, w: number, h: number, m: number) {
    const sh = this.sheet, [bx, by] = titleBlockAt(sh), [tw, th] = tbSize(sh), [x, y] = p;
    const taken: [number, number, number, number][] = [
      ...sh.views.flatMap(v => { const q = this.placements.get(v.id); return q ? [viewRect(q)] : []; }),
      ...this.annotHits.filter(a => !a.ring).map(a => a.box), [bx, by, bx + tw, by + th],
    ];
    return taken.every(r => x + w / 2 + m < r[0] || x - w / 2 - m > r[2] || y + h / 2 + m < r[1] || y - h / 2 - m > r[3]);
  }

  private onFrame(p: Pt, w: number, h: number) {
    const f = frameOf(this.sheet);
    return p[0] - w / 2 >= f[0] && p[0] + w / 2 <= f[2] && p[1] - h / 2 >= f[1] && p[1] + h / 2 <= f[3];
  }

  private freeSpot(w: number, h: number): Pt {
    const sh = this.sheet, f = frameOf(sh), [bx, by] = titleBlockAt(sh), [tw, th] = tbSize(sh), m = 8;
    const taken: [number, number, number, number][] = [
      ...sh.views.flatMap(v => { const q = this.placements.get(v.id); return q ? [viewRect(q)] : []; }),
      ...this.annotHits.filter(x => !x.ring).map(x => x.box), [bx, by, bx + tw, by + th],
    ];
    const free = (x: number, y: number) => taken.every(r => x + w / 2 + m < r[0] || x - w / 2 - m > r[2] || y + h / 2 + m < r[1] || y - h / 2 - m > r[3]);
    // Top-left first, along rows, as a drafter fills a sheet.
    for (let y = f[3] - m - h / 2; y >= f[1] + m + h / 2; y -= 5)
      for (let x = f[0] + m + w / 2; x <= f[2] - m - w / 2; x += 5) if (free(x, y)) return [x, y];
    throw new Error("No room left on the sheet for the view: give it a place with at, a smaller scale, or use addSheet()");
  }

  /** Sets the drawing kernel up ahead of the first drawing (main.ts calls it once a model is shown). */
  warm() { this.kernel.warm(); }

  async openFile(file: File | { name: string; data: ArrayBuffer }, handle: FileSystemFileHandle | null = null) {
    const buf = file instanceof File ? await file.arrayBuffer() : file.data;
    try {
      const { doc, model, views } = await unpackDrawing(buf);
      this.info = {};
      if (doc.source.kind === "part") this.info = partInfo(doc.source.doc);
      else if (doc.source.kind === "asm") this.info = { title: doc.source.doc.name };
      this.load(doc, model, file.name);
      this.handle = handle;
      if (views) this.seedViews(views);
      await this.loadModel();
    } catch (err) { toast(t("Could not open {name}: {err}", { name: file.name, err: t((err as Error).message) }), true); }
  }

  private info: DrawingModel["info"] = {};
  /** The assembly's bill of materials (FR-DRW-030), for BOM tables and balloon numbers. */
  private boms: Map<string, Bom> | null = null;
  /** The BOM a sheet's balloons and parts list follow (its BOM table's mode). */
  private bomFor(sh: Sheet): Bom | null { const src = this.doc.source; return this.boms && src.kind === "asm" ? sheetBom(sh, src.doc, src.flat, this.boms, bomMats(this.facts?.comps)) : null; }
  private get bom(): Bom | null { return this.bomFor(this.sheet); }
  /** A weldment part's cut list, which balloons number when the drawing has no BOM. */
  private get cuts() { return this.bom ? null : this.facts?.cuts?.length ? this.facts.cuts : null; }
  /** A part drawing with no cut list: balloons are item 1 (a CAD app numbers a part drawing's balloon 1). */
  private get single() { return this.doc.source.kind !== "asm" && !this.facts?.cuts?.length; }
  /** What balloons number on this sheet: BOM items (assembly) or cut list items (weldment part). */
  private balloonItems(): BalloonItems { const c = this.ctx(); return { edge: k => edgeItem(k, c), stack: x => stackItem(x, c), mine: a => !a.weld }; }
  /** What weld tags number: the bead's row in the weld table. */
  private weldItems(): BalloonItems { const c = this.ctx(); return { edge: k => weldItem(k, c), stack: x => stackItem(x, c), mine: a => !!a.weld }; }

  private load(doc: DrawingDoc, model: Uint8Array | undefined, fileName: string) {
    this.host.beforeOpen?.();
    this.store = new DrawingStore(doc);
    this.handle = null;
    this.store.onChange(() => { this.renderAll(); this.dropGone(); });
    this.lastShown.clear();
    this.model = model;
    this.fileName = fileName;
    this.vault = null;
    this.sheetIdx = 0;
    this.sel = null;
    this.mode = { kind: "none" };
    this.facts = null;
    this.show();
    this.build();
    this.fit();
    this.host.opened?.(this.title);
  }

  /** (Re)loads the model into the worker from the drawing's source; the views then fill in. */
  private async loadModel(): Promise<ModelFacts | null> {
    const src = this.doc.source;
    this.loading++;
    this.renderStatus();
    try {
      // A drawing of the assembly open in 3D: its kernel has built the parts already (engine: 11 s → 0.1 s).
      const pre = src.kind === "asm" && !src.seams?.length ? await this.host.asmSnap?.(src.flat).catch(() => null) : null;
      this.facts = await this.kernel.load(src.kind === "part" ? { part: seamed(src.doc, src.seams) } : src.kind === "asm" ? { asm: seamed(src.flat, src.seams) } : { file: { name: src.name, bytes: this.model! } }, pre);
      this.boms = src.kind === "asm" ? new Map() : null;
      this.stale = false;
      this.followModel();
      this.renderAll();
      // The palette's thumbnails queue behind the sheet's previews and views, so the sheet shows first.
      setTimeout(() => void this.renderPalette(), 0);
      return this.facts;
    } catch (err) {
      toast(t("The drawing's model could not be loaded: {err}", { err: t((err as Error).message) }), true);
      return null;
    } finally { this.loading--; this.renderStatus(); }
  }

  /** Document tabs (FR-DOC-003): the open drawing with its undo history, kept while another document is shown. */
  park(): DrawingTab | null {
    if (!this.store) return null;
    this.cancelMode();
    const tab: DrawingTab = { store: this.store, model: this.model, fileName: this.fileName, handle: this.handle, info: this.info, modelKey: this.modelKey, sheetIdx: this.sheetIdx, vault: this.vault };
    this.vault = null;
    this.hide();
    this.store = null;
    return tab;
  }

  /** Shows a parked drawing again. */
  async resume(tab: DrawingTab) {
    this.store = tab.store;
    this.model = tab.model;
    this.fileName = tab.fileName;
    this.handle = tab.handle ?? null;
    this.info = tab.info;
    this.modelKey = tab.modelKey;
    this.vault = tab.vault;
    this.sheetIdx = tab.sheetIdx;
    this.sel = null;
    this.mode = { kind: "none" };
    this.facts = null;
    this.show();
    this.build();
    this.fit();
    await this.loadModel();
  }

  /** File ▸ Properties: the sheet's properties (title block fields, size, scale) in the side panel. */
  sheetProperties() {
    if (!this.store) return;
    this.cancelMode();
    this.sel = null;
    this.selA = null;
    this.renderTree(); this.renderProps(); this.renderOverlay();
  }

  /**
   * The lines kept in the file are drawn (as previews) until the model is loaded and each view projected again,
   * so a saved sheet is on screen at once instead of after the model build and the hidden-line passes.
   */
  private seedViews(views: SavedViews) {
    if (!this.store) return;
    const ids = new Set(this.doc.sheets.flatMap(s => s.views.map(v => v.id)));
    let n = 0;
    for (const [id, s] of Object.entries(views)) if (ids.has(id) && s?.proj && typeof s.dir === "string") { this.lastShown.set(id, s); n++; }
    this.seededViews += n;
    if (n) this.renderSheet();
  }
  /** Views drawn from the lines kept in their file (debug and tests). */
  seededViews = 0;

  /** Pack and Go: the drawing as saved, with its model inside. */
  async packed(tab?: DrawingTab) {
    const store = tab?.store ?? this.store;
    if (!store) return null;
    const name = (tab ? tab.fileName : this.fileName) || `${store.doc.name}${DRAWING_EXT}`;
    return { name, data: await packDrawing(store.doc, `MöbiusCAD ${this.host.appVersion}`, tab ? tab.model : this.model, tab ? null : savedViewsText(store.doc, this.lastShown), tab ? null : this.sheetPictures()) };
  }

  /** The export menu in the drawing's bar (File ▸ Export). */
  openExportMenu() {
    const b = this.el.querySelector<HTMLElement>('[data-a="export"]');
    if (b && (b.nextElementSibling as HTMLElement | null)?.hidden) b.click();
    (b?.nextElementSibling as HTMLElement | null)?.querySelector<HTMLElement>("button")?.focus();
  }

  /** The drawing's name for its tab, and whether it has unsaved changes. */
  get title() { return this.store ? this.fileName || `${this.doc.name}.mcaddrw` : ""; }
  get dirty() { return !!this.store?.dirty; }
  /** The unsaved drawing for the autosave journal (FR-STO-003); null when it is saved. */
  journalEntry(): { doc: DrawingDoc; fileName: string } | null { return this.store?.dirty ? { doc: this.doc, fileName: this.fileName } : null; }
  /** Opens a drawing kept by the autosave journal; it stays unsaved until it is saved again. */
  async recover(doc: DrawingDoc, fileName: string) {
    this.info = doc.source.kind === "part" ? partInfo(doc.source.doc) : doc.source.kind === "asm" ? { title: doc.source.doc.name } : {};
    this.load(doc, undefined, fileName);
    this.store!.markUnsaved();
    this.renderAll();
    await this.loadModel();
  }

  show() {
    if (!this.store) return;
    this.el.hidden = false;
    document.getElementById("app")!.classList.add("drawing");
    this.host.onToggle?.(true);
    this.fontReady ??= (async () => {
      try { const f = new FontFace("DejaVu Sans", `url(${fontUrl})`); await f.load(); document.fonts.add(f); } catch { /* system font */ }
    })();
    this.partChanged();
    requestAnimationFrame(() => this.svg?.focus({ preventScroll: true }));
  }

  /** Model: back to the 3D document under the drawing; a drawing opened by itself opens the model it carries. */
  private async backToModel() {
    const src = this.store ? this.doc.source : null;
    if (src && this.host.openModel) {
      this.cancelMode();
      const m = src.kind === "part" ? { part: src.doc, name: src.name } : src.kind === "asm" ? { asm: src.doc, name: src.name } : this.model ? { file: { name: src.name, bytes: this.model }, name: src.name } : null;
      // The model gets its own copy of the document: the drawing's stays as it is until the model changes.
      if (m && await this.host.openModel("file" in m ? m : JSON.parse(JSON.stringify(m)))) return;
    }
    this.hide();
  }

  hide() {
    this.cancelMode();
    this.el.hidden = true;
    document.getElementById("app")!.classList.remove("drawing");
    this.host.onToggle?.(false);
  }

  /** The modelled part changed: an associative drawing of it updates (FR-DRW-016). */
  private partChanged() {
    if (!this.store) return;
    const src = this.doc.source;
    if (src.kind === "file") return;
    if (src.kind === "part") { const live = this.host.livePart(src.doc.id); if (!live || JSON.stringify(live) === JSON.stringify(src.doc)) return; }
    else { const live = this.host.liveAsm?.(src.doc.id); if (!live || JSON.stringify(live.flat) === JSON.stringify(src.flat)) return; }
    this.stale = true;
    this.renderStatus();
    if (!this.open) return;
    clearTimeout(this.updateTimer);
    this.updateTimer = window.setTimeout(() => void this.updateFromModel(), 300);
  }

  async updateFromModel() {
    if (!this.store || this.doc.source.kind === "file") return;
    if (this.doc.source.kind === "asm") {
      const la = this.host.liveAsm?.(this.doc.source.doc.id);
      if (la) this.store.change("Update from model", d => { if (d.source.kind === "asm") { const was = { ...d.source }; d.source.doc = JSON.parse(JSON.stringify(la.doc)); d.source.flat = JSON.parse(JSON.stringify(la.flat)); settleDrawing(was, d); } });
      await this.loadModel();
      return;
    }
    const live = this.host.livePart(this.doc.source.doc.id);
    if (live) {
      this.store.change("Update from model", d => { if (d.source.kind === "part") { const was = { ...d.source }; d.source.doc = JSON.parse(JSON.stringify(live)); settleDrawing(was, d); } });
      this.info = partInfo(live);
    }
    await this.loadModel();
  }

  // ---------- layout ----------

  private build() {
    this.el.innerHTML = `
      <div class="drw-top">
        <button class="btn small" data-a="back" title="${esc(t("Back to the 3D model"))}">${ICON.back}<span>${esc(t("Model"))}</span></button>
        ${this.host.fileMenu ? `<button class="btn small drw-file" data-a="file" aria-haspopup="menu" aria-expanded="false" aria-controls="file-menu" title="${esc(t("File: new, open, save, Pack and Go, export, print, recent documents"))}"><span>${esc(t("File"))}</span> ▾</button>` : ""}
        <span class="drw-name" translate="no"></span><span class="drw-vault doc-vault" translate="no" hidden></span>
        <div class="drw-right" role="toolbar" aria-label="${esc(t("Edit and file"))}">
          <button class="icon" data-a="undo" aria-label="${esc(t("Undo (Ctrl+Z)"))}" title="${esc(t("Undo (Ctrl+Z)"))}">${ICON.undo}</button>
          <button class="icon" data-a="redo" aria-label="${esc(t("Redo (Ctrl+Y)"))}" title="${esc(t("Redo (Ctrl+Y)"))}">${ICON.redo}</button>
          <button class="icon" data-a="fit" aria-label="${esc(t("Fit the sheet (F)"))}" title="${esc(t("Fit the sheet (F)"))}">${ICON.fit}</button>
          <span class="drw-sep"></span>
          <button class="btn small" data-a="save" title="${esc(t("Save the drawing (Ctrl+S)"))}">${ICON.save}<span>${esc(t("Save"))}</span></button>
          <div class="drw-dd"><button class="btn small" data-a="export" aria-haspopup="menu" aria-expanded="false" title="${esc(t("PDF, SVG, DXF, DWG, PNG or print"))}">${ICON.exp}<span>${esc(t("Export"))}</span> ▾</button>
            <div class="drw-menu right" role="menu" hidden>
              <button role="menuitem" data-x="pdf">${MI.export}<span>${esc(t("PDF (all sheets)"))}</span></button>
              <button role="menuitem" data-x="pdf1">${MI.export}<span>${esc(t("PDF (this sheet)"))}</span></button>
              <button role="menuitem" data-x="svg">${MI.export}<span>${esc(t("SVG (this sheet)"))}</span></button>
              <button role="menuitem" data-x="dxf">${MI.export}<span>${esc(t("DXF (this sheet)"))}</span></button>
              <button role="menuitem" data-x="dxf2000">${MI.export}<span>${esc(t("DXF 2000 (this sheet)"))}</span></button>
              <button role="menuitem" data-x="dwg">${MI.export}<span>${esc(t("DWG (this sheet)"))}</span></button>
              <button role="menuitem" data-x="dwgall">${MI.export}<span>${esc(t("DWG (all sheets)"))}</span></button>
              <button role="menuitem" data-x="png">${MI.export}<span>${esc(t("PNG 300 dpi (this sheet)"))}</span></button>
              <button role="menuitem" data-x="print">${MI.print}<span>${esc(t("Print… (Ctrl+P)"))}</span></button>
            </div></div>
          ${this.host.help ? `<button class="icon" data-a="help" aria-haspopup="dialog" aria-label="${esc(t("Help: features, measuring and shortcuts (F1)"))}" title="${esc(t("Help: features, measuring and shortcuts (F1)"))}">?</button>` : ""}
        </div>
      </div>
      <div class="drw-cmds" role="toolbar" aria-label="${esc(t("Drawing commands"))}">
        <div class="drw-cg" role="group" data-cpane="layout" aria-label="${esc(t("View Layout"))}">
          ${cmdButton('data-a="std3"', ICON.std3, "Standard 3 views", "Standard 3 views: front, top and side, lined up")}
          ${cmdButton('data-a="assist"', ICON.assist, "Complete drawing", "Complete drawing: views, a section through the bores, dimensions and the title block, as one Undo step")}
          <div class="drw-dd">${cmdButton('data-a="model"', ICON.model, "Model view", "Model view: pick an orientation, then place it on the sheet", true)}
            <div class="drw-menu" role="menu" hidden>${(Object.keys(ORIENT_NAMES) as Orient[]).map(o => `<button role="menuitem" data-orient="${o}">${o === "iso" ? MI.normal : MI.view}<span>${esc(t(ORIENT_NAMES[o]))}</span></button>`).join("")}</div></div>
          ${cmdButton('data-a="proj"', ICON.proj, "Projected view", "Projected view: move the cursor around a view and click")}
          <div class="drw-dd">${cmdButton('data-a="section"', ICON.section, "Section", "Section view: draw the cutting line on a view, then place the section", true)}
            <div class="drw-menu" role="menu" hidden>
              <button role="menuitem" data-cut="h">${MI.cutH}<span>${esc(t("Horizontal cutting line"))}</span></button>
              <button role="menuitem" data-cut="v">${MI.cutV}<span>${esc(t("Vertical cutting line"))}</span></button>
              <button role="menuitem" data-cut="2p">${MI.cut2p}<span>${esc(t("Cutting line through two points"))}</span></button>
              <button role="menuitem" data-cut="off">${MI.cutOff}<span>${esc(t("Offset section"))}</span></button>
              <button role="menuitem" data-cut="half">${MI.cutHalf}<span>${esc(t("Half section"))}</span></button>
              <button role="menuitem" data-cut="aligned">${MI.cutAligned}<span>${esc(t("Aligned section"))}</span></button>
            </div></div>
          <div class="drw-dd">${cmdButton('data-a="detail"', ICON.detail, "Detail", "Detail view: click the centre of the circle on a view, then its radius, then place the view", true)}
            <div class="drw-menu" role="menu" hidden>
              <button role="menuitem" data-det="circle">${MI.detailCircle}<span>${esc(t("Circle"))}</span></button>
              <button role="menuitem" data-det="profile">${MI.detailProfile}<span>${esc(t("Profile"))}</span></button>
            </div></div>
          ${cmdButton('data-a="aux"', ICON.aux, "Auxiliary", "Auxiliary view: click a straight edge or a drawn line, then place the view square to it")}
          <span class="drw-sep"></span>
          ${cmdButton('data-a="brokenout" data-vt="brokenout"', ICON.brokenout, "Broken-out section", "Broken-out section: click the corners of an area on the selected view; the material in it is cut away down to a depth and hatched")}
          <div class="drw-dd">${cmdButton('data-a="break" data-vt="break"', ICON.vbreak, "Break", "Break view: click the two ends of the part of the selected view to leave out", true)}
            <div class="drw-menu" role="menu" hidden>
              <button role="menuitem" data-a="vbreak">${ICON.vbreak}<span>${esc(t("Vertical break"))}</span></button>
              <button role="menuitem" data-a="hbreak">${ICON.hbreak}<span>${esc(t("Horizontal break"))}</span></button>
            </div></div>
          ${cmdButton('data-a="crop" data-vt="crop"', ICON.crop, "Crop", "Crop view: click two corners on the selected view; only what is inside stays")}
          ${cmdButton('data-a="altpos" data-vt="altpos"', ICON.altpos, "Alternate position", "Alternate position: click an edge of a component on the selected view, then where that point goes in its other position")}
          <span class="drw-sep"></span>
          <div class="drw-dd">${cmdButton('data-a="valign" data-vt="valign"', ICON.valign, "Alignment", "Alignment of the selected view with the view it was made from", true)}
            <div class="drw-menu" role="menu" hidden>
              <button role="menuitem" data-a="unalign">${MI.unlink}<span>${esc(t("Break alignment"))}</span></button>
              <button role="menuitem" data-a="align">${MI.link}<span>${esc(t("Default alignment"))}</span></button>
            </div></div>
          ${cmdButton('data-a="del" data-vt="delview"', ICON.delview, "Delete view", "Delete the selected view and the views made from it (Delete)")}
        </div>
        <div class="drw-cg" role="group" data-cpane="annot" aria-label="${esc(t("Annotation"))}" hidden>
          ${BAR_LAYOUT.map(it => {
            if (it === "|") return '<span class="drw-sep"></span>';
            if (it === "dspace") return cmdButton('data-a="dspace" data-vt="dspace"', ICON.dspace, "Space dimensions", "Space dimensions: put the selected view's dimensions in even rows round it, nearest first");
            if (typeof it !== "string") return `<div class="drw-dd">${cmdButton(`data-a="${it.menu}"`, it.icon, it.label, it.tip, true)}
            <div class="drw-menu" role="menu" hidden>${it.tools.map(k => annotButton(toolDef(k))).join("")}</div></div>`;
            const x = toolDef(it);
            return cmdButton(`${it === "dim" ? 'data-a="dim"' : `data-an="${it}"`} data-tool="${it}"`, AICON[it], x[1], x[2]);
          }).join("")}
        </div>
        <div class="drw-cg" role="group" data-cpane="sketch" aria-label="${esc(t("Sheet sketch"))}" hidden>
          ${SKETCH_TOOLS.map(k => { const x = toolDef(k); return cmdButton(`data-an="${k}" data-tool="${k}"`, AICON[k], x[1], x[2]); }).join("")}
        </div>
      </div>
      <div class="drw-cfoot"><div class="cm-tabs drw-ctabs" role="tablist" aria-label="${esc(t("Command tabs"))}">
        ${CMD_TABS.map(([k, label], i) => `<button role="tab" data-ctab="${k}" aria-selected="${i ? "false" : "true"}"${i ? ' tabindex="-1"' : ' class="on"'}>${esc(t(label))}</button>`).join("")}
      </div></div>
      <div class="drw-body">
        <aside class="drw-side" aria-label="${esc(t("Sheets and views"))}">
          <div class="drw-ptabs-row">
            <h2 class="drw-pal-h" id="drw-pt-views">${esc(t("View palette"))}</h2>
            <button class="drw-palfold" data-a="palfold" aria-expanded="true" aria-label="${esc(t("Fold the palette"))}" title="${esc(t("Fold the palette"))}">${CHEVRON}</button>
          </div>
          <div class="drw-pal" id="drw-pane-views" role="group" aria-labelledby="drw-pt-views">
            <p class="drw-pal-note">${esc(t("Drag a view onto the sheet, or click it and then click the sheet."))}</p>
            <div class="drw-pal-grid">${PALETTE.map(o => `<button class="drw-pt" draggable="true" data-orient="${o}" data-pal="${o}" title="${esc(t("Drag this view onto the sheet"))}"><svg viewBox="0 0 64 64" aria-hidden="true"><path d=""/></svg><span>${esc(t(ORIENT_NAMES[o]))}</span></button>`).join("")}</div>
          </div>
          <div class="drw-tree" role="tree" aria-label="${esc(t("Drawing tree"))}"></div>
          <div class="drw-props"></div>
        </aside>
        <div class="drw-canvas">
          <svg class="drw-svg" tabindex="0" role="img" aria-label="${esc(t("Drawing sheet. Drag a view to move it, Delete removes it, F fits the sheet, Esc cancels."))}" translate="no" xmlns="${SVGNS}"></svg>
          <div class="drw-confirm" hidden><button class="mc-ok" data-a="done" title="${esc(t("OK (Enter)"))}" aria-label="${esc(t("OK (Enter)"))}">✓</button><button class="mc-cancel" data-a="done" title="${esc(t("Cancel (Esc)"))}" aria-label="${esc(t("Cancel (Esc)"))}">✕</button></div>
          <div class="drw-tabs"></div>
        </div>
      </div>
      <div class="drw-status"><span class="drw-st-msg" role="status"></span><span class="drw-xy" translate="no" aria-hidden="true"></span></div>`;
    this.svg = this.el.querySelector(".drw-svg")!;
    // `build` runs again for every drawing opened or brought back from its tab, but `el` stays: its listeners go on once,
    // else each click ran twice after a trip to the model and back, and the menus opened and closed at once (drawings exam #29).
    const first = !this.bound;
    this.bound = true;
    if (first) {
      this.el.addEventListener("click", e => this.onClick(e));
      this.el.addEventListener("change", e => this.onInput(e as Event, true));
      this.el.addEventListener("input", e => this.onInput(e as Event, false));
      document.addEventListener("pointerdown", e => { if (!(e.target as HTMLElement).closest?.(".drw-dd, .drw-ctx")) this.closeMenus(); });
      // Right-click on a tree row: the row is selected, then its menu opens.
      this.el.addEventListener("contextmenu", e => {
        const r = (e.target as HTMLElement).closest?.<HTMLElement>(".drw-tree .drw-ti[data-sel], .drw-tree .drw-ti[data-sela]");
        if (!r) return;
        e.preventDefault();
        r.click();
        this.sheetMenu(e, null);
      });
      // Menus are fixed to the window (placeMenu), so they close when their button moves away under them.
      window.addEventListener("resize", () => this.closeMenus());
      this.el.addEventListener("scroll", e => { if ((e.target as HTMLElement).classList?.contains("drw-cmds")) this.closeMenus(); }, true);
      // Annotation tiles get the command bar's tooltips: name, shortcut and what to click.
      bindCommandTips(this.el, ".drw-cb");
      this.el.addEventListener("keydown", e => this.treeKey(e));
      this.el.addEventListener("pointerover", e => this.treeHover(e, false));
      this.el.addEventListener("pointerout", e => { const to = e.relatedTarget as Element | null; if ((e.target as Element).closest?.(".drw-tree") && !to?.closest?.(".drw-tree")) this.treeHover(e, true); });
    }
    this.svg.addEventListener("pointerdown", e => this.onDown(e));
    this.svg.addEventListener("pointermove", e => this.onMove(e));
    this.svg.addEventListener("pointerleave", () => {
      this.showXY(null);
      if ((this.hover || this.hoverA) && !this.drag && !this.adrag && !this.treeHov) { this.hover = null; this.hoverA = null; this.renderOverlay(); }
    });
    this.svg.addEventListener("pointerup", e => this.onUp(e));
    this.svg.addEventListener("dblclick", e => this.onDbl(e));
    this.svg.addEventListener("wheel", e => this.onWheel(e), { passive: false });
    this.svg.addEventListener("contextmenu", e => e.preventDefault());
    this.bindPalette(first);
    // The side panel resizes from its edge and keeps its width (FR-UI-002).
    const side = this.el.querySelector<HTMLElement>(".drw-side")!;
    side.after(makeGrip({ key: "drw-side", axis: "x", sign: 1, def: 280, min: 200, max: () => Math.min(640, window.innerWidth * 0.45), apply: px => { side.style.width = px == null ? "" : `${px}px`; }, label: "Resize the side panel" }));
    try { if (localStorage.getItem("mc:drwPalFold") === "1") this.foldPalette(true); } catch { /* storage off */ }
    try { this.showCmdTab(localStorage.getItem("mc:drwTab") ?? "layout"); } catch { this.showCmdTab("layout"); }
    new ResizeObserver(() => this.applyViewBox()).observe(this.svg);
    this.renderAll();
  }

  private closeMenus() {
    this.el.querySelectorAll<HTMLElement>(".drw-menu").forEach(m => { m.hidden = true; m.style.cssText = ""; m.previousElementSibling?.setAttribute("aria-expanded", "false"); });
  }

  /** Command bar menus are fixed to the window: the bar scrolls sideways (overflow-x), which would clip them at its bottom edge. */
  private placeMenu(b: HTMLElement, menu: HTMLElement) {
    const r = b.getBoundingClientRect(), gap = 4, room = innerHeight - r.bottom - gap - 8;
    menu.style.position = "fixed";
    menu.style.top = `${r.bottom + gap}px`;
    menu.style.maxHeight = `${Math.max(120, room)}px`;
    const w = menu.offsetWidth;
    const left = menu.classList.contains("right") ? r.right - w : r.left;
    menu.style.left = `${Math.max(8, Math.min(left, innerWidth - w - 8))}px`;
    menu.style.right = "auto";
  }

  private renderAll() {
    if (!this.store || !this.svg) return;
    // Undo of Add sheet (or redo of Delete sheet) removes the open sheet: edits wrote to sheets[sheetIdx] = undefined (drawings exam #28).
    if (this.sheetIdx >= this.doc.sheets.length) this.sheetIdx = this.doc.sheets.length - 1;
    if (this.sel && !findView(this.sheet, this.sel)) this.sel = null;
    this.renderSheet();
    // The tree and the properties sit in one scrolled side panel: typing in a field redraws both (title block fields), so the field keeps its focus and the panel its scroll.
    keepPlace(this.el.querySelector<HTMLElement>(".drw-side"), () => { this.renderTree(); this.renderProps0(); });
    this.renderTabs();
    this.renderStatus();
    const name = this.el.querySelector(".drw-name")!;
    name.textContent = `${this.fileName || `${this.doc.name}${DRAWING_EXT}`}${this.store.dirty ? " •" : ""}`;
    // A vault file's version, state and check-out sit in a chip of their own (as in the 3D window's header), so the name can be cut without hiding them.
    const chip = this.el.querySelector<HTMLElement>(".drw-vault")!;
    chip.hidden = !this.vault;
    chip.textContent = this.vault?.label ?? "";
    chip.title = this.vault ? this.vault.hint ?? this.vault.label : "";
    this.renderVaultBar();
    const u = this.el.querySelector<HTMLButtonElement>('[data-a="undo"]')!, r = this.el.querySelector<HTMLButtonElement>('[data-a="redo"]')!;
    u.disabled = !this.store.undoLabel; r.disabled = !this.store.redoLabel;
    u.title = this.store.undoLabel ? t("Undo {what} (Ctrl+Z)", { what: t(this.store.undoLabel) }) : t("Undo (Ctrl+Z)");
    r.title = this.store.redoLabel ? t("Redo {what} (Ctrl+Y)", { what: t(this.store.redoLabel) }) : t("Redo (Ctrl+Y)");
  }

  /** The annotation tool of the running command, for the tile shown pressed (same keys as `ANNOT_GROUPS`). */
  private activeTool(): string | null {
    const m = this.mode;
    if (m.kind === "dimset") return m.how;
    if (m.kind === "cline") return m.how === "mark" ? "cmark" : "cline";
    if (m.kind === "sk") return `sk${m.k}`;
    return isAnnotMode(m) ? m.kind : null;
  }

  private renderStatus() {
    const tool = this.activeTool();
    for (const b of this.el.querySelectorAll<HTMLElement>(".drw-cb[data-tool]")) { const on = b.dataset.tool === tool; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); }
    // A tool started from the keyboard (D) or a menu shows on its own tab, and a ▾ holding it lights up.
    for (const d of this.el.querySelectorAll<HTMLElement>(".drw-cmds [data-cpane] .drw-dd > .drw-cb")) d.classList.toggle("on", !!tool && !!d.nextElementSibling?.querySelector(`[data-an="${tool}"]`));
    if (tool && tool !== this.tabTool) { const pane = this.el.querySelector<HTMLElement>(`.drw-cmds [data-an="${tool}"], .drw-cmds [data-tool="${tool}"]`)?.closest<HTMLElement>("[data-cpane]"); if (pane?.hidden) this.showCmdTab(pane.dataset.cpane!); }
    this.tabTool = tool;
    const st = this.el.querySelector<HTMLElement>(".drw-status");
    if (!st || !this.store) return;
    const m = this.mode;
    let s = "";
    if (this.loading) s = t("Loading the model into the drawing kernel…");
    else if (this.aligner) s = t("Align: click other dimensions to put them on this one's line; Esc or a click on empty sheet ends it.");
    else if (this.painter) s = t("Format painter: click annotations of the same kind to give them this look; Esc or a click on empty sheet ends it.");
    else if (m.kind === "model" && m.cfg === FLAT_CONFIG) s = t("Click on the sheet to place the flat pattern view. Esc cancels.");
    else if (m.kind === "model") s = t("Click on the sheet to place the {orient} view. Esc cancels.", { orient: t(ORIENT_NAMES[m.orient]).toLowerCase() });
    else if (m.kind === "projected") s = m.parent ? t("Move the cursor around the view and click to place a projected view. Esc or ✓ ends.") : t("Click the view to project from.");
    else if (m.kind === "section" && !m.line && m.how === "aligned") s = t(!m.pts?.length ? "Click the end of the first leg on a view." : m.pts.length === 1 ? "Click the centre: the second leg turns about it into the first leg's plane." : "Click the end of the second leg.");
    else if (m.kind === "section" && !m.line && (m.how === "off" || m.how === "half")) s = !m.pts?.length ? t("Click the first point of the cutting line on a view.") : m.how === "half" ? (m.pts.length === 1 ? t("Click the centre: the cut stops there.") : t("Click where the step ends, square to the cut.")) : m.pts.length === 1 ? t("Click the end of the first cut.") : t("Click the next corner: legs run along or square to the first. Enter or a second click on the last point finishes.");
    else if (m.kind === "section") s = m.line ? t(this.sheet.projection === "first" ? "Move the cursor to the side the section looks towards and click to place it. Esc cancels." : "Move the cursor to the side the section looks from and click to place it. Esc cancels.") : m.how === "2p" ? (m.p1 ? t("Click the second point of the cutting line.") : t("Click the first point of the cutting line on a view.")) : t("Click on a view to place the cutting line. It snaps to circle centres, line ends and midpoints.");
    else if (m.kind === "detail" && m.prof && !m.r) s = (m.pts?.length ?? 0) < 3 ? t("Click the corners of the detail profile on a view.") : t("Click more corners; click the first corner or press Enter to close the profile.");
    else if (m.kind === "detail") s = m.r ? t("Click on the sheet to place the detail view. Esc cancels.") : m.c ? t("Move the cursor to size the circle and click.") : t("Click the centre of the detail circle on a view.");
    else if (m.kind === "crop") s = m.p1 ? t("Click the opposite corner of the crop rectangle.") : t("Click the first corner of the crop rectangle on the view.");
    else if (m.kind === "altpos") s = m.comp ? t("Click where that point of the component goes in its other position.") : t("Click an edge of the component to show in another position.");
    else if (m.kind === "brokenout") s = m.pts.length < 3 ? t("Click the corners of the area to cut away on the view.") : t("Click more corners; click the first corner or press Enter to cut.");
    else if (m.kind === "break") s = m.a != null ? t("Click where the break ends.") : t("Click where the break starts on the view.");
    else if (m.kind === "dim") s = !m.picks.length ? t("Click an edge, a circle or a point of a view. Esc ends.") : t("Click a second edge or point, or click where the dimension goes. Esc ends.");
    else if (m.kind === "dimset") s = !m.picks.length ? t("Click the base point: a corner or a circle centre.") : m.pend ? t("Click where the dimensions go.") : t("Click the next point. Enter or Esc ends.");
    else if (m.kind === "htable") s = m.origin ? t("Click where the hole table goes.") : t("Click the origin of the hole table on a view: a corner or a circle centre.");
    else if (m.kind === "btable") s = m.view ? t("Click where the bend table goes.") : t("Click a flat pattern view.");
    else if (m.kind === "wtable") s = m.view ? t("Click where the weld table goes.") : t("Click a view of the weldment.");
    else if (m.kind === "ctable") s = m.view ? t("Click where the cut list table goes.") : t("Click a view of the weldment.");
    else if (m.kind === "hole") s = m.e ? t("Click where the callout goes.") : t("Click the edge of a hole.");
    else if (m.kind === "cline") s = m.how === "mark" ? t("Click a round edge seen end-on: a circle or an arc. Esc ends.") : !m.picks.length ? t("Click a straight edge or a point (a circle's centre) of a view. Esc ends.") : t("Click a parallel edge, or a second point. Esc ends.");
    else if (m.kind === "sk") s = m.k === "circle" ? t(m.pts.length ? "Click a point on the circle." : "Click the centre of the circle.")
      : m.k === "rect" ? t(m.pts.length ? "Click the opposite corner." : "Click the first corner of the rectangle.")
      : m.k === "line" ? t(m.pts.length ? "Click the end of the line; the next line starts there. Double-click or Esc ends." : "Click the start of the line.")
      : t(m.pts.length < 2 ? "Click the points of the polyline." : "Click more points; click the first point to close it, or press Enter to end it.");
    else if (m.kind === "cloud") s = m.pts.length < 3 ? t("Click the corners of the area to mark with a revision cloud.") : t("Click more corners; click the first corner or press Enter to close the cloud.");
    else if (m.kind === "note") s = m.leader ? t("Click where the note goes.") : t("Click where the note goes, or first click an edge for a leader.");
    else if (m.kind === "dtarget") s = m.leader ? t("Click where the datum target frame goes.") : t("Click the target on an edge, or where the datum target frame goes.");
    else if (m.kind === "weld") s = m.leader ? t("Click where the weld symbol goes.") : t("Click the edge of the joint for the arrow, or where the weld symbol goes.");
    else if (m.kind === "gtol") s = m.leader ? t("Click where the tolerance frame goes.") : t("Click where the tolerance frame goes, a dimension, hole callout or note to attach it under, or first an edge for a leader.");
    else if (m.kind === "datum") s = m.ref || m.on ? t("Click where the datum letter goes.") : t("Click the edge of the datum feature, a dimension (feature of size) or a tolerance frame.");
    else if (m.kind === "balloon") s = m.ref ? t("Click where the balloon goes.") : t("Click an edge of a component.");
    else if (m.kind === "surf") s = m.ref || m.on ? t("Click on the edge to put the symbol there, or away from it for a leader.") : t("Click the edge of the surface, a dimension, or an empty place on the sheet.");
    else if (m.kind === "aux") s = m.line ? t("Move the cursor to the side of the edge and click to place the auxiliary view. Esc cancels.") : t("Click a straight edge of a view or a line drawn on it.");
    else if (this.stale) s = t("The model changed: the views are out of date. Updating…");
    else if (this.projecting.size && this.kernel.restarting) s = t("Freeing the drawing kernel's memory, then projecting… {n} to go", { n: this.projecting.size });
    else if (this.projecting.size) s = t("Projecting the views… {n} to go", { n: this.projecting.size });
    else if (!this.sheet.views.length) s = t("Drag a view from the View palette onto the sheet, or use Standard 3 views.");
    else if (this.selA) s = t("Drag the annotation to move it. Delete removes it, Esc deselects it.");
    else if (this.sel) s = t("Drag the view to move it; views lined up with it follow. Delete removes it, Esc deselects it.");
    else s = t("Drag a view to move it. Double-click the title block to fill it in.");
    st.querySelector(".drw-st-msg")!.textContent = s;
    st.classList.toggle("warn", this.stale && !this.loading);
    this.el.querySelector<HTMLElement>(".drw-confirm")!.hidden = m.kind === "none";
    this.el.classList.toggle("stale", this.stale || this.loading > 0);
  }

  // ---------- the sheet ----------

  /** The model's properties for a sheet (docs/model-properties.md), kept while nothing they depend on changes. */
  private modelMemo: { deps: unknown[]; values: PropMap } | null = null;
  private modelValues(sheet: Sheet, kg: number | null, material: string): PropMap {
    const src = this.doc.source, v = propViewOf(sheet);
    const deps: unknown[] = [src.kind !== "file" ? src.doc : src.name, v ? viewConfig(sheet, v) : "", kg, material, this.facts?.volume, this.info.density];
    if (this.modelMemo && this.modelMemo.deps.every((d, k) => d === deps[k])) return this.modelMemo.values;
    const values = modelProps(drawingSource(this.doc, sheet, { kg, material, volume: this.facts?.volume, density: this.info.density })).values;
    this.modelMemo = { deps, values };
    return values;
  }

  /** Which model view's part, assembly and configuration fill the title block (shown with two or more model views). */
  private propViewField(sh: Sheet): string {
    const models = sh.views.filter(v => !v.kind && !v.parent);
    if (models.length < 2) return "";
    const cur = propViewOf(sh)?.id;
    return `<label class="drw-f">${esc(t("Properties from view"))}<select data-s="propview" title="${esc(t("Title block fields and links to model properties read the part or configuration of this view."))}"><option value=""${sh.propView ? "" : " selected"} translate="no">${esc(t("First view ({name})", { name: models[0].name }))}</option>${models.slice(1).map(v => `<option value="${esc(v.id)}"${sh.propView === v.id && cur === v.id ? " selected" : ""} translate="no">${esc(v.name)}</option>`).join("")}</select></label>`;
  }

  /** The model's property names for the note panel's link list. */
  private modelPropNames(): string[] {
    const massKg = this.facts?.kg ?? null;
    return modelProps(drawingSource(this.doc, this.sheet, { kg: massKg, material: this.facts?.mats?.join(", ") || this.info.material || "", volume: this.facts?.volume, density: this.info.density })).names;
  }

  private fields(sheet: Sheet = this.sheet): Fields {
    const p = this.doc.props, i = this.info;
    const massKg = this.facts?.kg ?? (this.facts && i.density ? this.facts.volume * i.density * 1e-6 : null);
    const m = this.modelValues(sheet, massKg, this.facts?.mats?.join(", ") || i.material || "");
    const mf = (k: string) => fieldFromModel(k, m);
    return {
      title: p.title || mf("title") || i.title || this.doc.name, number: p.number || mf("number") || i.number || this.doc.name, revision: p.revision || mf("revision") || i.revision || "",
      material: p.material || mf("material"), mass: p.mass || mf("mass"),
      company: p.company || mf("company"), author: p.author || mf("author") || i.author || "", checked: p.checked || mf("checked"), approved: p.approved || mf("approved"), date: p.date || mf("date"),
      tcontrol: p.tcontrol || "", ncontrol: p.ncontrol || "", litera: p.litera || "",
      scale: scaleText(sheet.scale), sheet: `${this.doc.sheets.indexOf(sheet) + 1}/${this.doc.sheets.length}`,
      size: sheet.size === "custom" ? `${sheetSize(sheet).map(v => Math.round(v)).join("×")}` : sheet.size.replace("ANSI ", ""), units: "mm",
      model: m,
    };
  }

  private projFor(sheet: Sheet, v: DrawingView): Projection | undefined {
    const req = viewReq(sheet, v);
    const p = this.kernel.cache.get(req.key);
    if (!p && this.facts) {
      // Asked once: every render while it is on the way would otherwise add one more redraw when it lands.
      const ask = () => {
        if (this.projecting.has(req.key)) return;
        void this.track(req.key, this.kernel.request(req)).then(() => this.renderSheetSoon(), err => viewFailed(err));
      };
      // With previews on, the exact requests go after this render's previews (the worker answers in order).
      if (this.previewsOn()) void Promise.resolve().then(ask); else void ask();
    }
    return p;
  }

  /**
   * Exact projections no view of this drawing wants any more (a view deleted, or restyled while its lines were
   * on the way) are dropped, so later views do not wait behind them.
   */
  private dropGone(always = false) {
    if (!this.store || (!this.projecting.size && !always)) return;
    // The view palette's pictures are wanted too (they run behind the views).
    const want = new Set<string>([...PALETTE.map(o => dirKey(ORIENTS[o])), "palette:flat"]);
    for (const sh of this.store.doc.sheets) for (const v of sh.views) {
      want.add(viewReq(sh, v).key);
      const a = altReq(sh, v);
      if (a) want.add(a.key);
    }
    this.kernel.drop(k => want.has(k));
  }

  /** How many times a view was drawn from its quick preview (for the smoke test). */
  private previewsShown = 0;
  /** Exact projections asked for and not back yet, by key: the status line says they are coming. */
  private projecting = new Set<string>();

  private track<T>(key: string, p: Promise<T>): Promise<T> {
    if (!this.projecting.has(key)) {
      this.projecting.add(key);
      this.renderStatus();
      const done = () => { if (this.projecting.delete(key)) this.renderStatus(); };
      p.then(done, done);
    }
    return p;
  }

  /**
   * Slow models get quick previews first (FR-DRW-016): many edges, an exact view that took long, or a free-form
   * edge (a cross hole's rim on a shaft, a fillet run-out, text): the exact hidden-line removal can take seconds
   * on a view that looks along such a curve, even on a part of a dozen faces.
   */
  private previewsOn(): boolean {
    const f = this.facts;
    if (!f) return false;
    if (f.topo.edges.length >= PREVIEW_EDGES || this.kernel.slowest > PREVIEW_MS) return true;
    if (this.freeFor !== f) { this.freeFor = f; this.freeForm = f.topo.edges.some(e => e.t === "o"); }
    return this.freeForm;
  }
  private freeFor: unknown = null;
  private freeForm = false;

  /** A view's quick polygonal preview while its exact lines are on the way (a section's with its cut and hatching). */
  private previewFor(sheet: Sheet, v: DrawingView): Projection | undefined {
    const req = viewReq(sheet, v);
    if (!this.previewsOn() || this.kernel.cache.has(req.key)) return undefined;
    const have = this.kernel.previews.get(req.key);
    if (!have && !this.previewAsked.has(req.key)) {
      this.previewAsked.add(req.key);
      const done = () => { this.previewAsked.delete(req.key); };
      void this.kernel.preview(req).then(() => { done(); if (!this.kernel.cache.has(req.key)) this.renderSheetSoon(); }, done);
    }
    return have;
  }

  /** A view's alternate position lines, asked for when missing. */
  private altFor(sheet: Sheet, v: DrawingView): Projection | undefined {
    const req = altReq(sheet, v);
    if (!req) return undefined;
    const p = this.kernel.cache.get(req.key);
    if (!p && this.facts && !this.projecting.has(req.key)) void this.track(req.key, this.kernel.alt(req)).then(() => this.renderSheetSoon(), err => viewFailed(err));
    return p;
  }

  /** The lines each view was last drawn with (exact), and from which direction: shown while a restyle comes in. */
  private lastShown = new Map<string, { dir: string; proj: Projection }>();
  /** Previews asked for and not back yet (asked once, like `projecting`). */
  private previewAsked = new Set<string>();
  private sheetSoon = false;
  /** Sheet redraws so far (big assembly sheets once redrew 66 times while three views came in). */
  private sheetRenders = 0;

  /**
   * One redraw for everything that lands in the same moment: a big assembly sheet is megabytes of SVG,
   * and a redraw per arriving view (plus one per render that asked) kept the page busy for half a minute.
   */
  private renderSheetSoon() {
    if (this.sheetSoon) return;
    this.sheetSoon = true;
    queueMicrotask(() => { this.sheetSoon = false; if (this.store) this.renderSheet(); });
  }

  private renderSheet() {
    const sh = this.sheet, [W, H] = sheetSize(sh);
    this.placements.clear();
    this.annotHits = [];
    this.dangling.clear();
    let html = `<rect class="drw-paper" x="0" y="0" width="${W}" height="${H}"/><g class="drw-fmt">${svgBody(formatPrims(sh, this.fields(), s => t(s)), H)}</g>`;
    for (const v of sh.views) {
      // Until a restyled view's new lines land, its last ones stay up (drawn like a preview), not an empty box.
      const proj = this.projFor(sh, v), dir = JSON.stringify(viewReq(sh, v).view), last = this.lastShown.get(v.id);
      const pre = this.previewFor(sh, v) ?? (!proj && last?.dir === dir ? last.proj : undefined), shown = proj ?? pre;
      if (proj) this.lastShown.set(v.id, { dir, proj });
      const pl = placement(sh, v, shown, this.facts?.box ?? null);
      this.placements.set(v.id, pl);
      const r = viewRect(pl);
      let body = svgBody(viewBody(sh, v, shown, pl, (s, p) => t(s, p), undefined, this.altFor(sh, v)), H);
      const an = viewAnnots(sh, v, pl, this.ctx());
      body += `<g class="drw-annots">${svgBody(an.prims, H)}</g>`;
      for (const h of an.hits) this.annotHits.push({ ...h, view: v.id });
      for (const id of an.dangling) this.dangling.add(id);
      if (!proj) body += `<rect class="drw-pending" x="${r[0]}" y="${H - r[3]}" width="${r[2] - r[0]}" height="${r[3] - r[1]}"/>`;
      if (!proj && pre) this.previewsShown++;
      html += `<g class="drw-view${!proj && pre ? " drw-preview" : ""}" data-v="${v.id}">${body}</g>`;
    }
    const notes = sheetNotes(sh, (s, p) => t(s, p), this.ctx().dec, this.bom);
    html += `<g class="drw-notes">${svgBody(notes.prims, H)}</g>`;
    this.annotHits.push(...notes.hits);
    html += `<g class="drw-ovl"></g>`;
    this.svg.innerHTML = html;
    this.svg.style.fontFamily = FONT;
    this.renderOverlay();
    this.applyViewBox();
    this.sheetRenders++;
  }

  /** Selection and hover frames, and the live preview of a view being placed. */
  private renderOverlay() {
    const g = this.svg.querySelector(".drw-ovl");
    if (!g) return;
    const H = sheetSize(this.sheet)[1];
    let s = "";
    const frame = (id: string, cls: string) => {
      const pl = this.placements.get(id);
      if (!pl) return;
      const r = viewRect(pl), m = 3;
      s += `<rect class="${cls}" x="${r[0] - m}" y="${H - r[3] - m}" width="${r[2] - r[0] + 2 * m}" height="${r[3] - r[1] + 2 * m}"/>`;
    };
    if (this.hover && this.hover !== this.sel) frame(this.hover, "drw-hov");
    if (this.sel) frame(this.sel, "drw-sel");
    // Annotations whose edge is gone (FR-DRW-026), in the warning colour; on screen only.
    for (const h of this.annotHits) if (this.dangling.has(h.id)) s += `<rect class="drw-dangle" x="${h.box[0] - 0.6}" y="${H - h.box[3] - 0.6}" width="${h.box[2] - h.box[0] + 1.2}" height="${h.box[3] - h.box[1] + 1.2}"><title>${esc(t("Its model edge is gone: pick it again or delete it."))}</title></rect>`;
    if (this.hoverA && this.hoverA !== this.selA) for (const h of this.annotHits) if (h.id === this.hoverA) s += `<rect class="drw-hov" x="${h.box[0] - 1}" y="${H - h.box[3] - 1}" width="${h.box[2] - h.box[0] + 2}" height="${h.box[3] - h.box[1] + 2}"/>`;
    if (this.selA) for (const h of this.annotHits) if (h.id === this.selA) s += `<rect class="drw-sel" x="${h.box[0] - 1}" y="${H - h.box[3] - 1}" width="${h.box[2] - h.box[0] + 2}" height="${h.box[3] - h.box[1] + 2}"/>`;
    const pv = this.previewView();
    if (pv) {
      // A slow model's quick preview stands in until the exact lines come (a section being placed, FR-DRW-016).
      const proj = this.projFor(this.sheet, pv.view) ?? this.previewFor(this.sheet, pv.view);
      const pl = placement(this.sheetWith(pv.view), pv.view, proj, this.facts?.box ?? null);
      const r = viewRect(pl);
      s += `<g class="drw-preview">${proj ? svgBody(viewPrims(pv.view, proj, pl), H, "currentColor") : ""}<rect class="drw-pv-frame" x="${r[0] - 3}" y="${H - r[3] - 3}" width="${r[2] - r[0] + 6}" height="${r[3] - r[1] + 6}"/></g>`;
      if (pv.parent) {
        const pp = this.placements.get(pv.parent);
        if (pp) s += `<line class="drw-align" x1="${pp.x}" y1="${H - pp.y}" x2="${pl.x}" y2="${H - pl.y}"/>`;
      }
    }
    if (this.drag?.moved || this.mode.kind === "model") for (const [x1, y1, x2, y2] of this.guides) s += `<line class="drw-guide" x1="${x1}" y1="${H - y1}" x2="${x2}" y2="${H - y2}"/>`;
    s += this.modeMarks(H) + this.annotPreview(H);
    g.innerHTML = s;
  }

  /** The sheet with an extra (preview) view, so its direction and scale resolve. */
  private sheetWith(v: DrawingView): Sheet { return { ...this.sheet, views: [...this.sheet.views, v] }; }

  /** The view the current command would place at the cursor. */
  private previewView(): { view: DrawingView; parent?: string } | null {
    const m = this.mode;
    if (m.kind === "section" && m.parent && m.line && m.at) return { view: this.sideViewAt("section", m.parent, m.line, m.at, m.path, m.how === "aligned"), parent: m.parent };
    if (m.kind === "aux" && m.parent && m.line && m.at) return { view: this.sideViewAt("aux", m.parent, m.line, m.at), parent: m.parent };
    if (m.kind === "detail" && m.parent && m.c && m.r && m.at) {
      const par = findView(this.sheet, m.parent);
      return { view: { id: "_pv", name: "", kind: "detail", parent: m.parent, c: m.c, r: m.r, ...(m.outline ? { outline: m.outline } : {}), x: m.at[0], y: m.at[1], letter: nextLetter(this.doc.sheets), style: par?.style, tangent: par?.tangent } };
    }
    if (m.kind === "model" && m.at) return { view: { id: "_pv", name: "", orient: m.orient, dir: m.dir, x: m.at[0], y: m.at[1], style: m.orient === "iso" || m.orient === "current" ? "hlr" : "hlv", ...(m.cfg ? { config: m.cfg } : {}) } };
    if (m.kind === "projected" && m.parent && m.at) {
      const v = this.projectedAt(m.parent, m.at);
      return v ? { view: v, parent: m.parent } : null;
    }
    return null;
  }

  /** A projected view of `parentId` towards the cursor, lined up with it. */
  private projectedAt(parentId: string, at: [number, number]): DrawingView | null {
    const parent = findView(this.sheet, parentId), pp = this.placements.get(parentId);
    if (!parent || !pp) return null;
    const dx = at[0] - pp.x, dy = at[1] - pp.y;
    const r = viewRect(pp);
    if (Math.abs(dx) < (r[2] - r[0]) / 2 && Math.abs(dy) < (r[3] - r[1]) / 2) return null;
    const side = sideOf(dx, dy);
    const v: DrawingView = { id: "_pv", name: "", parent: parentId, side, x: at[0], y: at[1], style: side[0] && side[1] ? "hlr" : parent.style, tangent: parent.tangent };
    const ax = alignAxis(v);
    if (ax === "y") v.y = pp.y;
    if (ax === "x") v.x = pp.x;
    return v;
  }

  private applyViewBox() {
    if (!this.svg) return;
    const rc = this.svg.getBoundingClientRect();
    if (!rc.width || !rc.height) return;
    // Keep the aspect of the element: grow the box to fill it.
    const k = Math.max(this.vb.w / rc.width, this.vb.h / rc.height);
    const w = rc.width * k, h = rc.height * k;
    const cx = this.vb.x + this.vb.w / 2, cy = this.vb.y + this.vb.h / 2;
    this.vb = { x: cx - w / 2, y: cy - h / 2, w, h };
    this.svg.setAttribute("viewBox", `${this.vb.x} ${this.vb.y} ${this.vb.w} ${this.vb.h}`);
  }

  fit() {
    if (!this.store) return;
    const [W, H] = sheetSize(this.sheet), m = Math.max(W, H) * 0.03;
    this.vb = { x: -m, y: -m, w: W + 2 * m, h: H + 2 * m };
    this.applyViewBox();
    const rc = this.svg?.getBoundingClientRect();
    if (rc?.width) {
      const k = Math.max((W + 2 * m) / rc.width, (H + 2 * m) / rc.height);
      this.vb = { x: W / 2 - rc.width * k / 2, y: H / 2 - rc.height * k / 2, w: rc.width * k, h: rc.height * k };
      this.svg.setAttribute("viewBox", `${this.vb.x} ${this.vb.y} ${this.vb.w} ${this.vb.h}`);
    }
  }

  /** Sheet point (mm, y up) under a pointer event. */
  private sheetPt(e: { clientX: number; clientY: number }): [number, number] {
    const rc = this.svg.getBoundingClientRect();
    const x = this.vb.x + (e.clientX - rc.left) / rc.width * this.vb.w;
    const y = this.vb.y + (e.clientY - rc.top) / rc.height * this.vb.h;
    return [x, sheetSize(this.sheet)[1] - y];
  }

  private viewAt(p: [number, number]): string | null {
    const views = [...this.sheet.views].reverse();
    for (const v of views) {
      const pl = this.placements.get(v.id);
      if (!pl) continue;
      const r = viewRect(pl), m = 3;
      if (p[0] >= r[0] - m && p[0] <= r[2] + m && p[1] >= r[1] - m && p[1] <= r[3] + m) return v.id;
    }
    return null;
  }

  // ---------- pointer ----------

  private onDown(e: PointerEvent) {
    this.svg.focus({ preventScroll: true });
    if (e.button === 1 || e.button === 2) { this.startPan(e); return; }
    if (e.button !== 0) return;
    const p = this.sheetPt(e);
    const m = this.mode;
    if (m.kind === "model") { this.placeModel(m, p); return; }
    if (m.kind === "section" || m.kind === "detail" || m.kind === "aux") { this.kindClick(m, p); return; }
    if (m.kind === "crop" || m.kind === "break") { this.trimClick(m, p); return; }
    if (m.kind === "brokenout") { this.brokenClick(m, p); return; }
    if (m.kind === "altpos") { this.altClick(m, p); return; }
    if (isAnnotMode(m)) { this.annotClick(m, p); return; }
    if (m.kind === "projected") {
      if (!m.parent) { const id = this.viewAt(p); if (id) { m.parent = id; this.sel = id; m.at = p; this.renderStatus(); this.renderOverlay(); } return; }
      const v = this.projectedAt(m.parent, p);
      if (v) this.placeProjected(v); else { const id = this.viewAt(p); if (id) { m.parent = id; this.sel = id; this.renderOverlay(); } }
      return;
    }
    if (this.painter) { this.paintAt(p); return; }
    if (this.aligner) { this.alignAt(p); return; }
    const aid = this.annotAt(p);
    if (aid) {
      const a = this.annot(aid)!, pl = a.view ? this.placements.get(a.view) : undefined;
      this.sel = null; this.selA = aid;
      // A frame attached to a dimension, hole callout or note drags its host.
      const lead = this.gtolHost(a) ?? a;
      if (lead.pos) this.adrag = { id: lead.id, start: p, orig: [...lead.pos] as Pt, s: pl?.s ?? 1, moved: false };
      this.svg.setPointerCapture(e.pointerId);
      this.renderTree(); this.renderProps(); this.renderOverlay();
      return;
    }
    if (this.selA) { this.selA = null; this.renderProps(); }
    const id = this.viewAt(p);
    if (id) {
      this.sel = id;
      const orig = new Map<string, [number, number]>();
      for (const v of this.sheet.views) orig.set(v.id, [v.x, v.y]);
      this.drag = { id, start: p, orig, moved: false };
      this.svg.setPointerCapture(e.pointerId);
      this.renderTree();
      this.renderProps();
      this.renderOverlay();
    } else {
      if (this.sel) { this.sel = null; this.renderTree(); this.renderProps(); this.renderOverlay(); }
      this.startPan(e);
    }
  }

  private startPan(e: PointerEvent) {
    this.pan = { x: e.clientX, y: e.clientY, vb: { ...this.vb }, b: e.button };
    this.svg.setPointerCapture(e.pointerId);
    this.svg.classList.add("panning");
  }

  private onMove(e: PointerEvent) {
    if (this.pan) {
      const rc = this.svg.getBoundingClientRect(), k = this.pan.vb.w / rc.width;
      this.vb = { ...this.pan.vb, x: this.pan.vb.x - (e.clientX - this.pan.x) * k, y: this.pan.vb.y - (e.clientY - this.pan.y) * k };
      this.svg.setAttribute("viewBox", `${this.vb.x} ${this.vb.y} ${this.vb.w} ${this.vb.h}`);
      return;
    }
    const p = this.sheetPt(e);
    this.lastPt = p;
    if (this.adrag) {
      const d = this.adrag;
      if (!d.moved && Math.hypot(p[0] - d.start[0], p[1] - d.start[1]) < 0.5) return;
      d.moved = true;
      this.showXY(p);
      this.renderAnnotDrag(p);
      return;
    }
    if (this.drag) {
      const d = this.drag;
      if (!d.moved && Math.hypot(p[0] - d.start[0], p[1] - d.start[1]) < 1) return;
      d.moved = true;
      const moves = this.dragMoves(d.id, p[0] - d.start[0], p[1] - d.start[1], d.orig);
      for (const [id, [x, y]] of moves) {
        const g = this.svg.querySelector<SVGGElement>(`.drw-view[data-v="${id}"]`), o = d.orig.get(id)!;
        g?.setAttribute("transform", `translate(${x - o[0]} ${-(y - o[1])})`);
        const pl = this.placements.get(id);
        if (pl) { pl.x = x; pl.y = y; }
      }
      const c = moves.get(d.id);
      if (c) this.showXY(c, findView(this.sheet, d.id)?.name ?? "");
      this.renderOverlay();
      return;
    }
    const m = this.mode;
    if (m.kind === "model") { const s = this.infer(p, new Set()); m.at = s.p; this.guides = s.guides; this.renderOverlay(); return; }
    if (m.kind !== "none") { m.at = p; this.renderOverlay(); return; }
    this.showXY(p);
    // An annotation under the pointer is outlined like a view, so it is clear what a press would pick and drag.
    const ha = this.annotAt(p), h = ha ? null : this.viewAt(p);
    if (h !== this.hover || ha !== this.hoverA) { this.hover = h; this.hoverA = ha; this.renderOverlay(); }
    this.svg.style.cursor = h || (ha && this.annot(ha)?.pos) ? "move" : "";
  }

  /** The pointer's place on the sheet (mm from the lower left corner) at the right of the status bar, or a label. */
  private showXY(p: Pt | null, label = "") {
    const el = this.el.querySelector<HTMLElement>(".drw-xy");
    if (el) el.textContent = p ? `${label}${label ? " " : ""}X ${p[0].toFixed(1)}  Y ${p[1].toFixed(1)} mm` : "";
  }

  /** New centres of a dragged view and the views that follow it (FR-DRW-011). */
  private dragMoves(id: string, dx: number, dy: number, o: Map<string, [number, number]>): Map<string, [number, number]> {
    const sh = this.sheet, out = new Map<string, [number, number]>();
    const v = findView(sh, id)!;
    const ax = alignAxis(v);
    if (ax === "y") dy = 0;
    if (ax === "x") dx = 0;
    if (Array.isArray(ax)) { const k = dx * ax[0] + dy * ax[1]; dx = k * ax[0]; dy = k * ax[1]; }
    // A projected view stays on its side of the parent: across it, it would still be the same view (its side
    // and the projection type say which), now in the wrong place for first or third angle.
    const par = v.parent && !v.kind && v.side ? o.get(v.parent) : undefined;
    if (par && v.side) {
      const p0 = o.get(id)!, gap = 5;
      if (v.side[0]) { const rel = (p0[0] + dx - par[0]) * v.side[0]; if (rel < gap) dx += (gap - rel) * v.side[0]; }
      if (v.side[1]) { const rel = (p0[1] + dy - par[1]) * v.side[1]; if (rel < gap) dy += (gap - rel) * v.side[1]; }
    }
    const visit = (vid: string) => {
      const p = o.get(vid)!;
      out.set(vid, [p[0] + dx, p[1] + dy]);
      for (const c of sh.views) if (c.parent === vid && !c.free && !out.has(c.id)) visit(c.id);
    };
    visit(id);
    // A free view lines up with the others' centres when it comes close (inference lines, FR-UI-072).
    this.guides = [];
    if (!ax) {
      const p0 = o.get(id)!, s = this.infer([p0[0] + dx, p0[1] + dy], new Set(out.keys()));
      if (s.guides.length) { dx = s.p[0] - p0[0]; dy = s.p[1] - p0[1]; out.clear(); visit(id); this.guides = s.guides; }
    }
    return out;
  }

  /** Lines a point up with the centres of the views on the sheet (except `skip`) within a few pixels. */
  private guides: [number, number, number, number][] = [];
  private infer(p: [number, number], skip: Set<string>): { p: [number, number]; guides: [number, number, number, number][] } {
    const rc = this.svg.getBoundingClientRect();
    const tol = 6 * (rc.width ? this.vb.w / rc.width : 0.5);
    let bx: { d: number; x: number; y: number } | null = null, by: { d: number; x: number; y: number } | null = null;
    for (const [id, pl] of this.placements) {
      if (skip.has(id) || !findView(this.sheet, id)) continue;
      const dx = Math.abs(pl.x - p[0]), dy = Math.abs(pl.y - p[1]);
      if (dx < tol && (!bx || dx < bx.d)) bx = { d: dx, x: pl.x, y: pl.y };
      if (dy < tol && (!by || dy < by.d)) by = { d: dy, x: pl.x, y: pl.y };
    }
    const q: [number, number] = [bx ? bx.x : p[0], by ? by.y : p[1]];
    const guides: [number, number, number, number][] = [];
    if (bx) guides.push([bx.x, bx.y, q[0], q[1]]);
    if (by) guides.push([by.x, by.y, q[0], q[1]]);
    return { p: q, guides };
  }

  private onUp(e: PointerEvent) {
    if (this.pan) {
      const pan = this.pan;
      this.pan = null; this.svg.classList.remove("panning"); try { this.svg.releasePointerCapture(e.pointerId); } catch { /* gone */ }
      // A right click without a drag opens the menu of what is under the pointer, as in a CAD app's drawing.
      if (pan.b === 2 && Math.hypot(e.clientX - pan.x, e.clientY - pan.y) < 4 && this.mode.kind === "none" && !this.painter && !this.aligner) this.sheetMenu(e, this.sheetPt(e));
      return;
    }
    if (this.adrag) {
      const d = this.adrag;
      this.adrag = null;
      try { this.svg.releasePointerCapture(e.pointerId); } catch { /* gone */ }
      if (!d.moved) return;
      const p = this.sheetPt(e), np: Pt = [round(d.orig[0] + (p[0] - d.start[0]) / d.s), round(d.orig[1] + (p[1] - d.start[1]) / d.s)];
      // A free tolerance frame dropped on a dimension's, hole callout's or note's text attaches to it.
      const moved = this.annot(d.id), on = moved?.t === "gtol" && !moved.leader && !moved.dim ? this.hostAt(p, d.id) : null;
      if (on) {
        this.store!.change(hostStep(on), doc => { const a = (doc.sheets[this.sheetIdx].annots ?? []).find(x => x.id === d.id); if (a?.t === "gtol") { a.dim = on.id; if (on.view) a.view = on.view; else delete a.view; a.pos = [...on.pos] as Pt; } });
        toast(t(hostToast(on)));
        return;
      }
      this.store!.change("Move annotation", doc => { const a = (doc.sheets[this.sheetIdx].annots ?? []).find(x => x.id === d.id); if (a) a.pos = np; });
      return;
    }
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    try { this.svg.releasePointerCapture(e.pointerId); } catch { /* gone */ }
    if (!d.moved) return;
    const p = this.sheetPt(e);
    const moves = this.dragMoves(d.id, p[0] - d.start[0], p[1] - d.start[1], d.orig);
    this.store!.change("Move view", doc => {
      const sh = doc.sheets[this.sheetIdx];
      for (const v of sh.views) { const m = moves.get(v.id); if (m) { v.x = round(m[0]); v.y = round(m[1]); } }
    });
  }

  private onDbl(e: MouseEvent) {
    // A double-click ends a chain of lines (its second click added nothing: same point).
    if (this.mode.kind === "sk" && this.mode.k === "line") { this.mode = { kind: "none" }; this.renderStatus(); this.renderOverlay(); return; }
    const p = this.sheetPt(e);
    if (this.mode.kind === "none") {
      const aid = this.annotAt(p);
      if (this.editAnnotDlg(aid)) return;
      // Other annotations are edited in the panel: go to its first field.
      if (aid) { const f = this.el.querySelector<HTMLElement>(".drw-props textarea, .drw-props input:not([type=checkbox]):not([type=radio]), .drw-props select"); f?.focus(); (f as HTMLInputElement | null)?.select?.(); return; }
    }
    const f = fieldAt(this.sheet, p[0], p[1]);
    if (f) {
      this.sel = null;
      this.renderProps();
      const inp = this.el.querySelector<HTMLInputElement>(`[data-f="${f}"]`);
      inp?.focus();
      inp?.select();
    }
  }

  private onWheel(e: WheelEvent) {
    e.preventDefault();
    const rc = this.svg.getBoundingClientRect();
    const fx = (e.clientX - rc.left) / rc.width, fy = (e.clientY - rc.top) / rc.height;
    const k = Math.exp(e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015));
    const [W, H] = sheetSize(this.sheet);
    const w = Math.min(Math.max(this.vb.w * k, 5), Math.max(W, H) * 6), h = this.vb.h * w / this.vb.w;
    this.vb = { x: this.vb.x + (this.vb.w - w) * fx, y: this.vb.y + (this.vb.h - h) * fy, w, h };
    this.svg.setAttribute("viewBox", `${this.vb.x} ${this.vb.y} ${this.vb.w} ${this.vb.h}`);
  }

  // ---------- commands ----------

  private cancelMode() {
    if (this.mode.kind === "none") return;
    this.mode = { kind: "none" };
    this.renderOverlay();
    this.renderStatus();
  }

  private startModel(orient: Orient, cfg?: string) {
    if (!this.facts) { toast(t("The drawing's model is still loading.")); return; }
    let dir: ViewDir;
    if (orient === "current") {
      const c = this.host.currentView();
      if (!c) { toast(t("Open the 3D view of the model first."), true); return; }
      dir = c;
    } else dir = ORIENTS[orient];
    this.mode = { kind: "model", orient, dir, at: null, cfg };
    if (!cfg) void this.kernel.project(dir).then(() => this.renderOverlay(), () => {});
    else void this.kernel.config(cfg).then(() => this.renderOverlay(), err => { toast(t(String((err as Error).message ?? err)), true); this.cancelMode(); });
    this.renderStatus();
  }

  // ---------- view palette (FR-UI-072) ----------

  private palRun = 0;

  /**
   * Draws the palette's pictures: a view's exact lines when the drawing already has them, else its quick preview.
   * Seven exact projections per model kept the worker busy for as long as the views themselves take (20 s for a
   * disc with cross holes, minutes for an assembly) just for 64 px pictures; a placed view asks for its own lines.
   */
  private async renderPalette() {
    const run = ++this.palRun;
    // One at a time: a view placed meanwhile waits behind one picture at most.
    for (const o of PALETTE) {
      if (run !== this.palRun || !this.store) return;
      const view = ORIENTS[o], key = dirKey(view);
      let d = "";
      try { d = thumbPath(this.kernel.cache.get(key) ?? await this.kernel.preview({ view, key })); } catch { /* left blank */ }
      if (run === this.palRun) this.el.querySelector(`[data-pal="${o}"] path`)?.setAttribute("d", d);
    }
    if (run !== this.palRun) return;
    // A sheet metal part also offers its flat pattern (FR-FT-120).
    // The drawing may have closed while the thumbnails were drawn.
    if (run !== this.palRun || !this.store) return;
    const src = this.doc.source, sm = src.kind === "part" && src.doc.features.some(isSheetBase);
    let tile = this.el.querySelector<HTMLElement>('[data-pal="flat"]');
    if (!sm) { tile?.remove(); return; }
    if (!tile) {
      this.el.querySelector(".drw-pal-grid")!.insertAdjacentHTML("beforeend", `<button class="drw-pt" draggable="true" data-flatview="1" data-pal="flat" title="${esc(t("Drag this view onto the sheet"))}"><svg viewBox="0 0 64 64" aria-hidden="true"><path d=""/></svg><span>${esc(t("Flat pattern"))}</span></button>`);
      tile = this.el.querySelector<HTMLElement>('[data-pal="flat"]')!;
    }
    let d = "";
    try { d = thumbPath(await this.kernel.request({ view: ORIENTS.top, cfg: FLAT_CONFIG, key: "palette:flat" }, true)); } catch { /* left blank */ }
    if (run === this.palRun) tile.querySelector("path")?.setAttribute("d", d);
  }

  /** Dragging a palette view over the sheet previews it under the cursor; dropping places it. */
  private bindPalette(first: boolean) {
    this.el.querySelector(".drw-pal-grid")!.addEventListener("dragstart", e => {
      const b = (e.target as HTMLElement).closest<HTMLElement>("[data-pal]"), de = e as DragEvent;
      if (!b || !de.dataTransfer) return;
      if (!this.facts) { e.preventDefault(); toast(t("The drawing's model is still loading.")); return; }
      const flat = b.dataset.pal === "flat";
      this.palDragged = flat ? "top" : b.dataset.pal as Orient;
      de.dataTransfer.setData(PALETTE_MIME, b.dataset.pal!);
      de.dataTransfer.effectAllowed = "copy";
      this.cancelMode();
      this.mode = { kind: "model", orient: this.palDragged, dir: ORIENTS[this.palDragged as Exclude<Orient, "current">], at: null, cfg: flat ? FLAT_CONFIG : undefined };
      this.renderStatus();
    });
    if (first) this.el.addEventListener("dragend", () => {
      if (this.palDragged && this.mode.kind === "model" && this.mode.orient === this.palDragged) this.cancelMode();
      this.palDragged = null;
    });
    this.svg.addEventListener("dragover", e => {
      if (!this.palDragged || this.mode.kind !== "model") return;
      e.preventDefault();
      e.dataTransfer!.dropEffect = "copy";
      const s = this.infer(this.sheetPt(e), new Set());
      this.mode.at = s.p;
      this.guides = s.guides;
      this.renderOverlay();
    });
    this.svg.addEventListener("dragleave", () => { if (this.mode.kind === "model") { this.mode.at = null; this.renderOverlay(); } });
    this.svg.addEventListener("drop", e => {
      if (!this.palDragged || this.mode.kind !== "model") return;
      e.preventDefault();
      const m = this.mode;
      this.palDragged = null;
      this.placeModel(m, this.sheetPt(e));
      this.svg.focus({ preventScroll: true });
    });
  }

  private placeModel(m: Extract<Mode, { kind: "model" }>, p: [number, number]) {
    p = this.infer(p, new Set()).p;
    this.guides = [];
    const id = uid("v_");
    const n = this.nextViewNumber();
    this.store!.change("Model view", d => {
      d.sheets[this.sheetIdx].views.push({ id, name: `${t("Drawing View")}${n}`, orient: m.orient, dir: m.orient === "current" ? m.dir : undefined, x: round(p[0]), y: round(p[1]), style: m.orient === "iso" || m.orient === "current" || m.cfg === FLAT_CONFIG ? "hlr" : "hlv", ...(m.cfg ? { config: m.cfg } : {}) });
    });
    this.sel = id;
    // As in CAD apps, projected views come off the new view until Esc.
    this.mode = { kind: "projected", parent: id, at: p };
    this.renderAll();
  }

  private placeProjected(v: DrawingView) {
    const id = uid("v_"), n = this.nextViewNumber();
    this.store!.change("Projected view", d => {
      d.sheets[this.sheetIdx].views.push({ ...v, id, name: `${t("Drawing View")}${n}`, x: round(v.x), y: round(v.y) });
    });
  }

  private nextViewNumber() {
    let n = 1;
    const names = new Set(this.doc.sheets.flatMap(s => s.views.map(v => v.name)));
    while (names.has(`${t("Drawing View")}${n}`)) n++;
    return n;
  }

  private startProjected() {
    if (!this.facts) { toast(t("The drawing's model is still loading.")); return; }
    if (!this.sheet.views.length) { toast(t("Place a model view first."), true); return; }
    const parent = this.sel ?? (this.sheet.views.length === 1 ? this.sheet.views[0].id : null);
    this.mode = { kind: "projected", parent, at: null };
    // Warm the four side projections of the parent.
    if (parent) {
      const pv = findView(this.sheet, parent)!, pd = viewDir(this.sheet, pv);
      for (const side of [[1, 0], [-1, 0], [0, 1], [0, -1]] as [number, number][]) void this.kernel.project(projectedDir(pd, side, this.sheet.projection)).catch(() => {});
    }
    this.renderStatus();
  }

  // ---------- annotations: dimensions, hole callouts, notes (FR-DRW-020..023) ----------

  private ctx(sh: Sheet = this.sheet): AnnotCtx {
    const f = this.facts;
    if (this.store) { useStyle(this.doc.style); useProps(this.fields(sh) as unknown as Record<string, string>); }
    return { ...factsCtx(f), dec: lang() === "ru" ? "," : ".", label: (s, p) => t(s, p), bom: this.bomFor(sh), single: this.single, forView: v => { const c = viewConfig(sh, v), g = (c && this.kernel.configs.get(c)) || null, pr = this.kernel.cache.get(viewReq(sh, v).key); return pr?.cutEdges?.length ? factsCtx(withCut(g ?? f, pr)) : g ? factsCtx(g) : null; } };
  }

  /** The model facts a view draws on: its part configuration's (FR-DRW-010) once built, else the loaded model's. */
  /**
   * After the model changed, references whose edge lost its face names take the edge that is there now (same kind,
   * near where it was, clearly the nearest), as mates do. Not an undo step; a saved drawing stays saved.
   */
  private followModel() {
    if (!this.store || !this.facts) return;
    const [lo, hi] = this.facts.box, size = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
    let res: FollowResult = { found: [], changed: false };
    this.store.amend(d => {
      res = followRefs(d, (sh, v) => {
        // A view of another configuration is checked once that configuration is built.
        const c = viewConfig(sh, v);
        if (c && !this.kernel.configs.get(c)) return null;
        return this.factsOf(v.id, sh)?.topo ?? null;
      }, size);
    });
    if (!res.found.length) return;
    const names = [...new Set(res.found.map(f => t(ANNOT_KIND[f.t] ?? "Annotation")))].join(", ");
    toast(t("Annotations found their model edges again: {n} ({kinds})", { n: res.found.length, kinds: names }));
  }

  private factsOf(view: string, sh = this.sheet): ModelFacts | null {
    const v = findView(sh, view), c = v && viewConfig(sh, v), only = v && viewOnly(sh, v);
    // A section view also measures its cut faces' edges (FR-DRW-021).
    let base = (c && this.kernel.configs.get(c)) || this.facts;
    // Curves on a cylinder (a cross hole's rim on a shaft) stand in as that cylinder's circle in this view.
    if (base && v) { const tp = ringTopo(base.topo, projector(viewDir(sh, v)).n); if (tp !== base.topo) base = { ...base, topo: tp }; }
    const f = withCut(base, v ? this.kernel.cache.get(viewReq(sh, v).key) : null);
    return f && only ? { ...f, topo: topoOnly(f.topo, only) } : f;
  }

  private annot(id: string): Annot | undefined { return (this.sheet.annots ?? []).find(a => a.id === id); }

  /** The dimension, hole callout or note whose text (or attached frame) is under a sheet point. */
  private hostAt(p: Pt, skip?: string): DimAnnot | HoleAnnot | NoteAnnot | null {
    const m = 0.8;
    for (let i = this.annotHits.length - 1; i >= 0; i--) {
      const h = this.annotHits[i];
      if (h.ring || h.id === skip || p[0] < h.box[0] - m || p[0] > h.box[2] + m || p[1] < h.box[1] - m || p[1] > h.box[3] + m) continue;
      const a = this.annot(h.id), d = a?.t === "gtol" && a.dim ? this.annot(a.dim) : a;
      if (isGtolHost(d)) return d;
    }
    return null;
  }

  /** A dimension or tolerance frame (in a view) under a sheet point that a datum or surface finish symbol can sit on. */
  private holderAt(kind: "datum" | "surf", p: Pt): DimAnnot | GtolAnnot | null {
    const m = 0.8;
    for (let i = this.annotHits.length - 1; i >= 0; i--) {
      const h = this.annotHits[i];
      if (h.ring || p[0] < h.box[0] - m || p[0] > h.box[2] + m || p[1] < h.box[1] - m || p[1] > h.box[3] + m) continue;
      const a = this.annot(h.id);
      if (a && (a.view || a.t === "gtol") && canHold(kind, a)) return a;
    }
    return null;
  }

  /** The dimension, hole callout or note a tolerance frame is attached to, when it is still there. */
  private gtolHost(a: Annot | undefined): DimAnnot | HoleAnnot | NoteAnnot | null {
    if (a?.t !== "gtol" || !a.dim) return null;
    const d = this.annot(a.dim);
    return isGtolHost(d) && d.view === a.view ? d : null;
  }

  private annotAt(p: Pt): string | null {
    for (let i = this.annotHits.length - 1; i >= 0; i--) {
      const h = this.annotHits[i], m = 0.8;
      if (h.ring) { if (ringDist(h.ring, p[0], p[1], h.open) <= (h.band ?? 6) * 0.6 + m) return h.id; continue; }
      if (p[0] >= h.box[0] - m && p[0] <= h.box[2] + m && p[1] >= h.box[1] - m && p[1] <= h.box[3] + m) return h.id;
    }
    return null;
  }

  /** Redraws a dragged annotation at the cursor (the rest of the sheet stays). */
  private renderAnnotDrag(p: Pt) {
    const d = this.adrag!, a = this.annot(d.id);
    if (!a) return;
    const moved = { ...a, pos: [d.orig[0] + (p[0] - d.start[0]) / d.s, d.orig[1] + (p[1] - d.start[1]) / d.s] as Pt } as Annot;
    const sh = { ...this.sheet, annots: (this.sheet.annots ?? []).map(x => (x.id === d.id ? moved : x)) };
    const H = sheetSize(sh)[1];
    // Tolerance frames attached to a dragged dimension, hole callout or note go along.
    const along = (x: Annot) => x.id === d.id || (x.t === "gtol" && x.dim === d.id && isGtolHost(moved));
    let prims: Prim[] = [];
    if (moved.view) { const v = findView(sh, moved.view), pl = this.placements.get(moved.view); if (v && pl) prims = viewAnnots({ ...sh, annots: sh.annots.filter(along) }, v, pl, { ...this.ctx(), topo: this.ctx().topo && { ...this.ctx().topo!, cyls: [] } }).prims.filter(x => !AUTO_LAYERS.has(x.layer)); }
    else prims = sheetNotes({ ...sh, annots: sh.annots.filter(x => !x.view && along(x)) }, (s, p) => t(s, p), this.ctx().dec, this.bom).prims;
    const host = moved.view ? this.svg.querySelector(`.drw-view[data-v="${moved.view}"] .drw-annots`) : this.svg.querySelector(".drw-notes");
    if (!host) return;
    // Draw everything but the dragged one from the stored sheet, then the dragged one where it is now.
    let rest: Prim[];
    if (moved.view) { const v = findView(sh, moved.view)!, pl = this.placements.get(moved.view)!; rest = viewAnnots({ ...this.sheet, annots: (this.sheet.annots ?? []).filter(x => !along(x)) }, v, pl, this.ctx()).prims; }
    else rest = sheetNotes({ ...this.sheet, annots: (this.sheet.annots ?? []).filter(x => !along(x)) }, (s, p) => t(s, p), this.ctx().dec, this.bom).prims;
    host.innerHTML = svgBody(rest, H) + `<g class="drw-adrag">${svgBody(prims, H)}</g>`;
  }

  private startAnnot(kind: AnnotMode["kind"] | "cmark" | "skline" | "skrect" | "skcircle" | "skpoly", how: "chain" | "base" | "ord" = "chain") {
    const free = kind === "note" || kind === "gtol" || kind === "surf" || kind === "cloud" || kind === "weld" || kind === "dtarget" || kind.startsWith("sk");
    if (kind === "balloon" && this.facts && !this.bom && !this.cuts && !this.single) { toast(t("Balloons are for drawings of an assembly or of a weldment part."), true); return; }
    if (!free && !this.facts) { toast(t("The drawing's model is still loading.")); return; }
    if (!free && !this.sheet.views.length) { toast(t("Place a model view first."), true); return; }
    if (kind === "cloud") this.mode = { kind, view: null, pts: [], at: null };
    else if (kind === "skline" || kind === "skrect" || kind === "skcircle" || kind === "skpoly") this.mode = { kind: "sk", k: kind.slice(2) as SketchAnnot["k"], view: null, pts: [], at: null };
    else if (kind === "cline" || kind === "cmark") this.mode = { kind: "cline", how: kind === "cmark" ? "mark" : "line", view: null, picks: [], at: null };
    else if (kind === "dim") this.mode = { kind, view: null, picks: [], at: null };
    else if (kind === "dimset") this.mode = { kind, how, view: null, picks: [], axis: null, at: null };
    else if (kind === "hole") this.mode = { kind, view: null, e: null, at: null };
    else if (kind === "htable") this.mode = { kind, view: null, origin: null, holes: [], at: null };
    else if (kind === "btable" || kind === "wtable" || kind === "ctable") this.mode = { kind, view: null, at: null };
    else if (kind === "datum" || kind === "surf" || kind === "balloon") this.mode = { kind, view: null, ref: null, at: null };
    else if (kind === "dtarget") this.mode = { kind, view: null, leader: null, tp: null, at: null };
    else if (kind === "note" || kind === "gtol" || kind === "weld") this.mode = { kind, view: null, leader: null, at: null };
    this.sel = null; this.selA = null;
    this.renderStatus(); this.renderProps(); this.renderOverlay();
  }

  /** A leader or symbol pick (notes, datums, tolerances, surface, weld, datum target, balloon): like Smart dimension's, so on a
   *  side view a round part's lines can be picked: a circle seen edge-on (a disc's face) and a cylinder's outline. */
  private annotPick(viewId: string, p: Pt): Pick | null { return this.pickAt(viewId, p, undefined, false, true); }

  /** The reference a pick stands for: a cylinder outline keeps its side (`s`), so leaders end on the line clicked. */
  private pickRef(pk: Pick): GeoRef { return pk.side ? { ...edgeRef(pk.e, "e"), s: pk.side } : pk.ref; }

  /** The point, line or circle of a view's model under a sheet point (points first), within the snap distance. */
  private pickAt(viewId: string, p: Pt, only?: "circle", first = false, edgeOn = false): Pick | null {
    const v = findView(this.sheet, viewId), pl = this.placements.get(viewId), topo = this.factsOf(viewId)?.topo;
    if (!v || !pl || !topo) return null;
    const { P, n } = projector(viewDir(this.sheet, v));
    const tol = this.snapTol();
    const S = (q: [number, number, number]) => toSheet(pl, ...P(q));
    const inDetail = (q: Pt) => v.kind !== "detail" || (v.outline && v.outline.length >= 6 ? inPoly(v.outline, q[0], q[1]) : !v.c || !v.r || Math.hypot(q[0] - v.c[0], q[1] - v.c[1]) <= v.r);
    const endOn = (e: MEdge) => e.t === "c" && !!e.ax && Math.abs(Math.abs(e.ax[0] * n[0] + e.ax[1] * n[1] + e.ax[2] * n[2]) - 1) < 1e-6;
    // A straight edge on one round face alone is its seam: the view does not draw it, so it is no line or corner to pick
    // (on a side view it ran across a disc's or a hole's side and took the click from the line under it).
    const round = new Set([...topo.cyls.map(c => c.f), ...(topo.revs ?? []).map(q => q.f)].filter((f): f is string => !!f));
    const seam = (e: MEdge) => e.t === "l" && round.has(e.k);
    let best: Pick | null = null, bd = tol;
    if (!only) for (const e of topo.edges) {
      if (seam(e)) continue;
      // Ends of an edge seen end-on (a cylinder's seam) are not corners of the view.
      if (e.t !== "c") { const a = P(e.a), b = P(e.b); if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6) continue; }
      const cands: [Pick["ref"], [number, number, number]][] = e.t === "c" ? (endOn(e) && e.c ? [[edgeRef(e, "c"), e.c]] : []) : [[edgeRef(e, "a"), e.a], [edgeRef(e, "b"), e.b]];
      for (const [ref, q] of cands) {
        if (!inDetail(P(q))) continue;
        const d = Math.hypot(...(([x, y]) => [x - p[0], y - p[1]])(S(q)));
        if (d < bd) { bd = d; best = { kind: "pt", ref, e }; }
      }
    }
    // The centre of mass point (a view showing it) is picked like a corner; the reference follows the model.
    const com = v.com ? topo.com : undefined;
    if (!only && com && inDetail(P(com))) {
      const d = Math.hypot(...(([x, y]) => [x - p[0], y - p[1]])(S(com)));
      if (d < bd) { bd = d; best = { kind: "pt", ref: { pt: com, com: true }, e: { k: "@com", t: "l", a: com, b: com, m: com } }; }
    }
    // A circle right under the cursor beats a point that is not (a small hole's own centre, a nearby centre or line end), so
    // circles smaller than the snap radius can still be picked (exam bug 37).
    const pt = best, pd = bd;
    best = null; bd = tol;
    for (const e of topo.edges) {
      if (e.t === "l" && !only) {
        if (seam(e)) continue;
        const a = S(e.a), b = S(e.b), dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
        if (L2 < 1e-6) continue;
        const k = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2));
        const q: Pt = [a[0] + dx * k, a[1] + dy * k], d = Math.hypot(q[0] - p[0], q[1] - p[1]);
        // A straight edge wins a tie with an edge-on circle lying on it (a hole's rim on a plate's face line).
        if ((d < bd || (best?.seg && d < bd + 1e-6)) && inDetail(fromSheet(pl, q[0], q[1]))) { bd = d; best = { kind: "line", ref: edgeRef(e, "e"), e }; }
      } else if (edgeOn && !only && e.t === "c" && e.c && e.r && e.ax && Math.abs(e.ax[0] * n[0] + e.ax[1] * n[1] + e.ax[2] * n[2]) < 1e-6) {
        // A circle seen edge-on is a line across its axis: a CAD app picks it as one (a boss top, a shaft's end).
        const seg = edgeOnSeg(e, P);
        if (!seg) continue;
        const a = toSheet(pl, ...seg[0]), b = toSheet(pl, ...seg[1]), dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
        if (L2 < 1e-6) continue;
        const k = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2));
        const q: Pt = [a[0] + dx * k, a[1] + dy * k], d = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (d < bd - 1e-6 && inDetail(fromSheet(pl, q[0], q[1]))) { bd = d; best = { kind: "line", ref: edgeRef(e, "e"), e, seg }; }
      } else if (endOn(e) && e.c && e.r) {
        const c = S(e.c), R = e.r * pl.s, d = Math.abs(Math.hypot(p[0] - c[0], p[1] - c[1]) - R);
        // Arcs of one circle seen end-on lie on top of each other: on a tie the fuller one wins, so a whole circle gives a Ø (exam bug 36).
        const tie = best?.kind === "circle" && Math.abs(d - bd) < 1e-6 && (e.sp ?? 0) > (best.e.sp ?? 0) + 1e-6;
        if ((d < bd - 1e-6 || tie) && inDetail(fromSheet(pl, p[0], p[1]))) { bd = Math.min(bd, d); best = { kind: "circle", ref: edgeRef(e, "e"), e }; }
      }
    }
    // A cylinder seen from the side: either of its outline lines stands for the whole circle at its end, so a click
    // gives the diameter as a linear dimension (a hole's hidden lines, a shaft's or a disc's sides).
    // A section's cut edge on top of such a line stays itself: two cut walls give a linear dimension.
    for (const cy of topo.cyls) {
      const ax = cy.ax, dn = ax[0] * n[0] + ax[1] * n[1] + ax[2] * n[2];
      if (Math.abs(dn) > 1e-6 || cy.v1 - cy.v0 < 1e-9) continue;
      const tolr = 1e-6 * Math.max(1, cy.r);
      // The whole circle on this cylinder nearest the click along the axis.
      let ce: MEdge | null = null, cd = Infinity;
      const pm = fromSheet(pl, p[0], p[1]), o2 = P(cy.o), a2 = P(ax), a0 = P([0, 0, 0]), ad: Pt = [a2[0] - a0[0], a2[1] - a0[1]], along = (pm[0] - o2[0]) * ad[0] + (pm[1] - o2[1]) * ad[1];
      for (const e of topo.edges) {
        if (e.t !== "c" || !e.c || !e.r || !e.ax || Math.abs(e.r - cy.r) > tolr) continue;
        if (Math.abs(Math.abs(e.ax[0] * ax[0] + e.ax[1] * ax[1] + e.ax[2] * ax[2]) - 1) > 1e-6) continue;
        const dq = [e.c[0] - cy.o[0], e.c[1] - cy.o[1], e.c[2] - cy.o[2]], t = dq[0] * ax[0] + dq[1] * ax[1] + dq[2] * ax[2];
        if (Math.hypot(dq[0] - ax[0] * t, dq[1] - ax[1] * t, dq[2] - ax[2] * t) > tolr || !wholeCircle(e, topo)) continue;
        const dd = Math.abs(t - along);
        if (dd < cd) { cd = dd; ce = e; }
      }
      if (!ce) continue;
      for (const sgn of [1, -1] as const) {
        const seg = outlineSeg(o2, ad, cy.r, cy.v0, cy.v1, sgn);
        const a = toSheet(pl, ...seg[0]), b = toSheet(pl, ...seg[1]), dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
        if (L2 < 1e-6) continue;
        const k = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2));
        const q: Pt = [a[0] + dx * k, a[1] + dy * k], d = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (d < bd + (best?.kind === "line" && !best.e.k.endsWith("|§") && !best.seg ? 1e-6 : -1e-6) && inDetail(fromSheet(pl, q[0], q[1]))) { bd = d; best = { kind: "circle", ref: edgeRef(ce, "e"), e: ce, seg, side: sgn }; }
      }
    }
    // A cone seen from the side (a chamfer or a taper on a turned part): its outline lines are lines of their own (exam #50).
    for (const q of topo.revs ?? []) {
      if (only || q.k !== "cone" || q.r0 == null || q.r1 == null || !q.f || Math.abs(q.ax[0] * n[0] + q.ax[1] * n[1] + q.ax[2] * n[2]) > 1e-6) continue;
      const h = coneMid(q);
      for (const sgn of [1, -1] as const) {
        const seg = coneOutline(q.f, h, sgn, P, topo);
        if (!seg) continue;
        const a = toSheet(pl, ...seg[0]), b = toSheet(pl, ...seg[1]), dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
        if (L2 < 1e-6) continue;
        const k = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2));
        const qq: Pt = [a[0] + dx * k, a[1] + dy * k], d = Math.hypot(qq[0] - p[0], qq[1] - p[1]);
        if (d < bd - 1e-6 && inDetail(fromSheet(pl, qq[0], qq[1]))) { bd = d; best = { kind: "line", ref: { e: q.f, h, p: "e", s: sgn, rv: true }, e: { k: q.f, t: "l", a: h, b: h, m: h }, seg }; }
      }
    }
    // A first dimension pick on a circle takes the circle even when another edge ends on it there (a cross hole's
    // intersection curve on a shaft): a lone point makes no dimension.
    const onCircle = best?.kind === "circle" && bd < tol * 0.3;
    if (pt && !(onCircle && (pd > bd + tol * 0.3 || (first && pt.e !== best!.e && pt.e.t !== "c")))) return pt;
    return best;
  }

  /** The dimension the picks and the cursor make (FR-DRW-021), CAD app style: the cursor's side picks horizontal, vertical or aligned. */
  /**
   * Rapid dimension targets (gap list D3, a CAD app's rapid dimension): while a horizontal or vertical dimension
   * follows the cursor, small targets stand above and below (or left and right of) the view; with the cursor on one
   * the dimension goes to the next row on that side (`rapidRow`), so rows stay evenly spaced without dragging.
   */
  private rapidDim(vid: string, d: DimAnnot, at: Pt): { d: DimAnnot; targets: { side: string; c: Pt; w: number; h: number; on: boolean }[] } {
    const pl = this.placements.get(vid);
    const slots = pl ? rapidSlots(d) : [];
    if (!pl || !slots.length) return { d, targets: [] };
    const box = pl.box, others = (this.sheet.annots ?? []).filter((x): x is DimAnnot => x.t === "dim" && x.view === vid);
    const targets: { side: string; c: Pt; w: number; h: number; on: boolean }[] = [];
    let out = d;
    for (const sl of slots) {
      const q: [number, number] = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2];
      q[sl.a] = (sl.dir > 0 ? box[sl.a + 2] : box[sl.a]) + sl.dir * 5 / pl.s;
      const c = toSheet(pl, q[0], q[1]) as Pt;
      const w = sl.a === 1 ? 12 : 4, h = sl.a === 1 ? 4 : 12;
      const on = Math.abs(at[0] - c[0]) <= w / 2 + 0.5 && Math.abs(at[1] - c[1]) <= h / 2 + 0.5;
      targets.push({ side: sl.side, c, w, h, on });
      if (on) { const pos: [number, number] = [d.pos[0], d.pos[1]]; pos[sl.a] = round(rapidRow(others, box, pl.s, sl)); out = { ...d, pos }; }
    }
    return { d: out, targets };
  }

  private buildDim(viewId: string, picks: Pick[], at: Pt): DimAnnot | null {
    const pl = this.placements.get(viewId), v = findView(this.sheet, viewId);
    if (!pl || !v || !picks.length) return null;
    const { P } = projector(viewDir(this.sheet, v));
    const pos = fromSheet(pl, at[0], at[1]);
    const base = { id: "_pd", t: "dim" as const, view: viewId, pos: [round(pos[0]), round(pos[1])] as Pt };
    const [p0, p1] = picks;
    if (picks.length === 1) {
      if (p0.kind === "circle") return { ...base, k: wholeCircle(p0.e, this.factsOf(viewId)?.topo ?? null) ? "dia" : "rad", refs: [p0.ref] };
      if (p0.kind === "pt") return null;
    }
    // With another pick a cylinder's outline is the line it is (a CAD app: the distance between two outlines, exam #14).
    const lineRef = (pk: Pick): GeoRef | null => pk.kind === "line" ? pk.ref : pk.side ? { ...edgeRef(pk.e, "e"), s: pk.side } : null;
    const l0 = lineRef(p0), l1 = p1 ? lineRef(p1) : null;
    if (l0 && l1) {
      const d = (pk: Pick) => { const [a, b] = pk.seg ?? [P(pk.e.a), P(pk.e.b)]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; };
      const u = d(p0), w = d(p1!);
      const par = Math.abs(u[0] * w[1] - u[1] * w[0]) < 1e-6;
      // Not parallel: the angle between them, also between outlines and circles seen edge-on (exam #50: a chamfer's cone
      // outline and the end face give 45°, which the panel can show as 2 × 45°).
      return { ...base, k: par ? "al" : "ang", refs: [l0, l1] };
    }
    const asPoint = (pk: Pick): GeoRef => (pk.kind === "circle" ? edgeRef(pk.e, "c") : pk.ref);
    if (p1 && (l0 || l1)) return { ...base, k: "al", refs: [l0 ?? asPoint(p0), l1 ?? asPoint(p1)] };
    const refs = picks.length === 1 ? [p0.ref] : [asPoint(p0), asPoint(p1)];
    const g = dimGeo({ ...base, k: "al", refs }, P, this.factsOf(viewId)?.topo ?? null);
    if (!g) return null;
    const [a, b] = g.pts, x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
    const flatY = y1 - y0 < 1e-6, flatX = x1 - x0 < 1e-6;
    let k: DimAnnot["k"];
    if (flatY) k = "h";
    else if (flatX) k = "v";
    else if (pos[0] >= x0 && pos[0] <= x1 && (pos[1] > y1 || pos[1] < y0)) k = "h";
    else if (pos[1] >= y0 && pos[1] <= y1 && (pos[0] > x1 || pos[0] < x0)) k = "v";
    else k = "al";
    return { ...base, k, refs };
  }

  /** The holes a view shows end-on (inside a detail view's circle), as edge references for a hole table. */
  private viewHoleRefs(viewId: string): GeoRef[] {
    const v = findView(this.sheet, viewId);
    if (!v) return [];
    const { P, n } = projector(viewDir(this.sheet, v));
    const inDetail = (q: Pt) => v.kind !== "detail" || (v.outline && v.outline.length >= 6 ? inPoly(v.outline, q[0], q[1]) : !v.c || !v.r || Math.hypot(q[0] - v.c[0], q[1] - v.c[1]) <= v.r);
    return holeEdges(this.factsOf(viewId)?.topo ?? null, P, n, inDetail).map(e => edgeRef(e, "e"));
  }

  /** A point for chain, baseline and ordinate dimensions: a corner or a circle's centre (a line is no point). */
  private pointAt(viewId: string, p: Pt): GeoRef | null {
    const pk = this.pickAt(viewId, p);
    return !pk || pk.kind === "line" ? null : pk.kind === "circle" ? edgeRef(pk.e, "c") : pk.ref;
  }

  /** The dimensions one more point adds to a chain, baseline or ordinate set (FR-DRW-021), placed clear of the view:
   *  horizontal ones above it, vertical ones to its right, baseline ones stacked 7 mm apart. The axis comes from the first step. */
  private dimSetNext(m: Extract<AnnotMode, { kind: "dimset" }>, ref: GeoRef, at?: Pt): { dims: DimAnnot[]; axis: "h" | "v"; row: number } | null {
    const vid = m.view, v = vid ? findView(this.sheet, vid) : undefined, pl = vid ? this.placements.get(vid) : undefined, topo = (vid ? this.factsOf(vid) : this.facts)?.topo ?? null;
    if (!vid || !v || !pl || !m.picks.length) return null;
    const { P } = projector(viewDir(this.sheet, v));
    const pt = (r: GeoRef) => { const q = refPoint(r, topo); return q ? P(q) : null; };
    const q0 = pt(m.picks[0]), ql = pt(m.picks[m.picks.length - 1]), q = pt(ref);
    if (!q0 || !ql || !q || Math.hypot(q[0] - ql[0], q[1] - ql[1]) < 1e-6) return null;
    const [bx0, by0, bx1, by1] = pl.box, w: Pt | null = at ? fromSheet(pl, at[0], at[1]) : null;
    // The placement side decides the direction, as for Smart dimension: above or below the view horizontal, beside it vertical.
    const offY = !!w && (w[1] > by1 || w[1] < by0), offX = !!w && (w[0] > bx1 || w[0] < bx0);
    const axis = m.axis ?? (offY && !offX ? "h" : offX && !offY ? "v" : Math.abs(q[0] - q0[0]) >= Math.abs(q[1] - q0[1]) ? "h" : "v");
    const n = m.picks.length - 1, gap = 8 / pl.s, j = axis === "h" ? 1 : 0;
    // The row is where the placement click put it (a CAD app: the set goes where you click); before that it follows the pointer,
    // or sits clear of the view's dimensions above it / to its right. Baseline dimensions stack 7 mm further out, away from the view.
    const ks = axis === "h" ? ["h", "oh"] : ["v", "ov"], edge = axis === "h" ? by1 : bx1;
    const row = m.row ?? (w ? round(w[j]) : (this.sheet.annots ?? []).reduce((r, a) => a.t === "dim" && a.view === vid && ks.includes(a.k) && a.pos[j] > edge ? Math.max(r, round(a.pos[j] + 7 / pl.s)) : r, round(edge + gap)));
    const step = (row >= (axis === "h" ? (by0 + by1) / 2 : (bx0 + bx1) / 2) ? 7 : -7) / pl.s;
    const pos = (a: [number, number], b: [number, number], k: number): Pt => axis === "h" ? [round((a[0] + b[0]) / 2), round(row + k * step)] : [round(row + k * step), round((a[1] + b[1]) / 2)];
    const dim = (refs: GeoRef[], k: DimAnnot["k"], at: Pt): DimAnnot => ({ id: uid("a_"), t: "dim", view: vid, k, refs, pos: at });
    const dims: DimAnnot[] = [];
    if (m.how === "chain") dims.push(dim([m.picks[n], ref], axis, pos(ql, q, 0)));
    else if (m.how === "base") dims.push(dim([m.picks[0], ref], axis, pos(q0, q, n)));
    else {
      const k = axis === "h" ? "oh" : "ov", at = (w: [number, number]): Pt => axis === "h" ? [round(w[0]), row] : [row, round(w[1])];
      if (!n) dims.push(dim([m.picks[0], m.picks[0]], k, at(q0)));
      // A point level with one already in the set would print its value again on top of it.
      const same = m.picks.some(r => { const w = pt(r); return !!w && Math.abs(w[j ^ 1] - q[j ^ 1]) < 1e-6; });
      if (!same) dims.push(dim([m.picks[0], ref], k, at(q)));
    }
    return { dims, axis, row };
  }

  private annotClick(m: AnnotMode, p: Pt) {
    if (m.kind === "cloud") { this.cloudClick(m, p); return; }
    if (m.kind === "sk") { this.skClick(m, p); return; }
    if (m.kind === "cline") { this.clineClick(m, p); return; }
    const vid = m.view ?? this.viewAt(p);
    if (m.kind === "dim") {
      if (!vid) return;
      const pick = this.pickAt(vid, p, undefined, !m.picks.length, true);
      const same = (a: Pick, b: Pick) => JSON.stringify(a.ref) === JSON.stringify(b.ref) && a.side === b.side;
      if (!m.picks.length) { if (!pick) return; m.view = vid; m.picks = [pick]; }
      else if (pick && m.picks.length === 1 && !same(pick, m.picks[0]) && !(m.picks[0].kind === "circle" && pick.kind === "circle" && pick.e === m.picks[0].e && !(pick.side && m.picks[0].side))) m.picks.push(pick);
      else {
        const d0 = this.buildDim(m.view!, m.picks, p);
        if (!d0) return;
        const d = this.rapidDim(m.view!, d0, p).d;
        this.addAnnot({ ...d, id: uid("a_") }, "Dimension");
        m.picks = []; m.view = null;
      }
    } else if (m.kind === "htable") {
      if (!m.origin) {
        if (!vid) return;
        const ref = this.pointAt(vid, p);
        if (!ref) { toast(t("Click a point: a corner or a circle centre.")); return; }
        const holes = this.viewHoleRefs(vid);
        if (!holes.length) { toast(t("This view shows no holes end-on."), true); return; }
        m.view = vid; m.origin = ref; m.holes = holes;
        this.renderStatus();
      } else {
        const pl = this.placements.get(m.view!)!, pos = fromSheet(pl, p[0], p[1]);
        this.addAnnot({ id: uid("a_"), t: "htable", view: m.view!, origin: m.origin, holes: m.holes, pos: [round(pos[0]), round(pos[1])] }, "Hole table");
        this.mode = { kind: "none" };
      }
    } else if (m.kind === "btable") {
      if (!m.view) {
        if (!vid) return;
        if (!this.factsOf(vid)?.bends?.length) { toast(t("This view shows no bend lines. Click a flat pattern view."), true); return; }
        m.view = vid;
        this.renderStatus();
      } else {
        const pl = this.placements.get(m.view)!, pos = fromSheet(pl, p[0], p[1]);
        this.addAnnot({ id: uid("a_"), t: "btable", view: m.view, pos: [round(pos[0]), round(pos[1])] }, "Bend table");
        this.mode = { kind: "none" };
      }
    } else if (m.kind === "wtable") {
      if (!m.view) {
        if (!vid) return;
        if (!this.factsOf(vid)?.welds?.length) { toast(t("This view's model has no fillet beads. Click a view of a weldment part."), true); return; }
        m.view = vid;
        this.renderStatus();
      } else {
        const pl = this.placements.get(m.view)!, pos = fromSheet(pl, p[0], p[1]);
        this.addAnnot({ id: uid("a_"), t: "wtable", view: m.view, pos: [round(pos[0]), round(pos[1])] }, "Weld table");
        void this.tagBeads(m.view, true);
        this.mode = { kind: "none" };
      }
    } else if (m.kind === "ctable") {
      if (!m.view) {
        if (!vid) return;
        if (!this.factsOf(vid)?.cuts?.length) { toast(t("This view's model has no cut list. Click a view of a weldment part."), true); return; }
        m.view = vid;
        this.renderStatus();
      } else {
        const pl = this.placements.get(m.view)!, pos = fromSheet(pl, p[0], p[1]);
        this.addAnnot({ id: uid("a_"), t: "ctable", view: m.view, pos: [round(pos[0]), round(pos[1])] }, "Cut list table");
        this.mode = { kind: "none" };
      }
    } else if (m.kind === "dimset") {
      if (m.pend) {
        // The placement click: the set's row goes through it.
        const next = this.dimSetNext(m, m.pend, p);
        if (!next) return;
        m.axis = next.axis; m.row = next.row; m.picks.push(m.pend); m.pend = null;
        this.store!.change(m.how === "ord" ? "Ordinate dimension" : m.how === "base" ? "Baseline dimension" : "Chain dimension", d => { (d.sheets[this.sheetIdx].annots ??= []).push(...next.dims); });
        this.renderStatus();
        return;
      }
      if (!vid) return;
      const ref = this.pointAt(m.view ?? vid, p);
      if (!ref) { toast(t("Click a point: a corner or a circle centre.")); return; }
      if (!m.picks.length) { m.view = vid; m.picks = [ref]; this.renderStatus(); return; }
      if (m.row == null) { if (this.dimSetNext(m, ref)) { m.pend = ref; this.renderStatus(); } return; }
      const next = this.dimSetNext(m, ref);
      if (!next) return;
      m.axis = next.axis; m.picks.push(ref);
      this.store!.change(m.how === "ord" ? "Ordinate dimension" : m.how === "base" ? "Baseline dimension" : "Chain dimension", d => { (d.sheets[this.sheetIdx].annots ??= []).push(...next.dims); });
    } else if (m.kind === "hole") {
      if (!m.e) {
        if (!vid) return;
        const pick = this.pickAt(vid, p, "circle");
        if (!pick) { toast(t("Click the edge of a hole.")); return; }
        m.view = vid; m.e = pick.e; m.s = pick.side;
      } else {
        const pl = this.placements.get(m.view!)!, pos = fromSheet(pl, p[0], p[1]);
        const h: HoleAnnot = { id: uid("a_"), t: "hole", view: m.view!, ref: { ...edgeRef(m.e, "e"), ...(m.s ? { s: m.s } : {}) }, pos: [round(pos[0]), round(pos[1])] };
        // The callout is read from the hole, so it is placed at once; its dialog opens on a double-click or Edit….
        this.addAnnot(h, "Hole callout");
        this.mode = { kind: "none" };
      }
    } else if (m.kind === "dtarget") {
      if (!m.leader && vid && this.facts) {
        const pick = this.annotPick(vid, p);
        if (pick) { const pl = this.placements.get(vid)!; m.view = vid; m.leader = pick.kind === "pt" ? pick.ref : { ...this.pickRef(pick), p: "e" }; m.tp = fromSheet(pl, p[0], p[1]); this.renderStatus(); this.renderOverlay(); return; }
      }
      const view = m.view ?? vid ?? undefined, pl = view ? this.placements.get(view) : undefined;
      const pos: Pt = pl ? fromSheet(pl, p[0], p[1]) : p;
      this.addAnnot(this.dtargetOf(m, view, pos), "Datum target");
      this.mode = { kind: "none" };
    } else if (m.kind === "weld") {
      if (!m.leader && vid && this.facts) {
        const pick = this.annotPick(vid, p);
        if (pick) { m.view = vid; m.leader = pick.kind === "pt" ? pick.ref : { ...this.pickRef(pick), p: "e" }; this.renderStatus(); this.renderOverlay(); return; }
      }
      const view = m.view ?? vid ?? undefined, pl = view ? this.placements.get(view) : undefined;
      const pos: Pt = pl ? fromSheet(pl, p[0], p[1]) : p;
      const w: WeldAnnot = { id: uid("a_"), t: "weld", ...(view ? { view } : {}), pos: [round(pos[0]), round(pos[1])], ...(m.leader ? { leader: m.leader } : {}), arrow: { sym: "fillet", size: "a4" } };
      this.mode = { kind: "none" };
      setTimeout(() => void this.editWeldAnnot(w, true));
    } else if (m.kind === "gtol") {
      // A click on a dimension, hole callout or note attaches the frame under its text.
      const on = m.leader ? null : this.hostAt(p);
      if (on) {
        const round_ = on.t === "hole" || on.t === "dim" && (on.k === "dia" || on.k === "rad");
        const g: GtolAnnot = { id: uid("a_"), t: "gtol", ...(on.view ? { view: on.view } : {}), pos: [...on.pos] as Pt, dim: on.id, rows: [round_ ? { sym: "pos", tol: "0.1", dia: true, datums: ["A", "B"] } : on.t === "note" ? { sym: "flat", tol: "0.05", datums: [] } : { sym: "par", tol: "0.05", datums: ["A"] }] };
        this.mode = { kind: "none" };
        setTimeout(() => void this.editGtolAnnot(g, true));
        return;
      }
      if (!m.leader && vid && this.facts) {
        const pick = this.annotPick(vid, p);
        if (pick) { m.view = vid; m.circle = pick.kind === "circle"; m.leader = pick.kind === "pt" ? pick.ref : { ...this.pickRef(pick), p: "e" }; this.renderStatus(); this.renderOverlay(); return; }
      }
      const view = m.view ?? vid ?? undefined, pl = view ? this.placements.get(view) : undefined;
      const pos: Pt = pl ? fromSheet(pl, p[0], p[1]) : p;
      const row: GRow = m.circle ? { sym: "pos", tol: "0.1", dia: true, datums: ["A", "B"] } : { sym: m.leader ? "perp" : "flat", tol: "0.05", datums: m.leader ? ["A"] : [] };
      if (!m.leader) row.sym = "flat";
      const g: GtolAnnot = { id: uid("a_"), t: "gtol", ...(view ? { view } : {}), pos: [round(pos[0]), round(pos[1])], rows: [row], ...(m.leader ? { leader: m.leader } : {}) };
      this.mode = { kind: "none" };
      setTimeout(() => void this.editGtolAnnot(g, true));
    } else if (m.kind === "balloon") {
      if (!m.ref) {
        const pick = vid ? this.annotPick(vid, p) : null;
        const e = pick?.e;
        if (!e || !edgeItem(e.k, this.ctx())) { toast(t(this.bom ? "Click an edge of a component." : "Click an edge of a cut list body.")); return; }
        m.view = vid; m.ref = pick.kind === "pt" ? edgeRef(e, "e") : this.pickRef(pick);
        this.renderStatus(); this.renderOverlay(); return;
      }
      const pl = this.placements.get(m.view!)!, pos = fromSheet(pl, p[0], p[1]);
      this.addAnnot({ id: uid("a_"), t: "balloon", view: m.view!, ref: m.ref, pos: [round(pos[0]), round(pos[1])] }, "Balloon");
      m.ref = null; m.view = null;
    } else if (m.kind === "datum" || m.kind === "surf") {
      if (!m.ref && !m.on) {
        // On a dimension (a datum on a feature of size, a finish on its extension line) or a tolerance frame, like a CAD app.
        const h = this.holderAt(m.kind, p);
        if (h) { m.view = h.view ?? null; m.on = h.id; this.renderStatus(); this.renderOverlay(); return; }
        const pick = vid && this.facts ? this.annotPick(vid, p) : null;
        if (pick && pick.kind !== "pt") { m.view = vid; m.ref = this.pickRef(pick); this.renderStatus(); this.renderOverlay(); return; }
        if (m.kind === "datum") { toast(t("Click an edge of a view.")); return; }
        // A surface symbol on its own: on the view under the cursor, or on the sheet.
        const pl = vid ? this.placements.get(vid) : undefined, pos: Pt = pl ? fromSheet(pl, p[0], p[1]) : p;
        this.addAnnot({ id: uid("a_"), t: "surf", ...(vid ? { view: vid } : {}), pos: [round(pos[0]), round(pos[1])], proc: "removal", text: "Ra 3.2" }, "Surface finish");
        this.mode = { kind: "none" };
      } else {
        const pl = m.view ? this.placements.get(m.view) : undefined;
        if (!pl && !m.on) return;
        let q = p;
        if (m.kind === "surf" && m.ref) { const f = this.footAt(m.view!, m.ref, p); if (f && Math.hypot(f.at[0] - p[0], f.at[1] - p[1]) < this.snapTol() * 1.5) q = f.at; }
        const pos = pl ? fromSheet(pl, q[0], q[1]) : q, at: Pt = [round(pos[0]), round(pos[1])];
        const where = m.on ? { on: m.on } : { ref: m.ref! };
        if (m.kind === "datum") this.addAnnot({ id: uid("a_"), t: "datum", ...(m.view ? { view: m.view } : {}), ...where, pos: at, letter: this.nextDatum() }, "Datum feature");
        else this.addAnnot({ id: uid("a_"), t: "surf", view: m.view!, ...where, pos: at, proc: "removal", text: "Ra 3.2" }, "Surface finish");
        this.mode = { kind: "none" };
      }
    } else {
      if (!m.leader && vid) {
        const pick = this.annotPick(vid, p);
        if (pick) { m.view = vid; m.leader = pick.kind === "circle" && !pick.side ? edgeRef(pick.e, "c") : pick.kind === "pt" ? pick.ref : { ...this.pickRef(pick), p: "e" }; this.renderStatus(); this.renderOverlay(); return; }
      }
      // The note goes down at once and its text box takes the typing (several lines), like a CAD app; a browser
      // prompt took one line and covered the sheet (drawings exam #9).
      const view = m.view ?? vid ?? undefined, pl = view ? this.placements.get(view) : undefined;
      const pos: Pt = pl ? fromSheet(pl, p[0], p[1]) : p;
      this.addAnnot({ id: uid("a_"), t: "note", ...(view ? { view } : {}), pos: [round(pos[0]), round(pos[1])], text: t("Note"), ...(m.leader ? { leader: m.leader } : {}) }, "Note");
      this.mode = { kind: "none" };
      // After the pointer press has finished focusing the sheet.
      setTimeout(() => { const box = this.el.querySelector<HTMLTextAreaElement>("textarea[data-d=ntxt]"); if (box) { box.focus(); box.select(); } }, 0);
    }
    this.renderStatus();
    this.renderOverlay();
  }

  /** The centreline or centre mark the picks make, or null when they make none (lines not parallel, no round edge). */
  private buildCline(m: Extract<AnnotMode, { kind: "cline" }>, picks: Pick[]): CLineAnnot | null {
    const vid = m.view, pl = vid ? this.placements.get(vid) : undefined, v = vid ? findView(this.sheet, vid) : undefined;
    if (!vid || !pl || !v) return null;
    const asPoint = (pk: Pick): GeoRef => (pk.kind === "circle" ? edgeRef(pk.e, "c") : pk.ref);
    const a: CLineAnnot = m.how === "mark" ? { id: "_pcl", t: "cline", view: vid, k: "mark", refs: [picks[0].ref] }
      : { id: "_pcl", t: "cline", view: vid, k: "line", refs: picks[0].kind === "line" && picks[1].kind === "line" ? [picks[0].ref, picks[1].ref] : picks.map(asPoint) };
    return clineSegs(a, projector(viewDir(this.sheet, v)).P, this.factsOf(vid)?.topo ?? null, pl) ? a : null;
  }

  /** A centreline pick: like Smart dimension's, so a cylinder's outline (a hole's hidden lines) and a circle seen edge-on are lines. */
  private clinePick(vid: string, p: Pt, how: "line" | "mark"): Pick | null {
    if (how === "mark") return this.pickAt(vid, p, "circle");
    const pk = this.pickAt(vid, p, undefined, false, true);
    return pk?.kind === "circle" && pk.side ? { ...pk, kind: "line", ref: { ...edgeRef(pk.e, "e"), s: pk.side } } : pk;
  }

  private clineClick(m: Extract<AnnotMode, { kind: "cline" }>, p: Pt) {
    const vid = m.view ?? this.viewAt(p);
    if (!vid) return;
    const pick = this.clinePick(vid, p, m.how);
    if (!pick) { toast(t(m.how === "mark" ? "Click a round edge seen end-on: a circle or an arc. Esc ends." : "Click a straight edge or a point (a circle's centre) of a view. Esc ends.")); return; }
    m.view = vid;
    if (m.how === "mark" || m.picks.length) {
      const first = m.picks[0];
      if (first && JSON.stringify(first.ref) === JSON.stringify(pick.ref)) return;
      if (first && (first.kind === "line") !== (pick.kind === "line")) { toast(t("Pick two parallel edges, or two points.")); return; }
      const a = this.buildCline(m, m.how === "mark" ? [pick] : [first, pick]);
      if (!a) { toast(t(m.how === "mark" ? "Click a round edge seen end-on: a circle or an arc. Esc ends." : "Pick two parallel edges, or two points.")); return; }
      this.addAnnot({ ...a, id: uid("a_") }, m.how === "mark" ? "Center mark" : "Centerline");
      m.picks = []; m.view = null;
    } else m.picks = [pick];
    this.renderStatus(); this.renderOverlay();
  }

  /** Where a sketch click lands: a model point of a view nearby, else horizontal/vertical to the last point. */
  private skPoint(m: Extract<AnnotMode, { kind: "sk" }>, p: Pt): { p: Pt; snap: boolean; hv: "h" | "v" | null } {
    const vid = this.viewAt(p);
    if (vid && this.facts) {
      const ref = this.pointAt(vid, p), pl = this.placements.get(vid), v = findView(this.sheet, vid), topo = this.factsOf(vid)?.topo ?? null;
      const q = ref && pl && v ? refPoint(ref, topo) : null;
      if (q && pl && v) { const { P } = projector(viewDir(this.sheet, v)); const s = toSheet(pl, ...P(q)); return { p: [round(s[0]), round(s[1])], snap: true, hv: null }; }
    }
    const prev = m.k === "circle" ? undefined : m.pts[m.pts.length - 1];
    const o = orthoSnap(prev, p);
    return { p: [round(o.p[0]), round(o.p[1])], snap: false, hv: o.hv };
  }

  /** The sketch entity the mode would make with `extra` as its last point. */
  private skOf(m: Extract<AnnotMode, { kind: "sk" }>, pts: Pt[], closed = false): SketchAnnot {
    const [x0, y0] = pts[0];
    return { id: uid("a_"), t: "sk", k: m.k, pos: [x0, y0], pts: pts.slice(m.k === "poly" ? 0 : 1).flatMap(([x, y]) => [round(x - x0), round(y - y0)]), ...(closed ? { closed: true } : {}) };
  }

  private skClick(m: Extract<AnnotMode, { kind: "sk" }>, raw: Pt) {
    const { p } = this.skPoint(m, raw), f = m.pts[0];
    if (m.k === "poly" && f && m.pts.length >= 2 && Math.hypot(f[0] - p[0], f[1] - p[1]) < this.snapTol()) { this.finishSk(m, true); return; }
    const last = m.pts[m.pts.length - 1];
    if (last && Math.hypot(last[0] - p[0], last[1] - p[1]) < 1e-6) return;
    m.pts.push(p);
    if (m.k !== "poly" && m.pts.length === 2) {
      // As in CAD apps the tool stays on: a line chains on from its end, a rectangle or circle starts afresh. Esc (or a double-click) ends.
      const names = { line: "Line", rect: "Rectangle", circle: "Circle" } as const;
      this.addAnnot(this.skOf(m, m.pts), names[m.k]);
      this.mode = { ...m, pts: m.k === "line" ? [p] : [] };
      this.renderStatus(); this.renderOverlay();
      return;
    }
    this.renderStatus(); this.renderOverlay();
  }

  private finishSk(m: Extract<AnnotMode, { kind: "sk" }>, closed = false) {
    if (m.pts.length < 2) { this.cancelMode(); return; }
    const names = { line: "Line", rect: "Rectangle", circle: "Circle", poly: "Polyline" } as const;
    this.addAnnot(this.skOf(m, m.pts, closed), names[m.k]);
    this.mode = { kind: "none" };
    this.renderStatus(); this.renderOverlay();
  }

  /** A corner of a revision cloud; clicking the first corner again (3+ corners) closes it. */
  private cloudClick(m: Extract<AnnotMode, { kind: "cloud" }>, p: Pt) {
    const f = m.pts[0];
    if (f && m.pts.length >= 3 && Math.hypot(f[0] - p[0], f[1] - p[1]) < this.snapTol()) { this.finishCloud(m); return; }
    m.pts.push([round(p[0]), round(p[1])]);
    this.renderStatus(); this.renderOverlay();
  }

  private finishCloud(m: Extract<AnnotMode, { kind: "cloud" }>) {
    if (m.pts.length < 3) { toast(t("Click at least three corners that enclose an area.")); return; }
    const [x0, y0] = m.pts[0], rev = (this.sheet.annots ?? []).find(a => a.t === "table" && a.kind === "rev") as TableAnnot | undefined;
    const last = rev?.rows.length ? rev.rows[rev.rows.length - 1][0] : "";
    this.addAnnot({ id: uid("a_"), t: "cloud", pos: [x0, y0], pts: m.pts.flatMap(([x, y]) => [round(x - x0), round(y - y0)]), ...(last ? { rev: last } : {}) }, "Revision cloud");
    this.mode = { kind: "none" };
    this.renderStatus(); this.renderOverlay();
  }

  /** The geometric tolerance dialog (FR-DRW-023): on a frame just placed (added on OK) or an existing one. */
  private async editGtolAnnot(a: GtolAnnot, isNew = false) {
    const r = await editGtol(a, this.ctx().dec, isNew);
    this.renderStatus(); this.renderOverlay();
    if (!r || !this.store) return;
    if (isNew) { this.addAnnot(r, "Geometric tolerance"); return; }
    this.selA = a.id;
    this.setAnnot("Geometric tolerance", x => { if (x.t !== "gtol") return; x.rows = r.rows; for (const k of ["above", "below", "between", "around"] as const) { if (r[k] === undefined) delete x[k]; else (x as unknown as Record<string, unknown>)[k] = r[k]; } });
  }

  /** The hole callout dialog (FR-DRW-022). */
  private async editHoleAnnot(a: HoleAnnot, isNew = false) {
    const e = refEdge(a.ref, this.factsOf(a.view)?.topo ?? null), ctx = this.ctx();
    const r = await editHole(a, count => e ? holeText(e, ctx, count) : [], t("THRU"));
    this.renderStatus(); this.renderOverlay();
    if (!r || !this.store) return;
    const put = (x: HoleAnnot) => { for (const k of ["txt", "count", "below"] as const) { if (r[k] === undefined) delete x[k]; else (x as unknown as Record<string, unknown>)[k] = r[k]; } };
    if (isNew) { put(a); this.addAnnot(a, "Hole callout"); return; }
    this.selA = a.id;
    this.setAnnot("Hole callout", x => { if (x.t === "hole") put(x); });
  }

  /** The weld symbol dialog (ISO 2553). */
  private async editWeldAnnot(a: WeldAnnot, isNew = false) {
    const r = await editWeld(a, isNew);
    this.renderStatus(); this.renderOverlay();
    if (!r || !this.store) return;
    if (isNew) { this.addAnnot(r, "Weld symbol"); return; }
    this.selA = a.id;
    this.setAnnot("Weld symbol", x => { if (x.t !== "weld") return; for (const k of ["arrow", "other", "around", "field", "tail"] as const) { if (r[k] === undefined) delete x[k]; else (x as unknown as Record<string, unknown>)[k] = r[k]; } });
  }

  /** F2: the name box of the selected view, else of the sheet. */
  private renameSel() {
    if (this.selA) return;
    this.renderProps();
    const f = this.el.querySelector<HTMLInputElement>(this.sel ? '.drw-props input[data-v="name"]' : '.drw-props input[data-s="name"]');
    f?.focus(); f?.select();
  }

  /** Edits the selected annotation: its dialog, else the first box of its panel. */
  private editSelA() {
    if (!this.selA || this.editAnnotDlg(this.selA)) return;
    const f = this.el.querySelector<HTMLElement>(".drw-props textarea, .drw-props input:not([type=checkbox]):not([type=radio]), .drw-props select");
    f?.focus(); (f as HTMLInputElement | null)?.select?.();
  }

  /** The right-click menu: of the annotation or view under the pointer (selected first), else of the sheet; `p` null =
   *  the tree's selection. */
  private sheetMenu(e: MouseEvent, p: Pt | null) {
    this.closeMenus();
    if (p) {
      const aid = this.annotAt(p), vid = aid ? null : this.viewAt(p);
      if (aid !== this.selA || vid !== this.sel) { this.selA = aid; this.sel = vid; this.renderTree(); this.renderProps(); this.renderOverlay(); }
      this.lastPt = p;
    }
    const items: [string, () => void][] = [];
    if (this.selA) {
      const a = this.annot(this.selA);
      items.push([t("Edit annotation"), () => this.editSelA()]);
      if (a && "pos" in a && a.pos) items.push([t("Copy"), () => this.copyAnnot()]);
      items.push([t("Delete"), () => this.deleteAnnot()]);
    } else if (this.sel) {
      items.push([t("Rename"), () => this.renameSel()]);
      items.push([t("Delete view"), () => void this.deleteSel()]);
    } else {
      if (clipAnnot) items.push([t("Paste"), () => this.pasteAnnot()]);
      items.push([t("Rename"), () => this.renameSel()]);
      items.push([t("Add sheet"), () => this.el.querySelector<HTMLElement>('.drw-addsheet[data-a="addsheet"]')?.click()]);
      items.push([t("Zoom to fit"), () => this.fit()]);
    }
    let m = this.el.querySelector<HTMLElement>(".drw-ctx");
    if (!m) { m = document.createElement("div"); m.className = "drw-menu drw-ctx"; m.setAttribute("role", "menu"); this.el.append(m); }
    m.innerHTML = items.map(([l], i) => `<button role="menuitem" data-ctx="${i}">${menuIcon(l)}<span>${esc(l)}</span></button>`).join("");
    m.querySelectorAll<HTMLButtonElement>("[data-ctx]").forEach(b => b.addEventListener("click", () => { this.closeMenus(); items[+b.dataset.ctx!][1](); }));
    m.hidden = false;
    m.style.position = "fixed";
    m.style.left = `${Math.max(8, Math.min(e.clientX, innerWidth - m.offsetWidth - 8))}px`;
    m.style.top = `${Math.max(8, Math.min(e.clientY, innerHeight - m.offsetHeight - 8))}px`;
    m.querySelector<HTMLElement>("button")?.focus();
  }

  /** Opens the dialog of an annotation that has one. */
  private editAnnotDlg(id: string | null): boolean {
    const a = id ? this.annot(id) : null;
    if (a?.t === "gtol") void this.editGtolAnnot(a);
    else if (a?.t === "hole") void this.editHoleAnnot(a);
    else if (a?.t === "weld") void this.editWeldAnnot(a);
    else return false;
    return true;
  }

  /** The sheet point the pointer was last over (Ctrl+V pastes there). */
  private lastPt: Pt | null = null;

  /** Ctrl+C: the selected annotation, as a CAD app copies a note or a frame. */
  private copyAnnot() {
    const a = this.selA ? this.annot(this.selA) : undefined;
    if (!a || !("pos" in a) || !a.pos) { toast(t("This annotation cannot be copied.")); return; }
    const pl = a.view ? this.placements.get(a.view) : undefined;
    clipAnnot = { a: JSON.parse(JSON.stringify(a)) as Annot, at: pl ? toSheet(pl, a.pos[0], a.pos[1]) : [...a.pos] as Pt, drawing: this.doc.id };
    toast(t("Copied. Ctrl+V pastes it at the pointer."));
  }

  /** Ctrl+V: a copy of the copied annotation where the pointer is (else beside the original), in the same view when it is on
   *  this sheet; one tied to model edges needs that view, a free one (note, frame, table, cloud, sketch) may go anywhere. */
  private pasteAnnot() {
    if (!clipAnnot || !this.store) return;
    const a = JSON.parse(JSON.stringify(clipAnnot.a)) as Annot & { pos: Pt };
    const q: Pt = this.lastPt ?? [clipAnnot.at[0] + 10, clipAnnot.at[1] - 10];
    const sameDoc = clipAnnot.drawing === this.doc.id;
    const pl = a.view && sameDoc ? this.placements.get(a.view) : undefined;
    const tied = (a.t === "dim" || a.t === "hole" || a.t === "datum" || a.t === "balloon" || a.t === "htable" || a.t === "btable" || a.t === "wtable" || a.t === "ctable"
      || ((a.t === "note" || a.t === "gtol" || a.t === "weld" || a.t === "dtarget") && !!a.leader) || (a.t === "surf" && (!!a.ref || !!a.on)));
    if (a.view && !pl) {
      if (tied) { toast(t("Paste it on the sheet that has its view: it is tied to the model."), true); return; }
      delete (a as { view?: string }).view;
    }
    if (a.t === "gtol" && a.dim) delete a.dim;
    if ((a.t === "datum" || a.t === "surf") && a.on && !this.annot(a.on)) { toast(t("Paste it on the sheet that has its view: it is tied to the model."), true); return; }
    a.pos = pl ? fromSheet(pl, q[0], q[1]) : q;
    a.pos = [round(a.pos[0]), round(a.pos[1])];
    a.id = uid("a_");
    if (a.t === "datum") a.letter = this.nextDatum();
    this.addAnnot(a, "Paste annotation");
    this.selA = a.id;
    this.renderAll();
  }

  private addAnnot(a: Annot, label: string) {
    this.store!.change(label, d => { const S = d.sheets[this.sheetIdx]; (S.annots ??= []).push(a); });
    if (a.t !== "dim") { this.selA = a.id; this.renderProps(); }
  }

  /** The next datum letter not used on any sheet (I, O, Q skipped). */
  /** A new datum target from the mode: the letter used last on a datum or target (else the next free one), numbered on. */
  private dtargetOf(m: Extract<AnnotMode, { kind: "dtarget" }>, view: string | undefined, pos: Pt): DatumTargetAnnot {
    const all = this.doc.sheets.flatMap(s => s.annots ?? []);
    let letter = "";
    for (const a of all) if (a.t === "datum") letter = a.letter; else if (a.t === "dtarget") letter = /^[A-Z]+/.exec(a.label)?.[0] ?? letter;
    if (!letter) letter = this.nextDatum();
    const n = Math.max(0, ...all.map(a => (a.t === "dtarget" && a.label.startsWith(letter) ? +(/\d+$/.exec(a.label)?.[0] ?? 0) : 0))) + 1;
    return { id: uid("a_"), t: "dtarget", ...(view ? { view } : {}), pos: [round(pos[0]), round(pos[1])], ...(m.leader ? { leader: m.leader } : {}),
      ...(m.tp ? { tp: [round(m.tp[0]), round(m.tp[1])] as [number, number] } : {}), label: letter + n, kind: "point" };
  }

  private nextDatum(): string {
    // Section, detail and auxiliary view letters are taken too (drawings exam #6).
    const used = new Set(this.doc.sheets.flatMap(s => [...(s.annots ?? []).map(a => (a.t === "datum" ? a.letter : "")), ...s.views.map(v => v.letter ?? "")]));
    for (const c of "ABCDEFGHJKLMNPRSTUVWXYZ") if (!used.has(c)) return c;
    return "A";
  }

  private footAt(viewId: string, ref: GeoRef, p: Pt) {
    const v = findView(this.sheet, viewId), pl = this.placements.get(viewId);
    if (!v || !pl) return null;
    return edgeFoot(ref, this.factsOf(viewId)?.topo ?? null, projector(viewDir(this.sheet, v)).P, pl, p);
  }

  /** A revision table at the frame's top-right corner, or a general table at its top-left (FR-DRW-024). */
  private insertTable(kind: "rev" | "general") {
    const f = frameOf(this.sheet);
    if (kind === "rev" && (this.sheet.annots ?? []).some(a => a.t === "table" && a.kind === "rev")) { toast(t("The sheet has a revision table already.")); return; }
    const today = new Date().toISOString().slice(0, 10);
    const a: TableAnnot = kind === "rev"
      ? { id: uid("a_"), t: "table", kind, anchor: "tr", pos: [f[2], f[3]], title: "REVISIONS", cols: ["Rev.", "Description", "Date", "Approved"], rows: [["A", t("First issue"), today, ""]] }
      : { id: uid("a_"), t: "table", kind, pos: [f[0] + 10, f[3] - 10], cols: ["Column 1", "Column 2", "Column 3"], rows: [["", "", ""], ["", "", ""]] };
    this.addAnnot(a, kind === "rev" ? "Revision table" : "General table");
  }

  /** A BOM table (FR-DRW-030) on top of the title block, header at the bottom, items upwards; its rows follow the assembly. */
  private insertBom() {
    if (!this.facts) { toast(t("The drawing's model is still loading.")); return; }
    if (!this.bom) { toast(t("Balloons and the bill of materials are for drawings of an assembly."), true); return; }
    if ((this.sheet.annots ?? []).some(a => a.t === "table" && a.kind === "bom")) { toast(t("The sheet has a bill of materials already.")); return; }
    const [bx, by] = titleBlockAt(this.sheet), [tw, th] = tbSize(this.sheet);
    this.addAnnot({ id: uid("a_"), t: "table", kind: "bom", anchor: "br", pos: [bx + tw, by + th], cols: [...BOM_COLS], rows: [] }, "Bill of materials");
  }

  /** Auto balloon (FR-DRW-030): one balloon per BOM item in the selected view (or the first view), around it. */
  private async autoBalloon() {
    if (!this.facts) { toast(t("The drawing's model is still loading.")); return; }
    if (!this.bom && !this.cuts && !this.single) { toast(t("Balloons are for drawings of an assembly or of a weldment part."), true); return; }
    const v = this.sheet.views.find(x => x.id === this.sel) ?? this.sheet.views.find(x => x.kind !== "detail");
    if (!v) { toast(t("Place a model view first."), true); return; }
    const add = await this.balloonsOf(v, true);
    if (!add) return;
    if (!add.length) { toast(t("Every item already has a balloon in the view.")); return; }
    this.store!.change("Auto balloon", d => { const S = d.sheets[this.sheetIdx]; (S.annots ??= []).push(...add); });
    toast(t("{n} balloon added|{n} balloons added", { n: add.length }), "success");
  }

  /** The balloons Auto balloon would add to a view (null = its lines could not be had); `say` = toasts while waiting. */
  private async balloonsOf(v: DrawingView, say = false): Promise<BalloonAnnot[] | null> {
    // A view whose lines are still coming (or a big assembly's slow section ahead of it) is waited for, and says so.
    const req = viewReq(this.sheet, v);
    if (say && !this.kernel.cache.has(req.key)) toast(t("Waiting for the view's lines to be projected…"));
    const proj = await this.kernel.request(req).catch((err: unknown) => { if (say) viewFailed(err); return null; });
    if (!proj || !this.facts || !this.sheet.views.some(x => x.id === v.id)) return null;
    // Balloons keep clear of the annotations already on the sheet (dimension texts, notes, tables): drawings exam round 2.
    const pl = this.placements.get(v.id), R = BALLOON_R + 1;
    const boxes = [...this.annotHits.filter(h => !h.ring).map(h => h.box), ...this.sheet.views.flatMap(w => { const q = this.placements.get(w.id); return q ? [viewRect(q)] : []; })];
    // Drawings exam #39: nor outside the drawing frame, nor on the title block.
    const [fx0, fy0, fx1, fy1] = frameOf(this.sheet), [tbx, tby] = titleBlockAt(this.sheet), tbh = tbSize(this.sheet)[1];
    const off = (x: number, y: number) => x < fx0 + R || x > fx1 - R || y < fy0 + R || y > fy1 - R || (x > tbx - R && y < tby + tbh + R);
    const outside = (p: Pt) => { if (!pl) return false; const [x, y] = toSheet(pl, p[0], p[1]); return off(x, y); };
    const taken = (p: Pt) => { if (!pl) return false; const [x, y] = toSheet(pl, p[0], p[1]); return off(x, y) || boxes.some(([x0, y0, x1, y1]) => x > x0 - R && x < x1 + R && y > y0 - R && y < y1 + R); };
    return autoBalloons(this.sheet, v, this.facts.topo, projector(viewDir(this.sheet, v)).P, proj, viewScale(this.sheet, v), this.balloonItems(), () => uid("a_"), 12, taken, outside);
  }

  /** Weld tags (FR-FT-121): a rectangle balloon on each bead seen in the view that has none, numbered like the weld table. */
  private async tagBeads(vid: string, quiet = false) {
    const v = this.sheet.views.find(x => x.id === vid);
    if (!v || !this.facts?.welds?.length) return;
    const proj = await this.kernel.request(viewReq(this.sheet, v)).catch(() => null);
    if (!proj || !this.facts || !this.sheet.views.includes(v)) return;
    const add = autoBalloons(this.sheet, v, this.facts.topo, projector(viewDir(this.sheet, v)).P, proj, viewScale(this.sheet, v), this.weldItems(), () => uid("a_"))
      .map(a => ({ ...a, weld: true as const, shape: "box" as const }));
    if (!add.length) { if (!quiet) toast(t("Every bead already has a tag in the view.")); return; }
    this.store!.change("Tag the beads", d => { const S = d.sheets[this.sheetIdx]; (S.annots ??= []).push(...add); });
    toast(t("{n} bead tagged|{n} beads tagged", { n: add.length }), "success");
  }

  /** What an annotation command shows before it is placed: the hovered entity, the picks and the preview. */
  private annotPreview(H: number): string {
    const m = this.mode;
    if (!isAnnotMode(m)) return "";
    if (m.kind === "cloud") {
      const pts = m.at ? [...m.pts, m.at] : m.pts;
      if (!pts.length) return "";
      const d = pts.map((q, i) => `${i ? "L" : "M"}${q[0]} ${H - q[1]}`).join("");
      const f = m.pts[0];
      return `<path class="drw-edge on" d="${d}" fill="none"/>${f ? `<circle class="drw-snap" cx="${f[0]}" cy="${H - f[1]}" r="${this.snapTol() / 2.5}"/>` : ""}`
        + (pts.length >= 3 ? `<g class="drw-preview">${svgBody(cloudPrims({ id: "_pc", t: "cloud", pos: [0, 0], pts: pts.flat() }).prims, H, "currentColor")}</g>` : "");
    }
    if (m.kind === "sk") {
      const cur = m.at ? this.skPoint(m, m.at) : null, pts = cur ? [...m.pts, cur.p] : m.pts;
      let s = cur ? `<circle class="drw-snap${cur.snap ? " on" : ""}" cx="${cur.p[0]}" cy="${H - cur.p[1]}" r="${this.snapTol() / 2.5}"/>` : "";
      if (cur?.hv) s += `<text class="drw-guide" x="${cur.p[0] + 2}" y="${H - cur.p[1] - 2}" font-size="3">${cur.hv === "h" ? "—" : "|"}</text>`;
      if (pts.length >= 2) s += `<g class="drw-preview">${svgBody(skPrims(this.skOf(m, pts)).prims, H, "currentColor")}</g>`;
      return s;
    }
    const at = m.at;
    if (m.kind === "cline") return this.clinePreview(m, H);
    const vid = m.view ?? (at ? this.viewAt(at) : null);
    const pl = vid ? this.placements.get(vid) : undefined, v = vid ? findView(this.sheet, vid) : undefined;
    if (!vid || !pl || !v || !at) return "";
    const { P } = projector(viewDir(this.sheet, v));
    const S = (q: [number, number, number]) => toSheet(pl, ...P(q));
    const show = (pk: Pick, cls: string) => {
      if (pk.kind === "pt") { const q = S(pk.ref && "pt" in pk.ref ? pk.ref.pt : (pk.ref.p === "c" ? pk.e.c! : pk.ref.p === "a" ? pk.e.a : pk.e.b)); return `<circle class="drw-snap" cx="${q[0]}" cy="${H - q[1]}" r="${this.snapTol() / 2.5}"/>`; }
      if (pk.seg || pk.kind === "line") { const [a, b] = pk.seg ? pk.seg.map(q => toSheet(pl, ...q)) : [S(pk.e.a), S(pk.e.b)]; return `<line class="${cls}" x1="${a[0]}" y1="${H - a[1]}" x2="${b[0]}" y2="${H - b[1]}"/>`; }
      const c = S(pk.e.c!); return `<circle class="${cls}" cx="${c[0]}" cy="${H - c[1]}" r="${pk.e.r! * pl.s}" fill="none"/>`;
    };
    let s = "";
    if (m.kind === "dim") {
      for (const pk of m.picks) s += show(pk, "drw-edge on");
      const hov = this.pickAt(vid, at, undefined, !m.picks.length, true);
      if (hov && !(m.picks.length >= 2)) s += show(hov, "drw-edge");
      if (m.picks.length) {
        const d0 = this.buildDim(vid, m.picks, at), r = d0 ? this.rapidDim(vid, d0, at) : null, d = r?.d ?? null;
        for (const t of r?.targets ?? []) s += `<rect class="drw-rapid${t.on ? " on" : ""}" data-rapid="${t.side}" x="${t.c[0] - t.w / 2}" y="${H - t.c[1] - t.h / 2}" width="${t.w}" height="${t.h}" rx="1"/>`;
        const g = d && dimGeo(d, P, this.factsOf(vid)?.topo ?? null);
        if (d && g) s += `<g class="drw-preview">${svgBody(dimPrims(d, g, pl, this.ctx().dec).prims, H, "currentColor")}</g>`;
      }
    } else if (m.kind === "htable") {
      if (!m.origin) { const ref = this.pointAt(vid, at), q = ref && refPoint(ref, this.factsOf(vid)?.topo ?? null); if (q) { const w = S(q); s += `<circle class="drw-snap" cx="${w[0]}" cy="${H - w[1]}" r="${this.snapTol() / 2.5}"/>`; } }
      else {
        const pa: Annot = { id: "_pt", t: "htable", view: vid, origin: m.origin, holes: m.holes, pos: fromSheet(pl, at[0], at[1]) };
        s += `<g class="drw-preview">${svgBody(viewAnnots({ ...this.sheet, annots: [pa] }, v, pl, this.ctx()).prims.filter(x => !AUTO_LAYERS.has(x.layer)), H, "currentColor")}</g>`;
      }
    } else if (m.kind === "btable" || m.kind === "wtable" || m.kind === "ctable") {
      if (m.view) {
        const pa: Annot = { id: "_pt", t: m.kind, view: vid, pos: fromSheet(pl, at[0], at[1]) };
        s += `<g class="drw-preview">${svgBody(viewAnnots({ ...this.sheet, annots: [pa] }, v, pl, this.ctx()).prims.filter(x => !AUTO_LAYERS.has(x.layer)), H, "currentColor")}</g>`;
      }
    } else if (m.kind === "dimset") {
      const topo = this.factsOf(vid)?.topo ?? null;
      for (const r of m.picks) { const q = refPoint(r, topo); if (q) { const w = S(q); s += `<circle class="drw-snap" cx="${w[0]}" cy="${H - w[1]}" r="${this.snapTol() / 2.5}"/>`; } }
      if (m.pend) { const q = refPoint(m.pend, topo); if (q) { const w = S(q); s += `<circle class="drw-snap" cx="${w[0]}" cy="${H - w[1]}" r="${this.snapTol() / 2.5}"/>`; } }
      const ref = m.pend ? null : this.pointAt(vid, at), q = ref && refPoint(ref, topo);
      if (q) { const w = S(q); s += `<circle class="drw-snap" cx="${w[0]}" cy="${H - w[1]}" r="${this.snapTol() / 2.5}"/>`; }
      const next = m.pend ? this.dimSetNext(m, m.pend, at) : ref && this.dimSetNext(m, ref);
      if (next) s += `<g class="drw-preview">${svgBody(next.dims.flatMap(d => { const g = dimGeo(d, P, topo); return g ? dimPrims(d, g, pl, this.ctx().dec).prims : []; }), H, "currentColor")}</g>`;
    } else if (m.kind === "hole") {
      if (!m.e) { const hov = this.pickAt(vid, at, "circle"); if (hov) s += show(hov, "drw-edge"); }
      else {
        const pos = fromSheet(pl, at[0], at[1]);
        const sh = { ...this.sheet, annots: [{ id: "_ph", t: "hole" as const, view: vid, ref: { ...edgeRef(m.e, "e"), ...(m.s ? { s: m.s } : {}) }, pos }] };
        s += `<g class="drw-preview">${svgBody(viewAnnots(sh, v, pl, { ...this.ctx(), topo: { edges: this.factsOf(vid)?.topo.edges ?? [], cyls: this.factsOf(vid)?.topo.cyls ?? [] } }).prims.filter(x => !AUTO_LAYERS.has(x.layer)), H, "currentColor")}</g>`;
      }
    } else if (m.kind === "balloon") {
      if (!m.ref) { const hov = this.annotPick(vid, at); if (hov && edgeItem(hov.e.k, this.ctx())) s += show(hov.kind === "pt" ? { ...hov, kind: hov.e.t === "c" && hov.e.c ? "circle" : "line" } : hov, "drw-edge"); }
      else {
        const pa: Annot = { id: "_pb", t: "balloon", view: vid, ref: m.ref, pos: fromSheet(pl, at[0], at[1]) };
        s += `<g class="drw-preview">${svgBody(viewAnnots({ ...this.sheet, annots: [pa] }, v, pl, { ...this.ctx(), topo: { edges: this.factsOf(vid)?.topo.edges ?? [], cyls: this.factsOf(vid)?.topo.cyls ?? [] } }).prims.filter(x => !AUTO_LAYERS.has(x.layer)), H, "currentColor")}</g>`;
      }
    } else if (m.kind === "dtarget") {
      if (!m.leader) { const hov = this.annotPick(vid, at); if (hov) s += show(hov, "drw-edge"); }
      else {
        const pa: Annot = { ...this.dtargetOf(m, vid, fromSheet(pl, at[0], at[1])), id: "_pt" };
        s += `<g class="drw-preview">${svgBody(viewAnnots({ ...this.sheet, annots: [pa] }, v, pl, { ...this.ctx(), topo: { edges: this.factsOf(vid)?.topo.edges ?? [], cyls: this.factsOf(vid)?.topo.cyls ?? [] } }).prims.filter(x => !AUTO_LAYERS.has(x.layer)), H, "currentColor")}</g>`;
      }
    } else if (m.kind === "weld") {
      if (!m.leader) { const hov = this.annotPick(vid, at); if (hov) s += show(hov, "drw-edge"); }
      else {
        const pa: Annot = { id: "_pw", t: "weld", view: vid, pos: fromSheet(pl, at[0], at[1]), leader: m.leader, arrow: { sym: "fillet", size: "a4" } };
        s += `<g class="drw-preview">${svgBody(viewAnnots({ ...this.sheet, annots: [pa] }, v, pl, { ...this.ctx(), topo: { edges: this.factsOf(vid)?.topo.edges ?? [], cyls: this.factsOf(vid)?.topo.cyls ?? [] } }).prims.filter(x => !AUTO_LAYERS.has(x.layer)), H, "currentColor")}</g>`;
      }
    } else if (m.kind === "datum" || m.kind === "surf") {
      if (!m.ref && !m.on) {
        const h = this.holderAt(m.kind, at), hb = h && this.annotHits.find(x => x.id === h.id);
        if (hb) s += `<rect class="drw-edge" x="${hb.box[0] - 0.8}" y="${H - hb.box[3] - 0.8}" width="${hb.box[2] - hb.box[0] + 1.6}" height="${hb.box[3] - hb.box[1] + 1.6}" fill="none"/>`;
        else { const hov = this.annotPick(vid, at); if (hov && hov.kind !== "pt") s += show(hov, "drw-edge"); }
      } else if (m.on) {
        // The host is drawn again with the symbol, so the symbol finds the host's lines; only the symbol is kept.
        const host = this.annot(m.on), hv = m.view ? this.sheet.views.find(x => x.id === m.view) : undefined, hpl = m.view ? this.placements.get(m.view) : undefined;
        if (host && !m.view && m.kind === "datum") {
          const keep = (this.sheet.annots ?? []).filter(x => x.id === host.id);
          const pa: Annot = { id: "_pa", t: "datum", on: m.on, pos: at, letter: this.nextDatum() };
          const mine = sheetNotes({ ...this.sheet, annots: keep }).prims.length, all = sheetNotes({ ...this.sheet, annots: [...keep, pa] }).prims;
          s += `<g class="drw-preview">${svgBody(all.slice(mine), H, "currentColor")}</g>`;
        } else if (host && hv && hpl) {
          const pos = fromSheet(hpl, at[0], at[1]);
          const pa: Annot = m.kind === "datum" ? { id: "_pa", t: "datum", view: hv.id, on: m.on, pos, letter: this.nextDatum() } : { id: "_pa", t: "surf", view: hv.id, on: m.on, pos, proc: "removal", text: "Ra 3.2" };
          const all = viewAnnots({ ...this.sheet, annots: [...(this.sheet.annots ?? []).filter(x => x.id === host.id || (x.t === "gtol" && x.dim === host.id)), pa] }, hv, hpl, this.ctx());
          const n = all.prims.length, mine = viewAnnots({ ...this.sheet, annots: (this.sheet.annots ?? []).filter(x => x.id === host.id || (x.t === "gtol" && x.dim === host.id)) }, hv, hpl, this.ctx()).prims.length;
          s += `<g class="drw-preview">${svgBody(all.prims.slice(mine, n).filter(x => !AUTO_LAYERS.has(x.layer)), H, "currentColor")}</g>`;
        }
      } else {
        const pos = fromSheet(pl, at[0], at[1]);
        const pa: Annot = m.kind === "datum" ? { id: "_pa", t: "datum", view: vid, ref: m.ref!, pos, letter: this.nextDatum() } : { id: "_pa", t: "surf", view: vid, ref: m.ref!, pos: (() => { const f = this.footAt(vid, m.ref!, at); return f && Math.hypot(f.at[0] - at[0], f.at[1] - at[1]) < this.snapTol() * 1.5 ? fromSheet(pl, ...f.at) : pos; })(), proc: "removal", text: "Ra 3.2" };
        s += `<g class="drw-preview">${svgBody(viewAnnots({ ...this.sheet, annots: [pa] }, v, pl, { ...this.ctx(), topo: { edges: this.factsOf(vid)?.topo.edges ?? [], cyls: this.factsOf(vid)?.topo.cyls ?? [] } }).prims.filter(x => !AUTO_LAYERS.has(x.layer)), H, "currentColor")}</g>`;
      }
    } else if (!m.leader) { const hov = this.annotPick(vid, at); if (hov) s += show(hov, "drw-edge"); }
    return s;
  }

  /** The picked and hovered edges of the centreline command, and the line or mark a click would add. */
  private clinePreview(m: Extract<AnnotMode, { kind: "cline" }>, H: number): string {
    const at = m.at, vid = m.view ?? (at ? this.viewAt(at) : null);
    const pl = vid ? this.placements.get(vid) : undefined, v = vid ? findView(this.sheet, vid) : undefined;
    if (!vid || !pl || !v) return "";
    const { P } = projector(viewDir(this.sheet, v));
    const S = (q: [number, number, number]) => toSheet(pl, ...P(q));
    const show = (pk: Pick, cls: string) => {
      if (pk.kind === "pt") { const q = S("pt" in pk.ref ? pk.ref.pt : (pk.ref.p === "c" ? pk.e.c! : pk.ref.p === "a" ? pk.e.a : pk.e.b)); return `<circle class="drw-snap" cx="${q[0]}" cy="${H - q[1]}" r="${this.snapTol() / 2.5}"/>`; }
      if (pk.seg || pk.kind === "line") { const [a, b] = pk.seg ? pk.seg.map(q => toSheet(pl, ...q)) : [S(pk.e.a), S(pk.e.b)]; return `<line class="${cls}" x1="${a[0]}" y1="${H - a[1]}" x2="${b[0]}" y2="${H - b[1]}"/>`; }
      const c = S(pk.e.c!); return `<circle class="${cls}" cx="${c[0]}" cy="${H - c[1]}" r="${pk.e.r! * pl.s}" fill="none"/>`;
    };
    let s = m.picks.map(pk => show(pk, "drw-edge on")).join("");
    const hov = at ? this.clinePick(vid, at, m.how) : null;
    if (hov) {
      s += show(hov, "drw-edge");
      const a = m.how === "mark" ? this.buildCline({ ...m, view: vid }, [hov]) : m.picks.length ? this.buildCline(m, [m.picks[0], hov]) : null;
      const g = a && clineSegs(a, P, this.factsOf(vid)?.topo ?? null, pl);
      if (g) s += `<g class="drw-preview">${svgBody(g.map(q => ({ t: "l" as const, p: q, pen: "center" as const, layer: "CENTER" })), H, "currentColor")}</g>`;
    }
    return s;
  }

  /** Model items (FR-DRW-020): the part's driving dimensions, each once, in the view where it reads best. */
  private async insertItems() {
    if (!this.facts) { toast(t("The drawing's model is still loading.")); return; }
    const welds = this.facts.welds ?? [];
    if (!this.facts.items.length && !welds.length) { toast(t("The model has no dimensions to import: model items come from a part's sketches and extrudes."), true); return; }
    const add: Annot[] = placeItems(this.sheet, this.facts.items, v => this.placements.get(v.id)?.box ?? null, () => uid("a_"), v => viewScale(this.sheet, v));
    const dims = add.length;
    // Weldment: each weld table row's weld symbol once per sheet, in the first view that shows the bead.
    if (welds.length) {
      const sheet = this.sheet, facts = this.facts, c = this.ctx();
      const have = new Set((sheet.annots ?? []).flatMap(a => a.t === "weld" && a.row ? [a.row] : []));
      for (const v of sheet.views) {
        if (have.size >= welds.length) break;
        const proj = await this.kernel.request(viewReq(sheet, v)).catch(() => null);
        if (!proj || this.facts !== facts || this.sheet !== sheet) return;
        const items: BalloonItems = { edge: k => { const r = weldItem(k, c); return r && !have.has(r) ? r : null; }, stack: () => null, mine: () => false };
        for (const b of autoBalloons(sheet, v, facts.topo, projector(viewDir(sheet, v)).P, proj, viewScale(sheet, v), items, () => uid("a_"))) {
          const row = "e" in b.ref ? weldItem(b.ref.e, c) : null;
          if (!row || have.has(row)) continue;
          have.add(row);
          add.push(beadWeld(b, row, welds[row - 1]));
        }
      }
    }
    if (!add.length) { toast(t("Every model item is on the sheet already, or no view shows it square on.")); return; }
    this.store!.change("Model items", d => { const S = d.sheets[this.sheetIdx]; (S.annots ??= []).push(...add); });
    const syms = add.length - dims;
    toast(syms ? t("{d} model dimensions and {w} weld symbols inserted", { d: dims, w: syms }) : t("{n} model dimension inserted|{n} model dimensions inserted", { n: dims }), "success");
  }

  private deleteAnnot() {
    const id = this.selA;
    if (!id) return;
    this.selA = null;
    // What hangs on it goes too: frames under it, and datum / surface finish symbols on it or on those frames.
    this.store!.change("Delete annotation", d => {
      const S = d.sheets[this.sheetIdx], gone = new Set([id]);
      for (let grew = true; grew;) { grew = false; for (const a of S.annots ?? []) { const on = a.t === "gtol" ? a.dim : a.t === "datum" || a.t === "surf" ? a.on : undefined; if (on && gone.has(on) && !gone.has(a.id)) { gone.add(a.id); grew = true; } } }
      S.annots = (S.annots ?? []).filter(a => !gone.has(a.id));
    });
  }

  /** The BOM's sub-assembly choice: the whole assembly or one top-level sub-assembly. */
  private subRow(a: TableAnnot): string {
    const src = this.doc.source;
    const subs = src.kind === "asm" ? subsOf(src.doc) : [];
    if (!subs.length) return "";
    return `<label class="drw-f">${esc(t("Of"))}<select data-d="bsub"><option value="">${esc(t("The whole assembly"))}</option>${subs.map(c => `<option value="${esc(c.id)}"${a.sub === c.id ? " selected" : ""} translate="no">${esc(c.name)}</option>`).join("")}</select></label>`;
  }

  /** A balloon's stacked items (FR-DRW-030): each with a remove button, and a list of the items not shown yet. */
  private stackRows(a: BalloonAnnot): string {
    const bom = this.bom;
    if (!bom) return this.cutStackRows(a);
    const item = (c: string) => bom.itemOf(c);
    const own = "e" in a.ref ? compOfKey(a.ref.e) : null;
    const used = new Set([own, ...(a.stack ?? [])].map(c => (c ? item(c) : null)));
    const rows = (a.stack ?? []).map((c, i) => `<div class="row drw-stack"><span>${esc(t("item {n}", { n: item(c) ?? "?" }))}</span><button class="btn small" data-unstack="${i}" aria-label="${esc(t("Remove from the stack"))}">✕</button></div>`).join("");
    const free = bom.rows.filter(r => !used.has(r.item) && r.comp);
    const add = free.length ? `<label class="drw-f">${esc(t("Stack another item"))}<select data-d="bstack"><option value="">—</option>${free.map(r => `<option value="${esc(r.comp)}">${r.item} · ${esc(r.part)}</option>`).join("")}</select></label>` : "";
    return rows || add ? `<p class="drw-note">${esc(t("Stacked balloons"))}</p>${rows}${add}` : "";
  }

  /** The same on a weldment part drawing: stacked entries are `cut:<item>`. */
  private cutStackRows(a: BalloonAnnot): string {
    const cuts = this.cuts;
    if (!cuts || a.weld) return "";
    const it = this.balloonItems();
    const used = new Set([..."e" in a.ref ? [it.edge(a.ref.e)] : [], ...(a.stack ?? []).map(x => it.stack(x))]);
    const rows = (a.stack ?? []).map((c, i) => `<div class="row drw-stack"><span>${esc(t("item {n}", { n: it.stack(c) ?? "?" }))}</span><button class="btn small" data-unstack="${i}" aria-label="${esc(t("Remove from the stack"))}">✕</button></div>`).join("");
    const free = cuts.filter(c => !used.has(c.item));
    const add = free.length ? `<label class="drw-f">${esc(t("Stack another item"))}<select data-d="bstack"><option value="">—</option>${free.map(c => `<option value="cut:${c.item}">${c.item} · ${esc(this.cutLabel(c))}</option>`).join("")}</select></label>` : "";
    return rows || add ? `<p class="drw-note">${esc(t("Stacked balloons"))}</p>${rows}${add}` : "";
  }

  /** A cut list item's name for pickers, as the cut list table writes it. */
  private cutLabel(c: NonNullable<ModelFacts["cuts"]>[number]): string {
    return cutDesc(c, this.ctx());
  }

  /** Starts the format painter from the selected annotation. */
  private startPainter() {
    const a = this.selA ? this.annot(this.selA) : undefined;
    if (!a || !canPaint(a)) return;
    this.painter = JSON.parse(JSON.stringify(a)) as Annot;
    this.svg.classList.add("drw-painting");
    this.renderStatus();
    this.renderProps();
  }

  private endPainter() {
    if (!this.painter) return;
    this.painter = null;
    this.svg.classList.remove("drw-painting");
    this.renderStatus();
    this.renderProps();
  }

  /** A click while the format painter is on: paints the annotation under it, or ends on empty sheet. */
  private paintAt(p: Pt) {
    const src = this.painter!, aid = this.annotAt(p), a = aid ? this.annot(aid) : undefined;
    if (!a) { this.endPainter(); return; }
    if (a.t !== src.t) { toast(t("The format painter only copies to the same kind of annotation."), "warn"); return; }
    let changed = false;
    this.store!.change("Format painter", d => { const x = (d.sheets[this.sheetIdx].annots ?? []).find(y => y.id === aid); if (x) changed = paintFormat(src, x); });
    if (!changed) this.renderOverlay();
  }

  /** Starts Align from the selected horizontal or vertical dimension (gap list D2). */
  private startAligner() {
    const a = this.selA ? this.annot(this.selA) : undefined;
    if (a?.t !== "dim" || (a.k !== "h" && a.k !== "v")) return;
    this.endPainter();
    this.aligner = JSON.parse(JSON.stringify(a)) as DimAnnot;
    this.svg.classList.add("drw-painting");
    this.renderStatus();
    this.renderProps();
  }

  private endAligner() {
    if (!this.aligner) return;
    this.aligner = null;
    this.svg.classList.remove("drw-painting");
    this.renderStatus();
    this.renderProps();
  }

  private alignAt(p: Pt) {
    const src = this.aligner!, aid = this.annotAt(p), a = aid ? this.annot(aid) : undefined;
    if (!a) { this.endAligner(); return; }
    if (a.t !== "dim" || a.k !== src.k || a.view !== src.view) { toast(src.k === "h" ? t("Click another horizontal dimension of the same view.") : t("Click another vertical dimension of the same view."), "warn"); return; }
    this.store!.change("Align dimensions", d => { const x = (d.sheets[this.sheetIdx].annots ?? []).find(y => y.id === aid); if (x?.t === "dim") alignDim(src, x); });
  }

  /** Space evenly (gap list D2): the selected view's horizontal and vertical dimensions in even rows round it. */
  private spaceViewDims() {
    const id = this.sel, pl = id ? this.placements.get(id) : undefined;
    if (!id || !pl) return;
    let n = 0;
    this.store!.change("Space dimensions", d => { const ds = (d.sheets[this.sheetIdx].annots ?? []).filter((a): a is DimAnnot => a.t === "dim" && a.view === id); n = spaceDims(ds, pl.box, pl.s).length; });
    if (!n) toast(t("The dimensions are already evenly spaced."));
  }

  private setAnnot(label: string, fn: (a: Annot) => void) {
    const id = this.selA;
    if (!id) return;
    this.store!.change(label, d => { const a = (d.sheets[this.sheetIdx].annots ?? []).find(x => x.id === id); if (a) fn(a); });
  }

  /** Fit display choice and the ISO 286 limits the code gives at this size (FR-DRW-021). */
  private fitFields(a: DimAnnot, size: number | undefined): string {
    const code = a.tol?.fit ?? "", pair = code.includes("/");
    const show = a.tol?.show ?? "code";
    const sel = `<label class="drw-f">${esc(t("Show"))}<select data-d="fshow"${pair ? " disabled" : ""}>${([["code", "Code"], ["limits", "Deviations"], ["both", "Code and deviations"]] as const).map(([k, l]) => `<option value="${k}"${show === k ? " selected" : ""}>${esc(t(l))}</option>`).join("")}</select></label>`;
    const sg = (x: number) => (x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(x).toFixed(3).replace(/^0\.000$/, "0");
    const row = (c: string) => { const l = size != null ? fitLimits(c, size) : null; return l ? `${c}: ${sg(l.up)} / ${sg(l.lo)}` : null; };
    const parts = splitFit(code), codes = [parts.hole, parts.shaft].filter((c): c is string => !!c);
    const rows = codes.map(row);
    const note = !codes.length || rows.some(r => !r)
      ? `<p class="drw-note drw-fitlim">${esc(t("ISO 286 has no limits for this code and size (letters D to S, grades 3 to 14, up to 500 mm)."))}</p>`
      : `<p class="drw-note drw-fitlim" translate="no">${rows.map(r => esc(r!)).join("<br>")}</p>`;
    return sel + note;
  }

  private setTol(tt: Tol["t"] | "") {
    this.setAnnot("Tolerance", a => {
      if (a.t !== "dim") return;
      if (!tt) delete a.tol;
      else if (tt === "none") a.tol = { t: "none" };
      else a.tol = { t: tt, up: a.tol?.up ?? (tt === "fit" ? undefined : 0.1), lo: a.tol?.lo ?? (tt === "sym" || tt === "fit" ? undefined : 0.1), fit: tt === "fit" ? a.tol?.fit ?? (a.k === "dia" ? "H7" : "h7") : undefined };
    });
  }

  /** Linear dimension to a circle seen end-on: from its centre, nearest or farthest side (first / second arc condition). */
  private condFields(a: DimAnnot): string {
    const sh = this.sheet, v = findView(sh, a.view);
    if (!v || a.refs.length !== 2) return "";
    const P = projector(viewDir(sh, v)).P, topo = this.factsOf(a.view)?.topo ?? null;
    return ([0, 1] as const).map(i => endOnRadius(a.refs[i], P, topo) > 0
      ? `<label class="drw-f">${esc(t(i ? "Second arc condition" : "First arc condition"))}<select data-d="cond${i}">${([["center", "Centre"], ["min", "Minimum"], ["max", "Maximum"]] as const).map(([k, l]) => `<option value="${k}"${(a.cond?.[i] ?? "center") === k ? " selected" : ""}>${esc(t(l))}</option>`).join("")}</select></label>`
      : "").join("");
  }

  /** Properties of the selected annotation. */
  private annotProps(a: Annot): string {
    const sh = this.sheet;
    if (a.t === "dim") {
      const v = findView(sh, a.view), g = v ? dimGeo(a.src ? { ...a, refs: (() => { const it = this.factsOf(a.view)?.items.find(i => i.src === a.src); return it ? [{ pt: it.p[0] }, { pt: it.p[1] }] : a.refs; })() } : a, projector(viewDir(sh, v)).P, this.factsOf(a.view)?.topo ?? null) : null;
      const val = g ? (g.k === "ang" ? null : dimText({ ...a, tol: { t: "none" }, txt: undefined, dual: false, show: undefined }, g, this.ctx().dec).main) : "?";
      // With a drawing default tolerance, no tolerance of its own reads "Document" and "None" turns the default off.
      const dflt = a.k === "ang" ? this.doc.style?.atol : a.k === "chamfer" ? undefined : this.doc.style?.tol;
      const tol = a.tol?.t ?? "";
      const lin = a.k === "h" || a.k === "v" || a.k === "al";
      // A round edge can be dimensioned as radius, diameter or (an arc) its length; two lines as an angle or a chamfer.
      const e0 = a.refs[0] && !("pt" in a.refs[0]) ? refEdge(a.refs[0], this.factsOf(a.view)?.topo ?? null) : null;
      const kinds: [DimAnnot["k"], string][] | null = (a.k === "rad" || a.k === "dia" || a.k === "arc") && e0?.t === "c" && !g?.dl
        ? [["rad", "Radius"], ["dia", "Diameter"], ...((e0.sp ?? 2 * Math.PI) < 2 * Math.PI - 1e-3 ? [["arc", "Arc length"] as [DimAnnot["k"], string]] : [])]
        : a.k === "ang" || a.k === "chamfer" ? [["ang", "Angle"], ["chamfer", "Chamfer"]] : null;
      return `<fieldset class="pm-group"><legend>${esc(t("Dimension"))}</legend>
        ${val != null ? `<p class="drw-note">${esc(t("Value"))}: <b translate="no">${esc(val)}</b>${a.src ? ` · ${esc(t("model item"))}` : ""}</p>` : ""}
        ${kinds ? `<label class="drw-f">${esc(t("Type"))}<select data-d="k">${kinds.map(([k, l]) => `<option value="${k}"${a.k === k ? " selected" : ""}>${esc(t(l))}</option>`).join("")}</select></label>` : ""}
        ${lin ? `<label class="drw-f">${esc(t("Direction"))}<select data-d="k">${(["h", "v", "al"] as const).map(k => `<option value="${k}"${a.k === k ? " selected" : ""}>${esc(t(k === "h" ? "Horizontal" : k === "v" ? "Vertical" : "Aligned"))}</option>`).join("")}</select></label>` : ""}
        ${lin ? this.condFields(a) : ""}
        ${lin || a.k === "ang" ? `<label class="drw-f">${esc(t("Arrows"))}<select data-d="arrows">${([["", "Auto"], ["in", "Inside"], ["out", "Outside"]] as const).map(([k, l]) => `<option value="${k}"${(a.arrows ?? "") === k ? " selected" : ""}>${esc(t(l))}</option>`).join("")}</select></label>` : ""}
        ${lin || a.k === "arc" || a.k === "ang" ? `<label class="drw-f">${esc(t("Extension lines"))}<select data-d="noext">${([["", "Both shown"], ["a", "First hidden"], ["b", "Second hidden"], ["both", "Both hidden"]] as const).map(([k, l]) => `<option value="${k}"${(a.noExt ?? "") === k ? " selected" : ""}>${esc(t(l))}</option>`).join("")}</select></label>` : ""}
        <label class="drw-f">${esc(t("Arrowheads"))}<select data-d="ends"><option value="">${esc(t("Document"))}</option>${(["filled", "open", "dot", "tick"] as const).map(k => `<option value="${k}"${a.ends === k ? " selected" : ""}>${esc(t(ARROW_NAMES[k]))}</option>`).join("")}</select></label>
        ${a.k === "dia" && !g?.dl ? `<label class="drw-f">${esc(t("Display"))}<select data-d="dlin">${([["", "Diameter"], ["h", "Linear, horizontal"], ["v", "Linear, vertical"]] as const).map(([k, l]) => `<option value="${k}"${(a.lin ?? "") === k ? " selected" : ""}>${esc(t(l))}</option>`).join("")}</select></label>` : ""}
        ${!g?.dl && ((a.k === "rad" && !a.fore) || (a.k === "dia" && !a.lin)) ? `<label class="drw-chk"><input type="checkbox" data-d="rout"${arrowOutside(a) ? " checked" : ""}> ${esc(t("Arrow outside the circle"))}</label>` : ""}
        ${!g?.dl && (a.k === "rad" || (a.k === "dia" && !a.lin)) ? `<label class="drw-f">${esc(t("Leader"))}<select data-d="lstyle">${([["", "Bent (shoulder)"], ["straight", "Straight, no shoulder"], ["along", "Text along the leader"]] as const).map(([k, l]) => `<option value="${k}"${(a.along ? "along" : a.lstyle ?? "") === k ? " selected" : ""}>${esc(t(l))}</option>`).join("")}</select></label>
        ${!a.along && !a.lstyle ? `<label class="drw-f">${esc(t("Shoulder length (mm)"))}<input data-d="bend" inputmode="decimal" placeholder="${esc(t("Auto"))}" value="${a.bend != null ? String(a.bend) : ""}"></label>` : ""}` : ""}
        ${a.k === "rad" ? `<label class="drw-chk"><input type="checkbox" data-d="fore"${a.fore ? " checked" : ""}> ${esc(t("Foreshortened radius"))}</label>` : ""}
        ${lin ? `<label class="drw-chk"><input type="checkbox" data-d="horiz"${a.horiz ? " checked" : ""}> ${esc(t("Horizontal text in the dimension line"))}</label>` : ""}
        <label class="drw-f">${esc(t("Decimals"))}<select data-d="prec"><option value="">${esc(t("Auto"))}</option>${[0, 1, 2, 3].map(n => `<option value="${n}"${a.prec === n ? " selected" : ""}>${n}</option>`).join("")}</select></label>
        <label class="drw-f">${esc(t("Prefix"))}<input data-d="pre" value="${esc(a.pre ?? "")}" translate="no"></label>
        <label class="drw-f">${esc(t("Suffix"))}<input data-d="suf" value="${esc(a.suf ?? "")}" translate="no"></label>
        <label class="drw-f">${esc(t("Text instead of the value"))}<input data-d="txt" value="${esc(a.txt ?? "")}" translate="no"></label>
        <label class="drw-f">${esc(t("Text below"))}<input data-d="below" value="${esc(a.below ?? "")}" translate="no"></label>
        <label class="drw-f">${esc(t("Display"))}<select data-d="show">${([["", "As measured"], ["ref", "Reference (in parentheses)"], ["basic", "Basic (boxed)"]] as const).map(([k, l]) => `<option value="${k}"${(a.show ?? "") === k ? " selected" : ""}>${esc(t(l))}</option>`).join("")}</select></label>
        <label class="drw-chk"><input type="checkbox" data-d="insp"${a.insp ? " checked" : ""}> ${esc(t("Inspection dimension"))}</label>
        ${a.k !== "ang" ? `<label class="drw-chk"><input type="checkbox" data-d="dual"${a.dual ?? this.doc.style?.dual === "in" ? " checked" : ""}> ${esc(t("Dual dimension (inches in brackets)"))}</label>` : ""}
      </fieldset>
      <fieldset class="pm-group"><legend>${esc(t("Tolerance"))}</legend>
        <div class="seg drw-seg drw-tolseg" role="radiogroup" aria-label="${esc(t("Tolerance"))}">${([...(dflt ? [["", "Document"], ["none", "None"]] : [["", "None"]]), ["sym", "±"], ["dev", "+/−"], ["limit", "Limits"], ["fit", "Fit"]] as [string, string][]).map(([k, l]) => `<button role="radio" aria-checked="${tol === k}" class="${tol === k ? "on" : ""}" data-tolt="${k}">${esc(t(l))}</button>`).join("")}</div>
        ${tol && tol !== "fit" && tol !== "none" ? `<label class="drw-f">${esc(t(tol === "sym" ? "Tolerance (±)" : "Upper"))}<input data-d="up" inputmode="decimal" value="${a.tol?.up ?? ""}"></label>` : ""}
        ${tol === "dev" || tol === "limit" ? `<label class="drw-f">${esc(t("Lower"))}<input data-d="lo" inputmode="decimal" value="${a.tol?.lo ?? ""}"></label>` : ""}
        ${tol === "fit" ? `<label class="drw-f">${esc(t("Fit (ISO 286)"))}<input data-d="fit" value="${esc(a.tol?.fit ?? "")}" translate="no" placeholder="H7"></label>${this.fitFields(a, g?.value)}` : ""}
      </fieldset>
      <div class="row"><button class="btn small danger" data-a="adel">${esc(t("Delete"))}</button></div>`;
    }
    if (a.t === "sk") {
      const P = skPoints(a), len = (q: Pt, r: Pt) => Math.round(Math.hypot(r[0] - q[0], r[1] - q[1]) * 100) / 100;
      const size = a.k === "line" ? `<label class="drw-f">${esc(t("Length (mm)"))}<input data-d="sklen" inputmode="decimal" value="${len(P[0], P[1])}"></label>`
        : a.k === "rect" ? `<label class="drw-f">${esc(t("Width (mm)"))}<input data-d="skw" inputmode="decimal" value="${Math.abs(a.pts[0])}"></label><label class="drw-f">${esc(t("Height (mm)"))}<input data-d="skh" inputmode="decimal" value="${Math.abs(a.pts[1])}"></label>`
        : a.k === "circle" ? `<label class="drw-f">${esc(t("Diameter (mm)"))}<input data-d="skdia" inputmode="decimal" value="${len(P[0], P[1]) * 2}"></label>`
        : `<label class="drw-chk"><input type="checkbox" data-d="skclosed" ${a.closed ? "checked" : ""}> ${esc(t("Closed"))}</label>`;
      return `<fieldset class="pm-group"><legend>${esc(t({ line: "Line", rect: "Rectangle", circle: "Circle", poly: "Polyline" }[a.k]))}</legend>
        <label class="drw-f">${esc(t("Line type"))}<select data-d="skpen">${SK_PENS.map(k => `<option value="${k}" ${(a.pen ?? "thin") === k ? "selected" : ""}>${esc(t(SK_PEN_NAMES[k]))}</option>`).join("")}</select></label>
        ${size}
      </fieldset><div class="row"><button class="btn small danger" data-a="adel">${esc(t("Delete"))}</button></div>`;
    }
    if (a.t === "dtarget") {
      return `<fieldset class="pm-group"><legend>${esc(t("Datum target"))}</legend>
        <label class="drw-f">${esc(t("Label"))}<input data-d="dtlabel" value="${esc(a.label)}" maxlength="4" translate="no" placeholder="A1"></label>
        <label class="drw-f">${esc(t("Target"))}<select data-d="dtkind">${([["point", "Target point"], ["line", "Target line"], ["area", "Target area"]] as const).map(([k, l]) => `<option value="${k}" ${a.kind === k ? "selected" : ""}>${esc(t(l))}</option>`).join("")}</select></label>
        ${a.kind !== "point" ? `<label class="drw-f">${esc(t(a.kind === "area" ? "Area diameter (mm)" : "Line length (mm)"))}<input data-d="dtd" inputmode="decimal" value="${a.d ?? (a.kind === "area" ? 8 : 10)}"></label>` : ""}
        <label class="drw-f">${esc(t("Size"))}<input data-d="dtsize" value="${esc(a.size ?? "")}" translate="no" placeholder="${a.kind === "area" ? `Ø${a.d ?? 8}` : ""}"></label>
      </fieldset><div class="row"><button class="btn small danger" data-a="adel">${esc(t("Delete"))}</button></div>`;
    }
    if (a.t === "weld") {
      const side = (w: WeldSide | undefined, label: string) => w ? `<p class="drw-note drw-weldrow">${weldIcon(w.sym)}<span>${esc(t(label))}: ${esc(t(WELD_SYM_NAMES[w.sym]))}${w.size || w.len ? ` <b translate="no">${esc([w.size, w.len].filter(Boolean).join(" × "))}</b>` : ""}</span></p>` : "";
      const more = [a.around ? t("All around") : "", a.field ? t("Field weld") : "", a.tail ?? ""].filter(Boolean).join(" · ");
      return `<fieldset class="pm-group"><legend>${esc(t("Weld symbol"))}</legend>
        ${side(a.other, "Other side")}${side(a.arrow, "Arrow side")}${more ? `<p class="drw-note">${esc(more)}</p>` : ""}
        <div class="row"><button class="btn small primary" data-a="aedit">${esc(t("Edit…"))}</button><button class="btn small danger" data-a="adel">${esc(t("Delete"))}</button></div>
      </fieldset>`;
    }
    if (a.t === "cline") {
      return `<fieldset class="pm-group"><legend>${esc(t(a.k === "mark" ? "Center mark" : "Centerline"))}</legend>
        <label class="drw-f">${esc(t("Extension (mm)"))}<input data-d="cext" inputmode="decimal" value="${a.ext ?? 2}"></label>
      </fieldset><div class="row"><button class="btn small danger" data-a="adel">${esc(t("Delete"))}</button></div>`;
    }
    if (a.t === "cloud") {
      return `<fieldset class="pm-group"><legend>${esc(t("Revision cloud"))}</legend>
        <label class="drw-f">${esc(t("Arc size (mm)"))}<input data-d="carc" inputmode="decimal" value="${a.arc ?? 6}"></label>
        <label class="drw-f">${esc(t("Revision"))}<input data-d="crev" value="${esc(a.rev ?? "")}" maxlength="3" translate="no"></label>
      </fieldset><div class="row"><button class="btn small danger" data-a="adel">${esc(t("Delete"))}</button></div>`;
    }
    if (a.t === "hole") {
      const e = refEdge(a.ref, this.factsOf(a.view)?.topo ?? null), auto = e ? holeText(e, this.ctx(), a.count !== false).join("\n") : "";
      const lines = [...(a.txt ? a.txt.split("\n") : auto ? auto.split("\n") : []), ...(a.below ? a.below.split("\n") : [])];
      return `<fieldset class="pm-group"><legend>${esc(t("Hole callout"))}</legend>
        <pre class="drw-callout" translate="no">${esc(lines.join("\n"))}</pre>
        <p class="drw-note">${esc(t(a.txt ? "Your own text: it no longer follows the hole." : "The text follows the hole."))}</p>
        <div class="row"><button class="btn small primary" data-a="aedit">${esc(t("Edit…"))}</button><button class="btn small danger" data-a="adel">${esc(t("Delete"))}</button></div>
      </fieldset>`;
    }
    const del = `<div class="row"><button class="btn small danger" data-a="adel">${esc(t("Delete"))}</button></div>`;
    if (a.t === "gtol") {
      return `<fieldset class="pm-group"><legend>${esc(t("Geometric tolerance"))}</legend>
        <div class="ad-pvbox">${gtolPicture(a, this.ctx().dec)}</div>
        ${a.leader ? `<p class="drw-note">${esc(t("With a leader to the model."))}</p>` : ""}
        ${this.gtolHost(a) ? `<p class="drw-note">${esc(t(this.gtolHost(a)!.t === "dim" ? "Attached under a dimension: it moves with it." : this.gtolHost(a)!.t === "hole" ? "Attached under a hole callout: it moves with it." : "Attached under a note: it moves with it."))}</p><div class="row"><button class="btn small" data-a="gdetach">${esc(t("Detach"))}</button></div>` : !a.leader ? `<p class="drw-note">${esc(t("Drag the frame onto a dimension, hole callout or note to attach it under its text."))}</p>` : ""}
        <p class="drw-note">${esc(t("Double-click the frame on the sheet to edit it too."))}</p>
        <div class="row"><button class="btn small primary" data-a="aedit">${esc(t("Edit…"))}</button><button class="btn small danger" data-a="adel">${esc(t("Delete"))}</button></div>
      </fieldset>`;
    }
    if (a.t === "datum") {
      return `<fieldset class="pm-group"><legend>${esc(t("Datum feature"))}</legend>
        <label class="drw-f">${esc(t("Letter"))}<input data-d="dl" value="${esc(a.letter)}" maxlength="2" translate="no"></label>
        <label class="drw-chk"><input type="checkbox" data-d="dopen"${a.open ? " checked" : ""}> ${esc(t("Open triangle"))}</label>
        <label class="drw-chk"><input type="checkbox" data-d="dbent"${a.bent ? " checked" : ""}> ${esc(t("Bent leader"))}</label>
        ${a.on && this.annot(a.on) ? `<p class="drw-note">${esc(t(this.annot(a.on)!.t === "dim" ? "On a dimension: it moves with it." : "On a tolerance frame: it moves with it."))}</p>` : ""}
      </fieldset>${del}`;
    }
    if (a.t === "surf") {
      return `<fieldset class="pm-group"><legend>${esc(t("Surface finish"))}</legend>
        <div class="drw-f"><span id="drw-sp-l">${esc(t("Symbol"))}</span><div class="drw-icoset" role="radiogroup" aria-labelledby="drw-sp-l">${([["any", "Any process"], ["removal", "Material removed"], ["none", "No material removed"]] as const).map(([k, l]) => `<label class="drw-icoopt" title="${esc(t(l))}"><input type="radio" name="drw-sp" data-d="sp" value="${k}"${a.proc === k ? " checked" : ""} aria-label="${esc(t(l))}">${surfIcon(k)}</label>`).join("")}</div></div>
        <label class="drw-f">${esc(t("Roughness"))}<input data-d="st" value="${esc(a.text)}" translate="no" placeholder="Ra 3.2"></label>
        <label class="drw-f">${esc(t("Production method"))}<input data-d="sm" value="${esc(a.method ?? "")}" translate="no"></label>
        <label class="drw-f">${esc(t("Second requirement"))}<input data-d="st2" value="${esc(a.text2 ?? "")}" translate="no" placeholder="Rz 6.3"></label>
        <div class="drw-f"><span id="drw-lay-l">${esc(t("Lay"))}</span><div class="drw-icoset" role="radiogroup" aria-labelledby="drw-lay-l">${(["", ...SURF_LAYS] as const).map(k => `<label class="drw-icoopt" title="${esc(t(LAY_NAMES[k]))}"><input type="radio" name="drw-lay" data-d="slay" value="${k}"${(a.lay ?? "") === k ? " checked" : ""} aria-label="${esc(t(LAY_NAMES[k]))}"><span translate="no">${k || "–"}</span></label>`).join("")}</div></div>
        <label class="drw-f">${esc(t("Machining allowance"))}<input data-d="sallow" value="${esc(a.allow ?? "")}" translate="no"></label>
        <label class="drw-chk"><input type="checkbox" data-d="saround"${a.around ? " checked" : ""}> ${esc(t("All around"))}</label>
      </fieldset>${del}`;
    }
    if (a.t === "balloon") {
      const c = "e" in a.ref ? compOfKey(a.ref.e) : null, item = "e" in a.ref ? (a.weld ? weldItem(a.ref.e, this.ctx()) : edgeItem(a.ref.e, this.ctx())) : null;
      const comp = c ? this.facts?.comps?.find(x => x.id === c)?.name ?? c : "";
      const cut = !this.bom && item && !a.weld ? this.cuts?.find(x => x.item === item) : undefined;
      const weld = a.weld && item ? this.facts?.welds?.[item - 1] : undefined;
      return `<fieldset class="pm-group"><legend>${esc(t(a.weld ? "Weld tag" : "Balloon"))}</legend>
        ${weld ? `<p class="drw-note">${esc(t("Weld table"))}: <b translate="no">z${esc(weld.legs)}</b> · ${esc(t("item {n}", { n: item! }))}</p>` : ""}
        ${comp ? `<p class="drw-note">${esc(t("Component"))}: <b translate="no">${esc(comp)}</b>${item ? ` · ${esc(t("item {n}", { n: item }))}` : ""}</p>` : ""}
        ${cut ? `<p class="drw-note">${esc(t("Cut list"))}: <b translate="no">${esc(this.cutLabel(cut))}</b> · ${esc(t("item {n}", { n: item! }))}</p>` : ""}
        <label class="drw-f">${esc(t("Text instead of the item number"))}<input data-d="btxt" value="${esc(a.txt ?? "")}" translate="no"></label>
        <label class="drw-f">${esc(t("Style"))}<select data-d="bshape">${([["", "Circle"], ["split", "Circular split line"], ["tri", "Triangle"], ["hex", "Hexagon"], ["box", "Rectangle"], ["none", "Underline"]] as const).map(([v, l]) => `<option value="${v}"${(a.shape ?? "") === v ? " selected" : ""}>${esc(t(l))}</option>`).join("")}</select></label>
        ${this.stackRows(a)}
      </fieldset>${del}`;
    }
    if (a.t === "table" && a.kind === "bom") {
      const head = a.cols.map((c, j) => `<label class="drw-f">${esc(t("Column {n}", { n: j + 1 }))}<input data-d="th:${j}" value="${esc(cellLabel(c, t))}" translate="no"></label>`).join("");
      return `<fieldset class="pm-group"><legend>${esc(t("Bill of materials"))}</legend>
        <p class="drw-note">${esc(t("The rows come from the assembly and follow it."))}</p>
        <label class="drw-f">${esc(t("List"))}<select data-d="bmode"><option value="top"${a.mode !== "parts" ? " selected" : ""}>${esc(t("Top-level only"))}</option><option value="parts"${a.mode === "parts" ? " selected" : ""}>${esc(t("Parts only"))}</option></select></label>${this.subRow(a)}
        <label class="drw-chk"><input type="checkbox" data-d="bmat"${a.cols.length > BOM_MAT_COL ? " checked" : ""}> ${esc(t("Material column"))}</label>${head}
      </fieldset>${del}`;
    }
    if (a.t === "table") {
      const head = a.cols.map((c, j) => `<th><input data-d="th:${j}" value="${esc(cellLabel(c, t))}" aria-label="${esc(t("Column {n}", { n: j + 1 }))}" translate="no"></th>`).join("");
      const body = a.rows.map((r, i) => `<tr>${a.cols.map((_c, j) => `<td><input data-d="tc:${i}:${j}" value="${esc(r[j] ?? "")}" aria-label="${esc(t("Row {r}, column {c}", { r: i + 1, c: j + 1 }))}" translate="no"></td>`).join("")}</tr>`).join("");
      return `<fieldset class="pm-group"><legend>${esc(t(a.kind === "rev" ? "Revision table" : "General table"))}</legend>
        <label class="drw-f">${esc(t("Title"))}<input data-d="tt" value="${esc(a.title ? cellLabel(a.title, t) : "")}" translate="no"></label>
        <div class="drw-tbl"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>
        <div class="row"><button class="btn small" data-trow="+">${esc(t(a.kind === "rev" ? "Add revision" : "Add row"))}</button>${a.rows.length > 1 ? `<button class="btn small" data-trow="-">${esc(t("Remove last row"))}</button>` : ""}${a.kind === "general" ? `<button class="btn small" data-tcol="+">${esc(t("Add column"))}</button>${a.cols.length > 1 ? `<button class="btn small" data-tcol="-">${esc(t("Remove last column"))}</button>` : ""}` : ""}</div>
      </fieldset>${del}`;
    }
    if (a.t === "btable") {
      const n = this.factsOf(a.view, sh)?.bends?.length ?? 0;
      return `<fieldset class="pm-group"><legend>${esc(t("Bend table"))}</legend>
        <p class="drw-note">${esc(t("Bends: {n}. They are tagged on the view in place of their notes.", { n }))}</p>
        <label class="drw-f">${esc(t("Decimals"))}<select data-d="bprec"><option value="">${esc(t("Auto"))}</option>${[0, 1, 2, 3].map(k => `<option value="${k}"${a.prec === k ? " selected" : ""}>${k}</option>`).join("")}</select></label>
      </fieldset>${del}`;
    }
    if (a.t === "wtable") {
      const n = this.factsOf(a.view, sh)?.welds?.reduce((s, w) => s + w.qty, 0) ?? 0;
      return `<fieldset class="pm-group"><legend>${esc(t("Weld table"))}</legend>
        <p class="drw-note">${esc(t("Fillet beads: {n}, from the part's cut list.", { n }))}</p>
        <button class="btn small" data-a="wtags">${esc(t("Tag the beads"))}</button>
        <label class="drw-f">${esc(t("Decimals"))}<select data-d="wprec"><option value="">${esc(t("Auto"))}</option>${[0, 1, 2, 3].map(k => `<option value="${k}"${a.prec === k ? " selected" : ""}>${k}</option>`).join("")}</select></label>
      </fieldset>${del}`;
    }
    if (a.t === "ctable") {
      const n = this.factsOf(a.view, sh)?.cuts?.length ?? 0;
      return `<fieldset class="pm-group"><legend>${esc(t("Cut list table"))}</legend>
        <p class="drw-note">${esc(t("Cut list items: {n}, from the part's cut list.", { n }))}</p>
        <label class="drw-chk"><input type="checkbox" data-d="cbeads"${a.beads !== false ? " checked" : ""}> ${esc(t("Weld beads"))}</label>
        <label class="drw-chk"><input type="checkbox" data-d="cpart"${a.part ? " checked" : ""}> ${esc(t("Part number column"))}</label>
        <label class="drw-chk"><input type="checkbox" data-d="cmat"${a.mat ? " checked" : ""}> ${esc(t("Material column"))}</label>
        <label class="drw-chk"><input type="checkbox" data-d="cmass"${a.mass ? " checked" : ""}> ${esc(t("Mass column"))}</label>
        <label class="drw-f">${esc(t("Decimals"))}<select data-d="cprec"><option value="">${esc(t("Auto"))}</option>${[0, 1, 2, 3].map(k => `<option value="${k}"${a.prec === k ? " selected" : ""}>${k}</option>`).join("")}</select></label>
      </fieldset>${del}`;
    }
    if (a.t === "htable") {
      const v = findView(sh, a.view), n = v ? holeRows(a, projector(viewDir(sh, v)).P, this.ctx()).rows.length : 0;
      return `<fieldset class="pm-group"><legend>${esc(t("Hole table"))}</legend>
        <p class="drw-note">${esc(t("{n} holes, measured from the origin along the view's axes.", { n }))}</p>
        <label class="drw-f">${esc(t("Decimals"))}<select data-d="hprec"><option value="">${esc(t("Auto"))}</option>${[0, 1, 2, 3].map(k => `<option value="${k}"${a.prec === k ? " selected" : ""}>${k}</option>`).join("")}</select></label>
        <div class="row"><button class="btn small" data-a="hupd" title="${esc(t("Take the holes the view shows now, after the model changed"))}">${esc(t("Update holes"))}</button></div>
      </fieldset>${del}`;
    }
    if (a.t !== "note") return del;
    return `<fieldset class="pm-group"><legend>${esc(t("Note"))}</legend>
      <label class="drw-f">${esc(t("Text"))}<textarea data-d="ntxt" rows="4" translate="no">${esc(a.text)}</textarea></label>
      <label class="drw-f">${esc(t("Link to property"))}<select data-d="nprop"><option value="">—</option><optgroup label="${esc(t("Drawing"))}">${NOTE_PROP_KEYS.map(([k, l]) => `<option value="${k}">${esc(t(l))}</option>`).join("")}</optgroup>${((names) => names.length ? `<optgroup label="${esc(t("Model"))}">${names.map(n => `<option value="@${esc(n)}" translate="no">${esc(n)}</option>`).join("")}</optgroup>` : "")(this.modelPropNames())}</select></label>
      <label class="drw-f">${esc(t("Border"))}<select data-d="nborder">${([["", "None"], ["box", "Rectangle"], ["round", "Rounded"], ["circle", "Circle"]] as const).map(([v, l]) => `<option value="${v}"${(a.border ?? "") === v ? " selected" : ""}>${esc(t(l))}</option>`).join("")}</select></label>
      <label class="drw-f">${esc(t("Justify"))}<select data-d="nal">${([["", "Left"], ["c", "Centre"], ["r", "Right"]] as const).map(([v, l]) => `<option value="${v}"${(a.al ?? "") === v ? " selected" : ""}>${esc(t(l))}</option>`).join("")}</select></label>
      ${a.leader ? `<label class="drw-f">${esc(t("Leader end"))}<select data-d="nend">${([["", "Arrow"], ["dot", "Dot"], ["none", "None"]] as const).map(([v, l]) => `<option value="${v}"${(a.end ?? "") === v ? " selected" : ""}>${esc(t(l))}</option>`).join("")}</select></label>
      <label class="drw-chk"><input type="checkbox" data-d="nbent"${a.bent ? " checked" : ""}> ${esc(t("Bent leader"))}</label>` : ""}
      <label class="drw-f">${esc(t("Text height (mm)"))}<select data-d="nh">${[2.5, 3.5, 5, 7].map(h => `<option value="${h}"${(a.h ?? 3.5) === h ? " selected" : ""}>${h}</option>`).join("")}</select></label>
    </fieldset><div class="row"><button class="btn small danger" data-a="adel">${esc(t("Delete"))}</button></div>`;
  }

  private onAnnotInput(el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement) {
    const k = el.dataset.d!, val = el.value;
    const num = (s: string) => { const v = parseFloat(s.replace(",", ".")); return isFinite(v) ? v : undefined; };
    this.setAnnot(k === "ntxt" || k === "htxt" ? "Text" : "Annotation property", a => {
      if (a.t === "dim") {
        if (k === "k") { a.k = val as DimAnnot["k"]; if (a.k !== "dia") delete a.lin; if (a.k !== "rad") delete a.fore; if (a.k !== "rad" && a.k !== "dia") { delete a.outside; delete a.along; delete a.lstyle; delete a.bend; } }
        else if (k === "rout") { const on = (el as HTMLInputElement).checked; if (a.k === "dia") { if (on) delete a.outside; else a.outside = false; } else if (on) a.outside = true; else delete a.outside; }
        else if (k === "ralong") { if ((el as HTMLInputElement).checked) a.along = true; else delete a.along; }
        else if (k === "lstyle") { delete a.along; delete a.lstyle; if (val === "along") a.along = true; else if (val === "straight") a.lstyle = "straight"; if (val) delete a.bend; }
        else if (k === "bend") { const v = num(val); if (v != null && v >= 0) a.bend = Math.round(v * 10) / 10; else delete a.bend; }
        else if (k === "dlin") { if (val === "h" || val === "v") a.lin = val; else delete a.lin; }
        else if (k === "ends") { if (val === "filled" || val === "open" || val === "dot" || val === "tick") a.ends = val; else delete a.ends; }
        else if (k === "arrows") { if (val === "in" || val === "out") a.arrows = val; else delete a.arrows; }
        else if (k === "cond0" || k === "cond1") {
          const c: [ArcCond?, ArcCond?] = [...(a.cond ?? [])] as [ArcCond?, ArcCond?];
          c[k === "cond0" ? 0 : 1] = val === "min" || val === "max" ? val : undefined;
          if (c[0] || c[1]) a.cond = [c[0], c[1]]; else delete a.cond;
        }
        else if (k === "noext") { if (val === "a" || val === "b" || val === "both") a.noExt = val; else delete a.noExt; }
        else if (k === "fore") { if ((el as HTMLInputElement).checked) a.fore = true; else delete a.fore; }
        else if (k === "horiz") { if ((el as HTMLInputElement).checked) a.horiz = true; else delete a.horiz; }
        else if (k === "show") { if (val === "ref" || val === "basic") a.show = val; else delete a.show; }
        else if (k === "insp") { if ((el as HTMLInputElement).checked) a.insp = true; else delete a.insp; }
        else if (k === "dual") { const on = (el as HTMLInputElement).checked; if (on === (this.doc.style?.dual === "in")) delete a.dual; else a.dual = on; }
        else if (k === "prec") { if (val === "") delete a.prec; else a.prec = +val; }
        else if (k === "pre" || k === "suf" || k === "txt" || k === "below") { if (val) a[k] = val; else delete a[k]; }
        else if (a.tol && (k === "up" || k === "lo")) a.tol[k] = num(val);
        else if (a.tol && k === "fit") a.tol.fit = val.trim();
        else if (a.tol && k === "fshow") { if (val === "code") delete a.tol.show; else a.tol.show = val as Tol["show"]; }
      }
      else if (a.t === "note" && k === "nprop") { if (val) a.text += val.startsWith("@") ? `$PRPSHEET:"${val.slice(1)}"` : `$PRP:"${val}"`; }
      else if (a.t === "sk") {
        const v = num(val);
        if (k === "skpen") { if (val === "thin") delete a.pen; else a.pen = val as SkPen; }
        else if (k === "skclosed") { if ((el as HTMLInputElement).checked) a.closed = true; else delete a.closed; }
        else if (k === "sklen" && v && v > 0) { const L = Math.hypot(a.pts[0], a.pts[1]) || 1; a.pts = [round(a.pts[0] * v / L), round(a.pts[1] * v / L)]; }
        else if ((k === "skw" || k === "skh") && v && v > 0) { const i = k === "skw" ? 0 : 1; a.pts[i] = round((a.pts[i] < 0 ? -1 : 1) * v); }
        else if (k === "skdia" && v && v > 0) { const r = Math.hypot(a.pts[0], a.pts[1]) || 1; a.pts = [round(a.pts[0] * v / 2 / r), round(a.pts[1] * v / 2 / r)]; }
      }
      else if (a.t === "dtarget") {
        if (k === "dtlabel") { if (val.trim()) a.label = val.trim().toUpperCase(); }
        else if (k === "dtkind") { a.kind = val as DatumTargetAnnot["kind"]; if (a.kind === "area" && !a.size) a.size = `Ø${a.d ?? 8}`; }
        else if (k === "dtd") { const v = num(val); if (v != null && v > 0 && v <= 10000) { if (a.size === `Ø${a.d ?? 8}`) a.size = `Ø${v}`; a.d = v; } }
        else if (k === "dtsize") { if (val.trim()) a.size = val.trim(); else delete a.size; }
      }
      else if (a.t === "cline" && k === "cext") { const v = num(val); if (v != null && v >= 0 && v <= 50) a.ext = v; }
      else if (a.t === "cloud") { if (k === "carc") { const v = num(val); if (v && v >= 1) a.arc = v; } else if (k === "crev") { if (val.trim()) a.rev = val.trim(); else delete a.rev; } }
      else if (a.t === "note") { if (k === "ntxt" && val.trim()) a.text = val; else if (k === "nh") a.h = +val; else if (k === "nal") { if (val === "c" || val === "r") a.al = val; else delete a.al; } else if (k === "nend") { if (val === "dot" || val === "none") a.end = val; else delete a.end; } else if (k === "nbent") { if ((el as HTMLInputElement).checked) a.bent = true; else delete a.bent; } else if (k === "nborder") { if (val === "box" || val === "round" || val === "circle") a.border = val; else delete a.border; } }
      else if (a.t === "htable" && k === "hprec") { if (val === "") delete a.prec; else a.prec = +val; }
      else if (a.t === "btable" && k === "bprec") { if (val === "") delete a.prec; else a.prec = +val; }
      else if (a.t === "wtable" && k === "wprec") { if (val === "") delete a.prec; else a.prec = +val; }
      else if (a.t === "ctable") {
        if (k === "cprec") { if (val === "") delete a.prec; else a.prec = +val; }
        else if (k === "cbeads") { if ((el as HTMLInputElement).checked) delete a.beads; else a.beads = false; }
        else if (k === "cpart") { if ((el as HTMLInputElement).checked) a.part = true; else delete a.part; }
        else if (k === "cmat") { if ((el as HTMLInputElement).checked) a.mat = true; else delete a.mat; }
        else if (k === "cmass") { if ((el as HTMLInputElement).checked) a.mass = true; else delete a.mass; }
      }
      else if (a.t === "datum" && k === "dl" && val.trim()) a.letter = val.trim().toUpperCase();
      else if (a.t === "datum" && (k === "dopen" || k === "dbent")) { const key = k === "dopen" ? "open" : "bent"; if ((el as HTMLInputElement).checked) a[key] = true; else delete a[key]; }
      else if (a.t === "balloon" && k === "bshape") { if (val === "split" || val === "tri" || val === "hex" || val === "box" || val === "none") a.shape = val; else delete a.shape; }
      else if (a.t === "balloon" && k === "btxt") { if (val.trim()) a.txt = val.trim(); else delete a.txt; }
      else if (a.t === "balloon" && k === "bstack") { if (val) a.stack = [...(a.stack ?? []), val]; }
      else if (a.t === "table" && a.kind === "bom" && k === "bsub") { if (val) a.sub = val; else delete a.sub; }
      else if (a.t === "table" && a.kind === "bom" && k === "bmat") { a.cols = (el as HTMLInputElement).checked ? [...a.cols.slice(0, BOM_MAT_COL), ...BOM_COLS.slice(a.cols.length, BOM_MAT_COL + 1)] : a.cols.slice(0, BOM_MAT_COL); }
      else if (a.t === "table" && a.kind === "bom" && k === "bmode") { if (val === "parts") a.mode = "parts"; else delete a.mode; }
      else if (a.t === "surf") { if (k === "sp") a.proc = val as typeof a.proc; else if (k === "st") a.text = val.trim(); else if (k === "sm") { if (val.trim()) a.method = val.trim(); else delete a.method; }
        else if (k === "st2") { if (val.trim()) a.text2 = val.trim(); else delete a.text2; }
        else if (k === "slay") { if (val) a.lay = val as SurfLay; else delete a.lay; }
        else if (k === "sallow") { if (val.trim()) a.allow = val.trim(); else delete a.allow; }
        else if (k === "saround") { if ((el as HTMLInputElement).checked) a.around = true; else delete a.around; } }
      else if (a.t === "table") {
        // Headers and the title keep their English key while unchanged, so they follow the language.
        if (k === "tt") { if (!val.trim()) delete a.title; else if (!(a.title && cellLabel(a.title, t) === val)) a.title = val; }
        else if (k.startsWith("th:")) { const j = +k.slice(3); if (cellLabel(a.cols[j], t) !== val) a.cols[j] = val; }
        else if (k.startsWith("tc:")) { const [, i, j] = k.split(":").map(Number); if (a.rows[i]) a.rows[i][j] = val; }
      }
    });
  }

  // ---------- section, detail and auxiliary views ----------

  private startKind(kind: "section" | "detail" | "aux", how: "h" | "v" | "2p" | "off" | "half" | "aligned" = "h", prof = false) {
    if (!this.facts) { toast(t("The drawing's model is still loading.")); return; }
    if (!this.sheet.views.length) { toast(t("Place a model view first."), true); return; }
    // The first click picks the view (as in other CAD apps), unless there is only one.
    const parent = this.sheet.views.length === 1 ? this.sheet.views[0].id : null;
    if (kind === "section") this.mode = { kind, how, parent, p1: null, line: null, at: null, pts: [] };
    else if (kind === "detail") this.mode = { kind, parent, c: null, r: null, at: null, ...(prof ? { prof: true, pts: [] } : {}) };
    else this.mode = { kind, parent, line: null, at: null };
    this.renderStatus();
    this.renderOverlay();
  }

  /** Snap distance on the sheet (mm): 8 screen pixels. */
  private snapTol() {
    const w = this.svg.getBoundingClientRect().width;
    return w ? 8 * this.vb.w / w : 2;
  }

  /** The view a step of a section/detail/aux command works on: the chosen parent, else the view under the cursor. */
  private kindParent(m: { parent: string | null }, p: Pt): string | null {
    return m.parent ?? this.viewAt(p);
  }

  /**
   * The model point (parent view axes) under a sheet point, snapped to circle centres,
   * line ends and midpoints of the view's lines, and to the view's centre.
   */
  private snapIn(id: string, p: Pt): { m: Pt; snap: boolean } {
    const pl = this.placements.get(id)!, v = findView(this.sheet, id)!;
    const proj = this.projFor(this.sheet, v);
    const tol = this.snapTol();
    let best: Pt | null = null, bd = tol;
    const tryPt = (u: number, w: number) => {
      const [x, y] = toSheet(pl, u, w), d = Math.hypot(x - p[0], y - p[1]);
      if (d < bd) { bd = d; best = [u, w]; }
    };
    tryPt(...(pl.unsq ? pl.unsq(pl.uc, pl.vc) : [pl.uc, pl.vc] as Pt));
    if (proj) for (const g of [...proj.vis, ...proj.hid]) {
      if (g.k === "l") { tryPt(g.p[0], g.p[1]); tryPt(g.p[2], g.p[3]); tryPt((g.p[0] + g.p[2]) / 2, (g.p[1] + g.p[3]) / 2); }
      else if (g.k === "a") { tryPt(g.o[0], g.o[1]); tryPt(g.o[0] + g.r * Math.cos(g.a0), g.o[1] + g.r * Math.sin(g.a0)); tryPt(g.o[0] + g.r * Math.cos(g.a1), g.o[1] + g.r * Math.sin(g.a1)); }
    }
    return best ? { m: best, snap: true } : { m: fromSheet(pl, p[0], p[1]), snap: false };
  }

  /** The cutting line of a horizontal or vertical section through a model point: across the view. */
  private cutLine(id: string, how: "h" | "v", m: Pt): Line4 {
    const b = this.placements.get(id)!.box;
    return how === "h" ? [b[0], m[1], b[2], m[1]] : [m[0], b[3], m[0], b[1]];
  }

  /** The straight visible edge of a view nearest to a sheet point (model coordinates), within the snap distance. */
  private edgeAt(id: string, p: Pt): Line4 | null {
    const pl = this.placements.get(id), v = findView(this.sheet, id);
    const proj = v && this.projFor(this.sheet, v);
    if (!pl || !proj) return null;
    let best: Line4 | null = null, bd = this.snapTol();
    for (const g of proj.vis) {
      if (g.k !== "l") continue;
      const [ax, ay] = toSheet(pl, g.p[0], g.p[1]), [bx, by] = toSheet(pl, g.p[2], g.p[3]);
      const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
      if (L2 < 1e-6) continue;
      const k = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / L2));
      const d = Math.hypot(ax + dx * k - p[0], ay + dy * k - p[1]);
      if (d < bd) { bd = d; best = [...g.p] as Line4; }
    }
    return best;
  }

  /**
   * The segment of a line drawn on the sheet (Annotate ▸ Line, a rectangle side or a polyline leg) nearest to a
   * sheet point, within the snap distance: sheet coordinates.
   */
  private drawnLineAt(p: Pt): Line4 | null {
    let best: Line4 | null = null, bd = this.snapTol();
    for (const a of this.sheet.annots ?? []) {
      if (a.t !== "sk" || a.k === "circle") continue;
      const P = skPoints(a), closed = a.k === "rect" || (a.k === "poly" && !!a.closed && P.length >= 3);
      for (let i = 0; i + 1 < P.length + (closed ? 1 : 0); i++) {
        const [ax, ay] = P[i], [bx, by] = P[(i + 1) % P.length];
        const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
        if (L2 < 1e-6) continue;
        const k = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / L2));
        const d = Math.hypot(ax + dx * k - p[0], ay + dy * k - p[1]);
        if (d < bd) { bd = d; best = [ax, ay, bx, by]; }
      }
    }
    return best;
  }

  /**
   * What an auxiliary view folds about at a sheet point (FR-DRW-014): a line drawn on the sheet, as a CAD app takes a
   * sketched line, else a straight model edge. A drawn line belongs to the view under the click, else to the nearest
   * view. Returns the parent view and the line in its model axes.
   */
  private auxPick(m: { parent: string | null }, p: Pt): { id: string; line: Line4 } | null {
    const drawn = this.drawnLineAt(p);
    let id = this.kindParent(m, p);
    if (drawn) {
      if (!id) {
        const mid: Pt = [(drawn[0] + drawn[2]) / 2, (drawn[1] + drawn[3]) / 2];
        let bd = Infinity;
        for (const v of this.sheet.views) {
          const pl = this.placements.get(v.id);
          if (!pl) continue;
          const r = viewRect(pl), d = Math.hypot(Math.max(r[0] - mid[0], 0, mid[0] - r[2]), Math.max(r[1] - mid[1], 0, mid[1] - r[3]));
          if (d < bd) { bd = d; id = v.id; }
        }
      }
      const pl = id ? this.placements.get(id) : undefined;
      if (id && pl) return { id, line: [...fromSheet(pl, drawn[0], drawn[1]), ...fromSheet(pl, drawn[2], drawn[3])] as Line4 };
    }
    const e = id ? this.edgeAt(id, p) : null;
    return id && e ? { id, line: e } : null;
  }

  /** A section or auxiliary view of `parent` from `line`, on the cursor's side (looking the way the sheet's projection places it) and lined up square to the line. */
  private sideViewAt(kind: "section" | "aux", parent: string, line: Line4, at: Pt, path?: number[], aligned?: boolean): DrawingView {
    const pp = this.placements.get(parent)!, par = findView(this.sheet, parent);
    const [a, b] = [toSheet(pp, line[0], line[1]), toSheet(pp, line[2], line[3])];
    const n: Pt = [-(b[1] - a[1]), b[0] - a[0]];
    // Third angle (ANSI, a CAD app): the view sits on the side it looks from, the arrows pointing away from it.
    // First angle (ISO E, ESKD): a view in projection position sees the far side, so it sits where the arrows point.
    const side: 1 | -1 = (at[0] - a[0]) * n[0] + (at[1] - a[1]) * n[1] >= 0 ? 1 : -1;
    const look: 1 | -1 = this.sheet.projection === "first" ? (side === 1 ? -1 : 1) : side;
    const v: DrawingView = { id: "_pv", name: "", kind, parent, line, look, x: at[0], y: at[1], letter: nextLetter(this.doc.sheets), style: kind === "section" ? "hlr" : par?.style, tangent: par?.tangent };
    if (path) v.path = path;
    if (aligned) v.aligned = true;
    const [x, y] = this.alignedAt(v, at);
    v.x = x; v.y = y;
    return v;
  }

  /**
   * Centre of a section/aux view near `at` that keeps it lined up with its parent: free along the
   * viewing direction q, fixed across it so a model point lands on the same line square to q in both views.
   */
  private alignedAt(v: DrawingView, at: Pt): Pt {
    const pp = this.placements.get(v.parent!);
    if (!pp) return at;
    const q = lookDir(v), r: Pt = [-q[1], q[0]];
    const sh = this.sheetWith(v), vp = placement(sh, v, this.projFor(sh, v), this.facts?.box ?? null);
    const dot = (p: Pt, d: Pt) => p[0] * d[0] + p[1] * d[1];
    const across = dot([pp.x, pp.y], r) - vp.s * (dot([pp.uc, pp.vc], r) - dot([vp.uc, vp.vc], r));
    const along = dot(at, q);
    return [r[0] * across + q[0] * along, r[1] * across + q[1] * along];
  }

  /** Projects both sides of a section/aux line ahead, so the preview has its lines when the cursor gets there. */
  private warmSides(kind: "section" | "aux", parent: string, line: Line4, path?: number[], aligned?: boolean) {
    const reqs = ([1, -1] as const).map(look => {
      const v: DrawingView = { id: "_pv", name: "", kind, parent, line, look, x: 0, y: 0 };
      if (path) v.path = path;
      if (aligned) v.aligned = true;
      return viewReq(this.sheetWith(v), v);
    });
    // Both sides' quick previews first (the worker answers in order), so either side shows at once.
    if (this.previewsOn()) for (const req of reqs) if (!this.kernel.cache.has(req.key)) void this.kernel.preview(req).then(() => this.renderOverlay(), () => {});
    for (const req of reqs) void this.kernel.request(req).then(() => this.renderOverlay(), () => {});
  }

  private kindClick(m: Extract<Mode, { kind: "section" | "detail" | "aux" }>, p: Pt) {
    const id = this.kindParent(m, p);
    if (m.kind === "section") {
      if (m.line && m.parent) { this.placeKind(this.sideViewAt("section", m.parent, m.line, p, m.path, m.how === "aligned")); return; }
      if (!id || !this.placements.get(id)) return;
      if (m.how === "off" || m.how === "half" || m.how === "aligned") { this.pathClick(m, id, p); return; }
      const sp = this.snapIn(id, p).m;
      if (m.how !== "2p") m.line = this.cutLine(id, m.how, sp);
      else if (!m.p1) { m.parent = id; m.p1 = sp; this.sel = id; this.renderStatus(); this.renderOverlay(); return; }
      else {
        if (Math.hypot(sp[0] - m.p1[0], sp[1] - m.p1[1]) < 1e-6) return;
        m.line = [m.p1[0], m.p1[1], sp[0], sp[1]];
      }
      m.parent = id;
      this.sel = id;
      this.warmSides("section", id, m.line);
    } else if (m.kind === "detail") {
      if (m.r && m.c && m.parent) { const pv = this.previewView(); if (pv) this.placeKind(pv.view); return; }
      if (m.prof) { this.profileClick(m, id, p); return; }
      if (!id || !this.placements.get(id)) return;
      if (!m.c) { m.parent = id; m.c = this.snapIn(id, p).m; this.sel = id; }
      else {
        const pl = this.placements.get(m.parent!)!, [cx, cy] = toSheet(pl, m.c[0], m.c[1]);
        const r = Math.hypot(p[0] - cx, p[1] - cy) / pl.s;
        if (r * pl.s < 1) return;
        m.r = Math.round(r * 100) / 100;
      }
    } else {
      if (m.line && m.parent) { this.placeKind(this.sideViewAt("aux", m.parent, m.line, p)); return; }
      const pick = this.auxPick(m, p);
      if (!pick) { if (id) toast(t("Click a straight edge of the view or a line drawn on it.")); return; }
      m.parent = pick.id; m.line = pick.line; this.sel = pick.id;
      this.warmSides("aux", pick.id, pick.line);
    }
    this.renderStatus();
    this.renderOverlay();
  }

  /**
   * The next corner of an offset or half section's path (FR-DRW-012): after the first leg every leg runs along
   * or square to it, whichever is nearer the cursor (a half section's second leg is always square).
   */
  private pathPoint(m: Extract<Mode, { kind: "section" }>, id: string, p: Pt): Pt {
    const sp = this.snapIn(id, p).m, pts = m.pts ?? [];
    if (pts.length < 2 || m.how === "aligned") return sp;
    const [a, b] = pts, last = pts[pts.length - 1];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, e: Pt = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n: Pt = [-e[1], e[0]];
    const dx = sp[0] - last[0], dy = sp[1] - last[1], te = dx * e[0] + dy * e[1], tn = dx * n[0] + dy * n[1];
    // Steps and cuts take turns (a cut runs only forwards along the first leg); a half section stops after one step.
    const prev = pts[pts.length - 2], prevCut = Math.abs((last[0] - prev[0]) * n[0] + (last[1] - prev[1]) * n[1]) < 1e-6;
    const along = m.how !== "half" && !prevCut;
    return along ? [last[0] + e[0] * Math.max(0, te), last[1] + e[1] * Math.max(0, te)] : [last[0] + n[0] * tn, last[1] + n[1] * tn];
  }

  private pathClick(m: Extract<Mode, { kind: "section" }>, id: string, p: Pt) {
    const pts = m.pts ?? (m.pts = []);
    if (!pts.length) { m.parent = id; this.sel = id; pts.push(this.snapIn(id, p).m); this.renderStatus(); this.renderOverlay(); return; }
    if (id !== m.parent) return;
    const q = this.pathPoint(m, id, p), last = pts[pts.length - 1];
    const pl = this.placements.get(id)!, [lx, ly] = toSheet(pl, last[0], last[1]);
    if (Math.hypot(p[0] - lx, p[1] - ly) < this.snapTol() && pts.length >= 3 && m.how !== "aligned") { this.finishPath(m); return; }
    if (Math.hypot(q[0] - last[0], q[1] - last[1]) < 1e-6) return;
    pts.push(q);
    if ((m.how === "half" || m.how === "aligned") && pts.length === 3) { this.finishPath(m); return; }
    this.renderStatus(); this.renderOverlay();
  }

  /** The path is done: its first leg is the section's line, and the view is placed next. */
  private finishPath(m: Extract<Mode, { kind: "section" }>) {
    const pts = m.pts ?? [];
    if (pts.length < 2 || !m.parent) return;
    const path = pts.flatMap(q => [Math.round(q[0] * 1e4) / 1e4, Math.round(q[1] * 1e4) / 1e4]);
    if (m.how === "aligned") {
      // Aligned section: end 1, centre, end 2; the first leg is the line the view looks square to.
      if (pts.length !== 3 || !alignedLegs(path)) { toast(t("The two legs of an aligned section must meet at an angle.")); m.pts = pts.slice(0, 2); this.renderStatus(); this.renderOverlay(); return; }
      m.line = [path[0], path[1], path[2], path[3]];
      m.path = path;
      this.warmSides("section", m.parent, m.line, m.path, true);
      this.renderStatus(); this.renderOverlay();
      return;
    }
    m.line = [pts[0][0], pts[0][1], pts[1][0], pts[1][1]];
    m.path = pts.length >= 3 && cutLegs(path) ? path : undefined;
    if (pts.length >= 3 && !m.path) { toast(t("Every leg of the cutting path must run along or square to the first.")); m.line = null; return; }
    this.warmSides("section", m.parent, m.line, m.path);
    this.renderStatus(); this.renderOverlay();
  }

  private placeKind(v: DrawingView) {
    const id = uid("v_"), L = nextLetter(this.doc.sheets);
    const name = v.kind === "section" ? `${t("Section View")} ${L}-${L}` : v.kind === "detail" ? `${t("Detail View")} ${L}` : `${t("Auxiliary View")} ${L}`;
    const label = v.kind === "section" ? "Section view" : v.kind === "detail" ? "Detail view" : "Auxiliary view";
    this.store!.change(label, d => {
      d.sheets[this.sheetIdx].views.push({ ...v, id, name, letter: L, x: round(v.x), y: round(v.y) });
    });
    this.sel = id;
    this.mode = { kind: "none" };
    this.renderAll();
  }

  // ---------- crop and break views (FR-DRW-015) ----------

  private startTrim(kind: "crop" | "break", axis: "u" | "v" = "u") {
    const v = this.sel ? findView(this.sheet, this.sel) : null;
    if (!v || v.kind === "detail" || !this.placements.get(v.id)) { toast(t("Select a view first.")); return; }
    this.mode = kind === "crop" ? { kind, view: v.id, p1: null, at: null } : { kind, view: v.id, axis, a: null, at: null };
    this.renderStatus();
    this.renderOverlay();
  }

  private trimClick(m: Extract<Mode, { kind: "crop" | "break" }>, p: Pt) {
    const pl = this.placements.get(m.view);
    if (!pl) return;
    const q = fromSheet(pl, p[0], p[1]);
    if (m.kind === "crop") {
      if (!m.p1) { m.p1 = q; this.renderStatus(); this.renderOverlay(); return; }
      const c: [number, number, number, number] = [Math.min(m.p1[0], q[0]), Math.min(m.p1[1], q[1]), Math.max(m.p1[0], q[0]), Math.max(m.p1[1], q[1])];
      if ((c[2] - c[0]) * pl.s < 2 || (c[3] - c[1]) * pl.s < 2) return;
      this.mode = { kind: "none" };
      this.setView("Crop view", v => { v.crop = c.map(x => round(x)) as [number, number, number, number]; });
      return;
    }
    const k = m.axis === "u" ? q[0] : q[1];
    if (m.a == null) { m.a = k; this.renderStatus(); this.renderOverlay(); return; }
    const a = Math.min(m.a, k), b = Math.max(m.a, k);
    if ((b - a) * pl.s <= BREAK_GAP) { toast(t("Make the break wider than the gap it closes to.")); return; }
    const axis = m.axis;
    this.mode = { kind: "none" };
    this.setView("Break view", v => { (v.breaks ??= []).push({ axis, a: round(a), b: round(b) }); });
  }

  // ---------- broken-out section (FR-DRW-015) ----------

  /** Where the model starts and ends along a view's direction (n · p over the model box). */
  private depthRange(v: DrawingView): [number, number] | null {
    const b = this.facts?.box;
    if (!b) return null;
    const n = viewDir(this.sheet, v).dir;
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < 8; i++) {
      const d = b[i & 1][0] * n[0] + b[(i >> 1) & 1][1] * n[1] + b[(i >> 2) & 1][2] * n[2];
      lo = Math.min(lo, d); hi = Math.max(hi, d);
    }
    return [lo, hi];
  }

  private startBroken() {
    const v = this.sel ? findView(this.sheet, this.sel) : null;
    if (!v || v.kind === "detail" || v.kind === "section" || !this.placements.get(v.id)) { toast(t("Select a model, projected or auxiliary view first.")); return; }
    this.mode = { kind: "brokenout", view: v.id, pts: [], at: null };
    this.renderStatus();
    this.renderOverlay();
  }

  private brokenClick(m: Extract<Mode, { kind: "brokenout" }>, p: Pt) {
    const pl = this.placements.get(m.view);
    if (!pl) return;
    if (m.pts.length >= 3) {
      const f = toSheet(pl, m.pts[0][0], m.pts[0][1]);
      if (Math.hypot(f[0] - p[0], f[1] - p[1]) < this.snapTol()) { this.finishBroken(m); return; }
    }
    m.pts.push(fromSheet(pl, p[0], p[1]));
    this.renderStatus();
    this.renderOverlay();
  }

  /** Detail profile (FR-DRW-013): corners on one view; a click on the first corner (or Enter) closes it. */
  private profileClick(m: Extract<Mode, { kind: "detail" }>, id: string | null, p: Pt) {
    const pts = m.pts ?? (m.pts = []);
    if (!pts.length) { if (!id || !this.placements.get(id)) return; m.parent = id; this.sel = id; }
    const pl = this.placements.get(m.parent!);
    if (!pl) return;
    if (pts.length >= 3) {
      const f = toSheet(pl, pts[0][0], pts[0][1]);
      if (Math.hypot(f[0] - p[0], f[1] - p[1]) < this.snapTol()) { this.finishProfile(m); return; }
    }
    pts.push(fromSheet(pl, p[0], p[1]));
    this.renderStatus();
    this.renderOverlay();
  }

  private finishProfile(m: Extract<Mode, { kind: "detail" }>) {
    const pts = m.pts ?? [];
    const outline = pts.flat();
    // A profile with no area (all corners on one line) can't frame anything.
    let a = 0;
    for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; }
    if (pts.length < 3 || Math.abs(a) < 1e-6) { toast(t("Click at least three corners that enclose an area."), true); return; }
    const b = polyBox(outline), c: Pt = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
    let r = 0;
    for (const p of pts) r = Math.max(r, Math.hypot(p[0] - c[0], p[1] - c[1]));
    m.c = c; m.r = Math.round(r * 100) / 100 || 0.01; m.outline = outline;
    this.renderStatus();
    this.renderOverlay();
  }

  private finishBroken(m: Extract<Mode, { kind: "brokenout" }>) {
    const v = findView(this.sheet, m.view);
    this.mode = { kind: "none" };
    if (!v || m.pts.length < 3) { this.renderOverlay(); this.renderStatus(); return; }
    const r = this.depthRange(v);
    // Cut down to the middle of the model by default; the depth can be typed afterwards.
    const d = r ? (r[0] + r[1]) / 2 : v.broken?.d ?? 0;
    const poly = m.pts.flatMap(q => [round(q[0]), round(q[1])]);
    this.setView("Broken-out section", w => { w.broken = { poly, d: round(d) }; });
  }

  // ---------- alternate position (FR-DRW-015) ----------

  /** A top-level component's name in an assembly drawing. */
  private compName(id: string): string {
    const src = this.doc.source;
    return (src.kind === "asm" ? src.doc.components.find(c => c.id === id)?.name : undefined) ?? id;
  }

  private startAlt() {
    const v = this.sel ? findView(this.sheet, this.sel) : null;
    if (this.doc.source.kind !== "asm") { toast(t("Alternate positions are for drawings of an assembly."), true); return; }
    if (!v || v.kind === "detail" || v.kind === "section" || !this.placements.get(v.id)) { toast(t("Select a model, projected or auxiliary view first.")); return; }
    this.mode = { kind: "altpos", view: v.id, comp: null, from: null, at: null };
    this.renderStatus();
    this.renderOverlay();
  }

  private altClick(m: Extract<Mode, { kind: "altpos" }>, p: Pt) {
    const pl = this.placements.get(m.view);
    if (!pl) return;
    if (!m.comp) {
      const id = compOfKey(this.pickAt(m.view, p)?.e.k ?? "");
      if (!id) { toast(t("Click an edge of a component.")); return; }
      m.comp = id.split("/")[0];
      m.from = fromSheet(pl, p[0], p[1]);
      this.renderStatus();
      this.renderOverlay();
      return;
    }
    const q = fromSheet(pl, p[0], p[1]), from = m.from!, comp = m.comp;
    this.mode = { kind: "none" };
    this.setView("Alternate position", v => {
      const moves = (v.alt ?? []).filter(x => x.comp !== comp);
      moves.push({ comp, du: round(q[0] - from[0]), dv: round(q[1] - from[1]), c: [round(from[0]), round(from[1])] });
      v.alt = moves;
    });
  }

  /** The move being picked: from the clicked point to the cursor. */
  private altMarks(H: number): string {
    const m = this.mode;
    if (m.kind !== "altpos" || !m.from || !m.at) return "";
    const pl = this.placements.get(m.view);
    if (!pl) return "";
    const a = toSheet(pl, m.from[0], m.from[1]);
    return `<line class="drw-cut" x1="${a[0]}" y1="${H - a[1]}" x2="${m.at[0]}" y2="${H - m.at[1]}"/><circle class="drw-snap" cx="${a[0]}" cy="${H - a[1]}" r="${this.snapTol() / 3}"/>`;
  }

  /** The alternate position group of an assembly view's panel. */
  private altProps(v: DrawingView): string {
    const rows = (v.alt ?? []).map((m, i) => `<div class="drw-alt" data-i="${i}">
        <p class="drw-note" translate="no">${esc(this.compName(m.comp))}</p>
        <div class="row">
          <label class="drw-f">${esc(t("Move across (mm)"))}<input data-v="alt:${i}:du" inputmode="decimal" value="${m.du}"></label>
          <label class="drw-f">${esc(t("Move up (mm)"))}<input data-v="alt:${i}:dv" inputmode="decimal" value="${m.dv}"></label>
          <label class="drw-f">${esc(t("Turn (°)"))}<input data-v="alt:${i}:ang" inputmode="decimal" value="${m.ang ?? 0}"></label>
        </div>
        <div class="row"><button class="btn small" data-a="altrm" data-i="${i}">${esc(t("Remove"))}</button></div>
      </div>`).join("");
    return `<fieldset class="pm-group drw-altpos"><legend>${esc(t("Alternate position"))}</legend>
      ${rows}
    </fieldset>`;
  }

  /** The outline of a broken-out section being drawn. */
  private brokenMarks(H: number): string {
    const m = this.mode;
    if (m.kind !== "brokenout") return "";
    const pl = this.placements.get(m.view);
    if (!pl) return "";
    const pts = m.pts.map(q => toSheet(pl, q[0], q[1]));
    if (m.at) pts.push(m.at);
    const tol = this.snapTol();
    let s = pts.length > 1 ? `<polyline class="drw-cut" fill="none" points="${pts.map(q => `${q[0]},${H - q[1]}`).join(" ")}"/>` : "";
    if (m.pts.length >= 3) s += `<circle class="drw-snap" cx="${pts[0][0]}" cy="${H - pts[0][1]}" r="${tol / 2}"/>`;
    return s;
  }

  /** The crop rectangle or break band being drawn. */
  private trimMarks(H: number): string {
    const m = this.mode;
    if (m.kind !== "crop" && m.kind !== "break") return "";
    const pl = this.placements.get(m.view);
    if (!pl) return "";
    const r = viewRect(pl);
    if (m.kind === "crop") {
      if (!m.p1 || !m.at) return "";
      const a = toSheet(pl, m.p1[0], m.p1[1]), b = m.at;
      return `<rect class="drw-cut" x="${Math.min(a[0], b[0])}" y="${H - Math.max(a[1], b[1])}" width="${Math.abs(b[0] - a[0])}" height="${Math.abs(b[1] - a[1])}" fill="none"/>`;
    }
    const line = (k: number) => (m.axis === "u" ? `<line class="drw-cut" x1="${k}" y1="${H - r[1] + 3}" x2="${k}" y2="${H - r[3] - 3}"/>` : `<line class="drw-cut" x1="${r[0] - 3}" y1="${H - k}" x2="${r[2] + 3}" y2="${H - k}"/>`);
    let s = "";
    if (m.a != null) { const [x, y] = toSheet(pl, m.axis === "u" ? m.a : pl.uc, m.axis === "u" ? pl.vc : m.a); s += line(m.axis === "u" ? x : y); }
    if (m.at) s += line(m.axis === "u" ? m.at[0] : m.at[1]);
    return s;
  }

  /** What a section/detail/aux command draws on the sheet before its view exists: the cutting line, circle or picked edge. */
  private modeMarks(H: number): string {
    const m = this.mode;
    if (m.kind === "crop" || m.kind === "break") return this.trimMarks(H);
    if (m.kind === "brokenout") return this.brokenMarks(H);
    if (m.kind === "altpos") return this.altMarks(H);
    if (m.kind !== "section" && m.kind !== "detail" && m.kind !== "aux") return "";
    const at = m.at;
    if (m.kind === "aux" && !m.line) {
      const pick = at ? this.auxPick(m, at) : null, pl = pick && this.placements.get(pick.id);
      if (!pick || !pl) return "";
      const [a, b] = [toSheet(pl, pick.line[0], pick.line[1]), toSheet(pl, pick.line[2], pick.line[3])];
      return `<line class="drw-edge" x1="${a[0]}" y1="${H - a[1]}" x2="${b[0]}" y2="${H - b[1]}"/>`;
    }
    const id = at ? this.kindParent(m, at) : m.parent;
    const pl = id ? this.placements.get(id) : undefined;
    if (!pl || !id) return "";
    const L = (l: Line4, cls: string) => { const [a, b] = [toSheet(pl, l[0], l[1]), toSheet(pl, l[2], l[3])]; return `<line class="${cls}" x1="${a[0]}" y1="${H - a[1]}" x2="${b[0]}" y2="${H - b[1]}"/>`; };
    const dot = (mp: Pt) => { const [x, y] = toSheet(pl, mp[0], mp[1]); return `<circle class="drw-snap" cx="${x}" cy="${H - y}" r="${this.snapTol() / 3}"/>`; };
    let s = "";
    if (m.kind === "section") {
      const poly = (q: Pt[]) => q.length < 2 ? "" : `<polyline class="drw-cut" fill="none" points="${q.map(r => { const [x, y] = toSheet(pl, r[0], r[1]); return `${x},${H - y}`; }).join(" ")}"/>`;
      if (m.line && m.path) { const q: Pt[] = []; for (let i = 0; i + 1 < m.path.length; i += 2) q.push([m.path[i], m.path[i + 1]]); return poly(q); }
      if (m.line) return L(m.line, "drw-cut");
      if (m.how === "off" || m.how === "half" || m.how === "aligned") {
        const pts = m.pts ?? [];
        if (!pts.length) { if (at) { const sp = this.snapIn(id, at); if (sp.snap) s += dot(sp.m); } return s; }
        return poly(at ? [...pts, this.pathPoint(m, id, at)] : pts) + pts.map(dot).join("");
      }
      if (!at) return "";
      const sp = this.snapIn(id, at);
      if (m.how === "2p") { if (m.p1) s += L([m.p1[0], m.p1[1], sp.m[0], sp.m[1]], "drw-cut") + dot(m.p1); }
      else s += L(this.cutLine(id, m.how, sp.m), "drw-cut");
      if (sp.snap) s += dot(sp.m);
    } else if (m.kind === "detail" && m.prof) {
      const pts = m.outline ? Array.from({ length: m.outline.length / 2 }, (_, i): Pt => [m.outline![2 * i], m.outline![2 * i + 1]]) : m.pts ?? [];
      const q = m.outline ? [...pts, pts[0]] : at && pts.length ? [...pts, fromSheet(pl, at[0], at[1])] : pts;
      if (q.length >= 2) s += `<polyline class="drw-cut" fill="none" points="${q.map(r => { const [x, y] = toSheet(pl, r[0], r[1]); return `${x},${H - y}`; }).join(" ")}"/>`;
      if (!m.outline) s += pts.map(dot).join("");
    } else if (m.kind === "detail") {
      if (!m.c) { if (at) { const sp = this.snapIn(id, at); if (sp.snap) s += dot(sp.m); } return s; }
      const [cx, cy] = toSheet(pl, m.c[0], m.c[1]);
      const R = m.r ? m.r * pl.s : at ? Math.hypot(at[0] - cx, at[1] - cy) : 0;
      s += `<circle class="drw-cut" cx="${cx}" cy="${H - cy}" r="${R}"/>` + dot(m.c);
    } else {
      const e = m.line ?? (at ? this.edgeAt(id, at) : null);
      if (e) s += L(e, "drw-edge");
    }
    return s;
  }

  /**
   * What the drawing assistant would do on this sheet (FR-AI-032): one row per step, with the reason it cannot when it
   * cannot. Shown in its dialog before anything changes.
   */
  assistPlan(): AssistItem[] {
    const sh = this.sheet, f = this.facts, annots = sh.annots ?? [];
    const rows: AssistItem[] = [];
    const views = sh.views.length > 0;
    rows.push({ key: "views", label: "Standard 3 views", why: views ? "The sheet has views already" : "" });
    const secWhy = !f ? "The drawing's model is still loading" : sh.views.some(v => v.kind === "section") ? "The sheet has a section already"
      : !(f.topo.holes ?? []).length ? "No inside bores along a model axis" : "";
    rows.push({ key: "section", label: "Section through the bores", why: secWhy });
    const dimWhy = annots.some(a => a.t === "dim") ? "The sheet has dimensions already" : !f?.items.length ? "The model has no dimensions to show" : "";
    rows.push({ key: "dims", label: "Dimensions from the model", why: dimWhy });
    const note = f ? t("Overall size {size} mm", { size: overallSize(f.box, this.ctx().dec) }) : "";
    rows.push({ key: "note", label: "Overall size note", why: annots.some(a => a.t === "note" && a.text === note) ? "The sheet has this note already" : "" });
    const fill = titleFill(this.doc.props, drawingDefaults().props, today());
    const def = drawingDefaults().props, pr = this.doc.props as Record<string, string | undefined>;
    const unset = !Object.keys(fill).length && (!pr.author && !def.author || !pr.company && !def.company);
    rows.push({ key: "title", label: "Date, author and company", why: Object.keys(fill).length ? "" : unset ? "Nothing to fill in: set Author and Company in Settings ▸ Drawings" : "Date, Author and Company are filled in already" });
    return rows;
  }

  /** Sheet views the section planner may cut from: model and projected views whose axes are model axes. */
  private axisViews(): AxisView[] {
    const out: AxisView[] = [];
    for (const v of this.sheet.views) {
      if (v.kind) continue;
      const pl = this.placements.get(v.id);
      if (!pl) continue;
      const r = viewRect(pl), a = viewAxes(viewDir(this.sheet, v));
      out.push({ name: v.name, ...a, area: (r[2] - r[0]) * (r[3] - r[1]) });
    }
    return out;
  }

  /** Clashes that involve something the assistant added (`old` = view and annotation ids there before it ran). */
  private newClashes(old: Set<string>): Clash[] {
    const sh = this.sheet, [bx, by] = titleBlockAt(sh), [tw, th] = tbSize(sh);
    const views = sh.views.flatMap(v => { const q = this.placements.get(v.id); return q ? [{ id: v.id, box: viewRect(q), detail: v.kind === "detail" }] : []; });
    const kinds = new Map((sh.annots ?? []).map(a => [a.id, a.t]));
    const texts = this.annotHits.filter(h => !h.ring && (kinds.get(h.id) === "dim" || kinds.get(h.id) === "note")).map(h => ({ id: h.id, view: h.view, box: h.box }));
    return clashes(views, texts, frameOf(sh), [bx, by, bx + tw, by + th]).filter(c => !old.has(c.a) || (c.b !== undefined && !old.has(c.b)));
  }

  /**
   * The drawing assistant (FR-AI-032): the picked steps as one Undo step "Drawing assistant". When what it added
   * clashes, it tries again at the next smaller scales (with views of its own) and with the next section, and keeps the
   * try with the fewest clashes. Returns those left (none = the sheet reads well), or null when nothing changed.
   */
  async assist(keys: Set<AssistKey>): Promise<{ clashes: Clash[]; added: number } | null> {
    if (!this.facts || !this.store) throw new Error("The drawing's model is still loading");
    const store = this.store, before = JSON.stringify(store.doc), label = "Drawing assistant";
    const sh0 = this.sheet, old = new Set([...sh0.views.map(v => v.id), ...(sh0.annots ?? []).map(a => a.id)]);
    const plan = new Map(this.assistPlan().map(r => [r.key, r]));
    const want = (k: AssistKey) => keys.has(k) && !plan.get(k)!.why;
    const revert = () => { while (JSON.stringify(store.doc) !== before && store.undoLabel) store.undo(); this.renderAll(); };
    const changed = () => JSON.stringify(store.doc) !== before;
    const run = async (scales: [number, number][] | undefined, sec: number) => {
      if (want("views")) {
        const n = this.nextViewNumber();
        await this.runOps([{ op: "std3", names: [0, 1, 2].map(i => `${t("Drawing View")}${n + i}`) as [string, string, string], gap: 40, ...(scales ? { scales } : {}) }], changed(), label);
      }
      let sections = 0;
      if (want("section")) {
        const plans = sectionPlans(this.facts!.topo.holes ?? [], this.axisViews());
        const p = plans[Math.min(sec, plans.length - 1)];
        if (p) {
          const L = nextLetter(this.doc.sheets);
          await this.runOps([{ op: "section", name: `${t("Section View")} ${L}-${L}`, letter: L, of: p.view, through: p.through, dir: p.dir, side: p.dir === "h" ? "below" : "right", auto: true }], changed(), label);
          sections = plans.length;
        }
      }
      if (want("dims")) await this.runOps([{ op: "dims" }], changed(), label);
      const props = want("title") ? titleFill(this.doc.props, drawingDefaults().props, today()) : {};
      const ops: DrawOp[] = Object.keys(props).length ? [{ op: "props", props: props as Record<string, string> }] : [];
      if (want("note")) {
        const text = t("Overall size {size} mm", { size: overallSize(this.facts!.box, this.ctx().dec) });
        const h = TEXT_H, w = textWidth(text, h) + 1, [bx, by] = titleBlockAt(this.sheet), th = tbSize(this.sheet)[1];
        let c: Pt = [bx + 2 + w / 2, by + th + 6 + h / 2];
        if (!this.clearAt(c, w, h * 1.4, 2) || !this.onFrame(c, w, h)) { try { c = this.freeSpot(w, h * 1.4); } catch { c = [bx + 2 + w / 2, by + th + 6 + h / 2]; } }
        ops.push({ op: "note", text, at: [c[0] - w / 2, c[1] - h * 0.4] });
      }
      if (ops.length) await this.runOps(ops, changed(), label);
      return sections;
    };
    let best: { scales?: [number, number][]; sec: number; left: Clash[] } | null = null;
    const tries: { step: number; sec: number }[] = [{ step: 0, sec: 0 }, { step: 0, sec: 1 }, { step: 1, sec: 0 }, { step: 1, sec: 1 }, { step: 2, sec: 0 }, { step: 2, sec: 1 }];
    let chosen = -1, sections = 0;
    for (const tr of tries) {
      if (tr.step && (!want("views") || chosen < 0)) continue;
      if (tr.sec && sections < 2) continue;
      const scales = tr.step ? SCALES.slice(chosen + tr.step) : undefined;
      if (scales && !scales.length) continue;
      if (best) revert();
      sections = Math.max(sections, await run(scales, tr.sec));
      if (!tr.step && !tr.sec) chosen = SCALES.findIndex(s => s[0] === this.sheet.scale[0] && s[1] === this.sheet.scale[1]);
      const left = this.newClashes(old);
      if (!best || left.length < best.left.length) best = { scales, sec: tr.sec, left };
      if (!left.length) break;
    }
    if (!changed()) { this.renderAll(); return null; }
    // The best try may not be the last one made: make it again.
    const cur = this.newClashes(old);
    if (best && cur.length > best.left.length) { revert(); await run(best.scales, best.sec); }
    const sh = this.sheet, added = sh.views.filter(v => !old.has(v.id)).length + (sh.annots ?? []).filter(a => !old.has(a.id)).length;
    this.renderAll();
    this.fit();
    return { clashes: this.newClashes(old), added };
  }

  /** The Drawing assistant command: its dialog, then the steps, then a toast with Undo. */
  private async assistCommand() {
    this.cancelMode();
    if (!this.facts) { toast(t("The drawing's model is still loading.")); return; }
    const keys = await askAssist(this.assistPlan());
    if (!keys) return;
    try {
      const r = await this.assist(keys);
      if (!r) { toast(t("Nothing to add: the sheet has all of it already.")); return; }
      const undo = { label: t("Undo"), run: () => { if (this.store?.undoLabel === "Drawing assistant") { this.store.undo(); this.renderAll(); } } };
      if (r.clashes.length) toast(t("Drawing completed, but {n} items overlap: move them by hand, or undo and use a bigger sheet.", { n: r.clashes.length }), "warn", undo);
      else toast(t("Drawing completed: {n} items added.", { n: r.added }), false, undo);
    } catch (e) { toast(t((e as Error).message), true); }
  }

  /** Standard 3 views (FR-DRW-011): front, top and side, lined up, at a scale that fits. */
  standard3(fresh = false, opts: { scales?: [number, number][]; gap?: number } = {}) {
    if (!this.facts) { toast(t("The drawing's model is still loading.")); return; }
    const sh = this.sheet, [lo, hi] = this.facts.box;
    const dx = hi[0] - lo[0], dy = hi[1] - lo[1], dz = hi[2] - lo[2];
    const f = frameOf(sh), gap = opts.gap ?? 25;
    const ax0 = f[0] + 10, ax1 = f[2] - 10, ay0 = f[1] + tbSize(sh)[1] + 10, ay1 = f[3] - 10;
    const third = sh.projection === "third";
    const [bx, by] = titleBlockAt(sh), [tw, th] = tbSize(sh);
    const auto = fresh || !sh.views.length;
    const area: [number, number, number, number] = [f[0] + 4, f[1] + 4, f[2] - 4, f[3] - 4], tbBox: [number, number, number, number] = [bx - 4, by, bx + tw, by + th + 4];
    let lay = auto ? std3Layout(dx, dy, dz, area, tbBox, third, gap, 8, [], opts.scales) : null, onNew = false;
    if (!auto) {
      // A second set goes beside what is on the sheet, at its scale (drawings exam #27: it was centred on top of the first),
      // else on a new sheet of the same size.
      const avoid = [...sh.views.flatMap(w => { const q = this.placements.get(w.id); return q ? [viewRect(q)] : []; }), ...this.annotHits.filter(h => !h.ring).map(h => h.box)];
      // Clear of everything on the sheet taken as one box, so the two sets never interleave.
      const all: [number, number, number, number] = avoid.reduce((b, r) => [Math.min(b[0], r[0]), Math.min(b[1], r[1]), Math.max(b[2], r[2]), Math.max(b[3], r[3])], [Infinity, Infinity, -Infinity, -Infinity]);
      lay = std3Layout(dx, dy, dz, area, tbBox, third, gap, 8, avoid.length ? [all] : [], [sh.scale]);
      if (!lay) { onNew = true; lay = std3Layout(dx, dy, dz, area, tbBox, third, gap); }
    }
    const s = lay ? lay.scale : auto || onNew ? fitScale(dx + dy, dz + dy, (ax1 - ax0 - gap) * 0.85, (ay1 - ay0 - gap) * 0.85) : sh.scale;
    const k = s[0] / s[1];
    const Wg = k * (dx + dy) + gap, Hg = k * (dz + dy) + gap;
    const gx = lay ? lay.gx : (ax0 + ax1) / 2 - Wg / 2, gy = lay ? lay.gy : (ay0 + ay1) / 2 - Hg / 2;
    const front: [number, number] = third ? [gx + k * dx / 2, gy + k * dz / 2] : [gx + k * dx / 2, gy + k * dy + gap + k * dz / 2];
    const top: [number, number] = third ? [front[0], gy + k * dz + gap + k * dy / 2] : [front[0], gy + k * dy / 2];
    const side: [number, number] = [gx + k * dx + gap + k * dy / 2, front[1]];
    const fid = uid("v_");
    const n = this.nextViewNumber();
    this.store!.change("Standard 3 views", d => {
      if (onNew) { d.sheets.push(newSheet(d.sheets.length + 1, this.sheet)); d.sheets[d.sheets.length - 1].views = []; }
      const S = d.sheets[onNew ? d.sheets.length - 1 : this.sheetIdx];
      S.scale = s;
      S.views.push(
        { id: fid, name: `${t("Drawing View")}${n}`, orient: "front", x: round(front[0]), y: round(front[1]), style: "hlv" },
        { id: uid("v_"), name: `${t("Drawing View")}${n + 1}`, parent: fid, side: [0, third ? 1 : -1], x: round(top[0]), y: round(top[1]), style: "hlv" },
        { id: uid("v_"), name: `${t("Drawing View")}${n + 2}`, parent: fid, side: [1, 0], x: round(side[0]), y: round(side[1]), style: "hlv" },
      );
    });
    this.sel = fid;
    if (onNew) {
      this.sheetIdx = this.doc.sheets.length - 1;
      toast(t("No room left on the sheet: the views went on {name}.", { name: sheetName(this.sheet) }));
      this.fit();
    }
    this.renderAll();
  }

  private async deleteSel() {
    const id = this.sel;
    if (!id) return;
    const kids = this.sheet.views.filter(v => v.parent === id);
    if (kids.length && !(await confirmModal(t("Delete the view and the {n} views projected from it?", { n: kids.length }), t("Delete"), t("Delete view")))) return;
    const gone = new Set<string>([id]);
    let grew = true;
    while (grew) { grew = false; for (const v of this.sheet.views) if (v.parent && gone.has(v.parent) && !gone.has(v.id)) { gone.add(v.id); grew = true; } }
    this.sel = null;
    this.store!.change("Delete view", d => {
      const S = d.sheets[this.sheetIdx];
      S.views = S.views.filter(v => !gone.has(v.id));
      if (S.annots) S.annots = S.annots.filter(a => !a.view || !gone.has(a.view));
    });
  }

  // ---------- tree, properties, tabs ----------

  /** Annotation groups opened in the tree ("<view id>", "" = the sheet's own); view-only. */
  private treeOpen = new Set<string>();
  /** The annotation whose group the tree last opened for it, so the user can fold it again. */
  private treeShown: string | null = null;
  /** The annotation under the pointer in the tree, outlined on the sheet. */
  private hoverA: string | null = null;

  private renderTree() {
    const host = this.el.querySelector<HTMLElement>(".drw-tree")!;
    const sh = this.sheet, groups = new Map<string, Annot[]>();
    for (const a of sh.annots ?? []) { const k = a.view ?? ""; if (!groups.has(k)) groups.set(k, []); groups.get(k)!.push(a); }
    const sa = this.selA ? this.annot(this.selA) : undefined;
    // A pick on the sheet opens the annotation's group once, so the selected row shows.
    if (sa && this.selA !== this.treeShown) { this.treeOpen.add(sa.view ?? ""); this.treeShown = this.selA; }
    if (!sa) this.treeShown = null;
    const pad = (depth: number) => `style="padding-left:${12 + depth * 14}px"`;
    const annRows = (key: string, depth: number): string => {
      const list = groups.get(key);
      if (!list?.length) return "";
      const open = this.treeOpen.has(key);
      let s = `<div role="treeitem" tabindex="-1" aria-expanded="${open}" class="drw-ti grp" data-tw="${esc(key)}" ${pad(depth)}><span class="drw-tw">${CHEVRON}</span><span>${esc(t(key ? "Annotations" : "Sheet annotations"))}</span><small>${list.length}</small></div>`;
      if (!open) return s;
      s += `<div role="group">`;
      for (const a of list) {
        const on = a.id === this.selA, gone = this.dangling.has(a.id), tool = annotTool(a);
        s += `<div role="treeitem" tabindex="${on ? 0 : -1}" aria-selected="${on}" class="drw-ti ann${on ? " on" : ""}${gone ? " dangle" : ""}" data-sela="${a.id}" ${pad(depth + 1)}>${AICON[tool] ?? AICON.note}<span>${esc(t(ANNOT_GROUPS.flatMap(g => g.tools).find(x => x[0] === tool)?.[1] ?? "Annotation"))}</span>`
          + (gone ? `<small title="${esc(t("Its model edge is gone: pick it again or delete it."))}">${esc(t("Dangling"))}</small>` : annotHint(a) ? `<small translate="no">${esc(annotHint(a))}</small>` : "") + `</div>`;
      }
      return s + `</div>`;
    };
    const item = (v: DrawingView, depth: number): string => {
      const kind = v.kind ? t(KIND_NAMES[v.kind]) : v.parent ? t("Projected") : t(ORIENT_NAMES[v.orient ?? "front"]);
      const icon = v.kind ? ICON[v.kind === "section" ? "section" : v.kind === "detail" ? "detail" : "aux"] : v.parent ? ICON.proj : ICON.model;
      let s = `<div role="treeitem" tabindex="${v.id === this.sel ? 0 : -1}" aria-selected="${v.id === this.sel}" class="drw-ti${v.id === this.sel ? " on" : ""}" data-sel="${v.id}" ${pad(depth)}>${icon}<span translate="no">${esc(v.name)}</span><small>${esc(kind)}</small></div>`;
      s += annRows(v.id, depth + 1);
      for (const c of sh.views) if (c.parent === v.id) s += item(c, depth + 1);
      return s;
    };
    // Rebuilding the rows drops the focus a row click gave the tree; keep it there, on the selected row, so Delete
    // (and the arrow keys) still reach the tree, as after a click in a CAD app's feature tree.
    const hadFocus = host.contains(document.activeElement);
    const top = !this.sel && !this.selA;
    host.innerHTML = `<div role="treeitem" tabindex="${top ? 0 : -1}" aria-selected="${top}" class="drw-ti sheet${top ? " on" : ""}" data-sel="">${ICON.hlr}<span>${esc(sheetName(sh))}</span><small>${esc(sh.size === "custom" ? t("Custom") : sh.size)} · ${scaleText(sh.scale)}</small></div>`
      + sh.views.filter(v => !v.parent || !findView(sh, v.parent)).map(v => item(v, 1)).join("")
      // Annotations of views that are gone stay listed with the sheet's own, so they can still be picked and deleted.
      + annRows("", 1) + [...groups.keys()].filter(k => k && !findView(sh, k)).map(k => annRows(k, 1)).join("");
    const on = host.querySelector<HTMLElement>(".drw-ti.on");
    if (hadFocus) on?.focus({ preventScroll: true });
    // Bring the selected row into the side panel's view; only the panel scrolls (scrollIntoView would move the page too).
    const pane = host.closest<HTMLElement>("aside");
    if (on && pane && pane.scrollHeight > pane.clientHeight) {
      const r = on.getBoundingClientRect(), b = pane.getBoundingClientRect();
      if (r.top < b.top) pane.scrollTop -= b.top - r.top; else if (r.bottom > b.bottom) pane.scrollTop += r.bottom - b.bottom;
    }
    // The status bar says what the selection takes (drag, Delete, Esc).
    this.renderStatus();
  }

  /** Opens or folds an annotation group of the tree. */
  private toggleTreeGroup(key: string, open = !this.treeOpen.has(key)) {
    if (open) this.treeOpen.add(key); else this.treeOpen.delete(key);
    const host = this.el.querySelector<HTMLElement>(".drw-tree")!, had = host.contains(document.activeElement);
    this.renderTree();
    if (had) host.querySelector<HTMLElement>(`[data-tw="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
  }

  /** Arrow keys in the drawing tree: up/down select the next row, right/left open and fold groups (WAI-ARIA tree). */
  private treeKey(e: KeyboardEvent) {
    const host = this.el.querySelector<HTMLElement>(".drw-tree");
    const row = (e.target as HTMLElement).closest?.<HTMLElement>(".drw-ti");
    if (!host || !row || !host.contains(row) || e.ctrlKey || e.metaKey || e.altKey) return;
    const rows = [...host.querySelectorAll<HTMLElement>(".drw-ti")], i = rows.indexOf(row);
    const go = (r: HTMLElement | undefined) => { if (!r) return; if (r.dataset.tw !== undefined) r.focus(); else r.click(); };
    const tw = row.dataset.tw;
    if (e.key === "ArrowDown") go(rows[i + 1]);
    else if (e.key === "ArrowUp") go(rows[i - 1]);
    else if (e.key === "Home") go(rows[0]);
    else if (e.key === "End") go(rows[rows.length - 1]);
    else if (e.key === "ArrowRight" && tw !== undefined) { if (this.treeOpen.has(tw)) go(rows[i + 1]); else this.toggleTreeGroup(tw, true); }
    else if (e.key === "ArrowLeft" && tw !== undefined) this.toggleTreeGroup(tw, false);
    else if (e.key === "ArrowLeft" && row.dataset.sela) { const a = this.annot(row.dataset.sela); host.querySelector<HTMLElement>(`[data-tw="${CSS.escape(a?.view ?? "")}"]`)?.focus(); }
    else if ((e.key === "Enter" || e.key === " ") && tw !== undefined) this.toggleTreeGroup(tw);
    else return;
    e.preventDefault(); e.stopPropagation();
  }

  /** The pointer over a tree row outlines that view or annotation on the sheet. */
  private treeHover(e: PointerEvent, leave: boolean) {
    const r = leave ? null : (e.target as HTMLElement).closest?.<HTMLElement>(".drw-tree [data-sel], .drw-tree [data-sela]");
    // Only the tree's own rows: the sheet keeps its hover from the pointer (onMove).
    if (!r && !this.treeHov) return;
    const v = r?.dataset.sel || null, a = r?.dataset.sela || null;
    this.treeHov = !!r;
    if (v === this.hover && a === this.hoverA) return;
    this.hover = v; this.hoverA = a;
    this.renderOverlay();
  }
  private treeHov = false;

  /** The Custom… scale box being typed into ("v" view, "s" sheet): kept across re-renders of the panel. */
  private cscale: { k: "v" | "s"; val: string; focus: boolean } | null = null;

  private renderProps() { keepPlace(this.el.querySelector<HTMLElement>(".drw-props"), () => this.renderProps0()); }
  private renderProps0() {
    const keep = this.cscale, box0 = this.el.querySelector<HTMLInputElement>(".drw-cscale");
    if (keep && box0) { keep.val = box0.value; keep.focus = document.activeElement === box0; }
    this.renderPropsOnly();
    this.syncViewTools();
    this.dressProps();
    const sel = keep && this.el.querySelector<HTMLSelectElement>(`.drw-props select[data-${keep.k}="scale"]`);
    if (keep && sel) { sel.value = "custom"; this.addScaleBox(sel, keep, box0?.dataset[keep.k] === "scale" ? box0 : null); } else this.cscale = null;
  }

  /** Why a view command cannot run on the selection, "" when it can. */
  private viewToolWhy(k: ViewTool): string {
    const v = this.sel ? findView(this.sheet, this.sel) : null;
    if (!v) return "Select a view on the sheet first.";
    switch (k) {
      case "crop": case "break": return v.kind === "detail" ? "A detail view cannot be cropped or broken." : "";
      case "brokenout": return v.kind === "detail" || v.kind === "section" ? "Not on a section or detail view: select a model, projected or auxiliary view." : "";
      case "altpos": return this.doc.source.kind !== "asm" ? "Alternate positions are for drawings of an assembly." : v.kind === "detail" || v.kind === "section" ? "Not on a section or detail view: select a model, projected or auxiliary view." : "";
      case "valign": return !v.parent || v.kind === "detail" ? "Only a view made from another view lines up with it." : "";
      case "dspace": return (this.sheet.annots ?? []).some(a => a.t === "dim" && a.view === v.id && (a.k === "h" || a.k === "v")) ? "" : "The selected view has no horizontal or vertical dimensions.";
      default: return "";
    }
  }

  /** Turns the view commands on the command bar on or off for the selection; an off one keeps its reason for the tooltip and a click. */
  private syncViewTools() {
    for (const b of this.el.querySelectorAll<HTMLElement>(".drw-cmds [data-vt]")) {
      const why = this.viewToolWhy(b.dataset.vt as ViewTool);
      const tip = b.dataset.tip ?? (b.dataset.tip = b.title);
      if (why) { b.setAttribute("aria-disabled", "true"); b.dataset.why = why; b.setAttribute("aria-description", t(why)); b.title = tip; }
      else { b.removeAttribute("aria-disabled"); delete b.dataset.why; b.removeAttribute("aria-description"); b.title = tip; }
    }
    // Alignment ▾ offers the change, not the state the view is in.
    const v = this.sel ? findView(this.sheet, this.sel) : null;
    for (const [a, on] of [["unalign", !v?.free], ["align", !!v?.free]] as const) {
      const it = this.el.querySelector<HTMLElement>(`.drw-cmds .drw-menu [data-a="${a}"]`);
      if (!it) continue;
      if (on) { it.removeAttribute("aria-disabled"); delete it.dataset.why; }
      else { it.setAttribute("aria-disabled", "true"); it.dataset.why = a === "align" ? "The view is lined up already." : "The view moves on its own already."; }
    }
  }

  /** Puts the Custom… box under the scale list; `reuse` = the box already there, moved over so the element typed into stays the same. */
  private addScaleBox(sel: HTMLSelectElement, c: { k: "v" | "s"; val: string; focus: boolean }, reuse: HTMLInputElement | null = null) {
    if (reuse) {
      sel.closest("label")?.after(reuse);
      if (c.focus && document.activeElement !== reuse) reuse.focus();
      return;
    }
    const box = document.createElement("input");
    box.dataset[c.k] = "scale";
    box.className = "drw-cscale";
    box.value = c.val;
    box.placeholder = "1:3";
    box.setAttribute("aria-label", t("Scale, for example 1:3 or 3:2"));
    box.title = t("Scale, for example 1:3 or 3:2");
    sel.closest("label")?.after(box);
    if (c.focus) box.focus();
  }

  /** Shows one command bar tab's buttons (View Layout, Annotation, Sketch); the choice is remembered. */
  private tabTool: string | null = null;
  private showCmdTab(tab: string, keep = false) {
    if (!CMD_TABS.some(x => x[0] === tab)) tab = "layout";
    for (const x of this.el.querySelectorAll<HTMLElement>("[data-ctab]")) {
      const on = x.dataset.ctab === tab;
      x.classList.toggle("on", on); x.setAttribute("aria-selected", String(on)); x.tabIndex = on ? 0 : -1;
    }
    for (const g of this.el.querySelectorAll<HTMLElement>("[data-cpane]")) g.hidden = g.dataset.cpane !== tab;
    if (keep) try { localStorage.setItem("mc:drwTab", tab); } catch { /* storage off */ }
  }

  /** Folds the palette panes away (or back), so the tree and the properties get the room; remembered. */
  private foldPalette(fold: boolean) {
    const side = this.el.querySelector<HTMLElement>(".drw-side")!, b = this.el.querySelector<HTMLElement>(".drw-palfold")!;
    if (side.classList.contains("palfold") === fold) return;
    side.classList.toggle("palfold", fold);
    b.setAttribute("aria-expanded", String(!fold));
    const tip = t(fold ? "Show the palette" : "Fold the palette");
    b.setAttribute("aria-label", tip); b.title = tip;
    try { localStorage.setItem("mc:drwPalFold", fold ? "1" : "0"); } catch { /* storage off */ }
  }

  private foldGroup(b: HTMLElement) {
    const fs = b.closest("fieldset")!, fold = !fs.classList.contains("folded");
    fs.classList.toggle("folded", fold);
    b.setAttribute("aria-expanded", String(!fold));
    const folded = readFolds();
    if (fold) folded.add(b.dataset.fold!); else folded.delete(b.dataset.fold!);
    try { localStorage.setItem("mc:drwFolds", JSON.stringify([...folded])); } catch { /* storage off */ }
  }

  /** What the properties show, as a property panel title: icon, name and kind, and the key its folds are kept under. */
  private pmTitle(): { icon: string; name: string; kind: string; key: string; own: boolean } {
    const sa = this.selA ? this.annot(this.selA) : undefined;
    if (sa) {
      const tool = annotTool(sa);
      return { icon: AICON[tool] ?? AICON.note, name: t(ANNOT_GROUPS.flatMap(g => g.tools).find(x => x[0] === tool)?.[1] ?? "Annotation"), kind: t("Annotation"), key: `a:${sa.t}`, own: false };
    }
    const v = this.sel ? findView(this.sheet, this.sel) : null;
    if (v) return {
      icon: v.kind ? ICON[v.kind === "section" ? "section" : v.kind === "detail" ? "detail" : "aux"] : v.parent ? ICON.proj : ICON.model,
      name: v.name, kind: v.kind ? t(KIND_VIEW[v.kind]) : v.parent ? t("Projected view") : t("Model view"), key: `v:${v.kind ?? "model"}`, own: true,
    };
    return { icon: ICON.hlr, name: sheetName(this.sheet), kind: t("Sheet"), key: "s", own: true };
  }

  /** Property panel look: a title row (✕ goes back to the sheet) and groups that fold on their title, remembered per kind. */
  private dressProps() {
    const host = this.el.querySelector<HTMLElement>(".drw-props")!;
    const h = this.pmTitle(), selected = !!(this.selA || this.sel);
    const head = document.createElement("div");
    head.className = "drw-pm-head";
    head.innerHTML = `<span class="drw-pm-ic">${h.icon}</span><span class="drw-pm-t"><b${h.own ? ' translate="no"' : ""}>${esc(h.name)}</b><small>${esc(h.kind)}</small></span>`
      + (this.selA && this.annot(this.selA) && canPaint(this.annot(this.selA)!) ? `<button class="icon drw-pm-paint${this.painter ? " on" : ""}" data-a="fpaint" aria-pressed="${!!this.painter}" aria-label="${esc(t("Format painter"))}" title="${esc(t("Format painter: copy this annotation's look to others"))}">🖌</button>` : "")
      + (this.selA && (() => { const a = this.annot(this.selA!); return a?.t === "dim" && (a.k === "h" || a.k === "v"); })() ? `<button class="icon drw-pm-paint${this.aligner ? " on" : ""}" data-a="dalign" aria-pressed="${!!this.aligner}" aria-label="${esc(t("Align dimensions"))}" title="${esc(t("Align: click other dimensions to put them on this one's line"))}">⇉</button>` : "")
      + (selected ? `<button class="icon drw-pm-x" data-a="pmclose" aria-label="${esc(t("Close (Esc)"))}" title="${esc(t("Close (Esc)"))}">✕</button>` : "");
    host.prepend(head);
    const folded = readFolds();
    host.querySelectorAll<HTMLElement>(":scope > fieldset.pm-group > legend").forEach((lg, i) => {
      if (lg.children.length) return;
      const key = `${h.key}:${i}`, fold = folded.has(key);
      lg.innerHTML = `<button type="button" class="drw-fold" data-fold="${key}" aria-expanded="${!fold}">${lg.innerHTML}</button>`;
      lg.parentElement!.classList.toggle("folded", fold);
    });
    // A new selection brings its properties into sight, as a CAD app swaps in the property panel.
    const at = `${h.key}|${this.selA ?? this.sel ?? ""}`;
    if (at !== this.pmAt) {
      this.pmAt = at;
      const side = this.el.querySelector<HTMLElement>(".drw-side")!;
      if (selected && head.offsetTop > side.scrollTop + side.clientHeight - 120) side.scrollTop = head.offsetTop - 8;
    }
  }
  private pmAt = "";

  private renderPropsOnly() {
    const host = this.el.querySelector<HTMLElement>(".drw-props")!;
    const sh = this.sheet;
    const sa = this.selA ? this.annot(this.selA) : undefined;
    if (sa) { host.innerHTML = this.annotProps(sa); return; }
    const v = this.sel ? findView(sh, this.sel) : null;
    if (v) {
      const own = v.scale ? scaleText(v.scale) : "";
      const style = v.style ?? "hlv", tan = v.tangent ?? "visible";
      host.innerHTML = `
        <fieldset class="pm-group"><legend>${esc(t("Drawing view"))}</legend>
          <label class="drw-f">${esc(t("Name"))}<input data-v="name" value="${esc(v.name)}" translate="no"></label>
          ${v.kind ? this.kindProps(v) : v.parent ? `<p class="drw-note">${esc(t("Projected from {name}", { name: findView(sh, v.parent)?.name ?? "?" }))}</p>` : `
          <label class="drw-f">${esc(t("Orientation"))}<select data-v="orient">${(Object.keys(ORIENT_NAMES) as Orient[]).map(o => `<option value="${o}"${o === (v.orient ?? "front") ? " selected" : ""}>${esc(t(ORIENT_NAMES[o]))}</option>`).join("")}</select></label>`}
          ${this.configField(v)}${this.onlyField(v)}
        </fieldset>
        <fieldset class="pm-group"><legend>${esc(t("Scale"))}</legend>
          <label class="drw-f">${esc(t("Scale"))}<select data-v="scale"><option value="">${esc(v.parent ? t("Parent's scale") : t("Sheet scale ({s})", { s: scaleText(sh.scale) }))}</option>${SCALES.map(s => `<option value="${scaleText(s)}"${own === scaleText(s) ? " selected" : ""}>${scaleText(s)}</option>`).join("")}${own && !SCALES.some(s => scaleText(s) === own) ? `<option value="${own}" selected>${own}</option>` : ""}<option value="custom">${esc(t("Custom…"))}</option></select></label>
        </fieldset>
        <fieldset class="pm-group"><legend>${esc(t("Display style"))}</legend>
          <div class="seg drw-seg" role="radiogroup" aria-label="${esc(t("Display style"))}">
            ${(["hlv", "hlr", "wire", "shaded", "shadedEdges"] as DisplayStyle[]).filter(s => v.kind !== "section" || !s.startsWith("shaded")).map(s => `<button role="radio" aria-checked="${s === style}" class="${s === style ? "on" : ""}" data-style="${s}" title="${esc(t(STYLE_NAMES[s]))}" aria-label="${esc(t(STYLE_NAMES[s]))}">${ICON[s]}</button>`).join("")}
          </div>
          <label class="drw-f">${esc(t("Tangent edges"))}<select data-v="tangent">${(["visible", "thin", "hidden"] as TangentEdges[]).map(s => `<option value="${s}"${s === tan ? " selected" : ""}>${esc(t(TAN_NAMES[s]))}</option>`).join("")}</select></label>
          <label class="drw-chk"><input type="checkbox" data-v="label"${v.label ? " checked" : ""}> ${esc(t("Show the view label"))}</label>
          <label class="drw-chk"><input type="checkbox" data-v="marks"${v.marks !== false ? " checked" : ""}> ${esc(t("Centre marks and centrelines"))}</label>
          ${v.marks !== false ? `<label class="drw-chk"><input type="checkbox" data-v="bolts"${v.bolts !== false ? " checked" : ""}> ${esc(t("Bolt circles"))}</label><label class="drw-chk"><input type="checkbox" data-v="rows"${v.rows !== false ? " checked" : ""}> ${esc(t("Hole rows"))}</label>` : ""}
          <label class="drw-chk"><input type="checkbox" data-v="threads"${v.threads !== false ? " checked" : ""}> ${esc(t("Cosmetic threads"))}</label>
          <label class="drw-chk"><input type="checkbox" data-v="sketches"${v.sketches ? " checked" : ""}> ${esc(t("Sketches"))}</label>
          ${this.factsOf(v.id)?.topo.com ? `<label class="drw-chk" title="${esc(t("Mark the model's centre of mass; dimensions can measure from it"))}"><input type="checkbox" data-v="com"${v.com ? " checked" : ""}> ${esc(t("Centre of mass"))}</label>` : ""}
        </fieldset>
        ${v.parent && (v.kind !== "detail") ? `<fieldset class="pm-group"><legend>${esc(t("Alignment"))}</legend>
          <p class="drw-note">${esc(v.free ? t("Moves on its own.") : t("Lined up with {name}.", { name: findView(sh, v.parent)?.name ?? "?" }))}</p>
        </fieldset>` : ""}
        ${v.kind !== "detail" && (v.crop || v.breaks?.length) ? `<fieldset class="pm-group drw-trim"><legend>${esc(t("Crop and break"))}</legend>
          ${v.crop ? `<div class="row drw-state"><span class="drw-note">${esc(t("Cropped"))}</span><button class="btn small" data-a="uncrop">${esc(t("Remove crop"))}</button></div>` : ""}
          ${v.breaks?.length ? `<div class="row drw-state"><span class="drw-note">${esc(t("{n} break|{n} breaks", { n: v.breaks.length }))}</span><button class="btn small" data-a="unbreak">${esc(t("Remove breaks"))}</button></div>` : ""}
        </fieldset>` : ""}
        ${v.kind === "detail" || v.kind === "section" || !v.broken ? "" : this.brokenProps(v)}
        ${v.kind === "detail" || v.kind === "section" || this.doc.source.kind !== "asm" || !v.alt?.length ? "" : this.altProps(v)}`;
      return;
    }
    const f = this.fields();
    host.innerHTML = `
      <fieldset class="pm-group"><legend>${esc(t("Sheet"))}</legend>
        <label class="drw-f">${esc(t("Name"))}<input data-s="name" value="${esc(sheetName(sh))}" translate="no"></label>
        <label class="drw-f">${esc(t("Size"))}<select data-s="size">${SIZE_LIST.map(s => `<option value="${s}"${sh.size === s ? " selected" : ""}>${s}</option>`).join("")}</select></label>
        <div class="seg drw-seg" role="radiogroup" aria-label="${esc(t("Orientation"))}">
          <button role="radio" data-orientation="land" aria-checked="${!sh.portrait}" class="${sh.portrait ? "" : "on"}">${esc(t("Landscape"))}</button><button role="radio" data-orientation="port" aria-checked="${!!sh.portrait}" class="${sh.portrait ? "on" : ""}">${esc(t("Portrait"))}</button>
        </div>
        <label class="drw-f">${esc(t("Scale"))}<select data-s="scale">${SCALES.map(s => `<option value="${scaleText(s)}"${scaleText(sh.scale) === scaleText(s) ? " selected" : ""}>${scaleText(s)}</option>`).join("")}${SCALES.some(s => scaleText(s) === scaleText(sh.scale)) ? "" : `<option selected value="${scaleText(sh.scale)}">${scaleText(sh.scale)}</option>`}<option value="custom">${esc(t("Custom…"))}</option></select></label>
        <label class="drw-f">${esc(t("Projection"))}<select data-s="projection"><option value="first"${sh.projection === "first" ? " selected" : ""}>${esc(t("First angle (ISO)"))}</option><option value="third"${sh.projection === "third" ? " selected" : ""}>${esc(t("Third angle (ANSI)"))}</option></select></label>
        <label class="drw-f">${esc(t("Sheet format"))}<select data-s="format">${this.formatOptions(sh)}</select></label>
        ${sh.format === "gost" ? "" : `<div class="row"><button class="btn small" data-a="tbedit">${esc(sh.tb ? t("Edit title block…") : t("New title block…"))}</button></div>`}
      </fieldset>
      <fieldset class="pm-group drw-style"><legend>${esc(t("Drafting style"))}</legend>
        <label class="drw-f">${esc(t("Text height"))}<select data-st="text">${[2.5, 3.5, 5].map(h => `<option value="${h}"${(this.doc.style?.text ?? 3.5) === h ? " selected" : ""}>${String(h).replace(".", lang() === "ru" ? "," : ".")} ${esc(t("mm"))}</option>`).join("")}</select></label>
        <label class="drw-f">${esc(t("Arrowheads"))}<select data-st="arrow">${(["filled", "open", "dot", "tick"] as const).map(k => `<option value="${k}"${(this.doc.style?.arrow ?? "filled") === k ? " selected" : ""}>${esc(t(ARROW_NAMES[k]))}</option>`).join("")}</select></label>
        <label class="drw-f">${esc(t("Line group"))}<select data-st="lines">${[0.25, 0.35, 0.5, 0.7].map(w => `<option value="${w}"${(this.doc.style?.lines ?? 0.35) === w ? " selected" : ""}>${String(w).replace(".", lang() === "ru" ? "," : ".")} ${esc(t("mm"))}</option>`).join("")}</select></label>
        <label class="drw-f">${esc(t("Linear decimals"))}<select data-st="lin"><option value=""${this.doc.style?.lin == null ? " selected" : ""}>${esc(t("Auto"))}</option>${[0, 1, 2, 3, 4].map(n => `<option value="${n}"${this.doc.style?.lin === n ? " selected" : ""}>${n}</option>`).join("")}</select></label>
        <label class="drw-f">${esc(t("Angle decimals"))}<select data-st="ang"><option value=""${this.doc.style?.ang == null ? " selected" : ""}>${esc(t("Auto"))}</option>${[0, 1, 2, 3, 4].map(n => `<option value="${n}"${this.doc.style?.ang === n ? " selected" : ""}>${n}</option>`).join("")}</select></label>
        <label class="drw-f">${esc(t("Extension line gap"))}<select data-st="extGap">${[0, 0.5, 1, 1.5, 2].map(v => `<option value="${v === 1 ? "" : v}"${(this.doc.style?.extGap ?? 1) === v ? " selected" : ""}>${String(v).replace(".", lang() === "ru" ? "," : ".")} ${esc(t("mm"))}</option>`).join("")}</select></label>
        <label class="drw-f">${esc(t("Extension past the dimension line"))}<select data-st="extOver">${[1, 1.5, 2, 3].map(v => `<option value="${v === 2 ? "" : v}"${(this.doc.style?.extOver ?? 2) === v ? " selected" : ""}>${String(v).replace(".", lang() === "ru" ? "," : ".")} ${esc(t("mm"))}</option>`).join("")}</select></label>
        <label class="drw-f">${esc(t("Default tolerance (±)"))}<input data-st="tol" inputmode="decimal" value="${this.doc.style?.tol ?? ""}" placeholder="${esc(t("None"))}"></label>
        <label class="drw-f">${esc(t("Default angle tolerance (±°)"))}<input data-st="atol" inputmode="decimal" value="${this.doc.style?.atol ?? ""}" placeholder="${esc(t("None"))}"></label>
        <label class="drw-f">${esc(t("Dual dimensions"))}<select data-st="dual"><option value=""${this.doc.style?.dual ? "" : " selected"}>${esc(t("Off"))}</option><option value="in"${this.doc.style?.dual === "in" ? " selected" : ""}>${esc(t("Inches in brackets"))}</option></select></label>
        ${this.doc.style?.dual ? `<label class="drw-f">${esc(t("Inch decimals"))}<select data-st="dualPrec">${[1, 2, 3, 4].map(n => `<option value="${n}"${(this.doc.style?.dualPrec ?? 3) === n ? " selected" : ""}>${n}</option>`).join("")}</select></label>` : ""}
      </fieldset>
      <fieldset class="pm-group"><legend>${esc(t("Title block"))}</legend>
        ${this.propViewField(sh)}
        ${editableOf(sh).map(k => `<label class="drw-f">${esc(t(FIELD_LABEL[k]))}<input data-f="${k}" value="${esc(this.doc.props[k] ?? "")}" placeholder="${esc(String(f[k] ?? ""))}"${k === "litera" ? ' maxlength="3"' : ""} translate="no"></label>`).join("")}
      </fieldset>
      <div class="row"><button class="btn small" data-a="addsheet">${esc(t("Add sheet"))}</button>${this.doc.sheets.length > 1 ? `<button class="btn small danger" data-a="delsheet">${esc(t("Delete sheet"))}</button>` : ""}</div>
      <div class="row"><button class="btn small" data-a="drwdefault" title="${esc(t("New drawings start with this sheet size, title block, projection and drafting style. Settings ▸ Drawings changes them too."))}">${esc(t("Use for new drawings"))}</button></div>`;
  }

  private renderTabs() {
    const host = this.el.querySelector<HTMLElement>(".drw-tabs")!;
    host.innerHTML = `<div class="drw-tablist" role="tablist" aria-label="${esc(t("Sheets"))}">${this.doc.sheets.map((s, i) => `<button role="tab" aria-selected="${i === this.sheetIdx}" tabindex="${i === this.sheetIdx ? 0 : -1}" class="${i === this.sheetIdx ? "on" : ""}" data-sheet="${i}">${esc(sheetName(s))}</button>`).join("")}</div>`
      + `<button class="drw-addsheet" data-a="addsheet" aria-label="${esc(t("Add sheet"))}" title="${esc(t("Add sheet"))}">+</button>`;
  }

  private onClick(e: MouseEvent) {
    const b = (e.target as HTMLElement).closest<HTMLElement>("button, [data-sel], [data-sela], [data-tw]");
    if (!b || !this.store) return;
    const a = b.dataset.a;
    if (b.dataset.tw !== undefined) { this.toggleTreeGroup(b.dataset.tw); return; }
    if (b.dataset.sela) { this.cancelMode(); this.sel = null; this.selA = b.dataset.sela; this.renderTree(); this.renderProps(); this.renderOverlay(); return; }
    if (b.dataset.sel !== undefined) { this.cancelMode(); this.selA = null; this.sel = b.dataset.sel || null; this.renderTree(); this.renderProps(); this.renderOverlay(); return; }
    if (b.dataset.ctab) { this.closeMenus(); this.showCmdTab(b.dataset.ctab, true); return; }
    // A view command that cannot run says why instead of doing nothing.
    if (b.getAttribute("aria-disabled") === "true") { this.closeMenus(); toast(t(b.dataset.why ?? "")); return; }
    if (a === "palfold") { this.foldPalette(!this.el.querySelector(".drw-side")!.classList.contains("palfold")); return; }
    if (a === "pmclose") { this.cancelMode(); this.selA = null; this.sel = null; this.renderTree(); this.renderProps(); this.renderOverlay(); return; }
    if (b.dataset.fold) { this.foldGroup(b); return; }
    if (b.dataset.orient) { this.closeMenus(); this.startModel(b.dataset.orient as Orient); return; }
    if (b.dataset.flatview) { this.closeMenus(); this.startModel("top", FLAT_CONFIG); return; }
    if (b.dataset.cut) { this.closeMenus(); this.startKind("section", b.dataset.cut as "h"); return; }
    if (b.dataset.det) { this.closeMenus(); this.startKind("detail", "h", b.dataset.det === "profile"); return; }
    if (b.dataset.an) {
      this.closeMenus();
      const an = b.dataset.an;
      if (an === "items") void this.insertItems(); else if (an === "rev") this.insertTable("rev"); else if (an === "table") this.insertTable("general"); else if (an === "bom") this.insertBom(); else if (an === "auto") void this.autoBalloon(); else if (an === "chain" || an === "base" || an === "ord") this.startAnnot("dimset", an); else this.startAnnot(an as AnnotMode["kind"]);
      return;
    }
    if (b.dataset.unstack !== undefined) {
      const i = +b.dataset.unstack;
      this.setAnnot("Stacked balloon", a => { if (a.t !== "balloon" || !a.stack) return; a.stack.splice(i, 1); if (!a.stack.length) delete a.stack; });
      return;
    }
    if (b.dataset.trow || b.dataset.tcol) {
      const add = (b.dataset.trow ?? b.dataset.tcol) === "+", col = !!b.dataset.tcol;
      this.setAnnot(col ? "Table column" : "Table row", a => {
        if (a.t !== "table") return;
        if (col) { if (add) { a.cols.push(`Column ${a.cols.length + 1}`); a.rows.forEach(r => r.push("")); } else if (a.cols.length > 1) { a.cols.pop(); a.rows.forEach(r => r.splice(a.cols.length)); } }
        else if (add) {
          // The next revision letter and today's date.
          const last = a.rows[a.rows.length - 1]?.[0] ?? "", next = a.kind === "rev" && /^[A-Z]$/.test(last) ? String.fromCharCode(last.charCodeAt(0) + 1) : "";
          a.rows.push(a.cols.map((_c, j) => (a.kind === "rev" ? (j === 0 ? next : j === 2 ? new Date().toISOString().slice(0, 10) : "") : "")));
        } else if (a.rows.length > 1) a.rows.pop();
      });
      return;
    }
    if (b.dataset.tolt !== undefined) { this.setTol(b.dataset.tolt as Tol["t"] | ""); return; }
    if (b.dataset.x) { this.closeMenus(); void this.exportAs(b.dataset.x as "pdf"); return; }
    if (b.dataset.sheet) { this.cancelMode(); this.sheetIdx = +b.dataset.sheet; this.sel = null; this.renderAll(); this.fit(); return; }
    if (b.dataset.style) { this.setView("Display style", v => { v.style = b.dataset.style as DisplayStyle; }); return; }
    if (b.dataset.orientation) { this.setSheet("Sheet orientation", s => { s.portrait = b.dataset.orientation === "port" || undefined; }); this.fit(); return; }
    switch (a) {
      case "back": void this.backToModel(); break;
      case "file": this.cancelMode(); this.closeMenus(); this.host.fileMenu?.(b); break;
      case "help": this.closeMenus(); this.host.help?.(); break;
      case "std3": this.cancelMode(); this.standard3(); break;
      case "assist": void this.assistCommand(); break;
      case "model": case "export": case "section": case "dims": case "tables": case "detail": case "break": case "valign": {
        const menu = b.nextElementSibling as HTMLElement, open = menu.hidden;
        this.closeMenus();
        menu.hidden = !open;
        b.setAttribute("aria-expanded", String(open));
        if (open) { this.placeMenu(b, menu); menu.querySelector<HTMLElement>("button")?.focus(); }
        break;
      }
      case "proj": this.startProjected(); break;
      case "aux": this.startKind("aux"); break;
      case "flip": this.flipSel(); break;
      case "crop": this.startTrim("crop"); break;
      case "vbreak": this.closeMenus(); this.startTrim("break", "u"); break;
      case "hbreak": this.closeMenus(); this.startTrim("break", "v"); break;
      case "uncrop": this.setView("Remove crop", v => { delete v.crop; }); break;
      case "unbreak": this.setView("Remove breaks", v => { delete v.breaks; }); break;
      case "brokenout": this.startBroken(); break;
      case "altpos": this.startAlt(); break;
      case "altrm": { const i = +b.dataset.i!; this.setView("Remove alternate position", v => { v.alt = (v.alt ?? []).filter((_, j) => j !== i); if (!v.alt.length) delete v.alt; }); break; }
      case "unbroken": this.setView("Remove broken-out section", v => { delete v.broken; }); break;
      case "unalign": this.closeMenus(); this.setView("Break alignment", v => { v.free = true; }); break;
      case "tbedit": void this.editFormat(); break;
      case "aedit": this.editAnnotDlg(this.selA); break;
      case "fpaint": if (this.painter) this.endPainter(); else { this.endAligner(); this.startPainter(); } break;
      case "dalign": if (this.aligner) this.endAligner(); else this.startAligner(); break;
      case "dspace": this.spaceViewDims(); break;
      case "gdetach": {
        const h = this.annotHits.find(x => x.id === this.selA), a = this.selA ? this.annot(this.selA) : undefined, pl = a?.view ? this.placements.get(a.view) : undefined;
        const at = h && pl ? fromSheet(pl, h.box[0], h.box[3]) : h && a && !a.view ? [h.box[0], h.box[3]] : null;
        this.setAnnot("Detach", x => { if (x.t !== "gtol") return; delete x.dim; if (at) x.pos = [round(at[0]), round(at[1])]; });
        break;
      }
      case "align": this.closeMenus(); this.realign(); break;
      case "dim": this.startAnnot("dim"); break;
      case "adel": this.deleteAnnot(); break;
      case "wtags": { const a = this.selA ? this.annot(this.selA) : null; if (a?.t === "wtable") void this.tagBeads(a.view); break; }
      case "hupd": { const a = this.selA ? this.annot(this.selA) : null; if (a?.t === "htable") { const holes = this.viewHoleRefs(a.view); this.setAnnot("Update holes", x => { if (x.t === "htable") x.holes = holes; }); } break; }
      case "undo": this.store.undo(); break;
      case "redo": this.store.redo(); break;
      case "fit": this.fit(); break;
      case "save": void this.save(); break;
      case "done": this.cancelMode(); break;
      case "del": void this.deleteSel(); break;
      case "drwdefault": {
        // Settings ▸ Drawings from this sheet: what a CAD app's "save as the document template" does for the common choices.
        const sh = this.sheet, st = this.doc.style ?? {};
        // A title block of the sheet's own that is not in My formats goes there, so new drawings can find it.
        if (sh.tb && !loadFormats().some(f => f.id === sh.tb!.id)) saveFormat(sh.tb);
        setPrefs({
          ...(sh.size !== "custom" ? { drwSize: sh.size } : {}), drwPortrait: !!sh.portrait, drwFormat: sh.tb ? `user:${sh.tb.id}` : sh.format, drwProjection: sh.projection,
          drwText: st.text ?? 3.5, drwArrow: st.arrow ?? "filled", drwLines: st.lines ?? 0.35, drwLin: st.lin ?? -1, drwAng: st.ang ?? -1,
        });
        toast(sh.size === "custom" ? t("New drawings will start with this title block, projection and drafting style. A custom size is not kept: set the size in Settings ▸ Drawings.") : t("New drawings will start with this sheet size, title block, projection and drafting style."));
        break;
      }
      case "addsheet": {
        const n = this.doc.sheets.length + 1;
        this.store.change("Add sheet", d => { d.sheets.push(newSheet(n, this.sheet)); d.sheets[d.sheets.length - 1].views = []; });
        this.sheetIdx = this.doc.sheets.length - 1;
        this.sel = null;
        this.renderAll();
        this.fit();
        break;
      }
      case "delsheet": void (async () => {
        if (this.sheet.views.length && !(await confirmModal(t("Delete {name} and its views?", { name: sheetName(this.sheet) }), t("Delete"), t("Delete sheet")))) return;
        const i = this.sheetIdx;
        this.sheetIdx = Math.max(0, i - 1);
        this.store!.change("Delete sheet", d => { d.sheets.splice(i, 1); });
        this.fit();
      })(); break;
    }
  }

  /** Hatch pattern, spacing and angle of a section or broken-out view (FR-DRW-012). */
  private hatchFields(v: DrawingView): string {
    const h = hatchOf(v);
    return `<label class="drw-f">${esc(t("Hatch pattern"))}<select data-v="hpat" title="${esc(t("By material: each component or body gets its material's pattern, and neighbouring ones turn and change spacing"))}">${HATCH_PATTERNS.map(p => `<option value="${p.id}"${p.id === h.pattern ? " selected" : ""}>${esc(t(p.name))}</option>`).join("")}</select></label>
      <label class="drw-f">${esc(t("Hatch spacing (mm)"))}<input data-v="hgap" inputmode="decimal" value="${h.gap}"></label>
      <label class="drw-f">${esc(t("Hatch angle"))}<select data-v="hang">${[45, 135, 30, 60].map(a => `<option value="${a}"${a === h.angle ? " selected" : ""}>${a}°</option>`).join("")}</select></label>`;
  }

  /** The broken-out section group of the view panel. */
  private brokenProps(v: DrawingView): string {
    const r = this.depthRange(v), b = v.broken;
    let s = `<fieldset class="pm-group drw-broken"><legend>${esc(t("Broken-out section"))}</legend>`;
    if (b) {
      s += `<label class="drw-f">${esc(t("Depth from the front (mm)"))}<input data-v="bdepth" inputmode="decimal" value="${r ? round(r[1] - b.d) : ""}"></label>
        ${this.hatchFields(v)}
        <div class="row"><button class="btn small" data-a="unbroken">${esc(t("Remove broken-out section"))}</button></div>`;
    }
    return s + `</fieldset>`;
  }

  /** Extra properties of section, detail and auxiliary views. */
  /** A part's configuration for a model view (FR-DRW-010); views made from it follow theirs. */
  private configField(v: DrawingView): string {
    const src = this.doc.source;
    const sm = src.kind === "part" && src.doc.features.some(isSheetBase);
    if (src.kind !== "part" || (!src.doc.configs?.length && !sm) || v.kind || v.parent) return "";
    const act = src.doc.config ?? src.doc.configs?.[0]?.name ?? t("Default");
    const flat = sm ? `<option value="${FLAT_CONFIG}"${v.config === FLAT_CONFIG ? " selected" : ""}>${esc(t("Flat pattern"))}</option>` : "";
    const bends = v.config === FLAT_CONFIG ? [["bendLines", v.bendLines !== false, t("Bend lines")], ["bendNotes", v.bendNotes !== false, t("Bend notes")]].map(([k, on, l]) => `<label class="drw-chk"><input type="checkbox" data-v="${k}"${on ? " checked" : ""}> ${esc(String(l))}</label>`).join("") : "";
    return `<label class="drw-f">${esc(t("Configuration"))}<select data-v="cfg"><option value="">${esc(t("Active ({name})", { name: act }))}</option>${(src.doc.configs ?? []).map(c => `<option value="${esc(c.name)}"${v.config === c.name ? " selected" : ""} translate="no">${esc(c.name)}</option>`).join("")}${flat}</select></label>${bends}`;
  }

  /** Assembly drawings: a model view of one component alone (a part's detail views on the assembly's drawing); views made from it follow. */
  private onlyField(v: DrawingView): string {
    const comps = this.sectionComps();
    if (!comps.length || v.kind || v.parent) return "";
    const cur = v.only?.[0] ?? "";
    return `<label class="drw-f">${esc(t("Components"))}<select data-v="only"><option value="">${esc(t("All components"))}</option>${comps.map(c => `<option value="${esc(c.id)}"${cur === c.id ? " selected" : ""} translate="no">${esc(c.name)}</option>`).join("")}</select></label>`;
  }

  private kindProps(v: DrawingView): string {
    const par = v.parent ? findView(this.sheet, v.parent)?.name ?? "?" : "?";
    let s = `<p class="drw-note">${esc(t(v.kind === "section" ? "Section of {name}" : v.kind === "detail" ? "Detail of {name}" : "Auxiliary view of {name}", { name: par }))}</p>
      <label class="drw-f">${esc(t("Letter"))}<input data-v="letter" value="${esc(v.letter ?? "")}" maxlength="3" translate="no"></label>`;
    if (v.kind === "detail" && v.outline) s += "";
    else if (v.kind === "detail") s += `<label class="drw-f">${esc(t("Radius (mm)"))}<input data-v="radius" inputmode="decimal" value="${v.r ?? ""}"></label>`;
    else s += `<div class="row"><button class="btn small" data-a="flip" title="${esc(t("Look at the other side of the line"))}">${esc(t("Flip direction"))}</button></div>`;
    if (v.kind === "section") {
      s += this.hatchFields(v);
      s += this.excludeProps(v);
    }
    return s;
  }

  /** The top-level components of an assembly drawing that a section can leave uncut, with whether each is a fastener. */
  private sectionComps(): { id: string; name: string; fastener: boolean }[] {
    const src = this.doc.source;
    if (src.kind !== "asm") return [];
    const flat = src.flat ?? src.doc;
    return flat.components.filter(c => !c.hidden && !c.suppressed && !c.id.includes("/"))
      .map(c => ({ id: c.id, name: c.name, fastener: !!flat.parts[c.part]?.doc?.id?.startsWith("fastener:") }));
  }

  /** Section of an assembly (FR-DRW-012): components left whole, picked one by one or all fasteners at once. */
  private excludeProps(v: DrawingView): string {
    const comps = this.sectionComps();
    if (!comps.length) return "";
    const ex = new Set(v.exclude ?? []), fast = comps.filter(c => c.fastener);
    return `<fieldset class="drw-fs"><legend>${esc(t("Don't cut"))}</legend>
      ${fast.length ? `<label class="drw-chk"><input type="checkbox" data-v="exfast"${fast.every(c => ex.has(c.id)) ? " checked" : ""}> ${esc(t("Fasteners"))}</label>` : ""}
      <div class="drw-exlist">${comps.map(c => `<label class="drw-chk"><input type="checkbox" data-ex="${esc(c.id)}"${ex.has(c.id) ? " checked" : ""}> <span translate="no">${esc(c.name)}</span></label>`).join("")}</div></fieldset>`;
  }

  /** Flips a section/aux view: it looks from the other side of its line and moves across to that side. */
  private flipSel() {
    const v = this.sel ? findView(this.sheet, this.sel) : null;
    const pp = v?.parent ? this.placements.get(v.parent) : undefined;
    if (!v || !v.line || !pp) return;
    const q = lookDir(v);
    const [a] = [toSheet(pp, v.line[0], v.line[1])];
    const k = (v.x - a[0]) * q[0] + (v.y - a[1]) * q[1];
    const moves = this.dragMoves(v.id, -2 * k * q[0], -2 * k * q[1], new Map(this.sheet.views.map(o => [o.id, [o.x, o.y] as [number, number]])));
    this.store!.change("Flip direction", d => {
      for (const o of d.sheets[this.sheetIdx].views) {
        if (o.id === v.id) o.look = (o.look ?? 1) === 1 ? -1 : 1;
        const mv = moves.get(o.id);
        if (mv) { o.x = round(mv[0]); o.y = round(mv[1]); }
      }
    });
  }

  /** The sheet format choices: the built-in title blocks, then the user formats (the sheet's own one first if it is not in the library). */
  private formatOptions(sh: Sheet): string {
    const lib = loadFormats(), cur = sh.tb ? `user:${sh.tb.id}` : sh.format;
    const users = sh.tb && !lib.some(f => f.id === sh.tb!.id) ? [sh.tb, ...lib] : lib;
    const opt = (v: string, label: string, tr = false) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}${tr ? ' translate="no"' : ""}>${esc(label)}</option>`;
    return opt("iso", "ISO 7200") + opt("ansi", "ANSI Y14.1") + opt("gost", t("GOST 2.104"))
      + (users.length ? `<optgroup label="${esc(t("My formats"))}">${users.map(f => opt(`user:${f.id}`, f.name, true)).join("")}</optgroup>` : "");
  }

  /** Edit the sheet's title block (FR-DRW-004), starting from its own one or the ISO block. */
  private async editFormat() {
    const sh = this.sheet;
    const start = sh.tb ?? { ...isoFormat(), name: t("My title block") };
    const f = await editTitleBlock(start, sh, this.fields(), (b, n) => this.host.download(b, n));
    if (f) this.setSheet("Title block", s => { s.tb = f; if (s.format === "gost") s.format = "iso"; });
    else this.renderProps();
  }

  /** Default alignment (FR-DRW-017): the view goes back in line with its parent, taking the views that follow it along. */
  private realign() {
    const v0 = this.sel ? findView(this.sheet, this.sel) : null;
    const pp = v0?.parent ? this.placements.get(v0.parent) : null;
    if (!v0 || !pp) return;
    const v: DrawingView = { ...v0, free: undefined };
    const ax = alignAxis(v);
    let [x, y] = [v.x, v.y];
    if (ax === "y") y = pp.y;
    else if (ax === "x") x = pp.x;
    else if (Array.isArray(ax)) [x, y] = this.alignedAt(v, [v.x, v.y]);
    const dx = x - v.x, dy = y - v.y;
    this.setSheet("Default alignment", sh => {
      const move = (id: string) => {
        const w = sh.views.find(o => o.id === id);
        if (!w) return;
        w.x += dx; w.y += dy;
        for (const c of sh.views) if (c.parent === id && !c.free) move(c.id);
      };
      move(v.id);
      delete sh.views.find(o => o.id === v.id)!.free;
    });
  }

  private setView(label: string, fn: (v: DrawingView) => void) {
    const id = this.sel;
    if (!id) return;
    this.store!.change(label, d => { const v = d.sheets[this.sheetIdx].views.find(x => x.id === id); if (v) fn(v); });
  }
  private setSheet(label: string, fn: (s: Sheet) => void) { this.store!.change(label, d => fn(d.sheets[this.sheetIdx])); }

  private onInput(e: Event, commit: boolean) {
    const el = e.target as HTMLInputElement | HTMLSelectElement;
    if (!this.store || !this.el.querySelector(".drw-props")?.contains(el)) return;
    const val = el.value;
    if (el.dataset.f) {
      // Title block fields: typing updates the sheet; one undo step per field.
      const k = el.dataset.f as keyof DrawingProps;
      this.store.change("Title block", d => { if (val) d.props[k] = val; else delete d.props[k]; }, true);
      return;
    }
    if (!commit) return;
    if (el.dataset.d) { this.onAnnotInput(el); return; }
    const vk = el.dataset.v, sk = el.dataset.s;
    if (vk === "name") this.setView("Rename view", v => { v.name = val.trim() || v.name; });
    else if (sk === "propview") this.setSheet("Properties from view", s => { if (val) s.propView = val; else delete s.propView; });
    else if (sk === "name") { if (val.trim() && val.trim() !== sheetName(this.sheet)) this.setSheet("Rename sheet", s => { s.name = val.trim(); }); }
    else if (vk === "cfg") this.setView("View configuration", v => { if (val) v.config = val; else delete v.config; if (val === FLAT_CONFIG) { v.orient = "top"; delete v.dir; } });
    else if (vk === "only") this.setView("View components", v => { if (val) v.only = [val]; else delete v.only; });
    else if (vk === "orient") {
      const o = val as Orient;
      const c = o === "current" ? this.host.currentView() : null;
      if (o === "current" && !c) { toast(t("Open the 3D view of the model first."), true); this.renderProps(); return; }
      this.setView("View orientation", v => { v.orient = o; v.dir = c ?? undefined; });
    } else if (vk === "scale" || sk === "scale") {
      let s: [number, number] | null | undefined = val === "" ? undefined : parseScale(val);
      // Custom…: a box under the list takes the scale (a browser prompt covered the sheet, drawings exam #17).
      if (val === "custom") {
        this.cscale = { k: vk ? "v" : "s", val: "", focus: true };
        this.addScaleBox(el as HTMLSelectElement, this.cscale);
        return;
      }
      if (el instanceof HTMLInputElement && !s) { toast(t("Type a scale like 1:3."), true); el.focus(); return; }
      this.cscale = null;
      if (vk) this.setView("View scale", v => { if (s) v.scale = s; else delete v.scale; });
      else if (s) this.setSheet("Sheet scale", sh => { sh.scale = s!; });
    } else if (vk === "tangent") this.setView("Tangent edges", v => { v.tangent = val as TangentEdges; });
    else if (vk === "label") this.setView("View label", v => { v.label = (el as HTMLInputElement).checked || undefined; });
    else if (vk === "marks") this.setView("Centre marks", v => { if ((el as HTMLInputElement).checked) delete v.marks; else v.marks = false; });
    else if (vk === "bolts") this.setView("Bolt circles", v => { if ((el as HTMLInputElement).checked) delete v.bolts; else v.bolts = false; });
    else if (vk === "rows") this.setView("Hole rows", v => { if ((el as HTMLInputElement).checked) delete v.rows; else v.rows = false; });
    else if (vk === "bendLines" || vk === "bendNotes") this.setView(vk === "bendLines" ? "Bend lines" : "Bend notes", v => { if ((el as HTMLInputElement).checked) delete v[vk]; else v[vk] = false; });
    else if (vk === "threads") this.setView("Cosmetic threads", v => { if ((el as HTMLInputElement).checked) delete v.threads; else v.threads = false; });
    else if (vk === "sketches") this.setView("Show sketches", v => { v.sketches = (el as HTMLInputElement).checked || undefined; });
    else if (vk === "com") this.setView("Centre of mass", v => { v.com = (el as HTMLInputElement).checked || undefined; });
    else if (vk === "letter") {
      const L = val.trim().toUpperCase();
      if (!L) { this.renderProps(); return; }
      if (this.doc.sheets.some(sh => sh.views.some(o => o.id !== this.sel && o.letter === L))) toast(t("Another view already uses the letter {a}.", { a: L }), true);
      this.setView("View letter", v => {
        const old = v.letter;
        v.letter = L;
        // The default names carry the letter: keep them in step.
        if (old && v.name.endsWith(v.kind === "section" ? ` ${old}-${old}` : ` ${old}`)) v.name = v.name.slice(0, v.name.lastIndexOf(" ")) + (v.kind === "section" ? ` ${L}-${L}` : ` ${L}`);
      });
    } else if (vk === "radius") {
      const r = parseFloat(val.replace(",", "."));
      if (!(r > 0)) { toast(t("Type a radius above zero."), true); this.renderProps(); return; }
      this.setView("Detail radius", v => { v.r = r; });
    } else if (vk === "hgap") {
      const g = parseFloat(val.replace(",", "."));
      if (!(g >= 0.5)) { toast(t("Type a spacing of at least 0.5 mm."), true); this.renderProps(); return; }
      this.setView("Hatch spacing", v => { v.hatch = { ...v.hatch, gap: g }; });
    } else if (vk?.startsWith("alt:")) {
      const [, i, k] = vk.split(":"), x = parseFloat(val.replace(",", "."));
      if (!Number.isFinite(x)) { toast(t("Type a number."), true); this.renderProps(); return; }
      this.setView("Alternate position", v => { const m = v.alt?.[+i]; if (m) m[k as "du" | "dv" | "ang"] = x; });
    } else if (vk === "bdepth") {
      const v0 = this.sel ? findView(this.sheet, this.sel) : null, r = v0 ? this.depthRange(v0) : null;
      const dep = parseFloat(val.replace(",", "."));
      if (!r || !v0?.broken || !(dep > 0 && dep < r[1] - r[0])) { toast(t("Type a depth between 0 and {max} mm.", { max: r ? round(r[1] - r[0]) : "?" }), true); this.renderProps(); return; }
      this.setView("Broken-out depth", v => { if (v.broken) v.broken = { ...v.broken, d: round(r[1] - dep) }; });
    } else if (vk === "hang") this.setView("Hatch angle", v => { v.hatch = { ...v.hatch, angle: +val }; });
    else if (vk === "hpat") this.setView("Hatch pattern", v => { v.hatch = { ...v.hatch, pattern: val as HatchPattern }; if (val === "material") delete v.hatch.pattern; });
    else if (vk === "exfast" || el.dataset.ex) {
      const on = (el as HTMLInputElement).checked;
      const ids = vk === "exfast" ? this.sectionComps().filter(c => c.fastener).map(c => c.id) : [el.dataset.ex!];
      this.setView("Don't cut", v => {
        const ex = new Set(v.exclude ?? []);
        for (const id of ids) { if (on) ex.add(id); else ex.delete(id); }
        if (ex.size) v.exclude = [...ex]; else delete v.exclude;
      });
    }
    else if (sk === "size") { this.setSheet("Sheet size", sh => { sh.size = val as SheetSize; }); this.fit(); }
    else if (sk === "projection") this.setSheet("Projection type", sh => switchProjection(sh, val as Sheet["projection"], v => {
      const p = this.placements.get(v.id);
      return p ? [(p.box[0] - p.uc) * p.s, (p.box[1] - p.vc) * p.s, (p.box[2] - p.uc) * p.s, (p.box[3] - p.vc) * p.s] : null;
    }, (([a, b, c, d]) => [a + 5, b + 5, c - 5, d - 5] as [number, number, number, number])(frameOf(sh))));
    else if (sk === "format") {
      if (val.startsWith("user:")) {
        const id = val.slice(5), f = this.sheet.tb?.id === id ? this.sheet.tb : loadFormats().find(x => x.id === id);
        if (f) this.setSheet("Sheet format", sh => { sh.tb = structuredClone(f); if (sh.format === "gost") sh.format = "iso"; });
      } else this.setSheet("Sheet format", sh => { sh.format = val as Sheet["format"]; delete sh.tb; });
    }
    else if (el.dataset.st) {
      const k = el.dataset.st as keyof DraftStyle;
      this.store.change("Drafting style", d => { const st: DraftStyle = { ...d.style }; if (k === "arrow") st.arrow = val as DraftStyle["arrow"]; else if (k === "dual") { if (val === "in") st.dual = "in"; else { delete st.dual; delete st.dualPrec; } } else if (k === "tol" || k === "atol") { const x = parseFloat(val.replace(",", ".")); if (x > 0) st[k] = x; else delete st[k]; } else if (val === "") delete st[k]; else (st as Record<string, number>)[k] = +val; d.style = st; });
    }
  }

  private onKey(e: KeyboardEvent) {
    if (!this.open) return;
    const tgt = e.target as HTMLElement;
    const typing = tgt.matches?.("input, select, textarea");
    if (tgt.closest?.("dialog")) return;
    const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
    let used = true;
    if (mod && k === "s") void this.save();
    else if (mod && k === "p") void this.exportAs("print");
    else if (mod && !typing && (k === "z" && !e.shiftKey)) this.store?.undo();
    else if (mod && !typing && (k === "y" || (k === "z" && e.shiftKey))) this.store?.redo();
    else if (mod && !typing && k === "c" && this.selA && !e.shiftKey) this.copyAnnot();
    else if (mod && !typing && k === "v" && clipAnnot && !e.shiftKey) this.pasteAnnot();
    else if (typing || mod || e.altKey) used = false;
    else if (k === "escape" && this.painter) this.endPainter();
    else if (k === "escape" && this.aligner) this.endAligner();
    else if (k === "escape") { if (this.mode.kind !== "none") this.cancelMode(); else if (this.el.querySelector(".drw-menu:not([hidden])")) this.closeMenus(); else if (this.sel || this.selA) { this.sel = null; this.selA = null; this.renderAll(); } else used = false; }
    else if (k === "enter" && this.mode.kind === "brokenout" && (tgt as Element) === this.svg) this.finishBroken(this.mode);
    else if (k === "enter" && this.mode.kind === "cloud" && (tgt as Element) === this.svg) this.finishCloud(this.mode);
    else if (k === "enter" && this.mode.kind === "sk" && this.mode.k === "poly" && (tgt as Element) === this.svg) this.finishSk(this.mode);
    else if (k === "enter" && this.mode.kind === "detail" && this.mode.prof && !this.mode.r && (this.mode.pts?.length ?? 0) >= 3 && (tgt as Element) === this.svg) this.finishProfile(this.mode);
    else if (k === "enter" && this.mode.kind === "section" && !this.mode.line && (this.mode.pts?.length ?? 0) >= 2 && (tgt as Element) === this.svg) this.finishPath(this.mode);
    else if (k === "enter" && this.mode.kind !== "none" && (tgt as Element) === this.svg) this.cancelMode();
    else if ((k === "delete" || k === "backspace") && this.selA && ((tgt as Element) === this.svg || tgt.closest(".drw-tree"))) this.deleteAnnot();
    else if ((k === "delete" || k === "backspace") && this.sel && ((tgt as Element) === this.svg || tgt.closest(".drw-tree"))) void this.deleteSel();
    else if (k === "f2" && ((tgt as Element) === this.svg || tgt.closest(".drw-tree"))) this.renameSel();
    else if (k === "d" && tgt.closest(".drw")) this.startAnnot("dim");
    else if (k === "f" && tgt.closest(".drw")) this.fit();
    else used = false;
    if (used) { e.preventDefault(); e.stopPropagation(); }
    else if (!tgt.closest?.(".drw") && !mod) e.stopPropagation();
  }

  // ---------- saving and output ----------

  /**
   * The open drawing came from a vault (FR-PDM-010/081): Save writes the working copy there, only while it is
   * checked out here; the title shows the version and the lock.
   */
  vault: VaultTie | null = null;
  setVault(v: VaultTie | null) {
    this.vault = v;
    if (this.store) this.renderAll();
  }
  /** A read-only vault drawing says why under the top bar and offers Check out there (the Vault button is behind the drawing window). */
  private renderVaultBar() {
    syncReadOnlyBar("drw-ro", this.store ? this.vault : null, bar => { bar.classList.add("drw-ro"); this.el.querySelector(".drw-top")!.after(bar); });
  }
  /** Marks the open drawing saved (the vault wrote it). */
  markSaved() {
    if (!this.store) return;
    this.store.markSaved(); journalDrop(this.doc.id);
    this.renderAll();
  }

  /** Saves the drawing; `as` = a copy outside the vault. */
  async save(as = false) {
    if (!this.store) return;
    // views on other sheets may not be projected yet: give them a moment, so the sheet pictures hold them
    await Promise.race([this.allProjected(this.doc.sheets).catch(() => null), new Promise(r => setTimeout(r, PICTURE_WAIT_MS))]);
    const bytes = await packDrawing(this.doc, `MöbiusCAD ${this.host.appVersion}`, this.model, savedViewsText(this.doc, this.lastShown), this.sheetPictures());
    const name = this.fileName || `${this.doc.name}${DRAWING_EXT}`;
    if (this.vault && !as) {
      if (this.vault.readOnly) { readOnlySaveToast(this.vault); return; }
      try { await this.vault.save(bytes); }
      catch (err) { toast(t("Could not save: {err}", { err: t((err as Error).message) }), true); return; }
      this.store.markSaved(); journalDrop(this.doc.id);
      this.renderAll();
      toast(t("Saved {name}", { name }), "success");
      return;
    }
    if (as && this.vault) this.setVault(null);
    if (!as && this.host.intoVault) {
      let tie: VaultTie | null = null;
      try { tie = await this.host.intoVault(name, bytes, this.doc.source); }
      catch (err) { toast(t("Could not save: {err}", { err: t((err as Error).message) }), true); return; }
      if (tie) {
        this.vault = tie;
        this.store.markSaved(); journalDrop(this.doc.id);
        this.renderAll();
        return;
      }
    }
    // Browsers with a save dialog (and the desktop app) save into a file the person picks, then in place (S3 of the
    // file safety list); others download it.
    const w = window as Window & { showSaveFilePicker?: (o: unknown) => Promise<FileSystemFileHandle> };
    let saved = name;
    if (w.showSaveFilePicker) {
      try {
        if (!this.handle || as) this.handle = await w.showSaveFilePicker({ suggestedName: name, types: [{ description: "MöbiusCAD drawing", accept: { "application/zip": [DRAWING_EXT] } }] });
        else {
          const c = await overwriteAsk(this.handle, this.handle.name);
          if (c === "as") { await this.save(true); return; }
          if (!c) return;
        }
        saved = this.handle.name;
        await writeHandle(this.handle, new Blob([bytes as BlobPart], { type: "application/zip" }));
      } catch (err) {
        if ((err as Error).name !== "AbortError") toast(saveFailText(err, saved), true, { label: t("Save as…"), run: () => void this.save(true) });
        return;
      }
      if (!this.store) return;
    } else this.host.download(new Blob([bytes as BlobPart], { type: "application/zip" }), name);
    this.fileName = saved;
    this.store.markSaved(); journalDrop(this.doc.id);
    this.renderAll();
    this.host.saved?.(saved, bytes);
    toast(t("Saved {name}", { name: saved }), "success");
  }

  /** Waits until every view of the sheets has its lines. */
  private async allProjected(sheets: Sheet[]) {
    await Promise.all(sheets.flatMap(sh => sh.views.map(v => this.kernel.request(viewReq(sh, v)))));
    await Promise.all(sheets.flatMap(sh => sh.views.map(v => altReq(sh, v)).filter(r => !!r).map(r => this.kernel.alt(r!).catch(() => null))));
  }

  /**
   * Each sheet as an SVG picture with the views projected so far (`partial` when some are not), for viewers
   * outside the app; null when a sheet cannot be drawn (the file is saved without pictures then).
   */
  private sheetPictures(): SheetPicture[] | null {
    if (!this.store) return null;
    try {
      return this.doc.sheets.map(sh => {
        const [W, H] = sheetSize(sh);
        const partial = !sh.views.every(v => this.kernel.cache.has(viewReq(sh, v).key));
        return { name: sheetName(sh), w: W, h: H, svg: sheetSvg(drawnSymbols(this.composed(sh).prims), W, H), ...(partial ? { partial } : {}) };
      });
    } catch (err) { console.warn("Sheet pictures not saved:", err); return null; }
  }

  private composed(sh: Sheet) {
    return composeSheet(sh, this.fields(sh), this.kernel.cache, this.facts?.box ?? null, (s, p) => t(s, p), this.ctx(sh));
  }

  /** Saves the drawing (`file` = the file name, else from the drawing and sheet); returns the name saved, or "" when it failed. */
  async exportAs(kind: "pdf" | "pdf1" | "svg" | "dxf" | "dxf2000" | "dwg" | "dwgall" | "png" | "print", file?: string): Promise<string> {
    if (!this.store) return "";
    const sheets = kind === "pdf" || kind === "print" || kind === "dwgall" ? this.doc.sheets : [this.sheet];
    try {
      if (this.loading) toast(t("Waiting for the views…"));
      await this.allProjected(sheets);
    } catch (err) { toast(t("Export failed: {err}", { err: (err as Error).message }), true); return ""; }
    const base = this.doc.name || "drawing";
    const out = sheets.map(sh => { const [W, H] = sheetSize(sh); return { prims: this.composed(sh).prims, W, H }; });
    const one = `${base}-${this.sheet.name}`;
    let name = "";
    const save = (b: Blob, n: string) => { name = file ?? n; this.host.download(b, name); };
    try {
      if (kind === "svg") save(new Blob([sheetSvg(out[0].prims, out[0].W, out[0].H)], { type: "image/svg+xml" }), `${one}.svg`);
      else if (kind === "dxf2000") save(new Blob([sheetDxf2000(out[0].prims, out[0].W, out[0].H)], { type: "application/dxf" }), `${one}.dxf`);
      else if (kind === "dwg") {
        const { sheetDwg } = await import("./dwg");
        save(new Blob([sheetDwg(out[0].prims, out[0].W, out[0].H)], { type: "application/acad" }), `${one}.dwg`);
      } else if (kind === "dwgall") {
        const { sheetsDwg } = await import("./dwg");
        const all = out.map((o, i) => ({ ...o, name: sheetName(sheets[i]) }));
        save(new Blob([sheetsDwg(all, Math.max(0, sheets.indexOf(this.sheet))) as BlobPart], { type: "application/acad" }), `${base}.dwg`);
      } else if (kind === "dxf") save(new Blob([sheetDxf(out[0].prims, out[0].W, out[0].H)], { type: "application/dxf" }), `${one}.dxf`);
      else if (kind === "png") {
        const font = await (await fetch(fontUrl)).arrayBuffer();
        const r = await sheetPng(out[0].prims, out[0].W, out[0].H, font, 300);
        save(r.blob, `${one}.png`);
        if (r.dpi < 300) toast(t("The sheet is large: PNG saved at {dpi} dpi.", { dpi: r.dpi }));
      } else if (kind === "pdf" || kind === "pdf1") {
        const font = await (await fetch(fontUrl)).arrayBuffer();
        save(await sheetsPdf(out, font, this.fields().title), kind === "pdf1" ? `${one}.pdf` : `${base}.pdf`);
      } else { printSheets(out, base); return "print"; }
      toast(t("Saved {name}", { name }), "success");
      return name;
    } catch (err) { toast(t("Export failed: {err}", { err: (err as Error).message }), true); return ""; }
  }

  /** For tests: the composed primitives of the current sheet. */
  debug() {
    return {
      doc: () => this.store?.doc ?? null,
      prims: () => (this.store ? this.composed(this.sheet).prims : []),
      loaded: () => !!this.store && !this.loading && !!this.facts,
      ready: () => !!this.store && !this.loading && this.sheet.views.every(v => this.kernel.cache.has(viewReq(this.sheet, v).key) && (!altReq(this.sheet, v) || this.kernel.cache.has(altReq(this.sheet, v)!.key))),
      svg: () => (this.store ? (() => { const sh = this.sheet, [W, H] = sheetSize(sh); return sheetSvg(this.composed(sh).prims, W, H); })() : ""),
      dxf: () => (this.store ? (() => { const sh = this.sheet, [W, H] = sheetSize(sh); return sheetDxf(this.composed(sh).prims, W, H); })() : ""),
      sheetPt: (x: number, y: number) => { const rc = this.svg.getBoundingClientRect(), H = sheetSize(this.sheet)[1]; return [rc.left + (x - this.vb.x) / this.vb.w * rc.width, rc.top + (H - y - this.vb.y) / this.vb.h * rc.height]; },
      placement: (id: string) => this.placements.get(id) ?? null,
      hit: (id: string) => this.annotHits.find(h => h.id === id)?.box ?? null,
      frame: () => ({ frame: frameOf(this.sheet), tb: [...titleBlockAt(this.sheet), ...tbSize(this.sheet)] }),
      mode: () => this.mode.kind,
      fields: () => (this.store ? this.fields() : null),
      /** One undo step on the drawing document (tests). */
      change: (label: string, fn: (d: DrawingDoc) => void) => this.store?.change(label, fn),
      helper: () => this.kernel.helperState(),
      /** Exact projections made so far: key and worker ms (tests and timing). */
      projMs: () => [...this.kernel.cache].map(([k, p]) => [k, Math.round(p.ms)] as [string, number]),
      previews: () => ({ shown: this.previewsShown, made: this.kernel.previewsMade, sections: this.kernel.sectionPreviewsMade, errs: this.kernel.previewErrors.slice(0, 3), on: this.previewsOn(), asked: this.previewAsked.size, left: this.svg.querySelectorAll(".drw-preview").length }),
      renders: () => this.sheetRenders,
      drop: () => this.dropGone(true),
      /** Starts the main drawing worker over (as past HEAP_RECYCLE), then projects `cfg` from above on it (tests). */
      recycle: async (cfg?: string) => {
        await (this.kernel as unknown as { recycle(): Promise<void> }).recycle();
        const configs = [...this.kernel.configs.keys()];
        const pr = cfg ? await this.kernel.request({ view: ORIENTS.top, cfg, key: `debug|recycle|${Date.now()}` }).then(r => r.vis.length, e => String((e as Error).message ?? e)) : null;
        return { configs, pr };
      },
      holes: () => (this.facts?.topo?.holes ?? []).map(h => ({ segs: h.segs.length, open: h.open })),
      proj: (id: string) => { const sh = this.sheet, v = findView(sh, id); return v ? this.kernel.cache.get(viewReq(sh, v).key) ?? null : null; },
      /** A section of the loaded model through `p` looking along `dir` (tests: who and what each cut loop is). */
      section: (dir: [number, number, number], up: [number, number, number], p: [number, number, number], tag = "") => this.kernel.request({ view: { dir, up }, p, key: `debug|${tag}|${[dir, up, p].join("|")}` }).then(pr => ({ keys: pr.cutKey ?? [], mats: pr.cutMat ?? [] })),
    };
  }
}

/** A view's projection failed: say why, unless its view went away first (`DrawingKernel.drop`). */
function viewFailed(err: unknown) {
  if (err instanceof Error && err.message === DROPPED) return;
  toast(t("A view could not be projected: {err}", { err: kernelError(err) }), true);
}

/** A drawing worker error for a toast: a bare OCCT exception number becomes a sentence. */
function kernelError(err: unknown): string {
  const m = err instanceof Error ? err.message : String(err), n = /^OpenCASCADE(?: error \d+$|: )/.exec(m);
  if (m === NO_FAST_LINES) return t("the model is too big for an exact view and its quick projection came back empty. Try another view direction, or show fewer components in this view.");
  if (OUT_OF_MEMORY.test(m)) return t("not enough memory for this view. Close other tabs, or draw the big assembly with fewer views per sheet.");
  return n ? t("the geometry kernel failed on it. The model may be too big for the browser's memory: close other tabs or draw fewer views.") : m;
}

const STYLE_NAMES: Record<DisplayStyle, string> = { hlv: "Hidden lines visible", hlr: "Hidden lines removed", wire: "Wireframe", shaded: "Shaded", shadedEdges: "Shaded with edges" };
const KIND_VIEW: Record<NonNullable<DrawingView["kind"]>, string> = { section: "Section view", detail: "Detail view", aux: "Auxiliary view" };
const CHEVRON = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10l4-4 4 4"/></svg>';
/** The Annotation tool an annotation was made with, for its icon and name. */
function annotTool(a: Annot): string {
  switch (a.t) {
    case "cline": return a.k === "mark" ? "cmark" : "cline";
    case "sk": return `sk${a.k}`;
    case "table": return a.kind === "bom" ? "bom" : a.kind === "rev" ? "rev" : "table";
    default: return a.t;
  }
}
/** A short text beside an annotation's name in the tree: a note's first line, a datum letter, a balloon's own text. */
function annotHint(a: Annot): string {
  const cut = (x: string) => (x.length > 18 ? `${x.slice(0, 17)}…` : x);
  if (a.t === "note") return cut(a.text.split("\n")[0]);
  if (a.t === "datum") return a.letter;
  if (a.t === "balloon" && a.txt) return cut(a.txt);
  if (a.t === "hole" && a.txt) return cut(a.txt.split("\n")[0]);
  return "";
}
/** Groups of the properties folded by the user, "<kind>:<index>". */
function readFolds(): Set<string> {
  try { const v = JSON.parse(localStorage.getItem("mc:drwFolds") ?? "[]"); return new Set(Array.isArray(v) ? v.filter(x => typeof x === "string") : []); } catch { return new Set(); }
}
const KIND_NAMES: Record<NonNullable<DrawingView["kind"]>, string> = { section: "Section", detail: "Detail", aux: "Auxiliary" };
const ARROW_NAMES: Record<NonNullable<DraftStyle["arrow"]>, string> = { filled: "Filled", open: "Open arrow", dot: "Dot", tick: "Oblique stroke" };
const TAN_NAMES: Record<TangentEdges, string> = { visible: "Visible", thin: "Thin", hidden: "Removed" };
const round = (v: number) => Math.round(v * 100) / 100;
function sheetName(s: Sheet) { const m = /^Sheet(\d+)$/.exec(s.name); return m ? t("Sheet {n}", { n: m[1] }) : s.name; }

export function partInfo(d: PartDoc): DrawingModel["info"] {
  return { title: d.props.title || d.name, number: d.props.partNumber, revision: d.props.revision, author: d.props.author, material: d.material?.name, density: d.material?.density };
}

/** Prints the sheets 1:1 through the browser's print dialog (FR-DRW-031). */
function printSheets(sheets: { prims: Prim[]; W: number; H: number }[], title: string) {
  const fr = document.createElement("iframe");
  fr.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  fr.setAttribute("aria-hidden", "true");
  document.body.appendChild(fr);
  const html = printHtml(sheets, title, new URL(fontUrl, location.href).href);
  const d = fr.contentDocument!;
  d.open(); d.write(html); d.close();
  const go = () => { try { fr.contentWindow!.focus(); fr.contentWindow!.print(); } finally { setTimeout(() => fr.remove(), 60_000); } };
  (d.fonts?.ready ?? Promise.resolve()).then(() => setTimeout(go, 100), go);
}
