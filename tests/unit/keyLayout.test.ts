// Shortcuts in a Russian layout: a Cyrillic key becomes the US key on the same physical key.
import { test } from "node:test";
import assert from "node:assert/strict";
import { latinKey } from "../../src/keyLayout";

test("Cyrillic letters map to the Latin key on the same physical key", () => {
  assert.equal(latinKey("ы", "KeyS", false), "s");
  assert.equal(latinKey("я", "KeyZ", false), "z");
  assert.equal(latinKey("Я", "KeyZ", true), "Z");
  assert.equal(latinKey("х", "BracketLeft", false), "[");
  assert.equal(latinKey("ъ", "BracketRight", false), "]");
  assert.equal(latinKey("б", "Comma", false), ",");
  assert.equal(latinKey("№", "Digit3", true), "#");
});

test("Latin keys and named keys are left alone", () => {
  assert.equal(latinKey("s", "KeyS", false), null);
  assert.equal(latinKey("Escape", "Escape", false), null);
  assert.equal(latinKey(".", "Slash", false), null);
  assert.equal(latinKey("ё", "Unknown", false), null);
});
