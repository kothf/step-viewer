// Part from a drawing (docs/FRS-ai.md AI5, FR-AI-020..022, FR-AI-033). Pure: the feature table the model reads off a
// drawing, its checks, the fixed script that builds it, and the numbers the result is compared with.

export type Mark = "verified" | "inferred" | "missing" | "typed";
export type RowKind = "block" | "cylinder" | "hole" | "pocket" | "fillet" | "chamfer" | "boss" | "pins";
export interface Cell { v: string; mark: Mark }
export interface Row {
  kind: RowKind; cells: Record<string, Cell>; thru?: boolean;
  /** Boss or pins on the bottom face, standing down (pins default to it). */
  under?: boolean;
  /** Square boss or pins (d = the side). */
  square?: boolean;
}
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
  boss: ["d", "h", "at"],
  pins: ["d", "len", "nx", "ny", "px", "py", "first"],
};
export const KEY_LABEL: Record<string, string> = {
  L: "Length", W: "Width", H: "Height", D: "Diameter", d: "Diameter", depth: "Depth", at: "Centres",
  x: "Corner X", y: "Corner Y", w: "Width", l: "Length", r: "Radius", c: "Distance",
  h: "Height", len: "Length", nx: "Count X", ny: "Count Y", px: "Pitch X", py: "Pitch Y", first: "First pin",
};
export const KIND_LABEL: Record<RowKind, string> = {
  block: "Block", cylinder: "Cylinder", hole: "Hole", pocket: "Pocket", fillet: "Fillet", chamfer: "Chamfer", boss: "Boss", pins: "Pin grid",
};
const LENGTHS = new Set(["L", "W", "H", "D", "d", "depth", "x", "y", "w", "l", "r", "c", "h", "len", "px", "py"]);
/** Cells that may be 0 or negative (positions). */
const SIGNED = new Set(["x", "y"]);
/** Whole counts. */
const COUNTS = new Set(["nx", "ny"]);
/** Point cells: "at" = one or more centres, "first" = one. */
const POINTS = new Set(["at", "first"]);
/** Pins in one row at most (each is a feature's worth of geometry). */
export const MAX_PINS = 400;

