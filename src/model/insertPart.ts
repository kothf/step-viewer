// Insert part (a part, STEP, IGES or BREP file as a body of this part): its panel, the picks that mate it, the arrows'
// numbers and its link to the part file it came from. The controller owns the draft, the preview and OK / Cancel.
import { MATE_LABEL } from "../asm/mateName";
import { fromPose, IDENTITY, poseAngles } from "../asm/math";
import { alignNow, placeGeo, tangentSide, tangentSides, type Geo } from "../asm/solver";
import type { Tf } from "../asm/types";
import { wireClearBox } from "../boxClearUi";
import { t } from "../i18n";
import { iconSet } from "../icons";
import type { RefGeo } from "../refPlane";
import { toast } from "../ui";
import { STD_FRAMES } from "../kernel/model";
import { atOrigin, mateGeo, newPartMate, partMateSide, partMateTypes, refInto, refMoved } from "./partMates";
import type { ImportFeature, Num, PartDoc, PartMate, PartMateRef, PartMateType, PlacedPart, V3 } from "./types";

const ICON = iconSet<PartMateType>({ coincident: "mCoincident", parallel: "mParallel", perpendicular: "mPerpendicular", tangent: "mTangent", concentric: "mConcentric", distance: "mDistance", angle: "mAngle" });
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const same = (a: PartMateRef, b: PartMateRef) => { const k = (r: PartMateRef) => JSON.stringify(r, (n, v) => (n === "hint" || n === "g" || n === "at" ? undefined : v)); return k(a) === k(b); };

const OWN_PLANE = (k: "XY" | "XZ" | "YZ") => t(k === "XZ" ? "Its Front plane" : k === "XY" ? "Its Top plane" : "Its Right plane");
const OWN_AXIS = (k: "X" | "Y" | "Z") => t("Its {axis} axis", { axis: k });

/** What the panel needs of the part controller. */
export interface InsertCtx {
  f: ImportFeature;
  placed(): PlacedPart | undefined;
  /** A reference of the model as shown now, and how it is called. */
  geo(r: PartMateRef): RefGeo | null;
  text(r: PartMateRef): string;
  /** The part's reference planes and axes standing before the feature. */
  datums(): { id: string; type: "plane" | "axis"; name: string }[];
  /** Standard planes as this part names them. */
  std(k: "XY" | "XZ" | "YZ"): string;
  name(): string;
  /** A length (mm) in the part's unit, without the unit's name. */
  length(v: number): string;
  /** A typed length (mm) or angle (rad); an ExprError when it is not one. */
  value(text: string, q: "length" | "angle"): number;
  unit: string;
  changed(): void;
  redraw(): void;
  group(legend: string, inner: string): string;
  numField(key: string, label: string, n: Num, q: "length" | "angle"): string;
}

export class InsertPartTool {
  /** The mate shown with its settings (its id), and the box the next click replaces. */
  private cur: string | null = null;
  private box: "a" | "b" | null = null;
  private forId: string | null = null;
  /** The angles typed last, so ±90° about Y keeps what was typed. */
  private typed: V3 | null = null;
  /** The source document while its configurations can be chosen, by feature id. */
  source: { id: string; doc: PartDoc } | null = null;

  constructor(private uid: () => string) {}

  private at(c: InsertCtx) {
    if (this.forId !== c.f.id) { this.forId = c.f.id; this.cur = null; this.box = null; this.typed = null; }
    return (c.f.mates ?? []).find(m => m.id === this.cur) ?? null;
  }
  tf(c: Pick<InsertCtx, "f" | "placed">): Tf { return c.placed()?.tf ?? c.f.tf ?? IDENTITY; }

