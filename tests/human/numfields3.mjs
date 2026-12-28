// Axis and direction picks in an assembly: AG-1 a circular component pattern about the boss's round edge, AG-2 a linear
// one along a straight edge, AG-3 an explode step along a picked face.
import { open, snap, idle, screenOf, clickAt, check, finish, openFiles } from "./lib.mjs";
const { browser, pg } = await open("numfields3");
await openFiles(pg, ["tests/fixtures/ai/board-box.mcadasm"]);
await pg.waitForFunction(() => document.querySelector("#app").classList.contains("asm") && window.__sv.viewer.parts.length > 0, null, { timeout: 60000 });
await pg.waitForTimeout(1500);
// Every straight and round edge that shows, by a point on it the pointer finds again.
const edge = type => pg.evaluate(type => {
  const v = window.__sv.viewer, r = v.renderer.domElement.getBoundingClientRect(), out = [];
  v.parts.forEach((p, i) => p.data.edges.forEach(e => {
    if (type === "line" ? e.type !== "line" : e.type !== "circle" && e.type !== "arc") return;
    const n = e.pts.length / 3 >> 1, w = v.toWorld(p, [e.pts[3 * n], e.pts[3 * n + 1], e.pts[3 * n + 2]]), q = w.clone().project(v.camera);
    out.push({ i, len: e.length, x: r.left + ((q.x + 1) / 2) * r.width, y: r.top + ((1 - q.y) / 2) * r.height, z: q.z });
  }));
  return out.sort((a, b) => a.z - b.z).filter(e => e.len > 4).slice(0, 60);
}, type);
const st = () => pg.evaluate(() => { const a = window.__sv.asm, p = a.patterning, x = a.exploding; return { dir: p?.dir ?? null, kind: p?.kind, vec: x?.vec ?? null, picking: x?.picking ?? false }; });
const toolbar = async c => { await pg.evaluate(() => document.querySelector("#cm-t-assembly")?.click()); await pg.click(`#asm-tools [data-ac="${c}"]`); await pg.waitForTimeout(400); };
const tryEdges = async (type, ok) => { for (const e of await edge(type)) { await clickAt(pg, [e.x, e.y]); await pg.waitForTimeout(100); const s = await st(); if (ok(s)) return s; await pg.click('#asm-pm [data-focus="dir"]').catch(() => {}); } return st(); };
await pg.locator("#asm-tree .ft-row[data-id]").nth(3).click();
const kinds = await pg.$$eval("#asm-tools [data-ac]", b => b.map(e => e.dataset.ac));
await toolbar(kinds.includes("pattern") ? "pattern" : "apattern");
await pg.click('#asm-pm [data-pk="linear"]').catch(() => {});
if (!(await pg.evaluate(() => window.__sv.asm.patterning.seeds.length))) { await clickAt(pg, [700, 450]); }
await pg.click('#asm-pm [data-focus="dir"]');
const l = await tryEdges("line", s => s.dir?.face?.startsWith("@e:"));
check("AG-2", l.dir?.face?.startsWith("@e:"), "a straight edge is the direction of a component pattern", l, await snap(pg, "linear"));
await pg.click('#asm-pm [data-pk="circular"]'); await pg.click('#asm-pm [data-focus="dir"]');
const c = await tryEdges("round", s => s.kind === "circular" && s.dir?.face?.startsWith("@e:") && s.dir.face !== l.dir?.face);
check("AG-1", c.dir?.face?.startsWith("@e:") && c.dir.face !== l.dir?.face, "a round edge is the axis of a component pattern", c, await snap(pg, "circular"));
await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape"); await pg.waitForTimeout(300);
await toolbar("explode");
await pg.selectOption('#asm-pm [data-a="axis"]', "pick"); await pg.waitForTimeout(200);
await clickAt(pg, [700, 470]); await pg.waitForTimeout(300);
const x = await st(), text = await pg.textContent('#asm-pm [data-a="expick"]').catch(() => "");
check("AG-3", !!x.vec && !x.picking, "a clicked face gives an explode step its direction", { ...x, text }, await snap(pg, "explode"));
await finish(browser, pg);
