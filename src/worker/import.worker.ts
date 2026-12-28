/// <reference lib="webworker" />
// Import worker: runs OpenCASCADE (occt-import-js WASM) and the topology rebuild
// off the main thread, then hands typed arrays back as transferables.
import { analyzeMesh, convertTree, type PartData, type TreeNode } from "../topology";
import { facetFaces } from "../meshFaces";
import { fixResultNames } from "../names";
import { cacheEnable, cacheOpen, cachePut } from "../buildCache";
import { splitStep } from "../stepSplit";
import { readTessellated } from "../stepTess";
import { IMPORT_QUALITY } from "../importQuality";
import { nativeImportOn, nativeRead, NativeImportError, type NativeRead } from "../nativeImport";
import { occtUrl } from "../occtUrl";
// A 16×10×4 mm block with a hole (written by the app's own STEP export), read once while idle.
import warmupStep from "./warmup.step?raw";

/** A mesh file (STL, OBJ, 3MF) already parsed into triangle soups, one per object. */
export interface MeshRequest {
  kind: "mesh";
  name: string;
  meshes: { name: string; pos: Float32Array; idx: Uint32Array | null; color?: number[] }[];
  /** Disk cache key the result is stored under (null: not stored). */
  cacheKey?: string | null;
  /** The page's disk cache limit in bytes (Settings ▸ Performance). */
  cacheLimit?: number;
  /** The page's number for this request, sent back with `idle`. */
  id?: number;
}

/** Loads OpenCASCADE and reads a tiny model while the app is idle, so the first real file opens faster. */
export interface WarmRequest {
  kind: "warm";
  occtBase: string;
}

/** Cuts a big STEP file into pieces that several import workers read side by side (src/stepSplit.ts). */
export interface SplitRequest {
  kind: "split";
  buffer: ArrayBuffer;
  pieces: number;
  /** Largest share of the geometry one shape may hold (default 0.5); tests force a split with 1. */
  maxShare?: number;
}

export interface ImportRequest {
  kind?: "brep";
  buffer: ArrayBuffer;
  name: string;
  occtBase: string;
  quality: "draft" | "normal" | "fine";
  /** Disk cache key the result is stored under (null: not stored). */
  cacheKey?: string | null;
  /** The page's disk cache limit in bytes (Settings ▸ Performance). */
  cacheLimit?: number;
  /** The page's number for this request, sent back with `idle`. */
  id?: number;
  /** Desktop app: read with the app's native reader when it answers (src/nativeImport.ts). */
  native?: boolean;
  /** Desktop app: the file's path, so the native reader reads it there instead of being sent the bytes. */
  path?: string;
}

const QUALITY = IMPORT_QUALITY;

let occtPromise: Promise<any> | null = null;

function loadOcct(base: string) {
  occtPromise ??= (async () => {
    const src = await (await fetch(occtUrl(base, "occt-import-js.js"))).text();
    // The emscripten loader is a classic script; evaluate it and take its factory.
    const factory = new Function(`${src}\n;return occtimportjs;`)();
    return factory({ locateFile: (f: string) => occtUrl(base, f) });
  })();
  return occtPromise;
}

const post = (msg: unknown, transfer: Transferable[] = []) => (self as DedicatedWorkerGlobalScope).postMessage(msg, transfer);

/** Opens the disk cache for a request that will store its result (alongside the work, so the store costs nothing). */
function prepareCache(key: string | null | undefined, limit?: number) {
  if (!key) return Promise.resolve();
  cacheEnable(limit);
  return cacheOpen().catch(() => {});
}

function finish(parts: PartData[], tree: TreeNode, timing: Record<string, number> = {}, key?: string | null, id?: number) {
  // The cache takes its copy now (the database is open), before the arrays are handed over below.
  const put = key ? cachePut(key, { parts, tree }) : Promise.resolve();
  const transfer: Transferable[] = [];
  for (const p of parts) {
    transfer.push(p.positions.buffer, p.normals.buffer, p.index.buffer, p.edgeSegs.buffer);
    if (p.colors) transfer.push(p.colors.buffer);
  }
  post({ type: "done", parts, tree, timing }, transfer);
  // Stored (or not stored): the page may now replace this worker without cutting the write short.
  void put.finally(() => post({ type: "idle", heap: timing.heap ?? 0, id }));
}

