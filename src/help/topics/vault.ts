// The vault: keeping versions, the lifecycle, teamwork and the explorer.
import type { Topic } from "../types";
import { fig, tryIt, steps, tip, also } from "../h";

export const TOPICS: Topic[] = [
  {
    id: "vault", group: "vault", title: ["Vault basics", "Работа с хранилищем"], keys: "cloud server cloudflare облако сервер pdm version check in check out backup версия извлечь зарегистрировать архив",
    en: `
<p>Every version of your parts, assemblies and drawings is kept here, so you can go back to any of them. Everything starts from the button in the header (also in the File menu).</p>
${fig("vault-panel", "A part saved to a vault: (1) the Vault button, (2) the file in the Vault tab with its actions below, (3) the version and state beside the document name")}
${steps([
  "Click the <b>Vault</b> button and choose <b>New vault in a folder…</b> (a folder on your disk, in Chrome and Edge on a computer; the folder is remembered in the menu) or <b>New browser vault…</b> (kept by the browser).",
  "Open or make a part, then choose <b>Save to vault</b>. The file appears in the <b>Vault</b> tab, checked out to you.",
  "Work on it and save as usual (<kbd>Ctrl</kbd> + <kbd>S</kbd> saves into your working copy).",
  "Choose <b>Check in…</b> and write what changed. That makes the next version, and the file is read-only until you <b>Check out</b> again.",
])}
${tryIt("file:vault", "Show the menu")}
<h3>Everyday commands</h3>
<ul>
<li><b>Add files…</b> brings in files from your computer; <b>Add files in this folder…</b> puts them in the selected folder.</li>
<li>Any file can go in, such as a datasheet, a photo or a spreadsheet. <b>Open</b> shows PDFs, pictures and texts in a window; <b>Download</b> saves any file to your disk.</li>
<li>To update a file you edit in another program, choose <b>New version…</b> and pick the changed file, or add a file of the same name again. The older versions stay in <b>History</b>.</li>
<li><b>Get latest</b> loads the newest version into your copy; <b>Undo check-out</b> drops your changes and frees the file.</li>
<li><b>History…</b> opens old versions and rolls back to one (as a new version).</li>
<li>The <b>⋯</b> menu holds the rest: <b>Export ZIP</b> backs the vault up (Import vault ZIP restores it, in any browser), <b>Storage</b> shows the space used and purges old versions, the <b>Audit trail</b> lists every action and the <b>Integrity check</b> verifies the stored versions.</li>
</ul>
<h3>A vault on your own server</h3>
<p>A cloud vault is kept on a server of yours, so every computer you sign in on sees the same files, also the ones you have checked out. The server program and how to set it up are in the <a href="https://github.com/kothf/step-viewer/tree/main/server/vault" target="_blank" rel="noopener">source code</a>.</p>
${steps([
  "Choose <b>Vault ▸ Connect a cloud vault…</b> and type the server's address.",
  "Click <b>Open sign-in page</b>, sign in with Cloudflare, check that the page shows the same code, and click <b>Allow this device</b>.",
  "Name the vault. To bring a vault you have already, open it and choose <b>Copy vault to the cloud…</b>.",
])}
<p>The line under the vault's name shows the room used and says when there is no connection. <b>Manage cloud vaults…</b> deletes a vault (it can be put back for 30 days) and signs out devices you no longer use.</p>
${tip("A browser vault lives in the browser's storage, which the browser may clear when the disk runs short. Export a ZIP now and then, or use a folder on disk.")}
${also("See also", [["vault-life", "Lifecycle and teamwork"], ["vault-explorer", "Vault explorer"], ["files", "Opening files"]])}
`,
    ru: `
<p>Здесь хранятся все версии деталей, сборок и чертежей, и к любой из них можно вернуться. Всё начинается с кнопки в шапке (она есть и в меню «Файл»).</p>
${fig("vault-panel", "Деталь, сохранённая в хранилище: (1) кнопка «Хранилище», (2) файл на вкладке «Хранилище» с командами под ним, (3) версия и состояние рядом с именем документа")}
${steps([
  "Нажмите кнопку <b>Хранилище</b> и выберите <b>Новое хранилище в папке…</b> (папка на диске, в Chrome и Edge на компьютере; папка запоминается в меню) или <b>Новое хранилище в браузере…</b> (хранится браузером).",
  "Откройте или создайте деталь и выберите <b>Сохранить в хранилище</b>. Файл появится на вкладке <b>Хранилище</b>, извлечённый вами.",
  "Работайте с ним и сохраняйте как обычно (<kbd>Ctrl</kbd> + <kbd>S</kbd> сохраняет в рабочую копию).",
  "Выберите <b>Зарегистрировать…</b> и напишите, что изменилось. Так создаётся следующая версия, и файл доступен только для чтения, пока вы снова его не <b>извлечёте</b>.",
])}
${tryIt("file:vault", "Показать меню")}
<h3>Повседневные команды</h3>
<ul>
<li><b>Добавить файлы…</b> добавляет файлы с компьютера; <b>Добавить файлы в эту папку…</b> кладёт их в выбранную папку.</li>
<li>Добавить можно любой файл: документацию, фото, таблицу. <b>Открыть</b> показывает PDF, изображения и тексты в окне, а <b>Скачать</b> сохраняет любой файл на диск.</li>
<li>Чтобы обновить файл, который вы правите в другой программе, выберите <b>Новая версия…</b> и укажите изменённый файл или просто добавьте файл с тем же именем ещё раз. Прежние версии остаются в <b>Истории</b>.</li>
<li><b>Получить последнюю</b> загружает новейшую версию в вашу копию; <b>Отменить извлечение</b> отбрасывает изменения и освобождает файл.</li>
<li><b>История…</b> открывает старые версии и откатывает к одной из них (новой версией).</li>
<li>В меню <b>⋯</b> остальное: <b>Экспорт архива</b> делает резервную копию («Импорт хранилища из архива» восстанавливает её в любом браузере), <b>Место</b> показывает занятый объём и очищает старые версии, <b>журнал аудита</b> показывает все действия, а <b>проверка целостности</b> проверяет сохранённые версии.</li>
</ul>
<h3>Хранилище на вашем сервере</h3>
<p>Облачное хранилище находится на вашем собственном сервере: на каждом компьютере, где вы вошли, видны одни и те же файлы, в том числе извлечённые вами. Программа сервера и инструкция лежат в <a href="https://github.com/kothf/step-viewer/tree/main/server/vault" target="_blank" rel="noopener">исходном коде</a>.</p>
${steps([
  "Выберите <b>Хранилище ▸ Подключить облачное хранилище…</b> и введите адрес сервера.",
  "Нажмите <b>Открыть страницу входа</b>, войдите через Cloudflare, проверьте, что код совпадает, и нажмите <b>Разрешить устройству</b>.",
  "Назовите хранилище. Чтобы перенести уже имеющееся, откройте его и выберите <b>Копировать хранилище в облако…</b>.",
])}
<p>Строка под названием хранилища показывает занятое место и сообщает, если нет связи. <b>Управление облачными хранилищами…</b> удаляет хранилище (его можно вернуть в течение 30 дней) и отключает устройства, которыми вы больше не пользуетесь.</p>
${tip("Хранилище в браузере лежит в хранилище браузера, которое браузер может очистить, когда кончается место на диске. Время от времени делайте экспорт архива или держите хранилище в папке на диске.")}
${also("См. также", [["vault-life", "Жизненный цикл и совместная работа"], ["vault-explorer", "Проводник хранилища"], ["files", "Открытие файлов"]])}
`,
  },
  {
    id: "vault-life", group: "vault", title: ["Lifecycle and teamwork", "Жизненный цикл и совместная работа"], keys: "revision release eco change order workflow редакция выпуск извещение",
    en: `
<p>Every vault file has a state: <b>Draft</b>, <b>In review</b>, <b>Released</b>, <b>Change pending</b> or <b>Obsolete</b>. Only files in Draft or Change pending can be checked out.</p>
<h3>Release a file</h3>
${steps([
  "Select the file in the Vault tab and choose <b>Change state</b> ▸ <b>Submit for review</b>.",
  "A reviewer chooses <b>Approve</b>. The file gets the next revision (A, B, C …), written into the part's properties.",
  "To change a released file, choose <b>Change</b>: it goes to Change pending for the next revision.",
])}
<p>Releasing a drawing stores its PDF beside it, and releasing a part or assembly stores its STEP with the revision inside (Vault settings can turn this off). <b>PDF</b> on a drawing makes one, marked NOT RELEASED until it is released.</p>
<h3>Data and links</h3>
<ul>
<li><b>Data card</b> edits the part number, description, material and other fields (<b>New number</b> takes the next one from the numbering scheme).</li>
<li><b>Contains</b> and <b>Where used</b> show which files use which, with a bill of materials.</li>
<li><b>History</b> compares two versions: data card, features and parameters. Two versions of a drawing are overlaid (lines only in the older one red, only in the newer one green); two versions of a part or assembly are built, with a table of volume, mass, area, size and centre of mass and a 3D view of the material that differs.</li>
<li><b>Rename / move</b> updates the files that use it, <b>Copy tree</b> copies an assembly with chosen parts under new names, <b>Delete</b> goes to the Recycle bin.</li>
<li>Adding an assembly offers to add its parts as files of their own; opening it then asks whether its parts come as checked in, latest or latest released. Checking it in offers to check in the parts you have checked out (changed ones ticked).</li>
<li>Linked components are tied to the exact version they were read from: <b>Contains</b> marks them ⛓ and shows when the vault has a newer one, and <b>Update links</b> (on the checked-out assembly) brings them up to date.</li>
<li><b>Search</b> finds files by name, any field, state or revision (Advanced search also looks inside files) and saves searches.</li>
</ul>
<h3>Teamwork</h3>
<ul>
<li><b>Request change…</b> on a file starts a change request with a reason and the affected files. <b>Change orders</b> lists them: Approve moves released files to Change pending, and <b>Close and release</b> takes them through review to a new revision together and keeps a release package.</li>
<li><b>Release packages</b> export the released versions as a ZIP with a list.</li>
<li><b>Notifications</b> show what others did since your last visit and what was addressed to you.</li>
<li><b>Workflow</b> edits the states and transitions (revision, role, comment, required fields), and exports or imports them as JSON. <b>Vault settings</b> set the revision scheme, numbering, data card fields and roles.</li>
<li>In a shared vault on a synced folder, the earliest check-out wins, a check-in over a newer version is refused (save your work as a new file or discard it), and an Admin can break a stale lock.</li>
</ul>
${also("See also", [["vault", "Vault basics"], ["vault-explorer", "Vault explorer"]])}
`,
    ru: `
<p>У каждого файла в хранилище есть состояние: <b>Черновик</b>, <b>На проверке</b>, <b>Выпущен</b>, <b>Изменяется</b> или <b>Аннулирован</b>. Извлечь можно только файлы в состояниях «Черновик» и «Изменяется».</p>
<h3>Выпуск файла</h3>
${steps([
  "Выберите файл на вкладке «Хранилище» и выберите <b>Сменить состояние</b> ▸ <b>На проверку</b>.",
  "Проверяющий выбирает <b>Утвердить</b>. Файл получает следующую редакцию (A, B, C …), она записывается в свойства детали.",
  "Чтобы изменить выпущенный файл, выберите <b>Изменить</b>: он перейдёт в «Изменяется» для следующей редакции.",
])}
<p>При выпуске чертежа рядом сохраняется его PDF, при выпуске детали или сборки — STEP с редакцией внутри (отключается в настройках хранилища). Кнопка <b>PDF</b> у чертежа делает PDF, на невыпущенном — с отметкой «НЕ ВЫПУЩЕНО».</p>
<h3>Данные и связи</h3>
<ul>
<li><b>Карточка</b> правит обозначение, наименование, материал и другие поля (<b>Новый номер</b> берёт следующий по схеме нумерации).</li>
<li><b>Состав</b> и <b>Где используется</b> показывают, какие файлы где применены, со спецификацией.</li>
<li><b>История</b> сравнивает две версии: карточку, элементы и параметры. Две версии чертежа накладываются (линии только старой версии красные, только новой — зелёные); две версии детали или сборки строятся, с таблицей объёма, массы, площади, размеров и центра масс и 3D-видом отличающегося материала.</li>
<li><b>Переименовать / переместить</b> обновляет ссылающиеся файлы, <b>Копировать дерево</b> копирует сборку с выбранными деталями под новыми именами, удалённое попадает в <b>Корзину</b>.</li>
<li>При добавлении сборки хранилище предлагает добавить её детали отдельными файлами; потом при открытии можно выбрать детали как при регистрации, последние или последние выпущенные. При регистрации сборки предлагается зарегистрировать и извлечённые вами детали (изменённые отмечены).</li>
<li>Связанные компоненты привязаны к той версии, из которой они прочитаны: <b>Состав</b> отмечает их ⛓ и показывает, если в хранилище есть более новая, а <b>Обновить связи</b> (у извлечённой сборки) обновляет их.</li>
<li><b>Поиск</b> находит файлы по имени, любому полю, состоянию или редакции (расширенный поиск ищет и внутри файлов) и сохраняет поиски.</li>
</ul>
<h3>Совместная работа</h3>
<ul>
<li><b>Запросить изменение…</b> на файле создаёт запрос с причиной и затрагиваемыми файлами. <b>Извещения об изменении</b> показывают их: «Утвердить» переводит выпущенные файлы в «Изменяется», а <b>Закрыть и выпустить</b> проводит их через проверку к новой редакции вместе и сохраняет комплект выпуска.</li>
<li><b>Комплекты выпуска</b> выгружают выпущенные версии архивом со списком.</li>
<li><b>Уведомления</b> показывают, что сделали другие с вашего прошлого визита и что адресовано вам.</li>
<li><b>Процесс</b> редактирует состояния и переходы (редакция, роль, комментарий, обязательные поля) и сохраняет или загружает их в JSON. В <b>настройках хранилища</b> задаются схема редакций, нумерация, поля карточки и роли.</li>
<li>В общем хранилище в синхронизируемой папке побеждает тот, кто извлёк раньше; регистрация поверх более новой версии отклоняется (сохраните работу как новый файл или отбросьте её), а администратор может снять устаревшую блокировку.</li>
</ul>
${also("См. также", [["vault", "Работа с хранилищем"], ["vault-explorer", "Проводник хранилища"]])}
`,
  },
  {
    id: "vault-explorer", group: "vault", title: ["Vault explorer", "Проводник хранилища"], keys: "file manager folders users password log in папки пользователи пароль",
    en: `
<p>The vault explorer is a file manager for the vault in a tab of its own. Open it with <b>Vault ▸ Vault explorer</b> or <b>Explorer</b> in the Vault tab.</p>
${fig("vault-explorer", "The explorer: folders on the left, files in sortable columns, the data card and versions below, a preview of the selected file on the right")}
<ul>
<li>Pick several files with <kbd>Ctrl</kbd> or <kbd>Shift</kbd>; right-click (or <kbd>Shift</kbd> + <kbd>F10</kbd>) for check out, check in, get latest and the rest.</li>
<li>Drag files onto a folder to move them, or drop files from your computer to add them.</li>
<li>Search and the filter button narrow the list; <b>Columns</b> hides the ones you do not need.</li>
<li>The tabs under the list show the data card, versions, contents, where used and the bill of materials.</li>
</ul>
<h3>Log ins</h3>
<p><b>Users…</b> (in the ⋯ menu) turns log ins on: an Admin sets their own password, then adds users with a starting password they change at their first log in. Such a vault opens only after <b>Log in</b>.</p>
${also("See also", [["vault", "Vault basics"], ["vault-life", "Lifecycle and teamwork"]])}
`,
    ru: `
<p>Проводник хранилища — файловый менеджер хранилища в отдельной вкладке. Откройте его через <b>Хранилище ▸ Проводник хранилища</b> или кнопкой <b>Проводник</b> на вкладке «Хранилище».</p>
${fig("vault-explorer", "Проводник: папки слева, файлы в сортируемых столбцах, карточка и версии внизу, справа просмотр выбранного файла")}
<ul>
<li>Выбирайте несколько файлов с <kbd>Ctrl</kbd> или <kbd>Shift</kbd>; правый щелчок (или <kbd>Shift</kbd> + <kbd>F10</kbd>) — извлечение, регистрация, получение последней версии и остальное.</li>
<li>Перетащите файлы на папку, чтобы переместить их, или бросьте файлы с компьютера, чтобы добавить.</li>
<li>Поиск и кнопка фильтра сужают список; <b>Столбцы</b> скрывают ненужные.</li>
<li>Вкладки под списком показывают карточку, версии, состав, применяемость и спецификацию.</li>
</ul>
<h3>Вход по паролю</h3>
<p><b>Пользователи…</b> (в меню ⋯) включают вход по паролю: администратор задаёт свой пароль, затем добавляет пользователей с начальным паролем, который они меняют при первом входе. Такое хранилище открывается только после команды <b>Войти</b>.</p>
${also("См. также", [["vault", "Работа с хранилищем"], ["vault-life", "Жизненный цикл и совместная работа"]])}
`,
  },
];
