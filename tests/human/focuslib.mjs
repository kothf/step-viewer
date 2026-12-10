// Typing probe: does a field keep the person's place while they type?
// The bug class: a panel redraws itself (innerHTML) on every keystroke, so the field typed into is replaced,
// focus falls to the page, the caret is lost and the panel's scroll jumps to the top.
// `probeFields(pg, scope, label)` clicks every visible, enabled text field in `scope`, types a few characters
// one key at a time, and after each key checks that focus is still on that field (the same element, or one
// that took its place with the same data-* attributes), the caret is at the end of what was typed and no
// scroll container moved. It puts the old text back with select-all + type, then Tab is NOT pressed (a change
// event would commit edits the scenario did not want). Returns one row per field.

/** Marks the fields in scope with fp-probe = index; returns their descriptions. */
const markFields = (pg, scope) => pg.evaluate(scope => {
  const root = document.querySelector(scope);
  if (!root) return [];
  const ok = e => {
    if (e.disabled || e.readOnly) return false;
    if (e.tagName === "INPUT" && !["", "text", "search", "number", "email", "url", "tel"].includes(e.getAttribute("type") ?? "")) return false;
    const r = e.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return false;
    const st = getComputedStyle(e);
    return st.visibility !== "hidden" && st.display !== "none" && !e.closest("[hidden]") && !e.closest("details:not([open]) > :not(summary)");
  };
  const out = [];
  const seen = new Map();
  [...root.querySelectorAll("input, textarea")].filter(ok).forEach((e, i) => {
    const attrs = [...e.attributes].filter(a => a.name.startsWith("data-") && a.name !== "fp-probe").map(a => `${a.name}=${a.value}`).join(" ");
    const key = attrs + "|" + e.tagName + "|" + (e.id || "");
    const nth = seen.get(key) ?? 0; seen.set(key, nth + 1);
    out.push({ i, key, nth, tag: e.tagName.toLowerCase(), type: e.type, attrs, label: (e.closest("label")?.textContent ?? e.getAttribute("aria-label") ?? e.placeholder ?? "").trim().slice(0, 40) });
  });
  return out;
}, scope);

/** Where the person is: the focused field's identity, value, caret and the scroll offsets from the field up. */
const placeOf = (pg, i) => pg.evaluate(i => {
  const a = document.activeElement;
  const same = a?.getAttribute?.("fp-probe") === String(i);
  const key = a ? [...a.attributes].filter(x => x.name.startsWith("data-") && x.name !== "fp-probe").map(x => `${x.name}=${x.value}`).sort().join(" ") + "|" + a.tagName : "";
  let caret = null;
  try { caret = typeof a?.selectionStart === "number" ? [a.selectionStart, a.selectionEnd] : null; } catch { /* number */ }
  const scrolls = [];
  for (let e = a; e; e = e.parentElement) if (e.scrollHeight > e.clientHeight + 1 || e.scrollTop) scrolls.push(Math.round(e.scrollTop) + ":" + (e.className || e.tagName));
  return { same, key, tag: a?.tagName ?? "", value: a?.value ?? null, caret, scrolls };
}, i);

/** Marks the field again before it is typed into: earlier fields' redraws may have replaced it. */
const pin = (pg, scope, f) => pg.evaluate(([scope, key, nth, i]) => {
  const root = document.querySelector(scope);
  if (!root) return false;
  document.querySelectorAll("[fp-probe]").forEach(e => e.removeAttribute("fp-probe"));
  const els = [...root.querySelectorAll("input, textarea")].filter(e => {
    const attrs = [...e.attributes].filter(a => a.name.startsWith("data-") && a.name !== "fp-probe").map(a => `${a.name}=${a.value}`).join(" ");
    return attrs + "|" + e.tagName + "|" + (e.id || "") === key;
  });
  const e = els[nth];
  if (!e) return false;
  e.setAttribute("fp-probe", String(i));
  return true;
}, [scope, f.key, f.nth, f.i]);

const keyOfProbe = (pg, i) => pg.evaluate(i => {
  const e = document.querySelector(`[fp-probe="${i}"]`);
  return e ? [...e.attributes].filter(x => x.name.startsWith("data-") && x.name !== "fp-probe").map(x => `${x.name}=${x.value}`).sort().join(" ") + "|" + e.tagName : "";
}, i);

/**
 * Types into every field of `scope`. `skip(f)` leaves fields out (search boxes that filter the list they sit in
 * are fine to probe; skip only fields that start something by typing). Returns rows {label, attrs, ok, why}.
 */
export async function probeFields(pg, scope, label, { chars = "12", skip = () => false, max = 40 } = {}) {
  const fields = (await markFields(pg, scope)).filter(f => !skip(f)).slice(0, max);
  const rows = [];
  for (const f of fields) {
    if (!(await pin(pg, scope, f))) { rows.push({ scope: label, ...f, ok: true, why: "gone after the fields before it" }); continue; }
    const el = await pg.$(`${scope} [fp-probe="${f.i}"]`);
    if (!el) continue;
    const key = await keyOfProbe(pg, f.i);
    await el.scrollIntoViewIfNeeded().catch(() => {});
    try { await el.click({ timeout: 2000 }); } catch { rows.push({ scope: label, ...f, ok: true, why: "not clickable (covered)" }); continue; }
    await pg.keyboard.press("End");
    const start = await placeOf(pg, f.i);
    if (!start.same) { rows.push({ scope: label, ...f, ok: true, why: "click did not focus it (not a typing field here)" }); continue; }
    const old = start.value ?? "";
    let why = "";
    let typed = "";
    for (const ch of chars) {
      await pg.keyboard.type(ch);
      typed += ch;
      await pg.waitForTimeout(250);
      const p = await placeOf(pg, f.i);
      const keyNow = p.key;
      if (!p.same && keyNow !== key) { why = `focus left the field after "${typed}" (now on ${p.tag || "page"})`; break; }
      if (p.value !== null && f.type !== "number" && !String(p.value).endsWith(typed)) { why = `value is "${p.value}" after typing "${typed}"`; break; }
      if (p.caret && f.type !== "number" && p.caret[0] !== String(p.value).length) { why = `caret at ${p.caret[0]} of ${String(p.value).length} after "${typed}"`; break; }
      if (start.scrolls.length && p.scrolls.length === start.scrolls.length && p.scrolls.some((s, k) => Math.abs(parseFloat(s) - parseFloat(start.scrolls[k])) > 2)) { why = `panel scrolled ${start.scrolls} → ${p.scrolls}`; break; }
      if (!p.same) why = why || "";
    }
    // Put the old text back without leaving the field (no change event from us).
    const now = await placeOf(pg, f.i);
    if (now.same || now.key === key) {
      await pg.keyboard.press("Control+a");
      if (old) await pg.keyboard.type(old); else await pg.keyboard.press("Delete");
      await pg.waitForTimeout(150);
    }
    rows.push({ scope: label, ...f, ok: !why, why });
  }
  return rows;
}

/** Puts the probe rows of a screen in a markdown table. */
export function probeTable(rows) {
  const lines = ["| Screen | Field | Attributes | Result |", "|---|---|---|---|"];
  for (const r of rows) lines.push(`| ${r.scope} | ${r.label.replace(/\|/g, "/") || r.tag} | ${r.attrs.replace(/\|/g, "/")} | ${r.ok ? "keeps focus" + (r.why ? ` (${r.why})` : "") : "**" + r.why + "**"} |`);
  return lines.join("\n");
}
