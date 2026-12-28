// Names for assembly undo steps (exam #73): what changed between two states of the document, for the Undo/Redo tips.
import { STD_LABEL, type StdKey, type StdNames } from "../model/stdNames";
import type { AsmDoc } from "./types";
import { STD_PLANES } from "./planes";

/** An English message key and its parameters (translated by the caller with `t`). */
export type StepName = { key: string; params?: Record<string, string | number> };

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** One thing renamed between two versions of a document: a standard plane, a plane or a feature. */
function renamed(a: { stdNames?: StdNames; features?: Named[]; planes?: Named[] }, b: typeof a): StepName | null {
  for (const k of Object.keys(STD_LABEL) as StdKey[]) {
    const old = a.stdNames?.[k] ?? STD_LABEL[k], name = b.stdNames?.[k] ?? STD_LABEL[k];
    if (old !== name) return { key: "Rename {old} to {name}", params: { old, name } };
  }
  for (const list of ["features", "planes"] as const) {
    const was = new Map((a[list] ?? []).map(f => [f.id, f.name]));
    for (const f of b[list] ?? []) if (was.has(f.id) && was.get(f.id) !== f.name) return { key: "Rename {old} to {name}", params: { old: was.get(f.id)!, name: f.name } };
  }
  return null;
}
type Named = { id: string; name: string };

/** What turns `before` into `after`, by the first kind of change found (mates, then components, then the rest). */
export function stepName(before: AsmDoc, after: AsmDoc): StepName {
  const m0 = new Map((before.mates ?? []).map(m => [m.id, m])), m1 = new Map((after.mates ?? []).map(m => [m.id, m]));
  const addedM = [...m1.values()].filter(m => !m0.has(m.id)), goneM = [...m0.values()].filter(m => !m1.has(m.id));
  if (addedM.length) return { key: "Add {name}", params: { name: addedM.map(m => m.name).join(", ") } };
  if (goneM.length) return { key: "Delete {name}", params: { name: goneM.map(m => m.name).join(", ") } };
  const c0 = new Map(before.components.map(c => [c.id, c])), c1 = new Map(after.components.map(c => [c.id, c]));
  const addedC = after.components.filter(c => !c0.has(c.id)), goneC = before.components.filter(c => !c1.has(c.id));
  if (addedC.length) return { key: "Insert {name}", params: { name: addedC.map(c => c.name).join(", ") } };
  if (goneC.length) return { key: "Delete {name}", params: { name: goneC.map(c => c.name).join(", ") } };
  const editedM = [...m1.values()].filter(m => !same(m, m0.get(m.id)));
  if (editedM.length) return { key: "Edit {name}", params: { name: editedM.map(m => m.name).join(", ") } };
  // Components whose only change is where they stand (a mate solve moves others along: the first is named).
  const changed = after.components.filter(c => !same(c, c0.get(c.id)));
  const moved = changed.filter(c => { const o = c0.get(c.id)!; return same({ ...c, tf: 0 }, { ...o, tf: 0 }); });
  if (changed.length && moved.length === changed.length) return moved.length === 1 ? { key: "Move {name}", params: { name: moved[0].name } } : { key: "Move {n} components", params: { n: moved.length } };
  const other = changed.find(c => !moved.includes(c));
  if (other) {
    // One property of one component: named as the command that made it (exam: "Change Pin<1>" told nothing).
    const o = c0.get(other.id)!, name = other.name, diff = (k: keyof typeof other) => !same(other[k], o[k]);
    if (diff("name")) return { key: "Rename {old} to {name}", params: { old: o.name, name } };
    if (diff("suppressed")) return { key: other.suppressed ? "Suppress {name}" : "Unsuppress {name}", params: { name } };
    if (diff("hidden")) return { key: other.hidden ? "Hide {name}" : "Show {name}", params: { name } };
    if (diff("fixed")) return { key: other.fixed ? "Fix {name}" : "Float {name}", params: { name } };
    if (diff("color")) return { key: other.color ? "Colour {name}" : "Reset the colour of {name}", params: { name } };
    if (diff("opacity")) return { key: other.opacity !== undefined && other.opacity < 1 ? "Make {name} transparent" : "Make {name} opaque", params: { name } };
    if (diff("flexible")) return { key: other.flexible ? "Make {name} flexible" : "Make {name} rigid", params: { name } };
    return { key: "Change {name}", params: { name } };
  }
  // Planes of the assembly (FR-ASM-044): made, deleted, renamed, shown, hidden or edited.
  const p0 = new Map((before.planes ?? []).map(p => [p.id, p])), p1 = new Map((after.planes ?? []).map(p => [p.id, p]));
  const newP = [...p1.values()].filter(p => !p0.has(p.id)), oldP = [...p0.values()].filter(p => !p1.has(p.id));
  if (newP.length) return { key: "Add {name}", params: { name: newP.map(p => p.name).join(", ") } };
  if (oldP.length) return { key: "Delete {name}", params: { name: oldP.map(p => p.name).join(", ") } };
  const ch = [...p1.values()].find(p => !same(p, p0.get(p.id)));
  if (ch) {
    const o = p0.get(ch.id)!;
    if (ch.name !== o.name) return { key: "Rename {old} to {name}", params: { old: o.name, name: ch.name } };
    return { key: !!ch.hidden !== !!o.hidden ? (ch.hidden ? "Hide {name}" : "Show {name}") : "Edit {name}", params: { name: ch.name } };
  }
  const s0 = before.stdShown ?? [], s1 = after.stdShown ?? [], on = STD_PLANES.find(([k]) => s0.includes(k) !== s1.includes(k));
  if (on) return { key: s1.includes(on[0]) ? "Show {name}" : "Hide {name}", params: { name: after.stdNames?.[on[0]] ?? on[2] } };
  const own = renamed({ stdNames: before.stdNames }, { stdNames: after.stdNames });
  if (own) return own;
  for (const [k, e] of Object.entries(after.parts)) {
    const o = before.parts[k], r = o && renamed(o.asm ?? o.doc, e.asm ?? e.doc);
    if (r) return r;
  }
  if (!same(before.props, after.props)) return { key: "Assembly properties" };
  return { key: "Change the assembly" };
}
