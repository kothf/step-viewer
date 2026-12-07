//! src/flow/mesh.ts `buildMesh` (the path the internal fluid region takes: a fluid test, openings with a test of
//! their own, `region`, seeds, more splitting where asked) and region.ts `internalRegion` / `modelRegion` /
//! `porousShares` / `seedPoint` with lids.ts `lidWithin`, natively: no 4 GB cap and the per-cell loops on all cores.
//! Every number is made by the same operations in the same order as the TypeScript, so the grid is the browser's
//! bit for bit (bench/flowmesh.bench.ts compares them). The loops that run on threads give each cell's own result and
//! the results are put together in the cells' order; the splits run in waves (a cell's chain of splits is decided on
//! a thread from its own place, then applied in the cells' order, which is the order the TypeScript makes them in).

use crate::body::Body;
use crate::solve::Mesh;
use crate::{hypot2, hypot3, jmax, jmin};
use rayon::prelude::*;
use std::collections::HashMap;

pub const MIN_SHARE: f64 = 0.02;
pub const THIN_OPEN: f64 = 0.3;
pub const MIN_OPEN: f64 = 0.01;
const PROBE_NEAR: f64 = 0.25;
const PROBE_OFF: f64 = 0.8;
const M: i64 = 16384;
/// Seconds per stage of `build_mesh` on stderr when MC_MESH_LOG is set.
struct Lap { on: bool, t: std::time::Instant, last: &'static str }
impl Lap {
    fn new() -> Lap { Lap { on: std::env::var_os("MC_MESH_LOG").is_some(), t: std::time::Instant::now(), last: "start" } }
    fn mark(&mut self, next: &'static str) {
        if self.on { eprintln!("  {:<28} {:.3} s", self.last, self.t.elapsed().as_secs_f64()); }
        self.t = std::time::Instant::now(); self.last = next;
    }
}
impl Drop for Lap { fn drop(&mut self) { self.mark("end"); } }

#[inline]
pub fn key(l: i64, i: i64, j: i64, k: i64) -> i64 { (((l + 1) * M + i) * M + j) * M + k }

pub type FluidFn<'a> = &'a (dyn Fn(f64, f64, f64) -> bool + Sync);

pub struct MeshBox { pub n: [usize; 3], pub h: [f64; 3], pub o: [f64; 3] }

pub struct Opening<'a> { pub o: [f64; 3], pub n: [f64; 3], pub within: FluidFn<'a> }

pub struct MeshOpts<'a> {
    pub openings: Vec<Opening<'a>>,
    pub region: bool,
    pub seeds: Vec<[f64; 3]>,
    pub fluid: FluidFn<'a>,
    pub wall_level: i64,
    pub buffer: f64,
    pub refine: Option<&'a (dyn Fn(f64, f64, f64, f64, i64) -> bool + Sync)>,
    pub max_level: i64,
    pub k: usize,
    /// `fluid` = not inside `solid` (coordinates / 1e-3) and `rest`: lines along a body's ray then count its crossings
    /// once. One body per ray axis (`Body::along`), so lines along any axis take that path.
    pub solid: [Option<&'a Body>; 3],
    pub rest: Option<FluidFn<'a>>,
}

/// The grid and what mesh.ts's `FlowMesh` holds beside the solver's arrays.
pub struct Built {
    pub mesh: Mesh,
    pub bx: MeshBox,
    pub ci: Vec<i32>,
    pub index: HashMap<i64, i32>,
    pub hanging: bool,
    pub leak: Option<Vec<f64>>,
    pub pockets: usize,
    pub pocket_volume: f64,
    pub alone: Vec<usize>,
}

struct Tree { l: Vec<i64>, i: Vec<i64>, j: Vec<i64>, k: Vec<i64>, map: HashMap<i64, i32> }

/// lineShare: the fluid share of the line from `lo` over `len` along axis e through `at`, and ∫ coordinate over the fluid part / len.
fn line_share(opt: &MeshOpts, at: &[f64; 3], e: usize, lo: f64, len: f64, ks: usize) -> (f64, f64) {
    let fluid = opt.fluid;
    let mut q = *at;
    let col = match (opt.solid[e], opt.rest) { (Some(b), Some(_)) if b.ray() == e => Some((b, b.crossings(q[0] / 1e-3, q[1] / 1e-3, q[2] / 1e-3))), _ => None };
    let mut on = |t: f64| {
        q[e] = lo + t * len;
        match &col {
            Some((b, ts)) => !b.inside_on(ts, q[e] / 1e-3) && (opt.rest.unwrap())(q[0], q[1], q[2]),
            None => fluid(q[0], q[1], q[2]),
        }
    };
    let at_ = |i: usize| if i == 0 { 0.0 } else if i > ks { 1.0 } else { (i as f64 - 0.5) / ks as f64 };
    let (mut sum, mut mom, mut from) = (0.0f64, 0.0f64, 0.0f64);
    let mut was = on(0.0);
    for i in 1..=ks + 2 {
        let end = i == ks + 2;
        let now = if end { was } else { on(at_(i)) };
        if !end && now == was { continue; }
        let mut t = 1.0;
        if !end {
            let (mut x0, mut x1) = (at_(i - 1), at_(i));
            for _ in 0..12 { let md = 0.5 * (x0 + x1); if on(md) == was { x0 = md; } else { x1 = md; } }
            t = 0.5 * (x0 + x1);
        }
        if was { sum += t - from; mom += (t - from) * (lo + 0.5 * (t + from) * len); }
        from = t; was = now;
    }
    (sum, mom)
}

