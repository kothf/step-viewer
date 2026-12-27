// The cloud vault on screen: connecting (a code, the Cloudflare sign-in page in the browser, Allow), the list of cloud
// vaults with the room they take, and the line that says how the open cloud vault is doing.
import { icon } from "../icons";
import { isDesktop, tApp } from "../desktop";
import { t } from "../i18n";
import { confirmModal, toast, untoast } from "../ui";
import { cloud, cloudSize, cloudUrl, CloudError, deviceName, type CloudDevice } from "./cloud";
import { VaultError } from "./vault";

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const errText = (e: unknown) => (e instanceof VaultError ? t(e.key, e.params) : t("Vault error: {err}", { err: (e as Error).message }));
const day = (ms: number) => new Date(ms).toLocaleDateString(undefined, { dateStyle: "medium" });

/** The vault panel's side of it. */
export interface CloudHost {
  dialog(title: string, html: string, buttons: [string, string][]): { el: HTMLDialogElement; done: Promise<string> };
  openCloud(name: string): Promise<void>;
  newCloudVault(): Promise<void>;
  /** The open cloud vault's name, or null. */
  openCloudName(): string | null;
  closeVault(): Promise<void>;
}

// ---------- connecting ----------

const POLL_MS = 2000;

/** Connects this device to the user's cloud vault; false when cancelled. */
export async function connectDlg(host: CloudHost): Promise<boolean> {
  const c = cloud();
  const d = host.dialog(t("Connect a cloud vault"), "", [[t("Cancel"), "cancel"], [t("Connect"), "ok"]]);
  const body = d.el.querySelector<HTMLElement>(".v-body")!, ok = d.el.querySelector<HTMLButtonElement>('button[value="ok"]')!;
  d.el.classList.add("cl-dlg");
  // `at` = the server being signed in to (Get a new code asks the same one again).
  let open = true, run = 0, yes = false, at = c.url;
  void d.done.then(() => { open = false; });

  const askAddress = (typed: string, err = "") => {
    run++;
    ok.hidden = false;
    body.innerHTML = `<p class="muted">${esc(t("A cloud vault is kept on your own server. You sign in with Cloudflare, in the browser."))}</p>
      <label class="v-lbl" for="cl-url">${esc(t("Server address"))}</label><input id="cl-url" class="cl-url" value="${esc(typed)}" placeholder="example.com" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="200" aria-describedby="cl-url-err" translate="no"${err ? ' aria-invalid="true"' : ""} />
      <p class="field-err" id="cl-url-err" role="alert"${err ? "" : " hidden"}>${esc(err)}</p>`;
    body.querySelector<HTMLInputElement>("#cl-url")!.focus();
  };
  const connect = async () => {
    const typed = body.querySelector<HTMLInputElement>("#cl-url")!.value, url = cloudUrl(typed);
    if (!url) { askAddress(typed, typed.trim() ? t("That is not a web address: type it like example.com") : t("Type the address of your server")); return; }
    ok.classList.add("busy"); ok.disabled = true;
    const there = await c.hello(url);
    ok.classList.remove("busy"); ok.disabled = false;
    if (!open) return;
    if (!there) { askAddress(typed, t("No cloud vault answers at {url}. Check the address and your connection.", { url })); return; }
    await signIn(url);
  };
  /** The code, the link to the sign-in page, and the wait for Allow. */
  const signIn = async (url: string) => {
    const me = ++run, on = () => open && me === run;
    at = url;
    ok.hidden = true;
    body.innerHTML = `<p class="cl-wait" role="status">${esc(t("Getting a code…"))}</p>`;
    let s: Awaited<ReturnType<typeof c.signIn>>;
    const failed = (msg: string, label: string) => {
      if (!on()) return;
      body.innerHTML = `<p class="v-err" role="alert">${esc(msg)}</p><div class="row"><button type="button" class="btn small primary" data-cl="again">${esc(label)}</button><button type="button" class="btn small" data-cl="address">${esc(t("Change the address"))}</button></div>`;
      body.querySelector<HTMLElement>("[data-cl=again]")!.focus();
    };
    try { s = await c.signIn(url, deviceName(navigator.userAgent, isDesktop())); } catch (e) { failed(errText(e), t("Try again")); return; }
    if (!on()) return;
    body.innerHTML = `<ol class="cl-steps"><li>${esc(t("Open the sign-in page and sign in with Cloudflare."))}<br /><a class="btn primary cl-open" href="${esc(s.page)}" target="_blank" rel="noopener">${esc(t("Open sign-in page"))}</a></li>
      <li>${esc(t("Check that it shows this code, then allow this device."))}<p class="cl-code" translate="no" aria-label="${esc(t("Code {code}", { code: s.code.split("").join(" ") }))}">${esc(s.code)}</p></li></ol>
      <p class="cl-wait" role="status">${esc(t("Waiting for you to allow this device…"))}</p>
      <p class="muted cl-at">${esc(t("Server"))}: <span translate="no">${esc(new URL(url).host)}</span> <button type="button" class="v-link" data-cl="address">${esc(t("Change the address"))}</button></p>`;
    body.querySelector<HTMLElement>(".cl-open")!.focus();
    const end = Date.now() + s.seconds * 1000;
    let wake = () => {};
    const back = () => wake();
    window.addEventListener("focus", back);
    try {
      while (on() && Date.now() < end) {
        await new Promise<void>(r => { const h = setTimeout(r, POLL_MS); wake = () => { clearTimeout(h); r(); }; });
        if (!on()) return;
        try { if (await c.signedIn(url, s.secret)) { yes = true; d.el.close("done"); return; } }
        catch (e) {
          const k = e instanceof CloudError ? e.kind : "";
          if (k === "denied") { failed(t("The sign-in was cancelled in the browser."), t("Try again")); return; }
          if (k === "old") break;
          // no connection for a moment: keep asking until the code ends
        }
      }
    } finally { window.removeEventListener("focus", back); }
    failed(t("The code ran out."), t("Get a new code"));
  };
  d.el.querySelector("form")!.addEventListener("submit", e => {
    const by = (e as SubmitEvent).submitter as HTMLButtonElement | null;
    if (by?.value === "cancel") return;
    e.preventDefault();
    if (!ok.hidden && !ok.disabled) void connect();
  });
  // Enter in the address field means Connect (the form's first button is Cancel).
  body.addEventListener("keydown", e => { if (e.key === "Enter" && (e.target as HTMLElement).id === "cl-url") { e.preventDefault(); if (!ok.disabled) void connect(); } });
  body.addEventListener("click", e => {
    const a = (e.target as HTMLElement).closest<HTMLElement>("[data-cl]")?.dataset.cl;
    if (a === "address") askAddress(at.replace(/^https:\/\//, "").replace(/\/vault$/, ""));
    else if (a === "again") void signIn(at);
  });
  if (at) void signIn(at); else askAddress("");
  await d.done;
  if (yes) { untoast([t("You are signed out of the cloud vault. Sign in again to go on.")]); toast(t("Signed in as {name}", { name: c.me?.name ?? "" }), "success"); }
  return yes;
}

// ---------- the list of cloud vaults ----------

/** "1.2 GB of 5 GB used" with its bar. */
export function roomHtml(): string {
  const me = cloud().me;
  if (!me) return "";
  const share = Math.min(1, me.used / me.limit), text = t("{used} of {limit} used", { used: cloudSize(me.used), limit: cloudSize(me.limit) });
  return `<span class="cl-room${share >= 0.9 ? " low" : ""}" data-v="room">${esc(text)}<span class="cl-bar" aria-hidden="true"><i style="width:${(share * 100).toFixed(1)}%"></i></span></span>`;
}

export async function cloudDlg(host: CloudHost): Promise<void> {
  const c = cloud();
  if (c.state === "none" || c.state === "signedout") { if (!await connectDlg(host)) return; }
  const d = host.dialog(t("Manage cloud vaults"), "", [[t("Close"), "cancel"]]), body = d.el.querySelector<HTMLElement>(".v-body")!;
  d.el.classList.add("cl-dlg");
  let err = "", devices: CloudDevice[] | null = null, devOpen = false, loading = true;
  const draw = (focus = "") => {
    const me = c.me, had = focus || (document.activeElement as HTMLElement | null)?.dataset?.cl || "";
    const row = (x: { name: string; bytes: number }, note: string, acts: string) => `<li><span class="cl-n"><b translate="no">${esc(x.name)}</b><span class="muted">${esc(cloudSize(x.bytes))} · ${esc(note)}</span></span>${acts}</li>`;
    const openName = host.openCloudName();
    body.setAttribute("aria-busy", String(loading));
    body.innerHTML = `${err ? `<p class="v-err" role="alert">${esc(err)} <button type="button" class="btn small" data-cl="reload">${esc(t("Try again"))}</button></p>` : ""}
      ${!me ? (loading ? `<p class="muted" role="status">${esc(t("Loading…"))}</p>` : "") : `
      <p class="cl-who"><span translate="no">${esc(me.name)} · ${esc(me.email)}</span> <span class="muted" translate="no">${esc(c.host)}</span></p>
      <p>${roomHtml()}</p>
      ${me.vaults.length ? `<ul class="cl-list">${me.vaults.map(v => row(v, v.changed ? t("changed {date}", { date: day(v.changed) }) : t("empty"), `<button type="button" class="btn small" data-cl="open:${esc(v.name)}"${v.name === openName ? " disabled" : ""}>${esc(v.name === openName ? t("Open now") : t("Open"))}<span class="sr-only"> ${esc(v.name)}</span></button><button type="button" class="btn small ghost" data-cl="del:${esc(v.name)}">${esc(t("Delete"))}<span class="sr-only"> ${esc(v.name)}</span></button>`)).join("")}</ul>` : `<p class="muted">${esc(t("No vaults here yet."))}</p>`}
      <div class="row"><button type="button" class="btn small primary" data-cl="new">${esc(t("New cloud vault…"))}</button></div>
      ${me.deleted.length ? `<h4>${esc(t("Deleted"))}</h4><ul class="cl-list cl-gone">${me.deleted.map(v => row(v, t("kept until {date}", { date: day(v.until) }), `<button type="button" class="btn small" data-cl="back:${v.id}">${esc(t("Put back"))}<span class="sr-only"> ${esc(v.name)}</span></button><button type="button" class="btn small ghost" data-cl="kill:${v.id}">${esc(t("Delete for good…"))}<span class="sr-only"> ${esc(v.name)}</span></button>`)).join("")}</ul>` : ""}
      <details class="cl-dev"${devOpen ? " open" : ""}><summary>${esc(t("Signed-in devices"))}</summary>${!devices ? `<p class="muted">${esc(t("Loading…"))}</p>` : `<ul class="cl-list">${devices.map(x => `<li><span class="cl-n"><b translate="no">${esc(x.device)}</b><span class="muted">${esc(x.here ? t("this one") : t("last used {date}", { date: day(x.seen) }))}</span></span><button type="button" class="btn small" data-cl="${x.here ? "out" : `dev:${x.id}`}">${esc(t("Sign out"))}<span class="sr-only"> ${esc(x.device)}</span></button></li>`).join("")}</ul>`}</details>
      <div class="row cl-foot"><button type="button" class="btn small" data-cl="out">${esc(tApp("Sign out in this browser", "Sign out on this computer"))}</button></div>`}`;
    body.querySelector("details")?.addEventListener("toggle", e => { devOpen = (e.target as HTMLDetailsElement).open; if (devOpen && !devices) void c.devices().then(x => { devices = x; draw(); }).catch(x => { err = errText(x); draw(); }); });
    if (had) (body.querySelector<HTMLElement>(`[data-cl="${CSS.escape(had)}"]`) ?? body.querySelector<HTMLElement>("[data-cl]"))?.focus();
  };
  const work = async (fn: () => Promise<unknown>, focus = "") => { err = ""; body.setAttribute("aria-busy", "true"); try { await fn(); } catch (e) { err = errText(e); } loading = false; if (d.el.open) draw(focus); };
  draw();
  void work(() => c.refresh());
  let next: (() => Promise<unknown>) | null = null;
  const leave = (fn: () => Promise<unknown>) => { next = fn; d.el.close("next"); };
  body.addEventListener("click", e => {
    const a = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-cl]")?.dataset.cl;
    if (!a || body.getAttribute("aria-busy") === "true" && a !== "reload") return;
    const i = a.indexOf(":"), what = i < 0 ? a : a.slice(0, i), arg = i < 0 ? "" : a.slice(i + 1);
    if (what === "reload") void work(() => c.refresh());
    else if (what === "open") leave(() => host.openCloud(arg));
    else if (what === "new") leave(() => host.newCloudVault());
    else if (what === "del") void (async () => {
      if (host.openCloudName() === arg) { leave(async () => { await host.closeVault(); if (!host.openCloudName()) { await c.remove(arg); toast(t("{name} is deleted. It can be put back for 30 days.", { name: arg }), "success"); } await cloudDlg(host); }); return; }
      let id = "";
      await work(async () => { id = await c.remove(arg); });
      if (id) body.querySelector<HTMLElement>(`[data-cl="back:${id}"]`)?.focus();
    })();
    else if (what === "back") void work(() => c.restore(arg), `open:${c.me?.deleted.find(x => x.id === arg)?.name ?? ""}`);
    else if (what === "kill") void (async () => {
      const x = c.me?.deleted.find(y => y.id === arg);
      if (x && await confirmModal(t("{name} and all versions of its files are deleted from the server. This cannot be undone.", { name: x.name }), t("Delete for good"), t("Delete {name} for good?", { name: x.name }))) await work(() => c.destroy(arg), "new");
    })();
    else if (what === "dev") void work(async () => { await c.dropDevice(arg); devices = await c.devices(); }, "out");
    else if (what === "out") leave(async () => { if (host.openCloudName()) { await host.closeVault(); if (host.openCloudName()) return; } await c.signOut(); toast(t("Signed out of the cloud vault"), "success"); });
  });
  await d.done;
  if (next) try { await (next as () => Promise<unknown>)(); } catch (e) { toast(errText(e), true); }
}

// ---------- the line in the panel and the explorer ----------

/** How the open cloud vault is doing: sending or getting a file, no connection, signed out, room left. */
export function cloudLine(): string {
  const c = cloud(), x = c.transfer, me = c.me;
  const say = (cls: string, text: string, btn = "") => `<span class="cl-line ${cls}">${icon("cloudVault", 16)}<span class="cl-t">${text}</span>${btn}</span>`;
  const act = (a: string, label: string) => `<button type="button" class="btn small" data-cl="${a}">${esc(label)}</button>`;
  if (c.state === "signedout") return say("bad", esc(t("You are signed out. The files shown may be out of date.")), act("signin", t("Sign in")));
  if (c.state === "offline") return say("bad", esc(t("No connection to the cloud. The files shown may be out of date.")), act("retry", t("Try again")));
  if (x) { const p = Math.floor(x.done / x.total * 100), name = x.name || t("a stored version"); return say("", esc(x.up ? t("Sending {name}: {p} %", { name, p }) : t("Getting {name}: {p} %", { name, p }))); }
  if (!me) return "";
  const low = c.full || me.used / me.limit >= 0.9;
  return say(low ? "low" : "", roomHtml(), low ? act("room", t("Make room…")) : "");
}

/** Keeps a line up to date without drawing the panel again. */
export function bindCloudLine(el: HTMLElement, on: (what: "signin" | "retry" | "room") => void) {
  let was = "";
  const draw = () => {
    if (!el.isConnected) { cloud().listeners.delete(draw); return; }
    const h = cloudLine();
    if (h === was) return;
    was = h;
    const a = (document.activeElement as HTMLElement | null), f = a && el.contains(a) ? a.dataset.cl : "";
    el.innerHTML = h;
    if (f) (el.querySelector<HTMLElement>(`[data-cl="${f}"]`) ?? el).focus?.();
  };
  el.addEventListener("click", e => { const a = (e.target as HTMLElement).closest<HTMLElement>("[data-cl]")?.dataset.cl; if (a) on(a as "signin" | "retry" | "room"); });
  cloud().listeners.add(draw);
  draw();
}
