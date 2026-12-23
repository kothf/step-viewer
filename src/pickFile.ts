// One file dialog for every command that reads a file.
import { isDesktop, pickFiles } from "./desktop";

export interface PickOptions { accept?: string; multiple?: boolean; folder?: boolean }

let input: HTMLInputElement | null = null;

/**
 * Asks for files and hands them to `run` (not called when the dialog is cancelled). The input stays in the page until it
 * answers: WebKit may collect one that nothing holds, and its answer is then lost. The desktop app shows its own dialog,
 * which knows the file types by name and keeps each file's path.
 */
export function askFiles(o: PickOptions, run: (files: File[]) => void) {
  if (isDesktop() && !o.folder) {
    void pickFiles(o.accept ?? "", !!o.multiple).then(fs => { if (fs.length) run(fs); });
    return;
  }
  input?.remove();
  const inp = input = document.createElement("input");
  inp.type = "file";
  inp.hidden = true;
  inp.multiple = !!o.multiple;
  if (o.accept) inp.accept = o.accept;
  if (o.folder) inp.webkitdirectory = true;
  inp.addEventListener("change", () => { const fs = [...(inp.files ?? [])]; inp.remove(); if (fs.length) run(fs); });
  inp.addEventListener("cancel", () => inp.remove());
  document.body.append(inp);
  inp.click();
}

/** The same for one file. */
export const askFile = (accept: string, run: (file: File) => void) => askFiles({ accept }, fs => run(fs[0]));
