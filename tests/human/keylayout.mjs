// Shortcuts with the keyboard in the Russian layout: keys arrive as Cyrillic letters (Ctrl+я, Ctrl+б),
// sent through CDP the way the browser gets them from such a keyboard. Typing in a field stays Russian.
import { open, snap, check, finish, makeBlock, idle } from "./lib.mjs";
const { browser, pg } = await open("keylayout");
const cdp = await pg.context().newCDPSession(pg);
const MOD = { Alt: 1, Control: 2, Meta: 4, Shift: 8 };
/** A key of the Russian layout: `key` = what the layout gives, `code` = the physical key. */
async function ru(key, code, vk, mods = []) {
  const modifiers = mods.reduce((s, m) => s | MOD[m], 0);
  const text = modifiers & 7 ? undefined : key;
  await cdp.send("Input.dispatchKeyEvent", { type: text ? "keyDown" : "rawKeyDown", key, code, windowsVirtualKeyCode: vk, modifiers, text });
  await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: vk, modifiers });
  await pg.waitForTimeout(250);
}
const feats = () => pg.evaluate(() => window.__sv.model.store.doc.features.length);

await pg.mouse.click(700, 450);
await ru("б", "Comma", 188, ["Control"]);
const settings = await pg.evaluate(() => !!document.querySelector("#prefs-dlg[open]"));
check("KL-1", settings, "Ctrl+, pressed as Ctrl+б opens Settings", { settings }, await snap(pg, "settings"));
await pg.keyboard.press("Escape");
await pg.waitForTimeout(300);

await makeBlock(pg, 100, 60, 20);
await pg.keyboard.press("Escape");
await pg.mouse.move(700, 450);
const n0 = await feats();
await ru("я", "KeyZ", 90, ["Control"]);
await idle(pg);
const n1 = await feats();
await ru("н", "KeyY", 89, ["Control"]);
await idle(pg);
const n2 = await feats();
check("KL-2", n1 === n0 - 1 && n2 === n0, "Ctrl+Z / Ctrl+Y pressed as Ctrl+я / Ctrl+н undo and redo", { n0, n1, n2 }, await snap(pg, "undo-redo"));

await ru("л", "KeyK", 75, ["Control"]);
const search = await pg.evaluate(() => !!document.getElementById("mc-cmdk"));
await ru("ф", "KeyA", 65);
await ru("а", "KeyF", 70);
const typed = await pg.evaluate(() => document.querySelector("#mc-cmdk input")?.value ?? null);
check("KL-3", search && typed === "фа", "Ctrl+K pressed as Ctrl+л opens command search; Russian letters typed there stay Russian", { search, typed }, await snap(pg, "search"));
await pg.keyboard.press("Escape");

await finish(browser, pg);
