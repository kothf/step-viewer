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
import type { AskRequest } from "./ask";
import { exportBytes } from "./exportFile";
import { buildAsm } from "./asmBuild";
import { solveStudy } from "./simSolve";
import { SimClient } from "../sim/client";
export const DEFAULT_LIMIT_S = 60;

export interface RunOptions {
  code: string;
  doc: PartDoc | AsmDoc | null;
  version: string;
  /** Picked faces and edges for `mc.selection()`. */
  selection?: import("./api").Selection;
  /** Plugin command parameters for `mc.params`. */
  params?: Record<string, number | string | boolean>;
  /** The event that started the run (FR-SC-144). */
  event?: import("./events").EventInfo;
  /** The open drawing and the label words for new views (SC10). */
  drawing?: import("./drawingApi").DrawingInfo;
  /** The open vault (SC12c): what the macro sees at the start, and its reads. */
  vault?: import("./vaultApi").VaultIntro;
  vaultQuery?(r: import("./vaultApi").VaultOp): Promise<unknown>;
  /** Seconds before the run is stopped. */
  limit?: number;
  log(kind: "log" | "warn" | "error", text: string): void;
  /** Kernel for `build()`, made on the first build. */
  kernel(): Promise<ModelKernel>;
  /**
   * Answers a question of the macro (FR-SC-142): the answer, or null when the person cancels, which stops the
   * run. A `model` question answers with the file `{ name, data }`; the runner reads it into a body.
   */
  ask?(q: AskRequest): Promise<unknown>;
  /** Why this run cannot ask, when `ask` is absent (a run on files). */
  noAsk?: string;
  /** Why this run cannot solve studies (custom features, event macros); absent = it can. */
  noSolve?: string;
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
  // Studies a macro solves run in a solver worker of the run's own, stopped with the run (FR-SC-192).
  let sim: SimClient | null = null;
  const finish = (r: RunResult & { stopped?: "user" | "time" }) => {
    if (over) return;
    over = true;
    clearTimeout(timer);
    w.terminate();
    sim?.stop();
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
  const files: { name: string; data: Uint8Array }[] = [];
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
    } else if (m.type === "ask") {
      // The clock stops while the question is open: a person thinking is not the macro's time (FR-SC-142).
      if (!o.ask) { send({ type: "answer", id: m.id, error: o.noAsk ?? "This run cannot ask questions" }); return; }
      pause();
      try {
        const a = await o.ask(m.q);
        if (over) return;
        if (a == null) { finish({ ok: false, error: "Stopped", line: null, stopped: "user" }); return; }
        if (m.q.kind === "model") {
          const f = a as { name: string; data: ArrayBuffer };
          const k = await o.kernel();
          const b = await k.importBody(f.data, f.name);
          if (over) return;
          send({ type: "answer", id: m.id, value: { name: f.name, ...b } });
        } else send({ type: "answer", id: m.id, value: a });
      } catch (e) { if (!over) send({ type: "answer", id: m.id, error: (e as Error).message || "The answer could not be read" }); }
      finally { resume(); }
    } else if (m.type === "export") {
      pause();
      try {
        const doc = m.req.doc;
        await fillText(doc);
        if ("components" in doc) checkAsm(doc); else check(doc);
        const data = await exportBytes(await o.kernel(), m.req);
        if (over) return;
        files.push({ name: m.req.name, data });
        send({ type: "answer", id: m.id, value: { name: m.req.name, size: data.length } });
      } catch (e) { if (!over) send({ type: "answer", id: m.id, error: (e as Error).message || "The file could not be made" }); }
      finally { resume(); }
    } else if (m.type === "asmBuild") {
      pause();
      try {
        const doc = m.doc;
        await fillText(doc);
        checkAsm(doc);
        const k = await o.kernel();
        const built = await buildAsm({
          part: async d => {
            const r = await k.rebuild(d, d.color ?? [0.62, 0.66, 0.72]);
            if (!r?.data) throw new Error("The build was replaced by a newer one");
            return { data: r.data, names: r.faceNames, props: r.props };
          },
          interference: (flat, touch) => k.interference(flat, touch),
        }, doc, m.o);
        if (over) return;
        send({ type: "answer", id: m.id, value: built });
      } catch (e) { if (!over) send({ type: "answer", id: m.id, error: (e as Error).message || "The assembly could not be built" }); }
      finally { resume(); }
    } else if (m.type === "vault") {
      pause();
      try {
        if (!o.vaultQuery) throw new Error("The vault cannot be read here");
        const value = await o.vaultQuery(m.r);
        if (over) return;
        send({ type: "answer", id: m.id, value });
      } catch (e) { if (!over) send({ type: "answer", id: m.id, error: (e as Error).message || "The vault could not be read" }); }
      finally { resume(); }
    } else if (m.type === "solve") {
      // The clock stops while the study solves: the solve is the page's work, not the macro's (FR-SC-192).
      pause();
      try {
        if (o.noSolve) throw new Error(o.noSolve);
        const doc = m.doc;
        await fillText(doc);
        check(doc);
        const k = await o.kernel();
        const r = await k.rebuild(doc, doc.color ?? [0.62, 0.66, 0.72]);
        if (over) return;
        if (!r?.data) throw new Error("The build was replaced by a newer one");
        const c = sim ?? (sim = new SimClient());
        const value = await solveStudy(doc, m.study, r.data, k, (input, more) => c.solve(input, () => {}, more));
        if (over) return;
        send({ type: "answer", id: m.id, value });
      } catch (e) { if (!over) send({ type: "answer", id: m.id, error: (e as Error).message || "The study could not be solved" }); }
      finally { resume(); }
    } else if (m.type === "done") {
      const r = m.result;
      if (r?.ok && (r.doc || r.asm)) { try { if (r.doc) { await fillText(r.doc); check(r.doc); } if (r.asm) { await fillText(r.asm); checkAsm(r.asm); } } catch (e) { finish({ ok: false, error: (e as Error).message, line: null }); return; } }
      finish(r ? (r.ok && files.length ? { ...r, files } : r) : { ok: false, error: "The macro ended without a result", line: null });
    }
  };
  w.onerror = e => { e.preventDefault(); finish({ ok: false, error: e.message || "The macro stopped", line: null }); };
  send({ type: "run", code: o.code, doc: o.doc, version: o.version, selection: o.selection, params: o.params, materials: userMaterials(), event: o.event, drawing: o.drawing, vault: o.vault });
  return { done, stop: () => finish({ ok: false, error: "Stopped", line: null, stopped: "user" }) };
}
