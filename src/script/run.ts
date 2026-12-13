// Runs one macro's text against a fresh `mc` (FR-SC-001, FR-SC-043). Pure: the sandbox worker and the
// unit tests both call `runMacro`; the worker adds the locked-down globals and the time limit.
import { makeMc, ScriptError, show, changeSummary, asmSummary, type DrawingRequest, type ScriptHost, type Selection } from "./api";
import type { PartDoc } from "../model/types";
import type { AsmDoc } from "../asm/types";

const SOURCE = "macro.js";
const AsyncFunction = Object.getPrototypeOf(async function () { /* probe */ }).constructor as new (...a: string[]) => (...v: unknown[]) => Promise<unknown>;

const compile = (code: string) => new AsyncFunction("mc", "part", "log", `${code}\n//# sourceURL=${SOURCE}`);

/** Line of `macro.js` an error was thrown at, as the engine numbers it (header lines not yet taken off). */
const rawLine = (e: unknown): number | null => {
  const st = e instanceof Error ? String(e.stack ?? "") : "";
  const m = new RegExp(`${SOURCE.replace(".", "\\.")}:(\\d+)(?::\\d+)?`).exec(st);
  return m ? +m[1] : null;
};

let offset: number | null | undefined;
/** How many lines the engine puts before the first line of the body (FR-SC-052: errors name the macro's own line). */
async function probe() {
  if (offset !== undefined && offset !== null) return offset;
  try { await compile("throw new Error('probe')")(); } catch (e) { const l = rawLine(e); offset = l == null ? null : l - 1; }
  return offset ?? null;
}

export interface RunResult {
  ok: boolean;
  /** The working copy, when the run ended well and there is a part. */
  doc?: PartDoc;
  isNew?: boolean;
  summary?: { added: number; changed: number; removed: number };
  /** The assembly working copy (FR-SC-080), when the run ended well and there is one. */
  asm?: AsmDoc;
  asmNew?: boolean;
  /** Components added, changed and removed. */
  asmSummary?: { added: number; changed: number; removed: number };
  /** The drawing the run asked for (FR-SC-086): the page makes it after applying the part or assembly. */
  drawing?: DrawingRequest;
  error?: string;
  /** 1-based line of the macro the error came from, where the engine says. */
  line?: number | null;
  /** What the script returned, as the console writes it. */
  value?: string;
  /** Files the run exported (FR-SC-140), made by the runner; the page saves them only when `ok`. */
  files?: { name: string; data: Uint8Array }[];
  /** Check out / check in the run asked for (FR-SC-183/184), done by the page after applying. */
  vault?: import("./api").VaultActs;
}

/**
 * Runs `code` on a copy of `start`. Nothing reaches the app here: the caller applies `doc` only when
 * `ok` (FR-SC-044).
 */
export async function runMacro(code: string, start: PartDoc | AsmDoc | null, host: ScriptHost, log: (kind: "log" | "warn" | "error", text: string) => void, version = "dev", selection?: Selection, params?: Record<string, number | string | boolean>, materials?: import("../tools/materials").Material[], event?: import("./events").EventInfo, drawing?: import("./drawingApi").DrawingInfo, vault?: import("./vaultApi").VaultIntro): Promise<RunResult> {
  const off = await probe();
  const { mc, finish, finishAsm, drawingRequest, vaultActs } = makeMc(start, host, { version, log, selection, params, materials, event, drawing, vault });
  // Modules would load code from anywhere (FR-SC-041): the word is refused before anything runs.
  const imp = /\bimport\b/.exec(code);
  if (imp) return { ok: false, error: "A macro cannot import code: write it into the macro", line: code.slice(0, imp.index).split("\n").length };
  let fn: (...v: unknown[]) => Promise<unknown>;
  try { fn = compile(code); }
  catch (e) { return { ok: false, error: `Syntax error: ${(e as Error).message}`, line: null }; }
  try {
    const ret = await fn(mc, mc.part, mc.log);
    const out = finish();
    const a = finishAsm();
    const startPart = start && start.kind !== "assembly" ? start : null, startAsm = start && start.kind === "assembly" ? start : null;
    return {
      ok: true,
      ...(out ? { doc: out.doc, isNew: out.isNew, summary: changeSummary(out.isNew ? null : startPart, out.doc) } : {}),
      ...(a ? { asm: a.doc, asmNew: a.isNew, asmSummary: asmSummary(a.isNew ? null : startAsm, a.doc) } : {}),
      ...(drawingRequest() ? { drawing: drawingRequest()! } : {}),
      ...(ret !== undefined ? { value: show(ret) } : {}),
      ...(vaultActs() ? { vault: vaultActs()! } : {}),
    };
  } catch (e) {
    const l = rawLine(e);
    const msg = e instanceof ScriptError || e instanceof Error ? e.message : show(e);
    return { ok: false, error: msg, line: l != null && off != null ? l - off : null };
  }
}
