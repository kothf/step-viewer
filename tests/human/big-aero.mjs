// Big test, project 3 (Andrey 2026-12-06): aerodynamics. A NACA 0012 wing (chord 100, span 300) typed as equation driven
// curves on two planes and lofted, flown in the wind tunnel over a sweep of angles of attack (lift slope against finite-wing
// theory), pressure and stream line pictures; then a channel block with a Ø20 bore, air through it, the pressure drop
// against Darcy and particle paths. Env: LEVEL (tunnel, default 3), SPEED (20), NOTUNNEL=1, NOCHANNEL=1.
import { open, snap, cmd, idle, screenOf, clickAt, check, finish, skTool, saveModel } from "./lib.mjs";
const { browser, pg } = await open("big-aero");
const st = () => pg.evaluate(() => {
  const m = window.__sv.model, l = m.last();
  return { feats: m.store.doc.features.map(f => f.type + ":" + f.name), v: l?.props?.volume ?? 0, bodies: l?.props?.bodies, bad: l?.statuses.filter(s => !s.ok).map(s => s.id + ": " + s.message) ?? [] };
});
const ok = async () => { if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok"); await idle(pg); };
const blank = async () => { await pg.mouse.click(8, 450); await pg.keyboard.press("Escape"); await pg.waitForTimeout(150); };
const num = async (key, v) => { await idle(pg); const e = await pg.$(`#mc-pm input[data-num="${key}"]`); if (!e) return false; await e.fill(String(v)); await e.press("Tab"); await idle(pg); return true; };
const sel = async (k, v) => { await pg.selectOption(`#mc-pm select[data-k="${k}"]`, v); await idle(pg); };
const tick = async (k, on = true) => { const e = await pg.$(`#mc-pm input[data-k="${k}"]`); if (!e) return false; if ((await e.isChecked()) !== on) await e.click(); await idle(pg); return true; };
const near = (a, b, share) => typeof a === "number" && Math.abs(a - b) <= share * Math.abs(b);
const newPart = async () => { await pg.click("#file-btn"); await pg.click('#file-menu [data-f="new-part"]'); await idle(pg); };
const rowOf = name => pg.locator("#mc-tree .ft-row").filter({ hasText: name }).first();
const exitSketch = async () => { await pg.click('#mc-tools [data-c="exit"]').catch(() => {}); await idle(pg); };
const lastName = async () => (await st()).feats.at(-1).split(":")[1];
const t0 = Date.now(), secs = () => Math.round((Date.now() - t0) / 1000);
const out = process.env.HT_OUT || "/mnt/project-files/big-test/aero";

function sectionEq(code, c, x0, y0, inc) {
  const m = Number(code[0]) / 100, p = Number(code[1]) / 10, tau = Number(code.slice(2)) / 100, a = inc * Math.PI / 180;
  const f = v => String(+v.toPrecision(8));
  const X = "((1+cos(t))/2)", h = "cos(t/2)";
  const yt = `${f(5 * tau)}*(0.2969*${h}-${h}*abs(${h})*(0.126+0.3516*${X}-0.2843*${X}^2+0.1036*${X}^3))`;
  const yc = m ? `${f(m)}-${f(m)}*(min(${X}-${f(p)},0)^2/${f(p * p)}+max(${X}-${f(p)},0)^2/${f((1 - p) * (1 - p))})` : "0";
  const Y = `(${yc}+${yt})`, U = `(${X}-0.25)`;
  const ca = f(c * Math.cos(a)), sa = f(c * Math.sin(a));
  return { x: `${f(x0 + 0.25 * c)}+${ca}*${U}+${sa}*${Y}`, y: `${f(y0)}-${sa}*${U}+${ca}*${Y}` };
}
async function eqCurve(eq, a, b) {
  await skTool(pg, "eqn");
  await pg.waitForTimeout(200);
  await pg.selectOption('#mc-pm select[data-cq="mode"]', "param");
  await pg.waitForTimeout(200);
  for (const [k, v] of [["x", eq.x], ["y", eq.y], ["t0", a], ["t1", b]]) {
    const e = pg.locator(`#mc-pm input[data-cq="${k}"]`);
    await e.fill(v); await e.press("Tab"); await pg.waitForTimeout(80);
  }
  await pg.click('#mc-pm [data-cq="add"]');
  await pg.waitForTimeout(300);
}
async function section(code, c, x0, y0, inc) { const eq = sectionEq(code, c, x0, y0, inc); await eqCurve(eq, "0", "pi"); await eqCurve(eq, "pi", "2*pi"); }
async function offsetPlane(std, d) {
  await blank();
  await pg.locator(`#mc-tree .ft-row[data-id="std:${std}"]`).click();
  await pg.waitForTimeout(200);
  await cmd(pg, "Plane");
  await pg.waitForTimeout(600);
  await num("offset", Math.abs(d));
  if (d < 0) await tick("flip");
  await ok();
  return lastName();
}
const lastSketch = () => pg.evaluate(() => window.__sv.model.store.doc.features.filter(f => f.type === "sketch").at(-1).name);
const flow = () => pg.evaluate(() => window.__sv.sim.state().flow);
const type = async (k, v) => { const e = pg.locator(`#sim-tree [data-k="${k}"]`); await e.scrollIntoViewIfNeeded(); await e.fill(v); await e.press("Tab"); await idle(pg); await pg.waitForTimeout(250); };
const pick = async (k, v) => { await pg.selectOption(`#sim-tree [data-k="${k}"]`, v); await idle(pg); await pg.waitForTimeout(250); };
async function waitSolve(label) {
  const ts = Date.now();
  await pg.waitForFunction(() => window.__sv.sim.state().flow.solving, null, { timeout: 60000 }).catch(() => {});
  let last = "";
  for (;;) {
    const s = await pg.evaluate(() => ({ s: window.__sv.sim.state().flow.solving, t: document.querySelector("#st-sim")?.textContent?.trim() ?? "" }));
    if (!s.s) break;
    const t = s.t.replace(/\s+/g, " ").slice(0, 90);
    if (t.slice(0, 12) !== last.slice(0, 12)) { console.log(`  ${label} ${Math.round((Date.now() - ts) / 1000)} s ${t}`); last = t; }
    await pg.waitForTimeout(5000);
  }
  await pg.waitForTimeout(1500);
  return Math.round((Date.now() - ts) / 1000);
}
const hidePlanes = async () => {
  await pg.click('#hud [data-hud="items"]').catch(() => {});
  const pl = await pg.$('.hud-items input[data-vi="planes"]');
  if (pl && (await pl.isChecked())) await pl.click();
  await pg.keyboard.press("Escape");
};

// ---------- A-1: the wing ----------
await newPart();
await blank();
await pg.locator('#mc-tree .ft-row[data-id="std:XZ"]').click(); await pg.waitForTimeout(200);
await cmd(pg, "Sketch"); await pg.waitForTimeout(1200);
await section("0012", 100, 0, 0, 0);
const img1a = await snap(pg, "aero-01-section");
await exitSketch();
const sk1 = await lastSketch();
const pl = await offsetPlane("XZ", 300);
await rowOf(pl).click(); await pg.waitForTimeout(200); await cmd(pg, "Sketch"); await pg.waitForTimeout(1200);
await section("0012", 100, 0, 0, 0);
await exitSketch();
const sk2 = await lastSketch();
await blank();
await cmd(pg, "Loft"); await pg.waitForTimeout(800); await idle(pg);
const ids = await pg.evaluate(ns => ns.map(n => window.__sv.model.store.doc.features.find(f => f.name === n)?.id), [sk1, sk2]);
for (let i = 0; i < 2; i++) await sel(`lp${i}`, ids[i]);
await tick("ruled");
await ok();
let S = await st();
await blank(); await hidePlanes();
await pg.mouse.move(1130, 300); await pg.keyboard.press("0"); await pg.waitForTimeout(1200);
const img1 = await snap(pg, "aero-02-wing");
// NACA 0012 section with the closed trailing edge (−0.1036 x⁴ term): area 0.081706 c² → 245.1 cm³ over 300 mm of span
// (1.874.0 and older read 241.9: OCCT's quick mass properties on spline faces, fixed in 1.875.0)
check("A-1", near(S.v, 245118, 0.003) && !S.bad.length && S.bodies === 1, "Wing: two NACA 0012 sections typed as equation curves (Front and a plane 300 mm off), one straight loft",
  { v: Math.round(S.v), want: 245118, feats: S.feats, bad: S.bad, s: secs() }, img1);
void img1a;
await saveModel(pg, out, "Wing NACA 0012");

if (!process.env.NOTUNNEL) {
  // ---------- A-2: wind tunnel sweep 0, 4, 8° ----------
  await pg.click("#cm-t-simulation");
  await pg.click('#sim-tools [data-s="mode-flow"]'); await pg.waitForTimeout(200);
  await pg.click('#sim-tree [data-a="newtunnel"]'); await idle(pg); await pg.waitForTimeout(500);
  await type("tspeed", `${process.env.SPEED || 20} m/s`);
  await pick("twind", "+X");
  await pick("tup", "+Z");
  await type("tarea", "0.03 m²");
  await type("tlength", "100 mm");
  await pick("flevel", process.env.LEVEL || "3");
  await pick("swhat", "attack");
  await type("sfrom", "0"); await type("sto", "8"); await type("sstep", "4");
  const f0 = await flow();
  await snap(pg, "aero-03-tunnel-setup");
  await pg.click('#sim-tools [data-s="solve"]');
  const took = await waitSolve("tunnel");
  const f = await flow(), rows = f.tunnel?.result?.sweep?.rows ?? [];
  const r = rows.map(x => ({ a: x.v, cl: +x.cl.toFixed(3), cd: +x.cd.toFixed(4) }));
  const slope = r.length >= 2 ? (r.at(-1).cl - r[0].cl) / (r.at(-1).a - r[0].a) : null;
  const img2 = await snap(pg, "aero-04-sweep");
  // Helmbold for aspect ratio 3: a = 2πA / (2 + √(A² + 4)) = 3.36 per rad = 0.059 per degree; NACA 0012 at Re 1.3e5 has CL 0 at 0°.
  check("A-2", !f.error && r.length === 3 && Math.abs(r[0].cl) < 0.03 && slope > 0.04 && slope < 0.08 && r.every(x => x.cd > 0.005 && x.cd < 0.2),
    "Wind tunnel at 20 m/s, sweep of the angle of attack 0, 4, 8°: no lift at 0°, lift slope against finite-wing theory (AR 3: 0.059 per degree)",
    { rows: r, slope: slope && +slope.toFixed(4), theory: 0.0587, error: f.error, level: f0.level, re: f.tunnel?.result?.r?.re, s: took }, img2);

  // ---------- A-3: pictures ----------
  if (!(await flow()).plot?.on) await pg.click('#sim-tools [data-s="results"]').catch(() => {});
  await pg.waitForTimeout(3000);
  await pg.selectOption('#sim-legend [data-k="fsurf"]', "cp").catch(() => {});
  const st5 = await pg.$('#sim-legend [data-k="fstreams"]');
  if (st5 && !(await st5.isChecked())) await st5.click();
  await pg.waitForFunction(() => { const p = window.__sv.sim.state().flow.plot; return p?.surf?.n > 0 && p?.lines > 0; }, null, { timeout: 300000 }).catch(() => {});
  const slice = async on => { const el = await pg.$('#sim-legend [data-k="fslice"]'); if (el && (await el.isChecked()) !== on) await el.click(); };
  await slice(false); await pg.waitForTimeout(800);
  await pg.mouse.move(1130, 300); await pg.keyboard.press("0"); await pg.waitForTimeout(1200); await pg.keyboard.press("f"); await pg.waitForTimeout(1500);
  const img3 = await snap(pg, "aero-05-cp-streams");
  await slice(true);
  await pg.selectOption('#sim-legend [data-k="fsurf"]', "").catch(() => {});
  await pg.evaluate(() => { const r = document.querySelector('#sim-legend [data-k="fpos"]'); if (r) { r.value = "0.5"; r.dispatchEvent(new Event("input", { bubbles: true })); r.dispatchEvent(new Event("change", { bubbles: true })); } });
  await pg.waitForTimeout(4000);
  await pg.evaluate(() => document.activeElement?.blur?.());
  await pg.mouse.move(1130, 300); await pg.keyboard.press("Control+1"); await pg.waitForTimeout(1200); await pg.keyboard.press("f"); await pg.waitForTimeout(1500);
  const img4 = await snap(pg, "aero-06-slice");
  const p3 = (await flow()).plot;
  check("A-3", p3?.surf?.n > 0 && p3?.lines > 0, "Pressure coefficient on the wing with stream lines at 8°, then the speed on a cut at mid span", { surf: p3?.surf, lines: p3?.lines, slice: p3?.slice }, img3);
  void img4;
}

if (!process.env.NOCHANNEL) {
  // ---------- A-4: a channel block with a Ø20 bore, air 1 L/s ----------
  const L = 200, R = 10;
  await newPart();
  await cmd(pg, "Sketch"); await pg.waitForTimeout(300);
  await pg.getByRole("button", { name: "Top (XY)" }).last().click(); await pg.waitForTimeout(1200);
  await pg.click('#mc-tools [data-c="sk:rect"]');
  await clickAt(pg, await screenOf(pg, [-20, -20, 0])); await clickAt(pg, await screenOf(pg, [20, 20, 0]));
  await pg.keyboard.press("Escape");
  await pg.click('#mc-tools [data-c="sk:circle"]');
  await clickAt(pg, await screenOf(pg, [0, 0, 0])); await clickAt(pg, await screenOf(pg, [R, 0, 0]));
  await pg.keyboard.press("Escape");
  await pg.click('#mc-tools [data-c="extrude"]'); await pg.waitForTimeout(800);
  await num("depth", L); await ok(); await pg.keyboard.press("Escape");
  S = await st();
  const vWant = 40 * 40 * L - Math.PI * R * R * L;
  check("A-4", near(S.v, vWant, 0.02), "Channel block 40 × 40 × 200 with a Ø20 bore through it", { v: Math.round(S.v), want: Math.round(vWant) }, await snap(pg, "aero-07-channel"));
  await saveModel(pg, out, "Channel");
  await pg.mouse.move(700, 450); await pg.keyboard.press("0"); await pg.waitForTimeout(900);
  await pg.click("#cm-t-simulation");
  await pg.click('#sim-tools [data-s="mode-flow"]'); await pg.waitForTimeout(200);
  await pg.click('#sim-tree [data-a="newflow"]'); await idle(pg);
  const lid = async (z, value) => {
    const p = await screenOf(pg, [R + 3, 0, z]);
    await pg.mouse.move(p[0], p[1]); await pg.waitForTimeout(500);
    await clickAt(pg, p);
    await pg.waitForSelector("#sim-pm .pm-ok");
    if (value) { await pg.fill('#sim-pm [data-k="oval"]', value); await pg.press('#sim-pm [data-k="oval"]', "Tab"); }
    await pg.click("#sim-pm .pm-ok"); await idle(pg);
  };
  await pg.selectOption('#sim-tree [data-k="fluid"]', "Air"); await idle(pg);
  await lid(L, "1 L/s");
  await pg.mouse.move(700, 450);
  await pg.keyboard.press("Shift+ArrowUp"); await pg.waitForTimeout(700);
  await pg.keyboard.press("Shift+ArrowUp"); await pg.waitForTimeout(900);
  await lid(0, null);
  await pg.waitForFunction(() => { const s = window.__sv.sim.state().flow.region; return !s || s.state !== "checking"; }, null, { timeout: 120000 });
  await pg.check('#sim-tree [data-k="fpon"]'); await idle(pg);
  await pg.click('#sim-tools [data-s="solve"]');
  const took = await waitSolve("channel");
  const f5 = await flow(), res = f5.result ?? {};
  const qs = (res.openings ?? []).map(o => o.q);
  const bal = qs.length === 2 ? Math.abs(qs[0] + qs[1]) / Math.max(Math.abs(qs[0]), 1e-12) : null;
  // Darcy with Blasius: v = 3.18 m/s, Re 4240, f = 0.316 Re^-¼ = 0.039, Δp = f L/D ρv²/2 = 2.4 Pa (developed; the entry adds more)
  const v = 0.001 / (Math.PI * 0.01 ** 2), re = v * 0.02 / 1.5e-5, fr = 0.316 / re ** 0.25, dp = fr * (L / 20) * 1.2 * v * v / 2;
  await pg.mouse.move(700, 450); await pg.keyboard.press("0"); await pg.waitForTimeout(1200);
  check("A-5", !f5.error && bal !== null && bal < 0.01 && res.drop > 0.5 * dp && res.drop < 8 * dp,
    "Air 1 L/s through the bore, out to 0 Pa: flow in equals flow out, pressure drop against Darcy (developed pipe, the entry adds more)",
    { q: qs, balance: bal, drop: res.drop, darcy: +dp.toFixed(2), re: Math.round(re), maxSpeed: res.maxSpeed, regime: res.re, s: took, error: f5.error }, await snap(pg, "aero-08-channel-flow"));
  await pg.waitForFunction(() => !!window.__sv.sim.state().flow.plot.parts, null, { timeout: 120000 }).catch(() => {});
  const q6 = (await flow()).plot.parts;
  const t6 = await pg.evaluate(() => [...document.querySelectorAll("#sim-tree .sim-fparttable tbody tr")].map(tr => ({ k: tr.dataset.fp, name: tr.querySelector("th")?.textContent, share: parseFloat(tr.querySelector('[data-v="fpshare"]')?.textContent ?? "NaN") })));
  const sum6 = t6.reduce((s, x) => s + x.share, 0);
  check("A-6", q6?.n > 0 && Math.abs(sum6 - 100) <= 2, "Dust particles in the solved flow: paths drawn, where they went adds up to 100 %", { n: q6?.n, wall: q6?.wall, away: q6?.away, table: t6 }, await snap(pg, "aero-09-particles"));
}
await finish(browser, pg);