  /** Where a mate's reference is now, in this part's coordinates. */
  geo(c: InsertCtx, r: PartMateRef, side: "a" | "b"): Geo | null {
    if (side === "b") { const g = c.geo(r); return g && mateGeo(g); }
    const tf = this.tf(c);
    if (r.plane && "std" in r.plane) { const p = STD_FRAMES[r.plane.std]; return placeGeo({ k: "plane", p: p.o, n: p.n }, tf); }
    if (r.line?.std) { const d: V3 = r.line.std === "X" ? [1, 0, 0] : r.line.std === "Y" ? [0, 1, 0] : [0, 0, 1]; return placeGeo({ k: "axis", p: [0, 0, 0], d, r: 0 }, tf); }
    const g = c.geo(refMoved(r, tf));
    return g && mateGeo(g);
  }
  private refText(c: InsertCtx, r: PartMateRef | undefined, side: "a" | "b") {
    if (!r) return "";
    if (side === "b") return c.text(r);
    return r.plane && "std" in r.plane ? OWN_PLANE(r.plane.std) : r.line?.std ? OWN_AXIS(r.line.std) : c.text(refMoved(r, this.tf(c)));
  }

  /** What a click does next: the panel's step and the status bar. */
  step(c: InsertCtx): string {
    const m = this.at(c), name = c.name(), bad = this.trouble(c.f, c.placed());
    if (bad) return bad;
    if (this.box) return this.box === "a" ? t("Click another face, edge or vertex of {name}.", { name }) : t("Click another face, edge, vertex or plane of this part.");
    if (m && !m.a) return t("Click the face, edge or vertex of {name} that goes there.", { name });
    if (m && !m.b) return t("Click what it goes on: a face, an edge, a vertex or a plane of this part.");
    const free = c.placed()?.free ?? 6, n = c.f.mates?.length ?? 0;
    if (n && !free) return t("{name} is held in place.", { name });
    if (n) return t("{name} can still move in {n} way. Click two more faces for another mate, or press OK.|{name} can still move in {n} ways. Click two more faces for another mate, or press OK.", { name, n: free });
    return t("Click a face of {name} and a face of this part to mate them, drag its arrows, or press OK to leave it here.", { name });
  }

  /** A click in the view or the tree. `own` = on the inserted body. */
  take(c: InsertCtx, item: PartMateRef, own: boolean) {
    const f = c.f, side = own ? "a" : "b", list = (f.mates ??= []);
    let m = this.at(c);
    if (this.box && this.box !== side) { toast(this.step(c), "warn"); return; }
    if (!m || (m.a && m.b && !this.box)) { m = { id: this.uid(), type: "coincident" }; list.push(m); this.cur = m.id; }
    const ref = own ? refInto(item, this.tf(c)) : structuredClone(item);
    // The same thing clicked again lets it go.
    if (m[side] && !this.box && same(m[side]!, ref)) { delete m[side]; if (!m.a && !m.b) this.drop(c, m.id); c.changed(); return; }
    m[side] = ref;
    this.box = null;
    this.settle(c, m);
    c.changed();
  }

  /** Both references are there: the type they take, with its value as they lie now. A type that still fits is kept. */
  private settle(c: InsertCtx, m: PartMate, type?: PartMateType) {
    if (!m.a || !m.b) return;
    // From where it stands now: a mate that cannot hold leaves it there.
    if (c.placed() && !c.placed()!.bad.length) c.f.tf = [...this.tf(c)];
    const ga = this.geo(c, m.a, "a"), gb = this.geo(c, m.b, "b");
    if (!ga || !gb) return;
    const fits = partMateTypes(ga, gb), was = m.value && m.type === type ? m.value : null;
    const next = newPartMate(m.id, type ?? (m.value && fits.includes(m.type) ? m.type : fits[0]), ga, gb, this.tf(c), m.a, m.b);
    if (was) next.value = was;
    const i = c.f.mates!.indexOf(m);
    c.f.mates![i] = next;
  }

  private drop(c: InsertCtx, id: string) {
    const i = (c.f.mates ?? []).findIndex(m => m.id === id);
    if (i < 0) return;
    c.f.mates!.splice(i, 1);
    if (this.cur === id) this.cur = null;
    this.box = null;
    if (!c.f.mates!.length) delete c.f.mates;
  }

  /** The feature as OK keeps it: mates picked by halves left out, standing where it was shown. */
  finish(f: ImportFeature, placed: PlacedPart | undefined) {
    f.mates = (f.mates ?? []).filter(m => m.a && m.b);
    if (!f.mates.length) delete f.mates;
    if (placed && !placed.bad.length) f.tf = placed.tf.map(v => Math.round(v * 1e12) / 1e12);
    if (atOrigin(f.tf)) delete f.tf;
  }

