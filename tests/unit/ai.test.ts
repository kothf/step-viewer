// AI assistant AI1 checks (docs/FRS-ai.md): provider requests, key storage, the try/repair loop, the reference bracket.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chatRequest, chatText, modelsRequest, modelIds, chat, ProviderError } from "../../src/ai/providers";
import { setKey, getKey, clearKey, type TextStore } from "../../src/ai/keys";
import { KEYS_KEY, notReady, parseConfig, settingsOf, hasKey } from "../../src/ai/config";
import { extractScript, repairMessage, pickModel, stepLabel, varChanges, systemPrompt, partFacts, MAX_REPAIRS } from "../../src/ai/prompt";
import { assist, type LoopDeps } from "../../src/ai/loop";
import { storedSettings } from "../../src/settingsFile";
import { Modeller } from "../../src/kernel/model";
import { analyzeMesh } from "../../src/topology";
import { newPart } from "../../src/model/doc";
import { refreshExprs } from "../../src/model/params";
import type { PartDoc } from "../../src/model/types";
import { buildInfo } from "../../src/script/buildInfo";
import { runMacro } from "../../src/script/run";
import type { ScriptHost } from "../../src/script/api";
import { occ } from "./occ";

const C = { system: "S", messages: [{ role: "user" as const, content: "hi" }], model: "m1" };

test("AT-AI1-6 request shapes per provider", () => {
  const a = chatRequest({ dialect: "anthropic", base: "https://api.anthropic.com/v1/", key: "k" }, C);
  assert.equal(a.url, "https://api.anthropic.com/v1/messages");
  assert.equal(a.init.headers["x-api-key"], "k");
  assert.equal(a.init.headers["anthropic-version"], "2023-06-01");
  assert.equal(a.init.headers["anthropic-dangerous-direct-browser-access"], "true");
  const ab = JSON.parse(a.init.body!);
  assert.equal(ab.system, "S"); assert.equal(ab.model, "m1"); assert.ok(ab.max_tokens > 0);
  assert.equal(ab.temperature, undefined);

  const g = chatRequest({ dialect: "gemini", base: "https://generativelanguage.googleapis.com/v1beta", key: "g" }, { ...C, model: "models/gemini-flash-latest" });
  assert.equal(g.url, "https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent");
  assert.equal(g.init.headers["x-goog-api-key"], "g");
  const gb = JSON.parse(g.init.body!);
  assert.equal(gb.systemInstruction.parts[0].text, "S");
  assert.equal(gb.contents[0].role, "user");
  assert.equal(g.url.includes("key="), false, "the key never goes in the URL");

  const o = chatRequest({ dialect: "openai", base: "http://localhost:11434/v1", key: "" }, C);
  assert.equal(o.url, "http://localhost:11434/v1/chat/completions");
  assert.equal(o.init.headers.Authorization, undefined, "no Bearer without a key");
  const ob = JSON.parse(o.init.body!);
  assert.deepEqual(ob.messages[0], { role: "system", content: "S" });
  const o2 = chatRequest({ dialect: "openai", base: "https://openrouter.ai/api/v1", key: "sk" }, C);
  assert.equal(o2.init.headers.Authorization, "Bearer sk");

  assert.equal(chatText("anthropic", { content: [{ type: "text", text: "a" }, { type: "text", text: "b" }] }), "ab");
  assert.equal(chatText("gemini", { candidates: [{ content: { parts: [{ text: "x" }] } }] }), "x");
  assert.equal(chatText("openai", { choices: [{ message: { content: "y" } }] }), "y");
  assert.throws(() => chatText("openai", { choices: [] }), ProviderError);

  assert.equal(modelsRequest({ dialect: "openai", base: "https://x/v1", key: "k" }).url, "https://x/v1/models");
  assert.deepEqual(modelIds("openai", { data: [{ id: "b" }, { id: "a" }, { id: "a" }] }), ["a", "b"]);
  assert.deepEqual(modelIds("gemini", { models: [{ name: "models/g1", supportedGenerationMethods: ["generateContent"] }, { name: "models/e", supportedGenerationMethods: ["embedContent"] }] }), ["g1"]);
});

test("provider errors are plain words", async () => {
  const f = (status: number) => async () => new Response(JSON.stringify({ error: { message: "x" } }), { status });
  const t = { dialect: "openai" as const, base: "https://x/v1", key: "k" };
  await assert.rejects(chat(t, C, f(401)), /refused the key/);
  await assert.rejects(chat(t, C, f(429)), ProviderError);
  await assert.rejects(chat(t, C, async () => { throw new TypeError("Failed to fetch"); }), /No answer from the provider/);
});

