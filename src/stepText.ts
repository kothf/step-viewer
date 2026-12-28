// The number in a field and its next step (numStep.ts): pure, so the unit tests need no page.

/** A field's text as a number to step: what stands before and after it stays. */
export interface StepText { num: number; places: number; comma: boolean; tail: string; unit: string }

/** Reads "12.5", "−3,2 mm", "30°" or "25 %"; null for an empty field, an expression or words. */
export function readStep(text: string): StepText | null {
  const m = /^\s*([-+−]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[-+]?\d+)?)(\s*([a-zµ°%Ω/²³·^\d]*))\s*$/i.exec(text);
  if (!m) return null;
  const num = Number(m[1].replace("−", "-").replace(",", "."));
  if (!Number.isFinite(num) || /^\d/.test(m[3])) return null;
  return { num, places: /[.,](\d*)/.exec(m[1])?.[1].length ?? 0, comma: m[1].includes(","), tail: m[2], unit: m[3] };
}

/** Step of a value with no step of its own: a tenth of its size, as 1, 10, 0.1… (120 → 10, 7 → 1, 0.35 → 0.1, 0 → 1). */
export function valueStep(v: number): number {
  const a = Math.abs(v);
  return a < 1e-12 ? 1 : a >= 1 && a <= 10 ? 1 : 10 ** (Math.floor(Math.log10(a) + 1e-9) - (a > 10 ? 1 : 0));
}

/** The next value: `n` steps on, held to the limits, without the noise of adding decimals. */
export function stepped(v: number, step: number, n: number, min = -Infinity, max = Infinity): number {
  const next = Math.min(max, Math.max(min, v + n * step));
  return Number(next.toFixed(Math.min(12, Math.max(0, -Math.floor(Math.log10(step) + 1e-9)) + 6)));
}

/** A number as the field had it: a decimal comma stays one, and the unit typed behind it stays. */
export const writeStep = (v: number, was: StepText) => { const s = String(Object.is(v, -0) ? 0 : v); return (was.comma ? s.replace(".", ",") : s) + was.tail; };
