// Completion and signature help for the Macros editor (FR-SC-091), from the API table in apiDocs.ts.
// Pure: it reads the text before the caret, works out what the expression before a "." is (the
// globals, variables set from API calls, `await`, `??`, `!`, `for (const x of …)`, `[i]`) and lists
// that object's members. It does not run or fully parse the code: unknown means no list.
import { API, VALUES, membersOf, shortSig, typeOf, type ApiMember, type Owner } from "./apiDocs";

const OWNERS = new Set<string>(["Mc", "Part", "Feature", "Sketch", "Asm", "Component", "Drawing", ...VALUES]);

export interface CompItem { name: string; label: string; doc: string; kind: "method" | "prop" | "var"; member?: ApiMember }
export interface Completion { from: number; to: number; prefix: string; items: CompItem[]; owner: Owner | null }

/** What a type text names: an owner, maybe an array of it. "Part | null" → Part, "Feature & Sketch" → Sketch. */
export interface Ty { owner: Owner | null; array: boolean; promise: boolean }
export function parseType(t: string): Ty {
  let s = t.trim(), promise = false;
  const pm = /^Promise<(.*)>$/.exec(s);
  if (pm) { s = pm[1]; promise = true; }
  const parts = s.split(/[|&]/).map(x => x.trim()).filter(x => x && x !== "null" && x !== "undefined");
  for (const want of ["Sketch", ...parts.map(x => x.replace(/\[\]$/, ""))]) {
    const hit = parts.find(x => x.replace(/\[\]$/, "") === want);
    if (hit && OWNERS.has(hit.replace(/\[\]$/, ""))) return { owner: hit.replace(/\[\]$/, "") as Owner, array: hit.endsWith("[]"), promise };
  }
  return { owner: null, array: false, promise };
}

const NONE: Ty = { owner: null, array: false, promise: false };
const GLOBALS: Record<string, Ty> = { mc: { owner: "Mc", array: false, promise: false }, part: { owner: "Part", array: false, promise: false } };

/** Where the caret is: in code, in a string or in a comment (simple scanner, enough for macros). */
export function contextAt(code: string, pos: number): "code" | "string" | "comment" {
  let i = 0, st: "code" | "s" | "d" | "t" | "line" | "block" = "code";
  const tpl: number[] = [];
  while (i < pos) {
    const c = code[i], n = code[i + 1];
    if (st === "code") {
      if (c === "/" && n === "/") { st = "line"; i += 2; continue; }
      if (c === "/" && n === "*") { st = "block"; i += 2; continue; }
      if (c === "'") st = "s"; else if (c === "\"") st = "d"; else if (c === "`") st = "t";
      else if (c === "}" && tpl.length && tpl[tpl.length - 1] === 0) { tpl.pop(); st = "t"; }
      else if (c === "{" && tpl.length) tpl[tpl.length - 1]++;
      else if (c === "}" && tpl.length) tpl[tpl.length - 1]--;
    } else if (st === "line") { if (c === "\n") st = "code"; }
    else if (st === "block") { if (c === "*" && n === "/") { st = "code"; i += 2; continue; } }
    else if (c === "\\") { i += 2; continue; }
    else if (st === "s" && (c === "'" || c === "\n")) st = "code";
    else if (st === "d" && (c === "\"" || c === "\n")) st = "code";
    else if (st === "t") {
      if (c === "`") st = "code";
      else if (c === "$" && n === "{") { tpl.push(0); st = "code"; i += 2; continue; }
    }
    i++;
  }
  return st === "code" ? "code" : st === "line" || st === "block" ? "comment" : "string";
}

/** The start of the expression that ends at `end` (exclusive): identifiers, `.`, `?.`, `!`, calls and indexes. */
function chainStart(code: string, end: number): number {
  let i = end;
  for (;;) {
    while (i > 0 && /[ \t]/.test(code[i - 1])) i--;
    if (code[i - 1] === "!") { i--; continue; }
    const c = code[i - 1];
    if (c === ")" || c === "]") {
      const open = c === ")" ? "(" : "[";
      let depth = 0, j = i - 1;
      for (; j >= 0; j--) {
        if (code[j] === c) depth++;
        else if (code[j] === open && --depth === 0) break;
      }
      if (j < 0) return -1;
      i = j;
      continue;
    }
    const m = /[A-Za-z_$][\w$]*$/.exec(code.slice(Math.max(0, i - 80), i));
    if (!m) return i;
    i -= m[0].length;
    let k = i;
    while (k > 0 && /[ \t\n]/.test(code[k - 1])) k--;
    if (code[k - 1] === "." ) { i = code[k - 2] === "?" ? k - 2 : k - 1; continue; }
    return i;
  }
}

