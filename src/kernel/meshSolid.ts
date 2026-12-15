/**
 * Mesh to solid, faceted (FR-MESH-001/002, slice 4a): the prepared triangles (src/model/meshPrep.ts) become one flat
 * face each on shared vertices and edges, so the shell is closed without sewing; each piece is made a solid facing
 * out, and flat faces lying on one plane are merged (ShapeUpgrade_UnifySameDomain). A mesh that still is not closed
 * (edges three triangles share) is sewn as a fallback and comes back as a shell.
 */
import { prepareMesh, meshVolume, type MeshPrepReport } from "../model/meshPrep";
import { meshGroups } from "../meshFaces";
import { fitRound, fitSphere, fitBlendCyl, fitBlendTorus, blendDist, coaxial, axisDist, heightOf, radiusAt, type RoundFit, type BlendFit } from "../model/meshFit";
import { splitCurved } from "../model/meshProfile";
import { areaOf, massOf, stateAt } from "./memo";

export interface MeshSolidResult {
  shape: any;
  solids: number;
  faces: number;
  report: MeshPrepReport & {
    merged: number; sewn: boolean; closed: boolean;
    /** Exact cylinders and cones made from round faces of the mesh, and curved faces left as facets. */
    cylinders: number; cones: number; faceted: number;
    /** Exact spheres and fillets made again from the mesh (slice 4c). */
    spheres: number; fillets: number;
  };
}

export interface MeshSolidOptions { tol?: number; fill?: boolean; merge?: boolean; exact?: boolean; /** false = leave fillets and pieces of curved faces faceted */ blends?: boolean }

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
  const rounds = opts.exact !== false && opts.merge !== false && meshClosed ? findRounds(prep.pts, tris, opts.blends !== false) : { fits: [], blends: [], faceted: 0, moved: null };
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
  let cylinders = 0, cones = 0, spheres = 0, fillets = 0, faceted = rounds.faceted;
  const v0 = rounds.blends.length ? massOf(oc, shape).volume : 0;
  if (rounds.fits.length) {
    const exact = exactRounds(oc, shape, rounds.fits);
    if (exact) { shape = exact; for (const f of rounds.fits) f.kind === "cyl" ? cylinders++ : f.kind === "cone" ? cones++ : spheres++; }
    else {
      // the exact faces failed: without fillets first (slice 4b), then the faceted solid from the points as they were
      log("exact failed");
      return meshSolid(oc, pos, idx, opts.blends !== false && rounds.blends.length ? { ...opts, blends: false } : { ...opts, exact: false });
    }
    log("exact");
  }
  if (rounds.blends.length) {
    // the fillets' facets taken off (sharp edges come back), then the fillets made again exactly
    const sharp = defillet(oc, shape, rounds.blends);
    log("defillet");
    const used = sharp?.used ?? new Set<number>();
    const made = sharp && refillet(oc, sharp.shape, rounds.blends, used, v0);
    if (!made) { log("fillets failed"); return meshSolid(oc, pos, idx, { ...opts, blends: false }); }
    shape = made.shape; fillets = made.fillets; faceted += rounds.blends.length - used.size;
    log("fillets");
  }
  const solids = count(oc, shape, "SOLID");
  return { shape, solids, faces: count(oc, shape, "FACE"), report: { ...prep.report, merged, sewn, closed: closed && solids > 0, cylinders, cones, faceted, spheres, fillets } };
}

/** Rounds found on the mesh: whole cylinders, cones and spheres to make exact, and fillets to make again. */
interface Rounds { fits: RoundFit[]; blends: BlendFit[]; faceted: number; moved: Float64Array | null }

/**
 * Cylinders, cones and spheres fitted to whole round faces whose ends lie on planes square to the axis, on another
 * round on the same axis or on a fillet; with `withBlends`, fillets (a straight edge or a round edge rounded) and
 * curved faces cut along their profile (a boss with its fillet, a shaft with a ball end) too.
 * `moved` = the points with the exact faces' points moved towards their axes or centres.
 */
