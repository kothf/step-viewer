// Plugins in the app (FR-SC-071..075): the trust prompt before installing, the Plugins window (on/off,
// remove with undo, install), the parameters panel of a command and running a command from the Macros tab.
import "./macros.css";
import { t } from "../i18n";
import { toast, trapFocus } from "../ui";
import { runQuick, type MacroHost } from "./ui";
import {
  install, installKind, isPluginFile, loadPlugins, paramDefaults, paramValue, parsePlugin, PluginError,
  PLUGIN_EXT, PLUGIN_MAX, rememberParams, savePlugins, type Installed, type ParamValue, type PluginCommand, type PluginFile,
} from "./plugins";

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const errText = (e: unknown) => (e instanceof PluginError ? t(e.key, e.params) : t((e as Error)?.message ?? "The plugin could not be read"));

/** State the tests read (`__sv.plugins()`). */
export const pluginState = { installs: 0, runs: 0, lastParams: null as Record<string, ParamValue> | null, prompt: false };

function dialog(id: string, title: string, body: string, foot: string) {
  document.getElementById(id)?.remove();
  const dlg = document.createElement("dialog");
  dlg.id = id;
  dlg.className = "modal plg";
  dlg.setAttribute("aria-labelledby", `${id}-t`);
  dlg.innerHTML = `<div class="modal-head"><h3 id="${id}-t" translate="no">${title}</h3><button class="btn small" data-a="close" aria-label="${esc(t("Close"))}">✕</button></div>${body}${foot}`;
  document.body.appendChild(dlg);
  trapFocus(dlg, () => dlg.open);
  const opener = document.activeElement as HTMLElement | null;
  dlg.addEventListener("close", () => { dlg.remove(); if (opener?.isConnected) opener.focus(); });
  return dlg;
}

/**
 * Reads plugin files and asks before installing each (FR-SC-071): nothing is installed until the user agrees.
 * Returns how many were installed.
 */
export async function installPluginFiles(files: File[]) {
  let n = 0;
  for (const f of files) {
    let p: PluginFile;
    try {
      if (f.size > PLUGIN_MAX) throw new PluginError("The file is too big for a plugin");
      p = parsePlugin(await f.text());
    } catch (e) {
      // with the Plugins window open a toast would sit under it: say it in the window
      const line = document.querySelector<HTMLElement>("#plg-dlg[open] .plg-undo");
      const msg = `${f.name}: ${errText(e)}`;
      if (line) { line.hidden = false; line.classList.add("bad"); line.textContent = msg; } else toast(msg, "error");
      continue;
    }
    if (await askInstall(p)) n++;
  }
  return n;
}

