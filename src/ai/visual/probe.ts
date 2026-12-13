// Where a variable's handle goes (docs/FRS-ai.md 7.2, FR-AIV-002): the part is built twice, with the variable as it is
// and a little larger, and the faces are matched by name. Pure: no kernel, no view.
import type { FaceInfo, PartData } from "../../topology";
import type { GlobalVar, PartDoc } from "../../model/types";
import { refreshExprs } from "../../model/params";

type V3 = [number, number, number];

/** How a variable moves the model: one face, flat along its normal or round in its radius. */
export interface Mover {
  /** The face's persistent name. */
  face: string;
  kind: "plane" | "radius";
  /** Face travel (mm) per mm of the variable, signed along `dir` (plane: the face normal of the first build). */
  rate: number;
  /** Plane: the face's outward normal (the arrow points the way the face moves as the value grows). */
  dir?: V3;
}

export interface FaceSet { data: PartData; names: string[] }

export const UNIT_MM: Record<string, number> = { mm: 1, cm: 10, m: 1000, in: 25.4, ft: 304.8 };
const LITERAL = /^\s*([-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?)\s*(mm|cm|m|in|ft)?\s*$/i;

/** A plain length ("30", "30 mm", "1.5 in"): its value in mm and the unit it was typed in; null for expressions. */
export function literalLength(expr: string): { mm: number; unit: string; bare: boolean } | null {
  const m = LITERAL.exec(expr);
  if (!m) return null;
  const unit = (m[2] ?? "mm").toLowerCase();
  return { mm: Number(m[1]) * UNIT_MM[unit], unit, bare: !m[2] };
}

/** Rounds away binary noise: at most 6 decimals, no trailing zeros. */
export const trim = (x: number, d = 6) => String(Number(x.toFixed(d)) + 0);

/** The value back as typed text, in the unit the variable was written in. */
export function lengthText(mm: number, unit: string, bare: boolean) {
  const v = trim(mm / UNIT_MM[unit]);
  return bare ? v : `${v} ${unit}`;
}

/** The variables a handle can drive: length, a plain value. */
export function handleVars(vars: GlobalVar[]) {
  return vars.filter(v => v.kind === "length" && literalLength(v.expr));
}

/** How much larger the probe build makes a variable: 10 % of it, between 0.5 and 10 mm. */
export function probeStep(mm: number) {
  return Math.min(10, Math.max(0.5, Math.abs(mm) * 0.1));
}

/** The document with one variable set to a value in mm (in its own unit). */
export function withVar(doc: PartDoc, name: string, mm: number): PartDoc {
  const d = JSON.parse(JSON.stringify(doc)) as PartDoc;
  const v = d.vars?.find(x => x.name === name);
  const lit = v && literalLength(v.expr);
  if (v && lit) v.expr = lengthText(mm, lit.unit, lit.bare);
  refreshExprs(d, d.units?.length ?? "mm");
  return d;
}

/** Faces by name; names used twice are left out (they cannot be told apart). */
export function facesByName(s: FaceSet): Map<string, FaceInfo> {
  const out = new Map<string, FaceInfo>(), twice = new Set<string>();
  s.names.forEach((n, i) => {
    const f = s.data.faces[i];
    if (!n || !f) return;
    if (out.has(n)) twice.add(n);
    else out.set(n, f);
  });
  for (const n of twice) out.delete(n);
  return out;
}

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const round = (f: FaceInfo) => (f.surface ?? f.type) === "cylinder" || (f.surface ?? f.type) === "sphere";

/**
 * The face that moves most between two builds whose variable differs by `delta` mm. Flat faces count their travel
 * along the normal (sideways growth does not count); round faces their change of radius. A tie (within 1 %) goes to the
 * face whose area changed least (a face that moves whole, not one that grows), then to the larger face.
 */
export function findMover(a: FaceSet, b: FaceSet, delta: number): Mover | null {
  const A = facesByName(a), B = facesByName(b);
  let best: { m: Mover; d: number; grow: number; area: number } | null = null;
  for (const [name, f0] of A) {
    const f1 = B.get(name);
    if (!f1) continue;
    let m: Mover | null = null, d = 0;
    const kind0 = f0.surface ?? f0.type;
    if (kind0 === "plane" && f0.normal && f1.normal && dot(f0.normal, f1.normal) > 0.9999) {
      const t = dot(f0.normal, sub(f1.centroid, f0.centroid));
      d = Math.abs(t);
      m = { face: name, kind: "plane", rate: t / delta, dir: [...f0.normal] as V3 };
    } else if (round(f0) && round(f1) && f0.radius != null && f1.radius != null) {
      const t = f1.radius - f0.radius;
      d = Math.abs(t);
      m = { face: name, kind: "radius", rate: t / delta };
    }
    if (!m || d < Math.abs(delta) * 1e-4) continue;
    const grow = Math.abs(f1.area - f0.area) / Math.max(f0.area, 1e-9);
    const c = { m, d, grow, area: f0.area };
    if (!best || c.d > best.d * 1.01) { best = c; continue; }
    if (c.d < best.d * 0.99) continue;
    if (c.grow < best.grow - 1e-6 || (Math.abs(c.grow - best.grow) <= 1e-6 && c.area > best.area)) best = c;
  }
  return best?.m ?? null;
}

/** A failing feature that was not failing before: the first one's text, "" when none. */
export function newProblem(before: string[], now: string[]) {
  return now.find(p => !before.includes(p)) ?? "";
}

/** One build for measuring: the faces and the failing features ("Feature: message"); null when it did not come back. */
export interface Built { set: FaceSet; problems: string[] }

/** What a variable's handle drives, or why it has none. */
export interface Measured { name: string; mover: Mover | null }

/** At most this many handles: more arrows than that hide the part. */
export const MAX_HANDLES = 6;

/**
 * Measures where each variable's handle goes (FR-AIV-002): the part built as it is, then once per variable with that
 * variable larger by `probeStep` (smaller when the larger build fails). Builds run one after another (the kernel keeps
 * only the newest request).
 */
export async function measureHandles(doc: PartDoc, names: string[], build: (d: PartDoc) => Promise<Built | null>, stopped = () => false): Promise<Measured[]> {
  const base = await build(doc);
  if (!base || stopped()) return [];
  const out: Measured[] = [];
  for (const name of names.slice(0, MAX_HANDLES)) {
    const lit = literalLength(doc.vars?.find(v => v.name === name)?.expr ?? "");
    if (!lit) { out.push({ name, mover: null }); continue; }
    let mover: Mover | null = null;
    for (const sign of [1, -1]) {
      const d = sign * probeStep(lit.mm);
      if (lit.mm + d <= 0) continue;
      const b = await build(withVar(doc, name, lit.mm + d));
      if (stopped()) return out;
      if (!b || newProblem(base.problems, b.problems)) continue;
      mover = findMover(base.set, b.set, d);
      break;
    }
    out.push({ name, mover });
  }
  return out;
}

/** 1, 2 or 5 times a power of ten, the nearest at or below x. */
export function niceStep(x: number) {
  if (!(x > 0)) return 1;
  const p = 10 ** Math.floor(Math.log10(x)), f = x / p;
  return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * p;
}

/** Where a handle sits: a flat face's centre and normal, or a point on a round face's rim and the radial direction. */
export function anchorOf(f: FaceInfo, m: Mover, positions: ArrayLike<number>, index: ArrayLike<number>): { at: V3; dir: V3 } | null {
  const s = Math.sign(m.rate) || 1;
  if (m.kind === "plane") {
    const n = f.normal ?? m.dir;
    if (!n) return null;
    return { at: [...f.centroid] as V3, dir: [n[0] * s, n[1] * s, n[2] * s] };
  }
  const a = f.axis, c = f.center;
  if (!a || !c) return null;
  // The rim end that lies furthest along the axis: the hole's mouth on a plate's top face.
  let best: V3 | null = null, bd = -Infinity;
  for (let k = 3 * f.triStart; k < 3 * (f.triStart + f.triCount); k++) {
    const i = index[k], p: V3 = [positions[3 * i], positions[3 * i + 1], positions[3 * i + 2]];
    const d = (p[0] - c[0]) * a[0] + (p[1] - c[1]) * a[1] + (p[2] - c[2]) * a[2];
    if (d > bd + 1e-9) { bd = d; best = p; }
  }
  if (!best) return null;
  const foot: V3 = [c[0] + a[0] * bd, c[1] + a[1] * bd, c[2] + a[2] * bd];
  const r: V3 = [best[0] - foot[0], best[1] - foot[1], best[2] - foot[2]], l = Math.hypot(...r);
  if (l < 1e-9) return null;
  return { at: best, dir: [r[0] / l * s, r[1] / l * s, r[2] / l * s] };
}

/** The value of a drag: the start value plus the travel along the arrow over the face's rate, on steps of `step`. */
export function dragValue(v0: number, travel: number, rate: number, step: number) {
  const v = v0 + travel / Math.abs(rate || 1);
  return Math.max(step, Math.round(v / step) * step);
}
