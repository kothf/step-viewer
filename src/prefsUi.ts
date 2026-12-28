// Settings (FR-UI-080): one dialog for every lasting choice, as a CAD app's system options. Categories on the
// left, a search over all of them, the page on the right. OK stores, Cancel leaves everything as it was;
// Reset page / Reset all fill the fields with the defaults (OK still stores them). Values live in prefs.ts
// (localStorage) or, for language, theme, tips, units and decimals, behind the host.
import { icon, type IconName } from "./icons";
import { assistantPage, bindAssistant } from "./ai/settingsPage";
import { t } from "./i18n";
import { trapFocus } from "./ui";
import { ANG_STEPS, AUTOSAVE_CHOICES, CACHE_CHOICES, COUNT_STEPS, DEFAULT_PREFS, DRW_ARROWS, DRW_LINES, DRW_SIZES, DRW_TEXT, LEN_STEPS, MAX_WORKERS, PICK_RADIUS, RESTART_KEYS, threadsFor, loadPrefs, setPrefs, settingMatches, type PrefKey, type Prefs } from "./prefs";
import { SNAP_KINDS, parseSnaps } from "./sketch/snaps";
import { RESERVED, assign, comboOf, loadShortcuts, saveShortcuts, type Shortcuts } from "./shortcuts";
import { MINE, MINE_NAME, userLibraries, type MatRef } from "./tools/materials";
import { pickMaterial } from "./materialPicker";
import { fileHostValues, filePrefs, readSettingsFile, restoreStored, settingsFileText, storedPrefs, storedSettings, storeFileRest } from "./settingsFile";
import { userConfig } from "./userConfig";
import { download } from "./tools/exporters";
import { toast } from "./ui";
import { isDesktop, tApp } from "./desktop";
import { CACHE_LIMIT, cacheClear, cacheOn, cacheSize } from "./buildCache";
import { autoHelpers } from "./kernel/pool";
import { loadFormats } from "./drawing/formats";

export interface PrefsHost {
  units(): string;
  decimals(): string;
  setUnits(u: string): void;
  setDecimals(d: string): void;
  lang(): string;
  setLang(l: string): void;
  theme(): string;
  setTheme(th: string): void;
  tips(): boolean;
  setTips(on: boolean): void;
  /** Opens the mouse gesture settings. */
  gestures(): void;
  /** Part and sketch commands a shortcut can run: [id, label in the UI language, English label]. */
  commands?(): [string, string, string][];
}

export type SettingsPage = "general" | "units" | "view" | "mouse" | "keys" | "modelling" | "sketch" | "materials" | "drawings" | "assemblies" | "analysis" | "performance" | "assistant";

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const UNITS = ["mm", "cm", "m", "in", "ft"];
const PAGE_KEY = "mc:settingsPage";

/** Sketch colours as the sketcher draws them (light theme), for the legend. */
const SK_COLOURS: [string, string, string][] = [
  ["#1d4ed8", "Under defined", "Can still move: add relations or dimensions."],
  ["#111827", "Fully defined", "Fixed by relations and dimensions."],
  ["#d32f2f", "Over defined or conflicting", "A relation or dimension fights the others; the sketch assistant suggests fixes."],
  ["#7c8594", "Construction", "Helps place other geometry; not part of profiles."],
  ["#f08c00", "Selected", "In the selection."],
  ["#2f9e44", "Preview", "What the click will add."],
  ["#8f6a00", "Dangling", "Its model edge is gone; drag the glyph onto another edge."],
];

/** Host values that are not in prefs.ts, with their defaults for Reset. */
type HostKey = "lang" | "theme" | "tips" | "units" | "decimals";
const HOST_DEFAULTS: Record<HostKey, string> = { lang: "en", theme: "light", tips: "1", units: "mm", decimals: "" };

const PAGES: [SettingsPage, string, IconName][] = [
  ["general", "General", "settings"],
  ["units", "Units", "units"],
  ["view", "View and selection", "show"],
  ["mouse", "Mouse", "mouse"],
  ["keys", "Keyboard", "keyboard"],
  ["modelling", "Modelling", "extrude"],
  ["sketch", "Sketch", "sketch"],
  ["materials", "Materials", "material"],
  ["drawings", "Drawings", "drawing"],
  ["assemblies", "Assemblies", "assembly"],
  ["analysis", "Analysis", "results"],
  ["assistant", "Assistant", "ai"],
  ["performance", "Performance", "gauge"],
];

/** A size in MB as shown: "500 MB", "2 GB". */
const mbText = (mb: number) => mb >= 1024 ? t("{n} GB", { n: +(mb / 1024).toFixed(1) }) : mb >= 1 ? t("{n} MB", { n: Math.round(mb) }) : t("{n} KB", { n: Math.max(1, Math.round(mb * 1024)) });

/** Puts back what the last Import settings… changed (this session), or null. */
let undoImport: (() => void) | null = null;

