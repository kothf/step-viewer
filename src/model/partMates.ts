// Insert part with mates: where an inserted part's body stands in the part it was put into. The mates are the
// assembly's own (src/asm/solver.ts) between the inserted body (a) and what the part already has (b); they are solved
// from the stored placement on every rebuild, so the body follows the faces it is mated to.
import { alignField, mateDefaults, placeGeo, solve, typesFor, type Geo } from "../asm/solver";
import { applyPoint, compose, IDENTITY, invert, rotation, translation } from "../asm/math";
import type { AsmDoc, Mate, Tf } from "../asm/types";
import type { RefGeo } from "../refPlane";
import type { Num, PartMate, PartMateRef, PartMateType, PlacedPart, V3 } from "./types";

export const PART_MATES: PartMateType[] = ["coincident", "parallel", "perpendicular", "tangent", "concentric", "distance", "angle"];

/** A mate whose two references were found, in the coordinates each belongs to (a: the inserted part's own). */
export interface PlacedMate { m: PartMate; ga: Geo; gb: Geo }

/** A reference's geometry as the solver takes it (a vertex has no radius). */
export const mateGeo = (g: RefGeo): Geo => (g.k === "point" ? { ...g, r: 0 } : g);

const HERE = "part", IN = "inserted";

const asMate = (m: PartMate): Mate => ({
  id: m.id, name: m.id, type: m.type, a: { comp: IN, face: `${m.id}:a` }, b: { comp: HERE, face: `${m.id}:b` },
  ...(m.align ? { align: m.align } : {}), ...(m.way ? { way: m.way } : {}), ...(m.flip ? { flip: true } : {}),
  ...(m.about ? { about: m.about } : {}), ...(m.type === "distance" || m.type === "angle" ? { value: m.value?.v ?? 0 } : {}),
});

/** The inserted part's place once every mate holds; `tf` as given, with the ones in the way, when they cannot. */
export function placeByMates(mates: PlacedMate[], tf: Tf, box: { centre: V3; size: number }): Pick<PlacedPart, "tf" | "bad" | "free" | "slide"> {
  if (!mates.length) return { tf, bad: [], free: 6, slide: [true, true, true] };
  const geo = new Map<string, Geo>();
  for (const { m, ga, gb } of mates) { geo.set(`${m.id}:a`, ga); geo.set(`${m.id}:b`, gb); }
  const doc = {
    components: [{ id: HERE, name: HERE, part: HERE, tf: IDENTITY, fixed: true }, { id: IN, name: IN, part: IN, tf }],
    mates: mates.map(x => asMate(x.m)), parts: {},
  } as unknown as AsmDoc;
  const run = (from: Tf) => solve({ doc, geo: (_, face) => geo.get(face) ?? null, centre: p => (p === IN ? box.centre : [0, 0, 0]), size: box.size, start: { [IN]: from } });
  // A mate that asks the body to turn right over starts from half a turn about a square axis: from where it stands the
  // solver sees no slope and would leave on a chance axis, which sets the body askew.
  const over = turnedOver(mates, tf, box.centre), tries = over ? [over, tf] : [tf];
  let r = run(tries[0]);
  if (!r.ok && tries[1]) r = run(tries[1]);
  if (!r.ok) return { tf, bad: [...r.bad, ...r.missing], free: 0, slide: [false, false, false] };
  // Along which axes a push still moves it: a small step off, solved back.
  const to = r.tfs[IN] ?? tf, free = r.dof[IN] ?? 0, step = box.size * 1e-3;
  const slide = [3, 7, 11].map(k => {
    if (!free) return false;
    const from = [...to];
    from[k] += step;
    const q = run(from);
    return q.ok && Math.abs((q.tfs[IN] ?? from)[k] - to[k]) > step * 0.05;
  }) as [boolean, boolean, boolean];
  return { tf: to, bad: [], free, slide };
}

