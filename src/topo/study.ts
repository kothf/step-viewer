// Topology optimisation (docs/FRS-topology.md FR-TOP-001/002/007): what a topology study keeps besides the
// structural set-up it shares with a static study (material, supports, loads), and how fine its grid is.
import type { Study } from "../sim/types";

export type TopoLevel = "coarse" | "medium" | "fine";

export interface TopoSetup {
  /** Share of the part's volume to keep, 0.1..0.9. */
  target: number;
  level: TopoLevel;
  /** FR-TOP-016: made by milling (pockets through the part along the tool); absent = 3D printing, any shape. */
  mill?: TopoMill;
}

export interface TopoMill {
  /** The axis the cutter runs along. */
  along: 0 | 1 | 2;
  /** Tools from several sides: every axis a cutter runs along (2 or 3, `along` is the first). Absent = `along` alone. */
  axes?: (0 | 1 | 2)[];
  /** Cutter diameter, mm: inside corners of the pockets get its radius. */
  dia: number;
}

/** The tool axes of a milling set-up, in rising order. */
export const millAxes = (m: TopoMill): (0 | 1 | 2)[] => (m.axes && m.axes.length > 1 ? [...new Set(m.axes)].sort() as (0 | 1 | 2)[] : [m.along]);

export const DEFAULT_DIA = 6, DIA_MIN = 0.5, DIA_MAX = 100;

/** A typed cutter diameter in mm; null when it is not a number in range. */
export function parseDia(text: string): number | null {
  const s = text.replace(",", ".").replace(/mm$/i, "").replace(/мм$/i, "").trim();
  if (!/^\d*\.?\d+$/.test(s)) return null;
  const v = Number(s);
  return v >= DIA_MIN && v <= DIA_MAX ? Math.round(v * 1000) / 1000 : null;
}

export const DEFAULT_TOPO: TopoSetup = { target: 0.4, level: "medium" };
export const TARGET_MIN = 0.1, TARGET_MAX = 0.9;
/** Live voxel elements per level (FRS section 3: 8,000 ≈ 15 s, 20,000 ≈ 1 min, 40,000 ≈ 3 min on one thread). */
export const LEVEL_CELLS: Record<TopoLevel, number> = { coarse: 8000, medium: 20000, fine: 40000 };
export const LEVEL_LABEL: Record<TopoLevel, string> = { coarse: "Coarse (fast)", medium: "Medium", fine: "Fine (slow)" };
/** Optimiser stop: compliance settled to this share over the last steps, else this many steps. */
export const TOPO_SETTLE = 0.002, TOPO_MAX_IT = 200;
/** Sharpness the answer is brought to after that (simp.ts `project`), so thin members are solid, not half full. */
export const TOPO_PROJECT = 8;

export function topoOf(st: Study): TopoSetup {
  const t = st.topo;
  return { target: t?.target ?? DEFAULT_TOPO.target, level: t?.level ?? DEFAULT_TOPO.level, ...(t?.mill ? { mill: t.mill } : {}) };
}

/** A typed share: "40", "40 %" or "0.4" all mean 40 %; null when it is not a number in range. */
export function parseTarget(text: string): number | null {
  const s = text.replace(",", ".").replace("%", "").trim();
  if (!/^\d*\.?\d+$/.test(s)) return null;
  let v = Number(s);
  if (v > 1) v /= 100;
  if (!(v >= TARGET_MIN - 1e-9 && v <= TARGET_MAX + 1e-9)) return null;
  return Math.round(v * 1000) / 1000;
}

/** Support and load types a voxel grid carries (FR-TOP-004). */
export const TOPO_SUPPORTS = new Set(["fixed", "dirs", "sliding"]);
export const TOPO_LOADS = new Set(["force", "pressure"]);
