/**
 * Mesh to solid, faceted (FR-MESH-001/002, slice 4a): the prepared triangles (src/model/meshPrep.ts) become one flat
 * face each on shared vertices and edges, so the shell is closed without sewing; each piece is made a solid facing
 * out, and flat faces lying on one plane are merged (ShapeUpgrade_UnifySameDomain). A mesh that still is not closed
 * (edges three triangles share) is sewn as a fallback and comes back as a shell.
 */
import { prepareMesh, meshVolume, type MeshPrepReport } from "../model/meshPrep";
import { meshGroups } from "../meshFaces";
import { fitRound, coaxial, axisDist, heightOf, radiusAt, type RoundFit } from "../model/meshFit";
import { massOf, stateAt } from "./memo";

export interface MeshSolidResult {
  shape: any;
  solids: number;
  faces: number;
  report: MeshPrepReport & {
    merged: number; sewn: boolean; closed: boolean;
    /** Exact cylinders and cones made from round faces of the mesh, and curved faces left as facets. */
    cylinders: number; cones: number; faceted: number;
  };
}

export interface MeshSolidOptions { tol?: number; fill?: boolean; merge?: boolean; exact?: boolean }

export function meshSolid(oc: any, pos: ArrayLike<number>, idx: ArrayLike<number> | null, opts: MeshSolidOptions = {}): MeshSolidResult {
  const T0 = Date.now(), log = (w: string) => { if ((globalThis as any).process?.env?.MESH_LOG) console.log(w, Date.now() - T0); };
  let prep = prepareMesh(pos, idx, opts);
  // an open sheet with its edge filled is two faces on top of each other: no volume, so keep it a surface
  if (prep.report.filled && flat(prep.pts, prep.tris)) prep = prepareMesh(pos, idx, { ...opts, fill: false });
  log("prep");
  const { tris } = prep;
  const np = prep.pts.length / 3, nt = tris.length / 3;
  if (!nt) throw new Error("E-MESH-EMPTY");
  const meshClosed = prep.report.nonManifold === 0 && prep.report.holes === prep.report.filled;
  // round faces that can be made exact: their points move a little towards the axis, so the facets lie wholly
  // inside the exact surface and the exact tools below meet them nowhere
  const rounds = opts.exact !== false && opts.merge !== false && meshClosed ? findRounds(prep.pts, tris) : { fits: [], faceted: 0, moved: null };
  const pts = rounds.moved ?? prep.pts;
  log("rounds");
  const verts: any[] = new Array(np);
  for (let i = 0; i < np; i++) verts[i] = new oc.BRepBuilderAPI_MakeVertex(new oc.gp_Pnt_3(pts[3 * i], pts[3 * i + 1], pts[3 * i + 2])).Vertex();
  const edges = new Map<number, any>();
  const edgeOf = (a: number, b: number) => {
    const k = a < b ? a * np + b : b * np + a;
    let e = edges.get(k);
    if (!e) { e = new oc.BRepBuilderAPI_MakeEdge_2(verts[Math.min(a, b)], verts[Math.max(a, b)]).Edge(); edges.set(k, e); }
    return e;
  };
  const builder = new oc.BRep_Builder();
  const pieces = prep.report.pieces;
  const shells: any[] = [];
  for (let i = 0; i < pieces; i++) { const sh = new oc.TopoDS_Shell(); builder.MakeShell(sh); shells.push(sh); }
  const FWD = oc.TopAbs_Orientation.TopAbs_FORWARD, REV = oc.TopAbs_Orientation.TopAbs_REVERSED;
  for (let t = 0; t < nt; t++) {
    const a = tris[3 * t], b = tris[3 * t + 1], c = tris[3 * t + 2];
    const ux = pts[3 * b] - pts[3 * a], uy = pts[3 * b + 1] - pts[3 * a + 1], uz = pts[3 * b + 2] - pts[3 * a + 2];
    const vx = pts[3 * c] - pts[3 * a], vy = pts[3 * c + 1] - pts[3 * a + 1], vz = pts[3 * c + 2] - pts[3 * a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (!(l > 0)) continue;
    // the wire runs a → b → c, each shared edge in the way this triangle runs it
    const wire = new oc.TopoDS_Wire();
    builder.MakeWire(wire);
    for (const [p, q] of [[a, b], [b, c], [c, a]]) builder.Add(wire, edgeOf(p, q).Oriented(p < q ? FWD : REV));
    const pln = new oc.gp_Pln_3(new oc.gp_Pnt_3(pts[3 * a], pts[3 * a + 1], pts[3 * a + 2]), new oc.gp_Dir_4(nx / l, ny / l, nz / l));
    const face = new oc.TopoDS_Face();
    builder.MakeFace_2(face, new oc.Handle_Geom_Surface_2(new oc.Geom_Plane_2(pln)), 1e-7);
    builder.Add(face, wire);
    builder.Add(shells[prep.piece[t]], face);
  }
  log("faces");
  let shape: any;
  let sewn = false;
  const closed = meshClosed;
  if (closed) {
    // each piece is wound to face out (positive volume), so each closed shell is a solid as it stands
    const solids = shells.map(sh => { sh.Closed_2(true); return new oc.BRepBuilderAPI_MakeSolid_3(sh).Solid(); });
    if (solids.length === 1) shape = solids[0];
    else { shape = new oc.TopoDS_Compound(); builder.MakeCompound(shape); for (const so of solids) builder.Add(shape, so); }
  } else {
    // not closed: sew what is there and keep it as a shell (or a solid when sewing closes it)
    const sew = new oc.BRepBuilderAPI_Sewing(opts.tol ?? 1e-6, true, true, true, false);
    for (const sh of shells) sew.Add(sh);
    sew.Perform(new oc.Message_ProgressRange_1());
    shape = sew.SewedShape();
    sewn = true;
  }
  log("solid");
  let merged = 0;
  if (opts.merge !== false) {
    const before = count(oc, shape, "FACE");
    const u = new oc.ShapeUpgrade_UnifySameDomain_2(shape, true, true, false);
    u.Build();
    shape = u.Shape();
    merged = before - count(oc, shape, "FACE");
  }
  let cylinders = 0, cones = 0, faceted = rounds.faceted;
  if (rounds.fits.length) {
    const exact = exactRounds(oc, shape, rounds.fits);
    if (exact) { shape = exact; for (const f of rounds.fits) f.kind === "cyl" ? cylinders++ : cones++; }
    else {
      // the exact faces failed: the faceted solid from the points as they were
      log("exact failed");
      return meshSolid(oc, pos, idx, { ...opts, exact: false });
    }
    log("exact");
  }
  const solids = count(oc, shape, "SOLID");
  return { shape, solids, faces: count(oc, shape, "FACE"), report: { ...prep.report, merged, sewn, closed: closed && solids > 0, cylinders, cones, faceted } };
}

/** Cylinders and cones fitted to whole round faces whose ends lie on planes square to the axis (or on another such
 * round on the same axis). `moved` = the points with those faces' points moved towards their axes. */
function findRounds(pts0: Float64Array, tris0: Uint32Array): { fits: RoundFit[]; faceted: number; moved: Float64Array | null } {
  const g = meshGroups(pts0, tris0);
  if (g.tris.length !== tris0.length) return { fits: [], faceted: 0, moved: null };
  const nt = g.tris.length / 3;
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pts0.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pts0[i + k]); hi[k] = Math.max(hi[k], pts0[i + k]); }
  const diag = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1;
  const faces = new Map<number, number[]>();
  for (let t = 0; t < nt; t++) { const l = faces.get(g.face[t]); if (l) l.push(t); else faces.set(g.face[t], [t]); }
  const curved = [...faces.keys()].filter(f => !g.flat[f]);
  const fit = new Map<number, RoundFit>();
  for (const f of curved) {
    const list = faces.get(f)!;
    // tolerance: STL keeps 7 digits; a coarse mesh's points still lie on the surface
    const r = fitRound(pts0, g.tris, list, g.N, g.A, diag * 2e-5);
    if (r) fit.set(f, r);
  }
  // ends: every neighbour across the face's outline is a plane square to the axis or a round on the same axis
  const np = pts0.length / 3;
  const edgeTris = new Map<number, number[]>();
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const a = g.tris[3 * t + k], b = g.tris[3 * t + (k + 1) % 3];
    const key = a < b ? a * np + b : b * np + a;
    const l = edgeTris.get(key);
    if (l) l.push(t); else edgeTris.set(key, [t]);
  }
  const bad = new Set<number>();
  for (const l of edgeTris.values()) {
    if (l.length !== 2) { for (const t of l) bad.add(g.face[t]); continue; }
    const [t, u] = l, a = g.face[t], b = g.face[u];
    if (a === b) continue;
    for (const [f, o, ot] of [[a, b, u], [b, a, t]]) {
      const r = fit.get(f);
      if (!r) continue;
      if (g.flat[o]) { if (Math.abs(g.N[3 * ot] * r.d[0] + g.N[3 * ot + 1] * r.d[1] + g.N[3 * ot + 2] * r.d[2]) < 0.99985) bad.add(f); }
      else { const q = fit.get(o); if (!q || !coaxial(r, q, diag * 1e-4)) bad.add(f); }
    }
  }
  // a round next to one that failed is out too (its shared ring would move one way only)
  let changed = true;
  while (changed) {
    changed = false;
    for (const l of edgeTris.values()) if (l.length === 2) {
      const a = g.face[l[0]], b = g.face[l[1]];
      if (a !== b && fit.has(a) && fit.has(b) && bad.has(a) !== bad.has(b)) { bad.add(a); bad.add(b); changed = true; }
    }
  }
  const fits: RoundFit[] = [];
  const moved = new Float64Array(pts0);
  const done = new Set<number>();
  for (const [f, r] of fit) {
    if (bad.has(f)) continue;
    fits.push(r);
    const dr = 1e-3 * Math.min(radiusAt(r, r.t0), radiusAt(r, r.t1));
    for (const t of faces.get(f)!) for (let k = 0; k < 3; k++) {
      const i = g.tris[3 * t + k];
      if (done.has(i)) continue;
      done.add(i);
      const p = [pts0[3 * i], pts0[3 * i + 1], pts0[3 * i + 2]];
      const h = heightOf(r, p), dist = axisDist(r, p);
      if (!(dist > dr)) continue;
      const c = [r.o[0] + h * r.d[0], r.o[1] + h * r.d[1], r.o[2] + h * r.d[2]];
      const s = (dist - dr) / dist;
      for (let k2 = 0; k2 < 3; k2++) moved[3 * i + k2] = c[k2] + (p[k2] - c[k2]) * s;
    }
  }
  return { fits, faceted: curved.length - fits.length, moved: fits.length ? moved : null };
}

