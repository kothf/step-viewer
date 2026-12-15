// Part from a drawing (docs/FRS-ai.md AI5, FR-AI-020..022, FR-AI-033). Pure: the feature table the model reads off a
// drawing, its checks, the fixed script that builds it, and the numbers the result is compared with.

export type Mark = "verified" | "inferred" | "missing" | "typed";
export type RowKind = "block" | "cylinder" | "hole" | "pocket" | "fillet" | "chamfer";
export interface Cell { v: string; mark: Mark }
export interface Row { kind: RowKind; cells: Record<string, Cell>; thru?: boolean }
export interface DrawingTable {
  units: "mm" | "in";
  /** True when inch values were multiplied by 25.4. */
  scaled: boolean;
  projection: "first" | "third" | "";
  rows: Row[];
  /** Fillet and chamfer rows the answer gave no size for, left out of the table. */
  left?: RowKind[];
}

export const STOCK: RowKind[] = ["block", "cylinder"];
/** The cells of each row kind, in table order. */
export const KEYS: Record<RowKind, string[]> = {
  block: ["L", "W", "H"],
  cylinder: ["D", "H"],
  hole: ["d", "depth", "at"],
  pocket: ["x", "y", "w", "l", "depth"],
  fillet: ["r"],
  chamfer: ["c"],
};
export const KEY_LABEL: Record<string, string> = {
  L: "Length", W: "Width", H: "Height", D: "Diameter", d: "Diameter", depth: "Depth", at: "Centres",
  x: "Corner X", y: "Corner Y", w: "Width", l: "Length", r: "Radius", c: "Distance",
};
export const KIND_LABEL: Record<RowKind, string> = {
  block: "Block", cylinder: "Cylinder", hole: "Hole", pocket: "Pocket", fillet: "Fillet", chamfer: "Chamfer",
};
const LENGTHS = new Set(["L", "W", "H", "D", "d", "depth", "x", "y", "w", "l", "r", "c"]);
/** Cells that may be 0 or negative (positions). */
const SIGNED = new Set(["x", "y"]);

/** The instruction that goes with the drawing: a JSON table, never a script. */
export const READ_PROMPT = `You read an engineering drawing and fill a feature table for a CAD part. Answer with one JSON object in a \`\`\`json block and nothing else.
Shapes you may use:
- Stock, exactly one, first: {"kind":"block","L":…,"W":…,"H":…} (box along X, Y, Z with its lower-left corner at the origin) or {"kind":"cylinder","D":…,"H":…} (round bar about Z, centre at the origin).
- {"kind":"hole","d":…,"depth":… or "thru":true,"at":[[x,y],…]} (drilled down from the top; centres from the block's lower-left corner, or from the cylinder's centre).
- {"kind":"pocket","x":…,"y":…,"w":…,"l":…,"depth":…} (rectangular pocket from the top; x, y = its lower-left corner, w along X, l along Y).
- {"kind":"fillet","r":…} (rounds the block's four vertical corners), {"kind":"chamfer","c":…} (bevels the block's top edges).
A fillet or chamfer the drawing gives no size for: leave it out. A mounting hole through a plate, tab or flange goes through: "thru":true. Hole centres the drawing places by a spacing, a pitch or symmetry (four holes on a 32 mm square, a hole on the centre line) are worked out from those sizes and marked "inferred".
Every value is [value, mark]: mark "verified" when a dimension on the drawing gives it, "inferred" when you read it off the picture, a note or a pattern, "missing" (value null) when the drawing does not say. Never guess a missing value: mark it missing.
Top level: {"units":"mm" or "in","projection":"first" or "third" or "unknown","rows":[…]}. Lengths in the drawing's own units. Other features: leave them out.`;

const num = (s: string) => Number(s.trim().replace(",", "."));
const fmt = (v: number) => String(Math.round(v * 1e6) / 1e6);

