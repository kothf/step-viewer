/**
 * Mesh to solid, faceted (FR-MESH-001/002, slice 4a): the prepared triangles (src/model/meshPrep.ts) become one flat
 * face each on shared vertices and edges, so the shell is closed without sewing; each piece is made a solid facing
 * out, and flat faces lying on one plane are merged (ShapeUpgrade_UnifySameDomain). A mesh that still is not closed
 * (edges three triangles share) is sewn as a fallback and comes back as a shell.
 */
import { prepareMesh, meshVolume, type MeshPrepReport } from "../model/meshPrep";

export interface MeshSolidResult {
  shape: any;
  solids: number;
  faces: number;
  report: MeshPrepReport & { merged: number; sewn: boolean; closed: boolean };
}

export function meshSolid(oc: any, pos: ArrayLike<number>, idx: ArrayLike<number> | null, opts: { tol?: number; fill?: boolean; merge?: boolean } = {}): MeshSolidResult {
  const T0 = Date.now(), log = (w: string) => { if ((globalThis as any).process?.env?.MESH_LOG) console.log(w, Date.now() - T0); };
  let prep = prepareMesh(pos, idx, opts);
  // an open sheet with its edge filled is two faces on top of each other: no volume, so keep it a surface
  if (prep.report.filled && flat(prep.pts, prep.tris)) prep = prepareMesh(pos, idx, { ...opts, fill: false });
  log("prep");
  const { pts, tris } = prep;
  const np = pts.length / 3, nt = tris.length / 3;
  if (!nt) throw new Error("E-MESH-EMPTY");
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
  const closed = prep.report.nonManifold === 0 && (prep.report.holes === prep.report.filled);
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
  const solids = count(oc, shape, "SOLID");
  return { shape, solids, faces: count(oc, shape, "FACE"), report: { ...prep.report, merged, sewn, closed: closed && solids > 0 } };
}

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
