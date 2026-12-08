// Help content: the groups in the order the topic tree shows them, and every topic page.
import type { Group, Topic } from "./types";
import { aboutHtml } from "./about";
import { TOPICS as start } from "./topics/start";
import { TOPICS as view } from "./topics/view";
import { TOPICS as measure } from "./topics/measure";
import { TOPICS as sketch } from "./topics/sketch";
import { TOPICS as part } from "./topics/part";
import { TOPICS as sheetmetal } from "./topics/sheetmetal";
import { TOPICS as weldments } from "./topics/weldments";
import { TOPICS as asm } from "./topics/asm";
import { TOPICS as drawings } from "./topics/drawings";
import { TOPICS as vault } from "./topics/vault";
import { TOPICS as analysis } from "./topics/analysis";
import { TOPICS as pcb } from "./topics/pcb";
import { TOPICS as desktop } from "./topics/desktop";
import { TOPICS as macros } from "./topics/macros";
import { TOPICS as keys } from "./topics/keys";

export const GROUPS: Group[] = [
  { id: "start", title: ["Getting started", "Начало работы"] },
  { id: "view", title: ["Viewing models", "Просмотр моделей"] },
  { id: "measure", title: ["Measuring", "Измерения"] },
  { id: "sketch", title: ["Sketches", "Эскизы"] },
  { id: "part", title: ["Part modelling", "Моделирование деталей"] },
  { id: "sheetmetal", title: ["Sheet metal", "Листовой металл"] },
  { id: "weldments", title: ["Weldments", "Сварные конструкции"] },
  { id: "asm", title: ["Assemblies", "Сборки"] },
  { id: "drawings", title: ["Drawings", "Чертежи"] },
  { id: "vault", title: ["Vault", "Хранилище"] },
  { id: "analysis", title: ["Analysis", "Анализ"] },
  { id: "pcb", title: ["Circuit boards", "Печатные платы"] },
  { id: "macros", title: ["Macros and scripting", "Макросы и скрипты"] },
  { id: "desktop", title: ["Desktop app", "Настольное приложение"] },
  { id: "keys", title: ["Keyboard and mouse", "Клавиатура и мышь"] },
  { id: "about", title: ["About", "О программе"] },
];

const about: Topic = { id: "about", group: "about", title: ["About", "О программе"], keys: "version licence credits версия лицензия", en: aboutHtml("en"), ru: aboutHtml("ru") };

export const TOPICS: Topic[] = [...start, ...view, ...measure, ...sketch, ...part, ...sheetmetal, ...weldments, ...asm, ...drawings, ...vault, ...analysis, ...pcb, ...macros, ...desktop, ...keys, about];
