// The Help window's inside: topic tree, page, search, pictures and Try it buttons. Loaded the first time Help opens
// (src/help.ts), so none of it is in the app's first download.
import { GROUPS, TOPICS } from "./content";
import { fillCredits } from "./about";
import MEDIA from "./media.json";
import type { Topic } from "./types";
import "./help.css";

type Lang = "en" | "ru";
export interface ViewHost {
  lang(): Lang;
  /** Runs a Try it action; a string back = why it can't run now (shown under the button). */
  run(action: string): string | void;
  /** Why an action can't run now, or null when it can. */
  why(action: string): string | null;
}

const media = MEDIA as Record<string, number[]>;
const byId = new Map(TOPICS.map(t => [t.id, t]));
const order = GROUPS.flatMap(g => TOPICS.filter(t => t.group === g.id));
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
// Text of a page for search: the end of a paragraph, list item, heading or cell becomes a full stop when it has none,
// so a snippet does not run two sentences together.
const plain = (html: string) => html.replace(/<\/(p|li|h\d|td|th|dt|dd|figcaption)>/g, "\u0001").replace(/<[^>]+>/g, " ").replace(/\s*\u0001/g, (_m: string, i: number, all: string) => { const b = all.slice(0, i).trimEnd(); return !b || /[.:;!?…]$/.test(b) ? " " : ". "; }).replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export const topicIds = () => order.map(t => t.id);
export const hasTopic = (id: string) => byId.has(id);

/** One search hit: the topic, how well it fits and a piece of text around the first word found. */
interface Hit { t: Topic; score: number; snip: string }
const index = new Map<string, { title: string; text: string }>();
function indexOf(t: Topic, l: Lang) {
  const k = `${l}:${t.id}`;
  let e = index.get(k);
  if (!e) index.set(k, (e = { title: t.title[l === "ru" ? 1 : 0].toLowerCase(), text: `${plain(l === "ru" ? t.ru : t.en)} ${t.keys ?? ""}` }));
  return e;
}
export function search(q: string, l: Lang): Hit[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const hits: Hit[] = [];
  for (const t of order) {
    const e = indexOf(t, l), low = e.text.toLowerCase();
    if (!words.every(w => e.title.includes(w) || low.includes(w))) continue;
    let score = 0;
    for (const w of words) {
      if (e.title.includes(w)) score += e.title.startsWith(w) ? 30 : 15;
      let i = -1, n = 0;
      while ((i = low.indexOf(w, i + 1)) >= 0 && n < 20) n++;
      score += n;
    }
    const at = Math.max(0, Math.min(...words.map(w => low.indexOf(w)).filter(i => i >= 0)));
    const from = Math.max(0, e.text.lastIndexOf(" ", Math.max(0, at - 60)) + 1);
    let snip = esc(e.text.slice(from, from + 170)) + (from + 170 < e.text.length ? "…" : "");
    for (const w of words) snip = snip.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), m => `<mark>${m}</mark>`);
    hits.push({ t, score, snip: (from ? "…" : "") + snip });
  }
  return hits.sort((a, b) => b.score - a.score);
}

/** Marks every word of `words` in the text under `root`. */
function markWords(root: HTMLElement, words: string[]) {
  if (!words.length) return;
  const re = new RegExp(words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "gi");
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);
  for (const n of nodes) {
    const s = n.data;
    re.lastIndex = 0;
    if (!re.test(s)) continue;
    re.lastIndex = 0;
    const f = document.createDocumentFragment();
    let last = 0;
    for (const m of s.matchAll(re)) {
      f.append(s.slice(last, m.index));
      const k = document.createElement("mark");
      k.className = "hp-found";
      k.textContent = m[0];
      f.append(k);
      last = m.index! + m[0].length;
    }
    f.append(s.slice(last));
    n.replaceWith(f);
  }
}

