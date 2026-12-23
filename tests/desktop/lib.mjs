// Minimal W3C WebDriver client for tauri-driver + helpers for the installed MöbiusCAD.
import { execSync, spawnSync } from "node:child_process";
import fs from "node:fs";
const BASE = "http://127.0.0.1:4444";
export const OUT = process.env.OUT || "/mnt/project-files/tests/desktop-run";
fs.mkdirSync(OUT, { recursive: true });
async function req(method, path, body) {
  const r = await fetch(BASE + path, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(280000) });
  const j = await r.json();
  if (j.value && j.value.error) throw new Error(j.value.error + ": " + j.value.message);
  return j.value;
}
export class App {
  static async start(args = [], env = {}) {
    const a = new App();
    const caps = { capabilities: { alwaysMatch: { "tauri:options": { application: process.env.APP || "/usr/bin/mobiuscad", args } } } };
    const v = await req("POST", "/session", caps);
    a.id = v.sessionId;
    return a;
  }
  p(s) { return `/session/${this.id}${s}`; }
  async js(src, ...args) { return req("POST", this.p("/execute/sync"), { script: src, args }); }
  async ajs(src, ...args) { return req("POST", this.p("/execute/async"), { script: src, args }); }
  async wait(src, ms = 30000, step = 250) {
    const t0 = Date.now(); let last;
    while (Date.now() - t0 < ms) { try { last = await this.js("return (" + src + ")"); if (last) return last; } catch (e) { last = e.message; } await sleep(step); }
    throw new Error("timeout waiting: " + src + " last=" + JSON.stringify(last));
  }
  async quit() { try { await req("DELETE", this.p("")); } catch {} }
  async title() { return req("GET", this.p("/title")); }
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export function x(cmd) { return execSync(cmd, { env: { ...process.env, DISPLAY: ":99" }, encoding: "utf8" }).trim(); }
export function key(k) { x(`xdotool key --clearmodifiers ${k}`); }
export function type(s) { spawnSync("xdotool", ["type", "--delay", "30", s], { env: { ...process.env, DISPLAY: ":99" } }); }
export function shot(name) { const f = `${OUT}/${name}.png`; x(`import -window root ${f}`); return f; }
export function win() { try { return x("xdotool search --name 'MöbiusCAD' | head -1"); } catch { return ""; } }
const rows = [];
export function row(id, ok, note = "") { rows.push({ id, ok, note }); console.log(`${ok === true ? "PASS" : ok === false ? "FAIL" : "NOTE"} ${id} ${note}`); }
export function report(file = "report.md", title = "Desktop run") {
  const s = [`# ${title}`, "", "| Check | Result | Note |", "|---|---|---|", ...rows.map((r) => `| ${r.id} | ${r.ok === true ? "pass" : r.ok === false ? "**FAIL**" : "note"} | ${String(r.note).replace(/\|/g, "/")} |`)].join("\n");
  fs.writeFileSync(`${OUT}/${file}`, s + "\n");
}

// Real input through WebDriver: element clicks, typing into elements, pointer actions at page coordinates.
export async function find(a, sel) { const v = await req("POST", a.p("/element"), { using: "css selector", value: sel }); return Object.values(v)[0]; }
export async function click(a, sel) { const id = await find(a, sel); await req("POST", a.p(`/element/${id}/click`), {}); }
export async function typeIn(a, sel, text) { const id = await find(a, sel); await req("POST", a.p(`/element/${id}/value`), { text }); }
export async function pointer(a, x, y, button = 0) {
  await req("POST", a.p("/actions"), { actions: [{ type: "pointer", id: "m", parameters: { pointerType: "mouse" }, actions: [
    { type: "pointerMove", duration: 0, x: Math.round(x), y: Math.round(y), origin: "viewport" },
    { type: "pointerDown", button }, { type: "pause", duration: 60 }, { type: "pointerUp", button }] }] });
  await req("DELETE", a.p("/actions"));
}

// A small page object over WebDriver with the calls the hands-on runners use (real input only; evaluate reads).
const KEYS = { Escape: "\uE00C", Enter: "\uE007", Tab: "\uE004", Backspace: "\uE003", Delete: "\uE017", Control: "\uE009", Shift: "\uE008" };
export function page(a) {
  const keyActs = (k) => { const parts = k.split("+"); const ks = parts.map((p) => KEYS[p] ?? p); return [...ks.map((value) => ({ type: "keyDown", value })), ...ks.reverse().map((value) => ({ type: "keyUp", value }))]; };
  const pg = {
    a,
    evaluate: (fn, arg) => a.js(`return (${fn.toString()})(arguments[0])`, arg ?? null),
    waitForFunction: async (fn, arg, o = {}) => { const t0 = Date.now(); for (;;) { const v = await pg.evaluate(fn, arg).catch(() => false); if (v) return v; if (Date.now() - t0 > (o.timeout ?? 30000)) throw new Error("timeout " + fn.toString().slice(0, 80)); await sleep(200); } },
    waitForTimeout: sleep,
    waitForSelector: (sel, o = {}) => pg.waitForFunction((s) => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0; }, sel, o),
    $: (sel) => pg.evaluate((s) => !!document.querySelector(s), sel),
    isVisible: (sel) => pg.evaluate((s) => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden"; }, sel),
    click: async (sel) => { await pg.waitForSelector(sel, { timeout: 15000 }); await click(a, sel); await sleep(150); },
    fill: async (sel, v) => { const id = await find(a, sel); await req("POST", a.p(`/element/${id}/clear`), {}); await req("POST", a.p(`/element/${id}/value`), { text: String(v) }); },
    press: async (k) => { await req("POST", a.p("/actions"), { actions: [{ type: "key", id: "k", actions: keyActs(k) }] }); await req("DELETE", a.p("/actions")); await sleep(120); },
    clickAt: async ([x, y], button = 0) => { await pointer(a, x, y, button); await sleep(200); },
    move: async ([x, y]) => { await req("POST", a.p("/actions"), { actions: [{ type: "pointer", id: "m", parameters: { pointerType: "mouse" }, actions: [{ type: "pointerMove", duration: 50, x: Math.round(x), y: Math.round(y), origin: "viewport" }] }] }); },
    screenOf: async (p) => { await pg.waitForFunction(() => !window.__sv.viewer.animating, null, { timeout: 15000 }).catch(() => {}); return pg.evaluate((p) => { const v = window.__sv.viewer, q = new (v.camera.position.constructor)(...p).project(v.camera), r = v.renderer.domElement.getBoundingClientRect(); return [r.left + ((q.x + 1) / 2) * r.width, r.top + ((1 - q.y) / 2) * r.height]; }, p); },
    idle: async (ms = 120000) => { await sleep(300); await pg.waitForFunction(() => document.querySelector("#mc-busy")?.hidden !== false, null, { timeout: ms }); await sleep(200); },
    selectOption: async (sel, v) => { await click(a, `${sel} option[value="${v}"]`); await sleep(200); },
  };
  return pg;
}
export async function clickText(a, text, scope = "") {
  const v = await req("POST", a.p("/elements"), { using: "xpath", value: `${scope}//button[normalize-space(.)=${JSON.stringify(text)}]` });
  const ids = v.map((e) => Object.values(e)[0]);
  for (let i = ids.length - 1; i >= 0; i--) { const shown = await req("GET", a.p(`/element/${ids[i]}/displayed`)).catch(() => false); if (shown) { await req("POST", a.p(`/element/${ids[i]}/click`), {}); return true; } }
  throw new Error("no shown button " + text);
}
