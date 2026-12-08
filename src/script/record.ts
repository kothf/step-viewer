// Macro recording (FR-SC-060..063): what changed in the part between Record and Stop, written as API
// lines. Pure. New features are written whole with `part.add(json)`, keeping their ids, so the faces
// later features name are the same when the recording runs again; changed ones as `part.edit`.
import type { Feature, PartDoc } from "../model/types";

/** Keys a recording leaves to `part.suppress` (suppressing a feature also suppresses what is built on it). */
const SKIP = new Set(["id", "type", "suppressed", "supBy"]);
const js = (v: unknown) => JSON.stringify(v);
const same = (a: unknown, b: unknown) => js(a) === js(b);
/** Reference keys the rebuild notes by itself (where a face is now, FR re-found references): not the user's change. */
const NOTED = new Set(["hint", "g"]);
const bare = (v: unknown) => JSON.stringify(v, (k, x) => (NOTED.has(k) ? undefined : x));
/** Same apart from the places the rebuild noted. */
const alike = (a: unknown, b: unknown) => bare(a) === bare(b);

/** Doc keys a recording writes; a change to any other one is listed as not recorded. */
const DOC_KEYS = new Set(["features", "vars", "rollback"]);

export interface Recorded {
  /** The macro text, or "" when nothing changed. */
  code: string;
  /** How many lines change the part. */
  steps: number;
  /** Part settings changed by hand that a macro cannot set yet (English keys). */
  skipped: string[];
}

/** The macro that turns `before` into `after` (both the same part). */
export function recordChange(before: PartDoc, after: PartDoc, name = after.name): Recorded {
  const out: string[] = [];
  const was = new Map(before.features.map(f => [f.id, f]));
  const now = new Map(after.features.map(f => [f.id, f]));

  // Variables first: features may use them.
  const oldVars = new Map((before.vars ?? []).map(v => [v.name, v]));
  const newVars = new Map((after.vars ?? []).map(v => [v.name, v]));
  for (const v of after.vars ?? []) {
    const o = oldVars.get(v.name);
    if (!o || o.expr !== v.expr || o.kind !== v.kind) out.push(`p.setVar(${js(v.name)}, ${js(v.expr)}, ${js(v.kind)});`);
  }
  // Removed, last first, so nothing removed is still used.
  for (const f of [...before.features].reverse()) if (!now.has(f.id)) out.push(`p.remove(${js(f.name)});`);
  // Changed values, then suppression (only where the user suppressed: the rest follows).
  for (const f of after.features) {
    const o = was.get(f.id);
    if (!o) continue;
    const patch: Record<string, unknown> = {};
    const keys = new Set([...Object.keys(o), ...Object.keys(f)]);
    for (const k of keys) {
      if (SKIP.has(k)) continue;
      const a = (o as unknown as Record<string, unknown>)[k], b = (f as unknown as Record<string, unknown>)[k];
      if (!alike(a, b)) patch[k] = b === undefined ? null : b;
    }
    if (Object.keys(patch).length) out.push(`p.edit(${js(o.name)}, ${js(patch)});`);
    const on = !!f.suppressed;
    if (on !== !!o.suppressed && (on ? !f.supBy : !o.supBy)) out.push(`p.suppress(${js(f.name)}, ${on});`);
  }
  // New features in place: before the next feature that was there already.
  after.features.forEach((f, i) => {
    if (was.has(f.id)) return;
    const next = after.features.slice(i + 1).find(g => was.has(g.id));
    out.push(`p.add(${js(addJson(f))}${next ? `, { before: ${js(next.name)} }` : ""});`);
  });
  for (const v of before.vars ?? []) if (!newVars.has(v.name)) out.push(`p.removeVar(${js(v.name)});`);
  if (before.rollback !== after.rollback || (after.rollback != null && !same(before.features.slice(0, before.rollback ?? undefined).map(f => f.id), after.features.slice(0, after.rollback).map(f => f.id)))) {
    out.push(after.rollback == null ? "p.rollTo(null);" : `p.rollTo(${js(after.features[after.rollback - 1]?.name ?? null)});`);
  }

  const skipped: string[] = [];
  for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (DOC_KEYS.has(k)) continue;
    if (!same((before as unknown as Record<string, unknown>)[k], (after as unknown as Record<string, unknown>)[k])) skipped.push(k);
  }
  if (!out.length) return { code: "", steps: 0, skipped };
  const head = [
    `// Recorded on ${js(name)}: ${out.length} ${out.length === 1 ? "step" : "steps"}.`,
    "// Runs on the open part, or on a new one when none is open.",
    `const p = mc.part ?? mc.newPart(${js(name)});`,
    ...(skipped.length ? [`// Not recorded (set them by hand): ${skipped.join(", ")}.`] : []),
  ];
  return { code: [...head, ...out, ""].join("\n"), steps: out.length, skipped };
}

/** A feature as `part.add` takes it: suppression marks left to `part.suppress` (none on a new one). */
function addJson(f: Feature) {
  const { supBy: _s, ...rest } = f as Feature & { supBy?: string };
  return rest;
}
