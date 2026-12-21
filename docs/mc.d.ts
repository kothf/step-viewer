// MöbiusCAD macro API v1: declarations for editors. Plain numbers are mm and degrees.
/** A length (mm) or angle (degrees) as a number, or text with a unit or variables: "2 in", "W / 2". */
type Num = number | string;
type V3 = [number, number, number];
/** A point on a drawing sheet, mm from its bottom-left corner. */
type V2 = [number, number];
/** A face by name: `feature.face("top")`. */
interface FaceRef { face: string }
/** An edge by the two faces that meet there: `feature.edges()`, `part.edge(a, b)`. */
interface EdgeRef { faces: [string, string] }
/** A face of a component: `component.ref(face)`. */
interface MateRef { comp: string; face: string }
/** Where a sketch goes: a standard plane, a flat face or a plane feature. */
type Plane = "XY" | "XZ" | "YZ" | FaceRef | Feature;
/** A face: a FaceRef or a face name. */
type Face = FaceRef | string;
type MateType = "coincident" | "parallel" | "perpendicular" | "tangent" | "concentric" | "distance" | "angle" | "lock";

interface Mc {
  /** Version of this API (1). It goes up only when a script written for it would stop working. */
  readonly apiVersion: number;
  /** The app's version, such as "1.900.0". */
  readonly version: string;
  /** The length unit of the part or assembly ("mm" for a new one). Numbers in the API are always mm. */
  readonly units: string;
  /** The part the run works on: the open one or the one `mc.newPart()` made; null when there is none. */
  readonly part: Part | null;
  /** The assembly the run works on: the open one or the one `mc.newAsm()` made; null when there is none. */
  readonly asm: Asm | null;
  /** Starts a new part (default name "Part1"). It opens in a new tab when the macro ends. Refused while an assembly is open: use `asm.newPart()`. */
  newPart(name?: string): Part;
  /** Starts a new assembly (default name "Assembly1"). It opens when the macro ends. */
  newAsm(name?: string): Asm;
  /** The same as `log`. */
  log(...values: unknown[]): void;
  /** Values the user typed for a plugin command, by parameter id (lengths in mm, angles in degrees). Empty for a macro. */
  readonly params: Readonly<Record<string, number | string | boolean>>;
  /** Why the macro is running when it runs on its own (set in the Macros window: a part opens, before it is saved, a variable changes); null when it was started by hand. */
  readonly event: MacroEvent | null;
  /** What was picked in the view when the run started: faces by name and edges, ready for `fillet`, `sketch` and `edge`. */
  selection(): Selection;
  /** Marks the user drew on the model with the Assistant's pen, numbered from 1 ([] when none): points clicked in turn, circles, lines, rectangles, free lines, regions taken with the lasso, pictures put on a face. On a flat face `at`, `r`, `w`, `h` and `uv` are in the sketch frame `p.sketch({ face })` uses. */
  marks(): Mark[];
  /** Questions to the person running the macro: a value, a text, a choice, yes or no, picks in the view, a file. */
  readonly ask: Ask;
  /** The vault open in the app: search it, read files' history and references, check the document on screen out and in. Null when no vault is open. */
  readonly vault: Vault | null;
  /** Asks for a drawing of the part (or assembly) as it is when the macro ends: standard views on one sheet, title block filled. One per run. */
  drawing(options?: DrawingOptions): Drawing;
  /** The drawing open on screen, to change it: the same steps as a new drawing. Null when no drawing is open. While a drawing is open, macros cannot reach parts or assemblies. */
  readonly activeDrawing: Drawing | null;
}

interface Ask {
  /** Asks for a number. The person may type a unit ("2 in", "30 deg"); the answer comes in mm, degrees, or as typed with unit "none". */
  value(prompt: string, def?: number, options?: ValueOptions): Promise<number>;
  /** Asks for a line of text. */
  text(prompt: string, def?: string): Promise<string>;
  /** Asks for one of 2 to 50 options; gives the option. */
  choice(prompt: string, options: string[], def?: string): Promise<string>;
  /** Asks a yes or no question; true for Yes. */
  yesNo(prompt: string): Promise<boolean>;
  /** Asks to pick faces or edges in the view (the Macros window steps aside; Done ends the picking). Gives them like `mc.selection()`. */
  pick(prompt: string, options?: PickOptions): Promise<Selection>;
  /** Asks for a text file (CSV, TXT, JSON or TSV, at most 5 MB); gives its name and text. */
  file(prompt?: string, options?: { accept?: ("csv" | "txt" | "json" | "tsv")[] }): Promise<TextFile>;
}

