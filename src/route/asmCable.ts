/**
 * Cable routes in an assembly (FRS-mechanisms RT2): the Cable panel's draft, its path through the clips, and what
 * stops or warns. Pure: the assembly controller owns picking, drawing and the document.
 */
import type { CableRow, RouteEnd, RouteFeature, Sketch3dFeature, V3 } from "../model/types";
import { bundleDiameter, cableMetrics, cablePoints, cableProblem, cableSketch, clipCentre, clipSize, seatDir, tightBend, type Allowance, type CableMetrics, type CableProblem, type ClipSeat } from "./cable";

/** A clip in the panel: one already in the assembly (`comp`), or one that ✓ will add on the picked face (`seat`). */
export interface ClipDraft {
  comp?: string;
  /** Middle of the opening and the cable's direction through it. */
  at: V3; dir: V3;
  /** A new clip: where it sits, the direction it was first given and whether it was turned a quarter. */
  seat?: ClipSeat; turn?: boolean;
  /** Opening diameter. */
  open: number;
  lost?: boolean;
}

export interface CableDraft {
  /** The route component being edited. */
  edit?: string;
  cables: CableRow[];
  /** Smallest bend radius typed, or null = 6 × the bundle. */
  minBend: number | null;
  allow: Allowance;
  ends: [RouteEnd | null, RouteEnd | null];
  clips: ClipDraft[];
  focus: 0 | 1 | "clip";
}

export const newCable = (): CableDraft => ({ cables: [{ name: "Cable", od: 6, qty: 1 }], minBend: null, allow: { mode: "pct", v: 0 }, ends: [null, null], clips: [], focus: 0 });

/** The draft of an existing cable route. */
export function cableDraftOf(id: string, f: RouteFeature, open: (comp: string) => number | null): CableDraft {
  return {
    edit: id,
    cables: (f.cables?.length ? f.cables : [{ name: "Cable", od: f.size.od }]).map(r => ({ name: r.name, od: r.od, qty: r.qty ?? 1 })),
    minBend: f.minBend ?? null,
    allow: f.allow ? { ...f.allow } : { mode: "pct", v: 0 },
    ends: [{ ...f.ends[0] }, { ...f.ends[1] }],
    clips: (f.via ?? []).map(v => ({ comp: v.comp, at: v.at, dir: v.dir, open: (v.comp && open(v.comp)) || 0, ...(v.lost ? { lost: true } : {}) })),
    focus: "clip",
  };
}

/** The bundle's diameter and what the route feature keeps of the draft. */
export function cableFeature(d: CableDraft): Pick<RouteFeature, "size" | "cables" | "minBend" | "allow"> {
  const cables = d.cables.map(r => ({ name: r.name.trim() || "Cable", od: r.od, ...(Math.floor(r.qty ?? 1) > 1 ? { qty: Math.floor(r.qty!) } : {}) }));
  return { size: { od: bundleDiameter(cables), wall: 0 }, cables, ...(d.minBend != null ? { minBend: d.minBend } : {}), ...(d.allow.v > 0 ? { allow: { ...d.allow } } : {}) };
}

/** New clips take the bundle's size and stand on their faces (call after the cables or a clip changed). */
export function seatClips(d: CableDraft) {
  const s = clipSize(bundleDiameter(d.cables));
  for (const c of d.clips) {
    if (!c.seat) continue;
    c.dir = seatDir(c.seat.n, c.seat.dir, c.turn);
    c.at = clipCentre(c.seat, s);
    c.open = s.d;
  }
}

export interface CablePath { sk: Sketch3dFeature; m: CableMetrics; pts: V3[] }

/** The draft's path: a spline from end to end through the clips, or null until both ends are picked. */
export function cablePath(d: CableDraft): CablePath | null {
  const [a, b] = d.ends;
  if (!a || !b) return null;
  const od = bundleDiameter(d.cables);
  if (!(od > 0)) return null;
  const pts = cablePoints(a, b, d.clips.map(c => ({ at: c.at, dir: c.dir })));
  const sk = cableSketch("path", "Path1", pts);
  return { sk, m: cableMetrics(sk), pts };
}

export const cableDraftProblem = (d: CableDraft, p: CablePath | null): CableProblem | null => cableProblem(cableFeature(d), p?.m ?? null);

/** The bend warning of the draft, and the clips whose opening is smaller than the bundle (1-based numbers). */
export function cableWarnings(d: CableDraft, p: CablePath | null) {
  const f = cableFeature(d);
  return { tight: p && !p.m.error ? tightBend(f, p.m) : null, small: d.clips.map((c, i) => (c.open > 0 && c.open < f.size.od - 1e-9 ? i + 1 : 0)).filter(Boolean) };
}
