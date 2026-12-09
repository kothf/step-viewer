// Preferences (FR-UI-080): stored texts, defaults, change notices, spin steps and the journal delay.
import { test } from "node:test";
import assert from "node:assert/strict";
import { autosaveDelay, DEFAULT_PREFS, getPref, loadPrefs, onPrefs, parsePref, qualityFactor, setPrefs, stepFor } from "../../src/prefs";

const mem = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, String(v)),
  removeItem: (k: string) => void mem.delete(k),
};

test("stored texts parse by kind; bad values give the default", () => {
  assert.equal(parsePref("autoRels", null), true);
  assert.equal(parsePref("autoRels", "0"), false);
  assert.equal(parsePref("grid", "1"), true);
  assert.equal(parsePref("grid", "maybe"), false);
  assert.equal(parsePref("gridStep", ""), 0);
  assert.equal(parsePref("gridStep", "2.5"), 2.5);
  assert.equal(parsePref("lenStep", "0"), 1);
  assert.equal(parsePref("angStep", "-3"), 5);
  assert.equal(parsePref("quality", "fine"), "fine");
  assert.equal(parsePref("quality", "ultra"), "normal");
  assert.equal(parsePref("middle", "rotate"), "rotate");
  assert.equal(qualityFactor("coarse"), 2);
  assert.equal(qualityFactor("fine"), 0.5);
});

test("setPrefs stores under the old sketch keys and reports what changed", () => {
  mem.clear();
  assert.deepEqual(loadPrefs(), DEFAULT_PREFS);
  const seen: string[][] = [];
  const off = onPrefs((_p, ch) => seen.push(ch));
  assert.deepEqual(setPrefs({ autoRels: false, grid: true, gridStep: 5, quality: "normal" }), ["autoRels", "grid", "gridStep"]);
  assert.equal(mem.get("mc:autoRels"), "0");
  assert.equal(mem.get("mc:skGrid"), "1");
  assert.equal(mem.get("mc:skGridStep"), "5");
  assert.deepEqual(setPrefs({ grid: true }), []);
  off();
  assert.deepEqual(seen, [["autoRels", "grid", "gridStep"]]);
  assert.equal(getPref("autoRels"), false);
});

test("spin steps and the recovery journal delay", () => {
  mem.clear();
  assert.equal(stepFor("length", "mm"), 1);
  assert.equal(stepFor("length", "in"), 0.1);
  assert.equal(stepFor("angle"), 5);
  setPrefs({ lenStep: 0.5, angStep: 15 });
  assert.equal(stepFor("length", "in"), 0.5);
  assert.equal(stepFor("angle"), 15);
  assert.equal(autosaveDelay(), 800);
  setPrefs({ autosave: 30 });
  assert.equal(autosaveDelay(), 30000);
  setPrefs({ autosave: 0 });
  assert.equal(autosaveDelay(), null);
});

test("settings moved out of panels: shade, snaps and the opened-file mesh are preferences", async () => {
  const { settingMatches, snapsText } = await import("../../src/prefs");
  mem.clear();
  assert.equal(getPref("shade"), true);
  assert.equal(getPref("importQuality"), "normal");
  assert.deepEqual(JSON.parse(getPref("snaps")), ["end", "mid", "centre", "tangent", "perpendicular", "parallel", "nearest", "hv"]);
  // The sketch panel used to store the snaps as a JSON list in any order: read back in menu order.
  mem.set("mc:skSnaps", JSON.stringify(["hv", "end", "bogus"]));
  assert.equal(getPref("snaps"), snapsText(["end", "hv"]));
  assert.equal(parsePref("importQuality", "ultra"), "normal");
  const changed = setPrefs({ shade: false, importQuality: "fine", snaps: snapsText(["mid", "end"]) });
  assert.deepEqual(changed.sort(), ["importQuality", "shade", "snaps"]);
  assert.equal(mem.get("mc:skShade"), "0");
  assert.equal(mem.get("mc:skSnaps"), '["end","mid"]');
  assert.equal(mem.get("mc:importQuality"), "fine");
  assert.ok(settingMatches("grid snap", ["Snap to grid Points that snap to nothing else"]));
  assert.ok(settingMatches("  ", ["anything"]));
  assert.ok(!settingMatches("wheel", ["Middle drag Pan"]));
  assert.ok(settingMatches("СЕТК", ["Show grid Показать сетку"]));
});

test("view and selection settings keep the keys the view's own toggles write", () => {
  // The Display menu, the view toolbar and the heads-up bar wrote these keys before Settings had them.
  mem.set("mc:tangentEdges", "0"); mem.set("sv:proj", "perspective"); mem.set("mc:lasso", "1");
  assert.equal(getPref("tangentEdges"), false);
  assert.equal(getPref("projection"), "perspective");
  assert.equal(getPref("lasso"), true);
  mem.delete("mc:lasso");
  assert.equal(getPref("lasso"), false);
  assert.equal(parsePref("projection", "fisheye"), "orthographic");
  assert.equal(parsePref("pickRadius", null), 15);
  assert.equal(parsePref("pickRadius", "2"), 5);
  assert.equal(parsePref("pickRadius", "99"), 40);
  assert.equal(parsePref("pickRadius", "12.4"), 12);
  assert.equal(DEFAULT_PREFS.animateView && DEFAULT_PREFS.navCube, true);
  setPrefs({ projection: "orthographic", navCube: false });
  assert.equal(mem.get("sv:proj"), "orthographic");
  assert.equal(mem.get("mc:navCube"), "0");
});

