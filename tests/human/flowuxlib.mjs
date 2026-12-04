// Shared steps of the flow analysis UI/UX tests (list: /mnt/project-files/tests/flow-uiux-tests.md).
import { createRequire } from "node:module";
import { idle, screenOf, clickAt, cmd } from "./lib.mjs";
const AXE = createRequire(import.meta.url).resolve("axe-core/axe.min.js");

/** A tube along Z made by clicks: outer radius R, bore r, length L. */
export async function makeTube(pg, R = 15, r = 10, L = 80) {
  await pg.click("#file-btn");
  await pg.click('#file-menu [data-f="new-part"]');
  await idle(pg);
  await cmd(pg, "Sketch");
  await pg.waitForTimeout(300);
  await pg.getByRole("button", { name: /\(XY\)/ }).last().click();
  await pg.waitForTimeout(1200);
  for (const q of [R, r]) {
    await pg.click('#mc-tools [data-c="sk:circle"]');
    await clickAt(pg, await screenOf(pg, [0, 0, 0]));
    await clickAt(pg, await screenOf(pg, [q, 0, 0]));
    await pg.keyboard.press("Escape");
  }
  await pg.click('#mc-tools [data-c="extrude"]');
  await pg.waitForTimeout(800);
  const dp = await pg.$('#mc-pm input[data-num="depth"]');
  await dp.fill(String(L)); await dp.press("Enter");
  await idle(pg);
  if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok");
  await idle(pg);
  await pg.keyboard.press("Escape");
  await pg.mouse.move(700, 450);
  await pg.keyboard.press("0");
  await pg.waitForTimeout(900);
}

