// Carried over from the old Help pages; rewritten topic by topic with pictures.
import type { Topic } from "../types";
import { fig, tryIt } from "../h";

export const TOPICS: Topic[] = [
  {
    id: "sketch-basics", group: "sketch", title: ["Sketch basics", "Основы эскиза"],
    en: `
${fig("sketch-rect", "Sketch on the Top plane: a rectangle, then a typed size")}
<h3>Sketch</h3>
<ul>
<li><b>Sketch</b>, then pick <b>Top (XY)</b>, <b>Front (XZ)</b>, <b>Right (YZ)</b> or a flat face of the part (a face picked with Smart measure is used at once). The view turns to face the sketch.</li>
<li>Draw with <b>Line</b>, <b>Rectangle</b>, <b>Centre rectangle</b>, <b>Circle</b>, <b>3-point circle</b>, <b>Arc</b>, <b>3-point arc</b>, <b>Polygon</b> (sides in the panel) and <b>Point</b>.<ul class="hp-sub">
<li><b>Trim</b> (T) removes the clicked piece of a curve up to where it crosses others.</li>
<li><b>Fillet</b> (F) rounds the corner of two lines with the radius set in the panel. Points snap to ends, centres, curves and the origin; horizontal, vertical and coincident relations are added as you draw. While a <b>Line</b> chain is open, press <b>A</b> (or move back onto its last point and away) to draw a <b>tangent arc</b> from its end; after the arc the chain goes on as lines.</li>
<li><b>Centerline</b> and <b>Midpoint line</b> (Line ▾) draw construction lines and lines centred on the first click.</li>
<li><b>Tangent arc</b> (Arc ▾) starts on the end of a line or arc you click and keeps chaining tangent arcs until Esc.</li>
</ul></li>
</ul>
<p>Tools with a <b>▾</b> hold related ones (Rectangle, Circle, Arc, Trim, Fillet, Offset); the button keeps the last one you picked. The Rectangle ▾ menu also has <b>3-point corner rectangle</b> (two corners for the first side at any angle, then the width), <b>3-point centre rectangle</b> (centre, middle of a side, then a corner) and <b>Parallelogram</b> (three corners).</p>
<ul class="hp-pts">
<li><b>Slot</b> (W): click both centres, then the width. The Slot ▾ menu also has <b>Centerpoint straight slot</b> (centre, one end, width), <b>Centerpoint arc slot</b> (arc centre, start, end counter-clockwise, width) and <b>3-point arc slot</b> (start, end, a point on the arc, width); with <b>Add dimensions</b> ticked in the panel, the width and the length or radius become dimensions and the Modify box opens on each (it is off at first).</li>
<li><b>Perimeter circle</b> (Circle ▾ menu): click three points or curves; the circle passes through the points and touches the lines, circles and arcs you click (three sides of a triangle give its inscribed circle).</li>
<li><b>Ellipse</b> (in the Circle ▾ menu): click the centre, the end of the major axis, then a point on the ellipse.</li>
<li><b>Partial ellipse</b> adds a start and an end, counter-clockwise. Dimension an ellipse between its centre and its axis points.</li>
<li><b>Spline</b> (in the Line ▾ menu): click the points it passes through; double-click ends it, clicking the first point again closes it. Drag a point to reshape it.</li>
<li><b>Style spline</b> (also in the Line ▾ menu) takes the clicks as its control polygon: the curve starts and ends at the first and last points and is pulled towards the others without passing through them; double-click, or click the last point again, to end it, and drag the control points to reshape it.</li>
<li><b>Parabola</b> and <b>Conic</b> are in the Circle ▾ menu: a parabola takes the focus, the vertex, then the start and the end; a conic takes the start, the end, the top vertex where the end tangents meet, then a point it passes through, which sets <b>rho</b> (below 0.5 an ellipse, 0.5 a parabola, above a hyperbola; change it in the panel).</li>
<li><b>Equation driven curve</b> (Line ▾ menu): type y = f(x), or x(t) and y(t), and the range in the panel (millimetres, angles in radians), then <b>Add curve</b>; its ends are fixed. All three extrude exactly like other curves.</li>
<li><b>Extend</b> (E) lengthens a line or arc to the next curve.</li>
<li><b>Split</b> cuts it in two where you click.</li>
<li><b>Jog line</b> (Trim ▾ menu) steps a line out: click it where the jog starts, then where it ends and how far out (the new lines stay parallel and square to it).</li>
<li><b>Segment</b> (Trim ▾ menu) divides the line, arc or circle you click into equal pieces: set how many in the panel and whether they are marked by sketch points on it or cut into that many lines or arcs (lines stay collinear and equal); with <b>Add dimensions</b> on (quick bar ↔, sketch panel or Preferences) a new line, rectangle, parallelogram, polygon, circle or arc gets its sizes as dimensions at once and the Modify box opens on each: type a value and press Enter, or click on to keep the drawn size (a line chain carries on with that click); sketch <b>Chamfer</b> bevels the corner of two lines.</li>
<li><b>Offset entities</b> (O): move to the side to offset to and click a curve; a chain of joined lines and arcs is offset as a whole, corners re-joined.</li>
<li><b>Convert entities</b> copies the model edges you click (or all edges of a face) into the sketch, fixed in place.</li>
<li><b>Intersection curve</b> (in the Offset ▾ menu) adds, fixed, the curves where the sketch plane cuts the faces you click: lines on flat faces, circles and arcs on round faces square to the sketch, splines elsewhere.</li>
<li><b>Text</b> (in the Point ▾ menu): type the text, pick a font (sans, serif or monospace, bold, italic) and the capital-letter height in the panel, then click where the baseline starts. The letters are closed regions, so Extrude embosses them and Cut engraves them; select the text to change it or its angle, and drag or dimension its start point.</li>
<li><b>Along curve</b> lays the baseline along a line, arc, circle, spline or ellipse of the sketch (make it construction), starting where the start point is nearest.</li>
<li><b>Flip side</b> runs it the other way, so text round a circle stands on top instead of hanging inside.</li>
</ul>
<ul>
<li><b>Dimension</b>: click a line, circle or arc (or two items), then where the value goes, and type it. Values accept units and arithmetic, such as <code>25.4 mm</code>, <code>1in</code>, <code>100/3</code> or <code>30deg</code>. Double-click a dimension to change it. Dimension from a point (or a parallel line) to a construction line (centerline), picking the point first, and place the value on the far side of the centerline: it becomes a ⌀ diameter, as for a revolve profile. Horizontal and Vertical ordinate (in the Dimension ▾ menu) dimension a row of points from one base: click the base, where the values go, then each point.<ul class="hp-sub">
<li><b>Arc length</b>: click an arc and both its end points (in any order), then where the value goes (◠).</li>
<li><b>Arc condition</b>: Shift+click a circle or arc for a distance to its near side (on the side towards the other item) or far side (away from it) instead of its centre; right-click the dimension to switch it between Centre, Near side and Far side.</li>
</ul></li>
<li>Select items (Ctrl+click for more) to add relations in the panel: parallel, perpendicular, equal, tangent, concentric, midpoint, symmetric, fix, or press <b>K</b> for a menu of them at the cursor. <b>Construction</b> (Q) turns the selected curves into reference geometry, for example a revolve axis; it is drawn dashed and left out of profiles. With nothing selected, Construction turns on <b>For construction</b>: what you draw next is construction geometry until you press it again. Colours: blue = under defined (can still move), black = fully defined, red = over defined; the status bar says which while the sketch is open.</li>
<li>The panel lists the sketch's relations: click one to select it, ✕ deletes it.</li>
<li>Colours: blue can still move, black is fully defined, red is over-defined. The panel shows the remaining degrees of freedom. Select an item to see orange arrows where it can still move. Drag geometry to try it.</li>
<li>When a sketch is over-defined, the <b>Sketch assistant</b> in the panel lists the relations and dimensions whose deletion makes it solve again. <b>Show</b> highlights them in the sketch, and <b>Delete</b> removes them.</li>
<li>✓ or <kbd>Enter</kbd> leaves the sketch; ✕ asks before discarding its changes.</li>
</ul>
${tryIt("cmd:sketch", "Start a sketch")}
`,
    ru: `
${fig("sketch-rect", "Эскиз на плоскости «Сверху»: прямоугольник, затем введённый размер")}
<h3>Эскиз</h3>
<ul>
<li><b>Эскиз</b>, затем выберите <b>Сверху (XY)</b>, <b>Спереди (XZ)</b>, <b>Справа (YZ)</b> или плоскую грань детали (грань, выбранная умным измерением, берётся сразу). Вид поворачивается к эскизу.</li>
<li>Рисуйте инструментами <b>Отрезок</b>, <b>Прямоугольник</b>, <b>Прямоугольник от центра</b>, <b>Окружность</b>, <b>Окружность по 3 точкам</b>, <b>Дуга</b>, <b>Дуга по 3 точкам</b>, <b>Многоугольник</b> (число сторон на панели) и <b>Точка</b>.<ul class="hp-sub">
<li><b>Отсечь</b> (T) удаляет щёлкнутый участок кривой до пересечений с другими.</li>
<li><b>Скругление</b> (F) скругляет угол двух отрезков радиусом с панели. Точки привязываются к концам, центрам, кривым и началу координат; взаимосвязи горизонтальности, вертикальности и совпадения добавляются при рисовании. Пока цепочка <b>Отрезка</b> не завершена, нажмите <b>A</b> (или вернитесь курсором к её последней точке и уведите его), чтобы нарисовать от её конца <b>касательную дугу</b>; после дуги цепочка продолжается отрезками.</li>
<li><b>Осевая линия</b> и <b>Линия через середину</b> (Отрезок ▾) рисуют вспомогательные линии и линии с серединой в первой точке.</li>
<li><b>Касательная дуга</b> (Дуга ▾) начинается в щёлкнутом конце отрезка или дуги и продолжает цепочку касательных дуг до Esc.</li>
</ul></li>
</ul>
<p>Кнопки со значком <b>▾</b> объединяют родственные инструменты (прямоугольник, окружность, дуга, отсечение, скругление, смещение); на кнопке остаётся последний выбранный. В меню «Прямоугольник ▾» есть также <b>прямоугольник по 3 точкам</b> (два угла первой стороны под любым углом, затем ширина), <b>прямоугольник от центра по 3 точкам</b> (центр, середина стороны, затем угол) и <b>параллелограмм</b> (три угла).</p>
<ul class="hp-pts">
<li><b>Паз</b> (W): щёлкните оба центра, затем ширину. В меню «Паз ▾» есть также <b>прямой паз от центра</b> (центр, один конец, ширина), <b>дуговой паз от центра</b> (центр дуги, начало, конец против часовой стрелки, ширина) и <b>дуговой паз по 3 точкам</b> (начало, конец, точка на дуге, ширина); ширина и длина или радиус становятся размерами, и для каждого открывается окно изменения, если на панели отмечено <b>Добавить размеры</b> (по умолчанию выключено).</li>
<li><b>Окружность по периметру</b> (меню «Окружность ▾»): щёлкните три точки или кривые; окружность проходит через точки и касается выбранных отрезков, окружностей и дуг (три стороны треугольника дают вписанную окружность).</li>
<li><b>Эллипс</b> (в меню «Окружность ▾»): щёлкните центр, конец большой оси, затем точку на эллипсе.</li>
<li><b>частичный эллипс</b> добавляет начало и конец, против часовой стрелки. Размеры эллипса ставятся от центра до точек его осей.</li>
<li><b>Сплайн</b> (в меню «Отрезок ▾»): щёлкайте точки, через которые он проходит; двойной щелчок завершает его, повторный щелчок по первой точке замыкает. Перетаскивайте точки, чтобы изменить форму.</li>
<li><b>Сплайн по контрольным точкам</b> (тоже в меню «Отрезок ▾») строится по контрольному многоугольнику из щелчков: кривая начинается и заканчивается в первой и последней точках и тянется к остальным, не проходя через них; двойной щелчок или повторный щелчок по последней точке завершает её, а перетаскивание контрольных точек меняет форму.</li>
<li><b>Парабола</b> и <b>Коническое сечение</b> находятся в меню «Окружность ▾»: для параболы укажите фокус, вершину, затем начало и конец; для конического сечения — начало, конец, вершину, где сходятся касательные в концах, затем точку на кривой, которая задаёт <b>rho</b> (меньше 0,5 — эллипс, 0,5 — парабола, больше — гипербола; меняется на панели).</li>
<li><b>Кривая, управляемая уравнением</b> (меню «Отрезок ▾»): введите на панели y = f(x) или x(t) и y(t) и диапазон (миллиметры, углы в радианах), затем <b>Добавить кривую</b>; её концы фиксируются. Все три вытягиваются точно, как и другие кривые.</li>
<li><b>Удлинить</b> (E) продлевает отрезок или дугу до следующей кривой.</li>
<li><b>Разбить</b> делит её на две в месте щелчка.</li>
<li><b>Уступ</b> (меню «Отсечь ▾») выносит часть отрезка в сторону: щёлкните отрезок там, где начинается уступ, затем там, где он кончается, и на нужном удалении (новые отрезки остаются параллельными и перпендикулярными исходному).</li>
<li><b>Сегмент</b> (меню «Отсечь ▾») делит щёлкнутый отрезок, дугу или окружность на равные части: число частей и способ задаются на панели — точками эскиза на кривой или столькими же отрезками или дугами (отрезки остаются коллинеарными и равными); при включённом <b>Добавить размеры</b> (кнопка ↔ на панели быстрого доступа, панель эскиза или настройки) новый отрезок, прямоугольник, параллелограмм, многоугольник, окружность или дуга сразу получает размеры, и для каждого открывается окно изменения: введите значение и нажмите Enter или щёлкните дальше, чтобы оставить нарисованный размер (цепочка отрезков продолжается этим щелчком).</li>
<li><b>Фаска</b> в эскизе срезает угол двух отрезков.</li>
<li><b>Смещение объектов</b> (O): наведите курсор на нужную сторону и щёлкните кривую; цепочка соединённых отрезков и дуг смещается целиком, углы сопрягаются заново.</li>
<li><b>Преобразование объектов</b> копирует щёлкнутые рёбра модели (или все рёбра грани) в эскиз и фиксирует их.</li>
<li><b>Кривая пересечения</b> (в меню «Смещение ▾») добавляет и фиксирует кривые, по которым плоскость эскиза пересекает щёлкнутые грани: отрезки на плоских гранях, окружности и дуги на круглых гранях, перпендикулярных эскизу, сплайны на остальных.</li>
<li><b>Текст</b> (в меню «Точка ▾»): введите текст, выберите шрифт (без засечек, с засечками или моноширинный, жирный, курсив) и высоту заглавной буквы на панели, затем щёлкните, где начинается базовая линия. Буквы образуют замкнутые области, поэтому вытягивание делает их выпуклыми, а вырез гравирует; выделите текст, чтобы изменить его или угол, и перетаскивайте начальную точку или задавайте для неё размеры.</li>
<li><b>Вдоль кривой</b> ведёт базовую линию по отрезку, дуге, окружности, сплайну или эллипсу эскиза (сделайте его вспомогательным), начиная с ближайшей к начальной точке позиции.</li>
<li><b>Другая сторона</b> меняет направление, и текст по окружности стоит сверху, а не висит внутри.</li>
</ul>
<ul>
<li><b>Размер</b>: щёлкните отрезок, окружность или дугу (или два элемента), затем место для значения и введите его. Можно писать единицы и арифметику: <code>25,4 мм</code>, <code>1 дюйм</code> как <code translate="no">1in</code>, <code>100/3</code>, <code>30°</code>. Двойной щелчок по размеру меняет его. Размер от точки (или параллельной линии) до вспомогательной линии (осевой), начиная с точки и поставленный по другую сторону осевой, становится диаметром ⌀, как для профиля вращения. Горизонтальный и вертикальный ординатный размер (в меню Размер ▾) задают ряд точек от одной базы: щёлкните базу, место для значений, затем каждую точку.<ul class="hp-sub">
<li><b>Длина дуги</b>: щёлкните дугу и обе её конечные точки (в любом порядке), затем место для значения (◠).</li>
<li><b>Условие дуги</b>: щелчок с Shift по окружности или дуге даёт расстояние до её ближней стороны (если щёлкнуть со стороны другого элемента) или дальней (с противоположной стороны), а не до центра; правый щелчок по размеру переключает Центр, Ближнюю и Дальнюю сторону.</li>
</ul></li>
<li>Выберите элементы (Ctrl+щелчок добавляет), чтобы добавить взаимосвязи на панели: параллельность, перпендикулярность, равенство, касательность, концентричность, середина, симметричность, фиксация, или нажмите <b>K</b>, чтобы открыть их меню у курсора. <b>Вспомогательная</b> (Q) делает выбранные кривые справочной геометрией, например осью вращения; она рисуется штрихом и не входит в профили. Если ничего не выбрано, кнопка включает режим <b>Для построения</b>: всё, что вы рисуете дальше, будет вспомогательным, пока не нажмёте её снова. Цвета: синий — недоопределён (может двигаться), чёрный — полностью определён, красный — переопределён; строка состояния показывает это, пока эскиз открыт.</li>
<li>Панель перечисляет взаимосвязи эскиза: щелчок выбирает, ✕ удаляет.</li>
<li>Цвета: синее ещё может двигаться, чёрное полностью определено, красное переопределено. Панель показывает оставшиеся степени свободы. Выберите элемент: оранжевые стрелки покажут, куда он ещё может двигаться. Перетащите геометрию, чтобы проверить.</li>
<li>Если эскиз переопределён, <b>Помощник эскиза</b> на панели перечисляет взаимосвязи и размеры, удаление которых снова делает его решаемым. <b>Показать</b> выделяет их в эскизе, <b>Удалить</b> убирает их.</li>
<li>✓ или <kbd>Enter</kbd> выходит из эскиза; ✕ спрашивает, прежде чем отменить изменения.</li>
</ul>
${tryIt("cmd:sketch", "Начать эскиз")}
`,
  },
  {
    id: "sketch-helpers", group: "sketch", title: ["Drawing helpers", "Помощники при рисовании"],
    en: `
<ul>
<li><b>Snap to model geometry</b> (on by default, Settings ▸ Sketch): drawing tools snap to the model's vertices, edge midpoints and circle centres, projected onto the sketch plane. The point is tied to the model through a construction copy of the edge with an On edge relation, so it follows when the model changes. <b>Smart Dimension</b> also takes model edges and vertices: click a sketch curve, then a model edge, then where the dimension goes. While sketching, the middle mouse button rotates the view (it pans elsewhere).</li>
<li>Two selected points can be joined with <b>Merge points</b>: the second is replaced by the first everywhere. Select a point and two curves for the <b>Intersection</b> relation, which keeps the point where they cross. A spline and a line, arc or another spline that meet at an end take <b>Tangent</b> and <b>Equal curvature</b> (also tangent, and the same bend on both sides of the joint, for a smooth G2 blend). <b>Pierce</b> (one point selected): click a model edge that crosses the sketch plane, and the point stays where the edge pierces it, following the edge when the model changes.</li>
<li><b>Offset entities</b> (O) copies a circle, or a chain of lines and arcs, to the side you point at. <b>Both sides</b> makes two copies, and an open chain can get its ends closed with arcs or lines. With <b>Follow the source</b> on (the default) the copies keep offset relations and one distance dimension: edit that dimension, or move the source, and the copies follow.</li>
<li><b>Automatic relations</b>: while you draw, a line snaps horizontal, vertical, perpendicular to the line the chain came from, tangent to the arc it came from, and parallel or perpendicular to a line you just hovered; the glyph by the cursor shows the relation the click adds. Hold <kbd>Ctrl</kbd> to place a point with no relations (or untick <b>Automatic relations</b>). Hover a relation glyph to light up the entities it ties; <b>Show relations</b> hides the glyphs.</li>
<li><b>Dragging</b>: a point dropped on another point or the origin becomes coincident with it, and one dropped on a curve stays on it (hold <kbd>Ctrl</kbd> while releasing to add no relation). <kbd>Ctrl</kbd>+drag of selected entities copies them, with the relations among them. Ctrl+C / Ctrl+V do the same through the clipboard: the copy lands at the pointer, also in another sketch. The status bar shows the cursor position in sketch coordinates.</li>
<li><b>Right-click</b> (without moving) opens the sketch menu: Construction geometry on/off, the relations that fit the selection, Merge points, Delete, Zoom to selection, Exit sketch and Discard; while drawing it cancels the shape or ends a spline. With the line tool, a right-click ends the chain like a double-click.</li>
<li><b>Select chain</b> in that menu selects every curve joined end to end with the one under the cursor: lines, arcs, splines and elliptical arcs. The chain stops where three curves meet. With several curves selected it takes the chain of each. On a model edge it picks the edges round the face, ready for <b>Convert entities</b>. It also works inside Convert entities, Mirror and the sketch patterns.</li>
<li><b>Dragging a dimension</b>: select a dimension and drag the round handle at its end: the value follows in steps that suit the zoom (Shift: ten times finer), with a ruler along the drag, and one Ctrl+Z puts it back. While placing a dimension, a right-click locks it the way it is (horizontal, vertical or aligned), so the text can go anywhere; another right-click frees it.</li>
<li><b>Dimension arrows</b>: a selected dimension shows a blue dot at its first end (a diameter at its far rim); click it to put the arrows inside or outside. <b>Flip arrows</b> in the right-click menu does the same. Short dimensions get their arrows outside by themselves.</li>
<li><b>Quick snaps</b>: while drawing, the Quick snaps button in the quick access bar (or Quick snaps ▸ in the right-click menu) picks one snap type for the next point only, such as Tangent, Midpoint or Intersection; Esc clears it. The sketch panel's Snaps section turns each snap type on or off for good.</li>
<li><b>Fully define sketch</b>: the button beside the sketch status (or the right-click menu on empty space) adds horizontal/vertical relations to nearly level lines, diameters of circles, radii of arcs and dimensions from the origin to points until the sketch is fully defined. One undo takes it all back.</li>
<li><b>Grid</b>: the Grid section of the sketch panel shows a grid on the sketch plane and can snap points to it. Leave Grid spacing empty to follow the zoom, or type a spacing in millimetres. With Snap to grid on, a point that snaps to nothing else goes to the nearest grid point; hold Ctrl to place freely. The quick access bar has Grid, Snap to grid and Inferences buttons while you sketch.</li>
<li><b>Alignment</b>: while drawing, pass the cursor over a point, then a point that comes level with or straight above it lines up with it exactly, shown by a dotted line from that point. No relation is added; hold Ctrl to place freely.</li>
<li>Hover a dimension to see its full name, such as <code>D1@Sketch1</code>, which equations and other values can use. Select one dimension to rename it in the panel (expressions follow); <b>Show dimension names</b> puts the names on the sketch. Drag a dimension's value to move its text.</li>
<li><b>Sketch colours</b>: the item under the cursor is thick turquoise and a selection orange; construction geometry is dashed in the sketch's definition colour, and with nothing selected <b>Construction geometry</b> (Q) makes the next curves construction. Closed regions are shaded light blue and curve ends joined to nothing show a big orange dot, so an outline that does not close shows at once. Only the relations, dimensions and curves in a conflict turn red, and a dimension that would over-define the sketch asks <b>Make Dimension Driven?</b>. New curves stay undimensioned unless <b>Add dimensions</b> is on in the quick bar; <b>Show dimensions</b> there hides them all to see the shape.</li>
<li><b>Editing in place</b>: select one point, line, circle or arc to type its coordinates and sizes in the panel; double-click a curve to select its joined chain, or a text to edit it on the canvas. <kbd>Ctrl</kbd>+<kbd>C</kbd> / <kbd>Ctrl</kbd>+<kbd>V</kbd> copy entities with the relations and dimensions between them. Fixed points and curves show a padlock (click it to select the Fix relation), and relations have icons in the panel, in the K and right-click menus and beside the geometry. While a dimension follows the pointer, the cursor shows whether a click places it horizontal, vertical or aligned. <kbd>Esc</kbd> ends a spline at its last point.</li>
</ul>
`,
    ru: `
<ul>
<li><b>Привязка к геометрии модели</b> (включена по умолчанию, Параметры ▸ Эскиз): инструменты рисования привязываются к вершинам модели, серединам рёбер и центрам окружностей, спроецированным на плоскость эскиза. Точка связана с моделью через вспомогательную копию ребра со взаимосвязью «На ребре», поэтому следует за моделью при её изменении. <b>Автоматический размер</b> тоже берёт рёбра и вершины модели: щёлкните кривую эскиза, затем ребро модели, затем место размера. Во время эскиза средняя кнопка мыши вращает вид (в остальное время она панорамирует).</li>
<li>Две выбранные точки можно соединить кнопкой <b>Объединить точки</b>: вторая всюду заменяется первой. Выберите точку и две кривые для взаимосвязи <b>Пересечение</b>: точка остаётся там, где они пересекаются. Сплайн и отрезок, дуга или другой сплайн, сходящиеся концами, принимают <b>Касательность</b> и <b>Равную кривизну</b> (тоже касание и одинаковый изгиб по обе стороны стыка, для гладкого G2-перехода). <b>Прокол</b> (выбрана одна точка): щёлкните ребро модели, пересекающее плоскость эскиза, и точка останется там, где ребро её прокалывает, следуя за ребром при изменении модели.</li>
<li><b>Смещение объектов</b> (O) копирует окружность или цепочку отрезков и дуг в ту сторону, куда указывает курсор. <b>Обе стороны</b> даёт две копии, а концы открытой цепочки можно замкнуть дугами или отрезками. При включённом <b>Следовать за исходным</b> (по умолчанию) копии сохраняют взаимосвязи смещения и один размер расстояния: измените этот размер или сдвиньте исходные объекты, и копии последуют за ними.</li>
<li><b>Автоматические взаимосвязи</b>: при рисовании отрезок привязывается горизонтально, вертикально, перпендикулярно предыдущему отрезку цепочки, по касательной к предыдущей дуге, а также параллельно или перпендикулярно отрезку, над которым только что был курсор; значок у курсора показывает взаимосвязь, которую добавит щелчок. Удерживайте <kbd>Ctrl</kbd>, чтобы поставить точку без взаимосвязей (или снимите флажок <b>Автоматические взаимосвязи</b>). Наведите курсор на значок взаимосвязи, чтобы подсветить связанные объекты; <b>Показывать взаимосвязи</b> скрывает значки.</li>
<li><b>Перетаскивание</b>: точка, брошенная на другую точку или начало координат, совпадает с ней, а брошенная на кривую остаётся на ней (удерживайте <kbd>Ctrl</kbd> при отпускании, чтобы не добавлять взаимосвязь). <kbd>Ctrl</kbd>+перетаскивание выбранных объектов создаёт их копии вместе со взаимосвязями между ними. Ctrl+C / Ctrl+V делают то же через буфер обмена: копия встаёт у указателя, в том числе в другом эскизе. В строке состояния показаны координаты курсора в эскизе.</li>
<li><b>Правый щелчок</b> (без перемещения) открывает меню эскиза: вспомогательная геометрия вкл./выкл., взаимосвязи, подходящие к выбранному, «Объединить точки», «Удалить», «Показать выбранное», «Выйти из эскиза» и «Отменить изменения»; во время построения он отменяет фигуру или завершает сплайн. С инструментом «Отрезок» правый щелчок завершает цепочку, как двойной щелчок.</li>
<li><b>Выбрать цепочку</b> в этом меню выбирает все кривые, соединённые концами с кривой под курсором: отрезки, дуги, сплайны и дуги эллипсов. Цепочка кончается там, где сходятся три кривые. Если выбрано несколько кривых, берётся цепочка каждой. На ребре модели команда выбирает рёбра вокруг грани, готовые для <b>Преобразования объектов</b>. Она работает и внутри преобразования объектов, зеркала и массивов эскиза.</li>
<li><b>Перетаскивание размера</b>: выберите размер и тяните круглую ручку на его конце: значение меняется шагами, подходящими к масштабу (Shift: в десять раз мельче), вдоль перетаскивания видна линейка, а одно Ctrl+Z возвращает прежнее значение. При простановке размера правый щелчок фиксирует его направление (горизонтальное, вертикальное или параллельное), и текст можно ставить где угодно; повторный правый щелчок снимает фиксацию.</li>
<li><b>Стрелки размера</b>: у выбранного размера на его первом конце (у диаметра — на дальнем краю) есть синяя точка; щелчок по ней ставит стрелки внутрь или наружу. То же — пункт «Перевернуть стрелки» в меню правой кнопки. Короткие размеры сами получают стрелки снаружи.</li>
<li><b>Быстрые привязки</b>: при рисовании кнопка «Быстрые привязки» на панели быстрого доступа (или «Быстрые привязки ▸» в контекстном меню) задаёт один тип привязки только для следующей точки, например «Касательная», «Середина» или «Пересечение»; Esc сбрасывает её. В разделе «Привязки» панели эскиза каждый тип привязки включается или выключается насовсем.</li>
<li><b>Полностью определить эскиз</b>: кнопка рядом с состоянием эскиза (или пункт контекстного меню на пустом месте) добавляет взаимосвязи «горизонтально/вертикально» почти горизонтальным и вертикальным линиям, диаметры окружностей, радиусы дуг и размеры от начала координат к точкам, пока эскиз не станет полностью определённым. Всё добавленное отменяется одним шагом.</li>
<li><b>Сетка</b>: раздел «Сетка» панели эскиза показывает сетку на плоскости эскиза и может привязывать к ней точки. Оставьте шаг сетки пустым, чтобы он следовал за масштабом, или введите шаг в миллиметрах. С включённой привязкой к сетке точка, которой не к чему больше привязаться, встаёт в ближайший узел сетки; удерживайте Ctrl, чтобы ставить свободно. Во время работы с эскизом на панели быстрого доступа есть кнопки «Сетка», «Привязка к сетке» и «Автосвязи».</li>
<li><b>Выравнивание</b>: при рисовании проведите курсор над точкой, и затем точка, оказавшаяся на одном уровне с ней или точно над ней, выравнивается по ней, что показывает пунктирная линия от этой точки. Взаимосвязь не добавляется; удерживайте Ctrl, чтобы ставить свободно.</li>
<li>Наведите указатель на размер, чтобы увидеть его полное имя, например <code>D1@Sketch1</code>: его можно использовать в уравнениях и других значениях. Выберите один размер, чтобы переименовать его на панели (выражения меняются вместе с ним); <b>Показывать имена размеров</b> выводит имена на эскиз. Перетащите значение размера, чтобы переместить текст.</li>
<li><b>Цвета эскиза</b>: элемент под курсором — толстый бирюзовый, выбранный — оранжевый; вспомогательная геометрия рисуется штрихом в цвете определённости эскиза, а <b>Вспомогательная геометрия</b> (Q) без выбора делает вспомогательными следующие кривые. Замкнутые области залиты светло-голубым, а концы кривых, ни с чем не соединённые, отмечены крупной оранжевой точкой, так что незамкнутый контур виден сразу. Красными становятся только взаимосвязи, размеры и кривые, участвующие в конфликте, а размер, который переопределил бы эскиз, спрашивает <b>Сделать размер справочным?</b>. Новые кривые остаются без размеров, если на панели быстрого доступа не включено <b>Добавить размеры</b>; <b>Показать размеры</b> там же скрывает все размеры, чтобы увидеть форму.</li>
<li><b>Правка на месте</b>: выберите одну точку, линию, окружность или дугу, чтобы ввести её координаты и размеры в панели; двойной щелчок по кривой выбирает всю связанную цепочку, по тексту — правит его прямо на холсте. <kbd>Ctrl</kbd>+<kbd>C</kbd> / <kbd>Ctrl</kbd>+<kbd>V</kbd> копируют элементы вместе со взаимосвязями и размерами между ними. У зафиксированных точек и кривых есть замок (щелчок выбирает взаимосвязь «Зафиксировать»), а у взаимосвязей — значки в панели, в меню K и правой кнопки и рядом с геометрией. Пока размер следует за указателем, курсор показывает, будет ли он горизонтальным, вертикальным или параллельным. <kbd>Esc</kbd> завершает сплайн на последней точке.</li>
</ul>
`,
  },
  {
    id: "sketch-model", group: "sketch", title: ["Sketches and the model", "Эскиз и модель"],
    en: `
<ul>
<li><b>Relations to the model</b>: with Select, click a model edge or vertex in the sketch (Ctrl+click to add it to a selection): its reference copy is selected, so Parallel, Perpendicular, Collinear, Tangent, Concentric, Coincident and the other relations work against the model directly and follow it when it changes.</li>
<li><b>Convert entities</b> copies model edges into the sketch with an <b>On edge</b> relation: they follow their edge when the model changes. If the edge disappears the relation is <b>dangling</b> (olive): drag its glyph onto another edge, or use <b>Re-attach</b> in the panel, or delete the relation to keep the curve free. Right-click a sketch in the tree for <b>Edit sketch plane</b> to move it to another plane or face; its <b>X axis</b> box turns the sketch so X runs along a straight model edge you click (<b>Reverse X axis</b> turns it round).</li>
<li><b>Model edges in a sketch</b>: snapping to a model edge's end, middle or centre, or picking a model edge for a relation or a dimension, ties the sketch to the edge without drawing a copy of it. A round face seen side-on (a fillet, a pin, a cone, a sphere) offers its outline as an edge, and a round edge seen end-on is picked as a line.<ul class="hp-sub">
<li><b>Convert entities</b> takes any model edge that is not seen end-on, a curved one as a spline.</li>
<li><b>Settings ▸ Sketch ▸ Project the face's edges</b> starts a sketch on a face with the face's outline as construction lines.</li>
</ul></li>
<li><b>Features from the open sketch</b>: you don't have to exit the sketch first. Pick <b>Extrude</b>, <b>Cut</b> or <b>Revolve</b> at the end of the Sketch tab or in the right-click menu, or any feature on the other tabs (Features, Surfaces, Sheet Metal, Weldments) or with Ctrl+K: the sketch is exited and the feature opens on it with its preview, as in other CAD apps.</li>
</ul>
`,
    ru: `
<ul>
<li><b>Взаимосвязи с моделью</b>: в режиме выбора щёлкните ребро или вершину модели в эскизе (Ctrl+щелчок добавляет к выбору): выбирается его копия-ссылка, поэтому параллельность, перпендикулярность, коллинеарность, касание, концентричность, совпадение и другие взаимосвязи работают прямо с моделью и следуют за ней при изменениях.</li>
<li><b>Преобразование объектов</b> копирует рёбра модели в эскиз со взаимосвязью <b>На ребре</b>: при изменении модели кривые следуют за своими рёбрами. Если ребро исчезло, взаимосвязь становится <b>висячей</b> (оливковой): перетащите её значок на другое ребро, нажмите <b>Присоединить заново</b> на панели или удалите взаимосвязь, чтобы кривая стала свободной. Правый щелчок по эскизу в дереве, <b>Изменить плоскость эскиза</b>, переносит его на другую плоскость или грань; поле <b>Ось X</b> поворачивает эскиз так, чтобы X шла вдоль щёлкнутого прямого ребра модели (<b>Обратить ось X</b> разворачивает её).</li>
<li><b>Рёбра модели в эскизе</b>: привязка к концу, середине или центру ребра модели, как и выбор ребра модели для взаимосвязи или размера, связывает эскиз с ребром, не рисуя его копию. Круглая грань, видимая сбоку (скругление, штифт, конус, сфера), даёт свой контур как ребро, а круглое ребро, видимое с торца, выбирается как линия.<ul class="hp-sub">
<li><b>Преобразовать объекты</b> берёт любое ребро модели, кроме видимых с торца, а криволинейное — как сплайн.</li>
<li><b>Параметры ▸ Эскиз ▸ Проецировать рёбра грани</b> начинает эскиз на грани с её контуром из вспомогательных линий.</li>
</ul></li>
<li><b>Элементы из открытого эскиза</b>: выходить из эскиза заранее не нужно. Выберите <b>Вытягивание</b>, <b>Вырез</b> или <b>Вращение</b> в конце вкладки «Эскиз» или в меню правого щелчка, либо любой элемент на других вкладках («Элементы», «Поверхности», «Листовой металл», «Сварные конструкции») или через Ctrl+K: эскиз закрывается, и элемент открывается на нём с предпросмотром, как в CAD-программах.</li>
</ul>
`,
  },
  {
    id: "sketch-more", group: "sketch", title: ["Mirror, patterns, pictures and blocks", "Зеркало, массивы, картинки и блоки"],
    en: `
<ul>
<li><b>Sketch Mirror</b>: select entities and the line to mirror about (a construction line wins), then click Mirror. The copies stay symmetric to the originals.<ul class="hp-sub">
<li><b>Dynamic mirror</b>: select one line, click it, then draw; every new line, arc or circle gets its mirror image about that line at once, until you click it again.</li>
<li><b>DXF</b> imports a drawing's lines, arcs, circles and polylines into the open sketch, in the file's units.</li>
<li><b>Section</b> cuts the model at the sketch plane while you sketch, hiding what lies in front of it; it stays on for the next sketch until you turn it off.</li>
</ul></li>
<li><b>Sketch patterns</b>: select entities and click Linear pattern (count and spacing in one or two directions) or Circular pattern (count and total angle about the origin, or about a point you also select). The green preview follows the values; the copies stay equal to the originals. Move, Rotate and Scale work the same way, in place or as copies. <b>Stretch</b> moves only the selected points (box-select one end of a shape, or pick points and curves) by Delta X/Y: lines and arcs ending on them stretch, and dimensions across the stretch take their new sizes.</li>
<li><b>Sketch Picture</b> (on the Sketch tab beside DXF): puts an image (PNG, JPEG, GIF, BMP, WebP, SVG) on the sketch plane under the curves, to trace over; its lower left corner sits on the origin at 96 dpi. In the sketch panel set its X and Y, width and height (with <b>Lock aspect ratio</b> one follows the other), angle, transparency and flip, or delete it. It shows while the sketch is edited and is saved in the part file.</li>
<li><b>Blocks</b> (Make Block and Insert Block on the Sketch tab): select sketch entities and click <b>Make Block</b> to turn them into one block instance, placed at the middle of their box; its relations go into the block and it moves as one piece. Drag an instance to move it, or select it and set its X, Y, angle and scale in the sketch panel.<ul class="hp-sub">
<li><b>Insert Block</b> places another instance of any block in the part, or one read from a <code>.mcadblk</code> file (<b>Save block</b> writes one). Relations and dimensions to an instance's points stay.</li>
<li><b>Edit block</b> frees one instance with the block's relations and dimensions on it: drag, dimension or draw more, then <b>Finish editing block</b> (or exit the sketch) and every copy follows.</li>
<li><b>Explode</b> turns an instance back into plain entities with the block's relations.</li>
</ul></li>
</ul>
`,
    ru: `
<ul>
<li><b>Зеркало в эскизе</b>: выберите объекты и линию отражения (вспомогательная линия в приоритете) и нажмите «Зеркало». Копии остаются симметричными оригиналам.<ul class="hp-sub">
<li><b>Динамическое зеркальное отражение</b>: выберите один отрезок, нажмите кнопку и рисуйте; каждый новый отрезок, дуга или окружность сразу получает зеркальную копию относительно него, пока кнопку не нажмут снова.</li>
<li><b>DXF</b> импортирует отрезки, дуги, окружности и полилинии чертежа в открытый эскиз в единицах файла.</li>
<li><b>Сечение</b> разрезает модель по плоскости эскиза, пока вы рисуете, и скрывает то, что перед ней; оно остаётся включённым для следующего эскиза, пока вы его не выключите.</li>
</ul></li>
<li><b>Массивы в эскизе</b>: выберите объекты и нажмите «Линейный массив» (число и шаг в одном или двух направлениях) или «Круговой массив» (число и общий угол вокруг начала координат или выбранной точки). Зелёный предпросмотр следует за значениями; копии остаются равными оригиналам. «Переместить», «Повернуть» и «Масштаб» работают так же, на месте или с копированием. <b>Растянуть</b> сдвигает на ΔX/ΔY только выбранные точки (выделите рамкой один край контура или выберите точки и кривые): линии и дуги, оканчивающиеся на них, растягиваются, а размеры поперёк растяжения принимают новые значения.</li>
<li><b>Изображение эскиза</b> (на вкладке «Эскиз» рядом с DXF): вставляет картинку (PNG, JPEG, GIF, BMP, WebP, SVG) на плоскость эскиза под кривые, чтобы обвести её; левый нижний угол на начале координат, 96 точек на дюйм. На панели эскиза задайте положение X и Y, ширину и высоту (с флажком <b>Сохранять пропорции</b> вторая меняется вместе с первой), угол, прозрачность и отражение, или удалите картинку. Она видна, пока эскиз редактируется, и хранится в файле детали.</li>
<li><b>Блоки</b> («Создать блок» и «Вставить блок» на вкладке «Эскиз»): выделите объекты эскиза и нажмите <b>Создать блок</b>, чтобы превратить их в один экземпляр блока с точкой вставки в середине их габарита; взаимосвязи переходят в блок, и он перемещается целиком. Перетащите экземпляр или выделите его и задайте X, Y, угол и масштаб в панели эскиза.<ul class="hp-sub">
<li><b>Вставить блок</b> добавляет ещё один экземпляр любого блока детали или блок из файла <code>.mcadblk</code> (его записывает <b>Сохранить блок</b>). Взаимосвязи и размеры к точкам экземпляра сохраняются.</li>
<li><b>Редактировать блок</b> освобождает один экземпляр с взаимосвязями и размерами блока: перетаскивайте, задавайте размеры или дорисовывайте, затем нажмите <b>Завершить редактирование блока</b> (или выйдите из эскиза), и все копии обновятся.</li>
<li><b>Разбить блок</b> превращает экземпляр обратно в обычные объекты с взаимосвязями блока.</li>
</ul></li>
</ul>
`,
  },
];
