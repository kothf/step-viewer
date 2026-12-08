// Saved macros (FR-SC-051) and the examples the Macros window starts from (FR-SC-055). Pure apart from
// localStorage, which every call guards.

export interface Macro {
  id: string; name: string; code: string; at: number;
  /** Shown as a button on the part's quick bar (FR-SC-065). */
  pinned?: boolean;
}

const KEY = "mc:macros";
const SEL = "mc:macroSel";

export function loadMacros(): Macro[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((m): m is Macro => m && typeof m.id === "string" && typeof m.name === "string" && typeof m.code === "string") : [];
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
    id: "list", name: "List the features", code: `// Writes every feature of the open part, and the variables.
const p = mc.part;
if (!p) throw new Error("Open a part first");
for (const f of p.features()) log(f.name, "·", f.type, f.suppressed ? "(suppressed)" : "");
for (const v of p.vars()) log(v.name, "=", v.expr, "→", v.value);
`,
  },
];