function markOf(m: unknown, has: boolean): Mark {
  const s = String(m ?? "").toLowerCase();
  if (!has || s.startsWith("m")) return "missing";
  if (s.startsWith("v")) return "verified";
  return "inferred";
}

/** "10, 10; 90, 10" → [[10, 10], [90, 10]]; null when not pairs of numbers. */
export function parsePts(text: string): [number, number][] | null {
  const parts = text.split(";").map(s => s.trim()).filter(Boolean);
  if (!parts.length) return null;
  const out: [number, number][] = [];
  for (const p of parts) {
    const xy = p.split(/[\s,]+/).filter(Boolean).map(Number);
    if (xy.length !== 2 || !xy.every(Number.isFinite)) return null;
    out.push([xy[0], xy[1]]);
  }
  return out;
}
export const ptsText = (pts: [number, number][]) => pts.map(([x, y]) => `${fmt(x)}, ${fmt(y)}`).join("; ");

/** The JSON object in a model's answer, or null. */
function jsonOf(answer: string): unknown {
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(answer);
  const body = fence ? fence[1] : answer;
  const a = body.indexOf("{"), b = body.lastIndexOf("}");
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(body.slice(a, b + 1)); } catch { return null; }
}

/** Reads the model's answer into a table; inch values are multiplied by 25.4. Throws an English message when unreadable. */
export function parseTable(answer: string): DrawingTable {
  const j = jsonOf(answer) as { units?: unknown; projection?: unknown; rows?: unknown } | null;
  if (!j || !Array.isArray(j.rows)) throw new Error("The answer has no feature table");
  const inch = /^in/i.test(String(j.units ?? ""));
  const k = inch ? 25.4 : 1;
  const proj = String(j.projection ?? "").toLowerCase();
  const rows: Row[] = [], left: RowKind[] = [];
  for (const r of j.rows as Record<string, unknown>[]) {
    const kind = String(r?.kind ?? "").toLowerCase() as RowKind;
    if (!KEYS[kind]) continue;
    const row: Row = { kind, cells: {} };
    if (kind === "hole" && (r.thru === true || r.through === true)) row.thru = true;
    for (const key of KEYS[kind]) {
      if (key === "depth" && row.thru) continue;
      let raw = r[key], mark: unknown = "inferred";
      if (Array.isArray(raw) && raw.length === 2 && (typeof raw[1] === "string" || raw[1] == null) && !(key === "at" && Array.isArray(raw[1]))) { mark = raw[1]; raw = raw[0]; }
      else if (raw && typeof raw === "object" && !Array.isArray(raw) && "v" in (raw as object)) { mark = (raw as { m?: unknown; mark?: unknown }).mark ?? (raw as { m?: unknown }).m; raw = (raw as { v: unknown }).v; }
      let v = "";
      if (key === "at") {
        const pts = Array.isArray(raw) ? (raw as unknown[]).map(p => (Array.isArray(p) ? p.map(Number) : [])).filter(p => p.length === 2 && p.every(Number.isFinite)) as [number, number][] : [];
        if (pts.length) v = ptsText(pts.map(([x, y]) => [x * k, y * k]));
      } else if (typeof raw === "number" && Number.isFinite(raw)) v = fmt(LENGTHS.has(key) ? raw * k : raw);
      else if (typeof raw === "string" && Number.isFinite(num(raw)) && raw.trim()) v = fmt(num(raw) * k);
      row.cells[key] = { v, mark: markOf(mark, !!v) };
    }
    // A fillet or chamfer with no size only blocks Build: leave it out and say so.
    if ((kind === "fillet" || kind === "chamfer") && KEYS[kind].every(k => row.cells[k].mark === "missing")) { left.push(kind); continue; }
    rows.push(row);
  }
  // Stock first, one of it.
  rows.sort((a, b) => +!STOCK.includes(a.kind) - +!STOCK.includes(b.kind));
  return { units: inch ? "in" : "mm", scaled: inch, projection: proj.startsWith("f") ? "first" : proj.startsWith("t") ? "third" : "", rows, ...(left.length ? { left } : {}) };
}

