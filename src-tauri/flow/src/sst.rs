//! src/flow/sst.ts natively: the k-ω SST model's set-up (wall elements, wall distance, tied pairs, the ω band) and
//! its wall law. The iteration (`Sst.step`) is solve.rs `S::sst_step`, since it takes the solver's gradient; its
//! loops are the shared ops. Every serial loop follows the TypeScript in the same order of operations, and exp, log
//! and tanh are V8's (flowops.rs's fdlibm ports), so the numbers are the page's to the last bit.

use crate::ops::{fd_exp, fd_log};
use crate::solve::Problem;
use crate::{hypot2, hypot3, jmax, jmin};

pub const KAPPA: f64 = 0.41;
pub const BSTAR: f64 = 0.09;
/// sst.ts `KWALL_MIN`.
const KWALL_MIN: f64 = 11.0;
/// sst.ts `PG_*`, `WALL_REACH`, `EVEN_COS`.
const PG_YPLUS: f64 = 11.0;
const PG_FADE: f64 = 30.0;
const PG_MIN: f64 = 0.25;
const PG_MAX: f64 = 9.0;
const PG_FLOOR: f64 = 0.3;
const PG_STEPS: usize = 4;
const PG_UP: usize = 2;
const PG_AWAY: f64 = 0.5;
const WALL_REACH: f64 = 0.5;
const EVEN_COS: f64 = 0.9;
pub const SK1: f64 = 0.85;
pub const SK2: f64 = 1.0;
pub const SW1: f64 = 0.5;
pub const SW2: f64 = 0.856;
pub const B1: f64 = 0.075;

/// sst.ts `Turbulence`.
#[derive(Clone, Default)]
pub struct Turbulence { pub intensity: Option<f64>, pub ratio: Option<f64>, pub speed: Option<f64>, pub alpha: Option<f64>, pub band: Option<f64>, pub link: Option<f64>, pub kwall: bool, pub even: Option<f64>, pub pgrad: bool }

/// sst.ts `reichardt`.
pub fn reichardt(yp: f64) -> (f64, f64) {
    let e11 = fd_exp(-yp / 11.0);
    let e3 = fd_exp(-yp / 3.0);
    (fd_log(1.0 + KAPPA * yp) / KAPPA + 7.8 * (1.0 - e11 - yp / 11.0 * e3),
     1.0 / (1.0 + KAPPA * yp) + 7.8 * (e11 / 11.0 - e3 / 11.0 + yp / 33.0 * e3))
}

/// sst.ts `wallYPlus`.
pub fn wall_y_plus(re: f64) -> f64 {
    if !(re > 1e-12) { return 0.0; }
    let mut yp = re.sqrt();
    for _ in 0..40 {
        let (f, fp) = reichardt(yp);
        let d = (yp * f - re) / (f + yp * fp);
        yp = jmax(yp - d, 0.1 * yp);
        if d.abs() < 1e-10 * yp { break; }
    }
    yp
}

/// Time levels (energy.ts `TimeLevels`).
pub struct TimeLevels { pub inv: f64, pub first: bool, pub n: Vec<f64>, pub m: Vec<f64> }
impl TimeLevels {
    pub fn of(phi: &[f64], dt: f64) -> TimeLevels { TimeLevels { inv: 1.0 / dt, first: true, n: phi.to_vec(), m: phi.to_vec() } }
    pub fn next(&mut self, phi: &[f64]) { self.m.copy_from_slice(&self.n); self.n.copy_from_slice(phi); self.first = false; }
    /// energy.ts `timeTerm` with the capacity `cap(c)`.
    pub fn term(&self, cap: impl Fn(usize) -> f64, nc: usize, aP: &mut [f64], b: &mut [f64]) {
        for c in 0..nc {
            let a = cap(c) * self.inv;
            if self.first { aP[c] += a; b[c] += a * self.n[c]; } else { aP[c] += 1.5 * a; b[c] += a * (2.0 * self.n[c] - 0.5 * self.m[c]); }
        }
    }
}