pub fn build_mesh(bx: MeshBox, opt: &MeshOpts) -> Built {
    let mut lap = Lap::new();
    let two = [bx.n[0] > 1, bx.n[1] > 1, bx.n[2] > 1];
    let fluid = opt.fluid;
    let ks = opt.k;
    let max_level = opt.max_level;
    let wall_level = opt.wall_level.min(max_level);
    let buffer = opt.buffer;
    let size_at = |l: i64, a: usize| if two[a] { bx.h[a] / (1i64 << l) as f64 } else { bx.h[a] };
    let count_at = |l: i64, a: usize| if two[a] { (bx.n[a] as i64) << l } else { 1 };
    let mut t = Tree { l: Vec::new(), i: Vec::new(), j: Vec::new(), k: Vec::new(), map: HashMap::new() };
    for k in 0..bx.n[2] as i64 { for j in 0..bx.n[1] as i64 { for i in 0..bx.n[0] as i64 {
        t.map.insert(key(0, i, j, k), t.l.len() as i32); t.l.push(0); t.i.push(i); t.j.push(j); t.k.push(k);
    } } }
    let centre = |l: i64, i: i64, j: i64, k: i64| -> [f64; 3] {
        [bx.o[0] + (i as f64 + 0.5) * size_at(l, 0), bx.o[1] + (j as f64 + 0.5) * size_at(l, 1), bx.o[2] + (k as f64 + 0.5) * size_at(l, 2)]
    };
    let mixed_box = |l: i64, i: i64, j: i64, k: i64, grow: f64| -> bool {
        let p = centre(l, i, j, k);
        let (c0, c1, c2, r) = (p[0], p[1], p[2], 0.5 + grow);
        let (mut any, mut all) = (false, true);
        for a in -1i32..=1 { for b in -1i32..=1 { for e in -1i32..=1 {
            if (!two[0] && a != 0) || (!two[1] && b != 0) || (!two[2] && e != 0) { continue; }
            let f = fluid(c0 + a as f64 * r * size_at(l, 0), c1 + b as f64 * r * size_at(l, 1), c2 + e as f64 * r * size_at(l, 2));
            any = any || f; all = all && f;
            if any && !all { return true; }
        } } }
        false
    };
    let split = |t: &mut Tree, c: usize| {
        let (l, i, j, k) = (t.l[c], t.i[c], t.j[c], t.k[c]);
        t.map.insert(key(l, i, j, k), -1);
        let mut first = true;
        for e in 0..(if two[2] { 2 } else { 1 }) { for b in 0..(if two[1] { 2 } else { 1 }) { for a in 0..(if two[0] { 2 } else { 1 }) {
            let ni = if two[0] { 2 * i + a } else { 0 }; let nj = if two[1] { 2 * j + b } else { 0 }; let nk = if two[2] { 2 * k + e } else { 0 };
            let id;
            if first { id = c; first = false; t.l[c] = l + 1; t.i[c] = ni; t.j[c] = nj; t.k[c] = nk; }
            else { id = t.l.len(); t.l.push(l + 1); t.i.push(ni); t.j.push(nj); t.k.push(nk); }
            t.map.insert(key(l + 1, ni, nj, nk), id as i32);
        } } }
    };
    let leaf_at = |map: &HashMap<i64, i32>, l: i64, i: i64, j: i64, k: i64| -> i64 {
        if i < 0 || j < 0 || k < 0 || i >= count_at(l, 0) || j >= count_at(l, 1) || k >= count_at(l, 2) { return -2; }
        let (mut l, mut i, mut j, mut k) = (l, i, j, k);
        while l >= 0 {
            if let Some(&v) = map.get(&key(l, i, j, k)) { return v as i64; }
            if two[0] { i >>= 1; } if two[1] { j >>= 1; } if two[2] { k >>= 1; }
            l -= 1;
        }
        -2
    };
    lap.mark("Split where asked, in waves");
    // Split where asked, in waves: each cell's chain of splits down its first child, decided on threads.
    let want = |l: i64, i: i64, j: i64, k: i64| -> bool {
        let mut w = l < wall_level && mixed_box(l, i, j, k, buffer);
        if !w { if let Some(rf) = opt.refine { let p = centre(l, i, j, k); w = rf(p[0], p[1], p[2], size_at(l, 0), l); } }
        w
    };
    let mut start = 0usize;
    while start < t.l.len() {
        let end = t.l.len();
        let chains: Vec<u32> = (start..end).into_par_iter().with_min_len(64).map(|c| {
            let (mut l, mut i, mut j, mut k) = (t.l[c], t.i[c], t.j[c], t.k[c]);
            let mut d = 0u32;
            while l < max_level && want(l, i, j, k) {
                d += 1; l += 1;
                i = if two[0] { 2 * i } else { 0 }; j = if two[1] { 2 * j } else { 0 }; k = if two[2] { 2 * k } else { 0 };
            }
            d
        }).collect();
        for c in start..end { for _ in 0..chains[c - start] { split(&mut t, c); } }
        start = end;
    }
    lap.mark("2:1 across faces.");
    // 2:1 across faces.
    let mut changed = true;
    while changed {
        changed = false;
        let mut c = 0;
        while c < t.l.len() {
            let l = t.l[c];
            let mut q = [t.i[c], t.j[c], t.k[c]];
            for a in 0..3 {
                if !two[a] { continue; }
                for s in [-1i64, 1] {
                    q[a] += s;
                    let m = leaf_at(&t.map, l, q[0], q[1], q[2]);
                    q[a] -= s;
                    if m >= 0 && t.l[m as usize] < l - 1 { split(&mut t, m as usize); changed = true; }
                }
            }
            c += 1;
        }
    }
    let n_all = t.l.len();
    let (tl, ti, tj, tk) = (&t.l, &t.i, &t.j, &t.k);
    let map = &t.map;
    lap.mark("Fluid shares.");
    // Fluid shares.
    struct Sh { x: [f64; 3], s: [f64; 3], share: f64, mixed: bool, cen: [f64; 3] }
    let sh: Vec<Sh> = (0..n_all).into_par_iter().with_min_len(64).map(|c| {
        let x = centre(tl[c], ti[c], tj[c], tk[c]);
        let s = [size_at(tl[c], 0), size_at(tl[c], 1), size_at(tl[c], 2)];
        let mut out = Sh { x, s, share: 1.0, mixed: false, cen: [0.0; 3] };
        if !mixed_box(tl[c], ti[c], tj[c], tk[c], 0.0) { out.share = if fluid(x[0], x[1], x[2]) { 1.0 } else { 0.0 }; return out; }
        out.mixed = true;
        let e = if two[2] { 2 } else if two[1] { 1 } else { 0 };
        let (a1, a2) = ((e + 1) % 3, (e + 2) % 3);
        let k1 = if two[a1] { ks } else { 1 }; let k2 = if two[a2] { ks } else { 1 };
        let (mut sm, mut me, mut m1, mut m2) = (0.0f64, 0.0f64, 0.0f64, 0.0f64);
        let mut p = x;
        for u in 0..k1 { for v in 0..k2 {
            p[a1] = x[a1] + ((u as f64 + 0.5) / k1 as f64 - 0.5) * s[a1]; p[a2] = x[a2] + ((v as f64 + 0.5) / k2 as f64 - 0.5) * s[a2];
            let (f, mom) = line_share(opt, &p, e, x[e] - 0.5 * s[e], s[e], ks);
            sm += f; me += mom; m1 += f * p[a1]; m2 += f * p[a2];
        } }
        out.share = sm / (k1 * k2) as f64;
        if out.share > 1.0 - 1e-9 { out.share = 1.0; }
        if sm != 0.0 { out.cen[e] = me / sm; out.cen[a1] = m1 / sm; out.cen[a2] = m2 / sm; }
        out
    }).collect();
    let mut blocked: Vec<u8> = sh.iter().map(|s| (s.share < MIN_SHARE) as u8).collect();
    lap.mark("A thin layer of cells under");
    // A thin layer of cells under an opening has no unknowns either.
    if !opt.openings.is_empty() {
        let thin: Vec<u8> = (0..n_all).into_par_iter().with_min_len(256).map(|c| {
            if !sh[c].mixed || blocked[c] != 0 { return 0; }
            let (x0, y0, z0, h0, h1, h2) = (sh[c].x[0], sh[c].x[1], sh[c].x[2], sh[c].s[0], sh[c].s[1], sh[c].s[2]);
            for op in &opt.openings {
                let [nx, ny, nz] = op.n;
                let dist = (x0 - op.o[0]) * nx + (y0 - op.o[1]) * ny + (z0 - op.o[2]) * nz;
                let reach = 0.5 * (nx.abs() * h0 + ny.abs() * h1 + nz.abs() * h2);
                if dist.abs() > reach || reach - dist >= THIN_OPEN * 2.0 * reach { continue; }
                let eps = 1e-3 * jmin(jmin(h0, h1), h2);
                let mut on = false;
                'o: for u in -3i32..=3 { for v in -3i32..=3 { for w in -3i32..=3 {
                    let qx = x0 + 0.16 * u as f64 * h0; let qy = y0 + 0.16 * v as f64 * h1; let qz = z0 + 0.16 * w as f64 * h2;
                    let dq = (qx - op.o[0]) * nx + (qy - op.o[1]) * ny + (qz - op.o[2]) * nz;
                    let (x, y, z) = (qx - dq * nx, qy - dq * ny, qz - dq * nz);
                    if !(op.within)(x, y, z) { continue; }
                    on = fluid(x - eps * nx, y - eps * ny, z - eps * nz) && !fluid(x + eps * nx, y + eps * ny, z + eps * nz);
                    if on { break 'o; }
                } } }
                if on { return 1; }
            }
            0
        }).collect();
        for c in 0..n_all { if thin[c] != 0 { blocked[c] = 1; } }
    }
    lap.mark("Faces (cells still numbered");
    // Faces (cells still numbered as leaves).
    let open_share = |c: usize, m: i64, a: usize, s: usize| -> f64 {
        if !sh[c].mixed && (m < 0 || !sh[m as usize].mixed) { return 1.0; }
        let (b1, b2) = ((a + 1) % 3, (a + 2) % 3);
        let k1 = if two[b1] { ks } else { 1 }; let k2 = if two[b2] { ks } else { 1 };
        let (x, sz) = (&sh[c].x, &sh[c].s);
        let mut p = [0.0f64; 3];
        p[a] = x[a] + (if s != 0 { 0.5 } else { -0.5 }) * sz[a];
        let e = if two[b2] { b2 } else { b1 }; let o = if e == b2 { b1 } else { b2 }; let ko = if e == b2 { k1 } else { k2 };
        if !two[e] { p[b1] = x[b1]; p[b2] = x[b2]; return if fluid(p[0], p[1], p[2]) { 1.0 } else { 0.0 }; }
        let mut hit = 0.0f64;
        for u in 0..ko {
            p[o] = x[o] + ((u as f64 + 0.5) / ko as f64 - 0.5) * sz[o];
            hit += line_share(opt, &p, e, x[e] - 0.5 * sz[e], sz[e], ks).0;
        }
        let shr = hit / ko as f64;
        if shr > 1.0 - 1e-9 { 1.0 } else if shr < MIN_OPEN { 0.0 } else { shr }
    };
    // per cell: (internal faces fo, fn, fa, fA), (boundary bcell, bpatch, bA)
    let per: Vec<(Vec<(i32, i32, u8, f64)>, Vec<(i32, i32, f64)>)> = (0..n_all).into_par_iter().with_min_len(64).map(|c| {
        let mut fs = Vec::new(); let mut bs = Vec::new();
        if blocked[c] != 0 { return (fs, bs); }
        let l = tl[c];
        let mut q = [ti[c], tj[c], tk[c]];
        for a in 0..3 {
            if !two[a] { continue; }
            let area = sh[c].s[(a + 1) % 3] * sh[c].s[(a + 2) % 3];
            for s in 0..2usize {
                let d = if s != 0 { 1 } else { -1 };
                q[a] += d;
                let m = leaf_at(map, l, q[0], q[1], q[2]);
                q[a] -= d;
                if m == -1 { continue; }
                if m == -2 {
                    let shr = open_share(c, -1, a, s);
                    if shr > 0.0 { bs.push((c as i32, (2 * a + s) as i32, area * shr)); }
                    continue;
                }
                let mu = m as usize;
                if blocked[mu] != 0 { continue; }
                if tl[mu] == l && s == 0 { continue; }
                let shr = open_share(c, m, a, s);
                if !(shr > 0.0) { continue; }
                if s != 0 { fs.push((c as i32, m as i32, a as u8, area * shr)); } else { fs.push((m as i32, c as i32, a as u8, area * shr)); }
            }
        }
        (fs, bs)
    }).collect();
    let mut fo: Vec<i32> = Vec::new(); let mut fnv: Vec<i32> = Vec::new(); let mut fa: Vec<u8> = Vec::new(); let mut f_a: Vec<f64> = Vec::new();
    let mut bcell: Vec<i32> = Vec::new(); let mut bpatch: Vec<i32> = Vec::new(); let mut b_a: Vec<f64> = Vec::new();
    for (fs, bs) in per {
        for (o, n, a, ar) in fs { fo.push(o); fnv.push(n); fa.push(a); f_a.push(ar); }
        for (c, p, ar) in bs { bcell.push(c); bpatch.push(p); b_a.push(ar); }
    }
    lap.mark("Faces on the openings.");
    // Faces on the openings.
    let mut o_cell: Vec<usize> = Vec::new(); let mut o_idx: Vec<usize> = Vec::new(); let mut o_a: Vec<f64> = Vec::new(); let mut o_x: Vec<f64> = Vec::new(); let mut o_d: Vec<f64> = Vec::new();
    {
        let kp = 2 * ks;
        for (oi, op) in opt.openings.iter().enumerate() {
            let [nx, ny, nz] = op.n;
            let mut t1 = if nx.abs() < 0.9 { [0.0, -nz, ny] } else { [-nz, 0.0, nx] };
            let l1 = hypot3(t1[0], t1[1], t1[2]);
            t1[0] /= l1; t1[1] /= l1; t1[2] /= l1;
            let t2 = [ny * t1[2] - nz * t1[1], nz * t1[0] - nx * t1[2], nx * t1[1] - ny * t1[0]];
            let got: Vec<Option<(usize, f64, [f64; 3], f64)>> = (0..n_all).into_par_iter().with_min_len(256).map(|c| {
                if !sh[c].mixed { return None; }
                let (x0, y0, z0, h0, h1, h2) = (sh[c].x[0], sh[c].x[1], sh[c].x[2], sh[c].s[0], sh[c].s[1], sh[c].s[2]);
                let dist = (x0 - op.o[0]) * nx + (y0 - op.o[1]) * ny + (z0 - op.o[2]) * nz;
                let reach = 0.5 * (nx.abs() * h0 + ny.abs() * h1 + nz.abs() * h2);
                if dist.abs() > reach { return None; }
                let r = 0.5 * hypot3(h0, h1, h2); let eps = 1e-3 * jmin(jmin(h0, h1), h2);
                let (px, py, pz) = (x0 - dist * nx, y0 - dist * ny, z0 - dist * nz);
                let mut poly: Vec<f64> = vec![-r, -r, r, -r, r, r, -r, r];
                let hs = [h0, h1, h2]; let pc = [px - x0, py - y0, pz - z0];
                let mut qq = 0;
                while qq < 3 && !poly.is_empty() {
                    for sg in [-1.0f64, 1.0] {
                        let f = |poly: &Vec<f64>, i: usize| 0.5 * hs[qq] - sg * (pc[qq] + poly[i] * t1[qq] + poly[i + 1] * t2[qq]);
                        let mut next: Vec<f64> = Vec::new();
                        let len = poly.len();
                        let mut i = 0;
                        while i < len {
                            let j = (i + 2) % len; let fi = f(&poly, i); let fj = f(&poly, j);
                            if fi >= 0.0 { next.push(poly[i]); next.push(poly[i + 1]); }
                            if (fi >= 0.0) != (fj >= 0.0) { let w = fi / (fi - fj); next.push(poly[i] + w * (poly[j] - poly[i])); next.push(poly[i + 1] + w * (poly[j + 1] - poly[i + 1])); }
                            i += 2;
                        }
                        poly = next;
                    }
                    qq += 1;
                }
                let mut piece = 0.0f64;
                let len = poly.len();
                let mut i = 0;
                while i < len { let j = (i + 2) % len; piece += 0.5 * (poly[i] * poly[j + 1] - poly[j] * poly[i + 1]); i += 2; }
                piece = piece.abs();
                let (mut hit, mut in_box) = (0u32, 0u32);
                let (mut sx, mut sy, mut sz) = (0.0f64, 0.0f64, 0.0f64);
                for u in 0..kp { for v in 0..kp {
                    let a = ((u as f64 + 0.5) / kp as f64 - 0.5) * 2.0 * r; let b = ((v as f64 + 0.5) / kp as f64 - 0.5) * 2.0 * r;
                    let x = px + a * t1[0] + b * t2[0]; let y = py + a * t1[1] + b * t2[1]; let z = pz + a * t1[2] + b * t2[2];
                    if (x - x0).abs() > 0.5 * h0 || (y - y0).abs() > 0.5 * h1 || (z - z0).abs() > 0.5 * h2 { continue; }
                    in_box += 1;
                    if !(op.within)(x, y, z) { continue; }
                    if !fluid(x - eps * nx, y - eps * ny, z - eps * nz) || fluid(x + eps * nx, y + eps * ny, z + eps * nz) { continue; }
                    hit += 1; sx += x; sy += y; sz += z;
                } }
                if hit == 0 { return None; }
                let hf = hit as f64;
                let mut to = c as i64; let mut d = -dist;
                if blocked[c] != 0 {
                    to = -1;
                    let hm = jmin(jmin(if two[0] { h0 } else { f64::INFINITY }, if two[1] { h1 } else { f64::INFINITY }), if two[2] { h2 } else { f64::INFINITY });
                    let mut st = 1;
                    while st <= 3 && to < 0 {
                        let sf = st as f64 * 0.6 * hm;
                        let q = [sx / hf - sf * nx, sy / hf - sf * ny, sz / hf - sf * nz];
                        let cell = |a: usize| if two[a] { ((q[a] - bx.o[a]) / hs[a]).floor() as i64 } else { 0 };
                        let m = leaf_at(map, tl[c], cell(0), cell(1), cell(2));
                        if m >= 0 && m as usize != c && blocked[m as usize] == 0 { to = m; }
                        st += 1;
                    }
                    if to < 0 { return None; }
                    let tx = &sh[to as usize].x;
                    d = -((tx[0] - op.o[0]) * nx + (tx[1] - op.o[1]) * ny + (tx[2] - op.o[2]) * nz);
                }
                Some((to as usize, piece * hf / in_box as f64, [sx / hf, sy / hf, sz / hf], d))
            }).collect();
            for g in got.into_iter().flatten() { o_cell.push(g.0); o_idx.push(oi); o_a.push(g.1); o_x.extend_from_slice(&g.2); o_d.push(g.3); }
        }
    }
    lap.mark("The internal fluid region:");
    // The internal fluid region: what the openings reach through open faces.
    let mut leak: Option<Vec<f64>> = None;
    let (mut pockets, mut pocket_volume) = (0usize, 0.0f64);
    let mut alone: Vec<usize> = Vec::new();
    if opt.region {
        let mut nptr = vec![0usize; n_all + 1];
        for f in 0..fo.len() { nptr[fo[f] as usize + 1] += 1; nptr[fnv[f] as usize + 1] += 1; }
        for c in 0..n_all { nptr[c + 1] += nptr[c]; }
        let mut nadj = vec![0usize; nptr[n_all]];
        let mut fill: Vec<usize> = nptr[..n_all].to_vec();
        for f in 0..fo.len() {
            let (a, b) = (fo[f] as usize, fnv[f] as usize);
            nadj[fill[a]] = b; fill[a] += 1; nadj[fill[b]] = a; fill[b] += 1;
        }
        let nbr = |c: usize| &nadj[nptr[c]..nptr[c + 1]];
        let mut on_box = vec![0u8; n_all];
        for &c in &bcell { on_box[c as usize] = 1; }
        let mut from = vec![-2i64; n_all];
        let mut queue: Vec<usize> = Vec::new();
        for &c in &o_cell { if blocked[c] == 0 && from[c] == -2 { from[c] = -1; queue.push(c); } }
        for p in &opt.seeds {
            for c in 0..n_all {
                if blocked[c] != 0 || from[c] != -2 { continue; }
                let (x, s) = (&sh[c].x, &sh[c].s);
                if (p[0] - x[0]).abs() <= s[0] / 2.0 && (p[1] - x[1]).abs() <= s[1] / 2.0 && (p[2] - x[2]).abs() <= s[2] / 2.0 { from[c] = -1; queue.push(c); break; }
            }
        }
        let mut out: i64 = -1;
        let mut qi = 0;
        while qi < queue.len() {
            let c = queue[qi];
            if on_box[c] != 0 && out < 0 { out = c as i64; }
            for &n in nbr(c) { if from[n] == -2 { from[n] = c as i64; queue.push(n); } }
            qi += 1;
        }
        if out >= 0 {
            let mut path: Vec<f64> = Vec::new();
            let mut c = out;
            while c >= 0 { let x = &sh[c as usize].x; path.extend_from_slice(&[x[2], x[1], x[0]]); c = from[c as usize]; }
            path.reverse();
            leak = Some(path);
        }
        {
            let mut label = vec![-1i64; n_all];
            let no = o_idx.iter().fold(0usize, |m, &i| m.max(i + 1));
            let mut part = vec![-1i64; no];
            let mut parts = 0i64;
            for k in 0..o_cell.len() {
                let (c0, oi) = (o_cell[k], o_idx[k]);
                if blocked[c0] != 0 { continue; }
                if label[c0] < 0 {
                    let mut comp = vec![c0];
                    label[c0] = parts;
                    let mut q = 0;
                    while q < comp.len() { let e = comp[q]; for &n in nbr(e) { if label[n] < 0 && from[n] != -2 { label[n] = parts; comp.push(n); } } q += 1; }
                    parts += 1;
                }
                if part[oi] < 0 { part[oi] = label[c0]; }
            }
            for i in 0..no { if part[i] >= 0 && !part.iter().enumerate().any(|(j, &v)| j != i && v == part[i]) { alone.push(i); } }
        }
        let mut seen = vec![0u8; n_all];
        for c in 0..n_all {
            if blocked[c] != 0 || from[c] != -2 || seen[c] != 0 { continue; }
            let mut comp = vec![c];
            let mut onb = false; let mut vol = 0.0f64;
            seen[c] = 1;
            let mut q = 0;
            while q < comp.len() {
                let e = comp[q];
                onb = onb || on_box[e] != 0; vol += sh[e].share * sh[e].s[0] * sh[e].s[1] * sh[e].s[2];
                for &n in nbr(e) { if seen[n] == 0 && from[n] == -2 { seen[n] = 1; comp.push(n); } }
                q += 1;
            }
            if !onb { pockets += 1; pocket_volume += vol; }
        }
        for c in 0..n_all { if blocked[c] == 0 && from[c] == -2 { blocked[c] = 1; } }
        for f in 0..fo.len() { if blocked[fo[f] as usize] != 0 || blocked[fnv[f] as usize] != 0 { fo[f] = -1; } }
        for b in 0..bcell.len() { if blocked[bcell[b] as usize] != 0 { bcell[b] = -1; } }
    }
    lap.mark("A cell no open face reaches");
    // A cell no open face reaches is blocked too (and so on).
    loop {
        let mut reach = vec![0u8; n_all];
        for f in 0..fo.len() { if fo[f] >= 0 { reach[fo[f] as usize] = 1; reach[fnv[f] as usize] = 1; } }
        for &b in &bcell { if b >= 0 { reach[b as usize] = 1; } }
        for &c in &o_cell { reach[c] = 1; }
        let mut gone = 0;
        for c in 0..n_all { if blocked[c] == 0 && reach[c] == 0 { blocked[c] = 1; gone += 1; } }
        if gone == 0 { break; }
        for f in 0..fo.len() { if fo[f] >= 0 && (blocked[fo[f] as usize] != 0 || blocked[fnv[f] as usize] != 0) { fo[f] = -1; } }
        for b in 0..bcell.len() { if bcell[b] >= 0 && blocked[bcell[b] as usize] != 0 { bcell[b] = -1; } }
    }
    lap.mark("Number the fluid cells.");
    // Number the fluid cells.
    let mut id = vec![-1i32; n_all];
    let mut nc = 0usize;
    for c in 0..n_all { if blocked[c] == 0 { id[c] = nc as i32; nc += 1; } }
    let mut index: HashMap<i64, i32> = HashMap::with_capacity(map.len());
    for (&k, &v) in map.iter() { index.insert(k, if v < 0 { -1 } else if id[v as usize] < 0 { -3 } else { id[v as usize] }); }
    let mut cx = vec![0.0f64; 3 * nc]; let mut cs = vec![0.0f64; 3 * nc]; let mut level = vec![0u8; nc]; let mut ci = vec![0i32; 3 * nc];
    let mut vol = vec![0.0f64; nc]; let mut share = vec![0.0f64; nc]; let mut fluid_c = vec![0.0f64; 3 * nc]; let mut agg = vec![0i32; nc];
    let mut groups: HashMap<i64, i32> = HashMap::new();
    for c in 0..n_all {
        let n = id[c];
        if n < 0 { continue; }
        let n = n as usize; let s = &sh[c];
        for a in 0..3 { cx[3 * n + a] = s.x[a]; cs[3 * n + a] = s.s[a]; }
        for a in 0..3 { fluid_c[3 * n + a] = if s.mixed && s.share > 0.0 { s.cen[a] } else { s.x[a] }; }
        level[n] = tl[c] as u8; ci[3 * n] = ti[c] as i32; ci[3 * n + 1] = tj[c] as i32; ci[3 * n + 2] = tk[c] as i32;
        share[n] = s.share; vol[n] = s.share * s.s[0] * s.s[1] * s.s[2];
        let pk = key(tl[c] - 1, if two[0] { ti[c] >> 1 } else { 0 }, if two[1] { tj[c] >> 1 } else { 0 }, if two[2] { tk[c] >> 1 } else { 0 });
        let ng = groups.len() as i32;
        let g = *groups.entry(pk).or_insert(ng);
        agg[n] = g;
    }
    let nagg = groups.len();
    lap.mark("Internal faces.");
    // Internal faces.
    let keep_f: Vec<usize> = (0..fo.len()).filter(|&f| fo[f] >= 0).collect();
    let nf = keep_f.len();
    let mut m_fo = vec![0i32; nf]; let mut m_fn = vec![0i32; nf]; let mut m_fa = vec![0u8; nf]; let mut m_fA = vec![0.0f64; nf]; let mut m_fd = vec![0.0f64; nf]; let mut m_fw = vec![0.0f64; nf];
    let mut fro = vec![0.0f64; 3 * nf]; let mut frn = vec![0.0f64; 3 * nf]; let mut fskew = vec![0u8; nf];
    let mut wall = vec![0.0f64; 3 * nc]; let mut side = vec![0.0f64; 6 * nc]; let mut deg = vec![0i32; nc];
    let mut hanging = false;
    for (tt, &f) in keep_f.iter().enumerate() {
        let o = id[fo[f] as usize] as usize; let n = id[fnv[f] as usize] as usize; let a = fa[f] as usize;
        let small = if cs[3 * o + a] <= cs[3 * n + a] { o } else { n };
        m_fo[tt] = o as i32; m_fn[tt] = n as i32; m_fa[tt] = a as u8; m_fA[tt] = f_a[f];
        let d_o = 0.5 * cs[3 * o + a]; let d_n = 0.5 * cs[3 * n + a];
        m_fd[tt] = d_o + d_n; m_fw[tt] = d_n / (d_o + d_n);
        for q in 0..3 {
            let xf = if q == a { cx[3 * o + a] + d_o } else { cx[3 * small + q] };
            fro[3 * tt + q] = xf - cx[3 * o + q]; frn[3 * tt + q] = xf - cx[3 * n + q];
            if q != a && (fro[3 * tt + q].abs() > 1e-12 * cs[3 * o + q] || frn[3 * tt + q].abs() > 1e-12 * cs[3 * n + q]) { fskew[tt] = 1; }
        }
        if fskew[tt] != 0 { hanging = true; }
        wall[3 * o + a] -= f_a[f]; wall[3 * n + a] += f_a[f];
        side[6 * o + 2 * a + 1] += f_a[f]; side[6 * n + 2 * a] += f_a[f];
        deg[o] += 1; deg[n] += 1;
    }
    let (skew, skew_at) = {
        let lv = |t: usize| level[m_fo[t] as usize].max(level[m_fn[t] as usize]) as usize;
        let mut list: Vec<usize> = Vec::new();
        let mut top = 0usize;
        for tt in 0..nf { if fskew[tt] != 0 { list.push(tt); top = top.max(lv(tt)); } }
        list.sort_by(|&x, &y| lv(x).cmp(&lv(y)).then(x.cmp(&y)));
        let mut at = vec![0i32; top + 2];
        for &tt in &list { at[lv(tt) + 1] += 1; }
        for l in 0..=top { at[l + 1] += at[l]; }
        (list.iter().map(|&x| x as i32).collect::<Vec<i32>>(), at)
    };
    lap.mark("Boundary faces.");
    // Boundary faces.
    let keep_b: Vec<usize> = (0..bcell.len()).filter(|&b| bcell[b] >= 0).collect();
    let keep_o: Vec<usize> = (0..o_cell.len()).filter(|&i| id[o_cell[i]] >= 0).collect();
    let nb_box = keep_b.len(); let nb = nb_box + keep_o.len();
    let mut m_bn = vec![0.0f64; 3 * nb]; let mut m_bcell = vec![0i32; nb]; let mut m_bpatch = vec![0i32; nb]; let mut m_baxis = vec![0u8; nb]; let mut m_bsign = vec![0i8; nb];
    let mut m_bA = vec![0.0f64; nb]; let mut m_bd = vec![0.0f64; nb]; let mut m_bx = vec![0.0f64; 3 * nb]; let mut bopp = vec![0u8; nb];
    for (tt, &b) in keep_b.iter().enumerate() {
        let c = id[bcell[b] as usize] as usize; let a = (bpatch[b] >> 1) as usize; let sg: f64 = if bpatch[b] & 1 != 0 { 1.0 } else { -1.0 };
        m_bcell[tt] = c as i32; m_bpatch[tt] = bpatch[b]; m_baxis[tt] = a as u8; m_bsign[tt] = sg as i8; m_bA[tt] = b_a[b]; m_bd[tt] = 0.5 * cs[3 * c + a];
        for q in 0..3 { m_bx[3 * tt + q] = cx[3 * c + q] + if q == a { sg * m_bd[tt] } else { 0.0 }; }
        m_bn[3 * tt + a] = sg;
        wall[3 * c + a] -= sg * b_a[b];
    }
    let mut open_v = vec![0.0f64; 3 * nc];
    for (j, &i) in keep_o.iter().enumerate() {
        let tt = nb_box + j; let c = id[o_cell[i]] as usize; let op = &opt.openings[o_idx[i]];
        let mut hmin = f64::INFINITY;
        for a in 0..3 { if two[a] { hmin = jmin(hmin, cs[3 * c + a]); } }
        m_bcell[tt] = c as i32; m_bpatch[tt] = 6 + o_idx[i] as i32; m_baxis[tt] = 3; m_bA[tt] = o_a[i];
        let mut df = 0.0f64;
        for q in 0..3 { df += (o_x[3 * i + q] - fluid_c[3 * c + q]) * op.n[q]; }
        m_bd[tt] = jmax(jmax(o_d[i], df.abs()), 0.1 * hmin);
        for q in 0..3 { m_bx[3 * tt + q] = o_x[3 * i + q]; m_bn[3 * tt + q] = op.n[q]; wall[3 * c + q] -= op.n[q] * o_a[i]; open_v[3 * c + q] += op.n[q] * o_a[i]; }
    }
    for c in 0..nc {
        let o = hypot3(open_v[3 * c], open_v[3 * c + 1], open_v[3 * c + 2]);
        if o != 0.0 && hypot3(wall[3 * c], wall[3 * c + 1], wall[3 * c + 2]) < 0.15 * o { wall[3 * c] = 0.0; wall[3 * c + 1] = 0.0; wall[3 * c + 2] = 0.0; }
    }
    for tt in 0..nb_box {
        let c = m_bcell[tt] as usize; let a = m_baxis[tt] as usize; let full = cs[3 * c + (a + 1) % 3] * cs[3 * c + (a + 2) % 3];
        if share[c] == 1.0 && side[6 * c + 2 * a + if m_bsign[tt] > 0 { 0 } else { 1 }] > 0.99 * full { bopp[tt] = 1; }
    }
    lap.mark("Links.");
    // Links.
    let mut ptr = vec![0i32; nc + 1];
    for c in 0..nc { ptr[c + 1] = ptr[c] + deg[c]; }
    let mut adj = vec![0i32; ptr[nc] as usize]; let mut fso = vec![0i32; nf]; let mut fsn = vec![0i32; nf];
    let mut fill: Vec<i32> = ptr[..nc].to_vec();
    for tt in 0..nf {
        let (o, n) = (m_fo[tt] as usize, m_fn[tt] as usize);
        fso[tt] = fill[o]; adj[fill[o] as usize] = n as i32; fill[o] += 1;
        fsn[tt] = fill[n]; adj[fill[n] as usize] = o as i32; fill[n] += 1;
    }
    lap.mark("Walls.");
    // Walls.
    let mut back = vec![0usize; nc];
    for c in 0..n_all { if id[c] >= 0 { back[id[c] as usize] = c; } }
    struct Wl { a: f64, n: [f64; 3], d: f64, t: f64, probe: Option<[f64; 4]> }
    let walls: Vec<Option<Wl>> = (0..nc).into_par_iter().with_min_len(256).map(|n| {
        let (w0, w1, w2) = (wall[3 * n], wall[3 * n + 1], wall[3 * n + 2]);
        let area = hypot3(w0, w1, w2);
        let (mut least, mut diag, mut hmin) = (f64::INFINITY, 0.0f64, f64::INFINITY);
        for a in 0..3 {
            if !two[a] { continue; }
            least = jmin(least, cs[3 * n + (a + 1) % 3] * cs[3 * n + (a + 2) % 3]);
            diag = hypot2(diag, cs[3 * n + a]); hmin = jmin(hmin, cs[3 * n + a]);
        }
        if area < 1e-9 * least { return None; }
        let (nx, ny, nz) = (w0 / area, w1 / area, w2 / area);
        let c = back[n];
        let from = if sh[c].mixed { sh[c].cen } else { [cx[3 * n], cx[3 * n + 1], cx[3 * n + 2]] };
        let (mut lo, mut hi) = (0.0f64, 0.0f64);
        for s in 1..=16 { hi = s as f64 * diag / 8.0; if !fluid(from[0] + nx * hi, from[1] + ny * hi, from[2] + nz * hi) { break; } lo = hi; }
        for _ in 0..30 {
            let md = 0.5 * (lo + hi);
            if fluid(from[0] + nx * md, from[1] + ny * md, from[2] + nz * md) { lo = md; } else { hi = md; }
        }
        let t = 0.5 * (lo + hi);
        let d = (from[0] + nx * t - cx[3 * n]) * nx + (from[1] + ny * t - cx[3 * n + 1]) * ny + (from[2] + nz * t - cx[3 * n + 2]) * nz;
        let probe = if d < PROBE_NEAR * hmin { Some([from[0] + nx * t, from[1] + ny * t, from[2] + nz * t, hmin]) } else { None };
        Some(Wl { a: area, n: [nx, ny, nz], d: jmax(d, 0.05 * hmin), t: jmax(if sh[c].mixed { t } else { d }, 0.05 * hmin), probe })
    }).collect();
    let mut wall_a = vec![0.0f64; nc]; let mut wall_n = vec![0.0f64; 3 * nc]; let mut wall_d = vec![0.0f64; nc]; let mut wall_t = vec![0.0f64; nc];
    let mut wall_p = vec![-1i32; nc]; let mut wall_r = vec![0.0f64; 3 * nc]; let mut wall_h = vec![0.0f64; nc];
    let mut probes: Vec<(usize, [f64; 4])> = Vec::new();
    for (n, w) in walls.into_iter().enumerate() {
        if let Some(w) = w {
            wall_a[n] = w.a; wall_n[3 * n] = w.n[0]; wall_n[3 * n + 1] = w.n[1]; wall_n[3 * n + 2] = w.n[2]; wall_d[n] = w.d; wall_t[n] = w.t;
            if let Some(p) = w.probe { probes.push((n, p)); }
        }
    }
    for (n, p) in probes {
        let h = PROBE_OFF * p[3];
        let (x, y, z) = (p[0] - h * wall_n[3 * n], p[1] - h * wall_n[3 * n + 1], p[2] - h * wall_n[3 * n + 2]);
        let c = cell_at(&bx, two, &index, x, y, z);
        if c < 0 || c as usize == n { continue; }
        let c = c as usize;
        wall_p[n] = c as i32; wall_h[n] = h;
        if share[c] < 1.0 { continue; }
        wall_r[3 * n] = x - cx[3 * c]; wall_r[3 * n + 1] = y - cx[3 * c + 1]; wall_r[3 * n + 2] = z - cx[3 * c + 2];
    }
    let mesh = Mesh {
        nc, nf, nb, two, cx, cs, level, vol, share,
        fo: m_fo, fnb: m_fn, fa: m_fa, fA: m_fA, fd: m_fd, fw: m_fw, fro, frn, fskew, skew, skewAt: skew_at,
        bcell: m_bcell, bpatch: m_bpatch, baxis: m_baxis, bsign: m_bsign, bA: m_bA, bd: m_bd, bx: m_bx, bn: m_bn, bopp,
        wallA: wall_a, wallN: wall_n, wallD: wall_d, wallT: wall_t, fluidC: fluid_c, wallP: wall_p, wallR: wall_r, wallH: wall_h,
        ptr, adj, fso, fsn, agg, nagg,
    };
    Built { mesh, bx, ci, index, hanging, leak, pockets, pocket_volume, alone }
}

