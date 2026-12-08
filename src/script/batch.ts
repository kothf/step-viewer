// A macro run on many files (FR-SC-087, SC4c): each part or assembly file is read, the macro runs on it in the
// sandbox, and a file the macro changed is written back. One file failing never stops the others; the summary
// names each one that failed and why.
import { packPart, unpackPartFile, PART_EXT } from "../model/file";
import { packAsm, unpackAsmFile, ASM_EXT } from "../asm/file";
import type { PartDoc } from "../model/types";
import type { AsmDoc } from "../asm/types";
import type { RunResult } from "./run";

/** One file of a batch: read it, and write it back (absent = the caller downloads a copy). */
export interface BatchFile {
  name: string;
  read(): Promise<ArrayBuffer>;
  write?(bytes: Uint8Array): Promise<void>;
}

export type BatchOutcome = "saved" | "downloaded" | "unchanged" | "failed" | "skipped" | "stopped";

export interface BatchItem {
  name: string;
  outcome: BatchOutcome;
  /** Why it failed or was skipped (English, translated when shown, like the API's errors). */
  error?: string;
  /** What the browser said, after `error` (not translated). */
  detail?: string;
  /** The macro line the error came from. */
  line?: number | null;
  /** A note on a file that did not fail (a drawing the batch does not make). */
  note?: string;
}

export interface BatchSummary { items: BatchItem[]; saved: number; unchanged: number; failed: number; stopped: boolean }

export interface BatchOptions {
  app: string;
  /** Runs the macro on one document (a fresh sandbox per file). */
  run(doc: PartDoc | AsmDoc): Promise<RunResult & { stopped?: string }>;
  /** Saves a copy when the file cannot be written back. */
  download(bytes: Uint8Array, name: string): void;
  /** Called before each file (index, name) and after it with its item. */
  onStart?(i: number, name: string): void;
  onDone?(item: BatchItem): void;
  /** True once Stop was pressed: the files after the current one are left alone. */
  stopped?(): boolean;
}

/** Part and assembly files, by their extension. */
export const kindOf = (name: string): "part" | "asm" | null => {
  const n = name.toLowerCase();
  return n.endsWith(PART_EXT) ? "part" : n.endsWith(ASM_EXT) ? "asm" : null;
};

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Runs the macro on every file in turn (FR-SC-087). */
export async function runBatch(files: BatchFile[], o: BatchOptions): Promise<BatchSummary> {
  const items: BatchItem[] = [];
  let stopped = false;
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    if (o.stopped?.()) { stopped = true; break; }
    o.onStart?.(i, f.name);
    const item = await one(f, o);
    if (o.stopped?.()) stopped = true;
    items.push(item);
    o.onDone?.(item);
    if (stopped) break;
  }
  return {
    items, stopped,
    saved: items.filter(x => x.outcome === "saved" || x.outcome === "downloaded").length,
    unchanged: items.filter(x => x.outcome === "unchanged").length,
    failed: items.filter(x => x.outcome === "failed" || x.outcome === "skipped").length,
  };
}

async function one(f: BatchFile, o: BatchOptions): Promise<BatchItem> {
  const kind = kindOf(f.name);
  if (!kind) return { name: f.name, outcome: "skipped", error: "Not a part or assembly file" };
  let doc: PartDoc | AsmDoc, preview: Uint8Array | null, results: Uint8Array | null;
  try {
    const got = kind === "part" ? await unpackPartFile(await f.read()) : await unpackAsmFile(await f.read());
    ({ doc, preview, results } = got);
  } catch (e) { return { name: f.name, outcome: "failed", error: "The file could not be read", detail: (e as Error).message }; }
  void preview; // The picture of the old shape would be wrong once the macro changed it: the file is written without one.
  const res = await o.run(doc);
  if (!res.ok && (res.stopped === "user" || o.stopped?.())) return { name: f.name, outcome: "stopped" };
  if (!res.ok) return { name: f.name, outcome: "failed", error: res.error ?? "The macro failed", line: res.line ?? null };
  const note = res.drawing ? "Drawings are not made when a macro runs on many files" : undefined;
  let bytes: Uint8Array | null = null;
  if (kind === "part") {
    if (res.isNew) return { name: f.name, outcome: "failed", error: "The macro made a new part instead of changing this one" };
    const out = res.doc;
    if (out && !same(out, doc)) bytes = await packPart(out, o.app, undefined, null, results);
  } else {
    if (res.asmNew) return { name: f.name, outcome: "failed", error: "The macro made a new assembly instead of changing this one" };
    const out = res.asm;
    if (out && !same(out, doc)) bytes = await packAsm(out, o.app, null, results);
  }
  if (!bytes) return { name: f.name, outcome: "unchanged", note };
  if (f.write) {
    try { await f.write(bytes); return { name: f.name, outcome: "saved", note }; }
    catch (e) { return { name: f.name, outcome: "failed", error: "The file could not be written", detail: (e as Error).message }; }
  }
  o.download(bytes, f.name);
  return { name: f.name, outcome: "downloaded", note };
}
