// Insert part in place (FR-ASM-031): the pure pieces (names, whether a new part has anything in it).
import type { PartDoc } from "../model/types";
import { allCtxRefs } from "../model/context";

/** Whether a new part has anything in it: a feature other than an empty sketch. */
export function hasContent(pd: PartDoc) {
  return pd.features.some(f => f.type !== "sketch" || f.ents.length > 0 || (f.pictures?.length ?? 0) > 0);
}

/** Part1, Part2…: the first name not in `used` (lower case). */
export function nextPartName(used: Set<string>) {
  let n = 1;
  while (used.has(`part${n}`)) n++;
  return `Part${n}`;
}

/** Characters a file name cannot hold on the systems people save to. */
export const BAD_FILE_CHARS = /[\\/:*?"<>|]/;

/**
 * The assembly tree mark of a component whose part was made in context (a CAD app marks): "in" (->) when every
 * external reference was made in this component and names a component of this assembly, "locked" (->*) when
 * all of those are locked (or the part locks all), "out" (->?) when one was made elsewhere or names a component
 * that is gone; null when the part has none. `names` = the referenced components' names, for the tooltip.
 */
export function asmCtxMark(pd: PartDoc, comp: string, has: (id: string) => string | undefined): { kind: "in" | "locked" | "out"; names: string[] } | null {
  const refs = allCtxRefs(pd);
  if (!refs.length) return null;
  const names: string[] = [];
  let out = false;
  for (const r of refs) {
    const n = r.host === comp ? has(r.comp) : undefined;
    if (n === undefined) out = true;
    else if (!names.includes(n)) names.push(n);
  }
  if (out) return { kind: "out", names };
  return { kind: pd.ctxLocked || refs.every(r => r.locked) ? "locked" : "in", names };
}
