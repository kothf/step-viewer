// Weldments in the part modeller (FR-FT-121): the Weldments ▾ commands, their PropertyManager panels,
// picking in the view, and the cut list dialog. The controller calls these through a small context.
import type { FaceRef, Feature, Num, PartDoc, SketchFeature, Sketch3dFeature, V3 } from "../model/types";
import type { Rebuild } from "../model/kernelClient";
import { recallWeld } from "./defaults";
import { t } from "../i18n";
import { toast } from "../ui";
import { featureLabel } from "../model/controller";
import { units, UNITS } from "../tools/units";
import { CATEGORIES, allMaterials, findMaterial } from "../tools/materials";
import { ANCHORS, PROFILE_TYPES, profileSizes, type Anchor, type ProfileType } from "./profiles";
import { sketchProfile } from "../sketch/profile";
import type { CutItem, Pierce, SubWeld, EndCapFeature, GussetFeature, MemberFeature, MemberGroup, TrimExtendFeature, WeldBeadFeature, WeldFeature, WeldSegRef } from "./types";
import { bodyMatName, capDir, cornerKey, cutPropsOf, itemDensity, planGroups, stockTotals, type BodyMats } from "./types";
import { pierceSpots, segOf } from "./kernel";

export type WeldTool = "member" | "trimext" | "endcap" | "gusset" | "weldbead";
export const WELD_TOOL_SET: ReadonlySet<string> = new Set(["member", "trimext", "endcap", "gusset", "weldbead"]);
export const isWeldFeature = (f: Feature): f is WeldFeature => WELD_TOOL_SET.has(f.type);

