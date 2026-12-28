// Main-thread side of the kernel worker: starts it in the background, sends the
// tessellation's faces and edges so the worker can match them, and writes the
// exact values it returns back into the parts (volume, areas, lengths, radii,
// curvature). Measurements read those fields, so they become exact without a switch.
import type { PartData, V3 } from "../topology";
import type { ExportMesh, PartPatch } from "./occ";
import { applyPatch, probe } from "./patch";
import { nativePatch, type NativeExact } from "./nativeExact";
import { nativeExact } from "../nativeImport";
import type { SwReport } from "./sldFiles";
import { takeWorker } from "./spare";
import { occtUrl } from "../occtUrl";
import { cacheGet, cacheKey, cachePut } from "../buildCache";

export type KernelStatus = "off" | "loading" | "ready" | "partial" | "error";

let wasm: Promise<WebAssembly.Module> | null = null;
/** Compiles the full OpenCASCADE WASM once per page; workers get the module. */
export function compile(base: string) {
  wasm ??= (async () => {
    const url = occtUrl(base, "opencascade.full.wasm");
    try { return await WebAssembly.compileStreaming(fetch(url)); }
    catch { return WebAssembly.compile(await (await fetch(url)).arrayBuffer()); }
  })();
  wasm.catch(() => { wasm = null; });
  return wasm;
}

type Pending = { resolve: (v: any) => void; reject: (e: Error) => void };

/** A worker whose WASM heap has grown past this is replaced at the next file (OCCT objects are not freed one by one). */
const RECYCLE_HEAP = 1024 * 1024 * 1024;
/** A model closed or replaced by one with no B-rep stops a worker whose heap passed this (bytes). */
const SPARE_HEAP = 512 * 1024 * 1024;

export class KernelClient {
  private worker: Worker | null = null;
  private ready: Promise<void> | null = null;
  private abortReady: ((err: Error) => void) | null = null;
  private pending = new Map<number, Pending>();
  private seq = 0;
  /** WASM heap size of the current worker after its last file. */
  private heap = 0;
  /** The file in the worker now (null: none, or a model that has no B-rep, such as a mesh). */
  file: string | null = null;
  /**
   * A file whose exact values came from the disk cache: the worker reads it only when something needs its B-rep
   * (STEP export, a drawing), so reopening it costs no kernel time. `loading` is that read once started.
   */
  private lazy: { bytes: ArrayBuffer; name: string; loading?: Promise<void> } | null = null;
  status: KernelStatus = "off";
  /** Where the last open spent its time (ms), for `?debug` profiling. */
  timing: Record<string, number> = {};
  onStatus: ((s: KernelStatus, note?: string) => void) | null = null;

  constructor(private base: string) {}

  private set(s: KernelStatus, note?: string) { this.status = s; this.onStatus?.(s, note); }

