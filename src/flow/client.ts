// Flow analysis: the page's side of the flow worker. The region check (FR-FSTU-012) runs in a worker of its own,
// so it can run beside anything else; a newer check ends the older one.
import FlowWorker from "./flow.worker?worker";
import type { FlowReply, RegionReply, RegionRequest } from "./flow.worker";
import type { FlowProgress, FlowRunInput, FlowRunResult } from "./run";
import { threadsFor } from "../sim/client";

/** The message of a solve the user stopped. */
export const FLOW_STOPPED = "E-FL-STOPPED";

export type RegionResult = RegionReply["region"];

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

  get solving() { return !!this.job; }

  /** Solves a study in a worker of its own, on all the cores (`?simthreads=<n>` = that many). */
  solve(input: FlowRunInput, onProgress: (p: FlowProgress) => void): Promise<FlowRunResult> {
    if (this.job) return Promise.reject(new Error("E-FL-BUSY"));
    let w = this.solver;
    if (!w) {
      w = this.solver = new FlowWorker();
      const asked = Number(new URLSearchParams(location.search).get("simthreads"));
      w.postMessage({ id: 0, type: "threads", n: asked > 0 ? asked : threadsFor(navigator.hardwareConcurrency || 1) });
    }
    const id = ++this.seq, worker = w;
    return new Promise((resolve, reject) => {
      this.job = { id, reject };
      const end = () => { if (this.job?.id === id) this.job = null; };
      worker.onmessage = (e: MessageEvent<FlowReply>) => {
        const m = e.data;
        if (m.id !== id || this.job?.id !== id) return;
        if ("progress" in m) { onProgress(m.progress); return; }
        end();
        if ("error" in m) reject(new Error(m.error));
        else if ("result" in m) { this.threads = m.threads; resolve(m.result); }
      };
      worker.onerror = e => { if (this.job?.id !== id) return; end(); this.solver?.terminate(); this.solver = null; reject(new Error(e.message)); };
      worker.postMessage({ id, type: "solve", input });
    });
  }

  /** Stops the running solve: its worker ends (the solver has no pause between iterations to listen in). */
  cancel() {
    const j = this.job;
    if (!j) return;
    this.job = null;
    this.solver?.terminate(); this.solver = null;
    j.reject(new Error(FLOW_STOPPED));
  }

  stop() {
    this.wait?.resolve(null); this.wait = null;
    this.checker?.terminate(); this.checker = null;
  }
}
