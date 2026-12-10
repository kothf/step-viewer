// Feature inventory of the running app, taken through the UI the way a person finds things: every command bar tab
// and ▾ flyout (part, sketch, simulation in its three modes, assembly, drawing, PCB view), the File / Display / New
// menus, Settings pages, Help topics, side panel tabs and the right-click menus of a part.
// Writes inventory.json to HT_OUT. sanity.mjs compares it with the sanity list (docs/sanity-tests.md), so a command
// that has no sanity row fails the run: nothing new can slip past the list.
import { writeFileSync } from "node:fs";
import { open, idle, makeBlock, finish, OUT, BASE } from "./lib.mjs";

export async function crawlBar(pg, bar, item = "[data-c]", key = "c") {
  const out = [];
  const tabs = await pg.$$eval("#cm .cm-tabs [id^=cm-t-]", es => es.filter(e => e.offsetParent).map(e => e.id.slice(5)));
  for (const tab of tabs) {
    await pg.click(`#cm-t-${tab}`); await pg.waitForTimeout(150);
    const own = await pg.$$eval(`${bar} ${item}`, (es, key) => es.filter(e => e.offsetParent).map(e => [e.dataset[key], (e.querySelector(".mc-l") ?? e).textContent.trim()]), key);
    for (const [id, label] of own) out.push({ tab, id, label });
    for (const fly of await pg.$$eval(`${bar} [data-fly]`, es => es.filter(e => e.offsetParent).map(e => e.dataset.fly))) {
      await pg.click(`${bar} [data-fly="${fly}"]`); await pg.waitForTimeout(120);
      const items = await pg.$$eval("#mc-menu button, #mc-menu [role=menuitem]", (es, key) => es.map(e => [e.dataset[key] ?? e.dataset.c ?? e.dataset.s ?? "", e.textContent.trim()]), key);
      for (const [id, label] of items) out.push({ tab, id, label, fly });
      await pg.keyboard.press("Escape");
    }
  }
  return out;
}

