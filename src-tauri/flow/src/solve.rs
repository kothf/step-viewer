//! src/flow/solve.ts `solveFlow` natively (laminar: SIMPLEC, Rhie-Chow, deferred correction, holds, fans and
//! grilles, porous bodies, turning frames, time steps). Every serial loop follows the TypeScript in the same order of
//! operations; the loops over cells and faces are the shared ops run by the team.

use crate::card;
use crate::amg::{colours, Multigrid, SparseSym};
use crate::io::Block;
use crate::ops::*;
use crate::team::Team;
use crate::energy::{Energy, FlowHeat, HeatBc, HeatResult};
use crate::sst::{Sst, TimeLevels, Turbulence};
use crate::{hypot3, jmax, jmin};

/// solve.ts `SLIVER`.
pub const SLIVER: f64 = 0.2;

pub struct Mesh {
    pub nc: usize, pub nf: usize, pub nb: usize, pub two: [bool; 3],
    pub cx: Vec<f64>, pub cs: Vec<f64>, pub level: Vec<u8>, pub vol: Vec<f64>, pub share: Vec<f64>,
    pub fo: Vec<i32>, pub fnb: Vec<i32>, pub fa: Vec<u8>, pub fA: Vec<f64>, pub fd: Vec<f64>, pub fw: Vec<f64>,
    pub fro: Vec<f64>, pub frn: Vec<f64>, pub fskew: Vec<u8>, pub skew: Vec<i32>, pub skewAt: Vec<i32>,
    pub bcell: Vec<i32>, pub bpatch: Vec<i32>, pub baxis: Vec<u8>, pub bsign: Vec<i8>, pub bA: Vec<f64>, pub bd: Vec<f64>, pub bx: Vec<f64>, pub bn: Vec<f64>, pub bopp: Vec<u8>,
    pub wallA: Vec<f64>, pub wallN: Vec<f64>, pub wallD: Vec<f64>, pub wallT: Vec<f64>, pub fluidC: Vec<f64>,
    pub wallP: Vec<i32>, pub wallR: Vec<f64>, pub wallH: Vec<f64>,
    pub ptr: Vec<i32>, pub adj: Vec<i32>, pub fso: Vec<i32>, pub fsn: Vec<i32>, pub agg: Vec<i32>, pub nagg: usize,
}

pub enum Jump { Fan { curve: Vec<[f64; 2]>, dir: f64 }, Vent { k: f64, rho: f64, a: f64 } }

/// run.ts `fanRise`.
pub fn fan_rise(curve: &[[f64; 2]], q: f64) -> f64 {
    let n = curve.len();
    if n == 0 { return 0.0; }
    if q <= curve[0][0] { return curve[0][1]; }
    let or1 = |d: f64| if d == 0.0 || d.is_nan() { 1.0 } else { d };
    for i in 1..n { if q <= curve[i][0] { let ([a, pa], [b, pb]) = (curve[i - 1], curve[i]); return pa + (pb - pa) * (q - a) / or1(b - a); } }
    if n < 2 { return curve[0][1]; }
    let ([a, pa], [b, pb]) = (curve[n - 2], curve[n - 1]);
    pb + (pb - pa) / or1(b - a) * (q - b)
}

impl Jump {
    pub fn at(&self, q: f64) -> f64 {
        match self {
            Jump::Fan { curve, dir } => -dir * fan_rise(curve, dir * q),
            Jump::Vent { k, rho, a } => k * 0.5 * rho * (q / a) * (q / a).abs(),
        }
    }
}

/// A patch: kind 0 empty, 1 wall, 2 inlet, 3 outlet; entry 0 none, 1 total, 2 even.
pub struct Bc { pub kind: u8, pub p: f64, pub jump: Option<Jump>, pub slope: Option<f64>, pub entry: u8 }

pub struct Frame { pub omega: [f64; 3], pub origin: [f64; 3] }

pub struct Problem {
    pub mesh: std::sync::Arc<Mesh>, pub rho: f64, pub mu: f64, pub bc: Vec<Bc>,
    /// Given velocity of each boundary face (3 per face; walls and inlets).
    pub ub: Vec<f64>,
    pub porous: Option<(Vec<f64>, Vec<f64>)>,
    pub frames: Option<(Vec<u8>, Vec<Frame>)>,
    pub wallVel: Option<Vec<f64>>,
    pub turbulence: Option<Turbulence>,
    pub heat: Option<FlowHeat>,
}

pub struct Start { pub u: Vec<f64>, pub v: Vec<f64>, pub w: Vec<f64>, pub p: Vec<f64>, pub flux: Option<Vec<f64>>, pub k: Option<Vec<f64>>, pub omega: Option<Vec<f64>>, pub mut_: Option<Vec<f64>> }
pub struct Transient { pub dt: f64, pub steps: usize, pub inner: usize, pub inner_drop: f64, /// Inlet factor per step and patch (steps × patches).
    pub scale: Option<Vec<f64>> }

pub struct Settings {
    pub alphaU: f64, pub iterations: usize, pub tol: f64, pub blend: f64, pub sweeps: usize, pub limit: bool,
    pub start: Option<Start>, pub pTol: f64, pub wallGradient: bool, pub freeWalls: Option<bool>, pub hold: f64, pub sliver: f64,
    pub nearSlivers: bool, pub porousPlain: bool, pub inertia: f64, pub probe: bool, pub transient: Option<Transient>,
    pub monitor: Option<crate::monitor::Monitor>,
    /// The page's graphics card switch ("on"); MC_FLOW_CARD wins.
    pub card: Option<String>,
}
impl Default for Settings {
    fn default() -> Self {
        Settings { alphaU: 0.9, iterations: 2000, tol: 1e-6, blend: 1.0, sweeps: 2, limit: true, start: None, pTol: 0.01, wallGradient: false, freeWalls: None,
            hold: 0.05, sliver: 0.0, nearSlivers: false, porousPlain: false, inertia: 0.0, probe: true, transient: None, monitor: None, card: None }
    }
}

#[derive(Clone, Copy, Debug, Default)]
pub struct Residuals { pub u: f64, pub v: f64, pub w: f64, pub mass: f64, /** Temperature (0 without heat). */ pub t: f64 }

pub struct FlowResult {
    pub u: Vec<f64>, pub v: Vec<f64>, pub w: Vec<f64>, pub p: Vec<f64>, pub flux: Vec<f64>, pub bflux: Vec<f64>,
    pub iterations: usize, pub converged: bool, pub history: Vec<Residuals>, pub muW: Vec<f64>, pub muB: Vec<f64>,
    pub k: Option<Vec<f64>>, pub omega: Option<Vec<f64>>, pub mut_: Option<Vec<f64>>, pub yPlus: Option<Vec<f64>>, pub heat: Option<HeatResult>,
    pub monitor: Option<crate::monitor::MonResult>,
    pub card: Option<CardNote>,
}

/// How the graphics card took part: its name, iterations it ran alone, the check's largest difference, or why not.
#[derive(Clone, Debug, Default)]
pub struct CardNote { pub name: Option<String>, pub iterations: usize, pub checked: Option<f64>, pub why: Option<String>, pub redone: bool }

/// What the caller hears: after each outer iteration (false = stop) and after each time step (false = stop).
pub trait Watch {
    fn iteration(&mut self, _it: usize, _r: &Residuals) -> bool { true }
    fn step(&mut self, _s: usize, _t: f64, _iterations: usize) -> bool { true }
}
pub struct Quiet;
impl Watch for Quiet {}

#[inline] fn a<T>(v: &[T]) -> Ip { if crate::card::on() { crate::card::note(v.as_ptr() as usize, std::mem::size_of_val(v), false, std::mem::size_of::<T>()); } if crate::gtrec::on() { crate::gtrec::note(v.as_ptr() as usize, std::mem::size_of_val(v), std::mem::size_of::<T>()); } v.as_ptr() as Ip }
#[inline] fn w<T>(v: &mut [T]) -> Ip { if crate::card::on() { crate::card::note(v.as_ptr() as usize, std::mem::size_of_val(v), true, std::mem::size_of::<T>()); } if crate::gtrec::on() { crate::gtrec::note(v.as_ptr() as usize, std::mem::size_of_val(v), std::mem::size_of::<T>()); } v.as_mut_ptr() as Ip }

/// The ops that run only natively (TypeScript loops of ops.ts with no twin in the WebAssembly kernel).
pub(crate) mod native {
    use crate::ops::Ip;
    use crate::jmax;
    #[inline(always)] unsafe fn f(ip: *const Ip, q: usize) -> *mut f64 { unsafe { *ip.add(q) as usize as *mut f64 } }
    #[inline(always)] unsafe fn i(ip: *const Ip, q: usize) -> *mut i32 { unsafe { *ip.add(q) as usize as *mut i32 } }
    #[inline(always)] unsafe fn b(ip: *const Ip, q: usize) -> *mut u8 { unsafe { *ip.add(q) as usize as *mut u8 } }

    /// The boundary and wall parts of `gradient_edges`, per cell (its boundary faces in their order, then its wall).
    pub unsafe extern "C" fn fgradbnd(ip: *const Ip, fp: *const f64, lo: usize, hi: usize) -> f64 {
        unsafe {
            let (cbp, cbf, baxis, bn, bA, bsign, bd, share) = (i(ip, 0), i(ip, 1), b(ip, 2), f(ip, 3), f(ip, 4), b(ip, 5) as *const i8, f(ip, 6), f(ip, 7));
            let (fixed, phi, wallA, wallN, den, acc) = (f(ip, 8), f(ip, 9), f(ip, 10), f(ip, 11), f(ip, 12), f(ip, 13));
            let hasFix = *ip.add(14) == 1;
            let hasWall = *ip.add(15) == 1;
            let wl = *fp;
            for c in lo..hi {
                for q in *cbp.add(c) as usize..*cbp.add(c + 1) as usize {
                    let bb = *cbf.add(q) as usize;
                    let ax = *baxis.add(bb) as usize;
                    let fx = if hasFix { *fixed.add(bb) } else { f64::NAN };
                    if ax == 3 {
                        if !fx.is_nan() { for k in 0..3 { *acc.add(3 * c + k) += *bn.add(3 * bb + k) * *bA.add(bb) * (fx - *phi.add(c)); } }
                    } else if !fx.is_nan() { *acc.add(3 * c + ax) += *bsign.add(bb) as f64 * *bA.add(bb) * (fx - *phi.add(c)); }
                    else if *share.add(c) == 1.0 { *den.add(3 * c + ax) -= *bA.add(bb) * *bd.add(bb); }
                }
                if hasWall {
                    let A = *wallA.add(c);
                    if A == 0.0 { continue; }
                    let d = A * (wl - *phi.add(c));
                    *acc.add(3 * c) += d * *wallN.add(3 * c); *acc.add(3 * c + 1) += d * *wallN.add(3 * c + 1); *acc.add(3 * c + 2) += d * *wallN.add(3 * c + 2);
                }
            }
        }
        0.0
    }

    /// The boundary-face and wall terms of the momentum rows, per cell (its boundary faces in their order, then its wall).
    pub unsafe extern "C" fn fmombnd(ip: *const Ip, fp: *const f64, lo: usize, hi: usize) -> f64 {
        unsafe {
            let (cbp, cbf, kind, bflux, bA, bn, baxis, bd, muB, ub, bopp) = (i(ip, 0), i(ip, 1), b(ip, 2), f(ip, 3), f(ip, 4), f(ip, 5), b(ip, 6), f(ip, 7), f(ip, 8), f(ip, 9), b(ip, 10));
            let bsign = b(ip, 11) as *const i8;
            let (wallA, wallP, atOpening, muW, wallD, wallH, wallR, vw) = (f(ip, 12), i(ip, 13), b(ip, 14), f(ip, 15), f(ip, 16), f(ip, 17), f(ip, 18), f(ip, 19));
            let U = [f(ip, 20), f(ip, 21), f(ip, 22)];
            let G = [f(ip, 23), f(ip, 24), f(ip, 25)];
            let aP = f(ip, 26);
            let B = [f(ip, 27), f(ip, 28), f(ip, 29)];
            let probe = *ip.add(30) == 1;
            let hasVw = *ip.add(31) == 1;
            let (rho, mu) = (*fp, *fp.add(1));
            for c in lo..hi {
                for q0 in *cbp.add(c) as usize..*cbp.add(c + 1) as usize {
                    let i = *cbf.add(q0) as usize;
                    let k = *kind.add(i);
                    let F = *bflux.add(i);
                    if k == 0 { continue; }
                    if k == 3 {
                        if F > 0.0 { *aP.add(c) += F; }
                        else if F < 0.0 { let v = F / (rho * *bA.add(i)); for q in 0..3 { *B[q].add(c) -= F * v * *bn.add(3 * i + q); } }
                        continue;
                    }
                    let ax = *baxis.add(i) as usize;
                    let h = 2.0 * *bd.add(i);
                    let D = *muB.add(i) * *bA.add(i) / *bd.add(i);
                    *aP.add(c) += D;
                    for q in 0..3 {
                        let v = *ub.add(3 * i + q);
                        *B[q].add(c) += D * v;
                        if *bopp.add(i) != 0 && *muB.add(i) <= 1.02 * mu { *B[q].add(c) += mu * *bA.add(i) * 2.0 * (2.0 * (v - *U[q].add(c)) - h * *bsign.add(i) as f64 * *G[q].add(3 * c + ax)) / (3.0 * h); }
                        if F < 0.0 { *B[q].add(c) -= F * v; }
                    }
                    if F > 0.0 { *aP.add(c) += F; }
                }
                if *wallA.add(c) == 0.0 { continue; }
                let pcell = if probe && *atOpening.add(c) == 0 { *wallP.add(c) } else { -1 };
                if pcell < 0 {
                    let D = *muW.add(c) * *wallA.add(c) / *wallD.add(c);
                    *aP.add(c) += D;
                    if hasVw { for q in 0..3 { *B[q].add(c) += D * *vw.add(3 * c + q); } }
                    continue;
                }
                let pc = pcell as usize;
                let D = *muW.add(c) * *wallA.add(c) / *wallH.add(c);
                *aP.add(c) += D;
                for q in 0..3 {
                    let g = G[q];
                    let v = *U[q].add(pc) + *g.add(3 * pc) * *wallR.add(3 * c) + *g.add(3 * pc + 1) * *wallR.add(3 * c + 1) + *g.add(3 * pc + 2) * *wallR.add(3 * c + 2);
                    let extra = if hasVw { D * *vw.add(3 * c + q) } else { 0.0 };
                    *B[q].add(c) += D * *U[q].add(c) - D * v + extra;
                }
            }
        }
        0.0
    }

