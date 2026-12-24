// The Macros tab of the command bar (FR-SC-072): one button per command of the plugins that are on, then
// Plugins… to manage them. Kept small: it is in the main bundle; running and the windows load on use.
import { icon } from "../icons";
import { onLangChange, t } from "../i18n";
import { onCmTab, cmTab } from "../commandBar";
import { activeCommands, loadPlugins } from "./plugins";

export interface PluginBarHost {
  /** Why commands cannot run now (a command or sketch is open), or null. */
  blocked(): string | null;
  run(plugin: string, cmd: string): void;
  manage(): void;
  /** The tab set changed: the Macros tab comes or goes with the installed plugins. */
  plugins(): void;
}

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** True when the Macros tab is offered: some plugin is installed. */
export const hasPlugins = () => loadPlugins().length > 0;

export function bindPluginBar(host: PluginBarHost) {
  const pane = document.getElementById("mac-tools");
  if (!pane) return;
  const render = () => {
    if (cmTab() !== "macros") return;
    const cmds = activeCommands();
    const why = host.blocked();
    const dis = why ? ` disabled data-why="${esc(t(why))}" aria-description="${esc(t(why))}"` : "";
    pane.innerHTML = cmds.map((c, i) => `<button class="mc-b plg-b" data-plg="${i}" title="${esc(t("{label} · plugin {plugin}", { label: c.cmd.label, plugin: c.plugin }))}"${dis}>`
      + `<span class="mc-i" aria-hidden="true" translate="no">${c.cmd.icon ? esc(c.cmd.icon) : icon("play")}</span><span class="mc-l" translate="no">${esc(c.cmd.label)}${c.cmd.params?.length ? "…" : ""}</span></button>`).join("")
      + (cmds.length ? "" : `<span class="plg-off muted">${esc(t("Every plugin is off"))}</span>`)
      + `<div class="mc-sep"></div><button class="mc-b" data-plg-a="manage" title="${esc(t("Install, turn off or remove plugins"))}"><span class="mc-i" aria-hidden="true">${icon("settings")}</span><span class="mc-l">${esc(t("Plugins…"))}</span></button>`;
  };
  pane.addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button");
    if (!b || b.disabled) return;
    if (b.dataset.plgA === "manage") { host.manage(); return; }
    const c = activeCommands()[+(b.dataset.plg ?? -1)];
    if (c) host.run(c.plugin, c.cmd.id);
  });
  // commands go off while a command is open: the part's quick bar redraws on every mode change, and so does this
  let was = "";
  const again = () => {
    if (cmTab() !== "macros") return;
    const key = `${host.blocked() ?? ""}|${JSON.stringify(loadPlugins().map(p => [p.file.name, p.off, p.at]))}`;
    if (key === was) return;
    was = key;
    const f = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>("#mac-tools [data-plg], #mac-tools [data-plg-a]");
    const sel = f ? (f.dataset.plg !== undefined ? `[data-plg="${f.dataset.plg}"]` : "[data-plg-a=manage]") : null;
    render();
    if (sel) pane.querySelector<HTMLElement>(sel)?.focus();
  };
  pane.addEventListener("pointerenter", again);
  window.addEventListener("mc-quick", again);
  onCmTab(() => { was = ""; again(); });
  window.addEventListener("mc-plugins", () => { host.plugins(); was = ""; again(); });
  onLangChange(() => { was = ""; again(); });
}
