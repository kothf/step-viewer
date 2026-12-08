// view: written for the new Help (pictures, Try it); older text carried over where it still fits.
import type { Topic } from "../types";
import { fig, tryIt, also } from "../h";

export const TOPICS: Topic[] = [
  {
    id: "navigate", group: "view", title: ["Moving the view", "Управление видом"],
    keys: "orbit pan zoom rotate view cube navigation вращение панорама масштаб куб",
    en: `
${fig("view-orbit","Left drag turns the model, the wheel zooms to the cursor, the cube picks a standard view")}
<table class="keys">
<tr><td>Left drag</td><td>Turn (orbit) the view</td></tr>
<tr><td>Right drag or middle drag</td><td>Pan</td></tr>
<tr><td>Wheel</td><td>Zoom to the cursor</td></tr>
<tr><td>Double-click a part</td><td>Zoom to it</td></tr>
<tr><td>Middle click</td><td>Make that point the rotation centre</td></tr>
<tr><td><kbd>F</kbd></td><td>Zoom to fit</td></tr>
<tr><td><kbd>Space</kbd></td><td>View picker: standard and saved views</td></tr>
</table>
<h3>View cube</h3>
<p>Click a face, edge or corner of the cube in the top right corner to look from there. The arrows next to it turn the view by 90°.</p>
<h3>More view tools</h3>
<ul>
<li><b>Rotation centre</b>: a middle click (without dragging) on a vertex, an edge or a face makes that point the centre the view turns about, shown by a small blue marker; on a straight edge (away from its ends) the view turns about the edge's line instead, shown dashed; a middle click on empty space goes back to turning about the view centre.</li>
<li><b>Undo inside a command</b>: while a feature panel is open, Ctrl+Z and Ctrl+Y (or the Undo and Redo buttons) step back and forth through your picks, values and options in it without closing it; the document's own undo list only gets the feature when you press ✓.</li>
<li><b>Units</b>: the unit and decimals at the right of the status bar open a list to change them; with a part open the unit is saved in the part and the change can be undone. Hovering a command button shows its name, shortcut key and what it does; a greyed-out button says why it is unavailable. With the pointer over the view, <b>Tab</b> hides the body or component under it, <b>Shift+Tab</b> shows a hidden one there again, and holding <b>Ctrl+Shift+Tab</b> shows the hidden ones see-through so you can click one to show it. Each selection box of a feature panel has its own colour, and what you picked for it is drawn in that colour in the view.</li>
<li><b>Magnifying glass</b>: press <b>G</b> over the view for a round inset showing the area round the cursor magnified (the wheel inside changes the factor); hovering and clicking inside it pick at that zoom, so small edges and vertices are easy to hit. G or Esc closes it.</li>
<li><b>Selection boxes move on by themselves</b>: once a box that takes one item (a plane, an edge, a body) has it, the next empty box of the panel takes focus; boxes that take many items (edges to fillet, faces to draft) keep it.</li>
<li><b>Breadcrumbs</b>: after you pick a face or an edge, the bar at the top left shows the chain up to the part (face, feature, sketch, body, part); hover a crumb to light it up, click it to select it, right-click it for its menu. In an assembly a click on a component shows face, part feature, component, its sub-assemblies and the assembly.</li>
<li><b>Shift+D</b> brings the breadcrumbs (or, in a command, the ✓/✕ corner) to the cursor.</li>
<li><b>Heads-up view bar</b>: with a part or an assembly open, the view buttons (zoom to area, previous view, section view, standard views, projection, display style) float at the top centre of the view.</li>
<li><b>Section view</b> cuts the model at the selected flat face, or through the middle; a second click turns the cut off and keeps its planes.</li>
<li><b>Named views</b>: in the Space picker type a name and press Save view; the view is kept with the part or assembly (undo leaves it alone) and one click brings it back.</li>
<li><b>Value callouts</b>: while a command is open its main values (thickness, distance, angle, spacing, instances…) show on the model; click one to type a new value, and ⇄ beside it reverses the direction.</li>
</ul>
${also("See also",[["display","Display modes"],["keys","Keyboard and mouse"]])}
`,
    ru: `
${fig("view-orbit","Перетаскивание левой кнопкой поворачивает модель, колесо приближает к курсору, куб выбирает стандартный вид")}
<table class="keys">
<tr><td>Перетаскивание левой кнопкой</td><td>Поворот вида</td></tr>
<tr><td>Перетаскивание правой или средней кнопкой</td><td>Панорама</td></tr>
<tr><td>Колесо</td><td>Масштаб к курсору</td></tr>
<tr><td>Двойной щелчок по детали</td><td>Приблизить к ней</td></tr>
<tr><td>Щелчок средней кнопкой</td><td>Сделать точку центром вращения</td></tr>
<tr><td><kbd>F</kbd></td><td>Показать всё</td></tr>
<tr><td><kbd>Пробел</kbd></td><td>Выбор вида: стандартные и сохранённые виды</td></tr>
</table>
<h3>Куб видов</h3>
<p>Щёлкните грань, ребро или угол куба в правом верхнем углу, чтобы смотреть оттуда. Стрелки рядом поворачивают вид на 90°.</p>
<h3>Другие инструменты вида</h3>
<ul>
<li><b>Центр вращения</b>: щелчок средней кнопкой (без перетаскивания) по вершине, кромке или грани делает эту точку центром, вокруг которого поворачивается вид; её отмечает маленький синий значок; на прямой кромке (не у её концов) вид поворачивается вокруг линии кромки, показанной пунктиром. Щелчок средней кнопкой по пустому месту возвращает вращение вокруг центра вида.</li>
<li><b>Отмена внутри команды</b>: пока открыта панель элемента, Ctrl+Z и Ctrl+Y (или кнопки «Отменить» и «Повторить») переходят назад и вперёд по выбору, значениям и параметрам в ней, не закрывая её; в список отмены документа элемент попадает только после ✓.</li>
<li><b>Единицы</b>: единица и число знаков справа в строке состояния открывают список, чтобы их изменить; при открытой детали единица сохраняется в детали, и это изменение можно отменить. При наведении на кнопку команды видно её название, клавишу и что она делает; у недоступной кнопки написано почему. Когда курсор над видом, <b>Tab</b> скрывает тело или компонент под ним, <b>Shift+Tab</b> снова показывает скрытый там, а с зажатыми <b>Ctrl+Shift+Tab</b> скрытые видны полупрозрачными, и щелчок по одному из них показывает его. У каждого поля выбора в панели элемента свой цвет, и выбранное в нём показано в виде этим цветом.</li>
<li><b>Лупа</b>: клавиша <b>G</b> над видом открывает круглую вставку с увеличенной областью у курсора (колесо внутри меняет кратность); наведение и щелчки внутри неё выбирают при этом увеличении, так что в мелкие кромки и вершины легко попасть. G или Esc закрывает её.</li>
<li><b>Поля выбора переключаются сами</b>: как только поле, которому нужен один элемент (плоскость, кромка, тело), его получило, фокус переходит к следующему пустому полю панели; поля для многих элементов (кромки скругления, грани уклона) фокус сохраняют.</li>
<li><b>Цепочка выбора</b>: после выбора грани или ребра панель вверху слева показывает цепочку до детали (грань, элемент, эскиз, тело, деталь); наведите на звено, чтобы подсветить его, щёлкните, чтобы выбрать, правый щелчок открывает его меню. В сборке щелчок по компоненту показывает грань, элемент детали, компонент, его подсборки и сборку.</li>
<li><b>Shift+D</b> переносит цепочку (а в команде — угол ✓/✕) к курсору.</li>
<li><b>Панель вида</b>: при открытой детали или сборке кнопки вида (показать область, предыдущий вид, разрез, стандартные виды, проекция, стиль отображения) находятся вверху по центру окна модели.</li>
<li><b>Разрез</b> рассекает модель по выбранной плоской грани или через середину; второй щелчок выключает разрез, сохраняя его плоскости.</li>
<li><b>Именованные виды</b>: в окне «Пробел» введите имя и нажмите «Сохранить вид»; вид хранится в детали или сборке (отмена его не трогает), а один щелчок возвращает его.</li>
<li><b>Выноски значений</b>: пока открыта команда, её основные значения (толщина, расстояние, угол, шаг, число экземпляров…) показаны на модели; щёлкните выноску, чтобы ввести новое значение, а ⇄ рядом меняет направление.</li>
</ul>
${also("См. также",[["display","Режимы отображения"],["keys","Клавиатура и мышь"]])}
`,
  },
  {
    id: "display", group: "view", title: ["Display modes", "Режимы отображения"],
    keys: "shaded wireframe hidden lines xray perspective orthographic закраска каркас скрытые линии рентген перспектива",
    en: `
${fig("view-modes","The display mode buttons: shaded with edges, shaded, wireframe, hidden lines removed and X-ray")}
<ul>
<li><b>Display modes</b>: Shaded+Edges, Shaded, Wire, HLR (hidden lines removed) and X-ray; <b>Persp</b> / <b>Ortho</b> projection; standard views Fit, Iso, Front, Top, Right.</li>
<li>The <b>Display</b> menu in the header: <b>Origin axes</b> shows X, Y, Z from the model origin; <b>Ambient occlusion</b> adds soft contact shadows in corners and gaps (slower on large models, off while sectioning). <b>Analysis</b> colours the model: <b>Draft</b> against a pull direction (green has at least the minimum draft, yellow too little, red faces the other way), <b>Zebra stripes</b> (stripes that run on smoothly across an edge mean tangent faces), <b>Curvature</b> (blue flat, red the tightest curves), <b>Thickness</b> (a ray into the material from every point; red is under the minimum wall) and <b>Undercut</b> (red points cannot be pulled out of a two-part mould along the direction). The panel at the bottom right sets the direction (an axis or the selected flat face) and limits, and gives each colour's share of the area.</li>
</ul>
${also("See also",[["navigate","Moving the view"],["section","Section"]])}
`,
    ru: `
${fig("view-modes","Кнопки режимов отображения: закраска с рёбрами, закраска, каркас, без скрытых линий и рентген")}
<ul>
<li><b>Режимы отображения</b>: тонировка с рёбрами, тонировка, каркас, HLR (без невидимых линий) и рентген; проекция <b>Персп.</b> / <b>Орто</b>; стандартные виды: вписать, изометрия, спереди, сверху, справа.</li>
<li>Меню <b>Отображение</b> в заголовке: <b>Оси начала координат</b> показывают X, Y, Z от начала координат модели; <b>Затенение</b> добавляет мягкие тени в углах и зазорах (медленнее на больших моделях, при сечении выключено). <b>Анализ</b> раскрашивает модель: <b>Уклон</b> относительно направления извлечения (зелёный — уклон не меньше минимального, жёлтый — меньше, красный — обратный), <b>Полосы зебры</b> (полосы, плавно переходящие через ребро, означают касательные грани), <b>Кривизна</b> (синий — плоско, красный — самые крутые изгибы), <b>Толщина</b> (луч в материал из каждой точки; красный — тоньше минимальной стенки) и <b>Поднутрения</b> (красные точки нельзя извлечь из двухчастной формы по направлению). Панель справа внизу задаёт направление (ось или выбранную плоскую грань) и пределы и показывает долю площади каждого цвета.</li>
</ul>
${also("См. также",[["navigate","Управление видом"],["section","Сечение"]])}
`,
  },
  {
    id: "tree-props", group: "view", title: ["Model tree and properties", "Дерево модели и свойства"],
    keys: "tree hide isolate colour filter properties дерево скрыть изолировать цвет фильтр свойства",
    en: `
<ul>
<li>Click a part in the tree or the model to select it; double-click zooms to it. The eye button hides or shows a part.</li>
<li>The filter accepts a name or a condition: <code>size&gt;50</code>, <code>vol&lt;1000</code> (in the current units).</li>
<li><b>Properties</b> shows the file header (protocol, author, PMI), part size, volume and area, and the selected face or edge. Isolate, hide, recolour or make a part transparent there.</li>
</ul>
${tryIt("page:props","Show Properties")}
`,
    ru: `
<ul>
<li>Щёлкните деталь в дереве или на модели, чтобы выбрать её; двойной щелчок приближает к ней. Кнопка-глаз скрывает или показывает деталь.</li>
<li>Фильтр принимает имя или условие: <code>size&gt;50</code>, <code>vol&lt;1000</code> (в текущих единицах).</li>
<li><b>Свойства</b> показывают заголовок файла (протокол, автор, PMI), размер, объём и площадь детали, а также выбранную грань или ребро. Там же деталь можно изолировать, скрыть, перекрасить или сделать прозрачной.</li>
</ul>
${tryIt("page:props","Показать свойства")}
`,
  },
  {
    id: "exact", group: "view", title: ["Exact geometry", "Точная геометрия"],
    keys: "kernel opencascade accuracy ядро точность",
    en: `
<p>A model opens on its mesh, so you can measure at once. In the background the full OpenCASCADE kernel (about 15 MB, downloaded once and then cached by the browser) reads the file again; when the status bar shows <b>● Exact geometry</b>, volumes, mass, areas, edge and curve lengths, radii, cone angles and curvature come from the true B-rep surfaces and curves. Nothing needs to be switched on.</p>
`,
    ru: `
<p>Модель открывается по сетке, так что измерять можно сразу. В фоне полное ядро OpenCASCADE (около 15 МБ, загружается один раз, дальше браузер берёт его из кэша) читает файл ещё раз; когда в строке состояния появится <b>● Точная геометрия</b>, объёмы, масса, площади, длины рёбер и кривых, радиусы, углы конусов и кривизна берутся из настоящих поверхностей и кривых B-rep. Ничего включать не нужно.</p>
`,
  },
  {
    id: "section", group: "view", title: ["Section", "Сечение"],
    keys: "cut clipping plane section view разрез секущая плоскость",
    en: `
${fig("section-view","Add a plane on the X axis, then drag its position: the cut faces are capped and hatched")}
<p>Open the <b>Section</b> tab of the right panel and click a face: a flat face puts the cutting plane on it, a cylinder cuts through its axis. You can also add up to three cutting planes: parallel to XY, YZ or XZ, on a selected planar face, through three picked points, or facing the view. A new plane shows as a see-through sheet with two arrows along its normal: drag either arrow to slide the cut through the model (<b>↕</b> brings the arrows back, <b>⟳</b> swaps them for rotation rings, Esc hides them), or type an offset and angles. Caps fill the cut (with ANSI31 hatching, optionally in each part's colour), and the cut curves can be snapped to for measuring. <b>Snap to cut only</b> limits snapping to the section. <b>DXF</b> and <b>SVG</b> on a plane save its cut curves as a 2D drawing in millimetres, with true circles and arcs (XY, YZ and XZ planes keep the world axes).</p>
${tryIt("page:section","Open Section")}
`,
    ru: `
${fig("section-view","Добавьте плоскость по оси X и перемещайте её: срезанные грани закрываются и штрихуются")}
<p>Откройте вкладку <b>Сечение</b> правой панели и щёлкните грань: плоская грань задаёт секущую плоскость по ней, цилиндр режется по своей оси. Также можно добавить до трёх секущих плоскостей: параллельно XY, YZ или XZ, по выбранной плоской грани, через три указанные точки или перпендикулярно взгляду. Новая плоскость показывается полупрозрачной с двумя стрелками по нормали: тяните любую из них, чтобы двигать разрез через модель (<b>↕</b> возвращает стрелки, <b>⟳</b> меняет их на кольца поворота, Esc скрывает), либо введите смещение и углы. Заглушки закрашивают разрез (со штриховкой ANSI31, по желанию цветом детали), а к линиям разреза можно привязываться при измерениях. <b>Привязка только к разрезу</b> ограничивает привязку сечением. Кнопки <b>DXF</b> и <b>SVG</b> у плоскости сохраняют линии разреза как 2D-чертёж в миллиметрах с настоящими окружностями и дугами (у плоскостей XY, YZ и XZ сохраняются мировые оси).</p>
${tryIt("page:section","Открыть сечение")}
`,
  },
  {
    id: "explode-mass", group: "view", title: ["Exploded view, mass and export", "Разнесённый вид, масса и экспорт"],
    keys: "explode mass weight density inertia export png stl gltf разнести масса плотность инерция экспорт",
    en: `
${fig("mass-properties","Mass properties of an assembly: volume, mass, centre of mass, moments of inertia")}
<ul>
<li><b>Exploded view</b> moves parts apart with the slider; <b>Move selected part</b> drags one part with a gizmo.</li>
<li><b>Mass properties</b>: pick a material or type a density to get volume, mass, area, centre of mass, moments of inertia and bounding box of the visible or selected parts. <b>Evaluate ▸ Mass properties</b> opens the full report beside the view, like a CAD app: mass, volume, area, centre of mass, the principal axes and principal moments of inertia at the centre of mass (drawn in the view as red, green and blue lines), the moments of inertia at the centre of mass aligned with the output coordinate system (Lxx…) and at its origin (Ixx…). Products of inertia use positive notation (Lxy = ∫xy dm). It follows the selection, visibility, units and coordinate system while open. Choose the <b>Output coordinate system</b>: the global one, the active CSYS, a part's coordinate system feature, or your own axes: <b>Pick axes</b> and click a flat face, straight edge, circle or point, or <b>Type axes…</b> with an origin and the X and Z directions. <b>Include hidden bodies</b> counts hidden parts, <b>Copy to clipboard</b> copies the report as text. Modelled parts use their material and mass override; assemblies use each part's material. With the exact kernel ready, the values come from the true B-rep, otherwise from the mesh.</li>
<li><b>Material library</b>: the <b>Material</b> button (Part properties, and the Mass page) opens a library of 170 materials: steels, stainless steels, cast irons, aluminium, copper, titanium and nickel alloys, other metals, plastics, rubbers, composites, glass and ceramics, woods. Pick a category or type in the search box: a name, a grade or another standard's designation (1.4301, AISI 316L, Д16Т) all find the material. The right side shows its density, elastic modulus, Poisson's ratio, yield and tensile strength, thermal conductivity, specific heat and thermal expansion, with the source; strengths from product standards are the minimum values, the others typical, and a dash means the source gives none. <b>Checked against:</b> links to the public page a material's values were compared with. A material that has not been compared yet says so. Enter or a double-click applies the material; <b>Use the material's colour</b> colours the part too. <b>New material…</b> and <b>Copy to my materials…</b> keep your own materials in this browser; a part keeps its material's values in its file.</li>
<li><b>Export</b>: <b>STEP</b> (the whole model with its assembly, names and colours, or only the visible parts), PNG (also transparent, 2× to 4×), STL, OBJ, glTF and a PDF inspection report with the view, model data, mass and measurements. <b>File ▸ Export…</b> opens a dialog with every format; STL, 3MF, OBJ and glTF are tessellated again from the exact geometry at the mesh quality picked there (Coarse, Fine, Extra fine or your own).</li>
</ul>
<p>${tryIt("page:explode","Open Explode")} ${tryIt("page:mass","Open Mass")} ${tryIt("file:export","Export…")}</p>
`,
    ru: `
${fig("mass-properties","Массовые характеристики сборки: объём, масса, центр масс, моменты инерции")}
<ul>
<li><b>Разнесённый вид</b> раздвигает детали ползунком; <b>Переместить деталь</b> двигает одну деталь манипулятором.</li>
<li><b>Массовые характеристики</b>: выберите материал или введите плотность и получите объём, массу, площадь, центр масс, моменты инерции и габариты видимых или выбранных деталей. <b>Анализ ▸ Массовые характеристики</b> открывает полный отчёт рядом с видом, как в CAD-программах: масса, объём, площадь, центр масс, главные оси и главные моменты инерции относительно центра масс (на виде это красная, зелёная и синяя линии), моменты инерции относительно центра масс по осям выходной системы координат (Lxx…) и относительно её начала (Ixx…). Центробежные моменты записаны со знаком плюс (Lxy = ∫xy dm). Пока панель открыта, она следует за выбором, видимостью, единицами и системой координат. <b>Выходная система координат</b>: глобальная, активная, система координат детали или ваши оси: <b>Указать оси</b> и щёлкнуть плоскую грань, прямое ребро, окружность или точку, или <b>Ввести оси…</b> с началом и направлениями X и Z. <b>Учитывать скрытые тела</b> добавляет скрытые детали, <b>Копировать в буфер</b> копирует отчёт текстом. Детали из модели берут свой материал и заданную вручную массу; сборки берут материал каждой детали. Когда точное ядро готово, значения считаются по B-rep, иначе по сетке.</li>
<li><b>Библиотека материалов</b>: кнопка <b>Материал</b> (в свойствах детали и на странице массы) открывает библиотеку из 170 материалов: стали, нержавеющие стали, чугуны, алюминиевые, медные, титановые и никелевые сплавы, другие металлы, пластики, резины, композиты, стекло и керамика, древесина. Выберите категорию или введите в поиск название, марку или обозначение по другому стандарту (1.4301, AISI 316L, Д16Т). Справа показаны плотность, модуль упругости, коэффициент Пуассона, пределы текучести и прочности, теплопроводность, теплоёмкость и тепловое расширение с указанием источника; прочность по стандартам на продукцию дана минимальная, остальные значения типовые, прочерк означает, что в источнике значения нет. <b>Сверено с:</b> ведёт на открытую страницу, с которой сверены значения материала. Если материал ещё не сверен, это указано. Enter или двойной щелчок применяет материал; <b>Взять цвет материала</b> заодно окрашивает деталь. <b>Новый материал…</b> и <b>Копировать в мои материалы…</b> сохраняют ваши материалы в этом браузере; деталь хранит значения своего материала в файле.</li>
<li><b>Экспорт</b>: <b>STEP</b> (вся модель со сборкой, именами и цветами или только видимые детали), PNG (в том числе прозрачный, 2×–4×), STL, OBJ, glTF и PDF-отчёт контроля с видом, данными модели, массой и измерениями. <b>Файл ▸ Экспорт…</b> открывает окно со всеми форматами; STL, 3MF, OBJ и glTF заново триангулируются по точной геометрии с выбранным там качеством сетки (грубое, высокое, очень мелкое или своё).</li>
</ul>
<p>${tryIt("page:explode","Открыть разнесение")} ${tryIt("page:mass","Открыть массу")} ${tryIt("file:export","Экспорт…")}</p>
`,
  },
];
