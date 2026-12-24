// A part plane's references as a list (FR-REF-002): up to three things of the model, each with a condition. A plane at a
// distance from one plane, or at an angle about one axis, is stored the way every version of the app reads it (`mode`
// offset / angle); any other combination is `mode: "refs"`.
import type { PlaneHow } from "../refPlane";
import type { LineRef, PlaneFeature, PlaneItem } from "./types";

/** What an item refers to, without its condition (two picks of one thing are equal here). */
export const itemKey = (i: PlaneItem) => JSON.stringify([i.plane ?? null, i.line ?? null, i.point ?? null], (k, v) => (k === "hint" || k === "g" ? undefined : v));

/** The references of a plane, whichever way it is stored. */
export function planeItems(f: PlaneFeature): PlaneItem[] {
  if (f.mode === "refs") return (f.refs ?? []).map(r => ({ ...r }));
  if (!f.base) return [];
  const flip = f.flip ? { flip: true } : {};
  if (f.mode === "offset") return [{ plane: f.base, how: "offset", ...flip }];
  const line: LineRef | undefined = f.about ?? (f.axis ? { edge: f.axis } : undefined);
  return [{ plane: f.base, how: "angle", ...flip }, ...(line ? [{ line, how: "coincident" as PlaneHow }] : [])];
}

/** Puts references on a plane. `straight` = the item is a straight line or an axis (a round edge's plane is something else). */
export function setPlaneItems(f: PlaneFeature, items: PlaneItem[], straight: (i: PlaneItem) => boolean) {
  delete f.axis; delete f.about; delete f.flip; delete f.refs;
  const off = items.find(i => i.how === "offset"), ang = items.find(i => i.how === "angle");
  if (off) f.offset ??= { v: 10 };
  if (ang) f.angle ??= { v: Math.PI / 4 };
  if (items.length === 1 && off?.plane) {
    f.mode = "offset"; f.base = off.plane;
    if (off.flip) f.flip = true;
    return;
  }
  const line = items.find(i => i.line && i.how === "coincident" && straight(i));
  if (items.length === 2 && ang?.plane && line?.line) {
    f.mode = "angle"; f.base = ang.plane;
    if (line.line.edge) f.axis = line.line.edge; else f.about = line.line;
    if (ang.flip) f.flip = true;
    return;
  }
  f.mode = "refs"; f.base = { std: "XY" };
  f.refs = items.map(({ flip, ...i }) => (flip ? { ...i, flip: true } : i));
}
