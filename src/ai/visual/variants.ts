// Variants side by side (docs/FRS-ai.md 7.8, AIV4): "give me 3 options" asks the model for several whole macros at once,
// each is built and checked on its own, and the panel shows a small picture of each to compare and pick. Pure.
import { extractScript, repairMessage, type Failure } from "../prompt";
import type { ChatMessage } from "../providers";
import type { LoopDeps } from "../loop";
import type { PartDoc } from "../../model/types";

export const MIN_VARIANTS = 2;
export const MAX_VARIANTS = 4;

const NUM: Record<string, number> = {
  two: 2, three: 3, four: 4, couple: 2,
  "два": 2, "две": 2, "двух": 2, "три": 3, "трёх": 3, "трех": 3, "четыре": 4, "четырёх": 4, "четырех": 4,
};
const EN_NOUN = "(?:options?|variants?|versions?|alternatives?|ideas?|ways?|designs?|choices?)";
const RU_NOUN = "(?:вариант[а-я]*|верси[а-я]*|альтернатив[а-я]*|иде[а-я]*|способ[а-я]*)";

/** How many variants a request asks for: 2 to 4, else 0 ("give me 3 options", "a couple of versions", "три варианта"). */
export function variantCount(text: string): number {
  const s = text.toLowerCase().replace(/ё/g, "е");
  const word = "(\\d+|two|three|four|couple(?: of)?|два|две|двух|три|трех|четыре|четырех)";
  const m = s.match(new RegExp(`(?:^|[^\\p{L}\\d])${word}\\s+(?:(?:different|other|distinct|alternative|possible|design|разны[а-я]*|других|возможны[а-я]*)\\s+)?(${EN_NOUN}|${RU_NOUN})(?![\\p{L}])`, "u"));
  if (!m) return 0;
  const n = /^\d+$/.test(m[1]) ? Number(m[1]) : NUM[m[1].replace(/ of$/, "")] ?? 0;
  return n >= MIN_VARIANTS && n <= MAX_VARIANTS ? n : 0;
}

/** What the system prompt adds for n variants. */
export function variantPrompt(n: number): string {
  return `\n\nThe user asks for ${n} options to compare. Answer with exactly ${n} options, each one as a line "Option k: <short title, at most 6 words>" followed by its own fenced \`\`\`js block. Each block is a whole macro that starts from the open part (or makes a new part when none is open) and does not depend on the other options. Make the options clearly different in shape or approach, not only in one size. Put sizes in global variables, as always.`;
}

export interface VariantText { title: string; script: string }

