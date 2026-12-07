// Flow analysis: Toolbox fans placed in an assembly as the flow's fans (FRS-flow, FR-FBC-005, "fans as components").
// A toolbox axial fan has its frame on z = 0 to its thickness and blows towards +Z; placed over a round hole of
// the model, that hole becomes a fan opening with the fan's own library model, blowing in or out as it faces.
// The fan's own body is left out of the solid: it is the opening, not a wall in the air.

import { faceLids, lidRound, type LidLoop, type V3 } from "./lids";
import { fanFrame } from "./fans";

/** A toolbox fan of the assembly: component id and name, library model, frame origin (mm), the way it blows, frame side and thickness (mm). */
export interface FanComp { comp: string; name: string; model: string; o: readonly number[]; z: readonly number[]; size: number; thick: number }

/** The hole a fan sits on: the face and a point of its rim (as a clicked opening stores them), the lid, and whether it blows out of the model. */
export interface FanHole { face: string; at: V3; lid: LidLoop; out: boolean }

/** Is face name `n` one of the fans' own (assembly face names are `<component>@<face>`)? */
export const fanFace = (fans: readonly FanComp[], n: string | undefined) => !!n && fans.some(f => n.startsWith(`${f.comp}@`));

/** The triangles (9 numbers each) and face indices that are not the fans' own. */
export function withoutFans(tris: Float64Array, face: Int32Array, names: readonly string[], fans: readonly FanComp[]): { tris: Float64Array; face: Int32Array } {
  if (!fans.length) return { tris, face };
  const keep: number[] = [];
  for (let t = 0; t < face.length; t++) if (!fanFace(fans, names[face[t]])) keep.push(t);
  if (keep.length === face.length) return { tris, face };
  const T = new Float64Array(keep.length * 9), F = new Int32Array(keep.length);
  keep.forEach((t, i) => { T.set(tris.subarray(9 * t, 9 * t + 9), 9 * i); F[i] = face[t]; });
  return { tris: T, face: F };
}

/** How far the hole may be from the fan's frame along its axis, mm: a wall it is screwed to, a grille, a short duct. */
export const FAN_REACH = 15;

/**
 * The round hole a fan blows through: on the model without the fans (`tris`, `face`), a flat round rim whose plane
 * is square to the fan's axis (within about 18°), whose middle is on the axis (within a fifth of the bore), whose
 * size is the bore's (0.4 to 1.4 of it) and that lies within `FAN_REACH` of the frame along the axis; the nearest
 * to the frame wins. Null = it sits on no such hole.
 */
export function fanHole(tris: Float64Array, face: Int32Array, names: readonly string[], fan: FanComp, size: number): FanHole | null {
  const zl = Math.hypot(fan.z[0], fan.z[1], fan.z[2]) || 1, z = [fan.z[0] / zl, fan.z[1] / zl, fan.z[2] / zl];
  const rb = fanFrame(fan.size).bore / 2, o = fan.o;
  const along = (p: ArrayLike<number>, i = 0) => (p[i] - o[0]) * z[0] + (p[i + 1] - o[1]) * z[1] + (p[i + 2] - o[2]) * z[2];
  const across = (p: ArrayLike<number>, i: number, t: number) => Math.hypot(p[i] - o[0] - t * z[0], p[i + 1] - o[1] - t * z[1], p[i + 2] - o[2] - t * z[2]);
  // faces with a corner near the frame: within the bore's reach of the axis and the frame's along it
  const near = new Set<number>();
  for (let t = 0; t < face.length; t++) {
    if (near.has(face[t])) continue;
    for (let k = 0; k < 3; k++) {
      const i = 9 * t + 3 * k, a = along(tris, i);
      if (a > -FAN_REACH && a < fan.thick + FAN_REACH && across(tris, i, a) < 1.5 * rb) { near.add(face[t]); break; }
    }
  }
  let best: FanHole | null = null, bestD = Infinity;
  for (const f of near) {
    for (const l of faceLids(tris, face, f, size).lids) {
      const cos = Math.abs(l.n[0] * z[0] + l.n[1] * z[1] + l.n[2] * z[2]), a = along(l.o);
      if (cos < 0.95 || !lidRound(l) || l.r < 0.4 * rb || l.r > 1.4 * rb || across(l.o, 0, a) > 0.2 * rb) continue;
      const d = a < 0 ? -a : a > fan.thick ? a - fan.thick : 0;
      if (d > FAN_REACH || d >= bestD) continue;
      // the lid's normal points out of the cavity it closes: the fan blows out when it blows that way
      const out = l.n[0] * z[0] + l.n[1] * z[1] + l.n[2] * z[2] > 0;
      best = { face: names[f], at: [l.pts[0], l.pts[1], l.pts[2]], lid: l, out };
      bestD = d;
    }
  }
  return best;
}
