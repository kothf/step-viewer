// Flow analysis: picking openings on real part shapes (list: /mnt/project-files/tests/flow-picking-tests.md; ids P, C, U).
// Two parts made by clicks: a block with a drilled hole, a tiny hole, a square port, a blind hole and a side hole;
// a tube with a cross-drilled hole. Every action is a click or key, __sv only read. ONLY = "A" or "B" keeps one part.
import { open, snap, idle, screenOf, clickAt, check, finish, results, OUT, eyeDir } from "./lib.mjs";
import { makeTube, flowOf, regionOf, regionLine, toasts } from "./flowuxlib.mjs";
import { writeFileSync } from "node:fs";

const ONLY = process.env.ONLY ?? "AB";
const { browser, pg } = await open("flowpick");
const flow = () => flowOf(pg);
const hov = async p => { const [x, y] = Array.isArray(p[0]) ? p[0] : await screenOf(pg, p); await pg.mouse.move(x - 3, y - 2); await pg.mouse.move(x, y); await pg.waitForTimeout(300); return (await flow()).hover; };
const lastToast = async () => (await toasts(pg)).at(-1) ?? "";
const noToasts = async () => { await pg.mouse.move(700, 450); await pg.waitForTimeout(200); };
const olid = () => pg.evaluate(() => document.querySelector('#sim-pm [data-v="olid"]')?.textContent?.trim() ?? null);
const startFlow = async () => {
  await pg.click("#cm-t-simulation");
  await pg.click('#sim-tools [data-s="mode-flow"]');
  await pg.waitForTimeout(250);
  await pg.click('#sim-tree [data-a="newflow"]');
  await idle(pg);
};
const near = (a, b, tol = 0.2) => !!a && Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < tol;