/// mesh.ts `cellAt`.
pub fn cell_at(b: &MeshBox, two: [bool; 3], index: &HashMap<i64, i32>, x: f64, y: f64, z: f64) -> i64 {
    let p = [x, y, z];
    let mut q = [0i64; 3];
    for a in 0..3 {
        if !two[a] { continue; }
        let s = ((p[a] - b.o[a]) / b.h[a]).floor();
        if !(s >= 0.0) || s >= b.n[a] as f64 { return -1; }
        q[a] = s as i64;
    }
    for l in 0..32i64 {
        let v = match index.get(&key(l, q[0], q[1], q[2])) { Some(&v) => v, None => return -1 };
        if v != -1 { return if v < 0 { -1 } else { v as i64 }; }
        for a in 0..3 {
            if two[a] {
                let f = ((p[a] - b.o[a]) / (b.h[a] / (2i64 << l) as f64)).floor();
                q[a] = jmin(f, (((b.n[a] as i64) << (l + 1)) - 1) as f64) as i64;
            }
        }
    }
    -1
}

/// lids.ts `lidWithin`: the test of the points of a lid's plane (mm) inside its outline grown by `grow` (mm).
pub struct LidTest { o: [f64; 3], t1: [f64; 3], t2: [f64; 3], u: Vec<f64>, v: Vec<f64>, u0: Vec<f64>, v0: Vec<f64>, grow: f64, reach2: f64 }
impl LidTest {
    pub fn new(o: [f64; 3], n: [f64; 3], pts: &[f64], grow: f64) -> LidTest {
        let [nx, ny, nz] = n;
        let mut t1 = if nx.abs() < 0.9 { [0.0, -nz, ny] } else { [-nz, 0.0, nx] };
        let s = hypot3(t1[0], t1[1], t1[2]);
        t1[0] /= s; t1[1] /= s; t1[2] /= s;
        let t2 = [ny * t1[2] - nz * t1[1], nz * t1[0] - nx * t1[2], nx * t1[1] - ny * t1[0]];
        let m = pts.len() / 3;
        let (mut uu, mut vv) = (vec![0.0; m], vec![0.0; m]);
        let (mut u0, mut v0) = (vec![0.0; m], vec![0.0; m]);
        let mut far = 0.0;
        for i in 0..m {
            let (dx, dy, dz) = (pts[3 * i] - o[0], pts[3 * i + 1] - o[1], pts[3 * i + 2] - o[2]);
            let u = dx * t1[0] + dy * t1[1] + dz * t1[2]; let v = dx * t2[0] + dy * t2[1] + dz * t2[2];
            let r0 = hypot2(u, v); let r = if r0 == 0.0 || r0.is_nan() { 1.0 } else { r0 };
            uu[i] = u * (1.0 + grow / r); vv[i] = v * (1.0 + grow / r);
            u0[i] = u; v0[i] = v;
            if r > far { far = r; }
        }
        let reach = (far + grow) * 1.001;
        LidTest { o, t1, t2, u: uu, v: vv, u0, v0, grow, reach2: reach * reach }
    }
    pub fn test(&self, x: f64, y: f64, z: f64) -> bool {
        let (dx, dy, dz) = (x - self.o[0], y - self.o[1], z - self.o[2]);
        let (t1, t2) = (&self.t1, &self.t2);
        let u = dx * t1[0] + dy * t1[1] + dz * t1[2]; let v = dx * t2[0] + dy * t2[1] + dz * t2[2];
        let (uu, vv) = (&self.u, &self.v);
        let m = uu.len();
        let mut inside = false;
        if m == 0 { return false; }
        let mut j = m - 1;
        for i in 0..m {
            if (vv[i] > v) != (vv[j] > v) && u < (uu[j] - uu[i]) * (v - vv[i]) / (vv[j] - vv[i]) + uu[i] { inside = !inside; }
            j = i;
        }
        if inside || !(self.grow > 0.0) || u * u + v * v > self.reach2 { return inside; }
        // within `grow` of the outline itself (lids.ts)
        let g2 = self.grow * self.grow;
        let (u0, v0) = (&self.u0, &self.v0);
        let mut j = m - 1;
        for i in 0..m {
            let (ax, ay) = (u0[j], v0[j]);
            let (bx, by, px, py) = (u0[i] - ax, v0[i] - ay, u - ax, v - ay);
            let l = bx * bx + by * by;
            let mut t = if l > 0.0 { (px * bx + py * by) / l } else { 0.0 };
            t = if t < 0.0 { 0.0 } else if t > 1.0 { 1.0 } else { t };
            let (ex, ey) = (px - t * bx, py - t * by);
            if ex * ex + ey * ey <= g2 { return true; }
            j = i;
        }
        false
    }
}

