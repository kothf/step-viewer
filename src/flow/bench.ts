// Flow analysis: runs a benchmark case in the flow worker from the page (debug handle `__sv.flowBench`), to time
// the solver in the browser (AT-FL0-3). Not part of the app's UI.
import FlowWorker from "./flow.worker?worker";
import type { FlowReply } from "./flow.worker";
import { threadsFor } from "../sim/client";

export interface FlowBenchOptions { re?: number; nr?: number; len?: number; stretch?: number; iterations?: number; tol?: number; threads?: number; /** No turbulence model (the desktop app solves it itself). */ laminar?: boolean; /** false = never in the desktop app. */ native?: boolean }

/** Solves the turbulent pipe in a worker; resolves with the worker's messages (grid, every iteration, the end). */
export function flowBench(o: FlowBenchOptions = {}, onMessage?: (m: FlowReply) => void): Promise<FlowReply[]> {
  return new Promise((resolve, reject) => {
    const w = new FlowWorker(), log: FlowReply[] = [];
    w.onmessage = (e: MessageEvent<FlowReply>) => {
      const m = e.data;
      log.push(m); onMessage?.(m);
      if ("error" in m) { w.terminate(); reject(new Error(m.error)); }
      else if ("done" in m) { w.terminate(); resolve(log); }
    };
    w.onerror = e => { w.terminate(); reject(new Error(e.message)); };
    w.postMessage({ id: 0, type: "threads", n: o.threads ?? threadsFor(navigator.hardwareConcurrency || 1) });
    w.postMessage({ id: 1, type: "pipe", re: o.re ?? 1e5, nr: o.nr ?? 16, len: o.len ?? 80, stretch: o.stretch ?? 1, iterations: o.iterations ?? 10, tol: o.tol ?? 1e-9, laminar: o.laminar, native: o.native });
  });
}

export interface TunnelBenchOptions { d?: number; re?: number; level?: number; iterations?: number; threads?: number; /** Flow time in s: a run in time after the steady start. */ end?: number; /** false = never in the desktop app. */ native?: boolean }

/** A sphere in the wind tunnel, solved in a worker (debug handle `__sv.tunnelBench`): resolves with the tunnel's
 * result and the time the request took, so the page and the desktop app (`?nonative` or not) can be compared. */
export function tunnelBench(o: TunnelBenchOptions = {}): Promise<{ ms: number; result: unknown }> {
  return import("./cases").then(({ sphereTris }) => new Promise((resolve, reject) => {
    const d = o.d ?? 100, re = o.re ?? 1e4, w = new FlowWorker(), t0 = performance.now();
    const rho = 1.2, mu = 1.8e-5, speed = re * mu / (rho * d / 1e3), tris = sphereTris(d, 5);
    w.onmessage = (e: MessageEvent<FlowReply>) => {
      const m = e.data as FlowReply & { result?: unknown; error?: string };
      if ("error" in m) { w.terminate(); reject(new Error(m.error)); }
      else if ("result" in m && m.id === 1) { w.terminate(); resolve({ ms: performance.now() - t0, result: m.result }); }
    };
    w.onerror = e => { w.terminate(); reject(new Error(e.message)); };
    w.postMessage({ id: 0, type: "threads", n: o.threads ?? threadsFor(navigator.hardwareConcurrency || 1), ...(o.native === false ? { native: false } : {}) });
    w.postMessage({ id: 1, type: "tunnel", input: { tris, lo: [-d / 2, -d / 2, -d / 2], hi: [d / 2, d / 2, d / 2], speed, rho, mu, level: o.level ?? 2, wind: { axis: 0, sign: 1 }, up: { axis: 2, sign: 1 }, ground: "none", size: { ahead: 3, behind: 8, side: 3, above: 3 }, iterations: o.iterations, ...(o.end ? { transient: { end: o.end } } : {}) } });
  }));
}
