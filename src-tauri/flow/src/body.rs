//! src/sim/body.ts `MeshBody` natively: the same buckets, offsets and tests, so every inside test and box hint
//! answers as in the page (the flow grid's cut cells depend on them bit for bit).
use crate::{hypot3, jmax, jmin};
use std::cell::RefCell;

/// body.ts EDGE_COS = Math.cos(25° in radians) as V8 computes it.
const EDGE_COS: f64 = f64::from_bits(0x3fed0079302dd767);

struct Col { a1: usize, a2: usize, n1: usize, n2: usize, o1: f64, o2: f64, s: f64, idx: Vec<u32>, start: Vec<u32> }

pub struct Body {
    t: Vec<f64>, n: Vec<f64>, nt: usize, pub lo: [f64; 3], pub hi: [f64; 3], jit: f64, ray: usize,
    cols: Vec<Col>, gn: [usize; 3], go: [f64; 3], gs: f64, gidx: Vec<u32>, gstart: Vec<u32>,
}

/// Lists by bucket in the order they were pushed (a stable counting sort of (bucket, triangle) pairs).
fn flatten(nb: usize, pairs: &[(u32, u32)]) -> (Vec<u32>, Vec<u32>) {
    let mut start = vec![0u32; nb + 1];
    for &(b, _) in pairs { start[b as usize + 1] += 1; }
    for i in 0..nb { start[i + 1] += start[i]; }
    let mut fill: Vec<u32> = start[..nb].to_vec();
    let mut idx = vec![0u32; pairs.len()];
    for &(b, t) in pairs { idx[fill[b as usize] as usize] = t; fill[b as usize] += 1; }
    (idx, start)
}

thread_local! { static SEEN: RefCell<(Vec<i32>, i32)> = const { RefCell::new((Vec::new(), 0)) }; }

fn min3(a: f64, b: f64, c: f64) -> f64 { jmin(jmin(a, b), c) }
fn max3(a: f64, b: f64, c: f64) -> f64 { jmax(jmax(a, b), c) }

