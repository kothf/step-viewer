// Exact values from the desktop app's native reader (native/occt-import `exactOf`), turned into the patches the
// kernel worker makes (src/kernel/occ.ts `Kernel.exact`): the same checks against the page's tessellation and
// the same edge matching, so a part gets the same exact values whichever side worked them out. Pure.
import type { EdgePatch, FacePatch, PartPatch, PartProbe, V3 } from "./occ";
import { covOfTensor } from "../tools/inertia";

/** One B-rep edge of a mesh: the faces using it (indices), length, kind, circle, ends. */
export interface NativeEdge {
  f: number[];
  l: number;
  k: EdgePatch["type"];
  c?: V3;
  r?: number;
  a?: V3;
  s: V3;
  e: V3;
}

/** One mesh's exact values as the native reader writes them. */
export interface NativeExact {
  faces: (FacePatch | null)[];
  edges: (NativeEdge | null)[];
  volume?: number;
  com?: V3;
  /** Matrix of inertia about `com` for unit density, row by row. */
  tensor?: number[];
}

const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** The patch for one part, or `ok: false` when the native values do not fit its tessellation. */
export function nativePatch(x: NativeExact | null | undefined, probe: PartProbe): PartPatch {
  if (!x) return { ok: false, reason: "no shape" };
  if (x.faces.length !== probe.faces) return { ok: false, reason: `face count ${x.faces.length} ≠ ${probe.faces}` };
  const sampled = new Set(probe.samples.map(s => s[0]));
  let bad = 0, checked = 0;
  const faces = x.faces.map((f, i) => {
    if (!f) return null;
    const fp: FacePatch = { ...f };
    // curvature only where the page asked for it (its freeform faces), as the kernel worker does
    if (!sampled.has(i)) { delete fp.kMin; delete fp.kMax; }
    const ma = probe.faceArea[i];
    if (ma > 0) {
      checked++;
      if (Math.abs(fp.area - ma) > Math.max(0.05 * fp.area, 1e-6)) bad++;
    }
    return fp;
  });
  if (checked && bad > Math.max(1, checked * 0.1)) return { ok: false, reason: `${bad}/${checked} faces differ` };
  const out: PartPatch = { ok: true, faces, edges: edgePatches(x, probe) };
  if (faces.every(f => f)) out.area = faces.reduce((s, f) => s + f!.area, 0);
  if (x.volume && x.com && x.tensor) {
    const sg = Math.sign(x.volume), T = x.tensor;
    out.volume = Math.abs(x.volume);
    out.com = [...x.com];
    out.inertia = covOfTensor([[T[0], T[1], T[2]], [T[3], T[4], T[5]], [T[6], T[7], T[8]]].map(r => r.map(v => v * sg)));
  } else if (probe.edges.some(e => e.faces[1] < 0 || e.faces[0] < 0)) out.sheet = true;
  return out;
}

/** occ.ts `Kernel.edges`: each rebuilt edge of the page from the B-rep edges between its two faces. */
function edgePatches(x: NativeExact, probe: PartProbe): (EdgePatch | null)[] {
  const faceEdges: number[][] = x.faces.map(() => []);
  x.edges.forEach((e, id) => { if (e) for (const f of e.f) faceEdges[f]?.push(id); });
  return probe.edges.map(pe => {
    const [fa, fb] = pe.faces;
    const cand = (faceEdges[fa] ?? []).filter(id => {
      const fs = x.edges[id]!.f;
      return fb < 0 ? fs.length === 1 : fb === fa ? true : fs.includes(fb);
    });
    if (!cand.length) return null;
    const scale = Math.max(pe.length, dist(pe.start, pe.end), 1e-9);
    const tol = Math.max(scale * 0.02, 1e-4);
    const parts = cand.map(id => x.edges[id]!).filter(e => {
      if (pe.closed) return true;
      const near = (p: V3) => dist(p, pe.start) < tol || dist(p, pe.end) < tol || dist(p, pe.mid) < scale * 0.75;
      return near(e.s) && near(e.e);
    });
    if (!parts.length) return null;
    const length = parts.reduce((s, e) => s + e.l, 0);
    if (Math.abs(length - pe.length) > Math.max(pe.length * 0.03, 1e-4)) return null;
    const out: EdgePatch = { length };
    const c0 = parts[0];
    const circ = parts.every(e => e.c && e.r) && parts.every(e => dist(e.c!, c0.c!) < tol && Math.abs(e.r! - c0.r!) < tol);
    if (circ) {
      const sweep = length / c0.r!;
      Object.assign(out, { type: sweep > 2 * Math.PI - 1e-6 ? "circle" : "arc", radius: c0.r, center: c0.c, axis: c0.a, sweep: Math.min(sweep, 2 * Math.PI) });
    } else if (parts.length === 1) out.type = c0.k;
    return out;
  });
}