test("performance settings: cache, workers, threads and native code", async () => {
  const { askedThreads, nativeWanted, threadsFor, RESTART_KEYS } = await import("../../src/prefs");
  mem.clear();
  assert.equal(getPref("diskCache"), true);
  assert.equal(getPref("cacheLimit"), 0);
  assert.equal(getPref("kernelWorkers"), -1);
  assert.equal(getPref("simThreads"), 0);
  assert.equal(getPref("nativeSolver"), true);
  assert.equal(parsePref("cacheLimit", "50"), 100);
  assert.equal(parsePref("cacheLimit", "999999"), 65536);
  assert.equal(parsePref("cacheLimit", "0"), 0);
  assert.equal(parsePref("kernelWorkers", "3.6"), 4);
  assert.equal(parsePref("kernelWorkers", "40"), 8);
  assert.equal(parsePref("kernelWorkers", "-5"), -1);
  assert.equal(parsePref("simThreads", "200"), 64);
  assert.equal(threadsFor(8), 7);
  assert.equal(threadsFor(2), 2);
  setPrefs({ diskCache: false, cacheLimit: 500, simThreads: 2, nativeSolver: false });
  assert.equal(mem.get("mc:diskCache"), "0");
  assert.equal(mem.get("mc:cacheLimit"), "500");
  assert.equal(askedThreads(), 2);
  assert.equal(nativeWanted(), false);
  setPrefs({ nativeSolver: true });
  assert.equal(nativeWanted(), null);
  assert.ok(RESTART_KEYS.includes("simThreads") && !RESTART_KEYS.includes("diskCache" as never));
});

test("drawing defaults: stored values and what a new drawing takes", async () => {
  const { drawingDefaults } = await import("../../src/prefs");
  mem.clear();
  assert.equal(parsePref("drwLin", "-1"), -1);
  assert.equal(parsePref("drwLin", "7"), -1);
  assert.equal(parsePref("drwSize", "B5"), "A3");
  assert.equal(parsePref("drwFormat", "user:fmt_x"), "user:fmt_x");
  assert.equal(parsePref("drwFormat", "din"), "iso");
  assert.equal(parsePref("drwText", "4"), 3.5);
  let d = drawingDefaults();
  assert.deepEqual(d.sheet, { size: "A3", projection: "first", format: "iso" });
  assert.deepEqual(d.style, {});
  assert.deepEqual(d.props, {});
  setPrefs({ drwSize: "A2", drwProjection: "third", drwText: 5, drwLin: 2, drwAuthor: "A", drwFormat: "user:f1", drwPortrait: true });
  d = drawingDefaults();
  assert.equal(d.sheet.size, "A2");
  assert.equal(d.sheet.projection, "third");
  assert.equal(d.sheet.format, "iso");
  assert.equal((d.sheet as { portrait?: boolean }).portrait, true);
  assert.equal(d.userFormat, "f1");
  assert.deepEqual(d.style, { text: 5, lin: 2 });
  assert.equal((d.props as { author?: string }).author, "A");
});

test("assembly and analysis defaults keep the keys the assembly writes and check their ranges", async () => {
  const { studyDefaults, PREF_STORE } = await import("../../src/prefs");
  mem.clear();
  assert.equal(PREF_STORE.asmCollide, "mc:asmCollide");
  assert.equal(PREF_STORE.toolboxAuto, "mc:toolboxAuto");
  mem.set("mc:asmCollide", "1");
  mem.set("mc:toolboxAuto", "0");
  assert.equal(getPref("asmCollide"), true);
  assert.equal(getPref("toolboxAuto"), false);
  assert.equal(parsePref("asmBom", "parts"), "parts");
  assert.equal(parsePref("asmBom", "flat"), "top");
  assert.equal(parsePref("simPasses", "7"), 3);
  assert.equal(parsePref("simPasses", "2.5"), 3);
  assert.equal(parsePref("simAmbient", "-20"), -20);
  assert.equal(parsePref("simAmbient", "0"), 0);
  assert.equal(parsePref("simAmbient", "900"), 25);
  assert.equal(parsePref("flowLevel", "0"), 4);
  assert.equal(parsePref("tunnelLevel", "7"), 7);
  assert.equal(parsePref("windSpeed", "0"), 10);
  assert.deepEqual(studyDefaults(), { passes: 3, ambient: 25, auto: true, flowLevel: 4, tunnelLevel: 2, wind: 10 });
  setPrefs({ simPasses: 5, simAmbient: 40, simAuto: false, flowLevel: 2, tunnelLevel: 3, windSpeed: 30 });
  assert.deepEqual(studyDefaults(), { passes: 5, ambient: 40, auto: false, flowLevel: 2, tunnelLevel: 3, wind: 30 });
});
