// Documents open in other tabs, offered by the Insert commands before a file from disk (FR-DOC-003).
import type { AsmDoc } from "./asm/types";
import type { PartDoc } from "./model/types";
import type { DocTab } from "./docTabs";
import { t } from "./i18n";
import { menuIcon } from "./menuIcons";

export interface OpenDoc {
  /** Its file name, with the extension. */
  name: string;
  part?: PartDoc;
  asm?: AsmDoc;
  /** A model file (STEP, IGES, BREP, a mesh, SLDPRT) as it was read. */
  data?: ArrayBuffer;
  /** A part's own file, once it has one: its folder is where an inserted part is looked for later. */
  handle?: unknown;
}

/** The parked parts, assemblies and model files; drawings and the document on screen are left out. */
export function openDocs(tabs: DocTab[]): OpenDoc[] {
  const out: OpenDoc[] = [];
  for (const { kind, state } of tabs) {
    if (!state) continue;
    if (kind === "part") {
      const s = state as { store: { doc: PartDoc }; fileName: string; handle?: unknown }, doc = s.store.doc;
      out.push({ name: s.fileName || `${doc.name}.mcadprt`, part: doc, ...(s.handle ? { handle: s.handle } : {}) });
    } else if (kind === "asm") {
      const s = state as { doc: AsmDoc; fileName: string };
      out.push({ name: s.fileName || `${s.doc.name}.mcadasm`, asm: s.doc });
    } else if (kind === "model") {
      const s = state as { name: string; data: ArrayBuffer };
      out.push({ name: s.name, data: s.data });
    }
  }
  return out;
}

/** Why a model file cannot go into a part or an assembly as it is (an English text for `t`), or "" when it can. */
export function modelWhy(name: string): string {
  if (/\.(step|stp|iges|igs|brep)$/i.test(name)) return "";
  return /\.(stl|obj|3mf|glb|gltf)$/i.test(name)
    ? "a mesh: open it, then File ▸ Make part from model"
    : "open it and export it as STEP first";
}

/** A menu row for an open document: its name, what a click does, and its kind; `why` = it cannot go in. */
export type DocRow = [string, () => void, { kind: "part" | "asm" | "model"; why: string }];

/** Rows for a menu under the heading Open documents, the ones that can go in first. */
export function docRows(docs: OpenDoc[], refuse: (o: OpenDoc) => string, take: (o: OpenDoc) => void): DocRow[] {
  return docs.map((o): DocRow => [o.name, () => take(o), { kind: o.part ? "part" : o.asm ? "asm" : "model", why: refuse(o) || (o.data ? modelWhy(o.name) : "") }])
    .sort((a, b) => +!!a[2].why - +!!b[2].why);
}

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function docRowHtml(name: string, d: DocRow[2], attrs: string): string {
  const icon = menuIcon(d.kind === "part" ? "New part" : d.kind === "asm" ? "New assembly" : "Open");
  return `<button ${attrs} data-doc="${esc(name)}"${d.why ? ' aria-disabled="true"' : ""}><span class="mc-i" aria-hidden="true">${icon}</span>`
    + `<span translate="no">${esc(name)}</span>${d.why ? `<small>${esc(t(d.why))}</small>` : ""}</button>`;
}
