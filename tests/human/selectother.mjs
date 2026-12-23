// Select other (FR-SEL-004) by hand: faces and edges hidden behind the front one, picked from the list on a right-click
// and with Alt+click, in the part, in commands, in a sketch, in an assembly's Mate panel, in context and on a STEP file.
// Reference: a 100 × 60 × 20 block on the XY plane, seen from the top right front; the ray through (20, 10, 20) leaves
// through the back (+Y) or the bottom face. SO-A* = block, SO-B* = fan-cover.mcadasm, SO-C* = a STEP file.
import { resolve } from "node:path";
import { open, snap, check, finish, idle, openFiles, clickAt, screenOf, cmd, makeBlock } from "./lib.mjs";

const only = (process.env.ONLY || "A,B,C").split(",");
const list = pg => pg.evaluate(() => {
  const m = document.querySelector("#sel-other"); if (!m) return null;
  let lit = null; window.__sv.viewer.scene.traverse(o => { if (o.userData?.selectOther) lit = o.userData.selectOther; });
  const r = m.getBoundingClientRect();
  const f = document.activeElement, shown = m.contains(f) && getComputedStyle(f).backgroundColor !== "rgba(0, 0, 0, 0)";
  return { shown, rows: [...m.querySelectorAll("button")].map(b => [b.childNodes[1].textContent, b.querySelector("small")?.textContent ?? ""].join(" | ")), at: [...m.querySelectorAll("button")].indexOf(document.activeElement), lit, inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, box: [r.left, r.top] };
});
const menu = pg => pg.$$eval("#mc-menu:not([hidden]) button, #asm-menu button", b => b.map(x => x.textContent.trim()));
/** Right-click at a screen point, then Select other… in the menu that opens. */
const other = async (pg, p) => {
  await clickAt(pg, p, { button: "right" });
  const items = await menu(pg);
  await pg.locator("#mc-menu button, #asm-menu button").filter({ hasText: /Select other…|Выбрать другое…/ }).click();
  await pg.waitForTimeout(150);
  return { items, ...(await list(pg)) };
};
const pickRow = async (pg, i) => { const b = pg.locator("#sel-other button").nth(i); await b.hover(); await pg.waitForTimeout(80); await b.click(); await pg.waitForTimeout(250); await idle(pg); };
const sel = pg => pg.evaluate(() => { const s = window.__sv.state?.selection; return s ? { kind: s.kind, n: s.face?.normal?.map(v => Math.round(v)), type: s.face?.type ?? s.edge?.type, part: s.part?.data.name, z: s.edge ? [s.edge.start[2], s.edge.end[2]] : undefined } : null; });
const draft = pg => pg.evaluate(() => { const m = window.__sv.modeller.mode; return m.kind === "feature" ? JSON.parse(JSON.stringify(m.draft)) : m.kind; });
const toastText = pg => pg.$$eval(".toast", b => b.map(x => x.textContent));
/** The normal of the shown face a FaceRef names, before the open command's change. */
const normalOf = (pg, refs) => refs.map(r => r.hint?.map(v => Math.round(v)));
const row = async (pg, id, fn) => { try { await fn(); } catch (e) { check(id, false, "the step ran", { error: String(e).slice(0, 300) }, await snap(pg, `${id}-error`)); await pg.keyboard.press("Escape"); } };