if (ONLY.includes("A")) {
  // ---------- part A: a block 80 × 50 × 30 with holes ----------
  const W = 80, H = 50, T = 30, BIG = [-25, 10], TINY = [-5, 10], PORT = [10, 5, 20, 15], BLIND = [-20, -12];
  await pg.click("#file-btn");
  await pg.click('#file-menu [data-f="new-part"]');
  await idle(pg);
  await pg.click("#cm-t-features").catch(() => {});
  const { cmd } = await import("./lib.mjs");
  await cmd(pg, "Sketch");
  await pg.waitForTimeout(300);
  await pg.getByRole("button", { name: /\(XY\)/ }).last().click();
  await pg.waitForTimeout(1200);
  await pg.click('#mc-tools [data-c="sk:rect"]');
  await clickAt(pg, await screenOf(pg, [-W / 2, -H / 2, 0]));
  await clickAt(pg, await screenOf(pg, [W / 2, H / 2, 0]));
  await pg.keyboard.press("Escape");
  await pg.click('#mc-tools [data-c="sk:rect"]');
  await clickAt(pg, await screenOf(pg, [PORT[0], PORT[1], 0]));
  await clickAt(pg, await screenOf(pg, [PORT[2], PORT[3], 0]));
  await pg.keyboard.press("Escape");
  for (const [c, q] of [[BIG, 6], [TINY, 1.5]]) {
    await pg.click('#mc-tools [data-c="sk:circle"]');
    await clickAt(pg, await screenOf(pg, [c[0], c[1], 0]));
    await clickAt(pg, await screenOf(pg, [c[0] + q, c[1], 0]));
    await pg.keyboard.press("Escape");
  }
  await pg.click('#mc-tools [data-c="extrude"]');
  await pg.waitForTimeout(800);
  const dp = await pg.$('#mc-pm input[data-num="depth"]');
  await dp.fill(String(T)); await dp.press("Enter");
  await idle(pg);
  if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok");
  await idle(pg);
  await pg.keyboard.press("Escape");
  await pg.mouse.move(700, 450);
  await pg.keyboard.press("0");
  await pg.waitForTimeout(900);
  // a cut from a face: pick the face, Cut, a circle, ✓, the depth, ✓
  const cutFrom = async (onFace, c, rim, depth) => {
    await clickAt(pg, await screenOf(pg, onFace));
    await pg.click("#cm-t-features");
    await pg.click('#mc-tools [data-c="cut"]');
    await pg.waitForTimeout(1600);
    await pg.click('#mc-tools [data-c="sk:circle"]');
    await clickAt(pg, await screenOf(pg, c));
    await clickAt(pg, await screenOf(pg, rim));
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(300);
    await pg.click("#mc-ok");
    await pg.waitForTimeout(1500);
    await pg.selectOption('#mc-pm select[data-k="end"]', "blind"); await pg.waitForTimeout(400);
    const d = await pg.$('#mc-pm input[data-num="depth"]');
    await d.fill(String(depth)); await d.press("Enter");
    await idle(pg);
    if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok");
    await idle(pg);
    await pg.keyboard.press("Escape");
    await pg.mouse.move(700, 450);
    await pg.keyboard.press("0");
    await pg.waitForTimeout(900);
  };
  await cutFrom([30, -15, T], [BLIND[0], BLIND[1], T], [BLIND[0] + 5, BLIND[1], T], 15);
  const eye = await eyeDir(pg), ys = eye[1] < 0 ? -H / 2 : H / 2;
  await cutFrom([-30, ys, 8], [20, ys, 15], [23, ys, 15], 20);
  const vol = await pg.evaluate(() => window.__sv.modeller.last?.props?.volume ?? null);
  const wantVol = W * H * T - Math.PI * 36 * T - Math.PI * 2.25 * T - 100 * T - Math.PI * 25 * 15 - Math.PI * 9 * 20;
  check("P0", Math.abs(vol - wantVol) < 0.01 * wantVol, "The test block is built by clicks: drilled hole Ø12, tiny hole Ø3, square port, blind hole Ø10, side hole Ø6", { vol, wantVol, eye }, await snap(pg, "block"));

  await startFlow();
  // P1 rim of the drilled hole, from the flat face
  const p1 = await hov([BIG[0] + 7, BIG[1], T]);
  const c1 = await pg.evaluate(() => { const c = window.__sv.viewer.renderer.domElement; return { lid: c.dataset.flowLid, title: c.title, cursor: getComputedStyle(c).cursor }; });
  check("P1", p1 && Math.abs(p1.r - 6) < 0.1 && near(p1.o, [BIG[0], BIG[1], T]) && c1.lid === "1" && /Click/.test(c1.title), "Pointer on the flat face beside a drilled hole's rim: the hole lights up, the cursor and tooltip say a click makes an opening", { p1, c1 }, await snap(pg, "rim"));
  // P2 into the hole
  const p2 = await hov([BIG[0], BIG[1], T]);
  check("P2", p2 && Math.abs(p2.r - 6) < 0.1 && near(p2.o, [BIG[0], BIG[1], T]), "Pointer inside the hole (on what is seen through its mouth): the mouth you look through is taken", p2, await snap(pg, "into"));
  // P3 the tiny hole wins near it; the big one wins near it
  const p3a = await hov([TINY[0] + 2.2, TINY[1], T]), p3b = await hov([BIG[0] + 8, BIG[1], T]);
  check("P3", p3a && Math.abs(p3a.r - 1.5) < 0.1 && p3b && Math.abs(p3b.r - 6) < 0.1, "Two holes on one face: the one nearer the pointer is taken, also a tiny one (Ø3)", { tiny: p3a, big: p3b });
  // P4 far from every hole: nothing lights; with a command armed the click says to go nearer
  const p4 = await hov([34, -20, T]);
  await pg.click('#sim-tools [data-s="inflow"]'); await pg.waitForTimeout(200);
  await clickAt(pg, await screenOf(pg, [34, -20, T]));
  const t4 = await lastToast(), f4 = await flow();
  check("P4", !p4 && /nearer the hole/.test(t4) && !f4.edit && f4.openings.length === 0, "Far from every hole on a face with holes nothing lights up, and a click with a command armed says to click nearer: on the rim, into the hole or on its wall", { hover: p4, toast: t4 }, await snap(pg, "far"));
  // P5 the outside wall: nothing, a plain hint
  const sideMid = [W / 2, 0, T / 2], sideVis = eye[0] > 0 ? sideMid : [-W / 2, 0, T / 2];
  const p5 = await hov(sideVis);
  await clickAt(pg, await screenOf(pg, sideVis));
  const t5 = await lastToast();
  check("P5", !p5 && /Click an opening/.test(t5) && !/curved/.test(t5), "An outside face without holes offers nothing; the hint says what counts as an opening", { hover: p5, toast: t5 });
  await pg.keyboard.press("Escape"); await noToasts();
  // P6 the square port
  const p6 = await hov([(PORT[0] + PORT[2]) / 2, (PORT[1] + PORT[3]) / 2, T]);
  await clickAt(pg, await screenOf(pg, [(PORT[0] + PORT[2]) / 2, (PORT[1] + PORT[3]) / 2, T]));
  await pg.waitForSelector("#sim-pm .pm-ok", { timeout: 4000 }).catch(() => {});
  const l6 = await olid();
  check("P6", p6 && Math.abs(p6.r - Math.SQRT2 * 5) < 0.2 && /100 mm²/.test(l6 ?? "") && !/Ø/.test(l6 ?? ""), "A square port is an opening too; the panel names it by its area, not as a round hole", { p6, where: l6 }, await snap(pg, "port"));
  // P7 with the panel open, a click on another hole moves the opening there
  await clickAt(pg, await screenOf(pg, [BIG[0] + 7, BIG[1], T]));
  await pg.waitForTimeout(300);
  const l7 = await olid(), e7 = (await flow()).edit, k7 = await pg.evaluate(() => document.activeElement?.dataset?.k ?? "");
  check("P7", /Ø 12/.test(l7 ?? "") && !!e7 && k7 === "oval", "With the panel open a click on another hole moves the opening there; the panel shows the new place (Round hole Ø 12 mm) and the keyboard is back on the value", { where: l7, focus: k7 });
  await pg.keyboard.type("1 L/min"); await pg.keyboard.press("Enter"); await idle(pg);
  if ((await flow()).edit) { await pg.click("#sim-pm .pm-ok"); await idle(pg); }
  const f7 = await flow(), meta7 = await pg.evaluate(() => document.querySelector("#sim-tree .sim-openings .sim-row")?.textContent?.replace(/\s+/g, " ").trim());
  check("P8", f7.openings.length === 1 && /Ø 12/.test(meta7 ?? ""), "The opening's row in the Study tab shows the hole's size", { row: meta7 });
  // P9 the same hole again opens its panel, no second opening
  await clickAt(pg, await screenOf(pg, [BIG[0], BIG[1], T]));
  await pg.waitForSelector("#sim-pm .pm-ok", { timeout: 4000 }).catch(() => {});
  const f9 = await flow();
  check("P9", f9.edit?.id === f7.openings[0].id && f9.openings.length === 1, "A click into a hole that is an opening already opens that opening, it does not make a second one", { edit: f9.edit?.id });
  // P10 moving onto another opening is refused: needs a second opening first (the blind hole)
  await pg.keyboard.press("Escape"); await pg.waitForTimeout(200);
  const p10h = await hov([BLIND[0], BLIND[1], T]);
  await clickAt(pg, await screenOf(pg, [BLIND[0], BLIND[1], T]));
  await pg.waitForSelector("#sim-pm .pm-ok", { timeout: 4000 }).catch(() => {});
  const l10 = await olid();
  check("P10", p10h && Math.abs(p10h.r - 5) < 0.1 && near(p10h.o, [BLIND[0], BLIND[1], T]) && /Ø 10/.test(l10 ?? ""), "A blind hole: looking into it takes its mouth (never its floor)", { hover: p10h, where: l10 }, await snap(pg, "blind"));
  await pg.click("#sim-pm .pm-ok"); await idle(pg);
  if ((await flow()).edit) { await pg.keyboard.press("Escape"); }
  const r11 = await regionOf(pg), l11 = await regionLine(pg);
  check("P11", l11?.state === "bad" && l11.text.length > 30, "A blind hole as the second opening: the Region line says what is wrong in plain words (the two openings are not joined, or the fluid still gets out)", { line: l11, leak: !!r11?.leak, pockets: r11?.pockets }, await snap(pg, "blind-region"));
  // P12 the side hole on a flat side face
  const p12 = await hov([20, ys, 15]);
  check("P12", p12 && Math.abs(p12.r - 3) < 0.1 && near(p12.o, [20, ys, 15]), "A hole drilled into a side face is found the same way", p12, await snap(pg, "side"));
  // P13 turned over: the far mouth of the drilled hole
  await pg.mouse.move(700, 450);
  await pg.keyboard.press("Shift+ArrowUp"); await pg.waitForTimeout(700);
  await pg.keyboard.press("Shift+ArrowUp"); await pg.waitForTimeout(900);
  const p13 = await hov([BIG[0], BIG[1], 0]);
  await clickAt(pg, await screenOf(pg, [BIG[0], BIG[1], 0]));
  await pg.waitForSelector("#sim-pm .pm-ok", { timeout: 4000 }).catch(() => {});
  const k13 = await pg.evaluate(() => document.querySelector('#sim-pm [data-k="okind"]')?.value);
  check("P13", p13 && near(p13.o, [BIG[0], BIG[1], 0]) && Math.abs(p13.r - 6) < 0.1 && !!k13, "With the view turned over, looking into the same hole takes its other mouth; the panel opens", { p13, kind: k13 }, await snap(pg, "under"));
  await pg.selectOption('#sim-pm [data-k="okind"]', "pressure").catch(() => {});
  await pg.click("#sim-pm .pm-ok"); await idle(pg);
  const l15 = await regionLine(pg).then(async () => { await regionOf(pg); return regionLine(pg); }), s15 = await pg.evaluate(() => { const b = document.querySelector('#sim-tools [data-s="solve"]'); return { dis: b?.disabled || b?.getAttribute("aria-disabled") === "true", why: b?.dataset.why ?? "" }; });
  check("P15", l15?.state === "bad" && /Outlet 2/.test(l15.text) && /dead end/.test(l15.text) && s15.dis, "Inlet and outlet on the drilled hole plus the blind hole as a third opening: the Region line names the blind one as a dead end and says what to do; Solve stays off", { line: l15, solve: s15 }, await snap(pg, "deadend"));
  // P14 zoomed far out: the hole is a few pixels wide, the pointer near it still takes it
  await pg.keyboard.press("0"); await pg.waitForTimeout(900);
  await pg.mouse.move(700, 450);
  for (let i = 0; i < 6; i++) { await pg.mouse.wheel(0, 300); await pg.waitForTimeout(120); }
  await pg.waitForTimeout(500);
  const sT = await screenOf(pg, [TINY[0], TINY[1], T]), sT2 = await screenOf(pg, [TINY[0] + 1.5, TINY[1], T]), px = Math.hypot(sT[0] - sT2[0], sT[1] - sT2[1]);
  const p14 = await hov([[sT[0] + 8, sT[1] - 1]]);
  check("P14", px < 6 && p14 && (Math.abs(p14.r - 1.5) < 0.1 || Math.abs(p14.r - 6) < 0.1), "Zoomed far out (the tiny hole a few pixels wide): the pointer within a few pixels of a hole still takes the nearest one", { radiusPx: px, hover: p14 }, await snap(pg, "zoomed-out"));
  await pg.keyboard.press("0"); await pg.waitForTimeout(900);
  // U1 undo takes the last opening away, redo brings it back
  const n0 = (await flow()).openings.length;
  await pg.mouse.move(700, 450);
  await pg.keyboard.press("Control+z"); await idle(pg);
  const n1 = (await flow()).openings.length;
  await pg.keyboard.press("Control+y"); await idle(pg);
  const n2 = (await flow()).openings.length;
  check("U1", n1 === n0 - 1 && n2 === n0, "Undo takes the last opening away, redo brings it back", { n0, n1, n2 });
  // U2 a lost opening: the blind hole's cut suppressed
  const rows = await pg.evaluate(() => [...document.querySelectorAll("#sim-tree .sim-openings .sim-row")].map(r => r.textContent.replace(/\s+/g, " ").trim()));
  await pg.click("#t-features").catch(() => {});
  await pg.waitForTimeout(300);
  const cutRow = pg.locator("#mc-tree .ft-row", { hasText: /Cut/ }).first();
  await cutRow.click({ button: "right" }).catch(() => {});
  await pg.waitForTimeout(300);
  const sup = pg.locator("#mc-menu button", { hasText: /^Suppress/ }).first();
  const hadSup = await sup.count();
  if (hadSup) { await sup.click(); await idle(pg); }
  await pg.click("#t-sim").catch(() => {});
  await pg.waitForFunction(() => { const e = document.querySelector("#sim-tree [data-v=region]"); return e && e.dataset.state !== "checking" && !/Checking/.test(e.textContent); }, null, { timeout: 30000 }).catch(() => {});
  await pg.waitForTimeout(300);
  const u2 = await pg.evaluate(() => ({ probs: [...document.querySelectorAll("#sim-tree .sim-prob, #sim-tree .sim-row.bad, #sim-tree [data-v=oprob]")].map(e => e.textContent.replace(/\s+/g, " ").trim()), text: document.querySelector("#sim-tree .sim-openings")?.textContent?.replace(/\s+/g, " ").trim(), line: document.querySelector("#sim-tree [data-v=region]")?.textContent }));
  check("U2", hadSup > 0 && /hole is gone from the model/.test(u2.text) && /Pick again/.test(u2.text) && /lost its place/.test(u2.line ?? ""), "When a model edit removes an opening's hole, the opening says it lost its place and how to fix it (open it, click its hole again)", { rows, u2 }, await snap(pg, "lost"));
}

