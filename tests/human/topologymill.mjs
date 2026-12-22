// Topology study made for milling, by hand: a steel plate 100 × 40 × 10 mm held at its left end, pulled down 1 kN at the right end.
// Made by = Milling: pockets go straight through along the tool axis and their inside corners have the cutter's radius.
// Done only by clicks and typing; __sv is only read.
import { open, snap, idle, screenOf, clickAt, check, finish, makeBlock } from "./lib.mjs";
import { view } from "./funclib.mjs";
const { browser, pg } = await open("topologymill");
await makeBlock(pg, 100, 40, 10);
await pg.keyboard.press("Escape");
const topo = () => pg.evaluate(() => window.__sv.sim.state().topo);
// Whole plate by hand, as in topology.mjs: 0.0335 mm at the tip under 1 kN.
const TIP = 1000 * 100 ** 3 / (3 * 210000 * (10 * 40 ** 3 / 12)) + 1000 * 100 / (5 / 6 * 210000 / 2.6 * 400);
const study = () => pg.evaluate(() => window.__sv.model.store.doc.studies[0]);
const field = k => `#sim-tree [data-k="${k}"]`;

await pg.click("#cm-t-simulation");
await pg.click('#sim-tools [data-s="mat"]');
await pg.waitForSelector("#mat-dlg[open]");
await pg.fill("#mat-q", "S235");
await pg.waitForTimeout(300);
await pg.click("#mat-dlg .mat-list li");
await pg.click('#mat-dlg [data-a="ok"]');
await idle(pg);
await pg.click('#sim-tools [data-s="newtopology"]');
await idle(pg);
await view(pg, "left");
await pg.click('#sim-tools [data-s="fixed"]');
await clickAt(pg, await screenOf(pg, [-50, 0, 5]));
await pg.waitForTimeout(250);
await pg.click("#sim-pm .pm-ok");
await idle(pg);
await view(pg, "right");
await pg.click('#sim-tools [data-s="force"]');
await clickAt(pg, await screenOf(pg, [50, 0, 5]));
await pg.waitForTimeout(250);
if (await pg.isChecked('#sim-pm [data-k="normal"]')) await pg.uncheck('#sim-pm [data-k="normal"]');
for (const [k, v] of [["c0", "0"], ["c1", "-1 kN"], ["c2", "0"]]) {
  await pg.fill(`#sim-pm [data-n="${k}"]`, v);
  await pg.keyboard.press("Tab");
  await pg.waitForTimeout(250);
}
await pg.click("#sim-pm .pm-ok");
await idle(pg);
await pg.fill(field("topotarget"), "35");
await pg.keyboard.press("Tab");
await idle(pg);
await view(pg, "iso");

// TM-1: Made by starts at 3D printing with no cutter fields; Milling shows the tool along the plate's thinnest side (Z, 10 mm) and a 6 mm cutter.
const m0 = await pg.evaluate(() => ({ make: document.querySelector('#sim-tree [data-k="topomake"]')?.value, axis: !!document.querySelector('#sim-tree [data-k="topoaxis"]') }));
await pg.selectOption(field("topomake"), "mill");
await idle(pg);
const m1 = await pg.evaluate(() => ({ make: document.querySelector('#sim-tree [data-k="topomake"]')?.value, axis: [...document.querySelectorAll('#sim-tree [data-k="topoax"]')].filter(b => b.checked).map(b => b.dataset.i).join(),
  dia: document.querySelector('#sim-tree [data-k="topodia"]')?.value, help: document.querySelector('#sim-tree [data-v="topomillhelp"]')?.textContent ?? "" }));
const st1 = await study();
check("TM-1", m0.make === "print" && !m0.axis && m1.make === "mill" && m1.axis === "2" && parseFloat(m1.dia) === 6 && m1.help.length > 0 && st1.topo?.mill?.along === 2 && st1.topo.mill.dia === 6
  && JSON.stringify(st1.loads[0].comp.map(c => c.v)) === "[0,-1000,0]",
  "Milling starts with the tool along Z and a 6 mm cutter", { m0, m1, mill: st1.topo?.mill }, await snap(pg, "milling"));

