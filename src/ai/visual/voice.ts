// Voice while pointing (docs/FRS-ai.md 7.16, AIV8): the request is spoken into the request box through the browser's
// speech recognition, and every mark made on the model while speaking is tied to the words said at that moment as
// [#n], so "a hole here, here and here" with three clicks reads "a hole here [#1], here [#2] and here [#3]".
// Pure parts and the Dictation state machine; no i18n here (unit tests run in node). Messages are English keys.

/** The parts of the browser's SpeechRecognition the dictation uses. */
export interface Recognizer {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
export type RecognizerCtor = new () => Recognizer;

/** The browser's speech recognition, or null where there is none (Firefox, the desktop app on Linux). */
export function speechCtor(w: unknown = typeof window === "undefined" ? undefined : window): RecognizerCtor | null {
  const o = w as { SpeechRecognition?: RecognizerCtor; webkitSpeechRecognition?: RecognizerCtor } | undefined;
  return o?.SpeechRecognition ?? o?.webkitSpeechRecognition ?? null;
}

/** The language to listen for: the interface's. */
export const voiceLang = (ui: string) => ui === "ru" ? "ru-RU" : "en-US";

/** Why listening stopped, as an English key the panel translates; "" = no message. */
export function voiceError(code: string): string {
  switch (code) {
    case "not-allowed": case "service-not-allowed": return "The microphone is blocked for this page. Allow it in the browser's site settings and try again";
    case "audio-capture": return "No microphone was found";
    case "network": return "The browser's speech service could not be reached";
    case "no-speech": return "Heard nothing. Press Speak and try again";
    case "language-not-supported": return "The speech service does not take this language";
    case "aborted": return "";
    default: return "Speech could not be turned into text";
  }
}

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean);

/** Joins two pieces of text with one space, none at the joins' ends. */
export function joinText(a: string, b: string): string {
  const x = a.replace(/\s+$/, ""), y = b.replace(/^\s+/, "");
  return !x ? y : !y ? x : `${x} ${y}`;
}

/**
 * Puts mark references into a finished piece of speech. Each `at` = the words heard of this piece when the mark was
 * made: the reference goes after the last word heard then (after the first word when none was), never past the end,
 * so it stays where the box showed it while the words were still being heard.
 * Several marks at one place keep their order: "here [#1] [#2]".
 */
export function withRefs(text: string, refs: { n: number; at: number }[]): string {
  const ws = words(text);
  if (!refs.length) return ws.join(" ");
  if (!ws.length) return refs.map(r => `[#${r.n}]`).join(" ");
  const after = new Map<number, number[]>();
  for (const r of refs) {
    const k = Math.min(ws.length, Math.max(1, r.at));
    after.set(k, [...(after.get(k) ?? []), r.n]);
  }
  const out: string[] = [];
  ws.forEach((w, i) => {
    const ns = after.get(i + 1);
    if (!ns) { out.push(w); return; }
    // The reference follows the word but goes before its comma or full stop: "here [#1],".
    const m = /^(.*?)([,.;:!?…]+)$/.exec(w);
    const tags = ns.map(n => `[#${n}]`).join(" ");
    out.push(m && m[1] ? `${m[1]} ${tags}${m[2]}` : `${w} ${tags}`);
  });
  return out.join(" ");
}

/** A mark made while listening; `n` is read when the words it goes with are final (marks renumber on removal). */
export interface Pointed<M> { mark: M; at: number }

export interface DictationHost<M> {
  /** What the request box shows now (the text typed before, what was said, the words still being heard). */
  text(shown: string, hearing: boolean): void;
  /** Listening started or stopped; `why` = an English message key, "" = none. */
  state(listening: boolean, why: string): void;
  /** The number a mark has now, or 0 when it is gone. */
  numberOf(m: M): number;
}

/**
 * One listening session at a time. Words said are added after the text the box held when listening began; marks
 * made meanwhile go in as [#n] beside the words said with them. It never restarts itself: when the browser stops
 * listening (silence, an error, the tab hidden), it stays stopped and says so.
 */
export class Dictation<M> {
  private rec: Recognizer | null = null;
  private base = "";
  /** Final pieces, references in place. */
  private said: string[] = [];
  /** Words heard but not final yet, by result index. */
  private hearing = new Map<number, string>();
  /** Marks made while a result was being heard, by result index. */
  private points = new Map<number, Pointed<M>[]>();
  private last = 0;
  listening = false;

  constructor(private make: RecognizerCtor | null, private host: DictationHost<M>, private lang: () => string) {}

  get supported() { return !!this.make; }

  /** Starts listening after `typed` (what the box holds); false when the browser has no speech recognition. */
  start(typed: string): boolean {
    if (!this.make || this.listening) return false;
    const r = new this.make();
    r.lang = voiceLang(this.lang());
    r.continuous = true;
    r.interimResults = true;
    r.onresult = e => this.result(e);
    r.onerror = e => this.end(voiceError(e.error));
    r.onend = () => this.end("");
    this.rec = r;
    this.base = typed;
    this.said = []; this.hearing.clear(); this.points.clear(); this.last = 0;
    this.listening = true;
    try { r.start(); }
    catch { this.rec = null; this.listening = false; this.host.state(false, "Speech could not be turned into text"); return false; }
    this.host.state(true, "");
    this.show();
    return true;
  }

  /** Stops listening; words still being heard are kept as they are. */
  stop() {
    if (!this.rec) return;
    const r = this.rec;
    this.end("");
    try { r.abort(); } catch { /* already stopped */ }
  }

  /** A mark made on the model: tied to the words being heard now (or to the end of what was said). */
  point(m: M) {
    if (!this.listening) return;
    const k = this.hearing.size ? Math.max(...this.hearing.keys()) : this.last;
    const at = words(this.hearing.get(k) ?? "").length;
    this.points.set(k, [...(this.points.get(k) ?? []), { mark: m, at }]);
    this.show();
  }

  /** The text the box should hold now. */
  shown(): string {
    let s = this.base;
    for (const p of this.said) s = joinText(s, p);
    const keys = [...new Set([...this.hearing.keys(), ...this.points.keys()])].sort((a, b) => a - b);
    for (const k of keys) s = joinText(s, this.piece(this.hearing.get(k) ?? "", k));
    return s;
  }

  private piece(text: string, k: number) {
    const refs = (this.points.get(k) ?? []).map(p => ({ n: this.host.numberOf(p.mark), at: p.at })).filter(r => r.n > 0);
    return withRefs(text, refs);
  }

  private result(e: Parameters<NonNullable<Recognizer["onresult"]>>[0]) {
    if (!this.listening) return;
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i], text = r[0].transcript;
      if (r.isFinal) {
        this.said.push(this.piece(text, i));
        this.hearing.delete(i); this.points.delete(i);
        this.last = i + 1;
      }
      else this.hearing.set(i, text);
    }
    this.show();
  }

  private end(why: string) {
    if (!this.listening) return;
    // What was still being heard, and marks with no words yet, stay in the text.
    const keys = [...new Set([...this.hearing.keys(), ...this.points.keys()])].sort((a, b) => a - b);
    for (const k of keys) this.said.push(this.piece(this.hearing.get(k) ?? "", k));
    this.hearing.clear(); this.points.clear();
    this.listening = false;
    const r = this.rec;
    this.rec = null;
    if (r) { r.onresult = null; r.onerror = null; r.onend = null; }
    this.show();
    this.host.state(false, why);
  }

  private show() { this.host.text(this.shown(), this.hearing.size > 0); }
}
