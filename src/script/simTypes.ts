// What a macro sees of a part's studies and of a solve (SC12d). No solver code here: the sandbox imports it.
import type { PartDoc } from "../model/types";

/** What `part.studies()` lists. */
export interface StudyBrief { name: string; kind: string; supports: number; loads: number }

/** What `await part.solve(study)` gives (FR-SC-192). Values in N, mm, MPa, Hz, °C, W, kg, s. */
export interface StudyResult {
  study: string;
  kind: "static" | "modal" | "buckling" | "thermal";
  /** Passes run, whether the last one met the accuracy target, and the error estimate of the last pass, % (null = not known). */
  passes: number; converged: boolean; errorPct: number | null; seconds: number;
  /** Static: highest von Mises stress, MPa; highest displacement, mm; yield / highest stress (null without a yield strength); the supports' total force, N. */
  maxStress?: number; maxDisplacement?: number; safetyFactor?: number | null; reaction?: [number, number, number];
  /** Static with load cases: each case's own results. */
  cases?: { name: string; maxStress: number; maxDisplacement: number; safetyFactor: number | null }[];
  /** Modal: natural frequencies of the elastic modes, lowest first, Hz; how many rigid motions the supports leave; the mass, kg. */
  frequencies?: number[]; rigidModes?: number; massKg?: number;
  /** Buckling: load factors, lowest first (the loads × factor buckle the part); the lowest with the loads turned round. */
  factors?: number[]; reversed?: number | null;
  /** Thermal: highest and lowest temperature, °C; the heat put in, W. A warm-up gives them at its end, and `time` = its end, s. */
  maxTemp?: number; minTemp?: number; heatIn?: number; time?: number;
}

export function studyBriefs(doc: PartDoc): StudyBrief[] {
  return (doc.studies ?? []).map(s => ({ name: s.name, kind: s.kind, supports: s.supports.length, loads: s.loads.length }));
}
