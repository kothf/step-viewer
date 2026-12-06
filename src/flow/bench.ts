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
