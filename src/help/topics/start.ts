// start: written for the new Help (pictures, Try it); older text carried over where it still fits.
import type { Topic } from "../types";
import { fig, tryIt, go, steps, tip, also } from "../h";

export const TOPICS: Topic[] = [
  {
    id: "welcome", group: "start", title: ["Welcome", "Добро пожаловать"],
    keys: "start begin intro начало введение",
    en: `
<p><b translate="no">MöbiusCAD</b> is a CAD app that runs in the browser (and as a desktop app on Linux). It opens 3D models and printed circuit boards, measures them, and lets you model parts, build assemblies, make drawings and run structural, thermal and flow analysis. Files are read and worked on on your computer: they never leave it.</p>
${fig("start-screen","The start screen: start a part, an assembly or the tutorial, or open a recent file")}
<h3>What you can do</h3>
<ul>
<li><b>View and measure</b> STEP, IGES, BREP, SLDPRT/SLDASM, STL, OBJ and 3MF files: ${go("smart-measure","Smart measure")}, ${go("section","sections")}, ${go("explode-mass","mass properties and export")}.</li>
<li><b>Model parts</b> from ${go("sketch-basics","sketches")} with ${go("extrude","extrude")}, ${go("revolve","revolve")}, ${go("fillet","fillets")}, ${go("hole","holes")}, ${go("sweep-loft","sweeps and lofts")}, ${go("sheetmetal","sheet metal")} and ${go("weldments","weldments")}.</li>
<li><b>Build assemblies</b> with ${go("mates","mates")}, the ${go("toolbox","Toolbox")} and ${go("motion","motion studies")}.</li>
<li><b>Make drawings</b> of parts and assemblies: ${go("drawings","views, dimensions, tables")}.</li>
<li><b>Keep versions</b> in a ${go("vault","vault")}.</li>
<li><b>Analyse</b>: ${go("structural","stresses")}, ${go("thermal","temperatures")} and ${go("flow","air and liquid flow")}.</li>
<li><b>Look at circuit boards</b>: ${go("pcb","Gerber and drill files")} and ${go("thermal-maps","board thermal maps")}.</li>
</ul>
<h3>First steps</h3>
${steps(["Open a file with <b>File ▸ Open</b> (Ctrl+O), or drop it onto the window.","Turn the view with the left mouse button and zoom with the wheel: see "+go("navigate","Moving the view")+".","Click an edge, hole or face: Smart measure shows its size at once.","Or start your own part with the "+go("tutorial","tutorial")+"."])}
${tryIt("file:open","Open a file")} ${tryIt("tutorial","Start the tutorial")}
${tip("Press <kbd>F1</kbd> anywhere to open the help page for what you are doing.")}
`,
    ru: `
<p><b translate="no">MöbiusCAD</b> — система САПР, работающая в браузере (и как приложение для Linux). Она открывает 3D-модели и печатные платы, измеряет их, позволяет моделировать детали, собирать сборки, делать чертежи и выполнять прочностной, тепловой и гидрогазодинамический анализ. Файлы читаются и обрабатываются на вашем компьютере и никуда не отправляются.</p>
${fig("start-screen","Начальный экран: начните деталь, сборку или обучение либо откройте недавний файл")}
<h3>Что можно делать</h3>
<ul>
<li><b>Смотреть и измерять</b> файлы STEP, IGES, BREP, SLDPRT/SLDASM, STL, OBJ и 3MF: ${go("smart-measure","умное измерение")}, ${go("section","сечения")}, ${go("explode-mass","массовые характеристики и экспорт")}.</li>
<li><b>Моделировать детали</b> из ${go("sketch-basics","эскизов")}: ${go("extrude","вытягивание")}, ${go("revolve","вращение")}, ${go("fillet","скругления")}, ${go("hole","отверстия")}, ${go("sweep-loft","кинематические и по сечениям")}, ${go("sheetmetal","листовой металл")} и ${go("weldments","сварные конструкции")}.</li>
<li><b>Собирать сборки</b> с ${go("mates","сопряжениями")}, ${go("toolbox","библиотекой Toolbox")} и ${go("motion","исследованиями движения")}.</li>
<li><b>Делать чертежи</b> деталей и сборок: ${go("drawings","виды, размеры, таблицы")}.</li>
<li><b>Хранить версии</b> в ${go("vault","хранилище")}.</li>
<li><b>Анализировать</b>: ${go("structural","напряжения")}, ${go("thermal","температуры")} и ${go("flow","течение воздуха и жидкости")}.</li>
<li><b>Смотреть печатные платы</b>: ${go("pcb","файлы Gerber и сверловки")} и ${go("thermal-maps","тепловые карты плат")}.</li>
</ul>
<h3>Первые шаги</h3>
${steps(["Откройте файл через <b>Файл ▸ Открыть</b> (Ctrl+O) или перетащите его в окно.","Поворачивайте вид левой кнопкой мыши и приближайте колесом: см. "+go("navigate","Управление видом")+".","Щёлкните ребро, отверстие или грань: умное измерение сразу покажет размер.","Или начните свою деталь с "+go("tutorial","обучения")+"."])}
${tryIt("file:open","Открыть файл")} ${tryIt("tutorial","Начать обучение")}
${tip("Нажмите <kbd>F1</kbd> в любом месте, чтобы открыть справку о том, что вы делаете.")}
`,
  },
  {
    id: "screen", group: "start", title: ["The screen", "Экран"],
    keys: "layout header panel status bar tabs интерфейс панель строка состояния вкладки",
    en: `
${fig("screen-parts","The parts of the screen, numbered as in the list below")}
<ul>
<li><b>Header</b>: the File menu, the open file's name and status, view controls, language (EN / RU), theme and this help.</li>
<li><b>Command bar</b> (3D model, under the header): one row of buttons for the tab picked below it. A model file shows <b>Evaluate</b> with every measuring tool; a part adds <b>Features</b>, <b>Sketch</b>, <b>Surfaces</b>, <b>Sheet Metal</b>, <b>Weldments</b> and <b>Simulation</b>, an assembly <b>Assembly</b>. Filter, Undo, Redo, Save and STEP sit at the right of the tabs. Entering a sketch shows the Sketch tab, leaving it Features. Keys work whatever tab is shown. The header keeps the display modes, projection, views and the <b>Display</b> menu (units, decimals, measurement colour, mesh quality, origin axes, ambient occlusion).</li>
<li><b>Left panel</b>: its tabs pick the page: <b>Features</b> (a part's history), <b>Study</b> (simulation studies and results), <b>Thermal</b> (a thermal map), <b>Tree</b> (the model tree, or the PCB layers), <b>Measures</b> (saved measurements) and <b>Vault</b>; only the tabs that apply are shown. Each tab has an icon and a short name; in a narrow panel only the open tab keeps its name, and hovering a tab shows its full name. Hide the panel with <kbd>Ctrl</kbd>+<kbd>[</kbd>.</li>
<li><b>Right panel</b>: its tabs at the top pick the page (Properties, Section, Explode, Mass, Export); the panel button in the header (in the desktop app, at the right end of the row of tabs) or <kbd>Ctrl</kbd>+<kbd>]</kbd> hides and shows it. On a phone, the PCB panels open from the bottom bar.</li>
<li><b>Status bar</b>: snapping options, the snapped point and its coordinates, what the current tool expects next, the size of what is selected (an edge's length, a face's area, or a count and sum), the units (click to change them) and, in a sketch, whether it is fully defined.</li>
<li><b>Document tabs</b> (bottom of the window): every part, assembly, drawing and model file you open or make gets a tab, so you can move between them with one click; each keeps its undo history, and comes back with the view and the selected row you left it with. A drawing tab shows the sheet over the model it was made from. A part or sub-assembly opened from an assembly gets a tab of its own beside the assembly's. The ✕ (or a middle click) closes a tab and asks first when it has unsaved changes. <b>New ▾ → Make assembly from part</b> puts the open part into a new assembly, and <b>Insert component</b> lists the parts open in other tabs.</li>
<li><b>Modify box</b>: double-click a sketch dimension, or double-click a face (or click a feature in the tree) and click one of its feature's dimensions or values (angle, radius, thickness, count…) shown on the model, to change it in a small box: ✓ or Enter keeps the value, ✕ or Esc goes back, ⟲ rebuilds with it, and ↑/↓ or the wheel step it by the increment in the small field at the right (Shift ×10, Alt ×0.1). A sketch dimension's name in the title can be retyped to rename it, and ⇄ reverses the direction of an extrude depth or other value that has one.</li>
<li><b>Panel sizes</b>: drag the inner edge of a side panel (or the top of the motion timeline) to resize it; double-click the edge for the default size. Dialogs resize from their corner. Sizes are remembered. The ✕ in a panel's title row hides it, and so does dragging its edge until it is very narrow; the button or key that hides it brings it back at the width it had.</li>
<li><b>Files panel</b>: a folder of your computer as a tree at the left edge of the window: see ${go("files","Opening files")}.</li>
</ul>
<p>The numbers in the picture: <b>1</b> File menu, <b>2</b> command bar, <b>3</b> left panel with the model tree, <b>4</b> view cube, <b>5</b> 3D view, <b>6</b> right panel, <b>7</b> status bar, <b>8</b> Help.</p>
<p>The right panel starts folded to a strip of icons, so the model gets the room. Click an icon to open its page; the button at the top right or <kbd>Ctrl+]</kbd> folds it again.</p>
${also("See also",[["navigate","Moving the view"],["tree-props","Model tree and properties"],["settings-lang","Settings and language"]])}
`,
    ru: `
${fig("screen-parts","Части экрана с номерами, как в списке ниже")}
<ul>
<li><b>Заголовок</b>: меню «Файл», имя и состояние открытого файла, управление видом, язык (EN / RU), тема и эта справка.</li>
<li><b>Панель команд</b> (3D-модель, под заголовком): один ряд кнопок вкладки, выбранной под ним. Для файла модели — <b>Анализ</b> со всеми инструментами измерения; у детали добавляются <b>Элементы</b>, <b>Эскиз</b>, <b>Поверхности</b>, <b>Листовой металл</b> и <b>Сварные конструкции</b>, у сборки — <b>Сборка</b>. Фильтр, Отменить, Повторить, Сохранить и STEP — справа от вкладок. При входе в эскиз открывается вкладка «Эскиз», при выходе — «Элементы». Клавиши работают при любой вкладке. В заголовке остаются режимы отображения, проекция, виды и меню <b>Отображение</b> (единицы, знаки, цвет измерений, качество сетки, оси начала координат, затенение).</li>
<li><b>Левая панель</b>: её вкладки выбирают страницу: <b>Элементы</b> (история детали), <b>Исследование</b> (расчётные исследования и результаты), <b>Тепловой</b> (тепловая карта), <b>Дерево</b> (дерево модели или слои платы), <b>Замеры</b> (сохранённые измерения) и <b>Хранилище</b>; показаны только нужные вкладки. У каждой вкладки есть значок и короткое имя; в узкой панели имя остаётся только у открытой, полное имя видно при наведении. Скрыть панель: <kbd>Ctrl</kbd>+<kbd>[</kbd>.</li>
<li><b>Правая панель</b>: вкладки вверху выбирают страницу (Свойства, Сечение, Разнести, Масса, Экспорт); кнопка панели в заголовке (в настольном приложении — справа в строке вкладок) или <kbd>Ctrl</kbd>+<kbd>]</kbd> скрывает и показывает её. На телефоне панели PCB открываются из нижней строки.</li>
<li><b>Строка состояния</b>: настройки привязки, найденная точка и её координаты, что ждёт текущий инструмент, размер выбранного (длина ребра, площадь грани или число и сумма), единицы (щелчок меняет их) и, в эскизе, определён ли он полностью.</li>
<li><b>Вкладки документов</b> (внизу окна): у каждой открытой или созданной детали, сборки, чертежа и файла модели есть вкладка, между ними можно переходить одним щелчком; у каждой своя история отмен, и каждая открывается с тем же видом и выбранной строкой, с которыми вы её оставили. Деталь или подсборка, открытая из сборки, получает свою вкладку рядом со вкладкой сборки. Вкладка чертежа показывает лист поверх модели, по которой он сделан. ✕ (или щелчок средней кнопкой) закрывает вкладку и спрашивает, если есть несохранённые изменения. <b>Новый ▾ → Сборка из детали</b> помещает открытую деталь в новую сборку, а <b>Вставить компонент</b> предлагает детали, открытые на других вкладках.</li>
<li><b>Окно изменения размера</b>: дважды щёлкните размер эскиза, или дважды щёлкните грань (или щёлкните элемент в дереве) и затем размер или значение её элемента (угол, радиус, толщина, число экземпляров…), показанные на модели, чтобы изменить его в маленьком окне: ✓ или Enter сохраняет значение, ✕ или Esc возвращает прежнее, ⟲ перестраивает модель с ним, а ↑/↓ или колесо меняют его шагами (Shift ×10, Alt ×0,1). Шаг задаётся в маленьком поле справа; имя размера эскиза в заголовке можно изменить, а ⇄ меняет направление глубины вытягивания или другого значения с направлением.</li>
<li><b>Размеры панелей</b>: перетащите внутренний край боковой панели (или верх шкалы исследования движения), чтобы изменить её размер; двойной щелчок по краю возвращает размер по умолчанию. Диалоги меняют размер за угол. Размеры запоминаются. ✕ в строке заголовка панели скрывает её, как и перетаскивание края, пока панель не станет совсем узкой; та же кнопка или клавиша возвращает её с прежней шириной.</li>
<li><b>Панель файлов</b>: папка компьютера в виде дерева у левого края окна: см. ${go("files","Открытие файлов")}.</li>
</ul>
<p>Номера на рисунке: <b>1</b> меню «Файл», <b>2</b> панель команд, <b>3</b> левая панель с деревом модели, <b>4</b> куб видов, <b>5</b> 3D-вид, <b>6</b> правая панель, <b>7</b> строка состояния, <b>8</b> справка.</p>
<p>Правая панель сначала свёрнута в полосу значков, чтобы модели было больше места. Щёлкните значок, чтобы открыть его страницу; кнопка справа вверху или <kbd>Ctrl+]</kbd> сворачивает её снова.</p>
${also("См. также",[["navigate","Управление видом"],["tree-props","Дерево модели и свойства"],["settings-lang","Настройки и язык"]])}
`,
  },
  {
    id: "files", group: "start", title: ["Opening files", "Открытие файлов"],
    keys: "open import formats step iges stl gerber folder tree explorer files panel открыть импорт форматы папка дерево проводник",
    en: `
<p>Open files with <b>File ▸ Open</b> (Ctrl+O), by dropping them onto the window, or from <b>Recent</b> on the start screen and in the File menu. Several files can be opened at once; each becomes a tab at the bottom of the window.</p>
${tryIt("file:open","Open a file")}
<h3>A folder as a tree</h3>
${steps(["Choose <b>File ▸ Open folder…</b> and pick a folder. Its files show in the <b>Files</b> panel at the left edge, beside parts, assemblies, drawings and boards.","Click a folder to unfold it. Type in the filter to find a file in any folder below.","Double-click a file to open it, or press <kbd>Enter</kbd> or the <b>Open</b> button in its row. Drag a part or a STEP file onto an open assembly to insert it as a component."])}
${tryIt("file:open-folder","Open a folder")}
<ul>
<li>Files that are open are bold with a dot; opening one again shows its tab. Save (<kbd>Ctrl</kbd>+<kbd>S</kbd>) writes back into the folder.</li>
<li>A board layer opens with the other layers of its folder, and an assembly finds its part files.</li>
<li>Only files MöbiusCAD opens are listed; <b>Show all</b> at the bottom lists the others too. Click the folder's name for other folders.</li>
<li>The folder button or <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>[</kbd> hides and shows the panel; drag its edge to resize it. The folder comes back at the next start; a browser may ask for access to it again.</li>
<li>Firefox and Safari give a page no lasting access to a folder: there it is read once, and Save downloads the file.</li>
</ul>
<h3>Formats</h3>
<ul>
<li><b>File ▸ Open</b> (<kbd>Ctrl</kbd>+<kbd>O</kbd>) or drag files onto the window. The <b>File</b> button at the left of the header also has New, Save, Save as, Save all, Pack and Go, Export, Print, Open drawing, Vault and the recent documents.</li>
<li><b>3D models</b>: STEP (AP203, AP214, AP242), IGES and BREP. The mesh quality (Draft, Normal, Fine) in the <b>Display</b> menu applies to the next file you open.</li>
<li><b>SLDPRT / SLDASM</b>: parts (.sldprt) and assemblies (.sldasm), read as exact geometry, so every tool and STEP export work on them. Drop an assembly together with its part files, or drag its whole folder; parts that are missing are named and left out. If a file has no readable geometry, its own preview picture is shown instead.</li>
<li><b>Mesh files</b>: STL, OBJ and 3MF. They hold only triangles, so MöbiusCAD groups them into flat and curved faces first; holes, cylinders and spheres are still recognised. Sizes are read as millimetres. <b>File ▸ Make part from model</b> turns the mesh into a part: holes in the mesh are filled and triangles facing the wrong way turned, so a closed mesh becomes a solid you can edit and export as STEP. Round holes, bosses and countersinks come back as exact cylinders and cones; fillets, spheres and free-form shapes stay faceted.</li>
<li><b>PCBs</b>: Gerber RS-274X / X2 layers, Excellon drill files, or a .zip with a whole set. Open several files at once to see them as one board.</li>
</ul>
<h3>The app's own files</h3>
<ul>
<li><b>.mcadprt</b> part, <b>.mcadasm</b> assembly, <b>.mcaddrw</b> drawing: see ${go("part-files","Part files and snapshots")}, ${go("asm-files","Part files and links")}.</li>
<li><b>.mcadres</b> analysis results saved beside a model.</li>
<li><b>.mcadblk</b> sketch blocks, <b>.mcadvault</b> folders: see ${go("sketch-more","Blocks")} and ${go("vault","Vault")}.</li>
</ul>
${tip("Big STEP files are read in pieces on several processor cores at once, and the result is kept in the browser, so the second opening is quick.")}
`,
    ru: `
<p>Открывайте файлы через <b>Файл ▸ Открыть</b> (Ctrl+O), перетаскиванием в окно или из списка <b>Недавние</b> на начальном экране и в меню «Файл». Можно открыть несколько файлов сразу; каждый становится вкладкой внизу окна.</p>
${tryIt("file:open","Открыть файл")}
<h3>Папка в виде дерева</h3>
${steps(["Выберите <b>Файл ▸ Открыть папку…</b> и укажите папку. Её файлы появятся на панели <b>Файлы</b> у левого края, рядом с деталями, сборками, чертежами и платами.","Щёлкните папку, чтобы развернуть её. Введите имя в фильтр, чтобы найти файл в любой вложенной папке.","Дважды щёлкните файл, чтобы открыть его, либо нажмите <kbd>Enter</kbd> или кнопку <b>Открыть</b> в его строке. Перетащите деталь или файл STEP на открытую сборку, чтобы вставить его как компонент."])}
${tryIt("file:open-folder","Открыть папку")}
<ul>
<li>Открытые файлы выделены жирным и точкой; повторное открытие показывает вкладку файла. «Сохранить» (<kbd>Ctrl</kbd>+<kbd>S</kbd>) записывает файл обратно в папку.</li>
<li>Слой платы открывается вместе с остальными слоями из его папки, а сборка находит файлы своих деталей.</li>
<li>Показаны только файлы, которые открывает MöbiusCAD; <b>Показать все</b> внизу добавляет остальные. Щёлкните имя папки, чтобы выбрать другую.</li>
<li>Кнопка с папкой или <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>[</kbd> скрывает и показывает панель; ширину меняет её край. При следующем запуске папка откроется снова; браузер может ещё раз спросить доступ.</li>
<li>Firefox и Safari не дают странице постоянного доступа к папке: там она читается один раз, а «Сохранить» скачивает файл.</li>
</ul>
<h3>Форматы</h3>
<ul>
<li><b>Файл ▸ Открыть</b> (<kbd>Ctrl</kbd>+<kbd>O</kbd>) или перетащите файлы в окно. В меню кнопки <b>Файл</b> слева в заголовке также есть «Создать», «Сохранить», «Сохранить как», «Сохранить все», «Упаковать», «Экспорт», «Печать», «Открыть чертёж», «Хранилище» и последние документы.</li>
<li><b>3D-модели</b>: STEP (AP203, AP214, AP242), IGES и BREP. Качество сетки (черновое, обычное, точное) в меню <b>Отображение</b> применяется к следующему открытому файлу.</li>
<li><b>SLDPRT / SLDASM</b>: детали (.sldprt) и сборки (.sldasm) читаются как точная геометрия, поэтому с ними работают все инструменты и экспорт в STEP. Перетащите сборку вместе с файлами деталей или целую папку; недостающие детали перечисляются и пропускаются. Если в файле нет читаемой геометрии, показывается его собственная миниатюра.</li>
<li><b>Сеточные файлы</b>: STL, OBJ и 3MF. В них только треугольники, поэтому MöbiusCAD сначала собирает их в плоские и кривые грани; отверстия, цилиндры и сферы всё равно распознаются. Размеры читаются в миллиметрах. <b>Файл ▸ Деталь из модели</b> делает из сетки деталь: дыры в сетке заполняются, а повёрнутые не туда треугольники разворачиваются, так что замкнутая сетка становится телом, которое можно править и сохранить в STEP. Круглые отверстия, бобышки и зенковки становятся точными цилиндрами и конусами; скругления, сферы и поверхности свободной формы остаются из плоских граней.</li>
<li><b>Печатные платы</b>: слои Gerber RS-274X / X2, файлы сверловки Excellon или .zip с полным комплектом. Откройте несколько файлов сразу, чтобы увидеть их как одну плату.</li>
</ul>
<h3>Собственные файлы приложения</h3>
<ul>
<li><b>.mcadprt</b> деталь, <b>.mcadasm</b> сборка, <b>.mcaddrw</b> чертёж: см. ${go("part-files","Файлы деталей и снимки")}, ${go("asm-files","Файлы деталей и связи")}.</li>
<li><b>.mcadres</b> результаты анализа рядом с моделью.</li>
<li><b>.mcadblk</b> блоки эскиза, <b>.mcadvault</b> папки хранилища: см. ${go("sketch-more","Блоки")} и ${go("vault","Хранилище")}.</li>
</ul>
${tip("Большие файлы STEP читаются по частям на нескольких ядрах процессора сразу, а результат сохраняется в браузере, поэтому повторное открытие быстрое.")}
`,
  },
  {
    id: "tutorial", group: "start", title: ["Tutorial: your first part", "Обучение: первая деталь"],
    keys: "learn guide bracket учебник кронштейн",
    en: `
<p>The tutorial models a small bracket in ten steps. A panel on the right lists the steps and ticks each one as you do it, so you can work at your own pace and look things up in Help along the way.</p>
${steps(["Click <b>Tutorial</b> on the start screen (or the button below).","Follow the step marked in the panel: it says which command to use and what to click.","When a step is ticked, the next one is shown. Close the panel at any time; the part stays."])}
${tryIt("tutorial","Start the tutorial")}
${also("Next",[["sketch-basics","Sketch basics"],["extrude","Extrude and cut"],["fillet","Fillet and chamfer"]])}
`,
    ru: `
<p>Обучение за десять шагов строит небольшой кронштейн. Панель справа перечисляет шаги и отмечает каждый выполненный, так что можно работать в своём темпе и заглядывать в справку.</p>
${steps(["Нажмите <b>Обучение</b> на начальном экране (или кнопку ниже).","Выполняйте отмеченный на панели шаг: там написано, какую команду взять и что щёлкнуть.","Когда шаг отмечен, показывается следующий. Панель можно закрыть в любой момент; деталь останется."])}
${tryIt("tutorial","Начать обучение")}
${also("Дальше",[["sketch-basics","Основы эскиза"],["extrude","Вытягивание и вырез"],["fillet","Скругление и фаска"]])}
`,
  },
  {
    id: "settings-lang", group: "start", title: ["Settings and language", "Настройки и язык"],
    keys: "preferences options units theme dark russian english параметры единицы тема",
    en: `
<ul>
<li><b>Settings</b> (the ⚙ button in the header, File ▸ Settings… or Ctrl+,; in a sketch also ⚙ Settings on the quick bar): every lasting choice in one window. Pick a category on the left or type in <b>Search settings</b> to see the matching ones from all categories, with a count beside each.<ul class="hp-sub">
<li><b>General</b>: language, theme, first-use tips and how often unsaved work is kept for recovery.</li>
<li><b>Units</b>: units, decimals and the ↑/↓ and spin arrow steps.</li>
<li><b>View and performance</b>: the on-screen image quality of parts (Coarse rebuilds faster, the exact geometry stays the same) and the mesh of opened STEP, IGES and BREP files.</li>
<li><b>Mouse</b>: the middle button (pan, or rotate as in other CAD apps), the wheel zoom direction and mouse gestures.</li>
<li><b>Modelling</b>:</li>
<li><b>Verification on rebuild</b> (each feature's body is checked and a warning names a feature that leaves it invalid).</li>
<li><b>Sketch</b>: rotate to the sketch plane, relation glyphs, shaded regions, automatic relations, model snapping, dimensions on new curves and slots, which snaps are on, the grid, and a legend of the sketch colours.</li>
<li><b>Reset page</b> and <b>Reset all</b> fill in the defaults; OK stores, Cancel or Esc leaves everything as it was. The sketch quick bar keeps Grid, Snap to grid, Inferences, Add dimensions and Shade as one-click toggles.</li>
</ul></li>
</ul>
${tryIt("settings","Open Settings")}
<h3>Language</h3>
<p>The <b>EN / RU</b> button in the header switches the interface between English and Russian; the choice is remembered. PDF reports and CSV / JSON exports stay in English so they read the same everywhere.</p>
<h3>Theme</h3>
<p>The ☀ / ☾ button in the header switches between the light and the dark theme; the first time it follows your system.</p>
${also("See also",[["keys","Keyboard and mouse"]])}
`,
    ru: `
<p><b>Параметры</b> (кнопка ⚙ в заголовке, Файл ▸ Параметры… или Ctrl+,; в эскизе также ⚙ «Параметры» на панели быстрого доступа): все постоянные параметры в одном окне. Выберите раздел слева или введите текст в <b>Поиск параметров</b>, чтобы увидеть подходящие параметры из всех разделов, с их числом у каждого.</p>
<ul class="hp-pts">
<li><b>Общие</b>: язык, тема, подсказки и частота сохранения несохранённой работы для восстановления.</li>
<li><b>Единицы</b>: единицы, знаки после запятой и шаг ↑/↓ и стрелок полей.</li>
<li><b>Вид и быстродействие</b>: качество изображения деталей на экране (грубое перестраивается быстрее, точная геометрия не меняется) и сетка открываемых файлов STEP, IGES и BREP.</li>
<li><b>Мышь</b>: средняя кнопка (сдвиг или поворот, как в CAD-программах), направление масштаба колесом и жесты мыши.</li>
<li><b>Моделирование</b>:</li>
<li><b>Проверка при перестроении</b> (тело проверяется после каждого элемента, и предупреждение называет элемент, после которого оно некорректно).</li>
<li><b>Эскиз</b>: поворот к плоскости эскиза, значки взаимосвязей, заливка областей, автоматические взаимосвязи, привязка к модели, размеры новых кривых и пазов, включённые привязки, сетка и легенда цветов эскиза.</li>
<li><b>Сбросить страницу</b> и <b>Сбросить всё</b> подставляют значения по умолчанию; OK сохраняет, «Отмена» или Esc оставляют всё как было. Панель быстрого доступа эскиза сохраняет переключатели «Сетка», «Привязка к сетке», «Автосвязи», «Добавить размеры» и «Заливка».</li>
</ul>
${tryIt("settings","Открыть настройки")}
<h3>Язык</h3>
<p>Кнопка <b>EN / RU</b> в заголовке переключает интерфейс между английским и русским; выбор запоминается. PDF-отчёты и экспорт CSV / JSON остаются на английском, чтобы одинаково читаться везде.</p>
<h3>Тема</h3>
<p>Кнопка ☀ / ☾ в заголовке переключает светлую и тёмную тему; в первый раз она следует настройке системы.</p>
${also("См. также",[["keys","Клавиатура и мышь"]])}
`,
  },
];
