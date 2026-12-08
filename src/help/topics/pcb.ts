// pcb: written for the new Help (pictures, Try it); older text carried over where it still fits.
import type { Topic } from "../types";
import { fig, also } from "../h";

export const TOPICS: Topic[] = [
  {
    id: "pcb", group: "pcb", title: ["Circuit boards", "Печатные платы"],
    keys: "pcb gerber excellon drill board layers copper плата слои медь сверловка",
    en: `
${fig("pcb-view","A board from Gerber and drill files: copper, solder mask, silkscreen and holes")}
<p>Open a set of Gerber and Excellon files (or a .zip with all of them) to see the board. Layers keep the colours of a real board, and the board can be looked at from below or in 3D.</p>
<h3>Layers</h3>
<ul>
<li>Layers are recognised from Gerber X2 attributes or file names (copper, solder mask, silkscreen, paste, outline, drill) and coloured by type.</li>
<li>Show or hide a layer, change its colour, and drag (or <kbd>Alt</kbd>+<kbd>↑</kbd> / <kbd>↓</kbd>) to restack; the top of the list draws on top.</li>
<li><b>Bottom view</b> mirrors the board as seen from below. <b>2D</b> / <b>3D</b> switches between the flat layers and a 3D board with thickness, holes, mask and silkscreen.</li>
</ul>
<h3>Measuring on a board</h3>
<table class="keys">
  <tr><td>✦ Smart <kbd>Q</kbd></td><td>Click a pad, track, hole or region for its size, net and aperture; a second one gives pitch and clearance</td></tr>
  <tr><td>↔ Point–point <kbd>M</kbd></td><td>Two points with ΔX / ΔY; snaps to corners, pad centres and track edges</td></tr>
  <tr><td>⇤ Clearance <kbd>C</kbd></td><td>Edge-to-edge gap between two features</td></tr>
  <tr><td>⌇ Polyline <kbd>L</kbd></td><td>Path length; <kbd>Enter</kbd> or double-click finishes, <kbd>Backspace</kbd> removes the last point</td></tr>
  <tr><td>▱ Area <kbd>A</kbd></td><td>Area of a polygon you click; <kbd>Shift</kbd>+click a pad, region or closed outline for its area</td></tr>
</table>
<ul>
<li>Units for boards are mm, in or mil. <kbd>P</kbd> pins the Smart result; the list exports to CSV, the view to PNG or SVG.</li>
<li><b>Board</b> shows the size, copper and hole statistics. <b>Measure as 3D model</b> opens the board body in the 3D tools (thickness, hole diameters, sections, mass, STL); <b>Back to PCB</b> returns. <b>STEP</b> under Export saves the board body as a solid with true round holes for mechanical CAD.</li>
</ul>
${also("See also",[["thermal-maps","Board thermal maps"]])}
`,
    ru: `
${fig("pcb-view","Плата из файлов Gerber и сверловки: медь, паяльная маска, шелкография и отверстия")}
<p>Откройте набор файлов Gerber и Excellon (или .zip со всеми ними), чтобы увидеть плату. Слои окрашены как у настоящей платы; плату можно смотреть снизу или в 3D.</p>
<h3>Слои</h3>
<ul>
<li>Слои распознаются по атрибутам Gerber X2 или по именам файлов (медь, паяльная маска, шелкография, паста, контур, сверловка) и окрашиваются по типу.</li>
<li>Слой можно скрыть или показать, сменить цвет и перетащить (или <kbd>Alt</kbd>+<kbd>↑</kbd> / <kbd>↓</kbd>), чтобы изменить порядок; верхний в списке рисуется поверх.</li>
<li><b>Вид снизу</b> зеркалит плату, как если смотреть снизу. <b>2D</b> / <b>3D</b> переключает плоские слои и 3D-плату с толщиной, отверстиями, маской и шелкографией.</li>
</ul>
<h3>Измерения на плате</h3>
<table class="keys">
  <tr><td>✦ Умное <kbd>Q</kbd></td><td>Щелчок по площадке, дорожке, отверстию или полигону даёт размер, цепь и апертуру; второй щелчок даёт шаг и зазор</td></tr>
  <tr><td>↔ Точка–точка <kbd>M</kbd></td><td>Две точки с ΔX / ΔY; привязка к углам, центрам площадок и краям дорожек</td></tr>
  <tr><td>⇤ Зазор <kbd>C</kbd></td><td>Зазор кромка–кромка между двумя объектами</td></tr>
  <tr><td>⌇ Ломаная <kbd>L</kbd></td><td>Длина пути; <kbd>Enter</kbd> или двойной щелчок завершает, <kbd>Backspace</kbd> убирает последнюю точку</td></tr>
  <tr><td>▱ Площадь <kbd>A</kbd></td><td>Площадь указанного многоугольника; <kbd>Shift</kbd>+щелчок по площадке, полигону или замкнутому контуру даёт его площадь</td></tr>
</table>
<ul>
<li>Единицы для плат: mm, in или mil. <kbd>P</kbd> закрепляет результат умного измерения; список выгружается в CSV, вид в PNG или SVG.</li>
<li><b>Плата</b> показывает размер, статистику меди и отверстий. <b>Измерить как 3D-модель</b> открывает тело платы в 3D-инструментах (толщина, диаметры отверстий, сечения, масса, STL); <b>Назад к плате</b> возвращает. <b>STEP</b> в разделе «Экспорт» сохраняет тело платы как твёрдое тело с настоящими круглыми отверстиями для механической САПР.</li>
</ul>
${also("См. также",[["thermal-maps","Тепловые карты плат"]])}
`,
  },
];