  /** The mates the shown preview could not hold, as the panel names them; "" when all hold. */
  trouble(f: ImportFeature, placed: PlacedPart | undefined): string {
    const ids = [...(placed?.bad ?? []), ...(placed?.lost ?? [])], names = (f.mates ?? []).map((m, i) => (ids.includes(m.id) ? `${i + 1}. ${t(MATE_LABEL[m.type])}` : "")).filter(Boolean);
    if (!names.length) return "";
    return placed!.bad.length ? t("These mates cannot hold together: {names}. Change or remove one.", { names: names.join(", ") }) : t("The face, edge or plane is gone for {names}. Pick it again or remove the mate.", { names: names.join(", ") });
  }

  /** The faces and edges of the mate in hand, for the colours of its two boxes. */
  picks(c: InsertCtx): { side: "a" | "b"; ref: PartMateRef }[] {
    const m = this.at(c);
    return m ? (["a", "b"] as const).filter(s => m[s]).map(s => ({ side: s, ref: s === "a" ? refMoved(m.a!, this.tf(c)) : m.b! })) : [];
  }

  panel(c: InsertCtx): string {
    const f = c.f, m = this.at(c), placed = c.placed(), off = new Set([...(placed?.bad ?? []), ...(placed?.lost ?? [])]);
    const btn = (attr: string, label: string, title = "") => `<button type="button" class="btn small" ${attr}${title ? ` title="${esc(title)}"` : ""}>${esc(label)}</button>`;
    const src = this.source?.id === f.id ? this.source.doc : null;
    const file = c.group(t("File"), `<p class="pm-count" translate="no">${esc(f.file)}</p>`
      + (src && (src.configs?.length ?? 0) > 1 ? `<label class="pm-field"><span>${esc(t("Configuration"))}</span><select data-ip="config">${src.configs!.map(x => `<option value="${esc(x.name)}"${x.name === (f.src?.config ?? src.config) ? " selected" : ""} translate="no">${esc(x.name)}</option>`).join("")}</select></label>` : "")
      + (f.src ? `<p class="pm-help muted" data-v="iplink">${esc(t("Linked: changes made in that part come in here."))}</p><div class="pm-mates">${btn('data-ip="update"', t("Update from file…"))}${btn('data-ip="break"', t("Break link"), t("Keep the body as it is now and stop following the file"))}</div>`
        : f.names ? `<p class="pm-help muted" data-v="iplink">${esc(t("Not linked: changes made in that part do not come in."))}</p><div class="pm-mates">${btn('data-ip="update"', t("Link to a file…"))}</div>` : ""));
    const rows = (f.mates ?? []).map((x, i) => {
      const text = `${this.refText(c, x.a, "a") || "…"} · ${this.refText(c, x.b, "b") || "…"}`, val = x.value ? ` ${x.type === "angle" ? `${+((x.value.v * 180) / Math.PI).toFixed(3)}°` : `${c.length(x.value.v)} ${t(c.unit)}`}` : "", kind = x.a && x.b ? t(MATE_LABEL[x.type]) + val : t("New mate");
      return `<li class="${off.has(x.id) ? "bad" : ""}"><button type="button" class="pm-mate${x === m ? " on" : ""}" data-pm="${i}" aria-pressed="${x === m}" title="${esc(text)}"><span aria-hidden="true">${ICON[x.type]}</span><span>${i + 1}. ${esc(kind)}<small translate="no">${esc(text)}</small></span>${off.has(x.id) ? `<span role="img" aria-label="${esc(t("Error"))}">⚠</span>` : ""}</button>`
        + `<button type="button" class="icon" data-pmx="${i}" title="${esc(t("Remove mate"))}" aria-label="${esc(t("Remove mate"))}: ${i + 1}. ${esc(kind)}">✕</button></li>`;
    }).join("");
    const sel = (side: "a" | "b") => {
      const label = side === "a" ? c.name() : t("This part"), r = m?.[side], text = this.refText(c, r, side), on = this.box ? this.box === side : !r && (side === "a" || !!m?.a);
      const opt = (v: string, l: string) => `<option value="${esc(v)}" translate="no">${esc(l)}</option>`;
      const planes = (["XZ", "XY", "YZ"] as const).map(k => opt(`p:${k}`, side === "b" ? c.std(k) : OWN_PLANE(k))).join("") + (["X", "Y", "Z"] as const).map(k => opt(`l:${k}`, side === "b" ? t(`${k} axis`) : OWN_AXIS(k))).join("");
      return `<div class="pm-field"><span class="pm-who" translate="no">${esc(label)}</span><button type="button" class="pm-box${on ? " focus" : ""}" data-pms="${side}" aria-label="${esc(label)}${text ? `: ${esc(text)}` : ""}" translate="no">${esc(text)}</button></div>`
        + (r ? "" : `<label class="pm-field"><span>${esc(t("Or a plane, axis"))}</span><select data-pmo="${side}"><option value=""></option>${planes}${side === "b" ? c.datums().map(d => opt(`${d.type === "plane" ? "d" : "x"}:${d.id}`, d.name)).join("") : ""}</select></label>`);
    };
    let edit = "";
    if (m?.a && m.b) {
      const ga = this.geo(c, m.a, "a"), gb = this.geo(c, m.b, "b"), i = f.mates!.indexOf(m);
      const fits = ga && gb ? partMateTypes(ga, gb) : [m.type];
      const turn = ga && gb && (partMateSide(m.type, ga, gb) || (m.type === "tangent" && tangentSides(ga, gb) === "inside"));
      edit = `<div class="pm-mates" role="group" aria-label="${esc(t("Mate type"))}">${fits.map(k => `<button type="button" class="btn small${m.type === k ? " on" : ""}" data-pmt="${k}" aria-pressed="${m.type === k}"><span aria-hidden="true">${ICON[k]}</span> ${esc(t(MATE_LABEL[k]))}</button>`).join("")}</div>`
        + (m.type === "distance" || m.type === "angle" ? c.numField(`mates.${i}.value`, m.type === "angle" ? t("Angle") : t("Distance"), m.value ?? { v: 0 }, m.type === "angle" ? "angle" : "length") : "")
        + (turn || m.type === "distance" || m.type === "angle" ? `<div class="pm-mates">${turn ? btn("data-pmturn", t(m.type === "tangent" ? "Other side" : "Flip alignment")) : ""}${m.type === "distance" || m.type === "angle" ? btn("data-pmflip", t("Flip dimension")) : ""}</div>` : "");
    }
    const mates = c.group(t("Mates"), (rows ? `<ul class="pm-items pm-pmates" aria-label="${esc(t("Mates"))}">${rows}</ul>` : "") + sel("a") + sel("b") + edit);
    const tf = this.tf(c), ang = poseAngles(tf, this.typed);
    const num = (k: string, label: string, v: string, u: string) => `<label class="pm-field"><span>${esc(label)}</span><span class="pm-in"><input type="text" inputmode="decimal" data-k="${k}" data-q="${u === "°" ? "angle" : "length"}" data-neg value="${esc(v)}" spellcheck="false" /><span class="muted">${u}</span></span></label>`;
    const move = c.group(t("Position"), (["X", "Y", "Z"] as const).map((k, i) => num(`ip${k}`, k, c.length(tf[[3, 7, 11][i]]), c.unit)).join("")
      + (["X", "Y", "Z"] as const).map((k, i) => num(`ir${k}`, t("Turn about {axis}", { axis: k }), String(Math.round(ang[i] * 1e4) / 1e4 + 0), "°")).join("")
      + (atOrigin(f.tf) || f.mates?.length ? "" : `<div class="pm-mates">${btn('data-ip="origin"', t("Place at the origin"), t("Its origin on this part's origin, not turned"))}</div>`));
    return mates + move + file;
  }

