// Voice while pointing (docs/FRS-ai.md 7.16, AIV8): spoken words go into the request box and every mark made while
// speaking goes in as [#n] beside the words said with it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Dictation, withRefs, joinText, voiceError, voiceLang, speechCtor, type Recognizer } from "../../src/ai/visual/voice";

class Fake implements Recognizer {
  static last: Fake | null = null;
  static fail = false;
  lang = ""; continuous = false; interimResults = false;
  onresult: Recognizer["onresult"] = null;
  onerror: Recognizer["onerror"] = null;
  onend: Recognizer["onend"] = null;
  started = false; aborted = false;
  constructor() { Fake.last = this; }
  start() { if (Fake.fail) throw new Error("busy"); this.started = true; }
  stop() { this.onend?.(); }
  abort() { this.aborted = true; }
  /** Results from `from` on: [text, final]. */
  say(from: number, rs: [string, boolean][], before: [string, boolean][] = []) {
    const all = [...before, ...rs].map(([t, f]) => ({ isFinal: f, 0: { transcript: t } }));
    this.onresult?.({ resultIndex: from, results: all });
  }
}

type M = { n: number };
function setup(typed = "") {
  const log: { text: string; hearing: boolean }[] = [], states: [boolean, string][] = [];
  const d = new Dictation<M>(Fake, {
    text: (text, hearing) => log.push({ text, hearing }),
    state: (on, why) => states.push([on, why]),
    numberOf: m => m.n,
  }, () => "en");
  assert.equal(d.start(typed), true);
  return { d, log, states, rec: Fake.last!, now: () => log[log.length - 1] };
}

test("AT-AIV8-1 references go after the word said with the mark, before its punctuation", () => {
  assert.equal(withRefs("a hole here", []), "a hole here");
  assert.equal(withRefs("a hole here, and here", [{ n: 1, at: 3 }, { n: 2, at: 5 }]), "a hole here [#1], and here [#2]");
  assert.equal(withRefs("here", [{ n: 1, at: 0 }, { n: 2, at: 0 }]), "here [#1] [#2]", "two marks at one place keep their order");
  assert.equal(withRefs("hole", [{ n: 3, at: 9 }]), "hole [#3]", "never past the end");
  assert.equal(withRefs("  ", [{ n: 1, at: 0 }]), "[#1]", "no words: the reference alone");
  assert.equal(joinText("make ", " a hole"), "make a hole");
  assert.equal(joinText("", "x"), "x");
});

test("AT-AIV8-2 words are added after the typed text; marks follow the words being heard", () => {
  const { d, log, states, rec, now } = setup("Fillet the top.");
  assert.equal(rec.lang, "en-US");
  assert.ok(rec.continuous && rec.interimResults && rec.started);
  assert.deepEqual(states, [[true, ""]]);
  assert.equal(now().text, "Fillet the top.");
  rec.say(0, [["a hole here", false]]);
  assert.deepEqual(now(), { text: "Fillet the top. a hole here", hearing: true });
  d.point({ n: 1 });
  assert.equal(now().text, "Fillet the top. a hole here [#1]");
  rec.say(0, [["a hole here and here", false]]);
  d.point({ n: 2 });
  rec.say(0, [["a hole here and here", true]]);
  assert.deepEqual(now(), { text: "Fillet the top. a hole here [#1] and here [#2]", hearing: false });
  // The next result: a mark made before its words lands after its first word.
  d.point({ n: 3 });
  rec.say(1, [["and a slot", true]], [["a hole here and here", true]]);
  assert.equal(now().text, "Fillet the top. a hole here [#1] and here [#2] and [#3] a slot");
  assert.ok(log.length > 3);
  assert.equal(d.listening, true);
});

test("AT-AIV8-3 a renumbered mark shows its new number; a removed one drops out", () => {
  const { d, rec, now } = setup();
  const a = { n: 1 }, b = { n: 2 };
  rec.say(0, [["here and here", false]]);
  d.point(a);
  rec.say(0, [["here and here more", false]]);
  d.point(b);
  a.n = 0; b.n = 1; // the first mark was removed; the second is now #1
  rec.say(0, [["here and here more", true]]);
  assert.equal(now().text, "here and here more [#1]");
});

test("AT-AIV8-4 the browser stopping keeps what was heard and says why", () => {
  const { d, states, rec, now } = setup("x");
  rec.say(0, [["a slot", false]]);
  d.point({ n: 1 });
  rec.onerror?.({ error: "no-speech" });
  assert.equal(d.listening, false);
  assert.deepEqual(states[states.length - 1], [false, "Heard nothing. Press Speak and try again"]);
  assert.equal(now().text, "x a slot [#1]");
  d.point({ n: 2 });
  assert.equal(now().text, "x a slot [#1]", "marks after the end are not tied");
  assert.equal(rec.onresult, null, "no more results are taken");
});

test("AT-AIV8-5 Stop keeps words still being heard; it never restarts itself", () => {
  const { d, states, rec, now } = setup();
  rec.say(0, [["round the", false]]);
  d.stop();
  assert.equal(rec.aborted, true);
  assert.equal(now().text, "round the");
  assert.deepEqual(states[states.length - 1], [false, ""]);
  assert.equal(d.start("round the"), true, "a new session starts after the text kept");
  const r2 = Fake.last!;
  assert.notEqual(r2, rec);
  r2.onend?.();
  assert.equal(d.listening, false);
});

test("AT-AIV8-6 no recognizer, a failed start and the error texts", () => {
  const states: [boolean, string][] = [];
  const host = { text: () => {}, state: (on: boolean, why: string) => states.push([on, why]), numberOf: () => 0 };
  const none = new Dictation(null, host, () => "en");
  assert.equal(none.supported, false);
  assert.equal(none.start(""), false);
  Fake.fail = true;
  const d = new Dictation(Fake, host, () => "ru");
  assert.equal(d.start(""), false);
  Fake.fail = false;
  assert.equal(Fake.last!.lang, "ru-RU");
  assert.deepEqual(states, [[false, "Speech could not be turned into text"]]);
  assert.equal(speechCtor({}), null);
  assert.equal(speechCtor({ webkitSpeechRecognition: Fake }), Fake);
  assert.equal(voiceLang("en"), "en-US");
  assert.match(voiceError("not-allowed"), /microphone is blocked/);
  assert.equal(voiceError("aborted"), "");
  assert.equal(voiceError("whatever"), "Speech could not be turned into text");
});
