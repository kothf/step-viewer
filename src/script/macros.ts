// Saved macros (FR-SC-051) and the examples the Macros window starts from (FR-SC-055). Pure apart from
// localStorage, which every call guards.

export interface Macro {
  id: string; name: string; code: string; at: number;
  /** Shown as a button on the part's quick bar (FR-SC-065). */
  pinned?: boolean;
  /** Runs on its own on these events (FR-SC-143). */
  events?: import("./events").MacroEvent[];
}

import { cleanEvents } from "./events";

const KEY = "mc:macros";
const SEL = "mc:macroSel";

export function loadMacros(): Macro[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(v)) return [];
    const list = v.filter((m): m is Macro => m && typeof m.id === "string" && typeof m.name === "string" && typeof m.code === "string");
    for (const m of list) { const e = cleanEvents(m.events); if (e) m.events = e; else delete m.events; }
    return list;
  } catch { return []; }
}
export function saveMacros(list: Macro[]) {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { return false; }
  // The quick bar redraws its macro buttons.
  try { window.dispatchEvent(new Event("mc-macros")); } catch { /* no window (tests) */ }
  return true;
}
export function lastMacro(): string | null { try { return localStorage.getItem(SEL); } catch { return null; } }
export function rememberMacro(id: string) { try { localStorage.setItem(SEL, id); } catch { /* private mode */ } }

