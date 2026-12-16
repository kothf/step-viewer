// The elastica of a cantilever under a dead tip load, by shooting (reference for large-deflection checks).
/** The elastica of a cantilever with a dead tip load square to it: θ'' = −α cos θ on s ∈ [0, 1], θ(0) = 0, θ'(1) = 0.
 * Returns the tip's deflection along the load and its shortening, both as shares of the length. */
export function elastica(alpha: number): { v: number; u: number } {
  const run = (k: number) => {
    const n = 4000, h = 1 / n;
    let th = 0, w = k, x = 0, y = 0;
    const f = (t: number) => -alpha * Math.cos(t);
    for (let i = 0; i < n; i++) {
      // RK4 on (θ, θ', x, y)
      const k1t = w, k1w = f(th), k1x = Math.cos(th), k1y = Math.sin(th);
      const t2 = th + h / 2 * k1t, w2 = w + h / 2 * k1w;
      const k2t = w2, k2w = f(t2), k2x = Math.cos(t2), k2y = Math.sin(t2);
      const t3 = th + h / 2 * k2t, w3 = w + h / 2 * k2w;
      const k3t = w3, k3w = f(t3), k3x = Math.cos(t3), k3y = Math.sin(t3);
      const t4 = th + h * k3t, w4 = w + h * k3w;
      const k4t = w4, k4w = f(t4), k4x = Math.cos(t4), k4y = Math.sin(t4);
      th += h / 6 * (k1t + 2 * k2t + 2 * k3t + k4t); w += h / 6 * (k1w + 2 * k2w + 2 * k3w + k4w);
      x += h / 6 * (k1x + 2 * k2x + 2 * k3x + k4x); y += h / 6 * (k1y + 2 * k2y + 2 * k3y + k4y);
    }
    return { w, x, y };
  };
  let a = 0, b = alpha; // θ'(1) as a function of θ'(0) = k: negative at 0, positive at α
  for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (run(m).w < 0) a = m; else b = m; }
  const r = run((a + b) / 2);
  return { v: r.y, u: 1 - r.x };
}