interface Part {
  /** The part's name; can be set. */
  name: string;
  /** Every feature in tree order. */
  features(): FeatureInfo[];
  /** A feature by name or id. Sketch methods work only on sketches. */
  feature(key: string): Feature & Sketch;
  /** Global variables with their values (mm, degrees). */
  vars(): VarInfo[];
  /** Adds or changes a global variable. Values that use it follow. */
  setVar(name: string, expr: Num, kind?: "length" | "angle" | "number"): void;
  /** Removes a global variable. */
  removeVar(name: string): void;
  /** The value of a variable or a dimension ("D1@Sketch2"), mm or degrees. */
  dim(name: string): number;
  /** Changes a sketch dimension, "D1@Sketch2", or a feature's own value, "depth@Extrude1" (the names `drivers()` gives). */
  setDim(name: string, value: Num): void;
  /** A copy of the part document, as saved in the file. */
  json(): Record<string, any>;
  /** The part's properties (title, part number, description, revision, author), as on File ▸ Properties. Set one, or assign an object to set several; an empty text clears one. */
  props: PartProps;
  /** The part's custom properties: your own names with text values. They show in File ▸ Properties and in drawing notes. */
  readonly custom: CustomProps;
  /** The material's name, or null. Set a name from the material library or your own materials (another designation such as "AISI 1045" also finds it); null removes it. An unknown name is an error that lists near names. */
  material: string | null;
  /** Names of the part's configurations ("Default" when it has none yet). */
  configs(): string[];
  /** The active configuration. */
  readonly config: string;
  /** Adds a configuration with the current values and makes it active; what you change next belongs to it. */
  addConfig(name: string): void;
  /** Makes a configuration active: its values, suppression and material go into the part. */
  activate(name: string): void;
  /** Removes a configuration; removing the active one activates the first other. The last one stays. */
  removeConfig(name: string): void;
  /** Every configuration as a CSV table: one row each, one column per value (the app's configuration table). */
  configTable(): string;
  /** Reads a configuration table: a row changes the configuration of that name or adds one; empty cells keep the value. Unknown columns are an error. */
  setConfigTable(csv: string): TableResult;
  /** Renames a feature. Refused when another feature has the name. */
  rename(feature: Feature | string, name: string): Feature;
  /** Moves a feature in the tree. Refused when a feature would come before one it uses. */
  move(feature: Feature | string, where: { before?: Feature | string; after?: Feature | string }): void;
  /** Makes a file of the part as it is now: STEP, STL or 3MF ("dxf" = the flat pattern of a sheet metal part). The files are saved when the macro ends without an error. */
  export(format: "step" | "stl" | "3mf" | "dxf", options?: ExportOptions): Promise<Exported>;
  /** Asks for a STEP, IGES or BREP file and adds its bodies as an Insert body feature (healed when it holds no solid, or when `heal` is true). */
  insert(prompt?: string, options?: { heal?: boolean; name?: string }): Promise<Feature>;
  /** A new sketch on "XY" (default), "XZ", "YZ", a flat face (`feature.face(…)`) or a plane feature. */
  sketch(plane?: Plane, name?: string): Sketch;
  /** Extrudes the sketch's closed outlines (default depth 10 mm). */
  extrude(sketch: Sketch | string, depth?: Num | ExtrudeOptions): Feature;
  /** Cuts the sketch's outlines into the part, through all unless a depth or an end is given. */
  cut(sketch: Sketch | string, depth?: Num | ExtrudeOptions): Feature;
  /** Turns the sketch about "X", "Y" (default), "Z" or a line of the sketch; 360° unless an angle is given. */
  revolve(sketch: Sketch | string, options?: RevolveOptions): Feature;
  /** Rounds edges. */
  fillet(edges: EdgeRef | EdgeRef[], radius: Num, name?: string): Feature;
  /** Bevels edges by one distance. */
  chamfer(edges: EdgeRef | EdgeRef[], distance: Num, name?: string): Feature;
  /** A reference plane offset from a plane or face (default XY, 10 mm). */
  plane(options?: PlaneOptions): Feature;
  /** Holes on a flat face or plane, centres in the face's axes (x, y along the part's X and Y on a top face), mm. A `size` takes diameters, threads and counterbores from the hole table. */
  hole(on: Plane, at: [Num, Num] | [Num, Num][], options?: HoleOptions): Feature;
  /** Hollows the part, opening the given faces (none: a closed hollow). */
  shell(faces: Face | Face[], thickness: Num, options?: { outward?: boolean; name?: string }): Feature;
  /** Tilts faces by an angle (degrees, 0 to 90) about where they meet the neutral plane (XY). */
  draft(faces: Face | Face[], angle: Num, options?: { plane?: Plane; flip?: boolean; name?: string }): Feature;
  /** Mirrors features about a plane or flat face; no features mirrors the whole body. */
  mirror(plane: Plane, features?: (Feature | string)[] | Feature | string, options?: { merge?: boolean; name?: string }): Feature;
  /** Copies features along one or two directions. */
  pattern(features: (Feature | string)[] | Feature | string, options: LinearPatternOptions): Feature;
  /** Copies features round an axis, spread over `angle` (360) or `angle` apart when `equal` is false. */
  circularPattern(features: (Feature | string)[] | Feature | string, options: CircularPatternOptions): Feature;
  /** A helix on the sketch's circle; give two of pitch, revs and height. A path for `sweep`. */
  helix(sketch: Sketch | string, options: HelixOptions): Feature;
  /** Sweeps a closed profile, or a round one of a diameter, along a sketch, helix or curve. */
  sweep(profile: Sketch | string | { diameter: Num }, path: Sketch | Feature | string, options?: SweepOptions): Feature;
  /** Joins two or more closed profiles in order. */
  loft(profiles: (Sketch | string)[], options?: LoftOptions): Feature;
  /** A thread from a round edge along its face: cosmetic by default, `modelled: true` cuts it. Set `internal` for a hole. */
  thread(edge: EdgeRef, options?: ThreadOptions): Feature;
  /** A reference axis: along a straight edge, the axis of a round face or where two planes meet. */
  axis(ref: EdgeRef | Face | [Plane, Plane], name?: string): Feature;
  /** The edge where two faces meet. */
  edge(a: FaceRef | string, b: FaceRef | string): EdgeRef;
  /** Adds any feature as JSON (what `json()` shows); a free id and name are kept. */
  add(json: object, options?: { before?: Feature | string }): Feature & Sketch;
  /** Changes values of a feature: numbers are mm or degrees, text keeps an expression, null deletes a key. */
  edit(feature: Feature | string, patch: object): Feature;
  /** Deletes a feature; with `withChildren` also the features that use it. */
  remove(feature: Feature | string, options?: { withChildren?: boolean }): void;
  /** Suppresses (or with false unsuppresses) a feature and what depends on it. */
  suppress(feature: Feature | string, on?: boolean): void;
  /** Moves the rollback bar after a feature; null rolls to the end. */
  rollTo(feature: Feature | string | null): void;
  /** Builds the part as it is now and says what came out: volume, mass, faces, edges, errors. Use `await`. */
  build(): Promise<BuildInfo>;
  /** The feature that made a face (of an edge: its first face), or null for a name no feature made. */
  owner(ref: FaceRef | EdgeRef | string): Feature | null;
  /** The values that set a face's size and place: the dimensions of its sketch curve first (those on the curve, then those on its end points), then the values of the feature that made it. Pass a `name` to `setDim`. */
  drivers(ref: FaceRef | EdgeRef | string): Driver[];
  /** Faces of the built part that fit every field of the filter, in build order. Builds first when needed: use `await`. */
  faces(filter?: FaceFilter): Promise<FaceRef[]>;
  /** The one face that fits the filter; an error naming the fits when there are none or several. */
  face(filter: FaceFilter): Promise<FaceRef>;
  /** What the build says about one face: kind, feature, area, point, normal or axis, radius. */
  faceInfo(ref: FaceRef | string): Promise<BuildFace>;
  /** The faces that share an edge with a face. */
  adjacent(ref: FaceRef | string): Promise<FaceRef[]>;
  /** Distance and angle between flat faces, round faces (by their axis), spheres (by their centre) and points [x, y, z]. Distance is null where the two meet (planes at an angle); angle is null with a point. */
  measure(a: FaceRef | string | V3, b: FaceRef | string | V3): Promise<Measured>;
  /** The part's studies: name, kind and how many supports and loads each has. */
  studies(): StudyBrief[];
  /** A study by its name, or null. */
  study(name: string): Study | null;
  /** Adds a study (static by default). Flow studies are made on the Simulation tab. */
  newStudy(kind?: "static" | "modal" | "buckling" | "thermal", name?: string): Study;
  /** Deletes a study. */
  removeStudy(study: string | Study): void;
  /** Runs a study of the part as it is now and gives its main results. The run waits (the clock stops meanwhile); a run on files and the assistant cannot solve. Give the part a material first. */
  solve(study: string | Study): Promise<StudyResult>;
}

