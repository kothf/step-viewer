// About MöbiusCAD: version, author, links and the open-source libraries it is built with.
import { ext } from "./h";

type Lang = "en" | "ru";
// ---------- About / Credits ----------
// The open-source list comes from credits.json, which the build writes from the packages that
// actually end up in the bundle (scripts/credits-plugin.mjs), so it can't go out of date.

type Credit = { name: string; version: string; license: string; author: string; url: string; note?: string };
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const REPO = "https://github.com/kothf/step-viewer";
// the libraries MöbiusCAD is built on, named up front; the full list is below them
const MAIN = ["three", "occt-import-js", "opencascade.js", "Open CASCADE Technology", "parasolid-kit (parasolid-core)", "three-mesh-bvh", "jspdf", "fflate"];
const SHOWN: Record<string, string> = { three: "three.js", jspdf: "jsPDF" };
const MAIN_WHAT: Record<string, [string, string]> = {
  "three": ["3D rendering", "3D-графика"],
  "occt-import-js": ["STEP / IGES / BREP import (WebAssembly)", "импорт STEP / IGES / BREP (WebAssembly)"],
  "opencascade.js": ["exact geometry and STEP export (full OpenCASCADE, WebAssembly)", "точная геометрия и экспорт в STEP (полное ядро OpenCASCADE, WebAssembly)"],
  "Open CASCADE Technology": ["CAD geometry kernel inside occt-import-js and opencascade.js", "геометрическое ядро САПР внутри occt-import-js и opencascade.js"],
  "three-mesh-bvh": ["fast picking and snapping", "быстрый выбор и привязки"],
  "parasolid-kit (parasolid-core)": ["reading the X_T geometry inside SLDPRT/SLDASM files (WebAssembly)", "чтение геометрии X_T внутри файлов SLDPRT/SLDASM (WebAssembly)"],
  "jspdf": ["PDF reports", "PDF-отчёты"],
  "fflate": ["reading .zip PCB sets", "чтение .zip с платами"],
};

// The header's logo carries the build's version mark (?v=…), so About shows the same, fresh file.
const logoSrc = () => (typeof document !== "undefined" && document.querySelector(".brand-logo")?.getAttribute("src")) || "icons/logo-mark.png";

