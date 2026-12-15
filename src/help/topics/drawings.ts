// Drawings: making a drawing, views, dimensions, annotations, tables and sheets.
import type { Topic } from "../types";
import { fig, tryIt, steps, also } from "../h";

export const TOPICS: Topic[] = [
  {
    id: "drawings", group: "drawings", title: ["Start a drawing", "Начало работы с чертежом"],
    keys: "drawing sheet view palette standard views projected чертёж лист палитра виды проекционный",
    en: `
${fig("drw-sheet", "A drawing: 1 the command bar tabs, 2 the View palette, 3 the sheet with its views, 4 the views and annotations of the sheet")}
${steps(["Open or start the part, assembly or STEP model to draw.", "<b>File ▸ New drawing</b> (or ▾ beside New part) opens an empty sheet with the View palette.", "Drag views from the palette onto the sheet, or click <b>Standard 3 views</b>.", "On the Annotation tab, <b>Model items</b> brings in the part's own dimensions; add more with <b>Dimension</b> (D).", "<b>Save</b> keeps the drawing; <b>File ▸ Export…</b> writes a PDF, DXF, DWG, SVG or PNG."])}
<ul>
<li><b>New drawing</b> (in the ▾ menu beside New part) makes a drawing of the open part, assembly or STEP model. It opens with an empty sheet and the View palette: drag the views you want onto the sheet, or click <b>Standard 3 views</b> (View View Layout tab) for front, top and side, lined up at a scale that fits. The <b>View palette</b> beside the sheet shows the model's seven standard views: drag one onto the sheet (or click it, then the sheet) to place it. The tools are on the command bar's tabs: View Layout, Annotation and Sketch.</li>
<li><b>Placing views</b>: Model view ▾ places another orientation (isometric, any side, or the current 3D view): the view follows the cursor with its lines, and after the click, moving around it and clicking adds projected views (Esc ends). Drag views to move them; projected views stay lined up with their parent. A view you place or drag lines up with another view's centre when it comes close (an orange guide shows it).</li>
<li><b>View and sheet properties</b>: Select a view for its scale, display style (hidden lines dashed, removed, or wireframe) and tangent edges. Select the sheet for its size, scale, first or third angle projection and the ISO or ANSI title block, whose fields come from the part and can be typed over (double-click the title block). A model view of a part with configurations can show another one (Configuration in the view panel); views made from it follow, and their dimensions measure that configuration.</li>
<li><b>Following the model</b>: A drawing of a part follows it: change the part and the views update. Views of a big model first show a quick, paler preview of their lines, which the exact lines replace a moment later; dimensions and clicks wait for the exact lines. Section views do too, with their cut faces already hatched.</li>
<li><b>Opening a drawing</b>: A drawing file opened by itself carries its model: <b>Model</b> opens it in its own tab. The other way round, <b>File ▸ Open drawing</b> on a part, assembly or model file opens its drawing, wherever it is: open in a tab, in the vault or among the recent documents (several: pick one; none: it offers New drawing).</li>
</ul>
<p>${tryIt("file:new-drawing", "Start a drawing")} ${tryIt("drw:std3", "Place standard 3 views")}</p>
${also("See also", [["drawing-views", "Section, detail and other views"], ["drawing-dims", "Dimensions"], ["drawing-sheet", "Sheets, title blocks and export"]])}
`,
    ru: `
${fig("drw-sheet", "Чертёж: 1 вкладки командной панели, 2 палитра видов, 3 лист с видами, 4 виды и обозначения листа")}
${steps(["Откройте или создайте деталь, сборку или модель STEP, которую нужно начертить.", "<b>Файл ▸ Новый чертёж</b> (или ▾ рядом с «Новой деталью») открывает пустой лист с палитрой видов.", "Перетащите виды из палитры на лист или нажмите <b>Три стандартных вида</b>.", "На вкладке «Обозначения» кнопка <b>Размеры модели</b> переносит собственные размеры детали; остальные добавьте <b>Размером</b> (D).", "<b>Сохранить</b> записывает чертёж; <b>Файл ▸ Экспорт…</b> сохраняет PDF, DXF, DWG, SVG или PNG."])}
<ul>
<li><b>Новый чертёж</b> (в меню ▾ рядом с «Новой деталью») создаёт чертёж открытой детали, сборки или модели STEP. Он открывается с пустым листом и палитрой видов: перетащите нужные виды на лист или нажмите <b>Три стандартных вида</b> (вкладка «Компоновка видов») — спереди, сверху и сбоку, в проекционной связи и в подходящем масштабе. <b>Палитра видов</b> рядом с листом показывает семь стандартных видов модели: перетащите вид на лист (или щёлкните его, а затем лист), чтобы разместить. Инструменты собраны на вкладках командной панели: «Компоновка видов», «Обозначения» и «Эскиз».</li>
<li><b>Размещение видов</b>: «Вид модели ▾» ставит другую ориентацию (изометрию, любой вид или текущий 3D-вид): вид с линиями идёт за курсором, а после щелчка, если вести курсор вокруг него и щёлкать, добавляются проекционные виды (Esc завершает). Виды перетаскиваются мышью; проекционные остаются в связи с родительским. Вид, который вы ставите или перетаскиваете, выравнивается по центру другого вида, когда подходит близко (это показывает оранжевая линия).</li>
<li><b>Свойства вида и листа</b>: У выбранного вида задаются масштаб, стиль (невидимые линии штрихом, без них или каркас) и касательные рёбра. У выбранного листа задаются формат, масштаб, проецирование по первому или третьему углу и основная надпись ISO или ANSI, поля которой берутся из детали и правятся вручную (двойной щелчок по надписи). Вид модели детали с конфигурациями может показывать другую конфигурацию (поле «Конфигурация» на панели вида); виды, построенные от него, следуют за ним, и их размеры измеряют эту конфигурацию.</li>
<li><b>Связь с моделью</b>: Чертёж детали следует за ней: измените деталь, и виды обновятся. Виды большой модели сначала показывают быстрый бледный эскиз линий, который чуть позже сменяется точными линиями; размеры и щелчки ждут точных линий. Разрезы тоже, и их сечения уже заштрихованы.</li>
<li><b>Открытие чертежа</b>: Файл чертежа, открытый отдельно, содержит свою модель: кнопка «Модель» открывает её на отдельной вкладке. И наоборот, <b>Файл ▸ Открыть чертёж</b> у детали, сборки или файла модели открывает её чертёж, где бы он ни был: на вкладке, в хранилище или среди последних документов (если чертежей несколько, можно выбрать; если нет ни одного, предлагается создать новый).</li>
</ul>
<p>${tryIt("file:new-drawing", "Начать чертёж")} ${tryIt("drw:std3", "Поставить три стандартных вида")}</p>
${also("См. также", [["drawing-views", "Разрезы, выносные и другие виды"], ["drawing-dims", "Размеры"], ["drawing-sheet", "Листы, основные надписи и экспорт"]])}
`,
  },
  {
    id: "drawing-views", group: "drawings", title: ["Section, detail and other views", "Разрезы, выносные и другие виды"],
    keys: "section detail auxiliary crop break broken-out alternate shaded hatch разрез сечение выносной дополнительный обрезать разрыв местный штриховка",
    en: `
${fig("drw-section", "Section ▾ Vertical: click where the cut goes on a view, then place the section beside it")}
<ul>
<li><b>Section views</b>: Section ▾ draws a cutting line on a view (it snaps to centres and line ends), then places the hatched section A-A: on a first-angle sheet (ISO, GOST) on the side the arrows point to, on a third-angle sheet on the side it looks from. Section ▾ Offset section takes a cutting path whose legs run along or square to the first (Enter or a second click on the last point ends it) and hatches every cut; Half section takes a start, the centre and the end of the step, and cuts only up to the centre. Section ▾ Aligned section takes the end of the first leg, the centre and the end of the second leg: the material on the second leg's side is turned about the centre into the first leg's plane, so features at an angle (spokes, holes on a bolt circle) show at their true distance. In an assembly drawing, a section's panel lists the components it can leave uncut (Don't cut), with all fasteners at once. Section hatching follows each component's or body's material (ANSI32 steel, ANSI33 brass and copper, ANSI38 aluminium, ANSI34 plastics, ANSI31 anything else), and neighbouring components are hatched at another angle and spacing; Hatch pattern in the view panel picks one pattern for the whole view. Section views can be dimensioned on their cut faces too, and those dimensions follow the model.</li>
<li><b>Detail views</b>: Detail takes a circle (centre, then radius) and shows it at twice the scale. Detail ▾ Profile frames a detail view by corners you click on a view (click the first corner again or press Enter to close it) instead of a circle.</li>
<li><b>Auxiliary views</b>: Auxiliary takes a straight edge and places the view square to it.</li>
<li><b>Crop and break</b>: Select a view, then Crop on the View Layout tab of the command bar (two corners; only what is inside stays) or Break ▾ Vertical or Horizontal break (click the two ends of the part to leave out; the view closes up with zig-zag break lines, and dimensions keep their true values). The view's panel then says it is cropped or broken and has Remove crop and Remove breaks. A view command that does not fit the selection is greyed, and its tooltip or a click says why.</li>
<li><b>Broken-out section</b> (View Layout tab) cuts away the material inside an outline you click on the view, down to a depth you can type, and hatches the cut.</li>
<li><b>Display of a view</b>: A view's Display style can also be Shaded or Shaded with edges: grey faces lit from the viewer's left, in the PDF, SVG and PNG too (DXF keeps the lines only). A view shows the part's cosmetic threads (thin lines and a ¾ circle, ISO 6410) and, when ticked, its sketches; Alignment ▾ Break alignment (View Layout tab) lets a projected, section or auxiliary view move on its own, and Default alignment puts it back in line. A tapped Hole feature shows its thread too. Tick <b>Centre of mass</b> in a view's panel to mark the model's centre of mass (the quartered circle); it follows the model, and Dimension can measure from it like from a corner.</li>
<li><b>Alternate position</b>: In an assembly drawing, Alternate position (View Layout tab) draws a component again where you move it, in phantom lines.</li>
</ul>
<p>${tryIt("drw:section", "Start a section view")} ${tryIt("drw:detail", "Start a detail view")}</p>
${also("See also", [["drawings", "Start a drawing"], ["drawing-dims", "Dimensions"]])}
`,
    ru: `
${fig("drw-section", "«Сечение ▾ → Вертикальное»: щёлкните, где пройдёт разрез, и поставьте его рядом с видом")}
<ul>
<li><b>Разрезы</b>: «Сечение ▾» проводит линию сечения на виде (с привязкой к центрам и концам линий) и размещает заштрихованный разрез А-А: на листе с первым углом проекции (ISO, ГОСТ) — с той стороны, куда указывают стрелки, на листе с третьим углом — с той, откуда он смотрит. «Сечение ▾ → Ступенчатый разрез» берёт линию сечения, участки которой идут вдоль первого или перпендикулярно ему (Enter или повторный щелчок по последней точке завершают её), и штрихует все секущие участки; «Половинный разрез» берёт начало, центр и конец уступа и режет только до центра. «Сечение ▾ → Ломаный разрез» берёт конец первого участка, центр и конец второго участка: материал со стороны второго участка поворачивается вокруг центра в плоскость первого, так что элементы под углом (спицы, отверстия на окружности) видны на истинном расстоянии. В чертеже сборки на панели разреза перечислены компоненты, которые можно не разрезать («Не разрезать»), в том числе все крепёжные изделия сразу. Штриховка сечения следует материалу каждого компонента или тела (ANSI32 — сталь, ANSI33 — латунь и медь, ANSI38 — алюминий, ANSI34 — пластмассы, ANSI31 — всё остальное), а соседние компоненты штрихуются под другим углом и с другим шагом; «Тип штриховки» в панели вида задаёт один тип для всего вида. Сечения можно образмеривать и по рассечённым граням: такие размеры тоже следуют за моделью.</li>
<li><b>Выносные элементы</b>: «Выносной» берёт окружность (центр, затем радиус) и показывает её в удвоенном масштабе. «Выносной ▾ → Контур» ограничивает выносной элемент углами, которые вы щёлкаете на виде (щёлкните первый угол ещё раз или нажмите Enter, чтобы замкнуть), вместо окружности.</li>
<li><b>Дополнительные виды</b>: «Доп. вид» берёт прямое ребро и ставит вид перпендикулярно ему.</li>
<li><b>Обрезка и разрыв</b>: Выберите вид, затем «Обрезать» на вкладке «Компоновка видов» панели команд (два угла; остаётся только то, что внутри) или «Разрыв ▾» — вертикальный или горизонтальный разрыв (щёлкните два конца убираемого участка; вид смыкается с зигзагообразными линиями обрыва, а размеры показывают истинные значения). Панель вида затем показывает, что он обрезан или разорван, и предлагает «Убрать обрезку» и «Убрать разрывы». Команда вида, которая не подходит к выбранному, показана серой, а подсказка или щелчок объясняют почему.</li>
<li><b>Местный разрез</b> (вкладка «Компоновка видов») вырезает материал внутри контура, заданного щелчками на виде, до глубины, которую можно ввести, и штрихует разрез.</li>
<li><b>Отображение вида</b>: Стиль отображения вида может быть также «Тонировка» или «Тонировка с рёбрами»: серые грани с освещением слева от наблюдателя, в том числе в PDF, SVG и PNG (в DXF остаются только линии). Вид показывает условные резьбы детали (тонкие линии и ¾ окружности, ISO 6410) и, если отмечено, её эскизы; «Выравнивание ▾ Разорвать выравнивание» (вкладка «Компоновка видов») позволяет двигать проекционный вид, разрез или дополнительный вид отдельно, а «Выравнивание по умолчанию» возвращает его на линию. Резьбовое отверстие, сделанное элементом «Отверстие», тоже показывает свою резьбу. Флажок <b>Центр масс</b> в панели вида отмечает центр масс модели (круг с закрашенными четвертями); он следует за моделью, и инструмент «Размер» может измерять от него, как от угла.</li>
<li><b>Альтернативное положение</b>: В чертеже сборки «Альтернативное положение» (вкладка «Компоновка видов») показывает компонент ещё раз там, куда его переместили, штрихпунктирной линией с двумя точками.</li>
</ul>
<p>${tryIt("drw:section", "Начать разрез")} ${tryIt("drw:detail", "Начать выносной элемент")}</p>
${also("См. также", [["drawings", "Начало работы с чертежом"], ["drawing-dims", "Размеры"]])}
`,
  },
  {
    id: "drawing-dims", group: "drawings", title: ["Dimensions", "Размеры"],
    keys: "dimension smart model items chain baseline ordinate tolerance fit arrow diameter radius dual inch размер размеры модели цепной от базы координатный допуск посадка стрелки диаметр радиус дюйм",
    en: `
${fig("drw-dims", "Model items: the part's own dimensions placed round the views, shorter ones nearer the outline")}
<ul>
<li><b>Dimension (D)</b> works like Smart Dimension: click a line, a circle, two points or two lines, then place the dimension; the side you move to makes it horizontal, vertical or aligned. Click a dimension's text to move it or give it a tolerance. In a view that shows a cylinder from the side, click one of its outline lines (also a hole's hidden line) to dimension its <b>diameter</b> there; click a second line to dimension the distance between them. A round edge seen edge-on (a boss top, a shaft's end) is picked as the line it looks like. A chamfer on a turned part seen from the side is picked by its outline: dimension it against the end face for its angle, or switch the dimension to Chamfer for 2 × 45°. Dimensions follow the part when it changes.</li>
<li><b>Model items</b>: The Annotation tab of the command bar inserts the part's own dimensions (model items), hole callouts and notes; centre marks and centrelines appear by themselves. Model items are stacked outside the view with the shorter dimensions nearer the outline, 10 mm from it and 8 mm apart on the sheet at any scale, beyond the dimensions already there.</li>
<li><b>Chain, baseline and ordinate</b>: Dimensions ▾ Chain dimension, Baseline dimension and Ordinate dimension take a base point (a corner or a circle centre), a second point, then a click where the dimensions go (like a CAD app); every further point adds its dimension in that row, baseline ones stacked outwards.</li>
<li><b>Arcs and chamfers</b>: Select a dimension on an arc to show its arc length, or one between two lines to show it as a chamfer (1 × 45°).</li>
<li><b>Tolerances and display</b>: A dimension's Fit tolerance (for example H7 or g6) can show the code, its ISO 286 deviations or both; the panel lists the limits the code gives at that size. Inspection dimension (dimension panel) frames a dimension's value. Display in the same panel makes it a reference dimension (in parentheses) or a basic one (boxed, without a tolerance). Drafting style also sets how many decimals linear and angle dimensions show unless a dimension sets its own (Auto drops trailing zeros). It can also set a default ± tolerance for linear and for angle dimensions; a dimension's own tolerance, or None, replaces it.</li>
<li><b>Arrows, extension lines and text</b>: Arrows puts a linear dimension's arrows inside or outside the extension lines by hand. Text below adds a second line under the dimension line (2 PLACES, for instance). Extension lines hides the first, the second or both of a linear or arc length dimension, and Horizontal text in the dimension line keeps a linear dimension's text level in a gap of its line. A small angle gets its arrows outside the sector by itself, and <b>Arrows</b> and <b>Extension lines</b> work for angles too. Any dimension can have its own <b>arrowheads</b> (filled, open, dot or oblique stroke) in place of the drawing's.</li>
<li><b>Radius and diameter</b>: A radius dimension can be foreshortened (a jogged line that stops short of a far-away centre). A diameter dimension can be <b>displayed</b> as a linear dimension across the circle, horizontal or vertical. A diameter whose text is outside the circle has its <b>arrow outside</b>: the leader stops at the rim instead of crossing the circle and the part (untick Arrow outside the circle for a line across the circle with two arrows); a radius can have it too. <b>Leader</b> in a radius or diameter's panel writes it on a level shoulder (Bent, with a <b>Shoulder length</b> you can type, or Auto = as long as the text), with no shoulder at all (Straight), or along its line (Text along the leader).</li>
<li><b>Dual dimensions</b> there add the length in inches in brackets after the millimetres, with their own decimals; one dimension can be switched with its Dual dimension box. Hole callouts follow the default decimals and the dual dimensions too.</li>
</ul>
<p>${tryIt("drw:items", "Insert model items")} ${tryIt("drw:dim", "Start Dimension")}</p>
${also("See also", [["drawing-annot", "Notes, tolerances and symbols"], ["drawing-marks", "Centre marks and hole callouts"]])}
`,
    ru: `
${fig("drw-dims", "Размеры модели: собственные размеры детали вокруг видов, короткие ближе к контуру")}
<ul>
<li><b>Размер (D)</b>: «Размер» (D) работает как автоматический размер: щёлкните линию, окружность, две точки или две линии и разместите размер; сторона, куда уводите курсор, делает его горизонтальным, вертикальным или параллельным. Щёлкните текст размера, чтобы переместить его или задать допуск. На виде, где цилиндр виден сбоку, щёлкните по его очерковой линии (или по невидимой линии отверстия), чтобы поставить там его <b>диаметр</b>; второй щелчок по другой линии даёт расстояние между ними. Круглое ребро, видимое с торца (верх бобышки, конец вала), выбирается как линия, которой оно выглядит. Фаска на точёной детали на виде сбоку выбирается по её очерку: размер до торца даёт её угол, а тип Фаска — 2 × 45°. Размеры следуют за деталью при её изменении.</li>
<li><b>Размеры модели</b>: Вкладка «Обозначения» командной панели вставляет размеры самой детали (размеры модели), обозначения отверстий и примечания; центровые метки и осевые линии появляются сами. Размеры модели ставятся снаружи вида стопкой: короткие ближе к контуру, в 10 мм от него и через 8 мм на листе при любом масштабе, за уже стоящими размерами.</li>
<li><b>Цепные, от базы и координатные</b>: «Цепной размер», «Размеры от базы» и «Координатный размер» в меню «Размеры ▾» берут базовую точку (угол или центр окружности), а затем точку за точкой; каждый щелчок добавляет свой размер за пределами вида.</li>
<li><b>Дуги и фаски</b>: Выберите размер на дуге, чтобы показать длину дуги, или размер между двумя линиями, чтобы показать его как фаску (1 × 45°).</li>
<li><b>Допуски и отображение</b>: Допуск размера «Посадка» (например, H7 или g6) может показывать обозначение, его отклонения по ISO 286 или и то и другое; на панели видны предельные отклонения для этого размера. «Контрольный размер» (панель размера) обводит значение размера рамкой. «Отображение» в той же панели делает размер справочным (в скобках) или теоретическим (в рамке, без допуска). В стиле оформления можно задать число знаков у линейных и угловых размеров, если размер не задаёт своё (Авто убирает нули в конце). Там же задаётся допуск ± по умолчанию для линейных и для угловых размеров; собственный допуск размера или «Нет» заменяет его.</li>
<li><b>Стрелки, выносные линии и текст</b>: «Стрелки» вручную ставят стрелки линейного размера внутри или снаружи выносных линий. «Текст снизу» добавляет вторую строку под размерной линией (например, «2 МЕСТА»). «Выносные линии» скрывает первую, вторую или обе выносные линии линейного размера или размера длины дуги, а «Горизонтальный текст в разрыве размерной линии» держит текст линейного размера горизонтальным в разрыве его линии. У малого угла стрелки сами встают снаружи сектора, а «Стрелки» и «Выносные линии» работают и для углов. У любого размера могут быть свои <b>стрелки</b> (закрашенные, открытые, точки или засечки) вместо заданных для чертежа.</li>
<li><b>Радиус и диаметр</b>: Размер радиуса можно показать с изломом: линия не доходит до далёкого центра. Размер диаметра можно <b>отобразить</b> как линейный размер поперёк окружности, горизонтально или вертикально. У диаметра с текстом вне окружности стрелка <b>снаружи</b>: выноска доходит до окружности и не пересекает ни её, ни деталь (снимите флажок «Стрелка снаружи окружности», чтобы линия шла через всю окружность с двумя стрелками); у радиуса так тоже можно. «Выноска» в панели радиуса или диаметра пишет его на горизонтальной полке («С полкой», с <b>длиной полки</b>, которую можно ввести, или «Авто» — по длине текста), без полки («Прямая, без полки») или вдоль линии («Текст вдоль выноски»).</li>
<li><b>Двойные размеры</b> там же добавляют длину в дюймах в скобках после миллиметров, со своим числом знаков; отдельный размер переключается флажком «Двойной размер». Обозначения отверстий тоже следуют числу знаков по умолчанию и двойным размерам.</li>
</ul>
<p>${tryIt("drw:items", "Вставить размеры модели")} ${tryIt("drw:dim", "Начать размер")}</p>
${also("См. также", [["drawing-annot", "Заметки, допуски и знаки"], ["drawing-marks", "Центровые метки и обозначения отверстий"]])}
`,
  },
  {
    id: "drawing-annot", group: "drawings", title: ["Notes, tolerances and symbols", "Заметки, допуски и знаки"],
    keys: "note gtol geometric tolerance datum surface finish weld symbol datum target revision cloud sketch line заметка допуск формы база шероховатость сварной шов цель базы облако эскиз",
    en: `
${fig("drw-gtol", "The geometric tolerance dialog: pick the symbol, type the tolerance and datums, add modifiers where the cursor is")}
<ul>
<li><b>Tolerances, datums and surface finish</b>: The Annotation tab also has geometric tolerances (click an edge for the leader, or place the frame on its own; its dialog opens, as in other CAD apps: pick the symbol from the icons, type the tolerances and datums, press Ø, Ⓜ, Ⓛ and the other modifying symbols to put them where the cursor is, add frames; double-click a frame to edit it again; click a dimension, a hole callout or a note instead, or drag a free frame onto one, and the frame is attached under its text and moves with it), datum features (on an edge, on a dimension of a feature of size, or on a tolerance frame: click it first), surface finish (on an edge or a dimension's extension line, away from it with a leader, or free), Ctrl+C / Ctrl+V to copy the selected annotation to where the pointer is, a revision table at the top-right corner and general tables, all edited in the panel.</li>
<li><b>Tolerance frames</b>: A geometric tolerance frame can carry text above it (such as 2×) and below it. A tolerance frame's lower rows can be composite with the row above, and a frame with a leader can be marked all around; the parts list can show just one sub-assembly.</li>
<li><b>Datum features</b>: A datum feature can have an <b>Open triangle</b> and a <b>Bent leader</b> that leaves the edge square to it.</li>
<li><b>Surface finish</b>: A surface finish symbol can carry a second requirement, a lay symbol, a machining allowance and the all-around circle.</li>
<li><b>Notes</b>: A note can show a title block field with $PRP:"Material" (CAD app names such as PartNo, Description and Weight work too); Link to property in the note panel inserts one. Border in the note panel frames the text with a rectangle, a rounded frame or a circle; the leader starts on the frame. Justify centres the lines or sets them to the right, Leader end swaps the arrow for a dot or nothing, and Bent leader adds a short level shoulder at the text.</li>
<li><b>Weld symbols and datum targets</b>:<ul class="hp-sub">
<li><b>Weld symbol</b> (ISO 2553) points an arrow at the joint you click and draws the reference line: its dialog opens (also on a double-click): pick the arrow-side and other-side welds from the icons (fillet, square, V or bevel butt, plug, spot) with their size and length, all around, field weld and a tail note; a weld on the other side adds the dashed identification line.</li>
<li><b>Datum target</b> (ISO 5459) marks where a part rests on a datum: click a point on an edge, then place the frame circle with the target label (A1, A2… after the last datum letter) and, for an area, its size; select it to make it a point (a cross), a line (a cross on a phantom line) or a hatched area of the diameter you type.</li>
</ul></li>
<li><b>Revision clouds</b>: <b>Revision cloud</b> (Annotation tab) marks a changed area: click its corners, then the first corner again or Enter; it takes the last revision letter from the revision table.</li>
<li><b>Sketching on the sheet</b>: <b>Line</b>, <b>Rectangle</b>, <b>Circle</b> and <b>Polyline</b> (Sketch tab) sketch on the sheet itself: clicks snap to the model's corners and circle centres in a view and run horizontal or vertical when close to it; a polyline ends with Enter or closes on its first point. Line chains on from each end, and Rectangle and Circle stay on for the next one, until Esc (a double-click also ends a chain of lines). Select one to give it a line type (thin, visible, centre, hidden or phantom) or type its length, width and height, or diameter.</li>
<li><b>Side views of round parts</b>: On a side view of a round part, notes, datums, tolerances, surface finish, weld symbols, datum targets, balloons and hole callouts take the cylinder outlines, the faces seen edge-on and a hole's hidden lines, and their leaders end on the line you clicked.</li>
<li><b>Lost references</b>: An annotation whose edge disappears from the model is framed in orange.</li>
</ul>
<p>${tryIt("drw:note", "Add a note")} ${tryIt("drw:gtol", "Add a geometric tolerance")}</p>
${also("See also", [["drawing-dims", "Dimensions"], ["drawing-helpers", "Drawing helpers"]])}
`,
    ru: `
${fig("drw-gtol", "Окно допуска формы и расположения: выберите знак, введите допуск и базы, вставьте модификаторы в место курсора")}
<ul>
<li><b>Допуски, базы и шероховатость</b>: На вкладке «Обозначения» есть также допуски формы и расположения (щёлкните ребро для выноски или поставьте рамку отдельно; откроется окно, как в других САПР: выберите знак по значкам, введите допуски и базы, кнопками Ø, Ⓜ, Ⓛ и другими модификаторами вставьте их в место курсора, добавьте рамки; двойной щелчок по рамке открывает окно снова; щелчок по размеру, обозначению отверстия или примечанию (или перетаскивание свободной рамки на них) прикрепляет рамку под их текстом, и она перемещается вместе с ними), базы (на ребре, на размере элемента с размером или на рамке допуска: щёлкните его сначала), шероховатость (на ребре или выносной линии размера, на выноске или отдельно), Ctrl+C / Ctrl+V копируют выбранное обозначение туда, где указатель, таблица изменений в правом верхнем углу и обычные таблицы; всё правится на панели.</li>
<li><b>Рамки допусков</b>: У рамки допуска формы и расположения может быть текст над ней (например, 2×) и под ней. Нижние строки рамки допуска можно сделать составными с верхней, рамку с выноской отметить «по контуру», а перечень показать для одной подсборки.</li>
<li><b>Базы</b>: У обозначения базы может быть <b>Незакрашенный треугольник</b> и <b>Выноска с полкой</b>, выходящая из ребра под прямым углом.</li>
<li><b>Шероховатость</b>: Знак шероховатости может нести второе требование, знак направления неровностей, припуск на обработку и кружок «по контуру».</li>
<li><b>Заметки</b>: Примечание может показывать поле основной надписи через $PRP:"Material" (работают и имена из CAD-программ, например PartNo, Description и Weight); «Ссылка на свойство» на панели примечания вставляет такую ссылку. «Рамка» на панели примечания обводит текст прямоугольником, скруглённой рамкой или окружностью; выноска начинается от рамки. «Выравнивание» ставит строки по центру или по правому краю, «Конец выноски» заменяет стрелку точкой или убирает её, «Выноска с полкой» добавляет короткую горизонтальную полку у текста.</li>
<li><b>Сварные швы и цели баз</b>:<ul class="hp-sub">
<li><b>Обозначение сварного шва</b> (ISO 2553) направляет стрелку на щёлкнутое соединение и рисует полку: в открывшемся окне (оно же по двойному щелчку) значками задаются швы со стороны стрелки и с противоположной стороны (угловой, стыковой без скоса, V-образный, со скосом одной кромки, пробочный, точечный) с катетом и длиной, «по контуру», монтажный шов и примечание на хвосте; шов с противоположной стороны добавляет штриховую линию.</li>
<li><b>Цель базы</b> (ISO 5459) показывает, где деталь опирается на базу: щёлкните точку на ребре, затем поставьте круглую рамку с обозначением цели (A1, A2… после последней буквы базы) и, для участка, его размером; у выделенной цели можно выбрать точку (крестик), линию (крестик на штрихпунктирной линии) или заштрихованный участок заданного диаметра.</li>
</ul></li>
<li><b>Облака изменений</b>: <b>Облако изменений</b> (вкладка «Обозначения») отмечает изменённую область: щёлкните её углы, затем снова первый угол или Enter; облако берёт последнюю букву изменения из таблицы изменений.</li>
<li><b>Эскиз на листе</b>: <b>Отрезок</b>, <b>Прямоугольник</b>, <b>Окружность</b> и <b>Ломаная</b> (вкладка «Эскиз») рисуют прямо на листе: щелчки привязываются к углам и центрам окружностей модели на виде и выравниваются по горизонтали или вертикали, если близки к ним; ломаная завершается клавишей Enter или замыкается на первой точке. «Отрезок» продолжает цепочку от каждого конца, а «Прямоугольник» и «Окружность» остаются включены для следующего, пока не нажата Esc (двойной щелчок тоже завершает цепочку отрезков). У выделенного элемента можно выбрать тип линии (сплошная тонкая, основная, штрихпунктирная, штриховая или с двумя точками) и ввести длину, ширину и высоту или диаметр.</li>
<li><b>Виды сбоку круглых деталей</b>: На виде сбоку круглой детали заметки, базы, допуски, шероховатость, знаки сварки, базовые точки, позиции и выноски отверстий берут очерки цилиндров, грани, видимые с ребра, и невидимые линии отверстий, а их выноски заканчиваются на линии, по которой щёлкнули.</li>
<li><b>Потерянные ссылки</b>: Обозначение, у которого ребро исчезло из модели, обводится оранжевой рамкой.</li>
</ul>
<p>${tryIt("drw:note", "Добавить примечание")} ${tryIt("drw:gtol", "Добавить допуск формы")}</p>
${also("См. также", [["drawing-dims", "Размеры"], ["drawing-helpers", "Помощники на чертеже"]])}
`,
  },
  {
    id: "drawing-marks", group: "drawings", title: ["Centre marks and hole callouts", "Центровые метки и обозначения отверстий"],
    keys: "centerline centre mark bolt circle slot hole callout thread counterbore countersink осевая центр отверстие резьба зенковка цековка",
    en: `
<ul>
<li><b>Centrelines and centre marks</b>: <b>Centerline</b> adds a centreline between two parallel edges (halfway, over both) or through two points such as hole centres; <b>Center mark</b> puts a cross on a circle or an arc seen end-on (arcs get no automatic mark). Both follow the model; select one to change how far it runs past the geometry.</li>
<li><b>Drawn by themselves</b>: Holes of one size evenly spaced on a circle get a bolt circle: a centre-line circle (or an arc over a partial pattern) with a radial mark on each hole; untick Bolt circles in the view panel for plain crosses. A straight slot seen end-on gets a centreline along it and a centre line across each rounded end. An arc slot gets a centre-line arc through its end centres and a radial line across each end. Three or more holes of one size evenly spaced on a line get one centreline through them and a short line across each; untick Hole rows for plain crosses. Cones and tori seen from the side (a taper, a countersink, a groove) get a centreline on their axis, like cylinders. A whole sphere (a ball end, a knob) gets a centre cross from any side. A slot seen from the side gets the axis of each rounded end.</li>
<li><b>Hole callouts</b>: A hole callout on a model with no Hole feature (a STEP file, or a cut) reads the hole from its shape: how many holes of that size go in from the same side (4×), the counterbore (⌴ diameter and depth) or countersink (⌵ diameter × angle), and the depth or THRU. A cosmetic thread in the hole adds its size and length (M6-6H ↧10). A hole callout is placed with the text read from the hole; a double-click opens its dialog: keep the text read from the hole or write your own with the symbol buttons (Ø, ⌴, ⌵, ↧…), leave the number of holes out, add a line of text below.</li>
</ul>
<p>${tryIt("drw:hole", "Add a hole callout")} ${tryIt("drw:cline", "Add a centreline")}</p>
${also("See also", [["drawing-dims", "Dimensions"], ["hole", "Holes and threads"]])}
`,
    ru: `
<ul>
<li><b>Осевые линии и центровые метки</b>: <b>Осевая линия</b> проводит осевую между двумя параллельными кромками (посередине, по длине обеих) или через две точки, например центры отверстий; <b>Маркер центра</b> ставит перекрестие на окружности или дуге, видимой с торца (дуги автоматически не отмечаются). Оба следуют за моделью; у выбранного можно задать, насколько он выступает за контур.</li>
<li><b>Появляются сами</b>: Отверстия одного размера, равномерно расставленные по окружности, получают окружность центров: осевую окружность (или дугу над неполным рядом) с радиальной меткой на каждом отверстии; снимите флажок «Окружности центров отверстий» в панели вида, чтобы оставить простые перекрестья. Прямой паз, видимый с торца, получает осевую линию вдоль себя и поперечную осевую на каждом скруглённом конце. Дуговой паз получает осевую дугу через центры концов и радиальную осевую на каждом конце. Три и более отверстия одного размера, равномерно расположенные на прямой, получают общую осевую линию и короткую поперечную осевую на каждом; снимите флажок «Ряды отверстий», чтобы оставить обычные перекрестия. Конусы и торы, видимые сбоку (конус вала, зенковка, канавка), получают осевую линию по своей оси, как цилиндры. Целая сфера (шаровой конец, ручка) получает перекрестие в центре на любом виде. Паз на виде сбоку получает ось каждого скруглённого конца.</li>
<li><b>Обозначения отверстий</b>: Обозначение отверстия на модели без элемента «Отверстие» (файл STEP или вырез) читается по форме отверстия: сколько таких отверстий входит с той же стороны (4×), цековка (⌴ диаметр и глубина) или зенковка (⌵ диаметр × угол), глубина или СКВОЗН. Условная резьба в отверстии добавляет свой размер и длину (M6-6H ↧10). Обозначение отверстия ставится сразу с текстом, взятым из отверстия; двойной щелчок открывает его окно: оставьте текст, взятый из отверстия, или напишите свой кнопками символов (Ø, ⌴, ⌵, ↧…), уберите число отверстий, добавьте строку текста снизу.</li>
</ul>
<p>${tryIt("drw:hole", "Добавить обозначение отверстия")} ${tryIt("drw:cline", "Добавить осевую линию")}</p>
${also("См. также", [["drawing-dims", "Размеры"], ["hole", "Отверстия и резьба"]])}
`,
  },
  {
    id: "drawing-asm", group: "drawings", title: ["Assembly drawings and tables", "Чертежи сборок и таблицы"],
    keys: "assembly bom bill of materials parts list balloon hole table сборка спецификация позиция таблица отверстий",
    en: `
${fig("drw-bom", "An assembly drawing with its parts list and balloons placed by Auto balloon")}
<ul>
<li><b>Parts list and balloons</b>: New drawing with an assembly open draws the assembly: Tables ▾ Bill of materials puts its parts list on the title block (it follows the assembly), Balloon numbers a component you click with its item, and Auto balloon numbers every part in the selected view, clear of the dimensions and views already on the sheet. On a part drawing a balloon is item 1, as in other CAD apps. Select the parts list to switch it to Parts only (the parts inside sub-assemblies, each counted once); select a balloon to stack more items under it. Style in the balloon panel changes its outline: a circle split by a line with the quantity below, a triangle, a hexagon, a box or just an underline.</li>
<li><b>Hole table</b>: Tables ▾ Hole table takes an origin on a view and lists the view's holes with their X, Y and size, tagging each hole on the view.</li>
</ul>
<p>${tryIt("drw:bom", "Add a bill of materials")} ${tryIt("drw:auto", "Auto balloon")}</p>
${also("See also", [["drawing-views", "Section, detail and other views"], ["asm-start", "Start an assembly"]])}
`,
    ru: `
${fig("drw-bom", "Чертёж сборки со спецификацией и позициями, расставленными автоматически")}
<ul>
<li><b>Спецификация и позиции</b>: «Новый чертёж» при открытой сборке чертит сборку: «Таблицы ▾ → Спецификация» ставит её перечень над основной надписью (он следует за сборкой), «Позиция» нумерует щёлкнутый компонент по спецификации, а «Расставить позиции» нумерует все детали выбранного вида, в стороне от размеров и видов, уже стоящих на листе. На чертеже детали позиция получает номер 1, как в других CAD-программах. Выделите перечень, чтобы переключить его на «Только детали» (детали внутри подсборок, каждая один раз); выделите позицию, чтобы добавить под неё другие позиции стопкой. «Стиль» на панели позиции меняет её контур: круг с разделительной линией и количеством внизу, треугольник, шестиугольник, прямоугольник или только подчёркивание.</li>
<li><b>Таблица отверстий</b> в меню «Таблицы ▾» берёт начало координат на виде и перечисляет отверстия вида с координатами X, Y и размером, подписывая каждое отверстие на виде.</li>
</ul>
<p>${tryIt("drw:bom", "Добавить спецификацию")} ${tryIt("drw:auto", "Расставить позиции")}</p>
${also("См. также", [["drawing-views", "Разрезы, выносные и другие виды"], ["asm-start", "Начало работы со сборкой"]])}
`,
  },
  {
    id: "drawing-sheet", group: "drawings", title: ["Sheets, title blocks and export", "Листы, основные надписи и экспорт"],
    keys: "sheet title block property properties prpsheet configuration свойства свойство конфигурация gost format drafting style export pdf dxf svg png print лист основная надпись гост формат стиль оформления экспорт печать",
    en: `
<ul>
<li><b>Title blocks</b>: The sheet can take a GOST 2.104 title block. The GOST title block also takes the technical and standards control signatures and the letter. New title block… (sheet panel) lays out your own title block from the ISO one: cells, fields, labels and a logo; it is saved under My formats for other drawings and can be exported to share.</li>
<li><b>Fields from the model</b>: Title, part number, description, revision, author and material come from the part's or assembly's properties (Part properties, or Properties… on the assembly's root row) until you type a value in the sheet panel; clear the field and the model's value comes back. A configuration's own properties win over the part's, and Properties from view (sheet panel) picks which view's part and configuration the sheet reads; the first model view is the default. Custom properties such as Finish can go in a cell of your own title block (Field: Model property) or in a note as $PRPSHEET:"Finish". Mass, Volume, Density, Configuration and File name are always there.</li>
<li><b>Drafting style</b>: With nothing selected, Drafting style sets the drawing's text height, arrowheads, ISO 128 line group and the extension lines' gap and run past the dimension line.</li>
<li><b>Saving and exporting</b>: Save keeps a <code translate="no">.mcaddrw</code> file with the model inside; Export writes PDF (all sheets), SVG or DXF (one layer per line type), or prints at 1:1. Export also writes a 300 dpi PNG of the sheet. Export also writes DXF 2000 (AutoCAD 2000 format, for programs that no longer read R12) and a PDF of just the sheet you are on. <b>DWG (this sheet)</b> writes the same lines, text and layers as a DWG file (2000 format) for CAD apps that take DWG; dimensions arrive as lines and text, pictures and shaded faces are left out. <b>DWG (all sheets)</b> writes one file with a layout tab per sheet, named as the sheets; the model tab holds the sheet you are on.</li>
</ul>
<p>${tryIt("file:export", "Export the drawing…")}</p>
${also("See also", [["drawings", "Start a drawing"]])}
`,
    ru: `
<ul>
<li><b>Основные надписи</b>: Лист может получить основную надпись по ГОСТ 2.104. В основную надпись ГОСТ вписываются также технический контроль, нормоконтроль и литера. «Новая основная надпись…» (панель листа) позволяет разметить свою основную надпись на основе ISO: графы, поля, подписи и логотип; она сохраняется в «Моих форматах» для других чертежей, и её можно экспортировать.</li>
<li><b>Поля из модели</b>: Наименование, обозначение, описание, ревизия, автор и материал берутся из свойств детали или сборки («Свойства детали» или «Свойства…» на корневой строке сборки), пока вы не впишете значение на панели листа; очистите поле, и вернётся значение из модели. Свойства конфигурации важнее свойств детали, а «Свойства из вида» (панель листа) выбирает, деталь и конфигурацию какого вида читает лист; по умолчанию это первый вид модели. Пользовательские свойства, например Покрытие, можно поставить в графу своей основной надписи (Поле: «Свойство модели») или в примечание как $PRPSHEET:"Покрытие". Масса, объём, плотность, конфигурация и имя файла есть всегда.</li>
<li><b>Стиль оформления</b>: Когда ничего не выбрано, «Стиль оформления» задаёт высоту текста, вид стрелок, группу линий по ISO 128, а также зазор выносных линий и их выход за размерную для всего чертежа.</li>
<li><b>Сохранение и экспорт</b>: «Сохранить» записывает файл <code translate="no">.mcaddrw</code> вместе с моделью; «Экспорт» — PDF (все листы), SVG или DXF (по слою на тип линии) или печать в масштабе 1:1. «Экспорт» сохраняет лист в PNG 300 dpi. «Экспорт» также сохраняет DXF 2000 (формат AutoCAD 2000 для программ, которые уже не читают R12) и PDF только текущего листа. <b>DWG (этот лист)</b> записывает те же линии, текст и слои в файл DWG (формат 2000) для программ, которые принимают DWG; размеры приходят как линии и текст, картинки и тонированные грани не переносятся. <b>DWG (все листы)</b> записывает один файл с вкладкой на каждый лист под именами листов; на вкладке модели лежит текущий лист.</li>
</ul>
<p>${tryIt("file:export", "Экспортировать чертёж…")}</p>
${also("См. также", [["drawings", "Начало работы с чертежом"]])}
`,
  },
  {
    id: "drawing-helpers", group: "drawings", title: ["Drawing helpers", "Помощники на чертеже"],
    keys: "format painter align menu rename copy paste кисть формат выровнять меню переименовать копировать",
    en: `
<ul>
<li><b>Menus and keys</b>: Right-click a view, an annotation or a tree row for its menu (Rename, Delete, Edit annotation, Copy), or the empty sheet for Paste, Rename and Add sheet; F2 renames the selected view or sheet.</li>
<li><b>Helpers</b>: 🖌 in an annotation's properties is the format painter: click other annotations of the same kind to give them its decimals, tolerance, arrows and text style. ⇉ moves horizontal or vertical dimensions onto the selected one's line, and a view's properties space its dimensions evenly. While a dimension follows the pointer, small targets beside the view place it in line with the others. Right-click the sheet, a view or an annotation for its menu; F2 renames a view or sheet; <kbd>Ctrl</kbd>+<kbd>C</kbd> / <kbd>Ctrl</kbd>+<kbd>V</kbd> copy an annotation. A geometric tolerance frame attaches under a dimension, a hole callout or a note, and a datum or surface finish symbol onto a dimension or a frame.</li>
</ul>
${also("See also", [["drawing-annot", "Notes, tolerances and symbols"]])}
`,
    ru: `
<ul>
<li><b>Меню и клавиши</b>: Правый щелчок по виду, обозначению или строке дерева открывает меню (Переименовать, Удалить, Изменить обозначение, Копировать), по пустому листу: Вставить, Переименовать, Добавить лист; F2 переименовывает выбранный вид или лист.</li>
<li><b>Помощники</b>: 🖌 в свойствах обозначения копирует формат: щёлкайте другие обозначения того же вида, чтобы передать им число знаков, допуск, стрелки и стиль текста. ⇉ переносит горизонтальные или вертикальные размеры на линию выбранного, а свойства вида расставляют его размеры равномерно. Пока размер следует за указателем, маленькие мишени рядом с видом ставят его в ряд с остальными. Правый щелчок по листу, виду или обозначению открывает его меню; F2 переименовывает вид или лист; <kbd>Ctrl</kbd>+<kbd>C</kbd> / <kbd>Ctrl</kbd>+<kbd>V</kbd> копируют обозначение. Рамка допуска формы и расположения крепится под размером, выноской отверстия или заметкой, а знак базы или шероховатости — на размер или рамку.</li>
</ul>
${also("См. также", [["drawing-annot", "Заметки, допуски и знаки"]])}
`,
  },
];