  bind(pm: HTMLElement, c: InsertCtx, act: { update(): void; config(name: string): void; ok(): void }) {
    const m = this.at(c);
    const on = (sel: string, fn: (el: HTMLElement) => void) => pm.querySelectorAll<HTMLElement>(sel).forEach(el => el.addEventListener("click", () => fn(el)));
    on("[data-pm]", el => { const id = c.f.mates![+el.dataset.pm!].id; this.cur = this.cur === id ? null : id; this.box = null; c.redraw(); });
    on("[data-pmx]", el => { this.drop(c, c.f.mates![+el.dataset.pmx!].id); c.changed(); });
    on("[data-pmt]", el => { if (m) { this.settle(c, m, el.dataset.pmt as PartMateType); c.changed(); } });
    on("[data-pmflip]", () => { if (m) { if (m.flip) delete m.flip; else m.flip = true; c.changed(); } });
    on("[data-pmturn]", () => {
      const ga = m?.a && this.geo(c, m.a, "a"), gb = m?.b && this.geo(c, m.b, "b");
      if (!m || !ga || !gb) return;
      const k = partMateSide(m.type, ga, gb), now = m.type === "tangent" ? tangentSide(ga, gb) : alignNow(ga, gb);
      if (k) m[k] = (m[k] ?? now) === "aligned" ? "anti" : "aligned"; else if (m.flip) delete m.flip; else m.flip = true;
      c.changed();
    });
    pm.querySelectorAll<HTMLElement>("[data-pms]").forEach(b => {
      const side = b.dataset.pms as "a" | "b", name = side === "a" ? c.name() : t("This part");
      const pick = () => { this.box = m?.a && m.b && this.box !== side ? side : null; c.redraw(); };
      b.addEventListener("click", pick);
      wireClearBox(b, { key: `pm${side}`, name, filled: !!m?.[side], clear: () => { if (!m) return; delete m[side]; if (!m.a && !m.b) this.drop(c, m.id); this.box = null; c.changed(); }, pick });
    });
    pm.querySelectorAll<HTMLSelectElement>("[data-pmo]").forEach(s => s.addEventListener("change", () => {
      const [k, id] = s.value.split(":"), own = s.dataset.pmo === "a";
      if (!id) return;
      const r = { p: { plane: { std: id as "XY" } }, l: { line: { std: id as "X" } }, d: { plane: { plane: id } }, x: { line: { axis: id } } }[k] as PartMateRef;
      if (m?.a && m.b) this.box = own ? "a" : "b";
      this.take(c, r, own);
    }));
    pm.querySelectorAll<HTMLInputElement>("input[data-k^=ip], input[data-k^=ir]").forEach(inp => inp.addEventListener("keydown", e => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      inp.dispatchEvent(new Event("change"));
      if (!inp.hasAttribute("aria-invalid")) act.ok();
    }));
    on('[data-ip="origin"]', () => { delete c.f.tf; this.typed = null; c.changed(); });
    on('[data-ip="break"]', () => { delete c.f.src; c.changed(); });
    on('[data-ip="update"]', () => act.update());
    pm.querySelector<HTMLSelectElement>('select[data-ip="config"]')?.addEventListener("change", e => act.config((e.target as HTMLSelectElement).value));
  }

  /** A typed position (`ipX`) or turn (`irX`). The mates then pull the body back to where they hold it. */
  typeAt(c: InsertCtx, key: string, text: string) {
    const i = "XYZ".indexOf(key[2]), tf = [...this.tf(c)];
    if (key[1] === "p") { tf[[3, 7, 11][i]] = c.value(text, "length"); c.f.tf = tf; }
    else {
      const ang = poseAngles(tf, this.typed);
      ang[i] = (c.value(text, "angle") * 180) / Math.PI;
      this.typed = ang;
      c.f.tf = fromPose([tf[3], tf[7], tf[11]], ang);
    }
  }
  /** Moves the body by an arrow: `v` = its place along axis 0, 1 or 2. */
  dragTo(c: Pick<InsertCtx, "f" | "placed">, axis: number, v: number) { const tf = [...this.tf(c)]; tf[[3, 7, 11][axis]] = v; c.f.tf = tf; }
}
