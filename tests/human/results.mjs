// Analysis results kept with the model (list /mnt/project-files/tests/results-storage-tests.md): every kind of study is
// set up and solved by hand, the model saved, the browser closed, and the file opened again in a new browser with no
// disk cache. What the screen showed before must be there again without solving. ONLY = section letters:
// T topology, K buckling + large deflection + warm-up, F flow with a film into a thermal study, W wind tunnel and two
// flow studies, V vault, A assembly folder with a part that has its own study, D deleted studies, unsaved mark, damage.
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { open, snap, idle, screenOf, clickAt, check, finish, makeBlock, saveModel, openFiles, cmd } from "./lib.mjs";
import { view } from "./funclib.mjs";

const ONLY = (process.env.ONLY || "T,K,F,W,V,A,D").split(",");
const TMP = process.env.HT_TMP || "/tmp/results-ht";
mkdirSync(TMP, { recursive: true });
let browser, pg;
const sim = () => pg.evaluate(() => window.__sv.sim.state());
const near = (a, b, tol = 1e-3) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tol * Math.max(1e-12, Math.abs(b));
const start = async (name, q = "&nocache") => { ({ browser, pg } = await open(`results-${name}`, q)); pg.on("dialog", d => d.accept()); };
const reopen = async (name, files, q = "&nocache") => { await finish(browser, pg).catch(() => {}); await start(name, q); await openFiles(pg, files); await pg.click("#cm-t-simulation"); await pg.waitForTimeout(1500); };
const field = async (sel, v) => { await pg.fill(sel, v); await pg.press(sel, "Tab"); await pg.waitForTimeout(250); };
const ok = async () => { await pg.click("#sim-pm .pm-ok"); await idle(pg); };
const bar = async s => { const b = await pg.$(`#sim-tools [data-s="${s}"]`); if (b && await b.isVisible()) await b.click(); else { const { simCmd } = await import("./lib.mjs"); await simCmd(pg, s); } await idle(pg); };
const steel = async () => { await pg.click("#cm-t-simulation"); await bar("mat"); await pg.waitForSelector("#mat-dlg[open]"); await pg.fill("#mat-q", "S235"); await pg.waitForTimeout(300); await pg.click("#mat-dlg .mat-list li"); await pg.click('#mat-dlg [data-a="ok"]'); await idle(pg); };
const solved = async (kind, ms = 400000) => { await pg.waitForFunction(k => { const s = window.__sv.sim.state(); return !s.running && (s.error || (s.done && !s.stale && s.kind === k)); }, kind, { timeout: ms }); await pg.waitForTimeout(400); return sim(); };
const flowSolved = async () => { await pg.waitForFunction(() => { const f = window.__sv.sim.state().flow; return f && !f.solving && (f.error || f.result || f.tunnel?.result); }, null, { timeout: 400000 }); await pg.waitForTimeout(2500); return (await sim()).flow; };
const study = async id => { await pg.selectOption('#sim-tree select[data-k="study"]', id); await pg.waitForTimeout(2500); };
const studies = () => pg.evaluate(() => (window.__sv.model?.store?.doc?.studies ?? []).map(s => ({ id: s.id, name: s.name, kind: s.kind })));
const mb = f => +(statSync(f).size / 1048576).toFixed(2);
const text = sel => pg.evaluate(s => document.querySelector(s)?.textContent.trim() ?? "", sel);
const toasts = () => pg.evaluate(() => [...document.querySelectorAll(".toast")].map(x => x.textContent.trim()));
const save = async name => { await pg.mouse.click(700, 860); return saveModel(pg, TMP, name); };
/** A block with one end held and a load on the other, ready to solve. */
const held = async (kind, load) => { if (kind !== "new") await bar(kind); else await bar("new"); await view(pg, "left"); await bar("fixed"); await clickAt(pg, await screenOf(pg, [-50, 0, 5])); await pg.waitForTimeout(250); await ok(); await view(pg, "iso"); await bar("force"); await clickAt(pg, await screenOf(pg, [0, 0, 10])); await field('#sim-pm [data-n="value"]', load); await ok(); };
/** A tube along Z (R 15, r 10, L 80) with 2 L/min of water in at the top and out at the bottom. */
const tube = async () => {
  const R = 15, r = 10, L = 80;
  await pg.click("#file-btn"); await pg.click('#file-menu [data-f="new-part"]'); await idle(pg);
  await cmd(pg, "Sketch"); await pg.waitForTimeout(300);
  await pg.getByRole("button", { name: "Top (XY)" }).last().click(); await pg.waitForTimeout(1200);
  for (const q of [R, r]) { await pg.click('#mc-tools [data-c="sk:circle"]'); await clickAt(pg, await screenOf(pg, [0, 0, 0])); await clickAt(pg, await screenOf(pg, [q, 0, 0])); await pg.keyboard.press("Escape"); }
  await pg.click('#mc-tools [data-c="extrude"]'); await pg.waitForTimeout(800);
  const dp = await pg.$('#mc-pm input[data-num="depth"]'); await dp.fill(String(L)); await dp.press("Enter"); await idle(pg);
  if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok");
  await idle(pg); await pg.keyboard.press("Escape"); await pg.mouse.move(700, 450); await pg.keyboard.press("0"); await pg.waitForTimeout(900);
  await pg.click("#cm-t-simulation"); await pg.click('#sim-tools [data-s="mode-flow"]'); await pg.click('#sim-tree [data-a="newflow"]'); await idle(pg);
  const lid = async z => { const p = await screenOf(pg, [(R + r) / 2, 0, z]); await pg.mouse.move(p[0], p[1]); await pg.waitForTimeout(500); await clickAt(pg, p); await pg.waitForSelector("#sim-pm .pm-ok"); };
  await lid(L); await field('#sim-pm [data-k="oval"]', "2 L/min"); await ok();
  await pg.mouse.move(700, 450);
  for (let i = 0; i < 2; i++) { await pg.keyboard.press("Shift+ArrowUp"); await pg.waitForTimeout(800); }
  await lid(0); await ok();
  await pg.waitForFunction(() => { const s = window.__sv.sim.state().flow.region; return s && s.state !== "checking"; }, null, { timeout: 120000 });
  await pg.waitForTimeout(300);
};
async function section(k, fn) {
  if (!ONLY.includes(k)) return;
  const t0 = Date.now();
  try { await fn(); } catch (e) { check(`${k}-stop`, false, "the section ran to its end", { error: String(e.message).split("\n")[0].slice(0, 300) }, await snap(pg, `${k}-stop`).catch(() => "")); }
  await finish(browser, pg).catch(() => {});
  console.log(`# section ${k}: ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}

await section("T", async () => {
  await start("T");
  await makeBlock(pg, 100, 40, 10); await pg.keyboard.press("Escape");
  await steel();
  await held("newtopology", "1 kN");
  await pg.selectOption('#sim-tree [data-k="topolevel"]', "coarse"); await idle(pg);
  await bar("solve");
  await pg.waitForFunction(() => { const s = window.__sv.sim.state().topo; return s.solves >= 1 && !s.solving; }, null, { timeout: 400000 });
  await pg.waitForTimeout(500);
  const a = (await sim()).topo;
  await snap(pg, "T-solved");
  const f = await save("Topo");
  await reopen("T2", [f]);
  const b = (await sim()).topo;
  check("RS-T1", a.result && b.result && !b.result.stale && near(b.result.vol, a.result.vol) && near(b.result.cFull / b.result.c, a.result.cFull / a.result.c) && b.drawn && near(b.shapeVol, a.shapeVol, 0.005),
    "a topology result comes back with its numbers and its shape on the model", { before: a.result && [a.result.vol, a.shapeVol], after: b.result && [b.result.vol, b.shapeVol, b.drawn, b.result.stale], mb: mb(f) }, await snap(pg, "T-back"));
  const btn = await pg.$('#sim-tree [data-a="topopart"]:not([disabled])');
  if (btn) { await btn.click(); await pg.waitForFunction(() => (window.__sv.model?.store?.doc?.features ?? []).some(x => x.name === "Lighten"), null, { timeout: 120000 }).catch(() => {}); await idle(pg); }
  const made = await pg.evaluate(() => (window.__sv.model?.store?.doc?.features ?? []).map(x => x.name));
  check("RS-T2", !!btn && made.includes("Lighten"), "Make a part works from the reopened result", { btn: !!btn, made }, await snap(pg, "T-part"));
});

await section("K", async () => {
  await start("K");
  await makeBlock(pg, 100, 20, 10); await pg.keyboard.press("Escape");
  await steel();
  await held("new", "3 kN");
  await pg.selectOption('#sim-tree [data-k="passes"]', "1").catch(() => {}); await idle(pg);
  await pg.check('#sim-tree [data-k="large"]'); await idle(pg);
  if (await pg.$('#sim-tree [data-k="fat"]')) { await pg.check('#sim-tree [data-k="fat"]'); await idle(pg); }
  await bar("solve");
  const a = await solved("static"), fatA = a.fatigue;
  await held("newbuckling", "3 kN");
  await bar("solve");
  const b = await solved("buckling");
  await pg.click('#sim-tools [data-s="mode-thermal"]'); await idle(pg);
  if ((await sim()).kind !== "thermal") await bar("newthermal");
  await bar("heat"); await clickAt(pg, await screenOf(pg, [0, 0, 10])); await field('#sim-pm [data-n="value"]', "10 W"); await ok();
  await pg.click('#sim-tree [data-a="surround"]'); await idle(pg);
  await bar("transient");
  await field('#sim-tree [data-k="tend"]', "600"); await idle(pg);
  await bar("solve");
  const c = await solved("thermal");
  await snap(pg, "K-warm");
  const ids = await studies(), f = await save("Kinds");
  await reopen("K2", [f]);
  const c2 = await sim();
  check("RS-K1", c2.kind === "thermal" && c2.done && !c2.stale && c2.fromFile && c2.transient?.times?.length === c.transient?.times?.length && near(c2.transient?.max?.at?.(-1), c.transient?.max?.at?.(-1)),
    "a warm-up comes back with every output time", { times: [c.transient?.times?.length, c2.transient?.times?.length], end: [c.transient?.max?.at?.(-1), c2.transient?.max?.at?.(-1)], err: c.error, mb: mb(f) }, await snap(pg, "K-warm-back"));
  await study(ids[0].id);
  const a2 = await sim();
  check("RS-K2", a2.done && !a2.stale && near(a2.maxU, a.maxU) && a2.nl?.lambda?.length === a.nl?.lambda?.length && JSON.stringify(a2.fatigue?.life) === JSON.stringify(fatA?.life), "large deflection comes back with its load steps and its fatigue life", { maxU: [a.maxU, a2.maxU], steps: [a.nl?.lambda?.length, a2.nl?.lambda?.length], fatigue: [fatA?.life, a2.fatigue?.life], err: a.error }, await snap(pg, "K-large-back"));
  await study(ids[1].id);
  const b2 = await sim();
  check("RS-K3", b2.done && !b2.stale && b2.modes?.length === b.modes?.length && near(b2.modes?.[0]?.factor, b.modes?.[0]?.factor), "buckling factors and shapes come back", { f: [b.modes?.[0]?.factor, b2.modes?.[0]?.factor], err: b.error }, await snap(pg, "K-buckling-back"));
});

await section("F", async () => {
  await start("F");
  await tube();
  await pg.check('#sim-tree [data-k="fheat"]'); await idle(pg);
  await pg.selectOption('#sim-tree [data-k="fwalls"]', "temp"); await idle(pg);
  await bar("solve");
  const a = await flowSolved();
  await snap(pg, "F-solved");
  await pg.click('#sim-tools [data-s="mode-thermal"]'); await idle(pg);
  if ((await sim()).kind !== "thermal") await bar("newthermal");
  await steel();
  await bar("heat"); await pg.waitForSelector("#sim-pm .pm-ok"); await pg.check('#sim-pm [data-k="body"]'); await field('#sim-pm [data-n="value"]', "20 W"); await ok();
  await bar("conv"); await pg.waitForSelector("#sim-pm .pm-ok"); await pg.check('#sim-pm [data-k="all"]'); await pg.waitForTimeout(250); await pg.selectOption('#sim-pm [data-k="film"]', "flow"); await pg.waitForTimeout(300); await ok();
  await bar("solve");
  const t = await solved("thermal");
  const ids = await studies(), f = await save("Tube");
  // a second solve reads the films at the wall temperatures of the first: here and in the reopened file alike
  await bar("solve"); await pg.waitForTimeout(500); const tt = await solved("thermal");
  await reopen("F2", [f]);
  await pg.waitForTimeout(2500);
  const t2 = await sim();
  check("RS-F1", !t.error && t2.kind === "thermal" && t2.done && !t2.stale && near(t2.thermal?.max, t.thermal?.max), "a thermal study with its film from a flow study comes back up to date", { max: [t.thermal?.max, t2.thermal?.max], stale: t2.stale, err: t.error, mb: mb(f) }, await snap(pg, "F-thermal-back"));
  await study(ids[0].id); await pg.waitForTimeout(3000);
  const b = (await sim()).flow, q = r => r?.openings?.map(o => o.q);
  check("RS-F2", a.result && b.result && !b.result.stale && b.result.openings.every((o, i) => near(o.q, a.result.openings[i].q) && Math.abs(o.p - a.result.openings[i].p) <= 1e-3 * Math.abs(a.result.drop || 1)) && near(b.result.heat?.walls, a.result.heat?.walls), "the flow's numbers come back: openings, pressure drop, wall heat", { q: [q(a.result), q(b.result)], heat: [a.result?.heat?.walls, b.result?.heat?.walls], err: a.error }, await snap(pg, "F-flow-back"));
  check("RS-F3", b.plot?.shown?.includes("slice") && b.plot.shown.includes("streams") && !b.plot.lost && near(b.plot.range?.v, a.plot.range?.v) && near(b.plot.range?.pmax, a.plot.range?.pmax) && b.plot.lines === a.plot.lines, "the cut plane and streamlines are drawn without solving again", { before: [a.plot?.shown, a.plot?.lines, a.plot?.range], after: [b.plot?.shown, b.plot?.lines, b.plot?.range, b.plot?.lost] });
  await study(ids[1].id);
  if (t2.done) { await bar("solve"); await pg.waitForTimeout(500); const t3 = await solved("thermal"); check("RS-F4", !t3.error && near(t3.thermal?.max, tt.thermal?.max, 2e-3), "the thermal study solves again from the reopened flow, with the same answer", { max: [tt.thermal?.max, t3.thermal?.max], err: t3.error }, await snap(pg, "F-thermal-again")); }
  else check("RS-F4", false, "the thermal study solves again from the reopened flow, with the same answer", {});
});

await section("W", async () => {
  await start("W");
  await makeBlock(pg, 100, 60, 20); await pg.keyboard.press("Escape");
  await pg.click("#cm-t-simulation"); await pg.click('#sim-tools [data-s="mode-flow"]'); await pg.click('#sim-tree [data-a="newtunnel"]'); await idle(pg);
  await pg.selectOption('#sim-tree [data-k="flevel"]', "1").catch(() => {}); await idle(pg);
  await bar("solve");
  const a = await flowSolved();
  await snap(pg, "W-solved");
  await pg.click('#sim-tree [data-a="dupstudy"]'); await idle(pg);
  const ids = await studies();
  await field('#sim-tree [data-k="tspeed"]', "20"); await idle(pg);
  await bar("solve"); await pg.waitForTimeout(600);
  await pg.waitForFunction(() => { const f = window.__sv.sim.state().flow; return !f.solving; }, null, { timeout: 400000 }); await pg.waitForTimeout(2000);
  const b = (await sim()).flow;
  await study(ids[0].id); await pg.waitForTimeout(2500);
  const a1 = (await sim()).flow;
  check("RS-W1", a.tunnel?.result && a1.tunnel?.result && near(a1.tunnel.result.drag, a.tunnel.result.drag, 1e-6) && !a1.plot?.lost && a1.plot?.shown?.includes("slice"), "back in the first of two solved flow studies its results and plots are still there", { drag: [a.tunnel?.result?.drag, a1.tunnel?.result?.drag], plots: a1.plot?.shown }, await snap(pg, "W-first-again"));
  const f = await save("Wind");
  await reopen("W2", [f]); await pg.waitForTimeout(2500);
  const a2 = (await sim()).flow;
  check("RS-W2", a2.tunnel?.result && near(a2.tunnel.result.drag, a.tunnel?.result?.drag) && a2.plot?.shown?.includes("slice") && a2.plot.shown.includes("surface"), "a wind tunnel result comes back with forces and the colours on the model", { drag: [a.tunnel?.result?.drag, a2.tunnel?.result?.drag], plots: a2.plot?.shown, cells: a.tunnel?.result?.cells, h: a.tunnel?.result?.h, level: a.level, mb: mb(f) }, await snap(pg, "W-back"));
  await study(ids[1].id); await pg.waitForTimeout(2500);
  const b2 = (await sim()).flow;
  check("RS-W3", b.tunnel?.result && b2.tunnel?.result && near(b2.tunnel.result.drag, b.tunnel.result.drag), "the second flow study's result comes back too", { drag: [b.tunnel?.result?.drag, b2.tunnel?.result?.drag] }, await snap(pg, "W-second-back"));
});

await section("V", async () => {
  await start("V");
  const dlg = "#vault-dlg[open]";
  const vmenu = async id => { if (await pg.isVisible("#vault-menu")) { await pg.keyboard.press("Escape"); await pg.waitForTimeout(150); } await pg.click("#vault-btn"); await pg.waitForSelector(`#vault-menu [data-v="${id}"]`, { timeout: 5000 }); await pg.click(`#vault-menu [data-v="${id}"]`); await pg.waitForTimeout(700); };
  const vinfo = () => pg.evaluate(() => { const v = window.__sv.vault.vault; return window.__sv.vault.files.filter(f => !f.deleted).map(f => ({ id: f.id, path: f.path, n: v.latest(f).n, size: v.latest(f).size ?? 0, co: f.checkout?.user ?? "" })); });
  const modified = () => pg.evaluate(async () => { const p = window.__sv.vault, f = p.files.find(x => !x.deleted); return (await p.vault.status(f)).modified; });
  await vmenu("new-ws"); await pg.keyboard.type(`Res${Date.now() % 100000}`); await pg.keyboard.press("Enter");
  await pg.waitForFunction(() => document.querySelector("#vault-btn").classList.contains("on"));
  await makeBlock(pg, 100, 20, 10); await pg.keyboard.press("Escape"); await steel(); await held("new", "1 kN"); await bar("solve");
  const a = await solved("static");
  await vmenu("save"); await pg.waitForTimeout(3000);
  await vmenu("ci"); await pg.waitForSelector(dlg); await pg.keyboard.type("With results"); await pg.click(`${dlg} button[value="ok"]`); await pg.waitForTimeout(2500);
  const v1 = await vinfo();
  await vmenu("co"); await pg.waitForTimeout(1500);
  await pg.mouse.click(700, 860); await pg.keyboard.press("Control+s"); await pg.waitForTimeout(3000);
  const same = await modified();
  check("RS-V1", v1.length === 1 && same === false, "a part saved again with the same results counts as unchanged (no new version)", { v1, modified: same }, await snap(pg, "V-same"));
  await pg.click("#cm-t-simulation");
  await pg.evaluate(() => document.querySelector('#sim-tree .sim-loads .sim-row [data-a="edit"]').click()); await pg.waitForTimeout(300);
  await field('#sim-pm [data-n="value"]', "2 kN"); await ok(); await bar("solve"); const b = await solved("static");
  await pg.mouse.click(700, 860); await pg.keyboard.press("Control+s"); await pg.waitForTimeout(3000);
  await vmenu("ci"); await pg.waitForSelector(dlg); await pg.keyboard.type("Twice the load"); await pg.click(`${dlg} button[value="ok"]`); await pg.waitForTimeout(2500);
  const v2 = await vinfo();
  const back = async n => pg.evaluate(async n => { const p = window.__sv.vault, f = p.files.find(x => !x.deleted); const b = await p.vault.object(f.versions.find(x => x.n === n).sha); return Array.from(b); }, n);
  for (const n of [1, 2]) writeFileSync(`${TMP}/v${n}.mcadprt`, Buffer.from(await back(v1[0].n + n - 1)));
  await reopen("V2", [`${TMP}/v1.mcadprt`]); const r1 = await sim();
  await reopen("V3", [`${TMP}/v2.mcadprt`]); const r2 = await sim();
  check("RS-V2", v2[0]?.n === v1[0].n + 1 && r1.done && !r1.stale && near(r1.maxU, a.maxU) && r2.done && !r2.stale && near(r2.maxU, b.maxU), "each version in the vault holds the results of its own set-up", { v2, u: [a.maxU, r1.maxU, b.maxU, r2.maxU], mb: [mb(`${TMP}/v1.mcadprt`), mb(`${TMP}/v2.mcadprt`)] }, await snap(pg, "V-version2"));
});

