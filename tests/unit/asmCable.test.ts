/** Cable routes in an assembly (FRS-mechanisms RT2): the panel's draft, its path, what stops and what warns. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { cableDraftProblem, cableFeature, cablePath, cableWarnings, newCable, seatClips, type CableDraft } from "../../src/route/asmCable";
import type { RouteEnd, V3 } from "../../src/model/types";

const end = (at: V3, dir: V3): RouteEnd => ({ at, dir }) as RouteEnd;
const A = end([0, 0, 0], [0, 0, 1]), B = end([180, 0, 0], [0, 0, 1]);
const draft = (over: Partial<CableDraft> = {}): CableDraft => ({ ...newCable(), cables: [{ name: "Signal", od: 4, qty: 7 }], ends: [A, B], ...over });

test("cable draft: seven Ø4 cables are a Ø12 bundle with a smooth path between two holes facing up", () => {
  const d = draft(), p = cablePath(d)!, f = cableFeature(d);
  assert.ok(Math.abs(f.size.od - 12) < 1e-9);
  assert.equal(f.cables![0].qty, 7);
  assert.equal(f.allow, undefined);
  assert.ok(p.m.length > 180 && !p.m.error);
  assert.equal(cableDraftProblem(d, p), null);
  assert.equal(cableWarnings(d, p).tight, null);
  assert.equal(cablePath(draft({ ends: [A, null] })), null);
});

test("cable draft: a diameter of zero is refused, a typed large smallest radius warns and does not stop", () => {
  const bad = draft({ cables: [{ name: "x", od: 0, qty: 1 }] });
  assert.equal(cablePath(bad), null);
  assert.equal(cableDraftProblem(bad, null)?.code, "E-RTE-SIZE");
  const d = draft({ minBend: 500 }), p = cablePath(d)!;
  assert.equal(cableDraftProblem(d, p), null);
  const w = cableWarnings(d, p);
  assert.ok(w.tight && w.tight.min === 500 && w.tight.r < 500);
});

test("cable draft: a new clip takes the bundle's opening and the path passes its middle; an older, smaller clip is named", () => {
  const d = draft({ clips: [{ at: [0, 0, 0], dir: [1, 0, 0], open: 0, seat: { seat: [90, 0, 0], n: [0, 0, 1], dir: [1, 0, 0] } }] });
  seatClips(d);
  const c = d.clips[0];
  assert.ok(c.open >= 12 && c.at[2] > 0);
  const p = cablePath(d)!;
  assert.ok(p.pts.some(q => Math.hypot(q[0] - c.at[0], q[1] - c.at[1], q[2] - c.at[2]) < 1e-9));
  assert.deepEqual(cableWarnings(d, p).small, []);
  const old = draft({ clips: [{ comp: "k1", at: [90, 0, 30], dir: [1, 0, 0], open: 8 }] });
  assert.deepEqual(cableWarnings(old, cablePath(old)).small, [1]);
});
