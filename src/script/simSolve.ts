// Analysis from macros (SC12d, FR-SC-190..194): a part's studies as a macro sees them, and the solve the page
// runs for `await part.solve(study)` without the Simulation tab. One body of one material, like the tab asks;
// what a macro cannot set up there (flows, 3D printed parts, fields from other studies) is refused by name.
import type { PartDoc } from "../model/types";
import type { PartData } from "../topology";
import type { MatRef } from "../tools/materials";
import { caseStudy, DEFAULT_AMBIENT, DEFAULT_BUCKLES, DEFAULT_MODES, MAX_BUCKLES, MAX_MODES, MODAL_PASSES, THERMAL_PASSES, type Study } from "../sim/types";
import { MAX_PASSES, pointTractions, studyProblem, thermalSetup, type PassResult, type RunInput } from "../sim/run";
import { meshArea, plotTarget, refineMesh } from "../sim/plotmesh";
import { ktFactors } from "../sim/ktable";
import type { SimBody } from "../sim/run";

import type { StudyResult } from "./simTypes";
export { studyBriefs, type StudyBrief, type StudyResult } from "./simTypes";

/** Runs the passes of one solve (`more` = keep the solves before: load cases). */
export type SimRun = (input: RunInput, more: boolean) => Promise<PassResult[]>;

/** The kernel side: the last rebuilt body as the solver's triangles. */
export interface SimGeoSource { simGeo(lin: number, ang: number): Promise<{ geo: SimBody; solids: number; parts: number }> }


/** Plain words for the solver's codes; the code stays at the start so a macro can test it. */
const WORDS: Record<string, string> = {
  "E-SIM-REF": "a face it is on is no longer in the part",
  "E-SIM-EMPTY": "it has no faces",
  "E-SIM-FREE": "the supports leave the part free to move: add a support",
  "E-SIM-NOLOAD": "it has no loads",
  "E-SIM-BODIES": "the part must be one body",
  "E-SIM-MEMORY": "the next pass needs more memory than there is",
  "E-SIM-SINGULAR": "the equations cannot be solved (the part is held too little)",
  "E-SIM-DENSITY": "the material has no density",
  "E-SIM-HINGE": "a hinge must be on one round face",
  "E-SIM-ONESPIN": "only one centrifugal load per study",
  "E-SIM-ONETEMP": "only one temperature load per study",
  "E-SIM-STOPPED": "the solve was stopped",
  "E-TH-NOSINK": "the heat has no way out: add a fixed temperature, convection or radiation",
  "E-TH-NOHEAT": "it has no heat source and no second fixed temperature",
  "E-TH-VALUE": "a value is missing or out of range",
  "E-TH-NOCP": "the material has no specific heat for a warm-up",
  "E-TH-ALPHA": "the material has no thermal expansion",
  "E-TH-NOK": "the material has no thermal conductivity",
};
export function simWords(msg: string): string {
  const m = /^(E-[A-Z]+-[A-Z]+)(?::\s*(.*))?$/.exec(msg.trim());
  if (!m) return msg;
  const w = WORDS[m[1]];
  return w ? `${m[1]}: ${w}${m[2] ? ` (${m[2]})` : ""}` : msg;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v)));

/**
 * Solves one study of a part whose body `data` was just built from `doc`. Errors are plain English messages
 * starting with the solver's code (`E-SIM-FREE: …`).
 */