if (only.includes("A")) {
  const { browser, pg } = await open("selectother-a");
  await makeBlock(pg);
  await pg.keyboard.press("Escape");
  await pg.keyboard.press("0"); await pg.waitForTimeout(700);
  const P = [20, 0, 20];
  await row(pg, "SO-A1", async () => {
    const l = await other(pg, await screenOf(pg, P));
    check("SO-A1", l.items[0] === "Select other…" && l.rows.length >= 2 && /in front/.test(l.rows[0]) && l.at === 1 && l.shown && l.lit === "face" && l.inside, "right-click ▸ Select other… lists the faces, front to back, and starts on the first hidden one, lit through the part", l, await snap(pg, "list"));
    await pg.keyboard.press("ArrowUp");
    const up = await list(pg);
    await pg.keyboard.press("Escape"); await pg.waitForTimeout(80);
    let left = await pg.evaluate(() => { let n = 0; window.__sv.viewer.scene.traverse(o => { if (o.userData?.selectOther) n++; }); return n; });
    check("SO-A2", up.at === 0 && !(await list(pg)) && left === 0, "arrows walk the rows, Esc closes the list and the light goes", { up: up.at, left });
  });
  await row(pg, "SO-A3", async () => {
    await other(pg, await screenOf(pg, P));
    await pg.keyboard.press("Enter"); await pg.waitForTimeout(250);
    const s = await sel(pg), bar = await pg.$$eval("#mc-cbar button", b => b.map(x => x.title || x.textContent)).catch(() => []);
    check("SO-A3", s?.kind === "face" && s.n && s.n[2] !== 1 && bar.some(x => /Sketch/.test(x)), "Enter picks the hidden face: Smart measure and the context toolbar take it", { s, bar }, await snap(pg, "picked"));
    await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape");
  });
  await row(pg, "SO-A4", async () => {
    // Near the top's front edge from above: the hidden bottom edges lie elsewhere, so take a point over a hidden back edge.
    const q = await screenOf(pg, [20, 30, 0]);
    const l = await other(pg, q);
    const i = l.rows.findIndex(r => /^Line edge · 100/.test(r));
    await pickRow(pg, i);
    const s = await sel(pg);
    check("SO-A4", i > 0 && s?.kind === "edge" && s.z[0] === 0 && s.z[1] === 0, "a hidden bottom edge is in the list by its length and is picked", { rows: l.rows, s }, await snap(pg, "edge"));
    await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape");
  });
  await row(pg, "SO-A5", async () => {
    await cmd(pg, "Shell"); await idle(pg);
    const l = await other(pg, await screenOf(pg, P));
    const im = await snap(pg, "shell-list");
    await pickRow(pg, 1);
    const d = await draft(pg);
    check("SO-A5", l.items.some(x => /OK/.test(x)) && d.type === "shell" && d.faces.length === 1 && l.rows.length === 2 && normalOf(pg, d.faces)[0][2] === 0, "in Shell the hidden face goes into the list", { items: l.items, rows: l.rows, faces: normalOf(pg, d.faces) }, im);
    // Alt+click: the next face behind; again at the same spot the one before is let go
    await pg.keyboard.press("Escape"); await idle(pg);
    await pg.keyboard.press("Escape");
    await cmd(pg, "Shell"); await idle(pg);
    const p2 = await screenOf(pg, [-20, 0, 20]);
    await clickAt(pg, p2, { modifiers: ["Alt"] }); await idle(pg);
    const a1 = await draft(pg);
    await clickAt(pg, p2, { modifiers: ["Alt"] }); await idle(pg);
    const a2 = await draft(pg);
    check("SO-A6", a1.faces.length === 1 && normalOf(pg, a1.faces)[0][2] === 0 && a2.faces.length === 1 && normalOf(pg, a2.faces)[0][2] === 20, "Alt+click in Shell takes the hidden face, a second Alt+click lets it go and takes the next (the front one)", { a1: normalOf(pg, a1.faces), a2: normalOf(pg, a2.faces), says: await toastText(pg) }, await snap(pg, "shell-alt"));
    await pg.keyboard.press("Escape"); await idle(pg); await pg.keyboard.press("Escape");
    await cmd(pg, "Shell"); await idle(pg);
    await other(pg, await screenOf(pg, P));
    await pg.keyboard.press("Escape"); await pg.waitForTimeout(100);
    check("SO-A7", (await draft(pg)).type === "shell" && !(await list(pg)), "Esc in the list closes the list only; Shell stays open", null);
    await pg.keyboard.press("Escape"); await idle(pg);
  });
  await row(pg, "SO-A8", async () => {
    await pg.keyboard.press("Escape");
    await cmd(pg, "Fillet"); await idle(pg);
    const l = await other(pg, await screenOf(pg, [20, 30, 0]));
    const i = l.rows.findIndex(r => /^Line edge · 100/.test(r));
    await pickRow(pg, i);
    const d = await draft(pg);
    check("SO-A8", d.type === "fillet" && d.edges.length >= 1 && d.edges.some(e => Math.round(e.hint[2]) === 0 && Math.round(e.hint[1]) === 30), "in Fillet a hidden edge is taken", { rows: l.rows, edges: normalOf(pg, d.edges) }, await snap(pg, "fillet"));
    await pg.click("#mc-ok"); await idle(pg);
    const f = await pg.evaluate(() => window.__sv.model.last().bodies?.[0]?.volume ?? window.__sv.model.last().volume);
    const r = d.radius.v, want = 100 * 60 * 20 - 100 * r * r * (1 - Math.PI / 4);
    check("SO-A9", Math.abs(f - want) < 0.5, "the fillet on that hidden edge has the hand-worked volume", { f, want });
    await pg.keyboard.press("Control+z"); await idle(pg);
  });
  await row(pg, "SO-A10", async () => {
    // a sketch on the hidden face, through the plane pick
    await pg.keyboard.press("Escape");
    await cmd(pg, "Sketch"); await pg.waitForTimeout(300);
    await other(pg, await screenOf(pg, P));
    await pg.keyboard.press("Enter"); await pg.waitForTimeout(1200); await idle(pg);
    const fr = await pg.evaluate(() => { const m = window.__sv.modeller.mode; return m.kind === "sketch" ? m.editor.frame.n.map(v => Math.round(v)) : m.kind; });
    check("SO-A10", Array.isArray(fr) && fr[2] !== 1, "Sketch: the hidden face becomes the sketch plane", { fr }, await snap(pg, "sketch"));
    // in the sketch, Convert entities takes the face on the far side
    await pg.keyboard.press("Escape");
    await cmd(pg, "Convert").catch(() => {});
    await pg.waitForTimeout(300);
    const l = await other(pg, await screenOf(pg, [10, 0, 10]));
    await pickRow(pg, 1);
    const n = await pg.evaluate(() => window.__sv.modeller.mode.editor.converting?.items.map(i => i.key) ?? null);
    check("SO-A11", l.rows.length >= 2 && n?.length === 1 && /^f:/.test(n[0]), "Convert entities takes a hidden face from the list", { rows: l.rows, n }, await snap(pg, "convert"));
    await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape");
    await pg.click('#mc-tools [data-c="exit"]').catch(() => {}); await idle(pg);
  });
  await finish(browser, pg);
}

