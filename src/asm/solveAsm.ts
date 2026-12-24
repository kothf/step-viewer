// A mate solve of a whole assembly document: flexible sub-assemblies and the assembly's own planes taken into account.
import { homeView } from "./patterns";
import { ASM_HOME, placePlanes, planeHomes, planeIdOf, withPlanes, type PlacedPlane } from "./planes";
import { solve, type SolveInput, type SolveResult } from "./solver";
import type { AsmDoc } from "./types";

/**
 * Solves `inp.doc` (as `flexView` gives it, or a plain document). A plane that stands on several components moves when
 * they do, so a mate on such a plane is solved again until the plane stays where it is (a few rounds at most).
 */
export function solveAsm(inp: SolveInput): SolveResult {
  const top = inp.doc, view = homeView({ ...top, mates: [...(top.mates ?? []), ...(inp.extra ?? [])] });
  const at = (tfs?: Record<string, number[]>): AsmDoc => (tfs ? { ...top, components: top.components.map(c => (tfs[c.id] ? { ...c, tf: tfs[c.id] } : c)) } : top);
  const run = (start: SolveInput["start"], placed: Map<string, PlacedPlane>) => solve({ ...inp, doc: view, extra: [], start, geo: withPlanes(top, inp.geo, placed) });
  let placed = placePlanes(at(inp.start), inp.geo), r = run(inp.start, placed);
  const homes = planeHomes(top);
  const loose = new Set((view.mates ?? []).filter(m => !m.suppressed).flatMap(m => [m.a, m.b, m.c, m.d]).flatMap(x => {
    const id = x?.comp === ASM_HOME ? planeIdOf(x.face) : null;
    return id && homes.get(id) === ASM_HOME ? [id] : [];
  }));
  for (let k = 0; k < 8 && loose.size && r.ok && r.moved; k++) {
    const next = placePlanes(at(r.tfs), inp.geo);
    const still = [...loose].every(id => { const a = placed.get(id)?.world, b = next.get(id)?.world; return !a || !b || Math.hypot(...a.o.map((v, i) => v - b.o[i])) + Math.hypot(...a.n.map((v, i) => v - b.n[i])) < 1e-9 * (inp.size ?? 100); });
    placed = next;
    if (still) break;
    const q = run(r.tfs, placed);
    if (!q.ok) return q;
    r = { ...q, moved: true };
  }
  return r;
}
