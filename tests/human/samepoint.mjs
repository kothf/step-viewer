// BR-18: two clicks on the same point never leave something nobody can see (a line of no length, a copy on top of the
// original, a view of nothing). Every drawing tool on a view and on the paper, and every sketch tool. WHAT = drw | sk.
import { open, idle, makeBlock, screenOf, clickAt } from "./lib.mjs";
const WHAT = process.env.WHAT ?? "drw"; const { browser, pg } = await open(`samepoint-${WHAT}`); const wait = ms => pg.waitForTimeout(ms);
let bad = 0, n = 0; const say = (id, x) => { bad++; console.log(`FAIL BR-18 ${id}: ${x}`); };
// numbers that say how big a new thing is: 0 = nothing to see
const flat = o => { const t = JSON.stringify(o); return t.length > 260 ? t.slice(0, 260) + "…" : t; };
if (WHAT === "drw") {
  await makeBlock(pg); await idle(pg); await pg.click("#new-more"); await pg.click("#new-drawing"); await pg.waitForFunction(() => window.__sv.drw.loaded(), null, { timeout: 120000 }); await pg.click('#drw .drw-cmds [data-a="std3"]'); await pg.waitForFunction(() => window.__sv.drw.ready(), null, { timeout: 180000 }); await wait(500);
  const st = () => pg.evaluate(() => { const d = window.__sv.drw; return { doc: JSON.stringify(d.doc()), mode: d.mode(), sh: JSON.parse(JSON.stringify(d.doc().sheets[0])) }; }), id = (await st()).sh.views[0].id;
  const on = await pg.evaluate(id => { const d = window.__sv.drw, p = d.placement(id), b = p.box; return [d.sheetPt(p.x - (b[2] - b[0]) / 2 * p.s, p.y + 2), d.sheetPt(p.x, p.y), d.sheetPt(60, 270)]; }, id), places = { edge: await on[0], view: await on[1], paper: await on[2] };
  const clear = async d0 => { for (let i = 0; i < 4; i++) { await pg.keyboard.press("Escape"); await wait(40); if (await pg.locator("dialog[open]").count()) await pg.locator("dialog[open] [data-cancel], dialog[open] button").first().click().catch(() => {}); } for (let i = 0; i < 4 && (await st()).doc !== d0; i++) { await pg.keyboard.press("Control+z"); await wait(120); } };
  for (const tab of ["layout", "annot", "sketch"]) {
    await pg.click(`#drw [data-ctab="${tab}"]`); const p = `#drw [data-cpane="${tab}"]`;
    const list = await pg.$$eval(`${p} button`, b => b.map(x => [x.dataset.a ? `[data-a="${x.dataset.a}"]` : x.dataset.an ? `[data-an="${x.dataset.an}"]` : "", x.textContent.trim()]));
    for (const [sel, label] of list) {
      if (!sel || /std3|assist|"del"|align|dspace|fpaint/.test(sel)) continue;
      for (const [where, xy] of Object.entries(places)) {
        const d0 = (await st()).doc; await pg.mouse.click(...places.view); await wait(60);
        const m = await pg.$eval(`${p} ${sel}`, e => { if (e.getAttribute("aria-disabled") === "true" || e.disabled) return false; const menu = e.closest(".drw-menu"); menu?.previousElementSibling?.click(); return true; }); if (!m) { await clear(d0); break; }
        await wait(40); await pg.click(`${p} ${sel}`, { timeout: 1000 }).catch(() => {}); await wait(80); if ((await st()).mode === "none") { await clear(d0); break; }
        n++; await pg.mouse.move(xy[0] - 2, xy[1]); for (let i = 0; i < 2; i++) { await pg.mouse.move(...xy); await wait(50); await pg.mouse.click(...xy); await wait(330); }
        const a = await st(), was = JSON.parse(d0).sheets[0], news = [...a.sh.views, ...(a.sh.annots ?? [])].filter(x => ![...was.views, ...(was.annots ?? [])].some(y => JSON.stringify(y) === JSON.stringify(x)));
        for (const x of news) {
          if (process.env.SHOW) console.log(`  ${label} [${where}] ${flat(x)}`);
          const bare = y => JSON.stringify({ ...y, id: 0, name: 0, letter: 0 });
          if (news.some(y => y !== x && bare(y) === bare(x)) || [...was.views, ...(was.annots ?? [])].some(y => bare(y) === bare(x))) say(label, `[${where}] twice on one spot: ${flat(x)}`);
          const pts = x.pts ?? x.line, size = x.r ?? (Array.isArray(pts) ? Math.max(...pts.flat().map(Math.abs)) : 1);
          if (!(size > 1e-6) || x.alt?.some(q => !q.du && !q.dv && !q.ang)) say(label, `[${where}] no size: ${flat(x)}`);
        }
        await clear(d0);
      }
    }
  }
} else {
  await pg.click("#file-btn"); await pg.click('#file-menu [data-f="new-part"]'); await idle(pg); await pg.click('#mc-tools [data-c="sketch"]').catch(() => {}); await wait(300); await pg.getByRole("button", { name: "Top (XY)" }).last().click(); await wait(1300);
  const ids = "line cline mline rect crect rect3 crect3 pgram circle circle3 pcircle arc arc3 tarc slot cslot aslot aslot3 polygon ellipse earc spline sspline conic parabola point".split(" ").map(t => `sk:${t}`);
  const xy = await screenOf(pg, [17, 11, 0]);
  for (const id of ids) { if (/^sk:(select|dim|hdim|vdim|hord|vord|trim|power|extend|fillet|chamfer|offset|split|convert|intersect|text|eqn|jog|segment)/.test(id)) continue; n++;
    const get = () => pg.evaluate(() => JSON.parse(JSON.stringify(window.__sv.model.editor().sk.ents))); const e0 = (await get()).length;
    await pg.evaluate(id => window.__sv.modeller.command(id), id); await wait(100); const tool = await pg.evaluate(() => window.__sv.model.editor().tool); if (`sk:${tool}` !== id) { console.log(`SKIP ${id} (tool is ${tool})`); n--; continue; } for (let i = 0; i < 4; i++) { await clickAt(pg, xy); await wait(330); } await pg.keyboard.press("Escape"); await wait(60);
    const ents = await get(), pt = Object.fromEntries(ents.filter(e => e.t === "point").map(e => [e.id, e])); const news = ents.slice(e0).filter(e => e.t !== "point");
    for (const e of news) { const ps = [e.a, e.b, ...(e.pts ?? [])].filter(Boolean).map(k => pt[k]).filter(Boolean), span = ps.length > 1 ? Math.max(...ps.map(q => Math.hypot(q.x - ps[0].x, q.y - ps[0].y))) : e.r ?? 1; if (span < 1e-3 || (e.r != null && e.r < 1e-3)) say(id, `${flat(e)} ${JSON.stringify([e.c, e.a, e.b].map(k => pt[k] && [pt[k].x, pt[k].y]))}`); }
    await pg.keyboard.press("Escape"); for (let i = 0; i < 6 && (await get()).length > e0; i++) { await pg.keyboard.press("Control+z"); await wait(90); } }
}
console.log(`${n} tries, ${bad} bad, page errors: ${pg.errors.length}`, pg.errors.slice(0, 3).join(" | ")); await browser.close();
