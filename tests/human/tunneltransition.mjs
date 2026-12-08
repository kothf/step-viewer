// Flow analysis, free transition in the wind tunnel (docs/FRS-verification.md V5, FR-TRN-001..004): a block made by
// hand, a wind tunnel study, the Boundary layer setting with the air's turbulence, Solve, the laminar share in the
// results and the Boundary layer colours on the model.
import { open, snap, idle, check, finish, makeBlock } from "./lib.mjs";
const { browser, pg } = await open("tunneltransition");
await makeBlock(pg, 120, 40, 12);
await pg.keyboard.press("Escape");
const flow = () => pg.evaluate(() => window.__sv.sim.state().flow);
await pg.click("#cm-t-simulation");
await pg.click('#sim-tools [data-s="mode-flow"]');
await pg.waitForTimeout(200);
await pg.click('#sim-tree [data-a="newtunnel"]');
await idle(pg);
await pg.waitForTimeout(500);
await pg.selectOption('#sim-tree [data-k="flevel"]', process.env.LEVEL || "1");
await idle(pg);

// BL-1: a new study is fully turbulent, and says so; no turbulence field yet.
const sel = '#sim-tree select[data-k="tlayer"]';
const first = await pg.evaluate(s => { const e = document.querySelector(s); return { label: e?.closest("label")?.querySelector("span")?.textContent, value: e?.value, shown: e?.selectedOptions[0]?.textContent, options: [...(e?.options ?? [])].map(o => o.textContent), tu: !!document.querySelector('#sim-tree input[data-k="ttu"]'), tip: e?.closest("label")?.title }; }, sel);
await pg.locator(sel).scrollIntoViewIfNeeded();
check("BL-1", first.label === "Boundary layer" && first.value === "" && first.shown === "Fully turbulent" && first.options.length === 2 && !first.tu && /smooth/.test(first.tip ?? ""),
  "The Wind section has Boundary layer, set to Fully turbulent; its tip says what the two choices mean", first, await snap(pg, "layer-default"));

// BL-2: Free transition brings the air's turbulence, 0.1 % to start; a wrong value is refused under the field, a right one kept.
await pg.selectOption(sel, "free");
await idle(pg);
const tu = '#sim-tree input[data-k="ttu"]';
const t0 = await pg.inputValue(tu), focus0 = await pg.evaluate(() => document.activeElement?.getAttribute("data-k"));
await pg.fill(tu, "lots"); await pg.press(tu, "Enter");
await pg.waitForTimeout(300);
const bad = await pg.evaluate(s => { const e = document.querySelector(s); return { invalid: e?.getAttribute("aria-invalid"), msg: document.querySelector('#sim-tree [data-for="ttu"]')?.textContent ?? "", value: e?.value }; }, tu);
const shotBad = await snap(pg, "layer-bad");
await pg.fill(tu, "0,5"); await pg.press(tu, "Enter");
await idle(pg);
const f2 = await flow();
check("BL-2", t0 === "0.1" && focus0 === "tlayer" && bad.invalid === "true" && /per cent/.test(bad.msg) && bad.value === "lots" && f2.tunnel.layer?.tu === 0.5 && !(await pg.$('#sim-tree [data-for="ttu"]')),
  "Free transition shows Air turbulence 0.1 %; 'lots' is refused with a message under the field and stays for correcting; 0,5 is taken", { t0, focus0, bad, layer: f2.tunnel.layer }, shotBad);
await pg.fill(tu, "0.1"); await pg.press(tu, "Enter");
await idle(pg);

