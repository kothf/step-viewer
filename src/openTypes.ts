import { t as tr } from "./i18n";

export interface PickerType { description?: string; accept?: Record<string, string | string[]> }

/** The Open dialog's file types: everything first, then one entry per kind of file, then all files. */
export function openTypes(accept: string): PickerType[] {
  const exts = [...new Set(accept.split(",").map(s => s.trim().replace(/^\./, "").toLowerCase()).filter(Boolean))];
  const groups: [string, string[]][] = [
    [tr("MöbiusCAD parts, assemblies and drawings"), ["mcadprt", "mcadasm", "mcaddrw"]],
    [tr("STEP, IGES and BREP models"), ["step", "stp", "iges", "igs", "brep"]],
    [tr("SLDPRT and SLDASM models"), ["sldprt", "sldasm"]],
    [tr("STL, OBJ, 3MF and glTF meshes"), ["stl", "obj", "3mf", "glb", "gltf"]],
  ];
  const named = new Set(groups.flatMap(g => g[1]).concat(["mcadres", "mcadplugin", "vtu", "json", "csv"]));
  const pcb = exts.filter(e => !named.has(e));
  const of = (name: string, list: string[]): PickerType => ({ description: name, accept: { "*/*": list } });
  // A command that reads other files (a DXF, a picture, a table): its own types, then all files.
  if (!groups.some(g => g[1].some(e => exts.includes(e)))) {
    const list = exts.map(e => e.replace(/^.*\//, "").replace("svg+xml", "svg").replace("plain", "txt")).flatMap(e => (e === "jpeg" ? ["jpg", "jpeg"] : [e]));
    return [...(list.length ? [of(tr("Files this command reads"), [...new Set(list)])] : []), of(tr("All files"), ["*"])];
  }
  return [
    of(tr("All files the app opens"), exts),
    ...groups.map(([name, list]) => of(name, list.filter(e => exts.includes(e)))),
    of(tr("PCB files: Gerber, drill, ZIP"), pcb),
    of(tr("All files"), ["*"]),
  ];
}
