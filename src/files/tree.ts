// The Files panel's tree without its drawing: what each file is, the order of a folder, which rows show, and which
// files open together. No page here, so the node tests use it.
import type { IconName } from "../icons";
import { isPcbName } from "../gerber/load";

export interface FileNode {
  name: string;
  /** Place under the opened folder, "/" between the names; "" is the folder itself. */
  path: string;
  dir: boolean;
  handle: FileSystemHandle;
  parent: FileNode | null;
  /** A folder's content once it was read. */
  kids?: FileNode[];
  open?: boolean;
  /** Reading now, or why it could not be read. */
  busy?: boolean;
  fail?: string;
}

/** "yes": opens here; "maybe": some of these open (a drill file may end in .txt); "no": another program's file. */
export type Opens = "yes" | "maybe" | "no";
const MAYBE = /\.(txt|json|csv|zip|vtu|nc|art|dim|top|bot|mil|cmp|sol|stc|sts|plc|pls|pho)$/i;

export function fileKind(name: string): { opens: Opens; icon: IconName } {
  const e = (/\.([a-z0-9]+)$/i.exec(name)?.[1] ?? "").toLowerCase();
  if (e === "mcadprt" || e === "sldprt") return { opens: "yes", icon: "part" };
  if (e === "mcadasm" || e === "sldasm") return { opens: "yes", icon: "assembly" };
  if (e === "mcaddrw") return { opens: "yes", icon: "drawing" };
  if (e === "mcadres") return { opens: "yes", icon: "results" };
  if (e === "mcadplugin") return { opens: "yes", icon: "plugin" };
  if (/^(step|stp|iges|igs|brep|stl|obj|3mf|glb|gltf)$/.test(e)) return { opens: "yes", icon: "model" };
  if (e === "zip") return { opens: "maybe", icon: "pack" };
  if (MAYBE.test(name)) return { opens: "maybe", icon: "file" };
  if (isPcbName(name)) return { opens: "yes", icon: "layers" };
  return { opens: "no", icon: "file" };
}
/** Files and folders other programs keep out of sight. */
export const isHidden = (name: string) => name.startsWith(".") || /^(node_modules|thumbs\.db|desktop\.ini|\$recycle\.bin|system volume information)$/i.test(name);

const order = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
/** Folders first, then by name, with 2 before 10. */
export const byName = (a: { name: string; dir: boolean }, b: { name: string; dir: boolean }) => Number(b.dir) - Number(a.dir) || order.compare(a.name, b.name) || (a.name < b.name ? -1 : 1);

export interface Row { node: FileNode; depth: number; open: boolean }
export interface ShowOpts { all: boolean; filter: string }

const shows = (n: FileNode, all: boolean) => all || (!isHidden(n.name) && (n.dir || fileKind(n.name).opens === "yes"));

/** The rows to draw, top to bottom, and how many files of the unfolded folders are left out. */
export function rowsOf(root: FileNode, o: ShowOpts): { rows: Row[]; left: number } {
  const rows: Row[] = [], q = o.filter.trim().toLowerCase();
  let left = 0;
  if (q) {
    const hit = (n: FileNode) => n.name.toLowerCase().includes(q);
    /** Adds the folder's matches; true when there were any. */
    const walk = (dir: FileNode, depth: number): boolean => {
      let any = false;
      for (const n of dir.kids ?? []) {
        if (!shows(n, o.all)) continue;
        if (!n.dir) { if (hit(n)) { rows.push({ node: n, depth, open: false }); any = true; } continue; }
        const at = rows.length;
        const inside = walk(n, depth + 1);
        if (inside || hit(n)) { rows.splice(at, 0, { node: n, depth, open: inside }); any = true; }
      }
      return any;
    };
    walk(root, 1);
    return { rows, left: 0 };
  }
  const walk = (dir: FileNode, depth: number) => {
    for (const n of dir.kids ?? []) {
      if (!shows(n, o.all)) { if (!n.dir && !isHidden(n.name)) left++; continue; }
      rows.push({ node: n, depth, open: !!n.open });
      if (n.dir && n.open) walk(n, depth + 1);
    }
  };
  walk(root, 1);
  return { rows, left };
}

/** The content of a folder read again: nodes still there stay (with what is unfolded in them). True when it changed. */
export function mergeKids(dir: FileNode, got: { name: string; handle: FileSystemHandle }[]): boolean {
  const old = new Map((dir.kids ?? []).map(k => [`${k.dir ? "d" : "f"}:${k.name}`, k]));
  let same = !!dir.kids && dir.kids.length === got.length;
  const kids = got.map(g => {
    const isDir = g.handle.kind === "directory", was = old.get(`${isDir ? "d" : "f"}:${g.name}`);
    if (was) { was.handle = g.handle; return was; }
    same = false;
    return { name: g.name, path: dir.path ? `${dir.path}/${g.name}` : g.name, dir: isDir, handle: g.handle, parent: dir } satisfies FileNode;
  }).sort(byName);
  dir.kids = kids;
  return !same;
}

/** Files that open together with a clicked one: a board's other layers and drill files beside it. */
export function besideBoard(n: FileNode): FileNode[] {
  if (fileKind(n.name).icon !== "layers") return [];
  return (n.parent?.kids ?? []).filter(k => k !== n && !k.dir && !isHidden(k.name) && isPcbName(k.name) && !/\.zip$/i.test(k.name));
}
/** What can be put into an open assembly as a component. */
export const isComponent = (name: string) => /\.(mcadprt|mcadasm|step|stp|iges|igs|brep)$/i.test(name);
