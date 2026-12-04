// Screen checks shared by the whole-app UX tests (list: /mnt/project-files/tests/app-ux-tests.md).
// Everything here only reads the page.
import { createRequire } from "node:module";
const AXE = createRequire(import.meta.url).resolve("axe-core/axe.min.js");

/** axe on part of the page: the serious and critical findings. */
export async function axeOf(pg, sel = "body") {
  if (!(await pg.evaluate(() => !!window.axe))) await pg.addScriptTag({ path: AXE });
  return pg.evaluate(async sel => {
    const el = document.querySelector(sel);
    if (!el) return [];
    const r = await window.axe.run(el, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] }, resultTypes: ["violations"] });
    return r.violations.filter(v => v.impact === "serious" || v.impact === "critical").map(v => ({ id: v.id, n: v.nodes.length, at: v.nodes.slice(0, 3).map(n => n.html.slice(0, 140)) }));
  }, sel);
}

/** Generic findings on what is shown inside `sel`: unnamed controls, disabled ones with no reason, codes on screen,
 *  labels with a full stop, cut button text, internal names. */
export const screenFacts = (pg, sel = "body") => pg.evaluate(sel => {
  const root = document.querySelector(sel);
  if (!root) return null;
  const shown = e => { if (!e.offsetParent && getComputedStyle(e).position !== "fixed") return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden"; };
  const nameOf = e => (e.getAttribute("aria-label") ?? "").trim()
    || (e.getAttribute("aria-labelledby") ?? "").split(/\s+/).map(id => document.getElementById(id)?.textContent ?? "").join(" ").trim()
    || (e.labels?.[0]?.textContent ?? "").trim()
    || (e.closest("label")?.textContent ?? "").trim()
    || (e.textContent ?? "").trim() || (e.getAttribute("title") ?? "").trim() || (e.getAttribute("placeholder") ?? "").trim();
  const tag = e => `${e.tagName.toLowerCase()}${e.id ? "#" + e.id : ""}${[...e.attributes].filter(a => a.name.startsWith("data-")).slice(0, 2).map(a => `[${a.name}=${a.value}]`).join("")}${e.className && typeof e.className === "string" ? "." + e.className.split(" ").filter(Boolean).slice(0, 2).join(".") : ""}`;
  const ctrls = [...root.querySelectorAll("button, input, select, textarea, [role=button], [role=tab], [role=menuitem], a[href]")].filter(shown);
  const unnamed = ctrls.filter(e => e.type !== "hidden" && !nameOf(e)).map(tag);
  const noWhy = ctrls.filter(e => (e.disabled || e.getAttribute("aria-disabled") === "true") && e.tagName === "BUTTON"
    && !e.title && !e.dataset.why && !e.getAttribute("aria-description") && !e.getAttribute("aria-describedby")).map(e => `${tag(e)} "${nameOf(e).slice(0, 40)}"`);
  const text = root.innerText ?? "";
  const codes = [...new Set((text.match(/\bE-[A-Z0-9]+(-[A-Z0-9]+)*\b|\bundefined\b|\bNaN\b|\[object \w+\]|\bnull\b/g) ?? []))];
  const stops = [...root.querySelectorAll("button, h1, h2, h3, h4, legend, th, [role=tab], [role=menuitem], .mc-l")].filter(shown)
    .map(e => e.textContent.trim()).filter(s => s.length > 2 && s.length < 60 && /[^.]\.$/.test(s) && !/\.\.\.$/.test(s));
  const cut = [...root.querySelectorAll("button, [role=tab], label, th")].filter(shown)
    .filter(e => getComputedStyle(e).overflow !== "visible" && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).textOverflow !== "ellipsis" && e.textContent.trim().length > 1)
    .map(e => `${tag(e)} "${e.textContent.trim().slice(0, 40)}"`);
  const internal = [...new Set((text.match(/\b(sk|mc|asm|sim|th|data)[:-][a-z]{2,}\b|\b(lpattern|cpattern|smbase|smflange|trimext|weldbead|delface|moveface)\b/g) ?? []))];
  const hscroll = document.documentElement.scrollWidth > innerWidth + 1;
  return { unnamed: [...new Set(unnamed)], noWhy: [...new Set(noWhy)], codes, stops: [...new Set(stops)], cut: [...new Set(cut)], internal, hscroll };
}, sel);