interface Feature {
  /** Id in the document; stays when the feature is renamed. */
  readonly id: string;
  /** Name in the Features tree. */
  readonly name: string;
  /** Feature type, such as "extrude" or "sketch". */
  readonly type: string;
  /** A face this feature made: "top" (far end, default), "bottom" (start) or the side made by a sketch entity's id. */
  face(which?: string): FaceRef;
  /** Edges of an extrude: between side faces (default), or round the top or bottom face. */
  edges(which?: "sides" | "top" | "bottom"): EdgeRef[];
}

interface Sketch extends Feature {
  /** A point; gives its id. */
  point(x: Num, y: Num): string;
  /** A line; gives its id. */
  line(x1: Num, y1: Num, x2: Num, y2: Num): string;
  /** A construction line (an axis for `revolve`, never part of a profile). */
  centerline(x1: Num, y1: Num, x2: Num, y2: Num): string;
  /** Lines through the points, closed unless `closed` is false; gives the line ids. Corners typed with variable names ("L - T") follow those variables: the outline is then fully defined. */
  polyline(points: [Num, Num][], closed?: boolean): string[];
  /** A rectangle about its centre; gives the bottom, right, top and left line ids. Sizes given as expressions are dimensioned. */
  rect(cx: Num, cy: Num, width: Num, height: Num): string[];
  /** A circle; gives its id. A radius given as an expression is dimensioned. */
  circle(cx: Num, cy: Num, radius: Num): string;
  /** An arc anticlockwise from angle `from` to `to` (degrees); gives its id. */
  arc(cx: Num, cy: Num, radius: Num, from: Num, to: Num): string;
  /** A regular polygon through a circle of that radius; gives the line ids. */
  polygon(cx: Num, cy: Num, radius: Num, sides: number, rotation?: Num): string[];
  /** A slot between two centres; gives its two lines and two arcs. */
  slot(x1: Num, y1: Num, x2: Num, y2: Num, width: Num): string[];
  /** A smooth curve through the points, open unless `closed`; gives its id. */
  spline(points: [Num, Num][], closed?: boolean): string;
  /** An ellipse with half axes `a` along `angle` (degrees) and `b` across it; gives its id. */
  ellipse(cx: Num, cy: Num, a: Num, b: Num, angle?: Num): string;
  /** Text starting at (x, y), capitals `height` tall; extrude or cut it like any profile. Gives its id. */
  text(x: Num, y: Num, text: string, height: Num, options?: TextOptions): string;
  /** Copies of lines, arcs and circles moved `distance` to one side: + = outwards round a closed chain, else to the left going along the first curve given. Corners of lines are mitred; an arc must meet its neighbours tangent. Gives the new ids. */
  offset(ids: string | string[], distance: Num): string[];
  /** Id of the sketch origin, for relations and dimensions. */
  readonly origin: string;
  /** Adds a relation and solves: horizontal, vertical, coincident (two points, or a point on a curve), midpoint, parallel, perpendicular, collinear, tangent, equal, concentric, fix, symmetric (two points or lines and a centreline). Refused when it conflicts. Gives its id. */
  relate(type: string, ...items: string[]): string;
  /** Adds a dimension and solves: length (a line), distance, hdistance, vdistance, radius, diameter, angle (two lines, degrees). No value = the size as drawn. Refused when the sketch already sets that size, unless `driven` (then it only reads it). Gives its name for `setDim`. */
  dimension(type: string, items: string | string[], value?: Num, options?: { driven?: boolean }): string;
  /** Takes a relation off (it does not move anything). */
  removeRelation(id: string): void;
  /** Takes a dimension off by its name. */
  removeDimension(name: string): void;
  /** Makes curves construction geometry (never part of a profile), or ordinary again with `false`. */
  construction(ids: string | string[], on?: boolean): void;
  /** Where a point is now (mm, in the sketch). */
  at(point: string): [number, number];
  /** The start and end point ids of a line, arc or open spline. */
  ends(id: string): [string, string];
  /** The centre point id of a circle, arc or ellipse. */
  center(id: string): string;
  /** One point or curve as it is now. */
  entity(id: string): SketchEntity;
  /** Every point and curve of the sketch. */
  entities(): SketchEntity[];
  /** Every relation of the sketch. */
  relations(): SketchRelation[];
  /** Every dimension of the sketch. */
  dimensions(): SketchDimension[];
  /** Whether the sketch is fully defined, under defined, over defined or in conflict, and what can still move. */
  status(): SketchStatus;
}

interface Study {
  /** The study's name. */
  readonly name: string;
  /** What it works out. */
  readonly kind: "static" | "modal" | "buckling" | "thermal" | "flow";
  /** Holds faces still (static, modal, buckling). */
  fixed(faces: Face | Face[]): StudyItem;
  /** Lets faces slide in their plane but not leave it. */
  sliding(faces: Face | Face[]): StudyItem;
  /** A force spread over faces: a number or "2 kN" pushes into the faces, [x, y, z] N acts along those axes. */
  force(faces: Face | Face[], value: number | string | V3): StudyItem;
  /** Pressure on faces, MPa (or "2 bar", "50 kPa"). */
  pressure(faces: Face | Face[], value: number | string): StudyItem;
  /** The part's own weight: direction (default down, [0, 0, -1]) and g in m/s² (default 9.80665). */
  gravity(dir?: V3, g?: number): StudyItem;
  /** Holds faces at a temperature, °C (thermal). */
  temperature(faces: Face | Face[], t: number): StudyItem;
  /** Air carries heat away: film coefficient W/(m²·K), air °C (default the study's). "all" = every open face. */
  convection(faces: Face | Face[] | "all", h: number, ambient?: number): StudyItem;
  /** Heat radiated to the surroundings (emissivity default 0.9). */
  radiation(faces: Face | Face[] | "all", emissivity?: number): StudyItem;
  /** Heat made on faces or in the whole body ("body"), W. */
  heat(faces: Face | Face[] | "body", watts: number | string): StudyItem;
  /** Passes, mode count, air temperature or accuracy target. */
  set(settings: StudySettings): void;
  /** Its supports and loads, by name and type. */
  items(): StudyItem[];
  /** Deletes a support or load. */
  remove(item: string | StudyItem): void;
}

interface Vault {
  /** The vault's name. */
  readonly name: string;
  /** Who works in the vault on this computer. */
  readonly user: string;
  /** The vault file of the document on screen when the run started, or null when it is not a vault file. */
  readonly current: VaultFile | null;
  /** Files the vault's search finds, sorted by path: a text looks in names, paths and data cards; an object narrows by state, kind, revision, who has it checked out, folder, dates, data card fields or text inside documents. Release outputs (PDF, STEP made at release) are left out. */
  search(query: string | VaultSearch): Promise<VaultFile[]>;
  /** Every file in a folder and the folders below it; every file with no folder. */
  files(folder?: string): Promise<VaultFile[]>;
  /** One file by id, path or file name. A name two folders share is refused with both paths; a name not found gets the nearest names. */
  file(ref: string): Promise<VaultFile>;
  /** The file's versions, oldest first. */
  history(ref: string): Promise<VaultVersion[]>;
  /** The files whose latest version uses this one, each with the files using it in turn. */
  whereUsed(ref: string): Promise<VaultTree[]>;
  /** The files this one uses, at the versions its latest version was checked in with. */
  contains(ref: string): Promise<VaultTree[]>;
  /** Checks the document on screen out to you when the run ends well, before its changes are applied; false when it is checked out to you already. Refused when it is not a vault file, someone else has it, its state cannot be checked out, or the vault has a newer version than the one on screen. */
  checkOut(): boolean;
  /** Checks the document on screen in after the run's changes are applied, as the next version (none when nothing changed). It must be checked out to you, or by `checkOut()` in this run; the vault may need a comment. */
  checkIn(comment?: string, options?: CheckInOptions): void;
}

