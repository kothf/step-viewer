// Assistant AI2b: picture in requests, slash commands, conversation per document (docs/FRS-ai.md AT-AI2-6..8).
import { test } from "node:test";
import assert from "node:assert/strict";
import { chatRequest } from "../../src/ai/providers";
import { turnMessages, pickModel } from "../../src/ai/prompt";
import { parseSlash, slashMatches, SLASH } from "../../src/ai/slash";
import { saveChat, loadChat, dropChat, trimChat, MAX_CHATS, MAX_CHARS, CHAT_PREFIX } from "../../src/ai/history";
import { parseConfig } from "../../src/ai/config";

const IMG = "data:image/jpeg;base64,QUJD";
const C = { system: "sys", model: "m", messages: [{ role: "user" as const, content: "old" }, { role: "assistant" as const, content: "ok" }, { role: "user" as const, content: "taller", image: IMG }] };

test("AT-AI2-6 picture goes in each provider's own form, only on the last message", () => {
  const o = JSON.parse(chatRequest({ dialect: "openai", base: "http://x/v1", key: "" }, C).init.body!);
  const last = o.messages.at(-1);
  assert.deepEqual(last.content, [{ type: "text", text: "taller" }, { type: "image_url", image_url: { url: IMG } }]);
  assert.equal(o.messages[1].content, "old");
  const a = JSON.parse(chatRequest({ dialect: "anthropic", base: "https://a/v1", key: "k" }, C).init.body!);
  const al = a.messages.at(-1).content;
  assert.equal(al[0].type, "image");
  assert.deepEqual(al[0].source, { type: "base64", media_type: "image/jpeg", data: "QUJD" });
  assert.deepEqual(al[1], { type: "text", text: "taller" });
  const g = JSON.parse(chatRequest({ dialect: "gemini", base: "https://g/v1beta", key: "g" }, C).init.body!);
  const gl = g.contents.at(-1).parts;
  assert.ok(gl.some((p: { inline_data?: { mime_type: string; data: string } }) => p.inline_data?.mime_type === "image/jpeg" && p.inline_data.data === "QUJD"));
});

test("old pictures are not sent again; the lock is on by default", () => {
  const m = turnMessages([{ role: "user", content: "a", image: IMG }, { role: "assistant", content: "b" }], "c");
  assert.ok(!("image" in m[0]));
  assert.equal(m.at(-1)!.image, undefined);
  assert.equal(turnMessages([], "c", IMG).at(-1)!.image, IMG);
  assert.equal(parseConfig("{}").picture, undefined);
  assert.equal(parseConfig(JSON.stringify({ provider: "", providers: {}, picture: true })).picture, true);
  assert.equal(parseConfig(JSON.stringify({ provider: "", providers: {}, picture: "yes" })).picture, undefined);
});

test("AT-AI2-7 slash commands", () => {
  assert.equal(slashMatches("/").length, SLASH.length);
  assert.deepEqual(slashMatches("/f").map(c => c.name), ["fast"]);
  assert.deepEqual(slashMatches("/fast x"), []);
  assert.deepEqual(slashMatches("hello"), []);
  const n = parseSlash("/new plate 20 × 20 × 2");
  assert.ok(n && "cmd" in n && n.cmd.name === "new" && n.rest === "plate 20 × 20 × 2");
  const f = parseSlash("/FAST");
  assert.ok(f && "missing" in f && f.missing.name === "fast");
  const u = parseSlash("/nope x");
  assert.ok(u && "unknown" in u && u.unknown === "nope");
  assert.equal(parseSlash("round the edge"), null);
  assert.equal(parseSlash("//not a command"), null);
  const h = parseSlash("/help");
  assert.ok(h && "cmd" in h && h.rest === "");
  assert.equal(pickModel("make a new part please with lots of words in it here", true, "fast"), "fast");
  assert.equal(pickModel("x", true, "reasoning"), "reasoning");
});

class Mem { m = new Map<string, string>(); getItem(k: string) { return this.m.get(k) ?? null; } setItem(k: string, v: string) { this.m.set(k, v); } removeItem(k: string) { this.m.delete(k); } }

test("AT-AI2-8 conversation per document", () => {
  const s = new Mem();
  saveChat(s, "A", { cards: [{ who: "you", text: "plate" }], history: [{ role: "user", content: "plate" }, { role: "assistant", content: "```js```" }], script: "x", at: 1 });
  saveChat(s, "B", { cards: [{ who: "you", text: "shaft" }], history: [], script: "", at: 2 });
  assert.equal(loadChat(s, "A")!.cards[0].text, "plate");
  assert.equal(loadChat(s, "B")!.cards[0].text, "shaft");
  assert.equal(loadChat(s, "A")!.history.length, 2);
  saveChat(s, "", { cards: [{ who: "you", text: "z" }], history: [], script: "", at: 3 });
  assert.equal(loadChat(s, ""), null);
  dropChat(s, "A");
  assert.equal(loadChat(s, "A"), null);
  for (let i = 0; i < MAX_CHATS + 3; i++) saveChat(s, `d${i}`, { cards: [{ who: "you", text: "t" }], history: [], script: "", at: i });
  assert.equal(loadChat(s, "d0"), null);
  assert.ok(loadChat(s, `d${MAX_CHATS + 2}`));
  assert.ok([...s.m.keys()].filter(k => k.startsWith(CHAT_PREFIX)).length <= MAX_CHATS);
  // An empty conversation is forgotten; bad stored data reads as none.
  saveChat(s, "B", { cards: [], history: [], script: "", at: 4 });
  assert.equal(loadChat(s, "B"), null);
  s.setItem(CHAT_PREFIX + "bad", "{");
  assert.equal(loadChat(s, "bad"), null);
});

test("trimChat keeps the newest messages within the cap, starting with a request, and drops pictures", () => {
  const big = "x".repeat(MAX_CHARS / 2 + 10);
  const t = trimChat({ cards: [], history: [{ role: "user", content: big }, { role: "assistant", content: big }, { role: "user", content: "new", image: IMG }, { role: "assistant", content: "done" }], script: "", at: 0 });
  assert.equal(t.history[0].role, "user");
  assert.equal(t.history[0].content, "new");
  assert.ok(!("image" in t.history[0]));
});