/** Bosses fused on and holes cut with exact cylinders and cones; null when a Boolean fails or the result is off. */
function exactRounds(oc: any, body: any, fits: RoundFit[]): any | null {
  try {
    const v0 = massOf(oc, body).volume;
    const tools = fits.map(f => {
      const len = f.t1 - f.t0, rMin = Math.min(radiusAt(f, f.t0), radiusAt(f, f.t1));
      const eps = Math.min(0.1 * rMin, 0.1 * len);
      // run an end on where that helps: past a hole's end into air, past a boss's end into material
      const past = (t: number, s: number) => {
        let inside = 0;
        const r = 0.9 * radiusAt(f, t), v = cross(f.d, f.u);
        for (let j = 0; j < 6; j++) {
          const a = (j * Math.PI) / 3, h = t + s * eps;
          const p: [number, number, number] = [0, 1, 2].map(k => f.o[k] + h * f.d[k] + r * (Math.cos(a) * f.u[k] + Math.sin(a) * v[k])) as any;
          if (stateAt(oc, body, p, 1e-7) === "in") inside++;
        }
        const material = inside > 3;
        return material === f.boss ? eps : 0;
      };
      const a = f.t0 - past(f.t0, -1), b = f.t1 + past(f.t1, 1);
      const base = new oc.gp_Pnt_3(f.o[0] + a * f.d[0], f.o[1] + a * f.d[1], f.o[2] + a * f.d[2]);
      const ax = new oc.gp_Ax2_2(base, new oc.gp_Dir_4(f.d[0], f.d[1], f.d[2]), new oc.gp_Dir_4(f.u[0], f.u[1], f.u[2]));
      const shape = f.kind === "cyl" ? new oc.BRepPrimAPI_MakeCylinder_3(ax, f.r0, b - a).Shape()
        : new oc.BRepPrimAPI_MakeCone_3(ax, radiusAt(f, a), radiusAt(f, b), b - a).Shape();
      return { boss: f.boss, shape };
    });
    let shape = body;
    for (const boss of [true, false]) {
      const list = tools.filter(t => t.boss === boss);
      if (!list.length) continue;
      const mk = boss ? new oc.BRepAlgoAPI_Fuse_1() : new oc.BRepAlgoAPI_Cut_1();
      const A = new oc.TopTools_ListOfShape_1(), B = new oc.TopTools_ListOfShape_1();
      A.Append_1(shape);
      for (const t of list) B.Append_1(t.shape);
      mk.SetArguments(A); mk.SetTools(B);
      mk.Build(new oc.Message_ProgressRange_1());
      if (!mk.IsDone() || mk.HasErrors()) return null;
      shape = mk.Shape();
    }
    const u = new oc.ShapeUpgrade_UnifySameDomain_2(shape, true, true, false);
    u.Build();
    shape = u.Shape();
    if (!new oc.BRepCheck_Analyzer(shape, true, false).IsValid_2()) return null;
    if (count(oc, shape, "SOLID") !== count(oc, body, "SOLID")) return null;
    const v1 = massOf(oc, shape).volume;
    // the facets lie within a few per cent of the exact surface; more than that means a tool went wrong
    if (!(Math.abs(v1 - v0) <= 0.05 * Math.abs(v0))) return null;
    return shape;
  } catch { return null; }
}

const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

function count(oc: any, shape: any, kind: "FACE" | "SOLID"): number {
  const map = new oc.TopTools_IndexedMapOfShape_1();
  oc.TopExp.MapShapes_1(shape, kind === "FACE" ? oc.TopAbs_ShapeEnum.TopAbs_FACE : oc.TopAbs_ShapeEnum.TopAbs_SOLID, map);
  return map.Extent();
}

/** True when the triangles hold next to no volume for their size (a sheet, not a body). */
function flat(pts: Float64Array, tris: Uint32Array) {
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pts.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pts[i + k]); hi[k] = Math.max(hi[k], pts[i + k]); }
  const d = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  return Math.abs(meshVolume(pts, tris)) < 1e-6 * d * d * d;
}
