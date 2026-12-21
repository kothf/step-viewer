# MöbiusCAD macro API

Macros are JavaScript run from **File ▸ Macros…**. A macro changes a copy of the open part or assembly and the app takes the copy as one undo step when the macro ends without an error; an error leaves the document as it was. Plain numbers are millimetres and degrees; a text value may carry a unit (`"2 in"`, `"30 deg"`) or name global variables (`"W / 2"`) and then stays an expression in the document. `await` works at the top level.

Macros run in a sandbox: no network, no storage, no other windows, no `import`. A run stops after 60 seconds of its own time (time spent building the model does not count).

This page is made from `src/script/apiDocs.ts`; the same table gives the editor's completion and [mc.d.ts](mc.d.ts) for other editors. Every example below runs in the unit tests, after one of these two starts:

Part examples (`Globals`, `mc`, `Part`, `Feature`, `Sketch`, `Drawing`):

```js
const p = mc.newPart("Plate");
const s = p.sketch("XY");
const sides = s.rect(0, 0, 100, 60);
const plate = p.extrude(s, 20);
```

Assembly examples (`Assembly`, `Component`):

```js
const a = mc.newAsm("Pin joint");
const plate = a.newPart("Plate");
let s = plate.sketch("XY");
const sides = s.rect(0, 0, 100, 60);
const base = plate.extrude(s, 20);
const pin = a.newPart("Pin");
s = pin.sketch("XY");
s.circle(0, 0, 4);
const body = pin.extrude(s, 30);
const P = a.insert(plate);
const Q = a.insert(pin, { at: [0, 0, 20] });
```

Vault examples (`mc.vault`), with a vault open:

```js
const v = mc.vault;
if (!v) throw new Error("Open a vault first");
```

## Globals

Names every macro can use without asking for them.

### mc

```ts
readonly mc: Mc
```

The app.

```js
log(mc.version);
```

### part

```ts
readonly part: Part | null
```

The part open when the run started (null with an assembly or nothing open). The same object as `mc.part` was then.

```js
if (!part) log("No part was open");
```

### log

```ts
log(...values: unknown[]): void
```

Writes the values to the console, separated by spaces. Objects are written as JSON.

```js
log("Width:", 100, "mm");
```

## mc

The app: the open part or assembly, new documents, the selection, a drawing.

### mc.apiVersion

```ts
readonly apiVersion: number
```

Version of this API (1). It goes up only when a script written for it would stop working.

```js
log(mc.apiVersion);
```

### mc.version

```ts
readonly version: string
```

The app's version, such as "1.900.0".

```js
log("MöbiusCAD", mc.version);
```

### mc.units

```ts
readonly units: string
```

The length unit of the part or assembly ("mm" for a new one). Numbers in the API are always mm.

```js
log(mc.units);
```

### mc.part

```ts
readonly part: Part | null
```

The part the run works on: the open one or the one `mc.newPart()` made; null when there is none.

```js
const q = mc.part ?? mc.newPart("Bracket");
log(q.name);
```

### mc.asm

```ts
readonly asm: Asm | null
```

The assembly the run works on: the open one or the one `mc.newAsm()` made; null when there is none.

```js
if (!mc.asm) log("No assembly is open");
```

### mc.newPart

```ts
newPart(name?: string): Part
```

Starts a new part (default name "Part1"). It opens in a new tab when the macro ends. Refused while an assembly is open: use `asm.newPart()`.

```js
const q = mc.newPart("Bracket");
log(q.name);
```

### mc.newAsm

```ts
newAsm(name?: string): Asm
```

Starts a new assembly (default name "Assembly1"). It opens when the macro ends.

```js
const a = mc.newAsm("Frame");
log(a.name);
```

### mc.log

```ts
log(...values: unknown[]): void
```

The same as `log`.

```js
mc.log("Plates:", 4);
```

### mc.params

```ts
readonly params: Readonly<Record<string, number | string | boolean>>
```

Values the user typed for a plugin command, by parameter id (lengths in mm, angles in degrees). Empty for a macro.

```js
const w = Number(mc.params.width ?? 50);
log(w);
```

### mc.event

```ts
readonly event: MacroEvent | null
```

Why the macro is running when it runs on its own (set in the Macros window: a part opens, before it is saved, a variable changes); null when it was started by hand.

```js
if (mc.event?.kind === "vars") log("Changed:", mc.event.vars?.join(", "));
```

### mc.selection

```ts
selection(): Selection
```

What was picked in the view when the run started: faces by name and edges, ready for `fillet`, `sketch` and `edge`.

```js
const sel = mc.selection();
log(sel.faces.length, "faces,", sel.edges.length, "edges");
```

### mc.marks

```ts
marks(): Mark[]
```

Marks the user drew on the model with the Assistant's pen, numbered from 1 ([] when none): points clicked in turn, circles, lines, rectangles, free lines, regions taken with the lasso, pictures put on a face. On a flat face `at`, `r`, `w`, `h` and `uv` are in the sketch frame `p.sketch({ face })` uses.

```js
for (const m of mc.marks()) log(m.n, m.kind, m.face);
```

### mc.ask

```ts
readonly ask: Ask
```

Questions to the person running the macro: a value, a text, a choice, yes or no, picks in the view, a file.

```js
const w = await mc.ask.value("Plate width?", 100);
log(w);
```

### mc.vault

```ts
readonly vault: Vault | null
```

The vault open in the app: search it, read files' history and references, check the document on screen out and in. Null when no vault is open.

```js
if (mc.vault) log("Vault", mc.vault.name, "as", mc.vault.user);
```

### mc.drawing

```ts
drawing(options?: DrawingOptions): Drawing
```

Asks for a drawing of the part (or assembly) as it is when the macro ends: standard views on one sheet, title block filled. One per run.

```js
mc.drawing({ size: "A4", title: "Plate", number: "PL-1" });
```

### mc.activeDrawing

```ts
readonly activeDrawing: Drawing | null
```

The drawing open on screen, to change it: the same steps as a new drawing. Null when no drawing is open. While a drawing is open, macros cannot reach parts or assemblies.

```js
log(mc.activeDrawing === null);
```

## mc.ask

Questions while the macro runs. The run's clock stops while one is open; Cancel stops the run. A run on files cannot ask, nor can the assistant.

### mc.ask.value

```ts
value(prompt: string, def?: number, options?: ValueOptions): Promise<number>
```

Asks for a number. The person may type a unit ("2 in", "30 deg"); the answer comes in mm, degrees, or as typed with unit "none".

```js
const t = await mc.ask.value("Plate thickness?", 20, { min: 1, max: 100 });
p.edit(plate, { depth: t });
```

### mc.ask.text

```ts
text(prompt: string, def?: string): Promise<string>
```

Asks for a line of text.

```js
p.props.partNumber = await mc.ask.text("Part number?", "PL-100");
```

### mc.ask.choice

```ts
choice(prompt: string, options: string[], def?: string): Promise<string>
```

Asks for one of 2 to 50 options; gives the option.

```js
const m = await mc.ask.choice("Material?", ["Steel C45 (normalized)", "Aluminium 6061"]);
p.material = m;
```

### mc.ask.yesNo

```ts
yesNo(prompt: string): Promise<boolean>
```

Asks a yes or no question; true for Yes.

```js
if (await mc.ask.yesNo("Round the corners?")) p.fillet(plate.edges("sides"), 5);
```

### mc.ask.pick

```ts
pick(prompt: string, options?: PickOptions): Promise<Selection>
```

Asks to pick faces or edges in the view (the Macros window steps aside; Done ends the picking). Gives them like `mc.selection()`.

```js
const sel = await mc.ask.pick("Pick the edges to round", { kind: "edge", count: 4 });
if (sel.edges.length) p.fillet(sel.edges, 2);
```

### mc.ask.file

```ts
file(prompt?: string, options?: { accept?: ("csv" | "txt" | "json" | "tsv")[] }): Promise<TextFile>
```

Asks for a text file (CSV, TXT, JSON or TSV, at most 5 MB); gives its name and text.

```js
const f = await mc.ask.file("Choose the hole table", { accept: ["csv"] });
for (const row of f.text.trim().split("\n").slice(1)) log(row);
```

## Part

A part: `mc.part`, `mc.newPart()` or `asm.part()`. Builders add features at the end (before a rolled-back bar, like the commands).

### part.name

```ts
name: string
```

The part's name; can be set.

```js
p.name = "Base plate";
```

### part.features

```ts
features(): FeatureInfo[]
```

Every feature in tree order.

```js
for (const f of p.features()) log(f.name, f.type);
```

### part.feature

```ts
feature(key: string): Feature & Sketch
```

A feature by name or id. Sketch methods work only on sketches.

```js
const k = p.feature("Sketch1");
log(k.type);
```

### part.vars

```ts
vars(): VarInfo[]
```

Global variables with their values (mm, degrees).

```js
p.setVar("W", "100 mm");
log(p.vars());
```

### part.setVar

```ts
setVar(name: string, expr: Num, kind?: "length" | "angle" | "number"): void
```

Adds or changes a global variable. Values that use it follow.

```js
p.setVar("T", "8 mm");
p.edit(plate, { depth: "T" });
```

### part.removeVar

```ts
removeVar(name: string): void
```

Removes a global variable.

```js
p.setVar("Old", 5);
p.removeVar("Old");
```

### part.dim

```ts
dim(name: string): number
```

The value of a variable or a dimension ("D1@Sketch2"), mm or degrees.

```js
p.setVar("W", "120 mm");
log(p.dim("W"));
```

### part.setDim

```ts
setDim(name: string, value: Num): void
```

Changes a sketch dimension, "D1@Sketch2", or a feature's own value, "depth@Extrude1" (the names `drivers()` gives).

```js
const k = p.sketch(plate.face("top"));
k.circle(0, 0, "5 mm");
p.setDim("D1@" + k.name, 8);
```

### part.json

```ts
json(): Record<string, any>
```

A copy of the part document, as saved in the file.

```js
log(p.json().features.length, "features");
```

### part.props

```ts
props: PartProps
```

The part's properties (title, part number, description, revision, author), as on File ▸ Properties. Set one, or assign an object to set several; an empty text clears one.

