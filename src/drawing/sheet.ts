// Sheet formats (FR-DRW-001/002/003): sizes, the frame with zone marks
// (ISO 5457), and the title block (ISO 7200 or ANSI Y14.1 style) with its fields.
import { propKey } from "./modelProps";
import { rect, type Prim } from "./prims";
import { textWidth } from "./textWidth";
import type { DrawingProps, Sheet, SheetSize, TitleFormat } from "./types";

/** Landscape sizes in mm. */
export const SIZES: Record<Exclude<SheetSize, "custom">, [number, number]> = {
  A4: [297, 210], A3: [420, 297], A2: [594, 420], A1: [841, 594], A0: [1189, 841],
  "ANSI A": [279.4, 215.9], "ANSI B": [431.8, 279.4], "ANSI C": [558.8, 431.8], "ANSI D": [863.6, 558.8], "ANSI E": [1117.6, 863.6],
};

export function sheetSize(s: Sheet): [number, number] {
  const [w, h] = s.size === "custom" ? [Math.max(50, s.w ?? 297), Math.max(50, s.h ?? 210)] : SIZES[s.size];
  return s.portrait ? [Math.min(w, h), Math.max(w, h)] : [Math.max(w, h), Math.min(w, h)];
}

/** The drawing frame: [x0, y0, x1, y1]. ISO keeps a 20 mm filing margin on the left. */
export function frameOf(s: Sheet): [number, number, number, number] {
  const [W, H] = sheetSize(s);
  return s.format === "iso" ? [20, 10, W - 10, H - 10] : s.format === "gost" ? [20, 5, W - 5, H - 5] : [10, 10, W - 10, H - 10];
}

/** Title block size: ISO/ANSI 180 × 40, GOST 2.104 form 1 185 × 55. */
export function tbSize(s: Sheet): [number, number] { return s.format === "gost" ? [185, 55] : s.tb ? [s.tb.w, s.tb.h] : [TB_W, TB_H]; }

export const TB_W = 180;
export const TB_H = 40;

/** Title block cells: position in the block (mm from its bottom-left), the field and its label. */
interface Cell { x: number; y: number; w: number; h: number; key: FieldKey; label: string; ansi: string; big?: boolean }
export type Fields = Required<DrawingProps> & { scale: string; sheet: string; size: string; units: string;
  /** The model's properties by normalised name (drawing/modelProps.ts), for cells keyed to a property and links. */
  model?: Record<string, string> };
/** A field a title block cell shows by key. */
export type FieldKey = Exclude<keyof Fields, "model">;
const CELLS: Cell[] = [
  { x: 0, y: 24, w: 100, h: 16, key: "company", label: "Company", ansi: "COMPANY", big: true },
  { x: 100, y: 24, w: 80, h: 16, key: "title", label: "Title", ansi: "TITLE", big: true },
  { x: 0, y: 16, w: 50, h: 8, key: "author", label: "Created by", ansi: "DRAWN" },
  { x: 50, y: 16, w: 50, h: 8, key: "material", label: "Material", ansi: "MATERIAL" },
  { x: 0, y: 8, w: 50, h: 8, key: "checked", label: "Checked by", ansi: "CHECKED" },
  { x: 50, y: 8, w: 25, h: 8, key: "mass", label: "Mass", ansi: "WEIGHT" },
  { x: 75, y: 8, w: 25, h: 8, key: "scale", label: "Scale", ansi: "SCALE" },
  { x: 0, y: 0, w: 50, h: 8, key: "approved", label: "Approved by", ansi: "APPROVED" },
  { x: 50, y: 0, w: 50, h: 8, key: "date", label: "Date", ansi: "DATE" },
  { x: 100, y: 16, w: 50, h: 8, key: "number", label: "Drawing number", ansi: "DWG NO" },
  { x: 150, y: 16, w: 12, h: 8, key: "revision", label: "Rev", ansi: "REV" },
  { x: 162, y: 16, w: 18, h: 8, key: "sheet", label: "Sheet", ansi: "SHEET" },
  { x: 100, y: 8, w: 20, h: 8, key: "size", label: "Size", ansi: "SIZE" },
  { x: 100, y: 0, w: 20, h: 8, key: "units", label: "Units", ansi: "UNITS" },
];
/**
 * GOST 2.104 form 1 (185 × 55): change rows and signatures on the left (columns 7/10/23/15/10),
 * designation, name, letter/mass/scale, sheet/sheets, material and company on the right.
 * Value cells carry the field; label-only cells have no key.
 */