/// A lid as lids.ts `LidLoop` gives it (mm): centre, unit normal out of the cavity, radius, outline points.
pub struct LidLoop { pub o: [f64; 3], pub n: [f64; 3], pub r: f64, pub pts: Vec<f64> }

pub struct Region {
    pub built: Built,
    pub h: f64,
    pub volume: f64,
    pub lid_area: Vec<f64>,
    pub lid_centre: Vec<[f64; 3]>,
    pub porous: Vec<Vec<f64>>,
}

/// region.ts `seedPoint` (mm).
pub fn seed_point(body: &Body, p: &[f64], h: f64) -> [f64; 3] {
    if p.len() < 6 { return [p[0], p[1], p[2]]; }
    let mut t = 0.0;
    for k in 1..=6 {
        let s = k as f64 * h / 8.0;
        if body.inside(p[0] + s * p[3], p[1] + s * p[4], p[2] + s * p[5]) { break; }
        t = s;
    }
    if t == 0.0 { t = h / 16.0; }
    [p[0] + t * p[3], p[1] + t * p[4], p[2] + t * p[5]]
}

/// region.ts `modelRegion` with an explicit root cell `h` (m): triangles, box and lids in mm, the grid in metres.
pub fn model_region(tris: &[f64], lo: [f64; 3], hi: [f64; 3], lids: &[LidLoop], h: f64, wall_level: i64, k: usize, seeds: &[Vec<f64>], porous: &[Vec<f64>]) -> Region {
    let mm = 1e-3;
    let body = Body::new(tris);
    // the same body casting along the other axes, for lines of points along them
    let others: Vec<Option<Body>> = (0..3).map(|a| if a == body.ray() || hi[a] <= lo[a] { None } else { Some(Body::along(tris, a)) }).collect();
    let pbs: Vec<Body> = porous.iter().map(|t| Body::new(t)).collect();
    let solid = |x: f64, y: f64, z: f64| body.inside(x / mm, y / mm, z / mm);
    let on: Vec<LidTest> = lids.iter().map(|l| LidTest::new(l.o, l.n, &l.pts, 1e-6 * l.r)).collect();
    let plate: Vec<LidTest> = lids.iter().map(|l| LidTest::new(l.o, l.n, &l.pts, h / mm)).collect();
    let lo_m: Vec<[f64; 3]> = lids.iter().map(|l| [l.o[0] * mm, l.o[1] * mm, l.o[2] * mm]).collect();
    let thick = 2.0 * h;
    let rest = |x: f64, y: f64, z: f64| -> bool {
        for i in 0..lids.len() {
            let (o, n) = (&lo_m[i], &lids[i].n);
            let d = (x - o[0]) * n[0] + (y - o[1]) * n[1] + (z - o[2]) * n[2];
            if d > 0.0 && d < thick {
                let (px, py, pz) = (x - d * n[0], y - d * n[1], z - d * n[2]);
                if plate[i].test(px / mm, py / mm, pz / mm) { return false; }
            }
        }
        true
    };
    let fluid = |x: f64, y: f64, z: f64| -> bool { !solid(x, y, z) && rest(x, y, z) };
    let withins: Vec<Box<dyn Fn(f64, f64, f64) -> bool + Sync + '_>> = (0..lids.len()).map(|i| {
        let t = &on[i];
        Box::new(move |x: f64, y: f64, z: f64| t.test(x / mm, y / mm, z / mm)) as Box<dyn Fn(f64, f64, f64) -> bool + Sync>
    }).collect();
    let refine = |x: f64, y: f64, z: f64, size: f64, _l: i64| -> bool {
        let r = (size / 2.0 + h) / mm; let c = [x / mm, y / mm, z / mm];
        let a = [c[0] - r, c[1] - r, c[2] - r]; let b = [c[0] + r, c[1] + r, c[2] + r];
        pbs.iter().any(|p| p.hint(&a, &b).is_some())
    };
    let wl = wall_level;
    let lo3 = [lo[0] * mm, lo[1] * mm, lo[2] * mm]; let hi3 = [hi[0] * mm, hi[1] * mm, hi[2] * mm];
    let mut n = [0usize; 3]; let mut org = [0.0f64; 3];
    for a in 0..3 { n[a] = ((hi3[a] - lo3[a]) / h).ceil() as usize + 5; org[a] = lo3[a] - (2.37 + 0.11 * a as f64) * h; }
    let seeds_m: Vec<[f64; 3]> = seeds.iter().map(|p| { let s = seed_point(&body, p, h / mm); [s[0] * mm, s[1] * mm, s[2] * mm] }).collect();
    let openings: Vec<Opening> = (0..lids.len()).map(|i| Opening { o: lo_m[i], n: lids[i].n, within: &*withins[i] }).collect();
    let opts = MeshOpts {
        openings, region: true, seeds: seeds_m, fluid: &fluid, wall_level: wl, buffer: 1.0,
        refine: if pbs.is_empty() { None } else { Some(&refine) },
        max_level: if pbs.is_empty() { wl } else { wl.max(1) }, k, solid: [0, 1, 2].map(|a| if a == body.ray() { Some(&body) } else { others[a].as_ref() }), rest: Some(&rest),
    };
    if std::env::var_os("MC_MESH_LOG").is_some() { eprintln!("  body ray along axis {}, {} triangles", body.ray(), tris.len() / 9); }
    let built = build_mesh(MeshBox { n, h: [h, h, h], o: org }, &opts);
    let m = &built.mesh;
    let mut lid_area = vec![0.0f64; lids.len()]; let mut lid_centre = vec![[0.0f64; 3]; lids.len()];
    for b in 0..m.nb {
        let i = m.bpatch[b] - 6;
        if i < 0 { continue; }
        let i = i as usize;
        lid_area[i] += m.bA[b];
        for q in 0..3 { lid_centre[i][q] += m.bA[b] * m.bx[3 * b + q]; }
    }
    for i in 0..lids.len() { if lid_area[i] != 0.0 { for q in 0..3 { lid_centre[i][q] /= lid_area[i]; } } }
    let mut volume = 0.0f64;
    for c in 0..m.nc { volume += m.vol[c]; }
    let por = if pbs.is_empty() { Vec::new() } else { porous_shares(m, &pbs, &solid, k) };
    drop(opts);
    Region { built, h, volume, lid_area, lid_centre, porous: por }
}

