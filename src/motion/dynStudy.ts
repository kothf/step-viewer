// A dynamic motion study (FRS-mechanisms DY1) as the simulator needs it: pure, so the dynamics worker can build it from
// plain data. The page gathers the job (the mates' geometry, rest places and every moving component's mass
// properties); here motors become prescribed motions, springs, forces and torques loads, and gravity a vector.
import { invert, compose } from "../asm/math";
import type { Geo } from "../asm/solver";
import type { AsmDoc, Mate, Tf } from "../asm/types";
import type { V3 } from "../model/types";
import { axisLock, frameAt } from "./evaluate";
import { G0, type DynBody, type DynContacts, type DynContactSet, type DynDrive, type DynFrame, type DynInput, type DynLoad, type DynResult } from "./dynamics";
import type { AxisDir, DynItem, DynSetup, MotionStudy } from "./types";

/** Everything a dynamic run depends on, as plain data (sent to the worker). */
export interface DynJob {
  study: MotionStudy;
  /** The assembly as the mate solver sees it (flexible sub-assemblies opened). */
  doc: AsmDoc;
  /** Mate geometry by part key and reference name, in part coordinates. */
  geo: Record<string, Record<string, Geo>>;
  /** Faces' geometry by part key (for mates that look over a part's faces). */
  faces: Record<string, Geo[]>;
  /** Every component's transform at rest. */
  rest: Record<string, Tf>;
  size: number;
  bodies: Record<string, DynBody>;
  /** Display meshes by component, in the component's own coordinates (mm), for contact sets (DY2). */
  meshes?: Record<string, { pos: ArrayLike<number>; index: ArrayLike<number> }>;
}

/**
 * Restitution and friction of common material pairs (FR-DYN-022). Friction: Serway & Jewett, Physics for Scientists
 * and Engineers, table 5.1 (dry, clean surfaces). Restitution: typical values for impacts at a few m/s (it falls as the
 * speed rises; Goldsmith, Impact, 1960): a starting point to edit, not a measured property.
 */
export const CONTACT_MATERIALS: { id: string; name: string; e: number; mus: number; muk: number }[] = [
  { id: "steel", name: "Steel on steel", e: 0.6, mus: 0.74, muk: 0.57 },
  { id: "alu", name: "Aluminium on steel", e: 0.5, mus: 0.61, muk: 0.47 },
  { id: "copper", name: "Copper on steel", e: 0.5, mus: 0.53, muk: 0.36 },
  { id: "oiled", name: "Lubricated metal", e: 0.5, mus: 0.15, muk: 0.06 },
  { id: "ptfe", name: "PTFE on PTFE", e: 0.4, mus: 0.04, muk: 0.04 },
  { id: "rubber", name: "Rubber on concrete", e: 0.3, mus: 1, muk: 0.8 },
];
export const DEFAULT_CONTACT = CONTACT_MATERIALS[0];

/** The pairs contact items make (the first item naming a pair wins): at least one side moves, and mated pairs are left out (they touch by design). */
export function contactPairs(job: DynJob): { pairs: { a: string; b: string; set: string }[]; sets: DynContactSet[] } {
  const st = setupOf(job.study), meshes = job.meshes ?? {};
  const items = st.items.filter((i): i is Extract<DynItem, { kind: "contact" }> => i.kind === "contact" && !i.off);
  if (!items.length) return { pairs: [], sets: [] };
  const live = job.doc.components.filter(c => !c.suppressed && meshes[c.id]);
  const moving = (id: string) => !!job.bodies[id];
  const mated = new Set<string>();
  const key = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  for (const m of job.doc.mates ?? []) if (!m.suppressed && m.a.comp !== m.b.comp) mated.add(key(m.a.comp, m.b.comp));
  const seen = new Set<string>(), pairs: { a: string; b: string; set: string }[] = [], sets: DynContactSet[] = [];
  for (const it of items) {
    const ids = (it.comps.length ? it.comps.filter(id => live.some(c => c.id === id)) : live.map(c => c.id));
    let used = false;
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const a = ids[i], b = ids[j], k = key(a, b);
      if (seen.has(k) || mated.has(k) || (!moving(a) && !moving(b))) continue;
      seen.add(k);
      // The moving side first: its samples are the ones that move.
      pairs.push(moving(a) ? { a, b, set: it.id } : { a: b, b: a, set: it.id });
      used = true;
    }
    if (used) sets.push({ id: it.id, e: it.e, mus: it.mus, muk: Math.min(it.muk, it.mus) });
  }
  return { pairs, sets };
}

export const AXIS_DIRS: AxisDir[] = ["+X", "-X", "+Y", "-Y", "+Z", "-Z"];
export function axisVec(d: AxisDir): V3 {
  const k = d[1] === "X" ? 0 : d[1] === "Y" ? 1 : 2, v: V3 = [0, 0, 0];
  v[k] = d[0] === "-" ? -1 : 1;
  return v;
}