interface GCell { x: number; y: number; w: number; h: number; key?: FieldKey; label?: string; big?: boolean; thick?: boolean; /** One character of the value (the letter cells). */ ch?: number }
const GOST: GCell[] = (() => {
  const cols = [0, 7, 17, 40, 55, 65], out: GCell[] = [];
  // Rows of 5 mm on the left: 4 change rows, the header row, then 6 signature rows.
  for (let r = 0; r < 11; r++) {
    // Signature rows join the first two columns.
    const cs = r < 5 ? cols : [0, 17, 40, 55, 65];
    for (let c = 0; c + 1 < cs.length; c++) out.push({ x: cs[c], y: 50 - r * 5, w: cs[c + 1] - cs[c], h: 5 });
  }
  const head = ["Chg.", "Sheet", "Doc. No.", "Sign.", "Date"];
  head.forEach((l, c) => { out.push({ x: cols[c], y: 30, w: cols[c + 1] - cols[c], h: 5, label: l }); });
  const roles: [string, FieldKey | undefined][] = [["Developed", "author"], ["Checked", "checked"], ["T. control", "tcontrol"], ["", undefined], ["N. control", "ncontrol"], ["Appr.", "approved"]];
  roles.forEach(([l, k], i) => {
    const y = 25 - i * 5;
    if (l) out.push({ x: 0, y, w: 17, h: 5, label: l });
    if (k) out.push({ x: 17, y, w: 23, h: 5, key: k });
  });
  out.push({ x: 55, y: 25, w: 10, h: 5, key: "date" });
  out.push(
    { x: 65, y: 40, w: 120, h: 15, key: "number", big: true, thick: true },
    { x: 65, y: 15, w: 70, h: 25, key: "title", big: true, thick: true },
    { x: 135, y: 35, w: 15, h: 5, label: "Lit." }, { x: 150, y: 35, w: 17, h: 5, label: "Mass" }, { x: 167, y: 35, w: 18, h: 5, label: "Scale" },
    { x: 135, y: 20, w: 5, h: 15, key: "litera", ch: 0 }, { x: 140, y: 20, w: 5, h: 15, key: "litera", ch: 1 }, { x: 145, y: 20, w: 5, h: 15, key: "litera", ch: 2 },
    { x: 150, y: 20, w: 17, h: 15, key: "mass" }, { x: 167, y: 20, w: 18, h: 15, key: "scale" },
    { x: 135, y: 15, w: 20, h: 5, key: "sheet", label: "Sheet" }, { x: 155, y: 15, w: 30, h: 5, key: "size", label: "No. of sheets" },
    { x: 65, y: 0, w: 70, h: 15, key: "material", big: true, thick: true },
    { x: 135, y: 0, w: 50, h: 15, key: "company", big: true, thick: true },
  );
  return out;
})();

/** The ISO title block as a user format (FR-DRW-004): where a new one starts. */
export function isoFormat(): TitleFormat {
  return { id: "", name: "ISO 7200", w: TB_W, h: TB_H, cells: [...CELLS.map(c => ({ x: c.x, y: c.y, w: c.w, h: c.h, key: c.key, label: c.label, ...(c.big ? { big: true } : {}) })), { x: 120, y: 0, w: 60, h: 16, key: "projection" as const }] };
}

/** Fields a user can type (the others come from the sheet). */
export const EDITABLE: (keyof DrawingProps)[] = ["title", "number", "revision", "material", "mass", "company", "author", "checked", "approved", "date"];
export const FIELD_LABEL: Record<keyof DrawingProps, string> = {
  title: "Title", number: "Drawing number", revision: "Rev", material: "Material", mass: "Mass", company: "Company",
  author: "Created by", checked: "Checked by", approved: "Approved by", date: "Date",
  tcontrol: "Technical control", ncontrol: "Standards control", litera: "Drawing letter",
};
/** Fields only the GOST title block has. */
export const GOST_EDITABLE: (keyof DrawingProps)[] = ["tcontrol", "ncontrol", "litera"];
/** The fields a sheet's title block lets the user type. */
export const editableOf = (s: Sheet): (keyof DrawingProps)[] => s.format === "gost" ? [...EDITABLE, ...GOST_EDITABLE] : EDITABLE;

