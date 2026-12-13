// Event macros (docs/FRS-scripting.md SC9b, AT-SC9b-1..4): which macros an event runs, which variables
// changed, which store changes start a "vars" event, and what a run sees as mc.event.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { GlobalVar } from "../../src/model/types";
import { runMacro } from "../../src/script/run";
import type { ScriptHost } from "../../src/script/api";
import { changedVars, cleanEvents, eventMacros, startsVarsEvent } from "../../src/script/events";
import type { Macro } from "../../src/script/macros";

const host: ScriptHost = { build: (async () => { throw new Error("no build here"); }) as never };
const v = (name: string, expr: string, kind: GlobalVar["kind"] = "length"): GlobalVar => ({ name, expr, kind } as GlobalVar);
const mac = (id: string, code: string, events?: Macro["events"]): Macro => ({ id, name: id, code, events } as Macro);

test("AT-SC9b-1: eventMacros keeps listed order, skips empty code and other events", () => {
  const list = [mac("a", "log(1)", ["open", "save"]), mac("b", "  ", ["open"]), mac("c", "log(3)"), mac("d", "log(4)", ["open"])];
  assert.deepEqual(eventMacros(list, "open").map(m => m.id), ["a", "d"]);
  assert.deepEqual(eventMacros(list, "save").map(m => m.id), ["a"]);
  assert.deepEqual(eventMacros(list, "vars"), []);
});

test("AT-SC9b-2: cleanEvents drops unknown and repeated events", () => {
  assert.deepEqual(cleanEvents(["vars", "open", "boom", "open"]), ["open", "vars"]);
  assert.equal(cleanEvents(["boom"]), undefined);
  assert.equal(cleanEvents("open"), undefined);
});

test("AT-SC9b-3: changedVars lists changed, added and removed names; startsVarsEvent skips undo/redo/open", () => {
  const a = [v("W", "100"), v("H", "50"), v("N", "4", "number")];
  const b = [v("W", "100 "), v("H", "60"), v("T", "5")];
  assert.deepEqual(changedVars(a, b), ["H", "N", "T"]);
  assert.deepEqual(changedVars(a, a), []);
  assert.deepEqual(changedVars(undefined, [v("X", "1")]), ["X"]);
  for (const why of ["undo", "redo", "open", "saved", "discard"]) assert.equal(startsVarsEvent(why), false, why);
  assert.equal(startsVarsEvent("Change variable"), true);
});

test("AT-SC9b-4: mc.event is null by hand and the frozen event in an event run", async () => {
  const logs: string[] = [];
  const code = `log(mc.event === null ? "hand" : mc.event.kind + ":" + mc.event.part + ":" + (mc.event.vars ?? []).join(","));
if (mc.event) { try { mc.event.kind = "save"; } catch {} log(mc.event.kind === "vars" ? "frozen" : "changed"); try { mc.event.vars.push("X"); } catch { log("frozen vars"); } }`;
  let r = await runMacro(code, null, host, (_k, t) => logs.push(t));
  assert.ok(r.ok, String(r.error));
  r = await runMacro(code, null, host, (_k, t) => logs.push(t), "dev", undefined, undefined, undefined, { kind: "vars", part: "Plate", vars: ["H", "W"] });
  assert.ok(r.ok, String(r.error));
  assert.deepEqual(logs, ["hand", "vars:Plate:H,W", "frozen", "frozen vars"]);
});
