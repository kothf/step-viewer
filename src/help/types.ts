// Help content: groups of topics, each topic a page in English and Russian.
export type Bi = [en: string, ru: string];
export interface Topic {
  id: string;
  group: string;
  title: Bi;
  en: string;
  ru: string;
  /** more words search should find it by (both languages), such as other names for the command */
  keys?: string;
}
export interface Group { id: string; title: Bi }