    /// The mass flux through pressure boundary faces (kind 3), per boundary face.
    pub unsafe extern "C" fn fbflux(ip: *const Ip, fp: *const f64, lo: usize, hi: usize) -> f64 {
        unsafe {
            let (kind, bcell, bA, bn, bd, pFix, Dp, p, gp, bflux) = (b(ip, 0), i(ip, 1), f(ip, 2), f(ip, 3), f(ip, 4), f(ip, 5), f(ip, 6), f(ip, 7), f(ip, 8), f(ip, 12));
            let U = [f(ip, 9), f(ip, 10), f(ip, 11)];
            let rho = *fp;
            for i in lo..hi {
                if *kind.add(i) != 3 { continue; }
                let c = *bcell.add(i) as usize;
                let (n0, n1, n2) = (*bn.add(3 * i), *bn.add(3 * i + 1), *bn.add(3 * i + 2));
                *bflux.add(i) = rho * *bA.add(i) * (n0 * *U[0].add(c) + n1 * *U[1].add(c) + n2 * *U[2].add(c) - *Dp.add(c) * ((*pFix.add(i) - *p.add(c)) / *bd.add(i) - (n0 * *gp.add(3 * c) + n1 * *gp.add(3 * c + 1) + n2 * *gp.add(3 * c + 2))));
            }
        }
        0.0
    }

    /// Boundary faces into the pressure rows, per cell (its boundary faces in their order).
    pub unsafe extern "C" fn fpbnd(ip: *const Ip, fp: *const f64, lo: usize, hi: usize) -> f64 {
        unsafe {
            let (cbp, cbf, kind, bflux, bA, bd, Dp, pB, pD) = (i(ip, 0), i(ip, 1), b(ip, 2), f(ip, 3), f(ip, 4), f(ip, 5), f(ip, 6), f(ip, 7), f(ip, 8));
            let rho = *fp;
            for c in lo..hi {
                for q0 in *cbp.add(c) as usize..*cbp.add(c + 1) as usize {
                    let i = *cbf.add(q0) as usize;
                    *pB.add(c) -= *bflux.add(i);
                    if *kind.add(i) == 3 { *pD.add(c) += rho * *bA.add(i) * *Dp.add(c) / *bd.add(i); }
                }
            }
        }
        0.0
    }

    /// The pressure correction's flux through pressure boundary faces, per boundary face.
    pub unsafe extern "C" fn fbflux2(ip: *const Ip, fp: *const f64, lo: usize, hi: usize) -> f64 {
        unsafe {
            let (kind, bcell, bA, bd, Dp, pc, bflux) = (b(ip, 0), i(ip, 1), f(ip, 2), f(ip, 3), f(ip, 4), f(ip, 5), f(ip, 6));
            let rho = *fp;
            for i in lo..hi {
                if *kind.add(i) != 3 { continue; }
                let c = *bcell.add(i) as usize;
                *bflux.add(i) += rho * *bA.add(i) * *Dp.add(c) / *bd.add(i) * *pc.add(c);
            }
        }
        0.0
    }

    /// Boundary faces into the k or ω rows, per cell (its boundary faces in their order).
    pub unsafe extern "C" fn fsstbnd(ip: *const Ip, fp: *const f64, lo: usize, hi: usize) -> f64 {
        unsafe {
            let (cbp, cbf, kind, bflux, bA, bd, F1, mut_, aP, bb) = (i(ip, 0), i(ip, 1), b(ip, 2), f(ip, 3), f(ip, 4), f(ip, 5), f(ip, 6), f(ip, 7), f(ip, 8), f(ip, 9));
            let eq = *ip.add(10);
            let (mu, s1, s2, inlet) = (*fp, *fp.add(1), *fp.add(2), *fp.add(3));
            for c in lo..hi {
                for q0 in *cbp.add(c) as usize..*cbp.add(c + 1) as usize {
                    let i = *cbf.add(q0) as usize;
                    let kd = *kind.add(i);
                    let F = *bflux.add(i);
                    if kd == 3 { *aP.add(c) += jmax(F, 0.0); *bb.add(c) += jmax(-F, 0.0) * inlet; }
                    else if kd == 2 {
                        let D = (mu + (*F1.add(c) * s1 + (1.0 - *F1.add(c)) * s2) * *mut_.add(c)) * *bA.add(i) / *bd.add(i);
                        *aP.add(c) += D + jmax(F, 0.0); *bb.add(c) += (D + jmax(-F, 0.0)) * inlet;
                    } else if kd == 1 && eq == 0 { *aP.add(c) += mu * *bA.add(i) / *bd.add(i); }
                }
            }
        }
        0.0
    }

    /// The viscosity at inlet faces, per boundary face.
    pub unsafe extern "C" fn fsstmub(ip: *const Ip, fp: *const f64, lo: usize, hi: usize) -> f64 {
        unsafe {
            let (kind, bcell, mut_, muB) = (b(ip, 0), i(ip, 1), f(ip, 2), f(ip, 3));
            let mu = *fp;
            for i in lo..hi { if *kind.add(i) == 2 { *muB.add(i) = mu + *mut_.add(*bcell.add(i) as usize); } }
        }
        0.0
    }

    /// The hold on small cells, per held cell.
    pub unsafe extern "C" fn fmomsmall(ip: *const Ip, _fp: *const f64, lo: usize, hi: usize) -> f64 {
        unsafe {
            let (sc, sT, aP) = (i(ip, 0), f(ip, 1), f(ip, 2));
            let U = [f(ip, 3), f(ip, 4), f(ip, 5)];
            let B = [f(ip, 6), f(ip, 7), f(ip, 8)];
            for j in lo..hi {
                let (c, T) = (*sc.add(j) as usize, *sT.add(j));
                *aP.add(c) += T;
                for q in 0..3 { *B[q].add(c) += T * *U[q].add(c); }
            }
        }
        0.0
    }

    /// The links of sliver cells to their neighbours, all in one item (each reads what the ones before wrote).
    pub unsafe extern "C" fn fmomlink(ip: *const Ip, _fp: *const f64, lo: usize, hi: usize) -> f64 {
        unsafe {
            let (lS, lM, lKs, lKm, aP, aN) = (i(ip, 0), i(ip, 1), i(ip, 2), i(ip, 3), f(ip, 4), f(ip, 5));
            let n = *ip.add(6) as usize;
            if lo == 0 && hi > 0 {
                for j in 0..n {
                    let (c, x) = (*lS.add(j) as usize, *lM.add(j) as usize);
                    let G = 10.0 * *aP.add(c);
                    *aP.add(c) += G; *aN.add(*lKs.add(j) as usize) += G; *aP.add(x) += G; *aN.add(*lKm.add(j) as usize) += G;
                }
            }
        }
        0.0
    }

    /// One level of `gradient_skew`, per small cell (its skew faces in their order), then its gradient.
    pub unsafe extern "C" fn fgradskew(ip: *const Ip, _fp: *const f64, lo: usize, hi: usize) -> f64 {
        unsafe {
            let (skc, skp, skf, fo, fnb, fa, fA, fw, fro, frn, level) = (i(ip, 0), i(ip, 1), i(ip, 2), i(ip, 3), i(ip, 4), b(ip, 5), f(ip, 6), f(ip, 7), f(ip, 8), f(ip, 9), b(ip, 10));
            let (den, acc, out, vol) = (f(ip, 11), f(ip, 12), f(ip, 13), f(ip, 14));
            let off = *ip.add(15) as usize;
            for j in lo + off..hi + off {
                let c = *skc.add(j) as usize;
                for q in *skp.add(j) as usize..*skp.add(j + 1) as usize {
                    let ff = *skf.add(q) as usize;
                    let (o, n, ax) = (*fo.add(ff) as usize, *fnb.add(ff) as usize, *fa.add(ff) as usize);
                    let small = *level.add(o) > *level.add(n);
                    let big = if small { n } else { o };
                    let r = if small { frn } else { fro };
                    let W = if small { 1.0 - *fw.add(ff) } else { *fw.add(ff) };
                    let mut d = 0.0;
                    for k in 0..3 { if k != ax { d += *out.add(3 * big + k) * *r.add(3 * ff + k); } }
                    if small { *acc.add(3 * o + ax) += *fA.add(ff) * W * d; } else { *acc.add(3 * n + ax) -= *fA.add(ff) * W * d; }
                }
                for ax in 0..3 { *out.add(3 * c + ax) = if *den.add(3 * c + ax) > 1e-9 * *vol.add(c) { *acc.add(3 * c + ax) / *den.add(3 * c + ax) } else { 0.0 }; }
            }
        }
        0.0
    }

    /// ops.ts TIME_TERM (`ftime`).
    pub unsafe extern "C" fn ftime(ip: *const Ip, fp: *const f64, lo: usize, hi: usize) -> f64 {
        unsafe {
            let (vol, aP) = (f(ip, 0), f(ip, 1));
            let first = *ip.add(11) == 1;
            let k = *fp;
            let bb = [f(ip, 2), f(ip, 3), f(ip, 4)];
            let n = [f(ip, 5), f(ip, 6), f(ip, 7)];
            let m = [f(ip, 8), f(ip, 9), f(ip, 10)];
            for c in lo..hi {
                let a = k * *vol.add(c);
                if first { *aP.add(c) += a; for q in 0..3 { *bb[q].add(c) += a * *n[q].add(c); } }
                else { *aP.add(c) += 1.5 * a; for q in 0..3 { *bb[q].add(c) += a * (2.0 * *n[q].add(c) - 0.5 * *m[q].add(c)); } }
            }
        }
        0.0
    }

    /// ops.ts TIME_FLUX (`ftimeflux`).
    pub unsafe extern "C" fn ftimeflux(ip: *const Ip, fp: *const f64, lo: usize, hi: usize) -> f64 {
        unsafe {
            let (fo, fnb, fa, fA, fw, Dp, flux, Fn, Fm) = (i(ip, 0), i(ip, 1), b(ip, 2), f(ip, 3), f(ip, 4), f(ip, 5), f(ip, 6), f(ip, 7), f(ip, 8));
            let un = [f(ip, 9), f(ip, 10), f(ip, 11)];
            let um = [f(ip, 12), f(ip, 13), f(ip, 14)];
            let first = *ip.add(15) == 1;
            let rho = *fp;
            let k = *fp.add(1) * if first { 1.0 } else { 1.5 };
            for ff in lo..hi {
                let o = *fo.add(ff) as usize;
                let n = *fnb.add(ff) as usize;
                let ww = *fw.add(ff);
                let a = *fa.add(ff) as usize;
                let fr = ww * k * *Dp.add(o) + (1.0 - ww) * k * *Dp.add(n);
                let uo = if first { *un[a].add(o) } else { (2.0 * *un[a].add(o) - 0.5 * *um[a].add(o)) / 1.5 };
                let unn = if first { *un[a].add(n) } else { (2.0 * *un[a].add(n) - 0.5 * *um[a].add(n)) / 1.5 };
                let F = if first { *Fn.add(ff) } else { (2.0 * *Fn.add(ff) - 0.5 * *Fm.add(ff)) / 1.5 };
                *flux.add(ff) += fr * (F - rho * *fA.add(ff) * (ww * uo + (1.0 - ww) * unn));
            }
        }
        0.0
    }

