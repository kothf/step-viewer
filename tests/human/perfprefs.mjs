// Settings ▸ Performance (1.913.0), by hand: Stored now shows what the disk cache holds after a part is built,
// Clear all empties it, turning the cache off stops it storing (and greys Size limit), a thread change offers
// Reload now which reloads with the new value, Reset page, the Russian page, axe and the stutter check.
import { open, snap, check, finish, idle, makeBlock } from "./lib.mjs";
import { axeOf, stutterOf } from "./appuxlib.mjs";
const { browser, pg } = await open("perfprefs");
const settings = async () => { await pg.keyboard.press("Control+,"); await pg.waitForSelector("#prefs-dlg[open]"); await pg.click("#pt-performance"); await pg.waitForTimeout(300); };
const field = k => `#pp-performance [data-p="${k}"]`;
const sizeText = async () => {
  await pg.waitForFunction(() => !/^(Counting…|Clearing…|Подсчёт…|Очистка…)$/.test(document.querySelector('#prefs-dlg [data-v="cachesize"]').textContent));
  return pg.$eval('#prefs-dlg [data-v="cachesize"]', e => e.textContent);
};
const shownAll = () => pg.evaluate(() => Object.fromEntries([...document.querySelectorAll("#pp-performance [data-p]")].map(e => [e.dataset.p, e.type === "checkbox" ? e.checked : e.value])));
await pg.evaluate(() => window.__sv.buildCache.clear());

// PP-1: a built part goes into the cache, and the page says how much is stored.
await makeBlock(pg, 80, 50, 20);
await idle(pg);
await pg.waitForTimeout(2500); // results are stored 1.5 s after the last rebuild
await settings();
const text1 = await sizeText();
const shown1 = await shownAll();
const clearOn = await pg.$eval('#prefs-dlg [data-a="cacheclear"]', e => !e.disabled);
const img1 = await snap(pg, "performance-page");
const axe1 = await axeOf(pg, "#prefs-dlg");
const stutter1 = await stutterOf(pg, "#pp-performance");
check("PP-1", /entries/.test(text1) && clearOn && shown1.diskCache === true && shown1.cacheLimit === "0" && shown1.kernelWorkers === "-1" && shown1.simThreads === "0",
  "after building a block, Stored now gives the size and number of entries, Clear all is on, and every field shows Automatic or on", { text1, shown1, clearOn }, img1);

// PP-2: Clear all empties it at once; the button goes off.
await pg.click('#prefs-dlg [data-a="cacheclear"]');
const text2 = await sizeText();
const size2 = await pg.evaluate(() => window.__sv.buildCache.size());
const clearOff = await pg.$eval('#prefs-dlg [data-a="cacheclear"]', e => e.disabled);
const img2 = await snap(pg, "cleared");
check("PP-2", /Nothing stored/.test(text2) && size2.entries === 0 && clearOff, "Clear all empties the cache; the page says nothing is stored and the button turns off", { text2, size2, clearOff }, img2);

// PP-3: the cache turned off greys Size limit, stores nothing for a new part, and the page says it is off.
await pg.uncheck(field("diskCache"));
const limitOff = await pg.$eval(field("cacheLimit"), e => e.disabled);
await pg.click('#prefs-dlg [data-a="ok"]');
await pg.waitForSelector("#prefs-dlg[open]", { state: "detached" });
await makeBlock(pg, 60, 40, 10);
await idle(pg);
await pg.waitForTimeout(2500);
const size3 = await pg.evaluate(() => window.__sv.buildCache.size());
await settings();
const text3 = await sizeText();
const img3 = await snap(pg, "cache-off");
check("PP-3", limitOff && size3.entries === 0 && /The disk cache is off/.test(text3), "with the cache off, Size limit is greyed, a new part stores nothing and the page says the cache is off", { limitOff, size3, text3 }, img3);

// PP-4: a thread change offers Reload now; it reloads and the value stays.
await pg.selectOption(field("simThreads"), "1");
await pg.click('#prefs-dlg [data-a="ok"]');
const act = await pg.waitForSelector(".toast .toast-act", { timeout: 3000 }).catch(() => null);
const actText = act ? await act.textContent() : "";
const img4 = await snap(pg, "reload-toast");
if (act) await Promise.all([pg.waitForNavigation(), act.click()]);
await pg.waitForFunction(() => window.__sv);
await settings();
const shown4 = await shownAll();
check("PP-4", /Reload now/.test(actText) && shown4.simThreads === "1" && shown4.diskCache === false,
  "changing Analysis threads shows a message with Reload now; after the reload the page keeps 1 thread and the cache off", { actText, shown4 }, img4);

// PP-5: Reset page brings back the defaults; OK stores them.
await pg.click('#prefs-dlg [data-a="reset"]');
const shown5 = await shownAll();
const limitOn = await pg.$eval(field("cacheLimit"), e => !e.disabled);
await pg.click('#prefs-dlg [data-a="ok"]');
await pg.waitForTimeout(300);
const stored5 = await pg.evaluate(() => ({ on: localStorage.getItem("mc:diskCache"), threads: localStorage.getItem("mc:simThreads") }));
check("PP-5", shown5.diskCache === true && shown5.simThreads === "0" && limitOn && stored5.on !== "0" && (stored5.threads ?? "0") === "0",
  "Reset page turns the cache back on (Size limit usable again) and threads back to Automatic; OK stores them", { shown5, limitOn, stored5 });

// PP-6: Russian page, no English of its own; axe and the stutter check.
await pg.evaluate(() => localStorage.setItem("sv:lang", "ru"));
await pg.reload();
await pg.waitForFunction(() => window.__sv);
await settings();
await sizeText();
const ru = await pg.$eval("#pp-performance", e => e.innerText);
const img6 = await snap(pg, "russian");
const english = ru.split("\n").filter(l => /[A-Za-z]{4,}/.test(l));
check("PP-6", !english.length && !axe1.length && !stutter1.length, "Russian page fully translated; axe and the stutter check find nothing", { english, axe1, stutter1 }, img6);
await pg.evaluate(() => localStorage.setItem("sv:lang", "en"));
await finish(browser, pg);
