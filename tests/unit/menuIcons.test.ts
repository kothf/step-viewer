import { test } from "node:test";
import assert from "node:assert/strict";

// the language is read from the page when i18n loads
Object.assign(globalThis, {
  location: { search: "" },
  localStorage: { getItem: () => null, setItem() {} },
  document: { documentElement: { dataset: {} }, addEventListener() {} },
});
const { MI, menuIcon } = await import("../../src/menuIcons");
const { ICON_NAMES, iconBody, iconFile } = await import("../../src/icons");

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

test("every glyph is one of the 3D icons, and each icon is a complete SVG file for the desktop shell's menus", () => {
  for (const [k, svg] of Object.entries(MI)) assert.match(svg, /^<svg class="i3" data-i3="\w+"/, k);
  for (const n of ICON_NAMES) {
    const f = iconFile(n);
    assert.match(f, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/, n);
    assert.ok(!/NaN|Infinity|undefined/.test(f), n);
    // inside the 24 × 24 box (a line's round end may reach half its width past it)
    const at = [...iconBody(n).matchAll(/ d="([^"]+)"/g)].flatMap(m => m[1].match(/-?(?:\d+\.?\d*|\.\d+)/g)!.map(Number));
    assert.ok(at.every(v => v >= -0.3 && v <= 24.3), `${n}: ${Math.min(...at)}..${Math.max(...at)}`);
  }
});

test("no two icons are the same picture", () => {
  const seen = new Map<string, string>();
  const twins = ICON_NAMES.flatMap(n => { const b = iconBody(n), o = seen.get(b); seen.set(b, n); return o ? [`${o} = ${n}`] : []; });
  assert.deepEqual(twins, []);
});
