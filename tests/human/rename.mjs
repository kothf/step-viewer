// Renaming planes and features by hand, in a part and in an assembly: the menu, F2 and two slow clicks; what cannot be
// used says why; undo; the names wherever a plane is named; saved and opened again. RN-1..14, `HT_LANG=ru` for Russian.
import { fileURLToPath } from "node:url";
import { open, snap, idle, check, cmd, makeBlock, openFiles, finish } from "./lib.mjs";
import { axeOf } from "./appuxlib.mjs";

const ru = process.env.HT_LANG === "ru", T = (en, r) => (ru ? r : en);
const FRONT = T("Front (XZ)", "Спереди (XZ)"), TOP = T("Top (XY)", "Сверху (XY)"), RIGHT = T("Right (YZ)", "Справа (YZ)"), ORIGIN = T("Origin", "Начало координат"), REN = T("Rename", "Переименовать");
const { browser, pg } = await open(ru ? "rename-ru" : "rename");
pg.setDefaultTimeout(8000);
const wait = async (ms = 250) => { await pg.waitForTimeout(ms); await idle(pg); if (await pg.evaluate(() => document.getElementById("app").classList.contains("asm"))) await pg.evaluate(() => window.__sv.asm.idle); };
const tidy = s => s.replace(/[()<>.]/g, "\\$&");
let tree = "#mc-tree";
const row = (name, nth = 0) => pg.locator(`${tree} .ft-row:visible`).filter({ has: pg.locator(".ft-name", { hasText: new RegExp(`^(\\(.\\) )?${tidy(name)}$`) }) }).nth(nth);
const names = () => pg.$$eval(`${tree} .ft-row`, rs => rs.filter(r => r.offsetParent).map(r => r.querySelector(".ft-name")?.textContent));
const field = () => pg.locator(`${tree} input.ft-ren`);
const type = async (text, key = "Enter") => { await field().waitFor({ timeout: 5000 }); await field().fill(text); if (key) await pg.keyboard.press(key); await wait(); };
const menu = async (name, nth = 0) => { await row(name, nth).click({ button: "right" }); await pg.locator("#mc-menu button:visible, #asm-menu button:visible").filter({ hasText: new RegExp(`^${REN}$`) }).click(); };
const slow = async (name, nth = 0) => { await row(name, nth).locator(".ft-name").click(); await pg.waitForTimeout(900); await row(name, nth).locator(".ft-name").click(); };
const focus = () => pg.evaluate(() => document.activeElement?.querySelector?.(".ft-name")?.textContent);
let img;

// ---- a part
await makeBlock(pg, 60, 40, 10); await wait();
if (ru) { await pg.click("#lang-btn"); await wait(); }
await menu(FRONT); img = await snap(pg, "field");
await type("Mounting face");
check("RN-1", (await names()).includes("Mounting face") && !(await names()).includes(FRONT) && (await focus()) === "Mounting face", "right-click, Rename: the Front plane has a new name and its row keeps the keyboard", await names(), img);
await row(TOP).click(); await pg.keyboard.press("F2"); await type("Floor");
await slow(RIGHT); await type("Side");
await row(ORIGIN).click(); await pg.keyboard.press("F2"); await type("Datum");
let got = await names();
check("RN-2", ["Mounting face", "Floor", "Side", "Datum"].every(n => got.includes(n)), "F2 renames Top and the origin, two slow clicks rename Right", got);
await pg.keyboard.press("Control+z"); await wait(); const un = await names();
await pg.keyboard.press("Control+y"); await wait();
check("RN-3", un.includes(ORIGIN) && un.includes("Side") && (await names()).includes("Datum"), "one undo step per name", un);
await row("Side").click(); await pg.keyboard.press("F2"); await field().fill(""); const ph = await field().getAttribute("placeholder"); await pg.keyboard.press("Enter"); await wait();
check("RN-4", ph === RIGHT && (await names()).includes(RIGHT), "an emptied name gives the first one back, and the empty field shows it", { ph });
await row(RIGHT).click(); await pg.keyboard.press("F2"); await type("Nope", "Escape");
check("RN-5", (await names()).includes(RIGHT), "Esc keeps the old name");

// features: a name twice is refused in place
const ext = T("Extrude1", "Вытягивание1"), sk = await pg.evaluate(() => window.__sv.modeller.store.doc.features[0].name);
const feat = (await names()).find(n => /^(Extrude|Вытян|Вытяг|Бобыш)/.test(n)) ?? ext;
await slow(feat, 1); await type("Plate"); // the first row of that name is the body's
await row("Plate", 1).click(); await pg.keyboard.press("F2"); await field().fill(sk); await pg.keyboard.press("Enter"); await pg.waitForTimeout(150);
const why = await pg.locator(".ft-renwhy").innerText(), bad = await field().getAttribute("aria-invalid"), axe = await axeOf(pg, "#left"); img = await snap(pg, "twice");
await pg.keyboard.press("Escape"); await wait();
check("RN-6", why.includes(sk) && bad === "true" && (await names()).includes("Plate") && !(await pg.locator(".ft-renwhy").count()) && !axe.length, "a name another feature has is refused under the field, which stays open", { why, axe }, img);