interface Asm {
  /** The assembly's name; can be set. */
  name: string;
  /** The parts inside the assembly and how many components use each. */
  parts(): PartInfo[];
  /** A new part inside the assembly; insert it with `insert`. */
  newPart(name?: string): Part;
  /** A part inside the assembly from a whole part document, as `json()` of a part gives it (recordings use it); insert it with `insert`. */
  addPart(json: Record<string, any>): Part;
  /** A part of the assembly by name, to change it. */
  part(key: string): Part;
  /** A new sub-assembly inside this one: add parts and mates to it like an assembly, then `insert` it; it moves as one. */
  newSub(name?: string): Asm;
  /** A sub-assembly of this one by name, to change it. */
  sub(key: string): Asm;
  /** Every component with its part and place. */
  components(): ComponentInfo[];
  /** A component by name or id. */
  component(key: string): Component;
  /** Places a part or sub-assembly. The first component is fixed; names follow "Part<n>". */
  insert(part: Part | Asm | string, options?: InsertOptions): Component;
  /** Moves a component to a place (mm) and turns it (degrees about X, Y, Z). */
  move(component: Component | string, options: MoveOptions): void;
  /** Gives a component another name. */
  rename(component: Component | string, name: string): void;
  /** Fixes a component in place (false floats it). */
  fix(component: Component | string, on?: boolean): void;
  /** Suppresses a component (false brings it back). */
  suppress(component: Component | string, on?: boolean): void;
  /** Puts another part (or sub-assembly) in a component's place. Mates and patterns on faces the new part lacks are deleted and listed; the old part goes when nothing else uses it. */
  replace(component: Component | string, part: Part | Asm | string): Replaced;
  /** Solves the mates as the app does and weighs the assembly: placements, problems, mass, centre of mass, inertia. The solved places are kept. */
  build(): Promise<AsmBuildInfo>;
  /** Components that overlap after the solve, with the shared volume (mm³); `touch` also lists pairs that only touch. */
  interference(options?: { touch?: boolean }): Promise<Overlap[]>;
  /** Deletes a component with its mates; a part nothing uses goes too. */
  remove(component: Component | string): void;
  /** Mates two components' faces. Distance in mm, angle in degrees. The app solves mates when the macro ends. */
  mate(type: MateType, a: MateRef, b: MateRef, value?: number | MateOptions): Made;
  /** Repeats components along a face's normal (linear) or about a round face's axis (circular). */
  pattern(seeds: Component | Component[], options: PatternOptions): Made;
  /** Every mate. */
  mates(): MateInfo[];
  /** Deletes a mate by name or id. */
  removeMate(key: string): void;
  /** Suppresses a mate by name or id (false brings it back). */
  suppressMate(key: string, on?: boolean): void;
  /** Suppresses a component pattern by name or id: its copies are left out (false brings them back). */
  suppressPattern(key: string, on?: boolean): void;
  /** Deletes a component pattern by name or id; its seeds stay. */
  removePattern(key: string): void;
  /** Bill of materials of the top level, patterns counted. */
  bom(): BomRow[];
  /** A copy of the assembly document. */
  json(): Record<string, any>;
  /** Makes a file of the whole assembly (patterns and sub-assemblies included), saved when the macro ends without an error. */
  export(format: "step" | "stl" | "3mf", options?: ExportOptions): Promise<Exported>;
}

interface Component {
  /** Id in the assembly. */
  readonly id: string;
  /** Name, such as "Pin<1>". */
  readonly name: string;
  /** Name of its part. */
  readonly part: string;
  /** A face of this component, for `mate` and `pattern`. */
  ref(face: FaceRef | string): MateRef;
}

interface Drawing {
  /** What the drawing shows. */
  readonly of: "part" | "asm";
  /** Saves the drawing as PDF once its views are made (every sheet). */
  exportPdf(name?: string): Drawing;
  /** Saves the sheet as DXF (AutoCAD 2000) once its views are made. */
  exportDxf(name?: string): Drawing;
  /** What will be made, as data. */
  json(): Record<string, any>;
  /** The drawing's name (null when not given). */
  readonly name: string | null;
  /** Projection of the sheets. */
  readonly projection: "first" | "third";
  /** The sheets: name, size and the names of the views on each. */
  readonly sheets: SheetInfo[];
  /** The sheet new views go on. */
  readonly sheet: string;
  /** A view by name, on any sheet; null when there is none. */
  view(name: string): DrawingView | null;
  /** Every view on the current sheet. */
  views(): DrawingView[];
  /** Adds a sheet (same size unless given) and makes it current. */
  addSheet(options?: { size?: string }): Drawing;
  /** Makes a sheet current, by name or number (1 = the first). */
  useSheet(sheet: string | number): Drawing;
  /** Front, top and side lined up at a scale that fits; the sheet must be empty. */
  standard(): [DrawingView, DrawingView, DrawingView];
  /** A view of the model from one side. Without `at` it goes to free room on the sheet. */
  modelView(orient: "front" | "back" | "left" | "right" | "top" | "bottom" | "iso", options?: ModelViewOptions): DrawingView;
  /** A view projected from another, lined up with it on that side (by the sheet's projection). */
  projected(of: DrawingView | string, side: "right" | "left" | "above" | "below", options?: { at?: V2; name?: string }): DrawingView;
  /** A section view: a cutting line through a model point, across the view ("h") or up it ("v"). Takes the next free letter. */
  section(of: DrawingView | string, options: SectionOptions): DrawingView;
  /** A detail view: a circle about a model point, drawn larger (twice the view's scale by default). */
  detail(of: DrawingView | string, options: DetailOptions): DrawingView;
  /** Moves a view's centre to a sheet point; views projected from it come along. */
  move(view: DrawingView | string, at: V2): Drawing;
  /** A model or detail view's own scale ("1:2", 2 = 2:1), or null for the sheet's. */
  setScale(view: DrawingView | string, scale: string | number | null): Drawing;
  /** Removes a view and the views made from it. */
  remove(view: DrawingView | string): void;
  /** The model's dimensions, each once where it reads best; with a view, only those on it. */
  dimensions(view?: DrawingView | string): Drawing;
  /** A note at a sheet point. */
  note(text: string, at: V2): Drawing;
  /** Balloons on a view: one per item it shows (BOM items of an assembly). */
  balloons(view: DrawingView | string): Drawing;
  /** A bill of materials at the title block: top-level components or every part. Drawings of assemblies only. */
  bom(options?: { mode?: "top" | "parts" }): Drawing;
  /** Title block fields. */
  setProps(props: { title?: string; number?: string; revision?: string; material?: string; author?: string; checked?: string; approved?: string; company?: string }): Drawing;
}

