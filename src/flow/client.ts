// Flow analysis: the page's side of the flow worker. The region check (FR-FSTU-012) runs in a worker of its own,
// so it can run beside anything else; a newer check ends the older one.
import FlowWorker from "./flow.worker?worker";
import type { FlowReply, RegionReply, RegionRequest } from "./flow.worker";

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

  stop() {
    this.wait?.resolve(null); this.wait = null;
    this.checker?.terminate(); this.checker = null;
  }
}
