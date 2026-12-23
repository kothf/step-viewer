// Validation of the structural solver on assemblies against CalculiX (FRS-structural NFR-SIM-022), run offline:
//   node bench/run.mjs bench/simvalasm.bench.ts <work folder> [case]
// Each case is a small assembly of solids of different materials that touch over whole faces (flat and round). It is
// built here with OpenCASCADE, written as one STEP file, joined and meshed by Gmsh with second-order tetrahedra and
// solved by CalculiX (bench/simvalasm.py: needs `ccx` and the gmsh Python module; touching faces share nodes there,
// i.e. bonded), then solved here as an assembly (each solid a component of its own, bonded where they touch), and both
// are read at the same points (SIMVAL_PASSES, SIMVAL_TOL = the energy change that ends the passes: 3 and 2 = what the app does). Nothing of this is shipped. Results: docs/structural-validation.md.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { Kernel } from "../src/kernel/occ";
import { asmSimGeometry } from "../src/kernel/simgeo";
import { studyProblem, runStatic, runModal, type Sampler } from "../src/sim/run";
import { newStudy } from "../src/sim/types";
import { printField, cleanPrint, coreStiffness, coreDensity, wallThickness, type PrintSettings } from "../src/sim/print";
// @ts-expect-error no types
import init from "opencascade.js/dist/node.js";

const STEEL = { name: "Steel", E: 210000, nu: 0.3, rho: 7.85e-9, alpha: 12e-6 };
const PETG = { name: "PETG (printed)", E: 2000, nu: 0.35, rho: 1.27e-9, alpha: 60e-6 };
const ALU = { name: "Aluminium", E: 70000, nu: 0.33, rho: 2.7e-9, alpha: 23e-6 };
const STEEL_Y = { ...STEEL, name: "S235", sy: 235 }, ALU_Y = { ...ALU, name: "6061-T6", sy: 150 };
type V3 = [number, number, number];
type Mat = typeof STEEL & { sy?: number };
type Solid = { kind: "box"; lo: V3; hi: V3; mat: Mat; hole?: { c: [number, number]; r: number } } | { kind: "cyl"; c: [number, number]; z0: number; z1: number; r: number; mat: Mat };
/** A face: picked by its outward normal and a point it holds (a plane), or the end of a cylinder. */
interface Pick { n: V3; p: V3; body: number }
interface Case { id: string; what: string; kind?: "static" | "modal" | "thermal"; solids: Solid[]; fixed: Pick[]; loaded: Pick[]; force: V3; temp?: number; modes?: number; size: number; sing: [V3, V3][];
  /** A 3D printed part (one box solid, maybe with a hole): CalculiX gets its skin and core as two bonded solids, the core at the field's stiffness and density; the app solves the one body with these settings. `fine` = CalculiX elements in the skin. */
  print?: Partial<PrintSettings>; fine?: number;
  /** Only stresses at points it keeps are compared (e.g. away from a clamped end, whose corner stress grows without bound). */
  keep?: (x: number, y: number, z: number) => boolean;
  /** Bodies analysed as rigid (CalculiX: *RIGID BODY); their stresses are not compared. */
  rigid?: number[];
  /** Large deflection (CalculiX: NLGEOM). */
  large?: boolean;
  /** Plasticity with this tangent modulus past yield, MPa (each material's `sy`; CalculiX: *PLASTIC with linear hardening). */
  plastic?: { et: number } }