/** The options in an answer: "Option k: title" (or "Вариант k") lines each followed by a code block, in order. */
export function extractVariants(answer: string): VariantText[] {
  const head = /^[ \t>*#_-]*(?:\*\*)?(?:option|variant|version|вариант|версия)\s*(\d+)\s*[:.)—–-]?\s*(.*)$/gim;
  const marks = [...answer.matchAll(head)];
  const out: VariantText[] = [];
  if (marks.length) {
    for (let i = 0; i < marks.length; i++) {
      const from = marks[i].index! + marks[i][0].length, to = i + 1 < marks.length ? marks[i + 1].index! : answer.length;
      const script = extractScript(answer.slice(from, to));
      if (!script) continue;
      const title = marks[i][2].replace(/\*\*|__|`/g, "").replace(/[:.\s]+$/, "").trim().slice(0, 60);
      out.push({ title: title || `Option ${out.length + 1}`, script });
    }
    if (out.length) return out;
  }
  // No headings: every code block is one option.
  const blocks = [...answer.matchAll(/```[ \t]*([A-Za-z]*)[^\n]*\n([\s\S]*?)```/g)].filter(b => !b[1] || /^(js|javascript|ts|typescript|mjs)$/i.test(b[1]));
  return blocks.map((b, i) => ({ title: `Option ${i + 1}`, script: b[2].trim() }));
}

export interface Variant {
  title: string;
  script: string;
  ok: boolean;
  doc?: PartDoc;
  isNew?: boolean;
  volume?: number;
  picture?: string | null;
  error?: string;
  tries: number;
}

export interface VariantsResult {
  ok: boolean;
  variants: Variant[];
  /** The words before the first option. */
  note: string;
  stopped?: boolean;
  error?: string;
  history: ChatMessage[];
}

export interface VariantDeps extends LoopDeps {
  /** A small picture of the checked doc (the last check's build), null when none can be made. */
  picture?(doc: PartDoc): string | null;
  /** One option is done (for the stage line). */
  onVariant?(k: number, n: number): void;
}

const aborted = (s?: AbortSignal) => !!s?.aborted;

/**
 * One chat for all options, then each one runs and is checked on its own; a failing option gets one repair of its own
 * (FR-AIV-031). Ok when at least one option built.
 */
export async function assistVariants(messages: ChatMessage[], n: number, d: VariantDeps): Promise<VariantsResult> {
  const convo = [...messages];
  const stop = (variants: Variant[] = []): VariantsResult => ({ ok: false, variants, note: "", stopped: true, error: "Stopped", history: convo });
  d.onStage?.("write", 0);
  if (aborted(d.signal)) return stop();
  let answer: string;
  try { answer = await d.chat(convo, d.signal); } catch (e) {
    if (aborted(d.signal) || (e as Error).name === "AbortError") return stop();
    throw e;
  }
  convo.push({ role: "assistant", content: answer });
  const i0 = answer.search(/^[ \t>*#_-]*(?:\*\*)?(?:option|variant|version|вариант|версия)\s*\d/im);
  const cut = answer.indexOf("```");
  const note = answer.slice(0, Math.min(i0 < 0 ? Infinity : i0, cut < 0 ? Infinity : cut)).trim().slice(0, 400);
  const texts = extractVariants(answer).slice(0, n);
  if (!texts.length) return { ok: false, variants: [], note, error: "The answer has no JavaScript code block.", history: convo };
  const out: Variant[] = [];
  const most = d.repairs ?? 1;
  for (let k = 0; k < texts.length; k++) {
    let { script } = texts[k];
    const v: Variant = { title: texts[k].title, script, ok: false, tries: 0 };
    let failure: Failure | undefined;
    for (let t = 0; t <= most; t++) {
      if (aborted(d.signal)) return stop(out);
      v.tries = t + 1;
      if (t) {
        d.onStage?.("repair", t);
        let fixed: string;
        try { fixed = await d.chat([...convo, { role: "user", content: `${repairMessage(script, failure!)}\nThis is option ${k + 1} ("${v.title}") only: answer with that one script.` }], d.signal); } catch (e) {
          if (aborted(d.signal) || (e as Error).name === "AbortError") return stop(out);
          throw e;
        }
        script = extractScript(fixed);
        v.script = script || v.script;
        if (!script) { failure = { error: "The answer has no JavaScript code block." }; continue; }
      }
      d.onStage?.("run", t);
      const r = await d.run(script, d.signal);
      if (r.stopped || aborted(d.signal)) return stop(out);
      if (!r.ok || !r.doc) { failure = { error: r.error ?? "The script made no part.", line: r.line ?? undefined }; continue; }
      d.onStage?.("check", t);
      const c = await d.check(r.doc);
      if (aborted(d.signal)) return stop(out);
      if (!c.ok) { failure = { error: "Some features failed to build.", failed: c.errors }; continue; }
      if (!(c.volume > 0)) { failure = { error: "The part has no solid: the volume is 0." }; continue; }
      Object.assign(v, { ok: true, doc: r.doc, isNew: r.isNew, volume: c.volume, picture: d.picture?.(r.doc) ?? null, error: undefined });
      break;
    }
    if (!v.ok) v.error = failure?.error;
    out.push(v);
    d.onVariant?.(k + 1, texts.length);
  }
  const ok = out.some(v => v.ok);
  return { ok, variants: out, note, error: ok ? undefined : out[out.length - 1]?.error, history: convo };
}