    /// ops.ts RC_FACE_POROUS (`frcfacepor`).
    pub unsafe extern "C" fn frcfacepor(ip: *const Ip, fp: *const f64, lo: usize, hi: usize) -> f64 {
        unsafe {
            let (fo, fnb, fa, fA, fd, fw, fro, frn, fskew) = (i(ip, 0), i(ip, 1), b(ip, 2), f(ip, 3), f(ip, 4), f(ip, 5), f(ip, 6), f(ip, 7), b(ip, 8));
            let (fso, fsn, Dp, p, gp, flux, pK, val, pf) = (i(ip, 9), i(ip, 10), f(ip, 11), f(ip, 12), f(ip, 13), f(ip, 20), f(ip, 21), f(ip, 22), b(ip, 23));
            let rho = *fp;
            for ff in lo..hi {
                let o = *fo.add(ff) as usize;
                let n = *fnb.add(ff) as usize;
                let a = *fa.add(ff) as usize;
                let ww = *fw.add(ff);
                let u = f(ip, 14 + a);
                let por = *pf.add(ff) == 2;
                let Df = if por { 1.0 / (ww / *Dp.add(o) + (1.0 - ww) / *Dp.add(n)) } else { ww * *Dp.add(o) + (1.0 - ww) * *Dp.add(n) };
                let mut dp = *p.add(n) - *p.add(o);
                let mut um = if por { Df * (ww * (*u.add(o) / *Dp.add(o) + *gp.add(3 * o + a)) + (1.0 - ww) * (*u.add(n) / *Dp.add(n) + *gp.add(3 * n + a))) }
                    else { ww * (*u.add(o) + *Dp.add(o) * *gp.add(3 * o + a)) + (1.0 - ww) * (*u.add(n) + *Dp.add(n) * *gp.add(3 * n + a)) };
                if *fskew.add(ff) != 0 {
                    let g = f(ip, 17 + a);
                    let (rn, ro) = (frn.add(3 * ff), fro.add(3 * ff));
                    let pn = *gp.add(3 * n) * *rn + *gp.add(3 * n + 1) * *rn.add(1) + *gp.add(3 * n + 2) * *rn.add(2) - *gp.add(3 * n + a) * *rn.add(a);
                    let po = *gp.add(3 * o) * *ro + *gp.add(3 * o + 1) * *ro.add(1) + *gp.add(3 * o + 2) * *ro.add(2) - *gp.add(3 * o + a) * *ro.add(a);
                    dp += pn - po;
                    let unn = *g.add(3 * n) * *rn + *g.add(3 * n + 1) * *rn.add(1) + *g.add(3 * n + 2) * *rn.add(2) - *g.add(3 * n + a) * *rn.add(a);
                    let uo = *g.add(3 * o) * *ro + *g.add(3 * o + 1) * *ro.add(1) + *g.add(3 * o + 2) * *ro.add(2) - *g.add(3 * o + a) * *ro.add(a);
                    um += ww * uo + (1.0 - ww) * unn;
                }
                *flux.add(ff) = rho * *fA.add(ff) * (um - Df * dp / *fd.add(ff));
                let k = rho * *fA.add(ff) * Df / *fd.add(ff);
                *pK.add(ff) = k;
                *val.add(*fso.add(ff) as usize) = -k;
                *val.add(*fsn.add(ff) as usize) = -k;
            }
        }
        0.0
    }
}

/// solve.ts `gradientEdges`.
fn gradient_edges(m: &Mesh, phi: &[f64], fixed: Option<&[f64]>, wall: Option<f64>, den: &mut [f64], acc: &mut [f64]) {
    for b in 0..m.nb {
        let c = m.bcell[b] as usize;
        let ax = m.baxis[b] as usize;
        let fx = fixed.map_or(f64::NAN, |f| f[b]);
        if ax == 3 {
            if !fx.is_nan() { for q in 0..3 { acc[3 * c + q] += m.bn[3 * b + q] * m.bA[b] * (fx - phi[c]); } }
        } else if !fx.is_nan() { acc[3 * c + ax] += m.bsign[b] as f64 * m.bA[b] * (fx - phi[c]); }
        else if m.share[c] == 1.0 { den[3 * c + ax] -= m.bA[b] * m.bd[b]; }
    }
    if let Some(wl) = wall {
        for c in 0..m.nc {
            let A = m.wallA[c];
            if A == 0.0 { continue; }
            let d = A * (wl - phi[c]);
            acc[3 * c] += d * m.wallN[3 * c]; acc[3 * c + 1] += d * m.wallN[3 * c + 1]; acc[3 * c + 2] += d * m.wallN[3 * c + 2];
        }
    }
}

#[inline]
fn grad_set(m: &Mesh, den: &[f64], acc: &[f64], out: &mut [f64], c: usize) {
    for ax in 0..3 { out[3 * c + ax] = if den[3 * c + ax] > 1e-9 * m.vol[c] { acc[3 * c + ax] / den[3 * c + ax] } else { 0.0 }; }
}

/// solve.ts `gradientSkew`.
fn gradient_skew(m: &Mesh, den: &[f64], acc: &mut [f64], out: &mut [f64]) {
    for l in 0..m.skewAt.len().saturating_sub(1) {
        for i in m.skewAt[l] as usize..m.skewAt[l + 1] as usize {
            let f = m.skew[i] as usize;
            let (o, n, ax) = (m.fo[f] as usize, m.fnb[f] as usize, m.fa[f] as usize);
            let small = m.level[o] > m.level[n];
            let big = if small { n } else { o };
            let r = if small { &m.frn } else { &m.fro };
            let W = if small { 1.0 - m.fw[f] } else { m.fw[f] };
            let mut d = 0.0;
            for q in 0..3 { if q != ax { d += out[3 * big + q] * r[3 * f + q]; } }
            if small { acc[3 * o + ax] += m.fA[f] * W * d; } else { acc[3 * n + ax] -= m.fA[f] * W * d; }
        }
        for i in m.skewAt[l] as usize..m.skewAt[l + 1] as usize {
            let f = m.skew[i] as usize;
            let c = if m.level[m.fo[f] as usize] > m.level[m.fnb[f] as usize] { m.fo[f] } else { m.fnb[f] } as usize;
            grad_set(m, den, acc, out, c);
        }
    }
}

/// What plots.ts `fieldOf` works out from a solution, for a grid the page holds without its faces (kept in the shell):
/// the gradients of u, v, w (wall value 0) and p, each cell's lowest and highest value among itself and its
/// neighbours (8 per cell: u, v, w, p; velocities reach 0 at a wall in the cell) and, with heat, T's gradient.
pub struct PlotFields { pub g: [Vec<f64>; 4], pub lim: Vec<f64>, pub gt: Option<Vec<f64>> }

pub fn plot_fields(m: &Mesh, r: &FlowResult) -> PlotFields {
    let nc = m.nc;
    let grad = |phi: &[f64], wall: Option<f64>| { let mut o = vec![0.0; 3 * nc]; gradient(m, phi, None, wall, &mut o); o };
    let g = [grad(&r.u, Some(0.0)), grad(&r.v, Some(0.0)), grad(&r.w, Some(0.0)), grad(&r.p, None)];
    let mut lim = vec![0.0; 8 * nc];
    let f = [&r.u, &r.v, &r.w, &r.p];
    for c in 0..nc {
        for k in 0..4 {
            let mut a = f[k][c];
            let mut b = a;
            for q in m.ptr[c] as usize..m.ptr[c + 1] as usize { let v = f[k][m.adj[q] as usize]; if v < a { a = v; } if v > b { b = v; } }
            if k < 3 && m.wallA[c] > 0.0 { if a > 0.0 { a = 0.0; } if b < 0.0 { b = 0.0; } }
            lim[8 * c + 2 * k] = a;
            lim[8 * c + 2 * k + 1] = b;
        }
    }
    let gt = r.heat.as_ref().map(|h| grad(&h.T, None));
    PlotFields { g, lim, gt }
}

/// solve.ts `gradient` (serial, the geometric weights).
pub fn gradient(m: &Mesh, phi: &[f64], fixed: Option<&[f64]>, wall: Option<f64>, out: &mut [f64]) {
    let nc = m.nc;
    let mut den = vec![0.0; 3 * nc];
    let mut acc = vec![0.0; 3 * nc];
    for c in 0..nc { den[3 * c] = m.vol[c]; den[3 * c + 1] = m.vol[c]; den[3 * c + 2] = m.vol[c]; }
    for f in 0..m.nf {
        let (o, n, ax) = (m.fo[f] as usize, m.fnb[f] as usize, m.fa[f] as usize);
        let v = m.fw[f] * phi[o] + (1.0 - m.fw[f]) * phi[n];
        acc[3 * o + ax] += m.fA[f] * (v - phi[o]);
        acc[3 * n + ax] -= m.fA[f] * (v - phi[n]);
    }
    gradient_edges(m, phi, fixed, wall, &mut den, &mut acc);
    for c in 0..nc { grad_set(m, &den, &acc, out, c); }
    gradient_skew(m, &den, &mut acc, out);
}

