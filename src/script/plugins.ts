// Plugins (FR-SC-070..075): a `.mcadplugin` file holds commands, each a macro with a label and optional
// parameters. Pure apart from localStorage, which every call guards. Messages are English keys (`PluginError.key`)
// the UI translates.
import type { Macro } from "./macros";

export const PLUGIN_EXT = ".mcadplugin";
export const PLUGIN_FORMAT = "mobiuscad-plugin";
const KEY = "mc:plugins";
const PARAMS = "mc:plgParams:";
/** Largest plugin file read (characters). */
export const PLUGIN_MAX = 2_000_000;

export type ParamKind = "number" | "length" | "angle" | "choice" | "check";
export interface PluginParam {
  id: string;
  label: string;
  kind: ParamKind;
  /** number/length/angle: a number (mm, degrees); choice: one of `options`; check: true/false. */
  default?: number | string | boolean;
  min?: number;
  max?: number;
  options?: string[];
}
/** `feature`: the command makes a custom feature (SC11) whose script runs again when its values or the part before it change. */
export interface PluginCommand { id: string; label: string; icon?: string; params?: PluginParam[]; script: string; feature?: boolean }
export interface PluginFile {
  format: typeof PLUGIN_FORMAT;
  /** File format version: 1. */
  version: 1;
  name: string;
  /** The plugin's own release, such as "1.2"; a higher one updates an installed plugin (FR-SC-074). */
  release?: string;
  author?: string;
  description?: string;
  commands: PluginCommand[];
}
export interface Installed { file: PluginFile; off?: boolean; at: number }

export class PluginError extends Error {
  constructor(readonly key: string, readonly params: Record<string, string | number> = {}) { super(key); }
}

const KINDS: ParamKind[] = ["number", "length", "angle", "choice", "check"];
const ID = /^[A-Za-z_][\w-]{0,39}$/;
const str = (v: unknown, max: number) => typeof v === "string" && v.trim() !== "" && v.length <= max;

/** Reads and checks a plugin file's text (FR-SC-070). Throws a `PluginError`. */
export function parsePlugin(text: string): PluginFile {
  if (text.length > PLUGIN_MAX) throw new PluginError("The file is too big for a plugin");
  let v: unknown;
  try { v = JSON.parse(text); } catch { throw new PluginError("This is not a plugin file: it is not JSON"); }
  return checkPlugin(v);
}

export function checkPlugin(v: unknown): PluginFile {
  const o = v as Record<string, unknown>;
  if (!o || typeof o !== "object" || o.format !== PLUGIN_FORMAT) throw new PluginError("This is not a MöbiusCAD plugin file");
  if (o.version !== 1) throw new PluginError("This plugin needs a newer MöbiusCAD (file version {v})", { v: String(o.version) });
  if (!str(o.name, 80)) throw new PluginError("The plugin has no name");
  if (o.release !== undefined && !str(o.release, 20)) throw new PluginError("The plugin's release is not text");
  if (o.author !== undefined && typeof o.author !== "string") throw new PluginError("The plugin's author is not text");
  if (o.description !== undefined && typeof o.description !== "string") throw new PluginError("The plugin's description is not text");
  if (!Array.isArray(o.commands) || !o.commands.length) throw new PluginError("The plugin has no commands");
  if (o.commands.length > 40) throw new PluginError("The plugin has more than 40 commands");
  const ids = new Set<string>();
  const commands = o.commands.map((c: Record<string, unknown>, i: number): PluginCommand => {
    const n = i + 1;
    if (!c || typeof c !== "object") throw new PluginError("Command {n} is not an object", { n });
    if (typeof c.id !== "string" || !ID.test(c.id)) throw new PluginError("Command {n} needs an id of letters, digits, - and _", { n });
    if (ids.has(c.id)) throw new PluginError("Two commands have the id {id}", { id: c.id });
    ids.add(c.id);
    if (!str(c.label, 60)) throw new PluginError("Command {id} has no label", { id: c.id });
    if (typeof c.script !== "string" || !c.script.trim()) throw new PluginError("Command {id} has no script", { id: c.id });
    if (c.icon !== undefined && (typeof c.icon !== "string" || [...c.icon].length > 2)) throw new PluginError("The icon of command {id} must be one or two characters", { id: c.id });
    const params = c.params === undefined ? undefined : checkParams(c.params, c.id);
    if (c.feature !== undefined && typeof c.feature !== "boolean") throw new PluginError("feature of command {id} must be true or false", { id: c.id });
    return { id: c.id, label: (c.label as string).trim(), ...(c.icon ? { icon: c.icon as string } : {}), ...(params?.length ? { params } : {}), script: c.script, ...(c.feature ? { feature: true } : {}) };
  });
  return {
    format: PLUGIN_FORMAT, version: 1, name: (o.name as string).trim(),
    ...(o.release !== undefined ? { release: (o.release as string).trim() } : {}),
    ...(o.author ? { author: o.author as string } : {}),
    ...(o.description ? { description: o.description as string } : {}),
    commands,
  };
}

