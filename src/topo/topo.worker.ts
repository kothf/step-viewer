// Topology optimisation: the optimiser's own worker. One run at a time; stopping = the page ends this worker.
import { runTopo, type TopoInput, type TopoOutcome, type TopoShape } from "./run";
import type { TopoProblemItem } from "./voxel";
import type { TopoStep } from "./simp";

export type TopoRequest = { id: number; input: TopoInput };
export type TopoReply =
  | { id: number; step: TopoStep; shape: TopoShape | null }
  | { id: number; outcome: TopoOutcome }
  | { id: number; problems: TopoProblemItem[] }
  | { id: number; error: string };

const post = (m: TopoReply, transfer: Transferable[] = []) => (self as DedicatedWorkerGlobalScope).postMessage(m, transfer);

self.onmessage = (e: MessageEvent<TopoRequest>) => {
  const { id, input } = e.data;
  try {
    const r = runTopo(input, (step, shape) => { post({ id, step, shape }, shape ? [shape.x.buffer] : []); });
    if ("problems" in r) post({ id, problems: r.problems });
    else post({ id, outcome: r.outcome }, [r.outcome.x.buffer]);
  } catch (err) {
    post({ id, error: err instanceof Error ? err.message : String(err) });
  }
};