export function openPrefs(host: PrefsHost, page?: SettingsPage) {
  document.getElementById("prefs-dlg")?.remove();
  const p = loadPrefs();
  let start = page;
  if (!start) { try { start = (localStorage.getItem(PAGE_KEY) as SettingsPage | null) ?? undefined; } catch { /* private mode */ } }
  if (!start || !PAGES.some(([id]) => id === start)) start = "general";
  const dlg = document.createElement("dialog");
  dlg.id = "prefs-dlg";
  dlg.className = "modal settings";
  dlg.setAttribute("aria-labelledby", "prefs-title");
  let uid = 0;
  // Every row carries its English and shown texts in data-find, so a search works in either language.
  const find = (...en: string[]) => esc(en.filter(Boolean).flatMap(s => [s, t(s)]).join(" "));
  const help = (h: string) => h ? `<span class="set-help">${esc(t(h))}</span>` : "";
  const chk = (k: PrefKey | HostKey, label: string, h = "", on = !!p[k as PrefKey]) => {
    const attr = k in DEFAULT_PREFS ? `data-p="${k}"` : `data-h="${k}"`;
    return `<label class="set-row set-chk" data-find="${find(label, h)}"><input type="checkbox" ${attr}${on ? " checked" : ""} /><span class="set-l"><span class="set-t">${esc(t(label))}</span>${help(h)}</span></label>`;
  };
  const row = (label: string, h: string, control: (id: string) => string) => {
    const id = `set-f${++uid}`;
    return `<div class="set-row" data-find="${find(label, h)}"><span class="set-l"><label class="set-t" for="${id}">${esc(t(label))}</label>${help(h)}</span><span class="set-c">${control(id)}</span></div>`;
  };
  const opt = (v: string, label: string, cur: string, raw = false) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(raw ? label : t(label))}</option>`;
  const sel = (attr: string, opts: string) => (id: string) => `<select id="${id}" ${attr}>${opts}</select>`;
  const num = (k: PrefKey, unit: string, min: string, placeholder = "", max = "") => (id: string) =>
    `<input id="${id}" type="number" min="${min}"${max ? ` max="${max}"` : ""} step="${max ? "1" : "any"}" data-p="${k}" value="${p[k] || ""}"${placeholder ? ` placeholder="${esc(t(placeholder))}"` : ""} /> <span class="muted">${esc(t(unit))}</span>`;
  // A step: the usual ones in a list, and Other… for a typed one. The number field holds the value either way.
  const steps = (k: "lenStep" | "angStep" | "countStep", label: string, h: string, list: number[], unit: string, min: string) => row(label, h, id => {
    const other = !list.includes(p[k]);
    return `<select id="${id}" data-step="${k}">${list.map(v => opt(String(v), String(v), String(p[k]), true)).join("")}<option value=""${other ? " selected" : ""}>${esc(t("Other…"))}</option></select>`
      + `<input type="number" min="${min}" step="${k === "countStep" ? "1" : "any"}" data-p="${k}" value="${p[k]}" aria-label="${esc(t(label))}"${other ? "" : " hidden"} />${unit ? ` <span class="muted">${esc(t(unit))}</span>` : ""}`;
  });
  const group = (title: string, body: string) => `<section class="set-group"><h4 class="set-gh">${esc(t(title))}</h4>${body}</section>`;
  const autosave = AUTOSAVE_CHOICES.map(s => `<option value="${s}"${s === p.autosave ? " selected" : ""}>${esc(s === 0 ? t("Off") : s === 1 ? t("After each change") : s < 60 ? t("{n} s", { n: s }) : t("{n} min", { n: s / 60 }))}</option>`).join("");
  const snapsOn = parseSnaps(p.snaps);
  const keys: Shortcuts = { ...loadShortcuts() };
  const cmds = host.commands?.() ?? [];
  const cores = navigator.hardwareConcurrency || 1;
  const counts = (cur: number, auto: number, from: number, to: number, off = "") =>
    opt(String(auto < 0 ? -1 : 0), t("Automatic ({n})", { n: Math.abs(auto) || 1 }), String(cur), true)
    + (off ? opt("0", off, String(cur)) : "")
    + Array.from({ length: to - from + 1 }, (_, i) => opt(String(from + i), String(from + i), String(cur), true)).join("");

  const body: Record<SettingsPage, string> = {
    general: group("Interface",
      row("Language", "", sel(`data-h="lang"`, opt("en", "English", host.lang(), true) + opt("ru", "Русский", host.lang(), true)))
      + row("Theme", "", sel(`data-h="theme"`, opt("light", "Light", host.theme()) + opt("dark", "Dark", host.theme())))
      + chk("tips", "Show tips", "Short tips the first time you open a model or board, measure or add a section.", host.tips()))
      + group("Recovery",
        row("Autosave", "Unsaved work is kept in the browser, so it comes back after a crash.", sel(`data-p="autosave"`, autosave)))
      + group("Settings file",
        `<div class="set-row" data-find="${find("Settings file", "Export settings…", "Import settings…", "Move your settings and material libraries to another browser or computer.")}"><span class="set-l"><span class="set-t">${esc(t("Move to another computer"))}</span>${help("Move your settings and material libraries to another browser or computer.")}</span>`
        + `<span class="set-c"><button type="button" class="btn" data-a="setexport">${esc(t("Export settings…"))}</button><button type="button" class="btn" data-a="setimport">${esc(t("Import settings…"))}</button><button type="button" class="btn" data-a="setundo"${undoImport ? "" : " hidden"}>${esc(t("Undo import"))}</button><input type="file" accept=".json,application/json" data-a="setfile" hidden /></span></div>`
        + `<p class="set-err" data-v="seterr" role="alert" hidden></p>`),
    units: group("Units",
      row("Length unit", "Lengths in measurements, panels and new parts. A part keeps its own unit; the status bar changes it too.", sel(`data-h="units"`, UNITS.map(u => opt(u, u, host.units(), true)).join("")))
      + row("Decimals", "Digits after the point in shown values; Auto picks them by size.", sel(`data-h="decimals"`, opt("", "Auto", host.decimals()) + [0, 1, 2, 3, 4, 5, 6].map(d => opt(String(d), String(d), host.decimals(), true)).join(""))))
      + group("Number fields",
        steps("lenStep", "Length step", "How much the arrows of a number field, the ↑/↓ keys and the mouse wheel change a length. Shift: ×10, Alt: ×0.1.", LEN_STEPS, "shown unit", "0.000001")
        + steps("angStep", "Angle step", "The same for angles, in degrees.", ANG_STEPS, "°", "0.000001")
        + steps("countStep", "Count step", "The same for whole numbers, such as instances. Other values, such as forces, go by a tenth of their size.", COUNT_STEPS, "", "1")
        + row("Mouse wheel", "Over a number field. Elsewhere the wheel scrolls the panel.", sel(`data-p="wheelStep"`, opt("active", "Changes the field being edited", p.wheelStep) + opt("hover", "Changes the field under the pointer", p.wheelStep) + opt("off", "Does not change numbers", p.wheelStep)))),
    view: group("Image quality",
      row("Parts", "How finely parts you model are drawn on screen. Coarse rebuilds faster; it does not change the exact geometry.", sel(`data-p="quality"`, opt("coarse", "Coarse", p.quality) + opt("normal", "Normal", p.quality) + opt("fine", "Fine", p.quality)))
      + row("Opened files", "Mesh of STEP, IGES and BREP files when they are opened. Fine is smoother and slower; measurements use the exact geometry either way.", sel(`data-p="importQuality"`, opt("draft", "Draft mesh", p.importQuality) + opt("normal", "Normal mesh", p.importQuality) + opt("fine", "Fine mesh", p.importQuality))))
      + group("Display",
        row("Projection", "How depth is shown. The P and O keys and the bar above the model switch it too.", sel(`data-p="projection"`, opt("orthographic", "Orthographic", p.projection) + opt("perspective", "Perspective", p.projection)))
        + chk("tangentEdges", "Show tangent edges", "Lines where faces meet smoothly, such as the edges of fillets.")
        + chk("autoColors", "Colour parts by material", "Parts without a colour take their material's; those with no material get soft tones, so the parts of an assembly tell apart. Files and exports are not changed.")
        + chk("groundShadow", "Ground shadow", "A light shadow under the model in the shaded styles.")
        + chk("navCube", "Show the view cube", "The cube in the top right corner; click a face, edge or corner to look from there.")
        + chk("animateView", "Smooth camera moves", "The camera glides to its new place. Off, it jumps at once; with reduced motion turned on in the system it always jumps."))
      + group("Selection",
        chk("lasso", "Select with a lasso", "Dragging from empty space draws a free shape instead of a box. The More menu above the model switches it too.")
        + row("Pick distance", "How close the pointer must come to a point or an edge to snap to it.", num("pickRadius", "px", String(PICK_RADIUS[0]), "", String(PICK_RADIUS[1])))),
    mouse: group("Buttons and wheel",
      `<ul class="set-note">${["Left drag: rotate the view (in a sketch: draw or select).", "Right drag: pan, or a mouse gesture when gestures are on.", "Wheel: zoom about the pointer."].map(s => `<li>${esc(t(s))}</li>`).join("")}</ul>`
      + row("Middle drag", "With Ctrl it pans and with Shift it zooms. In a sketch it always rotates, since the left button draws.", sel(`data-p="middle"`, opt("pan", "Pan", p.middle) + opt("rotate", "Rotate (CAD app style)", p.middle)))
      + row("Wheel zoom", "", sel(`data-p="wheel"`, opt("normal", "Away from you zooms in", p.wheel) + opt("reverse", "Away from you zooms out", p.wheel))))
      + group("Mouse gestures",
        `<div class="set-row" data-find="${find("Mouse gestures", "Right-drag in a part or a sketch runs a command")}"><span class="set-l"><span class="set-t">${esc(t("Mouse gestures"))}</span>${help("Right-drag in a part or a sketch runs a command")}</span><span class="set-c"><button type="button" class="btn" data-a="gestures">${esc(t("Set up…"))}</button></span></div>`),
    keys: `<p class="set-help set-gnote">${esc(t("Click a box and press the keys for that command; Backspace clears it. Save, undo, copy, Esc and the other fixed keys stay as they are."))}</p>`
      + group("Part and sketch commands", cmds.map(([id, label, en]) => {
        const fid = `set-k${++uid}`;
        return `<div class="set-row" data-find="${find(en, "Keyboard")}"><span class="set-l"><label class="set-t" for="${fid}">${esc(label)}</label></span><span class="set-c"><input id="${fid}" class="set-key" readonly data-sc="${esc(id)}" value="${esc(keys[id] ?? "")}" placeholder="${esc(t("None"))}" aria-label="${esc(t("Shortcut for {name}", { name: label }))}" /><button type="button" class="icon" data-scx="${esc(id)}" aria-label="${esc(t("Clear"))}" title="${esc(t("Clear"))}">✕</button></span></div>`;
      }).join("") || `<p class="set-help">${esc(t("Open a part to set its commands' shortcuts."))}</p>`),
    modelling: group("Rebuild",
      row("Preview", "What a feature command shows before ✓. Automatic outlines the copies of a pattern when they take long to build; the panel of a command changes it too.", sel(`data-p="livePreview"`, opt("auto", "Automatic", p.livePreview) + opt("full", "Full", p.livePreview) + opt("quick", "Outlines", p.livePreview) + opt("off", "Off", p.livePreview)))
      + chk("verify", "Verification on rebuild", "Checks the body after every feature and warns when it is not valid. Slower.")),
    sketch: group("When a sketch opens",
      chk("rotateToSketch", "Rotate the view normal to the sketch plane")
      + chk("projectFace", "Project the face's edges", "A new sketch on a model face starts with the face's outline as construction lines that follow the edges, to snap and dimension to."))
      + group("Display",
        chk("showRels", "Show relation glyphs", "Relation glyphs next to the entities; hover one to see what it ties, click to select it.")
        + chk("shade", "Shade closed regions", "Fill closed regions while sketching, so an outline that does not close shows at once."))
      + group("While drawing",
        chk("autoRels", "Automatic relations", "Lines snap horizontal, vertical, perpendicular, parallel or tangent and keep that relation; hold Ctrl to draw without them.")
        + chk("modelSnap", "Snap to model geometry", "Points snap to model vertices, edge midpoints and circle centres, and stay attached to them; Smart Dimension takes model edges.")
        + chk("addDims", "Dimension new lines, rectangles, circles and arcs", "Their sizes become dimensions and the Modify box opens on each; click on to keep the drawn size.")
        + chk("slotDims", "Dimension new slots", "Slots get width and length (or radius) dimensions, and the Modify box opens on them."))
      + group("Snaps",
        `<p class="set-help set-gnote">${esc(t("What the drawing tools snap to. A quick snap (status bar or right-click) uses one kind for the next click."))}</p><div class="set-cols">`
        + SNAP_KINDS.map(([k, label]) => `<label class="set-row set-chk" data-find="${find(label, "Snaps")}"><input type="checkbox" data-sksnap="${k}"${snapsOn.has(k) ? " checked" : ""} /><span class="set-l"><span class="set-t">${esc(t(label))}</span></span></label>`).join("") + `</div>`)
      + group("Grid",
        chk("grid", "Show grid")
        + chk("gridSnap", "Snap to grid", "Points that snap to nothing else go to the nearest grid point; hold Ctrl to place freely.")
        + row("Grid spacing", "Millimetres between grid lines; empty follows the zoom.", num("gridStep", "mm", "0", "Automatic")))
      + `<details class="set-group set-legend" data-find="${find("Sketch colours", ...SK_COLOURS.flatMap(c => [c[1], c[2]]))}"><summary class="set-gh">${esc(t("Sketch colours"))}</summary><ul class="prefs-legend">${SK_COLOURS.map(([c, l, d]) => `<li><span class="prefs-sw" style="background:${c}" aria-hidden="true"></span><b>${esc(t(l))}</b> <span class="muted">${esc(t(d))}</span></li>`).join("")}</ul></details>`,
    drawings: `<p class="set-help set-gnote">${esc(t("What new drawings start with. Drawings you already have keep their own; Use for new drawings, in a drawing's properties, copies its choices here."))}</p>`
      + group("Sheet",
        row("Size", "", sel(`data-p="drwSize"`, DRW_SIZES.map(z => opt(z, z, p.drwSize, true)).join("")))
        + chk("drwPortrait", "Portrait", "Upright; when off, the long side lies level.")
        + row("Format", "The frame and title block. Your own title blocks are made in a drawing.", sel(`data-p="drwFormat"`,
          opt("iso", "ISO 7200", p.drwFormat, true) + opt("ansi", "ANSI Y14.1", p.drwFormat, true) + opt("gost", "GOST 2.104", p.drwFormat)
          + (() => { const lib = loadFormats(); const missing = p.drwFormat.startsWith("user:") && !lib.some(f => `user:${f.id}` === p.drwFormat);
            return lib.length || missing ? `<optgroup label="${esc(t("My formats"))}">${lib.map(f => `<option value="${esc(`user:${f.id}`)}"${`user:${f.id}` === p.drwFormat ? " selected" : ""} translate="no">${esc(f.name)}</option>`).join("")}${missing ? opt(p.drwFormat, "Title block no longer in My formats (ISO is used)", p.drwFormat) : ""}</optgroup>` : ""; })()))
        + row("Projection", "Where projected views go: first angle (ISO, GOST) or third angle (ANSI).", sel(`data-p="drwProjection"`, opt("first", "First angle (ISO)", p.drwProjection) + opt("third", "Third angle (ANSI)", p.drwProjection))))
      + group("Drafting style",
        row("Text height", "", sel(`data-p="drwText"`, DRW_TEXT.map(h => opt(String(h), t("{n} mm", { n: h }), String(p.drwText), true)).join("")))
        + row("Arrowheads", "", sel(`data-p="drwArrow"`, DRW_ARROWS.map(a => opt(a, ({ filled: "Filled", open: "Open arrow", dot: "Dot", tick: "Oblique stroke" } as Record<string, string>)[a], p.drwArrow)).join("")))
        + row("Line group", "Width of the thick lines; thin lines are half of it.", sel(`data-p="drwLines"`, DRW_LINES.map(w => opt(String(w), t("{n} mm", { n: w }), String(p.drwLines), true)).join("")))
        + row("Linear decimals", "Auto shows as many as the value needs.", sel(`data-p="drwLin"`, opt("-1", "Auto", String(p.drwLin)) + [0, 1, 2, 3, 4].map(n => opt(String(n), String(n), String(p.drwLin), true)).join("")))
        + row("Angle decimals", "", sel(`data-p="drwAng"`, opt("-1", "Auto", String(p.drwAng)) + [0, 1, 2, 3, 4].map(n => opt(String(n), String(n), String(p.drwAng), true)).join(""))))
      + group("Title block",
        row("Created by", "Your name in new drawings' title blocks.", id => `<input id="${id}" type="text" maxlength="80" data-p="drwAuthor" value="${esc(p.drwAuthor)}" translate="no" />`)
        + row("Company", "", id => `<input id="${id}" type="text" maxlength="80" data-p="drwCompany" value="${esc(p.drwCompany)}" translate="no" />`)),
    assemblies: group("Moving components",
      chk("asmCollide", "Collision detection", "A dragged component stops where it would touch another. The Move panel switches it too."))
      + group("Large assemblies",
        row("Open lightweight from", "Assemblies with at least this many components open drawn from their saved display meshes; parts are built when a command needs them. 0 = always build every part.", id => `<input id="${id}" type="number" min="0" max="100000" step="1" data-p="asmLightFrom" value="${p.asmLightFrom}" /> <span class="muted">${esc(t("components"))}</span>`))
      + group("Mates",
        chk("asmFillHoles", "Offer matching holes", "Once a part sits in a hole, offers the same part in the other holes of that feature or face."))
      + group("Toolbox",
        chk("toolboxAuto", "Follow the hole size", "A screw, nut or pin dropped on a hole takes the size that fits it."))
      + group("Bill of materials",
        row("BOM type", "What the bill of materials lists when it opens; changing it there changes this too.", sel(`data-p="asmBom"`, opt("top", "Top level", p.asmBom) + opt("parts", "Parts only", p.asmBom)))),
    analysis: `<p class="set-help set-gnote">${esc(t("What new studies start with. Studies you already have keep their own values."))}</p>`
      + group("Structural and thermal",
        row("Passes", "Each pass solves with more detail; solving stops early when the answer settles.", sel(`data-p="simPasses"`, [1, 2, 3, 4, 5, 6].map(n => opt(String(n), String(n), String(p.simPasses), true)).join("")))
        + row("Ambient temperature", "The air and surroundings the heat goes to.", id => `<input id="${id}" type="number" min="-100" max="500" step="any" data-p="simAmbient" value="${p.simAmbient}" /> <span class="muted">°C</span>`)
        + chk("simAuto", "Solve thermal studies on change", "Solves again by itself after each change to the model or its set-up."))
      + group("Results",
        chk("simSaveResults", "Save results with the model", "They are there when the part or assembly is opened again. Off keeps files small: the studies are saved, their results are not."))
      + group("Flow",
        row("Grid level, internal flow", "1 is coarse and fast, 7 fine and slow.", sel(`data-p="flowLevel"`, [1, 2, 3, 4, 5, 6, 7].map(n => opt(String(n), String(n), String(p.flowLevel), true)).join("")))
        + row("Grid level, wind tunnel", "1 is coarse and fast, 7 fine and slow.", sel(`data-p="tunnelLevel"`, [1, 2, 3, 4, 5, 6, 7].map(n => opt(String(n), String(n), String(p.tunnelLevel), true)).join("")))
        + row("Wind speed", "", id => `<input id="${id}" type="number" min="0.001" max="1000" step="any" data-p="windSpeed" value="${p.windSpeed}" /> <span class="muted">m/s</span>`)),
    performance: group("Status bar",
      chk("statusNumbers", "Show model counts and speed", "Features, volume, rebuild time and frames per second at the right end of the status bar."))
      + group("Disk cache",
      chk("diskCache", "Keep built geometry on disk", "Reopening a part, an assembly, a drawing or a file reads what was built last time instead of building it again.")
      + row("Size limit", "Past this, what was opened longest ago goes first.", sel(`data-p="cacheLimit"`, CACHE_CHOICES.map(mb => opt(String(mb), mb ? mbText(mb) : t("Automatic ({size})", { size: mbText(CACHE_LIMIT / 1048576) }), String(p.cacheLimit), true)).join("")))
      + `<div class="set-row" data-find="${find("Stored now", "Clear all", "Clearing only costs time: the next open builds again.")}"><span class="set-l"><span class="set-t">${esc(t("Stored now"))}</span><span class="set-help" data-v="cachesize" aria-live="polite">${esc(t("Counting…"))}</span></span>`
      + `<span class="set-c"><button type="button" class="btn" data-a="cacheclear" disabled>${esc(t("Clear all"))}</button></span></div>`)
      + group("Processes and threads",
        `<p class="set-help set-gnote">${esc(t("These take effect after the app is reloaded."))}</p>`
        + row("Extra kernels", "They build the parts of an assembly side by side. Each takes its own memory.", sel(`data-p="kernelWorkers"`, counts(p.kernelWorkers, -autoHelpers(), 1, MAX_WORKERS, "Off")))
        + chk("spareKernel", "Keep a kernel ready", "One waits set up, so the next part or file opens without the start-up pause. Always off on devices with 4 GB of memory or less.")
        + row("Analysis threads", "Cores a structural, thermal or flow analysis may use. Fewer leaves the computer free for other work.", sel(`data-p="simThreads"`, counts(p.simThreads, threadsFor(cores), 1, Math.max(cores, 1))))
        + chk("drawHelper", "Drawing helper", "A second process makes exact drawing views on computers with 4 or more threads.")
        + (isDesktop() ? chk("nativeSolver", "Native code", "The app opens files, solves analyses and builds flow grids with its own code on all cores instead of the web engine. Turn it off only to compare results.") : ""))
      + (isDesktop() ? group("Flow solving",
        chk("flowGpu", "Use the graphics card", "Needs a separate card. It can be faster on recent ones and is slower than the processor on older ones. The first solve is checked, and the processor takes over on any disagreement or failure. Flow results say where each solve ran.")
          // the reason it is greyed out, inside its own row so the settings search shows and hides it with the row
          .replace(/<\/span><\/label>$/, `<span class="set-help set-why" id="set-gpuneeds" data-v="gpuneeds" hidden>${esc(t("Turn on Native code above to use it."))}</span></span></label>`)) : ""),
    assistant: assistantPage(row, group),
    materials: group("New parts",
      row("Material of new parts", "New parts start with this material; parts you already have keep theirs. Change a part's material in its properties.", id =>
        `<input type="hidden" data-p="newMaterial" value="${esc(p.newMaterial)}" /><span class="set-mat" data-v="newmat" translate="no"></span>`
        + `<button type="button" class="btn" id="${id}" data-a="matpick">${esc(t("Choose…"))}</button><button type="button" class="btn" data-a="matnone" title="${esc(t("New parts start with no material"))}">${esc(t("Clear"))}</button>`))
      + group("My libraries",
        `<div class="set-row" data-find="${find("My libraries", "Material libraries", "Libraries of your own materials")}"><span class="set-l"><span class="set-t">${esc(t("Libraries of your own materials"))}</span><span class="set-help" data-v="libwhere"></span></span>`
        + `<span class="set-c"><button type="button" class="btn" data-a="matlibs">${esc(t("Open material libraries…"))}</button></span></div><ul class="set-libs" data-v="libs"></ul>`),
  };

  dlg.innerHTML = `<div class="modal-head set-head"><h3 id="prefs-title">${esc(t("Settings"))}</h3>`
    + `<input type="search" id="set-q" class="set-q" placeholder="${esc(t("Search settings"))}" aria-label="${esc(t("Search settings"))}" autocomplete="off" />`
    + `<button type="button" class="icon" data-a="cancel" aria-label="${esc(t("Close"))}" title="${esc(t("Close (Esc)"))}">✕</button></div>`
    + `<div class="set-body"><nav class="set-nav" role="tablist" aria-orientation="vertical" aria-label="${esc(t("Settings"))}">`
    + PAGES.map(([id, label, d]) => `<button type="button" role="tab" data-tab="${id}" id="pt-${id}" aria-controls="pp-${id}" aria-selected="false" tabindex="-1">${icon(d)}<span>${esc(t(label))}</span><span class="set-n" aria-hidden="true"></span></button>`).join("")
    + `</nav><div class="set-pages">`
    + PAGES.map(([id, label]) => `<section class="prefs-page set-page" role="tabpanel" id="pp-${id}" aria-labelledby="pt-${id}" tabindex="0" hidden><h3 class="set-ph">${esc(t(label))}</h3>${body[id]}</section>`).join("")
    + `<p class="set-none muted" role="status" hidden></p></div></div>`
    + `<div class="row end set-foot"><button type="button" class="btn" data-a="reset" title="${esc(t("Put this page's settings back to their defaults (OK stores them)"))}">${esc(t("Reset page"))}</button>`
    + `<button type="button" class="btn" data-a="resetall" title="${esc(t("Put every setting back to its default (OK stores them)"))}">${esc(t("Reset all"))}</button><span class="spacer"></span>`
    + `<button type="button" class="btn" data-a="cancel">${esc(t("Cancel"))}</button><button type="button" class="btn primary" data-a="ok">${esc(t("OK"))}</button></div>`;
  document.body.appendChild(dlg);

  const tabs = [...dlg.querySelectorAll<HTMLButtonElement>(".set-nav [role=tab]")];
  const pages = [...dlg.querySelectorAll<HTMLElement>(".set-page")];
  const q = dlg.querySelector<HTMLInputElement>("#set-q")!;
  let cur = start as SettingsPage;
  const show = (id: SettingsPage, focus = false) => {
    cur = id;
    tabs.forEach(b => { const on = b.dataset.tab === id; b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1; if (on) { if (focus) b.focus(); b.scrollIntoView?.({ block: "nearest", inline: "nearest" }); } });
    pages.forEach(s => (s.hidden = s.id !== `pp-${id}`));
    try { localStorage.setItem(PAGE_KEY, id); } catch { /* private mode */ }
  };
  // Search: every page shows its matching rows (groups without one fold away); the nav counts them.
  const search = () => {
    const text = q.value.trim();
    dlg.classList.toggle("searching", !!text);
    if (!text) {
      dlg.querySelectorAll<HTMLElement>("[data-find], .set-group, .set-gnote").forEach(el => (el.hidden = false));
      dlg.querySelectorAll(".set-row.first").forEach(r => r.classList.remove("first"));
      tabs.forEach(b => { b.querySelector(".set-n")!.textContent = ""; b.classList.remove("dim"); });
      dlg.querySelector<HTMLElement>(".set-none")!.hidden = true;
      show(cur);
      return;
    }
    let total = 0;
    for (const s of pages) {
      let n = 0;
      s.querySelectorAll<HTMLElement>("[data-find]").forEach(el => { const ok = settingMatches(text, [el.dataset.find ?? ""]); el.hidden = !ok; if (ok) n++; });
      s.querySelectorAll<HTMLElement>(".set-group:not([data-find])").forEach(g => (g.hidden = !g.querySelector("[data-find]:not([hidden])")));
      s.querySelectorAll<HTMLElement>(".set-gnote").forEach(g => (g.hidden = true));
      s.hidden = !n;
      total += n;
      const b = tabs.find(x => `pp-${x.dataset.tab}` === s.id)!;
      b.querySelector(".set-n")!.textContent = n ? String(n) : "";
      b.classList.toggle("dim", !n);
      b.classList.remove("on");
      b.setAttribute("aria-selected", "false");
    }
    // The first shown row of a group has no line above it.
    dlg.querySelectorAll<HTMLElement>(".set-group").forEach(g => {
      let first = true;
      g.querySelectorAll<HTMLElement>(":scope > .set-row, :scope > .set-cols > .set-row").forEach(r => { r.classList.toggle("first", first && !r.hidden); if (!r.hidden) first = false; });
    });
    const none = dlg.querySelector<HTMLElement>(".set-none")!;
    none.hidden = !!total;
    none.textContent = total ? "" : t("No settings match “{q}”.", { q: text });
  };
  q.addEventListener("input", search);
  q.addEventListener("keydown", e => { if (e.key === "Escape" && q.value) { e.preventDefault(); e.stopPropagation(); q.value = ""; search(); } });
  tabs.forEach((b, i) => {
    b.addEventListener("click", () => { if (q.value) { q.value = ""; search(); } show(b.dataset.tab as SettingsPage); });
    b.addEventListener("keydown", e => {
      const j = e.key === "ArrowDown" || e.key === "ArrowRight" ? i + 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : null;
      if (j === null) return;
      e.preventDefault();
      if (q.value) { q.value = ""; search(); }
      show(tabs[(j + tabs.length) % tabs.length].dataset.tab as SettingsPage, true);
    });
  });
  show(cur);
  trapFocus(dlg, () => dlg.open);
  const opener = document.activeElement as HTMLElement | null;
  const close = () => { dlg.close(); };
  dlg.addEventListener("close", () => { dlg.remove(); opener?.focus?.(); });
  dlg.addEventListener("cancel", e => { if (q.value && document.activeElement === q) e.preventDefault(); });
  dlg.querySelectorAll('[data-a="cancel"]').forEach(b => b.addEventListener("click", close));
  dlg.querySelector('[data-a="gestures"]')!.addEventListener("click", () => host.gestures());
  const saveAssistant = bindAssistant(dlg);

  // Materials page: the material of new parts (kept in a hidden field until OK) and the libraries.
  const matField = dlg.querySelector<HTMLInputElement>('[data-p="newMaterial"]')!;
  const matName = () => { try { return matField.value ? (JSON.parse(matField.value) as MatRef).name : ""; } catch { return ""; } };
  const showMat = () => {
    const n = matName();
    const el = dlg.querySelector<HTMLElement>('[data-v="newmat"]')!;
    el.textContent = n ? t(n) : t("None");
    el.classList.toggle("muted", !n);
    dlg.querySelector<HTMLButtonElement>('[data-a="matnone"]')!.hidden = !n;
  };
  const showLibs = () => {
    const libs = userLibraries();
    dlg.querySelector<HTMLElement>('[data-v="libs"]')!.innerHTML = libs.map(l =>
      `<li><span${l.id === MINE ? "" : ' translate="no"'}>${esc(l.id === MINE ? t(MINE_NAME) : l.name)}</span> <span class="muted">${esc(t("{n} material|{n} materials", { n: l.materials.length }))}</span></li>`).join("");
    const cfg = userConfig();
    const where = dlg.querySelector<HTMLElement>('[data-v="libwhere"]')!;
    where.textContent = cfg.on
      ? t("Kept as files in {dir}; a materials file put in its materials folder shows up as a library the next time the app starts.", { dir: `${cfg.dir}/materials` })
      : tApp("Kept in this browser. Export a library in the material dialog to keep a copy or share it.", "Kept in the app's settings folder.");
  };
  showMat(); showLibs();

  // Performance page: how much the disk cache holds now, and Clear all (at once: it only costs time later).
  const sizeEl = dlg.querySelector<HTMLElement>('[data-v="cachesize"]')!, clearBtn = dlg.querySelector<HTMLButtonElement>('[data-a="cacheclear"]')!;
  const showSize = () => {
    void cacheSize().then(({ entries, bytes }) => {
      if (!dlg.isConnected) return;
      const size = mbText(bytes / 1048576);
      sizeEl.textContent = !cacheOn() ? (entries ? t("The disk cache is off. {size} from before is still stored.", { size }) : t("The disk cache is off."))
        : entries ? t("{size}, entries: {n}. Clearing only costs time: the next open builds again.", { size, n: entries }) : t("Nothing stored.");
      clearBtn.disabled = !entries;
    }).catch(() => { sizeEl.textContent = t("The disk cache cannot be read in this browser."); });
  };
  showSize();
  // Cache size means nothing while the cache is off.
  const onBox = dlg.querySelector<HTMLInputElement>('[data-p="diskCache"]'), limitSel = dlg.querySelector<HTMLSelectElement>('[data-p="cacheLimit"]');
  const syncLimit = () => { if (onBox && limitSel) limitSel.disabled = !onBox.checked; };
  onBox?.addEventListener("change", syncLimit); syncLimit();
  // The graphics card runs only in the app's own solver: with Native code off it is greyed out and says why.
  const nativeBox = dlg.querySelector<HTMLInputElement>('[data-p="nativeSolver"]'), gpuBox = dlg.querySelector<HTMLInputElement>('[data-p="flowGpu"]');
  const gpuNeeds = dlg.querySelector<HTMLElement>('[data-v="gpuneeds"]');
  const syncGpu = () => {
    if (!nativeBox || !gpuBox || !gpuNeeds) return;
    gpuBox.disabled = !nativeBox.checked; gpuNeeds.hidden = nativeBox.checked;
    if (gpuBox.disabled) gpuBox.setAttribute("aria-describedby", gpuNeeds.id); else gpuBox.removeAttribute("aria-describedby");
  };
  nativeBox?.addEventListener("change", syncGpu); syncGpu();
  clearBtn.addEventListener("click", () => {
    clearBtn.disabled = true;
    sizeEl.textContent = t("Clearing…");
    void cacheClear().then(showSize, showSize);
  });
  dlg.querySelector('[data-a="matpick"]')!.addEventListener("click", () => {
    let cur: MatRef | null = null;
    try { cur = matField.value ? JSON.parse(matField.value) as MatRef : null; } catch { /* none */ }
    void pickMaterial({ current: cur, allowNone: true }).then(r => {
      showLibs();
      if (!r) return;
      matField.value = r.material ? JSON.stringify({ ...r.material, lib: undefined }) : "";
      showMat();
    });
  });
  dlg.querySelector('[data-a="matnone"]')!.addEventListener("click", () => { matField.value = ""; showMat(); dlg.querySelector<HTMLButtonElement>('[data-a="matpick"]')!.focus(); });
  dlg.querySelector('[data-a="matlibs"]')!.addEventListener("click", () => { void pickMaterial({}).then(() => showLibs()); });

  // Settings file: export what is stored now; import applies at once and closes the dialog.
  dlg.querySelector('[data-a="setexport"]')!.addEventListener("click", () => {
    download(new Blob([settingsFileText()], { type: "application/json" }), "mobiuscad-settings.json");
  });
  const fileIn = dlg.querySelector<HTMLInputElement>('[data-a="setfile"]')!;
  const errEl = dlg.querySelector<HTMLElement>('[data-v="seterr"]')!;
  const setErr = (text: string) => { errEl.textContent = text; errEl.hidden = !text; };
  dlg.querySelector('[data-a="setimport"]')!.addEventListener("click", () => { setErr(""); fileIn.click(); });
  dlg.querySelector('[data-a="setexport"]')!.addEventListener("click", () => setErr(""));
  dlg.querySelector('[data-a="setundo"]')!.addEventListener("click", () => {
    const undo = undoImport;
    undoImport = null;
    if (!undo) return;
    close();
    undo();
    toast(t("Settings are back as they were before the import."));
  });
  fileIn.addEventListener("change", async () => {
    const f = fileIn.files?.[0];
    fileIn.value = "";
    if (!f) return;
    let d;
    try { d = readSettingsFile(await f.text()); } catch { setErr(t("This is not a MöbiusCAD settings file. Choose a file made by Export settings…")); return; }
    setErr("");
    // Kept for Undo import (this session): every value the import may change, and the host's own.
    const before = storedSettings(), was = { tips: host.tips(), theme: host.theme(), units: host.units(), decimals: host.decimals(), lang: host.lang() };
    undoImport = () => {
      restoreStored(before);
      setPrefs(storedPrefs(before));
      if (was.tips !== host.tips()) host.setTips(was.tips);
      if (was.theme !== host.theme()) host.setTheme(was.theme);
      if (was.units !== host.units()) host.setUnits(was.units);
      if (was.decimals !== host.decimals()) host.setDecimals(was.decimals);
      if (was.lang !== host.lang()) host.setLang(was.lang);
    };
    const hv = fileHostValues(d);
    setPrefs(filePrefs(d));
    const rest = storeFileRest(d);
    if (hv.tips !== undefined && (hv.tips !== "off") !== host.tips()) host.setTips(hv.tips !== "off");
    if (hv.theme && hv.theme !== host.theme()) host.setTheme(hv.theme);
    if (hv.units && hv.units !== host.units()) host.setUnits(hv.units);
    if (hv.decimals !== undefined && hv.decimals !== host.decimals()) host.setDecimals(hv.decimals);
    close();
    if (hv.lang && hv.lang !== host.lang()) host.setLang(hv.lang);
    toast(t("Settings read from {file}. Materials added or updated: {n}. To go back, use Undo import in Settings ▸ General.", { file: f.name, n: rest.materials }));
  });

  // Shortcut boxes: the keys pressed in one become its combination; the command that had it loses it.
  const keyBox = (id: string) => dlg.querySelector<HTMLInputElement>(`[data-sc="${CSS.escape(id)}"]`);
  const setKey = (id: string, combo: string) => {
    const lost = assign(keys, id, combo);
    const box = keyBox(id);
    if (box) box.value = combo;
    if (lost) { const b = keyBox(lost); if (b) b.value = ""; flash(t("{key} moved from {name}.", { key: combo, name: cmds.find(c => c[0] === lost)?.[1] ?? lost })); }
  };
  dlg.querySelectorAll<HTMLInputElement>("[data-sc]").forEach(box => box.addEventListener("keydown", e => {
    if (e.key === "Tab" || (e.key === "Escape" && !e.ctrlKey && !e.altKey && !e.shiftKey)) return;
    e.preventDefault(); e.stopPropagation();
    if ((e.key === "Backspace" || e.key === "Delete") && !e.ctrlKey && !e.altKey && !e.shiftKey) { setKey(box.dataset.sc!, ""); return; }
    const combo = comboOf(e);
    if (!combo) return;
    if (RESERVED.has(combo)) { flash(t("{key} is kept for the app.", { key: combo })); return; }
    setKey(box.dataset.sc!, combo);
  }));
  dlg.querySelectorAll<HTMLButtonElement>("[data-scx]").forEach(b => b.addEventListener("click", () => setKey(b.dataset.scx!, "")));

  // A step picked in its list goes into the number field, which shows for Other… only.
  const stepField = (sel: HTMLSelectElement) => dlg.querySelector<HTMLInputElement>(`[data-p="${sel.dataset.step}"]`)!;
  dlg.querySelectorAll<HTMLSelectElement>("[data-step]").forEach(sel => sel.addEventListener("change", () => {
    const f = stepField(sel);
    f.hidden = !!sel.value;
    if (sel.value) f.value = sel.value; else { f.focus(); f.select(); }
  }));
  const syncSteps = () => dlg.querySelectorAll<HTMLSelectElement>("[data-step]").forEach(sel => { const f = stepField(sel); sel.value = f.value; if (sel.value !== f.value) sel.value = ""; f.hidden = !!sel.value; });

  const resetIn = (root: ParentNode) => {
    root.querySelectorAll<HTMLInputElement>("[data-sc]").forEach(el => { assign(keys, el.dataset.sc!, ""); el.value = ""; });
    root.querySelectorAll<HTMLInputElement | HTMLSelectElement>("[data-p]").forEach(el => {
      const v = DEFAULT_PREFS[el.dataset.p as PrefKey];
      if (el instanceof HTMLInputElement && el.type === "checkbox") el.checked = !!v;
      else el.value = typeof v === "number" && v === 0 && el instanceof HTMLInputElement ? "" : String(v);
    });
    root.querySelectorAll<HTMLInputElement | HTMLSelectElement>("[data-h]").forEach(el => {
      const v = HOST_DEFAULTS[el.dataset.h as HostKey];
      if (el instanceof HTMLInputElement && el.type === "checkbox") el.checked = v === "1"; else el.value = v;
    });
    const def = parseSnaps(DEFAULT_PREFS.snaps);
    root.querySelectorAll<HTMLInputElement>("[data-sksnap]").forEach(el => (el.checked = def.has(el.dataset.sksnap as never)));
    showMat(); syncLimit(); syncGpu(); syncSteps();
  };
  const flash = (text: string) => {
    const none = dlg.querySelector<HTMLElement>(".set-none")!;
    if (q.value) return;
    none.hidden = false; none.textContent = text;
    setTimeout(() => { if (!q.value) none.hidden = true; }, 2500);
  };
  dlg.querySelector('[data-a="reset"]')!.addEventListener("click", () => {
    // During a search the shown rows are the "page".
    if (q.value) dlg.querySelectorAll<HTMLElement>(".set-page [data-find]:not([hidden])").forEach(el => resetIn(el));
    else { resetIn(dlg.querySelector(`#pp-${cur}`)!); flash(t("This page shows the defaults; OK stores them.")); }
  });
  dlg.querySelector('[data-a="resetall"]')!.addEventListener("click", () => { resetIn(dlg); flash(t("Every page shows the defaults; OK stores them.")); });

  dlg.querySelector('[data-a="ok"]')!.addEventListener("click", () => {
    const out: Partial<Record<PrefKey, unknown>> = {};
    for (const k of Object.keys(DEFAULT_PREFS) as PrefKey[]) {
      const el = dlg.querySelector<HTMLInputElement | HTMLSelectElement>(`[data-p="${k}"]`);
      if (!el) continue;
      if (el instanceof HTMLInputElement && el.type === "checkbox") out[k] = el.checked;
      else if (typeof DEFAULT_PREFS[k] === "number") {
        const n = Number(el.value.replace(",", "."));
        out[k] = el.value.trim() === "" ? (k === "gridStep" ? 0 : DEFAULT_PREFS[k]) : Number.isFinite(n) && (n >= 0 || k === "drwLin" || k === "drwAng" || k === "simAmbient") ? n : DEFAULT_PREFS[k];
      } else out[k] = el.value;
    }
    out.snaps = JSON.stringify([...dlg.querySelectorAll<HTMLInputElement>("[data-sksnap]")].filter(i => i.checked).map(i => i.dataset.sksnap));
    const hv = (k: HostKey) => dlg.querySelector<HTMLInputElement | HTMLSelectElement>(`[data-h="${k}"]`)!;
    const tips = (hv("tips") as HTMLInputElement).checked;
    if (tips !== host.tips()) host.setTips(tips);
    if (hv("theme").value !== host.theme()) host.setTheme(hv("theme").value);
    if (hv("units").value !== host.units()) host.setUnits(hv("units").value);
    if (hv("decimals").value !== host.decimals()) host.setDecimals(hv("decimals").value);
    const lang = hv("lang").value;
    const restart = RESTART_KEYS.some(k => k in out && out[k] !== p[k]);
    setPrefs(out as Partial<Prefs>);
    saveAssistant();
    if (cmds.length) saveShortcuts(keys);
    close();
    if (restart) toast(t("Process and thread settings take effect after a reload."), "info", { label: t("Reload now"), run: () => location.reload() });
    if (lang !== host.lang()) host.setLang(lang);
  });
  dlg.showModal();
  if (page) dlg.querySelector<HTMLElement>(`#pt-${cur}`)?.focus(); else q.focus();
  return dlg;
}