/** A circle as segments, for the lines where the stress is unbounded. */
const ring = (cx: number, cy: number, z: number, r: number): [V3, V3][] => Array.from({ length: 24 }, (_, i) => {
  const a = (2 * Math.PI * i) / 24, b = (2 * Math.PI * (i + 1)) / 24;
  return [[cx + r * Math.cos(a), cy + r * Math.sin(a), z], [cx + r * Math.cos(b), cy + r * Math.sin(b), z]] as [V3, V3];
});
const CASES: Case[] = [
  { id: "lap", what: "Lap joint: a steel and an aluminium plate bonded over 30 mm, the steel plate's end held, the aluminium plate's end pulled and pushed down",
    solids: [{ kind: "box", lo: [0, 0, 0], hi: [100, 20, 5], mat: STEEL }, { kind: "box", lo: [70, 0, 5], hi: [170, 20, 10], mat: ALU }],
    fixed: [{ n: [-1, 0, 0], p: [0, 10, 2.5], body: 0 }], loaded: [{ n: [1, 0, 0], p: [170, 10, 7.5], body: 1 }], force: [500, 0, -50], size: 1.2,
    sing: [[[70, 0, 5], [70, 20, 5]], [[100, 0, 5], [100, 20, 5]]] },
  { id: "post", what: "Post: an aluminium round post standing on a steel plate, the plate's underside held, the top of the post pushed sideways and down",
    solids: [{ kind: "box", lo: [-40, -40, -10], hi: [40, 40, 0], mat: STEEL }, { kind: "cyl", c: [0, 0], z0: 0, z1: 60, r: 10, mat: ALU }],
    fixed: [{ n: [0, 0, -1], p: [0, 0, -10], body: 0 }], loaded: [{ n: [0, 0, 1], p: [0, 0, 60], body: 1 }], force: [200, 0, -500], size: 2,
    sing: ring(0, 0, 0, 10) },
  { id: "pin", what: "Pin in a lug: a steel pin bonded in the bore of an aluminium lug, the lug's end held, both ends of the pin pushed sideways",
    solids: [{ kind: "box", lo: [0, -15, 0], hi: [50, 15, 10], mat: ALU, hole: { c: [35, 0], r: 6 } }, { kind: "cyl", c: [35, 0], z0: -20, z1: 30, r: 6, mat: STEEL }],
    fixed: [{ n: [-1, 0, 0], p: [0, 0, 5], body: 0 }], loaded: [{ n: [0, 0, 1], p: [35, 0, 30], body: 1 }, { n: [0, 0, -1], p: [35, 0, -20], body: 1 }], force: [0, 300, 0], size: 1.2,
    sing: [...ring(35, 0, 0, 6), ...ring(35, 0, 10, 6)] },
  { id: "lap-heat", what: "Lap joint heated: the same two plates, the steel plate's end held, the whole joint warmed from 20 to 120 °C (the plates expand by different amounts and bend)",
    solids: [{ kind: "box", lo: [0, 0, 0], hi: [100, 20, 5], mat: STEEL }, { kind: "box", lo: [70, 0, 5], hi: [170, 20, 10], mat: ALU }],
    fixed: [{ n: [-1, 0, 0], p: [0, 10, 2.5], body: 0 }], loaded: [], force: [0, 0, 0], temp: 120, size: 1.2,
    sing: [[[70, 0, 5], [70, 20, 5]], [[100, 0, 5], [100, 20, 5]], [[70, 0, 5], [100, 0, 5]], [[70, 20, 5], [100, 20, 5]]] },
  { id: "lap-modal", kind: "modal", what: "Lap joint, modes: the steel plate's end held", modes: 6,
    solids: [{ kind: "box", lo: [0, 0, 0], hi: [100, 20, 5], mat: STEEL }, { kind: "box", lo: [70, 0, 5], hi: [170, 20, 10], mat: ALU }],
    fixed: [{ n: [-1, 0, 0], p: [0, 10, 2.5], body: 0 }], loaded: [], force: [0, 0, 0], size: 1.5, sing: [] },
  { id: "post-modal", kind: "modal", what: "Post, modes: the plate's underside held", modes: 6,
    solids: [{ kind: "box", lo: [-40, -40, -10], hi: [40, 40, 0], mat: STEEL }, { kind: "cyl", c: [0, 0], z0: 0, z1: 60, r: 10, mat: ALU }],
    fixed: [{ n: [0, 0, -1], p: [0, 0, -10], body: 0 }], loaded: [], force: [0, 0, 0], size: 2, sing: [] },
  { id: "pin-modal", kind: "modal", what: "Pin in a lug, modes: the lug's end held", modes: 6,
    solids: [{ kind: "box", lo: [0, -15, 0], hi: [50, 15, 10], mat: ALU, hole: { c: [35, 0], r: 6 } }, { kind: "cyl", c: [35, 0], z0: -20, z1: 30, r: 6, mat: STEEL }],
    fixed: [{ n: [-1, 0, 0], p: [0, 0, 5], body: 0 }], loaded: [], force: [0, 0, 0], size: 1.5, sing: [] },
  { id: "print-beam", what: "Printed beam: 60 × 15 × 10 mm PETG, gyroid 15 %, 3 perimeters of 0.5 mm, top 1.2, bottom 1.0, one end held, the other pushed down",
    solids: [{ kind: "box", lo: [0, 0, 0], hi: [60, 15, 10], mat: PETG }], print: { infill: 15, pattern: "gyroid", perimeters: 3, width: 0.5, top: 1.2, bottom: 1, up: [0, 0, 1] },
    fixed: [{ n: [-1, 0, 0], p: [0, 7.5, 5], body: 0 }], loaded: [{ n: [1, 0, 0], p: [60, 7.5, 5], body: 0 }], force: [0, 0, -20], size: 2, fine: 0.5, sing: [], keep: x => x > 15 && x < 50 },
  { id: "print-plate", what: "Printed plate with a hole: 44 × 20 × 6 mm PETG, Ø 10 mm hole, grid 30 %, 3 perimeters of 0.5 mm, one end held, the other pulled",
    solids: [{ kind: "box", lo: [0, 0, 0], hi: [44, 20, 6], mat: PETG, hole: { c: [28, 10], r: 5 } }], print: { infill: 30, pattern: "grid", perimeters: 3, width: 0.5, top: 1.2, bottom: 1, up: [0, 0, 1] },
    fixed: [{ n: [-1, 0, 0], p: [0, 10, 3], body: 0 }], loaded: [{ n: [1, 0, 0], p: [44, 10, 3], body: 0 }], force: [300, 0, 0], size: 2, fine: 0.5, sing: [], keep: x => x > 12 && x < 40 },
  { id: "lap-rigid", what: "Lap joint with a rigid part: the aluminium plate analysed as rigid, the steel plate's end held, the aluminium plate's end pulled and pushed down", rigid: [1],
    solids: [{ kind: "box", lo: [0, 0, 0], hi: [100, 20, 5], mat: STEEL }, { kind: "box", lo: [70, 0, 5], hi: [170, 20, 10], mat: ALU }],
    fixed: [{ n: [-1, 0, 0], p: [0, 10, 2.5], body: 0 }], loaded: [{ n: [1, 0, 0], p: [170, 10, 7.5], body: 1 }], force: [500, 0, -50], size: 1.2,
    sing: [[[70, 0, 5], [70, 20, 5]], [[100, 0, 5], [100, 20, 5]]] },
  { id: "lap-down", what: "Lap joint pushed far down, small deflection theory: the steel plate's end held, the aluminium plate's end pushed down by 600 N",
    solids: [{ kind: "box", lo: [0, 0, 0], hi: [100, 20, 5], mat: STEEL }, { kind: "box", lo: [70, 0, 5], hi: [170, 20, 10], mat: ALU }],
    fixed: [{ n: [-1, 0, 0], p: [0, 10, 2.5], body: 0 }], loaded: [{ n: [1, 0, 0], p: [170, 10, 7.5], body: 1 }], force: [0, 0, -600], size: 1.5,
    sing: [[[70, 0, 5], [70, 20, 5]], [[100, 0, 5], [100, 20, 5]]] },
  { id: "lap-large", what: "Lap joint pushed far down, large deflection: the same with the load followed as the plates bend (dead load)", large: true,
    solids: [{ kind: "box", lo: [0, 0, 0], hi: [100, 20, 5], mat: STEEL }, { kind: "box", lo: [70, 0, 5], hi: [170, 20, 10], mat: ALU }],
    fixed: [{ n: [-1, 0, 0], p: [0, 10, 2.5], body: 0 }], loaded: [{ n: [1, 0, 0], p: [170, 10, 7.5], body: 1 }], force: [0, 0, -600], size: 1.5,
    sing: [[[70, 0, 5], [70, 20, 5]], [[100, 0, 5], [100, 20, 5]]] },
  { id: "lap-bend", what: "Lap joint bent far: the same pushed down by 2.5 kN, a tip deflection of about a third of the length, large deflection", large: true,
    solids: [{ kind: "box", lo: [0, 0, 0], hi: [100, 20, 5], mat: STEEL }, { kind: "box", lo: [70, 0, 5], hi: [170, 20, 10], mat: ALU }],
    fixed: [{ n: [-1, 0, 0], p: [0, 10, 2.5], body: 0 }], loaded: [{ n: [1, 0, 0], p: [170, 10, 7.5], body: 1 }], force: [0, 0, -2500], size: 1.5,
    sing: [[[70, 0, 5], [70, 20, 5]], [[100, 0, 5], [100, 20, 5]]] },
  { id: "post-plastic", what: "Post past yield: an aluminium post (yield 150 MPa, tangent 700 MPa) on a steel plate (S235), the top pushed sideways by 2.5 kN, which yields the post's foot", plastic: { et: 700 },
    solids: [{ kind: "box", lo: [-40, -40, -10], hi: [40, 40, 0], mat: STEEL_Y }, { kind: "cyl", c: [0, 0], z0: 0, z1: 60, r: 10, mat: ALU_Y }],
    fixed: [{ n: [0, 0, -1], p: [0, 0, -10], body: 0 }], loaded: [{ n: [0, 0, 1], p: [0, 0, 60], body: 1 }], force: [2500, 0, 0], size: 2,
    sing: ring(0, 0, 0, 10) },
  { id: "post-plastic-one", what: "The post of post-plastic alone, its foot held: the same plasticity in one body", plastic: { et: 700 },
    solids: [{ kind: "cyl", c: [0, 0], z0: 0, z1: 60, r: 10, mat: ALU_Y }],
    fixed: [{ n: [0, 0, -1], p: [0, 0, 0], body: 0 }], loaded: [{ n: [0, 0, 1], p: [0, 0, 60], body: 0 }], force: [2500, 0, 0], size: 2, sing: ring(0, 0, 0, 10) },
];
const PASSES = Number(process.env.SIMVAL_PASSES ?? 6), CELLS = Number(process.env.SIMVAL_CELLS ?? 150);

