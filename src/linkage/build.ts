/**
 * Builds the assembly of a synthesised four-bar (docs/FRS-linkage.md FR-LS-008): Ground, Crank, Coupler and
 * Rocker bars on XY in layers, pin joints as concentric + coincident mates, a motion study with a motor that
 * turns the crank once and a trace at the coupler point. Made through the macro API, so the parts are plain
 * sketches and extrudes the user can edit.
 */
import { makeMc, type ScriptHost } from "../script/api";
import type { AsmDoc, Tf } from "../asm/types";
import type { MotionStudy } from "../motion/types";
import { uid } from "../model/doc";
import { pose, rockerPivot, type Linkage, type Pt } from "./synth";

export interface LinkageBuild {
  doc: AsmDoc;
  /** Component ids by role (`rocker` = the slider block of a slider-crank). */
  ids: { ground: string; crank: string; coupler: string; rocker: string };
  /** Bar width and plate thickness used (mm). */
  w: number;
  t: number;
  /** The coupler point in the coupler's own coordinates. */
  p: [number, number, number];
  /** The concentric mate at the crank pivot (the motor's mate). */
  motorMate: string;
}

const host: ScriptHost = { async build() { throw new Error("no builds while making a linkage"); } };

/** Bar width for links of this size: about 8 % of the largest link, whole millimetres, at least 4 mm. */
export function barWidth(L: Linkage): number {
  const s = Math.max(L.a, L.b, L.c, L.d, L.p);
  return Math.max(4, Math.round(0.08 * s));
}

/** Points round the hull of circles of radius r about each centre (convex hull of 24 samples each). */
function hull(centres: Pt[], r: number): Pt[] {
  const pts: Pt[] = [];
  for (const c of centres) for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI * 2) / 24;
    pts.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]);
  }
  pts.sort((u, v) => u[0] - v[0] || u[1] - v[1]);
  const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: Pt[] = [], upper: Pt[] = [];
  for (const p of pts) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 1e-9) lower.pop(); lower.push(p); }
  for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 1e-9) upper.pop(); upper.push(p); }
  return lower.slice(0, -1).concat(upper.slice(0, -1)).map(([x, y]) => [round(x), round(y)] as Pt);
}
const round = (v: number) => Math.round(v * 1e4) / 1e4;

/** The tool mark of motion generation: from the coupler point 1.5 bar widths along `beta`. */
export function toolSlot(px: number, py: number, beta: number, w: number): { tip: Pt } {
  const len = 1.5 * w;
  return { tip: [round(px + len * Math.cos(beta)), round(py + len * Math.sin(beta))] };
}

/** A placement: turned by `ang` about Z, origin at (x, y, z). */
export function tfAt(x: number, y: number, z: number, ang: number): Tf {
  const c = Math.cos(ang), s = Math.sin(ang);
  return [c, -s, 0, x, s, c, 0, y, 0, 0, 1, z];
}

/** The slider's travel along its line (from A0, mm): least and most over a crank turn. */
export function sliderTravel(L: Linkage): [number, number] {
  const ux = Math.cos(L.th0), uy = Math.sin(L.th0);
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < 360; i++) {
    const P = pose(L, L.th0 + (i * Math.PI) / 180);
    if (Math.abs(P.raw) > 1) continue;
    const x = (P.B[0] - L.a0[0]) * ux + (P.B[1] - L.a0[1]) * uy;
    lo = Math.min(lo, x); hi = Math.max(hi, x);
  }
  return lo <= hi ? [lo, hi] : [0, 0];
}

/** Where each bar sits with the crank at `theta`: the placements the solver starts from. */
export function placements(L: Linkage, theta: number, t: number) {
  const P = pose(L, theta), B0 = rockerPivot(L);
  const dir = (a: Pt, b: Pt) => Math.atan2(b[1] - a[1], b[0] - a[0]);
  return {
    ground: tfAt(L.a0[0], L.a0[1], 0, L.th0),
    crank: tfAt(L.a0[0], L.a0[1], t, theta),
    coupler: tfAt(P.A[0], P.A[1], 2 * t, dir(P.A, P.B)),
    rocker: L.slider ? tfAt(P.B[0], P.B[1], t, L.th0) : tfAt(B0[0], B0[1], t, dir(B0, P.B)),
  };
}