/** The instruction that goes with the drawing: a JSON table, never a script. */
export const READ_PROMPT = `You read an engineering drawing and fill a feature table for a CAD part. Answer with one JSON object in a \`\`\`json block and nothing else.
Shapes you may use:
- Stock, exactly one, first: {"kind":"block","L":…,"W":…,"H":…} (box along X, Y, Z with its lower-left corner at the origin) or {"kind":"cylinder","D":…,"H":…} (round bar about Z, centre at the origin).
- {"kind":"hole","d":…,"depth":… or "thru":true,"at":[[x,y],…]} (drilled down from the top; centres from the block's lower-left corner, or from the cylinder's centre).
- {"kind":"pocket","x":…,"y":…,"w":…,"l":…,"depth":…} (rectangular pocket from the top; x, y = its lower-left corner, w along X, l along Y).
- {"kind":"fillet","r":…} (rounds the block's four vertical corners), {"kind":"chamfer","c":…} (bevels the block's top edges).
- {"kind":"boss","d":…,"h":…,"at":[[x,y],…],"side":"top" or "bottom","square":false} (a round stub standing h out of the top or bottom face: a motor shaft, a pilot or centring ring, a post, a peg, a threaded panel bushing (M6, M8: d = the thread size); "square":true = a square one, d = its side).
- {"kind":"pins","d":…,"len":…,"nx":…,"ny":…,"px":…,"py":…,"first":[x,y],"side":"bottom" or "top","square":false} (a grid of nx × ny pins standing len out of the face: a connector's pins, a part's leads; px = pitch along X, py = pitch along Y (0 with one pin that way), first = the centre of the pin nearest the origin, d = pin diameter or, with "square":true, its side).
A motor: its body is the block (square flange) or the cylinder (round can) without the shaft; the shaft is a boss on top, h = from the body face (or the pilot face it passes through) to the shaft tip; a second shaft out of the back (dual shaft) is a boss with "side":"bottom"; a gearbox stacked on the body is the body's length, not a boss. A connector or a through-hole part: the body is the block, its pins a pins row under it (pins out of both faces: two rows). Counts are plain numbers with a mark like every value.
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
    if (kind === "boss" || kind === "pins") {
      const side = String(r.side ?? r.face ?? "").toLowerCase();
      row.under = side ? side.startsWith("b") || side.startsWith("u") : r.under === true || (kind === "pins" && r.under !== false);
      if (r.square === true || /^sq/i.test(String(r.shape ?? ""))) row.square = true;
    }
    for (const key of KEYS[kind]) {
      if (key === "depth" && row.thru) continue;
      let raw = r[key], mark: unknown = "inferred";
      if (Array.isArray(raw) && raw.length === 2 && (typeof raw[1] === "string" || raw[1] == null) && !(POINTS.has(key) && Array.isArray(raw[1]))) { mark = raw[1]; raw = raw[0]; }
      else if (raw && typeof raw === "object" && !Array.isArray(raw) && "v" in (raw as object)) { mark = (raw as { m?: unknown; mark?: unknown }).mark ?? (raw as { m?: unknown }).m; raw = (raw as { v: unknown }).v; }
      let v = "";
      if ((key === "first" || key === "at") && Array.isArray(raw) && raw.length === 2 && !Array.isArray(raw[0])) raw = [raw];
      if (POINTS.has(key)) {
        const pts = Array.isArray(raw) ? (raw as unknown[]).map(p => (Array.isArray(p) ? p.map(Number) : [])).filter(p => p.length === 2 && p.every(Number.isFinite)) as [number, number][] : [];
        if (pts.length) v = ptsText((key === "first" ? pts.slice(0, 1) : pts).map(([x, y]) => [x * k, y * k]));
      } else if (COUNTS.has(key)) {
        const n = typeof raw === "number" ? raw : typeof raw === "string" ? num(raw) : NaN;
        if (Number.isFinite(n) && n >= 1) v = String(Math.round(n));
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
  lengthFromPins(rows);
  centreBosses(rows);
  return { units: inch ? "in" : "mm", scaled: inch, projection: proj.startsWith("f") ? "first" : proj.startsWith("t") ? "third" : "", rows, ...(left.length ? { left } : {}) };
}

/** A block whose length the drawing leaves to a family table (a terminal block of 2 to 24 places) is as long as its one pin row:
 *  positions × pitch, inferred, once the positions are known. Returns whether it changed the length. */
export function lengthFromPins(rows: Row[]): boolean {
  const s = rows.find(r => r.kind === "block");
  const grids = rows.filter(r => r.kind === "pins");
  if (!s || grids.length !== 1) return false;
  const L = s.cells.L;
  if (L.mark !== "missing" && L.mark !== "inferred" && L.v.trim()) return false;
  const g = grids[0], nx = num(g.cells.nx.v), px = num(g.cells.px.v);
  if (!(Number.isFinite(nx) && nx >= 2 && Number.isFinite(px) && px > 0)) return false;
  const v = String(+(nx * px).toFixed(4));
  if (L.v === v && L.mark === "inferred") return false;
  s.cells.L = { v, mark: "inferred" };
  return true;
}

/** A boss the drawing gives no place for stands in the middle of its face (a motor shaft, a pilot ring); pin grids with no first pin are centred: inferred. */
export function centreBosses(rows: Row[]): void {
  const s = rows.find(r => STOCK.includes(r.kind));
  if (!s) return;
  let mid: [number, number] | null = null;
  if (s.kind === "cylinder") mid = [0, 0];
  else {
    const L = num(s.cells.L.v), W = num(s.cells.W.v);
    if (Number.isFinite(L) && Number.isFinite(W) && L > 0 && W > 0) mid = [L / 2, W / 2];
  }
  if (!mid) return;
  for (const r of rows) {
    if (r.kind !== "boss" || (r.cells.at.mark !== "missing" && r.cells.at.v.trim())) continue;
    r.cells.at = { v: ptsText([mid]), mark: "inferred" };
  }
  // Pin grids with no first pin: centred along X, the grids spread evenly across the width (a jack's or a header's rows).
  const loose = rows.filter(r => r.kind === "pins" && (r.cells.first.mark === "missing" || !r.cells.first.v.trim()));
  const across = s.kind === "cylinder" ? num(s.cells.D.v) : num(s.cells.W.v);
  loose.forEach((r, k) => {
    const nx = num(r.cells.nx.v), ny = num(r.cells.ny.v);
    const px = nx > 1 ? num(r.cells.px.v) : 0, py = ny > 1 ? num(r.cells.py.v) : 0;
    if (![nx, ny, px, py].every(Number.isFinite) || nx < 1 || ny < 1) return;
    let y = loose.length > 1 && Number.isFinite(across) && across > 0 ? mid![1] - across / 2 + across * (k + 1) / (loose.length + 1) : mid![1];
    // A grid spread to its share of the width still stays wholly on the part: a two-row grid as wide as the body is centred.
    const span = (ny - 1) * py + (num(r.cells.d.v) || 0);
    if (Number.isFinite(across) && across > 0) {
      const lo = mid![1] - across / 2 + span / 2, hi = mid![1] + across / 2 - span / 2;
      if (y < lo || y > hi) y = lo > hi || (mid![1] >= lo && mid![1] <= hi) ? mid![1] : Math.min(hi, Math.max(lo, y));
    }
    r.cells.first = { v: ptsText([[mid![0] - (nx - 1) * px / 2, y - (ny - 1) * py / 2]]), mark: "inferred" };
  });
}

/** An empty row of a kind, every value missing (pins stand under the part). */
export function newRow(kind: RowKind): Row {
  return { kind, cells: Object.fromEntries(KEYS[kind].map(k => [k, { v: "", mark: "missing" as Mark }])), ...(kind === "pins" ? { under: true } : {}) };
}

/** A cell the row does not use as it stands: a through hole's depth, the pitch of a single pin that way. */
export function cellOff(r: Row, key: string): boolean {
  if (r.kind === "hole") return key === "depth" && !!r.thru;
  if (r.kind === "pins") return (key === "px" && num(r.cells.nx?.v ?? "") === 1) || (key === "py" && num(r.cells.ny?.v ?? "") === 1);
  return false;
}

/** "Hole 2": the row's name in English with its number among rows of its kind (stock and edges have none). */
export function rowName(t: DrawingTable, i: number): { key: string; params: Record<string, number> } {
  const r = t.rows[i];
  const named: Partial<Record<RowKind, string>> = { hole: "Hole {n}", pocket: "Pocket {n}", boss: "Boss {n}", pins: "Pin grid {n}" };
  if (!named[r.kind]) return { key: KIND_LABEL[r.kind], params: {} };
  const n = t.rows.slice(0, i + 1).filter(x => x.kind === r.kind).length;
  return { key: named[r.kind]!, params: { n } };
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
      if (cellOff(r, key)) continue;
      const c = r.cells[key], what = rowName(t, i);
      const params = { what: what.key, n: what.params.n ?? "", field: KEY_LABEL[key] };
      if (!c || c.mark === "missing" || !c.v.trim()) { out.push({ row: i, key, msg: "{field} is missing", params }); continue; }
      if (key === "at") { if (!parsePts(c.v)) out.push({ row: i, key, msg: "Type centres as x, y; x, y", params }); continue; }
      if (key === "first") { if (parsePts(c.v)?.length !== 1) out.push({ row: i, key, msg: "Type the centre as x, y", params }); continue; }
      const v = num(c.v);
      if (!Number.isFinite(v)) out.push({ row: i, key, msg: "Type a number", params });
      else if (COUNTS.has(key) && (!Number.isInteger(v) || v < 1)) out.push({ row: i, key, msg: "Type a whole number from 1", params });
      else if (!SIGNED.has(key) && v <= 0) out.push({ row: i, key, msg: "Type a number above 0", params });
    }
    if (r.kind === "pins" && out.every(p => p.row !== i) && num(r.cells.nx.v) * num(r.cells.ny.v) > MAX_PINS) out.push({ row: i, key: "nx", msg: "Keep a row to {n} pins", params: { what: what0(t, i), n: MAX_PINS, field: KEY_LABEL.nx } });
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
    // A centre off the part cuts or stands on nothing, and the build fails without saying which row.
    const pts = r.kind === "hole" ? parsePts(r.cells.at.v) ?? [] : rowPoints(r);
    const off = pts.find(p => offPart(s, p));
    if (off) {
      const key = r.kind === "pins" ? "first" : "at";
      out.push({ row: i, key, msg: "{x}, {y} lies off the part", params: { ...base, field: KEY_LABEL[key], x: fmt(off[0]), y: fmt(off[1]) } });
    }
  });
  return out;
}

/** Is a centre outside the stock's outline seen from above? Blocks run 0..L, 0..W; a cylinder is centred on its axis. */
function offPart(s: Row, [x, y]: [number, number]): boolean {
  const e = 1e-6;
  if (s.kind === "cylinder") return Math.hypot(x, y) > num(s.cells.D.v) / 2 + e;
  return x < -e || y < -e || x > num(s.cells.L.v) + e || y > num(s.cells.W.v) + e;
}

function what0(t: DrawingTable, i: number) { return rowName(t, i).key; }

/** Centres of a boss row or a pin grid, mm. */
export function rowPoints(r: Row): [number, number][] {
  if (r.kind === "boss") return parsePts(r.cells.at.v) ?? [];
  if (r.kind !== "pins") return [];
  const [f] = parsePts(r.cells.first.v) ?? [[0, 0]];
  const nx = num(r.cells.nx.v), ny = num(r.cells.ny.v), px = nx > 1 ? num(r.cells.px.v) : 0, py = ny > 1 ? num(r.cells.py.v) : 0;
  const out: [number, number][] = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) out.push([f[0] + i * px, f[1] + j * py]);
  return out;
}
/** How far a boss or pins stand out of their face, mm. */
const reach = (r: Row) => num(r.kind === "boss" ? r.cells.h.v : r.cells.len.v);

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
  let b = 0, n = 0;
  for (const r of t.rows) {
    if (r.kind !== "boss" && r.kind !== "pins") continue;
    const boss = r.kind === "boss", i = boss ? ++b : ++n, id = boss ? `b${i}` : `n${i}`, label = boss ? `Boss ${i}` : `Pin grid ${i}`;
    const size = boss ? `BossD${i}` : `PinD${i}`, high = boss ? `BossH${i}` : `PinL${i}`;
    out.push(`p.setVar(${q(size)}, ${q(v(r, "d") + " mm")});`, `p.setVar(${q(high)}, ${q(fmt(reach(r)) + " mm")});`);
    out.push(`const ${id} = p.sketch(${r.under ? '"XY"' : "top"}, ${q(label + " sketch")});`);
    for (const [x, y] of rowPoints(r)) out.push(r.square ? `${id}.rect(${fmt(x)}, ${fmt(y)}, ${q(size)}, ${q(size)});` : `${id}.circle(${fmt(x)}, ${fmt(y)}, ${q(size + " / 2")});`);
    out.push(`p.extrude(${id}, { depth: ${q(high)}${r.under ? ", flip: true" : ""}, name: ${q(label)} });`);
  }
  return out.join("\n") + "\n";
}

/** Feature names the script gives each row, by row index ("" = the stock's edges go with it). */
export function rowFeatures(t: DrawingTable): string[] {
  let h = 0, k = 0, b = 0, n = 0;
  return t.rows.map(r => r.kind === "block" ? "Block" : r.kind === "cylinder" ? "Cylinder" : r.kind === "fillet" ? "Fillet" : r.kind === "chamfer" ? "Chamfer"
    : r.kind === "hole" ? `Hole ${++h}` : r.kind === "boss" ? `Boss ${++b}` : r.kind === "pins" ? `Pin grid ${++n}` : `Pocket ${++k}`);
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
    if (r.kind === "boss" || r.kind === "pins") { const d = num(r.cells.d.v); v += (r.square ? d * d : Math.PI * d * d / 4) * reach(r) * rowPoints(r).length; }
  }
  return v;
}

/** The table's outer box [x, y, z] sizes, mm. */
export function tableBox(t: DrawingTable): [number, number, number] | null {
  const s = t.rows[0];
  if (!s || tableProblems(t).length) return null;
  const H = num(s.cells.H.v);
  const lo = s.kind === "block" ? [0, 0, 0] : [-num(s.cells.D.v) / 2, -num(s.cells.D.v) / 2, 0];
  const hi = s.kind === "block" ? [num(s.cells.L.v), num(s.cells.W.v), H] : [num(s.cells.D.v) / 2, num(s.cells.D.v) / 2, H];
  for (const r of t.rows) {
    if (r.kind !== "boss" && r.kind !== "pins") continue;
    const e = num(r.cells.d.v) / 2;
    for (const [x, y] of rowPoints(r)) { lo[0] = Math.min(lo[0], x - e); lo[1] = Math.min(lo[1], y - e); hi[0] = Math.max(hi[0], x + e); hi[1] = Math.max(hi[1], y + e); }
    if (r.under) lo[2] = Math.min(lo[2], -reach(r)); else hi[2] = Math.max(hi[2], H + reach(r));
  }
  return [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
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
