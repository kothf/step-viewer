// Desktop app: the config folder fills localStorage before any other module reads it (userConfig.ts).
import { edgeLabel, edgePairs, faceLabel, faceTris, litShape, openOtherList, orderPicks, type OtherKinds, type OtherPick } from "./selectOther";
import "./keyLayout";
import "./userConfig";
import { isSnapOf } from "./undoSnap";
import { RESULTS_EXT, resultsHead, resultsName, resultsOf, takeResults } from "./sim/resultsFile";
import { chev, icon, iconVars, type IconName } from "./icons";
import { MI, iconSlot, menuIcon } from "./menuIcons";
import { rgbOf } from "./colorPick";
import { onViewItems, setViewItem, viewItems, VIEW_ITEMS, type ViewItem } from "./viewItems";
import { showSelStatus } from "./selStatus";
import { nativeFree, nativeImportOn } from "./nativeImport";
import "./style.css";
import { cacheClear, cacheGet, cacheKey, cacheLimit, cachePut, cacheSize, cacheStats } from "./buildCache";
import { joinTrees } from "./stepSplit";
import { lassoMode, setLassoMode } from "./boxSelect";
import { installHoverCursors, setHoverKind, hoverKindOfSnap } from "./hoverCursor";
import type { NamedView } from "./model/types";
import { bindCommandTips } from "./tooltip";
import * as THREE from "three";
import { notReady as aiNotReady } from "./ai/config";
import { NO_PICK, type Pick } from "./ai/pick";
import { isPictureFile } from "./ai/visual/picture";
import { evalVars } from "./model/params";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import { Viewer, type DisplayMode, type Part } from "./viewer/Viewer";
import { autoColors, filePartKeys, ToneBook } from "./viewer/autoColor";
import { NavCube } from "./viewer/NavCube";
import { openDocs } from "./openDocs";
import type { PartDoc } from "./model/types";
import { DocTabs, type DocTab } from "./docTabs";
import { packPart, PART_EXT, toJson, unpackPart } from "./model/file";
import { journalDrop, journalKeep, onJournalFull, type JournalDoc } from "./model/journal";
import type { PartTab } from "./model/controller";
import type { AsmTab } from "./asm/controller";
import type { DrawingTab } from "./drawing/workspace";
import type { DrawingDoc } from "./drawing/types";
import { bindNavigation } from "./viewer/navigation";
import { SurfaceAnalysis } from "./viewer/Analysis";
import { SectionManager, type SectionPlane } from "./viewer/Section";
import { profileDrawing, toDxf, toSvg } from "./tools/profileExport";
import { quadrants, virtualCorners, Snapper, SNAP_FILTERS, SEL_FILTER, type Snap } from "./tools/Snapper";
import { Annotations } from "./tools/Annotations";
import { VaultPanel, type VaultTie } from "./pdm/panel";
import { englishError, vaultQuery } from "./script/vaultApi";
import { VaultMenu } from "./pdm/menu";
import { VaultExplorer } from "./pdm/explorer";
import { useMemoryFolders } from "./pdm/folders";
import {
  CIRCLE_MODES, describeEntity, entityFromSnap, formatMeasurement, makeNote, measure, measureBBox, MeasureError, smartBody, smartMeasure, TOOL_INFO, tx,
  type CircleMode,
  type Entity, type Measurement, type MeasureSource, type MeasureType, type PickRef,
} from "./tools/measure";
import { massProperties, type MassResult } from "./tools/analysis";
import { pickMaterial } from "./materialPicker";
import { combine, massReport, principal, type Combined, type Frame } from "./tools/inertia";
import { inertiaUnit, massPanelHtml, massText, type MassView } from "./tools/massPanel";
import { exportMesh, inspectionReport, pdfWriter, measurementsCsv, measurementsJson, snapshot, download } from "./tools/exporters";
import { openExportDialog } from "./exportDlg";
import { meshQuality, parseMeshQuality, setMeshQuality, type MeshQuality } from "./tools/meshQuality";
import type { ExportMesh } from "./kernel/occ";
import { csys, makeCsys, type Csys } from "./tools/csys";
import { fmtAngle, fmtArea, fmtLen, fmtMass, fmtNum, fmtVec, fmtVol, unitMm, units, type Unit } from "./tools/units";
import { readStepMeta, type StepMeta } from "./stepMeta";
import { analyzeMesh, faceAxis, convertTree, type EdgeInfo, type PartData, type TreeNode, type V3 } from "./topology";
import { IMPORT_QUALITY } from "./importQuality";
import ImportWorker from "./worker/import.worker?worker";
import { GerberView } from "./gerber/GerberView";
import { bindGerberPanel } from "./gerber/panel";
import { isPcbName, sniff } from "./gerber/load";
import { packageMeshes, readPackageAsking, thermalErrorText, ThermalMaps } from "./thermal/ui";
import { PcbThermal } from "./thermal/pcbOverlayUi";
import { findManifest, isSourcesCsv, partStats, type ThermalPackage } from "./thermal/package";
import { partBox, type ModelBody, type PartMatch } from "./thermal/match";
import { standIns, standInPart } from "./thermal/standins";
import { gerberName } from "./thermal/copper";
import { findMaterial, toRef, type MatRef } from "./tools/materials";
import { BOARD_MATERIAL, DEFAULT_STACK, boardConductivity, boardPlan } from "./thermal/study";
import { unzipLimited, zip as zipFiles } from "./model/zip";
import { watchGroups } from "./foldGroups";
import { bindTabs, busy, fitTabStrip, confirmModal, emptyState, initConfirmCorners, initModals, initPanels, storage, toast, trapFocus } from "./ui";
import { lang, loadRussian, onLangChange, onLangFailed, setLang, startI18n, t, withLang } from "./i18n";
import { bindPluginBar, hasPlugins } from "./script/pluginBar";
import { isPluginFile } from "./script/plugins";
import { eventRun, hasEventMacros } from "./script/events";
import { bindCommandBar, cmTab, onCmTab, relabelCmTabs, selectCmTab, setCmTabs, type CmTabId } from "./commandBar";
import { initHelp } from "./help";
import { hint, hintFitsView, relocalizeHint, setTips, tipsOn } from "./hints";
import { initTutorial } from "./tutorialUi";
import { sparesOn, warmSpare } from "./kernel/spare";
import { compile, KernelClient, type KernelStatus } from "./kernel/client";
import { isMeshName, parseMesh } from "./meshLoad";
import { isSldName } from "./sld/container";
import { ModelController } from "./model/controller";
import { SimController } from "./sim/ui";
import { asmModel, partModel, type AsmModel } from "./sim/model";
import { gestureDialog } from "./gestureUi";
import { openPrefs, type SettingsPage } from "./prefsUi";
import { autosaveDelay, getPref, nativeWanted, onPrefs, setPrefs } from "./prefs";
import { DrawingWorkspace } from "./drawing/workspace";
import { isDrawingName } from "./drawing/file";
import { AsmController, TOOLBOX_MIME } from "./asm/controller";
import { MotionManager } from "./motion/manager";
import { flattenSubs } from "./asm/patterns";
import { makeGrip, rememberDialogSizes } from "./resize";
import { FILES_MIME, FilesPanel } from "./files/panel";
import { FileMenu, type LiveKind, type PackDoc } from "./fileMenu";
import { recentAdd, recentThumb, recentFiles, recentItem, recentList } from "./recent";
import { drawingOf, peekDrawing, uniqueDrawings, type FoundDrawing, type ModelKey } from "./drawing/findDrawing";
import { packAsm, ASM_EXT, unpackAsm } from "./asm/file";
import { fileIn, memDir, writeRefs } from "./asm/refs";
import { LinkedTabs } from "./linkedTabs";
import { asmFolder, folderAccess, rememberAsmFolder } from "./asm/folders";
import { packedName, renameRefs, renames, type PackNames } from "./asm/packNames";
import type { AsmDoc } from "./asm/types";
import { bindValueDrops, dragValue } from "./valueDrop";
import { bindNumSteps } from "./numStep";
import { bindLongPress, isLongPress } from "./longPress";
import { bindAppMenu } from "./appMenu";
import { folderOf, handleOf, installDesktop, isDesktop, pickFiles, tApp } from "./desktop";
import { installDesktopMenu } from "./desktopMenu";


/** A plural count ("{n} face|{n} faces") with the number written in the locale's style (1,234). */
const counted = (key: string, n: number) => t(key, { n }).replace(String(n), n.toLocaleString());
const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const $$ = <T extends HTMLElement = HTMLElement>(sel: string) => [...document.querySelectorAll(sel)] as T[];
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

// ---------- theme (before the viewer reads colours) ----------
const prefersDark = matchMedia("(prefers-color-scheme: dark)").matches;
document.documentElement.dataset.theme = storage.get("sv:theme") ?? (prefersDark ? "dark" : "light");
// Interface language: translate the static page now and whatever code adds later.
startI18n();

const vpEl = $("#viewport");
// Without WebGL 2 nothing of the app can run: say so and how to turn it on, rather than leave a page that does nothing.
if (!document.createElement("canvas").getContext("webgl2")) {
  const box = document.createElement("div");
  box.id = "no-webgl";
  box.className = "no-webgl";
  box.setAttribute("role", "alert");
  box.innerHTML = `<h2>${esc(t("This browser could not start 3D graphics"))}</h2>`
    + `<p>${esc(t("MöbiusCAD needs WebGL 2. Turn on hardware acceleration in the browser's settings (Firefox: Settings ▸ General ▸ Performance; Chrome: Settings ▸ System), update the graphics driver, or open MöbiusCAD in another browser."))}</p>`;
  document.body.appendChild(box);
  throw new Error("WebGL 2 is not available");
}
const viewer = new Viewer(vpEl);
if (new URLSearchParams(location.search).has("nobatch")) viewer.batch.enabled = false;
/** Board thermal maps: a thermal package shown on the model file it belongs to. */
const thermal = new ThermalMaps({
  viewer,
  key: () => (state.fileKey.startsWith("sv:m:") && !$("#app").classList.contains("gerber") && !$("#app").classList.contains("model") && !$("#app").classList.contains("asm") ? state.fileKey : ""),
  changed: () => { syncThermalTab(); syncCmTabs(); if (thermal.has()) hint("thermal"); updateHint(); },
  showTab: () => { if (!$("#t-thermal").hidden) showLeftTab("thermal"); },
  addMap: () => openPicker(),
  simulate: (pkg, match, bodies) => { void simulateBoard(pkg, match, bodies); },
  savePicture: () => { void exportPng(false, parseInt($<HTMLSelectElement>("#png-scale").value) || 2); },
  snapshot: () => (viewer.parts.length ? snapshot(viewer, annotations, { scale: 1, transparent: false, background: bgColor() }) : null),
  gerber: files => { if (state.fileKey) boardGerbers.set(state.fileKey, files); },
  pcbView: (pkg, du, dv) => void openPcbThermal(pkg, du, dv),
  section: () => section,
});
/**
 * Simulate in MöbiusCAD (FRS-thermal J5): the board's STEP becomes an assembly, one component per body with a
 * guessed material, and gets a thermal study with the package's heat, its ambient and cooling of every open surface.
 */
async function simulateBoard(pkg: ThermalPackage, match: PartMatch, bodies: ModelBody[]) {
  const src = modelSrc;
  if (!src) { toast(t("Open the board's STEP to measure it or simulate it."), "warn"); return; }
  // parts the STEP does not have (a bare board, such as MöbiusCAD writes from Gerbers) stand in as their package boxes
  const stats = partStats(pkg.mesh), byId = new Map(pkg.manifest.parts.map(p => [p.id, p]));
  const stand = standIns(pkg.manifest.parts, match.missing, id => partBox(byId.get(id) ?? null, id, stats), match.shift);
  const plan = boardPlan(pkg.manifest, match, bodies, stand);
  const bk = boardConductivity(plan.thickness || 1.6, { ...DEFAULT_STACK, ...plan.stack });
  const boardMat: MatRef = { name: BOARD_MATERIAL, density: Math.round(bk.density * 1000) / 1000, k: Math.round(bk.along * 100) / 100, cp: Math.round(bk.cp) };
  if (plan.boardEmis !== undefined) boardMat.emis = plan.boardEmis;
  // what the package says a body is made of wins over the guess: its own material table, else a library name
  const mats = plan.mats.map((name, i) => {
    if (i === plan.board) return boardMat;
    const g = plan.given?.[i], lib = findMaterial(typeof g === "string" ? g : name) ?? findMaterial(name);
    if (g && typeof g !== "string") return { name: g.name, density: g.density !== undefined ? g.density / 1000 : 1, k: g.k, ...(g.cp !== undefined ? { cp: g.cp } : {}), ...(g.emis !== undefined ? { emis: g.emis } : {}) } as MatRef;
    return lib ? toRef(lib) : null;
  });
  const gerbers = boardGerbers.get(`sv:m:${src.name}:${src.data.byteLength || ""}`);
  const extra = stand.map((x, j) => { const m = findMaterial(plan.standMats?.[j] ?? ""); return { ...standInPart(x), name: x.name, mat: m ? toRef(m) : null, color: [0.62, 0.64, 0.68] as [number, number, number] }; });
  const got = await asm.fromModel(src.data.slice(0), src.name, mats, plan.names, extra);
  if (!got) return;
  // the file's bodies first, then the stand-ins
  const made = got.length - extra.length, ids = (i: number) => (i >= bodies.length ? got[made + i - bodies.length] : got[i]);
  const heat = plan.heat.map(h => ({ id: h.id, name: h.name, comps: h.bodies.map(ids).filter((x): x is string => !!x), p: h.p, ...(h.limit !== undefined ? { limit: h.limit } : {}), ...(h.life !== undefined ? { life: h.life } : {}), ...(h.board !== undefined ? { board: h.board } : {}), ...(h.sink !== undefined ? { sink: h.sink } : {}), ...(h.path ? { path: h.path } : {}), ...(h.elyt ? { elyt: true } : {}), ...(h.junction ? { junction: true } : {}), ...(h.rjc !== undefined ? { rjc: h.rjc } : {}), ...(h.hot?.length ? { hot: h.hot.map(ids).filter((x): x is string => !!x) } : {}) }));
  const boardId = plan.board >= 0 ? ids(plan.board) : null;
  // the package's board share of each part's heat goes into the board under it (always: parts are soldered, never in the air)
  sim.boardStudy({ map: { pkg, name: pkg.manifest.design || src.name.replace(/\.(step|stp)$/i, ""), shift: match.shift }, ambient: plan.ambient, emissivity: plan.emissivity, enclosure: plan.enclosure, down: plan.down, heat, ...(boardId ? { board: { comp: boardId, t: plan.thickness, ...(plan.stack ? { stack: plan.stack } : {}) } } : {}) });
  // the board's Gerber set, when one came with the STEP, gives the board its copper (FR-TBRD-020)
  if (gerbers && boardId) await sim.readGerber(boardId, gerbers);
  selectCmTab("simulation");
  showLeftTab("sim");
  const lost = heat.filter(h => !h.comps.length && h.p >= 0.01).length;
  if (stand.length) toast(t("The STEP has no body for {n} part; it stands in as a block of its package box.|The STEP has no bodies for {n} parts; they stand in as blocks of their package boxes.", { n: stand.length }));
  toast(lost ? t("Assembly and thermal study made from the package; {n} part was not found in the model and makes no heat.|Assembly and thermal study made from the package; {n} parts were not found in the model and make no heat.", { n: lost })
    : t("Assembly and thermal study made from the package. Add a heatsink or change the cooling, then press Solve."), lost ? "warn" : undefined);
}
/** The Thermal side tab is offered while the model on screen has a map; its badge counts the problems. */
function syncThermalTab() {
  const on = thermal.has(), tab = $("#t-thermal"), n = on ? thermal.problemCount() : 0;
  if (tab.hidden === on) { tab.hidden = !on; if (!on && tab.classList.contains("on")) showLeftTab("tree"); }
  const c = $("#th-count");
  c.hidden = !n;
  c.textContent = String(n);
}
const section = new SectionManager(viewer);
/** The plane of the sketch Section toggle (FR-SK-006), removed when the sketch closes. */
let skSection: SectionPlane | null = null;
const snapper = new Snapper(viewer);
const annotations = new Annotations(viewer, $("#labels"));
new NavCube($<HTMLCanvasElement>("#navcube"), viewer);
// A lost WebGL context blanks the 3D view (only the HTML labels stay). The browser usually gives it back within a
// moment and the viewer redraws; if it does not, say so instead of leaving an empty view that looks like lost work.
let ctxLostTimer = 0;
viewer.onContext(lost => {
  clearTimeout(ctxLostTimer);
  if (lost) ctxLostTimer = window.setTimeout(() => { if (viewer.contextLost) toast(t("The graphics card reset and the 3D view could not be restored. Save your work, then reload the page (unsaved parts are offered for recovery)."), true); }, 3000);
  else toast(t("The graphics card reset; the 3D view was restored."));
});
applyThemeToViewer();
// Part modelling: command bar, Features tab, sketcher; its parts show through showPartModel.
/** Document tabs at the bottom (FR-DOC-003); set up once the controllers exist. */
let docs: DocTabs | undefined;
/** The Files panel: a folder of the computer as a tree. */
let filesPanel: FilesPanel | undefined;
/** The parked tab of a part, by its document id. */
const partTabOf = (id: string) => docs?.tabs.find(x => x.kind === "part" && x.state && (x.state as PartTab).store.doc.id === id);
/** Remembers the folder an inserted part's file is in (desktop app: a page keeps no folders). */
const keepPartFolder = (id: string, handle: unknown) => { const dir = folderOf(handle); if (dir) void rememberAsmFolder(`part:${id}`, dir); };
/** An inserted part's own file: beside the open part, else in the folder it was last seen in; another part of the same name is passed over. */
async function partFileOf(id: string, name: string): Promise<{ file: File; doc: PartDoc } | null> {
  for (const dir of [folderOf(modeller.file), await asmFolder(`part:${id}`)]) {
    if (!dir || await folderAccess(dir, false) !== "granted") continue;
    const file = await fileIn(dir, name).then(h => h?.getFile()).catch(() => null);
    const doc = file && await file.arrayBuffer().then(unpackPart).catch(() => null);
    if (file && doc?.id === id) return { file, doc };
  }
  return null;
}
const modeller = new ModelController({
  openDocs: () => openDocs(docs?.tabs ?? []),
  partSource: async (id: string, file: string): Promise<PartDoc | null> => {
    const tab = partTabOf(id);
    if (tab) { const s = tab.state as PartTab; keepPartFolder(id, s.handle); return s.store.doc; }
    const held = await vaultPanel.partBytes(id).catch(() => null);
    if (!held) return (await partFileOf(id, file))?.doc ?? null;
    const doc = await unpackPart(held.slice().buffer as ArrayBuffer).catch(() => null);
    return doc?.id === id ? doc : null;
  },
  openPartSource: async (id: string, file: string): Promise<boolean> => {
    const tab = partTabOf(id);
    if (tab) { await docs!.activate(tab.id); return true; }
    const kept = await vaultPanel.modelFile(null, "part", id).catch(() => null);
    if (kept) return vaultPanel.openTied(kept);
    const f = (await partFileOf(id, file))?.file;
    if (!f) return false;
    await modeller.openFile(f, handleOf(f));
    return true;
  },
  keepPartSource: keepPartFolder,
  openSettings: page => openSettings(page),
  runMacro: id => void import("./script/ui").then(m => m.runPinned(macroHost, id)),
  // Event macros (FR-SC-143): only when one is set, so a part without them never loads the macro code.
  macroEvent: async info => { if (eventRun.busy || !hasEventMacros()) return; await (await import("./script/ui")).runEvent(macroHost, info); },
  assist: (x, y, prefill, pick) => void askAssistant(x, y, prefill, pick),
  explain: () => void showAssistant(false).then(() => aiPanel?.showExplain()),
  // Custom features (scripting SC11): their plugin script runs again in the macro sandbox.
  customRun: async (doc, f) => (await import("./script/customRun")).runCustom(doc, f, { version: __APP_VERSION__, kernel: async () => new (await import("./model/kernelClient")).ModelKernel(new URL("occt/", document.baseURI).href) }),
  customParams: async f => {
    const [{ commandOf }, { askParams }] = await Promise.all([import("./script/customRun"), import("./script/pluginUi")]);
    const got = commandOf(f);
    if ("error" in got) { toast(t(got.error, got.params), "warn"); return null; }
    if (!got.cmd.params?.length) { toast(t("{name} has no values to change", { name: f.name })); return null; }
    return askParams(got.plugin.name, got.cmd, f.params);
  },
  viewer,
  saved: (name, bytes) => { filesPanel?.saved(); shownAs(name); void recentAdd([{ name, data: bytes }]); recentPicture(300); },
  openAsmIn: async (name, bytes, folder, docId) => {
    await rememberAsmFolder(docId, folder);
    const file = new File([bytes as BlobPart], name);
    await asm.openFile(file, await fileIn(folder, name));
  },
  vp: vpEl,
  show: (data, name, first) => showPartModel(data, name, first),
  faceAt: (x, y) => {
    if (!SEL_FILTER.faces) return null;
    const r = viewer.renderer.domElement.getBoundingClientRect();
    const f = faceUnder(x - r.left, y - r.top);
    return f ? { faceId: f.face.id, point: f.point.toArray() as [number, number, number] } : null;
  },
  facesUnder: (x, y) => {
    const r = viewer.renderer.domElement.getBoundingClientRect();
    return snapper.facesUnder(x - r.left, y - r.top).map(s => ({ faceId: s.face!.id, point: s.point.toArray() as [number, number, number] }));
  },
  othersUnder: (x, y, kinds) => othersAt(x, y, kinds).length,
  selectOther: (x, y, kinds) => openOthers(x, y, kinds),
  pickBehind: (x, y, i) => { const o = othersAt(x, y, "face"); if (o.length) pickOther(o[i % o.length], x, y); },
  forced: () => !!snapper.forced,
  snapAt: (x, y) => {
    const r = viewer.renderer.domElement.getBoundingClientRect();
    const s = snapper.pick(x - r.left, y - r.top);
    return s && s.kind !== "onEdge" && s.kind !== "onFace" && s.kind !== "onCap" ? { point: s.point.toArray() as [number, number, number], kind: s.kind } : null;
  },
  visibleAt: p => snapper.isVisible(new THREE.Vector3(...p)),
  edgeNear: (x, y) => {
    const r = viewer.renderer.domElement.getBoundingClientRect();
    const s = snapper.edgeNear(x - r.left, y - r.top);
    return s?.edge && !s.section ? { edge: s.edge, px: s.px } : null;
  },
  edgeAt: (x, y) => {
    const r = viewer.renderer.domElement.getBoundingClientRect();
    const s = snapper.pick(x - r.left, y - r.top);
    if (s?.edge) return { edge: s.edge };
    if (s?.face) return { faceId: s.face.id };
    if (!SEL_FILTER.faces) return null;
    const f = faceUnder(x - r.left, y - r.top);
    return f ? { faceId: f.face.id } : null;
  },
  selectedFace: () => (state.selection?.kind === "face" && state.selection.face ? state.selection.face.id : null),
  selectedEdge: () => (state.selection?.kind === "edge" && state.selection.edge ? state.selection.edge : null),
  setUnits: u => applyUnits(u),
  setMaterial: m => {
    if (!m) return;
    massMat = m.name;
    renderMaterials();
    $<HTMLInputElement>("#density").value = String(m.density);
    validateDensity();
  },
  normalTo: n => normalTo(n),
  view: v => { if (v === "fit") viewer.fit(); else if (v === "normal") normalTo(); else if (VIEWS[v]) viewer.viewFrom(VIEWS[v]); },
  setCsys: (c, quiet) => setCsys(c ? { ...makeCsys(c.name, c.o, c.z, c.x), src: c.src } : null, true, quiet),
  clearPick: () => { if (state.tool !== "select") setTool("select"); handlePick(null); },
  measureTool: () => state.tool,
  clearMeasure: () => { handlePick(null); },
  setDoc: label => setDoc(label, "ready"),
  selectLeftTab: tab => showLeftTab(tab),
  sketchSection: pl => {
    if (skSection) { if (section.planes.includes(skSection)) section.remove(skSection); skSection = null; }
    if (pl) {
      if (!section.canAdd) toast(t("Up to 3 section planes"), true);
      else {
        const n = new THREE.Vector3(...pl.n).normalize();
        skSection = section.add("Sketch", n, n.dot(new THREE.Vector3(...pl.o)) + viewer.modelSize * 1e-4);
        section.setGizmo(null, null);
      }
    }
    renderSections();
  },
  leaveOthers: () => { docs?.before3d(); asm.close(); },
  opened: label => { docState = [label, "ready"]; docs?.opened("part", label); },
  openNames: () => (docs?.tabs ?? []).map(x => x.label.replace(/\s*•$/, "").replace(/\.[^.]+$/, "")),
  // an assembly or drawing on the start screen's list of unsaved work (FR-STO-003)
  recover: async j => {
    if (j.kind === "assembly") { modeller.close(); asm.recover(j.doc, j.fileName); return true; }
    if (j.kind === "drawing") { await drawing.recover(j.doc, j.fileName); return true; }
    return false;
  },
  appVersion: __APP_VERSION__,
}, new URL("occt/", document.baseURI).href);
// Assemblies (FRS 10): components placed by the kernel, shown as one viewer part each.
const asm = new AsmController({
  viewer,
  openNames: () => (docs?.tabs ?? []).map(x => x.label.replace(/\s*•$/, "").replace(/\.[^.]+$/, "")),
  saved: (name, bytes) => { filesPanel?.saved(); shownAs(name); void recentAdd([{ name, data: bytes }]); recentPicture(300); },
  partFiles: (files, subs) => { linked.savedWith(subs); tiePartTabs(files); },
  vp: vpEl,
  show: (parts, tree, first) => { autoColors(parts, asm.autoParts(), toneBook(asm.doc?.id ?? "")); showModelled(parts, tree, tree.name, first); },
  partAt: (x, y) => {
    const r = viewer.renderer.domElement.getBoundingClientRect();
    const f = faceUnder(x - r.left, y - r.top);
    if (!f && asm.isLight) {
      // a lightweight assembly (FR-ASM-041) draws saved display meshes without faces: the component is still picked
      const hit = viewer.pickMeshes(new THREE.Vector2(((x - r.left) / viewer.size.x) * 2 - 1, -((y - r.top) / viewer.size.y) * 2 + 1));
      const part = hit ? viewer.partOf(hit.object) : null;
      return part && hit ? { idx: viewer.parts.indexOf(part), face: -1, point: hit.point.toArray() as [number, number, number] } : null;
    }
    return f ? { idx: viewer.parts.indexOf(f.part), face: f.part.data.faces.indexOf(f.face), point: f.point.toArray() as [number, number, number] } : null;
  },
  edgeAt: (x, y) => {
    // Mate references on edges and vertices (FR-MATE-001): a snap close to an edge, its end or its centre.
    const r = viewer.renderer.domElement.getBoundingClientRect();
    const s = snapper.pick(x - r.left, y - r.top, true);
    // On the curve itself (not its centre: a click in the middle of a disc means the disc), within 4 pixels (an edge pick should not steal a click meant for a small face).
    if (!s?.edge || s.section || s.px > 4 || !s.part || s.kind === "circleCenter") return null;
    const idx = viewer.parts.indexOf(s.part), edge = s.part.data.edges.indexOf(s.edge);
    if (idx < 0 || edge < 0) return null;
    // A vertex: the snap says so, or the pointer is within a few pixels of an end of the edge it found.
    if (snapper.forced) return { idx, edge };
    const e = s.edge, part = s.part;
    const px = (p: [number, number, number]) => { const w = viewer.toWorld(part, p).project(viewer.camera); return Math.hypot(r.left + ((w.x + 1) / 2) * r.width - x, r.top + ((1 - w.y) / 2) * r.height - y); };
    const d0 = px(e.start), d1 = e.closed ? Infinity : px(e.end);
    // A closed edge (a whole circle) has only its seam point there, which no mate can use: the edge is meant.
    if (!e.closed && (s.kind === "vertex" || Math.min(d0, d1) <= 7)) return { idx, edge, end: d0 <= d1 ? 0 : 1 };
    return { idx, edge };
  },
  othersUnder: (x, y) => othersAt(x, y).length,
  selectOther: (x, y) => openOthers(x, y),
  forced: () => !!snapper.forced,
  facesAt: (x, y) => {
    const r = viewer.renderer.domElement.getBoundingClientRect();
    return snapper.facesUnder(x - r.left, y - r.top).map(s => ({ idx: viewer.parts.indexOf(s.part!), face: s.part!.data.faces.indexOf(s.face!) }));
  },
  setDoc: label => setDoc(label, "ready"),
  selectLeftTab: tab => showLeftTab(tab),
  leaveOthers: () => { docs?.before3d(); ++loadToken; modeller.close(); },
  measureTool: () => state.tool,
  normalTo: n => normalTo(n),
  sectionAt: (o, n) => {
    if (!section.canAdd) { toast(t("Up to 3 section planes"), true); return; }
    const a = new THREE.Vector3(...n).normalize();
    // a hair past the plane: a face lying on it would fight with the cut face
    section.add("Plane", a, a.dot(new THREE.Vector3(...o)) + viewer.modelSize * 1e-4);
    renderSections();
  },
  picking: on => { if (on && (state.selection || state.live)) handlePick(null); updateHint(); },
  clearMeasure: () => { if (state.livePicks.length) handlePick(null); },
  measured: () => state.livePicks.map(p => ({ idx: viewer.parts.indexOf(p.part), ...(p.kind === "face" && p.face ? { face: p.part.data.faces.indexOf(p.face) } : p.kind === "edge" && p.edge ? { edge: p.part.data.edges.indexOf(p.edge) } : {}), point: [p.point.x, p.point.y, p.point.z] as [number, number, number] })),
  opened: label => { docState = [label, "ready"]; docs?.opened("asm", label); },
  openDocs: () => openDocs(docs?.tabs ?? []),
  // Open part, Edit in context, a new part in place, Open sub-assembly: a tab of its own beside the assembly's.
  openLinked: r => void linked.open(r),
  openPart: () => modeller.openPart(),
  appVersion: __APP_VERSION__,
}, new URL("occt/", document.baseURI).href);
// Motion studies (FR-FT-122): the timeline pane under the view, driving the assembly's mates.
const motion = new MotionManager(asm, viewer);
$("#app-version").textContent = `v${__APP_VERSION__}`;
// Offline start (FR-STO-030): the service worker keeps this version's app files. Not in dev, and not
// under test automation unless the page asks for it (?sw), so tests see the network as it is.
{
  const qs = new URLSearchParams(location.search);
  // the desktop app serves its own files (src-tauri/src/serve.rs): no offline copy there
  if (!import.meta.env.DEV && !("__TAURI_INTERNALS__" in window) && "serviceWorker" in navigator && location.protocol.startsWith("http") && (!navigator.webdriver || qs.has("sw")) && !qs.has("nosw")) {
    const register = () => {
      const first = !navigator.serviceWorker.controller;
      // The version in the URL gives every release its own worker URL: a CDN that keeps sw.js for a day
      // (aerocat.tech's Cloudflare did) would otherwise hand out an old worker that precaches old files.
      // A deploy while this tab is open: the new worker takes over (it keeps this version's files, so the tab
      // goes on working) and the status bar says a newer version is ready, with Reload. Never reloads by itself.
      if (!first) navigator.serviceWorker.addEventListener("controllerchange", () => {
        const v = /[?&]v=([^&]+)/.exec(navigator.serviceWorker.controller?.scriptURL ?? "")?.[1];
        if (v && v !== __APP_VERSION__) showUpdate(decodeURIComponent(v));
      });
      navigator.serviceWorker.register(`./sw.js?v=${__APP_VERSION__}`, { updateViaCache: "none" }).then(reg => {
        const w = reg.installing;
        if (first && w) w.addEventListener("statechange", () => { if (w.state === "activated") toast(t("MöbiusCAD now also starts offline in this browser.")); });
        // keep the modelling kernel for offline use too (not when the browser asks to save data)
        if (!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) void navigator.serviceWorker.ready.then(r => r.active?.postMessage("kernel"));
      }).catch(() => { /* offline start is a bonus */ });
    };
    // The offline copy is made once the page has what it needs to work: its own files, then the modelling kernel
    // (13 MB on a first visit). Made at the same time, it took the line from the kernel and a first part came later.
    const settled = () => {
      const kernel = sparesOn() && !qs.has("nokernel") ? compile(new URL("occt/", document.baseURI).href).catch(() => {}) : Promise.resolve();
      void Promise.race([kernel, new Promise(r => setTimeout(r, 30000))]).then(register);
    };
    if (document.readyState === "complete") settled(); else addEventListener("load", settled);
  }
}
/** Status bar line for a newer version that a deploy brought while this tab was open (FR-STO-030). */
function showUpdate(v: string) {
  const el = $("#st-update");
  el.innerHTML = `<span>${esc(t("MöbiusCAD {v} is ready.", { v }))}</span> <button type="button" class="st-link" data-a="upreload">${esc(t("Reload"))}</button>`
    + `<button type="button" class="st-x" data-a="upx" aria-label="${esc(t("Close"))}" title="${esc(t("Close"))}">×</button>`;
  el.title = t("A newer version was published. This tab keeps running {old} until you reload it; save your work first.", { old: __APP_VERSION__ });
  el.hidden = false;
}
$("#st-update").addEventListener("click", e => {
  const a = (e.target as HTMLElement).closest<HTMLElement>("[data-a]")?.dataset.a;
  if (a === "upreload") location.reload();
  else if (a === "upx") { const el = $("#st-update"); el.hidden = true; el.innerHTML = ""; }
});
$(".brand").title = `MöbiusCAD v${__APP_VERSION__}`;

// ---------- state ----------
const UNIT_LIST: Unit[] = ["mm", "cm", "m", "in", "ft"];
/** "plane3" picks three points for a section plane; "sectionFace" cuts on the next face clicked (the Section button). */
type Tool = MeasureType | "select" | "plane3" | "sectionFace";
const state = {
  fileName: "",
  fileKey: "",
  meta: null as StepMeta | null,
  tool: "select" as Tool,
  picks: [] as Entity[],
  selection: null as Entity | null,
  selectedNode: null as TreeNode | null,
  selectedParts: [] as Part[],
  measurements: [] as Measurement[],
  selectedMeasurement: null as string | null,
  lastSnap: null as Snap | null,
  /** Smart measure result shown until the next click; Pin keeps it. */
  live: null as Measurement | null,
  /** The live result is between two entities, so the next click starts over. */
  livePair: false,
  /** Entities behind the live result, so a mode switch can measure them again. */
  livePicks: [] as Entity[],
  /** Two round features: centre to centre, nearest or farthest rims. Kept between picks. */
  circleMode: "center" as CircleMode,
  /** Custom arc conditions, one per pick; null = `circleMode` for both. */
  arcModes: null as [CircleMode, CircleMode] | null,
  /** Readout card beside the measurement (true) or docked in the bottom-left corner (default). */
  readoutFloat: storage.get("sv:readout") === "float",
  /** Last value copied from the readout. */
  lastCopied: "",
};
annotations.lookup = id => (state.live?.id === id ? state.live : state.measurements.find(m => m.id === id));

// ---------- highlight overlays ----------
const hl = {
  hoverFace: overlayFace(0x3d8bfd, 0.28),
  selFace: overlayFace(0xf59f00, 0.42),
  hoverEdge: overlayEdge(0x3d8bfd, 3.2),
  selEdge: overlayEdge(0xf59f00, 4),
  pickMarks: new THREE.Group(),
  com: new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: 0xe03131, depthTest: false })),
};
screenSized(hl.com, 5);
hl.com.renderOrder = 2000;
hl.com.visible = false;
viewer.scene.add(hl.hoverFace, hl.selFace, hl.hoverEdge, hl.selEdge, hl.pickMarks, hl.com);
/** Principal axes of inertia through the centre of mass (Mass properties panel): Px red, Py green, Pz blue. */
const mpAxes = new THREE.Group();
for (const color of [0xe03131, 0x2f9e44, 0x1c7ed6]) {
  const l = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color, depthTest: false }));
  l.renderOrder = 2000;
  mpAxes.add(l);
}
mpAxes.visible = false;
viewer.scene.add(mpAxes);
// X, Y, Z axes from the model origin (0, 0, 0), always on top, with letters at the tips.
const originAxes = (() => {
  const group = new THREE.Group();
  const tags: HTMLDivElement[] = [];
  ["#e03131", "#2f9e44", "#1c7ed6"].forEach((color, i) => {
    const tip = [0, 0, 0];
    tip[i] = 1;
    const geo = new LineSegmentsGeometry().setPositions([0, 0, 0, ...tip]);
    const mat = new LineMaterial({ color: new THREE.Color(color).getHex(), linewidth: 1.6, depthTest: false, transparent: true });
    mat.resolution.copy(viewer.size);
    const line = new LineSegments2(geo, mat);
    line.renderOrder = 1998;
    line.raycast = () => {};
    group.add(line);
    const tag = document.createElement("div");
    tag.className = "axis-tag";
    tag.style.setProperty("--c", color);
    tag.textContent = "XYZ"[i];
    $("#labels").appendChild(tag);
    tags.push(tag);
  });
  viewer.scene.add(group);
  const tmp = new THREE.Vector3();
  viewer.onRender(() => {
    const on = group.visible && viewer.parts.length > 0;
    group.scale.setScalar(viewer.modelSize * 0.3);
    group.children.forEach(c => ((c as LineSegments2).material as LineMaterial).resolution.copy(viewer.size));
    tags.forEach((tag, i) => {
      tmp.set(0, 0, 0).setComponent(i, viewer.modelSize * 0.3 * 1.06).project(viewer.camera);
      tag.hidden = !on || tmp.z > 1 || tmp.z < -1;
      tag.style.transform = `translate(${((tmp.x + 1) / 2) * viewer.size.x}px, ${((1 - tmp.y) / 2) * viewer.size.y}px) translate(-50%, -50%)`;
    });
  });
  return group;
})();
{
  const box = $<HTMLInputElement>("#origin-axes");
  box.checked = storage.get("sv:axes") !== "off";
  originAxes.visible = box.checked;
  box.addEventListener("change", () => {
    originAxes.visible = box.checked;
    storage.set("sv:axes", box.checked ? "on" : "off");
    viewer.invalidate();
  });
}
const csysMark = new THREE.AxesHelper(1);
(csysMark.material as THREE.LineBasicMaterial).depthTest = false;
csysMark.renderOrder = 2000;
csysMark.visible = false;
viewer.scene.add(csysMark);

/**
 * Keeps a marker the same size on screen (radius `px` pixels) however far the
 * camera zooms, so it never grows over the geometry around it. `billboard` turns
 * it to face the camera (for flat rings).
 */
function screenSized(o: THREE.Object3D, px: number, billboard = false) {
  const at = new THREE.Vector3();
  o.frustumCulled = false;
  o.onBeforeRender = (_r, _s, cam) => {
    o.scale.setScalar(px * viewer.pxWorld(o.getWorldPosition(at)));
    if (billboard) o.quaternion.copy(cam.quaternion);
    o.updateMatrixWorld();
  };
  return o;
}

function overlayFace(color: number, opacity: number) {
  const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({
    color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }));
  m.visible = false; m.renderOrder = 1010; m.raycast = () => {};
  return m;
}
function overlayEdge(color: number, width: number) {
  const mat = new LineMaterial({ color, linewidth: width, depthTest: false, transparent: true });
  const l = new LineSegments2(new LineSegmentsGeometry(), mat);
  l.visible = false; l.renderOrder = 1011; l.raycast = () => {};
  return l;
}
/** Puts an overlay where the part is shown (a motion study or a mate preview turns parts as well as moving them). */
function placeLike(o: THREE.Object3D, part: Part) {
  o.position.copy(part.group.position);
  o.quaternion.copy(part.group.quaternion);
  o.scale.copy(part.group.scale);
}
function showFace(o: THREE.Mesh, part: Part | null, faceId?: number) {
  if (!part || faceId === undefined) { o.visible = false; return; }
  const f = part.data.faces[faceId];
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", part.mesh.geometry.getAttribute("position"));
  g.setIndex(part.mesh.geometry.getIndex());
  g.setDrawRange(f.triStart * 3, f.triCount * 3);
  o.geometry = g;
  placeLike(o, part);
  (o.material as THREE.Material).clippingPlanes = viewer.clipPlanes;
  o.visible = true;
}
function showEdge(o: LineSegments2, part: Part | null, edge?: EdgeInfo) {
  if (!part || !edge) { o.visible = false; return; }
  const pts = edge.pts, seg: number[] = [];
  for (let i = 3; i < pts.length; i += 3) seg.push(pts[i - 3], pts[i - 2], pts[i - 1], pts[i], pts[i + 1], pts[i + 2]);
  o.geometry.dispose();
  o.geometry = new LineSegmentsGeometry().setPositions(seg);
  placeLike(o, part);
  (o.material as LineMaterial).resolution.copy(viewer.size);
  edgeDepth(o);
  o.visible = true;
}
/** Highlighted edges hide behind the model in opaque modes, like the model's own edges; Wire and X-ray show them through. */
function edgeDepth(o: LineSegments2) {
  const m = o.material as LineMaterial;
  const through = viewer.mode === "wireframe" || viewer.mode === "xray";
  if (m.depthTest === through) { m.depthTest = !through; m.needsUpdate = true; }
}
function showEntity(face: THREE.Mesh, edge: LineSegments2, e: { part: Part; face?: { id: number }; edge?: EdgeInfo; kind?: string } | null) {
  const isEdge = !!e && (e.kind === "edge" || (!e.kind && !!e.edge && !e.face));
  showFace(face, e && !isEdge && e.face ? e.part : null, e?.face?.id);
  showEdge(edge, e && isEdge ? e.part : null, e?.edge);
  viewer.invalidate();
}

// ---------- PCB (Gerber / Excellon) mode ----------
const gerber = new GerberView($("#gerber"), {
  setLoading: (on, text = "", pct = 0) => setLoading(on, text, pct),
  toast: (m, err) => toast(m, err),
  status: (coord, snap) => { $("#st-coord").textContent = coord; $("#st-snap").textContent = snap; },
  download: (b, n) => download(b, n),
});
const panels = initPanels($("#app"), () => drawing.toggleSide());
initModals();
initConfirmCorners();
for (const id of ["mc-pm", "sim-pm", "asm-pm"]) watchGroups($(`#${id}`));
iconVars();
// the desktop app opens files through a native dialog, so they keep their paths (Save goes back to them)
const openPicker = () => {
  if (!isDesktop()) { $<HTMLInputElement>("#file-input").click(); return; }
  warmKernel();
  void pickFiles($<HTMLInputElement>("#file-input").accept).then(fs => { if (fs.length) openFiles(fs); });
};
$$("[data-open]").forEach(b => b.addEventListener("click", openPicker));
bindGerberPanel(gerber, {
  copy: text => { navigator.clipboard?.writeText(text).then(() => toast(t("Copied {v}", { v: text }), "success"), () => toast(t("Copy failed"), true)); },
  open: openPicker,
  openBody: openBoardModel,
  exportStep: () => exportBoardStep(),
  panels,
});

// Tutorial "Bracket in 10 steps" (FR-HLP-003): a new part with a self-ticking step list in the right panel.
const tutorial = initTutorial({
  doc: () => (modeller.active ? modeller.store?.doc ?? null : null),
  start: name => { panels.show("right"); return modeller.newPart(name); },
});

// Drawings (FRS section 11): sheets of the open part or STEP model, in their own workspace.
const partListeners: (() => void)[] = [];
const drawing = new DrawingWorkspace({
  appVersion: __APP_VERSION__,
  saved: (name, bytes) => { filesPanel?.saved(); void recentAdd([{ name, data: bytes }]); recentPicture(300); },
  intoVault: async (name, bytes, src): Promise<VaultTie | null> => {
    // the model's vault file: its open document's tie, else the vault file that holds this model
    const id = modelVaultId(src) ?? (src && src.kind !== "file" && src.doc?.id ? await vaultPanel.modelFile(null, src.kind === "part" ? "part" : "assembly", src.doc.id) : null);
    return id ? vaultPanel.addBeside(id, name, bytes) : null;
  },
  titled: () => headDrawing(),
  occtBase: new URL("occt/", document.baseURI).href,
  async currentModel() {
    const live = modeller.store?.doc;
    if (modeller.active && live) {
      const m = live.material;
      return { name: modeller.partName.replace(/\s*•$/, "") || live.name, part: JSON.parse(JSON.stringify(live)), info: { title: live.props.title || live.name, number: live.props.partNumber, revision: live.props.revision, author: live.props.author, material: m?.name, density: m?.density } };
    }
    // An open assembly (FR-DRW-030): its document and the expanded one the kernel builds.
    if (asm.active && asm.doc) return { name: asm.fileStem(), asm: { doc: JSON.parse(JSON.stringify(asm.doc)), flat: JSON.parse(JSON.stringify(asm.expanded?.doc ?? flattenSubs(asm.doc))) }, info: { title: asm.fileStem() } };
    if (!viewer.parts.length || isPcbMode()) return null;
    if (kernelOff) { toast(t("Drawings need the geometry kernel, which is turned off (?nokernel)."), true); return null; }
    if (kernelJob && kernel.status === "loading") { toast(t("Loading the geometry kernel…")); await kernelJob; }
    if (!kernel.file) { toast(t("Drawings need a STEP, IGES or BREP model; mesh files have no B-rep."), true); return null; }
    const bytes = await kernel.step(null, viewer.parts.map(p => p.data.name), viewer.parts.map(p => p.data.color));
    const name = `${baseName()}.step`;
    return { name, file: { name, bytes }, info: { title: baseName() } };
  },
  // A drawing opened by itself carries its model: Model opens that copy in its own tab (or shows its parked tab).
  // A drawing of the vault opens the vault's file of the model instead, so the model stays tied to the vault.
  async openModel(m) {
    const fromVault = async (kind: "part" | "assembly", id: string) => {
      const tie = drawing.vault;
      if (!tie || !vaultPanel.has(tie.id)) return false;
      const file = await vaultPanel.modelFile(tie.id, kind, id);
      if (file && await vaultPanel.openTied(file)) return true;
      // the vault holds the drawing but not (or no longer) its model: say what opens instead
      toast(t("{name} is not in the vault: this is the copy kept in the drawing", { name: m.name }), "warn");
      return false;
    };
    const tabOf = (kind: "part" | "asm", id: string) => docs?.tabs.find(x => x.kind === kind && x.state && (kind === "part" ? (x.state as PartTab).store.doc.id : (x.state as AsmTab).doc.id) === id);
    const ext = (name: string, e: string) => (name.toLowerCase().endsWith(e) ? name : `${name.replace(/\.[^.]+$/, "")}${e}`);
    if (m.part) {
      if (modeller.active && modeller.store?.doc.id === m.part.id) return false;
      if (await fromVault("part", m.part.id)) return true;
      const tab = tabOf("part", m.part.id);
      if (tab) await docs!.activate(tab.id);
      else { const b = await packPart(m.part, `MöbiusCAD ${__APP_VERSION__}`); await modeller.openFile({ name: ext(m.name, PART_EXT), data: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer }); }
      return true;
    }
    if (m.asm) {
      if (asm.active && asm.doc?.id === m.asm.id) return false;
      if (await fromVault("assembly", m.asm.id)) return true;
      const tab = tabOf("asm", m.asm.id);
      if (tab) await docs!.activate(tab.id);
      else { const b = await packAsm(m.asm, `MöbiusCAD ${__APP_VERSION__}`); await asm.openFile({ name: ext(m.name, ASM_EXT), data: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer }); }
      return true;
    }
    if (m.file) {
      if (viewer.parts.length && !modeller.active && !asm.active && state.fileName === m.file.name) return false;
      await openFiles([new File([m.file.bytes as BlobPart], m.file.name)]);
      return true;
    }
    return false;
  },
  livePart: id => (modeller.store?.doc.id === id ? modeller.store.doc : null),
  liveAsm: id => (asm.active && asm.doc?.id === id ? { doc: asm.doc, flat: asm.expanded?.doc ?? flattenSubs(asm.doc) } : null),
  asmSnap: flat => (asm.active ? asm.drawingSnap(flat) : Promise.resolve(null)),
  onPartChange: fn => { partListeners.push(fn); },
  currentView() {
    if (!viewer.parts.length && !modeller.active) return null;
    const cam = viewer.camera, d = cam.position.clone().sub(viewer.controls.target).normalize();
    return { dir: d.toArray() as [number, number, number], up: cam.up.toArray() as [number, number, number] };
  },
  download: (blob, name) => download(blob, name),
  beforeOpen: () => docs?.beforeDrawing(),
  opened: label => docs?.opened("drawing", label),
  onToggle: open => {
    if (open) headDrawing(); else { setDoc(...docState); docs?.drawingHidden(); }
    $("#nav-toggle").setAttribute("aria-expanded", String(open ? drawing.sideShown : !$("#app").classList.contains("no-left")));
  },
});
// New ▾ Linkage from path… (FR-LS-001): the dialog and its solver load on first use.
const linkageHost = {
  sketches() {
    const doc = !drawing.open && modeller.active ? modeller.store?.doc ?? null : null;
    return (doc?.features ?? []).filter((f): f is import("./model/types").SketchFeature => f.type === "sketch");
  },
  make(r: import("./linkage/synth").SynthResult, theta: number, oriented?: boolean) {
    if (drawing.open) { toast(t("A drawing is open: go back to its model first"), true); return false; }
    void import("./linkage/build").then(({ buildLinkage }) => {
      const b = buildLinkage(r.linkage, theta, r.dir, "Linkage", oriented ? r.beta : undefined);
      asm.applyMacro(b.doc, true);
      toast(t("Linkage made: open the motion study Crank turn and press Play to see the coupler point follow your path."));
    });
    return true;
  },
};
// Every menu item carries an icon (the New ▾ menu is static markup).
for (const [id, ic] of [["new-menu-part", MI.part], ["new-asm", MI.assembly], ["new-asm-part", MI.assembly], ["new-linkage", MI.linkage], ["new-drawing", MI.drawing]] as const) {
  document.getElementById(id)?.insertAdjacentHTML("afterbegin", iconSlot(ic));
}
const openLinkageDlg = () => { void import("./linkage/ui").then(m => m.openLinkage(linkageHost)); };
$("#new-linkage").addEventListener("click", () => {
  $("#new-menu").hidden = true;
  $("#new-more").setAttribute("aria-expanded", "false");
  openLinkageDlg();
});
$("#new-drawing").addEventListener("click", () => {
  $("#new-menu").hidden = true;
  $("#new-more").setAttribute("aria-expanded", "false");
  const key = modeller.active ? `part:${modeller.store?.doc.id}` : asm.active ? `asm:${asm.doc?.id}` : state.fileKey || state.fileName;
  if (drawing.hasDrawing && drawing.modelKey === key) { drawing.show(); return; }
  // The model's drawing parked in a tab comes back instead of a second one.
  const parked = docs?.tabs.find(x => x.kind === "drawing" && (x.state as DrawingTab | null)?.modelKey === key);
  if (parked) { void docs!.activate(parked.id); return; }
  drawing.modelKey = key;
  void drawing.newFromModel();
});

/**
 * The open vault's file id of a drawing's part or assembly: the live document's or a parked tab's tie, when that
 * document is the drawing's model; else null.
 */
function modelVaultId(src: DrawingDoc["source"] | null | undefined): string | null {
  if (!src || src.kind === "file" || !(vaultPanel as VaultPanel).vault) return null;
  const id = src.doc?.id;
  const ok = (tie: VaultTie | null | undefined) => (tie && vaultPanel.has(tie.id) ? tie.id : null);
  if (src.kind === "part" && modeller.store?.doc.id === id && ok(modeller.vault)) return modeller.vault!.id;
  if (src.kind === "asm" && asm.doc?.id === id && ok(asm.vault)) return asm.vault!.id;
  for (const tab of docs?.tabs ?? []) {
    if (!tab.state) continue;
    if (src.kind === "part" && tab.kind === "part" && (tab.state as PartTab).store.doc.id === id && ok((tab.state as PartTab).vault)) return (tab.state as PartTab).vault!.id;
    if (src.kind === "asm" && tab.kind === "asm" && (tab.state as AsmTab).doc.id === id && ok((tab.state as AsmTab).vault)) return (tab.state as AsmTab).vault!.id;
  }
  return null;
}

/** A part or assembly just saved to the vault takes its open drawings along (the drawing workspace and drawing tabs). */
async function drawingsIntoVault(modelId: string): Promise<void> {
  const cur = drawing.current;
  if (cur && !drawing.vault && modelVaultId(cur.source) === modelId) {
    const p = await drawing.packed();
    const tie = p && await vaultPanel.addBeside(modelId, p.name, p.data);
    if (tie) { drawing.setVault(tie); drawing.markSaved(); docs?.render(); }
  }
  for (const tab of docs?.tabs ?? []) {
    const st = tab.kind === "drawing" ? tab.state as DrawingTab | null : null;
    if (!st || st.vault || modelVaultId(st.store.doc.source) !== modelId) continue;
    const p = await drawing.packed(st);
    const tie = p && await vaultPanel.addBeside(modelId, p.name, p.data);
    if (tie) { st.vault = tie; st.store.markSaved(); docs?.render(); }
  }
}

/**
 * Pack and Go ▸ Include drawings: the drawings of these documents found in the drawing workspace, document tabs,
 * the open vault and the recent documents, one per drawing (nearest place first), named with the pack's options.
 */
async function drawingsOf(keys: ModelKey[], o?: PackNames): Promise<{ id: string; name: string; data: Uint8Array }[]> {
  const out = new Map<string, { name: string; data: Uint8Array }>();
  const ours = (src: Parameters<typeof drawingOf>[0]) => keys.some(k => drawingOf(src, k));
  const add = (id: string, f: { name: string; data: Uint8Array } | null) => { if (f && !out.has(id)) out.set(id, { name: packedName(f.name, o), data: f.data }); };
  const cur = drawing.current;
  if (cur && ours(cur.source)) add(cur.id, await drawing.packed());
  for (const tab of docs?.tabs ?? []) {
    const st = tab.kind === "drawing" ? tab.state as DrawingTab | null : null;
    if (st && ours(st.store.doc.source)) add(st.store.doc.id, await drawing.packed(st));
  }
  const v = vaultPanel.vault;
  if (v) {
    try {
      for (const f of await v.files()) {
        if (f.deleted || !isDrawingName(f.path)) continue;
        const bytes = await v.working(f.path) ?? await v.versionBytes(f.id, v.latest(f).n);
        const d = await peekDrawing(bytes.slice().buffer as ArrayBuffer);
        if (d && ours(d.source)) add(d.id, { name: f.path.split("/").at(-1)!, data: new Uint8Array(bytes) });
      }
    } catch { /* the vault folder went away */ }
  }
  const recent = await recentList();
  for (let i = 0; i < recent.length; i++) {
    if (!isDrawingName(recent[i].name)) continue;
    const file = (await recentFiles(i))?.find(x => isDrawingName(x.name));
    if (!file) continue;
    const buf = await file.arrayBuffer(), d = await peekDrawing(buf);
    if (d && ours(d.source)) add(d.id, { name: file.name, data: new Uint8Array(buf) });
  }
  return [...out].map(([id, f]) => ({ id, ...f }));
}

/** The open 3D document a drawing can belong to (File ▸ Open drawing), or null. */
function liveModelKey(): { key: ModelKey; name: string } | null {
  if (drawing.open) return null;
  if (modeller.active && modeller.store) return { key: { part: modeller.store.doc.id }, name: plainLabel(modeller.partName) || modeller.store.doc.name };
  if (asm.active && asm.doc) return { key: { asm: asm.doc.id }, name: asm.fileStem() };
  if (viewer.parts.length && !isPcbMode() && state.fileName) return { key: { file: state.fileName }, name: state.fileName };
  return null;
}

/**
 * File ▸ Open drawing: the drawing of the open part, assembly or model file, from the drawing workspace, a
 * document tab, the open vault or the recent documents. Several: the user picks one; none: offers New drawing.
 */
async function openDrawingOf() {
  const live = liveModelKey();
  if (!live) return;
  const { key, name } = live, found: FoundDrawing[] = [];
  const cur = drawing.current;
  if (cur && drawingOf(cur.source, key)) found.push({ id: cur.id, label: cur.name, where: "open", open: () => drawing.show() });
  for (const tab of docs?.tabs ?? []) {
    const st = tab.kind === "drawing" ? tab.state as DrawingTab | null : null;
    if (st && drawingOf(st.store.doc.source, key)) found.push({ id: st.store.doc.id, label: plainLabel(tab.label), where: "tab", open: () => docs!.activate(tab.id) });
  }
  const v = vaultPanel.vault;
  if (v) {
    try {
      for (const f of await v.files()) {
        if (f.deleted || !isDrawingName(f.path)) continue;
        const bytes = await v.working(f.path) ?? await v.versionBytes(f.id, v.latest(f).n);
        const d = await peekDrawing(bytes.slice().buffer as ArrayBuffer);
        if (d && drawingOf(d.source, key)) found.push({ id: d.id, label: f.path, where: "vault", open: async () => { await vaultPanel.openFile(f.id); } });
      }
    } catch { /* the vault folder went away: the other places still count */ }
  }
  const recent = await recentList();
  for (let i = 0; i < recent.length; i++) {
    if (!isDrawingName(recent[i].name)) continue;
    const fs = await recentFiles(i), file = fs?.find(x => isDrawingName(x.name));
    const d = file && await peekDrawing(await file.arrayBuffer());
    if (d && drawingOf(d.source, key)) found.push({ id: d.id, label: file!.name, where: "recent", open: () => openFiles(fs!) });
  }
  const list = uniqueDrawings(found);
  if (list.length === 1) { await list[0].open(); return; }
  if (!list.length) {
    if (await confirmModal(t("No drawing of {name} is open, in the vault or in the recent documents. Make a new drawing of it?", { name }), t("New drawing"), t("Open drawing"))) $("#new-drawing").click();
    return;
  }
  const pick = await pickDrawing(list, name);
  if (pick) await pick.open();
}

/** Lets the user pick one of several drawings of the model. */
function pickDrawing(list: FoundDrawing[], name: string): Promise<FoundDrawing | null> {
  let d = document.getElementById("drw-pick-dlg") as HTMLDialogElement | null;
  if (!d) {
    d = document.createElement("dialog");
    d.id = "drw-pick-dlg";
    d.className = "modal v-dlg";
    d.setAttribute("aria-labelledby", "drw-pick-title");
    document.body.appendChild(d);
    trapFocus(d, () => d!.open);
  }
  const dlg = d, where = { open: t("Open"), tab: t("In a tab"), vault: t("In the vault"), recent: t("Recent document") };
  const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  dlg.innerHTML = `<h3 id="drw-pick-title">${esc(t("Open drawing"))}</h3>`
    + `<p class="muted">${esc(t("Drawings of {name}:", { name }))}</p>`
    + `<div class="drw-pick-list">${list.map((x, i) => `<button class="btn" data-dp="${i}"><span translate="no">${esc(x.label)}</span> <span class="muted">${esc(where[x.where])}</span></button>`).join("")}</div>`
    + `<div class="row end"><button class="btn" data-a="cancel">${esc(t("Cancel"))}</button></div>`;
  return new Promise(res => {
    let picked: FoundDrawing | null = null;
    dlg.querySelectorAll<HTMLButtonElement>("[data-dp]").forEach(b => b.addEventListener("click", () => { picked = list[+b.dataset.dp!]; dlg.close(); }));
    dlg.querySelector("[data-a=cancel]")!.addEventListener("click", () => dlg.close());
    dlg.addEventListener("close", () => res(picked), { once: true });
    dlg.showModal();
    dlg.querySelector<HTMLButtonElement>("[data-dp]")?.focus();
  });
}

// ---------- document tabs (FR-DOC-003, FR-UI-120) ----------
/** The model file shown now (STEP/IGES/BREP/mesh), so its tab can open it again. */
let modelSrc: { name: string; data: ArrayBuffer } | null = null;
let pendingSrc: { name: string; data: ArrayBuffer } | null = null;
/** No 3D document: the start card again. */
function clearModelView() {
  resetForNewModel();
  viewer.clear();
  state.fileName = "";
  state.fileKey = "";
  modelSrc = null;
  document.title = "MöbiusCAD";
  setDoc("", "idle");
  // The status bar spoke of the closed model ("Exact geometry", "1 parts · 6 faces …"): nothing is open now.
  kernel.clear();
  $("#st-stats").textContent = "";
  buildTree();
  renderProps();
  $("#empty").hidden = false;
}
/** The camera a document tab was parked with, applied by its first show (FR-DOC-003). */
let tabView: ReturnType<Viewer["getView"]> | null = null;
const linked = new LinkedTabs(() => docs ?? null, modeller, asm);
docs = new DocTabs({
  changed: () => filesPanel?.tabsChanged(),
  handOver: tab => linked.handOver(tab),
  after: tab => linked.after(tab),
  shown: tab => linked.shown(tab),
  from: tab => linked.from(tab),
  view: () => {
    // the document leaves the screen: its picture for the start page, if the timer has not taken it yet
    if (pictureTimer) recentPicture(0, true);
    return $("#empty").hidden && viewer.parts.length ? viewer.getView() : null;
  },
  park(kind) {
    if (kind === "part") return modeller.park();
    // an unsaved document going into a tab is kept by the journal too (a part keeps itself when it closes)
    if (kind === "asm") { linked.beforePark(docs?.live3d ?? null); const j = asm.journalEntry(); if (j) journalKeep(j.doc, j.fileName); return asm.park(); }
    if (kind === "drawing") { const j = drawing.journalEntry(); if (j) journalKeep(j.doc, j.fileName); return drawing.park(); }
    const src = modelSrc;
    modelSrc = null;
    return src;
  },
  async resume(tab: DocTab) {
    linked.beforeShow(tab);
    tabView = tab.kind === "drawing" ? null : ((tab.view as typeof tabView) ?? null);
    if (tab.kind === "part") modeller.resume(tab.state as PartTab);
    else if (tab.kind === "asm") asm.resume(tab.state as AsmTab);
    else if (tab.kind === "drawing") await drawing.resume(tab.state as DrawingTab);
    else {
      const src = tab.state as { name: string; data: ArrayBuffer };
      modeller.close();
      asm.close();
      await openBuffer(src.data.slice(0), src.name);
      if (tabView && viewer.parts.length) viewer.setView(tabView, false);
      tabView = null;
    }
  },
  close(kind) {
    if (kind === "drawing") { drawing.park(); return; }
    // Closed for good: the recovery journal drops the document too.
    if (kind === "part") { const id = modeller.store?.doc.id; modeller.close(); if (id) journalDrop(id); }
    else if (kind === "asm") { const id = asm.doc?.id; asm.close(); if (id) journalDrop(id); }
    clearModelView();
  },
  // while the next file loads, the header already names it: the tab still on screen keeps its own name (desktop
  // test E17: opening a second model renamed the first one's tab)
  label: kind => (kind === "drawing" ? (drawing.title ? `${drawing.title}${drawing.vault ? ` · ${drawing.vault.label}` : ""}` : null) : docState[1] === "loading" ? null : docState[0] || null),
  dirty(tab) {
    const st = tab.state;
    if (tab.kind === "part") return st ? (st as PartTab).store.dirty : modeller.dirty;
    if (tab.kind === "asm") return st ? !isSnapOf((st as AsmTab).doc, (st as AsmTab).savedAt) : asm.dirty;
    if (tab.kind === "drawing") return st ? (st as DrawingTab).store.dirty : drawing.dirty;
    return false;
  },
  beforeClose(tab) {
    // The vault file behind the tab, live or parked: a check-in reminder when it is checked out here.
    const st = tab.state as { vault?: VaultTie | null } | null;
    const tie = st ? st.vault : tab.kind === "part" ? modeller.vault : tab.kind === "asm" ? asm.vault : tab.kind === "drawing" ? drawing.vault : null;
    return vaultPanel.closeReminder(tie);
  },
  forget(tab) {
    linked.closing(tab);
    // Closed without saving: no "recover unsaved work" entry for it later.
    const kept = tabDoc(tab);
    if (kept) journalDrop(kept.doc.id);
  },
}, $("#doc-tabs"));

/** The document behind a tab, parked or live (live ones only while unsaved), for the autosave journal. */
function tabDoc(tab: DocTab): { doc: JournalDoc; fileName: string } | null {
  const st = tab.state;
  if (tab.kind === "part") return st ? { doc: (st as PartTab).store.doc, fileName: (st as PartTab).fileName } : modeller.journalEntry();
  if (tab.kind === "asm") return st ? { doc: (st as AsmTab).doc, fileName: (st as AsmTab).fileName } : asm.journalEntry();
  if (tab.kind === "drawing") return st ? { doc: (st as DrawingTab).store.doc, fileName: (st as DrawingTab).fileName } : drawing.journalEntry();
  return null;
}
/** Every unsaved document: the live ones and the ones parked in tabs. */
function unsavedDocs(): { doc: JournalDoc; fileName: string }[] {
  const out = new Map<string, { doc: JournalDoc; fileName: string }>();
  for (const tab of docs?.dirtyTabs() ?? []) { const d = tabDoc(tab); if (d) out.set(d.doc.id, d); }
  for (const d of [modeller.journalEntry(), asm.journalEntry(), drawing.journalEntry()]) if (d) out.set(d.doc.id, d);
  return [...out.values()];
}
// No room in the browser to keep unsaved work: said once per document, so the person saves it to a file (FR-STO-003).
onJournalFull(name => toast(t("There is no room left in this browser to keep unsaved changes of {name}. Save it to a file now.", { name }), "warn"));
// Closing or reloading the window with unsaved work anywhere asks first, and keeps every unsaved document for recovery.
window.addEventListener("beforeunload", e => {
  const unsaved = unsavedDocs();
  if (!unsaved.length) return;
  for (const d of unsaved) journalKeep(d.doc, d.fileName);
  e.preventDefault();
});
// Assemblies and drawings are kept by the journal while open, like parts (a part keeps itself after each change).
{
  const last = new Map<string, string>();
  const tick = () => {
    const wait = autosaveDelay();
    window.setTimeout(tick, Math.max(3000, wait ?? 3000));
    if (wait === null) return;
    for (const d of [asm.journalEntry(), drawing.journalEntry()]) {
      if (!d) continue;
      const text = JSON.stringify(d.doc);
      if (last.get(d.doc.id) === text) continue;
      if (journalKeep(d.doc, d.fileName)) last.set(d.doc.id, text);
    }
  };
  window.setTimeout(tick, 3000);
}

/** File name and status (idle / loading / ready / error) in the header. */
/** The name the header shows. A part or assembly names itself as it opens, so its tab never carries the one before. */
let docState: [string, "idle" | "loading" | "ready" | "error"] = ["", "idle"];
function setDoc(name: string, st: "idle" | "loading" | "ready" | "error") {
  docState = [name, st];
  if (drawing?.open) { headDrawing(); docs?.render(); return; }
  const label = t({ idle: "no file open", loading: "loading", ready: "open", error: "could not open" }[st]);
  // A vault file's status (version, lifecycle state, check-out) goes in its own chip with a tooltip that spells it out.
  let tie: VaultTie | null = null;
  try { tie = st === "ready" ? liveVaultTie() : null; } catch { /* the controllers are not made yet */ }
  const at = tie ? name.indexOf(` · ${tie.label}`) : -1;
  const chip = $("#doc-vault");
  $("#doc-name").textContent = (at >= 0 ? name.slice(0, at) + name.slice(at + 3 + tie!.label.length) : name) || t("No file open");
  chip.hidden = at < 0;
  chip.textContent = at >= 0 ? tie!.label : "";
  $("#doc").title = name ? (at >= 0 ? `${$("#doc-name").textContent}\n${tie!.hint ?? tie!.label}` : `${name} (${label})`) : t("No file open");
  $("#doc").dataset.state = st;
  $("#doc-status").dataset.state = st;
  $("#doc-status").setAttribute("aria-label", t("Status: {s}", { s: label }));
  docs?.render();
}
/** Over a drawing the header names the drawing; the 3D document under it comes back with the view. */
function headDrawing() {
  if (!drawing?.open) return;
  const tie = drawing.vault, name = drawing.headName, chip = $("#doc-vault");
  $("#doc-name").textContent = name;
  chip.hidden = !tie;
  chip.textContent = tie?.label ?? "";
  $("#doc").title = tie ? `${name}\n${tie.hint ?? tie.label}` : name;
  $("#doc").dataset.state = $("#doc-status").dataset.state = "ready";
  $("#doc-status").setAttribute("aria-label", t("Status: {s}", { s: t("open") }));
}
// The header's own commands end the drawing's running one first, as the drawing bar's File button did.
$(".topbar").addEventListener("click", e => {
  if (drawing.open && (e.target as HTMLElement).closest("#file-btn, #new-part, #new-more, #vault-btn")) drawing.settle();
}, true);
/** The vault tie of the document shown in the header, if any. */
function liveVaultTie(): VaultTie | null {
  const k = fileMenuLive();
  return k === "drawing" ? drawing.vault : k === "part" && modeller.active ? modeller.vault : k === "asm" && asm.active ? asm.vault : null;
}
function setPcbMode(on: boolean) {
  $("#app").classList.toggle("gerber", on);
  // the status bar is shared: what the other view last said about its cursor goes
  $("#st-coord").textContent = ""; $("#st-snap").textContent = "";
  if (on) $("#back-pcb").hidden = true;
  panels.apply();
  if (on) $("#empty").hidden = true;
}
const isPcbMode = () => $("#app").classList.contains("gerber");

/** Opens the PCB's board body in the 3D model view, where the model tools (thickness, hole Ø, angles, sections, mass, STL) work on it. */
function openBoardModel() {
  const t0 = performance.now();
  const mesh = gerber.boardBody();
  if (!mesh) { toast(t("Open a board with an outline or layers first."), true); return; }
  const part = analyzeMesh(mesh);
  kernel.clear();
  showModel([part], { name: mesh.name, parts: [0], children: [] }, mesh.name, `sv:pcb:${mesh.name}:${gerber.thickness}`, t0);
  toast(t("Board body opened with the 3D model tools. Back to PCB returns to the layers."));
}

$("#back-pcb").addEventListener("click", () => {
  setPcbMode(true);
  document.title = `${gerber.name} · PCB · MöbiusCAD`;
  setDoc(gerber.name, "ready");
  gerber.render();
});

/** The package's board-face temperatures under the PCB view's layers (FRS-thermal FR-TMAP-040). */
const pcbThermal = new PcbThermal(gerber, () => thermal.palette());

/** Opens the shown map's Gerber set in the PCB view with the map's board-face temperatures under it. */
async function openPcbThermal(pkg: ThermalPackage, du = 0, dv = 0) {
  const set = boardGerbers.get(state.fileKey);
  if (!set) { toast(t("Open the board's Gerber set first: it goes under the map and into the PCB view."), "warn"); return; }
  await openPcb(set);
  if (!gerber.loaded) return;
  if (!pcbThermal.set(pkg, du, dv)) toast(t("The thermal package has no board faces to draw in the PCB view."), "warn");
}

/** A thermal package opened while the PCB view shows a board: its temperatures go under the layers. */
async function pcbThermalFrom(files: Map<string, Uint8Array>, name: string) {
  let pkg: Awaited<ReturnType<typeof readPackageAsking>>;
  try { pkg = await readPackageAsking(files, name); }
  catch (err) { toast(thermalErrorText(err, name), true); return; }
  if (!pkg) return;
  if (pkg.sourcesOnly) { toast(t("A heat-source table has no temperatures to draw: open the board's STEP and add it there."), "warn"); return; }
  if (pcbThermal.set(pkg)) toast(t("Board temperatures of {name} under the PCB layers.", { name: pkg.name }), "success");
  else toast(t("The thermal package has no board faces to draw in the PCB view."), "warn");
}

async function openPcb(files: File[] | { name: string; data: ArrayBuffer }[], append = false) {
  const list = await Promise.all(files.map(async f => (f instanceof File ? { name: f.name, data: await f.arrayBuffer() } : f)));
  if (!append) pcbThermal.set(null);
  ++loadToken;
  docs?.before3d();
  modeller.close();
  asm.close();
  if (!append) kernel.clear();
  setPcbMode(true);
  const label = list.length === 1 ? list[0].name : t("{n} PCB files", { n: list.length });
  setDoc(label, "loading");
  const ok = await gerber.load(list, append && gerber.loaded);
  if (!ok && !gerber.loaded) { setPcbMode(false); if (!viewer.parts.length) $("#empty").hidden = false; setDoc(label, "error"); return; }
  if (!append || !gerber.name) gerber.name = list.length === 1 ? list[0].name : setName(list.map(f => f.name));
  document.title = `${gerber.name} · PCB · MöbiusCAD`;
  setDoc(gerber.name, "ready");
  pcbStats();
  hint("pcb");
}
gerber.onChange(() => { if (gerber.is3d) hint("pcb3d"); });
$("#tree-search").addEventListener("focus", () => hint("tree"));
function pcbStats() {
  const n = gerber.layers.length;
  $("#st-stats").textContent = `${t("{n} layer|{n} layers", { n })} · ${t("{n} objects", { n: gerber.layers.reduce((s, l) => s + l.L.objs.length, 0).toLocaleString() })}`;
}

const is3dName = (n: string) => /\.(step|stp|p21|iges|igs|brep|stl|obj|3mf|glb|gltf|sldprt|sldasm)$/i.test(n);

/** Opens dropped or chosen files: one 3D model, an SLDASM assembly with its parts, or any number of PCB layers / zips. */
async function openFiles(files: File[], main?: File) {
  if (!files.length) return;
  // plugins (FR-SC-071): each asks before it is installed; the rest opens as usual
  {
    const plg = files.filter(f => isPluginFile(f.name));
    if (plg.length) {
      await (await import("./script/pluginUi")).installPluginFiles(plg);
      files = files.filter(f => !plg.includes(f));
      if (!files.length) return;
    }
  }
  // simulation results (.mcadres): the model opened with them first, then they go onto it
  {
    const res = files.filter(f => f.name.toLowerCase().endsWith(RESULTS_EXT));
    if (res.length) {
      const rest = files.filter(f => !res.includes(f));
      if (rest.length) await openFiles(rest);
      for (const f of res) await openResults(f);
      return;
    }
  }
  // A thermal package (a ZIP with a manifest, or its loose files), alone or with the board's STEP.
  {
    const th = await thermalFilesOf(files);
    if (th) {
      void recentAdd(files.map(f => ({ name: f.name, data: f })));
      const step = th.rest.find(f => /\.(step|stp)$/i.test(f.name));
      // the PCB view on screen: the package's board temperatures go under its layers (FR-TMAP-040)
      if (!step && isPcbMode() && gerber.loaded && !(await pcbFilesOf(th.rest)).length) { await pcbThermalFrom(th.files, th.name); return; }
      // the board's Gerber set opened with them goes under the map (FR-TBRD-020)
      const pcb = await pcbFilesOf(th.rest);
      if (pcb.length && step) boardGerbers.set(`sv:m:${step.name}:${step.size || ""}`, await gerberData(pcb));
      await openThermal(th.files, th.name, step, th.zip);
      if (pcb.length && !step) await useBoardGerber(await gerberData(pcb));
      return;
    }
  }
  // several plain models, parts or drawings (picked together, given on the command line, or a dropped folder): each
  // its own document tab, as a CAD app opens them (desktop tests B8 and E17: only the first opened)
  {
    const plain = files.filter(f => (is3dName(f.name) && !isSldName(f.name)) || modeller.isPartName(f.name) || isDrawingName(f.name));
    // a .txt is a drill file only when its content says so (a folder's readme is not a board)
    const board = (await pcbFilesOf(files)).filter(f => !/\.txt$/i.test(f.name) || f.size > 0);
    let drill = false;
    for (const f of board.filter(f => /\.txt$/i.test(f.name))) if (sniff(new Uint8Array(await f.slice(0, 8192).arrayBuffer()))) drill = true;
    if (plain.length > 1 && !files.some(f => asm.isAsmName(f.name)) && !board.some(f => !/\.txt$/i.test(f.name)) && !drill) {
      for (const f of plain) await openFiles([f]);
      return;
    }
  }
  // File ▸ recent documents: the main file first (a drawing, part or assembly, else the biggest 3D model).
  {
    const main = files.find(f => isDrawingName(f.name) || modeller.isPartName(f.name) || asm.isAsmName(f.name)) ?? files.filter(f => is3dName(f.name)).sort((a, b) => b.size - a.size)[0] ?? files[0];
    void recentAdd([main, ...files.filter(f => f !== main)].map(f => ({ name: f.name, data: f })));
  }
  const drawingFile = files.find(f => isDrawingName(f.name));
  if (drawingFile) return drawing.openFile(drawingFile, handleOf(drawingFile));
  // an assembly picked with its part files (its whole folder): the assembly opens, the parts are its references
  const asmFile = files.find(f => asm.isAsmName(f.name));
  if (asmFile) { if (!(await toOpenTab(asmFile, "asm"))) await asm.openFile(asmFile, handleOf(asmFile)); return; }
  const partFile = files.find(f => modeller.isPartName(f.name));
  if (partFile) { if (!(await toOpenTab(partFile, "part"))) await modeller.openFile(partFile, handleOf(partFile)); return; }
  const sw = files.filter(f => isSldName(f.name));
  if (sw.length) return openSldFiles(sw, main);
  const model = files.find(f => is3dName(f.name));
  if (model && files.length === 1) return openFile(model);
  const pcb = await pcbFilesOf(files);
  // a board's STEP with its Gerber set: the STEP opens and keeps the set for its thermal map and studies (FR-TBRD-020)
  if (pcb.length && model && /\.(step|stp|iges|igs|brep)$/i.test(model.name)) {
    boardGerbers.set(`sv:m:${model.name}:${model.size || ""}`, await gerberData(pcb));
    await openFile(model);
    toast(t("Gerber files kept with {name}: they go under its thermal map and give a board study its copper.", { name: model.name }), "success");
    return;
  }
  if (pcb.length) return openPcb(pcb);
  if (model) return openFile(model);
  return openFile(files[0]);
}

/** A results file opened on its own or with its model: its studies come back on that part or assembly. */
async function openResults(f: File) {
  const bytes = new Uint8Array(await f.arrayBuffer()), head = await resultsHead(bytes);
  if (!head) { toast(t("Could not open {name}: {err}", { name: f.name, err: t("Not a MöbiusCAD results file.") }), true); return; }
  const live = asm.active ? asm.doc : modeller.active ? modeller.store?.doc ?? null : null;
  const n = await takeResults(head.doc, bytes);
  if (live?.id === head.doc) toast(t("Simulation results read from {name}: {n} study|Simulation results read from {name}: {n} studies", { name: f.name, n }), "success");
  else toast(t("These results belong to {model}. They show when it is opened.", { model: head.model }), "warn");
}

// ---------- loading ----------
let worker = new ImportWorker();
/**
 * An import that left OpenCASCADE's WASM memory past this (bytes) replaces the import worker: the memory never
 * shrinks, and a 108 MB STEP kept about 1.5 GB of it after its tab was closed.
 */
const IMPORT_RECYCLE = 512 * 1048576;
let loadToken = 0;
// Get OpenCASCADE (≈3 MB compressed) loaded and warmed up while the user picks a file.
{
  const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
  const warm = () => { if (!loadToken) worker.postMessage({ kind: "warm", occtBase: new URL("occt/", document.baseURI).href }); };
  if (!saveData) "requestIdleCallback" in window ? requestIdleCallback(warm, { timeout: 3000 }) : setTimeout(warm, 1500);
  // Then the full kernel (50 MB, 3–5 s to set up): parts, assemblies and the exact pass of a STEP file
  // take this spare worker, so even the first document opens without waiting for that set-up.
  if (!new URLSearchParams(location.search).has("nokernel")) {
    const base = new URL("occt/", document.baseURI).href;
    // Its download (13 MB on a first visit) starts as soon as the page's own start-up is over, not with the worker
    // 2 s later. Not before: compiling it beside the start-up showed the app 0.2 s later in Chromium and 0.75 s
    // later in the desktop app's WebKit.
    if (sparesOn()) setTimeout(() => { compile(base).catch(() => { /* the first document asks again */ }); }, 0);
    setTimeout(() => warmSpare(base), 2000);
  }
}

/**
 * SLDPRT / SLDASM: the kernel worker reads the X_T model inside each part,
 * places an assembly's parts and hands back STEP, which then opens as usual.
 * An assembly needs its part files dropped with it (or its whole folder).
 */
async function openSldFiles(files: File[], picked?: File) {
  // the assembly clicked in the Files panel, else the biggest one
  const asm = files.filter(f => /\.sldasm$/i.test(f.name)).sort((a, b) => Number(b === picked) - Number(a === picked) || b.size - a.size);
  const main = asm[0] ?? files[0];
  const name = main.name;
  if (kernelOff) { toast(t("SLDPRT/SLDASM files need the geometry kernel, which is turned off (?nokernel)."), true); return; }
  ++loadToken;
  const token = loadToken;
  restoreEmpty();
  setDoc(name, "loading");
  setLoading(true, t("Reading the SLDPRT/SLDASM model in {name}…", { name }), 5);
  const parts = asm.length ? files : [main];
  if (!asm.length && files.length > 1) toast(t("Opening {name}. Open one part at a time, or drop the assembly with its parts.", { name }));
  let res: Awaited<ReturnType<typeof kernel.sldToStep>>;
  try {
    res = await kernel.sldToStep(await Promise.all(parts.map(async f => ({ name: f.name, buffer: await f.arrayBuffer() }))), name);
  } catch (err) {
    if (token !== loadToken) return;
    setLoading(false);
    setDoc(name, "error");
    toast(t("Could not open {name}: {err}", { name, err: t((err as Error).message) }), true);
    return;
  }
  if (token !== loadToken) return;
  const { bytes, report } = res;
  if (!bytes) {
    setLoading(false);
    setDoc(name, "error");
    if (report.missing.length) toast(t("{name} needs its part files: drop the assembly together with its parts, or the whole folder.", { name }), true);
    else toast(t("No geometry could be read from {name}.", { name }), true);
    if (report.preview) showPreview(report.preview, name);
    return;
  }
  await openBuffer(bytes.buffer as ArrayBuffer, name);
  // openBuffer takes the next load token itself; anything beyond that is a newer file.
  if (loadToken !== token + 1) return;
  if (report.missing.length) toast(t("{n} part file is missing and left out: {list}. Drop the assembly together with its parts, or the whole folder.|{n} part files are missing and left out: {list}. Drop the assembly together with its parts, or the whole folder.|{n} part files are missing and left out: {list}. Drop the assembly together with its parts, or the whole folder.", { n: report.missing.length, list: listNames(report.missing) }), "warn");
  else if (report.failedFaces) toast(t("{n} face could not be rebuilt and is left out.|{n} faces could not be rebuilt and are left out.|{n} faces could not be rebuilt and are left out.", { n: report.failedFaces }), "warn");
  else if (report.empty.length) toast(t("{n} part could not be read and is left out: {list}.|{n} parts could not be read and are left out: {list}.|{n} parts could not be read and are left out: {list}.", { n: report.empty.length, list: listNames(report.empty) }), "warn");
  else if (report.inexactFaces) toast(t("{n} face could not be rebuilt exactly: the volume and area shown may be off.|{n} faces could not be rebuilt exactly: the volume and area shown may be off.|{n} faces could not be rebuilt exactly: the volume and area shown may be off.", { n: report.inexactFaces }), "warn");
  if (report.notes.length) console.info("SLDPRT/SLDASM import notes:", report.notes);
}
const listNames = (a: string[]) => (a.length > 4 ? `${a.slice(0, 4).join(", ")} (+${a.length - 4})` : a.join(", "));

/** The authoring CAD app's own thumbnail of a file whose geometry could not be read. */
function showPreview(png: Uint8Array, name: string) {
  const box = $("#empty .empty-preview");
  const url = URL.createObjectURL(new Blob([png as BlobPart], { type: "image/png" }));
  box.innerHTML = "";
  const h = document.createElement("h2");
  h.textContent = t("Preview of {name}", { name });
  const img = document.createElement("img");
  img.className = "sw-preview";
  img.src = url;
  img.alt = t("Preview of {name}", { name });
  const p = document.createElement("p");
  p.textContent = t("This is the picture the CAD app saved in the file. Its geometry could not be read, so nothing can be measured.");
  const b = document.createElement("button");
  b.className = "btn primary";
  b.textContent = t("Choose files…");
  b.addEventListener("click", openPicker);
  box.append(h, img, p, b);
  box.hidden = false;
  $("#empty .empty-main").hidden = true;
  $("#empty").hidden = false;
}
function restoreEmpty() {
  const box = $("#empty .empty-preview");
  if (box.hidden) return;
  box.hidden = true;
  box.innerHTML = "";
  $("#empty .empty-main").hidden = false;
}

/** The 3D view as a small picture (no drawing or PCB over it), centred in w × h; `fill` = cut to fill it. */
function viewPicture(W: number, H: number, fill = false): HTMLCanvasElement | null {
  if (drawing.open || isPcbMode() || !viewer.parts.length || !$("#empty").hidden) return null;
  const src = viewer.renderer.domElement;
  viewer.tint.without(() => viewer.render());
  if (!src.width || !src.height) return null;
  const k = (fill ? Math.max : Math.min)(W / src.width, H / src.height);
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const w = src.width * k, h = src.height * k;
  c.getContext("2d")!.drawImage(src, (W - w) / 2, (H - h) / 2, w, h);
  return c;
}
/** Keeps the live document's picture with its recent entry: a while after it shows, and when it is saved. */
let pictureTimer = 0;
function recentPicture(wait = 2500, now = false) {
  clearTimeout(pictureTimer);
  const take = () => {
    pictureTimer = 0;
    const name = plainLabel(docs?.active?.label ?? "");
    if (!name || (viewer.animating && !now)) { if (name) recentPicture(600); return; }
    // a command, a sketch or an analysis plot on screen is not how the document looks
    if ($("#app").matches(".mc-cmd, .sketching")) return;
    const c = viewPicture(480, 300, true);
    if (c) void recentThumb(name, c.toDataURL("image/webp", 0.82));
  };
  if (now) take(); else pictureTimer = window.setTimeout(take, wait);
}

/** Start screen: the recent documents (File ▸ recent list), opened with one click. */
const RECENT_SHOWN = 8;
async function renderStartRecent() {
  const box = document.getElementById("empty-recent");
  if (!box) return;
  const list = (await recentList()).slice(0, RECENT_SHOWN);
  if (!list.length) { box.innerHTML = `<div class="empty-none">${esc(t("No recent documents yet."))}</div>`; return; }
  const EXT = (n: string) => (/\.([a-z0-9]+)$/i.exec(n)?.[1] ?? "").toLowerCase();
  const pic = (n: string) => { const e = EXT(n); return icon(e === "mcadprt" ? "part" : e === "mcadasm" || e === "sldasm" ? "assembly" : e === "mcaddrw" ? "drawing" : /^(zip|gbr|ger|drl|g[tb][lso]|gko)$/.test(e) ? "board" : "body", 56); };
  const when = (at: number) => {
    const d = new Date(at), now = new Date();
    return d.toDateString() === now.toDateString() ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString();
  };
  // the kind is a word before the dot only: the name keeps its ending, which says the rest
  box.innerHTML = list.map((r, i) => `<button class="empty-rec" data-recent="${i}" title="${esc(`${r.name}${r.count > 1 ? ` (+${r.count - 1})` : ""} · ${new Date(r.at).toLocaleString()}`)}"><span class="pic" aria-hidden="true">${r.thumb && /^data:image\//.test(r.thumb) ? `<img src="${esc(r.thumb)}" alt="" />` : pic(r.name)}</span><span class="nm"><span translate="no">${esc(r.name)}</span>${r.count > 1 ? ` <span class="muted">+${r.count - 1}</span>` : ""}</span><span class="when">${esc(when(r.at))}${r.vault ? ` · <span class="rec-vault">${esc(t("in vault {name}", { name: r.vault.vault }))}</span>` : ""}</span></button>`).join("");
  box.querySelectorAll<HTMLElement>("[data-recent]").forEach(b => b.addEventListener("click", async () => {
    if (!await openRecent(+b.dataset.recent!)) void renderStartRecent();
  }));
}

/**
 * Opens the i-th recent document. One that came from a vault opens through that vault, tied to its vault file;
 * when the vault or the file is gone, the copy kept with the recent list opens instead. False = no such entry.
 */
async function openRecent(i: number): Promise<boolean> {
  const e = await recentItem(i);
  if (!e) { toast(t("That document is no longer in the recent list."), true); return false; }
  if (e.vault) {
    if (await vaultPanel.openRecent(e.vault)) return true;
    toast(t("Could not open it from the vault {vault}: opened the copy kept with the recent documents.", { vault: e.vault.vault }), "warn");
  }
  await openFiles(e.files);
  return true;
}
const syncHome = () => $("#app").classList.toggle("home", !$("#empty").hidden);
syncHome();
new MutationObserver(() => { syncHome(); if (!$("#empty").hidden) void renderStartRecent(); }).observe($("#empty"), { attributes: true, attributeFilter: ["hidden"] });
onLangChange(() => void renderStartRecent());
void renderStartRecent();

async function openFile(file: File) {
  const buffer = await file.arrayBuffer();
  // desktop app: the native reader reads the file from its path, so the page never sends the bytes over
  const path = (handleOf(file) as { path?: string } | null)?.path;
  if (path) bufferPaths.set(buffer, path);
  await openBuffer(buffer, file.name);
}

/** An import error in words: an OpenCASCADE exception reaches the page as a bare object or number. */
function readerMessage(err: Error) {
  const m = err.message ?? "";
  return !m || /^\[object|^\d+$|Exception/.test(m) ? "OpenCASCADE could not read this file." : m;
}

/** Runs the import worker on one request; null when it failed (the error is shown). */
let importSeq = 0;
function runImport(name: string, msg: unknown, transfer: Transferable[], onError?: (err: Error) => void) {
  const seq = ++importSeq;
  return new Promise<{ parts: PartData[]; tree: TreeNode; timing?: Record<string, number> }>((resolve, reject) => {
    worker.onmessage = (e: MessageEvent) => {
      const d = e.data;
      if (d.type === "progress") setLoading(true, t(d.text, d.params), d.pct);
      else if (d.type === "done") resolve(d);
      else if (d.type === "idle") {
        // only when no later request went to the worker meanwhile
        if (d.heap > IMPORT_RECYCLE && d.id === seq && seq === importSeq) { worker.terminate(); worker = new ImportWorker(); }
      }
      else reject(new Error(d.text));
    };
    worker.postMessage({ ...(msg as object), id: seq, cacheLimit: cacheLimit() }, transfer);
  }).catch(err => {
    if (onError) { onError(err); return null; }
    setLoading(false); setDoc(name, "error"); toast(t("Could not open {name}: {err}", { name, err: t(err.message) }), true); return null;
  });
}

type Imported = { parts: PartData[]; tree: TreeNode; timing?: Record<string, number> };
/** A STEP file at least this big (bytes) is read in pieces on several cores (src/stepSplit.ts). */
const SPLIT_OVER = 8 * 1048576;
/** How many pieces a STEP file is read in: 0 = whole. `?split=<n>` forces n pieces, `?nosplit` turns it off. */
function splitPieces(name: string, size: number) {
  if (!/\.(step|stp)$/i.test(name)) return 0;
  const q = new URLSearchParams(location.search);
  if (q.has("nosplit")) return 0;
  const forced = Number(q.get("split"));
  if (forced >= 2) return Math.min(8, forced);
  const cores = navigator.hardwareConcurrency || 2;
  if (size < SPLIT_OVER || cores < 4) return 0;
  // one core stays with the page and the exact-geometry read
  return Math.min(4, cores - 1);
}
/** Runs one request on a worker of its own; rejects with the worker's error text. */
function importOn(w: Worker, msg: object, transfer: Transferable[], progress: (pct: number) => void) {
  return new Promise<Imported>((resolve, reject) => {
    w.onmessage = (e: MessageEvent) => {
      const d = e.data;
      if (d.type === "progress") progress(d.pct ?? 0);
      else if (d.type === "done") resolve(d);
      else if (d.type === "error") reject(new Error(d.text));
    };
    w.postMessage(msg, transfer);
  });
}
/** Splitting stats of the last open, for `?debug` and the tests. */
let lastSplit: { pieces: number; reason?: string; ms: number } | null = null;
/**
 * Reads a STEP/IGES/BREP file: a big STEP file is cut into pieces that several import workers read at once,
 * and their meshes and trees are joined into what one read gives (same order, so exact values still match);
 * anything else, or a file that does not split well, goes to the one import worker as before.
 */
/** Desktop app: the path each opened file's bytes were read from (the native reader reads it there). */
const bufferPaths = new WeakMap<ArrayBuffer, string>();

async function importModel(name: string, buffer: ArrayBuffer, occtBase: string, quality: string, key: string | null, onError?: (err: Error) => void): Promise<Imported | null> {
  // desktop app: its native reader when it answers (the worker asks; `?nonative` = WebAssembly only)
  const native = nativeWanted() !== false;
  const path = bufferPaths.get(buffer);
  const whole = (b: ArrayBuffer) => runImport(name, { buffer: b, name, occtBase, quality, cacheKey: key, native, path }, [b], onError);
  // the native reader takes the file whole (it meshes on every core and has no heap limit); cutting a big file
  // into pieces in the page first only costs memory there (a 228 MB file ran the desktop page out of it)
  const k = native && await nativeImportOn() ? 0 : splitPieces(name, buffer.byteLength);
  if (k < 2) return whole(buffer);
  const seq = ++importSeq;
  setLoading(true, t("Cutting {name} into {n} parts to read at once…", { name, n: k }), 3);
  const sp = await new Promise<{ buffer: ArrayBuffer; pieces: ArrayBuffer[] | null; reason?: string; ms: number }>(resolve => {
    worker.onmessage = (e: MessageEvent) => { if (e.data.type === "split") resolve(e.data); };
    worker.postMessage({ kind: "split", buffer, pieces: k, maxShare: new URLSearchParams(location.search).has("split") ? 1 : undefined, id: seq }, [buffer]);
  });
  lastSplit = { pieces: sp.pieces?.length ?? 0, reason: sp.reason, ms: sp.ms };
  if (!sp.pieces) return whole(sp.buffer);
  const t0 = performance.now();
  const helpers = sp.pieces.slice(1).map(() => new ImportWorker());
  const workers = [worker, ...helpers];
  const pct = sp.pieces.map(() => 0);
  const shown = () => setLoading(true, t("Reading {name} on {n} cores…", { name, n: workers.length }), 5 + 0.9 * pct.reduce((a, b) => a + b, 0) / pct.length);
  shown();
  try {
    const res = await Promise.all(sp.pieces.map((b, i) => importOn(workers[i], { buffer: b, name, occtBase, quality, cacheKey: null, id: seq, native }, [b], p => { pct[i] = p; shown(); })));
    type Raw = { name: string; meshes: number[]; children: Raw[] };
    const raw = (n: TreeNode): Raw => ({ name: n.name, meshes: n.parts, children: n.children.map(raw) });
    const back = (n: Raw): TreeNode => ({ name: n.name, parts: n.meshes, children: n.children.map(back) });
    const j = joinTrees(res.map(r => raw(r.tree)));
    if (!j) throw new Error("pieces differ");
    const parts = j.from.map(([q, m]) => res[q].parts[m]);
    const tree = back(j.tree);
    const timing: Record<string, number> = { split: sp.ms, pieces: res.length, read: performance.now() - t0 };
    for (const r of res) timing.heap = Math.max(timing.heap ?? 0, r.timing?.heap ?? 0);
    void cachePut(key, { parts, tree });
    return { parts, tree, timing };
  } catch (err) {
    // a piece failed or the pieces did not join: read the file whole, as before
    lastSplit.reason = err instanceof Error ? err.message : String(err);
    worker.terminate(); worker = new ImportWorker();
    return whole(sp.buffer);
  } finally {
    for (const h of helpers) h.terminate();
    // the WASM memory of a big read never shrinks: start the import worker over
    if (worker === workers[0]) { worker.terminate(); worker = new ImportWorker(); }
  }
}

/** STL, OBJ or 3MF: triangles only, grouped into faces so the measuring tools work. No B-rep, so no exact values or STEP. */
async function openMesh(buffer: ArrayBuffer, name: string) {
  pendingSrc = { name, data: buffer.slice(0) };
  const token = ++loadToken;
  kernel.clear();
  setDoc(name, "loading");
  setLoading(true, t("Reading {name}…", { name }), 2);
  state.meta = null;
  const t0 = performance.now();
  // Opened before: the faces found then come from the disk cache.
  const key = await cacheKey("import", pendingSrc.data, "mesh");
  let result: Awaited<ReturnType<typeof runImport>> | undefined = await cacheGet(key);
  if (token !== loadToken) return;
  if (!result) {
    let meshes;
    try { meshes = await parseMesh(buffer, name); }
    catch (err) { setLoading(false); setDoc(name, "error"); toast(t("Could not open {name}: {err}", { name, err: t((err as Error).message) }), true); return; }
    result = await runImport(name, { kind: "mesh", name, meshes, cacheKey: key }, meshes.flatMap(m => (m.idx ? [m.pos.buffer, m.idx.buffer] : [m.pos.buffer])));
  }
  if (!result || token !== loadToken) return;
  setLoading(true, t("Building scene…"), 97);
  await new Promise(r => setTimeout(r, 0));
  showModel(result.parts, result.tree, name, `sv:m:${name}:${buffer.byteLength || ""}`, t0);
  showKernelStatus();
  toast(t("Mesh file: faces are found from the triangles, sizes in millimetres. To edit it as a solid or export STEP, use File ▸ Make part from model."));
}

// ---------- board thermal maps (FRS-thermal section 7) ----------
/** The files of a thermal package inside a ZIP, or null when the ZIP is something else (a Gerber set, say). */
async function thermalZip(buffer: ArrayBuffer): Promise<Map<string, Uint8Array> | null> {
  try {
    const files = await unzipLimited(buffer, 1024 ** 3);
    return findManifest(files) ? files : null;
  } catch { return null; }
}
/** A thermal package among opened files: a ZIP holding a manifest, or the manifest (or a lone .vtu) with its files. */
async function thermalFilesOf(files: File[]): Promise<{ files: Map<string, Uint8Array>; name: string; rest: File[]; zip?: ArrayBuffer } | null> {
  for (const f of files) {
    if (!/\.zip$/i.test(f.name)) continue;
    const buf = await f.arrayBuffer();
    const th = await thermalZip(buf);
    if (th) return { files: th, name: f.name.replace(/\.zip$/i, ""), rest: files.filter(x => x !== f), zip: buf };
  }
  const manifest = files.find(f => /-thermal\.json$/i.test(f.name)), vtu = files.filter(f => /\.vtu$/i.test(f.name));
  if (!manifest && !vtu.length) {
    // a heat-source table alone (FR-TPKG-015): powers for a study, no map
    for (const f of files.filter(x => /\.csv$/i.test(x.name) && x.size < 64 * 1024 * 1024)) {
      const data = new Uint8Array(await f.arrayBuffer());
      if (isSourcesCsv(new TextDecoder().decode(data.subarray(0, 4096)))) return { files: new Map([[f.name, data]]), name: f.name.replace(/(-heat-sources)?\.csv$/i, ""), rest: files.filter(x => x !== f) };
    }
  }
  if (!manifest && vtu.length !== 1) return null;
  const own = files.filter(f => /\.(vtu|json|csv|png|txt)$/i.test(f.name));
  const map = new Map<string, Uint8Array>();
  for (const f of own) map.set(f.name, new Uint8Array(await f.arrayBuffer()));
  return { files: map, name: (manifest ?? vtu[0]).name.replace(/(-thermal)?\.(json|vtu)$/i, ""), rest: files.filter(f => !own.includes(f)) };
}
/**
 * Opens a thermal package: with the board's STEP (picked with it, or inside the package) the STEP opens and the map
 * goes on it; with a model file already on screen the map is attached to that; alone, its own mesh is the model.
 */
/**
 * The thermal package each model file's map came from, by the file's key (FRS-thermal FR-TPKG-006), so Pack and Go
 * puts it beside the STEP. Kept for parked tabs too.
 */
const thermalSrcs = new Map<string, { name: string; data: Uint8Array }>();
/**
 * The board's Gerber set by model file key (FRS-thermal FR-TBRD-020): opened or dropped with the STEP, found beside it
 * in the vault, or put under its thermal map. It goes under the map, gives a board study its copper and goes with the
 * STEP in Pack and Go.
 */
type GerberSet = { name: string; data: ArrayBuffer }[];
const boardGerbers = new Map<string, GerberSet>();
/** The files among `files` that are PCB layers, drill files or zips of them. */
async function pcbFilesOf(files: File[]): Promise<File[]> {
  const out: File[] = [];
  for (const f of files) {
    // our own documents are ZIP files too, as a zipped Gerber set is
    if (is3dName(f.name) || modeller.isPartName(f.name) || asm.isAsmName(f.name) || isDrawingName(f.name)) continue;
    if (isPcbName(f.name) || sniff(new Uint8Array(await f.slice(0, 8192).arrayBuffer()))) out.push(f);
  }
  return out;
}
const gerberData = (fs: File[]): Promise<GerberSet> => Promise.all(fs.map(async f => ({ name: f.name, data: await f.arrayBuffer() })));
/** The model file on screen is a STEP/IGES/BREP that can carry a board's Gerber set. */
const boardModelShown = () => state.fileKey.startsWith("sv:m:") && !isPcbMode() && viewer.parts.length > 0 && !$("#app").classList.contains("model") && !$("#app").classList.contains("asm");
/**
 * Puts a Gerber set on the board on screen: the board of the active thermal study of an assembly, else the model's
 * thermal map (or kept for it). False when nothing on screen takes it.
 */
async function useBoardGerber(set: GerberSet): Promise<boolean> {
  const boards = boardsShown();
  if (boards.length === 1) return sim.readGerber(boards[0], set);
  if (boards.length > 1) { toast(t("This study has several circuit boards: use Copper from Gerber… on the board's row."), "warn"); return true; }
  if (!boardModelShown()) return false;
  if (thermal.has()) return thermal.addGerberData(set);
  boardGerbers.set(state.fileKey, set);
  toast(t("Gerber files kept with {name}: they go under its thermal map and give a board study its copper.", { name: state.fileName }), "success");
  return true;
}
/** The circuit boards of the thermal study of the assembly on screen. */
const boardsShown = () => (asm.active && $("#app").classList.contains("asm") ? sim.boardComps() : []);
/**
 * A part or assembly file that is open already (same file name, same document) goes to its tab instead of opening a
 * second copy, as in other CAD apps. A clean tab whose document differs from the file takes the file's version in
 * place; a tab with unsaved changes keeps them. False = not open.
 */
/**
 * The assembly wrote its part files: a parked tab of one of those parts that has no file of its own (or the same
 * file name) saves to that file from now on, and is clean when it holds what was written.
 */
function tiePartTabs(files: { id: string; json: string; name: string; handle: FileSystemFileHandle }[]) {
  for (const tab of docs?.tabs ?? []) {
    if (tab.kind !== "part" || !tab.state) continue;
    const st = tab.state as PartTab, f = files.find(x => x.id === st.store.doc.id);
    if (!f || (st.handle && st.fileName.toLowerCase() !== f.name.toLowerCase())) continue;
    st.handle = f.handle;
    st.fileName = f.name;
    tab.label = f.name;
    if (toJson(st.store.doc) === f.json) st.store.markSavedQuiet();
  }
  docs?.render();
}

async function toOpenTab(f: File, kind: "part" | "asm"): Promise<boolean> {
  if (!docs) return false;
  const name = f.name.toLowerCase();
  const tabs = docs.tabs.filter(x => x.kind === kind);
  if (!tabs.length) return false;
  const data = await f.arrayBuffer();
  let doc: { id: string };
  try { doc = kind === "part" ? await unpackPart(data.slice(0)) : await unpackAsm(data.slice(0)); } catch { return false; }
  const docOf = (tab: DocTab): { doc: { id: string } | null; file: string } => {
    if (kind === "part") {
      const st = tab.state as PartTab | null, live = st ? null : modeller.openPart();
      return st ? { doc: st.store.doc, file: st.fileName } : { doc: live?.doc ?? null, file: live?.fileName ?? "" };
    }
    const st = tab.state as AsmTab | null;
    return st ? { doc: st.doc, file: st.fileName } : { doc: asm.doc, file: asm.doc ? asm.title : "" };
  };
  // the live one first: a part opened from an assembly shares its file with the part's own (parked) tab
  const tab = [...tabs].sort((a, b) => Number(!!a.state) - Number(!!b.state)).find(x => { const o = docOf(x); return o.doc?.id === doc.id && o.file.toLowerCase() === name; });
  if (!tab) return false;
  const same = toJson(docOf(tab).doc) === toJson(doc), dirty = docs.dirtyTabs().includes(tab);
  if (docs.active !== tab) await docs.activate(tab.id);
  // a document that lives in its assembly keeps the assembly's version rather than being read again
  const fromAsm = !!tab.links?.length && !linked.hasFile(tab);
  if (!same && !dirty && fromAsm) toast(t("{name} is open already, from its assembly.", { name: f.name }));
  else if (!same && !dirty) {
    await docs.replacing(async () => { if (kind === "part") await modeller.openFile({ name: f.name, data }); else await asm.openFile({ name: f.name, data }); });
    toast(t("{name} is open already: its tab now shows the file's version.", { name: f.name }));
  } else {
    // its part files may have changed meanwhile: read them again, as switching to its tab does
    if (kind === "asm") void asm.refreshRefs();
    toast(dirty && !same ? t("{name} is open already, with unsaved changes: they are kept.", { name: f.name }) : t("{name} is open already.", { name: f.name }));
  }
  return true;
}

/** Gerber sets that came inside a thermal package: Pack and Go does not add them again beside it. */
const packagedGerbers = new WeakSet<GerberSet>();
/** The board's Gerber set inside a thermal package: the files in its `gerber/` folder (FR-TBRD-020), or null. */
function packageGerber(files: Map<string, Uint8Array>, folder?: string): GerberSet | null {
  const set: GerberSet = [], dir = (folder ?? "").replace(/^\.?\/+|\/+$/g, "").toLowerCase();
  for (const [n, d] of files) {
    const m = dir ? (n.toLowerCase().startsWith(`${dir}/`) ? [n, n.slice(dir.length + 1)] : null) : /^(?:.*\/)?gerbers?\/(.+)$/i.exec(n);
    if (m && !m[1].endsWith("/") && d.byteLength) set.push({ name: m[1].replace(/^.*\//, ""), data: d.slice().buffer as ArrayBuffer });
  }
  if (!set.length) return null;
  packagedGerbers.add(set);
  return set;
}
/** A Gerber set kept for the model goes under its map once one is attached. */
async function knownGerberUnderMap() {
  const g = boardGerbers.get(state.fileKey);
  if (g && thermal.has() && !thermal.hasLayers()) await thermal.addGerberData(g);
}
async function keepThermalSrc(files: Map<string, Uint8Array>, name: string, src?: ArrayBuffer) {
  const key = state.fileKey;
  if (!key) return;
  const data = src ? new Uint8Array(src.slice(0)) : await zipFiles([...files].map(([n, d]) => ({ name: n, data: d })));
  thermalSrcs.set(key, { name: /-thermal$/i.test(name) ? `${name}.zip` : `${name}-thermal.zip`, data });
}

async function openThermal(files: Map<string, Uint8Array>, name: string, step?: File, src?: ArrayBuffer) {
  const idle = !$("#empty").hidden;
  if (idle) setLoading(true, t("Reading the thermal map…"), 5);
  let pkg: Awaited<ReturnType<typeof readPackageAsking>>;
  try { pkg = await readPackageAsking(files, name); }
  catch (err) { if (idle) setLoading(false); toast(thermalErrorText(err, name), true); return; }
  if (!pkg) { if (idle) setLoading(false); return; }
  const model = step ? { name: step.name, data: await step.arrayBuffer() } : pkg.step ? { name: pkg.step.name, data: pkg.step.data.slice().buffer as ArrayBuffer } : null;
  // the board's Gerber set may travel inside the package, in a gerber/ folder (FR-TBRD-020)
  const inner = packageGerber(files, pkg.manifest.files.gerber);
  if (model) {
    const key = `sv:m:${model.name}:${model.data.byteLength || ""}`;
    if (inner && !boardGerbers.has(key)) boardGerbers.set(key, inner);
    await openBuffer(model.data, model.name);
    if (state.fileKey !== key) return;
    thermal.attach(pkg);
    void keepThermalSrc(files, name, src);
    void knownGerberUnderMap();
  } else if (thermal.host.key() && viewer.parts.length && !thermal.cur()?.own) {
    if (idle) setLoading(false);
    if (inner) boardGerbers.set(state.fileKey, inner);
    thermal.attach(pkg);
    void keepThermalSrc(files, name, src);
    void knownGerberUnderMap();
  } else if (pkg.sourcesOnly) {
    if (idle) setLoading(false);
    toast(t("Open the board's STEP first, then add its heat sources to it."), "warn");
    return;
  } else {
    // No STEP: the package's own surfaces are the model.
    const data = src ?? (await zipFiles([...files].map(([n, d]) => ({ name: n, data: d })))).slice().buffer as ArrayBuffer;
    const file = `${pkg.name}-thermal.zip`;
    pendingSrc = { name: file, data };
    const token = ++loadToken;
    kernel.clear();
    setDoc(file, "loading");
    setLoading(true, t("Reading the thermal map…"), 60);
    state.meta = null;
    const t0 = performance.now();
    const meshes = packageMeshes(pkg);
    const result = await runImport(file, { kind: "mesh", name: file, meshes, cacheKey: null }, meshes.map(m => m.pos.buffer));
    if (!result || token !== loadToken) return;
    if (inner) boardGerbers.set(`sv:m:${file}:${data.byteLength}`, inner);
    showModel(result.parts, result.tree, file, `sv:m:${file}:${data.byteLength}`, t0);
    showKernelStatus();
    thermal.attach(pkg, true);
    void knownGerberUnderMap();
  }
  selectCmTab("thermal");
  showLeftTab("thermal");
}

async function openBuffer(buffer: ArrayBuffer, name: string) {
  if (isMeshName(name)) return openMesh(buffer, name);
  if (/\.zip$/i.test(name)) { const th = await thermalZip(buffer); if (th) return openThermal(th, name.replace(/\.zip$/i, ""), undefined, buffer); }
  if (!is3dName(name) && sniff(new Uint8Array(buffer, 0, Math.min(8192, buffer.byteLength)))) return openPcb([{ name, data: buffer }]);
  pendingSrc = { name, data: buffer.slice(0) };
  const token = ++loadToken;
  setDoc(name, "loading");
  setLoading(true, t("Reading {name}…", { name }), 2);
  state.meta = readStepMeta(new Uint8Array(buffer));
  const quality = getPref("importQuality");
  const occtBase = new URL("occt/", document.baseURI).href;
  const t0 = performance.now();
  timings = {};
  // The kernel worker reads the file again, with its B-rep, alongside the import.
  const size = buffer.byteLength;
  const src = pendingSrc.data;
  // A file opened before (or a tab switched back to): its mesh and faces come from the disk cache.
  const key = await cacheKey("import", src, quality);
  const cached = await cacheGet<{ parts: PartData[]; tree: TreeNode; timing?: Record<string, number> }>(key);
  if (cached) timings.cached = 1;
  // Its exact values are most likely on disk too: no need to let the first frames draw before reading them.
  const parts = startKernel(src.slice(0), name, token, t0, quality, !!cached);
  let failed: Error | null = null;
  let result = cached ?? (token === loadToken ? await importModel(name, buffer, occtBase, quality, key, err => (failed = err)) : null);
  // occt-import-js gave up on the file (it throws on some AP242 edition 3 PMI): the full kernel, which reads it
  // alongside, meshes it instead, and its exact values then match those meshes (import tests 2026-12-23)
  if (!result && failed && token === loadToken && !kernelOff) {
    setLoading(true, t("Reading {name} with the full geometry kernel…", { name }), 60);
    const q = IMPORT_QUALITY[quality as keyof typeof IMPORT_QUALITY] ?? IMPORT_QUALITY.normal;
    const got = await kernel.meshes(q.linearDeflection, q.angularDeflection);
    if (got && got.meshes.length && token === loadToken) {
      const ps = got.meshes.map(m => analyzeMesh(m as Parameters<typeof analyzeMesh>[0]));
      result = { parts: ps, tree: convertTree({ ...got.root, name: got.root.name || name.replace(/\.[^.]+$/, "") }), timing: { kernelMesh: 1 } };
      void cachePut(key, { parts: ps, tree: result.tree });
    }
  }
  if (!result && failed && token === loadToken) { setLoading(false); setDoc(name, "error"); toast(t("Could not open {name}: {err}", { name, err: t(readerMessage(failed)) }), true); }
  parts(result?.parts ?? null, result?.timing?.nativeJob ?? null);
  if (!result || token !== loadToken) return;
  Object.assign(timings, result.timing, { worker: performance.now() - t0 });

  setLoading(true, t("Building scene…"), 97);
  await new Promise(r => setTimeout(r, 0));
  const ts = performance.now();
  showModel(result.parts, result.tree, name, `sv:m:${name}:${size || ""}`, t0);
  timings.scene = performance.now() - ts;
  timings.shown = performance.now() - t0;
}

/** Where the last open spent its time (ms), for `?debug` profiling. */
let timings: Record<string, number> = {};

// ---------- exact geometry (full OpenCASCADE in the background) ----------
const kernel = new KernelClient(new URL("occt/", document.baseURI).href);
let kernelJob: Promise<number> | null = null;
let kernelNote = "";
/** `?nokernel` keeps mesh values only (tests that check the tessellation path). */
const kernelOff = new URLSearchParams(location.search).has("nokernel");
function warmKernel() { if (!kernelOff && kernelAlongside) kernel.warm(); }
/**
 * With fewer cores the kernel waits for the model to be on screen instead of reading alongside the import.
 * On 4 cores reading alongside costs the first picture ~5 % and brings exact values 30 % sooner (engine STEP: 3.5 → 3.7 s, 8.4 → 5.7 s).
 */
const kernelAlongside = (navigator.hardwareConcurrency || 2) >= 4;
/** Starts the exact-geometry read of a file; call the result with the imported parts (null: the import failed). */
function startKernel(bytes: ArrayBuffer, name: string, token: number, t0: number, quality: string, cached = false): (parts: PartData[] | null, job?: number | null) => void {
  if (kernelOff) return (_p, job) => { if (job != null) nativeFree(job); };
  let give!: (parts: PartData[] | null) => void;
  let giveJob!: (job: number | null) => void;
  const parts = new Promise<PartData[] | null>(r => (give = r));
  const job = new Promise<number | null>(r => (giveJob = r));
  const current = () => token === loadToken;
  const start = kernelAlongside || cached ? Promise.resolve()
    // Let the first frames draw before the kernel starts.
    : parts.then(() => new Promise<void>(r => setTimeout(r, 300)));
  // desktop app: the native reader works out the exact values too, so wait for its job instead of reading here
  const native = !cached && nativeWanted() !== false ? nativeImportOn() : Promise.resolve(false);
  kernelJob = Promise.all([start, native]).then(([, nat]) => (current() ? kernel.open(bytes, name, parts, current, quality, nat ? job : undefined) : 0));
  // the reader's files go once the kernel has what it needs (or the page moved on)
  void Promise.all([kernelJob.catch(() => 0), job]).then(([, j]) => { if (j != null) nativeFree(j); });
  kernelJob.then(n => {
    if (!n || !current()) return;
    timings.exact = performance.now() - t0;
    exactReady();
  });
  return (ps, j) => { give(ps); giveJob(j ?? null); };
}
/** The parts now carry exact values: show them wherever a number is on screen. */
function exactReady() {
  if (state.live && state.livePicks.length) showLive(state.livePicks);
  renderProps();
  if (lastMassRun || mp.open) runMass();
}
function showKernelStatus() {
  const el = $("#st-kernel");
  const s: KernelStatus = kernel.status;
  const n = viewer.parts.filter(p => p.data.exact).length;
  el.dataset.state = s;
  el.textContent = s === "loading" ? t("Exact geometry: loading…") : s === "ready" ? t("Exact geometry") : s === "partial" ? t("Exact geometry: {n} of {m} parts", { n, m: viewer.parts.length }) : s === "error" ? t("Mesh values") : "";
  el.title = s === "loading" ? t("Values come from the mesh until the full geometry kernel has read the file")
    : s === "ready" || s === "partial" ? t("Volumes, areas, lengths, radii and curvature come from the exact B-rep surfaces and curves")
    : s === "error" ? t("The full geometry kernel could not match this file; values come from the mesh") + (kernelNote ? ` (${kernelNote})` : "") : "";
  el.hidden = s === "off";
}
kernel.onStatus = (_s, note) => { kernelNote = note ?? ""; showKernelStatus(); };

/** Saves the visible parts as STEP (the whole file, with its assembly, when everything is visible). */
async function exportStep() {
  // A modelled part or an assembly has no imported file: its own kernel writes the STEP.
  if (modeller.active) return modeller.exportStep();
  if (asm.active) return asm.exportStep();
  if (!viewer.parts.length) return;
  if (state.fileKey.startsWith("sv:pcb:")) return exportBoardStep();
  if (kernelJob && kernel.status === "loading") { toast(t("Loading the geometry kernel…")); await kernelJob; }
  if (!kernel.file) { toast(t("STEP export needs a STEP, IGES or BREP model; mesh files have no B-rep."), true); return; }
  const vis = viewer.parts.filter(p => p.visible);
  if (!vis.length) { toast(t("Nothing is visible to export"), true); return; }
  const all = vis.length === viewer.parts.length;
  try {
    const bytes = await kernel.step(all ? null : vis.map(p => p.idx), vis.map(p => p.data.name), vis.map(p => p.data.color));
    download(new Blob([bytes], { type: "model/step" }), `${baseName()}${all ? "" : "-parts"}.step`);
    toast(all ? t("Saved as STEP") : t("Saved {n} visible parts as STEP", { n: vis.length }));
  } catch (err) { toast(t("Export failed: {err}", { err: (err as Error).message }), true); }
}
/** The PCB board body as a STEP solid: outline, cut-outs and drilled holes as true cylinders. */
async function exportBoardStep() {
  const body = gerber.boardStepBody();
  if (!body) { toast(t("Open a board with an outline or layers first."), true); return; }
  toast(t("Loading the geometry kernel…"));
  try {
    const bytes = await kernel.board(body);
    download(new Blob([bytes], { type: "model/step" }), `${gerber.baseName()}-board.step`);
    toast(t("Saved as STEP"));
  } catch (err) { toast(t("Export failed: {err}", { err: (err as Error).message }), true); }
}

/** A loose Gerber set's name: what its files' names share ("amp" for amp-F_Cu.gbr, amp-B_Cu.gbr…), else the first file's stem. */
function setName(names: string[]) {
  const shared = gerberName(names);
  return shared.length >= 3 ? shared : names[0].replace(/[-_.][^-_.]*$/, "") || "pcb";
}

/** Shows parsed parts in the 3D model view (a STEP file, or a PCB's board body). */
function showModel(parts: PartData[], tree: TreeNode, name: string, key: string, t0: number) {
  const result = { parts, tree };
  const pcbBody = key.startsWith("sv:pcb:");
  docs?.before3d();
  modeller.close();
  asm.close();
  resetForNewModel();
  setPcbMode(false);
  $("#back-pcb").hidden = !key.startsWith("sv:pcb:");
  if (!pcbBody) autoColors(result.parts, filePartKeys(result.parts), new ToneBook());
  viewer.load(result.parts, result.tree);
  if (surfAna.kind) void surfAna.refresh();
  state.fileName = name;
  state.fileKey = key;
  document.title = `${name} · MöbiusCAD`;
  setDoc(name, "ready");
  $("#empty").hidden = true;
  setLoading(false);
  buildTree();
  loadMeasurements();
  renderProps();
  if (mp.open) runMass();
  const tris = result.parts.reduce((s, p) => s + p.index.length / 3, 0);
  const faces = result.parts.reduce((s, p) => s + p.faces.length, 0);
  modelStats = { parts: result.parts.length, faces, tris, s: (performance.now() - t0) / 1000 };
  showModelStats();
  viewer.viewFrom(new THREE.Vector3(1, -1, 0.8), false);
  // A model file gets a tab (a PCB's board body belongs to the PCB view and gets none).
  modelSrc = pcbBody ? null : pendingSrc;
  pendingSrc = null;
  if (modelSrc) docs?.opened("model", name);
  thermal.modelShown();
  recentPicture();
  hint("model");
  warmDrawing();
}

let drawingWarm = false;
/**
 * Sets the drawing kernel up a few seconds after a model shows (once per page), so a new drawing's view palette
 * and first view do not wait the ~3 s OpenCASCADE takes to start in a fresh worker. Not on small devices
 * (`sparesOn`), with `?nokernel`, or under webdriver unless `?drwwarm` (the smoke test's pages stay light).
 */
function warmDrawing() {
  const q = new URLSearchParams(location.search);
  if (drawingWarm || !sparesOn() || q.has("nokernel") || (navigator.webdriver && !q.has("drwwarm"))) return;
  drawingWarm = true;
  setTimeout(() => drawing.warm(), 4000);
}

/** Which tone each part of a document has, kept while the app runs so a part keeps its tone when others come and go. */
const toneBooks = new Map<string, ToneBook>();
function toneBook(id: string) { let b = toneBooks.get(id); if (!b) toneBooks.set(id, b = new ToneBook()); return b; }

/** The part or assembly on screen was saved under `file`: the view, Properties, exports and the window title take that name at once. */
function shownAs(file: string) {
  const name = file.replace(/\.[^.]+$/, ""), was = state.fileName;
  if (!name || name === was) return;
  state.fileName = name;
  document.title = `${name} · MöbiusCAD`;
  if (modeller.active) for (const p of viewer.parts) if (p.data.name === was) p.data.name = name;
  if (viewer.tree) viewer.tree.name = name;
  buildTree();
  renderProps();
}

/** A modelled part's body after a rebuild: the first time like a newly opened file, later keeping the view and tools. */
function showPartModel(data: PartData | null, name: string, first: boolean) {
  const d = modeller.store?.doc;
  if (data && d) autoColors([data], [{ key: d.id, own: !!d.color, material: d.material }], toneBook(d.id));
  showModelled(data ? [data] : [], { name, parts: data ? [0] : [], children: [] }, name, first);
}

/** Parts the modeller or the assembly built: the first time like a newly opened file, later keeping the view and tools. */
function showModelled(parts: PartData[], tree: TreeNode, name: string, first: boolean) {
  ++loadToken;
  if (first) {
    resetForNewModel();
    // A STEP file shown before (another tab) must not lend its header to the part's Properties.
    state.meta = null;
    setPcbMode(false);
    kernel.clear();
    showKernelStatus();
    $("#back-pcb").hidden = true;
  } else {
    state.selection = null;
    selStatusOf([]);
    state.picks = [];
    hl.pickMarks.clear();
    clearLive();
    showEntity(hl.selFace, hl.selEdge, null);
    showEntity(hl.hoverFace, hl.hoverEdge, null);
  }
  // The part Properties shows stays the one shown (a colour set there rebuilds): the new part in its place.
  const was = !first && state.selectedParts.length === 1 && viewer.parts.length === parts.length ? state.selectedParts[0] : null;
  viewer.load(parts, tree, first && parts.length > 0);
  // the section caps' stencil passes hang on the part groups load just replaced
  if (!first && section.planes.some(p => p.enabled)) section.rebuild();
  if (surfAna.kind) void surfAna.refresh();
  if (!first) remeasure();
  if (parts.length) warmDrawing();
  state.fileName = name;
  state.fileKey = "";
  document.title = `${name} · MöbiusCAD`;
  $("#empty").hidden = true;
  setLoading(false);
  buildTree();
  const now = was && viewer.parts[was.idx]?.data.name === was.data.name ? viewer.parts[was.idx] : null;
  state.selectedNode = now ? nodeForPart(now) : null;
  state.selectedParts = now && state.selectedNode ? [now] : [];
  renderProps();
  updateHint();
  if (first && parts.length) viewer.viewFrom(new THREE.Vector3(1, -1, 0.8), false);
  // A document coming back from a parked tab is shown as it was left.
  if (first && parts.length && tabView) { viewer.setView(tabView, false); tabView = null; }
  if (lastMassRun || mp.open) runMass();
  thermal.modelShown();
  if (parts.length) recentPicture();
  for (const f of partListeners) f();
}

let modelStats = { parts: 0, faces: 0, tris: 0, s: 0 };
function showModelStats() {
  const m = modelStats;
  $("#st-stats").textContent = [t("{n} part|{n} parts", { n: m.parts }), counted("{n} face|{n} faces", m.faces), counted("{n} triangle|{n} triangles", m.tris), `${m.s.toFixed(1)} ${t("s")}`].join(" · ");
}

function resetForNewModel() {
  thermal.modelGone();
  setTool("select");
  section.clear();
  syncSectionHud();
  renderSections();
  stopDrag();
  hl.com.visible = false;
  setCsys(null, false);
  state.selection = null;
  selStatusOf([]);
  state.selectedNode = null;
  state.selectedParts = [];
  state.measurements = [];
  state.live = null;
  annotations.clear();
  showEntity(hl.selFace, hl.selEdge, null);
  showEntity(hl.hoverFace, hl.hoverEdge, null);
  $<HTMLInputElement>("#explode").value = "0";
  $("#explode-val").textContent = "0%";
  viewer.explodeFactor = 0;
  $("#mass-out").innerHTML = "";
  lastMassRun = null;
  lastMass = [];
  mp.picking = false; mp.typing = false;
  mpAxes.visible = false; mpFrameMark.visible = false;
  if (mp.open) renderMassPanel();
}

/** Skeleton loaders replace panel content when loading takes longer than this. */
const SKELETON_MS = 300;
let slowTimer = 0;
function setLoading(on: boolean, text = "", pct = 0) {
  const app = $("#app");
  if (on && $("#loading").hidden) {
    clearTimeout(slowTimer);
    app.dataset.busy = "on";
    slowTimer = window.setTimeout(() => { if (app.dataset.busy) app.dataset.busy = "slow"; }, SKELETON_MS);
  }
  if (!on) { clearTimeout(slowTimer); delete app.dataset.busy; }
  $("#loading").hidden = !on;
  if (on) { $("#loading-text").textContent = text; $("#loading-bar").style.width = `${pct}%`; }
}

$<HTMLInputElement>("#file-input").addEventListener("change", e => {
  const fs = (e.target as HTMLInputElement).files;
  if (fs?.length) openFiles([...fs]);
  (e.target as HTMLInputElement).value = "";
});
vpEl.addEventListener("dragover", e => {
  e.preventDefault();
  // A Toolbox library card: preview the part on the hole under the pointer.
  if (e.dataTransfer?.types.includes(TOOLBOX_MIME)) { e.dataTransfer.dropEffect = "copy"; asm.toolboxDragOver(e.clientX, e.clientY); return; }
  vpEl.classList.add("drag");
});
// The user is about to open a file: start the exact-geometry kernel now (it takes seconds to set up).
$("#file-input").addEventListener("click", () => warmKernel());
// the desktop app: native file dialogs, files given at start or by a double-click on a file
installDesktop(fs => { warmKernel(); void openFiles(fs); });
window.addEventListener("dragenter", e => { if (e.dataTransfer?.types.includes("Files")) warmKernel(); });
// Files dropped anywhere else in the window (on a drawing sheet, a side panel) open as well, instead of nothing (desktop
// test E16); a place that takes files itself (the vault explorer's folders) handles them first.
window.addEventListener("dragover", e => { if (e.dataTransfer?.types.includes("Files") && !vpEl.contains(e.target as Node)) e.preventDefault(); });
window.addEventListener("drop", e => {
  const fs = [...(e.dataTransfer?.files ?? [])];
  if (!fs.length || e.defaultPrevented || vpEl.contains(e.target as Node)) return;
  e.preventDefault();
  warmKernel();
  const entries = [...(e.dataTransfer?.items ?? [])].map(i => i.webkitGetAsEntry?.()).filter((x): x is FileSystemEntry => !!x);
  if (entries.some(x => x.isDirectory)) { void filesOf(entries).then(got => { if (got.length) void openFiles(got); }); return; }
  void openFiles(fs);
});
vpEl.addEventListener("dragleave", () => { vpEl.classList.remove("drag"); asm.toolboxDragLeave(); });
vpEl.addEventListener("drop", e => {
  e.preventDefault();
  vpEl.classList.remove("drag");
  const dt = e.dataTransfer;
  if (!dt) return;
  if (dt.types.includes(TOOLBOX_MIME)) { asm.toolboxDrop(e.clientX, e.clientY); return; }
  if (dt.types.includes(FILES_MIME)) { void filesPanel?.dropped(dt.getData(FILES_MIME)); return; }
  // A dropped folder (an assembly with its parts) is read through its entries.
  const entries = [...dt.items].map(i => i.webkitGetAsEntry?.()).filter((x): x is FileSystemEntry => !!x);
  if (entries.some(x => x.isDirectory)) { filesOf(entries).then(fs => { if (fs.length) openFiles(fs); }); return; }
  const files = [...dt.files];
  // On an open assembly, parts and STEP/IGES/BREP models (a McMaster-Carr download, say) become components.
  if (files.length && asm.active && $("#app").classList.contains("asm") && files.every(f => /\.(step|stp|iges|igs|brep|mcadprt)$/i.test(f.name))) { void asm.dropFiles(files); return; }
  // Pictures dropped on an open part go on the face under the pointer, for the Assistant (AIV7).
  if (files.length && files.every(f => isPictureFile(f.name, f.type)) && $("#app").classList.contains("model") && !$("#app").classList.contains("drawing")) {
    const x = e.clientX, y = e.clientY;
    void showAssistant(false).then(async () => { for (const f of files) if (!(await aiPanel?.dropPicture(f, x, y))) break; });
    return;
  }
  // Gerber files dropped on a board (its thermal map, the board hint or a board study) go on that board (FR-TBRD-020).
  if (files.length && !files.some(f => is3dName(f.name)) && (boardsShown().length || (boardModelShown() && (thermal.has() || thermal.hintShown())))) {
    void (async () => {
      const pcb = await pcbFilesOf(files);
      if (pcb.length === files.length && !(await thermalFilesOf(files)) && await useBoardGerber(await gerberData(pcb))) return;
      openFiles(files);
    })();
    return;
  }
  if (files.length) openFiles(files);
});

/** Files in dropped entries, folders included (up to 2000 files, 8 levels). */
async function filesOf(entries: FileSystemEntry[], depth = 0, out: File[] = []): Promise<File[]> {
  for (const en of entries) {
    if (out.length >= 2000) break;
    if (en.isFile) out.push(await new Promise<File>((res, rej) => (en as FileSystemFileEntry).file(res, rej)));
    else if (en.isDirectory && depth < 8) {
      const reader = (en as FileSystemDirectoryEntry).createReader();
      const kids: FileSystemEntry[] = [];
      for (;;) {
        const batch = await new Promise<FileSystemEntry[]>((res, rej) => reader.readEntries(res, rej));
        if (!batch.length) break;
        kids.push(...batch);
      }
      await filesOf(kids, depth + 1, out);
    }
  }
  // In a folder, only the 3D files matter when there are any (PCB sets are picked up by openFiles).
  return out;
}

// ---------- model tree ----------
const nodeEls = new Map<TreeNode, HTMLElement>();

function partsUnder(n: TreeNode, out: Part[] = []) {
  n.parts.forEach(i => out.push(viewer.parts[i]));
  n.children.forEach(c => partsUnder(c, out));
  return out;
}

function buildTree() {
  const host = $("#tree");
  host.innerHTML = "";
  nodeEls.clear();
  // An empty card is not a tree: role tree needs tree items (WCAG 1.3.1, axe aria-required-children).
  if (!viewer.tree) { host.removeAttribute("role"); emptyState(host, { icon: "model", title: t("No model loaded"), text: t("An opened model's components are listed here."), cta: t("Open file"), action: openPicker }); return; }
  host.setAttribute("role", "tree");
  const make = (n: TreeNode, depth: number): HTMLElement => {
    const el = document.createElement("div");
    el.className = "node";
    const leafPart = n.children.length === 0 && n.parts.length === 1 ? viewer.parts[n.parts[0]] : null;
    const count = partsUnder(n).length;
    const hasKids = n.children.length > 0 || n.parts.length > 1;
    const row = document.createElement("div");
    row.className = "row-n";
    row.style.setProperty("--d", String(depth));
    row.setAttribute("role", "treeitem");
    row.setAttribute("aria-level", String(depth + 1));
    row.setAttribute("aria-selected", "false");
    if (hasKids) row.setAttribute("aria-expanded", "true");
    row.tabIndex = depth === 0 ? 0 : -1;
    const sw = leafPart ? `<span class="swatch" aria-hidden="true" style="background:#${leafPart.baseColor.getHexString()}"></span>` : "";
    row.innerHTML = `<span class="caret" aria-hidden="true">${hasKids ? chev("down") : ""}</span><button class="eye" title="${esc(t("Show/hide"))}" aria-label="${esc(t("Show or hide {name}", { name: n.name }))}" tabindex="-1">${icon("show", 16)}</button>${sw}<span class="nm" translate="no" title="${esc(n.name)}">${esc(n.name)}</span><span class="cnt">${count > 1 ? count : ""}</span>`;
    el.appendChild(row);
    const kids = document.createElement("div");
    kids.className = "kids";
    n.children.forEach(c => kids.appendChild(make(c, depth + 1)));
    // A node holding several meshes directly lists them as leaves.
    if (n.parts.length > 1) n.parts.forEach(i => kids.appendChild(make({ name: viewer.parts[i].data.name, parts: [i], children: [] }, depth + 1)));
    el.appendChild(kids);
    const setOpen = (open: boolean) => { el.classList.toggle("collapsed", !open); if (hasKids) row.setAttribute("aria-expanded", String(open)); };
    row.querySelector(".caret")!.addEventListener("click", e => { e.stopPropagation(); setOpen(el.classList.contains("collapsed")); });
    row.addEventListener("keydown", e => {
      if (e.target !== row) return;
      const rows = [...host.querySelectorAll<HTMLElement>(".row-n")].filter(r => r.offsetParent !== null);
      const i = rows.indexOf(row);
      const go = (r?: HTMLElement) => { if (!r) return; rows.forEach(x => (x.tabIndex = -1)); r.tabIndex = 0; r.focus(); };
      const k = e.key;
      if (k === "ArrowDown") go(rows[i + 1]);
      else if (k === "ArrowUp") go(rows[i - 1]);
      else if (k === "Home") go(rows[0]);
      else if (k === "End") go(rows.at(-1));
      else if (k === "ArrowRight" && hasKids) { if (el.classList.contains("collapsed")) setOpen(true); else go(rows[i + 1]); }
      else if (k === "ArrowLeft") { if (hasKids && !el.classList.contains("collapsed")) setOpen(false); else go(el.parentElement?.closest(".node")?.querySelector<HTMLElement>(":scope > .row-n") ?? undefined); }
      else if (k === "Enter" || k === " ") selectNode(n);
      else if (k.toLowerCase() === "h" && !e.ctrlKey && !e.metaKey) { (row.querySelector(".eye") as HTMLElement).click(); }
      else return;
      e.preventDefault();
      e.stopPropagation();
    });
    row.querySelector(".eye")!.addEventListener("click", e => {
      e.stopPropagation();
      const ps = partsUnder(n);
      const show = !ps.every(p => p.visible);
      ps.forEach(p => setPartVisible(p, show));
      afterVisibilityChange();
    });
    row.addEventListener("click", () => selectNode(n));
    row.addEventListener("dblclick", () => { const b = new THREE.Box3(); partsUnder(n).forEach(p => b.expandByObject(p.mesh)); viewer.fit(true, b); });
    nodeEls.set(n, el);
    (el as any)._node = n;
    return el;
  };
  host.appendChild(make(viewer.tree, 0));
  refreshTreeVisibility();
}

function refreshTreeVisibility() {
  for (const [n, el] of nodeEls) {
    const ps = partsUnder(n);
    const vis = ps.filter(p => p.visible).length;
    el.classList.toggle("hidden-part", vis === 0);
    const eye = el.querySelector(":scope > .row-n .eye") as HTMLElement;
    eye.innerHTML = icon(vis === 0 ? "hide" : vis < ps.length ? "fade" : "show", 16);
    el.classList.toggle("sel", n === state.selectedNode);
    el.querySelector(":scope > .row-n")!.setAttribute("aria-selected", String(n === state.selectedNode));
  }
}

function setPartVisible(p: Part, on: boolean) {
  p.visible = on;
  viewer.applyPartAppearance(p);
}
function afterVisibilityChange() {
  refreshTreeVisibility();
  massChanged();
  section.rebuild();
  viewer.computeBounds();
  viewer.invalidate();
}

function selectNode(n: TreeNode | null, fromViewport = false) {
  state.selectedNode = n;
  state.selectedParts = n ? partsUnder(n) : [];
  // a row clicked in the tree lights its parts; a click in the view already shows the face or edge it took
  // (an assembly lights its own rows)
  if (!asm.active) viewer.tint.show(n && !fromViewport && n !== viewer.tree ? state.selectedParts.map(part => ({ part, name: n.name })) : []);
  if (n && !fromViewport) { state.selection = null; selStatusOf([]); showEntity(hl.selFace, hl.selEdge, null); }
  if (n) {
    // Reveal the node in the tree.
    let el = nodeEls.get(n)?.parentElement?.closest(".node");
    while (el) { el.classList.remove("collapsed"); el = el.parentElement?.closest(".node"); }
    if (fromViewport) nodeEls.get(n)?.scrollIntoView({ block: "nearest" });
  }
  refreshTreeVisibility();
  renderProps();
  massChanged();
  viewer.invalidate();
}

function nodeForPart(p: Part): TreeNode | null {
  let found: TreeNode | null = null;
  for (const [n] of nodeEls) if (n.parts.length === 1 && n.parts[0] === p.idx && n.children.length === 0) found = n;
  return found;
}

// Filter: plain text matches names; size>N / size<N (largest bbox side, current units); vol>N / vol<N.
$<HTMLInputElement>("#tree-search").addEventListener("input", e => {
  const q = (e.target as HTMLInputElement).value.trim().toLowerCase();
  const tokens = q.split(/\s+/).filter(Boolean);
  const f = unitMm();
  const test = (n: TreeNode): boolean => {
    if (!tokens.length) return true;
    const ps = partsUnder(n);
    return tokens.every(t => {
      const m = t.match(/^(size|vol)([<>]=?)([\d.]+)$/);
      if (!m) return n.name.toLowerCase().includes(t);
      const limit = parseFloat(m[3]) * (m[1] === "vol" ? f ** 3 : f);
      return ps.some(p => {
        const d = p.data;
        const val = m[1] === "vol" ? d.volume : Math.max(d.bboxMax[0] - d.bboxMin[0], d.bboxMax[1] - d.bboxMin[1], d.bboxMax[2] - d.bboxMin[2]);
        return m[2].startsWith(">") ? val > limit : val < limit;
      });
    });
  };
  const visit = (el: HTMLElement): boolean => {
    const n = (el as any)._node as TreeNode;
    let any = false;
    el.querySelectorAll(":scope > .kids > .node").forEach(k => { if (visit(k as HTMLElement)) any = true; });
    const self = test(n);
    const show = self || any;
    el.style.display = show ? "" : "none";
    if (tokens.length && any) el.classList.remove("collapsed");
    return show;
  };
  const root = $("#tree").firstElementChild as HTMLElement | null;
  if (root) visit(root);
});

// ---------- properties panel ----------
function kv(rows: [string, string][]) {
  return `<div class="kv">${rows.map(([k, v]) => `<span class="k">${esc(t(k))}</span><span class="v" translate="no">${v}</span>`).join("")}</div>`;
}

/** Overall size: a modelled part's exact box when every body shows, else the shown meshes' box (exam #12). */
function overallSize(): THREE.Vector3 {
  const box = modeller.active && viewer.parts.every(p => p.visible) ? modeller.bodyProps()?.box : undefined;
  if (box) return new THREE.Vector3(box[1][0] - box[0][0], box[1][1] - box[0][1], box[1][2] - box[0][2]);
  return viewer.computeBounds().getSize(new THREE.Vector3());
}

/** Properties ▸ File details is open (the STEP header, folded at first). */
let fileDetails = false;
function renderProps() {
  const el = $("#props");
  if (!viewer.parts.length) {
    // A new part has nothing to show yet: say how to start, not "open a model" (exam #11).
    const part = $("#app").classList.contains("model");
    // Editing an early sketch rolls the bodies back: the part is not empty then (exam #93).
    const feats = part && (modeller.store?.doc.features.length ?? 0) > 0;
    // Only sketches, curves or planes so far is not "editing": say there is no body yet.
    const editing = feats && modeller.editing;
    el.innerHTML = `<p class="muted">${t(editing ? "No bodies before the feature being edited." : feats ? "No solid bodies yet." : part ? "This part is empty. Start a sketch on a plane to begin." : "Open a model to begin.")}</p>`;
    return;
  }
  const e = state.selection;
  let html = "";
  if (e) {
    const p = e.part;
    html += `<span class="badge">${esc(tx(describeEntity(e)))}</span><h3 translate="no">${esc(p.data.name)}</h3>`;
    const rows: [string, string][] = [];
    if (e.kind === "face" && e.face) {
      const f = e.face;
      rows.push(["Surface", t(f.type)], ["Area", fmtArea(f.area)]);
      if (f.normal) rows.push(["Normal", fmtVec(viewer.dirToWorld(p, f.normal), false)]);
      if (f.axis) rows.push(["Axis", fmtVec(viewer.dirToWorld(p, f.axis), false)]);
      if (f.radius) rows.push(["Radius", fmtLen(f.radius)], ["Diameter", fmtLen(f.radius * 2)]);
      rows.push([f.type === "plane" || f.type === "other" ? "Centroid" : "Centre", fmtVec(viewer.toWorld(p, f.center))]);
      rows.push(["Boundary edges", String(f.edges.length)], ["Face #", String(f.id)]);
    } else if (e.edge) {
      const ed = e.edge;
      rows.push(["Curve", t(ed.type)], ["Length", fmtLen(ed.length)]);
      if (ed.radius) rows.push(["Radius", fmtLen(ed.radius)], ["Diameter", fmtLen(ed.radius * 2)], ["Centre", fmtVec(viewer.toWorld(p, ed.center!))]);
      if (ed.sweep && ed.type === "arc") rows.push(["Sweep", fmtAngle(ed.sweep)]);
      if (ed.dir) rows.push(["Direction", fmtVec(viewer.dirToWorld(p, ed.dir), false)]);
      rows.push(["Start", fmtVec(viewer.toWorld(p, ed.start))], ["End", fmtVec(viewer.toWorld(p, ed.end))]);
    }
    if (e.kind === "point") rows.push(["Point", fmtVec(e.point)]);
    html += kv(rows);
    html += `<hr style="border:0;border-top:1px solid var(--line)">`;
  }
  const n = state.selectedNode;
  if (n && n !== viewer.tree) {
    const ps = state.selectedParts;
    const b = new THREE.Box3();
    ps.forEach(p => b.expandByObject(p.mesh));
    const s = b.getSize(new THREE.Vector3());
    const vol = ps.reduce((a, p) => a + p.data.volume, 0), area = ps.reduce((a, p) => a + p.data.area, 0);
    const prod = state.meta?.products.find(x => x.name === n.name || x.id === n.name);
    if (!e) html += `<h3 translate="no">${esc(n.name)}</h3>`;
    const rows: [string, string][] = [
      ["Path", esc(ps.length === 1 ? ps[0].path : n.name)],
      ["Parts", String(ps.length)],
      ["Size", `${fmtLen(s.x, false)} × ${fmtLen(s.y, false)} × ${fmtLen(s.z)}`],
      ["Volume", fmtVol(vol)], ["Surface area", fmtArea(area)],
      ["Faces / edges", `${ps.reduce((a, p) => a + p.data.faces.length, 0)} / ${ps.reduce((a, p) => a + p.data.edges.length, 0)}`],
      ["Triangles", ps.reduce((a, p) => a + p.data.index.length / 3, 0).toLocaleString()],
    ];
    if (ps.some(p => !p.data.closed)) rows.push(["Note", t("open shell: volume approximate")]);
    if (prod?.revision) rows.push(["Revision", esc(prod.revision)]);
    if (prod && prod.id !== prod.name) rows.push(["Part number", esc(prod.id)]);
    html += kv(rows);
    const first = ps[0];
    html += `<div class="row"><label>${t("Colour")} <input type="color" id="p-color" value="#${first.baseColor.getHexString()}"></label>
      <label class="slider" style="flex:1">${t("Opacity")} <input type="range" id="p-opacity" min="0.05" max="1" step="0.05" value="${first.opacity}"></label></div>
      <div class="row wrap"><button class="btn small" id="p-isolate">${t("Isolate (I)")}</button><button class="btn small" id="p-hide">${t("Hide (H)")}</button><button class="btn small" id="p-showall">${t("Show all (U)")}</button><button class="btn small" id="p-fit">${t("Zoom to")}</button><button class="btn small" id="p-reset">${t("Reset look")}</button></div>`;
  } else if (!e) {
    html += `<h3 translate="no">${esc(state.fileName)}</h3>`;
    const rows: [string, string][] = [];
    const m = state.meta;
    const s = overallSize();
    const file: [string, string][] = [];
    rows.push(["Parts", String(viewer.parts.length)], ["Overall size", `${fmtLen(s.x, false)} × ${fmtLen(s.y, false)} × ${fmtLen(s.z)}`]);
    if (m) {
      file.push(["Protocol", esc(m.protocol)], ["Schema", esc(m.schema)]);
      if (m.system) file.push(["Created with", esc(m.system)]);
      if (m.timestamp) file.push(["Timestamp", esc(m.timestamp)]);
      if (m.author.trim()) file.push(["Author", esc(m.author)]);
      if (m.organization.trim()) file.push(["Organisation", esc(m.organization)]);
      if (m.description) file.push(["Description", esc(m.description)]);
      file.push(["STEP entities", m.entityCount.toLocaleString()], ["Products", String(m.products.length)]);
      if (m.materials.length) rows.push(["Materials", esc(m.materials.join(", "))]);
      const pmi = Object.entries(m.pmi);
      file.push(["PMI / GD&T", pmi.length ? esc(pmi.map(([k, v]) => `${k.toLowerCase().replace(/_/g, " ")} ${v}`).join(", ")) + " " + t("(listed; not drawn)") : t("none")]);
    }
    html += kv(rows) + (file.length ? `<details class="file-details"${fileDetails ? " open" : ""}><summary>${t("File details")}</summary>${kv(file)}</details>` : "") + `<p class="muted">${asm.active && asm.isLight ? t("Opened lightweight: click a part in the tree, or build all parts to inspect faces and edges.") : t("Click a face or edge to inspect it, or a part in the tree.")}</p>`;
  }
  el.innerHTML = html;
  el.querySelector<HTMLDetailsElement>(".file-details")?.addEventListener("toggle", ev => { fileDetails = (ev.target as HTMLDetailsElement).open; });
  bindPropControls();
}

function bindPropControls() {
  const ps = state.selectedParts;
  // In an assembly the colour is the component's (its other shown parts follow), in a part the part's: both are kept.
  const own = asm.active ? asm.colourOwners(ps.map(p => viewer.parts.indexOf(p))) : null;
  const tinted = own ? [...new Set([...ps, ...own.parts.map(i => viewer.parts[i]).filter(Boolean)])] : ps;
  $("#p-color")?.addEventListener("input", e => {
    const c = (e.target as HTMLInputElement).value;
    tinted.forEach(p => { p.baseColor.set(c); p.material.color.set(c); p.material.vertexColors = false; p.material.needsUpdate = true; });
    viewer.invalidate();
  });
  $("#p-color")?.addEventListener("change", e => {
    const c = rgbOf((e.target as HTMLInputElement).value);
    if (own?.ids.length) asm.setColors(own.ids, c);
    else if (modeller.active) modeller.setPartColor(c);
  });
  $("#p-opacity")?.addEventListener("input", e => {
    const o = parseFloat((e.target as HTMLInputElement).value);
    ps.forEach(p => { p.opacity = o; viewer.applyPartAppearance(p); });
    viewer.invalidate();
  });
  $("#p-isolate")?.addEventListener("click", isolateSelected);
  $("#p-hide")?.addEventListener("click", hideSelected);
  $("#p-showall")?.addEventListener("click", showAll);
  $("#p-fit")?.addEventListener("click", () => { const b = new THREE.Box3(); ps.forEach(p => b.expandByObject(p.mesh)); viewer.fit(true, b); });
  $("#p-reset")?.addEventListener("click", () => {
    if (own?.ids.length && asm.doc?.components.some(c => c.color && own.ids.includes(c.id))) asm.setColors(own.ids, null);
    ps.forEach(p => {
      viewer.resetColor(p);
      p.opacity = 1;
      viewer.applyPartAppearance(p);
    });
    renderProps();
  });
}

function isolateSelected() {
  if (!state.selectedParts.length) return;
  viewer.parts.forEach(p => setPartVisible(p, state.selectedParts.includes(p)));
  afterVisibilityChange();
}
function hideSelected() {
  state.selectedParts.forEach(p => setPartVisible(p, false));
  afterVisibilityChange();
}
function showAll() {
  viewer.parts.forEach(p => setPartVisible(p, true));
  afterVisibilityChange();
}

// ---------- tools ----------
const TOOL_KEYS: Record<string, Tool> = { d: "distance", m: "minDistance", r: "radius", c: "centerDistance", l: "arcLength", a: "angle", v: "point", b: "bbox", t: "note" };

function setTool(t: Tool) {
  if (t === "bbox") {
    const parts = state.selectedParts.length && state.selectedNode !== viewer.tree ? state.selectedParts : viewer.parts.filter(p => p.visible);
    addMeasurement(tagParts(measureBBox(viewer, parts, nextColor()), parts));
    return;
  }
  state.tool = t;
  state.picks = [];
  hl.pickMarks.clear();
  clearLive();
  $$("#tools button").forEach(b => { const on = b.dataset.tool === t; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
  updateHint();
  viewer.invalidate();
}

function updateHint() {
  const h = $("#tool-hint");
  const st = $("#st-hint");
  // The default tool's prompt sits in the status bar so it never covers the model; the banner is for
  // tools the user picked on purpose (they count picks and end with Esc).
  if (state.tool === "select") {
    h.hidden = true;
    if (asm.active && asm.picking) { st.textContent = asm.pickHint(); return; }
    if (asm.active && asm.regioning) { st.textContent = asm.regionHint(); return; }
    // An open command says what a click does; Smart measure's prompt would tell the wrong thing.
    const ask = modeller.active && !$("#mc-pm").hidden && !$("#app").classList.contains("sketching") ? $("#mc-status").textContent ?? "" : sim.askHint();
    if (ask || (modeller.active && !$("#mc-pm").hidden)) { st.textContent = ask; return; }
    // Drawing marks for the Assistant: the pen's own prompt, not Smart measure's.
    const pen = aiPanel?.drawing ? aiPanel.penHint() : "";
    if (pen) { st.innerHTML = `<b>${t("Draw on the model")}</b>: ${esc(pen)} · ${t("Esc to end")}`; return; }
    const probe = sim.probeHint();
    // A sketch has its own prompt at the top of the view, and its clicks do not measure.
    st.innerHTML = !viewer.parts.length || $("#app").classList.contains("sketching") ? "" : probe ? `<b>${t("Probe")}</b>: ${probe} · ${t("Esc to end")}` : thermal.active() && !state.selection
      ? `<b>${t("Thermal map")}</b>: ${t("hover a part for its temperature; double-click it to show it alone")} · ${t("a click measures as usual")}`
      : state.selection && !state.livePair
      ? `<b>${t("Smart measure")}</b>: ${t("click a second point, edge or face to measure between them")} · ${t("Esc to clear")}`
      : `<b>${t("Smart measure")}</b>: ${t("click a point, edge or face; a second click measures between them")}`;
    return;
  }
  st.innerHTML = "";
  if (state.tool === "sectionFace") {
    h.hidden = false;
    h.innerHTML = `<b>${t("Section")}</b> · ${t("click a flat face to cut there, or a cylinder to cut through its axis")} · <span class="muted">${t("Esc to cancel")}</span>`;
    return;
  }
  const info = state.tool === "plane3" ? PLANE3_INFO : TOOL_INFO[state.tool];
  const n = state.picks.length;
  h.hidden = false;
  h.innerHTML = `<b>${t(info.title)}</b> · ${t(info.hint)} · ${t("pick {i}/{n}", { i: n + 1, n: info.picks })} · <span class="muted">${t("Esc to cancel")}</span>`;
}

$$("#tools button").forEach(b => b.addEventListener("click", () => setTool(b.dataset.tool as Tool)));

// ---------- tool strip and right-panel pages ----------
// The right panel shows one page (Properties, Section, Explode, Mass, Export) picked from the tabs at its top
// (FR-UI-118), so nothing sits below the fold. The header's panel button hides and shows the panel.
const rpTabs = $("#rp-tabs");
rpTabs.querySelectorAll<HTMLButtonElement>("[role=tab]").forEach(b => b.addEventListener("click", () => panels.show("right"), true));
/** The page tabs show their names while all five fit; else only the open page's (the rest keep icon + tooltip). */
function fitRpTabs() {
  rpTabs.classList.toggle("rp-icons", false);
  if (rpTabs.scrollWidth > rpTabs.clientWidth + 1) rpTabs.classList.toggle("rp-icons", true);
}
const showPage = bindTabs(rpTabs, tab => {
  $$(".rp").forEach(s => s.classList.toggle("on", s.id === `rp-${tab}`));
  fitRpTabs();
});
new ResizeObserver(fitRpTabs).observe(rpTabs);
onLangChange(fitRpTabs);
// The Section button works like CAD: press it, then click the face to cut on.
$("#rt-section").addEventListener("click", () => {
  const open = $("#rp-section").classList.contains("on") && !$("#app").classList.contains("no-right");
  if (open && viewer.parts.length && section.canAdd) setTool("sectionFace");
  else if (state.tool === "sectionFace") setTool("select");
});
/** Labels fold into icons (measuring tools first, then the page tabs) when the strip runs out of room. */
function fitToolbar() {
  const top = $(".topbar");
  top.classList.remove("tb-icons", "tb-nodisp", "tb-nobrand", "tb-wrap");
  if (isPcbMode()) return;
  if (innerWidth <= 900) { top.classList.add("tb-icons", "tb-wrap"); return; }
  const full = () => top.scrollWidth > top.clientWidth + 1;
  // Fold step by step: page labels into icons, the Display label, the name beside the logo, then wrap.
  for (const c of ["tb-icons", "tb-nodisp", "tb-nobrand", "tb-wrap"]) if (full()) top.classList.add(c);
}
new ResizeObserver(() => fitToolbar()).observe($(".topbar"));
// Resizable side panels and dialogs (FR-UI-002): the widths are remembered per panel side.
{
  const app = $("#app");
  const width = (name: string) => (px: number | null) => { if (px == null) app.style.removeProperty(name); else app.style.setProperty(name, `${px}px`); };
  const gl = makeGrip({ key: "left", axis: "x", sign: 1, def: 270, min: 200, max: () => Math.min(640, window.innerWidth * 0.4), apply: width("--left-w"), measure: () => document.querySelector<HTMLElement>("#app > .left:not([hidden])")?.offsetWidth || 270, close: () => panels.hide("left"), label: "Resize the left panel" });
  const gr = makeGrip({ key: "right", axis: "x", sign: -1, def: 300, min: 240, max: () => Math.min(760, window.innerWidth * 0.45), apply: width("--right-w"), measure: () => document.querySelector<HTMLElement>("#app > .right:not([hidden])")?.offsetWidth || 300, close: () => panels.hide("right"), label: "Resize the right panel" });
  gl.classList.add("grip-left");
  gr.classList.add("grip-right");
  app.append(gl, gr);
  rememberDialogSizes();
}
// Text that changes inside the header (the open file, its status, the kernel's state) can overflow it
// without resizing the bar itself, so fit again after such changes too.
{
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; fitToolbar(); });
  }).observe($(".topbar"), { childList: true, characterData: true, subtree: true });
}
new MutationObserver(() => fitToolbar()).observe($("#app"), { attributes: true, attributeFilter: ["class"] });
onLangChange(() => requestAnimationFrame(fitToolbar));

// ---------- Command bar (FRS 13.2, FR-UI-010): tabs follow what is open ----------
bindCommandBar();
function syncCmTabs() {
  const app = $("#app");
  const list: CmTabId[] = app.classList.contains("gerber") ? []
    : app.classList.contains("model") ? ["features", "sketch", "surfaces", "sheetmetal", "weldments", "simulation", "evaluate", ...(hasPlugins() ? ["macros" as const] : [])]
    : app.classList.contains("asm") ? ["assembly", "simulation", "evaluate"]
    : $("#empty").hidden ? (thermal.has() ? ["thermal", "evaluate"] : ["evaluate"]) : [];
  setCmTabs(list);
  fitCm();
}
/** Labels fold into icons (with tooltips) when the selected tab's buttons do not fit on one row. */
function fitCm() {
  const cm = $("#cm"), body = $("#cm-body");
  cm.classList.remove("cm-icons", "cm-tiny");
  for (const c of ["cm-icons", "cm-tiny"]) if (!cm.hidden && body.scrollWidth > body.clientWidth + 1) cm.classList.add(c);
  // The row under it: the tabs close up, then Undo, Save and the switches lose their names, before a tab is cut off.
  const foot = $("#cm .cm-foot"), tabs = $("#cm-tabs");
  if (isDesktop()) return; // it folds that row itself, with more in it
  foot.classList.remove("ft-tabs", "ft-icons");
  for (const c of ["ft-tabs", "ft-icons"]) if (!cm.hidden && tabs.scrollWidth > tabs.clientWidth + 1) foot.classList.add(c);
}
new MutationObserver(syncCmTabs).observe($("#app"), { attributes: true, attributeFilter: ["class"] });
new MutationObserver(syncCmTabs).observe($("#empty"), { attributes: true, attributeFilter: ["hidden"] });
{
  let queued = false;
  const seen = new MutationObserver(() => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; fitCm(); }); });
  for (const row of ["#cm-body", "#cm .cm-foot"]) seen.observe($(row), { childList: true, subtree: true });
}
new ResizeObserver(() => fitCm()).observe($("#cm"));
onCmTab(() => requestAnimationFrame(fitCm));
onLangChange(() => { relabelCmTabs(); requestAnimationFrame(fitCm); });
syncCmTabs();
// The desktop app (docs in CLAUDE.md "Desktop row"): its native menus and window title already carry what the header
// showed, so the header row goes and what is left of it sits in the command bar's tab row. The PCB view keeps the header.
if (isDesktop()) {
  const app = $("#app"), foot = $("#cm .cm-foot");
  const lead = document.createElement("div"), tail = document.createElement("div");
  lead.className = "cm-lead";
  tail.className = "cm-tail";
  foot.prepend(lead);
  foot.append(tail);
  const moved = ([["#nav-toggle", lead], ["#files-btn", lead], ["#back-pcb", tail], ["#doc", tail], ["#vault-btn", tail], ["#display-btn", tail], ["#ai-btn", tail], ["#panel-toggle", tail]] as const)
    .map(([sel, to]) => { const el = $(sel), mark = document.createComment(sel); el.before(mark); return { el, mark, to }; });
  /** The Display label folds first, then the tabs close up, then the labels of Undo, Save and the like go, before the tabs have to scroll. */
  const fit = () => {
    foot.classList.remove("ft-nodisp", "ft-tabs", "ft-icons");
    const tabs = $("#cm-tabs"), full = () => tabs.scrollWidth > tabs.clientWidth + 1;
    for (const c of ["ft-nodisp", "ft-tabs", "ft-icons"]) if (full()) foot.classList.add(c);
  };
  let queued = false;
  const fitSoon = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; fit(); }); };
  const place = () => {
    const on = !app.classList.contains("gerber");
    if (on === app.classList.contains("one-row")) return;
    const had = document.activeElement as HTMLElement | null;
    app.classList.toggle("one-row", on);
    for (const { el, mark, to } of moved) { if (on) to.append(el); else mark.after(el); }
    // Moving a button drops the keyboard focus it had.
    if (had && had !== document.activeElement && moved.some(m => m.el.contains(had))) had.focus();
    fitSoon();
  };
  // over a drawing that row is covered: the buttons that show and hide the panels go into the drawing's own
  const follow = () => {
    const to = app.classList.contains("drawing") ? document.querySelector(".drw-cfoot") : foot;
    if (to && lead.parentElement !== to) to.prepend(lead);
  };
  new MutationObserver(follow).observe(app, { attributes: true, attributeFilter: ["class"] });
  new MutationObserver(place).observe(app, { attributes: true, attributeFilter: ["class"] });
  place();
  new ResizeObserver(fitSoon).observe(foot);
  new MutationObserver(fitSoon).observe(foot, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
  onLangChange(fitSoon);
}
const PLANE3_INFO = { title: "Section plane", picks: 3, hint: "Pick three points on the plane" };

const PALETTE = ["#e8590c", "#2f9e44", "#1c7ed6", "#ae3ec9", "#f08c00", "#0ca678", "#e03131", "#5f3dc4"];
let colorIdx = 0;
function nextColor() {
  const input = $<HTMLInputElement>("#m-color");
  const c = input.value;
  input.value = PALETTE[++colorIdx % PALETTE.length];
  return c;
}

// ---------- associative measurements (modelling): re-measured after every rebuild, like a CAD app's reference dimensions ----------
/** Picks by persistent face and edge names, or null when one cannot be named (then the measurement stays fixed). */
function pickRefs(picks: Entity[]): PickRef[] | null {
  if (!modeller.active || !picks.length) return null;
  const out: PickRef[] = [];
  for (const e of picks) {
    const point = e.point.toArray() as V3, normal = e.normal?.toArray() as V3 | undefined;
    if (e.edge) {
      const ref = modeller.entityRef({ edge: e.edge });
      if (!ref) return null;
      const tol = 1e-6 * viewer.modelSize + 1e-9;
      const is = (q?: V3) => !!q && viewer.toWorld(e.part, q).distanceTo(e.point) <= tol;
      const at = is(e.edge.center) ? "center" : !e.edge.closed && is(e.edge.mid) ? "mid" : is(e.edge.start) ? "start" : is(e.edge.end) ? "end" : "near";
      out.push({ kind: e.kind, ref, at, point, normal });
    } else if (e.face) {
      const ref = modeller.entityRef({ faceId: e.face.id });
      if (!ref) return null;
      out.push({ kind: e.kind, ref, at: "near", point, normal });
    } else out.push({ kind: e.kind, point, normal });
  }
  return out;
}

/** The point of a polyline edge nearest to p. */
function nearestOnEdge(part: Part, pts: number[], p: THREE.Vector3) {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Vector3(), best = new THREE.Vector3();
  let bd = Infinity;
  for (let i = 3; i < pts.length; i += 3) {
    a.set(pts[i - 3], pts[i - 2], pts[i - 1]); b.set(pts[i], pts[i + 1], pts[i + 2]);
    new THREE.Line3(viewer.toWorld(part, a), viewer.toWorld(part, b)).closestPointToPoint(p, true, q);
    const d = q.distanceToSquared(p);
    if (d < bd) { bd = d; best.copy(q); }
  }
  return bd < Infinity ? best : p.clone();
}

/** The entities a measurement source names in the rebuilt part, or null if one has gone. */
function entitiesOf(src: MeasureSource): Entity[] | null {
  const part = viewer.parts[0];
  if (!part) return null;
  const out: Entity[] = [];
  for (const r of src.picks) {
    const old = new THREE.Vector3(...r.point), normal = r.normal ? new THREE.Vector3(...r.normal) : undefined;
    if (!r.ref) { out.push({ kind: r.kind, point: old, part, normal }); continue; }
    const hit = modeller.resolveRef(r.ref);
    if (hit?.edge) {
      const e = hit.edge, q = r.at === "center" ? e.center : r.at === "mid" ? e.mid : r.at === "start" ? e.start : r.at === "end" ? e.end : undefined;
      out.push({ kind: r.kind, part, edge: e, point: q ? viewer.toWorld(part, q) : nearestOnEdge(part, e.pts, old), normal });
    } else if (hit?.faceId != null) {
      const f = part.data.faces[hit.faceId];
      if (!f) return null;
      let point = old, n = normal;
      if (f.type === "plane" && f.normal) {
        n = new THREE.Vector3(...f.normal);
        const c = viewer.toWorld(part, f.center);
        point = old.clone().addScaledVector(n, -old.clone().sub(c).dot(n));
      }
      out.push({ kind: r.kind, part, face: f, point, normal: n });
    } else return null;
  }
  return out;
}

/** Re-measures the pinned measurements that follow the model, after a rebuild. */
function remeasure() {
  let lost = 0;
  for (const m of state.measurements) {
    if (!m.src) continue;
    if (!measureAgain(m)) {
      if (!m.stale) lost++;
      m.stale = true;
    }
  }
  if (lost) toast(t("{n} measurement lost its geometry and keeps its old value|{n} measurements lost their geometry and keep their old values", { n: lost }), true);
  refreshMeasurements();
}

/** Measures a pinned measurement again from its source in place; false when its geometry is gone. */
function measureAgain(m: Measurement) {
  const src = m.src!, ents = entitiesOf(src);
  try {
    if (!ents) throw new Error("gone");
    const n = src.type === "smart" ? smartMeasure(viewer, ents, m.color, { circleMode: src.mode, arcModes: src.modes }) : measure(viewer, src.type, ents, m.color);
    const keep = { id: m.id, color: m.color, visible: m.visible, src };
    for (const k of Object.keys(m)) delete (m as unknown as Record<string, unknown>)[k];
    Object.assign(m, tagParts(n, ents.map(e => e.part)), keep);
    return true;
  } catch {
    return false;
  }
}

/** A pinned measurement's arc condition changed: measure it again and save. */
function remeasureOne(m: Measurement) {
  if (!measureAgain(m)) { toast(t("This measurement lost its geometry"), true); return; }
  m.stale = false;
  saveMeasurements();
  refreshMeasurements();
}

function addMeasurement(m: Measurement) {
  state.measurements.push(m);
  state.selectedMeasurement = m.id;
  saveMeasurements();
  refreshMeasurements();
  const f = formatMeasurement(m);
  toast(`${f.title}: ${f.value}`);
}

/** A hollow ring, constant on screen, so the picked point and what is around it stay visible. */
const pickRing = new THREE.RingGeometry(0.6, 1, 24);
const pickRingMat = new THREE.MeshBasicMaterial({ color: 0xf59f00, depthTest: false, transparent: true, side: THREE.DoubleSide });
function pickMark(p: THREE.Vector3) {
  const m = new THREE.Mesh(pickRing, pickRingMat);
  m.position.copy(p);
  m.renderOrder = 2000;
  m.raycast = () => {};
  hl.pickMarks.add(screenSized(m, 6, true));
}

/** The status bar's size summary of the Smart measure picks (gap list M3); points add nothing. */
function selStatusOf(ents: Entity[]) {
  const edges = ents.flatMap(e => e.kind === "edge" && e.edge ? [e.edge] : []);
  const faces = ents.flatMap(e => e.kind === "face" && e.face ? [e.face] : []);
  // The card and the label on the model already say it; the status bar sums up only what has no card.
  if (state.live) showSelStatus([], []); else showSelStatus(edges, faces);
}

function handlePick(snap: Snap | null) {
  // Mass properties ▸ Pick axes: the click makes the output axes and selects nothing.
  if (mp.picking && snap) {
    const c = csysFrom(entityFromSnap(snap));
    if (!c) { toast(t("Pick a flat face, a straight edge, a circle, a cylinder or a point."), true); return; }
    addMassAxes({ ...c, name: t("Axes {n}", { n: mp.user.length + 1 }) });
    return;
  }
  if (state.tool === "select") {
    if (!snap) {
      state.selection = null;
      clearLive();
      selStatusOf([]);
      showEntity(hl.selFace, hl.selEdge, null);
          selectNode(null);
      updateHint();
      return;
    }
    const ent = entityFromSnap(snap);
    // Highlight the edge a vertex sits on, but measure from the vertex itself.
    const shown = ent.kind === "point" && snap.edge ? { ...ent, kind: "edge" as const, edge: snap.edge } : ent;
    const first = state.selection;
    if (first && !state.livePair && !sameEntity(first, ent)) {
      showLive([first, ent]);
      showEntity(hl.selFace, hl.selEdge, shown);
      pickMark(first.point);
      selStatusOf([first, ent]);
      return;
    }
    hl.pickMarks.clear();
    state.selection = ent;
    showEntity(hl.selFace, hl.selEdge, shown);
    const node = nodeForPart(snap.part);
    state.selectedNode = node;
    state.selectedParts = [snap.part];
    selectNode(node ?? null, true);
    if (!node) { state.selectedParts = [snap.part]; renderProps(); }
    showLive([ent]);
    selStatusOf([ent]);
    return;
  }
  if (!snap) return;
  if (state.tool === "plane3") {
    state.picks.push(entityFromSnap(snap));
    pickMark(snap.point);
    if (state.picks.length < 3) { updateHint(); viewer.invalidate(); return; }
    const sp = section.addFromPoints(state.picks.map(p => p.point));
    if (!sp) toast(t("The three points are in line; pick points that span a plane"), true);
    setTool("select");
    renderSections();
    return;
  }
  if (state.tool === "sectionFace") {
    if (snap.face) sectionOnFace({ part: snap.part, face: snap.face, point: snap.point.clone() });
    return;
  }
  if (state.tool === "note") {
    const point = snap.point.clone(), part = snap.part;
    pickMark(point);
    viewer.invalidate();
    noteDialog("").then(text => {
      hl.pickMarks.clear();
      viewer.invalidate();
      if (text) { addMeasurement(tagParts(makeNote(point, text, nextColor()), [part])); hint("note"); }
    });
    return;
  }
  const info = TOOL_INFO[state.tool];
  const ent = entityFromSnap(snap);
  const needsPoint = state.tool === "distance" || state.tool === "angle3" || state.tool === "point";
  if (needsPoint) ent.kind = ent.kind === "face" && state.tool === "point" ? "face" : ent.kind;
  state.picks.push(ent);
  pickMark(ent.point);
  if (state.picks.length < info.picks) { updateHint(); viewer.invalidate(); return; }
  try {
    const m = tagParts(measure(viewer, state.tool as MeasureType, state.picks, nextColor()), state.picks.map(p => p.part));
    const refs = pickRefs(state.picks);
    if (refs) m.src = { type: state.tool as MeasureType, picks: refs };
    addMeasurement(m);
  } catch (err) {
    toast(err instanceof MeasureError ? t(err.message) : t("Measurement failed: {err}", { err: (err as Error).message }), true);
  }
  state.picks = [];
  hl.pickMarks.clear();
  updateHint();
  viewer.invalidate();
}

/** Records which components a measurement was taken on (tree path and part number), for reports. */
function tagParts(m: Measurement, parts: Part[]) {
  const ids = [...new Set(parts.map(p => `${p.path || p.data.name} #${p.idx + 1}`))];
  if (ids.length) m.data.parts = ids.slice(0, 6).join("; ") + (ids.length > 6 ? `; +${ids.length - 6} more` : "");
  return m;
}

function sameEntity(a: Entity, b: Entity) {
  if (a.part !== b.part || a.kind !== b.kind) return false;
  if (a.kind === "point") return a.point.distanceToSquared(b.point) < 1e-12;
  return a.kind === "edge" ? a.edge === b.edge : a.face === b.face;
}

/** Measures one entity (its size) or two (the relation between them) and shows it until the next click. */
function showLive(picks: Entity[]) {
  try {
    state.live = tagParts(smartMeasure(viewer, picks, $<HTMLInputElement>("#m-color").value, { circleMode: state.circleMode, arcModes: state.arcModes ?? undefined }), picks.map(p => p.part));
    state.livePicks = picks;
  } catch (err) {
    state.live = null;
    state.livePicks = [];
    toast(t("Measurement failed: {err}", { err: (err as Error).message }), true);
  }
  state.livePair = picks.length === 2;
  if (state.livePair) state.selection = null;
  refreshMeasurements();
  updateHint();
  viewer.invalidate();
  if (state.live) hint(state.live.data.modes ? "pair" : "live");
}

function clearLive() {
  if (!state.live && !state.livePair) return;
  state.live = null;
  state.livePair = false;
  state.livePicks = [];
  hl.pickMarks.clear();
  refreshMeasurements();
}

/** Bounding box, volume, area and centre of gravity of the part the live entity belongs to. */
function showBody(part: Part) {
  state.live = tagParts(smartBody(viewer, part, $<HTMLInputElement>("#m-color").value), [part]);
  state.livePicks = [];
  state.livePair = true;
  state.selection = null;
  selStatusOf([]);
  hl.pickMarks.clear();
  showEntity(hl.selFace, hl.selEdge, null);
  refreshMeasurements();
  updateHint();
  viewer.invalidate();
}

/** Makes `c` the active coordinate system (null: global); positions, directions and ΔX/ΔY/ΔZ follow it. */
function setCsys(c: Csys | null, refresh = true, quiet = false) {
  csys.active = c;
  csysMark.visible = !!c;
  const reset = $("#csys-reset");
  reset.hidden = !c;
  if (c) reset.textContent = `⌖ ${t("CSYS: {name} · back to global", { name: t(c.name) })}`;
  fitToolbar();
  if (c) {
    csysMark.position.set(...c.origin);
    csysMark.setRotationFromMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...c.x), new THREE.Vector3(...c.y), new THREE.Vector3(...c.z)));
    csysMark.scale.setScalar(viewer.modelSize * 0.08);
  }
  if (!refresh) return;
  refreshMeasurements();
  renderProps();
  renderMass();
  showMassMarks();
  if (c && !quiet) toast(t("Coordinates relative to {name}", { name: t(c.name) }));
  viewer.invalidate();
}

/** A frame on a picked entity: planar face (Z its normal), straight edge (X along it), circle (Z its axis) or vertex (world axes). */
function csysFrom(e: Entity): Csys | null {
  const t = (v: THREE.Vector3) => v.toArray() as [number, number, number];
  if (e.kind === "point") return makeCsys("vertex", t(e.point), [0, 0, 1]);
  if (e.kind === "edge") {
    const ed = e.edge!;
    if (ed.type === "line") {
      const dir = viewer.dirToWorld(e.part, ed.dir!);
      // Z: the normal of a planar face on the edge, else world Z, made square to the edge.
      const plane = ed.faces.map(i => e.part.data.faces[i]).find(f => f?.type === "plane" && f.normal);
      let z = plane ? viewer.dirToWorld(e.part, plane.normal!) : new THREE.Vector3(0, 0, 1);
      if (Math.abs(z.dot(dir)) > 0.999) z = new THREE.Vector3(0, Math.abs(dir.z) > 0.9 ? 1 : 0, Math.abs(dir.z) > 0.9 ? 0 : 1);
      z.addScaledVector(dir, -z.dot(dir));
      return makeCsys("edge", t(viewer.toWorld(e.part, ed.start)), t(z), t(dir));
    }
    if (ed.center && ed.axis) return makeCsys("circle centre", t(viewer.toWorld(e.part, ed.center)), t(viewer.dirToWorld(e.part, ed.axis)));
    return null;
  }
  const f = e.face!;
  if (f.type === "plane" && f.normal) {
    // X along the face's longest straight edge, if it has one.
    const lines = f.edges.map(i => e.part.data.edges[i]).filter(x => x?.type === "line").sort((a, b) => b.length - a.length);
    return makeCsys("face", t(viewer.toWorld(e.part, f.centroid)), t(viewer.dirToWorld(e.part, f.normal)), lines[0]?.dir && t(viewer.dirToWorld(e.part, lines[0].dir)));
  }
  const ax = faceAxis(f);
  if (ax) return makeCsys("cylinder axis", t(viewer.toWorld(e.part, ax.o)), t(viewer.dirToWorld(e.part, ax.d)));
  return null;
}

/** Pinned measurements with no names to follow (a STEP file, not a modelled part) keep their picks here, so their arc condition can still change. */
const pinPicks = new WeakMap<Measurement, { ents: Entity[]; mode?: CircleMode; modes?: [CircleMode, CircleMode] }>();
/** The arc condition a pinned measurement keeps: its source, or its kept picks. */
const condOf = (m: Measurement): { mode?: CircleMode; modes?: [CircleMode, CircleMode] } | null => m.src?.type === "smart" ? m.src : pinPicks.get(m) ?? null;
/** The selected pinned measurement whose arc condition can change, while nothing live is shown. */
function selectedCond() {
  if (state.live) return null;
  const m = state.measurements.find(x => x.id === state.selectedMeasurement);
  return m && m.data.modes && condOf(m) ? m : null;
}
/** A pinned measurement's arc condition changed: measure it again and save. */
function applyCond(m: Measurement) {
  const kept = pinPicks.get(m);
  if (!kept) { remeasureOne(m); return; }
  const n = smartMeasure(viewer, kept.ents, m.color, { circleMode: kept.mode, arcModes: kept.modes });
  const keep = { id: m.id, color: m.color, visible: m.visible };
  for (const k of Object.keys(m)) delete (m as unknown as Record<string, unknown>)[k];
  Object.assign(m, tagParts(n, kept.ents.map(e => e.part)), keep);
  saveMeasurements();
  refreshMeasurements();
}

/**
 * Arc/circle condition of the live result, or of the selected pinned measurement (which keeps its own):
 * Centre, Minimum, Maximum, or Custom = one condition per pick (`setArcMode`).
 */
function setCircleMode(mode: CircleMode | "custom") {
  const pinned = selectedCond();
  if (pinned) {
    const c = condOf(pinned)!;
    if (mode === "custom") c.modes = [c.modes?.[0] ?? c.mode ?? "center", c.modes?.[1] ?? c.mode ?? "center"];
    else { c.mode = mode; delete c.modes; }
    applyCond(pinned);
    return;
  }
  if (mode === "custom") state.arcModes = state.arcModes ?? [state.circleMode, state.circleMode];
  else { state.circleMode = mode; state.arcModes = null; }
  if (state.livePicks.length === 2) showLive(state.livePicks);
}

/** One pick's condition under Custom (0 = the first pick). */
function setArcMode(i: 0 | 1, mode: CircleMode) {
  const pinned = selectedCond();
  if (pinned) {
    const c = condOf(pinned)!;
    const m: [CircleMode, CircleMode] = c.modes ? [...c.modes] : [c.mode ?? "center", c.mode ?? "center"];
    m[i] = mode; c.modes = m;
    applyCond(pinned);
    return;
  }
  const m: [CircleMode, CircleMode] = state.arcModes ? [...state.arcModes] : [state.circleMode, state.circleMode];
  m[i] = mode; state.arcModes = m;
  if (state.livePicks.length === 2) showLive(state.livePicks);
}

function pinLive() {
  const m = state.live;
  if (!m) return;
  state.live = null;
  const refs = pickRefs(state.livePicks);
  const cond = { mode: state.circleMode, ...(state.arcModes ? { modes: [...state.arcModes] as [CircleMode, CircleMode] } : {}) };
  if (refs) m.src = { type: "smart", ...cond, picks: refs };
  else if (state.livePicks.length === 2 && m.data.modes) pinPicks.set(m, { ents: [...state.livePicks], ...cond });
  nextColor();
  addMeasurement(m);
}

/**
 * Details of the live result (or the selected pinned measurement) in a card in
 * the viewport corner, away from the model; the label on the model stays one line.
 */
/** Copies a displayed value; a single number with a unit is copied as the bare number. */
function copyValue(text: string) {
  const txt = text.trim();
  const bare = /^[RØ]?S?Ø?\s*(-?[\d.]+(?:e[-+]?\d+)?)\s*(mm|cm|m|in|ft|°)$/.exec(txt);
  const out = bare ? bare[1] : txt;
  state.lastCopied = out;
  navigator.clipboard?.writeText(out).then(() => toast(t("Copied {v}", { v: out })), () => toast(t("Copy failed; value {v}", { v: out }), true));
}

/** Arc/circle condition buttons (Centre / Minimum / Maximum, Custom with two round picks) and, under Custom, one select per pick. */
function modesHtml(m: Measurement) {
  if (!m.data.modes || (m !== state.live && !condOf(m))) return "";
  const cur = String(m.data.mode), round = String(m.data.round ?? "ab");
  const list: { mode: CircleMode | "custom"; label: string }[] = [...CIRCLE_MODES, ...(round === "ab" ? [{ mode: "custom" as const, label: "Custom" }] : [])];
  const btns = list.map(x => `<button data-cmode="${x.mode}" class="${x.mode === cur ? "on" : ""}" aria-pressed="${x.mode === cur}">${esc(t(x.label))}</button>`).join("");
  const sel = (i: 0 | 1, v: string) => `<label>${esc(t(i ? "Second" : "First"))} <select data-amode="${i}">${CIRCLE_MODES.map(x => `<option value="${x.mode}"${x.mode === v ? " selected" : ""}>${esc(t(x.label))}</option>`).join("")}</select></label>`;
  const custom = cur === "custom" ? `<div class="amodes">${sel(0, String(m.data.modeA))}${sel(1, String(m.data.modeB))}</div>` : "";
  return `<div class="modes seg" title="${esc(t("Arc/circle condition"))}">${btns}</div>${custom}`;
}

function renderReadout() {
  const box = $("#readout");
  const m = state.live ?? state.measurements.find(x => x.id === state.selectedMeasurement);
  if (!m || !m.visible) { box.hidden = true; return; }
  const f = formatMeasurement(m);
  box.style.setProperty("--c", m.color);
  const det = f.pairs
    ? f.pairs.map(([k, x]) => `<span>${esc(k)} <b class="cp" translate="no" title="${esc(t("Click to copy, or drag into a box"))}">${esc(x)}</b></span>`)
    : f.details.map(d => `<span>${esc(d)}</span>`);
  const unitOpts = UNIT_LIST.map(u => `<option${u === units.current ? " selected" : ""}>${u}</option>`).join("");
  const decOpts = ["", "0", "1", "2", "3", "4", "5", "6"].map(d => `<option value="${d}"${String(units.decimals ?? "") === d ? " selected" : ""}>${d === "" ? t("auto") : t("{n} dp", { n: d })}</option>`).join("");
  box.classList.toggle("floating", state.readoutFloat);
  box.innerHTML = `<div class="ttl"><span>${esc(f.title)}</span><span class="hud-units"><button class="x dock" title="${t(state.readoutFloat ? "Dock in the corner" : "Float next to the measurement")}">${state.readoutFloat ? "⇲" : "⇱"}</button><select data-hud="units" title="${t("Units")}">${unitOpts}</select><select data-hud="decimals" title="${t("Decimal places")}">${decOpts}</select><button class="x close" title="${t("Close (Esc)")}">✕</button></span></div>
    <div class="val"><b class="cp" translate="no" title="${t("Click to copy, or drag into a box")}">${esc(f.value)}</b></div>${modesHtml(m)}<div class="det">${det.join("")}</div><div class="acts"></div>`;
  box.querySelector(".dock")!.addEventListener("click", () => {
    state.readoutFloat = !state.readoutFloat;
    storage.set("sv:readout", state.readoutFloat ? "float" : "dock");
    renderReadout();
  });
  box.querySelectorAll<HTMLElement>(".cp").forEach(el => { el.addEventListener("click", () => copyValue(el.textContent ?? "")); dragValue(el); });
  box.querySelector<HTMLSelectElement>('[data-hud="units"]')!.addEventListener("change", e => setUnits((e.target as HTMLSelectElement).value as Unit));
  box.querySelector<HTMLSelectElement>('[data-hud="decimals"]')!.addEventListener("change", e => setDecimals((e.target as HTMLSelectElement).value));
  box.querySelector(".close")!.addEventListener("click", () => {
    if (m === state.live) handlePick(null);
    else { state.selectedMeasurement = null; refreshMeasurements(); }
  });
  box.querySelectorAll<HTMLElement>("[data-cmode]").forEach(b => b.addEventListener("click", () => setCircleMode(b.dataset.cmode as CircleMode | "custom")));
  box.querySelectorAll<HTMLSelectElement>("[data-amode]").forEach(el => el.addEventListener("change", () => setArcMode(Number(el.dataset.amode) as 0 | 1, el.value as CircleMode)));
  const acts = box.querySelector(".acts")!;
  const add = (pic: IconName, label: string, fn: () => void) => {
    const b = document.createElement("button");
    b.className = "btn small";
    b.innerHTML = `${icon(pic, 16)} ${esc(t(label))}`;
    b.addEventListener("click", fn);
    acts.appendChild(b);
  };
  if (m === state.live) {
    add("pushpin", "Pin", pinLive);
    const e = state.selection;
    if (e && !state.livePair && e.kind === "face" && e.face?.type === "plane") add("section", "Section here", () => addSectionFromFace(e));
    if (e && !state.livePair) add("bbox", "Whole part", () => showBody(e.part));
    const frame = e && !state.livePair ? csysFrom(e) : null;
    if (frame) add("csys", "CSYS here", () => setCsys(frame));
  }
  if (csys.active) add("csys", "Global CSYS", () => setCsys(null));
  box.hidden = false;
  placeReadout();
}

/**
 * A floating readout sits beside its measurement's label and follows it as the
 * view turns, flipping sides and staying inside the viewport; docked, it keeps to the corner.
 */
function placeReadout() {
  const box = $("#readout");
  if (box.hidden) return;
  const m = state.live ?? state.measurements.find(x => x.id === state.selectedMeasurement);
  if (!state.readoutFloat || !m) { box.style.left = box.style.top = ""; return; }
  const p = new THREE.Vector3(...m.labelAt).project(viewer.camera);
  const x = ((p.x + 1) / 2) * viewer.size.x, y = ((1 - p.y) / 2) * viewer.size.y;
  const w = box.offsetWidth, h = box.offsetHeight, gap = 24, pad = 8;
  let left = x + gap;
  if (left + w > viewer.size.x - pad) left = x - gap - w;
  let top = y + gap;
  if (top + h > viewer.size.y - pad) top = y - gap - h;
  box.style.left = `${Math.max(pad, Math.min(left, viewer.size.x - w - pad))}px`;
  box.style.top = `${Math.max(pad, Math.min(top, viewer.size.y - h - pad))}px`;
}
viewer.onRender(placeReadout);


// ---------- pointer handling ----------
const lastPointer = { x: 0, y: 0 };
let downAt: { x: number; y: number; button: number } | null = null;
let moveQueued = false;
const canvas = viewer.renderer.domElement;

canvas.addEventListener("pointerdown", e => { downAt = { x: e.clientX, y: e.clientY, button: e.button }; });
canvas.addEventListener("pointerup", e => {
  if (!downAt || dragging) return;
  const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y);
  const btn = downAt.button;
  downAt = null;
  if (moved > 4 || btn !== 0 || !viewer.parts.length || modeller.picking || asm.picking || asm.regioning || (asm.active && sim.active) || thermal.probingNow() || (asm.active && asm.fillAt(e.clientX, e.clientY) >= 0)) return;
  lastPointer.x = e.clientX; lastPointer.y = e.clientY;
  const r = canvas.getBoundingClientRect();
  if (state.tool === "sectionFace") { sectionOnFace(faceUnder(e.clientX - r.left, e.clientY - r.top)); return; }
  if (asm.active && asm.isLight && viewer.pickMeshes(new THREE.Vector2(((e.clientX - r.left) / viewer.size.x) * 2 - 1, -((e.clientY - r.top) / viewer.size.y) * 2 + 1))) { lightNote(); return; }
  if (e.altKey && state.tool === "select") { selectOther(e.clientX - r.left, e.clientY - r.top); return; }
  // Ctrl+click in a part (FR-SEL-007): adds or removes a face or edge of the selection that commands take.
  if ((e.ctrlKey || e.metaKey) && state.tool === "select" && modeller.ctrlPick(e)) return;
  handlePick(snapper.pick(e.clientX - r.left, e.clientY - r.top));
});
/** A click to measure on a lightweight assembly: its display meshes have no faces, so say how to get them (once per assembly). */
let lightSaid = "";
function lightNote() {
  const id = asm.doc?.id ?? "";
  if (lightSaid === id) return;
  lightSaid = id;
  toast(t("This assembly is open lightweight, so its faces cannot be measured yet."), "info", { label: t("Build all parts"), run: () => void asm.resolve() });
}
// A model file (no part or assembly open) has no right-click menu of its own: a right-click without a drag opens the list.
canvas.addEventListener("pointerup", e => { if (e.button === 2 && rightAt && Math.hypot(e.clientX - rightAt.x, e.clientY - rightAt.y) <= 4) fileOthers(e); rightAt = null; }, true);
canvas.addEventListener("pointerdown", e => { rightAt = e.button === 2 ? { x: e.clientX, y: e.clientY } : null; }, true);
canvas.addEventListener("contextmenu", e => { if (isLongPress(e)) fileOthers(e); });
let rightAt: { x: number; y: number } | null = null;
function fileOthers(e: MouseEvent) {
  if (!viewer.parts.length || modeller.active || asm.active || state.tool !== "select" || othersAt(e.clientX, e.clientY).length < 2) return;
  downAt = null;
  openOthers(e.clientX, e.clientY);
}
/** Every face and edge under a point of the window, hidden ones included, front to back (FR-SEL-004). */
function othersAt(x: number, y: number, kinds: OtherKinds = "both"): OtherPick[] {
  const r = canvas.getBoundingClientRect(), eye = viewer.camera.position, look = viewer.camera.getWorldDirection(new THREE.Vector3());
  const deep = (q: THREE.Vector3) => q.clone().sub(eye).dot(look);
  const owner = (part: Part, face: number) => modeller.active ? modeller.faceOwner(face) : asm.active ? asm.shownName(viewer.parts.indexOf(part)) : viewer.parts.length > 1 ? part.data.name : "";
  const out: OtherPick[] = [];
  const add = (p: OtherPick, s: Snap) => { otherSnaps.set(p, s); out.push(p); };
  if (kinds !== "edge") for (const s of snapper.facesUnder(x - r.left, y - r.top)) {
    const f = s.face!, part = s.part;
    if (modeller.active && modeller.ownPreview(f.id)) continue;
    add({ kind: "face", label: faceLabel(f), owner: owner(part, f.id), dist: deep(s.point), shape: () => faceTris(part.mesh, f.triStart, f.triCount) }, s);
  }
  if (kinds !== "face") for (const { part, edge, point } of snapper.edgesUnder(x - r.left, y - r.top)) {
    if (modeller.active && edge.faces.some(k => modeller.ownPreview(k))) continue;
    add({ kind: "edge", label: edgeLabel(edge), owner: owner(part, edge.faces[0]), dist: deep(point), shape: () => edgePairs(edge.pts, viewer.placing(part)) }, { kind: "onEdge", point, part, edge, px: 0 });
  }
  // Editing in context: the components around the part too.
  if (modeller.active) out.push(...modeller.contextUnder(x, y).filter(p => kinds === "both" || kinds === p.kind));
  return orderPicks(out, kinds);
}
const otherSnaps = new WeakMap<OtherPick, Snap>();
let otherLit: THREE.Object3D | null = null;
function lightOther(p: OtherPick | null) {
  if (otherLit) { viewer.scene.remove(otherLit); const m = otherLit as THREE.Mesh; m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
  otherLit = p ? litShape(p, viewer.size) : null;
  if (otherLit) viewer.scene.add(otherLit);
  viewer.invalidate();
}
/** Select other…: the list beside the pointer; the row chosen is picked as a click on it would be. */
function openOthers(x: number, y: number, kinds: OtherKinds = "both") {
  const picks = othersAt(x, y, kinds);
  if (!picks.length) return;
  hideSnapMarks();
  showEntity(hl.hoverFace, hl.hoverEdge, null);
  openOtherList(picks, x, y, { lit: lightOther, back: () => canvas.focus(), pick: (p, e) => { canvas.focus(); pickOther(p, x, y, e); } });
}
/**
 * Plays a click at (x, y) while every pick answers with `p`: the open command, Smart measure, the sketch or a study's
 * panel takes it like any other click. The view controls stay out of it.
 */
function pickOther(p: OtherPick, x: number, y: number, keys?: MouseEvent) {
  const was = modeller.pickState(), said = document.querySelectorAll(".toast").length;
  snapper.forced = otherSnaps.get(p) ?? "none";
  modeller.forceContext(snapper.forced === "none" ? p : null);
  const on = viewer.controls.enabled;
  viewer.controls.enabled = false;
  const click = (type: string, buttons: number) => canvas.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, view: window, clientX: x, clientY: y, button: 0, buttons,
    pointerId: 1, pointerType: "pen", isPrimary: true, detail: 1, ctrlKey: !!keys?.ctrlKey, metaKey: !!keys?.metaKey }));
  click("pointerdown", 1);
  click("pointerup", 0);
  viewer.controls.enabled = on;
  // The part's context toolbar reads the pick a moment later.
  setTimeout(() => {
    snapper.forced = null;
    modeller.forceContext(null);
    snapper.reset();
    if (was !== null && modeller.pickState() === was && document.querySelectorAll(".toast").length === said) toast(p.kind === "face" ? t("This command does not take that face.") : t("This command does not take that edge."), "warn");
  }, 0);
}
/** Select other (FR-SEL-004): Alt+click picks the next face behind, cycling at the same spot. */
let otherAt: { x: number; y: number; i: number } | null = null;
function selectOther(x: number, y: number) {
  const faces = snapper.facesUnder(x, y);
  if (!faces.length) { handlePick(null); return; }
  const same = otherAt && Math.hypot(otherAt.x - x, otherAt.y - y) <= 4;
  const i = same ? (otherAt!.i + 1) % faces.length : Math.min(1, faces.length - 1);
  otherAt = { x, y, i };
  handlePick(null);
  handlePick(faces[i]);
  toast(t("Face {i} of {n} under the cursor (Alt+click for the next)", { i: i + 1, n: faces.length }));
}
canvas.addEventListener("pointermove", e => {
  lastPointer.x = e.clientX; lastPointer.y = e.clientY;
  // A box or lasso drag stops its pointerup, so a press left over is dropped once no button is held.
  if (!e.buttons) downAt = null;
  if (moveQueued) return;
  moveQueued = true;
  requestAnimationFrame(() => { moveQueued = false; if (viewer.parts.length) hover(); else hoverGlyph(null); });
});
canvas.addEventListener("pointerleave", () => { hideSnapMarks(); showEntity(hl.hoverFace, hl.hoverEdge, null); setHoverKind(canvas, null); });
installHoverCursors();
/**
 * The hover glyph beside the cursor (FR-SEL-012): the sketch entity or plane the part controller reports,
 * else the kind of the model snap under the cursor. None while orbiting or another view tool owns the pointer.
 */
function hoverGlyph(snapKind: string | null) {
  const own = modeller.hoverGlyph(lastPointer.x, lastPointer.y);
  setHoverKind(canvas, own ?? hoverKindOfSnap(snapKind));
}
canvas.addEventListener("contextmenu", e => e.preventDefault());

function hideSnapMarks() { $("#snap-marker").hidden = true; $("#snap-hint").hidden = true; }

function hover() {
  if (downAt && (Math.abs(lastPointer.x - downAt.x) > 4 || Math.abs(lastPointer.y - downAt.y) > 4)) {
    hideSnapMarks(); setHoverKind(canvas, null); return; // orbiting
  }
  if (section.arrowHot) { hideSnapMarks(); showEntity(hl.hoverFace, hl.hoverEdge, null); setHoverKind(canvas, null); return; }
  // probing a result plot: the plot shows the value under the pointer; no snap marks over it
  // drawing marks for the Assistant: the pen draws its own marks; Smart measure's tint and snaps would mislead
  if (aiPanel?.drawing) { hideSnapMarks(); showEntity(hl.hoverFace, hl.hoverEdge, null); setHoverKind(canvas, null); return; }
  if (sim.probingNow()) { hideSnapMarks(); showEntity(hl.hoverFace, hl.hoverEdge, null); setHoverKind(canvas, null); return; }
  // over a matching-hole preview: a click there leaves the hole out, so no snap marks under it
  if (asm.active && asm.fillAt(lastPointer.x, lastPointer.y) >= 0) { hideSnapMarks(); showEntity(hl.hoverFace, hl.hoverEdge, null); setHoverKind(canvas, null); return; }
  const r = canvas.getBoundingClientRect();
  if (state.tool === "sectionFace") {
    // Picking a face to cut on: light up the whole face under the cursor, no point snapping.
    hideSnapMarks();
    const f = faceUnder(lastPointer.x - r.left, lastPointer.y - r.top);
    showEntity(hl.hoverFace, hl.hoverEdge, f ? { part: f.part, face: f.face, kind: "face" } : null);
    setHoverKind(canvas, f ? "face" : null);
    return;
  }
  const snap = snapper.pick(lastPointer.x - r.left, lastPointer.y - r.top);
  state.lastSnap = snap;
  hoverGlyph(snap?.kind ?? null);
  // The hovered edge's centre or midpoint, shown faintly so it can be picked (CAD-app-style inference).
  const hint = snapper.hint, hintEl = $("#snap-hint");
  hintEl.hidden = !hint || (!!snap && snap.point.distanceTo(hint.point) < 1e-9);
  if (hint && !hintEl.hidden) {
    const hs = hint.point.clone().project(viewer.camera);
    hintEl.dataset.kind = hint.kind;
    hintEl.style.transform = `translate(${((hs.x + 1) / 2) * viewer.size.x}px, ${((1 - hs.y) / 2) * viewer.size.y}px)`;
  }
  const marker = $("#snap-marker");
  if (!snap) {
    marker.hidden = true;
    showEntity(hl.hoverFace, hl.hoverEdge, null);
    $("#st-snap").textContent = "";
    $("#st-coord").textContent = "";
    return;
  }
  const scr = snap.point.clone().project(viewer.camera);
  marker.hidden = false;
  marker.dataset.kind = snap.kind;
  marker.style.transform = `translate(${((scr.x + 1) / 2) * viewer.size.x}px, ${((1 - scr.y) / 2) * viewer.size.y}px)`;
  const labels: Record<string, string> = { onCap: "Section", vertex: "Vertex", midpoint: "Midpoint", quadrant: "Quadrant", intersection: "Intersection", circleCenter: "Centre", faceCenter: "Face centre", onEdge: "Edge", onFace: "Face" };
  const tag = snap.section && snap.kind !== "onCap" ? t("Cut {what}", { what: t(labels[snap.kind]).toLowerCase() }) : t(labels[snap.kind]);
  marker.innerHTML = `<i class="glyph"></i>` + (snap.kind === "onFace" ? "" : `<span class="snap-tag">${tag}</span>`);
  $("#st-snap").textContent = tag;
  $("#st-coord").textContent = fmtVec(snap.point, true, true) + (snap.normal ? `   n ${fmtVec(snap.normal, false)}` : "");
  const ent = entityFromSnap(snap);
  showEntity(hl.hoverFace, hl.hoverEdge, ent.kind === "point" ? null : ent);
}

// ---------- measurements list ----------
function refreshMeasurements() {
  const host = $("#m-list");
  $("#m-count").textContent = String(state.measurements.length);
  for (const id of ["#m-csv", "#m-json", "#m-pdf", "#m-clear"]) $<HTMLButtonElement>(id).disabled = !state.measurements.length && id !== "#m-pdf" || !viewer.parts.length;
  if (!state.measurements.length) emptyState(host, {
    icon: "ruler", title: t("No measurements yet"),
    text: t(viewer.parts.length ? "Click a face or edge with Smart measure; pin a result to keep it here." : "Open a model, then click faces and edges to measure them."),
    cta: t(viewer.parts.length ? "Start Smart measure" : "Open file"),
    action: () => { if (!viewer.parts.length) openPicker(); else { setTool("select"); vpEl.querySelector("canvas")?.focus(); } },
  });
  else {
    const focusedIdx = document.activeElement?.closest("#m-list .m-item") ? [...host.children].indexOf(document.activeElement.closest(".m-item")!) : -1;
    host.innerHTML = "";
    state.measurements.forEach((m, i) => {
      const f = formatMeasurement(m);
      const el = document.createElement("div");
      el.className = "m-item" + (m.id === state.selectedMeasurement ? " sel" : "");
      el.setAttribute("role", "listitem");
      el.style.setProperty("--c", m.color);
      const title = `${i + 1}. ${f.title}` + (m.stale ? ` (${t("out of date")})` : "");
      el.innerHTML = `<span class="dot" aria-hidden="true"></span><button class="m-main" aria-pressed="${m.id === state.selectedMeasurement}" title="${esc(`${title}: ${f.value}`)}"><span class="t">${esc(title)}</span><span class="val">${esc(f.value)}</span></button>
        <span class="acts"><input type="color" value="${m.color}" title="${t("Colour")}" aria-label="${t("Colour of measurement {n}", { n: i + 1 })}"><button title="${t("Show/hide")}" aria-label="${t(m.visible ? "Hide measurement {n}" : "Show measurement {n}", { n: i + 1 })}" aria-pressed="${m.visible}">${icon(m.visible ? "show" : "hide", 16)}</button><button title="${t("Delete")}" aria-label="${t("Delete measurement {n}", { n: i + 1 })}">✕</button></span>`;
      el.querySelector(".m-main")!.addEventListener("click", () => { state.selectedMeasurement = m.id; refreshMeasurements(); });
      const [color, vis, del] = el.querySelectorAll<HTMLElement>(".acts input, .acts button");
      color.addEventListener("click", e => e.stopPropagation());
      color.addEventListener("input", e => { m.color = (e.target as HTMLInputElement).value; saveMeasurements(); refreshMeasurements(); });
      vis.addEventListener("click", e => { e.stopPropagation(); m.visible = !m.visible; saveMeasurements(); refreshMeasurements(); });
      del.addEventListener("click", e => { e.stopPropagation(); deleteMeasurement(m.id); });
      host.appendChild(el);
    });
    if (focusedIdx >= 0) (host.children[Math.min(focusedIdx, host.children.length - 1)] as HTMLElement | undefined)?.querySelector<HTMLElement>(".m-main")?.focus();
  }
  annotations.sync(state.live ? [...state.measurements, state.live] : state.measurements, state.live?.id ?? state.selectedMeasurement);
  renderReadout();
}

function deleteMeasurement(id: string) {
  state.measurements = state.measurements.filter(m => m.id !== id);
  if (state.selectedMeasurement === id) state.selectedMeasurement = null;
  saveMeasurements();
  refreshMeasurements();
}

$("#labels").addEventListener("click", e => {
  const el = (e.target as HTMLElement).closest<HTMLElement>(".m-label");
  const id = el?.dataset.id;
  if (!id) return;
  if (el!.dataset.dragged) { delete el!.dataset.dragged; return; }
  state.selectedMeasurement = state.selectedMeasurement === id ? null : id;
  refreshMeasurements();
});

// A right-click on a label lying on the part opens the part's menu for the geometry under it.
$("#labels").addEventListener("contextmenu", e => {
  if ((e.target as HTMLElement).closest(".m-note")) return;
  if (modeller.labelMenu(e)) { e.preventDefault(); e.stopPropagation(); }
});

// Double-click a note to change its text.
$("#labels").addEventListener("dblclick", async e => {
  const id = (e.target as HTMLElement).closest<HTMLElement>(".m-note")?.dataset.id;
  const m = state.measurements.find(x => x.id === id);
  if (!m) return;
  const text = await noteDialog(String(m.data.text ?? ""));
  if (text === null) return;
  if (!text) { deleteMeasurement(m.id); return; }
  m.data.text = text;
  saveMeasurements();
  refreshMeasurements();
});
annotations.onNoteMoved = () => saveMeasurements();

/** Asks for a note's text. Resolves with the trimmed text ("" when emptied), or null on Cancel / Esc. */
function noteDialog(initial: string): Promise<string | null> {
  const d = $<HTMLDialogElement>("#note-dlg");
  const area = $<HTMLTextAreaElement>("#note-text");
  area.value = initial;
  $("#note-title").textContent = t(initial ? "Edit note" : "Add a note");
  if (d.open) d.close();
  const opener = document.activeElement as HTMLElement | null;
  d.returnValue = "";
  d.showModal();
  area.focus();
  area.select();
  return new Promise(resolve => {
    const onClick = (e: Event) => { const a = (e.target as HTMLElement).closest<HTMLElement>("[data-a]")?.dataset.a; if (a) d.close(a); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); d.close("ok"); } };
    const onClose = () => {
      if (d.open) return;
      d.removeEventListener("click", onClick);
      d.removeEventListener("close", onClose);
      area.removeEventListener("keydown", onKey);
      opener?.focus?.();
      resolve(d.returnValue === "ok" ? area.value.trim().slice(0, 500) : null);
    };
    d.addEventListener("click", onClick);
    d.addEventListener("close", onClose);
    area.addEventListener("keydown", onKey);
  });
}

function saveMeasurements() { if (state.fileKey) storage.set(state.fileKey, JSON.stringify(state.measurements)); }
function loadMeasurements() {
  try { state.measurements = JSON.parse(storage.get(state.fileKey) ?? "[]"); } catch { state.measurements = []; }
  state.selectedMeasurement = null;
  refreshMeasurements();
  if (state.measurements.length) toast(t("Restored {n} saved measurement|Restored {n} saved measurements", { n: state.measurements.length }));
}

$("#m-clear").addEventListener("click", async () => {
  if (!state.measurements.length || !await confirmModal(t("Delete all measurements for this model?"), t("Delete all"))) return;
  state.measurements = [];
  saveMeasurements();
  refreshMeasurements();
});
$("#m-json").addEventListener("click", () => state.measurements.length ? measurementsJson(state.measurements, state.fileName) : toast(t("No measurements yet")));
$("#m-csv").addEventListener("click", () => state.measurements.length ? measurementsCsv(state.measurements, state.fileName) : toast(t("No measurements yet")));

fitTabStrip($("#left-tabs"), onLangChange);
const showLeftTab = bindTabs($("#left-tabs"), tab => { $$(".tab").forEach(t => t.classList.toggle("on", t.id === `tab-${tab}`)); if (tab === "vault") void vaultPanel.render(); });
/**
 * One tree per document, as in other CAD apps: a part's Features tab and an assembly's Assembly tab are its tree, so the
 * mesh Model tree (made for opened STEP files) is not offered beside them; it listed the same bodies or components again.
 * The viewer's Explode page goes too in an assembly: the assembly has its own Explode command and saved exploded views,
 * and the page's drag gizmo moved parts without telling the assembly.
 */
let hintSketching = false;
function syncDocTabs() {
  const app = $("#app"), isAsm = app.classList.contains("asm"), own = isAsm || app.classList.contains("model");
  hintFitsView(app.classList.contains("gerber"));
  const tree = $("#t-tree");
  if (tree.hidden !== own) {
    tree.hidden = own;
    if (own && tree.classList.contains("on")) showLeftTab(isAsm ? "asm" : "features");
  }
  if (app.classList.contains("sketching") !== hintSketching) { hintSketching = !hintSketching; updateHint(); }
  const xp = $("#rt-explode");
  if (xp.hidden !== isAsm) {
    xp.hidden = isAsm;
    if (isAsm && xp.classList.contains("on")) showPage("props");
    fitRpTabs();
  }
}
new MutationObserver(syncDocTabs).observe($("#app"), { attributes: true, attributeFilter: ["class"] });
syncDocTabs();

// The page's (and the desktop window's) title names the drawing while one is on screen, as it does a part or an
// assembly (desktop test E13: it stayed "MöbiusCAD"); the 3D document's title comes back when the drawing goes.
let titleUnder: string | null = null;
function syncDrawingTitle() {
  const on = $("#app").classList.contains("drawing") && !!drawing.title;
  if (on) {
    if (titleUnder === null) titleUnder = document.title;
    const t = `${drawing.title} · MöbiusCAD`;
    if (document.title !== t) document.title = t;
  } else if (titleUnder !== null) {
    document.title = titleUnder;
    titleUnder = null;
  }
}
new MutationObserver(syncDrawingTitle).observe($("#app"), { attributes: true, attributeFilter: ["class"] });
setInterval(syncDrawingTitle, 700);
// Structural analysis (FRS-structural, SA1): the Simulation tab and the Study side tab of a part.
const partSim = modeller.simAccess(), asmSim = asm.simAccess();
// An assembly's study is drawn on its shown components joined into one model (made again when the view's parts are).
let asmSimModel: { of: unknown; n: number; model: AsmModel | null } | null = null;
const simAsmModel = () => {
  const first = viewer.parts[0]?.mesh ?? null;
  if (!asmSimModel || asmSimModel.of !== first || asmSimModel.n !== viewer.parts.length) {
    asmSimModel?.model?.frame.removeFromParent();
    asmSimModel?.model?.geometry.dispose();
    asmSimModel = { of: first, n: viewer.parts.length, model: asmModel(viewer, asmSim.shown()) };
  } else if (asmSimModel.model && !asmSimModel.model.frame.parent) viewer.modelRoot.add(asmSimModel.model.frame);
  return asmSimModel.model;
};
window.addEventListener("sim-probing", () => updateHint());
{
  const seen = new MutationObserver(() => updateHint());
  seen.observe($("#mc-pm"), { attributes: true, attributeFilter: ["hidden"] });
  seen.observe($("#mc-status"), { childList: true, characterData: true, subtree: true });
}
window.addEventListener("ai-drawing", () => updateHint());
const sim = new SimController({
  viewer,
  section,
  asm: () => asm.active,
  doc: () => (asm.active ? asmSim.doc() : partSim.doc()),
  change: (label, fn) => { if (asm.active) asmSim.change(d => fn(d)); else partSim.change(label, d => fn(d)); },
  markUnsaved: () => { if (asm.active) asmSim.markUnsaved(); else partSim.markUnsaved(); },
  openSettings: () => openSettings("analysis"),
  model: () => (asm.active ? simAsmModel() : viewer.parts[0] ? partModel(viewer.parts[0]) : null),
  stateKey: () => {
    if (asm.active) return { head: [asmSim.stateKey()], tail: [] };
    const d = partSim.doc();
    if (!d) return { head: [], tail: [] };
    const own = Object.entries(d.bodies ?? {}).filter(([, b]) => b.material).map(([k, b]) => [k, b.material]);
    return { head: [d.features, d.rollback, d.vars ?? null, d.material ?? null], tail: own.length ? [own] : [] };
  },
  comps: () => (asm.active ? asmSim.comps() : []),
  bodies: () => (asm.active ? [] : partSim.bodies()),
  mates: () => (asm.active ? asmSim.mates() : []),
  faceNames: () => (asm.active ? simAsmModel()?.names ?? [] : partSim.faceNames()),
  simGeo: (lin, ang) => (asm.active ? asmSim.simGeo(lin, ang) : partSim.simGeo(lin, ang)),
  idle: () => (asm.active ? asmSim.idle() : partSim.idle()),
  building: () => asm.active && asmSim.building(),
  redraw: () => { if (!asm.active) partSim.redraw(); },
  picked: () => (asm.active ? [] : partSim.picked()),
  makePart: (tris, st) => (asm.active ? Promise.resolve(false) : modeller.fromTopology(tris, st)),
  makeMilled: (mill, st) => (asm.active ? Promise.resolve(false) : modeller.fromMilling(mill, st)),
  clearPick: () => { if (!asm.active) partSim.clearPick(); },
  addSection: axis => {
    if (!section.canAdd) { toast(t("Up to 3 section planes"), true); return; }
    const a = new THREE.Vector3(...axis), c = viewer.computeBounds().getCenter(new THREE.Vector3());
    const m = Math.max(...axis.map(Math.abs)), lab = Math.abs(axis[0]) === m ? "YZ" : Math.abs(axis[1]) === m ? "XZ" : "XY";
    section.add(m > 0.9999 * Math.hypot(...axis) ? lab : "Face", a.normalize(), c.dot(a));
    renderSections();
  },
  faceAt: (x, y) => {
    const r = viewer.renderer.domElement.getBoundingClientRect();
    const f = faceUnder(x - r.left, y - r.top);
    if (!f) return null;
    if (!asm.active) return { faceId: f.face.id, point: f.point.toArray() as [number, number, number] };
    const m = simAsmModel(), k = m ? m.parts.indexOf(viewer.parts.indexOf(f.part)) : -1;
    return m && k >= 0 ? { faceId: m.faceOff[k] + f.part.data.faces.indexOf(f.face), point: viewer.toPart(f.part, f.point.clone()).toArray() as [number, number, number] } : null;
  },
  snapAt: (x, y) => {
    const r = viewer.renderer.domElement.getBoundingClientRect();
    const s = snapper.pick(x - r.left, y - r.top);
    if (!s) return null;
    const point = viewer.toPart(s.part, s.point.clone()).toArray() as [number, number, number];
    if (!asm.active) return { kind: s.kind, point, edge: s.edge };
    // the edge as the joined model has it: its faces count through every component
    const m = simAsmModel(), k = m ? m.parts.indexOf(viewer.parts.indexOf(s.part)) : -1;
    const ei = s.edge ? s.part.data.edges.indexOf(s.edge) : -1;
    return m && k >= 0 ? { kind: s.kind, point, edge: ei >= 0 ? m.edges[m.edgeOff[k] + ei] : undefined } : null;
  },
  showTab: () => { if (!$("#t-sim").hidden) showLeftTab("sim"); },
});
/** A thermal study's results beside a package map the user picks (FR-TRES-030): a ZIP, or the .vtu with its files. */
sim.readMap = () => new Promise(done => {
  const inp = document.createElement("input");
  inp.type = "file"; inp.multiple = true; inp.accept = ".zip,.vtu,.json,.csv,.png,.txt"; inp.hidden = true; inp.id = "sim-map-input";
  document.body.append(inp);
  let ended = false;
  const end = (v: { pkg: ThermalPackage; name: string } | null) => { if (ended) return; ended = true; inp.remove(); done(v); };
  inp.addEventListener("cancel", () => end(null));
  inp.addEventListener("change", async () => {
    const files = [...(inp.files ?? [])];
    try {
      const th = files.length ? await thermalFilesOf(files) : null;
      if (!th) { if (files.length) toast(t("No thermal map among these files: pick the package's ZIP, or its .vtu."), "warn"); end(null); return; }
      const pkg = await readPackageAsking(th.files, th.name);
      end(pkg ? { pkg, name: th.name } : null);
    } catch (err) { toast(thermalErrorText(err, files[0]?.name ?? ""), true); end(null); }
  });
  inp.click();
});
asm.simHook = { active: () => sim.active, click: e => sim.click(e), changed: () => sim.changed() };
// Enter and Esc of a study's open panel over an assembly (a part's own key handler passes them on itself)
window.addEventListener("keydown", e => {
  if (!asm.active || !sim.active || (e.key !== "Enter" && e.key !== "Escape")) return;
  const tg = e.target as HTMLElement;
  if (tg.closest?.("dialog") || (tg.tagName === "INPUT" && !tg.closest("#sim-pm")) || tg.tagName === "TEXTAREA" || tg.tagName === "SELECT") return;
  if (sim.key(e)) { e.preventDefault(); e.stopPropagation(); }
}, true);
modeller.simHook = { active: () => !asm.active && sim.active, click: e => sim.click(e), key: e => sim.key(e), changed: () => sim.changed(), plotting: () => sim.plotting, menu: f => sim.menu(f) };
modeller.penOn = () => !!aiPanel?.drawing;
partListeners.push(() => sim.rebuilt());
// Local vault (FRS 12.5): the Vault tab.
const vaultPanel = new VaultPanel($("#vault-panel"), {
  open: async (name, data, replace) => {
    const buf = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
    const go = async () => {
      if (modeller.isPartName(name)) await modeller.openFile({ name, data: buf });
      else if (asm.isAsmName(name)) await asm.openFile({ name, data: buf });
      else await openFiles([new File([buf], name)]);
    };
    // A vault file reloaded after a vault action stays in its own tab instead of opening a second one, and the Vault
    // tab or the Vault explorer the action came from stays in front (opening a part shows its Features tab).
    const onVault = !!replace && $("#tab-vault").classList.contains("on");
    const onExplorer = !!replace && vaultExplorer.open;
    if (replace && docs) await docs.replacing(go); else await go();
    if (onVault && !drawing.open && !$("#tab-vault").classList.contains("on")) showLeftTab("vault");
    if (onExplorer && !vaultExplorer.open) vaultExplorer.show();
  },
  // A board's thermal package found beside its STEP in the vault goes on the model just opened (FR-TPKG-006).
  pair: async (name, data) => {
    const buf = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
    const th = await thermalZip(buf);
    // a Gerber set beside the board's STEP (FR-TBRD-020)
    if (!th) return sniff(new Uint8Array(buf, 0, Math.min(8192, buf.byteLength))) === "zip" || isPcbName(name) ? useBoardGerber([{ name, data: buf }]) : false;
    if (!viewer.parts.length || thermal.has()) return false;
    await openThermal(th, name.replace(/\.zip$/i, ""), undefined, buf);
    return thermal.has();
  },
  show: async id => {
    const tab = docs?.tabs.find(x => x !== docs!.active && (x.state as { vault?: { id: string } | null } | null)?.vault?.id === id);
    if (!tab) return false;
    await docs!.activate(tab.id);
    return true;
  },
  recent: (name, data, ref) => void recentAdd([{ name, data }], ref),
  added: (id: string): Promise<void> => drawingsIntoVault(id).catch(e => toast(t("Could not save: {err}", { err: t((e as Error).message) }), true)),
  // The explorer's preview: a small picture of the 3D view (not of a drawing over it).
  thumb: async () => {
    const c = viewPicture(360, 270);
    if (!c) return null;
    const blob = await new Promise<Blob | null>(res => c.toBlob(res, "image/png"));
    return blob ? new Uint8Array(await blob.arrayBuffer()) : null;
  },
  doc: () => {
    const k = fileMenuLive();
    if (k === "drawing") return { name: drawing.title, kind: "drawing", tie: drawing.vault, bytes: async () => (await drawing.packed())?.data ?? null, setVault: v => { drawing.setVault(v); docs?.render(); }, markSaved: () => drawing.markSaved() };
    if (k === "part" && modeller.active) return { name: plainLabel(modeller.partName), kind: "part", tie: modeller.vault, bytes: () => modeller.partBytes(), setVault: v => modeller.setVault(v), markSaved: () => modeller.markSaved() };
    if (k === "asm" && asm.active) return { name: asm.title, kind: "assembly", tie: asm.vault, bytes: async () => asm.bytes(), setVault: v => asm.setVault(v), markSaved: () => asm.markSaved() };
    return null;
  },
});
/**
 * Shows the vault's file list: the Vault tab of the side panel, or, when that panel is not on screen (a
 * drawing, a PCB, a phone, the panel folded away), the same list in a window.
 */
function showVault(force = false) {
  // The Vault explorer on screen shows the vault already; a command that needs the panel moves it aside.
  if (vaultExplorer.open) { if (!force && vaultPanel.vault) return; vaultExplorer.hide(); }
  const panel = $("#vault-panel"), home = $("#tab-vault");
  const win = document.getElementById("vault-win") as HTMLDialogElement | null;
  if (win?.open) return;
  const side = $("#tree-panel");
  if ($("#app").classList.contains("home")) {
    panels.show("left");
    // the panel slides open there, so its width says nothing yet
    if (innerWidth > 900 && !drawing.open) { showLeftTab("vault"); return; }
  }
  if (!drawing.open && side.offsetParent !== null && side.getBoundingClientRect().width > 150) { showLeftTab("vault"); return; }
  let d = win;
  if (!d) {
    d = document.createElement("dialog");
    d.id = "vault-win";
    d.className = "modal v-dlg vault-win";
    d.setAttribute("aria-labelledby", "vault-win-title");
    d.innerHTML = `<div class="vault-win-h"><h3 id="vault-win-title">${t("Vault")}</h3><button class="btn small" data-a="close">${t("Close")}</button></div><div class="vault-win-b"></div>`;
    document.body.appendChild(d);
    trapFocus(d, () => d!.open);
    d.querySelector("[data-a=close]")!.addEventListener("click", () => d!.close());
    d.addEventListener("close", () => home.appendChild(panel));
  }
  d.querySelector(".vault-win-b")!.appendChild(panel);
  void vaultPanel.render();
  d.showModal();
}
/** File > Properties of a model file or an assembly: the Properties page's content in a window, put back on close. */
function showPropsWindow() {
  const props = $("#props"), home = $("#rp-props");
  let d = document.getElementById("props-win") as HTMLDialogElement | null;
  if (d?.open) return;
  if (!d) {
    d = document.createElement("dialog");
    d.id = "props-win";
    d.className = "modal props-win";
    d.setAttribute("aria-labelledby", "props-win-title");
    d.innerHTML = `<div class="vault-win-h"><h3 id="props-win-title"></h3><button class="btn small" data-a="close"></button></div><div class="props-win-b"></div>`;
    document.body.appendChild(d);
    trapFocus(d, () => d!.open);
    d.querySelector("[data-a=close]")!.addEventListener("click", () => d!.close());
    d.addEventListener("close", () => home.appendChild(props));
  }
  d.querySelector("#props-win-title")!.textContent = t("Properties");
  d.querySelector("[data-a=close]")!.textContent = t("Close");
  d.querySelector(".props-win-b")!.appendChild(props);
  d.showModal();
}
const vaultMenu = new VaultMenu({ panel: vaultPanel, showPanel: showVault, showExplorer: () => vaultExplorer.show() });
/** The Vault button says which vault is open. */
function syncVaultButton() {
  const b = $("#vault-btn"), v = vaultPanel.vault;
  b.classList.toggle("on", !!v);
  b.title = v ? t("Vault {name}: check out, check in, history, versions", { name: v.info.name }) : tApp("Vault: keep every version of your files, in a folder or in the browser", "Vault: keep every version of your files, in a folder or in the app");
  b.setAttribute("aria-label", b.title);
}
vaultPanel.onChange = syncVaultButton;
// The Vault explorer (FR-PDM-080): the vault as a file manager in a tab of its own at the bottom.
const vaultExplorer = new VaultExplorer({
  panel: vaultPanel,
  shown: on => { docs?.render(); if (on) hint("vaultex"); },
  vaultMenu: btn => vaultMenu.toggle(btn),
});
$("#app").appendChild(vaultExplorer.el);
if (docs) docs.extra = {
  label: () => (vaultPanel.vault ? t("Vault {name}", { name: vaultPanel.vault.info.name }) : t("Vault explorer")),
  present: () => vaultExplorer.tabbed,
  on: () => vaultExplorer.open,
  show: () => vaultExplorer.show(),
  hide: () => vaultExplorer.hide(),
  close: () => vaultExplorer.close(),
};
vaultPanel.onExplorer = () => vaultExplorer.show();
// Inserted parts follow their files: looked at again when the window comes back to the front.
window.addEventListener("focus", () => { if (modeller.active) void modeller.checkSources(); });
vaultPanel.listeners.add(() => { if (vaultExplorer.tabbed || drawing.vault) docs?.render(); });
onLangChange(syncVaultButton);
vaultPanel.listeners.add(() => vaultMenu.stale());
$("#vault-btn").addEventListener("click", e => vaultMenu.toggle(e.currentTarget as HTMLElement));

// ---------- display / views ----------
/** The view bar's style button and More button follow what they stand for (set where the bar is made). */
let syncHudStyle = () => {}, syncHudMore = () => {};
function setMode(m: DisplayMode) {
  viewer.setMode(m);
  edgeDepth(hl.hoverEdge); edgeDepth(hl.selEdge);
  section.rebuild();
  $$("#display-mode button").forEach(b => { b.classList.toggle("on", b.dataset.mode === m); b.setAttribute("aria-pressed", String(b.dataset.mode === m)); });
  syncHudStyle();
}
$$("#display-mode button").forEach(b => b.addEventListener("click", () => setMode(b.dataset.mode as DisplayMode)));
function setProjection(p: "perspective" | "orthographic") {
  viewer.setProjection(p);
  storage.set("sv:proj", p);
  $$("#projection button").forEach(b => { b.classList.toggle("on", b.dataset.proj === p); b.setAttribute("aria-pressed", String(b.dataset.proj === p)); });
  if (dragControls) dragControls.camera = viewer.camera;
  section.updateCamera();
}
$$("#projection button").forEach(b => b.addEventListener("click", () => setProjection(b.dataset.proj as "perspective")));
const VIEWS: Record<string, THREE.Vector3> = {
  iso: new THREE.Vector3(1, -1, 0.8), front: new THREE.Vector3(0, -1, 0), back: new THREE.Vector3(0, 1, 0),
  top: new THREE.Vector3(0, 0, 1), bottom: new THREE.Vector3(0, 0, -1), right: new THREE.Vector3(1, 0, 0), left: new THREE.Vector3(-1, 0, 0),
};
$$("#views button").forEach(b => b.addEventListener("click", () => {
  const v = b.dataset.view!;
  if (v === "more") viewsMenu(b); else if (v === "fit") viewer.fit(); else if (v === "normal") normalTo(); else viewer.viewFrom(VIEWS[v]);
}));
/** The standard views a narrow header hides, as a menu under the ▾ button beside Fit. */
function viewsMenu(btn: HTMLElement) {
  const was = document.querySelector("#views-menu");
  if (was) { was.remove(); btn.setAttribute("aria-expanded", "false"); return; }
  const m = document.createElement("div");
  m.className = "mc-menu";
  m.id = "views-menu";
  m.setAttribute("role", "menu");
  const close = () => { m.remove(); btn.setAttribute("aria-expanded", "false"); document.removeEventListener("pointerdown", away, true); document.removeEventListener("keydown", esc, true); };
  const away = (e: Event) => { if (!m.contains(e.target as Node) && e.target !== btn) close(); };
  const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); close(); btn.focus(); } };
  for (const b of $$<HTMLButtonElement>("#views button")) {
    const v = b.dataset.view!;
    if (v === "fit" || v === "more") continue;
    const it = document.createElement("button");
    it.setAttribute("role", "menuitem");
    it.dataset.view = v;
    it.innerHTML = iconSlot(v === "iso" ? MI.view : menuIcon(b.textContent ?? ""));
    it.append(b.textContent ?? "");
    it.title = b.title;
    it.addEventListener("click", () => { close(); b.click(); });
    m.append(it);
  }
  const r = btn.getBoundingClientRect();
  m.style.left = `${Math.round(r.left)}px`;
  m.style.top = `${Math.round(r.bottom + 4)}px`;
  document.body.append(m);
  btn.setAttribute("aria-expanded", "true");
  document.addEventListener("pointerdown", away, true);
  document.addEventListener("keydown", esc, true);
  m.querySelector("button")?.focus();
}
/** World box of the picked face, edge or parts, for Zoom to selection (FR-UI-103). */
function selectionBox(): THREE.Box3 | null {
  const sk = modeller.sketchSelectionBox();
  if (sk) return sk;
  const s = state.selection;
  const b = new THREE.Box3();
  if (s?.face) {
    const g = s.part.mesh.geometry, pos = g.attributes.position, idx = g.index;
    const v = new THREE.Vector3();
    for (let i = s.face.triStart * 3; i < (s.face.triStart + s.face.triCount) * 3; i++) b.expandByPoint(v.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(s.part.mesh.matrixWorld));
    return b;
  }
  if (s?.edge) {
    const v = new THREE.Vector3(), q = s.edge.pts;
    for (let i = 0; i + 2 < q.length; i += 3) b.expandByPoint(v.set(q[i], q[i + 1], q[i + 2]).applyMatrix4(s.part.mesh.matrixWorld));
    return b;
  }
  if (s) return b.expandByPoint(s.point.clone());
  const parts = state.selectedParts.length && state.selectedNode !== viewer.tree ? state.selectedParts : [];
  parts.forEach(p => b.expandByObject(p.mesh));
  return parts.length ? b : null;
}
bindValueDrops();
bindNumSteps();
bindLongPress();
bindAppMenu();
const nav = bindNavigation({
  viewer,
  views: VIEWS,
  active: () => !drawing.open && !isPcbMode() && viewer.parts.length + (modeller.active ? 1 : 0) > 0,
  normalTo: () => normalTo(),
  selectionBox,
  pointAt: (x, y) => {
    const r = viewer.renderer.domElement.getBoundingClientRect();
    const s = snapper.pick(x - r.left, y - r.top);
    if (s) {
      // A straight edge picked along its length (not at an end): the view turns about its line.
      const e = s.edge;
      if (e && e.type === "line" && !s.section && (s.kind === "onEdge" || s.kind === "midpoint")) {
        const axis = viewer.toWorld(s.part, e.end).sub(viewer.toWorld(s.part, e.start));
        if (axis.lengthSq() > 1e-12) return { p: s.point.clone(), axis };
      }
      return { p: s.point.clone() };
    }
    const f = faceUnder(x - r.left, y - r.top);
    return f ? { p: f.point.clone() } : null;
  },
  // Named views (FR-UI-104): a part or an assembly keeps them in its document; a model file for this session.
  namedViews: () => {
    if (modeller.active) return modeller.namedViews();
    if (asm.active) return asm.namedViews();
    const key = state.fileKey || state.fileName;
    if (!key) return null;
    const list = () => sessionViews.get(key) ?? [];
    return {
      list: () => [...list()],
      save: v => sessionViews.set(key, [...list().filter(x => x.name !== v.name), v]),
      remove: name => sessionViews.set(key, list().filter(x => x.name !== name)),
    };
  },
});
const sessionViews = new Map<string, NamedView[]>();
// Heads-up view bar (FR-UI-022): with a part or an assembly open, five named buttons float at the top centre of the
// view: Fit, Views, Section, the display style and More (zoom to area, previous view, projection, lasso, what is shown).
// The header's own groups (views, projection, display style) are moved into its menus, with the same buttons and
// handlers, and go back to the header for model files.
{
  const hud = document.createElement("div");
  hud.id = "hud";
  hud.className = "hud";
  // A plain group, not role=toolbar: a toolbar's arrow keys would move focus along it, so after a click on Front the
  // arrows did nothing at all; here they turn the view, as in other CAD apps (exam #78).
  hud.setAttribute("role", "group");
  hud.hidden = true;
  const caret = chev("down");
  const part = (k: string, pic: string, menu = false) => `<button type="button" data-hud="${k}"${menu ? ` aria-haspopup="true" aria-expanded="false" aria-controls="hud-${k}"` : ""}><span class="hud-i">${pic}</span><span class="hud-l"></span>${menu ? caret : ""}</button>`;
  hud.innerHTML = part("fit", icon("fit")) + part("views", icon("view"), true) + part("section", icon("section")) + part("style", "", true) + part("more", icon("show"), true);
  const btn = (k: string) => hud.querySelector<HTMLButtonElement>(`:scope > [data-hud="${k}"]`)!;
  btn("section").setAttribute("aria-pressed", "false");
  btn("fit").addEventListener("click", () => viewer.fit());
  btn("section").addEventListener("click", () => toggleSectionView());

  // The three menus: one open at a time; Esc, a click outside or a pick closes it.
  const pops = new Map<string, HTMLElement>();
  const open = (k: string | null, focus = false) => {
    for (const [name, m] of pops) {
      const on = name === k;
      if (!on && !m.hidden && focus) btn(name).focus();
      m.hidden = !on;
      btn(name).setAttribute("aria-expanded", String(on));
      if (!on) continue;
      const r = btn(name).getBoundingClientRect(), vp = $("#viewport").getBoundingClientRect();
      m.style.top = `${r.bottom - vp.top + 7}px`;
      m.style.left = `${Math.max(8, Math.min(r.left - vp.left, vp.width - m.offsetWidth - 8))}px`;
      m.style.maxHeight = `${Math.max(120, vp.bottom - r.bottom - 16)}px`;
      m.querySelector<HTMLElement>("button.on, button:not([hidden]), input")?.focus();
    }
  };
  for (const k of ["views", "style", "more"]) {
    const m = document.createElement("div");
    m.id = `hud-${k}`; m.className = "hud-pop"; m.hidden = true; m.setAttribute("role", "group");
    // a view, a style or a tool is one choice; the switches (what is shown, the lasso) stay open for the next
    m.addEventListener("click", e => { if ((e.target as HTMLElement).closest("button:not([data-stay], [data-vi-all])")) open(null, true); });
    m.addEventListener("keydown", e => {
      const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
      if (!step) return;
      const all = [...m.querySelectorAll<HTMLElement>("button, input")].filter(x => x.getClientRects().length);
      e.preventDefault(); e.stopPropagation();
      all[(all.indexOf(document.activeElement as HTMLElement) + step + all.length) % all.length]?.focus();
    });
    pops.set(k, m);
    btn(k).addEventListener("click", () => open(m.hidden ? k : null));
    $("#viewport").append(m);
  }
  document.addEventListener("pointerdown", e => { const at = e.target as Node; if (![...pops].some(([k, m]) => m.contains(at) || btn(k).contains(at))) open(null); }, true);
  // Esc closes it wherever the focus is (a click in it may leave the focus on the page).
  window.addEventListener("keydown", e => { if (e.key === "Escape" && [...pops.values()].some(m => !m.hidden)) { e.stopPropagation(); e.preventDefault(); open(null, true); } }, true);

  const more = pops.get("more")!;
  more.innerHTML = `<button type="button" data-hud="area">${icon("zoomArea")}<span></span></button><button type="button" data-hud="prev">${icon("prevView")}<span></span><kbd>Alt+Z</kbd></button>`
    + `<div class="hud-slot" data-slot="projection"></div>`
    // Lasso selection (FR-SEL-008 P2): while on, a left drag from empty space draws a lasso instead of a box.
    + `<button type="button" data-hud="lasso" data-stay aria-pressed="false">${icon("lasso")}<span></span></button><div class="hud-items" role="group"></div>`;
  more.querySelector('[data-hud="area"]')!.addEventListener("click", () => nav.startZoomArea());
  more.querySelector('[data-hud="prev"]')!.addEventListener("click", () => nav.previousView());
  more.querySelector('[data-hud="lasso"]')!.addEventListener("click", () => setPrefs({ lasso: !lassoMode() }));
  // Hide/Show item types (gap list M4): one switch per kind of reference item, plus all at once.
  const items = more.querySelector<HTMLElement>(".hud-items")!;
  const drawItems = () => {
    const on = viewItems();
    // Redrawn on every switch: keep the keyboard focus on the same control, so Esc and Tab still work.
    const had = document.activeElement instanceof HTMLElement && items.contains(document.activeElement) ? document.activeElement : null;
    const focusSel = had ? (had.dataset.vi ? `[data-vi="${had.dataset.vi}"]` : had.dataset.viAll ? `[data-vi-all="${had.dataset.viAll}"]` : null) : null;
    items.setAttribute("aria-label", t("Hide/Show items"));
    items.innerHTML = `<div class="hud-items-h">${t("Hide/Show items")}</div>`
      + VIEW_ITEMS.map(([k, label]) => `<label><input type="checkbox" data-vi="${k}"${on[k] ? " checked" : ""}> ${t(label)}</label>`).join("")
      + `<div class="hud-items-all"><button type="button" data-vi-all="1">${t("Show all")}</button><button type="button" data-vi-all="0">${t("Hide all")}</button></div>`;
    if (focusSel) items.querySelector<HTMLElement>(focusSel)?.focus();
    markMore();
  };
  /** More is lit while something in it changes what the view shows or how it picks, and its tooltip says what. */
  const markMore = () => {
    const on = viewItems(), hidden = VIEW_ITEMS.some(([k]) => !on[k]), lasso = lassoMode(), b = btn("more");
    b.classList.toggle("on", hidden || lasso);
    b.title = [t("View and selection tools"), ...(hidden ? [t("Hide/Show items (some hidden)")] : []), ...(lasso ? [t("Lasso selection")] : [])].join(" · ");
  };
  syncHudMore = markMore;
  items.addEventListener("change", e => { const i = e.target as HTMLInputElement; if (i.dataset.vi) setViewItem(i.dataset.vi as ViewItem, i.checked); });
  items.addEventListener("click", e => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-vi-all]"); if (b) setViewItem(null, b.dataset.viAll === "1"); });
  onViewItems(drawItems);

  /** The style button wears the style in use. */
  syncHudStyle = () => {
    const b = $("#display-mode").querySelector<HTMLElement>("button.on"), s = btn("style");
    if (!b) return;
    s.querySelector(".hud-i")!.innerHTML = b.querySelector("svg")!.outerHTML;
    const name = b.querySelector("span")!.textContent ?? "";
    s.title = t("Display style: {name}", { name }); s.setAttribute("aria-label", s.title);
  };
  const words = () => {
    hud.setAttribute("aria-label", t("View"));
    const say = (k: string, label: string, tip: string) => { const b = btn(k); b.querySelector(".hud-l")!.textContent = t(label); b.title = t(tip); };
    say("fit", "Fit", "Fit all (F)"); say("views", "Views", "Standard views"); say("section", "Section", "Section view"); say("style", "Style", "Display style"); say("more", "More", "View and selection tools");
    for (const [k, label] of [["area", "Zoom to area"], ["prev", "Previous view"], ["lasso", "Lasso selection"]] as const) more.querySelector(`[data-hud="${k}"] > span`)!.textContent = t(label);
    more.querySelector<HTMLElement>('[data-hud="lasso"]')!.title = t("Lasso selection: drag clockwise for what is wholly inside, anticlockwise for what it touches");
    pops.get("views")!.setAttribute("aria-label", t("Standard views")); pops.get("style")!.setAttribute("aria-label", t("Display style")); more.setAttribute("aria-label", t("More"));
    drawItems();
    syncHudStyle();
  };
  $("#viewport").append(hud);
  const moved = ([["#views", "views"], ["#projection", "more"], ["#display-mode", "style"]] as const).map(([sel, k]) => { const el = $(sel), mark = document.createComment(sel); el.before(mark); return { el, mark, to: pops.get(k)!.querySelector<HTMLElement>(".hud-slot") ?? pops.get(k)! }; });
  const sync = () => {
    const app = $("#app"), modelled = app.classList.contains("model") || app.classList.contains("asm");
    // The desktop app has no header row (desktopRow below) and a phone has no room in it, so there an opened STEP file uses this bar as well.
    const on = (modelled || ((isDesktop() || innerWidth <= 900) && $("#empty").hidden)) && !app.classList.contains("gerber");
    if (on === !hud.hidden) return;
    hud.hidden = !on;
    if (!on) open(null);
    for (const { el, mark, to } of moved) { if (on) to.append(el); else mark.after(el); }
    requestAnimationFrame(fitToolbar);
    place();
  };
  // Centred on the view, but moved left when it would reach the confirmation corner or the view cube.
  const place = () => {
    if (hud.hidden) return;
    const vp = $("#viewport").getBoundingClientRect(), w = hud.offsetWidth;
    let limit = vp.right;
    for (const el of document.querySelectorAll<HTMLElement>("#navcube, #mc-confirm:not([hidden]):not(.at-cursor), #asm-confirm:not([hidden]):not(.at-cursor)")) {
      const r = el.getBoundingClientRect();
      if (r.width && r.top < vp.top + 60) limit = Math.min(limit, r.left);
    }
    const left = Math.max(8, Math.min((vp.width - w) / 2, limit - vp.left - 8 - w));
    hud.style.left = `${Math.round(left)}px`;
  };
  new ResizeObserver(() => { sync(); place(); }).observe($("#viewport"));
  new ResizeObserver(place).observe(hud);
  for (const id of ["#mc-confirm", "#asm-confirm"]) new MutationObserver(place).observe($(id), { attributes: true, attributeFilter: ["hidden", "class"] });
  new MutationObserver(sync).observe($("#app"), { attributes: true, attributeFilter: ["class"] });
  new MutationObserver(sync).observe($("#empty"), { attributes: true, attributeFilter: ["hidden"] });
  sync();
  words();
  // after the page's own texts are translated, which the style's name comes from
  onLangChange(() => setTimeout(words, 0));
}
void nav;
/** Normal to the sketch plane, or the selected flat face; again flips to the other side, a third time goes back. */
let normalSeq: { n: THREE.Vector3; before: ReturnType<typeof viewer.getView>; step: 1 | 2 } | null = null;
function normalTo(given?: [number, number, number]) {
  let n: THREE.Vector3 | null = null;
  const sn = modeller.sketchNormal();
  if (given) n = new THREE.Vector3(...given);
  else if (sn) n = new THREE.Vector3(...sn);
  else if (state.selection?.kind === "face" && state.selection.face?.normal && state.selection.face.type === "plane") n = viewer.dirToWorld(state.selection.part, state.selection.face.normal);
  else { const pn = asm.active ? asm.selectedPlaneNormal() : modeller.selectedPlaneNormal(); if (pn) n = new THREE.Vector3(...pn); }
  if (!n) { toast(t("Select a flat face first (or open a sketch).")); return; }
  const end = viewer.getView();
  const cam = new THREE.Vector3(...end.p).sub(new THREE.Vector3(...end.t)).normalize();
  // Normal to, again: the other side; a third time: back to the view before the first (gap list S10).
  const seq = normalSeq;
  if (seq && seq.n.distanceTo(n) < 1e-9) {
    if (seq.step === 1 && cam.dot(n) > 0.999) { seq.step = 2; viewer.viewFrom(n.clone().negate()); return; }
    if (seq.step === 2 && cam.dot(n) < -0.999) { normalSeq = null; viewer.setView(seq.before); return; }
  }
  const aligned = cam.dot(n) > 0.999;
  normalSeq = { n: n.clone(), before: end, step: aligned ? 2 : 1 };
  viewer.viewFrom(aligned ? n.clone().negate() : n);
}
// Display menu: a small popover under the header button; Esc, a click outside or the button closes it.
{
  const btn = $("#display-btn"), menu = $("#display-menu");
  const set = (open: boolean) => {
    menu.hidden = !open;
    btn.setAttribute("aria-expanded", String(open));
    if (!open) return;
    const r = btn.getBoundingClientRect();
    menu.style.top = `${r.bottom + 6}px`;
    menu.style.left = `${Math.max(8, Math.min(r.right - menu.offsetWidth, innerWidth - menu.offsetWidth - 8))}px`;
    menu.querySelector<HTMLElement>("input")?.focus();
  };
  btn.addEventListener("click", () => set(menu.hidden));
  document.addEventListener("pointerdown", e => { if (!menu.hidden && !menu.contains(e.target as Node) && !btn.contains(e.target as Node)) set(false); });
  menu.addEventListener("keydown", e => { if (e.key === "Escape") { e.stopPropagation(); set(false); btn.focus(); } });
  window.addEventListener("resize", () => set(false));
}
// Preferences (FR-UI-080). The mouse page acts on the view controls here; the part controller reads the rest.
const applyMousePrefs = () => {
  viewer.controls.mouseButtons.MIDDLE = getPref("middle") === "rotate" ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN;
  viewer.controls.zoomSpeed = getPref("wheel") === "reverse" ? -1 : 1;
};
applyMousePrefs();
onPrefs(applyMousePrefs);
/** Settings (FR-UI-080): every lasting choice in one dialog; `page` opens that category. */
function openSettings(page?: SettingsPage) {
  $("#display-menu").hidden = true; $("#display-btn").setAttribute("aria-expanded", "false");
  openPrefs({
    units: () => units.current, decimals: () => (units.decimals === null ? "" : String(units.decimals)),
    setUnits: u => setUnits(u as Unit), setDecimals: d => setDecimals(d),
    lang: () => lang(), setLang: l => setLang(l as Parameters<typeof setLang>[0]),
    theme: () => document.documentElement.dataset.theme === "dark" ? "dark" : "light", setTheme: th => setTheme(th === "dark" ? "dark" : "light"),
    tips: () => tipsOn(), setTips: on => setTips(on),
    commands: () => modeller.commandList(),
    gestures: () => gestureDialog(c => toast(t(c.on ? "Mouse gestures on: right-drag in a part or a sketch." : "Mouse gestures off."))),
  }, page);
}
$("#settings-btn").addEventListener("click", () => openSettings());
window.addEventListener("keydown", e => {
  if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key === ",") { e.preventDefault(); if (!document.querySelector("#prefs-dlg[open]")) openSettings(); }
});
$<HTMLInputElement>("#tangent-edges").checked = viewer.tangentEdges;
$<HTMLInputElement>("#tangent-edges").addEventListener("change", e => viewer.setTangentEdges((e.target as HTMLInputElement).checked));
$<HTMLInputElement>("#auto-colors").addEventListener("change", e => setPrefs({ autoColors: (e.target as HTMLInputElement).checked }));
$<HTMLInputElement>("#ground-shadow").addEventListener("change", e => setPrefs({ groundShadow: (e.target as HTMLInputElement).checked }));
viewer.groundOff = () => $("#app").classList.contains("sketching");
// Settings ▸ View and selection: the view's own toggles (toolbar, Display menu, heads-up bar) write the same keys.
const applyViewPrefs = (_p?: unknown, changed?: string[]) => {
  const has = (k: string) => !changed || changed.includes(k);
  if (has("tangentEdges") && getPref("tangentEdges") !== viewer.tangentEdges) viewer.setTangentEdges(getPref("tangentEdges"));
  $<HTMLInputElement>("#tangent-edges").checked = viewer.tangentEdges;
  viewer.setAutoColors(getPref("autoColors"));
  viewer.setGroundShadow(getPref("groundShadow"));
  if (changed?.includes("autoColors")) { buildTree(); renderProps(); section.rebuild(); }
  $<HTMLInputElement>("#auto-colors").checked = viewer.autoColors;
  $<HTMLInputElement>("#ground-shadow").checked = viewer.ground.enabled;
  document.documentElement.classList.toggle("st-numbers", getPref("statusNumbers"));
  $("#navcube").hidden = !getPref("navCube");
  viewer.animateViews = getPref("animateView");
  snapper.radiusPx = getPref("pickRadius");
  const lasso = getPref("lasso");
  if (lasso !== lassoMode()) setLassoMode(lasso);
  document.querySelectorAll<HTMLElement>('#hud-more [data-hud="lasso"]').forEach(b => { b.setAttribute("aria-pressed", String(lasso)); b.classList.toggle("on", lasso); });
  syncHudMore();
  if (changed?.includes("projection")) setProjection(getPref("projection"));
};
applyViewPrefs();
onPrefs(applyViewPrefs);
$<HTMLInputElement>("#ao").addEventListener("change", e => { viewer.aoEnabled = (e.target as HTMLInputElement).checked; viewer.invalidate(); });
// Surface analyses (FR-MEA-005): picked in the Display menu, set up and explained in a panel in the view.
const surfAna = new SurfaceAnalysis(viewer, {
  faceNormal: () => (state.selection?.kind === "face" && state.selection.face?.normal && state.selection.face.type === "plane" ? state.selection.face.normal : null),
}, $("#ana-panel"), k => { $<HTMLSelectElement>("#analysis").value = k ?? ""; });
$<HTMLSelectElement>("#analysis").addEventListener("change", e => surfAna.set(((e.target as HTMLSelectElement).value || null) as Parameters<typeof surfAna.set>[0]));

function applyThemeToViewer() {
  const dark = document.documentElement.dataset.theme === "dark";
  viewer.ground.strength = dark ? 0.55 : 0.28;
  viewer.setEdgeColor(dark ? 0x0b0d12 : 0x14181f);
}
function setTheme(next: "light" | "dark") {
  document.documentElement.dataset.theme = next;
  storage.set("sv:theme", next);
  applyThemeToViewer();
}
$("#theme").addEventListener("click", () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"));
// Help (src/help.ts): its pages load the first time it opens. Try it buttons run app actions; F1 opens the page for what you are doing.
/** The Help page for what the drawing window is doing (F1). */
function drawingTopic(k: string | null): string {
  if (k === "section" || k === "detail" || k === "aux" || k === "crop" || k === "break" || k === "brokenout" || k === "altpos" || k === "projected") return "drawing-views";
  if (k === "dim" || k === "dimset") return "drawing-dims";
  if (k === "note" || k === "gtol" || k === "datum" || k === "dtarget" || k === "surf" || k === "weld" || k === "cloud") return "drawing-annot";
  if (k === "hole" || k === "cline" || k === "htable") return "drawing-marks";
  if (k === "balloon" || k === "btable" || k === "wtable" || k === "ctable") return "drawing-asm";
  if (k === "sk") return "drawing-annot";
  return "drawings";
}
/** Why a Help "Try it" action can't run now, or null. */
function helpWhy(a: string): string | null {
  const [k, v] = [a.split(":")[0], a.slice(a.indexOf(":") + 1)];
  if (k === "file") {
    const it = fileMenu.items().find(x => x !== "-" && x.id === v) as { on: boolean; why?: string; hidden?: boolean } | undefined;
    if (!it || it.hidden) return t("Not available in this window");
    return it.on ? null : it.why ?? t("Not available now");
  }
  if (k === "page") {
    if (isPcbMode() || $("#app").classList.contains("drawing")) return t("Go back to a 3D model first");
    if (!viewer.parts.length) return t("Open a model first");
    return null;
  }
  if (k === "tutorial" || k === "settings") return null;
  if (k === "cmd") {
    if (isPcbMode() || $("#app").classList.contains("drawing")) return t("Go back to a 3D model first");
    if (modeller.active) return modeller.helpCommandWhy(v);
    // with nothing open, Try it starts a part; over another document it says how to get one
    return viewer.parts.length ? t("Start a part first: File ▸ New part") : null;
  }
  if (k === "asm") {
    if (!$("#app").classList.contains("asm")) return t("Start an assembly first: File ▸ New assembly");
    const b = document.querySelector<HTMLButtonElement>(`#asm-tools [data-ac="${CSS.escape(v)}"]`);
    if (!b) return t("Not available now");
    return b.disabled ? (v === "mate" || v === "interfere" ? t("Insert at least two components first") : t("Insert a component first")) : null;
  }
  if (k === "drw") return $("#app").classList.contains("drawing") ? drawing.helpCommandWhy(v) : t("Start a drawing first: File ▸ New drawing");
  if (k === "sim") {
    if (isPcbMode() || $("#app").classList.contains("drawing")) return t("Go back to a 3D model first");
    if (!modeller.active && !asm.active) return t("Open a part or an assembly first");
    return null;
  }
  return t("Not available now");
}
const help = initHelp($<HTMLDialogElement>("#help"), $("#help-body"), {
  why: helpWhy,
  run(a) {
    const why = helpWhy(a);
    if (why) return why;
    const [k, v] = [a.split(":")[0], a.slice(a.indexOf(":") + 1)];
    $<HTMLDialogElement>("#help").close();
    if (k === "file") void fileMenu.run(v);
    else if (k === "page") { panels.show("right"); $(`#rt-${v}`).click(); }
    else if (k === "tutorial") tutorial.start();
    else if (k === "settings") openSettings(v && v !== "settings" ? (v as SettingsPage) : undefined);
    else if (k === "asm") document.querySelector<HTMLButtonElement>(`#asm-tools [data-ac="${CSS.escape(v)}"]`)?.click();
    else if (k === "drw") drawing.helpCommand(v);
    else if (k === "sim") {
      selectCmTab("simulation");
      sim.helpRun(v);
    }
    else if (k === "cmd") {
      if (!modeller.active) modeller.newPart(undefined, true);
      // the new part's planes are drawn after its first (quiet) rebuild; the command waits a frame for the view
      requestAnimationFrame(() => modeller.helpCommand(v));
    }
  },
  context() {
    const app = $("#app").classList;
    if (document.activeElement?.closest("#files")) return "files";
    if (isPcbMode()) return "pcb";
    if (document.querySelector<HTMLDialogElement>("#plg-dlg")?.open || cmTab() === "macros") return "plugins";
    if (document.querySelector<HTMLDialogElement>("#mac-dlg")?.open) return "macros";
    if (app.contains("drawing")) return drawingTopic(drawing.toolKind);
    if (app.contains("sketching")) return "sketch-basics";
    if (cmTab() === "simulation") return "analysis";
    if (cmTab() === "thermal") return "thermal-maps";
    if (app.contains("model")) return "part-start";
    if (app.contains("asm")) return "asm-start";
    return viewer.parts.length ? "navigate" : "welcome";
  },
});
$("#help-btn").addEventListener("click", () => help.open());
// Links to a Help topic from notes in panels (`data-help-topic`).
document.addEventListener("click", e => {
  const a = (e.target as HTMLElement).closest<HTMLElement>("[data-help-topic]");
  if (a) { e.preventDefault(); help.open(a.dataset.helpTopic); }
});

// ---------- interface language ----------
function showLang() {
  const b = $("#lang-btn");
  b.textContent = lang().toUpperCase();
  // The accessible name starts with the visible code (WCAG 2.5.3, label in name).
  b.setAttribute("aria-label", `${lang().toUpperCase()}: ${t("Interface language: English. Switch to Russian")}`);
  b.title = t("Interface language: English. Switch to Russian");
}
$("#lang-btn").addEventListener("click", () => setLang(lang() === "ru" ? "en" : "ru"));
showLang();
// The other language's texts come while the page is idle, so the language button switches at once.
if (!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) {
  const fetchTexts = () => { void loadRussian(); };
  "requestIdleCallback" in window ? requestIdleCallback(fetchTexts, { timeout: 5000 }) : setTimeout(fetchTexts, 3000);
}
onLangFailed(() => toast(t("Could not load Russian. Check the connection and try again."), "warn"));
setDoc("", "idle");
onLangChange(() => {
  showLang();
  help.relang();
  relocalizeHint();
  setDoc(...docState);
  if (isPcbMode()) pcbStats(); else if (viewer.parts.length) showModelStats();
  if (viewer.parts.length) document.title = isPcbMode() ? `${gerber.name} · PCB · MöbiusCAD` : `${state.fileName} · MöbiusCAD`;
  if (!viewer.tree) buildTree();
  else for (const [n, el] of nodeEls) el.querySelector(":scope > .row-n .eye")?.setAttribute("aria-label", t("Show or hide {name}", { name: n.name }));
  renderProps();
  refreshMeasurements();
  updateHint();
  renderSections();
  renderMaterials();
  renderMass();
  validateDensity();
  if (csys.active) $("#csys-reset").textContent = `⌖ ${t("CSYS: {name} · back to global", { name: t(csys.active.name) })}`;
  fitToolbar();
  syncUnitsButton();
  gerber.relocalize();
});

/** A unit picked anywhere: with a part open it is the part's unit, one undo step (FR-UI-116). */
function setUnits(u: Unit) {
  if (modeller.active && modeller.store) { modeller.setDocUnits(u); applyUnits(u); return; }
  applyUnits(u);
}
function applyUnits(u: Unit) {
  units.current = u;
  syncUnitsButton();
  storage.set("sv:units", u);
  refreshMeasurements();
  renderProps();
  renderSections();
  renderMass();
}
function setDecimals(d: string) {
  units.decimals = d === "" ? null : Number(d);
  syncUnitsButton();
  storage.set("sv:decimals", d);
  refreshMeasurements();
  renderProps();
  renderSections();
  renderMass();
}
// Units in the status bar (FR-UI-116): the unit and decimals; a click opens the choices.
const UNIT_NAMES: Record<Unit, string> = { mm: "Millimetres (mm)", cm: "Centimetres (cm)", m: "Metres (m)", in: "Inches (in)", ft: "Feet (ft)" };
function syncUnitsButton() {
  const b = document.getElementById("st-units");
  if (!b) return;
  b.textContent = `${units.current} · ${units.decimals ?? t("auto")}`;
  b.title = t("Units and decimals: click to change");
}
function openUnitsMenu() {
  const b = $("#st-units"), old = document.getElementById("st-units-menu");
  if (old) { old.remove(); b.setAttribute("aria-expanded", "false"); return; }
  const m = document.createElement("div");
  m.id = "st-units-menu";
  m.className = "menu st-units-menu";
  m.setAttribute("role", "menu");
  m.innerHTML = `<p class="menu-h">${t("Units")}</p>` + UNIT_LIST.map(u => `<button type="button" role="menuitemradio" aria-checked="${u === units.current}" data-u="${u}">${esc(t(UNIT_NAMES[u]))}</button>`).join("")
    + `<p class="menu-h">${t("Decimals")}</p><div class="st-dec">` + ["", "0", "1", "2", "3", "4", "5", "6"].map(d => `<button type="button" role="menuitemradio" aria-checked="${(units.decimals === null ? "" : String(units.decimals)) === d}" data-d="${d}">${d === "" ? esc(t("Auto")) : d}</button>`).join("") + `</div>`;
  document.body.appendChild(m);
  const r = b.getBoundingClientRect();
  m.style.left = `${Math.max(8, Math.min(r.left, innerWidth - m.offsetWidth - 8))}px`;
  m.style.top = `${r.top - m.offsetHeight - 6}px`;
  b.setAttribute("aria-expanded", "true");
  const close = () => { m.remove(); b.setAttribute("aria-expanded", "false"); document.removeEventListener("pointerdown", away, true); };
  const away = (e: Event) => { if (!m.contains(e.target as Node) && e.target !== b) close(); };
  document.addEventListener("pointerdown", away, true);
  m.addEventListener("keydown", e => { if (e.key === "Escape") { e.preventDefault(); close(); b.focus(); } });
  m.querySelectorAll<HTMLButtonElement>("[data-u]").forEach(x => x.addEventListener("click", () => { close(); setUnits(x.dataset.u as Unit); }));
  m.querySelectorAll<HTMLButtonElement>("[data-d]").forEach(x => x.addEventListener("click", () => { close(); setDecimals(x.dataset.d!); }));
  m.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
}
$("#st-units").addEventListener("click", openUnitsMenu);
bindCommandTips($("#cm"));
syncUnitsButton();
$("#csys-reset").addEventListener("click", () => setCsys(null));
{
  const u = storage.get("sv:units") as Unit | null;
  if (u && UNIT_LIST.includes(u)) { units.current = u; }
  const d = storage.get("sv:decimals");
  if (d && /^[0-6]$/.test(d)) { units.decimals = Number(d); }
  syncUnitsButton();
}
$$<HTMLInputElement>("[data-snap]").forEach(c => c.addEventListener("change", () => {
  (SNAP_FILTERS as Record<string, boolean>)[c.dataset.snap!] = c.checked;
}));

// ---------- section ----------
snapper.sectionSource = () => section.profiles();
section.onDragging = on => { dragging = on; };
section.onChange = () => updateSectionReadouts();

/** The heads-up Section view button is pressed while a section plane cuts the model. */
function syncSectionHud() {
  const hb = document.querySelector<HTMLElement>('#hud [data-hud="section"]');
  if (!hb) return;
  const on = section.planes.some(sp => sp.enabled && sp.label !== "Sketch");
  hb.setAttribute("aria-pressed", String(on));
  hb.classList.toggle("on", on);
}
/** Heads-up Section view (FR-UI-022): turns every section plane off or on again; with none it cuts at the selected flat face, else through the middle on the front plane. */
function toggleSectionView() {
  if (!viewer.parts.length) return;
  const ps = section.planes.filter(sp => sp.label !== "Sketch");
  if (!ps.length) {
    const e = state.selection;
    addSection(e && e.kind === "face" && e.face?.type === "plane" ? "face" : "y");
  } else {
    const on = !ps.some(sp => sp.enabled);
    for (const sp of ps) section.setEnabled(sp, on);
    renderSections();
  }
}
function addSection(kind: string) {
  if (!viewer.parts.length) return;
  if (state.tool === "sectionFace") setTool("select");
  if (!section.canAdd) { toast(t("Up to 3 section planes"), true); return; }
  const c = viewer.computeBounds().getCenter(new THREE.Vector3());
  let axis: THREE.Vector3, label: string;
  if (kind === "x" || kind === "y" || kind === "z") {
    axis = new THREE.Vector3(kind === "x" ? 1 : 0, kind === "y" ? 1 : 0, kind === "z" ? 1 : 0);
    label = { x: "YZ", y: "XZ", z: "XY" }[kind];
  } else if (kind === "view") {
    axis = viewer.camera.getWorldDirection(new THREE.Vector3()).negate();
    label = "View";
  } else if (kind === "3pt") {
    setTool("plane3");
    return;
  } else {
    const e = state.selection;
    if (!e || e.kind !== "face" || e.face?.type !== "plane") { toast(t("Select a planar face first"), true); return; }
    addSectionFromFace(e);
    return;
  }
  section.add(label, axis, c.dot(axis));
  renderSections();
  hint("section");
}
/** The B-rep face under a canvas point (section clipping respected), or null. */
function faceUnder(sx: number, sy: number) {
  const f0 = snapper.forced;
  if (f0) return f0 !== "none" && f0.face ? { part: f0.part, face: f0.face, point: f0.point.clone() } : null;
  const hit = viewer.pickMeshes(new THREE.Vector2((sx / viewer.size.x) * 2 - 1, -(sy / viewer.size.y) * 2 + 1));
  if (!hit || hit.faceIndex == null) return null;
  const part = viewer.partOf(hit.object);
  const face = part?.data.faces[part.triFace[hit.faceIndex]];
  return face ? { part, face, point: hit.point.clone() } : null;
}

/** Section from a face click: on a flat face the plane lies on it; on a cylinder it runs through the axis, square to the view. */
function sectionOnFace(f: ReturnType<typeof faceUnder>) {
  if (!f) return null;
  if (!section.canAdd) { toast(t("Up to 3 section planes"), true); setTool("select"); return null; }
  const { part, face, point } = f;
  let sp: SectionPlane | null = null;
  if (face.type === "plane" && face.normal) {
    const n = viewer.dirToWorld(part, face.normal);
    const p = viewer.toWorld(part, face.centroid);
    sp = section.add("Face", n, p.dot(n) - viewer.modelSize * 1e-4, point);
  } else if (faceAxis(face)) {
    const ax = faceAxis(face)!, a = viewer.dirToWorld(part, ax.d);
    const n = viewer.camera.getWorldDirection(new THREE.Vector3()).negate();
    n.addScaledVector(a, -n.dot(a));
    if (n.lengthSq() < 1e-8) n.set(0, 0, 1).cross(a).lengthSq() > 1e-8 ? n.set(0, 0, 1).cross(a) : n.set(1, 0, 0).cross(a);
    n.normalize();
    const c = viewer.toWorld(part, ax.o);
    sp = section.add("Axis", n, c.dot(n), c);
  } else {
    toast(t("Click a flat or round face"), true);
    return null;
  }
  setTool("select");
  renderSections();
  hint("section");
  return sp;
}
function addSectionFromFace(e: Entity) {
  if (!section.canAdd) { toast(t("Up to 3 section planes"), true); return null; }
  const n = viewer.dirToWorld(e.part, e.face!.normal!);
  const p = viewer.toWorld(e.part, e.face!.centroid);
  const sp = section.add("Face", n, p.dot(n) - viewer.modelSize * 1e-4);
  renderSections();
  return sp;
}
$$("[data-sec]").forEach(b => b.addEventListener("click", () => addSection(b.dataset.sec!)));
$("#sec-clear").addEventListener("click", () => { section.clear(); renderSections(); });
const onChk = (id: string, fn: (on: boolean) => void) => $<HTMLInputElement>(id).addEventListener("change", e => fn((e.target as HTMLInputElement).checked));
onChk("#caps", on => section.setCaps(on));
onChk("#hatch", on => section.setHatch(on));
onChk("#caps-part", on => section.setCapsByPart(on));
onChk("#profiles", on => section.setProfiles(on));
onChk("#snap-plane", on => { SNAP_FILTERS.planeOnly = on; });
$<HTMLInputElement>("#cap-color").addEventListener("input", e => section.setCapColor((e.target as HTMLInputElement).value));
$<HTMLInputElement>("#profile-color").addEventListener("input", e => section.setProfileColor((e.target as HTMLInputElement).value));

const unitFactor = unitMm;

let sectionCount = 0;
function renderSections() {
  syncSectionHud();
  // A new plane (from the strip, a face, the result card or three points) brings up the Section page.
  if (section.planes.length > sectionCount) showPage("section");
  sectionCount = section.planes.length;
  const host = $("#sec-list");
  host.innerHTML = section.planes.length ? "" : `<p class="muted" style="margin:4px 0">Up to 3 planes. The cut curves are drawn and can be snapped to for measuring.</p>`;
  $$<HTMLButtonElement>("#sec-add button").forEach(b => (b.disabled = !section.canAdd));
  const f = unitFactor();
  for (const sp of section.planes) {
    const [lo, hi] = section.range(sp);
    const ang = section.angles(sp);
    const el = document.createElement("div");
    el.className = "sp" + (section.active === sp ? " active" : "");
    el.dataset.id = sp.id;
    const g = section.active === sp ? section.gizmoMode : null;
    el.innerHTML = `<div class="hd"><input type="checkbox" ${sp.enabled ? "checked" : ""} title="Enable"><span>${esc(sp.label)}</span>
      <span class="spacer"></span>
      <button class="btn tiny ${g === "translate" ? "on" : ""}" data-a="move" title="Show the drag arrows">${icon("move", 16)}</button>
      <button class="btn tiny ${g === "rotate" ? "on" : ""}" data-a="rot" title="Rotate gizmo (drag the rings)">${icon("rotate", 16)}</button>
      <button class="btn tiny" data-a="flip" title="Flip the kept side">${icon("flip", 16)}</button>
      <button class="btn tiny" data-a="del" title="Remove">✕</button></div>
      <div class="ctl"><input type="range" data-k="range" min="${lo}" max="${hi}" step="${(hi - lo) / 1000 || 0.001}" value="${sp.offset}">
      <input type="number" data-k="off" step="any" value="${(sp.offset / f).toFixed(4)}" title="${t("Offset along the normal ({u})", { u: units.current })}"></div>
      <div class="ctl"><span class="lbl">Step</span><input type="number" data-k="step" step="any" min="0" value="${(Math.max((hi - lo) / 100, 1e-6) / f).toPrecision(3)}" title="${t("Step ({u})", { u: units.current })}">
      <button class="btn tiny" data-a="minus">−</button><button class="btn tiny" data-a="plus">+</button></div>
      <div class="ctl angles"><span class="lbl">Az</span><input type="number" data-k="az" step="1" value="${ang.az.toFixed(2)}" title="Normal azimuth from +X about Z (°)">
      <span class="lbl">El</span><input type="number" data-k="el" step="1" value="${ang.el.toFixed(2)}" title="Normal elevation from the XY plane (°)"></div>
      <div class="stat" data-k="stat"></div>
      <div class="ctl"><span class="lbl">${t("Cut profile")}</span><button class="btn tiny" data-a="dxf" title="${t("Save the cut curves as a 2D DXF drawing (mm) for CAD, laser or waterjet")}">DXF</button><button class="btn tiny" data-a="dwg" title="${t("Save the cut curves as a 2D DWG drawing (mm) for CAD")}">DWG</button><button class="btn tiny" data-a="svg" title="${t("Save the cut curves as SVG at 1:1 (mm)")}">SVG</button></div>`;
    const q = <T extends HTMLElement>(sel: string) => el.querySelector(sel) as T;
    const chk = q<HTMLInputElement>('input[type="checkbox"]'), range = q<HTMLInputElement>('[data-k="range"]'), num = q<HTMLInputElement>('[data-k="off"]');
    const step = q<HTMLInputElement>('[data-k="step"]'), az = q<HTMLInputElement>('[data-k="az"]'), elv = q<HTMLInputElement>('[data-k="el"]');
    chk.addEventListener("change", () => { section.setEnabled(sp, chk.checked); updateSectionDeps(); syncSectionHud(); });
    range.addEventListener("input", () => { section.setOffset(sp, parseFloat(range.value)); num.value = (sp.offset / f).toFixed(4); });
    num.addEventListener("change", () => { const v = parseFloat(num.value) * f; if (isFinite(v)) { section.setOffset(sp, v); range.value = String(v); } });
    const nudge = (k: number) => {
      const d = (parseFloat(step.value) || 0) * f * k;
      section.setOffset(sp, sp.offset + d);
      num.value = (sp.offset / f).toFixed(4); range.value = String(sp.offset);
    };
    q('[data-a="minus"]').addEventListener("click", () => nudge(-1));
    q('[data-a="plus"]').addEventListener("click", () => nudge(1));
    const angChange = () => { const a = parseFloat(az.value), e = parseFloat(elv.value); if (isFinite(a) && isFinite(e)) { section.setAngles(sp, a, e); renderSections(); } };
    az.addEventListener("change", angChange);
    elv.addEventListener("change", angChange);
    q('[data-a="move"]').addEventListener("click", () => { section.setGizmo(sp, "translate"); renderSections(); });
    q('[data-a="rot"]').addEventListener("click", () => { section.setGizmo(sp, "rotate"); renderSections(); });
    q('[data-a="flip"]').addEventListener("click", () => section.flip(sp));
    q('[data-a="del"]').addEventListener("click", () => { section.remove(sp); renderSections(); });
    q('[data-a="dxf"]').addEventListener("click", () => void saveProfile(sp, "dxf"));
    q('[data-a="dwg"]').addEventListener("click", () => void saveProfile(sp, "dwg"));
    q('[data-a="svg"]').addEventListener("click", () => void saveProfile(sp, "svg"));
    host.appendChild(el);
  }
  updateSectionReadouts();
  updateSectionDeps();
}

/** The plane's cut curves as a 2D drawing file. */
async function saveProfile(sp: SectionPlane, kind: "dxf" | "dwg" | "svg") {
  if (sp.result === null) section.updateProfiles();
  const d = sp.enabled ? profileDrawing(viewer, sp) : null;
  if (!d) { toast(t("This plane does not cut the model"), true); return; }
  const title = `${state.fileName} · ${sp.label} @ ${sp.offset.toFixed(3)} mm`;
  const name = `${baseName()}-section-${sp.label.toLowerCase()}`;
  if (kind === "dwg") {
    try {
      const { entitiesDwg } = await import("./drawing/dwg");
      download(new Blob([entitiesDwg(d.entities, d.min, d.max) as BlobPart], { type: "application/acad" }), `${name}.dwg`);
    } catch (err) { toast(t("Export failed: {err}", { err: (err as Error).message }), true); return; }
  } else if (kind === "dxf") download(new Blob([toDxf(d, title)], { type: "image/vnd.dxf" }), `${name}.dxf`);
  else download(new Blob([toSvg(d, title)], { type: "image/svg+xml" }), `${name}.svg`);
  toast(t("Saved {n} curve|Saved {n} curves", { n: d.entities.length }));
}

/** Refreshes numbers in the plane cards in place (gizmo drags, profile updates) without rebuilding them. */
function updateSectionReadouts() {
  const f = unitFactor();
  for (const sp of section.planes) {
    const el = document.querySelector<HTMLElement>(`#sec-list .sp[data-id="${sp.id}"]`);
    if (!el) continue;
    const set = (k: string, val: string) => {
      const i = el.querySelector<HTMLInputElement>(`[data-k="${k}"]`);
      if (i && document.activeElement !== i) i.value = val;
    };
    const ang = section.angles(sp);
    set("off", (sp.offset / f).toFixed(4));
    set("az", ang.az.toFixed(2));
    set("el", ang.el.toFixed(2));
    if (section.active === sp) {
      const [lo, hi] = section.range(sp);
      const r = el.querySelector<HTMLInputElement>('[data-k="range"]')!;
      r.min = String(lo); r.max = String(hi);
      if (document.activeElement !== r) r.value = String(sp.offset);
    }
    const stat = el.querySelector<HTMLElement>('[data-k="stat"]')!;
    const res = sp.result;
    if (!sp.enabled || !res) { stat.textContent = ""; continue; }
    const curves = res.profiles.reduce((a, p) => a + p.edges.length, 0);
    const circles = res.profiles.reduce((a, p) => a + p.edges.filter(e => e.type === "circle").length, 0);
    stat.textContent = [t("Cut area {a}", { a: fmtArea(res.area) }), t("{n} part|{n} parts", { n: res.profiles.length }), t("{n} curve|{n} curves", { n: curves }), ...(circles ? [t("{n} circle|{n} circles", { n: circles })] : [])].join(" · ");
  }
}
function updateSectionDeps() {
  // Overlays follow the same clipping.
  for (const o of [hl.hoverFace, hl.selFace]) (o.material as THREE.Material).clippingPlanes = viewer.clipPlanes;
  viewer.invalidate();
}

// ---------- explode & manual drag ----------
$<HTMLInputElement>("#explode").addEventListener("input", e => {
  const f = parseFloat((e.target as HTMLInputElement).value);
  viewer.setExplode(f);
  $("#explode-val").textContent = `${Math.round(f * 100)}%`;
  section.rebuild();
  refreshSelectionOverlays();
});
let dragControls: TransformControls | null = null;
let dragging = false;
function stopDrag() {
  if (!dragControls) return;
  dragControls.detach();
  viewer.scene.remove(dragControls.getHelper());
  dragControls.dispose();
  dragControls = null;
  $("#drag-part").classList.remove("on");
  viewer.invalidate();
}
$("#drag-part").addEventListener("click", () => {
  if (dragControls) { stopDrag(); return; }
  const p = state.selectedParts.length === 1 ? state.selectedParts[0] : state.selection?.part;
  if (!p) { toast(t("Select a single part first"), true); return; }
  dragControls = new TransformControls(viewer.camera, canvas);
  dragControls.setMode("translate");
  dragControls.setSize(0.8);
  dragControls.attach(p.group);
  viewer.scene.add(dragControls.getHelper());
  $("#drag-part").classList.add("on");
  dragControls.addEventListener("dragging-changed", (ev: any) => {
    dragging = ev.value;
    viewer.controls.enabled = !ev.value;
    if (!ev.value) {
      const base = p.explodeVec.clone().multiplyScalar(viewer.explodeFactor * 1.2);
      p.userOffset.copy(p.group.position).sub(base);
      section.rebuild();
      refreshSelectionOverlays();
    }
  });
  dragControls.addEventListener("change", () => viewer.invalidate());
});
$("#reset-drag").addEventListener("click", () => {
  viewer.parts.forEach(p => p.userOffset.set(0, 0, 0));
  viewer.updatePartPositions();
  section.rebuild();
  refreshSelectionOverlays();
});
function refreshSelectionOverlays() {
  showEntity(hl.selFace, hl.selEdge, state.selection);
  hl.pickMarks.clear();
}

// ---------- mass properties ----------
const matBtn = $<HTMLButtonElement>("#material");
/** The material the density on the Mass page came from (its name), or null for a typed density. */
let massMat: string | null = "Steel (carbon)";
function renderMaterials() {
  matBtn.innerHTML = `<span translate="no">${esc(massMat ? t(massMat) : t("Custom…"))}</span> …`;
}
renderMaterials();
matBtn.addEventListener("click", () => void pickMaterial({ current: massMat ? { name: massMat, density: +$<HTMLInputElement>("#density").value || 1 } : null }).then(r => {
  if (!r?.material) return;
  massMat = r.material.name;
  $<HTMLInputElement>("#density").value = String(r.material.density);
  renderMaterials();
  validateDensity();
}));
$<HTMLInputElement>("#density").addEventListener("input", () => { massMat = null; renderMaterials(); validateDensity(); });
/** Inline validation of the density field; returns the density or null when it is not usable. */
function validateDensity(): number | null {
  const inp = $<HTMLInputElement>("#density"), err = $("#density-err");
  const v = parseFloat(inp.value);
  const msg = t(inp.value.trim() === "" ? "Enter a density in g/cm³, for example 7.85 for steel." : !(v > 0) || !isFinite(v) ? "Density must be a number greater than 0 g/cm³." : "");
  err.textContent = msg;
  err.hidden = !msg;
  inp.setAttribute("aria-invalid", String(!!msg));
  $<HTMLButtonElement>("#mass-run").disabled = !!msg;
  return msg ? null : v;
}
let lastMass: [string, string][] = [];
/** Inputs of the last mass calculation, so the table can be rebuilt in another language (the PDF is English). */
let lastMassRun: { r: MassResult; c: Combined; n: number; whole: boolean; density: number; perPart: boolean; exact: boolean; ovr: { mass: boolean; com: boolean } } | null = null;
/** Mass Properties panel (Evaluate ▸ Mass properties): open, Include hidden bodies, Show principal axes, output frame. */
const mp = {
  open: false, hidden: false, axes: true,
  /** Output frame key: "active" (the active CSYS), "global", "f:<feature id>" (a part coordinate system) or "u:<i>" (axes added here). */
  frame: "active",
  /** Axes the user added in the panel (picked on the model or typed), world mm. */
  user: [] as Csys[],
  /** The next click on the model makes axes (picked, not selected). */
  picking: false,
  typing: false,
};
const frameOf = (c: Csys | null): Frame | null => (c ? { origin: c.origin, x: c.x, y: c.y, z: c.z } : null);
/** The output coordinate system: the active one unless the panel asks for the global one. */
function mpFrame(): Csys | null {
  const k = mp.frame;
  if (k === "active") return csys.active;
  if (k.startsWith("u:")) return mp.user[+k.slice(2)] ?? null;
  if (k.startsWith("f:") && modeller.active) {
    const f = modeller.csysList().find(x => x.id === k.slice(2));
    return f ? makeCsys(f.name, f.o, f.z, f.x) : null;
  }
  return null;
}
/** Adds user axes and makes them the output frame. */
function addMassAxes(c: Csys) {
  mp.user.push(c);
  mp.frame = `u:${mp.user.length - 1}`;
  mp.picking = false; mp.typing = false;
  renderMassPanel(); showMassMarks();
}
const fmtI = (v: number, massG: number) => { const u = inertiaUnit(massG); return `${fmtNum(v * u.k)}`; };
function massRows(): [string, string][] {
  if (!lastMassRun) return [];
  const { r, c, n, whole, density, perPart, ovr } = lastMassRun;
  const rep = massReport(c, frameOf(csys.active)), u = inertiaUnit(c.mass).label, sfx = ` (${t("overridden")})`;
  const tri = (a: number, b: number, d: number) => `${fmtI(a, c.mass)}, ${fmtI(b, c.mass)}, ${fmtI(d, c.mass)} ${u}`;
  const rows: [string, string][] = [
    ["Scope", whole ? t("whole model") : t("{n} part|{n} parts", { n })],
    ["Density", perPart ? t("from part materials") : `${density} g/cm³`],
    ["Volume", fmtVol(c.volume)], ["Mass", fmtMass(c.mass) + (ovr.mass ? sfx : "")], ["Surface area", fmtArea(c.area)],
    ["Centre of mass", fmtVec(new THREE.Vector3(...c.com)) + (ovr.com ? sfx : "")],
    ["Principal moments", tri(...rep.principal.moments)],
    ["Principal axes", rep.principal.axes.map(a => `(${a.map(x => (Math.abs(x) < 5e-7 ? 0 : x).toFixed(3)).join(", ")})`).join(" ")],
    ["Moments at centre of mass", `Lxx, Lyy, Lzz = ${tri(rep.atCom.xx, rep.atCom.yy, rep.atCom.zz)}`],
    ["Products at centre of mass", `Lxy, Lyz, Lzx = ${tri(rep.atCom.xy, rep.atCom.yz, rep.atCom.zx)}`],
    ["Moments at origin", `Ixx, Iyy, Izz = ${tri(rep.atOrigin.xx, rep.atOrigin.yy, rep.atOrigin.zz)}`],
    ["Bounding box", `${fmtLen(r.bbox.x, false)} × ${fmtLen(r.bbox.y, false)} × ${fmtLen(r.bbox.z)}`],
    ["Box volume", fmtVol(r.bboxVolume)], ["Fill ratio", r.bboxVolume ? `${((c.volume / r.bboxVolume) * 100).toFixed(1)} %` : "-"],
  ];
  if (r.openParts.length) rows.push(["Warning", t("{n} open shells: volume not reliable", { n: r.openParts.length })]);
  return rows;
}
function renderMass() {
  $("#mass-out").innerHTML = lastMassRun ? kv(massRows().map(([k, v]) => [k, esc(v)])) : "";
  renderMassPanel();
}
/** The parts mass properties are taken of: the selected ones, else the shown ones (all with Include hidden bodies). */
function massParts() {
  const sel = state.selectedParts.length && state.selectedNode !== viewer.tree ? state.selectedParts : null;
  return sel ?? (mp.hidden ? viewer.parts : viewer.parts.filter(p => p.visible));
}
function runMass() {
  if (!viewer.parts.length) return;
  // a lightweight assembly has no exact volumes yet: build its parts first (FR-ASM-041)
  if (asm.active && asm.isLight) { void asm.resolve("mass properties").then(() => massChanged()); return; }
  const parts = massParts();
  const density = validateDensity();
  if (density === null) return;
  // Assemblies take each component's part material (the field's density where a part has none), like the BOM.
  const each = asm.active ? (p: Part) => { const i = viewer.parts.indexOf(p); return asm.partMasses(i, density) ?? asm.partDensity(i) ?? density; } : density;
  let r = massProperties(viewer, parts, each);
  // A modelled part whose bodies have their own materials (FR-MAT-001): each body weighs with its density.
  const own = modeller.active && parts.length === 1 ? modeller.bodyMasses(density) : null;
  if (own) {
    const c = combine(own.map(b => ({ ...b, area: 0 })));
    r = { ...r, ...c, volume: r.volume, area: r.area, com3: new THREE.Vector3(...c.com), densities: [...new Set(own.map(b => b.density))] };
  }
  const whole = !(state.selectedParts.length && state.selectedNode !== viewer.tree);
  // Mass property override of a modelled part (FR-MAT-004): an entered mass scales the moments with it; an entered centre moves it.
  const o = whole && modeller.active ? modeller.massOverride() : null;
  let c: Combined = r;
  const ovr = { mass: false, com: false };
  if (o?.mass !== undefined && r.mass > 0) {
    const k = (o.mass * 1000) / r.mass;
    c = { ...c, mass: o.mass * 1000, cov: c.cov.map(v => v * k) as Combined["cov"] };
    ovr.mass = true;
  }
  if (o?.com) { c = { ...c, com: [...o.com] }; ovr.com = true; }
  lastMassRun = { r, c, n: parts.length, whole, density, perPart: r.densities.length > 1 || (asm.active && r.densities.some(d => d !== density)), exact: parts.every(p => p.data.exact), ovr };
  lastMass = withLang("en", massRows);
  renderMass();
  showMassMarks();
}
/** Centre of mass ball (Show CoM or the panel) and principal axes (panel) in the view. */
function showMassMarks() {
  const c = lastMassRun?.c;
  hl.com.visible = !!c && ($<HTMLInputElement>("#com-show").checked || mp.open);
  mpAxes.visible = !!c && mp.open && mp.axes && c.mass > 0;
  const f = mp.open ? mpFrame() : null;
  mpFrameMark.visible = !!f && f !== csys.active;
  if (f) {
    mpFrameMark.position.set(...f.origin);
    mpFrameMark.setRotationFromMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...f.x), new THREE.Vector3(...f.y), new THREE.Vector3(...f.z)));
    mpFrameMark.scale.setScalar(Math.max(viewer.modelSize * 0.1, 1));
  }
  if (c) {
    hl.com.position.set(...c.com);
    mpAxes.position.set(...c.com);
    const p = principal(c.cov), L = Math.max(viewer.modelSize * 0.35, 1);
    p.axes.forEach((a, i) => {
      const g = (mpAxes.children[i] as THREE.Line).geometry;
      g.setAttribute("position", new THREE.Float32BufferAttribute([-a[0] * L, -a[1] * L, -a[2] * L, a[0] * L, a[1] * L, a[2] * L], 3));
      g.computeBoundingSphere();
    });
  }
  viewer.invalidate();
}
$("#mass-run").addEventListener("click", e => busy(e.currentTarget as HTMLElement, runMass));
// Mass properties panel (FR-MAT-002): Evaluate ▸ Mass properties, like a CAD app's dialog but beside the view,
// following the selection, visibility, units and coordinate system while it is open.
const mpPanel = $("#mp-panel"), mpBtn = $("#mp-btn");
function massView(): MassView | null {
  const run = lastMassRun;
  if (!run) return null;
  const active = csys.active, f = mpFrame();
  const options = [
    { key: "global", name: t("Default (global)") },
    ...(active ? [{ key: "active", name: `${t(active.name)} (${t("active")})` }] : []),
    ...(modeller.active ? modeller.csysList().map(c => ({ key: `f:${c.id}`, name: c.name })) : []),
    ...mp.user.map((c, i) => ({ key: `u:${i}`, name: c.name })),
  ];
  const key = f ? mp.frame : "global";
  const notes: string[] = [];
  if (run.r.openParts.length) notes.push(t("{n} open shells: volume not reliable", { n: run.r.openParts.length }));
  if (!run.exact) notes.push(t("Some values come from the tessellation, so curved faces make them approximate."));
  if (run.c.partial) notes.push(t("Some bodies have no moments of inertia; only their mass is counted."));
  if (run.perPart) notes.push(t("Each part uses its own material; parts without one use {d} g/cm³.", { d: run.density }));
  if (run.c.mass <= 0) notes.push(t("The density is 0, so there is no mass."));
  // A part without a material still weighs something: say which density that is, so it is not taken for the part's own.
  if (modeller.active && !asm.active && run.whole && !modeller.partMaterial()) notes.unshift(t("The part has no material, so the mass uses {d} g/cm³. Choose one with Material….", { d: run.density }));
  return {
    rep: massReport(run.c, frameOf(f)),
    scope: run.whole ? t("Whole model ({n} part)|Whole model ({n} parts)", { n: run.n }) : t("{n} selected part|{n} selected parts", { n: run.n }),
    density: run.perPart ? t("from part materials") : `${run.density} g/cm³`,
    frame: { name: f ? t(f.name) : t("Default (global)"), options, key, picking: mp.picking, typing: mp.typing, user: key.startsWith("u:"), unit: units.current },
    hidden: mp.hidden, axes: mp.axes, notes, overridden: run.ovr, canMaterial: !asm.active,
  };
}
function renderMassPanel() {
  mpPanel.hidden = !mp.open;
  mpBtn.classList.toggle("on", mp.open);
  mpBtn.setAttribute("aria-pressed", String(mp.open));
  if (mp.open) mpPanel.innerHTML = massPanelHtml(massView(), t("Open a model to begin."));
}
function openMassPanel(on = !mp.open) {
  mp.open = on;
  if (on && viewer.parts.length) runMass();
  renderMassPanel();
  showMassMarks();
}
/** Runs again while the panel is open (selection, visibility or a rebuild changed what it measures). */
function massChanged() { if (mp.open && viewer.parts.length) runMass(); }
/** Output axes other than the global ones, drawn while the panel is open. */
const mpFrameMark = new THREE.AxesHelper(1);
(mpFrameMark.material as THREE.LineBasicMaterial).depthTest = false;
mpFrameMark.renderOrder = 2000;
mpFrameMark.visible = false;
viewer.scene.add(mpFrameMark);
mpBtn.addEventListener("click", () => openMassPanel());
mpPanel.addEventListener("click", e => {
  const a = (e.target as HTMLElement).closest<HTMLElement>("[data-mp]")?.dataset.mp;
  if (a === "close") openMassPanel(false);
  else if (a === "recalc") runMass();
  else if (a === "pick") { mp.picking = !mp.picking; mp.typing = false; if (mp.picking && state.tool !== "select") setTool("select"); renderMassPanel(); }
  else if (a === "type") { mp.typing = !mp.typing; mp.picking = false; renderMassPanel(); mpPanel.querySelector<HTMLInputElement>("[data-ax]")?.focus(); }
  else if (a === "delframe" && mp.frame.startsWith("u:")) {
    mp.user.splice(+mp.frame.slice(2), 1);
    mp.frame = "global";
    renderMassPanel(); showMassMarks();
  } else if (a === "addaxes") {
    const num = (k: string) => parseFloat(mpPanel.querySelector<HTMLInputElement>(`[data-ax="${k}"]`)?.value.replace(",", ".") ?? "");
    const v3 = (k: string): V3 => [num(`${k}0`), num(`${k}1`), num(`${k}2`)];
    const o = v3("o").map(x => x * unitMm()) as V3, x = v3("x"), z = v3("z");
    const bad = [...o, ...x, ...z].some(n => !isFinite(n)) || Math.hypot(...x) < 1e-9 || Math.hypot(...z) < 1e-9;
    const cr = Math.hypot(x[1] * z[2] - x[2] * z[1], x[2] * z[0] - x[0] * z[2], x[0] * z[1] - x[1] * z[0]) / (Math.hypot(...x) * Math.hypot(...z) || 1);
    if (bad || cr < 1e-6) { toast(t("Enter an origin and two directions that are not parallel."), true); return; }
    const name = mpPanel.querySelector<HTMLInputElement>('[data-ax="name"]')?.value.trim() || t("Axes {n}", { n: mp.user.length + 1 });
    addMassAxes(makeCsys(name, o, z, x));
  }
  else if (a === "copy") {
    const v = massView();
    if (v) navigator.clipboard?.writeText(massText(v)).then(() => toast(t("Mass properties copied")), () => toast(t("Could not copy to the clipboard"), true));
  } else if (a === "material") {
    if (modeller.active) modeller.editProps();
    else matBtn.click();
  }
});
mpPanel.addEventListener("change", e => {
  const el = e.target as HTMLInputElement, k = el.dataset.mp;
  if (k === "frame") { mp.frame = el.value; renderMassPanel(); showMassMarks(); }
  else if (k === "hidden") { mp.hidden = el.checked; runMass(); }
  else if (k === "axes") { mp.axes = el.checked; showMassMarks(); }
});
mpPanel.addEventListener("keydown", e => { if (e.key === "Escape") { e.stopPropagation(); openMassPanel(false); mpBtn.focus(); } });
onLangChange(renderMassPanel);

$<HTMLInputElement>("#com-show").addEventListener("change", showMassMarks);

// ---------- export ----------
/** An empty new part or assembly: say so instead of doing nothing. */
const nothingToExport = () => toast(t("There is no body to export yet."), true);
const baseName = () => state.fileName.replace(/\.[^.]+$/, "") || "model";
function bgColor() { return getComputedStyle(document.documentElement).getPropertyValue("--vp-top").trim() || "#ffffff"; }
/** The view as a PNG at `scale`x the screen. */
function exportPng(transparent: boolean, scale: number) {
  if (!viewer.parts.length) { nothingToExport(); return Promise.resolve(); }
  const c = snapshot(viewer, annotations, { scale, transparent, background: bgColor() });
  // a thermal map brings its colour scale, hottest part and accuracy into the picture (FR-TMAP-042)
  if (thermal.active()) thermal.decorate(c);
  const name = `${baseName()}${transparent ? "-transparent" : ""}.png`;
  return new Promise<void>(res => c.toBlob(b => { if (b) { download(b, name); toast(t("Saved {name}", { name }), "success"); } res(); }, "image/png"));
}
for (const [id, transparent] of [["#png", false], ["#png-t", true]] as const) {
  $(id).addEventListener("click", () => void exportPng(transparent, parseInt($<HTMLSelectElement>("#png-scale").value)));
}
/**
 * Export meshes made again from the exact B-rep at the chosen quality (a modelled part, an assembly, a STEP/IGES/
 * BREP file), by view part index; null when there is no B-rep (mesh files, PCBs) or the quality is "as shown".
 */
async function exportMeshes(q: MeshQuality): Promise<Map<number, ExportMesh> | null> {
  if (q.kind === "view") return null;
  const lin = q.dev, ang = (q.ang * Math.PI) / 180;
  if (modeller.active) return modeller.exportMeshes(lin, ang);
  if (asm.active) return asm.exportMeshes(lin, ang);
  if (state.fileKey.startsWith("sv:pcb:")) return null;
  if (kernelJob && kernel.status === "loading") await kernelJob;
  if (!kernel.file) return null;
  const vis = viewer.parts.filter(p => p.visible);
  const r = await kernel.exportMesh(vis.map(p => p.idx), lin, ang);
  const out = new Map<number, ExportMesh>();
  for (const m of r) { const i = viewer.parts.findIndex(p => p.idx === m.id); if (i >= 0) out.set(i, m.mesh); }
  return out;
}
/** STL, OBJ, glTF or 3MF of the visible parts at the remembered mesh quality (FR-STO-021). */
async function exportMeshFile(format: "stl" | "obj" | "glb" | "3mf", q = meshQuality()) {
  if (!viewer.parts.length) { nothingToExport(); return; }
  let fine: Map<number, ExportMesh> | null = null;
  try { fine = await exportMeshes(q); }
  catch (err) { toast(t("Could not mesh at the chosen quality ({err}), so the view's triangles were used.", { err: t((err as Error).message) }), "warn"); }
  try {
    const n = await exportMesh(viewer, format, baseName(), fine);
    const name = `${baseName()}.${format}`;
    toast(t("Saved {name}: {n} triangles", { name, n: n.toLocaleString() }), "success");
  } catch (err) { toast(t("Export failed: {err}", { err: (err as Error).message }), true); }
}
const meshQSel = $<HTMLSelectElement>("#mesh-q");
const syncMeshQ = () => { const q = meshQuality(); meshQSel.value = q.kind; meshQSel.querySelector<HTMLOptionElement>("[value=custom]")!.hidden = q.kind !== "custom"; };
syncMeshQ();
meshQSel.addEventListener("focus", syncMeshQ);
meshQSel.addEventListener("change", () => {
  const k = meshQSel.value as MeshQuality["kind"];
  if (k !== "custom") setMeshQuality(parseMeshQuality(JSON.stringify({ kind: k })));
});
$$<HTMLButtonElement>("[data-export]").forEach(b => b.addEventListener("click", () => busy(b, () => exportMeshFile(b.dataset.export as "stl"))));
async function report() {
  if (!viewer.parts.length) { nothingToExport(); return; }
  if (!lastMass.length) runMass();
  const s = overallSize();
  const m = state.meta;
  const meta: [string, string][] = [
    ["File", state.fileName], ["Parts", String(viewer.parts.length)],
    ["Overall size", `${fmtLen(s.x, false)} × ${fmtLen(s.y, false)} × ${fmtLen(s.z)}`],
  ];
  if (m) {
    meta.push(["Protocol", m.protocol]);
    if (m.system) meta.push(["Created with", m.system]);
    if (m.timestamp) meta.push(["Timestamp", m.timestamp]);
    if (m.materials.length) meta.push(["Materials", m.materials.join(", ")]);
  }
  const pdf = await pdfWriter();
  const image = snapshot(viewer, annotations, { scale: 2, transparent: false, background: "#ffffff" });
  withLang("en", () => inspectionReport(pdf, { fileName: state.fileName, meta, mass: lastMass, measurements: state.measurements, image }));
}
$("#report").addEventListener("click", e => busy(e.currentTarget as HTMLElement, report));
$("#step-export").addEventListener("click", e => busy(e.currentTarget as HTMLElement, exportStep));
$("#m-pdf").addEventListener("click", e => busy(e.currentTarget as HTMLElement, report));

// ---------- File menu (FR-UI-010) ----------
/** Prints the 3D view as it is shown (File ▸ Print, Ctrl+P). */
function print3d() {
  if (!viewer.parts.length) { toast(t("Nothing to print yet.")); return; }
  const url = snapshot(viewer, annotations, { scale: 2, transparent: false, background: "#ffffff" }).toDataURL("image/png");
  const fr = document.createElement("iframe");
  fr.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  fr.setAttribute("aria-hidden", "true");
  document.body.appendChild(fr);
  const d = fr.contentDocument!;
  const title = (docState[0] || baseName()).replace(/\s*•$/, "");
  d.open();
  d.write(`<!doctype html><html><head><meta charset="utf-8"><title>${title.replace(/[&<>]/g, "")}</title><style>@page{margin:10mm}html,body{margin:0}img{display:block;max-width:100%;max-height:100vh;margin:auto;object-fit:contain}</style></head><body><img src="${url}" alt=""></body></html>`);
  d.close();
  const img = d.querySelector("img")!;
  const go = () => { try { fr.contentWindow!.focus(); fr.contentWindow!.print(); } finally { setTimeout(() => fr.remove(), 60_000); } };
  if (img.complete) setTimeout(go, 50); else img.onload = () => setTimeout(go, 50);
}
const appGen = `MöbiusCAD ${__APP_VERSION__}`;
const plainLabel = (s: string) => s.replace(/\s*•$/, "");
/** Saves the live document (File ▸ Save / Save as). A model file has no document of ours: Save as keeps a copy of it. */
async function saveLive(as: boolean) {
  const k = fileMenuLive();
  if (k === "drawing") await drawing.save(as);
  else if (k === "part") await modeller.save(as);
  else if (k === "asm") await asm.save(as);
  else if (k === "model" && modelSrc && as) download(new Blob([modelSrc.data]), modelSrc.name);
}
/** File ▸ Make part from model: the model file on screen becomes a part with one imported body. */
async function partFromModel() {
  const src = modelSrc;
  if (!src) return;
  setLoading(true, t("Making a part from {name}…", { name: src.name }), 30);
  let ok = false;
  if (isMeshName(src.name)) { await partFromMesh(src.name); return; }
  try { ok = await modeller.fromModel(src.data.slice(0), src.name); }
  finally { setLoading(false); }
  if (ok) toast(t("{name} is now a part: Save keeps it as a .mcadprt file, and Vault ▸ Save to vault puts it in the vault", { name: src.name.replace(/\.[^.]+$/, "") }), "success");
}
/** Mesh to solid (FR-MESH-001/002): the shown triangles of an STL/OBJ/3MF, as placed, become a part with one faceted solid. */
async function partFromMesh(name: string) {
  const shown = viewer.parts.filter(p => p.visible);
  let nv = 0, ni = 0;
  for (const p of shown) { nv += p.data.positions.length; ni += p.data.index.length; }
  const pos = new Float32Array(nv), index = new Uint32Array(ni);
  const v = new THREE.Vector3();
  let at = 0, ai = 0;
  for (const p of shown) {
    const m = viewer.placing(p), d = p.data.positions, base = at / 3;
    for (let i = 0; i < d.length; i += 3) { v.set(d[i], d[i + 1], d[i + 2]).applyMatrix4(m); pos[at++] = v.x; pos[at++] = v.y; pos[at++] = v.z; }
    for (const k of p.data.index) index[ai++] = base + k;
  }
  let rep = null;
  try { rep = await modeller.fromMesh(pos, index, name); }
  finally { setLoading(false); }
  if (!rep) return;
  const stem = name.replace(/\.[^.]+$/, "");
  const fixes: string[] = [];
  if (rep.triangles > rep.kept) fixes.push(t("{n} empty or repeated triangle dropped|{n} empty or repeated triangles dropped", { n: rep.triangles - rep.kept }));
  if (rep.flipped) fixes.push(t("{n} triangle turned to face out|{n} triangles turned to face out", { n: rep.flipped }));
  if (rep.filled) fixes.push(t("{n} hole filled|{n} holes filled", { n: rep.filled }));
  const exact: string[] = [];
  if (rep.cylinders) exact.push(t("{n} cylinder|{n} cylinders", { n: rep.cylinders }));
  if (rep.cones) exact.push(t("{n} cone|{n} cones", { n: rep.cones }));
  if (rep.spheres) exact.push(t("{n} sphere|{n} spheres", { n: rep.spheres }));
  if (rep.fillets) exact.push(t("{n} fillet|{n} fillets", { n: rep.fillets }));
  if (exact.length) fixes.push(t("made exact: {list}", { list: exact.join(", ") }));
  if (rep.faceted) fixes.push(t("{n} curved face left faceted|{n} curved faces left faceted", { n: rep.faceted }));
  const what = rep.closed ? t("{name} is now a solid part with {n} face|{name} is now a solid part with {n} faces", { name: stem, n: rep.faces })
    : t("{name} is now a part, but the mesh is not closed: it is a surface, not a solid", { name: stem });
  toast(fixes.length ? `${what} (${fixes.join(", ")}).` : `${what}.`, rep.closed ? "success" : "warn");
}
function fileMenuLive(): LiveKind {
  if (drawing.open) return "drawing";
  if (isPcbMode()) return "pcb";
  const k = docs?.active?.kind;
  if (k && k !== "drawing") return k;
  return modeller.active ? "part" : asm.active ? "asm" : viewer.parts.length ? "model" : null;
}
/** What macros reach of the app (FR-SC-010, FR-SC-064). */
const macroHost: import("./script/ui").MacroHost = {
  // Over an open drawing a macro works on the drawing (FR-SC-150): no part or assembly then.
  doc: () => (!drawing.open && modeller.active ? modeller.store?.doc ?? null : null),
  blocked: () => (drawing.open ? null : asm.active ? asm.macroBlocked() : modeller.macroBlocked()),
  asmDoc: () => (!drawing.open && asm.active ? asm.doc ?? null : null),
  applyAsm: (d, isNew) => asm.applyMacro(d, isNew),
  apply: (doc, isNew, label) => modeller.applyMacro(doc, isNew, label),
  vault: () => {
    const intro = vaultPanel.macroIntro(), v = vaultPanel.vault;
    if (!intro || !v) return null;
    return {
      intro,
      query: async r => { try { return await vaultQuery(v, r); } catch (e) { throw new Error(englishError(e)); } },
      readOnly: () => vaultPanel.macroReadOnly(),
      checkOut: () => vaultPanel.macroCheckOut(),
      checkIn: (c, k) => vaultPanel.macroCheckIn(c, k),
    };
  },
  drawingInfo: () => ({ labels: { view: t("Drawing View"), section: t("Section View"), detail: t("Detail View") }, open: drawing.macroInfo() }),
  makeDrawing: async req => {
    if (req.open) return drawing.macroOps(req.ops ?? [], req.exports);
    // The part or assembly the run left on screen (FR-SC-086): a new drawing of it, as File ▸ New drawing.
    if (req.of === "asm" ? !asm.active : !modeller.active) throw new Error(req.of === "asm" ? "The assembly is not on screen" : "The part is not on screen");
    drawing.modelKey = req.of === "asm" ? `asm:${asm.doc?.id}` : `part:${modeller.store?.doc.id}`;
    const props: import("./drawing/types").DrawingProps = {};
    for (const k of ["title", "number", "material", "author"] as const) if (req[k]) props[k] = req[k];
    return drawing.fromMacro({ size: req.size, format: req.format, projection: req.projection, views: req.views, name: req.name, props, exports: req.exports, ops: req.ops });
  },
  version: __APP_VERSION__,
  kernel: async () => new (await import("./model/kernelClient")).ModelKernel(new URL("occt/", document.baseURI).href),
  selection: () => modeller.macroSelection(),
  addCustom: async (plugin, cmd, params) => {
    if (drawing.open || asm.active || !modeller.active) { toast(t("Feature commands work on an open part"), "warn"); return; }
    if (!modeller.addCustom(plugin, cmd, params)) toast(t("Close the open command or sketch first"), "warn");
  },
};
// ---------- assistant (docs/FRS-ai.md AI1) ----------
// The Assistant page loads on first open (NFR-AI-004); the header button's dot says set up / ready / working.
const aiBtn = $("#ai-btn");
let aiPanel: import("./ai/panel").AiPanel | null = null, aiBusy = false, aiGhost: THREE.Group | null = null;
const syncAiBtn = () => {
  const why = aiNotReady();
  aiBtn.dataset.state = aiBusy ? "busy" : why ? "setup" : "ready";
  const tip = aiBusy ? t("Assistant: working…") : why ? t("Assistant: {why}", { why: t(why) }) : t("Assistant (Ctrl+I)");
  aiBtn.title = tip; aiBtn.setAttribute("aria-label", tip);
};
syncAiBtn();
window.addEventListener("mc-ai-config", syncAiBtn);
window.addEventListener("storage", e => { if (e.key?.startsWith("mc:ai")) syncAiBtn(); });
onLangChange(() => { syncAiBtn(); aiPanel?.render(); });
const dropAiGhost = () => {
  if (!aiGhost) return;
  aiGhost.traverse(o => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose?.(); });
  aiGhost.removeFromParent(); aiGhost = null; viewer.invalidate();
};
/** The board-in-enclosure check's marks: dots on the points, a line between two, the components picked, in view. */
let encMark: THREE.Group | null = null;
function encMarks(ids: string[], pts: [number, number, number][] | null) {
  if (encMark) { encMark.removeFromParent(); encMark.traverse(o => { (o as THREE.Mesh).geometry?.dispose(); }); encMark = null; }
  if (asm.active) asm.pickComponents(ids);
  if (!pts?.length) { viewer.invalidate(); return; }
  const g = new THREE.Group(), col = 0xd6336c;
  g.userData.aiEnc = pts.length;
  const pg = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pts.flat(), 3));
  g.add(new THREE.Points(pg, new THREE.PointsMaterial({ color: col, size: 10, sizeAttenuation: false, depthTest: false })));
  if (pts.length > 1) g.add(new THREE.Line(pg.clone(), new THREE.LineBasicMaterial({ color: col, depthTest: false })));
  g.traverse(o => { o.renderOrder = 10; });
  viewer.scene.add(g); encMark = g;
  const box = new THREE.Box3().setFromPoints(pts.map(p => new THREE.Vector3(...p)));
  box.expandByScalar(Math.max(box.getSize(new THREE.Vector3()).length(), viewer.modelSize / 5));
  viewer.fit(true, box);
  viewer.invalidate();
}
const aiHost: import("./ai/panel").AiHost = {
  owner: name => (modeller.active ? modeller.store?.feature(name.split(":")[0])?.name ?? null : null),
  doc: () => (modeller.active ? modeller.store?.doc ?? null : null),
  blocked: () => (drawing.open ? "Close the drawing first: the assistant changes parts" : asm.active ? "The assistant works on parts: open a part or start a new one" : modeller.active ? modeller.macroBlocked() ?? "" : ""),
  version: __APP_VERSION__,
  kernel: async () => new (await import("./model/kernelClient")).ModelKernel(new URL("occt/", document.baseURI).href),
  apply: (doc, isNew, label) => modeller.applyMacro(doc, isNew, label),
  mark: () => modeller.store?.mark() ?? null,
  collapse: (m, label) => modeller.store?.collapse(m, label),
  discardSince: m => modeller.store?.discardSince(m),
  setVar(name, expr) {
    const st = modeller.store;
    if (!st || !modeller.active) return t("The part is closed");
    if (!expr) return t("Type a value");
    const probe = JSON.parse(JSON.stringify(st.doc)) as import("./model/types").PartDoc;
    const v = probe.vars?.find(x => x.name === name);
    if (!v) return t("{name} is no longer in the part", { name });
    v.expr = expr;
    const err = evalVars(probe).errors[name];
    if (err) return t(err.key, err.params);
    const busyWhy = modeller.macroBlocked();
    if (busyWhy) return t(busyWhy);
    st.change(t("Change {name}", { name }), d => { const x = d.vars?.find(y => y.name === name); if (x) x.expr = expr; });
    return "";
  },
  async closeNew() {
    const st = modeller.store, a = docs?.active;
    if (!st || !a) return;
    st.markSaved();
    await docs!.close(a.id);
    journalDrop(st.doc.id);
  },
  ghost(on) {
    dropAiGhost();
    if (!on || !viewer.parts.length) return;
    const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: 0xe8a33d, transparent: true, opacity: 0.35, depthWrite: false });
    g.userData.aiGhost = true;
    for (const p of viewer.parts) {
      if (!p.group.visible) continue;
      p.mesh.updateWorldMatrix(true, false);
      const m = new THREE.Mesh(p.mesh.geometry.clone(), mat);
      m.applyMatrix4(p.mesh.matrixWorld);
      m.renderOrder = 3;
      g.add(m);
    }
    viewer.scene.add(g); aiGhost = g; viewer.invalidate();
  },
  ghostOpacity(v) {
    aiGhost?.traverse(o => { const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined; if (m) { m.opacity = v; m.visible = v > 0; } });
    viewer.invalidate();
  },
  settings: () => openSettings("assistant"),
  busy(on) { aiBusy = on; syncAiBtn(); },
  pick: () => (modeller.active ? modeller.aiSelection() : NO_PICK),
  partName: () => (modeller.active ? modeller.fileStem() : ""),
  async picture() {
    if (!viewer.parts.length) return null;
    const c = snapshot(viewer, annotations, { scale: 1, transparent: false, background: bgColor() });
    const { PICTURE_SIDE } = await import("./ai/prompt");
    const k = Math.min(1, PICTURE_SIDE / Math.max(c.width, c.height));
    const out = document.createElement("canvas");
    out.width = Math.max(1, Math.round(c.width * k)); out.height = Math.max(1, Math.round(c.height * k));
    out.getContext("2d")!.drawImage(c, 0, 0, out.width, out.height);
    return out.toDataURL("image/jpeg", 0.85);
  },
  dfm: () => (modeller.active && !drawing.open ? modeller.dfmFacts() : null),
  explain: () => (modeller.active && !drawing.open ? modeller.explainFacts() : null),
  tidy: (label, fn) => modeller.tidyChange(label, fn),
  selectFeature: id => { if (modeller.active) modeller.selectFeature(id); },
  editFeature: id => { if (modeller.active && !modeller.editing) modeller.editFeature(id); },
  locate: faces => { if (modeller.active) modeller.showFaces(faces); },
  handleView: () => (modeller.active && !drawing.open && !asm.active ? {
    viewer,
    shown: () => { const f = modeller.active && !drawing.open ? modeller.dfmFacts() : null; return f ? { data: f.data, names: f.names } : null; },
    problems: () => modeller.buildProblems(),
    building: () => modeller.building,
  } : null),
  study: {
    facts: () => ((modeller.active || asm.active) && !drawing.open ? sim.aiFacts() : null),
    run(fix) {
      if (!(modeller.active || asm.active) || drawing.open) return;
      selectCmTab("simulation");
      showLeftTab("sim");
      sim.aiRun(fix);
    },
    stress: () => (drawing.open ? { why: "Close the drawing first" } : sim.aiStress()),
  },
  asmCheck: {
    facts: () => (asm.active && !drawing.open ? asm.assemblyCheckFacts() : null),
    noAsm: () => (drawing.open ? "Close the drawing first" : "Open an assembly to check it"),
    show(ids, at) {
      if (!asm.active) return;
      if (at) { encMarks(ids, [at]); return; }
      encMarks([], null);
      asm.focusComponents(ids);
    },
    run: (fix, id) => { if (asm.active) asm.checkFix(fix, id); },
    undo: () => { if (asm.active) asm.undo(); },
    clashes: () => (asm.active ? asm.clashCheck() : Promise.resolve(null)),
  },
  enclosure: {
    facts: () => (asm.active && !drawing.open ? asm.enclosureFacts() : null),
    noAsm: () => (drawing.open ? "Close the drawing first" : "Open an assembly with the board and the enclosure"),
    locate: (ids, pts) => encMarks(ids, pts),
    async editPart(comp) {
      if (!asm.active) return false;
      encMarks([], null);
      asm.editPart(comp);
      // the part opens in its own tab: wait for it (up to 20 s)
      const until = performance.now() + 20_000;
      while ((!modeller.active || modeller.building) && performance.now() < until) await new Promise(r => setTimeout(r, 100));
      return modeller.active;
    },
  },
  async views() {
    // The result's own build first: up to 60 s.
    const until = performance.now() + 60_000;
    await new Promise(r => requestAnimationFrame(r));
    while ((modeller.building || !viewer.parts.length) && performance.now() < until) await new Promise(r => setTimeout(r, 100));
    if (!modeller.active || !viewer.parts.length) return null;
    const back = viewer.getView(), out: Partial<Record<import("./ai/fromDrawing").ViewName, string>> = {};
    const dirs = { front: [0, -1, 0], top: [0, 0, 1], right: [1, 0, 0], iso: [1, -1, 0.8] } as const;
    try {
      for (const [k, d] of Object.entries(dirs) as [import("./ai/fromDrawing").ViewName, readonly number[]][]) {
        viewer.viewFrom(new THREE.Vector3(d[0], d[1], d[2]), false);
        const c = snapshot(viewer, annotations, { scale: 1, transparent: false, background: bgColor() });
        const k2 = Math.min(1, 240 / Math.max(c.width, c.height)), o = document.createElement("canvas");
        o.width = Math.max(1, Math.round(c.width * k2)); o.height = Math.max(1, Math.round(c.height * k2));
        o.getContext("2d")!.drawImage(c, 0, 0, o.width, o.height);
        out[k] = o.toDataURL("image/png");
      }
    } finally { viewer.setView(back, false); viewer.invalidate(); }
    return out;
  },
};
// The open document changed (tab, open, close): the Assistant shows that document's own conversation.
partListeners.push(() => { if (encMark && !asm.active) encMarks([], null); aiPanel?.syncDoc(); });
window.addEventListener("mc-asm-built", () => aiPanel?.syncDoc());
// A study changed (set-up, solve, open): Check my study reads it again.
window.addEventListener("mc-sim-changed", () => aiPanel?.syncDfm());
/** The quick prompt by the pointer (FR-AI-UX-005): from Alt+Space or the right-click menu's assistant items. */
async function askAssistant(x: number, y: number, prefill: string, pick?: Pick) {
  const q = await import("./ai/quick");
  const p = pick ?? aiHost.pick();
  q.openQuick({
    x, y, pick: p, prefill, part: !!aiHost.doc(), notReady: aiNotReady() ?? "",
    send: (text, given) => void showAssistant(false).then(() => aiPanel?.send(text, given)),
    settings: () => openSettings("assistant"),
    back: viewer.renderer.domElement,
  });
}
let aiPointer = { x: innerWidth / 2, y: innerHeight / 2 };
viewer.renderer.domElement.addEventListener("pointermove", e => { aiPointer = { x: e.clientX, y: e.clientY }; }, { passive: true });
// Picks change in the view: the Assistant page's chips follow (after the click is handled).
viewer.renderer.domElement.addEventListener("pointerup", () => setTimeout(() => aiPanel?.syncContext(), 0));
async function showAssistant(focus = true) {
  panels.show("right");
  showPage("ai");
  if (!aiPanel) {
    const m = await import("./ai/panel");
    aiPanel ??= new m.AiPanel($("#rp-ai"), aiHost);
  } else aiPanel.syncContext();
  if (focus) aiPanel.focus();
}
$("#rt-ai").addEventListener("click", () => void showAssistant(false));
aiBtn.addEventListener("click", () => void showAssistant());
window.addEventListener("keydown", e => {
  if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "i" && !document.querySelector("dialog[open]")) { e.preventDefault(); void showAssistant(); return; }
  if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.code === "Space" && !document.querySelector("dialog[open]") && !drawing.open && !asm.active && !modeller.editing) {
    e.preventDefault(); e.stopImmediatePropagation();
    const r = viewer.renderer.domElement.getBoundingClientRect();
    const inView = aiPointer.x >= r.left && aiPointer.x <= r.right && aiPointer.y >= r.top && aiPointer.y <= r.bottom;
    void askAssistant(inView ? aiPointer.x : r.left + r.width / 2, inView ? aiPointer.y : r.top + r.height / 2, "");
    return;
  }
  // While a result waits for review, Enter keeps it and Esc discards it from the view too (FR-AI-UX-003).
  if (!aiPanel?.reviewing || aiPanel.drawing || e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]")) return;
  const el = e.target as HTMLElement;
  if (el.closest("#rp-ai, .ai-hdl, #ai-drawbar, .ai-mark") || el.matches("input, textarea, select, [contenteditable=true], button, a")) return;
  if (aiPanel.reviewKey(e)) { e.preventDefault(); e.stopImmediatePropagation(); }
}, true);

bindPluginBar({
  blocked: () => macroHost.blocked(),
  run: (plugin, cmd) => void import("./script/pluginUi").then(m => m.runPluginCommand(macroHost, plugin, cmd)),
  manage: () => void import("./script/pluginUi").then(m => m.openPlugins()),
  plugins: () => syncCmTabs(),
});
filesPanel = new FilesPanel({
  open: async (fs, main) => { warmKernel(); await openFiles(fs, main); },
  get insert() { return asm.active && $("#app").classList.contains("asm") && !drawing.open ? (f: File) => void asm.dropFiles([f]) : null; },
  tabs: () => (docs?.tabs ?? []).map(x => ({ id: x.id, kind: x.kind, name: x.label.replace(/ · .*$/, "").replace(/\s*•$/, ""), on: x === docs!.active })),
  activate: async id => { await docs?.activate(id); },
});
$("#files-btn").addEventListener("click", () => filesPanel?.toggle());
$("#empty-folder").addEventListener("click", () => void filesPanel?.openFolder());
window.addEventListener("keydown", e => {
  if (e.code !== "BracketLeft" || !e.shiftKey || !(e.ctrlKey || e.metaKey) || e.altKey || document.querySelector("dialog[open]")) return;
  e.preventDefault();
  filesPanel?.toggle();
});
const fileMenu = new FileMenu({
  live: fileMenuLive,
  docCount: () => docs?.tabs.length ?? 0,
  dirtyCount: () => docs?.dirtyTabs().length ?? 0,
  open: () => { warmKernel(); openPicker(); },
  openFolder: () => void filesPanel?.openFolder(),
  openFiles: fs => void openFiles(fs),
  openRecent: i => void openRecent(i),
  newPart: () => $("#new-part").click(),
  newAsm: () => $("#new-asm").click(),
  newDrawing: () => $("#new-drawing").click(),
  newLinkage: () => openLinkageDlg(),
  get openDrawing() { return liveModelKey() ? () => void openDrawingOf() : null; },
  addThermalMap: () => openPicker(),
  get asmFromPart() { return modeller.active && !drawing.open ? () => $("#new-asm-part").click() : null; },
  get partFromModel() {
    if (fileMenuLive() !== "model" || !modelSrc) return null;
    const ext = modelSrc.name.split(".").pop()?.toLowerCase() ?? "";
    if (["step", "stp", "iges", "igs", "brep", "stl", "obj", "3mf", "glb", "gltf"].includes(ext)) return { run: () => void partFromModel(), why: "" };
    return { run: null, why: t("Export this model as STEP, open the STEP file, then make the part from it") };
  },
  async close() { const a = docs?.active; if (a) await docs!.close(a.id); },
  async closeAll() {
    if (!docs) return true;
    for (const tab of [...docs.tabs].reverse()) { await docs.close(tab.id); if (docs.tabs.includes(tab)) return false; }
    return true;
  },
  save: as => saveLive(as),
  async saveAll() {
    if (!docs) return;
    linked.gatherAll();
    // an assembly writes the files of its parts and sub-assemblies too, so the outer ones go first
    const rank = (x: DocTab) => (x.kind === "drawing" ? 3 : x.kind === "part" ? 2 : x.links?.length ? 1 : 0);
    const todo = docs.dirtyTabs().filter(x => x.kind !== "model").sort((a, b) => rank(a) - rank(b));
    if (!todo.length) { toast(t("Nothing to save: every document is saved.")); return; }
    const start = docs.active;
    for (const tab of todo) {
      if (!docs.dirtyTabs().includes(tab)) continue;
      if (tab.state != null) await docs.activate(tab.id);
      else if (tab.kind === "drawing" ? !drawing.open : drawing.open && docs.active?.kind === "drawing") await docs.activate(tab.id);
      await saveLive(false);
    }
    if (start && docs.active !== start && docs.tabs.includes(start)) await docs.activate(start.id);
  },
  packDocs() {
    if (!docs) return [];
    return docs.tabs.map((tab): PackDoc => {
      const live = tab.state == null, label = plainLabel(tab.label);
      if (tab.kind === "part") {
        const st = tab.state as PartTab | null;
        const doc = () => (st ? st.store.doc : modeller.store!.doc);
        return { label, kind: "part", live, id: doc().id, async files(o) {
          const data = st ? await packPart(doc(), appGen) : (await modeller.partBytes(false))!;
          const name = packedName((st ? st.fileName : plainLabel(modeller.partName)) || `${doc().name}${PART_EXT}`, o), results = await resultsOf(doc());
          // its simulation results beside it (src/sim/resultsFile.ts)
          return [{ name, data }, ...(results ? [{ name: resultsName(name), data: results }] : [])];
        }, drawings: o => drawingsOf([{ part: doc().id }], o) };
      }
      if (tab.kind === "asm") {
        const st = tab.state as AsmTab | null;
        const doc = () => (st ? st.doc : asm.doc!);
        const made = new Map<string, Promise<{ name: string; files: Map<string, Uint8Array> }>>();
        // the folder as it is saved: the assembly beside its part files, which it references; with Pack and Go's
        // names (one folder, prefix, suffix) the references are written again to the new names (FR-IO-011)
        const folder = (o: PackNames = {}) => {
          const k = renames(o) ? JSON.stringify(o) : "";
          let p = made.get(k);
          if (!p) made.set(k, p = (async () => {
            const name = (st ? st.fileName : asm.title) || `${doc().name}${ASM_EXT}`;
            let dir = memDir();
            const w = await writeRefs(doc(), dir, new Map(), appGen, "", name, resultsOf);
            if (!k) { dir.files.set(name, await packAsm(w.doc, appGen)); return { name, files: dir.files }; }
            const r = renameRefs(w.doc, name, o);
            dir = memDir();
            const w2 = await writeRefs(r.doc, dir, new Map(), appGen, "", r.name, resultsOf);
            dir.files.set(r.name, await packAsm(w2.doc, appGen));
            return { name: r.name, files: dir.files };
          })());
          return p;
        };
        const partIds = (d: AsmDoc, out: ModelKey[] = []): ModelKey[] => {
          for (const e of Object.values(d.parts)) { if (e.asm) { out.push({ asm: e.asm.id }); partIds(e.asm, out); } else if (e.doc) out.push({ part: e.doc.id }); }
          return out;
        };
        return {
          label, kind: "asm", live, id: doc().id,
          async files(o) {
            const f = await folder(o), results = await resultsOf(doc());
            return [{ name: f.name, data: f.files.get(f.name)! }, ...(results ? [{ name: resultsName(f.name), data: results }] : [])];
          },
          async parts(o) { const f = await folder(o); return [...f.files].filter(([n]) => n !== f.name).map(([name, data]) => ({ name, data })); },
          drawings: o => drawingsOf([{ asm: doc().id }, ...partIds(doc())], o),
        };
      }
      if (tab.kind === "drawing") {
        const st = tab.state as DrawingTab | null;
        const id = st ? st.store.doc.id : drawing.current?.id;
        return { label, kind: "drawing", live, id, async files(o) { const r = await drawing.packed(st ?? undefined); return r ? [{ name: packedName(r.name, o), data: r.data }] : []; } };
      }
      const src = (tab.state as { name: string; data: ArrayBuffer } | null) ?? modelSrc;
      // a board's thermal package goes with its STEP (FR-TPKG-006)
      const th = src ? thermalSrcs.get(`sv:m:${src.name}:${src.data.byteLength || ""}`) : undefined;
      const gb = src ? boardGerbers.get(`sv:m:${src.name}:${src.data.byteLength || ""}`) : undefined;
      return { label, kind: "model", live, async files(o) {
        if (!src) return [];
        const out = [{ name: packedName(src.name, o), data: new Uint8Array(src.data.slice(0)) }];
        if (th && th.name !== src.name) out.push({ name: th.name, data: th.data.slice() });
        // and its Gerber set (FR-TBRD-020): one zip as it came, else the files zipped
        if (gb?.length && !packagedGerbers.has(gb)) {
          const stem = src.name.replace(/\.[^.]+$/, "");
          const zipped = gb.length === 1 && /\.zip$/i.test(gb[0].name);
          out.push({ name: zipped ? gb[0].name : `${stem}-gerber.zip`, data: zipped ? new Uint8Array(gb[0].data.slice(0)) : await zipFiles(gb.map(f => ({ name: f.name, data: new Uint8Array(f.data) }))) });
        }
        return out;
      } };
    });
  },
  download: (b, n) => download(b, n),
  exportDoc() {
    if (drawing.open) { drawing.openExportMenu(); return; }
    if (isPcbMode()) { panels.show("right"); $("#rt-export").click(); return; }
    // A dialog, not the side panel's Export page: switching a page looked like nothing happened.
    openExportDialog({
      why: f => (f === "step" && !modeller.active && !asm.active && !kernel.file && !state.fileKey.startsWith("sv:pcb:") && viewer.parts.length
        ? t("STEP export needs a STEP, IGES or BREP model; mesh files have no B-rep.") : null),
      async run(f, o) {
        if (!viewer.parts.length && f !== "step") { nothingToExport(); return; }
        if (f === "step") await exportStep();
        else if (f === "png" || f === "pngt") await exportPng(f === "pngt", o.scale);
        else if (f === "pdf") await report();
        else await exportMeshFile(f, o.quality);
      },
    });
  },
  print() {
    if (drawing.open) void drawing.exportAs("print");
    else print3d();
  },
  vault: btn => vaultMenu.toggle(btn),
  settings: () => openSettings(),
  macros: () => void import("./script/ui").then(m => m.openMacros(macroHost)),
  plugins: () => void import("./script/pluginUi").then(m => m.openPlugins()),
  properties() {
    if (drawing.open) drawing.sheetProperties();
    else if (fileMenuLive() === "part") modeller.editProps();
    else showPropsWindow();
  },
});
installDesktopMenu({
  fileItems: () => fileMenu.items(),
  recent: async () => (await recentList()).map(r => r.name),
  runFile: id => void fileMenu.run(id),
  help: topic => help.open(topic),
  vault: fresh => vaultMenu.entries(fresh),
  runVault: id => void vaultMenu.run(id),
});
$("#file-btn").addEventListener("click", e => fileMenu.toggle(e.currentTarget as HTMLElement));

// ---------- keyboard ----------
window.addEventListener("keydown", e => {
  // F1 in the Macros or Plugins window opens their page (other dialogs keep their keys).
  if (e.key === "F1" && !e.ctrlKey && !e.metaKey && !e.altKey && (e.target as HTMLElement).closest?.("#mac-dlg, #plg-dlg")) { e.preventDefault(); help.open(); return; }
  if (drawing.open) {
    // F1 opens Help over a drawing too, at the page for the tool in use.
    if (e.key === "F1" && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target as HTMLElement).closest("dialog")) { e.preventDefault(); help.open(); }
    return;
  }
  const t = e.target as HTMLElement;
  if (t.matches("input, select, textarea")) return;
  // Keyboard users: let Enter / Space press the focused control, and keep keys inside dialogs and sheets.
  if ((e.key === "Enter" || e.key === " ") && t.matches("button, summary, a, [role=treeitem], [role=tab]")) return;
  if (t.closest("dialog") || ($("#app").dataset.sheet && t.closest(".sheet"))) return;
  // Standard views Ctrl+1..7 and Normal to Ctrl+8 (FR-UI-030/031).
  if ((e.ctrlKey || e.metaKey) && !e.altKey && /^[1-8]$/.test(e.key) && viewer.parts.length + (modeller.active ? 1 : 0) > 0 && !isPcbMode()) {
    e.preventDefault();
    if (e.key === "8") normalTo();
    else viewer.viewFrom(VIEWS[["front", "back", "left", "right", "top", "bottom", "iso"][+e.key - 1]]);
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === "F1" || e.key === "?") { e.preventDefault(); help.open(); return; }
  if (isPcbMode()) { if (gerber.onKey(e)) e.preventDefault(); return; }
  const k = e.key.toLowerCase();
  if (k === "escape") {
    if (state.tool !== "select") setTool("select");
    else { handlePick(null); state.selectedMeasurement = null; refreshMeasurements(); }
    stopDrag();
    if (section.active) { section.setGizmo(null, null); renderSections(); }
    return;
  }
  if (k === "n" && viewer.parts.length + (modeller.active ? 1 : 0) > 0) { normalTo(); return; }
  if (!viewer.parts.length) return;
  if (k === "f") viewer.fit();
  else if (k === "0") viewer.viewFrom(VIEWS.iso);
  else if ("12345".includes(k)) setMode((["shadedEdges", "shaded", "wireframe", "hlr", "xray"] as DisplayMode[])[+k - 1]);
  else if (k === "p") setProjection("perspective");
  else if (k === "o") setProjection("orthographic");
  else if (k === "i") isolateSelected();
  else if (k === "h") hideSelected();
  else if (k === "u") showAll();
  else if ((k === "delete" || k === "backspace") && state.selectedMeasurement) deleteMeasurement(state.selectedMeasurement);
  else if (TOOL_KEYS[k]) setTool(TOOL_KEYS[k]);
});

// ---------- fps ----------
{
  let frames = 0, last = performance.now();
  viewer.onRender(() => frames++);
  setInterval(() => {
    const now = performance.now();
    $("#st-fps").textContent = frames ? `${Math.round((frames * 1000) / (now - last))} fps` : t("idle");
    frames = 0; last = now;
  }, 1000);
}

// ?url=… opens a STEP file from a URL (same origin or CORS-enabled).
{
  const url = new URLSearchParams(location.search).get("url");
  if (url) {
    fetch(url).then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.arrayBuffer(); })
      .then(buf => openBuffer(buf, decodeURIComponent(url.split("/").pop() || "model.step")))
      .catch(err => toast(t("Could not load {url}: {err}", { url, err: err.message }), true));
  }
}

renderProps();
buildTree();
refreshMeasurements();

// Debug/test handle: always in dev, and with ?debug in a build (used by tests/smoke.mjs).
// Orthographic by default (true dimensions on screen); the last choice is remembered.
setProjection(storage.get("sv:proj") === "perspective" ? "perspective" : "orthographic");

if (import.meta.env.DEV || new URLSearchParams(location.search).has("debug")) Object.assign(window, { __sv: { docs: () => docs, files: () => filesPanel?.now, aiHandles: () => aiPanel?.handleState() ?? null, aiPins: () => aiPanel?.pinState() ?? null, aiDraw: () => aiPanel?.drawState() ?? null, ai: () => ({ enc: aiPanel?.enclosureState() ?? null, explain: aiPanel?.explainState() ?? null, intent: aiPanel?.intentState() ?? null, study: aiPanel?.studyState() ?? null, asmCheck: aiPanel?.asmCheckState() ?? null, cost: aiPanel?.costState() ?? null, light: aiPanel?.lightState() ?? null, costCsv: aiPanel?.costCsv() ?? "", encMarks: (encMark?.userData.aiEnc as number | undefined) ?? 0 }), tutorial, surfAna, sim, simResults: resultsOf, thermal, pcbThermal, modeller, asm, motion, drawing, drw: drawing.debug(), vault: vaultPanel, vaultFolders: { useMemory: useMemoryFolders }, model: modeller.debug(), gerber, openPcb, toast, viewer, state, snapper, setMode, section, annotations, handlePick, setTool, showBody, setCircleMode, setArcMode, setUnits, setDecimals, setCsys, csysFrom, csys, quadrants, virtualCorners, originAxes, hl, kernel, exportStep, renderSections, buildCache: { stats: cacheStats, size: cacheSize, clear: cacheClear }, timings: () => Object.assign(timings, kernel.timing), split: () => lastSplit, macros: async () => (await import("./script/ui")).macroState, linkage: async () => (await import("./linkage/ui")).linkageState, plugins: async () => (await import("./script/pluginUi")).pluginState, flowBench: async (o?: unknown, log?: unknown[]) => (await import("./flow/bench")).flowBench(o as never, m => log?.push(m)),
  tunnelBench: async (o?: unknown) => (await import("./flow/bench")).tunnelBench(o as never), tubeBench: async (o?: unknown) => (await import("./flow/bench")).tubeBench(o as never), simBench: async (o?: unknown) => (await import("./sim/bench")).simBench(o as never) } });
