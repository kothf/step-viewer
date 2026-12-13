// The drawing assistant's plan (FR-AI-030..032): pure, so it is tested without a page. It picks a section through the
// model's inside bores, the title block fields to fill and the overall size note, and counts what clashes on a sheet.
// The workspace runs the plan as drawing steps (one Undo step) and asks `clashes` whether the sheet reads well.
import type { MHole, V3 } from "../kernel/drawing";
import type { DrawingProps } from "./types";

type Box = [number, number, number, number];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** A unit direction along a model axis (within 1e-6), else false. */
const onAxis = (a: V3) => a.filter(c => Math.abs(c) > 1 - 1e-6).length === 1;

/** A view as the planner needs it: its sheet name, its axes in model space (x right, y up, n towards the viewer) and its size on the sheet. */
export interface AxisView { name: string; x: V3; y: V3; n: V3; area: number }

/** A section the planner proposes: cut from `view` along a horizontal or vertical line through `through` (model mm). */
export interface SectionPlan {
  view: string; dir: "h" | "v"; through: V3;
  /** The cut plane: unit normal (a model axis) and offset, n·p = c. */
  normal: V3; c: number;
  /** How many bore axes lie in the plane, and whether every one is seen end-on in the view (the usual way to show them). */
  holes: number; endOn: boolean;
}

/**
 * Sections whose plane holds bore axes, best first: the most bores, then bores seen end-on in the parent view (a cut
 * across circles, as drafters do), then the larger view. Only views whose axes are model axes take part, so the plane
 * is always square to a model axis; bores lying in no such plane get no section (named limit).
 */
export function sectionPlans(holes: MHole[], views: AxisView[]): SectionPlan[] {
  const out: SectionPlan[] = [];
  for (const v of views) {
    if (!onAxis(v.x) || !onAxis(v.y)) continue;
    // A horizontal cut line holds the view direction and x, so its plane's normal is y; a vertical one's is x.
    for (const dir of ["h", "v"] as const) {
      const normal = dir === "h" ? v.y : v.x;
      const groups = new Map<number, { c: number; hs: MHole[] }>();
      for (const h of holes) {
        if (Math.abs(dot(h.ax, normal)) > 1e-6) continue;
        const c = dot(h.o, normal), k = Math.round(c * 1e3);
        const g = groups.get(k) ?? { c, hs: [] };
        g.hs.push(h); groups.set(k, g);
      }
      for (const g of groups.values()) {
        const endOn = g.hs.every(h => Math.abs(dot(h.ax, v.n)) > 1 - 1e-6);
        out.push({ view: v.name, dir, through: g.hs[0].o, normal, c: g.c, holes: g.hs.length, endOn });
      }
    }
  }
  const area = new Map(views.map(v => [v.name, v.area]));
  return out.sort((a, b) => b.holes - a.holes || +b.endOn - +a.endOn || area.get(b.view)! - area.get(a.view)! || Math.abs(a.c) - Math.abs(b.c));
}

/** "120 × 80 × 20" from the model box, sizes rounded to 0.01 mm, written with the drawing's decimal separator. */
export function overallSize(box: [V3, V3], dec = "."): string {
  return [0, 1, 2].map(i => String(Math.round((box[1][i] - box[0][i]) * 100) / 100).replace(".", dec)).join(" × ");
}

/** Today as the title block writes dates: yyyy-mm-dd, local time. */
export function today(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** The title block fields the assistant writes: only empty ones; Date = today, Author and Company from Settings. */
export function titleFill(props: DrawingProps, defaults: Partial<DrawingProps>, date: string): Partial<DrawingProps> {
  const out: Partial<DrawingProps> = {};
  if (!props.date?.trim()) out.date = date;
  for (const k of ["author", "company"] as const) if (!props[k]?.trim() && defaults[k]?.trim()) out[k] = defaults[k]!.trim();
  return out;
}

/** What clashes on a sheet (FR-AI-032): a kind and the ids involved. */
export interface Clash { kind: "views" | "frame" | "title" | "texts" | "textview" | "texttitle" | "textframe"; a: string; b?: string }

const meet = (a: Box, b: Box, m = 0) => a[0] < b[2] + m && b[0] < a[2] + m && a[1] < b[3] + m && b[1] < a[3] + m;
const inside = (a: Box, f: Box) => a[0] >= f[0] - 1e-6 && a[1] >= f[1] - 1e-6 && a[2] <= f[2] + 1e-6 && a[3] <= f[3] + 1e-6;

/**
 * Views apart (2 mm), inside the frame and clear of the title block; dimension texts clear of each other, of every view
 * but their own (a diameter's text may sit in its view) and of the title block, inside the frame. Detail views are
 * left out of the view pairs: their circle is drawn over the parent on purpose.
 */
export function clashes(views: { id: string; box: Box; detail?: boolean }[], texts: { id: string; view?: string; box: Box }[], frame: Box, title: Box): Clash[] {
  const out: Clash[] = [];
  for (let i = 0; i < views.length; i++) {
    const v = views[i];
    if (!inside(v.box, frame)) out.push({ kind: "frame", a: v.id });
    if (meet(v.box, title)) out.push({ kind: "title", a: v.id });
    if (v.detail) continue;
    for (let j = i + 1; j < views.length; j++) if (!views[j].detail && meet(v.box, views[j].box, 2)) out.push({ kind: "views", a: v.id, b: views[j].id });
  }
  for (let i = 0; i < texts.length; i++) {
    const a = texts[i];
    if (!inside(a.box, frame)) out.push({ kind: "textframe", a: a.id });
    if (meet(a.box, title)) out.push({ kind: "texttitle", a: a.id });
    for (const v of views) if (v.id !== a.view && !v.detail && meet(a.box, v.box)) out.push({ kind: "textview", a: a.id, b: v.id });
    for (let j = i + 1; j < texts.length; j++) if (texts[j].id !== a.id && meet(a.box, texts[j].box)) out.push({ kind: "texts", a: a.id, b: texts[j].id });
  }
  return out;
}
