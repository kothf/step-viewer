// The sanity list: one row per feature area check, done only through the UI (clicks, drags, keys, file pickers;
// window.__sv is read, never written). sanity.mjs runs the rows; `deep` names the hands-on runners in this folder
// that test the area in depth (DEEP=1 runs them too); `covers` names the inventory groups (what inventory.mjs finds
// on screen) a row stands for, so the coverage gate G3 fails when a new group of commands appears with no row.
//
//   node tests/human/sanity-list.mjs --doc [inventory.json]   writes docs/sanity-tests.md (and docs/sanity-inventory.json)

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const DEEP = {
  shell: ["help", "appux", "walk", "keys", "viewprefs", "perfprefs", "drwprefs", "simprefs", "matlibs", "focusprobe", "keylayout"],
  files: ["exchange", "sweep-file", "dwg", "dwg2"],
  view: ["sweep-display", "section", "select", "viewprefs"],
  measure: ["measure", "arcmeasure", "materials"],
  sketch: ["sketch", "sketch2", "sketchfull", "sketch3d", "sketch3dmodel", "dimtext", "relicons", "snapref", "firstsketch", "sweep-sketch", "convert", "filletdim"],
  part: ["core", "core2", "core3", "model", "extrude", "surface", "holepos", "threadshaft", "revaxis", "cutflow", "polish", "polish2", "boxclear", "boxclear2", "sweep-part", "attach"],
  sheet: ["sheetmetal", "sheetmetal2", "sheetmetal3"],
  weld: ["weldments", "weldments2", "weldments3"],
  asm: ["asm", "asm2", "asmbuild", "mates", "mates2", "mates3", "mates4", "motion", "motion2", "mechmates", "cam", "dynamics", "dyncontact", "route", "cable", "fans", "inplace", "refs", "sweep-asm"],
  drawing: ["drawing", "drwmenu", "gtol", "sweep-drawing", "dwg"],
  structural: ["sim", "modal", "simasm", "simasmmodal", "simbolt", "simconn", "simweld", "simspot", "simextras", "simmat", "simprint", "simprobe", "simsetup", "simsetup2", "simauto", "loads2", "loads3", "refine", "relief", "cases", "path", "contact", "friction", "bonded", "bodymats", "reportmarks", "accuracy"],
  thermal: ["thermal", "thermalasm", "thermalboard", "thermalmap", "thermalcompare", "thermaltransient", "thermalstress", "thermalradx", "thermalfan", "thermalpkg", "thermalsummary", "thermalbodymats", "transient", "transientasm"],
  flow: ["flow", "flowux", "flowux2", "flowpick", "flowheat", "flowfan", "flowrotor", "flowporous", "flowparticles", "flowpulse", "flowpressure", "flowenclosure", "tunnel", "tunnelangle", "tunnelsweep", "tunnelbodies", "tunnelsurf", "tunnelmoment", "tunneltime", "tunneltransition"],
  pcb: ["thermalpcb", "thermallayers", "thermalgerber"],
  vault: ["vault", "vault2", "vault3", "vault4", "vaultux", "vaultusers", "sweep-vault"],
  macros: ["macros", "macros2", "macros4", "macros5", "macros6", "macros7", "plugins"],
  lang: ["russian", "keylayout"],
};

const r = (id, area, feature, how, pass, covers, deep) => ({ id, area, feature, how, pass, covers: covers ?? [], deep: deep ?? [] });

