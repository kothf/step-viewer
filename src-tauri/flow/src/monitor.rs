//! solve.ts `FlowMonitor`: what the wind tunnel and runs in time read while the solve goes on (wall loads every few
//! iterations, the runaway and steady stops, per-step loads, flows at the openings and field frames), as data, so the
//! desktop shell's solver can do it too. Same sums in the same order as solve.ts `wallLoads` / `watchIteration` /
//! `watchStep`, so the numbers are the page's bit for bit.
use crate::solve::{gradient, Mesh, Problem, Residuals};
use crate::{hypot3, jmax};

pub struct MonLoads { pub every: usize, pub keep: usize, pub about: [f64; 3], pub probe: bool, pub owner: Option<Vec<i32>>, pub parts: usize, pub sym: i64 }
pub struct MonSteady { pub tol: f64, pub rel: f64, pub rel_mean: f64 }
#[derive(Default)]
pub struct Monitor {
    pub loads: Option<MonLoads>,
    /// After this many iterations, more than `factor` × the first three's worst = away.
    pub runaway: Option<(usize, f64)>,
    pub steady: Option<MonSteady>,
    /// Openings 6.. count and the pressure the solve is about.
    pub openings: Option<(usize, f64)>,
    /// A frame every this many steps (0 = none).
    pub frames: usize,
}

#[derive(Default)]
pub struct MonResult {
    pub at: Vec<usize>, pub loads: Vec<Vec<f64>>, pub stop: u8, pub worst: f64, pub hard: usize,
    pub times: Vec<f64>, pub step_loads: Vec<Vec<f64>>, pub open: Vec<Vec<f64>>,
    pub ft: Vec<f64>, pub fu: Vec<Vec<f32>>, pub fv: Vec<Vec<f32>>, pub fw: Vec<Vec<f32>>, pub fp: Vec<Vec<f32>>,
}
pub const STOP_AWAY: u8 = 1;
pub const STOP_STEADY: u8 = 2;

/// solve.ts `wallLoads` (no `only`, no wall spin): 9 numbers (pressure, friction, moment) for the whole model, then
/// per part when `owner` is given.
pub fn wall_loads(pb: &Problem, U: [&[f64]; 3], p: &[f64], muW: &[f64], about: [f64; 3], probed: bool, owner: Option<(&[i32], usize)>) -> Vec<[f64; 9]> {
    let m: &Mesh = &pb.mesh;
    let nc = m.nc;
    let mut gp = vec![0.0; 3 * nc];
    gradient(m, p, None, None, &mut gp);
    let probe = probed && pb.turbulence.is_none();
    let mut gu = [Vec::new(), Vec::new(), Vec::new()];
    if probe { for a in 0..3 { gu[a] = vec![0.0; 3 * nc]; gradient(m, U[a], None, None, &mut gu[a]); } }
    let mut all = [0.0f64; 9];
    let mut parts = vec![[0.0f64; 9]; owner.map_or(0, |o| o.1)];
    let mut f = [0.0; 3];
    let mut x = [0.0; 3];
    for c in 0..nc {
        let A = m.wallA[c];
        if A == 0.0 || A.is_nan() { continue; }
        let d = m.wallD[c];
        let n = [m.wallN[3 * c], m.wallN[3 * c + 1], m.wallN[3 * c + 2]];
        let pw = p[c] + d * (gp[3 * c] * n[0] + gp[3 * c + 1] * n[1] + gp[3 * c + 2] * n[2]);
        let pc = if probe { m.wallP[c] } else { -1 };
        let part = owner.and_then(|(o, _)| if o[c] >= 0 { Some(o[c] as usize) } else { None });
        for a in 0..3 {
            let uw = pb.wallVel.as_ref().map_or(0.0, |v| v[3 * c + a]);
            let mut u = (U[a][c] - uw) / d;
            if pc >= 0 {
                let g = &gu[a];
                let q = pc as usize;
                let v = U[a][q] + g[3 * q] * m.wallR[3 * c] + g[3 * q + 1] * m.wallR[3 * c + 1] + g[3 * q + 2] * m.wallR[3 * c + 2];
                u = (v - uw) / m.wallH[c];
            }
            let fp = pw * A * n[a];
            let fv = muW[c] * A * u;
            all[a] += fp; all[3 + a] += fv; f[a] = fp + fv;
            if let Some(k) = part { parts[k][a] += fp; parts[k][3 + a] += fv; }
            x[a] = m.fluidC[3 * c + a] + m.wallT[c] * m.wallN[3 * c + a] - about[a];
        }
        let m0 = x[1] * f[2] - x[2] * f[1];
        let m1 = x[2] * f[0] - x[0] * f[2];
        let m2 = x[0] * f[1] - x[1] * f[0];
        all[6] += m0; all[7] += m1; all[8] += m2;
        if let Some(k) = part { parts[k][6] += m0; parts[k][7] += m1; parts[k][8] += m2; }
    }
    let mut out = vec![all];
    out.extend(parts);
    out
}

