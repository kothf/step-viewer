// Flow analysis (docs/FRS-flow.md, FL1): the flow study's side of the Simulation tab. The SimController owns the
// bar, the Study tab, the panel and the document; while the open study is a flow study it hands their content to
// this class: the Fluid, Region and Openings sections, the opening panel, lids made by clicking a pipe end
// (FR-FSTU-014), the region check in a worker with its leak line (FR-FSTU-012/015), and the marks on the model.
import * as THREE from "three";
import { keyHash, stableJson } from "../sim/resultsFile";
import type { FlowSaved } from "./save";
import { cmTab } from "../commandBar";
import { t, tAs } from "../i18n";
import { toast } from "../ui";
import { wireClearBox } from "../boxClearUi";
import { exprIssue } from "../sim/transient";
import { download } from "../tools/exporters";
import { encodeGif, gifDelays } from "../motion/gif";
import type { Viewer } from "../viewer/Viewer";
import type { SimModel } from "../sim/model";
import type { SimBody } from "../sim/run";
import { compOf, newStudy, nextId, type Study } from "../sim/types";
import type { FaceRef, V3 } from "../model/types";
import { FLOW_STOPPED, FlowClient, type ParticleResult, type RegionResult, type SliceResult, type StreamResult, type SurfaceResult } from "./client";
import type { CardNote } from "./native";
import { meshArea, plotTarget, refineMesh, type PlotMesh } from "../sim/plotmesh";
import { FLOW_RAMP, lidSeeds, rampColor } from "./plots";
import type { FlowProgress, FlowRunInput, FlowRunResult, RunHeat } from "./run";
import { particleTally, settling, type ParticleSpec } from "./particles";
import { BLOWER_SIZES, FANS, FAN_SIZES, fanById, fanFrame } from "./fans";
import { fanHole, withoutFans, type FanComp } from "./fanComps";
import { lidAt, lidWithin, lidRound, faceLids, lidThrough, type LidLoop } from "./lids";
import { BLOCKAGE_LIMIT, MACH_LIMIT, TRANSIENT_CFL, TRANSIENT_MAX_STEPS, TUNNEL_CELLS, RE_TUNNEL_TURBULENT, ANGLE_LIMIT, clipTris, defaultUp, frontalArea, tunnelBox, windAxes, windShadow, type TunnelResult } from "./tunnel";
import { faceAxis } from "../topology";
import { ALL_DIRS, DEFAULT_TU, TU_MAX, TU_MIN, parseTu, dirLabel, formatArea, formatLength, parseAngle, parseArea, parseDir, parseLength, parsePoint, momentAt, momentCentre, sweepAbout, soundSpeed, symmetryFits, symmetryPlane, tunnelAngle, DEFAULT_SWEEPS, MAX_SWEEP, sweepChartSvg, sweepCsv, sweepProblem, sweepStudy, sweepValues, DEFAULT_TIME_LENGTHS, defaultFlowTime, flowTimeCsv, formatTime, parseTime, timeChartSvg, timeCsv, type SweepRow, type SweepWhat, type TunnelStudy } from "./study";
import { rotorLine, DEFAULT_LEVEL, FLUIDS, formatOpeningValue, OPENING_KINDS, OPENING_LABEL, defaultKind, formatVolume, kindOf, nextOpening, openingSummary, openingsProblem, enclosureProblem, parseOpeningValue, setKind, shownOpening, shownFanFlow, drivesIn, DEFAULT_VENT, unitOf, openingCurve, useFan, DEFAULT_HEAT, WALL_HEAT_DEFAULT, heatProps, parsePower, parseTemp, type FlowHeatSetup, type WallHeat, type FlowOpening, type FlowSetup, type FluidRef, type OpeningKind, nextWallItem, wallItems, type FlowWallItem, type WallItemKind, nextPorous, fitPorous, parseSpeed, parseDrop, type FlowPorous, nextRotor, parseRpm, type FlowRotor, DEFAULT_PARTICLES, MAX_PARTICLES, PARTICLE_KINDS, particleGravity, parseDiameter, type FlowParticles } from "./study";

export interface FlowHost {
  viewer: Viewer;
  doc(): { id: string; studies?: Study[] } | null;
  change(label: string, fn: (d: { studies?: Study[] }) => void): void;
  model(): SimModel | null;
  stateKey(): { head: unknown[]; tail: unknown[] };
  faceNames(): string[];
  faceAt(x: number, y: number): { faceId: number; point: [number, number, number] } | null;
  simGeo(lin: number, ang: number): Promise<{ geo: SimBody; regions?: { key: string; tris: Float64Array }[] }>;
  /** The part's bodies as the Bodies folder names them. */
  bodies(): { key: string; name: string }[];
  /** The assembly's toolbox axial fans: each blows through the hole it sits on (none in a part). */
  fans?(): FanComp[];
  /** Components (ids) that make heat in the thermal studies tied to this flow study: the grid gets smaller cells about the small ones. */
  heated?(flow: string): string[];
  /** Names of the toolbox radial blowers of the assembly: they are not made openings by themselves. */
  blowers?(): string[];
  idle(): boolean;
  showTab(): void;
  /** The open study when it is a flow study and the bar shows the flow commands. */
  study(): Study | null;
  /** A solve is running. */
  busy(): boolean;
  /** Draws the bar, the Study tab and the panel again. */
  render(): void;
  /** Draws the legend again (the plots' panel on the view). */
  legend(): void;
  /** A flow solve starts or ends: the bar turns to Stop and the status bar shows its progress line. */
  running(on: boolean): void;
  /** The progress line's text and how far the solve is, 0..1. */
  progress(text: string, done: number): void;
  /** The surface temperatures (points in mm, °C) thermal study `id` found last; null = none yet (FR-FCPL-002). */
  thermalSurface(id: string): { pos: Float32Array; t: Float32Array } | null;
  /** A finished solve's results, to be kept with the model. */
  kept(st: Study, key: string, at: string, data: object): void;
  /** Opens thermal study `id` and runs its Solve (solved together with the flow studies it takes films from). */
  solveWith(id: string): Promise<void>;
  /** Opens study `id` on the Simulation tab. */
  openStudy(id: string): void;
  /** Opens thermal study `id` and starts its Radiation between faces item (FR-FHT-004). */
  radiate(id: string): void;
}

/** The results of a solved flow study as its file keeps them. */
interface TunnelRun { r: TunnelResult; setup: TunnelStudy; lo: number[]; hi: number[]; sweep?: { what: SweepWhat; rows: SweepRow[] } }
interface FlowKept { r: FlowRunResult | null; tun: TunnelRun | null; threads: number; lids: LidLoop[]; /** The fields for the plots; null = too large to keep. */ saved: FlowSaved | null }
interface FlowResult extends Omit<FlowKept, "saved"> {
  /** The state it was solved for (`runKey`); "" for one read from a file until it is known to fit, `hash` its fingerprint. */
  key: string; hash: string; tried?: string;
  study: string; card?: CardNote | null;
  /** The solve the worker held last for it. */
  sol: Solved | null; saved: FlowSaved | null;
  /** When it was solved (ISO time): also what tells one solve from the next. */
  at: string;
  data: object;
}

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const num = (v: number, digits = 4) => String(Number(v.toPrecision(digits)));
/** A speed in m/s, or mm/s when slow. */
const speedText = (v: number) => (Math.abs(v) < 0.01 ? `${num(v * 1e3, 3)} mm/s` : `${num(v, 3)} m/s`);
/** A pressure for reading: Pa up to 1 kPa, then kPa, then bar from 100 kPa. */
/** The box of a triangle soup (9 numbers per triangle). */
function triBox(T: Float64Array): { lo: number[]; hi: number[] } {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < T.length; i++) { const k = i % 3; if (T[i] < lo[k]) lo[k] = T[i]; if (T[i] > hi[k]) hi[k] = T[i]; }
  return { lo, hi };
}
const watts = (w: number) => { const a = Math.abs(w); return a < 1000 ? `${num(w, 3)} W` : `${num(w / 1e3, 3)} kW`; };
const pressure = (p: number) => { const a = Math.abs(p); return a < 1000 ? `${num(p, 3)} Pa` : a < 1e5 ? `${num(p / 1e3, 3)} kPa` : `${num(p / 1e5, 3)} bar`; };
/** A force for reading: mN below 0.01 N, kN from 1000 N. */
const force = (f: number) => { const a = Math.abs(f); return a === 0 ? "0 N" : a < 0.01 ? `${num(f * 1e3, 3)} mN` : a < 1000 ? `${num(f, 3)} N` : `${num(f / 1e3, 3)} kN`; };
const moment = (m: number) => { const a = Math.abs(m); return a === 0 ? "0 N·m" : a < 0.01 ? `${num(m * 1e3, 3)} mN·m` : `${num(m, 3)} N·m`; };
const TUNNEL_COLOR = 0x5c7cfa, GROUND_COLOR = 0x868e96, SYMMETRY_COLOR = 0xbe4bdb;
/** What the plots of a wind tunnel study show of the tunnel, in model lengths around the model: ahead, behind, to the sides. */
const VIEW_AHEAD = 1, VIEW_BEHIND = 3, VIEW_SIDE = 1;
const WALL_COLOR = 0xf76707, WALL_HOT = 0xe8590c, POROUS_COLOR = 0x12b886, POROUS_HOT = 0x0ca678, ROTOR_COLOR = 0x7048e8, ROTOR_HOT = 0x5f3dc4;
const IN_COLOR = 0x2f9e44, OUT_COLOR = 0x1c7ed6, HOVER_COLOR = 0x0ca678, LEAK_COLOR = 0xe03131, AIR_COLOR = 0xf08c00, REGION_COLOR = 0x339af0;
/** The check's grid: root cells across the smallest opening, and the most root cells along the model. */
const CHECK_CELLS = 3, CHECK_SPAN = 90;
/** How long the region shows by itself once it closes (FR-FSTU-015), ms. */
const FLASH_MS = 2000;
/** Cells drawn at most when the region is shown. */
const SHOW_CELLS = 60000;
/** Streamlines of a study, shared between the openings the fluid enters through by their areas. */
const STREAMS = 48;
/** Particle paths (orange, apart from the streamlines) and where a wall caught one (dark red). */
const PARTICLE_COLOR = 0x343a40, PARTICLE_CAUGHT = 0xa61e4d;
/** Boundary layer colours on the model: laminar, turbulent. */
const BL_RGB = [[0.2, 0.47, 0.78], [0.91, 0.5, 0.12]] as const;
const RAMP_CSS = `linear-gradient(90deg, ${FLOW_RAMP.map(c => `rgb(${c.map(x => Math.round(x * 255)).join(",")})`).join(", ")})`;
const AXES = ["X", "Y", "Z"] as const;
type Solved = NonNullable<FlowClient["solved"]>;

/** Triangles with a face index each, faces of one name counted as one (a bore cut in two is one pick). */
interface Soup { tris: Float64Array; face: Int32Array; names: string[]; size: number }
/** The openings the flow uses with the toolbox fans' own (see `FlowUi.fanOpenings`). */
interface FanOpenings { list: FlowOpening[]; covered: Map<string, string>; lost: FanComp[] }

type Check =
  | { key: string; state: "checking" }
  | { key: string; state: "done"; r: RegionResult; gone: string[] }
  | { key: string; state: "error"; text: string };

export class FlowUi {
  private client = new FlowClient();
  private marks = new THREE.Group();
  private edit: { draft: FlowOpening; isNew: boolean; bad?: string; /** a refused value, as typed */ typed?: string; /** the same for a fan's free flow */ bad2?: string; typed2?: string; /** a refused pulse field: which, why, as typed */ badP?: { k: string; msg: string; text: string } } | null = null;
  /** The wall heat panel (FR-FBC-022): faces picked on the model with their condition. */
  private wedit: { draft: FlowWallItem; isNew: boolean; bad?: string; typed?: string } | null = null;
  /** The porous body panel (FR-FBC-007): fields as typed (`pthick`, `pv1`, `pd1`, `pv2`, `pd2`), a refused one with its message. */
  private pedit: { draft: FlowPorous; isNew: boolean; txt: Record<string, string>; bad?: { k: string; msg: string } } | null = null;
  /** The rotating body panel (FR-FBC-020): the speed as typed (`rrpm`), a refused one with its message. */
  private redit: { draft: FlowRotor; isNew: boolean; txt?: string; bad?: string } | null = null;
  /** The lid under the pointer, with where it was found. */
  private hover: { lid: LidLoop; face: string; at: [number, number, number] } | null = null;
  /** The kind the next clicked opening becomes (a bar command), until it is made or Esc. */
  private want: OpeningKind | null = null;
  /** Air inside (FR-FHT-003): the next click on the model marks the air of a closed enclosure. */
  private airWant = false;
  private check: Check | null = null;
  private checkTimer = 0;
  private checks = 0;
  private showRegion = false;
  private flashUntil = 0;
  private flashTimer = 0;
  private shown: { geo: THREE.BufferGeometry; n: number; fans: string; soup: Soup } | null = null;
  private solver: { key: string; soup: Soup; lo: number[]; hi: number[]; bodies?: { name: string; tris: Float64Array }[]; /** each body of a part of several, by Bodies folder key */ regions?: { key: string; tris: Float64Array }[] } | null = null;
  private raf = 0;
  /** The last solve's numbers, with the state they belong to. */
private get result(): FlowResult | null { const st = this.host.study(); return st ? this.resOf(st.id) : null; }
  /** Every solved flow study of this session and of the files opened, by document and study. */
  private results = new Map<string, FlowResult>();
  private rid(id: string, doc = this.host.doc()?.id ?? "") { return `${doc}|${id}`; }
  private resOf(id: string): FlowResult | null { return this.results.get(this.rid(id)) ?? null; }
  /** Whether a result belongs to the model and the study as they are now. */
  private isFresh(r: FlowResult, fl: FlowSetup): boolean {
    const k = this.runKey(fl);
    if (r.key) return r.key === k;
    // read from a file: only the key's fingerprint is known until it fits once
    if (r.tried === k) return false;
    if (keyHash(k) === r.hash) { r.key = k; return true; }
    r.tried = k;
    return false;
  }

  // ---------- results kept with the model (sim/resultsFile.ts) ----------

  /** A finished solve: kept for this study with what its plots need, and handed on to be saved with the model. */
  private async store(st: Study, r: Omit<FlowResult, "study" | "at" | "hash" | "saved" | "data">) {
    const at = new Date().toISOString(), got = await this.client.save().catch(() => null);
    // a long run in time may keep fewer pictures: the result in the file lists those
    const thin = <T extends { time?: { frames: number[] } }>(x: T): T => (x.time && got?.frames ? { ...x, time: { ...x.time, frames: got.frames.map(i => x.time!.frames[i]) } } : x.time ? { ...x, time: { ...x.time, frames: [] } } : x);
    const kept: FlowKept = { r: r.r && thin(r.r), tun: r.tun && { ...r.tun, r: thin(r.tun.r) }, threads: r.threads, lids: r.lids, saved: got?.saved ?? null };
    const res: FlowResult = { ...r, study: st.id, at, hash: keyHash(r.key), saved: kept.saved, data: { flow: kept } };
    this.results.set(this.rid(st.id), res);
    this.host.kept(st, r.key, at, res.data);
  }
  /** What the model's file keeps of a study's results. */
  savedOf(docId: string, id: string): { key: string; at: string; data: object } | null { const r = this.results.get(this.rid(id, docId)); return r ? { key: r.hash, at: r.at, data: r.data } : null; }
  /** Results read from a file or the disk cache; false when they are no flow's. */
  take(docId: string, id: string, key: string, at: string, data: unknown): boolean {
    const k = (data as { flow?: FlowKept } | null)?.flow;
    if (!k || (!k.r && !k.tun)) return false;
    this.results.set(this.rid(id, docId), { key: "", hash: key, study: id, r: k.r, tun: k.tun, threads: k.threads, lids: k.lids ?? [], sol: null, saved: k.saved ?? null, at, data: data as object });
    if (docId === this.host.doc()?.id) { this.plots = null; this.plotSoon(); }
    return true;
  }
  copyResults(from: string, to: string) { const r = this.resOf(from); if (r) this.results.set(this.rid(to), { ...r, study: to }); }
  forget(id: string) { this.results.delete(this.rid(id)); this.plots = null; this.plotSoon(); }
  /** Ids of studies with results, of a document. */
  storedIds(docId: string): string[] { return [...this.results.keys()].filter(k => k.startsWith(`${docId}|`)).map(k => k.slice(docId.length + 1)); }

  private loading: Promise<unknown> | null = null;
  private holds(r: FlowResult) { return !!r.sol && this.client.solved?.id === r.sol.id; }
  /** Has the worker hold a result's fields (it keeps one flow at a time); false when they are gone or a solve runs. */
  private async hold(r: FlowResult): Promise<boolean> {
    while (this.loading) await this.loading;
    if (this.holds(r)) return true;
    if (!r.saved || this.client.solving) return false;
    let done!: () => void;
    this.loading = new Promise<void>(res => { done = res; });
    try { r.sol = await this.client.load(r.saved); return true; }
    catch { if (!this.client.solving) r.saved = null; return false; }
    finally { this.loading = null; done(); }
  }
  /** The view is fitted to the tunnel's box (view only). */
  private zoomed = false;
  private error: { key: string; text: string } | null = null;
  private solves = 0;
  /** The fold-out with forces in the model's axes stays as the user left it (view only). */
  private axesOpen = false;
  /** A solve is under way (set before the host redraws, so the bar and the tab show Stop from the first frame). */
  private solving = false;
  /** The last internal-flow solve input, for benches (`__sv.sim` debug only). */
  lastInput: unknown = null;
  private prog: FlowProgress | null = null;

  constructor(private host: FlowHost) {
    this.marks.name = "flow-marks";
    const cv = host.viewer.renderer.domElement;
    cv.addEventListener("pointermove", e => {
      if (e.buttons) { this.setHover(null); return; }
      const x = e.clientX, y = e.clientY;
      cancelAnimationFrame(this.raf);
      this.raf = requestAnimationFrame(() => this.hoverAt(x, y));
    });
    cv.addEventListener("pointerleave", () => { cancelAnimationFrame(this.raf); this.setHover(null); });
    // the drawn tunnel is far larger than the model: keep its lines inside the view's near and far planes
    host.viewer.clipBounds.push(() => {
      const box = this.marks.parent ? this.marks.children.find(o => o.userData.flow === "tunnel") : null;
      return box ? new THREE.Box3().setFromObject(box) : null;
    });
  }

  // ---------- state ----------

  private setup(): FlowSetup | null { return this.host.study()?.flow ?? null; }
  /** The open study's wind tunnel set-up; null for a study of the flow through the model. */
  private tunnel(): TunnelStudy | null { const fl = this.setup(); return fl?.type === "tunnel" ? fl.tunnel ?? null : null; }
  /** View clicks can make or move an opening: a flow study is open on the Simulation tab and nothing else runs. */
  private armed(): boolean { return !!this.setup() && !this.tunnel() && cmTab() === "simulation" && this.host.idle() && !this.host.busy(); }
  get editing() { return !!this.edit || !!this.wedit || !!this.pedit || !!this.redit; }
  /** View clicks and keys come here: a panel is open, or the pointer is on a pipe end that would become an opening. */
  /** The pick a flow command waits for, in words: the status bar shows it for as long as it waits. */
  askHint() {
    return this.airWant ? t("Click a wall of the enclosure: the air behind it is the fluid. Through a section, click an inside face.")
      : this.want ? t("Click the opening on the model: the rim of a hole, or the inside of a bore near its end.") : "";
  }
  get active() { return !!this.edit || ((!!this.pedit || !!this.redit) && this.armed()) || (!!this.wedit && this.armed()) || (!!this.hover && this.armed()) || ((!!this.want || this.airWant) && this.armed()); }

  state() {
    const c = this.check, fl = this.setup();
    return {
      fluid: fl?.fluid ?? null, openings: (fl ? this.opens(fl) : []).map(o => ({ ...o })), fans: fl ? { covered: [...this.fanOpenings(fl).covered.keys()], lost: this.fanOpenings(fl).lost.map(f => f.name) } : null, edit: this.edit ? { ...this.edit.draft, isNew: this.edit.isNew, bad: this.edit.bad ?? null } : null,
      wedit: this.wedit ? { ...this.wedit.draft, faces: [...this.wedit.draft.faces], isNew: this.wedit.isNew, bad: this.wedit.bad ?? null } : null,
      porous: (fl?.porous ?? []).map(q => ({ ...q, fit: fitPorous(q.thick, q.p1, q.p2) })), pedit: this.pedit ? { ...this.pedit.draft, isNew: this.pedit.isNew, txt: { ...this.pedit.txt }, bad: this.pedit.bad ?? null, fit: this.pfit() } : null,
      rotors: (fl?.rotors ?? []).map(q => ({ ...q })), redit: this.redit ? { ...this.redit.draft, isNew: this.redit.isNew, txt: this.redit.txt ?? null, bad: this.redit.bad ?? null } : null,
      hover: this.hover ? { face: this.hover.face, r: this.hover.lid.r, o: this.hover.lid.o } : null, want: this.want, airWant: this.airWant, inside: this.setup()?.inside ?? null, seed: this.check?.state === "done" ? this.check.r.seed ?? null : null, checks: this.checks,
      region: !c ? null : c.state === "done" ? { state: "done", volume: c.r.volume, lidArea: c.r.lidArea, leak: c.r.leak ? Array.from(c.r.leak) : null, alone: this.aloneNames(), pockets: c.r.pockets, pocketVolume: c.r.pocketVolume, cells: c.r.n, gone: c.gone, closed: this.closed() } : { state: c.state },
      showRegion: this.showRegion, flashing: performance.now() < this.flashUntil, marks: this.marks.children.map(o => o.userData.flow as string).filter(Boolean),
      lids: (fl ? this.opens(fl) : []).map(o => { const l = this.lidShown(o); return l ? { id: o.id, o: l.o, n: l.n, r: l.r, area: l.area } : null; }),
      level: fl?.level ?? null, heat: fl?.heat ?? null, solving: this.solving, progress: this.prog, solves: this.solves, error: this.error?.text ?? null, ready: this.notReady() === "",
      time: { playing: this.playing, recording: this.recording, gifs: this.gifs, gif: this.lastGif, frames: this.timed()?.frames.length ?? 0, shownFrame: this.frameNow(), sliceF: this.plots?.sliceF ?? null },
      plot: { ...this.plot, shown: this.plotG.children.map(o => o.userData.flow as string), lost: !!this.plots?.lost, lines: this.plots?.streams?.counts.length ?? 0, parts: this.partsState(), surf: this.plots?.surface ? { kind: this.surfKind(), n: this.plots.surface.v.n, points: this.plots.surface.mesh.pos.length / 3, range: this.surfRange() } : null, slice: this.plots?.slice ? { axis: this.plots.slice.axis, at: this.plots.slice.at, n: this.plots.slice.n, vmax: this.plots.slice.vmax, pmin: this.plots.slice.pmin, pmax: this.plots.slice.pmax } : null, range: this.result?.sol?.range ?? null, box: this.result?.sol?.box ?? null },
      result: this.result?.r && this.result.study === this.host.study()?.id ? { ...this.result.r, history: this.result.r.history.length, stale: !fl || !this.isFresh(this.result, fl), threads: this.result.threads } : null,
      tunnel: fl?.type === "tunnel" && fl.tunnel ? { ...fl.tunnel, info: this.tunnelInfo(fl), zoomed: this.zoomed, result: this.result?.tun && this.result.study === this.host.study()?.id ? { ...this.result.tun.r, history: this.result.tun.r.history.length, sweep: this.result.tun.sweep ?? null, stale: this.result.key !== this.runKey(fl), threads: this.result.threads } : null } : null,
    };
  }

  /** The particle paths shown, for tests. */
  private partsState() {
    const P = this.plots, Q = P?.parts, fl = this.setup();
    if (!Q || !fl || P!.partsKey !== this.partsKey()) return null;
    const tl = particleTally(Q, fl.type === "tunnel" ? 0 : this.opens(fl).length);
    return { paths: Q.counts.length, points: Q.pts.length / 4, stokes: Q.stokes, tau: Q.tau, lost: Q.lost, vmax: Q.vmax, bounced: Array.from(Q.bounces).filter(b => b > 0).length, ...tl, end: Array.from(Q.end), fate: Array.from(Q.fate) };
  }

  /** The region is closed and holds fluid. */
  private closed(): boolean { const c = this.check; return !!c && c.state === "done" && !c.r.leak && !c.gone.length && c.r.volume > 0 && !(c.r.alone.length && c.r.lidArea.length > 1); }
  /** The openings no other opening is joined to (dead ends), by name; none while the region still leaks. */
  private aloneNames(): string[] {
    const c = this.check, fl = this.setup();
    if (!c || c.state !== "done" || !fl || c.r.leak || c.r.lidArea.length < 2) return [];
    const kept = this.opens(fl).filter(o => !c.gone.includes(o.id));
    return c.r.alone.map(i => kept[i]?.name).filter((x): x is string => !!x);
  }

  // ---------- geometry ----------

  private soupOf(tris: Float64Array, face: Int32Array, names: string[], size: number): Soup {
    const first = new Map<string, number>(), to = names.map((n, i) => { const f = first.get(n); if (f === undefined) { first.set(n, i); return i; } return f; });
    return { tris, face: Int32Array.from(face, f => to[f] ?? f), names, size };
  }

  /** The display mesh as a triangle soup: lids for the hover and the marks come from it at once, with no kernel call. */
  private display(): Soup | null {
    const m = this.host.model();
    if (!m) return null;
    const g = m.geometry;
    const fans = this.host.fans?.() ?? [], fk = JSON.stringify(fans);
    if (this.shown && this.shown.geo === g && this.shown.n === m.faces.length && this.shown.fans === fk) return this.shown.soup;
    const pos = g.getAttribute("position"), idx = g.getIndex(), nt = (idx ? idx.count : pos.count) / 3;
    const tris = new Float64Array(nt * 9), face = new Int32Array(nt).fill(-1);
    for (let k = 0; k < nt * 3; k++) { const v = idx ? idx.getX(k) : k; tris[3 * k] = pos.getX(v); tris[3 * k + 1] = pos.getY(v); tris[3 * k + 2] = pos.getZ(v); }
    m.faces.forEach((f, i) => { for (let q = f.triStart; q < f.triStart + f.triCount; q++) face[q] = i; });
    g.computeBoundingBox();
    // a toolbox fan is the opening it blows through, not a wall: its own faces are left out
    const names = this.host.faceNames(), own = withoutFans(tris, face, names, fans);
    const soup = this.soupOf(own.tris, own.face, names, g.boundingBox!.getSize(new THREE.Vector3()).length() || 1);
    this.shown = { geo: g, n: m.faces.length, fans: fk, soup };
    return soup;
  }

  private lidIn(s: Soup, faceName: string, at: readonly number[]): LidLoop | null {
    const f = s.names.indexOf(faceName);
    if (f < 0) return null;
    const l = lidAt(s.tris, s.face, f, at, s.size);
    if (!l || !faceLids(s.tris, s.face, f, s.size).flat) return l;
    // On a flat face with several holes the nearest one is this opening's only while it is where the click was:
    // within its radius of the rim. (Its hole deleted from the model must not hand the opening to a neighbour.)
    let d = Infinity;
    for (let i = 0; i < l.pts.length; i += 3) d = Math.min(d, Math.hypot(l.pts[i] - at[0], l.pts[i + 1] - at[1], l.pts[i + 2] - at[2]));
    return d <= l.r + 1e-6 * s.size ? l : null;
  }
  private lidShown(o: Pick<FlowOpening, "face" | "at">): LidLoop | null { const s = this.display(); return s ? this.lidIn(s, o.face, o.at) : null; }

  private fanMemo: { soup: Soup | null; key: string; v: FanOpenings } | null = null;
  /**
   * The openings the flow uses: the clicked ones, less any a toolbox fan of the assembly sits on, then one fan opening
   * per toolbox fan on a round hole (its library model, blowing in or out as it faces). `covered` = clicked opening id
   * → the fan that took its hole; `lost` = fans on no hole. A tunnel has no openings.
   */
  private fanOpenings(fl: FlowSetup): FanOpenings {
    const fans = fl.type === "tunnel" ? [] : this.host.fans?.() ?? [];
    if (!fans.length) return { list: fl.openings, covered: new Map(), lost: [] };
    const s = this.display(), key = JSON.stringify([fans, fl.openings.map(o => [o.id, o.face, o.at, o.type, o.out, o.value, o.flow, o.fan, o.name, o.pulse])]);
    if (this.fanMemo && this.fanMemo.soup === s && this.fanMemo.key === key) return this.fanMemo.v;
    const made: FlowOpening[] = [], lost: FanComp[] = [], covered = new Map<string, string>();
    for (const f of fans) {
      const h = s ? fanHole(s.tris, s.face, s.names, f, s.size) : null;
      if (!h) { lost.push(f); continue; }
      const o: FlowOpening = { id: `fan:${f.comp}`, name: f.name, type: "fan", face: h.face, at: h.at, value: 0, comp: f.comp, ...(h.out ? { out: true } : {}) };
      useFan(o, f.model);
      made.push(o);
      for (const x of fl.openings) {
        const l = this.lidShown(x);
        if (l && Math.hypot(l.o[0] - h.lid.o[0], l.o[1] - h.lid.o[1], l.o[2] - h.lid.o[2]) < 0.5 * h.lid.r) covered.set(x.id, f.name);
      }
    }
    const v = { list: [...fl.openings.filter(x => !covered.has(x.id)), ...made], covered, lost };
    this.fanMemo = { soup: s, key, v };
    return v;
  }
  private opens(fl: FlowSetup): FlowOpening[] { return this.fanOpenings(fl).list; }