export const macroId = () => `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** A name not used yet: "Macro 2", "Plate (2)". */
export function freeName(list: Macro[], base: string) {
  const used = new Set(list.map(m => m.name));
  if (!used.has(base)) return base;
  for (let k = 2; ; k++) if (!used.has(`${base} (${k})`)) return `${base} (${k})`;
}

/** "Recording 1", "Recording 2"… the first number not taken (FR-SC-062). */
export function recordingName(list: Macro[], base: string) {
  const used = new Set(list.map(m => m.name));
  for (let k = 1; ; k++) if (!used.has(`${base} ${k}`)) return `${base} ${k}`;
}

/** A file name for a macro: its name with characters files cannot hold taken out. */
export function macroFileName(name: string) {
  return `${name.replace(/[\\/:*?"<>|]+/g, " ").trim() || "macro"}.js`;
}

/** The macro's name from a file name: "Plate.js" → "Plate". */
export function nameOfFile(file: string) { return file.replace(/\.(m?js|txt)$/i, "") || "Macro"; }

/** Examples: English names (translated when shown), code that runs on a new part. */
export const EXAMPLES: { id: string; name: string; code: string }[] = [
  {
    id: "plate", name: "Plate with four holes", code: `// A 100 × 60 × 20 plate with a Ø8 hole near each corner.
const p = mc.part ?? mc.newPart("Plate");
const s = p.sketch("XY");
s.rect(0, 0, 100, 60);
const plate = p.extrude(s, 20);

const holes = p.sketch(plate.face("top"));
for (const [x, y] of [[40, 20], [-40, 20], [40, -20], [-40, -20]]) holes.circle(x, y, 4);
p.cut(holes);

const b = await p.build();
log("Volume, mm³:", b.volume);
`,
  },
  {
    id: "flange", name: "Flange from variables", code: `// A round flange whose sizes are variables: change them in the Equations later.
const p = mc.part ?? mc.newPart("Flange");
p.setVar("D", "120 mm");
p.setVar("T", "12 mm");
const s = p.sketch("XY");
s.circle(0, 0, "D / 2");
s.circle(0, 0, "D / 4");
p.extrude(s, "T");
log("Volume, mm³:", (await p.build()).volume);
`,
  },
  {
    id: "fillet", name: "Box with rounded vertical edges", code: `// A 50 mm cube with its four vertical edges rounded, radius 5.
const p = mc.part ?? mc.newPart("Box");
const s = p.sketch("XY");
s.rect(0, 0, 50, 50);
const box = p.extrude(s, 50);
p.fillet(box.edges("sides"), 5);
log("Volume, mm³:", (await p.build()).volume);
`,
  },
  {
    id: "pinjoint", name: "Pin joint assembly", code: `// A new assembly: a plate with three holes, a pin mated into the first, then a row of three pins.
const a = mc.newAsm("Pin joint");
const plate = a.newPart("Plate");
let s = plate.sketch("XY");
const sides = s.rect(0, 0, 100, 60);
const base = plate.extrude(s, 20);
const hs = plate.sketch(base.face("top"));
const hole = hs.circle(-30, 0, 4);
hs.circle(0, 0, 4);
hs.circle(30, 0, 4);
const cut = plate.cut(hs);

const pin = a.newPart("Pin");
s = pin.sketch("XY");
const rim = s.circle(0, 0, 4);
const body = pin.extrude(s, 30);

const P = a.insert(plate);
const Q = a.insert(pin, { at: [200, 0, 0] });
a.mate("concentric", P.ref(cut.face(hole)), Q.ref(body.face(rim)));
a.mate("coincident", P.ref(base.face("top")), Q.ref(body.face("bottom")));
// Along the plate's right side face (its normal is +X).
a.pattern(Q, { dir: P.ref(base.face(sides[1])), count: 3, spacing: 30 });
log("Bill of materials:", a.bom());
`,
  },
  {
    id: "drawing", name: "Plate with a drawing", code: `// A new plate with four holes, then its drawing: front, top and side on an A3 sheet, saved as PDF and DXF.
const p = mc.newPart("Plate 100x60");
const s = p.sketch("XY");
s.rect(0, 0, 100, 60);
const plate = p.extrude(s, 20);
const holes = p.sketch(plate.face("top"));
for (const [x, y] of [[40, 20], [-40, 20], [40, -20], [-40, -20]]) holes.circle(x, y, 4);
p.cut(holes);

mc.drawing({ size: "A3", title: "Plate", number: "PL-100", material: "Steel" })
  .exportPdf("plate-100")
  .exportDxf("plate-100");
log("The drawing is made when the macro ends.");
`,
  },
  {
    id: "table", name: "Size table", code: `// Builds the part at several widths and lists the volumes. The part keeps the last width.
const p = mc.newPart("Size table");
p.setVar("W", "40");
const s = p.sketch("XY");
s.rect(0, 0, "W", 60);
p.extrude(s, 20);
for (let w = 40; w <= 100; w += 20) {
  p.setVar("W", String(w));
  log("W =", w, "mm, volume =", (await p.build()).volume, "mm³");
}
`,
  },
  {
    id: "bracket", name: "Angle bracket", code: `// An L-shaped bracket from a polyline, its inside corner rounded and its top edges bevelled.
const p = mc.newPart("Bracket");
const s = p.sketch("XY");
//            0        1        2       3        4        5
const ids = s.polyline([[0, 0], [60, 0], [60, 8], [8, 8], [8, 40], [0, 40]]);
const br = p.extrude(s, 30);
// The inside corner is where the faces made by lines 2 and 3 meet.
p.fillet(p.edge(br.face(ids[2]), br.face(ids[3])), 4);
p.chamfer(br.edges("top"), 1);
log("Volume, mm³:", Math.round((await p.build()).volume));
`,
  },
  {
    id: "washer", name: "Washer by revolving", code: `// A washer: a 10 × 3 rectangle on the XZ plane turned about the Z axis.
// Result: inside Ø20, outside Ø40, 3 thick; volume π × (20² − 10²) × 3 ≈ 2827 mm³.
const p = mc.newPart("Washer");
const s = p.sketch("XZ");
s.rect(15, 1.5, 10, 3);
p.revolve(s, { axis: "Z" });
log("Volume, mm³:", Math.round((await p.build()).volume));
`,
  },
  {
    id: "pulley", name: "Pulley about its own axis", code: `// A grooved pulley: an outline and a centreline in one sketch, turned about the centreline.
// Result: Ø60 × 12 with a Ø12 bore and a V groove; volume 2π × 17.33 × 270 ≈ 29,405 mm³ (Pappus).
const p = mc.newPart("Pulley");
const s = p.sketch("XY");
s.polyline([[6, 0], [30, 0], [30, 3], [24, 6], [30, 9], [30, 12], [6, 12]]);
const axis = s.centerline(0, -5, 0, 20);
p.revolve(s, { axis });
const b = await p.build();
log("Volume, mm³:", Math.round(b.volume), "· faces:", b.faces.length);
`,
  },
  {
    id: "nut", name: "Hex nut M8", code: `// An M8 nut: 13 across flats, 6.5 thick, a Ø8.5 bore, the top edges bevelled 0.5 mm.
// Result: about 574 mm³ (582 before the bevels), so about 4.5 g in steel.
const p = mc.newPart("Nut M8");
const s = p.sketch("XY");
s.polygon(0, 0, 13 / Math.sqrt(3), 6);
s.circle(0, 0, 8.5 / 2);
const nut = p.extrude(s, 6.5);
p.chamfer(nut.edges("top"), 0.5);
log("Volume, mm³:", Math.round((await p.build()).volume));
`,
  },
  {
    id: "slots", name: "Plate with slots and a tab", code: `// An 80 × 40 plate with a slot, and a round-ended tab drawn from lines and an arc.
// Result: plate 80 × 40 × 10 less a 40 × 8 slot; tab (40 × 30 + half of a Ø40 disc) × 10.
const p = mc.newPart("Slotted plate");
const s = p.sketch("XY");
s.rect(0, 0, 80, 40);
const plate = p.extrude(s, 10);
const k = p.sketch(plate.face("top"));
k.slot(-20, 0, 20, 0, 8);
p.cut(k);

const t = p.sketch("XY");
t.polyline([[-20, 50], [-20, 20], [20, 20], [20, 50]], false);
t.arc(0, 50, 20, 0, 180);
p.extrude(t, 10);
log("Volume, mm³:", Math.round((await p.build()).volume));
`,
  },
  {
    id: "standoff", name: "Plate with a post from a plane", code: `// A plate and a Ø12 post: the post is sketched on a plane 40 mm up and extruded back down to the plate.
// Result: 60 × 60 × 10 + π × 6² × 30 ≈ 39,393 mm³.
const p = mc.newPart("Stand-off");
const s = p.sketch("XY");
s.rect(0, 0, 60, 60);
p.extrude(s, 10);
const up = p.plane({ base: "XY", offset: 40, name: "Post top" });
const k = p.sketch(up);
k.circle(0, 0, 6);
p.extrude(k, { depth: 30, flip: true });
log("Volume, mm³:", Math.round((await p.build()).volume));
`,
  },
  {
    id: "edits", name: "Change features", code: `// Builds a plate, then changes it the way the Features tree would: edit, a dimension, suppress, roll back, delete.
const p = mc.newPart("Edits");
const s = p.sketch("XY");
s.rect(0, 0, 100, 60);
const plate = p.extrude(s, 20);
const k = p.sketch(plate.face("top"));
k.circle(0, 0, "10 mm");
p.cut(k, { name: "Hole" });
const round = p.fillet(plate.edges("sides"), 5, "Round");
const vol = async (what) => log(what, Math.round((await p.build()).volume), "mm³");
await vol("Start:");
p.edit(plate, { depth: 30 });              // a feature's value
await vol("Plate 30 thick:");
p.setDim("D1@" + k.name, 15);             // a sketch dimension: the hole is now R15
await vol("Hole R15:");
p.suppress(round);
await vol("Round suppressed:");
p.rollTo(plate);                           // only the plate builds
await vol("Rolled back:");
p.rollTo(null);
p.remove("Hole");
await vol("Hole deleted:");
for (const f of p.features()) log(f.name, f.type, f.suppressed ? "(suppressed)" : "");
`,
  },
  {
    id: "selection", name: "Round the picked edges", code: `// Rounds the edges picked in the view before the run (Ctrl+click to pick several), radius 2.
const p = mc.part;
const sel = mc.selection();
if (!p || !sel.edges.length) {
  log("Open a part and pick one or more edges first, then run this again.");
} else {
  p.fillet(sel.edges, 2);
  log("Rounded", sel.edges.length, "edges");
}
`,
  },
  {
    id: "params", name: "Shaft from parameters", code: `// Made for a plugin command: its window asks for "length" and "dia". Run here, the defaults are used.
const L = Number(mc.params.length ?? 60);
const D = Number(mc.params.dia ?? 10);
const p = mc.newPart(\`Shaft \${D}x\${L}\`);
const s = p.sketch("XY");
s.circle(0, 0, D / 2);
const shaft = p.extrude(s, L);
p.chamfer(shaft.edges("top"), 1);
p.chamfer(shaft.edges("bottom"), 1);
log(p.name, "volume, mm³:", Math.round((await p.build()).volume));
`,
  },
  {
    id: "list", name: "List the features", code: `// Writes every feature of the open part, and the variables.
const p = mc.part;
if (!p) throw new Error("Open a part first");
for (const f of p.features()) log(f.name, "·", f.type, f.suppressed ? "(suppressed)" : "");
for (const v of p.vars()) log(v.name, "=", v.expr, "→", v.value);
`,
  },
];