const STOP = new Set("with that this from your have will they what when where which there their then than into only also more each other some them over such been were about after before under while these those does done here just like make made must need same show shown open".split(" "));
/** Copy check: a content word (4+ letters) three times or more, each fewer than four lines after the one before. */
export async function stutterOf(pg, sel) {
  const lines = await pg.evaluate(sel => {
    const root = document.querySelector(sel);
    if (!root) return [];
    // one line per element with its own text, in screen order
    const out = [];
    const walk = e => {
      if (e.nodeType !== 1) return;
      const st = getComputedStyle(e);
      if (st.display === "none" || st.visibility === "hidden") return;
      // lists of like things (options, list rows, table cells, key names, file and material names) are not chrome
      if (["LI", "OPTION", "KBD", "TD", "SELECT"].includes(e.tagName) || e.getAttribute("translate") === "no" || e.getAttribute("role") === "option") return;
      const own = [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join(" ").trim();
      if (own) out.push(own);
      for (const c of e.children) walk(c);
    };
    walk(root);
    return out;
  }, sel);
  const norm = w => w.toLowerCase().replace(/(ies)$/, "y").replace(/(es|s)$/, "");
  const at = new Map();
  lines.forEach((l, i) => {
    if (l.length > 140) return; // running prose
    for (const w of new Set((l.match(/[\p{L}]{4,}/gu) ?? []).map(norm))) {
      if (STOP.has(w)) continue;
      (at.get(w) ?? at.set(w, []).get(w)).push(i);
    }
  });
  const out = [];
  for (const [w, is] of at) {
    let run = [is[0]];
    for (let k = 1; k < is.length; k++) {
      if (is[k] - run.at(-1) < 4) run.push(is[k]); else { if (run.length >= 3) out.push({ w, lines: run.map(i => lines[i]) }); run = [is[k]]; }
    }
    if (run.length >= 3) out.push({ w, lines: run.map(i => lines[i]) });
  }
  return out;
}

/** The element that has the keyboard, described. */
export const activeOf = pg => pg.evaluate(() => {
  const e = document.activeElement;
  if (!e || e === document.body) return { tag: "body" };
  const r = e.getBoundingClientRect();
  const st = getComputedStyle(e);
  return { tag: e.tagName.toLowerCase(), id: e.id, text: (e.getAttribute("aria-label") ?? e.textContent ?? "").trim().slice(0, 50),
    dlg: e.closest("dialog, [role=dialog], [role=menu]")?.id ?? "", ring: st.outlineStyle !== "none" && parseFloat(st.outlineWidth) > 0 || st.boxShadow !== "none", seen: r.width > 0 };
});

/** A dialog's behaviour: focus inside when open, a name, Tab stays inside, Esc closes and gives focus back. */
export async function dialogCheck(pg, open, sel, opener) {
  await open();
  await pg.waitForTimeout(400);
  const f0 = await pg.evaluate(sel => {
    const d = document.querySelector(sel);
    if (!d) return null;
    const lab = d.getAttribute("aria-label") || (d.getAttribute("aria-labelledby") ?? "").split(/\s+/).map(id => document.getElementById(id)?.textContent ?? "").join(" ").trim();
    const r = d.getBoundingClientRect();
    return { open: d.open ?? !d.hidden, inside: d.contains(document.activeElement), name: lab, fits: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1, role: d.tagName === "DIALOG" ? "dialog" : d.getAttribute("role") };
  }, sel);
  if (!f0?.open) return { ...f0, opened: false };
  let leaks = 0;
  for (let i = 0; i < 25; i++) {
    await pg.keyboard.press("Tab");
    if (!(await pg.evaluate(sel => document.querySelector(sel)?.contains(document.activeElement), sel))) leaks++;
  }
  await pg.keyboard.press("Escape");
  await pg.waitForTimeout(300);
  const after = await pg.evaluate(([sel, opener]) => {
    const d = document.querySelector(sel);
    const closed = !d || (d.tagName === "DIALOG" ? !d.open : d.hidden || !d.offsetParent);
    const back = opener ? document.activeElement === document.querySelector(opener) || !!document.querySelector(opener)?.contains(document.activeElement) : null;
    return { closed, back, focus: document.activeElement?.id || document.activeElement?.tagName };
  }, [sel, opener]);
  return { opened: true, ...f0, trapped: leaks === 0, leaks, ...after };
}