const [work, only] = process.argv.slice(2);
if (!work) { console.log("usage: simvalasm.bench.ts <work folder> [case]"); process.exit(1); }
mkdirSync(work, { recursive: true });
const here = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "bench");
const py = existsSync(join(here, "simvalasm.py")) ? join(here, "simvalasm.py") : "bench/simvalasm.py";
const oc = await init();
const P = (v: number[]) => new oc.gp_Pnt_3(v[0], v[1], v[2]);
function shapeOf(s: Solid): any {
  if (s.kind === "cyl") return new oc.BRepPrimAPI_MakeCylinder_3(new oc.gp_Ax2_3(P([s.c[0], s.c[1], s.z0]), new oc.gp_Dir_4(0, 0, 1)), s.r, s.z1 - s.z0).Shape();
  let b = new oc.BRepPrimAPI_MakeBox_4(P(s.lo), P(s.hi)).Shape();
  if (s.hole) {
    const c = new oc.BRepPrimAPI_MakeCylinder_3(new oc.gp_Ax2_3(P([s.hole.c[0], s.hole.c[1], s.lo[2] - 1]), new oc.gp_Dir_4(0, 0, 1)), s.hole.r, s.hi[2] - s.lo[2] + 2).Shape();
    b = new oc.BRepAlgoAPI_Cut_3(b, c, new oc.Message_ProgressRange_1()).Shape();
  }
  return b;
}
function facesOf(shape: any): any[] {
  const out: any[] = [];
  for (const ex = new oc.TopExp_Explorer_2(shape, oc.TopAbs_ShapeEnum.TopAbs_FACE, oc.TopAbs_ShapeEnum.TopAbs_SHAPE); ex.More(); ex.Next()) out.push(oc.TopoDS.Face_1(ex.Current()));
  return out;
}
const centre = (s: Solid): V3 => s.kind === "cyl" ? [s.c[0], s.c[1], (s.z0 + s.z1) / 2] : [0, 1, 2].map(k => (s.lo[k] + s.hi[k]) / 2) as V3;
/** Points along segments every `step`. */
const along = (segs: [V3, V3][], step: number) => segs.flatMap(([a, b]) => {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / step)), o: number[] = [];
  for (let i = 0; i <= n; i++) o.push(...[0, 1, 2].map(k => a[k] + ((b[k] - a[k]) * i) / n));
  return o;
});
function nearTo(pts: number[], d: number): (x: number, y: number, z: number) => boolean {
  return (x, y, z) => { for (let i = 0; i < pts.length; i += 3) if ((pts[i] - x) ** 2 + (pts[i + 1] - y) ** 2 + (pts[i + 2] - z) ** 2 < d * d) return true; return false; };
}

