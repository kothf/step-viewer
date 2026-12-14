// Cost and process estimate (docs/FRS-ai.md AI12, FR-AI-100..103): what one part costs to make by CNC milling,
// FDM printing, resin printing and laser cutting with bending, from the part's volume, area and box, the
// material and the person's own rates. Pure: no DOM, no model calls. Money is in the person's currency,
// lengths mm, times minutes.

export type CostProcess = "cnc" | "fdm" | "sla" | "sheet";
export const COST_PROCESSES: { id: CostProcess; label: string }[] = [
  { id: "cnc", label: "CNC milling" },
  { id: "fdm", label: "FDM printing" },
  { id: "sla", label: "Resin printing" },
  { id: "sheet", label: "Laser cut and bent" },
];

/** Material categories the stock price and the milling speed go by (materials.ts `MatCat`). */
export type PriceCat = "steel" | "stainless" | "castiron" | "aluminium" | "copper" | "titanium" | "nickel" | "metal" | "plastic" | "other";

/** Stock price per kg by category: typical small-lot bar and plate prices, a starting point the person changes. */
export const STOCK_PRICE: Record<PriceCat, number> = {
  steel: 2, stainless: 6, castiron: 2, aluminium: 6, copper: 12, titanium: 40, nickel: 45, metal: 10, plastic: 8, other: 5,
};
/** Rough milling removal rate, cm³/min, by category; finishing runs at 5/3 of it in cm²/min. */
export const MILL_RATE: Record<PriceCat, number> = {
  steel: 8, stainless: 5, castiron: 10, aluminium: 30, copper: 15, titanium: 3, nickel: 2.5, metal: 10, plastic: 40, other: 10,
};

export interface Rates {
  currency: string;
  qty: number;
  /** Price of the part's material per kg (CNC stock and sheet). */
  stock: number;
  /** Machine rates per hour. */
  cncH: number; printH: number; resinH: number; laserH: number; brakeH: number;
  /** Hand work per hour (set-up, finishing, support removal). */
  labourH: number;
  /** Filament per kg and resin per litre. */
  filament: number; resin: number;
}

export const DEFAULT_RATES: Omit<Rates, "stock"> = {
  currency: "€", qty: 10, cncH: 80, printH: 3, resinH: 5, laserH: 90, brakeH: 60, labourH: 40, filament: 25, resin: 60,
};

/** Set numbers the estimate stands on (named in the breakdown). */
export const CNC = { margin: 3, setups: 2, setupMin: 30, programMin: 60, handleMin: 2 };
export const FDM = { shell: 0.9, infill: 0.2, density: 1.24, rate: 20, overhead: 1.2, batchMin: 10, postMin: 5, bed: [250, 210, 210] as const };
export const SLA = { supports: 1.2, layer: 0.05, layerS: 8, batchMin: 15, partMin: 3, bed: [145, 145, 185] as const, fill: 0.7 };
export const SHEET = { scrap: 1.15, bendS: 15, laserSetupMin: 15, brakeSetupMin: 20, pierceS: 2 };

export interface CostPart {
  /** mm³, mm², box sizes mm. */
  volume: number; area: number; box: [number, number, number];
  /** Sheet metal thickness, bends and cut-out count (inner loops), null when not sheet metal. */
  sheet: { T: number; bends: number } | null;
  /** g/cm³ and category; null = no material. */
  material: { name: string; density: number; cat: PriceCat } | null;
}

export interface CostLine { key: string; params?: Record<string, string | number>; cost: number; /** shared by the batch */ batch?: boolean }
export interface CostRow {
  id: CostProcess;
  /** Why this process is not estimated ("" = it is). English text key. */
  off: string;
  perPart: number; batch: number; minutes: number;
  lines: CostLine[];
  /** Warnings that do not stop the estimate, English keys. */
  warn: { key: string; params?: Record<string, string | number> }[];
}

const r2 = (v: number) => Math.round(v * 100) / 100;
const fmt = (v: number, d = 1) => Number(v.toFixed(d));

/** The category a material's price and milling speed go by. */
export function priceCat(cat: string | undefined): PriceCat {
  if (!cat) return "other";
  if (cat in STOCK_PRICE) return cat as PriceCat;
  return cat === "elastomer" || cat === "composite" ? "plastic" : "other";
}

function row(id: CostProcess, qty: number, lines: CostLine[], minutes: number, warn: CostRow["warn"] = []): CostRow {
  const per = lines.reduce((s, l) => s + (l.batch ? l.cost / qty : l.cost), 0);
  return { id, off: "", perPart: r2(per), batch: r2(per * qty), minutes: fmt(minutes, 2), lines: lines.map(l => ({ ...l, cost: r2(l.cost) })), warn };
}
const offRow = (id: CostProcess, off: string): CostRow => ({ id, off, perPart: 0, batch: 0, minutes: 0, lines: [], warn: [] });

