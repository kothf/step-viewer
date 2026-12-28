// Carried over from the old Help pages; rewritten topic by topic with pictures.
import type { Topic } from "../types";
import { ext, also, fig, tryIt } from "../h";

export const TOPICS: Topic[] = [
  {
    id: "analysis", group: "analysis", title: ["Analysis overview", "Обзор расчётов"],
    en: `
<p>The <b>Simulation</b> tab of the command bar analyses parts and assemblies straight on the exact model: there is no mesh to make. The switch at its left picks <b>Structural</b> (stress, displacement and vibration), <b>Thermal</b> (temperatures and heat flow) or <b>Flow</b> (a liquid or gas through a part); each has its own studies, which the <b>Study</b> tab of the left panel lists with their set-up and results. Every support, load, heat source and cooling item is added the same way: pick it on the bar, click faces on the model (edges or points where its panel offers them), type the value, then ✓. Each one shows on the model in its own colour.</p>
`,
    ru: `
<p>Вкладка <b>Расчёт</b> панели команд рассчитывает детали и сборки прямо на точной модели: сетку строить не нужно. Переключатель слева выбирает <b>Прочность</b> (напряжения, перемещения и колебания), <b>Тепловой</b> расчёт (температуры и тепловые потоки) или <b>Течение</b> (жидкость или газ через деталь); у каждого свои исследования, которые вкладка <b>Исследование</b> левой панели показывает с их настройкой и результатами. Любое закрепление, нагрузка, источник тепла или охлаждение добавляется одинаково: выберите его на панели, щёлкните грани на модели (рёбра или точки, где панель это предлагает), введите значение и нажмите ✓. Каждое из них показано на модели своим цветом.</p>
`,
  },
  {
    id: "structural", group: "analysis", title: ["Structural analysis", "Прочностной расчёт"],
    en: `
<p><b>Structural analysis</b> (a part or an assembly, <b>Simulation</b> tab): a static study of the model as it is, with no mesh to make.</p>
${fig("sim-setup", "A support on the end, a force on the top face, Solve: the stress in colour")}
${tryIt("sim:new", "Start a structural study")}
<h3>Set up and solve</h3>
<ul class="hp-pts">
<li><b>New study</b>, then <b>Material</b>: it needs an elastic modulus and Poisson's ratio. <b>In this study</b> under Material picks another material for one study only; the part keeps its own.</li>
<li><b>Supports</b>: <b>Fixed support</b>, <b>Sliding</b>, <b>Hinge</b> (round faces) and <b>Fixed in directions</b>. Click faces on the model, then ✓.<ul class="hp-sub">
<li>A <b>Fixed support</b> and <b>Fixed in directions</b> can also hold edges or corner points (<b>Holds</b>). The stress right at such a support is a singularity: read it a little away from it.</li>
</ul></li>
<li><b>Loads</b>: <b>Force</b>, <b>Pressure</b>, <b>Moment</b> and <b>Gravity</b>.<ul class="hp-sub">
<li>A <b>Force</b> can act on edges (spread over their length) or corner points: pick <b>Edges</b> or <b>Points</b> under <b>Acts on</b>.</li>
<li>A value may be an expression with a unit or a global variable (<code>2 kN</code>, <code>3 * F</code>); it then follows the variable.</li>
</ul></li>
<li><b>Solve</b> runs passes of rising accuracy.<ul class="hp-sub">
<li><b>Passes</b> in the Study tab: up to six. The first three refine the whole part, later ones only where the estimated error is highest.</li>
<li>They stop early once the strain energy and the largest displacement both change by less than <b>Stop at energy change</b>.</li>
<li>The plot shows the von Mises stress or the displacement, on the deformed shape if you like.</li>
<li>The <b>Study</b> tab gives the largest values, the safety factor against yield and the reaction at each support.</li>
</ul></li>
<li><b>Probe</b> in the legend pins the value at each point you click on the plot. Probes are kept with the study, read again after every solve and listed in the Study tab; <b>Export CSV</b> saves them.</li>
<li><b>Estimated error</b>: how far the result still is from the exact answer, from how the passes converge, with a chart of the passes. The <b>Error estimate</b> plot shows where it sits.</li>
<li><b>Hot spots</b> lists the highest stress peaks; click one to label it on the plot.<ul class="hp-sub">
<li>A peak at a sharp inside corner or a point load that keeps rising with every pass is marked ⚠ as a <b>stress singularity</b>: its value depends on the accuracy, not on the part.</li>
<li>The safety factor then uses the highest stress away from such points.</li>
</ul></li>
<li><b>Out of date</b>: results go out of date when the model, the material or the study changes; Solve again.</li>
<li><b>Saved results</b> at the end of the Study tab: results of every kind of study, flow and topology too, are saved with the part or assembly, so opening it again shows them without solving. The section says when the study was solved and how much of the file its results take. <b>Delete results</b> lets them go. To save the studies without results, turn off <b>Settings ▸ Analysis ▸ Save results with the model</b>.</li>
<li><b>Report</b> saves the study, its supports and loads, the results with pictures of the current view and the convergence as a PDF or a web page.</li>
</ul>
${fig("sim-stress", "Von Mises stress of a bar held at one end, with its highest and lowest values")}
<h3>Natural frequencies</h3>
${tryIt("sim:newmodal", "Start a modal study")}
<ul class="hp-pts">
<li><b>Modal study</b> finds how the part vibrates on its own: its natural frequencies and mode shapes.<ul class="hp-sub">
<li>It takes supports only, no loads. With none the part is free, and its first six modes at 0 Hz are motions of the whole part.</li>
<li>Set how many modes to find, then Solve. The Study tab lists each mode's frequency and effective mass (the share of the mass that moves with it along X, Y and Z).</li>
<li>Click a mode to see its shape swing on the model. A mode shape has no scale: only the pattern of the motion is meaningful.</li>
</ul></li>
<li><b>Record GIF</b> in the legend saves the swing as an animation. Type an <b>Excitation</b> frequency (a motor speed such as 3000 rpm, or 50 Hz) to have the modes within 10 % of it marked as a resonance risk.</li>
<li><b>Find</b> ▸ <b>Modes in a frequency range</b> lists only the modes between two frequencies.</li>
<li><b>Add the effective masses up</b> shows how much of the mass the modes so far carry along each axis. <b>Speed</b> in the legend slows the swing down or speeds it up.</li>
</ul>
${fig("sim-modal", "The first bending mode of a bar held at one end")}
<h3>Buckling</h3>
${tryIt("sim:newbuckling", "Start a buckling study")}
<ul class="hp-pts">
<li><b>Buckling study</b> finds by how much the loads can grow before a slender part gives way sideways: a column under a push, a thin wall, a long strut.<ul class="hp-sub">
<li>Set supports and loads as in a static study, type how many <b>Shapes</b> to find, then Solve.</li>
<li>The <b>load factor</b> multiplies all the loads together. Above 1 the model holds them; under 1 it buckles before they are reached.</li>
<li>Click a row to see its shape on the model. A buckling shape has no scale: only its form is meaningful.</li>
<li>Loads that only pull give no shapes; the Study tab then says what the factor would be with the loads turned round.</li>
</ul></li>
<li><b>Limits</b>: this is linear buckling of the perfect shape. A real part, never quite straight or evenly loaded, gives way earlier, so keep a margin, and check the stress with a static study too.<ul class="hp-sub">
<li>It takes no temperature load, load cases, inertia relief, local accuracy or 3D-print settings.</li>
<li>Contact pairs of an assembly are taken as sliding.</li>
</ul></li>
</ul>
<h3>Fatigue</h3>
<ul class="hp-pts">
<li><b>Fatigue</b> in a static study says whether the part lasts when its loads are put on again and again. Tick <b>Check repeated loading</b>; the answer follows the static result without a new solve.<ul class="hp-sub">
<li><b>Each cycle</b>: <i>Fully reversed</i> turns the loads round, <i>Zero to full</i> takes them off, <i>Share to full</i> lets them fall to the <b>Load ratio</b>.</li>
<li><b>S-N curve</b>: <i>Steel estimate</i> works from the material's tensile strength (Shigley's Mechanical Engineering Design, 6-7 and 6-8), <i>EN 1993-1-9 detail</i> from a welded or plain steel detail's category, <i>Typed table</i> from your own rows of cycles and stress.</li>
<li><b>Mean stress</b> lowers the allowed swing when the loads do not turn round fully: by Goodman (safe), Gerber (closer to tests on ductile metals) or not at all.</li>
<li><b>Stress factor</b> multiplies the stresses for a notch, a rough surface or a weld the model does not show. <b>Life needed</b> is how many cycles the part must last.</li>
</ul></li>
<li>The results give the <b>Cycles to failure</b> at the worst point, the <b>Safety factor</b> (how many times the loads could grow and still last the cycles needed) and the <b>Life used</b>. The legend can colour the model by the fatigue safety factor.</li>
<li><b>Limits</b>: a fatigue life is an estimate, and test lives scatter by a factor of several.<ul class="hp-sub">
<li>It covers one set of loads repeated at constant size, not a history of different ones.</li>
<li>It reads the von Mises stress and takes its steady part as tension.</li>
<li>The steel estimate is for steels only; for other metals type a table from the material's data sheet.</li>
<li>It is not offered for parts printed with infill.</li>
</ul></li>
</ul>
<h3>More loads and supports</h3>
<ul class="hp-pts">
<li><b>Elastic support</b> rests faces on springs: a stiffness per area along the normal and in the face.</li>
<li><b>Enforced displacement</b> moves faces, edges or points by a distance along X, Y or Z. It is a load by itself, no force needed.</li>
<li><b>Centrifugal load</b> spins the part about a world axis, or the axis of a clicked round face, at a speed in rpm.</li>
<li><b>Torque</b> turns round faces about their axis: cylinders, cones and the fillets round a shaft.</li>
<li><b>Bearing load</b> presses a force onto the half of a hole or shaft that faces it.</li>
<li><b>Hydrostatic pressure</b> is a fluid of a given density pressing on the faces below its surface, more with depth.</li>
<li><b>Remote load</b> is a force and a moment at a point (typed, or picked on the model), carried to the picked faces as if the point were joined to them.</li>
<li><b>Path</b> in the legend takes two clicks on the plot and charts the result along the line between them, through the part, with a CSV export.</li>
<li><b>Section plane</b>: with one on, the cut face shows the result inside the part, on the same scale as the plot.</li>
<li><b>Inertia relief</b> under Supports solves a part that nothing holds, such as one in flight or afloat: the loads are balanced by its own inertia.</li>
<li><b>Load cases</b> in the Study tab solve different sets of the loads in one go; the results show one case or the envelope, the highest values of them all.</li>
</ul>
<h3>Accuracy and assemblies</h3>
<ul class="hp-pts">
<li><b>Local accuracy</b> (levels 1 to 3) makes the solution start finer at picked faces, such as a fillet or a hole where the stress peaks.</li>
<li><b>Several bodies</b>: a part of several bodies is analysed <b>bonded</b>, joined wherever they touch. A body with its own material (<b>Material…</b> on the body in the Features tree) keeps it; bodies that touch nothing must be joined or deleted first.</li>
<li><b>Assemblies</b> have the same Simulation tab. Every shown component is analysed with its part's material; components that touch, or come within the <b>Gap tolerance</b> (0.1 mm unless changed), are joined.</li>
<li><b>Components</b> in the Study tab: click a component's material to give it another one for the study (<b>No material</b> goes back to the part's), or untick it to leave it out. A left-out component stays in view as a ghost.</li>
<li><b>Rigid</b> beside a component makes it move as a body: it does not deform and shows no stress, but its mass counts and it passes loads on (a motor on a bracket, a stiff fixture).</li>
<li><b>Bolts</b>: a toolbox screw is analysed as a beam between the face under its head and its nut or tapped hole, with its washers.<ul class="hp-sub">
<li>The <b>Bolts</b> list gives each a property class and a preload: a tension in N, or a tightening torque in N·m.</li>
<li>The results list every bolt's tension, shear and safety factor against the proof stress of its class.</li>
<li>Clamped parts stay joined where they touch unless their connection is Sliding or Not joined; a preload needs them joined.</li>
</ul></li>
<li><b>Weld</b> joins two components along edges of one that lie on the other: click the edges and type the throat. The results give each weld's force, largest force per length and stress over the throat. Set the welded pair to Sliding or Not joined, so the weld carries the load.</li>
<li><b>Spot weld</b>: points clicked on a face and a diameter. Each spot joins that component to the one behind it; the results give the number of spots, the largest force of one and its stress.</li>
<li><b>Adhesive</b> (a connection type) joins two components through an elastic layer with a thickness and an elastic modulus. Modelled apart, set the gap tolerance to at least the layer's thickness.</li>
<li><b>Mates</b>: a pair joined by a hinge or concentric mate is pointed out under the Connections table; <b>Make sliding</b> lets them turn on each other.</li>
<li><b>Connector</b> ties two sets of faces together, each side moving as a whole: rigid, or a spring with a stiffness along X, Y and Z (in a part or an assembly; the faces need not touch); the results give the force and moment it passes on and how far a spring gave.</li>
<li><b>Mass</b> spreads a mass in kg over faces: it weighs under gravity and spinning and lowers the natural frequencies of a modal study.</li>
<li><b>Find connections</b> lists the touching pairs under <b>Connections</b> before anything is solved, with their contact areas and gaps.<ul class="hp-sub">
<li>Click a row to see the contact on the model: orange on the first component, blue on the second.</li>
<li>Each pair is <b>Bonded</b>, <b>Sliding</b> (free to slide along the joint), <b>Contact</b> or <b>Not joined</b>. <b>All shown</b> sets every listed pair at once; a long list can be narrowed to a component or a type.</li>
</ul></li>
<li><b>Contact</b> lets two components press on each other without sticking.<ul class="hp-sub">
<li>Where the loads pull them apart they open; a gap up to the gap tolerance closes before they press.</li>
<li>After a static solve the row gives how much of the face touches, the largest opening and the highest pressure.</li>
<li><b>Friction μ</b> in the row holds the faces until the side load passes μ times the pressure, then they slip (0 = no friction). The row says how much of the face is stuck; the legend's <b>Contact state</b> shows where.</li>
<li>A modal study takes the pair as sliding.</li>
</ul></li>
<li><b>Connection forces</b>: after a static solve each row also shows the force the first component passes to the second and its moment about the centre of the contact.</li>
<li><b>Results by component</b>: every component with its highest stress, displacement and lowest safety factor. Click a row to see that component alone, on its own scale.<ul class="hp-sub">
<li>An exploded view moves the plot apart with the components; a component hidden by Isolate is left out, and a see-through one is shown as itself.</li>
<li>A component that nothing holds is named.</li>
</ul></li>
<li><b>Modal study</b> works on an assembly too: the components vibrate together through the same connections, bolts, welds, connectors and masses.</li>
</ul>
<h3>Working with results</h3>
<ul class="hp-pts">
<li><b>Compare</b> at the end of the results puts the result beside another study of the same kind, or beside this study before the last change.</li>
<li>⧉ next to the study's name makes a copy to try a change on; ✎ renames it.</li>
<li><b>Balance</b>: the results give the reactions in total and how far they are out of balance with the loads.</li>
<li><b>Show only a range of values</b> in the legend draws only the places at or beyond a value.</li>
<li><b>Export CSV</b> saves the hot spots and <b>Deformed shape as STL</b> the deformed shape.</li>
<li><b>Solve on change</b> under Accuracy solves again by itself after every change to the model or the study.</li>
<li><b>Memory</b>: hover the Unknowns of a pass for the memory it took. A pass that would need more than the memory there is is not started, and the results say so.</li>
</ul>
<h3>Temperature and reports</h3>
<ul class="hp-pts">
<li><b>Thermal stress</b>: <b>Loads ▸ Temperature</b> in a static study makes the model expand with heat.<ul class="hp-sub">
<li>One temperature everywhere, or the temperatures a thermal study of the same model finds (solved again with the static study).</li>
<li>The stress-free temperature is 20 °C unless you type another; the material needs a thermal expansion coefficient.</li>
<li>In an assembly each component expands by its own material: a steel part bolted to an aluminium one pushes on it as both warm.</li>
</ul></li>
<li><b>Reports</b> mark the highest and lowest value on every picture with an arrow and a label (dashed, "hidden from view", when the point is on the far side of the model), and a table under the picture gives each value and its X, Y, Z position.</li>
</ul>
`,
    ru: `
<p><b>Прочностной расчёт</b> (деталь или сборка, вкладка <b>Расчёт</b>): статическое исследование модели как есть, без построения сетки.</p>
${fig("sim-setup", "Заделка на торце, сила на верхней грани, «Рассчитать»: напряжения цветом")}
${tryIt("sim:new", "Начать прочностной расчёт")}
<h3>Настройка и расчёт</h3>
<ul class="hp-pts">
<li><b>Новое исследование</b>, затем <b>Материал</b>: нужны модуль упругости и коэффициент Пуассона. <b>В этом исследовании</b> в разделе «Материал» задаёт другой материал только для одного исследования; у детали остаётся свой.</li>
<li><b>Закрепления</b>: <b>Заделка</b>, <b>Скольжение</b>, <b>Шарнир</b> (круглые грани) и <b>По направлениям</b>. Укажите грани на модели и нажмите ✓.</li>
<li><b>Нагрузки</b>: <b>Сила</b>, <b>Давление</b>, <b>Момент</b> и <b>Сила тяжести</b>. Значение может быть выражением с единицей или глобальной переменной (<code>2 kN</code>, <code>3 * F</code>); тогда оно следует за переменной.</li>
<li><b>Сила</b> может действовать и на рёбра (распределяется по их длине) или на вершины: выберите <b>Рёбра</b> или <b>Точки</b> в списке <b>Приложена к</b>.</li>
<li><b>Заделка</b> и <b>По направлениям</b> так же могут удерживать рёбра или вершины (список <b>Удерживает</b>); напряжение прямо в таком закреплении сингулярно, поэтому смотрите его чуть в стороне.</li>
<li><b>Рассчитать</b> выполняет проходы с растущей точностью.<ul class="hp-sub">
<li><b>Проходы</b> на вкладке «Исследование»: до шести. Первые три уточняют всю деталь, следующие только там, где оценка погрешности наибольшая.</li>
<li>Расчёт останавливается раньше, когда и энергия деформации, и наибольшее перемещение меняются меньше, чем указано в поле <b>Остановить при изменении энергии</b>.</li>
<li>Эпюра показывает напряжение по Мизесу или перемещение, при желании на деформированной форме.</li>
<li>Вкладка <b>Исследование</b> даёт наибольшие значения, запас по текучести и реакцию каждого закрепления.</li>
</ul></li>
<li><b>Проба</b> в легенде закрепляет значение в каждой точке, по которой вы щёлкнете на эпюре. Пробы хранятся в исследовании, считываются после каждого расчёта и перечислены на вкладке; <b>Экспорт CSV</b> сохраняет их.</li>
<li><b>Оценка погрешности</b>: насколько результат ещё отличается от точного решения, по сходимости проходов, с графиком. Эпюра <b>«Оценка погрешности»</b> показывает, где она сосредоточена.</li>
<li><b>Опасные места</b>: наибольшие пики напряжения; щёлкните строку, чтобы подписать пик на эпюре.<ul class="hp-sub">
<li>Пик в остром внутреннем углу или под точечной нагрузкой, который растёт с каждым проходом, помечается ⚠ как <b>сингулярность</b>: его значение зависит от точности, а не от детали.</li>
<li>Запас прочности тогда считается по наибольшему напряжению вне таких точек.</li>
</ul></li>
<li><b>Устаревшие результаты</b>: при изменении модели, материала или исследования рассчитайте заново.</li>
<li><b>Сохранённые результаты</b> в конце вкладки исследования: результаты всех видов исследований, в том числе потока и топологии, сохраняются вместе с деталью или сборкой и видны при следующем открытии без расчёта. Там же указано, когда был расчёт и сколько места в файле занимают результаты. <b>Удалить результаты</b> убирает их. Чтобы сохранять исследования без результатов, выключите <b>Настройки ▸ Анализ ▸ Сохранять результаты вместе с моделью</b>.</li>
<li><b>Отчёт</b> сохраняет исследование, его закрепления и нагрузки, результаты с картинками текущего вида и сходимость в PDF или как веб-страницу.</li>
</ul>
${fig("sim-stress", "Напряжения по Мизесу в балке, закреплённой с одного конца, с наибольшим и наименьшим значением")}
<h3>Собственные частоты</h3>
${tryIt("sim:newmodal", "Начать модальный расчёт")}
<ul class="hp-pts">
<li><b>Модальное исследование</b> находит собственные колебания детали: частоты и формы.<ul class="hp-sub">
<li>Задаются только закрепления, нагрузок нет. Без закреплений деталь свободна, и первые шесть форм с частотой 0 Гц: движения детали целиком.</li>
<li>Укажите число форм и нажмите «Рассчитать». Для каждой формы показаны частота и эффективная масса (доля массы, движущаяся с формой вдоль X, Y и Z).</li>
<li>Щёлкните форму, чтобы увидеть её колебание. У формы нет масштаба: смысл имеет только картина движения.</li>
</ul></li>
<li><b>Записать GIF</b> в легенде сохраняет колебание как анимацию. Частота в поле <b>Возбуждение</b> (3000 rpm или 50 Hz) отмечает формы в пределах 10 % от неё как риск резонанса.</li>
<li><b>Найти</b> ▸ <b>Формы в диапазоне частот</b> оставляет только формы между двумя частотами.</li>
<li><b>Суммировать эффективные массы</b> показывает, какую долю массы по каждой оси набрали формы. <b>Скорость</b> в легенде замедляет или ускоряет колебание.</li>
</ul>
${fig("sim-modal", "Первая изгибная форма балки, закреплённой с одного конца")}
<h3>Устойчивость</h3>
${tryIt("sim:newbuckling", "Начать расчёт устойчивости")}
<ul class="hp-pts">
<li><b>Расчёт устойчивости</b> находит, во сколько раз могут вырасти нагрузки, прежде чем тонкая деталь выпучится: сжатая стойка, тонкая стенка, длинный подкос.<ul class="hp-sub">
<li>Задайте закрепления и нагрузки как в статическом исследовании, укажите число <b>форм</b> и нажмите «Рассчитать».</li>
<li><b>Коэффициент нагрузки</b> умножает все нагрузки сразу. Больше 1: модель их держит; меньше 1: она теряет устойчивость раньше.</li>
<li>Щёлкните строку, чтобы увидеть форму на модели. У формы потери устойчивости нет масштаба: смысл имеет только её вид.</li>
<li>Нагрузки, которые только растягивают, форм не дают; тогда показан коэффициент для нагрузок обратного направления.</li>
</ul></li>
<li><b>Ограничения</b>: это линейный расчёт идеальной формы. Реальная деталь, не совсем прямая и нагруженная неравномерно, сдаёт раньше: оставляйте запас и проверяйте напряжения статическим исследованием.<ul class="hp-sub">
<li>Не учитываются температурная нагрузка, случаи нагружения, инерционная разгрузка, местная точность и параметры 3D-печати.</li>
<li>Контактные пары сборки считаются скользящими.</li>
</ul></li>
</ul>
<h3>Усталость</h3>
<ul class="hp-pts">
<li><b>Усталость</b> в статическом исследовании показывает, выдержит ли деталь нагрузки, приложенные много раз. Отметьте <b>Проверять повторную нагрузку</b>; ответ следует из статического результата без нового расчёта.<ul class="hp-sub">
<li><b>Один цикл</b>: <i>Знакопеременный</i> меняет знак нагрузок, <i>От нуля до полной</i> снимает их, <i>От доли до полной</i> снижает до <b>коэффициента асимметрии</b>.</li>
<li><b>Кривая S-N</b>: <i>Оценка для стали</i> берётся по пределу прочности материала (Shigley's Mechanical Engineering Design, 6-7 и 6-8), <i>Деталь по EN 1993-1-9</i> по категории сварной или несварной стальной детали, <i>Таблица вручную</i> по вашим строкам циклов и напряжений.</li>
<li><b>Среднее напряжение</b> снижает допустимый размах, когда нагрузки меняют знак не полностью: по Гудману (с запасом), по Герберу (ближе к испытаниям пластичных металлов) или без поправки.</li>
<li><b>Множитель напряжений</b> увеличивает напряжения из-за надреза, грубой поверхности или шва, которых нет в модели. <b>Нужный ресурс</b>: сколько циклов должна выдержать деталь.</li>
</ul></li>
<li>В результатах: <b>Циклов до разрушения</b> в худшей точке, <b>Запас прочности</b> (во сколько раз можно увеличить нагрузки, чтобы деталь всё ещё выдержала нужное число циклов) и <b>Израсходовано ресурса</b>. В легенде модель можно раскрасить по запасу по усталости.</li>
<li><b>Ограничения</b>: усталостный ресурс является оценкой, результаты испытаний расходятся в несколько раз.<ul class="hp-sub">
<li>Учитывается один набор нагрузок постоянной величины, а не история разных.</li>
<li>Берётся напряжение по Мизесу, его постоянная часть считается растяжением.</li>
<li>Оценка для стали годится только для сталей; для других металлов введите таблицу из паспорта материала.</li>
<li>Для деталей, напечатанных с заполнением, проверка недоступна.</li>
</ul></li>
</ul>
<h3>Другие нагрузки и закрепления</h3>
<ul class="hp-pts">
<li><b>Упругое закрепление</b> опирает грани на пружины: жёсткость на единицу площади по нормали и в плоскости грани.</li>
<li><b>Заданное перемещение</b> сдвигает грани, рёбра или точки на расстояние по X, Y или Z. Это само по себе нагрузка, сила не нужна.</li>
<li><b>Центробежная нагрузка</b> вращает деталь вокруг мировой оси или оси выбранной круглой грани со скоростью в об/мин.</li>
<li><b>Крутящий момент</b> вращает круглые грани вокруг их оси: цилиндры, конусы и скругления вала.</li>
<li><b>Подшипниковая нагрузка</b> прижимает силу к обращённой к ней половине отверстия или вала.</li>
<li><b>Гидростатическое давление</b>: жидкость данной плотности давит на грани ниже своей поверхности, с глубиной сильнее.</li>
<li><b>Удалённая нагрузка</b> задаёт силу и момент в точке (введённой или указанной на модели), которые передаются на выбранные грани, как будто точка жёстко связана с ними.</li>
<li><b>Путь</b> в легенде: два щелчка по эпюре, и результат показывается графиком вдоль линии между точками, в том числе внутри детали, с экспортом в CSV.</li>
<li><b>Плоскость сечения</b>: срез показывает результат внутри детали в той же шкале, что и эпюра.</li>
<li><b>Инерционная разгрузка</b> в разделе закреплений рассчитывает деталь, которую ничто не удерживает (в полёте, на плаву): нагрузки уравновешиваются её инерцией.</li>
<li><b>Случаи нагружения</b> на вкладке расчёта позволяют за один расчёт получить разные наборы нагрузок; в результатах показан один случай или огибающая, то есть наибольшие значения по всем.</li>
</ul>
<h3>Точность и сборки</h3>
<ul class="hp-pts">
<li><b>Местная точность</b> (уровни от 1 до 3) сразу делает расчёт точнее у выбранных граней, например у скругления или отверстия.</li>
<li><b>Несколько тел</b>: деталь из нескольких тел рассчитывается как <b>связанная</b>, тела соединены там, где касаются. Тело с собственным материалом (<b>Материал…</b> на теле в дереве) сохраняет его; тела, которые ничего не касаются, сначала соедините или удалите.</li>
<li><b>Сборки</b>: та же вкладка «Расчёт». Каждый показанный компонент берёт материал своей детали; компоненты, которые касаются или ближе <b>допуска на зазор</b> (0,1 мм), соединяются.</li>
<li><b>Компоненты</b> на вкладке исследования: щёлкните материал компонента, чтобы задать другой для этого исследования (<b>Без материала</b> возвращает материал детали), или снимите флажок, чтобы исключить его: он остаётся на виде полупрозрачным.</li>
<li><b>Жёсткий</b> рядом с компонентом: он движется как твёрдое тело, не деформируется и не показывает напряжений, но его масса учитывается и он передаёт нагрузки (двигатель на кронштейне, жёсткая оснастка).</li>
<li><b>Болты</b>: винт из библиотеки рассчитывается как балка между гранью под головкой и гайкой или резьбовым отверстием, вместе с шайбами.<ul class="hp-sub">
<li>В списке <b>Болты</b> каждому задаются класс прочности и затяжка: усилие в Н или момент затяжки в Н·м.</li>
<li>В результатах для каждого болта даны растяжение, срез и запас относительно пробного напряжения его класса.</li>
<li>Стянутые детали соединены в местах касания, пока соединению не задано «Скольжение» или «Не соединены»; для затяжки они должны быть соединены.</li>
</ul></li>
<li><b>Сварной шов</b> соединяет два компонента вдоль кромок одного, лежащих на другом: щёлкните кромки и введите расчётную высоту. В результатах: усилие, наибольшее усилие на единицу длины и напряжение. Задайте паре «Скольжение» или «Не соединены», чтобы нагрузку нёс шов.</li>
<li><b>Точечная сварка</b>: точки на грани и диаметр. Каждая точка соединяет этот компонент с лежащим за ним; в результатах число точек, наибольшее усилие на одну и её напряжение.</li>
<li><b>Клей</b> (тип соединения) соединяет два компонента через упругий слой с толщиной и модулем упругости. Если компоненты смоделированы с зазором, задайте допуск зазора не меньше толщины слоя.</li>
<li><b>Сопряжения</b>: пара, соединённая сопряжением «Шарнир» или «Концентрично», отмечается под таблицей соединений; <b>Сделать скользящим</b> позволяет им поворачиваться.</li>
<li><b>Соединитель</b> связывает два набора граней, каждая сторона движется как целое: жёстко или через пружину с жёсткостью по X, Y и Z (в детали или сборке; грани могут не касаться); в результатах показаны передаваемые им сила и момент и деформация пружины.</li>
<li><b>Масса</b> распределяет массу в кг по граням: она даёт вес при силе тяжести и вращении и понижает собственные частоты.</li>
<li><b>Найти соединения</b> перечисляет касающиеся пары в разделе <b>Соединения</b> ещё до расчёта, с площадями контакта и зазорами.<ul class="hp-sub">
<li>Щелчок по строке показывает контакт на модели: оранжевым на первом компоненте, синим на втором.</li>
<li>Пара бывает <b>жёсткой</b>, <b>скользящей</b>, <b>контактом</b> или <b>не соединённой</b>. <b>Все показанные</b> задаёт тип всем перечисленным парам; длинный список можно сузить до компонента или типа.</li>
</ul></li>
<li><b>Контакт</b> позволяет двум компонентам давить друг на друга, не слипаясь.<ul class="hp-sub">
<li>Там, где нагрузки их растягивают, они расходятся; зазор не больше допуска сначала закрывается.</li>
<li>После статического расчёта строка показывает долю касания, наибольшее раскрытие и наибольшее давление.</li>
<li><b>Коэффициент трения μ</b> в строке держит грани, пока боковая нагрузка не превысит μ, умноженное на давление, потом они скользят (0 — без трения). Строка показывает долю поверхности, которая держится; <b>Состояние контакта</b> в легенде показывает где.</li>
<li>Модальный расчёт считает такую пару скользящей.</li>
</ul></li>
<li><b>Силы в соединениях</b>: после статического расчёта в каждой строке показаны сила, которую первый компонент передаёт второму, и её момент относительно центра контакта.</li>
<li><b>Результаты по компонентам</b>: наибольшее напряжение, перемещение и наименьший запас каждого компонента. Щелчок по строке показывает только его, со своей шкалой.<ul class="hp-sub">
<li>Разнесённый вид раздвигает результаты вместе с компонентами; скрытый командой «Изолировать» компонент не показывается, прозрачный показывается сам по себе.</li>
<li>Компонент, который ничто не держит, называется по имени.</li>
</ul></li>
<li><b>Модальное исследование</b> работает и для сборки: компоненты колеблются вместе через те же соединения, болты, сварные швы, связи и массы.</li>
</ul>
<h3>Работа с результатами</h3>
<ul class="hp-pts">
<li><b>Сравнить</b> в конце результатов ставит результат рядом с другим исследованием того же вида или с этим исследованием до последнего изменения.</li>
<li>⧉ рядом с названием исследования делает копию, чтобы попробовать изменение; ✎ переименовывает его.</li>
<li><b>Равновесие</b>: в результатах даны реакции в сумме и невязка с нагрузками.</li>
<li><b>Показать только диапазон значений</b> в легенде рисует только места не ниже или не выше заданного значения.</li>
<li><b>Экспорт CSV</b> сохраняет горячие точки, а <b>Деформированная форма в STL</b> сохраняет деформированную форму.</li>
<li><b>Пересчитывать при изменении</b> в разделе «Точность» запускает расчёт сам после каждого изменения модели или исследования.</li>
<li><b>Память</b>: наведите указатель на число неизвестных прохода, чтобы увидеть занятую память. Проход, которому памяти не хватит, не запускается, и об этом сказано в результатах.</li>
</ul>
<h3>Температура и отчёты</h3>
<ul class="hp-pts">
<li><b>Температурные напряжения</b>: <b>Нагрузки ▸ Температура</b> в статическом исследовании заставляет модель расширяться от нагрева.<ul class="hp-sub">
<li>Одна температура везде или температуры теплового исследования той же модели (оно пересчитывается вместе со статическим).</li>
<li>Температура без напряжений 20 °C, если не задана другая; у материала должен быть коэффициент теплового расширения.</li>
<li>В сборке каждый компонент расширяется по своему материалу: стальная деталь, привинченная к алюминиевой, давит на неё при нагреве.</li>
</ul></li>
<li><b>Отчёты</b> отмечают на каждом снимке наибольшее и наименьшее значение стрелкой и подписью (штрихом и с пометкой «скрыто от взгляда», если точка на дальней стороне модели), а таблица под снимком даёт каждое значение и его положение X, Y, Z.</li>
</ul>
`,
  },
  {
    id: "thermal", group: "analysis", title: ["Thermal analysis", "Тепловой расчёт"],
    en: `
<p><b>Thermal analysis</b> (a part or an assembly): pick <b>Thermal</b> on the switch at the left of the Simulation tab, then <b>Thermal study</b>. It finds the temperatures and where the heat goes, steady or over time.</p>
${fig("thermal-plot", "A bar heated throughout, cooled by air on top and held at 40 °C at one end")}
${tryIt("sim:newthermal", "Start a thermal study")}
<h3>Heat and cooling</h3>
<ul class="hp-pts">
<li><b>Material</b>: it needs a thermal conductivity.</li>
<li><b>Heat sources</b>:<ul class="hp-sub">
<li><b>Heat power</b> on faces, or throughout a whole body or component.</li>
<li><b>Heat flux</b> on faces, and <b>Volume heat</b> in W/m³.</li>
</ul></li>
<li><b>Fixed temperature</b> holds faces at a temperature.</li>
<li><b>Convection</b>:<ul class="hp-sub">
<li>Presets for still and moving air and water.</li>
<li><b>Natural convection (worked out)</b> from each face's tilt, size and temperature.</li>
<li><b>Heatsink (thermal resistance)</b> in K/W.</li>
</ul></li>
<li><b>Forced air</b>: an air speed, or a fan's flow and the opening it blows through, and the direction.</li>
<li><b>Radiation</b> to the room, and <b>Radiation between faces</b>: two sets of faces trading heat, with the view factor found by rays.</li>
<li><b>Chassis wall</b>: faces bolted to a chassis, through a resistance or held at a temperature. <b>Insulated</b> faces let no heat cross.</li>
<li><b>All surfaces open to the air</b>: convection and radiation can take every open face at once.</li>
<li><b>Ambient</b> and <b>Enclosure</b> (open frame, vented or closed chassis) set the air around the model.</li>
<li><b>Add surroundings</b> under Cooling, in a study with no cooling yet: one click adds still air and radiation on every open surface.</li>
</ul>
<h3>Solve and read the results</h3>
<ul class="hp-pts">
<li><b>Solve</b> runs up to six passes; the later ones refine only where the temperatures still move.</li>
<li><b>Plots</b>: the temperature, the <b>Temperature rise</b> above ambient or the heat flux, with <b>Heat flow arrows</b> if you like.</li>
<li><b>Study tab</b>: the hottest and coolest points, the heat put in and what each cooling item takes away (<b>Export heat balance CSV</b>).</li>
<li><b>Probe</b>, <b>Path</b>, section planes and <b>Report</b> work as in structural studies.</li>
<li><b>Fast again</b>: when only powers or temperatures change, the next solve reuses the last one's work.</li>
</ul>
<h3>Materials and power cases</h3>
<ul class="hp-pts">
<li><b>Conductivity changes with temperature…</b> takes a table of temperatures and conductivities.</li>
<li><b>Conductivity differs by direction…</b> takes a conductivity along X, Y and Z (a laminate, a graphite pad).</li>
<li><b>Power cases</b> (two or more heat sources) solve several sets of the sources in one go; the results show the hottest of them all, or one case.</li>
</ul>
<h3>Warm-up over time</h3>
<ul class="hp-pts">
<li><b>Over time</b> on the bar makes a warm-up: the end time, how often to keep results and the start temperature. The material also needs a density and a specific heat.</li>
<li><b>Power profile</b>: a heat source can switch on later, run a duty cycle, follow a table or an <b>Expression of t</b>.</li>
<li><b>Time slider</b> and <b>Play</b> in the legend move the plot through the run; the GIF button records it.</li>
<li><b>Charts</b>: the hottest point, the components and the probes over time, the <b>Time to reach</b> a temperature, and the curves as CSV.</li>
</ul>
<h3>Assemblies and boards</h3>
<ul class="hp-pts">
<li><b>Contacts</b>: each component passes heat to the ones it touches. In the Connections table a contact is perfect, a <b>Pad or paste</b>, an <b>Air gap</b>, a <b>Bolted joint</b> (set by itself where toolbox screws clamp two parts) or a contact resistance.</li>
<li><b>Still air</b>: components that face each other across a gap up to <b>Air conducts across</b> (2 mm unless changed; 0 turns it off) pass heat through the air between them. Such pairs read <i>through still air</i>.</li>
<li><b>Circuit board</b> above the Components list picks the board. Give its copper layers (count, thickness, coverage); it then carries heat far better along the board than through it.</li>
<li><b>From Gerber files…</b> reads the board's copper cell by cell from its Gerber files.</li>
<li><b>Results</b>: every component's temperature and heat, and the heat and temperature step of each connection.</li>
<li><b>Thermal package</b> under the results saves the surface temperatures as a VTK file with a heat-source table, a picture and a manifest, in the layout a board design app writes.</li>
</ul>
${also("See also", [["thermal-maps", "Board thermal maps"], ["flow", "Flow analysis"], ["structural", "Structural analysis"]])}
`,
    ru: `
<p><b>Тепловой расчёт</b> (деталь или сборка): выберите <b>Тепловой</b> на переключателе слева на вкладке «Расчёт», затем <b>Тепловое исследование</b>. Он находит температуры и пути тепла, установившиеся или во времени.</p>
${fig("thermal-plot", "Брусок греется по всему объёму, сверху охлаждается воздухом, торец держится при 40 °C")}
${tryIt("sim:newthermal", "Начать тепловой расчёт")}
<h3>Тепло и охлаждение</h3>
<ul class="hp-pts">
<li><b>Материал</b>: нужна теплопроводность.</li>
<li><b>Источники тепла</b>:<ul class="hp-sub">
<li><b>Тепловая мощность</b> на гранях или во всём теле или компоненте.</li>
<li><b>Тепловой поток</b> на гранях и <b>Объёмное тепловыделение</b> в Вт/м³.</li>
</ul></li>
<li><b>Заданная температура</b> держит грани при температуре.</li>
<li><b>Конвекция</b>:<ul class="hp-sub">
<li>Готовые значения для неподвижного и движущегося воздуха и воды.</li>
<li><b>Естественная конвекция (расчёт)</b> по наклону, размеру и температуре каждой грани.</li>
<li><b>Радиатор (тепловое сопротивление)</b> в К/Вт.</li>
</ul></li>
<li><b>Обдув</b>: скорость воздуха или расход вентилятора и сечение, через которое он дует, и направление.</li>
<li><b>Излучение</b> в помещение и <b>Излучение между гранями</b>: два набора граней обмениваются теплом, коэффициент облучённости находится лучами.</li>
<li><b>Стенка шасси</b>: грани, прикреплённые к шасси, через сопротивление или при заданной температуре. Через грани с <b>Теплоизоляцией</b> тепло не проходит.</li>
<li><b>Все поверхности, открытые воздуху</b>: конвекция и излучение могут взять сразу все открытые грани.</li>
<li><b>Среда</b> и <b>Корпус</b> (открытая рама, шасси с вентиляцией или закрытое) задают воздух вокруг модели.</li>
<li><b>Добавить окружение</b> в разделе «Охлаждение», когда охлаждения ещё нет: один щелчок добавляет неподвижный воздух и излучение на всех открытых поверхностях.</li>
</ul>
<h3>Расчёт и результаты</h3>
<ul class="hp-pts">
<li><b>Рассчитать</b> выполняет до шести проходов; поздние уточняют только там, где температуры ещё меняются.</li>
<li><b>Эпюры</b>: температура, <b>Перегрев</b> над средой или тепловой поток, по желанию со <b>Стрелками теплового потока</b>.</li>
<li><b>Вкладка «Исследование»</b>: самые горячие и холодные точки, подведённое тепло и то, что уносит каждое охлаждение (<b>Экспорт теплового баланса в CSV</b>).</li>
<li><b>Проба</b>, <b>Путь</b>, сечения и <b>Отчёт</b> работают как в прочностном расчёте.</li>
<li><b>Быстрый повтор</b>: когда меняются только мощности или температуры, следующий расчёт использует работу предыдущего.</li>
</ul>
<h3>Материалы и режимы мощности</h3>
<ul class="hp-pts">
<li><b>Теплопроводность зависит от температуры…</b> принимает таблицу температур и теплопроводностей.</li>
<li><b>Теплопроводность разная по направлениям…</b> принимает теплопроводность вдоль X, Y и Z (слоистый материал, графитовая прокладка).</li>
<li><b>Режимы мощности</b> (два и более источника) рассчитывают несколько наборов источников за раз; результаты показывают наибольшее из всех или один режим.</li>
</ul>
<h3>Прогрев во времени</h3>
<ul class="hp-pts">
<li><b>Во времени</b> на панели делает расчёт прогрева: время окончания, как часто сохранять результаты и начальная температура. Материалу нужны ещё плотность и удельная теплоёмкость.</li>
<li><b>Режим источника</b>: он может включаться позже, работать циклами, следовать таблице или <b>Выражению от t</b>.</li>
<li><b>Ползунок времени</b> и <b>Воспроизвести</b> в легенде ведут картину по расчёту; кнопка GIF записывает её.</li>
<li><b>Графики</b>: самая горячая точка, компоненты и пробы во времени, <b>Время достижения</b> температуры и кривые в CSV.</li>
</ul>
<h3>Сборки и платы</h3>
<ul class="hp-pts">
<li><b>Контакты</b>: каждый компонент передаёт тепло тем, которых касается. В таблице соединений контакт бывает идеальным, <b>Прокладкой или пастой</b>, <b>Воздушным зазором</b>, <b>Болтовым соединением</b> (ставится само там, где винты из библиотеки стягивают две детали) или контактным сопротивлением.</li>
<li><b>Неподвижный воздух</b>: компоненты, обращённые друг к другу через зазор не шире <b>Воздух проводит через зазор до</b> (2 мм; 0 выключает), передают тепло через воздух между ними. Такие пары помечены <i>через неподвижный воздух</i>.</li>
<li><b>Печатная плата</b> над списком компонентов выбирает плату. Задайте её слои меди (число, толщину, заполнение): вдоль платы она проводит тепло гораздо лучше, чем поперёк.</li>
<li><b>Из файлов Gerber…</b> читает медь платы по ячейкам из её файлов Gerber.</li>
<li><b>Результаты</b>: температура и тепло каждого компонента, тепло и перепад температуры на каждом соединении.</li>
<li><b>Тепловой пакет</b> под результатами сохраняет температуры поверхности в файл VTK с таблицей источников тепла, снимком и описанием, в том виде, в каком его пишет программа проектирования плат.</li>
</ul>
${also("См. также", [["thermal-maps", "Тепловые карты плат"], ["flow", "Расчёт течения"], ["structural", "Прочностной расчёт"]])}
`,
  },
  {
    id: "flow", group: "analysis", title: ["Flow analysis", "Расчёт течения"],
    en: `
<p><b>Flow analysis</b> works out how a liquid or gas moves through a part or an assembly (a pipe, a valve body, a manifold, a case with a fan) and, if you like, the heat it carries. Pick <b>Flow</b> on the switch, then <b>New study</b>.</p>
${fig("flow-plots", "Speed on a cut plane and streamlines through a tube, with the results in the Study tab")}
${tryIt("sim:newflow", "Start a flow study")}
<h3>Set up the flow</h3>
<ul class="hp-pts">
<li><b>Fluid</b>: water, air, oils, or your own density and viscosity, in the Study tab.</li>
<li><b>Openings</b>: move the pointer over a hole the fluid goes through and it lights up; a click makes it an opening.<ul class="hp-sub">
<li>The first one is an <b>Inlet flow rate</b> (2 L/min, 0.5 m³/h, 10 CFM); <b>Inlet velocity</b> gives a speed instead.</li>
<li>The next ones are an <b>Outlet</b> open to the atmosphere (0 Pa), or at a pressure you type.</li>
<li>No lid needs modelling: the study closes each opening itself.</li>
</ul></li>
<li><b>Fan</b> blows in or out through a hole: type its highest pressure and its free flow, or pick a fan from the library. A Toolbox fan placed over a hole becomes that hole's fan by itself.</li>
<li><b>Grille</b> is a vent with a loss: type how open it is (60 %) or its K.</li>
<li><b>Air inside</b>: a closed case with no openings; click a wall to say which side the air is on.</li>
<li><b>Porous body</b> (a filter, a mesh) and <b>Rotating body</b> (an impeller, a shaft) turn one body of the model into that.</li>
</ul>
<h3>Check the region</h3>
<ul class="hp-pts">
<li>After every change the study checks that the openings close the fluid in. A red line shows a leak from an opening to the outside: open that hole too, or close the gap in the model.</li>
<li>Once closed, the Region line gives the fluid volume, and <b>Show region</b> draws it.</li>
<li>Cavities no opening reaches are left out, and an opening no other opening reaches is called a dead end.</li>
</ul>
<h3>Solve and read the results</h3>
<ul class="hp-pts">
<li><b>Solve</b> runs it; the status bar shows how far it is, with Stop.</li>
<li>The Study tab gives the <b>Pressure drop</b>, the flow through, the highest speed, laminar or turbulent with the Reynolds number, and per opening its flow, speed and pressure.</li>
<li><b>Grid level</b> under Accuracy trades time for detail: solve at two levels and see how much the numbers move.</li>
<li><b>Plots</b>: a <b>Cut plane</b> coloured by speed or pressure and <b>Streamlines</b> from the inlets. In the panel at the bottom right, <b>Square to</b> turns the plane and <b>Position</b> slides it (arrow keys for small steps).</li>
<li><b>Follow particles in the flow</b> (dust, sand, drops) shows where they go and which opening catches them.</li>
</ul>
<h3>Heat and time</h3>
<ul class="hp-pts">
<li><b>Solve the temperature too</b> adds heat: an inlet temperature and the walls at a temperature, a power or a heat flux. <b>Wall heat</b> sets them face by face.</li>
<li><b>Heat through the part…</b> makes a thermal study of the part tied to this flow; the two are solved together until they agree.</li>
<li><b>From thermal study</b> starts a flow of air around a thermal study's model, with its walls at that study's temperatures.</li>
<li><b>Step the flow in time</b> solves it over time. An inlet can pulse as a <b>Sine wave</b> or an <b>Expression of t</b>; the plots then play over time.</li>
</ul>
${also("See also", [["tunnel", "Wind tunnel"], ["thermal", "Thermal analysis"], ["accuracy", "Accuracy and verification"]])}
`,
    ru: `
<p><b>Расчёт течения</b> показывает, как жидкость или газ проходят через деталь или сборку (трубу, корпус клапана, коллектор, корпус с вентилятором), и, если нужно, какое тепло они уносят. Выберите <b>Течение</b> на переключателе, затем <b>Новое исследование</b>.</p>
${fig("flow-plots", "Скорость на секущей плоскости и линии тока через трубу, результаты на вкладке «Исследование»")}
${tryIt("sim:newflow", "Начать расчёт течения")}
<h3>Задайте течение</h3>
<ul class="hp-pts">
<li><b>Жидкость</b>: вода, воздух, масла или свои плотность и вязкость, на вкладке «Исследование».</li>
<li><b>Проёмы</b>: наведите указатель на отверстие, через которое идёт поток, и оно подсветится; щелчок делает его проёмом.<ul class="hp-sub">
<li>Первый становится <b>расходом на входе</b> (2 L/min, 0.5 m³/h, 10 CFM); <b>Скорость на входе</b> задаёт вместо него скорость.</li>
<li>Следующие становятся <b>выходом</b>, открытым в атмосферу (0 Pa), или с введённым давлением.</li>
<li>Крышки моделировать не нужно: расчёт сам закрывает каждый проём.</li>
</ul></li>
<li><b>Вентилятор</b> дует внутрь или наружу через отверстие: введите его наибольшее давление и свободный расход или выберите вентилятор из библиотеки. Вентилятор из Toolbox над отверстием сам становится вентилятором этого отверстия.</li>
<li><b>Решётка</b> — проём с потерями: введите, насколько он открыт (60 %), или его K.</li>
<li><b>Воздух внутри</b>: закрытый корпус без проёмов; щёлкните по стенке, чтобы указать, с какой стороны воздух.</li>
<li><b>Пористое тело</b> (фильтр, сетка) и <b>Вращающееся тело</b> (крыльчатка, вал) делают таким одно тело модели.</li>
</ul>
<h3>Проверьте область</h3>
<ul class="hp-pts">
<li>После каждого изменения расчёт проверяет, что проёмы замыкают поток. Красная линия показывает утечку от проёма наружу: откройте и это отверстие или закройте щель в модели.</li>
<li>Когда область замкнута, строка «Область» показывает объём жидкости, а <b>Показать область</b> рисует её.</li>
<li>Полости, до которых не доходит ни один проём, не учитываются, а проём, до которого не доходит ни один другой, называется тупиком.</li>
</ul>
<h3>Рассчитайте и прочитайте результаты</h3>
<ul class="hp-pts">
<li><b>Рассчитать</b> запускает расчёт; строка состояния показывает ход и кнопку «Стоп».</li>
<li>Вкладка «Исследование» даёт <b>потерю давления</b>, расход, наибольшую скорость, режим (ламинарный или турбулентный, с числом Рейнольдса) и для каждого проёма расход, скорость и давление.</li>
<li><b>Уровень сетки</b> в разделе «Точность» меняет время на подробность: рассчитайте на двух уровнях и посмотрите, насколько меняются числа.</li>
<li><b>Картины</b>: <b>Секущая плоскость</b>, окрашенная по скорости или давлению, и <b>Линии тока</b> от входов. На панели справа внизу <b>Поперёк оси</b> поворачивает плоскость, а <b>Положение</b> двигает её (стрелки на клавиатуре — малыми шагами).</li>
<li><b>Следить за частицами в потоке</b> (пыль, песок, капли) показывает, куда они летят и какой проём их ловит.</li>
</ul>
<h3>Тепло и время</h3>
<ul class="hp-pts">
<li><b>Считать и температуру</b> добавляет тепло: температуру на входе и стенки с температурой, мощностью или тепловым потоком. <b>Тепло стенок</b> задаёт их по граням.</li>
<li><b>Теплопроводность детали…</b> делает тепловой расчёт детали, связанный с этим течением; оба считаются вместе, пока не сойдутся.</li>
<li><b>Из теплового расчёта</b> начинает течение воздуха вокруг модели теплового расчёта, стенки берут его температуры.</li>
<li><b>Считать поток во времени</b> решает его во времени. Вход может пульсировать как <b>Синусоида</b> или <b>Выражение от t</b>; картины тогда проигрываются во времени.</li>
</ul>
${also("См. также", [["tunnel", "Аэродинамическая труба"], ["thermal", "Тепловой расчёт"], ["accuracy", "Точность и проверка"]])}
`,
  },
  {
    id: "tunnel", group: "analysis", title: ["Wind tunnel", "Аэродинамическая труба"],
    en: `
<p><b>Wind tunnel</b> blows air over a part or an assembly and gives the forces on it: a car body, a wing, a casing in a stream. Pick <b>Flow</b> on the switch, then <b>Wind tunnel</b>.</p>
${fig("tunnel-plot", "A block in the wind tunnel: speed around it on a cut plane, streamlines, and the forces in the Study tab")}
${tryIt("sim:newtunnel", "Start a wind tunnel")}
<h3>Set up the wind</h3>
<ul class="hp-pts">
<li><b>Speed</b> (10 m/s, 100 km/h, 60 mph) and the axis it <b>Blows towards</b>. A green arrow shows the wind, and the Study tab shows the Reynolds and Mach numbers.</li>
<li><b>Angle of attack</b> tilts the wind up and <b>Side-slip angle</b> turns it sideways, up to 45° each; drag is counted along the wind itself.</li>
<li><b>Boundary layer</b>: <b>Fully turbulent</b> (the default) suits rough or dirty surfaces; <b>Free transition</b> lets the layer start laminar and turn turbulent where the flow makes it, as on a smooth wing. It takes the <b>Air turbulence</b> of the oncoming air in per cent and needs grid level 7. <b>On the model ▸ Boundary layer</b> then colours the laminar and the turbulent surface.</li>
<li><b>Ground</b> puts a floor at the model's lowest point: fixed like a tunnel floor, or moving with the wind like a road under a car.</li>
<li><b>Up</b> is the direction lift is counted along.</li>
<li><b>Symmetry plane</b>: when the model and the flow are the same on both sides of a plane along the wind, only half is solved, in about half the time; forces are given for the whole model.</li>
</ul>
<h3>Size the tunnel</h3>
<ul class="hp-pts">
<li><b>Show tunnel</b> zooms out to the box drawn round the model. Its room ahead, behind, to the sides and above is typed in model lengths.</li>
<li><b>Blockage</b> above 3 % warns that the walls squeeze the flow: make the tunnel larger.</li>
<li><b>Reference values</b>: the area and length the coefficients use. Left empty, they are the frontal area and the length along the wind.</li>
<li><b>Moments about</b>: the middle of the model, the origin or a typed point (a quarter of the chord for a wing). Changing it needs no new solve.</li>
</ul>
<h3>Read the results</h3>
<ul class="hp-pts">
<li><b>Drag</b>, <b>Lift</b> and <b>Side force</b> with Cd, Cl and Cs, the roll, yaw and pitch moments, and the share of drag that comes from pressure. <b>In the model's axes</b> unfolds them along X, Y and Z.</li>
<li><b>By body</b>: the forces on each body of a model of several (a wing and its flap).</li>
<li><b>On the model</b> colours the surface by the <b>pressure coefficient</b> Cp, the <b>wall shear</b> or, for a turbulent flow, y⁺ of the wall cells.</li>
<li>When the wake sheds and never settles, forces are means over the last iterations, and the Study tab says how much Cd swings.</li>
</ul>
<h3>Sweeps and time</h3>
<ul class="hp-pts">
<li><b>Sweep</b> solves up to 25 runs with the angle of attack, the side-slip angle or the speed going from a first to a last value, and gives a table and a chart of Cd, Cl, Cs and Cm (CSV too).</li>
<li><b>Step the flow in time</b> follows a shedding wake: the forces over time, the Strouhal number, and plots that play or save as a GIF.</li>
</ul>
${also("See also", [["flow", "Flow analysis"], ["accuracy", "Accuracy and verification"]])}
`,
    ru: `
<p><b>Аэротруба</b> обдувает деталь или сборку воздухом и даёт силы на неё: кузов автомобиля, крыло, корпус в потоке. Выберите <b>Течение</b> на переключателе, затем <b>Аэротруба</b>.</p>
${fig("tunnel-plot", "Блок в аэротрубе: скорость вокруг него на секущей плоскости, линии тока и силы на вкладке «Исследование»")}
${tryIt("sim:newtunnel", "Начать расчёт в аэротрубе")}
<h3>Задайте ветер</h3>
<ul class="hp-pts">
<li><b>Скорость</b> (10 m/s, 100 km/h, 60 mph) и ось, в сторону которой ветер <b>дует</b>. Ветер показывает зелёная стрелка, а вкладка «Исследование» — числа Рейнольдса и Маха.</li>
<li><b>Угол атаки</b> наклоняет ветер вверх, <b>Угол скольжения</b> поворачивает его вбок, каждый до 45°; сопротивление считается вдоль самого ветра.</li>
<li><b>Пограничный слой</b>: <b>Полностью турбулентный</b> (по умолчанию) подходит шероховатым или грязным поверхностям; <b>Свободный переход</b> даёт слою начаться ламинарным и стать турбулентным там, где это вызывает поток, как на гладком крыле. Он берёт <b>Турбулентность воздуха</b> набегающего потока в процентах и требует уровень сетки 7. <b>На модели ▸ Пограничный слой</b> после расчёта раскрашивает ламинарную и турбулентную поверхность.</li>
<li><b>Земля</b> ставит пол у нижней точки модели: неподвижный, как пол трубы, или движущийся с ветром, как дорога под автомобилем.</li>
<li><b>Вверх</b> — направление, вдоль которого считается подъёмная сила.</li>
<li><b>Плоскость симметрии</b>: когда модель и поток одинаковы по обе стороны плоскости вдоль ветра, считается только половина, примерно вдвое быстрее; силы даются для всей модели.</li>
</ul>
<h3>Размер трубы</h3>
<ul class="hp-pts">
<li><b>Показать трубу</b> отдаляет вид до бокса вокруг модели. Место спереди, сзади, по бокам и сверху вводится в длинах модели.</li>
<li><b>Загромождение</b> выше 3 % предупреждает, что стенки сжимают поток: увеличьте трубу.</li>
<li><b>Характерные величины</b>: площадь и длина для коэффициентов. Пустые поля означают лобовую площадь и длину вдоль ветра.</li>
<li><b>Моменты относительно</b>: середина модели, начало координат или введённая точка (для крыла — четверть хорды). Менять её можно без нового расчёта.</li>
</ul>
<h3>Результаты</h3>
<ul class="hp-pts">
<li><b>Сопротивление</b>, <b>Подъёмная сила</b> и <b>Боковая сила</b> с Cd, Cl и Cs, моменты крена, рыскания и тангажа и доля сопротивления от давления. <b>В осях модели</b> раскладывает их по X, Y и Z.</li>
<li><b>По телам</b>: силы на каждом теле модели из нескольких тел (крыло и закрылок).</li>
<li><b>На модели</b> окрашивает поверхность по <b>коэффициенту давления</b> Cp, <b>трению на стенке</b> или, для турбулентного течения, по y⁺ ячеек у стенки.</li>
<li>Когда след срывается вихрями и не устанавливается, силы усреднены по последним итерациям, а вкладка показывает размах Cd.</li>
</ul>
<h3>Серии и время</h3>
<ul class="hp-pts">
<li><b>Серия расчётов</b> решает до 25 расчётов, меняя угол атаки, угол скольжения или скорость от первого значения до последнего, и даёт таблицу и график Cd, Cl, Cs и Cm (и CSV).</li>
<li><b>Считать поток во времени</b> следит за срывающимся следом: силы во времени, число Струхаля и картины, которые проигрываются или сохраняются в GIF.</li>
</ul>
${also("См. также", [["flow", "Расчёт течения"], ["accuracy", "Точность и проверка"]])}
`,
  },
  {
    id: "thermal-maps", group: "analysis", title: ["Board thermal maps", "Тепловые карты плат"],
    en: `
<p>A <b>board thermal map</b> shows the temperatures a board's design app worked out, on the board's own 3D model. Open the board's STEP together with its thermal package (a <code translate="no">…-thermal.json</code> manifest, a <code translate="no">.vtu</code> temperature file and a heat-source table, loose or zipped), or use <b>File ▸ Add thermal map…</b> on the open STEP.</p>
${fig("thermal-map", "A board's thermal package drawn on its STEP, with the parts list in the Thermal tab")}
<h3>Open a map</h3>
<ul class="hp-pts">
<li>A plain <code translate="no">.vtu</code> from another tool, or a heat-source CSV alone, opens too.</li>
<li>A STEP that looks like a circuit board offers <b>Add thermal map…</b> in the status bar.</li>
</ul>
<h3>Read the map</h3>
<ul class="hp-pts">
<li><b>Thermal tab</b> of the left panel: the problems (parts over their limit, electrolytic capacitors beside hot parts) and every part with its power, temperature, limit, margin and capacitor life (<b>Export CSV</b>).</li>
<li><b>Hover</b> a part for its values; <b>double-click</b> it, in the list or on the model, to show it alone (Esc shows all again).</li>
<li><b>Probe</b> pins values. The legend sets the palette and the range.</li>
<li><b>Clip at a temperature</b> shows only what is hotter (or <b>Cooler than</b>) a value; a section plane shows the temperatures along its cut.</li>
<li><b>Colour the model's faces</b> paints the STEP's own surfaces.</li>
</ul>
<h3>Thermal bar</h3>
<ul class="hp-pts">
<li><b>Board layers</b> lays the board's Gerber copper and silkscreen under the temperatures.</li>
<li><b>Another map</b> adds a second package to compare: A, B or the change B − A (B flips between them).</li>
<li><b>Save picture</b> and <b>Report</b> keep the map with its colour scale.</li>
<li>The PCB view can show the board's temperatures under its layers.</li>
</ul>
<h3>Simulate the board yourself</h3>
<ul class="hp-pts">
<li><b>Simulate</b> makes an assembly with a thermal study from the board and its package: guessed materials, the package's powers (<b>Heat from package</b>) and natural convection from all open surfaces.</li>
<li>Each part's <b>board share</b> enters the board under it, through its pads and the air gap under its body; Rjc gives junction temperatures.</li>
<li>Add a heatsink or change the cooling, then <b>Solve</b>:<ul class="hp-sub">
<li><b>Part temperatures</b>: each part beside its limit.</li>
<li><b>Heat paths</b>: where each part's heat goes.</li>
</ul></li>
<li>A component's highest temperature is read <b>inside the body</b> too (a capacitor's core, a die in its package).</li>
<li>Parts marked ◆ make their heat only in the bodies the package names (a die, a core); such a junction part reports those bodies' hottest point, with no Rjc.</li>
<li>A material may carry a <b>surface emissivity</b> (My materials); radiation then uses each body's own.</li>
<li>A bare board STEP from the PCB view gets a block for every part it has no body for.</li>
</ul>
${also("See also", [["thermal", "Thermal analysis"], ["pcb", "Circuit boards"]])}
`,
    ru: `
<p><b>Тепловая карта платы</b> показывает температуры, рассчитанные программой проектирования платы, на её собственной 3D-модели. Откройте STEP платы вместе с тепловым пакетом (описание <code translate="no">…-thermal.json</code>, файл температур <code translate="no">.vtu</code> и таблица источников тепла, отдельными файлами или в zip) или используйте <b>Файл ▸ Добавить тепловую карту…</b> для открытого STEP.</p>
${fig("thermal-map", "Тепловой пакет платы на её STEP, список деталей на вкладке «Тепловой»")}
<h3>Откройте карту</h3>
<ul class="hp-pts">
<li>Открывается и простой <code translate="no">.vtu</code> из другой программы, и одна таблица источников тепла в CSV.</li>
<li>Для STEP, похожего на печатную плату, строка состояния предлагает <b>Добавить тепловую карту…</b>.</li>
</ul>
<h3>Читайте карту</h3>
<ul class="hp-pts">
<li><b>Вкладка «Тепловой»</b> левой панели: проблемы (детали выше предела, электролитические конденсаторы рядом с горячими деталями) и каждая деталь с мощностью, температурой, пределом, запасом и ресурсом конденсатора (<b>Экспорт CSV</b>).</li>
<li><b>Наведите</b> указатель на деталь, чтобы увидеть её значения; <b>двойной щелчок</b> в списке или на модели показывает её отдельно (Esc снова показывает все).</li>
<li><b>Проба</b> закрепляет значения. В легенде выбираются палитра и диапазон.</li>
<li><b>Отсечь по температуре</b> показывает только то, что горячее (или <b>Холоднее</b>) значения; плоскость сечения показывает температуры вдоль разреза.</li>
<li><b>Раскрасить грани модели</b> окрашивает собственные поверхности STEP.</li>
</ul>
<h3>Панель «Тепловой»</h3>
<ul class="hp-pts">
<li><b>Слои платы</b> кладут медь и шелкографию из Gerber под температуры.</li>
<li><b>Другая карта</b> добавляет второй пакет для сравнения: A, B или изменение B − A (B переключает между ними).</li>
<li><b>Сохранить снимок</b> и <b>Отчёт</b> сохраняют карту со шкалой цветов.</li>
<li>Вид платы может показывать её температуры под слоями.</li>
</ul>
<h3>Рассчитайте плату сами</h3>
<ul class="hp-pts">
<li><b>Расчёт</b> делает из платы и пакета сборку с тепловым исследованием: материалы подбираются, мощности берутся из пакета (<b>Тепло из пакета</b>), охлаждение — естественная конвекция со всех открытых поверхностей.</li>
<li><b>Доля платы</b> каждой детали входит в плату под ней, через площадки и воздушный зазор под корпусом; Rjc даёт температуры кристалла.</li>
<li>Добавьте радиатор или измените охлаждение и нажмите <b>Рассчитать</b>:<ul class="hp-sub">
<li><b>Температуры деталей</b>: каждая деталь рядом с её пределом.</li>
<li><b>Пути тепла</b>: куда уходит тепло каждой детали.</li>
</ul></li>
<li>Наибольшая температура компонента берётся и <b>внутри тела</b> (сердечник конденсатора, кристалл в корпусе).</li>
<li>Детали с отметкой ◆ выделяют тепло только в телах, названных в пакете (кристалл, сердечник); для такой детали показывается самая горячая точка этих тел, без Rjc.</li>
<li>У материала может быть <b>степень черноты поверхности</b> (Мои материалы); излучение тогда берёт для каждого тела свою.</li>
<li>Голый STEP платы из вида платы получает блок на месте каждой детали, для которой в нём нет тела.</li>
</ul>
${also("См. также", [["thermal", "Тепловой расчёт"], ["pcb", "Печатные платы"]])}
`,
  },
  {
    id: "accuracy", group: "analysis", title: ["Accuracy and verification", "Точность и проверка"],
    keys: "verification validation CalculiX OpenFOAM XFOIL NACA error accurate trust benchmark проверка верификация валидация погрешность точность",
    en: `
<p>Every solver in the Simulation tab is checked against answers known to be right: closed-form solutions run by the automatic tests of every release, and larger cases run offline against CalculiX (structural and thermal), OpenFOAM and published measurements (flow) and XFOIL (wing sections). The ${ext("https://github.com/kothf/step-viewer/blob/main/docs/verification-manual.md", "verification manual")} lists each case, the reference, the margin it must stay within and how to run it again.</p>
<h3>How close the results are</h3>
<ul>
<li><b>Structural</b>: displacement within 1.8 % and peak stress within 1.5 % of CalculiX on real parts; bonded assemblies and modal frequencies within 1.4 %; contact and friction within 1 % (pressed, slipping, partly stuck), 7 % on a bar lifting off a plate. Stress at a sharp inside corner or a point load has no true value: it rises with every pass, and Hot spots marks it ⚠.</li>
<li><b>Thermal</b>: 0.01 to 0.1 % of closed-form answers; the hottest body of a board within about 4 % of CalculiX at the default passes, a few per cent cool on thin boards.</li>
<li><b>Flow inside parts</b>: laminar benchmarks within 1 to 5 %; turbulent friction within 2 to 8 % when the y⁺ colours show no wall cells in the buffer layer.</li>
<li><b>Wind tunnel</b>: lift within a few per cent; drag of blunt bodies within a few per cent at low speeds. <b>Drag of streamlined shapes</b> (wings, fairings) reads high: at grid level 7 about twice that of a smooth wing in clean air with the boundary layer <b>Fully turbulent</b> (15 to 50 % above a fully turbulent reference), and about 1.5 times with <b>Free transition</b>, which lets the layer start laminar; below level 7 it is 2 to 4 times with either setting. Free transition finds where the layer turns turbulent within a tenth of the chord on half of the sides checked. Round bodies below Re 300,000 (a ball, a round bar) read far too low drag with either setting. Compare drag between variants on the same level, not as an absolute number.</li>
</ul>
<h3>What is not modelled yet</h3>
<ul>
<li>Laminar to turbulent transition in the wind tunnel.</li>
</ul>
<p>Each results panel names its own limits in grey notes under the values.</p>
${also("See also", [["structural", "Structural analysis"], ["thermal", "Thermal analysis"], ["tunnel", "Wind tunnel"]])}
`,
    ru: `
<p>Каждый решатель вкладки «Расчёт» проверяется по заведомо верным ответам: аналитическим решениям, которые автоматические тесты прогоняют в каждом выпуске, и более крупным задачам, которые отдельно сравниваются с CalculiX (прочность и теплопередача), OpenFOAM и опубликованными измерениями (течение) и XFOIL (профили крыла). В ${ext("https://github.com/kothf/step-viewer/blob/main/docs/verification-manual.md", "руководстве по проверке")} перечислены все задачи, эталон, допустимое расхождение и как повторить проверку.</p>
<h3>Насколько близки результаты</h3>
<ul>
<li><b>Прочность</b>: перемещения в пределах 1,8 % и пиковые напряжения в пределах 1,5 % от CalculiX на реальных деталях; связанные сборки и собственные частоты в пределах 1,4 %; контакт и трение в пределах 1 % (сжатие, проскальзывание, частичное сцепление), 7 % на стержне, отходящем от плиты. У напряжения в остром внутреннем углу или под точечной нагрузкой нет истинного значения: оно растёт с каждым проходом, и «Опасные места» отмечают его ⚠.</li>
<li><b>Теплопередача</b>: 0,01–0,1 % от аналитических ответов; самое горячее тело платы в пределах примерно 4 % от CalculiX при проходах по умолчанию, на тонких платах на несколько процентов холоднее.</li>
<li><b>Течение внутри деталей</b>: ламинарные эталоны в пределах 1–5 %; турбулентное трение в пределах 2–8 %, если цвета y⁺ не показывают пристенных ячеек в буферном слое.</li>
<li><b>Аэродинамическая труба</b>: подъёмная сила в пределах нескольких процентов; сопротивление плохообтекаемых тел при малых скоростях тоже. <b>Сопротивление обтекаемых форм</b> (крылья, обтекатели) завышено: на уровне сетки 7 примерно вдвое против гладкого крыла в спокойном воздухе, если пограничный слой <b>Полностью турбулентный</b> (на 15–50 % выше полностью турбулентного эталона), и примерно в 1,5 раза со <b>Свободным переходом</b>, при котором слой начинается ламинарным; ниже уровня 7 в 2–4 раза при любой настройке. Свободный переход находит место, где слой становится турбулентным, с точностью до десятой доли хорды на половине проверенных сторон. У округлых тел при Re ниже 300 000 (шар, круглый пруток) сопротивление сильно занижено при любой настройке. Сравнивайте сопротивление вариантов на одном уровне сетки, а не как абсолютное число.</li>
</ul>
<h3>Что пока не моделируется</h3>
<ul>
<li>Переход от ламинарного течения к турбулентному в аэродинамической трубе.</li>
</ul>
<p>Каждая панель результатов называет свои ограничения серыми примечаниями под значениями.</p>
${also("См. также", [["structural", "Прочностной расчёт"], ["thermal", "Тепловой расчёт"], ["tunnel", "Аэродинамическая труба"]])}
`,
  },
];
