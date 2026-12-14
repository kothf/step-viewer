// One request of the assistant: ask the model, run its script, check the build, repair (docs/FRS-ai.md FR-AI-010/011). Pure:
// the model, the sandbox and the kernel come in as functions, so the loop runs the same in tests and in the app.
import type { PartDoc } from "../model/types";
import type { ChatMessage } from "./providers";
import { MAX_REPAIRS, extractScript, answerNote, repairMessage, type Failure } from "./prompt";

export interface RunOutcome {
  ok: boolean;
  doc?: PartDoc;
  isNew?: boolean;
  error?: string;
  line?: number | null;
  stopped?: boolean;
}

export interface Checked {
  ok: boolean;
  errors: { feature: string; message: string }[];
  volume: number;
}

export type Stage = "write" | "run" | "check" | "repair";

export interface LoopDeps {
  chat(messages: ChatMessage[], signal?: AbortSignal): Promise<string>;
  run(code: string, signal?: AbortSignal): Promise<RunOutcome>;
  /** Builds the result once more on the kernel: failed features count as a failed try. */
  check(doc: PartDoc): Promise<Checked>;
  onStage?(stage: Stage, tryNo: number): void;
  signal?: AbortSignal;
  /** Repairs after the first try (default MAX_REPAIRS); 0 = a fixed script runs once. */
  repairs?: number;
}

export interface TryRecord { script: string; failure?: Failure }

export interface LoopResult {
  ok: boolean;
  doc?: PartDoc;
  isNew?: boolean;
  volume?: number;
  script: string;
  note: string;
  tries: TryRecord[];
  /** What went wrong at the end, when not ok. */
  error?: string;
  stopped?: boolean;
  /** Messages to keep for the next request of the conversation. */
  history: ChatMessage[];
  /** The first answer had words only (a question was answered): nothing to run, `note` holds it. */
  talk?: boolean;
}

/** The longest words-only answer kept. */
export const TALK_MAX = 1200;

const aborted = (s?: AbortSignal) => !!s?.aborted;

export async function assist(messages: ChatMessage[], d: LoopDeps): Promise<LoopResult> {
  const convo = [...messages];
  const tries: TryRecord[] = [];
  let note = "";
  let script = "";
  const stop = (): LoopResult => ({ ok: false, script, note, tries, stopped: true, error: "Stopped", history: convo });
  const most = d.repairs ?? MAX_REPAIRS;
  for (let t = 0; t <= most; t++) {
    d.onStage?.(t ? "repair" : "write", t);
    if (aborted(d.signal)) return stop();
    let answer: string;
    try { answer = await d.chat(convo, d.signal); } catch (e) {
      if (aborted(d.signal) || (e as Error).name === "AbortError") return stop();
      throw e;
    }
    convo.push({ role: "assistant", content: answer });
    if (!t) note = answerNote(answer);
    script = extractScript(answer);
    let failure: Failure | undefined;
    if (!script && !t && answer.trim() && !answer.includes("```")) {
      return { ok: false, talk: true, script: "", note: answer.trim().slice(0, TALK_MAX), tries, history: convo };
    }
    if (!script) failure = { error: "The answer has no JavaScript code block." };
    else {
      d.onStage?.("run", t);
      const r = await d.run(script, d.signal);
      if (r.stopped || aborted(d.signal)) return stop();
      if (!r.ok || !r.doc) failure = { error: r.error ?? "The script made no part.", line: r.line ?? undefined };
      else {
        d.onStage?.("check", t);
        const c = await d.check(r.doc);
        if (aborted(d.signal)) return stop();
        if (!c.ok) failure = { error: "Some features failed to build.", failed: c.errors };
        else if (!(c.volume > 0)) failure = { error: "The part has no solid: the volume is 0." };
        else {
          tries.push({ script });
          return { ok: true, doc: r.doc, isNew: r.isNew, volume: c.volume, script, note, tries, history: convo };
        }
      }
    }
    tries.push({ script, failure });
    convo.push({ role: "user", content: repairMessage(script, failure) });
  }
  const last = tries[tries.length - 1]?.failure;
  return { ok: false, script, note, tries, error: last?.error, history: convo };
}