/** An empty row of a kind, every value missing. */
export function newRow(kind: RowKind): Row {
  return { kind, cells: Object.fromEntries(KEYS[kind].map(k => [k, { v: "", mark: "missing" as Mark }])) };
}

/** "Hole 2": the row's name in English with its number among rows of its kind (stock and edges have none). */
export function rowName(t: DrawingTable, i: number): { key: string; params: Record<string, number> } {
  const r = t.rows[i];
  if (r.kind !== "hole" && r.kind !== "pocket") return { key: KIND_LABEL[r.kind], params: {} };
  const n = t.rows.slice(0, i + 1).filter(x => x.kind === r.kind).length;
  return { key: r.kind === "hole" ? "Hole {n}" : "Pocket {n}", params: { n } };
}

export interface Problem { row: number; key: string; msg: string; params: Record<string, string | number> }

/** What keeps Build off, first problem first. Messages are English i18n keys. */
export function tableProblems(t: DrawingTable): Problem[] {
  const out: Problem[] = [];
  const stock = t.rows.filter(r => STOCK.includes(r.kind));
  if (stock.length !== 1 || !STOCK.includes(t.rows[0]?.kind)) {
    out.push({ row: -1, key: "", msg: stock.length > 1 ? "Keep one block or cylinder" : "Add a block or a cylinder first", params: {} });
    return out;
  }
  t.rows.forEach((r, i) => {
    for (const key of KEYS[r.kind]) {
      if (key === "depth" && r.kind === "hole" && r.thru) continue;
      const c = r.cells[key], what = rowName(t, i);
      const params = { what: what.key, n: what.params.n ?? "", field: KEY_LABEL[key] };
      if (!c || c.mark === "missing" || !c.v.trim()) { out.push({ row: i, key, msg: "{field} is missing", params }); continue; }
      if (key === "at") { if (!parsePts(c.v)) out.push({ row: i, key, msg: "Type centres as x, y; x, y", params }); continue; }
      const v = num(c.v);
      if (!Number.isFinite(v)) out.push({ row: i, key, msg: "Type a number", params });
      else if (!SIGNED.has(key) && v <= 0) out.push({ row: i, key, msg: "Type a number above 0", params });
    }
    if ((r.kind === "fillet" || r.kind === "chamfer") && t.rows[0].kind !== "block") out.push({ row: i, key: "", msg: "Fillets and chamfers go on a block", params: {} });
  });
  if (out.length) return out;
  const s = t.rows[0], H = num(s.cells.H.v);
  const side = s.kind === "block" ? Math.min(num(s.cells.L.v), num(s.cells.W.v)) : num(s.cells.D.v);
  t.rows.forEach((r, i) => {
    const what = rowName(t, i), base = { what: what.key, n: what.params.n ?? "" };
    if (r.kind === "fillet" && num(r.cells.r.v) * 2 >= side) out.push({ row: i, key: "r", msg: "Radius must be under half the smaller side ({n} mm)", params: { ...base, field: KEY_LABEL.r, n: fmt(side / 2) } });
    if (r.kind === "chamfer" && (num(r.cells.c.v) >= H || num(r.cells.c.v) * 2 >= side)) out.push({ row: i, key: "c", msg: "Distance must be under the height and half the smaller side", params: { ...base, field: KEY_LABEL.c } });
    if (r.kind === "pocket" && num(r.cells.depth.v) >= H) out.push({ row: i, key: "depth", msg: "Depth must be under the height ({n} mm)", params: { ...base, field: KEY_LABEL.depth, n: fmt(H) } });
  });
  return out;
}

const q = (s: string) => JSON.stringify(s);

