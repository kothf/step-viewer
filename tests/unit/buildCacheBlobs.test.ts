// Big disk-cache entries keep their typed arrays as blobs (Chrome refuses an IndexedDB value over about 127 MB).
import { test } from "node:test";
import assert from "node:assert/strict";
import { fromBlobs, toBlobs } from "../../src/buildCache";

test("typed arrays round trip through blobs, each on its own buffer", async () => {
  const big = new Float32Array(200_000).map((_, i) => i * 0.5);
  const part = new Uint32Array(new ArrayBuffer(4 * 300_000)).subarray(10, 100_010).map((_, i) => i * 3);
  const small = new Uint16Array([1, 2, 3]);
  const value = { parts: [{ positions: big, index: part, edgeSegs: small, name: "A", volume: 12.5, bboxMin: [0, 1, 2] }], tree: { name: "x", parts: [0], children: [] } };
  const { v, b } = toBlobs(value);
  const stored = v as typeof value;
  assert.notEqual(stored, value);
  assert.ok(!(stored.parts[0].positions instanceof Float32Array), "the arrays are in the blob");
  assert.equal(b.size, big.byteLength + part.byteLength + small.byteLength);
  assert.equal(value.parts[0].positions, big, "the caller's value is left alone");
  await fromBlobs(stored, b);
  const p = stored.parts[0];
  assert.ok(p.positions instanceof Float32Array && p.index instanceof Uint32Array);
  assert.deepEqual([...p.positions.slice(0, 4)], [0, 0.5, 1, 1.5]);
  assert.equal(p.index.length, 100_000);
  assert.equal(p.index[99_999], 99_999 * 3);
  assert.deepEqual(stored.tree, value.tree);
  assert.equal(p.name, "A");
  assert.deepEqual([...p.edgeSegs], [1, 2, 3]);
  assert.notEqual(p.positions.buffer, p.index.buffer, "each array has its own buffer");
});