if (ONLY.includes("B")) {
  // ---------- part B: a tube with a cross-drilled hole (mouths on curved surfaces) ----------
  const R = 15, r = 10, L = 80, { cmd } = await import("./lib.mjs");
  await makeTube(pg, R, r, L);
  await pg.click("#cm-t-features");
  await cmd(pg, "Sketch");
  await pg.waitForTimeout(300);
  await pg.getByRole("button", { name: /\(XZ\)|\(ZX\)/ }).last().click();
  await pg.waitForTimeout(1500);
  await pg.click('#mc-tools [data-c="sk:circle"]');
  await clickAt(pg, await screenOf(pg, [0, 0, L / 2]));
  await clickAt(pg, await screenOf(pg, [4, 0, L / 2]));
  await pg.keyboard.press("Escape");
  await pg.click('#mc-tools [data-c="cut"]');
  await pg.waitForTimeout(1200);
  await pg.selectOption('#mc-pm select[data-k="end"]', "through2").catch(() => {});
  await idle(pg);
  if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok");
  await idle(pg);
  await pg.keyboard.press("Escape");
  await pg.mouse.move(700, 450);
  await pg.keyboard.press("0");
  await pg.waitForTimeout(900);
  const vol = await pg.evaluate(() => window.__sv.modeller.last?.props?.volume ?? null), full = Math.PI * (R * R - r * r) * L;
  const eye = await eyeDir(pg), ys = eye[1] < 0 ? -1 : 1;
  check("C0", vol < full - 300 && vol > full - 800, "The test tube with a hole drilled across it is built by clicks", { vol, full, eye }, await snap(pg, "crosstube"));
  await startFlow();
  await pg.click('#sim-tools [data-s="inflow"]'); await pg.waitForTimeout(200);
  // C1 the cross hole's mouth on the tube's outside
  const c1 = await hov([0, ys * R, L / 2 + 2]);
  await clickAt(pg, await screenOf(pg, [0, ys * R, L / 2 + 2]));
  const t1 = await lastToast(), f1 = await flow();
  check("C1", !c1 && /curved surface/.test(t1) && /flat/.test(t1) && !f1.edit, "A hole that opens on a curved surface is not taken, and the click says why and what to click instead", { hover: c1, toast: t1 }, await snap(pg, "curved"));
  await noToasts();
  // C2 beside it on the outside wall, close to the saddle rim
  const c2 = await hov([4.6 * 0 + 5.5, ys * Math.sqrt(R * R - 5.5 * 5.5), L / 2]);
  await clickAt(pg, await screenOf(pg, [5.5, ys * Math.sqrt(R * R - 5.5 * 5.5), L / 2]));
  const t2 = await lastToast();
  check("C2", !c2 && /curved surface/.test(t2), "A click on the outside wall right beside that hole gives the same explanation", { toast: t2 });
  await noToasts();
  // C3 the outside wall far from the hole: the plain hint, not the curved one
  const c3 = await hov([0, ys * R, L - 8]);
  await clickAt(pg, await screenOf(pg, [0, ys * R, L - 8]));
  const t3 = await lastToast();
  check("C3", !c3 && /Click an opening/.test(t3) && !/curved/.test(t3), "The outside wall away from any hole offers nothing (it is not the tube's bore) and gives the plain hint", { hover: c3, toast: t3 });
  await noToasts();
  // C4 the tube's end still works: the ring face, and into the bore
  const c4a = await hov([(R + r) / 2, 0, L]), c4b = await hov([0, 0, L]);
  check("C4", c4a && Math.abs(c4a.r - r) < 0.1 && near(c4a.o, [0, 0, L]) && c4b && near(c4b.o, [0, 0, L]), "The tube's flat end is taken from its ring face and by looking into the bore", { ring: c4a, into: c4b }, await snap(pg, "tube-end"));
  await clickAt(pg, await screenOf(pg, [(R + r) / 2, 0, L]));
  await pg.waitForSelector("#sim-pm .pm-ok", { timeout: 4000 }).catch(() => {});
  await pg.keyboard.type("2 L/min"); await pg.keyboard.press("Enter"); await idle(pg);
  if ((await flow()).edit) { await pg.click("#sim-pm .pm-ok"); await idle(pg); }
  // C5 the far end, then the region: the cross hole is still open, the leak line goes out through it
  await pg.mouse.move(700, 450);
  await pg.keyboard.press("Shift+ArrowUp"); await pg.waitForTimeout(700);
  await pg.keyboard.press("Shift+ArrowUp"); await pg.waitForTimeout(900);
  await clickAt(pg, await screenOf(pg, [(R + r) / 2, 0, 0]));
  await pg.waitForSelector("#sim-pm .pm-ok", { timeout: 4000 }).catch(() => {});
  await pg.click("#sim-pm .pm-ok"); await idle(pg);
  const r5 = await regionOf(pg), l5 = await regionLine(pg), tip = r5?.leak ? r5.leak.slice(-3) : null;
  check("C5", (await flow()).openings.length === 2 && l5?.state === "bad" && !!tip && Math.abs(tip[2] - L / 2) < 12, "With both ends set and the cross hole open, the Region line says the fluid still gets out and the red line leaves through the cross hole", { line: l5, tip }, await snap(pg, "cross-leak"));
  // C6 Russian: the two messages and the panel text
  await pg.keyboard.press("0"); await pg.waitForTimeout(900);
  await pg.click("#lang-btn"); await pg.waitForTimeout(600);
  await pg.click('#sim-tools [data-s="inflow"]'); await pg.waitForTimeout(200);
  await clickAt(pg, await screenOf(pg, [0, ys * R, L / 2 + 2]));
  const ru1 = await lastToast();
  await noToasts();
  await pg.keyboard.press("Escape");
  await pg.locator("#sim-tree .sim-openings .sim-row [data-a=oedit]").first().click().catch(() => {});
  await pg.waitForTimeout(400);
  const ru2 = await olid();
  check("C6", /[а-я]/i.test(ru1) && !/[A-Za-z]{4,}/.test(ru1) && /Ø 20/.test(ru2 ?? "") && /[а-я]/i.test(ru2 ?? "") && !/[A-Za-z]{4,}/.test(ru2 ?? ""), "In Russian the picking messages and the panel's place line are Russian", { toast: ru1, where: ru2 }, await snap(pg, "ru"));
  await pg.keyboard.press("Escape");
  await pg.click("#lang-btn"); await pg.waitForTimeout(400);
}

await finish(browser, pg);
writeFileSync(`${OUT}/flowpick.json`, JSON.stringify(results, null, 1));
const bad = results.filter(r => !r.ok);
console.log(`${results.length - bad.length}/${results.length} pass${bad.length ? `; failed: ${bad.map(b => b.id).join(", ")}` : ""}`);