async function importMesh(r: MeshRequest) {
  const cache = prepareCache(r.cacheKey, r.cacheLimit);
  const parts: PartData[] = [];
  const n = r.meshes.length;
  r.meshes.forEach((m, i) => {
    post({ type: "progress", text: "Finding faces {i}/{n}…", params: { i: i + 1, n }, pct: 20 + (75 * i) / n });
    const d = analyzeMesh(facetFaces(m.name, m.pos, m.idx, m.color));
    d.name = m.name;
    parts.push(d);
  });
  const tree: TreeNode = n === 1 ? { name: r.name, parts: [0], children: [] }
    : { name: r.name, parts: [], children: parts.map((p, i) => ({ name: p.name, parts: [i], children: [] })) };
  await cache;
  finish(parts, tree, {}, r.cacheKey, r.id);
}

async function warm(occtBase: string) {
  const occt = await loadOcct(occtBase);
  // The browser optimises WASM code only once it has run for a while: read the block twice,
  // at fine quality so the mesher's hot paths are covered too.
  const bytes = new TextEncoder().encode(warmupStep);
  for (let i = 0; i < 2; i++) occt.ReadStepFile(bytes, { linearUnit: "millimeter", linearDeflectionType: "bounding_box_ratio", ...QUALITY.fine });
}

/**
 * The desktop app's native reader: no WebAssembly heap, so no 2 GB limit. Null when the reader is not
 * there (the WebAssembly reader runs as before); other failures are thrown.
 */
async function readNatively(r: ImportRequest): Promise<{ parts: PartData[]; tree: TreeNode; timing: Record<string, number> } | null> {
  let t = performance.now();
  const timing: Record<string, number> = { native: 1 };
  const lap = (k: string) => { const n = performance.now(); timing[k] = n - t; t = n; };
  const ext = r.name.split(".").pop()?.toLowerCase() ?? "";
  const kind = ext === "igs" || ext === "iges" ? "iges" : ext === "brep" ? "brep" : "step";
  const q = QUALITY[r.quality];
  post({ type: "progress", text: "Parsing and tessellating B-rep…", pct: 20 });
  let res: NativeRead;
  try {
    res = await nativeRead(new Uint8Array(r.buffer), kind, q.linearDeflection, q.angularDeflection, r.path, s => {
      const m = /^mesh (\d+)/.exec(s);
      if (m) post({ type: "progress", text: "Parsing and tessellating B-rep…", pct: 30 + Math.min(9, Number(m[1]) / 100) });
    });
  } catch (err) {
    if (err instanceof NativeImportError && err.fallback) return null;
    throw new Error(nativeMessage(err instanceof Error ? err.message : String(err)));
  }
  try {
    // same name repair as the WebAssembly result (the names are the raw bytes decoded as UTF-8 both ways)
    fixResultNames(res);
    lap("read");
    // OpenCASCADE 7.6 reads no tessellated geometry: such a file goes the WebAssembly way, which reads the facets
    if (!res.meshes.length && kind === "step") { res.free(); return null; }
    const parts: PartData[] = [];
    const n = res.meshes.length;
    for (let i = 0; i < n; i++) {
      if (i % 4 === 0) post({ type: "progress", text: "Rebuilding topology {i}/{n}…", params: { i: i + 1, n }, pct: 40 + (55 * i) / n });
      const m = await res.mesh(i);
      m.name = res.meshes[i].name;
      parts.push(analyzeMesh(m as unknown as Parameters<typeof analyzeMesh>[0]));
    }
    lap("topology");
    // the reader goes on with the exact values: the page asks for them by this job, then frees it
    timing.nativeJob = res.id;
    return { parts, tree: convertTree(res.root as Parameters<typeof convertTree>[0]), timing };
  } catch (err) {
    res.free();
    throw err;
  }
}

/** The native reader's error codes in words. */
function nativeMessage(e: string) {
  if (e.startsWith("E-IMP-ENDED")) return "The reader stopped before it finished: the computer may not have enough memory for this model.";
  if (e.startsWith("E-IMP-FAILED")) return "OpenCASCADE could not read this file.";
  return e;
}

