// Building blocks of Help pages. They only write markup; view.ts brings it to life (pictures, Try it, links).

export const kbd = (s: string) => s.split(" ").map(k => (/^[+/,·–]$/.test(k) || k === "/" ? ` ${k} ` : `<kbd>${k}</kbd>`)).join("");
export const table = (rows: [string, string][]) => `<table class="keys">${rows.map(([k, v]) => `<tr><td>${kbd(k)}</td><td>${v}</td></tr>`).join("")}</table>`;

/** A picture made by tests/help (still, or a moving picture that plays when shown); left out while it has no file yet. */
export const fig = (name: string, caption: string) => `<figure class="hf" data-fig="${name}"><figcaption>${caption}</figcaption></figure>`;

/**
 * A button that does the thing the page describes. Actions: `file:<File menu id>`, `page:<props|section|explode|mass|export>`,
 * `tutorial`, `settings` or `settings:<page>`, `cmd:<command id>` (part commands), `sim:<new|newmodal|newthermal|newflow|newtunnel>` (a new study); main.ts runs them and says why one can't run.
 */
export const tryIt = (action: string, label: string) => `<button type="button" class="hp-try" data-try="${action}"><span aria-hidden="true">▶</span> ${label}</button>`;

/** A link to another topic. */
export const go = (id: string, text: string) => `<a href="#${id}" data-topic="${id}">${text}</a>`;

/** Numbered steps. */
export const steps = (items: string[]) => `<ol class="hp-steps">${items.map(s => `<li>${s}</li>`).join("")}</ol>`;

/** A short tip or warning set off from the text. */
export const tip = (html: string) => `<p class="hp-tip">${html}</p>`;

/** "See also" links at the end of a page. */
export const also = (title: string, links: [string, string][]) => `<h3>${title}</h3><ul class="hp-also">${links.map(([id, t]) => `<li>${go(id, t)}</li>`).join("")}</ul>`;

/** A link out of the app, opened in a new tab (in the desktop app, in the system browser). */
export const ext = (href: string, text: string) => `<a href="${href}" target="_blank" rel="noopener">${text}</a>`;
