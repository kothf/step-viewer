// The macro sandbox (FR-SC-040..043): a worker of its own with no network, storage or page access.
// It runs one macro and posts what it logs, its build requests and the result; the page ends it on
// Stop or when the time limit passes.
import { runMacro } from "./run";
import type { BuildInfo } from "./api";
import type { PartDoc } from "../model/types";

export type ToSandbox =
  | { type: "run"; code: string; doc: PartDoc | import("../asm/types").AsmDoc | null; version: string; selection?: import("./api").Selection; params?: Record<string, number | string | boolean>; materials?: import("../tools/materials").Material[]; event?: import("./events").EventInfo; drawing?: import("./drawingApi").DrawingInfo; vault?: import("./vaultApi").VaultIntro }
  | { type: "built"; id: number; info?: BuildInfo; error?: string }
  | { type: "answer"; id: number; value?: unknown; error?: string };
export type FromSandbox =
  | { type: "log"; kind: "log" | "warn" | "error"; text: string }
  | { type: "build"; id: number; doc: PartDoc }
  | { type: "ask"; id: number; q: import("./ask").AskRequest }
  | { type: "export"; id: number; req: import("./ask").ExportRequest }
  | { type: "asmBuild"; id: number; doc: import("../asm/types").AsmDoc; o: { interference: boolean; touch: boolean } }
  | { type: "vault"; id: number; r: import("./vaultApi").VaultOp }
  | { type: "solve"; id: number; doc: PartDoc; study: string }
  | { type: "done"; result: import("./run").RunResult };

const post = self.postMessage.bind(self) as (m: FromSandbox) => void;
const g = self as unknown as Record<string, unknown>;
const waiting = new Map<number, { ok: (i: BuildInfo) => void; no: (e: Error) => void }>();
const answers = new Map<number, { ok: (v: unknown) => void; no: (e: Error) => void }>();
let next = 0;

self.onmessage = (ev: MessageEvent<ToSandbox>) => {
  const m = ev.data;
  if (m.type === "built") {
    const w = waiting.get(m.id);
    waiting.delete(m.id);
    if (m.info) w?.ok(m.info); else w?.no(new Error(m.error ?? "The part could not be built"));
    return;
  }
  if (m.type === "answer") {
    const w = answers.get(m.id);
    answers.delete(m.id);
    if (m.error === undefined) w?.ok(m.value); else w?.no(new Error(m.error));
    return;
  }
  if (m.type !== "run") return;
  lockDown();
  void runMacro(m.code, m.doc, {
    build: doc => new Promise((ok, no) => { const id = ++next; waiting.set(id, { ok, no }); post({ type: "build", id, doc }); }),
    ask: q => new Promise((ok, no) => { const id = ++next; answers.set(id, { ok, no }); post({ type: "ask", id, q }); }),
    buildAsm: (doc, o) => new Promise((ok, no) => { const id = ++next; answers.set(id, { ok: v => ok(v as import("./asmBuild").AsmBuilt), no }); post({ type: "asmBuild", id, doc, o }); }),
    exportFile: req => new Promise((ok, no) => { const id = ++next; answers.set(id, { ok: v => ok(v as { name: string; size: number }), no }); post({ type: "export", id, req }); }),
    solve: (doc, study) => new Promise((ok, no) => { const id = ++next; answers.set(id, { ok: v => ok(v as import("./simTypes").StudyResult), no }); post({ type: "solve", id, doc, study }); }),
    ...(m.vault ? { vault: (r: import("./vaultApi").VaultOp) => new Promise<unknown>((ok, no) => { const id = ++next; answers.set(id, { ok, no }); post({ type: "vault", id, r }); }) } : {}),
  }, (kind, text) => post({ type: "log", kind, text }), m.version, m.selection, m.params, m.materials, m.event, m.drawing, m.vault).then(result => post({ type: "done", result }));
};

/** Takes away what a macro must not reach (FR-SC-041). The page's messages still arrive through the handler above. */
function lockDown() {
  const gone = ["fetch", "XMLHttpRequest", "WebSocket", "WebSocketStream", "EventSource", "importScripts", "indexedDB", "caches",
    "BroadcastChannel", "Worker", "SharedWorker", "localStorage", "sessionStorage", "postMessage", "close", "WebTransport",
    "FileReaderSync", "Request", "Response", "eval", "Function", "RTCPeerConnection", "MessageChannel", "open"];
  const kill = (o: object | null, k: string) => {
    for (let p = o; p; p = Object.getPrototypeOf(p)) {
      if (!Object.prototype.hasOwnProperty.call(p, k)) continue;
      try { Object.defineProperty(p, k, { value: undefined, configurable: false, writable: false }); } catch { try { delete (p as Record<string, unknown>)[k]; } catch { /* left */ } }
    }
  };
  for (const k of gone) kill(g, k);
  const nav = g.navigator as object | undefined;
  for (const k of ["storage", "sendBeacon", "locks", "serviceWorker", "permissions", "gpu", "usb", "serial", "hid"]) kill(nav ?? null, k);
  // No text turns into code once the macro is compiled: every function constructor throws, and timers take functions only.
  const refuse = function () { throw new Error("Running code made from text is not allowed in a macro"); };
  for (const f of [function () { /* */ }, function* () { /* */ }, async function () { /* */ }, async function* () { /* */ }]) {
    try { Object.defineProperty(Object.getPrototypeOf(f), "constructor", { value: refuse, configurable: false, writable: false }); } catch { /* left */ }
  }
  for (const t of ["setTimeout", "setInterval"]) {
    const orig = g[t] as (f: unknown, ...a: unknown[]) => number;
    Object.defineProperty(g, t, { value: (f: unknown, ...a: unknown[]) => { if (typeof f !== "function") refuse(); return orig(f, ...a); }, configurable: false, writable: false });
  }
}
