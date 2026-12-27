// Looking at a vault's ordinary files (FR-PDM-004): PDFs, pictures and texts are shown in a window of the vault; for the
// other ones MöbiusCAD cannot open, the window says so and offers the download. Everything else goes to the app.
import { t } from "../i18n";
import { loadPdfjs } from "../pdfjs";
import { extOf, IMAGES, type ViewKind } from "./fileKinds";

const TEXT_MAX = 1024 ** 2, ZOOMS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];

export const VIEW_HTML = () => `<div class="fv">
  <div class="fv-bar" role="toolbar" aria-label="${t("View")}" hidden>
    <span class="fv-page" aria-live="polite"></span>
    <button type="button" class="btn small" data-fv="out" aria-label="${t("Zoom out")}" title="${t("Zoom out")}">−</button>
    <span class="fv-zoom" aria-live="polite"></span>
    <button type="button" class="btn small" data-fv="in" aria-label="${t("Zoom in")}" title="${t("Zoom in")}">+</button>
    <button type="button" class="btn small" data-fv="fit">${t("Fit to window")}</button>
  </div>
  <div class="fv-body" tabindex="0" role="region" aria-label="${t("Contents of the file")}" autofocus><p class="fv-note" role="status">${t("Reading the file…")}</p></div>
</div>`;