/// region.ts `porousShares`.
pub fn porous_shares(m: &Mesh, bodies: &[Body], solid: &(dyn Fn(f64, f64, f64) -> bool + Sync), k: usize) -> Vec<Vec<f64>> {
    let mm = 1e-3;
    bodies.iter().map(|b| {
        (0..m.nc).into_par_iter().with_min_len(64).map(|c| {
            let (x, y, z) = (m.cx[3 * c], m.cx[3 * c + 1], m.cx[3 * c + 2]);
            let (sx, sy, sz) = (m.cs[3 * c], m.cs[3 * c + 1], m.cs[3 * c + 2]);
            let lo = [(x - sx / 2.0) / mm, (y - sy / 2.0) / mm, (z - sz / 2.0) / mm]; let hi = [(x + sx / 2.0) / mm, (y + sy / 2.0) / mm, (z + sz / 2.0) / mm];
            if b.hint(&lo, &hi).is_none() { return if b.inside(x / mm, y / mm, z / mm) { 1.0 } else { 0.0 }; }
            let (mut fl, mut inn) = (0u32, 0u32);
            for i in 0..k { for j in 0..k { for l in 0..k {
                let px = x + ((i as f64 + 0.5) / k as f64 - 0.5) * sx; let py = y + ((j as f64 + 0.5) / k as f64 - 0.5) * sy; let pz = z + ((l as f64 + 0.5) / k as f64 - 0.5) * sz;
                if solid(px, py, pz) { continue; }
                fl += 1;
                if b.inside(px / mm, py / mm, pz / mm) { inn += 1; }
            } } }
            if fl != 0 { inn as f64 / fl as f64 } else { 0.0 }
        }).collect()
    }).collect()
}
