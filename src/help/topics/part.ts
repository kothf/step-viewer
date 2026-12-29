// Carried over from the old Help pages; rewritten topic by topic with pictures.
import type { Topic } from "../types";
import { fig, tryIt, steps, also } from "../h";

export const TOPICS: Topic[] = [
  {
    id: "part-start", group: "part", title: ["Start a part", "Начало работы с деталью"],
    en: `
${fig("part-screen", "The part screen: (1) the Features tree, (2) the commands, (3) the view")}
<p><b>New part</b> (the page icon next to Open, or on the start screen) starts a parametric part: sketches and features in a history you can edit at any time. The <b>Features</b> tab on the left lists them; the bar over the view holds the commands.</p>
<p><b>Tutorial: bracket in 10 steps</b> on the start screen opens a new part with a step list at the top of the right panel: a base, a wall, a fillet, a hole, chamfers and a material. Each step ticks itself when the part has it (undo unticks it), the next one shows what to click, and a click on any step shows its directions again; ✕ closes the list.</p>
<ul>
<li>The view shows the result while you type; ✓ or <kbd>Enter</kbd> keeps it, ✕ or <kbd>Esc</kbd> cancels.</li>
<li>Double-click the part name for its properties: part number, description, revision, material and colour. The mass panel then uses the material and lists the principal moments of inertia. <b>Override mass properties</b> enters the real mass and centre of mass of a purchased part.</li>
</ul>
${tryIt("tutorial", "Start the tutorial")}
`,
    ru: `
${fig("part-screen", "Экран детали: (1) дерево элементов, (2) команды, (3) вид")}
<p><b>Новая деталь</b> (значок страницы рядом с «Открыть» или на начальном экране) начинает параметрическую деталь: эскизы и элементы в истории, которую можно менять в любой момент. Они перечислены на вкладке <b>Элементы</b> слева; команды на панели над видом.</p>
<p><b>Урок: кронштейн за 10 шагов</b> на начальном экране открывает новую деталь со списком шагов вверху правой панели: основание, стенка, скругление, отверстие, фаски и материал. Шаг отмечается сам, когда в детали появляется нужное (отмена снимает отметку), следующий шаг подсказывает, что нажать, а щелчок по любому шагу снова показывает его указания; ✕ закрывает список.</p>
<ul>
<li>Вид показывает результат во время ввода; ✓ или <kbd>Enter</kbd> применяет, ✕ или <kbd>Esc</kbd> отменяет.</li>
<li>Двойной щелчок по имени детали открывает её свойства: обозначение, описание, ревизию, материал и цвет. Панель массы берёт этот материал и показывает главные моменты инерции. <b>Задать массовые характеристики вручную</b> позволяет ввести реальные массу и центр масс покупной детали.</li>
</ul>
${tryIt("tutorial", "Начать урок")}
`,
  },
  {
    id: "extrude", group: "part", title: ["Extrude and cut", "Вытягивание и вырез"],
    en: `
${fig("extrude-drag", "Drag the orange arrow to set the depth, then ✓")}
<ul>
<li><b>Extrude</b> and <b>Cut</b> use a closed sketch: blind depth, mid plane, through all or up to a face or plane, with a second direction and reverse. A cut goes into the material; <b>Flip side to cut</b> keeps what is inside the profile instead.</li>
<li>Drag the orange arrow on the model to set the depth with the mouse (Shift: finer steps). Select an extrude in the tree and drag its arrow to change it at once.</li>
<li><b>Extrude options</b>: end conditions Offset from surface (stop short of a face or plane) and, for cuts, Through all - both; Draft tapers the sides inward or outward; Thin feature makes a wall along the profile (inside, outside or centred) instead of a solid. Revolve has the same Thin feature, Direction 2 and Up to face or plane (a plane through the axis).</li>
<li><b>Selected Contours</b>: Extrude and Revolve can use some regions of a sketch only, and sketches whose lines cross or branch (a rectangle with a line across it, two overlapping circles). Click in the <b>Selected Contours</b> box, then click the regions in the view; a second click takes one off, and <b>Use all regions</b> goes back to the whole sketch. When the sketch has no plain closed outline, the box opens by itself. The region under the pointer lights up blue before you click, and <b>Planar Surface</b> takes Selected Contours too. Picked regions are filled orange for a boss and yellow, like the cut preview, for a cut, each with a darker outline.</li>
<li><b>Up to next</b> stops at the next face the profile meets (for a boss, it fills the gap up to the body). <b>Up to vertex</b> ends level with a vertex or reference point. <b>Start from</b> moves the start of an extrude off the sketch plane: by an offset, to a parallel face or plane, or level with a vertex.</li>
<li><b>Direction 2</b>: an extrude can go the other way too with its own end condition, as in other CAD apps: Blind, Through all, Up to next, Up to vertex, Up to face or plane, Offset from surface or Up to body, whatever Direction 1 uses (not with Mid plane). A blind Direction 2 has its own orange arrow to drag.</li>
<li><b>Draft for each direction</b>: a blind Direction 2 has its own Draft on/off, angle and Draft outward, as in other CAD apps. Each direction tapers away from the sketch plane on its own, so one side can be drafted and the other straight, or both at different angles.</li>
</ul>
${tryIt("cmd:extrude", "Open Extrude")}
`,
    ru: `
${fig("extrude-drag", "Тяните оранжевую стрелку, чтобы задать глубину, затем ✓")}
<ul>
<li><b>Вытягивание</b> и <b>Вырез</b> строятся по замкнутому эскизу: на глубину, от средней плоскости, насквозь или до грани или плоскости, со вторым направлением и обратным направлением. Вырез идёт в материал; <b>Сменить сторону выреза</b> оставляет то, что внутри контура.</li>
<li>Перетащите оранжевую стрелку на модели, чтобы задать глубину мышью (Shift: мельче шаг). Выберите вытягивание в дереве и тяните его стрелку, чтобы сразу изменить его.</li>
<li><b>Параметры вытягивания</b>: граничные условия «На расстоянии от поверхности» (не доходя до грани или плоскости) и, для вырезов, «Насквозь в обе стороны»; «Уклон» сужает или расширяет боковые грани; «Тонкостенный элемент» делает стенку вдоль контура (внутрь, наружу или по центру) вместо сплошного тела. У поворота есть такие же «Тонкостенный элемент», «Направление 2» и «До поверхности или плоскости» (плоскость через ось).</li>
<li><b>Выбранные контуры</b>: вытягивание и поворот могут брать только часть областей эскиза, в том числе эскиза с пересекающимися или ветвящимися линиями (прямоугольник с линией поперёк, два перекрывающихся круга). Щёлкните поле <b>Выбранные контуры</b>, затем области в окне; повторный щелчок снимает область, а <b>Использовать все области</b> возвращает весь эскиз. Если у эскиза нет простого замкнутого контура, поле открывается само. Область под указателем подсвечивается синим до щелчка, а <b>Плоская поверхность</b> тоже умеет выбранные контуры. Выбранные области залиты оранжевым для бобышки и жёлтым, как предпросмотр выреза, для выреза, каждая с более тёмным контуром.</li>
<li><b>До следующей</b> останавливается на следующей грани на пути профиля (бобышка заполняет зазор до тела). <b>До вершины</b> заканчивается на уровне вершины или вспомогательной точки. <b>Начать от</b> переносит начало вытягивания с плоскости эскиза: на смещение, на параллельную грань или плоскость или на уровень вершины.</li>
<li><b>Направление 2</b>: вытягивание может идти и в другую сторону со своим граничным условием, как в CAD-программах: «На заданное расстояние», «Насквозь», «До следующей», «До вершины», «До поверхности или плоскости», «На расстоянии от поверхности» или «До тела», что бы ни было в направлении 1 (кроме «От средней плоскости»). У направления 2 на заданное расстояние своя оранжевая стрелка.</li>
<li><b>Уклон для каждого направления</b>: у направления 2 на заданное расстояние свои «Уклон вкл/выкл», угол и «Уклон наружу», как в CAD-программах. Каждое направление сужается от плоскости эскиза само по себе: одна сторона может быть с уклоном, другая прямой, или обе с разными углами.</li>
</ul>
${tryIt("cmd:extrude", "Открыть вытягивание")}
`,
  },
  {
    id: "revolve", group: "part", title: ["Revolve", "Вращение"],
    en: `
<ul>
<li>A revolve has an orange grip at the end of its sweep: drag it round the axis to set the angle (1° steps, Shift: 0.1°). Its <b>axis</b> can be a line of the profile sketch, a line drawn on its own in another sketch (taken at once when there is one), a straight edge, an axis feature or X, Y or Z: pick it in the Axis list or click it in the view (a revolved surface too). While an Extrude or Revolve is open its sketches stay drawn, and clicking another sketch in the view makes it the profile. Linear and circular patterns take a sketch line as their direction or axis. A cut shows the material it removes as a see-through yellow body while it is open.</li>
<li><b>Revolve</b> turns a sketch around one of its lines (a construction line is taken first), by any angle.</li>
</ul>
${tryIt("cmd:revolve", "Open Revolve")}
`,
    ru: `
<ul>
<li>У вращения есть оранжевый маркер в конце дуги: тяните его вокруг оси, чтобы задать угол (шаг 1°, Shift: 0,1°). <b>Осью</b> может быть отрезок эскиза профиля, отрезок, нарисованный отдельно в другом эскизе (он берётся сразу, если такой есть), прямое ребро, элемент «Ось» или X, Y, Z: выберите её в списке «Ось» или щёлкните в окне (так же и у поверхности вращения). Пока открыто вытягивание или вращение, его эскизы видны, а щелчок по другому эскизу в окне делает его профилем. Линейный и круговой массивы берут отрезок эскиза как направление или ось. Вырез, пока он открыт, показывает удаляемый материал полупрозрачным жёлтым телом.</li>
<li><b>Вращение</b> поворачивает эскиз вокруг одного из его отрезков (сначала берётся вспомогательный) на любой угол.</li>
</ul>
${tryIt("cmd:revolve", "Открыть вращение")}
`,
  },
  {
    id: "fillet", group: "part", title: ["Fillet and chamfer", "Скругление и фаска"],
    en: `
${fig("fillet-edges", "Click the edges, type the radius, then ✓")}
<ul>
<li><b>Fillet</b> and <b>Chamfer</b>: click edges, or a face for all its edges (or pick an edge first), and set the size. A chamfer can use two distances or a distance and an angle; <b>Keep features that fit</b> skips edges a fillet cannot round.</li>
<li><b>Fillet type</b>: a <b>Face fillet</b> rounds the edges where face set 1 meets face set 2; a <b>Full round fillet</b> turns the centre faces between two parallel side faces into a half round touching both (pick side 1, centre, side 2).</li>
<li><b>Cross section</b> (edge fillets with one radius): <b>Conic</b> with a <b>Rho</b> from 0.05 to 0.95 (smaller is flatter, larger runs closer to the corner, 0.41 is about a circle), or <b>Curvature continuous</b>, which meets both faces with no jump in curvature so reflections run on smoothly. Both work on straight edges between flat faces.</li>
<li><b>Hold line</b>: in a face fillet, click the <b>Hold line</b> box, then an edge on one of the face sets. The fillet runs out to that edge, so the edge sets the radius and the Radius field goes.</li>
<li><b>Setback fillets</b>: in an edge fillet's <b>Setback parameters</b>, click the <b>Setback vertices</b> box, then near a corner where three or more of the filleted edges meet. The fillets stop the setback distance from the corner (twice the radius to start with; type another for each corner) and one smooth patch, tangent to the faces around it, blends the corner. Click the box again to go back to picking edges.</li>
<li><b>Chamfers and multi-thickness shell</b>: Chamfer has <b>Offset face</b> (both faces move in by the distance and the chamfer runs where they meet, so it stays even where the faces are not square) and <b>Vertex</b> (click an edge next to a corner of three straight edges; distances 1, 2 and 3 run along the clicked edge and then the other two). In Shell, click the box under <b>Multi-thickness settings</b>, then flat faces whose walls need their own thickness, and type each one in the list.</li>
</ul>
${tryIt("cmd:fillet", "Open Fillet")}
`,
    ru: `
${fig("fillet-edges", "Щёлкните рёбра, введите радиус, затем ✓")}
<ul>
<li><b>Скругление</b> и <b>Фаска</b>: щёлкайте рёбра или грань (все её рёбра) либо выберите ребро заранее и задайте размер. Фаска бывает с двумя расстояниями или с расстоянием и углом; <b>Сохранять подходящие</b> пропускает рёбра, которые скругление не может обработать.</li>
<li><b>Тип скругления</b>: <b>Скругление граней</b> скругляет рёбра, где набор граней 1 встречается с набором 2; <b>Полное скругление</b> превращает центральные грани между двумя параллельными боковыми в полукруг, касающийся обеих (выберите сторону 1, центр, сторону 2).</li>
<li><b>Сечение</b> (скругление рёбер одним радиусом): <b>Коническое сечение</b> (поле <b>Параметр Rho</b> от 0,05 до 0,95: меньше — площе, больше — ближе к углу, 0,41 — почти окружность) или <b>С непрерывной кривизной</b>: кривая встречает обе грани без скачка кривизны, и блики идут плавно. Оба работают на прямых рёбрах между плоскими гранями.</li>
<li><b>Линия удержания</b>: в скруглении граней нажмите на поле <b>Линия удержания</b>, затем на ребро одного из наборов граней. Скругление доходит до этого ребра, поэтому радиус задаёт ребро, и поля радиуса нет.</li>
<li><b>Скругления с отступом</b>: в группе <b>Параметры отступа</b> скругления рёбер нажмите на поле <b>Вершины с отступом</b>, затем рядом с углом, где сходятся три или более скругляемых ребра. Скругления заканчиваются на расстоянии отступа от угла (сначала двойной радиус, для каждого угла можно ввести своё), а угол сглаживает одна гладкая поверхность, касательная к граням вокруг. Нажмите на поле ещё раз, чтобы вернуться к выбору рёбер.</li>
<li><b>Фаски и оболочка разной толщины</b>: у фаски есть типы <b>Смещение грани</b> (обе грани смещаются внутрь на расстояние, фаска проходит там, где они встречаются, поэтому она ровная и там, где грани не под прямым углом) и <b>Вершина</b> (щёлкните ребро рядом с углом из трёх прямых рёбер; расстояния 1, 2 и 3 откладываются по этому ребру, затем по двум другим). В оболочке щёлкните поле в разделе <b>Параметры разной толщины</b>, затем плоские грани, стенкам которых нужна своя толщина, и введите каждую в списке.</li>
</ul>
${tryIt("cmd:fillet", "Открыть скругление")}
`,
  },
  {
    id: "shell-draft", group: "part", title: ["Shell and draft", "Оболочка и уклон"],
    en: `
<ul>
<li><b>Shell</b> hollows the body to a wall thickness; click the faces to leave open, or none for a closed hollow body.<ul class="hp-sub">
<li><b>Shell outward</b> grows the walls out of the body and keeps the outer corners sharp.</li>
<li><b>Linear pattern</b>, <b>Circular pattern</b> and <b>Mirror</b> (under the pattern ▾ button) copy features: click a face of a hole or boss (or its row in the tree), then an edge, face or axis for the direction, or a plane for the mirror. While a linear pattern is open, orange arrows show each direction: drag one to change the spacing, click it to reverse that direction. Copies that miss the body are skipped with a warning; to leave instances out, click the Instances to skip box and then their dots in the view (or type their numbers). A linear pattern can reach a distance, or stop short of a picked plane or flat face (Up to reference, with an offset), instead of using a spacing, and copy only the seed in direction 2; a circular pattern can also turn copies the other way (Direction 2).</li>
</ul></li>
<li><b>Draft</b>: pick the neutral plane (a flat face or a plane), then the faces to taper, and type the angle. The faces keep their size where they cross the neutral plane; Reverse direction tapers them the other way.</li>
<li><b>Draft and loft options</b>: Draft has a <b>Parting line</b> type: pick the direction of pull, then the edges of the parting line, and the face on one side of each tapers from it (<b>Other face</b> drafts the far side). A rib normal to its sketch can have a <b>Draft</b> that narrows it away from the sketch, or widens it with <b>Draft outward</b>. A loft can start and end <b>Normal to profile</b>; the tangent length sets how far that pull reaches.</li>
</ul>
${tryIt("cmd:shell", "Open Shell")}
`,
    ru: `
<ul>
<li><b>Оболочка</b> делает тело полым с заданной толщиной стенки; щёлкните грани, которые останутся открытыми, или ни одной для замкнутого полого тела.<ul class="hp-sub">
<li><b>Оболочка наружу</b> наращивает стенки снаружи тела и оставляет внешние углы острыми.</li>
<li><b>Линейный массив</b>, <b>Круговой массив</b> и <b>Зеркальное отражение</b> (кнопка массива ▾) копируют элементы: щёлкните грань отверстия или бобышки (или строку в дереве), затем ребро, грань или ось для направления либо плоскость для отражения. Пока открыт линейный массив, оранжевые стрелки показывают направления: перетащите стрелку, чтобы изменить шаг, щёлкните, чтобы направить в обратную сторону. Копии вне тела пропускаются с предупреждением; чтобы убрать экземпляры, щёлкните поле «Пропускаемые экземпляры», затем их точки на модели (или введите номера). Линейный массив может задаваться расстоянием до последнего экземпляра или остановкой перед выбранной плоскостью или плоской гранью («До ссылки», со смещением) вместо шага и копировать во втором направлении только исходный элемент; круговой массив может поворачивать копии и в другую сторону (направление 2).</li>
</ul></li>
<li><b>Уклон</b>: выберите нейтральную плоскость (плоскую грань или плоскость), затем грани и введите угол. Грани сохраняют размер там, где пересекают нейтральную плоскость; «Обратное направление» наклоняет их в другую сторону.</li>
<li><b>Уклоны и лофты</b>: у уклона есть тип <b>Линия разъёма</b>: выберите направление извлечения, затем рёбра линии разъёма, и грань с одной стороны каждого ребра получит уклон от него (<b>Другая грань</b> делает уклон с другой стороны). У ребра жёсткости, перпендикулярного эскизу, может быть <b>уклон</b>, сужающий его от эскиза, или расширяющий с <b>уклоном наружу</b>. Лофт может начинаться и заканчиваться <b>перпендикулярно профилю</b>; длина касательной задаёт, как далеко действует это условие.</li>
</ul>
${tryIt("cmd:shell", "Открыть оболочку")}
`,
  },
  {
    id: "hole", group: "part", title: ["Holes and threads", "Отверстия и резьба"],
    en: `
${fig("hole-place", "Click a face, place the centres as points, then ✓")}
<ul>
<li><b>Hole</b>: click a flat face: the hole's own position sketch opens on it with the Point tool; place the centres as points and dimension them as in any sketch. The holes preview as you go, and ✓ makes them. <b>Type</b> and <b>Positions</b> at the top of the panel switch between the hole's size and its places at any time. Only sketch points become holes, so lines drawn there can dimension them. A sketch of points drawn just before Hole is taken by itself; another one can be picked in the tree or by a click on one of its points. Pick Simple, Counterbore, Countersink or Tapped and an ISO size (M2–M24) to fill the sizes, or type your own. Tapped holes are drilled at the tap drill size and show a dashed cosmetic thread. <b>Heat-set insert</b> (M2–M8) makes the straight, flat-bottomed hole that common brass inserts for 3D-printed plastic ask for, 1 mm deeper than the insert, and tells you the least wall to leave around it. On a reference plane in the air (say, one tangent to a shaft) tick <b>Reverse direction</b> under End condition when the holes should run the other way.</li>
</ul>
<p><b>Hole command</b>: the panel has <b>Type</b> and <b>Positions</b> tabs (clicks in the view place holes from either), picture buttons for the hole types, a half-section picture of the hole drawn to scale and the callout it will get on a drawing, both following your values; Favourites fold away.</p>
<ul class="hp-pts">
<li><b>Standard</b> picks ISO metric (M1.6–M64), ISO metric fine, ANSI inch UNC or UNF; counterbores and countersinks can be sized for the <b>Screw type</b> (ISO 4762, DIN 7984, ISO 7380, ISO 1207; ISO 10642, ISO 2009 / 7046).</li>
<li><b>Options</b>: head clearance and near side, under head and far side countersinks. End conditions add Up to vertex and Offset from surface, and a blind hole's <b>Drill angle</b>. Tapped holes take a <b>Thread class</b> (6H, 2B…), a <b>Thread display</b> (cosmetic, Remove thread or none) and, when not blind, a <b>Thread end</b> (Blind or Through all); a blind tap drill always runs deeper than the thread.</li>
<li><b>Tapered tap</b> cuts NPT and Rc / BSPT pipe threads as a 1:16 cone.</li>
<li><b>Slot type</b> makes a straight, counterbored or countersunk slot.</li>
<li><b>Captive screw</b> makes a hole for a screw held in its cover by a thread or a retaining ring, with room for a retracted screw.</li>
<li><b>Advanced hole</b> stacks counterbore, countersink, straight and tapped elements from the near face and the far face. With the hole open, a click on another face of the part (flat or curved) adds a hole square to that face there.</li>
</ul>
<ul>
<li><b>Holes and Up to body</b>: the hole command adds <b>Clearance hole</b>, <b>Counterdrill</b> (a larger drill to a depth with a cone at its bottom) and <b>Slot</b> (length and angle in the face) types, and the end conditions <b>Up to next</b> (through the first wall it meets) and <b>Up to face or plane</b>. Extrude has <b>Up to body</b>: pick any face of another body and the extrude stops where it meets it.</li>
<li><b>Cosmetic thread</b>: click a round edge of a hole or shaft; the nearest ISO size is filled in and the thread is drawn as dashed circles, without changing the geometry. Tick <b>Modelled (helical) thread</b> to cut the real thread form into the body (for 3D printing); with it, <b>Chamfer the thread ends</b> adds a 45° chamfer at each free end, as on a real screw or nut. In the Hole panel, Save as favourite keeps a hole definition to reuse.</li>
</ul>
${tryIt("cmd:hole", "Open Hole")}
`,
    ru: `
${fig("hole-place", "Щёлкните грань, поставьте центры точками, затем ✓")}
<ul>
<li><b>Отверстие</b> (мастер отверстий): щёлкните плоскую грань: на ней откроется собственный эскиз расположения отверстия с инструментом «Точка»; поставьте центры точками (образмерьте их, как в любом эскизе), и ✓ вернёт к отверстию с предварительным видом. Отверстиями становятся только точки эскиза, поэтому линии в нём могут служить для образмеривания. Точки даёт и существующий эскиз, выбранный до команды «Отверстие» или в дереве, пока открыта её панель. Выберите простое, с цековкой, с зенковкой или резьбовое и размер ISO (M2–M24) — размеры заполнятся сами, или введите свои. Резьбовые отверстия сверлятся под резьбу и показывают условную резьбу пунктиром. <b>Термовставка</b> (M2–M8) делает прямое отверстие с плоским дном под распространённые латунные вставки для печатного пластика, на 1 мм глубже вставки, и подсказывает наименьшую стенку вокруг. На справочной плоскости вне тела (например, касательной к валу) включите <b>Обратное направление</b> в группе «Граничное условие», если отверстия должны идти в другую сторону.</li>
</ul>
<p><b>Мастер отверстий</b>: у панели вкладки <b>Тип</b> и <b>Расположение</b> (щелчки в виде ставят отверстия с любой из них), кнопки типов с картинками, картинка отверстия в полуразрезе в масштабе и его обозначение на чертеже — обе следуют за значениями; «Избранное» сворачивается.</p>
<ul class="hp-pts">
<li><b>Стандарт</b>: ISO метрическая (M1,6–M64), ISO метрическая мелкая, дюймовая ANSI UNC или UNF; цековки и зенковки подбираются под <b>Тип винта</b> (ISO 4762, DIN 7984, ISO 7380, ISO 1207; ISO 10642, ISO 2009 / 7046).</li>
<li><b>Параметры</b>: зазор под головку и зенковки с ближней стороны, под головкой и с дальней стороны. В граничных условиях есть «До вершины» и «На расстоянии от поверхности», у глухого отверстия — <b>Угол сверла</b>. У резьбовых отверстий есть <b>Поле допуска резьбы</b> (6H, 2B…), <b>Изображение резьбы</b> (условная, «Удалить резьбу» или без неё) и, если отверстие не глухое, конец резьбы (глухая или насквозь); глухое отверстие под резьбу всегда сверлится глубже резьбы.</li>
<li><b>Коническая резьба</b> режет трубную резьбу NPT и Rc / BSPT конусом 1:16.</li>
<li><b>Тип паза</b> делает паз прямым, с цековкой или с зенковкой.</li>
<li><b>Невыпадающий винт</b> делает отверстие под винт, который держится в крышке резьбой или стопорным кольцом, с местом под поднятый винт.</li>
<li><b>Расширенное отверстие</b> собирается из цековок, зенковок, гладких и резьбовых участков от ближней и от дальней грани. Пока отверстие открыто, щелчок по другой грани детали (плоской или кривой) добавляет на ней отверстие, перпендикулярное грани.</li>
</ul>
<ul>
<li><b>Отверстия и «До тела»</b>: в команде «Отверстие» появились типы <b>Отверстие под крепёж</b>, <b>Ступенчатое сверление</b> (сверло большего диаметра на глубину, с конусом на дне) и <b>Паз</b> (длина и угол в плоскости грани), а также граничные условия <b>До следующей</b> (насквозь через первую встреченную стенку) и <b>До грани или плоскости</b>. У вытягивания есть <b>До тела</b>: выберите любую грань другого тела, и вытягивание остановится там, где встретит его.</li>
<li><b>Условное изображение резьбы</b>: щёлкните круглую кромку отверстия или вала; подставляется ближайший размер ISO, резьба показывается штриховыми окружностями без изменения геометрии. Отметьте <b>Моделированная (винтовая) резьба</b>, чтобы вырезать настоящий профиль резьбы в теле (для 3D-печати); вместе с ней <b>Фаска на концах резьбы</b> добавляет фаску 45° на каждом свободном конце, как у настоящего винта или гайки. В панели отверстия «Сохранить в избранное» запоминает определение отверстия для повторного использования.</li>
</ul>
${tryIt("cmd:hole", "Открыть отверстие")}
`,
  },
  {
    id: "pattern", group: "part", title: ["Patterns and mirror", "Массивы и зеркало"],
    en: `
<ul>
<li><b>Pattern options</b>: Linear, Circular and Mirror can copy <b>faces</b> (click all the faces of a boss or cut; the copies add or remove the same shape) or <b>bodies</b> (the copies become new bodies; Mirror can merge them with the originals) instead of features.<ul class="hp-sub">
<li><b>Sketch driven pattern</b> puts a copy at each point of a sketch you pick in the tree (not the ends of lines and arcs), moved from the seed's centroid or a reference point.</li>
<li><b>Table driven pattern</b> moves copies by X, Y offsets typed one row per copy, along the part's axes or a coordinate system.</li>
<li><b>Curve driven pattern</b> puts copies along a sketch curve, a helix or a 3D curve you pick in the tree, a spacing apart or spread equally over the curve.</li>
<li><b>Align to curve</b> turns each copy with the curve.</li>
<li><b>Fill pattern</b> covers a flat face with copies of a hole or a cut: pick the seed in the tree, then click the face. <b>Square</b> puts them in rows and columns, <b>Staggered</b> shifts every other row (60° gives equal triangles). The margin keeps copies clear of the face's edges and of holes already in it; click a red dot to leave that place out.</li>
</ul></li>
<li><b>Geometry pattern</b>: with the box on (the default), feature patterns and mirrors copy the seed's shape. Turn it off and each instance is built again where it lands, so an extrude up to a face stops at that face at every place, even where it is higher or lower than at the seed.</li>
</ul>
${tryIt("cmd:lpattern", "Open Linear pattern")}
`,
    ru: `
<ul>
<li><b>Параметры массивов</b>: линейный, круговой массив и зеркальное отражение могут копировать вместо элементов <b>грани</b> (щёлкните все грани бобышки или выреза; копии добавят или удалят такую же форму) или <b>тела</b> (копии станут новыми телами; зеркальное отражение может объединить их с исходными).<ul class="hp-sub">
<li><b>Массив, управляемый эскизом</b> ставит копию в каждую точку эскиза, выбранного в дереве (кроме концов отрезков и дуг), со смещением от центра тяжести исходного элемента или от базовой точки.</li>
<li><b>Массив, управляемый таблицей</b> смещает копии на X, Y, по строке на копию, вдоль осей детали или системы координат.</li>
<li><b>Массив по кривой</b> ставит копии вдоль кривой эскиза, спирали или 3D-кривой, выбранной в дереве, с заданным шагом или равномерно по всей кривой.</li>
<li><b>Выравнивать по кривой</b> поворачивает каждую копию вместе с кривой.</li>
<li><b>Массив заполнения</b> покрывает плоскую грань копиями отверстия или выреза: выберите исходный элемент в дереве, затем щёлкните грань. <b>Сетка</b> ставит их рядами и столбцами, <b>В шахматном порядке</b> сдвигает каждый второй ряд (60° даёт равные треугольники). Запас держит копии в стороне от краёв грани и уже имеющихся отверстий; щёлкните красную точку, чтобы пропустить это место.</li>
</ul></li>
<li><b>Геометрический массив</b>: если флажок установлен (по умолчанию), массивы и зеркальные отражения элементов копируют форму исходного элемента. Снимите его, и каждый экземпляр строится заново на своём месте, поэтому вытягивание до грани везде останавливается у этой грани, даже там, где она выше или ниже, чем у исходного элемента.</li>
</ul>
${tryIt("cmd:lpattern", "Открыть линейный массив")}
`,
  },
  {
    id: "refgeom", group: "part", title: ["Planes, axes and coordinate systems", "Плоскости, оси и системы координат"],
    en: `
<ul>
<li><b>Plane</b> makes a reference plane from up to three things: faces, straight or round edges, vertices, cylinders, axes and other planes, clicked in the view or the tree. Each gets a condition you can change:<ul class="hp-sub">
<li><b>Offset distance</b> from a face or plane: type it or drag the arrow. <b>Number of planes</b> makes several at equal steps.</li>
<li><b>At angle</b> to a face, about an edge or an axis (<b>Or an axis</b> has X, Y and Z).</li>
<li><b>Midway</b> between two faces or planes; <b>Tangent</b> to a cylinder; <b>Parallel</b>, <b>Perpendicular</b> and <b>Coincident</b> with what you pick.</li>
</ul></li>
<li><b>Work with planes</b>: drag a corner of the selected plane to resize it (<b>Size to the model</b> in its menu puts it back), and Ctrl+drag a plane in the view to pull an offset copy off it. Its row in the tree lights it up under the pointer. Sketch on it like on the standard planes.</li>
<li><b>Front, Top and Right</b> leave the view once the part has a body, so they do not cover it. A command that takes a plane brings them back, pointing at their row in the tree shows one, and the eye in its row keeps it on.</li>
<li><b>Plane ▾</b> also holds <b>Axis</b> (along a straight edge, the axis of a cylinder or cone, or where two planes meet) and <b>Point</b> (a vertex, an arc centre, the centre of a face or the midpoint of an edge). They follow the model when it changes; hide them from the row menu.</li>
<li><b>Coordinate system</b> (also under Plane ▾) takes an origin (a vertex or a reference point; the part origin if none), a Z direction and an X direction (edges, faces or axes; Y follows). Right-click it in the tree and choose <b>Use for measurements and export</b>: coordinates, ΔX/ΔY/ΔZ, the centre of mass and STL/OBJ/glTF exports are then given in it, and it follows the model when it changes.</li>
<li><b>Planes and sketch visibility</b>: the Top, Front and Right planes are drawn faintly in the view; click one (off the model) to select it and get Sketch and Normal to. Hide or show them, and any sketch, from the tree's right-click menu: a sketch used by a feature is hidden until you show it. <kbd>N</kbd> (or Normal to under the views) looks square at the selected flat face, plane or the open sketch; press it again for the other side. In the hole command, clicks snap to the origin and to model vertices, arc centres and midpoints on the face. Hovering a circle edge shows its centre, and a straight edge its midpoint, as a faint marker you can then pick. Cosmetic threads and tapped holes are shaded with a thread texture; tick Modelled (helical) thread in the thread's panel to cut the real thread into the part (for 3D printing). Measurements pinned in a part you are modelling are measured again after every change; one whose face or edge is gone is marked out of date.</li>
</ul>
${tryIt("cmd:plane", "Open Plane")}
`,
    ru: `
<ul>
<li><b>Плоскость</b> создаёт справочную плоскость по одной, двум или трём опорам: это грани, прямые или круглые рёбра, вершины, цилиндры, оси и другие плоскости, щёлкнутые в окне или в дереве. У каждой своё условие, его можно сменить:<ul class="hp-sub">
<li><b>Смещение на расстояние</b> от грани или плоскости: введите его или потяните стрелку. <b>Число плоскостей</b> создаёт несколько с равным шагом.</li>
<li><b>Под углом</b> к грани, вокруг ребра или оси (в поле <b>Или ось</b> есть X, Y и Z).</li>
<li><b>Посередине</b> между двумя гранями или плоскостями; <b>Касательность</b> к цилиндру; <b>Параллельность</b>, <b>Перпендикулярность</b> и <b>Совпадение</b> с тем, что вы укажете.</li>
</ul></li>
<li><b>Работа с плоскостями</b>: потяните угол выбранной плоскости, чтобы изменить её размер (<b>По размеру модели</b> в её меню возвращает прежний), а перетаскивание плоскости с Ctrl в окне снимает с неё смещённую копию. Строка в дереве подсвечивает плоскость под указателем. На ней можно рисовать эскиз, как на стандартных плоскостях.</li>
<li><b>Спереди, Сверху и Справа</b> уходят из вида, когда у детали появляется тело, чтобы не закрывать его. Команда, которой нужна плоскость, возвращает их, наведение на строку дерева показывает одну, а глаз в строке оставляет её в виде.</li>
<li>В меню <b>Плоскость ▾</b> есть также <b>Ось</b> (вдоль прямого ребра, по оси цилиндра или конуса или на пересечении двух плоскостей) и <b>Точка</b> (вершина, центр дуги, центр грани или середина ребра). Они следуют за моделью при изменениях; скрыть их можно из меню строки.</li>
<li><b>Плоскость ▾</b> содержит также <b>Ось</b> (вдоль прямого ребра, ось цилиндра или конуса либо линия пересечения двух плоскостей) и <b>Точку</b> (вершина, центр дуги, центр грани или середина ребра). Они следуют за моделью при её изменении; скрыть их можно из меню строки.</li>
<li><b>Система координат</b> (тоже в Плоскость ▾) задаётся началом (вершина или справочная точка; без него начало координат детали), направлением Z и направлением X (рёбра, грани или оси; Y следует из них). Щёлкните её правой кнопкой в дереве и выберите <b>Использовать для измерений и экспорта</b>: координаты, ΔX/ΔY/ΔZ, центр масс и экспорт STL/OBJ/glTF будут даны в ней, и она следует за моделью при изменениях.</li>
<li><b>Плоскости и видимость эскизов</b>: плоскости «Сверху», «Спереди» и «Справа» показаны в виде бледно; щёлкните одну (вне модели), чтобы выбрать её и получить «Эскиз» и «Нормально к». Скрыть или показать их, как и любой эскиз, можно из контекстного меню дерева: эскиз, использованный элементом, скрыт, пока вы его не покажете. <kbd>N</kbd> (или «Нормально к» среди видов) разворачивает вид перпендикулярно выбранной плоской грани, плоскости или открытому эскизу; повторно — с другой стороны. В мастере отверстий щелчки привязываются к началу координат и к вершинам, центрам дуг и серединам рёбер модели на грани. При наведении на круглую кромку показывается её центр, на прямую — середина; к этой бледной метке затем можно привязаться. Условная резьба и резьбовые отверстия показаны текстурой резьбы; флажок «Моделированная (винтовая) резьба» в панели резьбы вырезает настоящую резьбу в детали (для 3D-печати). Измерения, закреплённые в моделируемой детали, пересчитываются после каждого изменения; если их грань или кромка исчезла, измерение помечается как устаревшее.</li>
</ul>
${tryIt("cmd:plane", "Открыть плоскость")}
`,
  },
  {
    id: "sweep-loft", group: "part", title: ["Sweep, loft and boundary", "Кинематика, по сечениям и граничная"],
    en: `
<ul>
<li><b>Sweep ▾</b> holds Sweep, Cut-Sweep, Loft, Cut-Loft and Helix/Spiral.<ul class="hp-sub">
<li><b>Helix/Spiral</b> starts on the circle of a sketch and runs along its normal: pitch and revolutions, height and revolutions, or height and pitch, with start angle, clockwise, reverse and taper.</li>
<li><b>Sweep</b> moves a closed profile sketch, or a circle of a set diameter (circular profile, for springs, wires and tubes), along a path: a helix or a sketch's chain of curves; Follow path or Keep normal constant.</li>
<li><b>Loft</b> joins two or more closed profiles in order (usually on parallel planes), smooth or with straight sections, optionally closed back to the first. A sweep can <b>twist along the path</b> by a set angle or follow a <b>guide curve</b> (the profile grows, shrinks and turns to keep its edge on it); a loft can follow a <b>centerline</b> between its profiles; and a helix can have a <b>variable pitch</b>: rows of height, pitch and diameter, linear between rows. A sweep's <b>Start tangency</b> and <b>End tangency</b> set to Path tangent turn the profile square to the path at that end (for the end).</li>
</ul></li>
<li><b>Boundary Boss/Base</b> and <b>Boundary Cut</b> (Sweep ▾) take closed profiles in Direction 1 and curves in Direction 2 (3D curves, 3D sketches or open sketches), each curve running from the first profile to the last through a point of every one. Between each pair of neighbouring curves the surface is filled from all four sides, so it follows the curves exactly, not only at the profiles. With fewer than two curves it works like Loft.</li>
<li><b>Loft guide curves</b>: in the Loft panel, <b>Guide curves</b> takes open sketches or curves that touch every profile. The loft's sections grow and shrink so that they pass through the guides: one guide scales them evenly, two or more stretch them towards each guide.</li>
<li><b>Loft connectors</b>: in the Loft panel, <b>Connectors</b> has a <b>Start point</b> for each profile. The loft joins the start points, so picking matching corners stops it twisting, and picking a corner further round twists it on purpose. <b>Automatic</b> lets the loft line the profiles up itself.</li>
<li><b>Rib</b> (in Sweep ▾) turns an open sketch line or arc chain into a wall that runs to the body: thickness on the first side, both sides or the second side; <b>Parallel to sketch</b> grows it in the sketch plane (the usual corner gusset on a sketch through the part), <b>Normal to sketch</b> along the normal (ribs across a hollow, sketched above it). It goes the way that meets the body; <b>Flip material side</b> tries the other way first.</li>
<li><b>Split Line</b> (in Sweep ▾) projects a sketch along its normal, both ways, and splits the faces it crosses (or only the faces you click), so each piece can take its own colour, draft or mate. The body keeps its shape.</li>
</ul>
${tryIt("cmd:sweep", "Open Sweep")}
`,
    ru: `
<ul>
<li><b>По траектории ▾</b> содержит элементы По траектории, Вырез по траектории, По сечениям, Вырез по сечениям и Спираль.<ul class="hp-sub">
<li><b>Спираль</b> начинается на окружности эскиза и идёт вдоль его нормали: шаг и витки, высота и витки или высота и шаг, с начальным углом, направлением по часовой стрелке, обратным направлением и конусностью.</li>
<li><b>По траектории</b> проводит замкнутый профиль из эскиза или окружность заданного диаметра (круговой профиль, для пружин, проводов и труб) вдоль траектории: спирали или цепочки кривых эскиза; профиль следует траектории или сохраняет нормаль.</li>
<li><b>По сечениям</b> соединяет два или больше замкнутых профилей по порядку (обычно на параллельных плоскостях), плавно или прямыми сечениями, с возможностью замкнуть на первый. Элемент по траектории может <b>закручиваться вдоль траектории</b> на заданный угол или следовать <b>направляющей кривой</b> (профиль растёт, сжимается и поворачивается, чтобы его край оставался на ней); элемент по сечениям может идти вдоль <b>осевой линии</b> между профилями; а спираль может иметь <b>переменный шаг</b>: строки высоты, шага и диаметра, линейно между строками.</li>
<li><b>Касательность в начале</b> и <b>Касательность в конце</b> со значением «Касательно к траектории» поворачивают профиль перпендикулярно траектории на этом конце .</li>
</ul></li>
<li><b>Бобышка/основание по границе</b> и <b>Вырез по границе</b> (По траектории ▾) берут замкнутые профили в направлении 1 и кривые в направлении 2 (3D-кривые, 3D-эскизы или открытые эскизы); каждая кривая идёт от первого профиля до последнего через точку каждого из них. Между соседними кривыми поверхность заполняется по всем четырём сторонам, поэтому она точно следует кривым, а не только профилям. Если кривых меньше двух, элемент работает как По сечениям.</li>
<li><b>Направляющие кривые лофта</b>: в панели лофта группа <b>Направляющие кривые</b> принимает открытые эскизы или кривые, касающиеся каждого профиля. Сечения лофта растут и сжимаются так, чтобы проходить через направляющие: одна направляющая масштабирует их равномерно, две и больше растягивают к каждой направляющей.</li>
<li><b>Соединители лофта</b>: в панели лофта в группе <b>Соединители</b> у каждого профиля есть <b>Начальная точка</b>. Лофт соединяет начальные точки, поэтому выбор соответствующих углов убирает закручивание, а угол дальше по контуру закручивает лофт намеренно. <b>Автоматически</b> оставляет выравнивание профилей лофту.</li>
<li><b>Ребро</b> (в меню По траектории ▾) делает из открытой цепочки линий или дуг эскиза стенку до тела: толщина на первую сторону, на обе или на вторую;<ul class="hp-sub">
<li><b>Параллельно эскизу</b> растит его в плоскости эскиза (обычная косынка в углу, эскиз на плоскости через деталь), <b>Перпендикулярно эскизу</b> — вдоль нормали (рёбра поперёк полости, эскиз над ней). Оно идёт туда, где встречает тело.</li>
<li><b>Сменить сторону материала</b> сначала пробует другую сторону.</li>
</ul></li>
<li><b>Линия разъёма</b> (в меню По траектории ▾) проецирует эскиз вдоль его нормали в обе стороны и делит грани, которые он пересекает (или только выбранные), чтобы каждой части можно было задать свой цвет, уклон или сопряжение. Форма тела не меняется.</li>
</ul>
${tryIt("cmd:sweep", "Открыть кинематику")}
`,
  },
  {
    id: "sketch3d", group: "part", title: ["3D sketch and curves", "3D-эскиз и кривые"],
    en: `
<ul>
<li><b>3D Sketch</b> (Sweep ▾): click to place points in space; each click draws a line (or a spline) from the last point. Points land on model vertices, edges and faces and stay on them when the model changes (On model vertex, On edge, On face; hold Ctrl to place a point without it), else on the sketch plane through the last point (XY, YZ or ZX; Tab turns it, Esc ends the chain). Select lines or points in the view or the panel to add relations (along X/Y/Z, parallel to a plane, parallel, perpendicular, equal, coincident, fix) and length or distance dimensions; the panel says how many degrees of freedom are left. One chain of lines, arcs and splines is a Sweep path, with mitred sharp corners. The Arc tool draws a 3-point arc: its start, its end, then a point it passes through; an arc takes a radius dimension and Tangent to the line or arc it joins. A line also takes its angle to XY, YZ or ZX, and a point its distance from one. <b>Convert edges</b> turns each model edge you click into a line, an arc (a full circle two arcs) or a spline held on that edge, so it follows the model.</li>
<li><b>3D curves</b> (Sweep ▾):<ul class="hp-sub">
<li><b>Curve Through XYZ Points</b> is a smooth curve through points in part coordinates, typed in a table or read from a CSV or text file (x, y, z per line), optionally closed.</li>
<li><b>Composite Curve</b> joins model edges end to end into one curve.</li>
<li><b>Projected Curve</b> projects a sketch's chain of curves along its normal onto faces (all faces, or the ones you click; the nearest piece is kept). Each can be a Sweep path.</li>
<li><b>Swept Surface</b> (Surface ▾) moves a sketch's chain of curves, open or closed, along a path into an open surface.</li>
</ul></li>
</ul>
${tryIt("cmd:sketch3d", "Start a 3D sketch")}
`,
    ru: `
<ul>
<li><b>3D-эскиз</b> (По траектории ▾): щёлкайте, чтобы ставить точки в пространстве; каждый щелчок проводит отрезок (или сплайн) от последней точки. Точки попадают на вершины, рёбра и грани модели и остаются на них, когда модель меняется («В вершине модели», «На ребре», «На грани»; с Ctrl точка ставится без этой связи), иначе на плоскость эскиза через последнюю точку (XY, YZ или ZX; Tab меняет её, Esc завершает цепочку). Выберите отрезки или точки в окне или на панели, чтобы добавить взаимосвязи (вдоль X/Y/Z, параллельно плоскости, параллельность, перпендикулярность, равенство, совпадение, фиксация) и размеры длины или расстояния; панель показывает, сколько степеней свободы осталось. Одна цепочка отрезков, дуг и сплайнов служит траекторией сдвига, острые углы срезаются под углом. Инструмент «Дуга» строит дугу по 3 точкам: начало, конец, затем точка, через которую она проходит; дуге можно задать радиус и касание к отрезку или дуге, с которыми она соединена. Отрезку можно задать угол к XY, YZ или ZX, а точке расстояние до них. <b>Преобразовать рёбра</b> превращает каждое щёлкнутое ребро модели в отрезок, дугу (полную окружность в две дуги) или сплайн, привязанные к этому ребру, так что они следуют за моделью.</li>
<li><b>3D-кривые</b> (По траектории ▾):<ul class="hp-sub">
<li><b>Кривая через точки XYZ</b> строит гладкую кривую через точки в координатах детали, введённые в таблицу или прочитанные из файла CSV или текстового файла (x, y, z на строку), при желании замкнутую.</li>
<li><b>Составная кривая</b> соединяет рёбра модели концами в одну кривую.</li>
<li><b>Проекционная кривая</b> проецирует цепочку кривых эскиза по его нормали на грани (все или выбранные щелчком; остаётся ближайший участок). Любую из них можно взять траекторией сдвига.</li>
<li><b>Поверхность по траектории</b> (Поверхность ▾) сдвигает цепочку кривых эскиза, открытую или замкнутую, вдоль траектории в открытую поверхность.</li>
</ul></li>
</ul>
${tryIt("cmd:sketch3d", "Начать 3D-эскиз")}
`,
  },
  {
    id: "bodies", group: "part", title: ["Multibody parts", "Многотельные детали"],
    en: `
<ul>
<li><b>Multibody</b>: untick <b>Merge result</b> on an extrude or revolve to make a new body. With it on, faces that end up flush become one face. With several bodies, <b>Feature scope</b> on an extrude, revolve, sweep, loft (a cut, or a boss that merges) or hole can act on picked bodies only: untick All bodies and click a face of each body; the others stay as they are.<ul class="hp-sub">
<li><b>Combine</b> adds bodies, subtracts tool bodies from a main body or keeps what they share.</li>
<li><b>Split</b> cuts bodies with a plane into separate bodies.</li>
<li><b>Body-Move/Copy</b> translates and rotates bodies (or copies them).</li>
<li><b>Body-Delete/Keep</b> removes bodies.</li>
<li><b>Save Bodies</b> (last in the Bodies menu) writes each ticked body as a part file of its own, holding the exact solid where it is now with its material and colour, and, if you leave the box ticked, an assembly that puts them together with every part fixed in place. You choose a folder (a file there that belongs to another document is never replaced), or the files download as one ZIP where the browser has no folder dialog. The files are copies: later changes to this part do not reach them.</li>
<li><b>Intersect</b> lets solids and surfaces cut each other into closed regions, lists them by volume, and keeps the ticked ones (merged unless <b>Merge result</b> is off; <b>Consume surfaces</b> removes the surfaces used). Pick a body by clicking any face of it.</li>
</ul></li>
<li><b>Solid Bodies</b> folder at the top of the Features tree: each body with show/hide, colour and delete; double-click a body to rename it. Hidden bodies leave the view but still count in mass properties.</li>
<li><b>Insert part</b> (Bodies ▾): another MöbiusCAD part, or a STEP, IGES or BREP file, goes into this part as bodies of its own.<ul class="hp-sub">
<li><b>Mates</b>: click a face, edge or vertex of the inserted part, then the one it goes on. The body moves there at once; pick another mate type, type a distance or angle, or use <b>Flip alignment</b>. Click two more for the next mate. Planes and axes are in the lists under the boxes, and in the Features tree.</li>
<li><b>Position</b>: drag the three arrows or type X, Y, Z and the turns. Mates that are there keep holding.</li>
<li>The mates stay with the feature: when this part changes, the inserted part follows its faces. Double-click the feature to change them.</li>
<li>A part stays <b>linked</b> to its own file (<b>-></b> in the tree): edits made there come in when you return to this part. In the browser the file is followed while it is open in a tab or in the open vault; the desktop app also reads it from its folder. <b>Update from file…</b> takes a version you pick, <b>Break link</b> keeps the body as it is.</li>
<li>Its material and colour come with it. To make one body of both, use <b>Combine</b>.</li>
<li><b>Check and heal</b> sews faces whose edges are closer than the tolerance and closes them into solids, and reports free edges before and after.</li>
</ul></li>
<li><b>Scale</b> (Sweep ▾): scales the picked bodies (all when none are picked) about their centroid or the origin, by one factor or per axis.</li>
<li><b>Indent</b>: pick the target body, then the tool bodies pressed into it. The tools are cut out of the target, grown by the <b>Clearance</b>, and a wall of the <b>Thickness</b> follows their shape on the side they press into, like a stamped plate. <b>Cut</b> leaves only the pocket. The tool bodies stay.</li>
<li><b>Dome</b> (in the Bodies menu with Indent): click one or more flat faces and set the <b>Distance</b>; each face bulges out by it at its middle, with a live preview. A round face gets an exact spherical cap, or half an ellipsoid with <b>Elliptical dome</b> (its height may be more than the radius); any other outline gets a smooth surface through its edges, highest over the middle. <b>Reverse direction</b> makes a dent instead.</li>
<li><b>Wrap</b> (in the Bodies menu after Dome): sketch closed shapes (text, a logo) on a plane parallel to a cylinder's axis, then pick the cylindrical face. The shapes wrap around it without stretching (distance across the axis becomes arc length) and stand out by the <b>Depth</b> (<b>Emboss</b>) or sink into the face (<b>Deboss</b>). Works on holes too.</li>
<li><b>Flex</b> (in the Bodies menu after Scale): bends, twists, tapers or stretches bodies (all of them, or the ones you click) between two <b>trim planes</b> square to the flex axis, shown in orange. The planes start at the ends of the bodies; the offsets move them in. Past them the bodies move along as solid pieces.<ul class="hp-sub">
<li><b>Bending</b> turns the bodies through the <b>Angle</b> towards the chosen axis (the panel shows the bend radius), <b>Twisting</b> turns each section about the flex axis, <b>Tapering</b> scales the sections down to the <b>Taper factor</b> at trim plane 2, <b>Stretching</b> lengthens the region by the <b>Distance</b>. The triad sits in the middle of the bodies and stays put, unless you untick <b>Triad at the centre of the bodies</b> and type its X, Y and Z or drag its arrows; the trim planes have drag arrows too.</li>
<li><b>Hard edges</b> (on) splits the faces at the trim planes; off maps whole faces, a little less exactly.</li>
</ul></li>
<li><b>Check-Heal</b> (Features → Bodies ▾): a feature that checks every body and heals it: faces whose edges are closer than the tolerance are sewn, faulty faces are fixed and closed shells become solids. Tick <b>Merge faces that lie on one surface</b> to join split faces. The panel reports free edges, validity and solid bodies before and after.</li>
</ul>
`,
    ru: `
<ul>
<li><b>Несколько тел</b>: снимите <b>Объединить результат</b> у вытягивания или вращения, чтобы создать новое тело. Если он включён, грани заподлицо становятся одной гранью. Если тел несколько, <b>Область действия</b> у вытягивания, вращения, заметания, лофта (выреза или объединяемой бобышки) или отверстия ограничивает их выбранными телами: снимите «Все тела» и щёлкните грань каждого тела; остальные не меняются.<ul class="hp-sub">
<li><b>Комбинировать</b> складывает тела, вычитает тела-инструменты из основного или оставляет общее.</li>
<li><b>Разбить</b> режет тела плоскостью на отдельные тела.</li>
<li><b>Переместить/копировать тело</b> сдвигает и поворачивает тела (или копирует их).</li>
<li><b>Удалить/сохранить тело</b> убирает тела.</li>
<li><b>Сохранить тела</b> (последняя команда в меню «Тела») записывает каждое отмеченное тело отдельным файлом детали: в нём точное тело на своём месте, с материалом и цветом. Если флажок сборки оставлен, создаётся и сборка, где все детали закреплены на местах. Вы выбираете папку (файл другого документа в ней не заменяется), а если в браузере нет выбора папки, файлы скачиваются одним ZIP. Файлы являются копиями: последующие изменения этой детали в них не попадут.</li>
<li><b>Пересечь</b> разрезает тела и поверхности друг другом на замкнутые области, показывает их объёмы и оставляет отмеченные (объединяя их, если не снят флажок <b>Объединить результат</b>; <b>Поглотить поверхности</b> убирает использованные поверхности). Тело выбирается щелчком по любой его грани.</li>
</ul></li>
<li>Папка <b>Твёрдые тела</b> вверху дерева: у каждого тела показ/скрытие, цвет и удаление; двойной щелчок переименовывает. Скрытые тела пропадают из вида, но учитываются в массовых характеристиках.</li>
<li>Папка <b>Твёрдые тела</b> вверху дерева элементов: каждое тело можно показать или скрыть, задать цвет и удалить; двойной щелчок переименовывает тело. Скрытые тела пропадают с вида, но учитываются в массовых характеристиках.</li>
<li><b>Вставить деталь</b> (Тела ▾): другая деталь MöbiusCAD или файл STEP, IGES или BREP добавляется в эту деталь отдельными телами.<ul class="hp-sub">
<li><b>Сопряжения</b>: щёлкните грань, ребро или вершину вставленной детали, затем то, к чему она прилегает. Тело сразу встаёт на место; выберите другой тип сопряжения, введите расстояние или угол или нажмите <b>Изменить выравнивание</b>. Следующие два щелчка задают следующее сопряжение. Плоскости и оси есть в списках под полями и в дереве элементов.</li>
<li><b>Положение</b>: перетащите одну из трёх стрелок или введите X, Y, Z и повороты. Заданные сопряжения продолжают действовать.</li>
<li>Сопряжения хранятся в элементе: когда эта деталь меняется, вставленная деталь следует за её гранями. Чтобы изменить их, дважды щёлкните элемент.</li>
<li>Деталь остаётся <b>связанной</b> со своим файлом (<b>-></b> в дереве): её правки приходят, когда вы возвращаетесь в эту деталь. В браузере файл отслеживается, пока он открыт во вкладке или лежит в открытом хранилище; настольное приложение читает его и из папки. <b>Обновить из файла…</b> берёт выбранную вами версию, <b>Разорвать связь</b> оставляет тело как есть.</li>
<li>Материал и цвет приходят вместе с деталью. Чтобы сделать из двух тел одно, используйте <b>Объединить</b>.</li>
<li><b>Проверить и исправить</b> сшивает грани, рёбра которых ближе допуска, замыкает их в твёрдые тела и показывает свободные рёбра до и после.</li>
</ul></li>
<li><b>Масштаб</b> (Sweep ▾): масштабирует выбранные тела (все, если ничего не выбрано) относительно их центра масс или начала координат, одним коэффициентом или по осям.</li>
<li><b>Вдавливание</b>: выберите целевое тело, затем вдавленные в него тела-инструменты. Инструменты вырезаются из целевого тела с учётом <b>зазора</b>, а стенка заданной <b>толщины</b> повторяет их форму с той стороны, куда они вдавлены, как у штампованной пластины. <b>Вырез</b> оставляет только углубление. Тела-инструменты остаются.</li>
<li><b>Купол</b> (в меню «Тела» рядом с вдавливанием): щёлкните одну или несколько плоских граней и задайте <b>расстояние</b>; каждая грань выгибается на него в середине, с живым предпросмотром. Круглая грань получает точный сферический купол или половину эллипсоида с флажком <b>Эллиптический купол</b> (высота может быть больше радиуса); любой другой контур — гладкую поверхность через его рёбра, самую высокую над серединой. <b>Обратное направление</b> делает вмятину.</li>
<li><b>Обёртка</b> (в меню «Тела» после купола): нарисуйте замкнутые контуры (текст, логотип) на плоскости, параллельной оси цилиндра, затем выберите цилиндрическую грань. Контуры оборачиваются вокруг неё без растяжения (расстояние поперёк оси становится длиной дуги) и выступают на <b>глубину</b> (<b>рельеф</b>) или углубляются в грань (<b>гравировка</b>). Работает и на отверстиях.</li>
<li><b>Изгиб тела</b> (в меню «Тела» после «Масштаба»): сгибает, скручивает, сужает или растягивает тела (все или выбранные щелчком) между двумя <b>плоскостями обрезки</b>, перпендикулярными оси изгиба; они показаны оранжевым. Плоскости стоят на концах тел, смещения сдвигают их внутрь. За ними тела перемещаются как жёсткие куски.<ul class="hp-sub">
<li><b>Сгибание</b> поворачивает тела на <b>угол</b> в сторону выбранной оси (панель показывает радиус сгиба), <b>скручивание</b> поворачивает каждое сечение вокруг оси изгиба, <b>сужение</b> уменьшает сечения до <b>коэффициента сужения</b> у плоскости 2, <b>растяжение</b> удлиняет область на <b>расстояние</b>. Триада стоит в середине тел и остаётся на месте, если не снять флажок <b>Триада в центре тел</b> и не задать её X, Y и Z или не перетащить её стрелки; у плоскостей обрезки тоже есть стрелки.</li>
<li><b>Жёсткие кромки</b> (включены) режут грани по плоскостям обрезки; без них грани отображаются целиком, чуть менее точно.</li>
</ul></li>
<li><b>Проверка-исправление</b> (Элементы → Тела ▾): элемент, который проверяет все тела и исправляет их: грани, рёбра которых ближе допуска, сшиваются, ошибочные грани исправляются, замкнутые оболочки становятся телами. Флажок <b>Объединить грани, лежащие на одной поверхности</b> сливает разбитые грани. Панель показывает свободные рёбра, корректность и число тел до и после.</li>
</ul>
`,
  },
  {
    id: "direct", group: "part", title: ["Direct editing", "Прямое редактирование"],
    en: `
<ul>
<li><b>Move Face</b> and <b>Delete Face</b> (Sweep ▾) edit any body, imported ones too: Move Face pushes the picked flat faces along their normals (out adds material, Reverse direction removes it), moves them by X/Y/Z (Translate) or turns them about an edge (Rotate), Delete Face removes faces and grows the faces around them to close the gap (a pocket or a fillet, for example), or with <b>Delete (leave a surface)</b> leaves the rest of the solid as an open surface body.</li>
<li><b>On the model</b>: click a flat face and drag its arrow to push or pull it (a Move Face of that distance). Right-click a face for <b>Face colour…</b> or <b>Feature colour…</b>; assemblies show these colours too, unless the component has its own colour. <b>More</b> on the bar above the view hides all planes, axes, points, coordinate systems, sketches or curves at once, and Display ▸ <b>Tangent edges</b> leaves out the edges where faces meet smoothly. A failed feature's sketch is drawn red with a ⚠ callout (click it to edit the feature). Double-click a face for its feature's dimensions, and again to open its sketch.</li>
</ul>
`,
    ru: `
<ul>
<li><b>Переместить грань</b> и <b>Удалить грань</b> (Sweep ▾) правят любое тело, в том числе импортированное: «Переместить грань» сдвигает выбранные плоские грани по нормали (наружу добавляет материал, с «Обратным направлением» убирает), перемещает их на X/Y/Z («Переместить») или поворачивает вокруг кромки («Повернуть»), «Удалить грань» убирает грани, а соседние продлеваются и закрывают проём (например, удаляет карман или скругление), а с вариантом <b>Удалить (оставить поверхность)</b> остальная часть тела становится открытым поверхностным телом.</li>
<li><b>На модели</b>: щёлкните плоскую грань и тяните её стрелку, чтобы вытолкнуть или вдавить грань (перемещение грани на это расстояние). Правый щелчок по грани — <b>Цвет грани…</b> или <b>Цвет элемента…</b>; сборки тоже показывают эти цвета, если у компонента нет своего цвета. Меню <b>Ещё</b> на панели над видом скрывает сразу все плоскости, оси, точки, системы координат, эскизы или кривые, а «Отображение ▸ <b>Касательные рёбра</b>» убирает рёбра, где грани переходят плавно. Эскиз элемента с ошибкой рисуется красным с выноской ⚠ (щелчок открывает элемент для правки). Двойной щелчок по грани показывает размеры её элемента, повторный — открывает его эскиз.</li>
</ul>
`,
  },
  {
    id: "recognize", group: "part", title: ["Recognize features", "Распознавание элементов"],
    en: `
<ul>
<li><b>Recognize Features</b> (same menu, first in it): all the recognitions in one go, like the automatic feature recognition of other CAD apps. Fillets and chamfers, holes, then pockets, bosses and the base are found, each on the body with the earlier finds taken off, and the tree comes back in modelling order: the base sketch and Extrude (or Revolve), the cuts and bosses, the Hole features, then the Fillets and Chamfers. When the base is found no Delete Face is left in the tree. One undo step takes it all back. The sketches it makes (and those of Recognize Extrudes) come back fully defined, with relations and dimensions; the edges get their lengths first (a rectangle gets its width and height), as other CAD apps' feature recognition dimensions them.</li>
<li><b>Recognize Holes</b> (Sweep ▾): round holes in the body, through or blind with a flat or drilled bottom, are filled by a <b>Delete Face</b> and made again as <b>Hole</b> features, one per face and size, so an imported body gets holes you can resize, move or delete. A counterbored or countersunk hole comes back as one Hole of that kind with its counterbore or countersink sizes, and Recognize Features no longer reads a countersink as a chamfer. A hole right across a shaft or a round bar (it comes out on curved faces) comes back as a sketch on the standard plane square to it with an Extruded Cut <b>Through All - Both</b>, when the hole runs along X, Y or Z. A blind cross hole (it comes out on a curved face at one end and stops at a flat bottom or a drill point) comes back as a reference <b>Plane</b> through its rim's farthest point (the plane tangent to the shaft) and a <b>Hole</b> on it, reversed when it runs along the plane's normal. Cross holes tilted in a standard plane (for example at 45° round a shaft) come back too: the plane square to the hole is a <b>Plane</b> at an angle about the standard axis square to it. Also holes at a compound angle: a Plane about Z, an <b>Axis</b> where it meets XY, and a Plane at an angle about that axis.</li>
<li><b>Recognize Fillets</b> (same menu): the body's fillets on straight and round edges and its chamfers (equal or two distances; on round edges too) are removed with <b>Delete Face</b> and made again as <b>Fillet</b> and <b>Chamfer</b> features, one per size, so you can change a radius or delete the fillet on an imported body. A fillet that runs round other fillets is taken off first and put back last. A variable radius fillet comes back as a variable radius <b>Fillet</b> with its radius at each end. Only finds that rebuild to exactly the same solid are kept.</li>
<li><b>Recognize Extrudes</b> (same menu): pockets and bosses with straight walls on a flat face (a blind pocket with a flat floor, a cut right through, a boss with a flat top) are removed with <b>Delete Face</b> and made again as a sketch on that face with an <b>Extruded Cut</b> or <b>Boss</b>, so you can edit the outline or the depth on an imported body. A pocket inside another pocket or in the top of a boss is recognised too: it is taken off first and put back last. A step, a slot across a face or a notch at an edge (a cut open to the side) comes back as a blind cut sketched on the top face. A notch, a cut-off corner or a half-round cut-out that goes right through at an edge comes back as a <b>Through all</b> cut. When the imported body without these shapes is a plain prism (a plate, a block or a profile with straight sides), the base is made again too: a sketch with an <b>Extrude</b> replaces the imported body, and the cuts and bosses go on it, without Delete Face. A turned body (a stepped shaft, a bush, a flange with cones and rounded grooves) is made again the same way as a sketch of its half section with a centreline and a <b>Revolve</b>, when its axis lies in a standard plane or runs parallel to one (any axis: a skew one gets a <b>Plane</b> at an angle about Z holding its direction, offset up to it). Round pockets are left to <b>Recognize Holes</b>. A keyway or another closed pocket sunk into a shaft (its walls run up into the round surface, so there is no flat face to sketch on) comes back as a reference <b>Plane</b> tangent to the shaft, the pocket's outline sketched on it and a blind <b>Extruded Cut</b>, when its floor faces X, Y or Z. A keyway that runs out through the end of the shaft is recognised too. A bent rod or tube (round, solid or hollow, with straight runs and bends in one plane) comes back as a path sketch of lines and arcs on the standard plane holding it, a profile sketch on its first end and a <b>Sweep</b>. The same goes for a bent bar of any profile made of lines and arcs (an obround, a square on its corner); a flat bar bent across its width comes back as an extrude with fillets. A lofted body (two flat ends, say a rectangle and a circle, joined by side faces) comes back as a profile sketch on each end and a Loft. A coil spring comes back as a circle sketch, a Helix and a Sweep with a circular profile; on any axis (a tilted one gets reference planes square to it). A round rod, wire or tube bent along any 3D curve comes back as a <b>3D sketch</b> spline through its centreline and a Sweep with a circular profile (the spline runs through points of the centreline, so the volume matches to about 0.1 %).</li>
</ul>
`,
    ru: `
<ul>
<li><b>Распознать элементы</b> (то же меню, первым в нём): все распознавания сразу, как автоматическое распознавание в других CAD. Находятся скругления и фаски, отверстия, затем карманы, бобышки и основание, каждое на теле без уже найденного, и дерево получается в порядке построения: эскиз и вытягивание (или поворот) основания, вырезы и бобышки, элементы «Отверстие», затем скругления и фаски. Когда основание найдено, «Удалить грань» в дереве не остаётся. Один шаг отмены убирает всё. Созданные эскизы (и эскизы «Распознать вытягивания») полностью определены, со взаимосвязями и размерами сначала проставляются длины рёбер (у прямоугольника ширина и высота), как в других CAD.</li>
<li><b>Распознать отверстия</b> (Sweep ▾): круглые отверстия тела, сквозные или глухие с плоским или сверлёным дном, заполняются элементом <b>Удалить грань</b> и создаются заново как элементы <b>Отверстие</b>, по одному на грань и размер. Так у импортированного тела появляются отверстия, которые можно менять, двигать и удалять. Отверстие с цековкой или зенковкой возвращается одним элементом «Отверстие» этого типа с размерами цековки или зенковки, а «Распознать элементы» больше не принимает зенковку за фаску. Поперечное отверстие в валу или круглом прутке (выходящее на криволинейные грани) возвращается эскизом на стандартной плоскости, перпендикулярной отверстию, с вытянутым вырезом <b>Насквозь в обе стороны</b>, если отверстие идёт вдоль X, Y или Z. Глухое поперечное отверстие (с одного конца выходит на криволинейную грань, с другого кончается плоским дном или конусом сверла) возвращается справочной <b>Плоскостью</b> через самую дальнюю точку его края (касательной к валу) и элементом <b>Отверстие</b> на ней, с обратным направлением, если оно идёт вдоль нормали плоскости. Возвращаются и поперечные отверстия, наклонённые в стандартной плоскости (например, под 45° вокруг вала): плоскость, перпендикулярная отверстию, задаётся <b>Плоскостью</b> под углом вокруг перпендикулярной ему стандартной оси. И отверстия под составным углом: Плоскость вокруг Z, <b>Ось</b> её пересечения с XY и Плоскость под углом вокруг этой оси.</li>
<li><b>Распознать скругления</b> (то же меню): скругления тела на прямых и круговых рёбрах и фаски (с равными или двумя разными катетами и на круговых рёбрах) убираются элементом <b>Удалить грань</b> и создаются заново как элементы <b>Скругление</b> и <b>Фаска</b>, по одному на размер. Так у импортированного тела можно изменить радиус или удалить скругление. Скругление, идущее поверх других скруглений, снимается первым и возвращается последним. Скругление переменного радиуса возвращается <b>Скруглением</b> переменного радиуса с радиусом на каждом конце. Остаются только находки, после которых тело получается точно таким же.</li>
<li><b>Распознать вытягивания</b> (то же меню): карманы и бобышки с прямыми стенками на плоской грани (глухой карман с плоским дном, сквозной вырез, бобышка с плоским верхом) убираются элементом <b>Удалить грань</b> и создаются заново как эскиз на этой грани с элементом <b>Вытянутый вырез</b> или <b>Вытянутая бобышка</b>. Так у импортированного тела можно изменить контур или глубину. Распознаётся и карман внутри другого кармана или на верхней грани бобышки: он снимается первым и возвращается последним. Уступ, паз поперёк грани или вырез у края (вырез, открытый сбоку) возвращается глухим вырезом с эскизом на верхней грани. Сквозной вырез у края, срезанный угол или полукруглая выемка в контуре возвращается вырезом <b>Насквозь</b>. Если импортированное тело без этих элементов — простая призма (пластина, брусок или профиль с прямыми стенками), заново строится и основание: эскиз с <b>вытягиванием</b> заменяет импортированное тело, а вырезы и бобышки ставятся на него, без удаления граней. Тело вращения (ступенчатый вал, втулка, фланец с конусами и скруглёнными канавками) строится заново так же: эскиз половины сечения с осевой линией и <b>вращение</b>, если ось лежит в стандартной плоскости или параллельна ей (любая ось: для наклонной в двух направлениях строится <b>Плоскость</b> под углом вокруг Z, содержащая её направление, со смещением до оси). Круглые карманы остаются команде <b>Распознать отверстия</b>. Шпоночный паз или другой закрытый карман в валу (его стенки уходят в круглую поверхность, и плоской грани для эскиза нет) возвращается справочной <b>Плоскостью</b>, касательной к валу, эскизом контура кармана на ней и глухим <b>вытянутым вырезом</b>, если дно смотрит вдоль X, Y или Z. Распознаётся и шпоночный паз, выходящий на торец вала. Гнутый пруток или труба (круглые, сплошные или полые, с прямыми участками и гибами в одной плоскости) возвращается эскизом траектории из отрезков и дуг на содержащей её стандартной плоскости, эскизом профиля на первом торце и элементом <b>По траектории</b>. Так же возвращается гнутый пруток любого профиля из отрезков и дуг (овальный, квадрат на ребре); плоская полоса, согнутая поперёк ширины, возвращается вытягиванием со скруглениями. Тело по сечениям (два плоских торца, например прямоугольник и круг, соединённые боковыми гранями) возвращается эскизами профилей на торцах и элементом «По сечениям». Витая пружина возвращается эскизом окружности, спиралью и вытягиванием по траектории с круглым профилем при любой оси (для наклонной строятся перпендикулярные ей вспомогательные плоскости). Круглый пруток, проволока или труба, изогнутые по любой пространственной кривой, возвращаются сплайном <b>3D-эскиза</b> по осевой линии и элементом «По траектории» с круглым профилем (сплайн проходит через точки осевой линии, поэтому объём совпадает примерно до 0,1 %).</li>
</ul>
`,
  },
  {
    id: "surfaces", group: "part", title: ["Surfaces", "Поверхности"],
    en: `
${fig("surface-thicken", "Extruded Surface from an open spline, then Thicken makes it a solid")}
<ul>
<li><b>Surfaces</b> (Surface ▾):<ul class="hp-sub">
<li><b>Extruded Surface</b> sweeps every curve of a sketch, open or closed, into open surfaces.</li>
<li><b>Revolved Surface</b> turns sketch curves about a line.</li>
<li><b>Lofted Surface</b> runs an open surface through profile sketches (open or closed chains).</li>
<li><b>Planar Surface</b> fills a closed sketch.</li>
<li><b>Trim Surface</b> cuts a surface with a plane, a flat face or another surface and keeps the piece you click.</li>
<li><b>Filled Surface</b> patches the opening of a surface next to where you click, sewn to it unless <b>Merge result</b> is off.</li>
<li><b>Extend Surface</b> grows a one-face surface past all its edges.</li>
<li><b>Untrim Surface</b> takes a one-face surface back to the bounds of its underlying surface, or only fills its holes.</li>
<li><b>Offset Surface</b> copies faces of solids or surfaces at a distance (0 copies them in place). Surface bodies have no volume and do not count in mass properties.</li>
<li><b>Knit Surface</b> sews surface bodies along their shared edges; tick <b>Create solid</b> to turn surfaces that close a volume into a solid body.</li>
<li><b>Thicken</b> grows a surface into a solid to side 1, side 2 or both, merged with the body unless <b>Merge result</b> is off.</li>
<li><b>Replace Face</b> swaps flat faces of a solid for a surface body: the faces around them grow or shrink to meet it.</li>
</ul></li>
</ul>
${tryIt("cmd:sketch", "Start a sketch")}
`,
    ru: `
${fig("surface-thicken", "«Вытянутая поверхность» из открытого сплайна, затем «Придать толщину» делает из неё тело")}
<p><b>Поверхности</b> (Surface ▾).</p>
<ul class="hp-pts">
<li><b>Вытянутая поверхность</b> вытягивает каждую кривую эскиза, открытую или замкнутую, в открытые поверхности.</li>
<li><b>Поверхность вращения</b> поворачивает кривые эскиза вокруг линии.</li>
<li><b>Поверхность по сечениям</b> проводит открытую поверхность через эскизы профилей (открытые или замкнутые цепочки).</li>
<li><b>Плоская поверхность</b> заполняет замкнутый эскиз.</li>
<li><b>Отсечь поверхность</b> режет поверхность плоскостью, плоской гранью или другой поверхностью и сохраняет часть, по которой вы щёлкнули.</li>
<li><b>Заполненная поверхность</b> закрывает заплаткой отверстие поверхности рядом с местом щелчка и сшивается с ней, если не снят флажок <b>Объединить результат</b>.</li>
<li><b>Удлинить поверхность</b> продлевает поверхность из одной грани за все её кромки.</li>
<li><b>Восстановить поверхность</b> возвращает поверхность из одной грани к границам исходной поверхности или только заполняет её отверстия.</li>
<li><b>Смещённая поверхность</b> копирует грани твёрдых тел или поверхностей на расстоянии (при 0 — на месте). Поверхностные тела не имеют объёма и не входят в массовые характеристики.</li>
<li><b>Сшить поверхность</b> соединяет поверхностные тела по общим кромкам; флажок <b>Создать твёрдое тело</b> превращает поверхности, замыкающие объём, в твёрдое тело.</li>
<li><b>Придать толщину</b> делает из поверхности твёрдое тело в сторону 1, 2 или в обе, объединённое с телом, если не снят флажок <b>Объединить результат</b>.</li>
<li><b>Заменить грань</b> заменяет плоские грани тела поверхностным телом: соседние грани продлеваются или укорачиваются до него.</li>
</ul>
${tryIt("cmd:sketch", "Начать эскиз")}
`,
  },
  {
    id: "tree", group: "part", title: ["The feature tree", "Дерево элементов"],
    en: `
<ul>
<li><b>Hover link</b>: point at a feature in the Features tree and the faces it made light up in the view; point at a face in the view and the row of the feature that made it is marked in the tree.</li>
<li>Double-click a feature in the tree to edit it. Later features follow the faces and edges they were built on. A row's buttons suppress or delete it; deleting asks before taking dependent features too.</li>
<li>Right-click a row (or Shift+F10) for more: edit, rename (F2), suppress, roll back. Drag the blue <b>rollback bar</b> (or focus it and use the arrow keys) to look at the part at an earlier step; new features go in at the bar.</li>
<li>Rename a feature, a plane (Front, Top and Right too) or the origin with F2, or click its name twice slowly. Clear a standard plane's name to get the first one back.</li>
<li><b>Rollback and tree housekeeping</b>: right-click a feature for <b>Roll back to here</b>, <b>Roll to previous</b> (back to where the bar was before its last move), <b>Roll forward past this</b> and <b>Roll to end</b>; right-click the rollback bar for the last two. A part saved rolled back opens rolled back with a notice above the tree and a <b>Roll to end</b> button. <b>Shift+C</b> folds the whole tree (folders, bodies and the sketches under their features; ▸ unfolds one). Hover a sketch, plane, axis or body row for its eye button to hide or show it; hidden items have an outlined icon.</li>
<li><b>Suppress</b> takes the features that use the suppressed one along (a pattern of a hole, a chamfer on its edge) and <b>Unsuppress</b> brings them back; unsuppressing a feature also brings back the suppressed features it needs. A short note names them.</li>
<li><b>Features keep their edges and faces</b>: when you edit an earlier feature or its sketch (redraw or trim a line, change sizes), the fillets, chamfers, shells, sketch planes, holes and every other feature after it look for the faces and edges they were made on again: by name first, then by where the face or edge was and what it was (a straight edge in the same direction, a round one of the same radius). A short note says which features found their references again. Only a face or edge that is really gone (a suppressed hole under a chamfer, say) still gives an error.</li>
<li><b>Copy and paste features</b>: select a sketch, an extrude, a revolve or a hole in the tree and press Ctrl+C, then pick a flat face or a plane and press Ctrl+V: a copy goes on it (an extrude or revolve brings its sketch). Ctrl+drag the tree row onto a face or plane does the same. References that cannot follow (on edge relations, up to face ends) are listed so you can repair them.</li>
<li><b>Folders and freeze bar</b>: right-click a feature to put it in a folder (click the folder to open or close it) or to freeze the part up to it; frozen features are not rebuilt until you unfreeze them. The box above the tree filters features by name. Fillet and Chamfer pick the whole tangent chain of a clicked edge (Tangent propagation). Right-click an edge while picking them for Select loop (the face boundary through it), Select tangency, or the edges of the same size (all holes of one radius, say). <b>Multiple radius fillet</b> gives each edge its own radius: type it in the edge list or click the edge's callout.</li>
<li><b>Reorder</b>: drag a feature in the tree onto another (upper half: before it, lower half: after it), or press Alt+↑/↓. A move that would put a feature before something it uses is refused with the reason. With a feature selected, ↑ marks what it uses and ↓ what uses it.</li>
<li><b>Fly-out tree</b>: while a command panel is open it fills the Features tab and the feature tree shows at the top left of the view, where planes, sketches and features can still be picked. It starts folded to the part name: click the name to open or fold it.</li>
</ul>
`,
    ru: `
<ul>
<li><b>Связь при наведении</b>: наведите указатель на элемент в дереве построения, и созданные им грани подсветятся в окне; наведите на грань в окне, и в дереве отметится строка элемента, который её создал.</li>
<li>Двойной щелчок по элементу в дереве открывает его для правки. Следующие элементы следуют за гранями и рёбрами, на которых построены. Кнопки строки гасят или удаляют элемент; удаление спрашивает, прежде чем удалить зависимые элементы.</li>
<li>Правый щелчок по строке (или Shift+F10) открывает меню: изменить, переименовать (F2), погасить, откатить. Перетащите синюю <b>полосу отката</b> (или выделите её и нажимайте стрелки), чтобы увидеть деталь на более раннем шаге; новые элементы вставляются у полосы.</li>
<li>Переименуйте элемент, плоскость (в том числе «Спереди», «Сверху» и «Справа») или начало координат клавишей F2 либо двумя медленными щелчками по имени. Очистите имя стандартной плоскости, чтобы вернуть исходное.</li>
<li><b>Откат и порядок в дереве</b>: правый щелчок по элементу даёт <b>Откатить до этого места</b>, <b>Откатить к предыдущему</b> (туда, где линия отката была до последнего сдвига), <b>Вернуть после этого элемента</b> и <b>Вернуть до конца</b>; правый щелчок по линии отката — две последние команды. Деталь, сохранённая откаченной, открывается откаченной, с сообщением над деревом и кнопкой <b>Вернуть до конца</b>. <b>Shift+C</b> сворачивает всё дерево (папки, тела и эскизы под их элементами; ▸ разворачивает). При наведении на строку эскиза, плоскости, оси или тела появляется кнопка-глаз, чтобы скрыть или показать его; у скрытых элементов значок контурный.</li>
<li><b>Погасить</b> гасит вместе с элементом и те, что его используют (массив отверстия, фаску на его ребре), а <b>Включить</b> возвращает их; включение элемента возвращает и погашенные элементы, которые ему нужны. Короткое сообщение их называет.</li>
<li><b>Элементы сохраняют свои рёбра и грани</b>: когда вы меняете более ранний элемент или его эскиз (перерисовываете или обрезаете линию, меняете размеры), скругления, фаски, оболочки, плоскости эскизов, отверстия и все остальные элементы после него заново находят грани и рёбра, на которых они построены: сначала по имени, затем по месту и виду грани или ребра (прямое ребро того же направления, круглое того же радиуса). Короткое сообщение называет элементы, которые нашли ссылки заново. Ошибку даёт только действительно исчезнувшая грань или ребро (например, фаска на погашенном отверстии).</li>
<li><b>Копирование элементов</b>: выберите в дереве эскиз, вытягивание, вращение или отверстие и нажмите Ctrl+C, затем выберите плоскую грань или плоскость и нажмите Ctrl+V: копия встанет на неё (вытягивание и вращение берут с собой свой эскиз). То же делает перетаскивание строки дерева на грань или плоскость с Ctrl. Ссылки, которые нельзя перенести (взаимосвязи «на кромке», граница «до поверхности»), перечисляются, чтобы их можно было исправить.</li>
<li><b>Папки и полоса заморозки</b>: щёлкните элемент правой кнопкой, чтобы положить его в папку (щелчок по папке открывает и закрывает её) или заморозить деталь до него; замороженные элементы не перестраиваются, пока вы их не разморозите. Поле над деревом фильтрует элементы по имени. Скругление и фаска выбирают всю цепочку касательных рёбер (распространение по касательной). Щёлкните кромку правой кнопкой при выборе: «Выбрать контур» (граница грани через неё), «Выбрать касательные» или кромки того же размера (например, все отверстия одного радиуса). <b>Скругление с разными радиусами</b> задаёт каждому ребру свой радиус: введите его в списке рёбер или щёлкните выноску ребра.</li>
<li><b>Порядок элементов</b>: перетащите элемент в дереве на другой (верхняя половина — перед ним, нижняя — после) или нажмите Alt+↑/↓. Перенос, при котором элемент окажется перед тем, что он использует, отклоняется с объяснением. У выбранного элемента ↑ отмечает то, что он использует, а ↓ — то, что использует его.</li>
<li><b>Выносное дерево</b>: пока открыта панель команды, она занимает вкладку «Элементы», а дерево конструирования появляется слева вверху в окне модели; в нём по-прежнему можно выбирать плоскости, эскизы и элементы. Сначала оно свёрнуто до имени детали: щелчок по имени раскрывает или сворачивает его.</li>
</ul>
`,
  },
  {
    id: "equations", group: "part", title: ["Equations and configurations", "Уравнения и конфигурации"],
    en: `
<ul>
<li><b>Equations</b> (Σ at the top of the Features tree): global variables, like Width = 80 or Holes = 4, that any value box can use by name (Width/2). Sketch dimensions are named like D1@Sketch1 and can drive other values too. Change a variable and everything that uses it rebuilds; the panel lists every equation in the part.</li>
<li><b>Configurations</b> (◇ at the top of the tree): variants of the part, such as long and short. Each keeps its own dimension and parameter values, variables, suppressed features and material. Add one, change values while it is active, and click ○ to switch. <b>Export table</b> saves all of them as a CSV table, one row per configuration and one column per value (lengths in mm, angles in degrees, S or U for suppressed or not, expressions allowed); edit it in a spreadsheet and <b>Import table…</b> reads it back, adding a configuration for each new row.</li>
</ul>
`,
    ru: `
<ul>
<li><b>Уравнения</b> (Σ вверху дерева элементов): глобальные переменные, например Width = 80 или Holes = 4, которые можно использовать по имени в любом поле значения (Width/2). Размеры эскизов называются как D1@Sketch1 и тоже могут управлять другими значениями. Измените переменную — и всё, что её использует, перестроится; на панели видны все уравнения детали.</li>
<li><b>Конфигурации</b> (◇ вверху дерева): варианты детали, например длинный и короткий. Каждая хранит свои значения размеров и параметров, переменные, погашенные элементы и материал. Добавьте конфигурацию, меняйте значения, пока она активна, и щёлкните ○, чтобы переключиться. <b>Экспорт таблицы</b> сохраняет их все в таблицу CSV: строка на конфигурацию и столбец на значение (длины в мм, углы в градусах, S или U — погашен или нет, допускаются выражения); отредактируйте её в электронной таблице, и <b>Импорт таблицы…</b> прочитает её обратно, добавив конфигурацию для каждой новой строки.</li>
</ul>
`,
  },
  {
    id: "select", group: "part", title: ["Selecting", "Выбор"],
    en: `
<ul>
<li>Click a face or an edge of the part for the <b>context toolbar</b> by the cursor: Sketch and Normal to on a flat face, Fillet and Chamfer on an edge, and Edit sketch / Edit feature for the feature that made it. It fades as you move away. A right-click on a face or an edge shows the same toolbar with a menu under it: Edit feature, Edit sketch, Suppress, Hide body, Normal to, Zoom to fit and Delete for the feature that made it. A right-click on empty space in the view lists your last five commands (<b>Recent commands</b>), newest first, above Zoom to fit, Isometric and Normal to.</li>
<li><b>Ctrl+click</b> faces and edges to select several (they turn blue; Ctrl+click again takes one out, a plain click or Esc clears them). Fillet and Chamfer then start with all the selected edges, Shell, Delete Face and Move Face with all the selected faces.</li>
<li><b>Selection</b>: with several faces or edges picked, a list at the bottom left of the view names each with the feature that made it (× takes one out). Faces or edges picked before a command fill it: Fillet and Chamfer take every edge of the picked faces, a flat face is Mirror's plane, an edge or a face a pattern's direction.</li>
<li><b>Box selection</b>: drag with the left button from empty space beside the part. Left to right (solid blue box) selects the faces and edges wholly inside it, right to left (dashed green box) those it crosses; only what you can see, as the selection filter allows. Hold Ctrl to add to the selection. A drag that starts on the part still turns the view.</li>
<li><b>Lasso selection</b>: turn on <b>More ▸ Lasso selection</b> on the bar above the view, and a drag from empty space draws a freehand outline instead of a box (in parts and assemblies). Draw it clockwise to select what lies wholly inside, anticlockwise (dashed green) to also take what it touches. The selection filter and Ctrl work as with the box.</li>
<li><b>Cursor glyphs</b>: a small icon beside the pointer tells what a click would pick: a face, an edge, a vertex, a snap point such as a midpoint or centre, a plane, or in a sketch a curve or point.</li>
<li><b>F5</b> or <b>Filter</b> opens the selection filter: turn faces, edges or vertices off so clicks pick only what you need, in measuring and modelling alike. Clear picks everything again. <b>Alt+click</b> selects the face hidden behind the one under the cursor; Alt+click again at the same spot for the next.</li>
<li><b>Select other…</b>: right-click a face or an edge to pick one hidden behind it, with no command running or inside one (Fillet, Shell, Sketch, Mate and the rest). The list shows every face and edge under the cursor, front to back; the row you point at lights up through the model, a click or Enter picks it. ↑ and ↓ walk the rows, Esc closes the list. Alt+click works inside part commands too.</li>
<li><b>In a command</b>: 📏 in the panel's title row (or M) makes clicks measure with Smart measure instead of picking for the feature; Esc goes back to picking. Extrude, Cut or Revolve with no sketch to use start one and carry on when you leave it. Right-click a feature in the tree ▸ <b>Add comment…</b> for a note shown as 💬 on its row.</li>
</ul>
`,
    ru: `
<ul>
<li>Щелчок по грани или ребру детали открывает у курсора <b>контекстную панель</b>: «Эскиз» и «Перпендикулярно» на плоской грани, «Скругление» и «Фаска» на ребре, а также «Изменить эскиз» / «Изменить элемент» для создавшего её элемента. Панель гаснет, когда курсор уходит. Щелчок правой кнопкой по грани или ребру показывает ту же панель и меню под ней: «Изменить элемент», «Изменить эскиз», «Погасить», «Скрыть тело», «Перпендикулярно», «Показать всё» и «Удалить» для создавшего её элемента. Щелчок правой кнопкой по пустому месту вида показывает пять последних команд (<b>Последние команды</b>), сначала самую новую, над «Показать всё», «Изометрией» и «Перпендикулярно».</li>
<li><b>Ctrl+щелчок</b> по граням и рёбрам выбирает сразу несколько (они подсвечиваются синим; повторный Ctrl+щелчок убирает элемент, простой щелчок или Esc снимают выбор). «Скругление» и «Фаска» затем начинаются со всех выбранных рёбер, «Оболочка», «Удалить грань» и «Переместить грань» — со всех выбранных граней.</li>
<li><b>Выбор</b>: когда выбрано несколько граней или рёбер, список внизу слева в окне называет каждое вместе с элементом, который его создал (× убирает одно). Грани и рёбра, выбранные до команды, сразу попадают в неё: скругление и фаска берут все рёбра выбранных граней, плоская грань становится плоскостью зеркального отражения, ребро или грань — направлением массива.</li>
<li><b>Выбор рамкой</b>: протяните левой кнопкой от пустого места рядом с деталью. Слева направо (сплошная синяя рамка) выбираются грани и рёбра, целиком попавшие в рамку, справа налево (зелёная пунктирная) — те, что она пересекает; только видимые и разрешённые фильтром выбора. С Ctrl они добавляются к выбору. Протяжка, начатая на детали, по-прежнему поворачивает вид.</li>
<li><b>Выбор лассо</b>: включите <b>Ещё ▸ Выбор лассо</b> на панели над видом — тогда протягивание от пустого места рисует произвольный контур вместо рамки (в детали и в сборке). Обведите по часовой стрелке, чтобы выбрать целиком попавшее внутрь, против часовой (зелёный пунктир) — также всё, чего контур касается. Фильтр выбора и Ctrl работают как с рамкой.</li>
<li><b>Значки у курсора</b>: маленький значок рядом с указателем показывает, что выберет щелчок: грань, ребро, вершину, точку привязки (середину, центр), плоскость, а в эскизе — кривую или точку.</li>
<li><b>F5</b> или кнопка <b>«Фильтр»</b> открывает фильтр выбора: отключите грани, рёбра или вершины, чтобы щелчок выбирал только нужное — и при измерении, и при моделировании. «Сбросить» снова разрешает всё. <b>Alt+щелчок</b> выбирает грань, скрытую за гранью под курсором; повторный Alt+щелчок в том же месте — следующую.</li>
<li><b>Выбрать другое…</b>: щёлкните грань или ребро правой кнопкой, чтобы выбрать то, что скрыто за ними, без команды или внутри неё (скругление, оболочка, эскиз, сопряжение и другие). Список показывает все грани и рёбра под курсором, от ближних к дальним; строка под указателем подсвечивает свою грань сквозь модель, щелчок или Enter выбирает её. ↑ и ↓ ходят по строкам, Esc закрывает список. Alt+щелчок работает и внутри команд детали.</li>
<li><b>Внутри команды</b>: 📏 в строке заголовка панели (или M) переключает щелчки на умное измерение вместо выбора для элемента; Esc возвращает к выбору. Вытягивание, вырез или вращение без свободного эскиза сами начинают эскиз и продолжают команду после выхода из него. Правый щелчок по элементу в дереве ▸ <b>Добавить комментарий…</b> — заметка, показанная значком 💬 в его строке.</li>
</ul>
`,
  },
  {
    id: "part-files", group: "part", title: ["Part files and snapshots", "Файлы деталей и снимки"],
    en: `
<h3>Files</h3>
<ul>
<li><b>Save</b> (<kbd>Ctrl</kbd>+<kbd>S</kbd>) writes a <code translate="no">.mcadprt</code> part file; open it again with Open. <b>STEP</b> exports the solid for other CAD programs.</li>
<li>Unsaved changes are kept in the browser: after a crash or a closed tab the start screen offers to recover them.</li>
<li><b>Snapshots</b>: every save keeps a snapshot of the part in this browser (the last 20). Open them from the ▾ next to Save to restore one or open it as a copy.</li>
<li>All the measuring, section, mass and export tools work on the part as on an opened model.</li>
</ul>
`,
    ru: `
<h3>Файлы</h3>
<ul>
<li><b>Сохранить</b> (<kbd>Ctrl</kbd>+<kbd>S</kbd>) записывает файл детали <code translate="no">.mcadprt</code>; откройте его снова кнопкой «Открыть». <b>STEP</b> экспортирует тело для других CAD-программ.</li>
<li>Несохранённые изменения хранятся в браузере: после сбоя или закрытой вкладки начальный экран предложит их восстановить.</li>
<li><b>Снимки</b>: каждое сохранение оставляет снимок детали в этом браузере (последние 20). Откройте их через ▾ рядом с «Сохранить», чтобы восстановить снимок или открыть его как копию.</li>
<li>Все инструменты измерений, сечений, массы и экспорта работают с деталью так же, как с открытой моделью.</li>
</ul>
`,
  },
  {
    id: "materials", group: "part", title: ["Materials", "Материалы"],
    keys: "material library density steel aluminium plastic my materials custom body material default material import export материал библиотека плотность сталь алюминий пластик мои материалы тело по умолчанию импорт экспорт",
    en: `
${fig("mat-dialog", "The material library: categories on the left, the search box, the list and the picked material's properties with their source")}
${steps(["Double-click the part's name at the top of the tree and click <b>Material</b> (or <b>Material</b> on the Mass page).", "Pick a category, or type a name, grade or designation in the search box.", "Select a material to see its properties; Enter or a double-click applies it.", "The part's mass, the mass properties, cut lists, BOMs and analyses now use it."])}
<ul>
<li><b>The library</b>: 170 materials: steels, stainless steels, cast irons, aluminium, copper, titanium and nickel alloys, other metals, plastics, rubbers, composites, glass and ceramics, woods. A name, a grade or another standard's designation (1.4301, AISI 316L, Д16Т) all find the material. The right side shows its density, elastic modulus, Poisson's ratio, yield and tensile strength, thermal conductivity, specific heat and thermal expansion, with the source; strengths from product standards are the minimum values, the others typical, and a dash means the source gives none. <b>Checked against:</b> links to the public page a material's values were compared with; a material that has not been compared yet says so. Use the supplier's certificate for design.</li>
<li><b>Colour</b>: <b>Use the material's colour</b> colours the part too. The colour can still be changed in the part's properties.</li>
<li><b>Your own materials</b>:<ul class="hp-sub">
<li><b>New material…</b> adds one to My materials (only a name and a density are needed; add the other values for analyses), <b>Add to my materials</b> copies a library material so you can change it.</li>
<li><b>New library…</b> groups your materials, for example by supplier or project.</li>
<li><b>Export…</b> saves the shown library to a file and <b>Import…</b> reads one back, on another computer too. Your materials are kept in this browser (in the desktop app, in its settings folder); a part keeps its material's values in its file, so it opens the same anywhere.</li>
</ul></li>
<li><b>A material per body</b>: in a part with several bodies, right-click a body in the Bodies folder (or several, with Ctrl) and pick <b>Material…</b>. Bodies without one use the part's. Mass properties weigh each body by its own density, and the drawing title block and BOM list every material used.</li>
<li><b>In an assembly</b>: right-click a component and pick <b>Material…</b>: the part's material changes for every copy of it in the assembly.</li>
<li><b>Material of new parts</b>: <b>Settings ▸ Materials</b> picks the material every new part starts with; parts you already have keep theirs. The same page lists your libraries.</li>
</ul>
<p>${tryIt("settings:materials", "Open Materials settings")} ${tryIt("page:mass", "Open Mass")}</p>
${also("See also", [["explode-mass", "Exploded view, mass and export"], ["bodies", "Multibody parts"], ["part-start", "Start a part"]])}
`,
    ru: `
${fig("mat-dialog", "Библиотека материалов: категории слева, поиск, список и свойства выбранного материала с источником")}
${steps(["Дважды щёлкните название детали в начале дерева и нажмите <b>Материал</b> (или <b>Материал</b> на странице массы).", "Выберите категорию или введите в поиск название, марку или обозначение.", "Выделите материал, чтобы увидеть его свойства; Enter или двойной щелчок применяет его.", "Теперь масса детали, массовые характеристики, списки вырезов, спецификации и анализ используют этот материал."])}
<ul>
<li><b>Библиотека</b>: 170 материалов: стали, нержавеющие стали, чугуны, алюминиевые, медные, титановые и никелевые сплавы, другие металлы, пластики, резины, композиты, стекло и керамика, древесина. Материал находится по названию, марке или обозначению по другому стандарту (1.4301, AISI 316L, Д16Т). Справа показаны плотность, модуль упругости, коэффициент Пуассона, пределы текучести и прочности, теплопроводность, теплоёмкость и тепловое расширение с указанием источника; прочность по стандартам на продукцию дана минимальная, остальные значения типовые, прочерк означает, что в источнике значения нет. <b>Сверено с:</b> ведёт на открытую страницу, с которой сверены значения; если материал ещё не сверен, это указано. Для расчёта конструкции берите сертификат поставщика.</li>
<li><b>Цвет</b>: <b>Взять цвет материала</b> заодно окрашивает деталь. Цвет можно поменять в свойствах детали.</li>
<li><b>Свои материалы</b>:<ul class="hp-sub">
<li><b>Новый материал…</b> добавляет материал в «Мои материалы» (нужны только название и плотность; для анализа добавьте остальные значения), <b>Добавить в мои материалы</b> копирует материал библиотеки, чтобы его можно было изменить.</li>
<li><b>Новая библиотека…</b> собирает ваши материалы, например по поставщику или проекту.</li>
<li><b>Экспорт…</b> сохраняет показанную библиотеку в файл, а <b>Импорт…</b> читает его обратно, в том числе на другом компьютере. Ваши материалы хранятся в этом браузере (в настольном приложении — в папке его настроек); деталь хранит значения своего материала в файле и открывается одинаково везде.</li>
</ul></li>
<li><b>Материал тела</b>: в детали из нескольких тел щёлкните правой кнопкой тело в папке «Тела» (или несколько, с Ctrl) и выберите <b>Материал…</b>. Тела без своего материала берут материал детали. Массовые характеристики учитывают плотность каждого тела, а основная надпись чертежа и спецификация перечисляют все материалы.</li>
<li><b>В сборке</b>: щёлкните компонент правой кнопкой и выберите <b>Материал…</b>: материал детали меняется у всех её экземпляров в сборке.</li>
<li><b>Материал новых деталей</b>: <b>Настройки ▸ Материалы</b> задаёт материал, с которым начинается каждая новая деталь; уже созданные детали сохраняют свой. На той же странице перечислены ваши библиотеки.</li>
</ul>
<p>${tryIt("settings:materials", "Открыть настройки материалов")} ${tryIt("page:mass", "Открыть массу")}</p>
${also("См. также", [["explode-mass", "Разнесённый вид, масса и экспорт"], ["bodies", "Многотельные детали"], ["part-start", "Начало работы с деталью"]])}
`,
  },
];
