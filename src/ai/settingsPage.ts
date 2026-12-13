// Settings ▸ Assistant (FR-AI-001..004): provider, address, key, the two models and Test connection.
// The page is drawn with the rest of Settings; keys are written (encrypted) only on OK.
import { t } from "../i18n";
import { PROVIDERS, providerInfo, loadConfig, saveConfig, settingsOf, hasKey, type ProviderId, type ProviderSettings } from "./config";

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

type Row = (label: string, help: string, control: (id: string) => string) => string;
type Group = (title: string, body: string) => string;

/** The page body, made with the Settings dialog's own row and group helpers. */
export function assistantPage(row: Row, group: Group): string {
  const c = loadConfig(), cur = c.provider || "openrouter";
  const opts = PROVIDERS.map(p => `<option value="${p.id}"${p.id === cur ? " selected" : ""}>${esc(t(p.label))}</option>`).join("");
  return group("Model provider",
    row("Provider", "Any service with an OpenAI-compatible, Anthropic or Gemini interface, or a model on this computer.", id => `<select id="${id}" data-ai="provider">${opts}</select>`)
    + row("Address", "Where requests go. Filled in for known providers.", id => `<input id="${id}" type="url" data-ai="base" spellcheck="false" translate="no" autocomplete="off" />`)
    + row("Key", "Kept encrypted in this browser and sent only to the address above. Leave empty to keep the stored key.", id => `<input id="${id}" type="password" data-ai="key" spellcheck="false" autocomplete="off" />`
      + `<button type="button" class="btn" data-ai="show" aria-pressed="false">${esc(t("Show"))}</button><button type="button" class="btn" data-ai="clearkey">${esc(t("Forget key"))}</button>`)
    + `<p class="set-help set-gnote" data-v="aikey" aria-live="polite"></p>`
    + `<p class="set-help set-gnote" data-v="ailocal" hidden>${esc(t("A browser page may call a local server only when the server allows it: start Ollama with OLLAMA_ORIGINS set to this site's address, or turn on CORS in LM Studio."))}</p>`)
    + group("Models",
      row("Fast model", "Small edits and short questions.", id => `<input id="${id}" data-ai="fast" list="ai-models" spellcheck="false" translate="no" autocomplete="off" />`)
      + row("Reasoning model", "New parts and larger changes.", id => `<input id="${id}" data-ai="reasoning" list="ai-models" spellcheck="false" translate="no" autocomplete="off" />`)
      + `<datalist id="ai-models"></datalist>`
      + `<div class="set-row"><span class="set-l"><span class="set-t">${esc(t("Connection"))}</span><span class="set-help" data-v="aitest" role="status"></span></span><span class="set-c"><button type="button" class="btn" data-ai="test">${esc(t("Test connection"))}</button></span></div>`)
    + group("Privacy",
      row("Send a picture of the view", "Off: only names, sizes, variables and picks go to the provider. The picture switch above the request box does the same.", id => `<input id="${id}" type="checkbox" data-ai="picture"${c.picture ? " checked" : ""} />`));
}

/** Wires the page; the returned function stores it (called by OK). */
export function bindAssistant(dlg: HTMLElement): () => void {
  const c = loadConfig();
  const edits: Partial<Record<ProviderId, ProviderSettings & { key: string; forget: boolean }>> = {};
  const q = <T extends HTMLElement>(k: string) => dlg.querySelector<T>(`[data-ai="${k}"]`)!;
  const prov = q<HTMLSelectElement>("provider"), base = q<HTMLInputElement>("base"), key = q<HTMLInputElement>("key");
  const fast = q<HTMLInputElement>("fast"), reason = q<HTMLInputElement>("reasoning");
  const keyNote = dlg.querySelector<HTMLElement>('[data-v="aikey"]')!, test = dlg.querySelector<HTMLElement>('[data-v="aitest"]')!;
  let id = prov.value as ProviderId;
  const editOf = (p: ProviderId) => (edits[p] ??= { ...settingsOf(c, p), key: "", forget: false });
  const keep = () => { const e = editOf(id); e.base = base.value.trim(); e.key = key.value; e.fast = fast.value.trim(); e.reasoning = reason.value.trim(); };
  const fill = () => {
    const e = editOf(id), info = providerInfo(id);
    base.value = e.base; base.placeholder = info.base || "https://…/v1";
    key.value = e.key; fast.value = e.fast; reason.value = e.reasoning;
    const stored = hasKey(id) && !e.forget;
    keyNote.textContent = stored ? t("A key is stored for this provider.") : info.needsKey ? t("No key stored yet.") : t("A key is optional here.");
    q<HTMLButtonElement>("clearkey").disabled = !stored;
    dlg.querySelector<HTMLElement>('[data-v="ailocal"]')!.hidden = id !== "local";
    test.textContent = "";
    dlg.querySelector("#ai-models")!.innerHTML = "";
  };
  fill();
  prov.addEventListener("change", () => { keep(); id = prov.value as ProviderId; fill(); });
  q("show").addEventListener("click", e => {
    const on = key.type === "password";
    key.type = on ? "text" : "password";
    (e.currentTarget as HTMLElement).setAttribute("aria-pressed", String(on));
  });
  q("clearkey").addEventListener("click", () => { editOf(id).forget = true; key.value = ""; editOf(id).key = ""; fill(); keyNote.textContent = t("The key goes when you press OK."); key.focus(); });
  q<HTMLButtonElement>("test").addEventListener("click", async e => {
    const b = e.currentTarget as HTMLButtonElement;
    keep();
    const ed = editOf(id), info = providerInfo(id);
    if (!ed.base) { test.textContent = t("Type the address first."); base.focus(); return; }
    b.disabled = true;
    test.textContent = t("Connecting…");
    try {
      const [{ listModels }, { getKey }] = await Promise.all([import("./providers"), import("./keys")]);
      const k = ed.key || (ed.forget ? "" : await getKey(id));
      if (info.needsKey && !k) { test.textContent = t("Type your key first."); key.focus(); return; }
      const ids = await listModels({ dialect: info.dialect, base: ed.base.replace(/\/+$/, ""), key: k });
      dlg.querySelector("#ai-models")!.innerHTML = ids.slice(0, 400).map(m => `<option value="${esc(m)}"></option>`).join("");
      test.textContent = ids.length ? t("Connected: {n} models offered. Pick them in the model fields.", { n: ids.length }) : t("Connected, but the provider lists no models: type their names.");
    } catch (err) {
      test.textContent = t((err as Error).message, (err as { params?: Record<string, string | number> }).params);
    } finally { b.disabled = false; }
  });
  return () => {
    keep();
    const out = loadConfig();
    out.provider = id;
    if (q<HTMLInputElement>("picture").checked) out.picture = true; else delete out.picture;
    for (const [p, e] of Object.entries(edits) as [ProviderId, ProviderSettings & { key: string; forget: boolean }][]) {
      const info = providerInfo(p);
      out.providers[p] = { base: e.base === info.base ? "" : e.base, fast: e.fast === info.models[0] ? "" : e.fast, reasoning: e.reasoning === info.models[1] ? "" : e.reasoning };
    }
    saveConfig(out);
    const keys = (Object.entries(edits) as [ProviderId, { key: string; forget: boolean }][]).filter(([, e]) => e.key.trim() || e.forget);
    if (keys.length) void import("./keys").then(async m => { for (const [p, e] of keys) await m.setKey(p, e.forget && !e.key.trim() ? "" : e.key.trim()); window.dispatchEvent(new Event("mc-ai-config")); });
  };
}