/// The solver's state between iterations (solve.ts keeps it in `solveFlow`'s closure).
struct S<'a> {
    m: &'a Mesh, pb: &'a Problem, set: &'a Settings, team: Team,
    cfp: Vec<i32>, cff: Vec<i32>,
    cbp: Vec<i32>, cbf: Vec<i32>, skc: Vec<i32>, skp: Vec<i32>, skf: Vec<i32>, skAt: Vec<usize>,
    U: [Vec<f64>; 3], p: Vec<f64>, flux: Vec<f64>, bflux: Vec<f64>, muF: Vec<f64>, pK: Vec<f64>,
    aN: Vec<f64>, aP: Vec<f64>, Dp: Vec<f64>, b: [Vec<f64>; 3], E: [Vec<f64>; 3],
    gp: Vec<f64>, gu: [Vec<f64>; 3], den: Vec<f64>, acc: Vec<f64>, pD: Vec<f64>, pB: Vec<f64>, pc: Vec<f64>,
    muB: Vec<f64>, muW: Vec<f64>,
    kind: Vec<u8>, ub: Vec<f64>, pFix: Vec<f64>, pZero: Vec<f64>, uFix: [Vec<f64>; 3], uFree: [Vec<f64>; 3],
    open: bool, jumps: Vec<usize>, jumpA: Vec<f64>, jumpJ: Vec<f64>, jumpS: Vec<f64>, entries: bool,
    cflux: Option<Vec<f64>>, ffz: Option<Vec<f64>>, corr: Option<Vec<f64>>, ffw: Option<Vec<f64>>, zone: Vec<usize>,
    paVal: Vec<f64>, ord: Vec<i32>, cp: Vec<usize>, blocks: bool, mg: Option<Multigrid>,
    probe: bool, atOpening: Vec<u8>,
    porous: Option<Vec<usize>>, pw: Vec<f64>, iface: Vec<usize>, gpPrev: Vec<f64>, gain: Vec<f64>, pFace: Vec<u8>, gpl: Vec<f64>,
    smallCells: Vec<usize>, smallCi: Vec<i32>, smallT: Vec<f64>, fdV: Vec<f64>, freeWalls: bool,
    Un: [Vec<f64>; 3], Um: [Vec<f64>; 3], Fn: Vec<f64>, Fm: Vec<f64>, tr: Option<(f64, bool)>,
    it: usize, refMom: f64, refMass: f64, jumpStep: f64,
    sst: Option<Sst>, energy: Option<Energy>,
    prof: Option<(std::time::Instant, Vec<(&'static str, f64)>)>, cur: &'static str, cgSteps: Vec<usize>,
    #[cfg(feature = "gpu")] card: Option<Card>,
}

/// MC_FLOW_GPU: the pressure solve on a graphics card (f32); the plan is made once and refilled each iteration.
#[cfg(feature = "gpu")]
struct Card { gpu: crate::gpu::Gpu, plan: Option<(crate::gpuplan::Plan, crate::gpu::Loaded)>, batch: usize }

#[cfg(feature = "gpu")]
fn card() -> Option<Card> {
    std::env::var_os("MC_FLOW_GPU")?;
    match crate::gpu::Gpu::new(std::env::var_os("MC_ALLOW_CPU").is_some()) {
        Ok(gpu) => {
            eprintln!("pressure on {} (cpu adapter {})", gpu.name, gpu.cpu);
            let batch = std::env::var("MC_FLOW_GPU_BATCH").ok().and_then(|v| v.parse().ok()).unwrap_or(4);
            Some(Card { gpu, plan: None, batch })
        }
        Err(e) => { eprintln!("no card: {e}"); None }
    }
}

impl<'a> S<'a> {
    /// MC_FLOW_PROF: the time since the last mark goes to `name`.
    fn st(&mut self, next: &'static str) {
        let name = std::mem::replace(&mut self.cur, next);
        if let Some((t, v)) = self.prof.as_mut() {
            let e = t.elapsed().as_secs_f64();
            *t = std::time::Instant::now();
            match v.iter_mut().find(|x| x.0 == name) { Some(x) => x.1 += e, None => v.push((name, e)) }
        }
    }
    /// The team's `gradient`: the faces' part and the division on the threads, the edges and size steps serial.
    fn grad(&mut self, phi: Ip, _phis: &[f64], fixed: Option<&[f64]>, wall: Option<f64>, out: &mut [f64], wts: Ip) {
        let m = self.m;
        let nc = m.nc;
        let back = self.cur;
        self.st("grad ops");
        self.team.run(fgradcell, nc, &[a(&self.cfp), a(&self.cff), a(&m.fo), a(&m.fnb), a(&m.fa), a(&m.fA), wts, phi, a(&m.vol), w(&mut self.den), w(&mut self.acc)], &[], &[]);
        let hf = fixed.is_some() as isize;
        let fx = fixed.map_or(phi, |f| a(f));
        self.team.run(native::fgradbnd, nc, &[a(&self.cbp), a(&self.cbf), a(&m.baxis), a(&m.bn), a(&m.bA), a(&m.bsign), a(&m.bd), a(&m.share), fx, phi, a(&m.wallA), a(&m.wallN), w(&mut self.den), w(&mut self.acc)], &[hf, wall.is_some() as isize], &[wall.unwrap_or(0.0)]);
        self.team.run(fgradset, nc, &[a(&self.den), a(&self.acc), a(&m.vol), w(out)], &[], &[]);
        for l in 0..self.skAt.len() - 1 {
            let (s0, s1) = (self.skAt[l], self.skAt[l + 1]);
            self.team.run(native::fgradskew, s1 - s0, &[a(&self.skc), a(&self.skp), a(&self.skf), a(&m.fo), a(&m.fnb), a(&m.fa), a(&m.fA), a(&m.fw), a(&m.fro), a(&m.frn), a(&m.level), a(&self.den), w(&mut self.acc), w(out), a(&m.vol)], &[s0 as isize], &[]);
        }
        self.st(back);
    }

    fn solve_p(&mut self, singular: bool, tol: f64, max_it: usize) -> usize {
        let m = self.m;
        if card::on() {
            card::rd("p", &self.paVal); card::rd("p", &self.pD); card::wr("p", &self.pB); card::wr("p", &self.pc);
            card::pause();
            let it = self.solve_p0(singular, tol, max_it);
            card::resume();
            return it;
        }
        self.solve_p0(singular, tol, max_it)
    }

    fn solve_p0(&mut self, singular: bool, tol: f64, max_it: usize) -> usize {
        let m = self.m;
        if let Some(mg) = self.mg.as_mut() { mg.refresh(&mut self.team, &self.paVal, &self.pD); }
        else {
            let A = SparseSym { n: m.nc, ptr: m.ptr.clone(), col: m.adj.clone(), val: self.paVal.clone(), diag: self.pD.clone() };
            self.mg = Some(Multigrid::new(&A, if self.blocks { Some((&m.agg[..], m.nagg)) } else { None }));
        }
        #[cfg(feature = "gpu")]
        if let Some(mut c) = self.card.take() {
            use crate::gpuplan::{Plan, Smooth};
            let back = self.cur;
            let it = {
                let mg = self.mg.as_ref().unwrap();
                let keep = match c.plan.as_mut() {
                    Some((p, l)) if p.singular == singular => {
                        if p.refill(mg, tol) { let r = p.value_ranges(mg); c.gpu.reload(p, l, &r); true } else { false }
                    }
                    _ => false,
                };
                if !keep {
                    let p = Plan::new(mg, singular, tol, Smooth::default());
                    let l = c.gpu.load(&p);
                    c.plan = Some((p, l));
                }
                let (p, l) = c.plan.as_ref().unwrap();
                let (sb, bn) = p.scale_b(&self.pB, &self.pD);
                let (it, mut x) = c.gpu.solve(p, l, &sb, max_it, c.batch);
                p.unscale_x(&mut x, bn);
                self.pc.copy_from_slice(&x);
                it
            };
            self.card = Some(c);
            if self.prof.is_some() { self.st("p card"); self.cur = back; }
            return it;
        }
        self.mg.as_mut().unwrap().mgcg(&mut self.team, &mut self.pB, &mut self.pc, singular, tol, max_it)
    }

    fn relative(&mut self) {
        if let (Some(ffz), Some(cf)) = (self.ffz.as_ref(), self.cflux.as_mut()) { for f in 0..self.m.nf { cf[f] = self.flux[f] - ffz[f]; } }
    }
    fn cflux_at(&mut self) -> Ip { match self.cflux.as_mut() { Some(c) => w(c), None => w(&mut self.flux) } }

    /// The velocity gradients: walls' velocity along them kept (`free`) or fixed.
    fn vel_grads(&mut self, free: bool) {
        let fwv = a(&self.m.fw);
        let wallU = if self.set.wallGradient { Some(0.0) } else { None };
        for q in 0..3 {
            let u = std::mem::take(&mut self.U[q]);
            let mut g = std::mem::take(&mut self.gu[q]);
            let fix = if free { std::mem::take(&mut self.uFree[q]) } else { std::mem::take(&mut self.uFix[q]) };
            self.grad(a(&u), &u, Some(&fix), wallU, &mut g, fwv);
            if free { self.uFree[q] = fix; } else { self.uFix[q] = fix; }
            self.U[q] = u; self.gu[q] = g;
        }
    }

    /// sst.ts `Sst.step`: one iteration of k and ω; updates the viscosities at faces and walls.
    fn sst_step(&mut self) {
        let mut t = self.sst.take().unwrap();
        let m = self.m;
        let pb = self.pb;
        let (nc, nf, nb) = (m.nc, m.nf, m.nb);
        let (rho, mu) = (pb.rho, pb.mu);
        let nu = mu / rho;
        let ncl = self.cp.len() - 1;
        let fwv = a(&m.fw);
        self.team.run(fsststrain, nc, &[a(&self.gu[0]), a(&self.gu[1]), a(&self.gu[2]), w(&mut t.S), w(&mut t.P)], &[], &[]);
        let mut gpl = if t.pgrad {
            // the pressure's gradient after the correction, for the wall law (solve.ts `gpl`)
            let p = std::mem::take(&mut self.p);
            let pFix = std::mem::take(&mut self.pFix);
            let mut g = std::mem::take(&mut self.gpl);
            if g.len() != 3 * nc { g = vec![0.0; 3 * nc]; }
            let pw = a(&self.pw);
            self.grad(a(&p), &p, Some(&pFix), None, &mut g, pw);
            self.p = p; self.pFix = pFix;
            Some(g)
        } else { None };
        let on = card::on();
        if on {
            if t.cix.is_none() { t.cix = Some(Box::new(crate::sst::WallIdx::of(&t))); }
            let ix = t.cix.take().unwrap();
            for v in &mut self.U { card::rd_some("walls", v, &ix.cells); }
            if t.kwall { card::rd_some("walls", &mut t.k, &ix.cells); }
            if let Some(g) = gpl.as_deref_mut() { card::rd_some("walls", g, &ix.grad); }
            for v in [&t.y, &t.utau] { card::rd("walls", v); }
            for v in [&t.P, &t.S, &t.omW, &self.muB, &self.muW] { card::wr_some("walls", v); }
            card::wr("walls", &t.utau);
            t.cix = Some(ix);
        }
        t.walls(pb, &self.U, &self.ub, &mut self.muB, &mut self.muW, gpl.as_deref());
        if on {
            let ix = t.cix.take().unwrap();
            card::put_some("walls", &t.P, &ix.prim);
            card::put_some("walls", &t.S, &ix.prim);
            card::put_some("walls", &t.omW, &ix.omw);
            card::put_some("walls", &self.muB, &ix.faces);
            card::put_some("walls", &self.muW, &ix.inner);
            t.cix = Some(ix);
        }
        if let Some(g) = gpl { self.gpl = g; }
        {
            let k = std::mem::take(&mut t.k);
            let mut gk = std::mem::take(&mut t.gk);
            self.grad(a(&k), &k, Some(&t.kFix), Some(0.0), &mut gk, fwv);
            t.k = k; t.gk = gk;
            let om = std::mem::take(&mut t.om);
            let mut gw = std::mem::take(&mut t.gw);
            self.grad(a(&om), &om, Some(&t.wFix), None, &mut gw, fwv);
            t.om = om; t.gw = gw;
        }
        self.team.run(fsstf1, nc, &[a(&t.k), a(&t.om), a(&t.y), a(&t.gk), a(&t.gw), w(&mut t.F1)], &[], &[rho, nu]);
        let flux = self.cflux_at();
        for eq in 0..2usize {
            let (s1, s2) = if eq == 1 { (crate::sst::SW1, crate::sst::SW2) } else { (crate::sst::SK1, crate::sst::SK2) };
            let inlet = if eq == 1 { t.omin } else { t.kin };
            let g = if eq == 1 { a(&t.gw) } else { a(&t.gk) };
            self.team.run(fsstface, nf, &[a(&m.fo), a(&m.fnb), a(&m.fa), a(&m.fA), a(&m.fd), a(&m.fw), a(&m.fro), a(&m.frn), a(&m.fskew), a(&m.fso), a(&m.fsn), flux, a(&t.F1), a(&t.mut_), g, w(&mut t.aN), w(&mut t.E)], &[], &[mu, s1, s2]);
            self.team.run(fgather1, nc, &[a(&self.cfp), a(&self.cff), a(&m.fso), a(&m.fsn), a(&t.aN), a(&t.E), w(&mut t.aP), w(&mut t.b)], &[], &[]);
            if let Some(corr) = self.corr.as_ref() { if card::on() { card::wr("sst corr", &t.aP); } for c in 0..nc { t.aP[c] += corr[c]; } }
            self.team.run(native::fsstbnd, nc, &[a(&self.cbp), a(&self.cbf), a(&self.kind), a(&self.bflux), a(&m.bA), a(&m.bd), a(&t.F1), a(&t.mut_), w(&mut t.aP), w(&mut t.b)], &[eq as isize], &[mu, s1, s2, inlet]);
            if t.time.is_some() && card::on() { card::wr("sst time", &t.aP); card::wr("sst time", &t.b); }
            if let Some(tl) = t.time.as_ref() { tl[eq].term(|c| rho * m.vol[c], nc, &mut t.aP, &mut t.b); }
            if eq == 0 {
                self.team.run(fsstk, nc, &[a(&m.vol), a(&m.wallA), a(&m.wallD), a(&t.P), a(&t.mut_), a(&t.S), a(&t.k), a(&t.om), w(&mut t.aP), w(&mut t.b)], &[], &[mu, rho, t.alpha]);
            } else {
                self.team.run(fsstw, nc, &[a(&m.vol), a(&t.k), w(&mut t.om), a(&t.y), a(&t.S), a(&t.F1), a(&t.gk), a(&t.gw), w(&mut t.aP), w(&mut t.b), a(&t.omW)], &[], &[rho, nu, t.alpha]);
            }
            let phi = if eq == 1 { w(&mut t.om) } else { w(&mut t.k) };
            let gs = [a(&m.ptr), a(&m.adj), a(&t.aN), a(&t.aP), phi, a(&t.b), a(&self.ord), a(&t.omW)];
            let fl = if eq == 1 { 1e-8 } else { 1e-16 };
            for _ in 0..3 {
                for c in 0..ncl { self.team.run(fsstgs, self.cp[c + 1] - self.cp[c], &gs, &[self.cp[c] as isize, eq as isize], &[t.alpha, fl]); }
                for c in (0..ncl).rev() { self.team.run(fsstgs, self.cp[c + 1] - self.cp[c], &gs, &[self.cp[c] as isize, eq as isize], &[t.alpha, fl]); }
            }
        }
        self.team.run(fsstmut, nc, &[a(&t.k), a(&t.om), a(&t.y), a(&t.S), w(&mut t.mut_)], &[], &[rho, nu, mu]);
        self.team.run(fmuf, nf, &[a(&m.fo), a(&m.fnb), a(&m.fw), a(&t.mut_), w(&mut self.muF)], &[], &[mu]);
        self.team.run(native::fsstmub, nb, &[a(&self.kind), a(&m.bcell), a(&t.mut_), w(&mut self.muB)], &[], &[mu]);
        self.sst = Some(t);
    }

    fn iterate(&mut self) -> Residuals {
        self.st("jumps/vel grads");
        let m = self.m;
        let pb = self.pb;
        let set = self.set;
        let (nc, nf, nb) = (m.nc, m.nf, m.nb);
        let (rho, mu) = (pb.rho, pb.mu);
        let bc = &pb.bc;
        let alphaU = set.alphaU;
        if !self.jumps.is_empty() || self.entries {
            let mut q = vec![0.0f64; bc.len()];
            for i in 0..nb { if self.kind[i] == 3 { q[m.bpatch[i] as usize] += self.bflux[i] / rho; } }
            self.jumpStep = 0.0;
            let mut scale = 1e-30f64;
            for &k in &self.jumps.clone() {
                let o = &bc[k];
                let jf = o.jump.as_ref().unwrap();
                let dq = jmax(1e-14, 1e-4 * q[k].abs());
                let J = jf.at(q[k]);
                self.jumpStep = jmax(self.jumpStep, (J - self.jumpJ[k]).abs());
                scale = jmax(jmax(scale, J.abs()), self.jumpJ[k].abs());
                self.jumpJ[k] = J;
                let s0 = o.slope.unwrap_or(0.0);
                let s1 = (jf.at(q[k] + dq) - jf.at(q[k] - dq)) / (2.0 * dq);
                let s2 = if q[k] != 0.0 && !q[k].is_nan() { (J - jf.at(0.0)) / q[k] } else { 0.0 };
                self.jumpS[k] = jmax(jmax(s0, s1), s2);
            }
            self.jumpStep /= scale;
            for (k, o) in bc.iter().enumerate() {
                if o.kind == 3 && o.entry != 0 && q[k] < 0.0 { self.jumpS[k] = jmax(self.jumpS[k], rho * -q[k] / (self.jumpA[k] * self.jumpA[k])); }
            }
            for i in 0..nb {
                if self.kind[i] != 3 { continue; }
                let k = m.bpatch[i] as usize;
                let o = &bc[k];
                if o.jump.is_none() && o.entry == 0 { continue; }
                let mut pf = o.p + self.jumpJ[k];
                if o.entry != 0 && self.bflux[i] < 0.0 {
                    let vn = self.bflux[i] / (rho * m.bA[i]);
                    let vm = if o.entry == 2 && q[k] < 0.0 { q[k] / self.jumpA[k] } else { 0.0 };
                    pf -= 0.5 * rho * (vn * vn - vm * vm);
                }
                self.pFix[i] = if o.entry != 0 { 0.5 * (self.pFix[i] + pf) } else { pf };
            }
        }
        {
            let p = std::mem::take(&mut self.p);
            let pFix = std::mem::take(&mut self.pFix);
            let mut gp = std::mem::take(&mut self.gp);
            let pw = a(&self.pw);
            self.grad(a(&p), &p, Some(&pFix), None, &mut gp, pw);
            self.p = p; self.pFix = pFix; self.gp = gp;
        }
        if let Some(_) = self.porous.as_ref() {
            if self.it > 0 && !set.porousPlain {
                self.gain.fill(0.0);
                for &f in &self.iface {
                    let (o, n, ax) = (m.fo[f] as usize, m.fnb[f] as usize, m.fa[f] as usize);
                    let (ww, d, q) = (m.fw[f], m.fd[f], self.pw[f]);
                    self.gain[3 * o + ax] += m.fA[f] * q * (1.0 - ww) * d / m.vol[o];
                    self.gain[3 * n + ax] += m.fA[f] * (1.0 - q) * ww * d / m.vol[n];
                }
                const GAIN_MAX: f64 = 0.5;
                for &f in &self.iface {
                    let (o, n, ax) = (m.fo[f] as usize, m.fnb[f] as usize, m.fa[f] as usize);
                    let (ww, d, q) = (m.fw[f], m.fd[f], self.pw[f]);
                    let so = jmin(1.0, GAIN_MAX / self.gain[3 * o + ax]);
                    let sn = jmin(1.0, GAIN_MAX / self.gain[3 * n + ax]);
                    let D = so * q * self.gpPrev[3 * o + ax] * (1.0 - ww) * d - sn * (1.0 - q) * self.gpPrev[3 * n + ax] * ww * d;
                    self.gp[3 * o + ax] += m.fA[f] * D / m.vol[o];
                    self.gp[3 * n + ax] -= m.fA[f] * D / m.vol[n];
                }
            }
            self.gpPrev.copy_from_slice(&self.gp);
        }
        if self.sst.is_none() || self.it == 0 {
            let fwv = a(&m.fw);
            let wallU = if set.wallGradient { Some(0.0) } else { None };
            for q in 0..3 {
                let u = std::mem::take(&mut self.U[q]);
                let mut g = std::mem::take(&mut self.gu[q]);
                let fix = if self.freeWalls { std::mem::take(&mut self.uFree[q]) } else { std::mem::take(&mut self.uFix[q]) };
                self.grad(a(&u), &u, Some(&fix), wallU, &mut g, fwv);
                if self.freeWalls { self.uFree[q] = fix; } else { self.uFix[q] = fix; }
                self.U[q] = u; self.gu[q] = g;
            }
        }
        self.relative();
        self.st("mom assemble ops");
        let cf = self.cflux_at();
        {
            let U = &mut self.U;
            let (u0, u1, u2) = { let [x, y, z] = U; (w(x), w(y), w(z)) };
            let gu = &mut self.gu;
            let (g0, g1, g2) = { let [x, y, z] = gu; (w(x), w(y), w(z)) };
            let E = &mut self.E;
            let (e0, e1, e2) = { let [x, y, z] = E; (w(x), w(y), w(z)) };
            self.team.run(fmomface, nf, &[a(&m.fo), a(&m.fnb), a(&m.fa), a(&m.fA), a(&self.fdV), a(&m.fw), a(&m.fro), a(&m.frn), a(&m.fskew), a(&m.fso), a(&m.fsn), cf, a(&self.muF), w(&mut self.aN), u0, u1, u2, g0, g1, g2, e0, e1, e2, g0, g1, g2], &[if set.limit { 1 } else { 0 }, if self.sst.is_some() { 1 } else { 0 }], &[set.blend, mu]);
            let (b0, b1, b2) = { let [x, y, z] = &mut self.b; (w(x), w(y), w(z)) };
            self.team.run(fmomcell, nc, &[a(&self.cfp), a(&self.cff), a(&m.fso), a(&m.fsn), a(&self.aN), e0, e1, e2, w(&mut self.aP), b0, b1, b2], &[], &[]);
        }
        self.st("mom serial (bnd, walls)");
        let hostSide = self.corr.is_some() || pb.frames.is_some() || self.tr.is_some() || self.porous.is_some() || !self.jumps.is_empty() || self.entries || self.energy.is_some();
        if card::on() && hostSide {
            for v in [&self.bflux, &self.muB, &self.muW] { card::rd("mom", v); }
            for q in 0..3 { card::rd("mom", &self.U[q]); card::rd("mom", &self.gu[q]); card::wr("mom", &self.b[q]); }
            card::wr("mom", &self.aP); card::wr("mom", &self.aN);
        }
        if let Some(corr) = self.corr.as_ref() { for c in 0..nc { self.aP[c] += corr[c]; } }
        if let Some((cell, list)) = pb.frames.as_ref() {
            for &c in &self.zone {
                let om = list[cell[c] as usize - 1].omega;
                let (ox, oy, oz) = (om[0], om[1], om[2]);
                let V = rho * m.vol[c];
                let (u, v, ww) = (self.U[0][c], self.U[1][c], self.U[2][c]);
                self.b[0][c] -= V * (oy * ww - oz * v); self.b[1][c] -= V * (oz * u - ox * ww); self.b[2][c] -= V * (ox * v - oy * u);
            }
        }
        {
            let vw = pb.wallVel.as_ref();
            let vwp = match vw { Some(v) => a(v), None => a(&self.ub) };
            let (u0, u1, u2) = (a(&self.U[0]), a(&self.U[1]), a(&self.U[2]));
            let (g0, g1, g2) = (a(&self.gu[0]), a(&self.gu[1]), a(&self.gu[2]));
            let ap = w(&mut self.aP);
            let (b0, b1, b2) = { let [x, y, z] = &mut self.b; (w(x), w(y), w(z)) };
            self.team.run(native::fmombnd, nc, &[a(&self.cbp), a(&self.cbf), a(&self.kind), a(&self.bflux), a(&m.bA), a(&m.bn), a(&m.baxis), a(&m.bd), a(&self.muB), a(&self.ub), a(&m.bopp), a(&m.bsign), a(&m.wallA), a(&m.wallP), a(&self.atOpening), a(&self.muW), a(&m.wallD), a(&m.wallH), a(&m.wallR), vwp, u0, u1, u2, g0, g1, g2, ap, b0, b1, b2], &[self.probe as isize, vw.is_some() as isize], &[rho, mu]);
        }
        if let Some((dt, first)) = self.tr {
            let (b0, b1, b2) = { let [x, y, z] = &mut self.b; (w(x), w(y), w(z)) };
            self.team.run(native::ftime, nc, &[a(&m.vol), w(&mut self.aP), b0, b1, b2, a(&self.Un[0]), a(&self.Un[1]), a(&self.Un[2]), a(&self.Um[0]), a(&self.Um[1]), a(&self.Um[2])], &[if first { 1 } else { 0 }], &[rho / dt]);
        }
        if !self.smallCi.is_empty() {
            let (u0, u1, u2) = (a(&self.U[0]), a(&self.U[1]), a(&self.U[2]));
            let ap = w(&mut self.aP);
            let (b0, b1, b2) = { let [x, y, z] = &mut self.b; (w(x), w(y), w(z)) };
            self.team.run(native::fmomsmall, self.smallCi.len(), &[a(&self.smallCi), a(&self.smallT), ap, u0, u1, u2, b0, b1, b2], &[], &[]);
        }
        if let (Some(cells), Some((pa, pbq))) = (self.porous.as_ref(), pb.porous.as_ref()) {
            for &c in cells {
                let V = m.vol[c];
                let s = hypot3(self.U[0][c], self.U[1][c], self.U[2][c]);
                let B = V * pbq[c] * s;
                self.aP[c] += V * pa[c] + 2.0 * B;
                for q in 0..3 { self.b[q][c] += B * self.U[q][c]; }
            }
        }
        if !self.jumps.is_empty() || self.entries {
            for i in 0..nb {
                let k = m.bpatch[i] as usize;
                if self.kind[i] != 3 || self.jumpS[k] == 0.0 || self.jumpS[k].is_nan() { continue; }
                let c = m.bcell[i] as usize;
                let C = 0.5 * self.jumpS[k] * self.jumpA[k] * m.bA[i];
                self.aP[c] += C;
                for d in 0..3 { self.b[d][c] += C * self.U[d][c]; }
            }
        }
        if let Some(t) = self.sst.as_ref() {
            if !t.linkS.is_empty() {
                let n = t.linkS.len() as isize;
                self.team.run(native::fmomlink, 1, &[a(&t.linkS), a(&t.linkM), a(&t.linkKs), a(&t.linkKm), w(&mut self.aP), w(&mut self.aN)], &[n], &[]);
            }
        }
        if let Some(e) = self.energy.as_ref() { e.buoyancy(m, &mut self.b); }
        self.st("mom solve (GS)");
        let mut rm = [0.0f64; 3];
        for q in 0..3 {
            let uq = w(&mut self.U[q]);
            let bq = w(&mut self.b[q]);
            rm[q] = self.team.run(fmomsrc, nc, &[a(&m.ptr), a(&m.adj), a(&self.aN), a(&self.aP), a(&m.vol), a(&self.gp), uq, bq], &[q as isize], &[alphaU]);
            let gsa = [a(&m.ptr), a(&m.adj), a(&self.aN), a(&self.aP), uq, bq, a(&self.ord)];
            let ncl = self.cp.len() - 1;
            for _ in 0..set.sweeps {
                for c in 0..ncl { self.team.run(fmomgs, self.cp[c + 1] - self.cp[c], &gsa, &[self.cp[c] as isize], &[alphaU]); }
                for c in (0..ncl).rev() { self.team.run(fmomgs, self.cp[c + 1] - self.cp[c], &gsa, &[self.cp[c] as isize], &[alphaU]); }
            }
        }
        self.st("rhie-chow + dp");
        self.team.run(fdp, nc, &[a(&m.ptr), a(&self.aN), a(&self.aP), a(&m.vol), w(&mut self.Dp)], &[], &[alphaU]);
        if self.porous.is_some() {
            for f in 0..nf {
                if self.pFace[f] == 0 { continue; }
                let x = m.fw[f] * self.Dp[m.fo[f] as usize];
                let y = (1.0 - m.fw[f]) * self.Dp[m.fnb[f] as usize];
                self.pw[f] = if x + y > 0.0 { x / (x + y) } else { m.fw[f] };
            }
        }
        {
            let porousRc = self.porous.is_some() && !set.porousPlain;
            let (u0, u1, u2) = { let [x, y, z] = &mut self.U; (w(x), w(y), w(z)) };
            let (g0, g1, g2) = { let [x, y, z] = &mut self.gu; (w(x), w(y), w(z)) };
            let mut arr = vec![a(&m.fo), a(&m.fnb), a(&m.fa), a(&m.fA), a(&m.fd), a(&m.fw), a(&m.fro), a(&m.frn), a(&m.fskew), a(&m.fso), a(&m.fsn), a(&self.Dp), a(&self.p), a(&self.gp), u0, u1, u2, g0, g1, g2, w(&mut self.flux), w(&mut self.pK), w(&mut self.paVal)];
            if porousRc { arr.push(a(&self.pFace)); self.team.run(native::frcfacepor, nf, &arr, &[], &[rho]); }
            else { self.team.run(frcface, nf, &arr, &[], &[rho]); }
        }
        self.st("bflux serial");
        if let Some((dt, first)) = self.tr {
            self.team.run(native::ftimeflux, nf, &[a(&m.fo), a(&m.fnb), a(&m.fa), a(&m.fA), a(&m.fw), a(&self.Dp), w(&mut self.flux), a(&self.Fn), a(&self.Fm), a(&self.Un[0]), a(&self.Un[1]), a(&self.Un[2]), a(&self.Um[0]), a(&self.Um[1]), a(&self.Um[2])], &[if first { 1 } else { 0 }], &[rho, rho / (dt * alphaU)]);
        }
        {
            let (u0, u1, u2) = (a(&self.U[0]), a(&self.U[1]), a(&self.U[2]));
            self.team.run(native::fbflux, nb, &[a(&self.kind), a(&m.bcell), a(&m.bA), a(&m.bn), a(&m.bd), a(&self.pFix), a(&self.Dp), a(&self.p), a(&self.gp), u0, u1, u2, w(&mut self.bflux)], &[], &[rho]);
        }
        self.st("p assemble");
        self.team.run(fpcell, nc, &[a(&self.cfp), a(&self.cff), a(&self.pK), a(&self.flux), w(&mut self.pD), w(&mut self.pB)], &[], &[]);
        self.team.run(native::fpbnd, nc, &[a(&self.cbp), a(&self.cbf), a(&self.kind), a(&self.bflux), a(&m.bA), a(&m.bd), a(&self.Dp), w(&mut self.pB), w(&mut self.pD)], &[], &[rho]);
        if let Some(ffw) = self.ffw.as_ref() { if card::on() { card::wr("ffw", &self.pB); } for c in 0..nc { self.pB[c] -= ffw[c]; } }
        let mass = self.team.run(fabssum, nc, &[a(&self.pB)], &[], &[]);
        self.st("p solve");
        let ns = self.solve_p(!self.open, set.pTol, 200);
        if self.prof.is_some() { self.cgSteps.push(ns); }
        self.st("correct");
        self.team.run(ffluxfix, nf, &[a(&m.fo), a(&m.fnb), a(&self.pK), a(&self.pc), w(&mut self.flux)], &[], &[]);
        self.team.run(native::fbflux2, nb, &[a(&self.kind), a(&m.bcell), a(&m.bA), a(&m.bd), a(&self.Dp), a(&self.pc), w(&mut self.bflux)], &[], &[rho]);
        {
            let pc = std::mem::take(&mut self.pc);
            let pZero = std::mem::take(&mut self.pZero);
            let mut gp = std::mem::take(&mut self.gp);
            let pw = a(&self.pw);
            self.grad(a(&pc), &pc, Some(&pZero), None, &mut gp, pw);
            self.pc = pc; self.pZero = pZero; self.gp = gp;
        }
        {
            let (u0, u1, u2) = { let [x, y, z] = &mut self.U; (w(x), w(y), w(z)) };
            self.team.run(fcorrect, nc, &[w(&mut self.p), a(&self.pc), a(&self.Dp), a(&self.gp), u0, u1, u2], &[], &[]);
        }
        self.st("sst");
        if self.sst.is_some() {
            self.vel_grads(false);
            self.relative();
            self.sst_step();
            if self.freeWalls { self.vel_grads(true); }
        }
        self.relative();
        self.st("energy");
        let rt = if let Some(mut e) = self.energy.take() {
            let T = std::mem::take(&mut e.T);
            let fix = std::mem::take(&mut e.fix);
            let mut gT = std::mem::take(&mut e.gT);
            self.grad(a(&T), &T, Some(&fix), None, &mut gT, a(&m.fw));
            e.T = T; e.fix = fix; e.gT = gT;
            let fl = self.cflux.as_deref().unwrap_or(&self.flux);
            let r = e.step(m, &self.kind, fl, &self.bflux, &self.muF, &self.muB, &self.muW, set.blend);
            self.energy = Some(e);
            r
        } else { 0.0 };
        self.st("other");
        if self.it < 5 { self.refMom = jmax(jmax(jmax(self.refMom, rm[0]), rm[1]), rm[2]); self.refMass = jmax(self.refMass, mass); }
        let rmm = if self.refMom != 0.0 && !self.refMom.is_nan() { self.refMom } else { 1.0 };
        let rms = if self.refMass != 0.0 && !self.refMass.is_nan() { self.refMass } else { 1.0 };
        Residuals { u: rm[0] / rmm, v: rm[1] / rmm, w: rm[2] / rmm, mass: mass / rms, t: rt }
    }
}

/// Solves a flow problem (solve.ts `solveFlow`, laminar).
pub fn solve_flow(pb: &Problem, set: &Settings, threads: bool, watch: &mut dyn Watch) -> FlowResult {
    let mode = card::mode_for(set.card.as_deref());
    let (r, redo) = solve_once(pb, set, threads, watch, mode.as_deref());
    if !redo { return r; }
    // The card failed after the check, so its fields are lost: the whole solve again on the processor, telling the
    // caller only of the iterations past those it heard already.
    struct Skip<'a> { inner: &'a mut dyn Watch, from: usize }
    impl Watch for Skip<'_> {
        fn iteration(&mut self, it: usize, r: &Residuals) -> bool { if it < self.from { true } else { self.inner.iteration(it, r) } }
        fn step(&mut self, s: usize, t: f64, n: usize) -> bool { self.inner.step(s, t, n) }
    }
    let note = r.card.clone().map(|mut n| { n.redone = true; n.iterations = 0; n });
    let from = r.iterations;
    drop(r);
    let mut r = solve_once(pb, set, threads, &mut Skip { inner: watch, from }, None).0;
    r.card = note;
    r
}