/** The setup of a study (an empty one when none). */
export function setupOf(s: MotionStudy): DynSetup { return s.dyn ?? { items: [] }; }

/** Gravity of a set-up (mm/s², world), null when off. */
export function gravityOf(st: DynSetup): V3 | null {
  const g = st.gravity;
  if (g?.off) return null;
  const a = (g?.g ?? G0 / 1000) * 1000;
  const d = axisVec(g?.dir ?? "-Z");
  return [d[0] * a, d[1] * a, d[2] * a];
}

const applyTf = (t: Tf, p: V3): V3 => [t[0] * p[0] + t[1] * p[1] + t[2] * p[2] + t[3], t[4] * p[0] + t[5] * p[1] + t[6] * p[2] + t[7], t[8] * p[0] + t[9] * p[1] + t[10] * p[2] + t[11]];
const turn = (t: Tf, d: V3): V3 => [t[0] * d[0] + t[1] * d[1] + t[2] * d[2], t[4] * d[0] + t[5] * d[1] + t[6] * d[2], t[8] * d[0] + t[9] * d[1] + t[10] * d[2]];

/** The simulator's input for a job; `onFrame` is passed through. */
export function dynInput(job: DynJob, onFrame?: DynInput["onFrame"], contacts?: (pairs: ReturnType<typeof contactPairs>) => DynContacts | undefined): DynInput {
  const { study, doc, rest } = job;
  const st = setupOf(study);
  const mates = new Map((doc.mates ?? []).map(m => [m.id, m]));
  const comp = (id: string) => doc.components.find(c => c.id === id);
  const geoOf = (part: string, face: string) => job.geo[part]?.[face] ?? null;
  const axisOf = (m: Mate) => { const c = comp(m.a.comp), g = c ? geoOf(c.part, m.a.face) : null; return g && g.k === "axis" ? g : null; };

  const motors = study.tracks.filter(k => k.kind === "motor" && !k.off);
  const hasMoving = study.tracks.some(k => !k.off && (k.kind === "mate" || k.kind === "motor"));
  const extra = (t: number): Mate[] => {
    const out: Mate[] = [];
    for (const a of frameAt(study, t, mates).axis) {
      const m = mates.get(a.mate)!, g = axisOf(m), ta = rest[m.a.comp], tb = rest[m.b.comp];
      if (!g || g.k !== "axis" || !ta || !tb) continue;
      out.push(axisLock(m, g, compose(invert(ta), tb), a.motion, a.amount));
    }
    return out;
  };
  const values = (t: number) => frameAt(study, t, mates).values;

  const drives: DynDrive[] = [];
  for (const k of motors) {
    if (k.kind !== "motor") continue;
    const m = mates.get(k.mate), g = m ? axisOf(m) : null, ta = m ? rest[m.a.comp] : undefined;
    if (!m || !g || !ta) continue;
    drives.push({ id: k.id, lock: `${m.id}~motor`, comp: m.b.comp, other: m.a.comp, p: applyTf(ta, g.p), d: turn(ta, g.d), rotary: k.motion === "rotary" });
  }

  const loads: DynLoad[] = [];
  // A point on a component that is gone (or "" = the ground) is a fixed point in the world.
  const pointOf = (r: { comp: string; p: [number, number, number] }): { comp: string | null; p: V3 } => ({ comp: comp(r.comp) ? r.comp : null, p: r.p });
  for (const it of st.items) {
    if (it.off) continue;
    if (it.kind === "spring") {
      const a = pointOf(it.a), b = pointOf(it.b);
      const wa = a.comp && rest[a.comp] ? applyTf(rest[a.comp], a.p) : a.p, wb = b.comp && rest[b.comp] ? applyTf(rest[b.comp], b.p) : b.p;
      const l0 = Math.hypot(wb[0] - wa[0], wb[1] - wa[1], wb[2] - wa[2]);
      loads.push({ id: it.id, kind: "spring", a, b, k: it.k, c: it.c, free: it.free ?? l0, preload: it.preload });
    } else if (it.kind === "force") {
      if (!comp(it.at.comp)) continue;
      const f = it.f;
      loads.push({ id: it.id, kind: "force", comp: it.at.comp, p: it.at.p, dir: axisVec(it.dir), moving: !!it.moving, mag: () => f });
    } else if (it.kind === "torque") {
      if (!comp(it.comp)) continue;
      const m = it.m;
      loads.push({ id: it.id, kind: "torque", comp: it.comp, dir: axisVec(it.dir), moving: !!it.moving, mag: () => m });
    }
  }
  const cp = contactPairs(job), contact = cp.pairs.length && contacts ? contacts(cp) : undefined;
  return {
    doc, size: job.size, bodies: job.bodies, gravity: gravityOf(st), loads, drives,
    ...(contact ? { contact } : {}), stopE: st.stopE ?? 0,
    geo: geoOf, faces: part => job.faces[part] ?? [],
    ...(hasMoving ? { extra, values } : {}),
    duration: study.duration, fps: study.fps, tol: st.tol, onFrame,
  };
}