```js
p.props.title = "Base plate";
p.props = { partNumber: "PL-100", revision: "B" };
log(p.props.partNumber);
```

### part.custom

```ts
readonly custom: CustomProps
```

The part's custom properties: your own names with text values. They show in File ▸ Properties and in drawing notes.

```js
p.custom.set("Finish", "Anodised");
log(p.custom.get("Finish"), p.custom.all());
```

### part.material

```ts
material: string | null
```

The material's name, or null. Set a name from the material library or your own materials (another designation such as "AISI 1045" also finds it); null removes it. An unknown name is an error that lists near names.

```js
p.material = "Steel C45 (normalized)";
log(p.material, (await p.build()).mass, "kg");
```

### part.configs

```ts
configs(): string[]
```

Names of the part's configurations ("Default" when it has none yet).

```js
log(p.configs());
```

### part.config

```ts
readonly config: string
```

The active configuration.

```js
log(p.config);
```

### part.addConfig

```ts
addConfig(name: string): void
```

Adds a configuration with the current values and makes it active; what you change next belongs to it.

```js
p.setVar("T", "20 mm");
p.edit(plate, { depth: "T" });
p.addConfig("Thick");
p.setVar("T", "40 mm");
```

### part.activate

```ts
activate(name: string): void
```

Makes a configuration active: its values, suppression and material go into the part.

```js
p.addConfig("Thick");
p.activate("Default");
log(p.config);
```

### part.removeConfig

```ts
removeConfig(name: string): void
```

Removes a configuration; removing the active one activates the first other. The last one stays.

```js
p.addConfig("Spare");
p.removeConfig("Spare");
```

### part.configTable

```ts
configTable(): string
```

Every configuration as a CSV table: one row each, one column per value (the app's configuration table).

```js
log(p.configTable());
```

### part.setConfigTable

```ts
setConfigTable(csv: string): TableResult
```

Reads a configuration table: a row changes the configuration of that name or adds one; empty cells keep the value. Unknown columns are an error.

```js
p.setVar("T", "20 mm");
p.edit(plate, { depth: "T" });
const r = p.setConfigTable("Configuration,$VAR@T\nThin,10 mm\n");
log(r.added);
```

### part.rename

```ts
rename(feature: Feature | string, name: string): Feature
```

Renames a feature. Refused when another feature has the name.

```js
p.rename(plate, "Base");
```

### part.move

```ts
move(feature: Feature | string, where: { before?: Feature | string; after?: Feature | string }): void
```

Moves a feature in the tree. Refused when a feature would come before one it uses.

```js
const k = p.sketch("YZ");
k.circle(0, 10, 3);
p.move(k, { before: "Sketch1" });
```

### part.export

```ts
export(format: "step" | "stl" | "3mf" | "dxf", options?: ExportOptions): Promise<Exported>
```

Makes a file of the part as it is now: STEP, STL or 3MF ("dxf" = the flat pattern of a sheet metal part). The files are saved when the macro ends without an error.

```js
const f = await p.export("step", { name: "plate" });
log(f.name, f.size, "bytes");
```

### part.insert

```ts
insert(prompt?: string, options?: { heal?: boolean; name?: string }): Promise<Feature>
```

Asks for a STEP, IGES or BREP file and adds its bodies as an Insert body feature (healed when it holds no solid, or when `heal` is true).

```js
const body = await p.insert("Choose the bracket to add");
log(body.name);
```

### part.sketch

```ts
sketch(plane?: Plane, name?: string): Sketch
```

A new sketch on "XY" (default), "XZ", "YZ", a flat face (`feature.face(…)`) or a plane feature.

```js
const top = p.sketch(plate.face("top"));
top.circle(0, 0, 10);
```

### part.extrude

```ts
extrude(sketch: Sketch | string, depth?: Num | ExtrudeOptions): Feature
```

Extrudes the sketch's closed outlines (default depth 10 mm).

```js
const k = p.sketch(plate.face("top"));
k.circle(0, 0, 10);
p.extrude(k, { depth: 5 });
```

### part.cut

```ts
cut(sketch: Sketch | string, depth?: Num | ExtrudeOptions): Feature
```

Cuts the sketch's outlines into the part, through all unless a depth or an end is given.

```js
const k = p.sketch(plate.face("top"));
k.circle(0, 0, 5);
p.cut(k);
```

### part.revolve

```ts
revolve(sketch: Sketch | string, options?: RevolveOptions): Feature
```

Turns the sketch about "X", "Y" (default), "Z" or a line of the sketch; 360° unless an angle is given.

```js
const w = mc.newPart("Washer");
const k = w.sketch("XZ");
k.rect(15, 1.5, 10, 3);
w.revolve(k, { axis: "Z" });
```

### part.fillet

```ts
fillet(edges: EdgeRef | EdgeRef[], radius: Num, name?: string): Feature
```

Rounds edges.

```js
p.fillet(plate.edges("sides"), 5);
```

### part.chamfer

```ts
chamfer(edges: EdgeRef | EdgeRef[], distance: Num, name?: string): Feature
```

Bevels edges by one distance.

```js
p.chamfer(plate.edges("top"), 1);
```

### part.plane

```ts
plane(options?: PlaneOptions): Feature
```

A reference plane offset from a plane or face (default XY, 10 mm).

```js
const mid = p.plane({ base: "XY", offset: 10 });
p.sketch(mid).circle(0, 0, 4);
```

### part.hole

```ts
hole(on: Plane, at: [Num, Num] | [Num, Num][], options?: HoleOptions): Feature
```

Holes on a flat face or plane, centres in the face's axes (x, y along the part's X and Y on a top face), mm. A `size` takes diameters, threads and counterbores from the hole table.

```js
p.hole(plate.face("top"), [[30, 15], [-30, -15]], { size: "M6" });
p.hole(plate.face("top"), [0, 0], { kind: "tapped", size: "M8", depth: 18 });
```

### part.shell

```ts
shell(faces: Face | Face[], thickness: Num, options?: { outward?: boolean; name?: string }): Feature
```

Hollows the part, opening the given faces (none: a closed hollow).

```js
p.shell(plate.face("top"), 2);
```

### part.draft

```ts
draft(faces: Face | Face[], angle: Num, options?: { plane?: Plane; flip?: boolean; name?: string }): Feature
```

Tilts faces by an angle (degrees, 0 to 90) about where they meet the neutral plane (XY).

```js
p.draft(sides.map(id => plate.face(id)), 3);
```

### part.mirror

```ts
mirror(plane: Plane, features?: (Feature | string)[] | Feature | string, options?: { merge?: boolean; name?: string }): Feature
```

Mirrors features about a plane or flat face; no features mirrors the whole body.

```js
const k = p.sketch(plate.face("top")); k.circle(30, 10, 5);
const boss = p.extrude(k, 5);
p.mirror("YZ", boss);
```

### part.pattern

```ts
pattern(features: (Feature | string)[] | Feature | string, options: LinearPatternOptions): Feature
```

Copies features along one or two directions.

```js
const h = p.hole(plate.face("top"), [-40, -20], { diameter: 4 });
p.pattern(h, { dir: "X", count: 5, spacing: 20, dir2: "Y", count2: 3, spacing2: 20 });
```

### part.circularPattern

```ts
circularPattern(features: (Feature | string)[] | Feature | string, options: CircularPatternOptions): Feature
```

Copies features round an axis, spread over `angle` (360) or `angle` apart when `equal` is false.

```js
const h = p.hole(plate.face("top"), [20, 0], { diameter: 4 });
p.circularPattern(h, { axis: "Z", count: 6 });
```

### part.helix

```ts
helix(sketch: Sketch | string, options: HelixOptions): Feature
```

A helix on the sketch's circle; give two of pitch, revs and height. A path for `sweep`.

```js
const c = p.sketch(plate.face("top")); c.circle(0, 0, 10);
const hx = p.helix(c, { pitch: 5, revs: 4 });
```

### part.sweep

```ts
sweep(profile: Sketch | string | { diameter: Num }, path: Sketch | Feature | string, options?: SweepOptions): Feature
```

Sweeps a closed profile, or a round one of a diameter, along a sketch, helix or curve.

```js
const path = p.sketch("XZ"); path.line(0, 20, 0, 60);
p.sweep({ diameter: 6 }, path);
```

### part.loft

```ts
loft(profiles: (Sketch | string)[], options?: LoftOptions): Feature
```

Joins two or more closed profiles in order.

```js
const top = p.plane({ base: plate.face("top"), offset: 30 });
const a = p.sketch(plate.face("top")); a.rect(0, 0, 40, 30);
const b = p.sketch(top); b.circle(0, 0, 8);
p.loft([a, b]);
```

### part.thread

```ts
thread(edge: EdgeRef, options?: ThreadOptions): Feature
```

A thread from a round edge along its face: cosmetic by default, `modelled: true` cuts it. Set `internal` for a hole.

```js
const ps = p.sketch(plate.face("top")); const c = ps.circle(0, 0, 5);
const pin = p.extrude(ps, 20);
p.thread(p.edge(pin.face("top"), pin.face(c)), { size: "M10", length: 15 });
```

### part.axis

```ts
axis(ref: EdgeRef | Face | [Plane, Plane], name?: string): Feature
```

A reference axis: along a straight edge, the axis of a round face or where two planes meet.

```js
const ax = p.axis(["XZ", "YZ"]);
```

### part.edge

```ts
edge(a: FaceRef | string, b: FaceRef | string): EdgeRef
```

The edge where two faces meet.

```js
const e = p.edge(plate.face("top"), plate.face(sides[0]));
p.fillet(e, 2);
```

### part.add

```ts
add(json: object, options?: { before?: Feature | string }): Feature & Sketch
```

Adds any feature as JSON (what `json()` shows); a free id and name are kept.

```js
p.add({ type: "plane", base: { std: "XY" }, mode: "offset", offset: { v: 30 } });
```

### part.edit

```ts
edit(feature: Feature | string, patch: object): Feature
```

Changes values of a feature: numbers are mm or degrees, text keeps an expression, null deletes a key.

```js
p.edit(plate, { depth: 25 });
```

### part.remove

```ts
remove(feature: Feature | string, options?: { withChildren?: boolean }): void
```

Deletes a feature; with `withChildren` also the features that use it.

