// A closed triangle mesh of a square block (side 2a, height h) with one round through hole of radius r,
// the hole as an n-gon (n a multiple of 8, so the block's corners are on the ring). Used by the smoke test
// and tests/human/meshsolid.mjs (mesh to solid with an exact cylinder, 1.988.0).
export function holeBlock(n = 64, r = 4, a = 10, h = 10) {
  const c = [], p = [];
  for (let i = 0; i < n; i++) {
    const t = (2 * Math.PI * i) / n, x = Math.cos(t), y = Math.sin(t), s = a / Math.max(Math.abs(x), Math.abs(y));
    c.push([r * x, r * y]); p.push([s * x, s * y]);
  }
  const tris = [], P = (q, z) => [q[0], q[1], z];
  const quad = (A, B, C, D) => { tris.push([A, B, C], [A, C, D]); };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    quad(P(c[i], h), P(p[i], h), P(p[j], h), P(c[j], h));     // top, faces +z
    quad(P(c[i], 0), P(c[j], 0), P(p[j], 0), P(p[i], 0));     // bottom, faces −z
    quad(P(p[i], 0), P(p[j], 0), P(p[j], h), P(p[i], h));     // outer sides
    quad(P(c[i], 0), P(c[i], h), P(c[j], h), P(c[j], 0));     // hole wall, faces the axis
  }
  return tris;
}
export const holeBlockVolume = (r = 4, a = 10, h = 10) => 4 * a * a * h - Math.PI * r * r * h;

// A rod of radius r and length h with a half ball of the same radius on its top, n segments round and m rings in the
// half ball (mesh to solid with an exact sphere, 1.989.0). The rod's bottom is a flat disc.
export function ballRod(n = 48, m = 12, r = 6, h = 30) {
  const tris = [], at = (rr, z, i) => { const t = (2 * Math.PI * i) / n; return [rr * Math.cos(t), rr * Math.sin(t), z]; };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    tris.push([[0, 0, 0], at(r, 0, j), at(r, 0, i)]);                                     // bottom, faces −z
    tris.push([at(r, 0, i), at(r, 0, j), at(r, h, j)], [at(r, 0, i), at(r, h, j), at(r, h, i)]); // side
    for (let k = 0; k < m; k++) {
      const a0 = (Math.PI / 2) * (k / m), a1 = (Math.PI / 2) * ((k + 1) / m);
      const A = at(r * Math.cos(a0), h + r * Math.sin(a0), i), B = at(r * Math.cos(a0), h + r * Math.sin(a0), j);
      if (k === m - 1) { tris.push([A, B, [0, 0, h + r]]); continue; }
      const C = at(r * Math.cos(a1), h + r * Math.sin(a1), j), D = at(r * Math.cos(a1), h + r * Math.sin(a1), i);
      tris.push([A, B, C], [A, C, D]);
    }
  }
  return tris;
}
export const ballRodVolume = (r = 6, h = 30) => Math.PI * r * r * h + (2 / 3) * Math.PI * r ** 3;