fn solve_once(pb: &Problem, set: &Settings, threads: bool, watch: &mut dyn Watch, mode: Option<&str>) -> (FlowResult, bool) {
    let m = &pb.mesh;
    let (nc, nf, nb) = (m.nc, m.nf, m.nb);
    let (rho, mu) = (pb.rho, pb.mu);
    let bc = &pb.bc;
    // teamMesh: each cell's faces in the order of their numbers, ~f where it is the neighbour
    let mut cfp = vec![0i32; nc + 1];
    let mut cff = vec![0i32; 2 * nf];
    for f in 0..nf { cfp[m.fo[f] as usize + 1] += 1; cfp[m.fnb[f] as usize + 1] += 1; }
    for c in 0..nc { cfp[c + 1] += cfp[c]; }
    let mut at: Vec<i32> = cfp[..nc].to_vec();
    for f in 0..nf {
        let o = m.fo[f] as usize; cff[at[o] as usize] = f as i32; at[o] += 1;
        let n = m.fnb[f] as usize; cff[at[n] as usize] = !(f as i32); at[n] += 1;
    }
    // each cell's boundary faces in their order (gradient edges as a cell op)
    let mut cbp = vec![0i32; nc + 1];
    for b in 0..nb { cbp[m.bcell[b] as usize + 1] += 1; }
    for c in 0..nc { cbp[c + 1] += cbp[c]; }
    let mut cbf = vec![0i32; nb];
    { let mut at: Vec<i32> = cbp[..nc].to_vec(); for b in 0..nb { let c = m.bcell[b] as usize; cbf[at[c] as usize] = b as i32; at[c] += 1; } }
    // per skew level the small cells in order of first appearance, each with its skew faces in their order
    let (mut skc, mut skp, mut skf, mut skAt) = (Vec::new(), vec![0i32], Vec::new(), vec![0usize]);
    {
        let mut slot = vec![usize::MAX; nc];
        for l in 0..m.skewAt.len().saturating_sub(1) {
            let (s0, s1) = (m.skewAt[l] as usize, m.skewAt[l + 1] as usize);
            let first = skc.len();
            let mut lists: Vec<Vec<i32>> = Vec::new();
            for i in s0..s1 {
                let f = m.skew[i] as usize;
                let c = if m.level[m.fo[f] as usize] > m.level[m.fnb[f] as usize] { m.fo[f] } else { m.fnb[f] } as usize;
                if slot[c] == usize::MAX { slot[c] = lists.len(); lists.push(Vec::new()); skc.push(c as i32); }
                lists[slot[c]].push(f as i32);
            }
            for (k, v) in lists.into_iter().enumerate() { slot[skc[first + k] as usize] = usize::MAX; skf.extend_from_slice(&v); skp.push(skf.len() as i32); }
            skAt.push(skc.len());
        }
    }
    let nl = m.ptr[nc] as usize;
    let mut U = [vec![0.0; nc], vec![0.0; nc], vec![0.0; nc]];
    let mut p = vec![0.0; nc];
    if let Some(s) = set.start.as_ref() { U[0].copy_from_slice(&s.u); U[1].copy_from_slice(&s.v); U[2].copy_from_slice(&s.w); p.copy_from_slice(&s.p); }
    let mut flux = vec![0.0; nf];
    let mut bflux = vec![0.0; nb];
    if let Some(f) = set.start.as_ref().and_then(|s| s.flux.as_ref()) { flux.copy_from_slice(f); }
    let freeWalls = set.freeWalls.unwrap_or(pb.turbulence.is_some());
    let mut kind = vec![0u8; nb];
    let ub = pb.ub.clone();
    let mut pFix = vec![f64::NAN; nb];
    let mut pZero = vec![f64::NAN; nb];
    let mut uFix = [vec![f64::NAN; nb], vec![f64::NAN; nb], vec![f64::NAN; nb]];
    let mut uFree = [vec![f64::NAN; nb], vec![f64::NAN; nb], vec![f64::NAN; nb]];
    let bn = &m.bn;
    let mut open = false;
    let mut jumpA = vec![0.0; bc.len()];
    for i in 0..nb { jumpA[m.bpatch[i] as usize] += m.bA[i]; }
    let jumps: Vec<usize> = bc.iter().enumerate().filter(|(_, c)| c.kind == 3 && c.jump.is_some()).map(|(k, _)| k).collect();
    let entries = bc.iter().any(|c| c.kind == 3 && c.entry != 0);
    for i in 0..nb {
        let c = &bc[m.bpatch[i] as usize];
        kind[i] = c.kind;
        if kind[i] == 3 { pFix[i] = c.p; pZero[i] = 0.0; open = true; }
        if kind[i] == 1 || kind[i] == 2 { for q in 0..3 { uFix[q][i] = ub[3 * i + q]; if !(kind[i] == 1 && q != m.baxis[i] as usize) { uFree[q][i] = ub[3 * i + q]; } } }
        if kind[i] == 2 { bflux[i] = rho * m.bA[i] * (bn[3 * i] * ub[3 * i] + bn[3 * i + 1] * ub[3 * i + 1] + bn[3 * i + 2] * ub[3 * i + 2]); }
        else if kind[i] == 3 { let c = m.bcell[i] as usize; bflux[i] = rho * m.bA[i] * (bn[3 * i] * U[0][c] + bn[3 * i + 1] * U[1][c] + bn[3 * i + 2] * U[2][c]); }
    }
    for f in 0..nf { let ax = m.fa[f] as usize; flux[f] = rho * m.fA[f] * (m.fw[f] * U[ax][m.fo[f] as usize] + (1.0 - m.fw[f]) * U[ax][m.fnb[f] as usize]); }
    // turning frames and moving walls
    let mut cflux = None;
    let mut ffz = None;
    let mut corr = if pb.frames.is_some() || pb.wallVel.is_some() { Some(vec![0.0; nc]) } else { None };
    let mut ffw = None;
    let mut zone = Vec::new();
    if let Some((cell, list)) = pb.frames.as_ref() {
        let mut z = vec![0.0; nf];
        let co = corr.as_mut().unwrap();
        for f in 0..nf {
            let (o, n) = (m.fo[f] as usize, m.fnb[f] as usize);
            let k = cell[o];
            if k == 0 || k != cell[n] { continue; }
            let F = &list[k as usize - 1];
            let (x, y, zz) = (m.cx[3 * o] + m.fro[3 * f], m.cx[3 * o + 1] + m.fro[3 * f + 1], m.cx[3 * o + 2] + m.fro[3 * f + 2]);
            let [oa, ob, oc] = F.omega;
            let (rx, ry, rz) = (x - F.origin[0], y - F.origin[1], zz - F.origin[2]);
            let wv = [ob * rz - oc * ry, oc * rx - oa * rz, oa * ry - ob * rx];
            z[f] = rho * m.fA[f] * wv[m.fa[f] as usize]; co[o] += z[f]; co[n] -= z[f];
        }
        for c in 0..nc { if cell[c] != 0 { zone.push(c); } }
        ffz = Some(z);
        cflux = Some(vec![0.0; nf]);
    }
    if let Some(vw) = pb.wallVel.as_ref() {
        let mut fw = vec![0.0; nc];
        let co = corr.as_mut().unwrap();
        let (mut Ssum, mut Asum) = (0.0f64, 0.0f64);
        let moving = |c: usize| vw[3 * c] != 0.0 || vw[3 * c + 1] != 0.0 || vw[3 * c + 2] != 0.0;
        for c in 0..nc {
            if m.wallA[c] == 0.0 { continue; }
            let d = vw[3 * c] * m.wallN[3 * c] + vw[3 * c + 1] * m.wallN[3 * c + 1] + vw[3 * c + 2] * m.wallN[3 * c + 2];
            if !moving(c) { continue; }
            fw[c] = rho * m.wallA[c] * d; Ssum += fw[c]; Asum += m.wallA[c];
        }
        for c in 0..nc {
            if m.wallA[c] == 0.0 || !moving(c) { continue; }
            fw[c] -= m.wallA[c] * Ssum / Asum; co[c] += fw[c];
        }
        ffw = Some(fw);
    }
    let pD = vec![0.0; nc];
    let (ord, cp) = colours(nc, &m.ptr, &m.adj, &pD, true);
    let mut stretch = 1.0f64;
    for ax in 0..3 { for q in 0..3 { if m.two[ax] && m.two[q] { stretch = jmax(stretch, m.cs[ax] / m.cs[q]); } } }
    let blocks = !(stretch > 1.5);
    let probe = pb.turbulence.is_none() && set.probe;
    let mut atOpening = vec![0u8; nc];
    for i in 0..nb { if m.bpatch[i] >= 6 { atOpening[m.bcell[i] as usize] = 1; } }
    let mut s = S {
        m, pb, set, team: Team::new(threads), cfp, cff, cbp, cbf, skc, skp, skf, skAt,
        U, p, flux, bflux, muF: vec![mu; nf], pK: vec![0.0; nf], aN: vec![0.0; nl], aP: vec![0.0; nc], Dp: vec![0.0; nc],
        b: [vec![0.0; nc], vec![0.0; nc], vec![0.0; nc]], E: [vec![0.0; nf], vec![0.0; nf], vec![0.0; nf]],
        gp: vec![0.0; 3 * nc], gu: [vec![0.0; 3 * nc], vec![0.0; 3 * nc], vec![0.0; 3 * nc]], den: vec![0.0; 3 * nc], acc: vec![0.0; 3 * nc],
        pD, pB: vec![0.0; nc], pc: vec![0.0; nc], muB: vec![mu; nb], muW: vec![mu; nc],
        kind, ub, pFix, pZero, uFix, uFree, open, jumps, jumpA, jumpJ: vec![0.0; bc.len()], jumpS: vec![0.0; bc.len()], entries,
        cflux, ffz, corr, ffw, zone, paVal: vec![0.0; nl], ord, cp, blocks, mg: None, probe, atOpening,
        porous: None, pw: m.fw.clone(), iface: Vec::new(), gpPrev: Vec::new(), gain: Vec::new(), pFace: Vec::new(), gpl: Vec::new(),
        smallCells: Vec::new(), smallCi: Vec::new(), smallT: Vec::new(), fdV: m.fd.clone(), freeWalls,
        Un: [vec![0.0; nc], vec![0.0; nc], vec![0.0; nc]], Um: [vec![0.0; nc], vec![0.0; nc], vec![0.0; nc]], Fn: vec![0.0; nf], Fm: vec![0.0; nf], tr: None,
        it: 0, refMom: 0.0, refMass: 0.0, jumpStep: 0.0, sst: None, energy: None, cur: "setup", cgSteps: Vec::new(), #[cfg(feature = "gpu")] card: card(), prof: if std::env::var_os("MC_FLOW_PROF").is_some() { Some((std::time::Instant::now(), Vec::new())) } else { None },
    };
    if let Some(t) = pb.turbulence.as_ref() {
        let mut sst = Sst::new(pb, t, &s.kind, &s.ub);
        if let Some(st) = set.start.as_ref() {
            if let (Some(k), Some(om)) = (st.k.as_ref(), st.omega.as_ref()) {
                sst.k.copy_from_slice(k); sst.om.copy_from_slice(om);
                if let Some(mt) = st.mut_.as_ref() { sst.mut_.copy_from_slice(mt); }
            }
        }
        s.sst = Some(sst);
    }
    if set.start.is_none() && s.open {
        // the potential flow of the inlets
        s.pD.fill(0.0); s.pB.fill(0.0);
        for f in 0..nf {
            let k = m.fA[f] / m.fd[f];
            s.paVal[m.fso[f] as usize] = -k; s.paVal[m.fsn[f] as usize] = -k; s.pD[m.fo[f] as usize] += k; s.pD[m.fnb[f] as usize] += k;
        }
        let mut any = false;
        for i in 0..nb {
            let c = m.bcell[i] as usize;
            if s.kind[i] == 2 { s.pB[c] -= s.bflux[i] / rho; any = any || s.bflux[i] != 0.0; } else if s.kind[i] == 3 { s.pD[c] += m.bA[i] / m.bd[i]; }
        }
        if any {
            s.solve_p(false, 1e-8, 500);
            for f in 0..nf { s.flux[f] = rho * m.fA[f] / m.fd[f] * (s.pc[m.fo[f] as usize] - s.pc[m.fnb[f] as usize]); }
            for i in 0..nb { if s.kind[i] == 3 { s.bflux[i] = rho * m.bA[i] / m.bd[i] * s.pc[m.bcell[i] as usize]; } }
            let mut fix = vec![f64::NAN; nb];
            for i in 0..nb { if s.kind[i] == 3 { fix[i] = 0.0; } else if s.kind[i] == 2 { fix[i] = s.pc[m.bcell[i] as usize] + s.bflux[i] / rho * m.bd[i] / m.bA[i]; } }
            let mut gp = std::mem::take(&mut s.gp);
            gradient(m, &s.pc, Some(&fix), None, &mut gp);
            for c in 0..nc { for q in 0..3 { s.U[q][c] = -gp[3 * c + q]; } }
            s.gp = gp;
            s.pc.fill(0.0);
        }
    }
    if let Some(h) = pb.heat.as_ref() { s.energy = Some(Energy::new(m, h.clone(), rho, mu, &s.kind)); }
    // porous cells
    if let Some((pa, pbq)) = pb.porous.as_ref() {
        let cells: Vec<usize> = (0..nc).filter(|&c| pa[c] > 0.0 || pbq[c] > 0.0).collect();
        if !cells.is_empty() {
            s.porous = Some(cells);
            s.gpPrev = vec![0.0; 3 * nc]; s.gain = vec![0.0; 3 * nc]; s.pFace = vec![0u8; nf];
            let near = |x: f64, y: f64| (x - y).abs() <= 0.05 * jmax(x, y);
            for f in 0..nf {
                let (o, n) = (m.fo[f] as usize, m.fnb[f] as usize);
                if !(pa[o] > 0.0 || pbq[o] > 0.0 || pa[n] > 0.0 || pbq[n] > 0.0) { continue; }
                s.pFace[f] = 1;
                if !near(pa[o], pa[n]) || !near(pbq[o], pbq[n]) { s.iface.push(f); s.pFace[f] = 2; }
            }
        }
    }
    if set.hold != 0.0 || set.inertia != 0.0 {
        let mut uRef = 0.0f64;
        for c in 0..nc { uRef = jmax(uRef, hypot3(s.U[0][c], s.U[1][c], s.U[2][c])); }
        for i in 0..nb { uRef = jmax(uRef, hypot3(s.ub[3 * i], s.ub[3 * i + 1], s.ub[3 * i + 2])); }
        if uRef == 0.0 || uRef.is_nan() {
            let (mut lo, mut hi) = (f64::INFINITY, f64::NEG_INFINITY);
            // a fan's rise at standstill counts (without it a fan against a 0 Pa outlet got no hold and ran away)
            for i in 0..nb { if s.kind[i] == 3 {
                let v = s.pFix[i] + bc[m.bpatch[i] as usize].jump.as_ref().map_or(0.0, |j| j.at(0.0));
                lo = jmin(lo, v); hi = jmax(hi, v);
            } }
            if hi > lo { uRef = (2.0 * (hi - lo) / rho).sqrt(); }
        }
        let all = set.inertia;
        for c in 0..nc {
            if all != 0.0 || m.share[c] < 0.5 {
                let A = jmin(jmin(m.cs[3 * c] * m.cs[3 * c + 1], m.cs[3 * c + 1] * m.cs[3 * c + 2]), m.cs[3 * c] * m.cs[3 * c + 2]);
                s.smallCells.push(c); s.smallCi.push(c as i32);
                let hl = if m.share[c] < 0.5 { set.hold * (1.0 - 2.0 * m.share[c]) } else { 0.0 };
                s.smallT.push(rho * uRef * A * (all + hl + set.sliver * jmax(0.0, SLIVER / m.share[c] - 1.0)));
            }
        }
    }
    if set.nearSlivers {
        for f in 0..nf {
            let (o, n, ax) = (m.fo[f] as usize, m.fnb[f] as usize, m.fa[f] as usize);
            if m.share[o] < 1.0 || m.share[n] < 1.0 { s.fdV[f] = jmax(0.2 * m.fd[f], jmin(m.fd[f], (m.fluidC[3 * n + ax] - m.fluidC[3 * o + ax]).abs())); }
        }
    }
    let tol = set.tol;
    let mut mon = set.monitor.as_ref().map(crate::monitor::Mon::new);
    let mut history = Vec::new();
    let mut converged = false;
    let mut note: Option<CardNote> = None;
    let mut redo = false;
    match set.transient.as_ref() {
        None => {
            let carded = mode.is_some() && s.porous.is_none() && pb.frames.is_none() && pb.wallVel.is_none()
                && s.corr.is_none() && s.cflux.is_none() && s.ffz.is_none() && s.ffw.is_none() && s.energy.is_none()
                && s.jumps.is_empty() && !s.entries && !s.sst.as_ref().map_or(false, |t| t.pgrad);
            if !carded && mode.is_some() {
                eprintln!("card: problem not supported, CPU only");
                note = Some(CardNote { why: Some("this kind of flow problem runs on the processor".into()), ..Default::default() });
            }
            let mut carded = carded && match card::install(mode.unwrap_or("")) {
                Ok(name) => { note = Some(CardNote { name: Some(name), ..Default::default() }); true }
                Err(why) => { note = Some(CardNote { why: Some(why), ..Default::default() }); false }
            };
            // first use: the card checked against the processor for a few iterations (answers kept from the processor)
            let verdict = carded && mode == Some("auto") && card::checking();
            let mut alone = 0usize;
            while s.it < set.iterations {
                crate::gtrec::iter_start();
                let res = s.iterate();
                crate::gtrec::iter_end();
                if carded && mon.is_some() { for q in 0..3 { card::rd("monitor", &s.U[q]); } card::rd("monitor", &s.p); card::rd("monitor", &s.muW); }
                if carded {
                    let n = note.as_mut().unwrap();
                    if let Some(why) = card::failure() {
                        let safe = card::checking();
                        card::uninstall();
                        carded = false;
                        n.why = Some(why);
                        if !safe { s.it += 1; history.push(res); redo = true; break; }
                    } else if verdict && s.it + 1 == card::CHECK_ITERS {
                        match card::check_verdict(true) {
                            Ok(d) => n.checked = Some(d),
                            Err(why) => { card::uninstall(); carded = false; n.why = Some(why); }
                        }
                    } else if !card::checking() { alone += 1; }
                    n.iterations = alone;
                }
                history.push(res);
                if let Some(mo) = mon.as_mut() { if !mo.iteration(pb, [&s.U[0], &s.U[1], &s.U[2]], &s.p, &s.muW, s.it, &res) { s.it += 1; break; } }
                if !watch.iteration(s.it, &res) { s.it += 1; break; }
                if s.it >= 5 && res.u < tol && res.v < tol && res.w < tol && res.mass < tol && res.t < tol && s.jumpStep < 10.0 * tol { converged = true; s.it += 1; break; }
                s.it += 1;
            }
            if carded {
                let st = card::uninstall();
                if let Some(why) = card::failure() { note.as_mut().unwrap().why = Some(why); redo = true; }
                let it = s.it.max(1) as f64;
                eprintln!("card: {} iterations, up {:.1} MB/it ({:.0} copies/it), down {:.1} MB/it ({:.0}/it), {} ops/it, unmapped {}",
                    s.it, st.up as f64 / 1e6 / it, st.ups as f64 / it, st.down as f64 / 1e6 / it, st.downs as f64 / it, st.ops as f64 / it, st.unmapped);
                let mut tags: Vec<_> = st.tags.iter().collect();
                tags.sort_by(|a, b| b.1 .1.cmp(&a.1 .1));
                for (t, (n, by)) in tags.iter().take(25) { eprintln!("  {:<28} {:6.1}/it {:8.2} MB/it", t, *n as f64 / it, *by as f64 / 1e6 / it); }
            }
        }
        Some(T) => {
            s.tr = Some((T.dt, true));
            for q in 0..3 { s.Un[q].copy_from_slice(&s.U[q]); s.Um[q].copy_from_slice(&s.U[q]); }
            s.Fn.copy_from_slice(&s.flux); s.Fm.copy_from_slice(&s.flux);
            if let Some(e) = s.energy.as_mut() { e.time = Some(TimeLevels::of(&e.T, T.dt)); }
            if let Some(t) = s.sst.as_mut() { t.time = Some([TimeLevels::of(&t.k, T.dt), TimeLevels::of(&t.om, T.dt)]); }
            converged = true;
            let ub0 = T.scale.as_ref().map(|_| s.ub.clone());
            let np = bc.len();
            for st in 0..T.steps {
                if let (Some(ub0), Some(sc)) = (ub0.as_ref(), T.scale.as_ref()) {
                    for i in 0..nb {
                        if s.kind[i] != 2 { continue; }
                        let f = sc[st * np + m.bpatch[i] as usize];
                        for q in 0..3 { s.ub[3 * i + q] = f * ub0[3 * i + q]; s.uFix[q][i] = s.ub[3 * i + q]; s.uFree[q][i] = s.ub[3 * i + q]; }
                        s.bflux[i] = rho * m.bA[i] * (bn[3 * i] * s.ub[3 * i] + bn[3 * i + 1] * s.ub[3 * i + 1] + bn[3 * i + 2] * s.ub[3 * i + 2]);
                    }
                }
                let mut first: Option<Residuals> = None;
                let mut n = 0usize;
                let mut done = false;
                while n < T.inner {
                    crate::gtrec::iter_start();
                let res = s.iterate();
                crate::gtrec::iter_end();
                    history.push(res);
                    if !watch.iteration(s.it, &res) { done = true; s.it += 1; break; }
                    let Some(f0) = first else { first = Some(res); n += 1; s.it += 1; continue; };
                    let big = |r: &Residuals| jmax(jmax(r.u, r.v), r.w);
                    let bf = big(&f0);
                    let fm = f0.mass;
                    if big(&res) <= T.inner_drop * (if bf != 0.0 && !bf.is_nan() { bf } else { 1.0 }) && res.mass <= T.inner_drop * (if fm != 0.0 && !fm.is_nan() { fm } else { 1.0 }) { n += 1; s.it += 1; break; }
                    n += 1; s.it += 1;
                }
                if n >= T.inner { converged = false; }
                for q in 0..3 { let un = s.Un[q].clone(); s.Um[q].copy_from_slice(&un); s.Un[q].copy_from_slice(&s.U[q]); }
                let fnn = s.Fn.clone(); s.Fm.copy_from_slice(&fnn); s.Fn.copy_from_slice(&s.flux);
                s.tr = Some((T.dt, false));
                if let Some(e) = s.energy.as_mut() { if let Some(tl) = e.time.as_mut() { tl.next(&e.T); } }
                if let Some(t) = s.sst.as_mut() { if let Some(tl) = t.time.as_mut() { tl[0].next(&t.k); tl[1].next(&t.om); } }
                if done { break; }
                if let Some(mo) = mon.as_mut() { if !mo.step(pb, [&s.U[0], &s.U[1], &s.U[2]], &s.p, &s.muW, &s.bflux, st + 1, (st + 1) as f64 * T.dt, n, T.inner, T.steps) { break; } }
                if !watch.step(st + 1, (st + 1) as f64 * T.dt, n) { break; }
            }
        }
    }
    let heat = s.energy.as_ref().map(|e| e.result(m, &s.kind, &s.bflux, &s.muB, &s.muW, bc.len()));
    let (mut k, mut omega, mut mut_, mut yPlus) = (None, None, None, None);
    if let Some(t) = s.sst.take() {
        let mut yp = vec![0.0; nc];
        for e in 0..t.wcell.len() { let c = t.wcell[e] as usize; yp[c] = jmax(yp[c], t.utau[e] * t.wy[e] * rho / mu); }
        k = Some(t.k); omega = Some(t.om); mut_ = Some(t.mut_); yPlus = Some(yp);
    }
    if let Some((_, v)) = s.prof.as_ref() {
        let tot: f64 = v.iter().map(|x| x.1).sum();
        for (n, t) in v { eprintln!("{:>26} {:8.3} s {:5.1} %", n, t, 100.0 * t / tot); }
        eprintln!("{:>26} {:8.3} s over {} iterations", "total", tot, s.it);
        eprintln!("cg steps {:?}", s.cgSteps);
    }
    if let Some(m) = s.team.times.as_ref() {
        let names = crate::team::op_names();
        let mut v: Vec<_> = m.iter().map(|(a, t)| (names.iter().find(|x| x.0 == *a).map(|x| x.1).unwrap_or("?"), *t)).collect();
        v.sort_by(|a, b| b.1 .0.partial_cmp(&a.1 .0).unwrap());
        let tot: f64 = v.iter().map(|x| x.1 .0).sum();
        for (n, (t, c, sz)) in &v { eprintln!("op {:>14} {:8.3} s {:8} runs  n {}", n, t, c, sz); }
        eprintln!("op total {:.3} s", tot);
    }
    let S { U, p, flux, bflux, muW, muB, it, .. } = s;
    let [u, v, ww] = U;
    (FlowResult { u, v, w: ww, p, flux, bflux, iterations: it, converged, history, muW, muB, k, omega, mut_, yPlus, heat, monitor: mon.map(|m| m.res), card: note }, redo)
}

