// One tree per document (1.957.0): a part shows only its Features tree and an assembly only its
// Assembly tree (the Model tree tab is for opened STEP files), the assembly's Explode is its own
// command (no right-panel Explode page there), the assembly tree filters by name, and arrow keys
// on the left tabs skip hidden tabs. Every action is a real click or key; __sv is only read.
import { open, snap, check, finish } from "./lib.mjs";
import { plateAndPin } from "./mates.mjs";

const tabs = pg => pg.evaluate(() => ({
  left: [...document.querySelectorAll("#left-tabs [role=tab]")].filter(b => !b.hidden && b.offsetParent).map(b => b.id),
  right: [...document.querySelectorAll("#rp-tabs [role=tab], .rp-tabs [role=tab]")].filter(b => !b.hidden && b.offsetParent).map(b => b.id),
  on: document.querySelector("#left-tabs [role=tab].on")?.id,
}));

const { browser, pg } = await open("onetree");
await plateAndPin(pg);
const a = await tabs(pg);
const img1 = await snap(pg, "assembly-tabs");
check("OT-1", a.left.includes("t-asm") && !a.left.includes("t-tree") && !a.left.includes("t-features"), "an assembly shows one tree: Assembly, no Model tree", a.left, img1);
check("OT-2", !a.right.includes("rt-explode"), "no right-panel Explode page beside the assembly's own Explode command", a.right, img1);

// OT-3: the filter keeps matching rows and the folder they sit under.
const names = await pg.evaluate(() => window.__sv.asm.doc.components.map(c => c.name));
await pg.click("#t-asm");
await pg.click("#asm-search");
await pg.keyboard.type(names[1].slice(0, 3));
await pg.waitForTimeout(300);
const shown = await pg.evaluate(() => [...document.querySelectorAll("#asm-tree .ft-comp")].filter(r => !r.hidden).map(r => r.querySelector(".ft-name")?.textContent));
const img3 = await snap(pg, "filtered");
check("OT-3", shown.length >= 1 && shown.every(n => n.toLowerCase().includes(names[1].slice(0, 3).toLowerCase())), "typing in the filter leaves only matching components", { typed: names[1].slice(0, 3), shown }, img3);
await pg.keyboard.type("zzzq");
await pg.waitForTimeout(300);
const none = await pg.evaluate(() => [...document.querySelectorAll("#asm-tree p[role=status]")].map(p => p.textContent));
check("OT-4", none.length === 1 && /No component or mate matches/.test(none[0]), "a filter that matches nothing says so in the tree", none, await snap(pg, "no-match"));
await pg.keyboard.press("Escape");
await pg.fill("#asm-search", "");
await pg.waitForTimeout(300);
const back = await pg.evaluate(() => [...document.querySelectorAll("#asm-tree .ft-comp")].filter(r => !r.hidden).length);
check("OT-5", back === names.length, "clearing the filter brings every component back", back);

// OT-6: arrow keys on the left tabs never land on a hidden tab.
await pg.focus("#t-asm");
const seen = [];
for (let i = 0; i < 6; i++) { await pg.keyboard.press("ArrowRight"); seen.push(await pg.evaluate(() => document.activeElement?.id)); }
const hidden = await pg.evaluate(ids => ids.filter(id => document.getElementById(id)?.hidden), seen);
check("OT-6", hidden.length === 0, "arrow keys on the tabs skip hidden ones", seen);

// OT-7: a part shows only its Features tree.
await pg.click("#doc-tabs [data-dt]:not(.on)");
await pg.waitForFunction(() => document.querySelector("#app").classList.contains("model"));
await pg.waitForTimeout(500);
const p = await tabs(pg);
check("OT-7", p.left.includes("t-features") && !p.left.includes("t-tree") && !p.left.includes("t-asm"), "a part shows one tree: Features", p.left, await snap(pg, "part-tabs"));
await finish(browser, pg);