```js
const k = p.sketch("YZ");
k.circle(0, 10, 3);
p.remove(k);
```

### part.suppress

```ts
suppress(feature: Feature | string, on?: boolean): void
```

Suppresses (or with false unsuppresses) a feature and what depends on it.

```js
p.fillet(plate.edges("sides"), 3, "Round");
p.suppress("Round");
```

### part.rollTo

```ts
rollTo(feature: Feature | string | null): void
```

Moves the rollback bar after a feature; null rolls to the end.

```js
p.rollTo(plate);
p.rollTo(null);
```

### part.build

```ts
build(): Promise<BuildInfo>
```

Builds the part as it is now and says what came out: volume, mass, faces, edges, errors. Use `await`.

```js
const b = await p.build();
log(b.volume, "mm³", b.ok ? "" : b.errors);
```

### part.owner

```ts
owner(ref: FaceRef | EdgeRef | string): Feature | null
```

The feature that made a face (of an edge: its first face), or null for a name no feature made.

```js
log(p.owner(plate.face("top"))?.name);
```

### part.drivers

```ts
drivers(ref: FaceRef | EdgeRef | string): Driver[]
```

The values that set a face's size and place: the dimensions of its sketch curve first (those on the curve, then those on its end points), then the values of the feature that made it. Pass a `name` to `setDim`.

```js
const d = p.drivers(plate.face("top"));
log(d.map(x => x.name + " = " + x.value));
p.setDim("depth@" + plate.name, 25);
```

### part.faces

```ts
faces(filter?: FaceFilter): Promise<FaceRef[]>
```

Faces of the built part that fit every field of the filter, in build order. Builds first when needed: use `await`.

```js
const tops = await p.faces({ kind: "plane", normal: [0, 0, 1] });
log(tops.length);
```

### part.face

```ts
face(filter: FaceFilter): Promise<FaceRef>
```

The one face that fits the filter; an error naming the fits when there are none or several.

```js
const top = await p.face({ kind: "plane", normal: [0, 0, 1] });
p.fillet(p.edge(top, plate.face(sides[0])), 2);
```

### part.faceInfo

```ts
faceInfo(ref: FaceRef | string): Promise<BuildFace>
```

What the build says about one face: kind, feature, area, point, normal or axis, radius.

```js
const f = await p.faceInfo(plate.face("top"));
log(f.kind, f.area);
```

### part.adjacent

```ts
adjacent(ref: FaceRef | string): Promise<FaceRef[]>
```

The faces that share an edge with a face.

```js
const n = await p.adjacent(plate.face("top"));
log(n.length);
```

### part.measure

```ts
measure(a: FaceRef | string | V3, b: FaceRef | string | V3): Promise<Measured>
```

Distance and angle between flat faces, round faces (by their axis), spheres (by their centre) and points [x, y, z]. Distance is null where the two meet (planes at an angle); angle is null with a point.

```js
const m = await p.measure(plate.face("top"), plate.face("bottom"));
log(m.distance, m.angle);
```

### part.studies

```ts
studies(): StudyBrief[]
```

The part's studies: name, kind and how many supports and loads each has.

```js
p.newStudy("static", "Bending");
log(p.studies().map(s => s.name).join(", "));
```

### part.study

```ts
study(name: string): Study | null
```

A study by its name, or null.

```js
p.newStudy();
const st = p.study("Static 1");
log(st?.kind);
```

### part.newStudy

```ts
newStudy(kind?: "static" | "modal" | "buckling" | "thermal", name?: string): Study
```

Adds a study (static by default). Flow studies are made on the Simulation tab.

```js
const st = p.newStudy("modal", "Vibration");
st.fixed(plate.face(sides[0]));
```

### part.removeStudy

```ts
removeStudy(study: string | Study): void
```

Deletes a study.

```js
const st = p.newStudy();
p.removeStudy(st);
```

### part.solve

```ts
solve(study: string | Study): Promise<StudyResult>
```

Runs a study of the part as it is now and gives its main results. The run waits (the clock stops meanwhile); a run on files and the assistant cannot solve. Give the part a material first.

```js
p.material = "Steel S235JR";
const st = p.newStudy();
st.fixed(plate.face(sides[3]));
st.force(plate.face(sides[1]), [0, -100, 0]);
const r = await p.solve(st);
log(r.maxStress, "MPa, safety factor", r.safetyFactor);
```

## Feature

What `extrude`, `cut`, `revolve`, `fillet`, `chamfer`, `plane` and `add` give back: names its faces and edges.

### feature.id

```ts
readonly id: string
```

Id in the document; stays when the feature is renamed.

```js
log(plate.id);
```

### feature.name

```ts
readonly name: string
```

Name in the Features tree.

```js
log(plate.name);
```

### feature.type

```ts
readonly type: string
```

Feature type, such as "extrude" or "sketch".

```js
log(plate.type);
```

### feature.face

```ts
face(which?: string): FaceRef
```

A face this feature made: "top" (far end, default), "bottom" (start) or the side made by a sketch entity's id.

```js
const right = plate.face(sides[1]);
p.sketch(right).circle(0, 10, 3);
```

### feature.edges

```ts
edges(which?: "sides" | "top" | "bottom"): EdgeRef[]
```

Edges of an extrude: between side faces (default), or round the top or bottom face.

```js
p.fillet(plate.edges("top"), 2);
```

## Sketch

What `part.sketch()` gives back. Every method returns the ids of what it drew, for `feature.face(id)`. A sketch also has every Feature member.

### sketch.point

```ts
point(x: Num, y: Num): string
```

A point; gives its id.

```js
const k = p.sketch(plate.face("top"));
k.point(10, 10);
```

### sketch.line

```ts
line(x1: Num, y1: Num, x2: Num, y2: Num): string
```

A line; gives its id.

```js
const k = p.sketch(plate.face("top"));
k.line(0, 0, 40, 0);
```

### sketch.centerline

```ts
centerline(x1: Num, y1: Num, x2: Num, y2: Num): string
```

A construction line (an axis for `revolve`, never part of a profile).

```js
const k = p.sketch(plate.face("top"));
k.centerline(-50, 0, 50, 0);
```

### sketch.polyline

```ts
polyline(points: [Num, Num][], closed?: boolean): string[]
```

Lines through the points, closed unless `closed` is false; gives the line ids. Corners typed with variable names ("L - T") follow those variables: the outline is then fully defined.

```js
const k = p.sketch(plate.face("top"));
k.polyline([[0, 0], [30, 0], [0, 20]]);
```

### sketch.rect

```ts
rect(cx: Num, cy: Num, width: Num, height: Num): string[]
```

A rectangle about its centre; gives the bottom, right, top and left line ids. Sizes given as expressions are dimensioned.

```js
const k = p.sketch(plate.face("top"));
k.rect(0, 0, 40, 20);
```

### sketch.circle

```ts
circle(cx: Num, cy: Num, radius: Num): string
```

A circle; gives its id. A radius given as an expression is dimensioned.

```js
const k = p.sketch(plate.face("top"));
k.circle(0, 0, 5);
```

### sketch.arc

```ts
arc(cx: Num, cy: Num, radius: Num, from: Num, to: Num): string
```

An arc anticlockwise from angle `from` to `to` (degrees); gives its id.

```js
const k = p.sketch(plate.face("top"));
k.arc(0, 0, 10, 0, 90);
```

### sketch.polygon

```ts
polygon(cx: Num, cy: Num, radius: Num, sides: number, rotation?: Num): string[]
```

A regular polygon through a circle of that radius; gives the line ids.

```js
const k = p.sketch(plate.face("top"));
k.polygon(0, 0, 8, 6);
```

### sketch.slot

```ts
slot(x1: Num, y1: Num, x2: Num, y2: Num, width: Num): string[]
```

A slot between two centres; gives its two lines and two arcs.

```js
const k = p.sketch(plate.face("top"));
k.slot(-10, 0, 10, 0, 6);
```

### sketch.spline

```ts
spline(points: [Num, Num][], closed?: boolean): string
```

A smooth curve through the points, open unless `closed`; gives its id.

```js
const k = p.sketch(plate.face("top"));
k.spline([[0, 0], [10, 5], [20, 0], [30, 5]]);
```

### sketch.ellipse

```ts
ellipse(cx: Num, cy: Num, a: Num, b: Num, angle?: Num): string
```

An ellipse with half axes `a` along `angle` (degrees) and `b` across it; gives its id.

```js
const k = p.sketch(plate.face("top"));
k.ellipse(0, 0, 20, 10);
```

### sketch.text

```ts
text(x: Num, y: Num, text: string, height: Num, options?: TextOptions): string
```

Text starting at (x, y), capitals `height` tall; extrude or cut it like any profile. Gives its id.

```js
const k = p.sketch(plate.face("top"));
k.text(-30, -5, "MC-01", 8);
```

### sketch.offset

```ts
offset(ids: string | string[], distance: Num): string[]
```

Copies of lines, arcs and circles moved `distance` to one side: + = outwards round a closed chain, else to the left going along the first curve given. Corners of lines are mitred; an arc must meet its neighbours tangent. Gives the new ids.

```js
const k = p.sketch(plate.face("top"));
const r = k.rect(0, 0, 40, 20);
k.offset(r, 3);
```

### sketch.origin

```ts
readonly origin: string
```

Id of the sketch origin, for relations and dimensions.

```js
const k = p.sketch(plate.face("top"));
const l = k.line(5, 5, 20, 5);
k.relate("coincident", k.ends(l)[0], k.origin);
```

### sketch.relate

```ts
relate(type: string, ...items: string[]): string
```

Adds a relation and solves: horizontal, vertical, coincident (two points, or a point on a curve), midpoint, parallel, perpendicular, collinear, tangent, equal, concentric, fix, symmetric (two points or lines and a centreline). Refused when it conflicts. Gives its id.

```js
const k = p.sketch(plate.face("top"));
const l = k.line(0, 0, 30, 3);
k.relate("horizontal", l);
```

### sketch.dimension

```ts
dimension(type: string, items: string | string[], value?: Num, options?: { driven?: boolean }): string
```

Adds a dimension and solves: length (a line), distance, hdistance, vdistance, radius, diameter, angle (two lines, degrees). No value = the size as drawn. Refused when the sketch already sets that size, unless `driven` (then it only reads it). Gives its name for `setDim`.