  /** The model's box in the display mesh, mm. */
  private boxes = new WeakMap<Soup, { lo: [number, number, number]; hi: [number, number, number]; frontal: number[] }>();
  private halfShadow: { s: Soup; key: string; a: number; l?: number } | null = null;
  private boxOf(s: Soup) {
    let b = this.boxes.get(s);
    if (!b) {
      b = { lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity], frontal: [-1, -1, -1] };
      for (let i = 0; i < s.tris.length; i++) { const a = i % 3, v = s.tris[i]; if (v < b.lo[a]) b.lo[a] = v; if (v > b.hi[a]) b.hi[a] = v; }
      this.boxes.set(s, b);
    }
    return b;
  }

  /** The fine triangles the solver works on (a kernel call, kept per state of the model). */
  private async geometry() {
    const fans = this.host.fans?.() ?? [], gkey = JSON.stringify([this.shapeKey(), fans]);
    if (this.solver?.key !== gkey) {
      const size = this.host.viewer.modelSize;
      const got = await this.host.simGeo(Math.max(0.002, size * 2e-5), 0.2);
      // the toolbox fans are openings, not walls: their triangles and bodies are left out
      const own = withoutFans(got.geo.tris, got.geo.face, got.geo.names, fans);
      const geo = own.tris === got.geo.tris ? got.geo : { ...got.geo, ...own, ...triBox(own.tris) };
      const regions = got.regions?.filter(r => !fans.some(f => r.key === f.comp || r.key.startsWith(`${f.comp}#`)));
      const names = new Map(this.host.bodies().map(b => [b.key, b.name]));
      const bodies = regions && regions.length > 1 ? regions.map((r, i) => ({ name: names.get(r.key) ?? `${i + 1}`, tris: r.tris })) : undefined;
      const ext = Math.hypot(geo.hi[0] - geo.lo[0], geo.hi[1] - geo.lo[1], geo.hi[2] - geo.lo[2]) || 1;
      this.solver = { key: gkey, soup: this.soupOf(geo.tris, geo.face, geo.names, ext), lo: geo.lo, hi: geo.hi, bodies, regions: regions && regions.length > 1 ? regions.map(r => ({ key: r.key, tris: r.tris })) : undefined };
    }
    return this.solver;
  }

  /**
   * What a wind tunnel study shows before it is solved, from the display mesh: the tunnel's box (mm), the model's
   * length, the frontal area and the reference values (m², m), blockage, Reynolds and Mach numbers.
   */
  private tunnelInfo(fl: FlowSetup) {
    const tn = fl.tunnel, s = this.display();
    if (!tn || !s) return null;
    const b = this.boxOf(s), w = tn.wind.axis;
    if (!(b.hi[0] > b.lo[0])) return null;
    if (b.frontal[w] < 0) b.frontal[w] = frontalArea(s.tris, w, 768) * 1e-6;
    const sym = symmetryPlane(tn, b.lo, b.hi), cuts = !!sym && sym.at < b.hi[sym.axis], angle = tunnelAngle(tn);
    let frontal = b.frontal[w], along = (b.hi[w] - b.lo[w]) * 1e-3;
    if (angle) {
      // a wind at an angle: the shadow and the length along the wind itself
      const key = `a:${w}:${tn.wind.sign}:${tn.up.axis}:${tn.up.sign}:${angle.attack}:${angle.slip}:${sym && cuts ? `${sym.axis}:${sym.at}` : ""}`;
      if (this.halfShadow?.s !== s || this.halfShadow.key !== key) {
        const sh = windShadow(sym && cuts ? clipTris(s.tris, sym.axis, sym.at) : s.tris, { wind: tn.wind, up: tn.up, angle }, 768);
        this.halfShadow = { s, key, a: (sym && cuts ? 2 : 1) * sh.area * 1e-6, l: sh.length * 1e-3 };
      }
      const hs = this.halfShadow;
      frontal = hs.a; along = hs.l ?? along;
    } else if (sym && cuts) {
      // the shadow of the half that is solved, twice (as the solver counts it)
      const key = `${w}:${sym.axis}:${sym.at}`;
      if (this.halfShadow?.s !== s || this.halfShadow.key !== key) this.halfShadow = { s, key, a: 2 * frontalArea(clipTris(s.tris, sym.axis, sym.at), w, 768) * 1e-6 };
      frontal = this.halfShadow.a;
    }
    const tb = tunnelBox(b.lo, b.hi, { ...tn, symmetry: sym, angle });
    const wd = windAxes({ wind: tn.wind, up: tn.up, angle }).wind, bs = [0, 1, 2].map(a => (tb.hi[a] - tb.lo[a]) * 1e-3);
    const section = (Math.abs(wd[0]) * bs[1] * bs[2] + Math.abs(wd[1]) * bs[0] * bs[2] + Math.abs(wd[2]) * bs[0] * bs[1]) * (sym ? 2 : 1);
    const area = tn.area ?? frontal, length = tn.length ?? along;
    return { lo: b.lo, hi: b.hi, box: { lo: tb.lo, hi: tb.hi }, L: tb.length, sym, cuts, angle, wind: wd, frontal, area, length, blockage: section > 0 ? frontal / section : 0, re: fl.fluid.rho * tn.speed * length / fl.fluid.mu, mach: tn.speed / soundSpeed(fl.fluid) };
  }

  // ---------- hover and clicks ----------

  /** Every lid the shown model offers, with its face (made once per display mesh). */
  private lidsAll = new WeakMap<Soup, { lids: LidLoop[]; face: number[] }>();
  private allLids(s: Soup) {
    let a = this.lidsAll.get(s);
    if (!a) {
      a = { lids: [], face: [] };
      for (let f = 0; f < s.names.length; f++) for (const l of faceLids(s.tris, s.face, f, s.size).lids) { a.lids.push(l); a.face.push(f); }
      this.lidsAll.set(s, a);
    }
    return a;
  }

  /** The view ray under a screen point, in the model's coordinates, and px per mm there is found by `pxBetween`. */
  private rayAt(x: number, y: number) {
    const v = this.host.viewer, m = this.host.model();
    if (!m) return null;
    const r = v.renderer.domElement.getBoundingClientRect(), rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), v.camera);
    m.frame.updateWorldMatrix(true, false);
    const inv = new THREE.Matrix4().copy(m.frame.matrixWorld).invert();
    const o = rc.ray.origin.clone().applyMatrix4(inv), d = rc.ray.direction.clone().transformDirection(inv);
    return { o: [o.x, o.y, o.z], d: [d.x, d.y, d.z] };
  }
  private pxBetween(a: readonly number[], b: readonly number[]) {
    const v = this.host.viewer, m = this.host.model();
    if (!m) return Infinity;
    const r = v.renderer.domElement.getBoundingClientRect();
    const at = (p: readonly number[]) => { const q = new THREE.Vector3(p[0], p[1], p[2]).applyMatrix4(m.frame.matrixWorld).project(v.camera); return [(q.x + 1) / 2 * r.width, (1 - q.y) / 2 * r.height]; };
    const A = at(a), B = at(b);
    return Math.hypot(A[0] - B[0], A[1] - B[1]);
  }

  /** Why the last hover found no opening: "" (nothing there), "far" (a face with holes, clicked away from them), "curved" (a hole that opens on a curved surface). */
  private miss: "" | "far" | "curved" = "";

  /**
   * The opening under the pointer: the hole the pointer looks into (its mouth is the first the view ray passes
   * through, before anything solid); else the nearer end of the bore whose wall is under the pointer; else a hole
   * of the flat face under the pointer when the pointer is within the hole's radius, or 14 px, of its rim.
   */
  private hoverAt(x: number, y: number) {
    this.miss = "";
    if (!this.armed() || this.wedit || this.airWant) { this.setHover(null); return; }
    const s = this.display();
    if (!s) { this.setHover(null); return; }
    const hit = this.host.faceAt(x, y), name = hit ? this.host.faceNames()[hit.faceId] : undefined, f = name ? s.names.indexOf(name) : -1;
    const round4 = (p: readonly number[]) => p.map(v => Math.round(v * 1e4) / 1e4) as [number, number, number];
    const own = f >= 0 ? faceLids(s.tris, s.face, f, s.size) : null;
    const ray = this.rayAt(x, y), all = this.allLids(s), wall = !!(hit && name && own && !own.flat && own.lids.length);
    if (ray) {
      const far = hit ? Math.hypot(hit.point[0] - ray.o[0], hit.point[1] - ray.o[1], hit.point[2] - ray.o[2]) - 1e-6 * s.size : Infinity;
      const k = lidThrough(all.lids, ray.o, ray.d, far), l = k >= 0 ? all.lids[k] : null;
      // On a bore's wall seen through another, wider mouth (a port inside a housing), the wall's own end is meant.
      if (l && (!wall || own!.lids.some(q => Math.hypot(q.o[0] - l.o[0], q.o[1] - l.o[1], q.o[2] - l.o[2]) < 0.01 * Math.max(q.r, l.r)))) { this.setHover({ lid: l, face: s.names[all.face[k]], at: round4([l.pts[0], l.pts[1], l.pts[2]]) }); return; }
    }
    if (wall) { this.setHover({ lid: lidAt(s.tris, s.face, f, hit!.point, s.size)!, face: name!, at: round4(hit!.point) }); return; }
    if (hit && name && own?.flat && own.lids.length) {
      const l = lidAt(s.tris, s.face, f, hit.point, s.size)!;
      let d = Infinity, near = [0, 0, 0];
      for (let i = 0; i < l.pts.length; i += 3) { const q = Math.hypot(l.pts[i] - hit.point[0], l.pts[i + 1] - hit.point[1], l.pts[i + 2] - hit.point[2]); if (q < d) { d = q; near = [l.pts[i], l.pts[i + 1], l.pts[i + 2]]; } }
      if (d <= l.r || this.pxBetween(hit.point, near) <= 14) { this.setHover({ lid: l, face: name, at: round4(near) }); return; }
      this.miss = "far";
    } else if (hit && own?.curved.some(c => c.own || Math.hypot(c.c[0] - hit.point[0], c.c[1] - hit.point[1], c.c[2] - hit.point[2]) < 2 * c.r)) this.miss = "curved";
    this.setHover(null);
  }

  private setHover(h: FlowUi["hover"]) {
    const was = this.hover;
    if (!was && !h) return;
    if (was && h && was.face === h.face && Math.hypot(was.lid.o[0] - h.lid.o[0], was.lid.o[1] - h.lid.o[1], was.lid.o[2] - h.lid.o[2]) < 1e-9) { this.hover = h; return; }
    this.hover = h;
    const cv = this.host.viewer.renderer.domElement;
    if (h) { cv.dataset.flowLid = "1"; cv.title = t(this.edit ? "Click: the opening moves here" : "Click: make this opening an inlet or outlet"); }
    else { delete cv.dataset.flowLid; cv.title = ""; }
    this.draw();
  }

  /** The opening a lid already stands for: the same loop (centres within a hundredth of its size). */
  private openingAt(l: LidLoop): FlowOpening | null {
    const fl = this.setup();
    for (const o of fl ? this.opens(fl) : []) {
      const q = this.lidShown(o);
      if (q && Math.hypot(q.o[0] - l.o[0], q.o[1] - l.o[1], q.o[2] - l.o[2]) < 0.01 * Math.max(l.r, q.r)) return o;
    }
    return null;
  }

  click(e: PointerEvent): boolean {
    if (!this.armed()) return false;
    if (this.pedit) { this.pickPorousBody(e.clientX, e.clientY); return true; }
    if (this.redit) { this.pickRotorBody(e.clientX, e.clientY); return true; }
    if (this.wedit) { this.toggleWallFace(e.clientX, e.clientY); return true; }
    if (this.airWant) { this.pickAir(e.clientX, e.clientY); return true; }
    this.hoverAt(e.clientX, e.clientY);
    const h = this.hover, fl = this.setup();
    if (!fl) return false;
    if (!h) {
      if (this.edit || this.want) {
        toast(t(this.miss === "far" ? "Click nearer the hole: on its rim, into it, or on its wall."
          : this.miss === "curved" ? "This hole opens on a curved surface. An opening must be flat for now: click an end of the hole that lies on a flat face."
          : "Click an opening: the rim of a hole, into the hole, or its wall near the end."), "warn");
        return true;
      }
      return false;
    }
    const there = this.openingAt(h.lid);
    if (this.edit) {
      // the open opening moves to the clicked pipe end (not onto another opening)
      if (there && there.id !== this.edit.draft.id) { toast(t("That opening is {name} already.", { name: there.name }), "warn"); return true; }
      this.edit.draft.face = h.face; this.edit.draft.at = h.at;
      this.host.render(); this.draw();
      // the keyboard goes back to the value: the click took it to the view
      this.focusValue();
      return true;
    }
    if (there?.comp) { toast(t("This hole is the fan {name}'s: its model and the way it blows come from the fan in the assembly.", { name: there.name })); return true; }
    if (there) { this.open(there); return true; }
    const { id, n } = nextOpening(fl.openings), kind = defaultKind(fl.openings, this.want ?? undefined);
    const draft: FlowOpening = { id, name: "", type: "flow", face: h.face, at: h.at, value: 0 };
    setKind(draft, kind);
    if (draft.type === "vent") Object.assign(draft, DEFAULT_VENT);
    draft.name = this.nameFor(draft, n);
    this.want = null;
    this.edit = { draft, isNew: true };
    this.host.showTab();
    this.host.render(); this.draw();
    this.focusValue();
    return true;
  }

  /** FR-FHT-003: a click on the enclosure marks its air (behind the clicked wall, or in front of an inside face). */
  private pickAir(x: number, y: number) {
    const hit = this.host.faceAt(x, y), name = hit ? this.host.faceNames()[hit.faceId] : undefined, ray = this.rayAt(x, y), st = this.host.study();
    if (!hit || !name || !ray || !st?.flow) { toast(t("Click the enclosure on the model: a wall with the air behind it."), "warn"); return; }
    const r4 = (p: readonly number[]) => p.map(v => Math.round(v * 1e4) / 1e4) as [number, number, number];
    const inside = { face: name, at: r4(hit.point), n: r4(ray.d) }, sid = st.id;
    this.airWant = false;
    this.host.change(t("Air inside"), d => { const s = d.studies?.find(x => x.id === sid); if (s?.flow) s.flow.inside = inside; });
    this.host.render(); this.draw();
    this.refocus = `#sim-tree .sim-row[data-id="@air"] [data-a="airdel"]`;
    document.querySelector<HTMLElement>(this.refocus)?.focus();
  }

  private nameFor(o: FlowOpening, n: number) { return `${t(o.type === "fan" ? "Fan" : o.type === "vent" ? "Grille" : o.type === "pressure" || o.out ? "Outlet" : "Inlet")} ${n}`; }

  private open(o: FlowOpening) {
    this.edit = { draft: { ...o, at: [...o.at] as [number, number, number] }, isNew: false };
    this.want = null;
    this.host.showTab();
    this.host.render(); this.draw();
    this.focusValue();
  }

  private focusValue(k = "oval") {
    const el = document.querySelector<HTMLInputElement>(`#sim-pm input[data-k="${k}"]`);
    if (el) { el.focus(); el.select(); }
  }

  key(e: KeyboardEvent): boolean {
    // Ctrl+Z / Ctrl+Y with a panel open: the panel is not a document step yet, so it is closed and the document left as it is
    if ((e.ctrlKey || e.metaKey) && !e.altKey && /^[zy]$/i.test(e.key) && (this.redit || this.pedit || this.wedit || this.edit)) {
      if (this.redit) this.rcancel(); else if (this.pedit) this.pcancel(); else if (this.wedit) this.wcancel(); else this.cancel();
      return true;
    }
    if (this.redit) {
      if (e.key === "Escape") { this.rcancel(); return true; }
      if (e.key === "Enter") { this.rok(); return true; }
      return false;
    }
    if (this.pedit) {
      if (e.key === "Escape") { this.pcancel(); return true; }
      if (e.key === "Enter") { this.pok(); return true; }
      return false;
    }
    if (this.wedit) {
      if (e.key === "Escape") { this.wcancel(); return true; }
      if (e.key === "Enter") { this.wok(); return true; }
      return false;
    }
    if (this.edit) {
      if (e.key === "Escape") { this.cancel(); return true; }
      if (e.key === "Enter") { this.ok(); return true; }
      return false;
    }
    if (this.want && e.key === "Escape") { this.want = null; this.host.render(); return true; }
    if (this.airWant && e.key === "Escape") { this.airWant = false; this.host.render(); return true; }
    return false;
  }

  /** Enter or Esc typed in a field of the Opening panel. */
  panelKey(e: KeyboardEvent, el: HTMLInputElement | HTMLSelectElement): boolean {
    if (this.redit) {
      if (e.key === "Escape") { this.rcancel(); return true; }
      if (el instanceof HTMLInputElement && el.value !== el.defaultValue) this.rotorChange(el);
      this.rok();
      return true;
    }
    if (this.pedit) {
      if (e.key === "Escape") { this.pcancel(); return true; }
      if (el instanceof HTMLInputElement && el.value !== el.defaultValue) this.porousChange(el);
      this.pok();
      return true;
    }
    if (this.wedit) {
      if (e.key === "Escape") { this.wcancel(); return true; }
      if (el instanceof HTMLInputElement && el.value !== el.defaultValue) this.panelChange(el);
      this.wok();
      return true;
    }
    if (!this.edit) return false;
    if (e.key === "Escape") { this.cancel(); return true; }
    if (el instanceof HTMLInputElement && el.value !== el.defaultValue) this.panelChange(el);
    this.ok();
    return true;
  }

  // ---------- commands ----------

  /** A bar command of the flow analysis; false = not one of them. */
  command(c: string): boolean {
    if (c === "fluid") {
      if (!this.setup()) return true;
      this.host.showTab();
      const el = document.querySelector<HTMLSelectElement>('#sim-tree select[data-k="fluid"]');
      el?.closest(".sim-sec")?.querySelector<HTMLButtonElement>('.sim-fold[aria-expanded="false"]')?.click();
      el?.scrollIntoView({ block: "nearest" }); el?.focus();
      return true;
    }
    if (c === "region") { this.setShowRegion(!this.showRegion); return true; }
    if (c === "wallheat") { this.newWallItem(); return true; }
    if (c === "porous") { this.newPorous(); return true; }
    if (c === "rotor") { this.newRotor(); return true; }
    if (c === "air") {
      if (!this.setup() || this.tunnel()) return true;
      if (this.edit || this.wedit || this.pedit || this.redit) { toast(t("Finish the open command first.")); return true; }
      this.want = null;
      this.airWant = !this.airWant;
      this.host.render();
      return true;
    }
    if (c === "wind") {
      if (!this.tunnel()) return true;
      this.host.showTab();
      const el = document.querySelector<HTMLInputElement>('#sim-tree input[data-k="tspeed"]');
      el?.closest(".sim-sec")?.querySelector<HTMLButtonElement>('.sim-fold[aria-expanded="false"]')?.click();
      el?.scrollIntoView({ block: "nearest" }); el?.focus(); el?.select();
      return true;
    }
    if (c === "tzoom") { this.zoomTunnel(!this.zoomed); return true; }
    if (c === "solve") { void this.solve(); return true; }
    if (c === "results") { if (this.fresh()) this.setPlots(!this.plot.on); return true; }
    if (c === "stop") { if (this.solving) { this.client.cancel(); return true; } return false; }
    if ((OPENING_KINDS as readonly string[]).includes(c)) {
      if (!this.setup() || this.tunnel()) return true;
      if (this.edit || this.wedit || this.pedit || this.redit) { toast(t("Finish the open command first.")); return true; }
      this.want = this.want === c ? null : c as OpeningKind;
      this.airWant = false;
      this.host.render();
      return true;
    }
    return false;
  }

  private ok() {
    const e = this.edit, st = this.host.study();
    if (!e || !st?.flow) return;
    const d = e.draft;
    // a refused value is still in the field: it is not passed over for the value before it
    if (e.typed != null) { this.host.render(); this.focusValue(); return; }
    if (e.typed2 != null) { this.host.render(); this.focusValue("ofan"); return; }
    if (!this.lidShown(d)) { e.bad = t("Click the opening on the model first."); this.host.render(); return; }
    if (d.type === "fan") {
      if (!(d.value > 0)) { e.bad = t("Type the fan's highest pressure, above 0: the static pressure at no flow from its data sheet, for example 40 Pa."); this.host.render(); this.focusValue(); return; }
      if (!(d.flow && d.flow > 0)) { e.bad2 = t("Type the fan's free flow, above 0: the flow at no pressure from its data sheet, for example 60 m³/h."); this.host.render(); this.focusValue("ofan"); return; }
    } else if (d.type !== "pressure" && d.type !== "vent" && !(d.value > 0)) {
      e.bad = t(d.type === "flow" ? "Type a flow rate above 0, for example 2 L/min." : "Type a velocity above 0, for example 1.5 m/s.");
      this.host.render(); this.focusValue();
      return;
    }
    const sid = st.id, label = e.isNew ? t(OPENING_LABEL[kindOf(d)]) : t("Edit {name}", { name: d.name });
    delete e.bad;
    this.edit = null;
    this.host.change(label, doc => {
      const s = doc.studies?.find(x => x.id === sid);
      if (!s?.flow) return;
      const i = s.flow.openings.findIndex(x => x.id === d.id);
      if (i >= 0) s.flow.openings[i] = d; else s.flow.openings.push(d);
    });
    this.host.render(); this.draw();
    // focus goes back to the opening's row, so the keyboard carries on from it
    this.focusRow(d.id);
  }

  // ---------- porous bodies (FR-FBC-007) ----------

  /** Why the part takes no porous body: a wind tunnel, or a part of one body; "" when it can. */
  private porousOff(): string {
    if (this.tunnel()) return t("Porous bodies are for the flow through the part");
    return this.host.bodies().length < 2 ? t("Make the porous body a body of its own: the part needs two bodies or more") : "";
  }
  /** Why a solve cannot take the porous bodies yet; "" when it can. */
  private porousWhy(fl: FlowSetup): string {
    const list = fl.porous ?? [];
    if (!list.length) return "";
    const keys = new Set(this.host.bodies().map(b => b.key));
    for (const q of list) {
      if (!keys.has(q.body)) return t("{name}: its body is gone from the part. Open it and pick one.", { name: q.name });
      if ("error" in fitPorous(q.thick, q.p1, q.p2)) return t("{name}: its measured points give no resistance. Open it and check them.", { name: q.name });
    }
    if (keys.size <= new Set(list.map(q => q.body)).size) return t("Keep at least one body solid: the walls around the porous bodies");
    return "";
  }
  /** The solid's triangles less the porous bodies' (each body meshed on its own), and the porous bodies with their resistances. */
  private solidOf(fl: FlowSetup, g: NonNullable<FlowUi["solver"]>): { tris: Float64Array; parts?: Float64Array[]; porous?: { tris: Float64Array; a: number; b: number }[] } {
    const list = fl.type === "tunnel" ? [] : fl.porous ?? [];
    // several bodies (an assembly's components, a part's bodies): each is asked on its own whether it holds a point
    const parts = g.regions && g.regions.length > 1 ? g.regions.map(r => r.tris) : undefined;
    if (!list.length || !g.regions) return { tris: g.soup.tris, ...(parts ? { parts } : {}) };
    const by = new Map(list.map(q => [q.body, q])), porous: { tris: Float64Array; a: number; b: number }[] = [], solid: Float64Array[] = [];
    for (const q of list) if (!g.regions.some(r => r.key === q.body)) throw new Error("E-FL-POROUS");
    for (const r of g.regions) {
      const q = by.get(r.key), fit = q ? fitPorous(q.thick, q.p1, q.p2) : null;
      if (q && fit && !("error" in fit)) porous.push({ tris: r.tris, a: fit.a, b: fit.b }); else solid.push(r.tris);
    }
    const tris = new Float64Array(solid.reduce((n, x) => n + x.length, 0));
    let o = 0;
    for (const x of solid) { tris.set(x, o); o += x.length; }
    return porous.length ? { tris, porous, ...(solid.length > 1 ? { parts: solid } : {}) } : { tris: g.soup.tris, ...(parts ? { parts } : {}) };
  }

  /** Boxes (mm) of the components that make heat in the thermal studies tied to this flow (`FlowRunInput.heated`). */
  private heatedBoxes(id: string, g: NonNullable<FlowUi["solver"]>) {
    const ids = new Set(this.host.heated?.(id) ?? []), out: { lo: number[]; hi: number[] }[] = [];
    if (!ids.size || !g.regions) return out;
    const by = new Map<string, { lo: number[]; hi: number[] }>();
    for (const r of g.regions) {
      const c = compOf(r.key);
      if (!ids.has(c) && !ids.has(r.key)) continue;
      let b = by.get(c);
      if (!b) by.set(c, b = { lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] });
      for (let i = 0; i < r.tris.length; i++) { const a = i % 3, v = r.tris[i]; if (v < b.lo[a]) b.lo[a] = v; if (v > b.hi[a]) b.hi[a] = v; }
    }
    for (const b of by.values()) if (b.hi[0] >= b.lo[0]) out.push(b);
    return out;
  }

  private bodyName(key: string) { return this.host.bodies().find(b => b.key === key)?.name ?? key; }

  private newPorous() {
    const fl = this.setup();
    if (!fl || this.tunnel()) return;
    const off = this.porousOff();
    if (off) { toast(off, "warn"); return; }
    if (this.edit || this.wedit || this.pedit || this.redit) { toast(t("Finish the open command first.")); return; }
    const list = fl.porous ?? [], { id, n } = nextPorous(list), taken = new Set(list.map(q => q.body));
    const body = this.host.bodies().find(b => !taken.has(b.key))?.key ?? this.host.bodies()[0].key;
    this.want = null; this.airWant = false;
    this.pedit = { draft: { id, name: `${t("Porous body")} ${n}`, body, thick: 10, p1: [1, 1000] }, isNew: true, txt: {} };
    this.host.showTab();
    this.host.render(); this.draw();
    void this.geometry().then(() => this.draw()).catch(() => {});
    this.focusValue("pbody");
  }

  private openPorous(q: FlowPorous) {
    if (this.edit || this.wedit || this.pedit || this.redit) { toast(t("Finish the open command first.")); return; }
    this.pedit = { draft: { ...q, p1: [...q.p1], ...(q.p2 ? { p2: [...q.p2] as [number, number] } : {}) }, isNew: false, txt: {} };
    this.want = null;
    this.host.showTab();
    this.host.render(); this.draw();
    void this.geometry().then(() => this.draw()).catch(() => {});
    this.focusValue("pv1");
  }

  /** A click on the model while the porous panel is open: the body under the pointer becomes the porous one. */
  private pickPorousBody(x: number, y: number) {
    const e = this.pedit, hit = this.host.faceAt(x, y), rs = this.solver?.regions;
    if (!e) return;
    if (!hit || !rs) { toast(t("Click a body of the part, or pick it in the panel."), "warn"); return; }
    const [px, py, pz] = hit.point;
    let best = "", bd = Infinity;
    for (const r of rs) for (let i = 0; i < r.tris.length; i += 9) {
      const T = r.tris, cx = (T[i] + T[i + 3] + T[i + 6]) / 3 - px, cy = (T[i + 1] + T[i + 4] + T[i + 7]) / 3 - py, cz = (T[i + 2] + T[i + 5] + T[i + 8]) / 3 - pz, d = cx * cx + cy * cy + cz * cz;
      if (d < bd) { bd = d; best = r.key; }
    }
    if (best) e.draft.body = best;
    this.host.render(); this.draw();
  }

  /** The panel's fields as numbers: the typed text where there is some, else the draft's value. */
  private pvals() {
    const e = this.pedit!, d = e.draft, num0 = (k: string, v: number | undefined, f: (s: string) => number | null) => k in e.txt ? (e.txt[k].trim() === "" ? undefined : f(e.txt[k]) ?? NaN) : v;
    return { thick: num0("pthick", d.thick, x => { const v = Number(x.replace(",", ".").replace(/\s*mm$/i, "")); return Number.isFinite(v) ? v : null; }), v1: num0("pv1", d.p1[0], parseSpeed), d1: num0("pd1", d.p1[1], parseDrop), v2: num0("pv2", d.p2?.[0], parseSpeed), d2: num0("pd2", d.p2?.[1], parseDrop) };
  }
  /** The resistance the panel's points give, or why none. */
  private pfit() {
    if (!this.pedit) return null;
    const v = this.pvals(), two = v.v2 !== undefined || v.d2 !== undefined;
    return fitPorous(v.thick ?? NaN, [v.v1 ?? NaN, v.d1 ?? NaN], two ? [v.v2 ?? NaN, v.d2 ?? NaN] : undefined);
  }

  private pok() {
    const e = this.pedit, st = this.host.study();
    if (!e || !st?.flow) return;
    const v = this.pvals(), fit = this.pfit()!;
    if ("error" in fit) {
      const k = fit.field === "thick" ? "pthick" : fit.field === "p1" ? (v.v1 && v.v1 > 0 ? "pd1" : "pv1") : (v.v2 && v.v2 > 0 ? "pd2" : "pv2");
      e.bad = { k, msg: t(fit.error) };
      this.host.render(); this.focusValue(k);
      return;
    }
    const d: FlowPorous = { ...e.draft, thick: v.thick!, p1: [v.v1!, v.d1!] };
    if (v.v2 !== undefined) d.p2 = [v.v2, v.d2!]; else delete d.p2;
    const sid = st.id, label = e.isNew ? t("Porous body") : t("Edit {name}", { name: d.name });
    this.pedit = null;
    this.host.change(label, doc => {
      const s = doc.studies?.find(x => x.id === sid);
      if (!s?.flow) return;
      const list = s.flow.porous ?? (s.flow.porous = []), i = list.findIndex(x => x.id === d.id);
      if (i >= 0) list[i] = d; else list.push(d);
    });
    this.host.render(); this.draw();
    this.focusRow(d.id);
  }

  private pcancel() {
    const e = this.pedit;
    this.pedit = null; this.host.render(); this.draw();
    if (e && !e.isNew) this.focusRow(e.draft.id);
  }

  /** The porous body panel (`#sim-pm`). */
  private renderPorousPanel(pm: HTMLElement) {
    const e = this.pedit!, d = e.draft, fit = this.pfit()!, bodies = this.host.bodies();
    const shown = (k: string, v: number | undefined) => k in e.txt ? e.txt[k] : v === undefined ? "" : num(v, 6);
    const field = (k: string, label: string, v: number | undefined, unit: string, opt = false) => {
      const bad = e.bad?.k === k;
      return `<label class="pm-field"><span>${esc(label)}</span><span class="pm-in"><input type="text" inputmode="decimal" data-k="${k}" value="${esc(shown(k, v))}" spellcheck="false" translate="no"${opt ? ` placeholder="${esc(t("optional"))}"` : ""}${bad ? ` aria-invalid="true" aria-describedby="sim-${k}-err"` : ""} /><span class="muted" translate="no">${unit}</span></span></label>`
        + (bad ? `<p class="sim-prob" id="sim-${k}-err" data-v="pbad" role="alert">${esc(e.bad!.msg)}</p>` : "");
    };
    const fitText = "error" in fit ? "" : fit.b > 0 ? t("Δp/L = {a}·v + {b}·v²", { a: num(fit.a, 4), b: num(fit.b, 4) }) : t("Δp/L = {a}·v (Darcy)", { a: num(fit.a, 4) });
    pm.innerHTML = `<div class="pm-head pm-top"><h3>${esc(t("Porous body"))}</h3><span class="pm-okc"><button class="pm-ok" data-k="ok" title="${esc(t("OK (Enter)"))}" aria-label="${esc(t("OK (Enter)"))}">✓</button><button class="pm-cancel" data-k="cancel" title="${esc(t("Cancel (Esc)"))}" aria-label="${esc(t("Cancel (Esc)"))}">✕</button></span></div>`
      + `<label class="pm-field"><span>${esc(t("Name"))}</span><input type="text" data-k="pname" value="${esc(d.name)}" spellcheck="false" translate="no" /></label>`
      + `<label class="pm-field"><span>${esc(t("Body"))}</span><select data-k="pbody" aria-describedby="sim-pbody-help">${bodies.map(b => `<option value="${esc(b.key)}"${b.key === d.body ? " selected" : ""} translate="no">${esc(b.name)}</option>`).join("")}</select></label>`
      + `<p class="sim-note muted" id="sim-pbody-help">${esc(t("Or click the body on the model. The fluid flows through it; the other bodies stay walls."))}</p>`
      + `<fieldset class="pm-group"><legend>${esc(t("Measured pressure drop"))}</legend>`
      + field("pthick", t("Sample thickness"), d.thick, "mm")
      + `<p class="sim-note muted">${esc(t("Along the flow, as in the data sheet or your test: the drops below are across this much of the material."))}</p>`
      + field("pv1", t("Speed 1"), d.p1[0], "m/s") + field("pd1", t("Drop 1"), d.p1[1], "Pa")
      + field("pv2", t("Speed 2"), d.p2?.[0], "m/s", true) + field("pd2", t("Drop 2"), d.p2?.[1], "Pa", true)
      + `<p class="sim-note muted">${esc(t("Speed = the flow's speed in front of the material. One point: the drop grows with the speed (Darcy). Two points: also with its square (Forchheimer)."))}</p>`
      + (fitText ? `<p class="sim-note" data-v="pfit" translate="no">${esc(fitText)}</p>` : "")
      + `</fieldset>`;
  }

  private porousChange(el: HTMLInputElement | HTMLSelectElement) {
    const e = this.pedit!, d = e.draft, k = el.dataset.k ?? "";
    if (k === "pname") d.name = el.value.trim() || d.name;
    else if (k === "pbody") d.body = el.value;
    else if (["pthick", "pv1", "pd1", "pv2", "pd2"].includes(k)) {
      const txt = el.value, f = k === "pthick" ? (x: string) => { const v = Number(x.replace(",", ".").replace(/\s*mm$/i, "")); return x.trim() && Number.isFinite(v) ? v : null; } : k[1] === "v" ? parseSpeed : parseDrop;
      e.txt[k] = txt;
      const v = txt.trim() === "" ? (k === "pv2" || k === "pd2" ? 0 : null) : f(txt);
      if (v === null) e.bad = { k, msg: t(k === "pthick" ? "Not a thickness. Type a number in mm, for example 10." : k[1] === "v" ? "Not a speed. Type a number in m/s, for example 0.5." : "Not a pressure drop. Type a number in Pa, for example 120.") };
      else if (e.bad?.k === k || e.bad) delete e.bad;
    }
    this.host.render(); this.draw();
    if (!document.activeElement || document.activeElement === document.body) document.querySelector<HTMLElement>(`#sim-pm [data-k="${k}"]`)?.focus();
  }

  /** The porous bodies drawn see-through over the model (they may sit inside a pipe). */
  private drawPorous(fl: FlowSetup) {
    const rs = this.solver?.regions;
    if (!rs) return;
    const items = (fl.porous ?? []).filter(q => q.id !== this.pedit?.draft.id).map(q => ({ q, hot: false }));
    if (this.pedit) items.push({ q: this.pedit.draft, hot: true });
    for (const { q, hot } of items) {
      const r = rs.find(x => x.key === q.body);
      if (!r) continue;
      const m = new THREE.Mesh(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(Float32Array.from(r.tris), 3)), new THREE.MeshBasicMaterial({ color: hot ? POROUS_HOT : POROUS_COLOR, transparent: true, opacity: hot ? 0.45 : 0.28, side: THREE.DoubleSide, depthWrite: false, depthTest: false }));
      m.renderOrder = 2894; m.userData.flow = `porous:${q.id}`; m.raycast = () => {};
      this.marks.add(m);
    }
  }

  /** The Porous section of the Study tab: rows with add, edit and delete (shown when the part can take one). */
  private porousHtml(fl: FlowSetup, busy: string): string {
    const list = fl.porous ?? [];
    if (!list.length && this.porousOff()) return "";
    const keys = new Set(this.host.bodies().map(b => b.key));
    const rows = list.map(q => {
      const gone = !keys.has(q.body), fit = fitPorous(q.thick, q.p1, q.p2), pts = [q.p1, q.p2].filter((x): x is [number, number] => !!x);
      const meta = [this.bodyName(q.body), pts.map(p => t("{d} Pa at {v} m/s", { d: num(p[1], 4), v: num(p[0], 4) })).join(", "), t("across {l} mm", { l: num(q.thick, 4) })].join(" · ");
      return `<li class="sim-row${gone || "error" in fit ? " bad" : ""}${this.pedit?.draft.id === q.id ? " cur" : ""}" data-id="${esc(q.id)}">`
        + `<button class="sim-name" data-a="pedit" translate="no" title="${esc(t("Edit {name}", { name: q.name }))}" aria-label="${esc(t("Edit {name}", { name: q.name }))}"><i class="sim-dot porous" aria-hidden="true"></i><span>${esc(q.name)}</span></button>`
        + `<span class="sim-meta" translate="no">${esc(meta)}</span>`
        + `<button class="sim-ib" data-a="pdel" title="${esc(t("Delete {name}", { name: q.name }))}" aria-label="${esc(t("Delete {name}", { name: q.name }))}"${busy}>×</button>`
        + (gone ? `<p class="sim-prob">${esc(t("Its body is gone from the part."))} <button class="sim-link" data-a="pedit">${esc(t("Pick again"))}</button></p>` : "")
        + `</li>`;
    }).join("");
    return `<div class="sim-sec sim-porous"><h4>${esc(t("Porous bodies"))}</h4>${rows ? `<ul class="sim-list">${rows}</ul>` : `<p class="sim-none muted">${esc(t("None. A filter, foam or packed bed the fluid flows through: a body of the part."))}</p>`}`
      + `<button class="sim-link" data-a="padd"${busy}>${esc(t("Add a porous body…"))}</button></div>`;
  }

  // ---------- rotating bodies (FR-FBC-020/021) ----------

  /** Why the part takes no rotating body: a wind tunnel, or a part of one body; "" when it can. */
  private rotorOff(): string {
    if (this.tunnel()) return t("Rotating bodies are for the flow through the part");
    return this.host.bodies().length < 2 ? t("Make the turning part a body of its own: the part needs two bodies or more") : "";
  }
  /** Why a solve cannot take the rotating bodies yet; "" when it can. */
  private rotorWhy(fl: FlowSetup): string {
    const list = fl.rotors ?? [];
    if (!list.length) return "";
    const keys = new Set(this.host.bodies().map(b => b.key)), porous = new Set((fl.porous ?? []).map(q => q.body)), seen = new Set<string>();
    for (const q of list) {
      if (!keys.has(q.body)) return t("{name}: its body is gone from the part. Open it and pick one.", { name: q.name });
      if (porous.has(q.body)) return t("{name}: its body is also a porous body. A body either turns or lets the fluid through.", { name: q.name });
      if (seen.has(q.body)) return t("{name}: another rotating body turns the same body", { name: q.name });
      seen.add(q.body);
      const o = this.openingOn(fl, q.body);
      if (o) return t("{name}: the opening {opening} is on the turning body. Put openings on bodies that stand still.", { name: q.name, opening: o });
    }
    return "";
  }
  /** The name of an opening whose lid lies on this body (nearest body to the lid's point), "" when none or not known yet. */
  private openingOn(fl: FlowSetup, body: string): string {
    const rs = this.solver?.regions;
    if (!rs || rs.length < 2) return "";
    for (const o of this.opens(fl)) {
      if (!o.at) continue;
      const [px, py, pz] = o.at;
      let best = "", bd = Infinity;
      for (const r of rs) for (let i = 0; i < r.tris.length; i += 9) {
        const T = r.tris, cx = (T[i] + T[i + 3] + T[i + 6]) / 3 - px, cy = (T[i + 1] + T[i + 4] + T[i + 7]) / 3 - py, cz = (T[i + 2] + T[i + 5] + T[i + 8]) / 3 - pz, d = cx * cx + cy * cy + cz * cz;
        if (d < bd) { bd = d; best = r.key; }
      }
      if (best === body) return o.name;
    }
    return "";
  }
  /** The rotating bodies for the solve: each body's triangles (they stay in the walls too), the axis through the middle of its box. */
  private rotorsOf(fl: FlowSetup, g: NonNullable<FlowUi["solver"]>) {
    const list = fl.type === "tunnel" ? [] : fl.rotors ?? [];
    if (!list.length) return undefined;
    return list.map(q => {
      const r = g.regions?.find(x => x.key === q.body);
      if (!r) throw new Error("E-FL-ROTOR");
      const { lo, hi } = triBox(r.tris);
      return { tris: r.tris, ...rotorLine(q, lo, hi), rpm: q.rpm };
    });
  }

  private newRotor() {
    const fl = this.setup();
    if (!fl || this.tunnel()) return;
    const off = this.rotorOff();
    if (off) { toast(off, "warn"); return; }
    if (this.edit || this.wedit || this.pedit || this.redit) { toast(t("Finish the open command first.")); return; }
    const list = fl.rotors ?? [], { id, n } = nextRotor(list), taken = new Set([...list.map(q => q.body), ...(fl.porous ?? []).map(q => q.body)]);
    const body = this.smallestBody(taken) ?? this.host.bodies().find(b => !taken.has(b.key))?.key ?? this.host.bodies()[0].key;
    this.want = null; this.airWant = false;
    const draft: FlowRotor = { id, name: `${t("Rotating body")} ${n}`, body, axis: 2, rpm: 1000 };
    this.redit = { draft, isNew: true };
    this.host.showTab();
    this.host.render(); this.draw();
    // the turning part usually sits inside the others: start on the smallest free body once the bodies are known
    void this.geometry().then(() => {
      const small = this.smallestBody(taken);
      if (this.redit?.draft === draft && draft.body === body && small && small !== body) { draft.body = small; this.host.render(); }
      this.draw();
    }).catch(() => {});
    this.focusValue("rbody");
  }

  /** The free body with the smallest box, from the solver's regions (null before they are known). */
  private smallestBody(taken: Set<string>): string | null {
    let best: string | null = null, bv = Infinity;
    for (const r of this.solver?.regions ?? []) {
      if (taken.has(r.key) || !r.tris.length) continue;
      const { lo, hi } = triBox(r.tris), v = (hi[0] - lo[0]) * (hi[1] - lo[1]) * (hi[2] - lo[2]);
      if (v < bv) { bv = v; best = r.key; }
    }
    return best;
  }

  private openRotor(q: FlowRotor) {
    if (this.edit || this.wedit || this.pedit || this.redit) { toast(t("Finish the open command first.")); return; }
    this.redit = { draft: { ...q }, isNew: false };
    this.want = null;
    this.host.showTab();
    this.host.render(); this.draw();
    void this.geometry().then(() => this.draw()).catch(() => {});
    this.focusValue("rrpm");
  }

  /** A click on the model while the rotating body panel is open: the body under the pointer turns. */
  private pickRotorBody(x: number, y: number) {
    const e = this.redit, hit = this.host.faceAt(x, y), rs = this.solver?.regions;
    if (!e) return;
    if (!hit || !rs) { toast(t("Click a body of the part, or pick it in the panel."), "warn"); return; }
    const [px, py, pz] = hit.point;
    let best = "", bd = Infinity;
    for (const r of rs) for (let i = 0; i < r.tris.length; i += 9) {
      const T = r.tris, cx = (T[i] + T[i + 3] + T[i + 6]) / 3 - px, cy = (T[i + 1] + T[i + 4] + T[i + 7]) / 3 - py, cz = (T[i + 2] + T[i + 5] + T[i + 8]) / 3 - pz, d = cx * cx + cy * cy + cz * cz;
      if (d < bd) { bd = d; best = r.key; }
    }
    if (best) { if (e.draft.body !== best) delete e.draft.line; e.draft.body = best; }
    // Its hub, bore or rim says the axis; one along X, Y or Z through the middle stays that.
    const ax = faceAxis(this.host.model()?.faces[hit.faceId]), r = rs.find(x => x.key === e.draft.body);
    if (ax && r) {
      const u = [...ax.d] as [number, number, number], k = [0, 1, 2].reduce((a, i) => (Math.abs(u[i]) > Math.abs(u[a]) ? i : a), 0) as 0 | 1 | 2, { lo, hi } = triBox(r.tris);
      if (u[k] < 0) for (let i = 0; i < 3; i++) u[i] = -u[i];
      e.draft.axis = k;
      e.draft.line = { o: [...ax.o] as [number, number, number], d: u };
      const l = rotorLine(e.draft, lo, hi), size = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
      if (u[k] > 1 - 1e-9 && [0, 1, 2].every(i => Math.abs(l.o[i] - (lo[i] + hi[i]) / 2) < 1e-4 * size)) delete e.draft.line;
    }
    this.host.render(); this.draw();
  }

  private rok() {
    const e = this.redit, st = this.host.study();
    if (!e || !st?.flow) return;
    if (e.txt !== undefined) {
      const v = parseRpm(e.txt);
      if (v === null) { e.bad = t("Not a turning speed. Type a number in rpm other than 0, for example 1500 or −1500."); this.host.render(); this.focusValue("rrpm"); return; }
      e.draft.rpm = v;
    }
    const d: FlowRotor = { ...e.draft }, sid = st.id, label = e.isNew ? t("Rotating body") : t("Edit {name}", { name: d.name });
    this.redit = null;
    this.host.change(label, doc => {
      const s = doc.studies?.find(x => x.id === sid);
      if (!s?.flow) return;
      const list = s.flow.rotors ?? (s.flow.rotors = []), i = list.findIndex(x => x.id === d.id);
      if (i >= 0) list[i] = d; else list.push(d);
    });
    this.host.render(); this.draw();
    this.focusRow(d.id);
  }

  private rcancel() {
    const e = this.redit;
    this.redit = null; this.host.render(); this.draw();
    if (e && !e.isNew) this.focusRow(e.draft.id);
  }

  /** The rotating body panel (`#sim-pm`). */
  private renderRotorPanel(pm: HTMLElement) {
    const e = this.redit!, d = e.draft, bodies = this.host.bodies(), bad = !!e.bad;
    pm.innerHTML = `<div class="pm-head pm-top"><h3>${esc(t("Rotating body"))}</h3><span class="pm-okc"><button class="pm-ok" data-k="ok" title="${esc(t("OK (Enter)"))}" aria-label="${esc(t("OK (Enter)"))}">✓</button><button class="pm-cancel" data-k="cancel" title="${esc(t("Cancel (Esc)"))}" aria-label="${esc(t("Cancel (Esc)"))}">✕</button></span></div>`
      + `<label class="pm-field"><span>${esc(t("Name"))}</span><input type="text" data-k="rname" value="${esc(d.name)}" spellcheck="false" translate="no" /></label>`
      + `<label class="pm-field"><span>${esc(t("Body"))}</span><select data-k="rbody" aria-describedby="sim-rbody-help">${bodies.map(b => `<option value="${esc(b.key)}"${b.key === d.body ? " selected" : ""} translate="no">${esc(b.name)}</option>`).join("")}</select></label>`
      + `<p class="sim-note muted" id="sim-rbody-help">${esc(t("Or click the body on the model: the fan wheel, impeller or stirrer. The other bodies stand still."))}</p>`
      + `<label class="pm-field"><span>${esc(t("Axis"))}</span><select data-k="raxis" aria-describedby="sim-raxis-help">${[0, 1, 2].map(a => `<option value="${a}"${a === d.axis ? " selected" : ""} translate="no">${"XYZ"[a]}</option>`).join("").replaceAll(" selected", d.line ? "" : " selected")}${d.line ? `<option value="line" selected>${esc(t("Picked round face"))}</option>` : ""}</select></label>`
      + `<p class="sim-note muted" id="sim-raxis-help">${esc(t("Click a round face of the body (its hub, bore or rim) to turn about its axis. X, Y and Z run through the middle of the body's box."))}</p>`
      + `<label class="pm-field"><span>${esc(t("Speed"))}</span><span class="pm-in"><input type="text" inputmode="decimal" data-k="rrpm" value="${esc(e.txt ?? num(d.rpm, 6))}" spellcheck="false" translate="no" aria-describedby="${bad ? "sim-rrpm-err " : ""}sim-rrpm-help"${bad ? ` aria-invalid="true"` : ""} /><span class="muted" translate="no">${esc(t("rpm"))}</span></span></label>`
      + (bad ? `<p class="sim-prob" id="sim-rrpm-err" data-v="rbad" role="alert">${esc(e.bad!)}</p>` : "")
      + `<p class="sim-note muted" id="sim-rrpm-help">${esc(t("Turns per minute, anticlockwise seen from the + end of the axis; a minus speed turns it the other way. Also rad/s or Hz."))}</p>`;
  }

  private rotorChange(el: HTMLInputElement | HTMLSelectElement) {
    const e = this.redit!, d = e.draft, k = el.dataset.k ?? "";
    if (k === "rname") d.name = el.value.trim() || d.name;
    else if (k === "rbody") { d.body = el.value; delete d.line; }
    else if (k === "raxis") { if (el.value !== "line") { d.axis = Number(el.value) as 0 | 1 | 2; delete d.line; } }
    else if (k === "rrpm") {
      e.txt = el.value;
      const v = parseRpm(el.value);
      if (v === null) e.bad = t("Not a turning speed. Type a number in rpm other than 0, for example 1500 or −1500.");
      else { delete e.bad; d.rpm = v; }
    }
    this.host.render(); this.draw();
    if (!document.activeElement || document.activeElement === document.body) document.querySelector<HTMLElement>(`#sim-pm [data-k="${k}"]`)?.focus();
  }

  /** The rotating bodies drawn see-through over the model, each with its axis. */
  private drawRotors(fl: FlowSetup) {
    const rs = this.solver?.regions;
    if (!rs) return;
    const items = (fl.rotors ?? []).filter(q => q.id !== this.redit?.draft.id).map(q => ({ q, hot: false }));
    if (this.redit) items.push({ q: this.redit.draft, hot: true });
    for (const { q, hot } of items) {
      const r = rs.find(x => x.key === q.body);
      if (!r) continue;
      const color = hot ? ROTOR_HOT : ROTOR_COLOR;
      const m = new THREE.Mesh(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(Float32Array.from(r.tris), 3)), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: hot ? 0.45 : 0.28, side: THREE.DoubleSide, depthWrite: false, depthTest: false }));
      m.renderOrder = 2894; m.userData.flow = `rotor:${q.id}`; m.raycast = () => {};
      this.marks.add(m);
      // the axis, a little longer than the body along it
      const { lo, hi } = triBox(r.tris), l = rotorLine(q, lo, hi), half = 0.75 * (hi[q.axis] - lo[q.axis]) + 0.1 * Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
      const a = l.o.map((v, k) => v - half * l.d[k]), b = l.o.map((v, k) => v + half * l.d[k]);
      const line = new THREE.Line(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([...a, ...b], 3)), new THREE.LineDashedMaterial({ color, dashSize: half / 8, gapSize: half / 16, depthTest: false, transparent: true }));
      line.computeLineDistances(); line.renderOrder = 2903; line.userData.flow = `raxis:${q.id}`; line.raycast = () => {};
      this.marks.add(line);
    }
  }

  /** The Rotating bodies section of the Study tab (shown when the part can take one). */
  private rotorsHtml(fl: FlowSetup, busy: string): string {
    const list = fl.rotors ?? [];
    if (!list.length && this.rotorOff()) return "";
    const keys = new Set(this.host.bodies().map(b => b.key));
    const rows = list.map(q => {
      const gone = !keys.has(q.body), meta = [this.bodyName(q.body), t("{n} rpm about {a}", { n: num(q.rpm, 5), a: q.line ? t("a picked axis") : "XYZ"[q.axis] })].join(" · ");
      return `<li class="sim-row${gone ? " bad" : ""}${this.redit?.draft.id === q.id ? " cur" : ""}" data-id="${esc(q.id)}">`
        + `<button class="sim-name" data-a="redit" translate="no" title="${esc(t("Edit {name}", { name: q.name }))}" aria-label="${esc(t("Edit {name}", { name: q.name }))}"><i class="sim-dot rotor" aria-hidden="true"></i><span>${esc(q.name)}</span></button>`
        + `<span class="sim-meta" translate="no">${esc(meta)}</span>`
        + `<button class="sim-ib" data-a="rdel" title="${esc(t("Delete {name}", { name: q.name }))}" aria-label="${esc(t("Delete {name}", { name: q.name }))}"${busy}>×</button>`
        + (gone ? `<p class="sim-prob">${esc(t("Its body is gone from the part."))} <button class="sim-link" data-a="redit">${esc(t("Pick again"))}</button></p>` : "")
        + `</li>`;
    }).join("");
    return `<div class="sim-sec sim-rotors"><h4>${esc(t("Rotating bodies"))}</h4>${rows ? `<ul class="sim-list">${rows}</ul>` : `<p class="sim-none muted">${esc(t("None. A fan wheel, impeller or stirrer that turns in the fluid: a body of the part."))}</p>`}`
      + `<button class="sim-link" data-a="radd"${busy}>${esc(t("Add a rotating body…"))}</button></div>`;
  }

  // ---------- walls of their own (FR-FBC-022) ----------

  private newWallItem() {
    const fl = this.setup();
    if (!fl || this.tunnel()) return;
    if (this.edit || this.wedit || this.pedit || this.redit) { toast(t("Finish the open command first.")); return; }
    const items = fl.heat?.items ?? [], { id, n } = nextWallItem(items);
    this.want = null;
    this.wedit = { draft: { id, name: `${t("Wall heat")} ${n}`, faces: [], kind: "temp", value: WALL_HEAT_DEFAULT.temp }, isNew: true };
    this.host.showTab();
    this.host.render(); this.draw();
  }

  private openWallItem(w: FlowWallItem) {
    if (this.edit || this.wedit || this.pedit || this.redit) { toast(t("Finish the open command first.")); return; }
    this.wedit = { draft: { ...w, faces: [...w.faces] }, isNew: false };
    this.want = null;
    this.host.showTab();
    this.host.render(); this.draw();
    this.focusValue("wval");
  }

  /** A click on the model while the wall heat panel is open: the face under the pointer joins it, or leaves it. */
  private toggleWallFace(x: number, y: number) {
    const e = this.wedit;
    if (!e) return;
    const hit = this.host.faceAt(x, y), name = hit ? this.host.faceNames()[hit.faceId] : undefined;
    if (!name) { toast(t("Click a face of the model."), "warn"); return; }
    const other = (this.setup()?.heat?.items ?? []).find(w => w.id !== e.draft.id && w.faces.includes(name));
    if (other) { toast(t("That face is in {name} already.", { name: other.name }), "warn"); return; }
    const i = e.draft.faces.indexOf(name);
    if (i >= 0) e.draft.faces.splice(i, 1); else e.draft.faces.push(name);
    if (e.draft.faces.length && e.bad === t("Click at least one face on the model.")) delete e.bad;
    this.host.render(); this.draw();
  }

  private wok() {
    const e = this.wedit, st = this.host.study();
    if (!e || !st?.flow) return;
    const d = e.draft;
    if (e.typed != null) { this.host.render(); this.focusValue("wval"); return; }
    if (!d.faces.length) { e.bad = t("Click at least one face on the model."); this.host.render(); return; }
    if ((d.kind === "power" || d.kind === "flux") && !(d.value > 0)) { e.bad = t(d.kind === "power" ? "Type a heat above 0, for example 5 W." : "Type a heat per area above 0, for example 500 W/m²."); this.host.render(); this.focusValue("wval"); return; }
    const sid = st.id, label = e.isNew ? t("Wall heat") : t("Edit {name}", { name: d.name });
    this.wedit = null;
    this.host.change(label, doc => {
      const s = doc.studies?.find(x => x.id === sid);
      if (!s?.flow) return;
      const h = s.flow.heat ?? (s.flow.heat = { ...DEFAULT_HEAT, walls: "none", value: 0 });
      h.on = true;
      const list = h.items ?? (h.items = []), i = list.findIndex(x => x.id === d.id);
      if (i >= 0) list[i] = d; else list.push(d);
    });
    if (this.plot.kind !== "t") this.plot.kind = "t";
    this.host.render(); this.draw();
    this.focusRow(d.id);
  }

  private wcancel() {
    const e = this.wedit;
    this.wedit = null; this.host.render(); this.draw();
    if (e && !e.isNew) this.focusRow(e.draft.id);
  }

  private wallUnit(k: WallItemKind) { return k === "temp" ? "°C" : k === "power" ? "W" : k === "flux" ? "W/m²" : ""; }
  private wallText(w: FlowWallItem) {
    const n = t(w.faces.length === 1 ? "{n} face" : "{n} faces", { n: w.faces.length });
    return w.kind === "none" ? `${n}, ${t("insulated")}` : `${n}, ${num(w.value, 4)} ${this.wallUnit(w.kind)}`;
  }

  /** The wall heat panel (`#sim-pm`). */
  private renderWallPanel(pm: HTMLElement) {
    const e = this.wedit!, d = e.draft, shown = e.typed ?? num(d.value, 6);
    const kopt = (k: WallItemKind, label: string) => `<option value="${k}"${d.kind === k ? " selected" : ""}>${esc(t(label))}</option>`;
    const help = d.kind === "temp" ? t("The faces stay at this temperature; the fluid takes heat from them or gives it.") : d.kind === "power" ? t("This heat in all goes into the fluid through these faces, shared by area.") : d.kind === "flux" ? t("Each square metre of these faces gives the fluid this heat.") : t("No heat crosses these faces.");
    const faces = d.faces.length ? `<ul class="sim-faces-list" translate="no">${d.faces.map(f => `<li>${esc(f)}</li>`).join("")}</ul>` : "";
    pm.innerHTML = `<div class="pm-head pm-top"><h3>${esc(t("Wall heat"))}</h3><span class="pm-okc"><button class="pm-ok" data-k="ok" title="${esc(t("OK (Enter)"))}" aria-label="${esc(t("OK (Enter)"))}">✓</button><button class="pm-cancel" data-k="cancel" title="${esc(t("Cancel (Esc)"))}" aria-label="${esc(t("Cancel (Esc)"))}">✕</button></span></div>`
      + `<label class="pm-field"><span>${esc(t("Name"))}</span><input type="text" data-k="wname" value="${esc(d.name)}" spellcheck="false" translate="no" /></label>`
      + `<fieldset class="pm-group"><legend>${esc(t("Faces"))}</legend><div class="pm-box focus sim-faces" data-v="wfaces" role="status" tabindex="0">${esc(d.faces.length ? t(d.faces.length === 1 ? "{n} face" : "{n} faces", { n: d.faces.length }) : t("Click faces on the model"))}</div>${faces}`
      + (e.bad === t("Click at least one face on the model.") ? `<p class="sim-prob" data-v="wfacesbad" role="alert">${esc(e.bad)}</p>` : `<p class="sim-note muted">${esc(t("Click a face again to take it out."))}</p>`) + `</fieldset>`
      + `<fieldset class="pm-group"><legend>${esc(t("Condition"))}</legend>`
      + `<label class="pm-field"><span>${esc(t("Type"))}</span><select data-k="wkind">${kopt("temp", "Set temperature")}${kopt("power", "Heat, total")}${kopt("flux", "Heat per area")}${kopt("none", "Insulated")}</select></label>`
      + (d.kind === "none" ? "" : `<label class="pm-field"><span>${esc(t(d.kind === "temp" ? "Temperature" : "Heat"))}</span><span class="pm-in"><input type="text" inputmode="decimal" data-k="wval" value="${esc(shown)}" spellcheck="false" translate="no"${e.bad && e.bad !== t("Click at least one face on the model.") ? ` aria-invalid="true" aria-describedby="sim-wval-err"` : ""} /><span class="muted" translate="no">${this.wallUnit(d.kind)}</span></span></label>`)
      + (e.bad && e.bad !== t("Click at least one face on the model.") ? `<p class="sim-prob" id="sim-wval-err" data-v="wvalbad" role="alert">${esc(e.bad)}</p>` : `<p class="sim-note muted">${esc(help)}</p>`)
      + `</fieldset>`;
    const box = pm.querySelector<HTMLElement>('[data-v="wfaces"]');
    if (box) wireClearBox(box, {
      key: "wfaces", name: t("Faces"), filled: d.faces.length > 0, pick: () => box.focus(),
      clear: () => { d.faces = []; this.host.render(); this.draw(); },
      items: d.faces.map((f, i) => ({ name: t("Face {n}", { n: i + 1 }), remove: () => { d.faces.splice(i, 1); this.host.render(); this.draw(); } })),
    });
  }

  private wallChange(el: HTMLInputElement | HTMLSelectElement) {
    const e = this.wedit!, d = e.draft, k = el.dataset.k;
    if (k === "wname") d.name = el.value.trim() || d.name;
    else if (k === "wkind") { const was = d.kind; d.kind = el.value as WallItemKind; if (d.kind !== was) { d.value = d.kind === "none" ? 0 : WALL_HEAT_DEFAULT[d.kind]; delete e.typed; if (e.bad !== t("Click at least one face on the model.")) delete e.bad; } }
    else if (k === "wval") {
      const v = d.kind === "temp" ? parseTemp(el.value) : parsePower(el.value);
      if (v === null || (d.kind !== "temp" && v < 0)) { e.typed = el.value; e.bad = t(d.kind === "temp" ? "Not a temperature. Type a number in °C, for example 60." : "Not a heat. Type a number above 0, for example 5."); }
      else { d.value = v; delete e.typed; delete e.bad; }
    }
    this.host.render(); this.draw();
    if (!document.activeElement || document.activeElement === document.body) document.querySelector<HTMLElement>(`#sim-pm [data-k="${k}"]`)?.focus();
  }

  /** The faces of the wall items as see-through patches on the model. */
  private drawWallItems(fl: FlowSetup) {
    const s = this.display(), items = (fl.heat?.on ? fl.heat.items ?? [] : []).filter(w => w.id !== this.wedit?.draft.id).map(w => ({ w, hot: false }));
    if (this.wedit) items.push({ w: this.wedit.draft, hot: true });
    if (!s || !items.length) return;
    for (const { w, hot } of items) {
      const fs = new Set(w.faces.map(n => s.names.indexOf(n)).filter(f => f >= 0)), pos: number[] = [];
      if (!fs.size) continue;
      for (let q = 0; q < s.face.length; q++) if (fs.has(s.face[q])) for (let j = 0; j < 9; j++) pos.push(s.tris[9 * q + j]);
      const m = new THREE.Mesh(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)), new THREE.MeshBasicMaterial({ color: hot ? WALL_HOT : WALL_COLOR, transparent: true, opacity: hot ? 0.55 : 0.35, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
      m.renderOrder = 2895; m.userData.flow = `wall:${w.id}`; m.raycast = () => {};
      this.marks.add(m);
    }
  }

  /** The keyboard on an opening's row (now, and again once a rebuild has drawn the tab anew). */
  private focusRow(id: string | null) {
    this.refocus = id ? `#sim-tree .sim-row[data-id="${id}"] .sim-name` : `#sim-tree .sim-openings .sim-fold, #sim-tree .sim-openings h4`;
    document.querySelector<HTMLElement>(this.refocus)?.focus();
    queueMicrotask(() => this.treeShown());
  }

  private cancel() {
    const e = this.edit;
    this.edit = null; this.host.render(); this.draw();
    if (e && !e.isNew) this.focusRow(e.draft.id);
  }

  private setShowRegion(on: boolean) {
    this.showRegion = on;
    this.flashUntil = 0;
    this.host.render(); this.draw();
  }

  /** The study or the model changed: an open panel whose study is gone closes, and the region is checked again. */
  changed() {
    if (this.edit && !this.setup()) this.edit = null;
    if (this.wedit && (!this.setup() || this.tunnel())) this.wedit = null;
    if (this.pedit && (!this.setup() || this.tunnel())) this.pedit = null;
    if (this.redit && (!this.setup() || this.tunnel())) this.redit = null;
    if (!this.setup() || this.tunnel()) { this.want = null; this.airWant = false; this.hover = null; }
    if (!this.tunnel()) this.zoomed = false;
    this.checkSoon();
    this.draw();
    this.plotSoon();
  }

  // ---------- region check ----------

  /** The model's shape: features, rollback, variables (its materials do not touch the fluid). */
  private shapeKey() { return this.host.stateKey().head.slice(0, 3); }
  private checkKey(fl: FlowSetup) { const ops = this.opens(fl); return JSON.stringify([this.shapeKey(), this.host.fans?.() ?? [], ops.map(o => [o.face, o.at]), ops.length ? 0 : fl.inside ?? 0, (fl.porous ?? []).map(q => q.body)]); }

  private checkSoon() {
    clearTimeout(this.checkTimer);
    const fl = this.setup();
    if (!fl || cmTab() !== "simulation") return;
    if (!this.opens(fl).length && !fl.inside) { if (this.check) { this.check = null; this.client.stop(); } return; }
    const key = this.checkKey(fl);
    if (this.check?.key === key) return;
    this.check = { key, state: "checking" };
    this.checkTimer = window.setTimeout(() => void this.runCheck(key), 200);
  }

  private async runCheck(key: string) {
    const fl = this.setup();
    if (!fl || this.check?.key !== key) return;
    try {
      const g = await this.geometry();
      const now = this.setup();
      if (!now || this.check?.key !== key) return;
      const lids: LidLoop[] = [], gone: string[] = [];
      const ops = this.opens(now);
      for (const o of ops) { const l = this.lidIn(g.soup, o.face, o.at); if (l) lids.push(l); else gone.push(o.id); }
      const air = !ops.length ? now.inside : undefined;
      if (!lids.length && !air) { this.check = { key, state: "done", r: { volume: 0, lidArea: [], leak: null, pockets: 0, pocketVolume: 0, alone: [], n: 0, h: 0, cells: new Float32Array(0), wet: new Uint8Array(0), ms: 0 }, gone }; this.host.render(); this.draw(); return; }
      const span = Math.max(g.hi[0] - g.lo[0], g.hi[1] - g.lo[1], g.hi[2] - g.lo[2]);
      const across = lids.length ? 2 * Math.min(...lids.map(l => l.r)) : Math.min(g.hi[0] - g.lo[0], g.hi[1] - g.lo[1], g.hi[2] - g.lo[2]) / 2;
      const h = Math.max(across / CHECK_CELLS, span / CHECK_SPAN) * 1e-3;
      const sd = this.solidOf(now, g), r = await this.client.region({ tris: sd.tris, ...(sd.parts ? { parts: sd.parts } : {}), lo: g.lo, hi: g.hi, lids, h, ...(air ? { click: [...air.at, ...air.n] } : {}) });
      if (!r || this.check?.key !== key) return;
      const was = this.closed();
      this.check = { key, state: "done", r, gone };
      this.checks++;
      this.linkFilm();
      if (this.closed() && !was && !this.showRegion) {
        // the region shows by itself for a moment when it closes (FR-FSTU-015)
        this.flashUntil = performance.now() + FLASH_MS;
        clearTimeout(this.flashTimer);
        this.flashTimer = window.setTimeout(() => { this.flashUntil = 0; this.draw(); }, FLASH_MS);
      }
    } catch (err) {
      if (this.check?.key !== key) return;
      this.check = { key, state: "error", text: err instanceof Error ? err.message : String(err) };
    }
    this.host.render(); this.draw();
  }

  private zoomToLeak() {
    const c = this.check, m = this.host.model();
    if (!c || c.state !== "done" || !c.r.leak || !m) return;
    const L = c.r.leak, n = L.length / 3, box = new THREE.Box3();
    // the end of the path is where the fluid gets out: frame its last stretch
    for (let i = Math.max(0, n - 6); i < n; i++) box.expandByPoint(new THREE.Vector3(L[3 * i], L[3 * i + 1], L[3 * i + 2]).applyMatrix4(m.frame.matrixWorld));
    box.expandByScalar(Math.max(c.r.h * 1e3 * 6, this.host.viewer.modelSize * 0.05));
    this.host.viewer.fit(true, box);
  }

  // ---------- solve ----------

  /** What a solve depends on: the model, the fluid, the openings with their conditions, the grid level. */
  keyFor(fl: FlowSetup): string { return this.runKey(fl); }
  private runKey(fl: FlowSetup) {
    const tn = fl.type === "tunnel" ? fl.tunnel : null;
    // the shape only: setting a material for a thermal study keeps the flow's results (and films taken from them) fresh
    return stableJson([this.shapeKey(), fl.fluid.rho, fl.fluid.mu, fl.level, tn ? [tn.wind, tn.up, tn.ground, tn.size, tn.speed, tn.area ?? 0, tn.length ?? 0, tunnelAngle(tn) ?? 0, tn.sweep ?? 0, tn.time?.end ?? 0, this.layerOf(tn) ?? 0, tn.symmetry && symmetryFits(tn, tn.symmetry.axis) ? tn.symmetry : 0] : [this.opens(fl).map(o => [o.face, o.at, o.type, !!o.out, o.value, o.flow ?? 0, o.fan ?? "", fl.time ? o.pulse ?? 0 : 0]), this.host.fans?.() ?? [], fl.time?.end ?? 0, this.heatInput(fl, true) ?? 0, this.host.heated?.(this.host.doc()?.studies?.find(x => x.flow === fl)?.id ?? this.host.study()?.id ?? "") ?? 0, fl.heat?.on ? (fl.heat.items ?? []).map(w => [w.faces, w.kind, w.value]) : 0, this.opens(fl).length ? 0 : fl.inside ?? 0, (fl.porous ?? []).map(q => [q.body, q.thick, q.p1, q.p2 ?? 0]), (fl.rotors ?? []).map(q => [q.body, q.axis, q.rpm])]]);
  }

  /** Free transition as the solve takes it: not in a run in time (the march belongs to a steady flow). */
  private layerOf(tn: TunnelStudy): { tu: number } | undefined { return tn.layer && !tn.time ? { tu: tn.layer.tu } : undefined; }

  /** The heat part of a solve: the fluid's thermal properties, what comes in, what the walls do, buoyancy. Undefined = no temperature. */
  private heatInput(fl: FlowSetup, forKey = false, soup?: Soup): RunHeat | undefined {
    const h = fl.heat;
    if (!h?.on || fl.type === "tunnel") return undefined;
    // walls from a thermal study: the key names the study (its temperatures change with every round of the two solved together)
    const field = h.walls !== "thermal" ? null : forKey ? { kind: "thermal", from: h.from ?? "" } : h.from ? this.host.thermalSurface(h.from) : null;
    if (h.walls === "thermal" && !field) throw new Error(`E-FL-NOTHERMAL: ${this.host.doc()?.studies?.find(x => x.id === h.from)?.name ?? ""}`);
    const hp = heatProps(fl.fluid), g = h.down ? [0, 1, 2].map(a => a === h.down!.axis ? 9.81 * h.down!.sign : 0) as [number, number, number] : undefined;
    return {
      cp: hp.cp, k: hp.k, inlet: h.inlet,
      ...(field ? { walls: (forKey ? field : { kind: "field" as const, ...field }) as RunHeat["walls"] } : h.walls === "temp" ? { walls: { kind: "temp" as const, T: h.value } } : h.walls === "power" ? { walls: { kind: "power" as const, P: h.value } } : h.walls === "flux" ? { walls: { kind: "flux" as const, q: h.value } } : {}),
      ...(g ? { beta: hp.beta, g } : {}),
      ...(!forKey && soup && h.items?.length ? { items: wallItems(h.items, soup) } : {}),
    };
  }

  private problem(fl: FlowSetup) { return !this.opens(fl).length && fl.inside ? enclosureProblem(fl) : openingsProblem(this.opens(fl), o => { const l = this.lidShown(o); return l ? l.area * 1e-6 : null; }); }

  /** Why the study cannot be solved yet, in words; "" when it can. */
  /** Where the study stands, for the strip of steps. */
  stepState(st: Study): { tunnel: boolean; ready: boolean; solved: boolean } {
    const fl = st.flow;
    return { tunnel: fl?.type === "tunnel", ready: this.notReady() === "", solved: !!fl && !this.solving && !!this.resOf(st.id) && this.isFresh(this.resOf(st.id)!, fl) };
  }

  private notReady(): string {
    const fl = this.setup(), c = this.check;
    if (!fl) return t("Start a flow study first");
    if (fl.type === "tunnel") {
      if (!this.host.model()) return t("The model is still being built");
      if (!(fl.tunnel && fl.tunnel.speed > 0)) return t("Type the wind speed first");
      const sw = this.sweepWhy(fl.tunnel);
      if (sw) return sw;
      if (fl.tunnel.time && fl.tunnel.sweep) return t("A run in time and a sweep do not go together: turn one of them off");
      const info = this.tunnelInfo(fl);
      return info?.sym && !info.cuts ? t("The symmetry plane does not cut the model") : "";
    }
    if (!this.opens(fl).length && !fl.inside) return t("Click the openings on the model first, or Air inside for a closed enclosure");
    if (!c || c.state === "checking") return t("The fluid region is still being checked");
    if (fl.time && fl.heat?.on) return t("A run in time has no temperature yet: turn off Heat in the flow, or the Time section");
    if (!this.closed()) return t("The fluid region is not closed yet");
    const pw = this.porousWhy(fl) || this.rotorWhy(fl);
    if (pw) return pw;
    const p = this.problem(fl);
    return p ? t(p.text, p.params ?? {}) : "";
  }

  /** Why the sweep cannot run, in words; "" when it can or there is none. */
  private sweepWhy(tn: TunnelStudy): string {
    const p = sweepProblem(tn);
    if (!p) return "";
    if (p === "step") return t("The sweep needs a step above 0");
    if (p === "one") return t("The sweep has one run only: make the step smaller than the way from the first value to the last");
    if (p === "many") return t("The sweep has more than {n} runs: make the step larger", { n: MAX_SWEEP });
    if (p === "range") return t("The sweep's angles must stay within −{n}° to {n}°", { n: ANGLE_LIMIT });
    if (p === "ground") return t("Over a ground the wind stays level: sweep the side-slip angle or the speed");
    if (p === "speed") return t("The sweep's speeds must be above 0");
    return t("The sweep turns the wind out of the symmetry plane: take the plane away, or sweep another value");
  }
  private sweepUnit(w: SweepWhat) { return w === "speed" ? "m/s" : "°"; }
  private sweepLabel(w: SweepWhat) { return t(w === "attack" ? "Angle of attack" : w === "slip" ? "Side-slip angle" : "Wind speed"); }

  private progressText(p: FlowProgress | null): string {
    if (!p || p.stage === "grid") return t("Making the grid…");
    if (p.stage === "time") return t("Time {t} of {end} s: step {n} of {of}", { t: p.t.toPrecision(3), end: p.end.toPrecision(3), n: p.step, of: p.steps });
    return t("Iteration {n}: {cells} cells, {r} of the way", { n: p.iteration, cells: p.cells.toLocaleString(), r: `${Math.round(100 * p.done)} %` });
  }

  private errorText(code: string): string {
    if (code === "E-FL-LEAK") return t("The fluid region is not closed on the solver's grid: the fluid gets out past an opening. Check the Region line.");
    if (code === "E-FL-NOFLUID") return this.tunnel() ? t("No room for the air: the tunnel holds nothing but the model. Give it more room around the model.") : t("No fluid region found: the model has no cavity behind these openings.");
    if (code === "E-FL-ANGLE") return t("The wind's angles do not fit this set-up: up to {n}° each, and no angle of attack over a ground.", { n: ANGLE_LIMIT });
    if (code === "E-FL-SYMMETRY") return t("The symmetry plane does not cut the model: the whole model lies on its other side. Pick another plane, or none.");
    if (code.startsWith("E-FL-NOTHERMAL")) return t("Solve thermal study {name} first: the walls take the temperatures it finds. Its Solve runs both studies in turn.", { name: code.slice(16) });
    if (code.startsWith("E-FL-ROTOR")) return t("A rotating body is gone from the part: open it and pick its body again.");
    if (code.startsWith("E-FL-POROUS")) return t("A porous body is gone from the part: open it and pick its body again.");
    if (code === "E-FL-DIVERGED") return t("The solve did not settle: the numbers ran away. Try the next grid level, or check the conditions at the openings.");
    return t("The solve failed: {why}", { why: code });
  }

  async solve() {
    const st = this.host.study(), fl = st?.flow;
    if (!st || !fl || this.solving || this.host.busy()) return;
    if (this.edit || this.wedit || this.pedit || this.redit) { toast(t("Finish the open command first.")); return; }
    if (fl.type === "tunnel") { await this.solveTunnel(st, fl); return; }
    const why = this.notReady(), g = this.solver;
    if (why || !g) { toast(why || t("The fluid region is still being checked"), "warn"); return; }
    // FR-FHT-001: with heat through the part, Solve runs this flow and the part's thermal study in turn
    const part = this.partStudy(st);
    if (part) { await this.host.solveWith(part.id); return; }
    await this.solveInternal(st, g);
  }

  /** The thermal study whose temperatures this flow study's walls take and which takes this flow's film (they solve together). */
  private partStudy(st: Study): Study | null {
    const h = st.flow?.heat;
    if (!h?.on || h.walls !== "thermal" || !h.from) return null;
    const th = (this.host.doc()?.studies ?? []).find(x => x.id === h.from && x.kind === "thermal");
    const off = new Set(th?.suppressed ?? []);
    return th && th.supports.some(x => x.type === "conv" && x.flow === st.id && !off.has(x.id)) ? th : null;
  }

  /**
   * FR-FHT-001, Heat through the part: makes a thermal study of the part that solves together with this flow study.
   * Its convection on every face the fluid wets takes this flow's film; the walls' heat conditions move onto the part
   * (a set temperature holds the faces, heat goes in at the faces); the flow's walls then take the part's temperatures.
   */
  /** The faces more than half wetted by the fluid region (`wet` per solver triangle), and a FaceRef with a hint for each. */
  private wettedFaces(soup: NonNullable<FlowUi["solver"]>["soup"], wetOf: Uint8Array): { wetted: string[]; ref: (name: string) => FaceRef } {
    const nf = soup.names.length, all = new Float64Array(nf), wet = new Float64Array(nf), hint: (V3 | null)[] = Array(nf).fill(null);
    for (let i = 0; i < soup.face.length; i++) {
      const f = soup.face[i];
      if (f < 0) continue;
      all[f]++;
      if (wetOf[i]) { wet[f]++; if (!hint[f]) { const T = soup.tris, o = 9 * i; hint[f] = [(T[o] + T[o + 3] + T[o + 6]) / 3, (T[o + 1] + T[o + 4] + T[o + 7]) / 3, (T[o + 2] + T[o + 5] + T[o + 8]) / 3]; } }
    }
    const wetted: string[] = [];
    for (let f = 0; f < nf; f++) if (all[f] > 0 && wet[f] / all[f] > 0.5 && !wetted.includes(soup.names[f])) wetted.push(soup.names[f]);
    const ref = (name: string): FaceRef => { const f = soup.names.indexOf(name), p = f >= 0 ? hint[f] : null; return p ? { name, hint: p } : { name }; };
    return { wetted, ref };
  }

  /**
   * FR-FHT-005: a flow study made by From thermal study… gives that thermal study its film once the region has closed:
   * convection with this flow's film on every face the fluid touches (its other convection keeps the rest).
   */
  private linkFilm() {
    const st = this.host.study(), h = st?.flow?.heat, c = this.check, g = this.solver;
    if (!st || !h?.on || !h.link || h.walls !== "thermal" || !h.from || c?.state !== "done" || !this.closed() || !g || c.r.wet.length !== g.soup.face.length) return;
    const th = (this.host.doc()?.studies ?? []).find(x => x.id === h.from && x.kind === "thermal");
    const drop = (d: { studies?: Study[] }) => { const me = d.studies?.find(x => x.id === st.id)?.flow?.heat; if (me) delete me.link; };
    if (!th || th.supports.some(x => x.type === "conv" && x.flow === st.id)) { this.host.change(t("Flow from a thermal study"), drop); return; }
    const { wetted, ref } = this.wettedFaces(g.soup, c.r.wet);
    if (!wetted.length) return;
    const film = { id: nextId(th, "s"), name: t("Film from {name}", { name: st.name }), type: "conv" as const, faces: wetted.map(ref), flow: st.id };
    this.host.change(t("Film from {name}", { name: st.name }), d => {
      drop(d);
      d.studies?.find(x => x.id === th.id)?.supports.push(film);
    });
    toast(t("“{name}” now takes this flow's film on the {n} faces the fluid touches: Solve runs both in turn.", { name: th.name, n: wetted.length }), "success");
  }

  private makePartStudy() {
    const st = this.host.study(), fl = st?.flow, h = fl?.heat, c = this.check, g = this.solver;
    if (!st || !fl || !h?.on || this.host.busy()) return;
    if (!c || c.state !== "done" || !g || c.r.wet.length !== g.soup.face.length || !this.closed()) { toast(this.notReady() || t("The fluid region is still being checked"), "warn"); return; }
    const { wetted, ref } = this.wettedFaces(g.soup, c.r.wet);
    if (!wetted.length) { toast(t("The fluid touches no face of the part."), "warn"); return; }
    const list = this.host.doc()?.studies ?? [], th = newStudy(list, "thermal");
    const names = new Set(list.map(x => x.name));
    th.name = t("Part of {name}", { name: st.name });
    for (let k = 2; names.has(th.name); k++) th.name = `${t("Part of {name}", { name: st.name })} (${k})`;
    th.supports.push({ id: nextId(th, "s"), name: t("Film from {name}", { name: st.name }), type: "conv", faces: wetted.map(ref), flow: st.id });
    // the walls' own conditions, then the condition of the other walls on what is left of the wetted faces
    const taken = new Set<string>();
    const put = (name: string, faces: string[], kind: string, v: number) => {
      const fs = faces.filter(f => wetted.includes(f) && !taken.has(f));
      if (!fs.length || kind === "none") return;
      fs.forEach(f => taken.add(f));
      if (kind === "temp") th.supports.push({ id: nextId(th, "s"), name, type: "temp", faces: fs.map(ref), temp: v });
      else th.loads.push({ id: nextId(th, "l"), name, type: kind === "power" ? "heat" : "hflux", faces: fs.map(ref), value: { v } });
    };
    for (const w of h.items ?? []) put(w.name, w.faces, w.kind, w.value);
    if (h.walls !== "thermal") put(t("Walls of {name}", { name: st.name }), wetted, h.walls, h.value);
    this.host.change(t("Heat through the part"), d => {
      (d.studies ??= []).push(th);
      const me = d.studies.find(x => x.id === st.id)?.flow?.heat;
      if (me) { me.walls = "thermal"; me.from = th.id; me.value = WALL_HEAT_DEFAULT.thermal; delete me.items; }
    });
    toast(t("Made “{name}”: add the heat sources and the outside cooling there. Solve runs the flow and the part in turn.", { name: th.name }), "success");
    this.refocus = `#sim-tree [data-a="fopenpart"]`;
  }

  /**
   * FR-FCPL-002: solves internal flow study `id` for a thermal study that is solved together with it (the thermal
   * study's Solve runs both in turn). Returns the error's text, "" when it solved.
   */
  async solveFor(id: string, lead: string): Promise<string> {
    const st = (this.host.doc()?.studies ?? []).find(x => x.id === id), fl = st?.flow;
    if (!st || !fl || fl.type === "tunnel") return t("The flow study is gone.");
    const g = await this.geometry();
    this.lead = lead;
    try { await this.solveInternal(st, g, false); } finally { this.lead = ""; }
    const e = this.error, r = this.resOf(id);
    return r && this.isFresh(r, fl) ? "" : e?.text ?? t("Solve stopped.");
  }
  /** Put before the progress line while a thermal study runs this flow study in turn with itself. */
  private lead = "";

  private async solveInternal(st: Study, g: NonNullable<FlowUi["solver"]>, own = true) {
    const fl = st.flow!;
    const lids: LidLoop[] = [];
    const ops = this.opens(fl);
    for (const o of ops) { const l = this.lidIn(g.soup, o.face, o.at); if (!l) { this.error = { key: this.runKey(fl), text: t("An opening lost its place on the model: open it and click its hole again.") }; if (own) toast(this.error.text, "warn"); return; } lids.push(l); }
    const key = this.runKey(fl), c = this.check, seed = !ops.length && c?.state === "done" ? c.r.seed : undefined;
    this.error = null; this.prog = null; this.want = null; this.airWant = false;
    this.solving = true;
    this.host.running(true);
    this.host.progress(this.lead + this.progressText(null), 0);
    try {
      const solid = this.solidOf(fl, g), rotors = this.rotorsOf(fl, g), heated = this.heatedBoxes(st.id, g), input: FlowRunInput = { tris: solid.tris, ...(solid.parts ? { parts: solid.parts } : {}), ...(solid.porous ? { porous: solid.porous } : {}), ...(rotors ? { rotors } : {}), lo: g.lo, hi: g.hi, lids, openings: ops.map(o => o.type === "fan" ? { type: o.type, out: o.out, value: 0, curve: openingCurve(o) } : o.type === "vent" ? { type: o.type, value: 0, loss: o.value } : { type: o.type, out: o.out, value: o.value, ...(fl.time && o.pulse ? { pulse: o.pulse } : {}) }), rho: fl.fluid.rho, mu: fl.fluid.mu, level: fl.level ?? DEFAULT_LEVEL, heat: this.heatInput(fl, false, g.soup), ...(heated.length ? { heated } : {}), ...(seed ? { seeds: [seed] } : {}), ...(fl.time ? { transient: { end: fl.time.end } } : {}) };
      this.lastInput = input;
      const r = await this.client.solve(input,
        p => { this.prog = p; this.host.progress(this.lead + this.progressText(p), p.stage === "solve" || p.stage === "time" ? 0.05 + 0.95 * p.done : 0.02); });
      if (!Number.isFinite(r.maxSpeed) || r.openings.some(o => !Number.isFinite(o.q) || !Number.isFinite(o.p))) throw new Error("E-FL-DIVERGED");
      await this.store(st, { key, r, tun: null, threads: this.client.threads, card: this.client.card, lids, sol: this.client.solved });
      this.stopPlay(); this.plot.frame = -1;
      this.plots = null; this.plot.on = true;
      this.solves++;
    } catch (err) {
      const code = err instanceof Error ? err.message : String(err);
      if (code === FLOW_STOPPED) toast(t("Solve stopped."));
      else this.error = { key, text: this.errorText(code) };
    }
    this.prog = null; this.solving = false;
    this.host.running(false);
    // the keyboard carries on from the results (or the message) the solve brought
    document.querySelector<HTMLElement>("#sim-tree .sim-flowres")?.scrollIntoView({ block: "nearest" });
    this.plotSoon();
  }

  /** Blows the wind over the model (FL2). */
  private async solveTunnel(st: Study, fl: FlowSetup) {
    const tn = fl.tunnel, why = this.notReady();
    if (!tn || why) { toast(why || t("Start a flow study first"), "warn"); return; }
    const key = this.runKey(fl);
    this.error = null; this.prog = null;
    this.solving = true;
    this.host.running(true);
    this.host.progress(this.progressText(null), 0);
    try {
      const g = await this.geometry();
      const runs = tn.sweep ? sweepValues(tn.sweep).map(v => ({ v, tn: sweepStudy(tn, v) })) : [{ v: 0, tn }];
      const rows: SweepRow[] = [];
      let r!: TunnelResult, last = tn, sym = symmetryPlane(tn, g.lo, g.hi);
      for (let i = 0; i < runs.length; i++) {
        const x = runs[i].tn, lead = runs.length > 1 ? `${t("Run {i} of {n}", { i: i + 1, n: runs.length })}: ` : "";
        sym = symmetryPlane(x, g.lo, g.hi);
        this.host.progress(lead + this.progressText(null), i / runs.length);
        r = await this.client.tunnel({ tris: g.soup.tris, lo: g.lo, hi: g.hi, wind: x.wind, up: x.up, ground: x.ground, size: x.size, symmetry: sym, angle: tunnelAngle(x), speed: x.speed, rho: fl.fluid.rho, mu: fl.fluid.mu, level: fl.level ?? DEFAULT_LEVEL, area: x.area, length: x.length, bodies: g.bodies, ...(x.time && !tn.sweep ? { transient: { end: x.time.end } } : {}), ...(this.layerOf(tn) ? { transition: this.layerOf(tn) } : {}) },
          p => { this.prog = p; this.host.progress(lead + this.progressText(p), (i + (p.stage === "solve" || p.stage === "time" ? 0.05 + 0.95 * p.done : 0.02)) / runs.length); });
        if (![r.drag, r.lift, r.side, r.maxSpeed].every(Number.isFinite)) throw new Error("E-FL-DIVERGED");
        rows.push({ pm: { f: r.force, m: r.moment, s: windAxes({ wind: x.wind, up: x.up, angle: tunnelAngle(x) }).side, at: r.about, k: 1 / (r.q * r.area * r.length || 1) }, v: runs[i].v, cd: r.cd, cl: r.cl, cs: r.cs, cm: r.cm[2], drag: r.drag, lift: r.lift, side: r.side, re: r.re, converged: r.converged });
        last = x;
      }
      await this.store(st, { key, r: null, tun: { r, setup: JSON.parse(JSON.stringify(last)) as TunnelStudy, lo: [...g.lo], hi: [...g.hi], ...(tn.sweep ? { sweep: { what: tn.sweep.what, rows } } : {}) }, threads: this.client.threads, card: this.client.card, lids: [], sol: this.client.solved });
      // beside a symmetry plane the cut shows the flow just off that plane (the middle of the whole model)
      this.stopPlay(); this.plot.frame = -1;
      this.plots = null; this.plot.on = true; this.plot.axis = -1; this.plot.pos = sym && sym.axis === 3 - tn.wind.axis - tn.up.axis ? 0.01 : 0.5;
      this.solves++;
    } catch (err) {
      const code = err instanceof Error ? err.message : String(err);
      if (code === FLOW_STOPPED) toast(t("Solve stopped."));
      else this.error = { key, text: this.errorText(code) };
    }
    this.prog = null; this.solving = false;
    this.host.running(false);
    document.querySelector<HTMLElement>("#sim-tree .sim-flowres")?.scrollIntoView({ block: "nearest" });
    this.plotSoon();
  }

  private zoomTunnel(on: boolean) {
    const fl = this.setup(), info = fl ? this.tunnelInfo(fl) : null, m = this.host.model();
    if (!info || !m) return;
    this.zoomed = on;
    if (on) {
      const box = new THREE.Box3();
      for (let k = 0; k < 8; k++) box.expandByPoint(new THREE.Vector3(k & 1 ? info.box.hi[0] : info.box.lo[0], k & 2 ? info.box.hi[1] : info.box.lo[1], k & 4 ? info.box.hi[2] : info.box.lo[2]).applyMatrix4(m.frame.matrixWorld));
      this.host.viewer.fit(true, box);
    } else this.host.viewer.fit(true);
    this.host.render();
  }

  // ---------- plots ----------

  /** What the view shows of a solved study (view only): a cut plane coloured by speed or pressure, and streamlines. */
  private plot = { on: true, slice: true, axis: -1, pos: 0.5, kind: "speed" as "speed" | "p" | "t", streams: true, /** Particle paths shown (when the study follows particles). */ particles: true, /** What colours the model itself in a wind tunnel study: its pressure coefficient (auto), the wall shear, or nothing. */ surface: "auto" as "auto" | "" | "cp" | "shear" | "yplus" | "layer", /** The picture of a run in time shown (FL4): its index, −1 = the end. */ frame: -1 };
  /** The plots' data from the worker, for the solve `of`; `lost` = the worker no longer holds that solve. */
  private plots: { of: number; slice: SliceResult | null; streams: StreamResult | null; surface: { mesh: PlotMesh; v: SurfaceResult } | null; lost: boolean; /** The picture each was asked for (−1 = the end). */ sliceF: number; streamsF: number; surfF: number; /** Particle paths and what they were asked with (particles + gravity + picture). */ parts: ParticleResult | null; partsKey: string } | null = null;
  private surfBusy = false;
  private surfAgain = false;
  private streamsBusy = false;
  private streamsAgain = false;
  /** Play of a run in time: the timer, and pictures per second. */
  private playing = false;
  private playFps = 8;
  /** GIFs made (tests). */
  private gifs = 0;
  private recording = false;
  private plotG = new THREE.Group();
  private sliceBusy = false;
  private sliceAgain = false;

  /**
   * FR-FCPL-001: a flow study a thermal study can take its film from (internal flow with heat on its walls), and the
   * key of the solve it would take it from ("" = none fresh): the thermal study's results go stale when it changes.
   */
  filmStudies(): Study[] { return (this.host.doc()?.studies ?? []).filter(s => s.kind === "flow" && s.flow?.type !== "tunnel"); }
  filmKey(id: string): string {
    const st = this.filmStudies().find(s => s.id === id), r = this.resOf(id);
    // the same after the model is saved and opened again, so a thermal study solved with this film stays up to date
    if (!st?.flow || !r?.r || !(r.saved || this.holds(r)) || !this.isFresh(r, st.flow)) return "";
    return `${r.hash}|${r.at}`;
  }
  /** Net heat the walls of flow study `id` put into its fluid, W, from its fresh result (null = none fresh, or no heat). */
  wallHeat(id: string): number | null {
    if (!this.filmKey(id)) return null;
    const w = this.resOf(id)?.r?.heat?.walls;
    return typeof w === "number" && Number.isFinite(w) ? w : null;
  }
  /**
   * Film coefficients W/(m²·K) and air temperatures °C at surface points (mm, outward normals) from flow study `id`; with
   * `area` (mm² per point) the films keep the heat each wall cell gives the fluid, the more closely with `tw` (the thermal
   * study's wall temperatures there, °C). Throws a coded error naming the study
   * when it has no fresh heat result.
   */
  async films(id: string, pos: Float32Array, nrm: Float32Array, area?: Float32Array, tw?: Float32Array) {
    const st = this.filmStudies().find(s => s.id === id);
    if (!st?.flow) throw new Error(`E-FL-FILMNONE: ${id}`);
    const h = st.flow.heat;
    if (!h?.on || h.walls === "none") throw new Error(`E-FL-FILMHEAT: ${st.name}`);
    if (!this.filmKey(id)) throw new Error(`E-FL-FILMSTALE: ${st.name}`);
    try { if (!await this.hold(this.resOf(id)!)) throw new Error(); return await this.client.films(pos, nrm, area, tw); } catch { throw new Error(`E-FL-FILMSTALE: ${st.name}`); }
  }

  /**
   * FR-FCPL-010: flow studies a structural study can take wall pressure from, and the key of the solve it would take it
   * from ("" = none fresh: not solved in this session, or changed since).
   */
  pressureStudies(): Study[] { return (this.host.doc()?.studies ?? []).filter(s => s.kind === "flow" && !!s.flow); }
  pressureKey(id: string): string {
    const st = this.pressureStudies().find(s => s.id === id), r = this.resOf(id);
    if (!st?.flow || !r || !(r.saved || this.holds(r)) || !this.isFresh(r, st.flow)) return "";
    if (st.flow.type === "tunnel" ? !r.tun : !r.r) return "";
    return `${r.hash}|${r.at}`;
  }
  /** Wall pressure, Pa, at surface points (mm, outward normals) from flow study `id`; NaN where no fluid touches. Throws a coded error naming the study when it has no fresh result. */
  async pressures(id: string, pos: Float32Array, nrm: Float32Array): Promise<Float32Array> {
    const st = this.pressureStudies().find(s => s.id === id);
    if (!st?.flow) throw new Error(`E-FL-PNONE: ${id}`);
    if (!this.pressureKey(id)) throw new Error(`E-FL-PSTALE: ${st.name}`);
    // internal flow: a face outside the fluid takes nothing; a wind tunnel keeps the ground's mirror image
    try { if (!await this.hold(this.resOf(id)!)) throw new Error(); return (await this.client.surface(pos, nrm, undefined, st.flow.type === "tunnel")).p; } catch { throw new Error(`E-FL-PSTALE: ${st.name}`); }
  }

  /** The shown study's results when they belong to the model and study as they are now. */
  private fresh() {
    const st = this.host.study(), fl = st?.flow, r = this.result;
    return st && fl && r && this.isFresh(r, fl) ? r : null;
  }

  /** The axis the cut plane is square to: the picked one, else the fluid's thinnest direction (the plane then shows the most). */
  private plotAxis(sol: Solved): number {
    if (this.plot.axis >= 0) return this.plot.axis;
    const tun = this.fresh()?.tun;
    // a wind tunnel: the plane along the wind and up, through the middle of the model
    // (a wind from the side alone is seen best from above: the plane square to up)
    if (tun) { const a = tunnelAngle(tun.setup); return a && a.slip && !a.attack ? tun.setup.up.axis : 3 - tun.setup.wind.axis - tun.setup.up.axis; }
    const d = [0, 1, 2].map(a => sol.box.hi[a] - sol.box.lo[a]);
    return d.indexOf(Math.min(...d));
  }
  /** The box the plots show (mm): the fluid's, or for a wind tunnel the stretch around the model worth seeing. */
  private plotSpan(sol: Solved): { lo: number[]; hi: number[] } {
    const tun = this.fresh()?.tun;
    if (!tun) return sol.box;
    const L = Math.max(tun.hi[0] - tun.lo[0], tun.hi[1] - tun.lo[1], tun.hi[2] - tun.lo[2]), w = tun.setup.wind, lo = [0, 0, 0], hi = [0, 0, 0], wd = windAxes({ wind: w, up: tun.setup.up, angle: tunnelAngle(tun.setup) }).wind;
    for (let a = 0; a < 3; a++) {
      let below = a === w.axis ? (w.sign > 0 ? VIEW_AHEAD : VIEW_BEHIND) : VIEW_SIDE, above = a === w.axis ? (w.sign > 0 ? VIEW_BEHIND : VIEW_AHEAD) : VIEW_SIDE;
      // a wind at an angle: the wake and the streamlines' start lie off to the side
      if (a !== w.axis && Math.abs(wd[a]) > 1e-9) { const k = Math.abs(wd[a]); if (wd[a] > 0) { above += VIEW_BEHIND * k; below += (VIEW_AHEAD + 0.5) * k; } else { below += VIEW_BEHIND * k; above += (VIEW_AHEAD + 0.5) * k; } }
      lo[a] = Math.max(sol.box.lo[a], tun.lo[a] - below * L); hi[a] = Math.min(sol.box.hi[a], tun.hi[a] + above * L);
    }
    return { lo, hi };
  }
  private plotAt(sol: Solved): number { const a = this.plotAxis(sol), b = this.plotSpan(sol); return b.lo[a] + Math.max(0, Math.min(1, this.plot.pos)) * (b.hi[a] - b.lo[a]); }
  /** The colour scale's ends in SI units. */
  private plotRange(sol: Solved): [number, number] {
    const k = this.plotKind(sol), r = this.timed() ? sol.range.frames ?? sol.range : sol.range;
    return k === "t" ? [sol.range.tmin!, sol.range.tmax!] : k === "p" ? [r.pmin, r.pmax] : [0, r.v];
  }
  /** The fresh result's run in time, when it has pictures to step through. */
  private timed() { const res = this.fresh(), tm = res?.tun?.r.time ?? res?.r?.time; return tm && tm.frames.length > 1 ? tm : null; }
  /** The picture the plots show, as the worker takes it: undefined = the end. */
  private frameArg(): number | undefined { const tm = this.timed(); return tm && this.plot.frame >= 0 && this.plot.frame < tm.frames.length - 1 ? this.plot.frame : undefined; }
  private frameNow(): number { return this.frameArg() ?? -1; }
  /** What the cut plane shows: the picked result, or the speed when the solve has no temperature. */
  private plotKind(sol: Solved): "speed" | "p" | "t" { return this.plot.kind === "t" && sol.range.tmin === undefined ? "speed" : this.plot.kind; }

  private plotsWanted(): boolean { const sol = this.fresh()?.sol; return !!sol && !!this.plots && !this.plots.lost && this.plot.on && !this.solving && cmTab() === "simulation" && !!this.host.model(); }

  /** Asks the worker for what the view should show and has not got yet. */
  private plotSoon() {
    const res = this.fresh();
    // the worker keeps one flow: another study's, or one read from the file, is handed to it first
    if (res?.saved && this.plot.on && !this.solving && !this.holds(res) && cmTab() === "simulation") { void this.hold(res).then(ok => { if (ok || !res.saved) this.plotSoon(); }); }
    const sol = res && (this.holds(res) || !res.saved) ? res.sol : null;
    if (!res || !sol || !this.plot.on || this.solving) { this.drawPlots(); this.host.legend(); return; }
    if (!this.plots || this.plots.of !== sol.id) this.plots = { of: sol.id, slice: null, streams: null, surface: null, lost: false, sliceF: -1, streamsF: -1, surfF: -1, parts: null, partsKey: "" };
    if (this.client.solved?.id !== sol.id) this.plots.lost = true;
    if (!this.plots.lost) {
      const f = this.frameNow();
      if (this.plot.slice && !this.sliceFits(sol)) void this.askSlice();
      if (this.plot.streams && (!this.plots.streams || this.plots.streamsF !== f)) void this.askStreams();
      if (this.surfKind() && (!this.plots.surface || this.plots.surfF !== f)) void this.askSurface();
      if (this.partsOn() && this.plots.partsKey !== this.partsKey()) void this.askParticles();
    }
    this.drawPlots(); this.host.legend();
  }

  private sliceFits(sol: Solved): boolean { const s = this.plots?.slice; return !!s && this.plots!.sliceF === this.frameNow() && s.axis === this.plotAxis(sol) && Math.abs(s.at - this.plotAt(sol)) < 1e-9; }

  private async askSlice() {
    const P = this.plots, sol = this.fresh()?.sol;
    if (!P || P.lost || !sol) return;
    if (this.sliceBusy) { this.sliceAgain = true; return; }
    this.sliceBusy = true;
    try {
      const axis = this.plotAxis(sol), b = this.plotSpan(sol), ia = (axis + 1) % 3, ib = (axis + 2) % 3, tun = !!this.fresh()?.tun, f = this.frameArg();
      const s = await this.client.slice(axis, this.plotAt(sol), tun ? 240 : undefined, tun ? { lo: [b.lo[ia], b.lo[ib]], hi: [b.hi[ia], b.hi[ib]] } : undefined, f);
      if (this.plots === P) { P.slice = s; P.sliceF = f ?? -1; this.drawPlots(); }
    } catch { if (this.plots === P) { P.lost = true; this.drawPlots(); this.host.legend(); } }
    this.sliceBusy = false;
    if (this.sliceAgain) { this.sliceAgain = false; void this.askSlice(); }
  }

  /** What the model's surface is coloured by: only around a model (a wind tunnel study). */
  private surfKind(): "" | "cp" | "shear" | "yplus" | "layer" { const s = this.plot.surface; const tun = this.fresh()?.tun; return tun ? (s === "auto" || (s === "yplus" && !tun.r.turbulent) || (s === "layer" && !tun.r.transition) ? "cp" : s) : ""; }
  /** The scale's ends of the surface plot: Cp (no unit) or the wall shear in Pa. */
  private surfRange(): [number, number] {
    const v = this.plots?.surface?.v, q = this.fresh()?.tun?.r.q || 1;
    if (!v) return [0, 0];
    const k = this.surfKind();
    return k === "layer" ? [0, 1] : k === "shear" ? [0, v.tmax] : k === "yplus" ? [0, v.ypmax] : [v.pmin / q, v.pmax / q];
  }

  /** Asks for the wall pressure and shear at the points of the model's display mesh, made finer so the colours have something to stand on. */
  private async askSurface() {
    const P = this.plots, model = this.host.model();
    if (!P || P.lost || !model) return;
    if (this.surfBusy) { this.surfAgain = true; return; }
    this.surfBusy = true;
    try {
      // the display mesh made finer once per solve: the pictures of a run in time share it
      let mesh = P.surface?.mesh;
      if (!mesh) {
        const g = model.geometry, p0 = g.getAttribute("position").array as ArrayLike<number>, n0 = (g.getAttribute("normal")?.array ?? null) as ArrayLike<number> | null, idx = g.index ? g.index.array as ArrayLike<number> : null;
        g.computeBoundingBox();
        const size = g.boundingBox!.getSize(new THREE.Vector3()).length() || 1;
        mesh = refineMesh(p0, n0, idx, plotTarget(meshArea(p0, idx), size / 120, 160000));
      }
      const f = this.frameArg(), v = await this.client.surface(mesh.pos.slice(), mesh.nrm.slice(), f);
      if (this.plots === P) { P.surface = { mesh, v }; P.surfF = f ?? -1; this.drawPlots(); if (!this.playing && !this.recording) this.host.legend(); }
    } catch { if (this.plots === P) { P.lost = true; this.drawPlots(); this.host.legend(); } }
    this.surfBusy = false;
    if (this.surfAgain) { this.surfAgain = false; if (this.plots === P && P.surfF !== this.frameNow()) void this.askSurface(); }
  }

  private async askStreams() {
    const P = this.plots, res = this.fresh();
    if (!P || P.lost || !res) return;
    if (res.tun) {
      if (this.streamsBusy) { this.streamsAgain = true; return; }
      this.streamsBusy = true;
      await this.askWindStreams(P, res.tun, res.sol);
      this.streamsBusy = false;
      if (this.streamsAgain) { this.streamsAgain = false; if (this.plots === P && P.streamsF !== this.frameNow()) await this.askStreams(); }
      return;
    }
    if (!res.r) return;
    const into = res.r.openings.map((o, i) => (o.q > 0 && res.lids[i] ? i : -1)).filter(i => i >= 0);
    const total = into.reduce((a, i) => a + res.lids[i].area, 0), seeds: number[] = [];
    for (const i of into) {
      const l = res.lids[i];
      seeds.push(...lidSeeds(l.o, l.n, l.r, Math.max(8, Math.round(STREAMS * l.area / total)), 0.75 * res.r.h * 1e3, lidWithin(l)));
    }
    try {
      const s = await this.client.streams(Float32Array.from(seeds));
      if (this.plots === P) { P.streams = s; this.drawPlots(); }
    } catch { if (this.plots === P) { P.lost = true; this.drawPlots(); this.host.legend(); } }
  }

  /** Streamlines of a wind tunnel study: from a grid of points ahead of the model, as wide as it and a little more. */
  private async askWindStreams(P: NonNullable<FlowUi["plots"]>, tun: NonNullable<NonNullable<FlowUi["result"]>["tun"]>, sol: Solved | null) {
    if (!sol) return;
    const seeds = this.windSeeds(tun, sol, STREAMS);
    try {
      const f = this.frameArg(), s = await this.client.streams(Float32Array.from(seeds), this.plotSpan(sol), f);
      if (this.plots === P) { P.streams = s; P.streamsF = f ?? -1; this.drawPlots(); }
    } catch { if (this.plots === P) { P.lost = true; this.drawPlots(); this.host.legend(); } }
  }

  /** About `count` points on a grid ahead of a wind tunnel's model, as wide as it and a little more (mm). */
  private windSeeds(tun: NonNullable<NonNullable<FlowUi["result"]>["tun"]>, sol: Solved, count: number): number[] {
    const w = tun.setup.wind, a = (w.axis + 1) % 3, b = (w.axis + 2) % 3, L = Math.max(tun.hi[0] - tun.lo[0], tun.hi[1] - tun.lo[1], tun.hi[2] - tun.lo[2]);
    const n = Math.max(2, Math.round(Math.sqrt(count))), seeds: number[] = [], p = [0, 0, 0];
    p[w.axis] = w.sign > 0 ? tun.lo[w.axis] - 0.75 * VIEW_AHEAD * L : tun.hi[w.axis] + 0.75 * VIEW_AHEAD * L;
    const wd = windAxes({ wind: w, up: tun.setup.up, angle: tunnelAngle(tun.setup) }).wind, back = (0.5 * (tun.lo[w.axis] + tun.hi[w.axis]) - p[w.axis]) / wd[w.axis];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const grow = (lo: number, hi: number, k: number) => 0.5 * (lo + hi) + ((k + 0.5) / n - 0.5) * 1.3 * (hi - lo);
      p[a] = grow(tun.lo[a], tun.hi[a], i); p[b] = grow(tun.lo[b], tun.hi[b], j);
      // a wind at an angle: the points move upwind, so their lines still meet the model
      for (const q of [a, b]) p[q] -= back * wd[q];
      // beside a symmetry plane: a seed on the half that was not solved starts from its mirror image
      for (const q of [a, b]) if (p[q] < sol.box.lo[q]) p[q] = 2 * sol.box.lo[q] - p[q];
      seeds.push(p[0], p[1], p[2]);
    }
    return seeds;
  }

  /** Particle paths are followed: the study asks for them and the result can carry them (not a sweep's last run alone). */
  private partsOn(): boolean { return !!this.setup()?.particles?.on; }
  /** What the particle paths depend on besides the solve: the particles, gravity, the picture shown. */
  private partsKey(): string { const fl = this.setup(), p = fl?.particles; return p ? JSON.stringify([p.kind, p.d, p.rho, p.walls, p.e, p.count, particleGravity(fl!), this.frameNow()]) : ""; }
  private partsBusy = false;
  private partsAgain = false;
  /** Asks the worker for the particle paths: from the openings the fluid enters through, or ahead of a wind tunnel's model. */
  private async askParticles() {
    const P = this.plots, res = this.fresh(), fl = this.setup(), pt = fl?.particles, sol = res?.sol;
    if (!P || P.lost || !res || !fl || !pt?.on || !sol) return;
    if (this.partsBusy) { this.partsAgain = true; return; }
    this.partsBusy = true;
    const key = this.partsKey(), g = particleGravity(fl), spec: ParticleSpec = { d: pt.d, rho: pt.rho, ...(g ? { g } : {}), ...(pt.walls === "bounce" ? { e: pt.e } : {}) };
    let seeds: number[] = [], exits: number[] = [], within: { lo: number[]; hi: number[] } | undefined;
    if (res.tun) {
      seeds = this.windSeeds(res.tun, sol, pt.count);
      const u = res.tun.setup.up, ground = res.tun.setup.ground !== "none" ? 2 * u.axis + (u.sign > 0 ? 0 : 1) : -1;
      exits = [0, 1, 2, 3, 4, 5].filter(f => f !== ground);
      within = this.plotSpan(sol);
    } else if (res.r) {
      const into = res.r.openings.map((o, i) => (o.q > 0 && res.lids[i] ? i : -1)).filter(i => i >= 0), total = into.reduce((a, i) => a + res.lids[i].area, 0);
      for (const i of into) { const l = res.lids[i]; seeds.push(...lidSeeds(l.o, l.n, l.r, Math.max(1, Math.round(pt.count * l.area / total)), 0.75 * res.r.h * 1e3, lidWithin(l))); }
    }
    try {
      const f = this.frameArg(), r = await this.client.particles(Float32Array.from(seeds), spec, { exits, ...(within ? { within } : {}), ...(f !== undefined ? { frame: f } : {}) });
      if (this.plots === P) { P.parts = r; P.partsKey = key; this.drawPlots(); this.host.render(); }
    } catch { if (this.plots === P) { P.lost = true; this.drawPlots(); this.host.legend(); } }
    this.partsBusy = false;
    if (this.partsAgain) { this.partsAgain = false; if (this.plots === P && P.partsKey !== this.partsKey()) await this.askParticles(); }
  }

  /** The cut plane and the streamlines on the model, seen through it. */
  private drawPlots() {
    for (const o of [...this.plotG.children]) {
      this.plotG.remove(o);
      const m = o as THREE.Mesh, mat = m.material as THREE.MeshBasicMaterial | undefined;
      m.geometry?.dispose(); mat?.map?.dispose(); mat?.dispose();
    }
    this.plotG.removeFromParent();
    const model = this.host.model(), res = this.fresh(), P = this.plots, sol = res?.sol, v = this.host.viewer;
    if (!model || !res || !sol || !P || P.lost || !this.plot.on || this.solving || cmTab() !== "simulation") { v.invalidate(); return; }
    // around a model the plots lie outside it, so the model hides what is behind it; inside a part they show through
    const outside = !!res.tun;
    model.frame.add(this.plotG);
    const [lo, hi] = this.plotRange(sol), span = hi - lo || 1, s = P.slice;
    if (this.plot.slice && s && s.n > 0) {
      const { na, nb } = s, pk = this.plotKind(sol), val = pk === "t" && s.t ? s.t : pk === "p" ? s.p : s.speed, px = new Uint8ClampedArray(4 * na * nb);
      for (let k = 0; k < na * nb; k++) if (val[k] === val[k]) { rampColor((val[k] - lo) / span, px, 4 * k, 255); px[4 * k + 3] = 235; }
      // points outside the fluid take a neighbour's colour (still see-through), so the edge does not fade to black
      for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) {
        const k = j * na + i;
        if (val[k] === val[k]) continue;
        const q = i > 0 && val[k - 1] === val[k - 1] ? k - 1 : i < na - 1 && val[k + 1] === val[k + 1] ? k + 1 : j > 0 && val[k - na] === val[k - na] ? k - na : j < nb - 1 && val[k + na] === val[k + na] ? k + na : -1;
        if (q >= 0) { px[4 * k] = px[4 * q]; px[4 * k + 1] = px[4 * q + 1]; px[4 * k + 2] = px[4 * q + 2]; }
      }
      const tex = new THREE.DataTexture(px, na, nb, THREE.RGBAFormat);
      tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
      const a = (s.axis + 1) % 3, b = (s.axis + 2) % 3, pos = new Float32Array(12), uv = new Float32Array(8), eu = 0.5 / na, ev = 0.5 / nb;
      [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([i, j], k) => { pos[3 * k + s.axis] = s.at; pos[3 * k + a] = i ? s.hi[0] : s.lo[0]; pos[3 * k + b] = j ? s.hi[1] : s.lo[1]; uv[2 * k] = i ? 1 - eu : eu; uv[2 * k + 1] = j ? 1 - ev : ev; });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); geo.setIndex([0, 1, 2, 0, 2, 3]);
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthTest: outside, depthWrite: false }));
      mesh.renderOrder = 2880; mesh.userData.flow = "slice"; mesh.raycast = () => {};
      this.plotG.add(mesh);
    }
    const S = P.surface, sk = this.surfKind();
    if (sk && S && S.v.n > 0) {
      const [a, b] = this.surfRange(), q = res.tun?.r.q || 1, val = sk === "layer" ? S.v.bl ?? S.v.p : sk === "shear" ? S.v.tau : sk === "yplus" ? S.v.yp : S.v.p, k = sk === "cp" ? 1 / q : 1, w = b - a || 1;
      const nv = S.mesh.pos.length / 3, col = new Float32Array(3 * nv), c = new THREE.Color(), rgb = [0, 0, 0];
      for (let i = 0; i < nv; i++) {
        if (val[i] !== val[i]) c.setRGB(0.6, 0.62, 0.65, THREE.SRGBColorSpace);
        else if (sk === "layer") { const x = val[i]; c.setRGB(BL_RGB[1][0] + x * (BL_RGB[0][0] - BL_RGB[1][0]), BL_RGB[1][1] + x * (BL_RGB[0][1] - BL_RGB[1][1]), BL_RGB[1][2] + x * (BL_RGB[0][2] - BL_RGB[1][2]), THREE.SRGBColorSpace); }
        else { rampColor((val[i] * k - a) / w, rgb); c.setRGB(rgb[0], rgb[1], rgb[2], THREE.SRGBColorSpace); }
        col[3 * i] = c.r; col[3 * i + 1] = c.g; col[3 * i + 2] = c.b;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(S.mesh.pos, 3)); geo.setAttribute("color", new THREE.BufferAttribute(col, 3)); geo.setIndex(new THREE.BufferAttribute(S.mesh.index, 1));
      // drawn just in front of the model's own faces
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
      mesh.renderOrder = 2870; mesh.userData.flow = "surface"; mesh.raycast = () => {};
      this.plotG.add(mesh);
    }
    const L = P.streams;
    if (this.plot.streams && L && L.counts.length) {
      let segs = 0;
      for (const n of L.counts) segs += n - 1;
      const pos = new Float32Array(6 * segs), col = new Float32Array(6 * segs), c = new THREE.Color(), rgb = [0, 0, 0], top = sol.range.v || 1, plain = this.plotKind(sol) !== "speed";
      let at = 0, k = 0;
      const put = (i: number) => {
        pos[k] = L.pts[4 * i]; pos[k + 1] = L.pts[4 * i + 1]; pos[k + 2] = L.pts[4 * i + 2];
        if (plain) c.setRGB(0.2, 0.22, 0.25, THREE.SRGBColorSpace); else { rampColor(L.pts[4 * i + 3] / top, rgb); c.setRGB(rgb[0], rgb[1], rgb[2], THREE.SRGBColorSpace); }
        col[k] = c.r; col[k + 1] = c.g; col[k + 2] = c.b; k += 3;
      };
      for (const n of L.counts) { for (let i = 0; i < n - 1; i++) { put(at + i); put(at + i + 1); } at += n; }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
      const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthTest: outside, depthWrite: false }));
      lines.renderOrder = 2885; lines.userData.flow = "streams"; lines.userData.lines = L.counts.length; lines.raycast = () => {};
      this.plotG.add(lines);
    }
    const Q = P.parts;
    if (this.partsOn() && this.plot.particles && Q && Q.counts.length && P.partsKey === this.partsKey()) {
      // paths in one colour apart from the streamlines; where a wall caught one, a dot
      let segs = 0, caught = 0;
      for (const n of Q.counts) segs += Math.max(0, n - 1);
      for (const f of Q.fate) if (f === 1) caught++;
      const pos = new Float32Array(6 * segs);
      let at = 0, k = 0;
      for (const n of Q.counts) { for (let i = 0; i < n - 1; i++) for (const j of [at + i, at + i + 1]) { pos[k++] = Q.pts[4 * j]; pos[k++] = Q.pts[4 * j + 1]; pos[k++] = Q.pts[4 * j + 2]; } at += n; }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: PARTICLE_COLOR, transparent: true, opacity: 0.9, depthTest: outside, depthWrite: false }));
      lines.renderOrder = 2886; lines.userData.flow = "particles"; lines.userData.lines = Q.counts.length; lines.raycast = () => {};
      this.plotG.add(lines);
      if (caught) {
        const ends = new Float32Array(3 * caught);
        for (let i = 0, c = 0; i < Q.fate.length; i++) if (Q.fate[i] === 1) { ends[c++] = Q.end[3 * i]; ends[c++] = Q.end[3 * i + 1]; ends[c++] = Q.end[3 * i + 2]; }
        const pg = new THREE.BufferGeometry();
        pg.setAttribute("position", new THREE.BufferAttribute(ends, 3));
        const dots = new THREE.Points(pg, new THREE.PointsMaterial({ color: PARTICLE_CAUGHT, size: 6, sizeAttenuation: false, depthTest: outside, depthWrite: false }));
        dots.renderOrder = 2887; dots.userData.flow = "caught"; dots.userData.n = caught; dots.raycast = () => {};
        this.plotG.add(dots);
      }
    }
    v.invalidate();
  }

  /** The plots' panel on the view: what is shown, the colour scale, where the cut plane is. Null = no panel. */
  private shownPlay = "";
  /** While a run plays or records, the legend stays as it is (seekFrame moves its slider): rebuilt at every picture, its Pause button could not be clicked. */
  legendSteady(): boolean {
    return (this.playing || this.recording) && this.shownPlay === `${this.playing}|${this.recording}` && !!document.querySelector('#sim-legend [data-a="fplay"]');
  }
  legendHtml(): string | null {
    const res = this.fresh();
    // the worker keeps one flow: another study's, or one read from the file, is handed to it first
    if (res?.saved && this.plot.on && !this.solving && !this.holds(res) && cmTab() === "simulation") { void this.hold(res).then(ok => { if (ok || !res.saved) this.plotSoon(); }); }
    const sol = res && (this.holds(res) || !res.saved) ? res.sol : null;
    if (!res || !sol || !this.plot.on || this.solving || cmTab() !== "simulation") return null;
    this.shownPlay = `${this.playing}|${this.recording}`;
    const lost = !!this.plots?.lost, pk = this.plotKind(sol), p = pk === "p", [lo, hi] = this.plotRange(sol), hot = sol.range.tmin !== undefined;
    const kilo = p && Math.max(Math.abs(lo), Math.abs(hi)) >= 1000, f = kilo ? 1e-3 : 1, unit = pk === "t" ? "°C" : p ? (kilo ? "kPa" : "Pa") : "m/s";
    const axis = this.plotAxis(sol), at = this.plotAt(sol), dis = lost ? " disabled" : "";
    return `<div class="ana-head"><select data-k="fkind" aria-label="${esc(t("Result"))}"${dis}><option value="speed"${pk === "speed" ? " selected" : ""}>${esc(t("Speed"))}</option><option value="p"${p ? " selected" : ""}>${esc(t("Pressure"))}</option>${hot ? `<option value="t"${pk === "t" ? " selected" : ""}>${esc(t("Temperature"))}</option>` : ""}</select>`
      + `<button class="sim-ib" data-a="fclose" title="${esc(t("Hide the plot"))}" aria-label="${esc(t("Hide the plot"))}">×</button></div>`
      + `<div class="ana-ramp" style="background:${RAMP_CSS}"></div><div class="ana-scale"><span data-v="min">${num(lo * f, 3)}</span><span>${unit}</span><span data-v="max">${num(hi * f, 3)}</span></div>`
      + (lost ? `<p class="ana-note" data-v="flost">${esc(t("Solve again to see the plots."))}</p>` : "")
      + this.timeLegend(dis)
      + `<label class="chk"><input type="checkbox" data-k="fslice"${this.plot.slice ? " checked" : ""}${dis} />${esc(t("Cut plane"))}</label>`
      + (this.plot.slice ? `<label class="ana-row"><span>${esc(t("Square to"))}</span><select data-k="faxis"${dis}>${AXES.map((x, i) => `<option value="${i}"${i === axis ? " selected" : ""}>${x}</option>`).join("")}</select></label>`
        + `<label class="ana-row flow-pos"><span>${esc(t("Position"))}</span><input type="range" data-k="fpos" min="0" max="1" step="0.005" value="${this.plot.pos}" aria-valuetext="${num(at, 3)} mm"${dis} /><output data-v="fat">${AXES[axis]} ${num(at, 3)} mm</output></label>` : "")
      + `<label class="chk" title="${esc(t(res.tun ? "Paths the air follows past the model" : "Paths the fluid follows from the openings it enters through"))}"><input type="checkbox" data-k="fstreams"${this.plot.streams ? " checked" : ""}${dis} />${esc(t("Streamlines"))}</label>`
      + (this.partsOn() ? `<label class="chk" title="${esc(t("Where the particles of the study's Particles section go"))}"><input type="checkbox" data-k="fparts"${this.plot.particles ? " checked" : ""}${dis} />${esc(t("Particle paths"))}</label>` : "")
      + (res.tun ? this.surfLegend(dis) : "");
  }

  /** The legend's row for a run in time: which picture (a slider with its time), Play and Save as GIF. */
  private timeLegend(dis: string): string {
    const tm = this.timed();
    if (!tm) return "";
    const n = tm.frames.length, i = this.frameNow() < 0 ? n - 1 : this.frameNow(), at = formatTime(tm.frames[i]);
    const play = this.playing ? t("Pause") : t("Play");
    return `<div class="ana-row flow-pos flow-time"><span>${esc(t("Time"))}</span><input type="range" data-k="fframe" min="0" max="${n - 1}" step="1" value="${i}" aria-label="${esc(t("Time"))}" aria-valuetext="${esc(at)}"${dis} /><output data-v="fframet">${esc(at)}</output></div>`
      + `<div class="ana-row flow-tbtns"><button class="btn small" data-a="fplay" aria-pressed="${this.playing}"${dis || (this.recording ? " disabled" : "")}>${esc(play)}</button>`
      + `<button class="btn small" data-a="fgif" title="${esc(t("Every picture of the run in one animated GIF, as the view shows it now"))}"${dis || (this.recording || this.playing ? " disabled" : "")}>${esc(this.recording ? t("Making the GIF…") : t("Save as GIF"))}</button></div>`;
  }

  /** Shows picture `i` of the run in time (−1 = the end) and asks for what it needs. */
  private seekFrame(i: number, redraw = true) {
    const tm = this.timed();
    if (!tm) return;
    const n = tm.frames.length;
    this.plot.frame = i < 0 || i >= n - 1 ? -1 : Math.round(i);
    const k = this.frameNow() < 0 ? n - 1 : this.frameNow(), at = formatTime(tm.frames[k]);
    const el = document.querySelector<HTMLInputElement>('#sim-legend [data-k="fframe"]'), out = document.querySelector<HTMLElement>('#sim-legend [data-v="fframet"]');
    if (el) { el.value = String(k); el.setAttribute("aria-valuetext", at); }
    if (out) out.textContent = at;
    // the chart's mark follows the picture shown
    const now = document.querySelector<SVGLineElement>("#sim-tree svg.sim-timechart line.now");
    if (now) {
      const a = tm.times[0], b = tm.times[tm.times.length - 1], x0 = 38, x1 = 310, x = (x0 + ((x1 - x0) * (tm.frames[k] - a)) / (b - a || 1)).toFixed(1);
      now.setAttribute("x1", x); now.setAttribute("x2", x);
    }
    if (redraw) this.plotSoon(); else { this.drawPlots(); }
  }

  /** Waits for every plot the shown picture needs. */
  private async loadFrame() {
    const idle = () => !this.sliceBusy && !this.surfBusy && !this.streamsBusy;
    for (let k = 0; k < 600 && !idle(); k++) await new Promise(r => setTimeout(r, 20));
    const sol = this.fresh()?.sol, P = this.plots, f = this.frameNow();
    if (!sol || !P || P.lost) return;
    if (this.plot.slice && !this.sliceFits(sol)) await this.askSlice();
    if (this.plot.streams && (!P.streams || P.streamsF !== f)) await this.askStreams();
    if (this.surfKind() && (!P.surface || P.surfF !== f)) await this.askSurface();
  }

  private stopPlay() { if (this.playing) { this.playing = false; this.host.legend(); } }

  /** Steps through the pictures at `playFps`, each shown once its plots are in; stops at the end. */
  private async play() {
    const tm = this.timed();
    if (!tm || this.playing || this.recording) return;
    const n = tm.frames.length;
    this.playing = true;
    if (this.frameNow() < 0) this.plot.frame = 0;
    this.host.legend();
    document.querySelector<HTMLElement>('#sim-legend [data-a="fplay"]')?.focus();
    while (this.playing && this.timed() === tm) {
      const t0 = performance.now();
      await this.loadFrame();
      this.drawPlots(); this.host.render();
      const left = 1000 / this.playFps - (performance.now() - t0);
      if (left > 0) await new Promise(r => setTimeout(r, left));
      if (!this.playing || this.timed() !== tm) break;
      const next = (this.frameNow() < 0 ? n - 1 : this.frameNow()) + 1;
      if (next >= n) break;
      this.seekFrame(next, false);
    }
    if (this.playing) { this.playing = false; this.host.legend(); document.querySelector<HTMLElement>('#sim-legend [data-a="fplay"]')?.focus(); }
  }

  /** Every picture of the run as an animated GIF of the view, with the time, the lift and the colour scale drawn in. */
  async recordGif(maxW = 640): Promise<Blob | null> {
    const tm = this.timed(), res = this.fresh(), sol = res?.sol, st = this.host.study(), doc = this.host.doc() as { name?: string } | null;
    if (!tm || !sol || !st || this.recording) return null;
    const v = this.host.viewer, src = v.renderer.domElement;
    if (!src.width || !src.height) return null;
    this.stopPlay();
    this.recording = true; this.host.legend();
    const was = this.plot.frame, n = tm.frames.length, k = Math.min(1, maxW / src.width);
    const c = document.createElement("canvas");
    c.width = Math.max(2, Math.round(src.width * k)); c.height = Math.max(2, Math.round(src.height * k));
    const g = c.getContext("2d", { willReadFrequently: true })!, frames: Uint8ClampedArray[] = [];
    const [lo, hi] = this.plotRange(sol), pk = this.plotKind(sol), kilo = pk === "p" && Math.max(Math.abs(lo), Math.abs(hi)) >= 1000, f = kilo ? 1e-3 : 1;
    const unit = pk === "t" ? "°C" : pk === "p" ? (kilo ? "kPa" : "Pa") : "m/s";
    // the second line: the lift in a tunnel, the flow of the first opening inside a model
    const fl0 = this.setup(), first = fl0 ? this.opens(fl0)[0] : undefined;
    const at = (time: number) => { let j = 0; while (j < tm.times.length - 1 && tm.times[j] < time) j++; return j; };
    const line2 = (time: number) => "cl" in tm ? `Cl ${num(tm.cl[at(time)], 3)}` : first && tm.q[0] ? `${first.name} ${formatOpeningValue(Math.abs(tm.q[0][at(time)]), "flow")}` : "";
    v.bareKeep = new Set([this.plotG]);
    try {
      for (let i = 0; i < n; i++) {
        this.plot.frame = i === n - 1 ? -1 : i;
        await this.loadFrame();
        this.drawPlots(); v.render();
        g.fillStyle = "#ffffff"; g.fillRect(0, 0, c.width, c.height);
        g.drawImage(src, 0, 0, c.width, c.height);
        g.fillStyle = "#111827"; g.font = `13px "DejaVu Sans", system-ui, sans-serif`; g.textBaseline = "top"; g.textAlign = "left";
        g.fillText(`${st.name} · ${formatTime(tm.frames[i])}`, 8, 8);
        g.fillText(line2(tm.frames[i]), 8, 26);
        const w = Math.min(160, c.width - 16), h = 10, x = 8, y = c.height - 28, rgb = [0, 0, 0];
        for (let q = 0; q < w; q++) { rampColor(q / (w - 1), rgb); g.fillStyle = `rgb(${Math.round(rgb[0] * 255)},${Math.round(rgb[1] * 255)},${Math.round(rgb[2] * 255)})`; g.fillRect(x + q, y, 1, h); }
        g.strokeStyle = "#111827"; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
        g.fillStyle = "#111827"; g.font = `11px "DejaVu Sans", system-ui, sans-serif`;
        g.textAlign = "left"; g.fillText(num(lo * f, 3), x, y + h + 2);
        g.textAlign = "right"; g.fillText(`${num(hi * f, 3)} ${unit}`, x + w, y + h + 2);
        frames.push(g.getImageData(0, 0, c.width, c.height).data);
      }
    } finally {
      v.bareKeep = null;
      this.recording = false;
      this.plot.frame = was;
      this.plotSoon();
    }
    const blob = new Blob([encodeGif(frames, c.width, c.height, gifDelays(n, this.playFps))], { type: "image/gif" });
    this.gifs++;
    this.lastGif = { bytes: blob.size, frames: n, w: c.width, h: c.height };
    download(blob, `${`${doc?.name ?? "model"}-${st.name}`.replace(/[\\/:*?"<>|]+/g, "_")}-flow.gif`);
    document.querySelector<HTMLElement>('#sim-legend [data-a="fgif"]')?.focus();
    return blob;
  }
  private lastGif: { bytes: number; frames: number; w: number; h: number } | null = null;

  /** The legend's part for the colours on the model itself: what they show and their own scale. */
  private surfLegend(dis: string): string {
    const sk = this.surfKind(), S = this.plots?.surface, [a, b] = this.surfRange();
    const opt = (v: string, label: string) => `<option value="${v}"${v === sk ? " selected" : ""}>${esc(t(label))}</option>`;
    return `<label class="ana-row flow-surf" title="${esc(t("What the colours on the model's own faces show"))}"><span>${esc(t("On the model"))}</span><select data-k="fsurf"${dis}>${opt("", "Nothing")}${opt("cp", "Pressure coefficient")}${opt("shear", "Wall shear")}${this.fresh()?.tun?.r.turbulent ? opt("yplus", "y⁺ of the wall cells") : ""}${this.fresh()?.tun?.r.transition ? opt("layer", "Boundary layer") : ""}</select></label>`
      + (sk === "layer" && S ? `<ul class="sim-ckey" data-v="blkey">${["Laminar", "Turbulent"].map((x, i) => `<li><i style="background:rgb(${BL_RGB[i].map(v => Math.round(255 * v)).join(",")})"></i>${esc(t(x))}</li>`).join("")}</ul>`
        : sk && S ? `<div class="ana-ramp" style="background:${RAMP_CSS}"></div><div class="ana-scale"><span data-v="smin">${num(a, 3)}</span><span translate="no">${sk === "shear" ? "Pa" : sk === "yplus" ? "y⁺" : "Cp"}</span><span data-v="smax">${num(b, 3)}</span></div>`
        : sk && !this.plots?.lost ? `<p class="ana-note" role="status" data-v="swait">${esc(t("Reading the surface…"))}</p>` : "");
  }

  /** A change in the plots' panel; `live` = while the slider moves (the panel is not drawn again, or the drag would end). */
  legendChange(el: HTMLInputElement | HTMLSelectElement, live = false): boolean {
    const k = el.dataset.k, sol = this.fresh()?.sol;
    if (!k || !sol) return false;
    if (k === "fframe") {
      this.stopPlay();
      this.seekFrame(Number(el.value) || 0);
      return true;
    }
    if (k === "fpos") {
      this.plot.pos = Math.max(0, Math.min(1, Number(el.value) || 0));
      const at = this.plotAt(sol), out = el.parentElement?.querySelector<HTMLElement>("[data-v=fat]");
      if (out) out.textContent = `${AXES[this.plotAxis(sol)]} ${num(at, 3)} mm`;
      el.setAttribute("aria-valuetext", `${num(at, 3)} mm`);
      void this.askSlice();
      if (!live) { this.host.legend(); document.querySelector<HTMLElement>('#sim-legend [data-k="fpos"]')?.focus(); }
      return true;
    }
    if (k === "fkind") this.plot.kind = el.value === "p" || el.value === "t" ? el.value : "speed";
    else if (k === "fslice") this.plot.slice = (el as HTMLInputElement).checked;
    else if (k === "faxis") { this.plot.axis = Math.max(0, Math.min(2, Number(el.value) || 0)); this.plot.pos = 0.5; }
    else if (k === "fstreams") this.plot.streams = (el as HTMLInputElement).checked;
    else if (k === "fparts") this.plot.particles = (el as HTMLInputElement).checked;
    else if (k === "fsurf") this.plot.surface = el.value === "cp" || el.value === "shear" || el.value === "yplus" || el.value === "layer" ? el.value : "";
    else return false;
    this.plotSoon();
    document.querySelector<HTMLElement>(`#sim-legend [data-k="${k}"]`)?.focus();
    return true;
  }

  legendClick(a: string | undefined): boolean {
    if (a === "fplay") { if (this.playing) { this.stopPlay(); document.querySelector<HTMLElement>('#sim-legend [data-a="fplay"]')?.focus(); } else void this.play(); return true; }
    if (a === "fgif") { void this.recordGif(); return true; }
    if (a !== "fclose") return false;
    this.stopPlay();
    this.setPlots(false);
    document.querySelector<HTMLElement>('#sim-tools [data-s="results"]')?.focus();
    return true;
  }

  private setPlots(on: boolean) { this.plot.on = on; this.plotSoon(); this.host.render(); }

  /** Where the last solve ran when Settings asked for the graphics card (FR-FSOL: desktop app only). */
  private cardHtml(): string {
    const c = this.result?.card;
    if (!c) return "";
    const card = `<span translate="no">${esc(c.name ?? "")}</span>`, why = c.why ? cardWhy(c.why) : "";
    const raw = c.why ? ` title="${esc(c.why)}"` : "";
    let text: string;
    if (c.redone) text = esc(t("The graphics card failed part-way ({why}), so the solve was made again on the processor.", { why }));
    else if (c.why && c.name && c.iterations > 0) text = esc(t("Started on the graphics card {card}, finished on the processor: {why}.", { why })).replace("{card}", card);
    else if (c.why) text = esc(t("Solved on the processor: {why}.", { why }));
    else if (c.checked !== null) text = esc(t("Solved on the graphics card {card}. Its first iterations agreed with the processor within {e}.", { e: c.checked.toExponential(1) })).replace("{card}", card);
    else text = esc(t("Solved on the graphics card {card}.")).replace("{card}", card);
    return `<p class="sim-note muted" data-v="fcard"${raw}>${text}</p>`;
  }

  private resultsHtml(st: Study, fl: FlowSetup): string {
    const head = `<div class="sim-sec sim-flowres"><h4>${esc(t("Results"))}</h4>`;
    if (this.solving) return head + `<p class="sim-run"><i class="spin" aria-hidden="true"></i><span class="sim-run-t" role="status">${esc(this.progressText(this.prog))}</span> <button class="btn small" data-a="stop">${esc(t("Stop"))}</button></p></div>`;
    const key = this.runKey(fl), why = this.notReady();
    const go = `<button class="btn small${why ? "" : " primary"}" data-a="fsolve"${why ? ` disabled title="${esc(why)}"` : ""}>${esc(t("Solve"))}</button>`;
    let html = head;
    if (this.error && this.error.key === key) html += `<p class="sim-prob" data-v="flowerr" role="alert">${esc(this.error.text)}</p>`;
    const res = this.result && this.result.study === st.id && (fl.type === "tunnel" ? !!this.result.tun : !!this.result.r) ? this.result : null;
    if (!res) return html + `<p class="sim-note muted" data-v="flownone">${esc(t("Not solved yet."))}${why ? ` ${esc(why)}${/[.!?]$/.test(why) ? "" : "."}` : ""}</p>${go}</div>`;
    const again = (stale: boolean) => (stale ? "" : go.replace(esc(t("Solve")) + "</button>", esc(t("Solve again")) + "</button>").replace(" primary", "")) + `</div>`;
    const stale = !this.isFresh(res, fl);
    // the fields of a very large flow are not kept: its numbers are, and Solve brings the plots back
    if (!stale && !res.saved && !this.holds(res)) html += `<p class="sim-note" data-v="flownofields">${esc(t("Only the numbers of this result are kept. Solve again to see its plots."))}</p>`;
    if (res.tun) return html + this.sweepResultsHtml(res.tun.sweep, stale) + this.tunnelResultsHtml(res.tun.r, res.tun.setup, fl, stale, go) + again(stale);
    if (!res.r) return html + `</div>`;
    const r = res.r;
    if (stale) html += `<p class="sim-prob" data-v="flowstale">${esc(t("Out of date: the model or the study changed."))} ${go}</p>`;
    if (!r.converged) html += `<p class="sim-note sim-flowwarn" data-v="flowopen">${esc(t("Not settled after {n} iterations: take these numbers as rough. Another grid level may settle it.", { n: r.iterations }))}</p>`;
    const flow = (q: number) => formatOpeningValue(Math.abs(q), "flow"), dd = (k: string, label: string, v: string, title = "") => `<dt>${esc(label)}</dt><dd data-v="${k}"${title ? ` title="${esc(title)}"` : ""}>${esc(v)}</dd>`;
    html += `<dl class="sim-kv${stale ? " stale" : ""}">`
      + (r.drop != null ? dd("fdrop", t("Pressure drop"), pressure(r.drop), t("Mean pressure where the fluid enters less where it leaves")) : "")
      + dd("fthrough", t("Flow through"), flow(r.qin))
      + dd("fmaxv", t("Highest speed"), `${num(r.maxSpeed, 3)} m/s`)
      + dd("fregime", t("Regime"), `${t(r.turbulent ? "Turbulent" : "Laminar")}, Re ${Math.round(Number(r.re.toPrecision(3))).toLocaleString()}`, t("Reynolds number at the fastest opening; above 2,300 the turbulence model (k-ω SST) runs"))
      + (r.heat ? dd("fheatw", t("Heat from the walls"), watts(r.heat.walls), t("What the walls give the fluid; the flow carries {w} out", { w: watts(r.heat.carried) }))
        + dd("ftrange", t("Fluid temperature"), t("{a} to {b} °C", { a: num(r.heat.tmin, 3), b: num(r.heat.tmax, 3) }), t("Coolest and warmest fluid; {m} °C on average", { m: num(r.heat.tmean, 3) })) : "")
      + `</dl>`;
    const temp = !!r.heat;
    html += `<table class="sim-flowtable${stale ? " stale" : ""}" aria-label="${esc(t("Flow at the openings"))}"><thead><tr><th>${esc(t("Opening"))}</th><th>${esc(t("Flow rate"))}</th>${temp ? "" : `<th>${esc(t("Speed"))}</th>`}<th>${esc(t("Pressure"))}</th>${temp ? `<th>${esc(t("Temperature"))}</th>` : ""}</tr></thead><tbody>`
      + this.opens(fl).map((o, i) => { const x = r.openings[i]; return x ? `<tr data-fo="${o.id}"><th scope="row" translate="no">${esc(o.name)}</th><td data-v="foq"${temp ? ` title="${esc(t("Mean speed {v} m/s", { v: num(x.v, 3) }))}"` : ""}>${esc(t(x.q >= 0 ? "{v} in" : "{v} out", { v: flow(x.q) }))}</td>${temp ? "" : `<td data-v="fov">${num(x.v, 3)} m/s</td>`}<td data-v="fop"${x.jump === undefined ? "" : ` title="${esc(t("Mean pressure just inside the opening {p}; outside it 0 Pa", { p: pressure(x.p) }))}"`}>${esc(x.jump === undefined ? pressure(x.p) : t(o.type === "fan" ? "fan adds {p}" : "vent takes {p}", { p: pressure(x.jump) }))}</td>${temp ? `<td data-v="fot">${x.t === undefined ? "" : `${num(x.t, 3)} °C`}</td>` : ""}</tr>` : ""; }).join("")
      + `</tbody></table>`;
    if (r.rotors?.length) html += this.rotorResultsHtml(r, fl, stale);
    if (r.time) html += this.flowTimeResultsHtml(r, fl, stale);
    if (r.fine?.parts) html += `<p class="sim-note muted" data-v="ffine">${esc(t("Cells of {s} mm around {n} small part that makes heat|Cells down to {s} mm around {n} small parts that make heat", { n: r.fine.parts, s: num(r.fine.size * 1e3, 2) }))}</p>`;
    if (r.fine?.short) html += `<p class="sim-note sim-flowwarn" data-v="ffineshort">${esc(t("{n} part that makes heat is under two cells across, so how the air cools it is less sure. A higher grid level gives it smaller cells.|{n} parts that make heat are under two cells across, so how the air cools them is less sure. A higher grid level gives them smaller cells.", { n: r.fine.short }))}</p>`;
    if (r.retried) html += `<p class="sim-note muted" data-v="fretry">${esc(t(r.retried > 1 ? "The first tries ran away, so this solve took small, careful steps and the plainer upwind convection: a little less sharp. A finer grid level often settles at once." : "The first try ran away, so this solve took smaller, careful steps. The answer is the same kind; it only took longer."))}</p>`;
    html += `<p class="sim-note muted" data-v="flowgrid">${esc(t("{cells} cells of {h} mm, {n} iterations, {s} s", { cells: r.cells.toLocaleString(), h: num(r.h * 1e3, 2), n: r.iterations, s: num(r.ms / 1000, 2) }))}</p>`;
    html += this.cardHtml();
    return html + again(stale);
  }

  /** Torque and power of each rotating body (FR-FBC-021). */
  private rotorResultsHtml(r: FlowRunResult, fl: FlowSetup, stale: boolean): string {
    const list = fl.rotors ?? [];
    return `<table class="sim-flowtable sim-rotortable${stale ? " stale" : ""}" aria-label="${esc(t("Rotating bodies"))}"><thead><tr><th>${esc(t("Rotating body"))}</th><th>${esc(t("Torque"))}</th><th>${esc(t("Power"))}</th></tr></thead><tbody>`
      + list.map((q, i) => { const x = r.rotors![i]; return x ? `<tr data-fr="${esc(q.id)}"><th scope="row" translate="no">${esc(q.name)}</th><td data-v="frtorque" title="${esc(t("What the fluid does to the body about its axis; it works against the turning when its sign is opposite to the speed"))}">${num(x.torque, 4)} N·m</td><td data-v="frpower" title="${esc(t("What the body gives the fluid: torque × angular speed"))}">${esc(watts(x.power))}</td></tr>` : ""; }).join("")
      + `</tbody></table><p class="sim-note muted" data-v="frfrozen">${esc(t("The rotating bodies stand where they are drawn while the fluid around them turns (frozen rotor): turned a little, a wheel with few blades can give a few per cent more or less."))}</p>`;
  }

  /** What a run in time adds inside a model (FR-FRES-020): each opening's mean, swing and period, and a chart of the flows. */
  private flowTimeResultsHtml(r: FlowRunResult, fl: FlowSetup, stale: boolean): string {
    const tr = r.time!, flow = (q: number) => formatOpeningValue(Math.abs(q), "flow");
    const tm = this.timed(), shown = tm ? tm.frames[this.frameNow() < 0 ? tm.frames.length - 1 : this.frameNow()] : undefined;
    let html = `<p class="sim-note muted" data-v="ftmean">${esc(t("Stepped in time for {end}. The table is over the last whole swings, from {a} to {b}; the numbers above are at the end.", { end: formatTime(tr.end), a: formatTime(tr.from), b: formatTime(tr.end) }))}</p>`;
    html += `<table class="sim-flowtable sim-ftimetable${stale ? " stale" : ""}" aria-label="${esc(t("Flow at the openings over time"))}"><thead><tr><th>${esc(t("Opening"))}</th><th>${esc(t("Mean flow"))}</th><th>${esc(t("Swings between"))}</th><th>${esc(t("Period"))}</th></tr></thead><tbody>`
      + this.opens(fl).map((o, i) => {
        if (tr.qMean[i] === undefined) return "";
        const a = Math.abs(tr.qMin[i]), b = Math.abs(tr.qMax[i]), lo = Math.min(a, b), hi = Math.max(a, b), still = hi - lo <= 1e-3 * Math.max(hi, 1e-12);
        return `<tr data-ft="${o.id}"><th scope="row" translate="no">${esc(o.name)}</th><td data-v="ftq">${esc(t(tr.qMean[i] >= 0 ? "{v} in" : "{v} out", { v: flow(tr.qMean[i]) }))}</td><td data-v="ftswing">${esc(still ? t("Steady") : t("{a} to {b}", { a: flow(lo), b: flow(hi) }))}</td><td data-v="ftper">${esc(tr.period[i] == null ? "–" : formatTime(tr.period[i]!))}</td></tr>`;
      }).join("") + `</tbody></table>`;
    html += `<dl class="sim-kv${stale ? " stale" : ""}"><dt>${esc(t("Time steps"))}</dt><dd data-v="ftsteps">${esc(t("{n} of {dt}", { n: tr.steps.toLocaleString(), dt: formatTime(tr.dt) }))}</dd></dl>`;
    if (tr.hard > 0) html += `<p class="sim-note sim-flowwarn" data-v="fthard">${esc(t("{n} steps did not settle within their iterations: the steps may be too long for this flow. A finer grid level makes them shorter.", { n: tr.hard }))}</p>`;
    const colors = ["#1c64d8", "#e03131", "#2f9e44", "#f08c00", "#7048e8", "#0c8599"];
    const lines = this.opens(fl).slice(0, colors.length).map((o, i) => ({ name: o.name, v: (tr.q[i] ?? []).map(q => q * 6e4), color: colors[i] })).filter(l => l.v.length);
    html += timeChartSvg(tr.times, lines, t("Flow at the openings over flow time, L/min (out below zero)"), tr.from, shown)
      + `<p class="sim-legline" aria-hidden="true">${lines.map(k => `<span><i style="background:${k.color}"></i><span translate="no">${esc(k.name)}</span></span>`).join("")}<span class="muted" translate="no">L/min</span></p>`
      + `<p><button class="btn small" data-a="fqcsv">${esc(t("Save the flows over time as CSV"))}</button></p>`;
    return html;
  }

  /** The point the shown moments are about (mm): the study's own choice, else the one the solve used. */
  private aboutOf(): [number, number, number] | null {
    const tun = this.result?.tun, tn = this.setup()?.tunnel;
    if (!tun) return null;
    return tn?.about ? momentCentre(tn, tun.lo, tun.hi) : tun.r.about ?? null;
  }
  /** What a run in time adds (FR-FRES-020): the swing of the forces, its frequency and a chart over time. */
  private timeResultsHtml(r: TunnelResult, stale: boolean): string {
    const tr = r.time!, c = (v: number) => num(v, 3);
    const span = (a: string, b: string) => a === b ? t("Steady at {v}", { v: a }) : t("{a} to {b}", { a, b });
    const dd = (k: string, label: string, v: string, title = "") => `<dt>${esc(label)}</dt><dd data-v="${k}"${title ? ` title="${esc(title)}"` : ""}>${esc(v)}</dd>`;
    const tm = this.timed(), shown = tm ? tm.frames[this.frameNow() < 0 ? tm.frames.length - 1 : this.frameNow()] : undefined;
    let html = `<p class="sim-note muted" data-v="ttmean">${esc(t("Stepped in time for {end}. The forces below are means over the second half, from {a} to {b}.", { end: formatTime(tr.end), a: formatTime(tr.from), b: formatTime(tr.end) }))}</p>`;
    html += `<dl class="sim-kv${stale ? " stale" : ""}">`
      + (tr.st !== null && tr.freq !== null
        ? dd("tst", t("Strouhal number"), c(tr.st), t("Frequency × reference length / wind speed")) + dd("tfreq", t("Swing frequency"), `${num(tr.freq, 3)} Hz`, t("Of the lift, from its crossings of its mean"))
        : dd("tst", t("Strouhal number"), t("None: the lift does not swing"), t("A finer grid level or a longer flow time may start it swinging, or the flow settles")))
      + dd("tcdrange", t("Drag coefficient swings"), span(c(tr.cdMin), c(tr.cdMax)))
      + dd("tclrange", t("Lift coefficient swings"), span(c(tr.clMin), c(tr.clMax)), t("Root mean square {r}", { r: c(tr.clRms) }))
      + dd("tsteps", t("Time steps"), t("{n} of {dt}", { n: tr.steps.toLocaleString(), dt: formatTime(tr.dt) }))
      + `</dl>`;
    if (tr.hard > 0) html += `<p class="sim-note sim-flowwarn" data-v="thard">${esc(t("{n} steps did not settle within their iterations: the steps may be too long for this flow. A finer grid level makes them shorter.", { n: tr.hard }))}</p>`;
    const lines = [{ name: "Cd", v: tr.cd, color: "#e03131" }, { name: "Cl", v: tr.cl, color: "#1c64d8" }];
    if (tr.cs.some(v => Math.abs(v) > 1e-3)) lines.push({ name: "Cs", v: tr.cs, color: "#2f9e44" });
    html += timeChartSvg(tr.times, lines, t("Force coefficients over flow time"), tr.from, shown)
      + `<p class="sim-legline" aria-hidden="true">${lines.map(k => `<span><i style="background:${k.color}"></i><span translate="no">${k.name}</span></span>`).join("")}</p>`
      + `<p><button class="btn small" data-a="ttcsv">${esc(t("Save the forces over time as CSV"))}</button></p>`;
    return html;
  }
  /** The forces of a solved wind tunnel study (FR-FRES-006). */
  /** The sweep's curve: a table of the runs, a chart of the coefficients and the CSV. */
  private sweepResultsHtml(sw: { what: SweepWhat; rows: SweepRow[] } | undefined, stale: boolean): string {
    if (!sw || sw.rows.length < 2) return "";
    const to = this.aboutOf();
    if (to) sw = { what: sw.what, rows: sweepAbout(sw.rows, to) };
    const c = (v: number) => num(v, 3), u = this.sweepUnit(sw.what), name = this.sweepLabel(sw.what), speed = sw.what === "speed";
    // a speed sweep on a part gives no lift or side force worth a column unless there is some
    const cols: { k: "cd" | "cl" | "cs" | "cm"; label: string; title: string; color: string }[] = [
      { k: "cd", label: "Cd", title: t("Drag"), color: "#e03131" }, { k: "cl", label: "Cl", title: t("Lift"), color: "#1c64d8" },
      { k: "cs", label: "Cs", title: t("Side force"), color: "#2f9e44" }, { k: "cm", label: "Cm", title: tAs("Pitch", "Pitch (moment)"), color: "#f08c00" }];
    const loose = sw.rows.some(r => !r.converged);
    let html = `<table class="sim-flowtable sim-sweeptable${stale ? " stale" : ""}" aria-label="${esc(t("Sweep: {what}", { what: name }))}"><thead><tr><th scope="col" title="${esc(name)}">${esc(t(speed ? "Speed" : "Angle"))}, <span translate="no">${u}</span></th>${cols.map(k => `<th scope="col" title="${esc(k.title)}" translate="no">${k.label}</th>`).join("")}</tr></thead><tbody>`
      + sw.rows.map((r, i) => `<tr data-sw="${i}"><th scope="row">${num(r.v, 4)}${r.converged ? "" : `<span title="${esc(t("Did not settle: a mean"))}"> ~</span>`}</th>${cols.map(k => `<td data-v="sw${k.k}">${c(r[k.k])}</td>`).join("")}</tr>`).join("")
      + `</tbody></table>`;
    html += sweepChartSvg(sw.rows.map(r => r.v), cols.map(k => ({ name: k.label, v: sw.rows.map(r => r[k.k]), color: k.color })), t("Coefficients over the {what}", { what: name.toLowerCase() }))
      + `<p class="sim-legline" aria-hidden="true">${cols.map(k => `<span><i style="background:${k.color}"></i><span translate="no">${k.label}</span></span>`).join("")}</p>`;
    if (loose) html += `<p class="sim-note muted" data-v="swloose">${esc(t("Runs marked ~ did not settle: their values are means over the last iterations."))}</p>`;
    const lastV = sw.rows[sw.rows.length - 1].v;
    html += `<p><button class="btn small" data-a="sweepcsv">${esc(t("Save the curve as CSV"))}</button></p>`
      + `<p class="sim-note muted" data-v="swlast">${esc(t("The tables below and the plots are of the last run, {v}.", { v: `${num(lastV, 4)}${speed ? " " : ""}${u}` }))}</p>`;
    return html;
  }

  private tunnelResultsHtml(r: TunnelResult, tn: TunnelStudy, fl: FlowSetup, stale: boolean, go: string): string {
    let html = "";
    if (stale) html += `<p class="sim-prob" data-v="flowstale">${esc(t("Out of date: the model or the study changed."))} ${go}</p>`;
    const c = (v: number) => num(v, 3), pm = "±";
    if (r.retried) html += `<p class="sim-note" data-v="tretry">${esc(t("The first run did not hold, so this one was made with more numerical damping: expect the drag a little high. A larger tunnel or the next grid level avoids that."))}</p>`;
    if (r.half) html += `<p class="sim-note muted" data-v="thalf">${esc(t("Half of the model was solved beside the symmetry plane; the forces and moments are for the whole model."))}</p>`;
    if (r.time) html += this.timeResultsHtml(r, stale);
    else if (!r.converged) html += `<p class="sim-note sim-flowwarn" data-v="tmean">${esc(r.averaged ? t("The flow does not settle (its wake sheds): the forces are means over the last {n} iterations, and the drag coefficient swings {pm}{s} about its mean.", { n: r.averaged, pm, s: c(r.cdSwing) }) : t("Not settled after {n} iterations: take these numbers as rough. Another grid level may settle it.", { n: r.iterations }))}</p>`;
    const row = (k: string, label: string, title: string, f: number, co: string, cv: number) =>
      `<tr data-tf="${k}"><th scope="row" title="${esc(title)}">${esc(label)}</th><td data-v="tforce">${esc(force(f))}</td><td data-v="tcoef"><span translate="no">${co}</span> ${c(cv)}</td></tr>`;
    const mrow = (k: string, label: string, title: string, m: number, cm: number) =>
      `<tr data-tm="${k}"><th scope="row" title="${esc(title)}">${esc(label)}</th><td data-v="tmoment">${esc(moment(m))}</td><td data-v="tmcoef">${c(cm)}</td></tr>`;
    const ang = tunnelAngle(tn), ax = windAxes({ wind: tn.wind, up: tn.up, angle: ang }), wind = ax.wind, up = ax.lift, side = ax.side;
    if (ang) html += `<p class="sim-note muted" data-v="tangle">${esc(t("Wind at {a}° of attack and {b}° of side-slip. Drag is along the wind itself, lift and side force square to it.", { a: num(ang.attack, 2), b: num(ang.slip, 2) }))}</p>`;
    const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const at = this.aboutOf() ?? r.about ?? [0, 0, 0], live = this.setup()?.tunnel?.about, M = r.about ? momentAt(r.force, r.moment, r.about, at) : r.moment, kM = 1 / (r.q * r.area * r.length || 1);
    const where = live === "origin" ? t("Moments are taken about the origin.") : live ? t("Moments are taken about the point {p} mm.", { p: at.map(v => num(v, 5)).join(", ") }) : t("Moments are taken about the middle of the model's box.");
    html += `<table class="sim-flowtable sim-forcetable${stale ? " stale" : ""}" aria-label="${esc(t("Forces on the model"))}"><thead><tr><th><span class="sr-only">${esc(t("Direction"))}</span></th><th>${esc(t("Force"))}</th><th>${esc(t("Coefficient"))}</th></tr></thead><tbody>`
      + row("drag", t("Drag"), t("Along the wind"), r.drag, "Cd", r.cd)
      + row("lift", t("Lift"), t("Along up ({d}); negative = downforce", { d: dirLabel(tn.up) }), r.lift, "Cl", r.cl)
      + row("side", t("Side force"), t("Across the wind and up"), r.side, "Cs", r.cs)
      + `</tbody></table>`
      + `<table class="sim-flowtable sim-momenttable${stale ? " stale" : ""}" aria-label="${esc(t("Moments on the model"))}"><thead><tr><th><span class="sr-only">${esc(t("Axis"))}</span></th><th>${esc(t("Moment"))}</th><th>${esc(t("Coefficient"))}</th></tr></thead><tbody>`
      + mrow("roll", t("Roll"), t("About the wind's direction"), dot(M, wind), dot(M, wind) * kM)
      + mrow("yaw", t("Yaw"), t("About up ({d})", { d: dirLabel(tn.up) }), dot(M, up), dot(M, up) * kM)
      + mrow("pitch", tAs("Pitch", "Pitch (moment)"), t("About the direction across the wind"), dot(M, side), dot(M, side) * kM)
      + `</tbody></table><p class="sim-note muted" data-v="tabout">${esc(where)}</p>`
      + `<details class="sim-axes"${this.axesOpen ? " open" : ""}><summary>${esc(t("In the model's axes"))}</summary><table class="sim-flowtable sim-axestable${stale ? " stale" : ""}" aria-label="${esc(t("Forces and moments in the model's axes"))}"><thead><tr><th><span class="sr-only">${esc(t("Axis"))}</span></th><th scope="col">${esc(t("Force"))}</th><th scope="col">${esc(t("Moment"))}</th></tr></thead><tbody>`
      + [0, 1, 2].map(a => `<tr data-ta="${AXES[a]}"><th scope="row" translate="no">${AXES[a]}</th><td data-v="taforce">${esc(force(r.force[a]))}</td><td data-v="tamoment">${esc(moment(M[a]))}</td></tr>`).join("")
      + `</tbody></table></details>`;
    if (r.bodies && r.bodies.length > 1) {
      const co = (b: { cd: number; cl: number; cs: number }) => `Cd ${c(b.cd)}, Cl ${c(b.cl)}, Cs ${c(b.cs)}`;
      html += `<h5 class="sim-sub">${esc(t("By body"))}</h5><table class="sim-flowtable sim-bodytable${stale ? " stale" : ""}" aria-label="${esc(t("Forces on each body"))}"><thead><tr><th scope="col">${esc(t("Body"))}</th><th scope="col">${esc(t("Drag"))}</th><th scope="col">${esc(t("Lift"))}</th><th scope="col">${esc(t("Side force"))}</th>${r.transition ? `<th scope="col" title="${esc(t("Share of the body's surface under a laminar boundary layer"))}">${esc(t("Laminar share"))}</th>` : ""}</tr></thead><tbody>`
        + r.bodies.map((b, i) => `<tr data-tb="${i}" title="${esc(co(b))}"><th scope="row" translate="no">${esc(b.name)}</th><td data-v="tbdrag">${esc(force(b.drag))}</td><td data-v="tblift">${esc(force(b.lift))}</td><td data-v="tbside">${esc(force(b.side))}</td>${r.transition ? `<td data-v="tblam">${Math.round(100 * (b.laminar ?? 0))} %</td>` : ""}</tr>`).join("")
        + `</tbody></table><p class="sim-note muted" data-v="tbnote">${esc(t("The coefficients of each body (in the rows' tips) use the study's reference area."))}</p>`;
    }
    const share = r.cd ? Math.round(100 * r.cdPressure / r.cd) : 0;
    const dd = (k: string, label: string, v: string, title = "") => `<dt>${esc(label)}</dt><dd data-v="${k}"${title ? ` title="${esc(title)}"` : ""}>${esc(v)}</dd>`;
    html += `<dl class="sim-kv${stale ? " stale" : ""}">`
      + dd("tsplit", t("Drag from pressure"), `${share} %`, t("The rest is friction on the surface: Cd {p} from pressure, {f} from friction", { p: c(r.cdPressure), f: c(r.cdFriction) }))
      + dd("tref", t("Reference area"), formatArea(r.area), tn.area ? t("Typed; the frontal area is {a}", { a: formatArea(r.frontal) }) : t("The frontal area: the model's shadow along the wind"))
      + dd("treflen", t("Reference length"), formatLength(r.length), t("For the Reynolds number and the moment coefficients"))
      + dd("fregime", t("Regime"), `${t(r.turbulent ? "Turbulent" : "Laminar")}, Re ${Math.round(Number(r.re.toPrecision(3))).toLocaleString()}`, t("Reynolds number of the reference length; above 2,000 the turbulence model (k-ω SST) runs"))
      + (r.transition ? dd("tlam", t("Laminar surface"), `${Math.round(100 * r.transition.laminar)} %`, t("Share of the model's surface under a laminar boundary layer, at air turbulence {tu} %; the Boundary layer colours on the model show where", { tu: num(tn.layer?.tu ?? DEFAULT_TU, 3) })) : "")
      + dd("fmaxv", t("Highest speed"), `${num(r.maxSpeed, 3)} m/s`)
      + dd("tblockr", t("Blockage"), `${num(100 * r.blockage, 2)} %`, t("Frontal area over the tunnel's cross-section; under 3 % the tunnel's walls do not squeeze the flow"))
      + `</dl>`;
    if (r.blockage > BLOCKAGE_LIMIT) html += `<p class="sim-note sim-flowwarn" data-v="tblockres">${esc(t("Blockage is above 3 %: the drag reads high. Give the tunnel more room to the sides and above."))}</p>`;
    if (tn.speed / soundSpeed(fl.fluid) > MACH_LIMIT) html += `<p class="sim-note sim-flowwarn" data-v="tmachres">${esc(t("Above Mach 0.3 the air is compressed noticeably; this study does not count that, so take the forces as rough."))}</p>`;
    if (r.yplus) {
      const y = r.yplus, bad = y.between + y.over > 0.2;
      html += `<p class="sim-note ${bad ? "sim-flowwarn" : "muted"}" data-v="typlus">${esc(bad
        ? t("Friction is less sure here: on {b} % of the surface the cells at the wall sit between the two layers of the boundary layer (y⁺ 5 to 30){o}. The next grid level brings them closer; the y⁺ colours on the model show where.", { b: Math.round(100 * y.between), o: y.over > 0.005 ? t(" and on {o} % beyond it (above 300)", { o: Math.round(100 * y.over) }) : "" })
        : t("Wall cells reach y⁺ {m}.", { m: num(y.max, 3) }))}</p>`;
    }
    if (r.turbulent) {
      const fine = (fl.level ?? DEFAULT_LEVEL) >= 7, tr = r.transition;
      const text = tr
        ? (fine
          ? t("Free transition, streamlined shapes: drag reads about 1.5 times that of a smooth wing in clean air, lift a few per cent low, and the transition point lands within a tenth of the chord on half of the sides (checked on 24 NACA profiles). A sharp nose at an angle may be taken as turbulent from the front.")
          : t("Free transition needs grid level 7: at this level the cells are too coarse to follow the laminar layer, and drag of streamlined shapes reads 2 to 3 times that of a smooth wing in clean air."))
        : (fine
          ? t("Streamlined shapes: lift reads a few per cent low and drag about twice that of a smooth wing in clean air, or 15 to 50 % above a fully turbulent one (checked on 24 NACA profiles). Free transition in the Wind section brings drag closer.")
          : t("Streamlined shapes at this grid level: drag reads 2 to 4 times that of a smooth wing in clean air and lift up to 15 % low. Grid level 7 halves the drag error."));
      html += `<p class="sim-note muted" data-v="tslim">${esc(text)} <button type="button" class="sim-helplink" data-help-topic="accuracy">${esc(t("How this was checked"))}</button></p>`;
      if (tr && (tr.bubble ?? 0) > 0.1) html += `<p class="sim-note sim-flowwarn" data-v="tbluff">${esc(t("Low Reynolds number for free transition: a laminar layer that leaves the surface here stays off it for more than a tenth of the model's length. The grid cannot hold such a wake open, so drag of round shapes reads far too low (a sphere at Re 100,000: 0.06 against 0.47 measured)."))}</p>`;
    }
    if (r.pockets) html += `<p class="sim-note muted" data-v="tpockets">${esc(t("{n} closed cavity inside the model holds no air|{n} closed cavities inside the model hold no air", { n: r.pockets }))}</p>`;
    html += `<p class="sim-note muted" data-v="flowgrid">${esc(t("{cells} cells of {h} mm, {n} iterations, {s} s", { cells: r.cells.toLocaleString(), h: num(r.h * 1e3, 2), n: r.iterations, s: num(r.ms / 1000, 2) }))}</p>`;
    html += this.cardHtml();
    return html;
  }

  // ---------- bar, tree, panel ----------

  /** The flow commands of the Simulation bar (between the analysis switch and the Solve group). */
  barHtml(btn: (id: string, label: string, title: string, o?: { on?: boolean; dis?: boolean; why?: string }) => string, group: (label: string, inner: string) => string, sep: string, busy: boolean, away: boolean): string {
    const not = away ? t("Start a flow study first") : this.notReady();
    const solve = this.solving ? btn("stop", t("Stop"), t("Stop the analysis")) : btn("solve", t("Solve"), t("Run the analysis: flow rates, speeds and the pressure drop"), { dis: busy || !!not, why: not });
    const why = away ? t("Start a flow study first") : "", dis = busy || away;
    const o = (k: OpeningKind, label: string, tip: string) => btn(k, t(label), t(tip), { dis, why, on: this.want === k });
    const study = group(t("Study"), btn("newflow", t("New study"), t("New flow study: the flow of a liquid or gas through the model, its pressure drop and flow rates"), { dis: busy })
      + btn("newtunnel", t("Wind tunnel"), t("New wind tunnel study: air blown over the model, its drag, lift and side force"), { dis: busy })
      + (this.host.doc()?.studies?.some(x => x.kind === "thermal") ? btn("fromthermal", t("From thermal study"), t("New flow study of the air around or inside the part, with the heat of its thermal study: the walls take its temperatures and it takes the flow's film"), { dis: busy }) : "")
      + btn("fluid", tAs("Fluid", "Fluid (flow)"), t("The fluid of the study: water, air, oil or your own"), { dis, why }));
    const solved = group(t("Solve"), solve + btn("results", t("Results"), t("Show or hide the plots on the model: the cut plane and the streamlines"), { on: this.plot.on && !!this.fresh(), dis: busy || !this.fresh(), why: away ? why : this.fresh() ? "" : t("Solve the study first") }));
    if (!away && this.tunnel()) return study + sep + group(t("Tunnel"), btn("wind", t("Wind"), t("The wind's speed and direction"), { dis }) + btn("tzoom", t("Show tunnel"), t("Zoom out to the whole tunnel, or back to the model"), { dis, on: this.zoomed })) + sep + solved;
    return study
      + sep + group(t("Openings"), o("inflow", "Inlet flow rate", "An opening the fluid enters through, by flow rate (L/min, m³/h). Then click the hole on the model.")
        + o("invel", "Inlet velocity", "An opening the fluid enters through, by mean speed (m/s). Then click the hole on the model.")
        + o("pressure", "Outlet", "An opening at a pressure: open to the atmosphere by default (0 Pa). Then click the hole on the model.")
        + o("fanin", "Fan", "A fan in an opening, by the two numbers of its data sheet: highest pressure and free flow. Then click the hole on the model.")
        + o("vent", "Grille", "A vent or grille open to the air around: the flow through it loses pressure by how much of it is open. Then click the hole on the model.")
        + btn("air", t("Air inside"), t("A closed enclosure with no openings: warm walls alone move its air. Then click a wall of the enclosure."), { dis, why, on: this.airWant }))
      + sep + group(t("Bodies"), btn("porous", t("Porous body"), t("A body of the part the fluid flows through, such as a filter or foam: its pressure drop from one or two measured points"), { dis: dis || !!this.porousOff(), why: why || this.porousOff(), on: !!this.pedit })
        + btn("rotor", t("Rotating body"), t("A body of the part that turns, such as a fan wheel, an impeller or a stirrer: its turning speed and axis; the results give its torque and power"), { dis: dis || !!this.rotorOff(), why: why || this.rotorOff(), on: !!this.redit }))
      + sep + group(t("Heat"), btn("wallheat", t("Wall heat"), t("Faces the fluid touches with a heat of their own: a set temperature, a heat or insulation. Then click the faces on the model."), { dis, why, on: !!this.wedit }))
      + sep + group(t("Region"), btn("region", t("Show region"), t("Show the fluid region"), { dis: dis || !this.closed(), why: why || (this.closed() ? "" : t("The fluid region is not closed yet")), on: this.showRegion && this.closed() }))
      + sep + solved;
  }

  /** The start card of the flow analysis (no flow study yet). */
  emptyHtml(choice: (a: string, label: string, what: string, primary: boolean) => string): string {
    return `<p>${esc(t("A flow study finds how a liquid or gas runs through the model or around it: flow rates, speeds, the pressure it takes and the forces it puts on the model."))}</p>`
      + choice("newflow", t("New flow study"), t("Through the part: pipes, valves, ducts, enclosures."), true)
      + choice("newtunnel", t("New wind tunnel study"), t("Around the part: drag, lift and side force in a stream of air."), false)
      + (this.host.doc()?.studies?.some(x => x.kind === "thermal") ? choice("fromthermal", t("Flow from the thermal study"), t("The air that cools the part: walls at the part's temperatures, the film back to the part."), false) : "");
  }

  private regionHtml(fl: FlowSetup): string {
    const c = this.check, n = this.opens(fl).length, air = !n && !!fl.inside;
    let cls = "", text = "", extra = "";
    if (!n && !air) text = t("Click the openings on the model: the holes the fluid goes in and out through. A closed enclosure: Air inside.");
    else if (!c || c.state === "checking") { cls = "busy"; text = t("Checking the fluid region…"); }
    else if (c.state === "error") { cls = "bad"; text = t("The fluid region could not be checked: {why}", { why: c.text }); }
    else if (c.gone.length) { cls = "bad"; text = t("An opening lost its place on the model: open it and click its hole again."); }
    else if (c.r.leak && air) { cls = "bad"; text = t("Not closed: the air there runs on to the outside along the red line. Click a wall with a closed space behind it, or close the gap in the model."); extra = `<button class="btn small" data-a="leakzoom">${esc(t("Zoom to the leak"))}</button>`; }
    else if (c.r.leak) {
      cls = "bad";
      text = t(n === 1 ? "Not closed yet: the fluid still gets out along the red line. Click the opening it leaves through." : "Not closed: the fluid gets out of the model along the red line. Click that opening too, or close the gap in the model.");
      extra = `<button class="btn small" data-a="leakzoom">${esc(t("Zoom to the leak"))}</button>`;
    } else if (!(c.r.volume > 0)) { cls = "bad"; text = t(air ? "No air found there: click a wall with a closed space behind it." : "No fluid region found: the model has no cavity behind these openings."); }
    else if (this.aloneNames().length) {
      cls = "bad";
      text = t("{names} is a dead end: no other opening is joined to it. Delete it, or click the other end of its passage.|{names} are dead ends: no other opening is joined to them. Delete them, or click the other ends of their passages.", { n: this.aloneNames().length, names: this.aloneNames().join(", ") });
    }
    else {
      cls = "ok";
      text = air ? t("Closed enclosure: {v} of air", { v: formatVolume(c.r.volume) }) : t("Closed: {v}, {n} opening|Closed: {v}, {n} openings", { v: formatVolume(c.r.volume), n });
      if (c.r.pockets) extra = `<p class="sim-note muted" data-v="pockets">${esc(t("{n} closed pocket is not part of the flow ({v})|{n} closed pockets are not part of the flow ({v})", { n: c.r.pockets, v: formatVolume(c.r.pocketVolume) }))}</p>`;
    }
    return `<div class="sim-sec sim-region"><h4>${esc(t("Region"))}</h4><p class="sim-regline ${cls}" data-v="region" data-state="${cls || "empty"}" role="status">${esc(text)}</p>${extra}</div>`;
  }

  /** The flow study's sections of the Study tab, in set-up order. */
  treeHtml(st: Study): string {
    const fl = st.flow;
    if (!fl) return "";
    if (this.badsOf !== st.id) { this.badsOf = st.id; this.bads.clear(); }
    const f = fl.fluid, lib = FLUIDS.find(x => x.name === f.name && !f.custom);
    const level = fl.level ?? DEFAULT_LEVEL, busy = this.host.busy() ? " disabled" : "";
    const fluid = `<div class="sim-sec sim-fluid"><h4>${esc(tAs("Fluid", "Fluid (flow)"))}</h4>`
      + `<label class="pm-field sim-fluidpick"><select data-k="fluid" aria-label="${esc(tAs("Fluid", "Fluid (flow)"))}"${busy}>${FLUIDS.map(x => `<option value="${esc(x.name)}"${lib === x ? " selected" : ""}>${esc(t(x.name))}</option>`).join("")}<option value="@custom"${lib ? "" : " selected"}>${esc(t("My own fluid…"))}</option></select></label>`
      + (lib ? `<dl class="sim-kv"><dt>${esc(t("Density"))}</dt><dd data-v="frho">${num(f.rho)} kg/m³</dd><dt>${esc(t("Viscosity"))}</dt><dd data-v="fmu">${num(f.mu * 1e3)} mPa·s</dd></dl><p class="sim-note muted">${esc(t("Values at 20 °C."))}</p>`
        : `<label class="pm-field"><span>${esc(t("Name"))}</span><input type="text" data-k="fname" value="${esc(f.name)}" spellcheck="false" translate="no"${busy} /></label>`
          + `<label class="pm-field"><span>${esc(t("Density"))}</span><span class="pm-in"><input type="text" inputmode="decimal" data-k="frho"${this.fv("frho", num(f.rho))} spellcheck="false"${busy} /><span class="muted">kg/m³</span></span></label>${this.fm("frho")}`
          + `<label class="pm-field"><span>${esc(t("Viscosity"))}</span><span class="pm-in"><input type="text" inputmode="decimal" data-k="fmu"${this.fv("fmu", num(f.mu * 1e3), "sim-fmu-help")} spellcheck="false"${busy} /><span class="muted">mPa·s</span></span></label>${this.fm("fmu")}<p class="sim-note muted" id="sim-fmu-help">${esc(t("Dynamic viscosity: water 1, air 0.018, light oil 30 to 100 mPa·s"))}</p>`)
      + `</div>`;
    const accuracy = `<div class="sim-sec sim-acc"><h4>${esc(t("Accuracy"))}</h4><label class="pm-field" title="${esc(t(fl.type === "tunnel" ? "Cells along the model, 12 at level 1 to 96 at level 7: more cells follow the flow closer and take longer" : "Cells across the smallest opening: more cells follow the flow closer and take longer"))}"><span>${esc(t("Grid level"))}</span><select data-k="flevel"${busy}>${[1, 2, 3, 4, 5, 6, 7].map(n => `<option value="${n}"${n === level ? " selected" : ""}>${n}${n === 1 ? ` (${esc(t("coarse, fast"))})` : n === 7 ? ` (${esc(t("fine, slow"))})` : ""}</option>`).join("")}</select></label></div>`;
    if (fl.type === "tunnel") return fluid + this.tunnelHtml(fl, busy) + accuracy + this.resultsHtml(st, fl) + this.particlesHtml(fl, busy);
    const gone = new Set(this.check?.state === "done" ? this.check.gone : []);
    const fo = this.fanOpenings(fl);
    const fanRow = (o: FlowOpening) => {
      const l = this.lidShown(o), dir = drivesIn(o) ? t("Toolbox fan, blows in") : t("Toolbox fan, blows out");
      const meta = [dir, l ? `Ø ${num(2 * l.r, 3)} mm` : ""].filter(Boolean).join(" · ");
      return `<li class="sim-row sim-fanrow" data-id="${esc(o.id)}" title="${esc(t("Set by the fan in the assembly: move, turn or replace it there"))}"><span class="sim-name" translate="no"><i class="sim-dot ${drivesIn(o) ? "fin" : "fout"}" aria-hidden="true"></i><span>${esc(o.name)}</span></span><span class="sim-meta" data-v="fanmeta">${esc(meta)}</span></li>`;
    };
    const row = (o: FlowOpening) => {
      if (o.comp) return fanRow(o);
      const by = fo.covered.get(o.id);
      if (by) return `<li class="sim-row off" data-id="${o.id}"><button class="sim-name" data-a="oedit" translate="no" title="${esc(t("Edit {name}", { name: o.name }))}" aria-label="${esc(t("Edit {name}", { name: o.name }))}"><i class="sim-dot" aria-hidden="true"></i><span>${esc(o.name)}</span></button><span class="sim-meta" data-v="fancovered">${esc(t("not used: the fan {name} sits on this hole", { name: by }))}</span><button class="sim-ib" data-a="odel" title="${esc(t("Delete {name}", { name: o.name }))}" aria-label="${esc(t("Delete {name}", { name: o.name }))}"${busy}>×</button></li>`;
      const s = openingSummary(o), bad = gone.has(o.id) || !this.lidShown(o), l = this.lidShown(o);
      const meta = [t(s.key, { v: s.value }), fl.time && o.pulse && (o.type === "flow" || o.type === "velocity") ? t("changes in time") : "", l ? (lidRound(l) ? `Ø ${num(2 * l.r, 3)} mm` : `${num(l.area, 3)} mm²`) : ""].filter(Boolean).join(" · ");
      return `<li class="sim-row${bad ? " bad" : ""}${this.edit?.draft.id === o.id ? " cur" : ""}" data-id="${o.id}">`
        + `<button class="sim-name" data-a="oedit" translate="no" title="${esc(t("Edit {name}", { name: o.name }))}" aria-label="${esc(t("Edit {name}", { name: o.name }))}"><i class="sim-dot ${drivesIn(o) ? "fin" : "fout"}" aria-hidden="true"></i><span>${esc(o.name)}</span></button>`
        + `<span class="sim-meta">${esc(meta)}</span>`
        + `<button class="sim-ib" data-a="odel" title="${esc(t("Delete {name}", { name: o.name }))}" aria-label="${esc(t("Delete {name}", { name: o.name }))}"${busy}>×</button>`
        + (bad ? `<p class="sim-prob">${esc(t("Its hole is gone from the model."))} <button class="sim-link" data-a="oedit">${esc(t("Pick again"))}</button></p>` : "")
        + `</li>`;
    };
    const leaking = this.check?.state === "done" && !!this.check.r.leak;
    const all = fo.list, used = all.length;
    const prob = used && !(leaking && used < 2) ? this.problem(fl) : null;
    const lost = fo.lost.map(f => `<p class="sim-prob" data-v="fanlost" translate="no">${esc(t("{name} is on no round hole: put it over a hole in a wall, within 15 mm", { name: f.name }))}</p>`).join("")
      + (this.host.blowers?.() ?? []).map(n => `<p class="sim-note" data-v="fanblower" translate="no">${esc(t("{name} is a radial blower: click the hole it blows through and choose it as the fan there", { name: n }))}</p>`).join("");
    const airRow = fl.inside ? `<li class="sim-row${used ? " off" : ""}" data-id="@air"><span class="sim-name"><i class="sim-dot fair" aria-hidden="true"></i><span>${esc(t("Air inside"))}</span></span><span class="sim-meta">${esc(t(used ? "not used: the study has openings" : "closed enclosure"))}</span><button class="sim-ib" data-a="airdel" title="${esc(t("Delete Air inside"))}" aria-label="${esc(t("Delete Air inside"))}"${busy}>×</button></li>` : "";
    const openings = `<div class="sim-sec sim-openings"><h4>${esc(t("Openings"))}</h4><ul class="sim-list">${fl.openings.length || used || fl.inside ? [...fl.openings.filter(o => fo.covered.has(o.id)), ...all].map(row).join("") + airRow : `<li class="sim-none muted">${esc(t("None yet. Click a hole on the model."))}</li>`}</ul>`
      + lost + (prob ? `<p class="sim-note" data-v="oprob" data-code="${prob.code}">${esc(t(prob.text, prob.params ?? {}))}</p>` : "") + `</div>`;
    return fluid + this.regionHtml(fl) + openings + this.porousHtml(fl, busy) + this.rotorsHtml(fl, busy) + this.heatHtml(fl, !!lib, busy) + this.flowTimeHtml(fl, busy) + accuracy + this.resultsHtml(st, fl) + this.particlesHtml(fl, busy);
  }

  /** Internal flow stepped in time (FL4, FR-FBC-007): on or off, and for how long; the openings' own pulses drive it. */
  /** The Particles section (FR-FRES-015): what the flow carries, and once solved, where it went. */
  private particlesHtml(fl: FlowSetup, busy: string): string {
    const pt = fl.particles, tunnel = fl.type === "tunnel";
    let html = `<div class="sim-sec sim-fpart"><h4>${esc(t("Particles"))}</h4>`
      + `<label class="chk" title="${esc(t("Dust, sand or droplets the solved flow carries: where they go and what catches them"))}"><input type="checkbox" data-k="fpon"${pt?.on ? " checked" : ""}${busy} />${esc(t("Follow particles in the flow"))}</label>`;
    if (!pt?.on) return html + `</div>`;
    const kind = PARTICLE_KINDS.find(k => k.id === pt.kind), g = particleGravity({ ...fl, particles: { ...pt, down: undefined } });
    const autoDir = g ? dirLabel({ axis: g.findIndex(x => x !== 0), sign: g.find(x => x !== 0)! > 0 ? 1 : -1 }) : "";
    const down = pt.down === undefined ? "auto" : pt.down === null ? "" : dirLabel(pt.down);
    const field = (k: string, label: string, v: string, unit: string, title = "") => `<label class="pm-field"${title ? ` title="${esc(title)}"` : ""}><span>${esc(label)}</span><span class="pm-in"><input type="text" inputmode="decimal" data-k="${k}"${this.fv(k, v)} spellcheck="false"${busy} />${unit ? `<span class="muted" translate="no">${unit}</span>` : ""}</span></label>${this.fm(k)}`;
    html += `<label class="pm-field"><span>${esc(t("Kind"))}</span><select data-k="fpkind"${busy}>${PARTICLE_KINDS.map(k => `<option value="${k.id}"${k.id === pt.kind ? " selected" : ""}>${esc(t(k.name))}</option>`).join("")}<option value="custom"${kind ? "" : " selected"}>${esc(t("My particles"))}</option></select></label>`
      + field("fpd", t("Diameter"), num(pt.d * 1e6, 4), "µm", t("A bare number is µm; with mm if you like: 0.2 mm"))
      + field("fprho", t("Density"), num(pt.rho, 5), "kg/m³")
      + `<label class="pm-field"><span>${esc(t("At a wall"))}</span><select data-k="fpwall"${busy}><option value="catch"${pt.walls === "catch" ? " selected" : ""}>${esc(t("Sticks"))}</option><option value="bounce"${pt.walls === "bounce" ? " selected" : ""}>${esc(t("Bounces off"))}</option></select></label>`
      + (pt.walls === "bounce" ? field("fpe", t("Speed kept"), num(pt.e * 100, 3), "%", t("How much of its speed into the wall a particle leaves with: 100 % is a perfect bounce")) : "")
      + field("fpn", t("How many"), String(pt.count), "", t("From 1 to {n}", { n: MAX_PARTICLES }))
      + `<label class="pm-field"><span>${esc(t("Gravity"))}</span><select data-k="fpdown"${busy}><option value="auto"${down === "auto" ? " selected" : ""}>${esc(autoDir ? t("As in the study, along {d}", { d: autoDir }) : t("As in the study"))}</option><option value=""${down === "" ? " selected" : ""}>${esc(t("Not counted"))}</option>${ALL_DIRS.map(d => `<option value="${dirLabel(d)}"${dirLabel(d) === down ? " selected" : ""}>${esc(t("Pulls along {d}", { d: dirLabel(d) }))}</option>`).join("")}</select></label>`;
    const vs = settling(pt.d, pt.rho, fl.fluid.rho, fl.fluid.mu);
    html += `<p class="sim-note muted" data-v="fpsettle">${esc(vs > 0 ? t("In still {fluid} it falls at {v}.", { fluid: t(fl.fluid.name).toLocaleLowerCase(), v: speedText(vs) }) : t("Lighter than {fluid}: it rises.", { fluid: t(fl.fluid.name).toLocaleLowerCase() }))}</p>`;
    const res = this.fresh(), P = this.plots, Q = P && P.of === res?.sol?.id && P.partsKey === this.partsKey() ? P.parts : null;
    if (!res) html += `<p class="sim-note muted" data-v="fpnone">${esc(t("Solve the flow to see where they go."))}</p>`;
    else if (P?.lost) html += `<p class="sim-note muted" data-v="fpnone">${esc(t("Solve again to see where they go."))}</p>`;
    else if (!Q) html += `<p class="sim-note muted" data-v="fpwait" role="status">${esc(t("Following the particles…"))}</p>`;
    else {
      const names = tunnel ? [] : this.opens(fl).map(o => o.name), tl = particleTally(Q, names.length), pct = (n: number) => `${Math.round((100 * n) / (tl.n || 1))} %`;
      const hit = pt.walls === "bounce" ? Array.from(Q.bounces).filter(b => b > 0).length : 0;
      const row = (k: string, label: string, n: number, time: number, own = false) => `<tr data-fp="${esc(k)}"><th scope="row"${own ? ' translate="no"' : ""}>${esc(label)}</th><td data-v="fpshare">${pct(n)}</td><td data-v="fptime">${time === time ? esc(formatTime(time)) : ""}</td></tr>`;
      html += `<table class="sim-flowtable sim-fparttable" aria-label="${esc(t("Where the particles went"))}"><thead><tr><th scope="col">${esc(t("Where"))}</th><th scope="col">${esc(t("Share"))}</th><th scope="col" title="${esc(t("Mean time from the start"))}">${esc(t("Time"))}</th></tr></thead><tbody>`
        + this.opens(fl).map((o, i) => (tunnel || !tl.openings[i]?.n ? "" : row(o.id, o.name, tl.openings[i].n, tl.openings[i].time, true))).join("")
        + (tl.away ? row("away", t(tunnel ? "Passed the model" : "Left the model"), tl.away, NaN) : "")
        + (tl.wall ? row("wall", t(pt.walls === "bounce" ? (tunnel ? "Came to rest on the model" : "Came to rest on the walls") : tunnel ? "Stuck to the model" : "Caught by the walls"), tl.wall, tl.wallTime) : "")
        + (tl.moving ? row("moving", t("Still moving at the end"), tl.moving, NaN) : "")
        + `</tbody></table>`;
      if (hit) html += `<p class="sim-note muted" data-v="fphit">${esc(t("{p} of them hit a wall and bounced off on the way.", { p: pct(hit) }))}</p>`;
      const st = Q.stokes;
      html += `<p class="sim-note muted" data-v="fpstokes" title="${esc(t("Their relaxation time {t} against the time the flow takes to cross the model", { t: formatTime(Q.tau) }))}">${esc(t(st < 0.1 ? "Stokes number {s}: they follow the flow closely." : st < 1 ? "Stokes number {s}: they lag the flow at bends." : "Stokes number {s}: they keep their own way and hit what is in front of them.", { s: num(st, 2) }))}</p>`;
      if (Q.lost) html += `<p class="sim-note muted" data-v="fplost">${esc(t("{n} start points lay outside the fluid and were left out.", { n: Q.lost }))}</p>`;
    }
    html += `<p class="sim-note muted" data-v="fplimit">${esc(t("Particles ride the mean flow: they do not change it, do not meet each other and are not spread by turbulence. Spheres only."))}</p>`;
    return html + `</div>`;
  }

  private flowTimeHtml(fl: FlowSetup, busy: string): string {
    const tm = fl.time, pulsing = this.opens(fl).filter(o => o.pulse && (o.type === "flow" || o.type === "velocity"));
    let html = `<div class="sim-sec sim-ftime"><h4>${esc(t("Time"))}</h4>`
      + `<label class="chk" title="${esc(t("For a flow that changes, such as a pulsing pump: the flow is stepped in time, the openings are read at every step and the plots can be played"))}"><input type="checkbox" data-k="ftime"${tm ? " checked" : ""}${busy} />${esc(t("Step the flow in time"))}</label>`;
    if (tm) {
      html += `<label class="pm-field" title="${esc(t("How long the flow runs, in seconds of flow time. With a unit if you like: 2 s, 500 ms"))}"><span>${esc(t("Flow time"))}</span><span class="pm-in"><input type="text" data-spin data-k="fend"${this.fv("fend", tm.text ?? formatTime(tm.end))} spellcheck="false" translate="no"${busy} /></span></label>${this.fm("fend")}`
        + `<p class="sim-note muted" data-v="fpulses">${esc(pulsing.length ? t("Changing in time: {list}. Open an opening to change how.", { list: pulsing.map(o => o.name).join(", ") }) : t("Every opening holds its value, so the flow only settles. Open an inlet and pick how its value changes over time."))}</p>`;
      if (fl.heat?.on) html += `<p class="sim-prob" data-v="ftheat">${esc(t("A run in time has no temperature yet: turn off Heat in the flow, or the Time section"))}.</p>`;
    }
    return html + `</div>`;
  }

  /** The Heat section of an internal flow study: the temperature the fluid comes in at, what the walls do to it, gravity. */
  private heatHtml(fl: FlowSetup, lib: boolean, busy: string): string {
    const h = fl.heat, head = `<div class="sim-sec sim-fheat"><h4>${esc(t("Heat"))}</h4><label class="chk" title="${esc(t("The flow carries heat from warm walls to the openings it leaves through"))}"><input type="checkbox" data-k="fheat"${h?.on ? " checked" : ""}${busy} />${esc(t("Solve the temperature too"))}</label>`;
    if (!h?.on) return head + `</div>`;
    const hp = heatProps(fl.fluid), unit = h.walls === "temp" ? "°C" : h.walls === "power" ? "W" : "W/m²", thermals = (this.host.doc()?.studies ?? []).filter(x => x.kind === "thermal");
    const wopt = (v: WallHeat, label: string) => `<option value="${v}"${h.walls === v ? " selected" : ""}>${esc(t(label))}</option>`;
    const down = h.down ? dirLabel(h.down) : "";
    const prop = (k: "fcp" | "fk", label: string, v: number, u: string) => `<label class="pm-field"><span>${esc(label)}</span><span class="pm-in"><input type="text" inputmode="decimal" data-k="${k}"${this.fv(k, num(v, 5))} spellcheck="false"${busy} /><span class="muted" translate="no">${u}</span></span></label>${this.fm(k)}`;
    return head
      + `<label class="pm-field" title="${esc(t(this.opens(fl).length ? "Temperature of the fluid at the openings it enters through, and of everything before the flow starts" : "Temperature of the air before the walls warm it"))}"><span>${esc(t(this.opens(fl).length ? "Comes in at" : "Starts at"))}</span><span class="pm-in"><input type="text" inputmode="decimal" data-k="fheatin"${this.fv("fheatin", num(h.inlet, 5))} spellcheck="false"${busy} /><span class="muted" translate="no">°C</span></span></label>${this.fm("fheatin")}`
      + `<label class="pm-field"><span>${esc(t(h.items?.length ? "Other walls" : "Walls"))}</span><select data-k="fwalls" aria-describedby="sim-fwalls-help"${busy}>${wopt("none", "Insulated")}${wopt("temp", "Set temperature")}${wopt("power", "Heat, total")}${wopt("flux", "Heat per area")}${thermals.length || h.walls === "thermal" ? wopt("thermal", "From a thermal study") : ""}</select></label>`
      + (h.walls === "thermal" ? `<label class="pm-field"><span>${esc(t("Thermal study"))}</span><select data-k="fwfrom"${busy}>${thermals.map(x => `<option value="${esc(x.id)}"${x.id === h.from ? " selected" : ""} translate="no">${esc(x.name)}</option>`).join("")}${thermals.some(x => x.id === h.from) ? "" : `<option value="" selected>${esc(t("Pick a thermal study"))}</option>`}</select></label>`
        + (this.partStudy(this.host.study()!) ? `<p class="sim-note muted" id="sim-fwalls-help" data-v="fwfromhelp">${esc(t("The walls take the part's temperatures and the part takes this flow's film: Solve runs both in turn until they settle."))}</p><button class="sim-link" data-a="fopenpart">${esc(t("Open the part's heat sources and cooling"))}</button>${fl.fluid.gas || fl.fluid.rho < 50 ? `<button class="sim-link" data-a="fradx" aria-describedby="sim-fradx-help">${esc(t("Radiation between faces…"))}</button><p class="sim-note muted" id="sim-fradx-help" data-v="fradxhelp">${esc(t("The gas lets heat radiate across: hot faces that see each other trade heat by radiation as well as through the flow."))}</p>` : ""}`
          : `<p class="sim-note muted" id="sim-fwalls-help" data-v="fwfromhelp">${esc(t("Each wall at the temperature that study finds for it. Give its convection the film from this flow study: its Solve then runs both in turn until the temperatures settle."))}</p>`)
      : h.walls === "none" ? "" : `<label class="pm-field"><span>${esc(t(h.walls === "temp" ? "Temperature" : "Heat"))}</span><span class="pm-in"><input type="text" inputmode="decimal" data-k="fwallv"${this.fv("fwallv", num(h.value, 5))} spellcheck="false"${busy} /><span class="muted" translate="no">${unit}</span></span></label>${this.fm("fwallv")}`)
      + (h.walls === "thermal" ? "" : `<p class="sim-note muted" id="sim-fwalls-help">${esc(t(h.items?.length ? "The same on every wall not listed below." : "The same on every wall of the fluid region."))}</p>`)
      + this.wallItemsHtml(h, busy)
      + (h.walls === "thermal" ? "" : `<button class="sim-link" data-a="fcht" aria-describedby="sim-fcht-help"${busy}>${esc(t("Heat through the part…"))}</button><p class="sim-note muted" id="sim-fcht-help">${esc(t("Counts the heat the part itself conducts: makes a thermal study of it that solves with this flow."))}</p>`)
      + `<label class="pm-field" title="${esc(t("With gravity the warm fluid rises: pick the way things fall"))}"><span>${esc(t("Gravity"))}</span><select data-k="fdown"${busy}><option value=""${down ? "" : " selected"}>${esc(t("Not counted"))}</option>${ALL_DIRS.map(d => `<option value="${dirLabel(d)}"${dirLabel(d) === down ? " selected" : ""}>${esc(t("Pulls along {d}", { d: dirLabel(d) }))}</option>`).join("")}</select></label>`
      + (lib ? `<dl class="sim-kv"><dt>${esc(t("Specific heat"))}</dt><dd data-v="fcp">${num(hp.cp)} J/(kg·K)</dd><dt>${esc(t("Thermal conductivity"))}</dt><dd data-v="fk">${num(hp.k)} W/(m·K)</dd></dl>`
        : prop("fcp", t("Specific heat"), hp.cp, "J/(kg·K)") + prop("fk", t("Thermal conductivity"), hp.k, "W/(m·K)"))
      + `</div>`;
  }

  /** The walls with a condition of their own, as rows under the Heat section's walls. */
  private wallItemsHtml(h: FlowHeatSetup, busy: string): string {
    const items = h.items ?? [], s = this.display();
    const rows = items.map(w => {
      const gone = !!s && w.faces.some(f => !s.names.includes(f));
      return `<li class="sim-row${gone ? " bad" : ""}${this.wedit?.draft.id === w.id ? " cur" : ""}" data-id="${esc(w.id)}">`
        + `<button class="sim-name" data-a="wedit" translate="no" title="${esc(t("Edit {name}", { name: w.name }))}" aria-label="${esc(t("Edit {name}", { name: w.name }))}"><i class="sim-dot wall" aria-hidden="true"></i><span>${esc(w.name)}</span></button>`
        + `<span class="sim-val">${esc(this.wallText(w))}</span>`
        + `<button class="sim-x" data-a="wdel" title="${esc(t("Delete {name}", { name: w.name }))}" aria-label="${esc(t("Delete {name}", { name: w.name }))}"${busy}>✕</button>`
        + (gone ? `<p class="sim-prob">${esc(t("A face of it is gone from the model."))} <button class="sim-link" data-a="wedit">${esc(t("Pick again"))}</button></p>` : "")
        + `</li>`;
    }).join("");
    return (rows ? `<ul class="sim-list sim-witems">${rows}</ul>` : "") + `<button class="sim-link" data-a="wadd"${busy}>${esc(t("Add walls with their own heat…"))}</button>`;
  }

  /** The Wind, Ground, Tunnel and Reference sections of a wind tunnel study (FR-FTUN-001..005). */
  /** Values typed into Study tab fields that were refused: kept as typed, with the message shown at the field (view only). */
  private bads = new Map<string, { text: string; msg: string }>();
  private badsOf = "";
  /** value + invalid marks of a Study tab field. */
  private fv(key: string, value: string, describe = "") {
    const b = this.bads.get(key), by = [b ? `sim-fb-${key.replace(/\W/g, "-")}` : "", describe].filter(Boolean).join(" ");
    return ` value="${esc(b ? b.text : value)}"${b ? ` aria-invalid="true"` : ""}${by ? ` aria-describedby="${by}"` : ""}`;
  }
  /** The message under a refused field. */
  private fm(key: string) {
    const b = this.bads.get(key);
    return b ? `<p class="sim-prob sim-fbad" id="sim-fb-${key.replace(/\W/g, "-")}" data-v="fbad" data-for="${esc(key)}" role="alert">${esc(b.msg)}</p>` : "";
  }
  /** A good value takes the field's message away (also when the value is the one the study holds: no change, no redraw). */
  private unbad(key: string) { if (this.bads.delete(key)) queueMicrotask(() => { this.host.render(); this.treeShown(); }); }
  private refuse(el: HTMLInputElement | HTMLSelectElement, key: string, msg: string) {
    this.bads.set(key, { text: el.value, msg });
    this.refocus = `#sim-tree [data-k="${el.dataset.k}"]${el.dataset.s ? `[data-s="${el.dataset.s}"]` : ""}`;
    this.host.render();
    queueMicrotask(() => this.treeShown());
    return true;
  }

  /** The field a change came from: the tab is drawn again after it (at once, and after a rebuild), which drops the focus. */
  private refocus = "";
  private refocusEnd = 0;
  /** Called after the Study tab is drawn: puts the keyboard back on the field that changed. */
  treeShown() {
    for (const l of document.querySelectorAll<HTMLElement>("#sim-tree label[title]")) { const c = l.querySelector<HTMLElement>("input, select"); if (c && !c.getAttribute("aria-description")) c.setAttribute("aria-description", l.title); }
    const ax = document.querySelector<HTMLDetailsElement>("#sim-tree details.sim-axes");
    if (ax) ax.ontoggle = () => { this.axesOpen = ax.open; };
    if (!this.refocus) return;
    const el = document.querySelector<HTMLElement>(this.refocus);
    if (el && document.activeElement !== el && (!document.activeElement || document.activeElement === document.body || !document.activeElement.isConnected)) el.focus();
    // Kept for the slower redraws after a rebuild; one timer, so a field changed in the meantime keeps its own turn.
    if (el) { clearTimeout(this.refocusEnd); this.refocusEnd = window.setTimeout(() => { this.refocus = ""; }, 2000); }
  }

  private tunnelHtml(fl: FlowSetup, busy: string): string {
    const tn = fl.tunnel;
    if (!tn) return "";
    const info = this.tunnelInfo(fl), shown = tn.text ?? (tn.speed > 0 ? num(tn.speed) : ""), bare = /^[-+\d.,eE\s]*$/.test(shown);
    const dirs = (k: string, cur: { axis: number; sign: number }, list: readonly { axis: number; sign: 1 | -1 }[], label: string) => `<select data-k="${k}" aria-label="${esc(label)}"${busy}>${list.map(d => `<option value="${d.sign > 0 ? "+" : "-"}${AXES[d.axis]}"${d.axis === cur.axis && d.sign === cur.sign ? " selected" : ""} translate="no">${dirLabel(d)}</option>`).join("")}</select>`;
    const sp = t("Air usually 1 to 60 m/s. With a unit if you like: 100 km/h, 60 mph");
    let wind = `<div class="sim-sec sim-wind"><h4>${esc(t("Wind"))}</h4>`
      + `<label class="pm-field"><span>${esc(t("Speed"))}</span><span class="pm-in"><input type="text" data-spin data-k="tspeed"${this.fv("tspeed", shown)} title="${esc(sp)}" spellcheck="false" translate="no"${busy} />${bare && !this.bads.has("tspeed") ? `<span class="muted">m/s</span>` : ""}</span></label>${this.fm("tspeed")}`
      + `<label class="pm-field" title="${esc(t("The way the air moves, along an axis of the model; the green arrow on the model shows it"))}"><span>${esc(t("Blows towards"))}</span>${dirs("twind", tn.wind, ALL_DIRS, t("Blows towards"))}</label>`;
    const overGround = tn.ground !== "none";
    const angIn = (k: "tattack" | "tslip", label: string, title: string, v: number, off: boolean) => `<label class="pm-field" title="${esc(title)}"><span>${esc(label)}</span><span class="pm-in"><input type="text" inputmode="decimal" data-k="${k}"${this.fv(k, off ? "0" : num(v, 3))} spellcheck="false" translate="no"${off ? ` disabled aria-description="${esc(t("Over a ground the wind stays level"))}"` : busy} /><span class="muted">°</span></span></label>${this.fm(k)}`;
    wind += angIn("tattack", t("Angle of attack"), t("Tilts the wind towards up: with a positive angle it meets the model from below. −{n}° to {n}°. Not over a ground", { n: ANGLE_LIMIT }), tn.angle?.attack ?? 0, overGround)
      + angIn("tslip", t("Side-slip angle"), t("Turns the wind sideways, as a crosswind does. −{n}° to {n}°", { n: ANGLE_LIMIT }), tn.angle?.slip ?? 0, false);
    const noLayer = !!tn.time;
    wind += `<label class="pm-field" title="${esc(t("Fully turbulent: turbulent from the nose on, as on a rough or dirty surface. Free transition: it starts laminar and turns turbulent where the flow makes it, as on a smooth clean surface"))}"><span>${esc(t("Boundary layer"))}</span><select data-k="tlayer"${noLayer ? ` disabled aria-description="${esc(t("A run in time is fully turbulent"))}"` : busy}><option value=""${tn.layer && !noLayer ? "" : " selected"}>${esc(t("Fully turbulent"))}</option><option value="free"${tn.layer && !noLayer ? " selected" : ""}>${esc(t("Free transition"))}</option></select></label>`;
    if (tn.layer && !noLayer) wind += `<label class="pm-field" title="${esc(t("How unsteady the oncoming air is: a wind tunnel 0.05 to 0.3 %, outdoors 0.5 to 2 %, behind a fan about 5 %. The calmer the air, the later the layer turns turbulent"))}"><span>${esc(t("Air turbulence"))}</span><span class="pm-in"><input type="text" inputmode="decimal" data-k="ttu"${this.fv("ttu", num(tn.layer.tu, 3))} spellcheck="false" translate="no"${busy} /><span class="muted">%</span></span></label>${this.fm("ttu")}`;
    if (tn.layer && !noLayer && (fl.level ?? DEFAULT_LEVEL) < 7) wind += `<p class="sim-note muted" data-v="tlayergrid">${esc(t("Needs grid level 7 (Accuracy, below): coarser cells cannot follow the laminar layer."))}</p>`;
    if (tn.layer && noLayer) wind += `<p class="sim-note muted" data-v="tlayertime">${esc(t("Free transition is not used in a run in time: the layer is turbulent from the nose on."))}</p>`;
    if (overGround && tn.angle?.attack) wind += `<p class="sim-note muted" data-v="tattackoff">${esc(t("The angle of attack of {a}° is not used over a ground: the wind stays level there.", { a: num(tn.angle.attack, 3) }))}</p>`;
    if (info && tn.speed > 0) {
      const turb = info.re > RE_TUNNEL_TURBULENT;
      wind += `<dl class="sim-kv"><dt title="${esc(t("Of the model's length along the wind"))}">${esc(t("Reynolds number"))}</dt><dd data-v="tre">${Math.round(Number(info.re.toPrecision(3))).toLocaleString()} (${esc(t(turb ? "turbulent" : "laminar"))})</dd>`
        + `<dt>${esc(t("Mach number"))}</dt><dd data-v="tmach">${num(info.mach, 2)}</dd></dl>`;
      if (info.mach > MACH_LIMIT) wind += `<p class="sim-note sim-flowwarn" data-v="tmachwarn">${esc(t("Above Mach 0.3 the air is compressed noticeably; this study does not count that, so take the forces as rough."))}</p>`;
    } else if (!(tn.speed > 0)) wind += `<p class="sim-prob" data-v="tspeedbad">${esc(t("Type a wind speed above 0, for example 10 m/s."))}</p>`;
    wind += `</div>`;
    const ups = ALL_DIRS.filter(d => d.axis !== tn.wind.axis);
    const ground = `<div class="sim-sec sim-ground"><h4>${esc(t("Ground"))}</h4>`
      + `<label class="pm-field"><span>${esc(t("Under the model"))}</span><select data-k="tground"${busy}><option value="none"${tn.ground === "none" ? " selected" : ""}>${esc(t("Nothing (free air)"))}</option><option value="fixed"${tn.ground === "fixed" ? " selected" : ""}>${esc(t("Fixed ground"))}</option><option value="moving"${tn.ground === "moving" ? " selected" : ""}>${esc(t("Moving ground (a vehicle on a road)"))}</option></select></label>`
      + `<label class="pm-field" title="${esc(t("Lift is counted along it; the ground lies on the other side, at the model's lowest point"))}"><span>${esc(t("Up"))}</span>${dirs("tup", tn.up, ups, t("Up"))}</label>`
      + (tn.ground !== "none" ? `<p class="sim-note muted">${esc(t(tn.ground === "moving" ? "The ground touches the model's lowest point and moves with the wind, as a road does under a vehicle." : "The ground touches the model's lowest point and stands still, as a wind tunnel's floor does."))}</p>` : "")
      + `</div>`;
    const sz = (k: keyof TunnelStudy["size"], label: string) => `<label class="pm-field"><span>${esc(label)}</span><span class="pm-in"><input type="text" inputmode="decimal" data-k="tsize" data-s="${k}"${this.fv(`tsize:${k}`, num(tn.size[k], 3))} spellcheck="false"${busy} /><span class="muted" style="white-space:nowrap" title="${esc(t("Model lengths: the model's largest size"))}">L</span></span></label>${this.fm(`tsize:${k}`)}`;
    let tunnel = `<div class="sim-sec sim-tunnel"><h4>${esc(t("Tunnel"))}</h4>`;
    if (info) {
      const d = [0, 1, 2].map(a => (info.box.hi[a] - info.box.lo[a]) * 1e-3), w = tn.wind.axis, u = tn.up.axis, o = 3 - w - u;
      tunnel += `<dl class="sim-kv"><dt title="${esc(t("Along the wind × across × up"))}">${esc(t("Size"))}</dt><dd data-v="tbox">${[d[w], d[o], d[u]].map(x => num(x, 3)).join(" × ")} m</dd>`
        + `<dt title="${esc(t("Frontal area over the tunnel's cross-section; under 3 % the tunnel's walls do not squeeze the flow"))}">${esc(t("Blockage"))}</dt><dd data-v="tblock">${num(100 * info.blockage, 2)} %</dd></dl>`;
      if (info.blockage > BLOCKAGE_LIMIT) tunnel += `<p class="sim-note sim-flowwarn" data-v="tblockwarn">${esc(t("Blockage is above 3 %: the walls squeeze the flow and the drag reads high."))} <button class="sim-link" data-a="tlarger"${busy}>${esc(t("Make the tunnel larger"))}</button></p>`;
    }
    const sy = tn.symmetry && symmetryFits(tn, tn.symmetry.axis) ? tn.symmetry : null, sval = sy ? `${sy.mid ? "m" : "o"}${sy.axis}` : "";
    const symBad = !!sy && !!info && !info.cuts;
    const sopt = (v: string, label: string) => `<option value="${v}"${v === sval ? " selected" : ""}>${esc(label)}</option>`;
    tunnel += `<label class="pm-field" title="${esc(t("For a model and a flow that are the same on both sides of a plane along the wind, through the origin or the middle of the model: half the cells, the same forces"))}"><span>${esc(t("Symmetry plane"))}</span><select data-k="tsym"${symBad ? ` aria-invalid="true" aria-describedby="sim-tsym-err"` : ""}${busy}>${sopt("", t("None (the whole model)"))}`
      + [0, 1, 2].filter(a => symmetryFits(tn, a)).map(a => sopt(`o${a}`, t("{a} = 0 (origin)", { a: AXES[a] })) + sopt(`m${a}`, t("Middle in {a}", { a: AXES[a] }))).join("") + `</select></label>`;
    if (sy && info && !info.cuts) tunnel += `<p class="sim-prob" id="sim-tsym-err" data-v="tsymbad" role="alert">${esc(t("This plane does not cut the model: the whole model lies on its other side. Pick another plane, or none."))}</p>`;
    else if (sy) tunnel += `<p class="sim-note muted" data-v="tsymnote">${esc(t("Only the +{a} half is solved (the purple plane is where it ends); the forces count for both halves.", { a: AXES[sy.axis] }))}</p>`;
    tunnel += `<p class="sim-note muted">${esc(t("Room around the model, in model lengths (L = its largest size{l}):", { l: info ? `, ${formatLength(info.L * 1e-3)}` : "" }))}</p>`
      + sz("ahead", t("Ahead")) + sz("behind", tAs("Behind", "Behind (tunnel)")) + sz("side", t("To each side")) + sz("above", t(tn.ground === "none" ? "Above and below" : "Above"))
      + `<button class="btn small" data-a="tzoom" aria-pressed="${this.zoomed}">${esc(t("Show tunnel"))}</button></div>`;
    const ref = `<div class="sim-sec sim-refs"><h4>${esc(t("Reference values"))}</h4>`
      + `<label class="pm-field" title="${esc(t("The area the coefficients are worked out on. Empty = the frontal area: the model's shadow along the wind. With a unit if you like: 2.2 m², 350 cm²"))}"><span>${esc(t("Area"))}</span><span class="pm-in"><input type="text" data-spin data-k="tarea"${this.fv("tarea", tn.area ? formatArea(tn.area) : "")} placeholder="${info ? esc(t("{a} (frontal)", { a: formatArea(info.frontal) })) : ""}" spellcheck="false" translate="no"${busy} /></span></label>${this.fm("tarea")}`
      + `<label class="pm-field" title="${esc(t("For the Reynolds number and the moment coefficients. Empty = the model's length along the wind. With a unit if you like: 4.5 m, 120 mm"))}"><span>${esc(t("Length"))}</span><span class="pm-in"><input type="text" data-spin data-k="tlength"${this.fv("tlength", tn.length ? formatLength(tn.length) : "")} placeholder="${info ? esc(t("{l} (model)", { l: formatLength((info.hi[tn.wind.axis] - info.lo[tn.wind.axis]) * 1e-3) })) : ""}" spellcheck="false" translate="no"${busy} /></span></label>${this.fm("tlength")}`
      + `<label class="pm-field" title="${esc(t("The point the roll, yaw and pitch moments are taken about. Changing it needs no new solve."))}"><span>${esc(t("Moments about"))}</span><select data-k="tabout"${busy}><option value=""${!tn.about ? " selected" : ""}>${esc(t("Middle of the model"))}</option><option value="origin"${tn.about === "origin" ? " selected" : ""}>${esc(t("Origin"))}</option><option value="point"${Array.isArray(tn.about) ? " selected" : ""}>${esc(t("A point…"))}</option></select></label>`
      + (Array.isArray(tn.about) ? `<label class="pm-field" title="${esc(t("X, Y, Z in the model's axes, mm. For a wing: a quarter of the chord behind the leading edge"))}"><span>${esc(t("Point"))}</span><span class="pm-in"><input type="text" data-k="taboutpt"${this.fv("taboutpt", tn.about.map(v => num(v, 6)).join(", "))} spellcheck="false" translate="no"${busy} /><span class="muted" translate="no">mm</span></span></label>${this.fm("taboutpt")}` : "")
      + `</div>`;
    // a run in time (FL4): the flow is stepped and the forces read over time
    const Lm = info ? info.L * 1e-3 : 0, tm = tn.time;
    let time = `<div class="sim-sec sim-ftime"><h4>${esc(t("Time"))}</h4>`
      + `<label class="chk" title="${esc(t("For a flow that does not settle, such as the swinging wake behind a cylinder: the flow is stepped in time, the forces are read at every step and the plots can be played"))}"><input type="checkbox" data-k="ttime"${tm ? " checked" : ""}${busy} />${esc(t("Step the flow in time"))}</label>`;
    if (tm) {
      const h = Lm / TUNNEL_CELLS[Math.max(0, Math.min(6, Math.round(fl.level) - 1))], dt = h > 0 ? TRANSIENT_CFL * h / tn.speed : 0;
      const steps = dt > 0 ? Math.min(TRANSIENT_MAX_STEPS, Math.ceil(tm.end / dt - 1e-9)) : 0;
      time += `<label class="pm-field" title="${esc(t("How long the flow runs, in seconds of flow time. With a unit if you like: 2 s, 500 ms"))}"><span>${esc(t("Flow time"))}</span><span class="pm-in"><input type="text" data-spin data-k="tend"${this.fv("tend", tm.text ?? formatTime(tm.end))} spellcheck="false" translate="no"${busy} /></span></label>${this.fm("tend")}`
        + (steps ? `<p class="sim-note muted" data-v="tsteps0">${esc(t("About {n} steps; the wind passes the model {k} times. The forces are averaged over the second half.", { n: steps.toLocaleString(), k: num(tm.end * tn.speed / (Lm || 1), 3) }))}</p>` : "")
        + (tn.sweep ? `<p class="sim-prob" data-v="ttsweep">${esc(t("A run in time and a sweep do not go together: turn one of them off"))}.</p>` : "");
    }
    time += `</div>`;
    const sw = tn.sweep, unit = sw ? this.sweepUnit(sw.what) : "";
    const swIn = (k: "sfrom" | "sto" | "sstep", label: string, v: number) => `<label class="pm-field"><span>${esc(label)}</span><span class="pm-in"><input type="text" inputmode="decimal" data-k="${k}"${this.fv(k, num(v, 4))} spellcheck="false" translate="no"${busy} /><span class="muted" translate="no">${unit}</span></span></label>${this.fm(k)}`;
    let sweep = `<div class="sim-sec sim-sweep"><h4>${esc(tAs("Sweep", "Sweep (runs)"))}</h4>`
      + `<label class="pm-field" title="${esc(t("Solves the study several times in one go, with one value going from a first to a last number, and draws the coefficients over it"))}"><span>${esc(t("Vary"))}</span><select data-k="swhat"${busy}>`
      + `<option value=""${sw ? "" : " selected"}>${esc(t("Nothing (one run)"))}</option>`
      + (["attack", "slip", "speed"] as const).map(w => `<option value="${w}"${sw?.what === w ? " selected" : ""}${w === "attack" && overGround && sw?.what !== w ? " disabled" : ""}>${esc(this.sweepLabel(w))}</option>`).join("")
      + `</select></label>`;
    if (sw) {
      const why = this.sweepWhy(tn), vs = sweepValues(sw);
      sweep += swIn("sfrom", t("From"), sw.from) + swIn("sto", tAs("To", "To (last value)"), sw.to) + swIn("sstep", t("Step"), sw.step)
        + (why ? `<p class="sim-prob" data-v="sprob">${esc(why)}.</p>`
          : `<p class="sim-note muted" data-v="sruns">${esc(t("{n} runs: {list} {u}. The value in the Wind section is not used.", { n: vs.length, list: vs.length > 7 ? `${vs.slice(0, 3).map(v => num(v, 4)).join(", ")} … ${num(vs[vs.length - 1], 4)}` : vs.map(v => num(v, 4)).join(", "), u: unit }))}</p>`);
    }
    sweep += `</div>`;
    return wind + ground + tunnel + ref + time + sweep;
  }

  treeClick(a: string, el: HTMLElement): boolean {
    const st = this.host.study(), fl = st?.flow;
    if (a === "newflow") return false;
    if (!st || !fl) return false;
    const id = el.closest<HTMLElement>("[data-id]")?.dataset.id, o = fl.openings.find(x => x.id === id);
    if (a === "airdel") {
      if (this.host.busy()) return true;
      this.host.change(t("Delete Air inside"), d => { const s = d.studies?.find(x => x.id === st.id); if (s?.flow) delete s.flow.inside; });
      this.focusRow(fl.openings[fl.openings.length - 1]?.id ?? null);
      return true;
    }
    if (a === "oedit" && o) { if (!this.host.busy()) this.open(o); return true; }
    if (a === "odel" && o) {
      if (this.host.busy()) return true;
      if (this.edit?.draft.id === o.id) this.edit = null;
      const i = fl.openings.indexOf(o), near = fl.openings[i + 1] ?? fl.openings[i - 1] ?? null;
      this.host.change(t("Delete {name}", { name: o.name }), d => { const s = d.studies?.find(x => x.id === st.id); if (s?.flow) s.flow.openings = s.flow.openings.filter(x => x.id !== o.id); });
      this.focusRow(near?.id ?? null);
      return true;
    }
    const rq = fl.rotors?.find(x => x.id === id);
    if (a === "radd") { if (!this.host.busy()) this.newRotor(); return true; }
    if (a === "redit" && rq) { if (!this.host.busy()) this.openRotor(rq); return true; }
    if (a === "rdel" && rq) {
      if (this.host.busy()) return true;
      if (this.redit?.draft.id === rq.id) this.redit = null;
      const list = fl.rotors!, i = list.indexOf(rq), near = list[i + 1] ?? list[i - 1] ?? null;
      this.host.change(t("Delete {name}", { name: rq.name }), d => { const f = d.studies?.find(x => x.id === st.id)?.flow; if (f?.rotors) f.rotors = f.rotors.filter(x => x.id !== rq.id); });
      this.refocus = near ? `#sim-tree .sim-row[data-id="${near.id}"] .sim-name` : `#sim-tree [data-a="radd"]`;
      queueMicrotask(() => this.treeShown());
      return true;
    }
    const pq = fl.porous?.find(x => x.id === id);
    if (a === "padd") { if (!this.host.busy()) this.newPorous(); return true; }
    if (a === "pedit" && pq) { if (!this.host.busy()) this.openPorous(pq); return true; }
    if (a === "pdel" && pq) {
      if (this.host.busy()) return true;
      if (this.pedit?.draft.id === pq.id) this.pedit = null;
      const list = fl.porous!, i = list.indexOf(pq), near = list[i + 1] ?? list[i - 1] ?? null;
      this.host.change(t("Delete {name}", { name: pq.name }), d => { const f = d.studies?.find(x => x.id === st.id)?.flow; if (f?.porous) f.porous = f.porous.filter(x => x.id !== pq.id); });
      this.refocus = near ? `#sim-tree .sim-row[data-id="${near.id}"] .sim-name` : `#sim-tree [data-a="padd"]`;
      queueMicrotask(() => this.treeShown());
      return true;
    }
    const w = fl.heat?.items?.find(x => x.id === id);
    if (a === "wadd") { if (!this.host.busy()) this.newWallItem(); return true; }
    if (a === "fcht") { this.makePartStudy(); return true; }
    if (a === "fradx") { const st = this.host.study(), p = st && this.partStudy(st); if (p) this.host.radiate(p.id); return true; }
    if (a === "fopenpart") { const st = this.host.study(), p = st && this.partStudy(st); if (p) this.host.openStudy(p.id); return true; }
    if (a === "wedit" && w) { if (!this.host.busy()) this.openWallItem(w); return true; }
    if (a === "wdel" && w) {
      if (this.host.busy()) return true;
      if (this.wedit?.draft.id === w.id) this.wedit = null;
      const list = fl.heat!.items!, i = list.indexOf(w), near = list[i + 1] ?? list[i - 1] ?? null;
      this.host.change(t("Delete {name}", { name: w.name }), d => { const h = d.studies?.find(x => x.id === st.id)?.flow?.heat; if (h?.items) h.items = h.items.filter(x => x.id !== w.id); });
      this.refocus = near ? `#sim-tree .sim-row[data-id="${near.id}"] .sim-name` : `#sim-tree [data-a="wadd"]`;
      queueMicrotask(() => this.treeShown());
      return true;
    }
    if (a === "leakzoom") { this.zoomToLeak(); return true; }
    if (a === "tzoom") { this.zoomTunnel(!this.zoomed); document.querySelector<HTMLElement>('#sim-tree [data-a="tzoom"]')?.focus(); return true; }
    if (a === "tlarger" && fl.tunnel && !this.host.busy()) {
      // the sides and the top move out until the model takes under 3 % of the section (2.5 % aimed at)
      const info = this.tunnelInfo(fl);
      if (!info) return true;
      const k = Math.sqrt(info.blockage / 0.025);
      this.host.change(t("Tunnel size"), d => { const s = d.studies?.find(x => x.id === st.id)?.flow?.tunnel; if (s) { s.size.side = Math.ceil(10 * (s.size.side + 0.5) * k - 5) / 10; s.size.above = Math.ceil(10 * (s.size.above + 0.5) * k - 5) / 10; } });
      this.refocus = `#sim-tree [data-k="tsize"][data-s="side"]`;
      queueMicrotask(() => this.treeShown());
      return true;
    }
    if (a === "fsolve") { void this.solve(); return true; }
    if (a === "ttcsv") {
      const tr = this.result?.tun?.r.time;
      const doc = this.host.doc() as { name?: string } | null;
      if (tr) download(new Blob([timeCsv(tr.times, tr.cd, tr.cl, tr.cs)], { type: "text/csv" }), `${`${doc?.name ?? "model"}-${st?.name ?? "study"}`.replace(/[\\/:*?"<>|]+/g, "_")}-forces-over-time.csv`);
      return true;
    }
    if (a === "fqcsv") {
      const tr = this.result?.r?.time, fl = this.setup(), doc = this.host.doc() as { name?: string } | null;
      if (tr && fl) download(new Blob([flowTimeCsv(tr.times, this.opens(fl).map(o => o.name), tr.q, tr.p)], { type: "text/csv" }), `${`${doc?.name ?? "model"}-${st?.name ?? "study"}`.replace(/[\\/:*?"<>|]+/g, "_")}-flow-over-time.csv`);
      return true;
    }
    if (a === "sweepcsv") {
      const sw = this.result?.tun?.sweep, doc = this.host.doc() as { name?: string } | null;
      const to = this.aboutOf();
      if (sw) download(new Blob([sweepCsv(sw.what, to ? sweepAbout(sw.rows, to) : sw.rows)], { type: "text/csv" }), `${`${doc?.name ?? "model"}-${st?.name ?? "study"}`.replace(/[\\/:*?"<>|]+/g, "_")}-sweep.csv`);
      return true;
    }
    if (a === "stop" && this.solving) { this.client.cancel(); return true; }
    return false;
  }

  treeChange(el: HTMLInputElement | HTMLSelectElement): boolean {
    const st = this.host.study(), fl = st?.flow, k = el.dataset.k;
    if (!st || !fl || !k) return false;
    const set = (label: string, fn: (f: FlowSetup) => void) => this.host.change(label, d => { const s = d.studies?.find(x => x.id === st.id); if (s?.flow) fn(s.flow); });
    if (k === "fluid") {
      const lib = FLUIDS.find(x => x.name === el.value);
      set(tAs("Fluid", "Fluid (flow)"), f => { f.fluid = lib ? { ...lib } : { name: t("My fluid"), rho: f.fluid.rho, mu: f.fluid.mu, custom: true }; });
      return true;
    }
    if (k.startsWith("fp")) {
      const parts = (label: string, fn: (p: FlowParticles) => void) => set(label, f => { f.particles ??= { ...DEFAULT_PARTICLES, on: false }; fn(f.particles); });
      const keep = () => { this.unbad(k); this.refocus = `#sim-tree [data-k="${k}"]`; queueMicrotask(() => this.treeShown()); };
      const number = (txt: string) => Number(txt.replace(",", ".").replace(/\s+/g, ""));
      if (k === "fpon") { const on = (el as HTMLInputElement).checked; this.refocus = '#sim-tree [data-k="fpon"]'; for (const b of ["fpd", "fprho", "fpe", "fpn"]) this.bads.delete(b); parts(t("Particles"), p => { p.on = on; }); if (on) this.plot.particles = true; }
      else if (k === "fpkind") { const kd = PARTICLE_KINDS.find(x => x.id === el.value); keep(); parts(t("Particles"), p => { p.kind = kd ? kd.id : "custom"; if (kd) { p.d = kd.d; p.rho = kd.rho; } }); }
      else if (k === "fpd") { const d = parseDiameter(el.value); if (d === null) return this.refuse(el, k, t("Not a diameter. Type µm above 0, like 50, or mm: 0.2 mm.")); keep(); parts(t("Particle diameter"), p => { p.d = d; p.kind = PARTICLE_KINDS.find(x => x.id === p.kind && x.d === d && x.rho === p.rho) ? p.kind : "custom"; }); }
      else if (k === "fprho") { const v = number(el.value); if (!(v > 0 && v < 30000)) return this.refuse(el, k, t("Type the density in kg/m³ above 0, like 2650 for sand.")); keep(); parts(t("Particle density"), p => { p.rho = v; p.kind = PARTICLE_KINDS.find(x => x.id === p.kind && x.rho === v && x.d === p.d) ? p.kind : "custom"; }); }
      else if (k === "fpwall") { const w = el.value === "bounce" ? "bounce" : "catch"; this.bads.delete("fpe"); keep(); parts(t("Particles at a wall"), p => { p.walls = w; }); }
      else if (k === "fpe") { const v = number(el.value.replace("%", "")); if (!(v >= 0 && v <= 100)) return this.refuse(el, k, t("Type a share from 0 to 100 %.")); keep(); parts(t("Bounce"), p => { p.e = v / 100; }); }
      else if (k === "fpn") { const v = number(el.value); if (!(Number.isInteger(v) && v >= 1 && v <= MAX_PARTICLES)) return this.refuse(el, k, t("Type a whole number from 1 to {n}.", { n: MAX_PARTICLES })); keep(); parts(t("Number of particles"), p => { p.count = v; }); }
      else if (k === "fpdown") { const d = el.value === "auto" ? undefined : el.value ? parseDir(el.value) : null; keep(); parts(t("Gravity"), p => { if (d === undefined) delete p.down; else p.down = d; }); }
      else return false;
      return true;
    }
    if (k === "flevel") { const n = Math.max(1, Math.min(7, Math.round(Number(el.value)) || DEFAULT_LEVEL)); set(t("Grid level"), f => { f.level = n; }); return true; }
    if (k === "ftime") {
      const on = (el as HTMLInputElement).checked;
      this.unbad("fend");
      set(t("Step the flow in time"), f => { if (on) f.time = { end: defaultFlowTime(f) }; else delete f.time; });
      return true;
    }
    if (k === "fend") {
      const v = parseTime(el.value);
      if (!(v > 0) || v > 1e5) return this.refuse(el, "fend", t("Not a time. Type seconds above 0, with a unit if you like: 2 s, 500 ms."));
      this.unbad("fend");
      const text = /[a-zA-Zа-яА-Я]/.test(el.value) ? el.value.trim().replace(/\s+/g, " ") : undefined;
      set(t("Flow time"), f => { if (f.time) { f.time.end = v; if (text) f.time.text = text; else delete f.time.text; } });
      return true;
    }
    if (fl.tunnel && (k.startsWith("t") || k === "swhat" || k === "sfrom" || k === "sto" || k === "sstep")) {
      const tun = (label: string, fn: (x: TunnelStudy) => void) => set(label, f => { if (f.tunnel) fn(f.tunnel); });
      // a symmetry plane that no longer holds the wind, or became the ground's, goes
      const dropSym = (x: TunnelStudy) => { if (x.symmetry && !symmetryFits(x, x.symmetry.axis)) { delete x.symmetry; toast(t("The symmetry plane was removed: it does not fit this set-up."), "info"); } };
      if (k === "tspeed") {
        const v = parseOpeningValue(el.value, "velocity");
        if (v === null || !(v > 0)) return this.refuse(el, "tspeed", t("Not a speed. Type a number above 0, with a unit if you like: 10 m/s, 100 km/h."));
        this.unbad("tspeed");
        const text = /[a-zA-Z/]/.test(el.value) ? el.value.trim().replace(/\s+/g, " ") : undefined;
        tun(t("Wind speed"), x => { x.speed = v; if (text) x.text = text; else delete x.text; });
      } else if (k === "tattack" || k === "tslip") {
        const v = parseAngle(el.value);
        if (v === null || Math.abs(v) > ANGLE_LIMIT) return this.refuse(el, k, t("Not an angle. Type degrees from −{n} to {n}, for example 5.", { n: ANGLE_LIMIT }));
        this.unbad(k);
        tun(t(k === "tattack" ? "Angle of attack" : "Side-slip angle"), x => {
          const a = { attack: x.angle?.attack ?? 0, slip: x.angle?.slip ?? 0 };
          if (k === "tattack") a.attack = v; else a.slip = v;
          if (a.attack || a.slip) x.angle = a; else delete x.angle;
          dropSym(x);
        });
      } else if (k === "tlayer") {
        this.unbad("ttu");
        tun(t("Boundary layer"), x => { if (el.value === "free") x.layer = { tu: x.layer?.tu ?? DEFAULT_TU }; else delete x.layer; });
      } else if (k === "ttu") {
        const v = parseTu(el.value);
        if (v === null) return this.refuse(el, "ttu", t("Not a turbulence level. Type per cent from {a} to {b}, for example 0.1.", { a: TU_MIN, b: TU_MAX }));
        this.unbad("ttu");
        tun(t("Air turbulence"), x => { if (x.layer) x.layer.tu = v; });
      } else if (k === "ttime") {
        const on = (el as HTMLInputElement).checked, info = this.tunnelInfo(fl), Lm = info ? info.L * 1e-3 : 0;
        this.unbad("tend");
        tun(t("Step the flow in time"), x => { if (on) x.time = { end: Number((DEFAULT_TIME_LENGTHS * (Lm || 0.1) / x.speed).toPrecision(2)) }; else delete x.time; });
      } else if (k === "tend") {
        const v = parseTime(el.value);
        if (!(v > 0) || v > 1e5) return this.refuse(el, "tend", t("Not a time. Type seconds above 0, with a unit if you like: 2 s, 500 ms."));
        this.unbad("tend");
        const text = /[a-zA-Zа-яА-Я]/.test(el.value) ? el.value.trim().replace(/\s+/g, " ") : undefined;
        tun(t("Flow time"), x => { if (x.time) { x.time.end = v; if (text) x.time.text = text; else delete x.time.text; } });
      } else if (k === "swhat") {
        const w = el.value === "attack" || el.value === "slip" || el.value === "speed" ? el.value : null;
        for (const b of ["sfrom", "sto", "sstep"]) this.bads.delete(b);
        tun(tAs("Sweep", "Sweep (runs)"), x => { if (w) x.sweep = { what: w, ...DEFAULT_SWEEPS[w] }; else delete x.sweep; });
      } else if (k === "sfrom" || k === "sto" || k === "sstep") {
        const v = parseAngle(el.value), sw = fl.tunnel.sweep;
        if (!sw) return true;
        if (v === null || (k === "sstep" && !(v > 0))) return this.refuse(el, k, t(k === "sstep" ? "Type a step above 0, for example 2.5." : "Not a number. Type one, for example 10."));
        this.unbad(k);
        tun(tAs("Sweep", "Sweep (runs)"), x => { if (x.sweep) x.sweep[k === "sfrom" ? "from" : k === "sto" ? "to" : "step"] = v; });
      } else if (k === "twind") {
        const d = parseDir(el.value);
        if (d) tun(t("Wind direction"), x => { x.wind = d; if (x.up.axis === d.axis) x.up = defaultUp(d); dropSym(x); });
      } else if (k === "tup") { const d = parseDir(el.value); if (d && d.axis !== fl.tunnel.wind.axis) tun(t("Up direction"), x => { x.up = d; dropSym(x); }); }
      else if (k === "tground") { const g = el.value === "fixed" || el.value === "moving" ? el.value : "none"; tun(t("Ground"), x => { x.ground = g; dropSym(x); }); }
      else if (k === "tsym") {
        const a = Number(el.value[1]), mid = el.value[0] === "m";
        tun(t("Symmetry plane"), x => { if (el.value && symmetryFits(x, a)) x.symmetry = mid ? { axis: a, at: 0, mid: true } : { axis: a, at: 0 }; else delete x.symmetry; });
      }
      else if (k === "tsize") {
        const key = el.dataset.s as keyof TunnelStudy["size"], v = Number(el.value.replace(",", "."));
        if (!(key in fl.tunnel.size)) return true;
        if (!(v >= 0.5 && v <= 50)) return this.refuse(el, `tsize:${key}`, t("Type the room in model lengths, from 0.5 to 50."));
        this.unbad(`tsize:${key}`);
        tun(t("Tunnel size"), x => { x.size[key] = v; });
      } else if (k === "tarea" || k === "tlength") {
        const area = k === "tarea", raw = el.value.trim(), v = raw ? (area ? parseArea(raw) : parseLength(raw)) : 0;
        if (v === null) return this.refuse(el, k, t(area ? "Not an area. Type a number above 0, with a unit if you like: 350 cm², 2.2 m². A bare number is cm²." : "Not a length. Type a number above 0, with a unit if you like: 120 mm, 4.5 m. A bare number is mm."));
        this.unbad(k);
        tun(t(area ? "Reference area" : "Reference length"), x => { if (area) { if (v) x.area = v; else delete x.area; } else if (v) x.length = v; else delete x.length; });
      } else if (k === "tabout") {
        const v = el.value, info = this.tunnelInfo(fl);
        this.unbad("taboutpt");
        tun(t("Moment centre"), x => { if (v === "origin") x.about = "origin"; else if (v === "point") x.about = (info ? [0, 1, 2].map(a => Number((0.5 * (info.lo[a] + info.hi[a])).toPrecision(6))) : [0, 0, 0]) as [number, number, number]; else delete x.about; });
      } else if (k === "taboutpt") {
        const v = parsePoint(el.value);
        if (!v) return this.refuse(el, k, t("Not a point. Type three numbers in mm with commas between: 25, 0, 0."));
        this.unbad(k);
        tun(t("Moment centre"), x => { x.about = v; });
      } else return false;
      // the keyboard carries on from the field that changed
      const sel = `#sim-tree [data-k="${k}"]${el.dataset.s ? `[data-s="${el.dataset.s}"]` : ""}`;
      this.refocus = sel;
      queueMicrotask(() => this.treeShown());
      return true;
    }
    if (k === "fheat" || k === "fheatin" || k === "fwalls" || k === "fwfrom" || k === "fwallv" || k === "fdown" || k === "fcp" || k === "fk") {
      const heat = (fn: (h: FlowHeatSetup) => void) => set(t("Heat"), f => { f.heat ??= { ...DEFAULT_HEAT, on: false }; fn(f.heat); });
      const keep = () => { this.unbad(k); this.refocus = `#sim-tree [data-k="${k}"]`; queueMicrotask(() => this.treeShown()); };
      if (k === "fheat") { const on = (el as HTMLInputElement).checked; this.refocus = '#sim-tree [data-k="fheat"]'; heat(h => { h.on = on; if (on && !h.down && !this.setup()?.openings.length && this.setup()?.inside) h.down = { axis: 2, sign: -1 }; }); if (on && this.plot.kind !== "t") this.plot.kind = "t"; }
      else if (k === "fheatin") {
        const v = parseTemp(el.value);
        if (v === null) return this.refuse(el, k, t("Type a temperature in °C, like 20. With a unit if you like: 68 F, 293 K."));
        keep(); heat(h => { h.inlet = v; });
      } else if (k === "fwalls") {
        const w: WallHeat = el.value === "temp" || el.value === "power" || el.value === "flux" || el.value === "thermal" ? el.value : "none";
        this.bads.delete("fwallv"); this.refocus = '#sim-tree [data-k="fwalls"]';
        const first = (this.host.doc()?.studies ?? []).find(x => x.kind === "thermal")?.id;
        heat(h => { if (h.walls !== w) { h.walls = w; h.value = WALL_HEAT_DEFAULT[w]; if (w === "thermal" && first) h.from ??= first; } });
      } else if (k === "fwfrom") {
        const id = el.value; this.refocus = '#sim-tree [data-k="fwfrom"]';
        if (id) heat(h => { h.from = id; });
      } else if (k === "fwallv") {
        const w = fl.heat?.walls ?? "none", v = w === "temp" ? parseTemp(el.value) : parsePower(el.value, w === "flux");
        if (v === null) return this.refuse(el, k, t(w === "temp" ? "Type a temperature in °C, like 60. With a unit if you like: 140 F, 333 K." : w === "power" ? "Type the heat in watts, like 10. Below 0 the walls take heat away." : "Type the heat in W/m², like 500. Below 0 the walls take heat away."));
        keep(); heat(h => { h.value = v; });
      } else if (k === "fdown") { const d = parseDir(el.value); this.refocus = '#sim-tree [data-k="fdown"]'; heat(h => { if (d) h.down = d; else delete h.down; }); }
      else {
        const v = Number(el.value.replace(",", "."));
        if (!(v > 0)) return this.refuse(el, k, t(k === "fcp" ? "Type a specific heat above 0, in J/(kg·K): water is 4182, air 1006." : "Type a conductivity above 0, in W/(m·K): water is 0.6, air 0.026."));
        keep(); set(tAs("Fluid", "Fluid (flow)"), f => { const c: FluidRef = { ...f.fluid, custom: true }; if (k === "fcp") c.cp = v; else c.k = v; f.fluid = c; });
      }
      return true;
    }
    if (k === "fname") { const v = el.value.trim(); if (v) set(tAs("Fluid", "Fluid (flow)"), f => { f.fluid.name = v; }); else this.host.render(); return true; }
    if (k === "frho" || k === "fmu") {
      const v = Number(el.value.replace(",", "."));
      if (!(v > 0)) return this.refuse(el, k, t(k === "frho" ? "Type a density above 0, in kg/m³: water is 998, air 1.2." : "Type a viscosity above 0, in mPa·s: water is 1, air 0.018."));
      this.unbad(k);
      this.refocus = `#sim-tree [data-k="${k}"]`;
      queueMicrotask(() => this.treeShown());
      set(tAs("Fluid", "Fluid (flow)"), f => { const c: FluidRef = { ...f.fluid, custom: true }; if (k === "frho") c.rho = v; else c.mu = v * 1e-3; f.fluid = c; });
      return true;
    }
    return false;
  }

  /** The fan frame size whose bore is nearest a round hole of diameter `d` mm (0 = none within 15 %). */
  private fitSize(d: number): number {
    let best = 0, gap = Infinity;
    for (const sz of FAN_SIZES) { const g = Math.abs(fanFrame(sz).bore - d) / d; if (g < gap) { gap = g; best = sz; } }
    return gap <= 0.15 ? best : 0;
  }

  /** The opening panel (`#sim-pm`). */
  renderPanel(pm: HTMLElement) {
    if (this.redit) { this.renderRotorPanel(pm); return; }
    if (this.pedit) { this.renderPorousPanel(pm); return; }
    if (this.wedit) { this.renderWallPanel(pm); return; }
    const e = this.edit;
    if (!e) return;
    const d = e.draft, kind = kindOf(d), lid = this.lidShown(d);
    const shown = e.typed ?? shownOpening(d), bare = /^[-+\d.,eE\s]*$/.test(shown);
    const label = d.type === "flow" ? t("Flow rate") : d.type === "velocity" ? t("Velocity") : d.type === "fan" ? t("Highest pressure") : d.type === "vent" ? t("Open area") : t("Pressure");
    const range = d.type === "flow" ? t("With a unit if you like: 2 L/min, 0.5 m³/h, 10 CFM") : d.type === "velocity" ? t("Liquids usually 0.1 to 20 m/s, air 1 to 60 m/s. With a unit if you like: 30 km/h")
      : d.type === "fan" ? t("At no flow, from the data sheet. With a unit if you like: 40 Pa, 4 mmH2O")
      : d.type === "vent" ? t("How much of the opening is open, in per cent: a perforated plate 30 to 60, a wire grille about 80. Or the loss coefficient itself: K 4")
      : t("Gauge pressure: 0 = open to the atmosphere. With a unit if you like: 2 kPa, 0.1 bar");
    const shown2 = e.typed2 ?? shownFanFlow(d), bare2 = /^[-+\d.,eE\s]*$/.test(shown2), range2 = t("At no pressure, from the data sheet. With a unit if you like: 60 m³/h, 35 CFM");
    const unit = d.type === "vent" ? (/^[\s\d.,]*$/.test(shown) ? "%" : "") : bare ? unitOf(d.type) : "";
    const lib = fanById(d.fan), fits = lid && lidRound(lid) ? this.fitSize(2 * lid.r) : 0;
    const pick = d.type !== "fan" ? "" : `<label class="pm-field pm-col"><span>${esc(t("Model"))}</span><select data-k="ofanmodel"${lib ? ` title="${esc(lib.id)}"` : ""}><option value="">${esc(t("Typed from a data sheet"))}</option>`
      + FAN_SIZES.map(sz => `<optgroup label="${esc(sz === fits ? t("{n} mm frame (fits this hole)", { n: sz }) : t("{n} mm frame", { n: sz }))}">`
        + FANS.filter(f => f.size === sz && !f.kind).map(f => `<option value="${esc(f.id)}"${f.id === d.fan ? " selected" : ""} translate="no">${esc(`${f.id} (${f.size}×${f.thick}, ${f.volt} V)`)}</option>`).join("") + `</optgroup>`).join("")
      + BLOWER_SIZES.map(sz => `<optgroup label="${esc(t("Radial blowers, {n} mm", { n: sz }))}">`
        + FANS.filter(f => f.size === sz && f.kind === "blower").map(f => `<option value="${esc(f.id)}"${f.id === d.fan ? " selected" : ""} translate="no">${esc(`${f.id} (${f.size}×${f.thick}, ${f.volt} V)`)}</option>`).join("") + `</optgroup>`).join("")
      + `</select></label>`
      + (lib ? `<p class="sim-note muted" data-v="ofanmodelnote">${esc(t("Source: {s}. Type a number below to use your own.", { s: t(lib.source) }))}</p>`
        : `<p class="sim-note muted">${esc(t("From the library, or type the two numbers of your data sheet below."))}</p>`);
    const fan = d.type !== "fan" ? "" : `<label class="pm-field"><span>${esc(t("Free flow"))}</span><span class="pm-in"><input type="text" data-spin data-k="ofan" value="${esc(shown2)}" title="${esc(range2)}" spellcheck="false" translate="no"${e.bad2 ? ` aria-invalid="true" aria-describedby="sim-ofan-err"` : ""} />${bare2 ? `<span class="muted">${esc(unitOf("flow"))}</span>` : ""}</span></label>`
      + (e.bad2 ? `<p class="sim-prob" id="sim-ofan-err" data-v="ofanbad" role="alert">${esc(e.bad2)}</p>` : `<p class="sim-note muted">${esc(range2)}</p>`)
      + `<p class="sim-note muted" data-v="ofannote">${esc(lib ? (lib.kind === "blower" ? t("Between these two numbers it follows a typical radial blower curve (makers publish theirs only as a picture). Put this opening on the blower's outlet. The solve finds where the curve meets what the model resists with.") : t("Between these two numbers it follows a typical axial curve (makers publish theirs only as a picture). The solve finds where it meets what the model resists with.")) : t("Between the two numbers the fan's pressure is taken to fall in a straight line. The flow found is where that line meets what the model resists with."))}</p>`;
    const vent = d.type !== "vent" ? "" : `<p class="sim-note muted" data-v="oventk">${esc(t("Loss coefficient K = {k}: the flow loses K times its dynamic pressure, counted on the whole opening", { k: num(d.value, 3) }))}</p>`;
    pm.innerHTML = `<div class="pm-head pm-top"><h3>${esc(t("Opening"))}</h3><span class="pm-okc"><button class="pm-ok" data-k="ok" title="${esc(t("OK (Enter)"))}" aria-label="${esc(t("OK (Enter)"))}">✓</button><button class="pm-cancel" data-k="cancel" title="${esc(t("Cancel (Esc)"))}" aria-label="${esc(t("Cancel (Esc)"))}">✕</button></span></div>`
      + `<label class="pm-field"><span>${esc(t("Name"))}</span><input type="text" data-k="name" value="${esc(d.name)}" spellcheck="false" translate="no" /></label>`
      + `<fieldset class="pm-group"><legend>${esc(t("Where"))}</legend><div class="pm-box focus sim-faces" data-v="olid" role="status" tabindex="0">${lid ? esc(lidRound(lid) ? t("Round hole Ø {d} mm", { d: num(2 * lid.r, 3) }) : t("Hole of {a} mm²", { a: num(lid.area, 3) })) : esc(t("Click a hole on the model"))}</div><p class="sim-note muted">${esc(t("Click another hole to move it."))}</p></fieldset>`
      + `<fieldset class="pm-group"><legend>${esc(t("Condition"))}</legend>`
      + `<label class="pm-field"><span>${esc(t("Type"))}</span><select data-k="okind">${OPENING_KINDS.map(k => `<option value="${k}"${k === kind ? " selected" : ""}>${esc(t(k === "pressure" ? "Outlet: open to a pressure" : OPENING_LABEL[k]))}</option>`).join("")}</select></label>`
      + pick
      + `<label class="pm-field"><span>${esc(label)}</span><span class="pm-in"><input type="text" data-spin data-k="oval" value="${esc(shown)}" title="${esc(range)}" spellcheck="false" translate="no"${e.bad ? ` aria-invalid="true" aria-describedby="sim-oval-err"` : ""} />${unit ? `<span class="muted">${esc(unit)}</span>` : ""}</span></label>`
      + (e.bad ? `<p class="sim-prob" id="sim-oval-err" data-v="ovalbad" role="alert">${esc(e.bad)}</p>` : `<p class="sim-note muted">${esc(range)}</p>`)
      + fan + vent
      + `</fieldset>`
      + this.pulseGroup(d, e);
    const box = pm.querySelector<HTMLElement>('[data-v="olid"]');
    if (box) wireClearBox(box, {
      key: "olid", name: t("Where"), filled: !!lid, pick: () => box.focus(),
      clear: () => { d.face = ""; this.host.render(); this.draw(); },
    });
  }

  /** How a flow or velocity opening changes in a run in time (FR-FBC-007): holds, a sine about its value, or a share by an expression of t. */
  private pulseGroup(d: FlowOpening, e: NonNullable<FlowUi["edit"]>): string {
    if (d.type !== "flow" && d.type !== "velocity") return "";
    const p = d.pulse, kind = p?.kind ?? "", inTime = !!this.setup()?.time, bp = e.badP;
    const field = (k: string, label: string, v: string, unit: string, help: string) => {
      const bad = bp?.k === k;
      return `<label class="pm-field"><span>${esc(label)}</span><span class="pm-in"><input type="text" data-spin data-k="${k}" value="${esc(bad ? bp!.text : v)}" title="${esc(help)}" spellcheck="false" translate="no"${bad ? ` aria-invalid="true" aria-describedby="sim-${k}-err"` : ""} />${unit ? `<span class="muted" translate="no">${unit}</span>` : ""}</span></label>`
        + (bad ? `<p class="sim-prob" id="sim-${k}-err" data-v="pulsebad" role="alert">${esc(bp!.msg)}</p>` : "");
    };
    let html = `<fieldset class="pm-group sim-pulse"><legend>${esc(t("Over time"))}</legend>`
      + `<label class="pm-field"><span>${esc(t("The value"))}</span><select data-k="opulse">${[["", "Stays the same"], ["sine", "Sine wave"], ["expr", "Expression of t"]].map(([v, l]) => `<option value="${v}"${v === kind ? " selected" : ""}>${esc(t(l))}</option>`).join("")}</select></label>`;
    if (p?.kind === "sine") html += field("opamp", t("Swing"), num(p.amp * 100, 4), "%", t("How far it swings either side of its value, in per cent of it: 50 = from half to one and a half times"))
      + field("opper", t("Period"), formatTime(p.period), "", t("One whole swing, in seconds of flow time. With a unit if you like: 0.8 s, 500 ms"));
    else if (p?.kind === "expr") html += `<label class="pm-field pm-col"><span>${esc(t("Share of the value at t, s"))}</span><input type="text" data-k="opexpr" value="${esc(bp?.k === "opexpr" ? bp.text : p.f)}" spellcheck="false" translate="no"${bp?.k === "opexpr" ? ` aria-invalid="true" aria-describedby="sim-opexpr-err"` : ""} /></label>`
      + (bp?.k === "opexpr" ? `<p class="sim-prob" id="sim-opexpr-err" data-v="pulsebad" role="alert">${esc(bp.msg)}</p>` : `<p class="sim-note muted">${esc(t("For example 1 + 0.3*sin(2*pi*t/0.8): 1 = the value above"))}</p>`);
    if (kind) html += `<p class="sim-note muted" data-v="pulsenote">${esc(t(inTime ? "Used while the flow is stepped in time." : "Used only when the study steps the flow in time (Time section); a steady solve takes the value above."))}</p>`;
    return html + `</fieldset>`;
  }

  panelClick(k: string | undefined): boolean {
    if (this.redit) { if (k === "ok") this.rok(); else if (k === "cancel") this.rcancel(); return true; }
    if (this.pedit) { if (k === "ok") this.pok(); else if (k === "cancel") this.pcancel(); return true; }
    if (this.wedit) { if (k === "ok") this.wok(); else if (k === "cancel") this.wcancel(); return true; }
    if (!this.edit) return false;
    if (k === "ok") this.ok();
    else if (k === "cancel") this.cancel();
    return true;
  }

  panelChange(el: HTMLInputElement | HTMLSelectElement): boolean {
    if (this.redit) { this.rotorChange(el); return true; }
    if (this.pedit) { this.porousChange(el); return true; }
    if (this.wedit) { this.wallChange(el); return true; }
    const e = this.edit;
    if (!e) return false;
    const d = e.draft, k = el.dataset.k;
    if (k === "name") d.name = el.value.trim() || d.name;
    else if (k === "okind") {
      const was = d.type, auto = /^(Inlet|Outlet|Fan|Grille|Вход|Выход|Вентилятор|Решётка) \d+$/.test(d.name) ? Number(d.name.split(" ")[1]) : 0;
      setKind(d, el.value as OpeningKind);
      if (d.type !== "flow" && d.type !== "velocity") { delete d.pulse; delete e.badP; }
      if (d.type !== was) { d.value = 0; delete d.text; delete e.typed; delete e.typed2; if (d.type === "vent") Object.assign(d, DEFAULT_VENT); }
      if (auto) d.name = this.nameFor(d, auto);
      delete e.bad; delete e.bad2;
    } else if (k === "ofanmodel") {
      useFan(d, el.value || null);
      delete e.bad; delete e.bad2; delete e.typed; delete e.typed2;
    } else if (k === "oval") {
      const v = parseOpeningValue(el.value, d.type);
      if (v !== null) delete d.fan;
      if (v === null) e.bad = t(d.type === "flow" ? "Not a flow rate. Type a number, with a unit if you like: 2 L/min, 0.5 m³/h." : d.type === "velocity" ? "Not a velocity. Type a number, with a unit if you like: 1.5 m/s, 30 km/h." : d.type === "vent" ? "Not an open area. Type the per cent that is open, 1 to 100, or the loss coefficient as K 4." : "Not a pressure. Type a number, with a unit if you like: 2 kPa, 0.1 bar.");
      if (v === null) e.typed = el.value;
      else { d.value = v; delete e.bad; delete e.typed; if (d.type === "vent") d.text = /^\s*[kKкК]/.test(el.value) ? `K ${num(v, 3)}` : `${el.value.replace(/[%\s]/g, "").replace(",", ".")} %`; else if (/[a-zA-Z³/]/.test(el.value)) d.text = el.value.trim().replace(/\s+/g, " "); else delete d.text; }
    } else if (k === "opulse") {
      delete e.badP;
      if (el.value === "sine") d.pulse = { kind: "sine", amp: 0.5, period: 1 };
      else if (el.value === "expr") d.pulse = { kind: "expr", f: "1 + 0.5*sin(2*pi*t)" };
      else delete d.pulse;
    } else if (k === "opamp" && d.pulse?.kind === "sine") {
      const v = Number(el.value.replace(",", ".").replace("%", "").trim());
      if (!Number.isFinite(v) || v < 0 || v > 100) e.badP = { k, msg: t("Not a swing. Type per cent from 0 to 100: 50 swings from half to one and a half times the value."), text: el.value };
      else { d.pulse.amp = v / 100; delete e.badP; }
    } else if (k === "opper" && d.pulse?.kind === "sine") {
      const v = parseTime(el.value);
      if (!(v > 0) || v > 1e5) e.badP = { k, msg: t("Not a time. Type seconds above 0, with a unit if you like: 2 s, 500 ms."), text: el.value };
      else { d.pulse.period = v; delete e.badP; }
    } else if (k === "opexpr" && d.pulse?.kind === "expr") {
      const bad = exprIssue(el.value);
      if (bad) e.badP = { k, msg: `${t("The expression cannot be read")}: ${t(bad.key, bad.params)}`, text: el.value };
      else { d.pulse = { kind: "expr", f: el.value.trim() }; delete e.badP; }
    } else if (k === "ofan") {
      const v = parseOpeningValue(el.value, "flow");
      if (v === null) { e.bad2 = t("Not a flow rate. Type a number, with a unit if you like: 2 L/min, 0.5 m³/h."); e.typed2 = el.value; }
      else { d.flow = v; delete d.fan; delete e.bad2; delete e.typed2; if (/[a-zA-Z³/]/.test(el.value)) d.flowText = el.value.trim().replace(/\s+/g, " "); else delete d.flowText; }
    }
    this.host.render(); this.draw();
    // the panel was drawn again: the keyboard goes back to the field (Tab from a text field is moved on by the panel itself)
    if (!document.activeElement || document.activeElement === document.body) document.querySelector<HTMLElement>(`#sim-pm [data-k="${k}"]`)?.focus();
    return true;
  }

  // ---------- drawing ----------

  private lidMesh(l: LidLoop, color: number, hot: boolean, id: string) {
    const n = new THREE.Vector3(...l.n), o = new THREE.Vector3(...l.o);
    const u = new THREE.Vector3(1, 0, 0);
    if (Math.abs(n.x) > 0.9) u.set(0, 1, 0);
    u.sub(n.clone().multiplyScalar(u.dot(n))).normalize();
    const v = new THREE.Vector3().crossVectors(n, u);
    const np = l.pts.length / 3, flat: THREE.Vector2[] = [], pos: number[] = [];
    for (let i = 0; i < np; i++) { const p = new THREE.Vector3(l.pts[3 * i], l.pts[3 * i + 1], l.pts[3 * i + 2]); pos.push(p.x, p.y, p.z); p.sub(o); flat.push(new THREE.Vector2(p.dot(u), p.dot(v))); }
    const tri = THREE.ShapeUtils.triangulateShape(flat, []);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(tri.flat());
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: hot ? 0.6 : 0.4, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    mesh.renderOrder = 2900; mesh.userData.flow = `lid:${id}`; mesh.raycast = () => {};
    const ring = new THREE.LineLoop(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)), new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true }));
    ring.renderOrder = 2901; ring.userData.flow = `ring:${id}`; ring.raycast = () => {};
    this.marks.add(mesh, ring);
  }

  /** Lids, the hovered pipe end, the leak line and the region, on the model. */
  draw() {
    for (const o of [...this.marks.children]) {
      this.marks.remove(o);
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose?.();
      if (o instanceof THREE.ArrowHelper) o.dispose();
    }
    const model = this.host.model(), fl = this.setup(), v = this.host.viewer;
    this.marks.removeFromParent();
    if (!model || !fl || cmTab() !== "simulation") { if (this.plotG.parent) { this.drawPlots(); this.host.legend(); } v.invalidate(); return; }
    model.frame.add(this.marks);
    const len = v.modelSize * 0.1;
    const list = this.opens(fl).filter(o => o.id !== this.edit?.draft.id).map(o => ({ o, hot: false }));
    if (this.edit) list.push({ o: this.edit.draft, hot: true });
    for (const { o, hot } of list) {
      const l = this.lidShown(o);
      if (!l) continue;
      const inlet = drivesIn(o), color = inlet ? IN_COLOR : OUT_COLOR;
      this.lidMesh(l, color, hot, o.id);
      // an arrow along the flow: into the model at an inlet, out of it at an outlet (the lid's normal points out)
      const n = new THREE.Vector3(...l.n), at = new THREE.Vector3(...l.o), L = Math.max(len, 2.5 * l.r);
      const arrow = inlet ? new THREE.ArrowHelper(n.clone().negate(), at.clone().addScaledVector(n, L), L, color, L * 0.3, L * 0.14) : new THREE.ArrowHelper(n, at, L, color, L * 0.3, L * 0.14);
      arrow.userData.flow = `arrow:${o.id}`;
      arrow.traverse(x => { x.raycast = () => {}; x.renderOrder = 2902; const m = (x as THREE.Mesh).material as THREE.Material | undefined; if (m) { m.depthTest = false; m.transparent = true; } });
      this.marks.add(arrow);
    }
    if (fl.type !== "tunnel") { this.drawWallItems(fl); this.drawPorous(fl); this.drawRotors(fl); }
    const info = fl.type === "tunnel" && fl.tunnel ? this.tunnelInfo(fl) : null;
    if (info && fl.tunnel) {
      // the tunnel's box, the ground under the model and the wind's arrow ahead of it
      const tn = fl.tunnel, { lo, hi } = info.box, pts: number[] = [];
      const corner = (k: number) => [k & 1 ? hi[0] : lo[0], k & 2 ? hi[1] : lo[1], k & 4 ? hi[2] : lo[2]];
      for (let k = 0; k < 8; k++) for (const b of [1, 2, 4]) if (!(k & b)) pts.push(...corner(k), ...corner(k | b));
      const box = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pts, 3)), new THREE.LineBasicMaterial({ color: TUNNEL_COLOR, transparent: true, opacity: 0.8 }));
      box.renderOrder = 2890; box.userData.flow = "tunnel"; box.raycast = () => {};
      this.marks.add(box);
      if (tn.ground !== "none") {
        const u = tn.up.axis, at = tn.up.sign > 0 ? lo[u] : hi[u], a = (u + 1) % 3, b = (u + 2) % 3, q: number[] = [];
        for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const p = [0, 0, 0]; p[u] = at; p[a] = i ? hi[a] : lo[a]; p[b] = j ? hi[b] : lo[b]; q.push(...p); }
        const geo = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(q, 3));
        geo.setIndex([0, 1, 2, 0, 2, 3]);
        const g = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: GROUND_COLOR, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }));
        g.renderOrder = 2889; g.userData.flow = `ground:${tn.ground}`; g.raycast = () => {};
        this.marks.add(g);
      }
      if (info.sym && info.cuts) {
        // the symmetry plane, a little larger than the model
        const u = info.sym.axis, a = (u + 1) % 3, b = (u + 2) % 3, q: number[] = [], m = 0.2 * info.L;
        for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const p = [0, 0, 0]; p[u] = info.sym.at; p[a] = Math.max(lo[a], i ? info.hi[a] + m : info.lo[a] - m); p[b] = Math.max(lo[b], j ? info.hi[b] + m : info.lo[b] - m); q.push(...p); }
        const geo = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(q, 3));
        geo.setIndex([0, 1, 2, 0, 2, 3]);
        const g = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: SYMMETRY_COLOR, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
        g.renderOrder = 2889; g.userData.flow = `symmetry:${AXES[u]}`; g.raycast = () => {};
        this.marks.add(g);
      }
      const w = new THREE.Vector3(...info.wind), L = info.L, c = new THREE.Vector3(0.5 * (info.lo[0] + info.hi[0]), 0.5 * (info.lo[1] + info.hi[1]), 0.5 * (info.lo[2] + info.hi[2]));
      const half = 0.5 * (info.hi[tn.wind.axis] - info.lo[tn.wind.axis]), al = 0.6 * L;
      const arrow = new THREE.ArrowHelper(w, c.clone().addScaledVector(w, -(half + 0.25 * L + al)), al, IN_COLOR, al * 0.3, al * 0.14);
      arrow.userData.flow = `wind:${dirLabel(tn.wind)}`; arrow.userData.dir = [...info.wind];
      arrow.traverse(x => { x.raycast = () => {}; x.renderOrder = 2902; const m = (x as THREE.Mesh).material as THREE.Material | undefined; if (m) { m.depthTest = false; m.transparent = true; } });
      this.marks.add(arrow);
    }
    if (this.hover && this.armed() && !this.openingShown(this.hover.lid)) this.lidMesh(this.hover.lid, HOVER_COLOR, false, "hover");
    const c = this.check;
    if (c && c.state === "done" && c.r.leak && c.r.leak.length >= 6) {
      const L = c.r.leak, n = L.length / 3;
      const line = new THREE.Line(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(L, 3)), new THREE.LineBasicMaterial({ color: LEAK_COLOR, depthTest: false, transparent: true }));
      line.renderOrder = 2903; line.userData.flow = "leak"; line.raycast = () => {};
      const a = new THREE.Vector3(L[3 * n - 6], L[3 * n - 5], L[3 * n - 4]), b = new THREE.Vector3(L[3 * n - 3], L[3 * n - 2], L[3 * n - 1]), d = b.clone().sub(a);
      const al = Math.max(len * 0.6, d.length() * 2);
      const tip = new THREE.ArrowHelper(d.clone().normalize(), b, al, LEAK_COLOR, al * 0.45, al * 0.22);
      tip.userData.flow = "leaktip";
      tip.traverse(x => { x.raycast = () => {}; x.renderOrder = 2903; const m = (x as THREE.Mesh).material as THREE.Material | undefined; if (m) { m.depthTest = false; m.transparent = true; } });
      this.marks.add(line, tip);
    }
    if (c && c.state === "done" && c.r.seed && !this.opens(fl).length && fl.inside) {
      // the air the click found: an orange dot seen through the model
      const dot = new THREE.Mesh(new THREE.SphereGeometry(len * 0.08, 16, 12), new THREE.MeshBasicMaterial({ color: AIR_COLOR, depthTest: false, transparent: true }));
      dot.position.set(c.r.seed[0], c.r.seed[1], c.r.seed[2]);
      dot.renderOrder = 2904; dot.userData.flow = "air"; dot.raycast = () => {};
      this.marks.add(dot);
    }
    if (c && c.state === "done" && this.closed() && (this.showRegion || performance.now() < this.flashUntil)) {
      // the fluid cells as boxes seen through the model
      const cells = c.r.cells, n = cells.length / 5, step = Math.max(1, Math.ceil(n / SHOW_CELLS));
      const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: REGION_COLOR, transparent: true, opacity: 0.22, depthTest: false, depthWrite: false }), Math.ceil(n / step));
      const m4 = new THREE.Matrix4();
      let k = 0;
      for (let i = 0; i < n; i += step) {
        const s = cells[5 * i + 3] * Math.cbrt(Math.max(0.05, Math.min(1, cells[5 * i + 4])));
        m4.makeScale(s, s, s).setPosition(cells[5 * i], cells[5 * i + 1], cells[5 * i + 2]);
        inst.setMatrixAt(k++, m4);
      }
      inst.count = k; inst.renderOrder = 2890; inst.userData.flow = "region"; inst.raycast = () => {};
      this.marks.add(inst);
    }
    // a rebuild replaces the part's group: the plots go onto the new one
    if ((this.plotG.parent === model.frame) !== this.plotsWanted()) { this.drawPlots(); this.host.legend(); }
    v.invalidate();
  }

  /** The hovered lid is an opening drawn already (no second outline over it). */
  private openingShown(l: LidLoop): boolean { const o = this.openingAt(l); return !!o && o.id !== this.edit?.draft.id; }
}


/** The app's reason (English, from the shell) in the shown language. */
function cardWhy(w: string): string {
  if (/kind of flow problem/.test(w)) return t("this kind of flow problem does not run on the card yet");
  if (/busy/.test(w)) return t("the card is busy with another flow solve");
  if (/no graphics card solver/.test(w)) return t("this build has no card solver");
  if (/no graphics card was found|not a separate graphics card/.test(w)) return t("no separate graphics card was found");
  if (/differed/.test(w)) return t("its answers differed from the processor's in the check");
  if (/memory|holds .* in one array/.test(w)) return t("the card has too little memory for this flow");
  if (/could not be started/.test(w)) return t("the card could not be started");
  return t("the card stopped with an error");
}
