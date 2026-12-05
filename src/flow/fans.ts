// Fan library: axial fans with their published ratings, for the Toolbox (a part with the right frame,
// bore, hub and mounting holes) and for flow studies (a fan on an opening: highest pressure, free flow
// and a P-Q curve). Pure: no DOM.
//
// Sources: Noctua's own product information sheets (cdn.noctua.at, "…_infosheet_en_web.pdf", read
// 2026-12-05); Sunon, Delta and Arctic from distributor listings of the maker's data (DigiKey, Arrow,
// Future Electronics, TechPowerUp's spec table for Arctic). Makers publish the P-Q curve only as a
// picture, so `fanCurve` is a typical axial fan shape through the two published end points (highest
// static pressure at no flow, free flow at no pressure). A value nobody confirmed is null, never a guess.

export interface FanModel {
  /** Toolbox size key and part name: "Noctua NF-A12x25 PWM". */
  id: string;
  maker: string;
  model: string;
  /** Square frame side and thickness, mm. */
  size: number;
  thick: number;
  /** Rated voltage, V. */
  volt: number;
  /** Highest speed, rpm (null = not published where we read it). */
  rpm: number | null;
  /** Free flow, m³/h. */
  flow: number;
  /** Highest static pressure, Pa. */
  pressure: number;
  /** Highest noise, dB(A) (null = not published as dB(A)). */
  noise: number | null;
  /** Highest input power, W. */
  power: number;
  /** Where the numbers come from. */
  source: string;
}

const MMH2O = 9.80665, INH2O = 249.089, CFM = 1.699011;
const noctua = (model: string, size: number, thick: number, volt: number, rpm: number, flow: number, mm: number, noise: number, power: number): FanModel =>
  ({ id: `Noctua ${model}`, maker: "Noctua", model, size, thick, volt, rpm, flow, pressure: +(mm * MMH2O).toFixed(2), noise, power, source: "Noctua product information sheet" });
const listed = (maker: string, model: string, size: number, thick: number, volt: number, rpm: number | null, cfm: number, inH2O: number, noise: number | null, power: number, source: string): FanModel =>
  ({ id: `${maker} ${model}`, maker, model, size, thick, volt, rpm, flow: +(cfm * CFM).toFixed(2), pressure: +(inH2O * INH2O).toFixed(2), noise, power, source });