function findRounds(pts0: Float64Array, tris0: Uint32Array, withBlends: boolean): Rounds {
  const none: Rounds = { fits: [], blends: [], faceted: 0, moved: null };
  const g = meshGroups(pts0, tris0);
  if (g.tris.length !== tris0.length) return none;
  const nt = g.tris.length / 3;
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pts0.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pts0[i + k]); hi[k] = Math.max(hi[k], pts0[i + k]); }
  const diag = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1;
  // tolerance: STL keeps 7 digits; a coarse mesh's points still lie on the surface
  const tol = diag * 2e-5;
  const face = Int32Array.from(g.face);
  const flatOf = new Map<number, boolean>();
  const faces = new Map<number, number[]>();
  for (let t = 0; t < nt; t++) { const l = faces.get(face[t]); if (l) l.push(t); else faces.set(face[t], [t]); }
  for (const f of faces.keys()) flatOf.set(f, !!g.flat[f]);
  let next = Math.max(...faces.keys()) + 1;
  const curved0 = [...faces.keys()].filter(f => !flatOf.get(f));
  const fit = new Map<number, RoundFit>(), blend = new Map<number, BlendFit>();
  const sameNormal = (list: number[]) => list.every(t => g.N[3 * t] * g.N[3 * list[0]] + g.N[3 * t + 1] * g.N[3 * list[0] + 1] + g.N[3 * t + 2] * g.N[3 * list[0] + 2] > 1 - 1e-9);
  let curved = 0;
  for (const f of curved0) {
    const list = faces.get(f)!;
    const r = fitRound(pts0, g.tris, list, g.N, g.A, tol) ?? fitSphere(pts0, g.tris, list, g.N, g.A, tol);
    if (r) { fit.set(f, r); curved++; continue; }
    if (!withBlends) { curved++; continue; }
    const b = fitBlendCyl(pts0, g.tris, list, g.N, g.A, tol);
    if (b) { blend.set(f, b); curved++; continue; }
    const sp = splitCurved(pts0, g.tris, list, g.N, g.A, tol);
    if (!sp) { curved++; continue; }
    faces.delete(f);
    const ax: RoundFit = { kind: "cyl", o: sp.o, d: sp.d, u: [1, 0, 0], r0: 0, k: 0, t0: 0, t1: 0, boss: true, err: 0 };
    sp.pieces.forEach((pl, i) => {
      const id = next++;
      faces.set(id, pl);
      for (const t of pl) face[t] = id;
      if (sameNormal(pl)) { flatOf.set(id, true); return; }
      flatOf.set(id, false);
      curved++;
      if (sp.shape[i] === "line") { const r = fitRound(pts0, g.tris, pl, g.N, g.A, tol); if (r) fit.set(id, r); return; }
      const r = fitSphere(pts0, g.tris, pl, g.N, g.A, tol);
      if (r && (sp.kind === "prism" || axisDist(ax, r.o) < 10 * tol)) { fit.set(id, r); return; }
      const b = sp.kind === "rev" ? fitBlendTorus(pts0, g.tris, pl, ax, tol) : fitBlendCyl(pts0, g.tris, pl, g.N, g.A, tol);
      if (b) blend.set(id, b);
    });
  }
  // neighbours: across every edge of a round's outline lies a plane square to its axis, a round on the same axis or
  // a fillet; a sphere meets planes, rounds whose axis runs through its centre and spheres with the same centre
  const np = pts0.length / 3;
  const edgeTris = new Map<number, number[]>();
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const a = g.tris[3 * t + k], b = g.tris[3 * t + (k + 1) % 3];
    const key = a < b ? a * np + b : b * np + a;
    const l = edgeTris.get(key);
    if (l) l.push(t); else edgeTris.set(key, [t]);
  }
  const near = diag * 1e-4;
  const bad = new Set<number>();
  for (const l of edgeTris.values()) {
    if (l.length !== 2) { for (const t of l) bad.add(face[t]); continue; }
    const [t, u] = l, a = face[t], b = face[u];
    if (a === b) continue;
    for (const [f, o, ot] of [[a, b, u], [b, a, t]]) {
      const r = fit.get(f);
      if (!r) continue;
      if (flatOf.get(o)) {
        if (r.kind !== "sph" && Math.abs(g.N[3 * ot] * r.d[0] + g.N[3 * ot + 1] * r.d[1] + g.N[3 * ot + 2] * r.d[2]) < 0.99985) bad.add(f);
        continue;
      }
      const q = fit.get(o), bl = blend.get(o);
      if (bl) { if (bl.kind === "torus" && r.kind !== "sph" && !(axisDist(r, bl.o) < near && Math.abs(Math.abs(dot(r.d, bl.d)) - 1) < 1e-6)) bad.add(f); continue; }
      if (!q) { bad.add(f); continue; }
      if (r.kind === "sph" && q.kind === "sph") { if (Math.hypot(r.o[0] - q.o[0], r.o[1] - q.o[1], r.o[2] - q.o[2]) > near) bad.add(f); }
      else if (r.kind === "sph") { if (!(axisDist(q, r.o) < near)) bad.add(f); }
      else if (q.kind === "sph") { if (!(axisDist(r, q.o) < near)) bad.add(f); }
      else if (!coaxial(r, q, near)) bad.add(f);
    }
  }
  // a round next to one that failed is out too (its shared ring would move one way only)
  let changed = true;
  while (changed) {
    changed = false;
    for (const l of edgeTris.values()) if (l.length === 2) {
      const a = face[l[0]], b = face[l[1]];
      if (a !== b && fit.has(a) && fit.has(b) && bad.has(a) !== bad.has(b)) { bad.add(a); bad.add(b); changed = true; }
    }
  }
  const fits: RoundFit[] = [];
  const moved = new Float64Array(pts0);
  const done = new Set<number>();
  for (const [f, r] of fit) {
    if (bad.has(f)) continue;
    fits.push(r);
    const dr = 1e-3 * (r.kind === "sph" ? r.r0 : Math.min(radiusAt(r, r.t0), radiusAt(r, r.t1)));
    for (const t of faces.get(f)!) for (let k = 0; k < 3; k++) {
      const i = g.tris[3 * t + k];
      if (done.has(i)) continue;
      done.add(i);
      const p = [pts0[3 * i], pts0[3 * i + 1], pts0[3 * i + 2]];
      const h = heightOf(r, p);
      const c = r.kind === "sph" ? r.o : [r.o[0] + h * r.d[0], r.o[1] + h * r.d[1], r.o[2] + h * r.d[2]];
      const dist = Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]);
      if (!(dist > dr)) continue;
      const s = (dist - dr) / dist;
      for (let k2 = 0; k2 < 3; k2++) moved[3 * i + k2] = c[k2] + (p[k2] - c[k2]) * s;
    }
  }
  const blends = [...blend.values()];
  return { fits, blends, faceted: curved - fits.length - blends.length, moved: fits.length ? moved : null };
}

