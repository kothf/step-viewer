/**
 * Clear actions on the selection boxes of feature panels (the × in a box, its right-click menu, Delete on it).
 * Pure: which draft keys a box holds, emptying them and the box's items for one-at-a-time removal.
 * A box is named by its focus key (`data-focus`, `data-k="focus-<key>"`, or `data-clear` for boxes without focus).
 */

type Draft = Record<string, unknown> & { type: string };

/** The draft keys a box holds, in the order shown; [] = the box holds nothing this can clear. */
export function boxKeys(f: Draft, focus: string): string[] {
  const has = (k: string) => k in f;
  switch (focus) {
    case "seeds": return ["features"];
    case "skip": return ["skip"];
    case "dir": return f.type === "cpattern" ? ["axis"] : ["dir"];
    case "dir2": return ["dir2"];
    case "pref": return ["upTo"];
    case "pref2": return ["upTo2"];
    case "psketch": return ["sketch"];
    case "cpath": return ["path"];
    case "mplane": case "nplane": case "hplane": return ["plane"];
    case "mthick": return ["multi"];
    case "sbv": return ["setbacks"];
    case "fs1": return ["faces1"];
    case "hold": return ["hold"];
    case "dfrom": return ["from"];
    case "dtool": return ["tool"];
    case "fc": return ["center"];
    case "fs2": return ["faces2"];
    case "contours": return ["contours"];
    case "scope": return ["scope"];
    case "origin": return ["origin"];
    case "cx": return ["x"];
    case "cz": return ["z"];
    case "main": return ["main"];
    case "tsurf": case "surf": return ["surface"];
    case "ttool": return ["tool"];
    case "tedge": return ["edge"];
    case "rfaces": return ["faces"];
    case "keep": return ["keep"];
    case "smvertex": return ["vertex"];
    case "base": return ["base"];
    case "axis": return ["axis"];
    case "ref": return f.type === "axis" && f.mode === "planes" ? ["planes"] : (f.type === "axis" && f.mode === "cylinder") || (f.type === "point" && f.mode === "face") ? ["face"] : ["edge"];
    case "bodies": return f.type === "combine" || f.type === "indent" ? ["tools"] : ["bodies"];
    case "upbody": return ["upToBody"];
    case "upbody2": return ["upToBody2"];
    case "upto": return f.type === "extrude" && f.end === "vertex" ? ["upToVertex"] : ["upTo"];
    case "upto2": return f.end2 === "vertex" ? ["upToVertex2"] : ["upTo2"];
    case "hupto": return f.end === "vertex" ? ["upToVertex"] : ["upTo"];
    case "start": return f.start === "vertex" ? ["startVertex"] : ["startRef"];
    case "pts": return f.sketch ? [] : ["pts"];
    case "faces":
      if (f.type === "draft" && f.kind === "parting") return ["parting"];
      if (f.type === "wrap") return ["face"];
      if (f.type === "deform") return ["face", "at"];
      if (f.copy === "faces") return ["faces"];
      if (f.copy === "bodies") return ["bodies"];
      return ["faces"];
    // Weldments.
    case "wbodies": return ["bodies"];
    case "wbound": return ["boundary", "more"];
    case "wfaces": return ["faces"];
    case "wf1": return has("faces1") ? ["faces1"] : ["face1"];
    case "wf2": return has("faces2") ? ["faces2"] : ["face2"];
    default: return [];
  }
}

const filled = (v: unknown) => Array.isArray(v) ? v.length > 0 : v != null && v !== "";

/** Whether the box holds anything. */
export function boxFilled(f: Draft, focus: string): boolean {
  return boxKeys(f, focus).some(k => filled(f[k]));
}

/** Empties the box: lists become [], single picks go. Returns false when it held nothing. */
export function clearBox(f: Draft, focus: string): boolean {
  let did = false;
  for (const k of boxKeys(f, focus)) {
    const v = f[k];
    if (!filled(v)) continue;
    if (Array.isArray(v)) f[k] = []; else delete f[k];
    did = true;
  }
  return did;
}

/** One item of a list box, for Remove in its menu. `kind` says what it is (face, edge, body, feature, …). */
export interface BoxItem { key: string; index: number; kind: BoxItemKind; id?: string }
export type BoxItemKind = "face" | "edge" | "body" | "feature" | "vertex" | "instance" | "region" | "piece" | "reference" | "hole";

const KIND: Record<string, BoxItemKind> = {
  features: "feature", skip: "instance", faces: "face", faces1: "face", faces2: "face", center: "face", multi: "face", keep: "piece",
  setbacks: "vertex", contours: "region", scope: "body", tools: "body", bodies: "body", parting: "edge", planes: "reference", pts: "hole", more: "body",
};

/** The items of a box that holds a list of two or more (one item = Clear does it). */
export function boxItems(f: Draft, focus: string): BoxItem[] {
  const out: BoxItem[] = [];
  for (const k of boxKeys(f, focus)) {
    const v = f[k];
    if (!Array.isArray(v)) continue;
    v.forEach((x, i) => out.push({ key: k, index: i, kind: k === "bodies" && (f.type === "lpattern" || f.type === "cpattern" || f.type === "mirror" || f.type === "spattern" || f.type === "trimext") ? "body" : KIND[k] ?? "face", ...(typeof x === "string" ? { id: x } : {}) }));
  }
  return out.length > 1 ? out : [];
}

/** Takes one item out of its list. */
export function removeBoxItem(f: Draft, it: BoxItem): boolean {
  const v = f[it.key];
  if (!Array.isArray(v) || it.index < 0 || it.index >= v.length) return false;
  v.splice(it.index, 1);
  return true;
}
