// What a script's `asm.build()` gives (FR-SC-170..172): the assembly solved the way the app solves it,
// its placements, mass properties and, when asked, its interferences. Runs on the page (or in node with
// a Modeller): every part is built once, its faces read as mate references, then the mates are solved.
import type { AsmDoc, Tf } from "../asm/types";
import type { PartDoc, V3, BodyProps } from "../model/types";
import type { PartData } from "../topology";
import type { Inertia } from "./api";
import { partRefs } from "../asm/refGeo";
import { followMateRefs } from "../asm/mateRefind";
import type { Geo } from "../asm/solver";
import { placePlanes, worldRef } from "../asm/planes";
import { solveAsm } from "../asm/solveAsm";
import { expandPatterns, flattenSubs } from "../asm/patterns";
import { applyPoint, poseAngles } from "../asm/math";
import { combine, inertiaOf, principal, rotateSym, type MassBody, type Sym } from "../tools/inertia";

/** One part built: its analysed mesh, face names and exact properties. */
export interface PartBuilt { data: PartData | null; names: string[]; props: BodyProps | null }

export interface AsmBuilder {
  part(doc: PartDoc): Promise<PartBuilt>;
  /** Overlapping pairs of the expanded, flattened assembly by component id (volume mm³). */
  interference?(flat: AsmDoc, touch: boolean): Promise<{ a: string; b: string; volume: number }[]>;
}

/** What `asm.build()` gives: mm, mm³, kg, degrees. */
export interface AsmBuildInfo {
  /** The mates hold and every part built. */
  ok: boolean;
  /** Mates the solver could not satisfy (conflict) or whose faces are gone (missing). */
  problems: { mate: string; why: "conflict" | "missing" }[];
  /** Mates (names) whose face, edge or vertex had gone and was found again on the part (`mateRefind.ts`). */
  refound: string[];
  /** Parts that failed to build, by name. */
  errors: { part: string; message: string }[];
  /** Degrees of freedom left in the whole assembly. */
  free: number;
  /** Top-level components where the solve put them. */
  components: { name: string; at: V3; rotate: V3; fixed: boolean; suppressed: boolean }[];
  /** Components counted (pattern copies and the parts inside sub-assemblies included, suppressed ones left out). */
  instances: number;
  volume: number;
  /** kg; null when some part has no material (listed in `unweighed`). */
  mass: number | null;
  /** Centre of mass (of volume when a part has no material). */
  com: V3 | null;
  box: { min: V3; max: V3 } | null;
  /** kg·mm² along the assembly axes, null without a mass. */
  inertia: Inertia | null;
  unweighed: string[];
  /** Overlapping pairs by component name, mm³ (only when asked). */
  interference?: { a: string; b: string; volume: number }[];
}

export interface AsmBuilt { info: AsmBuildInfo; tfs: Record<string, Tf>; /** The mates with every reference found again (`refound`) and where each was seen. */ mates?: AsmDoc["mates"] }

const r6 = (v: number) => +v.toPrecision(12);
const v3 = (v: V3): V3 => [r6(v[0]), r6(v[1]), r6(v[2])];
const R3 = (t: Tf) => [[t[0], t[1], t[2]], [t[4], t[5], t[6]], [t[8], t[9], t[10]]];

/** Density in g/cm³ a part's mass comes from (an overridden mass counts), else null. */
function densityOf(d: PartDoc, volume: number): number | null {
  if (d.massOverride?.mass != null) return volume > 0 ? d.massOverride.mass * 1e6 / volume : null;
  return d.material?.density ?? null;
}