/** Bosses fused on and holes cut with exact cylinders and cones; null when a Boolean fails or the result is off. */
function exactRounds(oc: any, body: any, fits: RoundFit[]): any | null {
  const X0 = Date.now(), xlog = (w: string) => { if ((globalThis as any).process?.env?.MESH_LOG) console.log("  " + w, Date.now() - X0); };
  try {
    const v0 = massOf(oc, body).volume;
    // a ball on the end of a rod of its radius: both meet tangent along the circle through its centre, so the rod
    // stops there and the ball is cut there (a rod run on into the ball left slivers of both surfaces)
    const pins = new Map<RoundFit, [number | null, number | null]>(), halves = new Map<RoundFit, number[]>();
    for (const s of fits) if (s.kind === "sph") for (const f of fits) {
      if (f.kind !== "cyl" || !(axisDist(f, s.o) < 0.02 * s.r0) || !(Math.abs(f.r0 - s.r0) < 0.02 * s.r0)) continue;
      const tc = dot([s.o[0] - f.o[0], s.o[1] - f.o[1], s.o[2] - f.o[2]], f.d);
      const pin = pins.get(f) ?? [null, null];
      if (Math.abs(tc - f.t1) < 0.25 * f.r0) { pin[1] = tc; halves.set(s, f.d); }
      else if (Math.abs(tc - f.t0) < 0.25 * f.r0) { pin[0] = tc; halves.set(s, [-f.d[0], -f.d[1], -f.d[2]]); }
      else continue;
      pins.set(f, pin);
    }
    const tools = fits.map(f => {
      if (f.kind === "sph") {
        // the sphere within the box of its face, grown a little: the rest of the ball is not part of the face
        const ball = new oc.BRepPrimAPI_MakeSphere_5(new oc.gp_Pnt_3(f.o[0], f.o[1], f.o[2]), f.r0).Shape();
        const g = 0.1 * f.r0, [bl, bh] = f.box!;
        const box = new oc.BRepPrimAPI_MakeBox_4(new oc.gp_Pnt_3(bl[0] - g, bl[1] - g, bl[2] - g), new oc.gp_Pnt_3(bh[0] + g, bh[1] + g, bh[2] + g)).Shape();
        const c = new oc.BRepAlgoAPI_Common_3(ball, box, new oc.Message_ProgressRange_1());
        if (!c.IsDone()) throw new Error("sphere");
        const n = halves.get(f);
        if (!n) return { boss: f.boss, shape: c.Shape() };
        // only the half beyond the plane through the centre square to the rod
        const R = 1.5 * f.r0, u = Math.abs(n[0]) < 0.9 ? cross(n, [1, 0, 0]) : cross(n, [0, 1, 0]);
        const ul = Math.hypot(u[0], u[1], u[2]), uu = u.map(x => x / ul), w = cross(n, uu);
        const at = [0, 1, 2].map(k => f.o[k] - R * uu[k] - R * w[k]);
        const half = new oc.BRepPrimAPI_MakeBox_5(new oc.gp_Ax2_2(new oc.gp_Pnt_3(at[0], at[1], at[2]), new oc.gp_Dir_4(n[0], n[1], n[2]), new oc.gp_Dir_4(uu[0], uu[1], uu[2])), 2 * R, 2 * R, R).Shape();
        const h = new oc.BRepAlgoAPI_Common_3(c.Shape(), half, new oc.Message_ProgressRange_1());
        if (!h.IsDone()) throw new Error("sphere");
        return { boss: f.boss, shape: h.Shape() };
      }
      const len = f.t1 - f.t0, rMin = Math.min(radiusAt(f, f.t0), radiusAt(f, f.t1));
      const eps = Math.min(0.1 * rMin, 0.1 * len);
      // run an end on where that helps: past a hole's end into air, past a boss's end into material
      const v = cross(f.d, f.u);
      const past = (t: number, s: number) => {
        let inside = 0;
        const r = 0.9 * radiusAt(f, t), step = eps;
        for (let j = 0; j < 6; j++) {
          const a = (j * Math.PI) / 3, h = t + s * step;
          const p: [number, number, number] = [0, 1, 2].map(k => f.o[k] + h * f.d[k] + r * (Math.cos(a) * f.u[k] + Math.sin(a) * v[k])) as any;
          if (stateAt(oc, body, p, 1e-7) === "in") inside++;
        }
        const material = inside > 3;
        return material === f.boss ? step : 0;
      };
      const pin = pins.get(f);
      const a = pin?.[0] ?? f.t0 - past(f.t0, -1), b = pin?.[1] ?? f.t1 + past(f.t1, 1);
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
    xlog("tools");
    const u = new oc.ShapeUpgrade_UnifySameDomain_2(shape, true, true, false);
    u.Build();
    xlog("unify");
    // a half ball meeting its rod can leave a face of no area; Defeaturing on large bodies can take minutes, so only then
    shape = halves.size ? dropEmptyFaces(oc, u.Shape()) : u.Shape();
    xlog("drop");
    if (!new oc.BRepCheck_Analyzer(shape, true, false).IsValid_2()) return null;
    if (count(oc, shape, "SOLID") !== count(oc, body, "SOLID")) return null;
    const v1 = massOf(oc, shape).volume;
    // the facets lie within a few per cent of the exact surface; more than that means a tool went wrong
    if (!(Math.abs(v1 - v0) <= 0.05 * Math.abs(v0))) return null;
    return shape;
  } catch { return null; }
}

const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Faces with next to no area (a ring left between two tools meeting tangent) taken off; the shape as it was when that fails. */
function dropEmptyFaces(oc: any, shape: any): any {
  const all = areaOf(oc, shape);
  const list = new oc.TopTools_ListOfShape_1();
  let n = 0;
  const e = new oc.TopExp_Explorer_2(shape, oc.TopAbs_ShapeEnum.TopAbs_FACE, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
  for (; e.More(); e.Next()) {
    const p = new oc.GProp_GProps_1();
    oc.BRepGProp.SurfaceProperties_1(e.Current(), p, false, false);
    if (p.Mass() < 1e-7 * all) { list.Append_1(e.Current()); n++; }
  }
  if (!n) return shape;
  try {
    const d = new oc.BRepAlgoAPI_Defeaturing();
    d.SetShape(shape); d.AddFacesToRemove(list); d.SetRunParallel(false);
    d.Build(new oc.Message_ProgressRange_1());
    return d.IsDone() && !d.HasErrors() ? d.Shape() : shape;
  } catch { return shape; }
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

/**
 * Fillets made again (slice 4c): the faceted fillet faces are removed (the faces beside them run on to a sharp
 * edge, BRepAlgoAPI_Defeaturing), then that edge is rounded with the fitted radius. null when a step fails or the
 * volume moves more than the facets can explain.
 */
/** The planar facets of found fillets taken off (sharp edges come back), and which fillets they were. */
function defillet(oc: any, body: any, blends: BlendFit[]): { shape: any; used: Set<number> } | null {
  try {
    const list = new oc.TopTools_ListOfShape_1();
    const used = new Set<number>();
    let removed = 0;
    const fx = new oc.TopExp_Explorer_2(body, oc.TopAbs_ShapeEnum.TopAbs_FACE, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
    for (; fx.More(); fx.Next()) {
      const f = oc.TopoDS.Face_1(fx.Current());
      if (new oc.BRepAdaptor_Surface_2(f, true).GetType() !== oc.GeomAbs_SurfaceType.GeomAbs_Plane) continue;
      const vs = vertsOf(oc, f);
      const i = blends.findIndex(b => {
        const lim = 0.02 * b.r + 1e-6;
        return vs.every(p => blendDist(b, p) < lim && (b.kind !== "fcyl" || inRun(b, p, lim)));
      });
      if (i < 0) continue;
      used.add(i);
      list.Append_1(f);
      removed++;
    }
    if (!removed) return null;
    const df = new oc.BRepAlgoAPI_Defeaturing();
    df.SetShape(body); df.AddFacesToRemove(list); df.SetRunParallel(false); df.SetToFillHistory(false);
    df.Build(new oc.Message_ProgressRange_1());
    if (!df.IsDone() || df.HasErrors()) return null;
    return { shape: df.Shape(), used };
  } catch { return null; }
}

/** The fillets made again, exactly, on the sharp edges `defillet` left. */
function refillet(oc: any, sharp: any, blends: BlendFit[], used: Set<number>, v0: number): { shape: any; fillets: number } | null {
  try {
    const mf = new oc.BRepFilletAPI_MakeFillet(sharp, oc.ChFi3d_FilletShape.ChFi3d_Rational);
    let fillets = 0;
    const seen = new Set<number>();
    const ex = new oc.TopExp_Explorer_2(sharp, oc.TopAbs_ShapeEnum.TopAbs_EDGE, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
    for (; ex.More(); ex.Next()) {
      const e = oc.TopoDS.Edge_1(ex.Current());
      const h = e.HashCode(1 << 30);
      if (seen.has(h)) continue;
      const c = new oc.BRepAdaptor_Curve_2(e);
      const a = c.FirstParameter(), b = c.LastParameter();
      const ps = [a, (a + b) / 2, b].map(t => { const q = c.Value(t); return [q.X(), q.Y(), q.Z()]; });
      const k = [...used].find(i => ps.every(p => cornerDist(blends[i], p) < 0.02 * blends[i].r + 1e-6));
      if (k === undefined) continue;
      seen.add(h);
      mf.Add_2(blends[k].r, e);
      fillets++;
    }
    if (!fillets) return null;
    mf.Build(new oc.Message_ProgressRange_1());
    if (!mf.IsDone()) return null;
    let shape = mf.Shape();
    const u = new oc.ShapeUpgrade_UnifySameDomain_2(shape, true, true, false);
    u.Build();
    shape = u.Shape();
    if (!new oc.BRepCheck_Analyzer(shape, true, false).IsValid_2()) return null;
    if (count(oc, shape, "SOLID") !== count(oc, sharp, "SOLID")) return null;
    const v1 = massOf(oc, shape).volume;
    if (!(Math.abs(v1 - v0) <= 0.02 * Math.abs(v0))) return null;
    return { shape, fillets };
  } catch { return null; }
}

function vertsOf(oc: any, f: any): number[][] {
  const out: number[][] = [];
  const ex = new oc.TopExp_Explorer_2(f, oc.TopAbs_ShapeEnum.TopAbs_VERTEX, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
  for (; ex.More(); ex.Next()) { const p = oc.BRep_Tool.Pnt(oc.TopoDS.Vertex_1(ex.Current())); out.push([p.X(), p.Y(), p.Z()]); }
  return out;
}

/** A point within a straight fillet's length (its ends may lie a little past). */
function inRun(b: BlendFit, p: ArrayLike<number>, lim: number) {
  const t = dot([p[0] - b.o[0], p[1] - b.o[1], p[2] - b.o[2]], b.d);
  return t > b.t0 - lim && t < b.t1 + lim;
}

/** Distance of `p` from the sharp edge a fillet replaced. */
function cornerDist(b: BlendFit, p: ArrayLike<number>) {
  if (b.kind === "fcyl") {
    const q = [p[0] - b.cornerAt[0], p[1] - b.cornerAt[1], p[2] - b.cornerAt[2]], t = dot(q, b.d);
    if (!inRun(b, p, 0.05 * b.r + 1e-6)) return Infinity;
    return Math.hypot(q[0] - t * b.d[0], q[1] - t * b.d[1], q[2] - t * b.d[2]);
  }
  const q = [p[0] - b.o[0], p[1] - b.o[1], p[2] - b.o[2]], t = dot(q, b.d);
  return Math.hypot(Math.hypot(q[0] - t * b.d[0], q[1] - t * b.d[1], q[2] - t * b.d[2]) - b.rhoK, t - b.hK);
}