pub struct Sst {
    pub k: Vec<f64>, pub om: Vec<f64>, pub mut_: Vec<f64>,
    pub time: Option<[TimeLevels; 2]>,
    pub y: Vec<f64>,
    pub utau: Vec<f64>, pub wcell: Vec<i32>, pub wface: Vec<i32>,
    pub wy: Vec<f64>, pub wn: Vec<f64>, pub prim: Vec<u8>,
    pub kin: f64, pub omin: f64, pub alpha: f64, pub kwall: bool,
    pub kFix: Vec<f64>, pub wFix: Vec<f64>,
    pub gk: Vec<f64>, pub gw: Vec<f64>,
    pub S: Vec<f64>, pub F1: Vec<f64>, pub P: Vec<f64>, pub omW: Vec<f64>,
    pub aP: Vec<f64>, pub aN: Vec<f64>, pub b: Vec<f64>, pub E: Vec<f64>,
    pub linkS: Vec<i32>, pub linkM: Vec<i32>, pub linkKs: Vec<i32>, pub linkKm: Vec<i32>,
    pub bandC: Vec<i32>, pub bandE: Vec<i32>,
    /// `Turbulence.even` / `pgrad` (see sst.ts): law distance, the wall cells about each, the cell the pressure gradient is read in.
    pub wyl: Vec<f64>, pub nbAt: Option<Vec<usize>>, pub nbOf: Vec<usize>, pub pgc: Vec<usize>, pub pgrad: bool,
    /// Card team: which elements `walls` reads and writes (built on first use).
    pub cix: Option<Box<WallIdx>>,
}

/// The elements `walls` touches, so a card hands over only those: cells under the walls (`cells`), their gradient
/// components (`grad`), wall faces (`faces`), cells of walls inside cells (`inner`), first wall cells (`prim`) and
/// cells whose wall ω it sets (`omw` = `prim` + band).
pub struct WallIdx { pub cells: Vec<u32>, pub grad: Vec<u32>, pub faces: Vec<u32>, pub inner: Vec<u32>, pub prim: Vec<u32>, pub omw: Vec<u32> }

impl WallIdx {
    pub fn of(t: &Sst) -> WallIdx {
        let mut cells: Vec<u32> = t.wcell.iter().map(|&c| c as u32).collect();
        cells.sort(); cells.dedup();
        let mut gc: Vec<u32> = Vec::new();
        if t.pgrad {
            for e in 0..t.wcell.len() {
                let span = t.nbAt.as_ref().map(|n| (n[e], n[e + 1])).filter(|s| s.1 > s.0);
                match span { Some((q0, q1)) => for q in q0..q1 { gc.push(t.pgc[t.nbOf[q]] as u32); }, None => gc.push(t.pgc[e] as u32) }
            }
            gc.sort(); gc.dedup();
        }
        let grad = gc.iter().flat_map(|&o| [3 * o, 3 * o + 1, 3 * o + 2]).collect();
        let faces = t.wface.iter().filter(|&&i| i >= 0).map(|&i| i as u32).collect();
        let inner = (0..t.wcell.len()).filter(|&e| t.wface[e] < 0).map(|e| t.wcell[e] as u32).collect();
        let prim: Vec<u32> = (0..t.wcell.len()).filter(|&e| t.prim[e] != 0).map(|e| t.wcell[e] as u32).collect();
        let mut omw = prim.clone();
        omw.extend(t.bandC.iter().map(|&c| c as u32));
        omw.sort(); omw.dedup();
        WallIdx { cells, grad, faces, inner, prim, omw }
    }
}