export async function solveStudy(doc: PartDoc, name: string, data: PartData, kernel: SimGeoSource, run: SimRun): Promise<StudyResult> {
  const st = (doc.studies ?? []).find(s => s.name === name || s.id === name);
  if (!st) throw new Error(`No study named "${name}"`);
  if (st.kind === "flow") throw new Error("Flow studies cannot be solved from a macro yet");
  const t0 = Date.now(), gone = new Set(st.suppressed ?? []);
  const used = st.loads.filter(l => !gone.has(l.id));
  if (used.some(l => l.type === "flowp")) throw new Error("A pressure from a flow study cannot be solved from a macro");
  if (used.some(l => l.type === "temperature" && l.from)) throw new Error("Temperatures from a thermal study cannot be solved from a macro: give one temperature");
  if (st.supports.some(s => !gone.has(s.id) && s.flow)) throw new Error("Convection from a flow study cannot be solved from a macro");
  if (st.print) throw new Error("3D printed parts cannot be solved from a macro yet");
  const m: MatRef | null | undefined = st.mats?.[""] ?? doc.material;
  if (!m) throw new Error("The part has no material: set part.material first");
  const thermal = st.kind === "thermal", modal = st.kind === "modal", buckling = st.kind === "buckling";
  if (thermal && !m.k) throw new Error(`The material ${m.name} has no thermal conductivity`);
  if (!thermal && (!m.E || m.nu == null)) throw new Error(`The material ${m.name} has no elastic modulus or Poisson's ratio`);
  const [a, b] = [data.bboxMin, data.bboxMax];
  const size = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
  const got = await kernel.simGeo(Math.max(0.002, size * 2e-5), thermal ? 0.2 : 0.05);
  if (got.solids !== 1) throw new Error(simWords("E-SIM-BODIES"));
  const geo = got.geo;
  const triFace = new Int32Array(data.index.length / 3), faceAt: number[] = [];
  data.faces.forEach((f, i) => triFace.fill(i, f.triStart, f.triStart + f.triCount));
  const mesh = refineMesh(data.positions, data.normals, data.index, plotTarget(meshArea(data.positions, data.index), size / 70), triFace, faceAt);
  const head = { study: st.name, kind: st.kind as StudyResult["kind"] };
  const tail = (ps: PassResult[]) => {
    const last = ps.at(-1)!;
    const e = last.errors.at(-1);
    return { passes: ps.length, converged: last.converged, errorPct: e == null ? null : e, seconds: (Date.now() - t0) / 1000 };
  };
  try {
    if (thermal) {
      const setup = thermalSetup(st, geo);
      if (setup.problems.length) throw new Error(`${setup.problems[0].code}: ${itemName(st, setup.problems[0].id)}`);
      if (!setup.sinks.length) throw new Error("E-TH-NOSINK");
      const tr = st.settings.transient;
      let transient: NonNullable<RunInput["thermal"]>["transient"];
      if (tr) {
        if (!m.density || !m.cp) throw new Error("E-TH-NOCP");
        const profiles: Record<string, NonNullable<(typeof st.loads)[number]["profile"]>> = {};
        for (const l of st.loads) if (l.profile) profiles[l.id] = l.profile;
        transient = { rc: m.density * 1e-6 * m.cp, t0: tr.t0 ?? st.settings.ambient ?? DEFAULT_AMBIENT, end: tr.end, out: tr.out, profiles };
      }
      const kt = st.kt?.[""]?.length ? ktFactors(st.kt[""], m.k!) : undefined, k3 = st.k3?.[""];
      const ps = await run({
        body: geo, problem: { fixed: [], loads: [], problems: [], supportIds: [] }, passes: clamp(st.settings.passes, 1, THERMAL_PASSES), energyTol: st.settings.energyTol,
        pos: mesh.pos, nrm: mesh.nrm, mat: { name: m.name, E: 0, nu: 0, rho: 0 },
        thermal: { k: m.k! * 1e-3, setup, ...(kt ? { kt } : {}), ...(k3 ? { k3: k3.map(v => v * 1e-3) } : {}), ...(transient ? { transient } : {}) },
      }, false);
      if (!ps.length) throw new Error("E-SIM-STOPPED");
      const last = ps.at(-1)!, w = last.transient;
      if (w) {
        const i = w.times.length - 1;
        return { ...head, ...tail(ps), maxTemp: w.max[i], minTemp: w.min[i], heatIn: w.put[i], time: w.times[i] };
      }
      return { ...head, ...tail(ps), maxTemp: last.thermal!.max, minTemp: last.thermal!.min, heatIn: last.thermal!.applied };
    }
    const mat = { name: m.name, E: (m.E ?? 0) * 1000, nu: m.nu ?? 0, rho: m.density * 1e-9, sy: m.sy ?? undefined, su: m.su ?? undefined };
    const temp = used.find(l => l.type === "temperature");
    if (temp && !modal && !m.alpha) throw new Error("E-TH-ALPHA");
    const cases = modal || buckling ? [] : st.cases ?? [];
    const runs = (cases.length ? cases : [null]).map(c => ({ c, problem: studyProblem(c ? caseStudy(st, c) : st, geo) }));
    for (const r of runs) if (r.problem.problems.length) throw new Error(`${r.problem.problems[0].code}: ${itemName(st, r.problem.problems[0].id)}`);
    const total = clamp(st.settings.passes, 1, modal ? MODAL_PASSES : MAX_PASSES);
    const done: { name: string; ps: PassResult[] }[] = [];
    for (let i = 0; i < runs.length; i++) {
      const problem = runs[i].problem;
      if (modal) problem.loads = [];
      const ps = await run({
        body: geo, problem, passes: total, energyTol: st.settings.energyTol, pos: mesh.pos, nrm: mesh.nrm, mat,
        // the drawn faces are the solver's, one for one, in a part of one solid
        ...(modal || buckling || data.faces.length !== geo.names.length ? {} : { wall: pointTractions(runs[i].c ? caseStudy(st, runs[i].c!) : st, geo.names, faceAt) }),
        ...(buckling ? { buckling: { count: clamp(st.settings.modes ?? DEFAULT_BUCKLES, 1, MAX_BUCKLES) } } : {}),
        ...(modal ? { modal: st.settings.range
          ? { count: DEFAULT_MODES, max: MAX_MODES, range: [st.settings.range.from, st.settings.range.to] as [number, number] }
          : { count: clamp(st.settings.modes ?? DEFAULT_MODES, 1, MAX_MODES) } } : {}),
        ...(temp && !modal ? { temp: { alpha: m.alpha! * 1e-6 } } : {}),
      }, i > 0);
      if (!ps.length) throw new Error("E-SIM-STOPPED");
      done.push({ name: runs[i].c?.name ?? st.name, ps });
    }
    const last = done.at(-1)!.ps.at(-1)!;
    if (modal) {
      const ms = last.modes ?? [];
      return { ...head, ...tail(done[0].ps), frequencies: ms.filter(x => !x.rigid).map(x => x.hz), rigidModes: ms.filter(x => x.rigid).length, massKg: (last.mass ?? 0) * 1000 };
    }
    if (buckling) {
      return { ...head, ...tail(done[0].ps), factors: (last.modes ?? []).map(x => x.factor ?? 0).filter(f => f > 0), reversed: last.reversed ?? null };
    }
    const sf = (vm: number) => m.sy && vm > 0 ? m.sy / vm : null;
    const each = done.map(d => { const p = d.ps.at(-1)!; return { name: d.name, maxStress: p.maxVm, maxDisplacement: p.maxU, safetyFactor: sf(p.maxVm) }; });
    const worst = each.reduce((x, y) => (y.maxStress > x.maxStress ? y : x));
    const r: [number, number, number] = [0, 0, 0];
    for (const q of done[0].ps.at(-1)!.reactions) for (let k = 0; k < 3; k++) r[k] += q.force[k];
    return { ...head, ...tail(done[0].ps), maxStress: worst.maxStress, maxDisplacement: Math.max(...each.map(x => x.maxDisplacement)), safetyFactor: worst.safetyFactor, reaction: r, ...(cases.length ? { cases: each } : {}) };
  } catch (e) {
    throw new Error(simWords(e instanceof Error ? e.message : String(e)));
  }
}

/** A study item by its name for messages (ids mean nothing to the macro's writer). */
function itemName(st: Study, id: string): string {
  return [...st.supports, ...st.loads].find(i => i.id === id)?.name ?? id;
}