if (only.includes("B")) {
  const { browser, pg } = await open("selectother-b");
  await openFiles(pg, [resolve("tests/fixtures/ai/fan-cover.mcadasm")]);
  await pg.waitForFunction(() => window.__sv.asm.active && !window.__sv.asm.building, null, { timeout: 60000 });
  await idle(pg);
  await pg.keyboard.press("0"); await pg.waitForTimeout(700);
  // a point of the cover with the fan behind it
  const at = await pg.evaluate(() => {
    const s = window.__sv.snapper, v = window.__sv.viewer, r = v.renderer.domElement.getBoundingClientRect();
    for (let y = 0.2; y < 0.8; y += 0.03) for (let x = 0.2; x < 0.8; x += 0.03) {
      const f = s.facesUnder(x * r.width, y * r.height), names = [...new Set(f.map(q => q.part.idx))];
      if (names.length > 1 && f[0].part.idx !== f.at(-1).part.idx) return [r.left + x * r.width, r.top + y * r.height];
    }
    return null;
  });
  await row(pg, "SO-B1", async () => {
    const l = await other(pg, at), im = await snap(pg, "asm-list");
    const own = l.rows.map(r => r.split(" | ")[1].replace(" · in front", "")), front = own[0], i = own.findIndex(o => o !== front);
    await pickRow(pg, i);
    const s = await sel(pg);
    check("SO-B1", new Set(own).size > 1 && own.every(Boolean) && s?.kind === "face", "assembly: the list names each face's component; the hidden component's face is measured", { items: l.items.slice(0, 4), rows: l.rows, s }, im);
    await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape");
  });
  await row(pg, "SO-B2", async () => {
    await pg.click("#cm-t-assembly").catch(() => {});
    await pg.locator("#asm-tools button").filter({ hasText: /^\W*Mate$/ }).first().click();
    await pg.waitForTimeout(300);
    const l = await other(pg, at), im = await snap(pg, "mate-list");
    const own = l.rows.map(r => r.split(" | ")[1].replace(" · in front", "")), i = own.findIndex((o, k) => o !== own[0] && /face/i.test(l.rows[k]) && !/^Face \|/.test(l.rows[k]));
    await pickRow(pg, i);
    const m = await pg.evaluate(() => { const q = window.__sv.asm.mating; return q ? { a: q.a?.face, name: q.a && window.__sv.asm.doc.components.find(c => c.id === q.a.comp)?.name } : null; });
    check("SO-B2", l.items.some(x => /Cancel/.test(x)) && m?.a && own[i].startsWith(m.name ?? "?"), "Mate: a face of the component behind goes into the mate", { items: l.items, rows: l.rows, i, m }, im);
    await other(pg, at); await pg.keyboard.press("Escape"); await pg.waitForTimeout(100);
    check("SO-B3", await pg.evaluate(() => !!window.__sv.asm.mating) && !(await list(pg)), "Esc closes the list; the Mate panel stays", null);
    await pg.keyboard.press("Escape"); await pg.waitForTimeout(200);
  });
  await row(pg, "SO-B4", async () => {
    // edit the cover in context and sketch on the fan's face behind it
    await pg.locator("#asm-tree .ft-row").filter({ hasText: /Cover/ }).first().click({ button: "right" });
    await pg.locator('.mc-menu button').filter({ hasText: "Edit in context" }).first().click();
    await pg.waitForFunction(() => document.querySelector("#mc-ret .mc-ctxlook"), null, { timeout: 60000 });
    await idle(pg);
    await cmd(pg, "Sketch"); await pg.waitForTimeout(400);
    const l = await other(pg, await screenOf(pg, [30, 10, 3])), im = await snap(pg, "ctx-list");
    const i = l.rows.findIndex(r => /^Planar face.*Fan/.test(r));
    await pickRow(pg, i); await pg.waitForTimeout(1200);
    const pl = await pg.evaluate(() => { const m = window.__sv.modeller.mode; return m.kind === "sketch" ? window.__sv.model.store.feature(m.id).plane : m.kind; });
    check("SO-B4", i > 0 && !!pl?.ctx, "in context: the hidden face of the fan is in the list and becomes the sketch plane", { rows: l.rows, pl }, im);
  });
  await finish(browser, pg);
}

