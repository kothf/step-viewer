// Vault smart search (FRS-ai AI11, FR-AI-090..093): a plain sentence, English or Russian, read by rules into the
// vault's search conditions, one chip per condition so each can be taken off. Pure: no DOM, no vault, no network.
// The model fallback (Ask the Assistant) only builds its prompt and checks its JSON answer here.

import type { SearchQuery } from "../pdm/vault";
import { RELEASED, WIP, REVIEW, OBSOLETE, CHANGE } from "../pdm/workflow";
import { norm, stem, wordsOf } from "../pdm/words";

/** One condition read from the sentence. `q` is its part of the search. */
export interface QueryChip {
  key: string;
  t: "kind" | "state" | "co" | "rev" | "date" | "field" | "uses" | "word" | "content";
  /** The value as typed (or the kind / state / user name). */ v?: string;
  /** Card field (field, uses). */ f?: string;
  /** A check-out chip for the user themselves. */ me?: boolean;
  /** Date chips: how it was said, and the local dates it covers (YYYY-MM-DD, b inclusive). */ span?: DateSpan; a?: string; b?: string; n?: number;
  q: SearchQuery;
}
export type DateSpan = "today" | "yesterday" | "thisweek" | "lastweek" | "thismonth" | "lastmonth" | "days" | "range" | "since" | "before" | "day";

/** A card field and the names it may be called by in the sentence (its translation). */
export interface FieldName { name: string; alias?: string[] }
/** A card value some vault file has, with other names for it (a material's Russian name). */
export interface FieldValue { field: string; value: string; alias?: string[] }

export interface VaultContext {
  now: Date;
  user: string;
  /** Lifecycle state names of the vault's workflow, as stored. */ states: string[];
  /** Other names a state may be called by (its shown name and translation), by stored name. */ stateAlias?: Record<string, string[]>;
  fields: FieldName[];
  /** Values present in the vault, most used first. */ values: FieldValue[];
  /** Kinds of the vault's files (vault.ts kindOf). */ kinds: string[];
}

const KIND_RE: [string, RegExp][] = [
  ["part", /^(parts?|детал\p{L}*)$/u],
  ["assembly", /^(assembl(y|ies)|asm|сборк\p{L}*|сборок|сборка)$/u],
  ["drawing", /^(drawings?|черт[её]ж\p{L}*)$/u],
  ["STEP", /^(steps?|stp)$/],
  ["PDF", /^pdfs?$/],
  ["DXF", /^dxfs?$/],
  ["image", /^(images?|pictures?|photos?|pngs?|jpe?gs?|картинк\p{L}*|изображени\p{L}*|фото\p{L}*)$/u],
  ["spreadsheet", /^(spreadsheets?|csvs?|xlsx|таблиц\p{L}*)$/u],
];
/** Plain words for the default states, matched on whole tokens (several tokens = a phrase). */
const STATE_WORDS: [string, RegExp[][]][] = [
  [RELEASED, [[/^releas(ed|e)$/], [/^выпущен\p{L}*$/u], [/^выпуск$/], [/^утвержд[её]н\p{L}*$/u]]],
  [WIP, [[/^drafts?$/], [/^wip$/], [/^in$/, /^work$/], [/^черновик\p{L}*$/u], [/^в$/, /^работе$/]]],
  [REVIEW, [[/^in$/, /^review$/], [/^on$/, /^review$/], [/^review(ed)?$/], [/^на$/, /^(проверке|согласовании)$/], [/^провер\p{L}*$/u]]],
  [OBSOLETE, [[/^obsolete$/], [/^устаревш\p{L}*$/u], [/^аннулир\p{L}*$/u]]],
  [CHANGE, [[/^change$/, /^pending$/], [/^pending$/, /^changes?$/], [/^на$/, /^изменении$/]]],
];
const MONTHS: RegExp[] = [
  /^(jan(uary)?|январ\p{L}*)$/u, /^(feb(ruary)?|феврал\p{L}*)$/u, /^(mar(ch)?|март\p{L}*)$/u, /^(apr(il)?|апрел\p{L}*)$/u,
  /^(may|ма[йяе])$/, /^(june?|июн\p{L}*)$/u, /^(july?|июл\p{L}*)$/u, /^(aug(ust)?|август\p{L}*)$/u,
  /^(sep(t(ember)?)?|сентябр\p{L}*)$/u, /^(oct(ober)?|октябр\p{L}*)$/u, /^(nov(ember)?|ноябр\p{L}*)$/u, /^(dec(ember)?|декабр\p{L}*)$/u,
];
const STOP = new Set(("a an the and or all any of from for to in on at is are was were be that which who whose show find list give me files file documents document "
  + "changed modified edited updated saved made created latest recent recently with by my some these those "
  + "и или все всех из в во на с со по для от до к что которые который которая покажи найди найти файлы файл файлов документы "
  + "изменены изменен изменена изменено измененные изменённые измененный изменённый сделанные сохранены последние мне").split(" "));
