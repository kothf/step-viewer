// macros: the Macros window, recording, the script API and plugins.
import type { Topic } from "../types";
import { fig, tryIt, also, steps, tip, kbd } from "../h";

const api = (rows: [string, string][]) => `<table class="hp-api">${rows.map(([c, d]) => `<tr><td><code translate="no">${c}</code></td><td>${d}</td></tr>`).join("")}</table>`;

export const TOPICS: Topic[] = [
  {
    id: "macros", group: "macros", title: ["Macros", "Макросы"],
    keys: "macro script javascript record automate repeat макрос скрипт запись автоматизация",
    en: `
<p>A macro is a short JavaScript program that builds or changes a part or an assembly: the same flange in ten sizes, a plate whose holes come from a table, a check that every fillet is big enough. Anything a macro makes is ordinary features you can open, edit and roll back.</p>
${fig("macros-window", "The Macros window: the list on the left, the code with line numbers, and what the run wrote below")}
${tryIt("file:macros", "Open Macros")}
<h3>Write and run a macro</h3>
${steps(["Open <b>File ▸ Macros…</b>.", "Click <b>New</b> for an empty macro, or <b>Example</b> to start from a working one.", "Write the code. Top-level <code translate=\"no\">await</code> is allowed. Type a dot after <code translate=\"no\">part</code> or <code translate=\"no\">mc</code> (or press "+kbd("Ctrl Space")+") to see what can follow; the line under the code shows what the command takes.", "Click <b>Run</b> (or press "+kbd("Ctrl Enter")+"). What the macro writes with <code translate=\"no\">log()</code> and the value it returns appear under the code."])}
<ul class="hp-pts">
<li><b>One undo step.</b> A run changes the document only when it ends without an error, as one step named "Macro: name". Press <b>Undo</b> in the window or "+kbd("Ctrl Z")+" in the model to take it back.</li>
<li><b>Errors</b> name the line: click the line number in the message to jump to it. An error, <b>Stop</b> ("+kbd("Esc")+") or the time limit (60 s) changes nothing.</li>
<li><b>Safe by default.</b> A macro runs on its own, with no access to the network, your files or the page. It reaches the model only through <code translate="no">mc</code>.</li>
<li><b>Import</b> and <b>Export</b> keep macros as .js files to share.</li>
</ul>
<h3>Record a macro</h3>
<ul class="hp-pts">
<li><b>Record…</b> in the Macros window starts recording; the status bar shows it. Work in the part as usual.</li>
<li><b>Stop</b> in the status bar writes what changed as a new macro: new features, edited values, deleted features, variables.<ul class="hp-sub">
<li>Recording compares the part before and after, so it works for parts only, and every command you used is in it.</li>
</ul></li>
</ul>
<h3>Buttons for your macros</h3>
<ul class="hp-pts">
<li><b>Pin to the bar</b> puts a macro on the part's quick bar. A click runs it; a message says what it did and offers <b>Show</b> when it fails.</li>
<li>To share several macros as commands with their own icons and values, export them as a ${"<a href=\"#plugins\" data-topic=\"plugins\">plugin</a>"}.</li>
</ul>
${tip("Faces are named by the feature that made them, not by a number: <code translate=\"no\">plate.face(\"top\")</code> keeps working when sizes change.")}
${also("See also", [["macro-api", "Macro reference"], ["plugins", "Plugins"], ["equations", "Equations and variables"]])}
`,
    ru: `
<p>Макрос — это короткая программа на JavaScript, которая строит или меняет деталь или сборку: один фланец в десяти размерах, пластину с отверстиями по таблице, проверку, что все скругления достаточно велики. Всё, что делает макрос, — обычные элементы, которые можно открыть, изменить и откатить.</p>
${fig("macros-window", "Окно «Макросы»: список слева, код с номерами строк и вывод запуска внизу")}
${tryIt("file:macros", "Открыть макросы")}
<h3>Написать и запустить макрос</h3>
${steps(["Откройте <b>Файл ▸ Макросы…</b>.", "Нажмите <b>Новый</b> для пустого макроса или <b>Пример</b>, чтобы начать с работающего.", "Напишите код. <code translate=\"no\">await</code> на верхнем уровне разрешён. Поставьте точку после <code translate=\"no\">part</code> или <code translate=\"no\">mc</code> (или нажмите "+kbd("Ctrl Space")+"), чтобы увидеть, что может идти дальше; строка под кодом показывает, что принимает команда.", "Нажмите <b>Запустить</b> (или "+kbd("Ctrl Enter")+"). То, что макрос пишет через <code translate=\"no\">log()</code>, и возвращаемое значение появляются под кодом."])}
<ul class="hp-pts">
<li><b>Один шаг отмены.</b> Запуск меняет документ, только если закончился без ошибки, одним шагом «Макрос: имя». <b>Отменить</b> в окне или "+kbd("Ctrl Z")+" в модели возвращает всё назад.</li>
<li><b>Ошибки</b> называют строку: щёлкните номер строки в сообщении, чтобы перейти к ней. Ошибка, <b>Стоп</b> ("+kbd("Esc")+") или предел времени (60 с) ничего не меняют.</li>
<li><b>Безопасно.</b> Макрос работает отдельно, без доступа к сети, вашим файлам и странице. До модели он добирается только через <code translate="no">mc</code>.</li>
<li><b>Импорт</b> и <b>Экспорт</b> сохраняют макросы файлами .js, чтобы ими делиться.</li>
</ul>
<h3>Записать макрос</h3>
<ul class="hp-pts">
<li><b>Запись…</b> в окне «Макросы» начинает запись; её видно в строке состояния. Работайте с деталью как обычно.</li>
<li><b>Стоп</b> в строке состояния записывает изменения новым макросом: новые элементы, изменённые значения, удалённые элементы, переменные.<ul class="hp-sub">
<li>Запись сравнивает деталь до и после, поэтому работает только для деталей и включает любые использованные команды.</li>
</ul></li>
</ul>
<h3>Кнопки для своих макросов</h3>
<ul class="hp-pts">
<li><b>Закрепить на панели</b> ставит макрос на быструю панель детали. Щелчок запускает его; сообщение говорит, что сделано, и предлагает <b>Показать</b> при ошибке.</li>
<li>Чтобы поделиться несколькими макросами как командами со своими значками и значениями, экспортируйте их как ${"<a href=\"#plugins\" data-topic=\"plugins\">плагин</a>"}.</li>
</ul>
${tip("Грани называются по элементу, который их создал, а не по номеру: <code translate=\"no\">plate.face(\"top\")</code> работает и после изменения размеров.")}
${also("См. также", [["macro-api", "Справочник по макросам"], ["plugins", "Плагины"], ["equations", "Уравнения и переменные"]])}
`,
  },
  {
    id: "macro-api", group: "macros", title: ["Macro reference", "Справочник по макросам"],
    keys: "api mc part sketch extrude cut revolve fillet chamfer build asm insert mate drawing справочник функции",
    en: `
<p>A macro gets <code translate="no">mc</code> (the app), <code translate="no">part</code> (the open part, or null) and <code translate="no">log</code>. Sizes are millimetres and angles degrees. A size may be a number or an expression in quotes, such as <code translate="no">"D / 2"</code>, which keeps it tied to a variable.</p>
<h3>Start</h3>
${api([["mc.part", "The open part, or null"], ["mc.newPart(name)", "A new part; it opens when the run ends"], ["mc.asm / mc.newAsm(name)", "The open assembly, or a new one"], ["mc.selection()", "Faces and edges picked before the run"], ["mc.units", "The document's length unit"]])}
<h3>Part</h3>
${api([["p.sketch(plane)", "A sketch on \"XY\", \"YZ\", \"ZX\", a plane feature or a face such as <code translate=\"no\">plate.face(\"top\")</code>"], ["p.extrude(s, depth | {depth, end, flip, merge})", "Boss; end is \"blind\", \"through\" or \"mid\""], ["p.cut(s, …)", "Cut, through all unless a depth is given"], ["p.revolve(s, {axis, angle, cut})", "Revolve about \"X\", \"Y\", \"Z\" or a sketch line"], ["p.fillet(edges, r) / p.chamfer(edges, d)", "Edges from <code translate=\"no\">f.edges(\"sides\" | \"top\" | \"bottom\")</code> or <code translate=\"no\">p.edge(faceA, faceB)</code>"], ["p.plane({base, offset})", "An offset plane"], ["p.setVar(name, expr) / p.vars()", "Global variables (Equations)"], ["p.setDim(\"D1@Sketch1\", x)", "Change a dimension"], ["p.feature(name) / p.features()", "Find features"], ["p.edit(f, {…}) / p.suppress(f) / p.remove(f)", "Change, suppress or delete a feature"], ["await p.build()", "Rebuild: volume, mass, faces, failed features"]])}
<h3>Sketch</h3>
${api([["s.line(x1, y1, x2, y2)", "A line"], ["s.rect(cx, cy, w, h)", "A rectangle about its centre"], ["s.circle(cx, cy, r) / s.arc(cx, cy, r, from, to)", "Circle and arc"], ["s.polygon(cx, cy, r, sides)", "A regular polygon"], ["s.slot(x1, y1, x2, y2, width)", "A straight slot"], ["s.polyline(points, closed)", "Lines through points"]])}
<h3>Assembly</h3>
${api([["a.insert(part, {at, rotate, fixed})", "Place a part; the first one is fixed"], ["a.mate(type, a, b, value)", "coincident, parallel, perpendicular, tangent, concentric, distance, angle or lock; a and b from <code translate=\"no\">comp.ref(face)</code>"], ["a.pattern(seeds, {kind, count, spacing})", "Linear or circular component pattern"], ["a.bom()", "Bill of materials rows"]])}
<h3>Drawing</h3>
${api([["mc.drawing({size, format, projection, views, title})", "A drawing of the part or assembly, standard three views by default"], [".exportPdf(name) / .exportDxf(name)", "Save it once the views are made"]])}
${tip("<b>Example</b> in the Macros window has a working macro for each of these.")}
${also("See also", [["macros", "Macros"], ["plugins", "Plugins"]])}
`,
    ru: `
<p>Макрос получает <code translate="no">mc</code> (приложение), <code translate="no">part</code> (открытую деталь или null) и <code translate="no">log</code>. Размеры в миллиметрах, углы в градусах. Размер может быть числом или выражением в кавычках, например <code translate="no">"D / 2"</code>, — тогда он связан с переменной.</p>
<h3>Начало</h3>
${api([["mc.part", "Открытая деталь или null"], ["mc.newPart(name)", "Новая деталь; откроется после запуска"], ["mc.asm / mc.newAsm(name)", "Открытая сборка или новая"], ["mc.selection()", "Грани и рёбра, выбранные до запуска"], ["mc.units", "Единица длины документа"]])}
<h3>Деталь</h3>
${api([["p.sketch(plane)", "Эскиз на \"XY\", \"YZ\", \"ZX\", плоскости или грани, например <code translate=\"no\">plate.face(\"top\")</code>"], ["p.extrude(s, depth | {depth, end, flip, merge})", "Бобышка; end — \"blind\", \"through\" или \"mid\""], ["p.cut(s, …)", "Вырез, насквозь, если глубина не задана"], ["p.revolve(s, {axis, angle, cut})", "Вращение вокруг \"X\", \"Y\", \"Z\" или линии эскиза"], ["p.fillet(edges, r) / p.chamfer(edges, d)", "Рёбра из <code translate=\"no\">f.edges(\"sides\" | \"top\" | \"bottom\")</code> или <code translate=\"no\">p.edge(faceA, faceB)</code>"], ["p.plane({base, offset})", "Смещённая плоскость"], ["p.setVar(name, expr) / p.vars()", "Глобальные переменные (уравнения)"], ["p.setDim(\"D1@Sketch1\", x)", "Изменить размер"], ["p.feature(name) / p.features()", "Найти элементы"], ["p.edit(f, {…}) / p.suppress(f) / p.remove(f)", "Изменить, погасить или удалить элемент"], ["await p.build()", "Перестроить: объём, масса, грани, ошибки элементов"]])}
<h3>Эскиз</h3>
${api([["s.line(x1, y1, x2, y2)", "Отрезок"], ["s.rect(cx, cy, w, h)", "Прямоугольник по центру"], ["s.circle(cx, cy, r) / s.arc(cx, cy, r, from, to)", "Окружность и дуга"], ["s.polygon(cx, cy, r, sides)", "Правильный многоугольник"], ["s.slot(x1, y1, x2, y2, width)", "Прямой паз"], ["s.polyline(points, closed)", "Линии через точки"]])}
<h3>Сборка</h3>
${api([["a.insert(part, {at, rotate, fixed})", "Поставить деталь; первая фиксируется"], ["a.mate(type, a, b, value)", "coincident, parallel, perpendicular, tangent, concentric, distance, angle или lock; a и b из <code translate=\"no\">comp.ref(face)</code>"], ["a.pattern(seeds, {kind, count, spacing})", "Линейный или круговой массив компонентов"], ["a.bom()", "Строки спецификации"]])}
<h3>Чертёж</h3>
${api([["mc.drawing({size, format, projection, views, title})", "Чертёж детали или сборки, по умолчанию три стандартных вида"], [".exportPdf(name) / .exportDxf(name)", "Сохранить, когда виды построены"]])}
${tip("<b>Пример</b> в окне «Макросы» содержит работающий макрос для каждого из них.")}
${also("См. также", [["macros", "Макросы"], ["plugins", "Плагины"]])}
`,
  },
  {
    id: "plugins", group: "macros", title: ["Plugins", "Плагины"],
    keys: "plugin mcadplugin command install share extension плагин расширение установить",
    en: `
<p>A plugin is a file (.mcadplugin) with one or more macros, each shown as a command with its own button, label and values to fill in. Plugins are shared as files, like any document.</p>
${tryIt("file:plugins", "Open Plugins")}
<h3>Install a plugin</h3>
${steps(["Open the .mcadplugin file with <b>File ▸ Open</b>, drop it on the window, or click <b>Install…</b> in <b>File ▸ Plugins…</b>.", "Read what it says it does and who made it, then click <b>Install</b>. A plugin runs like a macro: on its own, with no access to the network or your files.", "Its commands appear on the <b>Macros</b> tab of the command bar while a part is open."])}
<ul class="hp-pts">
<li><b>Run a command</b>: click its button. When it has values (a size, a count, a choice), a small window asks for them; the last values are kept.</li>
<li><b>Update</b>: open a newer file of the same plugin. An older one is refused.</li>
<li><b>Turn off</b> or <b>Remove</b> a plugin in <b>File ▸ Plugins…</b>; <b>Undo</b> brings a removed one back.</li>
</ul>
<h3>Make a plugin</h3>
<ul class="hp-pts">
<li><b>Export as plugin…</b> in the Macros window turns the selected macro into a plugin file with one command. Give it a label and a short icon.</li>
<li>Values a command asks for reach the macro as <code translate="no">mc.params</code>, already in millimetres or degrees.</li>
</ul>
${also("See also", [["macros", "Macros"], ["macro-api", "Macro reference"]])}
`,
    ru: `
<p>Плагин — это файл (.mcadplugin) с одним или несколькими макросами, каждый из которых показан как команда со своей кнопкой, подписью и значениями для ввода. Плагинами делятся как файлами, как любым документом.</p>
${tryIt("file:plugins", "Открыть плагины")}
<h3>Установить плагин</h3>
${steps(["Откройте файл .mcadplugin через <b>Файл ▸ Открыть</b>, перетащите его в окно или нажмите <b>Установить…</b> в <b>Файл ▸ Плагины…</b>.", "Прочитайте, что он делает и кто его сделал, и нажмите <b>Установить</b>. Плагин работает как макрос: отдельно, без доступа к сети и вашим файлам.", "Его команды появятся на вкладке <b>Макросы</b> панели команд, пока открыта деталь."])}
<ul class="hp-pts">
<li><b>Запустить команду</b>: нажмите её кнопку. Если у неё есть значения (размер, количество, выбор), маленькое окно спросит их; последние значения запоминаются.</li>
<li><b>Обновить</b>: откройте более новый файл того же плагина. Более старый не принимается.</li>
<li><b>Выключить</b> или <b>Удалить</b> плагин можно в <b>Файл ▸ Плагины…</b>; <b>Отменить</b> возвращает удалённый.</li>
</ul>
<h3>Сделать плагин</h3>
<ul class="hp-pts">
<li><b>Экспорт как плагин…</b> в окне «Макросы» превращает выбранный макрос в файл плагина с одной командой. Задайте подпись и короткий значок.</li>
<li>Значения, которые спрашивает команда, приходят в макрос как <code translate="no">mc.params</code>, уже в миллиметрах или градусах.</li>
</ul>
${also("См. также", [["macros", "Макросы"], ["macro-api", "Справочник по макросам"]])}
`,
  },
];
