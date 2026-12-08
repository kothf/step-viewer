// Settings ▸ Export settings… / Import settings…: one file with the lasting choices (Settings pages,
// shortcuts, gestures, a few remembered options) and the material libraries, to move them to another
// browser or computer. Per-computer state (vaults, recent folders, window sizes, seen tips) stays out.
import { PREF_STORE, parsePref, type PrefKey, type Prefs } from "./prefs";
import { importLibrary } from "./tools/materials";
import { filesOfStorage, type ConfigFile } from "./userConfig";

export const SETTINGS_FORMAT = "mobiuscad-settings";

/** Keys the Settings dialog does not hold through prefs.ts: [key, host value or null]. */
const HOST_KEYS: Record<string, "lang" | "theme" | "units" | "decimals" | "tips"> = {
  "sv:lang": "lang", "sv:theme": "theme", "sv:units": "units", "sv:decimals": "decimals", "sv:tips": "tips",
};
/** Other remembered choices that are the user's taste, not this computer's state. */
const MORE_KEYS = [
  "mc:shortcuts", "mc:gestures", "mc:matColour", "mc:viewItems", "mc:tangentEdges", "mc:lasso", "mc:meshQuality",
  "mc:sheetFormats", "mc:toolboxAuto", "mc:asmCollide", "mc:holeFavs", "mc:moGif", "mc:moAutokey", "mc:exportFormat", "mc:skDims",
];

/** Every key a settings file carries. */
export function settingKeys(): string[] {
  return [...Object.keys(HOST_KEYS), ...Object.values(PREF_STORE), ...MORE_KEYS];
}

export interface SettingsData { settings: Record<string, string>; libraries: ConfigFile[] }

/** The file's text from what is stored now. */
export function settingsFileText(get: (k: string) => string | null = k => localStorage.getItem(k)): string {
  const settings: Record<string, string> = {};
  for (const k of settingKeys()) { const v = get(k); if (v !== null) settings[k] = v; }
  const libraries = filesOfStorage(get("mc:materials"), get("mc:matLibs"))
    .filter(f => { try { return (JSON.parse(f.text) as { materials: unknown[] }).materials.length > 0; } catch { return false; } });
  return JSON.stringify({ format: SETTINGS_FORMAT, version: 1, settings, libraries }, null, 2) + "\n";
}

/** Reads a settings file; throws NOT_SETTINGS when it is not one. Unknown keys and non-text values are left out. */
export function readSettingsFile(text: string): SettingsData {
  let o: unknown;
  try { o = JSON.parse(text); } catch { throw new Error("NOT_SETTINGS"); }
  const r = o as { format?: unknown; settings?: unknown; libraries?: unknown };
  if (!r || typeof r !== "object" || r.format !== SETTINGS_FORMAT) throw new Error("NOT_SETTINGS");
  const known = new Set(settingKeys());
  const settings: Record<string, string> = {};
  if (r.settings && typeof r.settings === "object")
    for (const [k, v] of Object.entries(r.settings as Record<string, unknown>)) if (known.has(k) && typeof v === "string" && v.length < 1e6) settings[k] = v;
  const libraries = Array.isArray(r.libraries)
    ? (r.libraries as unknown[]).filter((f): f is ConfigFile => !!f && typeof (f as ConfigFile).file === "string" && typeof (f as ConfigFile).text === "string")
    : [];
  return { settings, libraries };
}

/** The file's preferences as values (bad ones give the default, as when read from storage). */
export function filePrefs(d: SettingsData): Partial<Prefs> {
  const out: Partial<Record<PrefKey, unknown>> = {};
  for (const [k, key] of Object.entries(PREF_STORE) as [PrefKey, string][]) if (key in d.settings) out[k] = parsePref(k, d.settings[key]);
  return out as Partial<Prefs>;
}

/** The file's host values (language, theme, units, decimals, tips). */
export function fileHostValues(d: SettingsData): Partial<Record<"lang" | "theme" | "units" | "decimals" | "tips", string>> {
  const out: Partial<Record<"lang" | "theme" | "units" | "decimals" | "tips", string>> = {};
  for (const [k, h] of Object.entries(HOST_KEYS)) if (k in d.settings) out[h] = d.settings[k];
  return out;
}

/** Stores the remaining keys as they are and adds the libraries (merged by name). Returns how many of each. */
export function storeFileRest(d: SettingsData): { keys: number; libraries: number; materials: number } {
  let keys = 0, libraries = 0, materials = 0;
  for (const k of MORE_KEYS) if (k in d.settings) { try { localStorage.setItem(k, d.settings[k]); keys++; } catch { /* private mode */ } }
  for (const f of d.libraries) {
    try { const r = importLibrary(f.text); libraries++; materials += r.added.length + r.replaced.length; } catch { /* no materials in it */ }
  }
  return { keys, libraries, materials };
}

/** Every stored value a settings import may change (null = not stored), to put back with `restoreStored`. */
export function storedSettings(get: (k: string) => string | null = k => localStorage.getItem(k)): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const k of [...settingKeys(), "mc:materials", "mc:matLibs"]) out[k] = get(k);
  return out;
}

/** Writes back what `storedSettings` kept: values as they were, keys that were not stored removed. */
export function restoreStored(s: Record<string, string | null>): void {
  for (const [k, v] of Object.entries(s)) {
    try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* private mode */ }
  }
}

/** The preferences as stored in `s` (absent = default), for `setPrefs` after `restoreStored`. */
export function storedPrefs(s: Record<string, string | null>): Partial<Prefs> {
  const out: Partial<Record<PrefKey, unknown>> = {};
  for (const [k, key] of Object.entries(PREF_STORE) as [PrefKey, string][]) out[k] = parsePref(k, s[key] ?? null);
  return out as Partial<Prefs>;
}