function turnedOver(mates: PlacedMate[], tf: Tf, centre: V3): Tf | null {
  for (const { m, ga, gb } of mates) {
    const a = placeGeo(ga, tf), k = m.type === "tangent" ? null : alignField(m.type, a, gb), way = k && m[k];
    if (!way) continue;
    const da = dirOf(a), db = dirOf(gb);
    if ((da[0] * db[0] + da[1] * db[1] + da[2] * db[2]) * (way === "aligned" ? 1 : -1) > -0.999) continue;
    const i = [0, 1, 2].reduce((x, y) => (Math.abs(da[y]) < Math.abs(da[x]) - 1e-9 ? y : x), 0);
    const u: V3 = [0, 0, 0];
    u[i] = 1;
    const l = Math.sqrt(1 - da[i] * da[i]);
    return compose(rotation(applyPoint(tf, centre), [0, 1, 2].map(j => (u[j] - da[j] * da[i]) / l) as V3, Math.PI), tf);
  }
  return null;
}

/** The types two references take (standard mates only), the likely one first. */
export const partMateTypes = (ga: Geo, gb: Geo): PartMateType[] => typesFor(ga, gb).filter((k): k is PartMateType => (PART_MATES as string[]).includes(k));

/** The ways round a mate has: which field keeps it, or null when it has none. `ga` as it is placed. */
export const partMateSide = (type: PartMateType, ga: Geo, gb: Geo) => alignField(type, ga, gb);

/** A mate of this type for two references as they lie now (`ga` as it is placed; `tf` = that place). */
export function newPartMate(id: string, type: PartMateType, ga: Geo, gb: Geo, tf: Tf, a: PartMateRef, b: PartMateRef): PartMate {
  const d = mateDefaults(type, ga, gb), m: PartMate = { id, type, a, b };
  if (type === "distance" || type === "angle") m.value = { v: Math.round((d.value ?? 0) * 1e6) / 1e6 } satisfies Num;
  // From nothing, a distance grows towards the side the other face looks to.
  if (type === "distance" && Math.abs(d.value ?? 0) < 1e-6 ? d.align === "aligned" : d.flip) m.flip = true;
  // Two flat faces keep the way they lie now; axes take either way round until someone flips them.
  if (d.align) m.align = d.align;
  if (type === "angle") {
    const da = dirOf(ga), db = dirOf(gb), c: V3 = [da[1] * db[2] - da[2] * db[1], da[2] * db[0] - da[0] * db[2], da[0] * db[1] - da[1] * db[0]];
    let l = Math.hypot(...c), w = c;
    if (l < 1e-6) { w = Math.abs(da[0]) < 0.9 ? [0, -da[2], da[1]] : [da[2], 0, -da[0]]; l = Math.hypot(...w); }
    m.about = turned(invert(tf), [w[0] / l, w[1] / l, w[2] / l]);
  }
  return m;
}

const dirOf = (g: Geo): V3 => (g.k === "plane" ? g.n : g.k === "axis" ? g.d : [0, 0, 1]);
const turned = (t: Tf, d: V3): V3 => { const o = applyPoint(t, [0, 0, 0]), p = applyPoint(t, d); return [p[0] - o[0], p[1] - o[1], p[2] - o[2]]; };

/** A reference seen from the inserted part's own coordinates: what was picked on it as placed. */
export const refInto = (r: PartMateRef, tf: Tf) => refMoved(r, invert(tf));
/** The same the other way: where a reference of the inserted part lies now that it stands at `back`. */
export function refMoved(r: PartMateRef, back: Tf): PartMateRef {
  const out = structuredClone(r);
  const face = (f?: { hint?: V3; g?: unknown }) => { if (!f) return; if (f.hint) f.hint = applyPoint(back, f.hint); delete f.g; };
  if (out.plane && "face" in out.plane) face(out.plane.face);
  if (out.line) { face(out.line.face); face(out.line.edge); }
  if (out.point && "edge" in out.point) { face(out.point.edge); out.point.at = applyPoint(back, out.point.at); }
  return out;
}

/** A place beside the part for a body that would start inside it, so its faces can be picked: to the right, on X. */
export function besideTf(mine: [V3, V3], there: [V3, V3] | null): Tf | null {
  if (!there || [0, 1, 2].some(i => mine[0][i] >= there[1][i] || mine[1][i] <= there[0][i])) return null;
  const gap = 0.15 * Math.max(...[0, 1, 2].map(i => Math.max(there[1][i] - there[0][i], mine[1][i] - mine[0][i])));
  return translation([there[1][0] - mine[0][0] + gap, 0, 0]);
}

/** Whether a stored placement is the part's own origin. */
export const atOrigin = (tf: number[] | undefined) => !tf || tf.every((v, i) => Math.abs(v - IDENTITY[i]) < 1e-12);