/** Bottom-left corner of the title block (it sits in the frame's bottom-right corner). */
export function titleBlockAt(s: Sheet): [number, number] {
  const f = frameOf(s);
  return [f[2] - tbSize(s)[0], f[1]];
}

/** Which title block field is under a sheet point, if any. */
export function fieldAt(s: Sheet, x: number, y: number): keyof DrawingProps | null {
  const [bx, by] = titleBlockAt(s);
  if (s.format === "gost") {
    for (const c of GOST) if (c.key && x >= bx + c.x && x <= bx + c.x + c.w && y >= by + c.y && y <= by + c.y + c.h) return (editableOf(s) as string[]).includes(c.key) ? c.key as keyof DrawingProps : null;
    return null;
  }
  for (const c of s.tb?.cells ?? CELLS) if (c.key && x >= bx + c.x && x <= bx + c.x + c.w && y >= by + c.y && y <= by + c.y + c.h) return (EDITABLE as string[]).includes(c.key) ? c.key as keyof DrawingProps : null;
  return null;
}

/** Fits text into a cell width: Helvetica-like glyphs are ~0.55 of the height wide. */
/** A cell value centred at (x, yc): one line when it fits at a fair size, else broken at a space into two lines in `room` mm of height (FR-DRW-004). */
export function cellText(v: string, x: number, yc: number, hMax: number, w: number, room: number, bold: boolean): Prim[] {
  const one = fitH(v, hMax, w, bold);
  const words = v.split(" ");
  if (one < 0.7 * hMax && words.length > 1) {
    let best: [string, string] | null = null, bw = Infinity;
    for (let i = 1; i < words.length; i++) { const a = words.slice(0, i).join(" "), b = words.slice(i).join(" "), m = Math.max(textWidth(a, 1, bold), textWidth(b, 1, bold)); if (m < bw) { bw = m; best = [a, b]; } }
    const h2 = Math.min(hMax, w / Math.max(0.5, bw), room / 2.6);
    if (best && h2 > one * 1.15) {
      const gap = h2 * 0.6;
      return best.map((s, i) => ({ t: "t" as const, x, y: yc + (i === 0 ? gap / 2 : -gap / 2 - h2), s, h: h2, al: "c" as const, layer: "TEXT", bold }));
    }
  }
  return [{ t: "t", x, y: yc - one / 2, s: v, h: one, al: "c", layer: "TEXT", bold }];
}

/** The text height that fits `s` into `w` mm, at most `h` (smaller than 1.8 mm only when nothing larger fits). */
function fitH(s: string, h: number, w: number, bold = false, min = 1.8) { const k = textWidth(s, 1, bold); return Math.max(Math.min(min, h), Math.min(h, w / Math.max(0.5, k))); }