const WITH_RE = /^(with|containing|contains|contain|using|uses|use|includes?|including|holding|holds|содержащ\p{L}*|включающ\p{L}*|использующ\p{L}*|с|со)$/u;
/** Common material words across languages, so "алюминий" finds "Aluminium 6061". */
const SAME_WORDS: string[][] = [
  ["aluminium", "aluminum", "алюмини"], ["steel", "стал"], ["stainless", "нержав"], ["brass", "латун"], ["copper", "мед"],
  ["bronze", "бронз"], ["titanium", "титан"], ["plastic", "пластик", "пластмасс"], ["nylon", "нейлон", "полиамид"], ["rubber", "резин"],
  ["wood", "древесин", "дерев"], ["glass", "стекл"], ["cast", "чугун"], ["iron", "желез"],
];

interface Tok { w: string; n: string; quoted?: boolean; used?: boolean }

function tokens(text: string): Tok[] {
  const out: Tok[] = [];
  const re = /"([^"]+)"|«([^»]+)»|“([^”]+)”|„([^“”]+)[“”]|(\S+)/g;
  for (const m of text.matchAll(re)) {
    const q = m[1] ?? m[2] ?? m[3] ?? m[4];
    if (q !== undefined) { if (q.trim()) out.push({ w: q.trim(), n: norm(q.trim()), quoted: true }); continue; }
    const raw = m[5].replace(/^[([{,;:!?.]+|[)\]},;:!?.]+$/g, "");
    if (!raw) continue;
    // "checked-out", "in-review": two words; dates and part numbers keep their dashes.
    const parts = /^\p{L}+(-\p{L}+)+$/u.test(raw) ? raw.split("-") : [raw];
    for (const p of parts) out.push({ w: p, n: norm(p) });
  }
  return out;
}

type Pat = string | RegExp | ((t: Tok) => boolean);
const fits = (t: Tok | undefined, p: Pat) => !!t && !t.used && !t.quoted && (typeof p === "string" ? t.n === p : p instanceof RegExp ? p.test(t.n) : p(t));

/** Local date YYYY-MM-DD. */
export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const day = (y: number, m: number, d: number) => new Date(y, m, d);
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

