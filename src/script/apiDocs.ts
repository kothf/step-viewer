// The macro API described once (FR-SC-090..092): the reference page (docs/scripting-api.md), the
// TypeScript declarations (mc.d.ts) and the editor's completion all come from this table. A unit test
// checks it against the objects a run really hands out, type-checks the examples against the
// declarations and runs every example. API text stays English, like the API's own error messages.

/** Objects a script holds (handles) and plain values it gets back or passes in. */
export type Owner =
  | "global" | "Mc" | "Part" | "Feature" | "Sketch" | "Asm" | "Component" | "Drawing"
  | "BuildInfo" | "BuildFace" | "BuildEdge" | "BuildError" | "FeatureInfo" | "VarInfo" | "Selection" | "Mark"
  | "ExtrudeOptions" | "RevolveOptions" | "PlaneOptions" | "DrawingOptions" | "InsertOptions" | "MoveOptions"
  | "MateOptions" | "PatternOptions" | "PartInfo" | "ComponentInfo" | "MateInfo" | "BomRow" | "Made" | "PartProps" | "CustomProps" | "Inertia" | "TableResult" | "Driver" | "FaceFilter" | "Measured"
  | "SketchEntity" | "SketchRelation" | "SketchDimension" | "SketchStatus" | "TextOptions"
  | "HoleOptions" | "LinearPatternOptions" | "CircularPatternOptions" | "HelixOptions" | "SweepOptions" | "LoftOptions" | "ThreadOptions"
  | "DrawingView" | "SheetInfo" | "ModelViewOptions" | "SectionOptions" | "DetailOptions"
  | "Ask" | "ExportOptions" | "Exported" | "TextFile" | "ValueOptions" | "PickOptions" | "MacroEvent"
  | "AsmBuildInfo" | "Overlap" | "Replaced"
  | "Study" | "StudyItem" | "StudyBrief" | "StudyResult" | "StudySettings"
  | "Vault" | "VaultFile" | "VaultVersion" | "VaultTree" | "VaultSearch" | "CheckInOptions";

export interface ApiMember {
  owner: Owner;
  name: string;
  /** Method: "(a: T, b?: U): R". Property: its type. */
  sig: string;
  kind: "method" | "prop";
  /** Property only: may be left out (options) or is read only. */
  optional?: boolean;
  readonly?: boolean;
  doc: string;
  /** A snippet that runs after the prelude of `ctx` (handles only). */
  ex?: string;
}

/** Where an example runs: a fresh plate part, or a fresh assembly of a plate and a pin. */
export type ExampleContext = "part" | "asm" | "vault";
export const PRELUDE: Record<ExampleContext, string> = {
  part: `const p = mc.newPart("Plate");
const s = p.sketch("XY");
const sides = s.rect(0, 0, 100, 60);
const plate = p.extrude(s, 20);`,
  asm: `const a = mc.newAsm("Pin joint");
const plate = a.newPart("Plate");
let s = plate.sketch("XY");
const sides = s.rect(0, 0, 100, 60);
const base = plate.extrude(s, 20);
const pin = a.newPart("Pin");
s = pin.sketch("XY");
s.circle(0, 0, 4);
const body = pin.extrude(s, 30);
const P = a.insert(plate);
const Q = a.insert(pin, { at: [0, 0, 20] });`,
  vault: `const v = mc.vault;
if (!v) throw new Error("Open a vault first");`,
};

/** Which prelude an owner's examples run after. */
export const CONTEXT: Partial<Record<Owner, ExampleContext>> = { global: "part", Mc: "part", Ask: "part", Part: "part", Feature: "part", Sketch: "part", Drawing: "part", DrawingView: "part", Asm: "asm", Component: "asm", Vault: "vault", Study: "part" };

/** Handle owners in the order the reference lists them, with a heading line each. */
export const SECTIONS: { owner: Owner; title: string; intro: string }[] = [
  { owner: "global", title: "Globals", intro: "Names every macro can use without asking for them." },
  { owner: "Mc", title: "mc", intro: "The app: the open part or assembly, new documents, the selection, a drawing." },
  { owner: "Ask", title: "mc.ask", intro: "Questions while the macro runs. The run's clock stops while one is open; Cancel stops the run. A run on files cannot ask, nor can the assistant." },
  { owner: "Part", title: "Part", intro: "A part: `mc.part`, `mc.newPart()` or `asm.part()`. Builders add features at the end (before a rolled-back bar, like the commands)." },
  { owner: "Feature", title: "Feature", intro: "What `extrude`, `cut`, `revolve`, `fillet`, `chamfer`, `plane` and `add` give back: names its faces and edges." },
  { owner: "Sketch", title: "Sketch", intro: "What `part.sketch()` gives back. Every method returns the ids of what it drew, for `feature.face(id)`. A sketch also has every Feature member." },
  { owner: "Study", title: "Study", intro: "A study of the part: `part.newStudy()` or `part.study()`. Supports, loads and settings are kept in the part like the Simulation tab's; `await part.solve(study)` runs it and gives the main results. Values are N, MPa, mm, °C, W unless a string with a unit is given (\"2 kN\", \"2 bar\", \"5 W\"). Parts only." },
  { owner: "Vault", title: "mc.vault", intro: "The vault open in the app (null when none is open or it is locked). Reads ask the vault while the run waits; `checkOut()` and `checkIn()` are done by the app after the run ends well, check out before the run's changes are applied and check in after them. A run on files or an event macro has no vault." },
  { owner: "Asm", title: "Assembly", intro: "An assembly: `mc.asm` or `mc.newAsm()`. Its parts are embedded part documents." },
  { owner: "Component", title: "Component", intro: "What `asm.insert()` and `asm.component()` give back." },
  { owner: "Drawing", title: "Drawing", intro: "What `mc.drawing()` and `mc.activeDrawing` give back. Steps are recorded while the macro runs and the page carries them out on the drawing after it ends, as one undo step; an error in any step leaves the drawing as it was. Sheet points are mm from the sheet's bottom-left corner, y up; model points are part mm. One drawing per run." },
  { owner: "DrawingView", title: "Drawing view", intro: "A view on a drawing: what `standard()`, `modelView()`, `projected()`, `section()`, `detail()`, `view()` and `views()` give back." },
];

/** Value owners (shapes of plain objects), listed after the handles. */
export const VALUES: Owner[] = ["BuildInfo", "BuildFace", "BuildEdge", "BuildError", "FeatureInfo", "VarInfo", "Selection", "Mark", "ExtrudeOptions", "RevolveOptions", "PlaneOptions",
  "DrawingOptions", "InsertOptions", "MoveOptions", "MateOptions", "PatternOptions", "PartInfo", "ComponentInfo", "MateInfo", "BomRow", "Made", "PartProps", "CustomProps", "Inertia", "TableResult", "Driver", "FaceFilter", "Measured",
  "SketchEntity", "SketchRelation", "SketchDimension", "SketchStatus", "TextOptions",
  "HoleOptions", "LinearPatternOptions", "CircularPatternOptions", "HelixOptions", "SweepOptions", "LoftOptions", "ThreadOptions",
  "ExportOptions", "Exported", "TextFile", "ValueOptions", "PickOptions", "MacroEvent",
  "AsmBuildInfo", "Overlap", "Replaced",
  "StudyItem", "StudyBrief", "StudyResult", "StudySettings",
  "VaultFile", "VaultVersion", "VaultTree", "VaultSearch", "CheckInOptions",
  "SheetInfo", "ModelViewOptions", "SectionOptions", "DetailOptions"];

const m = (owner: Owner, name: string, sig: string, doc: string, ex?: string): ApiMember => ({ owner, name, sig, kind: "method", doc, ...(ex ? { ex } : {}) });
const p = (owner: Owner, name: string, sig: string, doc: string, ex?: string, o: { optional?: boolean; readonly?: boolean } = {}): ApiMember => ({ owner, name, sig, kind: "prop", doc, ...o, ...(ex ? { ex } : {}) });
const ro = { readonly: true }, opt = { optional: true };