impl Body {
    /// One axis's ray columns of size `s` (conservative: every triangle a ray in the column can cross is listed).
    fn column(t: &[f64], nt: usize, lo: &[f64; 3], hi: &[f64; 3], ax: usize, s: f64) -> Col {
        let (a1, a2) = ((ax + 1) % 3, (ax + 2) % 3);
        let (o1, o2) = (lo[a1], lo[a2]);
        let n1 = jmax(1.0, ((hi[a1] - o1) / s).ceil() + 1.0) as usize;
        let n2 = jmax(1.0, ((hi[a2] - o2) / s).ceil() + 1.0) as usize;
        let mut pairs: Vec<(u32, u32)> = Vec::new();
        for i in 0..nt {
            let o = 9 * i;
            let u0 = min3(t[o + a1], t[o + 3 + a1], t[o + 6 + a1]); let u1 = max3(t[o + a1], t[o + 3 + a1], t[o + 6 + a1]);
            let v0 = min3(t[o + a2], t[o + 3 + a2], t[o + 6 + a2]); let v1 = max3(t[o + a2], t[o + 3 + a2], t[o + 6 + a2]);
            let i0 = jmax(0.0, ((u0 - o1) / s).floor()) as usize; let i1 = jmin(n1 as f64 - 1.0, ((u1 - o1) / s).floor()) as usize;
            let j0 = jmax(0.0, ((v0 - o2) / s).floor()) as usize; let j1 = jmin(n2 as f64 - 1.0, ((v1 - o2) / s).floor()) as usize;
            let (x0, y0, x1, y1, x2, y2) = (t[o + a1], t[o + a2], t[o + 3 + a1], t[o + 3 + a2], t[o + 6 + a1], t[o + 6 + a2]);
            if (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2) == 0.0 { continue; }
            if (i1 as i64 - i0 as i64 + 1) * (j1 as i64 - j0 as i64 + 1) <= 2 {
                for ii in i0..=i1 { for jj in j0..=j1 { pairs.push(((ii * n2 + jj) as u32, i as u32)); } }
                continue;
            }
            let tol = 1e-7 * s;
            let ex = [y1 - y0, y2 - y1, y0 - y2]; let ey = [x0 - x1, x1 - x2, x2 - x0];
            let px = [x0, x1, x2]; let py = [y0, y1, y2]; let qx = [x2, x0, x1]; let qy = [y2, y0, y1];
            let len = [crate::hypot2(ex[0], ey[0]), crate::hypot2(ex[1], ey[1]), crate::hypot2(ex[2], ey[2])];
            for ii in i0..=i1 { for jj in j0..=j1 {
                let r0 = o1 + ii as f64 * s; let r1 = r0 + s; let q0 = o2 + jj as f64 * s; let q1 = q0 + s;
                let mut out = false;
                let mut e = 0;
                while e < 3 && !out {
                    let side = ex[e] * (qx[e] - px[e]) + ey[e] * (qy[e] - py[e]); let base = ex[e] * px[e] + ey[e] * py[e]; let lim = tol * len[e];
                    out = if side > 0.0 {
                        ex[e] * (if ex[e] > 0.0 { r1 } else { r0 }) + ey[e] * (if ey[e] > 0.0 { q1 } else { q0 }) - base < -lim
                    } else {
                        ex[e] * (if ex[e] > 0.0 { r0 } else { r1 }) + ey[e] * (if ey[e] > 0.0 { q0 } else { q1 }) - base > lim
                    };
                    e += 1;
                }
                if !out { pairs.push(((ii * n2 + jj) as u32, i as u32)); }
            } }
        }
        let (idx, start) = flatten(n1 * n2, &pairs);
        Col { a1, a2, n1, n2, o1, o2, s, idx, start }
    }

    pub fn new(tris: &[f64]) -> Body { Body::make(tris, None) }

    /// The same body casting its rays along `ray` (lines of points along that axis then cut it once: mesh.rs
    /// `line_share`). Answers equal `new`'s but where a point lies on the surface to rounding.
    pub fn along(tris: &[f64], ray: usize) -> Body { Body::make(tris, Some(ray)) }