export async function buildAsm(b: AsmBuilder, doc0: AsmDoc, o: { interference?: boolean; touch?: boolean } = {}): Promise<AsmBuilt> {
  const doc: AsmDoc = JSON.parse(JSON.stringify(doc0));
  const built = new Map<PartDoc, PartBuilt>();
  const errors: AsmBuildInfo["errors"] = [];
  const failed = new Set<PartDoc>();
  const partOf = async (pd: PartDoc, name: string): Promise<PartBuilt | null> => {
    if (failed.has(pd)) return null;
    let r = built.get(pd);
    if (!r) {
      try { r = await b.part(pd); }
      catch (e) { failed.add(pd); errors.push({ part: name, message: (e as Error).message || "failed" }); return null; }
      if (!r.data || !r.props) { failed.add(pd); errors.push({ part: name, message: "it has no solid body" }); return null; }
      built.set(pd, r);
    }
    return r;
  };
  // Mate references of the top level's own parts (sub-assemblies move as one and take no mates here).
  const geos = new Map<string, Map<string, Geo>>();
  const geo = (p: string, f: string) => geos.get(p)?.get(f) ?? null;
  const refound: string[] = [];
  let size = 0;
  for (const [k, e] of Object.entries(doc.parts)) {
    if (e.asm || !doc.components.some(c => c.part === k && !c.suppressed)) continue;
    const r = await partOf(e.doc, e.name);
    if (!r?.data) continue;
    const g = partRefs(r.data, r.names, p => p, v => v);
    geos.set(k, g);
    const bx = r.props?.box, own = bx ? Math.hypot(bx[1][0] - bx[0][0], bx[1][1] - bx[0][1], bx[1][2] - bx[0][2]) : 100;
    size = Math.max(size, own);
    // A face a mate named and the edit took away is found again where it was seen last, as in the app.
    const comps = new Set(doc.components.filter(c => c.part === k).map(c => c.id));
    for (const m of followMateRefs(doc, comps, g, Math.max(1, own)).found) if (!refound.includes(m)) refound.push(m);
  }
  const s = solveAsm({ doc, geo, size: size || 100 });
  for (const c of doc.components) if (s.tfs[c.id]) c.tf = s.tfs[c.id];
  const byId = new Map(doc0.mates?.map(m => [m.id, m.name]) ?? []);
  const problems: AsmBuildInfo["problems"] = [
    ...s.missing.map(id => ({ mate: byId.get(id) ?? id, why: "missing" as const })),
    ...s.bad.filter(id => !s.missing.includes(id)).map(id => ({ mate: byId.get(id) ?? id, why: "conflict" as const })),
  ];
  const placed = placePlanes(doc, geo);
  // Every instance: pattern copies added, sub-assemblies flattened.
  const ex = expandPatterns(doc, ref => worldRef(doc, geo, ref, placed));
  const flat = flattenSubs(ex.doc);
  const bodies: MassBody[] = [];
  const unweighed = new Set<string>();
  let lo: V3 | null = null, hi: V3 | null = null, instances = 0;
  for (const c of flat.components) {
    if (c.suppressed) continue;
    const e = flat.parts[c.part];
    if (!e || e.asm) continue;
    const r = await partOf(e.doc, e.name);
    instances++;
    if (!r?.props) continue;
    const p = r.props, rho = densityOf(e.doc, p.volume);
    if (rho == null) unweighed.add(e.name);
    const cov = r.data?.inertia as Sym | undefined;
    bodies.push({ volume: p.volume, area: p.area, com: applyPoint(c.tf, p.com), cov: cov ? rotateSym(cov, R3(c.tf)) : undefined, density: rho ?? 0 });
    if (p.box) for (let i = 0; i < 8; i++) {
      const q = applyPoint(c.tf, [p.box[i & 1][0], p.box[(i >> 1) & 1][1], p.box[(i >> 2) & 1][2]]);
      lo = lo ? [Math.min(lo[0], q[0]), Math.min(lo[1], q[1]), Math.min(lo[2], q[2])] : [...q];
      hi = hi ? [Math.max(hi[0], q[0]), Math.max(hi[1], q[1]), Math.max(hi[2], q[2])] : [...q];
    }
  }
  // A part with no material: the centre is the centre of volume, and there is no mass.
  const m = bodies.length ? combine(unweighed.size ? bodies.map(x => ({ ...x, density: 1 })) : bodies) : null;
  const weighed = !!m && !unweighed.size && m.mass > 0;
  let inertia: Inertia | null = null;
  if (weighed && !m!.partial) {
    const kg = m!.cov.map(v => v / 1000) as Sym, at = inertiaOf(kg), pr = principal(kg);
    inertia = { atCom: { xx: r6(at.xx), yy: r6(at.yy), zz: r6(at.zz), xy: r6(at.xy), yz: r6(at.yz), zx: r6(at.zx) }, principal: v3(pr.moments), axes: pr.axes.map(v3) as [V3, V3, V3] };
  }
  let interference: AsmBuildInfo["interference"];
  if (o.interference) {
    if (!b.interference) throw new Error("Interference cannot be checked here");
    const name = (id: string) => flat.components.find(c => c.id === id)?.name ?? id;
    interference = (await b.interference(flat, !!o.touch)).map(p => ({ a: name(p.a), b: name(p.b), volume: r6(p.volume) }));
  }
  const tfs: Record<string, Tf> = {};
  for (const c of doc.components) tfs[c.id] = c.tf;
  const info: AsmBuildInfo = {
    ok: !problems.length && !errors.length,
    problems, refound, errors, free: s.free,
    components: doc.components.map(c => ({ name: c.name, at: v3([c.tf[3], c.tf[7], c.tf[11]]), rotate: v3(poseAngles(c.tf)), fixed: !!c.fixed, suppressed: !!c.suppressed })),
    instances,
    volume: r6(m?.volume ?? 0),
    mass: weighed ? r6(m!.mass / 1000) : null,
    com: m && m.volume > 0 ? v3(m.com) : null,
    box: lo && hi ? { min: v3(lo), max: v3(hi) } : null,
    inertia,
    unweighed: [...unweighed],
    ...(interference ? { interference } : {}),
  };
  return { info, tfs, mates: doc.mates };
}
