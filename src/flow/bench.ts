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

export interface TubeBenchOptions { r?: number; len?: number; level?: number; maxCells?: number; iterations?: number; re?: number; threads?: number; native?: boolean; liteOver?: number; floor?: number }

/** A study's solve (`runFlow`) of water through a long tube, in a worker (debug handle `__sv.tubeBench`): to time and
 * size big internal flows in the page and the desktop app. */
export function tubeBench(o: TubeBenchOptions = {}): Promise<{ ms: number; result: unknown; grid: number; slice: number[] }> {
  return Promise.all([import("./cases"), import("./lids")]).then(([{ tubeTris }, { lidAt }]) => new Promise((resolve, reject) => {
    const r = o.r ?? 10, L = o.len ?? 400, g = tubeTris(r * 1.25, r, L), size = Math.hypot(2.5 * r, 2.5 * r, L);
    const top = lidAt(g.tris, g.face, 3, [r * 1.1, 0, L], size)!, bottom = lidAt(g.tris, g.face, 2, [r * 1.1, 0, 0], size)!;
    const rho = 998, mu = 1e-3, v = (o.re ?? 500) * mu / (rho * 2 * r / 1e3), q = v * Math.PI * (r / 1e3) ** 2;
    const w = new FlowWorker(), t0 = performance.now();
    let grid = 0;
    w.onmessage = (e: MessageEvent<FlowReply>) => {
      const m = e.data as FlowReply & { result?: unknown; error?: string; progress?: { stage: string } };
      if ("error" in m) { w.terminate(); reject(new Error(m.error)); }
      else if (m.progress && m.progress.stage !== "grid" && !grid) grid = performance.now() - t0;
      else if ("result" in m && m.id === 1) {
        // a slice across the tube's middle: its sums say the plots read the same field (with the app's gradients for a grid it holds)
        const ms = performance.now() - t0, result = m.result;
        w.onmessage = (e2: MessageEvent<FlowReply>) => {
          const sl = (e2.data as { slice?: { speed: Float32Array; p: Float32Array } }).slice;
          w.terminate();
          let a = 0, b = 0;
          if (sl) for (let i = 0; i < sl.speed.length; i++) { if (sl.speed[i] === sl.speed[i]) a += sl.speed[i] * (1 + i % 7); if (sl.p[i] === sl.p[i]) b += sl.p[i] * (1 + i % 5); }
          resolve({ ms, result, grid, slice: [a, b] });
        };
        w.postMessage({ id: 2, type: "slice", of: 1, axis: 0, at: 0.37 * r, n: 120 });
      }
    };
    w.onerror = e => { w.terminate(); reject(new Error(e.message)); };
    w.postMessage({ id: 0, type: "threads", n: o.threads ?? threadsFor(navigator.hardwareConcurrency || 1), ...(o.native === false ? { native: false } : {}) });
    w.postMessage({ id: 1, type: "solve", input: { tris: g.tris, lo: g.lo, hi: g.hi, lids: [bottom, top], openings: [{ type: "flow", value: q }, { type: "pressure", value: 0 }], rho, mu, level: o.level ?? 7, maxCells: o.maxCells, iterations: o.iterations ?? 100, liteOver: o.liteOver, floor: o.floor } });
  }));
}