/** The fixed macro that builds a table with no problems: sizes as global variables, positions as numbers. */
export function tableScript(t: DrawingTable, name = "Part from drawing"): string {
  const s = t.rows[0], v = (r: Row, k: string) => fmt(num(r.cells[k].v));
  const out: string[] = [`const p = mc.newPart(${q(name)});`];
  if (s.kind === "block") {
    out.push(`p.setVar("H", ${q(v(s, "H") + " mm")});`);
    out.push(`const s0 = p.sketch("XY", "Block sketch");`, `s0.rect(${fmt(num(s.cells.L.v) / 2)}, ${fmt(num(s.cells.W.v) / 2)}, ${v(s, "L")}, ${v(s, "W")});`);
  } else {
    out.push(`p.setVar("D", ${q(v(s, "D") + " mm")});`, `p.setVar("H", ${q(v(s, "H") + " mm")});`);
    out.push(`const s0 = p.sketch("XY", "Cylinder sketch");`, `s0.circle(0, 0, "D / 2");`);
  }
  out.push(`const stock = p.extrude(s0, "H");`, `p.rename(stock, ${q(s.kind === "block" ? "Block" : "Cylinder")});`);
  for (const r of t.rows) {
    if (r.kind === "fillet") out.push(`p.setVar("R", ${q(v(r, "r") + " mm")});`, `p.fillet(stock.edges("sides"), "R", "Fillet");`);
    if (r.kind === "chamfer") out.push(`p.setVar("C", ${q(v(r, "c") + " mm")});`, `p.chamfer(stock.edges("top"), "C", "Chamfer");`);
  }
  out.push(`const top = p.plane({ base: "XY", offset: "H" });`);
  let h = 0, k = 0;
  for (const r of t.rows) {
    if (r.kind === "hole") {
      h++;
      out.push(`p.setVar("HoleD${h}", ${q(v(r, "d") + " mm")});`);
      if (!r.thru) out.push(`p.setVar("HoleDepth${h}", ${q(v(r, "depth") + " mm")});`);
      out.push(`const h${h} = p.sketch(top, "Hole ${h} sketch");`);
      for (const [x, y] of parsePts(r.cells.at.v)!) out.push(`h${h}.circle(${fmt(x)}, ${fmt(y)}, "HoleD${h} / 2");`);
      out.push(r.thru ? `p.rename(p.cut(h${h}), "Hole ${h}");` : `p.rename(p.cut(h${h}, "HoleDepth${h}"), "Hole ${h}");`);
    }
    if (r.kind === "pocket") {
      k++;
      const x = num(r.cells.x.v), y = num(r.cells.y.v), w = num(r.cells.w.v), l = num(r.cells.l.v);
      out.push(`p.setVar("PocketDepth${k}", ${q(v(r, "depth") + " mm")});`);
      out.push(`const k${k} = p.sketch(top, "Pocket ${k} sketch");`, `k${k}.rect(${fmt(x + w / 2)}, ${fmt(y + l / 2)}, ${fmt(w)}, ${fmt(l)});`);
      out.push(`p.rename(p.cut(k${k}, "PocketDepth${k}"), "Pocket ${k}");`);
    }
  }
  return out.join("\n") + "\n";
}

/** Feature names the script gives each row, by row index ("" = the stock's edges go with it). */
export function rowFeatures(t: DrawingTable): string[] {
  let h = 0, k = 0;
  return t.rows.map(r => r.kind === "block" ? "Block" : r.kind === "cylinder" ? "Cylinder" : r.kind === "fillet" ? "Fillet" : r.kind === "chamfer" ? "Chamfer" : r.kind === "hole" ? `Hole ${++h}` : `Pocket ${++k}`);
}

