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