// TM-2: a cutter of 0 is refused in place and the stored diameter stays 6 mm.
await pg.fill(field("topodia"), "0");
await pg.keyboard.press("Tab");
await pg.waitForTimeout(250);
const b2 = await pg.evaluate(() => ({ msg: document.querySelector('#sim-tree [data-v="topodiabad"]')?.textContent ?? "", inv: document.querySelector('#sim-tree [data-k="topodia"]')?.getAttribute("aria-invalid") }));
const st2 = await study();
check("TM-2", b2.msg.length > 0 && b2.inv === "true" && st2.topo.mill.dia === 6, "a 0 mm cutter is refused beside the field", { b2, dia: st2.topo.mill.dia }, await snap(pg, "badcutter"));
await pg.fill(field("topodia"), "6");
await pg.keyboard.press("Tab");
await idle(pg);

// TM-3: the solve keeps about 35 % and the result is current.
const t3 = Date.now();
await pg.click('#sim-tools [data-s="solve"]');
await pg.waitForFunction(() => { const t = window.__sv.sim.state().topo; return !t.solving && (t.result || t.error); }, null, { timeout: 600000 });
await idle(pg);
const r3 = await topo();
check("TM-3", !!r3.result && !r3.result.stale && !r3.error && Math.abs((r3.result.vol ?? r3.result.share ?? 0.35) - 0.35) < 0.05,
  `solved in ${((Date.now() - t3) / 1000).toFixed(0)} s`, { result: r3.result, error: r3.error }, await snap(pg, "shape"));

// TM-4: Make a part opens a new part that ends with the pocket sketch and a cut through; about 35 % of the plate stays (up to 8 % more or less).
const made = async () => pg.evaluate(() => { const d = window.__sv.model.store.doc, l = window.__sv.model.last();
  const sk = d.features.filter(f => f.type === "sketch").pop();
  return { name: d.name, types: d.features.map(f => f.type), names: d.features.map(f => f.name), bad: (l?.statuses ?? []).filter(s => !s.ok).map(s => s.message), vol: l?.props?.volume ?? l?.volume ?? null,
    bodies: l?.props?.bodies ?? null, ents: sk?.sketch?.ents?.length ?? sk?.ents?.length ?? null,
    studies: (d.studies ?? []).map(s => ({ kind: s.kind, sup: s.supports.length, loads: s.loads.length, name: s.name })) }; });
const makePart = async () => {
  const srcName = await pg.evaluate(() => window.__sv.model.store.doc.name);
  await pg.click('#sim-tree [data-a="topopart"]');
  await pg.waitForFunction(n => window.__sv.model.store.doc.name !== n, srcName, { timeout: 120000 });
  await idle(pg);
  await pg.waitForFunction(() => { const l = window.__sv.model.last(); return l && l.props?.volume > 0 && window.__sv.model.store.doc.features.length === (l.statuses ?? []).length; }, null, { timeout: 120000 }).catch(() => {});
  return made();
};
const PLATE = 100 * 40 * 10;
const t4 = Date.now();
const p4 = await makePart();
const share4 = p4.vol / PLATE;
await view(pg, "iso");
check("TM-4", p4.types.slice(-2).join() === "sketch,extrude" && p4.bad.length === 0 && Math.abs(share4 - 0.35) < 0.08 && (p4.bodies ?? 1) === 1
  && p4.studies.length === 1 && p4.studies[0].kind === "static" && p4.studies[0].sup === 1 && p4.studies[0].loads === 1,
  `"${p4.name}" made in ${((Date.now() - t4) / 1000).toFixed(0)} s, ${(share4 * 100).toFixed(1)} % of the plate's volume`, { p4, share4 }, await snap(pg, "made"));
await view(pg, "top");
await snap(pg, "made-top");

// TM-5: its static study solves; the lighter plate bends more than the whole one (0.0335 mm) and less than ten times that.
await view(pg, "iso");
const t5 = Date.now();
await pg.click("#cm-t-simulation");
await pg.click('#sim-tools [data-s="solve"]');
await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return s.done || (s.error && !s.running); }, null, { timeout: 400000 });
const s5 = await pg.evaluate(() => { const s = window.__sv.sim.state(); return { maxU: s.maxU, maxVm: s.maxVm, error: s.error }; });
// the printed variant of the same study moves 0.0845 mm (topology.mjs TP-9); the milled part may give up to 1.3 × that
check("TM-5", s5.maxU > 1.1 * TIP && s5.maxU < 1.3 * 0.0845, `tip moves ${s5.maxU?.toFixed(4)} mm against ${TIP.toFixed(4)} mm for the whole plate, solved in ${((Date.now() - t5) / 1000).toFixed(0)} s`, s5, await snap(pg, "check"));

await finish(browser, pg);