impl Sst {
    pub fn new(pb: &Problem, t: &Turbulence, kind: &[u8], ub: &[f64]) -> Sst {
        let m = &pb.mesh;
        let (nc, nb) = (m.nc, m.nb);
        let nu = pb.mu / pb.rho;
        let mut speed = t.speed.unwrap_or(0.0);
        if speed == 0.0 || speed.is_nan() { for i in 0..nb { speed = jmax(speed, hypot3(ub[3 * i], ub[3 * i + 1], ub[3 * i + 2])); } }
        let iu = t.intensity.unwrap_or(0.05) * (if speed != 0.0 && !speed.is_nan() { speed } else { 1.0 });
        let kin = jmax(1.5 * (iu * iu), 1e-12);
        let omin = kin / (nu * t.ratio.unwrap_or(10.0));
        let alpha = t.alpha.unwrap_or(0.7);
        let two = [m.two[0] as u8 as f64, m.two[1] as u8 as f64, m.two[2] as u8 as f64];
        // wall elements
        let (mut cells, mut faces, mut ys, mut ns, mut xs, mut sz): (Vec<i32>, Vec<i32>, Vec<f64>, Vec<f64>, Vec<f64>, Vec<f64>) = Default::default();
        for i in 0..nb {
            if kind[i] != 1 { continue; }
            let c = m.bcell[i] as usize;
            let a = m.baxis[i] as usize;
            cells.push(c as i32); faces.push(i as i32); ys.push(m.bd[i]); ns.extend_from_slice(&m.bn[3 * i..3 * i + 3]);
            xs.extend_from_slice(&m.bx[3 * i..3 * i + 3]);
            sz.push(jmax(m.cs[3 * c + (a + 1) % 3] * two[(a + 1) % 3], m.cs[3 * c + (a + 2) % 3] * two[(a + 2) % 3]));
        }
        for c in 0..nc {
            if m.wallA[c] == 0.0 { continue; }
            let d = m.wallD[c];
            let wt = m.wallT[c];
            cells.push(c as i32); faces.push(-1); ys.push(if wt != 0.0 && !wt.is_nan() { wt } else { d });
            ns.extend_from_slice(&m.wallN[3 * c..3 * c + 3]);
            xs.push(m.cx[3 * c] + d * m.wallN[3 * c]); xs.push(m.cx[3 * c + 1] + d * m.wallN[3 * c + 1]); xs.push(m.cx[3 * c + 2] + d * m.wallN[3 * c + 2]);
            sz.push(jmax(jmax(m.cs[3 * c] * two[0], m.cs[3 * c + 1] * two[1]), m.cs[3 * c + 2] * two[2]));
        }
        let ne = cells.len();
        let mut prim = vec![0u8; ne];
        // wall distance through bins of elements (see sst.ts)
        let mut y = vec![f64::INFINITY; nc];
        let mut lo = [f64::INFINITY; 3];
        let mut hi = [f64::NEG_INFINITY; 3];
        let mut smax = 0.0f64;
        for e in 0..ne {
            for a in 0..3 { lo[a] = jmin(lo[a], xs[3 * e + a]); hi[a] = jmax(hi[a], xs[3 * e + a]); }
            smax = jmax(smax, sz[e]);
        }
        let mut vol = 1.0f64;
        for a in 0..3 { if m.two[a] { vol *= jmax(jmax(hi[a] - lo[a], smax), 1e-30); } }
        let dims = two[0] + two[1] + two[2];
        let mut bin = jmax(jmax(smax, 2.0 * fd_exp(fd_log(vol / jmax(ne as f64, 1.0)) / jmax(dims, 1.0))), 1e-30);
        let mut nbin = [1usize; 3];
        loop {
            let mut tot = 1usize;
            for a in 0..3 { nbin[a] = if m.two[a] { jmax(1.0, ((hi[a] - lo[a]) / bin + 1e-9).ceil()) as usize } else { 1 }; tot = tot.saturating_mul(nbin[a]); }
            if tot <= 4 * ne + 64 { break; }
            bin *= 1.26;
        }
        let bin_of = |x: f64, a: usize| -> usize { if m.two[a] { jmin((nbin[a] - 1) as f64, jmax(0.0, ((x - lo[a]) / bin).floor())) as usize } else { 0 } };
        let nbins = nbin[0] * nbin[1] * nbin[2];
        let mut bptr = vec![0i32; nbins + 1];
        let mut bof = vec![0usize; ne];
        for e in 0..ne { bof[e] = (bin_of(xs[3 * e], 0) * nbin[1] + bin_of(xs[3 * e + 1], 1)) * nbin[2] + bin_of(xs[3 * e + 2], 2); bptr[bof[e] + 1] += 1; }
        for i in 0..nbins { bptr[i + 1] += bptr[i]; }
        let mut bel = vec![0usize; ne];
        let mut bat: Vec<i32> = bptr[..nbins].to_vec();
        for e in 0..ne { bel[bat[bof[e]] as usize] = e; bat[bof[e]] += 1; }
        let mut near = vec![-1i32; nc];
        let (two0, two1, two2) = (m.two[0], m.two[1], m.two[2]);
        let nb_i = [nbin[0] as i64, nbin[1] as i64, nbin[2] as i64];
        if ne > 0 {
            for c in 0..nc {
                let mut best = f64::INFINITY;
                let (x0, x1, x2) = (m.cx[3 * c], m.cx[3 * c + 1], m.cx[3 * c + 2]);
                let mut ci = [0i64; 3];
                let mut out = 0.0f64;
                for a in 0..3 {
                    if !m.two[a] { continue; }
                    let x = m.cx[3 * c + a];
                    ci[a] = ((x - lo[a]) / bin).floor() as i64;
                    let o = jmax(jmax(lo[a] - x, x - hi[a]), 0.0);
                    out = jmax(out, o);
                }
                let rmax = nb_i[0].max(nb_i[1]).max(nb_i[2]) + (out / bin).ceil() as i64 + 1;
                let mut r = 0i64;
                while r <= rmax {
                    if r > 0 && best.sqrt() + smax / 2.0 <= (r - 1) as f64 * bin { break; }
                    let (i0, i1) = (0.max(ci[0] - r), (nb_i[0] - 1).min(ci[0] + r));
                    let (j0, j1) = (0.max(ci[1] - r), (nb_i[1] - 1).min(ci[1] + r));
                    let (k0, k1) = (0.max(ci[2] - r), (nb_i[2] - 1).min(ci[2] + r));
                    let mut i = i0;
                    while i <= i1 {
                        let mut j = j0;
                        while j <= j1 {
                            let side = r == 0 || (two0 && (i - ci[0]).abs() == r) || (two1 && (j - ci[1]).abs() == r);
                            let (ka, kb, ks) = if side { (k0, k1, 1) } else { (ci[2] - r, ci[2] + r, 2 * r) };
                            if side || two2 {
                                let mut k = ka;
                                while k <= kb {
                                    if k >= k0 && k <= k1 {
                                        let b = ((i * nb_i[1] + j) * nb_i[2] + k) as usize;
                                        for q in bptr[b] as usize..bptr[b + 1] as usize {
                                            let e = bel[q];
                                            let (mut dn, mut d2) = (0.0f64, 0.0f64);
                                            if two0 { let rr = x0 - xs[3 * e]; dn += rr * ns[3 * e]; d2 += rr * rr; }
                                            if two1 { let rr = x1 - xs[3 * e + 1]; dn += rr * ns[3 * e + 1]; d2 += rr * rr; }
                                            if two2 { let rr = x2 - xs[3 * e + 2]; dn += rr * ns[3 * e + 2]; d2 += rr * rr; }
                                            let tt = jmax(jmax(d2 - dn * dn, 0.0).sqrt() - sz[e] / 2.0, 0.0);
                                            let d = dn * dn + tt * tt;
                                            if d < best { best = d; near[c] = e as i32; }
                                        }
                                    }
                                    k += ks;
                                }
                            }
                            j += 1;
                        }
                        i += 1;
                    }
                    r += 1;
                }
                y[c] = best.sqrt();
            }
        }
        let mut own = vec![f64::INFINITY; nc];
        let mut first = vec![-1i32; nc];
        for e in 0..ne { let c = cells[e] as usize; if ys[e] < own[c] { own[c] = ys[e]; first[c] = e as i32; } }
        for c in 0..nc { if first[c] >= 0 { y[c] = own[c]; prim[first[c] as usize] = 1; } }
        for c in 0..nc { if !(y[c] < f64::INFINITY) { y[c] = 1e30; } }
        let mut wy = ys.clone();
        let (mut linkS, mut linkM, mut linkKs, mut linkKm) = (Vec::new(), Vec::new(), Vec::new(), Vec::new());
        if let Some(link) = t.link.filter(|&l| l != 0.0 && !l.is_nan()) {
            let mut best = vec![0.0f64; nc];
            let mut bm = vec![-1i32; nc];
            let mut bs = vec![0i32; nc];
            let mut bk = vec![0i32; nc];
            let slave = |c: usize| first[c] >= 0 && faces[first[c] as usize] < 0 && m.share[c] < link;
            for f in 0..m.nf {
                let (o, n, a) = (m.fo[f] as usize, m.fnb[f] as usize, m.fa[f] as usize);
                for (c, x, sg, kc, kx) in [(o, n, 1.0, m.fso[f], m.fsn[f]), (n, o, -1.0, m.fsn[f], m.fso[f])] {
                    if !slave(c) || slave(x) { continue; }
                    let sc = -sg * ns[3 * first[c] as usize + a] * m.fA[f];
                    if sc > best[c] { best[c] = sc; bm[c] = x as i32; bs[c] = kc; bk[c] = kx; }
                }
            }
            for c in 0..nc {
                if bm[c] < 0 { continue; }
                let x = bm[c] as usize;
                let e = first[c] as usize;
                linkS.push(c as i32); linkM.push(x as i32); linkKs.push(bs[c]); linkKm.push(bk[c]);
                let yy = (m.vol[c] * ys[e] + m.vol[x] * y[x]) / (m.vol[c] + m.vol[x]);
                wy[e] = yy; y[c] = yy;
            }
        }
        let mut wyl = wy.clone();
        let mut nbAt: Option<Vec<usize>> = None;
        let mut nbOf: Vec<usize> = Vec::new();
        if let Some(even) = t.even.filter(|&l| l != 0.0 && !l.is_nan()) {
            let mut master = vec![-1i32; nc];
            for q in 0..linkS.len() { master[linkS[q] as usize] = linkM[q]; }
            let mut hm = f64::INFINITY;
            for e in 0..ne {
                if faces[e] >= 0 { continue; }
                if sz[e] < hm { hm = sz[e]; }
                let mut far = 0.0f64;
                for pass in 0..2 {
                    let c = if pass == 1 { master[cells[e] as usize] } else { cells[e] };
                    if c < 0 { continue; }
                    let c = c as usize;
                    for k in 0..8usize {
                        let mut d = 0.0f64;
                        for a in 0..3 { if m.two[a] { d -= (m.cx[3 * c + a] + ((k >> a & 1) as f64 - 0.5) * m.cs[3 * c + a] - xs[3 * e + a]) * ns[3 * e + a]; } }
                        if d > far { far = d; }
                    }
                }
                if WALL_REACH * far > wyl[e] { wyl[e] = WALL_REACH * far; }
            }
            let base = wyl.clone();
            let bin = 4.0 * even * hm;
            let key = |i: i32, j: i32, k: i32| -> i32 { i.wrapping_mul(73856093) ^ j.wrapping_mul(19349663) ^ k.wrapping_mul(83492791) };
            let at = |e: usize, a: usize| -> i32 { (xs[3 * e + a] / bin).floor() as i32 };
            let mut map: std::collections::HashMap<i32, Vec<usize>> = std::collections::HashMap::new();
            for e in 0..ne {
                if faces[e] >= 0 { continue; }
                map.entry(key(at(e, 0), at(e, 1), at(e, 2))).or_default().push(e);
            }
            let mut at_ = vec![0usize; ne + 1];
            let mut own: Vec<usize> = Vec::new();
            for e in 0..ne {
                at_[e] = nbOf.len();
                if faces[e] >= 0 { continue; }
                let r = even * sz[e];
                let (bi, bj, bk) = (at(e, 0), at(e, 1), at(e, 2));
                own.clear();
                for i in bi - 1..=bi + 1 { for j in bj - 1..=bj + 1 { for k in bk - 1..=bk + 1 {
                    let Some(l) = map.get(&key(i, j, k)) else { continue };
                    for &o in l {
                        if sz[o] > 1.5 * sz[e] || sz[o] < sz[e] / 1.5 { continue; }
                        let (dx, dy, dz) = (xs[3 * o] - xs[3 * e], xs[3 * o + 1] - xs[3 * e + 1], xs[3 * o + 2] - xs[3 * e + 2]);
                        if dx * dx + dy * dy + dz * dz > r * r { continue; }
                        if ns[3 * o] * ns[3 * e] + ns[3 * o + 1] * ns[3 * e + 1] + ns[3 * o + 2] * ns[3 * e + 2] < EVEN_COS { continue; }
                        if !own.contains(&o) { own.push(o); }
                    }
                } } }
                own.sort();
                let mut mx = base[e];
                for &o in &own { nbOf.push(o); if base[o] > mx { mx = base[o]; } }
                wyl[e] = mx;
            }
            at_[ne] = nbOf.len();
            nbAt = Some(at_);
        }
        let mut pgc: Vec<usize> = Vec::new();
        if t.pgrad {
            pgc = cells.iter().map(|&c| c as usize).collect();
            for e in 0..ne {
                let mut c = cells[e] as usize;
                for _ in 0..PG_UP {
                    let mut best = PG_AWAY;
                    let mut to = usize::MAX;
                    for q in m.ptr[c] as usize..m.ptr[c + 1] as usize {
                        let x = m.adj[q] as usize;
                        let (dx, dy, dz) = (m.cx[3 * x] - m.cx[3 * c], m.cx[3 * x + 1] - m.cx[3 * c + 1], m.cx[3 * x + 2] - m.cx[3 * c + 2]);
                        let sc = -(dx * ns[3 * e] + dy * ns[3 * e + 1] + dz * ns[3 * e + 2]) / (dx * dx + dy * dy + dz * dz).sqrt();
                        if sc > best { best = sc; to = x; }
                    }
                    if to == usize::MAX { break; }
                    c = to;
                }
                pgc[e] = c;
            }
        }
        let (mut bandC, mut bandE) = (Vec::new(), Vec::new());
        if let Some(band) = t.band.filter(|&b| b != 0.0 && !b.is_nan()) {
            for c in 0..nc {
                let e = near[c];
                if e < 0 || faces[e as usize] >= 0 || first[c] >= 0 { continue; }
                let mut h = f64::INFINITY;
                for a in 0..3 { if m.two[a] { h = jmin(h, m.cs[3 * cells[e as usize] as usize + a]); } }
                if y[c] < band * h { bandC.push(c as i32); bandE.push(e); }
            }
        }
        let mut kFix = vec![f64::NAN; nb];
        let mut wFix = vec![f64::NAN; nb];
        for i in 0..nb {
            if kind[i] == 1 { kFix[i] = 0.0; } else if kind[i] == 2 { kFix[i] = kin; wFix[i] = omin; }
        }
        let nl = m.ptr[nc] as usize;
        Sst {
            k: vec![kin; nc], om: vec![omin; nc], mut_: vec![pb.rho * kin / omin; nc], time: None, y,
            utau: vec![0.0; ne], wcell: cells, wface: faces, wy, wn: ns, prim, kin, omin, alpha, kwall: t.kwall, kFix, wFix,
            gk: vec![0.0; 3 * nc], gw: vec![0.0; 3 * nc], S: vec![0.0; nc], F1: vec![0.0; nc], P: vec![0.0; nc], omW: vec![0.0; nc],
            aP: vec![0.0; nc], aN: vec![0.0; nl], b: vec![0.0; nc], E: vec![0.0; m.nf],
            linkS, linkM, linkKs, linkKm, bandC, bandE, wyl, nbAt, nbOf, pgc, pgrad: t.pgrad, cix: None,
        }
    }