/** The type of the expression `expr`, seen at `pos` in `code` (variables are looked up before pos). */
export function typeOfExpr(code: string, expr: string, pos: number, depth = 0): Ty {
  if (depth > 8) return NONE;
  let e = expr.trim().replace(/;$/, "").trim();
  let awaited = false;
  if (/^await\b/.test(e)) { awaited = true; e = e.slice(5).trim(); }
  const nn = e.indexOf("??");
  if (nn > 0) {
    const a = typeOfExpr(code, e.slice(0, nn), pos, depth + 1);
    return a.owner ? a : typeOfExpr(code, e.slice(nn + 2), pos, depth + 1);
  }
  e = e.replace(/^\(+/, "").replace(/\)+$/, "");
  // Split the chain into steps: name, then .name / ?.name / (…) / […] / !.
  const head = /^[A-Za-z_$][\w$]*/.exec(e);
  if (!head) return NONE;
  let ty = varType(code, head[0], pos, depth);
  let i = head[0].length;
  while (i < e.length && ty.owner) {
    const c = e[i];
    if (/\s|!/.test(c)) { i++; continue; }
    if (c === "?" && e[i + 1] === ".") { i += 1; continue; }
    if (c === ".") {
      const m = /^[A-Za-z_$][\w$]*/.exec(e.slice(i + 1));
      if (!m) return NONE;
      const mem = membersOf(ty.owner).find(x => x.name === m[0]);
      if (!mem || ty.array) return NONE;
      ty = parseType(typeOf(mem));
      i += 1 + m[0].length;
      continue;
    }
    if (c === "(" || c === "[") {
      const close = c === "(" ? ")" : "]";
      let d = 0, j = i;
      for (; j < e.length; j++) { if (e[j] === c) d++; else if (e[j] === close && --d === 0) break; }
      if (c === "[") ty = ty.array ? { owner: ty.owner, array: false, promise: false } : NONE;
      i = j + 1;
      continue;
    }
    return NONE;
  }
  if (awaited) ty = { ...ty, promise: false };
  return ty.promise ? NONE : { owner: ty.owner, array: ty.array, promise: false };
}

/** A variable's type: a global, `const/let/var x = …` or `for (const x of …)` before pos. */
function varType(code: string, name: string, pos: number, depth: number): Ty {
  const before = code.slice(0, pos);
  const id = name.replace(/\$/g, "\\$");
  let best = -1, ty: Ty = NONE;
  const assign = new RegExp(`(?:\\b(?:const|let|var)\\s+|(?:^|[;\\n{]\\s*))${id}\\s*=(?!=)([^;\\n]*)`, "g");
  for (let m; (m = assign.exec(before));) {
    if (m.index > best) { best = m.index; ty = typeOfExpr(code, m[1], m.index, depth + 1); }
  }
  const forOf = new RegExp(`\\bfor\\s*\\(\\s*(?:const|let|var)\\s+${id}\\s+of\\s+([^)]*(?:\\([^)]*\\))?[^)]*)\\)`, "g");
  for (let m; (m = forOf.exec(before));) {
    if (m.index > best) {
      best = m.index;
      const t = typeOfExpr(code, m[1], m.index, depth + 1);
      ty = t.array ? { owner: t.owner, array: false, promise: false } : NONE;
    }
  }
  if (best < 0 && GLOBALS[name]) return GLOBALS[name];
  return ty;
}

/** Names the code declares before pos (for completion with no "."). */
function declared(code: string, pos: number): string[] {
  const out = new Set<string>();
  const re = /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)|\bfor\s*\(\s*(?:const|let|var)\s+([A-Za-z_$][\w$]*)/g;
  for (let m; (m = re.exec(code.slice(0, pos)));) out.add(m[1] ?? m[2]);
  return [...out];
}

const item = (x: ApiMember): CompItem => ({ name: x.name, label: shortSig(x), doc: x.doc, kind: x.kind, member: x });