/** The trust prompt (FR-SC-071). True when the user installed it. */
export function askInstall(p: PluginFile): Promise<boolean> {
  const list = loadPlugins();
  const { kind, old } = installKind(list, p);
  const rel = (r?: string) => esc(r ?? t("not given"));
  const note = kind === "update" ? t("Release {new} replaces the installed release {old}.", { new: p.release ?? "", old: old!.file.release ?? t("not given") })
    : kind === "older" ? t("Release {new} is older than the installed release {old}: installing it goes back.", { new: p.release ?? t("not given"), old: old!.file.release ?? t("not given") })
    : kind === "same" ? t("This release is installed already: installing it again replaces it.") : "";
  const title = kind === "new" ? t("Install plugin {name}?", { name: p.name }) : t("Update plugin {name}?", { name: p.name });
  const dlg = dialog("plg-trust", esc(title),
    `<div class="plg-body"><dl class="plg-facts"><dt>${esc(t("Author"))}</dt><dd translate="no">${esc(p.author || t("not given"))}</dd>`
    + `<dt>${esc(t("Release"))}</dt><dd translate="no">${rel(p.release)}</dd></dl>`
    + (p.description ? `<p class="plg-desc" translate="no">${esc(p.description)}</p>` : "")
    + `<h4>${esc(t("Commands it adds to the Macros tab"))}</h4><ul class="plg-cmds">${p.commands.map(c => `<li translate="no">${esc(c.label)}${c.params?.length ? ` <span class="muted">(${esc(t("asks {n} value|asks {n} values", { n: c.params.length }))})</span>` : ""}</li>`).join("")}</ul>`
    + (note ? `<p class="plg-note" data-v="kind">${esc(note)}</p>` : "")
    + `<p class="plg-trustnote" data-v="sandbox">${esc(t("It runs in the macro sandbox: it can change only the open part, as one undo step, and cannot reach the network or your files. Install plugins only from people you trust."))}</p></div>`,
    `<div class="row end"><button class="btn" data-a="cancel">${esc(t("Cancel"))}</button><button class="btn primary" data-a="ok">${esc(kind === "new" ? t("Install plugin") : t("Update plugin"))}</button></div>`);
  pluginState.prompt = true;
  return new Promise(done => {
    let ok = false;
    dlg.addEventListener("click", e => {
      const a = (e.target as HTMLElement).closest<HTMLElement>("[data-a]")?.dataset.a;
      if (a === "ok") { ok = true; dlg.close(); }
      else if (a === "cancel" || a === "close") dlg.close();
    });
    dlg.addEventListener("close", () => {
      pluginState.prompt = false;
      if (ok) {
        if (!savePlugins(install(loadPlugins(), p))) { toast(t("The plugins could not be saved in this browser"), "warn"); done(false); return; }
        pluginState.installs++;
        toast(kind === "new" ? t("Installed {name}: its commands are on the Macros tab", { name: p.name }) : t("Updated {name}", { name: p.name }), "success");
      }
      done(ok);
    });
    dlg.showModal();
    dlg.querySelector<HTMLElement>("[data-a=cancel]")!.focus();
  });
}

let pickInput: HTMLInputElement | null = null;
/** File picker for plugin files. */
export function pickPlugins() {
  pickInput?.remove();
  const inp = document.createElement("input");
  pickInput = inp;
  inp.type = "file"; inp.multiple = true; inp.accept = `${PLUGIN_EXT},application/json`; inp.hidden = true;
  inp.addEventListener("change", () => { const fs = [...(inp.files ?? [])]; inp.remove(); if (fs.length) void installPluginFiles(fs); });
  document.body.appendChild(inp);
  inp.click();
}

