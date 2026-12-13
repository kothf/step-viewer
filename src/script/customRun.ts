/**
 * Runs a custom feature's plugin command again (scripting SC11, FR-SC-160): the script gets the part as it is
 * before the feature and the feature's values; what it adds becomes the feature's output. Nothing is asked and
 * nothing else of the part may change.
 */
import type { CustomFeature, Feature, PartDoc } from "../model/types";
import type { ModelKernel } from "../model/kernelClient";
import { addedFeatures, madeFrom, madeProblem } from "../model/custom";
import { loadPlugins } from "./plugins";
import { runInSandbox, DEFAULT_LIMIT_S } from "./runner";

export interface CustomOutcome {
  made?: Feature[];
  /** English, with `{…}` values in `params` (shown through `t`). */
  error?: string;
  params?: Record<string, string>;
}

/** The part a custom feature's script sees: the features before it, no rollback bar. */
export function partBefore(doc: PartDoc, id: string): PartDoc {
  const at = doc.features.findIndex(f => f.id === id);
  const d = JSON.parse(JSON.stringify(doc)) as PartDoc;
  d.features = d.features.slice(0, at < 0 ? d.features.length : at);
  d.rollback = null;
  if (d.freezeAfter && !d.features.some(f => f.id === d.freezeAfter)) delete d.freezeAfter;
  return d;
}

/** The installed command of a custom feature, or why there is none. */
export function commandOf(f: CustomFeature): { error: string; params: Record<string, string> } | { plugin: import("./plugins").PluginFile; cmd: import("./plugins").PluginCommand } {
  const p = loadPlugins().find(x => x.file.name === f.plugin);
  if (!p) return { error: "The plugin {name} is not installed. Install it with File ▸ Plugins…", params: { name: f.plugin } };
  if (p.off) return { error: "The plugin {name} is turned off. Turn it on in File ▸ Plugins…", params: { name: f.plugin } };
  const c = p.file.commands.find(x => x.id === f.command);
  if (!c) return { error: "The plugin {name} has no command {cmd} any more", params: { name: f.plugin, cmd: f.command } };
  return { plugin: p.file, cmd: c };
}

export async function runCustom(doc: PartDoc, f: CustomFeature, o: { version: string; kernel(): Promise<ModelKernel>; limit?: number }): Promise<CustomOutcome> {
  const got = commandOf(f);
  if ("error" in got) return { error: got.error, params: got.params };
  const before = partBefore(doc, f.id);
  let kernel: ModelKernel | null = null;
  const r = runInSandbox({
    code: got.cmd.script, doc: before, version: o.version, params: f.params, limit: o.limit ?? DEFAULT_LIMIT_S,
    log: () => {}, kernel: async () => (kernel ??= await o.kernel()),
    noAsk: "A custom feature cannot ask questions",
    noSolve: "A custom feature cannot solve studies",
  });
  const res = await r.done;
  (kernel as ModelKernel | null)?.stop();
  if (!res.ok) return { error: res.stopped === "time" ? "The script ran out of time" : res.error ?? "The script failed" };
  if (!res.doc || res.isNew) return { error: "The script made no feature" };
  const why = madeProblem(before, res.doc, f.id);
  if (why) return why;
  return { made: madeFrom(f.id, addedFeatures(before, res.doc, f.id)) };
}