/// solve.ts `readingsSteady`.
pub fn readings_steady(seen: &[Vec<f64>], keep: usize, rel: f64) -> bool {
    if seen.len() < keep { return false; }
    let h = seen.len() >> 1;
    let (mut a, mut b) = ([0.0; 3], [0.0; 3]);
    for (i, x) in seen.iter().enumerate() {
        let n = if i < h { h } else { seen.len() - h } as f64;
        let t = if i < h { &mut a } else { &mut b };
        for q in 0..3 { t[q] += (x[q] + x[3 + q]) / n; }
    }
    let size = hypot3(b[0], b[1], b[2]);
    let d = hypot3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    size > 0.0 && d <= rel * size
}

pub struct Mon<'a> { pub cfg: &'a Monitor, pub res: MonResult, first: f64 }

impl<'a> Mon<'a> {
    pub fn new(cfg: &'a Monitor) -> Mon<'a> { Mon { cfg, res: MonResult::default(), first: 0.0 } }

    fn read(&self, pb: &Problem, U: [&[f64]; 3], p: &[f64], muW: &[f64]) -> Vec<f64> {
        let L = self.cfg.loads.as_ref().unwrap();
        let sym = L.sym;
        let mut ls = wall_loads(pb, U, p, muW, L.about, L.probe, L.owner.as_deref().filter(|_| L.parts > 0).map(|o| (o, L.parts)));
        ls.resize(1 + L.parts, [0.0; 9]);
        let mut out = Vec::with_capacity(9 * ls.len());
        for l in &ls {
            for k in 0..2 { for a in 0..3 { let v = l[3 * k + a]; out.push(if sym < 0 { v } else if a as i64 == sym { 0.0 } else { 2.0 * v }); } }
            for a in 0..3 { let v = l[6 + a]; out.push(if sym < 0 { v } else if a as i64 == sym { 2.0 * v } else { 0.0 }); }
        }
        out
    }

    /// After a steady iteration: false = stop.
    pub fn iteration(&mut self, pb: &Problem, U: [&[f64]; 3], p: &[f64], muW: &[f64], it: usize, r: &Residuals) -> bool {
        let w = jmax(jmax(jmax(r.u, r.v), r.w), r.mass);
        if it < 3 { self.first = jmax(self.first, w); }
        if let Some((after, factor)) = self.cfg.runaway {
            if !w.is_finite() || (it >= after && w > factor * self.first) { self.res.stop = STOP_AWAY; self.res.worst = w; return false; }
        }
        let Some(L) = self.cfg.loads.as_ref() else { return true };
        let (every, keep) = (L.every, L.keep);
        if it % every == every - 1 {
            let x = self.read(pb, U, p, muW);
            self.res.loads.push(x); self.res.at.push(it + 1);
            if self.res.loads.len() > keep { self.res.loads.remove(0); self.res.at.remove(0); }
            if let Some(s) = self.cfg.steady.as_ref() {
                let rel = if w < s.tol { s.rel } else { s.rel_mean };
                if readings_steady(&self.res.loads, keep, rel) { self.res.stop = STOP_STEADY; self.res.worst = w; return false; }
            }
        }
        true
    }

    /// After a time step: false = stop.
    pub fn step(&mut self, pb: &Problem, U: [&[f64]; 3], p: &[f64], muW: &[f64], bflux: &[f64], k: usize, t: f64, n: usize, inner: usize, steps: usize) -> bool {
        if !U[0][0].is_finite() || !p[0].is_finite() { self.res.stop = STOP_AWAY; return false; }
        if n >= inner { self.res.hard += 1; }
        self.res.times.push(t);
        if self.cfg.loads.is_some() { let x = self.read(pb, U, p, muW); self.res.step_loads.push(x); }
        if let Some((no, pRef)) = self.cfg.openings {
            let m = &pb.mesh;
            let (mut q, mut pa, mut ar) = (vec![0.0; no], vec![0.0; no], vec![0.0; no]);
            for b in 0..m.nb {
                let i = m.bpatch[b] - 6;
                if i < 0 || i as usize >= no { continue; }
                let i = i as usize;
                q[i] -= bflux[b] / pb.rho; pa[i] += (p[m.bcell[b] as usize] + pRef) * m.bA[b]; ar[i] += m.bA[b];
            }
            let mut row = Vec::with_capacity(3 * no);
            for i in 0..no { row.push(q[i]); row.push(pa[i]); row.push(ar[i]); }
            self.res.open.push(row);
        }
        let fr = self.cfg.frames;
        if fr > 0 && (k % fr == 0 || k == steps) {
            self.res.ft.push(t);
            self.res.fu.push(U[0].iter().map(|&x| x as f32).collect());
            self.res.fv.push(U[1].iter().map(|&x| x as f32).collect());
            self.res.fw.push(U[2].iter().map(|&x| x as f32).collect());
            self.res.fp.push(p.iter().map(|&x| x as f32).collect());
        }
        true
    }
}

/// The monitor from a problem block's head (`settings.monitor`: loads {every, keep, probe, parts, sym}, runAfter,
/// steady, openings, frames) and its numbers in `monReal` (about ×3, pRef, runaway factor, steady tol, rel, relMean)
/// and `monOwner` (part of each cell).
pub fn read_monitor(h: &serde_json::Value, real: &[f64], owner: Option<Vec<i32>>, nc: usize) -> Result<Monitor, String> {
    if real.len() < 8 { return Err("E-FL-NATIVE: monitor numbers".into()); }
    let u = |v: &serde_json::Value| v.as_u64().map(|x| x as usize);
    let loads = if h["loads"].is_object() {
        let l = &h["loads"];
        let parts = u(&l["parts"]).unwrap_or(0);
        if let Some(o) = owner.as_ref() { if o.len() != nc || o.iter().any(|&k| k < -1 || k >= parts as i32) { return Err("E-FL-NATIVE: monitor owners".into()); } }
        let every = u(&l["every"]).unwrap_or(1).max(1);
        Some(MonLoads { every, keep: u(&l["keep"]).unwrap_or(1).max(1), about: [real[0], real[1], real[2]], probe: l["probe"].as_bool().unwrap_or(true), owner, parts, sym: l["sym"].as_i64().unwrap_or(-1) })
    } else { None };
    Ok(Monitor {
        loads,
        runaway: u(&h["runAfter"]).map(|a| (a, real[4])),
        steady: if h["steady"].as_bool().unwrap_or(false) { Some(MonSteady { tol: real[5], rel: real[6], rel_mean: real[7] }) } else { None },
        openings: u(&h["openings"]).map(|n| (n, real[3])),
        frames: u(&h["frames"]).unwrap_or(0),
    })
}
