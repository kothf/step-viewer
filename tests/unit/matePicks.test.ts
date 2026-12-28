// Picks made before the Mate command, sorted into its selections (Andrey 2026-12-28: "for all mate types").
import { test } from "node:test";
import assert from "node:assert/strict";
import { arrangePicks, type EarlyPick } from "../../src/asm/matePicks";

const plane = (home: string, n: [number, number, number]): EarlyPick => ({ home, g: { k: "plane", p: [0, 0, 0], n } });
const axis = (home: string): EarlyPick => ({ home, g: { k: "axis", p: [0, 0, 0], d: [0, 0, 1], r: 5 } });

test("two picks are selections 1 and 2; both on one component is nothing", () => {
  assert.deepEqual(arrangePicks([plane("A", [0, 0, 1]), axis("B")]), { a: 0, b: 1 });
  assert.equal(arrangePicks([plane("A", [0, 0, 1]), axis("A")]), null);
});
test("two sides of a slot and a pin are a Slot, in any order; Width takes the same three", () => {
  const p = [axis("P"), plane("S", [0, 1, 0]), plane("S", [0, -1, 0])];
  assert.deepEqual(arrangePicks(p), { type: "slot", a: 1, b: 0, c: 2 });
  assert.deepEqual(arrangePicks(p, "width"), { type: "width", a: 1, b: 0, c: 2 });
  assert.deepEqual(arrangePicks(p, "concentric", (a, b) => +(a.k === "axis" && b.k === "axis")), { a: 0, b: 1 });
});
test("two like faces and a plane are Symmetric about the plane clicked last", () => {
  assert.deepEqual(arrangePicks([axis("A"), axis("B"), plane("C", [1, 0, 0])]), { type: "symmetric", a: 0, b: 1, c: 2 });
  assert.deepEqual(arrangePicks([plane("C", [1, 0, 0]), axis("A"), axis("B")]), { type: "symmetric", a: 1, b: 2, c: 0 });
  assert.deepEqual(arrangePicks([plane("A", [0, 0, 1]), plane("B", [0, 0, 1]), plane("@asm", [1, 0, 0])]), { type: "symmetric", a: 0, b: 1, c: 2 });
});
test("two parallel faces on each component are a Width, an axis and a face on each a Hinge", () => {
  assert.deepEqual(arrangePicks([plane("S", [0, 1, 0]), plane("T", [1, 0, 0]), plane("S", [0, -1, 0]), plane("T", [-1, 0, 0])]), { type: "width", a: 0, b: 1, c: 2, d: 3 });
  assert.deepEqual(arrangePicks([plane("P", [0, 0, 1]), axis("P"), axis("Q"), plane("Q", [0, 0, 1])]), { type: "hinge", a: 1, b: 2, c: 0, d: 3 });
});
test("a chosen type takes the first two picks it fits", () => {
  const p = [plane("P", [0, 0, 1]), axis("P"), axis("Q"), plane("Q", [0, 0, 1])];
  assert.deepEqual(arrangePicks(p, "coincident", (a, b) => (a.k === "plane" && b.k === "plane" ? 2 : 1)), { a: 0, b: 3 });
  assert.deepEqual(arrangePicks(p, "concentric", (a, b) => +(a.k === "axis" && b.k === "axis")), { a: 1, b: 2 });
});