function checkParams(v: unknown, cmd: string): PluginParam[] {
  if (!Array.isArray(v)) throw new PluginError("The parameters of command {id} are not a list", { id: cmd });
  if (v.length > 20) throw new PluginError("Command {id} has more than 20 parameters", { id: cmd });
  const ids = new Set<string>();
  return v.map((p: Record<string, unknown>) => {
    if (!p || typeof p !== "object" || typeof p.id !== "string" || !ID.test(p.id)) throw new PluginError("A parameter of command {id} needs an id of letters, digits, - and _", { id: cmd });
    if (ids.has(p.id)) throw new PluginError("Command {id} has two parameters named {p}", { id: cmd, p: p.id });
    ids.add(p.id);
    if (!KINDS.includes(p.kind as ParamKind)) throw new PluginError("Parameter {p} of command {id} has an unknown kind", { id: cmd, p: p.id });
    if (!str(p.label, 60)) throw new PluginError("Parameter {p} of command {id} has no label", { id: cmd, p: p.id });
    const kind = p.kind as ParamKind;
    const out: PluginParam = { id: p.id, label: (p.label as string).trim(), kind };
    if (kind === "choice") {
      if (!Array.isArray(p.options) || !p.options.length || p.options.some(x => !str(x, 60))) throw new PluginError("Parameter {p} of command {id} needs a list of options", { id: cmd, p: p.id });
      out.options = p.options as string[];
      out.default = typeof p.default === "string" && out.options.includes(p.default) ? p.default : out.options[0];
    } else if (kind === "check") {
      out.default = p.default === true;
    } else {
      for (const k of ["min", "max", "default"] as const) {
        if (p[k] === undefined) continue;
        if (typeof p[k] !== "number" || !isFinite(p[k] as number)) throw new PluginError("Parameter {p} of command {id}: {k} is not a number", { id: cmd, p: p.id, k });
        out[k] = p[k] as number;
      }
      if (out.min !== undefined && out.max !== undefined && out.min > out.max) throw new PluginError("Parameter {p} of command {id}: min is above max", { id: cmd, p: p.id });
      out.default = clamp(out, (out.default as number | undefined) ?? out.min ?? 0);
    }
    return out;
  });
}

const clamp = (p: PluginParam, v: number) => Math.min(p.max ?? Infinity, Math.max(p.min ?? -Infinity, v));

export type ParamValue = number | string | boolean;

/**
 * A typed value for a parameter: a number (bare = mm / degrees; length takes mm/cm/m/in, angle deg/rad),
 * an option, or a check. Throws a `PluginError` saying what is wrong.
 */
export function paramValue(p: PluginParam, input: string | boolean): ParamValue {
  if (p.kind === "check") return input === true || input === "true";
  if (p.kind === "choice") {
    const s = String(input);
    if (!p.options!.includes(s)) throw new PluginError("Pick one of the options");
    return s;
  }
  const m = /^\s*([-+]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[-+]?\d+)?)\s*([a-z°]*)\s*$/i.exec(String(input));
  if (!m) throw new PluginError("Type a number");
  let v = +m[1].replace(",", ".");
  const u = m[2].toLowerCase();
  if (p.kind === "length") {
    const f: Record<string, number> = { "": 1, mm: 1, cm: 10, m: 1000, in: 25.4, "\"": 25.4 };
    if (!(u in f)) throw new PluginError("Type a length, such as 12 or 12 mm");
    v *= f[u];
  } else if (p.kind === "angle") {
    if (u === "rad") v *= 180 / Math.PI;
    else if (u !== "" && u !== "deg" && u !== "°") throw new PluginError("Type an angle, such as 30 or 30°");
  } else if (u) throw new PluginError("Type a plain number");
  if (p.min !== undefined && v < p.min) throw new PluginError("At least {v}", { v: p.min });
  if (p.max !== undefined && v > p.max) throw new PluginError("At most {v}", { v: p.max });
  return v;
}