/**
 * The assembly of linkage `L` with the crank at `theta` (the first target point's angle), named `name`.
 * `dir` = the way the crank turns to run along the points (+1 anticlockwise). `beta` (motion generation,
 * FR-LS-021) = the tool's direction in the coupler's own axes (from A towards B = 0): the plate then reaches
 * past the coupler point along it and a slot from the point marks the direction.
 */
export function buildLinkage(L: Linkage, theta: number, dir: 1 | -1, name = "Linkage", beta?: number): LinkageBuild {
  const w = barWidth(L), t = Math.max(2, Math.round(w / 2)), r = w / 2, hole = Math.max(1, round(w / 4));
  const run = makeMc(null, host, { version: "", log() { /* no console */ } });
  const mc = run.mc as unknown as McLike;
  const a = mc.newAsm(name);

  /** A straight bar from (0, 0) to (len, 0) with a hole at each end. */
  const bar = (part: string, len: number) => {
    const pt = a.newPart(part);
    const s = pt.sketch("XY");
    s.slot(0, 0, len, 0, w);
    const h0 = s.circle(0, 0, hole), h1 = s.circle(len, 0, hole);
    const body = pt.extrude(s, t);
    return { pt, body, h0, h1 };
  };
  const slider = !!L.slider;
  const e = L.e ?? 0, side = e < 0 ? -1 : 1;
  const crank = bar("Crank", L.a);
  let ground: { pt: PartH; body: Feat; h0: { id: string }; h1?: { id: string }; rail?: Feat; railFace?: string };
  let rocker: { pt: PartH; body: Feat; h0: { id: string }; h1: { id: string }; face?: string };
  if (!slider) {
    ground = bar("Ground", L.d);
    rocker = bar("Rocker", L.c);
  } else {
    // Ground: a plate under the crank pivot and the slider's travel, with a raised rail along the slider line
    // (ground's own X = the line's direction, the line at y = e); the block runs against the rail's side.
    const [lo, hi] = sliderTravel(L);
    const x0 = round(Math.min(lo, 0) - 2 * w), x1 = round(Math.max(hi, 0) + 2 * w);
    const pt = a.newPart("Ground");
    const s = pt.sketch("XY");
    s.polyline(hull([[0, 0], [x0, e], [x1, e], [x0, e + side * 1.5 * w], [x1, e + side * 1.5 * w]], r));
    const h0 = s.circle(0, 0, hole);
    const body = pt.extrude(s, t);
    const rs = pt.sketch("XY");
    const rl = rs.rect(round((x0 + x1) / 2), round(e + side * 1.5 * w), round(x1 - x0), w);
    const rail = pt.extrude(rs, 2 * t);
    ground = { pt, body, h0, rail, railFace: side > 0 ? rl[0] : rl[2] };
    // The block: 2w square about its pin, the side towards the rail is the one held against it.
    const bp = a.newPart("Slider");
    const bs = bp.sketch("XY");
    const bl = bs.rect(0, 0, 2 * w, 2 * w);
    const bh = bs.circle(0, 0, hole);
    const bb = bp.extrude(bs, t);
    rocker = { pt: bp, body: bb, h0: bh, h1: bh, face: side > 0 ? bl[2] : bl[0] };
  }

  // The coupler: a plate round A (0, 0), B (b, 0) and the coupler point, a small hole marking the point.
  const px = round(L.p * Math.cos(L.al)), py = round(L.p * Math.sin(L.al));
  const cp = a.newPart("Coupler");
  const cs = cp.sketch("XY");
  const far = Math.hypot(px, py) > r && Math.hypot(px - L.b, py) > r;
  const tool = beta === undefined ? null : toolSlot(px, py, beta, w);
  const centres: Pt[] = far || tool ? [[0, 0], [L.b, 0], [px, py]] : [[0, 0], [L.b, 0]];
  if (tool) centres.push(tool.tip);
  cs.polyline(hull(centres, r));
  const cA = cs.circle(0, 0, hole), cB = cs.circle(L.b, 0, hole);
  if (tool) cs.slot(px, py, tool.tip[0], tool.tip[1], Math.max(1, round(hole)));
  else if (far) cs.circle(px, py, Math.max(0.5, round(hole / 2)));
  const cBody = cp.extrude(cs, t);

  const G = a.insert(ground.pt, { name: "Ground" });
  const C = a.insert(crank.pt, { name: "Crank" });
  const K = a.insert(cp, { name: "Coupler" });
  const R = a.insert(rocker.pt, { name: slider ? "Slider" : "Rocker" });

  const motor = a.mate("concentric", G.ref(ground.body.face(ground.h0)), C.ref(crank.body.face(crank.h0)), { name: "Crank pivot" });
  a.mate("coincident", G.ref(ground.body.face("top")), C.ref(crank.body.face("bottom")));
  a.mate("concentric", C.ref(crank.body.face(crank.h1)), K.ref(cBody.face(cA)), { name: "Crank pin" });
  a.mate("coincident", C.ref(crank.body.face("top")), K.ref(cBody.face("bottom")));
  if (!slider) {
    a.mate("concentric", K.ref(cBody.face(cB)), R.ref(rocker.body.face(rocker.h1)), { name: "Rocker pin" });
    a.mate("concentric", R.ref(rocker.body.face(rocker.h0)), G.ref(ground.body.face(ground.h1!)), { name: "Rocker pivot" });
    a.mate("coincident", G.ref(ground.body.face("top")), R.ref(rocker.body.face("bottom")));
  } else {
    a.mate("concentric", K.ref(cBody.face(cB)), R.ref(rocker.body.face(rocker.h0)), { name: "Slider pin" });
    a.mate("coincident", G.ref(ground.body.face("top")), R.ref(rocker.body.face("bottom")));
    a.mate("coincident", G.ref(ground.rail!.face(ground.railFace!)), R.ref(rocker.body.face(rocker.face!)), { name: "Slider rail" });
  }

  const out = run.finishAsm();
  if (!out) throw new Error("linkage: no assembly made");
  const doc = out.doc;
  const byName = (n: string) => doc.components.find(c => c.name === n)!;
  const ids = { ground: byName("Ground").id, crank: byName("Crank").id, coupler: byName("Coupler").id, rocker: byName(slider ? "Slider" : "Rocker").id };
  const at = placements(L, theta, t);
  for (const k of ["ground", "crank", "coupler", "rocker"] as const) doc.components.find(c => c.id === ids[k])!.tf = at[k];
  const motorMate = (motor as { id: string }).id;

  const p: [number, number, number] = [px, py, t];
  const study: MotionStudy = {
    id: uid("mo_"), name: "Crank turn", duration: 4, fps: 30, play: "loop",
    tracks: [{ id: uid("tr_"), kind: "motor", mate: motorMate, motion: "rotary", profile: "constant", speed: 15, start: 0, end: 4, ...(dir < 0 ? { flip: true } : {}) }],
    traces: [{ id: uid("tp_"), comp: ids.coupler, p, color: "#e8590c" }],
  };
  doc.motions = [study];
  return { doc, ids, w, t, p, motorMate };
}

/** The bits of the macro API this file uses. */
interface Feat { face(which: string | { id: string }): unknown }
interface Sk { slot(...a: number[]): unknown; circle(x: number, y: number, r: number): { id: string }; polyline(p: Pt[]): unknown; rect(cx: number, cy: number, w: number, h: number): string[] }
interface PartH { sketch(on: string): Sk; extrude(s: Sk, d: number): Feat }
interface Comp { ref(face: unknown): unknown }
interface AsmH {
  newPart(n: string): PartH;
  insert(p: PartH, o?: { name?: string }): Comp;
  mate(type: string, a: unknown, b: unknown, o?: { name?: string }): unknown;
}
interface McLike { newAsm(n: string): AsmH }