/** The frame, zone marks and title block. Labels come translated through `label`. */
export function formatPrims(s: Sheet, f: Fields, label: (cellLabel: string) => string): Prim[] {
  const out: Prim[] = [];
  const [W, H] = sheetSize(s);
  const [x0, y0, x1, y1] = frameOf(s);
  out.push(...rect(0, 0, W, H, "thin", "FORMAT"));
  out.push(...rect(x0, y0, x1 - x0, y1 - y0, "frame", "FORMAT"));
  if (s.format === "gost") { out.push(...gostBlock(s, f, label)); return out; }
  // Zones (ISO 5457): fields of about 50 mm, numbers along the top and bottom, letters up the sides.
  const nx = Math.max(2, Math.round((x1 - x0) / 50)), ny = Math.max(2, Math.round((y1 - y0) / 50));
  const ztick = 5;
  for (let i = 0; i <= nx; i++) {
    const x = x0 + (x1 - x0) * i / nx;
    if (i > 0 && i < nx) { out.push({ t: "l", p: [x, y1, x, y1 + ztick], pen: "thin", layer: "FORMAT" }, { t: "l", p: [x, y0, x, y0 - ztick], pen: "thin", layer: "FORMAT" }); }
    if (i < nx) {
      const cx = x0 + (x1 - x0) * (i + 0.5) / nx, n = String(i + 1);
      out.push({ t: "t", x: cx, y: y1 + 3.2, s: n, h: 2.5, al: "c", layer: "FORMAT" }, { t: "t", x: cx, y: y0 - 6.8, s: n, h: 2.5, al: "c", layer: "FORMAT" });
    }
  }
  for (let j = 0; j <= ny; j++) {
    const y = y0 + (y1 - y0) * j / ny;
    if (j > 0 && j < ny) out.push({ t: "l", p: [x0, y, x0 - ztick, y], pen: "thin", layer: "FORMAT" }, { t: "l", p: [x1, y, x1 + ztick, y], pen: "thin", layer: "FORMAT" });
    if (j < ny) {
      const cy = y1 - (y1 - y0) * (j + 0.5) / ny - 1.2, L = String.fromCharCode(65 + (j % 26));
      out.push({ t: "t", x: x0 - 3, y: cy, s: L, h: 2.5, al: "c", layer: "FORMAT" }, { t: "t", x: x1 + 3, y: cy, s: L, h: 2.5, al: "c", layer: "FORMAT" });
    }
  }
  // Title block.
  const [bx, by] = titleBlockAt(s);
  if (s.tb) { out.push(...userBlock(s, s.tb, bx, by, f, label)); return out; }
  out.push(...rect(bx, by, TB_W, TB_H, "frame", "FORMAT"));
  for (const c of CELLS) {
    out.push(...rect(bx + c.x, by + c.y, c.w, c.h, "thin", "FORMAT"));
    out.push({ t: "t", x: bx + c.x + 1, y: by + c.y + c.h - 2.6, s: s.format === "ansi" ? c.ansi : label(c.label), h: 1.8, al: "l", layer: "FORMAT" });
    const v = String(f[c.key] ?? "");
    if (v) {
      if (c.big) out.push(...cellText(v, bx + c.x + c.w / 2, by + c.y + c.h / 2 - 1, 5, c.w - 2, c.h - 5, true));
      else { const h = fitH(v, 3, c.w - 2); out.push({ t: "t", x: bx + c.x + c.w / 2, y: by + c.y + 1.3, s: v, h, al: "c", layer: "TEXT" }); }
    }
  }
  out.push(...rect(bx + 120, by, 60, 16, "thin", "FORMAT"), ...projSymbol(s, bx + 120, by, 60, 16, label));
  return out;
}

/** A user title block (FR-DRW-004): its cells (label at the top-left, value centred), the logo, and the projection symbol where a cell asks for it. */
export function userBlock(s: Sheet, tb: TitleFormat, bx: number, by: number, f: Fields, label: (cellLabel: string) => string): Prim[] {
  const out: Prim[] = [...rect(bx, by, tb.w, tb.h, "frame", "FORMAT")];
  if (tb.logo) out.push({ t: "i", x: bx + tb.logo.x, y: by + tb.logo.y, w: tb.logo.w, h: tb.logo.h, src: tb.logo.src, layer: "FORMAT" });
  for (const c of tb.cells) {
    out.push(...rect(bx + c.x, by + c.y, c.w, c.h, "thin", "FORMAT"));
    if (c.key === "projection") { out.push(...projSymbol(s, bx + c.x, by + c.y, c.w, c.h, label)); continue; }
    const v = c.prop ? f.model?.[propKey(c.prop)] ?? "" : c.key ? String(f[c.key] ?? "") : "";
    if (c.label) {
      const l = label(c.label);
      // A cell with only a label shows it centred, larger.
      if (c.key || c.prop) out.push({ t: "t", x: bx + c.x + 1, y: by + c.y + c.h - 2.6, s: l, h: 1.8, al: "l", layer: "FORMAT" });
      else { const h = fitH(l, Math.min(c.big ? 5 : 3.5, c.h - 1.5), c.w - 2); out.push({ t: "t", x: bx + c.x + c.w / 2, y: by + c.y + c.h / 2 - h / 2, s: l, h, al: "c", layer: "FORMAT", bold: c.big }); }
    }
    if (v) {
      const room = c.label ? c.h - 4 : c.h - 1.5, hMax = Math.max(1.8, Math.min(c.big ? 5 : 3, room)), h = fitH(v, hMax, c.w - 2, !!c.big);
      if (room >= 7) out.push(...cellText(v, bx + c.x + c.w / 2, by + c.y + (c.label ? Math.max(1.3 + h / 2, (c.h - 3.2) / 2) : c.h / 2), hMax, c.w - 2, room, !!c.big));
      else out.push({ t: "t", x: bx + c.x + c.w / 2, y: by + c.y + (c.label ? Math.max(1.3, (c.h - 3.2) / 2 - h / 2) : c.h / 2 - h / 2), s: v, h, al: "c", layer: "TEXT", bold: c.big });
    }
  }
  return out;
}