export const API: ApiMember[] = [
  // ---------- globals ----------
  p("global", "mc", "Mc", "The app.", `log(mc.version);`, ro),
  p("global", "part", "Part | null", "The part open when the run started (null with an assembly or nothing open). The same object as `mc.part` was then.", `if (!part) log("No part was open");`, ro),
  m("global", "log", "(...values: unknown[]): void", "Writes the values to the console, separated by spaces. Objects are written as JSON.", `log("Width:", 100, "mm");`),

  // ---------- mc ----------
  p("Mc", "apiVersion", "number", "Version of this API (1). It goes up only when a script written for it would stop working.", `log(mc.apiVersion);`, ro),
  p("Mc", "version", "string", "The app's version, such as \"1.900.0\".", `log("MöbiusCAD", mc.version);`, ro),
  p("Mc", "units", "string", "The length unit of the part or assembly (\"mm\" for a new one). Numbers in the API are always mm.", `log(mc.units);`, ro),
  p("Mc", "part", "Part | null", "The part the run works on: the open one or the one `mc.newPart()` made; null when there is none.", `const q = mc.part ?? mc.newPart("Bracket");\nlog(q.name);`, ro),
  p("Mc", "asm", "Asm | null", "The assembly the run works on: the open one or the one `mc.newAsm()` made; null when there is none.", `if (!mc.asm) log("No assembly is open");`, ro),
  m("Mc", "newPart", "(name?: string): Part", "Starts a new part (default name \"Part1\"). It opens in a new tab when the macro ends. Refused while an assembly is open: use `asm.newPart()`.", `const q = mc.newPart("Bracket");\nlog(q.name);`),
  m("Mc", "newAsm", "(name?: string): Asm", "Starts a new assembly (default name \"Assembly1\"). It opens when the macro ends.", `const a = mc.newAsm("Frame");\nlog(a.name);`),
  m("Mc", "log", "(...values: unknown[]): void", "The same as `log`.", `mc.log("Plates:", 4);`),
  p("Mc", "params", "Readonly<Record<string, number | string | boolean>>", "Values the user typed for a plugin command, by parameter id (lengths in mm, angles in degrees). Empty for a macro.", `const w = Number(mc.params.width ?? 50);\nlog(w);`, ro),
  p("Mc", "event", "MacroEvent | null", "Why the macro is running when it runs on its own (set in the Macros window: a part opens, before it is saved, a variable changes); null when it was started by hand.", `if (mc.event?.kind === "vars") log("Changed:", mc.event.vars?.join(", "));`, ro),
  m("Mc", "selection", "(): Selection", "What was picked in the view when the run started: faces by name and edges, ready for `fillet`, `sketch` and `edge`.", `const sel = mc.selection();\nlog(sel.faces.length, "faces,", sel.edges.length, "edges");`),
  m("Mc", "marks", "(): Mark[]", "Marks the user drew on the model with the Assistant's pen, numbered from 1 ([] when none): points clicked in turn, circles, lines, rectangles, free lines, regions taken with the lasso, pictures put on a face. On a flat face `at`, `r`, `w`, `h` and `uv` are in the sketch frame `p.sketch({ face })` uses.", `for (const m of mc.marks()) log(m.n, m.kind, m.face);`),
  p("Mc", "ask", "Ask", "Questions to the person running the macro: a value, a text, a choice, yes or no, picks in the view, a file.", `const w = await mc.ask.value("Plate width?", 100);\nlog(w);`, ro),
  p("Mc", "vault", "Vault | null", "The vault open in the app: search it, read files' history and references, check the document on screen out and in. Null when no vault is open.", `if (mc.vault) log("Vault", mc.vault.name, "as", mc.vault.user);`, ro),
  m("Mc", "drawing", "(options?: DrawingOptions): Drawing", "Asks for a drawing of the part (or assembly) as it is when the macro ends: standard views on one sheet, title block filled. One per run.", `mc.drawing({ size: "A4", title: "Plate", number: "PL-1" });`),
  p("Mc", "activeDrawing", "Drawing | null", "The drawing open on screen, to change it: the same steps as a new drawing. Null when no drawing is open. While a drawing is open, macros cannot reach parts or assemblies.", `log(mc.activeDrawing === null);`, ro),

  // ---------- mc.vault ----------
  p("Vault", "name", "string", "The vault's name.", `log(v.name);`, ro),
  p("Vault", "user", "string", "Who works in the vault on this computer.", `log(v.user);`, ro),
  p("Vault", "current", "VaultFile | null", "The vault file of the document on screen when the run started, or null when it is not a vault file.", `if (v.current) log(v.current.path, "version", v.current.version);`, ro),
  m("Vault", "search", "(query: string | VaultSearch): Promise<VaultFile[]>", "Files the vault's search finds, sorted by path: a text looks in names, paths and data cards; an object narrows by state, kind, revision, who has it checked out, folder, dates, data card fields or text inside documents. Release outputs (PDF, STEP made at release) are left out.", `const parts = await v.search({ kind: "part", state: "Released" });\nfor (const f of parts) log(f.path, f.revision);`),
  m("Vault", "files", "(folder?: string): Promise<VaultFile[]>", "Every file in a folder and the folders below it; every file with no folder.", `for (const f of await v.files("Brackets")) log(f.name, f.state);`),
  m("Vault", "file", "(ref: string): Promise<VaultFile>", "One file by id, path or file name. A name two folders share is refused with both paths; a name not found gets the nearest names.", `const f = await v.file("Brackets/Plate.mcadprt");\nlog(f.checkedOutBy ?? "nobody has it");`),
  m("Vault", "history", "(ref: string): Promise<VaultVersion[]>", "The file's versions, oldest first.", `for (const h of await v.history("Plate.mcadprt")) log(h.version, h.user, h.comment);`),
  m("Vault", "whereUsed", "(ref: string): Promise<VaultTree[]>", "The files whose latest version uses this one, each with the files using it in turn.", `for (const u of await v.whereUsed("Plate.mcadprt")) log(u.path, "uses it", u.qty, "times");`),
  m("Vault", "contains", "(ref: string): Promise<VaultTree[]>", "The files this one uses, at the versions its latest version was checked in with.", `for (const c of await v.contains("Frame.mcadasm")) log(c.path, "v" + c.version);`),
  m("Vault", "checkOut", "(): boolean", "Checks the document on screen out to you when the run ends well, before its changes are applied; false when it is checked out to you already. Refused when it is not a vault file, someone else has it, its state cannot be checked out, or the vault has a newer version than the one on screen.", `if (v.current && !v.current.checkedOutBy) v.checkOut();`),
  m("Vault", "checkIn", "(comment?: string, options?: CheckInOptions): void", "Checks the document on screen in after the run's changes are applied, as the next version (none when nothing changed). It must be checked out to you, or by `checkOut()` in this run; the vault may need a comment.", `if (v.current?.mine) v.checkIn("Holes moved by macro", { keep: true });`),
  p("VaultFile", "id", "string", "The file's id in the vault.", undefined, ro),
  p("VaultFile", "path", "string", "Path in the vault, folders joined by /.", undefined, ro),
  p("VaultFile", "name", "string", "File name with its extension.", undefined, ro),
  p("VaultFile", "folder", "string", "Folder path (\"\" at the top).", undefined, ro),
  p("VaultFile", "kind", "string", "part, assembly, drawing, STEP, PDF, DXF, image, spreadsheet or file.", undefined, ro),
  p("VaultFile", "version", "number", "Latest version number.", undefined, ro),
  p("VaultFile", "revision", "string | null", "Revision, once released.", undefined, ro),
  p("VaultFile", "state", "string", "Lifecycle state, such as \"Draft\" or \"Released\".", undefined, ro),
  p("VaultFile", "checkedOutBy", "string | null", "Who has it checked out, or null.", undefined, ro),
  p("VaultFile", "mine", "boolean", "Checked out to you on this computer.", undefined, ro),
  p("VaultFile", "date", "string", "When the latest version was checked in (ISO time).", undefined, ro),
  p("VaultFile", "user", "string", "Who checked the latest version in.", undefined, ro),
  p("VaultFile", "comment", "string", "The latest version's comment.", undefined, ro),
  p("VaultFile", "card", "Readonly<Record<string, string>>", "Data card fields by name.", undefined, ro),
  p("VaultVersion", "version", "number", "Version number.", undefined, ro),
  p("VaultVersion", "revision", "string | null", "Revision at that version.", undefined, ro),
  p("VaultVersion", "state", "string", "State the version was checked in with.", undefined, ro),
  p("VaultVersion", "date", "string", "When (ISO time).", undefined, ro),
  p("VaultVersion", "user", "string", "Who.", undefined, ro),
  p("VaultVersion", "comment", "string", "The check-in comment.", undefined, ro),
  p("VaultTree", "path", "string", "The file's path.", undefined, ro),
  p("VaultTree", "version", "number", "The version meant.", undefined, ro),
  p("VaultTree", "qty", "number", "How many times it is used.", undefined, ro),
  p("VaultTree", "children", "VaultTree[]", "The next level.", undefined, ro),
  p("VaultSearch", "text", "string", "Words in the name, path or data card.", undefined, opt),
  p("VaultSearch", "state", "string", "Lifecycle state.", undefined, opt),
  p("VaultSearch", "kind", "string", "part, assembly, drawing, STEP, PDF, DXF, image, spreadsheet or file.", undefined, opt),
  p("VaultSearch", "revision", "string", "Revision.", undefined, opt),
  p("VaultSearch", "checkedOutBy", "string", "Who has it checked out.", undefined, opt),
  p("VaultSearch", "folder", "string", "Only files in this folder and below.", undefined, opt),
  p("VaultSearch", "from", "string", "Checked in on or after this date (\"2026-12-01\").", undefined, opt),
  p("VaultSearch", "to", "string", "Checked in on or before this date.", undefined, opt),
  p("VaultSearch", "fields", "Record<string, string>", "Data card values that must match.", undefined, opt),
  p("VaultSearch", "content", "string", "Text inside the documents (feature names, notes, properties).", undefined, opt),
  p("CheckInOptions", "keep", "boolean", "Keep it checked out after the check-in (false).", undefined, opt),

  // ---------- mc.ask ----------
  m("Ask", "value", "(prompt: string, def?: number, options?: ValueOptions): Promise<number>", "Asks for a number. The person may type a unit (\"2 in\", \"30 deg\"); the answer comes in mm, degrees, or as typed with unit \"none\".", `const t = await mc.ask.value("Plate thickness?", 20, { min: 1, max: 100 });\np.edit(plate, { depth: t });`),
  m("Ask", "text", "(prompt: string, def?: string): Promise<string>", "Asks for a line of text.", `p.props.partNumber = await mc.ask.text("Part number?", "PL-100");`),
  m("Ask", "choice", "(prompt: string, options: string[], def?: string): Promise<string>", "Asks for one of 2 to 50 options; gives the option.", `const m = await mc.ask.choice("Material?", ["Steel C45 (normalized)", "Aluminium 6061"]);\np.material = m;`),
  m("Ask", "yesNo", "(prompt: string): Promise<boolean>", "Asks a yes or no question; true for Yes.", `if (await mc.ask.yesNo("Round the corners?")) p.fillet(plate.edges("sides"), 5);`),
  m("Ask", "pick", "(prompt: string, options?: PickOptions): Promise<Selection>", "Asks to pick faces or edges in the view (the Macros window steps aside; Done ends the picking). Gives them like `mc.selection()`.", `const sel = await mc.ask.pick("Pick the edges to round", { kind: "edge", count: 4 });\nif (sel.edges.length) p.fillet(sel.edges, 2);`),
  m("Ask", "file", "(prompt?: string, options?: { accept?: (\"csv\" | \"txt\" | \"json\" | \"tsv\")[] }): Promise<TextFile>", "Asks for a text file (CSV, TXT, JSON or TSV, at most 5 MB); gives its name and text.", `const f = await mc.ask.file("Choose the hole table", { accept: ["csv"] });\nfor (const row of f.text.trim().split("\\n").slice(1)) log(row);`),

  // ---------- part ----------
  p("Part", "name", "string", "The part's name; can be set.", `p.name = "Base plate";`),
  m("Part", "features", "(): FeatureInfo[]", "Every feature in tree order.", `for (const f of p.features()) log(f.name, f.type);`),
  m("Part", "feature", "(key: string): Feature & Sketch", "A feature by name or id. Sketch methods work only on sketches.", `const k = p.feature("Sketch1");\nlog(k.type);`),
  m("Part", "vars", "(): VarInfo[]", "Global variables with their values (mm, degrees).", `p.setVar("W", "100 mm");\nlog(p.vars());`),
  m("Part", "setVar", "(name: string, expr: Num, kind?: \"length\" | \"angle\" | \"number\"): void", "Adds or changes a global variable. Values that use it follow.", `p.setVar("T", "8 mm");\np.edit(plate, { depth: "T" });`),
  m("Part", "removeVar", "(name: string): void", "Removes a global variable.", `p.setVar("Old", 5);\np.removeVar("Old");`),
  m("Part", "dim", "(name: string): number", "The value of a variable or a dimension (\"D1@Sketch2\"), mm or degrees.", `p.setVar("W", "120 mm");\nlog(p.dim("W"));`),
  m("Part", "setDim", "(name: string, value: Num): void", "Changes a sketch dimension, \"D1@Sketch2\", or a feature's own value, \"depth@Extrude1\" (the names `drivers()` gives).", `const k = p.sketch(plate.face("top"));\nk.circle(0, 0, "5 mm");\np.setDim("D1@" + k.name, 8);`),
  m("Part", "json", "(): Record<string, any>", "A copy of the part document, as saved in the file.", `log(p.json().features.length, "features");`),
  p("Part", "props", "PartProps", "The part's properties (title, part number, description, revision, author), as on File ▸ Properties. Set one, or assign an object to set several; an empty text clears one.", `p.props.title = "Base plate";\np.props = { partNumber: "PL-100", revision: "B" };\nlog(p.props.partNumber);`),
  p("Part", "custom", "CustomProps", "The part's custom properties: your own names with text values. They show in File ▸ Properties and in drawing notes.", `p.custom.set("Finish", "Anodised");\nlog(p.custom.get("Finish"), p.custom.all());`, ro),
  p("Part", "material", "string | null", "The material's name, or null. Set a name from the material library or your own materials (another designation such as \"AISI 1045\" also finds it); null removes it. An unknown name is an error that lists near names.", `p.material = "Steel C45 (normalized)";\nlog(p.material, (await p.build()).mass, "kg");`),
  m("Part", "configs", "(): string[]", "Names of the part's configurations (\"Default\" when it has none yet).", `log(p.configs());`),
  p("Part", "config", "string", "The active configuration.", `log(p.config);`, ro),
  m("Part", "addConfig", "(name: string): void", "Adds a configuration with the current values and makes it active; what you change next belongs to it.", `p.setVar("T", "20 mm");\np.edit(plate, { depth: "T" });\np.addConfig("Thick");\np.setVar("T", "40 mm");`),
  m("Part", "activate", "(name: string): void", "Makes a configuration active: its values, suppression and material go into the part.", `p.addConfig("Thick");\np.activate("Default");\nlog(p.config);`),
  m("Part", "removeConfig", "(name: string): void", "Removes a configuration; removing the active one activates the first other. The last one stays.", `p.addConfig("Spare");\np.removeConfig("Spare");`),
  m("Part", "configTable", "(): string", "Every configuration as a CSV table: one row each, one column per value (the app's configuration table).", `log(p.configTable());`),
  m("Part", "setConfigTable", "(csv: string): TableResult", "Reads a configuration table: a row changes the configuration of that name or adds one; empty cells keep the value. Unknown columns are an error.", `p.setVar("T", "20 mm");\np.edit(plate, { depth: "T" });\nconst r = p.setConfigTable("Configuration,$VAR@T\\nThin,10 mm\\n");\nlog(r.added);`),
  m("Part", "rename", "(feature: Feature | string, name: string): Feature", "Renames a feature. Refused when another feature has the name.", `p.rename(plate, "Base");`),
  m("Part", "move", "(feature: Feature | string, where: { before?: Feature | string; after?: Feature | string }): void", "Moves a feature in the tree. Refused when a feature would come before one it uses.", `const k = p.sketch("YZ");\nk.circle(0, 10, 3);\np.move(k, { before: "Sketch1" });`),
  m("Part", "export", "(format: \"step\" | \"stl\" | \"3mf\" | \"dxf\", options?: ExportOptions): Promise<Exported>", "Makes a file of the part as it is now: STEP, STL or 3MF (\"dxf\" = the flat pattern of a sheet metal part). The files are saved when the macro ends without an error.", `const f = await p.export("step", { name: "plate" });\nlog(f.name, f.size, "bytes");`),
  m("Part", "insert", "(prompt?: string, options?: { heal?: boolean; name?: string }): Promise<Feature>", "Asks for a STEP, IGES or BREP file and adds its bodies as an Insert body feature (healed when it holds no solid, or when `heal` is true).", `const body = await p.insert("Choose the bracket to add");\nlog(body.name);`),
  m("Part", "sketch", "(plane?: Plane, name?: string): Sketch", "A new sketch on \"XY\" (default), \"XZ\", \"YZ\", a flat face (`feature.face(…)`) or a plane feature.", `const top = p.sketch(plate.face("top"));\ntop.circle(0, 0, 10);`),
  m("Part", "extrude", "(sketch: Sketch | string, depth?: Num | ExtrudeOptions): Feature", "Extrudes the sketch's closed outlines (default depth 10 mm).", `const k = p.sketch(plate.face("top"));\nk.circle(0, 0, 10);\np.extrude(k, { depth: 5 });`),
  m("Part", "cut", "(sketch: Sketch | string, depth?: Num | ExtrudeOptions): Feature", "Cuts the sketch's outlines into the part, through all unless a depth or an end is given.", `const k = p.sketch(plate.face("top"));\nk.circle(0, 0, 5);\np.cut(k);`),
  m("Part", "revolve", "(sketch: Sketch | string, options?: RevolveOptions): Feature", "Turns the sketch about \"X\", \"Y\" (default), \"Z\" or a line of the sketch; 360° unless an angle is given.", `const w = mc.newPart("Washer");\nconst k = w.sketch("XZ");\nk.rect(15, 1.5, 10, 3);\nw.revolve(k, { axis: "Z" });`),
  m("Part", "fillet", "(edges: EdgeRef | EdgeRef[], radius: Num, name?: string): Feature", "Rounds edges.", `p.fillet(plate.edges("sides"), 5);`),
  m("Part", "chamfer", "(edges: EdgeRef | EdgeRef[], distance: Num, name?: string): Feature", "Bevels edges by one distance.", `p.chamfer(plate.edges("top"), 1);`),
  m("Part", "plane", "(options?: PlaneOptions): Feature", "A reference plane offset from a plane or face (default XY, 10 mm).", `const mid = p.plane({ base: "XY", offset: 10 });\np.sketch(mid).circle(0, 0, 4);`),
  m("Part", "hole", "(on: Plane, at: [Num, Num] | [Num, Num][], options?: HoleOptions): Feature", "Holes on a flat face or plane, centres in the face's axes (x, y along the part's X and Y on a top face), mm. A `size` takes diameters, threads and counterbores from the hole table.", `p.hole(plate.face("top"), [[30, 15], [-30, -15]], { size: "M6" });\np.hole(plate.face("top"), [0, 0], { kind: "tapped", size: "M8", depth: 18 });`),
  m("Part", "shell", "(faces: Face | Face[], thickness: Num, options?: { outward?: boolean; name?: string }): Feature", "Hollows the part, opening the given faces (none: a closed hollow).", `p.shell(plate.face("top"), 2);`),
  m("Part", "draft", "(faces: Face | Face[], angle: Num, options?: { plane?: Plane; flip?: boolean; name?: string }): Feature", "Tilts faces by an angle (degrees, 0 to 90) about where they meet the neutral plane (XY).", `p.draft(sides.map(id => plate.face(id)), 3);`),
  m("Part", "mirror", "(plane: Plane, features?: (Feature | string)[] | Feature | string, options?: { merge?: boolean; name?: string }): Feature", "Mirrors features about a plane or flat face; no features mirrors the whole body.", `const k = p.sketch(plate.face("top")); k.circle(30, 10, 5);\nconst boss = p.extrude(k, 5);\np.mirror("YZ", boss);`),
  m("Part", "pattern", "(features: (Feature | string)[] | Feature | string, options: LinearPatternOptions): Feature", "Copies features along one or two directions.", `const h = p.hole(plate.face("top"), [-40, -20], { diameter: 4 });\np.pattern(h, { dir: "X", count: 5, spacing: 20, dir2: "Y", count2: 3, spacing2: 20 });`),
  m("Part", "circularPattern", "(features: (Feature | string)[] | Feature | string, options: CircularPatternOptions): Feature", "Copies features round an axis, spread over `angle` (360) or `angle` apart when `equal` is false.", `const h = p.hole(plate.face("top"), [20, 0], { diameter: 4 });\np.circularPattern(h, { axis: "Z", count: 6 });`),
  m("Part", "helix", "(sketch: Sketch | string, options: HelixOptions): Feature", "A helix on the sketch's circle; give two of pitch, revs and height. A path for `sweep`.", `const c = p.sketch(plate.face("top")); c.circle(0, 0, 10);\nconst hx = p.helix(c, { pitch: 5, revs: 4 });`),
  m("Part", "sweep", "(profile: Sketch | string | { diameter: Num }, path: Sketch | Feature | string, options?: SweepOptions): Feature", "Sweeps a closed profile, or a round one of a diameter, along a sketch, helix or curve.", `const path = p.sketch("XZ"); path.line(0, 20, 0, 60);\np.sweep({ diameter: 6 }, path);`),
  m("Part", "loft", "(profiles: (Sketch | string)[], options?: LoftOptions): Feature", "Joins two or more closed profiles in order.", `const top = p.plane({ base: plate.face("top"), offset: 30 });\nconst a = p.sketch(plate.face("top")); a.rect(0, 0, 40, 30);\nconst b = p.sketch(top); b.circle(0, 0, 8);\np.loft([a, b]);`),
  m("Part", "thread", "(edge: EdgeRef, options?: ThreadOptions): Feature", "A thread from a round edge along its face: cosmetic by default, `modelled: true` cuts it. Set `internal` for a hole.", `const ps = p.sketch(plate.face("top")); const c = ps.circle(0, 0, 5);\nconst pin = p.extrude(ps, 20);\np.thread(p.edge(pin.face("top"), pin.face(c)), { size: "M10", length: 15 });`),
  m("Part", "axis", "(ref: EdgeRef | Face | [Plane, Plane], name?: string): Feature", "A reference axis: along a straight edge, the axis of a round face or where two planes meet.", `const ax = p.axis(["XZ", "YZ"]);`),
  m("Part", "edge", "(a: FaceRef | string, b: FaceRef | string): EdgeRef", "The edge where two faces meet.", `const e = p.edge(plate.face("top"), plate.face(sides[0]));\np.fillet(e, 2);`),
  m("Part", "add", "(json: object, options?: { before?: Feature | string }): Feature & Sketch", "Adds any feature as JSON (what `json()` shows); a free id and name are kept.", `p.add({ type: "plane", base: { std: "XY" }, mode: "offset", offset: { v: 30 } });`),
  m("Part", "edit", "(feature: Feature | string, patch: object): Feature", "Changes values of a feature: numbers are mm or degrees, text keeps an expression, null deletes a key.", `p.edit(plate, { depth: 25 });`),
  m("Part", "remove", "(feature: Feature | string, options?: { withChildren?: boolean }): void", "Deletes a feature; with `withChildren` also the features that use it.", `const k = p.sketch("YZ");\nk.circle(0, 10, 3);\np.remove(k);`),
  m("Part", "suppress", "(feature: Feature | string, on?: boolean): void", "Suppresses (or with false unsuppresses) a feature and what depends on it.", `p.fillet(plate.edges("sides"), 3, "Round");\np.suppress("Round");`),
  m("Part", "rollTo", "(feature: Feature | string | null): void", "Moves the rollback bar after a feature; null rolls to the end.", `p.rollTo(plate);\np.rollTo(null);`),
  m("Part", "build", "(): Promise<BuildInfo>", "Builds the part as it is now and says what came out: volume, mass, faces, edges, errors. Use `await`.", `const b = await p.build();\nlog(b.volume, "mm³", b.ok ? "" : b.errors);`),
  m("Part", "owner", "(ref: FaceRef | EdgeRef | string): Feature | null", "The feature that made a face (of an edge: its first face), or null for a name no feature made.", `log(p.owner(plate.face("top"))?.name);`),
  m("Part", "drivers", "(ref: FaceRef | EdgeRef | string): Driver[]", "The values that set a face's size and place: the dimensions of its sketch curve first (those on the curve, then those on its end points), then the values of the feature that made it. Pass a `name` to `setDim`.", `const d = p.drivers(plate.face("top"));
log(d.map(x => x.name + " = " + x.value));
p.setDim("depth@" + plate.name, 25);`),
  m("Part", "faces", "(filter?: FaceFilter): Promise<FaceRef[]>", "Faces of the built part that fit every field of the filter, in build order. Builds first when needed: use `await`.", `const tops = await p.faces({ kind: "plane", normal: [0, 0, 1] });
log(tops.length);`),
  m("Part", "face", "(filter: FaceFilter): Promise<FaceRef>", "The one face that fits the filter; an error naming the fits when there are none or several.", `const top = await p.face({ kind: "plane", normal: [0, 0, 1] });
p.fillet(p.edge(top, plate.face(sides[0])), 2);`),
  m("Part", "faceInfo", "(ref: FaceRef | string): Promise<BuildFace>", "What the build says about one face: kind, feature, area, point, normal or axis, radius.", `const f = await p.faceInfo(plate.face("top"));
log(f.kind, f.area);`),
  m("Part", "adjacent", "(ref: FaceRef | string): Promise<FaceRef[]>", "The faces that share an edge with a face.", `const n = await p.adjacent(plate.face("top"));
log(n.length);`),
  m("Part", "measure", "(a: FaceRef | string | V3, b: FaceRef | string | V3): Promise<Measured>", "Distance and angle between flat faces, round faces (by their axis), spheres (by their centre) and points [x, y, z]. Distance is null where the two meet (planes at an angle); angle is null with a point.", `const m = await p.measure(plate.face("top"), plate.face("bottom"));
log(m.distance, m.angle);`),

  m("Part", "studies", "(): StudyBrief[]", "The part's studies: name, kind and how many supports and loads each has.", `p.newStudy("static", "Bending");
log(p.studies().map(s => s.name).join(", "));`),
  m("Part", "study", "(name: string): Study | null", "A study by its name, or null.", `p.newStudy();
const st = p.study("Static 1");
log(st?.kind);`),
  m("Part", "newStudy", "(kind?: \"static\" | \"modal\" | \"buckling\" | \"thermal\", name?: string): Study", "Adds a study (static by default). Flow studies are made on the Simulation tab.", `const st = p.newStudy("modal", "Vibration");
st.fixed(plate.face(sides[0]));`),
  m("Part", "removeStudy", "(study: string | Study): void", "Deletes a study.", `const st = p.newStudy();
p.removeStudy(st);`),
  m("Part", "solve", "(study: string | Study): Promise<StudyResult>", "Runs a study of the part as it is now and gives its main results. The run waits (the clock stops meanwhile); a run on files and the assistant cannot solve. Give the part a material first.", `p.material = "Steel S235JR";
const st = p.newStudy();
st.fixed(plate.face(sides[3]));
st.force(plate.face(sides[1]), [0, -100, 0]);
const r = await p.solve(st);
log(r.maxStress, "MPa, safety factor", r.safetyFactor);`),
  // ---------- feature ----------
  p("Feature", "id", "string", "Id in the document; stays when the feature is renamed.", `log(plate.id);`, ro),
  p("Feature", "name", "string", "Name in the Features tree.", `log(plate.name);`, ro),
  p("Feature", "type", "string", "Feature type, such as \"extrude\" or \"sketch\".", `log(plate.type);`, ro),
  m("Feature", "face", "(which?: string): FaceRef", "A face this feature made: \"top\" (far end, default), \"bottom\" (start) or the side made by a sketch entity's id.", `const right = plate.face(sides[1]);\np.sketch(right).circle(0, 10, 3);`),
  m("Feature", "edges", "(which?: \"sides\" | \"top\" | \"bottom\"): EdgeRef[]", "Edges of an extrude: between side faces (default), or round the top or bottom face.", `p.fillet(plate.edges("top"), 2);`),

  // ---------- sketch ----------
  m("Sketch", "point", "(x: Num, y: Num): string", "A point; gives its id.", `const k = p.sketch(plate.face("top"));\nk.point(10, 10);`),
  m("Sketch", "line", "(x1: Num, y1: Num, x2: Num, y2: Num): string", "A line; gives its id.", `const k = p.sketch(plate.face("top"));\nk.line(0, 0, 40, 0);`),
  m("Sketch", "centerline", "(x1: Num, y1: Num, x2: Num, y2: Num): string", "A construction line (an axis for `revolve`, never part of a profile).", `const k = p.sketch(plate.face("top"));\nk.centerline(-50, 0, 50, 0);`),
  m("Sketch", "polyline", "(points: [Num, Num][], closed?: boolean): string[]", "Lines through the points, closed unless `closed` is false; gives the line ids. Corners typed with variable names (\"L - T\") follow those variables: the outline is then fully defined.", `const k = p.sketch(plate.face("top"));\nk.polyline([[0, 0], [30, 0], [0, 20]]);`),
  m("Sketch", "rect", "(cx: Num, cy: Num, width: Num, height: Num): string[]", "A rectangle about its centre; gives the bottom, right, top and left line ids. Sizes given as expressions are dimensioned.", `const k = p.sketch(plate.face("top"));\nk.rect(0, 0, 40, 20);`),
  m("Sketch", "circle", "(cx: Num, cy: Num, radius: Num): string", "A circle; gives its id. A radius given as an expression is dimensioned.", `const k = p.sketch(plate.face("top"));\nk.circle(0, 0, 5);`),
  m("Sketch", "arc", "(cx: Num, cy: Num, radius: Num, from: Num, to: Num): string", "An arc anticlockwise from angle `from` to `to` (degrees); gives its id.", `const k = p.sketch(plate.face("top"));\nk.arc(0, 0, 10, 0, 90);`),
  m("Sketch", "polygon", "(cx: Num, cy: Num, radius: Num, sides: number, rotation?: Num): string[]", "A regular polygon through a circle of that radius; gives the line ids.", `const k = p.sketch(plate.face("top"));\nk.polygon(0, 0, 8, 6);`),
  m("Sketch", "slot", "(x1: Num, y1: Num, x2: Num, y2: Num, width: Num): string[]", "A slot between two centres; gives its two lines and two arcs.", `const k = p.sketch(plate.face("top"));\nk.slot(-10, 0, 10, 0, 6);`),
  m("Sketch", "spline", "(points: [Num, Num][], closed?: boolean): string", "A smooth curve through the points, open unless `closed`; gives its id.", `const k = p.sketch(plate.face("top"));\nk.spline([[0, 0], [10, 5], [20, 0], [30, 5]]);`),
  m("Sketch", "ellipse", "(cx: Num, cy: Num, a: Num, b: Num, angle?: Num): string", "An ellipse with half axes `a` along `angle` (degrees) and `b` across it; gives its id.", `const k = p.sketch(plate.face("top"));\nk.ellipse(0, 0, 20, 10);`),
  m("Sketch", "text", "(x: Num, y: Num, text: string, height: Num, options?: TextOptions): string", "Text starting at (x, y), capitals `height` tall; extrude or cut it like any profile. Gives its id.", `const k = p.sketch(plate.face("top"));\nk.text(-30, -5, "MC-01", 8);`),
  m("Sketch", "offset", "(ids: string | string[], distance: Num): string[]", "Copies of lines, arcs and circles moved `distance` to one side: + = outwards round a closed chain, else to the left going along the first curve given. Corners of lines are mitred; an arc must meet its neighbours tangent. Gives the new ids.", `const k = p.sketch(plate.face("top"));\nconst r = k.rect(0, 0, 40, 20);\nk.offset(r, 3);`),
  p("Sketch", "origin", "string", "Id of the sketch origin, for relations and dimensions.", `const k = p.sketch(plate.face("top"));\nconst l = k.line(5, 5, 20, 5);\nk.relate("coincident", k.ends(l)[0], k.origin);`, ro),
  m("Sketch", "relate", "(type: string, ...items: string[]): string", "Adds a relation and solves: horizontal, vertical, coincident (two points, or a point on a curve), midpoint, parallel, perpendicular, collinear, tangent, equal, concentric, fix, symmetric (two points or lines and a centreline). Refused when it conflicts. Gives its id.", `const k = p.sketch(plate.face("top"));\nconst l = k.line(0, 0, 30, 3);\nk.relate("horizontal", l);`),
  m("Sketch", "dimension", "(type: string, items: string | string[], value?: Num, options?: { driven?: boolean }): string", "Adds a dimension and solves: length (a line), distance, hdistance, vdistance, radius, diameter, angle (two lines, degrees). No value = the size as drawn. Refused when the sketch already sets that size, unless `driven` (then it only reads it). Gives its name for `setDim`.", `const k = p.sketch(plate.face("top"));\nconst c = k.circle(0, 0, 5);\nconst d = k.dimension("diameter", c, 12);\np.setDim(d, 14);`),
  m("Sketch", "removeRelation", "(id: string): void", "Takes a relation off (it does not move anything).", `const k = p.sketch(plate.face("top"));\nconst l = k.line(0, 0, 30, 0);\nconst r = k.relate("horizontal", l);\nk.removeRelation(r);`),
  m("Sketch", "removeDimension", "(name: string): void", "Takes a dimension off by its name.", `const k = p.sketch(plate.face("top"));\nconst c = k.circle(0, 0, 5);\nk.removeDimension(k.dimension("radius", c, 6));`),
  m("Sketch", "construction", "(ids: string | string[], on?: boolean): void", "Makes curves construction geometry (never part of a profile), or ordinary again with `false`.", `const k = p.sketch(plate.face("top"));\nk.construction(k.line(-20, 0, 20, 0));`),
  m("Sketch", "at", "(point: string): [number, number]", "Where a point is now (mm, in the sketch).", `const k = p.sketch(plate.face("top"));\nlog(k.at(k.point(3, 4)));`),
  m("Sketch", "ends", "(id: string): [string, string]", "The start and end point ids of a line, arc or open spline.", `const k = p.sketch(plate.face("top"));\nlog(k.ends(k.line(0, 0, 10, 0)));`),
  m("Sketch", "center", "(id: string): string", "The centre point id of a circle, arc or ellipse.", `const k = p.sketch(plate.face("top"));\nlog(k.center(k.circle(5, 5, 2)));`),
  m("Sketch", "entity", "(id: string): SketchEntity", "One point or curve as it is now.", `const k = p.sketch(plate.face("top"));\nlog(k.entity(k.line(0, 0, 10, 0)).length);`),
  m("Sketch", "entities", "(): SketchEntity[]", "Every point and curve of the sketch.", `log(s.entities().length);`),
  m("Sketch", "relations", "(): SketchRelation[]", "Every relation of the sketch.", `log(s.relations().map(r => r.type));`),
  m("Sketch", "dimensions", "(): SketchDimension[]", "Every dimension of the sketch.", `log(s.dimensions());`),
  m("Sketch", "status", "(): SketchStatus", "Whether the sketch is fully defined, under defined, over defined or in conflict, and what can still move.", `log(s.status().state);`),

  // ---------- study ----------
  p("Study", "name", "string", "The study's name.", `log(p.newStudy().name);`, ro),
  p("Study", "kind", "\"static\" | \"modal\" | \"buckling\" | \"thermal\" | \"flow\"", "What it works out.", `log(p.newStudy("thermal").kind);`, ro),
  m("Study", "fixed", "(faces: Face | Face[]): StudyItem", "Holds faces still (static, modal, buckling).", `const st = p.newStudy();
st.fixed(plate.face(sides[3]));`),
  m("Study", "sliding", "(faces: Face | Face[]): StudyItem", "Lets faces slide in their plane but not leave it.", `const st = p.newStudy();
st.sliding(plate.face("bottom"));`),
  m("Study", "force", "(faces: Face | Face[], value: number | string | V3): StudyItem", "A force spread over faces: a number or \"2 kN\" pushes into the faces, [x, y, z] N acts along those axes.", `const st = p.newStudy();
st.force(plate.face("top"), "2 kN");
st.force(plate.face(sides[1]), [0, -100, 0]);`),
  m("Study", "pressure", "(faces: Face | Face[], value: number | string): StudyItem", "Pressure on faces, MPa (or \"2 bar\", \"50 kPa\").", `const st = p.newStudy();
st.pressure(plate.face("top"), "2 bar");`),
  m("Study", "gravity", "(dir?: V3, g?: number): StudyItem", "The part's own weight: direction (default down, [0, 0, -1]) and g in m/s² (default 9.80665).", `const st = p.newStudy();
st.gravity();`),
  m("Study", "temperature", "(faces: Face | Face[], t: number): StudyItem", "Holds faces at a temperature, °C (thermal).", `const st = p.newStudy("thermal");
st.temperature(plate.face("bottom"), 20);`),
  m("Study", "convection", "(faces: Face | Face[] | \"all\", h: number, ambient?: number): StudyItem", "Air carries heat away: film coefficient W/(m²·K), air °C (default the study's). \"all\" = every open face.", `const st = p.newStudy("thermal");
st.convection("all", 10);`),
  m("Study", "radiation", "(faces: Face | Face[] | \"all\", emissivity?: number): StudyItem", "Heat radiated to the surroundings (emissivity default 0.9).", `const st = p.newStudy("thermal");
st.radiation("all", 0.85);`),
  m("Study", "heat", "(faces: Face | Face[] | \"body\", watts: number | string): StudyItem", "Heat made on faces or in the whole body (\"body\"), W.", `const st = p.newStudy("thermal");
st.heat("body", "5 W");`),
  m("Study", "set", "(settings: StudySettings): void", "Passes, mode count, air temperature or accuracy target.", `const st = p.newStudy("modal");
st.set({ modes: 6, passes: 3 });`),
  m("Study", "items", "(): StudyItem[]", "Its supports and loads, by name and type.", `const st = p.newStudy();
st.fixed(plate.face(sides[3]));
log(st.items().map(i => i.name));`),
  m("Study", "remove", "(item: string | StudyItem): void", "Deletes a support or load.", `const st = p.newStudy();
const f = st.fixed(plate.face(sides[3]));
st.remove(f);`),
  // ---------- assembly ----------
  p("Asm", "name", "string", "The assembly's name; can be set.", `a.name = "Hinge";`),
  m("Asm", "parts", "(): PartInfo[]", "The parts inside the assembly and how many components use each.", `log(a.parts());`),
  m("Asm", "newPart", "(name?: string): Part", "A new part inside the assembly; insert it with `insert`.", `const nut = a.newPart("Nut");\nnut.sketch("XY").polygon(0, 0, 7, 6);`),
  m("Asm", "addPart", "(json: Record<string, any>): Part", "A part inside the assembly from a whole part document, as `json()` of a part gives it (recordings use it); insert it with `insert`.", `const copyOf = a.addPart({ ...plate.json(), name: "Plate copy" });\nlog(copyOf.name);`),
  m("Asm", "part", "(key: string): Part", "A part of the assembly by name, to change it.", `const pl = a.part("Plate");\nlog(pl.features().length);`),
  m("Asm", "newSub", "(name?: string): Asm", "A new sub-assembly inside this one: add parts and mates to it like an assembly, then `insert` it; it moves as one.", `const hinge = a.newSub("Hinge");\nconst leaf = hinge.newPart("Leaf");\nconst ls = leaf.sketch("XY");\nls.rect(0, 0, 40, 20);\nleaf.extrude(ls, 2);\nhinge.insert(leaf);\na.insert(hinge, { at: [0, 0, 50] });`),
  m("Asm", "sub", "(key: string): Asm", "A sub-assembly of this one by name, to change it.", `a.newSub("Hinge");\nlog(a.sub("Hinge").name);`),
  m("Asm", "components", "(): ComponentInfo[]", "Every component with its part and place.", `for (const c of a.components()) log(c.name, c.at);`),
  m("Asm", "component", "(key: string): Component", "A component by name or id.", `const c = a.component("Plate<1>");\nlog(c.part);`),
  m("Asm", "insert", "(part: Part | Asm | string, options?: InsertOptions): Component", "Places a part or sub-assembly. The first component is fixed; names follow \"Part<n>\".", `const Q2 = a.insert(pin, { at: [30, 0, 20] });\nlog(Q2.name);`),
  m("Asm", "move", "(component: Component | string, options: MoveOptions): void", "Moves a component to a place (mm) and turns it (degrees about X, Y, Z).", `a.move(Q, { at: [20, 0, 20], rotate: [0, 0, 45] });`),
  m("Asm", "rename", "(component: Component | string, name: string): void", "Gives a component another name.", `a.rename(Q, "Hinge pin");`),
  m("Asm", "fix", "(component: Component | string, on?: boolean): void", "Fixes a component in place (false floats it).", `a.fix(Q);`),
  m("Asm", "suppress", "(component: Component | string, on?: boolean): void", "Suppresses a component (false brings it back).", `a.suppress(Q);`),
  m("Asm", "replace", "(component: Component | string, part: Part | Asm | string): Replaced", "Puts another part (or sub-assembly) in a component's place. Mates and patterns on faces the new part lacks are deleted and listed; the old part goes when nothing else uses it.", `const pin2 = a.newPart("Pin2");\nconst s2 = pin2.sketch("XY");\ns2.circle(0, 0, 5);\npin2.extrude(s2, 30);\nconst r = a.replace(Q, pin2);\nlog(r.lost);`),
  m("Asm", "build", "(): Promise<AsmBuildInfo>", "Solves the mates as the app does and weighs the assembly: placements, problems, mass, centre of mass, inertia. The solved places are kept.", `a.mate("coincident", P.ref(base.face("top")), Q.ref(body.face("bottom")));\nconst b = await a.build();\nlog(b.ok, b.mass, b.components[1].at);`),
  m("Asm", "interference", "(options?: { touch?: boolean }): Promise<Overlap[]>", "Components that overlap after the solve, with the shared volume (mm³); `touch` also lists pairs that only touch.", `const o = await a.interference();\nlog(o.length, "overlaps");`),
  m("Asm", "remove", "(component: Component | string): void", "Deletes a component with its mates; a part nothing uses goes too.", `a.remove(Q);`),
  m("Asm", "mate", "(type: MateType, a: MateRef, b: MateRef, value?: number | MateOptions): Made", "Mates two components' faces. Distance in mm, angle in degrees. The app solves mates when the macro ends.", `a.mate("coincident", P.ref(base.face("top")), Q.ref(body.face("bottom")));`),
  m("Asm", "pattern", "(seeds: Component | Component[], options: PatternOptions): Made", "Repeats components along a face's normal (linear) or about a round face's axis (circular).", `a.pattern(Q, { dir: P.ref(base.face(sides[1])), count: 3, spacing: 25 });`),
  m("Asm", "mates", "(): MateInfo[]", "Every mate.", `log(a.mates().length, "mates");`),
  m("Asm", "removeMate", "(key: string): void", "Deletes a mate by name or id.", `const mt = a.mate("parallel", P.ref(base.face("top")), Q.ref(body.face("top")));\na.removeMate(mt.name);`),
  m("Asm", "suppressMate", "(key: string, on?: boolean): void", "Suppresses a mate by name or id (false brings it back).", `const mt = a.mate("parallel", P.ref(base.face("top")), Q.ref(body.face("top")));\na.suppressMate(mt.name);`),
  m("Asm", "suppressPattern", "(key: string, on?: boolean): void", "Suppresses a component pattern by name or id: its copies are left out (false brings them back).", `const sp = a.pattern(Q, { dir: P.ref("@o:X"), count: 2, spacing: 30 });\na.suppressPattern(sp.name);`),
  m("Asm", "removePattern", "(key: string): void", "Deletes a component pattern by name or id; its seeds stay.", `const pt = a.pattern(Q, { dir: P.ref(base.face(sides[1])), count: 3, spacing: 25 });\na.removePattern(pt.name);`),
  m("Asm", "bom", "(): BomRow[]", "Bill of materials of the top level, patterns counted.", `for (const r of a.bom()) log(r.item, r.name, r.qty);`),
  m("Asm", "json", "(): Record<string, any>", "A copy of the assembly document.", `log(a.json().components.length, "components");`),
  m("Asm", "export", "(format: \"step\" | \"stl\" | \"3mf\", options?: ExportOptions): Promise<Exported>", "Makes a file of the whole assembly (patterns and sub-assemblies included), saved when the macro ends without an error.", `const f = await a.export("stl", { quality: "coarse" });\nlog(f.name);`),

  // ---------- component ----------
  p("Component", "id", "string", "Id in the assembly.", `log(Q.id);`, ro),
  p("Component", "name", "string", "Name, such as \"Pin<1>\".", `log(Q.name);`, ro),
  p("Component", "part", "string", "Name of its part.", `log(Q.part);`, ro),
  m("Component", "ref", "(face: FaceRef | string): MateRef", "A face of this component, for `mate` and `pattern`.", `const r = Q.ref(body.face("top"));\nlog(r.face);`),

  // ---------- drawing ----------
  p("Drawing", "of", "\"part\" | \"asm\"", "What the drawing shows.", `log(mc.drawing().of);`, ro),
  m("Drawing", "exportPdf", "(name?: string): Drawing", "Saves the drawing as PDF once its views are made (every sheet).", `mc.drawing().exportPdf("plate");`),
  m("Drawing", "exportDxf", "(name?: string): Drawing", "Saves the sheet as DXF (AutoCAD 2000) once its views are made.", `mc.drawing().exportDxf("plate");`),
  m("Drawing", "json", "(): Record<string, any>", "What will be made, as data.", `log(mc.drawing({ size: "A2" }).json().size);`),
  p("Drawing", "name", "string | null", "The drawing's name (null when not given).", `log(mc.drawing({ name: "Plate drawing" }).name);`, ro),
  p("Drawing", "projection", "\"first\" | \"third\"", "Projection of the sheets.", `log(mc.drawing().projection);`, ro),
  p("Drawing", "sheets", "SheetInfo[]", "The sheets: name, size and the names of the views on each.", `log(mc.drawing().sheets[0].views);`, ro),
  p("Drawing", "sheet", "string", "The sheet new views go on.", `log(mc.drawing().sheet);`, ro),
  m("Drawing", "view", "(name: string): DrawingView | null", "A view by name, on any sheet; null when there is none.", `const d = mc.drawing();\nlog(d.view("Drawing View1")?.kind);`),
  m("Drawing", "views", "(): DrawingView[]", "Every view on the current sheet.", `for (const v of mc.drawing().views()) log(v.name, v.kind);`),
  m("Drawing", "addSheet", "(options?: { size?: string }): Drawing", "Adds a sheet (same size unless given) and makes it current.", `mc.drawing().addSheet({ size: "A4" });`),
  m("Drawing", "useSheet", "(sheet: string | number): Drawing", "Makes a sheet current, by name or number (1 = the first).", `const d = mc.drawing();\nd.addSheet();\nd.useSheet(1);`),
  m("Drawing", "standard", "(): [DrawingView, DrawingView, DrawingView]", "Front, top and side lined up at a scale that fits; the sheet must be empty.", `const [front, top, side] = mc.drawing({ views: "none" }).standard();\nlog(top.name);`),
  m("Drawing", "modelView", "(orient: \"front\" | \"back\" | \"left\" | \"right\" | \"top\" | \"bottom\" | \"iso\", options?: ModelViewOptions): DrawingView", "A view of the model from one side. Without `at` it goes to free room on the sheet.", `mc.drawing({ views: "none" }).modelView("iso", { at: [300, 200], scale: "1:2", style: "shaded" });`),
  m("Drawing", "projected", "(of: DrawingView | string, side: \"right\" | \"left\" | \"above\" | \"below\", options?: { at?: V2; name?: string }): DrawingView", "A view projected from another, lined up with it on that side (by the sheet's projection).", `const d = mc.drawing({ views: "none" });\nconst f = d.modelView("front");\nd.projected(f, "right");`),
  m("Drawing", "section", "(of: DrawingView | string, options: SectionOptions): DrawingView", "A section view: a cutting line through a model point, across the view (\"h\") or up it (\"v\"). Takes the next free letter.", `const d = mc.drawing();\nconst cut = d.section("Drawing View1", { through: [50, 30, 10], dir: "v" });\nlog(cut.letter);`),
  m("Drawing", "detail", "(of: DrawingView | string, options: DetailOptions): DrawingView", "A detail view: a circle about a model point, drawn larger (twice the view's scale by default).", `const d = mc.drawing();\nd.detail("Drawing View1", { center: [100, 60, 20], radius: 10, scale: "2:1" });`),
  m("Drawing", "move", "(view: DrawingView | string, at: V2): Drawing", "Moves a view's centre to a sheet point; views projected from it come along.", `mc.drawing().move("Drawing View1", [120, 180]);`),
  m("Drawing", "setScale", "(view: DrawingView | string, scale: string | number | null): Drawing", "A model or detail view's own scale (\"1:2\", 2 = 2:1), or null for the sheet's.", `mc.drawing().setScale("Drawing View1", "1:5");`),
  m("Drawing", "remove", "(view: DrawingView | string): void", "Removes a view and the views made from it.", `mc.drawing().remove("Drawing View3");`),
  m("Drawing", "dimensions", "(view?: DrawingView | string): Drawing", "The model's dimensions, each once where it reads best; with a view, only those on it.", `mc.drawing().dimensions();`),
  m("Drawing", "note", "(text: string, at: V2): Drawing", "A note at a sheet point.", `mc.drawing().note("Break sharp edges", [30, 40]);`),
  m("Drawing", "balloons", "(view: DrawingView | string): Drawing", "Balloons on a view: one per item it shows (BOM items of an assembly).", `mc.drawing().balloons("Drawing View1");`),
  m("Drawing", "bom", "(options?: { mode?: \"top\" | \"parts\" }): Drawing", "A bill of materials at the title block: top-level components or every part. Drawings of assemblies only.", `const d = mc.drawing();\nif (d.of === "asm") d.bom({ mode: "parts" });`),
  m("Drawing", "setProps", "(props: { title?: string; number?: string; revision?: string; material?: string; author?: string; checked?: string; approved?: string; company?: string }): Drawing", "Title block fields.", `mc.drawing().setProps({ revision: "B", checked: "AD" });`),

  // ---------- drawing view ----------
  p("DrawingView", "name", "string", "Its name, as the drawing's tree shows it.", `log(mc.drawing().views()[0].name);`, ro),
  p("DrawingView", "kind", "\"model\" | \"projected\" | \"section\" | \"detail\" | \"aux\"", "What kind of view it is.", `log(mc.drawing().views()[1].kind);`, ro),
  p("DrawingView", "letter", "string | null", "A section's or detail's letter.", `log(mc.drawing().detail("Drawing View1", { center: [0, 0, 0], radius: 5 }).letter);`, ro),
  p("DrawingView", "sheet", "string | null", "The sheet it is on.", `log(mc.drawing().views()[0].sheet);`, ro),
  m("DrawingView", "move", "(at: V2): Drawing", "Moves its centre to a sheet point.", `mc.drawing().views()[0].move([100, 150]);`),
  m("DrawingView", "setScale", "(scale: string | number | null): Drawing", "Its own scale, or null for the sheet's.", `mc.drawing().views()[0].setScale(0.5);`),
  m("DrawingView", "remove", "(): void", "Removes it and the views made from it.", `mc.drawing().views()[2].remove();`),
  m("DrawingView", "dimensions", "(): Drawing", "The model's dimensions that fit on it.", `mc.drawing().views()[0].dimensions();`),
  m("DrawingView", "balloons", "(): Drawing", "Balloons on it.", `mc.drawing().views()[0].balloons();`),

  // ---------- values ----------
  p("BuildInfo", "ok", "boolean", "True when every feature built.", undefined, ro),
  p("BuildInfo", "errors", "BuildError[]", "Features that failed and why.", undefined, ro),
  p("BuildInfo", "volume", "number", "Volume, mm³.", undefined, ro),
  p("BuildInfo", "area", "number", "Surface area, mm².", undefined, ro),
  p("BuildInfo", "mass", "number | null", "Mass, kg (null without a material).", undefined, ro),
  p("BuildInfo", "com", "V3 | null", "Centre of mass, mm.", undefined, ro),
  p("BuildInfo", "box", "{ min: V3; max: V3 } | null", "Bounding box, mm.", undefined, ro),
  p("BuildInfo", "bodies", "number", "Solid bodies.", undefined, ro),
  p("BuildInfo", "inertia", "Inertia | null", "Mass moments of inertia, kg·mm² (null without a material).", undefined, ro),
  p("BuildInfo", "faces", "BuildFace[]", "Every face by name.", undefined, ro),
  p("BuildInfo", "edges", "BuildEdge[]", "Every edge by its two faces.", undefined, ro),
  p("PartProps", "title", "string", "Title.", undefined, opt),
  p("PartProps", "partNumber", "string", "Part number.", undefined, opt),
  p("PartProps", "description", "string", "Description.", undefined, opt),
  p("PartProps", "revision", "string", "Revision.", undefined, opt),
  p("PartProps", "author", "string", "Author.", undefined, opt),
  m("CustomProps", "get", "(name: string): string | null", "A custom property's value, or null."),
  m("CustomProps", "set", "(name: string, value: string | number): void", "Adds or changes a custom property."),
  m("CustomProps", "remove", "(name: string): void", "Removes a custom property."),
  m("CustomProps", "all", "(): Record<string, string>", "Every custom property."),
  p("Inertia", "atCom", "{ xx: number; yy: number; zz: number; xy: number; yz: number; zx: number }", "Moments (xx, yy, zz) and products (xy = ∫xy dm) at the centre of mass, along the part's axes.", undefined, ro),
  p("Inertia", "principal", "V3", "Principal moments, smallest first.", undefined, ro),
  p("Inertia", "axes", "[V3, V3, V3]", "Their axes.", undefined, ro),
  p("TableResult", "added", "string[]", "Configurations the table added.", undefined, ro),
  p("TableResult", "changed", "string[]", "Configurations the table changed.", undefined, ro),
  p("Driver", "name", "string", "\"D1@Sketch1\" for a sketch dimension, \"depth@Extrude1\" for a feature's value: `setDim` takes it.", undefined, ro),
  p("Driver", "value", "number", "Its value in mm or degrees.", undefined, ro),
  p("Driver", "unit", "\"mm\" | \"deg\"", "Unit of `value`.", undefined, ro),
  p("Driver", "expr", "string", "The expression it follows, when it has one.", undefined, { readonly: true, optional: true }),
  p("FaceFilter", "kind", "string | string[]", "plane, cylinder, cone, sphere, torus or other.", undefined, opt),
  p("FaceFilter", "normal", "V3", "Outward normal of a flat face, within `tol`.", undefined, opt),
  p("FaceFilter", "axis", "V3", "Axis of a round face, either way, within `tol`.", undefined, opt),
  p("FaceFilter", "radius", "number", "Radius of a round face, mm.", undefined, opt),
  p("FaceFilter", "feature", "string | Feature", "The feature that made the face.", undefined, opt),
  p("FaceFilter", "tol", "number", "Angle tolerance in degrees, default 1.", undefined, opt),
  p("MacroEvent", "kind", "\"open\" | \"save\" | \"vars\"", "open = the part has just opened, save = it is about to be saved (changes go into the file), vars = one of its variables changed.", undefined, ro),
  p("MacroEvent", "part", "string", "The part's name.", undefined, ro),
  p("MacroEvent", "file", "string", "The file it opened from or is saved to, when it has one.", undefined, { ...ro, ...opt }),
  p("MacroEvent", "vars", "string[]", "vars only: the names of the variables that changed (added, removed or given another value), sorted.", undefined, { ...ro, ...opt }),
  p("Measured", "distance", "number | null", "mm: between parallel planes, a plane and a parallel axis, two axes, or to a point; null where they meet.", undefined, ro),
  p("Measured", "angle", "number | null", "Degrees: between planes 0..180, with an axis 0..90; null with a point.", undefined, ro),
  p("SketchEntity", "id", "string", "Its id.", undefined, ro),
  p("SketchEntity", "type", "string", "point, line, circle, arc, ellipse, spline or text.", undefined, ro),
  p("SketchEntity", "construction", "boolean", "Construction geometry.", undefined, { readonly: true, optional: true }),
  p("SketchEntity", "at", "[number, number] | [number, number][]", "A point's place; a spline's points; where a text starts.", undefined, { readonly: true, optional: true }),
  p("SketchEntity", "points", "string[]", "End point ids of a line or arc; a spline's point ids.", undefined, { readonly: true, optional: true }),
  p("SketchEntity", "start", "[number, number]", "Where a line or arc starts.", undefined, { readonly: true, optional: true }),
  p("SketchEntity", "end", "[number, number]", "Where a line or arc ends.", undefined, { readonly: true, optional: true }),
  p("SketchEntity", "length", "number", "A line's length, mm.", undefined, { readonly: true, optional: true }),
  p("SketchEntity", "angle", "number", "A line's direction, an ellipse's major axis or a text's turn, degrees.", undefined, { readonly: true, optional: true }),
  p("SketchEntity", "centerPoint", "string", "Centre point id of a circle, arc or ellipse.", undefined, { readonly: true, optional: true }),
  p("SketchEntity", "center", "[number, number]", "Where that centre is.", undefined, { readonly: true, optional: true }),
  p("SketchEntity", "radius", "number", "Radius of a circle or arc, mm.", undefined, { readonly: true, optional: true }),
  p("SketchEntity", "radii", "[number, number]", "An ellipse's half axes, major first, mm.", undefined, { readonly: true, optional: true }),
  p("SketchEntity", "from", "number", "An arc's start angle, degrees.", undefined, { readonly: true, optional: true }),
  p("SketchEntity", "to", "number", "An arc's end angle, degrees.", undefined, { readonly: true, optional: true }),
  p("SketchEntity", "closed", "boolean", "A closed spline.", undefined, { readonly: true, optional: true }),
  p("SketchEntity", "text", "string", "A text's text.", undefined, { readonly: true, optional: true }),
  p("SketchEntity", "height", "number", "A text's capital height, mm.", undefined, { readonly: true, optional: true }),
  p("SketchRelation", "id", "string", "Its id, for `removeRelation`.", undefined, ro),
  p("SketchRelation", "type", "string", "horizontal, coincident, onCurve, tangent and so on.", undefined, ro),
  p("SketchRelation", "items", "string[]", "The points and curves it holds.", undefined, ro),
  p("SketchDimension", "name", "string", "\"D1@Sketch1\": `setDim` and `removeDimension` take it.", undefined, ro),
  p("SketchDimension", "type", "string", "distance, hdistance, vdistance, radius, diameter or angle.", undefined, ro),
  p("SketchDimension", "items", "string[]", "What it measures.", undefined, ro),
  p("SketchDimension", "value", "number", "mm, or degrees for an angle.", undefined, ro),
  p("SketchDimension", "expr", "string", "The expression it follows, when it has one.", undefined, { readonly: true, optional: true }),
  p("SketchDimension", "driven", "boolean", "Only reads the size.", undefined, { readonly: true, optional: true }),
  p("SketchStatus", "state", "\"fully\" | \"under\" | \"over\" | \"conflict\"", "How defined the sketch is.", undefined, ro),
  p("SketchStatus", "dof", "number", "Degrees of freedom left.", undefined, ro),
  p("SketchStatus", "free", "string[]", "Points and curves that can still move.", undefined, ro),
  p("TextOptions", "angle", "Num", "Turn of the text, degrees.", undefined, opt),
  p("TextOptions", "font", "\"sans\" | \"serif\" | \"mono\"", "Font (sans by default).", undefined, opt),
  p("TextOptions", "bold", "boolean", "Bold.", undefined, opt),
  p("TextOptions", "italic", "boolean", "Italic.", undefined, opt),
  p("BuildFace", "name", "string", "Face name, usable as a FaceRef's `face`.", undefined, ro),
  p("BuildFace", "kind", "string", "plane, cylinder, cone, sphere, torus or other.", undefined, ro),
  p("BuildFace", "feature", "string | null", "Name of the feature that made the face.", undefined, ro),
  p("BuildFace", "area", "number", "Area, mm².", undefined, ro),
  p("BuildFace", "point", "V3", "A flat face's centre of area, the middle of a round face's axis, a sphere's centre (mm).", undefined, ro),
  p("BuildFace", "axis", "V3", "Axis direction of a round face.", undefined, { readonly: true, optional: true }),
  p("BuildFace", "normal", "V3", "Outward normal of a flat face.", undefined, { readonly: true, optional: true }),
  p("BuildFace", "radius", "number", "Radius of a round face, mm.", undefined, { readonly: true, optional: true }),
  p("BuildEdge", "faces", "[string, string]", "The two faces that meet there.", undefined, ro),
  p("BuildEdge", "kind", "string", "line, circle or other.", undefined, ro),
  p("BuildEdge", "length", "number", "Length, mm.", undefined, ro),
  p("BuildEdge", "radius", "number", "Radius of a round edge, mm.", undefined, { readonly: true, optional: true }),
  p("BuildError", "feature", "string", "Feature name.", undefined, ro),
  p("BuildError", "message", "string", "What went wrong.", undefined, ro),
  p("FeatureInfo", "id", "string", "Id.", undefined, ro),
  p("FeatureInfo", "name", "string", "Name.", undefined, ro),
  p("FeatureInfo", "type", "string", "Type.", undefined, ro),
  p("FeatureInfo", "suppressed", "boolean", "Suppressed.", undefined, ro),
  p("VarInfo", "name", "string", "Name.", undefined, ro),
  p("VarInfo", "expr", "string", "Expression as typed.", undefined, ro),
  p("VarInfo", "value", "number", "Value, mm or degrees.", undefined, ro),
  p("Selection", "faces", "FaceRef[]", "Picked faces.", undefined, ro),
  p("Selection", "edges", "EdgeRef[]", "Picked edges.", undefined, ro),
  p("Mark", "n", "number", "Its number, from 1.", undefined, ro),
  p("Mark", "kind", "\"point\" | \"circle\" | \"line\" | \"rect\" | \"stroke\" | \"region\" | \"picture\"", "What was drawn: a point is one clicked spot, numbered in the order clicked; a region is a loop drawn round part of the model; a picture is a photo or sketch put on a face.", undefined, ro),
  p("Mark", "face", "string", "The face it lies on, by name (a region's largest face).", undefined, ro),
  p("Mark", "feature", "string | null", "The feature that made that face.", undefined, ro),
  p("Mark", "flat", "boolean", "The face is flat, so the sketch-frame values are there.", undefined, ro),
  p("Mark", "at", "[number, number]", "Point, circle centre or rectangle middle in the face's sketch frame, mm.", undefined, { readonly: true, optional: true }),
  p("Mark", "r", "number", "Circle radius, mm.", undefined, { readonly: true, optional: true }),
  p("Mark", "w", "number", "Rectangle width along the sketch X, mm.", undefined, { readonly: true, optional: true }),
  p("Mark", "h", "number", "Rectangle height along the sketch Y, mm.", undefined, { readonly: true, optional: true }),
  p("Mark", "uv", "[number, number][]", "Line or free-line points in the face's sketch frame, mm.", undefined, { readonly: true, optional: true }),
  p("Mark", "normal", "V3", "A point's outward face normal in part coordinates (points only).", undefined, { readonly: true, optional: true }),
  p("Mark", "faces", "{ face: string; feature: string | null; share: number }[]", "A region's faces with their share of what the loop saw, the largest first (regions only).", undefined, { readonly: true, optional: true }),
  p("Mark", "picture", "{ image: number; name: string; w: number; h: number }", "A picture mark's picture: which of the pictures sent with the request it is (from 1), its file name and size in px (pictures only).", undefined, { readonly: true, optional: true }),
  p("Mark", "box", "[V3, V3]", "A region's box in part coordinates, [min, max], mm (regions only).", undefined, { readonly: true, optional: true }),
  p("Mark", "points", "V3[]", "The mark's points in part coordinates, mm (a region's middle).", undefined, ro),
  p("ExportOptions", "name", "string", "File name (the part's or assembly's name by default); the extension is added.", undefined, opt),
  p("ExportOptions", "quality", "\"coarse\" | \"fine\" | \"xfine\"", "Mesh quality of STL and 3MF (fine).", undefined, opt),
  p("Exported", "name", "string", "The file name.", undefined, ro),
  p("Exported", "size", "number", "Its size in bytes.", undefined, ro),
  p("TextFile", "name", "string", "The file name.", undefined, ro),
  p("TextFile", "text", "string", "Its text.", undefined, ro),
  p("ValueOptions", "unit", "\"mm\" | \"deg\" | \"none\"", "What the answer is: a length (mm, default), an angle (degrees) or a plain number.", undefined, opt),
  p("ValueOptions", "min", "number", "Smallest answer taken.", undefined, opt),
  p("ValueOptions", "max", "number", "Largest answer taken.", undefined, opt),
  p("PickOptions", "kind", "\"face\" | \"edge\" | \"any\"", "What to pick (face).", undefined, opt),
  p("PickOptions", "count", "number", "How many at most (1); Done takes fewer.", undefined, opt),
  p("ExtrudeOptions", "depth", "Num", "Depth (blind and mid).", undefined, opt),
  p("ExtrudeOptions", "end", "\"blind\" | \"through\" | \"mid\"", "End: blind (default for extrude), through all (default for cut) or both ways from the sketch.", undefined, opt),
  p("ExtrudeOptions", "flip", "boolean", "The other way.", undefined, opt),
  p("ExtrudeOptions", "merge", "boolean", "false: a new body instead of joining (extrude only).", undefined, opt),
  p("ExtrudeOptions", "name", "string", "Feature name.", undefined, opt),
  p("RevolveOptions", "axis", "\"X\" | \"Y\" | \"Z\" | string", "Axis, or a line id of the sketch.", undefined, opt),
  p("RevolveOptions", "angle", "Num", "Angle, degrees (360).", undefined, opt),
  p("RevolveOptions", "cut", "boolean", "Cut instead of add.", undefined, opt),
  p("RevolveOptions", "name", "string", "Feature name.", undefined, opt),
  p("PlaneOptions", "base", "Plane", "The plane or face it is offset from (XY).", undefined, opt),
  p("PlaneOptions", "offset", "Num", "Offset, mm (10).", undefined, opt),
  p("PlaneOptions", "name", "string", "Feature name.", undefined, opt),
  p("HoleOptions", "kind", "\"simple\" | \"clear\" | \"tapped\" | \"cbore\" | \"csink\"", "Hole type (clear with a size, else simple).", undefined, opt),
  p("HoleOptions", "size", "string", "Size from the hole table: \"M6\", \"M8x1\", \"1/4-20 UNC\".", undefined, opt),
  p("HoleOptions", "fit", "\"close\" | \"normal\" | \"loose\"", "Clearance fit (normal).", undefined, opt),
  p("HoleOptions", "diameter", "Num", "Drill diameter, mm (from the size when given).", undefined, opt),
  p("HoleOptions", "depth", "Num", "Depth, mm; a tapped hole must reach past its thread.", undefined, opt),
  p("HoleOptions", "end", "\"blind\" | \"through\" | \"next\"", "End (blind with a depth, else through all).", undefined, opt),
  p("HoleOptions", "flat", "boolean", "Flat bottom instead of a drill point.", undefined, opt),
  p("HoleOptions", "flip", "boolean", "Drill the other way.", undefined, opt),
  p("HoleOptions", "name", "string", "Feature name.", undefined, opt),
  p("LinearPatternOptions", "dir", "\"X\" | \"Y\" | \"Z\" | EdgeRef | Face | Feature", "First direction: an axis, a straight edge, a flat face's normal or an axis feature."),
  p("LinearPatternOptions", "count", "number", "Instances along it, the seed included."),
  p("LinearPatternOptions", "spacing", "Num", "Distance between instances, mm (10).", undefined, opt),
  p("LinearPatternOptions", "flip", "boolean", "The other way.", undefined, opt),
  p("LinearPatternOptions", "dir2", "\"X\" | \"Y\" | \"Z\" | EdgeRef | Face | Feature", "Second direction.", undefined, opt),
  p("LinearPatternOptions", "count2", "number", "Instances along the second direction.", undefined, opt),
  p("LinearPatternOptions", "spacing2", "Num", "Spacing along the second direction, mm.", undefined, opt),
  p("LinearPatternOptions", "flip2", "boolean", "Second direction the other way.", undefined, opt),
  p("LinearPatternOptions", "skip", "string[]", "Instances left out: \"i\" or \"i,j\" counted from the seed (0).", undefined, opt),
  p("LinearPatternOptions", "name", "string", "Feature name.", undefined, opt),
  p("CircularPatternOptions", "axis", "\"X\" | \"Y\" | \"Z\" | EdgeRef | Face | Feature", "Axis: a world axis, a straight edge, a round face or an axis feature."),
  p("CircularPatternOptions", "count", "number", "Instances, the seed included."),
  p("CircularPatternOptions", "angle", "Num", "Total angle (equal) or angle between instances, degrees (360).", undefined, opt),
  p("CircularPatternOptions", "equal", "boolean", "Spread over the angle (true).", undefined, opt),
  p("CircularPatternOptions", "flip", "boolean", "The other way round.", undefined, opt),
  p("CircularPatternOptions", "skip", "string[]", "Instances left out, \"1\" = first copy.", undefined, opt),
  p("CircularPatternOptions", "name", "string", "Feature name.", undefined, opt),
  p("HelixOptions", "pitch", "Num", "Height per turn, mm.", undefined, opt),
  p("HelixOptions", "revs", "Num", "Turns.", undefined, opt),
  p("HelixOptions", "height", "Num", "Height, mm.", undefined, opt),
  p("HelixOptions", "taper", "Num", "Taper angle, degrees.", undefined, opt),
  p("HelixOptions", "start", "Num", "Start angle, degrees.", undefined, opt),
  p("HelixOptions", "clockwise", "boolean", "Clockwise turns.", undefined, opt),
  p("HelixOptions", "reverse", "boolean", "Up the other side of the sketch.", undefined, opt),
  p("HelixOptions", "name", "string", "Feature name.", undefined, opt),
  p("SweepOptions", "cut", "boolean", "Cut instead of add.", undefined, opt),
  p("SweepOptions", "orient", "\"follow\" | \"normal\"", "Profile turns with the path (follow) or keeps its direction.", undefined, opt),
  p("SweepOptions", "twist", "Num", "Turn along the path, degrees.", undefined, opt),
  p("SweepOptions", "merge", "boolean", "false: a new body.", undefined, opt),
  p("SweepOptions", "name", "string", "Feature name.", undefined, opt),
  p("LoftOptions", "cut", "boolean", "Cut instead of add.", undefined, opt),
  p("LoftOptions", "ruled", "boolean", "Straight between profiles.", undefined, opt),
  p("LoftOptions", "close", "boolean", "Join the last profile back to the first.", undefined, opt),
  p("LoftOptions", "merge", "boolean", "false: a new body.", undefined, opt),
  p("LoftOptions", "name", "string", "Feature name.", undefined, opt),
  p("ThreadOptions", "size", "string", "Size from the thread table: \"M10\", \"M8x1\".", undefined, opt),
  p("ThreadOptions", "diameter", "Num", "Major diameter, mm, without a size.", undefined, opt),
  p("ThreadOptions", "pitch", "Num", "Pitch, mm (from the size).", undefined, opt),
  p("ThreadOptions", "length", "Num", "Length, mm (absent: to the face's end).", undefined, opt),
  p("ThreadOptions", "internal", "boolean", "Inside thread (in a hole); outside by default.", undefined, opt),
  p("ThreadOptions", "modelled", "boolean", "Cut the thread into the part.", undefined, opt),
  p("ThreadOptions", "chamfer", "Num", "End chamfer of a modelled thread, mm.", undefined, opt),
  p("ThreadOptions", "name", "string", "Feature name.", undefined, opt),
  p("DrawingOptions", "of", "\"part\" | \"asm\"", "What to draw (the assembly when one is open).", undefined, opt),
  p("DrawingOptions", "size", "\"A4\" | \"A3\" | \"A2\" | \"A1\" | \"A0\" | \"ANSI A\" | \"ANSI B\" | \"ANSI C\" | \"ANSI D\" | \"ANSI E\"", "Sheet size (A3).", undefined, opt),
  p("DrawingOptions", "format", "\"iso\" | \"ansi\" | \"gost\"", "Title block (ANSI for ANSI sizes, else ISO).", undefined, opt),
  p("DrawingOptions", "projection", "\"first\" | \"third\"", "Projection (third for ANSI, else first).", undefined, opt),
  p("DrawingOptions", "views", "\"standard\" | \"none\"", "Front, top and side, or an empty sheet.", undefined, opt),
  p("DrawingOptions", "name", "string", "Drawing name.", undefined, opt),
  p("DrawingOptions", "title", "string", "Title block: title.", undefined, opt),
  p("DrawingOptions", "number", "string", "Title block: drawing number.", undefined, opt),
  p("DrawingOptions", "material", "string", "Title block: material.", undefined, opt),
  p("DrawingOptions", "author", "string", "Title block: drawn by.", undefined, opt),
  p("SheetInfo", "name", "string", "Sheet name (\"Sheet1\").", undefined, ro),
  p("SheetInfo", "size", "string", "Sheet size.", undefined, ro),
  p("SheetInfo", "views", "string[]", "Names of the views on it.", undefined, ro),
  p("ModelViewOptions", "at", "V2", "Centre on the sheet, mm (free room when left out).", undefined, opt),
  p("ModelViewOptions", "scale", "string | number", "Own scale: \"1:2\", or 2 = 2:1.", undefined, opt),
  p("ModelViewOptions", "style", "\"hlv\" | \"hlr\" | \"wire\" | \"shaded\" | \"shadedEdges\"", "Hidden lines visible, removed, wireframe, shaded.", undefined, opt),
  p("ModelViewOptions", "name", "string", "View name (the app's next one when left out).", undefined, opt),
  p("SectionOptions", "through", "V3", "Model point the cutting line goes through, mm.", undefined),
  p("SectionOptions", "dir", "\"h\" | \"v\"", "Cutting line across the view (h, default) or up it (v).", undefined, opt),
  p("SectionOptions", "side", "\"right\" | \"left\" | \"above\" | \"below\"", "Where the section goes (below for h, right for v).", undefined, opt),
  p("SectionOptions", "at", "V2", "Centre on the sheet, mm.", undefined, opt),
  p("SectionOptions", "name", "string", "View name.", undefined, opt),
  p("DetailOptions", "center", "V3", "Model point at the circle's centre, mm.", undefined),
  p("DetailOptions", "radius", "number", "Circle radius, model mm.", undefined),
  p("DetailOptions", "scale", "string | number", "Scale (twice the view's by default).", undefined, opt),
  p("DetailOptions", "at", "V2", "Centre on the sheet, mm (free room when left out).", undefined, opt),
  p("DetailOptions", "name", "string", "View name.", undefined, opt),
  p("InsertOptions", "at", "V3", "Place, mm.", undefined, opt),
  p("InsertOptions", "rotate", "V3", "Turn about X, Y, Z, degrees.", undefined, opt),
  p("InsertOptions", "fixed", "boolean", "Fixed (the first component is).", undefined, opt),
  p("InsertOptions", "name", "string", "Component name.", undefined, opt),
  p("MoveOptions", "at", "V3", "Place, mm.", undefined, opt),
  p("MoveOptions", "rotate", "V3", "Turn about X, Y, Z, degrees.", undefined, opt),
  p("MateOptions", "value", "number", "Distance (mm) or angle (degrees).", undefined, opt),
  p("MateOptions", "flip", "boolean", "The other side.", undefined, opt),
  p("MateOptions", "align", "\"aligned\" | \"anti\"", "Normals the same way or opposite.", undefined, opt),
  p("MateOptions", "name", "string", "Mate name.", undefined, opt),
  p("PatternOptions", "dir", "MateRef", "A face: its normal (linear) or a round face's axis (circular).", undefined, ro),
  p("PatternOptions", "kind", "\"linear\" | \"circular\"", "Kind (linear).", undefined, opt),
  p("PatternOptions", "count", "number", "Instances with the seed, 2 to 1000 (2).", undefined, opt),
  p("PatternOptions", "spacing", "number", "Step, mm or degrees.", undefined, opt),
  p("PatternOptions", "equal", "boolean", "Circular: spread evenly over the spacing.", undefined, opt),
  p("PatternOptions", "flip", "boolean", "The other way.", undefined, opt),
  p("PatternOptions", "name", "string", "Pattern name.", undefined, opt),
  p("PartInfo", "key", "string", "Key in the assembly.", undefined, ro),
  p("PartInfo", "name", "string", "Name.", undefined, ro),
  p("PartInfo", "uses", "number", "Components that use it.", undefined, ro),
  p("ComponentInfo", "id", "string", "Id.", undefined, ro),
  p("ComponentInfo", "name", "string", "Name.", undefined, ro),
  p("ComponentInfo", "part", "string", "Part name.", undefined, ro),
  p("ComponentInfo", "fixed", "boolean", "Fixed.", undefined, ro),
  p("ComponentInfo", "suppressed", "boolean", "Suppressed.", undefined, ro),
  p("ComponentInfo", "at", "V3", "Place, mm.", undefined, ro),
  p("MateInfo", "id", "string", "Id.", undefined, ro),
  p("MateInfo", "name", "string", "Name.", undefined, ro),
  p("MateInfo", "type", "MateType", "Type.", undefined, ro),
  p("MateInfo", "a", "MateRef", "First face.", undefined, ro),
  p("MateInfo", "b", "MateRef", "Second face.", undefined, ro),
  p("MateInfo", "suppressed", "boolean", "Suppressed.", undefined, ro),
  p("PartInfo", "sub", "boolean", "A sub-assembly, not a part.", undefined, ro),
  p("AsmBuildInfo", "ok", "boolean", "Every mate holds and every part built.", undefined, ro),
  p("AsmBuildInfo", "problems", "{ mate: string; why: \"conflict\" | \"missing\" }[]", "Mates the solve could not satisfy, or whose faces are gone.", undefined, ro),
  p("AsmBuildInfo", "refound", "string[]", "Mates whose face, edge or vertex was gone under its name and was found again where it was seen last (the references are moved there).", undefined, ro),
  p("AsmBuildInfo", "errors", "{ part: string; message: string }[]", "Parts that failed to build.", undefined, ro),
  p("AsmBuildInfo", "free", "number", "Degrees of freedom left.", undefined, ro),
  p("AsmBuildInfo", "components", "{ name: string; at: V3; rotate: V3; fixed: boolean; suppressed: boolean }[]", "Top-level components where the solve put them (mm, degrees about X, Y, Z).", undefined, ro),
  p("AsmBuildInfo", "instances", "number", "Components counted: pattern copies and parts inside sub-assemblies too, suppressed ones left out.", undefined, ro),
  p("AsmBuildInfo", "volume", "number", "mm³.", undefined, ro),
  p("AsmBuildInfo", "mass", "number | null", "kg; null when some part has no material.", undefined, ro),
  p("AsmBuildInfo", "com", "V3 | null", "Centre of mass, mm (of volume when a part has no material).", undefined, ro),
  p("AsmBuildInfo", "box", "{ min: V3; max: V3 } | null", "Bounding box, mm.", undefined, ro),
  p("AsmBuildInfo", "inertia", "Inertia | null", "Moments of inertia, kg·mm², along the assembly's axes; null without a mass.", undefined, ro),
  p("AsmBuildInfo", "unweighed", "string[]", "Parts with no material.", undefined, ro),
  p("Overlap", "a", "string", "First component.", undefined, ro),
  p("Overlap", "b", "string", "Second component.", undefined, ro),
  p("Overlap", "volume", "number", "Shared volume, mm³ (0 = they touch).", undefined, ro),
  p("StudyItem", "name", "string", "As on the Simulation tab (\"Fixed support 1\").", undefined, ro),
  p("StudyItem", "type", "string", "fixed, sliding, force, pressure, gravity, temp, conv, rad, heat, …", undefined, ro),
  p("StudyBrief", "name", "string", "The study's name.", undefined, ro),
  p("StudyBrief", "kind", "string", "static, modal, buckling, thermal or flow.", undefined, ro),
  p("StudyBrief", "supports", "number", "How many supports (thermal: cooling items).", undefined, ro),
  p("StudyBrief", "loads", "number", "How many loads (thermal: heat items).", undefined, ro),
  p("StudySettings", "passes", "number", "Passes, 1 to 6.", undefined, opt),
  p("StudySettings", "modes", "number", "Modes to find (modal, buckling).", undefined, opt),
  p("StudySettings", "ambient", "number", "Air temperature, °C (thermal).", undefined, opt),
  p("StudySettings", "accuracy", "number", "Stop once the energy changes less than this, %.", undefined, opt),
  p("StudyResult", "study", "string", "The study's name.", undefined, ro),
  p("StudyResult", "kind", "\"static\" | \"modal\" | \"buckling\" | \"thermal\"", "What was worked out.", undefined, ro),
  p("StudyResult", "passes", "number", "Passes run.", undefined, ro),
  p("StudyResult", "converged", "boolean", "Whether the last pass met the accuracy target.", undefined, ro),
  p("StudyResult", "errorPct", "number | null", "Error estimate of the last pass, % (null = not known).", undefined, ro),
  p("StudyResult", "seconds", "number", "How long the solve took.", undefined, ro),
  p("StudyResult", "maxStress", "number", "Static: highest von Mises stress, MPa.", undefined, { optional: true, readonly: true }),
  p("StudyResult", "maxDisplacement", "number", "Static: highest displacement, mm.", undefined, { optional: true, readonly: true }),
  p("StudyResult", "safetyFactor", "number | null", "Static: yield strength over the highest stress (null without a yield strength).", undefined, { optional: true, readonly: true }),
  p("StudyResult", "reaction", "V3", "Static: the supports' total force, N.", undefined, { optional: true, readonly: true }),
  p("StudyResult", "cases", "{ name: string; maxStress: number; maxDisplacement: number; safetyFactor: number | null }[]", "Static with load cases: each case's own results.", undefined, { optional: true, readonly: true }),
  p("StudyResult", "frequencies", "number[]", "Modal: natural frequencies, lowest first, Hz.", undefined, { optional: true, readonly: true }),
  p("StudyResult", "rigidModes", "number", "Modal: rigid motions the supports leave free.", undefined, { optional: true, readonly: true }),
  p("StudyResult", "massKg", "number", "Modal: the part's mass, kg.", undefined, { optional: true, readonly: true }),
  p("StudyResult", "factors", "number[]", "Buckling: load factors, lowest first (the loads × factor buckle the part).", undefined, { optional: true, readonly: true }),
  p("StudyResult", "reversed", "number | null", "Buckling: the lowest factor with the loads turned round, when no factor is positive.", undefined, { optional: true, readonly: true }),
  p("StudyResult", "maxTemp", "number", "Thermal: highest temperature, °C.", undefined, { optional: true, readonly: true }),
  p("StudyResult", "minTemp", "number", "Thermal: lowest temperature, °C.", undefined, { optional: true, readonly: true }),
  p("StudyResult", "heatIn", "number", "Thermal: heat put in, W.", undefined, { optional: true, readonly: true }),
  p("StudyResult", "time", "number", "Thermal warm-up: its end time, s (the temperatures are at that time).", undefined, { optional: true, readonly: true }),
  p("Replaced", "lost", "string[]", "Mates and patterns deleted because their faces are gone.", undefined, ro),
  p("BomRow", "item", "number", "Item number.", undefined, ro),
  p("BomRow", "name", "string", "Part name.", undefined, ro),
  p("BomRow", "qty", "number", "Quantity.", undefined, ro),
  p("Made", "id", "string", "Id.", undefined, ro),
  p("Made", "name", "string", "Name.", undefined, ro),
  p("Made", "type", "string", "Type.", undefined, ro),
];

