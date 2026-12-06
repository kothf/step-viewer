//! src/flow/energy.ts natively: the temperature carried by the flow, its conduction, buoyancy and the heat flows of
//! the result. Serial loops in the TypeScript's order of operations, so the numbers are the page's to the last bit;
//! the gradient is the solver's (solve.rs makes it into `gT` before `step`).

use crate::jmax;
use crate::solve::Mesh;
use crate::sst::TimeLevels;

/// energy.ts `HeatBc` (None = nothing crosses by conduction).
#[derive(Clone, Copy)]
pub enum HeatBc { None, Temp(f64), Flux(f64), Open }

/// energy.ts `FlowHeat`.
#[derive(Clone)]
pub struct FlowHeat {
    pub cp: f64, pub k: f64, pub prt: Option<f64>, pub t0: f64,
    pub beta: Option<f64>, pub g: Option<[f64; 3]>,
    pub bc: Vec<HeatBc>,
    pub wallT: Option<Vec<f64>>, pub wallQ: Option<Vec<f64>>,
    pub alpha: Option<f64>, pub sweeps: Option<usize>,
}

/// energy.ts `HeatResult`.
pub struct HeatResult { pub T: Vec<f64>, pub patch: Vec<f64>, pub walls: f64, pub wq: Vec<f64>, pub wt: Vec<f64> }

const WHOLE: f64 = 0.999;

pub struct Energy {
    pub T: Vec<f64>, pub gT: Vec<f64>, pub fix: Vec<f64>,
    aP: Vec<f64>, aN: Vec<f64>, b: Vec<f64>,
    prt: f64, rf: f64, rho: f64, mu: f64,
    pub time: Option<TimeLevels>,
    pub h: FlowHeat,
}

impl Energy {
    pub fn new(m: &Mesh, h: FlowHeat, rho: f64, mu: f64, kind: &[u8]) -> Energy {
        let (nc, nb) = (m.nc, m.nb);
        let mut fix = vec![f64::NAN; nb];
        for i in 0..nb {
            let c = h.bc.get(m.bpatch[i] as usize).copied().unwrap_or(HeatBc::None);
            if kind[i] == 2 { match c { HeatBc::Open => {}, HeatBc::Temp(t) => fix[i] = t, _ => fix[i] = h.t0 } }
            else if kind[i] == 1 { if let HeatBc::Temp(t) = c { fix[i] = t; } }
        }
        Energy {
            T: vec![h.t0; nc], gT: vec![0.0; 3 * nc], fix, aP: vec![0.0; nc], aN: vec![0.0; m.ptr[nc] as usize], b: vec![0.0; nc],
            prt: h.prt.unwrap_or(0.85), rf: 0.0, rho, mu, time: None, h,
        }
    }

    #[inline]
    fn cond(&self, mu_eff: f64) -> f64 { self.h.k + self.h.cp * jmax(0.0, mu_eff - self.mu) / self.prt }

    fn bc(&self, pa: usize) -> HeatBc { self.h.bc.get(pa).copied().unwrap_or(HeatBc::None) }

