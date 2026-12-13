/**
 * Custom features (scripting SC11, FR-SC-160): a plugin command's output kept as one feature.
 * Pure: the data side shared by the kernel (expand, fold statuses) and the page (key, output ids).
 */
import type { CustomFeature, Feature, FeatureStatus, PartDoc } from "./types";

/** Strips what changes nothing built (comments, who suppressed it). */
const plain = (f: unknown) => JSON.stringify(f, (k, v) => (k === "comment" || k === "supBy" ? undefined : v));

/** 32-bit FNV-1a twice (two seeds) as 16 hex digits. */
export function hashText(s: string): string {
  let a = 0x811c9dc5, b = 0x01000193 ^ 0x9e3779b9;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x01000193 + 0x2000) >>> 0;
  }
  return a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0");
}

/**
 * What a custom feature's output is made from: the features before it as they are (custom ones by their
 * key and output), the variables, its own values and the command. The script runs again when it differs.
 */
export function customKey(doc: PartDoc, f: CustomFeature): string {
  const at = doc.features.findIndex(g => g.id === f.id);
  const before = (at < 0 ? doc.features : doc.features.slice(0, at)).map(g => g.type === "custom" ? { id: g.id, key: g.key, made: g.made, suppressed: g.suppressed } : g);
  return hashText(plain({ before, vars: doc.vars ?? [], units: doc.units, params: f.params, plugin: f.plugin, command: f.command, release: f.release ?? "" }));
}

/**
 * The new features a run made, renamed `<cid>~<k>` in order, with every reference to their old ids (an id,
 * or a face name `<old>:…`) rewritten. Ids are fixed by place, so face names stay the same from run to run.
 */
export function madeFrom(cid: string, made: Feature[]): Feature[] {
  const map = new Map<string, string>();
  made.forEach((f, k) => map.set(f.id, `${cid}~${k}`));
  const fix = (v: unknown): unknown => {
    if (typeof v === "string") {
      if (map.has(v)) return map.get(v);
      const c = v.indexOf(":");
      if (c > 0 && map.has(v.slice(0, c))) return map.get(v.slice(0, c)) + v.slice(c);
      return v;
    }
    if (Array.isArray(v)) return v.map(fix);
    if (v && typeof v === "object") {
      const o: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(v)) o[k] = fix(x);
      return o;
    }
    return v;
  };
  return made.map(f => fix(f) as Feature);
}

/** Why a run's result cannot be a custom feature's output, or null (English with `{name}`, shown as the feature's error). */
export function madeProblem(before: PartDoc, after: PartDoc, cid: string): { error: string; params?: Record<string, string> } | null {
  const old = before.features.filter(f => f.id !== cid);
  const ids = new Set(old.map(f => f.id));
  for (const f of old) {
    const g = after.features.find(x => x.id === f.id);
    if (!g) return { error: "The script removed {name}: a custom feature may only add features", params: { name: f.name } };
    if (plain(g) !== plain(f)) return { error: "The script changed {name}: a custom feature may only add features", params: { name: f.name } };
  }
  if (plain(after.vars ?? []) !== plain(before.vars ?? [])) return { error: "The script changed the variables: a custom feature may only add features" };
  const added = after.features.filter(f => !ids.has(f.id) && f.id !== cid);
  if (added.some(f => f.type === "custom")) return { error: "A custom feature cannot add another custom feature" };
  if (!added.length) return { error: "The script made no feature" };
  return null;
}

/** The new features of a run's result (those not in `before`), in their order. */
export function addedFeatures(before: PartDoc, after: PartDoc, cid: string): Feature[] {
  const ids = new Set(before.features.map(f => f.id));
  return after.features.filter(f => !ids.has(f.id) && f.id !== cid);
}

export interface Expanded {
  doc: PartDoc;
  /** Outer feature id per expanded feature. */
  outer: string[];
}

/** True when the part holds a custom feature. */
export const hasCustom = (doc: PartDoc) => doc.features.some(f => f.type === "custom");

/**
 * The part with each custom feature replaced by its output (suppressed with it), the rollback bar and the
 * freeze bar moved to match. What the kernel builds.
 */
export function expandCustom(doc: PartDoc): Expanded {
  const features: Feature[] = [], outer: string[] = [];
  const end = doc.rollback ?? doc.features.length;
  let rollback: number | undefined;
  doc.features.forEach((f, i) => {
    if (i === end) rollback = features.length;
    if (f.type !== "custom") { features.push(f); outer.push(f.id); return; }
    for (const g of f.made) {
      features.push(f.suppressed ? { ...g, suppressed: true } : g);
      outer.push(f.id);
    }
  });
  const out: PartDoc = { ...doc, features };
  if (doc.rollback !== undefined && doc.rollback !== null) out.rollback = rollback ?? features.length;
  if (doc.freezeAfter) {
    const f = doc.features.find(g => g.id === doc.freezeAfter);
    if (f?.type === "custom") {
      const last = f.made[f.made.length - 1];
      if (last) out.freezeAfter = last.id; else delete out.freezeAfter;
    }
  }
  return { doc: out, outer };
}

/** One status per outer feature from the expanded build's statuses. */
export function foldStatuses(doc: PartDoc, ex: Expanded, statuses: FeatureStatus[]): FeatureStatus[] {
  const byOuter = new Map<string, FeatureStatus[]>();
  statuses.forEach((s, i) => {
    const o = ex.outer[i] ?? s.id;
    (byOuter.get(o) ?? byOuter.set(o, []).get(o)!).push(s);
  });
  return doc.features.map(f => {
    const list = byOuter.get(f.id) ?? [];
    if (f.type !== "custom") return list[0] ?? { id: f.id, ok: true };
    const rolled = list.length > 0 && list.every(s => s.code === "rolled-back");
    if (rolled) return { id: f.id, ok: true, code: "rolled-back" };
    if (f.suppressed) return { id: f.id, ok: true, code: "suppressed" };
    if (!f.made.length) return { id: f.id, ok: false, code: "E-CUSTOM", message: f.error ?? "The plugin command has made nothing yet." };
    const bad = list.find(s => !s.ok);
    if (bad) return { id: f.id, ok: false, code: bad.code, message: bad.message };
    const warn = list.find(s => s.warning)?.warning;
    const s: FeatureStatus = { id: f.id, ok: true };
    if (f.error) { s.code = "warning"; s.warning = `Could not run again: ${f.error}`; }
    else if (warn) { s.code = list.find(x => x.warning)?.code ?? "warning"; s.warning = warn; }
    return s;
  });
}