/** Type aliases the declarations start with. */
export const ALIASES = `/** A length (mm) or angle (degrees) as a number, or text with a unit or variables: "2 in", "W / 2". */
type Num = number | string;
type V3 = [number, number, number];
/** A point on a drawing sheet, mm from its bottom-left corner. */
type V2 = [number, number];
/** A face by name: \`feature.face("top")\`. */
interface FaceRef { face: string }
/** An edge by the two faces that meet there: \`feature.edges()\`, \`part.edge(a, b)\`. */
interface EdgeRef { faces: [string, string] }
/** A face of a component: \`component.ref(face)\`. */
interface MateRef { comp: string; face: string }
/** Where a sketch goes: a standard plane, a flat face or a plane feature. */
type Plane = "XY" | "XZ" | "YZ" | FaceRef | Feature;
/** A face: a FaceRef or a face name. */
type Face = FaceRef | string;
type MateType = "coincident" | "parallel" | "perpendicular" | "tangent" | "concentric" | "distance" | "angle" | "lock";`;

/** Members of an owner, a sketch's inherited Feature members after its own. */
export function membersOf(owner: Owner): ApiMember[] {
  const own = API.filter(x => x.owner === owner);
  return owner === "Sketch" ? [...own, ...API.filter(x => x.owner === "Feature")] : own;
}

