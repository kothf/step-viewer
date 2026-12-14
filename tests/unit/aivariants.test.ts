// Options side by side (docs/FRS-ai.md 7.8, AIV4): how many options a request asks for, reading them from one answer, building each.
import { test } from "node:test";
import assert from "node:assert/strict";
import { variantCount, variantPrompt, extractVariants, assistVariants } from "../../src/ai/visual/variants";
import type { PartDoc } from "../../src/model/types";

test("AT-AIV4-1 a request names how many options it wants", () => {
  assert.equal(variantCount("Give me 3 options for a bracket"), 3);
  assert.equal(variantCount("show two different designs of the lid"), 2);
  assert.equal(variantCount("a couple of versions please"), 2);
  assert.equal(variantCount("four alternatives"), 4);
  assert.equal(variantCount("Сделай три варианта крышки"), 3);
  assert.equal(variantCount("покажи 2 разных варианта"), 2);
  assert.equal(variantCount("make a box with 3 holes"), 0);
  assert.equal(variantCount("give me 7 options"), 0, "more than 4 is not offered");
  assert.equal(variantCount("one option"), 0);
  assert.match(variantPrompt(3), /exactly 3 options/);
});

test("AT-AIV4-2 options are read from headings, else one per code block", () => {
  const a = "Here are some ideas.\n\nOption 1: **Thin plate**\n```js\nconst p = mc.newPart('A');\n```\nOption 2 — Ribbed\n```js\nconst p = mc.newPart('B');\n```\n";
  const v = extractVariants(a);
  assert.deepEqual(v.map(x => x.title), ["Thin plate", "Ribbed"]);
  assert.match(v[1].script, /'B'/);
  const b = extractVariants("```js\nx()\n```\ntext\n```js\ny()\n```");
  assert.deepEqual(b.map(x => x.title), ["Option 1", "Option 2"]);
  assert.deepEqual(extractVariants("Вариант 1: Пластина\n```js\na()\n```").map(x => x.title), ["Пластина"]);
});

const doc = (name: string) => ({ id: name, name, features: [], vars: [] }) as unknown as PartDoc;

test("AT-AIV4-3 each option is built on its own, a failing one gets its own repair", async () => {
  const sent: string[] = [];
  const answer = "Two ways.\nOption 1: Good\n```js\ngood\n```\nOption 2: Broken\n```js\nbroken\n```\nOption 3: Hopeless\n```js\nnever\n```";
  const r = await assistVariants([{ role: "user", content: "3 options" }], 3, {
    chat: async msgs => { const last = msgs[msgs.length - 1].content; sent.push(last); return sent.length === 1 ? answer : /option 2/.test(last) ? "```js\nfixed\n```" : "```js\nnever\n```"; },
    run: async code => code === "never" || code === "broken" ? { ok: false, error: "Boom", line: 1 } : { ok: true, doc: doc(code), isNew: true },
    check: async d => ({ ok: true, errors: [], volume: d.name === "good" ? 10 : 20 }),
    picture: d => `pic:${d.name}`,
    repairs: 1,
  });
  assert.equal(r.ok, true);
  assert.equal(r.note, "Two ways.");
  assert.deepEqual(r.variants.map(v => [v.title, v.ok, v.tries]), [["Good", true, 1], ["Broken", true, 2], ["Hopeless", false, 2]]);
  assert.equal(r.variants[1].script, "fixed");
  assert.equal(r.variants[0].picture, "pic:good");
  assert.equal(r.variants[1].volume, 20);
  assert.equal(r.variants[2].error, "Boom");
  assert.match(sent[1], /option 2 \("Broken"\) only/);
});

test("AT-AIV4-4 stop and none built", async () => {
  const ac = new AbortController();
  const r = await assistVariants([], 2, {
    chat: async () => "Option 1: A\n```js\na\n```\nOption 2: B\n```js\nb\n```",
    run: async () => { ac.abort(); return { ok: false, error: "x", stopped: true }; },
    check: async () => ({ ok: true, errors: [], volume: 1 }),
    signal: ac.signal,
  });
  assert.equal(r.stopped, true);
  const n = await assistVariants([], 2, {
    chat: async () => "Option 1: A\n```js\na\n```",
    run: async () => ({ ok: true, doc: doc("a"), isNew: true }),
    check: async () => ({ ok: true, errors: [], volume: 0 }),
    repairs: 0,
  });
  assert.equal(n.ok, false);
  assert.match(n.error!, /volume is 0/);
});