export const ROWS = [
  r("G1", "Coverage", "Nothing on screen is missing from the list", "Crawl the app (inventory.mjs): header, start card, File menu, Settings pages, Help topics, every command bar tab and flyout of a part, the sketcher, the Evaluate tab, the quick bar, Display menu, side tabs, every simulation bar (structural, thermal, flow), assembly, drawing and PCB tools.", "Every item found is in docs/sanity-inventory.json."),
  r("G2", "Coverage", "Nothing in the list has gone from the app", "Same crawl.", "Every item of docs/sanity-inventory.json is still found."),
  r("G3", "Coverage", "Every group of commands has a row", "Same crawl.", "Each inventory group is named by some row's covers."),
  r("U1", "Commands", "Every command keeps the command contract", "uxhunt.mjs clicks every part, sketch, simulation, assembly, drawing and view command and every right-click.", "Opens a panel that has the keyboard and a status-bar hint, Ctrl+Z steps inside it, Esc backs out a layer at a time, no click does nothing, no browser menu on the app.", ["part", "sketch", "sim.structural", "sim.thermal", "sim.flow", "asm", "drawing", "quick"], ["uxhunt"]),

  r("A1", "Shell", "Start card", "Open the app.", "New part, New assembly, Open and the tutorial are offered.", ["start", "header"], DEEP.shell),
  r("A2", "Shell", "File menu", "Click each File menu item (New part, New assembly, Open, Properties, Pack and Go, Export, Vault, Macros, Plugins, Settings).", "Each opens what it names (a document, a file picker or a window).", ["file"], DEEP.shell),
  r("A3", "Shell", "Settings", "Open Settings and click every page.", "Every page shows its settings.", ["settings"], DEEP.shell),
  r("A4", "Shell", "Help", "Open Help, click every topic, search for “fillet”.", "Every topic shows text; the search finds pages.", ["help"], ["help"]),
  r("A5", "Shell", "Theme", "Click the theme button twice.", "The page turns dark and back.", ["header"]),
  r("A6", "Shell", "Command search", "Press Ctrl+K, type “fillet”.", "Fillet is found and starts.", ["header"]),

  r("B1", "Files", "Open STEP", "File ▸ Open a STEP file.", "The model shows.", [], DEEP.files),
  r("B2", "Files", "Open IGES", "File ▸ Open an IGES file.", "The model shows."),
  r("B3", "Files", "Open BREP", "File ▸ Open a BREP file.", "The model shows."),
  r("B4", "Files", "Open STL", "File ▸ Open an STL file.", "The model shows."),
  r("B5", "Files", "Open SLDPRT", "File ▸ Open a SLDPRT file.", "The model shows."),
  r("B6", "Files", "Open SLDASM", "File ▸ Open a SLDASM file.", "The assembly shows."),
  r("B7", "Files", "Save and reopen a part", "Model a block, Ctrl+S, close, open the .mcadprt.", "Same features and volume."),
  r("B8", "Files", "Export STEP", "File ▸ Export… ▸ STEP.", "A STEP file (ISO-10303-21) downloads."),
  r("B9", "Files", "Export STL", "File ▸ Export… ▸ STL.", "An STL file downloads."),
  r("B10", "Files", "Export 3MF", "File ▸ Export… ▸ 3MF.", "A 3MF file downloads."),
  r("B11", "Files", "Export OBJ", "File ▸ Export… ▸ OBJ.", "An OBJ file downloads."),
  r("B12", "Files", "Export GLB", "File ▸ Export… ▸ GLB.", "A glTF binary downloads."),
  r("B13", "Files", "Export PNG", "File ▸ Export… ▸ PNG.", "A PNG picture downloads."),
  r("B14", "Files", "Export PDF", "File ▸ Export… ▸ PDF.", "A PDF downloads."),
  r("B15", "Files", "Exported STEP reads back", "Open the STEP the app wrote.", "Same volume (1 %)."),
  r("B16", "Files", "DXF into a sketch", "In a sketch, Sketch ▸ DXF and pick a DXF.", "Its curves come into the sketch."),

  r("C1", "View", "Standard views", "Click Iso, Front, Top, Right.", "Each turns the camera.", ["display"], DEEP.view),
  r("C2", "View", "Display modes", "Click every display mode.", "Each switches the view.", ["display"]),
  r("C3", "View", "Section view", "Section tab ▸ + XY.", "A cutting plane goes through the model.", ["sideTabs"]),
  r("C4", "View", "Side tabs", "Click Explode and Mass.", "They open; Mass shows the volume.", ["sideTabs"]),
  r("C5", "View", "Mouse navigation", "Drag in the view, roll the wheel.", "The view turns and zooms.", ["quick"]),

  r("D1", "Measure", "Smart measure, one face", "Click the top face of a 100 × 60 × 20 block.", "Its area (6000 mm²) shows.", ["evaluate"], DEEP.measure),
  r("D2", "Measure", "Smart measure, two items", "Click the front top edge, then the back top edge.", "Parallel lines, 60 mm apart.", ["evaluate"]),
  r("D3", "Measure", "Mass properties", "Evaluate ▸ Mass properties.", "Volume and inertia show.", ["evaluate"]),

  r("E1", "Sketch", "Every drawing tool draws", "On Top, use each of 24 tools (lines, splines, rectangles, polygon, circles, ellipses, conics, arcs, slots, point) in its own place.", "Each adds its curves to the sketch.", ["sketch"], DEEP.sketch),
  r("E2", "Sketch", "Smart dimension", "Dimension a line and type a value.", "The dimension drives the line.", ["sketch"]),
  r("E3", "Sketch", "Sketch fillet", "Fillet a rectangle corner.", "An arc is added.", ["sketch"]),
  r("E4", "Sketch", "Exit sketch", "Exit the sketch.", "The sketch stays in the Features tree.", ["sketch"]),

  r("F1", "Part", "Extrude a block", "Sketch a rectangle, Extrude 20 mm.", "Volume 120,000 mm³.", ["part"], DEEP.part),
  r("F2", "Part", "Fillet", "Fillet R5 on a 100 mm edge.", "The right volume comes off.", ["part"]),
  r("F3", "Part", "Chamfer", "Chamfer 3 mm on a 100 mm edge.", "450 mm³ come off.", ["part"]),
  r("F4", "Part", "Hole", "Hole on the top face.", "Volume drops.", ["part"]),
  r("F5", "Part", "Linear pattern", "Pattern the hole.", "Volume drops again.", ["part"]),
  r("F6", "Part", "Shell", "Shell with the top face open, on the block with a fillet along that face.", "The block is hollow.", ["part"]),
  r("F7", "Part", "Undo / redo", "Ctrl+Z, Ctrl+Y.", "The last feature goes and comes back.", ["part"]),
  r("F8", "Part", "Reference plane", "Plane on a face.", "A plane feature is added.", ["part"]),
  r("F9", "Part", "Suppress from the tree", "Right-click a feature ▸ Suppress.", "Its effect leaves the model.", ["part"]),

  r("S1", "Sheet metal", "Base flange", "Rectangle 120 × 80, Base Flange 2 mm.", "Volume 19,200 mm³.", ["part"], DEEP.sheet),
  r("S2", "Sheet metal", "Edge flange", "Edge Flange on an edge.", "Volume grows.", ["part"]),
  r("S3", "Sheet metal", "Flatten", "Flatten.", "The flat pattern shows.", ["part"]),

  r("W1", "Weldments", "Structural member and cut list", "Sketch lines, Structural Member, open the cut list.", "Members and cut list rows.", ["part"], DEEP.weld),

  r("J1", "Assembly", "Insert and mate", "New assembly, insert a plate and a pin, Concentric + Coincident.", "The pin sits in the hole.", ["asm"], DEEP.asm),
  r("J2", "Assembly", "BOM", "Bill of materials.", "Both parts are listed.", ["asm"]),
  r("J3", "Assembly", "Interference", "Interference check.", "It runs and reports.", ["asm"]),
  r("J4", "Assembly", "Motion study", "Motion study.", "The timeline opens.", ["asm"]),
  r("J5", "Assembly", "Toolbox", "Toolbox.", "The library opens with parts.", ["asm"]),
  r("J6", "Assembly", "Reference plane", "Plane, the Top plane from the tree, 10 mm.", "Plane1 stands 10 mm above the Top plane and is in the tree.", ["asm"], ["planes"]),

  r("K1", "Drawing", "Standard 3 views", "New drawing of a part, Standard 3 views.", "Three views on the sheet.", ["drawing", "drawingTop"], DEEP.drawing),
  r("K2", "Drawing", "Dimension", "Dimension an edge.", "A dimension is added.", ["drawing"]),
  r("K3", "Drawing", "Export PDF", "Export ▸ PDF.", "A PDF downloads.", ["drawingTop"]),
  r("K4", "Drawing", "Export DXF", "Export ▸ DXF.", "A DXF downloads."),
  r("K5", "Drawing", "Export DWG", "Export ▸ DWG.", "A DWG (AC1015) downloads."),
  r("K6", "Drawing", "Export SVG", "Export ▸ SVG.", "An SVG downloads."),

  r("L1", "Structural", "Static study", "Bar, Fixed on one end, Force on the other, material, Solve.", "Largest displacement within 10 % of beam theory.", ["sim.structural"], DEEP.structural),
  r("L2", "Structural", "Modal study", "Modal study of the clamped bar.", "First frequency in the expected range.", ["sim.structural"]),
  r("M1", "Thermal", "Steady thermal study", "Block, 10 W heat, convection, Solve.", "Heat in = 10 W, temperatures above ambient.", ["sim.thermal"], DEEP.thermal),
  r("M2", "Thermal", "Board thermal map", "Open a board STEP with its thermal package.", "The map shows on the board.", ["sim.thermal"]),
  r("N1", "Flow", "Wind tunnel", "Wind tunnel study on a block, Solve.", "Drag coefficient in a sane range.", ["sim.flow"], DEEP.flow),

  r("O1", "PCB", "Gerber view", "Open a Gerber set, flip the board.", "Layers draw on both sides.", ["pcb"], DEEP.pcb),
  r("O2", "PCB", "PCB measure", "Distance between two points.", "A distance shows.", ["pcb"]),

  r("P1", "Vault", "Vault check-in", "New browser vault, Save to vault, check out, check in.", "Version 2 in the vault.", [], DEEP.vault),
  r("Q1", "Macros", "Macro run", "Macro sets an extrude depth to 35.", "Volume follows (210,000 mm³).", [], DEEP.macros),
  r("R1", "Language", "Russian UI", "Switch the language to Russian.", "Command tabs are in Russian.", [], DEEP.lang),
  r("X1", "Desktop", "Desktop builds", "Desktop workflow on every release builds the Linux .deb, installs it and checks it starts.", "The workflow passes.", [], []),
];