const rows: any[] = [];
for (const c of CASES.filter(c => !only || c.id === only)) {
  const ps = c.print ? cleanPrint({ ...c.print, ...(process.env.SIMVAL_INFILL ? { infill: Number(process.env.SIMVAL_INFILL) } : {}) }) : null;
  let mats = c.solids.map(s => s.mat), shapes = c.solids.map(shapeOf), vols: number[] | null = null;
  if (ps) {
    // the skin as the app's field makes it on a box: walls W, top and bottom solid layers; a hole gets walls too
    const o = c.solids[0] as Extract<Solid, { kind: "box" }>, W = wallThickness(ps);
    let core = new oc.BRepPrimAPI_MakeBox_4(P([o.lo[0] + W, o.lo[1] + W, o.lo[2] + ps.bottom]), P([o.hi[0] - W, o.hi[1] - W, o.hi[2] - ps.top])).Shape();
    if (o.hole) core = new oc.BRepAlgoAPI_Cut_3(core, new oc.BRepPrimAPI_MakeCylinder_3(new oc.gp_Ax2_3(P([o.hole.c[0], o.hole.c[1], o.lo[2] - 1]), new oc.gp_Dir_4(0, 0, 1)), o.hole.r + W, o.hi[2] - o.lo[2] + 2).Shape(), new oc.Message_ProgressRange_1()).Shape();
    const skin = new oc.BRepAlgoAPI_Cut_3(shapes[0], core, new oc.Message_ProgressRange_1()).Shape();
    shapes = [skin, core];
    mats = [o.mat, { ...o.mat, name: "core", E: o.mat.E * coreStiffness(ps), rho: o.mat.rho * coreDensity(ps) }];
    vols = shapes.map(sh => { const g = new oc.GProp_GProps_1(); oc.BRepGProp.VolumeProperties_1(sh, g, true, false, false); return g.Mass(); });
  }
  const placed = shapes.map((s, i) => { const faces = facesOf(s); return { id: `b${i}`, shape: s, faces, names: faces.map((_, k) => `F${k}`) }; });
  const geo = asmSimGeometry(oc, placed, 0.002, 0.05);
  // a printed part is solved here as the one outer body
  const own = ps ? (() => { const s0 = shapeOf(c.solids[0]), faces = facesOf(s0); return asmSimGeometry(oc, [{ id: "b0", shape: s0, faces, names: faces.map((_, k) => `F${k}`) }], 0.002, 0.05); })() : geo;
  // each face's area, centre, normal: to pick them, and how the CalculiX side finds the same faces
  const table = (g: typeof geo) => {
    const nf = g.names.length, area = new Float64Array(nf), cen = new Float64Array(3 * nf), nrm = new Float64Array(3 * nf);
    for (let t = 0; t < g.face.length; t++) {
      const p = g.tris.subarray(9 * t, 9 * t + 9), f = g.face[t];
      const u = [p[3] - p[0], p[4] - p[1], p[5] - p[2]], v = [p[6] - p[0], p[7] - p[1], p[8] - p[2]];
      const x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], a = Math.hypot(...x) / 2;
      area[f] += a;
      for (let k = 0; k < 3; k++) { cen[3 * f + k] += (a * (p[k] + p[3 + k] + p[6 + k])) / 3; nrm[3 * f + k] += x[k] / 2; }
    }
    const pick = (q: Pick) => {
      for (let i = 0; i < nf; i++) {
        if (!g.names[i].startsWith(`b${q.body}@`) || !(area[i] > 0)) continue;
        const n = [0, 1, 2].map(k => nrm[3 * i + k] / area[i]), at = [0, 1, 2].map(k => cen[3 * i + k] / area[i]);
        if (n[0] * q.n[0] + n[1] * q.n[1] + n[2] * q.n[2] > 0.999 && Math.abs((at[0] - q.p[0]) * q.n[0] + (at[1] - q.p[1]) * q.n[1] + (at[2] - q.p[2]) * q.n[2]) < 1e-6) return i;
      }
      throw new Error(`${c.id}: no face ${JSON.stringify(q)}`);
    };
    return { pick, faceOf: (i: number) => ({ area: area[i], at: [0, 1, 2].map(k => cen[3 * i + k] / area[i]) }) };
  };
  const { pick, faceOf } = table(geo);
  const fixed = c.fixed.map(pick), loaded = c.loaded.map(pick);
  const kernel = new Kernel(oc);
  kernel.meshes = placed.map((p, i) => ({ shape: p.shape, faces: p.faces, name: `${c.id}-${i}`, color: [0.7, 0.7, 0.7], solid: true })) as any;
  const step = join(work, `${c.id}.step`), job = join(work, `${c.id}.json`), out = join(work, `${c.id}.out.json`);
  writeFileSync(step, kernel.writeStep(placed.map((_, i) => i), placed.map((_, i) => `${c.id}-${i}`)));
  writeFileSync(job, JSON.stringify({ step, out, work, id: c.id, kind: c.kind === "modal" ? "modal" : "static", modes: c.modes ?? 6, temp: c.temp, size: Number(process.env.SIMVAL_SIZE ?? c.size), force: c.force,
    ...(c.rigid ? { rigid: c.rigid } : {}), ...(c.large ? { nlgeom: true } : {}), ...(c.plastic ? { plastic: mats.map(m => m.sy ? { sy: m.sy, H: (m.E * c.plastic!.et) / (m.E - c.plastic!.et) } : null) } : {}),
    bodies: mats.map((m, i) => ({ c: ps ? centre(c.solids[0]) : centre(c.solids[i]), ...(vols ? { vol: vols[i] } : {}), mat: m })), ...(ps ? { skin: Math.min(wallThickness(ps), ps.top, ps.bottom), fine: c.fine } : {}), fixed: fixed.map(faceOf), loaded: loaded.map(faceOf) }));
  if (!process.env.SIMVAL_REUSE || !existsSync(out)) {
    const run = spawnSync("python3", [py, job], { stdio: "inherit" });
    if (run.status) throw new Error(`${c.id}: the CalculiX run failed`);
  }
  const ref = JSON.parse(readFileSync(out, "utf8"));

  const mineFix = ps ? c.fixed.map(table(own).pick) : fixed, mineLoad = ps ? c.loaded.map(table(own).pick) : loaded;
  const st = newStudy([], c.kind === "modal" ? "modal" : "static");
  st.supports.push({ id: "s1", type: "fixed", faces: mineFix.map(i => ({ name: own.names[i] })) } as any);
  if (c.large) st.settings.large = true;
  if (c.plastic) { st.settings.plastic = true; st.settings.tangent = c.plastic.et; }
  if (c.kind !== "modal" && loaded.length) st.loads.push({ id: "l1", type: "force", faces: mineLoad.map(i => ({ name: own.names[i] })), comp: c.force.map(v => ({ v })) } as any);
  const inp: any = { body: own, mat: c.solids[0].mat, ...(ps ? { print: ps } : { regions: geo.regions.map((r, i) => ({ tris: r.tris, mat: c.solids[i].mat, ...(c.rigid?.includes(i) ? { rigid: true } : {}) })), asm: { gap: 0.1 } }),
    problem: studyProblem(st, own as any), passes: PASSES, energyTol: Number(process.env.SIMVAL_TOL ?? 0), cells: CELLS, pos: new Float32Array(3), nrm: new Float32Array(3) };
  if (c.kind === "modal") inp.modal = { count: c.modes ?? 6 };
  if (c.temp !== undefined) {
    st.loads.push({ id: "t1", type: "temperature", value: { v: c.temp }, ref: 20 } as any);
    inp.problem = studyProblem(st, geo as any);
    inp.temp = { alpha: c.solids[0].mat.alpha, alphas: c.solids.map(s => s.mat.alpha) };
  }
  let keep: Sampler | undefined, last: any;
  const t0 = performance.now();
  for (const p of (c.kind === "modal" ? runModal(inp) : runStatic(inp, s => { keep = s; }))) {
    last = p;
    console.log(`${c.id} pass ${p.pass}: p ${p.p}, ${p.dofs} unknowns, ${p.cells} cells, ${c.kind === "modal" ? `modes ${p.modes?.map((m: any) => m.hz.toFixed(2)).join(" ")}` : `energy ${p.energy.toFixed(6)}${p.large ? ` large ${JSON.stringify(p.large)}` : ""}${p.plastic ? ` plastic ${JSON.stringify(p.plastic)}` : ""}`}, change ${p.change?.toFixed(3) ?? "-"} %, ${((performance.now() - t0) / 1000).toFixed(1)} s`);
  }
  const ms = performance.now() - t0;
  if (c.kind === "modal") {
    const mine = last.modes.filter((m: any) => !m.rigid).map((m: any) => m.hz);
    const row = { id: c.id, what: c.what, kind: "modal", ref: { nodes: ref.nodes, elements: ref.elements }, mine: { passes: last.pass, unknowns: last.dofs, s: ms / 1000 }, hz: ref.hz.map((h: number, i: number) => [h, mine[i], (mine[i] / h - 1) * 100]) };
    rows.push(row); console.log(JSON.stringify(row)); continue;
  }
  const mine = keep!(ref.pos), inner = keep!(ref.ip);
  const n = ref.pos.length / 3;
  let maxRef = 0, maxMine = 0, d2 = 0, r2 = 0;
  for (let i = 0; i < n; i++) {
    const a = [ref.u[3 * i], ref.u[3 * i + 1], ref.u[3 * i + 2]], q = [mine.u[3 * i], mine.u[3 * i + 1], mine.u[3 * i + 2]];
    maxRef = Math.max(maxRef, Math.hypot(...a)); maxMine = Math.max(maxMine, Math.hypot(...q));
    d2 += (a[0] - q[0]) ** 2 + (a[1] - q[1]) ** 2 + (a[2] - q[2]) ** 2; r2 += a[0] ** 2 + a[1] ** 2 + a[2] ** 2;
  }
  const diag = Math.hypot(own.hi[0] - geo.lo[0], geo.hi[1] - geo.lo[1], geo.hi[2] - geo.lo[2]);
  const clear = Math.max(3 * c.size, 0.03 * diag), near = nearTo(along(c.sing, clear / 2), clear);
  // per body: the peak away from the support and from the lines where the stress is unbounded
  const nb = mats.length, pk = Array.from({ length: nb }, () => [0, 0]), at = Array.from({ length: nb }, () => [[0, 0, 0], [0, 0, 0]]);
  let s2 = 0, q2 = 0, cnt = 0, wrongBody = 0;
  // per body: the stress field's RMS difference; a print also: the core's peak 0.5 mm or more past the skin
  const bs2 = new Float64Array(nb), bq2 = new Float64Array(nb), deep = [0, 0];
  const pf = ps ? printField(own.tris, ps) : null;
  for (let i = 0; i < ref.vm.length; i++) {
    if (!ref.far[i] || near(ref.ip[3 * i], ref.ip[3 * i + 1], ref.ip[3 * i + 2]) || (c.keep && !c.keep(ref.ip[3 * i], ref.ip[3 * i + 1], ref.ip[3 * i + 2]))) continue;
    const b = ref.body[i];
    if (inner.dom && inner.dom[i] !== b) { wrongBody++; continue; }
    cnt++;
    const ipt = [ref.ip[3 * i], ref.ip[3 * i + 1], ref.ip[3 * i + 2]];
    if (ref.vm[i] > pk[b][0]) { pk[b][0] = ref.vm[i]; at[b][0] = ipt; }
    if (inner.vm[i] > pk[b][1]) { pk[b][1] = inner.vm[i]; at[b][1] = ipt; }
    s2 += (ref.vm[i] - inner.vm[i]) ** 2; q2 += ref.vm[i] ** 2;
    bs2[b] += (ref.vm[i] - inner.vm[i]) ** 2; bq2[b] += ref.vm[i] ** 2;
    if (pf && b === 1 && pf.depth(ipt[0], ipt[1], ipt[2], 1) >= 0.5) { deep[0] = Math.max(deep[0], ref.vm[i]); deep[1] = Math.max(deep[1], inner.vm[i]); }
  }
  const react = last.reactions.reduce((s: number[], x: any) => s.map((v, j) => v + x.force[j]), [0, 0, 0]);
  const size = Math.hypot(...c.force) || 1, balance = Math.hypot(...react.map((v: number, j: number) => v + c.force[j])) / size;
  // all the load put on the second body goes through the joint into the first
  const ct = (last.contacts ?? [])[0], through = ct?.force ? Math.hypot(...ct.force.map((v: number, j: number) => Math.abs(v) - Math.abs(c.force[j]))) / size : NaN;
  const row = { id: c.id, what: c.what, force: c.force, ref: { nodes: ref.nodes, elements: ref.elements, size: c.size }, mine: { passes: last.pass, p: last.p, unknowns: last.dofs, cells: last.cells, s: ms / 1000 },
    maxU: [maxRef, maxMine, (maxMine / maxRef - 1) * 100], uField: Math.sqrt(d2 / r2) * 100, peaks: pk.map(([a, b]) => [a, b, (b / a - 1) * 100]), peakAt: at, bodyField: Array.from(bs2, (v, b) => Math.sqrt(v / bq2[b]) * 100), ...(pf ? { deepCore: [deep[0], deep[1], (deep[1] / deep[0] - 1) * 100] } : {}), vmField: Math.sqrt(s2 / q2) * 100,
    points: cnt, of: ref.vm.length, wrongBody, balance: balance * 100, joint: { area: ct?.area, force: ct?.force, off: through * 100 }, contacts: last.contacts?.length };
  rows.push(row);
  console.log(JSON.stringify(row));
}
writeFileSync(join(work, `simvalasm${only ? "-" + only : ""}.json`), JSON.stringify(rows, null, 1));
const f = (v: number, d = 2) => v.toFixed(d);
console.log("\n| Case | Largest displacement, mm (CalculiX / here) | Difference | Displacement field | Peak von Mises per body, MPa (CalculiX / here, difference) | Stress field | Reactions | Joint force |");
console.log("|---|---|---|---|---|---|---|---|");
for (const r of rows) {
  if (r.kind === "modal") { console.log(`| ${r.id} | modes: ${r.hz.map((h: number[]) => `${f(h[0])} / ${f(h[1])} (${f(h[2])} %)`).join(", ")} |`); continue; }
  console.log(`| ${r.id} | ${r.maxU[0].toExponential(4)} / ${r.maxU[1].toExponential(4)} | ${f(r.maxU[2])} % | ${f(r.uField)} % | ${r.peaks.map((p: number[]) => `${f(p[0])} / ${f(p[1])} (${f(p[2])} %)`).join("; ")} | ${f(r.vmField)} % | ${f(r.balance, 4)} % | ${f(r.joint.off, 3)} % |`);
}