/** The table's volume, mm³, overlaps between features left out; null with problems. */
export function tableVolume(t: DrawingTable): number | null {
  if (tableProblems(t).length) return null;
  const s = t.rows[0], H = num(s.cells.H.v);
  let v = s.kind === "block" ? num(s.cells.L.v) * num(s.cells.W.v) * H : Math.PI * (num(s.cells.D.v) / 2) ** 2 * H;
  for (const r of t.rows) {
    if (r.kind === "hole") v -= Math.PI * (num(r.cells.d.v) / 2) ** 2 * (r.thru ? H : Math.min(H, num(r.cells.depth.v))) * parsePts(r.cells.at.v)!.length;
    if (r.kind === "pocket") v -= num(r.cells.w.v) * num(r.cells.l.v) * num(r.cells.depth.v);
    if (r.kind === "fillet") v -= (4 - Math.PI) * num(r.cells.r.v) ** 2 * H;
    if (r.kind === "chamfer") { const c = num(r.cells.c.v); v -= c * c * (num(s.cells.L.v) + num(s.cells.W.v)) - 4 * c ** 3 / 3; }
  }
  return v;
}

/** The table's outer box [x, y, z] sizes, mm. */
export function tableBox(t: DrawingTable): [number, number, number] | null {
  const s = t.rows[0];
  if (!s || tableProblems(t).length) return null;
  const H = num(s.cells.H.v);
  return s.kind === "block" ? [num(s.cells.L.v), num(s.cells.W.v), H] : [num(s.cells.D.v), num(s.cells.D.v), H];
}

export interface Compare { box: { want: number[]; got: number[]; ok: boolean }; volume: { want: number; got: number; ok: boolean }; rows: { row: number; feature: string; made: boolean }[] }

/** The built part against the table (FR-AI-022): box within 0.01 mm, volume within 0.5 %, each row's feature built. */
export function compare(t: DrawingTable, got: { box: number[] | null; volume: number; failed: string[]; features: string[] }): Compare {
  const want = tableBox(t) ?? [0, 0, 0], wv = tableVolume(t) ?? 0;
  const gb = got.box ?? [0, 0, 0];
  const names = rowFeatures(t);
  return {
    box: { want, got: gb, ok: want.every((w, i) => Math.abs(w - gb[i]) <= 0.01) },
    volume: { want: wv, got: got.volume, ok: wv > 0 && Math.abs(got.volume - wv) <= wv * 0.005 },
    rows: names.map((f, row) => ({ row, feature: f, made: got.features.includes(f) && !got.failed.includes(f) })),
  };
}

/** Texts and units of a DXF drawing (the shapes come from sketch/dxf.ts). */
export function dxfTexts(text: string): { texts: string[]; units: "mm" | "in" | "" } {
  const lines = text.split(/\r?\n/);
  const texts: string[] = [];
  let units: "mm" | "in" | "" = "";
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = lines[i].trim(), val = lines[i + 1];
    if (code === "9" && val.trim() === "$INSUNITS") {
      const u = lines[i + 3]?.trim();
      units = u === "1" ? "in" : u === "4" ? "mm" : "";
    }
    if (code === "0" && (val.trim() === "TEXT" || val.trim() === "MTEXT" || val.trim() === "DIMENSION")) {
      for (let j = i + 2; j + 1 < lines.length && lines[j].trim() !== "0"; j += 2) {
        if (lines[j].trim() === "1" && lines[j + 1].trim()) texts.push(lines[j + 1].trim().replace(/\\P/g, " ").replace(/%%[cC]/g, "Ø"));
      }
    }
  }
  return { texts, units };
}

/** The user message that goes with the drawing picture. */
export function readMessage(name: string, dxf?: { texts: string[]; units: string }): string {
  let m = `Drawing "${name}". Fill the feature table.`;
  if (dxf) m += `\nThe drawing is a DXF${dxf.units ? ` in ${dxf.units === "in" ? "inches" : "millimetres"}` : ""}. Its texts: ${dxf.texts.length ? dxf.texts.map(s => JSON.stringify(s)).join(", ") : "none"}.`;
  return m;
}