    fn make(tris: &[f64], force: Option<usize>) -> Body {
        let nt = tris.len() / 9;
        let t = tris[..9 * nt].to_vec();
        let mut n = vec![0.0; 3 * nt];
        let (mut lo, mut hi) = ([f64::INFINITY; 3], [f64::NEG_INFINITY; 3]);
        let mut area = 0.0;
        for i in 0..nt {
            let o = 9 * i;
            for k in 0..9 { let a = k % 3; lo[a] = jmin(lo[a], t[o + k]); hi[a] = jmax(hi[a], t[o + k]); }
            let (ux, uy, uz) = (t[o + 3] - t[o], t[o + 4] - t[o + 1], t[o + 5] - t[o + 2]);
            let (vx, vy, vz) = (t[o + 6] - t[o], t[o + 7] - t[o + 1], t[o + 8] - t[o + 2]);
            let (cx, cy, cz) = (uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
            let l = hypot3(cx, cy, cz);
            area += l / 2.0;
            if l > 0.0 { n[3 * i] = cx / l; n[3 * i + 1] = cy / l; n[3 * i + 2] = cz / l; }
        }
        let mut size = jmax(jmax(hi[0] - lo[0], hi[1] - lo[1]), hi[2] - lo[2]);
        if size == 0.0 || size.is_nan() { size = 1.0; }
        let jit = size * 1.234567e-9;
        let s = jmax(size / 256.0, (area / jmax(1.0, nt as f64)).sqrt() * 2.0);
        let mut cols: Vec<Col> = (0..3).map(|ax| Body::column(&t, nt, &lo, &hi, ax, s)).collect();
        let cost: Vec<f64> = cols.iter().map(|c| {
            let mut q = 0.0;
            for b in 0..c.start.len() - 1 { let l = (c.start[b + 1] - c.start[b]) as f64; q += l * l; }
            q / jmax(1.0, c.idx.len() as f64)
        }).collect();
        let best = if cost[1] < cost[2] { 1 } else { 2 };
        let ray = force.unwrap_or(if cost[best] * 3.0 < cost[0] { best } else { 0 });
        // A finer grid of the same conservative columns lists every triangle a ray can cross just as well, so
        // `inside` counts the same crossings (only the ray's choice above must stay the page's): fewer triangles
        // to test per ray where long triangles crowd the coarse columns.
        let mut s2 = s;
        let floor = size / 2048.0;
        let lim = 16 * nt + 4_000_000;
        while s2 / 2.0 >= floor {
            let c = Body::column(&t, nt, &lo, &hi, ray, s2 / 2.0);
            if c.idx.len() > lim || c.n1 * c.n2 > 8_000_000 { break; }
            let before = cols[ray].idx.len() as f64 / (cols[ray].n1 * cols[ray].n2) as f64;
            let after = c.idx.len() as f64 / (c.n1 * c.n2) as f64;
            cols[ray] = c;
            s2 /= 2.0;
            if after > before * 0.7 { break; }
        }
        let gn = [0, 1, 2].map(|a| jmax(1.0, ((hi[a] - lo[a]) / s).ceil() + 1.0) as usize);
        let mut pairs: Vec<(u32, u32)> = Vec::new();
        for i in 0..nt {
            let o = 9 * i;
            let r = [0, 1, 2].map(|a| {
                let mn = min3(t[o + a], t[o + 3 + a], t[o + 6 + a]); let mx = max3(t[o + a], t[o + 3 + a], t[o + 6 + a]);
                [jmax(0.0, ((mn - lo[a]) / s).floor()) as usize, jmin(gn[a] as f64 - 1.0, ((mx - lo[a]) / s).floor()) as usize]
            });
            for x in r[0][0]..=r[0][1] { for y in r[1][0]..=r[1][1] { for z in r[2][0]..=r[2][1] {
                pairs.push((((z * gn[1] + y) * gn[0] + x) as u32, i as u32));
            } } }
        }
        let (gidx, gstart) = flatten(gn[0] * gn[1] * gn[2], &pairs);
        Body { t, n, nt, lo, hi, jit, ray, cols, gn, go: lo, gs: s, gidx, gstart }
    }

    #[inline(always)]
    fn cross(&self, o: usize, a1: usize, a2: usize, axis: usize, u: f64, v: f64) -> Option<f64> {
        let t = &self.t;
        let (x0, y0, x1, y1, x2, y2) = (t[o + a1], t[o + a2], t[o + 3 + a1], t[o + 3 + a2], t[o + 6 + a1], t[o + 6 + a2]);
        let d = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
        if d == 0.0 { return None; }
        let l0 = ((y1 - y2) * (u - x2) + (x2 - x1) * (v - y2)) / d;
        let l1 = ((y2 - y0) * (u - x2) + (x0 - x2) * (v - y2)) / d;
        let l2 = 1.0 - l0 - l1;
        if l0 < 0.0 || l1 < 0.0 || l2 < 0.0 { return None; }
        Some(l0 * t[o + axis] + l1 * t[o + 3 + axis] + l2 * t[o + 6 + axis])
    }

    /// The axis `inside` casts its ray along.
    pub fn ray(&self) -> usize { self.ray }

    /// What `inside` counts for every point of the line along `ray()` through (x, y, z): the crossings, sorted
    /// (`inside` of a point on the line = its coordinate within the body's box and an odd count of crossings
    /// beyond it); None = the line misses every column (no point on it is inside). Same answers as `inside`.
    pub fn crossings(&self, x: f64, y: f64, z: f64) -> Option<Vec<f64>> {
        let ax = self.ray;
        let c = &self.cols[ax];
        let q = [x, y, z];
        let u = q[c.a1] + self.jit; let v = q[c.a2] + 0.7071 * self.jit;
        let i = ((u - c.o1) / c.s).floor(); let j = ((v - c.o2) / c.s).floor();
        if !(i >= 0.0 && j >= 0.0 && i < c.n1 as f64 && j < c.n2 as f64) { return None; }
        let b = i as usize * c.n2 + j as usize;
        let mut ts = Vec::new();
        for k in c.start[b]..c.start[b + 1] {
            let o = 9 * c.idx[k as usize] as usize;
            if let Some(t) = self.cross(o, c.a1, c.a2, ax, u, v) { if !t.is_nan() { ts.push(t); } }
        }
        ts.sort_by(|a, b| a.partial_cmp(b).unwrap());
        Some(ts)
    }
    /// `inside` at coordinate `w` along `ray()` on a line `crossings` gave.
    pub fn inside_on(&self, ts: &Option<Vec<f64>>, w: f64) -> bool {
        let ax = self.ray;
        if w > self.hi[ax] || w < self.lo[ax] { return false; }
        match ts { None => false, Some(ts) => (ts.len() - ts.partition_point(|&t| t <= w)) & 1 == 1 }
    }

    /// body.ts `inside` (and `insideAlong`).
    pub fn inside(&self, x: f64, y: f64, z: f64) -> bool {
        let ax = self.ray;
        let c = &self.cols[ax];
        let q = [x, y, z];
        let w = q[ax];
        if w > self.hi[ax] || w < self.lo[ax] { return false; }
        let u = q[c.a1] + self.jit; let v = q[c.a2] + 0.7071 * self.jit;
        let i = ((u - c.o1) / c.s).floor(); let j = ((v - c.o2) / c.s).floor();
        if !(i >= 0.0 && j >= 0.0 && i < c.n1 as f64 && j < c.n2 as f64) { return false; }
        let b = i as usize * c.n2 + j as usize;
        let mut cnt = 0u32;
        for k in c.start[b]..c.start[b + 1] {
            let o = 9 * c.idx[k as usize] as usize;
            if let Some(t) = self.cross(o, c.a1, c.a2, ax, u, v) { if t > w { cnt += 1; } }
        }
        cnt & 1 == 1
    }

    /// body.ts `hint`: None, or (axis, edge).
    pub fn hint(&self, lo: &[f64; 3], hi: &[f64; 3]) -> Option<(usize, bool)> {
        let mut r = [[0i64; 2]; 3];
        for a in 0..3 {
            r[a] = [jmax(0.0, ((lo[a] - self.go[a]) / self.gs).floor()) as i64, jmin(self.gn[a] as f64 - 1.0, ((hi[a] - self.go[a]) / self.gs).floor()) as i64];
        }
        SEEN.with(|cell| {
            let mut sc = cell.borrow_mut();
            if sc.0.len() < self.nt { sc.0 = vec![0; self.nt]; sc.1 = 0; }
            sc.1 = sc.1.wrapping_add(1);
            if sc.1 == 0 { sc.0.iter_mut().for_each(|x| *x = 0); sc.1 = 1; }
            let stamp = sc.1;
            let seen = &mut sc.0;
            let (g0, g1) = (self.gn[0], self.gn[1]);
            let mut m = [0.0f64; 3];
            let mut first = usize::MAX; let mut edge = false; let mut any = false;
            for x in r[0][0]..=r[0][1] { for y in r[1][0]..=r[1][1] { for z in r[2][0]..=r[2][1] {
                let b = (z as usize * g1 + y as usize) * g0 + x as usize;
                for k in self.gstart[b]..self.gstart[b + 1] {
                    let i = self.gidx[k as usize] as usize;
                    if seen[i] == stamp { continue; }
                    seen[i] = stamp;
                    if !tri_box(&self.t, 9 * i, lo, hi) { continue; }
                    any = true;
                    let (nx, ny, nz) = (self.n[3 * i], self.n[3 * i + 1], self.n[3 * i + 2]);
                    if first == usize::MAX { first = i; } else if !edge {
                        let f = 3 * first;
                        if nx * self.n[f] + ny * self.n[f + 1] + nz * self.n[f + 2] < EDGE_COS { edge = true; }
                    }
                    m[0] += nx; m[1] += ny; m[2] += nz;
                }
            } } }
            if !any { return None; }
            let d = [m[0].abs(), m[1].abs(), m[2].abs()];
            Some((if d[0] >= d[1] && d[0] >= d[2] { 0 } else if d[1] >= d[2] { 1 } else { 2 }, edge))
        })
    }
}

#[inline(always)]
fn axis_meets(ax0: f64, ax1: f64, ax2: f64, e0: f64, e1: f64, e2: f64, a: [f64; 3], b: [f64; 3], c: [f64; 3]) -> bool {
    let p0 = a[0] * ax0 + a[1] * ax1 + a[2] * ax2; let p1 = b[0] * ax0 + b[1] * ax1 + b[2] * ax2; let p2 = c[0] * ax0 + c[1] * ax1 + c[2] * ax2;
    let r = e0 * ax0.abs() + e1 * ax1.abs() + e2 * ax2.abs();
    !(min3(p0, p1, p2) > r || max3(p0, p1, p2) < -r)
}

/// body.ts triBox.
fn tri_box(t: &[f64], o: usize, lo: &[f64; 3], hi: &[f64; 3]) -> bool {
    let g = |i: usize| t[o + i];
    let (cx, cy, cz) = ((lo[0] + hi[0]) / 2.0, (lo[1] + hi[1]) / 2.0, (lo[2] + hi[2]) / 2.0);
    let (e0, e1, e2) = ((hi[0] - lo[0]) / 2.0, (hi[1] - lo[1]) / 2.0, (hi[2] - lo[2]) / 2.0);
    let a = [g(0) - cx, g(1) - cy, g(2) - cz]; let b = [g(3) - cx, g(4) - cy, g(5) - cz]; let c = [g(6) - cx, g(7) - cy, g(8) - cz];
    if min3(a[0], b[0], c[0]) > e0 || max3(a[0], b[0], c[0]) < -e0 { return false; }
    if min3(a[1], b[1], c[1]) > e1 || max3(a[1], b[1], c[1]) < -e1 { return false; }
    if min3(a[2], b[2], c[2]) > e2 || max3(a[2], b[2], c[2]) < -e2 { return false; }
    let f0 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; let f1 = [c[0] - b[0], c[1] - b[1], c[2] - b[2]]; let f2 = [a[0] - c[0], a[1] - c[1], a[2] - c[2]];
    let m = |x: f64, y: f64, z: f64| axis_meets(x, y, z, e0, e1, e2, a, b, c);
    if !m(f0[1] * f1[2] - f0[2] * f1[1], f0[2] * f1[0] - f0[0] * f1[2], f0[0] * f1[1] - f0[1] * f1[0]) { return false; }
    if !m(0.0, -f0[2], f0[1]) { return false; }
    if !m(0.0, -f1[2], f1[1]) { return false; }
    if !m(0.0, -f2[2], f2[1]) { return false; }
    if !m(f0[2], 0.0, -f0[0]) { return false; }
    if !m(f1[2], 0.0, -f1[0]) { return false; }
    if !m(f2[2], 0.0, -f2[0]) { return false; }
    if !m(-f0[1], f0[0], 0.0) { return false; }
    if !m(-f1[1], f1[0], 0.0) { return false; }
    if !m(-f2[1], f2[0], 0.0) { return false; }
    true
}