/** Every fan, smallest frame first. */
export const FANS: FanModel[] = [
  listed("Sunon", "MF20080V1-1000U-A99", 20, 8, 5, 15000, 1.6, 0.24, 23, 0.45, "Sunon data via DigiKey and element14"),
  listed("Sunon", "MF25060V2-1000U-A99", 25, 6, 5, null, 2.2, 0.16, 18, 0.38, "Sunon data via DigiKey"),
  listed("Sunon", "MF30100V2-1000U-A99", 30, 10, 5, 9500, 4.7, 0.17, 21, 0.4, "Sunon data via DigiKey"),
  listed("Sunon", "MF40100V2-1000U-A99", 40, 10, 5, 5800, 7, 0.12, 20.6, 0.47, "Sunon data via Future Electronics"),
  listed("Delta", "AFB0412HHA-A", 40, 10, 12, 7000, 8.15, 0.19, 31.5, 0.6, "Delta data via Arrow"),
  noctua("NF-A4x10 FLX", 40, 10, 12, 4500, 8.2, 1.78, 17.9, 0.6),
  noctua("NF-A4x10 PWM", 40, 10, 12, 5000, 8.9, 1.95, 19.6, 0.48),
  noctua("NF-A4x10 5V PWM", 40, 10, 5, 5000, 8.9, 1.95, 19.6, 0.35),
  noctua("NF-A6x15 PWM", 60, 15, 12, 3500, 23.4, 2.43, 19.8, 1.02),
  noctua("NF-A6x25 PWM", 60, 25, 12, 3000, 29.2, 2.18, 19.3, 0.96),
  noctua("NF-A8 PWM", 80, 25, 12, 2200, 55.5, 2.37, 17.7, 0.96),
  noctua("NF-A8 ULN", 80, 25, 12, 1400, 34.8, 1.05, 10.4, 0.6),
  noctua("NF-A9x14 PWM", 92, 14, 12, 2200, 50.5, 1.64, 19.9, 1.32),
  noctua("NF-A9 PWM", 92, 25, 12, 2000, 78.9, 2.28, 22.8, 1.2),
  noctua("NF-A12x15 PWM", 120, 15, 12, 1850, 94.2, 1.53, 23.9, 1.56),
  noctua("NF-A12x25 PWM", 120, 25, 12, 2000, 102.1, 2.34, 22.6, 1.68),
  noctua("NF-A12x25 G2 PWM", 120, 25, 12, 1800, 107.3, 3.14, 22.5, 1.8),
  noctua("NF-F12 PWM", 120, 25, 12, 1500, 93.4, 2.61, 22.4, 0.6),
  noctua("NF-S12A PWM", 120, 25, 12, 1200, 107.5, 1.19, 17.8, 1.44),
  noctua("NF-P12 redux-1700 PWM", 120, 25, 12, 1700, 120.2, 2.83, 25.1, 1.08),
  { id: "Arctic P12 PWM PST", maker: "Arctic", model: "P12 PWM PST", size: 120, thick: 25, volt: 12, rpm: 1800, flow: 95.7, pressure: +(2.2 * MMH2O).toFixed(2), noise: null, power: 1.2, source: "Arctic data via TechPowerUp (noise given as 0.3 sone)" },
  noctua("NF-A14x25 G2 PWM", 140, 25, 12, 1500, 155.6, 2.56, 24.8, 2.28),
];

/** The frame sizes in the library, smallest first. */
export const FAN_SIZES = [...new Set(FANS.map(f => f.size))].sort((a, b) => a - b);
export const fanById = (id: string | undefined) => FANS.find(f => f.id === id);

/**
 * Frame geometry by side: mounting hole pitch and Ø, the bore the blades turn in, the hub Ø (mm). Hole
 * pitches are the usual ones for each frame (40 mm fans 32, 120 mm 105, …); bore and hub are rounded
 * from the frames, enough for the outline and the free area, not the blades.
 */
export function fanFrame(size: number): { pitch: number; hole: number; bore: number; hub: number } {
  const PITCH: Record<number, number> = { 20: 16, 25: 20, 30: 24, 40: 32, 60: 50, 80: 71.5, 92: 82.5, 120: 105, 140: 124.5 };
  const pitch = PITCH[size] ?? +(size * 0.82).toFixed(1);
  const hole = size <= 25 ? 2.4 : size <= 30 ? 2.9 : size <= 40 ? 3.4 : 4.4;
  const bore = +(size - 2 * Math.max(1, 0.03 * size)).toFixed(1);
  const hub = +(size * 0.36).toFixed(1);
  return { pitch, hole, bore, hub };
}

/** Share of the highest pressure left at each tenth of the free flow: a typical axial fan curve (falling steadily; the stall dip left out). */
const SHAPE = [1, 0.86, 0.72, 0.6, 0.5, 0.43, 0.36, 0.28, 0.19, 0.1, 0];

/** The fan's P-Q curve as [m³/s, Pa] rows from no flow to free flow. */
export function fanCurve(f: Pick<FanModel, "flow" | "pressure">): [number, number][] {
  const q = f.flow / 3600;
  return SHAPE.map((p, i) => [+(q * i / 10).toPrecision(6), +(f.pressure * p).toFixed(3)]);
}

/** One line of ratings, for cards and the opening panel (numbers only, units fixed: m³/h, Pa, rpm, dB(A), W). */
export function fanRatings(f: FanModel) {
  return { flow: +f.flow.toFixed(1), pressure: +f.pressure.toFixed(1), rpm: f.rpm, noise: f.noise, power: f.power, volt: f.volt };
}