test("an empty answer is asked for once more", async () => {
  const t = { dialect: "openai" as const, base: "https://x/v1", key: "k" };
  const reply = (content: string) => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
  let n = 0;
  assert.equal(await chat(t, C, async () => reply(n++ ? "ok" : "")), "ok");
  assert.equal(n, 2);
  n = 0;
  await assert.rejects(chat(t, C, async () => { n++; return reply(""); }), /empty answer/);
  assert.equal(n, 2);
  // A cut-off answer that is not JSON is asked for again too.
  n = 0;
  assert.equal(await chat(t, C, async () => n++ ? reply("ok") : new Response("  \n{\"choi", { status: 200 })), "ok");
  assert.equal(n, 2);
});

function memStore(): TextStore & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return { map, getItem: k => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), removeItem: k => void map.delete(k) };
}

test("AT-AI1-7 keys stored encrypted, cleared, never in the settings file", async () => {
  const mk = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  const s = memStore();
  await setKey("openrouter", "sk-or-secret-123", s, async () => mk);
  const raw = s.getItem(KEYS_KEY)!;
  assert.ok(raw && !raw.includes("sk-or-secret-123"));
  assert.equal(await getKey("openrouter", s, async () => mk), "sk-or-secret-123");
  const other = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  assert.equal(await getKey("openrouter", s, async () => other), "", "another browser's key reads nothing");
  clearKey("openrouter", s);
  assert.equal(s.getItem(KEYS_KEY), null);
  // The settings file is made from an allow-list: neither the keys nor the AI config's address leaks a key.
  const ls = memStore();
  ls.setItem(KEYS_KEY, raw);
  (globalThis as { localStorage?: unknown }).localStorage = ls;
  try {
    const st = storedSettings();
    assert.equal(JSON.stringify(st).includes(KEYS_KEY), false);
  } finally { delete (globalThis as { localStorage?: unknown }).localStorage; }
});

test("config: defaults and what is missing", () => {
  const c = parseConfig(null);
  assert.match(notReady(c, () => false), /Choose a provider/);
  const a = parseConfig(JSON.stringify({ provider: "anthropic" }));
  assert.equal(settingsOf(a, "anthropic").fast, "claude-haiku-5-5");
  assert.match(notReady(a, () => false), /key/);
  assert.equal(notReady(a, () => true), "");
  const l = parseConfig(JSON.stringify({ provider: "local", providers: { local: { fast: "qwen3", reasoning: "" } } }));
  assert.equal(notReady(l, () => false), "", "a local server needs no key; one model is enough");
  void hasKey;
});

test("prompt helpers", () => {
  assert.equal(extractScript("Here.\n```js\nconst p = 1;\n```\n"), "const p = 1;");
  assert.equal(extractScript("```json\n{}\n```\n```javascript\nA\n```"), "A");
  assert.equal(extractScript("const p = mc.part ?? mc.newPart('x');"), "const p = mc.part ?? mc.newPart('x');");
  assert.equal(extractScript("I cannot do that."), "");
  const m = repairMessage("a\nb\nc", { error: "x is not defined", line: 2, failed: [{ feature: "Cut1", message: "empty" }] });
  assert.match(m, /x is not defined/); assert.match(m, /Line 2: b/); assert.match(m, /Cut1: empty/);
  assert.equal(pickModel("make it 5 mm thicker", true), "fast");
  assert.equal(pickModel("an L bracket", false), "reasoning");
  assert.equal(stepLabel("make a flange"), "AI: make a flange");
  assert.ok(stepLabel("x ".repeat(60)).length < 50);
  assert.deepEqual(varChanges([{ name: "T", expr: "4 mm", kind: "length" }], [{ name: "T", expr: "4 mm", kind: "length" }, { name: "W", expr: "60 mm", kind: "length" }]).map(v => v.name), ["W"]);
  const sys = systemPrompt("interface Mc {}", partFacts(newPart("P")));
  assert.match(sys, /interface Mc/); assert.match(sys, /"name":"P"/);
});

// The reference L bracket (docs/FRS-ai.md): base 60 × 40 × T, upright 60 × 4 × H on the back edge (joined), two Ø5.5 holes.
const BRACKET = `const p = mc.part ?? mc.newPart("Bracket");
p.setVar("W", "60 mm");
p.setVar("D", "40 mm");
p.setVar("H", "30 mm");
p.setVar("T", "4 mm");
const s = p.sketch("XY");
s.rect(0, 0, "W", "D");
const base = p.extrude(s, "T");
const u = p.sketch("XY");
u.rect(0, 18, "W", 4);
p.extrude(u, "H");
const h = p.sketch(base.face("top"));
h.circle(-15, -5, 2.75);
h.circle(15, -5, 2.75);
p.cut(h);
const b = await p.build();
log(b.volume);`;
const V30 = 9600 + 6240 - 2 * Math.PI * 2.75 ** 2 * 4;
const V40 = 9600 + 8640 - 2 * Math.PI * 2.75 ** 2 * 4;

