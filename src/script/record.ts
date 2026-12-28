// Macro recording (FR-SC-060..063): what changed in the part between Record and Stop, written as API
// lines. Pure. New features are written whole with `part.add(json)`, keeping their ids, so the faces
// later features name are the same when the recording runs again; changed ones as `part.edit`.
import type { Feature, PartDoc } from "../model/types";
import type { AsmDoc, Component, Mate } from "../asm/types";
import { poseAngles } from "../asm/math";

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
  const { out, skipped } = partSteps(before, after, "p");
  if (!out.length) return { code: "", steps: 0, skipped };
  const head = [
    `// Recorded on ${js(name)}: ${out.length} ${out.length === 1 ? "step" : "steps"}.`,
    "// Runs on the open part, or on a new one when none is open.",
    `const p = mc.part ?? mc.newPart(${js(name)});`,
    ...(skipped.length ? [`// Not recorded (set them by hand): ${skipped.join(", ")}.`] : []),
  ];
  return { code: [...head, ...out, ""].join("\n"), steps: out.length, skipped };
}

/** The lines that turn part `before` into `after`, on the part handle `p`, and the part settings left out. */
function partSteps(before: PartDoc, after: PartDoc, p: string): { out: string[]; skipped: string[] } {
  const out: string[] = [];
  const was = new Map(before.features.map(f => [f.id, f]));
  const now = new Map(after.features.map(f => [f.id, f]));

  // Variables first: features may use them.
  const oldVars = new Map((before.vars ?? []).map(v => [v.name, v]));
  const newVars = new Map((after.vars ?? []).map(v => [v.name, v]));
  for (const v of after.vars ?? []) {
    const o = oldVars.get(v.name);
    if (!o || o.expr !== v.expr || o.kind !== v.kind) out.push(`${p}.setVar(${js(v.name)}, ${js(v.expr)}, ${js(v.kind)});`);
  }
  // Removed, last first, so nothing removed is still used.
  for (const f of [...before.features].reverse()) if (!now.has(f.id)) out.push(`${p}.remove(${js(f.name)});`);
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
    if (Object.keys(patch).length) out.push(`${p}.edit(${js(o.name)}, ${js(patch)});`);
    const on = !!f.suppressed;
    if (on !== !!o.suppressed && (on ? !f.supBy : !o.supBy)) out.push(`${p}.suppress(${js(f.name)}, ${on});`);
  }
  // New features in place: before the next feature that was there already.
  after.features.forEach((f, i) => {
    if (was.has(f.id)) return;
    const next = after.features.slice(i + 1).find(g => was.has(g.id));
    out.push(`${p}.add(${js(addJson(f))}${next ? `, { before: ${js(next.name)} }` : ""});`);
  });
  for (const v of before.vars ?? []) if (!newVars.has(v.name)) out.push(`${p}.removeVar(${js(v.name)});`);
  if (before.rollback !== after.rollback || (after.rollback != null && !same(before.features.slice(0, before.rollback ?? undefined).map(f => f.id), after.features.slice(0, after.rollback).map(f => f.id)))) {
    out.push(after.rollback == null ? `${p}.rollTo(null);` : `${p}.rollTo(${js(after.features[after.rollback - 1]?.name ?? null)});`);
  }

  const skipped: string[] = [];
  for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (DOC_KEYS.has(k)) continue;
    if (!same((before as unknown as Record<string, unknown>)[k], (after as unknown as Record<string, unknown>)[k])) skipped.push(k);
  }
  return { out, skipped };
}

/** A feature as `part.add` takes it: suppression marks left to `part.suppress` (none on a new one). */
function addJson(f: Feature) {
  const { supBy: _s, ...rest } = f as Feature & { supBy?: string };
  return rest;
}

// ---------- assemblies (FR-SC-175, SC12b) ----------

/** Mate keys a recording can write with `asm.mate`; a mate with any other key is listed as not recorded. */
const MATE_KEYS = new Set(["id", "name", "type", "a", "b", "align", "way", "value", "flip", "suppressed", "rel"]);
const SCRIPTED_MATES = new Set(["coincident", "parallel", "perpendicular", "tangent", "concentric", "distance", "angle", "lock"]);
const PATTERN_KEYS = new Set(["id", "name", "kind", "seeds", "dir", "count", "spacing", "equal", "flip"]);
/** Assembly keys a recording writes; a change to any other one is listed as not recorded. */
const ASM_KEYS = new Set(["components", "mates", "patterns", "parts", "views"]);
const R2D = 180 / Math.PI;
const round = (x: number) => Math.round(x * 1e6) / 1e6;