self.onmessage = async (e: MessageEvent<ImportRequest | MeshRequest | WarmRequest | SplitRequest>) => {
  if (e.data.kind === "split") {
    // The pieces, or none (the file does not split well): either way the file comes back for a whole read.
    const { buffer, pieces, maxShare } = e.data;
    const t = performance.now();
    let out: Uint8Array[] | null = null;
    const info: { reason?: string } = {};
    try { out = splitStep(new Uint8Array(buffer), { pieces, maxShare }, info); } catch (err) { info.reason = String(err); }
    const bufs = out?.map(p => p.buffer as ArrayBuffer) ?? [];
    post({ type: "split", buffer, pieces: out ? bufs : null, reason: info.reason, ms: performance.now() - t }, [buffer, ...bufs]);
    return;
  }
  if (e.data.kind === "warm") {
    // Best effort: a failure here shows up again (with a message) when a file is opened.
    try { await warm(e.data.occtBase); } catch { occtPromise = null; }
    return;
  }
  if (e.data.kind === "mesh") {
    try { await importMesh(e.data); } catch (err) { post({ type: "error", text: err instanceof Error ? err.message : String(err) }); }
    return;
  }
  const { buffer, name, occtBase, quality, cacheKey } = e.data;
  try {
    const cache = prepareCache(cacheKey, e.data.cacheLimit);
    if (e.data.native && await nativeImportOn()) {
      const done = await readNatively(e.data);
      if (done) {
        await cache;
        finish(done.parts, done.tree, done.timing, cacheKey, e.data.id);
        return;
      }
    }
    post({ type: "progress", text: "Loading geometry kernel…", pct: 5 });
    let t = performance.now();
    const timing: Record<string, number> = {};
    const lap = (k: string) => { const n = performance.now(); timing[k] = n - t; t = n; };
    const occt = await loadOcct(occtBase);
    lap("wasm");
    post({ type: "progress", text: "Parsing and tessellating B-rep…", pct: 20 });
    const ext = name.split(".").pop()?.toLowerCase() ?? "";
    const params = { linearUnit: "millimeter", linearDeflectionType: "bounding_box_ratio", ...QUALITY[quality] };
    const bytes = new Uint8Array(buffer);
    let res = ext === "igs" || ext === "iges" ? occt.ReadIgesFile(bytes, params)
      : ext === "brep" ? occt.ReadBrepFile(bytes, params)
      : occt.ReadStepFile(bytes, params);
    // A STEP file whose shape is only facets (AP242 tessellated solids): OpenCASCADE 7.6 gives nothing, so read them
    // here (src/stepTess.ts); a file with no shape at all says so instead of opening empty (import tests 2026-12-23).
    if ((!res?.success || !res.meshes.length) && ext !== "igs" && ext !== "iges" && ext !== "brep") {
      const tess = readTessellated(bytes);
      if (tess) { res = tess; timing.tessellated = 1; }
    }
    if (!res?.success) throw new Error("OpenCASCADE could not read this file.");
    if (!res.meshes.length) throw new Error("This file holds no solid, surface or faceted shape to show.");
    // Windows-1251 / UTF-8 / UTF-16 names that OCCT read as Latin-1 (Russian CAD exports).
    fixResultNames(res);
    lap("read");

    const parts: PartData[] = [];
    const n = res.meshes.length;
    for (let i = 0; i < n; i++) {
      if (i % 4 === 0) post({ type: "progress", text: "Rebuilding topology {i}/{n}…", params: { i: i + 1, n }, pct: 40 + (55 * i) / n });
      parts.push(analyzeMesh(res.meshes[i]));
    }
    lap("topology");
    // WASM memory never shrinks: the page replaces this worker when a big file left it large.
    timing.heap = occt.HEAPU8?.byteLength ?? 0;
    await cache;
    finish(parts, convertTree(res.root), timing, cacheKey, e.data.id);
  } catch (err) {
    post({ type: "error", text: err instanceof Error ? err.message : String(err) });
  }
};