  private call<T>(msg: Record<string, unknown>, transfer: Transferable[] = []): Promise<T> {
    const id = ++this.seq;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker!.postMessage({ ...msg, id }, transfer);
    });
  }

  private stop() {
    this.worker?.terminate();
    // An open waiting for this worker's set-up ends as cancelled instead of waiting for ever.
    this.abortReady?.(new Error("cancelled"));
    this.abortReady = null;
    this.worker = null;
    this.ready = null;
    this.file = null;
    this.heap = 0;
    for (const p of this.pending.values()) p.reject(new Error("cancelled"));
    this.pending.clear();
  }

  /**
   * A worker ready for the next file. Starting one costs seconds (the 50 MB module
   * sets itself up), so an idle worker is kept and reused; a busy one (still on
   * the last file) or one with a big heap is replaced.
   */
  private take() {
    if (this.worker && this.ready && !this.pending.size && this.heap < RECYCLE_HEAP) return this.ready;
    this.stop();
    const t = performance.now();
    // The page's spare worker when there is one (its set-up done or under way).
    const { w, ready, abort } = takeWorker(this.base);
    this.abortReady = abort;
    w.onmessage = (e: MessageEvent) => {
      const d = e.data, p = this.pending.get(d.id);
      if (!p) return;
      this.pending.delete(d.id);
      if (d.ok) p.resolve(d); else p.reject(new Error(d.error));
    };
    w.onerror = e => { for (const p of this.pending.values()) p.reject(new Error(e.message || "kernel worker failed")); this.pending.clear(); };
    this.worker = w;
    void ready.then(() => { this.timing.start = performance.now() - t; }, () => {});
    // A worker that failed to start is not reused.
    ready.catch(() => { if (this.ready === ready) this.stop(); });
    this.ready = ready;
    return ready;
  }

  /** Starts the kernel worker ahead of the first file, so its set-up is out of the way. */
  warm() {
    if (!this.worker) this.take().catch(() => {});
  }

  /** Stops background work for a model that has no B-rep (a mesh file, or a PCB). An idle worker stays for the next file. */
  clear() {
    // A worker left large by a big file gives its memory back now, not at the next file (WASM memory never shrinks).
    if (this.pending.size || this.heap > SPARE_HEAP) this.stop();
    this.file = null;
    this.lazy = null;
    this.set("off");
  }

  /**
   * Reads `bytes` in the worker and makes the parts exact. The read starts at once,
   * alongside the import; `parts` resolves once the import is done (null: it failed).
   * Resolves with how many parts matched. `native` = the desktop app's native reader job of this file
   * (null: the file was not read natively): its exact values stand in for the read here, and this worker
   * reads the file only when its B-rep is needed (export, drawings), as after a disk cache hit.
   */
  async open(bytes: ArrayBuffer, name: string, parts: Promise<PartData[] | null>, stillCurrent: () => boolean, quality = "",
    native?: Promise<number | null>) {
    this.set("loading");
    let t = performance.now();
    this.timing = {};
    const lap = (k: string) => { const n = performance.now(); this.timing[k] = n - t; t = n; };
    try {
      // A file still loading in the worker can't be interrupted: start a new worker.
      if (this.pending.size) this.stop();
      this.file = null;
      this.lazy = null;
      this.loadDone = null;
      // Opened before: the exact values are on disk, and the worker reads the file only when it is needed.
      const key = await cacheKey("exact", bytes, quality);
      const kept = await cacheGet<(PartPatch | null)[]>(key);
      if (kept) {
        const ps = await parts;
        if (!stillCurrent()) return 0;
        if (!ps) { this.set("off"); return 0; }
        if (kept.length === ps.length) {
          let n = 0;
          kept.forEach((p, i) => { if (p?.ok && applyPatch(ps[i], p)) n++; });
          this.file = name;
          this.lazy = { bytes, name };
          lap("cached");
          this.set(n === ps.length ? "ready" : n ? "partial" : "error");
          return n;
        }
      }
      const job = native ? await native : null;
      if (native && job == null) {
        // the import failed (or was not native): nothing to make exact unless parts came
        const ps = await parts;
        if (!stillCurrent()) return 0;
        if (!ps) { this.set("off"); return 0; }
      }
      if (job != null) {
        const xs = await nativeExact(job, stillCurrent).catch(() => null);
        const ps = await parts;
        if (!stillCurrent()) return 0;
        if (!ps) { this.set("off"); return 0; }
        if (xs && xs.length === ps.length) {
          const patches = ps.map((d, i) => nativePatch(xs[i] as NativeExact | null, probe(d)));
          lap("nexact");
          if (patches.some(p => p.ok)) void cachePut(key, patches);
          let n = 0;
          patches.forEach((p, i) => { if (p.ok && applyPatch(ps[i], p)) n++; });
          this.file = name;
          this.lazy = { bytes, name };
          this.set(n === ps.length ? "ready" : n ? "partial" : "error");
          return n;
        }
        // no exact values from the reader (an older one, or it failed): this worker reads the file
      }
      await this.take();
      lap("init");
      let loaded!: (ok: boolean) => void;
      this.loadDone = new Promise<boolean>(r => (loaded = r));
      let counts: number[], heap: number;
      try { ({ counts, heap } = await this.call<{ counts: number[]; heap: number }>({ type: "load", buffer: bytes, name }, [bytes])); }
      catch (err) { loaded(false); throw err; }
      loaded(true);
      this.heap = heap ?? 0;
      lap("load");
      const ps = await parts;
      if (!stillCurrent()) return 0;
      if (!ps) { this.set("off"); return 0; }
      t = performance.now();
      this.file = name;
      if (counts.length !== ps.length) { this.set("error", `${counts.length} ≠ ${ps.length} parts`); return 0; }
      const { patches } = await this.call<{ patches: (PartPatch | null)[] }>({ type: "exact", probes: ps.map(probe) });
      if (!stillCurrent()) return 0;
      lap("match");
      if (patches.some(p => p?.ok)) void cachePut(key, patches);
      let n = 0;
      patches.forEach((p, i) => { if (p?.ok && applyPatch(ps[i], p)) n++; });
      this.set(n === ps.length ? "ready" : n ? "partial" : "error");
      return n;
    } catch (err) {
      if ((err as Error).message === "cancelled") return 0;
      // The module may be left broken (an OCCT abort): the next file gets a new worker.
      this.stop();
      if (stillCurrent()) this.set("error", (err as Error).message);
      return 0;
    }
  }

  /** Settles once the worker has read (true) or failed to read (false) the file `open` was given. */
  private loadDone: Promise<boolean> | null = null;

  /**
   * The meshes of the file `open` is reading, made by this worker (occt-import-js's result format), for a file the
   * import worker could not read; null when the kernel could not read it either. `open` must be waiting for parts.
   */
  async meshes(ratio: number, ang: number): Promise<{ meshes: unknown[]; root: { name: string; meshes: number[]; children: unknown[] } } | null> {
    if (!this.loadDone || !(await this.loadDone) || !this.worker) return null;
    try { return await this.call({ type: "tessellate", ratio, ang }); } catch { return null; }
  }

  /** Reads a file whose exact values came from the disk cache into the worker (once), for its B-rep. */
  private loaded(): Promise<void> {
    const l = this.lazy;
    if (!l) return Promise.resolve();
    l.loading ??= (async () => {
      if (this.pending.size) this.stop();
      await this.take();
      if (this.lazy !== l) throw new Error("cancelled");
      this.file = l.name;
      // The bytes stay ours until the read is done, so a failed read can be tried again.
      await this.call({ type: "load", buffer: l.bytes.slice(0), name: l.name });
      if (this.lazy === l) this.lazy = null;
    })();
    l.loading.catch(() => { if (this.lazy === l) l.loading = undefined; });
    return l.loading;
  }

  /** Mesh export triangles of the listed parts at a chord deviation `lin` mm and angle `ang` rad, from the exact B-rep. */
  async exportMesh(which: number[], lin: number, ang: number) {
    await this.loaded();
    if (!this.worker || !this.file) throw new Error("The model is not loaded in the kernel");
    await this.ready;
    return (await this.call<{ meshes: { id: number; mesh: ExportMesh }[] }>({ type: "exportMesh", of: "file", which, lin, ang })).meshes;
  }

  /** STEP of the open file: all of it (null) or the listed parts, with their names and colours. */
  async step(which: number[] | null, names: string[] = [], colors: (V3 | null)[] = []) {
    await this.loaded();
    if (!this.worker || !this.file) throw new Error("The model is not loaded in the kernel");
    await this.ready;
    const r = await this.call<{ bytes: Uint8Array }>({ type: "step", which, names, colors });
    return r.bytes;
  }

  /**
   * Converts SLDPRT/SLDASM files (a part, or an assembly with its part files) to
   * STEP in the worker. Resolves with the STEP (null when no geometry could be
   * read) and what happened.
   */
  async sldToStep(files: { name: string; buffer: ArrayBuffer }[], main: string) {
    if (this.pending.size) this.stop();
    this.file = null;
    this.lazy = null;
    await this.take();
    return this.call<{ bytes: Uint8Array | null; report: SwReport }>({ type: "sld", files, main }, files.map(f => f.buffer));
  }

  /** STEP of a PCB board body. Uses the current worker, or starts one. */
  async board(body: { loops: number[][]; holes: [number, number, number][]; z0: number; thickness: number; name: string }) {
    await this.take();
    const r = await this.call<{ bytes: Uint8Array }>({ type: "board", ...body });
    return r.bytes;
  }
}

export { probe, applyPatch };