await section("A", async () => {
  const FOLDER = "results-ht";
  await start("A", `&nocache&asmfolder=${FOLDER}`);
  await pg.evaluate(async f => { await (await navigator.storage.getDirectory()).removeEntry(f, { recursive: true }).catch(() => {}); }, FOLDER);
  await makeBlock(pg, 100, 20, 10); await pg.keyboard.press("Escape"); await steel(); await held("new", "1 kN"); await bar("solve");
  const a = await solved("static");
  await pg.click("#file-btn"); await pg.click('#file-menu [data-f="asm-part"]');
  await pg.waitForFunction(() => document.querySelector("#app").classList.contains("asm"), null, { timeout: 30000 }); await pg.waitForTimeout(1500); await idle(pg);
  const saveAsm = async () => { await pg.mouse.click(700, 860); await pg.keyboard.press("Control+s"); await pg.waitForTimeout(800); if (await pg.isVisible("#name-dlg[open]")) { await pg.fill("#name-dlg-in", "Set.mcadasm"); await pg.keyboard.press("Enter"); } await pg.waitForTimeout(3500); };
  await saveAsm();
  const files = () => pg.evaluate(async f => { const out = {}; for await (const [n, h] of (await (await navigator.storage.getDirectory()).getDirectoryHandle(f, { create: true })).entries()) if (h.kind === "file") out[n] = Array.from(new Uint8Array(await (await h.getFile()).arrayBuffer())); return out; }, FOLDER);
  const got = await files(), part = Object.keys(got).find(n => n.endsWith(".mcadprt"));
  if (part) writeFileSync(`${TMP}/${part}`, Buffer.from(got[part]));
  if (part) await reopen("A2", [`${TMP}/${part}`]);
  const b = part ? await sim() : {};
  check("RS-A1", part && b.done && !b.stale && near(b.maxU, a.maxU), "a part written by its assembly's Save keeps the results of its own studies", { files: Object.fromEntries(Object.entries(got).map(([k, v]) => [k, v.length])), u: [a.maxU, b.maxU], done: b.done }, await snap(pg, "A-part"));
});

