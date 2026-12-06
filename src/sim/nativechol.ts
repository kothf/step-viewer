// Structural and thermal analysis in the desktop app: the factorisation done by the app itself (src-tauri/chol)
// instead of WebAssembly, so a factor may pass 4 GB and uses every core at the machine's own speed. The worker
// talks to the app's local server (src-tauri/src/serve.rs) with synchronous requests (allowed in workers), so the
// solvers stay as they are: `BlockCholesky` asks here first and keeps only an id. Same numbers as the WebAssembly
// kernel (the native loops sum the same way).

import type { BlockMatrix } from "./sparse";
import type { CholPlan } from "./blockchol";

/** Factors with fewer values stay in WebAssembly: a request costs a round trip and a copy. */
export const NATIVE_MIN = 1e6;
/** The ports the desktop app may serve on (serve.rs `PORT` + 0..31). */
const PORT0 = 48613, PORTS = 32;

let state: "unknown" | "on" | "off" = "unknown";
/** The machine's memory, bytes, as the app reports it. */
let ram = 0;
let forced: boolean | null = null;
let made = 0;

/** Tests and benches: true = native whenever the server answers, false = never, null = by size. */
export function setNative(on: boolean | null) { forced = on; if (on === false) state = "off"; else if (state === "off") state = "unknown"; }
/** Factors made natively in this thread. */
export function nativeFactors() { return made; }

/** Is the app's native solver there (desktop app, in a worker)? Asked once per thread. */
export function nativeOn(): boolean {
  if (forced === false) return false;
  if (state !== "unknown") return state === "on";
  state = "off";
  try {
    const loc = (globalThis as { location?: Location }).location;
    const port = Number(loc?.port);
    if (typeof XMLHttpRequest === "undefined" || loc?.hostname !== "127.0.0.1" || !(port >= PORT0 && port < PORT0 + PORTS)) return false;
    const x = request("GET", "/native/info");
    x.send();
    if (x.status === 200) { state = "on"; ram = Number(JSON.parse(x.responseText).mem) || 0; }
  } catch { /* not the desktop app */ }
  return state === "on";
}

/**
 * The memory a solve may take: `base` in a browser (one WebAssembly memory holds at most 4 GB, and a tab far less),
 * 40 % of the machine's memory in the desktop app, whose factors live outside the page.
 */
export function nativeBudget(base: number): number {
  return forced !== false && nativeOn() && ram > 0 ? Math.max(base, 0.4 * ram) : base;
}

/** Should this factor go to the app? */
export function wantNative(size: number): boolean {
  return (forced === true || size >= NATIVE_MIN) && nativeOn();
}

function request(method: string, path: string, binary = false): XMLHttpRequest {
  const x = new XMLHttpRequest();
  x.open(method, path, false);
  // a custom header: a page of another origin cannot send it without a preflight, which the server never allows
  x.setRequestHeader("X-MC-Native", "1");
  if (binary) x.responseType = "arraybuffer";
  return x;
}

function failed(x: XMLHttpRequest): Error {
  let t = "";
  try { t = x.responseType === "arraybuffer" ? new TextDecoder().decode(x.response as ArrayBuffer) : x.responseText; } catch { /* none */ }
  return new Error(/^E-[A-Z-]+/.test(t) ? t : `E-SIM-NATIVE: ${x.status} ${t}`.trim());
}

/** The factor request (chol `read_request`): plan, then A's lower blocks in step numbers, in parts of ≤ 16 MB. */
export function nativeBody(A: BlockMatrix, P: CholPlan): Blob {
  const nel = P.nel, nc = P.colStart[nel];
  const head = new ArrayBuffer(16 + 4 * nel + 8 * (nel + 1) + 4 * nc + 8 * nc + 8 * nel + 8);
  const dv = new DataView(head);
  let o = 0;
  const u32 = (v: number) => { dv.setUint32(o, v, true); o += 4; };
  const u64 = (v: number) => { dv.setBigUint64(o, BigInt(v), true); o += 8; };
  const lower: [number, number, Float64Array][] = [];
  for (const [key, B] of A.blocks) {
    const a = Math.floor(key / nel), b = key - a * nel, i = P.pos[a], k = P.pos[b];
    if (i < k) continue;
    const len = P.ms[i] * P.ms[k];
    lower.push([i, k, B.length === len ? B : B.subarray(0, len)]);
  }
  u32(0x3146434d); u32(nel); u64(lower.length);
  for (let k = 0; k < nel; k++) u32(P.ms[k]);
  for (let k = 0; k <= nel; k++) u64(P.colStart[k]);
  for (let t = 0; t < nc; t++) u32(P.rows[t]);
  for (let t = 0; t < nc; t++) u64(P.blockAt[t]);
  for (let k = 0; k < nel; k++) u64(P.diagAt[k]);
  u64(P.size);
  const parts: BlobPart[] = [head];
  const CHUNK = 2 * 1024 * 1024; // doubles
  let buf = new Float64Array(CHUNK), at = 0;
  const flush = () => { if (at) parts.push(buf.subarray(0, at)); buf = new Float64Array(CHUNK); at = 0; };
  const ids = new Uint32Array(2);
  for (const [i, k, B] of lower) {
    if (at + 1 + B.length > CHUNK) flush();
    if (1 + B.length > CHUNK) { ids[0] = i; ids[1] = k; parts.push(ids.slice(), B); continue; }
    new Uint32Array(buf.buffer, at * 8, 2).set([i, k]);
    buf.set(B, at + 1);
    at += 1 + B.length;
  }
  flush();
  return new Blob(parts);
}

/** Has the app factor A; returns the factor's id. Throws E-SIM-SINGULAR / E-SIM-MEMORY like the WebAssembly path. */
export function nativeFactor(A: BlockMatrix, P: CholPlan): number {
  const x = request("POST", "/native/factor");
  x.send(nativeBody(A, P));
  if (x.status !== 200) throw failed(x);
  made++;
  return Number(x.responseText);
}

/** Solves for q right-hand sides in step order, n values each, one after another; returns the answers the same way. */
export function nativeSolve(id: number, ys: Float64Array, q: number): Float64Array {
  const x = request("POST", `/native/solve?id=${id}&q=${q}`, true);
  x.send(ys);
  if (x.status !== 200) throw failed(x);
  return new Float64Array(x.response as ArrayBuffer);
}

/** Lets the app drop a factor. */
export function nativeFree(id: number) {
  try { const x = request("POST", `/native/free?id=${id}`); x.send(); } catch { /* the app is gone */ }
}

/** Factors nobody released are dropped by the app once their solver is collected. */
export const nativeGone = typeof FinalizationRegistry !== "undefined" ? new FinalizationRegistry<number>(id => {
  try {
    const x = new XMLHttpRequest();
    x.open("POST", `/native/free?id=${id}`, true);
    x.setRequestHeader("X-MC-Native", "1");
    x.send();
  } catch { /* the app is gone */ }
}) : null;