/** CNC from stock: the box grown by the margin on every side, rough at the removal rate, finish the area. */
export function cncCost(p: CostPart, r: Rates): CostRow {
  if (!p.material) return offRow("cnc", "Pick a material for the part");
  const m = CNC.margin, [x, y, z] = p.box;
  const stockMm3 = (x + 2 * m) * (y + 2 * m) * (z + 2 * m);
  const kg = stockMm3 * p.material.density * 1e-6;
  const mrr = MILL_RATE[p.material.cat], removed = Math.max(0, stockMm3 - p.volume) / 1000;
  const rough = removed / mrr, finish = p.area / 100 / (mrr * 5 / 3), handle = CNC.setups * CNC.handleMin;
  const cycle = rough + finish + handle;
  const setupMin = CNC.setups * CNC.setupMin + CNC.programMin;
  return row("cnc", r.qty, [
    { key: "Stock {kg} kg at {price} per kg", params: { kg: fmt(kg, 3), price: r.stock }, cost: kg * r.stock },
    { key: "Machining {min} min (rough {rough}, finish {finish}, handling {handle})", params: { min: fmt(cycle, 1), rough: fmt(rough, 1), finish: fmt(finish, 1), handle: fmt(handle, 1) }, cost: cycle / 60 * r.cncH },
    { key: "Set-up and programming {min} min, shared by the batch", params: { min: setupMin }, cost: setupMin / 60 * r.cncH, batch: true },
  ], cycle);
}

const fits = (box: [number, number, number], bed: readonly number[]) => {
  const a = [...box].sort((u, v) => u - v), b = [...bed].sort((u, v) => u - v);
  return a.every((v, i) => v <= b[i]);
};

/** FDM: a shell of the area × wall, the rest at the infill share, printed at the rate with an overhead. */
export function fdmCost(p: CostPart, r: Rates): CostRow {
  const shell = Math.min(p.volume, p.area * FDM.shell) / 1000, cm3 = shell + (p.volume / 1000 - shell) * FDM.infill;
  const g = cm3 * FDM.density, hours = cm3 / FDM.rate * FDM.overhead;
  const warn: CostRow["warn"] = [];
  if (!fits(p.box, FDM.bed)) warn.push({ key: "Larger than a {bed} mm bed: print it in pieces", params: { bed: FDM.bed.join(" × ") } });
  if (p.material && priceCat(p.material.cat) !== "plastic") warn.push({ key: "Printed in plastic, not {name}", params: { name: p.material.name } });
  return row("fdm", r.qty, [
    { key: "Filament {g} g at {price} per kg", params: { g: fmt(g, 1), price: r.filament }, cost: g / 1000 * r.filament },
    { key: "Printing {h} h", params: { h: fmt(hours, 2) }, cost: hours * r.printH },
    { key: "Removing and cleaning {min} min", params: { min: FDM.postMin }, cost: FDM.postMin / 60 * r.labourH },
    { key: "Preparing the batch {min} min", params: { min: FDM.batchMin }, cost: FDM.batchMin / 60 * r.labourH, batch: true },
  ], hours * 60 + FDM.postMin, warn);
}

/** Resin: solid volume with supports; one build time per height shared by the parts that fit on the plate. */
export function slaCost(p: CostPart, r: Rates): CostRow {
  const ml = p.volume / 1000 * SLA.supports;
  // Laid flat: the smallest size is the height, the other two the footprint.
  const [c, a, b] = [...p.box].sort((u, v) => u - v);
  const foot = a * b, perBuild = Math.max(1, Math.min(r.qty, Math.floor(SLA.bed[0] * SLA.bed[1] * SLA.fill / Math.max(foot, 1))));
  const buildH = c / SLA.layer * SLA.layerS / 3600, builds = Math.ceil(r.qty / perBuild);
  const warn: CostRow["warn"] = [];
  if (!fits(p.box, SLA.bed)) warn.push({ key: "Larger than a {bed} mm build volume: print it in pieces", params: { bed: SLA.bed.join(" × ") } });
  if (p.material && priceCat(p.material.cat) !== "plastic") warn.push({ key: "Printed in resin, not {name}", params: { name: p.material.name } });
  return row("sla", r.qty, [
    { key: "Resin {ml} ml at {price} per litre", params: { ml: fmt(ml, 1), price: r.resin }, cost: ml / 1000 * r.resin },
    { key: "Printing {h} h per build, {n} per build", params: { h: fmt(buildH, 2), n: perBuild }, cost: buildH * builds * r.resinH, batch: true },
    { key: "Removing supports {min} min", params: { min: SLA.partMin }, cost: SLA.partMin / 60 * r.labourH },
    { key: "Washing and curing {min} min per build", params: { min: SLA.batchMin }, cost: SLA.batchMin / 60 * builds * r.labourH, batch: true },
  ], buildH * 60 / perBuild + SLA.partMin, warn);
}