```js
const k = p.sketch(plate.face("top"));
const c = k.circle(0, 0, 5);
const d = k.dimension("diameter", c, 12);
p.setDim(d, 14);
```

### sketch.removeRelation

```ts
removeRelation(id: string): void
```

Takes a relation off (it does not move anything).

```js
const k = p.sketch(plate.face("top"));
const l = k.line(0, 0, 30, 0);
const r = k.relate("horizontal", l);
k.removeRelation(r);
```

### sketch.removeDimension

```ts
removeDimension(name: string): void
```

Takes a dimension off by its name.

```js
const k = p.sketch(plate.face("top"));
const c = k.circle(0, 0, 5);
k.removeDimension(k.dimension("radius", c, 6));
```

### sketch.construction

```ts
construction(ids: string | string[], on?: boolean): void
```

Makes curves construction geometry (never part of a profile), or ordinary again with `false`.

```js
const k = p.sketch(plate.face("top"));
k.construction(k.line(-20, 0, 20, 0));
```

### sketch.at

```ts
at(point: string): [number, number]
```

Where a point is now (mm, in the sketch).

```js
const k = p.sketch(plate.face("top"));
log(k.at(k.point(3, 4)));
```

### sketch.ends

```ts
ends(id: string): [string, string]
```

The start and end point ids of a line, arc or open spline.

```js
const k = p.sketch(plate.face("top"));
log(k.ends(k.line(0, 0, 10, 0)));
```

### sketch.center

```ts
center(id: string): string
```

The centre point id of a circle, arc or ellipse.

```js
const k = p.sketch(plate.face("top"));
log(k.center(k.circle(5, 5, 2)));
```

### sketch.entity

```ts
entity(id: string): SketchEntity
```

One point or curve as it is now.

```js
const k = p.sketch(plate.face("top"));
log(k.entity(k.line(0, 0, 10, 0)).length);
```

### sketch.entities

```ts
entities(): SketchEntity[]
```

Every point and curve of the sketch.

```js
log(s.entities().length);
```

### sketch.relations

```ts
relations(): SketchRelation[]
```

Every relation of the sketch.

```js
log(s.relations().map(r => r.type));
```

### sketch.dimensions

```ts
dimensions(): SketchDimension[]
```

Every dimension of the sketch.

```js
log(s.dimensions());
```

### sketch.status

```ts
status(): SketchStatus
```

Whether the sketch is fully defined, under defined, over defined or in conflict, and what can still move.

```js
log(s.status().state);
```

## Study

A study of the part: `part.newStudy()` or `part.study()`. Supports, loads and settings are kept in the part like the Simulation tab's; `await part.solve(study)` runs it and gives the main results. Values are N, MPa, mm, °C, W unless a string with a unit is given ("2 kN", "2 bar", "5 W"). Parts only.

### study.name

```ts
readonly name: string
```

The study's name.

```js
log(p.newStudy().name);
```

### study.kind

```ts
readonly kind: "static" | "modal" | "buckling" | "thermal" | "flow"
```

What it works out.

```js
log(p.newStudy("thermal").kind);
```

### study.fixed

```ts
fixed(faces: Face | Face[]): StudyItem
```

Holds faces still (static, modal, buckling).

```js
const st = p.newStudy();
st.fixed(plate.face(sides[3]));
```

### study.sliding

```ts
sliding(faces: Face | Face[]): StudyItem
```

Lets faces slide in their plane but not leave it.

```js
const st = p.newStudy();
st.sliding(plate.face("bottom"));
```

### study.force

```ts
force(faces: Face | Face[], value: number | string | V3): StudyItem
```

A force spread over faces: a number or "2 kN" pushes into the faces, [x, y, z] N acts along those axes.

```js
const st = p.newStudy();
st.force(plate.face("top"), "2 kN");
st.force(plate.face(sides[1]), [0, -100, 0]);
```

### study.pressure

```ts
pressure(faces: Face | Face[], value: number | string): StudyItem
```

Pressure on faces, MPa (or "2 bar", "50 kPa").

```js
const st = p.newStudy();
st.pressure(plate.face("top"), "2 bar");
```

### study.gravity

```ts
gravity(dir?: V3, g?: number): StudyItem
```

The part's own weight: direction (default down, [0, 0, -1]) and g in m/s² (default 9.80665).

```js
const st = p.newStudy();
st.gravity();
```

### study.temperature

```ts
temperature(faces: Face | Face[], t: number): StudyItem
```

Holds faces at a temperature, °C (thermal).

```js
const st = p.newStudy("thermal");
st.temperature(plate.face("bottom"), 20);
```

### study.convection

```ts
convection(faces: Face | Face[] | "all", h: number, ambient?: number): StudyItem
```

