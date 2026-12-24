import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";

// i18n reads the page address when it loads
Object.assign(globalThis, { location: { search: "?lang=en" }, localStorage: { getItem: () => null, setItem() {} } });
const { edgeLabel, edgePairs, faceLabel, faceTris, firstRow, orderPicks, polyDistance } = await import("../../src/selectOther");

test("select other: faces front to back, then edges front to back; a command's kinds only", () => {
  const p = (kind: "face" | "edge", dist: number) => ({ kind, dist });
  const all = [p("edge", 5), p("face", 9), p("face", 2), p("edge", 1), p("face", 4)];
  assert.deepEqual(orderPicks(all).map(q => `${q.kind}${q.dist}`), ["face2", "face4", "face9", "edge1", "edge5"]);
  assert.deepEqual(orderPicks(all, "edge").map(q => q.dist), [1, 5]);
  assert.deepEqual(orderPicks(all, "face", 2).map(q => q.dist), [2, 4]);
  assert.equal(firstRow(orderPicks(all)), 1, "starts on the first hidden face");
  assert.equal(firstRow([p("face", 1), p("edge", 1)]), 0);
});

test("select other: the distance on screen to a polyline, points behind the eye left out", () => {
  const d = polyDistance([[0, 0], [10, 0], [10, 10]], 5, 3);
  assert.deepEqual([d.px, d.seg, d.u], [3, 0, 0.5]);
  assert.equal(polyDistance([[0, 0], null, [10, 0]], 5, 0).px, Infinity);
});

test("select other: a face and an edge in world coordinates, with their sizes in words", () => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1], 3));
  g.setIndex([0, 1, 2, 0, 1, 3]);
  const m = new THREE.Mesh(g);
  m.position.set(10, 0, 0);
  assert.deepEqual([...faceTris(m, 1, 1)], [10, 0, 0, 11, 0, 0, 10, 0, 1]);
  assert.deepEqual([...edgePairs([0, 0, 0, 1, 0, 0, 1, 1, 0], new THREE.Matrix4().makeTranslation(0, 0, 5))], [0, 0, 5, 1, 0, 5, 1, 0, 5, 1, 1, 5]);
  assert.match(faceLabel({ type: "cylinder", radius: 5 }), /^Cylindrical face · R 5/);
  assert.match(edgeLabel({ type: "line", start: [0, 0, 0], end: [3, 4, 0] }), /^Line edge · 5/);
  assert.equal(faceLabel({ type: "plane" }), "Planar face");
});
