// Pins on faces (docs/FRS-ai.md 7.10, AIV5): tags in an answer become numbered pins; a question gets words, not a script.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRemarks, readTag, pinSpot, featureFaces, remarksText, MAX_PINS } from "../../src/ai/visual/pins";
import { assist } from "../../src/ai/loop";
import { systemPrompt } from "../../src/ai/prompt";
import type { FaceInfo } from "../../src/topology";
import type { PartDoc } from "../../src/model/types";

const known = { features: [{ id: "f1", name: "Extrude1" }, { id: "f2", name: "Fillet1" }, { id: "f3", name: "Cut-Extrude1" }], marks: [1, 2], faces: new Set(["f1:top", "f1:side:e2"]) };

test("AT-AIV5-1 tags name features, marks and faces; unknown tags stay as written", () => {
  assert.deepEqual(readTag("Fillet1", known), { kind: "feature", id: "f2", name: "Fillet1" });
  assert.deepEqual(readTag(" fillet1 ", known), { kind: "feature", id: "f2", name: "Fillet1" }, "case does not matter");
  assert.deepEqual(readTag("#2", known), { kind: "mark", n: 2 });
  assert.deepEqual(readTag("mark 1", known), { kind: "mark", n: 1 });
  assert.equal(readTag("#5", known), null, "no such mark");
  assert.deepEqual(readTag("face:f1:top", known), { kind: "face", face: "f1:top" });
  assert.equal(readTag("face:f9:top", known), null, "no such face");
  assert.equal(readTag("Shell7", known), null);
  assert.equal(readTag("1", known), null);
});

test("AT-AIV5-2 an answer becomes text and pins; a place named twice keeps its number", () => {
  const text = "The wall at [Extrude1] is 1.2 mm thin. The radius of [Fillet1] is too small for a 3 mm cutter. Thicken [extrude1] near [#2]. See [Shell7] too.";
  const r = parseRemarks(text, known);
  assert.equal(r.pins.length, 3);
  assert.deepEqual(r.pins.map(p => p.n), [1, 2, 3]);
  assert.equal(r.pins[0].remark, "The wall at Extrude1 is 1.2 mm thin.", "a full stop in a number does not end the sentence");
  assert.equal(r.pins[1].remark, "The radius of Fillet1 is too small for a 3 mm cutter.");
  assert.equal(r.pins[2].ref.kind, "mark");
  const chips = r.parts.filter(p => "pin" in p) as { pin: number; text: string }[];
  assert.deepEqual(chips.map(c => c.pin), [1, 2, 1, 3]);
  assert.match(remarksText(r), /See \[Shell7\] too\.$/, "an unknown tag stays as written");
  assert.match(remarksText(r), /^The wall at Extrude1 is/);
});

test("AT-AIV5-3 at most MAX_PINS pins; text with no tags is one piece", () => {
  const many = { features: Array.from({ length: 20 }, (_, i) => ({ id: `f${i}`, name: `F${i}` })), marks: [] };
  const r = parseRemarks(Array.from({ length: 20 }, (_, i) => `[F${i}]`).join(" "), many);
  assert.equal(r.pins.length, MAX_PINS);
  assert.deepEqual(parseRemarks("Nothing here.", known), { parts: [{ text: "Nothing here." }], pins: [] });
  const tagFace = parseRemarks("Look at [face:f1:side:e2]. Done.", known);
  assert.equal(tagFace.pins[0].remark, "Look at f1:side:e2.");
});

test("AT-AIV5-4 a pin sits on the largest face, on a triangle near its middle", () => {
  // Two squares: a small one at z = 0 and a big one at z = 5 (two triangles each).
  const positions = [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 5, 4, 0, 5, 4, 4, 5, 0, 4, 5];
  const index = [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7];
  const face = (triStart: number, area: number, c: [number, number, number]) => ({ triStart, triCount: 2, area, centroid: c } as unknown as FaceInfo);
  const s = pinSpot([{ name: "a", f: face(0, 1, [0.5, 0.5, 0]) }, { name: "b", f: face(2, 16, [2, 2, 5]) }], positions, index)!;
  assert.equal(s.face, "b");
  assert.equal(s.at[2], 5);
  assert.deepEqual(s.normal, [0, 0, 1]);
  assert.equal(pinSpot([], positions, index), null);
  assert.deepEqual(featureFaces(["f1:top", "f10:top", "f1:side:e2", "f1:top"], "f1"), ["f1:top", "f1:side:e2"]);
});

test("AT-AIV5-5 a question gets words only: nothing runs and no repair is asked", async () => {
  let runs = 0, calls = 0;
  const deps = {
    chat: async () => { calls++; return "The wall at [Extrude1] is the thinnest: 1.2 mm."; },
    run: async () => { runs++; return { ok: false }; },
    check: async () => ({ ok: true, errors: [], volume: 1 }),
  };
  const r = await assist([{ role: "user", content: "Where is it thinnest?" }], deps as never);
  assert.equal(r.talk, true);
  assert.equal(r.ok, false);
  assert.equal(runs, 0);
  assert.equal(calls, 1);
  assert.match(r.note, /\[Extrude1\]/);
  // An answer with code still runs; a later answer with no code is still repaired.
  let n = 0;
  const deps2 = { ...deps, chat: async () => (++n === 1 ? "```js\nbad\n```" : "Sorry."), run: async () => ({ ok: false, error: "x" }) };
  const r2 = await assist([{ role: "user", content: "make it" }], deps2 as never);
  assert.ok(!r2.talk);
  assert.ok(r2.tries.length > 1);
  const sys = systemPrompt("", { name: "P", features: [], vars: [], box: null, volume: null } as never);
  assert.match(sys, /answer in words only/);
  assert.match(sys, /\[Fillet1\]/);
  void ({} as PartDoc);
});
