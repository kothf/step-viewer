// The desktop app reads STEP, IGES and BREP files with its own native reader (native/occt-import: the same
// importer and OpenCASCADE release as the WebAssembly reader, built natively, src-tauri/src/import.rs), so a
// model is no longer held to the 2 GB of the WebAssembly heap. The import worker asks here first; the result
// has the shape of occt-import-js's ReadStepFile, and the meshes are fetched one at a time, as they are used.

/** The ports the desktop app may serve on (serve.rs `PORT` + 0..31). */
const PORT0 = 48613, PORTS = 32;
const HEAD = { "X-MC-Native": "1" };

let on: Promise<boolean> | null = null;

/** Does the desktop app's native reader answer here? Asked once per worker; `?nonative` (sent by the page) = no. */
export function nativeImportOn(): Promise<boolean> {
  if (on) return on;
  const loc = (globalThis as { location?: Location }).location;
  const port = Number(loc?.port);
  if (loc?.hostname !== "127.0.0.1" || !(port >= PORT0 && port < PORT0 + PORTS)) return (on = Promise.resolve(false));
  on = fetch("/native/info", { headers: HEAD }).then(r => r.ok ? r.json() : null).then(j => !!j?.import).catch(() => false);
  return on;
}

/** A mesh as ReadStepFile gives it (typed arrays in place of plain ones). */
export interface NativeMesh {
  name: string;
  color?: number[];
  brep_faces: { first: number; last: number; color: number[] | null }[];
  attributes: { position: { array: Float64Array }; normal?: { array: Float64Array } };
  index: { array: Uint32Array };
}
interface HeadMesh { name: string; at: number; nv: number; nt: number; normals: boolean; color?: number[]; brep_faces: NativeMesh["brep_faces"] }
interface HeadNode { name: string; meshes: number[]; children: HeadNode[] }

/** Why the native read failed; `fallback` = the WebAssembly reader may still try (the reader is not there). */
export class NativeImportError extends Error {
  constructor(message: string, readonly fallback: boolean) { super(message); }
}

const utf8 = new TextDecoder("utf-8");
const name = (hex: string) => {
  const b = new Uint8Array(hex.length / 2);
  for (let i = 0; i < b.length; i++) b[i] = parseInt(hex.substr(2 * i, 2), 16);
  return utf8.decode(b);
};
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const pad8 = (n: number) => Math.ceil(n / 8) * 8;

export interface NativeRead {
  /** The reader's job: its exact values (`nativeExact`) stay until `nativeFree(id)`. */
  id: number;
  root: { name: string; meshes: number[]; children: unknown[] };
  /** Names only (for the name repair); `mesh(i)` fetches the arrays. */
  meshes: { name: string }[];
  mesh(i: number): Promise<NativeMesh>;
  /** The reader's files go (and a reader still working out exact values stops). */
  free(): void;
}

/**
 * Reads a file natively (from `path` when given and still the same size, else from `bytes`). `stage` gets "read" while OpenCASCADE reads and meshes, then "mesh <i>" while
 * the result is written. Throws `NativeImportError`.
 */