/** What the weldment UI needs from the controller. */
export interface WeldCtx {
  doc: PartDoc;
  /** Features before the one being edited. */
  before: Feature[];
  selected: string | null;
  last: Rebuild | null;
  faceAt(x: number, y: number): { faceId: number; point: V3 } | null;
  faceRef(faceId: number): FaceRef | null;
  faceType(faceId: number): string | undefined;
  /** A world point on the screen (client pixels), or null when it is behind the camera. */
  toScreen(p: V3): [number, number] | null;
  changed(): void;
}

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const S = (d: string) => `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;

/** Weldments ▾ (the last item opens the cut list). */
export const WELD_TOOLS = (): [string, string, string][] => [
  ["member", t("Structural Member"), t("Structural member: a standard profile along sketch lines, with mitred or butted corners")],
  ["trimext", t("Trim/Extend"), t("Trim/Extend: cut members back to, or lengthen them up to, a face or another body")],
  ["endcap", t("End Cap"), t("End cap: a plate closing the open end of a member")],
  ["gusset", t("Gusset"), t("Gusset: a corner plate between two flat faces that meet")],
  ["weldbead", t("Fillet Bead"), t("Fillet weld bead where two sets of faces meet")],
  ["cutlist", t("Cut List…"), t("Cut list: members with lengths and end angles, plates and welds, with quantities and mass")],
];

export const WELD_ICONS: Record<string, string> = {
  member: S('<path d="M2 13L13 2"/><path d="M4 14l10-10M2 11l9-9"/><rect x="1.5" y="10.5" width="4" height="4" fill="currentColor" fill-opacity=".25"/>'),
  trimext: S('<path d="M11 2v12"/><path d="M2 6h7M2 10h7"/><path d="M9 6l2 2-2 2" stroke-dasharray="1.5 1.2"/>'),
  endcap: S('<path d="M2 5h8v6H2"/><path d="M10 3.5h3v9h-3z" fill="currentColor" fill-opacity=".3"/>'),
  gusset: S('<path d="M3 2v12h11"/><path d="M3 6l0 8h8z" fill="currentColor" fill-opacity=".3"/>'),
  weldbead: S('<path d="M2 14h12M6 14V2"/><path d="M6 10l4 4H6z" fill="currentColor" fill-opacity=".45"/>'),
  cutlist: S('<path d="M3 3h10M3 6.5h10M3 10h10M3 13.5h6"/>'),
};

/** Sketches and 3D sketches with lines (member paths), before the edited feature. */
/** Trim/Extend types that join two members (End miter, End butt). */
const pair = (f: TrimExtendFeature) => f.kind === "mitre" || f.kind === "butt1" || f.kind === "butt2";

/** Trim/Extend boundary planes: a picked face, the standard planes or a reference plane before the feature. */
function planeOpts(ctx: WeldCtx): [string, string][] {
  return [["", t("Picked face")], ["std:XY", t("Top (XY)")], ["std:XZ", t("Front (XZ)")], ["std:YZ", t("Right (YZ)")],
    ...ctx.before.filter(x => x.type === "plane").map(x => [`plane:${x.id}`, x.name] as [string, string])];
}
function planeKey(f: TrimExtendFeature): string {
  const p = f.plane;
  return !p ? "" : "std" in p ? `std:${p.std}` : "plane" in p ? `plane:${p.plane}` : "";
}

function pathSketches(ctx: WeldCtx): (SketchFeature | Sketch3dFeature)[] {
  return ctx.before.filter((x): x is SketchFeature | Sketch3dFeature => (x.type === "sketch" && x.ents.some(e => (e.t === "line" || e.t === "arc") && !e.cons)) || (x.type === "sketch3d" && x.segs.some(s => s.t === "line")));
}
/** A path sketch's usable lines and arcs (construction geometry is left out). */
function pathLines(sk: SketchFeature | Sketch3dFeature): string[] {
  return sk.type === "sketch" ? sk.ents.filter(e => (e.t === "line" || e.t === "arc") && !e.cons).map(e => e.id) : sk.segs.filter(s => s.t === "line").map(s => s.id);
}
/** "Line 2" or "Arc 3": a path segment as the panel names it (numbered in the sketch's order). */
function segLabel(sk: SketchFeature | Sketch3dFeature, ent: string): string {
  const n = pathLines(sk).indexOf(ent) + 1;
  return sk.type === "sketch" && sk.ents.find(e => e.id === ent)?.t === "arc" ? t("Arc {n}", { n }) : t("Line {n}", { n });
}

/** Straight lines a member's profile can be aligned with: every line of the 2D and 3D sketches before the feature (construction lines too), as "sketch|line" keys. */
function alignOpts(ctx: WeldCtx): [string, string][] {
  return ctx.before.flatMap((sk): [string, string][] => {
    if (sk.suppressed || (sk.type !== "sketch" && sk.type !== "sketch3d")) return [];
    const ids = sk.type === "sketch" ? sk.ents.filter(e => e.t === "line").map(e => e.id) : sk.segs.filter(x => x.t === "line").map(x => x.id);
    return ids.map((id, i) => [`${sk.id}|${id}`, `${featureLabel(sk.name)}: ${t("Line {n}", { n: i + 1 })}`]);
  });
}

/** The corners between a member's segments: the segments that share an end point, by the sketch's point ids. */
function memberCorners(sk: SketchFeature | Sketch3dFeature, ents: string[]): string[][] {
  const at = new Map<string, string[]>();
  for (const ent of ents) {
    const ends = sk.type === "sketch"
      ? (() => { const e = sk.ents.find(x => x.id === ent); return e?.t === "line" || e?.t === "arc" ? [e.a, e.b] : []; })()
      : sk.segs.find(x => x.id === ent)?.pts.slice(0, 2) ?? [];
    for (const p of ends) at.set(p, [...(at.get(p) ?? []), ent]);
  }
  return [...at.values()].filter(l => l.length > 1);
}

/** The treatments a corner of `n` segments can take (a mitre needs exactly two). */
function cornerOpts(n: number): [string, string][] {
  return [...(n === 2 ? [["miter", t("End miter")] as [string, string]] : []), ["butt1", t("End butt 1")], ["butt2", t("End butt 2")], ["none", t("None")]];
}

/** A corner of a structural member as the view shows it (a CAD app's corner callouts). */
export interface CornerSpot {
  key: string;
  /** Where the segments meet, world mm. */
  at: V3;
  /** "Line 1 / Line 2". */
  label: string;
  /** The treatment used there, in words. */
  text: string;
  /** Its own treatment is set (not the member's). */
  own: boolean;
  /** Menu rows: value ("" = as the member) and label, the current one first ticked by the caller. */
  opts: [string, string][];
  cur: string;
}

/** The corners of an open structural member with their treatments, placed where the segments meet. */
export function cornerSpots(ctx: WeldCtx, f: MemberFeature): CornerSpot[] {
  const sk = pathSketches(ctx).find(s => s.id === f.segs[0]?.sketch);
  if (!sk || f.segs.length < 2) return [];
  const frames = ctx.last?.frames ?? {};
  const out: CornerSpot[] = [];
  for (const c of memberCorners(sk, f.segs.map(x => x.ent))) {
    let at: V3 | null = null;
    try {
      const a = segOf({ sketch: sk.id, ent: c[0] }, ctx.doc, frames), b = segOf({ sketch: sk.id, ent: c[1] }, ctx.doc, frames);
      const d = (p: V3) => Math.min(Math.hypot(p[0] - b.a[0], p[1] - b.a[1], p[2] - b.a[2]), Math.hypot(p[0] - b.b[0], p[1] - b.b[1], p[2] - b.b[2]));
      at = d(a.a) <= d(a.b) ? a.a : a.b;
    } catch { continue; }
    const key = cornerKey(c), own = f.corners?.[key];
    const opts = cornerOpts(c.length);
    // Three or more segments can't be mitred: the kernel runs the first through, like End butt 1.
    const used = own ?? (f.corner === "miter" && c.length > 2 ? "butt1" : f.corner);
    out.push({ key, at, label: c.map(ent => segLabel(sk, ent)).join(" / "), text: opts.find(o => o[0] === used)?.[1] ?? used, own: !!own, opts: [["", t("As set for the member")], ...opts], cur: own ?? "" });
  }
  return out;
}

/** Where a sketch profile's points can sit on the path (Locate profile): "Sketch point n" for every point of the profile sketch. */
function profilePoints(ctx: WeldCtx, f: MemberFeature): [string, string][] {
  const sk = f.profile === "sketch" ? ctx.before.find(x => x.id === f.psketch) : undefined;
  if (sk?.type !== "sketch") return [];
  return sk.ents.filter(e => e.t === "point").map((e, i): [string, string] => [`p:${e.id}`, t("Sketch point {n}", { n: i + 1 })]);
}

/** Locate profile in the view: the profile points of a group's first segment (gi 0 = group 1), labelled, with the one in use. */
export function locateSpots(ctx: WeldCtx, f: MemberFeature, gi: number): { key: Pierce; at: V3; label: string; cur: boolean; n: V3 }[] {
  const groups = f.groups ?? [];
  const ent = gi ? groups[gi - 1]?.ents[0] : f.segs.find(s => !groups.some(g => g.ents.includes(s.ent)))?.ent;
  if (!ent) return [];
  const pts = new Map(profilePoints(ctx, f));
  const cur = (gi ? groups[gi - 1].anchor : f.anchor) ?? (f.profile === "sketch" ? "o" : "c");
  return pierceSpots(f, ent, ctx.doc, ctx.last?.frames ?? {}).map(({ key, at, also, n }) => ({
    key, at, n, cur: key === cur || also.includes(cur),
    label: key === "o" ? t("Sketch origin") : key.startsWith("p:") ? pts.get(key) ?? key : t(ANCHOR_LABEL[key as Anchor]),
  }));
}

/** 2D sketches with a closed region (custom member profiles), before the edited feature; not the path sketch. */
function profileSketches(ctx: WeldCtx, path?: string): SketchFeature[] {
  return ctx.before.filter((x): x is SketchFeature => x.type === "sketch" && x.id !== path && !x.suppressed && sketchProfile(x).faces.length > 0);
}

/** A new weldment feature with sensible picks and the settings used last for its type (FR-FT-121, `defaults.ts`). */
export function weldDraft(ctx: WeldCtx, type: WeldTool, id: string, name: string, face: number | null): Feature | null {
  const fr = face != null ? ctx.faceRef(face) : null;
  if (type === "member") {
    const paths = pathSketches(ctx);
    // The selected sketch, else the last 3D sketch or sketch with lines (a CAD app: sketch the frame, then Structural Member).
    const sk = paths.find(s => s.id === ctx.selected) ?? paths.at(-1);
    if (!sk) { toast(t("Draw a sketch or a 3D sketch with lines first: the members run along them."), true); return null; }
    // Segments another Structural Member already runs along start unticked (a CAD app: the next member takes the rest).
    const used = new Set(ctx.before.flatMap(x => x.type === "member" && !x.suppressed ? x.segs.filter(g => g.sketch === sk.id).map(g => g.ent) : []));
    const free = pathLines(sk).filter(ent => !used.has(ent));
    return recallWeld({ id, type, name, profile: "shs", size: "40x40x3", segs: free.map(ent => ({ sketch: sk.id, ent })), corner: "miter" } satisfies MemberFeature);
  }
  if (!ctx.last?.data) { toast(t("There is no body yet."), true); return null; }
  if (type === "trimext") return { id, type, name, bodies: fr && memberFace(ctx, fr.name) ? [fr] : [], kind: "face" } satisfies TrimExtendFeature;
  const flat = fr && face != null && ctx.faceType(face) === "plane" ? fr : null;
  if (type === "endcap") return recallWeld({ id, type, name, faces: flat ? [flat] : [], thickness: { v: 5 }, inset: { v: 0 } } satisfies EndCapFeature);
  if (type === "gusset") return recallWeld({ id, type, name, face1: flat ?? undefined, d1: { v: 50 }, d2: { v: 50 }, thickness: { v: 5 }, shape: "tri", loc: "mid" } satisfies GussetFeature);
  return recallWeld({ id, type, name, faces1: flat ? [flat] : [], faces2: [], size: { v: 4 } } satisfies WeldBeadFeature);
}

/** Which box a new weldment feature's view clicks fill first. */
export function weldFocus(f: Feature): string | undefined {
  if (f.type === "trimext") return f.bodies.length ? "wbound" : "wbodies";
  if (f.type === "endcap") return "wfaces";
  if (f.type === "gusset" || f.type === "weldbead") return (f.type === "gusset" ? f.face1 : f.faces1.length) ? "wf2" : "wf1";
  return undefined;
}

/** What is still missing before ✓, as an English message key (null: ready). */
export function weldMissing(f: Feature): string | null {
  if (f.type === "member" && !f.segs.length) return "Pick the sketch lines the member runs along.";
  if (f.type === "member" && f.profile === "sketch" && !f.psketch) return "Pick a closed sketch for the profile.";
  if (f.type === "trimext" && !f.bodies.length) return "Pick the member bodies to trim.";
  if (f.type === "trimext" && !f.boundary && !(f.kind === "face" && f.plane)) return "Pick the boundary: a flat face or a body.";
  if (f.type === "endcap" && !f.faces.length) return "Pick the end faces of members to cap.";
  if (f.type === "gusset" && (!f.face1 || !f.face2)) return "Pick two flat faces that meet at a corner.";
  if (f.type === "weldbead" && (!f.faces1.length || !f.faces2.length)) return "Pick the faces of set 1 and set 2: the bead runs where they meet.";
  return null;
}

/** A face of a structural member body: the member's id and the segment. */
function memberFace(ctx: WeldCtx, name: string): { id: string; ent: string } | null {
  const [id, ent] = name.split(":");
  const f = ctx.doc.features.find(x => x.id === id);
  return f?.type === "member" && f.segs.some(s => s.ent === ent) ? { id, ent } : null;
}

const ANCHOR_LABEL: Record<Anchor, string> = { tl: "Top left", t: "Top centre", tr: "Top right", l: "Middle left", c: "Centre", r: "Middle right", bl: "Bottom left", b: "Bottom centre", br: "Bottom right" };

type Field = (key: string, label: string, n: Num, q: "length" | "angle") => string;
type Chk = (k: string, on: boolean | undefined, label: string) => string;
type Group = (legend: string, inner: string) => string;

/** The PropertyManager of a weldment feature. */
export function weldPanel(f: WeldFeature, ctx: WeldCtx, focus: string | undefined, group: Group, numField: Field, chk: Chk): { title: string; body: string } {
  const sel = (k: string, label: string, opts: [string, string][], cur: string) => `<label class="pm-field"><span>${esc(label)}</span><select data-k="${k}">${opts.map(([v, l]) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`;
  const box = (fo: string, label: string, value: string) => `<div class="pm-field"><span>${esc(label)}</span><button class="pm-box${focus === fo ? " focus" : ""}" data-focus="${fo}" translate="no">${esc(value)}</button></div>`;
  const faces = (n: number) => t("{n} face|{n} faces", { n });
  const help = (s: string) => `<p class="pm-help muted">${esc(s)}</p>`;
  if (f.type === "member") {
    const paths = pathSketches(ctx);
    const cur = f.segs[0]?.sketch ?? "";
    const sk = paths.find(s => s.id === cur);
    const lines = sk ? pathLines(sk) : [];
    const on = new Set(f.segs.map(s => s.ent));
    const corners = sk ? memberCorners(sk, f.segs.map(x => x.ent)) : [];
    const groups = f.groups ?? [];
    const gOf = (ent: string) => groups.findIndex(g => g.ents.includes(ent)) + 1;
    const gSel = (ent: string) => f.segs.length < 2 ? "" : `<select data-k="wgroup:${esc(ent)}" aria-label="${esc(t("Group of {seg}", { seg: segLabel(sk!, ent) }))}">${Array.from({ length: groups.length + 1 }, (_, i) => `<option value="${i}"${gOf(ent) === i ? " selected" : ""}>${esc(t("Group {n}", { n: i + 1 }))}</option>`).join("")}<option value="new">${esc(t("New group"))}</option></select>`;
    const segList = lines.map(ent => `<div class="wseg-row"><label class="chk pm-chk"><input type="checkbox" data-wseg="${esc(ent)}"${on.has(ent) ? " checked" : ""} />${esc(segLabel(sk!, ent))}</label>${on.has(ent) ? gSel(ent) : ""}</div>`).join("");
    const anchorOpts: [string, string][] = [...(f.profile === "sketch" ? [["o", t("Sketch origin")] as [string, string]] : []), ...ANCHORS.map((a): [string, string] => [a, t(ANCHOR_LABEL[a])]), ...profilePoints(ctx, f)];
    const defAnchor = f.profile === "sketch" ? "o" : "c";
    // Locate profile: points of the profile drawn at the start of the group's first segment, a click puts one on the path.
    const locate = (gi: number) => {
      const fo = gi ? `wlocate:${gi}` : "wlocate";
      return `<button class="btn small${focus === fo ? " focus" : ""}" data-focus="${focus === fo ? "" : fo}" aria-pressed="${focus === fo}">${esc(t("Locate profile"))}</button>`
        + (focus === fo ? help(t("Click a point of the profile in the view: it moves onto the path.")) : "");
    };
    const groupBoxes = groups.map((g, i) => group(t("Group {n}", { n: i + 2 }),
      `<p class="pm-count">${esc(g.ents.map(e => segLabel(sk!, e)).join(", "))}</p>`
      + sel(`wganchor:${i}`, t("Profile position"), anchorOpts, g.anchor ?? defAnchor) + locate(i + 1)
      + numField(`groups.${i}.angle`, t("Rotation angle"), g.angle ?? { v: 0 }, "angle")
      + chk(`wgmirror:${i}`, g.mirror, t("Mirror profile")))).join("");
    return {
      title: t("Structural Member"),
      body: group(t("Selections"), sel("wtype", t("Type"), [...PROFILE_TYPES.map(([v, l]): [string, string] => [v, t(l)]), ["sketch", t("Custom profile (sketch)")]], f.profile)
        + (f.profile === "sketch"
          ? sel("wpsketch", t("Profile sketch"), [["", t("None")], ...profileSketches(ctx, cur).map((s): [string, string] => [s.id, featureLabel(s.name)])], f.psketch ?? "")
            + help(t("A closed sketch: its largest region is the profile. The sketch origin sits on the path, or any point of the sketch picked under Profile position."))
          : `<label class="pm-field"><span>${esc(t("Size"))}</span><select data-k="wsize" translate="no">${profileSizes(f.profile).map(s => `<option${s === f.size ? " selected" : ""}>${esc(s)}</option>`).join("")}</select></label>`))
        + group(t("Path segments"), sel("wsketch", t("Sketch"), paths.map(s => [s.id, featureLabel(s.name)]), cur)
          + `<p class="pm-count">${esc(t("{n} segment|{n} segments", { n: f.segs.length }))}</p>${segList}`
          + help(t("Each segment becomes its own body; where two segments meet end to end the corner is treated.")))
        + group(t("Settings"), sel("corner", t("Corner treatment"), [["miter", t("End miter")], ["butt1", t("End butt 1")], ["butt2", t("End butt 2")], ["none", t("None")]], f.corner)
          + (f.segs.length > 1 ? sel("wcope", t("Butt end"), [["simple", t("Simple cut")], ["coped", t("Coped cut")]], f.coped ? "coped" : "simple")
            + (f.coped ? help(t("A butted member's end follows the shape of the member it stops at, such as a saddle on a round tube.")) : "") : "")
          + chk("wGap", (f.gap?.v ?? 0) > 0, t("Weld gap")) + ((f.gap?.v ?? 0) > 0 ? numField("gap", t("Gap"), f.gap!, "length") : "")
          + (sk?.type === "sketch" && f.segs.some(r => sk.ents.find(e => e.id === r.ent)?.t === "arc") ? chk("wMergeArcs", !!f.mergeArcs, t("Merge arc segment bodies")) : "")
          + (f.segs.length > 1 && (f.corner === "miter" || Object.values(f.corners ?? {}).includes("miter")) ? chk("wMergeMiter", !!f.mergeMiter, t("Merge miter trimmed bodies"))
            + (f.mergeMiter && (f.gap?.v ?? 0) > 0 ? help(t("Mitred bodies with a weld gap don't touch, so they stay apart.")) : "") : "")
          + (groups.length ? `<p class="pm-count">${esc(t("Group {n}", { n: 1 }))}</p>` : "")
          + sel("anchor", t("Profile position"), anchorOpts, f.anchor ?? defAnchor) + locate(0)
          + numField("angle", t("Rotation angle"), f.angle ?? { v: 0 }, "angle")
          + chk("mirror", f.mirror, t("Mirror profile"))
          + sel("walign", t("Alignment"), [["", t("None")], ...alignOpts(ctx)], f.align ? `${f.align.sketch}|${f.align.ent}` : "")
          + (f.align ? sel("walignAxis", t("Align"), [["v", t("Vertical axis")], ["h", t("Horizontal axis")]], f.align.axis)
            + help(t("The profile's axis points along the line, square to each segment, for every group; the rotation angle turns it from there.")) : "")
          + (f.segs.length > 1 && !groups.length ? help(t("To place some segments' profile differently, put them in a new group with the list above.")) : ""))
        + groupBoxes
        + (corners.length ? group(t("Corners"), corners.map(c => {
          const key = cornerKey(c);
          const label = c.map(ent => segLabel(sk!, ent)).join(" / ");
          const opts: [string, string][] = [["", t("As set above")], ...cornerOpts(c.length)];
          return sel(`wcorner:${key}`, label, opts, f.corners?.[key] ?? "");
        }).join("") + help(t("A corner set here keeps its own treatment when the one above changes. The callouts at the corners in the view set them too."))) : "")
        + group(t("Cut list"), `<label class="pm-field"><span>${esc(t("Description"))}</span><input type="text" data-k="wdesc" value="${esc(f.desc ?? "")}" placeholder="${esc(f.profile === "sketch" ? t("Profile sketch") : f.size)}" /></label>`),
    };
  }
  if (f.type === "trimext") {
    return {
      title: t("Trim/Extend"),
      body: group(t("Corner type"), sel("wkind", t("Trim to"), [["face", t("Face or plane")], ["body", t("Body")], ["mitre", t("End miter")], ["butt1", t("End butt 1")], ["butt2", t("End butt 2")]], f.kind))
        + group(t("Bodies to be trimmed"), box("wbodies", t("Bodies"), t("{n} body|{n} bodies", { n: f.bodies.length }))
          + (f.bodies.length ? `<button class="btn small" data-k="wclear" data-wlist="bodies">${esc(t("Clear selections"))}</button>` : "")
          + help(t("Click faces of the members to trim or extend.")))
        + group(t("Trimming boundary"), (f.kind === "face" ? sel("wplane", t("Plane"), planeOpts(ctx), planeKey(f)) : "")
          + (f.kind === "face" && f.plane ? "" : box("wbound", f.kind === "face" ? t("Face") : pair(f) ? t("Member") : t("Bodies"), !f.boundary ? t("None") : f.kind === "body" ? t("{n} body|{n} bodies", { n: 1 + (f.more?.length ?? 0) }) : t("Picked")))
          + (f.kind === "body" ? help(t("Click more bodies to trim against several: each member end stops at the nearest one. Click a picked body again to take it out.")) : "")
          + (f.kind === "body" ? sel("wplanar", t("Trim with"), [["", t("Body trim")], ["1", t("Planar trim")]], f.planar ? "1" : "") : "")
          + chk("allowExt", !f.noExtend, t("Allow extension"))
          + chk("wGap", (f.gap?.v ?? 0) > 0, t("Weld gap")) + ((f.gap?.v ?? 0) > 0 ? numField("gap", t("Gap"), f.gap!, "length") : "")
          + help(f.kind === "face" ? t("Click a flat face, or choose a plane: members are cut at that plane, or lengthened up to it.") : f.kind === "mitre" ? t("Click a face of the other member: both are lengthened to where their axes meet and cut on the plane halving the corner.") : f.kind === "butt1" ? t("Click a face of the other member: the first member stops at its side, the other runs on to the first one's far side.") : f.kind === "butt2" ? t("Click a face of the other member: it stops at the first member's side, the first runs on to its far side.") : t("Click any face of the body the members stop at."))),
    };
  }
  if (f.type === "endcap") {
    return {
      title: t("End Cap"),
      body: group(t("Parameters"), box("wfaces", t("Faces"), faces(f.faces.length))
        + (f.faces.length ? `<button class="btn small" data-k="wclear" data-wlist="faces">${esc(t("Clear faces"))}</button>` : "")
        + numField("thickness", t("Thickness"), f.thickness, "length")
        + sel("wCapDir", t("Thickness direction"), [["out", t("Outward")], ["in", t("Inward")], ["internal", t("Internal")]], capDir(f))
        + help(t("Click the flat end faces of members. Drag the arrow to change the thickness.")))
        + group(t("Offset"), chk("wInset", f.inset.v > 0, capDir(f) === "internal" ? t("Clearance to the tube") : t("Inset from the edges"))
          + (f.inset.v > 0 && capDir(f) !== "internal" ? chk("wRatio", !!f.ratio, t("Use thickness ratio")) : "")
          + (f.inset.v > 0 && f.ratio && capDir(f) !== "internal"
            ? `<label class="pm-field"><span>${esc(t("Thickness ratio"))}</span><span class="pm-in"><input type="text" inputmode="decimal" data-num="ratio" data-q="number" value="${esc(f.ratio.expr ?? String(+f.ratio.v.toFixed(6)))}" spellcheck="false" /></span></label>`
              + help(t("The inset is this times the member's wall thickness."))
            : f.inset.v > 0 ? numField("inset", capDir(f) === "internal" ? t("Clearance") : t("Inset"), f.inset, "length") : ""))
        + group(t("Corner treatment"), chk("wChamfer", !!f.chamfer, t("Treat the corners"))
          + (f.chamfer ? sel("wCapCorner", t("Type"), [["chamfer", t("Chamfer")], ["fillet", t("Fillet")]], f.fillet ? "fillet" : "chamfer")
            + numField("chamfer", f.fillet ? t("Radius") : t("Distance"), f.chamfer, "length") : "")),
    };
  }
  if (f.type === "gusset") {
    return {
      title: t("Gusset"),
      body: group(t("Supporting faces"), box("wf1", t("Face 1"), f.face1 ? t("Picked") : t("None")) + box("wf2", t("Face 2"), f.face2 ? t("Picked") : t("None"))
        + help(t("Click two flat faces that meet at a corner, such as a beam and a post.")))
        + group(t("Profile"), sel("wshape", t("Shape"), [["tri", t("Triangular")], ["poly", t("Polygonal")]], f.shape)
          + numField("d1", t("Length along face 1"), f.d1, "length") + numField("d2", t("Length along face 2"), f.d2, "length")
          + (f.shape === "poly" ? numField("d3", t("End width"), f.d3 ?? { v: 10 }, "length")
            + sel("wpolyEnd", t("Other end"), [["same", t("Same width")], ["d4", t("Its own width")], ["angle", t("By profile angle")]], f.polyAngle ? "angle" : f.d4 ? "d4" : "same")
            + (f.polyAngle ? numField("polyAngle", t("Profile angle"), f.polyAngle, "angle") : f.d4 ? numField("d4", t("End width at face 2"), f.d4, "length") : "") : "")
          + numField("thickness", t("Thickness"), f.thickness, "length")
          + chk("wChamfer", !!f.chamfer, t("Chamfer the inner corner")) + (f.chamfer ? numField("chamfer", f.chamfer2 ? t("Distance along face 1") : t("Distance"), f.chamfer, "length")
            + chk("wChamfer2", !!f.chamfer2, t("Different distance along face 2")) + (f.chamfer2 ? numField("chamfer2", t("Distance along face 2"), f.chamfer2, "length") : "") : ""))
        + group(t("Location"), sel("wloc", t("Location"), [["mid", t("Mid point")], ["start", t("Start")], ["end", t("End")]], f.loc)
          + (f.loc !== "mid" ? sel("wgside", t("Thickness"), [["in", t("Inner side")], ["both", t("Both sides")], ["out", t("Outer side")]], f.side ?? "in") : "")
          + chk("wgOffset", !!f.offset, t("Offset")) + (f.offset ? numField("offset", t("Offset"), f.offset, "length") : "")
          + help(f.loc === "mid" ? t("The offset moves the plate from the middle of the corner towards its end.") : t("The offset moves the plate in from the end; the thickness goes inwards, both ways or outwards from there."))),
    };
  }
  return {
    title: t("Fillet Bead"),
    body: group(t("Settings"), (f.size2 ? numField("size", t("Leg on set 1"), f.size, "length") + numField("size2", t("Leg on set 2"), f.size2, "length") : numField("size", t("Bead size"), f.size, "length"))
        + chk("wEqual", !f.size2, t("Equal leg lengths")) + chk("wTangent", f.tangent !== false, t("Tangent propagation"))
        + chk("wBoth", !!f.both, t("Weld both sides")) + (f.both ? help(t("Each flat face of set 1 also brings the face on the other side of its plate, so a plate standing on another is welded along both sides.")) : "")
        + chk("wSymbol", f.symbol !== false, t("Show weld symbol"))
        + (f.symbol !== false ? chk("wAround", !!f.around, t("Weld all around")) + chk("wField", !!f.field, t("Field weld")) : "")
        + sel("wLen", t("Bead length"), [["full", t("Full length")], ["span", t("From/to length")]], f.span ? "span" : "full")
        + (f.span ? numField("span.start", t("Start offset"), f.span.start, "length") + numField("span.len", t("Length"), f.span.len, "length")
          + chk("wSpanFlip", !!f.span.flip, t("Start from the other end")) + help(t("The bead runs this length from the start offset along each run of edges.")) : "")
        + chk("wInter", !!f.inter, t("Intermittent weld"))
        + (f.inter ? numField("inter.len", t("Weld length"), f.inter.len, "length") + numField("inter.pitch", t("Pitch"), f.inter.pitch, "length")
          + chk("wStagger", !!f.inter.stagger, t("Staggered")) + help(t("Welds of this length every pitch, centre to centre, from the start of each run of edges. Staggered starts every other run half a pitch on.")) : ""))
      + group(t("Face set 1"), box("wf1", t("Faces"), faces(f.faces1.length)) + (f.faces1.length ? `<button class="btn small" data-k="wclear" data-wlist="faces1">${esc(t("Clear faces"))}</button>` : ""))
      + group(t("Face set 2"), box("wf2", t("Faces"), faces(f.faces2.length)) + (f.faces2.length ? `<button class="btn small" data-k="wclear" data-wlist="faces2">${esc(t("Clear faces"))}</button>` : "")
        + help(t("Click flat or cylindrical faces: the bead runs along the straight and round edges where set 1 meets set 2. With tangent propagation it follows on round corners."))),
  };
}

/** Store a member's groups: empty groups dropped, none left = no `groups`. */
function setGroups(f: MemberFeature, gs: MemberGroup[]) {
  const kept = gs.filter(g => g.ents.length);
  if (kept.length) f.groups = kept; else delete f.groups;
}

/** A panel field of a weldment feature changed: the change to make (null: the controller's default handling). */
export function weldChange(f: WeldFeature, k: string, val: string | boolean, ctx: WeldCtx): (() => void) | null {
  if (f.type === "member") {
    if (k === "wtype") return () => {
      if (val === "sketch") {
        f.profile = "sketch";
        f.psketch ??= profileSketches(ctx, f.segs[0]?.sketch).at(-1)?.id;
        delete f.anchor;
        return;
      }
      if (f.profile === "sketch") { delete f.anchor; for (const g of f.groups ?? []) if (g.anchor === "o" || g.anchor?.startsWith("p:")) delete g.anchor; }
      f.profile = val as ProfileType;
      const sizes = profileSizes(f.profile);
      if (!sizes.includes(f.size)) f.size = sizes[Math.min(sizes.length - 1, Math.floor(sizes.length / 3))];
    };
    if (k === "wpsketch") return () => {
      if (val) f.psketch = String(val); else delete f.psketch;
      // Points of the old profile sketch mean nothing on the new one.
      if (f.anchor?.startsWith("p:")) delete f.anchor;
      for (const g of f.groups ?? []) if (g.anchor?.startsWith("p:")) delete g.anchor;
    };
    if (k === "wsize") return () => { f.size = String(val); };
    if (k === "wsketch") return () => { const sk = pathSketches(ctx).find(s => s.id === val); f.segs = sk ? pathLines(sk).map(ent => ({ sketch: sk.id, ent })) : []; delete f.groups; };
    if (k === "corner") return () => { f.corner = val as MemberFeature["corner"]; };
    if (k.startsWith("wcorner:")) return () => {
      const key = k.slice(8), c = { ...f.corners };
      if (val) c[key] = val as MemberFeature["corner"]; else delete c[key];
      if (Object.keys(c).length) f.corners = c; else delete f.corners;
    };
    if (k === "wGap") return () => { if (val) f.gap = { v: 2 }; else delete f.gap; };
    if (k === "wMergeArcs") return () => { if (val) f.mergeArcs = true; else delete f.mergeArcs; };
    if (k === "wcope") return () => { if (val === "coped") f.coped = true; else delete f.coped; };
    if (k === "walign") return () => { const [sketch, ent] = String(val).split("|"); if (val && sketch && ent) f.align = { sketch, ent, axis: f.align?.axis ?? "v" }; else delete f.align; };
    if (k === "walignAxis") return () => { if (f.align) f.align.axis = val === "h" ? "h" : "v"; };
    if (k === "wMergeMiter") return () => { if (val) f.mergeMiter = true; else delete f.mergeMiter; };
    if (k === "wdesc") return () => { const s = String(val).trim(); if (s) f.desc = s; else delete f.desc; };
    if (k === "anchor") return () => { if (val === (f.profile === "sketch" ? "o" : "c")) delete f.anchor; else f.anchor = val as Pierce; };
    if (k.startsWith("wgroup:")) return () => {
      const ent = k.slice(7), gs = (f.groups ?? []).map(g => ({ ...g, ents: g.ents.filter(e => e !== ent) }));
      if (val === "new") gs.push({ ents: [ent], ...(f.anchor ? { anchor: f.anchor } : {}), ...(f.angle ? { angle: { ...f.angle } } : {}), ...(f.mirror ? { mirror: true } : {}) });
      else if (+val > 0) gs[+val - 1]?.ents.push(ent);
      setGroups(f, gs);
    };
    if (k.startsWith("wganchor:")) return () => { const g = f.groups?.[+k.slice(9)]; if (!g) return; if (val === (f.profile === "sketch" ? "o" : "c")) delete g.anchor; else g.anchor = val as Pierce; };
    if (k.startsWith("wgmirror:")) return () => { const g = f.groups?.[+k.slice(9)]; if (!g) return; if (val) g.mirror = true; else delete g.mirror; };
  }
  if (f.type === "trimext") {
    if (k === "wkind") return () => { f.kind = val as TrimExtendFeature["kind"]; delete f.boundary; delete f.more; delete f.plane; if (pair(f)) f.bodies = f.bodies.slice(0, 1); };
    if (k === "wplane") return () => { const v = String(val); if (!val) delete f.plane; else { f.plane = v.startsWith("std:") ? { std: v.slice(4) as "XY" | "XZ" | "YZ" } : { plane: v.slice(6) }; delete f.boundary; } };
    if (k === "allowExt") return () => { if (val) delete f.noExtend; else f.noExtend = true; };
    if (k === "wplanar") return () => { if (val) f.planar = true; else delete f.planar; };
    if (k === "wGap") return () => { if (val) f.gap = { v: 2 }; else delete f.gap; };
  }
  if (f.type === "endcap") {
    if (k === "wInset") return () => { f.inset = { v: val ? 2 : 0 }; if (!val) delete f.ratio; };
    if (k === "wRatio") return () => { if (val) f.ratio = { v: 0.5 }; else delete f.ratio; };
    if (k === "wChamfer") return () => { if (val) f.chamfer = { v: 3 }; else { delete f.chamfer; delete f.fillet; } };
    if (k === "wCapDir") return () => { delete f.inward; if (val === "out") delete f.dir; else f.dir = val as "in" | "internal"; };
    if (k === "wCapCorner") return () => { if (val === "fillet") f.fillet = true; else delete f.fillet; };
  }
  if (f.type === "gusset") {
    if (k === "wshape") return () => { f.shape = val as "tri" | "poly"; if (f.shape === "poly") f.d3 ??= { v: Math.round(Math.min(f.d1.v, f.d2.v) / 4) || 5 }; else { delete f.d3; delete f.d4; delete f.polyAngle; } };
    if (k === "wpolyEnd") return () => {
      delete f.d4; delete f.polyAngle;
      const d3 = f.d3?.v ?? 10;
      if (val === "d4") f.d4 = { v: d3 };
      // Starts at the angle the symmetric profile has, so nothing jumps.
      else if (val === "angle") f.polyAngle = { v: Math.atan2(Math.max(f.d2.v - d3, 1e-6), Math.max(f.d1.v - d3, 1e-6)) };
    };
    if (k === "wChamfer2") return () => { if (val) f.chamfer2 = { v: f.chamfer?.v ?? 5 }; else delete f.chamfer2; };
    if (k === "wloc") return () => { f.loc = val as GussetFeature["loc"]; if (f.loc === "mid") delete f.side; };
    if (k === "wgside") return () => { if (val === "in") delete f.side; else f.side = val as "both" | "out"; };
    if (k === "wgOffset") return () => { if (val) f.offset = { v: 10 }; else delete f.offset; };
    if (k === "wChamfer") return () => { if (val) f.chamfer = { v: 5 }; else { delete f.chamfer; delete f.chamfer2; } };
  }
  if (f.type === "weldbead" && k === "wEqual") return () => { if (val) delete f.size2; else f.size2 = { v: f.size.v * 1.5 }; };
  if (f.type === "weldbead" && k === "wTangent") return () => { if (val) delete f.tangent; else f.tangent = false; };
  if (f.type === "weldbead" && k === "wSymbol") return () => { if (val) delete f.symbol; else f.symbol = false; };
  if (f.type === "weldbead" && k === "wBoth") return () => { if (val) f.both = true; else delete f.both; };
  if (f.type === "weldbead" && k === "wAround") return () => { if (val) f.around = true; else delete f.around; };
  if (f.type === "weldbead" && k === "wField") return () => { if (val) f.field = true; else delete f.field; };
  if (f.type === "weldbead" && k === "wLen") return () => { if (val === "span") f.span ??= { start: { v: 0 }, len: { v: 50 } }; else delete f.span; };
  if (f.type === "weldbead" && k === "wSpanFlip") return () => { if (!f.span) return; if (val) f.span.flip = true; else delete f.span.flip; };
  if (f.type === "weldbead" && k === "wInter") return () => { if (val) f.inter = { len: { v: 50 }, pitch: { v: 100 } }; else delete f.inter; };
  if (f.type === "weldbead" && k === "wStagger") return () => { if (!f.inter) return; if (val) f.inter.stagger = true; else delete f.inter.stagger; };
  return null;
}

/** Extra panel wiring: segment checkboxes and the clear buttons. */
export function bindWeldPanel(pm: HTMLElement, f: WeldFeature, ctx: WeldCtx) {
  pm.querySelectorAll<HTMLInputElement>("input[data-wseg]").forEach(inp => inp.addEventListener("change", () => {
    if (f.type !== "member") return;
    const sketch = f.segs[0]?.sketch ?? pathSketches(ctx)[0]?.id;
    const sk = pathSketches(ctx).find(s => s.id === sketch);
    if (!sk) return;
    const on = new Set(f.segs.map(s => s.ent));
    if (inp.checked) on.add(inp.dataset.wseg!); else on.delete(inp.dataset.wseg!);
    // Keep the sketch's order (corners are found between segments in any order, but names stay put).
    f.segs = pathLines(sk).filter(e => on.has(e)).map((ent): WeldSegRef => ({ sketch: sk.id, ent }));
    setGroups(f, (f.groups ?? []).map(g => ({ ...g, ents: g.ents.filter(e => on.has(e)) })));
    if (!f.segs.length) f.segs = [];
    ctx.changed();
  }));
  pm.querySelectorAll<HTMLButtonElement>("button[data-wlist]").forEach(b => b.addEventListener("click", () => {
    const list = b.dataset.wlist!;
    (f as unknown as Record<string, unknown>)[list] = [];
    ctx.changed();
  }));
}

/** The path segment drawn nearest a click (within 10 px on screen), tried in the member's sketch first. */
export function segmentAt(ctx: WeldCtx, x: number, y: number, f: MemberFeature): { sketch: string; ent: string } | null {
  const frames = ctx.last?.frames ?? {};
  const cur = f.segs[0]?.sketch;
  const sks = pathSketches(ctx).sort((a, b) => +(b.id === cur) - +(a.id === cur));
  let best: { sketch: string; ent: string } | null = null, bd = 10;
  for (const sk of sks) {
    for (const ent of pathLines(sk)) {
      let pts: V3[];
      try {
        const s = segOf({ sketch: sk.id, ent }, ctx.doc, frames);
        if (s.arc) {
          const { c, n, r, ang } = s.arc, u = [(s.a[0] - c[0]) / r, (s.a[1] - c[1]) / r, (s.a[2] - c[2]) / r] as V3;
          const v: V3 = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
          pts = Array.from({ length: 33 }, (_, i) => { const a = ang * i / 32, co = Math.cos(a) * r, si = Math.sin(a) * r; return [c[0] + u[0] * co + v[0] * si, c[1] + u[1] * co + v[1] * si, c[2] + u[2] * co + v[2] * si] as V3; });
        } else pts = [s.a, s.b];
      } catch { continue; }
      const sp = pts.map(p => ctx.toScreen(p));
      for (let i = 1; i < sp.length; i++) {
        const p = sp[i - 1], q = sp[i];
        if (!p || !q) continue;
        const dx = q[0] - p[0], dy = q[1] - p[1], l2 = dx * dx + dy * dy;
        const tt = l2 ? Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / l2)) : 0;
        const d = Math.hypot(p[0] + dx * tt - x, p[1] + dy * tt - y);
        if (d < bd - 1e-9) { bd = d; best = { sketch: sk.id, ent }; }
      }
    }
    if (best) return best;
  }
  return best;
}

/**
 * A click while a structural member is open (CAD-app-style): a path segment near the click, or a face
 * of the member's own preview, is ticked or unticked. A segment of another sketch starts over with it.
 */
function pickSegment(ctx: WeldCtx, e: PointerEvent, f: MemberFeature) {
  let hit = segmentAt(ctx, e.clientX, e.clientY, f);
  if (!hit) {
    const fh = ctx.faceAt(e.clientX, e.clientY), fr = fh ? ctx.faceRef(fh.faceId) : null;
    const ent = fr?.name.startsWith(`${f.id}:`) ? fr.name.split(":")[1] : undefined;
    if (ent && f.segs.some(s => s.ent === ent)) hit = { sketch: f.segs[0].sketch, ent };
  }
  if (!hit) { toast(t("Click a line or arc of the path sketch, or tick the segments in the panel.")); return; }
  const sk = pathSketches(ctx).find(s => s.id === hit!.sketch)!;
  const same = f.segs[0]?.sketch === sk.id;
  const on = new Set(same ? f.segs.map(s => s.ent) : []);
  if (on.has(hit.ent)) on.delete(hit.ent); else on.add(hit.ent);
  f.segs = pathLines(sk).filter(x => on.has(x)).map((ent): WeldSegRef => ({ sketch: sk.id, ent }));
  if (same) setGroups(f, (f.groups ?? []).map(g => ({ ...g, ents: g.ents.filter(x => on.has(x)) })));
  else delete f.groups;
}

/** A click in the view while a weldment feature is open. Returns the new focus (or the old one). */
export function weldPick(ctx: WeldCtx, e: PointerEvent, f: WeldFeature, focus: string | undefined): string | undefined {
  if (f.type === "member") {
    if (focus?.startsWith("wlocate")) { toast(t("Click a point of the profile in the view: it moves onto the path.")); return focus; }
    pickSegment(ctx, e, f);
    return focus;
  }
  const hit = ctx.faceAt(e.clientX, e.clientY);
  const fr = hit ? ctx.faceRef(hit.faceId) : null;
  if (!hit || !fr || fr.name.startsWith(`${f.id}:`)) { toast(t("Pick a face.")); return focus; }
  const flat = ctx.faceType(hit.faceId) === "plane";
  const toggle = (list: FaceRef[]) => {
    const i = list.findIndex(x => x.name === fr.name && (!x.hint || !fr.hint || Math.hypot(x.hint[0] - fr.hint[0], x.hint[1] - fr.hint[1], x.hint[2] - fr.hint[2]) < 1e-3));
    if (i >= 0) list.splice(i, 1); else list.push(fr);
  };
  let next = focus;
  if (f.type === "trimext") {
    if ((focus ?? "wbodies") === "wbodies") {
      const mf = memberFace(ctx, fr.name);
      if (!mf) { toast(t("Only structural member bodies can be trimmed: pick a face of a member.")); return focus; }
      // One pick per member segment: a second click on it takes it out.
      const i = f.bodies.findIndex(x => { const o = memberFace(ctx, x.name); return o?.id === mf.id && o.ent === mf.ent; });
      if (i >= 0) f.bodies.splice(i, 1); else if (pair(f)) { f.bodies = [fr]; next = "wbound"; } else f.bodies.push(fr);
    } else {
      if (f.kind === "face" && !flat) { toast(t("Pick a flat face.")); return focus; }
      delete f.plane;
      if (pair(f) && !memberFace(ctx, fr.name)) { toast(t("Only structural member bodies can be trimmed: pick a face of a member.")); return focus; }
      if (f.kind === "body" && f.boundary) {
        // Several boundary bodies: a click on a picked body (any face of it) takes it out, else adds it.
        const all = [f.boundary, ...(f.more ?? [])], mf = memberFace(ctx, fr.name);
        const i = all.findIndex(x => { const o = mf && memberFace(ctx, x.name); return o ? o.id === mf!.id && o.ent === mf!.ent : x.name === fr.name; });
        if (i >= 0) all.splice(i, 1); else all.push(fr);
        if (all.length) f.boundary = all[0]; else delete f.boundary;
        if (all.length > 1) f.more = all.slice(1); else delete f.more;
      } else f.boundary = fr;
    }
  } else if (f.type === "endcap") {
    if (!flat) { toast(t("Pick a flat face.")); return focus; }
    // A member's side faces are never its end (a click into a tube's open end lands on the inner wall).
    if (memberFace(ctx, fr.name) && /:side:\d+$/.test(fr.name)) { toast(t("That is the side of a member: pick its end face.")); return focus; }
    toggle(f.faces);
  } else if (f.type === "gusset") {
    if (!flat) { toast(t("Pick a flat face.")); return focus; }
    if ((focus ?? "wf1") === "wf1") { f.face1 = fr; next = "wf2"; } else f.face2 = fr;
  } else {
    if (!flat && ctx.faceType(hit.faceId) !== "cylinder") { toast(t("Pick a flat or cylindrical face.")); return focus; }
    toggle((focus ?? "wf1") === "wf1" ? f.faces1 : f.faces2);
  }
  return next;
}

// ---------- weld symbols ----------

/** A bead's weld symbol in ISO 2553 short form: ○ when welded all around, ⚑ for a field weld, fillet triangle (two for a weld on both sides), leg size z, and for intermittent welds the weld length, Z when staggered, and the pitch in brackets. */
export function weldSymbol(f: WeldBeadFeature): string {
  const n = (v: number) => String(Math.round(v * 100) / 100);
  const it = f.inter;
  return (f.around ? "○ " : "") + (f.field ? "⚑ " : "") + `${f.both ? "◺◹" : "◺"} z${n(f.size.v)}${f.size2 && Math.abs(f.size2.v - f.size.v) > 1e-9 ? `×${n(f.size2.v)}` : ""}` + (it ? ` ${n(it.len.v)}${it.stagger ? " Z" : ""} (${n(Math.max(it.pitch.v, it.len.v))})` : f.span ? ` ${n(f.span.len.v)}` : "");
}

/** The weld symbols to show: shown, built beads up to the rollback bar; the one being edited from its draft. */
export function weldSymbols(features: Feature[], draft: WeldBeadFeature | null, ok: Set<string>): { id: string; text: string }[] {
  const out: { id: string; text: string }[] = [];
  for (const g of features) {
    const f = draft && g.id === draft.id ? draft : g;
    if (f.type !== "weldbead" || f.suppressed || f.symbol === false || !ok.has(f.id)) continue;
    out.push({ id: f.id, text: weldSymbol(f) });
  }
  return out;
}

// ---------- cut list ----------

/** A bead row's description: leg, and for intermittent welds the weld length and pitch. */
function beadText(c: CutItem, tr: (k: string, p?: Record<string, string | number>) => string) {
  if (!c.inter) return tr("Fillet weld, leg {s}", { s: c.desc });
  return tr(c.inter[2] ? "Staggered fillet weld, leg {s}, {l} every {e}" : "Intermittent fillet weld, leg {s}, {l} every {e}", { s: c.desc, l: c.inter[0], e: c.inter[1] });
}

/** Display rows of a cut list: item number, quantity, description, length, angles, mass each. */
type CutProps = NonNullable<PartDoc["cutProps"]>;
type StockBar = NonNullable<PartDoc["stock"]>;

/** An item's own material (cut list item property), if it names a known one. */
function itemMat(p: { mat?: string } | undefined) { return findMaterial(p?.mat); }

/** The library as grouped options (one group per category), for the cut list item's Material list. */
function matOptions(cur: string) {
  const all = allMaterials();
  return CATEGORIES.map(c => {
    const ms = all.filter(m => m.cat === c.id);
    return ms.length ? `<optgroup label="${esc(t(c.name))}">${ms.map(m => `<option value="${esc(m.name)}"${m.name === cur ? " selected" : ""}>${esc(t(m.name))}</option>`).join("")}</optgroup>` : "";
  }).join("");
}

function rowsOf(items: CutItem[], density: number, props?: CutProps, bodies?: BodyMats) {
  const L = (mm: number | undefined) => mm == null ? "" : (mm * UNITS[units.current].f).toLocaleString(undefined, { maximumFractionDigits: 1 });
  let n = 0;
  const propOf = cutPropsOf(items, props);
  return items.map(c => {
    const auto = c.kind === "member" ? c.desc : c.kind === "plate" ? t("Plate {t} × {w} × {l}", { t: c.plate![2], w: c.plate![0], l: c.plate![1] })
      : c.kind === "body" ? t("Body {l} × {w} × {h}", { l: c.box![0], w: c.box![1], h: c.box![2] }) : beadText(c, t);
    const { key, p } = propOf(c);
    const desc = p.desc || auto;
    const kg = (c.volume * itemDensity(c, p, bodies, density)) / 1e6;
    const excl = !!p.excl;
    return { key, auto, excl, part: p.part ?? "", note: p.note ?? "", mat: itemMat(p)?.name ?? "", bodyMat: bodyMatName(c, bodies), item: excl ? 0 : ++n, qty: c.kind === "bead" ? 1 : c.qty, desc, length: L(c.length), a1: c.kind === "member" ? String(c.angle1 ?? 0) : "", a2: c.kind === "member" ? String(c.angle2 ?? 0) : "", kg, total: excl ? 0 : c.kind === "bead" ? kg : kg * c.qty };
  });
}

/**
 * The Cut list folder of the Features tree (a CAD app's "Cut list"): one row per item with its quantity;
 * a click selects `cut:<i>`, which lights up the item's bodies.
 */
export function cutListRows(items: CutItem[] | undefined, open: boolean, row: (id: string, icon: string, label: string, extra?: string, cls?: string, aria?: string) => string, props?: CutProps, subs?: SubWeld[]): string {
  if (!items?.length) return "";
  let html = row("folder:cutlist", open ? "▾" : "▸", t("Cut list ({n})", { n: items.length }), "", " ft-bodies", ` aria-expanded="${open}"`);
  if (!open) return html;
  const rows = rowsOf(items, STEEL, props);
  const item = (i: number) => {
    const r = rows[i], c = items[i];
    const len = r.length ? ` × ${r.length} ${units.current}` : "";
    return row(`cut:${i}`, c.kind === "member" ? "▭" : c.kind === "plate" ? "▱" : c.kind === "body" ? "◼" : "◣", `${r.desc}${len} (${r.qty})${r.excl ? ` · ${t("excluded")}` : ""}`, "", ` infolder ft-body${c.sub ? " child" : ""}${r.excl ? " wld-excl" : ""}`);
  };
  items.forEach((c, i) => { if (!c.sub) html += item(i); });
  // Sub-weldment folders (a CAD app): each with its items under it; one with no current items still shows, so it can be dissolved.
  for (const sw of subs ?? []) {
    const mine = items.map((c, i) => c.sub === sw.id ? i : -1).filter(i => i >= 0);
    html += row(`wsub:${sw.id}`, "▣", t("{name} ({n})", { name: sw.name, n: mine.length }), "", " infolder ft-bodies wld-sub");
    for (const i of mine) html += item(i);
  }
  return html;
}

/** The weldment cut list as CSV (English, like the other exports; lengths in mm). */
export function cutListCsv(items: CutItem[], density: number, props?: CutProps, partMat = "Steel (assumed)", subs?: SubWeld[], bar?: StockBar, bodies?: BodyMats): string {
  const q = (v: string | number) => { const s = String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const subName = (id?: string) => subs?.find(x => x.id === id)?.name ?? "";
  const lines = [["Item", "Qty", "Description", "Length (mm)", "Angle 1 (deg)", "Angle 2 (deg)", "Material", "Mass each (kg)", "Mass (kg)", "Part number", "Notes", ...(subs?.length ? ["Sub-weldment"] : [])].join(",")];
  let n = 0;
  const propOf = cutPropsOf(items, props);
  items.forEach(c => {
    const p = propOf(c).p;
    if (p.excl) return;
    const desc = p.desc || (c.kind === "member" ? c.desc : c.kind === "plate" ? `Plate ${c.plate![2]} x ${c.plate![0]} x ${c.plate![1]}` : c.kind === "body" ? `Body ${c.box![0]} x ${c.box![1]} x ${c.box![2]}` : beadText(c, (k, p) => k.replace(/\{(\w+)\}/g, (_m, n) => String(p?.[n] ?? ""))));
    const m = itemMat(p), kg = (c.volume * itemDensity(c, p, bodies, density)) / 1e6, qty = c.kind === "bead" ? 1 : c.qty;
    const bm = bodyMatName(c, bodies);
    lines.push([++n, qty, desc, c.length ?? "", c.kind === "member" ? c.angle1 ?? 0 : "", c.kind === "member" ? c.angle2 ?? 0 : "", m?.name ?? (bm === null ? "Mixed" : bm || partMat), kg.toFixed(4), (kg * (c.kind === "bead" ? 1 : c.qty)).toFixed(4), p.part ?? "", p.note ?? "", ...(subs?.length ? [subName(c.sub)] : [])].map(q).join(","));
  });
  const stock = stockTotals(items, c => !!propOf(c).p.excl, bar);
  if (stock.length) {
    const bars = stock.some(r => r.bars !== undefined);
    lines.push("", "Stock lengths", `Profile,Pieces,Total length (mm)${bars ? ",Bar length (mm),Saw kerf (mm),Bars,Left over (mm),Too long" : ""}`,
      ...stock.map(r => [q(r.desc), r.pieces, r.length, ...(bars ? [bar!.len!, bar!.kerf ?? 0, r.bars!, r.left!, r.over!] : [])].join(",")));
    if (bars) lines.push("", "Cutting plan", "Profile,Bars,Pieces (mm),Left over (mm)",
      ...stock.flatMap(r => planGroups(r.plan ?? []).map(g => [q(r.desc), g.n, q(g.pieces.join(" + ")), g.left].join(","))));
  }
  return `${lines.join("\r\n")}\r\n`;
}

const STEEL = 7.85;

/** Whether the cutting plan under the stock table is unfolded (view-only, kept while the dialog redraws). */
let planOpen = false;

/** Stock lengths under the cut list: per profile, the pieces and their summed length (excluded items left out); with a stock bar length also the bars to buy and what is left of them. */
function stockHtml(items: CutItem[], props: CutProps, bar: StockBar, edit: boolean): string {
  const propOf = cutPropsOf(items, props);
  const rows = stockTotals(items, c => !!propOf(c).p.excl, bar);
  if (!rows.length) return "";
  const f = UNITS[units.current].f;
  const L = (mm: number) => (mm * f).toLocaleString(undefined, { maximumFractionDigits: 1 });
  const bars = rows.some(r => r.bars !== undefined);
  const val = (mm?: number) => mm ? String(Math.round(mm * f * 1e4) / 1e4) : "";
  const inp = (k: "len" | "kerf", label: string) => `<label>${esc(t(label))} (${esc(units.current)}) <input type="number" class="wld-bar" data-wbar="${k}" min="0" step="any" value="${val(bar[k])}"${edit ? "" : " disabled"} /></label>`;
  return `<table class="v-table wld-stock"><caption>${esc(t("Stock lengths"))}</caption><thead><tr><th>${esc(t("Section"))}</th><th>${esc(t("Pieces"))}</th><th>${esc(t("Total length"))} (${esc(units.current)})</th>${bars ? `<th>${esc(t("Bars"))}</th><th>${esc(t("Left over"))} (${esc(units.current)})</th>` : ""}</tr></thead><tbody>`
    + rows.map(r => `<tr data-stock><td translate="no">${esc(r.desc)}</td><td>${r.pieces}</td><td>${L(r.length)}</td>${bars ? `<td data-wbars>${r.bars}${r.over ? ` <span class="wld-over">${esc(t("+ {n} too long", { n: r.over }))}</span>` : ""}</td><td>${L(r.left!)}</td>` : ""}</tr>`).join("") + "</tbody></table>"
    + `<p class="wld-barrow">${inp("len", "Stock bar length")} ${inp("kerf", "Saw kerf")}</p>`
    + (bars ? `<details class="wld-plan"${planOpen ? " open" : ""}><summary>${esc(t("Cutting plan"))}</summary>${rows.map(r => `<p class="wld-plan-h" translate="no">${esc(r.desc)}</p><ol>`
      + planGroups(r.plan ?? []).map(g => `<li data-wplan>${g.n > 1 ? `${g.n} × ` : ""}${g.pieces.map(L).join(" + ")} <span class="muted">${esc(t("left {l}", { l: L(g.left) }))}</span></li>`).join("") + "</ol>").join("")}</details>` : "");
}

/**
 * Opens the cut list dialog for the part's current cut list. Description, part number and notes of each item can be
 * typed (a CAD app's cut list item properties); `onProps` stores them in `PartDoc.cutProps`.
 */
export function showCutList(items: CutItem[] | undefined, doc: PartDoc, onProps?: (key: string, p: CutProps[string]) => void, onStock?: (s: StockBar) => void) {
  const dlg = document.querySelector<HTMLDialogElement>("#wld-cut");
  if (!dlg) return;
  if (!items?.length) { toast(t("There are no weldment members yet: add a Structural Member first."), true); return; }
  const density = doc.material?.density ?? STEEL;
  const props: CutProps = { ...(doc.cutProps ?? {}) };
  const bar: StockBar = { ...(doc.stock ?? {}) };
  const rows = rowsOf(items, density, props, doc.bodies);
  const kg = (m: number) => m.toLocaleString(undefined, { maximumFractionDigits: 3 });
  const total = rows.reduce((s, r) => s + r.total, 0);
  const subs = doc.subWelds ?? [];
  // A sub-weldment's heading row comes before its first item (`splitSubs` keeps each one's items together).
  const head = (i: number) => {
    const sw = items[i].sub, prev = i ? items[i - 1].sub : undefined;
    if (sw === prev || !subs.length) return "";
    const s = subs.find(x => x.id === sw);
    return `<tr class="wld-subrow"><th colspan="11" scope="rowgroup" translate="no">${esc(s?.name ?? "")}</th></tr>`;
  };
  dlg.querySelector<HTMLElement>("#wld-cut-body")!.innerHTML = `<table class="v-table"><thead><tr><th>${esc(t("Item"))}</th><th>${esc(t("Qty"))}</th><th>${esc(t("Description"))}</th><th>${esc(t("Length"))} (${esc(units.current)})</th><th>${esc(t("Angle 1"))}</th><th>${esc(t("Angle 2"))}</th><th>${esc(t("Material"))}</th><th>${esc(t("Mass (kg)"))}</th><th>${esc(t("Part number"))}</th><th>${esc(t("Notes"))}</th><th>${esc(t("Exclude"))}</th></tr></thead><tbody>`
    + rows.map((r, i) => {
      const inp = (f: "desc" | "part" | "note", v: string, ph: string, label: string) => onProps
        ? `<input type="text" class="wld-cp" data-cp="${f}" data-ci="${i}" value="${esc(v)}" placeholder="${esc(ph)}" aria-label="${esc(label)} ${r.item}" translate="no" />`
        : esc(v || ph);
      const partName = doc.material ? t(doc.material.name) : t("Steel (assumed)");
      // No material of its own: the item's bodies' material (Bodies folder), else the part's.
      const inherit = r.bodyMat === null ? t("Body materials (mixed)") : r.bodyMat ? t("Body material ({m})", { m: t(r.bodyMat) }) : t("Part material ({m})", { m: partName });
      const mat = onProps
        ? `<select class="wld-cp" data-cp="mat" data-ci="${i}" aria-label="${esc(t("Material"))} ${r.item}"><option value="">${esc(inherit)}</option>${matOptions(r.mat)}</select>`
        : esc(r.mat ? t(r.mat) : r.bodyMat === null ? t("Mixed") : r.bodyMat ? t(r.bodyMat) : partName);
      const ex = onProps
        ? `<input type="checkbox" class="wld-cx" data-cp="excl" data-ci="${i}"${r.excl ? " checked" : ""} aria-label="${esc(t("Exclude from cut list"))} ${i + 1}" />`
        : r.excl ? "✓" : "";
      return `${head(i)}<tr data-ri="${i}"${r.excl ? ` class="wld-excl"` : ""}><td data-witem>${r.item || "—"}</td><td>${r.qty}</td><td translate="no">${inp("desc", props[r.key]?.desc ?? "", r.auto, t("Description"))}</td><td>${r.length}</td><td>${r.a1}</td><td>${r.a2}</td><td>${mat}</td><td data-wkg>${kg(r.total)}</td><td>${inp("part", r.part, "", t("Part number"))}</td><td>${inp("note", r.note, "", t("Notes"))}</td><td>${ex}</td></tr>`;
    }).join("")
    + `</tbody></table><p class="muted" data-wtotal><span data-wsum>${esc(t("Total mass {m} kg", { m: kg(total) }))}</span>${doc.material ? "" : ` · ${esc(t("Steel assumed (7.85 g/cm³): set the part's material in Properties."))}`}</p><div data-wstock>${stockHtml(items, props, bar, !!onStock)}</div>`;
  dlg.querySelectorAll<HTMLInputElement | HTMLSelectElement>("[data-cp]").forEach(el => el.addEventListener("change", () => {
    const r = rows[Number(el.dataset.ci)], f = el.dataset.cp as "desc" | "part" | "note" | "mat" | "excl";
    const p = { ...(props[r.key] ?? {}) };
    delete p.bodies;
    if (f === "excl") { if ((el as HTMLInputElement).checked) p.excl = true; else delete p.excl; }
    else { const v = el.value.trim(); if (v) p[f] = v; else delete p[f]; }
    // The item's bodies go along, so the properties find the item again when its length or angles change.
    if (Object.keys(p).length) { p.bodies = [...items[Number(el.dataset.ci)].bodies]; props[r.key] = p; } else delete props[r.key];
    onProps?.(r.key, p);
    if (f === "mat" || f === "excl") refreshMass();
  }));
  const refreshMass = () => {
    const now = rowsOf(items, density, props, doc.bodies);
    dlg.querySelectorAll<HTMLElement>("#wld-cut-body tbody tr[data-ri]").forEach((tr, i) => {
      const c = tr.querySelector<HTMLElement>("[data-wkg]"); if (c) c.textContent = kg(now[i].total);
      const n = tr.querySelector<HTMLElement>("[data-witem]"); if (n) n.textContent = now[i].item ? String(now[i].item) : "—";
      tr.classList.toggle("wld-excl", now[i].excl);
    });
    const tot = dlg.querySelector<HTMLElement>("[data-wsum]");
    if (tot) tot.textContent = t("Total mass {m} kg", { m: kg(now.reduce((s, r) => s + r.total, 0)) });
    const st = dlg.querySelector<HTMLElement>("[data-wstock]");
    if (st) st.innerHTML = stockHtml(items, props, bar, !!onStock);
  };
  // The stock bar inputs are redrawn with the table, so one listener on the container serves them.
  const stockBox = dlg.querySelector<HTMLElement>("[data-wstock]")!;
  stockBox.addEventListener("toggle", ev => { if ((ev.target as HTMLElement).matches?.(".wld-plan")) planOpen = (ev.target as HTMLDetailsElement).open; }, true);
  stockBox.onchange = ev => {
    const el = ev.target as HTMLInputElement, k = el.dataset?.wbar as "len" | "kerf" | undefined;
    if (!k) return;
    const mm = Number(el.value) / UNITS[units.current].f;
    if (el.value.trim() && Number.isFinite(mm) && mm > 0) bar[k] = Math.round(mm * 1e6) / 1e6; else delete bar[k];
    onStock?.({ ...bar });
    stockBox.innerHTML = stockHtml(items, props, bar, !!onStock);
    stockBox.querySelector<HTMLInputElement>(`[data-wbar=${k}]`)?.focus();
  };
  dlg.querySelector<HTMLButtonElement>("[data-a=close]")!.onclick = () => dlg.close();
  dlg.querySelector<HTMLButtonElement>("[data-a=csv]")!.onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([cutListCsv(items, density, props, doc.material?.name, subs, bar, doc.bodies)], { type: "text/csv" }));
    a.download = `${doc.name}-cut-list.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  dlg.showModal();
  dlg.querySelector<HTMLButtonElement>("[data-a=close]")!.focus();
}