/** Stable keys for what the crawl found: group:tab/id, or the label without its shortcut when there is no id. */
export function inventoryKeys(inv) {
  const keys = [];
  const add = (group, list) => {
    for (const x of list ?? []) {
      const name = x.id || String(x.label ?? "").replace(/\s*\(.*\)\s*$/, "").replace(/(Ctrl|Shift|Alt)\+\S+$/, "").split(":")[0].trim();
      if (!name) continue;
      keys.push(`${group}:${x.tab ? `${x.tab}/` : ""}${name}`);
    }
  };
  for (const [g, v] of Object.entries(inv)) {
    if (Array.isArray(v)) add(g, v);
    else if (v && typeof v === "object") for (const [k, l] of Object.entries(v)) if (Array.isArray(l)) add(`${g}.${k}`, l);
  }
  return [...new Set(keys)].sort();
}

// ---------------------------------------------------------------- docs
const here = dirname(fileURLToPath(import.meta.url));
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1] && process.argv.includes("--doc")) {
  const ROOT = join(here, "../..");
  const invFile = process.argv[process.argv.indexOf("--doc") + 1];
  let keys = null;
  if (invFile && !invFile.startsWith("--")) {
    keys = inventoryKeys(JSON.parse(readFileSync(invFile, "utf8")));
    writeFileSync(join(ROOT, "docs/sanity-inventory.json"), JSON.stringify({ keys }, null, 1) + "\n");
  } else keys = JSON.parse(readFileSync(join(ROOT, "docs/sanity-inventory.json"), "utf8")).keys;
  const groups = {};
  for (const k of keys) (groups[k.split(":")[0]] ??= []).push(k.slice(k.indexOf(":") + 1));
  const cell = s => String(s).replace(/\|/g, "\\|");
  let md = `# Sanity tests\n\nEvery feature area of the app has a row below, checked only through the UI (clicks, drags, keys and file pickers on the packaged app; \`window.__sv\` is only read). Generated by \`node tests/human/sanity-list.mjs --doc\`; do not edit by hand.\n\n`;
  md += `Run: serve \`dist/step-viewer\` on :8123, then \`node tests/human/sanity.mjs\` (\`ONLY\` = section letters, \`DEEP=1\` also runs the deeper runners, \`HT_OUT\` = report folder). The report is \`sanity-report.md\` in \`HT_OUT\`.\n\n`;
  md += `Three tiers: the coverage gate (G) fails when the app shows a command, menu item, setting page or Help topic that is not in the inventory below; the command contract (U1, \`uxhunt.mjs\`) clicks every command; the rows A–R test what each area does. The last column names the hands-on runners that go deeper.\n\n`;
  md += `| Id | Area | Feature | How (UI) | Passes when | Deeper runners |\n|---|---|---|---|---|---|\n`;
  for (const x of ROWS) md += `| ${x.id} | ${x.area} | ${cell(x.feature)} | ${cell(x.how)} | ${cell(x.pass)} | ${x.deep.join(", ")} |\n`;
  md += `\n## Inventory (${keys.length} items)\n\nWhat the crawl found on screen, by group. A new command must be added here (rerun with an inventory file) and, when it starts a new group, covered by a row.\n\n`;
  for (const [g, list] of Object.entries(groups)) md += `- **${g}** (${list.length}): ${list.map(cell).join(", ")}\n`;
  writeFileSync(join(ROOT, "docs/sanity-tests.md"), md);
  console.log(`docs/sanity-tests.md: ${ROWS.length} rows, ${keys.length} inventory items`);
}