    /// One iteration (energy.ts `step` after its gradient); returns the scaled residual.
    pub fn step(&mut self, m: &Mesh, kind: &[u8], flux: &[f64], bflux: &[f64], muF: &[f64], muB: &[f64], muW: &[f64], blend: f64) -> f64 {
        let (nc, nf, nb) = (m.nc, m.nf, m.nb);
        let cp = self.h.cp;
        self.aP.fill(0.0);
        self.b.fill(0.0);
        for f in 0..nf {
            let (o, n, a) = (m.fo[f] as usize, m.fnb[f] as usize, m.fa[f] as usize);
            let F = cp * flux[f];
            let D = self.cond(muF[f]) * m.fA[f] / m.fd[f];
            let ao = D + jmax(-F, 0.0);
            let an = D + jmax(F, 0.0);
            self.aN[m.fso[f] as usize] = ao; self.aN[m.fsn[f] as usize] = an; self.aP[o] += ao; self.aP[n] += an;
            let g = &self.gT;
            let T = &self.T;
            let mut e = 0.0;
            if blend != 0.0 && !blend.is_nan() && m.share[o] >= WHOLE && m.share[n] >= WHOLE {
                let (up, dn, r) = if F >= 0.0 { (o, n, &m.fro) } else { (n, o, &m.frn) };
                let mut d = g[3 * up] * r[3 * f] + g[3 * up + 1] * r[3 * f + 1] + g[3 * up + 2] * r[3 * f + 2];
                let dv = T[dn] - T[up];
                d = if d * dv <= 0.0 { 0.0 } else if d.abs() > dv.abs() { dv } else { d };
                e = -(blend * F * d);
            }
            if m.fskew[f] != 0 {
                let (rn, ro) = (&m.frn, &m.fro);
                let tn = g[3 * n] * rn[3 * f] + g[3 * n + 1] * rn[3 * f + 1] + g[3 * n + 2] * rn[3 * f + 2] - g[3 * n + a] * rn[3 * f + a];
                let to = g[3 * o] * ro[3 * f] + g[3 * o + 1] * ro[3 * f + 1] + g[3 * o + 2] * ro[3 * f + 2] - g[3 * o + a] * ro[3 * f + a];
                e += D * (tn - to);
            }
            self.b[o] += e; self.b[n] -= e;
        }
        for i in 0..nb {
            let k = kind[i];
            let c = m.bcell[i] as usize;
            let F = cp * bflux[i];
            if k == 0 { continue; }
            if k == 3 { if F < 0.0 { self.aP[c] -= F; self.b[c] -= F * self.h.t0; } continue; }
            let tw = self.fix[i];
            if !tw.is_nan() {
                let kB = self.cond(muB[i]);
                let D = kB * m.bA[i] / m.bd[i];
                self.aP[c] += D; self.b[c] += D * tw;
                if k == 1 && m.bopp[i] != 0 && muB[i] <= 1.02 * self.mu {
                    let hh = 2.0 * m.bd[i];
                    self.b[c] += self.h.k * m.bA[i] * 2.0 * (2.0 * (tw - self.T[c]) - hh * m.bsign[i] as f64 * self.gT[3 * c + m.baxis[i] as usize]) / (3.0 * hh);
                }
                if F < 0.0 { self.aP[c] -= F; self.b[c] -= F * tw; }
            } else if let HeatBc::Flux(q) = self.bc(m.bpatch[i] as usize) { self.b[c] += q * m.bA[i]; }
        }
        if self.h.wallT.is_some() || self.h.wallQ.is_some() {
            for c in 0..nc {
                if m.wallA[c] == 0.0 { continue; }
                let tw = self.h.wallT.as_ref().map_or(f64::NAN, |w| w[c]);
                if !tw.is_nan() { let D = self.cond(muW[c]) * m.wallA[c] / m.wallD[c]; self.aP[c] += D; self.b[c] += D * tw; }
                else if let Some(wq) = self.h.wallQ.as_ref() { self.b[c] += wq[c] * m.wallA[c]; }
            }
        }
        if let Some(t) = self.time.as_ref() { let rc = self.rho * cp; t.term(|c| rc * m.vol[c], nc, &mut self.aP, &mut self.b); }
        let (ptr, adj) = (&m.ptr, &m.adj);
        let (aP, aN, b) = (&self.aP, &self.aN, &self.b);
        let T = &mut self.T;
        let mut res = 0.0;
        for c in 0..nc {
            let mut s = b[c] - aP[c] * T[c];
            for q in ptr[c] as usize..ptr[c + 1] as usize { s += aN[q] * T[adj[q] as usize]; }
            res += s.abs();
        }
        let al = self.h.alpha.unwrap_or(1.0);
        let sweeps = self.h.sweeps.unwrap_or(4);
        let mut one = |c: usize| {
            if !(aP[c] > 0.0) { return; }
            let mut s = b[c];
            for q in ptr[c] as usize..ptr[c + 1] as usize { s += aN[q] * T[adj[q] as usize]; }
            T[c] += al * (s / aP[c] - T[c]);
        };
        for _ in 0..sweeps {
            for c in 0..nc { one(c); }
            for c in (0..nc).rev() { one(c); }
        }
        if res > self.rf { self.rf = res; }
        if self.rf != 0.0 { res / self.rf } else { 0.0 }
    }

    /// Adds the buoyancy force to the momentum's right-hand sides.
    pub fn buoyancy(&self, m: &Mesh, b: &mut [Vec<f64>; 3]) {
        let (Some(beta), Some(g)) = (self.h.beta, self.h.g) else { return };
        if beta == 0.0 || beta.is_nan() { return; }
        let k = -self.rho * beta;
        for c in 0..m.nc {
            let s = k * (self.T[c] - self.h.t0) * m.vol[c];
            b[0][c] += s * g[0]; b[1][c] += s * g[1]; b[2][c] += s * g[2];
        }
    }

    /// The heat flows of the settled field.
    pub fn result(&self, m: &Mesh, kind: &[u8], bflux: &[f64], muB: &[f64], muW: &[f64], patches: usize) -> HeatResult {
        let T = &self.T;
        let (cp, t0) = (self.h.cp, self.h.t0);
        let mut patch = vec![0.0; patches];
        for i in 0..m.nb {
            let k = kind[i];
            let c = m.bcell[i] as usize;
            let F = cp * bflux[i];
            let pa = m.bpatch[i] as usize;
            if k == 0 { continue; }
            let tw = self.fix[i];
            if k == 3 { patch[pa] -= F * ((if F > 0.0 { T[c] } else { t0 }) - t0); continue; }
            if !tw.is_nan() {
                patch[pa] += self.cond(muB[i]) * m.bA[i] / m.bd[i] * (tw - T[c]);
                if k == 1 && m.bopp[i] != 0 && muB[i] <= 1.02 * self.mu {
                    let hh = 2.0 * m.bd[i];
                    patch[pa] += self.h.k * m.bA[i] * 2.0 * (2.0 * (tw - T[c]) - hh * m.bsign[i] as f64 * self.gT[3 * c + m.baxis[i] as usize]) / (3.0 * hh);
                }
                patch[pa] -= F * (tw - t0);
            } else {
                if let HeatBc::Flux(q) = self.bc(pa) { patch[pa] += q * m.bA[i]; }
                patch[pa] -= F * (T[c] - t0);
            }
        }
        let mut walls = 0.0;
        let mut wq = vec![f64::NAN; m.nc];
        let mut wt = vec![f64::NAN; m.nc];
        if self.h.wallT.is_some() || self.h.wallQ.is_some() {
            for c in 0..m.nc {
                if m.wallA[c] == 0.0 { continue; }
                let tw = self.h.wallT.as_ref().map_or(f64::NAN, |w| w[c]);
                let kc = self.cond(muW[c]);
                if !tw.is_nan() { let q = kc / m.wallD[c] * (tw - T[c]); walls += q * m.wallA[c]; wq[c] = q; wt[c] = tw; }
                else if let Some(wQ) = self.h.wallQ.as_ref() { walls += wQ[c] * m.wallA[c]; wq[c] = wQ[c]; wt[c] = T[c] + wQ[c] * m.wallD[c] / kc; }
            }
        }
        HeatResult { T: T.clone(), patch, walls, wq, wt }
    }
}
