// Material library dialog (FR-MAT-001): categories on the left, a searchable list, the picked
// material's properties on the right. Resolves with the chosen material (null = no material) or
// undefined when cancelled. The user's own materials are kept in this browser (materials.ts).
import { tApp } from "./desktop";
import { t } from "./i18n";
import { confirmModal, toast, trapFocus } from "./ui";
import { CATEGORIES, MAT_NUMS, MINE, MINE_NAME, SOURCES, addLibrary, allMaterials, importLibrary, libraryFile, libraryName, libraryNameProblem, libraryOf, removeFromLibrary, removeLibrary, renameLibrary, resolveRef, saveToLibrary, searchMaterials, userLibraries, type MatNum, type MatRef, type Material } from "./tools/materials";
import { download } from "./tools/exporters";

export interface PickOptions {
  current?: MatRef | null;
  /** Offer "No material". */
  allowNone?: boolean;
  /** Offer to take the material's colour too. */
  colour?: boolean;
}
export interface Picked { material: Material | null; colour: boolean }

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const COLOUR_KEY = "mc:matColour";
const STORE_FAIL = "The library could not be stored. Free some browser storage and try again.";

/** Property rows: key, label, unit. */
export const MAT_PROPS: [MatNum, string, string][] = [
  ["E", "Elastic modulus", "GPa"],
  ["nu", "Poisson's ratio", ""],
  ["sy", "Yield strength", "MPa"],
  ["su", "Tensile strength", "MPa"],
  ["k", "Thermal conductivity", "W/(m·K)"],
  ["cp", "Specific heat", "J/(kg·K)"],
  ["alpha", "Thermal expansion", "10⁻⁶/K"],
  ["emis", "Surface emissivity", ""],
  ["sz", "Layer bond strength", "MPa"],
];

const num = (v: number) => String(+v.toPrecision(5));

/** Name as shown: translated, never scanned again by the DOM translator. */
export function materialLabel(m: { name: string }) { return t(m.name); }

