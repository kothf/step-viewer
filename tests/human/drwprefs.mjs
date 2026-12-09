// Settings ▸ Drawings (1.915.0), by hand: the page's fields, a new drawing taking the size, projection, text height
// and author set there, Use for new drawings in a drawing's sheet panel, Reset page, the Russian page, axe and stutter.
import { open, snap, check, finish, idle, makeBlock } from "./lib.mjs";
import { axeOf, stutterOf } from "./appuxlib.mjs";
const { browser, pg } = await open("drwprefs");
const settings = async () => { await pg.keyboard.press("Control+,"); await pg.waitForSelector("#prefs-dlg[open]"); await pg.click("#pt-drawings"); await pg.waitForTimeout(300); };
const field = k => `#pp-drawings [data-p="${k}"]`;
const shownAll = () => pg.evaluate(() => Object.fromEntries([...document.querySelectorAll("#pp-drawings [data-p]")].map(e => [e.dataset.p, e.type === "checkbox" ? e.checked : e.value])));
const ok = async () => { await pg.click('#prefs-dlg [data-a="ok"]'); await pg.waitForSelector("#prefs-dlg[open]", { state: "detached" }); };

// DP-1: the page shows the usual defaults.
await settings();
const shown1 = await shownAll();
const img1 = await snap(pg, "drawings-page");
const axe1 = await axeOf(pg, "#prefs-dlg");
const stutter1 = await stutterOf(pg, "#pp-drawings");
check("DP-1", shown1.drwSize === "A3" && shown1.drwFormat === "iso" && shown1.drwProjection === "first" && shown1.drwText === "3.5" && shown1.drwLin === "-1" && shown1.drwAuthor === "",
  "the Drawings page opens with A3, ISO, first angle, 3.5 mm text, Auto decimals and an empty author", shown1, img1);

// DP-2: values set there are what a new drawing starts with.
await pg.selectOption(field("drwSize"), "A2");
await pg.selectOption(field("drwProjection"), "third");
await pg.selectOption(field("drwText"), "5");
await pg.selectOption(field("drwLin"), "1");
await pg.fill(field("drwAuthor"), "A. Tester");
await ok();
await makeBlock(pg, 80, 50, 20);
await idle(pg);
await pg.click("#new-more"); await pg.click("#new-drawing");
await pg.waitForFunction(() => window.__sv.drw.loaded(), null, { timeout: 120000 });
const got2 = await pg.evaluate(() => { const d = window.__sv.drw.doc(); const s = d.sheets[0]; return { size: s.size, proj: s.projection, style: d.style, author: d.props.author }; });
const img2 = await snap(pg, "new-drawing");
check("DP-2", got2.size === "A2" && got2.proj === "third" && got2.style?.text === 5 && got2.style?.lin === 1 && got2.author === "A. Tester",
  "a new drawing starts on A2, third angle, 5 mm text, one decimal, Created by A. Tester", got2, img2);

// DP-3: Use for new drawings takes the shown sheet.
await pg.keyboard.press("Escape");
await pg.waitForSelector('#drw [data-s="size"]', { timeout: 10000 });
await pg.selectOption('#drw [data-s="size"]', "A1");
await pg.waitForTimeout(300);
await pg.click('#drw [data-a="drwdefault"]');
const toast3 = await pg.waitForSelector(".toast", { timeout: 3000 }).then(e => e.textContent()).catch(() => "");
const stored3 = await pg.evaluate(() => localStorage.getItem("mc:drwSize"));
const img3 = await snap(pg, "use-for-new");
check("DP-3", stored3 === "A1" && /new drawings/i.test(toast3), "Use for new drawings stores the sheet's size and says so", { stored3, toast3 }, img3);

// DP-4: Reset page puts the defaults back.
await settings();
const before4 = await shownAll();
await pg.click('#prefs-dlg [data-a="reset"]');
const shown4 = await shownAll();
await ok();
const stored4 = await pg.evaluate(() => ({ size: localStorage.getItem("mc:drwSize"), author: localStorage.getItem("mc:drwAuthor") }));
check("DP-4", before4.drwSize === "A1" && shown4.drwSize === "A3" && shown4.drwAuthor === "" && (stored4.size ?? "A3") === "A3" && !stored4.author,
  "Settings show A1 taken from the sheet; Reset page goes back to A3 and no author", { before4, shown4, stored4 });

// DP-5: Russian page, axe and the stutter check.
await pg.evaluate(() => localStorage.setItem("sv:lang", "ru"));
await pg.reload();
await pg.waitForFunction(() => window.__sv);
await settings();
const ru = await pg.$eval("#pp-drawings", e => e.innerText);
const img5 = await snap(pg, "russian");
const english = ru.split("\n").filter(l => /[A-Za-z]{4,}/.test(l) && !/ISO|ANSI|GOST|ГОСТ/.test(l));
check("DP-5", !english.length && !axe1.length && !stutter1.length, "Russian page fully translated; axe and the stutter check find nothing", { english, axe1, stutter1 }, img5);
await pg.evaluate(() => localStorage.setItem("sv:lang", "en"));
await finish(browser, pg);
