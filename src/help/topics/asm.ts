// Carried over from the old Help pages; rewritten topic by topic with pictures.
import type { Topic } from "../types";
import { fig, tryIt } from "../h";

export const TOPICS: Topic[] = [
  {
    id: "asm-start", group: "asm", title: ["Start an assembly", "Начало работы со сборкой"],
    en: `
${fig("asm-screen", "An assembly: 1 the Assembly bar, 2 the component tree, 3 the view, 4 how well the components are held")}
<ul>
<li><b>Assemblies</b>:<ul class="hp-sub">
<li><b>New assembly</b> in the ▾ menu next to New part (or on the start card) starts one.</li>
<li><b>Insert component</b> places a part, an assembly or a STEP, IGES or BREP model: the documents open in other tabs are listed first, <b>Browse…</b> takes a file; the first is fixed (f) at the origin, later ones float (-) beside it. Drag a floating component in the view to move it, or use <b>Move component</b> to type its position and rotation. The tree hides, fixes or floats and deletes components (right-click for the menu). Parts are stored inside the <code>.mcadasm</code> file; the measuring tools work across components.</li>
</ul></li>
<li><b>New part</b> (Assembly tab) inserts a part in place, as in other CAD apps: type its name, then click a flat face of a component (the face lights up under the pointer). The new part opens in the context of the assembly with its first sketch on that face, an external reference that follows it; or click <b>Top (XY)</b>, <b>Front (XZ)</b> or <b>Right (YZ)</b> to start its first sketch on a plane of the assembly origin, or <b>Start without a sketch</b>. Its origin is the assembly's origin. <b>Return to assembly</b> adds it as a component fixed in place (one Undo removes it); a part left empty is not added. Save writes it beside the assembly as its own <code translate="no">.mcadprt</code> file. In the assembly tree a part made in context is marked <code translate="no">-></code> (<code translate="no">->*</code> when its references are locked, <code translate="no">->?</code> when one points outside this assembly or to a component that is gone); hover the mark to see which components it references.</li>
<li><b>Assembly helpers</b>: once two faces are picked for a mate, a small bar beside the pointer offers the mate types that fit them, the flip and ✓. Right-click a component (or several picked) for <b>Isolate</b> or <b>Make others transparent</b>; Esc goes back. <b>Explode lines</b> in the Explode panel draws a dashed line from each moved component to where it sits. <kbd>Ctrl</kbd>+<kbd>C</kbd> / <kbd>Ctrl</kbd>+<kbd>V</kbd> copy components, and F2 renames the selected row.</li>
<li><b>Several components in an assembly</b>: Ctrl+click components in the tree or the view to add them to the selection (Ctrl+click again takes one out); a box dragged from empty space in the view selects components, left to right those wholly inside, right to left those it touches, with Ctrl adding. The selected ones are tinted blue; a right-click on any of them hides, shows, fixes, floats, suppresses or deletes them all as one undo step, and Delete deletes them. Esc or a click on empty space clears the selection.</li>
</ul>
${tryIt("file:new-asm", "Start an assembly")}
${tryIt("asm:insert", "Insert a component")}
`,
    ru: `
${fig("asm-screen", "Сборка: 1 панель «Сборка», 2 дерево компонентов, 3 вид, 4 насколько закреплены компоненты")}
<ul>
<li><b>Сборки</b>:<ul class="hp-sub">
<li><b>Новая сборка</b> в меню ▾ рядом с «Новая деталь» (или на стартовой карточке) создаёт сборку.</li>
<li><b>Вставить компонент</b> добавляет деталь, сборку или модель STEP, IGES или BREP: сначала в списке идут документы, открытые в других вкладках, <b>Обзор…</b> берёт файл; первый компонент зафиксирован (f) в начале координат, следующие свободны (-) и ставятся рядом. Перетащите свободный компонент в окне, чтобы переместить его, или введите положение и поворот в <b>Переместить компонент</b>. В дереве компоненты скрывают, фиксируют или освобождают и удаляют (меню по правой кнопке). Детали хранятся внутри файла <code>.mcadasm</code>; инструменты измерения работают между компонентами.</li>
</ul></li>
<li><b>Новая деталь</b> (вкладка «Сборка») вставляет деталь на месте, как в других CAD-программах: введите имя и щёлкните плоскую грань компонента (под указателем она подсвечивается). Новая деталь откроется в контексте сборки с первым эскизом на этой грани — внешней ссылкой, которая следует за ней; или нажмите <b>Сверху (XY)</b>, <b>Спереди (XZ)</b> или <b>Справа (YZ)</b>, чтобы начать первый эскиз на плоскости начала координат сборки, либо <b>Начать без эскиза</b>. Начало координат детали совпадает с началом сборки. <b>Вернуться в сборку</b> добавляет её как компонент, зафиксированный на месте (одна отмена убирает его); пустая деталь не добавляется. Сохранение записывает её рядом со сборкой собственным файлом <code translate="no">.mcadprt</code>. В дереве сборки деталь, созданная в контексте, помечена <code translate="no">-></code> (<code translate="no">->*</code>, когда её ссылки заблокированы, <code translate="no">->?</code>, когда ссылка ведёт за пределы этой сборки или на удалённый компонент); наведите указатель на метку, чтобы увидеть, на какие компоненты она ссылается.</li>
<li><b>Помощники в сборке</b>: когда для сопряжения выбраны две грани, рядом с указателем появляется небольшая панель с подходящими типами сопряжений, переворотом и ✓. Правый щелчок по компоненту (или по нескольким выбранным) — <b>Изолировать</b> или <b>Сделать остальные прозрачными</b>; Esc возвращает всё. <b>Линии разнесения</b> на панели разнесения рисуют штриховую линию от каждого сдвинутого компонента до его места. <kbd>Ctrl</kbd>+<kbd>C</kbd> / <kbd>Ctrl</kbd>+<kbd>V</kbd> копируют компоненты, F2 переименовывает выбранную строку.</li>
<li><b>Несколько компонентов в сборке</b>: Ctrl+щелчок по компонентам в дереве или на виде добавляет их к выбору (и снимает повторным щелчком); рамка от пустого места на виде выбирает компоненты: слева направо — целиком попавшие в неё, справа налево — те, которых она касается, с Ctrl — добавляет. Выбранные подсвечиваются синим; правая кнопка на любом из них скрывает, показывает, фиксирует, освобождает, подавляет или удаляет их все одним шагом отмены, Delete удаляет их. Esc или щелчок по пустому месту снимает выбор.</li>
</ul>
${tryIt("file:new-asm", "Начать сборку")}
${tryIt("asm:insert", "Вставить компонент")}
`,
  },
  {
    id: "asm-files", group: "asm", title: ["Part files and links", "Файлы деталей и связи"],
    en: `
<ul>
<li><b>Part files beside the assembly</b>: in Chrome and Edge, <b>Save</b> asks once for the assembly's folder and writes the assembly and every part and sub-assembly it uses there as files of their own (<code>Bracket.mcadprt</code> beside <code>Frame.mcadasm</code>); the assembly references them, as in other CAD apps. Opening the assembly again, switching back to its tab or coming back to the window reads the part files, so a part edited and saved in its own file updates every assembly that uses it.<ul class="hp-sub">
<li><b>Open part</b> on a component edits its file: the part's Save writes that file. A part file that is missing is marked ⚠ and the component shows the last copy the assembly kept; the bar over the view offers <b>Choose folder…</b>. A part file renamed or moved within the folder is found by the part it holds, and the reference follows it. The assembly also keeps a copy of each part, so it opens alone too (sent by e-mail, or in an older version). Older assemblies with their parts inside open as before and become files on their first Save.</li>
<li><b>Pack and Go</b> (File menu) zips the assembly with its part files beside it, ready to send. Toolbox fasteners stay inside the assembly. Other browsers save the assembly as one file with its parts inside.</li>
<li><b>Update links…</b> reads the latest part files from a folder.</li>
</ul></li>
<li><b>Linked components</b>: right-click a component and choose <b>Part file ▸ Link to file…</b> to read its document from a file. The assembly keeps the file's path and a fingerprint of its content, plus the last loaded copy.<ul class="hp-sub">
<li><b>Update links…</b> (also on the assembly's right-click menu) asks for the project folder, reads again every linked file that changed, and marks files that are missing (⚠); those components show their last loaded copy.</li>
<li><b>Part file ▸ Make virtual (store in assembly)</b> keeps the component in the assembly's file only: saving writes no file for it, and changes to its old file no longer reach the assembly. It suits glue, a one-off spacer or a single file to send. The tree marks it <b>virtual</b>. <b>Keep in its own file</b> (or Undo) turns it back.</li>
</ul></li>
<li><b>Sub-assemblies</b>: insert a saved MöbiusCAD assembly as a component; it moves as one rigid piece and its parts are listed under it in the tree. Right-click a component for <b>Suppress</b> (out of the view, mass and BOM), <b>Component colour…</b> and <b>Replace component…</b> (mates keep the faces they can find by name). The BOM lists top-level items or parts only.</li>
<li><b>Flexible sub-assemblies</b>: right-click a sub-assembly and choose <b>Make flexible</b>: its own mates then solve inside this assembly, and you can mate this assembly's parts to its parts (a piston that follows a crank). <b>Make rigid</b> puts its parts back where the sub-assembly has them.</li>
</ul>
`,
    ru: `
<ul>
<li><b>Файлы деталей рядом со сборкой</b>: в Chrome и Edge команда <b>Сохранить</b> один раз спрашивает папку сборки и записывает туда сборку и каждую деталь и подсборку, которые она использует, отдельными файлами (<code>Кронштейн.mcadprt</code> рядом с <code>Рама.mcadasm</code>); сборка ссылается на них, как в других CAD-программах. При повторном открытии сборки, при переходе на её вкладку или возвращении в окно файлы деталей перечитываются, так что деталь, изменённая и сохранённая в своём файле, обновляется во всех сборках, где она есть.<ul class="hp-sub">
<li><b>Открыть деталь</b> у компонента правит её файл: «Сохранить» в детали записывает этот файл. Отсутствующий файл детали помечается ⚠, а компонент показывает последнюю копию, сохранённую в сборке; полоса над видом предлагает <b>Выбрать папку…</b>. Файл детали, переименованный или перемещённый внутри папки, находится по детали, которая в нём, и ссылка переходит на него. Сборка хранит и копию каждой детали, поэтому открывается и одна (присланная по почте или в старой версии). Старые сборки с деталями внутри открываются как раньше и при первом сохранении раскладываются по файлам.</li>
<li><b>Упаковать</b> (меню «Файл») собирает сборку с файлами деталей рядом в один ZIP для отправки. Крепёж из библиотеки остаётся внутри сборки. В других браузерах сборка сохраняется одним файлом с деталями внутри.</li>
<li><b>Обновить связи…</b> читает последние файлы деталей из папки.</li>
</ul></li>
<li><b>Связанные компоненты</b>: щёлкните компонент правой кнопкой и выберите <b>Файл детали ▸ Связать с файлом…</b>, чтобы документ читался из файла. Сборка хранит путь к файлу, отпечаток его содержимого и последнюю загруженную копию.<ul class="hp-sub">
<li><b>Обновить связи…</b> (есть и в меню самой сборки) просит выбрать папку проекта, перечитывает изменившиеся связанные файлы и помечает отсутствующие (⚠); такие компоненты показывают последнюю загруженную копию.</li>
<li><b>Файл детали ▸ Сделать виртуальным (хранить в сборке)</b> хранит компонент только в файле сборки: при сохранении файл для него не создаётся, а изменения в его прежнем файле в сборку не попадают. Подходит для клея, разовой проставки или одного файла для отправки. В дереве он помечен словом <b>виртуальный</b>. <b>Хранить в отдельном файле</b> (или «Отменить») возвращает всё обратно.</li>
</ul></li>
<li><b>Подсборки</b>: вставьте сохранённую сборку MöbiusCAD как компонент; она движется как одно жёсткое целое, а её детали показаны под ней в дереве. Правый щелчок по компоненту: <b>Погасить</b> (убирает из вида, массы и спецификации), <b>Цвет компонента…</b> и <b>Заменить компонент…</b> (сопряжения сохраняют грани, которые находятся по имени). Спецификация показывает изделия верхнего уровня или только детали.</li>
<li><b>Гибкие подсборки</b>: щёлкните подсборку правой кнопкой и выберите <b>Сделать гибкой</b>: её собственные сопряжения решаются внутри этой сборки, а детали этой сборки можно сопрягать с её деталями (поршень, который следует за кривошипом). <b>Сделать жёсткой</b> возвращает её детали туда, где они стоят в подсборке.</li>
</ul>
`,
  },
  {
    id: "mates", group: "asm", title: ["Mates", "Сопряжения"],
    en: `
${fig("mate-concentric", "Mate: click the pin, then the hole; the bar offers Concentric, ✓ adds it")}
<ul>
<li><b>Mate</b> (assembly bar): click a flat or cylindrical face on each of two components. The likely mate is picked and previewed (concentric for two cylinders, coincident for two flat faces); choose another under Standard mates: coincident, parallel, perpendicular, tangent, concentric, lock, distance or angle, with alignment and flip. ✓ adds it and keeps the panel open for the next. A mate that conflicts with the others is refused and nothing moves. Mated components drag only where their mates let them. The tree marks components (f) fixed, (-) under defined, (+) over defined, nothing when fully defined; the Mates folder edits (double-click), flips, suppresses and deletes mates.</li>
<li><b>Faces first</b>: click a face, Ctrl+click the others, then press Mate. Edges, vertices and planes in the tree work too. Two sides of a slot and a pin start a Slot, two like faces and a plane a Symmetric, two sides on each part a Width, a round and a flat face on each part a Hinge. Ctrl+click the same place again to take it out.</li>
<li><b>Which way round</b>: Aligned / Anti-aligned (or the flip button beside the pointer, or <b>Flip mate alignment</b> in the mate's right-click menu) turns the part over, for concentric, parallel and coincident mates, distances and hinges. A <b>tangent</b> mate picks its side instead: in front of or behind a flat face, outside or inside a larger bore.</li>
<li>Faces inside a <b>sub-assembly</b> and on a <b>pattern's copy</b> can be picked too: a rigid sub-assembly moves as one, a copy stays where its pattern puts it.</li>
<li>Values take arithmetic and units: <code>30/2</code>, <code>1in</code>. When a mate does not fit, the panel names the mates in its way. A suppressed component's mates rest, greyed, until it comes back.</li>
<li><b>Advanced mates</b> (Mate panel):<ul class="hp-sub">
<li><b>Limit distance</b> and <b>Limit angle</b> keep a value between a minimum and a maximum.</li>
<li><b>Symmetric</b> mirrors two faces in a plane you click third.</li>
<li><b>Width</b> centres a tab in a slot: selection 1 and the next click are the slot faces, selection 2 (and the click after) the tab.</li>
<li><b>Display states</b> (right-click the assembly) keep visibility, colour and transparency per component; click one in the tree to switch.</li>
<li>Click a component in the view or the tree: a small toolbar beside it holds its main commands, <b>Open part</b> (or <b>Open sub-assembly</b>) first, then <b>Edit in context</b>, hide, transparency, suppress, fix or float, View mates and colour. The right-click menu has the same icons on top.</li>
<li><b>▸</b> beside a component lists its planes and the features of its part, each used sketch under its feature, as in the part's own tree. A click lights the faces the feature made and shows <b>Edit feature</b>, <b>Edit sketch</b> and <b>Suppress</b>; a double-click or Enter edits at once. The part opens in its place in the assembly, and ✓ or ✕ comes back here. Every copy of the part changes with it.</li>
<li>Right-click a face in the view → <b>Edit feature</b> opens the feature that made it. A part read from a file has a shape but <b>No features to edit</b>.</li>
<li>Open puts the document in a tab of its own; the assembly stays in its tab. For a part inside a sub-assembly, the small <b>▾</b> beside Open lists the part and the sub-assemblies around it.</li>
<li>Click the assembly's tab, or <b>Return to assembly</b>, to see the change there: it comes in as one undo step. The part stays open in its tab. A change the assembly makes to the part (its material, an undo) shows in the part's tab the same way.</li>
<li>Closing such a tab asks nothing: the assembly keeps the changes, and saving the assembly writes them to the part's file.</li>
</ul></li>
</ul>
<p><b>Mechanical mates</b> (Mate panel).</p>
<ul class="hp-pts">
<li><b>Hinge</b> = concentric plus coincident in one mate (click the two cylinders, then a flat face on each part).</li>
<li><b>Slot</b> keeps a pin centred between the two side faces of a slot so it slides along.</li>
<li><b>Gear</b> couples the turns of two cylinders by a ratio (the radius ratio to start with; Reverse for internal gears).</li>
<li><b>Screw</b> makes two cylinders concentric and moves one along by the distance per revolution as it turns.</li>
<li><b>Rack and pinion</b>: click the pinion's cylinder and a straight edge (or axis) of the rack; the rack moves by the ratio (the pinion radius to start with) per radian the pinion turns.</li>
<li><b>Linear coupler</b> moves one part along its axis or face normal by a ratio of another's travel.</li>
<li><b>Universal joint</b> turns an output shaft with an input shaft at an angle, as a real cross joint does (faster and slower within a turn).</li>
<li><b>Path</b>: click a curved edge (a chain of tangent edges is taken whole) and a vertex, a round edge or an origin point of the moving part; Position Free lets it slide, Distance or Percent holds it at a place along the path, and Follow path turns a picked axis of the part with the path.</li>
<li><b>Cam follower</b>: click a cam's side face (a cylinder, or the curved faces of an extruded profile, taken together) and the follower: a vertex or ball rides on the profile, a cylinder rolls on it as a roller, a flat face touches it; the follower must stay within the cam's thickness. Turn the cam with a hinge or a motor and the follower rises and falls; motion studies plot its lift.</li>
<li><b>Profile centre</b> puts the centre of one outline on another's: flat faces bounded by a circle, a rectangle or a regular polygon, or circular edges, with an offset along the first face's normal; Lock rotation lines up their edges. Motion studies drive a path mate by its value and plot its travel. Drag a part and the coupled one follows.</li>
</ul>
<ul>
<li><b>Mate references</b> (component menu → Mate references…): name up to three faces of a part. Inserting a part with a reference of the same name mates it to the component that has one (the selected one first): flat faces coincident, cylinders concentric.</li>
<li><b>Collision detection</b> (Move component panel): a dragged component stops where it touches another. Hold <b>Alt</b> while dragging a component by a face and drop it on a face of another component: a cylinder on a cylinder makes a concentric mate, a flat face on a flat face a coincident one.</li>
</ul>
${tryIt("asm:mate", "Start a mate")}
`,
    ru: `
${fig("mate-concentric", "Сопряжение: щёлкните штифт, затем отверстие; панель предлагает «Концентричность», ✓ добавляет её")}
<ul>
<li><b>Сопряжение</b> (панель сборки): щёлкните плоскую или цилиндрическую грань на каждом из двух компонентов. Подходящее сопряжение выбирается и показывается сразу (концентричность для двух цилиндров, совпадение для двух плоских граней); другое можно выбрать в «Стандартных сопряжениях»: совпадение, параллельность, перпендикулярность, касание, концентричность, блокировка, расстояние или угол, с выравниванием и переворотом. ✓ добавляет сопряжение и оставляет панель для следующего; ✓ без выбора закрывает её. Сопряжение, противоречащее остальным, не добавляется, и ничего не сдвигается. Сопряжённые компоненты перетаскиваются только в пределах оставшихся степеней свободы. В дереве компоненты помечены (f) зафиксирован, (-) недоопределён, (+) переопределён, без пометки — полностью определён; в папке «Сопряжения» их изменяют (двойной щелчок), переворачивают, гасят и удаляют.</li>
<li><b>Сначала грани</b>: щёлкните грань, остальные выберите Ctrl+щелчком и нажмите «Сопряжение». Подходят и кромки, вершины, плоскости в дереве. Две стороны паза и штифт начнут «Паз», две одинаковые грани и плоскость — «Симметричность», по две стороны на каждой детали — «Ширину», круглая и плоская грань на каждой детали — «Шарнир». Повторный Ctrl+щелчок по тому же месту снимает выбор.</li>
<li><b>Какой стороной</b>: «Выровнено» / «Противоположно» (или кнопка рядом с указателем, или <b>Сменить выравнивание сопряжения</b> в меню сопряжения по правому щелчку) переворачивает деталь: для концентричности, параллельности, совпадения, расстояний и шарнира. У <b>касания</b> выбирается сторона: перед плоской гранью или за ней, снаружи или внутри большего отверстия.</li>
<li>Можно выбирать и грани внутри <b>подсборки</b>, и грани <b>копии массива</b>: жёсткая подсборка движется целиком, копия остаётся там, где её ставит массив.</li>
<li>В полях работают вычисления и единицы: <code>30/2</code>, <code>1in</code>. Если сопряжение не подходит, панель называет мешающие сопряжения. Сопряжения погашенного компонента не действуют и показаны серым, пока он не вернётся.</li>
<li><b>Расширенные сопряжения</b> (панель «Сопряжение»):<ul class="hp-sub">
<li><b>Предельное расстояние</b> и <b>Предельный угол</b> держат значение между минимумом и максимумом.</li>
<li><b>Симметричность</b> отражает две грани относительно плоскости, которую вы щёлкаете третьей.</li>
<li><b>Ширина</b> центрирует выступ в пазу: выбор 1 и следующий щелчок — грани паза, выбор 2 (и щелчок после него) — выступ.</li>
<li><b>Состояния отображения</b> (правый щелчок по сборке) хранят видимость, цвет и прозрачность компонентов; щёлкните состояние в дереве, чтобы переключиться.</li>
<li>Щёлкните компонент в виде или в дереве: рядом появится небольшая панель с его главными командами. Первая — <b>Открыть деталь</b> (или <b>Открыть подсборку</b>), затем <b>Редактировать в контексте</b>, скрытие, прозрачность, погашение, фиксация, сопряжения и цвет. В меню правой кнопки те же значки стоят сверху.</li>
<li><b>▸</b> рядом с компонентом показывает его плоскости и элементы его детали; использованный эскиз стоит под своим элементом, как в дереве самой детали. Щелчок подсвечивает грани, созданные элементом, и показывает <b>Изменить элемент</b>, <b>Изменить эскиз</b> и <b>Погасить</b>; двойной щелчок или Enter сразу открывает элемент. Деталь открывается на своём месте в сборке, а ✓ или ✕ возвращает сюда. Вместе с ней меняются все её копии.</li>
<li>Щёлкните грань в виде правой кнопкой → <b>Изменить элемент</b> откроет элемент, который её создал. У детали, прочитанной из файла, есть форма, но <b>Нет элементов для правки</b>.</li>
<li>Документ открывается в отдельной вкладке; сборка остаётся в своей. Для детали внутри подсборки стрелка <b>▾</b> рядом с «Открыть» показывает деталь и подсборки, в которые она входит.</li>
<li>Щёлкните вкладку сборки или <b>Вернуться в сборку</b>, чтобы увидеть изменение в сборке: оно входит одним шагом отмены. Деталь остаётся открытой в своей вкладке. Изменение детали, сделанное в сборке (материал, отмена), так же появляется во вкладке детали.</li>
<li>Закрытие такой вкладки ни о чём не спрашивает: изменения остаются в сборке, а сохранение сборки записывает их в файл детали.</li>
</ul></li>
</ul>
<p><b>Механические сопряжения</b> (панель «Сопряжение»).</p>
<ul class="hp-pts">
<li><b>Шарнир</b> — соосность и совпадение в одном сопряжении (щёлкните два цилиндра, затем по плоской грани на каждой детали).</li>
<li><b>Паз</b> держит штифт посередине между боковыми гранями паза, и он скользит вдоль.</li>
<li><b>Зубчатая передача</b> связывает вращение двух цилиндров передаточным числом (сначала — отношение радиусов; «Обратное направление» для внутреннего зацепления).</li>
<li><b>Винт</b> делает два цилиндра соосными и при повороте сдвигает один вдоль оси на шаг за оборот.</li>
<li><b>Рейка и шестерня</b>: щёлкните цилиндр шестерни и прямое ребро (или ось) рейки; рейка сдвигается на передаточное число (сначала — радиус шестерни) за каждый радиан поворота шестерни.</li>
<li><b>Линейная связь</b> сдвигает одну деталь вдоль её оси или нормали грани на заданную долю перемещения другой.</li>
<li><b>Карданный шарнир</b> вращает выходной вал вслед за входным под углом, как настоящая крестовина (в пределах оборота то быстрее, то медленнее).</li>
<li><b>Путь</b>: щёлкните криволинейное ребро (цепочка касательных рёбер берётся целиком) и вершину, круглое ребро или точку начала координат движущейся детали; положение «Свободно» даёт ей скользить, «Расстояние» или «Процент» держат её в месте пути, а «Следовать траектории» поворачивает выбранную ось детали по пути.</li>
<li><b>Кулачок и толкатель</b>: щёлкните боковую грань кулачка (цилиндр или криволинейные грани вытянутого профиля, они берутся вместе) и толкатель: вершина или шар скользят по профилю, цилиндр катится по нему как ролик, плоская грань касается его; толкатель должен оставаться в пределах толщины кулачка. Поворачивайте кулачок шарниром или двигателем — толкатель поднимается и опускается; исследования движения строят график подъёма.</li>
<li><b>Центр профиля</b> ставит центр одного контура в центр другого: плоские грани с контуром-окружностью, прямоугольником или правильным многоугольником, либо круговые рёбра, со смещением вдоль нормали первой грани; «Заблокировать вращение» выравнивает их рёбра. Исследования движения ведут сопряжение пути по его значению и строят график перемещения. Потяните деталь — связанная последует за ней.</li>
</ul>
<ul>
<li><b>Ссылки сопряжения</b> (меню компонента → Ссылки сопряжения…): задайте имя для трёх граней детали. Деталь со ссылкой того же имени при вставке сопрягается с компонентом, у которого она есть (сначала с выбранным): плоские грани совпадают, цилиндры концентричны.</li>
<li><b>Обнаружение столкновений</b> (панель «Переместить компонент»): перетаскиваемый компонент останавливается, коснувшись другого. Удерживайте <b>Alt</b>, перетаскивая компонент за грань, и отпустите на грани другого компонента: цилиндр на цилиндр даёт концентричность, плоскость на плоскость — совпадение.</li>
</ul>
${tryIt("asm:mate", "Начать сопряжение")}
`,
  },
  {
    id: "asm-planes", group: "asm", title: ["Planes in assemblies", "Плоскости в сборке"], keys: "plane datum offset angle midway tangent front top right плоскость смещение угол посередине касательная спереди сверху справа",
    en: `
<ul>
<li><b>Front (XZ), Top (XY) and Right (YZ)</b> stand at the top of the tree with the <b>Origin</b>. They are hidden to begin with: click one to see it, or its eye to keep it in the view. <b>More</b> above the view has <b>Planes</b>, which hides them all at once.</li>
<li><b>Plane</b> (Assembly tab) makes a reference plane. Click up to three things in the view or the tree: faces, straight or round edges, vertices, cylinders and other planes. Each gets a condition you can change:<ul class="hp-sub">
<li><b>Offset distance</b> from a face or plane (the first click starts with 10 mm). Type the distance or drag the arrow; <b>Number of planes</b> makes several at equal steps.</li>
<li><b>At angle</b> to a face, about an edge or an axis.</li>
<li><b>Midway</b> between two faces or planes.</li>
<li><b>Parallel</b> through a point, <b>Perpendicular</b> to an edge at a point, <b>Coincident</b> with three points or with an edge and a point.</li>
<li><b>Tangent</b> to a cylinder, with a face or a point to place it.</li>
</ul></li>
<li>A plane moves with the component it stands on. Double-click it in the tree to edit it, Delete removes it and says what goes with it.</li>
<li>F2 or <b>Rename</b> in the right-click menu gives any plane your own name, the Front, Top and Right planes and the origin too, in the assembly and under a component. Clear the name to get the first one back.</li>
<li><b>Use a plane</b>: click its row in the tree wherever a command asks for a face, in <b>Mate</b>, <b>Mirror</b>, <b>Pattern</b> or another <b>Plane</b>. Right-click it for <b>Normal to</b>, <b>Offset plane…</b>, <b>Section view here</b> and <b>New part on this plane</b>.</li>
<li><b>A component's own planes</b>: the ▸ before its name lists its Front, Top and Right planes, its origin and its reference planes. They work the same way.</li>
</ul>
${tryIt("asm:plane", "Make a plane")}
`,
    ru: `
<ul>
<li><b>Спереди (XZ), Сверху (XY) и Справа (YZ)</b> стоят вверху дерева вместе с <b>началом координат</b>. Сначала они скрыты: щёлкните плоскость, чтобы увидеть её, или её глаз, чтобы оставить в окне. В меню <b>Ещё</b> над видом есть пункт <b>Плоскости</b>, он скрывает их все сразу.</li>
<li><b>Плоскость</b> (вкладка «Сборка») создаёт справочную плоскость. Щёлкните в окне или в дереве до трёх опор: грани, прямые или круглые кромки, вершины, цилиндры и другие плоскости. У каждой своё условие, его можно сменить:<ul class="hp-sub">
<li><b>Смещение на расстояние</b> от грани или плоскости (первый щелчок даёт 10 мм). Введите расстояние или потяните стрелку; <b>Число плоскостей</b> создаёт несколько с равным шагом.</li>
<li><b>Под углом</b> к грани, вокруг кромки или оси.</li>
<li><b>Посередине</b> между двумя гранями или плоскостями.</li>
<li><b>Параллельность</b> через точку, <b>Перпендикулярность</b> к кромке в точке, <b>Совпадение</b> с тремя точками или с кромкой и точкой.</li>
<li><b>Касательность</b> к цилиндру вместе с гранью или точкой, которая её ставит.</li>
</ul></li>
<li>Плоскость движется вместе с компонентом, на который опирается. Двойной щелчок в дереве открывает её для правки, Delete удаляет её и говорит, что удалится вместе с ней.</li>
<li>F2 или <b>Переименовать</b> в меню правой кнопки даёт любой плоскости ваше имя, в том числе плоскостям «Спереди», «Сверху», «Справа» и началу координат, в сборке и внутри компонента. Очистите имя, чтобы вернуть исходное.</li>
<li><b>Как использовать</b>: щёлкните строку плоскости в дереве там, где команда просит грань: в <b>сопряжении</b>, <b>зеркальном отражении</b>, <b>массиве</b> или другой <b>плоскости</b>. По правой кнопке есть <b>Перпендикулярно</b>, <b>Смещённая плоскость…</b>, <b>Разрез здесь</b> и <b>Новая деталь на этой плоскости</b>.</li>
<li><b>Собственные плоскости компонента</b>: ▸ перед его именем показывает его плоскости «Спереди», «Сверху», «Справа», начало координат и справочные плоскости. Они работают так же.</li>
</ul>
${tryIt("asm:plane", "Создать плоскость")}
`,
  },
  {
    id: "asm-tools", group: "asm", title: ["Patterns, cuts and configurations", "Массивы, вырезы и конфигурации"],
    en: `
${fig("asm-explode", "Explode: Auto explode moves the components apart, ✓ keeps the view")}
<ul>
<li><b>Pattern</b>: pick the components (or select one first), then a face for the direction: linear copies go along a flat face's normal or a cylinder's axis, circular copies turn about a cylinder's axis. The copies show see-through until ✓ and then follow their seeds. <b>Explode</b>: click components, choose a direction and distance and <b>Add step</b>, or start from <b>Auto explode</b>; ✓ saves the view. Explode or collapse it from the Exploded views folder in the tree.</li>
<li><b>Mirror</b> (Assembly tab): pick a flat face or a plane (click it in the tree, or Front, Top or Right in the panel) as the mirror plane, then the components to mirror. A mirrored copy is the same part turned round, so a symmetric part simply appears on the other side. Under <b>Opposite hand</b> tick a component to get its left- or right-hand version instead: a mirrored part, named "(mirrored)", made from the original and updated with it. The copies show see-through until ✓ and then follow their seeds.</li>
<li><b>Assembly cut</b>: a hole or a rectangular cut extrude that exists only in the assembly. Click a flat face where it starts, set the size and depth (or Through all) and, under Feature scope, which components it may cut. It moves with the component it starts on; the cut faces can be mated to.</li>
<li><b>Configurations</b> (assembly menu → Add configuration): each configuration keeps which components are suppressed, the part configuration each component uses (component menu → Configuration…), mate values and which assembly features are suppressed. Click one in the tree to switch.</li>
<li><b>Interference</b> lists the pairs of components whose solids overlap, with the volume, and draws the overlaps in red; tick <b>Treat coincidence as interference</b> to list touching pairs too. <b>BOM</b> shows the parts with quantities and mass (from each part's material) and exports CSV. <b>STEP</b> exports the assembly with one named part per component.</li>
<li><b>Clearance check</b> (Interference panel): set a minimum clearance and every pair of components closer than that (without overlapping) is listed with its distance; an orange line joins the nearest points.</li>
</ul>
${tryIt("asm:explode", "Explode the assembly")}
${tryIt("asm:interfere", "Check interference")}
`,
    ru: `
${fig("asm-explode", "Разнесение: «Автоматическое разнесение» раздвигает компоненты, ✓ сохраняет вид")}
<ul>
<li><b>Массив</b>: выберите компоненты (или выделите один заранее), затем грань для направления: линейные копии идут по нормали плоской грани или по оси цилиндра, круговые поворачиваются вокруг оси цилиндра. До ✓ копии видны полупрозрачными, затем следуют за исходными. <b>Разнести</b>: щёлкните компоненты, выберите направление и расстояние и нажмите <b>Добавить шаг</b>, или начните с <b>Автоматического разнесения</b>; ✓ сохраняет вид. Разносите и собирайте его из папки «Разнесённые виды» в дереве.</li>
<li><b>Зеркальное отражение</b> (вкладка «Сборка»): выберите плоскую грань или плоскость (щёлкните её в дереве или «Спереди», «Сверху», «Справа» в панели) как плоскость отражения, затем компоненты. Зеркальная копия — та же деталь, развёрнутая к другой стороне, поэтому симметричная деталь просто появляется напротив. В разделе <b>Зеркальное исполнение</b> отметьте компонент, чтобы получить вместо этого его левое или правое исполнение: зеркальную деталь с пометкой <span translate="no">(mirrored)</span>, сделанную из исходной и обновляемую вместе с ней. До ✓ копии видны полупрозрачными, затем следуют за исходными.</li>
<li><b>Вырез в сборке</b>: отверстие или прямоугольный вытянутый вырез, существующий только в сборке. Щёлкните по плоской грани, с которой он начинается, задайте размер и глубину (или «Насквозь») и в «Области действия» компоненты, которые он может вырезать. Он движется вместе с компонентом, на котором начинается; к граням выреза можно сопрягать.</li>
<li><b>Конфигурации</b> (меню сборки → Добавить конфигурацию): каждая конфигурация хранит подавленные компоненты, конфигурацию детали каждого компонента (меню компонента → Конфигурация…), значения сопряжений и подавленные элементы сборки. Щёлкните по ней в дереве, чтобы переключиться.</li>
<li><b>Пересечения</b> показывает пары компонентов, тела которых перекрываются, с объёмом, и выделяет перекрытия красным; <b>Считать касание пересечением</b> добавляет касающиеся пары. <b>Спецификация</b> показывает детали с количеством и массой (по материалу детали) и экспортирует CSV. <b>STEP</b> сохраняет сборку, по одной именованной детали на компонент.</li>
<li><b>Проверка зазоров</b> (панель «Пересечения»): задайте минимальный зазор, и все пары компонентов ближе этого (без пересечения) будут показаны с расстоянием; оранжевая линия соединяет ближайшие точки.</li>
</ul>
${tryIt("asm:explode", "Разнести сборку")}
${tryIt("asm:interfere", "Проверить пересечения")}
`,
  },
  {
    id: "routes", group: "asm", title: ["Pipes, tubes and cables", "Трубы, трубки и кабели"],
    en: `
<ul>
<li><b>Route</b> (Assembly tab) ▸ <b>Pipe</b> or <b>Tube</b> lays a pipe or tube between two connection points. Click the first point, then the second: the wall of a hole or boss (the route starts on its axis and leaves along it), a round edge, or a vertex. The path is drawn over the model at once, with its length and bends in the panel.</li>
<li><b>Size</b>: steel pipes by nominal size (DN, outer diameter and wall per EN 10255, medium series), copper tubes by outer diameter × wall (EN 1057), or <b>Custom</b> with a typed outer diameter and wall. The first hole you click picks the largest size that fits it; choose another at any time.</li>
<li><b>Bends</b>: a tube is bent, with the radius you type (at least the outer diameter; left empty it is twice that). A pipe gets <b>Elbows</b> (EN 10253-2 type 3D elbows, as separate bodies) or is a <b>Bent pipe</b>. A radius the path's legs have no room for is refused in the panel, with the reason beside the field.</li>
<li>✓ adds the route as a part of the assembly (Pipe1, Tube1, steel or copper). Its ends follow the components they start on: move a plate and the route is laid again. If the hole or edge an end was on is gone, the route keeps its place and shows ⚠ in the tree.</li>
<li>Right-click the route ▸ <b>Edit route…</b> changes its size, bends or ends; <b>Edit path</b> opens its 3D sketch, where you can move points and add legs; <b>Cut list…</b> shows the straight pieces (or the developed length of a bent tube), elbows and bends, with CSV. The assembly's <b>BOM</b> lists pipe and tube by size with the total length, and elbows by size and angle.</li>
<li><b>Route</b> ▸ <b>Cable</b> lays a cable or a bundle between two connection points, as a smooth curve. Under <b>Cables</b> type each cable's name, diameter and how many there are: the panel shows the bundle's diameter (seven cables of 4 mm make 12 mm). With <b>Add clips</b> on, click flat faces in the order the cable passes them: each click puts a clip there, sized for the bundle, and the cable goes through its opening. <b>Turn</b> turns a clip a quarter turn on its face.</li>
<li><b>Smallest radius</b> is 6 × the diameter unless you type one. A bend below it is marked red in the view and named in the panel; ✓ still adds the cable. <b>Allowance</b> (per cent, or mm per end) is added to the path for the cut length. <b>Cut list…</b> has a row per cable with its cut length, and CSV; the BOM lists cable by diameter with the total length, and the clips.</li>
<li>Limits of cables: one cable route runs from one point to one other, with no branches. A clip stays where it was put (move it like any component, and the cable follows). The curve leaves each end along its hole and passes each clip along its opening; it is not adjusted further for the bend radius, so a low clip close to a hole can give a tight bend. Cable colours and a cable table on drawings are not there yet.</li>
<li>Not there yet: flanges, fittings and tees at the ends, sloped runs, hoses, and a clearance check of the route against other components. A route goes along the X, Y and Z directions, so two holes side by side may need more room, a smaller radius, or an edited path.</li>
</ul>
`,
    ru: `
<ul>
<li><b>Трасса</b> (вкладка «Сборка») ▸ <b>Труба</b> или <b>Трубка</b> прокладывает трубу или трубку между двумя точками подключения. Щёлкните первую точку, затем вторую: стенку отверстия или бобышки (трасса начинается на оси и выходит вдоль неё), круглую кромку или вершину. Путь сразу рисуется поверх модели, а длина и сгибы видны на панели.</li>
<li><b>Размер</b>: стальные трубы по условному проходу (DN, наружный диаметр и стенка по EN 10255, средняя серия), медные трубки по наружному диаметру × стенке (EN 1057) или <b>Свой размер</b> с введёнными диаметром и стенкой. По первому отверстию выбирается наибольший подходящий размер; его можно сменить в любой момент.</li>
<li><b>Сгибы</b>: трубка гнётся с заданным радиусом (не меньше наружного диаметра; пустое поле означает два диаметра). Труба получает <b>отводы</b> (EN 10253-2, тип 3D, отдельными телами) или <b>гнётся</b>. Радиус, для которого на участках пути нет места, не принимается, причина показана рядом с полем.</li>
<li>✓ добавляет трассу как деталь сборки (Pipe1, Tube1, сталь или медь). Её концы следуют за компонентами, на которых начинаются: сдвиньте пластину, и трасса проложится заново. Если отверстия или кромки, на которой был конец, больше нет, трасса остаётся на месте и получает ⚠ в дереве.</li>
<li>Правый щелчок по трассе ▸ <b>Изменить трассу…</b> меняет размер, сгибы или концы; <b>Изменить путь</b> открывает её трёхмерный эскиз, где можно двигать точки и добавлять участки; <b>Список вырезов…</b> показывает прямые отрезки (или развёрнутую длину гнутой трубки), отводы и сгибы, с CSV. <b>Спецификация</b> сборки показывает трубы и трубки по размеру с общей длиной, а отводы по размеру и углу.</li>
<li><b>Трасса</b> ▸ <b>Кабель</b> прокладывает кабель или жгут между двумя точками подключения плавной кривой. В группе <b>Кабели</b> введите имя, диаметр и количество каждого кабеля: панель покажет диаметр жгута (семь кабелей по 4 мм дают 12 мм). Пока включено <b>Добавить хомуты</b>, щёлкайте плоские грани в том порядке, в котором их проходит кабель: каждый щелчок ставит хомут под размер жгута, и кабель идёт через его отверстие. <b>Повернуть</b> поворачивает хомут на четверть оборота на грани.</li>
<li><b>Наименьший радиус</b> равен 6 диаметрам, если не введён свой. Изгиб меньше него отмечается красным на модели и называется на панели; ✓ всё равно добавляет кабель. <b>Припуск</b> (в процентах или в мм на конец) прибавляется к пути и даёт длину реза. <b>Список вырезов…</b> показывает строку на каждый кабель с длиной реза и сохраняет CSV; спецификация показывает кабель по диаметру с общей длиной и хомуты.</li>
<li>Ограничения кабелей: одна трасса идёт от одной точки к одной другой, без ответвлений. Хомут остаётся там, где поставлен (его можно двигать как любой компонент, кабель пойдёт следом). Кривая выходит из каждого конца вдоль отверстия и проходит каждый хомут вдоль его отверстия; под радиус изгиба она дальше не подгоняется, поэтому низкий хомут рядом с отверстием может дать крутой изгиб. Цветов кабелей и таблицы кабелей на чертежах пока нет.</li>
<li>Пока нет: фланцев, фитингов и тройников на концах, уклонов, шлангов и проверки зазора трассы с другими компонентами. Трасса идёт вдоль направлений X, Y и Z, поэтому двум отверстиям рядом может понадобиться больше места, меньший радиус или правка пути.</li>
</ul>
`,
    keys: "route routing pipe tube cable harness bundle clip elbow bend cut list трасса труба трубка кабель жгут хомут отвод сгиб",
  },
  {
    id: "in-context", group: "asm", title: ["Edit in context", "Редактирование в контексте"],
    en: `
<ul>
<li><b>Edit in context</b>: right-click a component → <b>Edit in context</b> opens its part with the rest of the assembly shown see-through around it. A sketch on a flat face of another component makes an <b>external reference</b> (<b>-&gt;</b> in the tree): back in the assembly, the sketch follows that face when the components move or change. <b>External References</b> (Features → Plane ▾) lists them with their state (in context, out of context <b>-&gt;?</b>, locked <b>-&gt;*</b>) and locks one or all of them. The other components' edges are drawn too, and <b>Convert entities</b> (or a click with Select while sketching) copies one of them into the sketch: the curve follows that edge when the assembly moves the component, unless locked. To line a hole up with a hole of another part, point at the centre of that hole with the Point tool or <b>Hole</b> and click: the message line says <b>Centre point</b> and the part's name, and the new hole follows.</li>
</ul>
`,
    ru: `
<ul>
<li><b>Редактирование в контексте</b>: правый щелчок по компоненту → <b>Редактировать в контексте</b> открывает его деталь, а остальная сборка видна вокруг полупрозрачной. Эскиз на плоской грани другого компонента создаёт <b>внешнюю ссылку</b> (в дереве <b>-&gt;</b>): после возврата в сборку эскиз следует за этой гранью, когда компоненты перемещаются или меняются. <b>Внешние ссылки</b> (Элементы → Плоскость ▾) показывают их состояние (в контексте, вне контекста <b>-&gt;?</b>, заблокирована <b>-&gt;*</b>) и позволяют заблокировать каждую или все сразу. Видны и кромки других компонентов, а <b>Преобразование объектов</b> (или щелчок инструментом Выбор в эскизе) копирует такую кромку в эскиз: кривая следует за кромкой, когда сборка перемещает компонент, если ссылка не заблокирована. Чтобы совместить отверстие с отверстием другой детали, наведите инструмент «Точка» или <b>Отверстие</b> на центр того отверстия и щёлкните: в строке сообщений видно <b>Центр</b> и имя детали, а новое отверстие следует за ним.</li>
</ul>
`,
  },
  {
    id: "toolbox", group: "asm", title: ["Toolbox and vendor parts", "Библиотека и покупные детали"],
    en: `
${fig("toolbox-panel", "Toolbox: pick a category and a standard, then click a hole")}
${fig("toolbox-fans", "Fans: axial fans and blowers by frame size, usable as flow sources")}
<ul>
<li><b>Toolbox</b>: standard parts as parametric parts with every size as a configuration. Screws: ISO 4762 socket head, ISO 4017/4014 hex head, ISO 7380 button head, ISO 10642 countersunk, Phillips and Torx pan and countersunk heads (ISO 7045, 7046, 14583, 14581), self-tapping screws (ISO 7049, 7050), ISO 4026 set screws and DIN 976 threaded rod; nuts: ISO 4032, thin ISO 4035, nylon insert ISO 7040, flange ISO 4161, domed cap DIN 1587, wing DIN 315 and square DIN 562; washers: ISO 7089, small ISO 7092 and large ISO 7093; ISO 2338 dowel and ISO 8752 spring pins; DIN 6885 B keys; 6xxx deep groove ball bearings. Pick the part, then click the cylindrical face of a hole near the end it goes in: it is inserted with a concentric and a coincident mate. With Size from the hole on, the size follows the hole. Countersunk and set screws, pins and bearings go in flush with the face around the hole.</li>
<li><b>Filter by</b> sorts the library by <b>Type</b> (screws, nuts, inserts, washers…) or by <b>Standard</b> (ISO, MIL / NAS, ASME, DIN, and parts no standard covers). MIL / NAS has NAS1351, MS51957 and MS24693 screws, MS21042 self-locking nuts and NAS1149 washers; where the standard builds its part number from the size, the parts list shows it (NAS1351-3-12).</li>
<li><b>Heat-set inserts</b> for 3D prints, M2 to M8: the panel says which hole to print, and the Hole command's Heat-set insert type makes the same hole. Click the hole to put the insert in flush, then click a screw into the insert: it takes the insert's thread size.</li>
<li><b>Cables and Hardware</b>: metric cable glands M12 to M63 with their lock nuts, MS35489 rubber grommets, rubber feet, adhesive bumpers, handles and threaded angle brackets. The panel says which cable, hole or screws each one takes. A handle goes on by its first screw hole; its other leg lies along X.</li>
<li><b>Toolbox design library</b>: search ("M6 nut", "4762", "6201", "inch"), category tiles (screws, nuts, washers, pins, keys, bearings, spacers, retaining rings) and a card per standard with a side view, its main dimensions for the size, the designation (ISO 4762 M6 x 20) and its mass. Screws, nuts and washers run from M1.6 to M64, plus ANSI inch cap screws, hex cap screws, nuts and SAE washers; bearings cover deep groove, flanged, thrust, linear and needle roller bearings; spacers are hex standoffs and round spacers, retaining rings DIN 471 / 472. Moving the pointer over a hole shows the part see-through where it would go, sized to the hole; a click places it, or drag a card onto a hole (dropped elsewhere, it goes where you drop it). The parts have chamfers and cosmetic threads, which drawings show too.</li>
<li><b>Fans</b> (Toolbox category): axial fans from 20 to 200 mm frames and 51 mm radial blowers, with the maker's published flow, pressure and power on each card (speed and noise where the maker gives them). Drop one on a round hole: it is placed on the hole, centred on its axis. In a flow study of the assembly, a Toolbox fan within 15 mm of a round hole becomes that hole's fan opening, blowing the way it faces, with its fan curve drawn as a typical axial fan's through the published free flow and highest pressure.</li>
<li><b>Matching holes</b>: once a part sits in a hole (its axis mate and a mate that fixes its depth, or a Toolbox part dropped on the hole), a bar at the bottom offers the same part in the other holes of that hole feature, its pattern or the same face, of the same size. A washer or nut on that hole goes along. Green previews show where; click one to leave that hole out, then Add (one Undo step), No (or Esc) or Stop offering. Settings ▸ Assemblies turns the offer back on.</li>
<li><b>McMaster-Carr</b>: opens the McMaster-Carr catalogue in a new tab. Download a part's 3-D STEP file there and drop it on the assembly: it comes in with its part number and description, the BOM links to its product page, and the component's menu has Buy at McMaster-Carr. Any part or STEP, IGES or BREP file dropped on an open assembly is inserted as a component.</li>
</ul>
${tryIt("asm:fastener", "Open the Toolbox")}
`,
    ru: `
${fig("toolbox-panel", "Библиотека: выберите категорию и стандарт, затем щёлкните отверстие")}
${fig("toolbox-fans", "Вентиляторы: осевые и радиальные по размеру рамки, годятся как источники потока")}
<ul>
<li><b>Библиотека</b>: стандартные изделия как параметрические детали, все размеры заданы конфигурациями. Винты: ISO 4762 с цилиндрической, ISO 4017/4014 с шестигранной, ISO 7380 с полукруглой и ISO 10642 с потайной головкой, с крестом Phillips и Torx, полукруглые и потайные (ISO 7045, 7046, 14583, 14581), саморезы (ISO 7049, 7050), установочные ISO 4026 и шпильки DIN 976; гайки: ISO 4032, низкие ISO 4035, с нейлоновым кольцом ISO 7040, с фланцем ISO 4161, колпачковые DIN 1587, барашки DIN 315 и квадратные DIN 562; шайбы: ISO 7089, уменьшенные ISO 7092 и увеличенные ISO 7093; штифты цилиндрические ISO 2338 и пружинные ISO 8752; шпонки DIN 6885 B; шариковые подшипники серии 6xxx. Выберите изделие, затем щёлкните по цилиндрической грани отверстия ближе к концу, с которого оно входит: оно встанет с концентричным сопряжением и совпадением. При включённом «Размер по отверстию» размер подбирается по отверстию. Потайные и установочные винты, штифты и подшипники встают заподлицо с гранью вокруг отверстия.</li>
<li><b>Показать по</b> раскладывает библиотеку по <b>типу</b> (винты, гайки, резьбовые вставки, шайбы…) или по <b>стандарту</b> (ISO, MIL / NAS, ASME, DIN и изделия без стандарта). В MIL / NAS есть винты NAS1351, MS51957 и MS24693, самоконтрящиеся гайки MS21042 и шайбы NAS1149; если номер детали по стандарту строится из размера, он попадает в спецификацию (NAS1351-3-12).</li>
<li><b>Резьбовые вставки</b> (термовставки) для 3D-печати, от M2 до M8: панель подсказывает, какое отверстие напечатать, а тип «Термовставка» команды «Отверстие» делает такое же. Щёлкните отверстие, и вставка встанет заподлицо; затем щёлкните винтом по вставке, и он возьмёт размер её резьбы.</li>
<li><b>Кабели и фурнитура</b>: метрические кабельные вводы M12–M63 с контргайками, резиновые втулки MS35489, резиновые ножки, клейкие ножки, ручки и уголки с резьбой. Панель подсказывает, какой кабель, отверстие или винты подходят. Ручка ставится по первому отверстию, вторая ножка лежит вдоль X.</li>
<li><b>Библиотека стандартных изделий</b>: поиск («M6 nut», «4762», «6201», «inch»), плитки категорий (винты, гайки, шайбы, штифты, шпонки, подшипники, стойки и втулки, стопорные кольца) и карточка на каждый стандарт с видом сбоку, основными размерами для выбранного размера, обозначением (ISO 4762 M6 x 20) и массой. Винты, гайки и шайбы — от M1,6 до M64, а также дюймовые ANSI винты, болты, гайки и шайбы SAE; подшипники — радиальные шариковые, с фланцем, упорные, линейные и игольчатые; стойки — шестигранные и круглые, стопорные кольца — DIN 471 / 472. Когда курсор над отверстием, изделие видно полупрозрачным там, где оно встанет, уже по размеру отверстия; щелчок ставит его. Карточку можно и перетащить на отверстие (брошенная в другом месте, она встанет там). У изделий есть фаски и условная резьба, видная и на чертежах.</li>
<li><b>Вентиляторы</b> (категория библиотеки): осевые вентиляторы с рамкой от 20 до 200 мм и радиальные 51 мм, на карточке — опубликованные производителем расход, давление и мощность (частота вращения и шум, если производитель их даёт). Перетащите вентилятор на круглое отверстие: он встанет на отверстие по его оси. В расчёте течения сборки вентилятор из библиотеки ближе 15 мм к круглому отверстию становится вентиляторным проёмом этого отверстия и дует туда, куда смотрит; его характеристика — типичная кривая осевого вентилятора через опубликованные свободный расход и наибольшее давление.</li>
<li><b>Такие же отверстия</b>: когда деталь стоит в отверстии (сопряжение по оси и сопряжение, задающее глубину, или изделие из библиотеки, брошенное на отверстие), внизу появляется панель с предложением поставить ту же деталь в остальные отверстия того же элемента, его массива или той же грани и того же размера. Шайба или гайка на этом отверстии ставится вместе с ней. Зелёные заготовки показывают, куда; щелчок по заготовке исключает отверстие, затем «Добавить» (один шаг отмены), «Нет» (или Esc) или «Больше не предлагать». В «Параметры ▸ Сборки» предложение включается снова.</li>
<li><b>McMaster-Carr</b>: открывает каталог McMaster-Carr в новой вкладке. Скачайте там 3-D STEP модель детали и перетащите её на сборку: она добавится с артикулом и описанием, в спецификации будет ссылка на её страницу, а в меню компонента появится «Купить у McMaster-Carr». Любая деталь или файл STEP, IGES или BREP, перетащенные на открытую сборку, вставляются как компонент.</li>
</ul>
${tryIt("asm:fastener", "Открыть библиотеку")}
`,
  },
  {
    id: "motion", group: "asm", title: ["Motion studies", "Исследование движения"],
    en: `
${fig("motion-study", "A motion study: a rotary motor on the pin's concentric mate")}
<p><b>Motion study</b> (assembly bar) opens the timeline under the view.</p>
<ul class="hp-pts">
<li><b>Add track…</b> puts keys on a distance or angle mate (select a key to type its time and value; double-click a track to add a key at that time), a <b>motor</b> on a distance, angle, concentric, hinge or screw mate (rotary in rpm or linear in mm/s, from a start to an end time; drag its bar to move it): constant speed, <b>Distance</b> (turns or moves by a set amount, starting and stopping smoothly), oscillating, <b>Data points</b> (rows of time after the motor start and value, typed or pasted from a spreadsheet, joined by straight lines, a cubic spline or an Akima spline, which does not overshoot next to a step), <b>Motion segments</b> (one row per segment: its end time, end value and shape, <code>linear</code>, <code>cubic</code>, <code>quintic</code>, <code>harmonic</code> or <code>cycloid</code>; each starts where the last ended, so a cam-like rise, dwell and return is three rows) or <b>Expression</b> (the angle in degrees or the distance in mm as a formula in <code>t</code>, the seconds after the motor start, such as <code>30*sin(2*pi*t)</code>; sin and cos take radians); a motor's panel plots its <b>Displacement</b>, <b>Velocity</b> or <b>Acceleration</b> over the study with the playhead, as a CAD app's motor graph does, an exploded view (0–100 %), a component's <b>placement</b> (components no mate holds: move along X/Y/Z and turn about X/Y/Z per key), a component's <b>appearance</b> (opacity 0–100 %, 0 hides it; <b>Hidden</b>/<b>Shown</b> set a key; tick <b>Colour</b> on a key to give the component that colour from there, blending to the next coloured key, as appearance keys do in a CAD app) or camera keys (<b>Set to current view</b>).</li>
<li><b>Explode</b>, <b>Collapse</b> and <b>Rotate model</b> fill a track over the whole study. With several explode steps the wizard runs them one after another (collapsing in reverse).</li>
<li><b>Step by step</b> on an explode key switches that on or off.</li>
<li><b>Key all</b> (or right-click the ruler or an empty part of a track) adds a key at the playhead to every track that is on, holding what each shows there, as a CAD app's Place key does, so a pose can be held before the next change. With <b>● Autokey</b> on, turning, panning or zooming the view with the mouse puts a camera key at the playhead (the first one makes a camera track that keeps the old view at 0), as a CAD app's Autokey does; a click that does not move the view adds nothing; dragging a component that no mate holds puts a placement key there the same way (the first one makes its placement track, at rest from 0), and editing a distance or angle mate's value (with only the value changed) keys the new value on that mate's track at the playhead instead of changing the mate (unless a motor drives it). A selected camera key shows its position, target, distance and zoom as numbers you can type. Play once, in a loop or back and forth (Space plays, ←/→ step one frame, Alt+←/→ move the selected key a frame, with Shift ten). Right-click a key for its interpolation (Linear, Snap (jump), Ease in, Ease out, Ease in/out), Copy, Paste and Delete; Ctrl+click or Shift+click adds keys to the selection, dragging on an empty part of the tracks draws a box around keys and Ctrl+A selects them all; selected keys move, change interpolation, delete and copy together (dragging one of them or Alt+←/→); Alt+drag a key to stretch the timing: several selected keys stretch about the one at the other end (or type a <b>Time scale</b> in %), one key stretches the whole study from 0 as in other CAD apps; Ctrl+drag copies the key or the selected keys to where you drop them; Ctrl+C / Ctrl+V copy the selected keys to the playhead (keys from several tracks go back on their own tracks); ⊕/⊖ (or + and −, Ctrl+wheel) zoom the timeline and ⤢ fits the whole study; the frames are solved in order with the mates, so linkages keep their branch.</li>
<li><b>Trace path…</b> (in Add track…) asks for a click on a moving component: the path of that point over the study is drawn in the view with a marker at the playhead, and its row's panel plots the distance from the start, the speed, the acceleration, X/Y/Z, the component's angle (how far it has turned, counting on past full turns) or its angular speed against time, gives the path length and saves the points as CSV.</li>
<li><b>Relative to</b> traces it as seen from another component (the path moves with that component, as a cam profile does).</li>
<li><b>Mate value</b> (also in Add track…) plots the distance or angle between a mate's two faces over the study, or how fast they change (the angle keeps counting past full turns), and saves them as CSV.</li>
<li><b>Interference</b> poses every frame and lists the pairs of components that enter one another with the times (click a time to go there); the times show as red bands on the ruler. Pairs that already touch at the start are left out unless <b>Treat coincidence as interference</b> is ticked; the list saves as CSV, and with <b>Stop playback</b> ticked there, playing stops where an interference starts.</li>
<li><b>Proximity</b> (in Add track…) plots the smallest distance between two components over the study (pick them in its panel), or how fast it changes, draws it in the view as a dashed line between the nearest points, and saves it as CSV. A trace, mate value or proximity result works as a <b>sensor</b>: set <b>Alert below</b> and/or <b>Alert above</b> on what it plots and the out-of-range times show as orange bands in its row and the readout says Out of range; with <b>Stop playback</b> ticked, playing stops at the frame where the value goes out of range.</li>
<li><b>SVG</b> beside <b>CSV</b> saves a result's plot as an image.</li>
<li><b>Video</b> records a WebM in real time, <b>GIF</b> saves an animated GIF (15 frames per second, 480 px wide).</li>
<li><b>Images</b> saves every frame at the study's frame rate as numbered PNG images (up to 1920 px wide) in a ZIP, for editing in a video program.</li>
<li><b>＋</b> starts a new study and <b>⧉</b> duplicates the shown one with all its tracks and results, to try a variant. Studies are saved in the assembly.</li>
</ul>
${tryIt("asm:motion", "Start a motion study")}
`,
    ru: `
${fig("motion-study", "Исследование движения: вращательный двигатель на концентричности штифта")}
<p><b>Исследование движения</b> (панель сборки) открывает шкалу времени под видом.</p>
<ul class="hp-pts">
<li><b>Добавить дорожку…</b> ставит ключи на сопряжение расстояния или угла (выберите ключ, чтобы ввести время и значение; двойной щелчок по дорожке добавляет ключ в этот момент), <b>двигатель</b> на сопряжение расстояния, угла, концентричности, шарнира или винта (вращательный в об/мин или линейный в мм/с, от времени начала до конца; перетащите полосу, чтобы сдвинуть его): с постоянной скоростью, <b>Расстояние</b> (поворачивает или сдвигает на заданную величину с плавным разгоном и остановкой), колебательный, <b>Точки данных</b> (строки времени от запуска двигателя и значения, введённые или вставленные из таблицы, соединённые прямыми, кубическим сплайном или сплайном Акимы, который не даёт выброса рядом со ступенькой), <b>Сегменты движения</b> (по строке на сегмент: время конца, значение в конце и форма <code>linear</code>, <code>cubic</code>, <code>quintic</code>, <code>harmonic</code> или <code>cycloid</code>; каждый начинается там, где закончился предыдущий, так что подъём, выстой и возврат, как у кулачка, — это три строки) или <b>Выражение</b> (угол в градусах или расстояние в мм как формула от <code>t</code>, секунд от запуска двигателя, например <code>30*sin(2*pi*t)</code>; sin и cos принимают радианы); панель двигателя строит график его <b>перемещения</b>, <b>скорости</b> или <b>ускорения</b> за исследование с позицией курсора, как график двигателя в CAD-программах, вид с разнесением (0–100 %), <b>положение</b> компонента (без сопряжений: сдвиг по X/Y/Z и поворот вокруг X/Y/Z в каждом ключе), <b>внешний вид</b> компонента (прозрачность 0–100 %, 0 скрывает его; <b>Скрыт</b>/<b>Показан</b> задают ключ; флажок <b>Цвет</b> на ключе окрашивает компонент в этот цвет с этого момента с плавным переходом к следующему ключу с цветом, как ключи внешнего вида в CAD-программах) или ключи камеры (<b>Взять текущий вид</b>).</li>
<li><b>Разнести</b>, <b>Собрать</b> и <b>Вращать модель</b> заполняют дорожку на всё исследование. Если шагов разнесения несколько, мастер выполняет их по очереди (при сборке в обратном порядке); флажок <b>По шагам</b> у ключа разнесения включает и выключает это.</li>
<li><b>Ключ всем</b> (или правый клик по линейке или по пустому месту дорожки) ставит ключ на метке времени на каждую включённую дорожку с тем, что она показывает в этот момент, как Place key в CAD-программах, чтобы удержать положение перед следующим изменением. При включённом <b>● Автоключ</b> поворот, сдвиг или масштаб вида мышью ставят ключ камеры на метке времени (первый создаёт дорожку камеры, которая сохраняет прежний вид на 0), как Autokey в CAD-программах; щелчок без изменения вида ключ не добавляет; так же перетаскивание компонента, не связанного сопряжениями, ставит ключ положения (первый создаёт его дорожку положения, в покое от 0), а изменение значения сопряжения расстояния или угла (если изменено только значение) ставит новое значение ключом на дорожку этого сопряжения на метке времени, не меняя само сопряжение (если его не ведёт двигатель). У выбранного ключа камеры положение, цель, расстояние и масштаб показаны числами, которые можно ввести. Воспроизведение один раз, по кругу или туда и обратно (Пробел — пуск, ←/→ — кадр, Alt+←/→ сдвигает выбранный ключ на кадр, с Shift — на десять). Правый щелчок по ключу задаёт интерполяцию (Линейный, Скачком, Плавный разгон, Плавное торможение, Плавно), копирует, вставляет и удаляет его; Ctrl+щелчок или Shift+щелчок добавляет ключи к выбору, рамка, протянутая по пустому месту дорожек, выбирает ключи внутри неё, Ctrl+A выбирает все; выбранные ключи сдвигаются, меняют интерполяцию, удаляются и копируются вместе (перетаскиванием одного из них или Alt+←/→); перетаскивание ключа с Alt растягивает время: несколько выбранных ключей растягиваются относительно ключа на другом краю (или введите <b>Масштаб времени</b> в %), один ключ растягивает всё исследование от 0, как в CAD-программах; перетаскивание с Ctrl копирует ключ или выбранные ключи туда, где вы их отпустите; Ctrl+C / Ctrl+V копируют выбранные ключи в позицию курсора (ключи с нескольких дорожек встают на свои дорожки); ⊕/⊖ (или + и −, Ctrl+колесо) масштабируют шкалу времени, ⤢ показывает всё исследование; кадры решаются по порядку вместе с сопряжениями, поэтому механизмы не перескакивают в другое положение.</li>
<li><b>Траектория точки…</b> (в «Добавить дорожку…») просит щёлкнуть движущийся компонент: траектория этой точки за исследование рисуется в виде с маркером в позиции курсора, а панель её строки строит график расстояния от начала, скорости, ускорения, X/Y/Z, угла поворота компонента (с учётом полных оборотов) или его угловой скорости по времени, показывает длину траектории и сохраняет точки в CSV.</li>
<li><b>Относительно</b> строит траекторию так, как её видно с другого компонента (траектория движется вместе с ним, как профиль кулачка).</li>
<li><b>Значение сопряжения</b> (тоже в «Добавить дорожку…») строит график расстояния или угла между двумя гранями сопряжения за исследование или скорости их изменения (угол считается и после полных оборотов) и сохраняет их в CSV.</li>
<li><b>Пересечения</b> проходит по всем кадрам и перечисляет пары компонентов, входящих друг в друга, с указанием времени (щелчок по времени переходит к нему); эти отрезки показаны красным на линейке. Пары, касающиеся уже в начале, не учитываются, если не отмечено <b>Считать касание пересечением</b>; список сохраняется в CSV, а с отметкой <b>Остановить воспроизведение</b> там проигрывание останавливается, где начинается пересечение.</li>
<li><b>Расстояние между компонентами</b> (в «Добавить дорожку…») строит наименьшее расстояние между двумя компонентами за исследование (их выбирают в панели) или скорость его изменения, показывает его в виде пунктиром между ближайшими точками и сохраняет его в CSV. Траектория, значение сопряжения или расстояние работает как <b>датчик</b>: задайте <b>Сигнал ниже</b> и/или <b>Сигнал выше</b> для того, что строит график, и моменты вне диапазона покажутся оранжевыми полосами в его строке, а под графиком появится «Вне диапазона»; с отметкой <b>Остановить воспроизведение</b> проигрывание останавливается на кадре, где значение выходит из диапазона.</li>
<li><b>SVG</b> рядом с <b>CSV</b> сохраняет график результата как изображение.</li>
<li><b>Видео</b> записывает WebM в реальном времени, <b>GIF</b> сохраняет анимированный GIF (15 кадров в секунду, ширина 480 пикселей).</li>
<li><b>Кадры</b> сохраняет каждый кадр с частотой исследования как пронумерованные изображения PNG (шириной до 1920 пикселей) в ZIP для монтажа в видеоредакторе.</li>
<li><b>＋</b> создаёт новое исследование, а <b>⧉</b> копирует текущее со всеми дорожками и результатами, чтобы попробовать вариант. Исследования сохраняются в сборке.</li>
</ul>
${tryIt("asm:motion", "Начать исследование движения")}
`,
  },
  {
    id: "linkage", group: "asm", title: ["Linkage from path", "Механизм по траектории"], keys: "four-bar linkage synthesis coupler crank rocker path slider-crank slider stroke четырёхзвенник шатун кривошип коромысло синтез кривошипно-ползунный ползун ход",
    en: `
<p><b>Linkage from path…</b> in the ▾ menu next to New part (or File ▸ Linkage from path…) designs a four-bar linkage whose coupler point follows the path you want.</p>
<ul class="hp-pts">
<li><b>Points</b>: click in the drawing to add a point, drag one to move it, right-click to remove it, or type X and Y in the table (in the units shown in the status bar). Use 5 to 40 points. <b>Choose a shape…</b> fills in a straight line, an oval, a step or an arc to start from; <b>Undo</b> in the note brings the old points back.</li>
<li><b>The path closes on itself</b>: ticked, the point goes round all the points once per crank turn (an oval, a step); unticked, it passes them in order within one turn and then comes back (a straight line).</li>
<li><b>Find linkage</b> searches for linkages whose crank turns all the way round and shows up to five, best first, with how far the path is off at your points and along the whole path (as a share of the path's size) and the smallest transmission angle. Below 30° the linkage can bind; such results are marked. <b>Stop</b> ends the search.</li>
<li><b>Points from a sketch</b>: with a part open, <b>Choose a shape…</b> also lists its sketches. Choosing one spreads the number of points you set evenly along its curves, in the sketch's own axes; a closed outline gives a closed path.</li>
<li><b>Limits (optional)</b>: fix the <b>crank pivot</b> or the <b>rocker pivot</b> at a place you type, keep both pivots <b>inside a region</b> (shown on the drawing), and set the <b>longest</b> and <b>shortest bar</b>. A limit switched off keeps its values. With limits on, the search tries more linkages and the results get a <b>Limits</b> column: <b>Kept</b>, or what a result misses when none keeps them all.</li>
<li>Pick a result to see its path in orange over yours; the <b>Crank angle</b> slider and <b>Play</b> move the linkage.</li>
<li><b>Make assembly</b> builds it as a new assembly: the ground with both pivots, the crank, the coupler with the coupler point and the rocker, joined by pins, and a motion study <b>Crank turn</b> with a motor on the crank and the coupler point's path traced. Press Play there to see it follow your path.</li>
<li><b>Crank timing</b>: tick it to give the crank angle at each point (from the first point, in the turning direction); the point is then reached at those angles, not only on the way. <b>Coupler angle at the points</b>: give the coupler's angle from the X axis at two points or more (blank = any) to guide a tool along with its direction; the result shows the <b>Tool direction on the coupler</b>, and Make assembly marks it on the coupler with a slot.</li>
<li><b>Mechanism</b>: <b>Slider-crank</b> finds a crank, a connecting rod and a slider on a straight line (any direction and offset from the crank pivot) instead of a rocker. The results show the <b>Slider offset</b> and <b>Slider stroke</b>, the drawing shows the slider line and block, and Make assembly builds a ground with a rail and a slider block. The rocker pivot limit does not apply; with coupler angles a slider-crank needs at least three.</li>
<li>Limits: four-bar linkages and slider-cranks in one plane only; a path with sharp corners can only be followed roughly; the links are plain bars sized from the linkage.</li>
</ul>
${tryIt("file:new-linkage", "Design a linkage")}
`,
    ru: `
<p><b>Механизм по траектории…</b> в меню ▾ рядом с «Новая деталь» (или Файл ▸ Механизм по траектории…) подбирает четырёхзвенник, точка шатуна которого проходит по нужной вам траектории.</p>
<ul class="hp-pts">
<li><b>Точки</b>: щелчок по рисунку добавляет точку, перетаскивание двигает её, правый щелчок удаляет, или введите X и Y в таблице (в единицах, показанных в строке состояния). Нужно от 5 до 40 точек. <b>Выберите форму…</b> подставляет прямую, овал, шаг или дугу для начала; <b>Отменить</b> в сообщении возвращает прежние точки.</li>
<li><b>Траектория замкнута</b>: с отметкой точка обходит все точки за один оборот кривошипа (овал, шаг); без неё проходит их по порядку за один оборот и возвращается (прямая).</li>
<li><b>Найти механизм</b> ищет механизмы с кривошипом, делающим полный оборот, и показывает до пяти, лучшие первыми, с отклонением в ваших точках и вдоль всей траектории (в долях её размера) и наименьшим углом передачи. Ниже 30° механизм может заклинить; такие результаты отмечены. <b>Стоп</b> прерывает поиск.</li>
<li><b>Точки из эскиза</b>: если открыта деталь, <b>Выберите форму…</b> показывает и её эскизы. Выбранный эскиз даёт заданное число точек, равномерно расставленных вдоль его кривых, в собственных осях эскиза; замкнутый контур даёт замкнутую траекторию.</li>
<li><b>Ограничения (по желанию)</b>: закрепите <b>неподвижную опору кривошипа</b> или <b>опору коромысла</b> в введённом месте, держите обе <b>опоры внутри области</b> (она показана на рисунке) и задайте <b>самое длинное</b> и <b>самое короткое звено</b>. Выключенное ограничение сохраняет свои значения. С ограничениями поиск перебирает больше механизмов, а в результатах появляется столбец <b>Пределы</b>: <b>Соблюдены</b> или что нарушает результат, если все соблюсти не удалось.</li>
<li>Выберите результат, чтобы увидеть его траекторию оранжевым поверх вашей; ползунок <b>Угол кривошипа</b> и <b>Воспроизвести</b> двигают механизм.</li>
<li><b>Построить сборку</b> строит его как новую сборку: стойку с двумя шарнирами, кривошип, шатун с точкой шатуна и коромысло, соединённые пальцами, и исследование движения <b>Crank turn</b> с двигателем на кривошипе и траекторией точки шатуна. Нажмите там «Воспроизвести», чтобы увидеть, как она идёт по вашей траектории.</li>
<li><b>Синхронизация кривошипа</b>: отметьте, чтобы задать угол кривошипа в каждой точке (от первой точки по направлению вращения); точка проходится именно при этих углах. <b>Угол шатуна в точках</b>: задайте угол шатуна от оси X хотя бы в двух точках (пусто = любой), чтобы вести инструмент вместе с его направлением; результат показывает <b>Направление инструмента на шатуне</b>, а «Построить сборку» отмечает его пазом на шатуне.</li>
<li><b>Механизм</b>: <b>Кривошипно-ползунный</b> подбирает кривошип, шатун и ползун на прямой (любого направления и смещения от опоры кривошипа) вместо коромысла. Результаты показывают <b>Смещение ползуна</b> и <b>Ход ползуна</b>, рисунок — линию и ползун, а «Построить сборку» строит стойку с направляющей и ползуном. Ограничение опоры коромысла к нему не относится; углов шатуна ему нужно не меньше трёх.</li>
<li>Ограничения: только плоские четырёхзвенники и кривошипно-ползунные механизмы; траекторию с острыми углами можно пройти лишь приблизительно; звенья — простые планки по размерам механизма.</li>
</ul>
${tryIt("file:new-linkage", "Подобрать механизм")}
`,
  },
];
