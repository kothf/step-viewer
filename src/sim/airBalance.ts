/**
 * Solve together (FR-FCPL-002): does the heat that crosses the film between a thermal study and a flow study add up?
 * The thermal side knows what each body gives the air or takes from it (W per domain of the film sink); the flow side
 * knows the net heat its walls put into the fluid. The two nets are the same number at convergence. A gap means heat
 * is lost between the studies (a film that reads 0 on a wall the air warms, say), which the overall balance of the
 * thermal study does not show.
 */
export interface AirBalance { /** What faces give the air, W. */ given: number; /** What faces take back from it, W. */ back: number; /** given − back. */ net: number; /** The flow study's own net wall heat into the fluid, W (null = not known). */ flow: number | null; /** |net − flow| as a share of `given` (null without `flow` or heat). */ off: number | null; warn: boolean }

/** Share of the heat given to the air that the two studies may disagree by before the results say so. */
export const AIR_BALANCE_TOL = 0.05;

export function airBalance(out: number, doms: ArrayLike<number> | undefined, flow: number | null): AirBalance {
  let given = 0, back = 0;
  if (doms && doms.length) for (let k = 0; k < doms.length; k++) { const w = doms[k]; if (w > 0) given += w; else if (w < 0) back -= w; }
  else if (out > 0) given = out; else back = -out;
  const net = given - back;
  const off = flow == null || !Number.isFinite(flow) || given <= 0 ? null : Math.abs(net - flow) / given;
  return { given, back, net, flow: flow != null && Number.isFinite(flow) ? flow : null, off, warn: off != null && off > AIR_BALANCE_TOL && Math.abs(net - (flow ?? 0)) > 0.02 };
}
