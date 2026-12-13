// Check my assembly (docs/FRS-ai.md AI10, FR-AI-080..082): rules over the open assembly's components, mates and
// the mate solver's answer. Pure: the panel (asmCheckPanel.ts) shows the findings and runs their fixes.

export interface CheckComp {
  id: string;
  name: string;
  /** Key of the part this component places. */
  part: string;
  fixed: boolean;
  suppressed: boolean;
  /** 3×4 row-major transform (mm). */
  tf: number[];
}

export interface CheckMate {
  id: string;
  name: string;
  type: string;
  /** "comp|face" of a, b, then c and d when the mate has them. */
  refs: string[];
  /** The top-level components of a and b. */
  comps: [string, string];
  suppressed: boolean;
}

export interface CheckSolve {
  ok: boolean;
  bad: string[];
  missing: string[];
  /** Ways each floating component can still move (fixed = 0); absent = the solver did not reach it. */
  dof: Record<string, number>;
  free: number;
}

export interface AsmCheckFacts {
  comps: CheckComp[];
  mates: CheckMate[];
  /** The last solve, null when there are no mates to solve. */
  solved: CheckSolve | null;
}

export type FindingKind = "nofix" | "bad" | "missing" | "dup" | "fixedpair" | "stacked" | "nomates" | "free";
export interface AsmFinding {
  kind: FindingKind;
  level: "critical" | "warning";
  /** Components Show picks. */
  comps: string[];
  /** The mate the line is about (bad, missing, dup, fixedpair). */
  mate?: string;
  /** The component the line is about (nofix: the one Fix fixes; stacked: the copy Delete removes; nomates, free). */
  comp?: string;
  /** Names shown in the line: the mate or component, and the other one (dup: the first mate; stacked: the first copy). */
  name: string;
  other?: string;
  /** Ways to move (free). */
  n?: number;
}

export interface AsmSummary {
  state: "Fully defined" | "Under defined" | "Over defined";
  /** Ways the whole assembly can still move (under defined). */
  free: number;
  comps: number;
  mates: number;
}

const ORDER: FindingKind[] = ["nofix", "bad", "missing", "dup", "fixedpair", "stacked", "nomates", "free"];
/** Two copies closer than this (mm, and its share of a unit rotation) stand in the same place. */
export const SAME_PLACE = 1e-4;

/** The key of a mate's references, the same whichever way round a and b were picked. */
function refsKey(m: CheckMate) {
  const [a, b, ...rest] = m.refs;
  return `${m.type}|${[a, b].sort().join("&")}|${rest.join("&")}`;
}

function samePlace(a: number[], b: number[]) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > SAME_PLACE) return false;
  return true;
}

export function summary(f: AsmCheckFacts): AsmSummary {
  const s = f.solved, live = f.comps.filter(c => !c.suppressed), loose = live.filter(c => !c.fixed);
  const mates = f.mates.filter(m => !m.suppressed).length;
  const state = s && (!s.ok || s.missing.length) ? "Over defined" : loose.every(c => s?.dof[c.id] === 0) ? "Fully defined" : "Under defined";
  return { state, free: s ? s.free : 6 * loose.length, comps: live.length, mates };
}

/** Every finding, worst first (FR-AI-080). */
export function checkAssembly(f: AsmCheckFacts): AsmFinding[] {
  const out: AsmFinding[] = [];
  const live = f.comps.filter(c => !c.suppressed), byId = new Map(f.comps.map(c => [c.id, c]));
  const mates = f.mates.filter(m => !m.suppressed), s = f.solved;
  const mateComps = (m: CheckMate) => [...new Set(m.comps.filter(id => byId.has(id)))];

  if (live.length && !live.some(c => c.fixed)) out.push({ kind: "nofix", level: "critical", comps: [live[0].id], comp: live[0].id, name: live[0].name });

  const missing = new Set(s?.missing ?? []);
  for (const m of mates) {
    if (missing.has(m.id)) out.push({ kind: "missing", level: "critical", comps: mateComps(m), mate: m.id, name: m.name });
    else if (s?.bad.includes(m.id)) out.push({ kind: "bad", level: "critical", comps: mateComps(m), mate: m.id, name: m.name });
  }

  const seen = new Map<string, CheckMate>();
  for (const m of mates) {
    const k = refsKey(m), first = seen.get(k);
    if (first) out.push({ kind: "dup", level: "warning", comps: mateComps(m), mate: m.id, name: m.name, other: first.name });
    else seen.set(k, m);
  }

  for (const m of mates) {
    const [a, b] = m.comps, ca = byId.get(a), cb = byId.get(b);
    if (a !== b && ca?.fixed && cb?.fixed && !ca.suppressed && !cb.suppressed) out.push({ kind: "fixedpair", level: "warning", comps: [a, b], mate: m.id, name: m.name });
  }

  const placed: CheckComp[] = [];
  for (const c of live) {
    const first = placed.find(p => p.part === c.part && samePlace(p.tf, c.tf));
    if (first) out.push({ kind: "stacked", level: "warning", comps: [first.id, c.id], comp: c.id, name: c.name, other: first.name });
    else placed.push(c);
  }

  const mated = new Set(mates.flatMap(m => m.comps));
  for (const c of live) {
    if (c.fixed) continue;
    if (!mated.has(c.id)) { out.push({ kind: "nomates", level: "warning", comps: [c.id], comp: c.id, name: c.name, n: 6 }); continue; }
    const n = s?.dof[c.id];
    if (n !== undefined && n > 0) out.push({ kind: "free", level: "warning", comps: [c.id], comp: c.id, name: c.name, n });
  }

  out.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
  return out;
}

/** The middle of the overlap's triangle points (x, y, z, …), null when there are none. */
function middle(pos: number[]): [number, number, number] | null {
  const n = Math.floor(pos.length / 3);
  if (!n) return null;
  const m: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < n * 3; i++) m[i % 3] += pos[i];
  return [m[0] / n, m[1] / n, m[2] / n];
}

/** One overlapping pair from the kernel's interference check, by top-level component. */
export interface Clash { a: string; b: string; volume: number; at: [number, number, number] | null }

/** Pairs of the interference check joined by top-level component (a pattern copy or a sub-assembly child counts for its top), each pair in tree order (`order`), largest first. */
export function clashPairs(pairs: { a: string; b: string; volume: number; position: number[] }[], top: (id: string) => string, order: string[] = []): Clash[] {
  const rank = (id: string) => { const i = order.indexOf(id); return i < 0 ? order.length : i; };
  const by = new Map<string, Clash>();
  for (const p of pairs) {
    let a = top(p.a), b = top(p.b);
    if (a === b) continue;
    if (rank(b) < rank(a) || (rank(b) === rank(a) && b < a)) [a, b] = [b, a];
    const k = `${a}|${b}`, e = by.get(k);
    const at = middle(p.position);
    if (!e) by.set(k, { a, b, volume: p.volume, at });
    else { if (p.volume > e.volume && at) e.at = at; e.volume += p.volume; }
  }
  return [...by.values()].sort((x, y) => y.volume - x.volume);
}
