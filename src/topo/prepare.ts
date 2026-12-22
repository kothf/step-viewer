// Topology optimisation (docs/FRS-topology.md FR-TOP-002/004/007): a topology study and its part's triangles as the
// optimiser's input. Pure, so the page and the tests make it the same way. What a voxel grid cannot carry is refused
// here, item by item, before anything runs.
import { studyProblem, trisOf, type SimBody } from "../sim/run";
import type { Study } from "../sim/types";
import type { TopoInput } from "./run";
import { LEVEL_CELLS, TOPO_LOADS, TOPO_SUPPORTS, millAxes, topoOf } from "./study";

export interface TopoMaterial { E: number; nu: number }
export type TopoPrep = { input: TopoInput } | { problems: { id?: string; code: string }[] };

/** E in GPa (as a material stores it), ν. */
export function topoInput(st: Study, geo: SimBody, mat: TopoMaterial): TopoPrep {
  const off = new Set(st.suppressed ?? []), problems: { id?: string; code: string }[] = [];
  for (const s of st.supports) if (!off.has(s.id) && (!TOPO_SUPPORTS.has(s.type) || s.on)) problems.push({ id: s.id, code: "E-TOP-SUPPORT" });
  for (const l of st.loads) if (!off.has(l.id) && (!TOPO_LOADS.has(l.type) || l.on)) problems.push({ id: l.id, code: l.type === "gravity" || l.type === "centrifugal" ? "E-TOP-BODYLOAD" : "E-TOP-LOAD" });
  for (const x of [...(st.connectors ?? []), ...(st.masses ?? []), ...(st.welds ?? [])]) if (!off.has(x.id)) problems.push({ id: x.id, code: "E-TOP-LOAD" });
  if (problems.length) return { problems };
  const sups = st.supports.filter(s => !off.has(s.id)), loads = st.loads.filter(l => !off.has(l.id));
  if (!sups.length) return { problems: [{ code: "E-TOP-NOSUPPORT" }] };
  if (!loads.length) return { problems: [{ code: "E-TOP-NOLOAD" }] };
  const plain: Study = { ...st, kind: "static", settings: { ...st.settings, relief: false }, refine: [], cases: [] };
  const problem = studyProblem(plain, geo);
  if (problem.problems.length) return { problems: problem.problems };
  const loadIds = loads.map(l => l.id);
  if (problem.loads.length !== loadIds.length) return { problems: [{ code: "E-TOP-LOAD" }] };
  // a load of nothing gives no shape (every cell would be as good as any other)
  for (let i = 0; i < problem.loads.length; i++) {
    const l = problem.loads[i], f = l.force;
    if (!(f ? Math.hypot(f[0], f[1], f[2]) > 0 : Math.abs(l.pressure ?? 0) > 0)) return { problems: [{ id: loadIds[i], code: "E-TOP-ZERO" }] };
  }
  const keep: Float64Array[] = [];
  for (const r of st.refine ?? []) {
    if (r.type !== "keep" || off.has(r.id)) continue;
    if (!r.faces.length) return { problems: [{ id: r.id, code: "E-SIM-EMPTY" }] };
    const tris = trisOf(geo, r.faces.map(f => f.name));
    if (!tris) return { problems: [{ id: r.id, code: "E-SIM-REF" }] };
    keep.push(tris);
  }
  const tp = topoOf(st);
  return { input: { tris: geo.tris, problem, loadIds, keep, E: mat.E * 1000, nu: mat.nu, budget: LEVEL_CELLS[tp.level], target: tp.target, ...(tp.mill ? { along: millAxes(tp.mill).length > 1 ? millAxes(tp.mill) : tp.mill.along } : {}) } };
}