export async function inventory() {
  const inv = {};
  const { browser, pg } = await open("inventory");
  // start screen, menus and windows
  inv.header = await pg.$$eval("header button", es => es.filter(e => e.offsetParent).map(e => ({ id: e.id || e.dataset.a || "", label: (e.getAttribute("aria-label") || e.title || e.textContent).trim().slice(0, 60) })));
  inv.start = await pg.$$eval("#empty button, #empty [data-a]", es => es.filter(e => e.offsetParent).map(e => ({ id: e.id || e.dataset.a || "", label: e.textContent.trim().slice(0, 60) })));
  await pg.click("#file-btn"); await pg.waitForTimeout(200);
  inv.file = await pg.$$eval("#file-menu [data-f]", es => es.filter(e => !e.dataset.f.startsWith("recent")).map(e => ({ id: e.dataset.f, label: e.textContent.trim() })));
  await pg.keyboard.press("Escape");
  await pg.click("#settings-btn"); await pg.waitForTimeout(400);
  inv.settings = await pg.$$eval("#prefs-dlg [role=tab]", es => es.map(e => ({ id: e.dataset.tab, label: e.textContent.trim() })));
  inv.settingRows = await pg.$$eval("#prefs-dlg .set-row", es => es.length);
  await pg.keyboard.press("Escape"); await pg.waitForTimeout(200);
  await pg.click("#help-btn"); await pg.waitForTimeout(1500);
  inv.help = await pg.$$eval(".hp-nav a[data-topic]", es => es.map(e => ({ id: e.dataset.topic, label: e.textContent.trim() })));
  await pg.keyboard.press("Escape"); await pg.waitForTimeout(200);

  // a part: every command bar tab, flyouts, display menu, side tabs
  await makeBlock(pg);
  inv.part = await crawlBar(pg, "#mc-tools");
  inv.evaluate = await pg.evaluate(async () => {
    document.querySelector("#cm-t-evaluate")?.click();
    await new Promise(r => setTimeout(r, 200));
    return [...document.querySelectorAll("#cm-body button")].filter(e => e.offsetParent).map(e => ({ id: e.id || e.dataset.tool || e.dataset.c || e.dataset.a || "", label: e.textContent.trim().slice(0, 50) }));
  });
  inv.quick = await pg.$$eval("#mc-quick button, #hud button", es => es.filter(e => e.offsetParent).map(e => ({ id: e.dataset.qt || e.dataset.hud || e.dataset.fly || e.id || "", label: (e.title || e.textContent).trim().slice(0, 50) })));
  await pg.click("#display-btn"); await pg.waitForTimeout(200);
  inv.display = await pg.$$eval("#display-menu button, #display-menu input, #display-menu select", es => es.filter(e => e.offsetParent).map(e => ({ id: e.id || e.dataset.a || e.name || "", label: (e.closest("label")?.textContent || e.textContent || e.title).trim().slice(0, 50) })));
  await pg.keyboard.press("Escape");
  inv.sideTabs = await pg.$$eval(".rp-tabs [role=tab], #right [role=tab]", es => es.filter(e => e.offsetParent).map(e => ({ id: e.id, label: e.textContent.trim() })));
  // the simulation bar in each analysis
  if (await pg.$("#cm-t-simulation")) {
    await pg.click("#cm-t-simulation"); await pg.waitForTimeout(300);
    inv.sim = {};
    for (const mode of ["structural", "thermal", "flow"]) {
      const m = await pg.$(`#sim-tools [data-s="mode-${mode}"]`);
      if (m && !(await m.isDisabled())) { await m.click(); await pg.waitForTimeout(300); }
      const list = await pg.$$eval("#sim-tools [data-s]", es => es.filter(e => e.offsetParent).map(e => ({ id: e.dataset.s, label: e.textContent.trim() })));
      for (const fly of await pg.$$eval("#sim-tools [data-fly]", es => es.filter(e => e.offsetParent).map(e => e.dataset.fly))) {
        await pg.click(`#sim-tools [data-fly="${fly}"]`); await pg.waitForTimeout(120);
        list.push(...(await pg.$$eval("#mc-menu [data-s]", es => es.map(e => ({ id: e.dataset.s, label: e.textContent.trim(), fly: true })))));
        await pg.keyboard.press("Escape");
      }
      inv.sim[mode] = list;
    }
  }
  // sketch tools: open a sketch on Top and crawl the Sketch tab with its flyouts
  await pg.click("#cm-t-features").catch(() => {});
  await pg.click('#mc-tools [data-c="sketch"]').catch(() => {});
  await pg.waitForTimeout(300);
  await pg.getByRole("button", { name: "Top (XY)" }).last().click().catch(() => {});
  await pg.waitForTimeout(1200);
  inv.sketch = (await crawlBar(pg, "#mc-tools")).filter(x => x.tab === "sketch");
  await pg.keyboard.press("Escape");
  await finish(browser, pg);

  // the PCB view
  {
    const { browser, pg } = await open("inventory-pcb");
    const { readdirSync } = await import("node:fs");
    const dir = new URL("../fixtures/pcb/", import.meta.url).pathname;
    const { openFiles } = await import("./lib.mjs");
    await openFiles(pg, readdirSync(dir).map(f => dir + f));
    await pg.waitForSelector("#app.gerber", { timeout: 30000 }).catch(() => {});
    inv.pcb = await pg.$$eval("[data-gview], [data-gtool]", es => es.filter(e => e.offsetParent).map(e => ({ id: e.dataset.gview || e.dataset.gtool, label: e.textContent.trim().slice(0, 40) })));
    await finish(browser, pg);
  }

  // an assembly
  {
    const { browser, pg } = await open("inventory-asm");
    await pg.click("#file-btn"); await pg.click('#file-menu [data-f="new-asm"]'); await idle(pg);
    inv.asm = await pg.$$eval("#asm-tools [data-ac]", es => es.filter(e => e.offsetParent).map(e => ({ id: e.dataset.ac, label: e.textContent.trim() })));
    await finish(browser, pg);
  }
  // a drawing
  {
    const { browser, pg } = await open("inventory-drw");
    await makeBlock(pg);
    await pg.click("#file-btn"); await pg.click('#file-menu [data-f="new-drawing"]');
    await pg.waitForSelector("#app.drawing", { timeout: 60000 }).catch(() => {});
    await pg.waitForTimeout(1500);
    inv.drawing = [];
    for (const tab of await pg.$$eval("[data-ctab]", es => es.map(e => e.dataset.ctab))) {
      await pg.click(`[data-ctab="${tab}"]`); await pg.waitForTimeout(150);
      inv.drawing.push(...(await pg.$$eval(`.drw-cg[data-cpane="${tab}"] button`, (es, tab) => es.filter(e => e.offsetParent).map(e => ({ tab, id: e.dataset.a || e.dataset.an || e.dataset.menu || "", label: e.textContent.trim().slice(0, 50) })), tab)));
      for (const m of await pg.$$eval(`.drw-cg[data-cpane="${tab}"] [aria-haspopup=menu]`, es => es.filter(e => e.offsetParent).map((e, i) => i))) {
        const b = pg.locator(`.drw-cg[data-cpane="${tab}"] [aria-haspopup=menu]`).nth(m);
        await b.click(); await pg.waitForTimeout(150);
        inv.drawing.push(...(await pg.$$eval(".drw-menu:not([hidden]) [role=menuitem]", (es, tab) => es.filter(e => e.offsetParent).map(e => ({ tab, id: e.dataset.an || e.dataset.a || "", label: e.textContent.trim(), fly: true })), tab)));
        await pg.keyboard.press("Escape");
      }
    }
    inv.drawingTop = await pg.$$eval(".drw-bar button, .drw-top button", es => es.filter(e => e.offsetParent).map(e => ({ id: e.dataset.a || "", label: e.textContent.trim().slice(0, 40) })));
    await finish(browser, pg);
  }
  return inv;
}

if (process.argv[1]?.endsWith("inventory.mjs")) {
  const inv = await inventory();
  writeFileSync(`${OUT}/inventory.json`, JSON.stringify(inv, null, 1));
  const n = Object.values(inv).reduce((s, v) => s + (Array.isArray(v) ? v.length : typeof v === "object" ? Object.values(v).flat().length : 0), 0);
  console.log(`inventory: ${n} items → ${OUT}/inventory.json (${BASE})`);
}