/** Projection symbol (ISO 128-30 / ASME Y14.3): a truncated cone and its end view, with its caption, in a w × h box. */
function projSymbol(s: Sheet, px: number, by: number, pw: number, ph: number, label: (cellLabel: string) => string): Prim[] {
  const out: Prim[] = [];
  out.push({ t: "t", x: px + 1, y: by + ph - 2.6, s: s.format === "ansi" ? (s.projection === "third" ? "THIRD ANGLE PROJECTION" : "FIRST ANGLE PROJECTION") : label(s.projection === "third" ? "Third angle projection" : "First angle projection"), h: 1.8, al: "l", layer: "FORMAT" });
  const cy = by + Math.min(6, (ph - 3) / 2), D = 7, d = 3.5, L = 9;
  const trap = (x: number) => [
    { t: "l" as const, p: [x, cy - d / 2, x, cy + d / 2] as [number, number, number, number] },
    { t: "l" as const, p: [x + L, cy - D / 2, x + L, cy + D / 2] as [number, number, number, number] },
    { t: "l" as const, p: [x, cy - d / 2, x + L, cy - D / 2] as [number, number, number, number] },
    { t: "l" as const, p: [x, cy + d / 2, x + L, cy + D / 2] as [number, number, number, number] },
  ].map(p => ({ ...p, pen: "thin" as const, layer: "FORMAT" as const }));
  const circ = (x: number): Prim[] => [
    { t: "a", o: [x, cy], r: D / 2, a0: 0, a1: 2 * Math.PI, pen: "thin", layer: "FORMAT" },
    { t: "a", o: [x, cy], r: d / 2, a0: 0, a1: 2 * Math.PI, pen: "thin", layer: "FORMAT" },
  ];
  const sx = px + pw / 2 - 12;
  if (s.projection === "third") out.push(...circ(sx + D / 2), ...trap(sx + D + 5));
  else out.push(...trap(sx), ...circ(sx + L + 5 + D / 2));
  return out;
}

/** GOST 2.104 form 1 title block. "sheet" holds n/m: n goes in Sheet, m in Sheets. */
function gostBlock(s: Sheet, f: Fields, label: (cellLabel: string) => string): Prim[] {
  const out: Prim[] = [];
  const [bx, by] = titleBlockAt(s);
  out.push(...rect(bx, by, 185, 55, "frame", "FORMAT"));
  const [n, m] = String(f.sheet).split("/");
  for (const c of GOST) {
    out.push(...rect(bx + c.x, by + c.y, c.w, c.h, c.thick ? "frame" : "thin", "FORMAT"));
    if (c.label) { const l = label(c.label); out.push({ t: "t", x: bx + c.x + (c.key ? 1 : c.w / 2), y: by + c.y + (c.key ? c.h - 2.6 : 1.4), s: l, h: c.key ? 1.8 : fitH(l, 2.5, c.w - 1), al: c.key ? "l" : "c", layer: "FORMAT" }); }
    if (!c.key) continue;
    const raw = c.key === "sheet" ? n ?? "" : c.key === "size" ? m ?? "" : c.ch !== undefined ? [...String(f[c.key] ?? "")][c.ch] ?? "" : String(f[c.key] ?? "");
    // GOST writes dates as DD.MM.YY: an ISO date (2026-11-10) did not fit the 10 mm date cell (drawings exam round 2).
    const iso = c.key === "date" ? /^(\d{2})(\d{2})-(\d{2})-(\d{2})$/.exec(raw) : null;
    const v = iso ? `${iso[4]}.${iso[3]}.${iso[2]}` : raw;
    if (!v) continue;
    // The 10 mm date cell takes DD.MM.YY only below 1.8 mm in DejaVu Sans (wider than GOST 2.304 type A): it ran over the cell's right line.
    const h = fitH(v, c.big ? 5 : c.h >= 10 ? 3.5 : 2.5, c.w - 1, !!c.big, 1.4);
    const y = c.label ? by + c.y + 0.6 : by + c.y + c.h / 2 - h / 2;
    out.push({ t: "t", x: c.label ? bx + c.x + c.w - 1 : bx + c.x + c.w / 2, y, s: v, h: c.label ? Math.min(h, 2.5) : h, al: c.label ? "r" : "c", layer: "TEXT", bold: c.big });
  }
  return out;
}