interface DrawingView {
  /** Its name, as the drawing's tree shows it. */
  readonly name: string;
  /** What kind of view it is. */
  readonly kind: "model" | "projected" | "section" | "detail" | "aux";
  /** A section's or detail's letter. */
  readonly letter: string | null;
  /** The sheet it is on. */
  readonly sheet: string | null;
  /** Moves its centre to a sheet point. */
  move(at: V2): Drawing;
  /** Its own scale, or null for the sheet's. */
  setScale(scale: string | number | null): Drawing;
  /** Removes it and the views made from it. */
  remove(): void;
  /** The model's dimensions that fit on it. */
  dimensions(): Drawing;
  /** Balloons on it. */
  balloons(): Drawing;
}

interface BuildInfo {
  /** True when every feature built. */
  readonly ok: boolean;
  /** Features that failed and why. */
  readonly errors: BuildError[];
  /** Volume, mm³. */
  readonly volume: number;
  /** Surface area, mm². */
  readonly area: number;
  /** Mass, kg (null without a material). */
  readonly mass: number | null;
  /** Centre of mass, mm. */
  readonly com: V3 | null;
  /** Bounding box, mm. */
  readonly box: { min: V3; max: V3 } | null;
  /** Solid bodies. */
  readonly bodies: number;
  /** Mass moments of inertia, kg·mm² (null without a material). */
  readonly inertia: Inertia | null;
  /** Every face by name. */
  readonly faces: BuildFace[];
  /** Every edge by its two faces. */
  readonly edges: BuildEdge[];
}

interface BuildFace {
  /** Face name, usable as a FaceRef's `face`. */
  readonly name: string;
  /** plane, cylinder, cone, sphere, torus or other. */
  readonly kind: string;
  /** Name of the feature that made the face. */
  readonly feature: string | null;
  /** Area, mm². */
  readonly area: number;
  /** A flat face's centre of area, the middle of a round face's axis, a sphere's centre (mm). */
  readonly point: V3;
  /** Axis direction of a round face. */
  readonly axis?: V3;
  /** Outward normal of a flat face. */
  readonly normal?: V3;
  /** Radius of a round face, mm. */
  readonly radius?: number;
}

interface BuildEdge {
  /** The two faces that meet there. */
  readonly faces: [string, string];
  /** line, circle or other. */
  readonly kind: string;
  /** Length, mm. */
  readonly length: number;
  /** Radius of a round edge, mm. */
  readonly radius?: number;
}

interface BuildError {
  /** Feature name. */
  readonly feature: string;
  /** What went wrong. */
  readonly message: string;
}

interface FeatureInfo {
  /** Id. */
  readonly id: string;
  /** Name. */
  readonly name: string;
  /** Type. */
  readonly type: string;
  /** Suppressed. */
  readonly suppressed: boolean;
}

interface VarInfo {
  /** Name. */
  readonly name: string;
  /** Expression as typed. */
  readonly expr: string;
  /** Value, mm or degrees. */
  readonly value: number;
}

interface Selection {
  /** Picked faces. */
  readonly faces: FaceRef[];
  /** Picked edges. */
  readonly edges: EdgeRef[];
}

interface Mark {
  /** Its number, from 1. */
  readonly n: number;
  /** What was drawn: a point is one clicked spot, numbered in the order clicked; a region is a loop drawn round part of the model; a picture is a photo or sketch put on a face. */
  readonly kind: "point" | "circle" | "line" | "rect" | "stroke" | "region" | "picture";
  /** The face it lies on, by name (a region's largest face). */
  readonly face: string;
  /** The feature that made that face. */
  readonly feature: string | null;
  /** The face is flat, so the sketch-frame values are there. */
  readonly flat: boolean;
  /** Point, circle centre or rectangle middle in the face's sketch frame, mm. */
  readonly at?: [number, number];
  /** Circle radius, mm. */
  readonly r?: number;
  /** Rectangle width along the sketch X, mm. */
  readonly w?: number;
  /** Rectangle height along the sketch Y, mm. */
  readonly h?: number;
  /** Line or free-line points in the face's sketch frame, mm. */
  readonly uv?: [number, number][];
  /** A point's outward face normal in part coordinates (points only). */
  readonly normal?: V3;
  /** A region's faces with their share of what the loop saw, the largest first (regions only). */
  readonly faces?: { face: string; feature: string | null; share: number }[];
  /** A picture mark's picture: which of the pictures sent with the request it is (from 1), its file name and size in px (pictures only). */
  readonly picture?: { image: number; name: string; w: number; h: number };
  /** A region's box in part coordinates, [min, max], mm (regions only). */
  readonly box?: [V3, V3];
  /** The mark's points in part coordinates, mm (a region's middle). */
  readonly points: V3[];
}

interface ExtrudeOptions {
  /** Depth (blind and mid). */
  depth?: Num;
  /** End: blind (default for extrude), through all (default for cut) or both ways from the sketch. */
  end?: "blind" | "through" | "mid";
  /** The other way. */
  flip?: boolean;
  /** false: a new body instead of joining (extrude only). */
  merge?: boolean;
  /** Feature name. */
  name?: string;
}

interface RevolveOptions {
  /** Axis, or a line id of the sketch. */
  axis?: "X" | "Y" | "Z" | string;
  /** Angle, degrees (360). */
  angle?: Num;
  /** Cut instead of add. */
  cut?: boolean;
  /** Feature name. */
  name?: string;
}

interface PlaneOptions {
  /** The plane or face it is offset from (XY). */
  base?: Plane;
  /** Offset, mm (10). */
  offset?: Num;
  /** Feature name. */
  name?: string;
}

interface DrawingOptions {
  /** What to draw (the assembly when one is open). */
  of?: "part" | "asm";
  /** Sheet size (A3). */
  size?: "A4" | "A3" | "A2" | "A1" | "A0" | "ANSI A" | "ANSI B" | "ANSI C" | "ANSI D" | "ANSI E";
  /** Title block (ANSI for ANSI sizes, else ISO). */
  format?: "iso" | "ansi" | "gost";
  /** Projection (third for ANSI, else first). */
  projection?: "first" | "third";
  /** Front, top and side, or an empty sheet. */
  views?: "standard" | "none";
  /** Drawing name. */
  name?: string;
  /** Title block: title. */
  title?: string;
  /** Title block: drawing number. */
  number?: string;
  /** Title block: material. */
  material?: string;
  /** Title block: drawn by. */
  author?: string;
}

