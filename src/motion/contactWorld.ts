// Contact search for dynamic motion studies (FRS-mechanisms DY2, FR-DYN-021): each component's display mesh in its
// own coordinates with a bounding volume hierarchy, and sample points on it (its corners, plus points along long
// edges). For a pair, the samples of each side near the other side's box are put into the other's coordinates and
// the nearest point of its mesh found within the reach; the sign comes from the face that point lies on. Runs in the
// dynamics worker and in node tests (three + three-mesh-bvh only, no page).
import { BufferAttribute, BufferGeometry, Vector3 } from "three";
import { MeshBVH } from "three-mesh-bvh";
import { applyPoint, invert } from "../asm/math";
import type { Tf } from "../asm/types";
import type { V3 } from "../model/types";
import type { DynContactPoint, DynContacts, DynContactSet } from "./dynamics";

/** A component's mesh in its own coordinates (mm): points x y z and triangles. */
export interface ContactMesh { pos: ArrayLike<number>; index: ArrayLike<number> }
/** Two components that may touch, and the set (materials) they belong to. */
export interface ContactPair { a: string; b: string; set: string }

/** Most sample points per component; past it every k-th is kept. */
export const SAMPLE_CAP = 6000;

interface Shape { bvh: MeshBVH; lo: V3; hi: V3; samples: Float64Array; normals: Float64Array }

const turn = (t: Tf, d: V3): V3 => [t[0] * d[0] + t[1] * d[1] + t[2] * d[2], t[4] * d[0] + t[5] * d[1] + t[6] * d[2], t[8] * d[0] + t[9] * d[1] + t[10] * d[2]];

function shapeOf(m: ContactMesh): Shape | null {
  const nv = Math.floor(m.pos.length / 3), nt = Math.floor(m.index.length / 3);
  if (!nv || !nt) return null;
  const pos = new Float32Array(nv * 3);
  for (let i = 0; i < nv * 3; i++) pos[i] = m.pos[i];
  const index = new Uint32Array(nt * 3);
  for (let i = 0; i < nt * 3; i++) index[i] = m.index[i];
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(pos, 3));
  geo.setIndex(new BufferAttribute(index, 1));
  const bvh = new MeshBVH(geo);
  const lo: V3 = [Infinity, Infinity, Infinity], hi: V3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pos[3 * i + k]); hi[k] = Math.max(hi[k], pos[3 * i + k]); }
  const diag = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1;
  // Corners welded, then points along edges longer than a twentieth of the size.
  const seen = new Set<string>(), pts: number[] = [];
  const add = (x: number, y: number, z: number) => {
    const q = 1e-6 * diag, k = `${Math.round(x / q)},${Math.round(y / q)},${Math.round(z / q)}`;
    if (seen.has(k)) return;
    seen.add(k);
    pts.push(x, y, z);
  };
  for (let i = 0; i < nv; i++) add(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]);
  const step = diag / 20, edges = new Set<string>();
  for (let t = 0; t < nt; t++) for (let e = 0; e < 3; e++) {
    const a = index[3 * t + e], b = index[3 * t + ((e + 1) % 3)], k = a < b ? `${a},${b}` : `${b},${a}`;
    if (edges.has(k)) continue;
    edges.add(k);
    const l = Math.hypot(pos[3 * b] - pos[3 * a], pos[3 * b + 1] - pos[3 * a + 1], pos[3 * b + 2] - pos[3 * a + 2]), n = Math.floor(l / step);
    for (let j = 1; j <= n; j++) { const u = j / (n + 1); add(pos[3 * a] + u * (pos[3 * b] - pos[3 * a]), pos[3 * a + 1] + u * (pos[3 * b + 1] - pos[3 * a + 1]), pos[3 * a + 2] + u * (pos[3 * b + 2] - pos[3 * a + 2])); }
  }
  let samples = Float64Array.from(pts);
  const ns = samples.length / 3;
  if (ns > SAMPLE_CAP) {
    const k = Math.ceil(ns / SAMPLE_CAP), kept: number[] = [];
    for (let i = 0; i < ns; i += k) kept.push(samples[3 * i], samples[3 * i + 1], samples[3 * i + 2]);
    samples = Float64Array.from(kept);
  }
  const normals = new Float64Array(nt * 3);
  for (let t = 0; t < nt; t++) {
    const a = index[3 * t], b = index[3 * t + 1], c = index[3 * t + 2];
    const ux = pos[3 * b] - pos[3 * a], uy = pos[3 * b + 1] - pos[3 * a + 1], uz = pos[3 * b + 2] - pos[3 * a + 2];
    const vx = pos[3 * c] - pos[3 * a], vy = pos[3 * c + 1] - pos[3 * a + 1], vz = pos[3 * c + 2] - pos[3 * a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1;
    normals[3 * t] = x / l; normals[3 * t + 1] = y / l; normals[3 * t + 2] = z / l;
  }
  return { bvh, lo, hi, samples, normals };
}