/** The Plugins window (FR-SC-074): what is installed, on/off, remove (with Undo), install. */
export function openPlugins() {
  const dlg = dialog("plg-dlg", esc(t("Plugins")),
    `<div class="plg-body"><p class="muted">${esc(t("Plugins add commands to the Macros tab of the command bar. They run in the macro sandbox and change only the open part."))}</p><ul class="plg-list" aria-label="${esc(t("Installed plugins"))}"></ul><p class="plg-undo" role="status" hidden></p></div>`,
    `<div class="row end"><button class="btn" data-a="install">${esc(t("Install plugin…"))}</button><span class="mac-gap"></span><button class="btn" data-a="close">${esc(t("Close"))}</button></div>`);
  const ul = dlg.querySelector<HTMLUListElement>(".plg-list")!;
  const undoLine = dlg.querySelector<HTMLElement>(".plg-undo")!;
  let removedLast: { gone: Installed; i: number } | null = null;
  const render = () => {
    const list = loadPlugins();
    ul.innerHTML = list.length ? list.map((p, i) => {
      const f = p.file;
      return `<li class="plg-item${p.off ? " off" : ""}" data-i="${i}"><div class="plg-top"><b translate="no">${esc(f.name)}</b>`
        + `<span class="muted" translate="no">${esc([f.release && t("release {r}", { r: f.release }), f.author].filter(Boolean).join(" · "))}</span>`
        + `<span class="mac-gap"></span><label class="chk"><input type="checkbox" data-a="toggle"${p.off ? "" : " checked"} /> ${esc(t("On"))}</label>`
        + `<button class="btn small" data-a="remove" aria-label="${esc(t("Remove {name}", { name: f.name }))}">${esc(t("Remove"))}</button></div>`
        + (f.description ? `<p class="plg-desc" translate="no">${esc(f.description)}</p>` : "")
        + `<p class="muted plg-cmdline" translate="no">${esc(f.commands.map(c => c.label).join(" · "))}</p></li>`;
    }).join("") : `<li class="plg-none muted">${esc(t("No plugins installed. Install a .mcadplugin file someone shared, or export a macro as a plugin in the Macros window."))}</li>`;
  };
  const onChange = () => { if (dlg.isConnected) render(); };
  window.addEventListener("mc-plugins", onChange);
  dlg.addEventListener("close", () => window.removeEventListener("mc-plugins", onChange));
  dlg.addEventListener("click", e => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-a]");
    const a = el?.dataset.a, i = +(el?.closest<HTMLElement>("[data-i]")?.dataset.i ?? -1);
    if (a === "close") dlg.close();
    else if (a === "install") pickPlugins();
    else if (a === "remove" && i >= 0) {
      const list = loadPlugins(), gone = list[i];
      if (!gone) return;
      list.splice(i, 1);
      savePlugins(list);
      // focus goes to the row that took its place, else Install
      (ul.querySelector<HTMLElement>(`[data-i="${Math.min(i, list.length - 1)}"] [data-a=remove]`) ?? dlg.querySelector<HTMLElement>("[data-a=install]"))!.focus();
      // Undo stays inside the window: a toast under a modal dialog cannot be reached
      removedLast = { gone, i };
      undoLine.hidden = false;
      undoLine.classList.remove("bad");
      undoLine.innerHTML = `<span>${esc(t("Removed {name}", { name: gone.file.name }))}</span> <button class="btn small" data-a="undo">${esc(t("Undo"))}</button>`;
    } else if (a === "undo" && removedLast) {
      const { gone, i: at } = removedLast;
      removedLast = null;
      const now = loadPlugins();
      if (!now.some(p => p.file.name === gone.file.name)) { now.splice(Math.min(at, now.length), 0, gone); savePlugins(now); }
      undoLine.hidden = true;
      undoLine.textContent = "";
      ul.querySelector<HTMLElement>(`[data-i="${Math.min(at, loadPlugins().length - 1)}"] [data-a=remove]`)?.focus();
    }
  });
  dlg.addEventListener("change", e => {
    const el = e.target as HTMLInputElement;
    const i = +(el.closest<HTMLElement>("[data-i]")?.dataset.i ?? -1);
    if (el.dataset.a !== "toggle" || i < 0) return;
    const list = loadPlugins();
    if (!list[i]) return;
    if (el.checked) delete list[i].off; else list[i].off = true;
    savePlugins(list);
    dlg.querySelector<HTMLElement>(`[data-i="${i}"] [data-a=toggle]`)?.focus();
  });
  render();
  dlg.showModal();
  (dlg.querySelector<HTMLElement>(".plg-item [data-a=toggle]") ?? dlg.querySelector<HTMLElement>("[data-a=install]"))!.focus();
}