await section("D", async () => {
  await start("D");
  await makeBlock(pg, 100, 20, 10); await pg.keyboard.press("Escape"); await steel(); await held("new", "1 kN");
  const f0 = await save("Del");
  void f0;
  const dirty0 = await pg.evaluate(() => window.__sv.modeller.dirty);
  await bar("solve"); const a = await solved("static");
  const dirty1 = await pg.evaluate(() => window.__sv.modeller.dirty);
  check("RS-D1", !dirty0 && dirty1, "after a solve the part counts as unsaved, so closing asks before the results are lost", { before: dirty0, after: dirty1 }, await snap(pg, "D-dirty"));
  await pg.waitForTimeout(1500);
  const note = await text("#sim-tree .sim-store");
  check("RS-D2", /\d(\.\d+)?\s?(MB|KB)/.test(note) && !!(await pg.$('#sim-tree [data-a="delresults"]')), "the study says how big its results are and offers to delete them", { a: a.maxU }, await snap(pg, "D-size"));
  const f1 = `${TMP}/WithResults.mcadprt`; writeFileSync(f1, readFileSync(await save()));
  // Delete results: gone, the part has something to save; Undo brings them back
  await pg.locator('#sim-tree [data-a="delresults"]').scrollIntoViewIfNeeded();
  await pg.click('#sim-tree [data-a="delresults"]'); await pg.waitForTimeout(500);
  const g1 = await sim(), focus = await pg.evaluate(() => document.activeElement?.dataset?.s ?? document.activeElement?.dataset?.a ?? document.activeElement?.tagName), imgG = await snap(pg, "D-deleted");
  await pg.locator(".toast .toast-act").last().click(); await pg.waitForTimeout(1200);
  const g2 = await sim();
  check("RS-D6", !g1.done && focus === "solve" && g2.done && !g2.stale && near(g2.maxU, a.maxU), "Delete results takes them away with the keyboard on Solve; Undo brings them back", { gone: !g1.done, focus, back: g2.maxU }, imgG);
  // Settings: not saved with the model
  await pg.keyboard.press("Control+,"); await pg.waitForSelector("#prefs-dlg[open]"); await pg.click("#prefs-dlg #pt-analysis"); await pg.waitForTimeout(200); await pg.uncheck('[data-p="simSaveResults"]'); await pg.click('#prefs-dlg [data-a="ok"]'); await pg.waitForTimeout(400);
  const said = await text("#sim-tree .sim-store"), imgS = await snap(pg, "D-off");
  const fOff = await save();
  const offMb = mb(fOff);
  await pg.click('#sim-tree [data-a="storeset"]'); await pg.waitForSelector("#prefs-dlg[open]"); await pg.check('[data-p="simSaveResults"]'); await pg.click('#prefs-dlg [data-a="ok"]'); await pg.waitForTimeout(300);
  check("RS-D7", /Not saved with the model/.test(said) && offMb < 0.1, "with Save results with the model off the file has none, and the study says so with a way to Settings", { said, offMb, onMb: mb(f1) }, imgS);
  await pg.click('#sim-tree [data-a="delstudy"]'); await idle(pg);
  await held("newbuckling", "1 kN");
  await pg.waitForTimeout(1200);
  const s = await sim();
  check("RS-D3", s.kind === "buckling" && !s.done, "a new study made after deleting a solved one starts without that study's results", { kind: s.kind, done: s.done, stale: s.stale }, await snap(pg, "D-new"));
  const f2 = await save("Del2");
  await reopen("D2", [f2]);
  const s2 = await sim();
  check("RS-D4", s2.kind === "buckling" && !s2.done, "nor after the file is opened again", { kind: s2.kind, done: s2.done, mb: [mb(f1), mb(f2)] }, await snap(pg, "D-new-back"));
  // a byte changed in the middle of the results: the part still opens, and the person is told
  const bytes = readFileSync(f1), at = bytes.indexOf(Buffer.from("results.mcadres")), i = at + 15 + 3000;
  for (let k = 0; k < 40; k++) bytes[i + k] ^= 0x5a;
  const head = bytes.subarray(0, bytes.length); writeFileSync(`${TMP}/Bad.mcadprt`, head);
  await finish(browser, pg).catch(() => {}); await start("D3"); await openFiles(pg, [`${TMP}/Bad.mcadprt`]); await pg.waitForTimeout(600);
  const ts = await toasts(), opened = await pg.evaluate(() => window.__sv.model?.store?.doc?.features?.length ?? 0);
  check("RS-D5", opened > 0 && ts.some(x => /results/i.test(x)), "a part whose results are damaged opens without them and says so", { opened, ts }, await snap(pg, "D-damaged"));
});
process.exit(0);
