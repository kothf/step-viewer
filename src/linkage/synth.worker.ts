// Linkage from a path (docs/FRS-linkage.md, FR-LS-004): the search runs here, off the page's thread.
// The page stops a search by ending this worker and starting a new one.
import { synthesize, type Limits, type MechKind, type Pt, type SynthResult } from "./synth";

export interface SynthRequest { id: number; pts: Pt[]; closed: boolean; seed?: number; limits?: Limits;
  /** Crank angle of each point (rad, FR-LS-019) and the coupler's angle there (FR-LS-021). */
  timing?: number[]; orient?: (number | null)[];
  /** Four-bar or slider-crank (FR-LS-025). */
  kind?: MechKind }
export type SynthReply =
  | { id: number; progress: number }
  | { id: number; results: SynthResult[]; ms: number }
  | { id: number; error: string };

self.onmessage = (e: MessageEvent<SynthRequest>) => {
  const { id, pts, closed, seed, limits, timing, orient, kind } = e.data;
  const t0 = performance.now();
  let last = 0;
  try {
    const results = synthesize(pts, {
      closed, seed, limits, timing, orient, kind,
      progress: v => {
        const now = performance.now();
        if (now - last < 100) return;
        last = now;
        (self as unknown as Worker).postMessage({ id, progress: v } satisfies SynthReply);
      },
    });
    (self as unknown as Worker).postMessage({ id, results, ms: performance.now() - t0 } satisfies SynthReply);
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, error: err instanceof Error ? err.message : String(err) } satisfies SynthReply);
  }
};
