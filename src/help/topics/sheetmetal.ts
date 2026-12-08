// Carried over from the old Help pages; rewritten topic by topic with pictures.
import type { Topic } from "../types";
import { fig, tryIt } from "../h";

export const TOPICS: Topic[] = [
  {
    id: "sheetmetal", group: "sheetmetal", title: ["Sheet metal", "Листовой металл"],
    en: `
${fig("sheet-flange", "Edge flange: click edges of the sheet, type the length, then ✓")}
${fig("sheet-flat", "Flatten shows the flat pattern")}
<ul>
<li><b>Sheet Metal</b> (its own tab):<ul class="hp-sub">
<li><b>Base Flange/Tab</b> makes a plate from a closed sketch, or a bent sheet from an open chain of lines, with thickness, bend radius and a K-factor, bend allowance, bend deduction or bend table.</li>
<li><b>Lofted Bend</b> joins two open profiles.</li>
<li><b>Convert to Sheet Metal</b> turns a solid into a sheet (pick the fixed face, then the bend edges) and <b>Insert Bends</b> a thin-walled solid (<b>Rip</b> first opens its closed corners). On the sheet:</li>
<li><b>Edge Flange</b>, <b>Miter Flange</b> and <b>Swept Flange</b> on its edges (mitred where they meet), <b>Hem</b>, <b>Sketched Bend</b> and <b>Jog</b> along a sketched line, <b>Break Corner</b>, <b>Closed Corner</b>, <b>Corner Relief</b>, <b>Sheet Metal Gusset</b> across a bend, <b>Cross Break</b>, <b>Vent</b>, <b>Normal Cut</b>, <b>Forming Tool</b> (dimple, rib, louver, extruded hole) and <b>Tab and Slot</b>.</li>
<li><b>Unfold</b> and <b>Fold</b> open bends so cuts can go across them.</li>
<li><b>Flatten</b> shows the flat pattern (ordinary cuts, also across bends, are unrolled into it), <b>Flat pattern DXF</b> and <b>Flat pattern DWG</b> export it with its bend lines, and <b>Sheet Metal Properties</b> lists its size, cutting lengths, bends and mass. A drawing's View palette has a Flat pattern view, with bend notes or a bend table.</li>
</ul></li>
</ul>
${tryIt("cmd:sketch", "Start the sketch for a base flange")}
`,
    ru: `
${fig("sheet-flange", "«Кромка»: щёлкните рёбра листа, введите длину, затем ✓")}
${fig("sheet-flat", "«Развернуть» показывает развёртку")}
<ul>
<li><b>Листовой металл</b> (своя вкладка):<ul class="hp-sub">
<li><b>Базовая кромка</b> делает пластину из замкнутого эскиза или гнутый лист из открытой цепочки отрезков, с толщиной, радиусом гиба и K-фактором, припуском или вычетом на сгиб либо таблицей гибов.</li>
<li><b>Сгиб по сечениям</b> соединяет два открытых профиля.</li>
<li><b>Преобразовать в листовой металл</b> делает лист из твёрдого тела (выберите неподвижную грань, затем рёбра гибов), а <b>Вставить сгибы</b> — из тонкостенного тела (замкнутые углы сначала раскрывает <b>Разрез</b>). На листе:</li>
<li><b>Кромка</b>, <b>Кромка под углом</b> и <b>Кромка по траектории</b> на его рёбрах (на стыках — на ус), <b>Подгиб</b>, <b>Сгиб по эскизу</b> и <b>Ступенька</b> по линии эскиза, <b>Скругление/фаска угла</b>, <b>Замкнутый угол</b>, <b>Разгрузка угла</b>, <b>Ребро жёсткости на сгибе</b>, <b>Перекрёстный изгиб</b>, <b>Вентиляционное отверстие</b>, <b>Вырез по нормали</b>, <b>Инструмент формовки</b> (выдавка, ребро, жалюзи, отбортованное отверстие) и <b>Шип и паз</b>.</li>
<li><b>Развернуть</b> и <b>Свернуть</b> раскрывают сгибы, чтобы резать через них; кнопка развёртки показывает плоский лист (обычные вырезы, в том числе через сгибы, переносятся на него), <b>Развёртка в DXF</b> и <b>Развёртка в DWG</b> сохраняют его с линиями гибов, а <b>Свойства листового металла</b> дают его размеры, длины реза, гибы и массу. В палитре видов чертежа есть вид развёртки с надписями гибов или таблицей гибов.</li>
</ul></li>
</ul>
${tryIt("cmd:sketch", "Начать эскиз базовой кромки")}
`,
  },
];
