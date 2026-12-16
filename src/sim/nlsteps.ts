/**
 * Load steps of a nonlinear static solve (11c-1): pure helpers for the "Over the load" section, its CSV and the
 * report (large deflection and plasticity, docs/improvements-program.md item 11).
 */
import type { NlStepResults } from "./run";

/**
 * Share of the load (0..1) at which the highest von Mises stress first reaches `sy`, interpolated between the
 * steps (from zero at no load); null when it never does or no yield strength is known.
 */
export function firstYield(S: Pick<NlStepResults, "lambda" | "maxVm">, sy: number): number | null {
  if (!(sy > 0)) return null;
  let l0 = 0, v0 = 0;
  for (let k = 0; k < S.lambda.length; k++) {
    const l1 = S.lambda[k], v1 = S.maxVm[k];
    if (v1 >= sy) return v1 > v0 ? l0 + ((l1 - l0) * (sy - v0)) / (v1 - v0) : l1;
    l0 = l1; v0 = v1;
  }
  return null;
}

/** The curve from no load: load shares and largest displacement (mm), with (0, 0) put first. */
export function loadCurve(S: Pick<NlStepResults, "lambda" | "maxU">): { load: number[]; u: number[] } {
  return { load: [0, ...S.lambda], u: [0, ...S.maxU] };
}

/** CSV of the steps (English headers, display length unit `unit` with `f` per mm). */
export function nlCsv(S: NlStepResults, unit: string, f: number): string {
  const head = ["Load, %", `Largest displacement, ${unit}`, "Highest von Mises stress, MPa", ...(S.peq ? ["Largest plastic strain, %"] : [])];
  const n = (v: number) => String(Number(v.toPrecision(6)));
  const rows = S.lambda.map((l, k) => {
    let pe = 0;
    if (S.peq) { const a = S.peq[k]; for (let i = 0; i < a.length; i++) if (a[i] > pe) pe = a[i]; }
    return [n(l * 100), n(S.maxU[k] * f), n(S.maxVm[k]), ...(S.peq ? [n(pe * 100)] : [])].join(",");
  });
  return [head.map(h => `"${h}"`).join(","), ...rows].join("\n") + "\n";
}