Air carries heat away: film coefficient W/(m²·K), air °C (default the study's). "all" = every open face.

```js
const st = p.newStudy("thermal");
st.convection("all", 10);
```

### study.radiation

```ts
radiation(faces: Face | Face[] | "all", emissivity?: number): StudyItem
```

Heat radiated to the surroundings (emissivity default 0.9).

```js
const st = p.newStudy("thermal");
st.radiation("all", 0.85);
```

### study.heat

```ts
heat(faces: Face | Face[] | "body", watts: number | string): StudyItem
```

Heat made on faces or in the whole body ("body"), W.

```js
const st = p.newStudy("thermal");
st.heat("body", "5 W");
```

### study.set

```ts
set(settings: StudySettings): void
```

Passes, mode count, air temperature or accuracy target.

```js
const st = p.newStudy("modal");
st.set({ modes: 6, passes: 3 });
```

### study.items

```ts
items(): StudyItem[]
```

Its supports and loads, by name and type.

```js
const st = p.newStudy();
st.fixed(plate.face(sides[3]));
log(st.items().map(i => i.name));
```

### study.remove

```ts
remove(item: string | StudyItem): void
```

Deletes a support or load.

```js
const st = p.newStudy();
const f = st.fixed(plate.face(sides[3]));
st.remove(f);
```

## mc.vault

The vault open in the app (null when none is open or it is locked). Reads ask the vault while the run waits; `checkOut()` and `checkIn()` are done by the app after the run ends well, check out before the run's changes are applied and check in after them. A run on files or an event macro has no vault.

### mc.vault.name

```ts
readonly name: string
```

The vault's name.

```js
log(v.name);
```

### mc.vault.user

```ts
readonly user: string
```

Who works in the vault on this computer.

```js
log(v.user);
```

### mc.vault.current

```ts
readonly current: VaultFile | null
```

The vault file of the document on screen when the run started, or null when it is not a vault file.

```js
if (v.current) log(v.current.path, "version", v.current.version);
```

### mc.vault.search

```ts
search(query: string | VaultSearch): Promise<VaultFile[]>
```

Files the vault's search finds, sorted by path: a text looks in names, paths and data cards; an object narrows by state, kind, revision, who has it checked out, folder, dates, data card fields or text inside documents. Release outputs (PDF, STEP made at release) are left out.

```js
const parts = await v.search({ kind: "part", state: "Released" });
for (const f of parts) log(f.path, f.revision);
```

### mc.vault.files

```ts
files(folder?: string): Promise<VaultFile[]>
```

Every file in a folder and the folders below it; every file with no folder.

```js
for (const f of await v.files("Brackets")) log(f.name, f.state);
```

### mc.vault.file

```ts
file(ref: string): Promise<VaultFile>
```

One file by id, path or file name. A name two folders share is refused with both paths; a name not found gets the nearest names.

```js
const f = await v.file("Brackets/Plate.mcadprt");
log(f.checkedOutBy ?? "nobody has it");
```

### mc.vault.history

```ts
history(ref: string): Promise<VaultVersion[]>
```

The file's versions, oldest first.

```js
for (const h of await v.history("Plate.mcadprt")) log(h.version, h.user, h.comment);
```

### mc.vault.whereUsed

```ts
whereUsed(ref: string): Promise<VaultTree[]>
```

The files whose latest version uses this one, each with the files using it in turn.

```js
for (const u of await v.whereUsed("Plate.mcadprt")) log(u.path, "uses it", u.qty, "times");
```

### mc.vault.contains

```ts
contains(ref: string): Promise<VaultTree[]>
```

The files this one uses, at the versions its latest version was checked in with.

```js
for (const c of await v.contains("Frame.mcadasm")) log(c.path, "v" + c.version);
```

### mc.vault.checkOut

```ts
checkOut(): boolean
```

Checks the document on screen out to you when the run ends well, before its changes are applied; false when it is checked out to you already. Refused when it is not a vault file, someone else has it, its state cannot be checked out, or the vault has a newer version than the one on screen.

```js
if (v.current && !v.current.checkedOutBy) v.checkOut();
```

### mc.vault.checkIn

```ts
checkIn(comment?: string, options?: CheckInOptions): void
```

Checks the document on screen in after the run's changes are applied, as the next version (none when nothing changed). It must be checked out to you, or by `checkOut()` in this run; the vault may need a comment.

```js
if (v.current?.mine) v.checkIn("Holes moved by macro", { keep: true });
```

## Assembly

An assembly: `mc.asm` or `mc.newAsm()`. Its parts are embedded part documents.

### asm.name

```ts
name: string
```

The assembly's name; can be set.

```js
a.name = "Hinge";
```

### asm.parts

```ts
parts(): PartInfo[]
```

The parts inside the assembly and how many components use each.

```js
log(a.parts());
```

### asm.newPart

```ts
newPart(name?: string): Part
```

A new part inside the assembly; insert it with `insert`.

```js
const nut = a.newPart("Nut");
nut.sketch("XY").polygon(0, 0, 7, 6);
```

### asm.addPart

```ts
addPart(json: Record<string, any>): Part
```

A part inside the assembly from a whole part document, as `json()` of a part gives it (recordings use it); insert it with `insert`.

```js
const copyOf = a.addPart({ ...plate.json(), name: "Plate copy" });
log(copyOf.name);
```

### asm.part

```ts
part(key: string): Part
```

A part of the assembly by name, to change it.

```js
const pl = a.part("Plate");
log(pl.features().length);
```

### asm.newSub

```ts
newSub(name?: string): Asm
```

A new sub-assembly inside this one: add parts and mates to it like an assembly, then `insert` it; it moves as one.

```js
const hinge = a.newSub("Hinge");
const leaf = hinge.newPart("Leaf");
const ls = leaf.sketch("XY");
ls.rect(0, 0, 40, 20);
leaf.extrude(ls, 2);
hinge.insert(leaf);
a.insert(hinge, { at: [0, 0, 50] });
```

### asm.sub

```ts
sub(key: string): Asm
```

A sub-assembly of this one by name, to change it.

```js
a.newSub("Hinge");
log(a.sub("Hinge").name);
```

### asm.components

```ts
components(): ComponentInfo[]
```

Every component with its part and place.

```js
for (const c of a.components()) log(c.name, c.at);
```

### asm.component

```ts
component(key: string): Component
```

A component by name or id.

```js
const c = a.component("Plate<1>");
log(c.part);
```

### asm.insert

```ts
insert(part: Part | Asm | string, options?: InsertOptions): Component
```

Places a part or sub-assembly. The first component is fixed; names follow "Part<n>".

```js
const Q2 = a.insert(pin, { at: [30, 0, 20] });
log(Q2.name);
```

### asm.move

```ts
move(component: Component | string, options: MoveOptions): void
```

Moves a component to a place (mm) and turns it (degrees about X, Y, Z).

```js
a.move(Q, { at: [20, 0, 20], rotate: [0, 0, 45] });
```

### asm.rename

```ts
rename(component: Component | string, name: string): void
```

Gives a component another name.

```js
a.rename(Q, "Hinge pin");
```

### asm.fix

```ts
fix(component: Component | string, on?: boolean): void
```

Fixes a component in place (false floats it).

```js
a.fix(Q);
```

### asm.suppress

```ts
suppress(component: Component | string, on?: boolean): void
```

Suppresses a component (false brings it back).

```js
a.suppress(Q);
```

### asm.replace

```ts
replace(component: Component | string, part: Part | Asm | string): Replaced
```

Puts another part (or sub-assembly) in a component's place. Mates and patterns on faces the new part lacks are deleted and listed; the old part goes when nothing else uses it.

```js
const pin2 = a.newPart("Pin2");
const s2 = pin2.sketch("XY");
s2.circle(0, 0, 5);
pin2.extrude(s2, 30);
const r = a.replace(Q, pin2);
log(r.lost);
```

### asm.build

```ts
build(): Promise<AsmBuildInfo>
```

Solves the mates as the app does and weighs the assembly: placements, problems, mass, centre of mass, inertia. The solved places are kept.

```js
a.mate("coincident", P.ref(base.face("top")), Q.ref(body.face("bottom")));
const b = await a.build();
log(b.ok, b.mass, b.components[1].at);
```

### asm.interference

```ts
interference(options?: { touch?: boolean }): Promise<Overlap[]>
```

Components that overlap after the solve, with the shared volume (mm³); `touch` also lists pairs that only touch.

```js
const o = await a.interference();
log(o.length, "overlaps");
```

### asm.remove

```ts
remove(component: Component | string): void
```

Deletes a component with its mates; a part nothing uses goes too.

```js
a.remove(Q);
```

### asm.mate

```ts
mate(type: MateType, a: MateRef, b: MateRef, value?: number | MateOptions): Made
```

Mates two components' faces. Distance in mm, angle in degrees. The app solves mates when the macro ends.

```js
a.mate("coincident", P.ref(base.face("top")), Q.ref(body.face("bottom")));
```

### asm.pattern

```ts
pattern(seeds: Component | Component[], options: PatternOptions): Made
```

Repeats components along a face's normal (linear) or about a round face's axis (circular).

```js
a.pattern(Q, { dir: P.ref(base.face(sides[1])), count: 3, spacing: 25 });
```

### asm.mates

```ts
mates(): MateInfo[]
```

Every mate.

```js
log(a.mates().length, "mates");
```

### asm.removeMate

```ts
removeMate(key: string): void
```

Deletes a mate by name or id.

```js
const mt = a.mate("parallel", P.ref(base.face("top")), Q.ref(body.face("top")));
a.removeMate(mt.name);
```

### asm.suppressMate

```ts
suppressMate(key: string, on?: boolean): void
```

Suppresses a mate by name or id (false brings it back).

```js
const mt = a.mate("parallel", P.ref(base.face("top")), Q.ref(body.face("top")));
a.suppressMate(mt.name);
```

### asm.suppressPattern

```ts
suppressPattern(key: string, on?: boolean): void
```

Suppresses a component pattern by name or id: its copies are left out (false brings them back).

```js
const sp = a.pattern(Q, { dir: P.ref("@o:X"), count: 2, spacing: 30 });
a.suppressPattern(sp.name);
```

### asm.removePattern

```ts
removePattern(key: string): void
```

Deletes a component pattern by name or id; its seeds stay.

```js
const pt = a.pattern(Q, { dir: P.ref(base.face(sides[1])), count: 3, spacing: 25 });
a.removePattern(pt.name);
```

### asm.bom

```ts
bom(): BomRow[]
```

Bill of materials of the top level, patterns counted.

```js
for (const r of a.bom()) log(r.item, r.name, r.qty);
```

### asm.json

```ts
json(): Record<string, any>
```

A copy of the assembly document.

```js
log(a.json().components.length, "components");
```

### asm.export

```ts
export(format: "step" | "stl" | "3mf", options?: ExportOptions): Promise<Exported>
```

Makes a file of the whole assembly (patterns and sub-assemblies included), saved when the macro ends without an error.

```js
const f = await a.export("stl", { quality: "coarse" });
log(f.name);
```

## Component

What `asm.insert()` and `asm.component()` give back.

### component.id

```ts
readonly id: string
```

Id in the assembly.

```js
log(Q.id);
```

### component.name

```ts
readonly name: string
```

Name, such as "Pin<1>".

```js
log(Q.name);
```

### component.part

```ts
readonly part: string
```

Name of its part.

```js
log(Q.part);
```

### component.ref

```ts
ref(face: FaceRef | string): MateRef
```

A face of this component, for `mate` and `pattern`.

```js
const r = Q.ref(body.face("top"));
log(r.face);
```

## Drawing

What `mc.drawing()` and `mc.activeDrawing` give back. Steps are recorded while the macro runs and the page carries them out on the drawing after it ends, as one undo step; an error in any step leaves the drawing as it was. Sheet points are mm from the sheet's bottom-left corner, y up; model points are part mm. One drawing per run.

### drawing.of

```ts
readonly of: "part" | "asm"
```

What the drawing shows.

```js
log(mc.drawing().of);
```

### drawing.exportPdf

```ts
exportPdf(name?: string): Drawing
```

Saves the drawing as PDF once its views are made (every sheet).

```js
mc.drawing().exportPdf("plate");
```

### drawing.exportDxf

```ts
exportDxf(name?: string): Drawing
```

Saves the sheet as DXF (AutoCAD 2000) once its views are made.

```js
mc.drawing().exportDxf("plate");
```

### drawing.json

```ts
json(): Record<string, any>
```

What will be made, as data.

```js
log(mc.drawing({ size: "A2" }).json().size);
```

### drawing.name

```ts
readonly name: string | null
```

The drawing's name (null when not given).

```js
log(mc.drawing({ name: "Plate drawing" }).name);
```

### drawing.projection

```ts
readonly projection: "first" | "third"
```

Projection of the sheets.

```js
log(mc.drawing().projection);
```

### drawing.sheets

```ts
readonly sheets: SheetInfo[]
```

The sheets: name, size and the names of the views on each.

```js
log(mc.drawing().sheets[0].views);
```

### drawing.sheet

```ts
readonly sheet: string
```

The sheet new views go on.

```js
log(mc.drawing().sheet);
```

### drawing.view

```ts
view(name: string): DrawingView | null
```

A view by name, on any sheet; null when there is none.

```js
const d = mc.drawing();
log(d.view("Drawing View1")?.kind);
```

### drawing.views

```ts
views(): DrawingView[]
```

Every view on the current sheet.

```js
for (const v of mc.drawing().views()) log(v.name, v.kind);
```

### drawing.addSheet

```ts
addSheet(options?: { size?: string }): Drawing
```

Adds a sheet (same size unless given) and makes it current.

```js
mc.drawing().addSheet({ size: "A4" });
```

### drawing.useSheet

```ts
useSheet(sheet: string | number): Drawing
```

Makes a sheet current, by name or number (1 = the first).

```js
const d = mc.drawing();
d.addSheet();
d.useSheet(1);
```

### drawing.standard

```ts
standard(): [DrawingView, DrawingView, DrawingView]
```

Front, top and side lined up at a scale that fits; the sheet must be empty.

```js
const [front, top, side] = mc.drawing({ views: "none" }).standard();
log(top.name);
```

### drawing.modelView

```ts
modelView(orient: "front" | "back" | "left" | "right" | "top" | "bottom" | "iso", options?: ModelViewOptions): DrawingView
```

A view of the model from one side. Without `at` it goes to free room on the sheet.

```js
mc.drawing({ views: "none" }).modelView("iso", { at: [300, 200], scale: "1:2", style: "shaded" });
```

### drawing.projected

```ts
projected(of: DrawingView | string, side: "right" | "left" | "above" | "below", options?: { at?: V2; name?: string }): DrawingView
```

A view projected from another, lined up with it on that side (by the sheet's projection).

```js
const d = mc.drawing({ views: "none" });
const f = d.modelView("front");
d.projected(f, "right");
```

### drawing.section

```ts
section(of: DrawingView | string, options: SectionOptions): DrawingView
```

A section view: a cutting line through a model point, across the view ("h") or up it ("v"). Takes the next free letter.

```js
const d = mc.drawing();
const cut = d.section("Drawing View1", { through: [50, 30, 10], dir: "v" });
log(cut.letter);
```

### drawing.detail

```ts
detail(of: DrawingView | string, options: DetailOptions): DrawingView
```

A detail view: a circle about a model point, drawn larger (twice the view's scale by default).

```js
const d = mc.drawing();
d.detail("Drawing View1", { center: [100, 60, 20], radius: 10, scale: "2:1" });
```

### drawing.move

```ts
move(view: DrawingView | string, at: V2): Drawing
```

Moves a view's centre to a sheet point; views projected from it come along.

```js
mc.drawing().move("Drawing View1", [120, 180]);
```

### drawing.setScale

```ts
setScale(view: DrawingView | string, scale: string | number | null): Drawing
```

A model or detail view's own scale ("1:2", 2 = 2:1), or null for the sheet's.

```js
mc.drawing().setScale("Drawing View1", "1:5");
```

### drawing.remove

```ts
remove(view: DrawingView | string): void
```

Removes a view and the views made from it.

```js
mc.drawing().remove("Drawing View3");
```

### drawing.dimensions

```ts
dimensions(view?: DrawingView | string): Drawing
```

The model's dimensions, each once where it reads best; with a view, only those on it.

```js
mc.drawing().dimensions();
```

### drawing.note

```ts
note(text: string, at: V2): Drawing
```

A note at a sheet point.

```js
mc.drawing().note("Break sharp edges", [30, 40]);
```

### drawing.balloons

```ts
balloons(view: DrawingView | string): Drawing
```

Balloons on a view: one per item it shows (BOM items of an assembly).

```js
mc.drawing().balloons("Drawing View1");
```

### drawing.bom

```ts
bom(options?: { mode?: "top" | "parts" }): Drawing
```

A bill of materials at the title block: top-level components or every part. Drawings of assemblies only.

```js
const d = mc.drawing();
if (d.of === "asm") d.bom({ mode: "parts" });
```

### drawing.setProps

```ts
setProps(props: { title?: string; number?: string; revision?: string; material?: string; author?: string; checked?: string; approved?: string; company?: string }): Drawing
```

Title block fields.

```js
mc.drawing().setProps({ revision: "B", checked: "AD" });
```

## Drawing view

A view on a drawing: what `standard()`, `modelView()`, `projected()`, `section()`, `detail()`, `view()` and `views()` give back.

### drawing view.name

```ts
readonly name: string
```

Its name, as the drawing's tree shows it.

```js
log(mc.drawing().views()[0].name);
```

### drawing view.kind

```ts
readonly kind: "model" | "projected" | "section" | "detail" | "aux"
```

What kind of view it is.

```js
log(mc.drawing().views()[1].kind);
```

### drawing view.letter

```ts
readonly letter: string | null
```

A section's or detail's letter.

```js
log(mc.drawing().detail("Drawing View1", { center: [0, 0, 0], radius: 5 }).letter);
```

### drawing view.sheet

```ts
readonly sheet: string | null
```

The sheet it is on.

```js
log(mc.drawing().views()[0].sheet);
```

### drawing view.move

```ts
move(at: V2): Drawing
```

Moves its centre to a sheet point.

```js
mc.drawing().views()[0].move([100, 150]);
```

### drawing view.setScale

```ts
setScale(scale: string | number | null): Drawing
```

Its own scale, or null for the sheet's.

```js
mc.drawing().views()[0].setScale(0.5);
```

### drawing view.remove

```ts
remove(): void
```

Removes it and the views made from it.

```js
mc.drawing().views()[2].remove();
```

### drawing view.dimensions

```ts
dimensions(): Drawing
```

The model's dimensions that fit on it.

```js
mc.drawing().views()[0].dimensions();
```

### drawing view.balloons

```ts
balloons(): Drawing
```

Balloons on it.

```js
mc.drawing().views()[0].balloons();
```

## Values

Plain objects the API gives back or takes as options.

- `type Num = number | string`
- `type V3 = [number, number, number]`
- `type V2 = [number, number]`
- `interface FaceRef { face: string }`
- `interface EdgeRef { faces: [string, string] }`
- `interface MateRef { comp: string; face: string }`
- `type Plane = "XY" | "XZ" | "YZ" | FaceRef | Feature`
- `type Face = FaceRef | string`
- `type MateType = "coincident" | "parallel" | "perpendicular" | "tangent" | "concentric" | "distance" | "angle" | "lock"`

### BuildInfo

| Name | Type | |
|---|---|---|
| `ok` | `boolean` | True when every feature built. |
| `errors` | `BuildError[]` | Features that failed and why. |
| `volume` | `number` | Volume, mm³. |
| `area` | `number` | Surface area, mm². |
| `mass` | `number \| null` | Mass, kg (null without a material). |
| `com` | `V3 \| null` | Centre of mass, mm. |
| `box` | `{ min: V3; max: V3 } \| null` | Bounding box, mm. |
| `bodies` | `number` | Solid bodies. |
| `inertia` | `Inertia \| null` | Mass moments of inertia, kg·mm² (null without a material). |
| `faces` | `BuildFace[]` | Every face by name. |
| `edges` | `BuildEdge[]` | Every edge by its two faces. |

### BuildFace

| Name | Type | |
|---|---|---|
| `name` | `string` | Face name, usable as a FaceRef's `face`. |
| `kind` | `string` | plane, cylinder, cone, sphere, torus or other. |
| `feature` | `string \| null` | Name of the feature that made the face. |
| `area` | `number` | Area, mm². |
| `point` | `V3` | A flat face's centre of area, the middle of a round face's axis, a sphere's centre (mm). |
| `axis?` | `V3` | Axis direction of a round face. |
| `normal?` | `V3` | Outward normal of a flat face. |
| `radius?` | `number` | Radius of a round face, mm. |

### BuildEdge

| Name | Type | |
|---|---|---|
| `faces` | `[string, string]` | The two faces that meet there. |
| `kind` | `string` | line, circle or other. |
| `length` | `number` | Length, mm. |
| `radius?` | `number` | Radius of a round edge, mm. |

### BuildError

| Name | Type | |
|---|---|---|
| `feature` | `string` | Feature name. |
| `message` | `string` | What went wrong. |

### FeatureInfo

| Name | Type | |
|---|---|---|
| `id` | `string` | Id. |
| `name` | `string` | Name. |
| `type` | `string` | Type. |
| `suppressed` | `boolean` | Suppressed. |

### VarInfo

| Name | Type | |
|---|---|---|
| `name` | `string` | Name. |
| `expr` | `string` | Expression as typed. |
| `value` | `number` | Value, mm or degrees. |

### Selection

| Name | Type | |
|---|---|---|
| `faces` | `FaceRef[]` | Picked faces. |
| `edges` | `EdgeRef[]` | Picked edges. |

### Mark

| Name | Type | |
|---|---|---|
| `n` | `number` | Its number, from 1. |
| `kind` | `"point" \| "circle" \| "line" \| "rect" \| "stroke" \| "region" \| "picture"` | What was drawn: a point is one clicked spot, numbered in the order clicked; a region is a loop drawn round part of the model; a picture is a photo or sketch put on a face. |
| `face` | `string` | The face it lies on, by name (a region's largest face). |
| `feature` | `string \| null` | The feature that made that face. |
| `flat` | `boolean` | The face is flat, so the sketch-frame values are there. |
| `at?` | `[number, number]` | Point, circle centre or rectangle middle in the face's sketch frame, mm. |
| `r?` | `number` | Circle radius, mm. |
| `w?` | `number` | Rectangle width along the sketch X, mm. |
| `h?` | `number` | Rectangle height along the sketch Y, mm. |
| `uv?` | `[number, number][]` | Line or free-line points in the face's sketch frame, mm. |
| `normal?` | `V3` | A point's outward face normal in part coordinates (points only). |
| `faces?` | `{ face: string; feature: string \| null; share: number }[]` | A region's faces with their share of what the loop saw, the largest first (regions only). |
| `picture?` | `{ image: number; name: string; w: number; h: number }` | A picture mark's picture: which of the pictures sent with the request it is (from 1), its file name and size in px (pictures only). |
| `box?` | `[V3, V3]` | A region's box in part coordinates, [min, max], mm (regions only). |
| `points` | `V3[]` | The mark's points in part coordinates, mm (a region's middle). |

### ExtrudeOptions

| Name | Type | |
|---|---|---|
| `depth?` | `Num` | Depth (blind and mid). |
| `end?` | `"blind" \| "through" \| "mid"` | End: blind (default for extrude), through all (default for cut) or both ways from the sketch. |
| `flip?` | `boolean` | The other way. |
| `merge?` | `boolean` | false: a new body instead of joining (extrude only). |
| `name?` | `string` | Feature name. |

### RevolveOptions

| Name | Type | |
|---|---|---|
| `axis?` | `"X" \| "Y" \| "Z" \| string` | Axis, or a line id of the sketch. |
| `angle?` | `Num` | Angle, degrees (360). |
| `cut?` | `boolean` | Cut instead of add. |
| `name?` | `string` | Feature name. |

### PlaneOptions

| Name | Type | |
|---|---|---|
| `base?` | `Plane` | The plane or face it is offset from (XY). |
| `offset?` | `Num` | Offset, mm (10). |
| `name?` | `string` | Feature name. |

### DrawingOptions

| Name | Type | |
|---|---|---|
| `of?` | `"part" \| "asm"` | What to draw (the assembly when one is open). |
| `size?` | `"A4" \| "A3" \| "A2" \| "A1" \| "A0" \| "ANSI A" \| "ANSI B" \| "ANSI C" \| "ANSI D" \| "ANSI E"` | Sheet size (A3). |
| `format?` | `"iso" \| "ansi" \| "gost"` | Title block (ANSI for ANSI sizes, else ISO). |
| `projection?` | `"first" \| "third"` | Projection (third for ANSI, else first). |
| `views?` | `"standard" \| "none"` | Front, top and side, or an empty sheet. |
| `name?` | `string` | Drawing name. |
| `title?` | `string` | Title block: title. |
| `number?` | `string` | Title block: drawing number. |
| `material?` | `string` | Title block: material. |
| `author?` | `string` | Title block: drawn by. |

### InsertOptions

| Name | Type | |
|---|---|---|
| `at?` | `V3` | Place, mm. |
| `rotate?` | `V3` | Turn about X, Y, Z, degrees. |
| `fixed?` | `boolean` | Fixed (the first component is). |
| `name?` | `string` | Component name. |

### MoveOptions

| Name | Type | |
|---|---|---|
| `at?` | `V3` | Place, mm. |
| `rotate?` | `V3` | Turn about X, Y, Z, degrees. |

### MateOptions

| Name | Type | |
|---|---|---|
| `value?` | `number` | Distance (mm) or angle (degrees). |
| `flip?` | `boolean` | The other side. |
| `align?` | `"aligned" \| "anti"` | Normals the same way or opposite. |
| `name?` | `string` | Mate name. |

### PatternOptions

| Name | Type | |
|---|---|---|
| `dir` | `MateRef` | A face: its normal (linear) or a round face's axis (circular). |
| `kind?` | `"linear" \| "circular"` | Kind (linear). |
| `count?` | `number` | Instances with the seed, 2 to 1000 (2). |
| `spacing?` | `number` | Step, mm or degrees. |
| `equal?` | `boolean` | Circular: spread evenly over the spacing. |
| `flip?` | `boolean` | The other way. |
| `name?` | `string` | Pattern name. |

### PartInfo

| Name | Type | |
|---|---|---|
| `key` | `string` | Key in the assembly. |
| `name` | `string` | Name. |
| `uses` | `number` | Components that use it. |
| `sub` | `boolean` | A sub-assembly, not a part. |

### ComponentInfo

| Name | Type | |
|---|---|---|
| `id` | `string` | Id. |
| `name` | `string` | Name. |
| `part` | `string` | Part name. |
| `fixed` | `boolean` | Fixed. |
| `suppressed` | `boolean` | Suppressed. |
| `at` | `V3` | Place, mm. |

### MateInfo

| Name | Type | |
|---|---|---|
| `id` | `string` | Id. |
| `name` | `string` | Name. |
| `type` | `MateType` | Type. |
| `a` | `MateRef` | First face. |
| `b` | `MateRef` | Second face. |
| `suppressed` | `boolean` | Suppressed. |

### BomRow

| Name | Type | |
|---|---|---|
| `item` | `number` | Item number. |
| `name` | `string` | Part name. |
| `qty` | `number` | Quantity. |

### Made

| Name | Type | |
|---|---|---|
| `id` | `string` | Id. |
| `name` | `string` | Name. |
| `type` | `string` | Type. |

### PartProps

| Name | Type | |
|---|---|---|
| `title?` | `string` | Title. |
| `partNumber?` | `string` | Part number. |
| `description?` | `string` | Description. |
| `revision?` | `string` | Revision. |
| `author?` | `string` | Author. |

### CustomProps

| Name | Type | |
|---|---|---|
| `get` | `(name: string): string \| null` | A custom property's value, or null. |
| `set` | `(name: string, value: string \| number): void` | Adds or changes a custom property. |
| `remove` | `(name: string): void` | Removes a custom property. |
| `all` | `(): Record<string, string>` | Every custom property. |

### Inertia

| Name | Type | |
|---|---|---|
| `atCom` | `{ xx: number; yy: number; zz: number; xy: number; yz: number; zx: number }` | Moments (xx, yy, zz) and products (xy = ∫xy dm) at the centre of mass, along the part's axes. |
| `principal` | `V3` | Principal moments, smallest first. |
| `axes` | `[V3, V3, V3]` | Their axes. |

### TableResult

| Name | Type | |
|---|---|---|
| `added` | `string[]` | Configurations the table added. |
| `changed` | `string[]` | Configurations the table changed. |

### Driver

| Name | Type | |
|---|---|---|
| `name` | `string` | "D1@Sketch1" for a sketch dimension, "depth@Extrude1" for a feature's value: `setDim` takes it. |
| `value` | `number` | Its value in mm or degrees. |
| `unit` | `"mm" \| "deg"` | Unit of `value`. |
| `expr?` | `string` | The expression it follows, when it has one. |

### FaceFilter

| Name | Type | |
|---|---|---|
| `kind?` | `string \| string[]` | plane, cylinder, cone, sphere, torus or other. |
| `normal?` | `V3` | Outward normal of a flat face, within `tol`. |
| `axis?` | `V3` | Axis of a round face, either way, within `tol`. |
| `radius?` | `number` | Radius of a round face, mm. |
| `feature?` | `string \| Feature` | The feature that made the face. |
| `tol?` | `number` | Angle tolerance in degrees, default 1. |

### Measured

| Name | Type | |
|---|---|---|
| `distance` | `number \| null` | mm: between parallel planes, a plane and a parallel axis, two axes, or to a point; null where they meet. |
| `angle` | `number \| null` | Degrees: between planes 0..180, with an axis 0..90; null with a point. |

### SketchEntity

| Name | Type | |
|---|---|---|
| `id` | `string` | Its id. |
| `type` | `string` | point, line, circle, arc, ellipse, spline or text. |
| `construction?` | `boolean` | Construction geometry. |
| `at?` | `[number, number] \| [number, number][]` | A point's place; a spline's points; where a text starts. |
| `points?` | `string[]` | End point ids of a line or arc; a spline's point ids. |
| `start?` | `[number, number]` | Where a line or arc starts. |
| `end?` | `[number, number]` | Where a line or arc ends. |
| `length?` | `number` | A line's length, mm. |
| `angle?` | `number` | A line's direction, an ellipse's major axis or a text's turn, degrees. |
| `centerPoint?` | `string` | Centre point id of a circle, arc or ellipse. |
| `center?` | `[number, number]` | Where that centre is. |
| `radius?` | `number` | Radius of a circle or arc, mm. |
| `radii?` | `[number, number]` | An ellipse's half axes, major first, mm. |
| `from?` | `number` | An arc's start angle, degrees. |
| `to?` | `number` | An arc's end angle, degrees. |
| `closed?` | `boolean` | A closed spline. |
| `text?` | `string` | A text's text. |
| `height?` | `number` | A text's capital height, mm. |

### SketchRelation

| Name | Type | |
|---|---|---|
| `id` | `string` | Its id, for `removeRelation`. |
| `type` | `string` | horizontal, coincident, onCurve, tangent and so on. |
| `items` | `string[]` | The points and curves it holds. |

### SketchDimension

| Name | Type | |
|---|---|---|
| `name` | `string` | "D1@Sketch1": `setDim` and `removeDimension` take it. |
| `type` | `string` | distance, hdistance, vdistance, radius, diameter or angle. |
| `items` | `string[]` | What it measures. |
| `value` | `number` | mm, or degrees for an angle. |
| `expr?` | `string` | The expression it follows, when it has one. |
| `driven?` | `boolean` | Only reads the size. |

### SketchStatus

| Name | Type | |
|---|---|---|
| `state` | `"fully" \| "under" \| "over" \| "conflict"` | How defined the sketch is. |
| `dof` | `number` | Degrees of freedom left. |
| `free` | `string[]` | Points and curves that can still move. |

### TextOptions

| Name | Type | |
|---|---|---|
| `angle?` | `Num` | Turn of the text, degrees. |
| `font?` | `"sans" \| "serif" \| "mono"` | Font (sans by default). |
| `bold?` | `boolean` | Bold. |
| `italic?` | `boolean` | Italic. |

### HoleOptions

| Name | Type | |
|---|---|---|
| `kind?` | `"simple" \| "clear" \| "tapped" \| "cbore" \| "csink"` | Hole type (clear with a size, else simple). |
| `size?` | `string` | Size from the hole table: "M6", "M8x1", "1/4-20 UNC". |
| `fit?` | `"close" \| "normal" \| "loose"` | Clearance fit (normal). |
| `diameter?` | `Num` | Drill diameter, mm (from the size when given). |
| `depth?` | `Num` | Depth, mm; a tapped hole must reach past its thread. |
| `end?` | `"blind" \| "through" \| "next"` | End (blind with a depth, else through all). |
| `flat?` | `boolean` | Flat bottom instead of a drill point. |
| `flip?` | `boolean` | Drill the other way. |
| `name?` | `string` | Feature name. |

### LinearPatternOptions

| Name | Type | |
|---|---|---|
| `dir` | `"X" \| "Y" \| "Z" \| EdgeRef \| Face \| Feature` | First direction: an axis, a straight edge, a flat face's normal or an axis feature. |
| `count` | `number` | Instances along it, the seed included. |
| `spacing?` | `Num` | Distance between instances, mm (10). |
| `flip?` | `boolean` | The other way. |
| `dir2?` | `"X" \| "Y" \| "Z" \| EdgeRef \| Face \| Feature` | Second direction. |
| `count2?` | `number` | Instances along the second direction. |
| `spacing2?` | `Num` | Spacing along the second direction, mm. |
| `flip2?` | `boolean` | Second direction the other way. |
| `skip?` | `string[]` | Instances left out: "i" or "i,j" counted from the seed (0). |
| `name?` | `string` | Feature name. |

### CircularPatternOptions

| Name | Type | |
|---|---|---|
| `axis` | `"X" \| "Y" \| "Z" \| EdgeRef \| Face \| Feature` | Axis: a world axis, a straight edge, a round face or an axis feature. |
| `count` | `number` | Instances, the seed included. |
| `angle?` | `Num` | Total angle (equal) or angle between instances, degrees (360). |
| `equal?` | `boolean` | Spread over the angle (true). |
| `flip?` | `boolean` | The other way round. |
| `skip?` | `string[]` | Instances left out, "1" = first copy. |
| `name?` | `string` | Feature name. |

### HelixOptions

| Name | Type | |
|---|---|---|
| `pitch?` | `Num` | Height per turn, mm. |
| `revs?` | `Num` | Turns. |
| `height?` | `Num` | Height, mm. |
| `taper?` | `Num` | Taper angle, degrees. |
| `start?` | `Num` | Start angle, degrees. |
| `clockwise?` | `boolean` | Clockwise turns. |
| `reverse?` | `boolean` | Up the other side of the sketch. |
| `name?` | `string` | Feature name. |

### SweepOptions

| Name | Type | |
|---|---|---|
| `cut?` | `boolean` | Cut instead of add. |
| `orient?` | `"follow" \| "normal"` | Profile turns with the path (follow) or keeps its direction. |
| `twist?` | `Num` | Turn along the path, degrees. |
| `merge?` | `boolean` | false: a new body. |
| `name?` | `string` | Feature name. |

### LoftOptions

| Name | Type | |
|---|---|---|
| `cut?` | `boolean` | Cut instead of add. |
| `ruled?` | `boolean` | Straight between profiles. |
| `close?` | `boolean` | Join the last profile back to the first. |
| `merge?` | `boolean` | false: a new body. |
| `name?` | `string` | Feature name. |

### ThreadOptions

| Name | Type | |
|---|---|---|
| `size?` | `string` | Size from the thread table: "M10", "M8x1". |
| `diameter?` | `Num` | Major diameter, mm, without a size. |
| `pitch?` | `Num` | Pitch, mm (from the size). |
| `length?` | `Num` | Length, mm (absent: to the face's end). |
| `internal?` | `boolean` | Inside thread (in a hole); outside by default. |
| `modelled?` | `boolean` | Cut the thread into the part. |
| `chamfer?` | `Num` | End chamfer of a modelled thread, mm. |
| `name?` | `string` | Feature name. |

### ExportOptions

| Name | Type | |
|---|---|---|
| `name?` | `string` | File name (the part's or assembly's name by default); the extension is added. |
| `quality?` | `"coarse" \| "fine" \| "xfine"` | Mesh quality of STL and 3MF (fine). |

### Exported

| Name | Type | |
|---|---|---|
| `name` | `string` | The file name. |
| `size` | `number` | Its size in bytes. |

### TextFile

| Name | Type | |
|---|---|---|
| `name` | `string` | The file name. |
| `text` | `string` | Its text. |

### ValueOptions

| Name | Type | |
|---|---|---|
| `unit?` | `"mm" \| "deg" \| "none"` | What the answer is: a length (mm, default), an angle (degrees) or a plain number. |
| `min?` | `number` | Smallest answer taken. |
| `max?` | `number` | Largest answer taken. |

### PickOptions

| Name | Type | |
|---|---|---|
| `kind?` | `"face" \| "edge" \| "any"` | What to pick (face). |
| `count?` | `number` | How many at most (1); Done takes fewer. |

### MacroEvent

| Name | Type | |
|---|---|---|
| `kind` | `"open" \| "save" \| "vars"` | open = the part has just opened, save = it is about to be saved (changes go into the file), vars = one of its variables changed. |
| `part` | `string` | The part's name. |
| `file?` | `string` | The file it opened from or is saved to, when it has one. |
| `vars?` | `string[]` | vars only: the names of the variables that changed (added, removed or given another value), sorted. |

### AsmBuildInfo

| Name | Type | |
|---|---|---|
| `ok` | `boolean` | Every mate holds and every part built. |
| `problems` | `{ mate: string; why: "conflict" \| "missing" }[]` | Mates the solve could not satisfy, or whose faces are gone. |
| `refound` | `string[]` | Mates whose face, edge or vertex was gone under its name and was found again where it was seen last (the references are moved there). |
| `errors` | `{ part: string; message: string }[]` | Parts that failed to build. |
| `free` | `number` | Degrees of freedom left. |
| `components` | `{ name: string; at: V3; rotate: V3; fixed: boolean; suppressed: boolean }[]` | Top-level components where the solve put them (mm, degrees about X, Y, Z). |
| `instances` | `number` | Components counted: pattern copies and parts inside sub-assemblies too, suppressed ones left out. |
| `volume` | `number` | mm³. |
| `mass` | `number \| null` | kg; null when some part has no material. |
| `com` | `V3 \| null` | Centre of mass, mm (of volume when a part has no material). |
| `box` | `{ min: V3; max: V3 } \| null` | Bounding box, mm. |
| `inertia` | `Inertia \| null` | Moments of inertia, kg·mm², along the assembly's axes; null without a mass. |
| `unweighed` | `string[]` | Parts with no material. |

### Overlap

| Name | Type | |
|---|---|---|
| `a` | `string` | First component. |
| `b` | `string` | Second component. |
| `volume` | `number` | Shared volume, mm³ (0 = they touch). |

### Replaced

| Name | Type | |
|---|---|---|
| `lost` | `string[]` | Mates and patterns deleted because their faces are gone. |

### StudyItem

| Name | Type | |
|---|---|---|
| `name` | `string` | As on the Simulation tab ("Fixed support 1"). |
| `type` | `string` | fixed, sliding, force, pressure, gravity, temp, conv, rad, heat, … |

### StudyBrief

| Name | Type | |
|---|---|---|
| `name` | `string` | The study's name. |
| `kind` | `string` | static, modal, buckling, thermal or flow. |
| `supports` | `number` | How many supports (thermal: cooling items). |
| `loads` | `number` | How many loads (thermal: heat items). |

### StudyResult

| Name | Type | |
|---|---|---|
| `study` | `string` | The study's name. |
| `kind` | `"static" \| "modal" \| "buckling" \| "thermal"` | What was worked out. |
| `passes` | `number` | Passes run. |
| `converged` | `boolean` | Whether the last pass met the accuracy target. |
| `errorPct` | `number \| null` | Error estimate of the last pass, % (null = not known). |
| `seconds` | `number` | How long the solve took. |
| `maxStress?` | `number` | Static: highest von Mises stress, MPa. |
| `maxDisplacement?` | `number` | Static: highest displacement, mm. |
| `safetyFactor?` | `number \| null` | Static: yield strength over the highest stress (null without a yield strength). |
| `reaction?` | `V3` | Static: the supports' total force, N. |
| `cases?` | `{ name: string; maxStress: number; maxDisplacement: number; safetyFactor: number \| null }[]` | Static with load cases: each case's own results. |
| `frequencies?` | `number[]` | Modal: natural frequencies, lowest first, Hz. |
| `rigidModes?` | `number` | Modal: rigid motions the supports leave free. |
| `massKg?` | `number` | Modal: the part's mass, kg. |
| `factors?` | `number[]` | Buckling: load factors, lowest first (the loads × factor buckle the part). |
| `reversed?` | `number \| null` | Buckling: the lowest factor with the loads turned round, when no factor is positive. |
| `maxTemp?` | `number` | Thermal: highest temperature, °C. |
| `minTemp?` | `number` | Thermal: lowest temperature, °C. |
| `heatIn?` | `number` | Thermal: heat put in, W. |
| `time?` | `number` | Thermal warm-up: its end time, s (the temperatures are at that time). |

### StudySettings

| Name | Type | |
|---|---|---|
| `passes?` | `number` | Passes, 1 to 6. |
| `modes?` | `number` | Modes to find (modal, buckling). |
| `ambient?` | `number` | Air temperature, °C (thermal). |
| `accuracy?` | `number` | Stop once the energy changes less than this, %. |

### VaultFile

| Name | Type | |
|---|---|---|
| `id` | `string` | The file's id in the vault. |
| `path` | `string` | Path in the vault, folders joined by /. |
| `name` | `string` | File name with its extension. |
| `folder` | `string` | Folder path ("" at the top). |
| `kind` | `string` | part, assembly, drawing, STEP, PDF, DXF, image, spreadsheet or file. |
| `version` | `number` | Latest version number. |
| `revision` | `string \| null` | Revision, once released. |
| `state` | `string` | Lifecycle state, such as "Draft" or "Released". |
| `checkedOutBy` | `string \| null` | Who has it checked out, or null. |
| `mine` | `boolean` | Checked out to you on this computer. |
| `date` | `string` | When the latest version was checked in (ISO time). |
| `user` | `string` | Who checked the latest version in. |
| `comment` | `string` | The latest version's comment. |
| `card` | `Readonly<Record<string, string>>` | Data card fields by name. |

### VaultVersion

| Name | Type | |
|---|---|---|
| `version` | `number` | Version number. |
| `revision` | `string \| null` | Revision at that version. |
| `state` | `string` | State the version was checked in with. |
| `date` | `string` | When (ISO time). |
| `user` | `string` | Who. |
| `comment` | `string` | The check-in comment. |

### VaultTree

| Name | Type | |
|---|---|---|
| `path` | `string` | The file's path. |
| `version` | `number` | The version meant. |
| `qty` | `number` | How many times it is used. |
| `children` | `VaultTree[]` | The next level. |

### VaultSearch

| Name | Type | |
|---|---|---|
| `text?` | `string` | Words in the name, path or data card. |
| `state?` | `string` | Lifecycle state. |
| `kind?` | `string` | part, assembly, drawing, STEP, PDF, DXF, image, spreadsheet or file. |
| `revision?` | `string` | Revision. |
| `checkedOutBy?` | `string` | Who has it checked out. |
| `folder?` | `string` | Only files in this folder and below. |
| `from?` | `string` | Checked in on or after this date ("2026-12-01"). |
| `to?` | `string` | Checked in on or before this date. |
| `fields?` | `Record<string, string>` | Data card values that must match. |
| `content?` | `string` | Text inside the documents (feature names, notes, properties). |

### CheckInOptions

| Name | Type | |
|---|---|---|
| `keep?` | `boolean` | Keep it checked out after the check-in (false). |

### SheetInfo

| Name | Type | |
|---|---|---|
| `name` | `string` | Sheet name ("Sheet1"). |
| `size` | `string` | Sheet size. |
| `views` | `string[]` | Names of the views on it. |

### ModelViewOptions

| Name | Type | |
|---|---|---|
| `at?` | `V2` | Centre on the sheet, mm (free room when left out). |
| `scale?` | `string \| number` | Own scale: "1:2", or 2 = 2:1. |
| `style?` | `"hlv" \| "hlr" \| "wire" \| "shaded" \| "shadedEdges"` | Hidden lines visible, removed, wireframe, shaded. |
| `name?` | `string` | View name (the app's next one when left out). |

### SectionOptions

| Name | Type | |
|---|---|---|
| `through` | `V3` | Model point the cutting line goes through, mm. |
| `dir?` | `"h" \| "v"` | Cutting line across the view (h, default) or up it (v). |
| `side?` | `"right" \| "left" \| "above" \| "below"` | Where the section goes (below for h, right for v). |
| `at?` | `V2` | Centre on the sheet, mm. |
| `name?` | `string` | View name. |

### DetailOptions

| Name | Type | |
|---|---|---|
| `center` | `V3` | Model point at the circle's centre, mm. |
| `radius` | `number` | Circle radius, model mm. |
| `scale?` | `string \| number` | Scale (twice the view's by default). |
| `at?` | `V2` | Centre on the sheet, mm (free room when left out). |
| `name?` | `string` | View name. |