/** Fills the window made from `VIEW_HTML`; the answer frees what it holds. */
export async function showFile(root: HTMLElement, path: string, kind: ViewKind, data: Uint8Array): Promise<() => void> {
  const bar = root.querySelector<HTMLElement>(".fv-bar")!, body = root.querySelector<HTMLElement>(".fv-body")!;
  const note = (text: string) => { body.innerHTML = ""; const p = document.createElement("p"); p.className = "fv-note"; p.setAttribute("role", "status"); p.textContent = text; body.append(p); };
  if (kind === "none") { note(t("MöbiusCAD cannot show .{ext} files. Download the file to open it in its own program.", { ext: extOf(path) })); return () => {}; }
  if (kind === "text") {
    const pre = document.createElement("pre");
    pre.setAttribute("translate", "no");
    pre.textContent = new TextDecoder().decode(data.subarray(0, TEXT_MAX));
    body.replaceChildren(pre);
    if (data.length > TEXT_MAX) { const p = document.createElement("p"); p.className = "fv-note"; p.textContent = t("Only the first part of this long file is shown. Download it to read the rest."); body.append(p); }
    return () => {};
  }
  // pictures and pages: `fit` = the zoom at which one fits the window, 1 = its own size
  let zoom = 1, fitted = true, fit = () => 1, draw = () => {};
  const label = root.querySelector<HTMLElement>(".fv-zoom")!;
  const set = (z: number, f = false) => {
    const h = body.scrollHeight || 1, w = body.scrollWidth || 1, mid = [(body.scrollLeft + body.clientWidth / 2) / w, (body.scrollTop + body.clientHeight / 2) / h];
    zoom = Math.min(4, Math.max(0.05, z)); fitted = f;
    label.textContent = `${Math.round(zoom * 100)} %`;
    draw();
    body.scrollLeft = mid[0] * body.scrollWidth - body.clientWidth / 2;
    body.scrollTop = h > body.clientHeight + 1 ? mid[1] * body.scrollHeight - body.clientHeight / 2 : 0;
  };
  const step = (d: number) => set((d > 0 ? ZOOMS.find(z => z > zoom + 0.01) : [...ZOOMS].reverse().find(z => z < zoom - 0.01)) ?? zoom);
  bar.addEventListener("click", e => {
    const k = (e.target as HTMLElement).closest<HTMLElement>("[data-fv]")?.dataset.fv;
    if (k === "fit") set(fit(), true); else if (k) step(k === "in" ? 1 : -1);
  });
  root.addEventListener("keydown", e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "+" || e.key === "=") step(1); else if (e.key === "-") step(-1); else if (e.key === "0") set(fit(), true); else return;
    e.preventDefault();
  });
  body.addEventListener("wheel", e => { if (!e.ctrlKey) return; e.preventDefault(); set(zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)); }, { passive: false });
  const resized = new ResizeObserver(() => { if (fitted) set(fit(), true); });

  if (kind === "image") {
    const url = URL.createObjectURL(new Blob([data as BlobPart], { type: IMAGES[extOf(path)] })), img = new Image();
    img.src = url;
    try { await img.decode(); } catch { URL.revokeObjectURL(url); note(t("This picture could not be read. It may be damaged.")); return () => {}; }
    img.alt = path.split("/").pop()!;
    // An SVG without a size of its own counts as 0 in some browsers
    const w = img.naturalWidth || 800, h = img.naturalHeight || 600;
    body.replaceChildren(img);
    draw = () => { img.style.width = `${w * zoom}px`; img.style.height = `${h * zoom}px`; };
    fit = () => Math.min(1, (body.clientWidth - 24) / w, (body.clientHeight - 24) / h);
    root.querySelector(".fv-page")!.textContent = `${w} × ${h}`;
    bar.hidden = false;
    set(fit(), true);
    resized.observe(body);
    return () => { resized.disconnect(); URL.revokeObjectURL(url); };
  }

  const pdfjs = await loadPdfjs(), task = pdfjs.getDocument({ data: data.slice() });
  let doc: Awaited<typeof task.promise>;
  try { doc = await task.promise; } catch (e) {
    note((e as Error).name === "PasswordException" ? t("This PDF is protected with a password. Download it to open it in another program.") : t("This PDF could not be read. It may be damaged."));
    return () => void task.destroy();
  }
  const first = (await doc.getPage(1)).getViewport({ scale: 1 });
  // 96 px to the inch: 100 % is the paper's own size on screen
  const PX = 96 / 72, pages = Array.from({ length: doc.numPages }, (_x, i) => {
    const el = document.createElement("div");
    el.className = "fv-sheet"; el.setAttribute("role", "img"); el.setAttribute("aria-label", t("Page {n} of {all}", { n: i + 1, all: doc.numPages }));
    return { el, w: first.width * PX, h: first.height * PX, at: 0, run: null as { cancel(): void } | null };
  });
  body.replaceChildren(...pages.map(p => p.el));
  let gone = false;
  const paint = async (i: number) => {
    const p = pages[i], z = zoom;
    if (gone || p.at === z) return;
    p.at = z; p.run?.cancel();
    const page = await doc.getPage(i + 1), own = page.getViewport({ scale: PX });
    if (p.w !== own.width || p.h !== own.height) { p.w = own.width; p.h = own.height; p.el.style.width = `${p.w * z}px`; p.el.style.height = `${p.h * z}px`; }
    if (gone || p.at !== z) return;
    const vp = page.getViewport({ scale: Math.min(PX * z * Math.min(devicePixelRatio || 1, 2), 5000 / Math.max(own.width, own.height) * PX) });
    const c = document.createElement("canvas"); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
    const run = page.render({ canvasContext: c.getContext("2d")!, canvas: c, viewport: vp }); p.run = run;
    try { await run.promise; if (!gone && p.at === z) p.el.replaceChildren(c); } catch { /* a newer zoom took over */ }
  };
  // Only the pages in sight are drawn; the ones far away give their picture back.
  const near = new Set<number>(), eye = new IntersectionObserver(es => {
    for (const e of es) { const i = pages.findIndex(p => p.el === e.target); if (e.isIntersecting) { near.add(i); void paint(i); } else { near.delete(i); pages[i].run?.cancel(); pages[i].at = 0; pages[i].el.replaceChildren(); } }
  }, { root: body, rootMargin: "600px" });
  for (const p of pages) eye.observe(p.el);
  const which = () => {
    const y = body.scrollTop + body.clientHeight / 3, i = pages.findIndex(p => p.el.offsetTop - body.offsetTop + p.el.offsetHeight > y);
    const s = t("Page {n} of {all}", { n: (i < 0 ? pages.length : i + 1), all: pages.length }), at = root.querySelector(".fv-page")!;
    if (at.textContent !== s) at.textContent = s;
  };
  body.addEventListener("scroll", which, { passive: true });
  draw = () => { for (const p of pages) { p.el.style.width = `${p.w * zoom}px`; p.el.style.height = `${p.h * zoom}px`; } for (const i of near) void paint(i); which(); };
  fit = () => Math.min(2, (body.clientWidth - 24) / pages[0].w);
  bar.hidden = false;
  set(fit(), true);
  body.scrollTop = 0;
  resized.observe(body);
  return () => { gone = true; resized.disconnect(); eye.disconnect(); void task.destroy(); };
}
