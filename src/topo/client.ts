// Topology optimisation: the page's side of the optimiser's worker. A new run or Stop ends the one before.
import TopoWorker from "./topo.worker?worker";
import type { TopoReply } from "./topo.worker";
import type { TopoInput, TopoOutcome, TopoShape } from "./run";
import type { TopoProblemItem } from "./voxel";
import type { TopoStep } from "./simp";

export const TOPO_STOPPED = "E-TOP-STOPPED";

export class TopoClient {
  private w: Worker | null = null;
  private seq = 0;
  private job: { id: number; reject: (e: Error) => void } | null = null;

  get running() { return !!this.job; }

  run(input: TopoInput, onStep: (st: TopoStep, shape: TopoShape | null) => void): Promise<{ outcome: TopoOutcome } | { problems: TopoProblemItem[] }> {
    this.cancel();
    const w = (this.w = new TopoWorker()), id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.job = { id, reject };
      const end = () => { if (this.job?.id === id) this.job = null; w.terminate(); if (this.w === w) this.w = null; };
      w.onmessage = (e: MessageEvent<TopoReply>) => {
        const m = e.data;
        if (m.id !== id) return;
        if ("step" in m) { onStep(m.step, m.shape); return; }
        end();
        if ("error" in m) reject(new Error(m.error));
        else if ("problems" in m) resolve({ problems: m.problems });
        else resolve({ outcome: m.outcome });
      };
      w.onerror = e => { end(); reject(new Error(e.message || "E-TOP-WORKER")); };
      w.postMessage({ id, input });
    });
  }

  cancel() {
    if (this.job) { const j = this.job; this.job = null; j.reject(new Error(TOPO_STOPPED)); }
    this.w?.terminate(); this.w = null;
  }
}
