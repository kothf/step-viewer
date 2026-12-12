// MöbiusCAD macro API v1: declarations for editors. Plain numbers are mm and degrees.
/** A length (mm) or angle (degrees) as a number, or text with a unit or variables: "2 in", "W / 2". */
type Num = number | string;
type V3 = [number, number, number];
/** A face by name: `feature.face("top")`. */
interface FaceRef { face: string }
/** An edge by the two faces that meet there: `feature.edges()`, `part.edge(a, b)`. */
interface EdgeRef { faces: [string, string] }
/** A face of a component: `component.ref(face)`. */
interface MateRef { comp: string; face: string }
/** Where a sketch goes: a standard plane, a flat face or a plane feature. */
type Plane = "XY" | "XZ" | "YZ" | FaceRef | Feature;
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
  /** What was picked in the view when the run started: faces by name and edges, ready for `fillet`, `sketch` and `edge`. */
  selection(): Selection;
  /** Asks for a drawing of the part (or assembly) as it is when the macro ends: standard views on one sheet, title block filled. One per run. */
  drawing(options?: DrawingOptions): Drawing;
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
  /** Lines through the points, closed unless `closed` is false; gives the line ids. */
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

interface Asm {
  /** The assembly's name; can be set. */
  name: string;
  /** The parts inside the assembly and how many components use each. */
  parts(): PartInfo[];
  /** A new part inside the assembly; insert it with `insert`. */
  newPart(name?: string): Part;
  /** A part of the assembly by name, to change it. */
  part(key: string): Part;
  /** Every component with its part and place. */
  components(): ComponentInfo[];
  /** A component by name or id. */
  component(key: string): Component;
  /** Places a part. The first component is fixed; names follow "Part<n>". */
  insert(part: Part | string, options?: InsertOptions): Component;
  /** Moves a component to a place (mm) and turns it (degrees about X, Y, Z). */
  move(component: Component | string, options: MoveOptions): void;
  /** Fixes a component in place (false floats it). */
  fix(component: Component | string, on?: boolean): void;
  /** Suppresses a component (false brings it back). */
  suppress(component: Component | string, on?: boolean): void;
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
  /** Bill of materials of the top level, patterns counted. */
  bom(): BomRow[];
  /** A copy of the assembly document. */
  json(): Record<string, any>;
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

/** The app. */
declare const mc: Mc;
/** The part open when the run started (null with an assembly or nothing open). The same object as `mc.part` was then. */
declare const part: Part | null;
/** Writes the values to the console, separated by spaces. Objects are written as JSON. */
declare function log(...values: unknown[]): void;