fn f3(v: &serde_json::Value) -> [f64; 3] { [v[0].as_f64().unwrap_or(0.0), v[1].as_f64().unwrap_or(0.0), v[2].as_f64().unwrap_or(0.0)] }

/// A problem and its settings from the page's block (src/flow/native.ts `flowBlock`).
fn block_mesh(bk: &Block) -> Result<Mesh, String> {
    let hm = &bk.head["mesh"];
    let n = |k: &str| hm[k].as_u64().unwrap_or(0) as usize;
    let mesh = Mesh {
        nc: n("nc"), nf: n("nf"), nb: n("nb"), nagg: n("nagg"),
        two: [hm["two"][0].as_bool().unwrap_or(false), hm["two"][1].as_bool().unwrap_or(false), hm["two"][2].as_bool().unwrap_or(false)],
        cx: bk.f64s("cx")?, cs: bk.f64s("cs")?, level: bk.u8s("level")?, vol: bk.f64s("vol")?, share: bk.f64s("share")?,
        fo: bk.i32s("fo")?, fnb: bk.i32s("fn")?, fa: bk.u8s("fa")?, fA: bk.f64s("fA")?, fd: bk.f64s("fd")?, fw: bk.f64s("fw")?,
        fro: bk.f64s("fro")?, frn: bk.f64s("frn")?, fskew: bk.u8s("fskew")?, skew: bk.i32s("skew")?, skewAt: bk.i32s("skewAt")?,
        bcell: bk.i32s("bcell")?, bpatch: bk.i32s("bpatch")?, baxis: bk.u8s("baxis")?, bsign: bk.i8s("bsign")?, bA: bk.f64s("bA")?, bd: bk.f64s("bd")?, bx: bk.f64s("bx")?, bn: bk.f64s("bn")?, bopp: bk.u8s("bopp")?,
        wallA: bk.f64s("wallA")?, wallN: bk.f64s("wallN")?, wallD: bk.f64s("wallD")?, wallT: bk.f64s("wallT")?, fluidC: bk.f64s("fluidC")?,
        wallP: bk.i32s("wallP")?, wallR: bk.f64s("wallR")?, wallH: bk.f64s("wallH")?,
        ptr: bk.i32s("ptr")?, adj: bk.i32s("adj")?, fso: bk.i32s("fso")?, fsn: bk.i32s("fsn")?, agg: bk.i32s("agg")?,
    };
    let (nc, nf, nb) = (mesh.nc, mesh.nf, mesh.nb);
    let chk = |ok: bool, what: &str| if ok { Ok(()) } else { Err(format!("E-FL-NATIVE: {what}")) };
    chk(mesh.cx.len() == 3 * nc && mesh.vol.len() == nc && mesh.ptr.len() == nc + 1 && mesh.fo.len() == nf && mesh.bcell.len() == nb && mesh.agg.len() == nc, "mesh sizes")?;
    chk(mesh.fo.iter().chain(mesh.fnb.iter()).chain(mesh.bcell.iter()).all(|&c| c >= 0 && (c as usize) < nc), "cell numbers")?;
    let nl = mesh.ptr[nc] as usize;
    chk(mesh.adj.len() == nl && mesh.fso.iter().chain(mesh.fsn.iter()).all(|&k| k >= 0 && (k as usize) < nl), "links")?;
    chk(mesh.adj.iter().all(|&c| c >= 0 && (c as usize) < nc) && mesh.wallP.iter().all(|&c| c >= -1 && c < nc as i32), "link cells")?;
    chk(mesh.skew.iter().all(|&f| f >= 0 && (f as usize) < nf) && mesh.skewAt.iter().all(|&k| k >= 0 && (k as usize) <= mesh.skew.len()), "skew faces")?;
    chk(mesh.fa.iter().all(|&x| x < 3) && mesh.baxis.iter().all(|&x| x < 4), "axes")?;
    chk(mesh.agg.iter().all(|&g| g >= -1 && g < mesh.nagg as i32), "blocks")?;
    Ok(mesh)
}

