// Carried over from the old Help pages; rewritten topic by topic with pictures.
import type { Topic } from "../types";
import { fig, tryIt } from "../h";

export const TOPICS: Topic[] = [
  {
    id: "weldments", group: "weldments", title: ["Weldments", "Сварные конструкции"],
    en: `
${fig("weld-member", "Structural Member on a rectangle sketch: one body per line, corners mitred")}
${fig("weld-cutlist", "The cut list: lengths, end angles, mass and stock bars")}
<p>Every weldment command is on the Weldments tab of the command bar.</p>
<h3>Structural members</h3>
<ul class="hp-pts">
<li><b>Structural Member</b> sweeps a standard profile (EN 10219 square, rectangular and round tube, EN 10056 equal and unequal angle, DIN 1026 UPN and EN 10365 UPE channels, EN 10365 IPE, HEA, HEB and HEM and DIN 1025 IPN beams, flat, square and round bar) along the lines of a sketch or 3D sketch, one body per line; where two lines meet end to end the corner is mitred or butted (End butt 1: the first line runs through). Where three or more lines meet, the first runs through and the others stop square at its faces. Arcs of the sketch become bent members (the profile is revolved, the cut list gives the arc length); where a line runs on smoothly from an arc nothing is cut, at a sharp corner a line runs through an arc and two arcs are mitred.</li>
<li><b>Merge arc segment bodies</b> makes an arc and the segments that run on tangent from it one bent body, listed once in the cut list with its whole length.</li>
<li><b>Merge miter trimmed bodies</b> makes the members of each mitred corner one body (a welded frame of four mitred tubes becomes one body; with a weld gap they don't touch and stay apart); the cut list gives such a body once with the lengths of its segments added up.</li>
<li><b>Butt end</b> picks a <b>Simple cut</b> (flat, square to the face it stops at) or a <b>Coped cut</b>, which follows the shape of the member it stops at, such as a saddle where a round tube meets another. Under <b>Corners</b> each corner can get its own treatment, or click the callout shown at each corner in the view and pick one there (a bold callout has its own treatment).</li>
<li><b>Weld gap</b> leaves a gap at every corner (split between the two ends of a mitre), and a <b>Description</b> replaces the profile name in the cut list.</li>
<li><b>Custom profile (sketch)</b> uses the largest closed region of a 2D sketch (holes included), with the sketch origin on the path.</li>
<li><b>Profile position</b> can also put any point of the profile sketch on the path.</li>
<li><b>Locate profile</b> (beside it, for each group too) shows the profile's points at the start of the path in the view: click one and it moves onto the path. The profile can sit on any of nine points of its box, turn and mirror.</li>
<li><b>Alignment</b> points the profile's vertical or horizontal axis along a straight sketch line (a 3D sketch line, say), square to each segment, before the rotation angle: handy for members of a 3D sketch that should all face one way. Tick segments in the panel, or click a line or arc of the sketch (or a face of the member) in the view; a second click unticks it. Put segments in a <b>new group</b> (the list next to each segment) to give them their own position, rotation and mirror.</li>
</ul>
<h3>Trim and extend</h3>
<ul class="hp-pts">
<li><b>Trim/Extend</b> cuts members back to a flat face's plane, a standard or reference plane (the <b>Plane</b> list) or another body, or lengthens them up to it. Its <b>End miter</b> corner type joins two members from different features: both are lengthened to where their axes meet and cut on the plane halving the corner.</li>
<li><b>End butt 1</b> and <b>End butt 2</b> butt them instead, one member stopping at the other's side and the other running on to its far side. Its <b>Weld gap</b> stops the trimmed members that far short of the boundary (an end miter splits it between the two ends). Against a body, <b>Body trim</b> follows the body's shape and <b>Planar trim</b> gives a flat end square to the member where it first meets the body.</li>
</ul>
<h3>End caps and gussets</h3>
<ul class="hp-pts">
<li><b>End Cap</b> closes open ends with a plate (thickness, inset, sharp corners chamfered or rounded; drag its arrow to change the thickness):</li>
<li><b>Outward</b> adds it past the end, <b>Inward</b> keeps the overall length by cutting the member back, <b>Internal</b> fits it inside a tube with a clearance, flush with the end.</li>
<li><b>Use thickness ratio</b> sets the inset as a multiple of the member's wall thickness (0.5 on a 3 mm tube = 1.5 mm), so caps on different tubes follow their walls.</li>
<li><b>Gusset</b> puts a triangular or polygonal plate in the corner between two flat faces (drag its two arrows to change the leg lengths), at the middle, start or end of the corner, moved by an <b>Offset</b>, with its thickness on the inner side, both sides or the outer side of an end location. A polygonal gusset has a flat at each end: the <b>Other end</b> takes the same width, its own width, or follows a <b>Profile angle</b> (the sloping edge's angle from face 1); the inner corner's chamfer can have a <b>different distance along face 2</b>.</li>
</ul>
<h3>Weld beads</h3>
<ul class="hp-pts">
<li><b>Fillet Bead</b> adds a triangular weld bead where faces of two sets meet: along straight edges, round ones (a tube on a plate, the round corners of a hollow section) or any curved edge (the ellipse of a tube standing tilted on a plate, the saddle where two tubes meet), its cross-section following the angle between the faces. With <b>Tangent propagation</b> (on by default) a picked face brings in the faces that run on smoothly from it, so one side of a square tube gives a bead all round it; pieces that meet end to end become one bead, and the cut list gives its length along the root.</li>
<li><b>From/to length</b> (under Bead length) welds only part of each run of edges: from the <b>Start offset</b> for the <b>Length</b>, measured from the other end with <b>Start from the other end</b>; the symbol then shows the length, and an intermittent weld fills just that stretch.</li>
<li><b>Intermittent weld</b> lays welds of a set length every pitch (centre to centre) along each run of edges.</li>
<li><b>Staggered</b> starts every other run half a pitch on, so the welds on two sides of a joint alternate.</li>
<li><b>Weld both sides</b> also welds the other side of each flat plate picked in set 1 (the symbol then shows two triangles, ◺◹). Untick <b>Equal leg lengths</b> for an unequal leg fillet:</li>
<li><b>Leg on set 1</b> runs along the faces of set 1 and <b>Leg on set 2</b> along those of set 2 (the symbol and the cut list show them as 6×8). Each bead shows its <b>weld symbol</b> in the view in ISO 2553 short form (◺, leg size z, weld length, Z when staggered, pitch in brackets); click it to edit the bead, or untick <b>Show weld symbol</b>.</li>
<li><b>Weld all around</b> adds the circle (○) and <b>Field weld</b> the flag (⚑) for a weld made on site. The <b>Cut list</b> folder in the Features tree lists the same items with their quantities; clicking one highlights its bodies.</li>
</ul>
<h3>Cut list</h3>
<ul class="hp-pts">
<li><b>Cut List…</b> groups members by profile, length and end angles, plates by size and welds by leg, with quantities and mass (the part's material, else steel), and exports CSV. Other bodies of the part (an extruded base plate, an inserted body) are listed too: a flat slab as a plate of its thickness and size, any other body by its overall box. Type an item's own description, part number or notes in the dialog: they are kept with the part and go into the CSV. An item can also have its own <b>Material</b> (aluminium rails on a steel frame, say): its mass in the cut list and the CSV follow that material, and items left on <i>Part material</i> use their bodies' own materials (Bodies folder → <b>Material…</b>; the list then reads <i>Body material</i>, averaged when an item's bodies differ), else the part's. Tick <b>Exclude</b> to leave an item out of the cut list (a spare or a fixture body, say): it keeps its row, struck through, but gets no item number, adds nothing to the total mass and is left out of the CSV. To list a sub-assembly of the weldment on its own, right-click a cut list item or a body and pick <b>Create sub-weldment</b>: it gets a folder of its own in the Cut list (rename it with a double-click or F2), and other items or bodies join it with <b>Add to</b> it or leave with <b>Remove from sub-weldment</b>; an item whose bodies sit in different places is split, each part with its own quantity. The Cut list dialog heads each sub-weldment's rows with its name and the CSV adds a Sub-weldment column. Under the list, <b>Stock lengths</b> sums the members of each section (pieces and total length, excluded items left out), and the CSV ends with the same table. Type a <b>Stock bar length</b> (and the <b>Saw kerf</b>) under it to see how many bars to buy and what is left of them.</li>
<li><b>Cutting plan</b> below lists the pieces to cut from each bar.</li>
<li><b>Dissolve sub-weldment</b> puts its items back. A new Structural Member, End Cap, Gusset or Fillet Bead starts with the profile, sizes and options of the last one you made (remembered in this browser); picks, paths and descriptions always start empty. In a drawing of a weldment, Tables ▾ <b>Weld table</b> lists its fillet beads: click a view, then place the table. Each kind of bead (continuous, intermittent or staggered, by leg size z) gets a row with its total length along the root and how many beads there are, then a total row; excluded cut list items are left out, and the table follows the part.</li>
</ul>
<h3>On drawings</h3>
<ul class="hp-pts">
<li><b>Cut list table</b> (Tables ▾) puts the weldment's cut list on the sheet the same way: item numbers as in the Cut List dialog, quantity, description (the one typed for the item, else the profile, plate size or weld), length and the two end angles of each member; select it to leave the weld beads out or add a material column (the item's own material, else its bodies', else the part's) or a mass column.</li>
<li><b>Balloons</b> on a weldment part drawing number the bodies with their cut list item: click an edge of a member, plate or bead (Auto balloon does every item in the view), and stack other items under it from the balloon's panel. Placing a <b>Weld table</b> also tags each bead seen in its view with a box holding the bead's item number in the table.</li>
<li><b>Tag the beads</b> in the table's panel tags beads added later.</li>
<li><b>Model items</b> (Annotation tab) on a weldment drawing also brings each bead's weld symbol from the model, once per sheet, in the first view that shows the bead: fillet, leg size z, the length and pitch of an intermittent weld (Z when staggered), both sides, all around and field weld as set in the Fillet Bead.</li>
</ul>
${tryIt("cmd:sketch", "Start the frame sketch")}
`,
    ru: `
${fig("weld-member", "«Элемент конструкции» по эскизу прямоугольника: по телу на каждый отрезок, углы под 45°")}
${fig("weld-cutlist", "Список вырезов: длины, углы торцов, масса и заготовки")}
<p>Все команды сварных конструкций — на вкладке «Сварные конструкции» панели команд.</p>
<h3>Элементы конструкции</h3>
<ul class="hp-pts">
<li><b>Элемент конструкции</b> протягивает стандартный профиль (трубы квадратные, прямоугольные и круглые EN 10219, уголки равнополочный и неравнополочный EN 10056, швеллеры UPN DIN 1026 и UPE EN 10365, двутавры IPE, HEA, HEB и HEM EN 10365 и IPN DIN 1025, полоса, квадрат и круг) вдоль отрезков эскиза или 3D-эскиза, по телу на отрезок; где два отрезка сходятся концами, угол делается на ус или встык («Встык 1»: первый отрезок проходит насквозь). Где сходятся три и более отрезков, первый проходит насквозь, а остальные упираются в его грани. Дуги эскиза дают гнутые элементы (профиль вращается, в списке вырезов указывается длина дуги); где отрезок плавно продолжает дугу, ничего не обрезается, в остром углу отрезок проходит сквозь дугу, а две дуги соединяются на ус.</li>
<li><b>Объединять тела с дугами</b> делает дугу и плавно продолжающие её сегменты одним гнутым телом, которое указывается в списке вырезов один раз с полной длиной.</li>
<li><b>Объединять тела, обрезанные на ус</b> делает элементы каждого угла на ус одним телом (сварная рама из четырёх труб на ус становится одним телом; с зазором под сварку они не касаются и остаются отдельными); в списке вырезов такое тело указывается один раз с суммой длин его сегментов. В группе <b>Углы</b> каждому углу можно задать свою обработку, или щёлкнуть выноску у угла в окне и выбрать её там (выноска жирным — у угла своя обработка).</li>
<li><b>Зазор под сварку</b> оставляет зазор в каждом углу (на ус он делится между двумя торцами), а <b>Описание</b> заменяет название профиля в списке вырезов.</li>
<li><b>Свой профиль (эскиз)</b> берёт наибольшую замкнутую область 2D-эскиза (с отверстиями), начало эскиза лежит на траектории.</li>
<li><b>Положение профиля</b> может поставить на траекторию и любую точку эскиза профиля.</li>
<li><b>Указать положение профиля</b> (рядом, и для каждой группы) показывает точки профиля в начале траектории в окне: щёлкните точку, и она переместится на траекторию.</li>
<li><b>Торец встык</b>:</li>
<li><b>Простой рез</b> (плоский, перпендикулярно грани, в которую упирается элемент) или <b>Фигурный рез</b>, повторяющий форму этого элемента, например седло там, где круглая труба примыкает к другой. Профиль можно поставить на любую из девяти точек его габарита, повернуть и отразить.</li>
<li><b>Выравнивание</b> направляет вертикальную или горизонтальную ось профиля вдоль прямого отрезка эскиза (например, 3D-эскиза) перпендикулярно каждому сегменту, до угла поворота: удобно, когда элементы 3D-эскиза должны смотреть в одну сторону. Сегменты отмечаются на панели или щелчком по линии или дуге эскиза (или по грани элемента) в окне; повторный щелчок снимает отметку. Сегменты, перенесённые в <b>новую группу</b> (список рядом с каждым сегментом), получают своё положение, поворот и отражение профиля.</li>
</ul>
<h3>Обрезка и удлинение</h3>
<ul class="hp-pts">
<li><b>Обрезать/удлинить</b> укорачивает элементы до плоскости грани, стандартной или вспомогательной плоскости (список <b>Плоскость</b>) или другого тела либо удлиняет до них. Тип угла <b>На ус</b> соединяет два элемента из разных построений: оба удлиняются до точки пересечения осей и обрезаются плоскостью, делящей угол пополам. Типы <b>Встык 1</b> и <b>Встык 2</b> соединяют их встык: один элемент упирается в бок другого, а другой продолжается до его дальней стороны.</li>
<li><b>Зазор под сварку</b> останавливает обрезаемые элементы на таком расстоянии от границы (при угловом соединении он делится между двумя концами). При обрезке по телу <b>Отсечение по телу</b> повторяет форму тела, а <b>Плоское отсечение</b> даёт плоский торец, перпендикулярный элементу, там, где он впервые касается тела.</li>
</ul>
<h3>Заглушки и косынки</h3>
<ul class="hp-pts">
<li><b>Заглушка</b> закрывает открытые торцы пластиной (толщина, отступ, фаски или скругления на острых углах; толщину можно менять, перетаскивая стрелку):</li>
<li><b>Наружу</b> добавляет её за торцом, <b>Внутрь</b> сохраняет общую длину, укорачивая элемент, <b>Внутренняя</b> вставляет её в трубу с зазором заподлицо с торцом.</li>
<li><b>Использовать коэффициент толщины</b> задаёт отступ кратным толщине стенки элемента (0,5 на трубе 3 мм = 1,5 мм), так что заглушки на разных трубах следуют их стенкам.</li>
<li><b>Косынка</b> ставит треугольную или многоугольную пластину в угол между двумя плоскими гранями (длины катетов меняются перетаскиванием двух стрелок) посередине, в начале или в конце угла, со <b>Смещением</b>, а толщина у конца откладывается внутрь, в обе стороны или наружу. У многоугольной косынки на каждом конце площадка:</li>
<li><b>Другой конец</b> берёт ту же ширину, свою ширину или задаётся <b>Углом профиля</b> (угол наклонной кромки от грани 1); фаска внутреннего угла может иметь <b>другое расстояние по грани 2</b>.</li>
</ul>
<h3>Сварные швы</h3>
<ul class="hp-pts">
<li><b>Угловой шов</b> добавляет треугольный сварной шов там, где грани двух наборов сходятся: по прямым рёбрам, по круглым (труба на пластине, скруглённые углы профильной трубы) или по любым кривым (эллипс трубы, стоящей на пластине наклонно, седло на стыке двух труб), а его сечение следует углу между гранями. С <b>распространением по касательной</b> (включено по умолчанию) выбранная грань добавляет гладко продолжающие её грани, так что одна сторона квадратной трубы даёт шов по всему периметру; куски, сходящиеся концами, объединяются в один шов, а в списке вырезов указывается его длина по корню.</li>
<li><b>От/до</b> (в списке Протяжённость шва) варит только часть каждой цепочки рёбер: от <b>Смещения начала</b> на заданную <b>Длину</b>, а с флажком <b>Отсчитывать от другого конца</b> — от другого конца; обозначение тогда показывает длину, а прерывистый шов заполняет только этот участок.</li>
<li><b>Прерывистый шов</b> кладёт швы заданной длины через каждый шаг (между центрами) вдоль каждой цепочки рёбер.</li>
<li><b>В шахматном порядке</b> каждая вторая цепочка начинается на полшага дальше, так что швы по двум сторонам соединения чередуются.</li>
<li><b>Шов с обеих сторон</b> приваривает и другую сторону каждой плоской пластины, выбранной в наборе 1 (в обозначении тогда два треугольника, ◺◹). Если снять флажок <b>Равные катеты</b>, шов получается с неравными катетами:</li>
<li><b>Катет на наборе 1</b> откладывается по граням набора 1, а <b>Катет на наборе 2</b> — по граням набора 2 (в обозначении и в списке вырезов они показаны как 6×8). На каждом шве в окне показано его <b>обозначение</b> в краткой форме ISO 2553 (◺, катет z, длина шва, Z для шахматного, шаг в скобках); щелчок открывает шов для правки, а флажок <b>Показывать обозначение шва</b> его скрывает.</li>
<li><b>Шов по замкнутому контуру</b> добавляет кружок (○), а <b>Монтажный шов</b> — флажок (⚑) для шва, выполняемого на месте монтажа. Папка <b>Список вырезов</b> в дереве построения показывает те же позиции с количеством; щелчок по позиции подсвечивает её тела.</li>
</ul>
<h3>Список вырезов</h3>
<ul class="hp-pts">
<li><b>Список вырезов…</b> группирует элементы по профилю, длине и углам торцов, пластины по размеру и швы по катету, с количеством и массой (по материалу детали, иначе сталь), и экспортирует CSV. Остальные тела детали (вытянутая опорная пластина, вставленное тело) тоже попадают в список: плоская плита как пластина своей толщины и размера, любое другое тело по габаритам. Собственное описание, обозначение и примечания позиции вводятся прямо в окне: они сохраняются в детали и попадают в CSV. Позиции можно задать и свой <b>Материал</b> (например, алюминиевые направляющие на стальной раме): её масса в списке и в CSV считается по этому материалу, а позиции с <i>Материалом детали</i> берут собственный материал своих тел (папка «Тела» → <b>Материал…</b>; в списке тогда стоит <i>Материал тела</i>, а у тел из разных материалов берётся среднее), иначе материал детали. Флажок <b>Исключить</b> убирает позицию из списка вырезов (например, запасную деталь или тело оснастки): строка остаётся зачёркнутой, но без номера позиции, не входит в общую массу и не попадает в CSV. Чтобы выделить часть сварной конструкции в отдельный список, щёлкните позицию списка вырезов или тело правой кнопкой и выберите <b>Создать сварной подузел</b>: он получает свою папку в Списке вырезов (переименование двойным щелчком или F2), другие позиции и тела добавляются в него командой <b>Добавить в</b> или убираются командой <b>Убрать из сварного подузла</b>; позиция, тела которой оказались в разных местах, делится, и у каждой части своё количество. В окне Списка вырезов строки подузла идут под его названием, а в CSV добавляется столбец Sub-weldment. Под списком таблица <b>Заготовки по сечениям</b> суммирует элементы каждого сечения (число штук и общая длина, без исключённых позиций); CSV заканчивается той же таблицей. Введите под ней <b>Длину прутка</b> (и <b>Ширину пропила</b>), чтобы увидеть, сколько прутков купить и какой останется остаток.</li>
<li><b>План раскроя</b> ниже перечисляет заготовки из каждого прутка.</li>
<li><b>Расформировать сварной подузел</b> возвращает его позиции обратно. Новый элемент конструкции, заглушка, косынка или угловой шов начинается с профиля, размеров и параметров последнего созданного (они запоминаются в этом браузере); выбранные грани, траектории и описания всегда начинаются пустыми. На чертеже сварной конструкции Обозначения ▾ <b>Таблица сварных швов</b> перечисляет её угловые швы: щёлкните вид, затем место таблицы. Каждый вид шва (сплошной, прерывистый или шахматный, по катету z) получает строку с суммарной длиной по корню и числом швов, в конце итоговая строка; исключённые из списка вырезов позиции не входят, а таблица следует за деталью.</li>
</ul>
<h3>На чертеже</h3>
<ul class="hp-pts">
<li><b>Таблица списка вырезов</b> (Обозначения ▾) так же ставит на лист список вырезов: номера позиций как в диалоге «Список вырезов…», количество, описание (введённое для позиции, иначе профиль, размер пластины или шов), длину и два угла торцов каждого элемента; выделите её, чтобы убрать сварные швы или добавить столбец материала (собственный материал позиции, иначе материал её тел, иначе материал детали) или столбец массы.</li>
<li><b>Позиции</b> на чертеже сварной детали нумеруют тела по позициям списка вырезов: щёлкните ребро элемента, пластины или шва («Расставить позиции» проставит все позиции вида), а другие позиции можно добавить под ней стопкой в панели позиции. Вставка <b>таблицы сварных швов</b> заодно помечает каждый видимый на её виде шов рамкой с номером его строки в таблице; кнопка <b>Пометить швы</b> в панели таблицы помечает швы, добавленные позже.</li>
<li><b>Размеры модели</b> (вкладка «Аннотация») на чертеже сварной конструкции также переносят из модели обозначение каждого шва, по одному на лист, на первый вид, где шов виден: угловой шов, катет z, длина и шаг прерывистого шва (Z для шахматного), с обеих сторон, по контуру и монтажный, как задано в угловом шве.</li>
</ul>
${tryIt("cmd:sketch", "Начать эскиз рамы")}
`,
  },
];
