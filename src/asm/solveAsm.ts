// A mate solve of a whole assembly document: flexible sub-assemblies, the assembly's own planes and the copies of patterns
// taken into account.
import { homeView } from "./patterns";
import { ASM_HOME, innerOf, placePlanes, planeHomes, planeIdOf, withPlanes, type PlacedPlane } from "./planes";
import { solve, type SolveInput, type SolveResult } from "./solver";
import type { AsmDoc, Tf } from "./types";

/** The components the patterns and mirrors of a document add, by id. */
export type Copies = Map<string, { part: string; tf: Tf }>;

/**
 * Solves `inp.doc` (as `flexView` gives it, or a plain document). A plane that stands on several components moves when
 * they do, and so does a pattern's copy with its seed, so a mate on one of them is solved again until it stays where it
 * is (a few rounds at most). `copiesOf` gives the copies of a document; without it a mate on one is missing.
 */
export function solveAsm(inp: SolveInput, copiesOf?: (doc: AsmDoc) => Copies): SolveResult {
  const top = inp.doc, view = homeView({ ...top, mates: [...(top.mates ?? []), ...(inp.extra ?? [])] });
  const at = (tfs?: Record<string, number[]>): AsmDoc => (tfs ? { ...top, components: top.components.map(c => (tfs[c.id] ? { ...c, tf: tfs[c.id] } : c)) } : top);
  const homes = planeHomes(top);
  const loose = new Set<string>(), copied = new Set<string>();
  for (const m of view.mates ?? []) if (!m.suppressed) for (const x of [m.a, m.b, m.c, m.d]) {
    if (x?.comp !== ASM_HOME) continue;
    const id = planeIdOf(x.face), copy = innerOf(x.face);
    if (id && homes.get(id) === ASM_HOME) loose.add(id);
    if (copy) copied.add(copy.path);
  }
  interface Placed { planes: Map<string, PlacedPlane>; copies?: Copies }
  const place = (d: AsmDoc): Placed => ({ planes: placePlanes(d, inp.geo), copies: copied.size ? copiesOf?.(d) : undefined });
  const run = (start: SolveInput["start"], p: Placed) => solve({ ...inp, doc: view, extra: [], start, geo: withPlanes(top, inp.geo, p.planes, p.copies) });
  const eps = 1e-9 * (inp.size ?? 100);
  const same = (a: readonly number[] | undefined, b: readonly number[] | undefined) => !a || !b || Math.hypot(...a.map((v, i) => v - b[i])) < eps;
  let placed = place(at(inp.start)), r = run(inp.start, placed);
  for (let k = 0; k < 8 && (loose.size || copied.size) && r.ok && r.moved; k++) {
    const next = place(at(r.tfs));
    const still = [...loose].every(id => { const a = placed.planes.get(id)?.world, b = next.planes.get(id)?.world; return same(a?.o, b?.o) && same(a?.n, b?.n); })
      && [...copied].every(id => same(placed.copies?.get(id)?.tf, next.copies?.get(id)?.tf));
    placed = next;
    if (still) break;
    const q = run(r.tfs, placed);
    if (!q.ok) return q;
    r = { ...q, moved: true };
  }
  return r;
}