export class HelpView {
  private cur = "welcome";
  private back: string[] = [];
  private q = "";
  private shown = new IntersectionObserver(es => es.forEach(e => this.autoplay(e.target as HTMLElement, e.isIntersecting && e.intersectionRatio > 0.5)), { threshold: [0, 0.5, 1] });
  private els!: { nav: HTMLElement; main: HTMLElement; search: HTMLInputElement; count: HTMLElement; backBtn: HTMLButtonElement; navBtn: HTMLButtonElement; zoom: HTMLElement };

  constructor(private host: HTMLElement, private h: ViewHost) {}

  private get ru() { return this.h.lang() === "ru"; }
  private L(en: string, ru: string) { return this.ru ? ru : en; }

  /** Builds the window's frame for the current language and shows `topic` (or the one shown before). */
  render(topic?: string) {
    if (topic && byId.has(topic)) this.cur = topic;
    const L = this.L.bind(this);
    this.host.innerHTML = `<div class="hp">
  <div class="hp-bar">
    <button type="button" class="hp-icon hp-navbtn" aria-expanded="false" aria-controls="hp-nav" title="${L("Topics", "Разделы")}"><span aria-hidden="true">☰</span><span class="sr-only">${L("Topics", "Разделы")}</span></button>
    <button type="button" class="hp-icon hp-back" title="${L("Back (Alt+←)", "Назад (Alt+←)")}" aria-label="${L("Back", "Назад")}" disabled><span aria-hidden="true">←</span></button>
    <input type="search" id="help-q" placeholder="${L("Search help", "Найти в справке")}" aria-label="${L("Search help", "Найти в справке")}" aria-controls="hp-main" autocomplete="off" value="${esc(this.q)}">
    <p class="sr-only" id="help-n" aria-live="polite"></p>
  </div>
  <nav class="hp-nav" id="hp-nav" aria-label="${L("Help topics", "Разделы справки")}">${this.tree()}</nav>
  <div class="hp-main" id="hp-main" tabindex="-1"></div>
  <div class="hp-zoom" role="dialog" aria-modal="true" aria-label="${L("Picture", "Рисунок")}" hidden><button type="button" class="hp-icon hp-zoomx" aria-label="${L("Close picture", "Закрыть рисунок")}">✕</button><img alt=""></div>
</div>`;
    const $ = <T extends HTMLElement>(s: string) => this.host.querySelector<T>(s)!;
    this.els = { nav: $(".hp-nav"), main: $(".hp-main"), search: $("#help-q"), count: $("#help-n"), backBtn: $(".hp-back"), navBtn: $(".hp-navbtn"), zoom: $(".hp-zoom") };
    this.bind();
    if (this.q) this.showSearch(); else this.show(this.cur, false);
  }

  private tree() {
    const l = this.ru ? 1 : 0;
    return GROUPS.map(g => {
      const ts = TOPICS.filter(t => t.group === g.id);
      if (ts.length === 1 && ts[0].title[l] === g.title[l])
        return `<div class="hp-g hp-one"><a href="#${ts[0].id}" data-topic="${ts[0].id}">${g.title[l]}</a></div>`;
      const open = ts.some(t => t.id === this.cur);
      return `<div class="hp-g"><button type="button" class="hp-gh" aria-expanded="${open}" aria-controls="hpg-${g.id}"><span class="hp-tw" aria-hidden="true"></span>${g.title[l]}</button>
<ul id="hpg-${g.id}"${open ? "" : " hidden"}>${ts.map(t => `<li><a href="#${t.id}" data-topic="${t.id}">${t.title[l]}</a></li>`).join("")}</ul></div>`;
    }).join("");
  }