/** World box of a component's local box. */
function worldBox(s: Shape, t: Tf): [V3, V3] {
  const lo: V3 = [Infinity, Infinity, Infinity], hi: V3 = [-Infinity, -Infinity, -Infinity];
  for (let c = 0; c < 8; c++) {
    const p = applyPoint(t, [c & 1 ? s.hi[0] : s.lo[0], c & 2 ? s.hi[1] : s.lo[1], c & 4 ? s.hi[2] : s.lo[2]]);
    for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
  }
  return [lo, hi];
}

export class ContactWorld implements DynContacts {
  readonly sets: DynContactSet[];
  private shapes = new Map<string, Shape>();
  private pairs: ContactPair[];
  /** Point queries made (for tests and timing). */
  queries = 0;

  constructor(meshes: Record<string, ContactMesh>, pairs: ContactPair[], sets: DynContactSet[]) {
    this.sets = sets;
    for (const [id, m] of Object.entries(meshes)) { const s = shapeOf(m); if (s) this.shapes.set(id, s); }
    this.pairs = pairs.filter(p => this.shapes.has(p.a) && this.shapes.has(p.b) && p.a !== p.b);
  }

  /** Components with a mesh. */
  has(id: string) { return this.shapes.has(id); }

  find(tfs: Record<string, Tf>, reach: number): DynContactPoint[] {
    const out: DynContactPoint[] = [];
    for (const pr of this.pairs) {
      const sa = this.shapes.get(pr.a)!, sb = this.shapes.get(pr.b)!, ta = tfs[pr.a], tb = tfs[pr.b];
      if (!ta || !tb) continue;
      const [la, ha] = worldBox(sa, ta), [lb, hb] = worldBox(sb, tb);
      if ([0, 1, 2].some(k => la[k] > hb[k] + reach || lb[k] > ha[k] + reach)) continue;
      this.side(pr.a, sa, ta, pr.b, sb, tb, reach, pr.set, out);
      this.side(pr.b, sb, tb, pr.a, sa, ta, reach, pr.set, out);
    }
    return out;
  }

  /** Samples of `a` against the mesh of `b`. */
  private side(a: string, sa: Shape, ta: Tf, b: string, sb: Shape, tb: Tf, reach: number, set: string, out: DynContactPoint[]) {
    const toB = invert(tb), m: Tf = [
      // a's coordinates → b's: (tb⁻¹ ta)
      ...[0, 1, 2].flatMap(r => [0, 1, 2, 3].map(c => toB[4 * r] * ta[c] + toB[4 * r + 1] * ta[4 + c] + toB[4 * r + 2] * ta[8 + c] + (c === 3 ? toB[4 * r + 3] : 0))),
    ] as Tf;
    const p = new Vector3(), hit = { point: new Vector3(), distance: 0, faceIndex: 0 };
    const s = sa.samples;
    for (let i = 0; i < s.length; i += 3) {
      const q = applyPoint(m, [s[i], s[i + 1], s[i + 2]]);
      if (q[0] < sb.lo[0] - reach || q[0] > sb.hi[0] + reach || q[1] < sb.lo[1] - reach || q[1] > sb.hi[1] + reach || q[2] < sb.lo[2] - reach || q[2] > sb.hi[2] + reach) continue;
      p.set(q[0], q[1], q[2]);
      this.queries++;
      const r = sb.bvh.closestPointToPoint(p, hit as never, 0, reach);
      if (!r) continue;
      const f = r.faceIndex ?? 0, nf: V3 = [sb.normals[3 * f], sb.normals[3 * f + 1], sb.normals[3 * f + 2]];
      const c: V3 = [r.point.x, r.point.y, r.point.z], diff: V3 = [q[0] - c[0], q[1] - c[1], q[2] - c[2]];
      const along = diff[0] * nf[0] + diff[1] * nf[1] + diff[2] * nf[2];
      let n: V3 = nf, d = -r.distance;
      if (r.distance < 1e-9) d = 0;
      else if (along > 0) { n = [diff[0] / r.distance, diff[1] / r.distance, diff[2] / r.distance]; d = r.distance; }
      const nw = turn(tb, n), l = Math.hypot(nw[0], nw[1], nw[2]) || 1;
      out.push({ a, b, p: applyPoint(ta, [s[i], s[i + 1], s[i + 2]]), q: applyPoint(tb, c), n: [nw[0] / l, nw[1] / l, nw[2] / l], d, set });
    }
  }
}
