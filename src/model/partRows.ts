// A part's feature tree as data: which sketches a feature uses up, folders, and what lies below the rollback bar. The
// part's own tree and the rows under a component in an assembly (FR-ASM-007) read it. Also the changes to a part that
// both trees make. Pure: no DOM.
import { units } from "../tools/units";
import { dependants } from "./doc";
import { syncHoleSketches } from "./holePos";
import { refreshExprs, renameEverywhere } from "./params";
import type { Feature, PartDoc, SweepPath } from "./types";

/** Whether a feature uses a sketch up (a CAD app shows it under the feature and hides it once used). */
export function absorbs(g: Feature, sketch: string): boolean {
  if (g.type === "extrude" || g.type === "revolve" || g.type === "helix" || g.type === "smbase" || g.type === "smbend" || g.type === "smjog" || g.type === "smtab" || g.type === "smmiter" || g.type === "smswept" || g.type === "smvent" || g.type === "smcut") return g.sketch === sketch;
  if (g.type === "smloft") return g.sketch1 === sketch || g.sketch2 === sketch;
  const onPath = (p?: SweepPath) => !!p && "sketch" in p && p.sketch === sketch;
  if (g.type === "sweep") return g.profile === sketch || onPath(g.path) || onPath(g.guide);
  if (g.type === "sweepsurf") return g.profile === sketch || onPath(g.path);
  if (g.type === "curve") return g.sketch === sketch;
  if (g.type === "loft") return g.profiles.includes(sketch) || onPath(g.centerline) || (g.guides ?? []).some(onPath);
  if (g.type === "rib" || g.type === "split" || g.type === "wrap" || g.type === "planesurf" || g.type === "extsurf" || g.type === "spattern") return g.sketch === sketch;
  if (g.type === "member") return g.profile === "sketch" && g.psketch === sketch;
  if (g.type === "hole") return g.sketch === sketch;
  return false;
}

/** A sketch used by exactly one later feature is shown under it (FR-HIS-008): sketch index → that feature's index. */
export function absorbedBy(d: PartDoc): Map<number, number> {
  const end = d.rollback ?? d.features.length, users = new Map<string, number[]>(), sks = d.features.filter(f => f.type === "sketch");
  d.features.forEach((f, i) => { for (const k of sks) if (k !== f && absorbs(f, k.id)) users.set(k.id, [...(users.get(k.id) ?? []), i]); });
  const out = new Map<number, number>();
  d.features.forEach((f, i) => {
    const u = users.get(f.id);
    if (f.type === "sketch" && u?.length === 1 && u[0] > i && (u[0] < end) === (i < end)) out.set(i, u[0]);
  });
  return out;
}

/** One line of the tree: a feature with the sketches it uses up, or a folder with its features. */
export type PartRow = { feature: Feature; rolled: boolean; sketches: Feature[] } | { folder: { id: string; name: string }; rows: PartRow[] };

/** The rows of a part's features, in order; a folder stands where its first feature does. */
export function partRows(d: PartDoc): PartRow[] {
  const by = absorbedBy(d), end = d.rollback ?? d.features.length, out: PartRow[] = [], folders = new Map<string, PartRow[]>();
  d.features.forEach((f, i) => {
    if (by.has(i)) return;
    const row: PartRow = { feature: f, rolled: i >= end, sketches: [...by].filter(([, u]) => u === i).map(([s]) => d.features[s]) };
    const g = d.folders?.find(x => x.ids.includes(f.id));
    if (!g) { out.push(row); return; }
    let rows = folders.get(g.id);
    if (!rows) { rows = []; folders.set(g.id, rows); out.push({ folder: { id: g.id, name: g.name }, rows }); }
    rows.push(row);
  });
  return out;
}

/** The rows of features alone, those in folders included. */
export const flatRows = (d: PartDoc) => partRows(d).flatMap(x => ("feature" in x ? [x] : x.rows)).filter((x): x is Extract<PartRow, { feature: Feature }> => "feature" in x);

/** Whether a part holds only bodies read from files, so there is no feature to edit. */
export const onlyImported = (d: PartDoc) => d.features.length > 0 && d.features.every(f => f.type === "import");

/** Features above the freeze bar are not changed (FR-HIS-024). */
export const frozenFeature = (d: PartDoc, id: string) => !!d.freezeAfter && d.features.findIndex(f => f.id === id) <= d.features.findIndex(f => f.id === d.freezeAfter);

/** After every change of a part: expressions, holes placed by sketch points, folders and the freeze bar follow the features. */
export function tidyPart(d: PartDoc) {
  refreshExprs(d, units.current);
  syncHoleSketches(d);
  // Gone ids drop out of folders, empty folders go.
  const have = new Set(d.features.map(f => f.id));
  if (d.folders) { for (const g of d.folders) g.ids = g.ids.filter(x => have.has(x)); d.folders = d.folders.filter(g => g.ids.length); if (!d.folders.length) delete d.folders; }
  if (d.freezeAfter && !have.has(d.freezeAfter)) delete d.freezeAfter;
}

/** Why a feature cannot have a name (an interface text and its values), or null. `shown` = a feature's name as the tree shows it. */
export function featureNameProblem(d: PartDoc, id: string, name: string, shown: (name: string) => string): { key: string; params: Record<string, string> } | null {
  const f = d.features.find(x => x.id === id);
  if (!f) return null;
  if (d.features.some(g => g !== f && (g.name === name || shown(g.name) === name))) return { key: "{name} is already in this part. Type another name.", params: { name } };
  // Expressions read a dimension as one word, "D1@Sketch1", so a sketch they use keeps to letters and digits.
  if (f.type === "sketch" && /[^\w.а-я]/i.test(name)) {
    const probe = JSON.parse(JSON.stringify(d)) as PartDoc;
    renameFeature(probe, id, name);
    const now = probe.features.find(x => x.id === id)!;
    now.name = f.name;
    if (JSON.stringify(probe) !== JSON.stringify(d)) return { key: "Equations use this sketch's dimensions: name it with letters, digits, _ and dots, without spaces.", params: {} };
  }
  return null;
}

/** Renames a feature; dimensions are used as "D1@Sketch1", so expressions follow a sketch's new name (FR-SK-065). */
export function renameFeature(d: PartDoc, id: string, name: string) {
  const f = d.features.find(x => x.id === id);
  if (!f) return;
  const old = f.name;
  f.name = name;
  if (f.type === "sketch") for (const dm of f.dims) renameEverywhere(d, `${dm.name}@${old}`, `${dm.name}@${name}`);
}

/** Deletes a feature with everything that uses it. */
export function deleteFeature(d: PartDoc, id: string) {
  const gone = new Set([id, ...dependants(d, id).map(x => x.id)]);
  d.features = d.features.filter(x => !gone.has(x.id));
  d.rollback = null;
}