pub fn read_problem(bk: &Block) -> Result<(Problem, Settings), String> { read_problem_with(bk, None) }

/// `read_problem` with the grid kept in the shell (`stored`, the page sent only its id) instead of the block's arrays.
pub fn read_problem_with(bk: &Block, stored: Option<std::sync::Arc<Mesh>>) -> Result<(Problem, Settings), String> {
    let h = &bk.head;
    let chk = |ok: bool, what: &str| if ok { Ok(()) } else { Err(format!("E-FL-NATIVE: {what}")) };
    let mesh = match stored { Some(m) => m, None => std::sync::Arc::new(block_mesh(bk)?) };
    let (nc, nb) = (mesh.nc, mesh.nb);
    let mut bc = Vec::new();
    for c in h["bc"].as_array().ok_or("E-FL-NATIVE: bc")? {
        let kind = match c["kind"].as_str().unwrap_or("") { "wall" => 1, "inlet" => 2, "outlet" => 3, _ => 0 };
        let entry = match c["entry"].as_str().unwrap_or("") { "total" => 1, "even" => 2, _ => 0 };
        let j = &c["jump"];
        let jump = if let Some(fan) = j["fan"].as_array() {
            Some(Jump::Fan { curve: fan.iter().map(|r| [r[0].as_f64().unwrap_or(0.0), r[1].as_f64().unwrap_or(0.0)]).collect(), dir: j["dir"].as_f64().unwrap_or(1.0) })
        } else if let Some(k) = j["vent"].as_f64() { Some(Jump::Vent { k, rho: j["rho"].as_f64().unwrap_or(0.0), a: j["a"].as_f64().unwrap_or(1.0) }) } else { None };
        bc.push(Bc { kind, p: c["p"].as_f64().unwrap_or(0.0), jump, slope: c["slope"].as_f64(), entry });
    }
    chk(mesh.bpatch.iter().all(|&k| k >= 0 && (k as usize) < bc.len()), "patches")?;
    let porous = if bk.has("porousA") { Some((bk.f64s("porousA")?, bk.f64s("porousB")?)) } else { None };
    let frames = if bk.has("frameCell") {
        let list: Vec<Frame> = h["frames"].as_array().map(|l| l.iter().map(|f| Frame { omega: f3(&f["omega"]), origin: f3(&f["origin"]) }).collect()).unwrap_or_default();
        let cell = bk.u8s("frameCell")?;
        chk(cell.len() == nc && cell.iter().all(|&k| (k as usize) <= list.len()), "frames")?;
        Some((cell, list))
    } else { None };
    let wallVel = if bk.has("wallVel") { Some(bk.f64s("wallVel")?) } else { None };
    let ub = bk.f64s("ub")?;
    chk(ub.len() == 3 * nb, "ub")?;
    let turbulence = if h["turbulence"].is_object() {
        let t = &h["turbulence"];
        Some(Turbulence { intensity: t["intensity"].as_f64(), ratio: t["ratio"].as_f64(), speed: t["speed"].as_f64(), alpha: t["alpha"].as_f64(), band: t["band"].as_f64(), link: t["link"].as_f64(), kwall: t["kwall"].as_bool().unwrap_or(false), even: t["even"].as_f64(), pgrad: t["pgrad"].as_bool().unwrap_or(false) })
    } else { None };
    let heat = if h["heat"].is_object() {
        let e = &h["heat"];
        let hb = match e["bc"].as_array() {
            Some(l) => l.iter().map(|c| match c["kind"].as_str().unwrap_or("") {
                "temp" => HeatBc::Temp(c["T"].as_f64().unwrap_or(0.0)), "flux" => HeatBc::Flux(c["q"].as_f64().unwrap_or(0.0)), "open" => HeatBc::Open, _ => HeatBc::None,
            }).collect(),
            None => vec![HeatBc::None; bc.len()],
        };
        chk(hb.len() == bc.len(), "heat bc")?;
        let wallT = if bk.has("heatWallT") { Some(bk.f64s("heatWallT")?) } else { None };
        let wallQ = if bk.has("heatWallQ") { Some(bk.f64s("heatWallQ")?) } else { None };
        chk(wallT.as_ref().map_or(true, |v| v.len() == nc) && wallQ.as_ref().map_or(true, |v| v.len() == nc), "heat walls")?;
        let g = e["g"].as_array().map(|_| f3(&e["g"]));
        Some(FlowHeat { cp: e["cp"].as_f64().unwrap_or(1.0), k: e["k"].as_f64().unwrap_or(0.0), prt: e["prt"].as_f64(), t0: e["t0"].as_f64().unwrap_or(0.0),
            beta: e["beta"].as_f64(), g, bc: hb, wallT, wallQ, alpha: e["alpha"].as_f64(), sweeps: e["sweeps"].as_u64().map(|x| x as usize) })
    } else { None };
    let pbm = Problem { mesh, rho: h["rho"].as_f64().unwrap_or(1.0), mu: h["mu"].as_f64().unwrap_or(1.0), bc, ub, porous, frames, wallVel, turbulence, heat };
    let st = &h["settings"];
    let d = Settings::default();
    let fv = |k: &str, x: f64| st[k].as_f64().unwrap_or(x);
    let bv = |k: &str, x: bool| st[k].as_bool().unwrap_or(x);
    let start = if bk.has("startU") { Some(Start { u: bk.f64s("startU")?, v: bk.f64s("startV")?, w: bk.f64s("startW")?, p: bk.f64s("startP")?, flux: if bk.has("startFlux") { Some(bk.f64s("startFlux")?) } else { None },
        k: if bk.has("startK") { Some(bk.f64s("startK")?) } else { None }, omega: if bk.has("startOmega") { Some(bk.f64s("startOmega")?) } else { None },
        mut_: if bk.has("startMut") { Some(bk.f64s("startMut")?) } else { None } }) } else { None };
    let transient = if st["transient"].is_object() {
        let t = &st["transient"];
        Some(Transient { dt: t["dt"].as_f64().unwrap_or(0.0), steps: t["steps"].as_u64().unwrap_or(0) as usize, inner: t["inner"].as_u64().unwrap_or(20) as usize, inner_drop: t["innerDrop"].as_f64().unwrap_or(1e-3),
            scale: if bk.has("scale") { Some(bk.f64s("scale")?) } else { None } })
    } else { None };
    if let Some(t) = transient.as_ref() { if let Some(sc) = t.scale.as_ref() { chk(sc.len() == t.steps * pbm.bc.len(), "scale")?; } }
    if bv("cutLsq", false) { return Err("E-FL-NATIVE: cutLsq is not native yet".into()); }
    let set = Settings {
        alphaU: fv("alphaU", d.alphaU), iterations: st["iterations"].as_u64().map_or(d.iterations, |x| x as usize), tol: fv("tol", d.tol), blend: fv("blend", d.blend),
        sweeps: st["sweeps"].as_u64().map_or(d.sweeps, |x| x as usize), limit: bv("limit", true), start, pTol: fv("pTol", d.pTol), wallGradient: bv("wallGradient", false),
        freeWalls: st["freeWalls"].as_bool(), hold: fv("hold", d.hold), sliver: fv("sliver", 0.0), nearSlivers: bv("nearSlivers", false), porousPlain: bv("porousPlain", false),
        inertia: fv("inertia", 0.0), probe: bv("probe", true), transient,
        monitor: if st["monitor"].is_object() {
            Some(crate::monitor::read_monitor(&st["monitor"], &bk.f64s("monReal")?, if bk.has("monOwner") { Some(bk.i32s("monOwner")?) } else { None }, pbm.mesh.nc)?)
        } else { None },
        card: st["card"].as_str().map(String::from),
    };
    Ok((pbm, set))
}
