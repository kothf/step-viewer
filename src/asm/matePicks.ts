import type { Geo } from "./solver";
import type { MateType } from "./types";
import type { V3 } from "../model/types";

/** A reference picked before the Mate command: the component it belongs to for the solver, and its geometry. */
export interface EarlyPick { home: string; g: Geo }
/** Which pick goes into which selection box of the Mate panel, and the mate the picks can only mean (none = the usual likely one). */
export interface Arranged { type?: MateType; a: number; b: number; c?: number; d?: number }

const parallel = (p: Geo, q: Geo) => p.k === "plane" && q.k === "plane" && Math.abs((p.n as V3).reduce<number>((s, x, i) => s + x * q.n[i], 0)) > 1 - 1e-6;

/**
 * Sorts two to four picks made before Mate into its selections, in whatever order they were clicked. `want` = the type
 * someone then chose (`fits` = how well two references take it: 0 not, 1 they can, 2 it is their likely mate); without it, picks that fill a mate of three or four
 * selections choose it. Null = no two of them are on different components.
 */
export function arrangePicks(picks: EarlyPick[], want?: MateType, fits: (a: Geo, b: Geo) => number = () => 1): Arranged | null {
  const n = picks.length, idx = picks.map((_, i) => i);
  const pairs = idx.flatMap(i => idx.filter(j => j > i && picks[i].home !== picks[j].home).map(j => [i, j] as const));
  if (!pairs.length) return null;
  const kind = (k: Geo["k"]) => idx.filter(i => picks[i].g.k === k);
  /** Two parallel faces of one component, the sides of a slot or a tab. */
  const sides = idx.flatMap(i => idx.filter(j => j > i && picks[i].home === picks[j].home && parallel(picks[i].g, picks[j].g)).map(j => [i, j] as const));
  const ways: Partial<Record<MateType, () => Arranged | null>> = {
    slot: () => {
      for (const [a, c] of sides) { const b = kind("axis").find(i => picks[i].home !== picks[a].home); if (b !== undefined) return { type: "slot", a, b, c }; }
      return null;
    },
    width: () => {
      for (const [a, c] of sides) { const tab = sides.find(s => picks[s[0]].home !== picks[a].home); if (tab) return { type: "width", a, b: tab[0], c, d: tab[1] }; }
      const pin = ways.slot!();
      if (pin) return { ...pin, type: "width" };
      // The slot's two sides and one of the tab's: the panel asks for the last one.
      for (const [a, c] of sides) { const b = kind("plane").find(i => picks[i].home !== picks[a].home); if (b !== undefined) return { type: "width", a, b, c }; }
      return null;
    },
    hinge: () => {
      const pair = pairs.find(([i, j]) => picks[i].g.k === "axis" && picks[j].g.k === "axis");
      if (!pair) return null;
      const [a, b] = pair, c = kind("plane").find(i => picks[i].home === picks[a].home), d = kind("plane").find(i => picks[i].home === picks[b].home);
      return c === undefined || d === undefined ? { type: "hinge", a, b, ...(c ?? d) !== undefined ? { c: c ?? d } : {} } : { type: "hinge", a, b, c, d };
    },
    symmetric: () => {
      // The plane clicked last is the symmetry plane, as the panel asks for it last.
      for (const c of kind("plane").reverse()) { const p = pairs.find(([i, j]) => i !== c && j !== c && picks[i].g.k === picks[j].g.k); if (p) return { type: "symmetric", a: p[0], b: p[1], c }; }
      return null;
    },
  };
  const first: Arranged = { a: pairs[0][0], b: pairs[0][1] };
  if (n === 2) return first;
  if (want) { const got = ways[want]?.(), pair = got ? null : [2, 1].flatMap(k => pairs.filter(([i, j]) => fits(picks[i].g, picks[j].g) === k))[0]; return got ?? (pair ? { a: pair[0], b: pair[1] } : first); }
  const full = (r: Arranged | null | undefined, k: number) => (r && [r.a, r.b, r.c, r.d].filter(x => x !== undefined).length === k ? r : null);
  return (n >= 4 ? full(ways.width!(), 4) ?? full(ways.hinge!(), 4) : null) ?? full(ways.slot!(), 3) ?? full(ways.symmetric!(), 3) ?? first;
}
