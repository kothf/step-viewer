// Flow analysis: the page's side of the flow worker. The region check (FR-FSTU-012) runs in a worker of its own,
// so it can run beside anything else; a newer check ends the older one.
import { askedThreads, getPref, nativeWanted } from "../prefs";
import FlowWorker from "./flow.worker?worker";
import type { CardNote } from "./native";
import type { FilmsReply, FlowReply, ParticleReply, RegionReply, RegionRequest, SaveReply, SliceReply, SolveReply, StreamReply, SurfaceReply } from "./flow.worker";
import type { FlowProgress, FlowRunInput, FlowRunResult } from "./run";
import type { TunnelInput, TunnelResult } from "./tunnel";
import { threadsFor } from "../sim/client";
import type { ParticleSpec } from "./particles";
import type { FlowSaved } from "./save";

/** The message of a solve the user stopped. */
export const FLOW_STOPPED = "E-FL-STOPPED";

export type RegionResult = RegionReply["region"];
export type SliceResult = SliceReply["slice"];
export type StreamResult = StreamReply["streams"];
export type SurfaceResult = SurfaceReply["surface"];
export type FilmsResult = FilmsReply["films"];
export type ParticleResult = ParticleReply["particles"];
/** The worker no longer holds the fields of the solve (it was stopped, or solved again since). */
export const FLOW_NO_SOLUTION = "E-FL-NOSOLUTION";

export class FlowClient {
  private checker: Worker | null = null;
  private seq = 0;
  private wait: { id: number; resolve: (r: RegionResult | null) => void; reject: (e: Error) => void } | null = null;