/** The return type of a method signature, or a property's type. */
export function typeOf(x: ApiMember): string {
  if (x.kind === "prop") return x.sig;
  let depth = 0;
  for (let i = 0; i < x.sig.length; i++) {
    const c = x.sig[i];
    if (c === "(" || c === "[" || c === "{" || c === "<") depth++;
    else if (c === ")" || c === "]" || c === "}" || c === ">") { depth--; if (depth === 0 && c === ")") return x.sig.slice(i + 1).replace(/^\s*:\s*/, ""); }
  }
  return "void";
}

/** How a member reads in a list: `extrude(sketch, depth?): Feature`. */
export function shortSig(x: ApiMember) {
  return x.kind === "prop" ? `${x.name}: ${x.sig}` : `${x.name}${x.sig}`;
}

const jsdoc = (s: string, pad: string) => `${pad}/** ${s.replace(/\*\//g, "*\\/")} */\n`;

/** The TypeScript declarations of the API (FR-SC-091). */
export function declarations(): string {
  const out = [`// MöbiusCAD macro API ${"v1"}: declarations for editors. Plain numbers are mm and degrees.`, ALIASES, ""];
  const iface = (o: Owner, ext = "") => {
    const name = o === "Asm" ? "Asm" : o;
    out.push(`interface ${name}${ext} {`);
    for (const x of API.filter(y => y.owner === o)) {
      out.push(jsdoc(x.doc, "  ").trimEnd());
      out.push(x.kind === "prop" ? `  ${x.readonly ? "readonly " : ""}${x.name}${x.optional ? "?" : ""}: ${x.sig};` : `  ${x.name}${x.sig};`);
    }
    out.push("}", "");
  };
  for (const s of SECTIONS) if (s.owner !== "global") iface(s.owner, s.owner === "Sketch" ? " extends Feature" : "");
  for (const v of VALUES) iface(v);
  for (const x of API.filter(y => y.owner === "global")) {
    out.push(jsdoc(x.doc, "").trimEnd());
    out.push(x.kind === "prop" ? `declare const ${x.name}: ${x.sig};` : `declare function ${x.name}${x.sig};`);
  }
  return out.join("\n") + "\n";
}

