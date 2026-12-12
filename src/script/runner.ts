// Runs a macro in the sandbox worker (FR-SC-040..044): builds go to a geometry kernel of the macro's own,
// the time limit or Stop ends the worker, and the result comes back for the page to apply.
import SandboxWorker from "./sandbox.worker?worker";
import type { FromSandbox, ToSandbox } from "./sandbox.worker";
import type { RunResult } from "./run";
import type { PartDoc } from "../model/types";
import type { ModelKernel } from "../model/kernelClient";
import { buildInfo } from "./buildInfo";
import { check, checkAsm } from "./api";
import { fillText } from "./fillText";
import type { AsmDoc } from "../asm/types";

import { userMaterials } from "../tools/materials";
export const DEFAULT_LIMIT_S = 60;

export interface RunOptions {
  code: string;
  doc: PartDoc | AsmDoc | null;
  version: string;
  /** Picked faces and edges for `mc.selection()`. */
  selection?: import("./api").Selection;
  /** Plugin command parameters for `mc.params`. */
  params?: Record<string, number | string | boolean>;
  /** Seconds before the run is stopped. */
  limit?: number;
  log(kind: "log" | "warn" | "error", text: string): void;
  /** Kernel for `build()`, made on the first build. */
  kernel(): Promise<ModelKernel>;
}

export interface Running {
  done: Promise<RunResult & { stopped?: "user" | "time" }>;
  stop(): void;
}

export function runInSandbox(o: RunOptions): Running {
  const w = new SandboxWorker();
  let end!: (r: RunResult & { stopped?: "user" | "time" }) => void;
  const done = new Promise<RunResult & { stopped?: "user" | "time" }>(r => (end = r));
  let over = false;
  const finish = (r: RunResult & { stopped?: "user" | "time" }) => {
    if (over) return;
    over = true;
    clearTimeout(timer);
    w.terminate();
    end(r);
  };
  // The time limit counts the macro's own time: the clock stops while the kernel builds for it (FR-SC-042),
  // so a first build that waits for the kernel to start does not use up a short limit.
  const limit = (o.limit ?? DEFAULT_LIMIT_S) * 1000;
  let left = limit, since = performance.now(), building = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const arm = () => { since = performance.now(); timer = setTimeout(() => finish({ ok: false, error: `Stopped after ${limit / 1000} s (the time limit)`, line: null, stopped: "time" }), Math.max(0, left)); };
  const pause = () => { if (building++ === 0) { clearTimeout(timer); left -= performance.now() - since; } };
  const resume = () => { if (--building === 0 && !over) arm(); };
  arm();
  const send = (m: ToSandbox) => w.postMessage(m);
  w.onmessage = async (ev: MessageEvent<FromSandbox>) => {
    const m = ev.data;
    if (over || !m || typeof m !== "object") return;
    if (m.type === "log") o.log(m.kind === "warn" || m.kind === "error" ? m.kind : "log", String(m.text).slice(0, 20000));
    else if (m.type === "build") {
      pause();
      try {
        const doc = m.doc;
        await fillText(doc);
        check(doc);
        const k = await o.kernel();
        const r = await k.rebuild(doc, doc.color ?? [0.62, 0.66, 0.72]);
        if (over) return;
        send(r ? { type: "built", id: m.id, info: buildInfo(doc, r) } : { type: "built", id: m.id, error: "The build was replaced by a newer one" });
      } catch (e) { if (!over) send({ type: "built", id: m.id, error: (e as Error).message }); }
      finally { resume(); }
    } else if (m.type === "done") {
      const r = m.result;
      if (r?.ok && (r.doc || r.asm)) { try { if (r.doc) { await fillText(r.doc); check(r.doc); } if (r.asm) { await fillText(r.asm); checkAsm(r.asm); } } catch (e) { finish({ ok: false, error: (e as Error).message, line: null }); return; } }
      finish(r ?? { ok: false, error: "The macro ended without a result", line: null });
    }
  };
  w.onerror = e => { e.preventDefault(); finish({ ok: false, error: e.message || "The macro stopped", line: null }); };
  send({ type: "run", code: o.code, doc: o.doc, version: o.version, selection: o.selection, params: o.params, materials: userMaterials() });
  return { done, stop: () => finish({ ok: false, error: "Stopped", line: null, stopped: "user" }) };
}
