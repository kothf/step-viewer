// Model properties for drawings (docs/model-properties.md): the part's or assembly's standard,
// custom and configuration-specific properties, built-in facts and global variables, by a name
// that ignores case, spaces and punctuation. Title block fields fall back to them; notes and user
// title block cells read them through $PRPSHEET:"name" / $PRP:"name" links.
import type { PartDoc, PartProps } from "../model/types";
import { evalVars } from "../model/params";
import { UNITS } from "../tools/units";
import type { DrawingDoc, DrawingView, Sheet } from "./types";
import { viewConfig } from "./views";

/** A model's properties by normalised name. */
export type PropMap = Record<string, string>;

/** "Part No" = "PartNo" = "partno": case, spaces and punctuation do not count (Cyrillic letters do). */
export const propKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9а-яё]/g, "");

/** The model property names each title block field reads, first match wins. */
export const FIELD_NAMES: Record<string, string[]> = {
  title: ["title", "description"],
  number: ["number", "partnumber", "partno"],
  revision: ["revision", "rev"],
  material: ["material"],
  mass: ["mass", "weight"],
  author: ["author", "drawnby"],
  checked: ["checked", "checkedby"],
  approved: ["approved", "approvedby"],
  company: ["company"],
  date: ["date"],
};

/** What a model offers: its properties, the configuration the view shows, facts and variables as display text. */
export interface ModelSource {
  props?: PartProps;
  /** Configuration-specific properties by configuration name. */
  configs?: { name: string; props?: Record<string, string> }[];
  /** The configuration whose properties win (the view's, else the active one). */
  config?: string;
  /** Global variables, already formatted (value and unit). */
  vars?: Record<string, string>;
  /** Built-in facts (Mass, Material, Volume, Density, Configuration, File name), formatted. */
  facts?: Record<string, string>;
}

const STANDARD: [keyof PartProps, string][] = [["title", "Title"], ["partNumber", "PartNumber"], ["description", "Description"], ["revision", "Revision"], ["author", "Author"]];

/** Every property of a model by normalised name, links inside values followed; `names` = the names as written, for pick lists. */
export function modelProps(src: ModelSource): { values: PropMap; names: string[] } {
  const raw: PropMap = {}, names = new Map<string, string>();
  const put = (name: string, v: string | undefined) => {
    if (v == null || v === "") return;
    const k = propKey(name);
    if (!k) return;
    raw[k] = v;
    if (!names.has(k)) names.set(k, name);
  };
  for (const [n, v] of Object.entries(src.facts ?? {})) put(n, v);
  for (const [n, v] of Object.entries(src.vars ?? {})) put(n, v);
  for (const [k, n] of STANDARD) put(n, src.props?.[k] as string | undefined);
  for (const [n, v] of Object.entries(src.props?.custom ?? {})) put(n, v);
  const cfg = src.config != null ? src.configs?.find(c => c.name === src.config) : undefined;
  for (const [n, v] of Object.entries(cfg?.props ?? {})) put(n, v);
  const values: PropMap = {};
  for (const k of Object.keys(raw)) values[k] = followLinks(raw[k], raw, 4);
  return { values, names: [...names.values()].sort((a, b) => a.localeCompare(b)) };
}

const LINK = /\$PRP(?:SHEET)?:"([^"]*)"/g;

/** Links inside a value, up to `depth` levels; a link that loops or is unknown stays as typed. */
function followLinks(v: string, raw: PropMap, depth: number, seen: string[] = []): string {
  if (depth <= 0 || !v.includes("$PRP")) return v;
  return v.replace(LINK, (m, name: string) => {
    const k = propKey(name);
    if (seen.includes(k) || raw[k] == null) return m;
    return followLinks(raw[k], raw, depth - 1, [...seen, k]);
  });
}

/** A title block field's value from the model's properties ("" when none of its names is there). */
export function fieldFromModel(field: string, m: PropMap): string {
  for (const n of FIELD_NAMES[field] ?? [field]) if (m[n]) return m[n];
  return "";
}

/** A number with at most `dec` decimals, trailing zeros dropped. */
const plain = (n: number, dec: number) => {
  const s = n.toFixed(Math.max(0, Math.min(8, dec)));
  return s.includes(".") ? s.replace(/\.?0+$/, "") : s;
};

/** Global variables and driving sketch dimensions (D1@Sketch1) as display text: lengths in the part's unit, angles in degrees, plain numbers as they are. */
export function partVarTexts(doc: PartDoc): Record<string, string> {
  const u = doc.units?.length ?? "mm", dec = doc.units?.decimals ?? 3, f = UNITS[u]?.f ?? 1;
  const { values } = evalVars(doc, u);
  const kinds: Record<string, "length" | "angle" | "number"> = {};
  for (const ft of doc.features) if (ft.type === "sketch") for (const d of ft.dims) kinds[`${d.name}@${ft.name}`] = d.t === "angle" ? "angle" : "length";
  for (const v of doc.vars ?? []) kinds[v.name] = v.kind;
  const out: Record<string, string> = {};
  for (const [name, kind] of Object.entries(kinds)) {
    const val = values[name];
    if (val == null) continue;
    const n = typeof val === "number" ? val : val.v;
    if (!Number.isFinite(n)) continue;
    out[name] = kind === "length" ? `${plain(n * f, dec)} ${u}` : kind === "angle" ? `${plain(n * 180 / Math.PI, dec)}°` : plain(n, dec);
  }
  return out;
}

/** What the drawing knows of its model besides the documents: computed mass in kg, material names, volume in mm³, density in g/cm³. */
export interface ModelFactsIn { kg?: number | null; material?: string; volume?: number; density?: number }

/** The view a sheet's model properties come from: its "Properties from view" choice, else its first model view. */
export function propViewOf(sheet: Sheet): DrawingView | undefined {
  return (sheet.propView ? sheet.views.find(v => v.id === sheet.propView) : undefined) ?? sheet.views.find(v => !v.kind && !v.parent) ?? sheet.views[0];
}

/** A drawing's model as a property source for one sheet: the part or assembly document, the configuration its property view shows, facts. */
export function drawingSource(doc: DrawingDoc, sheet: Sheet, f: ModelFactsIn = {}): ModelSource {
  const src = doc.source, v = propViewOf(sheet);
  const pd = src.kind === "part" ? src.doc : null, ad = src.kind === "asm" ? src.doc : null;
  const own = v ? viewConfig(sheet, v) : undefined;
  // "@flat" (a flat pattern view) is not a configuration of its own: the part's active one applies.
  const config = (own && !own.startsWith("@") ? own : undefined) ?? pd?.config ?? ad?.activeConfig;
  const facts: Record<string, string> = {};
  if (f.kg != null && Number.isFinite(f.kg)) facts.Mass = `${f.kg < 10 ? f.kg.toFixed(3) : f.kg.toFixed(2)} kg`;
  if (f.material) facts.Material = f.material;
  if (f.volume != null && f.volume > 0) facts.Volume = `${Math.round(f.volume).toLocaleString("en-US")} mm³`;
  if (f.density) facts.Density = `${plain(f.density, 3)} g/cm³`;
  if (config) facts.Configuration = config;
  if (src.name) facts["File name"] = src.name.replace(/\.[^.]+$/, "");
  return {
    props: pd?.props ?? ad?.props,
    configs: pd?.configs?.map(c => ({ name: c.name, props: c.props })),
    config,
    vars: pd ? partVarTexts(pd) : undefined,
    facts,
  };
}
