// desktop: written for the new Help (pictures, Try it); older text carried over where it still fits.
import type { Topic } from "../types";
import { steps, ext } from "../h";

export const TOPICS: Topic[] = [
  {
    id: "desktop", group: "desktop", title: ["Desktop app", "Настольное приложение"],
    keys: "linux deb apt install desktop native приложение установка",
    en: `
<p>MöbiusCAD also comes as a desktop app for Linux. It is the same app as in the browser, with what a desktop gives on top: native file dialogs, files opened from the file manager, native menus, and analysis and file reading that use the whole computer.</p>
<h3>Install</h3>
${steps(["Add the APT repository: see "+ext("https://kothf.github.io/apt","kothf.github.io/apt")+".","Install the package <code translate=\"no\">mobiuscad</code>: <code translate=\"no\">sudo apt install mobiuscad</code>.","Start MöbiusCAD from the applications menu, or open a .step, .mcadprt or .mcadasm file from the file manager."])}
<p>Every release also has the .deb file on its GitHub release page. Updates come with <code translate="no">sudo apt upgrade</code>.</p>
<h3>What is different on the desktop</h3>
<ul>
<li><b>Files</b>: Open, Save and Export use the system's file dialogs; Save writes straight back to the file you opened, and an assembly finds its part files in its folder without asking.</li>
<li><b>Drag and drop</b> files and folders from the file manager onto the window.</li>
<li><b>Menus</b>: File, Edit, View and Help in the window's menu bar, in the app's language.</li>
<li><b>Speed</b>: big STEP files are read by a native reader on all processor cores, and large analysis and flow solves run natively with all the memory the computer has.</li>
<li><b>Works offline</b>: nothing is downloaded at start.</li>
<li>Your vaults and settings are kept in the app's own data folder.</li>
</ul>
`,
    ru: `
<p>MöbiusCAD есть и как настольное приложение для Linux. Это то же приложение, что и в браузере, но с тем, что даёт компьютер: системные окна выбора файлов, открытие файлов из файлового менеджера, системные меню, а также анализ и чтение файлов с использованием всего компьютера.</p>
<h3>Установка</h3>
${steps(["Подключите репозиторий APT: см. "+ext("https://kothf.github.io/apt","kothf.github.io/apt")+".","Установите пакет <code translate=\"no\">mobiuscad</code>: <code translate=\"no\">sudo apt install mobiuscad</code>.","Запустите MöbiusCAD из меню приложений или откройте файл .step, .mcadprt или .mcadasm из файлового менеджера."])}
<p>Файл .deb есть также на странице каждого выпуска на GitHub. Обновления приходят с <code translate="no">sudo apt upgrade</code>.</p>
<h3>Чем отличается настольное приложение</h3>
<ul>
<li><b>Файлы</b>: открытие, сохранение и экспорт идут через системные окна; «Сохранить» записывает прямо в открытый файл, а сборка находит файлы своих деталей в своей папке без вопросов.</li>
<li><b>Перетаскивание</b> файлов и папок из файлового менеджера в окно.</li>
<li><b>Меню</b>: Файл, Правка, Вид и Справка в строке меню окна, на языке приложения.</li>
<li><b>Скорость</b>: большие файлы STEP читаются собственной программой на всех ядрах процессора, а большие расчёты прочности и течения идут вне браузера и используют всю память компьютера.</li>
<li><b>Без сети</b>: при запуске ничего не загружается.</li>
<li>Хранилища и настройки лежат в собственной папке данных приложения.</li>
</ul>
`,
  },
];
