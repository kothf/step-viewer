// Event macros (FR-SC-143..145): macros that run on their own when a part opens, before it is saved, or when one
// of its variables changes. Pure: which macros run, and which variables changed.
import type { GlobalVar } from "../model/types";
import type { Macro } from "./macros";

export type MacroEvent = "open" | "save" | "vars";
export const MACRO_EVENTS: readonly MacroEvent[] = ["open", "save", "vars"];

/** What `mc.event` holds in a run an event started (null in a run started by hand). */
export interface EventInfo {
  kind: MacroEvent;
  /** The part's name. */
  part: string;
  /** The file the part opened from or is saved to, when it has one. */
  file?: string;
  /** "vars": the names of the variables that changed (added, removed or given another value), sorted. */
  vars?: string[];
}

/** The macros that run on this event, in the order they are listed. */
export function eventMacros(list: Macro[], kind: MacroEvent): Macro[] {
  return list.filter(m => m.code.trim() && m.events?.includes(kind));
}

/** Keeps only known events, each once, in the usual order; undefined when none is left. */
export function cleanEvents(v: unknown): MacroEvent[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out = MACRO_EVENTS.filter(e => v.includes(e));
  return out.length ? out : undefined;
}

/** The names of the variables added, removed or given another expression or kind between two lists, sorted. */
export function changedVars(a: GlobalVar[] | undefined, b: GlobalVar[] | undefined): string[] {
  const key = (v: GlobalVar) => `${v.kind}|${v.expr.trim()}`;
  const ma = new Map((a ?? []).map(v => [v.name, key(v)])), mb = new Map((b ?? []).map(v => [v.name, key(v)]));
  const names = new Set<string>();
  for (const [n, k] of ma) if (mb.get(n) !== k) names.add(n);
  for (const n of mb.keys()) if (!ma.has(n)) names.add(n);
  return [...names].sort();
}

/**
 * Whether a store change can start "vars" event macros: an undo, a redo or an opened file put an older state
 * back, it is not a new change.
 */
export const startsVarsEvent = (why: string) => !["undo", "redo", "open", "saved", "discard"].includes(why);

/**
 * True while event macros run or apply what they made (FR-SC-145). Kept here, in the main bundle, so a change an
 * event run makes is turned away at once, before the macro code would load.
 */
export const eventRun = { busy: false };

/** Whether any saved macro runs on an event: read straight from storage, so the main bundle loads no macro code. */
export function hasEventMacros(): boolean {
  try {
    const v = JSON.parse(localStorage.getItem("mc:macros") ?? "[]") as { events?: unknown }[];
    return Array.isArray(v) && v.some(m => Array.isArray(m?.events) && m.events.length > 0);
  } catch { return false; }
}