interface InsertOptions {
  /** Place, mm. */
  at?: V3;
  /** Turn about X, Y, Z, degrees. */
  rotate?: V3;
  /** Fixed (the first component is). */
  fixed?: boolean;
  /** Component name. */
  name?: string;
}

interface MoveOptions {
  /** Place, mm. */
  at?: V3;
  /** Turn about X, Y, Z, degrees. */
  rotate?: V3;
}

interface MateOptions {
  /** Distance (mm) or angle (degrees). */
  value?: number;
  /** The other side. */
  flip?: boolean;
  /** Normals the same way or opposite. */
  align?: "aligned" | "anti";
  /** Mate name. */
  name?: string;
}

interface PatternOptions {
  /** A face: its normal (linear) or a round face's axis (circular). */
  readonly dir: MateRef;
  /** Kind (linear). */
  kind?: "linear" | "circular";
  /** Instances with the seed, 2 to 1000 (2). */
  count?: number;
  /** Step, mm or degrees. */
  spacing?: number;
  /** Circular: spread evenly over the spacing. */
  equal?: boolean;
  /** The other way. */
  flip?: boolean;
  /** Pattern name. */
  name?: string;
}

interface PartInfo {
  /** Key in the assembly. */
  readonly key: string;
  /** Name. */
  readonly name: string;
  /** Components that use it. */
  readonly uses: number;
  /** A sub-assembly, not a part. */
  readonly sub: boolean;
}

interface ComponentInfo {
  /** Id. */
  readonly id: string;
  /** Name. */
  readonly name: string;
  /** Part name. */
  readonly part: string;
  /** Fixed. */
  readonly fixed: boolean;
  /** Suppressed. */
  readonly suppressed: boolean;
  /** Place, mm. */
  readonly at: V3;
}

interface MateInfo {
  /** Id. */
  readonly id: string;
  /** Name. */
  readonly name: string;
  /** Type. */
  readonly type: MateType;
  /** First face. */
  readonly a: MateRef;
  /** Second face. */
  readonly b: MateRef;
  /** Suppressed. */
  readonly suppressed: boolean;
}

interface BomRow {
  /** Item number. */
  readonly item: number;
  /** Part name. */
  readonly name: string;
  /** Quantity. */
  readonly qty: number;
}

interface Made {
  /** Id. */
  readonly id: string;
  /** Name. */
  readonly name: string;
  /** Type. */
  readonly type: string;
}

interface PartProps {
  /** Title. */
  title?: string;
  /** Part number. */
  partNumber?: string;
  /** Description. */
  description?: string;
  /** Revision. */
  revision?: string;
  /** Author. */
  author?: string;
}

interface CustomProps {
  /** A custom property's value, or null. */
  get(name: string): string | null;
  /** Adds or changes a custom property. */
  set(name: string, value: string | number): void;
  /** Removes a custom property. */
  remove(name: string): void;
  /** Every custom property. */
  all(): Record<string, string>;
}

interface Inertia {
  /** Moments (xx, yy, zz) and products (xy = ∫xy dm) at the centre of mass, along the part's axes. */
  readonly atCom: { xx: number; yy: number; zz: number; xy: number; yz: number; zx: number };
  /** Principal moments, smallest first. */
  readonly principal: V3;
  /** Their axes. */
  readonly axes: [V3, V3, V3];
}

interface TableResult {
  /** Configurations the table added. */
  readonly added: string[];
  /** Configurations the table changed. */
  readonly changed: string[];
}

interface Driver {
  /** "D1@Sketch1" for a sketch dimension, "depth@Extrude1" for a feature's value: `setDim` takes it. */
  readonly name: string;
  /** Its value in mm or degrees. */
  readonly value: number;
  /** Unit of `value`. */
  readonly unit: "mm" | "deg";
  /** The expression it follows, when it has one. */
  readonly expr?: string;
}

interface FaceFilter {
  /** plane, cylinder, cone, sphere, torus or other. */
  kind?: string | string[];
  /** Outward normal of a flat face, within `tol`. */
  normal?: V3;
  /** Axis of a round face, either way, within `tol`. */
  axis?: V3;
  /** Radius of a round face, mm. */
  radius?: number;
  /** The feature that made the face. */
  feature?: string | Feature;
  /** Angle tolerance in degrees, default 1. */
  tol?: number;
}

interface Measured {
  /** mm: between parallel planes, a plane and a parallel axis, two axes, or to a point; null where they meet. */
  readonly distance: number | null;
  /** Degrees: between planes 0..180, with an axis 0..90; null with a point. */
  readonly angle: number | null;
}

interface SketchEntity {
  /** Its id. */
  readonly id: string;
  /** point, line, circle, arc, ellipse, spline or text. */
  readonly type: string;
  /** Construction geometry. */
  readonly construction?: boolean;
  /** A point's place; a spline's points; where a text starts. */
  readonly at?: [number, number] | [number, number][];
  /** End point ids of a line or arc; a spline's point ids. */
  readonly points?: string[];
  /** Where a line or arc starts. */
  readonly start?: [number, number];
  /** Where a line or arc ends. */
  readonly end?: [number, number];
  /** A line's length, mm. */
  readonly length?: number;
  /** A line's direction, an ellipse's major axis or a text's turn, degrees. */
  readonly angle?: number;
  /** Centre point id of a circle, arc or ellipse. */
  readonly centerPoint?: string;
  /** Where that centre is. */
  readonly center?: [number, number];
  /** Radius of a circle or arc, mm. */
  readonly radius?: number;
  /** An ellipse's half axes, major first, mm. */
  readonly radii?: [number, number];
  /** An arc's start angle, degrees. */
  readonly from?: number;
  /** An arc's end angle, degrees. */
  readonly to?: number;
  /** A closed spline. */
  readonly closed?: boolean;
  /** A text's text. */
  readonly text?: string;
  /** A text's capital height, mm. */
  readonly height?: number;
}

interface SketchRelation {
  /** Its id, for `removeRelation`. */
  readonly id: string;
  /** horizontal, coincident, onCurve, tangent and so on. */
  readonly type: string;
  /** The points and curves it holds. */
  readonly items: string[];
}

interface SketchDimension {
  /** "D1@Sketch1": `setDim` and `removeDimension` take it. */
  readonly name: string;
  /** distance, hdistance, vdistance, radius, diameter or angle. */
  readonly type: string;
  /** What it measures. */
  readonly items: string[];
  /** mm, or degrees for an angle. */
  readonly value: number;
  /** The expression it follows, when it has one. */
  readonly expr?: string;
  /** Only reads the size. */
  readonly driven?: boolean;
}