// the names where planes are named
await cmd(pg, T("Plane", "Плоскость")); await wait();
if (!(await row("Mounting face").count())) await pg.click(".mc-treefly-h");
await row("Mounting face").click(); await wait(); img = await snap(pg, "plane-panel");
const box = await pg.locator("#mc-pm").innerText();
await pg.locator("#mc-pm .pm-cancel").click(); await wait();
check("RN-7", box.includes("Mounting face"), "the Plane command calls it by its name", box.slice(0, 200), img);

// ---- an assembly
tree = "#asm-tree";
await openFiles(pg, [fileURLToPath(new URL("../fixtures/ai/part-rows.mcadasm", import.meta.url))]); await wait(500);
await menu(FRONT); await type("Wall");
await row(TOP).click(); await pg.keyboard.press("F2"); await type("Floor");
await slow(ORIGIN); await type("Corner");
got = await names(); img = await snap(pg, "asm");
check("RN-8", ["Wall", "Floor", "Corner"].every(n => got.includes(n)), "the assembly's own planes and origin: menu, F2, slow clicks", got.slice(0, 6), img);
await row("Bracket<1>").locator("[data-a=twist]").click(); await wait();
await menu(FRONT); await type("Mounting face");
await row(ORIGIN).click(); await pg.keyboard.press("F2"); await type("Datum");
const plane = (await names()).find(n => n === "Half"), exn = (await names()).find(n => n.endsWith("1") && /^(Extrude|Вытян|Вытяг|Бобыш)/.test(n));
await slow(plane); await type("Middle");
await slow(exn); await type("Base");
got = await names(); img = await snap(pg, "asm-part");
const doc = await pg.evaluate(() => { const p = Object.values(window.__sv.asm.doc.parts).find(p => p.name === "Bracket").doc; return { std: p.stdNames, f: p.features.map(f => f.name) }; });
check("RN-9", ["Mounting face", "Datum", "Middle", "Base"].every(n => got.includes(n)) && doc.std.XZ === "Mounting face" && doc.std.O === "Datum" && doc.f.includes("Middle") && doc.f.includes("Base"), "a part's planes, origin and features are renamed in the assembly", { got, doc }, img);
const kids = (await names()).filter(n => /Bracket/.test(n));
await row(kids.at(-1)).locator("[data-a=twist]").click(); await wait();
check("RN-10", (await names()).filter(n => n === "Mounting face").length === 2, "every copy of the part shows the new names", kids);
const tip = await pg.locator('#asm-quick button[title*="Ctrl+Z"]').first().getAttribute("title");
check("RN-11", tip.includes("Base") && !(ru && /Extrude1|Rename/.test(tip)), "Undo says what was renamed", tip);
await row("Deep<1>").locator("[data-a=twist]").click(); await wait();
const n0 = (await names()).filter(n => n === RIGHT).length;
await row("Base").first().click(); await row("Base").click(); await pg.keyboard.press("F2");
await field().fill(await pg.evaluate(() => Object.values(window.__sv.asm.doc.parts).find(p => p.name === "Bracket").doc.features.find(f => f.name !== "Base").name)); await pg.keyboard.press("Enter"); await pg.waitForTimeout(150);
const why2 = await pg.locator("#asm-tree .ft-renwhy").count(); await pg.keyboard.press("Escape"); await wait();
check("RN-12", why2 === 1 && n0 >= 2, "a name twice is refused in the assembly's tree too");
// a quick double-click edits, it does not rename
await row("Base").locator(".ft-name").dblclick(); await pg.waitForFunction(() => document.querySelector("#mc-pm:not([hidden]) h3"), null, { timeout: 20000 });
const head = await pg.locator("#mc-pm .pm-top").first().innerText() + " " + await pg.evaluate(() => window.__sv.modeller.mode.draft?.name); await pg.click("#mc-pm .pm-cancel"); await pg.waitForFunction(() => document.getElementById("app").classList.contains("asm")); await wait();
check("RN-13", head.includes("Base"), "a quick double-click still opens the feature", head);
// saved and opened again
const bytes = await pg.evaluate(async () => { const b = await window.__sv.asm.bytes(); let s = ""; for (const x of b) s += String.fromCharCode(x); return btoa(s); });
const { writeFileSync } = await import("node:fs");
writeFileSync("/tmp/renamed.mcadasm", Buffer.from(bytes, "base64"));
await openFiles(pg, ["/tmp/renamed.mcadasm"]); await wait(800);
await row("Bracket<1>").locator("[data-a=twist]").click().catch(() => {}); await wait();
got = await names(); img = await snap(pg, "reopened");
check("RN-14", ["Wall", "Floor", "Corner", "Mounting face", "Datum", "Middle", "Base"].every(n => got.includes(n)), "the names are in the file", got, img);
await finish(browser, pg);