  /** Finds the fluid region; resolves with null when a newer check took its place. */
  region(q: Omit<RegionRequest, "id" | "type">): Promise<RegionResult | null> {
    if (this.wait) {
      // the worker is busy with a check nobody waits for any more: a fresh one answers sooner
      this.wait.resolve(null); this.wait = null;
      this.checker?.terminate(); this.checker = null;
    }
    const w = (this.checker ??= new FlowWorker()), id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.wait = { id, resolve, reject };
      w.onmessage = (e: MessageEvent<FlowReply>) => {
        const m = e.data;
        if (m.id !== id || this.wait?.id !== id) return;
        this.wait = null;
        if ("error" in m) reject(new Error(m.error));
        else if ("region" in m) resolve(m.region);
      };
      w.onerror = e => { if (this.wait?.id === id) { this.wait = null; this.checker?.terminate(); this.checker = null; reject(new Error(e.message)); } };
      w.postMessage({ id, type: "region", ...q } satisfies RegionRequest);
    });
  }

  private solver: Worker | null = null;
  private job: { id: number; reject: (e: Error) => void } | null = null;
  /** Threads the last finished solve ran on (debug, tests). */
  threads = 0;
  /** What the app said about the graphics card in the last solve (null = not asked, or solved in the page). */
  card: CardNote | null = null;

  get solving() { return !!this.job; }

  /** The solver's worker, made on first use. */
  private worker(): Worker {
    let w = this.solver;
    if (!w) {
      w = this.solver = new FlowWorker();
      const asked = askedThreads();
      w.postMessage({ id: 0, type: "threads", n: asked > 0 ? asked : threadsFor(navigator.hardwareConcurrency || 1), ...(nativeWanted() === false ? { native: false } : {}) });
      w.onmessage = e => this.answer(e.data as FlowReply);
      w.onerror = () => this.dropPlots();
    }
    return w;
  }
  /** Gives a plot's answer to whoever asked; false when the message is no plot's. */
  private answer(m: FlowReply): boolean {
    const pl = this.plots.get(m.id);
    if (!pl) return false;
    this.plots.delete(m.id);
    if ("error" in m) pl.reject(new Error(m.error)); else pl.resolve(m);
    return true;
  }

  /** Solves a study in a worker of its own, on all the cores (`?simthreads=<n>` = that many). */
  solve(input: FlowRunInput, onProgress: (p: FlowProgress) => void): Promise<FlowRunResult> {
    return this.run({ type: "solve", input }, onProgress) as Promise<FlowRunResult>;
  }

  /** Blows the wind over a model (`runTunnel`), in the same worker and with the same progress as `solve`. */
  tunnel(input: TunnelInput, onProgress: (p: FlowProgress) => void): Promise<TunnelResult> {
    return this.run({ type: "tunnel", input }, onProgress) as Promise<TunnelResult>;
  }

  private run(q: { type: "solve"; input: FlowRunInput } | { type: "tunnel"; input: TunnelInput }, onProgress: (p: FlowProgress) => void): Promise<FlowRunResult | TunnelResult> {
    if (this.job) return Promise.reject(new Error("E-FL-BUSY"));
    const id = ++this.seq, worker = this.worker();
    this.solved = null;
    this.dropPlots();
    return new Promise((resolve, reject) => {
      this.job = { id, reject };
      const end = () => { if (this.job?.id === id) this.job = null; };
      worker.onmessage = (e: MessageEvent<FlowReply>) => {
        const m = e.data;
        if (this.answer(m)) return;
        if (m.id !== id || this.job?.id !== id) return;
        if ("progress" in m) { onProgress(m.progress); return; }
        end();
        if ("error" in m) reject(new Error(m.error));
        else if ("result" in m) { this.threads = m.threads; this.card = m.card ?? null; this.solved = { id, box: m.box, range: m.range }; resolve(m.result); }
      };
      worker.onerror = e => { this.dropPlots(); if (this.job?.id !== id) return; end(); this.solver?.terminate(); this.solver = null; reject(new Error(e.message)); };
      // the graphics card only when Settings asks for it and the app's own solver runs (never with `?nonative`)
      worker.postMessage({ id, ...q, ...(getPref("flowGpu") && nativeWanted() !== false ? { card: true } : {}) });
    });
  }

  /** The last finished solve the worker still holds the fields of: its id, the fluid's box (mm) and the plots' scale. */
  solved: { id: number; box: { lo: number[]; hi: number[] }; range: SolveReply["range"] } | null = null;
  private plots = new Map<number, { resolve: (m: FlowReply) => void; reject: (e: Error) => void }>();
  private dropPlots() { for (const p of this.plots.values()) p.reject(new Error(FLOW_NO_SOLUTION)); this.plots.clear(); }
  private plot(q: ({ type: "slice"; axis: number; at: number; n?: number; win?: { lo: [number, number]; hi: [number, number] } } | { type: "streams"; seeds: Float32Array; within?: { lo: number[]; hi: number[] } } | { type: "surface" | "films"; pos: Float32Array; nrm: Float32Array; area?: Float32Array; tw?: Float32Array } | { type: "save" } | { type: "particles"; seeds: Float32Array; spec: ParticleSpec; exits?: number[]; within?: { lo: number[]; hi: number[] }; start?: "fluid" | "rest" }) & { frame?: number }): Promise<FlowReply> {
    const w = this.solver, of = this.solved?.id;
    if (!w || of === undefined || this.job) return Promise.reject(new Error(FLOW_NO_SOLUTION));
    const id = ++this.seq;
    return new Promise((resolve, reject) => { this.plots.set(id, { resolve, reject }); w.postMessage({ id, of, ...q }); });
  }

  /** The last solve as the model's file keeps it (null = too large), with the pictures of a run in time that were kept. */
  async save(): Promise<SaveReply["save"]> {
    const m = await this.plot({ type: "save" });
    if (!("save" in m)) throw new Error(FLOW_NO_SOLUTION);
    return m.save;
  }

  /** Puts a flow read from the model's file in the place of the last solve, so its plots can be asked for. */
  async load(saved: FlowSaved): Promise<NonNullable<FlowClient["solved"]>> {
    if (this.job) throw new Error("E-FL-BUSY");
    const w = this.worker(), id = ++this.seq;
    this.solved = null;
    this.dropPlots();
    const m = await new Promise<FlowReply>((resolve, reject) => { this.plots.set(id, { resolve, reject }); w.postMessage({ id, type: "load", saved }); });
    if (!("loaded" in m)) throw new Error(FLOW_NO_SOLUTION);
    return (this.solved = { id, ...m.loaded });
  }

  /** The solved fields on a plane square to `axis` (0..2) at `at` mm. */
  async slice(axis: number, at: number, n?: number, win?: { lo: [number, number]; hi: [number, number] }, frame?: number): Promise<SliceResult> {
    const m = await this.plot({ type: "slice", axis, at, n, win, frame });
    if (!("slice" in m)) throw new Error(FLOW_NO_SOLUTION);
    return m.slice;
  }

  /** Streamlines from seed points (mm, 3 per seed). */
  async streams(seeds: Float32Array, within?: { lo: number[]; hi: number[] }, frame?: number): Promise<StreamResult> {
    const m = await this.plot({ type: "streams", seeds, within, frame });
    if (!("streams" in m)) throw new Error(FLOW_NO_SOLUTION);
    return m.streams;
  }

  /** Particle paths from seed points (mm, 3 per seed); `exits` = box faces they leave through. */
  async particles(seeds: Float32Array, spec: ParticleSpec, o: { exits?: number[]; within?: { lo: number[]; hi: number[] }; start?: "fluid" | "rest"; frame?: number } = {}): Promise<ParticleResult> {
    const m = await this.plot({ type: "particles", seeds, spec, ...o });
    if (!("particles" in m)) throw new Error(FLOW_NO_SOLUTION);
    return m.particles;
  }

  /** Wall pressure (Pa) and wall shear (Pa) at points of the model's surface (mm) with their outward normals. */
  async surface(pos: Float32Array, nrm: Float32Array, frame?: number, mirror?: boolean): Promise<SurfaceResult> {
    const m = await this.plot({ type: "surface", pos, nrm, frame, ...(mirror === undefined ? {} : { mirror }) });
    if (!("surface" in m)) throw new Error(FLOW_NO_SOLUTION);
    return m.surface;
  }

  /** Film coefficients (W/(m²·K)) and air temperatures (°C) of the solved heat at points of the model's surface (mm). */
  async films(pos: Float32Array, nrm: Float32Array, area?: Float32Array, tw?: Float32Array): Promise<FilmsResult> {
    const m = await this.plot({ type: "films", pos, nrm, area, tw });
    if (!("films" in m)) throw new Error(FLOW_NO_SOLUTION);
    return m.films;
  }

  /** Stops the running solve: its worker ends (the solver has no pause between iterations to listen in). */
  cancel() {
    const j = this.job;
    if (!j) return;
    this.job = null;
    this.solver?.terminate(); this.solver = null;
    this.solved = null; this.dropPlots();
    j.reject(new Error(FLOW_STOPPED));
  }

  stop() {
    this.wait?.resolve(null); this.wait = null;
    this.checker?.terminate(); this.checker = null;
  }
}