interface SketchStatus {
  /** How defined the sketch is. */
  readonly state: "fully" | "under" | "over" | "conflict";
  /** Degrees of freedom left. */
  readonly dof: number;
  /** Points and curves that can still move. */
  readonly free: string[];
}

interface TextOptions {
  /** Turn of the text, degrees. */
  angle?: Num;
  /** Font (sans by default). */
  font?: "sans" | "serif" | "mono";
  /** Bold. */
  bold?: boolean;
  /** Italic. */
  italic?: boolean;
}

interface HoleOptions {
  /** Hole type (clear with a size, else simple). */
  kind?: "simple" | "clear" | "tapped" | "cbore" | "csink";
  /** Size from the hole table: "M6", "M8x1", "1/4-20 UNC". */
  size?: string;
  /** Clearance fit (normal). */
  fit?: "close" | "normal" | "loose";
  /** Drill diameter, mm (from the size when given). */
  diameter?: Num;
  /** Depth, mm; a tapped hole must reach past its thread. */
  depth?: Num;
  /** End (blind with a depth, else through all). */
  end?: "blind" | "through" | "next";
  /** Flat bottom instead of a drill point. */
  flat?: boolean;
  /** Drill the other way. */
  flip?: boolean;
  /** Feature name. */
  name?: string;
}

interface LinearPatternOptions {
  /** First direction: an axis, a straight edge, a flat face's normal or an axis feature. */
  dir: "X" | "Y" | "Z" | EdgeRef | Face | Feature;
  /** Instances along it, the seed included. */
  count: number;
  /** Distance between instances, mm (10). */
  spacing?: Num;
  /** The other way. */
  flip?: boolean;
  /** Second direction. */
  dir2?: "X" | "Y" | "Z" | EdgeRef | Face | Feature;
  /** Instances along the second direction. */
  count2?: number;
  /** Spacing along the second direction, mm. */
  spacing2?: Num;
  /** Second direction the other way. */
  flip2?: boolean;
  /** Instances left out: "i" or "i,j" counted from the seed (0). */
  skip?: string[];
  /** Feature name. */
  name?: string;
}

interface CircularPatternOptions {
  /** Axis: a world axis, a straight edge, a round face or an axis feature. */
  axis: "X" | "Y" | "Z" | EdgeRef | Face | Feature;
  /** Instances, the seed included. */
  count: number;
  /** Total angle (equal) or angle between instances, degrees (360). */
  angle?: Num;
  /** Spread over the angle (true). */
  equal?: boolean;
  /** The other way round. */
  flip?: boolean;
  /** Instances left out, "1" = first copy. */
  skip?: string[];
  /** Feature name. */
  name?: string;
}

interface HelixOptions {
  /** Height per turn, mm. */
  pitch?: Num;
  /** Turns. */
  revs?: Num;
  /** Height, mm. */
  height?: Num;
  /** Taper angle, degrees. */
  taper?: Num;
  /** Start angle, degrees. */
  start?: Num;
  /** Clockwise turns. */
  clockwise?: boolean;
  /** Up the other side of the sketch. */
  reverse?: boolean;
  /** Feature name. */
  name?: string;
}

interface SweepOptions {
  /** Cut instead of add. */
  cut?: boolean;
  /** Profile turns with the path (follow) or keeps its direction. */
  orient?: "follow" | "normal";
  /** Turn along the path, degrees. */
  twist?: Num;
  /** false: a new body. */
  merge?: boolean;
  /** Feature name. */
  name?: string;
}

interface LoftOptions {
  /** Cut instead of add. */
  cut?: boolean;
  /** Straight between profiles. */
  ruled?: boolean;
  /** Join the last profile back to the first. */
  close?: boolean;
  /** false: a new body. */
  merge?: boolean;
  /** Feature name. */
  name?: string;
}

interface ThreadOptions {
  /** Size from the thread table: "M10", "M8x1". */
  size?: string;
  /** Major diameter, mm, without a size. */
  diameter?: Num;
  /** Pitch, mm (from the size). */
  pitch?: Num;
  /** Length, mm (absent: to the face's end). */
  length?: Num;
  /** Inside thread (in a hole); outside by default. */
  internal?: boolean;
  /** Cut the thread into the part. */
  modelled?: boolean;
  /** End chamfer of a modelled thread, mm. */
  chamfer?: Num;
  /** Feature name. */
  name?: string;
}

interface ExportOptions {
  /** File name (the part's or assembly's name by default); the extension is added. */
  name?: string;
  /** Mesh quality of STL and 3MF (fine). */
  quality?: "coarse" | "fine" | "xfine";
}

interface Exported {
  /** The file name. */
  readonly name: string;
  /** Its size in bytes. */
  readonly size: number;
}

interface TextFile {
  /** The file name. */
  readonly name: string;
  /** Its text. */
  readonly text: string;
}

interface ValueOptions {
  /** What the answer is: a length (mm, default), an angle (degrees) or a plain number. */
  unit?: "mm" | "deg" | "none";
  /** Smallest answer taken. */
  min?: number;
  /** Largest answer taken. */
  max?: number;
}

interface PickOptions {
  /** What to pick (face). */
  kind?: "face" | "edge" | "any";
  /** How many at most (1); Done takes fewer. */
  count?: number;
}

interface MacroEvent {
  /** open = the part has just opened, save = it is about to be saved (changes go into the file), vars = one of its variables changed. */
  readonly kind: "open" | "save" | "vars";
  /** The part's name. */
  readonly part: string;
  /** The file it opened from or is saved to, when it has one. */
  readonly file?: string;
  /** vars only: the names of the variables that changed (added, removed or given another value), sorted. */
  readonly vars?: string[];
}

interface AsmBuildInfo {
  /** Every mate holds and every part built. */
  readonly ok: boolean;
  /** Mates the solve could not satisfy, or whose faces are gone. */
  readonly problems: { mate: string; why: "conflict" | "missing" }[];
  /** Mates whose face, edge or vertex was gone under its name and was found again where it was seen last (the references are moved there). */
  readonly refound: string[];
  /** Parts that failed to build. */
  readonly errors: { part: string; message: string }[];
  /** Degrees of freedom left. */
  readonly free: number;
  /** Top-level components where the solve put them (mm, degrees about X, Y, Z). */
  readonly components: { name: string; at: V3; rotate: V3; fixed: boolean; suppressed: boolean }[];
  /** Components counted: pattern copies and parts inside sub-assemblies too, suppressed ones left out. */
  readonly instances: number;
  /** mm³. */
  readonly volume: number;
  /** kg; null when some part has no material. */
  readonly mass: number | null;
  /** Centre of mass, mm (of volume when a part has no material). */
  readonly com: V3 | null;
  /** Bounding box, mm. */
  readonly box: { min: V3; max: V3 } | null;
  /** Moments of inertia, kg·mm², along the assembly's axes; null without a mass. */
  readonly inertia: Inertia | null;
  /** Parts with no material. */
  readonly unweighed: string[];
}