export function pickMaterial(o: PickOptions = {}): Promise<Picked | undefined> {
  document.getElementById("mat-dlg")?.remove();
  const dlg = document.createElement("dialog");
  dlg.id = "mat-dlg";
  dlg.className = "modal wide";
  dlg.setAttribute("aria-labelledby", "mat-title");
  let colour = true;
  try { colour = localStorage.getItem(COLOUR_KEY) !== "0"; } catch { /* private mode */ }
  dlg.innerHTML = `<div class="modal-head"><h3 id="mat-title">${esc(t("Material"))}</h3><button class="btn small" data-a="cancel" aria-label="${esc(t("Close"))}">✕</button></div>`
    + `<input type="search" id="mat-q" autocomplete="off" spellcheck="false" placeholder="${esc(t("Search by name, grade or standard"))}" aria-label="${esc(t("Search materials"))}" />`
    + `<div class="mat-grid"><div class="mat-cats"></div>`
    + `<div class="mat-mid"><div class="mat-libbar" hidden></div><ul class="mat-list" role="listbox" tabindex="0" aria-label="${esc(t("Materials"))}"></ul></div>`
    + `<section class="mat-props" aria-live="polite"></section></div>`
    + `<div class="row end mat-foot">${o.colour ? `<label class="chk"><input type="checkbox" data-a="colour"${colour ? " checked" : ""} /> ${esc(t("Use the material's colour"))}</label>` : ""}<span class="mat-gap"></span>`
    + `<button class="btn" data-a="new">${esc(t("New material…"))}</button>`
    + `<button class="btn" data-a="import" title="${esc(t("Add a materials library from a file; a file that names a library you do not have becomes a new library"))}">${esc(t("Import…"))}</button>`
    + `<button class="btn" data-a="export" title="${esc(t("Save the shown library (or My materials) to a file, to share it or use it on another computer"))}">${esc(t("Export…"))}</button>`
    + `<input type="file" accept=".json,application/json" data-a="file" hidden />`
    + (o.allowNone ? `<button class="btn" data-a="none">${esc(t("No material"))}</button>` : "")
    + `<button class="btn" data-a="cancel">${esc(t("Cancel"))}</button><button class="btn primary" data-a="ok">${esc(t("Apply"))}</button></div>`;
  document.body.appendChild(dlg);
  trapFocus(dlg, () => dlg.open);
  const q = dlg.querySelector<HTMLInputElement>("#mat-q")!, cats = dlg.querySelector<HTMLElement>(".mat-cats")!;
  const list = dlg.querySelector<HTMLElement>(".mat-list")!, props = dlg.querySelector<HTMLElement>(".mat-props")!;
  const okBtn = dlg.querySelector<HTMLButtonElement>("[data-a=ok]")!;
  const bar = dlg.querySelector<HTMLElement>(".mat-libbar")!;

  let all = allMaterials();
  // A document's material that is in no library (another computer's custom one) is still listed.
  const cur = o.current ? resolveRef(o.current) : null;
  const known = () => !!cur && all.some(m => m.name === cur.name && m.density === cur.density);
  /** "all", a built-in category, "custom" (My materials) or "lib:<id>" (a named library). */
  let cat = "all";
  let shown: Material[] = [];
  let sel: Material | null = cur;
  /** The custom material being typed in, or null. */
  let form: Partial<Material> & { old?: string; oldLib?: string } | null = null;
  /** The library being named (new: no id), or null. */
  let libForm: { id?: string; name: string } | null = null;
  let libs = userLibraries();

  const libKey = (id: string) => (id === MINE ? "custom" : `lib:${id}`);
  /** The library a filter shows, or undefined. */
  const libOfCat = (c: string) => (c === "custom" ? MINE : c.startsWith("lib:") ? c.slice(4) : undefined);
  /** The library new materials and imports go to: the one shown, else My materials. */
  const target = () => (libOfCat(cat) && libs.some(l => l.id === libOfCat(cat)) ? libOfCat(cat)! : MINE);
  const same = (a: Material | null | undefined, b: Material | null | undefined) => !!a && !!b && a.name === b.name && (a.cat === "custom" ? a.lib ?? MINE : "") === (b.cat === "custom" ? b.lib ?? MINE : "");
  const inCat = (m: Material, c: string) => c === "all" || (c === "custom" ? m.cat === "custom" && !m.lib : c.startsWith("lib:") ? m.lib === c.slice(4) : m.cat === c);
  const pool = () => (cur && !known() ? [...all, { ...cur, cat: "custom" as const }] : all);
  const refresh = () => { all = allMaterials(); libs = userLibraries(); };
  const renderCats = () => {
    const found = searchMaterials(pool(), q.value, t);
    const n = (c: string) => found.filter(m => inCat(m, c)).length;
    const tab = (id: string, label: string, keep = false) =>
      `<button type="button" role="tab" class="mat-cat${cat === id ? " on" : ""}" data-cat="${esc(id)}" aria-selected="${cat === id}"${n(id) || keep ? "" : ` disabled title="${esc(t("No materials here yet"))}"`}><span class="mat-cn"${keep && id !== "custom" ? ' translate="no"' : ""}>${esc(label)}</span> <span class="muted">${n(id)}</span></button>`;
    // A library stays clickable when empty: it is where new materials go.
    cats.innerHTML = `<div class="mat-tabs" role="tablist" aria-orientation="vertical" aria-label="${esc(t("Categories"))}">`
      + [{ id: "all", name: "All materials" }, ...CATEGORIES.filter(c => c.id !== "custom")].map(c => tab(c.id, t(c.name))).join("") + "</div>"
      + `<h4 class="mat-libh" id="mat-libh">${esc(t("My libraries"))}</h4>`
      + `<div class="mat-tabs" role="tablist" aria-orientation="vertical" aria-labelledby="mat-libh">`
      + libs.map(l => tab(libKey(l.id), l.id === MINE ? t(MINE_NAME) : l.name, true)).join("") + "</div>"
      + `<button type="button" class="mat-newlib" data-a="newlib">${esc(t("New library…"))}</button>`;
  };
  /** Name, count and the shown library's own actions, over the list. */
  const renderBar = () => {
    const id = libOfCat(cat), lib = id ? libs.find(l => l.id === id) : undefined;
    bar.hidden = !lib;
    if (!lib) { bar.innerHTML = ""; return; }
    bar.innerHTML = `<span class="mat-libname"${lib.id === MINE ? "" : ' translate="no"'}>${esc(lib.id === MINE ? t(MINE_NAME) : lib.name)}</span><span class="muted">${esc(t("{n} material|{n} materials", { n: lib.materials.length }))}</span><span class="mat-gap"></span>`
      + (lib.id === MINE ? "" : `<button class="btn small" data-a="renlib">${esc(t("Rename…"))}</button><button class="btn small" data-a="dellib">${esc(t("Delete library"))}</button>`);
  };
  const renderList = () => {
    renderBar();
    shown = searchMaterials(pool(), q.value, t).filter(m => inCat(m, cat));
    if (sel && !shown.some(m => same(m, sel))) sel = shown[0] ?? null;
    if (!sel) sel = shown[0] ?? null;
    const lib = libOfCat(cat);
    list.innerHTML = shown.length ? shown.map((m, i) =>
      `<li role="option" id="mat-o${i}" data-i="${i}" aria-selected="${same(m, sel)}"${same(m, sel) ? ' class="on"' : ""}><span class="mat-sw" style="background:${esc(m.color ?? "#9aa0a6")}" aria-hidden="true"></span>`
      + `<span class="mat-n"><b translate="no">${esc(t(m.name))}</b>${m.eq ? `<small class="muted" translate="no">${esc(m.eq)}</small>` : ""}</span><span class="mat-d" translate="no">${num(m.density)}</span></li>`).join("")
      : `<li class="mat-none muted" role="presentation">${esc(t(lib && !q.value ? "No materials in this library yet. Add one with New material… or Import…" : "No material matches the search."))}</li>`;
    const i = sel ? shown.findIndex(m => same(m, sel)) : -1;
    if (i >= 0) { list.setAttribute("aria-activedescendant", `mat-o${i}`); list.querySelector(`#mat-o${i}`)?.scrollIntoView({ block: "nearest" }); }
    else list.removeAttribute("aria-activedescendant");
    okBtn.disabled = !sel || !!form || !!libForm;
  };
  const renderProps = () => {
    if (libForm) { renderLibForm(); return; }
    if (form) { renderForm(); return; }
    const m = sel;
    if (!m) { props.innerHTML = ""; return; }
    const s = m.src ? SOURCES[m.src] : undefined;
    const row = (label: string, v: number | null | undefined, unit: string) => `<tr><th scope="row">${esc(t(label))}</th><td translate="no">${typeof v === "number" ? `${num(v)}${unit ? ` <span class="muted">${unit}</span>` : ""}` : "—"}</td></tr>`;
    props.innerHTML = `<h4 translate="no"><span class="mat-sw" style="background:${esc(m.color ?? "#9aa0a6")}" aria-hidden="true"></span>${esc(t(m.name))}</h4>`
      + (m.eq ? `<p class="muted mat-eq" translate="no">${esc(m.eq)}</p>` : "")
      + `<table class="v-table mat-table"><tbody>${row("Density", m.density, "g/cm³")}${MAT_PROPS.filter(([k]) => (k !== "emis" && k !== "sz") || typeof m[k] === "number").map(([k, l, u]) => row(l, m[k], u)).join("")}</tbody></table>`
      + (s ? `<p class="muted mat-src">${esc(t(s.basis === "min" ? "Strengths are the standard's minimum values." : "Typical values."))} ${esc(t("Source:"))} <span translate="no">${esc(t(s.text))}</span></p>` : "")
      + (m.ref ? `<p class="muted mat-src">${esc(t("Checked against:"))} <a href="https://${esc(m.ref)}" target="_blank" rel="noopener noreferrer" translate="no">${esc(m.ref.split("/")[0].replace(/^www\./, ""))}</a></p>` : m.cat !== "custom" ? `<p class="mat-src mat-unver">${esc(t("Not checked against a public reference yet."))}</p>` : "")
      + `<p class="muted mat-src">${esc(t("For mass and first estimates; use the supplier's certificate for design."))}</p>`
      + (m.cat === "custom" && stored(m) ? `<p class="muted mat-src">${esc(t("Library:"))} <span${m.lib ? ' translate="no"' : ""}>${esc(m.lib ? libs.find(l => l.id === m.lib)?.name ?? "" : t(MINE_NAME))}</span></p>` : "")
      + `<div class="row wrap">${m.cat === "custom"
        ? `<button class="btn small" data-a="edit">${esc(t("Edit"))}</button>${stored(m) ? `<button class="btn small" data-a="copy">${esc(t("Copy to a library…"))}</button><button class="btn small" data-a="del">${esc(t("Delete"))}</button>` : `<button class="btn small" data-a="keep">${esc(t("Add to my materials"))}</button>`}`
        : `<button class="btn small" data-a="copy">${esc(t("Copy to a library…"))}</button>`}</div>`;
  };
  const renderForm = () => {
    const f = form!;
    const inp = (k: string, label: string, v: string | number | null | undefined, unit: string, type = "text") =>
      `<label class="mat-f"><span>${esc(t(label))}</span><input type="${type}" data-f="${k}" value="${esc(v == null ? "" : String(v))}"${type === "text" && k !== "name" && k !== "eq" ? ' inputmode="decimal"' : ""} translate="no" />${unit ? `<span class="muted" translate="no">${unit}</span>` : ""}</label>`;
    const into = f.lib ?? target();
    props.innerHTML = `<h4>${esc(t(f.old ? "Edit material" : "New material"))}</h4>`
      + `<label class="mat-f mat-flib"><span>${esc(t("Library"))}</span><select data-f="lib">${libs.map(l => `<option value="${esc(l.id)}"${l.id === into ? " selected" : ""}>${esc(l.id === MINE ? t(MINE_NAME) : l.name)}</option>`).join("")}</select></label>`
      + inp("name", "Name", f.name, "") + inp("eq", "Other designations", f.eq, "") + inp("density", "Density", f.density, "g/cm³")
      + MAT_PROPS.map(([k, l, u]) => inp(k, l, f[k], u)).join("")
      + inp("color", "Colour", f.color ?? "#9aa0a6", "", "color")
      + `<p class="muted mat-src">${esc(tApp("Only the name and density are needed. Your libraries are kept in this browser; a part keeps its material's values in its file.", "Only the name and density are needed. Your libraries are kept in the app's settings folder; a part keeps its material's values in its file."))}</p>`
      + `<div class="row wrap"><button class="btn small primary" data-a="save">${esc(t("Save"))}</button><button class="btn small" data-a="back">${esc(t("Back"))}</button></div>`;
    props.querySelector<HTMLInputElement>("[data-f=name]")?.focus();
  };
  /** Naming a new library or renaming one, in the right-hand pane like a material. */
  const renderLibForm = () => {
    const f = libForm!;
    props.innerHTML = `<h4>${esc(t(f.id ? "Rename library" : "New library"))}</h4>`
      + `<label class="mat-f mat-flib"><span>${esc(t("Name"))}</span><input type="text" data-f="libname" value="${esc(f.name)}" maxlength="60" translate="no" /></label>`
      + (f.id ? "" : `<p class="muted mat-src">${esc(t("A library groups your materials, for example by supplier or project; export it to share it."))}</p>`)
      + `<div class="row wrap"><button class="btn small primary" data-a="savelib">${esc(t(f.id ? "Rename" : "Create library"))}</button><button class="btn small" data-a="back">${esc(t("Back"))}</button></div>`;
    const el = props.querySelector<HTMLInputElement>("[data-f=libname]")!;
    el.focus(); el.select();
  };
  /** Whether a user material is in one of the libraries (a document's own material may be in none). */
  const stored = (m: Material) => libs.some(l => l.id === (m.lib ?? MINE) && l.materials.some(x => x.name === m.name));
  const fieldError = (k: string, msg: string) => {
    const el = props.querySelector<HTMLInputElement>(`[data-f="${k}"]`)!;
    const p = document.createElement("p");
    p.className = "field-err mat-ferr";
    p.id = `mat-err-${k}`;
    p.setAttribute("role", "alert");
    p.textContent = msg;
    el.closest("label")!.after(p);
    el.setAttribute("aria-invalid", "true");
    el.setAttribute("aria-describedby", p.id);
    el.focus();
  };
  const clearErrors = () => {
    props.querySelectorAll(".mat-ferr").forEach(e => e.remove());
    props.querySelectorAll("[data-f][aria-invalid]").forEach(e => { e.removeAttribute("aria-invalid"); e.removeAttribute("aria-describedby"); });
  };
  const saveLib = () => {
    clearErrors();
    const name = libraryName(props.querySelector<HTMLInputElement>("[data-f=libname]")!.value);
    const why = libraryNameProblem(name, libForm!.id);
    if (why) { fieldError("libname", t(why)); return; }
    let id = libForm!.id;
    if (id) { if (!renameLibrary(id, name)) { fieldError("libname", t(STORE_FAIL)); return; } }
    else { const lib = addLibrary(name); if (!lib) { fieldError("libname", t(STORE_FAIL)); return; } id = lib.id; }
    libForm = null;
    refresh();
    cat = libKey(id);
    sel = null;
    q.value = "";
    render();
    dlg.querySelector<HTMLElement>(`.mat-cat[data-cat="${CSS.escape(cat)}"]`)?.focus();
    toast(t("Library “{name}” saved", { name }));
  };
  const render = () => { renderCats(); renderList(); renderProps(); };
  const select = (m: Material | null) => { sel = m; form = null; libForm = null; renderList(); renderProps(); };
  const move = (d: number) => {
    if (!shown.length) return;
    const i = sel ? shown.findIndex(m => same(m, sel)) : -1;
    select(shown[Math.max(0, Math.min(shown.length - 1, i + d))]);
  };
  const saveForm = () => {
    const get = (k: string) => props.querySelector<HTMLInputElement>(`[data-f="${k}"]`)!.value.trim();
    const n = (k: string) => { const s = get(k).replace(",", "."); return s === "" ? undefined : Number(s); };
    // A wrong value is said under its own field, which takes the focus (not in a toast that hides the field's name).
    clearErrors();
    const bad = fieldError;
    const m: Material = { name: get("name"), density: n("density") ?? NaN, cat: "custom", eq: get("eq") || undefined, color: get("color") };
    if (!m.name) { bad("name", t("Give the material a name.")); return; }
    if (!(m.density > 0) || !isFinite(m.density)) { bad("density", t("Density must be a number greater than 0 g/cm³.")); return; }
    for (const k of MAT_NUMS) {
      const v = n(k);
      if (v === undefined) continue;
      if (!isFinite(v) || (k !== "alpha" && v < 0) || (k === "nu" && v > 0.5) || (k === "emis" && !(v > 0 && v <= 1)) || (k === "sz" && !(v > 0))) { bad(k, t("Check the value of {p}.", { p: t(MAT_PROPS.find(p => p[0] === k)![1]) })); return; }
      m[k] = v;
    }
    const lib = get("lib") || MINE;
    if (!saveToLibrary(lib, m)) { bad("name", t("A library material already has this name. Choose another name.")); return; }
    if (form?.old && (form.old !== m.name || (form.oldLib ?? MINE) !== lib)) removeFromLibrary(form.oldLib ?? MINE, form.old);
    refresh();
    form = null;
    cat = libKey(lib);
    sel = all.find(x => x.cat === "custom" && x.name === m.name && (x.lib ?? MINE) === lib) ?? null;
    render();
  };

  return new Promise(resolve => {
    const opener = document.activeElement as HTMLElement | null;
    let result: Picked | undefined;
    const done = (r: Picked | undefined) => { result = r; dlg.close(); };
    const apply = () => { if (sel && !form) done({ material: sel, colour: !!o.colour && colour }); };
    dlg.addEventListener("close", () => { dlg.remove(); opener?.focus?.(); resolve(result); });
    q.addEventListener("input", () => { form = null; libForm = null; if (cat !== "all" && !libOfCat(cat) && !searchMaterials(pool(), q.value, t).some(m => inCat(m, cat))) cat = "all"; render(); });
    q.addEventListener("keydown", e => {
      if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
      else if (e.key === "Enter") { e.preventDefault(); apply(); }
    });
    list.addEventListener("keydown", e => {
      const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : e.key === "PageDown" ? 8 : e.key === "PageUp" ? -8 : e.key === "Home" ? -1e6 : e.key === "End" ? 1e6 : 0;
      if (step) { e.preventDefault(); move(step); }
      else if (e.key === "Enter") { e.preventDefault(); apply(); }
    });
    list.addEventListener("click", e => {
      const li = (e.target as HTMLElement).closest<HTMLElement>("li[data-i]");
      if (li) select(shown[+li.dataset.i!]);
    });
    list.addEventListener("dblclick", e => { if ((e.target as HTMLElement).closest("li[data-i]")) apply(); });
    cats.addEventListener("click", e => {
      const b = (e.target as HTMLElement).closest<HTMLElement>("[data-cat]");
      if (!b) return;
      cat = b.dataset.cat!;
      form = null;
      libForm = null;
      render();
      dlg.querySelector<HTMLElement>(`.mat-cat[data-cat="${cat}"]`)?.focus();
    });
    cats.addEventListener("keydown", e => {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const bs = [...cats.querySelectorAll<HTMLButtonElement>(".mat-cat:not([disabled])")], i = bs.indexOf(document.activeElement as HTMLButtonElement);
      if (i < 0) return;
      e.preventDefault();
      bs[(i + (e.key === "ArrowDown" ? 1 : -1) + bs.length) % bs.length].focus();
    });
    const importText = (text: string) => {
      let r;
      try { r = importLibrary(text, target()); }
      catch (e) { toast(t((e as Error).message === "NOT_STORED" ? STORE_FAIL : "This file holds no materials. Choose a materials library file."), true); return; }
      refresh();
      cat = libKey(r.lib.id);
      if (r.added.length + r.replaced.length) sel = all.find(m => m.cat === "custom" && (m.lib ?? MINE) === r.lib.id && m.name === (r.added[0] ?? r.replaced[0])) ?? sel;
      form = null; libForm = null;
      render();
      const into = r.lib.id === MINE ? t(MINE_NAME) : r.lib.name;
      const parts = [t(r.made ? "New library “{lib}”: {n} material added|New library “{lib}”: {n} materials added" : "{lib}: {n} material added|{lib}: {n} materials added", { lib: into, n: r.added.length })];
      if (r.replaced.length) parts.push(t("{n} replaced", { n: r.replaced.length }));
      if (r.skipped.length) parts.push(t("{n} skipped: named like a library material", { n: r.skipped.length }));
      if (r.bad) parts.push(t("{n} unusable", { n: r.bad }));
      toast(parts.join(", "), !r.added.length && !r.replaced.length);
    };
    dlg.addEventListener("change", e => {
      const el = e.target as HTMLInputElement;
      if (el.dataset.a === "file") { const f = el.files?.[0]; el.value = ""; if (f) void f.text().then(importText); return; }
      if (el.dataset.a === "colour") { colour = el.checked; try { localStorage.setItem(COLOUR_KEY, colour ? "1" : "0"); } catch { /* private mode */ } }
    });
    props.addEventListener("keydown", e => {
      if (e.key === "Enter" && (e.target as HTMLElement).matches("[data-f=libname]")) { e.preventDefault(); saveLib(); }
    });
    props.addEventListener("input", e => {
      const el = (e.target as HTMLElement).closest<HTMLInputElement>("[data-f][aria-invalid]");
      if (!el) return;
      el.removeAttribute("aria-invalid");
      el.removeAttribute("aria-describedby");
      props.querySelector(`#mat-err-${el.dataset.f}`)?.remove();
    });
    dlg.addEventListener("click", e => {
      const a = (e.target as HTMLElement).closest<HTMLElement>("button[data-a]")?.dataset.a;
      if (!a) return;
      if (a === "cancel") done(undefined);
      else if (a === "ok") apply();
      else if (a === "none") done({ material: null, colour: false });
      else if (a === "new") { libForm = null; form = { color: "#9aa0a6", lib: target() }; renderList(); renderProps(); }
      else if (a === "copy" && sel) { libForm = null; form = { ...sel, cat: "custom", lib: target(), name: sel.cat === "custom" ? sel.name : t("{name} (copy)", { name: t(sel.name) }) }; renderList(); renderProps(); }
      else if (a === "edit" && sel) { libForm = null; form = { ...sel, old: stored(sel) ? sel.name : undefined, oldLib: sel.lib, lib: stored(sel) ? sel.lib ?? MINE : target() }; renderList(); renderProps(); }
      else if (a === "keep" && sel) { if (saveToLibrary(MINE, sel)) { refresh(); cat = "custom"; sel = all.find(x => x.cat === "custom" && !x.lib && x.name === sel!.name) ?? sel; render(); } else toast(t("A library material already has this name. Choose another name."), true); }
      else if (a === "del" && sel) {
        const m = sel, lib = m.lib ?? MINE, libLabel = lib === MINE ? t(MINE_NAME) : libs.find(l => l.id === lib)?.name ?? "";
        void confirmModal(t("Delete the material “{name}” from {lib}? Parts that use it keep their values.", { name: m.name, lib: libLabel }), t("Delete")).then(yes => {
          if (!yes) return;
          removeFromLibrary(lib, m.name);
          refresh();
          sel = null;
          render();
          q.focus();
        });
      }
      else if (a === "newlib") { form = null; libForm = { name: "" }; renderList(); renderProps(); }
      else if (a === "renlib") { const id = libOfCat(cat); const lib = id && libs.find(l => l.id === id); if (lib && id !== MINE) { form = null; libForm = { id, name: lib.name }; renderList(); renderProps(); } }
      else if (a === "savelib") saveLib();
      else if (a === "dellib") {
        const id = libOfCat(cat), lib = id ? libs.find(l => l.id === id) : undefined;
        if (!lib || lib.id === MINE) return;
        void confirmModal(t("Delete the library “{name}” and its {n} material? Parts that use it keep its values. Export it first to keep a copy.|Delete the library “{name}” and its {n} materials? Parts that use them keep their values. Export it first to keep a copy.", { name: lib.name, n: lib.materials.length }), t("Delete library")).then(yes => {
          if (!yes) return;
          removeLibrary(lib.id);
          refresh();
          cat = "custom"; sel = null; libForm = null;
          render();
          dlg.querySelector<HTMLElement>('.mat-cat[data-cat="custom"]')?.focus();
          toast(t("Library “{name}” deleted", { name: lib.name }));
        });
      }
      else if (a === "export") {
        const lib = libraryOf(target())!;
        if (!lib.materials.length) { toast(t("{lib} is empty: there is nothing to export yet.", { lib: lib.id === MINE ? t(MINE_NAME) : lib.name })); return; }
        const name = lib.id === MINE ? "my-materials" : lib.name.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "") || "materials";
        download(new Blob([libraryFile({ ...lib, name: lib.id === MINE ? MINE_NAME : lib.name })], { type: "application/json" }), `${name}.json`);
      }
      else if (a === "import") dlg.querySelector<HTMLInputElement>("input[data-a=file]")!.click();
      else if (a === "save") saveForm();
      else if (a === "back") { form = null; libForm = null; renderList(); renderProps(); }
    });
    render();
    dlg.showModal();
    q.focus();
  });
}