/**
 * The macro that turns assembly `before` into `after` (FR-SC-175): new and changed parts, components inserted,
 * moved, fixed, suppressed, replaced, renamed and removed, mates and component patterns. Moves of components
 * that mates place are left to the mates. Sub-assemblies, explodes, configurations and the rest are listed.
 */
export function recordAsmChange(before: AsmDoc, after: AsmDoc, name = after.name): Recorded {
  const out: string[] = [];
  const skipped: string[] = [];
  const partName = (d: AsmDoc, k: string) => d.parts[k]?.name ?? k;
  const compName = (d: AsmDoc, id: string) => d.components.find(c => c.id === id)?.name ?? id;
  const ref = (d: AsmDoc, r: { comp: string; face: string }) => `a.component(${js(compName(d, r.comp))}).ref(${js(r.face)})`;

  // Parts: new ones whole, changed ones step by step. Sub-assemblies are not recorded.
  for (const [k, e] of Object.entries(after.parts)) {
    const o = before.parts[k];
    if (e.asm || o?.asm) { if (!o || !alike(o, e)) skipped.push(`sub-assembly ${e.name}`); continue; }
    if (!o) { if (after.components.some(c => c.part === k)) out.push(`a.addPart(${js(e.doc)});`); continue; }
    if (alike(o.doc, e.doc)) continue;
    const steps = partSteps(o.doc, e.doc, "q");
    for (const s of steps.skipped) if (s !== "id") skipped.push(`${e.name}: ${s}`);
    if (steps.out.length) out.push(`{ const q = a.part(${js(o.name)});`, ...steps.out.map(l => `  ${l}`), "}");
  }

  // Mates and patterns that went or changed go first (removing a component drops its mates by itself).
  const oldMates = new Map((before.mates ?? []).map(m => [m.id, m]));
  const newMates = new Map((after.mates ?? []).map(m => [m.id, m]));
  const gone = new Set(before.components.filter(c => !after.components.some(x => x.id === c.id)).map(c => c.id));
  const mateBody = (m: Mate) => { const { suppressed: _s, rel: _r, ...rest } = m; return rest; };
  for (const m of before.mates ?? []) {
    const n = newMates.get(m.id);
    if (n && alike(mateBody(n), mateBody(m))) continue;
    if ([m.a, m.b, m.c, m.d].some(r => r && gone.has(r.comp))) continue;
    out.push(`a.removeMate(${js(m.name)});`);
  }
  const oldPats = new Map((before.patterns ?? []).map(p => [p.id, p]));
  const newPats = new Map((after.patterns ?? []).map(p => [p.id, p]));
  // A pattern is written again only when a macro can make it; one that changed only in suppression is toggled.
  const patBody = (p: NonNullable<AsmDoc["patterns"]>[number]) => { const { suppressed: _s, ...rest } = p; return rest; };
  const patOk = (p: NonNullable<AsmDoc["patterns"]>[number]) => (p.kind === "linear" || p.kind === "circular") && !!p.dir
    && !Object.keys(p).some(k => !PATTERN_KEYS.has(k) && k !== "suppressed" && (p as unknown as Record<string, unknown>)[k] !== undefined);
  for (const p of before.patterns ?? []) {
    const n = newPats.get(p.id);
    if (n && alike(patBody(n), patBody(p))) continue;
    if (n && !patOk(n)) continue;
    out.push(`a.removePattern(${js(p.name)});`);
  }
  for (const c of before.components) if (gone.has(c.id)) out.push(`a.remove(${js(c.name)});`);

  // Components: changed ones, then new ones in order.
  const mated = new Set<string>();
  for (const m of after.mates ?? []) if (!m.suppressed) for (const r of [m.a, m.b, m.c, m.d]) if (r) mated.add(r.comp);
  const was = new Map(before.components.map(c => [c.id, c]));
  const pose = (c: Component) => `at: ${js([c.tf[3], c.tf[7], c.tf[11]].map(round))}${poseAngles(c.tf).some(x => Math.abs(x) > 1e-9) ? `, rotate: ${js(poseAngles(c.tf).map(round))}` : ""}`;
  for (const c of after.components) {
    const o = was.get(c.id);
    if (!o) continue;
    if (o.name !== c.name) out.push(`a.rename(${js(o.name)}, ${js(c.name)});`);
    if (o.part !== c.part) out.push(`a.replace(${js(c.name)}, ${js(partName(after, c.part))});`);
    if (!!o.fixed !== !!c.fixed) out.push(`a.fix(${js(c.name)}, ${!!c.fixed});`);
    if (!!o.suppressed !== !!c.suppressed) out.push(`a.suppress(${js(c.name)}, ${!!c.suppressed});`);
    if ((c.fixed || !mated.has(c.id)) && o.tf.some((x, i) => Math.abs(x - c.tf[i]) > 1e-9)) out.push(`a.move(${js(c.name)}, { ${pose(c)} });`);
    const rest = (x: Component) => { const { id: _i, name: _n, part: _p, tf: _t, fixed: _f, suppressed: _u, ...r } = x; return r; };
    if (!alike(rest(o), rest(c))) skipped.push(`${c.name}: ${Object.keys({ ...rest(o), ...rest(c) }).join(", ")}`);
  }
  for (const c of after.components) {
    if (was.has(c.id)) continue;
    out.push(`a.insert(${js(partName(after, c.part))}, { ${pose(c)}${c.fixed ? ", fixed: true" : after.components[0] === c ? ", fixed: false" : ""}, name: ${js(c.name)} });`);
    if (c.suppressed) out.push(`a.suppress(${js(c.name)});`);
  }

  // Mates that came or changed, then mates suppressed or brought back.
  for (const m of after.mates ?? []) {
    const o = oldMates.get(m.id);
    const fresh = !o || !alike(mateBody(o), mateBody(m));
    if (fresh) {
      const extra = Object.keys(m).filter(k => !MATE_KEYS.has(k) && (m as unknown as Record<string, unknown>)[k] !== undefined);
      if (!SCRIPTED_MATES.has(m.type) || extra.length) { skipped.push(`mate ${m.name}`); continue; }
      const opt: string[] = [];
      if (m.value != null) opt.push(`value: ${round(m.type === "angle" ? m.value * R2D : m.value)}`);
      if (m.flip) opt.push("flip: true");
      if (m.way ?? m.align) opt.push(`align: ${js(m.way ?? m.align)}`);
      opt.push(`name: ${js(m.name)}`);
      out.push(`a.mate(${js(m.type)}, ${ref(after, m.a)}, ${ref(after, m.b)}, { ${opt.join(", ")} });`);
      if (m.suppressed) out.push(`a.suppressMate(${js(m.name)});`);
    } else if (!!o.suppressed !== !!m.suppressed) out.push(`a.suppressMate(${js(m.name)}, ${!!m.suppressed});`);
  }
  for (const p of after.patterns ?? []) {
    const o = oldPats.get(p.id);
    if (o && alike(o, p)) continue;
    if (o && alike(patBody(o), patBody(p))) { out.push(`a.suppressPattern(${js(p.name)}, ${!!p.suppressed});`); continue; }
    if (!patOk(p)) { skipped.push(`pattern ${p.name}`); continue; }
    const seeds = p.seeds.map(s => compName(after, s));
    const opt = [`kind: ${js(p.kind)}`, `dir: ${ref(after, p.dir!)}`, `count: ${p.count}`, `spacing: ${round(p.kind === "circular" ? p.spacing * R2D : p.spacing)}`];
    if (p.equal) opt.push("equal: true");
    if (p.flip) opt.push("flip: true");
    opt.push(`name: ${js(p.name)}`);
    out.push(`a.pattern(${js(seeds.length === 1 ? seeds[0] : seeds)}, { ${opt.join(", ")} });`);
    if (p.suppressed) out.push(`a.suppressPattern(${js(p.name)});`);
  }

  for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (ASM_KEYS.has(k)) continue;
    if (!same((before as unknown as Record<string, unknown>)[k], (after as unknown as Record<string, unknown>)[k])) skipped.push(k);
  }
  const steps = out.filter(l => l !== "}" && !l.startsWith("  ")).length;
  if (!steps) return { code: "", steps: 0, skipped };
  const head = [
    `// Recorded on ${js(name)}: ${steps} ${steps === 1 ? "step" : "steps"}.`,
    "// Runs on the open assembly, or on a new one when none is open.",
    `const a = mc.asm ?? mc.newAsm(${js(name)});`,
    ...(skipped.length ? [`// Not recorded (set them by hand): ${skipped.join("; ")}.`] : []),
  ];
  return { code: [...head, ...out, ""].join("\n"), steps, skipped };
}