interface Overlap {
  /** First component. */
  readonly a: string;
  /** Second component. */
  readonly b: string;
  /** Shared volume, mm³ (0 = they touch). */
  readonly volume: number;
}

interface Replaced {
  /** Mates and patterns deleted because their faces are gone. */
  readonly lost: string[];
}

interface StudyItem {
  /** As on the Simulation tab ("Fixed support 1"). */
  readonly name: string;
  /** fixed, sliding, force, pressure, gravity, temp, conv, rad, heat, … */
  readonly type: string;
}

interface StudyBrief {
  /** The study's name. */
  readonly name: string;
  /** static, modal, buckling, thermal or flow. */
  readonly kind: string;
  /** How many supports (thermal: cooling items). */
  readonly supports: number;
  /** How many loads (thermal: heat items). */
  readonly loads: number;
}

interface StudyResult {
  /** The study's name. */
  readonly study: string;
  /** What was worked out. */
  readonly kind: "static" | "modal" | "buckling" | "thermal";
  /** Passes run. */
  readonly passes: number;
  /** Whether the last pass met the accuracy target. */
  readonly converged: boolean;
  /** Error estimate of the last pass, % (null = not known). */
  readonly errorPct: number | null;
  /** How long the solve took. */
  readonly seconds: number;
  /** Static: highest von Mises stress, MPa. */
  readonly maxStress?: number;
  /** Static: highest displacement, mm. */
  readonly maxDisplacement?: number;
  /** Static: yield strength over the highest stress (null without a yield strength). */
  readonly safetyFactor?: number | null;
  /** Static: the supports' total force, N. */
  readonly reaction?: V3;
  /** Static with load cases: each case's own results. */
  readonly cases?: { name: string; maxStress: number; maxDisplacement: number; safetyFactor: number | null }[];
  /** Modal: natural frequencies, lowest first, Hz. */
  readonly frequencies?: number[];
  /** Modal: rigid motions the supports leave free. */
  readonly rigidModes?: number;
  /** Modal: the part's mass, kg. */
  readonly massKg?: number;
  /** Buckling: load factors, lowest first (the loads × factor buckle the part). */
  readonly factors?: number[];
  /** Buckling: the lowest factor with the loads turned round, when no factor is positive. */
  readonly reversed?: number | null;
  /** Thermal: highest temperature, °C. */
  readonly maxTemp?: number;
  /** Thermal: lowest temperature, °C. */
  readonly minTemp?: number;
  /** Thermal: heat put in, W. */
  readonly heatIn?: number;
  /** Thermal warm-up: its end time, s (the temperatures are at that time). */
  readonly time?: number;
}

interface StudySettings {
  /** Passes, 1 to 6. */
  passes?: number;
  /** Modes to find (modal, buckling). */
  modes?: number;
  /** Air temperature, °C (thermal). */
  ambient?: number;
  /** Stop once the energy changes less than this, %. */
  accuracy?: number;
}

interface VaultFile {
  /** The file's id in the vault. */
  readonly id: string;
  /** Path in the vault, folders joined by /. */
  readonly path: string;
  /** File name with its extension. */
  readonly name: string;
  /** Folder path ("" at the top). */
  readonly folder: string;
  /** part, assembly, drawing, STEP, PDF, DXF, image, spreadsheet or file. */
  readonly kind: string;
  /** Latest version number. */
  readonly version: number;
  /** Revision, once released. */
  readonly revision: string | null;
  /** Lifecycle state, such as "Draft" or "Released". */
  readonly state: string;
  /** Who has it checked out, or null. */
  readonly checkedOutBy: string | null;
  /** Checked out to you on this computer. */
  readonly mine: boolean;
  /** When the latest version was checked in (ISO time). */
  readonly date: string;
  /** Who checked the latest version in. */
  readonly user: string;
  /** The latest version's comment. */
  readonly comment: string;
  /** Data card fields by name. */
  readonly card: Readonly<Record<string, string>>;
}

interface VaultVersion {
  /** Version number. */
  readonly version: number;
  /** Revision at that version. */
  readonly revision: string | null;
  /** State the version was checked in with. */
  readonly state: string;
  /** When (ISO time). */
  readonly date: string;
  /** Who. */
  readonly user: string;
  /** The check-in comment. */
  readonly comment: string;
}

interface VaultTree {
  /** The file's path. */
  readonly path: string;
  /** The version meant. */
  readonly version: number;
  /** How many times it is used. */
  readonly qty: number;
  /** The next level. */
  readonly children: VaultTree[];
}

interface VaultSearch {
  /** Words in the name, path or data card. */
  text?: string;
  /** Lifecycle state. */
  state?: string;
  /** part, assembly, drawing, STEP, PDF, DXF, image, spreadsheet or file. */
  kind?: string;
  /** Revision. */
  revision?: string;
  /** Who has it checked out. */
  checkedOutBy?: string;
  /** Only files in this folder and below. */
  folder?: string;
  /** Checked in on or after this date ("2026-12-01"). */
  from?: string;
  /** Checked in on or before this date. */
  to?: string;
  /** Data card values that must match. */
  fields?: Record<string, string>;
  /** Text inside the documents (feature names, notes, properties). */
  content?: string;
}

interface CheckInOptions {
  /** Keep it checked out after the check-in (false). */
  keep?: boolean;
}

interface SheetInfo {
  /** Sheet name ("Sheet1"). */
  readonly name: string;
  /** Sheet size. */
  readonly size: string;
  /** Names of the views on it. */
  readonly views: string[];
}

interface ModelViewOptions {
  /** Centre on the sheet, mm (free room when left out). */
  at?: V2;
  /** Own scale: "1:2", or 2 = 2:1. */
  scale?: string | number;
  /** Hidden lines visible, removed, wireframe, shaded. */
  style?: "hlv" | "hlr" | "wire" | "shaded" | "shadedEdges";
  /** View name (the app's next one when left out). */
  name?: string;
}

interface SectionOptions {
  /** Model point the cutting line goes through, mm. */
  through: V3;
  /** Cutting line across the view (h, default) or up it (v). */
  dir?: "h" | "v";
  /** Where the section goes (below for h, right for v). */
  side?: "right" | "left" | "above" | "below";
  /** Centre on the sheet, mm. */
  at?: V2;
  /** View name. */
  name?: string;
}

interface DetailOptions {
  /** Model point at the circle's centre, mm. */
  center: V3;
  /** Circle radius, model mm. */
  radius: number;
  /** Scale (twice the view's by default). */
  scale?: string | number;
  /** Centre on the sheet, mm (free room when left out). */
  at?: V2;
  /** View name. */
  name?: string;
}

/** The app. */
declare const mc: Mc;
/** The part open when the run started (null with an assembly or nothing open). The same object as `mc.part` was then. */
declare const part: Part | null;
/** Writes the values to the console, separated by spaces. Objects are written as JSON. */
declare function log(...values: unknown[]): void;
