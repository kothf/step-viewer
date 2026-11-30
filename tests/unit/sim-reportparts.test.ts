import { test } from "node:test";
import assert from "node:assert/strict";
import { partGroups, partContacts } from "../../src/sim/comps";

const comps = [{ key: "pcb", name: "PCB" }, { key: "ba1#0", name: "BA1 (1)" }, { key: "ba1#1", name: "BA1 (2)" }, { key: "ba1#2", name: "BA1 (3)" }, { key: "c1", name: "C1" }];
const max = [40, 55, 70, 61, 48];

test("a report lists each part once, the hottest body standing for it", () => {
  const g = partGroups(comps, d => max[d]);
  assert.deepEqual(g.map(x => x.name), ["PCB", "BA1", "C1"]);
  assert.deepEqual(g[1].ds, [1, 2, 3]);
  assert.equal(g[1].top, 2, "BA1 (2) is the hottest of BA1's bodies");
  assert.equal(g[0].top, 0);
});

test("contacts inside one part are left out, pieces between the same two parts summed", () => {
  const cs = [
    { a: 0, b: 1, area: 2, heat: 1 }, { a: 2, b: 0, area: 3, heat: 2 }, { a: 1, b: 2, area: 5, heat: 9 }, { a: 4, b: 0, area: 1, heat: 0.5 },
  ];
  const got = partContacts(comps, cs, (w, c, flip) => { w.heat += flip ? -c.heat : c.heat; });
  assert.equal(got.length, 2);
  assert.deepEqual(got[0], { a: 0, b: 1, area: 5, heat: -1 }, "BA1 → PCB counted against PCB → BA1");
  assert.deepEqual(got[1], { a: 4, b: 0, area: 1, heat: 0.5 });
});
