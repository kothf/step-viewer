// Colours chosen in the system's own colour window (rows I15 to I19 of docs/desktop-tests.md), in the installed app:
// the window opens from every command that asks for a colour, and the colour picked in it is the one kept.
import { App, sleep, x, shot, row, report, page, clickText } from "./lib.mjs";

const FX = new URL("../fixtures/ai/two-blocks.mcadasm", import.meta.url).pathname;
const a = await App.start();
await a.wait(`document.readyState === "complete"`);
await a.js(`location.href = location.origin + "/?debug"`); await sleep(2500);
await a.wait(`!!window.__sv && document.readyState === "complete"`); await sleep(1500);
const pg = page(a);

const colourWin = () => { try { return x("xdotool search --onlyvisible --name 'Select Colou?r' | tail -1"); } catch { return ""; } };
const opened = async () => { for (let i = 0; i < 20; i++) { const w = colourWin(); if (w) { await sleep(400); return w; } await sleep(200); } return ""; };
/** Picks a colour of the window's palette (column, row from 0) and presses Select; false when no window came. */
async function choose(col, line, name) {
  const w = await opened();
  if (name) shot(name);
  if (!w) return false;
  const g = Object.fromEntries(x(`xdotool getwindowgeometry --shell ${w}`).split("\n").map(l => l.split("=")));
  const at = (dx, dy) => { x(`xdotool mousemove ${Number(g.X) + dx} ${Number(g.Y) + dy} click 1`); };
  at(36 + col * 52, 28 + line * 34); await sleep(300);
  at(Number(g.WIDTH) - 50, Number(g.HEIGHT) - 25);
  for (let i = 0; i < 20 && colourWin(); i++) await sleep(150);
  await sleep(900); await pg.idle();
  return !colourWin();
}
const red = c => !!c && c[0] > 0.7 && c[1] < 0.35 && c[2] < 0.35, blue = c => !!c && c[2] > 0.6 && c[0] < 0.4, green = c => !!c && c[1] > 0.6 && c[0] < 0.4;
const comps = () => pg.evaluate(() => window.__sv.asm.doc.components.map(c => c.color ?? null));
const drawn = i => pg.evaluate(i => { const p = window.__sv.viewer.parts[i], c = p.material.color.clone().convertLinearToSRGB(); return p.material.vertexColors ? "faces" : [c.r, c.g, c.b]; }, i);
const centre = i => pg.evaluate(i => {
  const v = window.__sv.viewer, m = v.parts[i].mesh; m.geometry.computeBoundingBox();
  const b = m.geometry.boundingBox, q = b.getCenter(m.position.clone()); q.z = b.max.z; m.localToWorld(q); q.project(v.camera);
  const r = v.renderer.domElement.getBoundingClientRect(); return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height];
}, i);
const rowAt = id => pg.evaluate(id => { const r = document.querySelector(`#asm-tree .ft-row[data-id="${id}"]`).getBoundingClientRect(); return [r.left + 60, r.top + r.height / 2]; }, id);
/** A right-click by the system's own mouse: WebKit's driver sends no pointerup for the right button, which the view's menu waits for. */
let off = null;
async function rightClick([px, py]) {
  if (!off) {
    await a.js(`window.addEventListener("pointermove", e => { window.__at = [e.clientX, e.clientY]; }, true)`);
    x("xdotool mousemove 700 500"); await sleep(200); x("xdotool mousemove 702 502"); await sleep(400);
    const at = await a.js("return window.__at"); off = [702 - at[0], 502 - at[1]];
  }
  x(`xdotool mousemove ${Math.round(px + off[0])} ${Math.round(py + off[1])}`); await sleep(200);
  x("xdotool mousedown 3"); await sleep(100); x("xdotool mouseup 3");
}
const menuOn = async (at, item) => { await rightClick(at); await sleep(700); await clickText(a, item); };

try {
  await a.js(`window.__mcDesktopOpen([${JSON.stringify(FX)}])`);
  await a.wait(`window.__sv.asm.lastBuilt?.parts?.length > 1`, 90000); await sleep(1500);
  const ids = await pg.evaluate(() => window.__sv.asm.doc.components.map(c => c.id));
  // C lies on B in this file
  await menuOn(await rowAt(ids[2]), "Suppress"); await sleep(1200);

  await menuOn(await rowAt(ids[1]), "Component colour…");
  let ok = await choose(4, 2, "colour-window"), c = await comps(), d = await drawn(1);
  row("I15", ok && red(c[1]) && !c[0] && red(d), `component from the tree: ${JSON.stringify({ ok, c, d })}`); shot("colour-I15");

  await menuOn(await centre(0), "Component colour…");
  ok = await choose(0, 2); c = await comps(); d = await drawn(0);
  row("I16", ok && blue(c[0]) && red(c[1]) && blue(d), `component from the view: ${JSON.stringify({ ok, c, d })}`); shot("colour-I16");

  await menuOn(await rowAt(ids[1]), "Component colour…");
  const w = await opened(); x("xdotool key Escape"); await sleep(900); c = await comps();
  row("I17", !!w && !colourWin() && red(c[1]), "Esc in the window leaves the colour as it was");

  // the part's own colours: a face, then the whole feature
  await menuOn(await rowAt(ids[1]), "Open part");
  await a.wait(`window.__sv.modeller.store && window.__sv.model.last()?.data`, 60000); await sleep(1500);
  await menuOn(await centre(0), "Face colour…");
  ok = await choose(1, 2);
  const face = await pg.evaluate(() => Object.values(window.__sv.modeller.store.doc.faceColors ?? {}));
  row("I18", ok && face.length === 1 && green(face[0]), `face colour: ${JSON.stringify({ ok, face })}`); shot("colour-I18");
  await menuOn(await centre(0), "Feature colour…");
  ok = await choose(4, 2);
  const feat = await pg.evaluate(() => Object.values(window.__sv.modeller.store.doc.featureColors ?? {}));
  row("I19", ok && feat.length === 1 && red(feat[0]), `feature colour: ${JSON.stringify({ ok, feat })}`); shot("colour-I19");
} catch (e) { row("I15-error", false, String(e?.message ?? e).slice(0, 300)); shot("colour-error"); }
await a.quit();
report("colour.md", "Colours in the installed app");
