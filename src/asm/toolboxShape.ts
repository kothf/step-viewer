// Toolbox pictures (FR-ASM-028): a standard part as a few simple solids in its own axes (Z = the part's
// axis, as `fastenerPart` builds it), used for the panel's side views with dimensions, the cards'
// pictograms, the mass estimate and the see-through preview on a hole. Pure: no DOM, no three.js.
import { DOME_BASE, INSERT_BANDS, crossRecess, fastenerInfo, shapeKind, type FastenerKind } from "./fasteners";
import { isPanelKind, panelSteps } from "./panelParts";
import { isSocketKind } from "./sockets";
import { isTransformerKind } from "./transformers";
import { ON_SCREW_HOLE, isConnectorKind } from "./connectors";
import { CHASSIS_ON_HOLE, isChassisKind } from "./chassisParts";
import { pinDia, roundedProfile } from "./panelSteps";

/** A solid of revolution about Z: the closed profile in (r, z), r ≥ 0. */
export interface RevSolid { t: "rev"; pts: [number, number][]; neg?: boolean }
/** A hexagonal prism on Z, `s` across flats (flats square to X), from z0 to z1, with an optional bore radius `ri`. */
export interface HexSolid { t: "hex"; s: number; z0: number; z1: number; ri?: number; neg?: boolean }
/** A box centred on Z: `x` along X, `y` along Y, from z0 to z1. */
export interface BoxSolid { t: "box"; x: number; y: number; z0: number; z1: number; neg?: boolean }
/** A plate of thickness `y` centred on the XZ plane, with its outline in (x, z). */
export interface PlateSolid { t: "plate"; pts: [number, number][]; y: number; neg?: boolean }
export type ShapeSolid = RevSolid | HexSolid | BoxSolid | PlateSolid;

/** A dimension on the side view (X across, Z up): horizontal between x = a and b at z = at, or vertical between z = a and b at x = at. */
export interface ShapeDim { sym: string; val: number; axis: "h" | "v"; a: number; b: number; at: number }

/** A split ring seen from above (Z): inside/outside radius, the opening's width on +X, and the shaft or bore radius drawn dashed. */
export interface RingPlan { ri: number; ro: number; g: number; rd: number }

/** A fan seen from the front (along Z): square frame side `a`, bore and hub radii, mounting hole pitch and radius, spoke width. */
export interface FanPlan { a: number; rb: number; rh: number; pitch: number; rm: number; w: number }

export interface ToolShape { solids: ShapeSolid[]; dims: ShapeDim[]; plan?: RingPlan; fan?: FanPlan }

const rect = (r0: number, r1: number, z0: number, z1: number): [number, number][] => [[r0, z0], [r1, z0], [r1, z1], [r0, z1]];
const ring = (ro: number, ri: number, z0: number, z1: number): RevSolid => ({ t: "rev", pts: rect(ri, ro, z0, z1) });

/** Area of a drawn Torx socket: the round of Ø b with six points of Ø 0.26 a on it, out to Ø a. */
export function torxArea(a: number, b: number): number {
  const R = b / 2, r = 0.13 * a, D = 0.37 * a;
  // the part of each point's circle outside the round
  const c = (R * R + D * D - r * r) / (2 * R * D), e = (r * r + D * D - R * R) / (2 * r * D);
  const lens = R * R * Math.acos(c) + r * r * Math.acos(e) - 0.5 * Math.sqrt((-D + r + R) * (D + r - R) * (D - r + R) * (D + r + R));
  return Math.PI * R * R + 6 * (Math.PI * r * r - lens);
}
const torxRadius = (a: number, b: number) => Math.sqrt(torxArea(a, b) / Math.PI);

/** A socket's shape with the tube standing in it at `tf` (upright or turned over), for the preview on a hole. */
export function withTube(socket: ToolShape, tube: ToolShape, tf: ArrayLike<number>): ToolShape {
  const s = tf[10] < 0 ? -1 : 1, z = (v: number) => s * v + tf[11], span = (q: { z0: number; z1: number }) => ({ z0: Math.min(z(q.z0), z(q.z1)), z1: Math.max(z(q.z0), z(q.z1)) });
  const moved = tube.solids.map((q): ShapeSolid => (q.t === "rev" || q.t === "plate" ? { ...q, pts: q.pts.map(([x, v]): [number, number] => [x, z(v)]) } : { ...q, ...span(q) }));
  return { solids: [...socket.solids, ...moved], dims: [] };
}