export const flowOf = pg => pg.evaluate(() => window.__sv.sim.state().flow);
export const regionOf = async pg => {
  await pg.waitForFunction(() => { const s = window.__sv.sim.state().flow.region; return !s || s.state !== "checking"; }, null, { timeout: 120000 });
  await pg.waitForTimeout(300);
  return (await flowOf(pg)).region;
};
export const regionLine = pg => pg.evaluate(() => { const p = document.querySelector('#sim-tree [data-v="region"]'); return p ? { state: p.dataset.state, text: p.textContent, role: p.getAttribute("role"), live: p.getAttribute("aria-live") } : null; });
export const barBtn = (pg, s) => pg.evaluate(s => {
  const b = document.querySelector(`#sim-tools [data-s="${s}"]`);
  if (!b) return null;
  const desc = (b.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean).map(id => document.getElementById(id)?.textContent ?? "").join(" ") + (b.getAttribute("aria-description") ?? "");
  return { dis: b.disabled || b.getAttribute("aria-disabled") === "true", why: b.dataset.why ?? "", on: b.getAttribute("aria-pressed") ?? b.getAttribute("aria-checked"), role: b.getAttribute("role"), name: b.getAttribute("aria-label") ?? b.textContent.trim(), title: b.title, desc, primary: b.classList.contains("primary") };
}, s);
export const toasts = pg => pg.evaluate(() => [...document.querySelectorAll(".toast")].map(e => e.textContent.trim()));
/** What has the keyboard: its data-k / data-a / data-s, tag and place. */
export const focusOf = pg => pg.evaluate(() => {
  const e = document.activeElement;
  if (!e || e === document.body) return { tag: "body" };
  const within = ["#sim-pm", "#sim-tree", "#sim-tools", "#sim-legend"].find(s => e.closest(s)) ?? "";
  return { tag: e.tagName.toLowerCase(), k: e.dataset.k ?? "", a: e.dataset.a ?? "", s: e.dataset.s ?? "", within, text: (e.getAttribute("aria-label") ?? e.textContent ?? "").trim().slice(0, 60) };
});
/** A field of the Study tab or the panel: value, validity and the message it points to. */
export const fieldOf = (pg, sel) => pg.evaluate(sel => {
  const e = document.querySelector(sel);
  if (!e) return null;
  const ids = (e.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean);
  const msg = ids.map(id => document.getElementById(id)).filter(Boolean).map(m => ({ text: m.textContent.trim(), role: m.getAttribute("role"), shown: !!m.offsetParent }));
  const label = e.closest("label")?.querySelector("span")?.textContent?.trim() ?? e.getAttribute("aria-label") ?? "";
  return { value: e.value, invalid: e.getAttribute("aria-invalid") === "true", msg, label, disabled: e.disabled, focused: document.activeElement === e };
}, sel);
/** Type into a field as a person does: select all, type, leave with Tab. */
export async function typeInto(pg, sel, text, leave = "Tab") {
  const el = pg.locator(sel);
  await el.click({ clickCount: 3 });
  await pg.keyboard.press("Control+a");
  if (text) await pg.keyboard.type(text); else await pg.keyboard.press("Delete");
  if (leave) await pg.keyboard.press(leave);
  await pg.waitForTimeout(250);
}
/** axe on part of the page: the serious and critical findings. */
export async function axe(pg, sel) {
  if (!(await pg.evaluate(() => !!window.axe))) await pg.addScriptTag({ path: AXE });
  return pg.evaluate(async sel => {
    const r = await window.axe.run(document.querySelector(sel), { resultTypes: ["violations"] });
    return r.violations.filter(v => v.impact === "serious" || v.impact === "critical").map(v => ({ id: v.id, impact: v.impact, n: v.nodes.length, at: v.nodes.slice(0, 3).map(n => n.html.slice(0, 120)), why: v.nodes[0]?.failureSummary?.split("\n").slice(1, 2).join(" ").trim() }));
  }, sel);
}
/** Controls with no accessible name inside a part of the page. */
export const unnamed = (pg, sel) => pg.evaluate(sel => {
  const out = [];
  for (const e of document.querySelectorAll(`${sel} button, ${sel} input, ${sel} select, ${sel} textarea`)) {
    if (!e.offsetParent) continue;
    const lab = e.getAttribute("aria-label") || (e.getAttribute("aria-labelledby") ?? "").split(/\s+/).map(id => document.getElementById(id)?.textContent ?? "").join(" ").trim()
      || e.closest("label")?.textContent?.trim() || (e.id && document.querySelector(`label[for="${e.id}"]`)?.textContent?.trim()) || (e.tagName === "BUTTON" ? e.textContent.trim().replace(/^[×✓✕]$/, "") : "") || "";
    if (!lab) out.push(e.outerHTML.slice(0, 100));
  }
  return out;
}, sel);
/** The rendered text of a part of the page, one visible element per line, in screen order. */
export const linesOf = (pg, sel) => pg.evaluate(sel => {
  const root = document.querySelector(sel);
  if (!root) return [];
  const out = [];
  const walk = el => {
    if (!(el instanceof HTMLElement) || !el.offsetParent && getComputedStyle(el).position !== "fixed") return;
    if (el.tagName === "SELECT") { out.push(el.selectedOptions[0]?.textContent.trim() ?? ""); return; }
    if (el.tagName === "INPUT" || el.tagName === "TEXTAREA") return;
    const kids = [...el.children].filter(c => c instanceof HTMLElement);
    const own = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).filter(Boolean).join(" ");
    if (!kids.length || ["P", "BUTTON", "TH", "TD", "DT", "DD", "H3", "H4", "LEGEND", "OPTION"].includes(el.tagName)) { const tx = el.innerText.replace(/\s+/g, " ").trim(); if (tx) out.push(tx); return; }
    if (own) out.push(own);
    kids.forEach(walk);
  };
  walk(root);
  return out;
}, sel);
const STOP = new Set("with from that this then than have will your into only also more most each when what which where there their them they about above below under over after before does done been being were was the and for not are but can its out off per all any one two".split(" "));
const STOP_RU = new Set("этот этого этой это того чтобы когда если или его она они для при под над как что так уже ещё еще все всё между через после перед только также быть был была было были есть нет".split(" "));
/** The copy check: content words (4+ letters, plural folded) that come 3+ times, each fewer than 4 lines after the one before. */
export function stutter(lines) {
  const seen = new Map(), found = [];
  lines.forEach((ln, i) => {
    const words = new Set((ln.toLowerCase().match(/[a-zа-яё]{4,}/g) ?? []).map(w => /[а-яё]/.test(w) ? w.replace(/(ами|ями|ов|ев|ей|ам|ям|ах|ях|ом|ем|ой|ая|яя|ое|ее|ые|ие|ый|ий|ую|юю|а|я|ы|и|у|ю|е|о)$/, "") : w.replace(/(es|s)$/, "")).filter(w => w.length >= 3 && !STOP.has(w) && !STOP_RU.has(w)));
    for (const w of words) {
      const run = seen.get(w);
      if (run && i - run.at(-1) < 4) run.push(i); else seen.set(w, [i]);
      const r = seen.get(w);
      if (r.length === 3) found.push({ word: w, lines: r.map(k => lines[k]) });
    }
  });
  return found;
}
/** English left in a Russian screen: lines with Latin words that are not units, symbols or names. */
export function englishLeft(lines, allow = []) {
  const ok = /^(mm|cm|m|s|ms|kg|Pa|kPa|MPa|bar|N|kN|mN|L|min|h|CFM|mph|km|Re|Cd|Cl|Cs|Cm|SST|X|Y|Z|XY|YZ|ZX|Ø|L\/min|m\/s|km\/h|mPa|x|in|out|D\d*|k)$/;
  return lines.filter(ln => (ln.match(/[A-Za-z][A-Za-z-]{2,}/g) ?? []).some(w => !ok.test(w) && !allow.some(a => a.test(w))));
}
/** Does the page or a panel scroll sideways? */
export const sideways = (pg, sels = ["#right", "#sim-tree", "#sim-pm"]) => pg.evaluate(sels => {
  const out = { page: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  for (const s of sels) { const e = document.querySelector(s); if (e && e.offsetParent) out[s] = e.scrollWidth - e.clientWidth; }
  return out;
}, sels);
/** Elements of a part of the page whose text is cut off (wider than their box, not a scroller). */
export const clipped = (pg, sel) => pg.evaluate(sel => [...document.querySelectorAll(`${sel} button, ${sel} label > span, ${sel} h4, ${sel} th, ${sel} td, ${sel} dt, ${sel} dd, ${sel} option`)].filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflow !== "visible").map(e => e.textContent.trim().slice(0, 50)), sel);
