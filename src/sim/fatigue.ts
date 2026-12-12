/**
 * Fatigue check of a static result (FR-FAT): how many load cycles the stress found by a static study can be
 * repeated before a crack starts, from an S-N curve. Pure: stresses in MPa, lives in cycles.
 *
 * The cycle is the study's loads going between their full size and `R` times it (constant amplitude), so the
 * stress at a point goes between its von Mises stress and R times that. Curves:
 *  - "steel": the estimate for steels from the tensile strength (Budynas & Nisbett, Shigley's Mechanical
 *    Engineering Design, 11th ed., sections 6-7 and 6-8): endurance limit 0.5 Sut (700 MPa above 1400 MPa),
 *    strength at 10³ cycles f·Sut, a straight line between them on log-log axes.
 *  - "ec3": a detail category of EN 1993-1-9 (welded and plain steel details): stress range Δσ_C at 2·10⁶
 *    cycles, slope 3, constant amplitude fatigue limit at 5·10⁶ cycles. No mean stress correction.
 *  - "table": the user's own rows (cycles, stress amplitude at R = −1), joined on log-log axes; below the last
 *    row's stress the life has no limit.
 */

export type FatigueLoading = "reversed" | "zero" | "ratio";
export type FatigueCurve = "steel" | "ec3" | "table";
export type FatigueMean = "goodman" | "gerber" | "none";

export interface FatigueSetup {
  on: boolean;
  loading: FatigueLoading;
  /** Lowest load over the highest, −1..<1 (loading "ratio"). */
  r?: number;
  curve: FatigueCurve;
  /** EN 1993-1-9 detail category: the stress range at 2·10⁶ cycles, MPa. */
  cat?: number;
  /** Own curve: [cycles, stress amplitude MPa] rows, cycles rising, stress falling. */
  table?: [number, number][];
  mean: FatigueMean;
  /** Stresses are multiplied by it before the curve is read: surface, size, notch, reliability, partial factor. */
  kf: number;
  /** The life asked for, cycles. */
  cycles: number;
}

export const FATIGUE_DEFAULT: FatigueSetup = { on: true, loading: "reversed", curve: "steel", mean: "goodman", kf: 1, cycles: 1e6 };
/** EN 1993-1-9, Figure 7.1: the detail categories, MPa. */
export const EC3_CATEGORIES = [160, 140, 125, 112, 100, 90, 80, 71, 63, 56, 50, 45, 40, 36];
export const DEFAULT_CATEGORY = 71;
export const MAX_TABLE_ROWS = 40;
const KPSI = 6.894757;

export function cleanFatigue(f: Partial<FatigueSetup> | null | undefined): FatigueSetup {
  const d = FATIGUE_DEFAULT, x = f ?? {};
  const loading: FatigueLoading = x.loading === "zero" || x.loading === "ratio" ? x.loading : "reversed";
  const curve: FatigueCurve = x.curve === "ec3" || x.curve === "table" ? x.curve : "steel";
  const out: FatigueSetup = {
    on: x.on !== false, loading, curve,
    mean: x.mean === "gerber" || x.mean === "none" ? x.mean : "goodman",
    kf: typeof x.kf === "number" && x.kf >= 1 && x.kf <= 100 ? x.kf : d.kf,
    cycles: typeof x.cycles === "number" && x.cycles >= 1 && x.cycles <= 1e12 ? x.cycles : d.cycles,
  };
  if (loading === "ratio") out.r = typeof x.r === "number" && x.r >= -1 && x.r < 1 ? x.r : 0.1;
  if (curve === "ec3") out.cat = typeof x.cat === "number" && x.cat > 0 && x.cat <= 1000 ? x.cat : DEFAULT_CATEGORY;
  if (curve === "table" && x.table) out.table = x.table;
  return out;
}

/** Lowest load over the highest. */
export function stressRatio(f: FatigueSetup): number {
  return f.loading === "reversed" ? -1 : f.loading === "zero" ? 0 : f.r ?? 0.1;
}

/** "1000 300; 1e6 150" or one row per line → rows, or the problem with them (an English key for `t`). */
export function parseTable(text: string): { rows: [number, number][] } | { problem: string } {
  const rows: [number, number][] = [];
  for (const line of text.split(/[\n;]+/)) {
    const cells = line.trim().split(/[\s,\t]+/).filter(Boolean);
    if (!cells.length) continue;
    if (cells.length !== 2) return { problem: "Each row needs two numbers: cycles, then stress amplitude in MPa." };
    const n = Number(cells[0]), s = Number(cells[1]);
    if (!(n > 0) || !(s > 0) || !isFinite(n) || !isFinite(s)) return { problem: "Each row needs two numbers: cycles, then stress amplitude in MPa." };
    rows.push([n, s]);
  }
  if (rows.length < 2) return { problem: "The curve needs at least two rows." };
  if (rows.length > MAX_TABLE_ROWS) return { problem: "The curve takes at most 40 rows." };
  for (let i = 1; i < rows.length; i++) if (!(rows[i][0] > rows[i - 1][0]) || !(rows[i][1] < rows[i - 1][1])) return { problem: "Cycles must rise and stress must fall from row to row." };
  return { rows };
}
export function tableText(rows: [number, number][] | undefined): string {
  return (rows ?? []).map(([n, s]) => `${+n.toPrecision(6)} ${+s.toPrecision(6)}`).join("\n");
}

