// Structural analysis (FRS-structural 14, SA1): the Simulation command tab, the Study side tab (study tree,
// support and load panels with face picking), Solve with progress, and the result plot on the model.
// The study lives in `PartDoc.studies` (undo steps like any edit); results are view-only and go out of
// date when the model, the material or the study changes.
import { chev, iconSet } from "../icons";
import { askFiles } from "../pickFile";
import { getPref, onPrefs, studyDefaults } from "../prefs";
import { airBalance, type AirBalance } from "./airBalance";
import * as THREE from "three";
import { cmTab, onCmTab, selectCmTab } from "../commandBar";
import fontUrl from "dejavu-fonts-ttf/ttf/DejaVuSans.ttf?url";
import { tAs, lang, layerLabel, onLangChange, t, withLang } from "../i18n";
import { pickMaterial } from "../materialPicker";
import { cacheDelete, cacheGet, cacheKey, cachePut } from "../buildCache";
import { keyHash, packResults, pressStudy, stableJson, setResultsHub, studySize, unpackResults, type ResultsDoc, type SavedStudy } from "./resultsFile";
import type { ExprError } from "../model/expr";
import { evalVars } from "../model/params";
import type { FaceRef, Num, PartDoc } from "../model/types";
import type { StudyFacts, StudyResults } from "../ai/studyCheck";
import { encodeGif, gifDelays } from "../motion/gif";
import { download, pdfWriter } from "../tools/exporters";
import { zip } from "../model/zip";
import { packageFiles, partBoxes, type ExportPart } from "../thermal/export";
import type { ThermalMesh } from "../thermal/vtu";
import { balanceCsv } from "../thermal/csv";
import { PointGrid } from "../thermal/nearest";
import { DEFAULT_LIMITS, nearHot, type ThermalPackage } from "../thermal/package";
import { compareStudyMap, fitShift, type StudyMapCompare } from "../thermal/studyMap";
import { deltaRange } from "../thermal/compare";
import { paletteColor, paletteCss } from "../thermal/match";
import { toRef } from "../tools/materials";
import { UNITS, units } from "../tools/units";
import { panelLack, chooseModal, focusPanel, toast, untoast } from "../ui";
import { focusedBox, refocusBox, wireClearBox } from "../boxClearUi";
import { hint } from "../hints";
import type { Viewer } from "../viewer/Viewer";
import type { MatRef } from "../tools/materials";
import type { AsmModel, SimModel } from "./model";
import { faceAxis, type EdgeInfo, type FaceInfo } from "../topology";
import { SIM_STOPPED, SimClient } from "./client";
import type { Connection } from "./connect";
import { boltCheck } from "./bolts";
import { DEFAULT_CLASS, PROPERTY_CLASSES, proofStress } from "../asm/fasteners";
import { hotCsv, loadBalance, stlBytes, thermalHotCsv } from "./exports";
import { aloneIndex, isoIndex, componentRows, moveWithParts, vertexParts, withoutParts, partGroups, partContacts, type CompRow } from "./comps";
import { meshArea, plotTarget, refineMesh, type PlotMesh } from "./plotmesh";
import { locate, probeCsv, valueAt, type Located } from "./probes";
import { hotSpots, thermalHotSpots, singularPlaces, outlinePoints, segmentPoints, type HotSpot, type ThermalHot } from "./hotspots";
import type { SectionManager } from "../viewer/Section";
import { nearExcitation, parseExcitation } from "./excite";
import { compareRows, noteSummary, parseSummaries, type CompareRow, type Summary, type SummaryStore } from "./compare";
import { pathChart, pathChartSvg, pathCsv, pathLength, pathPoints, pathRows, type PathRow } from "./path";
import { chartSvg, reportHtml, reportPdf, type ReportBlock, type SimReport } from "./report";
import { memoryBudget } from "./static";
import { LAYER, infillCover, layerOf, infillSpacing, printAxes, wallDistance } from "./infillPattern";
import { EC3_CATEGORIES, cleanFatigue, fatigueFactor, fatigueLife, lifeFigure, parseTable, snCurve, stressRatio, tableText, type FatigueSetup, type SnCurve } from "./fatigue";
import { PATTERNS, PRINT_DEFAULTS, bedFace, bondStrength, cleanPrint, coreDensity, coreStiffness, coreStrength, printCheck, printField, wallThickness, type PrintCheck, type PrintField, type PrintSettings } from "./print";
import { BOARD_MATERIAL, DEFAULT_STACK, boardComponent, boardConductivity, boardK, partTemps, plateAxis, type BoardStack, type PartTemp } from "../thermal/study";
import { boardMap, gerberName, mapPicture, stackK, type CopperMap } from "../thermal/copper";
import { copperFromGerber } from "../thermal/copperRaster";
import { overall, type SimProgress, type SimStage } from "./progress";
import { GLOBAL_PASSES, MAX_PASSES, edgeLines, pointTractions, frameComps, spotPoints, envelope, positiveAxis, sameName, studyProblem, thermalSetup, withoutFaces, type PassResult, type RunInput, type SimBody, type StudyProblem, type ThermalSetup } from "./run";
import { shownValue, typedValue } from "./values";
import { BOLTED_TCC, DEFAULT_AIR_GAP, PAD_LIBRARY, padEntry, THERMAL_LINK_TYPES, DEFAULT_FORCED, FLOWS, fanSpeed, type ForcedAir, NUT_FACTOR, boltPreload, DEFAULT_PAD, DEFAULT_TCC, linkConductance, DEFAULT_AMBIENT, DOWNS, ENCLOSURES, enclosureFactor, type Enclosure, FILM_PRESETS, THERMAL_LOADS, THERMAL_PASSES, PACKAGE_MIN_POWER, type PackageHeat, THERMAL_SUPPORTS, isThermalType, type StudyBolt, hasSurroundings, addSurroundings, usesAmbient } from "./types";
import { heldAndCooled, studyTodo } from "./todo";
import { FlowUi } from "../flow/ui";
import { newTunnelSetup, FLUIDS, WALL_HEAT_DEFAULT } from "../flow/study";
import { thermalSummary, type ThermalSummary } from "./summary";
import { firstYield, loadCurve, nlCsv } from "./nlsteps";
import { BOARD_RC, SERIES_COLORS, componentSeries, exprIssue, parseProfile, profileText, timeChartSvg, timeText as timeIn, timeToReach, transientCsv, type PowerProfile } from "./transient";
import { fluxArrows } from "./arrows";
import { parseKTable, kTableText, ktFactors, type KTable } from "./ktable";
import { naturalH } from "./thermal";
import { filmPieces, pieceSamples, pressureField } from "./flowLoad";
import { TopoView } from "../topo/ui";
import type { MillResult } from "../topo/mill";
import { nearHole, roundHoles } from "../topo/holes";
import { topoInput } from "../topo/prepare";
import { TOPO_SUPPORTS, TOPO_LOADS } from "../topo/study";
import { type StudyCase, keepsSplit, DEFAULT_CHASSIS_RTH, DEFAULT_GAP, DEFAULT_AIR_SPAN, DEFAULT_MODES, DEFAULT_BUCKLES, MAX_BUCKLES, DEFAULT_REF, GRAVITY, LOAD_LABEL, MAX_MODES, MAX_REFINE, MODAL_PASSES, ON_TYPES, REFINE_LABEL, KEEP_LABEL as KEEP_SOLID, SUPPORT_LABEL, WELD_LABEL, SPOT_LABEL, DEFAULT_SPOT, DEFAULT_GLUE, glueStiffness, DEFAULT_THROAT, CONNECTOR_LABEL, MASS_LABEL, DEFAULT_SPRING, extrasOf, type StudyWeld, type StudyConnector, type StudyMass, type StudyExtra, caseStudy, compOf, offComps, itemName, newCase, newStudy, nextId, pickCount, type LoadType, type PlotKind, type Study, type StudyKind, type StudyComp, type StudyLoad, type StudyRefine, type StudySupport, type SupportType } from "./types";

/** What a buckling result leaves out, shown under the results and in the report. */
const BUCKLE_LIMITS = "Linear buckling of the perfect shape: a real part, never quite straight or evenly loaded, gives way earlier, so keep a margin. The material is taken as elastic: check the stress with a static study too.";
/** Hours to two significant figures (capacitor life). */
const TABLE_BAD = "The table cannot be read: one row per line with a time and a share of the power, times not going back.";
const hours = (h: number) => String(Math.round(+h.toPrecision(2)));

/** What a study needs of its document: a part's, or an assembly's (which has no material or bodies of its own). */
export type SimDoc = Pick<PartDoc, "id" | "name"> & Partial<Pick<PartDoc, "studies" | "vars" | "material" | "bodies">>;

export interface SimHost {
  viewer: Viewer;
  /** TO2: a new part from a topology study's kept shape (triangles in part mm); absent over assemblies. */
  makePart?(tris: Float32Array, st: Study): Promise<boolean>;
  /** The milling variant: a new part with the pockets of `mill` cut through it. */
  makeMilled?(mill: MillResult | MillResult[], st: Study): Promise<boolean>;
  /** The section planes of the view: their caps are painted with the results (FR-RES-030). */
  section: SectionManager;
  /** The part or assembly the studies live in. */
  doc(): SimDoc | null;
  change(label: string, fn: (d: SimDoc) => void): void;
  /** What the studies are drawn on: the part, or the assembly's shown components as one. */
  model(): SimModel | null;
  /** Everything of the model the results depend on (`head` before the study's own set-up in the key, `tail` after it). */
  stateKey(): { head: unknown[]; tail: unknown[] };
  /** The model is an assembly: every component is solved as its own body, joined to the others where they touch. */
  asm(): boolean;
  /** An assembly's shown components with their parts' material names ("" = none). */
  comps(): { id: string; name: string; material: string; /** Its material's thermal conductivity, W/(m·K), when it has one. */ k?: number | null; fastener?: { role: "screw" | "nut" | "washer"; d: number; pitch: number; o: number[]; z: number[] }; /** A toolbox axial fan: its library model, frame origin (mm), the way it blows, frame side and thickness (mm). */ fan?: { model: string; o: number[]; z: number[]; size: number; thick: number }; /** A toolbox radial blower (not taken as a flow's fan by itself). */ blower?: boolean }[];
  /** An assembly's hinge and concentric mates, by component id (FR-CON-008). */
  mates(): { a: string; b: string; type: string; name: string }[];
  /** A part's solid bodies, by Bodies folder key (none for an assembly). */
  bodies(): { key: string; name: string }[];
  faceNames(): string[];
  faceAt(x: number, y: number): { faceId: number; point: [number, number, number] } | null;
  /** The snapped point under the pointer (part coordinates) and the edge it is on, if any. */
  snapAt(x: number, y: number): { kind: string; point: [number, number, number]; edge?: EdgeInfo } | null;
  /** `regions` of an assembly carry each solid's material and its component's name. */
  simGeo(lin: number, ang: number): Promise<{ geo: SimBody; solids: number; parts?: number; regions?: { key: string; tris: Float64Array; mat?: MatRef | null; name?: string; /** A solid of a part with several: the names of its body (typed name, Bodies key, feature name). */ body?: string[] }[] }>;
  /** No part command is open. */
  idle(): boolean;
  /** An assembly whose components are still being built (first open, a change): there is nothing to analyse until it ends. */
  building?(): boolean;
  /** Draws the part's planes, sketches and marks again. */
  redraw(): void;
  /** The model has something new to save though its document did not change (analysis results). */
  markUnsaved?(): void;
  /** Settings, on the Analysis page. */
  openSettings?(): void;
  /** Shows the Study side tab. */
  showTab(): void;
  /** Faces picked in the view before a study command (pre-selection), as face indices of `model()`. */
  picked?(): number[];
  /** Lets go of that selection once a command has taken it. */
  clearPick?(): void;
  /** Adds a section plane through the model's middle, square to `axis` (model coordinates). */
  addSection?(axis: [number, number, number]): void;
}

/** The analyses the Simulation bar switches between; a study belongs to one by its kind. */
type Analysis = "structural" | "thermal" | "flow";
const analysisOf = (k: StudyKind): Analysis => (k === "thermal" ? "thermal" : k === "flow" ? "flow" : "structural");

type Edit = { kind: "support"; draft: StudySupport; isNew: boolean } | { kind: "load"; draft: StudyLoad; isNew: boolean } | { kind: "refine"; draft: StudyRefine; isNew: boolean } | { kind: "weld"; draft: StudyWeld; isNew: boolean } | { kind: "connector"; draft: StudyConnector; isNew: boolean } | { kind: "mass"; draft: StudyMass; isNew: boolean };
/** `parts` = bodies of the part when there are several (they are analysed bonded). */
/** One load case's results; `job` names its solution in the worker (0 = not held). */
/** A highest or lowest value of a plot: in display units, `at` in the display length unit, `hidden` = behind the model in the picture. */
interface Extreme { max: boolean; value: number; unit: string; at: number[]; hidden: boolean }
/** A plot captured for the report. */
interface Captured { src: string; w: number; h: number; caption: string; extremes: Extreme[] }
interface CaseResult { id: string; name: string; passes: PassResult[]; job: number }
/** `passes` are the shown ones: the study's, or with load cases the picked case's or the envelope (one made-up pass). */
/** A bolt of a solve: its screw's component id and name, every fastener it stands for, its thread. */
type BoltKept = { id: string; name: string; members: string[]; d: number; pitch: number; tapped: boolean };
/** A bolt found among the fasteners, with the patches it joins. */
interface BoltUse extends BoltKept { a: Float64Array; b: Float64Array; E: number; /** Components of the patch under the head and of the nut or thread. */ ca: string; cb: string }
interface Results { /** When it was solved (ISO time), for results that came back. */ at?: string; /** Read from the results kept with the model file. */ fromFile?: boolean; /** Kept with the model but solved for another model or study state. */ old?: boolean; /** Board studies: package parts whose heatsink share went into a heatsink body, by part id. */ heatsinks?: Record<string, { comp: string; w: number }>; /** Transient thermal studies: the last pass as solved (every output time); the last entry of `passes` is the time shown. */ tr?: PassResult; /** Nonlinear static studies: the last pass as solved (every load step); the last entry of `passes` is the step shown. */ nl?: PassResult; /** The welds, in the order of `PassResult.welds`. */ welds?: { id: string; name: string }[]; /** The connectors, in the order of `PassResult.connectors`. */ conns?: { id: string; name: string; spring: boolean }[]; /** The bolts, in the order of `PassResult.bolts`. */ bolts?: BoltKept[]; /** An assembly: its solids, by the solver's domain. */ comps?: { key: string; name: string; body?: string[] }[]; /** Components the solve left out (ids). */ off?: string[]; study: string; key: string; passes: PassResult[]; ids: string[]; /** Thermal: radiation between face sets, in the order of `thermal.exchanges`. */ xids?: string[]; ms: number; mesh: PlotMesh; cached?: boolean; parts?: number; cases?: CaseResult[]; job?: number; env?: PassResult[]; /** Bodies with their own materials: each body's material name and yield strength (MPa, 0 = none), by `PassResult.dom`. */ bodyMats?: { name: string; sy: number; /** Tensile strength, MPa (0 = none): the fatigue check. */ su?: number; rigid?: boolean; /** Thermal studies: conductivity, W/(m·K); `kz` = through a board, when it differs. */ k?: number; kz?: number }[] }
const BOLT_NOTE = "Tension, shear and bending of each bolt as a beam. The safety factor compares their combined stress on the thread's stress area with the proof stress of the property class.";
/** A percentage for a narrow table: tiny ones are not written out with an exponent. */
/** Solve on change: how long after the last change the solve starts, ms. */
/** The solver's stages as the status bar names them. */
const STAGE_TEXT: Record<SimStage, string> = {
  geometry: "reading the geometry", cells: "cutting the cells", assemble: "building the equations", factor: "factorising the matrix",
  solve: "solving", contact: "finding where the parts touch", nonlinear: "following the load", modes: "finding the modes", time: "stepping in time", results: "reading the results",
};
/** Angle between neighbouring facets of a thermal study's geometry, rad: the chord deviation decides above a radius of 0.4 mm, and temperatures do not need rounder small holes (a board with 300 holes read in 25 s at 0.05). */
const THERMAL_ANG = 0.2;
/** Solving a thermal study together with flow studies (FR-FCPL-002): at most this many rounds, done when the hottest point moves less than this, K; the first round's film when no flow result exists yet, W/(m²·K). */
/** Solve together stops once the hottest point moves less than `TOGETHER_SHARE` of the part's spread (at most `TOGETHER_TOL` K, at least `TOGETHER_MIN` K): a part only a few kelvin over the water needs the finer step, or the flow's wall heat lags the part's by a fifth. */
const TOGETHER_ROUNDS = 8, TOGETHER_TOL = 0.5, TOGETHER_SHARE = 0.02, TOGETHER_MIN = 0.02, GUESS_FILM = 10;
const AUTO_DELAY = 700;

/**
 * New steady thermal studies solve on change by default (FR-TSOL-020). Not under webdriver unless `?simauto`, so the
 * smoke test's thermal blocks solve only when they click Solve.
 */
function thermalAutoDefault(): boolean {
  return getPref("simAuto") && !(navigator.webdriver && !new URLSearchParams(location.search).has("simauto"));
}
/** Settings ▸ Analysis: passes, ambient, grid levels and wind of a study made now. */
function withDefaults(st: Study, tunnel = false) {
  const d = studyDefaults();
  if (st.kind === "static" || st.kind === "thermal") st.settings.passes = d.passes;
  if (st.kind === "thermal") st.settings.ambient = d.ambient;
  if (st.flow) {
    st.flow.level = tunnel ? d.tunnelLevel : d.flowLevel;
    if (st.flow.tunnel) st.flow.tunnel.speed = d.wind;
  }
  return st;
}
/** The memory budget typed in the address (`?simmem=<MB>`, for tests), bytes; 0 = the default. */
const memLimit = () => { const v = Number(new URLSearchParams(location.search).get("simmem")); return v > 0 ? v * 2 ** 20 : 0; };
const pct = (v: number) => (Math.abs(v) < 0.01 ? (v === 0 ? "0" : "< 0.01") : sig(v));
const LARGE_NOTE = "The load is put on in steps and the shape followed as it bends and turns, so stiffening and large rotations count. The material stays elastic. Slower than a plain solve.";
const PLASTIC_NOTE = "Past its yield strength the material flows (von Mises), so stresses stop near yield and the part can give way. The load is put on in steps. Slower than a plain solve.";
const TANGENT_NOTE = "The stress–strain slope past yield (tangent modulus). 0 = the stress stays at yield.";
const RELIEF_NOTE = "The part is held by nothing: its supports are left out and the loads are balanced by its own inertia, as for a part in free flight or afloat.";
/** The most load cases a study has. */
export const MAX_CASES = 8;
/** What the disk cache keeps of a finished solve (FR-SOL-030). */
interface Kept { /** When it was solved (ISO time). */ at?: string; heatsinks?: Record<string, { comp: string; w: number }>; xids?: string[]; welds?: { id: string; name: string }[]; conns?: { id: string; name: string; spring: boolean }[]; bolts?: BoltKept[]; comps?: { key: string; name: string; body?: string[] }[]; off?: string[]; passes: PassResult[]; ids: string[]; ms: number; mesh: PlotMesh; parts?: number; bodyMats?: { name: string; sy: number; /** Tensile strength, MPa (0 = none): the fatigue check. */ su?: number; rigid?: boolean; /** Thermal studies: conductivity, W/(m·K); `kz` = through a board, when it differs. */ k?: number; kz?: number }[]; cases?: { id: string; name: string; passes: PassResult[] }[] }

/** A time in the UI's language. */
const timeText = (s: number) => timeIn(s, { s: t("s"), min: t("min"), h: t("h") });
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
/** Said with the results of the studies that keep one cell size beside small hollows (run.ts `finerCells`). */
const HOLE_NOTE = "Beside small holes and fillets the peak stress can read up to a third too high in studies with contact, large deflection, plasticity or 3D printing.";
const evenCells = (st: Study | null | undefined) => !!st && st.kind === "static" && !!(st.settings.large || st.settings.plastic || st.print || st.links?.some(l => l.type === "contact"));

/** Why a face cannot be picked for an item that works about an axis; null = it can. A bearing load presses square to a cylinder. */
function roundWhy(type: string, f: FaceInfo | undefined): string | null {
  if (type === "bearing") return f?.type === "cylinder" ? null : "Click a cylindrical face.";
  if (type !== "hinge" && type !== "torque" && type !== "centrifugal") return null;
  if (faceAxis(f)) return null;
  return type === "hinge" ? "A hinge needs a round face." : type === "torque" ? "Click a round face." : "Click a round face: its axis is the spin axis.";
}

const SUPPORTS: SupportType[] = ["fixed", "sliding", "hinge", "dirs", "elastic", "disp"];
const LOADS: LoadType[] = ["force", "pressure", "moment", "torque", "bearing", "remote", "hydro", "gravity", "centrifugal", "temperature", "flowp"];
/** Commands of a bar group that sit in its ▾ menu (FLY_TITLE names the menu). */
const MORE: Record<"sup" | "load" | "cool", string[]> = { sup: ["dirs", "elastic", "disp"], load: ["torque", "bearing", "remote", "hydro", "centrifugal", "temperature", "flowp"], cool: ["radx", "chassis", "insul"] };
const FLY_TITLE: Record<string, string> = { sup: "More supports", load: "More loads", cool: "More cooling conditions" };
const TOPO_TIP = "New topology study: a lighter shape for this part under its supports and loads";
const ICON: Record<string, string> = iconSet({
  spot: "spot", weld: "weld", connector: "connector", mass: "mass", newmodal: "modal", newbuckling: "buckling",
  newtopology: "topology", keep: "keep", new: "new", mat: "material", fixed: "fixed", sliding: "sliding",
  hinge: "hinge", dirs: "dirs", elastic: "elastic", disp: "disp", centrifugal: "centrifugal", torque: "torque",
  bearing: "bearing", hydro: "hydro", remote: "remote", refine: "refine", force: "force", pressure: "pressure",
  moment: "moment", gravity: "gravity", solve: "play", stop: "stop", results: "results", report: "report",
  probe: "probe", "mode-structural": "study", "mode-thermal": "thermal", "mode-flow": "flow", newflow: "new",
  newtunnel: "tunnel", fromthermal: "thermal", wind: "wind", tzoom: "fit", fluid: "fluid", wallheat: "wallheat",
  inflow: "inflow", invel: "wind", fanin: "fan", vent: "vent", air: "air", region: "region", newthermal: "new",
  ambient: "ambient", heat: "heat", vheat: "vheat", pkgheat: "pkgheat", hflux: "hflux", temp: "temp", conv: "conv",
  fan: "fan", rad: "rad", radx: "radx", chassis: "chassis", insul: "insul", transient: "transient",
  temperature: "temp", flowp: "flowp", porous: "porous", rotor: "rotor",
});
/** A forced air condition's speed, m/s (from the fan when it has one). */
const forcedSpeed = (f: ForcedAir) => (f.fan ? fanSpeed(f.fan.q, f.fan.a) : f.speed);
/** The flow direction's label (+X…−Z), or the nearest. */
const flowLabel = (d: ArrayLike<number>) => {
  let best = "+X", top = -Infinity;
  for (const [l, v] of FLOWS) { const c = v[0] * d[0] + v[1] * d[1] + v[2] * d[2]; if (c > top) { top = c; best = l; } }
  return best;
};

const TIP: Record<string, string> = {
  temperature: "Temperature: the part expands as it warms, uniformly or as a thermal study found; held, it is stressed",
  flowp: "Pressure from flow: the faces the fluid touches take the pressure a flow study found",
  fixed: "Fixed support: the faces cannot move",
  sliding: "Sliding support: the faces slide in their own plane but cannot move across it",
  hinge: "Hinge: round faces turn about their axis",
  dirs: "Fixed in directions: the faces are held along X, Y or Z",
  force: "Force on faces, spread over their area",
  pressure: "Pressure on faces",
  moment: "Moment on faces",
  gravity: "Gravity on the whole part",
  elastic: "Elastic support: the faces rest on springs",
  disp: "Enforced displacement: the faces are moved by a given distance",
  centrifugal: "Centrifugal load: the part spins about an axis",
  torque: "Torque on round faces, about their axis",
  bearing: "Bearing load: a force pressed onto the half of a hole or shaft that faces it",
  hydro: "Hydrostatic pressure: a fluid presses on the faces, more with depth",
  remote: "Remote load: a force and a moment at a point, carried to the faces",
  heat: "Heat power: watts made in the part or entering through faces",
  transient: "Over time: warm-up, cool-down and heaters switched on and off, from a start temperature",
  vheat: "Volume heat: watts per cubic metre made throughout the part, like a resistor or a coil",
  hflux: "Heat flux: watts per area entering through faces",
  temp: "Fixed temperature: the faces are held at a temperature, like a cold plate",
  conv: "Convection: the faces are cooled by air or a liquid",
  fan: "Forced air: a fan blows air over the faces; each face's film coefficient comes from the air speed and its length along the flow",
  rad: "Radiation: the faces radiate heat to the surroundings",
  radx: "Radiation between faces: two sets of faces exchange heat by radiation, like a valve bulb and the board under it",
  chassis: "Chassis wall: the faces a part is bolted or wired to, held at a temperature or passing heat to the room through a resistance; a board package's chassis shares go there",
  insul: "Insulated: no heat crosses the picked faces, so convection and radiation on all open surfaces leave them out",
  newthermal: "New thermal study: the temperatures of this part and where its heat goes",
  ambient: "Ambient temperature: the surroundings that convection and radiation give heat to",
};
/** What a thermal study plots. */
const THERMAL_PLOTS: PlotKind[] = ["temp", "rise", "flux", "err", "dmap"];
const THERMAL_ASSUMPTIONS = "Steady heat conduction with constant material properties. Results are estimates for design and depend on the heat sources and the cooling chosen: film coefficients above all are rough figures. They do not replace a validated analysis where one is required.";
const PLOTS: [PlotKind, string][] = [["vm", "von Mises stress"], ["u", "Displacement"], ["ux", "Displacement X"], ["uy", "Displacement Y"], ["uz", "Displacement Z"], ["sf", "Safety factor"], ["fsf", "Fatigue safety factor"], ["temp", "Temperature"], ["rise", "Temperature rise"], ["flux", "Heat flux"], ["err", "Error estimate"], ["dmap", "Difference from the map"], ["cstate", "Contact state"], ["peq", "Plastic strain"]];
/** Colours of the contact state plot (FR-FC-002): open, stuck (or closed without friction), slipping; grey = no contact face */
const CSTATE_RGB = [[0.55, 0.75, 0.95], [0.2, 0.62, 0.35], [0.93, 0.47, 0.1]];
const CSTATE_TEXT = ["Apart", "Stuck", "Slipping"];
const FATIGUE_NOTE = "How many times the study's loads can be repeated before a crack starts, read from an S-N curve. It uses the static result as it is: changing these settings needs no new solve.";
const FATIGUE_LIMITS = "This check is an estimate: test lives scatter by a factor of several. It covers one set of loads repeated at constant size, reads the von Mises stress and takes its steady part as tension.";
const isStatic = (st: Study) => !st.kind || st.kind === "static";
/** Safety factors above this are drawn as this (lightly loaded regions would hide the rest of the scale). */
const SF_TOP = 10;
/** The plot is a safety factor (yield or fatigue): low is bad, the scale is cut at `SF_TOP`. */
const isSf = (k: PlotKind) => k === "sf" || k === "fsf";
/** What a mode shape can be coloured by. */
const MODE_PLOTS: PlotKind[] = ["u", "ux", "uy", "uz"];
/** One swing of an animated mode shape, ms. */
const MODE_PERIOD = 1600;
/** Section caps are painted on a grid of this many steps each way. */
const CAP_GRID = 160;
const PATH_COLOR = 0x111827;
/** Frames of a recorded mode shape: one swing. */
const GIF_FRAMES = 24;
const SUPPORT_COLOR = 0x2f9e44, LOAD_COLOR = 0xd6336c, REFINE_COLOR = 0x1c7ed6, WELD_COLOR = 0xf08c00, CONNECTOR_COLOR = 0x9c36b5, MASS_COLOR = 0x0c8599;
/** A picked connection's patch: on its first component and on its second. */
const PATCH_A = 0xf59f00, PATCH_B = 0x1c7ed6;
/** Sections folded until someone opens them: rare options and the solver's accuracy. */
const RARE_SECTIONS = ["structural:sim-print", "structural:sim-fat", "structural:sim-acc", "thermal:sim-acc", "flow:sim-acc"];
const WELD_NOTE = "A weld joins two components along the picked edges. Set their connection to Sliding or Not joined, else the bonded faces carry the load and the weld almost nothing.";
const CONNECTOR_NOTE = "A connector ties the faces of its two sides together, each side moving as a whole: rigidly, or through a spring.";
const MASS_NOTE = "A mass is spread over its faces: it weighs under gravity and spinning, and lowers the natural frequencies.";
const SPOT_RESULT_NOTE = "Spot weld stress: the largest force of one spot over its area. Compare it with the allowable shear stress of the weld.";
const CONTACT_NOTE = "Contact: the two components press on each other but are not glued. Where the loads pull them apart they open; a gap up to the gap tolerance closes before they press. Along the faces friction holds them until it gives, then they slip (μ in the row, 0 = no friction). Modal and buckling studies take them as sliding.";
/** Coulomb friction a newly chosen Contact gets (FR-FC-001); a contact saved without μ stays frictionless */
const DEFAULT_MU = 0.2;
const GLUE_NOTE = "Adhesive: the two components are joined through an elastic layer of this thickness and modulus. Set the gap tolerance to at least the layer's thickness when they are modelled apart.";
const WELD_RESULT_NOTE = "Weld stress: the largest force per length over the throat. Compare it with the allowable stress of the weld metal.";
const BOLT_COLOR = 0x7048e8;
/** 3D printed parts: the print direction arrow, and the solid skin and the infill on section caps. */
const PRINT_COLOR = 0x0ca678;
/** The slicer preview's colours of what is extruded (sRGB), and the air between the infill's walls. */
const PRINT_EXT = [255, 125, 56], PRINT_PER = [255, 214, 77], PRINT_SOLID = [150, 84, 204], PRINT_INFILL = [176, 48, 41], PRINT_AIR = [238, 238, 242];
/** Largest texture side of a cap showing the print. */
const PRINT_TEX_MAX = 2048;
/** Shading across one extrusion (t = 0..1 across it): lit in the middle, darker at its sides, as a round bead. */
const bead = (t: number) => 0.62 + 0.38 * Math.sin(Math.PI * Math.min(1, Math.max(0, t)));
const PATTERN_NAME: Record<string, string> = { gyroid: "Gyroid", cubic: "Cubic", grid: "Grid", rectilinear: "Rectilinear", triangles: "Triangles", honeycomb: "Honeycomb", lightning: "Lightning" };
const UPS: [string, [number, number, number]][] = [["+Z", [0, 0, 1]], ["−Z", [0, 0, -1]], ["+Y", [0, 1, 0]], ["−Y", [0, -1, 0]], ["+X", [1, 0, 0]], ["−X", [-1, 0, 0]]];
const PRINT_NOTE = "Walls, top and bottom layers are solid; the inside is infill, with the stiffness and strength its pattern gives at that density. The layers bond less well than the plastic itself, so tension across them is checked on its own.";
/** Parts listed against a package map, and the difference (K) a row is marked at. */
const MAP_ROWS = 12, MAP_FAR = 5;
/** Colours of the thermal conditions on the model (FR-TLOAD-011, FR-TBC-013): heat red, held temperature blue, convection cyan, radiation amber. */
const THERMAL_COLOR: Record<string, number> = { heat: 0xe03131, vheat: 0xe03131, pkgheat: 0xe03131, hflux: 0xe03131, temp: 0x1c7ed6, conv: 0x1098ad, rad: 0xf08c00, radx: 0xae3ec9, chassis: 0x495057, insul: 0x8d6e63 };
const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
/** Blue, cyan, green, yellow, red. */
const RAMP: [number, number, number][] = [[0.11, 0.3, 0.85], [0.1, 0.75, 0.85], [0.25, 0.75, 0.3], [0.95, 0.85, 0.2], [0.88, 0.2, 0.15]];
const RAMP_CSS = `linear-gradient(90deg, ${RAMP.map(c => `rgb(${c.map(x => Math.round(x * 255)).join(",")})`).join(", ")})`;

function ramp(x: number, out: Float32Array, o: number) {
  const s = Math.min(1, Math.max(0, x)) * (RAMP.length - 1), i = Math.min(RAMP.length - 2, Math.floor(s)), f = s - i;
  for (let k = 0; k < 3; k++) out[o + k] = RAMP[i][k] + (RAMP[i + 1][k] - RAMP[i][k]) * f;
}

/** Three significant digits, without an exponent for everyday sizes. */
export function sig(x: number): string {
  if (!isFinite(x)) return "–";
  if (x === 0) return "0";
  const a = Math.abs(x);
  return a >= 1e6 || a < 1e-4 ? x.toExponential(2) : String(Number(x.toPrecision(3)));
}
/** `sig` for values between two ends that three digits would show alike (152.5 and 153.1 °C): as many digits as tell the ends apart, at most six. */
export function sigBetween(lo: number, hi: number): (x: number) => string {
  if (!isFinite(lo) || !isFinite(hi) || lo === hi || sig(lo) !== sig(hi)) return sig;
  for (let d = 4; d <= 6; d++) if (lo.toPrecision(d) !== hi.toPrecision(d)) return x => (isFinite(x) ? String(Number(x.toPrecision(d))) : "–");
  return sig;
}
const num = (s: string) => { const v = Number(s.trim().replace(",", ".")); return isFinite(v) ? v : null; };
const trim = (v: number) => String(Number(v.toPrecision(8)));

/** Shown with every result and in every report (FR-RES-060). */
const ASSUMPTIONS = "Linear elastic analysis with small displacements. Results are estimates for design and depend on the loads, supports and connections chosen. They do not replace a validated analysis where one is required.";
const LARGE_ASSUMPTIONS = "Elastic analysis with large displacements: the load keeps its direction as the part turns. Results are estimates for design and depend on the loads, supports and connections chosen. They do not replace a validated analysis where one is required.";
const PLASTIC_ASSUMPTIONS = "Elastic–plastic analysis (von Mises yield, linear hardening, load put on once and not taken off). Results are estimates for design and depend on the loads, supports and connections chosen. They do not replace a validated analysis where one is required.";
const BOTH_ASSUMPTIONS = "Elastic–plastic analysis with large displacements (von Mises yield, linear hardening, the load keeps its direction). Results are estimates for design and depend on the loads, supports and connections chosen. They do not replace a validated analysis where one is required.";
/** The assumptions statement of a static result (FR-RES-060). */
const assumptionsOf = (p?: PassResult) => (p?.plastic && p.large ? BOTH_ASSUMPTIONS : p?.plastic ? PLASTIC_ASSUMPTIONS : p?.large ? LARGE_ASSUMPTIONS : ASSUMPTIONS);

/** Bar commands that keep their label when the bar is too narrow for all labels: starting a study and solving it. */
const KEEP_LABEL = new Set(["new", "newmodal", "newthermal", "newflow", "newtunnel", "solve", "stop"]);

/** A modal pass that still moves a frequency by more than this, %, is shown as a warning. */
const MODAL_UNSETTLED = 10;

export class SimController {
  /** The study shown (view-only; the first one when unset or gone). */
  private activeId: string | null = null;
  /** Results came back from the model file while the Simulation tab was off: plot them when it opens. */
  private showKept = false;
  /** A face a right-click menu picked for the next study command (instead of the view's selection). */
  private menuFace: number | null = null;
  private edit: Edit | null = null;
  private res: Results | null = null;
  private running = false;
  /** Waiting for the assembly's build before a solve (`waits` = how often, for tests). */
  private waiting = false;
  private waits = 0;
  private progress = "";
  /** The solver's last report of the running solve (the status bar's progress line), and when the solve began. */
  private prog: SimProgress | null = null;
  private progT0 = 0;
  private progTimer = 0;
  private error: string | null = null;
  /** FR-FCPL-002: the surface temperatures (plot mesh points, mm, and °C) each thermal study found last, for flow studies whose walls take them. */
  private surfaces = new Map<string, { pos: Float32Array; t: Float32Array }>();
  /** A thermal study solved together with flow studies: rounds run and the hottest point after each (view only, by study id). */
  private together = new Map<string, { flows: string[]; tops: number[]; settled: boolean; tol: number }>();
  /** The first round of solving together, before any flow result: films are a plain guess (10 W/(m²·K), air at the flow's inlet). */
  private guessFilms = false;
  /** Films last read from a flow study, per component: area mm², share with no film from the flow, mean flow film, mean film used, W/(m²·K), mean air °C. */
  private filmStats: { comp: string; area: number; bare: number; hf: number; h: number; air: number }[] = [];
  /** Put before the thermal solve's progress line ("Round 2 of up to 5: "). */
  private lead = "";
  /** Item id → problem text, from the last Solve. */
  private problems = new Map<string, string>();
  private plot: { kind: PlotKind; deformed: boolean; scale: number; on: boolean; marks: boolean; vectors: boolean } = { kind: "vm", deformed: true, scale: 0, on: true, marks: true, vectors: false };
  /** Heat flux arrows drawn on the plot (thermal results). */
  private arrows = 0;
  /** Which analysis the command bar shows the commands of; it follows the open study's kind (`modeFor` = the study it was last set from). */
  private mode: Analysis = "structural";
  /** The flow study's side of the bar, the Study tab, the panel and the marks (src/flow/ui.ts). */
  private flow!: FlowUi;
  private topo!: TopoView;
  /** A running flow solve's line for the status bar. */
  private flowProg: { text: string; done: number } | null = null;
  /** Transient results: the output time shown (index), and the playback timer. */
  private frame = -1;
  private playTimer = 0;
  /** Transient results: the temperature typed for "time to reach", °C. */
  private reach: number | null = null;
  /** Transient results of an assembly: the components (solver domains) whose maximum is drawn over time; null = the three hottest at the end. View only. */
  private tcompSel: { key: string; ds: number[] } | null = null;
  /** The conductivity table open for editing: "" = the part's, else a component id (view only). */
  private ktOpen: string | null = null;
  /** Thermal studies: whose conductivity by direction is being edited (FR-TMAT-003): "" = the part, else a component id. */
  private k3Open: string | null = null;
  private modeFor: string | null = null;
  /** Hot spots of the results, found once per pass. */
  private hot: { res: Results; n: number; list: HotSpot[] } | null = null;
  /** The hot spot picked in the list (its label is drawn on the model). */
  private hotSel = -1;
  /** A thermal result's hottest points and sharp corners of the heat flux (FR-TRES-003), found once per pass. */
  private thot: { passes: PassResult[]; n: number; list: ThermalHot } | null = null;
  /** The hottest point picked in the list. */
  private thotSel = -1;
  /** Results of an assembly: the component (solver domain) shown alone, -1 = all of them. View only. */
  private compSel = -1;
  /** Plot-mesh vertices in view when one component is shown alone (1 = shown). */
  private mask: Uint8Array | null = null;
  /** The pairs found touching before a solve (FR-CON-003), for the model state and gap they were found with. */
  private found: { key: string; comps: { key: string; name: string }[]; list: Connection[] } | null = null;
  private finding = false;
  /** The bolts found among the fasteners (FR-CON-020), for the model state they were found in. */
  private boltsFound: { key: string; list: BoltUse[]; missed: { id: string; why: string }[] } | null = null;
  /** The connection whose patch is shown (its pair key), and what the Connections table is narrowed to. */
  private linkSel = "";
  /** A value taken on Tab: its change event, which follows when the field stayed, is not taken again. */
  private tabbed: HTMLInputElement | null = null;
  private linkFilter = { comp: "", type: "" };
  /** What the labels on the plot stand on: a plot-mesh triangle and the weights of the point in it. */
  private pins: { i: number[]; w: number[] }[] = [];
  private client = new SimClient();
  /** The study state whose kept results were last asked for, so each is looked up once. */
  private asked = "";
  /** Solve on change: the timer of the next look, the state it last started a solve for, and how many it started. */
  private autoTimer = 0;
  private autoFor = "";
  /** The studies a document was opened with: each is not solved by itself until something changes (opening a big
   *  assembly used to start its study at once, which read as a slow open). */
  private openedWith: { doc: string; studies: Set<string> } | null = null;
  private autoRuns = 0;
  private cacheHits = 0;
  private docId: string | null = null;
  /** The last results of each study, by document id: written with the model when it is saved, read back when it is opened. */
  private files = new Map<string, Map<string, SavedStudy>>();
  /** Entries of `files` read from an opened results file and not shown yet: only these show on the model by themselves. */
  private opened = new WeakSet<SavedStudy>();
  private fileHits = 0;
  private filesRead = 0;
  private marks = new THREE.Group();
  /** An assembly's solids as last sent to the solver (the solver names them by their place in this list). */
  private comps: { key: string; name: string; body?: string[] }[] = [];
  /** View only: parts made of several bodies whose body rows are shown in the Study tab's tables (part key). */
  private openParts = new Set<string>();
  private saved: { meshes: { mesh: THREE.Mesh; mat: THREE.Material | THREE.Material[] }[] } | null = null;
  private overlay: THREE.Mesh | null = null;
  // an assembly's plot follows its components (FR-CON-031): the part of each plot vertex, what is drawn, and how
  // the view shows each part now (moved by an exploded view or a drag, hidden, see-through)
  private partOf: Int32Array | null = null;
  private posed: { model: AsmModel; base: Float32Array; u: ArrayLike<number> | null; k: number; index: Uint32Array; nrm: Float32Array; dressed: (THREE.Material | THREE.Material[])[] } | null = null;
  private pose: { key: string; tfs: (Float32Array | null)[]; off: boolean[]; moved: number } = { key: "", tfs: [], off: [], moved: 0 };
  private poseBound = false;
  // results on section planes: the caps as the section manager last made them, and what was painted
  private caps: { mesh: THREE.Mesh }[] = [];
  private capGeos = new Map<THREE.Mesh, THREE.BufferGeometry>();
  private capBusy = false;
  private capAgain = false;
  private capsQueued = false;
  private capNote = false;
  private capInfo = { painted: 0, points: 0, hit: 0, min: 0, max: 0 };
  /** The results the solver worker still holds the solution of. */
  private solved: Results | null = null;
  private weldIds: string[] = [];
  private connIds: string[] = [];
  /** Which side of a connector the next clicked face goes to. */
  private connSide: 1 | 2 = 1;
  private mats: THREE.Material[] = [];
  private range: [number, number] = [0, 0];
  private usedScale = 0;
  /** Probe mode: a click on the plot pins the value there. */
  private probing = false;
  /** 3D printed parts (FR-PRT-001): the next view click picks the face lying on the bed; skin and core shown on section caps. */
  private pickingBed = false;
  private printShow = false;
  private printPrev: { key: string; field: PrintField } | null = null;
  // results along a path (FR-RES-031): picking its two points, and the values along it
  private pathing = false;
  private pathFirst: [number, number, number] | null = null;
  private pathKey = "";
  private pathData: { rows: PathRow[]; source: "solution" | "surface" } | null = null;
  private pathMark: THREE.Group | null = null;
  /** Remote load panel: the next click in the view sets the point. */
  private pickingAt = false;
  /** The study's probes found on the plot mesh: a triangle (three vertices) and the weights of the point in it. */
  private probes: Located[] = [];
  private probeKey = "";
  /** The plotted value per plot-mesh vertex, as drawn. */
  private vals: Float32Array | null = null;
  private probeLayer: HTMLElement | null = null;
  /** The last report saved (for tests). */
  private lastReport: { kind: string; blocks: number; images: number; series: number; texts: string; marks: Extreme[][] } | null = null;
  /** The highest and lowest values marked on each picture of the report being made. */
  private repMarks: Extreme[][] = [];
  /** Modal results: the mode shown (−1 = the first elastic one) and whether its shape swings. */
  private modeSel = -1;
  private animate = true;
  /** Mode animation speed (1 = one swing in `MODE_PERIOD`) and whether the mode table adds the effective masses up; view only. */
  private speed = 1;
  private cumul = false;
  /** Iso-clipping (FR-RES-007, view only): only the places at or beyond a value of the plotted result are drawn. */
  private iso: { on: boolean; below: boolean; value: number | null } = { on: false, below: false, value: null };
  /** The study's name is being typed. */
  private renaming = false;
  /** Peak values of the studies' last results (and the ones before the last change), kept per document in localStorage. */
  private sums: SummaryStore = {};
  private sumsDoc = "";
  /** What each study is compared with: "prev" or another study's id (view only). */
  private cmpSel: Record<string, string> = {};
  /** The load case shown (index into the results' cases); -1 = the envelope of them all. */
  private caseSel = -1;
  private errorIn = "";
  private recording = false;
  private gifs = 0;
  private lastGif: { bytes: number; frames: number; w: number; h: number } | null = null;
  private anim: { raf: number; base: Float32Array; u: Float32Array; scale: number; t0: number; frames: number } | null = null;

  constructor(private host: SimHost) {
    setResultsHub({
      pack: async (doc, parts) => {
        if (!getPref("simSaveResults")) return null;
        try { return await this.packFor(doc as SimDoc, parts); }
        catch (e) { toast(t("The analysis results could not be saved with the model: {err}", { err: t(e instanceof Error ? e.message : String(e)) }), "warn"); return null; }
      },
      take: async (id, bytes) => {
        try { return await this.takeFile(id, bytes); }
        catch (e) { toast(t("The analysis results kept with the model could not be read: {err}", { err: t(e instanceof Error ? e.message : String(e)) }), "warn"); return 0; }
      },
      lost: () => toast(t("The analysis results kept in this file are damaged. The model is whole: solve its studies again."), "warn"),
    });
    onPrefs((_p, keys) => { if (keys.includes("simSaveResults") && this.host.doc()) this.renderAll(); });
    host.section.capSource = () => (this.overlay && this.plot.deformed && !this.anim && !this.pose.moved ? this.overlay.geometry : null);
    host.section.onCaps = caps => this.capsChanged(caps);
    this.marks.name = "sim-marks";
    this.flow = new FlowUi({
      viewer: host.viewer, doc: () => this.host.doc(), change: (label, fn) => this.host.change(label, fn as (d: SimDoc) => void), model: () => this.host.model(), stateKey: () => this.host.stateKey(),
      faceNames: () => this.host.faceNames(), faceAt: (x, y) => this.host.faceAt(x, y), simGeo: (lin, ang) => this.host.simGeo(lin, ang), bodies: () => this.host.asm() ? [] : this.host.bodies(), fans: () => this.host.asm() ? this.host.comps().flatMap(c => (c.fan ? [{ comp: c.id, name: c.name, ...c.fan }] : [])) : [], blowers: () => this.host.asm() ? this.host.comps().filter(c => c.blower).map(c => c.name) : [], idle: () => this.host.idle() && !this.edit, showTab: () => this.host.showTab(),
      study: () => { const st = this.study(); return st?.kind === "flow" && this.mode === "flow" ? st : null; },
      busy: () => this.running, render: () => this.renderAll(), legend: () => this.renderLegend(),
      running: on => { this.running = on; this.flowProg = on ? { text: "", done: 0 } : null; if (on) this.startStatus(); this.renderAll(); this.renderStatus(); },
      progress: (text, done) => { if (this.flowProg) { this.flowProg = { text, done }; this.renderStatus(); } },
      thermalSurface: id => this.thermalSurface(id),
      heated: id => this.heatedComps(id),
      kept: (st, key, at, data) => this.keepOther("flow", st, key, at, data),
      solveWith: async id => { this.openStudy(id); await this.solve(); },
      openStudy: id => this.openStudy(id),
      radiate: id => { this.openStudy(id); if (this.study()?.id === id) this.command("radx"); },
    });
    this.topo = new TopoView({
      viewer: host.viewer, model: () => this.host.model(),
      study: () => { const st = this.study(); return st?.kind === "topology" && this.mode === "structural" && !this.host.asm() ? st : null; },
      change: (label, fn) => { const id = this.study()?.id; if (id) this.host.change(label, d => { const s = d.studies?.find(x => x.id === id); if (s) fn(s); }); },
      running: on => { this.running = on; this.flowProg = on ? { text: "", done: 0 } : null; if (on) this.startStatus(); this.renderAll(); this.renderStatus(); },
      progress: (text, done) => { if (this.flowProg) { this.flowProg = { text, done }; this.renderStatus(); } },
      render: () => this.renderAll(), legend: () => this.renderLegend(),
      keyOf: st => { const doc = this.host.doc(); return doc ? this.keyOf(doc, st) : ""; },
      docId: () => this.host.doc()?.id ?? "",
      kept: (st, key, at, data) => this.keepOther("topo", st, key, at, data),
      shapeShown: () => this.host.redraw(),
      makePart: (tris, st) => (this.host.asm() || !this.host.makePart ? Promise.resolve(false) : this.host.makePart(tris, st).then(ok => this.madePart(ok))),
      makeMilled: (mill, st) => (this.host.asm() || !this.host.makeMilled ? Promise.resolve(false) : this.host.makeMilled(mill, st).then(ok => this.madePart(ok))),
      holes: st => this.looseHoles(st),
      keepName: st => itemName(st, "keep", t),
      needs: st => this.topoNeeds(st),
    });
    $("#sim-tools").addEventListener("click", e => {
      const f = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-fly]");
      if (f && !f.disabled) { this.flyMenu(f); return; }
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-s]");
      if (b && !b.disabled) this.command(b.dataset.s!);
    });
    // the analysis switch is a radio group: the arrow keys move it, as they do in any group of radio buttons
    $("#sim-tools").addEventListener("keydown", e => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>(".sim-mode [role=radio]");
      const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
      if (!b || !step || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const all = [...$("#sim-tools").querySelectorAll<HTMLButtonElement>(".sim-mode [role=radio]:not(:disabled)")];
      const next = all[(all.indexOf(b) + step + all.length) % all.length];
      if (!next || next === b) return;
      e.preventDefault(); e.stopPropagation();
      const id = next.dataset.s!;
      this.command(id);
      $("#sim-tools").querySelector<HTMLButtonElement>(`[data-s="${id}"]`)?.focus();
    });
    const tree = $("#sim-tree");
    tree.addEventListener("click", e => this.treeClick(e));
    tree.addEventListener("change", e => this.treeChange(e.target as HTMLInputElement));
    // rows that act on a click (tabindex 0) take Enter and Space too
    tree.addEventListener("keydown", e => {
      const row = e.target as HTMLElement;
      if ((e.key !== "Enter" && e.key !== " ") || row.tagName !== "TR" || !row.dataset.a) return;
      e.preventDefault(); row.click();
    });
    const pm = $("#sim-pm");
    // ✓ / ✕ work on the first click after typing a value: pressing them keeps the focus in the field, so its change
    // (which redraws the panel) does not replace the button under the pointer; ✓ takes the typed value first
    // a click into another field of the panel: the field left fires change, the panel is drawn again and the clicked field is gone, so it is found again and focused
    pm.addEventListener("pointerdown", e => {
      const f = e.target as HTMLElement | null;
      if (e.button !== 0 || !f || !/^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName)) return;
      const key = f.tagName + Object.entries(f.dataset).map(([k, v]) => `[data-${k.replace(/[A-Z]/g, c => "-" + c.toLowerCase())}="${CSS.escape(v ?? "")}"]`).join("");
      setTimeout(() => {
        if (f.isConnected) return;
        const now = pm.querySelector<HTMLElement>(key), a = document.activeElement;
        if (now && !(a && a !== document.body && pm.contains(a))) now.focus();
      }, 0);
    }, true);
    const okBtn = (e: Event) => (e.target as Element | null)?.closest?.(".pm-ok, .pm-cancel");
    pm.addEventListener("pointerdown", e => { if (e.button === 0 && okBtn(e)) e.preventDefault(); }, true);
    pm.addEventListener("click", e => {
      const b = okBtn(e), f = document.activeElement;
      if (!b || b.matches(".pm-cancel") || !(f instanceof HTMLInputElement) || !pm.contains(f)) return;
      if (f.type !== "checkbox" && f.type !== "radio" && f.value !== f.defaultValue) f.dispatchEvent(new Event("change", { bubbles: true }));
    }, true);
    pm.addEventListener("click", e => this.panelClick(e));
    pm.addEventListener("change", e => { if (e.target === this.tabbed) { this.tabbed = null; return; } this.panelChange(e.target as HTMLInputElement); });
    // Tab out of a changed value: the change redraws the panel, which lost the browser's place in the tab order
    // (typing X Tab Y Tab Z left Z unchanged), so the value is taken here and the next field focused by hand
    pm.addEventListener("keydown", e => {
      const el = e.target as HTMLElement;
      // the flow Opening panel: Enter in a field takes the typed value and accepts, Esc cancels (as its ✓ and ✕ say)
      if (this.mode === "flow" && (e.key === "Enter" || e.key === "Escape") && !e.altKey && !e.ctrlKey && !e.metaKey && (el instanceof HTMLInputElement || (el instanceof HTMLSelectElement && e.key === "Escape")) && this.flow.panelKey(e, el)) { e.preventDefault(); e.stopPropagation(); return; }
      // any other item's panel: Enter in a field takes the typed value and accepts, as ✓ (walkthrough WT5), Esc cancels
      if (this.mode !== "flow" && this.edit && (e.key === "Enter" || e.key === "Escape") && !e.altKey && !e.ctrlKey && !e.metaKey && el instanceof HTMLInputElement) {
        e.preventDefault(); e.stopPropagation();
        if (e.key === "Escape") { this.cancel(); return; }
        if (el.type === "text" && el.value !== el.defaultValue) { this.tabbed = el; this.panelChange(el); this.tabbed = null; }
        this.ok();
        return;
      }
      if (e.key !== "Tab" || e.altKey || e.ctrlKey || e.metaKey || !(el instanceof HTMLInputElement) || el.type !== "text" || el.value === el.defaultValue) return;
      const attr = el.dataset.n != null ? "n" : el.dataset.q != null ? "q" : el.dataset.k != null ? "k" : null;
      if (!attr) return;
      e.preventDefault();
      const sel = `[data-${attr}="${el.dataset[attr]}"]${el.dataset.i != null ? `[data-i="${el.dataset.i}"]` : ""}`;
      this.tabbed = el;
      this.panelChange(el);
      const items = [...pm.querySelectorAll<HTMLElement>("input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled])")].filter(x => x.offsetParent && x.tabIndex >= 0);
      const now = el.isConnected ? el : pm.querySelector<HTMLElement>(sel);
      const next = now ? items[items.indexOf(now) + (e.shiftKey ? -1 : 1)] : null;
      next?.focus();
      if (next instanceof HTMLInputElement && next.type === "text") next.select();
      this.tabbed = null;
    });
    $("#sim-summary").addEventListener("click", e => this.summaryClick(e));
    const lg = $("#sim-legend");
    lg.addEventListener("change", e => { if (this.topo.legendChange(e.target as HTMLInputElement)) return; if (this.mode !== "flow" || !this.flow.legendChange(e.target as HTMLInputElement)) this.legendChange(e.target as HTMLInputElement); });
    // the time slider moves the shown time as it is dragged
    const cv = this.host.viewer.renderer.domElement;
    cv.addEventListener("pointermove", e => this.hoverProbe(e));
    cv.addEventListener("pointerleave", () => this.hideHover());
    // a plain click beside the shown results (empty space, or a component greyed out) goes back to the whole picture
    let down: { x: number; y: number } | null = null;
    cv.addEventListener("pointerdown", e => { down = e.button === 0 && !e.ctrlKey && !e.shiftKey && !e.metaKey && !e.altKey ? { x: e.clientX, y: e.clientY } : null; });
    cv.addEventListener("pointerup", e => {
      const d = down; down = null;
      if (!d || e.button !== 0 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4) return;
      if (!this.plot.on || this.probing || (this.compSel < 0 && this.hotSel < 0 && this.thotSel < 0) || this.plotHit(e.clientX, e.clientY)) return;
      this.showWhole();
    });
    lg.addEventListener("input", e => { const el = e.target as HTMLInputElement; if (el.dataset.k === "topoiso") this.topo.legendChange(el); else if (el.dataset.k === "time") { this.stopPlay(); this.seek(Number(el.value), true); } else if ((el.dataset.k === "fpos" || el.dataset.k === "fframe") && this.mode === "flow") this.flow.legendChange(el, true); });
    lg.addEventListener("click", e => {
      const a = (e.target as HTMLElement).closest<HTMLElement>("[data-a]")?.dataset.a;
      if (this.mode === "flow" && this.flow.legendClick(a)) return;
      if (this.topo.legendClick(a)) return;
      if (a === "close") { this.plot.on = false; this.setProbing(false); this.showPlot(); this.renderAll(); }
      else if (a === "probe") this.setProbing(!this.probing);
      else if (a === "path") { this.pathing = !this.pathing; this.pathFirst = null; this.setProbing(false); this.drawPath(); this.renderLegend(); }
      else if (a === "noprobes") this.setProbes(t("Clear probes"), () => []);
      else if (a === "probecsv") this.exportProbes();
    else if (a === "gif") void this.recordGif().then(b => { if (b) toast(t("GIF saved"), "success"); });
      else if (a === "tplay") { if (this.playTimer) { this.stopPlay(); this.seek(this.frame); } else this.startPlay(); }
    });
    onCmTab(tab => {
      if (tab === "simulation" && this.host.doc()) this.host.showTab();
      // results that came back with the model file: shown the first time the Simulation tab opens
      if (tab === "simulation" && this.showKept && this.res?.fromFile && !this.res.old && !this.stale()) { this.showKept = false; this.plot.on = true; this.showPlot(); const sv = this.files.get(this.host.doc()?.id ?? "")?.get(this.res.study); if (sv) this.opened.delete(sv); }
      this.renderAll(); this.drawMarks();
      // the model may have changed on another tab: the flow region is checked again
      if (tab === "simulation") this.flow.changed();
    });
    onLangChange(() => this.renderAll());
    this.renderAll();
  }

  // ---------- state ----------

  private study(): Study | null {
    const doc = this.host.doc(), list = doc?.studies ?? [];
    // the study used last in this document is the one shown (FR-STU-003)
    if (this.activeId == null && doc && list.length > 1) { try { this.activeId = localStorage.getItem(`mc:simStudy:${doc.id}`); } catch { /* no storage */ } }
    return list.find(s => s.id === this.activeId) ?? list[0] ?? null;
  }
  private setActive(id: string) {
    this.activeId = id; this.renaming = false;
    const doc = this.host.doc();
    if (doc) { try { localStorage.setItem(`mc:simStudy:${doc.id}`, id); } catch { /* no storage */ } }
  }
  /** The value iso-clipping cuts at, in the solver's units: the typed one, else 2 for a safety factor, else the middle of the range. */
  private isoValue(): number {
    if (this.iso.value != null) return this.iso.value;
    const [lo, hi] = this.range;
    return isSf(this.plot.kind) && lo < 2 && hi > 2 ? 2 : (lo + hi) / 2;
  }
  /** The scale the deformed shape is drawn at. */
  private shapeScale(r: PassResult): number {
    // over the load steps the scale of the full load is kept, so the shape grows as the slider moves
    const S = this.res?.nl?.nlSteps, top = S ? Math.max(r.maxU, ...S.maxU) : r.maxU;
    return this.plot.scale > 0 ? this.plot.scale : r.large ? 1 : top > 0 ? ((r.modes ? 0.08 : 0.05) * this.host.viewer.modelSize) / top : 1;
  }
  private fileBase(): string {
    const doc = this.host.doc(), st = this.study();
    return `${doc?.name ?? "model"}-${st?.name ?? "study"}`.replace(/[\\/:*?"<>|]+/g, "_");
  }
  /** "Over the load" (11c-1): largest displacement against the load, where yield starts, CSV of the steps. */
  private overLoadHtml(full: PassResult): string {
    const S = full.nlSteps!;
    if (S.lambda.length < 2) return "";
    const uf = UNITS[units.current].f, c = loadCurve(S);
    const sy = full.plastic ? this.yieldAt(full, 0) : 0, fy = firstYield(S, sy);
    let html = `<div class="sim-sec sim-overload"><h4>${esc(t("Over the load"))}</h4>`
      + `<p class="sim-note muted">${esc(t("Largest displacement, {u}, against the share of the load", { u: units.current }))}</p>`
      + timeChartSvg(c.load.map(l => l * 100), [{ name: t("Largest displacement"), v: c.u.map(u => u * uf), color: SERIES_COLORS[0] }], this.frame + 1, p => `${Number(p.toPrecision(3))} %`);
    if (fy != null) html += `<p class="sim-note" data-v="nlyield">${esc(t("Yield starts at about {p} % of the load", { p: sig(fy * 100) }))}</p>`;
    else if (full.plastic) html += `<p class="sim-note" data-v="nlyield">${esc(t("Nothing reaches yield up to full load"))}</p>`;
    return html + `<button class="btn small" data-a="nlcsv" title="${esc(t("Save the displacement, stress and plastic strain at each load step as a CSV file"))}">${esc(t("Steps as CSV"))}</button></div>`;
  }

  private exportSteps() {
    const S = this.res?.nl?.nlSteps;
    if (S) download(new Blob([nlCsv(S, units.current, UNITS[units.current].f)], { type: "text/csv" }), `${this.fileBase()}-load-steps.csv`);
  }

  private exportHot() {
    const hs = this.hotList();
    if (hs.length) download(new Blob([hotCsv(hs)], { type: "text/csv" }), `${this.fileBase()}-hot-spots.csv`);
  }
  /** The deformed shape (a modal study: the shown mode's) at the scale drawn, as a binary STL (FR-REP-003). */
  private exportStl() {
    const res = this.res, r0 = res?.passes.at(-1);
    if (!res || !r0 || this.stale()) return;
    const shape = r0.shapes?.[this.modeIndex(r0)], r: PassResult = shape ? { ...r0, u: shape } : r0;
    const k = this.shapeScale(r), bytes = stlBytes(res.mesh.pos, res.mesh.index, r.u, k);
    this.lastStl = { bytes: bytes.length, tris: new DataView(bytes.buffer).getUint32(80, true), scale: k };
    download(new Blob([bytes.buffer as ArrayBuffer], { type: "model/stl" }), `${this.fileBase()}-deformed.stl`);
  }
  private lastStl: { bytes: number; tris: number; scale: number } | null = null;

  /**
   * The shown thermal result as a package's mesh (FR-TREP-010, FR-TRES-030): surface temperatures on the plot mesh,
   * one part per heat load's package part or component (the board = part 0); null when there is none to show.
   */
  private studyMesh(of?: { res: Results; st: Study }): { mesh: ThermalMesh; parts: ExportPart[] } | null {
    // a component "R14<1>" came from the STEP solid "R14" (its second solid is "…#2")
    const bodyName = (n: string) => n.replace(/#\d+$/, "").replace(/<\d+>$/, "");
    const res = of ? of.res : this.res, last = res?.passes.at(-1), T = last?.thermal, st = of ? of.st : this.study(), doc = this.host.doc();
    if (!res || !last || !T || !st || !doc || !of && this.stale()) return null;
    const tris = res.mesh.index.length / 3, part = new Int32Array(tris), dom = last.dom;
    const parts: ExportPart[] = [];
    if (res.comps && dom && T.comps) {
      const off = new Set(st.suppressed ?? []), pk = st.loads.find(l => l.type === "pkgheat" && !off.has(l.id));
      const boards = new Set<string>([...(pk?.board ? [pk.board] : []), ...Object.entries(st.comps ?? {}).filter(([, c]) => c.board).map(([id]) => id)]);
      const idOf = new Int32Array(res.comps.length).fill(-1), byComp = new Map<string, number[]>();
      res.comps.forEach((c, d) => { const id = compOf(c.key); if (boards.has(id)) idOf[d] = 0; else byComp.set(id, [...(byComp.get(id) ?? []), d]); });
      const add = (id: number, doms: number[], extra: Partial<ExportPart>, name: string) => {
        const rows = doms.map(d => T.comps![d]).filter(Boolean);
        for (const d of doms) idOf[d] = id;
        parts.push({ id, designator: name, bodies: [...new Set(doms.map(d => bodyName(res.comps![d].name)))], p: rows.reduce((a, x) => a + (x.power ?? 0), 0), t: rows.length ? Math.max(...rows.map(x => x.max)) : undefined, ...extra });
      };
      let next = 1;
      const ptemps = this.partTempRows(res, st);
      for (const x of pk?.parts ?? []) next = Math.max(next, x.id + 1);
      for (const x of pk?.parts ?? []) {
        const doms = x.comps.flatMap(c => byComp.get(c) ?? []).filter(d => idOf[d] < 0);
        const pt = ptemps.find(y => y.name === x.name), tj = pt && pt.kind !== "body" ? { t: pt.t, tKind: pt.kind } : {};
        // a package part's power is its whole power, wherever the split put it (board, heatsink, chassis, the part)
        if (doms.length) add(x.id, doms, { path: x.path, limit: x.limit, p: x.off ? 0 : x.p, ...tj }, x.name);
      }
      for (const [, doms] of byComp) { const left = doms.filter(d => idOf[d] < 0); if (left.length) add(next++, left, {}, bodyName(res.comps[left[0]].name)); }
      // a triangle belongs to the component whose mesh it came from (the sampled domain is ambiguous where two touch)
      const am = this.host.model() as AsmModel | null, vp = am?.parts ? this.partsOfMesh(am, res.mesh) : null, all = new Map<string, number[]>();
      res.comps.forEach((c, d) => { const id = compOf(c.key); all.set(id, [...(all.get(id) ?? []), d]); });
      const meshComp = am?.parts ? am.parts.map((_p, k) => compOf(am.names[am.faceOff[k]] ?? "")) : [];
      for (let t3 = 0; t3 < tris; t3++) {
        const v = res.mesh.index[3 * t3];
        let d = dom[v];
        if (vp && vp[v] >= 0) { const ds = all.get(meshComp[vp[v]]); if (ds?.length && !ds.includes(d)) d = ds[0]; }
        part[t3] = Math.max(0, idOf[d] ?? 0);
      }
    } else {
      part.fill(1);
      parts.push({ id: 1, designator: doc.name, bodies: [doc.name], p: T.applied, t: T.max });
    }
    const pOf = new Map(parts.map(x => [x.id, x.p ?? 0])), power = new Float32Array(tris);
    for (let i = 0; i < tris; i++) power[i] = pOf.get(part[i]) ?? 0;
    // board faces: top, bottom or edge by the normal (the package frame has z up from the board's bottom face)
    let face: Int8Array | undefined;
    if (part.some(x => x === 0)) {
      face = new Int8Array(tris);
      const n = res.mesh.nrm, ix = res.mesh.index;
      for (let i = 0; i < tris; i++) if (part[i] === 0) { const z = n[3 * ix[3 * i] + 2] + n[3 * ix[3 * i + 1] + 2] + n[3 * ix[3 * i + 2] + 2]; face[i] = z > 2.1 ? 1 : z < -2.1 ? 2 : 3; }
    }
    const temp = Float32Array.from(last.vm);
    let lo = Infinity, hi = -Infinity;
    for (const v of temp) { if (v < lo) lo = v; if (v > hi) hi = v; }
    const mesh: ThermalMesh = { pos: Float32Array.from(res.mesh.pos), temp, tri: Uint32Array.from(res.mesh.index), part, face, power, ambient: st.settings.ambient ?? DEFAULT_AMBIENT, range: [lo, hi] };
    return { mesh, parts };
  }

  /**
   * The thermal result as a thermal package (FR-TREP-010): surface temperatures on the plot mesh, one part per heat
   * load's package part or component (the board = part 0), the heat-source table, the view and the manifest.
   */
  private async exportPackage() {
    const res = this.res, last = res?.passes.at(-1), st = this.study(), doc = this.host.doc(), got = this.studyMesh();
    if (!res || !last || !st || !doc || !got) return;
    const { mesh, parts } = got;
    const boxes = partBoxes(mesh);
    for (const x of parts) x.box = boxes.get(x.id);
    // the view, as the report draws it
    const was = { ...this.plot }, im = this.capture("temp", "image/png", false);
    this.plot = was;
    this.showPlot();
    const picture = im ? Uint8Array.from(atob(im.src.split(",")[1] ?? ""), c => c.charCodeAt(0)) : undefined;
    const enc = st.settings.enclosure, run = res.tr?.transient;
    const name = this.fileBase();
    const files = await packageFiles({
      name, design: doc.name, app: `MöbiusCAD ${__APP_VERSION__}`, created: new Date().toISOString().replace(/\.\d+Z$/, "Z"), mesh, parts, picture,
      settings: { ambient: st.settings.ambient ?? DEFAULT_AMBIENT, enclosure: typeof enc === "string" ? enc : undefined },
      study: { name: st.name, kind: run ? "transient" : "steady", time: run ? run.times[Math.max(0, this.frame)] : undefined },
    });
    const bytes = await zip(files);
    this.lastPkg = { name: `${name}-thermal.zip`, files: files.map(f => f.name), parts: parts.map(x => ({ id: x.id, designator: x.designator, p: x.p ?? 0, t: x.t ?? null })), bytes: bytes.length, data: bytes };
    download(new Blob([bytes as BlobPart], { type: "application/zip" }), `${name}-thermal.zip`);
  }
  private lastPkg: { name: string; files: string[]; parts: { id: number; designator: string; p: number; t: number | null }[]; bytes: number; data: Uint8Array } | null = null;

  /** What the results depend on: the model, the material and the study's set-up. */
  private keyOf(_doc: SimDoc, st: Study) {
    const model = this.host.stateKey();
    // a package part's limit, rated life and Rjc only change what the results say, not the solve (FR-TBRD-022)
    const loads = st.loads.map(l => (l.type === "pkgheat" && l.parts ? { ...l, parts: l.parts.map(({ limit: _l, life: _f, rjc: _r, ...x }) => x) } : l));
    const parts: unknown[] = [...model.head, st.supports, loads, st.settings, st.suppressed ?? null];
    if (st.refine?.length) parts.push(st.refine);
    // a printed part (FR-PRT-001): the layer bond strength only rates the result
    const pr = this.printOf(st);
    if (pr) { const { bond: _b, bed: _f, ...solve } = pr; parts.push(["print", solve]); }
    // thermal stress: the temperatures come from another study, so its set-up counts too
    const from = st.loads.find(l => l.type === "temperature" && l.from)?.from, src = from ? this.host.doc()?.studies?.find(x => x.id === from) : null;
    if (src) parts.push(["temp-from", src.supports, src.loads, src.settings, src.mats ?? null, src.suppressed ?? null, ...(src.links?.length || src.comps ? [src.links ?? null, src.comps ?? null] : []), ...(src.kt && Object.keys(src.kt).length ? [["kt", src.kt]] : []), ...(src.k3 && Object.keys(src.k3).length ? [["k3", src.k3]] : [])]);
    if (st.mats && Object.keys(st.mats).length) parts.push(Object.entries(st.mats).sort(([a], [b]) => (a < b ? -1 : 1)));
    if (st.kind === "thermal" && st.kt && Object.keys(st.kt).length) parts.push(["kt", Object.entries(st.kt).sort(([a], [b]) => (a < b ? -1 : 1))]);
    if (st.kind === "thermal" && st.k3 && Object.keys(st.k3).length) parts.push(["k3", Object.entries(st.k3).sort(([a], [b]) => (a < b ? -1 : 1))]);
    if (st.welds?.length) parts.push(st.welds.map(w => (w.on === "points" ? [w.id, w.edges, w.points ?? [], w.dia ?? DEFAULT_SPOT] : [w.id, w.edges])));
    if (st.connectors?.length) parts.push(st.connectors.map(c => [c.id, c.faces.map(f => f.name), c.faces2.map(f => f.name), c.kind, c.k, c.kr ?? null]));
    if (st.masses?.length) parts.push(st.masses.map(m => [m.id, m.faces.map(f => f.name), m.mass]));
    parts.push(...model.tail);
    if (st.links?.length) parts.push(st.links);
    if (st.comps && Object.keys(st.comps).length) parts.push(Object.entries(st.comps).sort(([a], [b]) => (a < b ? -1 : 1)));
    const bolts = this.boltSettings(st);
    if (bolts.length) parts.push(bolts);
    // a film taken from a flow study (FR-FCPL-001): its solve counts, so a new flow result makes these results stale
    const films = st.kind === "thermal" ? st.supports.filter(x => x.type === "conv" && x.flow && !(st.suppressed ?? []).includes(x.id)).map(x => [x.id, this.flow.filmKey(x.flow!)]) : [];
    if (films.length) parts.push(["films", films]);
    // pressure from a flow study (FR-FCPL-010): its solve counts too
    const fps = st.kind === "static" ? st.loads.filter(l => l.type === "flowp" && l.from && !(st.suppressed ?? []).includes(l.id)).map(l => [l.id, this.flow.pressureKey(l.from!)]) : [];
    if (fps.length) parts.push(["flowp", fps]);
    if (st.kind === "modal") parts.push("modal");
    else if (st.kind === "topology") parts.push(["topology", st.topo ? { ...st.topo, mill: st.topo.mill ? (st.topo.mill.axes && st.topo.mill.axes.length > 1 ? [...st.topo.mill.axes].sort().join("") : st.topo.mill.along) : undefined } : null]);
    else if (st.kind === "buckling") parts.push("buckling");
    else if (st.kind === "thermal") parts.push(this.powerCases(st).length ? ["thermal", st.cases!.map(c => [c.id, c.off])] : "thermal");
    else if (st.cases?.length) parts.push(st.cases.map(c => [c.id, c.off]));
    // keys sorted: a document read back from its file (saved with sorted keys) gives the same key
    return stableJson(parts);
  }

  private foundKey(st: Study) { const off = [...offComps(st), ...(st.kind === "thermal" ? ["*thermal"] : this.solidScrews(st).map(id => `-${id}`))].sort(); return JSON.stringify(off.length ? [this.host.stateKey(), st.settings.gap ?? DEFAULT_GAP, off] : [this.host.stateKey(), st.settings.gap ?? DEFAULT_GAP]); }
  /** What of the bolts' settings a solve depends on (the property class only rates the result). */
  private boltSettings(st: Study) {
    return Object.entries(st.bolts ?? {}).filter(([, b]) => b.off || (b.preload ?? 0) > 0).sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, b]) => [id, b.off ? 1 : 0, b.off ? 0 : b.preload ?? 0, b.torque ? b.k ?? NUT_FACTOR : 0]);
  }
  /** The screws the study takes as solids, not as bolts. */
  private solidScrews(st: Study) { return Object.entries(st.bolts ?? {}).filter(([, b]) => b.off).map(([id]) => id).sort(); }
  private boltKey(st: Study) { return JSON.stringify([this.host.stateKey(), [...offComps(st)].sort(), this.solidScrews(st)]); }
  private freshBolts(st: Study | null | undefined) { return st && this.boltsFound && this.boltsFound.key === this.boltKey(st) ? this.boltsFound : null; }
  /** The screws of the assembly a study can take as bolts. */
  private screws(st: Study) { const off = offComps(st); return this.host.asm() ? this.host.comps().filter(c => c.fastener?.role === "screw" && !off.has(c.id)) : []; }

  /**
   * The bolts of the study among the solver's bodies: every toolbox screw (unless the study takes it as a
   * solid) with the nut and washers on its axis, and the two patches it holds together.
   */
  private async boltsOf(st: Study, bodies: { key: string; tris: Float64Array; mat?: { E?: number | null } | null }[]): Promise<BoltUse[]> {
    const key = this.boltKey(st), had = this.freshBolts(st);
    if (had) return had.list;
    const off = offComps(st), live = bodies.filter(b => !off.has(compOf(b.key))), comps = this.host.comps();
    const solid = new Set(this.solidScrews(st));
    const fs = comps.filter(c => c.fastener && !off.has(c.id) && !solid.has(c.id));
    if (!fs.some(c => c.fastener!.role === "screw")) { this.boltsFound = { key, list: [], missed: [] }; return []; }
    const fast = fs.flatMap(c => { const body = live.findIndex(b => compOf(b.key) === c.id), f = c.fastener!; return body < 0 ? [] : [{ body, kind: f.role, d: f.d, pitch: f.pitch, o: f.o, z: f.z }]; });
    const r = await this.client.bolts(live.map(b => b.tris), fast);
    const idOf = (i: number) => compOf(live[i]?.key ?? ""), nameOf = (id: string) => comps.find(c => c.id === id)?.name ?? id;
    const list = r.bolts.map(b => {
      const id = idOf(b.screw), E = live[b.screw]?.mat?.E;
      return { id, name: nameOf(id), members: b.members.map(idOf), d: b.d, pitch: b.pitch, tapped: b.tapped, a: b.a, b: b.b, E: E && E > 0 ? E * 1000 : 210000, ca: idOf(b.ia), cb: idOf(b.ib) };
    });
    this.boltsFound = { key, list, missed: r.missed.map(m => ({ id: idOf(m.screw), why: m.why })) };
    return list;
  }
  /** Component pairs a bolt clamps (FR-TCON-003), as `pairKey`s; `uses` = the bolts found, or the cached ones. */
  private boltedPairs(uses: BoltUse[] | null | undefined): Set<string> {
    return new Set((uses ?? []).filter(b => b.ca && b.cb && b.ca !== b.cb).map(b => pairKey(b.ca, b.cb)));
  }
  private freshFound(st: Study | null | undefined) { return st && this.found && this.found.key === this.foundKey(st) ? this.found : null; }

  /** Finds the pairs of components that touch or come within the gap, without solving (FR-CON-003). */
  async findLinks() {
    const st = this.study();
    if (!st || !this.host.asm() || this.finding || this.running) return;
    if (!(await this.built()) || this.study() !== st || this.finding || this.running) return;
    if (!this.host.model()) { toast(t("The assembly has no components to analyse yet."), "warn"); return; }
    this.finding = true;
    this.renderAll();
    try {
      const size = this.host.viewer.modelSize, key = this.foundKey(st);
      const { regions } = await this.host.simGeo(Math.max(0.002, size * 2e-5), st.kind === "thermal" ? THERMAL_ANG : 0.05);
      const off = offComps(st);
      // a thermal study keeps the fasteners as solids: heat passes through them
      const uses = await this.boltsOf(st, regions ?? []);
      // (its bolts still give the pairs they clamp a bolted joint's conductance)
      if (st.kind !== "thermal") for (const b of uses) for (const m of b.members) off.add(m);
      await this.findFrom((regions ?? []).filter(b => !off.has(compOf(b.key))), st.settings.gap ?? DEFAULT_GAP, key);
      const n = this.found?.key === key ? this.found.list.length : 0;
      toast(n ? t("Connections found: {n}", { n }) : t("No components touch within the gap tolerance."), n ? "success" : "warn");
    } catch (e) {
      toast(this.errorText(e instanceof Error ? e.message : String(e)), "error");
    } finally {
      this.finding = false;
      this.renderAll();
      this.drawMarks();
    }
  }

  private async findFrom(bodies: { key: string; tris: Float64Array; name?: string }[], gap: number, key: string) {
    const list = await this.client.find(bodies.map(b => b.tris), gap);
    if (list) this.found = { key, comps: bodies.map(b => ({ key: b.key, name: b.name ?? b.key })), list };
  }

  private stale(): boolean {
    const doc = this.host.doc(), st = this.study();
    return !!this.res && (!doc || !st || st.id !== this.res.study || this.keyOf(doc, st) !== this.res.key);
  }

  /** A thermal study's power cases (FR-TSTU-005): none in a transient study, which runs every load on its profile. */
  private powerCases(st: Study) { return st.kind === "thermal" && !st.settings.transient ? st.cases ?? [] : []; }

  /** With load cases: is the envelope shown, not one case? */
  private get enveloped() { const c = this.res?.cases; return !!c && c.length > 1 && this.caseSel < 0; }

  /** Points the results at the picked load case, or at the envelope of them all. */
  private applyCase() {
    const r = this.res, cs = r?.cases;
    if (!r || !cs?.length) return;
    if (this.caseSel >= cs.length) this.caseSel = -1;
    if (cs.length > 1 && this.caseSel < 0) r.passes = (r.env ??= [envelope(cs.map(c => c.passes.at(-1)!))]);
    else r.passes = cs[Math.max(0, this.caseSel)].passes;
  }

  /** A case's name as the study has it now (a rename does not make the results out of date). */
  private caseName(c: CaseResult) { return this.study()?.cases?.find(x => x.id === c.id)?.name ?? c.name; }

  private pickCase(i: number) {
    const r = this.res;
    if (!r?.cases || this.running) return;
    this.caseSel = i;
    this.applyCase();
    this.hot = null; this.hotSel = -1; this.thot = null; this.thotSel = -1; this.probeKey = "";
    if (this.plot.on) this.showPlot();
    this.syncProbes();
    this.syncPath();
    this.capsSoon();
    this.renderAll();
  }

  /** The worker's solution behind the shown results; 0 when it holds none (the envelope has none). */
  private job(): number {
    const r = this.res;
    if (!r || this.solved !== r || this.running || this.enveloped) return 0;
    const j = r.cases ? r.cases[Math.max(0, this.caseSel)]?.job ?? 0 : r.job ?? 0;
    return j && this.client.holds(j) ? j : 0;
  }

  /** Probing or drawing a path on the plot: the view's own hover marks keep out of the way. */
  probingNow() { return (this.probing || this.pathing) && !!this.saved && !this.edit; }
  /** The status bar's prompt while probing ("" when not). */
  /** What a click in the view does while a study item is open or an opening is asked for, "" else (the status bar). */
  askHint() {
    if (this.flow.askHint()) return this.flow.askHint();
    return this.edit || this.flow.editing ? t("click in the view as the panel says; Enter accepts, Esc cancels") : "";
  }
  probeHint() { return this.probing && this.saved && !this.edit ? t(this.res?.passes.at(-1)?.thermal ? "click the model to pin the temperature at a point" : "click the model to pin the plotted value at a point") : ""; }
    get active() { return this.flow.active || !!this.edit || this.pickingBed || ((this.probing || this.pathing) && !!this.saved); }

  /** The mode shown of modal results: the picked one, else the first that is not a rigid-body motion. */
  private modeIndex(r: PassResult | undefined): number {
    const m = r?.modes;
    if (!m?.length) return -1;
    if (this.modeSel >= 0 && this.modeSel < m.length) return this.modeSel;
    return Math.max(0, m.findIndex(x => !x.rigid));
  }

  /** For tests and the debug handle. */
  state() {
    const last = this.res?.passes.at(-1);
    return {
      studyName: this.study()?.name ?? null, items: [...(this.study()?.supports ?? []), ...(this.study()?.loads ?? [])].map(i => ({ type: i.type, name: i.name ?? "", faces: i.faces.map(f => f.name), at: i.faces.map(f => f.hint ?? null), flow: (i as { flow?: string }).flow ?? null, temp: (i as { temp?: number }).temp ?? null, value: (i as { value?: { v: number } }).value?.v ?? null })),
      print: this.printState(), fatigue: this.fatigueState(), filmStats: this.filmStats, together: (() => { const g = this.together.get(this.study()?.id ?? ""); return g ? { ...g, note: document.querySelector("#sim-tree [data-v=together]")?.textContent ?? "" } : null; })(), airHeat: this.res && !this.stale() ? this.airBalances(this.res).map(x => ({ id: x.id, ...x.b })) : [], waiting: this.waiting, waits: this.waits, threads: this.client.threads, isolated: typeof crossOriginIsolated !== "undefined" && crossOriginIsolated, refine: (this.study()?.refine ?? []).map(r => [r.faces.length, r.level]), study: this.study()?.id ?? null, editing: this.edit ? this.edit.draft.id : null, running: this.running, error: this.error, stale: this.stale(),
      passes: this.res?.passes.map(p => ({ p: p.p, raised: p.raised ?? null, cells: p.cells, dofs: p.dofs, energy: p.energy, change: p.change, ms: p.ms, memory: p.memory ?? null })) ?? [], errors: last?.errors ?? [], capped: last?.capped ?? null, auto: !!this.study()?.auto, autoRuns: this.autoRuns,
      nl: (() => { const r = this.res, S = r && !r.cases ? r.nl?.nlSteps : undefined; if (!S) return null; const full = r!.nl!; return { n: S.lambda.length, frame: this.frame, lambda: S.lambda, maxU: S.maxU, maxVm: S.maxVm, yieldAt: firstYield(S, full.plastic ? this.yieldAt(full, 0) : 0), playing: !!this.playTimer, csv: nlCsv(S, units.current, UNITS[units.current].f) }; })(),
      maxU: last?.maxU ?? null, large: last?.large ?? null, plastic: last?.plastic ?? null, maxVm: last?.maxVm ?? null, done: !!last?.done && !this.running, flowp: this.flowpInfo,
      reactions: last?.reactions ?? [], applied: last?.applied ?? null,
      plot: { ...this.plot, arrows: this.arrows, shown: !!this.saved, range: this.range, scale: this.usedScale, points: (this.res?.mesh.pos.length ?? 0) / 3 }, marks: this.marks.children.length,
      probing: this.probing, probes: this.probes.map(p => this.probeValue(p)), probeAt: this.study()?.probes ?? [], probeCsv: this.probeTable(), report: this.lastReport, cached: !!this.res?.cached, cacheHits: this.cacheHits, fromFile: !!this.res?.fromFile, oldResults: !!this.res?.old, fileHits: this.fileHits, filesRead: this.filesRead, savedStudies: [...(this.files.get(this.host.doc()?.id ?? "")?.keys() ?? [])],
      compare: this.compared(), mapCmp: (() => { const m = this.mapCompare(); return m ? { name: m.name, rows: m.c.rows, onlyMap: m.c.onlyMap, onlyStudy: m.c.onlyStudy, hot: m.c.hot, mean: m.c.mean, most: m.c.most, shift: this.maps.get(this.study()?.id ?? "")?.shift ?? null, missing: Array.from(m.c.delta).filter(v => !Number.isFinite(v)).length } : null; })(), iso: { ...this.iso, at: this.isoValue() }, renaming: this.renaming, balance: last && !last.modes ? loadBalance(last.reactions, last.applied) : null, stl: this.lastStl, pkg: this.lastPkg ? { ...this.lastPkg, data: undefined } : null, balanceCsv: this.balanceCsvText(), hotCsv: this.res && !this.stale() && !last?.modes ? hotCsv(this.hotList()) : null, kind: this.study()?.kind ?? null, barMode: this.mode, topo: this.topo.state(), flow: this.flow.state(), transient: (() => { const T = this.res?.tr?.transient; if (!T) return null; const k = Math.max(0, this.frame); return { times: T.times, max: T.max, min: T.min, put: T.put, out: T.out, steps: T.steps, rejected: T.rejected, steady: T.steady, capacity: T.capacity, frame: k, time: T.times[k], shown: last?.thermal?.max ?? null, playing: !!this.playTimer, probes: this.probeSeries().map(x => Array.from(x.v)), comps: this.compSeries().map(c => ({ name: c.name, v: Array.from(c.v) })), compsShown: [...this.compsShown(this.compSeries())].map(d => this.res?.comps?.[d]?.name ?? ""), speed: this.speed, reach: this.reach, csv: this.transientCsvText() }; })(), thermal: last?.thermal ? { contacts: (last.thermal.contacts ?? []).map(c => ({ a: this.res?.comps?.[c.a]?.name ?? "", b: this.res?.comps?.[c.b]?.name ?? "", area: c.area, type: c.type, heat: c.heat, ta: c.ta, tb: c.tb })), comps: (last.thermal.comps ?? []).map((c, i) => ({ name: this.res?.comps?.[i]?.name ?? "", ...c })), paths: this.heatPaths(), parts: this.partTempRows(), near: this.nearHotRows(), min: last.thermal.min, max: last.thermal.max, applied: last.thermal.applied, out: last.thermal.flows.map(f => f.out), flows: last.thermal.flows, solves: last.thermal.solves, hot: (() => { const th = this.thermalHot(); return th ? { temps: th.temps.map(h => ({ t: h.vm, at: h.at })), corners: th.corners.map(h => ({ q: h.vm, at: h.at, growth: h.growth })), sel: this.thotSel, csv: thermalHotCsv(th.temps, th.corners) } : null; })(), exchanges: (last.thermal.exchanges ?? []).map((x, i) => ({ id: this.res?.xids?.[i] ?? "", ...x })) } : null, modes: last?.modes?.map(m => ({ hz: m.hz, rigid: m.rigid, eff: m.eff, ...(m.factor != null ? { factor: m.factor } : {}) })) ?? [], reversed: last?.reversed ?? null, mode: this.modeIndex(last), mass: last?.mass ?? null,
      animating: !!this.anim, frames: this.anim?.frames ?? 0, gifs: this.gifs, gif: this.lastGif, near: this.nearModes(this.res?.passes.at(-1)), bodies: this.res?.parts ?? 1, bodyMats: this.res?.bodyMats?.map(b => b.name) ?? null, speed: this.speed, cumul: this.cumul, more: !!this.res?.passes.at(-1)?.more, range: this.study()?.settings.range ?? null,
      caps: { n: this.caps.length, ...this.capInfo },
      compRows: this.compRows().map(x => ({ name: this.res!.comps![x.d].name, vm: x.maxVm, u: x.maxU, sf: x.sf })), compSel: this.aloneDom(), drawn: this.overlay ? this.drawnTris() : 0, pose: { moved: this.pose.moved, off: this.pose.off.filter(Boolean).length }, plotBox: this.plotBox(),
      asm: this.host.asm(), comps: this.res?.comps?.map(c => c.name) ?? null, contacts: (last?.contacts ?? []).map(c => ({ a: this.res?.comps?.[c.a]?.name ?? "", b: this.res?.comps?.[c.b]?.name ?? "", area: c.area, type: c.type, force: c.force ?? null, moment: c.moment ?? null, at: c.at ?? null, ...(c.type === "contact" ? { closed: c.closed ?? 0, opening: c.opening ?? 0, pressure: c.pressure ?? 0, gap0: c.gap0 ?? 0, mu: c.mu ?? 0, stick: c.stick ?? 0, slip: c.slip ?? 0 } : {}) })), contactSteps: last?.contactSteps ?? null, contactSettled: last?.contactSettled ?? null, links: this.study()?.links ?? [],
      compList: this.host.asm() ? this.host.comps().map(c => { const o = this.study()?.comps?.[c.id]; return { id: c.id, name: c.name, off: !!o?.off, rigid: !!o?.rigid, board: o?.board ?? null, material: o?.material?.name ?? c.material, own: !!o?.material }; }) : null, excluded: this.res?.off ?? [],
      found: this.freshFound(this.study())?.list.map(c => ({ a: this.found!.comps[c.a]?.name ?? "", b: this.found!.comps[c.b]?.name ?? "", area: c.area, gap: c.gap, at: c.at })) ?? null, finding: this.finding, linkSel: this.linkSel,
      patches: this.marks.children.filter(o => o.userData.simPatch).map(o => ({ side: o.userData.simPatch as string, tris: ((o as THREE.Mesh).geometry.getAttribute("position")?.count ?? 0) / 3 })),
      conns: this.connRows(), connList: (this.study()?.connectors ?? []).map(c => ({ id: c.id, a: c.faces.length, b: c.faces2.length, kind: c.kind, k: c.k, kr: c.kr ?? null })), massList: (this.study()?.masses ?? []).map(m => ({ id: m.id, faces: m.faces.length, mass: m.mass })), connSide: this.connSide,
      welds: this.weldRows(), weldList: (this.study()?.welds ?? []).map(w => ({ id: w.id, edges: w.edges.length, throat: w.throat, ...(w.on === "points" ? { points: w.points?.length ?? 0, dia: w.dia ?? DEFAULT_SPOT } : {}) })),
      boltMarks: this.marks.children.filter(o => o.userData.simBolt).length,
      tags: [...(this.tagLayer?.children ?? [])].map(e => ({ id: (e as HTMLElement).dataset.tag ?? "", kind: (e as HTMLElement).dataset.kind ?? "", text: e.querySelector("span")?.textContent ?? "", shown: !(e as HTMLElement).hidden })), rays: this.marks.children.filter(o => o.userData.simRays).length, arrowsOn: this.marks.children.filter(o => o.userData.simArrow).length,
      bolts: this.boltRows().map(x => ({ id: x.id, name: x.name, cls: x.cls, tapped: x.tapped, preload: x.preload, axial: x.axial, shear: x.shear, moment: x.moment, eq: x.eq, sf: x.sf })),
      boltList: this.study() ? this.screws(this.study()!).map(c => { const st = this.study()!, f = this.freshBolts(st); return { id: c.id, name: c.name, off: !!st.bolts?.[c.id]?.off, found: !!f?.list.some(x => x.id === c.id), missed: f?.missed.find(x => x.id === c.id)?.why ?? null }; }) : [],
      relief: !!this.study()?.settings.relief, accel: last?.accel ? { a: last.accel.a, alpha: last.accel.alpha } : null,
      cases: (this.study()?.cases ?? []).map(c => ({ name: c.name, off: c.off })), caseSel: this.caseSel, enveloped: this.enveloped,
      caseResults: (this.res?.cases ?? []).map(c => ({ name: this.caseName(c), maxVm: c.passes.at(-1)?.maxVm ?? null, maxU: c.passes.at(-1)?.maxU ?? null, passes: c.passes.length })),
      path: (() => { const pv = this.pathValues(); let lo = Infinity, hi = -Infinity, inside = 0; if (pv) for (let i = 0; i < pv.v.length; i++) if (pv.ok[i]) { inside++; lo = Math.min(lo, pv.v[i]); hi = Math.max(hi, pv.v[i]); }
        return { at: this.study()?.path ?? null, picking: this.pathing, first: !!this.pathFirst, points: pv?.v.length ?? 0, inside, min: inside ? lo : null, max: inside ? hi : null, source: this.pathData?.source ?? null, csv: this.pathData ? pathCsv(this.pathData.rows, !!this.res?.passes.at(-1)?.thermal) : null, drawn: this.pathMark?.userData.simPath ?? 0 }; })(),
      hot: this.hotList().map(h => ({ vm: h.vm, at: h.at, singular: h.singular, growth: h.growth })), labels: this.pins.length - this.probes.length,
    };
  }

  /** The document changed (edit, undo, another part, closed). */
  changed() {
    const doc = this.host.doc();
    if ((doc?.id ?? null) !== this.docId) {
      this.docId = doc?.id ?? null;
      this.client.cancel();
      this.clearPlot();
      this.edit = null; this.res = null; this.error = null; this.problems.clear(); this.activeId = null; this.running = false; this.probes = []; this.probeKey = ""; this.probing = false; this.asked = "";
      this.openedWith = doc ? { doc: doc.id, studies: new Set((doc.studies ?? []).map(x => x.id)) } : null;
    }
    $("#t-sim").hidden = !doc;
    if (this.edit && !this.study()) this.edit = null;
    if (this.stale() && this.saved) this.clearPlot();
    if (this.saved) { this.syncProbes(); this.drawProbes(); }
    this.syncPath();
    this.renderAll();
    this.drawMarks();
    this.flow.changed();
    void this.restore();
    this.autoSoon();
  }

  /** Solve on change (FR-STU-022): a little after the last change, a study that asks for it is solved again. */
  private autoSoon() {
    clearTimeout(this.autoTimer);
    if (!this.study()?.auto) return;
    this.autoTimer = window.setTimeout(() => this.autoSolve(), AUTO_DELAY);
  }

  private autoSolve() {
    const doc = this.host.doc(), st = this.study();
    if (!doc || !st?.auto) return;
    // a solve under way, an open panel or an open command: look again later
    if (this.running || this.edit || this.waiting || !this.host.idle() || this.host.building?.()) { this.autoSoon(); return; }
    if (this.res && !this.stale()) return;
    // nothing to solve yet: no support (unless the body is free on purpose), or no load
    const off = new Set(st.suppressed ?? []), on = <T extends { id: string }>(l: T[]) => l.filter(x => !off.has(x.id));
    if (st.kind === "thermal") {
      // a warm-up is solved on request only; a steady study needs a way out for the heat, a heat source (or two
      // temperatures) and, in a part, a conductivity
      if (st.settings.transient) return;
      const sup = on(st.supports).filter(s => s.type !== "insul");
      if (!sup.length || !on(st.loads).some(l => l.type !== "temperature") && !heldAndCooled(sup)) return;
      if (!this.host.asm() && !this.matOf(doc)?.k) return;
    }
    else {
    if (st.kind !== "modal" && !st.settings.relief && !on(st.supports).length) return;
    if (st.kind !== "modal" && !on(st.loads).length && !on(st.supports).some(s => s.type === "disp")) return;
    const am = this.matOf(doc);
    if (!this.host.asm() && !(am?.E && am.nu != null)) return;
    }
    if (!this.host.model()) return;
    const tag = `${doc.id}|${st.id}|${this.keyOf(doc, st)}`;
    if (tag === this.autoFor) return;
    this.autoFor = tag;
    if (this.openedWith?.doc === doc.id && this.openedWith.studies.delete(st.id)) return;
    this.autoRuns++;
    void this.solve();
  }

  /** Results of the last finished solve of this very study state, from the disk cache (FR-SOL-030) or the model's results file. */
  private async restore() {
    const doc = this.host.doc(), st = this.study();
    if (doc && st && (st.kind === "flow" || st.kind === "topology")) { await this.restoreOther(doc, st); return; }
    // another study picked: its own last results, not the one shown before
    if (doc && st && this.res && this.res.study !== st.id && !this.running) { this.clearPlot(); this.res = null; this.solved = null; this.asked = ""; }
    if (!doc || !st || this.res || this.running || this.edit) return;
    const key = this.keyOf(doc, st), tag = `${doc.id}|${st.id}|${key}`;
    if (tag === this.asked) return;
    this.asked = tag;
    const hash = keyHash(key), saved = this.entry(doc.id, st);
    let kept: Kept | null = saved?.key === hash ? saved.data as Kept : null, fromFile = !!kept;
    if (!kept) kept = (await cacheGet<Kept>(await cacheKey("sim", key))) ?? null;
    // results kept with the model for an earlier state of it: shown, marked out of date
    let old = false;
    if (!kept?.passes?.length && saved && (saved.data as Kept)?.passes?.length) { kept = saved.data as Kept; fromFile = true; old = true; }
    const now = this.host.doc(), s2 = this.study();
    if (!kept?.passes?.length || !kept.mesh || this.res || this.running || now !== doc && now?.id !== doc.id || !s2 || s2.id !== st.id || !now || this.keyOf(now, s2) !== key) return;
    if (!old) this.remember(doc.id, st, hash, kept);
    this.res = { ...this.keptResults(st, old ? `old:${saved!.key}` : key, kept), ...(!kept.at && saved && fromFile ? { at: saved.at } : {}), ...(fromFile ? { fromFile: true } : {}), ...(old ? { old: true } : {}) };
    this.caseSel = -1; this.compSel = -1;
    this.applyCase();
    this.frame = -1; this.stopPlay();
    if (this.res.passes.at(-1)?.transient) this.useFrame(this.res, this.res.passes.at(-1)!.transient!.times.length - 1);
    else if (this.res.passes.at(-1)?.nlSteps) this.useStep(this.res, this.res.passes.at(-1)!.nlSteps!.lambda.length - 1);
    this.cacheHits++;
    if (fromFile) this.fileHits++;
    if (!old) this.noteResult();
    // results kept with the model file show on the model as soon as the Simulation tab is on (now or later)
    const auto = fromFile && !old && !!saved && this.opened.has(saved);
    this.plot.on = auto && cmTab() === "simulation";
    this.showKept = auto && !this.plot.on;
    if (this.plot.on && saved) this.opened.delete(saved);
    if (this.plot.on) this.showPlot();
    this.syncProbes();
    this.syncPath();
    this.renderAll();
  }

  /** A flow or topology study with no results in this session: those of its last solve, from the disk cache. */
  private async restoreOther(doc: SimDoc, st: Study) {
    if (this.entry(doc.id, st) || this.running) return;
    const flow = st.kind === "flow", key = this.keyFor(doc, st), tag = `${doc.id}|${st.id}|${key}`;
    if (tag === this.asked) return;
    this.asked = tag;
    const got = await cacheGet<{ at: string; data: object }>(await cacheKey(flow ? "flow" : "topo", key));
    if (!got || this.host.doc()?.id !== doc.id || this.running || this.entry(doc.id, st)) return;
    if ((flow ? this.flow : this.topo).take(doc.id, st.id, keyHash(key), got.at, got.data)) { void this.pressSoon(got.data); this.renderAll(); }
  }

  /** The state a study's results belong to, whatever its kind. */
  private keyFor(doc: SimDoc, st: Study) { return st.kind === "flow" && st.flow ? this.flow.keyFor(st.flow) : this.keyOf(doc, st); }

  /** What this session holds of a study's results, to be saved with the model. Results of another kind of study under the same id do not count. */
  private entry(docId: string, st: { id: string; name: string; kind?: StudyKind }): SavedStudy | null {
    const kind = st.kind ?? "static";
    if (kind === "flow" || kind === "topology") { const g = (kind === "flow" ? this.flow : this.topo).savedOf(docId, st.id); return g ? { id: st.id, name: st.name, kind, ...g } : null; }
    const e = this.files.get(docId)?.get(st.id);
    return e && e.kind === kind ? e : null;
  }

  /** Results as kept (disk cache, results file) made into shown results. */
  private keptResults(st: Study, key: string, kept: Kept): Results {
    return { study: st.id, key, passes: kept.passes, ids: kept.ids, ...(kept.xids ? { xids: kept.xids } : {}), ...(kept.heatsinks ? { heatsinks: kept.heatsinks } : {}), ms: kept.ms, mesh: kept.mesh, cached: true, ...(kept.parts ? { parts: kept.parts } : {}), ...(kept.comps ? { comps: kept.comps } : {}), ...(kept.off ? { off: kept.off } : {}), ...(kept.bolts ? { bolts: kept.bolts } : {}), ...(kept.welds ? { welds: kept.welds } : {}), ...(kept.conns ? { conns: kept.conns } : {}), ...(kept.bodyMats ? { bodyMats: kept.bodyMats } : {}),
      ...(kept.cases?.length ? { cases: kept.cases.map(c => ({ ...c, job: 0 })) } : {}), ...(kept.at ? { at: kept.at } : {}) };
  }

  /**
   * A steady thermal study's surface temperatures as a thermal package (the board design app's format, FR-TREP-010),
   * for the results file: the same files Thermal package saves, without the picture. Only for the model on screen.
   */
  private async packageOf(doc: SimDoc, st: Study, kept: Kept): Promise<{ name: string; data: Uint8Array | string }[] | null> {
    const last = kept.passes.at(-1);
    if (st.kind !== "thermal" || !last?.thermal || last.transient || (kept.cases?.length ?? 0) > 1) return null;
    let got: ReturnType<SimController["studyMesh"]> = null;
    try { got = this.studyMesh({ res: this.keptResults(st, "", kept), st }); } catch { got = null; }
    if (!got) return null;
    const boxes = partBoxes(got.mesh);
    for (const x of got.parts) x.box = boxes.get(x.id);
    const enc = st.settings.enclosure;
    return packageFiles({
      name: `${doc.name} ${st.name}`, design: doc.name, app: `MöbiusCAD ${__APP_VERSION__}`, created: (kept.at ?? new Date().toISOString()).replace(/\.\d+Z$/, "Z"), mesh: got.mesh, parts: got.parts,
      settings: { ambient: st.settings.ambient ?? DEFAULT_AMBIENT, enclosure: typeof enc === "string" ? enc : undefined }, study: { name: st.name, kind: "steady" },
    });
  }

  /** A finished solve: kept in the disk cache and with the document, so saving the model keeps it. */
  private keep(doc: SimDoc, st: Study, key: string, kept: Kept) {
    kept.at = new Date().toISOString();
    void cacheKey("sim", key).then(k => cachePut(k, kept));
    this.remember(doc.id, st, keyHash(key), kept);
    this.solvedNow(kept);
  }
  /** The same for a flow or topology study, which holds its own results. */
  private keepOther(kind: "flow" | "topo", st: Study, key: string, at: string, data: object) {
    void cacheKey(kind, key).then(k => cachePut(k, { at, data }));
    void st;
    this.solvedNow(data);
  }
  /** New results: the model has something to save, and they are compressed while nobody waits for them. */
  private solvedNow(data: object) {
    if (getPref("simSaveResults")) this.host.markUnsaved?.();
    void this.pressSoon(data);
  }
  private async pressSoon(data: object) {
    await new Promise(r => setTimeout(r, 300));
    try { await pressStudy(data); } catch { return; }
    const p = document.querySelector<HTMLElement>("#sim-tree [data-v=storesize]"), st = this.study(), doc = this.host.doc();
    if (p && st && doc) p.textContent = this.storeText(doc, st);
  }

  private remember(docId: string, st: Study, key: string, kept: Kept) {
    let m = this.files.get(docId);
    if (!m) this.files.set(docId, m = new Map());
    m.set(st.id, { id: st.id, name: st.name, kind: st.kind ?? "static", key, at: kept.at ?? new Date().toISOString(), data: kept });
  }

  /**
   * The results file of a document: every study's last results this session knows (solved, restored or read with the
   * file). For the document on screen, studies not looked at yet are filled from the disk cache first.
   */
  private async packFor(doc: SimDoc, withParts = false): Promise<Uint8Array | null> {
    const studies = doc.studies ?? [];
    // an assembly saved as one file: its embedded parts have no file of their own to keep their results in
    const parts: { doc: string; bytes: Uint8Array }[] = [];
    if (withParts) for (const e of Object.values((doc as ResultsDoc).parts ?? {})) {
      const d = e.asm ?? e.doc;
      if (!d || (e as { link?: unknown }).link || parts.some(p => p.doc === d.id)) continue;
      const bytes = await this.packFor(d as SimDoc, true);
      if (bytes) parts.push({ doc: d.id, bytes });
    }
    if (!studies.length && !parts.length) return null;
    if (this.host.doc()?.id === doc.id && this.host.doc() === doc) {
      for (const st of studies) {
        const key = this.keyFor(doc, st), hash = keyHash(key);
        if (this.entry(doc.id, st)?.key === hash) continue;
        if (st.kind === "flow" || st.kind === "topology") {
          const got = await cacheGet<{ at: string; data: object }>(await cacheKey(st.kind === "flow" ? "flow" : "topo", key));
          if (got) (st.kind === "flow" ? this.flow : this.topo).take(doc.id, st.id, hash, got.at, got.data);
          continue;
        }
        const kept = await cacheGet<Kept>(await cacheKey("sim", key));
        if (kept?.passes?.length && kept.mesh) this.remember(doc.id, st, hash, kept);
      }
    }
    const list: SavedStudy[] = [], pkgs = new Map<string, { name: string; data: Uint8Array | string }[]>();
    const live = this.host.doc() === doc;
    for (const st of studies) {
      const e = this.entry(doc.id, st);
      if (!e) continue;
      list.push({ ...e, name: st.name });
      // a thermal study that fits the model on screen also goes in as a thermal package
      if (live && st.kind === "thermal" && e.key === keyHash(this.keyOf(doc, st))) { const p = await this.packageOf(doc, st, e.data as Kept).catch(() => null); if (p) pkgs.set(st.id, p); }
    }
    if (!list.length && !parts.length) return null;
    const active = live ? this.study()?.id : undefined;
    return packResults({ doc: doc.id, model: doc.name, saved: new Date().toISOString(), studies: list, ...(parts.length ? { parts } : {}), ...(active ? { active } : {}) }, `MöbiusCAD ${__APP_VERSION__}`, pkgs);
  }

  /** A results file read with a document (FR-SOL-030): its studies come back when that document is shown. */
  private async takeFile(docId: string, bytes: Uint8Array): Promise<number> {
    const r = await unpackResults(bytes);
    if (r.doc && r.doc !== docId) return 0;
    let m = this.files.get(docId);
    if (!m) this.files.set(docId, m = new Map());
    for (const s of r.studies) {
      if (s.kind === "flow") this.flow.take(docId, s.id, s.key, s.at, s.data);
      else if (s.kind === "topology") this.topo.take(docId, s.id, s.key, s.at, s.data);
      else if ((s.data as Kept)?.passes?.length) { m.set(s.id, s); this.opened.add(s); }
      void this.pressSoon(s.data as object);
    }
    for (const p of r.parts ?? []) await this.takeFile(p.doc, p.bytes);
    if (r.lost?.length) toast(t("These analysis results are damaged and were left out: {names}. Solve those studies again.", { names: r.lost.join(", ") }), "warn");
    // the study that was open when it was saved opens first (FR-STU-003)
    if (r.active) {
      try { localStorage.setItem(`mc:simStudy:${docId}`, r.active); } catch { /* no storage */ }
      if (this.host.doc()?.id === docId && !this.edit && !this.running && this.host.doc()?.studies?.some(x => x.id === r.active)) { this.activeId = r.active; this.res = null; this.clearPlot(); }
    }
    this.filesRead++;
    if (this.host.doc()?.id === docId) { this.asked = ""; void this.restore(); const st = this.study(); if (st?.kind === "flow" || st?.kind === "topology") { this.flow.changed(); this.topo.sync(); this.renderAll(); this.renderLegend(); } }
    return r.studies.length;
  }

  /** The model was built and shown again: the mesh is new. */
  rebuilt() {
    this.autoSoon();
    if (this.saved && this.saved.meshes[0]?.mesh === this.host.model()?.meshes[0]) this.clearPlot();
    this.saved = null;
    this.disposePlot();
    this.showPlot();
    this.renderAll();
    this.drawMarks();
  }

  // ---------- commands ----------

  /** Help's Try it: a new study of the kind the page is about, the analysis switched first. */
  helpRun(c: string) {
    this.command(c === "newthermal" ? "mode-thermal" : c === "newflow" || c === "newtunnel" ? "mode-flow" : "mode-structural");
    this.command(c);
  }

  /** Check my study (FR-AI-060/061): what the Assistant reads of the active study; null = no study, or a flow study. */
  aiFacts(): StudyFacts | null {
    const doc = this.host.doc(), st = this.study();
    if (!doc || !st || st.kind === "flow") return null;
    const asm = this.host.asm(), names: Record<string, string> = {};
    for (const x of [...st.supports, ...st.loads]) names[x.id] = this.nameOf(x.id);
    const r = this.res && this.res.study === st.id ? this.res : null, last = r?.passes.at(-1);
    let results: StudyResults | null = null;
    if (r && last) {
      results = { stale: this.stale() };
      if (st.kind === "static") {
        const env = this.enveloped, hs = env ? [] : this.hotList(), singular = hs.some(h => h.singular), real = singular ? hs.find(h => !h.singular) : undefined;
        const peak = real?.vm ?? last.maxVm, errs = last.errors ?? [];
        Object.assign(results, { maxVm: last.maxVm, singular, realVm: peak, sf: this.lowSf(last, peak), maxU: last.maxU, error: errs.at(-1) ?? null });
      } else if (st.kind === "modal") {
        const m = last.modes ?? [];
        Object.assign(results, { f1: m.find(x => !x.rigid)?.hz ?? null, rigid: m.filter(x => x.rigid).length });
      } else if (st.kind === "buckling") results.factor = last.modes?.[0]?.factor ?? null;
      else if (st.kind === "thermal" && last.thermal) Object.assign(results, { tmax: last.thermal.max, tmin: last.thermal.min });
    }
    return { study: st, asm, mat: asm ? null : (this.matOf(doc) as MatRef | null), size: this.host.viewer.modelSize, names, solving: this.running, results };
  }
  /** Lighten my part (docs/FRS-ai.md AI13): the open static study's stress on its plot points, the part's yield
   *  strength and the faces that hold supports, loads, connectors or masses; `why` (English key) when there is none. */
  aiStress(): { why: string; key?: string; pos?: Float32Array | number[]; vm?: ArrayLike<number>; sy?: number; density?: number; sf?: number | null; busy?: string[] } {
    const doc = this.host.doc(), st = this.study();
    if (!doc) return { why: "Open a part first" };
    if (this.host.asm()) return { why: "Lightening works on a part, not an assembly" };
    if (!st || st.kind !== "static") return { why: "Make a static study of the part and solve it" };
    if (this.running) return { why: "Wait for the study to finish solving" };
    const r = this.res && this.res.study === st.id ? this.res : null, last = r?.passes.at(-1);
    if (!r || !last) return { why: "Solve the static study first" };
    if (this.stale()) return { why: "The study's results are out of date: solve it again" };
    if (r.bodyMats && r.bodyMats.length > 1) return { why: "Lightening works on a part of one material" };
    const mat = this.matOf(doc) as MatRef | null, off = new Set(st.suppressed ?? []), busy = new Set<string>();
    for (const x of [...st.supports, ...st.loads]) if (!off.has(x.id)) for (const f of x.faces ?? []) busy.add(f.name);
    for (const c of st.connectors ?? []) if (!off.has(c.id)) for (const f of [...(c.faces ?? []), ...(c.faces2 ?? [])]) busy.add(f.name);
    for (const m of st.masses ?? []) if (!off.has(m.id)) for (const f of m.faces ?? []) busy.add(f.name);
    const hs = this.enveloped ? [] : this.hotList(), singular = hs.some(h => h.singular), real = singular ? hs.find(h => !h.singular) : undefined;
    return { why: "", key: r.key, pos: r.mesh.pos, vm: last.vm, sy: mat?.sy ?? 0, density: mat?.density ?? 0, sf: this.lowSf(last, real?.vm ?? last.maxVm), busy: [...busy] };
  }
  /** A fix button of Check my study: a bar command, Add surroundings, Solve, or an item's panel ("edit:<id>"). */
  aiRun(fix: string) {
    const st = this.study();
    if (!st) return;
    this.setMode(analysisOf(st.kind));
    this.host.showTab();
    if (fix.startsWith("edit:")) this.editItem(fix.slice(5));
    else if (fix === "surround") this.host.change(t("Add surroundings"), d => { const s = d.studies?.find(x => x.id === st.id); if (s && !hasSurroundings(s)) addSurroundings(s, 0.9, t); });
    else this.command(fix);
  }

  private command(c: string) {
    const before = this.edit;
    const pre = this.menuFace != null ? [this.menuFace] : this.host.idle() ? this.host.picked?.() ?? [] : [];
    this.menuFace = null;
    this.command0(c);
    // a new support or load takes the faces picked before it (pre-selection, as in other CAD apps)
    if (this.edit && this.edit !== before && this.edit.isNew) {
      this.host.clearPick?.();
      if (pre.length && this.takeFaces(this.edit, pre)) { this.renderAll(); this.drawMarks(); }
    }
  }

  /** Puts picked faces into a new item that takes faces; false when it takes none of them. */
  private takeFaces(ed: Edit, ids: number[]): boolean {
    const d = ed.draft, model = this.host.model(), names = this.host.faceNames();
    if (!model || ed.kind === "weld" || d.type === "gravity" || this.unpicked(d) || (d as StudyLoad).on) return false;
    let n = 0;
    for (const id of ids) {
      const name = names[id], face = model.faces[id];
      if (!name || !face || d.faces.some(f => f.name === name) || roundWhy(d.type, face)) continue;
      d.faces.push({ name, hint: this.facePoint(model, face) });
      n++;
    }
    return n > 0;
  }

  private holeMemo = new WeakMap<object, { hole: number; face: number }[]>();

  /** Round holes of the part no support, load or Keep solid item of the study is on: how many, and their faces. */
  private looseHoles(st: Study): { n: number; faces: FaceRef[] } {
    const model = this.host.model(), names = this.host.faceNames(), none = { n: 0, faces: [] as FaceRef[] };
    if (!model) return none;
    let list = this.holeMemo.get(model.geometry);
    if (!list) {
      list = [];
      const g = model.geometry, pos = g.getAttribute("position"), idx = g.getIndex();
      const round = model.faces.map((f, i) => ({ f, i })).filter(x => x.f.type === "cylinder");
      const count = round.reduce((n, x) => n + x.f.triCount, 0);
      if (pos && count) {
        const tris = new Float64Array(count * 9);
        let o = 0;
        for (const { f } of round) for (let k = f.triStart * 3; k < (f.triStart + f.triCount) * 3; k++) {
          const v = idx ? idx.getX(k) : k;
          tris[o++] = pos.getX(v); tris[o++] = pos.getY(v); tris[o++] = pos.getZ(v);
        }
        const holes = roundHoles(tris);
        for (const { f, i } of round) {
          const c = f.centroid;
          const h = holes.findIndex(hl => (f.radius === undefined || Math.abs(f.radius - hl.r) <= 0.02 * hl.r) && nearHole(hl, c[0], c[1], c[2], 0.01 * hl.r, 0));
          if (h >= 0) list.push({ hole: h, face: i });
        }
      }
      this.holeMemo.set(model.geometry, list);
    }
    const used = new Set<string>();
    for (const it of [...st.supports, ...st.loads, ...(st.refine ?? [])]) if (!st.suppressed?.includes(it.id)) for (const f of it.faces ?? []) used.add(f.name);
    const taken = new Set(list.filter(x => used.has(names[x.face])).map(x => x.hole));
    const holes = new Set<number>(), faces: FaceRef[] = [];
    for (const x of list) {
      const name = names[x.face];
      if (!name || taken.has(x.hole) || faces.some(f => f.name === name)) continue;
      holes.add(x.hole);
      faces.push({ name, hint: this.facePoint(model, model.faces[x.face]) });
    }
    return { n: holes.size, faces };
  }

  /** A point on a face (the middle of its first triangle), part coordinates: what a click on it would give. */
  private facePoint(model: SimModel, face: { triStart: number; centroid: number[] }): [number, number, number] {
    const g = model.geometry, pos = g.getAttribute("position"), idx = g.getIndex(), k = face.triStart * 3;
    if (!pos || k + 2 >= (idx ? idx.count : pos.count)) return [face.centroid[0], face.centroid[1], face.centroid[2]];
    const v = (j: number) => (idx ? idx.getX(k + j) : k + j);
    const r = (x: number) => Math.round(x * 1e4) / 1e4;
    return [0, 1, 2].map(c => r((pos.getComponent(v(0), c) + pos.getComponent(v(1), c) + pos.getComponent(v(2), c)) / 3)) as [number, number, number];
  }

  /** Study commands for a face under a right-click while the Simulation tab is on (parts). */
  menu(faceId: number): [string, () => void][] {
    if (cmTab() !== "simulation" || !this.host.doc() || this.running || this.edit || this.host.asm() || this.mode === "flow") return [];
    const thermal = this.mode === "thermal" || this.study()?.kind === "thermal";
    const modal = !thermal && this.study()?.kind === "modal";
    const go = (c: string) => () => { this.menuFace = faceId; this.command(c); };
    const ids: string[] = thermal ? ["heat", "conv", "temp", "insul"] : modal ? ["fixed", "sliding"] : ["fixed", "force", "pressure", "sliding"];
    return ids.map(c => [t((SUPPORT_LABEL as Record<string, string>)[c] ?? (LOAD_LABEL as Record<string, string>)[c] ?? c), go(c)]);
  }

  private command0(c: string) {
    const doc = this.host.doc();
    if (!doc) return;
    if (!this.host.idle()) { toast(t("Finish the open command first.")); return; }
    // Another command while an item's panel is open: the item is kept as it stands (as ✓ would), never
    // dropped without a word; one that is not ready says why and its panel stays.
    if (this.edit && c !== "stop") {
      const e = this.edit, picked = pickCount(e.draft) > 0 || (e.draft as { faces2?: string[] }).faces2?.length;
      if (e.isNew && !picked && !this.unpicked(e.draft) && e.draft.type !== "gravity" && e.draft.type !== "centrifugal") this.cancel();
      else { this.ok(); if (this.edit) return; }
    }
    this.host.showTab();
    if (c === "mode-structural" || c === "mode-thermal" || c === "mode-flow") { this.setMode(c === "mode-thermal" ? "thermal" : c === "mode-flow" ? "flow" : "structural"); return; }
    if (c === "newflow") { this.newStudy("flow"); return; }
    if (c === "newtunnel") { this.newStudy("flow", true); return; }
    if (c === "fromthermal") { this.flowFromThermal(); return; }
    if (this.mode === "flow" && !this.away() && this.flow.command(c)) return;
    if (this.mode === "flow") return;
    if (c === "new") { this.newStudy(); return; }
    if (c === "newmodal") { this.newStudy("modal"); return; }
    if (c === "newbuckling") { this.newStudy("buckling"); return; }
    if (c === "newtopology") { if (this.host.asm()) { toast(t("Topology studies are for parts only, for now.")); return; } this.newStudy("topology"); return; }
    if (c === "newthermal") { this.newStudy("thermal"); return; }
    if (c === "transient") {
      // with no thermal study yet, Over time makes one (or opens the last) and turns it on, as other first commands do
      let cur = this.study();
      if (cur?.kind !== "thermal") { this.useStudy(true); cur = this.study(); if (cur?.kind !== "thermal") return; if (cur.settings.transient) { this.host.showTab(); return; } }
      const on = !cur.settings.transient;
      this.host.change(t(on ? "Transient study" : "Steady study"), d => { const x = d.studies?.find(y => y.id === cur.id); if (!x) return; if (on) x.settings.transient = { end: 3600, out: 60 }; else delete x.settings.transient; });
      this.host.showTab();
      return;
    }
    if (c === "ambient") {
      if (this.study()?.kind !== "thermal") this.useStudy(true);
      const el = document.querySelector<HTMLInputElement>('#sim-tree input[data-k="ambient"]');
      this.reveal(el ?? document.querySelector('#sim-tree [data-a="surround"]'));
      if (el) { el.scrollIntoView({ block: "nearest" }); el.focus(); el.select(); return; }
      // the ambient comes with the surroundings: point at Add surroundings
      const add = document.querySelector<HTMLButtonElement>('#sim-tree [data-a="surround"]');
      add?.scrollIntoView({ block: "nearest" }); add?.focus();
      toast(t("The ambient temperature appears once the study has surroundings or cooling to the air."), "info");
      return;
    }
    if (c === "mat") { void this.pickMat(); return; }
    if (c === "solve") { void this.solve(); return; }
    if (c === "stop") { this.topo.cancel(); this.client.cancel(); return; }
    if (c === "report") { void this.report(); return; }
    if (c === "probe") { this.probeCommand(); return; }
    if (c === "results" && this.study()?.kind === "topology") { this.topo.treeClick("toposhow"); return; }
    if (c === "results") { this.plot.on = !this.plot.on; this.showPlot(); this.renderAll(); this.drawMarks(); return; }
    // a command of the other analysis than the open study's: the study of that kind used last, or a new one
    if (c !== "mat") this.useStudy(c === "fan" || isThermalType(c));
    const st = this.study();
    if (!st) return;
    if (c === "fan") {
      this.connSide = 1;
      this.edit = { kind: "support", isNew: true, draft: { id: nextId(st, "s"), name: t("Forced air"), type: "conv", faces: [], h: FILM_PRESETS[1][1], forced: { ...DEFAULT_FORCED, dir: [...DEFAULT_FORCED.dir] } } };
      this.renderAll(); this.drawMarks();
      return;
    }
    if ((THERMAL_SUPPORTS as string[]).includes(c)) {
      const type = c as SupportType, amb = st.settings.ambient ?? DEFAULT_AMBIENT;
      this.connSide = 1;
      this.edit = { kind: "support", isNew: true, draft: { id: nextId(st, "s"), name: itemName(st, type, t), type, faces: [], ...(type === "temp" ? { temp: amb } : type === "conv" ? { h: FILM_PRESETS[0][1] } : type === "radx" ? { faces2: [], emis: 0.9, emis2: 0.9 } : type === "chassis" ? { rth: DEFAULT_CHASSIS_RTH } : type === "insul" ? {} : { emis: 0.9 }) } };
      this.renderAll(); this.drawMarks();
      return;
    }
    if ((THERMAL_LOADS as string[]).includes(c)) {
      const type = c as LoadType;
      this.edit = { kind: "load", isNew: true, draft: { id: nextId(st, "l"), name: itemName(st, type, t), type, faces: [], value: { v: type === "heat" ? 1 : type === "vheat" ? 1e6 : 1000 } } };
      this.renderAll(); this.drawMarks();
      return;
    }
    if (c === "weld" || c === "spot") {
      if (!this.host.asm()) { toast(t("Welds join the components of an assembly.")); return; }
      this.edit = { kind: "weld", isNew: true, draft: c === "spot"
        ? { id: nextId(st, "w"), name: itemName(st, "spot", t), type: "weld", faces: [], on: "points", edges: [], points: [], dia: DEFAULT_SPOT, throat: DEFAULT_THROAT }
        : { id: nextId(st, "w"), name: itemName(st, "weld", t), type: "weld", faces: [], on: "edges", edges: [], throat: DEFAULT_THROAT } };
      this.renderAll();
      this.drawMarks();
      return;
    }
    if (c === "connector" || c === "mass") {
      this.connSide = 1;
      this.edit = c === "connector" ? { kind: "connector", isNew: true, draft: { id: nextId(st, "k"), name: itemName(st, "connector", t), type: "connector", faces: [], faces2: [], kind: "rigid", k: [DEFAULT_SPRING, DEFAULT_SPRING, DEFAULT_SPRING] } }
        : { kind: "mass", isNew: true, draft: { id: nextId(st, "m"), name: itemName(st, "mass", t), type: "mass", faces: [], mass: 1 } };
      this.renderAll();
      this.drawMarks();
      return;
    }
    if (c === "keep") {
      if (st.kind !== "topology") { toast(t("Keep solid is for topology studies.")); return; }
      this.edit = { kind: "refine", isNew: true, draft: { id: nextId(st, "r"), name: itemName(st, "keep", t), type: "keep", faces: [], level: 1 } };
      this.renderAll();
      this.drawMarks();
      return;
    }
    if (st.kind === "topology" && c !== "mat" && !TOPO_SUPPORTS.has(c) && !TOPO_LOADS.has(c)) {
      toast(t("A topology study takes fixed, sliding and direction supports, forces and pressures."));
      return;
    }
    if (c === "refine") {
      if (st.kind === "modal" || st.kind === "buckling") { toast(t("Local accuracy is for static studies.")); return; }
      this.edit = { kind: "refine", isNew: true, draft: { id: nextId(st, "r"), name: itemName(st, "refine", t), type: "refine", faces: [], level: 1 } };
      this.renderAll();
      this.drawMarks();
      return;
    }
    if ((SUPPORTS as string[]).includes(c)) {
      const type = c as SupportType;
      this.edit = { kind: "support", isNew: true, draft: { id: nextId(st, "s"), name: itemName(st, type, t), type, faces: [], ...(type === "dirs" ? { dirs: [true, true, true] as [boolean, boolean, boolean] } : {}),
        ...(type === "disp" ? { dirs: [true, true, true] as [boolean, boolean, boolean], disp: [0, 0, 0] as [number, number, number] } : {}), ...(type === "elastic" ? { kn: 100, kt: 100 } : {}) } };
    } else if ((LOADS as string[]).includes(c)) {
      if (st.kind === "modal") { toast(t("A modal study has no loads: it finds how the part vibrates on its own.")); return; }
      if (st.kind === "buckling" && c === "temperature") { toast(t("A buckling study takes no temperature load: put the loads that squeeze the part on it.")); return; }
      if (c === "temperature" && st.loads.some(l => l.type === "temperature")) { toast(t("A study takes one temperature load.")); return; }
      if (c === "flowp") {
        if (this.host.asm()) { toast(t("Pressure from a flow is for parts only, for now.")); return; }
        if (!this.flow.pressureStudies().length) { toast(t("Make and solve a flow study of this part first: the pressure comes from its result.")); return; }
        if (st.loads.some(l => l.type === "flowp")) { toast(t("A study takes one pressure from flow.")); return; }
      }
      const type = c as LoadType;
      const d: StudyLoad = { id: nextId(st, "l"), name: itemName(st, type, t), type, faces: [] };
      if (type === "force") { d.normal = true; d.value = { v: 100 }; d.comp = [{ v: 0 }, { v: 0 }, { v: -100 }]; }
      else if (type === "pressure") d.value = { v: 1 };
      else if (type === "moment") d.comp = [{ v: 0 }, { v: 0 }, { v: 1000 }];
      else if (type === "centrifugal") { d.value = { v: 3000 }; d.axis = "z"; }
      else if (type === "torque") d.value = { v: 10000 };
      else if (type === "bearing") d.comp = [{ v: 0 }, { v: 0 }, { v: -1000 }];
      else if (type === "hydro") { d.value = { v: 1000 }; d.axis = "z"; d.level = 0; }
      else if (type === "temperature") { d.value = { v: 100 }; d.ref = DEFAULT_REF; const th = this.thermalStudies().at(-1); if (th) d.from = th.id; }
      else if (type === "flowp") { const fl = this.flow.pressureStudies(), solved = fl.filter(x => this.flow.pressureKey(x.id)); d.from = (solved.at(-1) ?? fl.at(-1))!.id; }
      else if (type === "remote") { d.comp = [{ v: 0 }, { v: 0 }, { v: -100 }]; d.mom = [{ v: 0 }, { v: 0 }, { v: 0 }]; d.at = [0, 0, 0]; }
      else d.comp = [{ v: 0 }, { v: 0 }, { v: -GRAVITY }];
      this.edit = { kind: "load", isNew: true, draft: d };
    } else return;
    this.renderAll();
    this.drawMarks();
  }

  /** The bar's analysis, kept in step with the open study when another study opens. */
  private syncMode() {
    const st = this.study();
    if (!st) this.modeFor = null;
    else if (st.id !== this.modeFor) { this.modeFor = st.id; this.mode = analysisOf(st.kind); }
    return this.mode;
  }

  /** The bar shows another analysis than the open study's (no study of that analysis yet): the panel offers to start one. */
  private away(): boolean {
    const st = this.study();
    return !!st && analysisOf(st.kind) !== this.syncMode();
  }

  /** The command bar's analysis: the study of that kind used last becomes the open one (none: the panel offers to start one). */
  /** Opens study `id` and switches the bar to its analysis. */
  private openStudy(id: string) {
    const st = (this.host.doc()?.studies ?? []).find(s => s.id === id);
    if (!st || this.running) return;
    this.setActive(id);
    this.mode = analysisOf(st.kind);
    this.modeFor = id;
    this.edit = null;
    this.changed();
  }

  private setMode(m: Analysis) {
    const doc = this.host.doc(), cur = this.study();
    this.mode = m;
    this.modeFor = cur?.id ?? null;
    if (cur && analysisOf(cur.kind) !== m) {
      const other = [...(doc?.studies ?? [])].reverse().find(s => analysisOf(s.kind) === m);
      if (other && !this.running && !this.edit) { this.setActive(other.id); this.changed(); return; }
    }
    this.showPlot();
    this.renderAll();
    this.flow.changed();
  }

  /** Makes the open study one of the wanted analysis: the last such study, else a new one. */
  private useStudy(thermal: boolean) {
    const doc = this.host.doc(), cur = this.study(), want: Analysis = thermal ? "thermal" : "structural";
    if (cur && analysisOf(cur.kind) === want) return;
    const other = [...(doc?.studies ?? [])].reverse().find(s => analysisOf(s.kind) === want);
    if (other) { this.setActive(other.id); this.changed(); }
    else this.newStudy(thermal ? "thermal" : "static");
  }

  /** A new study under an id no results of this session belong to: a deleted study's results are kept for Undo. */
  private blankStudy(doc: SimDoc, kind: StudyKind): Study {
    const used = new Set([...(this.files.get(doc.id)?.keys() ?? []), ...this.flow.storedIds(doc.id), ...this.topo.storedIds(doc.id)]), list = doc.studies ?? [];
    return newStudy([...list, ...[...used].filter(id => !list.some(x => x.id === id)).map(id => ({ id, name: "" }) as Study)], kind);
  }

  private newStudy(kind: StudyKind = "static", tunnel = false) {
    const doc = this.host.doc();
    if (!doc) return;
    const st = this.blankStudy(doc, kind);
    if (kind === "flow" && tunnel) {
      // a wind tunnel study: air around the model, named by what it is
      st.flow = newTunnelSetup();
      const names = new Set((doc.studies ?? []).map(s => s.name));
      let k = 1;
      while (names.has(`${t("Wind tunnel")} ${k}`)) k++;
      st.name = `${t("Wind tunnel")} ${k}`;
    }
    withDefaults(st, kind === "flow" && tunnel);
    if (kind === "thermal" && thermalAutoDefault()) st.auto = true;
    if (kind === "thermal" && this.host.asm()) {
      const id = this.foundBoard();
      if (id) { const thick = this.compThickness(id); st.comps = { ...(st.comps ?? {}), [id]: { board: { ...DEFAULT_STACK, ...(thick ? { t: thick } : {}) } } }; }
    }
    this.setActive(st.id);
    this.edit = null;
    this.host.change(kind === "buckling" ? t("New buckling study") : kind === "modal" ? t("New modal study") : kind === "thermal" ? t("New thermal study") : kind === "flow" ? t(tunnel ? "New wind tunnel study" : "New flow study") : t("New study"), d => { (d.studies ??= []).push(st); });
    this.changed();
    hint("study");
  }

  /**
   * FR-FHT-005, From thermal study…: a flow study of the air with heat from a thermal study of the part. Its walls take
   * that study's temperatures, the air starts at its ambient and gravity pulls its way; once the openings or the air
   * inside are picked and the region closes, the thermal study takes this flow's film on the faces the air touches
   * (`FlowHeatSetup.link`, done by the flow side), and Solve runs both in turn.
   */
  private flowFromThermal() {
    const doc = this.host.doc();
    if (!doc || this.running) return;
    const ths = (doc.studies ?? []).filter(s => s.kind === "thermal");
    const cur = this.study(), th = cur?.kind === "thermal" ? cur : ths.find(s => s.id === this.modeFor) ?? ths[ths.length - 1];
    if (!th) { toast(t("Make a thermal study of the part first: its heat sources and cooling go with the flow study."), "warn"); return; }
    const st = withDefaults(this.blankStudy(doc, "flow")), fl = st.flow!;
    const names = new Set((doc.studies ?? []).map(s => s.name)), base = t("Air of {name}", { name: th.name });
    st.name = base;
    for (let k = 2; names.has(st.name); k++) st.name = `${base} (${k})`;
    const air = FLUIDS.find(f => f.name === "Air");
    if (air) fl.fluid = { ...air };
    const v = th.settings.down ?? [0, 0, -1];
    let axis = 0;
    for (let a = 1; a < 3; a++) if (Math.abs(v[a]) > Math.abs(v[axis])) axis = a;
    fl.heat = { on: true, inlet: th.settings.ambient ?? DEFAULT_AMBIENT, walls: "thermal", from: th.id, value: WALL_HEAT_DEFAULT.thermal, down: { axis, sign: v[axis] < 0 ? -1 : 1 }, link: true };
    this.setActive(st.id);
    this.mode = "flow";
    this.modeFor = st.id;
    this.edit = null;
    this.host.change(t("Flow from a thermal study"), d => { (d.studies ??= []).push(st); });
    this.changed();
    toast(t("Made “{name}” from “{from}”: pick the openings, or Air inside for a closed box. The thermal study then takes this flow's film where the air touches the part.", { name: st.name, from: th.name }), "success");
  }

  /**
   * A thermal study of a board made from its thermal package (FR-TBRD-001): the package's ambient, one Heat from
   * package load, and convection and radiation from every surface open to the air.
   */
  boardStudy(spec: { ambient?: number; emissivity?: number; enclosure?: "open" | "vented" | "closed"; down?: [number, number, number]; heat: PackageHeat[]; board?: { comp: string; t: number; stack?: Partial<BoardStack> }; split?: boolean; /** The package the study was made from: its results are compared with it (FR-TRES-030). */ map?: { pkg: ThermalPackage; name: string; shift: [number, number, number] } }): string | null {
    const doc = this.host.doc();
    if (!doc) return null;
    const st = withDefaults(this.blankStudy(doc, "thermal"));
    if (thermalAutoDefault()) st.auto = true;
    if (spec.enclosure) st.settings.enclosure = spec.enclosure;
    // the package's ambient wins over the enclosure preset's
    st.settings.ambient = spec.ambient !== undefined && Number.isFinite(spec.ambient) ? spec.ambient : ENCLOSURES.find(x => x.id === spec.enclosure)?.ambient ?? st.settings.ambient ?? DEFAULT_AMBIENT;
    if (spec.down) st.settings.down = spec.down;
    if (spec.board?.comp) st.comps = { [spec.board.comp]: { board: { ...DEFAULT_STACK, ...(spec.board.stack ?? {}), ...(spec.board.t > 0 ? { t: Math.round(spec.board.t * 1000) / 1000 } : {}) } } };
    st.loads.push({ id: "l1", name: itemName(st, "pkgheat", t), type: "pkgheat", faces: [], parts: spec.heat, ...(spec.board?.comp ? { board: spec.board.comp, split: true } : {}) });
    st.supports.push({ id: "s1", name: itemName(st, "conv", t), type: "conv", faces: [], all: true, natural: true, h: FILM_PRESETS[0][1] });
    const emis = spec.emissivity !== undefined && spec.emissivity > 0 && spec.emissivity <= 1 ? spec.emissivity : 0.9;
    st.supports.push({ id: "s2", name: itemName(st, "rad", t), type: "rad", faces: [], all: true, emis });
    this.setActive(st.id);
    this.edit = null;
    this.mode = "thermal";
    this.modeFor = st.id;
    if (spec.map) this.maps.set(st.id, spec.map);
    this.host.change(t("New thermal study"), d => { (d.studies ??= []).push(st); });
    this.changed();
    return st.id;
  }

  private async pickMat() {
    const doc = this.host.doc();
    if (!doc) return;
    const r = await pickMaterial({ current: doc.material ?? null });
    if (!r?.material) return;
    const ref = toRef(r.material);
    this.host.change(t("Material"), d => { d.material = ref; });
    // the warning that sent the person here is answered now
    untoast([t("Pick a material with an elastic modulus and Poisson's ratio first."), t("Pick a material with a thermal conductivity first.")]);
  }

  private editItem(id: string) {
    const st = this.study();
    if (!st || !this.host.idle()) return;
    const s = st.supports.find(x => x.id === id), l = st.loads.find(x => x.id === id);
    if (s) { this.connSide = 1; this.edit = { kind: "support", isNew: false, draft: structuredClone(s) }; }
    else if (l) this.edit = { kind: "load", isNew: false, draft: structuredClone(l) };
    else {
      const r = st.refine?.find(x => x.id === id), w = st.welds?.find(x => x.id === id);
      if (r) this.edit = { kind: "refine", isNew: false, draft: structuredClone(r) };
      else if (w) this.edit = { kind: "weld", isNew: false, draft: structuredClone(w) };
      else {
        const k = st.connectors?.find(x => x.id === id), m = st.masses?.find(x => x.id === id);
        this.connSide = 1;
        if (k) this.edit = { kind: "connector", isNew: false, draft: structuredClone(k) };
        else if (m) this.edit = { kind: "mass", isNew: false, draft: structuredClone(m) };
      }
    }
    this.renderAll();
    this.drawMarks();
  }

  private ok() {
    const e = this.edit, st = this.study();
    if (!e || !st) return;
    const d = e.draft;
    if (d.type !== "gravity" && d.type !== "centrifugal" && !this.unpicked(d) && !pickCount(d)) {
      const on = (d as StudyLoad).on;
      panelLack($("#sim-pm"), on === "edges" ? t("Click the edges on the model first.") : on === "points" ? t("Click the corner points on the model first.") : t("Click the faces on the model first."));
      return;
    }
    if (this.twoSided(e) && !this.twoSided(e)!.faces2.length) { this.connSide = 2; this.renderPanel(); panelLack($("#sim-pm"), t("Click the faces of the second side on the model.")); return; }
    if (e.kind === "mass" && !(e.draft.mass > 0)) { panelLack($("#sim-pm"), t("Type a mass above 0.")); return; }
    const sid = st.id;
    const label = e.isNew ? t(e.kind === "refine" ? (d.type === "keep" ? KEEP_SOLID : REFINE_LABEL) : e.kind === "connector" ? CONNECTOR_LABEL : e.kind === "mass" ? MASS_LABEL : e.kind === "weld" ? (e.draft.on === "points" ? SPOT_LABEL : WELD_LABEL) : (SUPPORT_LABEL as Record<string, string>)[d.type] ?? (LOAD_LABEL as Record<string, string>)[d.type]) : t("Edit {name}", { name: d.name ?? "" });
    this.edit = null;
    this.pickingAt = false;
    this.problems.delete(d.id);
    this.host.change(label, doc => {
      const s = doc.studies?.find(x => x.id === sid);
      if (!s) return;
      const list = (e.kind === "support" ? s.supports : e.kind === "load" ? s.loads : e.kind === "weld" ? (s.welds ??= []) : e.kind === "connector" ? (s.connectors ??= []) : e.kind === "mass" ? (s.masses ??= []) : (s.refine ??= [])) as (StudySupport | StudyLoad | StudyRefine | StudyExtra)[];
      const i = list.findIndex(x => x.id === d.id);
      if (i >= 0) list[i] = d; else list.push(d);
    });
    this.renderAll();
    this.drawMarks();
  }

  private cancel() {
    this.edit = null;
    this.pickingAt = false;
    this.renderAll();
    this.drawMarks();
  }

  /** A click in the view while a panel is open: the face under it joins or leaves the item. */
  click(e: PointerEvent): boolean {
    if (!this.edit && this.flow.active) return this.flow.click(e);
    const ed = this.edit;
    if (!ed && this.pathing && this.saved) { this.pathClick(e.clientX, e.clientY); return true; }
    if (!ed && this.pickingBed) { this.bedAt(e.clientX, e.clientY); return true; }
    if (!ed && this.probing && this.saved) { this.probeAt(e.clientX, e.clientY); return true; }
    if (!ed) return false;
    if (ed.draft.type === "gravity" || this.unpicked(ed.draft)) return true;
    if (ed.draft.type === "remote" && this.pickingAt) {
      // the point the load acts at: a snapped point of the model, else the place on the face under the pointer
      const s = this.host.snapAt(e.clientX, e.clientY), q = s?.point ?? this.host.faceAt(e.clientX, e.clientY)?.point;
      if (!q) { toast(t("Click a point on the model."), "warn"); return true; }
      (ed.draft as StudyLoad).at = [q[0], q[1], q[2]].map(v => Math.round(v * 1e4) / 1e4) as [number, number, number];
      this.pickingAt = false;
      this.renderPanel();
      this.drawMarks();
      return true;
    }
    if (ed.kind === "weld" && ed.draft.on === "points") {
      // a spot weld: the place on the face under the pointer; a click on a spot takes it away
      const hit = this.host.faceAt(e.clientX, e.clientY), name = hit ? this.host.faceNames()[hit.faceId] : undefined;
      if (!hit || !name) { toast(t("Click a point on a face of the model."), "warn"); return true; }
      if (offComps(this.study()).has(compOf(name))) { toast(t("This component is left out of the study."), "warn"); return true; }
      const w = ed.draft, list = (w.points ??= []), r = (w.dia ?? DEFAULT_SPOT) / 2;
      const i = list.findIndex(q => Math.hypot(q.at[0] - hit.point[0], q.at[1] - hit.point[1], q.at[2] - hit.point[2]) <= r);
      if (i >= 0) list.splice(i, 1);
      else list.push({ faces: [name], at: hit.point.map(v => Math.round(v * 1e4) / 1e4) as [number, number, number] });
      this.renderPanel();
      this.drawMarks();
      return true;
    }
    if (ed.kind !== "refine" && (ed.draft as StudyLoad).on) { this.pickEdgeOrPoint(ed.draft as StudyLoad, e); return true; }
    const hit = this.host.faceAt(e.clientX, e.clientY);
    const name = hit ? this.host.faceNames()[hit.faceId] : undefined;
    if (!hit || !name) return true;
    if (this.host.asm() && offComps(this.study()).has(compOf(name))) { toast(t("This component is left out of the study."), "warn"); return true; }
    const d = ed.draft;
    const two = this.twoSided(ed);
    if (two) {
      // a face is on one side only; the first click on side one moves on to side two once it has a face
      const c = two, mine = this.connSide === 2 ? c.faces2 : c.faces, other = this.connSide === 2 ? c.faces : c.faces2;
      const j = mine.findIndex(f => f.name === name), o = other.findIndex(f => f.name === name);
      if (j >= 0) mine.splice(j, 1);
      else { if (o >= 0) other.splice(o, 1); mine.push({ name, hint: hit.point }); }
      this.renderPanel();
      this.drawMarks();
      return true;
    }
    const i = d.faces.findIndex(f => f.name === name);
    if (i >= 0) d.faces.splice(i, 1);
    else {
      const why = roundWhy(d.type, this.host.model()?.faces[hit.faceId]);
      if (why) { toast(t(why), "warn"); return true; }
      d.faces.push({ name, hint: hit.point });
    }
    this.renderPanel();
    this.drawMarks();
    return true;
  }

  /** A force or a support on edges or points: the edge or corner under the pointer joins or leaves it. */
  private pickEdgeOrPoint(d: StudySupport | StudyLoad, e: PointerEvent) {
    const s = this.host.snapAt(e.clientX, e.clientY), names = this.host.faceNames(), part = this.host.model();
    if (!part) return;
    if (d.on === "edges") {
      const ed = s?.edge, a = ed ? names[ed.faces[0]] : undefined, b = ed ? names[ed.faces[1]] : undefined;
      if (!ed || !a || !b || a === b) { toast(t("Click an edge between two faces."), "warn"); return; }
      const list = (d.edges ??= []), key = [a, b].sort().join("|");
      const i = list.findIndex(x => [...x.faces].sort().join("|") === key);
      if (i >= 0) list.splice(i, 1); else list.push({ faces: [a, b], hint: [...ed.mid] as [number, number, number] });
    } else {
      if (!s || s.kind !== "vertex") { toast(t("Click a corner point of the model."), "warn"); return; }
      const tol = 1e-4 * this.host.viewer.modelSize, near = (q: number[]) => Math.hypot(q[0] - s.point[0], q[1] - s.point[1], q[2] - s.point[2]) <= tol;
      const fs = new Set<string>();
      for (const ed of part.edges) if (near(ed.start) || near(ed.end)) for (const f of ed.faces) if (names[f]) fs.add(names[f]);
      if (fs.size < 2) { toast(t("Click a corner point of the model."), "warn"); return; }
      const list = (d.points ??= []);
      const i = list.findIndex(x => near(x.at));
      if (i >= 0) list.splice(i, 1); else list.push({ faces: [...fs].sort(), at: s.point });
    }
    this.renderPanel();
    this.drawMarks();
  }

  /** "3 faces", "2 edges", "1 point". */
  /** An item that takes no picks: heat throughout a part, cooling of every open surface, a package's heat. */
  /** An item with two sets of faces (a connector, radiation between faces): its draft, else null. */
  private twoSided(e: NonNullable<SimController["edit"]>): { faces: FaceRef[]; faces2: FaceRef[] } | null {
    if (e.kind === "connector") return e.draft;
    if (e.kind === "support" && e.draft.type === "radx") { const s = e.draft; s.faces2 ??= []; return s as { faces: FaceRef[]; faces2: FaceRef[] }; }
    return null;
  }

  private unpicked(d: { type: string; body?: boolean; all?: boolean }): boolean {
    return ((d.type === "heat" && !!d.body || d.type === "vheat") && !this.host.asm()) || d.type === "pkgheat" || d.type === "temperature" || d.type === "flowp" || ((d.type === "conv" || d.type === "rad") && !!d.all);
  }

  /** The part's thermal studies (sources of a temperature load). */
  private thermalStudies(): Study[] {
    return (this.host.doc()?.studies ?? []).filter(x => x.kind === "thermal");
  }

  /** "from Flow 1" (the study's name stays as typed in a translated page). */
  private flowpText(l: StudyLoad, html = false): string {
    const name = this.flow.pressureStudies().find(x => x.id === l.from)?.name ?? "?";
    return html ? esc(t("from {name}", { name: "\u0000" })).replace("\u0000", `<span translate="no">${esc(name)}</span>`) : t("from {name}", { name });
  }

  /** "120 °C, stress-free at 20 °C" or "from Thermal 1, stress-free at 20 °C". */
  private tempText(l: StudyLoad, html = false): string {
    const src = l.from ? this.thermalStudies().find(x => x.id === l.from) : null, name = src?.name ?? "?";
    // a study's name is the user's text: it stays as typed in a translated page
    const what = l.from ? (html ? esc(t("from {name}", { name: "\u0000" })).replace("\u0000", `<span translate="no">${esc(name)}</span>`) : t("from {name}", { name })) : `${sig(l.value?.v ?? DEFAULT_REF)} °C`;
    const rest = t("stress-free at {t} °C", { t: sig(l.ref ?? DEFAULT_REF) });
    return `${what}, ${html ? esc(rest) : rest}`;
  }

  private pickText(it: StudySupport | StudyLoad | StudyRefine | StudyExtra): string {
    if ((it.type === "conv" || it.type === "rad") && (it as StudySupport).all) return t("all open surfaces");
    if (it.type === "radx") return `${t("{n} face|{n} faces", { n: it.faces.length })} ⇌ ${t("{n} face|{n} faces", { n: (it as StudySupport).faces2?.length ?? 0 })}`;
    if (it.type === "pkgheat") return t("{n} part|{n} parts", { n: ((it as StudyLoad).parts ?? []).filter(x => !x.off && x.p >= PACKAGE_MIN_POWER && x.comps.length).length });
    const on = (it as StudyLoad).on, n = pickCount(it);
    return on === "edges" ? t("{n} edge|{n} edges", { n }) : on === "points" ? t("{n} point|{n} points", { n }) : t("{n} face|{n} faces", { n });
  }

  /** The size of a structural load or the movement of a support, short, for its tree row ("" when it has none to show). */
  private valueText(it: StudySupport | StudyLoad): string {
    if (it.type === "disp") { const s = it as StudySupport; return ["X", "Y", "Z"].map((a, i) => ((s.dirs ?? [true, true, true])[i] ? `${a} ${sig((s.disp ?? [0, 0, 0])[i])}` : "")).filter(Boolean).join(" ") + " mm"; }
    if (it.type === "elastic") return `${sig((it as StudySupport).kn ?? 0)} N/mm³`;
    if (!("faces" in it)) return "";
    const l = it as StudyLoad, v = l.value?.v ?? 0, size = (c?: { v: number }[], f = 1) => sig(Math.hypot(...(c ?? []).map(x => (x?.v ?? 0) * f)));
    switch (l.type) {
      case "force": return l.normal && !l.on ? `${sig(v)} N${l.flip ? `, ${t("pull")}` : ""}` : `${size(l.comp)} N`;
      case "bearing": case "remote": return `${size(l.comp)} N`;
      case "pressure": return `${sig(v)} MPa${l.flip ? `, ${t("pull")}` : ""}`;
      case "moment": return `${size(l.comp, 1e-3)} N·m`;
      case "torque": return `${sig(v * 1e-3)} N·m`;
      case "gravity": return `${size(l.comp, 1e-3)} m/s²`;
      case "centrifugal": return `${sig(v)} rpm`;
      case "hydro": return `${sig(v)} kg/m³`;
      default: return "";
    }
  }

  key(e: KeyboardEvent): boolean {
    if (!this.edit && this.flow.active && this.flow.key(e)) return true;
    if (!this.edit && this.pathing && this.saved && e.key === "Escape") { this.pathing = false; this.pathFirst = null; this.drawPath(); this.renderLegend(); return true; }
    if (!this.edit && this.probing && this.saved && e.key === "Escape") { this.setProbing(false); return true; }
    if (!this.edit && this.pickingBed && e.key === "Escape") { this.pickingBed = false; this.renderTree(); return true; }
    if (!this.edit) return false;
    if (e.key === "Escape") { this.cancel(); return true; }
    // Ctrl+Z / Ctrl+Y with an item panel open: the panel is not a document step yet, so it is closed and the document left as it is
    // (the part's undo used to remove the study the item was being added to)
    if ((e.ctrlKey || e.metaKey) && !e.altKey && /^[zy]$/i.test(e.key)) { this.cancel(); return true; }
    if (e.key === "Enter") { this.ok(); return true; }
    // a number typed right after a face was clicked goes into the panel's first value, as in the part commands
    if (/^[0-9.-]$/.test(e.key) && !e.altKey && !e.ctrlKey && !e.metaKey && !(e.target as HTMLElement).matches?.("input, select, textarea")) {
      const inp = [...document.querySelectorAll<HTMLInputElement>("#sim-pm input[data-n], #sim-pm input[data-q]")].find(x => !x.disabled && x.offsetParent);
      if (inp) { inp.focus(); inp.value = e.key; inp.setSelectionRange(1, 1); return true; }
    }
    return false;
  }

  // ---------- solve ----------

  /** Starts the status bar's progress line of a solve (FR-SOL-023); it goes away by itself when the solve ends. */
  private startStatus() {
    this.prog = null; this.progT0 = performance.now();
    clearInterval(this.progTimer);
    this.progTimer = window.setInterval(() => this.renderStatus(), 500);
    this.renderStatus();
  }

  private onProgress(p: SimProgress) { this.prog = p; this.renderStatus(); }

  /** What the solve is doing now, in words. */
  private statusText(): string {
    const p = this.prog;
    if (this.flowProg) return this.flowProg.text;
    if (!p) return this.lead + this.progress;
    const stage = t(STAGE_TEXT[p.stage]);
    const pre = this.errorIn ? `${this.errorIn}: ` : "";
    // a stage on its own starts the line, so it starts with a capital
    return this.lead + pre + (p.of ? t("Pass {n} of {m}: {stage}", { n: p.pass, m: Math.max(p.of, p.pass), stage }) : pre ? stage : `${stage.charAt(0).toUpperCase()}${stage.slice(1)}…`);
  }

  /** The status bar's line: stage, bar, per cent, time so far and Stop. Only its own nodes are touched. */
  private renderStatus() {
    const el = document.getElementById("st-sim");
    if (!el) return;
    if (!this.running && this.waiting) {
      // the assembly is still being built: say so where the solve's progress will be
      el.innerHTML = `<i class="spin" aria-hidden="true"></i><span class="st-sim-t" data-v="building" role="status"></span>`;
      el.firstElementChild!.nextElementSibling!.textContent = t("Building the assembly…");
      el.hidden = false;
      return;
    }
    if (!this.running) {
      clearInterval(this.progTimer); this.progTimer = 0; this.prog = null;
      if (!el.hidden) { el.hidden = true; el.replaceChildren(); }
      return;
    }
    if (!el.querySelector(".st-sim-bar")) {
      el.innerHTML = `<i class="spin" aria-hidden="true"></i><span class="st-sim-t"></span><span class="st-sim-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100"><i></i></span><span class="st-sim-p mono"></span><span class="st-sim-s mono muted"></span><button type="button" class="st-sim-x" data-a="simstop"></button>`;
      const b = el.querySelector("button")!;
      b.textContent = t("Stop");
      b.addEventListener("click", () => { if (this.topo.cancel()) return; if (!this.flow.command("stop")) this.client.cancel(); });
    }
    el.hidden = false;
    const fp = this.flowProg, known = !!this.prog || !!fp;
    const text = this.statusText(), f = fp ? fp.done : this.prog ? overall(this.prog) : 0, pc = Math.round(100 * f);
    const s = Math.floor((performance.now() - this.progT0) / 1000);
    const tl = el.querySelector(".st-sim-t") as HTMLElement;
    tl.textContent = text; tl.title = text;
    const bar = el.querySelector(".st-sim-bar") as HTMLElement;
    bar.setAttribute("aria-valuenow", String(pc));
    bar.setAttribute("aria-label", text);
    bar.classList.toggle("wait", !known);
    (bar.firstElementChild as HTMLElement).style.width = `${known ? Math.max(2, pc) : 100}%`;
    (el.querySelector(".st-sim-p") as HTMLElement).textContent = known ? `${pc} %` : "";
    (el.querySelector(".st-sim-s") as HTMLElement).textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    // the Study tab's own line says the same
    const run = document.querySelector("#sim-tree .sim-run-t");
    if (run) run.textContent = text;
  }

  /**
   * Waits while the assembly is still being built (a first open takes a while), with a note in the status bar:
   * false when a wait is already under way or the document went away meanwhile.
   */
  private async built(): Promise<boolean> {
    if (!this.host.building?.()) return true;
    if (this.waiting) return false;
    const host = this.host, id = host.doc()?.id;
    this.waiting = true;
    this.waits++;
    toast(t("The assembly is still being built. The solve starts when it is ready."));
    this.renderStatus();
    try {
      for (let i = 0; i < 3000 && this.host === host && host.building?.(); i++) await new Promise(r => setTimeout(r, 100));
    } finally { this.waiting = false; this.renderStatus(); }
    return this.host === host && !!id && host.doc()?.id === id && !host.building?.();
  }

  /** Studies Solve was pressed for: only from then on is something missing shown as an error. */
  private tried = new Set<string>();

  async solve() {
    if (!this.host.doc() || !this.study() || this.running || this.study()?.kind === "flow") return;
    if (!(await this.built())) return;
    const doc = this.host.doc(), st = this.study();
    if (!doc || !st || this.running) return;
    if (!this.tried.has(st.id)) { this.tried.add(st.id); this.renderTree(); }
    // Solve with a panel open takes the panel as it stands (as ✓ would); a panel that is not ready says why and stays.
    if (this.edit) { this.ok(); if (this.edit) return; }
    if (st.kind === "flow") return;
    if (st.kind === "thermal") { const fl = this.togetherWith(st); if (fl.length) await this.solveTogether(doc, st, fl); else { this.together.delete(st.id); await this.solveThermal(doc, st); } return; }
    const m = this.matOf(doc), asm = this.host.asm();
    if (!asm && (!m || !m.E || m.nu == null)) {
      toast(t("Pick a material with an elastic modulus and Poisson's ratio first."), "warn");
      void this.pickMat();
      return;
    }
    const part = this.host.model();
    if (!part) { toast(asm ? t("The assembly has no components to analyse yet.") : t("The part has no body yet."), "warn"); return; }
    if (st.kind === "topology") { await this.solveTopo(st, m!); return; }
    this.running = true; this.error = null; this.errorIn = ""; this.res = null; this.asked = ""; this.problems.clear(); this.probes = []; this.probeKey = ""; this.hot = null; this.hotSel = -1; this.thot = null; this.thotSel = -1; this.compSel = -1; this.modeSel = -1;
    const modal = st.kind === "modal", buckling = st.kind === "buckling";
    // a mode is a shape: it is drawn deformed, whatever the last static plot was set to
    if (modal || buckling) this.plot.deformed = true;
    this.clearPlot();
    this.progress = t("Reading the geometry…");
    this.startStatus();
    this.renderAll();
    const key = this.keyOf(doc, st), t0 = performance.now();
    let whole = true, made: Results | null = null;
    try {
      const size = this.host.viewer.modelSize;
      const got = await this.host.simGeo(Math.max(0.002, size * 2e-5), 0.05), { solids, parts } = got;
      // components the study leaves out are not there for the solver: no body, no faces to hold or load
      const off = asm ? offComps(st) : new Set<string>();
      // a bolt stands for its fasteners: they are not solids of the study
      const uses = asm ? await this.boltsOf(st, got.regions ?? []) : [];
      for (const b of uses) for (const m of b.members) off.add(m);
      const bolts = uses.map(b => { const pre = modal ? 0 : boltPreload(st.bolts?.[b.id], b.d); return { a: b.a, b: b.b, d: b.d, E: b.E, ...(pre > 0 ? { preload: pre } : {}) }; });
      const geo = off.size ? withoutFaces(got.geo, n => off.has(compOf(n))) : got.geo;
      const bodies = off.size ? got.regions?.filter(b => !off.has(compOf(b.key))) : got.regions;
      // welds: the lines of their edges in the solver's own triangles
      const gone = new Set(st.suppressed ?? []), weldUse = asm ? (st.welds ?? []).filter(w => !gone.has(w.id)) : [];
      const welds = weldUse.map(w => {
        if (w.on === "points") {
          const spots = spotPoints(geo, w.points ?? []);
          if (!spots || !spots.length) throw new Error(`E-SIM-REF: ${w.id}`);
          return { lines: new Float64Array(0), spots, d: w.dia ?? DEFAULT_SPOT };
        }
        const all: number[] = [];
        for (const ed of w.edges) {
          const ln = edgeLines(geo, ed.faces[0], ed.faces[1]);
          if (!ln || !ln.length) throw new Error(`E-SIM-REF: ${w.id}`);
          for (let i = 0; i < ln.length; i++) all.push(ln[i]);
        }
        return { lines: Float64Array.from(all) };
      });
      this.weldIds = weldUse.map(w => w.id);
      if (!asm && solids !== 1) throw new Error("E-SIM-BODIES");
      // bodies with a material of their own keep it: each body is then solved with its own stiffness and density
      const simMat = (q: NonNullable<typeof doc.material>) => ({ name: q.name, E: (q.E ?? 0) * 1000, nu: q.nu ?? 0, rho: q.density * 1e-9, sy: q.sy ?? undefined, su: q.su ?? undefined });
      let regions: { tris: Float64Array; mat: ReturnType<typeof simMat>; rigid?: boolean }[] | undefined;
      // each region's thermal expansion, 1e-6/K (a temperature load): null = its material gives none
      let alphas: { name: string; a: number | null }[] = [];
      // an assembly: every component is its own body with its part's material, joined to the others where they touch
      let joined: { gap: number; links: { a: number; b: number; type: "sliding" | "none" | "adhesive" | "contact"; kn?: number; kt?: number; mu?: number }[] } | undefined;
      if (asm) {
        if (!bodies?.length) throw new Error("E-SIM-NOBODY");
        const steelParts = new Set(this.host.comps().filter(c => c.fastener).map(c => c.id));
        regions = bodies.map(b => {
          const sc = st.comps?.[compOf(b.key)];
          let q = sc?.material ?? b.mat;
          // a toolbox part made before its steel had elastic constants
          if (q && !q.E && steelParts.has(compOf(b.key))) q = { ...q, E: 210, nu: 0.3 };
          // a rigid component needs no elastic constants: only its density counts (weight, spinning)
          if (sc?.rigid) { alphas.push({ name: b.name ?? b.key, a: 0 }); return { tris: b.tris, mat: q ? { ...simMat(q), sy: undefined, su: undefined } : { name: "", E: 0, nu: 0.3, rho: 0, sy: undefined, su: undefined }, rigid: true }; }
          if (!q || !q.E || q.nu == null) throw new Error(`E-SIM-COMPMAT: ${b.name ?? b.key}`);
          // plasticity: each component flows at its own material's yield strength
          if (st.settings.plastic && isStatic(st) && !(q.sy && q.sy > 0)) throw new Error(`E-SIM-NOYIELD: ${b.name ?? b.key}`);
          alphas.push({ name: b.name ?? b.key, a: q.alpha ?? null });
          return { tris: b.tris, mat: simMat(q) };
        });
        if (regions.every(r => r.rigid)) throw new Error("E-SIM-ALLRIGID");
        this.comps = bodies.map(b => ({ key: b.key, name: b.name ?? b.key }));
        const at = new Map(bodies.map((b, i) => [b.key, i]));
        // the pairs with their gaps and patches are found beside the solve, for the Connections table
        if (!this.freshFound(st)) void this.findFrom(bodies, st.settings.gap ?? DEFAULT_GAP, this.foundKey(st)).then(() => { this.renderAll(); this.drawMarks(); }).catch(() => {});
        joined = { gap: st.settings.gap ?? DEFAULT_GAP, links: (st.links ?? []).flatMap(l => (l.type !== "resist" && l.type !== "pad" && l.type !== "bolted" && l.type !== "perfect" && l.type !== "air" && at.has(l.a) && at.has(l.b) ? [{ a: at.get(l.a)!, b: at.get(l.b)!, type: buckling && l.type === "contact" ? "sliding" as const : l.type, ...(l.type === "adhesive" ? { kn: glueStiffness(l)[0], kt: glueStiffness(l)[1] } : {}), ...(l.type === "contact" && l.mu && !buckling ? { mu: l.mu } : {}) }] : [])) };
      } else if (m && bodies && bodies.length > 1 && bodies.some(b => this.bodyMatOf(doc, b.key))) {
        regions = bodies.map(b => {
          const q = this.bodyMatOf(doc, b.key) ?? m;
          if (!q.E || q.nu == null) throw new Error(`E-SIM-BODYMAT: ${q.name}`);
          alphas.push({ name: q.name, a: q.alpha ?? null });
          return { tris: b.tris, mat: simMat(q) };
        });
        if (regions.every(r => r.mat.name === regions![0].mat.name && r.mat.E === regions![0].mat.E)) { regions = undefined; alphas = []; }
      }
      // with load cases each one is solved on its own: the same supports, its own loads
      const cases = modal || buckling ? [] : st.cases ?? [];
      const runs = (cases.length ? cases : [null]).map(c => ({ c, problem: studyProblem(c ? caseStudy(st, c) : st, geo) }));
      for (const r of runs) if (r.problem.problems.length) {
        for (const p of r.problem.problems) this.problems.set(p.id, p.code);
        throw new Error(`${r.problem.problems[0].code}: ${r.problem.problems[0].id}`);
      }
      const problem = runs[0].problem;
      // pressure from a flow study (FR-FCPL-010): the wall pressure at every piece of the part's surface, once per flow
      await this.flowPressures(runs.map(r => r.problem));
      // a temperature field from a thermal study of the assembly: that study's bolted pairs, found now
      { const from = !modal && asm ? st.loads.find(l => l.type === "temperature" && l.from && !(st.suppressed ?? []).includes(l.id))?.from : undefined, th = from ? this.thermalStudies().find(x => x.id === from) : null; if (th) await this.boltsOf(th, got.regions ?? []); }
      const temp = modal ? undefined : this.tempInput(doc, st, geo, regions ? alphas : undefined, got);
      const g = part.geometry, pa = g.getAttribute("position"), na = g.getAttribute("normal"), n = pa.count;
      const p0 = new Float32Array(3 * n), n0 = new Float32Array(3 * n);
      for (let i = 0; i < n; i++) {
        p0[3 * i] = pa.getX(i); p0[3 * i + 1] = pa.getY(i); p0[3 * i + 2] = pa.getZ(i);
        if (na) { n0[3 * i] = na.getX(i); n0[3 * i + 1] = na.getY(i); n0[3 * i + 2] = na.getZ(i); }
      }
      // the results are drawn on a finer copy of the display mesh (a flat face has only two triangles)
      let idx: ArrayLike<number> | null = g.getIndex()?.array ?? null;
      if (off.size) {
        // the plot covers only the analysed components
        const am = part as AsmModel, keep: number[] = [];
        am.faces.forEach((f, i) => {
          if (off.has(compOf(am.names[i] ?? ""))) return;
          for (let q = 3 * f.triStart; q < 3 * (f.triStart + f.triCount); q++) keep.push(idx ? idx[q] : q);
        });
        idx = Uint32Array.from(keep);
      }
      // the face each plot point is on: where nothing acts on it the stress is held to that (run.ts `pointTractions`)
      const triFace = new Int32Array((idx?.length ?? 3 * n) / 3), tags: number[] = [];
      if (off.size) { let q = 0; (part as AsmModel).faces.forEach((f, i) => { if (!off.has(compOf((part as AsmModel).names[i] ?? ""))) for (let k = 0; k < f.triCount; k++) triFace[q++] = i; }); }
      else part.faces.forEach((f, i) => triFace.fill(i, f.triStart, f.triStart + f.triCount));
      const mesh = refineMesh(p0, n0, idx, plotTarget(meshArea(p0, idx), size / 70), triFace, tags);
      const pos = mesh.pos, nrm = mesh.nrm, shownNames = this.host.faceNames();
      const wallOf = (c: StudyCase | null) => (modal || buckling ? undefined : pointTractions(c ? caseStudy(st, c) : st, shownNames, tags));
      // one body of one material: stresses can only be singular at inside edges and where supports and loads end
      if (!asm && !regions && !modal) mesh.sing = singularPlaces(pos, nrm, mesh.index, singularMarks(runs.map(r => r.problem), size / 60), size / 60);
      const total = Math.max(1, Math.min(modal ? MODAL_PASSES : MAX_PASSES, Math.round(st.settings.passes)));
      if (modal) problem.loads = [];
      this.connIds = problem.connectorIds ?? [];
      const connUse = this.connIds.map(id => st.connectors!.find(c => c.id === id)!);
      const res: Results = { study: st.id, key, passes: [], ids: problem.supportIds, ms: 0, mesh, ...(connUse.length ? { conns: connUse.map(c => ({ id: c.id, name: c.name ?? c.id, spring: c.kind === "spring" })) } : {}), ...(parts && parts > 1 ? { parts } : {}), ...(asm ? { comps: this.comps } : {}), ...(off.size ? { off: [...off] } : {}), ...(weldUse.length ? { welds: weldUse.map(w => ({ id: w.id, name: w.name ?? w.id })) } : {}), ...(uses.length ? { bolts: uses.map(b => ({ id: b.id, name: b.name, members: b.members, d: b.d, pitch: b.pitch, tapped: b.tapped })) } : {}), ...(cases.length ? { cases: [] } : {}), ...(regions ? { bodyMats: regions.map(r => ({ name: r.mat.name, sy: r.mat.sy ?? 0, su: r.mat.su ?? 0, ...(r.rigid ? { rigid: true } : {}) })) } : {}) };
      made = res; whole = false;
      for (let ci = 0; ci < runs.length; ci++) {
      const run = runs[ci], problem = run.problem, pre = run.c ? `${run.c.name}: ` : "";
      const mine: PassResult[] = run.c ? [] : res.passes;
      if (run.c) { res.cases!.push({ id: run.c.id, name: run.c.name, passes: mine, job: 0 }); res.passes = mine; this.caseSel = ci; this.errorIn = run.c.name; this.hot = null; }
      this.progress = pre + t("Pass {n} of {m}…", { n: 1, m: total });
      this.renderAll();
      await this.client.solve({
        body: geo, problem, passes: total, energyTol: st.settings.energyTol, pos, nrm, wall: wallOf(run.c), ...(memLimit() ? { memory: memLimit() } : {}),
        ...(buckling ? { buckling: { count: Math.max(1, Math.min(MAX_BUCKLES, Math.round(st.settings.modes ?? DEFAULT_BUCKLES))) } } : {}),
        ...(modal ? { modal: st.settings.range
          ? { count: DEFAULT_MODES, max: MAX_MODES, range: [st.settings.range.from, st.settings.range.to] as [number, number] }
          : { count: Math.max(1, Math.min(MAX_MODES, Math.round(st.settings.modes ?? DEFAULT_MODES))) } } : {}),
        mat: m && !asm ? simMat(m) : regions![0].mat, ...(regions ? { regions } : {}), ...(this.printOf(st) ? { print: this.printOf(st)! } : {}), ...(joined ? { asm: joined } : {}), ...(temp ? { temp } : {}), ...(bolts.length ? { bolts } : {}), ...(welds.length ? { welds } : {}),
      }, p => {
        mine.push(p);
        res.ms = performance.now() - t0;
        this.res = res;
        this.plot.on = true;
        if (!p.done) this.progress = pre + t("Pass {n} of {m}…", { n: p.pass + 1, m: total });
        if (p.nlSteps && !run.c) { res.nl = p; this.useStep(res, p.nlSteps.lambda.length - 1); }
        this.showPlot();
        this.renderAll();
        this.drawMarks();
      }, ci > 0, p => this.onProgress(p));
      if (!mine.length) throw new Error(SIM_STOPPED);
      if (run.c) res.cases![ci].job = this.client.solution; else res.job = this.client.solution;
      }
      whole = true; this.errorIn = "";
      if (res.cases) { this.caseSel = res.cases.length > 1 ? -1 : 0; this.hot = null; }
      // the worker keeps the last solution: the section planes can show it
      if (res.passes.length && (this.res as Results | null) === res) {
        this.solved = res; this.running = false;
        if (res.cases) { this.applyCase(); this.showPlot(); }
        this.capsSoon(); this.syncPath();
      }
      // a finished solve is kept for the next time this document is opened
      if (res.passes.length) {
        const keep: Kept = { passes: res.cases ? res.cases.at(-1)!.passes : res.nl ? [...res.passes.slice(0, -1), res.nl] : res.passes, ids: res.ids, ms: res.ms, mesh: res.mesh, parts: res.parts, ...(res.comps ? { comps: res.comps } : {}), ...(res.off ? { off: res.off } : {}), ...(res.bolts ? { bolts: res.bolts } : {}), ...(res.welds ? { welds: res.welds } : {}), ...(res.conns ? { conns: res.conns } : {}), ...(res.bodyMats ? { bodyMats: res.bodyMats } : {}), ...(res.cases ? { cases: res.cases.map(c => ({ id: c.id, name: c.name, passes: c.passes })) } : {}) };
        this.keep(doc, st, key, keep);
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg !== SIM_STOPPED) { this.error = msg; toast((this.errorIn ? `${this.errorIn}: ` : "") + this.errorText(msg), "error"); }
      // load cases are shown together or not at all
      if (!whole && made?.cases && this.res === made) { this.res = null; this.clearPlot(); }
    } finally {
      this.running = false;
      if (whole) this.noteResult();
      this.renderAll();
      this.drawMarks();
    }
  }

  /**
   * A temperature load's input (FR-LOAD-011): the material's α, 1/K, and for temperatures from a thermal study
   * that study's own run input (the worker solves it first). Undefined without a temperature load.
   */
  private tempInput(doc: SimDoc, st: Study, geo: Parameters<typeof thermalSetup>[1], regions: { name: string; a: number | null }[] | undefined, got: Awaited<ReturnType<SimHost["simGeo"]>>): RunInput["temp"] | undefined {
    const gone = new Set(st.suppressed ?? []), tl = st.loads.find(l => l.type === "temperature" && !gone.has(l.id));
    if (!tl) return undefined;
    // several bodies (an assembly's components, a part's bodies of their own material): each expands by its own α
    let a: number, alphas: number[] | undefined;
    if (regions) {
      const no = regions.find(r => r.a == null);
      if (no) throw new Error(`E-TH-COMPALPHA: ${no.name}`);
      alphas = regions.map(r => r.a! * 1e-6);
      a = Math.max(...regions.map(r => r.a!));
      if (!(a > 0)) throw new Error("E-TH-ALPHA");
    } else {
      const ma = this.matOf(doc)?.alpha;
      if (!ma) throw new Error("E-TH-ALPHA");
      a = ma;
    }
    const base = { alpha: a * 1e-6, ...(alphas ? { alphas } : {}) };
    if (!tl.from) return base;
    const th = this.thermalStudies().find(x => x.id === tl.from);
    if (!th) throw new Error("E-TH-NOFIELD");
    const tr = { problem: { fixed: [], loads: [], problems: [], supportIds: [] }, passes: Math.max(1, Math.min(THERMAL_PASSES, Math.round(th.settings.passes))), energyTol: th.settings.energyTol, pos: new Float32Array(3), nrm: new Float32Array(3) };
    if (this.host.asm()) {
      // the thermal study of the same assembly: its own components, materials and contacts
      let tp: ReturnType<SimController["thermalParts"]>;
      try { tp = this.thermalParts(th, got, this.boltedPairs(this.freshBolts(th)?.list)); } catch { throw new Error("E-TH-NOFIELD"); }
      if (tp.setup.problems.length) throw new Error("E-TH-NOFIELD");
      const { bodies, k3s, kOf, nameOf, kts, kmaps } = tp;
      return { ...base, thermal: { ...tr, body: tp.geo, mat: { name: nameOf(0), E: 0, nu: 0, rho: 0 }, regions: bodies.map((b, i) => ({ tris: b.tris, mat: { name: nameOf(i), E: 0, nu: 0, rho: 0 } })),
        thermal: { k: kOf(0) * 1e-3, setup: tp.setup, ks: bodies.map((_b, i) => kOf(i) * 1e-3), k3s, gap: th.settings.gap ?? DEFAULT_GAP, airSpan: th.settings.airSpan ?? DEFAULT_AIR_SPAN, links: tp.links, ...(kts ? { kts } : {}), ...(kmaps ? { kmaps } : {}) } } };
    }
    const q = th.mats?.[""] ?? doc.material;
    if (!q?.k) throw new Error("E-TH-NOFIELD");
    const setup = thermalSetup(th, geo);
    if (setup.problems.length) throw new Error("E-TH-NOFIELD");
    const kt = th.kt?.[""]?.length ? ktFactors(th.kt[""], q.k) : undefined, k3 = th.k3?.[""];
    return { ...base, thermal: { ...tr, body: geo, mat: { name: q.name, E: 0, nu: 0, rho: 0 }, thermal: { k: q.k * 1e-3, setup, ...(kt ? { kt } : {}), ...(k3 ? { k3: k3.map(v => v * 1e-3) } : {}) } } };
  }


  /**
   * A thermal study's bodies and set-up on the geometry `got` (one solid for a part; an assembly's components, less
   * those the study leaves out, each with its conductivity, joined where they touch as its links say).
   */
  /** The found gap between two components, mm (rounded, at least 0.01), else the default air layer. */
  private pairGap(st: Study, a: string, b: string): number {
    const f = this.freshFound(st), ia = f?.comps.findIndex(c => c.key === a) ?? -1, ib = f?.comps.findIndex(c => c.key === b) ?? -1;
    const c = f?.list.find(x => (x.a === ia && x.b === ib) || (x.a === ib && x.b === ia));
    return c && c.gap > 0.005 ? Math.max(0.01, Math.round(c.gap * 100) / 100) : DEFAULT_AIR_GAP;
  }

  private thermalParts(st: Study, got: Awaited<ReturnType<SimHost["simGeo"]>>, bolted: Set<string> = new Set()) {
    const asm = this.host.asm();
    // an assembly: every component is its own body with its material's conductivity, joined where they touch
    const off = asm ? offComps(st) : new Set<string>();
    const geo = off.size ? withoutFaces(got.geo, n => off.has(compOf(n))) : got.geo;
    const bodies = asm ? (off.size ? got.regions?.filter(b => !off.has(compOf(b.key))) : got.regions) ?? [] : [];
    if (asm && !bodies.length) throw new Error("E-SIM-NOBODY");
    // a toolbox part made before its steel had thermal values conducts like carbon steel
    const steel = new Set(asm ? this.host.comps().filter(c => c.fastener).map(c => c.id) : []);
    const mats = bodies.map(b => { const q = st.comps?.[compOf(b.key)]?.material ?? b.mat ?? null; return q && !q.k && steel.has(compOf(b.key)) ? { ...q, k: 54, cp: q.cp ?? 461 } : q; });
    // a board conducts by its copper: along it far better than through it
    const bks = bodies.map(b => { const bd = st.comps?.[compOf(b.key)]?.board; return bd ? boardK(b.tris, bd, bd.t) : null; });
    // conductivity by direction typed for the study (FR-TMAT-003), W/(m·K) along X, Y, Z; a board keeps its copper's
    const own3 = bodies.map((b, i) => (bks[i] ? null : st.k3?.[compOf(b.key)] ?? null));
    mats.forEach((q, i) => { if (!bks[i] && !q?.k && !own3[i]) throw new Error(`E-TH-COMPMAT: ${bodies[i].name ?? bodies[i].key}`); });
    const kOf = (i: number) => bks[i]?.along ?? mats[i]?.k ?? Math.max(...own3[i]!), nameOf = (i: number) => (bks[i] ? BOARD_MATERIAL : mats[i]?.name ?? "");
    const at = new Map(bodies.map((b, i) => [b.key, i]));
    const links = (st.links ?? []).flatMap(l => (at.has(l.a) && at.has(l.b) && (l.type === "none" || l.type === "resist" || l.type === "pad" || l.type === "bolted" || l.type === "air")
      ? [l.type === "none" ? { a: at.get(l.a)!, b: at.get(l.b)!, type: "none" as const }
        : { a: at.get(l.a)!, b: at.get(l.b)!, type: "resistance" as const, h: linkConductance(l), ...(l.type === "air" ? { air: l.t ?? DEFAULT_AIR_GAP } : {}) }] : []));
    // pairs a bolt clamps pass heat by a bolted joint's conductance unless a type is typed for them (FR-TCON-003)
    if (bolted.size) {
      const typed = new Set((st.links ?? []).filter(l => THERMAL_LINK_TYPES.has(l.type) || l.type === "none").map(l => pairKey(l.a, l.b)));
      for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
        const ka = bodies[i].key, kb = bodies[j].key;
        if (bolted.has(pairKey(compOf(ka), compOf(kb))) && !typed.has(pairKey(ka, kb))) links.push({ a: i, b: j, type: "resistance" as const, h: BOLTED_TCC * 1e-6 });
      }
    }
    // a body whose material has its own emissivity radiates by it from all open surfaces; a board's is typed with its stack
    const setup = thermalSetup(st, geo, asm ? bodies.map(b => b.key) : undefined, asm ? { emis: mats.map(q => q?.emis), names: bodies.map(b => b.body), tris: bodies.map(b => b.tris) } : undefined);
    // a conductivity table (FR-TMAT-004) as factors on each body's k; a board keeps its copper's conductivity
    const kts = bodies.map((b, i) => { const rows = st.kt?.[compOf(b.key)]; return rows?.length && !bks[i] ? ktFactors(rows, kOf(i)) : null; });
    // a board with its Gerber set: the conductivity follows its copper cell by cell (FR-TBRD-020)
    const kmaps = bodies.map((b, i) => { const bd = st.comps?.[compOf(b.key)]?.board; return bd?.map && bks[i] ? boardMap(b.tris, bd, bks[i]!.t) : null; });
    const k3s = bodies.map((_b, i) => { const q = bks[i]?.k3 ?? own3[i]; return q ? q.map(v => v * 1e-3) : null; });
    return { off, geo, bodies, mats, bks, k3s, kOf, nameOf, links, setup, kts: kts.some(Boolean) ? kts : undefined, kmaps: kmaps.some(Boolean) ? kmaps : undefined };
  }

  /**
   * FR-FCPL-010: fills each pressure-from-flow load of the problems with the flow's wall pressure. The part's surface is
   * cut into pieces (as for films) and the flow study is asked for the pressure at each piece's middle; pieces the fluid
   * does not touch keep NaN, and the solver gives such points no load.
   */
  /** What the last Pressure from flow load read (debug and tests): samples, wet ones, MPa range. */
  private flowpInfo: { n: number; wet: number; cell: number | null; reach: number | null; min: number; max: number; tris: number } | null = null;
  private async flowPressures(problems: ReturnType<typeof studyProblem>[]) {
    const done = new Map<string, ReturnType<typeof pressureField>>();
    for (const pb of problems) for (const f of pb.flowp ?? []) {
      let field = done.get(f.from);
      if (!field) {
        const T = filmPieces(f.tris), smp = pieceSamples(T);
        const p = await this.flow.pressures(f.from, smp.pos, smp.nrm);
        field = pressureField(smp.pos, p, 0, T);
        let lo = Infinity, hi = -Infinity;
        for (const v of field.p) if (v === v) { if (v < lo) lo = v; if (v > hi) hi = v; }
        this.flowpInfo = { n: field.p.length, wet: field.wet, cell: field.cell ?? null, reach: field.reach ?? null, min: lo, max: hi, tris: f.tris.length / 9 };
        if (!field.wet) { this.problems.set(f.id, "E-FL-PMISS"); throw new Error(`E-FL-PMISS: ${f.id}`); }
        done.set(f.from, field);
      }
      pb.loads[f.at].field = field;
    }
  }

  /**
   * FR-FCPL-001: fills the films a thermal set-up takes from flow studies. Each triangle asks the flow study for the
   * film coefficient and air temperature at its middle; triangles no heated wall of the flow is near are left out.
   * Values are rounded (coefficient to about 2 %, air to 0.1 K) so the solver locates the faces in few groups.
   */
  private async flowFilms(su: ThermalSetup, study: string) {
    for (const ff of su.flowFilms ?? []) {
      const s = su.sinks[ff.sink];
      if (this.guessFilms) {
        const n = Math.floor(s.tris.length / 9);
        // solving together, first round: a plain film, so the flow has wall temperatures to start from
        const inlet = (this.host.doc()?.studies ?? []).find(x => x.id === ff.study)?.flow?.heat?.inlet ?? DEFAULT_AMBIENT;
        su.sinks[ff.sink] = { ...s, forced: { h: new Float64Array(n).fill(GUESS_FILM * 1e-6), amb: new Float64Array(n).fill(inlet) } };
        continue;
      }
      // one film per triangle: long ones (a bore's strips run its whole length) are cut first, so the air
      // warming along the flow and the entry's higher coefficient are followed
      const from: number[] = [];
      const T = filmPieces(s.tris, from), n = Math.floor(T.length / 9);
      const pos = new Float32Array(3 * n), nrm = new Float32Array(3 * n), area = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const o = 9 * i, ux = T[o + 3] - T[o], uy = T[o + 4] - T[o + 1], uz = T[o + 5] - T[o + 2], vx = T[o + 6] - T[o], vy = T[o + 7] - T[o + 1], vz = T[o + 8] - T[o + 2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; area[i] = l / 2;
        pos.set([(T[o] + T[o + 3] + T[o + 6]) / 3, (T[o + 1] + T[o + 4] + T[o + 7]) / 3, (T[o + 2] + T[o + 5] + T[o + 8]) / 3], 3 * i);
        nrm.set([nx, ny, nz], 3 * i);
      }
      // this study's last wall temperatures (the ones the flow's walls took when solved together)
      const surf = this.thermalSurface(study);
      let tw: Float32Array | undefined;
      if (surf?.t.length) {
        const near = new PointGrid(surf.pos, Uint32Array.from({ length: Math.min(surf.t.length, Math.floor(surf.pos.length / 3)) }, (_v, i) => i), Math.max(0.5, this.host.viewer.modelSize / 200));
        tw = new Float32Array(n);
        for (let i = 0; i < n; i++) { const k = near.nearest(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]); tw[i] = k >= 0 ? surf.t[k] : NaN; }
      }
      const got = await this.flow.films(ff.study, pos, nrm, area, tw);
      // The flow's film alone left small parts hotter with a fan than in a closed case: pieces the flow gives no
      // film (no heated wall cell near: slivers under and between parts) had no cooling at all, and slow corners
      // read films below still air's. Every piece keeps at least the natural convection of still air at the flow's
      // air temperature, joined with the flow's film as mixed convection, h³ = h_flow³ + h_still³.
      let fa = 0, ft = 0, any = false;
      for (let i = 0; i < n; i++) if (Number.isFinite(got.h[i]) && Number.isFinite(got.t[i])) { any = true; fa += area[i]; ft += area[i] * got.t[i]; }
      if (!any) { this.problems.set(ff.id, "E-FL-FILMMISS"); throw new Error(`E-FL-FILMMISS: ${ff.id}`); }
      const mean = fa > 0 ? ft / fa : DEFAULT_AMBIENT, nat = ff.nat;
      const h = new Float64Array(n), amb = new Float64Array(n);
      const stats = new Map<string, { area: number; bare: number; hf: number; h: number; air: number }>();
      for (let i = 0; i < n; i++) {
        const ok = Number.isFinite(got.h[i]) && Number.isFinite(got.t[i]);
        const hf = ok ? Math.max(0, got.h[i]) : 0, ta = ok ? got.t[i] : mean;
        let hn = 0;
        if (nat) {
          const k = from[i], up = -(nrm[3 * i] * nat.down[0] + nrm[3 * i + 1] * nat.down[1] + nrm[3 * i + 2] * nat.down[2]);
          const twi = tw && Number.isFinite(tw[i]) ? tw[i] : ta + 10;
          hn = naturalH(up, twi - ta, nat.lv[k], nat.lh[k]) * 1e6;
        }
        const hv = Math.cbrt(hf * hf * hf + hn * hn * hn);
        h[i] = (hv > 0 ? Math.exp(Math.round(Math.log(hv) / 0.02) * 0.02) : 0) * 1e-6;
        amb[i] = Math.round(ta * 10) / 10;
        const key = ff.comps?.[from[i]] ?? "";
        let st = stats.get(key);
        if (!st) stats.set(key, st = { area: 0, bare: 0, hf: 0, h: 0, air: 0 });
        st.area += area[i]; if (!ok) st.bare += area[i]; st.hf += area[i] * hf; st.h += area[i] * hv; st.air += area[i] * ta;
      }
      this.filmStats = [...stats].map(([comp, v]) => ({ comp, area: v.area, bare: v.bare / v.area, hf: v.hf / v.area, h: v.h / v.area, air: v.air / v.area }));
      const tris = T;
      su.sinks[ff.sink] = { ...s, tris, forced: { h, amb } };
    }
  }

  /** FR-FCPL-002: the surface temperatures thermal study `id` found last (the shown result, else the last one solved here). */
  /**
   * Components that make heat in the thermal studies tied to a flow study (its walls come from the study, or the
   * study takes its film from the flow): package parts that are on, and heat loads on a component's faces.
   */
  private heatedComps(flow: string): string[] {
    const all = this.host.doc()?.studies ?? [], fl = all.find(s => s.id === flow)?.flow, out = new Set<string>();
    if (!fl || !this.host.asm()) return [];
    for (const st of all) {
      if (st.kind !== "thermal") continue;
      const off = new Set(st.suppressed ?? []);
      if (!(fl.heat?.on && fl.heat.walls === "thermal" && fl.heat.from === st.id) && !st.supports.some(s => s.flow === flow && !off.has(s.id))) continue;
      for (const l of st.loads) {
        if (off.has(l.id)) continue;
        if (l.type === "pkgheat") for (const p of l.parts ?? []) { if (!p.off && p.p >= PACKAGE_MIN_POWER) for (const c of p.hot?.length ? p.hot : p.comps) out.add(c); }
        else if (l.type === "heat" || l.type === "vheat" || l.type === "hflux") for (const f of l.faces) if (f.name.includes("@")) out.add(compOf(f.name));
      }
    }
    return [...out].sort();
  }

  thermalSurface(id: string): { pos: Float32Array; t: Float32Array } | null {
    const r = this.res, lp = r?.passes.at(-1);
    if (r && r.study === id && lp?.thermal && lp.vm?.length && !r.cases) return { pos: r.mesh.pos, t: Float32Array.from(lp.vm) };
    const got = this.surfaces.get(id);
    if (got) return got;
    // solved before the model was opened: from the results kept with it
    const doc = this.host.doc(), st = doc?.studies?.find(x => x.id === id), k = doc && st ? this.entry(doc.id, st)?.data as Kept | undefined : undefined, l = k?.passes?.at(-1);
    return k && l?.thermal && l.vm?.length && !k.cases?.length ? { pos: k.mesh.pos, t: Float32Array.from(l.transient ? l.transient.frames.at(-1) ?? l.vm : l.vm) } : null;
  }
  /** Flow studies solved together with thermal study `st`: their walls take its temperatures and its convection takes their films. */
  private togetherWith(st: Study): string[] {
    const off = new Set(st.suppressed ?? []), films = new Set(st.supports.filter(s => s.type === "conv" && s.flow && !off.has(s.id)).map(s => s.flow!));
    return (this.host.doc()?.studies ?? []).filter(f => f.kind === "flow" && films.has(f.id) && f.flow?.heat?.on && f.flow.heat.walls === "thermal" && f.flow.heat.from === st.id).map(f => f.id);
  }
  /**
   * FR-FCPL-002, Solve together: the flow studies (walls at this study's temperatures) and this thermal study
   * (films from them) in turn, until the hottest point moves less than `rec.tol` K, at most `TOGETHER_ROUNDS` rounds.
   */
  /** What a topology study lacks before Solve can run, as short phrases in the order to add them. */
  /** After Make a part: the new part's check study is what comes next, so its Study tab is shown, not the Features tree. */
  private madePart(ok: boolean): boolean {
    if (ok) setTimeout(() => this.open(), 0);
    return ok;
  }

  private topoNeeds(st: Study): string[] {
    const doc = this.host.doc(), off = new Set(st.suppressed ?? []), out: string[] = [];
    if (doc && !this.host.asm() && !this.matOf(doc)) out.push(t("a material"));
    if (!st.supports.some(s => !off.has(s.id))) out.push(t("a support"));
    if (!st.loads.some(l => !off.has(l.id))) out.push(t("a load"));
    return out;
  }
  /** A topology study: the part's faces as the solver reads them, checked, then the voxel solve in its own worker. */
  private async solveTopo(st: Study, m: NonNullable<ReturnType<SimController["matOf"]>>) {
    if (this.topo.busy) return;
    this.problems.clear(); this.error = null;
    try {
      const size = this.host.viewer.modelSize;
      const got = await this.host.simGeo(Math.max(0.002, size * 2e-5), 0.05);
      if (got.solids !== 1) throw new Error("E-SIM-BODIES");
      // Make a part cuts back one body: a part of several bodies is joined with Combine first
      if ((got.parts ?? 1) > 1) throw new Error(`E-TOP-BODIES: ${got.parts}`);
      const prep = topoInput(st, got.geo, { E: m.E!, nu: m.nu! });
      if ("problems" in prep) {
        for (const p of prep.problems) if (p.id) this.problems.set(p.id, p.code);
        const p = prep.problems[0];
        throw new Error(p.id ? `${p.code}: ${p.id}` : p.code);
      }
      await this.topo.solve(st, prep.input, m.density ?? null);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (TopoView.stopped(msg)) toast(t("Stopped."));
      else {
        const list = (e as { problems?: { id?: string; code: string }[] }).problems;
        for (const p of list ?? []) if (p.id) this.problems.set(p.id, p.code);
        toast(this.errorText(msg), "warn");
      }
    }
    this.renderAll();
  }

  private async solveTogether(doc: SimDoc, st: Study, flows: string[]) {
    const rec = { flows, tops: [] as number[], settled: false, tol: TOGETHER_TOL };
    this.together.set(st.id, rec);
    let real = 0;
    for (let i = 0; i < TOGETHER_ROUNDS; i++) {
      const lead = `${t("Round {i} of up to {n}", { i: i + 1, n: TOGETHER_ROUNDS })}: `;
      if (i > 0 || this.thermalSurface(st.id)) {
        for (const f of flows) {
          const why = await this.flow.solveFor(f, lead);
          if (why) { const name = (doc.studies ?? []).find(x => x.id === f)?.name ?? ""; this.error = null; toast(`${name}: ${why}`, "error"); this.renderAll(); return; }
        }
        real++;
      } else this.guessFilms = true;
      this.lead = lead;
      try { await this.solveThermal(doc, st); } finally { this.guessFilms = false; this.lead = ""; }
      const r = this.res as Results | null, th = r?.study === st.id ? r.passes.at(-1)?.thermal : undefined, top = th?.max;
      if (this.error || top === undefined) return;
      rec.tops.push(top);
      rec.tol = Math.max(TOGETHER_MIN, Math.min(TOGETHER_TOL, TOGETHER_SHARE * (top - (th!.min ?? top))));
      // a round counts once its films came from a flow solve (the guess of a first round does not)
      if (real > 1 && Math.abs(top - rec.tops[rec.tops.length - 2]) < rec.tol) { rec.settled = true; break; }
    }
    this.renderAll();
  }

  /** A thermal study's solve (FRS-thermal TH2): the part's temperatures from its heat sources and cooling. */
  private async solveThermal(doc: SimDoc, st: Study) {
    const asm = this.host.asm();
    const m = this.matOf(doc);
    if (!asm && !m?.k) { toast(t("Pick a material with a thermal conductivity first."), "warn"); void this.pickMat(); return; }
    const part = this.host.model();
    if (!part) { toast(asm ? t("The assembly has no components to analyse yet.") : t("The part has no body yet."), "warn"); return; }
    this.running = true; this.error = null; this.errorIn = ""; this.res = null; this.asked = ""; this.problems.clear(); this.probes = []; this.probeKey = ""; this.hot = null; this.hotSel = -1; this.thot = null; this.thotSel = -1; this.compSel = -1; this.modeSel = -1;
    // the thermal plot picked last stays (a solve on change must not switch Rise or Heat flux back)
    if (!THERMAL_PLOTS.includes(this.plot.kind)) this.plot.kind = "temp";
    this.clearPlot();
    this.progress = t("Reading the geometry…");
    this.startStatus();
    this.renderAll();
    const key = this.keyOf(doc, st), t0 = performance.now();
    let done = false;
    try {
      const size = this.host.viewer.modelSize;
      const got = await this.host.simGeo(Math.max(0.002, size * 2e-5), THERMAL_ANG);
      if (!asm && got.solids !== 1) throw new Error("E-SIM-BODIES");
      const bolted = asm ? this.boltedPairs(await this.boltsOf(st, got.regions ?? [])) : undefined;
      const { off, geo, bodies, mats, bks, k3s, kOf, nameOf, links, setup, kts, kmaps } = this.thermalParts(st, got, bolted);
      const kt = !asm && st.kt?.[""]?.length ? ktFactors(st.kt[""], m!.k!) : undefined, k3 = !asm ? st.k3?.[""] : undefined;
      if (asm) {
        this.comps = bodies.map(b => ({ key: b.key, name: b.name ?? b.key, ...(b.body ? { body: b.body } : {}) }));
        if (!this.freshFound(st)) void this.findFrom(bodies, st.settings.gap ?? DEFAULT_GAP, this.foundKey(st)).then(() => { this.renderAll(); this.drawMarks(); }).catch(() => {});
      }
      // power cases (FR-TSTU-005): each solved on its own with its ticked heat loads and the same cooling
      const cases = this.powerCases(st);
      const runs = cases.length ? cases.map(c => ({ c: c as typeof c | null, setup: this.thermalParts(caseStudy(st, c), got, bolted).setup })) : [{ c: null, setup }];
      for (const r of runs) if (r.setup.problems.length) {
        for (const p of r.setup.problems) this.problems.set(p.id, p.code);
        throw new Error(`${r.setup.problems[0].code}: ${r.setup.problems[0].id}`);
      }
      // films from a flow study (FR-FCPL-001): each triangle's coefficient and air temperature from its solved heat
      for (const r of runs) await this.flowFilms(r.setup, st.id);
      // FR-TBC-012: no way out for the heat stops here, before the worker, naming the bodies that would heat up for ever
      if (runs.some(r => !r.setup.sinks.length)) throw new Error(asm ? `E-TH-NOSINK: ${bodies.map((_b, i) => i).join(",")}` : "E-TH-NOSINK");
      // a transient study needs each body's heat capacity ρ·cp, J/(mm³·K): g/cm³ × 1e-6 × J/(kg·K)
      const tr = st.settings.transient;
      let transient: NonNullable<NonNullable<Parameters<SimClient["solve"]>[0]["thermal"]>["transient"]> | undefined;
      if (tr) {
        const rcOf = (q: MatRef | null | undefined, name: string, board: boolean) => {
          if (q?.density && q.cp) return q.density * 1e-6 * q.cp;
          if (board) return BOARD_RC;
          throw new Error(`E-TH-NOCP: ${name}`);
        };
        const rcs = asm ? bodies.map((b, i) => rcOf(mats[i], b.name ?? b.key, !!bks[i])) : [rcOf(m, m!.name, false)];
        const profiles: Record<string, PowerProfile> = {};
        for (const l of st.loads) if (l.profile) profiles[l.id] = l.profile;
        transient = { rc: rcs[0], ...(asm ? { rcs } : {}), t0: tr.t0 ?? st.settings.ambient ?? DEFAULT_AMBIENT, end: tr.end, out: tr.out, profiles };
      }
      const g = part.geometry, pa = g.getAttribute("position"), na = g.getAttribute("normal"), n = pa.count;
      const p0 = new Float32Array(3 * n), n0 = new Float32Array(3 * n);
      for (let i = 0; i < n; i++) {
        p0[3 * i] = pa.getX(i); p0[3 * i + 1] = pa.getY(i); p0[3 * i + 2] = pa.getZ(i);
        if (na) { n0[3 * i] = na.getX(i); n0[3 * i + 1] = na.getY(i); n0[3 * i + 2] = na.getZ(i); }
      }
      let idx: ArrayLike<number> | null = g.getIndex()?.array ?? null;
      if (off.size) {
        // the plot covers only the analysed components
        const am = part as AsmModel, keep: number[] = [];
        am.faces.forEach((f, i) => {
          if (off.has(compOf(am.names[i] ?? ""))) return;
          for (let q = 3 * f.triStart; q < 3 * (f.triStart + f.triCount); q++) keep.push(idx ? idx[q] : q);
        });
        idx = Uint32Array.from(keep);
      }
      const mesh = refineMesh(p0, n0, idx, plotTarget(meshArea(p0, idx), size / 70));
      const total = Math.max(1, Math.min(THERMAL_PASSES, Math.round(st.settings.passes)));
      const res: Results = { study: st.id, key, passes: [], ids: setup.sinkIds, ...(setup.exchangeIds?.length ? { xids: setup.exchangeIds } : {}), ms: 0, mesh, ...(asm ? { comps: this.comps, bodyMats: bodies.map((_b, i) => ({ name: nameOf(i), sy: 0, k: kOf(i), ...(bks[i]?.k3 ? { kz: bks[i]!.through } : {}) })) } : {}), ...(off.size ? { off: [...off] } : {}), ...(cases.length ? { cases: [] } : {}), ...(setup.heatsinks ? { heatsinks: setup.heatsinks } : {}) };
      this.frame = -1; this.stopPlay();
      for (let ci = 0; ci < runs.length; ci++) {
      const run = runs[ci], setup = run.setup, pre = run.c ? `${run.c.name}: ` : "";
      const mine: PassResult[] = run.c ? [] : res.passes;
      if (run.c) { res.cases!.push({ id: run.c.id, name: run.c.name, passes: mine, job: 0 }); res.passes = mine; this.caseSel = ci; this.errorIn = run.c.name; this.hot = null; }
      // a warm-up runs at most 2 steady passes before it steps in time (run.ts runTransient), none without heat
      const shown = transient ? Math.min(2, total) : total;
      this.progress = transient && !st.loads.length ? t("Stepping in time…") : pre + t("Pass {n} of {m}…", { n: 1, m: shown });
      this.renderAll();
      await this.client.solve({
        body: geo, problem: { fixed: [], loads: [], problems: [], supportIds: [] }, passes: total, energyTol: st.settings.energyTol, pos: mesh.pos, nrm: mesh.nrm, ...(memLimit() ? { memory: memLimit() } : {}),
        mat: { name: asm ? nameOf(0) : m!.name, E: 0, nu: 0, rho: 0 },
        ...(asm ? { regions: bodies.map((b, i) => ({ tris: b.tris, mat: { name: nameOf(i), E: 0, nu: 0, rho: 0 } })) } : {}),
        thermal: asm ? { k: kOf(0) * 1e-3, setup, ks: bodies.map((_b, i) => kOf(i) * 1e-3), k3s, gap: st.settings.gap ?? DEFAULT_GAP, airSpan: st.settings.airSpan ?? DEFAULT_AIR_SPAN, links, ...(kts ? { kts } : {}), ...(kmaps ? { kmaps } : {}), ...(transient ? { transient } : {}) } : { k: m!.k! * 1e-3, setup, ...(kt ? { kt } : {}), ...(k3 ? { k3: k3.map(v => v * 1e-3) } : {}), ...(transient ? { transient } : {}) },
      }, p => {
        mine.push(p);
        res.ms = performance.now() - t0;
        this.res = res;
        this.plot.on = true;
        if (!p.done) this.progress = transient && (p.pass >= Math.min(2, total) || !st.loads.length) ? t("Stepping in time…") : pre + t("Pass {n} of {m}…", { n: p.pass + 1, m: shown });
        if (p.transient) this.useFrame(res, p.transient.times.length - 1);
        this.showPlot();
        this.renderAll();
        this.drawMarks();
      }, ci > 0, p => this.onProgress(p));
      if (!mine.length) throw new Error(SIM_STOPPED);
      if (run.c) res.cases![ci].job = this.client.solution; else res.job = this.client.solution;
      }
      this.errorIn = "";
      if (res.cases) { this.caseSel = res.cases.length > 1 ? -1 : 0; this.hot = null; this.applyCase(); if ((this.res as Results | null) === res) this.showPlot(); }
      done = true;
      { const lp = res.passes.at(-1); if (lp?.vm?.length && !res.cases) this.surfaces.set(st.id, { pos: res.mesh.pos, t: Float32Array.from(lp.vm) }); }
      if ((this.res as Results | null) === res) { this.solved = res; this.running = false; this.capsSoon(); this.syncPath(); }
      const keep: Kept = { passes: res.tr ? [...res.passes.slice(0, -1), res.tr] : res.cases ? res.cases.at(-1)!.passes : res.passes, ids: res.ids, ...(res.xids ? { xids: res.xids } : {}), ...(res.heatsinks ? { heatsinks: res.heatsinks } : {}), ms: res.ms, mesh: res.mesh, ...(res.comps ? { comps: res.comps } : {}), ...(res.off ? { off: res.off } : {}), ...(res.bodyMats ? { bodyMats: res.bodyMats } : {}), ...(res.cases ? { cases: res.cases.map(c => ({ id: c.id, name: c.name, passes: c.passes })) } : {}) };
      this.keep(doc, st, key, keep);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      // power cases are shown together or not at all
      const shown = this.res as Results | null;
      if (shown?.cases && shown.study === st.id) { this.res = null; this.clearPlot(); }
      if (msg !== SIM_STOPPED) { this.error = msg; toast((this.errorIn ? `${this.errorIn}: ` : "") + this.errorText(msg), "error"); }
    } finally {
      this.running = false;
      if (done) this.noteResult();
      this.renderAll();
      this.drawMarks();
    }
  }

  /** An assembly study: which components are analysed, and with which material (FR-CON-001/002). */
  /** "200 W/(m·K) at 20 °C … 150 W/(m·K) at 300 °C" for a conductivity table. */
  private ktRange(rows: KTable) {
    const a = rows[0], b = rows[rows.length - 1];
    return rows.length === 1 ? `${sig(a[1])} W/(m·K)` : t("{a} W/(m·K) at {ta} °C … {b} W/(m·K) at {tb} °C", { a: sig(a[1]), ta: sig(a[0]), b: sig(b[1]), tb: sig(b[0]) });
  }

  /** The conductivity table of the part ("") or a component (FR-TMAT-004): the toggle for the part, and the editor while open. */
  private ktHtml(st: Study, key: string) {
    const rows = st.kt?.[key], open = this.ktOpen === key, dis = this.running ? " disabled" : "";
    const toggle = key === "" ? `<button class="btn small sim-ktbtn${rows?.length ? " on" : ""}" data-a="ktab" data-b="" aria-pressed="${open ? "true" : "false"}"${dis}>${esc(rows?.length ? t("Conductivity by temperature ({n} rows)", { n: rows.length }) : t("Conductivity changes with temperature…"))}</button>` : "";
    if (!open) return toggle;
    return toggle + `<div class="sim-kt" data-kt="${esc(key)}"><label class="pm-field pm-col"><span>${esc(t("Temperature, °C and conductivity, W/(m·K), one row per line"))}</span>`
      + `<textarea data-k="ktab" data-b="${esc(key)}" rows="5" spellcheck="false" placeholder="20 200&#10;300 160"${dis}>${esc(rows ? kTableText(rows) : "")}</textarea></label>`
      + `<p class="sim-note muted">${esc(t("Between the rows k is linear; below the first and above the last it keeps their value. The solve is repeated with each place's k at its temperature until k changes by less than 0.5 %."))}</p>`
      + (rows?.length ? `<button class="btn small" data-a="ktclear" data-b="${esc(key)}"${dis}>${esc(t("Constant conductivity"))}</button>` : "") + `</div>`;
  }

  /** "X 400 · Y 400 · Z 5 W/(m·K)" for a conductivity by direction. */
  private k3Text(k: number[]) {
    return `X ${sig(k[0])} · Y ${sig(k[1])} · Z ${sig(k[2])} W/(m·K)`;
  }

  /** Conductivity by direction of the part ("") or a component (FR-TMAT-003): the toggle for the part, and the editor while open. */
  private k3Html(st: Study, key: string, k?: number | null) {
    const v = st.k3?.[key], open = this.k3Open === key, dis = this.running ? " disabled" : "";
    const toggle = key === "" ? `<button class="btn small sim-k3btn${v ? " on" : ""}" data-a="k3" data-b="" aria-pressed="${open ? "true" : "false"}"${dis}>${esc(v ? t("Conductivity by direction") : t("Conductivity differs by direction…"))}</button>` : "";
    if (!open) return toggle;
    const f = (a: number, n: string) => `<label>${n} <input type="text" inputmode="decimal" data-k="k3${"xyz"[a]}" data-b="${esc(key)}" value="${v ? sig(v[a]) : k ? sig(k) : ""}"${dis} /></label>`;
    return toggle + `<div class="sim-k3" data-k3="${esc(key)}"><span class="sim-k3in"><span>${esc(t("Conductivity along the model's axes, W/(m·K)"))}</span>${f(0, "X")}${f(1, "Y")}${f(2, "Z")}</span>`
      + `<p class="sim-note muted">${esc(t("For a laminate, a graphite pad or a heat spreader: it conducts far better along its layers than through them. Type the values along the model's X, Y and Z axes; they replace the material's conductivity."))}</p>`
      + (v ? `<button class="btn small" data-a="k3clear" data-b="${esc(key)}"${dis}>${esc(t("Same in every direction"))}</button>` : "") + `</div>`;
  }

  private setK3(key: string, k: [number, number, number] | null) {
    const st = this.study();
    if (!st) return;
    this.host.change(k ? t("Conductivity by direction") : t("Same in every direction"), d => {
      const s = d.studies?.find(x => x.id === st.id);
      if (!s) return;
      const k3 = { ...(s.k3 ?? {}) };
      if (k) k3[key] = k; else delete k3[key];
      if (Object.keys(k3).length) s.k3 = k3; else delete s.k3;
    });
  }

  private setKt(key: string, rows: KTable | null) {
    const st = this.study();
    if (!st) return;
    this.host.change(rows ? t("Conductivity by temperature") : t("Constant conductivity"), d => {
      const s = d.studies?.find(x => x.id === st.id);
      if (!s) return;
      const kt = { ...(s.kt ?? {}) };
      if (rows) kt[key] = rows; else delete kt[key];
      if (Object.keys(kt).length) s.kt = kt; else delete s.kt;
    });
  }

  private compsHtml(st: Study): string {
    const list = this.host.comps();
    if (!list.length) return "";
    const dis = this.running ? " disabled" : "", thermal = st.kind === "thermal";
    if (thermal) return `<div class="sim-sec sim-comps"><h4>${esc(t("Components"))}</h4>`
      + `<p class="sim-note muted">${esc(t("A component is analysed with its part's material unless another is picked here: the analysis needs each one's thermal conductivity. Untick a component to leave it out of the study."))}</p>`
      + this.boardPickHtml(st, list, dis)
      + `<ul class="sim-complist">` + list.map(c => {
        const o = st.comps?.[c.id], own = o?.material, name = own?.name ?? c.material, k = own ? own.k : c.k, bd = o?.board;
        if (bd) {
          const mp = bd.map, bk = mp ? stackK(bd.t ?? 1.6, bd, mp.means) : boardConductivity(bd.t ?? 1.6, bd), off = dis || (o?.off ? " disabled" : "");
          return `<li data-comp="${esc(c.id)}" class="th board ${o?.off ? "off" : ""}"><label><input type="checkbox" data-k="compon" data-c="${esc(c.id)}"${o?.off ? "" : " checked"}${dis} /> <span class="sim-cname" translate="no">${esc(c.name)}</span></label>`
            + `<span class="sim-ck muted" data-v="compk" title="${esc(t("Worked out from the copper layers below: heat spreads along a board through its copper, and must cross the glass-epoxy to go through it"))}">${esc(t("Conducts {a} W/(m·K) along it, {b} W/(m·K) through it", { a: sig(bk.along), b: sig(bk.through) }))}</span>`
            + `<span class="sim-boardset"><span class="sim-bshead">${esc(t("Copper"))}</span><label>${esc(t("Layers"))} <input type="text" inputmode="numeric" data-k="blayers" data-c="${esc(c.id)}" value="${bd.layers}"${off} /></label>`
            + `<label>${esc(t("Thickness"))}, µm <input type="text" inputmode="decimal" data-k="bcopper" data-c="${esc(c.id)}" value="${sig(bd.copper)}"${off} /></label>`
            + (mp ? "" : `<label>${esc(t("Coverage"))}, % <input type="text" inputmode="decimal" data-k="bcover" data-c="${esc(c.id)}" value="${sig(bd.cover * 100)}"${off} /></label>`) + `</span>`
            + this.boardMapHtml(c.id, bd, off) + `</li>`;
        }
        return `<li data-comp="${esc(c.id)}" class="th ${o?.off ? "off" : ""}"><label><input type="checkbox" data-k="compon" data-c="${esc(c.id)}"${o?.off ? "" : " checked"}${dis} /> <span class="sim-cname" translate="no">${esc(c.name)}</span></label>`
          + `<span class="sim-ck muted" data-v="compk" title="${esc(t("Thermal conductivity"))}">${st.k3?.[c.id] ? this.k3Text(st.k3[c.id]) : st.kt?.[c.id]?.length ? this.ktRange(st.kt[c.id]) : k ? `${sig(k)} W/(m·K)` : ""}</span>`
          + `<button class="btn small sim-crigid${st.k3?.[c.id] ? " on" : ""}" data-a="k3" data-b="${esc(c.id)}" aria-pressed="${this.k3Open === c.id ? "true" : "false"}" title="${esc(t("Conductivity by direction"))}"${dis || (o?.off ? " disabled" : "")}><span translate="no">XYZ</span></button>`
          + `<button class="btn small sim-crigid${st.kt?.[c.id]?.length ? " on" : ""}" data-a="ktab" data-b="${esc(c.id)}" aria-pressed="${this.ktOpen === c.id ? "true" : "false"}" title="${esc(t("Conductivity that changes with temperature"))}"${dis || (o?.off ? " disabled" : "")}><span translate="no">k(T)</span></button>`
          + `<button class="btn small${own ? " own" : ""}${name && k ? "" : " sim-warn"}" data-a="compmat" data-c="${esc(c.id)}" title="${esc(!name ? t("Pick a material") : !k ? t("This material has no thermal conductivity") : own ? t("Material picked for this study") : t("The part's material"))}"${dis}>${name ? `<span translate="no">${esc(name)}</span>` : esc(t("No material"))}</button>${this.k3Open === c.id ? this.k3Html(st, c.id, k) : ""}${this.ktOpen === c.id ? this.ktHtml(st, c.id) : ""}</li>`;
      }).join("") + `</ul></div>`;
    return `<div class="sim-sec sim-comps"><h4>${esc(t("Components"))}</h4>`
      + `<p class="sim-note muted">${esc(t("A component is analysed with its part's material unless another is picked here. Untick a component to leave it out of the study. A rigid component moves as a body: it does not deform, and its mass still counts."))}</p>`
      + `<ul class="sim-complist">` + list.map(c => {
        const o = st.comps?.[c.id], own = o?.material?.name, name = own ?? c.material;
        return `<li data-comp="${esc(c.id)}" class="${o?.off ? "off" : ""}"><label><input type="checkbox" data-k="compon" data-c="${esc(c.id)}"${o?.off ? "" : " checked"}${dis} /> <span class="sim-cname" translate="no">${esc(c.name)}</span></label>`
          + `<button class="btn small sim-crigid${o?.rigid ? " on" : ""}" data-a="comprigid" data-c="${esc(c.id)}" aria-pressed="${o?.rigid ? "true" : "false"}" title="${esc(t("Rigid: the component moves as a body, without strain"))}"${dis || (o?.off ? " disabled" : "")}>${esc(t("Rigid"))}</button>`
          + `<button class="btn small${own ? " own" : ""}${name ? "" : " sim-warn"}" data-a="compmat" data-c="${esc(c.id)}" title="${esc(own ? t("Material picked for this study") : t("The part's material"))}"${dis}>${name ? `<span translate="no">${esc(name)}</span>` : esc(t("No material"))}</button></li>`;
      }).join("") + `</ul></div>`;
  }

  /** An assembly study: the toolbox screws it takes as bolts, each with its property class and tightening. */
  private boltsHtml(st: Study): string {
    const list = this.screws(st);
    if (!list.length) return "";
    const dis = this.running ? " disabled" : "", found = this.freshBolts(st);
    const classes = (cur: string) => Object.keys(PROPERTY_CLASSES).map(c => `<option value="${c}"${c === cur ? " selected" : ""}>${c}</option>`).join("");
    const fields = (id: string, b: StudyBolt | undefined, d: number, off: boolean) => {
      const tq = !!b?.torque, v = b?.preload ? trim(tq ? b.preload / 1000 : b.preload) : "";
      const tension = tq && b?.preload ? ` title="${esc(t("Tension: {n} N", { n: sig(boltPreload(b, d)) }))}"` : "";
      return `<span class="sim-boltset"><select data-k="boltcls" data-c="${esc(id)}" title="${esc(t("Property class"))}"${dis || (off ? " disabled" : "")}>${id === "*" ? `<option value="">${esc(t("Class"))}</option>` : ""}${classes(id === "*" ? "" : b?.cls ?? DEFAULT_CLASS)}</select>`
        + `<input type="text" inputmode="decimal" data-k="boltpre" data-c="${esc(id)}" value="${esc(v)}" placeholder="${esc(t("Preload"))}"${tension} aria-label="${esc(t("Preload"))}"${dis || (off ? " disabled" : "")} />`
        + `<select data-k="boltby" data-c="${esc(id)}" aria-label="${esc(t("Preload as"))}" title="${esc(t("Preload as a tension, or as a tightening torque (nut factor {k})", { k: NUT_FACTOR }))}"${dis || (off ? " disabled" : "")}><option value="n"${tq ? "" : " selected"}>N</option><option value="nm"${tq ? " selected" : ""}>N·m</option></select></span>`;
    };
    const why: Record<string, string> = { head: "nothing under its head", nut: "its nut presses on nothing", thread: "no nut and no tapped hole" };
    return `<div class="sim-sec sim-bolts"><h4>${esc(t("Bolts"))}</h4>`
      + `<p class="sim-note muted">${esc(t("A toolbox screw is analysed as a bolt: a beam between the face under its head and its nut or tapped hole. Untick one to analyse it as a solid. The parts a bolt clamps stay joined where they touch unless their connection is set to Sliding or Not joined."))}</p>`
      + (list.length > 1 ? `<div class="sim-boltall"><span>${esc(t("All bolts"))}</span>${fields("*", undefined, 0, false)}</div>` : "")
      + `<ul class="sim-boltlist">` + list.map(c => {
        const b = st.bolts?.[c.id], hit = found?.list.find(x => x.id === c.id), miss = found?.missed.find(x => x.id === c.id);
        const note = b?.off ? "" : hit ? t(hit.tapped ? "in a tapped hole" : "with a nut") : miss ? t("not a bolt: {why}", { why: t(why[miss.why] ?? miss.why) }) : "";
        return `<li data-bolt="${esc(c.id)}" class="${b?.off ? "off" : ""}${miss && !b?.off ? " miss" : ""}"><label><input type="checkbox" data-k="bolton" data-c="${esc(c.id)}"${b?.off ? "" : " checked"}${dis} /> <span class="sim-cname" translate="no">${esc(c.name)}</span></label>`
          + (note ? `<span class="sim-boltnote muted" data-v="boltnote">${esc(note)}</span>` : "") + fields(c.id, b, c.fastener!.d, !!b?.off) + `</li>`;
      }).join("") + `</ul></div>`;
  }

  /** Changes a bolt's settings in the study (`*` = every screw's). */
  private setBolt(id: string, name: string, fn: (b: StudyBolt) => void) {
    const st = this.study();
    if (!st || this.running) return;
    const ids = id === "*" ? this.screws(st).map(c => c.id) : [id];
    this.host.change(name, d => {
      const s = d.studies?.find(x => x.id === st.id);
      if (!s) return;
      const all = { ...(s.bolts ?? {}) };
      for (const k of ids) {
        const b = { ...(all[k] ?? {}) };
        fn(b);
        if (!b.preload) { delete b.preload; delete b.torque; delete b.k; }
        if (b.cls === DEFAULT_CLASS) delete b.cls;
        if (Object.keys(b).length) all[k] = b; else delete all[k];
      }
      if (Object.keys(all).length) s.bolts = all; else delete s.bolts;
    });
  }

  /** The bolts' results of the shown pass, each rated by its property class. */
  private boltRows() {
    const r = this.res, last = r?.passes.at(-1), st = this.study();
    if (!r?.bolts || !last?.bolts || last.bolts.length !== r.bolts.length) return [];
    return r.bolts.map((b, i) => {
      const v = last.bolts![i], set = st?.bolts?.[b.id], cls = set?.cls ?? DEFAULT_CLASS;
      return { id: b.id, name: b.name, cls, tapped: b.tapped, d: b.d, preload: boltPreload(set, b.d), axial: v.axial, shear: v.shear, moment: v.moment, a: v.a, b: v.b, ...boltCheck(v, b.d, b.pitch, proofStress(cls, b.d)) };
    });
  }

  /** The connectors' results of the shown pass: the force and moment each passes on, and how far a spring gave. */
  private connRows() {
    const r = this.res, last = r?.passes.at(-1);
    if (!r?.conns || !last?.connectors || last.connectors.length !== r.conns.length) return [];
    return r.conns.map((c, i) => {
      const v = last.connectors![i];
      return { id: c.id, name: c.name, spring: c.spring, force: Math.hypot(v.force[0], v.force[1], v.force[2]), moment: Math.hypot(v.moment[0], v.moment[1], v.moment[2]), stretch: Math.hypot(v.stretch[0], v.stretch[1], v.stretch[2]), f: v.force };
    });
  }

  private connTableHtml(): string {
    const rows = this.connRows();
    if (!rows.length) return "";
    return `<h5 class="sim-sub">${esc(t("Connectors"))}</h5><table class="sim-passes sim-bolttable sim-conntable"><thead><tr><th>${esc(t("Connector"))}</th><th>${esc(t("Force"))}, N</th><th>${esc(t("Moment"))}, N·m</th><th title="${esc(t("How far the spring gave"))}">mm</th></tr></thead><tbody>`
      + rows.map(x => `<tr data-conn="${esc(x.id)}" title="X ${sig(x.f[0])}, Y ${sig(x.f[1])}, Z ${sig(x.f[2])} N"><td translate="no">${esc(x.name)}</td><td data-v="kforce">${sig(x.force)}</td><td data-v="kmoment">${sig(x.moment * 1e-3)}</td><td data-v="kstretch">${x.spring ? sig(x.stretch) : "–"}</td></tr>`).join("")
      + `</tbody></table>`;
  }

  /** The welds' results of the shown pass: what each carries, and the stress on its throat. */
  private weldRows() {
    const r = this.res, last = r?.passes.at(-1), st = this.study();
    if (!r?.welds || !last?.welds || last.welds.length !== r.welds.length) return [];
    return r.welds.map((w, i) => {
      const v = last.welds![i], sw = st?.welds?.find(x => x.id === w.id), a = sw?.throat ?? DEFAULT_THROAT;
      const spot = v.spots !== undefined || sw?.on === "points", dia = sw?.dia ?? DEFAULT_SPOT;
      return { id: w.id, name: w.name, throat: a, length: v.length, force: Math.hypot(v.force[0], v.force[1], v.force[2]), peak: v.peak, mean: v.mean, stress: spot ? v.peak / (Math.PI * dia * dia / 4) : v.peak / a, at: v.at, spot, spots: v.spots ?? 0, dia };
    });
  }

  private weldTableHtml(): string {
    const every = this.weldRows(), rows = every.filter(x => !x.spot), spots = every.filter(x => x.spot);
    if (!every.length) return "";
    const spotHtml = spots.length ? `<h5 class="sim-sub">${esc(t("Spot welds"))}</h5><table class="sim-passes sim-bolttable sim-spottable"><thead><tr><th>${esc(t(SPOT_LABEL))}</th><th>${esc(t("Spots"))}</th><th title="${esc(t("Largest force of one spot"))}">N</th><th title="${esc(t("Largest force of one spot over its area"))}">MPa</th></tr></thead><tbody>`
      + spots.map(x => `<tr data-weld="${esc(x.id)}" title="${esc(`${t("Diameter")}: ${trim(x.dia)} mm. ${t("Force")}: ${sig(x.force)} N. ${t("Mean")}: ${sig(x.mean)} N`)}"><td translate="no">${esc(x.name)}</td><td data-v="scount">${x.spots}</td><td data-v="speak">${sig(x.peak)}</td><td data-v="sstress">${sig(x.stress)}</td></tr>`).join("")
      + `</tbody></table><p class="sim-note muted" data-v="spotnote">${esc(t(SPOT_RESULT_NOTE))}</p>` : "";
    if (!rows.length) return spotHtml;
    return spotHtml + `<h5 class="sim-sub">${esc(t("Welds"))}</h5><table class="sim-passes sim-bolttable sim-weldtable"><thead><tr><th>${esc(t("Weld"))}</th><th>${esc(t("Force"))}, N</th><th title="${esc(t("Largest force per length"))}">N/mm</th><th title="${esc(t("Largest force per length over the throat"))}">MPa</th></tr></thead><tbody>`
      + rows.map(x => `<tr data-weld="${esc(x.id)}" title="${esc(`${t("Length")}: ${sig(x.length)} mm. ${t("Throat")}: ${trim(x.throat)} mm. ${t("Mean")}: ${sig(x.mean)} N/mm`)}"><td translate="no">${esc(x.name)}</td><td data-v="wforce">${sig(x.force)}</td><td data-v="wpeak">${sig(x.peak)}</td><td data-v="wstress">${sig(x.stress)}</td></tr>`).join("")
      + `</tbody></table><p class="sim-note muted" data-v="weldnote">${esc(t(WELD_RESULT_NOTE))}</p>`;
  }

  private boltTableHtml(): string {
    const rows = this.boltRows();
    if (!rows.length) return "";
    return `<h5 class="sim-sub">${esc(t("Bolts"))}</h5><table class="sim-passes sim-bolttable"><thead><tr><th>${esc(t("Bolt"))}</th><th>${esc(t("Tension"))}, N</th><th>${esc(t("Shear"))}, N</th><th title="${esc(t("Safety factor against the proof stress of the property class"))}">${esc(t("SF"))}</th></tr></thead><tbody>`
      + rows.map(x => `<tr data-bolt="${esc(x.id)}" class="${x.sf < 1 ? "bad" : ""}" title="${esc(`${t("Bending moment")}: ${sig(x.moment * 1e-3)} N·m. ${t("Stress")}: ${sig(x.eq)} MPa. ${t("Class")} ${x.cls}`)}"><td translate="no">${esc(x.name)}</td><td data-v="baxial">${sig(x.axial)}</td><td data-v="bshear">${sig(x.shear)}</td><td data-v="bsf">${isFinite(x.sf) ? sig(x.sf) : "–"}</td></tr>`).join("")
      + `</tbody></table><p class="sim-note muted" data-v="boltnote2">${esc(t(BOLT_NOTE))}</p>`;
  }

  /** The material a component is analysed with in this study: a picked one, or (No material) its part's again. */
  private async pickCompMat(id: string) {
    const st = this.study();
    if (!st || this.running) return;
    const got = await pickMaterial({ current: st.comps?.[id]?.material ?? null, allowNone: true });
    if (!got) return;
    const ref = got.material ? toRef(got.material) : null;
    this.host.change(t("Component material"), d => {
      const s = d.studies?.find(x => x.id === st.id);
      if (!s) return;
      const c = { ...(s.comps?.[id] ?? {}) };
      if (ref) c.material = ref; else delete c.material;
      this.setComp(s, id, c);
    });
    if (!ref) toast(t("The component is analysed with its part's material again."), "info");
  }

  /** A thermal study of an assembly: which component is the printed circuit board, picked once above the components. */
  private boardPickHtml(st: Study, list: { id: string; name: string }[], dis: string): string {
    const boards = list.filter(c => st.comps?.[c.id]?.board), cur = boards[0]?.id ?? "";
    const opts = [`<option value=""${cur ? "" : " selected"}>${esc(t("None"))}</option>`]
      .concat(list.map(c => `<option value="${esc(c.id)}" translate="no"${c.id === cur ? " selected" : ""}${st.comps?.[c.id]?.off ? " disabled" : ""}>${esc(c.name)}${st.comps?.[c.id]?.off ? ` ${esc(t("(left out of the study)"))}` : ""}</option>`));
    return `<div class="sim-boardpick"><label>${esc(t("Circuit board"))} <select data-k="boardpick" aria-describedby="sim-boardnote" title="${esc(t("The component that is the printed circuit board. Its heat spreads through the copper layers you give under its name: far better along the board than through it. The other components conduct by their materials."))}"${dis}>${opts.join("")}</select></label>`
      + (boards.length > 1 ? `<span class="muted">${esc(t("Also boards: {names}", { names: boards.slice(1).map(b => b.name).join(", ") }))}</span>` : "")
      + `<p class="sim-note muted" id="sim-boardnote">${esc(cur ? t("Found by itself. Set its layers below, or pick another if this one is wrong.") : t("No circuit board found. Pick it here if the assembly has one: its copper then carries the heat along it."))}</p></div>`;
  }

  /** Makes `id` the study's circuit board ("" = none): every other component goes back to an ordinary part. */
  private pickBoard(id: string) {
    const st = this.study();
    if (!st || this.running) return;
    const was = Object.entries(st.comps ?? {}).filter(([k, c]) => c.board && k !== id).map(([k]) => k);
    if (!was.length && (!id || st.comps?.[id]?.board)) return;
    const thick = id && !st.comps?.[id]?.board ? this.compThickness(id) : null, map = was.some(k => st.comps?.[k]?.board?.map);
    this.host.change(t("Circuit board"), d => {
      const s = d.studies?.find(x => x.id === st.id);
      if (!s) return;
      for (const k of was) { const c = { ...(s.comps?.[k] ?? {}) }; delete c.board; this.setComp(s, k, c); }
      if (id && !s.comps?.[id]?.board) this.setComp(s, id, { ...(s.comps?.[id] ?? {}), board: { ...DEFAULT_STACK, ...(thick ? { t: thick } : {}) } });
    });
    if (was.length) toast(t("{name} is an ordinary part again: its copper layers{map} are dropped. Undo (Ctrl+Z) brings them back.", { name: was.map(k => this.host.comps().find(x => x.id === k)?.name ?? k).join(", "), map: map ? t(" and Gerber copper map") : "" }), "info");
    if (id && !thick && !st.comps?.[id]?.board) toast(t("The component is not a flat plate square to an axis: it is analysed with the board's in-plane conductivity in every direction."), "info");
  }

  /** The components marked as circuit boards in the active thermal study of an assembly (Gerber drops go to them). */
  boardComps(): string[] {
    const st = this.study();
    if (!st || st.kind !== "thermal" || !this.host.asm()) return [];
    return Object.entries(st.comps ?? {}).filter(([, c]) => c.board).map(([id]) => id);
  }

  /** A board's copper from its Gerber set (FR-TBRD-020): the button to read one, or the map with what it holds. */
  private boardMapHtml(id: string, bd: BoardStack & { map?: CopperMap }, off: string): string {
    const m = bd.map;
    if (!m) return `<span class="sim-bmap"><button class="btn small" data-a="bgerber" data-c="${esc(id)}" title="${esc(t("Read the board's Gerber files: the conductivity then follows its copper and plated holes cell by cell"))}"${off}>${esc(t("From Gerber files…"))}</button></span>`;
    const layers = m.labels.map((l, i) => `${esc(layerLabel(l))} ${Math.round(m.means[i] * 100)} %`).join(", ");
    return `<span class="sim-bmap on"><img data-v="bmap" alt="${esc(t("Copper map"))}" src="${this.mapImage(m)}" />`
      + `<span class="muted" data-v="bmapinfo"><span translate="no">${esc(m.name)}</span>: ${layers}; ${esc(t("{n} plated holes", { n: m.holes }))}; ${esc(t("cells of {s} mm", { s: sig(m.cell) }))}</span>`
      + `<button class="btn small" data-a="bgerber" data-c="${esc(id)}"${off}>${esc(t("Other Gerber files…"))}</button><button class="btn small" data-a="bgerberclear" data-c="${esc(id)}"${off}>${esc(t("Even copper"))}</button></span>`;
  }

  private mapImages = new WeakMap<CopperMap, string>();
  /** A copper map as a picture (cached per map). */
  private mapImage(m: CopperMap): string {
    let u = this.mapImages.get(m);
    if (u) return u;
    const p = mapPicture(m), cv = document.createElement("canvas");
    cv.width = p.w; cv.height = p.h;
    cv.getContext("2d")!.putImageData(new ImageData(p.rgba, p.w, p.h), 0, 0);
    u = cv.toDataURL("image/png");
    this.mapImages.set(m, u);
    return u;
  }

  /** Reads Gerber files picked by the user into the board's copper map. */
  private pickGerber(id: string) {
    askFiles({ multiple: true }, async files => {
      await this.readGerber(id, await Promise.all(files.map(async f => ({ name: f.name, data: await f.arrayBuffer() }))));
    });
  }

  /** The board's copper map from Gerber files (or zips of them); `null` = even copper again. */
  async readGerber(id: string, files: { name: string; data: ArrayBuffer }[] | null): Promise<boolean> {
    const st = this.study();
    if (!st || this.running) return false;
    let map: CopperMap | null = null;
    if (files) {
      try { map = await copperFromGerber(files, gerberName(files.map(f => f.name))); }
      catch (err) { toast(String((err as Error).message).startsWith("E-TH-GERBER") ? t("These files hold no copper layer: pick the board's Gerber files or a zip of them.") : t("The Gerber files could not be read: {e}", { e: (err as Error).message }), "warn"); return false; }
    }
    this.host.change(map ? t("Copper from Gerber") : t("Even copper"), d => {
      const s = d.studies?.find(x => x.id === st.id), b = s?.comps?.[id]?.board;
      if (!s || !b) return;
      const nb = { ...b };
      if (map) { nb.map = map; nb.layers = map.labels.length; } else delete nb.map;
      this.setComp(s, id, { ...s.comps![id], board: nb });
    });
    if (map) toast(t("Copper read from {n} layers: the board's conductivity now follows its copper.", { n: map.labels.length }), "info");
    return true;
  }

  /** The component of the shown assembly that looks like its printed circuit board (`boardComponent`), or null. */
  private foundBoard(): string | null {
    const m = this.host.model() as AsmModel | null, list = this.host.comps();
    if (!m?.names || !list.length) return null;
    const g = m.geometry, pa = g.getAttribute("position"), idx = g.getIndex()?.array ?? null, tris = new Map<string, number[]>();
    m.faces.forEach((f, i) => {
      const id = compOf(m.names[i] ?? ""), out = tris.get(id) ?? [];
      tris.set(id, out);
      for (let q = 3 * f.triStart; q < 3 * (f.triStart + f.triCount); q++) { const v = idx ? idx[q] : q; out.push(pa.getX(v), pa.getY(v), pa.getZ(v)); }
    });
    const i = boardComponent(list.map(c => ({ name: c.name, material: c.material, k: c.k, tris: tris.get(c.id) ?? [] })));
    return i >= 0 ? list[i].id : null;
  }

  /** The thickness of a component that is a flat plate square to an axis, mm, from the shown model. */
  private compThickness(id: string): number | null {
    const m = this.host.model() as AsmModel | null;
    if (!m?.names) return null;
    const g = m.geometry, pa = g.getAttribute("position"), idx = g.getIndex()?.array ?? null, tris: number[] = [];
    m.faces.forEach((f, i) => {
      if (compOf(m.names[i] ?? "") !== id) return;
      for (let q = 3 * f.triStart; q < 3 * (f.triStart + f.triCount); q++) { const v = idx ? idx[q] : q; tris.push(pa.getX(v), pa.getY(v), pa.getZ(v)); }
    });
    const pl = plateAxis(tris);
    return pl ? Math.round(pl.t * 1000) / 1000 : null;
  }

  private setBoard(id: string, key: keyof BoardStack, v: number) {
    const st = this.study();
    if (!st) return;
    this.host.change(t("Board copper"), d => {
      const s = d.studies?.find(x => x.id === st.id), b = s?.comps?.[id]?.board;
      if (!s || !b) return;
      this.setComp(s, id, { ...s.comps![id], board: { ...b, [key]: v } });
    });
  }

  /** Makes a component rigid in this study, or elastic again. */
  private toggleRigid(id: string) {
    const st = this.study();
    if (!st || this.running) return;
    const on = !st.comps?.[id]?.rigid;
    this.host.change(on ? t("Rigid component") : t("Elastic component"), d => {
      const s = d.studies?.find(x => x.id === st.id);
      if (!s) return;
      const c = { ...(s.comps?.[id] ?? {}) };
      if (on) c.rigid = true; else delete c.rigid;
      this.setComp(s, id, c);
    });
  }

  private setComp(s: Study, id: string, c: StudyComp) {
    const all = { ...(s.comps ?? {}) };
    if (c.off || c.material || c.rigid || c.board) all[id] = c; else delete all[id];
    if (Object.keys(all).length) s.comps = all; else delete s.comps;
  }

  /** An assembly study: how its components are joined, and after a solve the pairs found touching. */
  private linksHtml(st: Study): string {
    const res = this.res && !this.stale() ? this.res : null, comps = res?.comps ?? [], found = res?.passes.at(-1)?.contacts ?? [];
    const pre = this.freshFound(st);
    const key = pairKey;
    const typed = new Map((st.links ?? []).filter(l => !THERMAL_LINK_TYPES.has(l.type)).map(l => [key(l.a, l.b), l.type]));
    const glue = new Map((st.links ?? []).filter(l => l.type === "adhesive").map(l => [key(l.a, l.b), l]));
    const fric = new Map((st.links ?? []).filter(l => l.type === "contact").map(l => [key(l.a, l.b), l.mu ?? 0]));
    const names = new Map([...(pre?.comps ?? []), ...comps].map(c => [c.key, c.name]));
    type Row = { a: string; b: string; area: number | null; gap?: number; force?: number[]; moment?: number[]; closed?: number; opening?: number; pressure?: number; mu?: number; stick?: number; slip?: number };
    // what was found before the solve (with its gaps), then what the solve joined, then pairs only typed
    const rows: Row[] = (pre?.list ?? []).map(c => ({ a: pre!.comps[c.a]?.key ?? "", b: pre!.comps[c.b]?.key ?? "", area: c.area, gap: c.gap })).filter(r => r.a && r.b);
    const at = new Map(rows.map(r => [key(r.a, r.b), r]));
    for (const c of found) {
      const a = comps[c.a]?.key ?? "", b = comps[c.b]?.key ?? "";
      if (!a || !b) continue;
      const r = at.get(key(a, b));
      // the solver's own row: its components in its order, since the force is what its first passes to its second
      const got = c.type === "contact" ? { closed: c.closed ?? 0, opening: c.opening ?? 0, pressure: c.pressure ?? 0, ...(c.mu ? { mu: c.mu, stick: c.stick ?? 0, slip: c.slip ?? 0 } : {}) } : {};
      if (r) { r.a = a; r.b = b; r.area = c.area; r.force = c.force; r.moment = c.moment; Object.assign(r, got); }
      else { const n: Row = { a, b, area: c.area, force: c.force, moment: c.moment, ...got }; rows.push(n); at.set(key(a, b), n); }
    }
    const mag = (v: number[]) => Math.hypot(v[0], v[1], v[2]), forces = rows.some(r => r.force), gaps = rows.some(r => r.gap != null);
    for (const l of st.links ?? []) if (!THERMAL_LINK_TYPES.has(l.type) && !at.has(key(l.a, l.b))) rows.push({ a: l.a, b: l.b, area: null });
    const all = rows.length, fl = this.linkFilter;
    const used = [...new Set(rows.flatMap(r => [r.a, r.b]))];
    if (fl.comp && !used.includes(fl.comp)) fl.comp = "";
    const shown = rows.filter(r => (!fl.comp || r.a === fl.comp || r.b === fl.comp) && (!fl.type || (typed.get(key(r.a, r.b)) ?? "bonded") === fl.type));
    const f = UNITS[units.current].f;
    const opt = (v: string, label: string, cur: string) => `<option value="${v}"${v === cur ? " selected" : ""}>${esc(t(label))}</option>`;
    let html = `<div class="sim-sec sim-links"><h4>${esc(t("Connections"))}</h4>`
      + `<p class="sim-note muted">${esc(t("Components that touch, or come within the gap, are joined."))}</p>`
      + `<label class="sim-kv2">${esc(t("Gap tolerance"))} <input type="number" data-k="gap" min="0" step="0.05" value="${sig((st.settings.gap ?? DEFAULT_GAP) * f)}" aria-label="${esc(t("Gap tolerance"))}" /> ${esc(units.current)}</label>`
      + `<button class="btn small sim-find" data-a="findlinks"${this.finding || this.running ? " disabled" : ""}>${esc(this.finding ? t("Finding the connections…") : t("Find connections"))}</button>`;
    if (all >= 4) html += `<div class="sim-lfilter"><select data-k="cfilter" aria-label="${esc(t("Component"))}"><option value="">${esc(t("All components"))}</option>${used.map(k => `<option value="${esc(k)}"${k === fl.comp ? " selected" : ""} translate="no">${esc(names.get(k) ?? k)}</option>`).join("")}</select>`
      + `<select data-k="tfilter" aria-label="${esc(t("Type"))}">${opt("", "All types", fl.type)}${opt("bonded", "Bonded", fl.type)}${opt("sliding", "Sliding", fl.type)}${opt("contact", "Contact", fl.type)}${opt("adhesive", "Adhesive", fl.type)}${opt("none", "Not joined", fl.type)}</select></div>`;
    if (all) {
      const rows = shown;
      html += `<table class="sim-contacts"><thead><tr><th>${esc(t("Components"))}</th><th>${esc(t("Area"))}, ${esc(units.current)}²${gaps ? `<br />${esc(t("Gap"))}, ${esc(units.current)}` : ""}</th>${forces ? `<th>${esc(t("Force"))}, N<br />${esc(t("Moment"))}, N·m</th>` : ""}<th>${esc(t("Type"))}</th></tr></thead><tbody>`
        + rows.map(r => {
          const cur = typed.get(key(r.a, r.b)) ?? "bonded";
          const k = key(r.a, r.b), patch = !!pre?.list.some(c => key(pre.comps[c.a]?.key ?? "", pre.comps[c.b]?.key ?? "") === k);
          return `<tr data-link="${esc(k)}"${patch ? ` data-a="link" tabindex="0"` : ""} class="${k === this.linkSel ? "sel" : ""}"><td translate="no">${esc(names.get(r.a) ?? r.a)} – ${esc(names.get(r.b) ?? r.b)}</td><td>${r.area == null ? "" : sig(r.area * f * f)}${gaps ? `<br /><span data-v="cgap">${r.gap == null ? "" : String(Number((r.gap * f).toPrecision(2)))}</span>` : ""}${r.closed != null ? `<br /><span data-v="cclosed" title="${esc(t("Largest opening {o} {u}; highest pressure {p} MPa", { o: sig(r.opening! * f), u: units.current, p: sig(r.pressure!) }))}">${esc(t("{n} touching", { n: `${Math.round(100 * r.closed / (r.area || 1))} %` }))}</span>` : ""}</td>`
            + (forces ? `<td><span data-v="cforce" title="${r.force ? `${r.force.map(x => sig(x)).join(", ")} N` : ""}">${r.force ? sig(mag(r.force)) : ""}</span><br /><span data-v="cmoment" title="${r.moment ? `${r.moment.map(x => sig(x * 1e-3)).join(", ")} N·m` : ""}">${r.moment ? sig(mag(r.moment) * 1e-3) : ""}</span></td>` : "")
            + `<td><select data-k="link" data-a="${esc(r.a)}" data-b="${esc(r.b)}" aria-label="${esc(t("Type"))}">${opt("bonded", "Bonded", cur)}${opt("sliding", "Sliding", cur)}${opt("contact", "Contact", cur)}${opt("adhesive", "Adhesive", cur)}${opt("none", "Not joined", cur)}</select></td></tr>`
            + (cur === "adhesive" ? `<tr class="sim-glue" data-glue="${esc(k)}"><td colspan="${forces ? 4 : 3}"><label title="${esc(t("Thickness of the adhesive layer"))}">${esc(t("Thickness"))} <input type="number" data-k="gluet" data-a="${esc(r.a)}" data-b="${esc(r.b)}" min="0" step="0.05" value="${trim(glue.get(k)?.t ?? DEFAULT_GLUE.t)}" /> mm</label> <label title="${esc(t("Elastic modulus of the adhesive"))}">E <input type="number" data-k="gluee" data-a="${esc(r.a)}" data-b="${esc(r.b)}" min="0" step="100" value="${trim(glue.get(k)?.E ?? DEFAULT_GLUE.E)}" /> MPa</label></td></tr>` : "")
            + (cur === "contact" ? `<tr class="sim-fric" data-fric="${esc(k)}"><td colspan="${forces ? 4 : 3}"><label title="${esc(t("Coulomb friction between the faces: 0 = they slide freely"))}">${esc(t("Friction μ"))} <input type="number" data-k="cmu" data-a="${esc(r.a)}" data-b="${esc(r.b)}" min="0" max="9.99" step="0.05" value="${trim(fric.get(k) ?? 0)}" list="sim-mu-presets" aria-describedby="sim-cmu-${esc(k)}" /></label> <span class="muted" id="sim-cmu-${esc(k)}" data-v="cmunote">${esc(t("Steel on steel: 0.15 dry, 0.08 oiled; rubber 0.6; 0 = no friction"))}</span></td></tr>` : "");
        }).join("") + `</tbody></table>`
        + (rows.some(r => (typed.get(key(r.a, r.b)) ?? "") === "contact") ? `<datalist id="sim-mu-presets"><option value="0.08"></option><option value="0.15"></option><option value="0.2"></option><option value="0.6"></option></datalist>` : "");
      if (shown.length >= 2) html += `<label class="sim-kv2">${esc(t("All shown:"))} <select data-k="linkall" aria-label="${esc(t("All shown:"))}"><option value="">${esc(t("Set type…"))}</option>${opt("bonded", "Bonded", "-")}${opt("sliding", "Sliding", "-")}${opt("contact", "Contact", "-")}${opt("adhesive", "Adhesive", "-")}${opt("none", "Not joined", "-")}</select></label>`;
      if (glue.size) html += `<p class="sim-note muted" data-v="gluenote">${esc(t(GLUE_NOTE))}</p>`;
      if ([...typed.values()].includes("contact")) html += `<p class="sim-note muted" data-v="contactnote">${esc(t(CONTACT_NOTE))} <a href="#" class="sim-helplink" data-help-topic="accuracy">${esc(t("How this was checked"))}</a></p>`;
      for (const r of rows) if (r.closed != null) html += `<p class="sim-note" data-v="contactres"><span translate="no">${esc(names.get(r.a) ?? r.a)} – ${esc(names.get(r.b) ?? r.b)}</span>: ${esc(t("{n} touching", { n: `${Math.round(100 * r.closed / (r.area || 1))} %` }))}. ${esc(t("Largest opening {o} {u}; highest pressure {p} MPa", { o: sig(r.opening! * f), u: units.current, p: sig(r.pressure!) }))}${r.mu ? ` <span data-v="cslip">${esc(t("Of the touching area {s} % stuck, {p} % slipping.", { s: Math.round(100 * (r.stick ?? 0) / ((r.stick ?? 0) + (r.slip ?? 0) || 1)), p: Math.round(100 * (r.slip ?? 0) / ((r.stick ?? 0) + (r.slip ?? 0) || 1)) }))}</span>` : ""}</p>`;
      if (res?.passes.at(-1)?.contactSettled === false) html += `<p class="sim-note sim-warn" data-v="contactunsettled">${esc(t("The contact did not settle: some places kept opening and closing. The result is the last try; read it with care."))}</p>`;
      // mates guide the defaults (FR-CON-008): a pair turning on a hinge or concentric mate is proposed as sliding
      const mates = this.host.mates(), of = (k: string) => compOf(k).split("/")[0];
      for (const r of rows) {
        if (typed.has(key(r.a, r.b))) continue;
        const mt = mates.find(x => (x.a === of(r.a) && x.b === of(r.b)) || (x.a === of(r.b) && x.b === of(r.a)));
        if (mt) html += `<p class="sim-note sim-matehint" data-v="matehint">${esc(t(mt.type === "hinge" ? "A hinge mate joins {a} and {b}." : "A concentric mate joins {a} and {b}.", { a: names.get(r.a) ?? r.a, b: names.get(r.b) ?? r.b }))} <button class="btn small" data-a="matelink" data-la="${esc(r.a)}" data-lb="${esc(r.b)}" title="${esc(t("Sliding lets the two turn and slide on each other; Bonded holds them as one piece."))}">${esc(t("Make sliding"))}</button></p>`;
      }
    if (pre?.list.length) html += `<p class="sim-note muted" data-v="cpatchnote">${esc(t("Click a row to show the contact: orange on the first component, blue on the second."))}</p>`;
      if (forces) html += `<p class="sim-note muted" data-v="cforcenote">${esc(t("Force: what the first component passes to the second. Moment: about the centre of the contact."))}</p>`;
    } else html += `<p class="sim-note muted" data-v="nolinks">${esc(res || pre ? t("No components touch.") : t("Find connections lists the pairs that touch; a solve lists them too."))}</p>`;
    return html + `</div>`;
  }

  /**
   * A thermal study of an assembly: how heat passes where the components touch (FR-TCON-001..004), and after a
   * solve the heat through each contact with the temperature step across it.
   */
  private thermalLinksHtml(st: Study): string {
    const res = this.res && !this.stale() ? this.res : null, comps = res?.comps ?? [], found = res?.passes.at(-1)?.thermal?.contacts ?? [];
    const pre = this.freshFound(st), key = pairKey, bolts = this.freshBolts(st)?.list ?? [], bolted = this.boltedPairs(bolts);
    const typed = new Map((st.links ?? []).filter(l => l.type === "none" || THERMAL_LINK_TYPES.has(l.type)).map(l => [key(l.a, l.b), l]));
    const isBolted = (a: string, b: string) => bolted.has(key(compOf(a), compOf(b)));
    const names = new Map([...(pre?.comps ?? []), ...comps].map(c => [c.key, c.name]));
    type Row = { a: string; b: string; area: number | null; heat?: number; drop?: number; still?: boolean };
    const rows: Row[] = (pre?.list ?? []).map(c => ({ a: pre!.comps[c.a]?.key ?? "", b: pre!.comps[c.b]?.key ?? "", area: c.area })).filter(r => r.a && r.b);
    const at = new Map(rows.map(r => [key(r.a, r.b), r]));
    // a pair can meet both where it touches and across still air (FR-TCON-004): its rows add up, the drop is the
    // larger heat's, and a pair that meets only through the air is marked so
    const seen = new Map<string, { big: number; touch: boolean }>();
    for (const c of found) {
      const a = comps[c.a]?.key ?? "", b = comps[c.b]?.key ?? "";
      if (!a || !b) continue;
      const k = key(a, b), r = at.get(k), s = seen.get(k), air = c.type === "air";
      if (!r || !s) {
        const n: Row = r ?? { a, b, area: null };
        n.a = a; n.b = b; n.area = c.area; n.heat = c.heat; n.drop = c.ta - c.tb; n.still = air;
        if (!r) { rows.push(n); at.set(k, n); }
        seen.set(k, { big: Math.abs(c.heat), touch: !air });
        continue;
      }
      const sg = r.a === a ? 1 : -1;
      r.area = (r.area ?? 0) + c.area; r.heat = (r.heat ?? 0) + sg * c.heat;
      if (Math.abs(c.heat) > s.big) { s.big = Math.abs(c.heat); r.drop = sg * (c.ta - c.tb); }
      s.touch ||= !air; r.still = !s.touch;
    }
    for (const l of typed.values()) if (!at.has(key(l.a, l.b))) rows.push({ a: l.a, b: l.b, area: null });
    const heats = rows.some(r => r.heat != null), f = UNITS[units.current].f, dis = this.running ? " disabled" : "";
    const opt = (v: string, label: string, cur: string) => `<option value="${v}"${v === cur ? " selected" : ""}>${esc(t(label))}</option>`;
    const padOpts = (pt: number, pk: number) => { const i = padEntry(pt, pk);
      return `<option value=""${i < 0 ? " selected" : ""}>${esc(t("Typed values"))}</option>` + PAD_LIBRARY.map((p, j) => `<option value="${j}"${j === i ? " selected" : ""}>${esc(t(p.name))}</option>`).join(""); };
    let html = `<div class="sim-sec sim-links sim-tlinks"><h4>${esc(t("Connections"))}</h4>`
      + `<p class="sim-note muted">${esc(t("Components that touch, or come within the gap, pass heat to each other. A contact is perfect unless a pad, a contact resistance, an air gap or no contact is set for it."))}</p>`
      + `<label class="sim-kv2">${esc(t("Gap tolerance"))} <input type="number" data-k="gap" min="0" step="0.05" value="${sig((st.settings.gap ?? DEFAULT_GAP) * f)}" aria-label="${esc(t("Gap tolerance"))}" /> ${esc(units.current)}</label>`
      + `<label class="sim-kv2" title="${esc(t("Still air conducts heat between components facing each other across a gap up to this wide (a resistor lying over the board). 0 = off."))}">${esc(t("Air conducts across"))} <input type="number" data-k="airspan" min="0" step="0.5" value="${sig((st.settings.airSpan ?? DEFAULT_AIR_SPAN) * f)}" aria-label="${esc(t("Air conducts across"))}" /> ${esc(units.current)}</label>`
      + `<button class="btn small sim-find" data-a="findlinks"${this.finding || this.running ? " disabled" : ""}>${esc(this.finding ? t("Finding the connections…") : t("Find connections"))}</button>`;
    if (!rows.length) return html + `<p class="sim-note muted" data-v="nolinks">${esc(res || pre ? t("No components touch.") : t("Find connections lists the pairs that touch; a solve lists them too."))}</p></div>`;
    html += `<table class="sim-contacts"><thead><tr><th>${esc(t("Components"))}<br />${esc(t("Area"))}, ${esc(units.current)}²</th>${heats ? `<th>${esc(t("Heat"))}, W<br />ΔT, °C</th>` : ""}<th>${esc(t("Contact"))}</th></tr></thead><tbody>`
      + rows.map(r => {
        const bt = isBolted(r.a, r.b), k = key(r.a, r.b), l = typed.get(k), cur = l?.type ?? (bt ? "bolted" : "perfect");
        const patch = !!pre?.list.some(c => key(pre.comps[c.a]?.key ?? "", pre.comps[c.b]?.key ?? "") === k);
        const ab = `data-a="${esc(r.a)}" data-b="${esc(r.b)}"`;
        return `<tr data-link="${esc(k)}"${patch ? ` data-a="link" tabindex="0"` : ""} class="${k === this.linkSel ? "sel" : ""}"><td><span translate="no">${esc(names.get(r.a) ?? r.a)} – ${esc(names.get(r.b) ?? r.b)}</span><br /><span class="muted" data-v="carea">${r.area == null ? "" : sig(r.area * f * f)}</span>${r.still ? ` <span class="muted" data-v="cstill" title="${esc(t("They do not touch: the heat crosses the still air between them"))}">${esc(t("through still air"))}</span>` : ""}</td>`
          + (heats ? `<td><span data-v="cheat">${r.heat == null ? "" : sig(Math.abs(r.heat))}</span><br /><span data-v="cdrop">${r.drop == null ? "" : pct(Math.abs(r.drop))}</span></td>` : "")
          + `<td><select data-k="tlink" ${ab} aria-label="${esc(t("Contact"))}"${dis}>${opt("perfect", "Perfect", cur)}${bt ? opt("bolted", "Bolted joint", cur) : ""}${opt("pad", "Pad or paste", cur)}${opt("resist", "Contact resistance", cur)}${opt("air", "Air gap", cur)}${opt("none", "No contact", cur)}</select></td></tr>`
          + (cur === "pad" ? `<tr class="sim-glue" data-tpad="${esc(k)}"><td colspan="${heats ? 3 : 2}"><label>${esc(t("Material"))} <select data-k="padlib" ${ab}${dis}>${padOpts(l?.t ?? DEFAULT_PAD.t, l?.k ?? DEFAULT_PAD.k)}</select></label> <label title="${esc(t("Thickness of the pad or paste layer"))}">${esc(t("Thickness"))} <input type="number" data-k="padt" ${ab} min="0" step="0.05" value="${trim(l?.t ?? DEFAULT_PAD.t)}"${dis} /> mm</label> <label title="${esc(t("Thermal conductivity of the pad or paste"))}">k <input type="number" data-k="padk" ${ab} min="0" step="0.5" value="${trim(l?.k ?? DEFAULT_PAD.k)}"${dis} /> W/(m·K)</label></td></tr>` : "")
          + (cur === "air" ? `<tr class="sim-glue" data-tair="${esc(k)}"><td colspan="${heats ? 3 : 2}"><label title="${esc(t("Thickness of the air layer between the two faces"))}">${esc(t("Air layer"))} <input type="number" data-k="airt" ${ab} min="0.01" step="0.05" value="${trim(l?.t ?? DEFAULT_AIR_GAP)}"${dis} /> mm</label></td></tr>` : "")
          + (cur === "resist" || cur === "bolted" ? `<tr class="sim-glue" data-tres="${esc(k)}"><td colspan="${heats ? 3 : 2}"><label title="${esc(t("Heat passed per area and per degree of difference between the two surfaces"))}">${esc(t("Contact conductance"))} <input type="number" data-k="tcch" ${ab} min="0" step="500" value="${trim(l?.h ?? (cur === "bolted" ? BOLTED_TCC : DEFAULT_TCC))}"${dis} /> W/(m²·K)</label></td></tr>` : "");
      }).join("") + `</tbody></table>`;
    if (rows.some(r => typed.get(key(r.a, r.b))?.type === "air")) html += `<p class="sim-note muted" data-v="airnote">${esc(t("An air gap conducts only through the air (no convection or radiation across it), with air's conductivity at the joint's mean temperature."))}</p>`;
    if (rows.some(r => isBolted(r.a, r.b))) html += `<p class="sim-note muted" data-v="boltnote">${esc(t("A pair a toolbox bolt clamps is a bolted joint: it passes heat by a contact conductance of {h} W/(m²·K) unless you set another.", { h: String(BOLTED_TCC) }))}</p>`;
    if (heats) html += `<p class="sim-note muted" data-v="cheatnote">${esc(t("Heat: what passes through the contact. ΔT: the temperature difference between its two sides."))}</p>`;
    if (pre?.list.length) html += `<p class="sim-note muted" data-v="cpatchnote">${esc(t("Click a row to show the contact: orange on the first component, blue on the second."))}</p>`;
    return html + `</div>`;
  }

  /** A thermal study's results by component: its temperatures and the heat made in it. */
  /** Temperature limits of the components a board's package gives one (FR-TBRD-022), by component id. */
  private compLimits(): Map<string, number> {
    const out = new Map<string, number>(), st = this.study(), off = new Set(st?.suppressed ?? []);
    for (const l of st?.loads ?? []) if (l.type === "pkgheat" && !off.has(l.id)) for (const x of l.parts ?? []) if (x.limit !== undefined) for (const c of x.comps) out.set(c, x.limit);
    return out;
  }

  /**
   * Each package part's temperature in the solve (FR-TBRD-021): its bodies' maximum, or for a junction part its case
   * maximum plus p × Rjc (the case alone, marked, without an Rjc). Empty without a package heat load.
   */
  private partTempRows(r: Results | null = this.res && !this.stale() ? this.res : null, st: Study | null = this.study()): PartTemp[] {
    const last = r?.passes.at(-1), rows = last?.thermal?.comps, off = new Set(st?.suppressed ?? []);
    const l = st?.loads.find(x => x.type === "pkgheat" && !off.has(x.id));
    if (!r?.comps || !rows || !l?.parts?.length) return [];
    const max = new Map<string, number>();
    r.comps.forEach((c, d) => { const id = compOf(c.key), m = rows[d]?.max; if (m !== undefined && Number.isFinite(m)) max.set(id, Math.max(max.get(id) ?? -Infinity, m)); });
    const env = !!r.env && r.passes === r.env;
    // heat bodies named inside a part of several bodies (a die): their hottest point
    const dieOf = (x: PackageHeat) => {
      if (!x.junction || !x.bodies?.length) return undefined;
      const want = new Set(x.bodies.map(sameName));
      let m = -Infinity;
      r.comps!.forEach((c, d) => { const v = rows[d]?.max; if (v !== undefined && Number.isFinite(v) && x.comps.includes(compOf(c.key)) && c.body?.some(n => want.has(sameName(n)))) m = Math.max(m, v); });
      return Number.isFinite(m) ? m : undefined;
    };
    return partTemps(l.parts.filter(x => x.comps.length && (x.p >= PACKAGE_MIN_POWER || x.limit !== undefined)).map(x => { const die = dieOf(x); return { ...x, ...(die !== undefined ? { die } : {}), ...(env ? { off: true } : {}) }; }), c => max.get(c));
  }

  private partTempsHtml(): string {
    const rows = this.partTempRows();
    if (!rows.length) return "";
    const kind = (x: PartTemp) => x.kind === "junction" ? t("Junction") : x.kind === "case" ? t("Case") : t("Body");
    const lim = rows.some(x => x.limit !== undefined), life = rows.some(x => x.life !== undefined);
    return `<h5 class="sim-sub">${esc(t("Part temperatures"))}</h5>`
      + `<table class="sim-comptable sim-ptemps"><thead><tr><th>${esc(t("Part"))}</th><th>°C</th><th title="${esc(t("What the temperature is of"))}">${esc(t("Kind"))}</th>${lim ? `<th title="${esc(t("Temperature limit from the package"))}">${esc(t("Limit"))}, °C</th>` : ""}${life ? `<th title="${esc(t("Electrolytic life by the 10 °C rule: the rated life doubles for every 10 °C under the limit"))}">${esc(t("Life"))}, h</th>` : ""}</tr></thead><tbody>`
      + rows.map(x => `<tr data-ptemp="${esc(x.name)}" class="${x.over ? "bad" : x.life !== undefined && x.life < DEFAULT_LIMITS.life ? "warn" : ""}"${x.die ? ` title="${esc(t("Hottest point of the bodies the heat is made in; the whole part peaks at {c} °C", { c: sig(x.body) }))}"` : x.kind === "junction" ? ` title="${esc(t("Case {c} °C + power × Rjc", { c: sig(x.body) }))}"` : ""}><td translate="no">${esc(x.name)}</td><td data-v="pttemp">${sig(x.t)}</td><td data-v="ptkind"${x.caseOnly ? ` title="${esc(t("The package gives a junction temperature, but no Rjc is known: this is the case only."))}"` : ""}>${esc(kind(x))}${x.caseOnly ? "*" : ""}</td>${lim ? `<td data-v="ptlimit">${x.limit === undefined ? "" : sig(x.limit)}</td>` : ""}${life ? `<td data-v="ptlife">${x.life === undefined ? "" : hours(x.life)}</td>` : ""}</tr>`).join("") + `</tbody></table>`
      + (rows.some(x => !x.over && x.life !== undefined && x.life < DEFAULT_LIMITS.life) ? `<p class="sim-note" data-v="lifenote">${esc(t("Electrolytics expected to last under {h} h are marked.", { h: hours(DEFAULT_LIMITS.life) }))}</p>` : "")
      + (rows.some(x => x.caseOnly) ? `<p class="sim-note muted" data-v="ptnote">${esc(t("* Case temperature only: type the part's Rjc (junction to case, K/W) in the Parts table of the package heat load to get its junction temperature."))}</p>` : "");
  }

  /**
   * Where each package part's heat went in the solve (FR-TBRD-003): conducted into the board, off its own surface
   * into the air, and elsewhere (a heatsink, other parts, the chassis share left out), beside the package's split.
   */
  private heatPaths(r: Results | null = this.res && !this.stale() ? this.res : null) {
    const last = r?.passes.at(-1), rows = last?.thermal?.comps, st = this.study(), off = new Set(st?.suppressed ?? []);
    const l = st?.loads.find(x => x.type === "pkgheat" && !off.has(x.id));
    // a warm-up has no steady heat flows to split (its component rows give temperatures only)
    if (!r?.comps || !rows || !l || (r.env && r.passes === r.env) || last?.transient) return [];
    // an export that carries only the heat names no board: the study's board component is the one (FR-TBRD-003)
    const bid = l.board ?? Object.entries(st?.comps ?? {}).find(([, c]) => c.board)?.[0];
    const board = bid ? r.comps.findIndex(c => compOf(c.key) === bid) : -1, contacts = last!.thermal!.contacts ?? [];
    if (board < 0) return [];
    const out: { name: string; p: number; board: number; air: number; chassis: number; sink: number; sinkPut: number; other: number; pkg: { board: number; air: number; sink: number } | null }[] = [];
    for (const x of l.parts ?? []) {
      if (x.off || !(x.p >= PACKAGE_MIN_POWER) || !x.comps.length) continue;
      const comps = new Set(x.comps), doms = new Set<number>();
      r.comps.forEach((c, d) => { if (d !== board && comps.has(compOf(c.key))) doms.add(d); });
      if (!doms.size) continue;
      let own = 0, air = 0, toBoard = 0;
      for (const d of doms) { own += rows[d]?.power ?? 0; air += rows[d]?.out ?? 0; }
      for (const c of contacts) { if (doms.has(c.a) && c.b === board) toBoard += c.heat; else if (doms.has(c.b) && c.a === board) toBoard -= c.heat; }
      const chassis = keepsSplit(l) && x.path === "chassis" ? Math.min(x.p, Math.max(0, x.sink ?? 0)) : 0;
      // into a heatsink: the share put there, less what came back from it into the part (net, through their contact)
      const hs = keepsSplit(l) ? r.heatsinks?.[x.id] : undefined, hd = hs ? r.comps.findIndex(c => compOf(c.key) === hs.comp) : -1;
      let sink = hs ? Math.min(x.p, hs.w) : 0;
      if (hd >= 0) for (const c of contacts) { if (doms.has(c.a) && c.b === hd) sink += c.heat; else if (doms.has(c.b) && c.a === hd) sink -= c.heat; }
      const direct = keepsSplit(l) ? Math.max(0, x.p - own - chassis - (hs ? Math.min(x.p, hs.w) : 0)) : 0;
      const b = toBoard + direct, pkg = x.board !== undefined || x.sink !== undefined ? { board: x.board ?? 0, sink: x.sink ?? 0, air: Math.max(0, x.p - (x.board ?? 0) - (x.sink ?? 0)) } : null;
      out.push({ name: x.name, p: x.p, board: b, air, chassis, sink, sinkPut: hs ? Math.min(x.p, hs.w) : 0, other: x.p - b - air - chassis - sink, pkg });
    }
    return out;
  }

  private heatPathsHtml(): string {
    const rows = this.heatPaths();
    if (!rows.length) return "";
    const share = (v: number, p: number) => `${Math.round((100 * v) / p)}`;
    const st = this.study(), off = new Set(st?.suppressed ?? []);
    const chassis = rows.reduce((a, x) => a + x.chassis, 0), walls = (st?.supports ?? []).some(x => x.type === "chassis" && !off.has(x.id) && x.faces.length);
    const cCol = chassis > 0, hCol = rows.some(x => x.sinkPut > 0);
    return `<h5 class="sim-sub">${esc(t("Heat paths"))}</h5>`
      + `<table class="sim-comptable sim-paths"><thead><tr><th>${esc(t("Part"))}</th><th title="${esc(t("Heat made in the part"))}">W</th><th title="${esc(t("Conducted into the board"))}">${esc(t("Board"))}<br />%</th><th title="${esc(t("Off the part's own surface: convection, radiation, or a heatsink resistance on it"))}">${esc(t("Surface"))}<br />%</th>${hCol ? `<th title="${esc(t("Into the heatsink: the package's heatsink share, put into it where the part touches it, less what flows back into the part"))}">${esc(t("Heatsink"))}<br />%</th>` : ""}${cCol ? `<th title="${esc(t("The package's chassis share, put on the chassis walls"))}">${esc(t("Chassis"))}<br />%</th>` : ""}<th title="${esc(t("Into a heatsink, other parts or the chassis"))}">${esc(t("Other"))}<br />%</th></tr></thead><tbody>`
      + rows.map(x => `<tr data-path="${esc(x.name)}"${x.pkg ? ` title="${esc(t("The package's split: board {b} %, air {a} %, heatsink or chassis {s} %", { b: share(x.pkg.board, x.p), a: share(x.pkg.air, x.p), s: share(x.pkg.sink, x.p) }))}"` : ""}><td translate="no">${esc(x.name)}</td><td>${sig(x.p)}</td><td data-v="pboard"${x.board < 0 ? ` title="${esc(t("It takes heat in from the board"))}"` : ""}>${share(x.board, x.p).replace("-", "−")}</td><td data-v="pair">${share(x.air, x.p)}</td>${hCol ? `<td data-v="psink">${share(Math.max(0, x.sink), x.p)}</td>` : ""}${cCol ? `<td data-v="pchassis">${share(x.chassis, x.p)}</td>` : ""}<td data-v="pother">${share(Math.max(0, x.other), x.p)}</td></tr>`).join("") + `</tbody></table>`
      + `<p class="sim-note muted" data-v="pathnote">${esc(t((st?.loads ?? []).some(l => l.type === "pkgheat" && !off.has(l.id) && keepsSplit(l)) ? "The package's split is kept: its board shares enter the board under each part as fixed powers." : "All the heat is made in the parts: the solve finds how much goes into the board, the air and the heatsinks."))}</p>`
      + ((st?.loads ?? []).some(l => l.type === "pkgheat" && !off.has(l.id) && l.board && (l.parts ?? []).some(x => !x.off && (x.hot?.length || x.bodies?.length)))
        ? `<p class="sim-note muted" data-v="dienote">${esc(t("A part that names the bodies its heat is made in makes all its power there; its shares are taken from its case where it meets the board or the heatsink."))}</p>` : "")
      + (hCol ? `<p class="sim-note muted" data-v="sinknote">${esc(t("The heatsink shares, {w} W, enter the heatsinks where the parts touch them.", { w: sig(rows.reduce((a, x) => a + x.sinkPut, 0)) }))}</p>` : "")
      + (cCol ? `<p class="sim-note${walls ? " muted" : ""}" data-v="chassisnote">${esc(walls ? t("The chassis shares, {w} W, enter the model on the chassis walls.", { w: sig(chassis) }) : t("The chassis shares, {w} W, leave the model: add a Chassis wall on the faces the parts are fixed to, to see how warm it gets.", { w: sig(chassis) }))}</p>` : "");
  }

  /** Box of each component on the plot mesh (min x, y, z, max x, y, z), by component id; an assembly only. */
  private compBoxes(r: Results): Map<string, number[]> {
    const out = new Map<string, number[]>(), am = this.host.model() as AsmModel | null;
    if (!am?.parts) return out;
    const vp = this.partsOfMesh(am, r.mesh), comp = am.parts.map((_p, k) => compOf(am.names[am.faceOff[k]] ?? "")), pos = r.mesh.pos;
    for (let v = 0; v < vp.length; v++) {
      if (vp[v] < 0) continue;
      const id = comp[vp[v]];
      let b = out.get(id);
      if (!b) out.set(id, b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
      for (let i = 0; i < 3; i++) { const x = pos[3 * v + i]; if (x < b[i]) b[i] = x; if (x > b[i + 3]) b[i + 3] = x; }
    }
    return out;
  }

  /**
   * Electrolytics of a board study next to a package part over 1 W (FR-TBRD-023): the capacitor, the hot part, the gap
   * between their boxes (mm) and the spread of the capacitor's surface temperature in the solve (K).
   */
  private nearHotRows(r: Results | null = this.res && !this.stale() ? this.res : null) {
    const last = r?.passes.at(-1), rows = last?.thermal?.comps, st = this.study(), off = new Set(st?.suppressed ?? []);
    const l = st?.loads.find(x => x.type === "pkgheat" && !off.has(x.id));
    if (!r?.comps || !rows || !l?.parts?.some(x => x.elyt) || (r.env && r.passes === r.env)) return [];
    const boxes = this.compBoxes(r), parts = l.parts.filter(x => !x.off || x.elyt);
    const boxOf = (comps: string[]) => {
      const bs = comps.map(c => boxes.get(c)).filter((b): b is number[] => !!b);
      return bs.length ? [0, 1, 2].map(i => Math.min(...bs.map(b => b[i]))).concat([3, 4, 5].map(i => Math.max(...bs.map(b => b[i])))) : undefined;
    };
    const near = nearHot(parts.map(x => ({ id: x.id, box: boxOf(x.comps), p: x.off ? 0 : x.p, elyt: !!x.elyt })));
    return near.map(n => {
      const cap = parts.find(x => x.id === n.cap)!, hot = parts.find(x => x.id === n.hot)!, cs = new Set(cap.comps);
      let lo = Infinity, hi = -Infinity;
      r.comps!.forEach((c, d) => { if (cs.has(compOf(c.key)) && rows[d]) { lo = Math.min(lo, rows[d].min); hi = Math.max(hi, rows[d].max); } });
      return { cap: cap.name, hot: hot.name, gap: n.gap, p: n.p, spread: hi > lo ? hi - lo : 0, max: hi };
    });
  }

  private nearHtml(r: Results) {
    const near = this.nearHotRows(r);
    if (!near.length) return "";
    return `<ul class="sim-near" data-v="tnear">${near.map(n => `<li class="sim-warn" data-near="${esc(n.cap)}">${esc(t("{name}: {gap} mm from {hot} ({p} W), {k} K across it", { name: n.cap, gap: sig(n.gap), hot: n.hot, p: sig(n.p), k: sig(n.spread) }))}</li>`).join("")}</ul>`
      + `<p class="sim-note muted" data-v="nearnote">${esc(t("Electrolytic capacitors within 10 mm of a part over 1 W: heat from that part runs across them, so their hot side ages faster than the mean says."))}</p>`;
  }

  private thermalCompsHtml(r: Results, last: PassResult): string {
    const rows = last.thermal?.comps;
    if (!r.comps || !rows || rows.length < 2) return "";
    const alone = this.aloneDom(), power = rows.some(x => x.power), limits = this.compLimits();
    const pts = this.partTempRows(r), st = this.study(), off = new Set(st?.suppressed ?? []);
    const pk = st?.loads.find(x => x.type === "pkgheat" && !off.has(x.id));
    const overComps = new Set<string>();
    for (const x of pts) if (x.over) for (const c of pk?.parts?.find(y => y.name === x.name)?.comps ?? []) overComps.add(c);
    const lim = (d: number) => limits.get(compOf(r.comps![d].key));
    const bad = (x: { max: number }, d: number) => pts.length ? overComps.has(compOf(r.comps![d].key)) : lim(d) !== undefined && x.max > lim(d)!;
    const over = pts.length ? pts.filter(x => x.over).length : rows.filter((x, d) => bad(x, d)).length;
    return `<h5 class="sim-sub">${esc(t("By component"))}</h5>`
      + (limits.size ? `<p class="${over ? "sim-warn" : "sim-note muted"}" data-v="tover">${esc(over ? t("{n} part is over its temperature limit.|{n} parts are over their temperature limits.", { n: over }) : t("Every part is within its temperature limit."))}</p>` : "")
      + this.nearHtml(r) + this.partTempsHtml()
      + `<table class="sim-comptable sim-tcomps"><thead><tr><th>${esc(t("Component"))}</th><th title="${esc(t("Highest temperature"))}">${esc(t("Max"))}, °C</th>${limits.size ? `<th title="${esc(t("Temperature limit from the package"))}">${esc(t("Limit"))}, °C</th>` : `<th title="${esc(t("Mean temperature of its surface"))}">${esc(t("Mean"))}, °C</th>`}${power ? `<th title="${esc(t("Heat made in the component"))}">${esc(t("Heat"))}, W</th>` : ""}</tr></thead><tbody>`
      + this.partRowsHtml(r, rows.map((_x, d) => d), d => rows[d]?.max ?? -Infinity,
        (d, cls) => { const x = rows[d]; return `<tr data-a="rcomp" data-rcomp="${d}" tabindex="0" class="${d === alone ? "sel" : ""}${bad(x, d) ? " bad" : ""}${cls}"><td translate="no" title="${esc(r.comps![d].name)}">${esc(r.comps![d].name)}</td><td data-v="tcmax"${x.deep ? ` data-deep="1" title="${esc(t("The hottest point is inside the body."))}"` : ""}>${sig(x.max)}</td>${limits.size ? `<td data-v="tclimit">${lim(d) === undefined ? "" : sig(lim(d)!)}</td>` : `<td>${sig(x.mean)}</td>`}${power ? `<td data-v="tcpower">${x.power ? sig(x.power) : ""}</td>` : ""}</tr>`; },
        g => { const x = rows[g.top], p = g.ds.reduce((a, d) => a + rows[d].power, 0); return `<td data-v="tcmax">${sig(x.max)}</td>${limits.size ? `<td data-v="tclimit">${lim(g.top) === undefined ? "" : sig(lim(g.top)!)}</td>` : `<td>${sig(x.mean)}</td>`}${power ? `<td data-v="tcpower">${p ? sig(p) : ""}</td>` : ""}`; },
        g => g.ds.some(d => bad(rows[d], d))) + `</tbody></table>`
      + this.heatOutHtml(r, last, alone)
      + `<p class="sim-note muted" data-v="compnote">${alone >= 0 ? `${esc(t("Showing {name} alone, on its own colour scale.", { name: r.comps[alone].name }))} <button class="btn small" data-a="rcompall">${esc(t("Show all"))}</button>` : esc(t("Click a row to show that component alone."))}</p>`;
  }

  /** Each component's neighbours by conduction: heat it passes to each, W (negative = takes in). */
  private neighbourHeat(r: Results, last: PassResult, d: number): { name: string; heat: number }[] {
    const by = new Map<number, number>();
    for (const c of last.thermal?.contacts ?? []) {
      if (c.a === d) by.set(c.b, (by.get(c.b) ?? 0) + c.heat);
      else if (c.b === d) by.set(c.a, (by.get(c.a) ?? 0) - c.heat);
    }
    return [...by].map(([o, heat]) => ({ name: r.comps?.[o]?.name ?? `#${o + 1}`, heat })).sort((a, b) => Math.abs(b.heat) - Math.abs(a.heat));
  }

  /** Where each component's heat goes (FR-TRES-005): to the air, by radiation, to fixed temperatures, to its neighbours. */
  private heatOutHtml(r: Results, last: PassResult, alone: number): string {
    const rows = last.thermal?.comps;
    if (!r.comps || !rows || rows.length < 2 || rows.some(x => x.conv === undefined)) return "";
    const tiny = 1e-4 * Math.max(1e-9, ...rows.map(x => Math.abs(x.power) + Math.abs(x.conv!) + Math.abs(x.rad!) + Math.abs(x.cond!)));
    const w = (v: number) => (Math.abs(v) < tiny ? "0" : sig(v).replace("-", "−"));
    const rad = rows.some(x => Math.abs(x.rad!) >= tiny), held = rows.some(x => Math.abs(x.held!) >= tiny);
    return `<h5 class="sim-sub">${esc(t("Where the heat goes"))}, W</h5>`
      + `<table class="sim-comptable sim-heatout"><thead><tr><th>${esc(t("Component"))}</th><th title="${esc(t("Taken away by convection from its own surface"))}">${esc(t("Air"))}</th>${rad ? `<th title="${esc(t("Radiated to the surroundings and, net, to other components"))}">${esc(t("Radiation"))}</th>` : ""}${held ? `<th title="${esc(t("Taken by fixed temperatures on its faces"))}">${esc(t("Fixed T"))}</th>` : ""}<th title="${esc(t("Conducted to the components it touches, net"))}">${esc(t("Neighbours"))}</th></tr></thead><tbody>`
      + this.partRowsHtml(r, rows.map((_x, d) => d), d => rows[d]?.max ?? -Infinity, (d, cls) => {
        const x = rows[d], nb = this.neighbourHeat(r, last, d);
        const tip = nb.map(n => t("{name}: {w} W", { name: n.name, w: w(n.heat) })).join("\n");
        return `<tr data-a="rcomp" data-rcomp="${d}" data-hout="${d}" tabindex="0" class="${d === alone ? "sel" : ""}${cls}"><td translate="no" title="${esc(r.comps![d].name)}">${esc(r.comps![d].name)}</td><td data-v="hoair">${w(x.conv!)}</td>${rad ? `<td data-v="horad">${w(x.rad!)}</td>` : ""}${held ? `<td data-v="hoheld">${w(x.held!)}</td>` : ""}<td data-v="hocond"${tip ? ` title="${esc(tip)}"` : ""}>${w(x.cond!)}</td></tr>`;
      }, g => { const sum = (k: "conv" | "rad" | "held" | "cond") => g.ds.reduce((a, d) => a + rows[d][k]!, 0); return `<td data-v="hoair">${w(sum("conv"))}</td>${rad ? `<td data-v="horad">${w(sum("rad"))}</td>` : ""}${held ? `<td data-v="hoheld">${w(sum("held"))}</td>` : ""}<td data-v="hocond">${w(sum("cond"))}</td>`; }) + `</tbody></table>`
      + `<p class="sim-note muted" data-v="houtnote">${esc(t("A component's heat leaves by these paths; a negative value is heat it takes in. Hover the Neighbours cell for each one."))}</p>`;
  }

  /** The part's material as the active study takes it: the study's own when it has one (FR-SMAT-003). */
  private matOf(doc: SimDoc | null | undefined) {
    return (!this.host.asm() && this.study()?.mats?.[""]) || doc?.material || null;
  }
  /** A body's own material in the active study: the study's, else the part document's (null: the part's material). */
  private bodyMatOf(doc: SimDoc, key: string) {
    return this.study()?.mats?.[key] ?? doc.bodies?.[key]?.material ?? null;
  }
  /** The bodies that have a material of their own in the active study. */
  private bodyKeys(doc: SimDoc): string[] {
    return [...new Set([...Object.keys(doc.bodies ?? {}), ...Object.keys(this.study()?.mats ?? {})])].filter(k => k && this.bodyMatOf(doc, k));
  }
  /** Picks a material for this study only: the part's (`key` "") or one body's; None goes back to the document's. */
  private async pickStudyMat(key: string) {
    const st = this.study();
    if (!st || this.running || this.host.asm()) return;
    const got = await pickMaterial({ current: st.mats?.[key] ?? null, allowNone: true });
    if (!got) return;
    const ref = got.material ? toRef(got.material) : null;
    this.host.change(t("Study material"), d => {
      const s = d.studies?.find(x => x.id === st.id);
      if (!s) return;
      const all = { ...(s.mats ?? {}) };
      if (ref) all[key] = ref; else delete all[key];
      if (Object.keys(all).length) s.mats = all; else delete s.mats;
    });
  }

  private nameOf(id: string) {
    const st = this.study();
    return [...(st?.supports ?? []), ...(st?.loads ?? []), ...(st?.refine ?? []), ...extrasOf(st)].find(x => x.id === id)?.name ?? id;
  }

  private errorText(msg: string): string {
    const [code, rest = ""] = msg.split(": ");
    const name = this.nameOf(rest.trim());
    switch (code) {
      case "E-SIM-NOLOAD": return t("Add a load first.");
      case "E-TH-ALPHA": return t("The material has no thermal expansion coefficient. Pick one that has it, or make your own with it.");
      case "E-TH-COMPALPHA": return t("{name} has no thermal expansion coefficient: pick a material that gives one.", { name: rest });
      case "E-TH-NOFIELD": return t("The thermal study the temperature load takes its temperatures from cannot be solved. Open it and solve it first.");
      case "E-SIM-ONETEMP": return t("A study takes one temperature load.");
      case "E-SIM-BUCKLETEMP": return t("A buckling study takes no temperature load: put the loads that squeeze the part on it.");
      case "E-TH-NOSINK": return rest.trim()
        ? t("Nothing takes the heat away from {names}. Add convection, radiation or a fixed temperature: without one they would heat up for ever.", { names: rest.split(",").map(i => this.comps[Number(i)]?.name ?? i).join(", ") })
        : t("Nothing takes the heat away from {name}. Add convection, radiation or a fixed temperature: without one the part would heat up for ever.", { name: this.host.doc()?.name ?? "" });
      case "E-FL-PSTALE": return t("Solve flow study {name} first: the pressure comes from its result, which is missing or older than the model or the flow.", { name: rest });
      case "E-FL-PNONE": return t("The flow study the pressure comes from is gone. Pick another one, or leave the load out.");
      case "E-FL-PMISS": return t("The flow touches none of the part's faces. Check that the flow study is of this part.");
      case "E-FL-FILMSTALE": return t("Solve flow study {name} first: the convection takes its film from its result, which is missing or older than the model or the flow.", { name: rest });
      case "E-FL-FILMHEAT": return t("Flow study {name} has no heat on its walls. Turn on heat there and give the walls a temperature or a power, then solve it.", { name: rest });
      case "E-FL-FILMNONE": return t("The flow study this convection takes its film from is gone. Pick another one.");
      case "E-FL-FILMMISS": return t("{name}: none of its faces lie on a heated wall of the flow study. Pick the faces the flow passes over.", { name });
      case "E-TH-NOHEAT": return t("Nothing heats or cools the part. Add a heat source, or surface conditions at different temperatures.");
      case "E-TH-NOK": return t("The material has no thermal conductivity. Pick another material or add the value to it.");
      case "E-TH-NOCP": return rest ? t("Set a material with density and specific heat for {name} (needed for transient studies).", { name: rest }) : t("A transient study needs a material with a density and a specific heat.");
      case "E-TH-TIME": return t("Type an end time above zero.");
      case "E-TH-COMPMAT": return t("{name} has no material with a thermal conductivity. Pick one for it under Components, or leave the component out.", { name: rest });
      case "E-TH-LOOSE": return t("Nothing takes the heat away from {names}: they touch no cooled component and have no cooling of their own. Add cooling or radiation between faces, move them into contact or raise the gap tolerance.", { names: rest.split(",").map(i => this.comps[Number(i)]?.name ?? i).join(", ") });
      case "E-TH-CONTACT": return t("A contact needs a conductance above 0.");
      case "E-TH-VALUE": return t("{name}: give a value above 0 (an emissivity is between 0 and 1).", { name });
      case "E-SIM-FREE": return rest.trim() === "6" && !this.study()?.supports.length ? t("Add a support first, or turn on Inertia relief for a part that nothing holds.") : t("The supports leave the part free to move ({n} free motion). Add or change the supports.|The supports leave the part free to move ({n} free motions). Add or change the supports.", { n: Number(rest) });
      case "E-SIM-PRINT": return rest.trim() === "temperature" ? t("A 3D printed part takes no temperature load yet. Turn 3D printed off or leave the temperature load out.") : t("A 3D printed part is analysed as one body of one material. Give the bodies one material, or turn 3D printed off.");
      case "E-SIM-BODIES": return t("Some bodies of the part touch no other body. A study needs one connected piece: join the bodies or delete the loose ones.");
      case "E-SIM-COMPMAT": return t("The component {name} has no material with an elastic modulus and Poisson's ratio. Give its part one (right-click the component, Material…).", { name: msg.split(": ")[1] ?? "" });
      case "E-SIM-LOOSE": return t("Nothing holds {names}: they touch no held component and have no support. Add a support, move them into contact or raise the gap tolerance.", { names: rest.split(",").map(i => this.comps[Number(i)]?.name ?? i).join(", ") });
      case "E-SIM-BODYMAT": return t("The material {name} of a body has no elastic modulus or Poisson's ratio.", { name: msg.split(": ")[1] ?? "" });
      case "E-SIM-NLRIGID": return t("Large deflection and plasticity take no rigid components. Turn them off, or make those components elastic.");
      case "E-SIM-NLLINKS": return t("Large deflection and plasticity need bodies joined as bonded. Turn them off, or set the sliding and glued connections to Bonded.");
      case "E-SIM-NLJOINTS": return t("Large deflection and plasticity take no bolts, welds or connectors yet. Turn them off or leave those out.");
      case "E-SIM-NLCONTACT": return t("Large deflection and plasticity take no contact connections yet. Turn them off or set the connection to Bonded.");
      case "E-SIM-NLTEMP": return t("Large deflection and plasticity take no temperature load yet. Turn them off or leave the temperature load out.");
      case "E-SIM-NLPRINT": return t("Large deflection and plasticity do not work on 3D printed parts yet. Turn off 3D printed, or turn them off.");
      case "E-SIM-NLRELIEF": return t("Large deflection and plasticity need supports: turn off Inertia relief, or turn them off.");
      case "E-SIM-NOYIELD": return msg.includes(": ")
        ? t("Plasticity needs a yield strength for every component, and the material of {name} has none. Give its part a material that has one, or make the component rigid.", { name: msg.split(": ")[1] ?? "" })
        : t("Plasticity needs the material's yield strength. Pick a material that has one, or type it in the material (Material…).");
      case "E-SIM-NLKIND": return t("Large deflection and plasticity are for static studies only.");
      case "E-SIM-NLSTEP": return t("Even the smallest load step did not settle: the part may buckle, snap through or give way under this load. Check the supports, lower the load, or run a buckling study.");
      case "E-SIM-DENSITY": return t("The material has no density: a modal study needs one.");
      case "E-SIM-MEMORY": return this.host.asm()
        ? t("The study needs about {n} MB of memory, more than a solve may take ({m} MB). Leave components out of the study or make some rigid.", { n: rest.trim(), m: Math.round((memLimit() || memoryBudget()) / 2 ** 20) })
        : t("The study needs about {n} MB of memory, more than a solve may take ({m} MB). Remove local accuracy settings or simplify the part.", { n: rest.trim(), m: Math.round((memLimit() || memoryBudget()) / 2 ** 20) });
      case "E-SIM-CONNECTOR": return t("The connector {name} cannot be placed on its faces. Pick faces with some area on each side.", { name: this.nameOf(this.connIds[Number(msg.split(": ")[1])] ?? "") });
      case "E-SIM-MASS": return t("A mass has no faces left to sit on.");
      case "E-SIM-APART": return t("Under these loads the components with a Contact connection come apart, and nothing else holds them. Add a support, or set the connection to Bonded.");
      case "E-SIM-SLIDING": return t("Under these loads the components with a Contact connection slide over each other: friction cannot hold them, and nothing else does. Add a support, raise the friction, or set the connection to Bonded.");
      case "E-SIM-FRICTION": return t("The friction of a Contact connection must be at least 0 and below 10.");
      case "E-SIM-CONTACTTEMP": return t("A temperature load cannot be used with a Contact connection yet. Set the connection to Bonded or Sliding, or leave the temperature load out.");
      case "E-SIM-ADHESIVE": return t("An adhesive connection needs a thickness and an elastic modulus above zero.");
      case "E-SIM-WELD": if (this.study()?.welds?.find(w => w.id === this.weldIds[Number(msg.split(": ")[1])])?.on === "points") return t("The spot weld {name} reaches no other component: click points on a face that has another component behind it.", { name: this.nameOf(this.weldIds[Number(msg.split(": ")[1])] ?? "") });
        return t("The weld {name} lies beside no other component: click edges of one component that lie on another.", { name: this.nameOf(this.weldIds[Number(msg.split(": ")[1])] ?? "") });
      case "E-SIM-PRELOAD": return t("A preloaded bolt clamps components that are not joined where they touch, so nothing takes the preload. Set their connection to Bonded or Sliding.");
      case "E-SIM-BOLT": return t("A bolt's seat could not be placed on the components. Untick that bolt to analyse it as a solid.");
      case "E-SIM-ALLRIGID": return t("Every component is rigid, so nothing can deform. Make at least one component elastic.");
      case "E-SIM-NOBODY": return this.host.asm() ? t("The assembly has no components to analyse yet.") : t("The part has no body yet.");
      case "E-SIM-REF": {
        const st = this.study(), off = offComps(st), it = [...(st?.supports ?? []), ...(st?.loads ?? []), ...(st?.refine ?? []), ...extrasOf(st)].find(x => x.id === rest.trim()) as { faces?: FaceRef[]; faces2?: FaceRef[]; edges?: { faces: string[] }[]; points?: { faces: string[] }[] } | undefined;
        const on = [...(it?.faces ?? []).map(f => f.name), ...(it?.faces2 ?? []).map(f => f.name), ...(it?.edges ?? []).flatMap(e => e.faces), ...(it?.points ?? []).flatMap(p => p.faces)];
        if (off.size && on.some(n => off.has(compOf(n)))) return t("{name} is on a component left out of the study. Pick other faces, or include the component.", { name });
        return t("{name}: a face is gone. Pick its faces again.", { name });
      }
      case "E-SIM-EMPTY": return t("{name} has no faces.", { name });
      case "E-SIM-SPRING": return t("{name}: give a stiffness above 0.", { name });
      case "E-SIM-AXIS": return t("{name}: the picked faces have no one axis. Pick round faces on one axis.", { name });
      case "E-SIM-BEARING": return t("{name}: the force lies along the faces' axis. A bearing load presses across it.", { name });
      case "E-SIM-ONESPIN": return t("{name}: a study takes one centrifugal load.", { name });
      case "E-SIM-HINGE": return t("{name}: a hinge needs round faces on one axis.", { name });
      case "E-SIM-SINGULAR": return t("The solver could not solve this set-up. Check the supports.");
      case "E-TOP-EMPTY": return t("The part is too thin for this grid: no cell lies inside it. Pick a finer grid.");
      case "E-TOP-SUPPORT": return rest ? t("{name}: a topology study takes fixed, sliding and direction supports on faces.", { name }) : t("No support holds the part on this grid. Pick a finer grid or larger faces.");
      case "E-TOP-LOAD": return rest ? t("{name}: a topology study takes forces and pressures on faces.", { name }) : t("A topology study takes forces and pressures on faces only.");
      case "E-TOP-BODYLOAD": return t("{name}: a topology study takes no weight or spinning loads yet. Leave it out of the analysis.", { name });
      case "E-TOP-BODIES": return t("The part has {n} bodies. Join them into one with Combine, then solve.", { n: rest });
      case "E-TOP-NOSUPPORT": return t("Add a support first.");
      case "E-TOP-NOLOAD": return t("Add a load first.");
      case "E-TOP-ZERO": return t("{name} is 0, so there is nothing to carry. Type its size, then solve.", { name });
      case "E-TOP-MISS": return t("{name}: its faces are too small for this grid. Pick a finer grid or larger faces.", { name });
      case "E-TOP-KEEP": return t("The faces kept solid already hold more material than the share to keep. Raise the share to keep, or keep fewer faces.");
      case "E-TOP-WORKER": return t("The topology solve stopped with an error. Try a coarser grid.");
      default: return t("The analysis failed: {msg}", { msg });
    }
  }

  // ---------- drawing on the model ----------

  private faceIds(faces: FaceRef[]): number[] {
    const names = this.host.faceNames(), out: number[] = [];
    for (const f of faces) names.forEach((n, i) => { if (n === f.name) out.push(i); });
    return out;
  }

  /** Triangles of the faces, in the part's coordinates, with their area-weighted centre and normal. */
  private faceGeo(part: SimModel, ids: number[]) {
    const g = part.geometry, pos = g.getAttribute("position"), idx = g.getIndex();
    const out: number[] = [], c = new THREE.Vector3(), nrm = new THREE.Vector3();
    const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), w = new THREE.Vector3();
    let area = 0;
    for (const i of ids) {
      const fc = part.faces[i];
      if (!fc) continue;
      for (let tri = fc.triStart; tri < fc.triStart + fc.triCount; tri++) {
        const v = [0, 1, 2].map(k => (idx ? idx.getX(tri * 3 + k) : tri * 3 + k));
        a.fromBufferAttribute(pos, v[0]); b.fromBufferAttribute(pos, v[1]); d.fromBufferAttribute(pos, v[2]);
        out.push(a.x, a.y, a.z, b.x, b.y, b.z, d.x, d.y, d.z);
        w.subVectors(b, a).cross(new THREE.Vector3().subVectors(d, a));
        const ar = w.length() / 2;
        area += ar;
        c.addScaledVector(a, ar / 3).addScaledVector(b, ar / 3).addScaledVector(d, ar / 3);
        nrm.addScaledVector(w, 0.5);
      }
    }
    if (area > 0) c.multiplyScalar(1 / area);
    return { tris: out, centre: c, normal: nrm.lengthSq() > 0 ? nrm.normalize() : null };
  }

  /** Coloured faces of the supports and loads, and an arrow per load, while the Simulation tab is open. */
  private drawMarks() {
    this.flow?.draw();
    for (const o of [...this.marks.children]) {
      this.marks.remove(o);
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose?.();
      if (o instanceof THREE.ArrowHelper) o.dispose();
    }
    const part = this.host.model(), st = this.study();
    this.marks.removeFromParent();
    if (!part || !st || cmTab() !== "simulation") { this.showTags([], null); this.host.viewer.invalidate(); return; }
    part.frame.add(this.marks);
    const plotted = !!this.saved;
    const off = new Set(st.suppressed ?? []);
    // value callouts of the thermal conditions; items with no faces (whole body, all open surfaces) sit at the model's centre, one under another
    const tags: { id: string; html: string; at: THREE.Vector3 | null }[] = [];
    const tag = (it: StudySupport | StudyLoad, at: THREE.Vector3 | null, hot: boolean) => {
      const text = it.type === "insul" ? "" : this.thermalText(it, st).split(", ")[0];
      tags.push({ id: it.id, at: at?.clone() ?? null, html: `<div class="sim-tag${hot ? " hot" : ""}" data-tag="${esc(it.id)}" data-kind="${it.type}" style="--tc:#${(THERMAL_COLOR[it.type] ?? 0).toString(16).padStart(6, "0")}" title="${esc(it.name ?? it.id)}"><b aria-hidden="true">${ICON[it.type] ?? "•"}</b>${text ? `<span translate="no">${esc(text)}</span>` : ""}</div>` });
    };
    const draw = (it: StudySupport | StudyLoad | StudyRefine | StudyExtra, load: boolean, hot: boolean) => {
      const color = THERMAL_COLOR[it.type] ?? (it.type === "refine" ? REFINE_COLOR : it.type === "connector" ? CONNECTOR_COLOR : it.type === "mass" ? MASS_COLOR : it.type === "weld" ? WELD_COLOR : load ? LOAD_COLOR : SUPPORT_COLOR);
      const g = this.faceGeo(part, this.faceIds(it.faces));
      if (isThermalType(it.type)) tag(it as StudySupport | StudyLoad, g.tris.length ? g.centre : null, hot);
      if (g.tris.length) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.Float32BufferAttribute(g.tris, 3));
        const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: hot ? 0.6 : 0.4, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
        mesh.renderOrder = 2900;
        mesh.userData.simMark = it.id;
        mesh.raycast = () => {};
        this.marks.add(mesh);
      }
      const l = it as StudyLoad, len = this.host.viewer.modelSize * 0.14;
      let dir: THREE.Vector3 | null = null, at = g.centre;
      let picked = g.tris.length > 0;
      if (l.on) {
        const names = this.host.faceNames(), pts: number[] = [], sum = new THREE.Vector3();
        let n = 0;
        if (l.on === "edges") for (const e of l.edges ?? []) for (const ed of part.edges) {
          const a = names[ed.faces[0]], b = names[ed.faces[1]];
          if (!((a === e.faces[0] && b === e.faces[1]) || (a === e.faces[1] && b === e.faces[0]))) continue;
          for (let k = 0; k + 5 < ed.pts.length; k += 3) pts.push(ed.pts[k], ed.pts[k + 1], ed.pts[k + 2], ed.pts[k + 3], ed.pts[k + 4], ed.pts[k + 5]);
          sum.add(new THREE.Vector3(...ed.mid)); n++;
        }
        else for (const q of l.points ?? []) { pts.push(...q.at); sum.add(new THREE.Vector3(...q.at)); n++; }
        if (pts.length) {
          const geo = new THREE.BufferGeometry();
          geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
          const o = l.on === "edges"
            ? new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true }))
            : new THREE.Points(geo, new THREE.PointsMaterial({ color, size: 11, sizeAttenuation: false, depthTest: false, transparent: true }));
          o.renderOrder = 2940;
          o.userData.simMark = it.id;
          o.raycast = () => {};
          this.marks.add(o);
        }
        picked = n > 0;
        if (n) at = sum.multiplyScalar(1 / n);
      }
      if (it.type === "rad" && picked && g.normal) {
        // dashed rays leaving the faces
        const n = g.normal, u = new THREE.Vector3(n.y, n.z, n.x).cross(n).normalize().multiplyScalar(len * 0.25), v = n.clone().cross(u);
        const pts: number[] = [];
        for (const o of [new THREE.Vector3(), u, u.clone().negate(), v, v.clone().negate()]) {
          const a = at.clone().add(o), b = a.clone().addScaledVector(n, len).addScaledVector(o, 0.6);
          pts.push(a.x, a.y, a.z, b.x, b.y, b.z);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
        const rays = new THREE.LineSegments(geo, new THREE.LineDashedMaterial({ color, dashSize: len * 0.08, gapSize: len * 0.06, depthTest: false, transparent: true }));
        rays.computeLineDistances();
        rays.renderOrder = 2940; rays.userData.simRays = it.id; rays.raycast = () => {};
        this.marks.add(rays);
      }
      if (!load) return;
      const comp = () => new THREE.Vector3(...(l.comp ?? [{ v: 0 }, { v: 0 }, { v: 0 }]).map(x => x.v) as [number, number, number]);
      if (l.type === "centrifugal") {
        // the spin axis: the picked round faces' axis (the solver finds the same line), else the world axis at the origin
        const ax = picked ? faceAxis(part.faces[this.faceIds(l.faces)[0]]) : null;
        if (picked && !ax) return;
        dir = ax ? new THREE.Vector3(...ax.d) : new THREE.Vector3(l.axis === "x" ? 1 : 0, l.axis === "y" ? 1 : 0, !l.axis || l.axis === "z" ? 1 : 0);
        // the point of the axis beside the faces, so the arrow starts at them
        at = ax ? new THREE.Vector3(...ax.o).addScaledVector(dir, g.centre.clone().sub(new THREE.Vector3(...ax.o)).dot(dir)) : new THREE.Vector3();
      }
      else if (l.type === "gravity") { dir = comp(); at = new THREE.Box3().setFromBufferAttribute(part.geometry.getAttribute("position") as THREE.BufferAttribute).getCenter(new THREE.Vector3()); }
      else if (!picked) return;
      else if (l.type === "torque") {
        // along the faces' axis, the way the torque turns right-handed (run.ts `positiveAxis`)
        const ax = faceAxis(part.faces[this.faceIds(l.faces)[0]])?.d;
        dir = ax ? new THREE.Vector3(...positiveAxis(ax) as [number, number, number]).multiplyScalar(l.flip ? -1 : 1) : null;
      }
      else if (l.type === "hydro") dir = g.normal ? g.normal.clone().multiplyScalar(-1) : null;
      else if (l.type === "remote") {
        // the point, joined to the faces' centre; the arrow ends on the point
        const q = new THREE.Vector3(...(l.at ?? [0, 0, 0]));
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.Float32BufferAttribute([q.x, q.y, q.z, at.x, at.y, at.z], 3));
        const line = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true }));
        const one = new THREE.BufferGeometry();
        one.setAttribute("position", new THREE.Float32BufferAttribute([q.x, q.y, q.z], 3));
        const dot = new THREE.Points(one, new THREE.PointsMaterial({ color, size: 11, sizeAttenuation: false, depthTest: false, transparent: true }));
        for (const o of [line, dot]) { o.renderOrder = 2940; o.userData.simMark = it.id; o.raycast = () => {}; this.marks.add(o); }
        at = q;
        dir = comp();
        if (dir.lengthSq() === 0) dir = new THREE.Vector3(...(l.mom ?? [{ v: 0 }, { v: 0 }, { v: 0 }]).map(x => x.v) as [number, number, number]);
      }
      else if (l.type === "hflux") dir = g.normal ? g.normal.clone().multiplyScalar(-1) : null;
      else if (l.type === "pressure" || (l.type === "force" && l.normal)) dir = g.normal ? g.normal.clone().multiplyScalar(l.flip ? 1 : -1) : null;
      else dir = comp();
      if (!dir || dir.lengthSq() === 0) return;
      dir.normalize();
      // a pushing arrow ends on the face; a moment's arrow starts there, along its axis
      const from = l.type === "moment" || l.type === "torque" || l.type === "gravity" || l.type === "centrifugal" ? at.clone() : at.clone().addScaledVector(dir, -len);
      const arrow = new THREE.ArrowHelper(dir, from, len, l.type === "moment" || l.type === "torque" || l.type === "centrifugal" ? 0x7048e8 : color, len * 0.28, len * 0.12);
      arrow.traverse(o => { const mm = (o as THREE.Mesh).material as THREE.Material | undefined; if (mm) { mm.depthTest = false; mm.transparent = true; } o.renderOrder = 2950; });
      arrow.userData.simArrow = it.id;
      arrow.traverse(o => { o.raycast = () => {}; });
      this.marks.add(arrow);
    };
    // the picked connection: where the two components face each other, each side in its own colour
    const pre = this.host.asm() ? this.freshFound(st) : null;
    const sel = pre?.list.find(c => pairKey(pre.comps[c.a]?.key ?? "", pre.comps[c.b]?.key ?? "") === this.linkSel);
    if (sel) for (const [side, tris, color] of [["a", sel.pa, PATCH_A], ["b", sel.pb, PATCH_B]] as const) {
      if (!tris.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(tris, 3));
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, side: THREE.BackSide, depthTest: false, depthWrite: false }));
      // each side is drawn from behind only: looking through a component one sees its own side of the contact
      mesh.renderOrder = side === "a" ? 2960 : 2961;
      mesh.userData.simPatch = side;
      mesh.raycast = () => {};
      this.marks.add(mesh);
    }
    // the bolts found: a line from the seat under each head to its nut or thread
    const bl = this.host.asm() ? this.freshBolts(st)?.list ?? [] : [];
    if (bl.length) {
      const mid = (T: Float64Array) => { const c = [0, 0, 0]; for (let i = 0; i < T.length; i++) c[i % 3] += T[i]; return c.map(v => v / (T.length / 3 || 1)); };
      const pts = bl.flatMap(b => [...mid(b.a), ...mid(b.b)]);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(Float32Array.from(pts), 3));
      const mat = { color: BOLT_COLOR, depthTest: false, depthWrite: false, transparent: true };
      const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial(mat)), dots = new THREE.Points(geo.clone(), new THREE.PointsMaterial({ ...mat, size: 7, sizeAttenuation: false }));
      for (const o of [lines, dots]) { o.renderOrder = 2962; o.userData.simBolt = bl.length; o.raycast = () => {}; this.marks.add(o); }
    }
    const ed = this.edit;
    for (const s of st.supports) if (s.id !== ed?.draft.id && !off.has(s.id) && !plotted) { draw(s, false, false); if (s.type === "radx" && s.faces2) draw({ ...s, faces: s.faces2 }, false, false); }
    for (const l of st.loads) if (l.id !== ed?.draft.id && !off.has(l.id) && !plotted) draw(l, true, false);
    for (const r of st.refine ?? []) if (r.id !== ed?.draft.id && !off.has(r.id) && !plotted) draw(r, false, false);
    for (const w of extrasOf(st)) if (w.id !== ed?.draft.id && !off.has(w.id) && !plotted) { draw(w, false, false); if (w.type === "connector") draw({ ...w, faces: w.faces2 }, false, false); }
    const two = ed ? this.twoSided(ed) : null;
    if (ed && two) draw({ ...ed.draft, faces: this.connSide === 2 ? two.faces : two.faces2 } as typeof ed.draft, false, false);
    if (ed) draw(ed.draft, ed.kind === "load", true);
    // the way up on the bed: the layers lie square to this arrow
    const pr = this.printOf(st);
    if (pr && !plotted) {
      const box = new THREE.Box3().setFromBufferAttribute(part.geometry.getAttribute("position") as THREE.BufferAttribute), c = box.getCenter(new THREE.Vector3());
      const dir = new THREE.Vector3(...pr.up), len = this.host.viewer.modelSize * 0.35, reach = Math.abs(dir.dot(box.getSize(new THREE.Vector3()))) / 2;
      const arrow = new THREE.ArrowHelper(dir, c.clone().addScaledVector(dir, reach), len, PRINT_COLOR, len * 0.22, len * 0.1);
      arrow.traverse(o => { o.renderOrder = 2961; const mm = (o as THREE.Mesh).material as THREE.Material | undefined; if (mm) { mm.depthTest = false; mm.transparent = true; } o.raycast = () => {}; });
      arrow.userData.simPrint = pr.up;
      this.marks.add(arrow);
    }
    this.showTags(tags, part);
    this.host.viewer.invalidate();
  }

  private tagLayer: HTMLElement | null = null;
  private tagPts: (THREE.Vector3 | null)[] = [];
  private tagCentre = new THREE.Vector3();

  /** Puts the thermal conditions' callouts (FR-TLOAD-011, FR-TBC-013) in their layer over the view. */
  private showTags(tags: { html: string; at: THREE.Vector3 | null }[], part: SimModel | null) {
    if (!tags.length) { this.tagLayer?.replaceChildren(); this.tagPts = []; return; }
    if (!this.tagLayer) {
      const el = this.tagLayer = document.createElement("div");
      el.id = "sim-tags";
      $("#viewport").appendChild(el);
      this.host.viewer.onRender(() => this.placeTags());
    }
    if (part) new THREE.Box3().setFromBufferAttribute(part.geometry.getAttribute("position") as THREE.BufferAttribute).getCenter(this.tagCentre);
    this.tagLayer.innerHTML = tags.map(x => x.html).join("");
    this.tagPts = tags.map(x => x.at);
    this.placeTags();
  }

  private placeTags() {
    const el = this.tagLayer;
    if (!el || !el.childElementCount) return;
    const v = this.host.viewer, c = v.renderer.domElement, s = new THREE.Vector3();
    const shown = !!this.marks.parent;
    let row = 0;
    // callouts landing on one another (two conditions on one face) are stacked one under another
    const put: [number, number][] = [];
    this.tagPts.forEach((p, k) => {
      const d = el.children[k] as HTMLElement | undefined;
      if (!d) return;
      s.copy(p ?? this.tagCentre);
      this.marks.localToWorld(s).project(v.camera);
      const x = c.offsetLeft + ((s.x + 1) / 2) * c.clientWidth;
      let y = c.offsetTop + ((1 - s.y) / 2) * c.clientHeight + (p ? 0 : 24 * row++);
      while (put.some(([u, w]) => Math.abs(u - x) < 60 && Math.abs(w - y) < 22)) y += 24;
      put.push([x, y]);
      d.style.left = `${x}px`;
      d.style.top = `${y}px`;
      d.hidden = !shown || s.z > 1 || s.z < -1;
    });
  }

  /** Yield strength (MPa, 0 = none) of the material at a sample point: its body's when bodies have their own materials. */
  private yieldAt(r: PassResult, i: number): number {
    const B = this.res?.bodyMats;
    return B && r.dom ? B[r.dom[i]]?.sy ?? 0 : this.matOf(this.host.doc())?.sy ?? 0;
  }
  /** A yield strength is known for the results (any body's). */
  private hasYield(): boolean {
    const B = this.res?.bodyMats;
    return B ? B.some(b => b.sy > 0) : !!this.matOf(this.host.doc())?.sy;
  }
  /** Lowest safety factor against yield: the part's yield over `peak`, or body by body with their own materials. */
  private lowSf(r: PassResult, peak: number): number | null {
    const pc = this.printChecked(r);
    if (pc) { const v = [pc.skin, pc.core, pc.bond].filter((x): x is number => x != null); return v.length ? Math.min(...v) : null; }
    const B = this.res?.bodyMats;
    if (B && r.dom) {
      let lo = Infinity;
      for (let i = 0; i < r.vm.length; i++) { const y = B[r.dom[i]]?.sy ?? 0; if (y > 0 && r.vm[i] > 0) lo = Math.min(lo, y / r.vm[i]); }
      return Number.isFinite(lo) ? lo : null;
    }
    const sy = this.matOf(this.host.doc())?.sy;
    return sy && peak > 0 ? sy / peak : null;
  }

  // ---------- Fatigue check (FR-FAT-001..006) ----------

  /** The study's fatigue set-up when it applies: a static study that is not a 3D printed part. */
  private fatigueOf(st: Study | null | undefined): FatigueSetup | null {
    return st?.fatigue?.on && isStatic(st) && !this.printOf(st) ? cleanFatigue(st.fatigue) : null;
  }
  /** Tensile strength (MPa, 0 = none) of the material at a sample point: its body's when bodies have their own materials. */
  private tensileAt(r: PassResult, i: number): number {
    const B = this.res?.bodyMats;
    return B && r.dom ? B[r.dom[i]]?.su ?? 0 : this.matOf(this.host.doc())?.su ?? 0;
  }
  private fatCurves = new Map<string, SnCurve | string>();
  /** The S-N curve for a tensile strength (kept per set-up), or null when there is none. */
  private fatigueCurve(f: FatigueSetup, su: number): SnCurve | null {
    const key = `${JSON.stringify([f.curve, f.cat, f.table])}|${su}`;
    let c = this.fatCurves.get(key);
    if (c === undefined) { if (this.fatCurves.size > 64) this.fatCurves.clear(); c = snCurve(f, su); this.fatCurves.set(key, c); }
    return typeof c === "string" ? null : c;
  }
  /** The shown results can be checked for fatigue: a set-up, and a curve for some material in them. */
  private fatigueReady(): boolean {
    const f = this.fatigueOf(this.study());
    if (!f) return false;
    const B = this.res?.bodyMats;
    return B ? B.some(b => !b.rigid && !!this.fatigueCurve(f, b.su ?? 0)) : !!this.fatigueCurve(f, this.matOf(this.host.doc())?.su ?? 0);
  }
  /**
   * The fatigue check of a pass: the shortest life and the lowest factor on the life asked for. `peak` = the highest
   * stress away from singularities (one material); with bodies of their own materials every point is read.
   */
  private fatigueChecked(r: PassResult | undefined, peak: number): { f: FatigueSetup; life: number; factor: number; curve: SnCurve; su: number } | null {
    const f = this.fatigueOf(this.study());
    if (!f || !r || r.modes || r.thermal) return null;
    const B = this.res?.bodyMats;
    if (B && r.dom) {
      let life = Infinity, factor = Infinity, curve: SnCurve | null = null, suAt = 0;
      for (let i = 0; i < r.vm.length; i++) {
        const b = B[r.dom[i]];
        if (!b || b.rigid) continue;
        const su = b.su ?? 0, c = this.fatigueCurve(f, su);
        if (!c) continue;
        const n = fatigueFactor(f, c, su, r.vm[i]);
        if (n < factor || !curve) { factor = n; life = fatigueLife(f, c, su, r.vm[i]); curve = c; suAt = su; }
      }
      return curve ? { f, life, factor, curve, su: suAt } : null;
    }
    const su = this.matOf(this.host.doc())?.su ?? 0, c = this.fatigueCurve(f, su);
    return c ? { f, life: fatigueLife(f, c, su, peak), factor: fatigueFactor(f, c, su, peak), curve: c, su } : null;
  }

  /** Changes the study's fatigue set-up (one undo step; the results stay). */
  private setFatigue(label: string, fn: ((f: FatigueSetup) => void) | null) {
    const st = this.study();
    if (!st) return;
    this.host.change(label, d => {
      const s = d.studies?.find(x => x.id === st.id);
      if (!s) return;
      if (!fn) { if (s.fatigue) s.fatigue = { ...cleanFatigue(s.fatigue), on: false }; return; }
      const f = cleanFatigue({ ...s.fatigue, on: true });
      fn(f);
      s.fatigue = cleanFatigue(f);
    });
    if (this.saved && this.res && !this.stale()) this.showPlot();
  }

  private fatTableBad: { text: string; problem: string } | null = null;
  /** Typed fatigue numbers that were refused: the text stays in its field with the reason under it. */
  private fatBad: Record<string, { text: string; msg: string }> = {};
  private fatigueChange(el: HTMLInputElement) {
    const k = el.dataset.k!;
    if (k === "fat") { this.fatTableBad = null; this.fatBad = {}; this.setFatigue(t("Fatigue check"), el.checked ? () => {} : null); return; }
    if (k === "fattable") {
      const p = parseTable(el.value);
      if ("problem" in p) { this.fatTableBad = { text: el.value, problem: p.problem }; this.renderTree(); (document.querySelector("#sim-tree [data-k=fattable]") as HTMLElement | null)?.focus(); return; }
      this.fatTableBad = null;
      this.setFatigue(t("Fatigue curve"), f => { f.table = p.rows; });
      return;
    }
    if (k === "fatr" || k === "fatkf" || k === "fatcycles") {
      const v = Number(el.value), lo = Number(el.min), hi = Number(el.max);
      if (!(isFinite(v) && el.value.trim() !== "" && v >= lo && v <= hi && (k !== "fatr" || v < 1))) {
        this.fatBad[k] = { text: el.value, msg: k === "fatr" ? t("Type a number from −1 up to, but not, 1.") : k === "fatcycles" ? t("Type a whole number of cycles, 1 or more.") : t("Type a number from {a} to {b}.", { a: el.min, b: el.max }) };
        this.renderTree(); (document.querySelector(`#sim-tree [data-k=${k}]`) as HTMLElement | null)?.focus(); return;
      }
      delete this.fatBad[k];
      this.setFatigue(t(k === "fatr" ? "Load ratio" : k === "fatkf" ? "Stress factor" : "Life needed"), f => { if (k === "fatr") f.r = v; else if (k === "fatkf") f.kf = v; else f.cycles = Math.round(v); });
      return;
    }
    const v = el.value;
    this.setFatigue(t(k === "fatload" ? "Fatigue loading" : k === "fatcurve" ? "Fatigue curve" : k === "fatcat" ? "Detail category" : "Mean stress"), f => {
      if (k === "fatload") f.loading = v as FatigueSetup["loading"]; else if (k === "fatcurve") f.curve = v as FatigueSetup["curve"];
      else if (k === "fatcat") f.cat = Number(v); else f.mean = v as FatigueSetup["mean"];
    });
  }

  /** The Study tab's Fatigue section: off, or how the loads repeat and the curve the stress is read against. */
  private fatigueHtml(st: Study): string {
    const f = this.fatigueOf(st), printed = !!this.printOf(st);
    let html = `<div class="sim-sec sim-fat"><h4>${esc(t("Fatigue"))}</h4><label class="chk" title="${esc(t(FATIGUE_NOTE))}"><input type="checkbox" data-k="fat"${f ? " checked" : ""}${printed ? " disabled" : ""} />${esc(t("Check repeated loading"))}</label>`;
    if (printed) return html + `<p class="sim-note muted" data-v="fatprinted">${esc(t("Not for a part printed with infill: no curve here describes layered plastic."))}</p></div>`;
    if (!f) return html + `</div>`;
    const num = (k: string, label: string, value: string, attrs: string, tip: string) => { const b = this.fatBad[k]; return `<label class="pm-field"${tip ? ` title="${esc(t(tip))}"` : ""}><span>${esc(t(label))}</span><input type="number" data-k="${k}" value="${esc(b ? b.text : value)}" ${attrs}${b ? ` aria-invalid="true" aria-describedby="sim-${k}bad"` : ""} /></label>` + (b ? `<p class="sim-prob" id="sim-${k}bad" data-v="${k}bad">${esc(b.msg)}</p>` : ""); };
    const sel = (k: string, label: string, cur: string, opts: [string, string][], tip = "") => `<label class="pm-field"${tip ? ` title="${esc(t(tip))}"` : ""}><span>${esc(t(label))}</span><select data-k="${k}">${opts.map(([v, n]) => `<option value="${v}"${v === cur ? " selected" : ""}>${esc(t(n))}</option>`).join("")}</select></label>`;
    html += sel("fatload", "Each cycle", f.loading, [["reversed", "Fully reversed"], ["zero", "Zero to full"], ["ratio", "Share to full"]], "Fully reversed: the full loads, then the same turned round. Zero to full: the full loads, then none. Share to full: the loads fall to a share of their size.");
    if (f.loading === "ratio") html += num("fatr", "Load ratio", trim(f.r ?? 0.1), 'min="-1" max="1" step="0.1"', "Lowest load over the highest: 0.5 = the load falls to half, −0.5 = it turns round at half size.");
    html += sel("fatcurve", "S-N curve", f.curve, [["steel", "Steel estimate"], ["ec3", "EN 1993-1-9 detail"], ["table", "Typed table"]], "Steel estimate: from the tensile strength, for steels only. EN 1993-1-9 detail: a welded or plain steel detail by its category. Typed table: your own cycles and stress rows.");
    const doc = this.host.doc(), m = this.host.asm() ? null : this.matOf(doc);
    if (f.curve === "steel") {
      const c = m ? snCurve(f, m.su ?? 0) : null;
      if (m && typeof c === "string") html += `<p class="sim-prob" data-v="fatnocurve">${esc(t(c))}</p>`;
      else if (m && c && typeof c !== "string") {
        html += `<p class="sim-note muted" data-v="fatsteel">${esc(t("Tensile strength {su} MPa gives an endurance limit of {se} MPa and {s3} MPa at 1,000 cycles (polished test bar).", { su: sig(m.su!), se: sig(c.limit), s3: sig(c.strength(1e3)) }))}</p>`;
        if (m.cat && m.cat !== "steel" && m.cat !== "stainless" && m.cat !== "castiron") html += `<p class="sim-note sim-warn" data-v="fatnotsteel">${esc(t("This estimate holds for steels only, and the material is not one: type its own curve as a table."))}</p>`;
      } else html += `<p class="sim-note muted" data-v="fatsteel">${esc(t("Each component is read against the curve of its own material's tensile strength. Components without one are left out."))}</p>`;
    } else if (f.curve === "ec3") {
      html += `<label class="pm-field" title="${esc(t("The stress range the detail lasts 2 million cycles at. Plain rolled steel is 160, a butt weld 71 to 112, a fillet weld's toe 36 to 80: see the tables of EN 1993-1-9."))}"><span>${esc(t("Detail category"))}</span><span class="sim-unit"><select data-k="fatcat">${EC3_CATEGORIES.map(c => `<option value="${c}"${c === f.cat ? " selected" : ""}>${c}</option>`).join("")}</select><i>MPa</i></span></label>`
        + `<p class="sim-note muted" data-v="fatec3">${esc(t("Read by stress range, whatever the mean stress. Under a range of {d} MPa the life has no limit.", { d: sig(f.cat! * Math.cbrt(0.4)) }))}</p>`;
    } else {
      const bad = this.fatTableBad;
      html += `<label class="pm-field pm-col"><span>${esc(t("Cycles and stress amplitude in MPa, one pair per line"))}</span><textarea data-k="fattable" rows="4" spellcheck="false" placeholder="1000 300&#10;1000000 150"${bad ? ' aria-invalid="true" aria-describedby="sim-fattablebad"' : ""}>${esc(bad ? bad.text : tableText(f.table))}</textarea></label>`
        + (bad ? `<p class="sim-prob" id="sim-fattablebad" data-v="fattablebad">${esc(t(bad.problem))}</p>` : !f.table ? `<p class="sim-prob" data-v="fatnocurve">${esc(t("Type the curve: cycles and stress amplitude, one row per line."))}</p>` : `<p class="sim-note muted" data-v="fattablenote">${esc(t("For fully reversed loading. Under {s} MPa, the last row, the life has no limit.", { s: sig(f.table.at(-1)![1]) }))}</p>`);
    }
    if (f.curve !== "ec3" && f.loading !== "reversed") html += sel("fatmean", "Mean stress", f.mean, [["goodman", "Goodman"], ["gerber", "Gerber"], ["none", "Not corrected"]], "How a steady tension under the cycle shortens the life. Goodman is the cautious straight line to the tensile strength; Gerber, a parabola, follows tests of ductile metals closer.");
    html += num("fatkf", "Stress factor", trim(f.kf), 'min="1" max="100" step="0.1"', "Stresses are multiplied by it before the curve is read. Use it for what the curve leaves out: surface finish, size, notches the model does not show, reliability, a partial safety factor.")
      + num("fatcycles", "Life needed", String(f.cycles), 'min="1" max="1000000000000" step="any"', "How many cycles the part must last.");
    return html + `</div>`;
  }

  /** The fatigue verdict under the static results. */
  private fatigueResultsHtml(r: PassResult, peak: number): string {
    const fc = this.fatigueChecked(r, peak);
    if (!fc) return "";
    const { f, life, factor, curve } = fc, v = this.fatigueVerdict(fc);
    const lifeText = life === Infinity ? t("No limit") : life < curve.from ? t("Under {n}", { n: lifeFigure(curve.from) }) : `≈ ${lifeFigure(life)}`;
    const damage = life === Infinity ? 0 : life > 0 ? f.cycles / life : Infinity;
    return `<h5 class="sim-sub">${esc(t("Fatigue"))}</h5><p class="sim-note${v.bad ? " sim-prob" : ""}" data-v="fatverdict">${esc(v.text)}</p>`
      + `<dl class="sim-kv"><dt>${esc(t("Cycles to failure"))}</dt><dd data-v="fatlife">${esc(lifeText)}</dd>`
      + `<dt title="${esc(t("How many times the loads could grow and the part still last the cycles needed"))}">${esc(t("Safety factor"))}</dt><dd data-v="fatsf"${factor < 1 ? ' class="sim-low"' : ""}>${factor === Infinity ? "–" : sig(factor)}</dd>`
      + `<dt title="${esc(t("The share of the life that the cycles needed use up"))}">${esc(t("Life used"))}</dt><dd data-v="fatdamage"${damage > 1 ? ' class="sim-low"' : ""}>${damage === Infinity || damage > 99.99 ? "> 9,999 %" : `${sig(damage * 100)} %`}</dd></dl>`
      + `<p class="sim-note muted" data-v="fatsource">${esc(this.fatigueSource(fc))}</p>`
      + `<p class="sim-note muted" data-v="fatlimits">${esc(t(FATIGUE_LIMITS))}</p>`;
  }
  private fatigueVerdict(fc: { f: FatigueSetup; life: number; factor: number; curve: SnCurve }): { text: string; bad: boolean } {
    const { f, life, factor, curve } = fc, n = lifeFigure(f.cycles);
    if (life === 0) return { bad: true, text: t("The steady part of the stress alone reaches the tensile strength: the part does not last one cycle.") };
    if (life < curve.from) return { bad: true, text: t("The stress is too high for this curve, which starts at {from} cycles: the part fails sooner than that.", { from: lifeFigure(curve.from) }) };
    if (life === Infinity) return { bad: false, text: t("The stress stays under the endurance limit: the loads could grow {sf} times before the {n} cycles are at risk.", { sf: sig(factor), n }) };
    if (factor >= 1) return { bad: false, text: t("Lasts the {n} cycles needed: a crack is expected after about {life}.", { n, life: lifeFigure(life) }) };
    return { bad: true, text: t("Does not last the {n} cycles needed: a crack is expected after about {life}.", { n, life: lifeFigure(life) }) };
  }
  private fatigueSource(fc: { f: FatigueSetup; curve: SnCurve; su: number }): string {
    const { f, curve, su } = fc, R = stressRatio(f);
    const cyc = R === -1 ? t("fully reversed") : R === 0 ? t("zero to full") : t("load ratio {r}", { r: trim(R) });
    const mean = !curve.corrected || R === -1 || f.mean === "none" ? "" : ` ${t(f.mean === "gerber" ? "Mean stress by Gerber." : "Mean stress by Goodman.")}`;
    const kf = f.kf > 1 ? ` ${t("Stresses × {k}.", { k: trim(f.kf) })}` : "";
    const src = f.curve === "steel" ? t("Curve: estimate for steels from the tensile strength {su} MPa (Shigley's Mechanical Engineering Design, 11th ed., 6-7 and 6-8), {cyc}.", { su: sig(su), cyc })
      : f.curve === "ec3" ? t("Curve: EN 1993-1-9 detail category {c}, constant amplitude, {cyc}.", { c: f.cat!, cyc })
      : t("Curve: the typed table, {cyc}.", { cyc });
    return src + mean + kf;
  }
  /** The report's fatigue rows. */
  private fatigueBlocks(r: PassResult, peak: number, blocks: ReportBlock[]) {
    const fc = this.fatigueChecked(r, peak);
    if (!fc) return;
    const { f, life, factor, curve } = fc;
    blocks.push({ kind: "h", text: t("Fatigue") });
    blocks.push({ kind: "p", text: this.fatigueVerdict(fc).text });
    blocks.push({ kind: "table", widths: [2, 3], rows: [[t("Property"), t("Value")], [t("Cycles needed"), lifeFigure(f.cycles)],
      [t("Cycles to failure"), life === Infinity ? t("No limit") : life < curve.from ? t("Under {n}", { n: lifeFigure(curve.from) }) : `≈ ${lifeFigure(life)}`],
      [t("Fatigue safety factor"), factor === Infinity ? "–" : sig(factor)]] });
    blocks.push({ kind: "p", muted: true, text: this.fatigueSource(fc) });
    blocks.push({ kind: "p", muted: true, text: t(FATIGUE_LIMITS) });
  }
  private fatigueState() {
    const st = this.study(), f = this.fatigueOf(st), last = this.res?.passes.at(-1);
    if (!f) return null;
    const hs = last && !last.modes && !last.thermal ? this.hotList() : [], real = hs.some(h => h.singular) ? hs.find(h => !h.singular) : undefined;
    const fc = last ? this.fatigueChecked(last, real?.vm ?? last.maxVm) : null;
    return { settings: f, ready: this.fatigueReady(), life: fc ? fc.life : null, factor: fc ? fc.factor : null, limit: fc ? fc.curve.limit : null };
  }

  // ---------- 3D printed parts (FR-PRT-001..012) ----------

  /** The study's print settings when they apply: a static or modal study of a part. */
  private printOf(st: Study | null | undefined): PrintSettings | null {
    return st?.print && st.kind !== "thermal" && st.kind !== "buckling" && !this.host.asm() ? cleanPrint(st.print) : null;
  }

  /** Changes the study's print settings (one undo step); `null` = the part is solid again. */
  private setPrint(label: string, fn: ((p: PrintSettings) => void) | null) {
    const st = this.study();
    if (!st) return;
    this.host.change(label, d => {
      const s = d.studies?.find(x => x.id === st.id);
      if (!s) return;
      if (!fn) { delete s.print; return; }
      const p = cleanPrint(s.print ?? this.printStart());
      fn(p);
      s.print = cleanPrint(p);
    });
    this.printPrev = null;
    this.drawMarks();
    this.capsSoon();
  }

  /** Settings a new print starts from: the usual slicer profile, lying on its largest flat face. */
  private printStart(): PrintSettings {
    const part = this.host.model(), bed = part ? bedFace(part.faces) : null;
    const name = bed ? this.host.faceNames()[part!.faces[bed.face].id] : undefined;
    return { ...PRINT_DEFAULTS, up: bed?.up ?? [0, 0, 1], ...(name ? { bed: name } : {}) };
  }

  /** A view click while picking the bed: a flat face lies on the bed, so up is against its outward normal. */
  private bedAt(x: number, y: number) {
    const hit = this.host.faceAt(x, y), part = this.host.model(), f = hit && part ? part.faces.find(q => q.id === hit.faceId) ?? part.faces[hit.faceId] : null;
    if (!f || f.type !== "plane" || !f.normal) { toast(t("Click a flat face: the one the part lies on in the printer."), "warn"); return; }
    const n = f.normal, name = this.host.faceNames()[hit!.faceId];
    this.pickingBed = false;
    this.setPrint(t("Bed face"), p => { p.up = [-n[0] + 0, -n[1] + 0, -n[2] + 0]; if (name) p.bed = name; else delete p.bed; });
  }

  /** The skin test on the shown model, kept while the model and the settings stay the same. */
  private printPreview(pr: PrintSettings): PrintField | null {
    const part = this.host.model();
    if (!part) return null;
    const key = JSON.stringify([this.host.stateKey(), pr]);
    if (this.printPrev?.key === key) return this.printPrev.field;
    const g = part.geometry, pa = g.getAttribute("position"), ix = g.getIndex(), n = ix ? ix.count : pa.count, tris = new Float64Array(3 * n);
    for (let i = 0; i < n; i++) { const v = ix ? ix.getX(i) : i; tris[3 * i] = pa.getX(v); tris[3 * i + 1] = pa.getY(v); tris[3 * i + 2] = pa.getZ(v); }
    const field = printField(tris, pr);
    this.printPrev = { key, field };
    return field;
  }

  /**
   * The print on the section caps, as the slicer's preview shows a layer (no results needed): external perimeter,
   * perimeters, solid infill under top and bottom faces, and the infill's own pattern at its real spacing.
   */
  private paintPrintCaps() {
    const pr = this.printOf(this.study()), part = this.host.model();
    if (!pr || !part) return;
    const field = this.printPreview(pr);
    if (!field) return;
    const v = this.host.viewer, size = v.modelSize * 1.3, back = new THREE.Matrix4().copy(part.frame.matrixWorld).invert();
    const { e1, e2, n } = printAxes(pr.up), w = Math.max(0.05, pr.width), W = wallThickness(pr), d = infillSpacing(pr);
    // heights along up from the bed, so the first layer is layer 1
    const pa0 = part.geometry.getAttribute("position");
    let h0 = Infinity, h1 = -Infinity;
    for (let i = 0; i < pa0.count; i++) { const h = pa0.getX(i) * n[0] + pa0.getY(i) * n[1] + pa0.getZ(i) * n[2]; if (h < h0) h0 = h; if (h > h1) h1 = h; }
    // texels a third of an extrusion wide where the cap allows (a bigger part draws coarser)
    const T = Math.max(256, Math.min(PRINT_TEX_MAX, Math.ceil(size / (w / 3)))), px = size / T, TILE = 8;
    const info = { painted: 0, skin: 0, core: 0, infill: 0, layer: 0, layers: Math.max(1, Math.ceil((h1 - h0) / LAYER - 1e-6)), texel: px };
    const p = new THREE.Vector3(), lo = [0, 0, 0], hi = [0, 0, 0];
    for (const cap of this.caps) {
      const mesh = cap.mesh;
      let geo = this.printGeos.get(mesh);
      if (!geo) { geo = new THREE.PlaneGeometry(size, size, 1, 1); this.printGeos.set(mesh, geo); }
      mesh.updateMatrixWorld(true);
      // part point of cap texel (i, j): o + (i + ½)·ex + (j + ½)·ey (PlaneGeometry: x right, y up, uv row 0 at the bottom)
      const m = new THREE.Matrix4().multiplyMatrices(back, mesh.matrixWorld);
      const o = new THREE.Vector3(-size / 2, -size / 2, 0).applyMatrix4(m);
      const ex = new THREE.Vector3(size / 2, -size / 2, 0).applyMatrix4(m).sub(o).divideScalar(T);
      const ey = new THREE.Vector3(-size / 2, size / 2, 0).applyMatrix4(m).sub(o).divideScalar(T);
      const flat = Math.abs(new THREE.Vector3().crossVectors(ex, ey).normalize().dot(p.set(n[0], n[1], n[2]))) > 0.999;
      const data = new Uint8Array(4 * T * T);
      const at = (i: number, j: number, out: number[]) => {
        out[0] = o.x + (i + 0.5) * ex.x + (j + 0.5) * ey.x; out[1] = o.y + (i + 0.5) * ex.y + (j + 0.5) * ey.y; out[2] = o.z + (i + 0.5) * ex.z + (j + 0.5) * ey.z;
      };
      const q = [0, 0, 0];
      // the slicer draws each layer at one height: a cut square to up is one layer (taken at its middle), else each texel
      // takes the middle of the layer it lies in
      at(T / 2, T / 2, q);
      const hFlat = flat ? (layerOf(q[0] * n[0] + q[1] * n[1] + q[2] * n[2] - h0) + 0.5) * LAYER : NaN;
      for (let tj = 0; tj < T; tj += TILE) for (let ti = 0; ti < T; ti += TILE) {
        // a tile no surface comes near is all infill: skip the skin tests there
        lo[0] = lo[1] = lo[2] = Infinity; hi[0] = hi[1] = hi[2] = -Infinity;
        for (const [ci, cj] of [[ti - 1, tj - 1], [ti + TILE, tj - 1], [ti - 1, tj + TILE], [ti + TILE, tj + TILE]]) {
          at(ci, cj, q);
          for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], q[k]); }
        }
        const near = field.maybeSkin(lo, hi);
        for (let j = tj; j < Math.min(T, tj + TILE); j++) for (let i = ti; i < Math.min(T, ti + TILE); i++) {
          at(i, j, q);
          const x = q[0], y = q[1], z = q[2], h = flat ? hFlat : (layerOf(x * n[0] + y * n[1] + z * n[2] - h0) + 0.5) * LAYER, u = x * e1[0] + y * e1[1] + z * e1[2], vv = x * e2[0] + y * e2[1] + z * e2[2];
          let rgb = PRINT_AIR, shade = 1;
          const dIn = near ? field.wallDist(x, y, z, W + w) : Infinity;
          if (dIn < W) {
            // perimeters: one extrusion wide each, the outermost apart
            const k = Math.floor(dIn / w), t = dIn / w - k;
            rgb = k === 0 ? PRINT_EXT : PRINT_PER; shade = bead(t); info.skin++;
          } else if (near && field.skin(x, y, z)) {
            // solid layers under top and bottom faces: touching lines at 45°, turning each layer
            const odd = layerOf(h) & 1, r = (((odd ? u - vv : u + vv) / Math.SQRT2) / w) % 1;
            rgb = PRINT_SOLID; shade = bead(r < 0 ? r + 1 : r); info.skin++;
          } else {
            info.core++;
            const c = infillCover(pr.pattern, u, vv, h, d, w, px);
            if (c > 0) {
              const r = Math.min(1, wallDistance(pr.pattern, u, vv, h, d) / (w / 2));
              const s0 = 0.62 + 0.38 * Math.cos(r * Math.PI / 2);
              info.infill += c;
              // edge texels blend into the air between the walls
              const k = 4 * (j * T + i);
              for (let a = 0; a < 3; a++) data[k + a] = Math.round(PRINT_AIR[a] * (1 - c) + PRINT_INFILL[a] * s0 * c);
              data[k + 3] = 255;
              continue;
            }
          }
          const k = 4 * (j * T + i);
          data[k] = Math.round(rgb[0] * shade); data[k + 1] = Math.round(rgb[1] * shade); data[k + 2] = Math.round(rgb[2] * shade); data[k + 3] = 255;
        }
      }
      if (flat && !info.layer) info.layer = Math.min(info.layers, Math.max(1, layerOf(hFlat) + 1));
      const tex = new THREE.DataTexture(data, T, T, THREE.RGBAFormat);
      tex.colorSpace = THREE.SRGBColorSpace;
      // no mipmaps: a texture of any size made from data is left blank by some GPUs when asked for them
      tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
      tex.needsUpdate = true;
      this.printTex.get(mesh)?.dispose();
      this.printTex.set(mesh, tex);
      const mat = mesh.material as THREE.MeshStandardMaterial;
      mesh.geometry = geo;
      mat.vertexColors = false; mat.color.set(0xffffff); mat.map = tex; mat.needsUpdate = true;
      mesh.userData.simCap = "print";
      info.painted++;
    }
    const was = this.printCaps.layer;
    this.printCaps = info;
    v.invalidate();
    if (was !== info.layer) this.renderTree();
  }
  private printCaps = { painted: 0, skin: 0, core: 0, infill: 0, layer: 0, layers: 0, texel: 0 };
  private printGeos = new Map<THREE.Mesh, THREE.BufferGeometry>();
  private printTex = new Map<THREE.Mesh, THREE.Texture>();

  /** Show skin and infill: on a section plane across the part (one is added when none is on). */
  private togglePrintShow() {
    this.printShow = !this.printShow;
    const pr = this.printOf(this.study()), part = this.host.model();
    if (this.printShow && pr && part && !this.host.section.planes.some(p => p.enabled)) {
      // along a layer, as the slicer's preview shows the print; the section's slider then steps through the layers
      this.host.addSection?.([pr.up[0], pr.up[1], pr.up[2]]);
    }
    this.capsSoon();
    this.renderTree();
  }

  /** The printed part's checks on a pass: what fails first and the printed mass. */
  private printChecked(r: PassResult | undefined): PrintCheck | null {
    const st = this.study(), pr = this.printOf(st), m = this.matOf(this.host.doc());
    if (!r?.print || !pr || !m || r.modes) return null;
    // as the safety factor above: a singular peak (a sharp corner) gives way to the highest real one
    const hs = r === this.res?.passes.at(-1) ? this.hotList() : [], real = hs.some(h => h.singular) ? hs.find(h => !h.singular) : undefined;
    return printCheck(real ? { ...r.print, skinVm: Math.min(r.print.skinVm, real.vm) } : r.print, pr, m);
  }

  /** The Study tab's 3D printed section: off = a solid part; on = the slicer's settings and what they make of the part. */
  private printHtml(st: Study, m: MatRef | null): string {
    const pr = this.printOf(st), printed = !!m && /3D printed/i.test(m.name);
    let html = `<div class="sim-sec sim-print"><h4>${esc(t("3D printed"))}</h4><label class="chk" title="${esc(t(PRINT_NOTE))}"><input type="checkbox" data-k="print"${pr ? " checked" : ""} />${esc(t("Printed with infill"))}</label>`;
    if (!pr) return html + (printed ? `<p class="sim-note" data-v="printhint">${esc(t("The material is a printed one. Tick Printed with infill to analyse the walls and the infill as the slicer makes them."))}</p>` : "") + `</div>`;
    const num = (k: string, v: number, unit: string, label: string, min: number, max: number, step: number) =>
      `<label class="pm-field"><span>${esc(t(label))}</span><span class="sim-unit"><input type="number" data-k="${k}" value="${trim(v)}" min="${min}" max="${max}" step="${step}" />${unit ? `<i>${esc(unit)}</i>` : ""}</span></label>`;
    const upKey = UPS.find(([, u]) => u.every((c, i) => Math.abs(c - pr.up[i]) < 1e-6))?.[0];
    const bed = pr.bed && this.host.faceNames().includes(pr.bed) ? pr.bed : undefined;
    html += num("pinfill", pr.infill, "%", "Infill", 0, 100, 5)
      + `<label class="pm-field"><span>${esc(t("Pattern"))}</span><select data-k="ppattern">${PATTERNS.map(p => `<option value="${p}"${p === pr.pattern ? " selected" : ""}>${esc(t(PATTERN_NAME[p]))}</option>`).join("")}</select></label>`
      + `<div class="pm-field sim-walls"><span>${esc(t("Walls"))}</span><span class="sim-unit"><input type="number" data-k="pper" value="${pr.perimeters}" min="0" max="50" step="1" aria-label="${esc(t("Number of walls"))}" /><i>×</i><input type="number" data-k="pwidth" value="${trim(pr.width)}" min="0.05" max="5" step="0.05" aria-label="${esc(t("Line width"))}" /><i>mm</i></span></div>`
      + `<p class="sim-note muted" data-v="pwall">${esc(t("{n} mm thick in all", { n: trim(wallThickness(pr)) }))}</p>`
      + num("ptop", pr.top, "mm", "Top layers", 0, 50, 0.1) + num("pbot", pr.bottom, "mm", "Bottom layers", 0, 50, 0.1)
      + `<label class="pm-field"><span>${esc(t("Up on the bed"))}</span><select data-k="pup">${bed ? `<option value="bed"${!upKey || pr.bed ? " selected" : ""}>${esc(t("Off the picked face"))}</option>` : ""}${UPS.map(([k]) => `<option value="${k}"${!pr.bed && k === upKey ? " selected" : ""}>${k}</option>`).join("")}${!upKey && !bed ? `<option value="" selected>${esc(t("Other"))}</option>` : ""}</select></label>`
      + `<div class="sim-probebar"><button class="btn small${this.pickingBed ? " on" : ""}" data-a="pbed" aria-pressed="${this.pickingBed}">${esc(this.pickingBed ? t("Click the face on the bed…") : t("Pick the bed face"))}</button>`
      + `<button class="btn small${this.printShow ? " on" : ""}" data-a="pshow" aria-pressed="${this.printShow}" title="${esc(t("Cut the part with a section plane and colour the solid walls and the infill"))}">${esc(t("Show walls and infill"))}</button></div>`;
    html += `<p class="sim-note muted" data-v="pbedname">${esc(bed && pr.bed ? t("The picked face lies on the bed. The green arrow points up from it: layers lie square to it.") : t("The green arrow points up from the bed: layers lie square to it."))}</p>`;
    if (this.printShow) {
      const sw = (c: number[], label: string) => `<span class="sim-swl"><i class="sim-sw" style="background:rgb(${c.join(",")})"></i>${esc(t(label))}</span>`;
      const pc = this.printCaps, layer = pc.layer ? t("Layer {n} of {all}, {h} mm up", { n: pc.layer, all: pc.layers, h: (pc.layer * LAYER).toFixed(1) }) : t("Move the cut square to the arrow to see one layer");
      html += `<p class="sim-note muted sim-printkey" data-v="pshownote">${sw(PRINT_EXT, "External perimeter")}${sw(PRINT_PER, "Perimeters")}${sw(PRINT_SOLID, "Solid infill")}${sw(PRINT_INFILL, "Infill")}</p>`
        + `<p class="sim-note muted" data-v="player">${esc(layer)}</p>`;
    }
    const k = coreStiffness(pr), sc = coreStrength(pr), rho = coreDensity(pr);
    html += `<p class="sim-note muted" data-v="pcore">${esc(t("The infill carries {k} % of the stiffness and {s} % of the strength of solid plastic, at {m} % of its weight.", { k: trim(+(100 * k).toPrecision(2)), s: trim(+(100 * sc).toPrecision(2)), m: trim(+(100 * rho).toPrecision(2)) }))}</p>`;
    if (m) {
      const b = bondStrength(pr, m);
      html += `<p class="sim-note muted" data-v="pbond">${b.v > 0 ? esc(b.estimate ? t("Layer bond: about {v} MPa (half the plastic's strength: the material gives no value across the layers).", { v: sig(b.v) }) : t("Layer bond: {v} MPa across the layers.", { v: sig(b.v) })) : esc(t("The material gives no strength: safety factors cannot be worked out."))}</p>`;
    }
    return html + `</div>`;
  }

  /** The printed part's verdict in words (static results). */
  private printResultsHtml(r: PassResult): string {
    const pc = this.printChecked(r), pp = r.print;
    if (!pc || !pp) return "";
    const pr = this.printOf(this.study())!;
    const cell = (v: number | null) => (v == null ? "–" : sig(v));
    const low = (v: number | null) => (v != null && v < 1 ? ' class="sim-low"' : "");
    const verdict = pc.governs === "bond" ? t("The layers give way first: they pull apart at a safety factor of {sf}. Printing the part turned so that the load runs along the layers makes it stronger.", { sf: sig(pc.bond!) })
      : pc.governs === "core" ? t("The infill gives way first, at a safety factor of {sf}. More infill or a stronger pattern helps most.", { sf: sig(pc.core!) })
      : pc.governs === "skin" ? t("The solid walls give way first, at a safety factor of {sf}. More walls or top and bottom layers help most.", { sf: sig(pc.skin!) })
      : t("The material gives no strength: safety factors cannot be worked out.");
    const fails = [pc.skin, pc.core, pc.bond].some(v => v != null && v < 1);
    return `<h5 class="sim-sub">${esc(t("Printed part"))}</h5><p class="sim-note${fails ? " sim-prob" : ""}" data-v="pverdict">${esc(verdict)}</p>`
      + `<h5 class="sim-sub">${esc(t("Safety factor"))}</h5><dl class="sim-kv"><dt>${esc(t("Solid walls"))}</dt><dd data-v="psf-skin"${low(pc.skin)} title="${esc(t("von Mises stress {v} MPa", { v: sig(pp.skinVm) }))}">${cell(pc.skin)}</dd>`
      + `<dt>${esc(t("Infill"))}</dt><dd data-v="psf-core"${low(pc.core)} title="${esc(t("von Mises stress {v} MPa", { v: sig(pp.coreVm) }))}">${cell(pc.core)}</dd>`
      + `<dt>${esc(t("Layer bond"))}</dt><dd data-v="psf-bond"${low(pc.bond)} title="${esc(t("Tension across the layers {v} MPa", { v: sig(pp.bond) }))}">${cell(pc.bond)}${pc.bondEstimate ? " ≈" : ""}</dd>`
      + `</dl><dl class="sim-kv"><dt>${esc(t("Printed mass"))}</dt><dd data-v="pmass" title="${esc(t("Solid {s} cm³, infill {c} cm³ at {i} %", { s: sig(pp.skin / 1000), c: sig(pp.core / 1000), i: trim(pr.infill) }))}">${sig(pc.mass * 1000)} g</dd></dl>`;
  }

  private printState() {
    const st = this.study(), pr = this.printOf(st), last = this.res?.passes.at(-1), pc = this.printChecked(last);
    return pr ? { settings: pr, picking: this.pickingBed, show: this.printShow, caps: this.printCaps, k: coreStiffness(pr), pass: last?.print ?? null, check: pc } : null;
  }

  /** The study's ambient temperature (°C): what a temperature rise is measured from. */
  private ambient(): number { return this.study()?.settings.ambient ?? DEFAULT_AMBIENT; }

  private values(r: PassResult, kind: PlotKind): Float32Array {
    if (kind === "vm" || kind === "temp") return r.vm;
    if (kind === "err") return r.err;
    if (kind === "cstate") return r.cstate ?? new Float32Array(r.vm.length).fill(NaN);
    if (kind === "peq") return r.peq ?? new Float32Array(r.vm.length);
    if (kind === "rise") { const amb = this.ambient(); return Float32Array.from(r.vm, v => v - amb); }
    if (kind === "dmap") { const m = this.mapCompare(); return m && m.c.delta.length === r.vm.length ? m.c.delta : new Float32Array(r.vm.length).fill(NaN); }
    if (kind === "fsf") {
      const out = new Float32Array(r.vm.length), f = this.fatigueOf(this.study());
      for (let i = 0; i < out.length; i++) { const su = this.tensileAt(r, i), c = f ? this.fatigueCurve(f, su) : null; out[i] = c && f ? Math.min(SF_TOP, fatigueFactor(f, c, su, r.vm[i])) : SF_TOP; }
      return out;
    }
    if (kind === "sf") {
      const out = new Float32Array(r.vm.length);
      for (let i = 0; i < out.length; i++) { const sy = this.yieldAt(r, i); out[i] = sy > 0 ? Math.min(SF_TOP, sy / Math.max(r.vm[i], 1e-9)) : SF_TOP; }
      return out;
    }
    const n = r.vm.length, out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = r.u[3 * i], y = r.u[3 * i + 1], z = r.u[3 * i + 2];
      out[i] = kind === "ux" ? x : kind === "uy" ? y : kind === "uz" ? z : Math.hypot(x, y, z);
    }
    return out;
  }

  // ---------- probes ----------

  /** Pins the plotted value at the point of the plot under the pointer. */
  private probeAt(x: number, y: number) {
    const at = this.plotPointAt(x, y);
    if (at) this.setProbes(t("Probe"), list => [...list, at]);
  }

  /** The Probe command of the bar: shows the plot when hidden and turns probing on or off. */
  private probeCommand() {
    const r = this.res?.passes.at(-1);
    if (!r || this.stale()) { toast(t("Solve the study first: a probe reads its results."), "warn"); return; }
    if (r.modes) { toast(this.study()?.kind === "buckling" ? t("Buckling shapes have no scale: probes read static and thermal results.") : t("Mode shapes have no scale: probes read static and thermal results."), "warn"); return; }
    if (!this.plot.on) { this.plot.on = true; this.showPlot(); this.drawMarks(); }
    this.pathing = false; this.pathFirst = null; this.drawPath();
    this.setProbing(!this.probing);
    this.renderAll();
  }

  /** The bar's Probe button, beside Results. */
  private probeButton(btn: (id: string, label: string, title: string, o?: { on?: boolean; dis?: boolean; why?: string }) => string, busy: boolean, thermal: boolean): string {
    const r = this.res?.passes.at(-1), fresh = !!r && !this.stale();
    const why = busy ? "" : !fresh ? t("Solve the study first") : r!.modes ? t("Mode shapes have no values to read") : "";
    return btn("probe", t("Probe"), t(thermal ? "Click the result plot to read the temperature at a point" : "Click the result plot to read the stress, displacement or safety factor at a point"), { on: this.probing && fresh, dis: busy || !!why, why });
  }

  /** Turns probing on or off: the legend's and the bar's buttons, the cursor and the value under the pointer. */
  private setProbing(on: boolean) {
    if (this.probing === on) return;
    this.probing = on;
    if (on) { this.pathing = false; this.pathFirst = null; }
    this.hideHover();
    this.renderLegend();
    this.renderBar();
    window.dispatchEvent(new Event("sim-probing"));
  }

  private hoverEl: HTMLElement | null = null;
  private hintWas = false;
  private hoverAt: { x: number; y: number } | null = null;
  private hoverFrame = 0;

  /** While probing, the plotted value under the pointer, before it is pinned. */
  private hoverProbe(e: PointerEvent) {
    if (!this.probing || !this.saved || this.edit || e.buttons) { this.hideHover(); return; }
    this.hoverAt = { x: e.clientX, y: e.clientY };
    if (this.hoverFrame) return;
    this.hoverFrame = requestAnimationFrame(() => {
      this.hoverFrame = 0;
      const at = this.hoverAt, hit = at && this.probing ? this.plotHit(at.x, at.y) : null, a = this.vals;
      if (!at || !hit || !a) { this.hideHover(); return; }
      // the contact state is a category: the nearest corner's, never a blend
      const cs = this.plot.kind === "cstate", v = cs ? a[hit.i[hit.w.indexOf(Math.max(...hit.w))]] : valueAt(a, { i: hit.i, w: hit.w, d: 0 });
      if (!Number.isFinite(v)) { this.hideHover(); return; }
      const [unit, f] = this.plotUnit();
      if (!this.hoverEl) {
        const el = this.hoverEl = document.createElement("div");
        el.id = "sim-hoverval"; el.className = "sim-probe sim-hover"; el.setAttribute("aria-hidden", "true");
        $("#viewport").appendChild(el);
      }
      const vp = $("#viewport").getBoundingClientRect();
      this.hoverEl.innerHTML = cs ? `<i></i><span>${esc(t(CSTATE_TEXT[v] ?? ""))}</span>` : `<i></i><span translate="no">${sig(v * f)}${unit ? ` ${esc(unit)}` : ""}</span>`;
      this.hoverEl.style.left = `${at.x - vp.left}px`;
      this.hoverEl.style.top = `${at.y - vp.top}px`;
      this.hoverEl.hidden = false;
    });
  }

  private hideHover() {
    this.hoverAt = null;
    if (this.hoverEl) this.hoverEl.hidden = true;
  }

  /** The plot triangle under the pointer (its three vertices) and the point's weights in it. */
  private plotHit(x: number, y: number): { i: [number, number, number]; w: [number, number, number] } | null {
    const ov = this.overlay, v = this.host.viewer;
    if (!ov) return null;
    const r = v.renderer.domElement.getBoundingClientRect();
    const rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), v.camera);
    const hits: THREE.Intersection[] = [];
    THREE.Mesh.prototype.raycast.call(ov, rc, hits);
    hits.sort((a, b) => a.distance - b.distance);
    const h = hits.find(q => !v.clipPlanes.some(pl => pl.distanceToPoint(q.point) < 0)), f = h?.face;
    if (!h || !f) return null;
    const pa = ov.geometry.getAttribute("position"), P = (i: number) => new THREE.Vector3().fromBufferAttribute(pa, i);
    const w = THREE.Triangle.getBarycoord(ov.worldToLocal(h.point.clone()), P(f.a), P(f.b), P(f.c), new THREE.Vector3());
    return w ? { i: [f.a, f.b, f.c], w: [w.x, w.y, w.z] } : null;
  }

  /** The point of the undeformed model under the pointer, on the plot. */
  private plotPointAt(x: number, y: number): [number, number, number] | null {
    const h = this.plotHit(x, y), p0 = this.res?.mesh.pos;
    if (!h || !p0) return null;
    // kept as a point of the undeformed model, so it is read again after every solve
    return [0, 1, 2].map(c => h.w[0] * p0[3 * h.i[0] + c] + h.w[1] * p0[3 * h.i[1] + c] + h.w[2] * p0[3 * h.i[2] + c]) as [number, number, number];
  }

  // ---------- results along a path (FR-RES-031) ----------

  private pathClick(x: number, y: number) {
    const p = this.plotPointAt(x, y);
    if (!p) return;
    if (!this.pathFirst) { this.pathFirst = p; this.drawPath(); this.renderLegend(); return; }
    const a = this.pathFirst;
    if (pathLength(a, p) < 1e-6 * this.host.viewer.modelSize) return;
    this.pathing = false; this.pathFirst = null;
    this.setPath(t("Path"), [a, p]);
  }

  private setPath(label: string, path: [[number, number, number], [number, number, number]] | null) {
    const sid = this.study()?.id;
    if (!sid) return;
    this.host.change(label, d => {
      const s = d.studies?.find(x => x.id === sid);
      if (!s) return;
      if (path) s.path = path; else delete s.path;
    });
    this.syncPath();
    this.renderAll();
  }

  /**
   * Reads the results along the study's path: at once from the plot's surface (right for a path on the surface),
   * then from the solver's kept solution when there is one, which also holds inside the part.
   */
  private syncPath() {
    const st = this.study(), res = this.res, r = res?.passes.at(-1), path = st?.path;
    const usable = !!path && !!res && !!r && !r.modes && !this.stale();
    const sol = usable ? this.job() : 0;
    const key = usable ? `${res!.key}|${r!.pass}|${JSON.stringify(path)}|${sol}|${res!.cases ? this.caseSel : ""}` : "";
    if (key === this.pathKey) { this.drawPath(); return; }
    this.pathKey = key;
    if (!usable || !path || !res || !r) { this.pathData = null; this.drawPath(); return; }
    const pos = pathPoints(path[0], path[1]), n = pos.length / 3, pm = res.mesh, tol = 1e-3 * this.host.viewer.modelSize;
    const vm = new Float32Array(n), u = new Float32Array(3 * n), near = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const at = locate(pm.pos, pm.index, [pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]]);
      if (!at) continue;
      near[i] = at.d <= tol ? 1 : 0;
      vm[i] = valueAt(r.vm, at);
      for (let c = 0; c < 3; c++) u[3 * i + c] = valueAt(r.u, at, 3, c);
    }
    this.pathData = { rows: pathRows(pos, vm, u, near), source: "surface" };
    this.drawPath();
    if (!sol) return;
    void this.client.sample(Float32Array.from(pos), 0, true, sol).then(s => {
      if (!s || this.pathKey !== key) return;
      const ok = Uint8Array.from(near, (v, i) => (v || s.solid?.[i] ? 1 : 0));
      this.pathData = { rows: pathRows(pos, s.vm, s.u, ok), source: "solution" };
      this.drawPath();
      this.renderAll();
    });
  }

  /** The path (or its first picked point) on the model, while a plot is shown. */
  private drawPath() {
    if (this.pathMark) { this.pathMark.removeFromParent(); this.pathMark.traverse(o => { const m = o as THREE.Line; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); }); this.pathMark = null; }
    const part = this.host.model(), path = this.study()?.path, pts = this.pathFirst ? [this.pathFirst] : path && !this.pathing ? path : [];
    if (!part || !this.saved || !pts.length) { this.host.viewer.invalidate(); return; }
    // on a plot drawn deformed the path moves with the part
    const rows = pts.length > 1 && this.usedScale > 0 ? this.pathData?.rows : undefined, k = this.usedScale;
    const line = rows ? rows.flatMap(r => [r.at[0] + k * r.u[0], r.at[1] + k * r.u[1], r.at[2] + k * r.u[2]]) : pts.flat(), ends = pts.length > 1 ? [...line.slice(0, 3), ...line.slice(-3)] : line;
    const g = new THREE.Group(), geo = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(line), 3));
    if (pts.length > 1) g.add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color: PATH_COLOR, depthTest: false, transparent: true })));
    g.add(new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(ends), 3)), new THREE.PointsMaterial({ color: PATH_COLOR, size: 9, sizeAttenuation: false, depthTest: false, transparent: true })));
    g.traverse(o => { o.renderOrder = 3200; o.raycast = () => {}; });
    g.userData.simPath = pts.length;
    part.frame.add(g);
    this.pathMark = g;
    this.host.viewer.invalidate();
  }

  /** The values of the shown result along the path, in the solver's units. */
  private pathValues(): { d: Float32Array; v: Float32Array; ok: Uint8Array } | null {
    const rows = this.pathData?.rows;
    if (!rows?.length) return null;
    const n = rows.length, vm = new Float32Array(n), u = new Float32Array(3 * n), err = new Float32Array(n);
    rows.forEach((r, i) => { vm[i] = r.vm; u.set(r.u, 3 * i); });
    const kind = this.plot.kind === "err" ? "vm" : this.plot.kind;
    return { d: Float32Array.from(rows, r => r.d), v: this.values({ u, vm, err } as PassResult, kind), ok: Uint8Array.from(rows, r => (r.ok ? 1 : 0)) };
  }

  private pathHtml(): string {
    const pv = this.pathValues(), st = this.study();
    if (!pv || !st?.path || !this.pathData) return "";
    const kind = this.plot.kind === "err" ? "vm" : this.plot.kind, uf = UNITS[units.current].f;
    const [unit, f] = kind === "vm" ? ["MPa", 1] : isSf(kind) ? ["", 1] : [units.current, uf];
    const c = pathChart(pv.d, pv.v, pv.ok), label = t(PLOTS.find(p => p[0] === kind)?.[1] ?? "");
    return `<h5 class="sim-sub">${esc(t("Results along the path"))}</h5>`
      + (c ? pathChartSvg(c, label, v => sig(v * f), `${sig(c.length * uf)} ${units.current}`) : `<p class="sim-note muted">${esc(t("The path does not pass through the part."))}</p>`)
      + (c ? `<p class="sim-note muted" data-v="pathinfo">${esc(label)}${unit ? `, ${esc(unit)}` : ""}: ${sig(c.lo * f)} … ${sig(c.hi * f)}</p>` : "")
      + (this.pathData.source === "surface" ? `<p class="sim-note muted" data-v="pathsurface">${esc(t("Values at the nearest point of the surface. Solve again for the values inside the part."))}</p>` : "")
      + `<div class="sim-probebar"><button class="btn small" data-a="pathcsv" title="${esc(t("Save the places and values along the path as a CSV file"))}">${esc(t("Export CSV"))}</button><button class="btn small" data-a="rmpath">${esc(t("Remove path"))}</button></div>`;
  }

  private exportPath() {
    const doc = this.host.doc(), st = this.study(), rows = this.pathData?.rows;
    if (!doc || !st || !rows) return;
    download(new Blob([pathCsv(rows, !!this.res?.passes.at(-1)?.thermal)], { type: "text/csv" }), `${`${doc.name}-${st.name}`.replace(/[\\/:*?"<>|]+/g, "_")}-path.csv`);
  }

  /** Changes the study's probes (one undo step) and shows them. */
  private setProbes(label: string, fn: (list: [number, number, number][]) => [number, number, number][]) {
    const sid = this.study()?.id;
    if (!sid) return;
    this.host.change(label, d => {
      const s = d.studies?.find(x => x.id === sid);
      if (!s) return;
      const list = fn(s.probes ?? []);
      if (list.length) s.probes = list; else delete s.probes;
    });
    this.syncProbes();
    this.drawProbes();
    this.renderLegend();
    this.renderStatus();
  }

  /** Finds the study's probes on the plot mesh of the results. */
  private syncProbes() {
    const pm = this.res?.mesh, list = this.study()?.probes ?? [];
    const key = pm ? `${pm.pos.length}|${JSON.stringify(list)}` : "";
    if (key === this.probeKey && this.probes.length === (pm ? list.length : 0)) return;
    this.probeKey = key;
    this.probes = pm ? list.map(p => locate(pm.pos, pm.index, p)).filter((x): x is Located => !!x) : [];
  }

  private probeValue(p: Located) {
    const a = this.vals;
    return a ? valueAt(a, p) : NaN;
  }

  /** Every probe's place and results of the last pass, as CSV (null without results). */
  private probeTable(): string | null {
    const r = this.res?.passes.at(-1), pm = this.res?.mesh;
    if (!r || !pm || this.stale() || !this.probes.length) return null;
    return probeCsv(this.probes.map(p => {
      const vm = valueAt(r.vm, p), sy = this.yieldAt(r, p.i[0]);
      return { at: [0, 1, 2].map(c => valueAt(pm.pos, p, 3, c)), vm, u: [valueAt(r.u, p, 3, 0), valueAt(r.u, p, 3, 1), valueAt(r.u, p, 3, 2)], sf: sy > 0 ? sy / Math.max(vm, 1e-9) : null };
    }), !!r.thermal);
  }

  /** The probes as a table in the Study tab: place, stress, displacement, safety factor. */
  private probesHtml(): string {
    const r = this.res?.passes.at(-1), pm = this.res?.mesh;
    if (!r || !pm || this.stale() || !this.probes.length || r.modes) return "";
    const uf = UNITS[units.current].f;
    const place = (x: number) => String(Number((x * uf).toFixed(3)));
    // the safety factor is in the CSV; the side panel is too narrow for one more column
    return `<h5 class="sim-sub">${esc(t("Probes"))}</h5><div class="sim-wide"><table class="sim-ptable"><thead><tr><th>#</th><th>X, Y, Z, ${esc(units.current)}</th><th>${r.thermal ? `${esc(t("Temperature"))}, °C` : `${esc(t("von Mises stress"))}, MPa`}</th><th>${r.thermal ? `${esc(t("Heat flux"))}, W/m²` : `${esc(t("Displacement"))}, ${esc(units.current)}`}</th><th></th></tr></thead><tbody>`
      + this.probes.map((p, i) => {
        const vm = valueAt(r.vm, p), u = Math.hypot(valueAt(r.u, p, 3, 0), valueAt(r.u, p, 3, 1), valueAt(r.u, p, 3, 2));
        return `<tr data-probe-row="${i}"><td>${i + 1}</td><td>${[0, 1, 2].map(c => place(valueAt(pm.pos, p, 3, c))).join(", ")}</td><td>${sig(vm)}</td><td>${sig(u * (r.thermal ? 1e6 : uf))}</td>`
          + `<td><button class="sim-x" data-a="rmprobe" data-i="${i}" title="${esc(t("Remove probe"))}" aria-label="${esc(t("Remove probe"))}">×</button></td></tr>`;
      }).join("") + `</tbody></table></div><button class="btn small" data-a="probecsv" title="${esc(t("Save the probes' places and values as a CSV file"))}">${esc(t("Export CSV"))}</button>`;
  }

  private exportProbes() {
    const doc = this.host.doc(), st = this.study(), csv = this.probeTable();
    if (!doc || !st || !csv) return;
    download(new Blob([csv], { type: "text/csv" }), `${`${doc.name}-${st.name}`.replace(/[\\/:*?"<>|]+/g, "_")}-probes.csv`);
  }

  /** The plotted quantity's unit and the factor from the solver's units to it. */
  private plotUnit(): [string, number] {
    const k = this.plot.kind;
    if (this.res?.passes.at(-1)?.modes) return ["", 1];
    if (k === "temp") return ["°C", 1];
    if (k === "rise" || k === "dmap") return ["K", 1];
    if (k === "flux") return ["W/m²", 1e6];
    if (k === "peq") return ["%", 100];
    return k === "vm" ? ["MPa", 1] : isSf(k) ? ["", 1] : k === "err" ? ["%", 1] : [units.current, UNITS[units.current].f];
  }

  /** Triangles of the plot that are drawn (a component shown alone leaves the others out). */
  /** The box of the plot as drawn (its own triangles only), in the model's coordinates. */
  private plotBox(): number[] | null {
    const g = this.overlay?.geometry, ix = g?.getIndex(), pa = g?.getAttribute("position");
    if (!ix || !pa) return null;
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = 0; i < ix.count; i += 3) {
      if (ix.getX(i) === ix.getX(i + 1)) continue;
      for (let j = 0; j < 3; j++) { const v = ix.getX(i + j), q = [pa.getX(v), pa.getY(v), pa.getZ(v)]; for (let c = 0; c < 3; c++) { if (q[c] < b[c]) b[c] = q[c]; if (q[c] > b[3 + c]) b[3 + c] = q[c]; } }
    }
    return Number.isFinite(b[0]) ? b : null;
  }

  private drawnTris(): number {
    const ix = this.overlay?.geometry.getIndex();
    if (!ix) return 0;
    let n = 0;
    for (let i = 0; i < ix.count; i += 3) if (ix.getX(i) !== ix.getX(i + 1)) n++;
    return n;
  }

  /** The solver domain shown alone, -1 when all components are shown (or the results have none). */
  private aloneDom(): number {
    const r = this.res, last = r?.passes.at(-1);
    return r?.comps && last?.dom && !last.modes && this.compSel >= 0 && this.compSel < r.comps.length ? this.compSel : -1;
  }

  /** An assembly's results per component (FR-CON-030): empty for a part or a modal study. */
  private compRows(): CompRow[] {
    const r = this.res, last = r?.passes.at(-1);
    if (!r?.comps || !last?.dom || last.modes) return [];
    return componentRows(last.dom, last.vm, last.u, r.comps.length, r.bodyMats?.map(b => b.sy) ?? []);
  }

  /** The table of results per component: a row shows its component alone. */
  private compTableHtml(): string {
    const r = this.res, rows = this.compRows();
    if (!r?.comps || rows.length < 2) return "";
    const uf = UNITS[units.current].f, alone = this.aloneDom(), sf = rows.some(x => x.sf != null), at = new Map(rows.map(x => [x.d, x]));
    return `<h5 class="sim-sub">${esc(t("By component"))}</h5><table class="sim-passes sim-comptable"><thead><tr><th>${esc(t("Component"))}</th><th title="${esc(t("von Mises stress"))}">${esc(t("Stress"))}, MPa</th><th title="${esc(t("Displacement"))}">${esc(t("Displ."))}, ${esc(units.current)}</th>${sf ? `<th title="${esc(t("Lowest safety factor (yield)"))}">${esc(t("SF"))}</th>` : ""}</tr></thead><tbody>`
      + this.partRowsHtml(r, rows.map(x => x.d), d => at.get(d)?.maxVm ?? -Infinity, (d, cls) => { const x = at.get(d)!; return `<tr data-a="rcomp" data-rcomp="${x.d}" tabindex="0" class="${x.d === alone ? "sel" : ""}${cls}"><td translate="no" title="${esc(r.comps![x.d].name)}">${esc(r.comps![x.d].name)}</td><td${r.bodyMats?.[x.d]?.rigid ? ' data-v="crigid"' : ""}>${r.bodyMats?.[x.d]?.rigid ? esc(t("Rigid").toLowerCase()) : sig(x.maxVm)}</td><td>${sig(x.maxU * uf)}</td>${sf ? `<td${x.sf != null && x.sf < 1 ? ' class="sim-low"' : ""}>${x.sf == null ? "–" : sig(x.sf)}</td>` : ""}</tr>`; },
        g => { const xs = g.ds.map(d => at.get(d)!), rigid = g.ds.every(d => r.bodyMats?.[d]?.rigid), sfs = xs.map(x => x.sf).filter((v): v is number => v != null), low = sfs.length ? Math.min(...sfs) : null;
          return `<td>${rigid ? esc(t("Rigid").toLowerCase()) : sig(Math.max(...xs.filter(x => !r.bodyMats?.[x.d]?.rigid).map(x => x.maxVm)))}</td><td>${sig(Math.max(...xs.map(x => x.maxU)) * uf)}</td>${sf ? `<td${low != null && low < 1 ? ' class="sim-low"' : ""}>${low == null ? "–" : sig(low)}</td>` : ""}`; },
        g => g.ds.some(d => (at.get(d)?.sf ?? Infinity) < 1)) + `</tbody></table>`
      + `<p class="sim-note muted" data-v="compnote">${alone >= 0 ? `${esc(t("Showing {name} alone, on its own colour scale.", { name: r.comps[alone].name }))} <button class="btn small" data-a="rcompall">${esc(t("Show all"))}</button>` : esc(t("Click a row to show that component alone."))}</p>`;
  }

  /** Back to every component's results with nothing picked (a component shown alone, a hot spot or hottest point). */
  private showWhole() {
    this.compSel = -1; this.hotSel = -1; this.thotSel = -1;
    this.showPlot();
    this.renderAll();
  }

  /** Shows one component's results alone (the same again: all of them). */
  private pickComp(d: number) {
    this.compSel = d === this.compSel ? -1 : d;
    if (!this.plot.on) this.plot.on = true;
    this.showPlot();
    this.renderAll();
  }

  /** The hot spots of the last pass: the highest stress peaks, likely singularities flagged. */
  private hotList(): HotSpot[] {
    const r = this.res;
    if (!r || !r.passes.length || r.passes[0].modes || r.passes[0].thermal) return [];
    if (this.hot?.res !== r || this.hot.n !== r.passes.length) this.hot = { res: r, n: r.passes.length, list: hotSpots(r.mesh.pos, r.mesh.index, r.passes, this.host.viewer.modelSize / 12, 5, Infinity, r.mesh.sing) };
    return this.hot.list;
  }

  /** A steady thermal result's hottest points and sharp corners of the heat flux; null for other results. */
  private thermalHot(): ThermalHot | null {
    const r = this.res, last = r?.passes.at(-1);
    if (!r || !last?.thermal || r.tr || this.enveloped || this.stale()) return null;
    if (this.thot?.passes !== r.passes || this.thot.n !== r.passes.length) this.thot = { passes: r.passes, n: r.passes.length, list: thermalHotSpots(r.mesh.pos, r.mesh.index, r.passes, this.host.viewer.modelSize / 12) };
    return this.thot.list;
  }

  /** Labels of the highest and lowest values, and of the hot spots on a stress plot. */
  private peakLabels(): { v: number; html: string }[] {
    const a = this.vals;
    if (!a || !this.plot.marks || this.res?.passes.at(-1)?.modes || this.plot.kind === "cstate") return [];
    const [unit, f] = this.plotUnit(), show = sigBetween(this.range[0] * f, this.range[1] * f), val = (x: number) => `${show(x * f)}${unit ? ` ${esc(unit)}` : ""}`;
    const out: { v: number; html: string }[] = [];
    const sing = esc(t("Stress singularity: value depends on refinement"));
    const mk = this.mask;
    let lo = -1, hi = -1;
    for (let i = 0; i < a.length; i++) { if ((mk && !mk[i]) || !Number.isFinite(a[i])) continue; if (lo < 0 || a[i] < a[lo]) lo = i; if (hi < 0 || a[i] > a[hi]) hi = i; }
    if (lo < 0) return [];
    const label = (cls: string, key: string, text: string, v: number, warn = false, tip = sing) => out.push({ v, html: `<div class="sim-probe sim-peak ${cls}${warn ? " warn" : ""}" data-peak="${key}"${warn ? ` title="${tip}"` : ""}><i></i><span>${warn ? "⚠ " : ""}${text}</span></div>` });
    const th = this.plot.kind === "temp" || this.plot.kind === "rise" || this.plot.kind === "flux" ? this.thermalHot() : null;
    if (this.plot.kind === "vm") {
      // a load step before full load: the hot spots are those of full load, so only the step's own highest value
      const hs = this.midStep() ? [] : this.hotList(), top = hs.findIndex(h => !h.singular);
      hs.forEach((h, i) => { if (mk && !mk[h.v]) return; if (h.singular || i === top || i === this.hotSel) label("hot", `h${i}`, `${i === top ? esc(t("Max")) : `<b>${i + 1}</b>`} <span translate="no">${val(h.vm)}</span>`, h.v, h.singular); });
      if (!hs.length || (mk && !hs.some(h => mk[h.v]))) label("max", "max", `${esc(t("Max"))} <span translate="no">${val(a[hi])}</span>`, hi);
    } else if (isSf(this.plot.kind)) label("min", "min", `${esc(t("Min"))} <span translate="no">${val(a[lo])}</span>`, lo);
    else if (th && this.plot.kind === "flux") {
      // sharp corners first; the highest flux away from them is the real one (FR-TRES-003)
      const tip = esc(t("Heat flux at a sharp corner: value depends on refinement"));
      th.corners.forEach((h, i) => { if (!mk || mk[h.v]) label("hot", `f${i}`, `<span translate="no">${val(a[h.v])}</span>`, h.v, true, tip); });
      const away = (i: number) => !th.sharp[i];
      let top = -1;
      for (let i = 0; i < a.length; i++) if ((!mk || mk[i]) && Number.isFinite(a[i]) && away(i) && (top < 0 || a[i] > a[top])) top = i;
      if (top >= 0) label("max", "max", `${esc(t("Max"))} <span translate="no">${val(a[top])}</span>`, top);
    } else if (th) {
      label("max", "max", `${esc(t("Max"))} <span translate="no">${val(a[hi])}</span>`, hi);
      const h = th.temps[this.thotSel];
      if (h && this.thotSel > 0 && (!mk || mk[h.v])) label("hot", `t${this.thotSel}`, `<b>${this.thotSel + 1}</b> <span translate="no">${val(a[h.v])}</span>`, h.v);
      label("min", "min", `${esc(t("Min"))} <span translate="no">${val(a[lo])}</span>`, lo);
    } else {
      label("max", "max", `${esc(t("Max"))} <span translate="no">${val(a[hi])}</span>`, hi);
      if (a[lo] < 0 || this.plot.kind === "temp" || this.plot.kind === "rise" || this.plot.kind === "dmap") label("min", "min", `${esc(t("Min"))} <span translate="no">${val(a[lo])}</span>`, lo);
    }
    return out;
  }

  /** Labels on the plot (pinned probes, highest and lowest values, hot spots), kept on their points as the view moves. */
  private drawProbes() {
    const peaks = this.saved && this.overlay ? this.peakLabels() : [];
    const show = !!this.saved && !!this.overlay && this.probes.length + peaks.length > 0;
    if (!show) { this.probeLayer?.replaceChildren(); this.pins = []; return; }
    if (!this.probeLayer) {
      const el = this.probeLayer = document.createElement("div");
      el.id = "sim-probes";
      $("#viewport").appendChild(el);
      el.addEventListener("click", e => {
        const b = (e.target as HTMLElement).closest<HTMLElement>("[data-rm]");
        if (b) { const k = Number(b.dataset.rm); this.setProbes(t("Remove probe"), list => list.filter((_, i) => i !== k)); }
      });
      this.host.viewer.onRender(() => this.placeProbes());
    }
    const [unit, f] = this.plotUnit();
    this.probeLayer.innerHTML = this.probes.map((p, i) => `<div class="sim-probe" data-probe="${i}"><i></i><span translate="no">${sig(this.probeValue(p) * f)}${unit ? ` ${esc(unit)}` : ""}</span>`
      + `<button data-rm="${i}" title="${esc(t("Remove probe"))}" aria-label="${esc(t("Remove probe"))}">×</button></div>`).join("") + peaks.map(p => p.html).join("");
    this.pins = [...this.probes, ...peaks.map(p => ({ i: [p.v], w: [1] }))];
    this.placeProbes();
  }

  private placeProbes() {
    const el = this.probeLayer, ov = this.overlay;
    if (!el || !ov || !el.childElementCount) return;
    const v = this.host.viewer, c = v.renderer.domElement, pa = ov.geometry.getAttribute("position");
    const q = new THREE.Vector3(), s = new THREE.Vector3();
    this.pins.forEach((p, k) => {
      const d = el.children[k] as HTMLElement | undefined;
      if (!d) return;
      s.set(0, 0, 0);
      for (let j = 0; j < p.i.length; j++) s.addScaledVector(q.fromBufferAttribute(pa, p.i[j]), p.w[j]);
      ov.localToWorld(s).project(v.camera);
      d.style.left = `${c.offsetLeft + ((s.x + 1) / 2) * c.clientWidth}px`;
      d.style.top = `${c.offsetTop + ((1 - s.y) / 2) * c.clientHeight}px`;
      d.hidden = s.z > 1 || s.z < -1 || !!(this.partOf && this.pose.off[this.partOf[p.i[0]]]);
    });
  }

  private disposePlot() {
    if (this.anim) { cancelAnimationFrame(this.anim.raf); this.anim = null; }
    if (this.overlay) {
      for (const c of this.overlay.children) if (c.userData.simArrows) (c as THREE.LineSegments).geometry.dispose();
      this.overlay.removeFromParent(); this.overlay.geometry.dispose(); this.overlay = null;
    }
    this.arrows = 0;
    for (const m of this.mats) m.dispose();
    this.mats = [];
    this.mask = null;
    this.posed = null;
    this.partOf = null;
    this.pose = { key: "", tfs: [], off: [], moved: 0 };
  }

  /**
   * Heat flux arrows (FR-TRES-001) on the drawn triangles of the plot, as a child of the overlay so they go with it;
   * a transient result keeps the flux of its last time.
   */
  private drawArrows() {
    const ov = this.overlay, last = this.res?.passes.at(-1), pm = this.res?.mesh;
    for (const c of [...(ov?.children ?? [])]) if (c.userData.simArrows) { c.removeFromParent(); (c as THREE.LineSegments).geometry.dispose(); }
    this.arrows = 0;
    if (!ov || !last?.thermal || !pm || !this.plot.vectors || last.u.length !== pm.pos.length) return;
    const ix = ov.geometry.getIndex();
    if (!ix) return;
    const a = fluxArrows(pm.pos, pm.nrm, last.u, ix.array as ArrayLike<number>);
    if (!a.at.length) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(a.lines, 3));
    const mat = new THREE.LineBasicMaterial({ color: 0x14181f });
    mat.clippingPlanes = this.host.viewer.clipPlanes;
    this.mats.push(mat);
    const lines = new THREE.LineSegments(geo, mat);
    lines.userData.simArrows = a.at.length;
    lines.raycast = () => {};
    ov.add(lines);
    this.arrows = a.at.length;
    this.host.viewer.invalidate();
  }

  /** A result plot is on the model. */
  get plotting() { return !!this.saved || !!this.topo?.drawn; }

  // ---------- results on section planes (FR-RES-030) ----------

  /** The shown plot can be carried onto the section caps: a static result whose solution the worker still holds. */
  private capsPaintable() {
    // components moved apart (an exploded view) are cut where they are shown, not where they were analysed
    return !!this.saved && !!this.res && !this.res.passes.at(-1)?.modes && !!this.job() && !this.pose.moved;
  }

  /** The plot came, went or changed: the section caps are made again (plain), then painted if they can be. */
  private capsSoon() {
    if (this.capsQueued) return;
    this.capsQueued = true;
    queueMicrotask(() => {
      this.capsQueued = false;
      if (this.host.section.planes.some(p => p.enabled)) this.host.section.rebuild();
    });
  }

  private capsChanged(caps: { mesh: THREE.Mesh }[]) {
    this.caps = caps;
    for (const [m, g] of this.capGeos) if (!caps.some(c => c.mesh === m)) { g.dispose(); this.capGeos.delete(m); }
    for (const [m, g] of this.printGeos) if (!caps.some(c => c.mesh === m)) { g.dispose(); this.printGeos.delete(m); this.printTex.get(m)?.dispose(); this.printTex.delete(m); }
    if (!this.capGeos.size) this.capInfo = { painted: 0, points: 0, hit: 0, min: 0, max: 0 };
    const note = !!this.saved && !this.printShow && caps.length > 0 && !this.running && !this.res?.passes.at(-1)?.modes && !this.capsPaintable();
    if (note !== this.capNote) { this.capNote = note; this.renderLegend(); }
    if (caps.length && this.capsPaintable()) void this.paintCaps();
    else if (caps.length && this.printShow && this.printOf(this.study())) this.paintPrintCaps();
  }

  /** Colours every section cap by the shown result, read from the solution inside the body. */
  private async paintCaps() {
    if (this.capBusy) { this.capAgain = true; return; }
    this.capBusy = true;
    try {
      do {
        this.capAgain = false;
        const v = this.host.viewer, part = this.host.model();
        if (!part) return;
        const size = v.modelSize * 1.3, back = new THREE.Matrix4().copy(part.frame.matrixWorld).invert();
        const info = { painted: 0, points: 0, hit: 0, min: Infinity, max: -Infinity };
        for (const cap of [...this.caps]) {
          const mesh = cap.mesh;
          let geo = this.capGeos.get(mesh);
          if (!geo || geo.getAttribute("position").count !== (CAP_GRID + 1) ** 2) {
            geo = new THREE.PlaneGeometry(size, size, CAP_GRID, CAP_GRID);
            geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(3 * geo.getAttribute("position").count), 3));
          }
          const pa = geo.getAttribute("position"), n = pa.count, pos = new Float32Array(3 * n), p = new THREE.Vector3();
          mesh.updateMatrixWorld(true);
          const m = new THREE.Matrix4().multiplyMatrices(back, mesh.matrixWorld);
          for (let i = 0; i < n; i++) { p.fromBufferAttribute(pa, i).applyMatrix4(m); pos[3 * i] = p.x; pos[3 * i + 1] = p.y; pos[3 * i + 2] = p.z; }
          const kind = this.plot.kind, range = this.range, res = this.res;
          const s = await this.client.sample(pos, this.usedScale, false, this.job());
          if (!s || !this.capsPaintable() || this.res !== res || !this.caps.some(c => c.mesh === mesh)) continue;
          const val = Float32Array.from(this.values({ u: s.u, vm: s.vm, err: s.err } as PassResult, kind)), hit = s.hit, w = CAP_GRID + 1;
          for (let i = 0; i < n; i++) if (hit[i]) { info.hit++; if (val[i] < info.min) info.min = val[i]; if (val[i] > info.max) info.max = val[i]; }
          // points just outside the body's cells take a neighbour's value, so the cut's rim is not washed out
          for (let k = 0; k < 2; k++) {
            const was = Uint8Array.from(hit);
            for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
              const o = j * w + i;
              if (was[o]) continue;
              let sum = 0, cnt = 0;
              if (i > 0 && was[o - 1]) { sum += val[o - 1]; cnt++; }
              if (i < w - 1 && was[o + 1]) { sum += val[o + 1]; cnt++; }
              if (j > 0 && was[o - w]) { sum += val[o - w]; cnt++; }
              if (j < w - 1 && was[o + w]) { sum += val[o + w]; cnt++; }
              if (cnt) { val[o] = sum / cnt; hit[o] = 1; }
            }
          }
          const ca = geo.getAttribute("color") as THREE.BufferAttribute, col = ca.array as Float32Array, sf = isSf(kind), span = range[1] - range[0] || 1;
          for (let i = 0; i < n; i++) { const x = Math.max(0, Math.min(1, (val[i] - range[0]) / span)); ramp(sf ? 1 - x : x, col, 3 * i); }
          ca.needsUpdate = true;
          if (mesh.geometry !== geo) {
            mesh.geometry = geo;
            this.capGeos.set(mesh, geo);
            const mat = mesh.material as THREE.MeshStandardMaterial;
            mat.vertexColors = true; mat.color.set(0xffffff); mat.map = null; mat.needsUpdate = true;
            mesh.userData.simCap = true;
          }
          info.painted++; info.points += n;
        }
        if (info.painted) this.capInfo = info.hit ? info : { ...info, min: 0, max: 0 };
        this.host.viewer.invalidate();
      } while (this.capAgain);
    } finally { this.capBusy = false; }
  }

  private clearPlot() {
    const was = !!this.saved;
    if (this.saved) {
      const s = this.saved;
      for (const m of s.meshes) m.mesh.material = m.mat;
      this.saved = null;
    }
    this.disposePlot();
    this.drawProbes();
    if (was) { this.host.redraw(); this.capsSoon(); this.drawPath(); }
    this.host.viewer.invalidate();
  }

  /**
   * Colours the model by the chosen result of the last pass, on the refined plot mesh. The model itself is hidden
   * under it, or stays as a ghost when the plot is drawn deformed.
   */

  /** Transient results: shows output time `i` (FR-TRES-006): the shown pass becomes that time's temperatures. */
  private useFrame(r: Results, i: number) {
    const full = r.tr ?? r.passes.at(-1);
    if (!full?.transient) return;
    r.tr = full;
    const T = full.transient, k = Math.max(0, Math.min(T.times.length - 1, i));
    this.frame = k;
    const comps = T.cstats?.[k] ? frameComps(T.cstats[k], (full.thermal?.comps ?? []).map(c => c.power)) : full.thermal?.comps;
    r.passes[r.passes.length - 1] = { ...full, vm: T.frames[k], maxVm: T.max[k], thermal: { ...full.thermal!, min: T.min[k], max: T.max[k], applied: T.put[k], ...(comps ? { comps } : {}) } };
  }

  /**
   * Nonlinear results (11c-1): shows load step `i`; the shown pass becomes that step's displacement, stress and
   * plastic strain (reactions, energy and passes stay those of full load).
   */
  private useStep(r: Results, i: number) {
    const full = r.nl ?? r.passes.at(-1);
    const S = full?.nlSteps;
    if (!full || !S?.lambda.length || r.cases) return;
    r.nl = full;
    const k = Math.max(0, Math.min(S.lambda.length - 1, i));
    this.frame = k;
    r.passes[r.passes.length - 1] = k === S.lambda.length - 1 ? full : { ...full, u: S.u[k], vm: S.vm[k], ...(S.peq?.[k] ? { peq: S.peq[k] } : {}), maxU: S.maxU[k], maxVm: S.maxVm[k] };
  }

  /** A nonlinear result shown at a load step before full load. */
  private midStep(): boolean {
    const r = this.res;
    return !!r?.nl?.nlSteps && !r.cases && r.passes.at(-1) !== r.nl;
  }

  /** The steps the legend's slider walks: a warm-up's output times, or a nonlinear solve's load steps. */
  private steps(): { n: number; text: (k: number) => string; play: string } | null {
    const r = this.res, T = r?.tr?.transient;
    if (T) return { n: T.times.length, text: k => timeText(T.times[k]), play: "Play the warm-up" };
    const S = r && !r.cases ? r.nl?.nlSteps : undefined;
    if (S && S.lambda.length > 1) return { n: S.lambda.length, text: k => t("{p} % of the load", { p: String(Math.round(S.lambda[k] * 1000) / 10) }), play: "Play the loading" };
    return null;
  }

  /** Steps the shown time; `paint` = only the colours (playback), else the whole plot, probes and labels. */
  private seek(i: number, paint = false) {
    const r = this.res;
    if (!r) return;
    if (!r.tr?.transient) {
      if (!r.nl?.nlSteps || r.cases) return;
      this.useStep(r, i);
      if (this.plot.on) this.showPlot();
      this.probeKey = "";
      this.syncProbes();
      this.renderLegendTime();
      if (!paint) { this.syncPath(); this.renderAll(); }
      return;
    }
    this.useFrame(r, i);
    if (paint && this.overlay && (this.plot.kind === "temp" || this.plot.kind === "rise") && !this.iso.on && !this.mask) this.paintFrame();
    else if (this.plot.on) this.showPlot();
    this.probeKey = "";
    this.syncProbes();
    if (!paint) this.syncPath();
    this.renderLegendTime();
    if (!paint) this.renderAll();
  }

  /** Recolours the plot for the shown time with the range kept over the whole run. */
  private paintFrame() {
    const ov = this.overlay, last = this.res?.passes.at(-1);
    if (!ov || !last) return;
    const col = ov.geometry.getAttribute("color") as THREE.BufferAttribute, arr = col.array as Float32Array, [lo, hi] = this.range, span = hi - lo || 1;
    const v = this.values(last, this.plot.kind === "rise" ? "rise" : "temp");
    for (let i = 0; i < v.length; i++) ramp((v[i] - lo) / span, arr, 3 * i);
    col.needsUpdate = true;
    this.vals = v;
    this.host.redraw();
  }

  private startPlay() {
    const st = this.steps();
    if (!st || this.playTimer) return;
    if (this.frame >= st.n - 1) this.seek(0, true);
    const fps = (this.res?.tr ? 8 : 4) * this.speed;
    this.playTimer = window.setInterval(() => {
      const n = this.steps()?.n ?? 0;
      if (!n || this.frame >= n - 1) { this.stopPlay(); this.seek(this.frame); return; }
      this.seek(this.frame + 1, true);
    }, 1000 / fps);
    this.renderLegendTime();
  }

  private stopPlay() {
    if (!this.playTimer) return;
    clearInterval(this.playTimer);
    this.playTimer = 0;
    this.renderLegendTime();
  }

  /** The legend's time row, updated in place while playing. */
  private renderLegendTime() {
    this.renderSummary();
    const T = this.steps(), el = document.querySelector<HTMLElement>("#sim-legend .sim-time");
    if (!T || !el) return;
    const k = Math.max(0, this.frame), r = el.querySelector<HTMLInputElement>("input[data-k=time]"), v = el.querySelector("[data-v=ttime]"), b = el.querySelector("[data-a=tplay]");
    if (r && document.activeElement !== r) r.value = String(k);
    if (v) v.textContent = T.text(k);
    if (b) { b.textContent = this.playTimer ? "❚❚" : "▶"; b.setAttribute("aria-pressed", String(!!this.playTimer)); b.setAttribute("title", t(this.playTimer ? "Pause" : T.play)); }
    const note = el.querySelector<HTMLElement>("[data-v=stepnote]");
    if (note) note.hidden = !!this.res?.tr || k >= T.n - 1;
  }

  /** The legend row of a transient result: time slider, play/pause and the time shown. */
  private legendTimeHtml(): string {
    const T = this.steps();
    if (!T) return "";
    const k = Math.max(0, Math.min(T.n - 1, this.frame)), warm = !!this.res?.tr;
    return `<div class="sim-time"><button class="btn small" data-a="tplay" aria-pressed="${!!this.playTimer}" title="${esc(t(this.playTimer ? "Pause" : T.play))}">${this.playTimer ? "❚❚" : "▶"}</button>`
      + `<input type="range" data-k="time" min="0" max="${T.n - 1}" step="1" value="${k}" aria-label="${esc(t(warm ? "Time" : "Load step"))}" />`
      + `<span data-v="ttime" translate="no">${esc(T.text(k))}</span>`
      + `<select data-k="speed" aria-label="${esc(t("Speed"))}" title="${esc(t("Speed"))}">${[0.25, 0.5, 1, 2, 4].map(x => `<option value="${x}"${x === this.speed ? " selected" : ""}>×${x}</option>`).join("")}</select>`
      + (warm ? `<button class="btn small" data-a="gif" title="${esc(t("Save the warm-up as an animated GIF of the current view"))}">GIF</button>`
        : `<p class="sim-note" data-v="stepnote"${k >= T.n - 1 ? " hidden" : ""}>${esc(t("Reactions and the passes table are at full load."))}</p>`) + `</div>`;
  }

  /** Each probe's temperature over the run (from the plot surface), °C per output time. */
  private probeSeries(): { name: string; v: Float32Array }[] {
    const r = this.res, T = r?.tr?.transient;
    if (!r || !T) return [];
    const st = this.study();
    return (st?.probes ?? []).flatMap((p, i) => {
      const at = locate(r.mesh.pos, r.mesh.index, p);
      return at ? [{ name: `${t("Probe")} ${i + 1}`, v: Float32Array.from(T.frames, f => valueAt(f, at)) }] : [];
    });
  }

  /** Each component's highest temperature over the run (assemblies, FR-TRES-006), hottest at the end first; `d` = solver domain. */
  private compSeries(): { d: number; name: string; v: Float32Array }[] {
    const r = this.res, T = r?.tr?.transient;
    if (!r?.comps || !T?.cstats?.length) return [];
    return componentSeries(T.cstats, r.comps.map(c => c.name));
  }

  /** The components drawn on the chart over time. */
  private compsShown(all: { d: number }[]): Set<number> {
    const sel = this.tcompSel && this.tcompSel.key === this.res?.key ? this.tcompSel.ds : null;
    return new Set(sel ?? all.slice(0, 3).map(c => c.d));
  }

  /** Transient results in the Study tab: the run, a chart of the hottest point and the probes over time, time to reach. */
  private transientHtml(): string {
    const T = this.res?.tr?.transient;
    if (!T) return "";
    const end = T.times[T.times.length - 1], hot = T.max[T.max.length - 1], series = this.probeSeries();
    const comps = this.compSeries(), shown = this.compsShown(comps), colorOf = (i: number) => SERIES_COLORS[i % SERIES_COLORS.length];
    const lines = [{ name: t("Hottest point"), v: Float32Array.from(T.max), color: "#e03131" }, ...series.map((s, i) => ({ ...s, color: colorOf(i) })),
      ...comps.flatMap((c, j) => (shown.has(c.d) ? [{ name: c.name, v: c.v, color: colorOf(series.length + j), comp: true }] : []))];
    let html = `<h5 class="sim-sub">${esc(t("Over time"))}</h5><dl class="sim-kv">`
      + `<dt>${esc(t("Start"))}</dt><dd data-v="tstart">${sig(T.t0)} °C</dd>`
      + `<dt>${esc(t("Hottest at the end"))}</dt><dd data-v="tend">${sig(hot)} °C ${esc(t("after {t}", { t: timeText(end) }))}</dd>`
      + (T.steady != null ? `<dt>${esc(t("Steady state at full power"))}</dt><dd data-v="tsteady">${sig(T.steady)} °C</dd>` : "")
      + `<dt>${esc(t("Time steps"))}</dt><dd data-v="tsteps" title="${esc(t("Shortest {a}, longest {b}", { a: timeText(T.dt[0]), b: timeText(T.dt[1]) }))}">${T.steps}</dd>`
      + `<dt>${esc(t("Heat capacity"))}</dt><dd data-v="tcap">${sig(T.capacity)} J/K</dd></dl>`;
    html += timeChartSvg(T.times, lines, this.frame, timeText);
    html += `<div class="sim-legline">${lines.map(l => `<span${"comp" in l ? ` translate="no"` : ""}><i style="background:${l.color}"></i>${esc(l.name)}</span>`).join("")}</div>`;
    if (comps.length) html += `<details class="sim-tcomps-pick"${this.tcompSel?.key === this.res?.key ? " open" : ""}><summary>${esc(t("Components on the chart ({n} of {m})", { n: comps.filter(c => shown.has(c.d)).length, m: comps.length }))}</summary><ul class="sim-tcomplist">${comps.map(c => `<li><label class="chk"><input type="checkbox" data-k="tcomp" data-d="${c.d}"${shown.has(c.d) ? " checked" : ""} /><span translate="no">${esc(c.name)}</span> <span class="sim-dim" data-v="tcompmax">${sig(c.v[c.v.length - 1])} °C</span></label></li>`).join("")}</ul></details>`;
    html += `<label class="pm-field sim-reach"><span>${esc(t("Time to reach"))}</span><input type="text" inputmode="decimal" data-k="reach" value="${this.reach ?? ""}" placeholder="°C" aria-label="${esc(t("Time to reach, °C"))}" /></label>`;
    if (this.reach != null) html += `<ul class="sim-reachlist">${lines.map(l => { const at = timeToReach(T.times, l.v, this.reach!); return `<li data-v="treach"><span${"comp" in l ? ` translate="no"` : ""}>${esc(l.name)}</span>: ${at == null ? esc(t("not reached")) : esc(timeText(at))}</li>`; }).join("")}</ul>`;
    html += `<button class="btn small" data-a="tcsv" title="${esc(t("Save the temperatures over time (hottest point, probes and each component's highest) as a CSV file"))}">${esc(t("Export CSV"))}</button>`;
    return html;
  }

  private exportTransient() {
    const doc = this.host.doc(), st = this.study(), text = this.transientCsvText();
    if (!doc || !st || !text) return;
    download(new Blob([text], { type: "text/csv" }), `${`${doc.name}-${st.name}`.replace(/[\\/:*?"<>|]+/g, "_")}-over-time.csv`);
  }

  private transientCsvText(): string {
    const T = this.res?.tr?.transient;
    if (!T) return "";
    return withLang("en", () => transientCsv(T.times, [{ name: t("Hottest point"), v: T.max }, ...this.probeSeries(), ...this.compSeries().map(c => ({ name: `${c.name} max`, v: c.v }))]));
  }

  private showPlot() {
    this.clearPlot();
    const part = this.host.model(), res = this.res, r0 = res?.passes.at(-1);
    if (!part || !res || !r0 || !this.plot.on || this.stale() || this.away()) return;
    const pm = res.mesh, n = pm.pos.length / 3;
    if (r0.vm.length !== n) return;
    // modal results: the picked mode's shape is what is drawn
    const mi = this.modeIndex(r0), shape = r0.shapes?.[mi];
    const r: PassResult = shape ? { ...r0, u: shape } : r0;
    if (r0.modes && !MODE_PLOTS.includes(this.plot.kind)) this.plot.kind = "u";
    // thermal results: temperature and heat flux, never a deformed shape
    if (r0.thermal) { if (!THERMAL_PLOTS.includes(this.plot.kind) || (this.plot.kind === "dmap" && !this.mapCompare())) this.plot.kind = "temp"; this.plot.deformed = false; }
    else if (this.plot.kind === "temp" || this.plot.kind === "rise" || this.plot.kind === "flux") this.plot.kind = "vm";
    // the safety factor needs a yield strength: without one the plot falls back to stress
    if (this.plot.kind === "sf" && !this.hasYield()) this.plot.kind = "vm";
    if (this.plot.kind === "fsf" && !this.fatigueReady()) this.plot.kind = "vm";
    // the error estimate compares two passes
    if (this.plot.kind === "err" && r.pass < 2) this.plot.kind = "vm";
    if (this.plot.kind === "cstate" && !r0.cstate) this.plot.kind = "vm";
    if (this.plot.kind === "peq" && !r0.peq) this.plot.kind = "vm";
    const val = this.values(r, this.plot.kind), sf = isSf(this.plot.kind);
    // one component alone: only its points are drawn, and the colour scale is its own
    const alone = this.aloneDom(), dom = r0.dom;
    const mask = alone >= 0 && dom ? Uint8Array.from(dom, d => (d === alone ? 1 : 0)) : null;
    this.mask = mask;
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < n; i++) { if (mask && !mask[i]) continue; if (val[i] < lo) lo = val[i]; if (val[i] > hi) hi = val[i]; }
    if (!Number.isFinite(lo)) { lo = 0; hi = 0; }
    // a transient result keeps one colour scale over the whole run, so the slider shows the part warming
    const run = res.tr?.transient;
    if (run && (this.plot.kind === "temp" || this.plot.kind === "rise") && !mask) { const d = this.plot.kind === "rise" ? this.ambient() : 0; lo = Math.min(...run.min) - d; hi = Math.max(...run.max) - d; }
    // results over the load steps keep one scale for every step, so the slider shows the stress and strain grow
    const S = res.nl?.nlSteps;
    if (S && !mask && !r0.modes) {
      const k = this.plot.kind;
      if (k === "vm") hi = Math.max(...S.maxVm);
      else if (k === "u") hi = Math.max(...S.maxU);
      else if (k === "peq" && res.nl?.peq) { hi = 0; for (const v of res.nl.peq) if (v > hi) hi = v; }
    }
    if (this.plot.kind === "vm" || this.plot.kind === "u" || this.plot.kind === "err" || this.plot.kind === "flux" || this.plot.kind === "peq") lo = 0;
    // a difference: symmetric about 0, warmer than the map red, cooler blue
    const dmap = this.plot.kind === "dmap";
    if (dmap) [lo, hi] = deltaRange(mask ? val.filter((_v, i) => mask[i]) : val);
    const cst = this.plot.kind === "cstate";
    if (cst) { lo = 0; hi = 2; }
    this.range = [lo, hi];
    this.vals = val;
    const colors = new Float32Array(3 * n), span = hi - lo || 1;
    // a low safety factor is the red end
    for (let i = 0; i < n; i++) {
      if (dmap) { if (Number.isFinite(val[i])) paletteColor("diverging", (val[i] - lo) / span, colors, 3 * i); else colors.fill(0.6, 3 * i, 3 * i + 3); }
      else if (cst) { const c = CSTATE_RGB[val[i]]; if (c) colors.set(c, 3 * i); else colors.fill(0.7, 3 * i, 3 * i + 3); }
      else ramp(sf ? 1 - (val[i] - lo) / span : (val[i] - lo) / span, colors, 3 * i);
    }
    const colorMat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.75, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    colorMat.clippingPlanes = this.host.viewer.clipPlanes;
    const under = new THREE.MeshBasicMaterial({ color: 0x8a8f98, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide });
    under.clippingPlanes = this.host.viewer.clipPlanes;
    const isoOn = this.iso.on && !r0.modes;
    under.visible = this.plot.deformed || isoOn;
    this.mats.push(colorMat, under);
    this.saved = { meshes: part.meshes.map(mesh => ({ mesh, mat: mesh.material })) };
    // a component the study leaves out stays in view as a ghost, whatever the plot
    const out = new Set(res.off ?? []), am = part as AsmModel;
    // with one component alone, the others stay as ghosts too
    const only = mask && res.comps?.[alone] ? compOf(res.comps[alone].key) : "";
    if (only && am.names) for (const c of new Set(am.names.map(compOf))) if (c !== only) out.add(c);
    let ghost: THREE.Material | null = null;
    if (out.size && am.names) {
      ghost = new THREE.MeshBasicMaterial({ color: 0x8a8f98, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide });
      ghost.clippingPlanes = this.host.viewer.clipPlanes;
      this.mats.push(ghost);
    }
    part.meshes.forEach((mesh, k) => { mesh.material = ghost && out.has(compOf(am.names[am.faceOff[k]] ?? "")) ? ghost : under; });
    const dressed = part.meshes.map(mesh => mesh.material);
    this.host.redraw();
    const scale = this.shapeScale(r);
    this.usedScale = this.plot.deformed ? scale : 0;
    const at = new Float32Array(3 * n);
    for (let i = 0; i < 3 * n; i++) at[i] = this.plot.deformed ? pm.pos[i] + scale * r.u[i] : pm.pos[i];
    const index0 = mask && dom ? aloneIndex(pm.index, dom, alone) : pm.index;
    // iso-clipping: only the places at or beyond the value are drawn in colour, the rest stays a ghost
    const index = isoOn ? isoIndex(index0, val, this.isoValue(), !this.iso.below) : index0;
    const geo = new THREE.BufferGeometry();
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    geo.setAttribute("position", new THREE.BufferAttribute(at, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(pm.nrm, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    this.overlay = new THREE.Mesh(geo, colorMat);
    this.overlay.userData.simPlot = true;
    this.overlay.raycast = () => {};
    part.frame.add(this.overlay);
    this.overlay.updateMatrixWorld(true);
    this.drawArrows();
    // an assembly's plot goes where its components are shown
    this.pose = { key: "", tfs: [], off: [], moved: 0 };
    this.posed = null;
    this.partOf = null;
    if (am.parts) {
      this.partOf = this.partsOfMesh(am, pm);
      this.posed = { model: am, base: pm.pos, u: this.plot.deformed ? r.u : null, k: this.plot.deformed ? scale : 0, index, nrm: pm.nrm, dressed };
      if (!this.poseBound) { this.poseBound = true; this.host.viewer.onRender(() => this.applyPose()); }
      this.applyPose();
    }
    if (shape && this.plot.deformed && this.animate) this.startAnim(pm.pos, shape, scale);
    this.capsSoon();
    this.syncPath();
    this.syncProbes();
    this.drawProbes();
    this.host.viewer.invalidate();
  }

  private partsMemo = new WeakMap<PlotMesh, Int32Array>();
  /** The part (place in the model's list) of every vertex of the plot mesh. */
  private partsOfMesh(am: AsmModel, pm: PlotMesh): Int32Array {
    let of = this.partsMemo.get(pm);
    if (!of) { of = vertexParts(pm.index, am.meshes.map(m => m.geometry.getAttribute("position").count), pm.pos.length / 3); this.partsMemo.set(pm, of); }
    return of;
  }

  /** How the view shows each part of the model now: moved (an exploded view, a drag), hidden or see-through. */
  private readPose(am: AsmModel) {
    const v = this.host.viewer, tfs: (Float32Array | null)[] = [], off: boolean[] = [];
    let key = "", moved = 0;
    am.parts.forEach((idx, k) => {
      const p = v.parts[idx];
      if (!p) { tfs.push(null); off.push(false); return; }
      p.group.updateMatrix();
      const e = p.group.matrix.elements;
      let same = true;
      for (let i = 0; i < 16; i++) if (Math.abs(e[i] - (i % 5 === 0 ? 1 : 0)) > 1e-7) { same = false; break; }
      const o = !p.visible || p.opacity < 1;
      tfs.push(same ? null : Float32Array.from(e));
      off.push(o);
      if (!same) moved++;
      if (!same || o) key += `${k}:${same ? "" : Array.from(e, x => x.toFixed(4)).join(",")}${o ? (p.visible ? "t" : "h") : ""}|`;
    });
    return { key, tfs, off, moved };
  }

  /** Writes `base + k u` into the plot's points, each moved with its part. */
  private place(arr: Float32Array, base: ArrayLike<number>, k: number, u: ArrayLike<number> | null) {
    if (u && k) for (let i = 0; i < arr.length; i++) arr[i] = base[i] + k * u[i];
    else for (let i = 0; i < arr.length; i++) arr[i] = base[i];
    if (this.pose.moved && this.partOf) moveWithParts(arr, this.partOf, this.pose.tfs);
  }

  /**
   * Brings an assembly's plot to where the view shows its components (FR-CON-031): contours move with exploded
   * components, a hidden component's are not drawn, and a see-through one is shown as itself, so what lies behind
   * it can be read.
   */
  private applyPose() {
    const ov = this.overlay, ps = this.posed, of = this.partOf;
    if (!ov || !ps || !of || this.recording) return;
    const now = this.readPose(ps.model);
    if (now.key === this.pose.key) return;
    const was = this.pose.moved;
    this.pose = now;
    const g = ov.geometry, pa = g.getAttribute("position") as THREE.BufferAttribute;
    if (!this.anim) { this.place(pa.array as Float32Array, ps.base, ps.k, ps.u); pa.needsUpdate = true; }
    let nrm = ps.nrm;
    if (now.moved) { nrm = Float32Array.from(ps.nrm); moveWithParts(nrm, of, now.tfs, true); }
    g.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
    g.setIndex(new THREE.BufferAttribute(now.off.some(Boolean) ? withoutParts(ps.index, of, now.off) : ps.index, 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    // a see-through component wears its own look again
    const saved = this.saved?.meshes;
    ps.model.meshes.forEach((mesh, k) => { mesh.material = now.off[k] && saved?.[k] ? saved[k].mat : ps.dressed[k]; });
    if (!!was !== !!now.moved) this.capsSoon();
    this.placeProbes();
    this.host.viewer.invalidate();
  }

  /** Swings the drawn mode shape between its two extremes. */
  private startAnim(base: Float32Array, u: Float32Array, scale: number) {
    const a = this.anim = { raf: 0, base, u, scale, t0: performance.now(), frames: 0 };
    const step = () => {
      const ov = this.overlay;
      if (this.anim !== a || !ov) return;
      const k = scale * Math.cos((2 * Math.PI * (performance.now() - a.t0) * this.speed) / MODE_PERIOD);
      const pa = ov.geometry.getAttribute("position") as THREE.BufferAttribute, arr = pa.array as Float32Array;
      this.place(arr, base, k, u);
      pa.needsUpdate = true;
      a.frames++;
      this.host.viewer.invalidate();
      a.raf = requestAnimationFrame(step);
    };
    a.raf = requestAnimationFrame(step);
  }

  /** One swing of the shown mode shape as a looping GIF of the current view (up to `maxW` px wide). */
  async recordGif(maxW = 640): Promise<Blob | null> {
    if (this.res?.tr?.transient) return this.recordWarmGif(maxW);
    const ov = this.overlay, r = this.res?.passes.at(-1), doc = this.host.doc(), st = this.study();
    const mi = this.modeIndex(r), shape = r?.shapes?.[mi], pm = this.res?.mesh;
    if (!ov || !r?.modes || !shape || !pm || !doc || !st || !this.plot.deformed || this.recording) return null;
    const v = this.host.viewer, src = v.renderer.domElement;
    if (!src.width || !src.height) return null;
    this.recording = true;
    const was = this.anim;
    this.anim = null;
    if (was) cancelAnimationFrame(was.raf);
    const n = GIF_FRAMES, fps = Math.round((1000 * n * this.speed) / MODE_PERIOD), k = Math.min(1, maxW / src.width);
    const c = document.createElement("canvas");
    c.width = Math.max(2, Math.round(src.width * k)); c.height = Math.max(2, Math.round(src.height * k));
    const g = c.getContext("2d", { willReadFrequently: true })!, frames: Uint8ClampedArray[] = [];
    const pa = ov.geometry.getAttribute("position") as THREE.BufferAttribute, arr = pa.array as Float32Array, scale = this.usedScale;
    const mode = r.modes[mi], label = mode.factor != null ? `${t("Shape {n}", { n: mi + 1 })}: ${t("load factor")} ${sig(mode.factor)}` : `${t("Mode {n}", { n: mi + 1 })}: ${mode.rigid ? t("rigid body") : `${sig(mode.hz)} Hz`}`;
    v.bareKeep = new Set();
    try {
      for (let f = 0; f < n; f++) {
        const a = scale * Math.cos((2 * Math.PI * f) / n);
        this.place(arr, pm.pos, a, shape);
        pa.needsUpdate = true;
        v.render();
        g.fillStyle = "#ffffff"; g.fillRect(0, 0, c.width, c.height);
        g.drawImage(src, 0, 0, c.width, c.height);
        g.fillStyle = "#111827"; g.font = `13px "DejaVu Sans", system-ui, sans-serif`; g.textBaseline = "top"; g.textAlign = "left";
        g.fillText(label, 8, 8);
        frames.push(g.getImageData(0, 0, c.width, c.height).data);
        if (f % 6 === 5) await new Promise(res => setTimeout(res, 0));
      }
    } finally { v.bareKeep = null; this.recording = false; }
    const blob = new Blob([encodeGif(frames, c.width, c.height, gifDelays(n, fps))], { type: "image/gif" });
    this.gifs++;
    this.lastGif = { bytes: blob.size, frames: n, w: c.width, h: c.height };
    download(blob, `${`${doc.name}-${st.name}`.replace(/[\\/:*?"<>|]+/g, "_")}-mode${mi + 1}.gif`);
    // back to the live swing (or the still shape)
    if (this.overlay === ov) { if (this.animate) this.startAnim(pm.pos, shape, scale); else { this.place(arr, pm.pos, scale, shape); pa.needsUpdate = true; v.invalidate(); } }
    return blob;
  }

  /**
   * The warm-up of a transient thermal result as a GIF of the current view (FR-TRES-007, AT-TH4-4): one frame per
   * output time at the playback rate, the colours on the range of the whole run, the time and hottest temperature in
   * the corner and the colour scale below; the time shown before is put back.
   */
  async recordWarmGif(maxW = 640): Promise<Blob | null> {
    const r = this.res, T = r?.tr?.transient, doc = this.host.doc(), st = this.study();
    if (!r || !T || !doc || !st || !this.overlay || !this.plot.on || this.recording) return null;
    const v = this.host.viewer, src = v.renderer.domElement;
    if (!src.width || !src.height) return null;
    this.stopPlay();
    this.recording = true;
    const was = this.frame, n = T.times.length, k = Math.min(1, maxW / src.width), temp = (this.plot.kind === "temp" || this.plot.kind === "rise") && !this.iso.on && !this.mask;
    const c = document.createElement("canvas");
    c.width = Math.max(2, Math.round(src.width * k)); c.height = Math.max(2, Math.round(src.height * k));
    const g = c.getContext("2d", { willReadFrequently: true })!, frames: Uint8ClampedArray[] = [];
    const [unit, f] = this.plotUnit();
    const scale = (lo: number, hi: number) => {
      const w = Math.min(160, c.width - 16), h = 10, x = 8, y = c.height - 28, rgb = new Float32Array(3);
      for (let i = 0; i < w; i++) { ramp(i / (w - 1), rgb, 0); g.fillStyle = `rgb(${Math.round(rgb[0] * 255)},${Math.round(rgb[1] * 255)},${Math.round(rgb[2] * 255)})`; g.fillRect(x + i, y, 1, h); }
      g.strokeStyle = "#111827"; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      g.fillStyle = "#111827"; g.font = `11px "DejaVu Sans", system-ui, sans-serif`; g.textBaseline = "top";
      g.textAlign = "left"; g.fillText(`${sig(lo * f)}`, x, y + h + 2);
      g.textAlign = "right"; g.fillText(`${sig(hi * f)} ${unit}`, x + w, y + h + 2);
    };
    v.bareKeep = new Set();
    try {
      for (let i = 0; i < n; i++) {
        this.useFrame(r, i);
        if (temp) this.paintFrame(); else this.showPlot();
        v.render();
        g.fillStyle = "#ffffff"; g.fillRect(0, 0, c.width, c.height);
        g.drawImage(src, 0, 0, c.width, c.height);
        g.fillStyle = "#111827"; g.font = `13px "DejaVu Sans", system-ui, sans-serif`; g.textBaseline = "top"; g.textAlign = "left";
        g.fillText(`${st.name} · ${timeText(T.times[i])}`, 8, 8);
        g.fillText(`${t("Max")}: ${sig(T.max[i])} °C`, 8, 26);
        scale(this.range[0], this.range[1]);
        frames.push(g.getImageData(0, 0, c.width, c.height).data);
        if (i % 6 === 5) await new Promise(res => setTimeout(res, 0));
      }
    } finally {
      v.bareKeep = null;
      this.recording = false;
      this.seek(was);
    }
    const blob = new Blob([encodeGif(frames, c.width, c.height, gifDelays(n, Math.max(1, Math.round(8 * this.speed))))], { type: "image/gif" });
    this.gifs++;
    this.lastGif = { bytes: blob.size, frames: n, w: c.width, h: c.height };
    download(blob, `${`${doc.name}-${st.name}`.replace(/[\\/:*?"<>|]+/g, "_")}-warmup.gif`);
    return blob;
  }

  /** Modes of the pass that lie within 10 % of the study's excitation frequency. */
  private nearModes(r: PassResult | undefined): number[] {
    const ex = parseExcitation(this.study()?.excite ?? "");
    return ex == null || !r?.modes ? [] : nearExcitation(r.modes.map(m => (m.rigid ? 0 : m.hz)), ex);
  }

  /** The modes as rows of text: number, frequency, effective mass along X, Y, Z (%). */
  private modeRows(r: PassResult, cumul = false): string[][] {
    const run = [0, 0, 0];
    return (r.modes ?? []).map((m, i) => [String(i + 1), m.rigid ? `0 (${t("rigid body")})` : sig(m.hz), ...m.eff.map((e, c) => (100 * (cumul ? (run[c] += e) : e)).toFixed(1))]);
  }

  // ---------- report ----------

  /** The plot of one result as a picture, in the current view, with its colour scale drawn in. */
  private capture(kind: PlotKind, type = "image/jpeg", marks = true): Captured | null {
    this.plot.kind = kind;
    this.plot.on = true;
    this.showPlot();
    if (!this.saved || this.plot.kind !== kind) return null;
    const v = this.host.viewer, src = v.renderer.domElement;
    v.render();
    if (!src.width || !src.height) return null;
    const k = Math.min(1, 1400 / src.width), c = document.createElement("canvas");
    c.width = Math.round(src.width * k); c.height = Math.round(src.height * k);
    const g = c.getContext("2d")!;
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(src, 0, 0, c.width, c.height);
    const [unit, f] = this.plotUnit(), sf = isSf(kind);
    const lo = sig(this.range[0] * f), hi = sf && this.range[1] >= SF_TOP ? `${SF_TOP}+` : sig(this.range[1] * f);
    // the colour scale, bottom left
    const s = Math.max(1, c.width / 900), bw = 190 * s, bh = 10 * s, x0 = 14 * s, y0 = c.height - 30 * s;
    g.fillStyle = "rgba(255,255,255,0.9)"; g.fillRect(x0 - 6 * s, y0 - 6 * s, bw + 12 * s, bh + 28 * s);
    const gr = g.createLinearGradient(sf ? x0 + bw : x0, 0, sf ? x0 : x0 + bw, 0);
    RAMP.forEach((col, i) => gr.addColorStop(i / (RAMP.length - 1), `rgb(${col.map(x => Math.round(x * 255)).join(",")})`));
    g.fillStyle = gr; g.fillRect(x0, y0, bw, bh);
    g.fillStyle = "#111827"; g.font = `${11 * s}px "DejaVu Sans", system-ui, sans-serif`; g.textBaseline = "top";
    g.textAlign = "left"; g.fillText(lo, x0, y0 + bh + 3 * s);
    g.textAlign = "center"; g.fillText(unit, x0 + bw / 2, y0 + bh + 3 * s);
    g.textAlign = "right"; g.fillText(hi, x0 + bw, y0 + bh + 3 * s);
    const mr = this.res?.passes.at(-1), mi = this.modeIndex(mr), mode = mr?.modes?.[mi];
    const extremes = marks && !mode ? this.markExtremes(g, k, s, kind) : [];
    const label = mode?.factor != null ? `${t("Shape {n}", { n: mi + 1 })}, ${t("load factor")} ${sig(mode.factor)}. ${t(PLOTS.find(p => p[0] === kind)![1])}` : mode ? `${t("Mode {n}", { n: mi + 1 })}, ${mode.rigid ? t("rigid body") : `${sig(mode.hz)} Hz`}. ${t(PLOTS.find(p => p[0] === kind)![1])}` : t(PLOTS.find(p => p[0] === kind)![1]);
    const caption = mode?.factor != null ? `${label}. ${t("Buckling shapes have no scale: only the pattern is meaningful.")}` : mode ? `${label}. ${t("Mode shapes have no scale: only the pattern of the motion is meaningful.")}` : `${label}: ${lo} … ${hi}${unit ? ` ${unit}` : ""}` + (this.plot.deformed ? `. ${t("Deformed shape")} ×${sig(this.usedScale)}` : "");
    return { src: c.toDataURL(type, 0.9), w: c.width, h: c.height, caption, extremes };
  }

  /**
   * The highest and lowest values of the shown plot: an arrow and a label on the picture `g` (the canvas scaled by `k`
   * from the view, `s` = text scale) at each, and their places for the report's table. A safety factor shows only its
   * lowest value. A point hidden behind the model still gets its arrow, and its label says so.
   */
  private markExtremes(g: CanvasRenderingContext2D, k: number, s: number, kind: PlotKind): Extreme[] {
    const a = this.vals, ov = this.overlay, r = this.res;
    if (!a || !ov || !r) return [];
    const mk = this.mask;
    let lo = -1, hi = -1;
    for (let i = 0; i < a.length; i++) { if ((mk && !mk[i]) || !Number.isFinite(a[i])) continue; if (lo < 0 || a[i] < a[lo]) lo = i; if (hi < 0 || a[i] > a[hi]) hi = i; }
    if (lo < 0) return [];
    const picks: { max: boolean; i: number }[] = isSf(kind) ? [{ max: false, i: lo }] : [{ max: true, i: hi }, ...(a[lo] < a[hi] ? [{ max: false, i: lo }] : [])];
    const [unit, f] = this.plotUnit(), uf = UNITS[units.current].f, v = this.host.viewer, cv = v.renderer.domElement;
    const pa = ov.geometry.getAttribute("position"), W = g.canvas.width, H = g.canvas.height;
    const ray = new THREE.Raycaster(), hits: THREE.Intersection[] = [];
    const out: Extreme[] = [], spots: { x: number; y: number }[] = [];
    for (const p of picks) {
      const w = ov.localToWorld(new THREE.Vector3().fromBufferAttribute(pa, p.i)), q = w.clone().project(v.camera);
      if (q.z > 1 || q.z < -1) continue;
      spots.push({ x: ((q.x + 1) / 2) * cv.width * k, y: ((1 - q.y) / 2) * cv.height * k });
      // hidden: the plot surface lies in front of the point along the line of sight
      hits.length = 0;
      const eye = v.camera.position.clone(), dir = w.clone().sub(eye), dist = dir.length();
      ray.set(eye, dir.normalize());
      if ((v.camera as THREE.OrthographicCamera).isOrthographicCamera) { const back = v.camera.getWorldDirection(new THREE.Vector3()); ray.set(w.clone().addScaledVector(back, -1e6), back); }
      THREE.Mesh.prototype.raycast.call(ov, ray, hits);
      const far = (v.camera as THREE.OrthographicCamera).isOrthographicCamera ? 1e6 : dist, hidden = hits.some(h => h.distance < far - 1e-3 * v.modelSize);
      const at = [0, 1, 2].map(c => r.mesh.pos[3 * p.i + c] * uf);
      out.push({ max: p.max, value: a[p.i] * f, unit, at, hidden });
    }
    // the arrows come in from outside the model, away from the middle of the marked points (or of the picture)
    const cx = spots.length > 1 ? (spots[0].x + spots[1].x) / 2 : W / 2, cy = spots.length > 1 ? (spots[0].y + spots[1].y) / 2 : H / 2;
    out.forEach((e, n) => {
      const p = spots[n];
      let dx = p.x - cx, dy = p.y - cy, d = Math.hypot(dx, dy);
      if (d < 1) { dx = e.max ? -1 : 1; dy = -1; d = Math.SQRT2; }
      dx /= d; dy /= d;
      // lean the arrow up a little so it reads like a pointer
      const L = 80 * s, ux = dx * 0.8, uy = dy * 0.8 - 0.6, ul = Math.hypot(ux, uy);
      let sx = p.x + (ux / ul) * L, sy = p.y + (uy / ul) * L;
      sx = Math.min(W - 10 * s, Math.max(10 * s, sx)); sy = Math.min(H - 50 * s, Math.max(20 * s, sy));
      const col = e.max ? "#c92a2a" : "#1864ab", bx = p.x - sx, by = p.y - sy, bl = Math.hypot(bx, by) || 1, hx = bx / bl, hy = by / bl, hl = 11 * s;
      g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 2.2 * s;
      if (e.hidden) g.setLineDash([6 * s, 4 * s]);
      g.beginPath(); g.moveTo(sx, sy); g.lineTo(p.x - hx * hl * 0.8, p.y - hy * hl * 0.8); g.stroke();
      g.setLineDash([]);
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - hx * hl - hy * hl * 0.45, p.y - hy * hl + hx * hl * 0.45); g.lineTo(p.x - hx * hl + hy * hl * 0.45, p.y - hy * hl - hx * hl * 0.45); g.closePath(); g.fill();
      const text = `${t(e.max ? "Max" : "Min")} ${sig(e.value)}${e.unit ? ` ${e.unit}` : ""}${e.hidden ? ` (${t("hidden from view")})` : ""}`;
      g.font = `bold ${12 * s}px "DejaVu Sans", system-ui, sans-serif`; g.textBaseline = "middle";
      const tw = g.measureText(text).width, left = bx > 0, tx = Math.min(W - tw - 8 * s, Math.max(8 * s, left ? sx - tw - 6 * s : sx + 6 * s));
      g.fillStyle = "rgba(255,255,255,0.92)"; g.fillRect(tx - 4 * s, sy - 10 * s, tw + 8 * s, 20 * s);
      g.strokeStyle = col; g.lineWidth = 1 * s; g.strokeRect(tx - 4 * s, sy - 10 * s, tw + 8 * s, 20 * s);
      g.fillStyle = col; g.textAlign = "left"; g.fillText(text, tx, sy);
    });
    return out;
  }

  /** A captured plot into the report, with a table of where its highest and lowest values are. */
  private pushImage(blocks: ReportBlock[], im: Captured | null) {
    if (!im) return;
    const { extremes, ...img } = im;
    blocks.push({ kind: "image", ...img });
    this.repMarks.push(extremes);
    if (!extremes.length) return;
    const unit = extremes[0].unit;
    blocks.push({ kind: "table", widths: [2, 2, 4], rows: [["", `${t("Value")}${unit ? `, ${unit}` : ""}`, `X, Y, Z, ${units.current}`],
      ...extremes.map(e => [t(e.max ? "Max" : "Min") + (e.hidden ? ` (${t("hidden from view")})` : ""), sig(e.value), e.at.map(x => String(Number(x.toFixed(3)))).join(", ")])] });
  }

  /** The report's tables of the connectors' results and of the masses. */
  private connBlocks(blocks: ReportBlock[]) {
    const st = this.study(), off = new Set(st?.suppressed ?? []);
    const kr = this.connRows();
    if (kr.length) {
      blocks.push({ kind: "h", text: t("Connectors") });
      blocks.push({ kind: "table", widths: [4, 2, 2, 2, 2], rows: [[t("Connector"), t("Type"), `${t("Force")}, N`, `${t("Moment")}, N·m`, `${t("How far the spring gave")}, mm`],
        ...kr.map(x => [x.name, t(x.spring ? "spring" : "rigid"), sig(x.force), sig(x.moment * 1e-3), x.spring ? sig(x.stretch) : "–"])] });
    }
    if (st?.masses?.some(x => !off.has(x.id))) {
      blocks.push({ kind: "h", text: t("Masses") });
      blocks.push({ kind: "table", widths: [4, 2, 2], rows: [[t("Mass"), t("Faces"), "kg"], ...st.masses.filter(x => !off.has(x.id)).map(x => [x.name ?? x.id, this.pickText(x), trim(x.mass)])] });
    }
  }

  /** The report's table of the materials bodies have of their own (nothing when no body has one). */
  /** Report: each component's solids as one part (`comps.ts` `partGroups`). */
  private partGroups(score: (d: number) => number) { return partGroups(this.res?.comps ?? [], score); }

  /** Report: contacts between parts (`comps.ts` `partContacts`). */
  private partContacts<C extends { a: number; b: number; area: number }>(cs: C[], add: (into: C, c: C, flip: boolean) => void): C[] { return partContacts(this.res?.comps ?? [], cs, add); }

  /** Study tab tables: the rows of a part made of several bodies folded under one part row (`partopen` opens it); `ds` = the bodies that have a row, `body(d, cls)` = a body's row, `head(g)` = the part row's cells after its name, `bad(g)` marks it. A part holding the body shown alone is open. */
  private partRowsHtml(r: Results, ds: number[], score: (d: number) => number, body: (d: number, cls: string) => string, head: (g: { ds: number[]; top: number }) => string, bad: (g: { ds: number[] }) => boolean = () => false): string {
    const has = new Set(ds), alone = this.aloneDom();
    return partGroups(r.comps ?? [], score).map(g => ({ ...g, ds: g.ds.filter(d => has.has(d)) })).filter(g => g.ds.length).map(g => {
      if (g.ds.length < 2) return body(g.ds[0], "");
      const top = g.ds.includes(g.top) ? g.top : g.ds[0], open = this.openParts.has(g.key) || g.ds.includes(alone);
      return `<tr class="sim-part${bad(g) ? " bad" : ""}" data-a="partopen" data-part="${esc(g.key)}" tabindex="0" aria-expanded="${open}"><td translate="no" title="${esc(t("{name}: {n} body|{name}: {n} bodies", { name: g.name, n: g.ds.length }))}"><span class="sim-twist" aria-hidden="true">${chev(open ? "down" : "right")}</span>${esc(g.name)} <span class="sim-nb">${g.ds.length}</span></td>${head({ ds: g.ds, top })}</tr>`
        + (open ? g.ds.map(d => body(d, " sim-child")).join("") : "");
    }).join("");
  }

  private bodyMatBlocks(doc: SimDoc, blocks: ReportBlock[]) {
    const res = this.res;
    this.connBlocks(blocks);
    if (res?.comps) {
      // an assembly: its components with their materials, and the pairs joined
      const cr = this.compRows(), vmOf = (d: number) => cr.find(x => x.d === d)?.maxVm ?? -Infinity, parts = this.partGroups(vmOf), several = parts.some(g => g.ds.length > 1), pname = (d: number) => parts.find(g => g.ds.includes(d))?.name ?? res.comps?.[d]?.name ?? "";
      blocks.push({ kind: "table", widths: [4, 4, 2], rows: [[t("Components"), t("Material"), t("Yield strength")], ...parts.map(({ name, top: i }) => [name, `${res.bodyMats?.[i]?.name ?? ""}${res.bodyMats?.[i]?.rigid ? ` (${t("Rigid").toLowerCase()})` : ""}`, res.bodyMats?.[i]?.sy ? `${sig(res.bodyMats[i].sy)} MPa` : "–"])] });
      if (several) blocks.push({ kind: "p", muted: true, text: t("A part made of several bodies is one row: the material is its most stressed body's, the results its highest.") });
      const asBolt = new Set((res.bolts ?? []).flatMap(b => b.members)), left = (res.off ?? []).filter(id => !asBolt.has(id));
      if (left.length) { const cs = this.host.comps(); blocks.push({ kind: "p", text: `${t("Left out of the study")}: ${left.map(id => cs.find(c => c.id === id)?.name ?? id).join(", ")}` }); }
      const br = this.boltRows();
      if (br.length) {
        blocks.push({ kind: "h", text: t("Bolts") });
        blocks.push({ kind: "table", widths: [4, 1.5, 2, 2, 2, 2, 2, 1.5], rows: [[t("Bolt"), t("Class"), `${t("Preload")}, N`, `${t("Tension")}, N`, `${t("Shear")}, N`, `${t("Bending moment")}, N·m`, `${t("Stress")}, MPa`, t("Safety factor")],
          ...br.map(x => [x.name, x.cls, x.preload ? sig(x.preload) : "–", sig(x.axial), sig(x.shear), sig(x.moment * 1e-3), sig(x.eq), isFinite(x.sf) ? sig(x.sf) : "–"])] });
        blocks.push({ kind: "p", text: t(BOLT_NOTE) });
      }
      const wall = this.weldRows(), wr = wall.filter(x => !x.spot), ws = wall.filter(x => x.spot);
      if (ws.length) {
        blocks.push({ kind: "h", text: t("Spot welds") });
        blocks.push({ kind: "table", widths: [4, 2, 2, 2, 2, 2], rows: [[t(SPOT_LABEL), t("Spots"), `${t("Diameter")}, mm`, `${t("Force")}, N`, `${t("Largest force of one spot")}, N`, `${t("Stress")}, MPa`],
          ...ws.map(x => [x.name, String(x.spots), trim(x.dia), sig(x.force), sig(x.peak), sig(x.stress)])] });
        blocks.push({ kind: "p", text: t(SPOT_RESULT_NOTE) });
      }
      if (wr.length) {
        blocks.push({ kind: "h", text: t("Welds") });
        blocks.push({ kind: "table", widths: [4, 2, 2, 2, 2, 2], rows: [[t("Weld"), `${t("Length")}, mm`, `${t("Throat")}, mm`, `${t("Force")}, N`, `${t("Largest force per length")}, N/mm`, `${t("Stress")}, MPa`],
          ...wr.map(x => [x.name, sig(x.length), trim(x.throat), sig(x.force), sig(x.peak), sig(x.stress)])] });
        blocks.push({ kind: "p", text: t(WELD_RESULT_NOTE) });
      }
      const cs = this.partContacts(res.passes.at(-1)?.contacts ?? [], (w, c, flip) => {
        const f = flip ? -1 : 1;
        if (w.force && c.force) w.force = [0, 1, 2].map(j => w.force![j] + f * c.force![j]) as [number, number, number];
        w.moment = undefined; // each piece's moment is about its own centre: no one sum
      });
      if (cs.length) {
        blocks.push({ kind: "h", text: t("Connections") });
        const v3 = (v: number[] | undefined, k: number) => (v ? `${sig(Math.hypot(v[0], v[1], v[2]) * k)} (${v.map(x => sig(x * k)).join(", ")})` : "–");
        blocks.push({ kind: "table", widths: [4, 1.5, 3, 3, 1.5], rows: [[t("Components"), `${t("Area")}, mm²`, `${t("Force")}, N`, `${t("Moment")}, N·m`, t("Type")], ...cs.map(c => [`${pname(c.a)} – ${pname(c.b)}`, sig(c.area), v3(c.force, 1), v3(c.moment, 1e-3), t(c.type === "sliding" ? "Sliding" : c.type === "contact" ? "Contact" : c.type === "adhesive" ? "Adhesive" : "Bonded") + (c.mu ? `, μ ${trim(c.mu)}` : "")])] });
        blocks.push({ kind: "p", text: t("Force: what the first component passes to the second. Moment: about the centre of the contact.") });
      }
      if (cr.length > 1 && parts.length > 1) {
        const uf = UNITS[units.current].f, row = (d: number) => cr.find(x => x.d === d);
        blocks.push({ kind: "h", text: t("By component") });
        blocks.push({ kind: "table", widths: [4, 2, 2, 2], rows: [[t("Component"), `${t("von Mises stress")}, MPa`, `${t("Displacement")}, ${units.current}`, t("Lowest safety factor (yield)")], ...parts.flatMap(g => {
          const xs = g.ds.map(row).filter((x): x is CompRow => !!x);
          if (!xs.length) return [];
          const rigid = g.ds.every(d => res.bodyMats?.[d]?.rigid), sfs = xs.map(x => x.sf).filter((x): x is number => x != null);
          return [[g.name, rigid ? t("Rigid").toLowerCase() : sig(Math.max(...xs.map(x => x.maxVm))), sig(Math.max(...xs.map(x => x.maxU)) * uf), sfs.length ? sig(Math.min(...sfs)) : "–"]];
        })] });
      }
      return;
    }
    const seen = new Set<string>(), rows: string[][] = [];
    for (const key of this.bodyKeys(doc)) {
      const q = this.bodyMatOf(doc, key);
      if (!q || q.name === this.matOf(doc)?.name || seen.has(q.name)) continue;
      seen.add(q.name);
      rows.push([q.name, `${sig(q.E ?? NaN)} GPa`, sig(q.nu ?? NaN), `${sig(q.density)} g/cm³`, q.sy ? `${sig(q.sy)} MPa` : "–"]);
    }
    if (!rows.length) return;
    blocks.push({ kind: "p", text: t("Bodies with their own material:") });
    blocks.push({ kind: "table", widths: [4, 2, 2, 2, 2], rows: [[t("Name"), t("Elastic modulus"), t("Poisson's ratio"), t("Density"), t("Yield strength")], ...rows] });
  }

  /** What the report says: the study, its set-up and the results of the last pass, in the UI language. */
  private reportOf(): SimReport | null {
    const r = this.res, S = r && !r.cases ? r.nl?.nlSteps : undefined, at = this.frame;
    if (!r || !S || at === S.lambda.length - 1) return this.reportOf0();
    this.useStep(r, S.lambda.length - 1);   // the report is of full load, whatever step is shown
    try { return this.reportOf0(); } finally { this.useStep(r, at); this.showPlot(); }
  }

  private reportOf0(): SimReport | null {
    this.repMarks = [];
    const doc = this.host.doc(), st = this.study(), res = this.res, last = res?.passes.at(-1);
    if (!doc || !st || !res || !last || this.stale()) return null;
    const m = this.matOf(doc), off = new Set(st.suppressed ?? []);
    const blocks: ReportBlock[] = [];
    const kv = (rows: string[][]) => blocks.push({ kind: "table", rows: [[t("Property"), t("Value")], ...rows], widths: [2, 3] });
    const n3 = (c: number[], f: number, unit: string) => `X ${sig(c[0] * f)}, Y ${sig(c[1] * f)}, Z ${sig(c[2] * f)} ${unit}`;
    const faces = (it: StudySupport | StudyLoad) => it.type === "gravity" || it.type === "temperature" ? "–" : it.type === "flowp" ? t("faces the fluid touches") : it.type === "centrifugal" && !it.faces.length ? this.axisText(it as StudyLoad) : this.pickText(it);
    const name = (it: StudySupport | StudyLoad) => (it.name ?? it.id) + (off.has(it.id) ? ` (${t("left out")})` : "");
    blocks.push({ kind: "h", text: t("Study") });
    if (last.modes && st.kind === "buckling") return this.bucklingReport(doc, st, res, last);
    if (last.modes) return this.modalReport(doc, st, res, last);
    if (last.thermal) return this.thermalReport(doc, st, res, last);
    kv([[t("Document"), doc.name], [t("Study"), st.name], [t("Kind"), t("Static")], [t("Passes"), `${res.passes.length} / ${st.settings.passes}`],
      [t("Unknowns"), last.dofs.toLocaleString("en-US").replace(/,/g, " ")], [t("Time"), `${(res.ms / 1000).toFixed(1)} s`]]);
    blocks.push({ kind: "h", text: t("Material") });
    if (m) kv([[t("Name"), m.name], [t("Elastic modulus"), `${sig(m.E ?? NaN)} GPa`], [t("Poisson's ratio"), sig(m.nu ?? NaN)], [t("Density"), `${sig(m.density)} g/cm³`],
      ...(m.sy ? [[t("Yield strength"), `${sig(m.sy)} MPa`]] : [])]);
    this.bodyMatBlocks(doc, blocks);
    this.printBlocks(st, m, blocks);
    blocks.push({ kind: "h", text: t("Supports") });
    if (st.settings.relief) blocks.push({ kind: "p", text: `${t("Inertia relief")}. ${t(RELIEF_NOTE)}` });
    else blocks.push({ kind: "table", widths: [3, 3, 2, 4], rows: [[t("Name"), t("Type"), t("Applied to"), t("Details")], ...st.supports.map(s => [name(s), t(SUPPORT_LABEL[s.type]), faces(s),
      s.type === "hinge" && s.axialFree ? t("Free to slide along the axis") : s.type === "dirs" ? ["X", "Y", "Z"].filter((_, i) => (s.dirs ?? [true, true, true])[i]).join(", ")
        : s.type === "disp" ? ["X", "Y", "Z"].map((a, i) => ((s.dirs ?? [true, true, true])[i] ? `${a} ${sig((s.disp ?? [0, 0, 0])[i])} mm` : "")).filter(Boolean).join(", ")
        : s.type === "elastic" ? `${t("Normal")} ${sig(s.kn ?? 0)} N/mm³, ${t("In the face")} ${sig(s.kt ?? 0)} N/mm³` : ""])] });
    blocks.push({ kind: "h", text: t("Loads") });
    blocks.push({ kind: "table", widths: [3, 3, 2, 4], rows: [[t("Name"), t("Type"), t("Applied to"), t("Value")], ...st.loads.map(l => {
      const c = (l.comp ?? [{ v: 0 }, { v: 0 }, { v: 0 }]).map(x => x.v), pull = l.flip ? `, ${t("Reverse (pull)")}` : "";
      const val = l.type === "force" ? (l.normal && !l.on ? `${sig(l.value?.v ?? 0)} N, ${t("Along the face normal")}${pull}` : n3(c, 1, "N"))
        : l.type === "pressure" ? `${sig(l.value?.v ?? 0)} MPa${pull}` : l.type === "centrifugal" ? `${sig(l.value?.v ?? 0)} rpm${l.accel ? `, ${sig(l.accel)} rad/s²` : ""}`
        : l.type === "torque" ? `${sig((l.value?.v ?? 0) * 1e-3)} N·m${l.flip ? `, ${t("Reverse direction")}` : ""}` : l.type === "bearing" ? n3(c, 1, "N")
        : l.type === "hydro" ? `${sig(l.value?.v ?? 0)} kg/m³, ${this.levelText(l)}` : l.type === "temperature" ? this.tempText(l) : l.type === "flowp" ? this.flowpText(l)
        : l.type === "remote" ? `${n3(c, 1, "N")}; ${n3((l.mom ?? []).map(x => x?.v ?? 0), 1e-3, "N·m")}; ${t("at ({x}, {y}, {z}) mm", { x: sig((l.at ?? [0, 0, 0])[0]), y: sig((l.at ?? [0, 0, 0])[1]), z: sig((l.at ?? [0, 0, 0])[2]) })}` : l.type === "moment" ? n3(c, 1e-3, "N·m") : n3(c, 1e-3, "m/s²");
      return [name(l), t(LOAD_LABEL[l.type]), faces(l), val];
    })] });
    if (res.cases?.length) {
      blocks.push({ kind: "h", text: t("Load cases") });
      blocks.push({ kind: "table", widths: [3, 5, 2, 2], rows: [[t("Name"), t("Loads"), `${t("Max von Mises stress")}, MPa`, `${t("Max displacement")}, ${units.current}`],
        ...res.cases.map(c => { const cs = st.cases?.find(x => x.id === c.id), lp = c.passes.at(-1)!;
          return [this.caseName(c), st.loads.filter(l => !off.has(l.id) && !cs?.off.includes(l.id)).map(l => l.name ?? l.id).join(", "), sig(lp.maxVm), sig(lp.maxU * UNITS[units.current].f)]; })] });
    }
    if (st.refine?.length) {
      blocks.push({ kind: "h", text: t(REFINE_LABEL) });
      blocks.push({ kind: "table", widths: [3, 2, 1], rows: [[t("Name"), t("Applied to"), t("Level")], ...st.refine.map(r => [(r.name ?? r.id) + (off.has(r.id) ? ` (${t("left out")})` : ""), this.pickText(r), String(r.level)])] });
    }
    blocks.push({ kind: "h", text: t("Results") });
    const f = (v: number[]) => sig(Math.hypot(v[0], v[1], v[2]));
    const hs = this.hotList(), singular = hs.some(h => h.singular), real = singular ? hs.find(h => !h.singular) : undefined, peak = real?.vm ?? last.maxVm;
    const rows: string[][] = [[t("Max von Mises stress"), `${sig(last.maxVm)} MPa${singular ? ` (${t("Stress singularity: value depends on refinement")})` : ""}`]];
    if (res.cases?.length) rows.unshift([t("Load case"), this.enveloped ? t("Envelope (highest of all cases)") : this.caseName(res.cases[Math.max(0, this.caseSel)])]);
    if (real) rows.push([t("Highest stress away from singularities"), `${sig(real.vm)} MPa`]);
    rows.push([t("Max displacement"), this.lenText(last.maxU)]);
    if (last.large && !this.enveloped) rows.push([t("Large deflection"), last.large.reached < 1 ? t("{p} % of the load reached in {n} step|{p} % of the load reached in {n} steps", { p: sig(last.large.reached * 100), n: last.large.steps }) : t("Full load in {n} step|Full load in {n} steps", { n: last.large.steps })]);
    if (last.plastic && !this.enveloped) {
      const pl = last.plastic;
      rows.push([t("Plasticity"), pl.reached < 1 ? t("The part gave way at {p} % of the load", { p: sig(pl.reached * 100) })
        : pl.yielded > 0 ? t("{p} % of the material yielded", { p: pl.yielded < 0.001 ? "< 0.1" : sig(pl.yielded * 100) }) : t("No material yielded")]);
      if (pl.peq > 0) rows.push([t("Largest plastic strain"), `${sig(pl.peq * 100)} %`]);
    }
    if (last.accel && !this.enveloped) {
      rows.push([t("Acceleration"), `${sig(Math.hypot(...last.accel.a) * 1e-3)} m/s² (${last.accel.a.map(x => sig(x * 1e-3)).join(", ")})`]);
      if (Math.hypot(...last.accel.alpha) > 1e-9) rows.push([t("Angular acceleration"), `${sig(Math.hypot(...last.accel.alpha))} rad/s² (${last.accel.alpha.map(x => sig(x)).join(", ")})`]);
    }
    const lowSf = this.lowSf(last, peak);
    if (lowSf != null) rows.push([t("Lowest safety factor (yield)"), sig(lowSf)]);
    const errs = last.errors, eLast = errs.at(-1), eBefore = errs.length > 1 ? errs[errs.length - 2] : null;
    if (eLast != null) rows.push([t("Estimated error"), `≈ ${sig(eLast)} %`]);
    else if (eBefore != null) rows.push([t("Estimated error"), `< ${sig(eBefore)} %`]);
    if (!this.enveloped) rows.push([t("Applied load"), `${f(last.applied.force)} N (${last.applied.force.map(x => sig(x)).join(", ")})`]);
    last.reactions.forEach((re, i) => rows.push([`${t("Reaction")} ${this.nameOf(res.ids[i] ?? "")}`, `${f(re.force)} N (${re.force.map(x => sig(x)).join(", ")})`]));
    const pc = this.enveloped ? null : this.printChecked(last);
    if (pc) rows.push([t("Safety factor of the walls"), pc.skin == null ? "–" : sig(pc.skin)], [t("Safety factor of the infill"), pc.core == null ? "–" : sig(pc.core)],
      [t("Safety factor of the layer bond"), pc.bond == null ? "–" : sig(pc.bond)], [t("Printed mass"), `${sig(pc.mass * 1000)} g`]);
    kv(rows);
    const S = !this.enveloped && !res.cases ? res.nl?.nlSteps : undefined;
    if (S && S.lambda.length > 1) {
      const uf = UNITS[units.current].f, c = loadCurve(S), fy = firstYield(S, last.plastic ? this.yieldAt(last, 0) : 0);
      blocks.push({ kind: "h", text: t("Over the load") });
      blocks.push({ kind: "series", times: c.load.map(l => l * 100), lines: [{ name: t("Largest displacement"), v: c.u.map(u => u * uf), color: SERIES_COLORS[0] }],
        label: t("Largest displacement, {u}, against the share of the load", { u: units.current }), endText: "100 %" });
      if (fy != null) blocks.push({ kind: "p", text: t("Yield starts at about {p} % of the load", { p: sig(fy * 100) }) });
      else if (last.plastic) blocks.push({ kind: "p", text: t("Nothing reaches yield up to full load") });
    }
    const keep = { ...this.plot };
    const kinds: PlotKind[] = ["vm", "u", ...(this.hasYield() ? ["sf" as PlotKind] : []), ...(this.fatigueReady() ? ["fsf" as PlotKind] : [])];
    for (const k of kinds) this.pushImage(blocks, this.capture(k));
    this.plot = keep;
    this.showPlot();
    if (this.probes.length && this.saved) {
      const [unit, uf] = this.plotUnit(), label = t(PLOTS.find(p => p[0] === this.plot.kind)![1]);
      blocks.push({ kind: "table", widths: [2, 3], rows: [[t("Probe"), `${label}${unit ? `, ${unit}` : ""}`], ...this.probes.map((p, i) => [String(i + 1), sig(this.probeValue(p) * uf)])] });
    }
    if (hs.length) {
      const uf = UNITS[units.current].f;
      blocks.push({ kind: "h", text: t("Hot spots") });
      blocks.push({ kind: "table", widths: [1, 3, 4, 5], rows: [["#", `${t("von Mises stress")}, MPa`, `X, Y, Z, ${units.current}`, t("Note")],
        ...hs.map((h, i) => [String(i + 1), sig(h.vm), h.at.map(x => String(Number((x * uf).toFixed(3)))).join(", "), h.singular ? t("Stress singularity: value depends on refinement") : ""])] });
    }
    this.fatigueBlocks(last, peak, blocks);
    if (!this.enveloped) blocks.push({ kind: "h", text: t("Convergence") });
    if (!this.enveloped) blocks.push({ kind: "table", widths: [1, 2, 2, 2, 2], rows: [[t("Pass"), t("Unknowns"), t("Energy change"), t("Est. error"), t("Time")],
      ...res.passes.map((p, i) => [String(p.pass), p.dofs.toLocaleString("en-US").replace(/,/g, " "), p.change == null ? "–" : `${sig(p.change)} %`, errs[i] == null ? "–" : `${i === errs.length - 1 ? "≈ " : ""}${sig(errs[i]!)} %`, `${(p.ms / 1000).toFixed(1)} s`])] });
    if (errs.filter(e => e != null).length > 1) blocks.push({ kind: "chart", errs, label: t("Estimated error per pass") });
    for (const line of this.localNotes(res.passes)) blocks.push({ kind: "p", muted: true, text: line });
    blocks.push({ kind: "p", muted: true, text: last.converged ? t("Converged: the last pass changed the strain energy by {n} %.", { n: sig(last.change ?? 0) })
      : last.change != null ? t("Not converged to {tol} % yet (last change {n} %). Stress near sharp corners keeps rising with accuracy.", { tol: sig(st.settings.energyTol), n: sig(last.change) })
      : t("One pass only: no convergence check.") });
    this.compareBlocks(blocks);
    blocks.push({ kind: "h", text: t("Assumptions") });
    if (evenCells(this.study())) blocks.push({ kind: "p", text: t(HOLE_NOTE) });
    blocks.push({ kind: "p", text: t(assumptionsOf(last)) });
    return { title: t("Structural analysis report"), sub: `${doc.name} · ${st.name} · ${new Date().toLocaleString(lang())} · MöbiusCAD ${__APP_VERSION__}`, blocks };
  }

  /** The report's print settings (FR-PRT-012). */
  private printBlocks(st: Study, m: MatRef | null, blocks: ReportBlock[]) {
    const pr = this.printOf(st);
    if (!pr) return;
    blocks.push({ kind: "h", text: t("Printed part") });
    const b = m ? bondStrength(pr, m) : null;
    blocks.push({ kind: "table", widths: [2, 3], rows: [[t("Property"), t("Value")], [t("Infill"), `${trim(pr.infill)} %, ${t(PATTERN_NAME[pr.pattern])}`], [t("Walls"), `${pr.perimeters} × ${trim(pr.width)} mm`],
      [t("Top layers"), `${trim(pr.top)} mm`], [t("Bottom layers"), `${trim(pr.bottom)} mm`], [t("Up on the bed"), `X ${sig(pr.up[0])}, Y ${sig(pr.up[1])}, Z ${sig(pr.up[2])}`],
      ...(b ? [[t("Layer bond strength"), `${sig(b.v)} MPa${b.estimate ? " ≈" : ""}`]] : [])] });
    blocks.push({ kind: "p", text: t(PRINT_NOTE) });
  }

  /** What a buckling result says about the loads as set: the lowest load factor in words. */
  private buckleVerdict(last: PassResult): { text: string; bad: boolean } {
    const f = last.modes?.[0]?.factor;
    if (f == null) return last.reversed != null
      ? { text: t("These loads do not buckle the model: they pull where a push would. Turned the other way round, they would buckle it at {n} times their size.", { n: sig(-last.reversed) }), bad: false }
      : { text: t("No buckling shape was found for these loads."), bad: false };
    return f < 1 ? { text: t("The model buckles under these loads: it gives way at {n} of their size.", { n: sig(f) }), bad: true }
      : { text: t("The model holds these loads without buckling. They could grow {n} times before it does.", { n: sig(f) }), bad: false };
  }

  private buckleNote(st: Study, last: PassResult): string {
    return last.converged ? t("Converged: the last pass changed the lowest load factor by {n} %.", { n: sig(last.change ?? 0) })
      : last.change != null ? t("Not converged to {tol} % yet (last change {n} %).", { tol: sig(st.settings.energyTol), n: sig(last.change) })
        + (this.modalUnsettled(last) ? " " + (last.pass < MODAL_PASSES ? t("The load factors are still falling: set more passes.") : t("The load factors are still falling: the true ones are likely lower.")) : "")
      : t("One pass only: no convergence check.");
  }

  /** Results of a buckling study: the lowest load factor, what it means, the shapes and the passes. */
  private bucklingHtml(r: Results, last: PassResult): string {
    const modes = last.modes ?? [], sel = this.modeIndex(last), v = this.buckleVerdict(last);
    let html = `<dl class="sim-kv">` + (modes.length ? `<dt>${esc(t("Lowest load factor"))}</dt><dd data-v="bfactor">${sig(modes[0].factor ?? 0)}</dd>` : "") + `</dl>`;
    html += `<p class="sim-note ${v.bad ? "sim-warn" : ""}" data-v="bverdict">${esc(v.text)}</p>`;
    html += this.cappedNote(last);
    html += `<table class="sim-hot sim-modes sim-buckles"${modes.length ? "" : " hidden"}><thead><tr><th>#</th><th title="${esc(t("The loads times this number buckle the model in this shape"))}">${esc(t("Load factor"))}</th></tr></thead><tbody>`
      + modes.map((m, i) => `<tr data-a="mode" data-mode="${i}" tabindex="0" class="${i === sel ? "sel" : ""}"><td>${i + 1}</td><td data-v="bf">${sig(m.factor ?? 0)}</td></tr>`).join("") + `</tbody></table>`;
    if (modes.length) html += `<p class="sim-note muted">${esc(t("Click a row to see its shape. The size of a buckling shape means nothing: only its form does."))}</p>`;
    html += `<table class="sim-passes"><thead><tr><th>${esc(t("Pass"))}</th><th>${esc(t("Unknowns"))}</th><th>${esc(t("Load factor change"))}</th><th>${esc(t("Time"))}</th></tr></thead><tbody>`
      + r.passes.map(p => `<tr><td>${p.pass}</td><td${p.memory ? ` title="${esc(t("Memory: about {n} MB", { n: Math.max(1, Math.round(p.memory / 2 ** 20)) }))}"` : ""}>${p.dofs.toLocaleString("en-US").replace(/,/g, " ")}</td><td>${p.change == null ? "–" : `${sig(p.change)} %`}</td><td>${(p.ms / 1000).toFixed(1)} s</td></tr>`).join("") + `</tbody></table>`;
    html += this.compareHtml();
    if (!this.running) {
      const st = this.study();
      if (r.cached) html += this.keptNote(r);
      if (st) html += `<p class="sim-note ${this.modalUnsettled(last) ? "sim-warn" : "muted"}" data-v="buckleconv">${esc(this.buckleNote(st, last))}</p>`;
      if (r.parts) html += `<p class="sim-note muted sim-bonded">${esc(t("The part's {n} bodies are analysed bonded: joined wherever they touch.", { n: r.parts }))}${r.bodyMats ? ` ${esc(t("Each body has its own material."))}` : ""}</p>`;
      html += `<p class="sim-note muted sim-assume" data-v="blimit">${esc(t(BUCKLE_LIMITS))}</p>`;
      if (!this.stale() && modes.length) html += `<button class="btn small" data-a="report">${esc(t("Report…"))}</button> <button class="btn small" data-a="stl" title="${esc(t("Save the deformed shape, at the scale shown, as an STL file"))}">${esc(t("Export deformed shape"))} (<span translate="no">STL</span>)</button>`;
    }
    return html;
  }

  private bucklingReport(doc: SimDoc, st: Study, res: Results, last: PassResult): SimReport {
    const m = this.matOf(doc), off = new Set(st.suppressed ?? []), blocks: ReportBlock[] = [], modes = last.modes ?? [];
    const kv = (rows: string[][]) => blocks.push({ kind: "table", rows: [[t("Property"), t("Value")], ...rows], widths: [2, 3] });
    blocks.push({ kind: "h", text: t("Study") });
    kv([[t("Document"), doc.name], [t("Study"), st.name], [t("Kind"), t("Buckling")], [t("Passes"), `${res.passes.length} / ${Math.min(MODAL_PASSES, st.settings.passes)}`],
      [t("Unknowns"), last.dofs.toLocaleString("en-US").replace(/,/g, " ")], [t("Time"), `${(res.ms / 1000).toFixed(1)} s`]]);
    blocks.push({ kind: "h", text: t("Material") });
    if (m) kv([[t("Name"), m.name], [t("Elastic modulus"), `${sig(m.E ?? NaN)} GPa`], [t("Poisson's ratio"), sig(m.nu ?? NaN)]]);
    this.bodyMatBlocks(doc, blocks);
    blocks.push({ kind: "h", text: t("Supports") });
    blocks.push({ kind: "table", widths: [3, 3, 4], rows: [[t("Name"), t("Type"), t("Applied to")], ...st.supports.map(s => [(s.name ?? s.id) + (off.has(s.id) ? ` (${t("left out")})` : ""), t(SUPPORT_LABEL[s.type]), this.pickText(s)])] });
    blocks.push({ kind: "h", text: t("Loads") });
    blocks.push({ kind: "table", widths: [3, 3, 4], rows: [[t("Name"), t("Type"), t("Applied to")], ...st.loads.map(l => [(l.name ?? l.id) + (off.has(l.id) ? ` (${t("left out")})` : ""), t(LOAD_LABEL[l.type]), l.type === "gravity" ? "" : this.pickText(l)])] });
    blocks.push({ kind: "h", text: t("Buckling") });
    blocks.push({ kind: "p", text: this.buckleVerdict(last).text });
    if (modes.length) blocks.push({ kind: "table", widths: [1, 3], rows: [["#", t("Load factor")], ...modes.map((x, i) => [String(i + 1), sig(x.factor ?? 0)])] });
    const keep = { ...this.plot }, sel = this.modeSel, anim = this.animate;
    this.animate = false;
    for (let i = 0; i < Math.min(4, modes.length); i++) { this.modeSel = i; this.pushImage(blocks, this.capture("u")); }
    this.plot = keep; this.modeSel = sel; this.animate = anim;
    this.showPlot();
    blocks.push({ kind: "h", text: t("Convergence") });
    blocks.push({ kind: "table", widths: [1, 2, 2, 2], rows: [[t("Pass"), t("Unknowns"), t("Load factor change"), t("Time")],
      ...res.passes.map(p => [String(p.pass), p.dofs.toLocaleString("en-US").replace(/,/g, " "), p.change == null ? "–" : `${sig(p.change)} %`, `${(p.ms / 1000).toFixed(1)} s`])] });
    blocks.push({ kind: "p", muted: !this.modalUnsettled(last), text: this.buckleNote(st, last) });
    this.compareBlocks(blocks);
    blocks.push({ kind: "h", text: t("Assumptions") });
    blocks.push({ kind: "p", text: t(BUCKLE_LIMITS) });
    return { title: t("Structural analysis report"), sub: `${doc.name} · ${st.name} · ${new Date().toLocaleString(lang())} · MöbiusCAD ${__APP_VERSION__}`, blocks };
  }

  private modalReport(doc: SimDoc, st: Study, res: Results, last: PassResult): SimReport {
    const m = this.matOf(doc), off = new Set(st.suppressed ?? []), blocks: ReportBlock[] = [];
    const kv = (rows: string[][]) => blocks.push({ kind: "table", rows: [[t("Property"), t("Value")], ...rows], widths: [2, 3] });
    blocks.push({ kind: "h", text: t("Study") });
    kv([[t("Document"), doc.name], [t("Study"), st.name], [t("Kind"), t("Modal")], [t("Passes"), `${res.passes.length} / ${Math.min(MODAL_PASSES, st.settings.passes)}`],
      [t("Unknowns"), last.dofs.toLocaleString("en-US").replace(/,/g, " ")], [t("Time"), `${(res.ms / 1000).toFixed(1)} s`], [t("Mass"), `${sig((last.mass ?? 0) * 1000)} kg`]]);
    blocks.push({ kind: "h", text: t("Material") });
    if (m) kv([[t("Name"), m.name], [t("Elastic modulus"), `${sig(m.E ?? NaN)} GPa`], [t("Poisson's ratio"), sig(m.nu ?? NaN)], [t("Density"), `${sig(m.density)} g/cm³`]]);
    this.bodyMatBlocks(doc, blocks);
    this.printBlocks(st, m, blocks);
    blocks.push({ kind: "h", text: t("Supports") });
    if (st.supports.length) blocks.push({ kind: "table", widths: [3, 3, 2, 4], rows: [[t("Name"), t("Type"), t("Applied to"), t("Details")], ...st.supports.map(s => [(s.name ?? s.id) + (off.has(s.id) ? ` (${t("left out")})` : ""), t(SUPPORT_LABEL[s.type]), this.pickText(s),
      s.type === "hinge" && s.axialFree ? t("Free to slide along the axis") : s.type === "dirs" ? ["X", "Y", "Z"].filter((_, i) => (s.dirs ?? [true, true, true])[i]).join(", ") : ""])] });
    else blocks.push({ kind: "p", text: t("No supports: the part is free.") });
    blocks.push({ kind: "h", text: t("Modes") });
    if (st.settings.range) blocks.push({ kind: "p", text: t("Modes between {a} and {b} Hz.", { a: sig(st.settings.range.from), b: sig(st.settings.range.to) }) + (last.more ? " " + t("{n} modes were found, the most a study finds, and the range goes on: more modes may lie in it.", { n: MAX_MODES }) : "") });
    const sum = [0, 1, 2].map(c => (last.modes ?? []).reduce((a, x) => a + x.eff[c], 0));
    blocks.push({ kind: "table", widths: [1, 3, 2, 2, 2], rows: [["#", `${t("Frequency")}, Hz`, `${t("Effective mass")} X, %`, "Y, %", "Z, %"], ...this.modeRows(last), ["", t("Sum"), ...sum.map(v => (100 * v).toFixed(1))]] });
    if ((last.modes ?? []).length > 1) {
      blocks.push({ kind: "p", muted: true, text: t("Effective mass added up over the modes:") });
      blocks.push({ kind: "table", widths: [1, 3, 2, 2, 2], rows: [["#", `${t("Frequency")}, Hz`, "X, %", "Y, %", "Z, %"], ...this.modeRows(last, true)] });
    }
    const ex = parseExcitation(st.excite ?? ""), near = this.nearModes(last);
    if (ex != null) blocks.push({ kind: "p", text: near.length
      ? t("Resonance risk: mode {list} lies within 10 % of the excitation at {f} Hz.|Resonance risk: modes {list} lie within 10 % of the excitation at {f} Hz.", { n: near.length, list: near.map(i => `${i + 1} (${sig(last.modes![i].hz)} Hz)`).join(", "), f: sig(ex) })
      : t("No mode found lies within 10 % of the excitation at {f} Hz.", { f: sig(ex) }) });
    const keep = { ...this.plot }, sel = this.modeSel, anim = this.animate;
    this.animate = false;
    const elastic = (last.modes ?? []).map((x, i) => (x.rigid ? -1 : i)).filter(i => i >= 0).slice(0, 4);
    for (const i of elastic) { this.modeSel = i; this.pushImage(blocks, this.capture("u")); }
    this.plot = keep; this.modeSel = sel; this.animate = anim;
    this.showPlot();
    blocks.push({ kind: "h", text: t("Convergence") });
    blocks.push({ kind: "table", widths: [1, 2, 2, 2], rows: [[t("Pass"), t("Unknowns"), t("Frequency change"), t("Time")],
      ...res.passes.map(p => [String(p.pass), p.dofs.toLocaleString("en-US").replace(/,/g, " "), p.change == null ? "–" : `${sig(p.change)} %`, `${(p.ms / 1000).toFixed(1)} s`])] });
    blocks.push({ kind: "p", muted: !this.modalUnsettled(last), text: this.modalNote(st, last) });
    this.compareBlocks(blocks);
    blocks.push({ kind: "h", text: t("Assumptions") });
    blocks.push({ kind: "p", text: t(ASSUMPTIONS) });
    return { title: t("Structural analysis report"), sub: `${doc.name} · ${st.name} · ${new Date().toLocaleString(lang())} · MöbiusCAD ${__APP_VERSION__}`, blocks };
  }

  /** A hydrostatic pressure's fluid surface. */
  private levelText(l: StudyLoad): string { return t("surface at {a} = {v} mm", { a: (l.axis ?? "z").toUpperCase(), v: sig(l.level ?? 0) }); }

  /** A centrifugal load without faces: its world axis. */
  private axisText(l: StudyLoad): string { return t("Axis {a} at the origin", { a: (l.axis ?? "z").toUpperCase() }); }

  /** Where the model sits and which way is down: what natural convection goes by (FR-TBC-010/011). */
  private enclosureHtml(st: Study): string {
    const e = st.settings.enclosure ?? "open", d = st.settings.down ?? [0, 0, -1];
    const dk = DOWNS.find(([, v]) => v.every((x, i) => x === d[i]))?.[0] ?? "";
    return `<label class="pm-field" title="${esc(t("Natural convection is weaker in a chassis: its film coefficients are multiplied by this factor. A preset also sets the ambient temperature."))}"><span>${esc(t("Enclosure"))}</span><select data-k="enclosure">`
      + ENCLOSURES.map(x => `<option value="${x.id}"${x.id === e ? " selected" : ""}>${esc(t(x.label))} (${sig(x.factor)})</option>`).join("")
      + `<option value="custom"${e === "custom" ? " selected" : ""}>${esc(t("Custom"))}</option></select></label>`
      + (e === "custom" ? `<label class="pm-field"><span>${esc(t("Convection factor"))}</span><input type="number" data-k="efactor" min="0.05" max="1" step="0.05" value="${sig(enclosureFactor(st.settings))}"></label>` : "")
      + `<label class="pm-field" title="${esc(t("Gravity's direction: natural convection depends on which faces stand upright and which face up or down"))}"><span>${esc(t("Down"))}</span><select data-k="down">`
      + DOWNS.map(([l]) => `<option value="${l}"${l === dk ? " selected" : ""}>${l}</option>`).join("") + (dk ? "" : `<option value="" selected>${esc(t("Custom"))}</option>`) + `</select></label>`;
  }

  /** What a thermal item is set to, for the tree and the report. */
  /** A heat load's power over time (FR-TLOAD-005), in a transient study only. */
  private profileGroup(l: StudyLoad, group: (legend: string, inner: string) => string): string {
    if (!this.study()?.settings.transient) return "";
    const p = l.profile, kind = p?.kind ?? "";
    const qf = (q: string, label: string, v: number | undefined) => `<label class="pm-field"><span>${esc(label)}</span><span class="pm-in"><input type="text" inputmode="decimal" data-q="${q}" value="${v != null ? trim(v) : ""}" spellcheck="false" /><span class="muted">s</span></span></label>`;
    let inner = `<label class="pm-field"><span>${esc(t("Power"))}</span><select data-k="profile">${[["", "Constant"], ["step", "Switched on later"], ["duty", "Duty cycle"], ["table", "Table"], ["expr", "Expression of t"]].map(([v, l2]) => `<option value="${v}"${v === kind ? " selected" : ""}>${esc(t(l2))}</option>`).join("")}</select></label>`;
    if (p?.kind === "step") inner += qf("pat", t("On from"), p.at ?? 0);
    else if (p?.kind === "duty") inner += qf("pon", t("On for"), p.on) + qf("pper", t("Every"), p.period) + qf("pdel", t("Starting at"), p.delay ?? 0);
    else if (p?.kind === "expr") { const bad = exprIssue(p.f); inner += `<label class="pm-field pm-col"><span>${esc(t("Share of the power at t, s"))}</span><input type="text" data-k="pexpr" value="${esc(p.f)}" spellcheck="false" aria-invalid="${!!bad}" /></label>` + (bad ? `<p class="pm-help sim-bad" data-v="pexprbad" role="alert">${esc(t(bad.key, bad.params))}</p>` : ""); }
    else if (p?.kind === "table") inner += `<label class="pm-field pm-col"><span>${esc(t("Time, s and share of the power"))}</span><textarea data-k="ptable" rows="5" spellcheck="false" aria-describedby="sim-ptable-bad">${esc(p.pts.map(r => `${trim(r[0])} ${trim(r[1])}`).join("\n"))}</textarea></label><p class="sim-prob" id="sim-ptable-bad" data-v="ptablebad" role="alert" hidden>${esc(t(TABLE_BAD))}</p>`;
    inner += `<p class="pm-help muted">${esc(kind === "duty" ? t("Full power for the on time of every cycle, none for the rest.") : kind === "table" ? t("One row per line: time and the share of the power (1 = full), straight between rows.") : kind === "expr" ? t("An expression of the time t in seconds, 1 = full power, e.g. 0.5 + 0.5*sin(2*pi*t/60) or min(1, t/120). sin and cos take radians; below 0 counts as 0.") : kind === "step" ? t("No power until then, full power after.") : t("Full power from the start."))}</p>`;
    return group(t("Over time"), inner);
  }

  /** A thermal study's Time section (FR-TSOL-006): steady, or over time with its end, output interval and start temperature. */
  private timeHtml(st: Study, doc: SimDoc): string {
    const tr = st.settings.transient, amb = st.settings.ambient ?? DEFAULT_AMBIENT, dis = this.running ? " disabled" : "";
    let html = `<div class="sim-sec sim-tsec"><h4>${esc(t("Time"))}</h4><label class="chk" title="${esc(t(TIP.transient))}"><input type="checkbox" data-k="transient"${tr ? " checked" : ""}${dis} />${esc(t("Over time (transient)"))}</label>`;
    if (!tr) return html + `<p class="sim-note muted">${esc(t("Steady state: the temperatures the part settles at once it has warmed up."))}</p></div>`;
    html += `<label class="pm-field"><span>${esc(t("End time"))}, s</span><input type="number" data-k="tend" min="0" step="any" value="${sig(tr.end)}"${dis}></label>`
      + `<label class="pm-field"><span>${esc(t("Results every"))}, s</span><input type="number" data-k="tout" min="0" step="any" value="${sig(tr.out)}"${dis}></label>`
      + `<label class="pm-field"><span>${esc(t("Start temperature"))}, °C</span><input type="number" data-k="tstart" step="any" value="${tr.t0 != null ? sig(tr.t0) : ""}" placeholder="${esc(t("ambient"))} ${sig(amb)}"${dis}></label>`;
    if (!this.host.asm()) {
      const m = this.matOf(doc);
      html += !m ? "" : m.density && m.cp ? `<p class="sim-note muted" data-v="rcp">${esc(t("Density"))} ${sig(m.density)} g/cm³ · ${esc(t("specific heat"))} ${sig(m.cp)} J/(kg·K)</p>` : `<p class="sim-prob" data-v="rcp">${esc(t("A transient study needs a material with a density and a specific heat."))} <button class="btn small" data-a="tmat"${dis}>${esc(t("Pick a material"))}</button></p>`;
    }
    return html + `<p class="sim-note muted">${esc(t("The solver picks its own time steps. Each heat source can be switched on later or cycled: open it to set its power over time."))}</p></div>`;
  }

  /** Forced air fields: speed (or a fan's flow through an opening) and the flow direction (FR-TBC-005). */
  private forcedHtml(f: ForcedAir, q: (k: string, label: string, v: number, unit: string) => string): string {
    const d = flowLabel(f.dir);
    return (f.fan ? q("fanq", t("Fan flow"), f.fan.q, "m³/h") + q("fana", t("Opening the air passes through"), f.fan.a, "cm²")
      + `<div class="pm-field"><span>${esc(t("Air speed"))}</span><span data-v="fanv">${sig(forcedSpeed(f))} m/s</span></div>` : q("speed", t("Air speed"), f.speed, "m/s"))
      + `<label class="chk pm-chk"><input type="checkbox" data-k="fanon"${f.fan ? " checked" : ""} />${esc(t("Speed from a fan's flow"))}</label>`
      + `<label class="pm-field" title="${esc(t("Which way the air moves over the faces"))}"><span>${esc(t("Flow direction"))}</span><select data-k="flow">${FLOWS.map(([l]) => `<option value="${l}"${l === d ? " selected" : ""}>${l}</option>`).join("")}</select></label>`;
  }

  /** FR-FCPL-001: which flow study a convection item takes its film from, and whether that study has a result to give. */
  private flowFilmHtml(id: string, fls: Study[]): string {
    const f = fls.find(x => x.id === id), h = f?.flow?.heat;
    const state = !f ? t("That flow study is gone: pick another.")
      : !h?.on || h.walls === "none" ? t("Turn on heat in that flow study and give its walls a temperature or a power first.")
        : this.flow.filmKey(id) ? t("Solved: the film follows its result.") : t("Solve that flow study first: the film comes from its result.");
    return `<label class="pm-field"><span>${esc(t("Flow study"))}</span><select data-k="fflow">${f ? "" : `<option value="" selected>?</option>`}${fls.map(x => `<option value="${esc(x.id)}"${x.id === id ? " selected" : ""} translate="no">${esc(x.name)}</option>`).join("")}</select></label>`
      + `<p class="pm-help${f && this.flow.filmKey(id) ? " muted" : " sim-warn"}" data-v="fflowstate">${esc(state)}</p>`
      + `<p class="pm-help muted">${esc(t("Each face takes the film coefficient and the air temperature next to it from the flow study's solved heat, so the air warms up along the way as it did there. Solve the flow study again after changing the model or the flow."))}</p>`;
  }

  private thermalText(it: StudySupport | StudyLoad, st: Study): string {
    const amb = (s: StudySupport) => `${sig(s.ambient ?? st.settings.ambient ?? DEFAULT_AMBIENT)} °C`;
    if (it.type === "temp") return `${sig(it.temp ?? 0)} °C`;
    if (it.type === "insul") return t("no heat crosses");
    if (it.type === "chassis") return it.rth !== undefined ? `${sig(it.rth)} K/W, ${amb(it)}` : `${sig(it.temp ?? 0)} °C`;
    if (it.type === "conv" && it.rth !== undefined && !it.all) return `${sig(it.rth)} K/W, ${amb(it)}`;
    if (it.type === "conv" && it.flow) { const f = this.flow.filmStudies().find(x => x.id === it.flow); return `${t("air from flow study")} ${f ? f.name : "?"}`; }
    if (it.type === "conv" && it.natural) return `${t("natural convection")}, ${amb(it)}`;
    if (it.type === "conv" && it.forced) return `${t("forced air")} ${sig(forcedSpeed(it.forced))} m/s ${flowLabel(it.forced.dir)}, ${amb(it)}`;
    if (it.type === "conv") return `${sig(it.h ?? 0)} W/(m²·K), ${amb(it)}`;
    if (it.type === "rad") return `ε ${sig(it.emis ?? 0)}, ${amb(it)}`;
    if (it.type === "radx") return `ε ${sig(it.emis ?? 0.9)} / ${sig(it.emis2 ?? it.emis ?? 0.9)}`;
    const prof = (l: StudyLoad) => (st.settings.transient && l.profile ? `, ${profileText(l.profile, t)}` : "");
    if (it.type === "heat") return `${sig(it.value?.v ?? 0)} W${it.each && !(it.body && !this.host.asm()) ? ` ${t("each")}` : ""}${prof(it)}`;
    if (it.type === "vheat") return `${sig(it.value?.v ?? 0)} W/m³${prof(it)}`;
    if (it.type === "hflux") return `${sig(it.value?.v ?? 0)} W/m²${prof(it)}`;
    if (it.type === "pkgheat") return `${sig((it.parts ?? []).reduce((a, x) => a + (x.off || !(x.p >= PACKAGE_MIN_POWER) || !x.comps.length ? 0 : x.p), 0))} W${prof(it)}`;
    return "";
  }

  private thermalReport(doc: SimDoc, st: Study, res: Results, last: PassResult): SimReport {
    const m = this.matOf(doc), off = new Set(st.suppressed ?? []), T = last.thermal!;
    const blocks: ReportBlock[] = [{ kind: "h", text: t("Study") }];
    const kv = (rows: string[][]) => blocks.push({ kind: "table", rows: [[t("Property"), t("Value")], ...rows], widths: [2, 3] });
    const name = (it: StudySupport | StudyLoad) => (it.name ?? it.id) + (off.has(it.id) ? ` (${t("left out")})` : "");
    const on = (it: StudySupport | StudyLoad) => ((it.type === "heat" && it.body) || it.type === "vheat" ? (res.comps ? t("whole component") : t("whole body")) : this.pickText(it));
    kv([[t("Document"), doc.name], [t("Study"), st.name], [t("Kind"), st.settings.transient ? t("Transient thermal") : t("Thermal")], [t("Ambient temperature"), `${sig(st.settings.ambient ?? DEFAULT_AMBIENT)} °C`], [t("Enclosure"), `${t(ENCLOSURES.find(x => x.id === (st.settings.enclosure ?? "open"))?.label ?? "Custom")} (${sig(enclosureFactor(st.settings))})`], [t("Passes"), `${res.passes.length} / ${Math.min(THERMAL_PASSES, st.settings.passes)}`],
      ...(res.comps ? [] : [[t("Material"), m?.name ?? "–"], [t("Thermal conductivity"), `${sig(m?.k ?? 0)} W/(m·K)`]])]);
    const parts = this.partGroups(d => T.comps?.[d]?.max ?? -Infinity), pname = (d: number) => parts.find(g => g.ds.includes(d))?.name ?? res.comps?.[d]?.name ?? "";
    if (res.comps && res.bodyMats) {
      blocks.push({ kind: "h", text: t("Components") });
      blocks.push({ kind: "table", widths: [3, 3, 2], rows: [[t("Component"), t("Material"), `${t("Thermal conductivity")}, W/(m·K)`], ...parts.map(({ name, top: i }) => [name, res.bodyMats![i]?.name ?? "–", res.bodyMats![i]?.kz ? `${sig(res.bodyMats![i].k ?? 0)} / ${sig(res.bodyMats![i].kz!)}` : sig(res.bodyMats![i]?.k ?? 0)])] });
      if (parts.some(g => g.ds.length > 1)) blocks.push({ kind: "p", muted: true, text: t("A part made of several bodies is one row: the material is its hottest body's, the temperatures its highest.") });
    }
    blocks.push({ kind: "h", text: t("Heat sources") });
    if (!st.loads.length) blocks.push({ kind: "p", text: t("None.") });
    else blocks.push({ kind: "table", widths: [3, 3, 2, 3], rows: [[t("Name"), t("Type"), t("Applied to"), t("Details")], ...st.loads.map(l => [name(l), t(LOAD_LABEL[l.type]), on(l), this.thermalText(l, st)])] });
    blocks.push({ kind: "h", text: t("Cooling and fixed temperatures") });
    blocks.push({ kind: "table", widths: [3, 3, 2, 3], rows: [[t("Name"), t("Type"), t("Applied to"), t("Details")], ...st.supports.map(s => [name(s), t(SUPPORT_LABEL[s.type]), on(s), this.thermalText(s, st)])] });
    blocks.push({ kind: "h", text: t("Results") });
    if (res.cases?.length) {
      blocks.push({ kind: "table", widths: [3, 2, 2, 3], rows: [[t("Power case"), `${t("Highest temperature")}, °C`, `${t("Heat put in")}, W`, t("Heat sources")],
        ...res.cases.map(c => { const cs = st.cases?.find(x => x.id === c.id), T = c.passes.at(-1)!.thermal!;
          return [this.caseName(c), sig(T.max), sig(T.applied), st.loads.filter(l => !cs?.off.includes(l.id) && !off.has(l.id)).map(l => l.name ?? l.id).join(", ") || "–"]; })] });
      kv([[t("Power case shown"), this.enveloped ? t("Envelope (hottest of all cases)") : this.caseName(res.cases[Math.max(0, this.caseSel)])]]);
    }
    const out = T.flows.reduce((a, f) => a + f.out, 0);
    kv([[t("Highest temperature"), `${sig(T.max)} °C`], [t("Lowest temperature"), `${sig(T.min)} °C`], [t("Heat put in"), `${sig(T.applied)} W`],
      ...T.flows.map((f, i) => [`${f.out < 0 ? t("Heat brought in") : t("Heat taken away")}: ${this.nameOf(res.ids[i] ?? "")}`, `${sig(Math.abs(f.out))} W (${t("mean")} ${sig(f.mean)} °C${f.h !== undefined ? `, ${sig(f.h * 1e6)} W/(m²·K)` : ""})`]), [t("Heat taken away in total"), `${sig(out)} W`]]);
    const run = res.tr?.transient;
    if (run) {
      const k = Math.max(0, this.frame), end = run.times[run.times.length - 1], set = st.settings.transient;
      const series = this.probeSeries(), comps = this.compSeries(), shown = this.compsShown(comps), colorOf = (i: number) => SERIES_COLORS[i % SERIES_COLORS.length];
      const lines = [{ name: t("Hottest point"), v: Array.from(run.max), color: "#e03131" }, ...series.map((s, i) => ({ name: s.name, v: Array.from(s.v), color: colorOf(i) })),
        ...comps.flatMap((c, j) => (shown.has(c.d) ? [{ name: c.name, v: Array.from(c.v), color: colorOf(series.length + j) }] : []))];
      blocks.push({ kind: "h", text: t("Over time") });
      kv([...(set ? [[t("End time"), timeText(set.end)], [t("Results every"), timeText(set.out)], [t("Start temperature"), set.t0 != null ? `${sig(set.t0)} °C` : `${t("ambient")} ${sig(st.settings.ambient ?? DEFAULT_AMBIENT)} °C`]] : []),
        [t("Time shown"), timeText(run.times[k])], [t("Start"), `${sig(run.t0)} °C`], [t("Hottest at the end"), `${sig(run.max[run.max.length - 1])} °C ${t("after {t}", { t: timeText(end) })}`],
        ...(run.steady != null ? [[t("Steady state at full power"), `${sig(run.steady)} °C`]] : []), [t("Time steps"), String(run.steps)], [t("Heat capacity"), `${sig(run.capacity)} J/K`]]);
      blocks.push({ kind: "series", times: Array.from(run.times), lines, label: t("Temperature over time"), endText: timeText(end) });
      const step = Math.max(1, Math.ceil(run.times.length / 12));
      blocks.push({ kind: "table", widths: [2, 2, 2, 2], rows: [[`${t("Time")}`, `${t("Hottest point")}, °C`, `${t("Heat put in")}, W`, `${t("Heat taken away")}, W`],
        ...run.times.flatMap((tm, i) => (i % step === 0 || i === run.times.length - 1 ? [[timeText(tm), sig(run.max[i]), sig(run.put[i]), sig(run.out[i])]] : []))] });
    }
    if (T.exchanges?.length) {
      blocks.push({ kind: "h", text: t("Radiation between faces") });
      blocks.push({ kind: "table", widths: [3, 2, 2, 3], rows: [[t("Name"), t("View factor"), `${t("Heat")}, W`, `${t("Mean temperatures")}, °C`], ...T.exchanges.map((x, i) => [this.nameOf(res.xids?.[i] ?? ""), sig(x.f), sig(x.heat), Number.isFinite(x.ta) ? `${sig(x.ta)} → ${sig(x.tb)}` : "–"])] });
    }
    if (res.comps && T.comps) blocks.push({ kind: "table", widths: [3, 2, 2, 2], rows: [[t("Component"), `${t("Max")}, °C`, `${t("Mean")}, °C`, `${t("Heat")}, W`], ...parts.map(g => { const c = T.comps![g.top], p = g.ds.reduce((a, d) => a + (T.comps![d]?.power ?? 0), 0); return [g.name, sig(c?.max ?? NaN), sig(c?.mean ?? NaN), p ? sig(p) : "–"]; })] });
    if (res.comps && T.comps && parts.length > 1 && T.comps.every(c => c.conv !== undefined)) {
      const held = T.comps.some(c => Math.abs(c.held!) > 1e-9), w = (v: number) => sig(v).replace("-", "−");
      blocks.push({ kind: "h", text: t("Where the heat goes") });
      blocks.push({ kind: "table", widths: held ? [3, 2, 2, 2, 2] : [3, 2, 2, 2], rows: [[t("Component"), `${t("Air")}, W`, `${t("Radiation")}, W`, ...(held ? [`${t("Fixed T")}, W`] : []), `${t("Neighbours")}, W`],
        ...parts.map(g => { const sum = (k: "conv" | "rad" | "held" | "cond") => g.ds.reduce((a, d) => a + (T.comps![d]?.[k] ?? 0), 0); return [g.name, w(sum("conv")), w(sum("rad")), ...(held ? [w(sum("held"))] : []), w(sum("cond"))]; })] });
    }
    const pts = this.partTempRows(res);
    if (pts.length) {
      blocks.push({ kind: "h", text: t("Part temperatures") });
      const life = pts.some(x => x.life !== undefined);
      blocks.push({ kind: "table", widths: life ? [3, 2, 2, 2, 2] : [3, 2, 2, 2], rows: [[t("Part"), "°C", t("Kind"), `${t("Limit")}, °C`, ...(life ? [`${t("Life")}, h`] : [])], ...pts.map(x => [x.name, sig(x.t), (x.kind === "junction" ? t("Junction") : x.kind === "case" ? t("Case") : t("Body")) + (x.caseOnly ? "*" : ""), x.limit === undefined ? "–" : sig(x.limit), ...(life ? [x.life === undefined ? "–" : hours(x.life)] : [])])] });
      if (pts.some(x => x.caseOnly)) blocks.push({ kind: "p", text: t("* Case temperature only: type the part's Rjc (junction to case, K/W) in the Parts table of the package heat load to get its junction temperature.") });
    }
    const tcs = res.comps ? this.partContacts(T.contacts ?? [], (w, c, flip) => { w.heat += flip ? -c.heat : c.heat; if (Math.abs(c.ta - c.tb) > Math.abs(w.ta - w.tb)) { w.ta = flip ? c.tb : c.ta; w.tb = flip ? c.ta : c.tb; } if (w.type !== c.type) w.type = "resistance"; }) : [];
    if (tcs.length) {
      blocks.push({ kind: "h", text: t("Connections") });
      blocks.push({ kind: "table", widths: [4, 2, 2, 2, 2], rows: [[t("Components"), t("Contact"), `${t("Area")}, mm²`, `${t("Heat")}, W`, "ΔT, °C"],
        ...tcs.map(c => [`${pname(c.a)} – ${pname(c.b)}`, t(c.type === "perfect" ? "Perfect" : c.type === "air" ? "Still air" : "Pad or contact resistance"), sig(c.area), sig(Math.abs(c.heat)), pct(Math.abs(c.ta - c.tb))])] });
    }
    const paths = this.heatPaths(res);
    if (paths.length) {
      const sh = (v: number, p: number) => `${Math.round((100 * v) / p)} %`;
      blocks.push({ kind: "h", text: t("Heat paths") });
      const cc = paths.some(x => x.chassis > 0);
      blocks.push({ kind: "table", widths: cc ? [3, 1, 2, 2, 2, 2] : [3, 1, 2, 2, 2], rows: [[t("Part"), "W", t("Board"), t("Surface"), ...(cc ? [t("Chassis")] : []), t("Other")], ...paths.map(x => [x.name, sig(x.p), sh(x.board, x.p), sh(x.air, x.p), ...(cc ? [sh(x.chassis, x.p)] : []), sh(Math.max(0, x.other), x.p)])] });
    }
    const was = { ...this.plot };
    for (const k of ["temp", "flux"] as PlotKind[]) this.pushImage(blocks, this.capture(k));
    this.plot = was;
    this.showPlot();
    const th = this.thermalHot();
    if (th?.temps.length || th?.corners.length) {
      const uf = UNITS[units.current].f, xyz = (a: number[]) => a.map(x => String(Number((x * uf).toFixed(3)))).join(", ");
      blocks.push({ kind: "h", text: t("Hottest points") });
      blocks.push({ kind: "table", widths: [1, 3, 4, 5], rows: [["#", `${t("Temperature")}, °C`, `X, Y, Z, ${units.current}`, t("Note")],
        ...th.temps.map((h, i) => [String(i + 1), sig(h.vm), xyz(h.at), ""]),
        ...th.corners.map((h, i) => [`⚠ ${i + 1}`, `${sig(h.vm * 1e6)} W/m²`, xyz(h.at), t("Heat flux at a sharp corner: value depends on refinement")])] });
    }
    this.compareBlocks(blocks);
    blocks.push({ kind: "h", text: t("Convergence") });
    blocks.push({ kind: "table", widths: [1, 2, 2, 2, 2], rows: [[t("Pass"), t("Unknowns"), t("Temperature change"), t("Est. error"), t("Time")],
      ...res.passes.map((p, i) => [String(p.pass), String(p.dofs), p.change == null ? "–" : `${pct(p.change)} %`, last.errors[i] == null ? "–" : `${pct(last.errors[i]!)} %`, `${(p.ms / 1000).toFixed(1)} s`])] });
    for (const line of this.localNotes(res.passes)) blocks.push({ kind: "p", muted: true, text: line });
    blocks.push({ kind: "p", text: t(THERMAL_ASSUMPTIONS) });
    return { title: t("Thermal analysis report"), sub: `${doc.name} · ${st.name} · ${new Date().toLocaleString(lang())} · MöbiusCAD ${__APP_VERSION__}`, blocks };
  }

  private modalNote(st: Study, last: PassResult): string {
    return last.converged ? t("Converged: the last pass changed the frequencies by at most {n} %.", { n: sig(last.change ?? 0) })
      : last.change != null ? t("Not converged to {tol} % yet (last change {n} %).", { tol: sig(st.settings.energyTol), n: sig(last.change) })
        + (this.modalUnsettled(last) ? " " + (last.pass < MODAL_PASSES ? t("The frequencies are still falling: set more passes.") : t("The frequencies are still falling: the true ones are likely lower.")) : "")
      : t("One pass only: no convergence check.");
  }

  /** A modal result whose last pass still moved a frequency by more than `MODAL_UNSETTLED` %: shown as a warning. */
  private modalUnsettled(last: PassResult): boolean { return !last.converged && (last.change ?? 0) > MODAL_UNSETTLED; }

  /** Report: asks for the format, then saves the file. `as` skips the question. */
  async report(as?: "pdf" | "html") {
    if (this.running || !this.res || this.stale()) { toast(t("Solve the study first.")); return; }
    const kind = as ?? await chooseModal(t("Report"), this.study()?.kind === "thermal" ? t("The study, its heat sources and cooling, the results with pictures of the current view, and the convergence.") : t("The study, its supports and loads, the results with pictures of the current view, and the convergence."), [{ key: "pdf", label: "PDF" }, { key: "html", label: t("Web page (HTML)") }]);
    if (!kind) return;
    const rep = this.reportOf();
    this.renderAll();
    if (!rep) return;
    const doc = this.host.doc()!, st = this.study()!;
    const stem = `${doc.name}-${st.name}`.replace(/[\\/:*?"<>|]+/g, "_");
    try {
      if (kind === "html") download(new Blob([reportHtml(rep, lang())], { type: "text/html" }), `${stem}-report.html`);
      else {
        const [jsPDF, bytes] = await Promise.all([pdfWriter(), fetch(fontUrl).then(r => r.arrayBuffer())]);
        const u8 = new Uint8Array(bytes);
        let bin = "";
        for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode(...u8.subarray(i, i + 0x8000));
        download(reportPdf(jsPDF, rep, btoa(bin)), `${stem}-report.pdf`);
      }
      this.lastReport = { kind, blocks: rep.blocks.length, images: rep.blocks.filter(b => b.kind === "image").length, series: rep.blocks.filter(b => b.kind === "series").length, texts: rep.blocks.flatMap(b => (b.kind === "table" ? b.rows.flat() : b.kind === "h" || b.kind === "p" ? [b.text] : [])).join("\n"), marks: this.repMarks };
    } catch (e) {
      toast(t("Could not save: {err}", { err: (e as Error).message }), true);
    }
  }

  // ---------- rendering ----------

  private renderAll() {
    this.renderBar();
    this.renderTree();
    this.renderPanel();
    this.renderLegend();
    this.renderStatus();
    // the Assistant's Check my study reads the study again
    window.dispatchEvent(new Event("mc-sim-changed"));
  }

  /** The ▾ menu of a bar group: its other commands, each with its icon and tooltip. */
  private flyMenu(caret: HTMLButtonElement) {
    const key = caret.dataset.fly as keyof typeof MORE, menu = document.getElementById("mc-menu");
    if (!menu || !MORE[key]) return;
    const label = (k: string) => t((SUPPORT_LABEL as Record<string, string>)[k] ?? (LOAD_LABEL as Record<string, string>)[k] ?? k);
    menu.innerHTML = `<div class="mc-menu-h" role="presentation">${esc(t(FLY_TITLE[key]))}</div>` + MORE[key].map(k => `<button role="menuitem" tabindex="-1" data-s="${k}" title="${esc(t(TIP[k] ?? ""))}"><span class="mc-i" aria-hidden="true">${ICON[k]}</span>${esc(label(k))}</button>`).join("");
    menu.hidden = false;
    const r = caret.getBoundingClientRect(), m = menu.getBoundingClientRect();
    menu.style.left = `${Math.max(8, Math.min(r.left - 40, innerWidth - m.width - 8))}px`;
    menu.style.top = `${Math.min(r.bottom + 4, innerHeight - m.height - 8)}px`;
    caret.setAttribute("aria-expanded", "true");
    const btns = [...menu.querySelectorAll<HTMLButtonElement>("button")];
    const close = (back: boolean) => { menu.hidden = true; menu.innerHTML = ""; menu.onkeydown = null; caret.setAttribute("aria-expanded", "false"); if (back) caret.focus(); };
    btns.forEach(b => b.addEventListener("click", () => { close(false); this.command(b.dataset.s!); }));
    menu.onkeydown = e => {
      const k = btns.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); btns[(k + (e.key === "ArrowDown" ? 1 : -1) + btns.length) % btns.length].focus(); }
      else if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); e.stopPropagation(); close(true); }
    };
    btns[0]?.focus();
  }

  private renderBar() {
    // the first draw comes while the page is still being set up
    queueMicrotask(() => window.dispatchEvent(new Event("sim-probing")));
    const el = $("#sim-tools");
    if (cmTab() !== "simulation") return;
    const st = this.study(), busy = this.running;
    const btn = (id: string, label: string, title: string, o: { on?: boolean; dis?: boolean; why?: string } = {}) =>
      `<button class="mc-b${o.on ? " on" : ""}${KEEP_LABEL.has(id) ? " mc-keep" : ""}" data-s="${id}" title="${esc(title)}"${o.on != null ? ` aria-pressed="${!!o.on}"` : ""}${o.dis ? ` disabled${o.why ? ` data-why="${esc(o.why)}" aria-description="${esc(o.why)}"` : ""}` : ""}><span class="mc-i" aria-hidden="true">${ICON[id]}</span><span class="mc-l">${esc(label)}</span></button>`;
    const group = (label: string, inner: string) => `<div class="mc-g" role="group" aria-label="${esc(label)}">${inner}</div>`;
    const sep = `<div class="mc-sep"></div>`;
    // the less used commands of a group wait behind ▾, so the bar keeps its words (a CAD app's Fixtures ▾ / External Loads ▾)
    const fly = (b: string, key: string) => (key ? `<span class="mc-fly">${b}<button class="mc-caret" data-fly="${key}" aria-haspopup="menu" aria-expanded="false" title="${esc(t(FLY_TITLE[key]))}" aria-label="${esc(t(FLY_TITLE[key]))}"${busy ? " disabled" : ""}>${chev("down")}</button></span>` : b);
    this.syncMode();
    const away = this.away(), awayWhy = away ? t(this.mode === "thermal" ? "Start a thermal study first" : this.mode === "flow" ? "Start a flow study first" : "Start a structural study first") : "";
    const asm = this.host.asm();
    const thermal = this.mode === "thermal";
    const mode = (id: "mode-structural" | "mode-thermal" | "mode-flow", label: string, title: string, on: boolean, why = "") =>
      `<button class="mc-b sim-mode-b${on ? " on" : ""}" data-s="${id}" role="radio" aria-checked="${on}" title="${esc(title)}"${why ? ` disabled data-why="${esc(why)}" aria-description="${esc(why)}"` : busy && !on ? " disabled" : ""}><span class="mc-i" aria-hidden="true">${ICON[id]}</span><span class="mc-l">${esc(label)}</span></button>`;
    const pick = `<div class="mc-g sim-mode" role="radiogroup" aria-label="${esc(t("Analysis"))}">`
      + mode("mode-structural", t("Structural"), t("Structural analysis: stress, displacement and natural frequencies"), this.mode === "structural")
      + mode("mode-thermal", t("Thermal"), t("Thermal analysis: temperatures and heat flow"), thermal)
      + mode("mode-flow", t("Flow"), t("Flow analysis: a liquid or gas through the model"), this.mode === "flow") + `</div>`;
    if (this.mode === "flow") {
      el.innerHTML = pick + sep + this.flow.barHtml(btn, group, sep, busy, away || !st);
      return;
    }
    const solve = away ? btn("solve", t("Solve"), t("Run the analysis"), { dis: true, why: awayWhy }) + btn("results", t("Results"), t("Show or hide the result plot on the model"), { dis: true, why: awayWhy })
      + btn("probe", t("Probe"), t(thermal ? "Click the result plot to read the temperature at a point" : "Click the result plot to read the stress, displacement or safety factor at a point"), { dis: true, why: awayWhy }) + btn("report", t("Report"), t("Save the study and its results as a report"), { dis: true, why: awayWhy })
      : (busy ? btn("stop", t("Stop"), t("Stop the analysis")) : btn("solve", t("Solve"), t("Run the analysis"), { dis: !st }))
      + btn("results", t("Results"), t("Show or hide the result plot on the model"), { on: this.plot.on && !!this.res && !this.stale(), dis: !this.res || this.stale() })
      + this.probeButton(btn, busy, thermal)
      + btn("report", t("Report"), t("Save the study and its results as a report"), { dis: busy || !this.res || this.stale() });
    if (thermal) {
      el.innerHTML = pick + sep + group(t("Study"), btn("newthermal", t("Thermal study"), t(asm ? "New thermal study: the temperatures of this assembly and where its heat goes" : TIP.newthermal), { dis: busy }) + (asm ? "" : btn("mat", t("Material"), t("The part's material: thermal conductivity"), { dis: busy })) + btn("ambient", t("Ambient"), t(TIP.ambient), { dis: busy }) + btn("transient", t("Over time"), t(TIP.transient), { dis: busy, on: !!(st?.kind === "thermal" && st.settings.transient) }))
        + sep + group(t("Heat sources"), THERMAL_LOADS.filter(k => k !== "pkgheat").map(k => btn(k, t(LOAD_LABEL[k]), t(TIP[k]), { dis: busy })).join(""))
        + sep + group(t("Cooling"), THERMAL_SUPPORTS.filter(k => !MORE.cool.includes(k)).map((k, i, a) => fly(btn(k, t(SUPPORT_LABEL[k]), t(TIP[k]), { dis: busy }) + (k === "conv" ? btn("fan", t("Forced air"), t(TIP.fan), { dis: busy }) : ""), i === a.length - 1 ? "cool" : "")).join(""))
        + sep + group(t("Solve"), solve);
      return;
    }
    if (st?.kind === "topology" && !away && !asm) {
      const fresh = !!this.topo.freshOf(st), tBusy = busy || this.topo.busy;
      el.innerHTML = pick + sep + group(t("Study"), btn("new", t("Static study"), t("New static study of this part"), { dis: tBusy }) + btn("newtopology", t("Topology study"), t(TOPO_TIP), { dis: tBusy }) + btn("mat", t("Material"), t("The part's material: elastic modulus, Poisson's ratio, strength"), { dis: tBusy }))
        + sep + group(t("Supports"), (["fixed", "sliding", "dirs"] as SupportType[]).map(k => btn(k, t(SUPPORT_LABEL[k]), t(TIP[k]), { dis: tBusy })).join(""))
        + sep + group(t("Loads"), (["force", "pressure"] as LoadType[]).map(k => btn(k, t(LOAD_LABEL[k]), t(TIP[k]), { dis: tBusy })).join(""))
        + sep + group(t("Lighten"), btn("keep", t(KEEP_SOLID), t("Faces that must stay as they are, such as bolt holes and mounting faces"), { dis: tBusy }))
        + sep + group(t("Solve"), (tBusy ? btn("stop", t("Stop"), t("Stop the analysis")) : btn("solve", t("Solve"), t("Find the lighter shape")))
          + btn("results", t("Results"), t("Show or hide the shape on the model"), { on: fresh && this.topo.isShown, dis: !fresh, why: t("Solve the study first") }));
      return;
    }
    const noLoads = st?.kind === "modal", noRefine = noLoads || st?.kind === "buckling";
    el.innerHTML = pick + sep + group(t("Study"), btn("new", t("New study"), asm ? t("New static study of this assembly") : t("New static study of this part"), { dis: busy }) + btn("newmodal", t("Modal study"), asm ? t("New modal study: the natural frequencies and mode shapes of this assembly") : t("New modal study: the natural frequencies and mode shapes of this part"), { dis: busy }) + btn("newbuckling", t("Buckling study"), asm ? t("New buckling study: by how much the loads can grow before this assembly buckles") : t("New buckling study: by how much the loads can grow before this part buckles"), { dis: busy }) + (asm ? "" : btn("newtopology", t("Topology study"), t(TOPO_TIP), { dis: busy })) + (asm ? "" : btn("mat", t("Material"), t("The part's material: elastic modulus, Poisson's ratio, strength"), { dis: busy })))
      + sep + group(t("Supports"), SUPPORTS.filter(k => !MORE.sup.includes(k)).map((k, i, a) => fly(btn(k, t(SUPPORT_LABEL[k]), t(TIP[k]), { dis: busy }), i === a.length - 1 ? "sup" : "")).join(""))
      + (noLoads ? "" : sep + group(t("Loads"), LOADS.filter(k => !MORE.load.includes(k)).map((k, i, a) => fly(btn(k, t(LOAD_LABEL[k]), t(TIP[k]), { dis: busy }), i === a.length - 1 ? "load" : "")).join("")))
      + sep + group(t("Connections"), (asm ? btn("weld", t(WELD_LABEL), t("A weld along edges where two components meet"), { dis: busy }) + btn("spot", t(SPOT_LABEL), t("Spot welds at points, through one component into the next"), { dis: busy }) : "") + btn("connector", t(CONNECTOR_LABEL), t("A rigid or spring connector between two sets of faces"), { dis: busy }) + btn("mass", t(MASS_LABEL), t("A mass spread over faces: it weighs and lowers the natural frequencies"), { dis: busy }))
      + sep + group(t("Solve"), btn("refine", t(REFINE_LABEL), t("Local accuracy: the solution starts finer at the picked faces"), { dis: busy || noRefine }) + solve);
  }

  /** No study of the bar's analysis yet: what each study answers and one button to start it (and the way back to the open one). */
  private emptyHtml(open: Study | null): string {
    const asm = this.host.asm(), thermal = this.mode === "thermal";
    const back = open ? `<p class="sim-back"><button class="btn small" data-a="back">${esc(t("Back to {name}", { name: "\u0000" })).replace("\u0000", `<span translate="no">${esc(open.name)}</span>`)}</button></p>` : "";
    if (this.mode === "flow") return `<div class="sim-empty">${this.flow.emptyHtml((a, label, what, primary) => `<div class="sim-start"><button class="btn${primary ? " primary" : ""}" data-a="${a}">${esc(label)}</button><p class="muted">${esc(what)}</p></div>`)}${back}</div>`;
    const intro = thermal ? t(asm ? "A thermal study finds the temperatures of the assembly and where its heat goes." : "A thermal study finds the temperatures of the part and where its heat goes.")
      : asm ? t("A study holds the supports and loads of one analysis. The assembly is solved as it is, without a mesh: every component with its part's material, joined where they touch.") : t("A study holds the supports and loads of one analysis. The part is solved as it is, without a mesh.");
    const choice = (a: string, label: string, what: string, primary: boolean) => `<div class="sim-start"><button class="btn${primary ? " primary" : ""}" data-a="${a}">${esc(label)}</button><p class="muted">${esc(what)}</p></div>`;
    const choices = thermal ? choice("newthermal", t("New thermal study"), t("Temperatures and heat flow, steady or over time."), true)
      : choice("new", t("New static study"), t("Stress, displacement and safety factor under supports and loads."), true)
        + choice("newmodal", t("New modal study"), t("Natural frequencies and mode shapes."), false)
        + choice("newbuckling", t("New buckling study"), t("By how much the loads can grow before a slender shape gives way sideways."), false)
        + (asm ? "" : choice("newtopology", t("New topology study"), t("A lighter shape: where material can go while the part stays stiff."), false));
    return `<div class="sim-empty"><p>${esc(intro)}</p>${choices}${back}</div>`;
  }

  /** An empty list's line: the bar commands that add to it. */
  private addFromBar(kinds: string[]): string {
    const label = (k: string) => t((SUPPORT_LABEL as Record<string, string>)[k] ?? (LOAD_LABEL as Record<string, string>)[k] ?? k);
    return t("None yet. Add one from the bar: {list}", { list: kinds.map(label).join(", ") });
  }

  /**
   * The strip of steps at the top of a study: each with a tick once it is done, the first one missing marked. A click on
   * a step that is missing starts it; on one that is done, goes to its section.
   */
  private stepsHtml(st: Study): string {
    const doc = this.host.doc();
    if (!doc) return "";
    type Step = { key: string; label: string; done: boolean; go: string; cmd?: string };
    let steps: Step[], solved: boolean, ready: boolean;
    if (st.kind === "flow") {
      const s = this.flow.stepState(st);
      steps = [{ key: "fluid", label: tAs("Fluid", "Fluid (flow)"), done: true, go: ".sim-fluid" }, s.tunnel ? { key: "wind", label: t("Wind"), done: s.ready, go: ".sim-wind" } : { key: "open", label: t("Openings"), done: s.ready, go: ".sim-openings" }];
      solved = s.solved; ready = s.ready;
    } else {
      const m = this.matOf(doc), matOk = st.kind === "thermal" ? !!m && !!m.k : !!m && !!m.E && m.nu != null;
      const LABEL: Record<string, [string, string]> = { mat: [t("Material"), ".sim-mat"], heat: [t("Heat"), ".sim-heat"], out: [t("Cooling"), ".sim-cool"], support: [tAs("Supports", "Supports (step)"), ".sim-sup"], load: [t("Loads"), ".sim-loads"] };
      const todo = studyTodo(st, matOk, this.host.asm());
      // a step whose item lost its face is open again: its button goes to the marked item
      const off = new Set(st.suppressed ?? []), lost = (l: { id: string; faces?: FaceRef[] }[]) => l.some(x => !off.has(x.id) && this.facesGone(x));
      const broken: Record<string, boolean> = { support: lost(st.supports), out: lost(st.supports), load: lost(st.loads), heat: lost(st.loads) };
      steps = todo.map(i => ({ key: i.key, label: LABEL[i.key][0], done: i.done && !broken[i.key], go: LABEL[i.key][1], ...(broken[i.key] ? {} : { cmd: i.cmd }) }));
      ready = steps.every(i => i.done);
      solved = st.kind === "topology" ? !!this.topo.freshOf(st) : !!this.res && !this.stale() && !this.running;
    }
    steps.push({ key: "solve", label: tAs("Solve", "Solve (step)"), done: solved, go: "", cmd: "solve" }, { key: "results", label: tAs("Results", "Results (step)"), done: solved, go: ".sim-res" });
    const cur = steps.find(s => !s.done)?.key;
    return `<ol class="sim-steps" aria-label="${esc(t("Steps of the study"))}">${steps.map((s, i) => {
      const off = (s.key === "results" && !solved) || (s.key === "solve" && !ready), state = s.done ? t("done") : s.key === cur ? t("next") : "";
      return `<li class="${s.done ? "done" : s.key === cur ? "cur" : ""}"><button type="button" data-a="step" data-step="${s.key}" data-go="${s.go}"${s.cmd && (!s.done || s.key === "solve") ? ` data-c="${s.cmd}"` : ""}${s.key === cur ? ' aria-current="step"' : ""}${off ? " disabled" : ""}><span class="n" aria-hidden="true">${s.done ? "✓" : i + 1}</span><span>${esc(s.label)}</span>${state ? `<span class="sr-only">, ${esc(state)}</span>` : ""}</button></li>`;
    }).join("")}</ol>`;
  }

  /** A face the item was on is no longer on the part (a feature was suppressed or changed). Not told in assemblies, whose hidden components show no faces. */
  private facesGone(it: { faces?: FaceRef[]; faces2?: FaceRef[] }): boolean {
    const all = [...(it.faces ?? []), ...(it.faces2 ?? [])];
    if (!all.length || this.host.asm() || !this.host.idle()) return false;
    const names = this.host.faceNames();
    return names.length > 0 && all.some(f => !names.includes(f.name));
  }

  /** What the open study still needs before it can be solved, each step a button that starts it. */
  private todoHtml(st: Study): string {
    const doc = this.host.doc();
    if (!doc) return "";
    const thermal = st.kind === "thermal", m = this.matOf(doc);
    const matOk = thermal ? !!m && !!m.k : !!m && !!m.E && m.nu != null;
    const items = studyTodo(st, matOk, this.host.asm());
    if (!items.length || items.every(i => i.done)) return "";
    return `<div class="sim-todo"><p class="sim-todo-h">${esc(t("To solve:"))}</p><ul>${items.map(i => i.done
      ? `<li class="done" data-todo="${i.key}"><span aria-hidden="true">✓</span> ${esc(t(i.text))}</li>`
      : `<li data-todo="${i.key}"><span aria-hidden="true">○</span> <button class="sim-link" data-a="todo" data-c="${i.cmd}">${esc(t(i.text))}</button></li>`).join("")}</ul></div>`;
  }

  private renderTree() {
    const el = $("#sim-tree");
    const doc = this.host.doc();
    if (!doc) { el.innerHTML = ""; return; }
    const st = this.study();
    if (!st || this.away()) { el.innerHTML = this.emptyHtml(st); return; }
    const list = doc.studies ?? [];
    const thermal = st.kind === "thermal";
    const m = this.matOf(doc), matOk = thermal ? !!m && !!m.k : !!m && !!m.E && m.nu != null, own = st.mats?.[""], solids = this.host.asm() ? [] : this.host.bodies();
    const ownMats = [...new Set(this.bodyKeys(doc).map(k => this.bodyMatOf(doc, k)?.name).filter((n): n is string => !!n && n !== m?.name))];
    const studyMat = `<div class="sim-smat"><span>${esc(t("In this study"))}</span><button class="btn small${own ? " own" : ""}" data-a="smat" data-b="" title="${esc(t("Another material for this study only: the part keeps its own"))}">${own ? `<span translate="no">${esc(own.name)}</span>` : esc(t("As the part"))}</button></div>`
      + (solids.length > 1 ? `<ul class="sim-complist sim-smats">${solids.map(b => { const q = st.mats?.[b.key], cur = this.bodyMatOf(doc, b.key); return `<li data-body="${esc(b.key)}"><span class="sim-cname" translate="no">${esc(b.name)}</span><button class="btn small${q ? " own" : ""}" data-a="smat" data-b="${esc(b.key)}" title="${esc(q ? t("Material picked for this study") : t("The body's material in the part"))}">${cur ? `<span translate="no">${esc(cur.name)}</span>` : esc(t("As the part"))}</button></li>`; }).join("")}</ul>` : "");
    // a study just made is not wrong yet: what it still needs is a plain line until Solve is tried
    const missed = this.tried.has(st.id) || !!doc.material, need = (text: string) => `<p class="${missed ? "sim-prob" : "sim-note muted"}" data-v="matneed">${esc(t(text))}</p>`;
    const off = new Set(st.suppressed ?? []);
    const row = (it: StudySupport | StudyLoad | StudyRefine | StudyExtra, load: boolean) => {
      const isOff = off.has(it.id), bad = this.problems.get(it.id) ?? (!isOff && this.facesGone(it) ? "E-SIM-REF" : undefined);
      return `<li class="sim-row${isOff ? " off" : ""}${bad ? " bad" : ""}${this.edit?.draft.id === it.id ? " cur" : ""}" data-id="${it.id}">`
        + `<button class="sim-name" data-a="edit" translate="no" title="${esc(t("Edit"))}"><i class="sim-dot ${it.type === "refine" ? "ref" : it.type === "keep" ? "keep" : it.type === "connector" ? "conn" : it.type === "mass" ? "mass" : it.type === "weld" ? "weld" : load ? "load" : "sup"}" aria-hidden="true"></i><span>${esc(it.name ?? it.id)}</span></button>`
        + `<span class="sim-meta">${isThermalType(it.type) ? esc(`${(it.type === "heat" && (it as StudyLoad).body) || it.type === "vheat" ? (this.host.asm() ? t("whole component") : t("whole body")) : this.pickText(it)} · ${this.thermalText(it as StudyLoad, st)}`) : it.type === "gravity" ? esc(this.valueText(it as StudyLoad)) : it.type === "temperature" ? this.tempText(it as StudyLoad, true) : it.type === "flowp" ? `${esc(t("faces the fluid touches"))} · ${this.flowpText(it as StudyLoad, true)}` : it.type === "centrifugal" && !it.faces.length ? esc(this.axisText(it as StudyLoad)) : esc(it.type === "connector" ? t(it.kind === "spring" ? "spring" : "rigid") : [this.pickText(it), this.valueText(it as StudyLoad)].filter(Boolean).join(" · "))}${it.type === "mass" ? ` · ${trim(it.mass)} kg` : it.type === "refine" ? ` · ${esc(t("level {n}", { n: it.level }))}` : it.type === "weld" ? (it.on === "points" ? ` · ⌀ ${trim(it.dia ?? DEFAULT_SPOT)} mm` : ` · a ${trim(it.throat)} mm`) : ""}</span>`
        + `<button class="sim-ib" data-a="toggle" aria-pressed="${isOff}" title="${esc(isOff ? t("Include in the analysis") : t("Leave out of the analysis"))}" aria-label="${esc(isOff ? t("Include in the analysis") : t("Leave out of the analysis"))}">${isOff ? "○" : "●"}</button>`
        + `<button class="sim-ib" data-a="del" title="${esc(t("Delete"))}" aria-label="${esc(t("Delete"))}">×</button>`
        + (bad ? `<p class="sim-prob">${esc(this.errorText(`${bad}: ${it.id}`))}</p>` : "")
        + `</li>`;
    };
    const none = (text: string) => `<li class="sim-none muted">${esc(text)}</li>`;
    let html = `<div class="sim-head">`
      + (this.renaming ? `<input type="text" data-k="sname" value="${esc(st.name)}" aria-label="${esc(t("Study name"))}" translate="no" />` : list.length > 1 ? `<select data-k="study" aria-label="${esc(t("Study"))}" translate="no">${list.map(s => `<option value="${s.id}"${s.id === st.id ? " selected" : ""}>${esc(s.name)}</option>`).join("")}</select>`
        : `<b translate="no">${esc(st.name)}</b>`)
      + (() => { const kind = st.kind === "flow" ? t(st.flow?.type === "tunnel" ? "Wind tunnel" : "Flow") : st.kind === "buckling" ? t("Buckling") : st.kind === "topology" ? t("Topology") : st.kind === "modal" ? t("Modal") : thermal ? t(st.settings.transient ? "Transient thermal" : "Thermal") : t("Static"), said = list.length < 2 && !this.renaming && st.name.toLowerCase().includes(kind.toLowerCase()); return `<span class="muted" data-v="kind"${said ? " hidden" : ""}>${esc(kind)}</span>`; })() + `<button class="sim-ib" data-a="renstudy" aria-pressed="${this.renaming}" title="${esc(t("Rename study"))}" aria-label="${esc(t("Rename study"))}">✎</button><button class="sim-ib" data-a="dupstudy" title="${esc(t("Duplicate study"))}" aria-label="${esc(t("Duplicate study"))}">⧉</button><button class="sim-ib" data-a="delstudy" title="${esc(t("Delete study"))}" aria-label="${esc(t("Delete study"))}">×</button></div>`;
    html += this.stepsHtml(st);
    if (st.kind === "flow") { el.innerHTML = html + this.flow.treeHtml(st) + this.storeHtml(doc, st); this.foldSections(el, "flow"); this.flow.treeShown(); return; }
    if (this.host.asm() && thermal) html += this.compsHtml(st) + this.thermalLinksHtml(st);
    else if (this.host.asm()) html += this.compsHtml(st) + this.boltsHtml(st)
      + (st.welds?.length ? `<div class="sim-sec sim-welds"><h4>${esc(t("Welds"))}</h4><p class="sim-note muted">${esc(t(WELD_NOTE))}</p><ul class="sim-list">${st.welds.map(w => row(w, false)).join("")}</ul></div>` : "")
      + this.linksHtml(st);
    else html += `<div class="sim-sec sim-mat"><h4>${esc(t("Material"))}</h4><button class="pm-box${matOk || !missed ? "" : " sim-warn"}" data-a="mat">${doc.material ? `<span translate="no">${esc(doc.material.name)}</span>` : esc(t("No material"))}</button>` + studyMat
      + (thermal ? (m && matOk ? `<p class="sim-note muted" data-v="kcond">${esc(t("Thermal conductivity"))} ${st.k3?.[""] ? this.k3Text(st.k3[""]) : st.kt?.[""]?.length ? this.ktRange(st.kt[""]) : `${sig(m.k!)} W/(m·K)`}</p>${this.k3Html(st, "", m.k)}${this.ktHtml(st, "")}` : need("The analysis needs a material with a thermal conductivity."))
        : m && matOk ? `<p class="sim-note muted">E ${sig(m.E!)} GPa · ν ${sig(m.nu!)}${m.sy ? ` · ${esc(t("yield"))} ${sig(m.sy)} MPa` : ""}</p>` : need("The analysis needs a material with an elastic modulus and Poisson's ratio."))
      + (ownMats.length ? `<p class="sim-note muted sim-bodymats">${esc(t("Bodies with their own material:"))} <span translate="no">${esc(ownMats.join(", "))}</span></p>` : "") + `</div>`
      + (thermal || st.kind === "buckling" || st.kind === "topology" ? "" : this.printHtml(st, m));
    if (st.kind === "topology") {
      // topology: supports, loads and faces to keep, then the Lighten and Results sections of its own
      html += `<div class="sim-sec sim-sup"><h4>${esc(t("Supports"))}</h4><ul class="sim-list">${st.supports.map(s => row(s, false)).join("") || none(this.addFromBar([...TOPO_SUPPORTS]))}</ul></div>`
        + `<div class="sim-sec sim-loads"><h4>${esc(t("Loads"))}</h4><ul class="sim-list">${st.loads.map(l => row(l, true)).join("") || none(this.addFromBar([...TOPO_LOADS]))}</ul></div>`
        + `<div class="sim-sec sim-keep"><h4>${esc(t(KEEP_SOLID))}</h4><ul class="sim-list">${(st.refine ?? []).map(r => row(r, false)).join("") || none(t("Faces with a support or a load stay anyway. To keep others, such as mounting faces: Keep solid on the bar."))}</ul></div>`
        + this.topo.treeHtml(st) + this.storeHtml(doc, st);
      el.innerHTML = html;
      this.foldSections(el, "structural");
      return;
    }
    if (isStatic(st)) html += this.fatigueHtml(st);
    // a warm-up takes long: it is solved on request only (FR-TSOL-020)
    const warm = thermal && !!st.settings.transient;
    const auto = `<label class="chk sim-auto" title="${esc(warm ? t("A warm-up is solved only when you press Solve") : t("After every change to the model or to the study, the study is solved again by itself"))}"><input type="checkbox" data-k="auto"${st.auto && !warm ? " checked" : ""}${warm ? " disabled" : ""} />${esc(t("Solve on change"))}</label>`;
    // load cases (static) or power cases (steady thermal): sets of the loads solved in one go
    const casesHtml = () => {
      if (st.kind === "modal" || st.kind === "buckling" || (thermal && st.settings.transient) || !(st.loads.length > 1 || st.cases?.length)) return "";
      const cs = st.cases ?? [];
      return `<div class="sim-sec sim-cases"><h4>${esc(thermal ? t("Power cases") : t("Load cases"))}</h4>`
        + cs.map(c => `<div class="sim-case" data-c="${c.id}"><div class="sim-case-h"><input type="text" data-k="cname" value="${esc(c.name)}" aria-label="${esc(t("Name"))}" translate="no" spellcheck="false" /><button class="sim-ib" data-a="rmcase" title="${esc(t("Delete"))}" aria-label="${esc(t("Delete"))}">×</button></div>`
          + st.loads.map(l => `<label class="chk"><input type="checkbox" data-k="cload" data-l="${l.id}"${c.off.includes(l.id) || off.has(l.id) ? "" : " checked"}${off.has(l.id) ? " disabled" : ""} /><span translate="no">${esc(l.name ?? l.id)}</span></label>`).join("") + `</div>`).join("")
        + `<p class="sim-note muted">${esc(thermal
          ? (cs.length ? t("Each case is solved on its own with its ticked heat sources and the same cooling. The results show one case, or the hottest of them all.") : t("All the heat sources work together. Add cases (idle, full power…) to solve different sets of them in one go."))
          : (cs.length ? t("Each case is solved on its own with its ticked loads and the same supports. The results show one case, or the highest values of them all.") : t("All the loads act together. Add cases to solve different sets of the loads in one go.")))}</p>`
        + (cs.length < MAX_CASES ? `<button class="btn small" data-a="addcase">${esc(thermal ? t("Add power case") : t("Add load case"))}</button>` : "") + `</div>`;
    };
    if (thermal) {
      const amb = st.settings.ambient ?? DEFAULT_AMBIENT, passes = Math.min(THERMAL_PASSES, st.settings.passes);
      html += `<div class="sim-sec sim-heat"><h4>${esc(t("Heat sources"))}</h4><ul class="sim-list">${st.loads.map(l => row(l, true)).join("") || none(this.addFromBar(THERMAL_LOADS.filter(k => k !== "pkgheat")))}</ul></div>` + casesHtml()
        + `<div class="sim-sec sim-cool"><h4>${esc(t("Cooling and fixed temperatures"))}</h4>`
        + (st.supports.length ? `<ul class="sim-list">${st.supports.map(x => row(x, false)).join("")}</ul>` : "")
        // one empty state with its action; the room's settings come with the surroundings (or any convection, radiation or chassis wall)
        + (hasSurroundings(st) ? "" : `<div class="sim-surround" data-v="surround"><p class="sim-note">${esc(t("No surroundings yet: the heat has no way out. Add still air and radiation to the room on every open surface, or pick cooling in the Simulation tab."))}</p><button class="btn small" data-a="surround">${esc(t("Add surroundings"))}</button></div>`)
        + (usesAmbient(st) ? `<label class="pm-field"><span>${esc(t("Ambient temperature"))}, °C</span><input type="number" data-k="ambient" step="any" value="${sig(amb)}" title="${esc(t(TIP.ambient))}"></label>` + this.enclosureHtml(st) : "")
        + (st.supports.length ? `<p class="sim-note muted">${esc(t("Faces with no condition are insulated: no heat crosses them."))}</p>` : "") + `</div>`
        + this.timeHtml(st, doc)
        + `<div class="sim-sec sim-acc"><h4>${esc(t("Accuracy"))}</h4><label class="pm-field"><span>${esc(t("Passes"))}</span><select data-k="passes">${Array.from({ length: THERMAL_PASSES }, (_, i) => i + 1).map(k => `<option value="${k}"${k === passes ? " selected" : ""}>${k}</option>`).join("")}</select></label>`
        + `<label class="pm-field"><span>${esc(t("Stop at temperature change"))}, %</span><input type="number" data-k="tol" min="0" max="20" step="0.1" value="${sig(st.settings.energyTol)}"></label>`
        + `<p class="sim-note muted">${esc(t("Each pass raises the accuracy on the same geometry and stops early once no temperature changes by more than {n} % of the temperature range.", { n: sig(st.settings.energyTol) }))}</p>` + auto + `</div>`;
    }
    const modal = st.kind === "modal", buckling = st.kind === "buckling";
    const relief = !modal && !buckling && !!st.settings.relief;
    if (!thermal) html += `<div class="sim-sec sim-sup${relief ? " sim-relieved" : ""}"><h4>${esc(t("Supports"))}</h4><ul class="sim-list">${st.supports.map(s => row(s, false)).join("") || none(modal ? t("None: the part is free. Supports are optional here.") : relief ? t("None: the part is free.") : this.addFromBar(SUPPORTS.filter(k => !MORE.sup.includes(k))))}</ul>`
      + (modal || buckling ? "" : `<label class="chk sim-relief" title="${esc(t(RELIEF_NOTE))}"><input type="checkbox" data-k="relief"${relief ? " checked" : ""} />${esc(t("Inertia relief"))}</label>` + (relief ? `<p class="sim-note muted">${esc(t(RELIEF_NOTE))}</p>` : "")) + `</div>`;
    if (!thermal && st.connectors?.length) html += `<div class="sim-sec sim-conns"><h4>${esc(t("Connectors"))}</h4><p class="sim-note muted">${esc(t(CONNECTOR_NOTE))}</p><ul class="sim-list">${st.connectors.map(c => row(c, false)).join("")}</ul></div>`;
    if (!thermal && st.masses?.length) html += `<div class="sim-sec sim-masses"><h4>${esc(t("Masses"))}</h4><p class="sim-note muted">${esc(t(MASS_NOTE))}</p><ul class="sim-list">${st.masses.map(c => row(c, false)).join("")}</ul></div>`;
    if (!modal && !thermal) html += `<div class="sim-sec sim-loads"><h4>${esc(t("Loads"))}</h4><ul class="sim-list">${st.loads.map(l => row(l, true)).join("") || none(this.addFromBar(LOADS.filter(k => !MORE.load.includes(k))))}</ul></div>`;
    if (!thermal) html += casesHtml();
    if (thermal) { /* its sections are above */ }
    else if (buckling) html += `<div class="sim-sec sim-acc"><h4>${esc(t("Accuracy"))}</h4>`
      + `<label class="pm-field"><span>${esc(t("Shapes"))}</span><input type="number" data-k="modes" min="1" max="${MAX_BUCKLES}" step="1" value="${Math.min(MAX_BUCKLES, st.settings.modes ?? DEFAULT_BUCKLES)}" title="${esc(t("How many buckling shapes are found, from the lowest load factor up"))}"></label>`
      + `<label class="pm-field"><span>${esc(t("Passes"))}</span><select data-k="passes">${Array.from({ length: MODAL_PASSES }, (_, i) => i + 1).map(k => `<option value="${k}"${k === Math.min(MODAL_PASSES, st.settings.passes) ? " selected" : ""}>${k}</option>`).join("")}</select></label>`
      + `<label class="pm-field"><span title="${esc(t("Stop at load factor change"))}">${esc(t("Stop at change"))}, %</span><input type="number" data-k="tol" min="0" max="20" step="0.1" value="${sig(st.settings.energyTol)}"></label>`
      + `<p class="sim-note muted">${esc(t("Each pass raises the accuracy on the same geometry and stops early once the lowest load factor changes by no more than {n} %.", { n: sig(st.settings.energyTol) }))}</p>` + auto + `</div>`;
    else if (modal) html += `<div class="sim-sec sim-acc"><h4>${esc(t("Accuracy"))}</h4><label class="pm-field"><span>${esc(t("Find"))}</span><select data-k="find"><option value="count"${st.settings.range ? "" : " selected"}>${esc(t("The lowest modes"))}</option><option value="range"${st.settings.range ? " selected" : ""}>${esc(t("Modes in a frequency range"))}</option></select></label>`
      + (st.settings.range
        ? `<label class="pm-field"><span>${esc(t("From"))}, Hz</span><input type="number" data-k="rfrom" min="0" step="any" value="${sig(st.settings.range.from)}"></label><label class="pm-field"><span>${esc(t("To"))}, Hz</span><input type="number" data-k="rto" min="0" step="any" value="${sig(st.settings.range.to)}"></label>`
        : `<label class="pm-field"><span>${esc(t("Modes"))}</span><input type="number" data-k="modes" min="1" max="${MAX_MODES}" step="1" value="${st.settings.modes ?? DEFAULT_MODES}"></label>`)
      + `<label class="pm-field"><span>${esc(t("Passes"))}</span><select data-k="passes">${Array.from({ length: MODAL_PASSES }, (_, i) => i + 1).map(k => `<option value="${k}"${k === Math.min(MODAL_PASSES, st.settings.passes) ? " selected" : ""}>${k}</option>`).join("")}</select></label>`
      + `<label class="pm-field"><span>${esc(t("Stop at frequency change"))}, %</span><input type="number" data-k="tol" min="0" max="20" step="0.1" value="${sig(st.settings.energyTol)}"></label>`
      + `<p class="sim-note muted">${esc(t("Each pass raises the accuracy on the same geometry and stops early once no frequency changes by more than {n} %.", { n: sig(st.settings.energyTol) }))}</p>`
      + `<label class="pm-field"><span>${esc(t("Excitation"))}</span><input type="text" data-spin data-k="excite" value="${esc(st.excite ?? "")}" placeholder="${esc(t("e.g. 3000 rpm or 50 Hz"))}" title="${esc(t("A frequency the part is shaken at, such as a motor speed: modes within 10 % of it are marked"))}" spellcheck="false" /></label>`
      + `<label class="chk sim-auto" title="${esc(t("After every change to the model or to the study, the study is solved again by itself"))}"><input type="checkbox" data-k="auto"${st.auto ? " checked" : ""} />${esc(t("Solve on change"))}</label>` + `</div>`;
    else html += `<div class="sim-sec sim-acc"><h4>${esc(t("Accuracy"))}</h4><label class="pm-field"><span>${esc(t("Passes"))}</span><select data-k="passes">${Array.from({ length: MAX_PASSES }, (_, i) => i + 1).map(k => `<option value="${k}"${k === st.settings.passes ? " selected" : ""}>${k}</option>`).join("")}</select></label>`
      + `<label class="pm-field"><span>${esc(t("Stop at energy change"))}, %</span><input type="number" data-k="tol" min="0" max="20" step="0.1" value="${sig(st.settings.energyTol)}"></label>`
      + `<p class="sim-note muted">${esc(t("The passes stop early once the strain energy and the largest displacement both change by less than {n} %.", { n: sig(st.settings.energyTol) }))} ${esc(t("After the third, accuracy rises only where the estimated error is highest."))}</p>`
      + (st.refine?.length ? `<ul class="sim-list sim-refs">${st.refine.map(r => row(r, false)).join("")}</ul>` : "")
      + `<label class="chk sim-large" title="${esc(t(LARGE_NOTE))}"><input type="checkbox" data-k="large"${st.settings.large ? " checked" : ""} />${esc(t("Large deflection"))}</label>` + (st.settings.large ? `<p class="sim-note muted" data-v="largenote">${esc(t(LARGE_NOTE))}</p>` : "")
      + this.plasticHtml(st)
      + `<label class="chk sim-auto" title="${esc(t("After every change to the model or to the study, the study is solved again by itself"))}"><input type="checkbox" data-k="auto"${st.auto ? " checked" : ""} />${esc(t("Solve on change"))}</label>` + `</div>`;
    html += `<div class="sim-sec sim-res" aria-live="polite"><h4>${esc(t("Results"))}</h4>${this.resultsHtml()}</div>` + this.storeHtml(doc, st);
    el.innerHTML = html;
    this.foldSections(el, thermal ? "thermal" : "structural");
  }

  /** Plasticity (FR-SOL-041) in a static study's Accuracy section: the switch, the slope past yield and the yield strength it uses. */
  private plasticHtml(st: Study): string {
    const on = !!st.settings.plastic;
    let html = `<label class="chk sim-plastic" title="${esc(t(PLASTIC_NOTE))}"><input type="checkbox" data-k="plastic"${on ? " checked" : ""} />${esc(t("Plasticity"))}</label>`;
    if (!on) return html;
    const sy = this.matOf(this.host.doc())?.sy ?? 0, asm = !!this.host.asm();
    html += `<p class="sim-note muted" data-v="plasticnote">${esc(t(PLASTIC_NOTE))}</p>`;
    html += `<label class="pm-field" title="${esc(t(TANGENT_NOTE))}"><span>${esc(t("Slope past yield"))}, MPa</span><input type="number" data-k="etan" min="0" step="any" value="${sig(st.settings.tangent ?? 0)}" aria-describedby="sim-etan-help"></label>`;
    html += `<p class="sim-note muted" id="sim-etan-help">${esc(t(TANGENT_NOTE))}</p>`;
    if (asm) html += `<p class="sim-note muted" data-v="plasticsy">${esc(t("Each component flows at the yield strength of its own material."))}</p>`;
    else html += sy > 0
      ? `<p class="sim-note muted" data-v="plasticsy">${esc(t("Yield strength of the material: {n} MPa", { n: sig(sy) }))}</p>`
      : `<p class="sim-note sim-warn" data-v="plasticsy" role="status">${esc(t("The material has no yield strength. Pick one that has, or the study cannot be solved."))}</p>`;
    return html;
  }

  /** The study's sections folded by the user, by analysis and section (localStorage `mc:simFold`). */
  private folded(): Set<string> {
    // Rarely needed sections start folded; from the first section folded or opened by hand on, the list is the user's.
    try { const v = JSON.parse(localStorage.getItem("mc:simFold") ?? JSON.stringify(RARE_SECTIONS)); return new Set(Array.isArray(v) ? v.filter(x => typeof x === "string") : []); } catch { return new Set(); }
  }
  /** Turns each section's heading into a fold button (aria-expanded) over a body; a section holding a problem, an out-of-date result or the item being edited stays open. */
  private foldSections(el: HTMLElement, analysis: Analysis) {
    const shut = this.folded();
    let n = 0;
    for (const sec of el.querySelectorAll<HTMLElement>(":scope > .sim-sec")) {
      const h = sec.firstElementChild;
      if (!(h instanceof HTMLHeadingElement)) continue;
      const cls = [...sec.classList].find(c => c !== "sim-sec" && c.startsWith("sim-")) ?? `sec${n}`;
      const key = `${analysis}:${cls}`;
      const body = document.createElement("div");
      body.className = "sim-sec-b"; body.id = `sim-sec-b${n++}`;
      while (h.nextSibling) body.appendChild(h.nextSibling);
      sec.appendChild(body);
      const keep = !!body.querySelector(".sim-prob, .sim-row.bad, .sim-row.cur, .sim-warn");
      // a rare option that is on is not hidden by the first folding
      const used = localStorage.getItem("mc:simFold") === null && !!body.querySelector('[data-k="print"]:checked, [data-k="fat"]:checked, .sim-refs');
      const open = keep || used || !shut.has(key);
      const rows = body.querySelectorAll(":scope > .sim-list > .sim-row").length;
      const btn = document.createElement("button");
      btn.type = "button"; btn.className = "sim-fold"; btn.dataset.a = "fold"; btn.dataset.sec = key;
      btn.setAttribute("aria-expanded", String(open)); btn.setAttribute("aria-controls", body.id);
      // chevron and item count are drawn by CSS, so the heading's text stays its title
      if (rows) { btn.dataset.n = String(rows); btn.setAttribute("aria-label", `${h.textContent}, ${rows}`); }
      btn.textContent = h.textContent;
      h.textContent = ""; h.appendChild(btn);
      body.hidden = !open;
      sec.classList.toggle("shut", !open);
    }
  }
  /** Folds or opens one section, remembered for every study of that analysis. */
  private toggleFold(btn: HTMLElement) {
    const sec = btn.closest<HTMLElement>(".sim-sec"), body = sec?.querySelector<HTMLElement>(":scope > .sim-sec-b"), key = btn.dataset.sec;
    if (!sec || !body || !key) return;
    const open = body.hidden, shut = this.folded();
    body.hidden = !open; btn.setAttribute("aria-expanded", String(open)); sec.classList.toggle("shut", !open);
    if (open) shut.delete(key); else shut.add(key);
    try { localStorage.setItem("mc:simFold", JSON.stringify([...shut])); } catch { /* no storage */ }
  }
  /** Opens the section holding an element before it is scrolled to or focused. */
  private reveal(target: Element | null) {
    const sec = target?.closest<HTMLElement>(".sim-sec"), body = sec?.querySelector<HTMLElement>(":scope > .sim-sec-b");
    if (!sec || !body || !body.hidden) return;
    body.hidden = false; sec.classList.remove("shut");
    sec.querySelector(".sim-fold")?.setAttribute("aria-expanded", "true");
  }

  private sumStore(): SummaryStore {
    const id = this.host.doc()?.id ?? "";
    if (id !== this.sumsDoc) {
      this.sumsDoc = id; this.sums = {};
      try { this.sums = parseSummaries(localStorage.getItem(`mc:simSum:${id}`)); } catch { /* no storage */ }
    }
    return this.sums;
  }
  /** Keeps the shown results' peak values, so that a later result or another study can be compared with them (FR-STU-023). */
  private noteResult() {
    const st = this.study(), r = this.res, last = r?.passes.at(-1);
    if (!st || !r || !last || r.study !== st.id || this.running || (last.thermal && this.enveloped)) return;
    let h = 5381;
    for (let i = 0; i < r.key.length; i++) h = ((h << 5) + h + r.key.charCodeAt(i)) | 0;
    const base = { name: st.name, key: String(h >>> 0), at: Date.now() };
    let s: Summary;
    if (last.thermal) {
      // a warm-up is kept at its end time, whatever time is shown
      const T = last.thermal, tr = r.tr?.transient, end = tr ? tr.times.length - 1 : -1;
      const max = tr ? tr.max[end] : T.max, min = tr ? tr.min[end] : T.min;
      const cs = r.comps ? (tr ? componentSeries(tr.cstats ?? [], r.comps.map(c => c.name)).map(c => ({ name: c.name, max: c.v[c.v.length - 1] })) : (T.comps ?? []).map((c, i) => ({ name: r.comps![i]?.name ?? `#${i + 1}`, max: c.max }))) : [];
      s = { ...base, kind: tr ? "warm" : "thermal", tmax: max, tmin: min, heat: T.applied, ...(cs.length ? { comps: cs.filter(c => Number.isFinite(c.max)) } : {}) };
    } else if (last.modes && st.kind === "buckling") s = { ...base, kind: "buckling", factors: last.modes.map(m => m.factor ?? 0) };
    else if (last.modes) s = { ...base, kind: "modal", mass: (last.mass ?? 0) * 1000, freqs: last.modes.filter(m => !m.rigid).map(m => m.hz) };
    else {
      const hs = this.hotList(), real = hs.some(x => x.singular) ? hs.find(x => !x.singular) : undefined;
      s = { ...base, kind: "static", maxU: last.maxU, maxVm: last.maxVm, sf: this.lowSf(last, real?.vm ?? last.maxVm) };
    }
    this.sums = noteSummary(this.sumStore(), st.id, s);
    try { localStorage.setItem(`mc:simSum:${this.sumsDoc}`, JSON.stringify(this.sums)); } catch { /* no storage */ }
  }
  /** What the shown results can be compared with, and the pick. */
  private compareWith(st: Study): { opts: { v: string; label: string; s: Summary }[]; sel: string; mine: Summary | null } {
    const store = this.sumStore(), me = store[st.id], kind = st.kind === "buckling" ? "buckling" : st.kind === "modal" ? "modal" : st.kind === "thermal" ? (st.settings.transient ? "warm" : "thermal") : "static";
    const opts: { v: string; label: string; s: Summary }[] = [];
    if (me?.before && me.before.kind === kind) opts.push({ v: "prev", label: t("Before the last change"), s: me.before });
    for (const o of this.host.doc()?.studies ?? []) { const n = store[o.id]?.now; if (o.id !== st.id && n && n.kind === kind) opts.push({ v: o.id, label: o.name, s: n }); }
    const want = this.cmpSel[st.id];
    return { opts, sel: opts.some(o => o.v === want) ? want : opts[0]?.v ?? "", mine: me?.now && me.now.kind === kind ? me.now : null };
  }
  private compareLabel(k: string) { return k.startsWith("c:") ? k.slice(2) : k === "tmax" ? t("Highest temperature") : k === "tmin" ? t("Lowest temperature") : k === "heat" ? t("Heat put in") : k === "maxvm" ? t("von Mises stress") : k === "maxu" ? t("Displacement") : k === "sf" ? t("Safety factor") : k === "mass" ? t("Mass") : k.startsWith("b") ? t("Load factor {n}", { n: k.slice(1) }) : t("Mode {n}", { n: k.slice(1) }); }
  private compareValue(k: string, v: number | null) { return v == null ? "–" : k === "tmax" || k === "tmin" || k.startsWith("c:") ? `${sig(v)} °C` : k === "heat" ? `${sig(v)} W` : k === "maxvm" ? `${sig(v)} MPa` : k === "maxu" ? this.lenText(v) : k === "sf" || k.startsWith("b") ? sig(v) : k === "mass" ? `${sig(v)} kg` : `${sig(v)} Hz`; }
  private compareChange(r: CompareRow) { return r.diff !== undefined ? (r.diff == null ? "–" : Math.abs(r.diff) < 0.05 ? "0 K" : `${r.diff > 0 ? "+" : "−"}${sig(Math.abs(r.diff))} K`) : r.change == null ? "–" : Math.abs(r.change) < 0.05 ? "0 %" : `${r.change > 0 ? "+" : "−"}${Math.abs(r.change) < 10 ? Math.abs(r.change).toFixed(1) : Math.abs(r.change).toFixed(0)} %`; }
  private compared(): { with: string; label: string; rows: CompareRow[] } | null {
    const st = this.study();
    if (!st || !this.res || this.running || this.stale()) return null;
    const c = this.compareWith(st), o = c.opts.find(x => x.v === c.sel);
    return c.mine && o ? { with: o.v, label: o.label, rows: compareRows(c.mine, o.s) } : null;
  }
  /** This result beside another study's, or beside this study's own before the last change. */
  private compareHtml(): string {
    const st = this.study();
    if (!st || !this.res || this.running || this.stale()) return "";
    const c = this.compareWith(st), cmp = this.compared();
    let html = `<h5 class="sim-sub">${esc(t("Compare"))}</h5>`;
    if (!cmp) return "";
    html += `<label class="pm-field"><span>${esc(t("With"))}</span><select data-k="cmp">${c.opts.map(o => `<option value="${esc(o.v)}"${o.v === c.sel ? " selected" : ""}${o.v === "prev" ? "" : ' translate="no"'}>${esc(o.label)}</option>`).join("")}</select></label>`;
    html += `<table class="sim-cmptable"><thead><tr><th></th><th>${esc(t("This"))}</th><th>${esc(t("Other"))}</th><th>${esc(t("Difference"))}</th></tr></thead><tbody>`
      + cmp.rows.map(r => `<tr data-cmp="${esc(r.key)}"><td${r.key.startsWith("c:") ? ' translate="no"' : ""}>${esc(this.compareLabel(r.key))}</td><td>${esc(this.compareValue(r.key, r.a))}</td><td>${esc(this.compareValue(r.key, r.b))}</td><td data-v="cmpchange">${esc(this.compareChange(r))}</td></tr>`).join("") + `</tbody></table>`;
    return html;
  }
  /** Thermal studies: the package map the results are compared with, by study id (view only, FR-TRES-030). */
  private maps = new Map<string, { pkg: ThermalPackage; name: string; shift: [number, number, number] }>();
  private mapMemo: { key: string; c: StudyMapCompare } | null = null;
  /** Reads a thermal package the user picks (main.ts sets it); null when cancelled or unreadable. */
  readMap: (() => Promise<{ pkg: ThermalPackage; name: string } | null>) | null = null;

  /** The shown thermal result against the study's package map: ΔT per plot point and the parts (memoised). */
  private mapCompare(): { name: string; c: StudyMapCompare } | null {
    const st = this.study(), r = this.res, last = r?.passes.at(-1);
    if (!st || !r || !last?.thermal || this.running || this.enveloped || this.stale()) return null;
    const m = this.maps.get(st.id);
    if (!m) return null;
    const key = `${st.id}|${r.key}|${this.frame}|${m.name}|${m.shift.join(",")}|${last.vm.length}`;
    if (this.mapMemo?.key === key) return { name: m.name, c: this.mapMemo.c };
    const got = this.studyMesh();
    if (!got) return null;
    const c = compareStudyMap(got.mesh, got.parts.map(p => ({ id: p.id, designator: p.designator, t: p.t })), { mesh: m.pkg.mesh, parts: m.pkg.manifest.parts }, m.shift);
    this.mapMemo = { key, c };
    return { name: m.name, c };
  }
  /** Picks a package to compare the study with; one in another frame goes onto the model by its box centre. */
  private async pickMap() {
    const st = this.study(), r = this.res;
    if (!st || !r || !this.readMap) return;
    const got = await this.readMap();
    if (!got) return;
    if (!got.pkg.mesh.temp.length) { toast(t("The package has no temperature map to compare with: it holds heat sources only."), "warn"); return; }
    this.maps.set(st.id, { ...got, shift: fitShift(r.mesh.pos, got.pkg.mesh.pos) });
    this.mapMemo = null;
    this.renderTree();
    this.showPlot();
    this.renderLegend();
  }
  private mapPart(name: string) { return name ? name : t("Board"); }
  private mapHtml(): string {
    const st = this.study();
    if (!st || st.kind !== "thermal" || !this.res || this.running || this.enveloped || this.stale()) return "";
    const got = this.mapCompare();
    let html = `<h5 class="sim-sub">${esc(t("Against the package map"))}</h5>`;
    if (!got) return html + `<p class="sim-note muted" data-v="mapnone">${esc(t("Compare this result with a thermal map made by the board design app or another tool."))}</p><div class="sim-probebar"><button class="btn small" data-a="cmpmap">${esc(t("Compare with a package map…"))}</button></div>`;
    const { name, c } = got, K = (v: number) => (Math.abs(v) < 0.05 ? "0 K" : `${v > 0 ? "+" : "−"}${sig(Math.abs(v))} K`);
    html += `<p class="sim-note" data-v="mapname">${esc(t("Map"))}: <span translate="no">${esc(name)}</span>. ${esc(t("A positive difference: this study is warmer than the map."))}</p>`;
    html += `<dl class="sim-kv"><dt>${esc(t("Hottest in the map"))}</dt><dd data-v="maphot">${sig(c.hot.map)} °C</dd><dt>${esc(t("Hottest in this study"))}</dt><dd data-v="studyhot">${sig(c.hot.study)} °C</dd>`
      + `<dt title="${esc(t("Mean of the temperature difference without its sign, over the surface"))}">${esc(t("Mean difference"))}</dt><dd data-v="mapmean">${sig(c.mean)} K</dd><dt>${esc(t("Largest difference"))}</dt><dd data-v="mapmost">${sig(c.most)} K</dd></dl>`;
    if (c.rows.length) html += `<table class="sim-maptable"><thead><tr><th>${esc(t("Part"))}</th><th>${esc(t("Map"))}, °C</th><th>${esc(t("This study"))}, °C</th><th>${esc(t("Difference"))}</th></tr></thead><tbody>`
      + c.rows.slice(0, MAP_ROWS).map(x => `<tr data-mapcmp="${esc(x.name || "board")}"${Math.abs(x.d) >= MAP_FAR ? ' class="warn"' : ""}><td${x.name ? ' translate="no"' : ""}>${esc(this.mapPart(x.name))}</td><td>${sig(x.a)}</td><td>${sig(x.b)}</td><td data-v="mapd">${esc(K(x.d))}</td></tr>`).join("")
      + `</tbody></table>` + (c.rows.length > MAP_ROWS ? `<p class="sim-note muted">${esc(t("Other parts differ less: {n}.", { n: c.rows.length - MAP_ROWS }))}</p>` : "");
    const list = (a: string[]) => esc(a.slice(0, MAP_ROWS).join(", ") + (a.length > MAP_ROWS ? " …" : ""));
    if (c.onlyMap.length) html += `<p class="sim-note muted" data-v="maponly">${esc(t("In the map only"))}: <span translate="no">${list(c.onlyMap)}</span></p>`;
    if (c.onlyStudy.length) html += `<p class="sim-note muted" data-v="studyonly">${esc(t("In this study only"))}: <span translate="no">${list(c.onlyStudy)}</span></p>`;
    return html + `<div class="sim-probebar"><button class="btn small" data-a="mapplot">${esc(t("Show the difference on the model"))}</button><button class="btn small" data-a="cmpmap">${esc(t("Another map…"))}</button><button class="btn small" data-a="mapclear">${esc(t("Stop comparing"))}</button></div>`;
  }

  private compareBlocks(blocks: ReportBlock[]) {
    const mc = this.mapCompare();
    if (mc) {
      blocks.push({ kind: "h", text: t("Against the package map") });
      blocks.push({ kind: "p", text: `${t("Map")}: ${mc.name}. ${t("Mean difference")} ${sig(mc.c.mean)} K, ${t("largest")} ${sig(mc.c.most)} K. ${t("A positive difference: this study is warmer than the map.")}` });
      if (mc.c.rows.length) blocks.push({ kind: "table", widths: [4, 3, 3, 2], rows: [[t("Part"), `${t("Map")}, °C`, `${t("This study")}, °C`, `${t("Difference")}, K`], ...mc.c.rows.slice(0, MAP_ROWS).map(x => [this.mapPart(x.name), sig(x.a), sig(x.b), sig(x.d)])] });
    }
    const cmp = this.compared();
    if (!cmp) return;
    blocks.push({ kind: "h", text: t("Compare") });
    blocks.push({ kind: "table", widths: [4, 3, 3, 2], rows: [["", t("This"), `${t("Other")}: ${cmp.label}`, t("Difference")], ...cmp.rows.map(r => [this.compareLabel(r.key), this.compareValue(r.key, r.a), this.compareValue(r.key, r.b), this.compareChange(r)])] });
  }

  private lenText(mm: number) { return `${sig(mm * UNITS[units.current].f)} ${units.current}`; }

  /** The passes ended early: the next one would not fit in memory (FR-SOL-020). */
  private cappedNote(last: PassResult): string {
    return last.capped ? `<p class="sim-note sim-capped" data-v="capped">${esc(t("The passes ended here: the next one would need about {n} MB of memory, more than a solve may take ({m} MB).", { n: last.capped, m: Math.round((memLimit() || memoryBudget()) / 2 ** 20) }))}</p>` : "";
  }

  /** Where results that came back are from: the disk cache, or the results kept with the model file and when solved. */
  private keptNote(r: Results): string {
    // when it was solved stands in the Saved results section
    return `<p class="sim-note muted sim-kept${r.fromFile ? " sim-fromfile" : ""}">${esc(r.fromFile && getPref("simSaveResults") ? t("Results kept with the model file.") : t("From the last solve of this model and study."))}</p>`;
  }

  // ---------- Saved results: what the model's file keeps of the study ----------

  /** The study's kept results: when they were solved, what they take in the file, and a way to let them go. */
  private storeHtml(doc: SimDoc, st: Study): string {
    const e = this.running ? null : this.entry(doc.id, st);
    if (!e) return "";
    const when = new Date(e.at), date = Number.isNaN(+when) ? "" : when.toLocaleString(lang() === "ru" ? "ru-RU" : "en-GB", { dateStyle: "medium", timeStyle: "short" });
    return `<div class="sim-sec sim-store"><h4>${esc(t("Saved results"))}</h4>`
      + (date ? `<p class="sim-note muted" data-v="storedate">${esc(t("Solved {date}.", { date }))}</p>` : "")
      + `<p class="sim-note muted" data-v="storesize">${esc(this.storeText(doc, st))}</p>`
      + (getPref("simSaveResults") ? "" : `<button class="btn small" data-a="storeset">${esc(t("Open Settings"))}</button> `)
      + `<button class="btn small" data-a="delresults">${esc(t("Delete results"))}</button></div>`;
  }
  private storeText(doc: SimDoc, st: Study): string {
    if (!getPref("simSaveResults")) return t("Not saved with the model: that is turned off in Settings ▸ Analysis. They last until the app is closed.");
    const size = (n: number) => (n < 1e5 ? t("{n} KB", { n: Math.max(1, Math.round(n / 1024)) }) : t("{n} MB", { n: (n / 1048576).toFixed(n < 1e7 ? 1 : 0) }));
    const own = studySize(this.entry(doc.id, st)?.data);
    if (own === null) return t("Saved with the model.");
    const all = (doc.studies ?? []).map(x => studySize(this.entry(doc.id, x)?.data) ?? 0), n = all.filter(x => x > 0).length, sum = all.reduce((a, b) => a + b, 0);
    return n > 1 ? t("They take {a} in the model file, and {b} with the other studies.", { a: size(own), b: size(sum) }) : t("They take {a} in the model file.", { a: size(own) });
  }
  /** Lets a study's results go; the toast's Undo brings them back. */
  private deleteResults(st: Study) {
    const doc = this.host.doc(), e = doc ? this.entry(doc.id, st) : null;
    if (!doc || !e || this.running) return;
    const key = this.keyFor(doc, st), kind = st.kind === "flow" ? "flow" : st.kind === "topology" ? "topo" : "sim", docId = doc.id;
    if (kind === "flow") this.flow.forget(st.id); else if (kind === "topo") this.topo.forget(st.id); else this.files.get(docId)?.delete(st.id);
    if (this.res?.study === st.id) { this.clearPlot(); this.res = null; this.solved = null; }
    void cacheKey(kind, key).then(k => cacheDelete(k));
    // not looked for again in the disk cache while the study stays as it is
    this.asked = `${docId}|${st.id}|${key}`;
    if (getPref("simSaveResults")) this.host.markUnsaved?.();
    this.renderAll();
    this.renderLegend();
    // the keyboard goes on from the results section, which now offers Solve
    const res = document.querySelector<HTMLElement>("#sim-tree .sim-flowres button:not(:disabled), #sim-tree .sim-topores button:not(:disabled)") ?? document.querySelector<HTMLElement>('#sim-tools [data-s="solve"]:not(:disabled)');
    res?.focus();
    toast(t("Results of {name} deleted.", { name: st.name }), "success", { label: t("Undo"), run: () => {
      if (kind === "flow") this.flow.take(docId, st.id, e.key, e.at, e.data); else if (kind === "topo") this.topo.take(docId, st.id, e.key, e.at, e.data);
      else { let m = this.files.get(docId); if (!m) this.files.set(docId, m = new Map()); m.set(st.id, e); }
      this.asked = "";
      this.host.markUnsaved?.();
      void this.restore().then(() => { this.renderAll(); this.renderLegend(); });
    } });
  }

  /** One line per local pass: where the accuracy was raised. */
  private localNotes(passes: PassResult[]): string[] {
    return passes.filter(p => p.raised != null && p.pass > GLOBAL_PASSES).map(p => t("Pass {n}: accuracy raised in {k} of {m} cells.", { n: p.pass, k: p.raised!, m: p.cells }));
  }

  /** The results; out-of-date ones stay readable but greyed under the notice that says so (data.stale). */
  private resultsHtml(): string {
    const body = this.resultsBody(), last = this.res?.passes.at(-1);
    if (!last || !this.stale()) return body;
    return `<p class="sim-prob">${esc(t("Out of date: the model or the study changed."))} <button class="btn small" data-a="solve">${esc(t("Solve"))}</button></p>`
      + `<div class="sim-oldres" data-v="oldres" title="${esc(t("These results are from before the change."))}">${body}</div>`;
  }

  private resultsBody(): string {
    const r = this.res, last = r?.passes.at(-1);
    let html = "";
    if (this.running) html += `<p class="sim-run"><i class="spin" aria-hidden="true"></i><span class="sim-run-t">${esc(this.statusText())}</span> <button class="btn small" data-a="stop">${esc(t("Stop"))}</button></p>`;
    if (this.error && !this.running && this.problems.size) html += `<p class="sim-prob">${esc(t("Not solved: see the item marked in red above."))}</p>`;
    else if (this.error && !this.running) html += `<p class="sim-prob">${this.errorIn ? `<span translate="no">${esc(this.errorIn)}</span>: ` : ""}${esc(this.errorText(this.error))}</p>`;
    if (!r || !last) { const st = this.study(); return html || (st ? this.todoHtml(st) : "") + `<p class="sim-note muted">${esc(t("Not solved yet."))}</p><button class="btn small" data-a="solve">${esc(t("Solve"))}</button>`; }
    if (last.modes && this.study()?.kind === "buckling") return html + this.bucklingHtml(r, last);
    if (last.modes) return html + this.modalHtml(r, last);
    if (last.thermal) return html + this.thermalHtml(r, last);
    const f = (v: number[]) => sig(Math.hypot(v[0], v[1], v[2]));
    const env = this.enveloped;
    if (r.cases?.length && !this.running) {
      html += `<label class="pm-field"><span>${esc(t("Load case"))}</span><select data-k="case" translate="no">${r.cases.map((c, i) => `<option value="${i}"${!env && i === Math.max(0, this.caseSel) ? " selected" : ""}>${esc(this.caseName(c))}</option>`).join("")}`
        + (r.cases.length > 1 ? `<option value="-1"${env ? " selected" : ""}>${esc(t("Envelope (highest of all cases)"))}</option>` : "") + `</select></label>`;
      if (r.cases.length > 1) html += `<table class="sim-passes sim-casetable"><thead><tr><th>${esc(t("Load case"))}</th><th>${esc(t("von Mises stress"))}, MPa</th><th>${esc(t("Displacement"))}, ${esc(units.current)}</th></tr></thead><tbody>`
        + r.cases.map((c, i) => { const lp = c.passes.at(-1)!; return `<tr data-a="case" data-case="${i}" tabindex="0" class="${!env && i === this.caseSel ? "sel" : ""}"><td translate="no">${esc(this.caseName(c))}</td><td>${sig(lp.maxVm)}</td><td>${sig(lp.maxU * UNITS[units.current].f)}</td></tr>`; }).join("") + `</tbody></table>`;
      if (env) html += `<p class="sim-note muted sim-env">${esc(t("Envelope: at every point the highest stress of any case, and the displacement of the case that moves it most."))}</p>`;
    }
    const hs = this.hotList(), singular = hs.some(h => h.singular), real = singular ? hs.find(h => !h.singular) : undefined, peak = real?.vm ?? last.maxVm;
    const warn = `<span class="sim-warn" title="${esc(t("Stress singularity: value depends on refinement"))}">⚠</span>`;
    if (evenCells(this.study())) html += `<p class="sim-note" data-v="holenote">${esc(t(HOLE_NOTE))}</p>`;
    html += `<dl class="sim-kv"><dt>${esc(t("Max von Mises stress"))}</dt><dd data-v="maxvm">${sig(last.maxVm)} MPa${singular ? ` ${warn}` : ""}</dd>`;
    if (real) html += `<dt>${esc(t("Highest stress away from singularities"))}</dt><dd data-v="realvm">${sig(real.vm)} MPa</dd>`;
    html += `<dt>${esc(t("Max displacement"))}</dt><dd>${esc(this.lenText(last.maxU))}</dd>`;
    if (last.accel && !env) {
      const al = Math.hypot(...last.accel.alpha);
      html += `<dt title="${esc(t("Inertia relief: the acceleration the loads give the free part"))}">${esc(t("Acceleration"))}</dt><dd data-v="accel" title="${last.accel.a.map(x => sig(x * 1e-3)).join(", ")} m/s²">${sig(Math.hypot(...last.accel.a) * 1e-3)} m/s²</dd>`;
      if (al > 1e-9) html += `<dt>${esc(t("Angular acceleration"))}</dt><dd data-v="alpha" title="${last.accel.alpha.map(x => sig(x)).join(", ")} rad/s²">${sig(al)} rad/s²</dd>`;
    }
    if (last.large && !env) html += `<dt title="${esc(t(LARGE_NOTE))}">${esc(t("Large deflection"))}</dt><dd data-v="large"${last.large.reached < 1 ? ' class="sim-low"' : ""}>${esc(last.large.reached < 1 ? t("{p} % of the load reached in {n} step|{p} % of the load reached in {n} steps", { p: sig(last.large.reached * 100), n: last.large.steps }) : t("Full load in {n} step|Full load in {n} steps", { n: last.large.steps }))}</dd>`;
    if (last.plastic && !env) {
      const pl = last.plastic;
      html += `<dt title="${esc(t(PLASTIC_NOTE))}">${esc(t("Plasticity"))}</dt><dd data-v="plastic"${pl.reached < 1 ? ' class="sim-low"' : ""}>${esc(pl.reached < 1
        ? t("The part gave way at {p} % of the load", { p: sig(pl.reached * 100) })
        : pl.yielded > 0 ? t("{p} % of the material yielded", { p: pl.yielded < 0.001 ? "< 0.1" : sig(pl.yielded * 100) }) : t("No material yielded"))}</dd>`;
      if (pl.peq > 0) html += `<dt>${esc(t("Largest plastic strain"))}</dt><dd data-v="peq">${sig(pl.peq * 100)} %</dd>`;
    }
    const lowSf = this.lowSf(last, peak);
    if (lowSf != null) html += `<dt>${esc(t("Lowest safety factor (yield)"))}</dt><dd data-v="sf"${lowSf < 1 ? ' class="sim-low"' : ""}>${sig(lowSf)}</dd>`;
    const errs = last.errors, eLast = errs.at(-1), eBefore = errs.length > 1 ? errs[errs.length - 2] : null;
    if (eLast != null) html += `<dt title="${esc(t("In the energy norm, from how the passes converge"))}">${esc(t("Estimated error"))}</dt><dd data-v="error">${pct(eLast).startsWith("<") ? "" : "≈ "}${pct(eLast).replace("<", "&lt;")} %</dd>`;
    else if (eBefore != null) html += `<dt title="${esc(t("In the energy norm, from how the passes converge"))}">${esc(t("Estimated error"))}</dt><dd data-v="error">&lt; ${pct(eBefore).replace("< ", "")} %</dd>`;
    if (!env) html += `<dt>${esc(t("Applied load"))}</dt><dd>${f(last.applied.force)} N</dd>`;
    last.reactions.forEach((re, i) => { html += `<dt>${esc(t("Reaction"))} <span translate="no">${esc(this.nameOf(r.ids[i] ?? ""))}</span></dt><dd title="${re.force.map(x => sig(x)).join(", ")} N; ${esc(t("moment about the origin"))} ${re.moment.map(x => sig(x / 1000)).join(", ")} N·m">${f(re.force)} N</dd>`; });
    if (!env) {
      const bal = loadBalance(last.reactions, last.applied);
      if (last.reactions.length > 1) html += `<dt>${esc(t("Reactions in total"))}</dt><dd data-v="rtotal" title="${bal.force.map(x => sig(x)).join(", ")} N; ${esc(t("moment about the origin"))} ${bal.moment.map(x => sig(x / 1000)).join(", ")} N·m">${f(bal.force)} N</dd>`;
      if (bal.off != null) html += `<dt title="${esc(t("How far the reactions are from balancing the applied loads, as a share of the load"))}">${esc(t("Out of balance"))}</dt><dd data-v="balance"${bal.off > 1 ? ' class="sim-low"' : ""}>${pct(bal.off).replace("<", "&lt;")} %</dd>`;
    }
    html += `</dl>`;
    if (!env && r.nl?.nlSteps && !r.cases) html += this.overLoadHtml(r.nl);
    if (!env) html += this.printResultsHtml(last);
    html += this.fatigueResultsHtml(last, peak);
    if (!env) html += `<table class="sim-passes"><thead><tr><th>${esc(t("Pass"))}</th><th title="${esc(t("Unknowns"))}">${esc(tAs("Unknowns", "Unknowns (table)"))}</th><th title="${esc(t("Energy change"))}">${esc(tAs("Energy change", "Energy change (table)"))}</th><th>${esc(t("Est. error"))}</th><th>${esc(t("Time"))}</th></tr></thead><tbody>`
      + r.passes.map((p, i) => `<tr><td>${p.pass}</td><td${p.memory ? ` title="${esc(t("Memory: about {n} MB", { n: Math.max(1, Math.round(p.memory / 2 ** 20)) }))}"` : ""}>${p.dofs.toLocaleString("en-US").replace(/,/g, " ")}</td><td>${p.change == null ? "–" : `${pct(p.change).replace("<", "&lt;")} %`}</td><td>${errs[i] == null ? "–" : `${i === errs.length - 1 && !pct(errs[i]!).startsWith("<") ? "≈ " : ""}${pct(errs[i]!).replace("<", "&lt;")} %`}</td><td>${(p.ms / 1000).toFixed(1)} s</td></tr>`).join("") + `</tbody></table>`
      + chartSvg(errs, t("Estimated error per pass"));
    for (const line of this.localNotes(r.passes)) html += `<p class="sim-note muted sim-local">${esc(line)}</p>`;
    html += this.cappedNote(last);
    if (hs.length) {
      const uf = UNITS[units.current].f;
      html += `<h5 class="sim-sub">${esc(t("Hot spots"))}</h5><table class="sim-hot"><thead><tr><th>#</th><th>${esc(t("von Mises stress"))}</th><th>X, Y, Z, ${esc(units.current)}</th></tr></thead><tbody>`
        + hs.map((h, i) => `<tr data-a="hot" data-hot="${i}" tabindex="0" class="${h.singular ? "sing" : ""}${i === this.hotSel ? " sel" : ""}"><td>${i + 1}</td><td>${sig(h.vm)} MPa${h.singular ? ` ${warn}` : ""}</td><td>${h.at.map(x => String(Number((x * uf).toFixed(3)))).join(", ")}</td></tr>`).join("") + `</tbody></table><button class="btn small" data-a="hotcsv" title="${esc(t("Save the hot spots' places and values as a CSV file"))}">${esc(t("Export CSV"))}</button>`;
      if (singular) html += `<p class="sim-note sim-sing">⚠ ${esc(t("Stress singularity: value depends on refinement"))}. ${esc(real ? t("The safety factor uses the highest stress away from singularities.") : "")}</p>`;
    }
    html += this.compTableHtml();
    html += this.boltTableHtml() + this.weldTableHtml() + this.connTableHtml();
    html += this.probesHtml();
    html += this.pathHtml();
    html += this.compareHtml();
    if (!this.running) {
      if (r.cached) html += this.keptNote(r);
      if (!env) html += `<p class="sim-note muted">${esc(last.converged ? t("Converged: the last pass changed the strain energy by {n} %.", { n: sig(last.change ?? 0) })
        : last.change != null ? t("Not converged to {tol} % yet (last change {n} %). Stress near sharp corners keeps rising with accuracy.", { tol: sig(this.study()?.settings.energyTol ?? 2), n: sig(last.change) })
        : t("One pass only: no convergence check."))}</p>`;
      if (r.parts) html += `<p class="sim-note muted sim-bonded">${esc(t("The part's {n} bodies are analysed bonded: joined wherever they touch.", { n: r.parts }))}${r.bodyMats ? ` ${esc(t("Each body has its own material."))}` : ""}</p>`;
      html += `<p class="sim-note muted sim-assume">${esc(t(assumptionsOf(last)))}</p>`;
      if (!this.stale()) html += `<button class="btn small" data-a="report">${esc(t("Report…"))}</button> <button class="btn small" data-a="stl" title="${esc(t("Save the deformed shape, at the scale shown, as an STL file"))}">${esc(t("Export deformed shape"))} (<span translate="no">STL</span>)</button>`;
    }
    return html;
  }

  /** Thermal results: the temperatures, where the heat goes, the passes and what they mean. */
  /** Power cases on a thermal result: the case shown (or the envelope) and each case's hottest point and heat. */
  private powerCasesHtml(r: Results): string {
    if (!r.cases?.length || this.running) return "";
    const env = this.enveloped;
    let html = `<label class="pm-field"><span>${esc(t("Power case"))}</span><select data-k="case" translate="no">${r.cases.map((c, i) => `<option value="${i}"${!env && i === Math.max(0, this.caseSel) ? " selected" : ""}>${esc(this.caseName(c))}</option>`).join("")}`
      + (r.cases.length > 1 ? `<option value="-1"${env ? " selected" : ""}>${esc(t("Envelope (hottest of all cases)"))}</option>` : "") + `</select></label>`;
    if (r.cases.length > 1) html += `<table class="sim-passes sim-casetable"><thead><tr><th>${esc(t("Power case"))}</th><th>${esc(t("Highest temperature"))}, °C</th><th>${esc(t("Heat put in"))}, W</th></tr></thead><tbody>`
      + r.cases.map((c, i) => { const T = c.passes.at(-1)!.thermal; return `<tr data-a="case" data-case="${i}" tabindex="0" class="${!env && i === this.caseSel ? "sel" : ""}"><td translate="no">${esc(this.caseName(c))}</td><td data-v="cmax">${T ? sig(T.max) : "–"}</td><td data-v="cheat">${T ? sig(T.applied) : "–"}</td></tr>`; }).join("") + `</tbody></table>`;
    if (env) html += `<p class="sim-note muted sim-env">${esc(t("Envelope: at every point the highest temperature of any case."))}</p>`;
    return html;
  }

  private thermalHtml(r: Results, last: PassResult): string {
    if (this.enveloped) {
      const T = last.thermal!;
      return this.powerCasesHtml(r) + `<dl class="sim-kv"><dt>${esc(t("Highest temperature"))}</dt><dd data-v="tmax">${sig(T.max)} °C</dd><dt>${esc(t("Lowest temperature"))}</dt><dd data-v="tmin">${sig(T.min)} °C</dd></dl>`
        + this.thermalCompsHtml(r, last) + this.thermalPassesHtml(r, last);
    }
    return this.powerCasesHtml(r) + this.thermalHtml0(r, last);
  }

  private thermalHtml0(r: Results, last: PassResult): string {
    const T = last.thermal!;
    const out = T.flows.reduce((a, f) => a + f.out, 0), size = Math.max(Math.abs(T.applied), T.flows.reduce((a, f) => a + Math.abs(f.out), 0) / 2);
    const off = size > 0 ? 100 * Math.abs(out - T.applied) / size : null;
    let html = `<dl class="sim-kv"><dt>${esc(t("Highest temperature"))}</dt><dd data-v="tmax">${sig(T.max)} °C</dd><dt>${esc(t("Lowest temperature"))}</dt><dd data-v="tmin">${sig(T.min)} °C</dd>`;
    const errs = last.errors, eLast = errs.at(-1), eBefore = errs.length > 1 ? errs[errs.length - 2] : null;
    if (eLast != null) html += `<dt title="${esc(t("In the energy norm, from how the passes converge"))}">${esc(t("Estimated error"))}</dt><dd data-v="error">${pct(eLast).startsWith("<") ? "" : "≈ "}${pct(eLast).replace("<", "&lt;")} %</dd>`;
    else if (eBefore != null) html += `<dt title="${esc(t("In the energy norm, from how the passes converge"))}">${esc(t("Estimated error"))}</dt><dd data-v="error">&lt; ${pct(eBefore).replace("< ", "")} %</dd>`;
    const run = r.tr?.transient;
    if (run) {
      // over time: what goes in, what the surfaces take at the time shown, and the rest warming the part
      const k = Math.max(0, this.frame);
      html += `<dt>${esc(t("Time shown"))}</dt><dd data-v="ttime">${esc(timeText(run.times[k]))}</dd><dt>${esc(t("Heat put in"))}</dt><dd data-v="heatin">${sig(run.put[k])} W</dd><dt>${esc(t("Heat taken away"))}</dt><dd data-v="heatout">${sig(run.out[k])} W</dd><dt title="${esc(t("Heat put in less heat taken away: what warms the part at this time"))}">${esc(t("Heat stored"))}</dt><dd data-v="stored">${sig(run.put[k] - run.out[k])} W</dd></dl>`;
      // the components and parts at the time shown (no heat paths: those need the steady flows)
      return html + this.transientHtml() + this.compareHtml() + this.mapHtml() + this.thermalCompsHtml(r, last) + this.thermalPassesHtml(r, last);
    }
    html += `<dt>${esc(t("Heat put in"))}</dt><dd data-v="heatin">${sig(T.applied)} W</dd>`;
    T.flows.forEach((f, i) => {
      html += `<dt>${esc(f.out < 0 ? t("Heat brought in") : t("Heat taken away"))} <span translate="no">${esc(this.nameOf(r.ids[i] ?? ""))}</span></dt><dd data-v="flow" title="${esc(t("Mean temperature of the faces"))}: ${sig(f.mean)} °C">${sig(Math.abs(f.out))} W</dd>`;
      if (f.h !== undefined) html += `<dt>${esc(t("Mean film coefficient"))}</dt><dd data-v="hnat" title="${esc(t("The film coefficient these faces came to on average"))}">${sig(f.h * 1e6)} W/(m²·K)</dd>`;
    });
    if (T.flows.length > 1) html += `<dt>${esc(t("Heat taken away in total"))}</dt><dd data-v="heatout">${sig(out)} W</dd>`;
    if (off != null) html += `<dt title="${esc(t("How far the heat taken away is from the heat put in, as a share of it"))}">${esc(t("Out of balance"))}</dt><dd data-v="balance"${off > 1 ? ' class="sim-low"' : ""}>${pct(off).replace("<", "&lt;")} %</dd>`;
    html += `</dl>${this.togetherHtml(r)}${this.compareHtml()}${this.mapHtml()}<div class="sim-probebar"><button class="btn small" data-a="balcsv" title="${esc(t("Save the heat balance (heat put in, taken away by each item, contacts and components) as a CSV file"))}">${esc(t("Export heat balance CSV"))}</button></div>` + this.exchangeHtml(r, last) + this.thermalCompsHtml(r, last) + this.heatPathsHtml();
    return html + this.thermalHotHtml() + this.thermalPassesHtml(r, last);
  }

  /** FR-FCPL-002: how solving together with flow studies went (rounds, the hottest point after each, settled or not). */
  private togetherHtml(r: Results): string {
    const rec = this.together.get(r.study);
    if (!rec || !rec.tops.length) return "";
    const names = rec.flows.map(f => this.host.doc()?.studies?.find(x => x.id === f)?.name ?? "").filter(Boolean).join(", ");
    const tops = rec.tops.map(v => `${sig(v)} °C`).join(" → ");
    const text = rec.settled
      ? t("Solved together with {flows} in {n} rounds: the hottest point settled.", { flows: names, n: rec.tops.length })
      : t("Solved together with {flows} in {n} rounds: the hottest point still moved more than {tol} K. Solve again to go on.", { flows: names, n: rec.tops.length, tol: sig(rec.tol) });
    return `<p class="${rec.settled ? "sim-note muted" : "sim-warn"}" data-v="together" title="${esc(t("Hottest point after each round"))}: ${esc(tops)}">${esc(text)}</p>` + this.airBalanceHtml(r);
  }

  /**
   * Solve together: the heat that crosses each film, counted from both sides. The thermal study's own balance cannot
   * show heat lost between the two studies, so the faces' count and the flow study's count are put side by side.
   */
  private airBalances(r: Results): { id: string; flow: string; b: AirBalance }[] {
    const st = this.host.doc()?.studies?.find(x => x.id === r.study), T = r.passes.at(-1)?.thermal;
    if (!st || !T || this.enveloped || r.tr) return [];
    const rows: { id: string; flow: string; b: AirBalance }[] = [];
    for (const x of st.supports) {
      if (x.type !== "conv" || !x.flow) continue;
      const i = r.ids.indexOf(x.id), f = i >= 0 ? T.flows[i] : undefined;
      if (!f) continue;
      rows.push({ id: x.id, flow: x.flow, b: airBalance(f.out, f.doms, this.flow.wallHeat(x.flow)) });
    }
    return rows;
  }
  private airBalanceHtml(r: Results): string {
    return this.airBalances(r).map(({ id, flow, b }) => {
      const name = this.host.doc()?.studies?.find(x => x.id === flow)?.name ?? "";
      let html = `<p class="sim-note muted" data-v="airheat" data-for="${esc(id)}">${esc(b.back > 0.005
        ? t("Heat passed to the flow: the faces give {given} W and take {back} W back.", { given: sig(b.given), back: sig(b.back) })
        : t("Heat passed to the flow: the faces give {given} W.", { given: sig(b.given) }))}`;
      if (b.flow != null && !b.warn) html += ` ${esc(t("Kept by it: {net} W by the faces' count, {flow} W by the flow study's.", { flow: sig(b.flow), net: sig(b.net) }))}`;
      html += `</p>`;
      if (b.warn) html += `<p class="sim-warn" data-v="airheatoff" data-for="${esc(id)}">${esc(t("The two studies disagree about this heat: the faces count {net} W kept by the flow, {name} counts {flow} W. Temperatures near these faces may be off. Solve again, or with finer cells.", { net: sig(b.net), flow: sig(b.flow!), name }))}</p>`;
      return html;
    }).join("");
  }

  /** Whether the study summary card is folded to one line (kept in localStorage). */
  private sumFolded = (() => { try { return localStorage.getItem("mc:simSummary") === "1"; } catch { return false; } })();

  /** What the summary card over the view says for the shown thermal result (FR-TRES-002), or null. */
  private summaryOf(): ThermalSummary | null {
    const r = this.res && !this.stale() ? this.res : null, last = r?.passes.at(-1), T = last?.thermal;
    if (!r || !last || !T || !this.saved || !this.host.doc() || this.away()) return null;
    const rows = T.comps, steady = !r.tr && !this.enveloped;
    const pts = this.partTempRows(r), limits = this.compLimits();
    let over = 0, limited = 0;
    if (pts.length) { limited = pts.filter(x => x.limit !== undefined).length; over = pts.filter(x => x.over).length; }
    else if (r.comps && rows) rows.forEach((x, d) => { const l = limits.get(compOf(r.comps![d].key)); if (l !== undefined) { limited++; if (x.max > l) over++; } });
    return thermalSummary({
      part: this.host.doc()?.name ?? "", min: T.min, max: T.max,
      ...(steady ? { applied: T.applied, flows: T.flows.map(f => f.out), errors: last.errors } : {}),
      comps: r.comps && rows ? rows.map((x, d) => ({ name: r.comps![d]?.name ?? "", min: x.min, max: x.max })) : undefined,
      over, limited,
      lives: pts.filter(x => x.life !== undefined).map(x => ({ name: x.name, h: x.life! })),
      apart: this.apartComps(r, T),
    });
  }

  /** A temperature plot colours the surface: say so when the hottest point lies inside a body, above the scale's top. */
  private deepNote(r: PassResult, k: string): string {
    const T = r.thermal, deep = T?.comps?.filter(c => c.deep) ?? [];
    if (!T || (k !== "temp" && k !== "rise") || !deep.length) return "";
    const top = Math.max(...deep.map(c => c.max));
    if (!(top > T.max + 0.05)) return "";
    return `<p class="ana-note" data-v="deepnote">${esc(t("The colours show the surface. The hottest point, {t} °C, is inside a part.", { t: sig(top) }))}</p>`;
  }

  /** Components with no heat of their own that touch no other component (by the solve's contacts). */
  private apartComps(r: Results, T: NonNullable<PassResult["thermal"]>): string[] {
    if (!r.comps || !T.comps || r.comps.length < 2) return [];
    const touched = new Set<number>();
    for (const c of T.contacts ?? []) { touched.add(c.a); touched.add(c.b); }
    for (const x of T.exchanges ?? []) { if (x.da !== undefined) touched.add(x.da); if (x.db !== undefined) touched.add(x.db); }
    return T.comps.flatMap((x, d) => (!touched.has(d) && Math.abs(x.power) < 1e-9 ? [r.comps![d]?.name ?? ""] : []));
  }

  /** The summary card over the view (FR-TRES-002): hottest and coolest, parts over their limits, shortest life, heat balance, error. */
  private renderSummary() {
    const el = document.querySelector<HTMLElement>("#sim-summary");
    if (!el) return;
    const sm = this.summaryOf(), run = this.res?.tr?.transient;
    el.hidden = !sm;
    if (!sm) { el.innerHTML = ""; return; }
    const f = this.sumFolded, one = (this.res?.comps?.length ?? 0) < 2, deg = sigBetween(sm.cold.t, sm.hot.t);
    const head = `<button class="th-sum-h" data-a="fold" aria-expanded="${!f}" title="${esc(f ? t("Show the summary") : t("Fold the summary"))}"><span data-v="hottest">${one ? `${esc(t("Hottest point"))} <b>${deg(sm.hot.t)} °C</b>` : `${esc(t("Hottest"))} <b><span translate="no">${esc(sm.hot.name)}</span> ${deg(sm.hot.t)} °C</b>`}</span><i aria-hidden="true">${chev(f ? "right" : "down")}</i></button>`;
    let lines = "";
    if (!f) {
      lines += `<ul>`;
      if (run) lines += `<li class="muted" data-v="stime">${esc(t("At {t}", { t: timeText(run.times[Math.max(0, this.frame)]) }))}</li>`;
      lines += `<li data-go="hot" tabindex="0" data-v="shot">${one ? esc(t("Show where it is")) : `${esc(t("Hottest point"))} ${deg(sm.hot.t)} °C`}</li>`;
      lines += one ? `<li data-go="cold" tabindex="0" data-v="scold">${esc(t("Coolest point"))} ${deg(sm.cold.t)} °C</li>`
        : `<li data-go="cold" tabindex="0" data-v="scold">${esc(t("Coolest"))} <span translate="no">${esc(sm.cold.name)}</span> ${deg(sm.cold.t)} °C</li>`;
      for (const n of sm.apart) lines += `<li class="warn" data-v="sapart">${esc(t("{name} takes no heat: it touches no other part. To see inside it, show only values above the surroundings.", { name: n }))}</li>`;
      if (sm.over !== null) lines += `<li data-go="over" tabindex="0" data-v="sover" class="${sm.over ? "bad" : ""}">${esc(sm.over ? t("{n} part over its limit|{n} parts over their limits", { n: sm.over }) : t("No part is over its limit."))}</li>`;
      if (sm.life) lines += `<li data-go="over" tabindex="0" data-v="slife" class="${sm.life.h < DEFAULT_LIMITS.life ? "warn" : ""}">${esc(t("Shortest life: {name} {h} h", { name: sm.life.name, h: hours(sm.life.h) }))}</li>`;
      if (sm.balance) lines += `<li data-go="balance" tabindex="0" data-v="sbalance" class="${sm.balance.off > 1 ? "warn" : ""}">${esc(t("Heat in {w} W, out of balance {p} %", { w: sig(sm.balance.put), p: pct(sm.balance.off) }))}</li>`;
      if (sm.error) { const v = pct(sm.error.v), e = v.startsWith("<") ? v : sm.error.bound ? `< ${v}` : `≈ ${v}`; lines += `<li data-go="balance" tabindex="0" data-v="serror" class="muted">${esc(t("Estimated error {e} %", { e }))}</li>`; }
      lines += `</ul>`;
    }
    el.innerHTML = head + lines;
    el.classList.toggle("folded", f);
  }

  private summaryClick(e: Event) {
    const tg = e.target as HTMLElement;
    if (tg.closest("[data-a=fold]")) {
      this.sumFolded = !this.sumFolded;
      try { localStorage.setItem("mc:simSummary", this.sumFolded ? "1" : "0"); } catch { /* no storage */ }
      this.renderSummary();
      return;
    }
    const go = tg.closest<HTMLElement>("[data-go]")?.dataset.go;
    if (!go) return;
    this.host.showTab();
    if (go === "hot" || go === "cold") {
      // the plot in temperatures, the hottest point picked (its label shows), or the Min label for the coolest
      if (go === "hot") this.thotSel = this.thermalHot()?.temps.length ? 0 : -1; else this.thotSel = -1;
      const want: PlotKind = this.plot.kind === "rise" ? "rise" : "temp";
      if (this.plot.kind !== want || !this.plot.on) { this.plot.kind = want; this.plot.on = true; this.showPlot(); }
      else this.drawProbes();
      this.renderAll();
      return;
    }
    const sel = go === "over" ? ".sim-ptemps, .sim-tcomps, [data-v=tover]" : "[data-v=balance], [data-v=error]";
    requestAnimationFrame(() => { const x = document.querySelector<HTMLElement>(`#sim-tree ${sel.split(", ").join(", #sim-tree ")}`); this.reveal(x); x?.scrollIntoView({ block: "center" }); });
  }

  /** The hottest points and the sharp corners of the heat flux (FR-TRES-003). */
  private thermalHotHtml(): string {
    const th = this.thermalHot();
    if (!th || (!th.temps.length && !th.corners.length)) return "";
    const uf = UNITS[units.current].f, xyz = (a: number[]) => a.map(x => String(Number((x * uf).toFixed(3)))).join(", ");
    let html = "";
    if (th.temps.length) html += `<h5 class="sim-sub">${esc(t("Hottest points"))}</h5><table class="sim-hot sim-thot"><thead><tr><th>#</th><th>${esc(t("Temperature"))}, °C</th><th>X, Y, Z, ${esc(units.current)}</th></tr></thead><tbody>`
      + th.temps.map((h, i) => `<tr data-a="thot" data-thot="${i}" tabindex="0"${i === this.thotSel ? ' class="sel"' : ""}><td>${i + 1}</td><td>${sig(h.vm)} °C</td><td>${xyz(h.at)}</td></tr>`).join("") + `</tbody></table>`;
    if (th.corners.length) {
      const n = th.corners.length;
      html += `<p class="sim-note sim-sing" data-v="fluxsing">⚠ ${esc(n === 1 ? t("The heat flux at a sharp corner keeps rising with accuracy: its value there depends on refinement.") : t("The heat flux at {n} sharp corners keeps rising with accuracy: its value there depends on refinement.", { n }))} ${esc(t("Temperatures are not affected. Round the corner to get a real value."))}</p>`
        + `<table class="sim-hot sim-fcorners"><thead><tr><th>#</th><th>${esc(t("Heat flux"))}, W/m²</th><th>X, Y, Z, ${esc(units.current)}</th></tr></thead><tbody>`
        + th.corners.map((h, i) => `<tr data-a="fcorner" data-fc="${i}" tabindex="0" class="sing"><td>${i + 1}</td><td>${sig(h.vm * 1e6)}</td><td>${xyz(h.at)}</td></tr>`).join("") + `</tbody></table>`;
    }
    return html + `<button class="btn small" data-a="thotcsv" title="${esc(t("Save the hottest points and the sharp corners as a CSV file"))}">${esc(t("Export CSV"))}</button>`;
  }

  /** A steady thermal result's heat balance as CSV (FR-TREP-011), English like the other exports; null without one. */
  balanceCsvText(): string | null {
    const r = this.res, last = r?.passes.at(-1), T = last?.thermal;
    if (!r || !T || r.tr || this.enveloped) return null;
    const comp = (i: number) => r.comps?.[i]?.name ?? `#${i + 1}`;
    return withLang("en", () => balanceCsv({
      applied: T.applied,
      flows: T.flows.map((f, i) => ({ name: this.nameOf(r.ids[i] ?? ""), out: f.out, area: f.area, mean: f.mean, h: f.h })),
      exchanges: (T.exchanges ?? []).map((x, i) => ({ name: this.nameOf(r.xids?.[i] ?? ""), heat: x.heat, ta: x.ta, tb: x.tb })),
      contacts: (T.contacts ?? []).map(c => ({ a: comp(c.a), b: comp(c.b), heat: c.heat, area: c.area, ta: c.ta, tb: c.tb })),
      comps: (r.comps ? T.comps ?? [] : []).map((c, i) => ({ name: comp(i), power: c.power, min: c.min, max: c.max, mean: c.mean, ...(c.conv !== undefined ? { conv: c.conv, rad: c.rad, held: c.held, cond: c.cond } : {}) })),
    }));
  }
  private exportBalance() {
    const text = this.balanceCsvText(), doc = this.host.doc(), st = this.study();
    if (!text || !doc || !st) return;
    download(new Blob([text], { type: "text/csv" }), `${`${doc.name}-${st.name}`.replace(/[\\/:*?"<>|]+/g, "_")}-heat-balance.csv`);
  }

  /** Radiation between face sets: what each passes, from which mean temperature to which, and the view factor found. */
  private exchangeHtml(r: Results, last: PassResult): string {
    const X = last.thermal?.exchanges;
    if (!X?.length) return "";
    // an exchange made from "Radiation, all open surfaces": the faces a closed case shuts in
    const sups = this.study()?.supports ?? [], own = (i: number) => sups.find(x => x.id === r.xids?.[i])?.type === "rad";
    const roomAir = X.some((_x, i) => own(i)) && !sups.some(x => x.type === "conv" && x.flow);
    return `<table class="sim-comptable sim-xtable"><thead><tr><th>${esc(t("Radiation between faces"))}</th><th title="${esc(t("The share of the radiation leaving the first faces that reaches the second"))}">${esc(t("View factor"))}</th><th>${esc(t("Heat"))}, W</th><th title="${esc(t("Mean temperatures of the first and the second faces"))}">°C</th></tr></thead><tbody>`
      + X.map((x, i) => `<tr data-x="${esc(r.xids?.[i] ?? "")}">${own(i) ? `<td data-v="xcase">${esc(t("Inside the case: the parts to its walls"))}</td>` : `<td translate="no">${esc(this.nameOf(r.xids?.[i] ?? ""))}</td>`}<td data-v="xf">${sig(x.f)}</td><td data-v="xheat">${sig(x.heat)}</td><td data-v="xt">${Number.isFinite(x.ta) ? `${sig(x.ta)} → ${sig(x.tb)}` : "–"}</td></tr>`).join("")
      + `</tbody></table><p class="sim-note muted" data-v="xnote">${esc(t("Heat from the first faces to the second; negative = the second faces are hotter and warm the first."))}</p>`
      + (X.some((_x, i) => own(i)) ? `<p class="sim-note muted" data-v="xcasenote">${esc(t("Faces that cannot see out radiate to the case's walls, not to the room.") + (roomAir ? " " + t("The air in the case is still taken at the room's temperature: to solve that air too, make a flow study from this one (From thermal study, then Air inside).") : ""))}</p>` : "")
      + (X.some(x => !(x.f > 0)) ? `<p class="sim-prob" data-v="xnone">${esc(t("Some of these face sets do not see each other (view factor 0): they exchange nothing. Check that the faces face each other."))}</p>` : "");
  }

  /** The passes table of a thermal result, its convergence chart and notes. */
  private thermalPassesHtml(r: Results, last: PassResult): string {
    const T = last.thermal!, errs = last.errors, st = this.study();
    let html = `<table class="sim-passes"><thead><tr><th>${esc(t("Pass"))}</th><th>${esc(t("Unknowns"))}</th><th title="${esc(t("Temperature change"))}">${esc(t("Temp. change"))}</th><th>${esc(t("Est. error"))}</th><th>${esc(t("Time"))}</th></tr></thead><tbody>`
      + r.passes.map((p, i) => `<tr><td>${p.pass}</td><td${p.memory ? ` title="${esc(t("Memory: about {n} MB", { n: Math.max(1, Math.round(p.memory / 2 ** 20)) }))}"` : ""}>${p.dofs.toLocaleString("en-US").replace(/,/g, " ")}</td><td>${p.change == null ? "–" : `${pct(p.change).replace("<", "&lt;")} %`}</td><td>${errs[i] == null ? "–" : `${i === errs.length - 1 && !pct(errs[i]!).startsWith("<") ? "≈ " : ""}${pct(errs[i]!).replace("<", "&lt;")} %`}</td><td>${(p.ms / 1000).toFixed(1)} s</td></tr>`).join("") + `</tbody></table>`
      + chartSvg(errs, t("Estimated error per pass"));
    for (const line of this.localNotes(r.passes)) html += `<p class="sim-note muted sim-local">${esc(line)}</p>`;
    html += this.cappedNote(last);
    if (r.passes.length && r.passes.every(q => q.thermal?.reused)) html += `<p class="sim-note muted" data-v="reused">${esc(t("Only powers or temperatures changed: solved again on the same grid and matrix, so it took a fraction of the time."))}</p>`;
    if (T.airSteps) html += `<p class="sim-note muted" data-v="airsteps">${esc(t("Air gaps conduct by air's k at their temperature: the last pass was solved {n} times until it settled.", { n: T.airSteps }))}</p>`;
    if (T.kSteps) html += `<p class="sim-note muted" data-v="ksteps">${esc(t("Conductivity changes with temperature: the last pass was solved {n} times until k settled.", { n: T.kSteps }))}</p>`;
    if (T.solves > 1) html += `<p class="sim-note muted sim-radnote">${esc(t("Radiation depends on the surface temperature itself: the last pass was solved {n} times until the temperatures settled.", { n: T.solves }))}</p>`;
    html += this.probesHtml();
    html += this.pathHtml();
    if (!this.running) {
      if (r.cached) html += this.keptNote(r);
      if (last.transient || r.tr) html += `<p class="sim-note muted sim-trnote">${esc(t("The steady passes chose the accuracy; the last row is the run in time from the start temperature."))}</p>`;
      else html += `<p class="sim-note muted">${esc(last.converged ? t("Converged: the last pass changed the temperatures by {n} % of their range.", { n: sig(last.change ?? 0) })
        : last.change != null ? t("Not converged to {tol} % yet (last change {n} %).", { tol: sig(st?.settings.energyTol ?? 1), n: sig(last.change) })
        : t("One pass only: no convergence check."))}</p>`;
      html += `<p class="sim-note muted sim-assume">${esc(t(THERMAL_ASSUMPTIONS))}</p>`;
      if (!this.stale()) html += `<button class="btn small" data-a="report">${esc(t("Report…"))}</button> <button class="btn small" data-a="tpkg" title="${esc(t("Save the temperatures as a thermal package: a zip that opens in ParaView, PyVista or FreeCAD, and as a thermal map on the model here"))}">${esc(t("Thermal package"))}</button>`;
    }
    return html;
  }

  /** Modal results: the mode table (a click shows a mode), the passes and what they mean. */
  private modalHtml(r: Results, last: PassResult): string {
    const modes = last.modes ?? [], sel = this.modeIndex(last), first = modes.find(m => !m.rigid), rigid = modes.filter(m => m.rigid).length;
    const sum = [0, 1, 2].map(c => modes.reduce((a, x) => a + x.eff[c], 0));
    const near = new Set(this.nearModes(last));
    let html = `<dl class="sim-kv">` + (first ? `<dt>${esc(t("Lowest natural frequency"))}</dt><dd data-v="f1">${sig(first.hz)} Hz</dd>` : "")
      + `<dt>${esc(t("Mass"))}</dt><dd data-v="mass">${sig((last.mass ?? 0) * 1000)} kg</dd></dl>`;
    const range = this.study()?.settings.range;
    if (range && !modes.length) html += `<p class="sim-note sim-norange">${esc(t("No mode lies between {a} and {b} Hz.", { a: sig(range.from), b: sig(range.to) }))}</p>`;
    html += this.cappedNote(last);
    if (last.more) html += `<p class="sim-note sim-more">${esc(t("{n} modes were found, the most a study finds, and the range goes on: more modes may lie in it.", { n: MAX_MODES }))}</p>`;
    if (modes.length) html += `<label class="chk sim-cumul"><input type="checkbox" data-k="cumul"${this.cumul ? " checked" : ""} />${esc(t("Add the effective masses up"))}</label>`;
    html += `<table class="sim-hot sim-modes"${modes.length ? "" : " hidden"}><thead><tr><th>#</th><th>${esc(t("Frequency"))}, Hz</th><th title="${esc(t("Effective mass: the share of the part's mass that moves with the mode along each axis"))}">X, %</th><th>Y, %</th><th>Z, %</th></tr></thead><tbody>`
      + this.modeRows(last, this.cumul).map((c, i) => `<tr data-a="mode" data-mode="${i}" tabindex="0" class="${modes[i].rigid ? "rigid" : ""}${i === sel ? " sel" : ""}${near.has(i) ? " near" : ""}">${c.map((x, j) => `<td>${esc(x)}${j === 1 && near.has(i) ? ` <span class="sim-warn" title="${esc(t("Within 10 % of the excitation frequency"))}">⚠</span>` : ""}</td>`).join("")}</tr>`).join("")
      + `</tbody><tfoot><tr><td></td><td>${esc(t("Sum"))}</td>${sum.map(v => `<td>${(100 * v).toFixed(1)}</td>`).join("")}</tr></tfoot></table>`;
    if (modes.length) html += `<p class="sim-note muted">${esc(this.cumul ? t("X, Y, Z: the effective mass of this mode and the ones before it, added up. Modes that reach 90 % along an axis describe the motion along it well.") : t("X, Y, Z: effective mass, the share of the part's mass that moves with the mode along each axis. Click a mode to see its shape."))}</p>`;
    const ex = parseExcitation(this.study()?.excite ?? "");
    if (ex != null) html += near.size
      ? `<p class="sim-note sim-excite warn">${esc(t("Resonance risk: mode {list} lies within 10 % of the excitation at {f} Hz.|Resonance risk: modes {list} lie within 10 % of the excitation at {f} Hz.", { n: near.size, list: [...near].map(i => `${i + 1} (${sig(modes[i].hz)} Hz)`).join(", "), f: sig(ex) }))}</p>`
      : `<p class="sim-note muted sim-excite">${esc(t("No mode found lies within 10 % of the excitation at {f} Hz.", { f: sig(ex) }))}</p>`;
    if (rigid) html += `<p class="sim-note muted sim-rigid">${esc(t("{n} mode at 0 Hz is a motion of the whole part: the supports leave it free.|{n} modes at 0 Hz are motions of the whole part: the supports leave it free.", { n: rigid }))}</p>`;
    html += `<table class="sim-passes"><thead><tr><th>${esc(t("Pass"))}</th><th>${esc(t("Unknowns"))}</th><th>${esc(t("Frequency change"))}</th><th>${esc(t("Time"))}</th></tr></thead><tbody>`
      + r.passes.map(p => `<tr><td>${p.pass}</td><td${p.memory ? ` title="${esc(t("Memory: about {n} MB", { n: Math.max(1, Math.round(p.memory / 2 ** 20)) }))}"` : ""}>${p.dofs.toLocaleString("en-US").replace(/,/g, " ")}</td><td>${p.change == null ? "–" : `${sig(p.change)} %`}</td><td>${(p.ms / 1000).toFixed(1)} s</td></tr>`).join("") + `</tbody></table>`;
    html += this.compareHtml();
    if (!this.running) {
      const st = this.study();
      if (r.cached) html += this.keptNote(r);
      if (st) html += `<p class="sim-note ${this.modalUnsettled(last) ? "sim-warn" : "muted"}" data-v="modalconv">${esc(this.modalNote(st, last))}</p>`;
      if (r.parts) html += `<p class="sim-note muted sim-bonded">${esc(t("The part's {n} bodies are analysed bonded: joined wherever they touch.", { n: r.parts }))}${r.bodyMats ? ` ${esc(t("Each body has its own material."))}` : ""}</p>`;
      html += `<p class="sim-note muted sim-assume">${esc(t(ASSUMPTIONS))}</p>`;
      if (!this.stale()) html += `<button class="btn small" data-a="report">${esc(t("Report…"))}</button> <button class="btn small" data-a="stl" title="${esc(t("Save the deformed shape, at the scale shown, as an STL file"))}">${esc(t("Export deformed shape"))} (<span translate="no">STL</span>)</button>`;
    }
    return html;
  }

  private renderPanel() {
    const pm = $("#sim-pm");
    const e = this.edit;
    // a panel that has just opened takes the focus, so Enter, Esc and Tab reach it (the bar's button it came from may be redrawn)
    if (pm.hidden && (e || this.flow.editing)) queueMicrotask(() => {
      const a = document.activeElement as HTMLElement | null;
      if (pm.hidden || (a && pm.contains(a)) || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return;
      focusPanel(pm);
    });
    if (!e && this.flow.editing) { pm.hidden = false; this.flow.renderPanel(pm); return; }
    pm.hidden = !e;
    if (!e) { pm.innerHTML = ""; return; }
    const d = e.draft;
    const title = t(e.kind === "refine" ? (d.type === "keep" ? KEEP_SOLID : REFINE_LABEL) : e.kind === "connector" ? CONNECTOR_LABEL : e.kind === "mass" ? MASS_LABEL : e.kind === "weld" ? (e.draft.on === "points" ? SPOT_LABEL : WELD_LABEL) : (SUPPORT_LABEL as Record<string, string>)[d.type] ?? (LOAD_LABEL as Record<string, string>)[d.type]);
    const group = (legend: string, inner: string) => `<fieldset class="pm-group"><legend>${esc(legend)}</legend>${inner}</fieldset>`;
    const chk = (k: string, on: boolean | undefined, label: string) => `<label class="chk pm-chk"><input type="checkbox" data-k="${k}"${on ? " checked" : ""} />${esc(label)}</label>`;
    const hint = t("A number, an expression, a unit or a global variable: 2 kN, 3 * F");
    const nf = (k: string, label: string, v: Num | undefined, unit: string) => `<label class="pm-field"><span>${esc(label)}</span><span class="pm-in"><input type="text" data-spin data-n="${k}" value="${esc(shownValue(v, d.type as LoadType))}" title="${esc(hint)}" spellcheck="false" translate="no" /><span class="muted">${esc(unit)}</span></span></label>`;
    let body = `<label class="pm-field"><span>${esc(t("Name"))}</span><input type="text" data-k="name" value="${esc(d.name ?? "")}" spellcheck="false" translate="no" /></label>`;
    if (e.kind === "connector") {
      const c = e.draft, side = (k: 1 | 2, list: FaceRef[]) => `<div class="pm-box${this.connSide === k ? " focus" : ""} sim-faces" role="button" tabindex="0" data-side="${k}" data-sbox="side${k}" aria-pressed="${this.connSide === k}">${list.length ? esc(t("{n} face|{n} faces", { n: list.length })) : esc(t("Click faces on the model"))}</div>`;
      const kf = (q: string, label: string, v: number | undefined, unit: string, ph = "") => `<label class="pm-field"><span>${esc(label)}</span><span class="pm-in"><input type="text" inputmode="decimal" data-q="${q}" value="${v === undefined ? "" : trim(v)}" placeholder="${esc(ph)}" spellcheck="false" /><span class="muted">${esc(unit)}</span></span></label>`;
      body += group(t("Side 1"), side(1, c.faces)) + group(t("Side 2"), side(2, c.faces2))
        + group(t("Type"), `<label class="pm-field"><span>${esc(t("Type"))}</span><select data-k="ckind"><option value="rigid"${c.kind === "rigid" ? " selected" : ""}>${esc(t("Rigid"))}</option><option value="spring"${c.kind === "spring" ? " selected" : ""}>${esc(t("Spring"))}</option></select></label>`
          + (c.kind === "spring" ? kf("k0", t("Stiffness along X"), c.k[0], "N/mm") + kf("k1", t("Stiffness along Y"), c.k[1], "N/mm") + kf("k2", t("Stiffness along Z"), c.k[2], "N/mm") + kf("kr", t("Against turning"), c.kr === undefined ? undefined : c.kr * 1e-3, "N·m/rad", t("rigid")) : "")
          + `<p class="pm-help muted">${esc(c.kind === "spring" ? t("Each side moves as a whole. The spring acts between the two sides; leave Against turning empty to keep them from turning against each other.") : t("Each side moves as a whole, and the two sides move together as one rigid piece."))}</p>`);
    } else if (d.type === "radx") {
      const r = d as StudySupport, side = (k: 1 | 2, list: FaceRef[]) => `<div class="pm-box${this.connSide === k ? " focus" : ""} sim-faces" role="button" tabindex="0" data-side="${k}" data-sbox="side${k}" aria-pressed="${this.connSide === k}">${list.length ? esc(t("{n} face|{n} faces", { n: list.length })) : esc(t("Click faces on the model"))}</div>`;
      body += group(t("First faces"), side(1, r.faces)) + group(t("Second faces"), side(2, r.faces2 ?? []));
    } else if (d.type !== "gravity" && !this.unpicked(d)) {
      const on = (d as StudyLoad).on, n = pickCount(d);
      const ask = on === "edges" ? t("Click edges on the model") : on === "points" ? (e.kind === "weld" ? t("Click points on a face of the model") : t("Click corner points on the model")) : d.type === "bearing" ? t("Click cylindrical faces on the model") : d.type === "hinge" || d.type === "torque" ? t("Click round faces on the model") : d.type === "centrifugal" ? t("Click a round face for the axis, or leave it empty and choose an axis below") : t("Click faces on the model");
      const sel = ON_TYPES.includes(d.type) ? `<label class="pm-field"><span>${esc(e.kind === "load" ? t("Acts on") : t("Holds"))}</span><select data-k="on">${[["", "Faces"], ["edges", "Edges"], ["points", "Points"]].map(([v, l]) => `<option value="${v}"${(on ?? "") === v ? " selected" : ""}>${esc(t(l))}</option>`).join("")}</select></label>` : "";
      // the select already says faces, edges or points: the group and the hint do not say it again
      const ask1 = sel && !on ? t("Click them on the model") : ask;
      body += group(sel ? t("On the model") : on === "edges" ? t("Edges") : on === "points" ? t("Points") : t("Faces"), sel + `<div class="pm-box focus sim-faces" role="button" tabindex="0" data-sbox="faces">${n ? esc(this.pickText(d)) : esc(ask1)}</div>`);
    }
    if (e.kind === "mass") {
      body += group(t("Value"), `<label class="pm-field"><span>${esc(t("Mass"))}</span><span class="pm-in"><input type="text" inputmode="decimal" data-q="mass" value="${trim(e.draft.mass)}" spellcheck="false" /><span class="muted">kg</span></span></label>`
        + `<p class="pm-help muted">${esc(t(MASS_NOTE))}</p>`);
    } else if (e.kind === "connector") {
      // its groups are above
    } else if (e.kind === "weld" && e.draft.on === "points") {
      body += group(t("Size"), `<label class="pm-field"><span>${esc(t("Diameter"))}</span><span class="pm-in"><input type="text" inputmode="decimal" data-q="dia" value="${trim(e.draft.dia ?? DEFAULT_SPOT)}" spellcheck="false" /><span class="muted">mm</span></span></label>`
        + `<p class="pm-help muted">${esc(t("Click points on a face: each spot goes through that component and joins it to the one behind it over a disc of this diameter. A click on a spot takes it away."))}</p>`);
    } else if (e.kind === "weld") {
      body += group(t("Size"), `<label class="pm-field"><span>${esc(t("Throat"))}</span><span class="pm-in"><input type="text" inputmode="decimal" data-q="throat" value="${trim(e.draft.throat)}" spellcheck="false" /><span class="muted">mm</span></span></label>`
        + `<p class="pm-help muted">${esc(t("Click the edges of one component that lie on another: the two are joined along them. The stress in the weld is its force per length over the throat."))}</p>`);
    } else if (e.kind === "refine" && e.draft.type === "keep") {
      body += `<p class="pm-help muted">${esc(t("Click the faces that must stay as they are: bolt holes, seats, faces that touch other parts. The material under them is never taken away."))}</p>`;
    } else if (e.kind === "refine") {
      body += group(t("Accuracy"), `<label class="pm-field"><span>${esc(t("Level"))}</span><select data-k="level">${Array.from({ length: MAX_REFINE }, (_, i) => i + 1).map(k => `<option value="${k}"${k === e.draft.level ? " selected" : ""}>${k}</option>`).join("")}</select></label>`
        + `<p class="pm-help muted">${esc(t("The solution starts this many steps more accurate where it meets these faces, from the first pass on. Use it at fillets, holes and other places where the stress peaks."))}</p>`);
    } else if (e.kind === "support") {
      const s = e.draft;
      if (s.type === "hinge") body += group(t("Options"), chk("axialFree", s.axialFree, t("Free to slide along the axis")));
      if (s.type === "dirs") body += group(t("Held directions"), ["X", "Y", "Z"].map((a, i) => chk(`dir${i}`, (s.dirs ?? [true, true, true])[i], a)).join(""));
      const q = (k: string, label: string, v: number, unit: string) => `<label class="pm-field"><span>${esc(label)}</span><span class="pm-in"><input type="text" inputmode="decimal" data-q="${k}" value="${trim(v)}" spellcheck="false" /><span class="muted">${esc(unit)}</span></span></label>`;
      if (s.type === "disp") {
        const on = s.dirs ?? [true, true, true], v = s.disp ?? [0, 0, 0];
        body += group(t("Displacement"), ["X", "Y", "Z"].map((a, i) => `<div class="sim-dv">${chk(`dir${i}`, on[i], a)}${on[i] ? `<span class="pm-in"><input type="text" inputmode="decimal" data-q="d${i}" value="${trim(v[i])}" aria-label="${a}" spellcheck="false" /><span class="muted">mm</span></span>` : `<span class="muted">${esc(t("free"))}</span>`}</div>`).join("")
          + `<p class="pm-help muted">${esc(t("Ticked directions are moved by the given distance (0 holds them); the others stay free."))}</p>`);
      }
      if (s.type === "elastic") body += group(t("Stiffness per area"), q("kn", t("Normal"), s.kn ?? 0, "N/mm³") + q("kt", t("In the face"), s.kt ?? 0, "N/mm³")
        + `<p class="pm-help muted">${esc(t("The faces rest on springs: a pressure of 1 MPa moves them 1 / stiffness mm. 0 leaves that direction free."))}</p>`);
      const amb = this.study()?.settings.ambient ?? DEFAULT_AMBIENT;
      const ambient = `<label class="pm-field"><span>${esc(t("Ambient temperature"))}</span><span class="pm-in"><input type="text" inputmode="decimal" data-q="amb" value="${s.ambient === undefined ? "" : trim(s.ambient)}" placeholder="${trim(amb)}" title="${esc(t("Empty: the study's ambient temperature"))}" spellcheck="false" /><span class="muted">°C</span></span></label>`;
      if (s.type === "temp") body += group(t("Value"), q("temp", t("Temperature"), s.temp ?? amb, "°C")
        + `<p class="pm-help muted">${esc(t("The faces are held at this temperature, like a cold plate or a mounting surface whose temperature is known."))}</p>`);
      if (s.type === "insul") body += `<p class="pm-help muted">${esc(t("No heat crosses the picked faces: convection and radiation on all open surfaces leave them out. Use it for faces lying on foam, plastic or a part that is not modelled."))}</p>`;
      if (s.type === "chassis") {
        const held = s.rth === undefined;
        body += group(t("Chassis wall"), `<label class="pm-field"><span>${esc(t("Given by"))}</span><select data-k="cmode"><option value="rth"${held ? "" : " selected"}>${esc(t("Resistance"))}</option><option value="temp"${held ? " selected" : ""}>${esc(t("Temperature"))}</option></select></label>`
          + (held ? q("temp", t("Temperature"), s.temp ?? amb, "°C") : q("rth", t("Thermal resistance"), s.rth!, "K/W") + ambient)
          + `<p class="pm-help muted">${esc(held ? t("The picked faces are held at this temperature, like a chassis whose temperature was measured.") : t("The picked faces pass their heat to the room through this resistance: about 1 to 3 K/W for a folded steel or aluminium chassis, less with fins."))}</p>`
          + `<p class="pm-help muted">${esc(t("Pick the faces a part is bolted or wired to. With a board package's split kept, the chassis share of each part (heat path chassis) enters the model here instead of leaving it."))}</p>`);
      }
      if (s.type === "conv" || s.type === "rad") body += group(t("Surfaces"), chk("all", s.all, t("All surfaces open to the air"))
        + (s.all ? `<p class="pm-help muted">${esc(t("Every surface of the model, without the areas where components lie on each other."))}</p>` : ""));
      const fls = this.flow.filmStudies();
      const fromFlow = !!s.flow, nat = !fromFlow && !!s.natural, fan = !fromFlow && !nat && !!s.forced, sink = s.rth !== undefined && !s.all && !nat && !fan && !fromFlow, worked = nat || fan;
      const fanHtml = fan ? this.forcedHtml(s.forced!, q) : "";
      if (s.type === "conv") body += group(t("Value"), `<label class="pm-field pm-col"><span>${esc(t("Cooling by"))}</span><select data-k="film"><option value="nat"${nat ? " selected" : ""}>${esc(t("Natural convection (worked out)"))}</option><option value="fan"${fan ? " selected" : ""}>${esc(t("Forced air (worked out)"))}</option>${fls.length || fromFlow ? `<option value="flow"${fromFlow ? " selected" : ""}>${esc(t("From a flow study"))}</option>` : ""}${FILM_PRESETS.map(([l, v]) => `<option value="${v}"${!sink && !worked && s.h === v ? " selected" : ""}>${esc(t(l))}</option>`).join("")}${s.all ? "" : `<option value="rth"${sink ? " selected" : ""}>${esc(t("Heatsink (thermal resistance)"))}</option>`}<option value=""${sink || worked || fromFlow || FILM_PRESETS.some(([, v]) => v === s.h) ? "" : " selected"}>${esc(t("Custom"))}</option></select></label>`
        + (fromFlow ? this.flowFilmHtml(s.flow!, fls) : (sink ? q("rth", t("Thermal resistance"), s.rth!, "K/W") : worked ? fanHtml : q("hc", t("Film coefficient"), s.h ?? FILM_PRESETS[0][1], "W/(m²·K)")) + ambient)
        + (fan ? `<p class="pm-help muted">${esc(t("Each face gets its own film coefficient from the air speed and how long it is along the flow (flat plate correlations, laminar and turbulent). Faces facing the flow are taken by their size. The air is taken at the ambient temperature and does not warm up as it passes."))}</p>` : "")
        + (nat ? `<p class="pm-help muted">${esc(t("Each face gets its own film coefficient from how it is tilted, how big it is and how much hotter it is than the air (plate correlations for still air), times the study's enclosure factor."))}</p>` : "")
        + (sink ? `<p class="pm-help muted">${esc(t("A heatsink that is not modelled: the picked faces pass their heat to the air through this thermal resistance, as its data sheet gives it."))}</p>` : "")
        + `<p class="pm-help muted">${esc(t("The faces give heat to the air or liquid around them: film coefficient × area × how much hotter they are than the surroundings. The presets are typical figures."))}</p>`);
      if (s.type === "radx") body += group(t("Emissivity"), q("emis", t("First faces"), s.emis ?? 0.9, "0…1") + q("emis2", t("Second faces"), s.emis2 ?? s.emis ?? 0.9, "0…1")
        + `<p class="pm-help muted">${esc(t("The two sets of faces exchange heat by radiation, in either direction: the hotter one warms the other. How much each sees of the other (the view factor) is found by casting rays, so other bodies in between shade it."))}</p>`);
      if (s.type === "rad") body += group(t("Value"), q("emis", t("Emissivity"), s.emis ?? 0.9, "0…1") + ambient
        + `<p class="pm-help muted">${esc(t("The faces radiate to surroundings at the ambient temperature. About 0.9 for paint, plastics and anodised aluminium, 0.05 to 0.1 for bare polished metal."))}</p>`);
      if (s.on) body += `<p class="pm-help muted">${esc(t("An edge or a point holds the part, but the stress right at it has no meaning: it grows with every pass."))}</p>`;
      if (s.type === "sliding") body += `<p class="pm-help muted">${esc(t("Use it on flat faces, or as a symmetry plane."))}</p>`;
    } else {
      const l = e.draft, c = l.comp ?? [];
      if (l.type === "force") {
        body += group(t("Value"), (l.on ? "" : chk("normal", l.normal, t("Along the face normal")))
          + (l.normal && !l.on ? nf("value", t("Force"), l.value, "N") + chk("flip", l.flip, t("Reverse (pull)"))
            : nf("c0", "X", c[0], "N") + nf("c1", "Y", c[1], "N") + nf("c2", "Z", c[2], "N"))
          + `<p class="pm-help muted">${esc(l.on === "edges" ? t("The total, spread over the length of the picked edges.") : l.on === "points" ? t("The total, shared equally by the picked points.") : t("The total over the picked faces."))}</p>`);
      } else if (l.type === "pressure") body += group(t("Value"), nf("value", t("Pressure"), l.value, "MPa") + chk("flip", l.flip, t("Reverse (pull)")));
      else if (l.type === "moment") body += group(t("Value"), nf("m0", "X", c[0], "N·m") + nf("m1", "Y", c[1], "N·m") + nf("m2", "Z", c[2], "N·m") + `<p class="pm-help muted">${esc(t("About the centre of the picked faces."))}</p>`);
      else if (l.type === "centrifugal") body += group(t("Spin"), (l.faces.length ? "" : `<label class="pm-field"><span>${esc(t("Axis"))}</span><select data-k="axis">${["x", "y", "z"].map(a => `<option value="${a}"${(l.axis ?? "z") === a ? " selected" : ""}>${a.toUpperCase()}</option>`).join("")}</select></label>`)
        + nf("value", t("Speed"), l.value, "rpm")
        + `<label class="pm-field"><span>${esc(t("Acceleration"))}</span><span class="pm-in"><input type="text" inputmode="decimal" data-q="accel" value="${trim(l.accel ?? 0)}" spellcheck="false" /><span class="muted">rad/s²</span></span></label>`
        + `<p class="pm-help muted">${esc(t("The whole part spins about the axis. Uses the material's density."))}</p>`);
      else if (l.type === "torque") body += group(t("Value"), nf("value", t("Torque"), l.value, "N·m") + chk("flip", l.flip, t("Reverse direction"))
        + `<p class="pm-help muted">${esc(t("About the faces' axis, spread over them. The arrow shows the axis it turns about, right-handed."))}</p>`);
      else if (l.type === "bearing") body += group(t("Force"), nf("c0", "X", c[0], "N") + nf("c1", "Y", c[1], "N") + nf("c2", "Z", c[2], "N")
        + `<p class="pm-help muted">${esc(t("Pressed onto the half of the faces that faces the force, most in the middle. The part of the force along the axis is left out."))}</p>`);
      else if (l.type === "hydro") body += group(t("Fluid"), nf("value", t("Density"), l.value, "kg/m³")
        + `<label class="pm-field"><span>${esc(t("Up"))}</span><select data-k="up">${["x", "y", "z", "-x", "-y", "-z"].map(a => `<option value="${a}"${(l.flip ? "-" : "") + (l.axis ?? "z") === a ? " selected" : ""}>${a.length > 1 ? "−" : "+"}${a.slice(-1).toUpperCase()}</option>`).join("")}</select></label>`
        + `<label class="pm-field"><span>${esc(t("Surface at"))}</span><span class="pm-in"><input type="text" inputmode="decimal" data-q="level" value="${trim(l.level ?? 0)}" spellcheck="false" /><span class="muted">${(l.axis ?? "z").toUpperCase()}, mm</span></span></label>`
        + `<p class="pm-help muted">${esc(t("The pressure grows with the depth below the fluid's surface; faces above it carry none."))}</p>`);
      else if (l.type === "temperature") {
        const ths = this.thermalStudies(), src = ths.find(x => x.id === l.from);
        body += group(t("Value"), `<label class="pm-field"><span>${esc(t("Temperatures from"))}</span><select data-k="tfrom"><option value=""${src ? "" : " selected"}>${esc(t("One temperature"))}</option>${ths.map(x => `<option value="${esc(x.id)}"${x.id === src?.id ? " selected" : ""} translate="no">${esc(x.name)}</option>`).join("")}</select></label>`
          + (src ? `<p class="pm-help muted">${esc(src.settings.transient ? t("The temperatures of that study's last result at full power (its steady state), solved again with this study.") : t("The temperatures of that study's result, solved again with this study."))}</p>` : nf("value", t("Temperature"), l.value, "°C"))
          + `<label class="pm-field"><span>${esc(t("Stress-free at"))}</span><span class="pm-in"><input type="text" inputmode="decimal" data-q="tref" value="${trim(l.ref ?? DEFAULT_REF)}" spellcheck="false" /><span class="muted">°C</span></span></label>`
          + `<p class="pm-help muted">${esc(t("The part grows by its expansion coefficient α times how much warmer it is than the stress-free temperature. Where the supports stop it growing, it is stressed. Uses the material's α."))}</p>`);
      }
      else if (l.type === "flowp") {
        const fls = this.flow.pressureStudies(), src = fls.find(x => x.id === l.from), fresh = !!src && !!this.flow.pressureKey(src.id);
        body += group(t("Pressure"), `<label class="pm-field"><span>${esc(t("Pressure from"))}</span><select data-k="pfrom">${fls.map(x => `<option value="${esc(x.id)}"${x.id === src?.id ? " selected" : ""} translate="no">${esc(x.name)}</option>`).join("")}</select></label>`
          + `<p class="pm-help${fresh ? " muted" : " sim-warn"}" data-v="pfromstate">${esc(fresh ? t("Solved: the faces take its wall pressure.") : t("Solve that flow study first: the pressure comes from its result."))}</p>`
          + `<p class="pm-help muted">${esc(t("Every face the fluid touches takes the pressure the flow found next to it; faces it does not touch take none. Only the pressure is used, not the wall friction. The flow does not see the part bend."))}</p>`);
      }
      else if (l.type === "heat") body += group(t("Value"), chk("body", l.body, this.host.asm() ? t("Throughout the whole component") : t("Throughout the whole body")) + nf("value", t("Power"), l.value, "W")
        + (l.body && !this.host.asm() ? "" : chk("each", l.each, l.body ? t("Power of each component") : t("Power of each face")))
        + `<p class="pm-help muted">${esc(l.each && !(l.body && !this.host.asm()) ? (l.body ? t("Each component the picked faces are on makes this power, evenly throughout its volume.") : t("Each picked face takes this power, spread evenly over it.")) : l.body ? (this.host.asm() ? t("The total power, made evenly throughout the components the picked faces are on.") : t("The total power, made evenly throughout the part's volume.")) : t("The total power, spread evenly over the picked faces."))}</p>`) + this.profileGroup(l, group);
      else if (l.type === "pkgheat") {
        const parts = l.parts ?? [], lifeCol = parts.some(x => x.elyt || x.life !== undefined);
        body += group(t("Parts"), `<table class="sim-pkparts"><thead><tr><th></th><th>${esc(t("Part"))}</th><th>${esc(t("Power, W"))}</th><th title="${esc(t("Junction to case, K/W: the part's temperature is then its case plus power × Rjc"))}">Rjc, K/W</th><th title="${esc(t("Temperature limit, °C: the result marks the part when it runs hotter"))}">${esc(t("Limit"))}, °C</th>${lifeCol ? `<th title="${esc(t("Rated life of an electrolytic at its limit, h: the result gives its life by the 10 °C rule"))}">${esc(t("Life"))}, h</th>` : ""}</tr></thead><tbody>${parts.map((x, i) => {
          const low = !(x.p >= PACKAGE_MIN_POWER), lost = !x.comps.length;
          return `<tr data-pk="${x.id}" class="${low || lost ? "muted" : ""}"${lost ? ` title="${esc(t("No body of the model was matched to this part."))}"` : low ? ` title="${esc(t("Under 10 mW: left out."))}"` : ""}><td><input type="checkbox" data-k="pkon" data-i="${i}" aria-label="${esc(x.name)}"${x.off ? "" : " checked"}${lost ? " disabled" : ""} /></td><td translate="no"${x.hot?.length ? ` data-v="pkhot" title="${esc(t("Its heat is made in {n} of its {m} bodies, as the package says.", { n: x.hot.length, m: x.comps.length }))}"` : x.bodies?.length ? ` data-v="pkhot" title="${esc(t("Its heat is made in these bodies of the part: {list}", { list: x.bodies.join(", ") }))}"` : ""}>${esc(x.name)}${x.hot?.length || x.bodies?.length ? " ◆" : ""}</td><td><input type="text" inputmode="decimal" data-q="pkp" data-i="${i}" value="${trim(x.p)}" spellcheck="false"${lost ? " disabled" : ""} /></td><td><input type="text" inputmode="decimal" data-q="pkrjc" data-i="${i}" value="${x.rjc === undefined ? "" : trim(x.rjc)}" placeholder="${x.junction && (x.hot?.length || x.bodies?.length) ? esc(t("die")) : x.junction ? esc(t("none")) : ""}" spellcheck="false" aria-label="${esc(t("{name}: Rjc", { name: x.name }))}"${lost || (x.junction && (x.hot?.length || x.bodies?.length)) ? " disabled" : ""} /></td><td><input type="text" inputmode="decimal" data-q="pklim" data-i="${i}" value="${x.limit === undefined ? "" : trim(x.limit)}" spellcheck="false" aria-label="${esc(t("{name}: limit", { name: x.name }))}"${lost ? " disabled" : ""} /></td>${lifeCol ? `<td>${x.elyt || x.life !== undefined ? `<input type="text" inputmode="decimal" data-q="pklife" data-i="${i}" value="${x.life === undefined ? "" : trim(x.life)}" spellcheck="false" aria-label="${esc(t("{name}: rated life", { name: x.name }))}"${lost ? " disabled" : ""} />` : ""}</td>` : ""}</tr>`;
        }).join("")}</tbody></table>`
          + `<p class="pm-help muted">${esc(t("The power of each part from the board's thermal package, made throughout the part's bodies. Untick a part to leave it out, or type another power."))}</p>`
          + (parts.some(x => x.junction) ? `<p class="pm-help muted" data-v="rjchelp">${esc(t("The package gives junction temperatures for some parts: type their Rjc to report the junction, else the case is reported."))}</p>` : ""))
          + (l.board ? group(t("Heat paths"), `<p class="pm-help muted" data-v="splithelp">${esc(t("Parts are soldered to the board, never in the air: each part's board share from the package always enters the board under the part as a fixed power, and a chassis share leaves the model; the rest is made in the part."))}</p>`
            + (parts.some(x => x.into?.length) ? `<p class="pm-help muted" data-v="intohelp">${esc(t("{n} part's board share enters through its pads and the air gap under its body, where the package says.|{n} parts' board shares enter through their pads and the air gap under their bodies, where the package says.", { n: parts.filter(x => x.into?.length).length }))}</p>` : "")) : "")
          + this.profileGroup(l, group);
      }
      else if (l.type === "vheat") body += group(t("Value"), nf("value", t("Heat per volume"), l.value, "W/m³")
        + `<p class="pm-help muted">${esc(this.host.asm() ? t("Heat made in each cubic metre of the components the picked faces are on; the power grows with their volume. 1 W/cm³ = 1,000,000 W/m³.") : t("Heat made in each cubic metre of the part; the power grows with its volume. 1 W/cm³ = 1,000,000 W/m³."))}</p>`) + this.profileGroup(l, group);
      else if (l.type === "hflux") body += group(t("Value"), nf("value", t("Heat flux"), l.value, "W/m²")
        + `<p class="pm-help muted">${esc(t("Power per area going into the picked faces."))}</p>`) + this.profileGroup(l, group);
      else if (l.type === "remote") {
        const at = l.at ?? [0, 0, 0], m = l.mom ?? [];
        const mf = (k: string, label: string, v: Num | undefined) => `<label class="pm-field"><span>${esc(label)}</span><span class="pm-in"><input type="text" data-spin data-n="${k}" value="${esc(shownValue(v, "moment"))}" title="${esc(hint)}" spellcheck="false" translate="no" /><span class="muted">N·m</span></span></label>`;
        body += group(t("Point"), ["X", "Y", "Z"].map((a, i) => `<label class="pm-field"><span>${a}</span><span class="pm-in"><input type="text" inputmode="decimal" data-q="a${i}" value="${trim(at[i])}" spellcheck="false" /><span class="muted">mm</span></span></label>`).join("")
          + `<button class="btn small${this.pickingAt ? " on" : ""}" data-k="pickat" aria-pressed="${this.pickingAt}">${esc(this.pickingAt ? t("Click a point on the model") : t("Pick on the model"))}</button>`)
          + group(t("Force"), nf("c0", "X", c[0], "N") + nf("c1", "Y", c[1], "N") + nf("c2", "Z", c[2], "N"))
          + group(t("Moment"), mf("r0", "X", m[0]) + mf("r1", "Y", m[1]) + mf("r2", "Z", m[2])
            + `<p class="pm-help muted">${esc(t("The force and the moment act at the point and are spread over the faces, as if the point were joined to them."))}</p>`);
      }
      else body += group(t("Acceleration"), nf("g0", "X", c[0], "m/s²") + nf("g1", "Y", c[1], "m/s²") + nf("g2", "Z", c[2], "m/s²") + `<p class="pm-help muted">${esc(t("Uses the material's density."))}</p>`);
    }
    // keep the caret when the panel is drawn again after a pick (and the focus on a selection box)
    const box = focusedBox(pm);
    const act = document.activeElement as HTMLInputElement | null, keep = act && pm.contains(act) ? (act.dataset.n ?? act.dataset.q ?? act.dataset.k) : null;
    pm.innerHTML = `<div class="pm-head pm-top"><h3>${esc(title)}</h3><span class="pm-okc"><button class="pm-ok" data-k="ok" title="${esc(t("OK (Enter)"))}" aria-label="${esc(t("OK (Enter)"))}">✓</button><button class="pm-cancel" data-k="cancel" title="${esc(t("Cancel (Esc)"))}" aria-label="${esc(t("Cancel (Esc)"))}">✕</button></span></div>${body}`;
    if (keep) pm.querySelector<HTMLElement>(`[data-n="${keep}"], [data-q="${keep}"], [data-k="${keep}"]`)?.focus();
    this.boxClears(pm);
    if (box) refocusBox(pm, box);
  }

  /** × / Delete / right-click menu on the panel's selection boxes (Andrey 2026-12-10, as in the part's feature panels). */
  private boxClears(pm: HTMLElement) {
    const e = this.edit;
    if (!e) return;
    const done = () => { this.renderPanel(); this.drawMarks(); };
    pm.querySelectorAll<HTMLElement>(".pm-box[data-sbox]").forEach(b => {
      const key = b.dataset.sbox!, name = b.closest("fieldset")?.querySelector("legend")?.textContent?.trim();
      if (key === "faces") {
        const d = e.draft as StudyLoad, on = d.on;
        const list: unknown[] = on === "edges" ? d.edges ?? [] : on === "points" ? d.points ?? [] : d.faces;
        const one = on === "edges" ? "Edge {n}" : on === "points" ? "Point {n}" : "Face {n}";
        wireClearBox(b, {
          key, name, filled: list.length > 0,
          clear: () => { d.faces = []; if (d.edges) d.edges = []; if (d.points) d.points = []; done(); },
          items: list.map((_, i) => ({ name: t(one, { n: i + 1 }), remove: () => { list.splice(i, 1); done(); } })),
          pick: () => b.focus(),
        });
      } else {
        const two = this.twoSided(e);
        if (!two) return;
        const k: 1 | 2 = key === "side2" ? 2 : 1, list = k === 1 ? two.faces : two.faces2;
        wireClearBox(b, {
          key, name, filled: list.length > 0,
          clear: () => { list.length = 0; this.connSide = k; done(); },
          items: list.map((_, i) => ({ name: t("Face {n}", { n: i + 1 }), remove: () => { list.splice(i, 1); this.connSide = k; done(); } })),
        });
      }
    });
  }

  private renderLegend() {
    this.renderSummary();
    const el = $("#sim-legend");
    if (this.mode === "flow") {
      if (this.flow.legendSteady()) return;
      const h = this.flow.legendHtml();
      el.hidden = !h; el.innerHTML = h ?? "";
      $("#viewport").classList.remove("sim-probing"); this.hideHover();
      return;
    }
    const tst = this.study();
    if (tst?.kind === "topology" && !this.away() && this.host.doc()) {
      this.topo.sync();
      const h = this.topo.legendHtml();
      el.hidden = !h; el.innerHTML = h ?? "";
      $("#viewport").classList.remove("sim-probing"); this.hideHover();
      return;
    }
    this.topo.clear();
    const r = this.res?.passes.at(-1);
    // a result with no shape at all (loads that do not buckle, no mode in the range) has nothing to draw
    const show = !!r && !!this.saved && !!this.host.doc() && !this.away() && !(r.modes && !r.modes.length);
    el.hidden = !show;
    if (!show) { el.innerHTML = ""; $("#viewport").classList.remove("sim-probing"); this.hideHover(); return; }
    const k = this.plot.kind, sf = isSf(k);
    const [unit, f] = this.plotUnit();
    const modes = r!.modes, mi = this.modeIndex(r);
    const thermal = !!r!.thermal;
    const plots = PLOTS.filter(([id]) => thermal ? THERMAL_PLOTS.includes(id) && (id !== "err" || r!.pass > 1) && (id !== "dmap" || !!this.mapCompare()) : modes ? MODE_PLOTS.includes(id) : !THERMAL_PLOTS.includes(id) || id === "err" ? (id !== "sf" || this.hasYield()) && (id !== "fsf" || this.fatigueReady()) && (id !== "err" || r!.pass > 1) && (id !== "cstate" || !!r!.cstate) && (id !== "peq" || !!r!.peq) : false);
    const ends = sigBetween(this.range[0] * f, this.range[1] * f), top = sf && this.range[1] >= SF_TOP ? `${SF_TOP}+` : ends(this.range[1] * f);
    const buckles = !!modes?.some(m => m.factor != null), shapeName = t(buckles ? "Buckling shape" : "Mode shape");
    const modeSel = modes ? `<label class="ana-row"><span>${esc(shapeName)}</span><select data-k="mode" aria-label="${esc(shapeName)}">${modes.map((m, i) => `<option value="${i}"${i === mi ? " selected" : ""}>${i + 1}: ${m.factor != null ? `× ${sig(m.factor)}` : m.rigid ? esc(t("rigid body")) : `${sig(m.hz)} Hz`}</option>`).join("")}</select></label>` : "";
    el.innerHTML = modeSel + `<div class="ana-head"><select data-k="kind" aria-label="${esc(t("Result"))}">${plots.map(([id, l]) => `<option value="${id}"${id === k ? " selected" : ""}>${esc(t(l))}</option>`).join("")}</select>`
      + `<button class="sim-ib" data-a="close" title="${esc(t("Hide the plot"))}" aria-label="${esc(t("Hide the plot"))}">×</button></div>`
      + this.legendTimeHtml()
      + (k === "cstate" ? `<ul class="sim-ckey" data-v="ckey">${CSTATE_TEXT.map((x, i) => `<li><i style="background:rgb(${CSTATE_RGB[i].map(c => Math.round(255 * c)).join(",")})"></i>${esc(t(x))}</li>`).join("")}<li><i style="background:rgb(179,179,179)"></i>${esc(t("Not in contact"))}</li></ul><p class="sim-note" data-v="cinside">${esc(t("The touching faces lie between the parts: hide one part or cut a section to see them."))}</p>`
        : `<div class="ana-ramp" style="background:${k === "dmap" ? paletteCss("diverging") : RAMP_CSS}${sf ? ";transform:scaleX(-1)" : ""}"></div><div class="ana-scale"><span data-v="min">${ends(this.range[0] * f)}</span><span>${esc(unit)}</span><span data-v="max">${top}</span></div>`)
      + (sf ? `<p class="ana-note">${esc(this.plot.kind === "fsf" ? t("How many times the loads could grow and still last the cycles needed; below 1 the part fails sooner.") : t("Yield strength divided by the von Mises stress; below 1 the material yields."))}</p>` : "")
      + (this.capNote ? `<p class="ana-note" data-v="capnote">${esc(t("Solve again to see the results on the section planes."))}</p>` : "")
      + this.deepNote(r!, k)
      + (k === "err" ? `<p class="ana-note">${esc(t("Where the last pass still changed the solution: the places that would gain most from more accuracy."))}</p>` : "")
      + (thermal ? "" : `<label class="chk"><input type="checkbox" data-k="deformed"${this.plot.deformed ? " checked" : ""} />${esc(t("Deformed shape"))}</label>`)
      + (this.plot.deformed && !thermal ? `<label class="ana-row"><span>${esc(t("Scale"))}</span><input type="text" inputmode="decimal" data-k="scale" value="${this.plot.scale > 0 ? trim(this.plot.scale) : ""}" placeholder="${esc(t("auto"))} ×${sig(this.usedScale)}" aria-label="${esc(t("Deformation scale"))}" /></label>` : "")
      + (modes ? (this.plot.deformed ? `<label class="chk"><input type="checkbox" data-k="animate"${this.animate ? " checked" : ""} />${esc(t("Animate"))}</label><label class="ana-row"><span>${esc(t("Speed"))}</span><select data-k="speed">${[0.25, 0.5, 1, 2, 4].map(x => `<option value="${x}"${x === this.speed ? " selected" : ""}>×${x}</option>`).join("")}</select></label><button class="btn small" data-a="gif" title="${esc(buckles ? t("Save one swing of this buckling shape as an animated GIF of the current view") : t("Save one swing of this mode shape as an animated GIF of the current view"))}">${esc(t("Record GIF"))}</button>` : "") + `<p class="ana-note">${esc(buckles ? t("Buckling shapes have no scale: only the pattern is meaningful.") : t("Mode shapes have no scale: only the pattern of the motion is meaningful."))}</p>` : "")
      + (thermal ? `<label class="chk" title="${esc(t("Arrows on the surface show which way the heat flows; the longest is where the heat flux is highest"))}"><input type="checkbox" data-k="vectors"${this.plot.vectors ? " checked" : ""} />${esc(t("Heat flow arrows"))}</label>` : "")
      + (modes ? "" : `<label class="chk"><input type="checkbox" data-k="marks"${this.plot.marks ? " checked" : ""} />${esc(t("Highest and lowest values"))}</label>`)
      + (modes ? "" : `<label class="chk"><input type="checkbox" data-k="iso"${this.iso.on ? " checked" : ""} />${esc(t("Show only a range of values"))}</label>`
        + (this.iso.on ? `<div class="ana-row"><select data-k="isoside" aria-label="${esc(t("Show only a range of values"))}"><option value="above"${this.iso.below ? "" : " selected"}>${esc(t("At or above"))}</option><option value="below"${this.iso.below ? " selected" : ""}>${esc(t("At or below"))}</option></select><input type="text" inputmode="decimal" data-k="isoval" value="${sig(this.isoValue() * f)}" aria-label="${esc(t("Value"))}" /></div>` : ""))
      + (modes ? "" : `<div class="sim-probebar"><button class="btn small${this.probing ? " on" : ""}" data-a="probe" aria-pressed="${this.probing}" title="${esc(t("Click the plot to read the value at a point"))}">${esc(t("Probe"))}</button>`
      + `<button class="btn small${this.pathing ? " on" : ""}" data-a="path" aria-pressed="${this.pathing}" title="${esc(t("Click two points on the plot: the result is charted along the line between them"))}">${esc(t("Path"))}</button>`
      + (this.probes.length ? `<button class="btn small" data-a="noprobes">${esc(t("Clear probes"))}</button><button class="btn small" data-a="probecsv" title="${esc(t("Save the probes' places and values as a CSV file"))}">${esc(t("Export CSV"))}</button>` : "") + `</div>`);
    if (this.pathing) el.insertAdjacentHTML("beforeend", `<p class="ana-note" data-v="pathhint">${esc(t(this.pathFirst ? "Click the end point of the path." : "Click the start point of the path."))}</p>`);
    if (modes && (this.probing || this.pathing)) { this.probing = false; this.pathing = false; }
    if (!this.probing) this.hideHover();
    if (this.probing !== this.hintWas) { this.hintWas = this.probing; window.dispatchEvent(new Event("sim-probing")); }
    $("#viewport").classList.toggle("sim-probing", this.probing || this.pathing);
  }

  // ---------- events ----------

  private treeClick(e: Event) {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-a]");
    if (!b) return;
    const a = b.dataset.a!, id = b.closest<HTMLElement>("[data-id]")?.dataset.id;
    const st = this.study();
    if (a === "fold") { this.toggleFold(b); return; }
    if (a === "tcsv") { this.exportTransient(); return; }
    if (a === "nlcsv") { this.exportSteps(); return; }
    if (a === "balcsv") { this.exportBalance(); return; }
    if (a === "cmpmap") { void this.pickMap(); return; }
    if (a === "mapclear" && st) { this.maps.delete(st.id); this.mapMemo = null; if (this.plot.kind === "dmap") this.plot.kind = "temp"; this.renderTree(); this.showPlot(); this.renderLegend(); return; }
    if (a === "mapplot") { this.plot.on = true; this.plot.kind = "dmap"; this.iso.value = null; this.showPlot(); this.renderLegend(); return; }
    if (a === "newflow" || a === "newtunnel" || a === "fromthermal") { this.command(a); return; }
    if (st?.kind === "flow" && !this.away() && this.flow.treeClick(a, b)) return;
    if (st?.kind === "topology") {
      if (a === "toposolve") { void this.solve(); return; }
      if (a === "stop") { this.command("stop"); return; }
      if (this.topo.treeClick(a)) return;
    }
    if (a === "back") { if (st) this.setMode(analysisOf(st.kind)); }
    else if (a === "step" && st) {
      const c = b.dataset.c, go = b.dataset.go;
      if (c === "solve") { if (st.kind === "flow") this.flow.command("solve"); else void this.solve(); }
      else if (c === "surround") { const s = $("#sim-tree").querySelector<HTMLElement>('[data-a="surround"]'); this.reveal(s); s?.scrollIntoView({ block: "center" }); s?.focus(); }
      else if (c) this.command(c);
      else if (go) { const s = $("#sim-tree").querySelector<HTMLElement>(`:scope > ${go}`); this.reveal(s?.querySelector(".sim-sec-b") ?? null); s?.scrollIntoView({ block: "start", behavior: "smooth" }); s?.querySelector<HTMLElement>(".sim-fold")?.focus({ preventScroll: true }); }
    }
    else if (a === "todo" && st) {
      const c = b.dataset.c ?? "";
      if (c === "surround") this.host.change(t("Add surroundings"), d => { const s = d.studies?.find(x => x.id === st.id); if (s && !hasSurroundings(s)) addSurroundings(s, 0.9, t); });
      else this.command(c);
    }
    else if (a === "new") this.command("new");
    else if (a === "newmodal") this.command("newmodal");
    else if (a === "newbuckling") this.command("newbuckling");
    else if (a === "newtopology") this.command("newtopology");
    else if (a === "newthermal") this.command("newthermal");
    else if (a === "mode") {
      this.modeSel = Number(b.dataset.mode);
      this.plot.on = true;
      this.showPlot();
      this.renderAll();
    }
    else if (a === "case") this.pickCase(Number(b.dataset.case));
    else if (a === "surround" && st) {
      this.host.change(t("Add surroundings"), d => { const s = d.studies?.find(x => x.id === st.id); if (s && !hasSurroundings(s)) addSurroundings(s, 0.9, t); });
    }
    else if (a === "addcase" && st) {
      this.host.change(t("Add load case"), d => { const s = d.studies?.find(x => x.id === st.id); if (s && (s.cases?.length ?? 0) < MAX_CASES) (s.cases ??= []).push(newCase(s)); });
    }
    else if (a === "rmcase" && st) {
      const cid = b.closest<HTMLElement>("[data-c]")?.dataset.c;
      this.host.change(t("Delete load case"), d => { const s = d.studies?.find(x => x.id === st.id); if (s?.cases) { s.cases = s.cases.filter(c => c.id !== cid); if (!s.cases.length) delete s.cases; } });
    }
    else if (a === "mat") void this.pickMat();
    else if (a === "pbed") { this.pickingBed = !this.pickingBed; this.renderTree(); }
    else if (a === "pshow") this.togglePrintShow();
    else if (a === "solve") void this.solve();
    else if (a === "report") void this.report();
    else if (a === "probecsv") this.exportProbes();
    else if (a === "gif") void this.recordGif().then(b => { if (b) toast(t("GIF saved"), "success"); });
    else if (a === "pathcsv") this.exportPath();
    else if (a === "rmpath") this.setPath(t("Remove path"), null);
    else if (a === "rmprobe") { const i = Number(b.dataset.i); this.setProbes(t("Remove probe"), l => l.filter((_p, k) => k !== i)); this.renderAll(); }
    else if (a === "findlinks") void this.findLinks();
    else if (a === "compmat") void this.pickCompMat(b.dataset.c ?? "");
    else if (a === "smat") void this.pickStudyMat(b.dataset.b ?? "");
    else if (a === "tmat") void this.pickMat();
    else if (a === "matelink") {
      const st = this.study(), la = b.dataset.la ?? "", lb = b.dataset.lb ?? "";
      if (st && la && lb) this.host.change(t("Connection type"), d => {
        const s2 = d.studies?.find(x => x.id === st.id);
        if (!s2) return;
        const rest = (s2.links ?? []).filter(l => !((l.a === la && l.b === lb) || (l.a === lb && l.b === la)));
        rest.push({ a: la, b: lb, type: "sliding" });
        s2.links = rest;
      });
    }
    else if (a === "comprigid") this.toggleRigid(b.dataset.c ?? "");
    else if (a === "bgerber") this.pickGerber(b.dataset.c ?? "");
    else if (a === "bgerberclear") void this.readGerber(b.dataset.c ?? "", null);
    else if (a === "ktab") { const k = b.dataset.b ?? ""; this.ktOpen = this.ktOpen === k ? null : k; this.renderTree(); if (this.ktOpen != null) ($("#sim-tree").querySelector(`textarea[data-k="ktab"]`) as HTMLTextAreaElement | null)?.focus(); }
    else if (a === "ktclear") this.setKt(b.dataset.b ?? "", null);
    else if (a === "k3") { const k = b.dataset.b ?? ""; this.k3Open = this.k3Open === k ? null : k; this.renderTree(); if (this.k3Open != null) ($("#sim-tree").querySelector(`input[data-k="k3x"]`) as HTMLInputElement | null)?.focus(); }
    else if (a === "k3clear") this.setK3(b.dataset.b ?? "", null);
    else if (a === "link") {
      if ((e.target as HTMLElement).closest("select")) return;
      const k = b.dataset.link ?? "";
      this.linkSel = this.linkSel === k ? "" : k;
      this.renderTree();
      this.drawMarks();
    }
    else if (a === "rcomp") this.pickComp(Number(b.dataset.rcomp));
    else if (a === "partopen") {
      const k = b.dataset.part ?? "", table = b.closest("table")?.className ?? "";
      if (!this.openParts.delete(k)) this.openParts.add(k);
      this.renderAll();
      ($("#sim-tree").querySelector(`table[class="${CSS.escape(table)}"] tr[data-a=partopen][data-part="${CSS.escape(k)}"]`) as HTMLElement | null)?.focus();
    }
    else if (a === "rcompall") this.pickComp(this.compSel);
    else if (a === "hot") {
      const i = Number(b.dataset.hot);
      this.hotSel = this.hotSel === i ? -1 : i;
      if (this.plot.kind !== "vm" || !this.plot.on) { this.plot.kind = "vm"; this.plot.on = true; this.showPlot(); }
      else this.drawProbes();
      this.renderAll();
    }
    else if (a === "thot" || a === "fcorner") {
      const want: PlotKind = a === "fcorner" ? "flux" : this.plot.kind === "rise" ? "rise" : "temp";
      if (a === "thot") { const i = Number(b.dataset.thot); this.thotSel = this.thotSel === i ? -1 : i; }
      if (this.plot.kind !== want || !this.plot.on) { this.plot.kind = want; this.plot.on = true; this.showPlot(); }
      else this.drawProbes();
      this.renderAll();
    }
    else if (a === "thotcsv") {
      const th = this.thermalHot();
      if (th) download(new Blob([thermalHotCsv(th.temps, th.corners)], { type: "text/csv" }), `${this.fileBase()}-hottest-points.csv`);
    }
    else if (a === "stop") this.client.cancel();
    else if (a === "edit" && id) this.editItem(id);
    else if (a === "del" && id && st) {
      if (this.edit?.draft.id === id) this.edit = null;
      this.host.change(t("Delete {name}", { name: this.nameOf(id) }), d => {
        const s = d.studies?.find(x => x.id === st.id);
        if (!s) return;
        s.supports = s.supports.filter(x => x.id !== id);
        s.loads = s.loads.filter(x => x.id !== id);
        if (s.refine) { s.refine = s.refine.filter(x => x.id !== id); if (!s.refine.length) delete s.refine; }
        if (s.welds) { s.welds = s.welds.filter(x => x.id !== id); if (!s.welds.length) delete s.welds; }
        if (s.connectors) { s.connectors = s.connectors.filter(x => x.id !== id); if (!s.connectors.length) delete s.connectors; }
        if (s.masses) { s.masses = s.masses.filter(x => x.id !== id); if (!s.masses.length) delete s.masses; }
        if (s.suppressed) s.suppressed = s.suppressed.filter(x => x !== id);
        for (const c of s.cases ?? []) c.off = c.off.filter(x => x !== id);
      });
    } else if (a === "toggle" && id && st) {
      this.host.change(t("Suppress"), d => {
        const s = d.studies?.find(x => x.id === st.id);
        if (!s) return;
        const set = new Set(s.suppressed ?? []);
        if (set.has(id)) set.delete(id); else set.add(id);
        if (set.size) s.suppressed = [...set]; else delete s.suppressed;
      });
    } else if (a === "renstudy" && st) {
      this.renaming = !this.renaming;
      this.renderTree();
      const box = document.querySelector<HTMLInputElement>('#sim-tree [data-k="sname"]');
      if (box) { box.focus(); box.select(); }
      return;
    } else if (a === "hotcsv") { this.exportHot(); return; }
    else if (a === "stl") { this.exportStl(); return; }
    else if (a === "tpkg") { void this.exportPackage(); return; }
    else if (a === "dupstudy" && st) {
      const list = this.host.doc()?.studies ?? [], blank = this.blankStudy(this.host.doc()!, st.kind === "modal" ? "modal" : st.kind === "buckling" ? "buckling" : "static");
      let k = 2;
      while (list.some(x => x.name === `${st.name} (${k})`)) k++;
      const copy: Study = { ...(JSON.parse(JSON.stringify(st)) as Study), id: blank.id, name: `${st.name} (${k})` };
      // the copy has the same set-up, so the results it was made from are its own until something changes
      const docId = this.host.doc()?.id, had = docId ? this.files.get(docId)?.get(st.id) : undefined;
      const keep = this.res && !this.running && !this.stale() ? this.res : null, plotOn = this.plot.on;
      this.client.cancel();
      this.edit = null; this.res = null; this.error = null; this.probes = []; this.probeKey = ""; this.probing = false;
      this.clearPlot();
      this.setActive(copy.id);
      if (keep) this.res = { ...keep, study: copy.id };
      this.host.change(t("Duplicate study"), d => { (d.studies ??= []).push(copy); });
      if (keep && docId && had) this.remember(docId, copy, had.key, had.data as Kept);
      if (st.kind === "flow") { this.flow.copyResults(st.id, copy.id); this.flow.changed(); this.renderAll(); }
      if (st.kind === "topology") { this.topo.copyResults(st.id, copy.id); this.topo.sync(); this.renderAll(); }
      if (keep && this.res) { this.plot.on = plotOn; if (plotOn) this.showPlot(); this.renderAll(); }
    } else if (a === "delresults" && st) { this.deleteResults(st); return; }
    else if (a === "storeset") { this.host.openSettings?.(); return; }
    else if (a === "delstudy" && st) {
      this.client.cancel();
      this.edit = null; this.res = null; this.error = null; this.probes = []; this.probeKey = ""; this.probing = false;
      this.clearPlot();
      this.host.change(t("Delete study"), d => { d.studies = (d.studies ?? []).filter(x => x.id !== st.id); if (!d.studies.length) delete d.studies; });
      this.activeId = null;
    }
  }

  private treeChange(el: HTMLInputElement) {
    const st = this.study();
    if (!st) return;
    if (el.dataset.k !== "study" && el.dataset.k !== "sname" && st.kind === "flow" && this.flow.treeChange(el)) return;
    if (st.kind === "topology" && this.topo.treeChange(el)) return;
    if (el.dataset.k === "study") { this.setActive(el.value); this.edit = null; this.changed(); }
    else if (el.dataset.k === "boardpick") this.pickBoard(el.value);
    else if (el.dataset.k === "sname") {
      const st0 = this.study(), name = el.value.trim();
      this.renaming = false;
      if (st0 && name && name !== st0.name) this.host.change(t("Rename study"), d => { const x = d.studies?.find(y => y.id === st0.id); if (x) x.name = name; });
      else this.renderTree();
    }
    else if (el.dataset.k && /^fat(|load|r|curve|cat|table|mean|kf|cycles)$/.test(el.dataset.k)) this.fatigueChange(el);
    else if (el.dataset.k === "print") { if (!el.checked) { this.pickingBed = false; this.printShow = false; } this.setPrint(t("3D printed"), el.checked ? () => {} : null); }
    else if (el.dataset.k && /^p(infill|pattern|per|width|top|bot|up)$/.test(el.dataset.k)) {
      const k = el.dataset.k, v = Number(el.value);
      if (k !== "ppattern" && k !== "pup" && !(isFinite(v) && el.value.trim() !== "" && v >= Number(el.min) && v <= Number(el.max))) { el.setAttribute("aria-invalid", "true"); toast(t("Type a number from {a} to {b}.", { a: el.min, b: el.max }), "warn"); return; }
      el.removeAttribute("aria-invalid");
      const label = { pinfill: "Infill", ppattern: "Infill pattern", pper: "Walls", pwidth: "Line width", ptop: "Top layers", pbot: "Bottom layers", pup: "Up on the bed" }[k]!;
      if (k === "pup" && el.value === "bed") { this.pickingBed = true; this.renderTree(); return; }
      this.setPrint(t(label), p => {
        if (k === "pinfill") p.infill = v; else if (k === "ppattern") p.pattern = el.value as PrintSettings["pattern"]; else if (k === "pper") p.perimeters = v;
        else if (k === "pwidth") p.width = v; else if (k === "ptop") p.top = v; else if (k === "pbot") p.bottom = v;
        else { const u = UPS.find(([n]) => n === el.value)?.[1]; if (u) { p.up = [...u]; delete p.bed; } }
      });
    }
    else if (el.dataset.k === "passes") this.host.change(t("Passes"), d => { const s = d.studies?.find(x => x.id === st.id); if (s) s.settings.passes = Number(el.value) || 3; });
    else if (el.dataset.k === "modes") {
      const v = Math.round(Number(el.value));
      const top = st.kind === "buckling" ? MAX_BUCKLES : MAX_MODES;
      if (!(v >= 1 && v <= top)) { el.value = String(st.settings.modes ?? (st.kind === "buckling" ? DEFAULT_BUCKLES : DEFAULT_MODES)); return; }
      this.host.change(t(st.kind === "buckling" ? "Shapes" : "Modes"), d => { const s = d.studies?.find(x => x.id === st.id); if (s) s.settings.modes = v; });
    }
    else if (el.dataset.k === "transient") {
      this.host.change(t(el.checked ? "Transient study" : "Steady study"), d => { const x = d.studies?.find(y => y.id === st.id); if (!x) return; if (el.checked) x.settings.transient = { end: 3600, out: 60 }; else delete x.settings.transient; });
    }
    else if (el.dataset.k === "tend" || el.dataset.k === "tout" || el.dataset.k === "tstart") {
      const v = Number(el.value), k = el.dataset.k, tr = st.settings.transient;
      if (!tr) return;
      if (k === "tstart" ? el.value.trim() !== "" && (!Number.isFinite(v) || v < -273.15) : !(v > 0)) { el.value = k === "tend" ? sig(tr.end) : k === "tout" ? sig(tr.out) : tr.t0 != null ? sig(tr.t0) : ""; return; }
      this.host.change(t(k === "tend" ? "End time" : k === "tout" ? "Results every" : "Start temperature"), d => {
        const x = d.studies?.find(y => y.id === st.id)?.settings.transient;
        if (!x) return;
        if (k === "tend") x.end = v; else if (k === "tout") x.out = v; else if (el.value.trim() === "") delete x.t0; else x.t0 = v;
      });
    }
    else if (el.dataset.k === "tcomp") {
      const all = this.compSeries(), on = this.compsShown(all), d = Number(el.dataset.d);
      if (el.checked) on.add(d); else on.delete(d);
      this.tcompSel = { key: this.res?.key ?? "", ds: all.filter(c => on.has(c.d)).map(c => c.d) };
      this.renderTree();
    }
    else if (el.dataset.k === "reach") {
      const v = Number(el.value);
      this.reach = el.value.trim() && Number.isFinite(v) ? v : null;
      this.renderTree();
    }
    else if (el.dataset.k === "k3x" || el.dataset.k === "k3y" || el.dataset.k === "k3z") {
      const key = el.dataset.b ?? "", box = el.closest(".sim-k3");
      const vals = ["x", "y", "z"].map(a => (box?.querySelector(`input[data-k="k3${a}"]`) as HTMLInputElement | null)?.value.trim() ?? "");
      if (vals.every(v => !v)) { this.setK3(key, null); return; }
      const k = vals.map(Number);
      if (!k.every(v => Number.isFinite(v) && v > 0)) { toast(t("Type a conductivity above 0 W/(m·K) along each axis."), "warn"); return; }
      this.setK3(key, k as [number, number, number]);
    }
    else if (el.dataset.k === "ktab") {
      const key = el.dataset.b ?? "", text = el.value.trim();
      if (!text) { this.setKt(key, null); return; }
      const rows = parseKTable(text);
      if (!rows) { toast(t("Type one row per line: a temperature in °C and a conductivity in W/(m·K) above 0, the temperatures rising."), "warn"); return; }
      this.setKt(key, rows);
    }
    else if (el.dataset.k === "ambient") {
      const v = Number(el.value);
      if (!el.value.trim() || !Number.isFinite(v) || v < -273.15) { el.value = sig(st.settings.ambient ?? DEFAULT_AMBIENT); return; }
      this.host.change(t("Ambient temperature"), d => { const x = d.studies?.find(y => y.id === st.id); if (x) x.settings.ambient = v; });
    }
    else if (el.dataset.k === "enclosure") {
      const v = el.value as Enclosure, pre = ENCLOSURES.find(x => x.id === v);
      this.host.change(t("Enclosure"), d => {
        const x = d.studies?.find(y => y.id === st.id);
        if (!x) return;
        if (v === "custom") { x.settings.factor = enclosureFactor(x.settings); x.settings.enclosure = "custom"; }
        else { x.settings.enclosure = v; delete x.settings.factor; if (pre) x.settings.ambient = pre.ambient; }
      });
    }
    else if (el.dataset.k === "efactor") {
      const v = Number(el.value);
      if (!(v > 0 && v <= 1)) { el.value = sig(enclosureFactor(st.settings)); return; }
      this.host.change(t("Convection factor"), d => { const x = d.studies?.find(y => y.id === st.id); if (x) x.settings.factor = v; });
    }
    else if (el.dataset.k === "down") {
      const v = DOWNS.find(([l]) => l === el.value)?.[1];
      if (v) this.host.change(t("Down"), d => { const x = d.studies?.find(y => y.id === st.id); if (x) x.settings.down = [...v]; });
    }
    else if (el.dataset.k === "cumul") { this.cumul = el.checked; this.renderTree(); }
    else if (el.dataset.k === "bolton") {
      const on = el.checked;
      this.setBolt(el.dataset.c ?? "", on ? t("Analyse as a bolt") : t("Analyse as a solid"), b => { if (on) delete b.off; else b.off = true; });
    } else if (el.dataset.k === "boltcls") {
      const v = el.value;
      if (v) this.setBolt(el.dataset.c ?? "", t("Property class"), b => { b.cls = v; });
    } else if (el.dataset.k === "boltpre" || el.dataset.k === "boltby") {
      const row = el.closest(".sim-boltset"), inp = row?.querySelector<HTMLInputElement>("[data-k=boltpre]"), by = row?.querySelector<HTMLSelectElement>("[data-k=boltby]");
      const v = inp && inp.value.trim() ? num(inp.value) : 0, tq = by?.value === "nm";
      if (v == null || v < 0) { toast(t("Type the preload as a number."), "warn"); this.renderTree(); return; }
      if (el.dataset.c === "*" && el.dataset.k === "boltby" && !v) return;
      this.setBolt(el.dataset.c ?? "", t("Bolt preload"), b => { if (v > 0) { b.preload = tq ? v * 1000 : v; if (tq) b.torque = true; else delete b.torque; } else delete b.preload; });
    }
    else if (el.dataset.k === "blayers" || el.dataset.k === "bcopper" || el.dataset.k === "bcover") {
      const k = el.dataset.k, v = num(el.value);
      const ok = v != null && (k === "blayers" ? Number.isInteger(v) && v >= 1 && v <= 32 : k === "bcopper" ? v > 0 && v <= 500 : v >= 0 && v <= 100);
      if (!ok) { toast(k === "blayers" ? t("Type the copper layers as a whole number from 1 to 32.") : k === "bcopper" ? t("Type the copper thickness in µm, up to 500.") : t("Type the copper coverage as a percentage from 0 to 100."), "warn"); this.renderTree(); return; }
      this.setBoard(el.dataset.c ?? "", k === "blayers" ? "layers" : k === "bcopper" ? "copper" : "cover", k === "bcover" ? v! / 100 : v!);
    }
    else if (el.dataset.k === "compon") {
      const id = el.dataset.c ?? "", on = el.checked;
      if (!on && this.host.comps().filter(c => !offComps(st).has(c.id)).length <= 1) { el.checked = true; toast(t("A study needs at least one component."), "warn"); return; }
      this.host.change(on ? t("Include component") : t("Leave component out"), d => {
        const s = d.studies?.find(x => x.id === st.id);
        if (!s) return;
        const c = { ...(s.comps?.[id] ?? {}) };
        if (on) delete c.off; else c.off = true;
        this.setComp(s, id, c);
      });
    }
    else if (el.dataset.k === "gap") {
      const v = Math.max(0, Number(el.value) / UNITS[units.current].f);
      if (!Number.isFinite(v)) return;
      this.host.change(t("Gap tolerance"), d => { const s2 = d.studies?.find(x => x.id === st.id); if (s2) { if (Math.abs(v - DEFAULT_GAP) < 1e-12) delete s2.settings.gap; else s2.settings.gap = v; } });
    } else if (el.dataset.k === "airspan") {
      const v = Math.max(0, Number(el.value) / UNITS[units.current].f);
      if (!Number.isFinite(v)) return;
      this.host.change(t("Air conducts across"), d => { const s2 = d.studies?.find(x => x.id === st.id); if (s2) { if (Math.abs(v - DEFAULT_AIR_SPAN) < 1e-12) delete s2.settings.airSpan; else s2.settings.airSpan = v; } });
    } else if (el.dataset.k === "cfilter" || el.dataset.k === "tfilter") {
      if (el.dataset.k === "cfilter") this.linkFilter.comp = el.value; else this.linkFilter.type = el.value;
      this.renderTree();
    } else if (el.dataset.k === "linkall") {
      const v = el.value, pairs = [...document.querySelectorAll<HTMLSelectElement>("#sim-tree select[data-k=link]")].map(s => [s.dataset.a!, s.dataset.b!]);
      if (!v || !pairs.length) return;
      this.host.change(t("Connection type"), d => {
        const s2 = d.studies?.find(x => x.id === st.id);
        if (!s2) return;
        const rest = (s2.links ?? []).filter(l => !pairs.some(([a, b]) => (l.a === a && l.b === b) || (l.a === b && l.b === a)));
        if (v === "sliding" || v === "none") for (const [a, b] of pairs) rest.push({ a, b, type: v });
        else if (v === "contact") for (const [a, b] of pairs) rest.push({ a, b, type: v, mu: DEFAULT_MU });
        else if (v === "adhesive") for (const [a, b] of pairs) rest.push((s2.links ?? []).find(l => l.type === "adhesive" && ((l.a === a && l.b === b) || (l.a === b && l.b === a))) ?? { a, b, type: v, ...DEFAULT_GLUE });
        if (rest.length) s2.links = rest; else delete s2.links;
      });
    } else if (el.dataset.k === "link") {
      const a = el.dataset.a!, b = el.dataset.b!, v = el.value;
      this.host.change(t("Connection type"), d => {
        const s2 = d.studies?.find(x => x.id === st.id);
        if (!s2) return;
        const rest = (s2.links ?? []).filter(l => !((l.a === a && l.b === b) || (l.a === b && l.b === a)));
        if (v === "sliding" || v === "none") rest.push({ a, b, type: v });
        else if (v === "contact") rest.push({ a, b, type: v, mu: DEFAULT_MU });
        else if (v === "adhesive") rest.push({ a, b, type: v, ...DEFAULT_GLUE });
        if (rest.length) s2.links = rest; else delete s2.links;
      });
    } else if (el.dataset.k === "cmu") {
      const a = el.dataset.a!, b = el.dataset.b!, v = Number(el.value);
      const ok = el.value.trim() !== "" && v >= 0 && v < 10;
      el.setAttribute("aria-invalid", String(!ok));
      if (!ok) { const n = el.closest("td")?.querySelector<HTMLElement>("[data-v=cmunote]"); if (n) n.textContent = t("Type a friction from 0 to below 10."); return; }
      this.host.change(t("Friction"), d => {
        const l = d.studies?.find(x => x.id === st.id)?.links?.find(l => l.type === "contact" && ((l.a === a && l.b === b) || (l.a === b && l.b === a)));
        if (l) { if (v > 0) l.mu = v; else delete l.mu; }
      });
    } else if (el.dataset.k === "tlink") {
      const a = el.dataset.a!, b = el.dataset.b!, v = el.value;
      this.host.change(t("Contact type"), d => {
        const s2 = d.studies?.find(x => x.id === st.id);
        if (!s2) return;
        const rest = (s2.links ?? []).filter(l => !((l.a === a && l.b === b) || (l.a === b && l.b === a)));
        // a bolted pair is a bolted joint unless told otherwise: Perfect is then kept as a type of its own
        const bt = this.boltedPairs(this.freshBolts(st)?.list).has(pairKey(compOf(a), compOf(b)));
        if (v === "none") rest.push({ a, b, type: v });
        else if (v === "pad") rest.push({ a, b, type: v, ...DEFAULT_PAD });
        else if (v === "resist") rest.push({ a, b, type: v, h: DEFAULT_TCC });
        else if (v === "air") rest.push({ a, b, type: v, t: this.pairGap(st, a, b) });
        else if (v === "perfect" && bt) rest.push({ a, b, type: v });
        else if (v === "bolted" && !bt) rest.push({ a, b, type: v, h: BOLTED_TCC });
        if (rest.length) s2.links = rest; else delete s2.links;
      });
    } else if (el.dataset.k === "padlib") {
      const a = el.dataset.a!, b = el.dataset.b!, p = PAD_LIBRARY[Number(el.value)];
      if (el.value === "" || !p) return;
      this.host.change(t("Pad material"), d => {
        const l = d.studies?.find(x => x.id === st.id)?.links?.find(l => l.type === "pad" && ((l.a === a && l.b === b) || (l.a === b && l.b === a)));
        if (l) { l.t = p.t; l.k = p.k; }
      });
    } else if (el.dataset.k === "airt") {
      const a = el.dataset.a!, b = el.dataset.b!, v = Number(el.value);
      el.setAttribute("aria-invalid", String(!(v > 0)));
      if (!(v > 0)) return;
      this.host.change(t("Air layer"), d => {
        const l = d.studies?.find(x => x.id === st.id)?.links?.find(l => l.type === "air" && ((l.a === a && l.b === b) || (l.a === b && l.b === a)));
        if (l) l.t = v;
      });
    } else if (el.dataset.k === "padt" || el.dataset.k === "padk" || el.dataset.k === "tcch") {
      const a = el.dataset.a!, b = el.dataset.b!, v = Number(el.value), k = el.dataset.k;
      el.setAttribute("aria-invalid", String(!(v > 0)));
      if (!(v > 0)) return;
      this.host.change(t(k === "padt" ? "Pad thickness" : k === "padk" ? "Pad conductivity" : "Contact conductance"), d => {
        const s2 = d.studies?.find(x => x.id === st.id);
        const l = s2?.links?.find(l => (l.type === "pad" || l.type === "resist" || l.type === "bolted") && ((l.a === a && l.b === b) || (l.a === b && l.b === a)));
        if (l) { if (k === "padt") l.t = v; else if (k === "padk") l.k = v; else l.h = v; }
        // a bolted joint by default gets its typed conductance as a link of its own
        else if (s2 && k === "tcch") (s2.links ??= []).push({ a, b, type: "bolted", h: v });
      });
    } else if (el.dataset.k === "gluet" || el.dataset.k === "gluee") {
      const a = el.dataset.a!, b = el.dataset.b!, v = Number(el.value), thick = el.dataset.k === "gluet";
      el.setAttribute("aria-invalid", String(!(v > 0)));
      if (!(v > 0)) return;
      this.host.change(t(thick ? "Adhesive thickness" : "Adhesive modulus"), d => {
        const l = d.studies?.find(x => x.id === st.id)?.links?.find(l => l.type === "adhesive" && ((l.a === a && l.b === b) || (l.a === b && l.b === a)));
        if (l) { if (thick) l.t = v; else l.E = v; }
      });
    }
    else if (el.dataset.k === "plastic") this.host.change(t("Plasticity"), d => { const s = d.studies?.find(x => x.id === st.id); if (s) { if (el.checked) s.settings.plastic = true; else delete s.settings.plastic; } });
    else if (el.dataset.k === "etan") {
      const v = Number(el.value);
      const bad = !(v >= 0) || el.value.trim() === "";
      el.setAttribute("aria-invalid", String(bad));
      el.closest(".sim-tree, #sim-tree")?.querySelector('[data-v="etanbad"]')?.remove();
      if (bad) {
        el.setAttribute("aria-describedby", "sim-etan-bad sim-etan-help");
        el.closest("label")?.insertAdjacentHTML("afterend", `<p class="sim-fbad" id="sim-etan-bad" data-v="etanbad" role="alert">${esc(t("Type a slope of 0 MPa or more."))}</p>`);
        return;
      }
      this.host.change(t("Slope past yield"), d => { const s = d.studies?.find(x => x.id === st.id); if (s) { if (v > 0) s.settings.tangent = v; else delete s.settings.tangent; } });
    }
    else if (el.dataset.k === "large") this.host.change(t("Large deflection"), d => { const s = d.studies?.find(x => x.id === st.id); if (s) { if (el.checked) s.settings.large = true; else delete s.settings.large; } });
    else if (el.dataset.k === "relief") this.host.change(t("Inertia relief"), d => { const s = d.studies?.find(x => x.id === st.id); if (s) { if (el.checked) s.settings.relief = true; else delete s.settings.relief; } });
    else if (el.dataset.k === "case") this.pickCase(Number(el.value));
    else if (el.dataset.k === "cmp") { const s = this.study(); if (s) { this.cmpSel[s.id] = el.value; this.renderTree(); } }
    else if (el.dataset.k === "cname" || el.dataset.k === "cload") {
      const cid = el.closest<HTMLElement>("[data-c]")?.dataset.c, cur = st.cases?.find(c => c.id === cid), lid = el.dataset.l ?? "";
      if (!cur) return;
      const name = el.value.trim();
      if (el.dataset.k === "cname" && (!name || name === cur.name)) { el.value = cur.name; return; }
      this.host.change(el.dataset.k === "cname" ? t("Rename load case") : t("Loads of a load case"), d => {
        const c = d.studies?.find(x => x.id === st.id)?.cases?.find(x => x.id === cid);
        if (!c) return;
        if (el.dataset.k === "cname") c.name = name;
        else c.off = el.checked ? c.off.filter(x => x !== lid) : [...new Set([...c.off, lid])];
      });
    }
    else if (el.dataset.k === "find") {
      const on = el.value === "range";
      if (on === !!st.settings.range) return;
      this.host.change(t("Modes"), d => { const s = d.studies?.find(x => x.id === st.id); if (s) { if (on) s.settings.range = { from: 0, to: 1000 }; else delete s.settings.range; } });
    }
    else if (el.dataset.k === "rfrom" || el.dataset.k === "rto") {
      const r = st.settings.range, v = Number(el.value), from = el.dataset.k === "rfrom";
      if (!r) return;
      if (!el.value.trim() || !(v >= 0) || (from ? v >= r.to : v <= r.from)) { el.value = sig(from ? r.from : r.to); toast(t("The range must run from a lower to a higher frequency."), "warn"); return; }
      this.host.change(t("Frequency range"), d => { const s = d.studies?.find(x => x.id === st.id); if (s?.settings.range) { if (from) s.settings.range.from = v; else s.settings.range.to = v; } });
    }
    else if (el.dataset.k === "auto") this.host.change(t("Solve on change"), d => { const s = d.studies?.find(x => x.id === st.id); if (s) { if (el.checked) s.auto = true; else delete s.auto; } });
    else if (el.dataset.k === "excite") {
      const v = el.value.trim();
      if (v && parseExcitation(v) == null) { el.setAttribute("aria-invalid", "true"); toast(t("Type a frequency such as 50 Hz or 3000 rpm."), "warn"); return; }
      this.host.change(t("Excitation"), d => { const s = d.studies?.find(x => x.id === st.id); if (s) { if (v) s.excite = v; else delete s.excite; } });
    }
    else if (el.dataset.k === "tol") {
      const v = Number(el.value);
      if (!(v >= 0 && v <= 20) || el.value.trim() === "") { el.value = sig(st.settings.energyTol); return; }
      this.host.change(st.kind === "buckling" ? t("Stop at load factor change") : st.kind === "modal" ? t("Stop at frequency change") : t("Stop at energy change"), d => { const s = d.studies?.find(x => x.id === st.id); if (s) s.settings.energyTol = v; });
    }
  }

  private panelClick(e: Event) {
    const k = (e.target as HTMLElement).closest<HTMLElement>("button[data-k]")?.dataset.k;
    if (!this.edit && this.flow.editing) { this.flow.panelClick(k); return; }
    const side = (e.target as HTMLElement).closest<HTMLElement>("[data-side]")?.dataset.side;
    if (side && this.edit && this.twoSided(this.edit)) { this.connSide = side === "2" ? 2 : 1; this.renderPanel(); this.drawMarks(); return; }
    if (k === "ok") this.ok();
    else if (k === "cancel") this.cancel();
    else if (k === "pickat" && this.edit) { this.pickingAt = !this.pickingAt; this.renderPanel(); }
    else if (k === "clear" && this.edit) {
      const d = this.edit.draft as StudyLoad;
      d.faces = [];
      if (d.edges) d.edges = [];
      if (d.points) d.points = [];
      this.renderPanel(); this.drawMarks();
    }
  }

  private panelChange(el: HTMLInputElement) {
    const e = this.edit;
    if (!e && this.flow.editing) { this.flow.panelChange(el); return; }
    if (!e) return;
    const d = e.draft as unknown as Omit<StudySupport, "type"> & Omit<StudyLoad, "type">, k = el.dataset.k, nk = el.dataset.n;
    if (k === "name") d.name = el.value.trim() || d.name;
    else if (k === "axialFree") d.axialFree = el.checked || undefined;
    else if (k === "normal") d.normal = el.checked;
    else if (k === "on") {
      const l = e.draft as StudyLoad, v = el.value as "" | "edges" | "points";
      l.faces = []; delete l.edges; delete l.points;
      if (v) { l.on = v; if (e.kind === "load") l.normal = false; if (v === "edges") l.edges = []; else l.points = []; } else delete l.on;
    }
    else if (k === "flip") d.flip = el.checked || undefined;
    else if (k === "body") { const l = e.draft as StudyLoad; l.body = el.checked || undefined; if (l.body && !this.host.asm()) l.faces = []; }
    else if (k === "each") { const l = e.draft as StudyLoad; l.each = el.checked || undefined; }
    else if (k === "all") { const sp = e.draft as StudySupport; sp.all = el.checked || undefined; if (sp.all) { sp.faces = []; delete sp.rth; } }
    else if (k === "pkon") { const x = (e.draft as StudyLoad).parts?.[Number(el.dataset.i)]; if (x) x.off = el.checked ? undefined : true; }
    else if (k === "profile") {
      const l = e.draft as StudyLoad;
      if (el.value === "step") l.profile = { kind: "step", at: 60 };
      else if (el.value === "duty") l.profile = { kind: "duty", on: 30, period: 60 };
      else if (el.value === "table") l.profile = { kind: "table", pts: [[0, 0], [60, 1], [600, 1], [660, 0]] };
      else if (el.value === "expr") l.profile = { kind: "expr", f: "0.5 + 0.5*sin(2*pi*t/60)" };
      else delete l.profile;
    }
    else if (k === "pexpr") {
      const l = e.draft as StudyLoad, bad = exprIssue(el.value);
      el.setAttribute("aria-invalid", String(!!bad));
      if (bad) { toast(`${t("The expression cannot be read")}: ${t(bad.key, bad.params)}`, "warn"); return; }
      if (l.profile?.kind !== "expr") return;
      l.profile = { kind: "expr", f: el.value.trim() };
      this.renderTree();
      return;
    }
    else if (k === "ptable") {
      const l = e.draft as StudyLoad, pts = parseProfile(el.value), bad = !pts;
      el.setAttribute("aria-invalid", String(bad));
      const note = el.closest(".pm-field")?.nextElementSibling as HTMLElement | null;
      if (note?.dataset.v === "ptablebad") note.hidden = !bad;
      if (bad) { toast(t(TABLE_BAD), "warn"); return; }
      if (l.profile?.kind !== "table") return;
      l.profile = { kind: "table", pts: pts! };
      this.renderTree();
      return;
    }
    else if (k === "cmode") {
      const sp = e.draft as StudySupport;
      if (el.value === "temp") { delete sp.rth; sp.temp ??= (this.study()?.settings.ambient ?? DEFAULT_AMBIENT) + 15; }
      else sp.rth ??= DEFAULT_CHASSIS_RTH;
    }
    else if (k === "film") {
      const sp = e.draft as StudySupport;
      delete sp.forced; delete sp.flow;
      if (el.value === "flow") { const f = this.flow.filmStudies()[0]; if (f) sp.flow = f.id; delete sp.rth; delete sp.natural; }
      else if (el.value === "nat") { sp.natural = true; delete sp.rth; }
      else if (el.value === "fan") { sp.forced = { ...DEFAULT_FORCED, dir: [...DEFAULT_FORCED.dir] }; delete sp.rth; delete sp.natural; }
      else if (el.value === "rth") { sp.rth ??= 10; delete sp.natural; }
      else { delete sp.rth; delete sp.natural; if (el.value) sp.h = Number(el.value); }
    }
    else if (k === "fflow") { const sp = e.draft as StudySupport; if (el.value) sp.flow = el.value; }
    else if (k === "flow") { const f = (e.draft as StudySupport).forced, d = FLOWS.find(x => x[0] === el.value); if (f && d) f.dir = [...d[1]]; }
    else if (k === "fanon") { const f = (e.draft as StudySupport).forced; if (f) { if (el.checked) f.fan = { q: 50, a: Math.round(50 / 3600 / Math.max(0.1, f.speed) * 1e4) }; else { if (f.fan) f.speed = fanSpeed(f.fan.q, f.fan.a) || f.speed; delete f.fan; } } }
    else if (k === "axis") (e.draft as StudyLoad).axis = el.value as "x" | "y" | "z";
    else if (k === "pfrom") { (e.draft as StudyLoad).from = el.value; this.renderPanel(); }
    else if (k === "tfrom") { const l = e.draft as StudyLoad; if (el.value) l.from = el.value; else { delete l.from; l.value ??= { v: 100 }; } this.renderPanel(); }
    else if (k === "ckind" && e.kind === "connector") e.draft.kind = el.value === "spring" ? "spring" : "rigid";
    else if (k === "level" && e.kind === "refine") e.draft.level = Math.max(1, Math.min(MAX_REFINE, Number(el.value) || 1));
    else if (k === "up") { const l = e.draft as StudyLoad; l.axis = el.value.slice(-1) as "x" | "y" | "z"; l.flip = el.value.length > 1 || undefined; }
    else if (el.dataset.q) {
      const q = el.dataset.q, v = num(el.value), sup = e.draft as StudySupport;
      if (q === "pkrjc") {
        const x = (e.draft as StudyLoad).parts?.[Number(el.dataset.i)], empty = !el.value.trim(), bad = !empty && (v == null || v < 0);
        el.setAttribute("aria-invalid", String(bad));
        if (!bad && x) { if (empty) delete x.rjc; else x.rjc = v!; this.renderTree(); }
        return;
      }
      if (q === "pklim" || q === "pklife") {
        const x = (e.draft as StudyLoad).parts?.[Number(el.dataset.i)], empty = !el.value.trim(), bad = !empty && (v == null || (q === "pklife" ? !(v > 0) : v < -273));
        el.setAttribute("aria-invalid", String(bad));
        if (!bad && x) { const k = q === "pklim" ? "limit" : "life"; if (empty) delete x[k]; else x[k] = v!; this.renderTree(); }
        return;
      }
      if (q === "pkp") {
        const x = (e.draft as StudyLoad).parts?.[Number(el.dataset.i)], bad = v == null || v < 0;
        el.setAttribute("aria-invalid", String(bad));
        if (!bad && x) { x.p = v!; this.renderTree(); }
        return;
      }
      if (q === "pat" || q === "pon" || q === "pper" || q === "pdel") {
        const p = (e.draft as StudyLoad).profile;
        const bad = v == null || v < 0 || (q === "pper" && !(v > 0)) || (p?.kind === "duty" && ((q === "pon" && v >= p.period) || (q === "pper" && v <= p.on)));
        el.setAttribute("aria-invalid", String(bad));
        if (bad || !p) return;
        if (p.kind === "step" && q === "pat") p.at = v || undefined;
        else if (p.kind === "duty") { if (q === "pon") p.on = v; else if (q === "pper") p.period = v; else if (q === "pdel") p.delay = v || undefined; }
        this.renderTree();
        return;
      }
      if (q === "speed" || q === "fanq" || q === "fana") {
        const f = sup.forced, bad = v == null || !(v > 0) || (q === "speed" && v > 100);
        el.setAttribute("aria-invalid", String(bad));
        if (bad || !f) return;
        if (q === "speed") f.speed = v!;
        else if (f.fan) { if (q === "fanq") f.fan.q = v!; else f.fan.a = v!; f.speed = fanSpeed(f.fan.q, f.fan.a); }
        this.renderTree();
        const out = document.querySelector('#sim-pm [data-v="fanv"]');
        if (out) out.textContent = `${sig(f.speed)} m/s`;
        return;
      }
      if (q === "tref") { const bad = v == null || v < -273.15; el.setAttribute("aria-invalid", String(bad)); if (!bad) { (e.draft as StudyLoad).ref = v!; this.renderTree(); } return; }
      if (q === "amb" && !el.value.trim()) { delete sup.ambient; el.setAttribute("aria-invalid", "false"); this.renderTree(); return; }
      if (q === "kr" && e.kind === "connector" && !el.value.trim()) { delete e.draft.kr; el.setAttribute("aria-invalid", "false"); return; }
      const bad = v == null || ((q === "kn" || q === "kt" || q === "kr" || (e.kind === "connector" && q[0] === "k")) && v < 0) || ((q === "throat" || q === "mass" || q === "dia" || q === "hc" || q === "rth") && !(v > 0)) || ((q === "emis" || q === "emis2") && !(v > 0 && v <= 1)) || ((q === "temp" || q === "amb") && v < -273.15);
      el.setAttribute("aria-invalid", String(bad));
      if (bad) return;
      if (e.kind === "connector") { if (q === "kr") e.draft.kr = v * 1e3; else if (/^k[012]$/.test(q)) e.draft.k[Number(q[1])] = v; return; }
      if (q === "mass" && e.kind === "mass") { e.draft.mass = v; return; }
      if (q === "dia") { (e.draft as StudyWeld).dia = v; this.drawMarks(); }
      else if (q === "throat") (e.draft as StudyWeld).throat = v;
      else if (q === "kn") sup.kn = v; else if (q === "kt") sup.kt = v;
      else if (q === "temp") sup.temp = v; else if (q === "hc") sup.h = v; else if (q === "rth") sup.rth = v; else if (q === "emis") sup.emis = v; else if (q === "emis2") sup.emis2 = v; else if (q === "amb") sup.ambient = v;
      else if (q === "accel") (e.draft as StudyLoad).accel = v || undefined;
      else if (q === "level") (e.draft as StudyLoad).level = v;
      else if (q[0] === "a") { const l = e.draft as StudyLoad, a = [...(l.at ?? [0, 0, 0])] as [number, number, number]; a[Number(q[1])] = v; l.at = a; }
      else { const a = [...(sup.disp ?? [0, 0, 0])] as [number, number, number]; a[Number(q[1])] = v; sup.disp = a; }
    }
    else if (k?.startsWith("dir")) { const a = [...(d.dirs ?? [true, true, true])] as [boolean, boolean, boolean]; a[Number(k[3])] = el.checked; d.dirs = a; }
    else if (nk) {
      let v: Num;
      const doc = this.host.doc();
      try { v = typedValue(el.value, nk[0] === "r" ? "moment" : e.draft.type as LoadType, doc && !this.host.asm() ? evalVars(doc as PartDoc, units.current).values : {}); el.setAttribute("aria-invalid", "false"); el.title = ""; }
      catch (err) {
        const x = err as ExprError;
        el.setAttribute("aria-invalid", "true");
        el.title = x.key ? t(x.key, x.params) : String(err);
        return;
      }
      if (nk === "value") d.value = v;
      else if (nk[0] === "r") {
        const l = e.draft as StudyLoad, m = (l.mom ?? [{ v: 0 }, { v: 0 }, { v: 0 }]).map(x => ({ ...x })) as NonNullable<StudyLoad["mom"]>;
        m[Number(nk[1])] = v;
        l.mom = m;
      }
      else {
        const c = (d.comp ?? [{ v: 0 }, { v: 0 }, { v: 0 }]).map(x => ({ ...x })) as NonNullable<StudyLoad["comp"]>;
        c[Number(nk[1])] = v;
        d.comp = c;
      }
    } else return;
    this.renderPanel();
    this.drawMarks();
  }

  private legendChange(el: HTMLInputElement) {
    const k = el.dataset.k;
    if (k === "kind") { this.plot.kind = el.value as PlotKind; this.iso.value = null; }
    else if (k === "deformed") this.plot.deformed = el.checked;
    else if (k === "marks") this.plot.marks = el.checked;
    else if (k === "vectors") this.plot.vectors = el.checked;
    else if (k === "iso") { this.iso.on = el.checked; if (el.checked && this.iso.value == null) this.iso.below = isSf(this.plot.kind); }
    else if (k === "isoside") this.iso.below = el.value === "below";
    else if (k === "isoval") { const v = num(el.value), fu = this.plotUnit()[1]; this.iso.value = el.value.trim() && v != null ? v / fu : null; }
    else if (k === "animate") this.animate = el.checked;
    else if (k === "speed") { this.speed = Number(el.value) || 1; if (this.playTimer) { this.stopPlay(); this.startPlay(); return; } if (this.res?.tr?.transient) return; }
    else if (k === "mode") { this.modeSel = Number(el.value); this.renderTree(); }
    else if (k === "time") { this.seek(Number(el.value)); return; }
    else if (k === "scale") { const v = num(el.value); this.plot.scale = el.value.trim() && v != null && v > 0 ? v : 0; }
    else return;
    this.showPlot();
    if (k === "kind" && this.pathData) this.renderTree();
    this.renderLegend();
  }

  /** Opens the Simulation tab (menus, tests). */
  open() { selectCmTab("simulation"); this.host.showTab(); }
}

/** Points where supports, loads, connectors and masses of the studies end (their outlines, edges and points), every `step`. */
function singularMarks(problems: StudyProblem[], step: number): number[] {
  const out: number[] = [];
  const lines = (l: ArrayLike<number> | undefined) => { if (l) for (let o = 0; o + 8 < l.length; o += 9) segmentPoints(l, o, o + 3, step, out); };
  const points = (p: ArrayLike<number> | undefined, stride: number) => { if (p) for (let o = 0; o + 2 < p.length; o += stride) out.push(p[o], p[o + 1], p[o + 2]); };
  for (const pb of problems) {
    for (const s of pb.fixed) { if (s.spring) continue; outlinePoints(s.tris, step, out); lines(s.lines); points(s.points, 6); }
    for (const l of pb.loads) { outlinePoints(l.tris, step, out); lines(l.lines); points(l.points, 6); }
    for (const c of pb.connectors ?? []) { outlinePoints(c.a, step, out); outlinePoints(c.b, step, out); }
    for (const m of pb.masses ?? []) outlinePoints(m.tris, step, out);
  }
  return out;
}