/** Ranks matches: starts with the prefix first (in table order), then contains it. */
function filter(items: CompItem[], prefix: string) {
  const p = prefix.toLowerCase();
  if (!p) return items;
  const starts = items.filter(x => x.name.toLowerCase().startsWith(p));
  const has = items.filter(x => !x.name.toLowerCase().startsWith(p) && x.name.toLowerCase().includes(p));
  return [...starts, ...has];
}

/**
 * What to offer at `pos`. `force` (Ctrl+Space) also lists names with no "." before them. Null when
 * there is nothing to offer (in a string or comment, after an unknown object, or nothing matches).
 */
export function completeAt(code: string, pos: number, force = false): Completion | null {
  if (contextAt(code, pos) !== "code") return null;
  const pm = /[A-Za-z_$][\w$]*$/.exec(code.slice(Math.max(0, pos - 80), pos));
  const prefix = pm ? pm[0] : "";
  const from = pos - prefix.length;
  let to = pos;
  while (to < code.length && /[\w$]/.test(code[to])) to++;
  let k = from;
  while (k > 0 && /[ \t]/.test(code[k - 1])) k--;
  if (code[k - 1] === ".") {
    if (/\d$/.test(code.slice(0, k - 1))) return null;
    const dot = code[k - 2] === "?" ? k - 2 : k - 1;
    const start = chainStart(code, dot);
    if (start < 0) return null;
    const ty = typeOfExpr(code, code.slice(start, dot), start);
    if (!ty.owner || ty.array) return null;
    const items = filter(membersOf(ty.owner).map(item), prefix);
    return items.length ? { from, to, prefix, items, owner: ty.owner } : null;
  }
  if (!force && !prefix) return null;
  const globals = API.filter(x => x.owner === "global").map(item);
  const vars = declared(code, from).filter(n => !globals.some(g => g.name === n)).map(n => ({ name: n, label: n, doc: "", kind: "var" as const }));
  const items = filter([...globals, ...vars], prefix).filter(x => x.name !== prefix || force);
  return items.length && (force || prefix.length >= 1) ? { from, to, prefix, items, owner: null } : null;
}

/** The API call the caret is inside: its member and which argument (from 0). For the signature line. */
export function signatureAt(code: string, pos: number): { member: ApiMember; arg: number } | null {
  if (contextAt(code, pos) === "comment") return null;
  let depth = 0, arg = 0;
  for (let i = pos - 1; i >= 0 && pos - i < 2000; i--) {
    const c = code[i];
    if (c === ")" || c === "]" || c === "}") depth++;
    else if (c === "[" || c === "{") { if (depth === 0) return null; depth--; }
    else if (c === "(") {
      if (depth > 0) { depth--; continue; }
      const nm = /([A-Za-z_$][\w$]*)\s*$/.exec(code.slice(Math.max(0, i - 80), i));
      if (!nm) return null;
      const nameStart = i - nm[0].length;
      let k = nameStart;
      while (k > 0 && /[ \t\n]/.test(code[k - 1])) k--;
      if (code[k - 1] !== ".") {
        const g = API.find(x => x.owner === "global" && x.kind === "method" && x.name === nm[1]);
        return g ? { member: g, arg } : null;
      }
      const dot = code[k - 2] === "?" ? k - 2 : k - 1;
      const start = chainStart(code, dot);
      if (start < 0) return null;
      const ty = typeOfExpr(code, code.slice(start, dot), start);
      const mem = ty.owner && !ty.array ? membersOf(ty.owner).find(x => x.name === nm[1] && x.kind === "method") : undefined;
      return mem ? { member: mem, arg } : null;
    } else if (c === "," && depth === 0) arg++;
    else if (c === ";" && depth === 0) return null;
  }
  return null;
}

/** A method's parameter texts: "(a: T, b?: U): R" → ["a: T", "b?: U"]. */
export function paramsOf(x: ApiMember): string[] {
  if (x.kind !== "method") return [];
  const inner = x.sig.slice(1, x.sig.length - typeOf(x).length).replace(/\)\s*:\s*$/, "");
  const out: string[] = [];
  let depth = 0, cur = "";
  for (const c of inner) {
    if ("([{<".includes(c)) depth++;
    else if (")]}>".includes(c)) depth--;
    if (c === "," && depth === 0) { out.push(cur.trim()); cur = ""; } else cur += c;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