function dateOf(n: string): Date | null {
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(n);
  if (m) return valid(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(n);
  if (m) return valid(+m[3], +m[2], +m[1]);
  return null;
}
function valid(y: number, mo: number, d: number) {
  const x = day(y, mo - 1, d);
  return x.getFullYear() === y && x.getMonth() === mo - 1 && x.getDate() === d ? x : null;
}

/** A date chip covering [from, until) local days. */
function dateChip(span: DateSpan, from: Date | null, until: Date | null, n?: number): Omit<QueryChip, "key"> {
  const q: SearchQuery = {};
  if (from) q.from = from.toISOString();
  if (until) q.until = until.toISOString();
  return { t: "date", span, a: from ? ymd(from) : undefined, b: until ? ymd(addDays(until, -1)) : undefined, n, q };
}

/** Reads a sentence into chips (FR-AI-090). Words it cannot place become word chips. */
export function parseVaultQuery(text: string, ctx: VaultContext): QueryChip[] {
  const ts = tokens(text);
  const chips: QueryChip[] = [];
  let k = 0;
  // Each chip keeps where its words start, so the chips read in the sentence's order.
  let pos = 0;
  const place = new Map<QueryChip, number>();
  const add = (c: Omit<QueryChip, "key">) => { const x = { ...c, key: `${c.t}${k++}` }; chips.push(x); place.set(x, pos); };
  const at = (i: number, pats: Pat[]) => pats.every((p, j) => fits(ts[i + j], p));
  const use = (i: number, n: number) => { pos = i; for (let j = 0; j < n; j++) ts[i + j].used = true; };
  /** Tries each phrase at every place; `then` gets the start and the phrase's length. */
  const scan = (pats: Pat[][], then: (i: number, n: number, which: number) => boolean | void) => {
    for (let i = 0; i < ts.length; i++) for (let w = 0; w < pats.length; w++) if (at(i, pats[w]) && then(i, pats[w].length, w) !== false) break;
  };
  const now = ctx.now, today = day(now.getFullYear(), now.getMonth(), now.getDate());
  const monday = addDays(today, -((today.getDay() + 6) % 7));

  // Card fields named with their value: "material steel", "project «gearbox»" (before kinds: "part number 12").
  const fieldPats = ctx.fields.flatMap(f => [f.name, ...(f.alias ?? [])].map(nm => ({ f: f.name, words: wordsOf(nm) }))).filter(x => x.words.length).sort((a, b) => b.words.length - a.words.length);
  for (let i = 0; i < ts.length; i++) {
    for (const fp of fieldPats) {
      if (!fp.words.every((w, j) => fits(ts[i + j], x => x.n === w || stem(x.n) === stem(w)))) continue;
      const vi = i + fp.words.length, v = ts[vi];
      if (!v || v.used || (!v.quoted && STOP.has(v.n))) continue;
      use(i, fp.words.length + 1);
      add({ t: "field", f: fp.f, v: v.w, q: { fields: { [fp.f]: v.w } } });
      break;
    }
  }
  // Quoted text: inside the files.
  ts.forEach((x, i) => { if (x.quoted && !x.used) { use(i, 1); add({ t: "content", v: x.w, q: { content: x.w } }); } });

  // Dates.
  const rel: [Pat[], () => Omit<QueryChip, "key">][] = [
    [["today"], () => dateChip("today", today, null)], [["сегодня"], () => dateChip("today", today, null)],
    [["yesterday"], () => dateChip("yesterday", addDays(today, -1), today)], [["вчера"], () => dateChip("yesterday", addDays(today, -1), today)],
    [["this", "week"], () => dateChip("thisweek", monday, null)], [["на", "этой", "неделе"], () => dateChip("thisweek", monday, null)], [["этой", "неделе"], () => dateChip("thisweek", monday, null)], [["эта", "неделя"], () => dateChip("thisweek", monday, null)],
    [[/^(last|previous)$/, "week"], () => dateChip("lastweek", addDays(monday, -7), monday)], [["на", "прошлой", "неделе"], () => dateChip("lastweek", addDays(monday, -7), monday)], [["прошлой", "неделе"], () => dateChip("lastweek", addDays(monday, -7), monday)], [["прошлая", "неделя"], () => dateChip("lastweek", addDays(monday, -7), monday)],
    [["this", "month"], () => dateChip("thismonth", day(today.getFullYear(), today.getMonth(), 1), null)], [["в", "этом", "месяце"], () => dateChip("thismonth", day(today.getFullYear(), today.getMonth(), 1), null)], [["этом", "месяце"], () => dateChip("thismonth", day(today.getFullYear(), today.getMonth(), 1), null)],
    [[/^(last|previous)$/, "month"], () => dateChip("lastmonth", day(today.getFullYear(), today.getMonth() - 1, 1), day(today.getFullYear(), today.getMonth(), 1))], [["в", "прошлом", "месяце"], () => dateChip("lastmonth", day(today.getFullYear(), today.getMonth() - 1, 1), day(today.getFullYear(), today.getMonth(), 1))], [["прошлом", "месяце"], () => dateChip("lastmonth", day(today.getFullYear(), today.getMonth() - 1, 1), day(today.getFullYear(), today.getMonth(), 1))],
    [["past", "week"], () => dateChip("days", addDays(today, -6), null, 7)], [["за", "неделю"], () => dateChip("days", addDays(today, -6), null, 7)],
    [["past", "month"], () => dateChip("days", addDays(today, -29), null, 30)], [["за", "месяц"], () => dateChip("days", addDays(today, -29), null, 30)],
  ];
  scan(rel.map(r => r[0]), (i, n, w) => { use(i, n); add(rel[w][1]()); });
  const daysN = (n: number) => dateChip("days", addDays(today, -(n - 1)), null, n);
  scan([[/^(last|past)$/, /^\d+$/, /^days?$/], ["за", "последние", /^\d+$/, /^(дн\p{L}*|день)$/u], ["за", /^\d+$/, /^(дн\p{L}*|день)$/u], ["последние", /^\d+$/, /^(дн\p{L}*|день)$/u]], (i, n) => {
    const num = +ts.slice(i, i + n).find(x => /^\d+$/.test(x.n))!.n;
    if (num < 1 || num > 3660) return false;
    use(i, n); add(daysN(num));
  });
  const isDate = (t: Tok) => !!dateOf(t.n);
  scan([[/^(since|after|from|с|после|начиная)$/, isDate], [/^(before|until|till|до)$/, isDate]], (i, n, w) => {
    const d = dateOf(ts[i + 1].n)!;
    use(i, n);
    add(w === 0 ? dateChip("since", d, null) : dateChip("before", null, d));
  });
  // A month, with or without "in" and a year: the last such month not after this one.
  for (let i = 0; i < ts.length; i++) {
    const pre = fits(ts[i], /^(in|в|во)$/) ? 1 : 0;
    const mi = MONTHS.findIndex(re => fits(ts[i + pre], re));
    if (mi < 0) continue;
    // "may" alone is too common a word: only with "in" or a year.
    const yi = i + pre + 1, yt = ts[yi], year = fits(yt, /^(19|20)\d\d$/) ? +yt.n : null;
    if (mi === 4 && !pre && year === null && ts[i + pre].n === "may") continue;
    const y = year ?? (mi > today.getMonth() ? today.getFullYear() - 1 : today.getFullYear());
    use(i, pre + 1 + (year !== null ? 1 : 0));
    if (year !== null && fits(ts[yi + 1], /^(года?|г)$/)) use(yi + 1, 1);
    add(dateChip("range", day(y, mi, 1), day(y, mi + 1, 1)));
  }
  scan([[/^(in|в|во)$/, /^(19|20)\d\d$/], [/^(19|20)\d\d$/, /^(году|года|г)$/]], (i, n) => {
    const y = +ts.slice(i, i + n).find(x => /^\d{4}$/.test(x.n))!.n;
    use(i, n); if (fits(ts[i + n], /^(году|г)$/)) use(i + n, 1);
    add(dateChip("range", day(y, 0, 1), day(y + 1, 0, 1)));
  });
  ts.forEach((x, i) => { const d = !x.used && !x.quoted ? dateOf(x.n) : null; if (d) { use(i, 1); add(dateChip("day", d, addDays(d, 1))); } });

  // Checked out.
  const me = () => add({ t: "co", v: ctx.user, me: true, q: { checkedOutBy: ctx.user } });
  scan([["checked", "out", "by", /^(me|myself)$/], [/^(i|i've)$/, "checked", "out"], ["взятые", /^(мной|мною)$/], ["взяты", /^(мной|мною)$/], ["у", "меня"], ["locked", "by", "me"]], (i, n) => { use(i, n); me(); });
  scan([["checked", "out", "by", t => !STOP.has(t.n)], ["locked", "by", t => !STOP.has(t.n)], [/^взят\p{L}*$/u, t => !STOP.has(t.n) && /^\p{L}+$/u.test(t.n) && t.n !== "мной"]], (i, n) => {
    const who = ts[i + n - 1].w;
    use(i, n); add({ t: "co", v: who, q: { checkedOutBy: who } });
  });
  scan([["checked", "out"], ["locked"], [/^взят\p{L}*$/u], ["на", "редактировании"], [/^заблокирован\p{L}*$/u]], (i, n) => { use(i, n); add({ t: "co", q: { checkedOut: true } }); });
  scan([[/^(my|mine|мои|мой|моя|мое|моих|моё)$/]], i => { use(i, 1); if (!chips.some(c => c.t === "co")) me(); });

  // Revision.
  scan([[/^(rev|revision|ревизия|ревизии|ред|редакция|изм|изменение)$/, t => /^[\p{L}\p{N}.-]{1,6}$/u.test(t.w) && !STOP.has(t.n)]], i => {
    const v = ts[i + 1].w;
    use(i, 2); add({ t: "rev", v, q: { revision: v } });
  });

  // Lifecycle states: the vault's own names (and their shown / translated names) first, then plain words.
  const statePats: { s: string; pats: Pat[] }[] = [];
  for (const s of ctx.states) for (const nm of [s, ...(ctx.stateAlias?.[s] ?? [])]) { const w = wordsOf(nm); if (w.length) statePats.push({ s, pats: w }); }
  for (const [s, list] of STATE_WORDS) if (ctx.states.includes(s)) for (const p of list) statePats.push({ s, pats: p });
  statePats.sort((a, b) => b.pats.length - a.pats.length);
  scan(statePats.map(x => x.pats), (i, n, w) => {
    const s = statePats[w].s;
    use(i, n);
    if (!chips.some(c => c.t === "state" && c.v === s)) add({ t: "state", v: s, q: { states: [s] } });
  });

  // Kinds.
  ts.forEach((x, i) => {
    const kind = KIND_RE.find(([, re]) => fits(x, re))?.[0];
    if (!kind) return;
    use(i, 1);
    if (!chips.some(c => c.t === "kind" && c.v === kind)) add({ t: "kind", v: kind, q: { kinds: [kind] } });
  });

  // Card values a word stands for ("aluminium" → Material).
  const valueOf = (x: Tok) => (x.n.length < 3 || STOP.has(x.n) ? null : matchValue(x.n, ctx.values));
  const container = chips.some(c => c.t === "kind" && (c.v === "assembly" || c.v === "drawing"));

  // "with X": a file used inside; a card value there means files used inside with that value.
  scan([[WITH_RE, /^(a|an|the)$/, t => !STOP.has(t.n)], [WITH_RE, t => !STOP.has(t.n) && !WITH_RE.test(t.n)]], (i, n) => {
    const x = ts[i + n - 1], hit = valueOf(x);
    if (hit && !container) return false;
    use(i, n);
    add(hit ? { t: "uses", v: x.w, f: hit.field, q: { uses: [{ field: hit.field, value: hit.word }] } } : { t: "uses", v: x.w, q: { uses: [{ field: "", value: x.w }] } });
  });
  for (let i = 0; i < ts.length; i++) {
    const x = ts[i];
    if (x.used || x.quoted) continue;
    const hit = valueOf(x);
    if (!hit) continue;
    // Two words of one value ("stainless steel") make one condition.
    const nx = ts[i + 1], two = nx && !nx.used && !nx.quoted ? valueOf(nx) : null;
    if (two && two.field === hit.field && two.value === hit.value && hit.word !== two.word && norm(hit.value).includes(`${hit.word} ${two.word}`)) {
      use(i, 2); add({ t: "field", f: hit.field, v: `${x.w} ${nx.w}`, q: { fields: { [hit.field]: `${hit.word} ${two.word}` } } });
    } else { use(i, 1); add({ t: "field", f: hit.field, v: x.w, q: { fields: { [hit.field]: hit.word } } }); }
  }

  // The rest: words to find in names, card values and comments.
  ts.forEach((x, i) => { if (!x.used && !x.quoted && !STOP.has(x.n)) { use(i, 1); add({ t: "word", v: x.w, q: { words: [x.w] } }); } });
  return chips.sort((a, b) => place.get(a)! - place.get(b)!);
}

/** The card value a word stands for: a value word with the same stem or starting with it, or a word for the same thing. */
export function matchValue(word: string, values: FieldValue[]): { field: string; value: string; word: string } | null {
  const s = stem(word);
  const same = SAME_WORDS.find(g => g.some(x => s.startsWith(x) || x.startsWith(s) && s.length >= 4));
  for (const fv of values) {
    for (const w of wordsOf(fv.value)) {
      if (w.length < 3 && !/\d/.test(w)) continue;
      if (w === norm(word) || stem(w) === s || (s.length >= 4 && w.startsWith(s))) return { field: fv.field, value: fv.value, word: w };
    }
    for (const a of fv.alias ?? []) for (const w of wordsOf(a)) if (w === norm(word) || stem(w) === s || (s.length >= 4 && w.startsWith(s))) return { field: fv.field, value: fv.value, word: wordsOf(fv.value)[0] };
    if (same) { const w = wordsOf(fv.value).find(v => same.some(x => v.startsWith(x))); if (w) return { field: fv.field, value: fv.value, word: w }; }
  }
  return null;
}

/** The search the chips make together. */
export function queryOf(chips: QueryChip[]): SearchQuery {
  const q: SearchQuery = {};
  for (const { q: c } of chips) {
    if (c.kinds) q.kinds = [...(q.kinds ?? []), ...c.kinds];
    if (c.states) q.states = [...(q.states ?? []), ...c.states];
    if (c.checkedOutBy) q.checkedOutBy = c.checkedOutBy;
    if (c.checkedOut) q.checkedOut = true;
    if (c.revision) q.revision = c.revision;
    if (c.from && (!q.from || c.from > q.from)) q.from = c.from;
    if (c.until && (!q.until || c.until < q.until)) q.until = c.until;
    if (c.fields) q.fields = { ...(q.fields ?? {}), ...c.fields };
    if (c.uses) q.uses = [...(q.uses ?? []), ...c.uses];
    if (c.words) q.words = [...(q.words ?? []), ...c.words];
    if (c.content) q.content = q.content ? `${q.content} ${c.content}` : c.content;
  }
  return q;
}

export const withoutChip = (chips: QueryChip[], key: string) => chips.filter(c => c.key !== key);

/** Whether some words were not read as a condition (the Assistant may read them). */
export const hasLoose = (chips: QueryChip[]) => chips.some(c => c.t === "word");

export const KIND_NAMES: Record<string, string> = { part: "Part", assembly: "Assembly", drawing: "Drawing", STEP: "STEP", PDF: "PDF", DXF: "DXF", image: "Image", spreadsheet: "Spreadsheet", file: "Other file" };

/** A chip's words, through `tr` (the UI's t) and `state` (the UI's shown state name), with `date` for local dates. */
export function chipLabel(c: QueryChip, tr: (en: string, p?: Record<string, string | number>) => string, state: (s: string) => string, date: (ymd: string) => string): string {
  switch (c.t) {
    case "kind": return tr(KIND_NAMES[c.v!] ?? c.v!);
    case "state": return state(c.v!);
    case "co": return c.q.checkedOut ? tr("Checked out") : c.me ? tr("Checked out by me") : tr("Checked out by {v}", { v: c.v ?? "" });
    case "rev": return tr("Revision {v}", { v: c.v ?? "" });
    case "field": return tr("{f}: {v}", { f: tr(c.f ?? ""), v: c.v ?? "" });
    case "uses": return tr("Uses: {v}", { v: c.v ?? "" });
    case "word": return `“${c.v}”`;
    case "content": return tr("Inside: “{v}”", { v: c.v ?? "" });
    case "date": {
      const a = c.a ? date(c.a) : "", b = c.b ? date(c.b) : "";
      switch (c.span) {
        case "today": return tr("Changed today");
        case "yesterday": return tr("Changed yesterday");
        case "thisweek": return tr("Changed this week");
        case "lastweek": return tr("Changed last week, {a} to {b}", { a, b });
        case "thismonth": return tr("Changed this month");
        case "lastmonth": return tr("Changed last month, {a} to {b}", { a, b });
        case "days": return tr("Changed in the last {n} days", { n: c.n ?? 0 });
        case "since": return tr("Changed since {a}", { a });
        case "before": return tr("Changed before {b}", { b: c.b ? date(ymd(addDays(new Date(`${c.b}T00:00`), 1))) : "" });
        case "day": return tr("Changed on {a}", { a });
        default: return tr("Changed {a} to {b}", { a, b });
      }
    }
  }
}

/** The reader's context from the vault's files: card values most used first (long texts left out), with other names. */
export function contextFrom(files: { kind: string; state: string; card?: Record<string, string> }[], o: {
  now: Date; user: string; states: string[]; fields: string[];
  /** Other names of a state or a field (its shown name, its translation). */ alias?: (name: string) => string[];
  /** Other names of a card value (a material's Russian name). */ valueAlias?: (field: string, value: string) => string[];
}): VaultContext {
  const count = new Map<string, { field: string; value: string; n: number }>();
  for (const f of files) for (const [field, value] of Object.entries(f.card ?? {})) {
    const v = value.trim();
    if (!v || v.length > 40 || /^[\d\s.,-]+$/.test(v) || wordsOf(v).length > 4) continue;
    const key = `${field}\u0000${norm(v)}`, c = count.get(key);
    if (c) c.n++; else count.set(key, { field, value: v, n: 1 });
  }
  const values = [...count.values()].sort((a, b) => b.n - a.n).map(({ field, value }) => {
    const alias = o.valueAlias?.(field, value).filter(Boolean) ?? [];
    return alias.length ? { field, value, alias } : { field, value };
  });
  const alias = (s: string) => (o.alias?.(s) ?? []).filter(a => a && norm(a) !== norm(s));
  return {
    now: o.now, user: o.user, states: o.states,
    stateAlias: Object.fromEntries(o.states.map(s => [s, alias(s)])),
    fields: o.fields.map(name => ({ name, alias: alias(name) })),
    values, kinds: [...new Set(files.map(f => f.kind))],
  };
}

/**
 * The system prompt for Ask the Assistant (FR-AI-092): today's date, the vault's state, field and kind names.
 * Never file names, card values or contents: those stay on this computer.
 */
export function vaultPrompt(ctx: VaultContext): string {
  return [
    "You turn a person's request for files in a CAD vault into search conditions.",
    "Answer with one JSON object and nothing else, with any of these keys:",
    '{"kinds": [kind], "states": [state], "checkedOutByMe": true, "checkedOut": true, "revision": "B",',
    ' "from": "YYYY-MM-DD", "to": "YYYY-MM-DD" (both inclusive), "fields": {field: value}, "uses": [name of a file used inside],',
    ' "words": [words to find in names, card values or comments], "content": "text inside the files"}',
    `Today is ${ymd(ctx.now)} (${ctx.now.toLocaleDateString("en-GB", { weekday: "long" })}).`,
    `Kinds: ${(ctx.kinds.length ? ctx.kinds : Object.keys(KIND_NAMES)).join(", ")}.`,
    `States: ${ctx.states.map(s => withAlias(s, ctx.stateAlias?.[s])).join(", ")}.`,
    `Card fields: ${ctx.fields.map(f => withAlias(f.name, f.alias)).join(", ")}.`,
    "Use only these kinds, states and fields. Leave out what the request does not ask for. Keep values in the person's words.",
  ].join("\n");
}

/** A name with the other names it is shown by, as the prompt lists it: "Work in progress (shown as Draft)". */
function withAlias(name: string, other?: string[]): string {
  return other?.length ? `${name} (shown as ${other.join(" or ")})` : name;
}

/** What the Assistant's answer gave, as chips, and the parts of it that were left out (unknown names, bad dates). */
export function chipsFromJson(text: string, ctx: VaultContext): { chips: QueryChip[]; dropped: string[] } {
  const chips: QueryChip[] = [], dropped: string[] = [];
  let k = 0;
  const add = (c: Omit<QueryChip, "key">) => chips.push({ ...c, key: `a${c.t}${k++}` });
  const m = /\{[\s\S]*\}/.exec(text);
  let o: Record<string, unknown>;
  try { o = m ? JSON.parse(m[0]) : null; } catch { o = null as never; }
  if (!o || typeof o !== "object" || Array.isArray(o)) return { chips, dropped: ["answer"] };
  const str = (x: unknown) => (typeof x === "string" ? x.trim().slice(0, 80) : "");
  const list = (x: unknown) => (Array.isArray(x) ? x : x === undefined ? [] : [x]).map(str).filter(Boolean).slice(0, 8);
  const pick = (have: string[], v: string) => have.find(h => norm(h) === norm(v));
  for (const v of list(o.kinds)) { const kd = pick(Object.keys(KIND_NAMES), v); if (kd) add({ t: "kind", v: kd, q: { kinds: [kd] } }); else dropped.push(v); }
  const named = (name: string, other: string[] | undefined, v: string) => [name, ...(other ?? [])].some(h => norm(h) === norm(v));
  for (const v of list(o.states)) { const s = ctx.states.find(h => named(h, ctx.stateAlias?.[h], v)); if (s) add({ t: "state", v: s, q: { states: [s] } }); else dropped.push(v); }
  if (o.checkedOutByMe === true) add({ t: "co", v: ctx.user, me: true, q: { checkedOutBy: ctx.user } });
  else if (o.checkedOut === true) add({ t: "co", q: { checkedOut: true } });
  const rev = str(o.revision);
  if (rev && /^[\p{L}\p{N}.-]{1,6}$/u.test(rev)) add({ t: "rev", v: rev, q: { revision: rev } }); else if (rev) dropped.push(rev);
  const from = str(o.from) ? dateOf(str(o.from)) : null, to = str(o.to) ? dateOf(str(o.to)) : null;
  if (str(o.from) && !from) dropped.push(str(o.from));
  if (str(o.to) && !to) dropped.push(str(o.to));
  if (from || to) add(dateChip(from && to ? "range" : from ? "since" : "before", from, to ? addDays(to, 1) : null));
  if (o.fields && typeof o.fields === "object" && !Array.isArray(o.fields)) {
    for (const [f, val] of Object.entries(o.fields as Record<string, unknown>).slice(0, 8)) {
      const name = ctx.fields.find(x => named(x.name, x.alias, f))?.name, v = str(val);
      if (name && v) add({ t: "field", f: name, v, q: { fields: { [name]: v } } }); else dropped.push(f);
    }
  }
  for (const v of list(o.uses)) add({ t: "uses", v, q: { uses: [{ field: "", value: v }] } });
  for (const v of list(o.words)) add({ t: "word", v, q: { words: [v] } });
  const content = str(o.content);
  if (content) add({ t: "content", v: content, q: { content } });
  return { chips, dropped };
}