  private bind() {
    const { nav, main, search, backBtn, navBtn } = this.els;
    // render() runs on every open; the host stays, so its own listeners are added once and read the current elements
    if (!this.hostBound) { this.hostBound = true; this.bindHost(); }
    backBtn.addEventListener("click", () => this.goBack());
    navBtn.addEventListener("click", () => this.toggleNav(navBtn.getAttribute("aria-expanded") !== "true"));
    search.addEventListener("input", () => { this.q = search.value; if (this.q.trim()) this.showSearch(); else this.show(this.cur, false); });
    search.addEventListener("keydown", e => {
      if (e.key === "Escape" && search.value) { e.preventDefault(); e.stopPropagation(); search.value = ""; this.q = ""; this.show(this.cur, false); }
      else if ((e.key === "ArrowDown" || e.key === "Enter") && this.q.trim()) {
        const first = main.querySelector<HTMLElement>("#help-found [data-topic]");
        if (first) { e.preventDefault(); if (e.key === "Enter") first.click(); else first.focus(); }
      }
    });
    main.addEventListener("keydown", e => {
      const a = (e.target as HTMLElement).closest<HTMLElement>("#help-found [data-topic]");
      if (!a || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
      e.preventDefault();
      const all = [...main.querySelectorAll<HTMLElement>("#help-found [data-topic]")], i = all.indexOf(a) + (e.key === "ArrowDown" ? 1 : -1);
      if (i < 0) search.focus(); else all[Math.min(i, all.length - 1)].focus();
    });
    nav.addEventListener("keydown", e => {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const items = [...nav.querySelectorAll<HTMLElement>(".hp-gh, a")].filter(x => x.offsetParent);
      const i = items.indexOf(document.activeElement as HTMLElement);
      if (i < 0) return;
      e.preventDefault();
      items[Math.max(0, Math.min(items.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))].focus();
    });
  }

  private hostBound = false;
  private bindHost() {
    this.host.addEventListener("click", e => {
      const el = e.target as HTMLElement;
      const a = el.closest<HTMLElement>("[data-topic]");
      if (a) {
        e.preventDefault();
        const words = a.closest("#help-found") ? this.q.toLowerCase().split(/\s+/).filter(Boolean) : [];
        if (words.length) { this.q = ""; this.els.search.value = ""; this.els.count.textContent = ""; }
        this.go(a.dataset.topic!, words);
        if (a.closest(".hp-nav") && matchMedia("(max-width: 720px)").matches) this.toggleNav(false);
        return;
      }
      const gh = el.closest<HTMLElement>(".hp-gh");
      if (gh) { const open = gh.getAttribute("aria-expanded") !== "true"; gh.setAttribute("aria-expanded", String(open)); gh.nextElementSibling!.toggleAttribute("hidden", !open); return; }
      const tr = el.closest<HTMLButtonElement>("[data-try]");
      if (tr) { this.tryIt(tr); return; }
      const z = el.closest<HTMLElement>(".hf-zoom");
      if (z) { this.zoomIn(z.querySelector("img")!); return; }
      const p = el.closest<HTMLButtonElement>(".hf-play");
      if (p) { this.play(p.closest(".hf")!, !/\.anim\.webp/.test(p.closest(".hf")!.querySelector("img")!.src), true); return; }
      if (el.closest(".hp-zoomx") || el === this.els.zoom) { this.zoomOut(); return; }
    });
    // Esc closes the picture first, Alt+← goes back; the dialog itself closes on the next Esc
    this.host.addEventListener("keydown", e => {
      if (e.key === "Escape" && !this.els.zoom.hidden) { e.preventDefault(); e.stopPropagation(); this.zoomOut(); }
      else if (e.key === "ArrowLeft" && e.altKey) { e.preventDefault(); this.goBack(); }
    }, true);
  }

  private toggleNav(on: boolean) {
    this.els.navBtn.setAttribute("aria-expanded", String(on));
    this.els.nav.classList.toggle("open", on);
    if (on) this.els.nav.querySelector<HTMLElement>("[aria-current]")?.focus();
  }

  /** Shows a topic and keeps the one before for Back. */
  go(id: string, words: string[] = []) {
    if (!byId.has(id)) return;
    if (id !== this.cur) this.back.push(this.cur);
    this.cur = id;
    this.show(id, true, words);
  }
  private goBack() {
    const id = this.back.pop();
    if (!id) return;
    this.cur = id;
    this.show(id, true);
  }
  get current() { return this.cur; }

  private show(id: string, focus: boolean, words: string[] = []) {
    const t = byId.get(id)!, l = this.ru ? 1 : 0, L = this.L.bind(this);
    const { main, nav, backBtn } = this.els;
    const g = GROUPS.find(x => x.id === t.group)!;
    const i = order.indexOf(t), prev = order[i - 1], next = order[i + 1];
    main.innerHTML = `<article class="hp-page" data-text-menu id="hp-${t.id}" aria-labelledby="hpt-${t.id}">
  <p class="hp-crumb">${g.title[l] !== t.title[l] ? esc(g.title[l]) : L("Help", "Справка")}</p>
  <h2 id="hpt-${t.id}">${t.title[l]}</h2>
  <div class="hp-body">${this.ru ? t.ru : t.en}</div>
  <nav class="hp-pn" aria-label="${L("Previous and next topic", "Предыдущий и следующий раздел")}">
    ${prev ? `<a href="#${prev.id}" data-topic="${prev.id}" class="hp-prev"><span>${L("Previous", "Предыдущий")}</span>${prev.title[l]}</a>` : "<span></span>"}
    ${next ? `<a href="#${next.id}" data-topic="${next.id}" class="hp-next"><span>${L("Next", "Следующий")}</span>${next.title[l]}</a>` : ""}
  </nav>
</article>`;
    const body = main.querySelector<HTMLElement>(".hp-body")!;
    this.toc(body);
    this.figures(body);
    this.tries(body);
    if (t.id === "about") fillCredits(body, this.ru);
    nav.querySelectorAll("[aria-current]").forEach(a => a.removeAttribute("aria-current"));
    const a = nav.querySelector<HTMLElement>(`a[data-topic="${t.id}"]`);
    if (a) {
      a.setAttribute("aria-current", "page");
      const ul = a.closest("ul");
      if (ul?.hidden) { ul.hidden = false; ul.previousElementSibling?.setAttribute("aria-expanded", "true"); }
      a.scrollIntoView({ block: "nearest" });
    }
    backBtn.disabled = !this.back.length;
    main.scrollTop = 0;
    if (words.length) {
      markWords(body, words);
      body.querySelector(".hp-found")?.scrollIntoView({ block: "center" });
    }
    if (focus) main.focus({ preventScroll: true });
  }

  /** "On this page" when a page has three or more headings. */
  private toc(body: HTMLElement) {
    const hs = [...body.querySelectorAll<HTMLElement>("h3")];
    if (hs.length < 3) return;
    hs.forEach((h, i) => (h.id = `hps-${i}`));
    const box = document.createElement("nav");
    box.className = "hp-toc";
    box.setAttribute("aria-label", this.L("On this page", "На этой странице"));
    box.innerHTML = `<p>${this.L("On this page", "На этой странице")}</p><ul>${hs.map(h => `<li><a href="#${h.id}">${h.textContent}</a></li>`).join("")}</ul>`;
    box.addEventListener("click", e => {
      const a = (e.target as HTMLElement).closest("a");
      if (!a) return;
      e.preventDefault();
      body.querySelector<HTMLElement>(a.getAttribute("href")!)?.scrollIntoView({ block: "start", behavior: reduced() ? "auto" : "smooth" });
    });
    body.prepend(box);
  }

  private figures(body: HTMLElement) {
    body.querySelectorAll<HTMLElement>(".hf[data-fig]").forEach(f => {
      const name = f.dataset.fig!, m = media[name];
      if (!m) { f.remove(); return; }
      const cap = f.querySelector("figcaption")?.textContent ?? "";
      const [w, h, anim] = m;
      const box = document.createElement("div");
      box.className = "hf-media";
      // Never taller than about half the window, so the text starts on the first screen.
      box.style.maxWidth = `min(${w}px, calc(min(52vh, 460px) * ${(w / h).toFixed(4)}))`;
      box.innerHTML = `<button type="button" class="hf-zoom" title="${this.L("Enlarge", "Увеличить")}"><img src="help/${name}.webp" width="${w}" height="${h}" loading="lazy" decoding="async" alt="${esc(cap)}"></button>`
        + (anim ? `<button type="button" class="hf-play"><span aria-hidden="true">▶</span> ${this.L("Play", "Показать")}</button>` : "");
      f.prepend(box);
      box.querySelector("img")!.addEventListener("error", () => {
        box.innerHTML = `<p class="hf-miss">${this.L("The picture didn't load. Check the network connection and open the page again.", "Картинка не загрузилась. Проверьте подключение к сети и откройте страницу снова.")}</p>`;
      });
      if (anim) { f.dataset.anim = "1"; this.shown.observe(f); }
    });
  }

  /** Moving pictures play while they are in sight, unless the reader paused one or asked for less motion. */
  private autoplay(f: HTMLElement, on: boolean) {
    if (!f.isConnected) { this.shown.unobserve(f); return; }
    if (on && (reduced() || f.dataset.paused)) return;
    this.play(f, on, false);
  }
  private play(f: HTMLElement, on: boolean, byHand: boolean) {
    const img = f.querySelector<HTMLImageElement>(".hf-zoom img")!, b = f.querySelector<HTMLButtonElement>(".hf-play")!;
    const name = f.dataset.fig!;
    if (byHand) { if (on) delete f.dataset.paused; else f.dataset.paused = "1"; }
    img.src = `help/${name}${on ? ".anim" : ""}.webp`;
    b.innerHTML = on ? `<span aria-hidden="true">❚❚</span> ${this.L("Pause", "Пауза")}` : `<span aria-hidden="true">▶</span> ${this.L("Play", "Показать")}`;
  }

  private zoomIn(img: HTMLImageElement) {
    const z = this.els.zoom, big = z.querySelector("img")!;
    big.src = img.src;
    big.alt = img.alt;
    z.hidden = false;
    z.dataset.from = img.closest(".hf")?.getAttribute("data-fig") ?? "";
    z.querySelector<HTMLElement>(".hp-zoomx")!.focus();
  }
  private zoomOut() {
    const z = this.els.zoom;
    z.hidden = true;
    this.els.main.querySelector<HTMLElement>(`.hf[data-fig="${z.dataset.from}"] .hf-zoom`)?.focus();
  }

  private tries(body: HTMLElement) {
    body.querySelectorAll<HTMLButtonElement>("[data-try]").forEach(b => {
      const why = this.h.why(b.dataset.try!);
      if (why) { b.setAttribute("aria-disabled", "true"); b.title = why; b.setAttribute("aria-description", why); }
    });
  }
  private tryIt(b: HTMLButtonElement) {
    const why = this.h.why(b.dataset.try!) ?? this.h.run(b.dataset.try!);
    if (!why) return;
    let n = b.nextElementSibling as HTMLElement | null;
    if (!n?.classList.contains("hp-why")) { n = document.createElement("span"); n.className = "hp-why"; n.setAttribute("role", "status"); b.after(n); }
    n.textContent = why;
  }

  private showSearch() {
    const { main, count } = this.els, L = this.L.bind(this);
    const hits = search(this.q, this.h.lang());
    main.innerHTML = `<section class="hp-page" id="help-found" aria-label="${L("Search results", "Результаты поиска")}">
<h2>${L("Search results", "Результаты поиска")}</h2>
${hits.length ? `<ul class="hp-hits">${hits.slice(0, 40).map(x => `<li><a href="#${x.t.id}" data-topic="${x.t.id}" data-go="${x.t.id}"><b>${x.t.title[this.ru ? 1 : 0]}</b><span class="hp-where">${GROUPS.find(g => g.id === x.t.group)!.title[this.ru ? 1 : 0]}</span><span class="hp-snip">${x.snip}</span></a></li>`).join("")}</ul>`
    : `<p class="hp-none">${L("Nothing found. Try another word, or fewer words.", "Ничего не найдено. Попробуйте другое слово или меньше слов.")}</p>`}
</section>`;
    count.textContent = this.ru ? `Найдено разделов: ${hits.length}` : `${hits.length} ${hits.length === 1 ? "topic" : "topics"} found`;
    main.scrollTop = 0;
  }
}