/** Asks a command's parameters (FR-SC-073): ✓ runs, ✕ cancels. Null = cancelled. */
export function askParams(plugin: string, c: PluginCommand, start?: Record<string, ParamValue>): Promise<Record<string, ParamValue> | null> {
  const vals = { ...paramDefaults(plugin, c), ...(start ?? {}) };
  const unit = (k: string) => (k === "length" ? "mm" : k === "angle" ? "°" : "");
  const field = (p: NonNullable<PluginCommand["params"]>[number]) => {
    const id = `plg-p-${p.id}`, v = vals[p.id];
    if (p.kind === "check") return `<label class="chk plg-f"><input type="checkbox" id="${id}" data-p="${esc(p.id)}"${v ? " checked" : ""} /> <span translate="no">${esc(p.label)}</span></label>`;
    const ctl = p.kind === "choice"
      ? `<select id="${id}" data-p="${esc(p.id)}">${p.options!.map(o => `<option${o === v ? " selected" : ""} translate="no">${esc(o)}</option>`).join("")}</select>`
      : `<span class="plg-in"><input type="text" inputmode="decimal" id="${id}" data-p="${esc(p.id)}" value="${esc(String(v))}" autocomplete="off" spellcheck="false" aria-describedby="${id}-m" />${unit(p.kind) ? `<span class="muted">${unit(p.kind)}</span>` : ""}</span>`;
    return `<div class="plg-f"><label for="${id}" translate="no">${esc(p.label)}</label>${ctl}<p class="plg-bad" id="${id}-m" data-for="${esc(p.id)}" hidden></p></div>`;
  };
  const dlg = dialog("plg-params", esc(c.label),
    `<form class="plg-body plg-form" novalidate>${c.params!.map(field).join("")}<p class="muted plg-from" translate="no">${esc(t("Plugin {name}", { name: plugin }))}</p></form>`,
    `<div class="row end"><button class="btn" data-a="cancel">${esc(t("Cancel"))}</button><button class="btn primary" data-a="ok">${esc(t("Run {label}", { label: c.label }))}</button></div>`);
  // ✓/✕ in the head like a property panel
  const head = dlg.querySelector(".modal-head")!;
  head.querySelector("[data-a=close]")!.remove();
  head.insertAdjacentHTML("beforeend", `<span class="pm-okc"><button class="pm-ok" data-a="ok" title="${esc(t("Run {label}", { label: c.label }))}" aria-label="${esc(t("Run {label}", { label: c.label }))}">✓</button><button class="pm-cancel" data-a="cancel" title="${esc(t("Cancel"))}" aria-label="${esc(t("Cancel"))}">✕</button></span>`);
  return new Promise(done => {
    let out: Record<string, ParamValue> | null = null;
    const take = () => {
      const got: Record<string, ParamValue> = {};
      let first: HTMLElement | null = null;
      for (const p of c.params!) {
        const el = dlg.querySelector<HTMLInputElement | HTMLSelectElement>(`[data-p="${CSS.escape(p.id)}"]`)!;
        const msg = dlg.querySelector<HTMLElement>(`.plg-bad[data-for="${CSS.escape(p.id)}"]`);
        try {
          got[p.id] = paramValue(p, el instanceof HTMLInputElement && el.type === "checkbox" ? el.checked : el.value);
          el.removeAttribute("aria-invalid");
          if (msg) { msg.hidden = true; msg.textContent = ""; }
        } catch (e) {
          el.setAttribute("aria-invalid", "true");
          if (msg) { msg.hidden = false; msg.textContent = errText(e); }
          first ??= el;
        }
      }
      if (first) { first.focus(); return; }
      out = got;
      dlg.close();
    };
    dlg.addEventListener("click", e => {
      const a = (e.target as HTMLElement).closest<HTMLElement>("[data-a]")?.dataset.a;
      if (a === "ok") take();
      else if (a === "cancel") dlg.close();
    });
    dlg.addEventListener("submit", e => { e.preventDefault(); take(); });
    dlg.addEventListener("keydown", e => { if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") { e.preventDefault(); take(); } });
    dlg.addEventListener("close", () => done(out));
    dlg.showModal();
    dlg.querySelector<HTMLElement>("[data-p]")?.focus();
  });
}

/** Runs a command of an installed plugin from the Macros tab (FR-SC-072, FR-SC-073). */
export async function runPluginCommand(host: MacroHost, plugin: string, cmd: string) {
  const p: Installed | undefined = loadPlugins().find(x => x.file.name === plugin && !x.off);
  const c = p?.file.commands.find(x => x.id === cmd);
  if (!p || !c) { toast(t("That plugin command is no longer installed"), "warn"); return; }
  const block = host.blocked();
  if (block) { toast(t(block), "warn"); return; }
  let params: Record<string, ParamValue> | undefined;
  if (c.params?.length) {
    const got = await askParams(p.file.name, c);
    if (!got) return;
    rememberParams(p.file.name, c.id, got);
    params = got;
  }
  pluginState.runs++;
  pluginState.lastParams = params ?? null;
  // A feature command (SC11) adds a custom feature that runs its script again when things change.
  if (c.feature && host.addCustom) { await host.addCustom(p.file, c, params ?? {}); return; }
  await runQuick(host, { name: c.label, code: c.script }, params);
}

export { isPluginFile };