/** What a dynamic result depends on besides the assembly: the study's timing, motors, keys and set-up. */
export function dynStudyKey(s: MotionStudy) {
  return JSON.stringify([s.fps, s.duration, s.tracks.filter(k => (k.kind === "mate" || k.kind === "motor") && !k.off), s.dyn ?? null]);
}

/** A result series that can be plotted: the item it belongs to ("" for energies) and what it is, in English. */
export interface DynSeries { key: string; name: string; what: string; label: string; unit: string; values: number[] }

const mag = (v: V3) => Math.hypot(v[0], v[1], v[2]);
const ser = (key: string, name: string, what: string, unit: string, values: number[]): DynSeries => ({ key, name, what, label: name ? `${name}: ${what}` : what, unit, values });

/** The plottable series of a result: motors' torque/force and power, springs and loads, mate reactions, energies. */
export function dynSeries(frames: DynFrame[], names: { drive: (id: string) => { name: string; rotary: boolean }; load: (id: string) => { name: string; kind: DynItem["kind"] }; mate: (id: string) => string }): DynSeries[] {
  if (!frames.length) return [];
  const out: DynSeries[] = [];
  const f0 = frames[0];
  for (const id of Object.keys(f0.drive)) {
    const d = names.drive(id);
    out.push(ser(`drive:${id}:q`, d.name, d.rotary ? "motor torque" : "motor force", d.rotary ? "N·mm" : "N", frames.map(f => f.drive[id]?.q ?? 0)));
    out.push(ser(`drive:${id}:p`, d.name, "motor power", "W", frames.map(f => f.drive[id]?.p ?? 0)));
  }
  for (const id of Object.keys(f0.load)) {
    const l = names.load(id);
    out.push(ser(`load:${id}`, l.name, l.kind === "spring" ? "spring force" : l.kind === "torque" ? "torque" : "force", l.kind === "torque" ? "N·mm" : "N", frames.map(f => f.load[id]?.f ?? 0)));
    if (l.kind === "spring") out.push(ser(`len:${id}`, l.name, "spring length", "mm", frames.map(f => f.load[id]?.l ?? 0)));
  }
  for (const id of Object.keys(f0.react)) {
    if (id.endsWith("~motor")) continue;
    const n = names.mate(id);
    out.push(ser(`react:${id}:f`, n, "reaction force", "N", frames.map(f => (f.react[id] ? mag(f.react[id].f) : 0))));
    out.push(ser(`react:${id}:m`, n, "reaction moment", "N·mm", frames.map(f => (f.react[id] ? mag(f.react[id].m) : 0))));
  }
  const sets = new Set<string>();
  for (const f of frames) for (const id of Object.keys(f.contact ?? {})) sets.add(id);
  for (const id of sets) out.push(ser(`contact:${id}`, names.load(id).name, "contact force", "N", frames.map(f => f.contact?.[id] ?? 0)));
  out.push(ser("energy:ke", "", "Kinetic energy", "J", frames.map(f => f.ke)));
  out.push(ser("energy:pe", "", "Potential energy (gravity)", "J", frames.map(f => f.pe)));
  out.push(ser("energy:se", "", "Spring energy", "J", frames.map(f => f.se)));
  out.push(ser("energy:total", "", "Total energy", "J", frames.map(f => f.ke + f.pe + f.se)));
  return out;
}

/** CSV of every series (English heads, like the other motion exports), one row per frame. */
export function dynCsv(frames: DynFrame[], series: DynSeries[]): string {
  const q = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const head = ["t (s)", ...series.map(s => `${s.label} (${s.unit})`)].map(q).join(",");
  const rows = frames.map((f, i) => [f.t.toFixed(6), ...series.map(s => String(Number(s.values[i].toPrecision(8))))].join(","));
  return [head, ...rows].join("\n") + "\n";
}

/** How trustworthy a run is, for the panel: share of the mates' error in the assembly size, and the energy drift. */
export function dynAccuracy(r: Pick<DynResult, "mateErr" | "drift">, size: number) {
  return { mate: r.mateErr, matePct: (100 * r.mateErr) / Math.max(1, size), drift: r.drift, warn: (r.drift != null && r.drift > 1) || r.mateErr > 1e-3 * Math.max(1, size) };
}