/** Laser speed in mm/min for a thickness (steel-like sheet; slower when thicker). */
export const laserSpeed = (T: number) => 6000 / Math.pow(Math.max(T, 0.3), 0.85);

/** Sheet metal: flat area = V/T, cut length = edge area / T, blank with nest scrap, a press stroke per bend. */
export function sheetCost(p: CostPart, r: Rates): CostRow {
  if (!p.sheet) return offRow("sheet", "Not a sheet metal part");
  if (!p.material) return offRow("sheet", "Pick a material for the part");
  const T = p.sheet.T, flat = p.volume / T, cut = Math.max(0, (p.area - 2 * flat) / T);
  const kg = flat * T * SHEET.scrap * p.material.density * 1e-6;
  const laserMin = cut / laserSpeed(T), bendMin = p.sheet.bends * SHEET.bendS / 60;
  return row("sheet", r.qty, [
    { key: "Sheet {kg} kg at {price} per kg, nesting scrap included", params: { kg: fmt(kg, 3), price: r.stock }, cost: kg * r.stock },
    { key: "Laser cutting {mm} mm in {min} min", params: { mm: Math.round(cut), min: fmt(laserMin, 2) }, cost: laserMin / 60 * r.laserH },
    { key: "Bending {n} bends in {min} min", params: { n: p.sheet.bends, min: fmt(bendMin, 2) }, cost: bendMin / 60 * r.brakeH },
    { key: "Laser and press brake set-up {min} min, shared by the batch", params: { min: SHEET.laserSetupMin + (p.sheet.bends ? SHEET.brakeSetupMin : 0) }, cost: SHEET.laserSetupMin / 60 * r.laserH + (p.sheet.bends ? SHEET.brakeSetupMin / 60 * r.brakeH : 0), batch: true },
  ], laserMin + bendMin);
}

/** Every process for the part; the cheapest estimated one is `cheapest`. */
export function estimate(p: CostPart, r: Rates): { rows: CostRow[]; cheapest: CostProcess | null } {
  const rows = [cncCost(p, r), fdmCost(p, r), slaCost(p, r), sheetCost(p, r)];
  const on = rows.filter(x => !x.off);
  const cheapest = on.length ? on.reduce((a, b) => (b.perPart < a.perPart ? b : a)).id : null;
  return { rows, cheapest };
}

export const QTY_STEPS = [1, 10, 100, 1000];
/** Cost per part of each process at 1, 10, 100 and 1000 parts. */
export function byQuantity(p: CostPart, r: Rates): { qty: number; per: Record<CostProcess, number | null> }[] {
  return QTY_STEPS.map(qty => {
    const rows = estimate(p, { ...r, qty }).rows;
    return { qty, per: Object.fromEntries(rows.map(x => [x.id, x.off ? null : x.perPart])) as Record<CostProcess, number | null> };
  });
}

/** Rates typed by the person: a problem text key per field, "" when the value is fine. */
export function rateProblem(key: keyof Rates, text: string): string {
  if (key === "currency") return text.trim().length > 6 ? "At most 6 characters" : "";
  const v = Number(text.trim().replace(",", "."));
  if (!text.trim()) return "Type a value";
  if (!Number.isFinite(v) || v < 0) return "Type a number, 0 or more";
  if (key === "qty") return !Number.isInteger(v) || v < 1 ? "Type a whole number, 1 or more" : v > 1e6 ? "At most 1,000,000" : "";
  return v > 1e6 ? "At most 1,000,000" : "";
}

/** The estimate as CSV (English, for a spreadsheet). */
export function costCsv(rows: CostRow[], labels: Record<CostProcess, string>, r: Rates, text: (l: CostLine) => string): string {
  const q = (s: string) => /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  const out = [["Process", "Item", `Cost per part (${r.currency})`, `Batch of ${r.qty} (${r.currency})`].map(q).join(",")];
  for (const x of rows) {
    if (x.off) { out.push([labels[x.id], x.off, "", ""].map(q).join(",")); continue; }
    for (const l of x.lines) out.push([labels[x.id], text(l), (l.batch ? l.cost / r.qty : l.cost).toFixed(2), (l.batch ? l.cost : l.cost * r.qty).toFixed(2)].map(q).join(","));
    out.push([labels[x.id], "Total", x.perPart.toFixed(2), x.batch.toFixed(2)].map(q).join(","));
  }
  return out.join("\n") + "\n";
}
