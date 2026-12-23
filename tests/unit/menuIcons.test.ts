import { test } from "node:test";
import assert from "node:assert/strict";

// the language is read from the page when i18n loads
Object.assign(globalThis, {
  location: { search: "" },
  localStorage: { getItem: () => null, setItem() {} },
  document: { documentElement: { dataset: {} }, addEventListener() {} },
});
const { MI, menuIcon } = await import("../../src/menuIcons");

test("each standard view has its own icon", () => {
  const names = ["Front", "Back", "Left", "Right", "Top", "Bottom", "Isometric", "Normal to"];
  assert.equal(new Set(names.map(menuIcon)).size, names.length);
});

test("the desktop app's menu bar items have fitting icons, none the plain fallback", () => {
  const labels = ["Zoom to fit", "Left panel", "Right panel", "Dark theme", "Light theme", "Русский", "English", "Full screen",
    "Undo", "Redo", "Cut", "Copy", "Paste", "Select all", "Settings…", "Clear recent documents", "Exit",
    "Contents", "Getting started", "Keyboard and mouse", "What's new", "MöbiusCAD website", "Report a problem", "About MöbiusCAD"];
  assert.deepEqual(labels.filter(l => menuIcon(l) === MI.action), []);
});

test("glyphs are complete SVG files, so the desktop shell's menus can draw them", () => {
  for (const [k, svg] of Object.entries(MI)) assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/, k);
});