    /// sst.ts `walls`.
    pub fn walls(&mut self, pb: &Problem, U: &[Vec<f64>; 3], ub: &[f64], muB: &mut [f64], muW: &mut [f64], gp: Option<&[f64]>) {
        let mu = pb.mu;
        let nu = mu / pb.rho;
        let m = &pb.mesh;
        self.omW.fill(0.0);
        let wn = &self.wn;
        for e in 0..self.wcell.len() {
            let c = self.wcell[e] as usize;
            let i = self.wface[e];
            let y = self.wy[e];
            let (mut u0, mut u1, mut u2) = (U[0][c], U[1][c], U[2][c]);
            if i >= 0 { let i = i as usize; u0 -= ub[3 * i]; u1 -= ub[3 * i + 1]; u2 -= ub[3 * i + 2]; }
            else if let Some(vw) = pb.wallVel.as_ref() { u0 -= vw[3 * c]; u1 -= vw[3 * c + 1]; u2 -= vw[3 * c + 2]; }
            let un = u0 * wn[3 * e] + u1 * wn[3 * e + 1] + u2 * wn[3 * e + 2];
            let ut = hypot3(u0 - un * wn[3 * e], u1 - un * wn[3 * e + 1], u2 - un * wn[3 * e + 2]);
            let yl = self.wyl[e];
            let mut yp = wall_y_plus(ut * yl / nu);
            let (f, mut fp) = reichardt(yp);
            let mut ut0 = yp * nu / yl;
            let mut muw = if yp > 1e-6 { mu * yp / f } else { mu };
            if yl != y { muw = muw * y / yl; }
            if let Some(gp) = gp {
                if yp > PG_YPLUS && ut > 1e-12 {
                    let (mut g0, mut g1, mut g2);
                    let span = self.nbAt.as_ref().map(|n| (n[e], n[e + 1])).filter(|s| s.1 > s.0);
                    if let Some((q0, q1)) = span {
                        g0 = 0.0; g1 = 0.0; g2 = 0.0;
                        for q in q0..q1 { let o = self.pgc[self.nbOf[q]]; g0 += gp[3 * o]; g1 += gp[3 * o + 1]; g2 += gp[3 * o + 2]; }
                        let n = (q1 - q0) as f64;
                        g0 /= n; g1 /= n; g2 /= n;
                    } else { let o = self.pgc[e]; g0 = gp[3 * o]; g1 = gp[3 * o + 1]; g2 = gp[3 * o + 2]; }
                    let b = (g0 * (u0 - un * wn[3 * e]) + g1 * (u1 - un * wn[3 * e + 1]) + g2 * (u2 - un * wn[3 * e + 2])) / (ut * pb.rho);
                    let mut uq = ut0;
                    for _ in 0..PG_STEPS {
                        let sq = jmin(PG_MAX, jmax(PG_MIN, 1.0 + b * yl / (uq * uq))).sqrt();
                        let fb = jmin(1.0, (uq * yl / nu - PG_YPLUS) / PG_FADE);
                        let ue = jmax(PG_FLOOR * ut, ut - uq / KAPPA * (2.0 * (sq - 1.0) - 2.0 * fd_log(0.5 * (sq + 1.0))) * jmax(0.0, fb));
                        uq = wall_y_plus(ue * yl / nu) * nu / yl;
                    }
                    ut0 = uq; muw = pb.rho * ut0 * ut0 * y / ut;
                }
            }
            if yl != y || gp.is_some() { yp = ut0 * y / nu; fp = reichardt(yp).1; }
            if self.kwall {
                let uk = (BSTAR.sqrt() * jmax(self.k[c], 0.0)).sqrt();
                let ys = uk * y / nu;
                if ys > KWALL_MIN { let mk = mu * ys / reichardt(ys).0; if mk < muw { muw = mk; } }
            }
            self.utau[e] = ut0;
            if i >= 0 { muB[i as usize] = muw; } else { muW[c] = muw * m.wallD[c] / y; }
            if self.prim[e] != 0 {
                self.omW[c] = hypot2(6.0 * nu / (B1 * y * y), ut0 / (BSTAR.sqrt() * KAPPA * y));
                let tw = pb.rho * ut0 * ut0;
                self.P[c] = tw * tw / mu * fp * (1.0 - fp);
                self.S[c] = ut0 * ut0 / nu * fp;
            }
        }
        for q in 0..self.bandC.len() {
            let c = self.bandC[q] as usize;
            let yc = self.y[c];
            self.omW[c] = hypot2(6.0 * nu / (B1 * yc * yc), self.utau[self.bandE[q] as usize] / (BSTAR.sqrt() * KAPPA * yc));
        }
    }
}
