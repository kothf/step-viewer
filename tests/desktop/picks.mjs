// Picking in a sketch and the mouse habits in the installed app (Andrey 2026-12-24: "when I'm in sketch and want to pick
// a face … I cant pick it"). ASM = an assembly, PART = the tree row to edit in context, SK = a point of the face to
// sketch on, FACE = a point on another part's face to pick, OWN = one on the part's own face (part coordinates).
// PK-1..7; real pointer input through WebKit's driver, middle-button drags through xdotool. Run under tests/desktop/rig.sh.
import { App, sleep, page, pointer, shot, row, report, x, win } from "./lib.mjs";
import { resolve } from "node:path";
const P = (k, d) => (process.env[k] ? JSON.parse(process.env[k]) : d);
const ASM = resolve(process.env.ASM || "tests/fixtures/ai/fan-cover.mcadasm"), PART = process.env.PART || "Cover";
const own = P("OWN", [10, 10, 3]), other = P("FACE", [25.5, -53.24, -5.79]), HABITS = process.env.HABITS !== "0";
const a = await App.start([]);
await sleep(2000);
await a.js(`location.href = location.origin + "/?debug"`); await sleep(3000);
await a.wait(`!!window.__mcDesktopOpen && !!window.__sv`);
await a.js(`window.__mcDesktopOpen(arguments[0])`, [ASM]);
const pg = page(a);
await a.wait(`!!document.querySelector("#app.asm #asm-tree .ft-row") && !window.__sv.asm.building && window.__sv.viewer.parts.length > 1`, 120000);
await sleep(1500);
const mid = (sel, text) => a.js(`const e = [...document.querySelectorAll(arguments[0])].find(x => x.textContent.includes(arguments[1]) && x.getClientRects().length); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]`, sel, text);
const press = async (sel, text) => { const p = await mid(sel, text); if (!p) throw new Error(`no ${sel} ${text}`); await pointer(a, p[0], p[1]); await sleep(500); };
// A right-click is left pressed by the driver, so the menu is opened through its key.
await press("#asm-tree .ft-row", PART);
await a.js(`const e = [...document.querySelectorAll("#asm-tree .ft-row")].find(x => x.textContent.includes(arguments[0])), r = e.getBoundingClientRect(); e.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.x + 40, clientY: r.y + 8 }))`, PART);
await sleep(500);
await a.js(`[...document.querySelectorAll("#asm-menu button, .mc-menu button")].find(b => (b.title + b.textContent).includes("Edit in context") && b.getClientRects().length).click()`);
await a.wait(`!!document.querySelector("#mc-ret .mc-ctxlook")`, 90000); await pg.idle();
await a.js(`document.querySelector('#mc-ret input[name="mc-ctxlook"][value="${process.env.LOOK || "solid"}"]').click()`); await sleep(400);
const cmd = async c => { await a.js(`(document.querySelector('#cm-t-' + arguments[0]) ?? document.body).click()`, c.startsWith("sk:") ? "sketch" : "features"); await sleep(250); await a.js(`return 0`); await pg.click(`#mc-tools [data-c="${c}"]`); await sleep(500); };
const convert = async () => { await a.js(`window.__sv.modeller.command("sk:convert")`); await sleep(700); };
await cmd("sketch");
await pg.clickAt(await pg.screenOf(P("SK", own))); await sleep(2000); await pg.idle();
const st = () => a.js(`const ed = window.__sv.model.editor(); return { mode: window.__sv.modeller.mode.kind, tool: ed && ed.tool, picks: ed ? ed.modelPicks.map(i => i.label) : [], curves: ed ? ed.sk.ents.filter(e => e.t !== "point" && !e.ref).length : 0, ctx: ed ? ed.sk.rels.filter(r => r.ext && r.ext.ctx).length : 0 }`);
const s0 = await st();
row("PK-1", s0.mode === "sketch", `sketch open on the face of ${PART}'s assembly: ${JSON.stringify(s0)}`);
await a.js(`const v = window.__sv.viewer; v.rotateView(...${JSON.stringify(P("TURN", [20, 20]))})`); await sleep(1200);
await pg.clickAt(await pg.screenOf(own)); await sleep(400);
const s1 = await st(); shot("PK-2");
row("PK-2", s1.picks.join() === "Face", `own face clicked: ${JSON.stringify(s1)}`);
await pg.clickAt(await pg.screenOf(other)); await sleep(400);
const s2 = await st(); shot("PK-3");
row("PK-3", s2.picks.length === 1 && /^Face of/.test(s2.picks[0]), `the other part's face clicked: ${JSON.stringify(s2)}`);
await convert();
const s3 = await st(); shot("PK-4");
row("PK-4", s3.curves > 0 && s3.ctx > 0 && s3.tool === "select", `then Convert entities: ${JSON.stringify(s3)}`);
if (HABITS) {
  const cam = () => a.js(`const v = window.__sv.viewer, d = v.camera.position.clone().sub(v.controls.target).normalize(); return { d: d.toArray(), h: v.getView().h, t: v.controls.target.toArray() }`);
  const w = win(), at = await a.js(`const r = window.__sv.viewer.renderer.domElement.getBoundingClientRect(); return [r.x + 60, r.y + r.height - 160]`);
  const geo = Object.fromEntries(x(`xdotool getwindowgeometry --shell ${w}`).split("\n").map(l => l.split("="))), in0 = await a.js(`return [window.innerWidth, window.innerHeight]`);
  // page to window: the menu bar and title lie above the page
  const ox = +geo.X + (+geo.WIDTH - in0[0]) / 2, oy = +geo.Y + (+geo.HEIGHT - in0[1]);
  const drag = async mod => {
    const c0 = await cam(), [px, py] = [Math.round(ox + at[0]), Math.round(oy + at[1])];
    x(`xdotool mousemove ${px} ${py}`); if (mod) x(`xdotool keydown ${mod}`);
    x("xdotool mousedown 2"); for (let i = 1; i <= 6; i++) { x(`xdotool mousemove ${px} ${py + i * 10}`); await sleep(40); } x("xdotool mouseup 2");
    if (mod) x(`xdotool keyup ${mod}`);
    await sleep(700);
    const c1 = await cam();
    return { turned: Math.hypot(...c0.d.map((v, i) => v - c1.d[i])) > 0.02, moved: Math.hypot(...c0.t.map((v, i) => v - c1.t[i])) > 1e-3 * c0.h, zoom: +(c1.h / c0.h).toFixed(2) };
  };
  const m0 = await drag(null), m1 = await drag("ctrl"), m2 = await drag("shift"); shot("PK-5");
  row("PK-5", m0.turned && !m1.turned && m1.moved && !m2.turned && m2.zoom > 1.15, `middle drag ${JSON.stringify(m0)}, with Ctrl ${JSON.stringify(m1)}, with Shift ${JSON.stringify(m2)}`);
}
report("picks.md", "Picking in a sketch, installed app");
await a.quit();
