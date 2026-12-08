// Runs a dynamic motion study off the page's thread (FRS-mechanisms DY1). Frames go back in batches while it runs, so
// the page shows progress and keeps what was computed when Stop ends the worker.
import { simulate, type DynFrame, type DynResult } from "./dynamics";
import { dynInput, type DynJob } from "./dynStudy";
import { ContactWorld } from "./contactWorld";

export interface DynRequest { id: number; job: DynJob }
export type DynReply =
  | { id: number; kind: "frames"; from: number; frames: DynFrame[] }
  | { id: number; kind: "done"; result: Omit<DynResult, "frames">; count: number }
  | { id: number; kind: "error"; message: string };

const post = (m: DynReply) => (self as unknown as Worker).postMessage(m);

self.onmessage = (e: MessageEvent<DynRequest>) => {
  const { id, job } = e.data;
  try {
    let sent = 0, last = performance.now();
    const flush = (all: DynFrame[]) => { if (all.length > sent) { post({ id, kind: "frames", from: sent, frames: all.slice(sent) }); sent = all.length; } last = performance.now(); };
    const frames: DynFrame[] = [];
    const inp = dynInput(job, () => {
      // The simulator pushes each frame to `frames` before calling back.
      if (performance.now() - last > 120) flush(frames);
      return false;
    }, cp => new ContactWorld(job.meshes ?? {}, cp.pairs, cp.sets));
    // The simulator keeps its frames in its result; give it an array we can see while it runs.
    const res = simulate({ ...inp, sink: frames });
    flush(res.frames);
    const { frames: _f, ...meta } = res;
    post({ id, kind: "done", result: meta, count: res.frames.length });
  } catch (err) {
    post({ id, kind: "error", message: err instanceof Error ? err.message : String(err) });
  }
};
