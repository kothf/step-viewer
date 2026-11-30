import { test } from "node:test";
import assert from "node:assert/strict";
import { studyTodo } from "../../src/sim/todo";
import { newStudy, addSurroundings, type Study } from "../../src/sim/types";

const keys = (st: Study, mat = false, asm = false) => studyTodo(st, mat, asm).map(i => `${i.key}${i.done ? "+" : "-"}`).join(" ");

test("static study: material, support and load, each done once set", () => {
  const st = newStudy([], "static");
  assert.equal(keys(st), "mat- support- load-");
  st.supports.push({ id: "s1", type: "fixed", faces: [] } as any);
  st.loads.push({ id: "l1", type: "force", faces: [] } as any);
  assert.equal(keys(st, true), "mat+ support+ load+");
  st.suppressed = ["l1"];
  assert.equal(keys(st, true), "mat+ support+ load-");
});

test("inertia relief stands in for a support; an assembly needs no material step", () => {
  const st = newStudy([], "static");
  st.settings.relief = true;
  assert.equal(keys(st, false, true), "support+ load-");
});

test("modal study needs only its material", () => {
  assert.equal(keys(newStudy([], "modal")), "mat-");
});

test("thermal study: heat source and a way out", () => {
  const st = newStudy([], "thermal");
  assert.equal(keys(st, true), "mat+ heat- out-");
  addSurroundings(st);
  assert.equal(keys(st, true), "mat+ heat- out+");
  st.supports.push({ id: "t1", type: "temp", faces: [] } as any, { id: "t2", type: "temp", faces: [] } as any);
  assert.equal(keys(st, true), "mat+ heat+ out+");
});
