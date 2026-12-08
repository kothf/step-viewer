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
<li><b>Sheet Metal</b> (its own tab): <b>Base Flange/Tab</b> makes a plate from a closed sketch, or a bent sheet from an open chain of lines, with thickness, bend radius and a K-factor, bend allowance, bend deduction or bend table; <b>Lofted Bend</b> joins two open profiles. <b>Convert to Sheet Metal</b> turns a solid into a sheet (pick the fixed face, then the bend edges) and <b>Insert Bends</b> a thin-walled solid (<b>Rip</b> first opens its closed corners). On the sheet: <b>Edge Flange</b>, <b>Miter Flange</b> and <b>Swept Flange</b> on its edges (mitred where they meet), <b>Hem</b>, <b>Sketched Bend</b> and <b>Jog</b> along a sketched line, <b>Break Corner</b>, <b>Closed Corner</b>, <b>Corner Relief</b>, <b>Sheet Metal Gusset</b> across a bend, <b>Cross Break</b>, <b>Vent</b>, <b>Normal Cut</b>, <b>Forming Tool</b> (dimple, rib, louver, extruded hole) and <b>Tab and Slot</b>. <b>Unfold</b> and <b>Fold</b> open bends so cuts can go across them; <b>Flatten</b> shows the flat pattern (ordinary cuts, also across bends, are unrolled into it), <b>Flat pattern DXF</b> exports it with its bend lines, and <b>Sheet Metal Properties</b> lists its size, cutting lengths, bends and mass. A drawing's View palette has a Flat pattern view, with bend notes or a bend table.</li>
</ul>
${tryIt("cmd:sketch", "Start the sketch for a base flange")}
`,
    ru: `
${fig("sheet-flange", "«Кромка»: щёлкните рёбра листа, введите длину, затем ✓")}
${fig("sheet-flat", "«Развернуть» показывает развёртку")}
<ul>
<li><b>3D-кривые</b> (По траектории ▾): <b>Кривая через точки XYZ</b> строит гладкую кривую через точки в координатах детали, введённые в таблицу или прочитанные из файла CSV или текстового файла (x, y, z на строку), при желании замкнутую; <b>Составная кривая</b> соединяет рёбра модели концами в одну кривую; <b>Проекционная кривая</b> проецирует цепочку кривых эскиза по его нормали на грани (все или выбранные щелчком; остаётся ближайший участок). Любую из них можно взять траекторией сдвига. <b>Поверхность по траектории</b> (Поверхность ▾) сдвигает цепочку кривых эскиза, открытую или замкнутую, вдоль траектории в открытую поверхность.</li>
</ul>
${tryIt("cmd:sketch", "Начать эскиз базовой кромки")}
`,
  },
];
