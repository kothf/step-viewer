// Material libraries (1.879.0): named libraries beside My materials, library files, the desktop app's
// materials folder (userConfig.ts) and the settings file (settingsFile.ts).
import { test } from "node:test";
import assert from "node:assert/strict";

const mem = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, String(v)),
  removeItem: (k: string) => void mem.delete(k),
};

const M = await import("../../src/tools/materials");
const U = await import("../../src/userConfig");
const S = await import("../../src/settingsFile");
const P = await import("../../src/prefs");

const steel = { name: "My steel", density: 7.9, E: 205, nu: 0.29, sy: 300 };
const alu = { name: "My alu", density: 2.7, E: 70 };

test("libraries: add, rename, save, remove; names unique, My materials kept", () => {
  mem.clear();
  const a = M.addLibrary("Shop stock")!;
  assert.ok(a && a.id === "shop-stock");
  assert.equal(M.addLibrary("shop STOCK"), null, "same name, other case");
  assert.equal(M.addLibrary("My materials"), null);
  assert.equal(M.addLibrary("   "), null);
  assert.ok(M.saveToLibrary(a.id, steel as never));
  assert.ok(M.saveToLibrary(M.MINE, alu as never));
  assert.equal(M.saveToLibrary(a.id, { ...steel, name: M.LIBRARY[0].name } as never), false, "built-in name refused");
  assert.deepEqual(M.userLibraries().map(l => [l.name, l.materials.map(m => m.name)]), [["My materials", ["My alu"]], ["Shop stock", ["My steel"]]]);
  assert.equal(M.findMaterial("My steel")?.lib, a.id);
  assert.ok(M.renameLibrary(a.id, "Stock"));
  assert.equal(M.renameLibrary(M.MINE, "Other"), false);
  assert.equal(M.libraryOf(a.id)?.name, "Stock");
  assert.ok(M.removeLibrary(a.id));
  assert.equal(M.findMaterial("My steel"), undefined);
  assert.equal(M.customMaterials().length, 1);
});

test("import: a library file makes its library; an old v1 file goes to My materials", () => {
  mem.clear();
  const file = M.libraryFile({ name: "Plastics", materials: [M.validMaterial(alu)!] });
  const r = M.importLibrary(file);
  assert.equal(r.made, true);
  assert.equal(r.lib.name, "Plastics");
  const again = M.importLibrary(file);
  assert.equal(again.made, false);
  assert.equal(M.libraryOf(r.lib.id)!.materials.length, 1);
  const old = M.customFile([M.validMaterial(steel)!]);
  const r2 = M.importLibrary(old);
  assert.equal(r2.lib.id, M.MINE);
  assert.deepEqual(M.customMaterials().map(m => m.name), ["My steel"]);
  assert.throws(() => M.importLibrary("{\"x\":1}"), /NOT_MATERIALS/);
});

test("folder files: names safe and unique; storage → files → storage gives equal values", () => {
  const taken = new Set<string>();
  assert.equal(U.libraryFileName("a/b:c", taken), "a_b_c.json");
  assert.equal(U.libraryFileName("A/B:C", taken), "A_B_C (2).json");
  assert.equal(U.libraryFileName("My materials", new Set()), "My materials (2).json");
  assert.equal(U.libraryFileName("..", new Set()), "Library.json");
  mem.clear();
  M.saveToLibrary(M.MINE, steel as never);
  const lib = M.addLibrary("Cast/parts")!;
  M.saveToLibrary(lib.id, alu as never);
  const files = U.filesOfStorage(mem.get("mc:materials") ?? null, mem.get("mc:matLibs") ?? null);
  assert.deepEqual(files.map(f => f.file), ["My materials.json", "Cast parts.json"]);
  const back = U.storageOfFiles(files);
  assert.deepEqual(back.used, files.map(f => f.file));
  assert.deepEqual(M.parseCustom(back.mine), M.parseCustom(mem.get("mc:materials")!));
  assert.deepEqual(M.parseLibraries(back.libs), M.parseLibraries(mem.get("mc:matLibs")!));
});

test("folder files: broken files are not used; a bare list and a file name give a library", () => {
  const r = U.storageOfFiles([
    { file: "broken.json", text: "{nope" },
    { file: "Bare.json", text: JSON.stringify([alu]) },
    { file: "other.json", text: JSON.stringify({ hello: 1 }) },
    { file: "dup.json", text: M.libraryFile({ name: "bare", materials: [] }) },
  ]);
  assert.deepEqual(r.used, ["Bare.json"]);
  assert.deepEqual(M.parseLibraries(r.libs).map(l => [l.name, l.materials.length]), [["Bare", 1]]);
  assert.ok(U.keptKey("sv:theme") && U.keptKey("mc:skGrid"));
  assert.ok(!U.keptKey("mc:materials") && !U.keptKey("mc:matLibs") && !U.keptKey("other"));
});

test("settings file: round trip into a clean profile; other files refused", () => {
  mem.clear();
  mem.set("sv:theme", "dark"); mem.set("sv:lang", "ru"); mem.set("mc:shortcuts", "{\"fillet\":\"Ctrl+Shift+F\"}");
  mem.set("mc:vaultUser", "andrey"); // this computer's state: stays out
  P.setPrefs({ newMaterial: P.materialText(JSON.stringify(steel))!, grid: true });
  const lib = M.addLibrary("Stock")!;
  M.saveToLibrary(lib.id, alu as never);
  const text = S.settingsFileText();
  const before = new Map(mem);
  mem.clear();
  const d = S.readSettingsFile(text);
  assert.equal(d.settings["mc:vaultUser"], undefined);
  assert.equal(S.fileHostValues(d).theme, "dark");
  assert.equal(S.fileHostValues(d).lang, "ru");
  const prefs = S.filePrefs(d);
  assert.equal(prefs.grid, true);
  P.setPrefs(prefs);
  const n = S.storeFileRest(d);
  assert.deepEqual(n, { keys: 1, libraries: 1, materials: 1 });
  assert.equal(mem.get("mc:shortcuts"), before.get("mc:shortcuts"));
  assert.deepEqual(M.findMaterial("My alu"), { ...M.findMaterial("My alu")!, ...M.validMaterial(alu)! });
  assert.equal(P.newPartMaterial()?.name, "My steel");
  assert.equal(P.newPartMaterial()?.density, 7.9);
  assert.throws(() => S.readSettingsFile("[]"), /NOT_SETTINGS/);
  assert.throws(() => S.readSettingsFile(M.customFile([])), /NOT_SETTINGS/);
});

test("material of new parts: stored text checked", () => {
  assert.equal(P.materialText(""), "");
  assert.equal(P.materialText("{bad"), null);
  assert.equal(P.materialText(JSON.stringify({ name: "x" })), null);
  assert.equal(JSON.parse(P.materialText(JSON.stringify(steel))!).E, 205);
});