export interface SnCurve {
  /** Cycles to failure at a fully reversed stress amplitude (EC3: at half the stress range); Infinity = no limit. */
  life(sa: number): number;
  /** The amplitude that gives this life (the endurance limit beyond the curve's end). */
  strength(n: number): number;
  /** Amplitude under which the life has no limit. */
  limit: number;
  /** The curve starts here: a shorter life is outside it. */
  from: number;
  /** Mean stress is corrected (not for EN 1993-1-9, whose curves are in stress range whatever the mean). */
  corrected: boolean;
}

/** Shigley's fatigue strength fraction f at 10³ cycles (11th ed., eq. 6-11), Sut in MPa. */
export function strengthFraction(su: number): number {
  const k = Math.min(200, su / KPSI);
  return k < 70 ? 0.9 : 1.06 - 2.8e-3 * k + 6.9e-6 * k * k;
}

/** The curve of a set-up; `su` = tensile strength, MPa. A string = why there is none (an English key for `t`). */
export function snCurve(f: FatigueSetup, su: number): SnCurve | string {
  if (f.curve === "steel") {
    if (!(su > 0)) return "The material gives no tensile strength: pick a detail category or type the curve.";
    const se = Math.min(0.5 * su, 700), s3 = strengthFraction(su) * su, a = (s3 * s3) / se, b = -Math.log10(s3 / se) / 3;
    return {
      limit: se, from: 1e3, corrected: true,
      life: sa => (sa <= se ? Infinity : Math.pow(sa / a, 1 / b)),
      strength: n => (n >= 1e6 ? se : a * Math.pow(Math.max(n, 1), b)),
    };
  }
  if (f.curve === "ec3") {
    const c = f.cat ?? DEFAULT_CATEGORY, d = c * Math.cbrt(2 / 5);
    return {
      limit: d / 2, from: 1e4, corrected: false,
      life: sa => (2 * sa < d ? Infinity : 2e6 * Math.pow(c / (2 * sa), 3)),
      strength: n => (n >= 5e6 ? d / 2 : (c * Math.cbrt(2e6 / Math.max(n, 1))) / 2),
    };
  }
  const rows = f.table;
  if (!rows || rows.length < 2) return "Type the curve: cycles and stress amplitude, one row per line.";
  const ln = rows.map(([n, s]) => [Math.log(n), Math.log(s)]), last = rows.length - 1;
  const seg = (x: number, at: 0 | 1) => { let i = 0; while (i < last - 1 && (at ? x < ln[i + 1][1] : x > ln[i + 1][0])) i++; return i; };
  return {
    limit: rows[last][1], from: rows[0][0], corrected: true,
    life: sa => {
      if (sa <= rows[last][1]) return Infinity;
      const y = Math.log(sa), i = seg(y, 1), [x0, y0] = ln[i], [x1, y1] = ln[i + 1];
      return Math.exp(x0 + ((y - y0) * (x1 - x0)) / (y1 - y0));
    },
    strength: n => {
      if (n >= rows[last][0]) return rows[last][1];
      const x = Math.log(Math.max(n, 1)), i = seg(x, 0), [x0, y0] = ln[i], [x1, y1] = ln[i + 1];
      return Math.exp(y0 + ((x - x0) * (y1 - y0)) / (x1 - x0));
    },
  };
}

/** The fully reversed amplitude that does the same damage as a cycle between `vm` and R·vm; Infinity = the mean alone breaks it. */
export function equivalentAmplitude(f: FatigueSetup, c: SnCurve, su: number, vm: number): number {
  const R = stressRatio(f), sa = f.kf * vm * (1 - R) / 2, sm = Math.max(0, vm * (1 + R) / 2);
  if (!c.corrected || f.mean === "none" || !(su > 0) || sm === 0) return sa;
  const q = sm / su;
  if (q >= 1) return Infinity;
  return f.mean === "gerber" ? sa / (1 - q * q) : sa / (1 - q);
}

/** Cycles a point with von Mises stress `vm` under the full loads lasts; Infinity = no limit, 0 = it breaks at once. */
export function fatigueLife(f: FatigueSetup, c: SnCurve, su: number, vm: number): number {
  const s = equivalentAmplitude(f, c, su, vm);
  return s === Infinity ? 0 : c.life(s);
}

/** How many times the loads could grow and the point still last the life asked for. */
export function fatigueFactor(f: FatigueSetup, c: SnCurve, su: number, vm: number): number {
  if (!(vm > 0)) return Infinity;
  const R = stressRatio(f), S = c.strength(f.cycles), va = f.kf * vm * (1 - R) / 2, vn = Math.max(0, vm * (1 + R) / 2);
  if (!c.corrected || f.mean === "none" || !(su > 0) || vn === 0) return S / va;
  const q = vn / su;
  if (f.mean === "gerber") return (-va + Math.sqrt(va * va + 4 * S * S * q * q)) / (2 * S * q * q);
  return S / (va + S * q);
}

/** Cycles in plain figures: "289,000", "2.1 million". */
export function lifeFigure(n: number): string {
  if (n >= 1e9) return `${+(n / 1e9).toPrecision(3)}e9`;
  const r = +n.toPrecision(3);
  return Math.round(r).toLocaleString("en-US");
}