/** The part of `kind`, size row `size`, length `L` (screws, pins, keys) as simple solids plus its main dimensions. */
export function fastenerShape(kind: FastenerKind, size: string, L = 0): ToolShape {
  const info = fastenerInfo(kind), r = info.table[size];
  const std = kind;
  kind = shapeKind(kind);
  const s: ShapeSolid[] = [], dims: ShapeDim[] = [];
  let plan: RingPlan | undefined, fan: FanPlan | undefined;
  const hd = (sym: string, val: number, at: number) => dims.push({ sym, val, axis: "h", a: -val / 2, b: val / 2, at });
  const vd = (sym: string, val: number, a: number, b: number, at: number) => dims.push({ sym, val, axis: "v", a, b, at });
  const d = r.d;
  if (info.group === "Fans" && r.bw) {
    // Radial blower seen from the side: the body, the inlet through the top.
    const a = d, t = r.ft!, w = r.bt!;
    s.push({ t: "box", x: a, y: a, z0: 0, z1: t }, { t: "rev", pts: rect(0, r.D! / 2, t - w, t), neg: true });
    hd("A", a, 0); hd("D", r.D!, t); vd("T", t, 0, t, a / 2 * 1.15);
    return { solids: s, dims };
  }
  if (info.group === "Fans") {
    const a = d, t = r.ft!;
    s.push({ t: "box", x: a, y: a, z0: 0, z1: t }, { t: "rev", pts: rect(0, r.D! / 2, 0, t), neg: true }, { t: "rev", pts: rect(0, r.dc! / 2, 0, t) });
    fan = { a, rb: r.D! / 2, rh: r.dc! / 2, pitch: r.fp!, rm: r.fh! / 2, w: Math.max(1, 0.05 * a) };
    // Seen from the front: frame side across the bottom, hole pitch up the right.
    dims.push({ sym: "A", val: a, axis: "h", a: -a / 2, b: a / 2, at: -a / 2 }, { sym: "P", val: r.fp!, axis: "v", a: -r.fp! / 2, b: r.fp! / 2, at: a / 2 });
    return { solids: s, dims, fan };
  }
  if (isPanelKind(kind)) {
    for (const st of panelSteps(kind, r.x!)) {
      if (st.off) continue;
      const x = st.at?.[0].v ?? 0, a = st.z.v, b = a + st.l.v, neg = st.neg || undefined;
      const slab = (cx: number, w: number, y: number) => s.push({ t: "plate", y, neg, pts: [[cx - w / 2, a], [cx + w / 2, a], [cx + w / 2, b], [cx - w / 2, b]] });
      // What is cut from above or in front shows from the side only as an outline.
      if (st.cross || (st.front && !st.neg)) continue;
      if (st.poly || st.front) { if (st.front) s.push({ t: "plate", y: 0.1, neg, pts: st.poly ? st.poly.map(([p, z]) => [p.v, z.v]) : [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [st.at![0].v + (i * st.r![0].v) / 2, st.at![1].v + (j * st.r![1].v) / 2]) }); continue; }
      if (st.side) s.push({ t: "plate", y: st.l.v, neg, pts: st.side.map(([p, z]) => [p.v, z.v]) });
      else if (st.pins) { const pd = pinDia(st.pins.d).v; for (const [px] of st.pins.at) slab(px, pd, (Math.PI * pd) / 4); }
      else if (st.rev) s.push({ t: "rev", neg, pts: roundedProfile(st.rev.map(([r, z]) => [r.v, z.v]), st.radii?.map(r => r?.v ?? 0)) });
      else if (st.oval) slab(x, st.oval[0].v, st.oval[1].v * 0.75);
      else if (st.r) slab(x, st.r[0].v, st.r[1].v);
      else if (st.h) s.push({ t: "hex", s: st.h.v, z0: a, z1: b, neg });
      else if (st.at) slab(x, st.c!.v, (Math.PI * st.c!.v) / 4);
      else {
        const R = st.c!.v / 2, q = st.round?.v ?? 0;
        s.push({ t: "rev", neg, pts: [[0, a], [R, a], ...(q ? Array.from({ length: 7 }, (_, i) => { const w = (i * Math.PI) / 12; return [R - q + q * Math.cos(w), b - q + q * Math.sin(w)] as [number, number]; }) : [[R, b] as [number, number]]), [0, b]] });
      }
    }
    // The size across and the heights above and below the panel.
    const at = s.flatMap(q => q.neg ? [] : q.t === "plate" || q.t === "rev" ? q.pts.map(([x, z]) => [q.t === "rev" ? Math.abs(x) : x, z]) : q.t === "hex" ? [[q.s / Math.sqrt(3), q.z0], [0, q.z1]] : []);
    const zs = at.map(q => q[1]), hi = Math.max(...zs), lo = Math.min(...zs), xm = Math.max(...at.map(q => q[0])), wide = (isSocketKind(kind) ? r.x!.FlangeL ?? r.x!.EarL ?? r.x!.RimDia ?? r.x!.TabL ?? r.x!.FlangeDia ?? r.x!.Side : isChassisKind(kind) ? r.x!.FlangeW ?? r.x!.FlangeDia : isConnectorKind(kind) ? r.x!.FlangeL ?? r.x!.FlangeDia ?? r.x!.CapDia : undefined) ?? r.x!.FlangeW ?? r.x!.PlateW ?? r.x!.Dia ?? r.x!.BodyW ?? r.x!.HeadDia ?? r.x!.BodyDia ?? r.x!.HexFlats ?? r.x!.Side, c = ON_SCREW_HOLE.includes(kind) || CHASSIS_ON_HOLE.includes(kind) || isTransformerKind(kind) ? r.x!.HolePitch / 2 : 0;
    dims.push({ sym: "W", val: wide, axis: "h", a: c - wide / 2, b: c + wide / 2, at: hi });
    if (r.D) dims.push({ sym: "D", val: r.D, axis: "h", a: -r.D / 2, b: r.D / 2, at: lo });
    if (hi > 0.05) vd("H", hi, 0, hi, xm * 1.1);
    if (lo < -0.05) vd("L", -lo, lo, 0, -xm);
    return { solids: s, dims };
  }
  switch (kind) {
    case "iso4762": case "iso4017": case "iso4014": case "iso7380": {
      s.push({ t: "rev", pts: rect(0, d / 2, -L, 0) });
      const k = r.k!;
      if (kind === "iso4017" || kind === "iso4014") s.push({ t: "hex", s: r.s!, z0: 0, z1: k });
      else if (kind === "iso7380") s.push({ t: "rev", pts: [[0, 0], [r.dk! / 2, 0], [Math.max(d / 2, r.dk! / 2 - k * Math.tan((25 * Math.PI) / 180)), k], [0, k]] });
      else s.push({ t: "rev", pts: rect(0, r.dk! / 2, 0, k) });
      if (r.t) s.push({ t: "hex", s: r.s!, z0: k - r.t, z1: k, neg: true });
      const w = kind === "iso4017" || kind === "iso4014" ? r.s! / Math.sqrt(3) : r.dk! / 2;
      hd("d", d, -L);
      if (kind === "iso4017" || kind === "iso4014") hd("s", r.s!, k); else hd("dk", r.dk!, k);
      vd("L", L, -L, 0, w + 0.15 * w);
      vd("k", k, 0, k, -w - 0.15 * w);
      break;
    }
    case "iso7045": case "iso7046": {
      // Pan or countersunk head with a cross recess or Torx socket; tapping screws end in a point.
      const flat = kind === "iso7046", k = r.k!, R = r.dk! / 2, top = flat ? 0 : k, y = r.y ?? 0;
      if (flat) s.push({ t: "rev", pts: [[0, 0], [R, 0], ...(r.ct ? [[R, -r.ct] as [number, number]] : []), [d / 2, -k], [0, -k]] }, { t: "rev", pts: rect(0, d / 2, y - L, -k) });
      else s.push({ t: "rev", pts: rect(0, d / 2, y - L, 0) }, { t: "rev", pts: rect(0, R, 0, k) });
      if (y) s.push({ t: "rev", pts: [[0, -L], [0.05 * d, -L], [d / 2, y - L], [0, y - L]] });
      if (r.tx) s.push({ t: "rev", pts: rect(0, torxRadius(r.tx, r.tb!), top - r.t!, top), neg: true });
      else {
        const { w, t } = crossRecess(r.cm!);
        s.push({ t: "box", x: r.cm!, y: w, z0: top - t, z1: top, neg: true }, { t: "box", x: w, y: r.cm! - w, z0: top - t, z1: top, neg: true });
      }
      hd("dk", r.dk!, top); hd("d", d, -L);
      vd("L", L, -L, 0, R * 1.15);
      if (!flat) vd("k", k, 0, k, -R * 1.15);
      break;
    }
    case "din976":
      s.push({ t: "rev", pts: rect(0, d / 2, -L, 0) });
      hd("d", d, 0); vd("L", L, -L, 0, d * 0.6 + 0.02 * L);
      break;
    case "din1587": {
      const R = r.dc! / 2, z = r.ht! - R, n = 12;
      s.push({ t: "hex", s: r.s!, z0: 0, z1: r.m! }, { t: "rev", pts: [[0, r.m!], [R, r.m!], ...Array.from({ length: n + 1 }, (_, i) => { const a = (i * Math.PI) / 2 / n; return [R * Math.cos(a), z + R * Math.sin(a)] as [number, number]; })] },
        { t: "rev", pts: rect(0, d / 2, 0, r.bd!), neg: true });
      hd("s", r.s!, 0); vd("h", r.ht!, 0, r.ht!, r.s! / Math.sqrt(3) * 1.15);
      break;
    }
    case "din315": {
      const R = r.dc! / 2, E = r.we! / 2, H = r.ht!, lo = 0.15 * H, m = r.m!, g = r.wg!, wr = 0.42 * Math.min(E - R, H - m);
      const corner = (x: number, z: number, a0: number): [number, number][] => Array.from({ length: 7 }, (_, i) => { const a = a0 + (i * Math.PI) / 12; return [x + wr * Math.cos(a), z + wr * Math.sin(a)]; });
      const wing: [number, number][] = [[R * 0.98, lo], ...corner(E - wr, lo + wr, -Math.PI / 2), ...corner(E - wr, H - wr, 0), ...corner(R + wr, H - wr, Math.PI / 2)];
      s.push(ring(R, d / 2, 0, m), { t: "plate", pts: wing, y: g }, { t: "plate", pts: wing.map(([x, z]) => [-x, z]), y: g });
      hd("e", r.we!, H); vd("h", H, 0, H, E * 1.12); hd("d", d, 0);
      break;
    }
    case "din562":
      s.push({ t: "box", x: r.s!, y: r.s!, z0: 0, z1: r.m! }, { t: "rev", pts: rect(0, d / 2, 0, r.m!), neg: true });
      hd("s", r.s!, 0); vd("m", r.m!, 0, r.m!, r.s! / 2 * 1.15);
      break;
    case "gland": {
      const H = r.ht!, B = r.B!, R = 0.45 * r.s!;
      s.push({ t: "rev", pts: rect(0, d / 2, -B, 0) }, { t: "hex", s: r.s!, z0: 0, z1: 0.35 * H }, { t: "rev", pts: rect(0, R, 0.35 * H, 0.4 * H) }, { t: "hex", s: r.s!, z0: 0.4 * H, z1: 0.8 * H },
        { t: "rev", pts: [[0, 0.8 * H], [R, 0.8 * H], [R - 0.2 * H * Math.tan((25 * Math.PI) / 180), H], [0, H]] }, { t: "rev", pts: rect(0, r.d1! / 2, -B, H), neg: true });
      hd("d", d, -B); hd("D", r.d1!, H); vd("H", H, 0, H, r.s! * 0.62); vd("L", B, -B, 0, -r.s! * 0.62);
      break;
    }
    case "glandnut":
      s.push({ t: "hex", s: r.s!, z0: 0, z1: r.m!, ri: d / 2 });
      hd("s", r.s!, 0); vd("m", r.m!, 0, r.m!, r.s! / Math.sqrt(3) * 1.15);
      break;
    case "ms35489": {
      const g = r.B!, c = r.c!, R = r.dc! / 2;
      s.push(ring(r.D! / 2, d / 2, -g, 0), ring(R, d / 2, 0, c), ring(R, d / 2, -g - c, -g));
      hd("D", r.D!, -g - c); hd("d", d, c); vd("g", g, -g, 0, R * 1.15);
      break;
    }
    case "foot": {
      const B = r.B!, R = r.D! / 2, top = std === "footw" ? R - B * Math.tan((10 * Math.PI) / 180) : R;
      s.push({ t: "rev", pts: [[0, 0], [R, 0], [top, B], [0, B]] }, { t: "rev", pts: rect(0, r.dk! / 2, B - r.t!, B), neg: true }, { t: "rev", pts: rect(0, r.d1! / 2, 0, B - r.t!), neg: true });
      hd("D", r.D!, 0); hd("C", r.dk!, B); vd("H", B, 0, B, R * 1.15);
      break;
    }
    case "bumper":
      s.push({ t: "rev", pts: rect(0, r.D! / 2, 0, r.B!) });
      hd("D", r.D!, 0); vd("H", r.B!, 0, r.B!, r.D! / 2 * 1.15);
      break;
    case "bumperd": {
      // A straight rim, then a cap of a ball.
      const a = r.D! / 2, h0 = DOME_BASE * r.B!, h = r.B! - h0, R = (a * a + h * h) / (2 * h), n = 16, w = Math.asin(Math.min(1, a / R)) * (h > a ? -1 : 1) + (h > a ? Math.PI : 0);
      s.push({ t: "rev", pts: [[0, 0], [a, 0], ...Array.from({ length: n + 1 }, (_, i) => { const q = w * (1 - i / n); return [R * Math.sin(q), r.B! - R + R * Math.cos(q)] as [number, number]; })] });
      hd("D", r.D!, 0); vd("H", r.B!, 0, r.B!, a * 1.15);
      break;
    }
    case "handle": {
      // Seen from the side: the rod's outline; `y` gives it the round rod's section area.
      const D = r.D!, W = r.w!, H = r.ht!, R = 2 * D, z = H - D / 2 - R, q = D / 2;
      const bend = (x: number, rr: number, a0: number, a1: number) => Array.from({ length: 9 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / 8; return [x + rr * Math.cos(a), z + rr * Math.sin(a)] as [number, number]; });
      s.push({ t: "plate", y: (Math.PI * D) / 4, pts: [[-q, 0], ...bend(R, R + q, Math.PI, Math.PI / 2), ...bend(W - R, R + q, Math.PI / 2, 0), [W + q, 0], [W - q, 0], ...bend(W - R, R - q, 0, Math.PI / 2), ...bend(R, R - q, Math.PI / 2, Math.PI), [q, 0]] });
      for (const x of [0, W]) s.push({ t: "plate", y: (Math.PI * d) / 4, neg: true, pts: [[x - d / 2, 0], [x + d / 2, 0], [x + d / 2, r.bd!], [x - d / 2, r.bd!]] });
      dims.push({ sym: "W", val: W, axis: "h", a: 0, b: W, at: 0 });
      vd("H", H, 0, H, W + D); dims.push({ sym: "D", val: D, axis: "h", a: W / 2 - D / 2, b: W / 2 + D / 2, at: H });
      break;
    }
    case "bracket": {
      const b = r.xa!, h = r.h!, hz = r.d1! / 2;
      // the bend's inside and outside round one centre
      const bend = (rr: number, a0: number, a1: number) => Array.from({ length: 7 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / 6; return [2 * h - b + rr * Math.cos(a), 2 * h + rr * Math.sin(a)] as [number, number]; });
      s.push({ t: "plate", y: r.w!, pts: [...bend(2 * h, Math.PI, 1.5 * Math.PI), [r.la! - b, 0], [r.la! - b, h], ...bend(h, 1.5 * Math.PI, Math.PI), [h - b, r.lb!], [-b, r.lb!]] }, { t: "rev", pts: rect(0, d / 2, 0, h), neg: true },
        { t: "plate", y: (Math.PI * r.d1!) / 4, neg: true, pts: [[-b, r.xb! - hz], [h - b, r.xb! - hz], [h - b, r.xb! + hz], [-b, r.xb! + hz]] });
      dims.push({ sym: "A", val: r.la!, axis: "h", a: -b, b: r.la! - b, at: 0 });
      vd("B", r.lb!, 0, r.lb!, r.la! - b);
      break;
    }
    case "insert": {
      const B = r.B!, ro = r.dk! / 2, ri = r.d2! / 2;
      s.push(ring(ri, d / 2, -B, 0), ...INSERT_BANDS.map(([a, b]) => ring(ro, ri, -b * B, -a * B)));
      hd("D", r.dk!, 0); hd("d", d, -B); vd("L", B, -B, 0, ro * 1.2);
      break;
    }
    case "iso10642": {
      s.push({ t: "rev", pts: [[0, 0], [r.dk! / 2, 0], [d / 2, -r.k!], [0, -r.k!]] }, { t: "rev", pts: rect(0, d / 2, -L, -r.k!) },
        { t: "hex", s: r.s!, z0: -r.t!, z1: 0, neg: true });
      hd("dk", r.dk!, 0); hd("d", d, -L);
      vd("L", L, -L, 0, r.dk! / 2 * 1.15);
      break;
    }
    case "iso4026":
      s.push({ t: "rev", pts: rect(0, d / 2, -L, 0) }, { t: "hex", s: r.s!, z0: -r.t!, z1: 0, neg: true });
      hd("d", d, -L); vd("L", L, -L, 0, d * 0.6);
      break;
    case "iso4032": case "iso4035":
      s.push({ t: "hex", s: r.s!, z0: 0, z1: r.m!, ri: d / 2 });
      hd("s", r.s!, 0); vd("m", r.m!, 0, r.m!, r.s! / Math.sqrt(3) * 1.15);
      break;
    case "iso7040":
      s.push({ t: "hex", s: r.s!, z0: 0, z1: r.m!, ri: d / 2 }, ring(r.dc! / 2, d / 2, r.m!, r.m! + r.c!));
      hd("s", r.s!, 0); vd("h", r.m! + r.c!, 0, r.m! + r.c!, r.s! / Math.sqrt(3) * 1.15);
      break;
    case "iso4161":
      s.push(ring(r.dc! / 2, d / 2, 0, r.c!), { t: "hex", s: r.s!, z0: r.c!, z1: r.m!, ri: d / 2 });
      hd("dc", r.dc!, 0); vd("m", r.m!, 0, r.m!, r.dc! / 2 * 1.15);
      break;
    case "iso7089": case "iso7092": case "iso7093":
      s.push(ring(r.d2! / 2, r.d1! / 2, 0, r.h!));
      hd("d2", r.d2!, 0); hd("d1", r.d1!, r.h!); vd("h", r.h!, 0, r.h!, r.d2! / 2 * 1.15);
      break;
    case "din127":
      // Seen from above, with its split.
      s.push(ring(r.d2! / 2, r.d1! / 2, 0, r.h!));
      plan = { ri: r.d1! / 2, ro: r.d2! / 2, g: r.g!, rd: 0 };
      dims.push({ sym: "d2", val: r.d2!, axis: "h", a: -r.d2! / 2, b: r.d2! / 2, at: -r.d2! / 2 }, { sym: "d1", val: r.d1!, axis: "h", a: -r.d1! / 2, b: r.d1! / 2, at: r.d2! / 2 });
      break;
    case "din471": case "din472":
      s.push(ring(r.d2! / 2, r.d1! / 2, -r.h!, 0));
      plan = { ri: r.d1! / 2, ro: r.d2! / 2, g: r.g!, rd: d / 2 };
      // Plan view dimensions (X across, the second axis up): d3 and the shaft or bore d1.
      dims.push({ sym: "d3", val: kind === "din471" ? r.d1! : r.d2!, axis: "h", a: -(kind === "din471" ? r.d1! : r.d2!) / 2, b: (kind === "din471" ? r.d1! : r.d2!) / 2, at: r.d2! / 2 },
        { sym: "d1", val: d, axis: "h", a: -d / 2, b: d / 2, at: -r.d2! / 2 });
      break;
    case "standoff": case "standoffm":
      s.push({ t: "hex", s: r.s!, z0: 0, z1: L, ri: kind === "standoff" ? d / 2 : 0 });
      if (kind === "standoffm") s.push({ t: "rev", pts: rect(0, d / 2, -r.ls!, 0) }, { t: "rev", pts: rect(0, d / 2, L - r.bd!, L), neg: true });
      hd("s", r.s!, L); vd("L", L, 0, L, r.s! / 2 * 1.15);
      if (kind === "standoffm") { hd("d", d, -r.ls!); vd("l", r.ls!, -r.ls!, 0, -r.s! / 2 * 1.15); }
      break;
    case "spacer":
      s.push(ring(r.d2! / 2, r.d1! / 2, 0, L));
      hd("D", r.d2!, L); hd("d", r.d1!, 0); vd("L", L, 0, L, r.d2! / 2 * 1.15);
      break;
    case "iso2338": case "iso8752":
      s.push(r.d1 ? ring(d / 2, r.d1 / 2, -L, 0) : { t: "rev", pts: rect(0, d / 2, -L, 0) });
      hd("d", d, 0); vd("L", L, -L, 0, d * 0.6 + 0.02 * L);
      break;
    case "din6885":
      s.push({ t: "box", x: L, y: r.b!, z0: 0, z1: r.hk! });
      dims.push({ sym: "L", val: L, axis: "h", a: -L / 2, b: L / 2, at: 0 });
      vd("h", r.hk!, 0, r.hk!, L / 2 * 1.08);
      break;
    case "bearing": case "needle":
      s.push(ring(r.D! / 2, d / 2, -r.B!, 0));
      hd("D", r.D!, 0); hd(kind === "needle" ? "Fw" : "d", d, -r.B!); vd(kind === "needle" ? "C" : "B", r.B!, -r.B!, 0, r.D! / 2 * 1.12);
      break;
    case "linear":
      s.push(ring(r.D! / 2, d / 2, -r.B!, 0));
      hd("D", r.D!, 0); hd("dr", d, -r.B!); vd("L", r.B!, -r.B!, 0, r.D! / 2 * 1.12);
      break;
    case "thrust": {
      // Shaft washer below, housing washer above, the cage between them.
      const h = r.B! * 0.35, m = (d + r.D!) / 4, w = (r.D! - d) / 2;
      s.push(ring(r.D! / 2, d / 2, -r.B!, -r.B! + h), ring(m + 0.15 * w, m - 0.15 * w, -r.B! + h, -h), ring(r.D! / 2, d / 2, -h, 0));
      hd("D", r.D!, 0); hd("d", d, -r.B!); vd("H", r.B!, -r.B!, 0, r.D! / 2 * 1.12);
      break;
    }
    case "bearingf":
      s.push(ring(r.D! / 2, d / 2, r.c! - r.B!, 0), ring(r.dc! / 2, d / 2, 0, r.c!));
      hd("D1", r.dc!, r.c!); hd("d", d, r.c! - r.B!); vd("B", r.B!, r.c! - r.B!, r.c!, r.dc! / 2 * 1.12);
      break;
  }
  return { solids: s, dims, ...(plan ? { plan } : {}), ...(fan ? { fan } : {}) };
}