export async function nativeRead(bytes: Uint8Array, kind: "step" | "iges" | "brep", lin: number, ang: number,
  path: string | undefined, stage: (s: string) => void): Promise<NativeRead> {
  let r: Response | undefined;
  const url = `/native/import?kind=${kind}&lin=${lin}&ang=${ang}`;
  try {
    // a file with a path is read there (sending a big file from a worker cost the page gigabytes in WebKit);
    // if the file is gone or changed since, the bytes the page holds are sent as before
    let again = !path;
    if (path) {
      r = await fetch(url, { method: "POST", headers: { ...HEAD, "X-MC-Path": encodeURIComponent(path), "X-MC-Size": String(bytes.byteLength) } });
      again = !r.ok && (await r.clone().text()).startsWith("E-IMP-PATH");
    }
    if (again || !r) r = await fetch(url, { method: "POST", headers: HEAD, body: bytes });
  } catch (e) { throw new NativeImportError(String(e), true); }
  const text = await r.text();
  if (!r.ok) throw new NativeImportError(text, text.startsWith("E-IMP-NOREADER"));
  const id = Number(text);
  const call = (path: string) => fetch(`/native/import/${path}?id=${id}`, { method: "POST", headers: HEAD });
  const free = () => { void call("free").catch(() => {}); };
  let status = "";
  for (let wait = 30; ; wait = Math.min(250, wait * 1.5)) {
    status = await (await call("status")).text();
    if (!status.startsWith("run ")) break;
    stage(status.slice(4));
    await sleep(wait);
  }
  if (!status.startsWith("done ")) {
    free();
    throw new NativeImportError(status.replace(/^error /, ""), false);
  }
  const head = JSON.parse(status.slice(5)) as { root: HeadNode; meshes: HeadMesh[] };
  const names = (n: HeadNode): HeadNode => ({ name: name(n.name), meshes: n.meshes, children: n.children.map(names) });
  const meshes = head.meshes.map(m => ({ name: name(m.name) }));
  return {
    id,
    root: names(head.root),
    meshes,
    free,
    async mesh(i: number) {
      const m = head.meshes[i];
      const pb = m.nv * 24, nb = m.normals ? m.nv * 24 : 0, ib = m.nt * 12;
      const len = pad8(pb) + pad8(nb) + ib;
      const res = await fetch(`/native/import/read?id=${id}&at=${m.at}&len=${len}`, { method: "POST", headers: HEAD });
      if (!res.ok) throw new NativeImportError(await res.text(), false);
      const buf = await res.arrayBuffer();
      const out: NativeMesh = {
        name: meshes[i].name,
        brep_faces: m.brep_faces,
        attributes: { position: { array: new Float64Array(buf, 0, m.nv * 3) } },
        index: { array: new Uint32Array(buf, pad8(pb) + pad8(nb), m.nt * 3) },
      };
      if (m.normals) out.attributes.normal = { array: new Float64Array(buf, pad8(pb), m.nv * 3) };
      if (m.color) out.color = m.color;
      return out;
    },
  };
}

/**
 * The exact faces, edges and volumes the reader works out after the meshes (one entry per mesh, as
 * `src/kernel/nativeExact.ts` reads them), or null: an older reader that makes none, or it failed.
 */
export async function nativeExact(id: number, stillWanted: () => boolean = () => true): Promise<unknown[] | null> {
  const call = (path: string) => fetch(`/native/import/${path}`, { method: "POST", headers: HEAD });
  let s = "";
  for (let wait = 30; ; wait = Math.min(250, wait * 1.5)) {
    s = await (await call(`exact?id=${id}`)).text();
    if (s !== "run" || !stillWanted()) break;
    await sleep(wait);
  }
  if (!s.startsWith("done ")) return null;
  const size = Number(s.slice(5));
  const parts: Uint8Array[] = [];
  // pieces of at most 64 MB, so neither side holds a second copy of a big file at once
  for (let at = 0; at < size; at += 1 << 26) {
    const r = await call(`read?id=${id}&f=exact&at=${at}&len=${Math.min(1 << 26, size - at)}`);
    if (!r.ok) return null;
    parts.push(new Uint8Array(await r.arrayBuffer()));
  }
  const all = parts.length === 1 ? parts[0] : new Uint8Array(size);
  if (parts.length > 1) { let o = 0; for (const p of parts) { all.set(p, o); o += p.length; } }
  const v = JSON.parse(utf8.decode(all)) as unknown;
  return Array.isArray(v) ? v : null;
}

/** The reader's files go (and a reader still at work stops). */
export function nativeFree(id: number) {
  void fetch(`/native/import/free?id=${id}`, { method: "POST", headers: HEAD }).catch(() => {});
}