export function aboutHtml(l: Lang) {
  const ru = l === "ru";
  const blog = ru ? "https://aerocat.tech/ru/posts/mobiuscad/" : "https://aerocat.tech/posts/mobiuscad/";
  return `
<div class="about-head">
  <img src="${logoSrc()}" width="56" height="56" alt="" />
  <div><div class="about-name" translate="no">MöbiusCAD <span>v${__APP_VERSION__}</span></div>
  <div class="about-by">${ru ? "Автор" : "Made by"} <span translate="no">Andrey Dumchin</span> · ${ext("https://aerocat.tech/", "<span translate=\"no\">aerocat.tech</span>")}</div>
  <div class="about-links">${ext(blog, ru ? "Статья в блоге" : "Blog post")} · ${ext(REPO, ru ? "Исходный код на <span translate=\"no\">GitHub</span>" : "Source on GitHub")} · ${ext(`${REPO}/blob/main/CHANGELOG.md`, ru ? "Что нового" : "What's new")}</div></div>
</div>
${ru
    ? `<p>Модели STEP, IGES, BREP и SLDPRT/SLDASM, сетки STL, OBJ и 3MF и печатные платы Gerber / Excellon в браузере. Файлы не покидают ваш компьютер. После первого открытия приложение запускается и без сети.</p>
<p>Геометрия читается с помощью OpenCASCADE (occt-import-js, WebAssembly). Грани и рёбра восстанавливаются из триангуляции B-rep, поэтому плоскости, цилиндры, окружности и дуги распознаются аналитически; затем полное ядро (opencascade.js) в фоне заменяет объёмы, площади, длины, радиусы и кривизну точными значениями B-rep. Расстояния на поверхностях свободной формы измеряются по сетке. Внутренние единицы: миллиметры; единицы и число знаков меняют только отображение значений.</p>`
    : `<p>STEP, IGES, BREP and SLDPRT/SLDASM models, STL, OBJ and 3MF meshes and Gerber / Excellon PCBs in the browser. Files never leave your computer. After the first visit it also starts offline.</p>
<p>Geometry is read with OpenCASCADE (occt-import-js, WebAssembly). Faces and edges are rebuilt from the B-rep tessellation, so planes, cylinders, circles and arcs are recognised analytically; then the full kernel (opencascade.js) replaces volumes, areas, lengths, radii and curvature with exact B-rep values in the background. Distances on freeform surfaces are measured on the mesh. Internal units are millimetres; units and decimals only change how values are shown.</p>`}
<h3>${ru ? "Создано с помощью" : "Built with"}</h3>
<ul class="credits-main" data-credits-main><li>${ru ? "Загрузка…" : "Loading…"}</li></ul>
<details class="credits-all">
  <summary>${ru ? "Все открытые библиотеки и лицензии" : "All open-source libraries and licences"}&nbsp;<span data-credits-count></span></summary>
  <table class="credits-table" data-credits-table translate="no"></table>
  <p>${ru ? "Полные тексты лицензий" : "Full licence texts"}: ${ext("THIRD-PARTY-LICENSES.txt", "<span translate=\"no\">THIRD-PARTY-LICENSES.txt</span>")}. ${ru
    ? "<span translate=\"no\">OpenCASCADE</span> и <span translate=\"no\">occt-import-js</span> распространяются по <span translate=\"no\">LGPL-2.1</span> в папке <code translate=\"no\">occt/</code>: модули <span translate=\"no\">WebAssembly</span> не изменены, в связующем коде <span translate=\"no\">JavaScript</span> при сборке меняется одно место (<code translate=\"no\">scripts/occt-patch.mjs</code>). Их можно заменить своей сборкой. Программа чтения файлов в настольной версии (<code translate=\"no\">mobiuscad-import</code>) собрана из изменённых <span translate=\"no\">occt-import-js</span> и <span translate=\"no\">OpenCASCADE</span>; исходный код и изменения лежат в репозитории (<code translate=\"no\">native/occt-import/</code>)."
    : "OpenCASCADE and occt-import-js are shipped under the LGPL-2.1 in the <code translate=\"no\">occt/</code> folder: the WebAssembly modules are unmodified, and one place in the JavaScript glue is changed at build time (<code translate=\"no\">scripts/occt-patch.mjs</code>). You can replace them with your own build. The desktop app's file reader (<code translate=\"no\">mobiuscad-import</code>) is built from modified occt-import-js and OpenCASCADE; its source and the changes are in the repository (<code translate=\"no\">native/occt-import/</code>)."}</p>
</details>
<h3>${ru ? "Шрифты и значки" : "Fonts and icons"}</h3>
<p>${ru
    ? "Используются системные шрифты устройства; значки на кнопках — символы Юникода. Логотип MöbiusCAD нарисовал автор."
    : "The interface uses your device's system fonts, and the button icons are Unicode symbols. The MöbiusCAD logo was drawn by the author."}</p>
<h3>${ru ? "Товарные знаки" : "Trademarks"}</h3>
<p>${ru
    ? "Названия других программ, компаний и форматов файлов принадлежат их владельцам и упоминаются только чтобы сказать, какие файлы MöbiusCAD открывает. MöbiusCAD — независимая бесплатная программа, она не связана с этими компаниями и не одобрена ими."
    : "Names of other products, companies and file formats belong to their owners and are used only to say which files MöbiusCAD opens. MöbiusCAD is an independent, free program, not affiliated with or endorsed by those companies."}</p>
<h3>${ru ? "Лицензия и отказ от гарантий" : "Licence and disclaimer"}</h3>
<p>${ru
    ? `MöbiusCAD распространяется по лицензии ${ext(`${REPO}/blob/main/LICENSE`, "<span translate=\"no\">MIT</span>")} «как есть», без каких-либо гарантий. Размеры считаются по триангулированной модели, поэтому критичные размеры проверяйте по исходной модели или чертежу, прежде чем заказывать детали или платы.`
    : `MöbiusCAD is released under the ${ext(`${REPO}/blob/main/LICENSE`, "MIT licence")}, "as is", without warranty of any kind. Measurements are taken from the tessellated model, so check critical dimensions against the original CAD model or drawing before you order parts or boards.`}</p>`;
}

let credits: Promise<Credit[]> | null = null;
const loadCredits = (): Promise<Credit[]> => (credits ??= fetch("credits.json")
  .then(r => (r.ok ? (r.json() as Promise<Credit[]>) : Promise.reject(new Error(String(r.status)))))
  .catch((e: unknown) => { credits = null; throw e; }));

export function fillCredits(host: HTMLElement, ru: boolean) {
  const main = host.querySelector<HTMLElement>("[data-credits-main]");
  const table = host.querySelector<HTMLElement>("[data-credits-table]");
  if (!main || !table) return;
  loadCredits().then(list => {
    const by = new Map(list.map(c => [c.name, c]));
    main.innerHTML = MAIN.filter(n => by.has(n)).map(n => {
      const c = by.get(n)!;
      return `<li><a href="${esc(c.url)}" target="_blank" rel="noopener" translate="no">${esc(SHOWN[n] ?? c.name)}</a> <span translate="no">(${esc(c.license)}, ${esc(c.author)})</span>: ${MAIN_WHAT[n][ru ? 1 : 0]}</li>`;
    }).join("");
    host.querySelector<HTMLElement>("[data-credits-count]")!.textContent = `(${list.length})`;
    table.innerHTML = `<tr><th>${ru ? "Библиотека" : "Library"}</th><th>${ru ? "Версия" : "Version"}</th><th>${ru ? "Лицензия" : "Licence"}</th><th>${ru ? "Авторы" : "Authors"}</th></tr>` +
      list.map(c => `<tr><td><a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.name)}</a></td><td>${esc(c.version)}</td><td>${esc(c.license)}</td><td>${esc(c.author)}</td></tr>`).join("");
  }).catch(() => {
    main.innerHTML = `<li>${ru ? "Список библиотек не загрузился; он есть в файле" : "The library list didn't load; it is in"} <a href="THIRD-PARTY-LICENSES.txt" target="_blank" rel="noopener" translate="no">THIRD-PARTY-LICENSES.txt</a>.</li>`;
  });
}