/** Volume of the solids in mm³ (sockets taken off). */
export function shapeVolume(sh: ToolShape): number {
  let v = 0;
  for (const s of sh.solids) {
    let q = 0;
    if (s.t === "rev") {
      // Pappus: profile area × 2π × centroid radius, by the shoelace sums.
      let a = 0, cr = 0;
      for (let i = 0; i < s.pts.length; i++) {
        const [r0, z0] = s.pts[i], [r1, z1] = s.pts[(i + 1) % s.pts.length], c = r0 * z1 - r1 * z0;
        a += c; cr += (r0 + r1) * c;
      }
      q = Math.abs(a) > 1e-12 ? Math.abs(2 * Math.PI * (cr / 6)) : 0;
    } else if (s.t === "hex") q = ((Math.sqrt(3) / 2) * s.s * s.s - Math.PI * (s.ri ?? 0) ** 2) * Math.abs(s.z1 - s.z0);
    else if (s.t === "plate") {
      let a = 0;
      s.pts.forEach(([x0, z0], i) => { const [x1, z1] = s.pts[(i + 1) % s.pts.length]; a += x0 * z1 - x1 * z0; });
      q = Math.abs(a / 2) * s.y;
    } else q = s.x * s.y * Math.abs(s.z1 - s.z0);
    v += "neg" in s && s.neg ? -q : q;
  }
  return v;
}