/** Default values of a command's parameters, with the ones used last laid over them where they still fit. */
export function paramDefaults(plugin: string, c: PluginCommand): Record<string, ParamValue> {
  const out: Record<string, ParamValue> = {};
  for (const p of c.params ?? []) out[p.id] = p.default ?? (p.kind === "check" ? false : p.kind === "choice" ? p.options![0] : 0);
  let last: Record<string, unknown> = {};
  try { last = JSON.parse(localStorage.getItem(`${PARAMS}${plugin}/${c.id}`) ?? "{}") ?? {}; } catch { /* none */ }
  for (const p of c.params ?? []) {
    const v = last[p.id];
    if (v === undefined) continue;
    try { out[p.id] = paramValue(p, typeof v === "boolean" ? v : String(v)); } catch { /* the plugin changed: keep its default */ }
  }
  return out;
}
export function rememberParams(plugin: string, cmd: string, v: Record<string, ParamValue>) {
  try { localStorage.setItem(`${PARAMS}${plugin}/${cmd}`, JSON.stringify(v)); } catch { /* private mode */ }
}

export function loadPlugins(): Installed[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(v)) return [];
    const out: Installed[] = [];
    for (const x of v) { try { out.push({ file: checkPlugin(x?.file), ...(x.off ? { off: true } : {}), at: +x.at || 0 }); } catch { /* dropped */ } }
    return out;
  } catch { return []; }
}
export function savePlugins(list: Installed[]) {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { return false; }
  try { window.dispatchEvent(new Event("mc-plugins")); } catch { /* no window (tests) */ }
  return true;
}

/** Commands of the plugins that are on, in install order (FR-SC-072). */
export function activeCommands(list = loadPlugins()) {
  return list.filter(p => !p.off).flatMap(p => p.file.commands.map(c => ({ plugin: p.file.name, cmd: c })));
}

/** Compares releases by their numbers ("1.10" > "1.9"); missing = "0". */
export function compareRelease(a = "0", b = "0") {
  const pa = a.split(/[^\d]+/).filter(Boolean).map(Number), pb = b.split(/[^\d]+/).filter(Boolean).map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return Math.sign(d);
  }
  return 0;
}

export type InstallKind = "new" | "update" | "same" | "older";
/** What installing `f` would do to the installed list (FR-SC-074): plugins are matched by name. */
export function installKind(list: Installed[], f: PluginFile): { kind: InstallKind; old?: Installed } {
  const old = list.find(p => p.file.name.toLowerCase() === f.name.toLowerCase());
  if (!old) return { kind: "new" };
  const c = compareRelease(f.release, old.file.release);
  return { kind: c > 0 ? "update" : c < 0 ? "older" : "same", old };
}

/** The list with `f` installed: replaces a plugin of the same name in place (its on/off kept), else appended. */
export function install(list: Installed[], f: PluginFile, now = Date.now()): Installed[] {
  const { old } = installKind(list, f);
  if (!old) return [...list, { file: f, at: now }];
  return list.map(p => (p === old ? { file: f, ...(p.off ? { off: true } : {}), at: now } : p));
}

/** A one-command plugin made from a macro (FR-SC-075). */
export function macroPlugin(m: Macro, author?: string): PluginFile {
  const id = m.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 39) || "run";
  return {
    format: PLUGIN_FORMAT, version: 1, name: m.name.slice(0, 80), release: "1",
    ...(author ? { author } : {}),
    commands: [{ id: /^[a-z_]/.test(id) ? id : `m-${id}`.slice(0, 40), label: m.name.slice(0, 60), script: m.code }],
  };
}

export const pluginFileName = (name: string) => `${name.replace(/[\\/:*?"<>|]+/g, " ").trim() || "plugin"}${PLUGIN_EXT}`;
export const isPluginFile = (name: string) => name.toLowerCase().endsWith(PLUGIN_EXT);