// BL-3: Solve; the results say how much of the surface is laminar and what the drag is worth.
const s0 = Date.now();
await pg.click('#sim-tools [data-s="solve"]');
await pg.waitForTimeout(1500);
await pg.waitForFunction(() => !window.__sv.sim.state().flow.solving, null, { timeout: 900000 });
await pg.waitForTimeout(1500);
const f3 = await flow(), r = f3.tunnel.result;
const res = await pg.evaluate(() => ({ lam: document.querySelector('#sim-tree [data-v="tlam"]')?.textContent ?? "", lamTip: document.querySelector('#sim-tree [data-v="tlam"]')?.title ?? "", note: document.querySelector('#sim-tree [data-v="tslim"]')?.textContent ?? "", low: document.querySelector('#sim-tree [data-v="tbluff"]')?.textContent ?? "", grid: document.querySelector('#sim-tree [data-v="tlayergrid"]')?.textContent ?? "", opts: [...document.querySelectorAll('#sim-legend select[data-k="fsurf"] option')].map(o => o.value) }));
await pg.locator('#sim-tree [data-v="tlam"]').scrollIntoViewIfNeeded();
check("BL-3", !f3.error && !!r?.transition && r.transition.laminar > 0.02 && r.transition.laminar < 0.98 && /^\d+ %$/.test(res.lam) && /0\.1 %/.test(res.lamTip) && /[Ff]ree transition/.test(res.note) && /Reynolds/.test(res.low) && /level 7/.test(res.grid) && res.opts.includes("layer"),
  "After Solve the results show the laminar share of the surface, a drag statement for free transition and a warning for the low Reynolds number; the Wind section says the grid level is too coarse; the legend offers Boundary layer", { secs: (Date.now() - s0) / 1000, error: f3.error, cd: r?.cd, transition: r?.transition && { laminar: r.transition.laminar, separated: r.transition.separated, bubble: r.transition.bubble, fronts: r.transition.sides?.length }, res }, await snap(pg, "layer-results"));

// BL-4: Boundary layer colours on the model, with a key of two colours in place of the scale.
await pg.selectOption('#sim-legend select[data-k="fsurf"]', "layer");
await pg.waitForFunction(() => window.__sv.sim.state().flow.plot.surf?.kind === "layer" && document.querySelector('#sim-legend [data-v="blkey"]'), null, { timeout: 60000 });
await pg.waitForTimeout(800);
const key = await pg.evaluate(() => ({ items: [...document.querySelectorAll('#sim-legend [data-v="blkey"] li')].map(x => x.textContent.trim()), ramp: !!document.querySelector("#sim-legend .flow-surf ~ .ana-ramp"), focus: document.activeElement?.getAttribute("data-k"), surf: window.__sv.sim.state().flow.plot.surf }));
check("BL-4", key.items.join() === "Laminar,Turbulent" && key.focus === "fsurf" && key.surf?.points > 0,
  "On the model ▸ Boundary layer colours the faces laminar or turbulent, with a key naming the two colours; focus stays on the list", key, await snap(pg, "layer-colours"));

// BL-5: back to Fully turbulent: the results are marked out of date, and the legend falls back to the pressure coefficient after the next solve.
await pg.selectOption(sel, "");
await idle(pg);
const stale = await pg.evaluate(() => ({ stale: !!document.querySelector('#sim-tree [data-v="flowstale"]'), tu: !!document.querySelector('#sim-tree input[data-k="ttu"]') }));
await pg.keyboard.press("Control+z");
await idle(pg);
const back = await flow();
check("BL-5", stale.stale && !stale.tu && back.tunnel.layer?.tu === 0.1, "Fully turbulent again makes the results out of date and hides the turbulence field; Ctrl+Z brings Free transition back", { stale, layer: back.tunnel.layer }, await snap(pg, "layer-undo"));

// BL-6: Russian.
if (await pg.evaluate(() => document.documentElement.lang) !== "ru") await pg.click("#lang-btn");
await pg.waitForTimeout(600);
const ru = await pg.evaluate(() => [document.querySelector('#sim-tree select[data-k="tlayer"]')?.closest("label")?.textContent, document.querySelector('#sim-tree input[data-k="ttu"]')?.closest("label")?.querySelector("span")?.textContent, document.querySelector('#sim-tree [data-v="tlam"]')?.previousElementSibling?.textContent, document.querySelector('#sim-tree [data-v="tslim"]')?.textContent, document.querySelector('#sim-legend [data-v="blkey"]')?.textContent].join(" | "));
check("BL-6", /[а-я]/i.test(ru) && !/[A-Za-z]{4,}/.test(ru.replace(/NACA|XFOIL/g, "")), "In Russian the setting, the field, the laminar share, the drag statement and the key are Russian", { ru }, await snap(pg, "layer-ru"));

await finish(browser, pg);