/** The reference page (docs/scripting-api.md, FR-SC-090). */
export function reference(): string {
  const out: string[] = [
    "# MöbiusCAD macro API",
    "",
    "Macros are JavaScript run from **File ▸ Macros…**. A macro changes a copy of the open part or assembly and the app takes the copy as one undo step when the macro ends without an error; an error leaves the document as it was. Plain numbers are millimetres and degrees; a text value may carry a unit (`\"2 in\"`, `\"30 deg\"`) or name global variables (`\"W / 2\"`) and then stays an expression in the document. `await` works at the top level.",
    "",
    "Macros run in a sandbox: no network, no storage, no other windows, no `import`. A run stops after 60 seconds of its own time (time spent building the model does not count).",
    "",
    "This page is made from `src/script/apiDocs.ts`; the same table gives the editor's completion and [mc.d.ts](mc.d.ts) for other editors. Every example below runs in the unit tests, after one of these two starts:",
    "",
    "Part examples (`Globals`, `mc`, `Part`, `Feature`, `Sketch`, `Drawing`):",
    "",
    "```js", PRELUDE.part, "```",
    "",
    "Assembly examples (`Assembly`, `Component`):",
    "",
    "```js", PRELUDE.asm, "```",
    "",
    "Vault examples (`mc.vault`), with a vault open:",
    "",
    "```js", PRELUDE.vault, "```",
    "",
  ];
  for (const s of SECTIONS) {
    out.push(`## ${s.title}`, "", s.intro, "");
    for (const x of membersOf(s.owner).filter(y => y.owner === s.owner)) {
      out.push(`### ${s.owner === "global" ? "" : `${s.title === "Assembly" ? "asm" : s.title === "mc" ? "mc" : s.title.toLowerCase()}.`}${x.name}`, "", "```ts", x.kind === "prop" ? `${x.readonly ? "readonly " : ""}${x.name}: ${x.sig}` : `${x.name}${x.sig}`, "```", "", x.doc, "");
      if (x.ex) out.push("```js", x.ex, "```", "");
    }
  }
  out.push("## Values", "", "Plain objects the API gives back or takes as options.", "", ALIASES.split("\n").filter(l => !l.startsWith("/**")).map(l => `- \`${l.replace(/;$/, "")}\``).join("\n"), "");
  for (const v of VALUES) {
    out.push(`### ${v}`, "", "| Name | Type | |", "|---|---|---|");
    for (const x of API.filter(y => y.owner === v)) out.push(`| \`${x.name}${x.optional ? "?" : ""}\` | \`${x.sig.replace(/\|/g, "\\|")}\` | ${x.doc} |`);
    out.push("");
  }
  return out.join("\n");
}
