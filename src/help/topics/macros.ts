// macros: the Macros window, recording, plugins and running a macro on many files (FRS-scripting SC5).
import type { Topic } from "../types";
import { steps, tip, tryIt, ext, kbd } from "../h";

const REF = "https://github.com/kothf/step-viewer/blob/main/docs/scripting-api.md";
const DTS = "https://github.com/kothf/step-viewer/blob/main/docs/mc.d.ts";

export const TOPICS: Topic[] = [
  {
    id: "macros", group: "macros", title: ["Macros and scripting", "Макросы и скрипты"],
    keys: "macro macros script scripting javascript api plugin record batch automation макрос макросы скрипт плагин запись автоматизация",
    en: `
<p>A macro is a short JavaScript program that builds or changes a part or an assembly the same way you would with the mouse: sketches, extrudes, fillets, variables, components and mates. Use one to make a family of parts from a few values, to repeat a change on many files, or to put a task you do often on a button.</p>
${tryIt("file:macros", "Open Macros")}
<h3>Write and run a macro</h3>
${steps(["Choose File ▸ Macros…","Pick <b>Examples…</b> to start from one of the examples, or <b>New macro</b> for an empty one.","Write the code. Type a dot after a name, or press "+kbd("Ctrl + Space")+", to see what you can write next; the line under the editor shows the values a command takes.","Press <b>Run macro</b> ("+kbd("Ctrl + Enter")+"). The part on screen changes as one step, so "+kbd("Ctrl + Z")+" takes the whole macro back."])}
<p>Plain numbers are millimetres and degrees; text such as <code translate="no">"width / 2"</code> is an expression that can use the part's variables. When a macro fails, the message names the line, and clicking it selects that line.</p>
<h3>Record a macro</h3>
<p>Press <b>Record…</b>, work on the part as usual, then press <b>Stop recording</b> in the status bar. The macro holds what changed, and running it again on another part makes the same change.</p>
<h3>Buttons and plugins</h3>
<ul>
<li>Tick <b>On the quick bar</b> to run a macro with one click.</li>
<li><b>Export as plugin…</b> makes a <code translate="no">.mcadplugin</code> file with its own commands and the values they ask for. Open such a file to install it; its commands appear on the Macros tab of the command bar.</li>
</ul>
<h3>Run on many files</h3>
<p><b>Run on files…</b> or <b>Run on a folder…</b> runs the selected macro on each part and assembly file you pick and saves the ones it changed. A list shows what happened to every file.</p>
${tip("Macros run apart from the app: they cannot reach the network, your files or other pages, and a run stops after 60 seconds of its own work.")}
<h3>Reference</h3>
<p>Every command with an example: ${ext(REF, "Macro API reference")}. Type declarations for an editor of your own: ${ext(DTS, "mc.d.ts")}, also from <b>Download type declarations</b> in the Macros window.</p>
`,
    ru: `
<p>Макрос — короткая программа на JavaScript, которая строит или меняет деталь или сборку так же, как вы мышью: эскизы, вытягивания, скругления, переменные, компоненты и сопряжения. С его помощью можно сделать семейство деталей по нескольким значениям, повторить изменение во многих файлах или вынести частую работу на кнопку.</p>
${tryIt("file:macros", "Открыть макросы")}
<h3>Написать и запустить макрос</h3>
${steps(["Выберите Файл ▸ Макросы…","Выберите <b>Примеры…</b>, чтобы начать с примера, или <b>Новый макрос</b> для пустого.","Напишите код. Поставьте точку после имени или нажмите "+kbd("Ctrl + Space")+", чтобы увидеть, что можно написать дальше; строка под редактором показывает значения, которые принимает команда.","Нажмите <b>Выполнить макрос</b> ("+kbd("Ctrl + Enter")+"). Деталь на экране меняется одним шагом, и "+kbd("Ctrl + Z")+" отменяет весь макрос."])}
<p>Простые числа — миллиметры и градусы; текст вроде <code translate="no">"width / 2"</code> — выражение, в котором можно использовать переменные детали. Если макрос не сработал, сообщение называет строку, а щелчок по нему выделяет её.</p>
<h3>Записать макрос</h3>
<p>Нажмите <b>Записать…</b>, работайте с деталью как обычно, затем нажмите <b>Остановить запись</b> в строке состояния. Макрос содержит то, что изменилось, и его запуск на другой детали делает то же изменение.</p>
<h3>Кнопки и плагины</h3>
<ul>
<li>Отметьте <b>На панели быстрого доступа</b>, чтобы запускать макрос одним щелчком.</li>
<li><b>Экспорт как плагин…</b> создаёт файл <code translate="no">.mcadplugin</code> со своими командами и значениями, которые они запрашивают. Откройте такой файл, чтобы установить его; его команды появятся на вкладке «Макросы» панели команд.</li>
</ul>
<h3>Запуск на многих файлах</h3>
<p><b>Запустить на файлах…</b> или <b>Запустить на папке…</b> запускает выбранный макрос на каждом выбранном файле детали и сборки и сохраняет изменённые. Список показывает, что стало с каждым файлом.</p>
${tip("Макросы работают отдельно от приложения: у них нет доступа к сети, вашим файлам и другим страницам, а запуск останавливается после 60 секунд собственной работы.")}
<h3>Справочник</h3>
<p>Все команды с примерами: ${ext(REF, "справочник API макросов")} (на английском). Объявления типов для своего редактора: ${ext(DTS, "mc.d.ts")}, их же даёт кнопка <b>Скачать объявления типов</b> в окне «Макросы».</p>
`,
  },
];
