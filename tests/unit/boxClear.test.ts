import { test } from "node:test";
import assert from "node:assert/strict";
import { boxFilled, boxItems, boxKeys, clearBox, removeBoxItem } from "../../src/model/boxClear";

test("the Features box of a circular pattern clears to an empty list", () => {
  const f = { type: "cpattern", features: ["h1"], axis: { edge: { faces: ["a", "b"] } }, skip: [] as string[] };
  assert.deepEqual(boxKeys(f, "seeds"), ["features"]);
  assert.ok(boxFilled(f, "seeds"));
  assert.equal(boxItems(f, "seeds").length, 0, "one item: Clear does it, no Remove rows");
  assert.ok(clearBox(f, "seeds"));
  assert.deepEqual(f.features, []);
  assert.ok(!boxFilled(f, "seeds"));
  assert.ok(!clearBox(f, "seeds"), "an empty box has nothing to clear");
  assert.deepEqual(boxKeys(f, "dir"), ["axis"]);
  assert.ok(clearBox(f, "dir"));
  assert.ok(!("axis" in f));
});

test("items of a list box come out one at a time", () => {
  const f = { type: "fillet", faces1: [{ name: "a" }, { name: "b" }, { name: "c" }] };
  const items = boxItems(f, "fs1");
  assert.deepEqual(items.map(i => [i.key, i.index, i.kind]), [["faces1", 0, "face"], ["faces1", 1, "face"], ["faces1", 2, "face"]]);
  assert.ok(removeBoxItem(f, items[1]));
  assert.deepEqual(f.faces1.map(x => x.name), ["a", "c"]);
  assert.ok(!removeBoxItem(f, { key: "faces1", index: 5, kind: "face" }));
});

test("boxes name the right fields by feature type", () => {
  assert.deepEqual(boxKeys({ type: "extrude", end: "vertex" }, "upto"), ["upToVertex"]);
  assert.deepEqual(boxKeys({ type: "extrude", end: "face" }, "upto"), ["upTo"]);
  assert.deepEqual(boxKeys({ type: "combine" }, "bodies"), ["tools"]);
  assert.deepEqual(boxKeys({ type: "draft", kind: "parting" }, "faces"), ["parting"]);
  assert.deepEqual(boxKeys({ type: "hole", sketch: "s1" }, "pts"), [], "positions from a sketch are not cleared here");
  assert.deepEqual(boxKeys({ type: "thicken" }, "surf"), ["surface"]);
  assert.deepEqual(boxKeys({ type: "x" }, "nonsense"), []);
  const skip = { type: "lpattern", skip: ["1", "2:1"] };
  assert.deepEqual(boxItems(skip, "skip").map(i => [i.kind, i.id]), [["instance", "1"], ["instance", "2:1"]]);
});