let modeller: Modeller | null = null;
const host: ScriptHost = {
  async build(doc: PartDoc) {
    modeller ??= new Modeller(await occ());
    const r = modeller.evaluate(doc);
    const data = r.body ? analyzeMesh(modeller.mesh(r.body, doc.name, [0.7, 0.7, 0.7]) as never) : null;
    return buildInfo(doc, { statuses: r.statuses, data, faceNames: r.body?.names ?? [], props: r.body ? modeller.props(r.body) : null });
  },
};
const deps = (answers: string[], seen: string[][] = []): LoopDeps => ({
  async chat(msgs) { seen.push(msgs.map(m => m.content)); const a = answers.shift(); if (a == null) throw new Error("no more answers"); return a; },
  async run(code) { const r = await runMacro(code, null, host, () => {}); return { ok: r.ok, doc: r.doc, isNew: r.isNew, error: r.error, line: r.line }; },
  async check(doc) { const b = await host.build(doc); return { ok: b.ok, errors: b.errors, volume: b.volume }; },
});
const close = (a: number, b: number, rel = 1e-6) => assert.ok(Math.abs(a - b) <= Math.abs(b) * rel, `${a} ≠ ${b}`);

test("AT-AI1-1 the bracket from a stand-in model, volumes at H = 30 and 40", async () => {
  const r = await assist([{ role: "user", content: "L bracket" }], deps(["Here it is.\n```js\n" + BRACKET + "\n```"]));
  assert.ok(r.ok, r.error);
  close(r.volume!, V30);
  assert.equal(r.tries.length, 1);
  assert.equal(r.note, "Here it is.");
  // AT-AI1-3: a variable change rebuilds without the model.
  const doc = structuredClone(r.doc!);
  doc.vars!.find(v => v.name === "H")!.expr = "40 mm";
  assert.deepEqual(refreshExprs(doc), []);
  const b = await host.build(doc);
  assert.ok(b.ok);
  close(b.volume, V40);
});

test("AT-AI1-2 a failed try goes back with its error and line, then the fix lands", async () => {
  const seen: string[][] = [];
  const bad = "```js\nconst p = mc.newPart('B');\nfoo();\n```";
  const r = await assist([{ role: "user", content: "L bracket" }], deps([bad, "```js\n" + BRACKET + "\n```"], seen));
  assert.ok(r.ok, r.error);
  assert.equal(r.tries.length, 2);
  const repair = seen[1][seen[1].length - 1];
  assert.match(repair, /foo is not defined/);
  assert.match(repair, /Line 2: foo\(\);/);
});

test("a build failure counts as a failed try", async () => {
  const seen: string[][] = [];
  const failing = "```js\nconst p = mc.newPart('B');\nconst s = p.sketch('XY'); s.rect(0,0,10,10);\nconst e = p.extrude(s, 5);\np.fillet(e.edges('sides'), 50);\nawait p.build();\n```";
  const r = await assist([{ role: "user", content: "box" }], deps([failing, "```js\n" + BRACKET + "\n```"], seen));
  assert.ok(r.ok, r.error);
  assert.equal(r.tries[0].failure?.failed?.length, 1);
  assert.match(seen[1][seen[1].length - 1], /failed to build/);
});

test("AT-AI1-4 four failures leave nothing applied", async () => {
  const bad = "```js\nnope();\n```";
  const r = await assist([{ role: "user", content: "x" }], deps(Array(MAX_REPAIRS + 1).fill(bad)));
  assert.equal(r.ok, false);
  assert.equal(r.doc, undefined);
  assert.equal(r.tries.length, MAX_REPAIRS + 1);
  assert.match(r.error!, /nope is not defined/);
});

test("AT-AI1-10 stop ends the loop", async () => {
  const ac = new AbortController();
  const d: LoopDeps = {
    chat: (_m, signal) => new Promise((_res, rej) => signal!.addEventListener("abort", () => rej(Object.assign(new Error("a"), { name: "AbortError" })))),
    run: async () => ({ ok: false }), check: async () => ({ ok: true, errors: [], volume: 1 }), signal: ac.signal,
  };
  const t0 = Date.now();
  const p = assist([{ role: "user", content: "x" }], d);
  setTimeout(() => ac.abort(), 20);
  const r = await p;
  assert.equal(r.stopped, true);
  assert.ok(Date.now() - t0 < 500);
});
