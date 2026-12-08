// The Help window's shell. Its pages, pictures and search live in src/help/ and load the first time Help opens,
// so the app's first download carries none of them.
import { lang } from "./i18n";
import { bindModal } from "./ui";
import type { HelpView } from "./help/view";

export interface HelpHost {
  /** Runs a Try it action (see src/help/h.ts tryIt); a string back = why it can't run now. */
  run(action: string): string | void;
  /** Why a Try it action can't run now, or null. */
  why(action: string): string | null;
  /** The topic for what the user is doing now (F1). */
  context(): string;
}

export interface Help {
  /** Opens Help at `topic`, or where it was left. */
  open(topic?: string): void;
  /** Redraws the open window in the interface language. */
  relang(): void;
  /** Debug and tests: the topic on screen. */
  current(): string | null;
}

export function initHelp(dlg: HTMLDialogElement, body: HTMLElement, host: HelpHost): Help {
  const modal = bindModal(dlg);
  let view: HelpView | null = null;
  let loading: Promise<HelpView> | null = null;
  let lastCtx = "";
  const ru = () => lang() === "ru";
  const load = () => (loading ??= import("./help/view").then(m => {
    const v = new m.HelpView(body, { lang, run: a => host.run(a), why: a => host.why(a) });
    view = v;
    return v;
  }).catch((e: unknown) => { loading = null; throw e; }));

  const show = (topic?: string) => {
    if (view) { view.render(topic); focus(); return; }
    body.innerHTML = `<p class="hp-loading" role="status">${ru() ? "Загрузка справки…" : "Loading help…"}</p>`;
    load().then(v => { if (dlg.open) { v.render(topic); focus(); } }).catch(() => {
      body.innerHTML = `<div class="hp-failed" role="alert"><p>${ru() ? "Справка не загрузилась. Проверьте подключение к сети и попробуйте снова." : "Help didn't load. Check the network connection and try again."}</p><button type="button" class="btn" data-a="retry">${ru() ? "Загрузить снова" : "Load again"}</button></div>`;
      body.querySelector<HTMLButtonElement>("[data-a=retry]")!.addEventListener("click", () => show(topic));
      body.querySelector<HTMLButtonElement>("[data-a=retry]")!.focus();
    });
  };
  const focus = () => body.querySelector<HTMLElement>("#help-q")?.focus();
  return {
    open(topic) {
      // No topic: the topic for what is on screen, unless it is the same as last time (then the page left open).
      if (!topic) { const c = host.context(); if (c !== lastCtx) topic = c; lastCtx = c; }
      if (!dlg.open) modal.open();
      show(topic);
    },
    relang() { view?.render(); },
    current: () => (dlg.open && view ? view.current : null),
  };
}
