// measure: written for the new Help (pictures, Try it); older text carried over where it still fits.
import type { Topic } from "../types";
import { fig, tryIt, steps, also } from "../h";

export const TOPICS: Topic[] = [
  {
    id: "smart-measure", group: "measure", title: ["Smart measure", "Умное измерение"],
    keys: "measure distance diameter radius angle length area размер расстояние диаметр радиус угол длина площадь",
    en: `
${fig("smart-measure","One click on a bolt head shows its size; a second click on another bolt gives the distance between them")}
<p>Click one point, edge or face to see its size: a hole's diameter, an edge's length, a face's area, a part's volume. Click a second entity to get the relation between the two: distance, pitch, angle, gap or offset. The result stays on screen until the next click; <b>📌 Pin</b> keeps it in the list. <kbd>Esc</kbd> clears.</p>
<ul>
<li>The value is on the model; details are in the result card. Click any value in the card to copy it, or drag a length or angle onto a box in a feature panel to put it there.</li>
<li>When an arc, circle, round face, cylinder or sphere is one of the two picks, the card switches between <b>Centre</b> (from its centre, or a cylinder's axis), <b>Minimum</b> (its nearest point) and <b>Maximum</b> (its farthest point), as other CAD apps' arc/circle conditions do: against a vertex, a line, a face or another round feature. With two round picks <b>Custom</b> gives each its own condition (centre of the first to the far side of the second, say). A pinned measurement keeps its condition; select it to change it from its card.</li>
<li><b>✂ Section here</b> cuts on a picked planar face; <b>⬚ Whole part</b> shows the part's size and volume; <b>⌖ CSYS here</b> makes the picked face, edge, circle or vertex the coordinate system for all coordinates and ΔX / ΔY / ΔZ.</li>
</ul>
${steps(["Click an edge, a hole or a face: its size appears on the model and in the result card.","Click a second item: the card shows the distance, angle or other relation between the two.","Press <kbd>Esc</kbd> to start again, or pin the result to keep it."])}
${also("See also",[["measure-tools","Measure tools"],["measure-results","Snapping, units and results"]])}
`,
    ru: `
${fig("smart-measure","Один щелчок по головке болта показывает её размер, второй щелчок по другому болту даёт расстояние между ними")}
<p>Щёлкните точку, ребро или грань, чтобы увидеть размер: диаметр отверстия, длину ребра, площадь грани, объём детали. Щёлкните второй элемент, чтобы получить связь между ними: расстояние, шаг, угол, зазор или смещение. Результат держится до следующего щелчка; <b>📌 Закрепить</b> сохраняет его в списке. <kbd>Esc</kbd> сбрасывает.</p>
<ul>
<li>Значение показано на модели, подробности в карточке результата. Щёлкните любое значение в карточке, чтобы скопировать его, или перетащите длину или угол в поле панели элемента, чтобы вставить его туда.</li>
<li>Когда одна из двух выбранных сущностей — дуга, окружность, круглая грань, цилиндр или сфера, карточка переключает <b>Центр</b> (от её центра или оси цилиндра), <b>Минимум</b> (ближайшая её точка) и <b>Максимум</b> (дальняя точка), как условия дуги/окружности в других CAD-программах: до вершины, прямой, грани или другого круглого элемента. Для двух круглых элементов <b>Свой размер</b> задаёт условие каждому (например, от центра первого до дальней стороны второго). Закреплённый размер сохраняет своё условие; выберите его, чтобы изменить условие в карточке.</li>
<li><b>✂ Сечение здесь</b> режет по выбранной плоской грани; <b>⬚ Вся деталь</b> показывает размер и объём детали; <b>⌖ СК здесь</b> делает выбранную грань, ребро, окружность или вершину системой координат для всех координат и ΔX / ΔY / ΔZ.</li>
</ul>
${steps(["Щёлкните ребро, отверстие или грань: размер появится на модели и в карточке результата.","Щёлкните второй элемент: карточка покажет расстояние, угол или другую связь между ними.","Нажмите <kbd>Esc</kbd>, чтобы начать заново, или закрепите результат, чтобы сохранить его."])}
${also("См. также",[["measure-tools","Инструменты измерения"],["measure-results","Привязки, единицы и результаты"]])}
`,
  },
  {
    id: "measure-tools", group: "measure", title: ["Measure tools", "Инструменты измерения"],
    keys: "point edge face angle radius tools точка ребро грань угол",
    en: `
<p>The Evaluate tab of the command bar holds tools that measure one thing on purpose. Each has a key.</p>
<table class="keys">
  <tr><td>↔ Point–point <kbd>D</kbd></td><td>Distance between two points, with ΔX, ΔY, ΔZ</td></tr>
  <tr><td>⇤ Min distance <kbd>M</kbd></td><td>Shortest distance between points, edges or faces</td></tr>
  <tr><td>R Radius <kbd>R</kbd> · Ø Diameter</td><td>Of a circular edge, arc, cylinder or sphere</td></tr>
  <tr><td>⊙ Centre–centre <kbd>C</kbd></td><td>Distance between hole centres, or pitch between parallel axes</td></tr>
  <tr><td>⌒ Edge length <kbd>L</kbd></td><td>Length of a straight or curved edge, with radius and sweep for arcs</td></tr>
  <tr><td>∠ Angle <kbd>A</kbd> · ∡ 3-point angle</td><td>Between edges or faces, or through three points</td></tr>
  <tr><td>⊕ Point / normal <kbd>V</kbd></td><td>Coordinates of a point and the surface normal there</td></tr>
  <tr><td>▭ Bounding box <kbd>B</kbd></td><td>Overall size of the visible or selected parts</td></tr>
  <tr><td>✎ Note <kbd>T</kbd></td><td>A text note with a leader to a point on the model. Drag the box to move it, double-click to edit; notes show in PNG and the PDF report</td></tr>
</table>
`,
    ru: `
<p>Вкладка «Анализ» панели команд содержит инструменты для одного вида измерения. У каждого есть клавиша.</p>
<table class="keys">
  <tr><td>↔ Точка–точка <kbd>D</kbd></td><td>Расстояние между двумя точками, с ΔX, ΔY, ΔZ</td></tr>
  <tr><td>⇤ Мин. расстояние <kbd>M</kbd></td><td>Кратчайшее расстояние между точками, рёбрами или гранями</td></tr>
  <tr><td>R Радиус <kbd>R</kbd> · Ø Диаметр</td><td>Окружности, дуги, цилиндра или сферы</td></tr>
  <tr><td>⊙ Центр–центр <kbd>C</kbd></td><td>Расстояние между центрами отверстий или шаг между параллельными осями</td></tr>
  <tr><td>⌒ Длина ребра <kbd>L</kbd></td><td>Длина прямого или криволинейного ребра, для дуг с радиусом и углом</td></tr>
  <tr><td>∠ Угол <kbd>A</kbd> · ∡ Угол по 3 точкам</td><td>Между рёбрами или гранями либо через три точки</td></tr>
  <tr><td>⊕ Точка / нормаль <kbd>V</kbd></td><td>Координаты точки и нормаль к поверхности в ней</td></tr>
  <tr><td>▭ Габариты <kbd>B</kbd></td><td>Общий размер видимых или выбранных деталей</td></tr>
  <tr><td>✎ Заметка <kbd>T</kbd></td><td>Текстовая заметка с выноской к точке на модели. Перетащите рамку, чтобы сдвинуть её, двойной щелчок меняет текст; заметки видны в PNG и PDF-отчёте</td></tr>
</table>
`,
  },
  {
    id: "measure-results", group: "measure", title: ["Snapping, units and results", "Привязки, единицы и результаты"],
    keys: "snap units mm inch decimals csv pdf report привязка единицы дюймы отчёт",
    en: `
<ul>
<li>The cursor snaps to vertices, midpoints, centres (also arc quadrants and virtual corners) and edges; turn kinds on or off in the status bar.</li>
<li><b>Units</b> (mm, cm, m, in, ft) and <b>Decimals</b> change every value at once, also in the result card.</li>
<li>Saved measurements are kept per file in this browser. Export them as CSV, JSON or in the PDF report; <b>Clear all</b> asks first.</li>
</ul>
${tryIt("settings:units","Change units")}
`,
    ru: `
<ul>
<li>Курсор привязывается к вершинам, серединам, центрам (а также к квадрантам дуг и виртуальным углам) и рёбрам; типы привязки включаются в строке состояния.</li>
<li><b>Единицы</b> (mm, cm, m, in, ft) и <b>Знаки</b> меняют сразу все значения, в том числе в карточке результата.</li>
<li>Сохранённые измерения хранятся для каждого файла в этом браузере. Их можно выгрузить в CSV, JSON или PDF-отчёт; <b>Очистить всё</b> сначала спрашивает подтверждение.</li>
</ul>
${tryIt("settings:units","Сменить единицы")}
`,
  },
];