if (only.includes("C")) {
  const { browser, pg } = await open("selectother-c");
  await openFiles(pg, [resolve("node_modules/occt-import-js/test/testfiles/simple-basic-cube/cube.stp")]);
  await pg.waitForFunction(() => window.__sv.viewer.parts.length > 0, null, { timeout: 60000 });
  await pg.waitForTimeout(800);
  await row(pg, "SO-C1", async () => {
    const c = await pg.evaluate(() => { const r = window.__sv.viewer.renderer.domElement.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2 - 30]; });
    await clickAt(pg, c, { button: "right" });
    const l = await list(pg), im = await snap(pg, "step-list");
    await pg.keyboard.press("Enter"); await pg.waitForTimeout(200);
    const s = await sel(pg);
    check("SO-C1", l?.rows.length >= 2 && s?.kind === "face", "a STEP file: a right-click opens the list and Enter measures the hidden face", { l, s }, im);
    await pg.keyboard.press("Escape");
    // a right-drag still pans and opens nothing
    await pg.mouse.move(...c); await pg.mouse.down({ button: "right" }); await pg.mouse.move(c[0] + 60, c[1] + 20, { steps: 5 }); await pg.mouse.up({ button: "right" });
    check("SO-C2", !(await list(pg)), "a right-drag pans and opens no list", null);
  });
  await pg.click("#lang-btn"); await pg.waitForTimeout(300);
  await row(pg, "SO-C3", async () => {
    const c = await pg.evaluate(() => { const r = window.__sv.viewer.renderer.domElement.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    await clickAt(pg, c, { button: "right" });
    const l = await list(pg);
    check("SO-C3", l?.rows.length >= 2 && !/[a-z]{4,}/i.test(l.rows.map(r => r.split(" | ")[0]).join(" ")), "the list in Russian", l, await snap(pg, "ru"));
  });
  await finish(browser, pg);
}