const f = (v: number) => +v.toFixed(2);
const fmt = (v: number) => String(+v.toFixed(2));

/**
 * The side view as SVG (X across, Z up), fitted into `w` × `h`: outlines solid, bores and sockets dashed,
 * and with `dims` the dimensions as arrows with "sym value" texts.
 */
export function shapeSvg(sh: ToolShape, o: { w: number; h: number; dims?: boolean; cls?: string; label?: string }): string {
  // Outlines in model units: each solid's silhouette seen along Y.
  const solid: [number, number][][] = [], hidden: [number, number][][] = [];
  if (sh.plan) {
    // Seen from above: the ring as one closed outline round the opening on +X, the shaft or bore dashed.
    const { ri, ro, g, rd } = sh.plan, ai = Math.asin(Math.min(1, g / 2 / ri)), ao = Math.asin(Math.min(1, g / 2 / ro)), n = 72;
    const arc = (r: number, a0: number, a1: number) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [r * Math.cos(a), r * Math.sin(a)] as [number, number]; });
    solid.push([...arc(ro, ao, 2 * Math.PI - ao), ...arc(ri, 2 * Math.PI - ai, ai)]);
    if (rd) hidden.push(arc(rd, 0, 2 * Math.PI));
  }
  if (sh.fan) {
    const { a, rb, rh, pitch, rm, w } = sh.fan, h = a / 2, n = 72;
    const circ = (cx: number, cy: number, r: number) => Array.from({ length: n + 1 }, (_, i) => [cx + r * Math.cos((2 * Math.PI * i) / n), cy + r * Math.sin((2 * Math.PI * i) / n)] as [number, number]);
    solid.push([[-h, -h], [h, -h], [h, h], [-h, h]], circ(0, 0, rb), circ(0, 0, rh));
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) solid.push(circ((x * pitch) / 2, (y * pitch) / 2, rm));
    // Spokes from the hub to the bore.
    for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      const ox = -dy * w / 2, oy = dx * w / 2;
      solid.push([[dx * rh + ox, dy * rh + oy], [dx * rb + ox, dy * rb + oy]], [[dx * rh - ox, dy * rh - oy], [dx * rb - ox, dy * rb - oy]]);
    }
  }
  for (const s of sh.plan || sh.fan ? [] : sh.solids) {
    if (s.t === "rev") {
      const pts = s.pts.filter(p => p[0] > 1e-9);
      const rmin = Math.min(...s.pts.map(p => p[0]));
      const sil = [...s.pts.map(([r, z]) => [r, z] as [number, number]), ...[...s.pts].reverse().map(([r, z]) => [-r, z] as [number, number])];
      if (rmin > 1e-9) {
        // A ring: outside outline plus the bore drawn hidden.
        const z0 = Math.min(...s.pts.map(p => p[1])), z1 = Math.max(...s.pts.map(p => p[1])), ro = Math.max(...s.pts.map(p => p[0]));
        solid.push([[-ro, z0], [ro, z0], [ro, z1], [-ro, z1]]);
        hidden.push([[-rmin, z0], [-rmin, z1]], [[rmin, z0], [rmin, z1]]);
      } else if (s.neg) hidden.push(sil); else if (pts.length) solid.push(sil);
    } else if (s.t === "hex") {
      // Seen along Y (flats square to X): width s, the corner edge in the middle.
      const h = s.s / 2, q: [number, number][] = [[-h, s.z0], [h, s.z0], [h, s.z1], [-h, s.z1]];
      if (s.neg) hidden.push(q);
      else {
        solid.push(q, [[0, s.z0], [0, s.z1]]);
        if (s.ri) hidden.push([[-s.ri, s.z0], [-s.ri, s.z1]], [[s.ri, s.z0], [s.ri, s.z1]]);
      }
    } else if (s.t === "plate") (s.neg ? hidden : solid).push(s.pts);
    else (s.neg ? hidden : solid).push([[-s.x / 2, s.z0], [s.x / 2, s.z0], [s.x / 2, s.z1], [-s.x / 2, s.z1]]);
  }
  const all = [...solid, ...hidden].flat();
  const x0 = Math.min(...all.map(p => p[0])), x1 = Math.max(...all.map(p => p[0]));
  const z0 = Math.min(...all.map(p => p[1])), z1 = Math.max(...all.map(p => p[1]));
  const vdims = o.dims ? sh.dims.filter(d => d.axis === "v") : [], hdims = o.dims ? sh.dims.filter(d => d.axis === "h") : [];
  // Pixel room for the dimensions: texts beside vertical ones, a row above or below for horizontal ones.
  const left = vdims.some(d => d.at < 0) ? 60 : o.dims ? 10 : 2, right = vdims.some(d => d.at >= 0) ? 60 : o.dims ? 10 : 2;
  const below = (d: ShapeDim) => d.at <= (z0 + z1) / 2;
  const top = hdims.some(d => !below(d)) ? 22 : o.dims ? 6 : 2, bottom = hdims.some(below) ? 24 : o.dims ? 6 : 2;
  const sc = Math.min((o.w - left - right) / Math.max(x1 - x0, 1e-6), (o.h - top - bottom) / Math.max(z1 - z0, 1e-6));
  const ox = left + (o.w - left - right - (x1 - x0) * sc) / 2, oz = bottom + (o.h - top - bottom - (z1 - z0) * sc) / 2;
  const X = (x: number) => f(ox + (x - x0) * sc), Y = (z: number) => f(o.h - oz - (z - z0) * sc);
  const path = (p: [number, number][], closed: boolean) => `M${p.map(([x, z]) => `${X(x)} ${Y(z)}`).join("L")}${closed ? "Z" : ""}`;
  let out = `<svg class="${o.cls ?? "tb-svg"}" viewBox="0 0 ${o.w} ${o.h}" width="${o.w}" height="${o.h}" translate="no"${o.label ? ` role="img" aria-label="${o.label}"` : ` aria-hidden="true"`}>`;
  out += `<path class="tb-fill"${sh.fan ? ` fill-rule="evenodd"` : ""} d="${solid.filter(p => p.length > 2).map(p => path(p, true)).join("")}"/>`;
  out += `<path class="tb-line" d="${solid.map(p => path(p, p.length > 2)).join("")}"/>`;
  if (hidden.length) out += `<path class="tb-hid" d="${hidden.map(p => path(p, p.length > 2)).join("")}"/>`;
  if (o.dims) {
    const ah = 4;
    for (const dm of sh.dims) {
      const txt = `${dm.sym} ${fmt(dm.val)}`;
      if (dm.axis === "h") {
        const dn = below(dm), y = Y(dm.at) + (dn ? 8 : -8);
        const xa = X(dm.a), xb = X(dm.b);
        out += `<path class="tb-dim" d="M${xa} ${Y(dm.at)}V${y}M${xb} ${Y(dm.at)}V${y}M${xa} ${y}H${xb}M${xa + ah} ${y - ah / 2}L${xa} ${y}L${xa + ah} ${y + ah / 2}M${xb - ah} ${y - ah / 2}L${xb} ${y}L${xb - ah} ${y + ah / 2}"/>`;
        out += `<text class="tb-dt" x="${f((xa + xb) / 2)}" y="${f(dn ? y + 12 : y - 4)}" text-anchor="middle">${txt}</text>`;
      } else {
        const x = f(dm.at >= 0 ? X(x1) + 10 : X(x0) - 10), ya = Y(dm.a), yb = Y(dm.b), right = dm.at >= 0;
        const e0 = f(right ? X(x1) + 2 : X(x0) - 2), e1 = f(right ? x + 3 : x - 3);
        out += `<path class="tb-ext" d="M${e0} ${ya}H${e1}M${e0} ${yb}H${e1}"/>`;
        out += `<path class="tb-dim" d="M${x} ${ya}V${yb}M${x - ah / 2} ${ya - ah}L${x} ${ya}L${x + ah / 2} ${ya - ah}M${x - ah / 2} ${yb + ah}L${x} ${yb}L${x + ah / 2} ${yb + ah}"/>`;
        out += `<text class="tb-dt" x="${f(x + (right ? 4 : -4))}" y="${f((ya + yb) / 2 + 4)}" text-anchor="${right ? "start" : "end"}">${txt}</text>`;
      }
    }
  }
  return out + "</svg>";
}
