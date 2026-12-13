//! The pressure solve as a fixed list of kernel launches for a graphics card (src/gpu.rs runs it, src/gpu.wgsl holds
//! the kernels): conjugate gradients preconditioned by the multigrid W-cycle of amg.rs with the Chebyshev smoother
//! of amg.ts (`Multigrid.smoother = "cheb"`), the coarsest level by its dense inverse. `run_f64` runs the same list
//! on the processor in f64: the reference the card's f32 answer is checked against.

use crate::amg::{DenseView, Multigrid, OVER_CORRECT};

/// Scalar slots (gpu.wgsl `S`).
pub const S_BN: usize = 0;
pub const S_RZ: usize = 1;
pub const S_DQ: usize = 2;
pub const S_AL: usize = 3;
pub const S_RN: usize = 4;
pub const S_RZ2: usize = 5;
pub const S_BE: usize = 6;
pub const S_SUM: usize = 7;
pub const S_DONE: usize = 8;
pub const S_IT: usize = 9;
pub const S_LEN: usize = 16;

/// Workgroups at most along one direction (WebGPU's guaranteed limit).
pub const MAX_GROUPS: u32 = 65535;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum K { Zero, Poly, Res, Restr, Prolong, Dense, CgStart, CgFirst, Mul, CgStep, Dotp, Sumv, Demean, CgDir, Reduce, Scal, Copyv }

impl K {
    pub const ALL: [K; 17] = [K::Zero, K::Poly, K::Res, K::Restr, K::Prolong, K::Dense, K::CgStart, K::CgFirst, K::Mul, K::CgStep, K::Dotp, K::Sumv, K::Demean, K::CgDir, K::Reduce, K::Scal, K::Copyv];
    /// The entry point's name in gpu.wgsl.
    pub fn entry(self) -> &'static str {
        match self {
            K::Zero => "zero", K::Poly => "poly", K::Res => "res", K::Restr => "restr", K::Prolong => "prolong", K::Dense => "dense",
            K::CgStart => "cgstart", K::CgFirst => "cgfirst", K::Mul => "mul", K::CgStep => "cgstep", K::Dotp => "dotp", K::Sumv => "sumv",
            K::Demean => "demean", K::CgDir => "cgdir", K::Reduce => "reduce", K::Scal => "scal", K::Copyv => "copyv",
        }
    }
    /// Kernels whose workgroups each write a part of a sum to P.
    pub fn partial(self) -> bool { matches!(self, K::CgStart | K::CgFirst | K::Mul | K::CgStep | K::Dotp | K::Sumv) }
}

/// One launch's parameters: item count, pool offsets, reals.
#[derive(Clone, Debug, Default)]
pub struct Prm { pub n: u32, pub o: [u32; 12], pub a: f64, pub c: f64, pub w: f64 }

impl Prm {
    /// The 256-byte uniform record (gpu.wgsl `Prm`): n, 12 offsets, then a, c, w as f32.
    pub fn words(&self) -> [u32; 64] {
        let mut q = [0u32; 64];
        q[0] = self.n;
        q[1..13].copy_from_slice(&self.o);
        q[13] = (self.a as f32).to_bits();
        q[14] = (self.c as f32).to_bits();
        q[15] = (self.w as f32).to_bits();
        q
    }
}

#[derive(Clone, Debug)]
pub struct Cmd { pub k: K, pub groups: u32, pub prm: usize }

/// What the card runs: pools, parameter records and the three command lists.
pub struct Plan {
    pub f: Vec<f64>, pub i: Vec<i32>, pub rec: Vec<Prm>,
    /// Once per solve, once per iteration (repeated until S_DONE), once at the end.
    pub pro: Vec<Cmd>, pub body: Vec<Cmd>, pub epi: Vec<Cmd>,
    pub n: usize, pub b_off: usize, pub x_off: usize,
    /// The first level's matrix was divided by `sa` (coarse levels and the dense inverse too).
    pub sa: f64,
    pub singular: bool,
    /// Rows with a diagonal (the demean count) and where the first level's diagonal sits.
    pub active: usize, pub diag_off: usize,
    /// Partial sums: the most parts one kernel writes.
    pub parts: usize,
    pub launches_per_it: usize,
    /// Where each level's values and diagonal sit (for `refill`), the dense inverse, the stop test's record.
    pub vals: Vec<(usize, usize)>, pub inv: Option<(usize, usize)>, pub tol_rec: usize, pub tol: f64,
}

/// The inverse of the coarsest level from its dense factor, times `sa`.
fn dense_inv(dv: &DenseView, sa: f64) -> Vec<f64> {
    let m = dv.act.len();
    let l = dv.l;
    let mut inv = vec![0.0f64; m * m];
    let mut y = vec![0.0f64; m];
    for c in 0..m {
        for i in 0..m {
            let mut v = if i == c { 1.0 } else { 0.0 };
            for k in 0..i { v -= l[i * m + k] * y[k]; }
            y[i] = v / l[i * m + i];
        }
        for i in (0..m).rev() {
            let mut v = y[i];
            for k in i + 1..m { v -= l[k * m + i] * y[k]; }
            y[i] = v / l[i * m + i];
        }
        for i in 0..m { inv[i * m + c] = y[i] * sa; }
    }
    inv
}

fn gi(n: usize) -> u32 { (n.div_ceil(256) as u32).clamp(1, MAX_GROUPS) }
fn gp(n: usize) -> u32 { (n.div_ceil(1024) as u32).clamp(1, MAX_GROUPS) }

struct Mat { ptr: u32, col: u32, val: u32, diag: u32, n: usize }
struct Lv { m: Mat, x: u32, x2: u32, b: u32, r: u32, d: u32, agg: u32, kp: u32, kids: u32 }

struct B { f: Vec<f64>, i: Vec<i32>, rec: Vec<Prm>, parts: usize }
impl B {
    fn fl(&mut self, v: &[f64]) -> u32 { let o = self.f.len() as u32; self.f.extend_from_slice(v); o }
    fn fz(&mut self, n: usize) -> u32 { let o = self.f.len() as u32; self.f.resize(self.f.len() + n.max(1), 0.0); o }
    fn il(&mut self, v: &[i32]) -> u32 { let o = self.i.len() as u32; self.i.extend_from_slice(v); if v.is_empty() { self.i.push(0); } o }
    fn cmd(&mut self, out: &mut Vec<Cmd>, k: K, n: usize, o: &[u32], a: f64, c: f64, w: f64) {
        let mut oo = [0u32; 12];
        oo[..o.len()].copy_from_slice(o);
        let groups = match k { K::Reduce | K::Scal => 1, _ if k.partial() => gp(n), _ => gi(n) };
        self.rec.push(Prm { n: n as u32, o: oo, a, c, w });
        out.push(Cmd { k, groups, prm: self.rec.len() - 1 });
        if k.partial() {
            self.parts = self.parts.max(groups as usize);
            self.rec.push(Prm { n: groups, o: { let mut z = [0u32; 12]; z[0] = slot_of(k, o); z }, ..Default::default() });
            out.push(Cmd { k: K::Reduce, groups: 1, prm: self.rec.len() - 1 });
        }
    }
}

// The slot a partial kernel's sum goes to is passed as an extra offset after its arrays (see `sum`).
fn slot_of(_k: K, o: &[u32]) -> u32 { o[o.len() - 1] }

/// Settings of the smoother (amg.ts statics).
#[derive(Clone, Copy, Debug)]
pub struct Smooth { pub degree: usize, pub hi: f64, pub range: f64, pub coarse_steps: usize }
impl Default for Smooth { fn default() -> Self { Smooth { degree: 2, hi: 2.0, range: 4.0, coarse_steps: 60 } } }

const VISITS: usize = 2;
const DEEP: usize = 5;

impl Plan {
    /// The list for `mg` (built on the first level's matrix), relative tolerance `tol`.
    pub fn new(mg: &Multigrid, singular: bool, tol: f64, sm: Smooth) -> Plan {
        let view = mg.view();
        let dense = mg.dense_view();
        let a0 = view[0].a;
        let n = a0.n;
        let sa = a0.diag.iter().fold(0.0f64, |m, &d| m.max(d.abs())).max(f64::MIN_POSITIVE);
        let mut b = B { f: Vec::new(), i: Vec::new(), rec: Vec::new(), parts: 1 };
        // CG vectors: r = level 0's b, z = level 0's x
        let (xo, r, z, d, q) = (b.fz(n), b.fz(n), b.fz(n), b.fz(n), b.fz(n));
        let bo = b.fz(n);
        let mut lv: Vec<Lv> = Vec::new();
        for (l, v) in view.iter().enumerate() {
            let a = v.a;
            let val: Vec<f64> = a.val.iter().map(|x| x / sa).collect();
            let dia: Vec<f64> = a.diag.iter().map(|x| x / sa).collect();
            let m = Mat { ptr: b.il(&a.ptr), col: b.il(&a.col), val: b.fl(&val), diag: b.fl(&dia), n: a.n };
            let (x, bb) = if l == 0 { (z, r) } else { (b.fz(a.n), b.fz(a.n)) };
            let (x2, rr, dd) = (b.fz(a.n), b.fz(a.n), b.fz(a.n));
            let agg = v.agg.map_or(0, |g| b.il(g));
            let kp = v.kp.map_or(0, |g| b.il(g));
            let kids = v.kids.map_or(0, |g| b.il(g));
            lv.push(Lv { m, x, x2, b: bb, r: rr, d: dd, agg, kp, kids });
        }
        // the coarsest level's inverse, f64 on the processor, times sa (the matrix was divided by it)
        let dn = dense.as_ref().map(|dv| {
            let act: Vec<i32> = dv.act.iter().map(|&a| a as i32).collect();
            (dv.act.len(), b.il(&act), b.fl(&dense_inv(dv, sa)))
        });
        let active = a0.diag.iter().filter(|&&d| d != 0.0).count();
        let cnt = 1.0 / active.max(1) as f64;
        let dia0 = lv[0].m.diag;
        let (lo, hi) = (sm.hi / sm.range, sm.hi);
        let (th, de) = ((hi + lo) / 2.0, (hi - lo) / 2.0);
        let s1 = th / de;

        let mut pro = Vec::new();
        let mut body = Vec::new();
        let mut epi = Vec::new();
        let sl = |s: usize| s as u32;
        // the preconditioner as launches (amg.ts `cycle` with Chebyshev steps); returns where x ended
        fn poly(b: &mut B, out: &mut Vec<Cmd>, lv: &Lv, cur: &mut bool, steps: usize, th: f64, de: f64, s1: f64) {
            let mut rho = 1.0 / s1;
            for k in 0..steps {
                let (a, c) = if k == 0 { (0.0, 1.0 / th) } else { let rn = 1.0 / (2.0 * s1 - rho); let a = rn * rho; let c = 2.0 * rn / de; rho = rn; (a, c) };
                let (x, xo) = if *cur { (lv.x2, lv.x) } else { (lv.x, lv.x2) };
                b.cmd(out, K::Poly, lv.m.n, &[lv.m.ptr, lv.m.col, lv.m.val, lv.m.diag, x, lv.b, lv.d, xo], a, c, 0.0);
                *cur = !*cur;
            }
        }
        #[allow(clippy::too_many_arguments)]
        fn cycle(b: &mut B, out: &mut Vec<Cmd>, lv: &[Lv], l: usize, dn: Option<(usize, u32, u32)>, sm: Smooth, th: f64, de: f64, s1: f64) -> u32 {
            let v = &lv[l];
            b.cmd(out, K::Zero, v.m.n, &[v.x], 0.0, 0.0, 0.0);
            let mut cur = false;
            if l == lv.len() - 1 {
                if let Some((m, act, inv)) = dn { b.cmd(out, K::Dense, m, &[act, inv, v.b, v.x], 0.0, 0.0, 0.0); }
                else { poly(b, out, v, &mut cur, sm.coarse_steps, th, de, s1); }
                return if cur { v.x2 } else { v.x };
            }
            let visits = if (1..=DEEP).contains(&l) { VISITS } else { 1 };
            let c = &lv[l + 1];
            for _ in 0..visits {
                poly(b, out, v, &mut cur, sm.degree, th, de, s1);
                let x = if cur { v.x2 } else { v.x };
                b.cmd(out, K::Res, v.m.n, &[v.m.ptr, v.m.col, v.m.val, v.m.diag, x, v.b, v.r], 0.0, 0.0, 0.0);
                b.cmd(out, K::Restr, c.m.n, &[v.kp, v.kids, v.r, c.b], 0.0, 0.0, 0.0);
                let cx = cycle(b, out, lv, l + 1, dn, sm, th, de, s1);
                b.cmd(out, K::Prolong, v.m.n, &[v.agg, x, cx], 0.0, 0.0, OVER_CORRECT);
                poly(b, out, v, &mut cur, sm.degree, th, de, s1);
            }
            if cur { v.x2 } else { v.x }
        }
        let apply = |b: &mut B, out: &mut Vec<Cmd>| {
            let e = cycle(b, out, &lv, 0, dn, sm, th, de, s1);
            if e != z { b.cmd(out, K::Copyv, n, &[e, z], 0.0, 0.0, 0.0); }
            if singular {
                b.cmd(out, K::Sumv, n, &[z, dia0, sl(S_SUM)], 0.0, 0.0, 0.0);
                b.cmd(out, K::Demean, n, &[z, dia0], 0.0, cnt, 0.0);
            }
        };
        b.cmd(&mut pro, K::Zero, n, &[xo], 0.0, 0.0, 0.0);
        b.cmd(&mut pro, K::CgStart, n, &[bo, r, sl(S_BN)], 0.0, 0.0, 0.0);
        b.cmd(&mut pro, K::Scal, 1, &[0], 0.0, 0.0, 0.0);
        apply(&mut b, &mut pro);
        b.cmd(&mut pro, K::CgFirst, n, &[z, d, r, sl(S_RZ)], 0.0, 0.0, 0.0);
        let m0 = &lv[0].m;
        b.cmd(&mut body, K::Mul, n, &[m0.ptr, m0.col, m0.val, m0.diag, d, q, sl(S_DQ)], 0.0, 0.0, 0.0);
        b.cmd(&mut body, K::Scal, 1, &[1], 0.0, 0.0, 0.0);
        b.cmd(&mut body, K::CgStep, n, &[xo, d, r, q, sl(S_RN)], 0.0, 0.0, 0.0);
        let tol_rec = b.rec.len();
        b.cmd(&mut body, K::Scal, 1, &[2], tol * tol, 0.0, 0.0);
        apply(&mut b, &mut body);
        b.cmd(&mut body, K::Dotp, n, &[r, z, sl(S_RZ2)], 0.0, 0.0, 0.0);
        b.cmd(&mut body, K::Scal, 1, &[3], 0.0, 0.0, 0.0);
        b.cmd(&mut body, K::CgDir, n, &[d, z], 0.0, 0.0, 0.0);
        if singular {
            b.cmd(&mut epi, K::Sumv, n, &[xo, dia0, sl(S_SUM)], 0.0, 0.0, 0.0);
            b.cmd(&mut epi, K::Demean, n, &[xo, dia0], 0.0, cnt, 0.0);
        }
        let launches_per_it = body.len();
        Plan { f: b.f, i: b.i, rec: b.rec, pro, body, epi, n, b_off: bo as usize, x_off: xo as usize, sa, singular, active, diag_off: dia0 as usize, parts: b.parts, launches_per_it,
            vals: lv.iter().map(|v| (v.m.val as usize, v.m.diag as usize)).collect(),
            inv: dn.map(|(m, _, o)| (o as usize, m)), tol_rec, tol }
    }

    /// New values of the same multigrid (after `Multigrid::refresh`) and tolerance: false when the structure
    /// changed (levels, the dense coarse solve), then make a new plan.
    pub fn refill(&mut self, mg: &Multigrid, tol: f64) -> bool {
        let view = mg.view();
        let dense = mg.dense_view();
        if view.len() != self.vals.len() || dense.as_ref().map(|d| d.act.len()) != self.inv.map(|i| i.1) { return false; }
        if view[0].a.diag.iter().filter(|&&d| d != 0.0).count() != self.active { return false; }
        let sa = view[0].a.diag.iter().fold(0.0f64, |m, &d| m.max(d.abs())).max(f64::MIN_POSITIVE);
        for (v, &(vo, dof)) in view.iter().zip(&self.vals) {
            for (k, x) in v.a.val.iter().enumerate() { self.f[vo + k] = x / sa; }
            for (k, x) in v.a.diag.iter().enumerate() { self.f[dof + k] = x / sa; }
        }
        if let (Some(dv), Some((o, m))) = (dense.as_ref(), self.inv) { self.f[o..o + m * m].copy_from_slice(&dense_inv(dv, sa)); }
        self.sa = sa;
        self.tol = tol;
        self.rec[self.tol_rec].a = tol * tol;
        true
    }

    /// The pieces of F that `refill` writes: (offset, length).
    pub fn value_ranges(&self, mg: &Multigrid) -> Vec<(usize, usize)> {
        let view = mg.view();
        let mut r: Vec<(usize, usize)> = view.iter().zip(&self.vals).flat_map(|(v, &(vo, d))| [(vo, v.a.val.len()), (d, v.a.n)]).collect();
        if let Some((o, m)) = self.inv { r.push((o, m * m)); }
        r
    }

    /// The right-hand side as the card wants it (singular: mean taken out; divided by its norm): returns the norm.
    pub fn scale_b(&self, b: &[f64], diag: &[f64]) -> (Vec<f64>, f64) {
        let mut v = b.to_vec();
        if self.singular {
            let (mut s, mut k) = (0.0f64, 0usize);
            for i in 0..v.len() { if diag[i] != 0.0 { s += v[i]; k += 1; } }
            s /= if k > 0 { k as f64 } else { 1.0 };
            for i in 0..v.len() { if diag[i] != 0.0 { v[i] -= s; } }
        }
        let bn = v.iter().map(|x| x * x).sum::<f64>().sqrt();
        if bn > 0.0 { for x in v.iter_mut() { *x /= bn; } }
        (v, bn)
    }

    /// The card's x back in the problem's units.
    pub fn unscale_x(&self, x: &mut [f64], bn: f64) { let f = bn / self.sa; for v in x.iter_mut() { *v *= f; } }
}

/// The plan run on the processor in f64 (one thread): the same launches in the same order.
pub struct Cpu { pub f: Vec<f64>, pub s: [f64; S_LEN], pub p: Vec<f64> }

impl Cpu {
    pub fn new(plan: &Plan) -> Cpu { Cpu { f: plan.f.clone(), s: [0.0; S_LEN], p: vec![0.0; plan.parts] } }

    pub fn run(&mut self, plan: &Plan, list: &[Cmd]) { for c in list { self.one(plan, c); } }

    /// A whole solve of `b` (already scaled): returns the iterations and x (scaled).
    pub fn solve(&mut self, plan: &Plan, b: &[f64], max_it: usize) -> (usize, Vec<f64>) {
        self.f[plan.b_off..plan.b_off + plan.n].copy_from_slice(b);
        self.run(plan, &plan.pro);
        let mut k = 0;
        while self.s[S_DONE] == 0.0 && k < max_it { self.run(plan, &plan.body); k += 1; }
        self.run(plan, &plan.epi);
        (self.s[S_IT] as usize, self.f[plan.x_off..plan.x_off + plan.n].to_vec())
    }

    fn one(&mut self, plan: &Plan, c: &Cmd) {
        let p = &plan.rec[c.prm];
        let n = p.n as usize;
        let o = |k: usize| p.o[k] as usize;
        let (f, ii, s) = (&mut self.f, &plan.i, &mut self.s);
        let row = |f: &Vec<f64>, i: usize, ptr: usize, col: usize, val: usize, x: usize| -> f64 {
            let mut t = 0.0;
            for k in ii[ptr + i] as usize..ii[ptr + i + 1] as usize { t += f[val + k] * f[x + ii[col + k] as usize]; }
            t
        };
        let mut sum = 0.0f64;
        match c.k {
            K::Zero => for i in 0..n { f[o(0) + i] = 0.0; },
            K::Poly => {
                let (ptr, col, val, dia, x, b, d, xo) = (o(0), o(1), o(2), o(3), o(4), o(5), o(6), o(7));
                for i in 0..n {
                    let g = f[dia + i];
                    if g == 0.0 { f[d + i] = 0.0; f[xo + i] = f[x + i]; continue; }
                    let sv = f[b + i] - g * f[x + i] - row(f, i, ptr, col, val, x);
                    let di = p.a * f[d + i] + p.c * (sv / g);
                    f[d + i] = di; f[xo + i] = f[x + i] + di;
                }
            }
            K::Res => {
                let (ptr, col, val, dia, x, b, r) = (o(0), o(1), o(2), o(3), o(4), o(5), o(6));
                for i in 0..n { f[r + i] = f[b + i] - f[dia + i] * f[x + i] - row(f, i, ptr, col, val, x); }
            }
            K::Restr => {
                let (kp, kids, r, cb) = (o(0), o(1), o(2), o(3));
                for j in 0..n { let mut t = 0.0; for k in ii[kp + j] as usize..ii[kp + j + 1] as usize { t += f[r + ii[kids + k] as usize]; } f[cb + j] = t; }
            }
            K::Prolong => {
                let (agg, x, cx) = (o(0), o(1), o(2));
                for i in 0..n { let a = ii[agg + i]; if a >= 0 { f[x + i] += p.w * f[cx + a as usize]; } }
            }
            K::Dense => {
                let (act, mi, b, x) = (o(0), o(1), o(2), o(3));
                let y: Vec<f64> = (0..n).map(|i| (0..n).map(|j| f[mi + i * n + j] * f[b + ii[act + j] as usize]).sum()).collect();
                for i in 0..n { f[x + ii[act + i] as usize] = y[i]; }
            }
            K::Copyv => for i in 0..n { f[o(1) + i] = f[o(0) + i]; },
            K::CgStart => for i in 0..n { let v = f[o(0) + i]; f[o(1) + i] = v; sum += v * v; },
            K::CgFirst => for i in 0..n { let v = f[o(0) + i]; f[o(1) + i] = v; sum += f[o(2) + i] * v; },
            K::Mul => {
                let (ptr, col, val, dia, d, q) = (o(0), o(1), o(2), o(3), o(4), o(5));
                for i in 0..n { let t = f[dia + i] * f[d + i] + row(f, i, ptr, col, val, d); f[q + i] = t; sum += f[d + i] * t; }
            }
            K::CgStep => {
                let (x, d, r, q, al) = (o(0), o(1), o(2), o(3), s[S_AL]);
                for i in 0..n { f[x + i] += al * f[d + i]; let v = f[r + i] - al * f[q + i]; f[r + i] = v; sum += v * v; }
            }
            K::Dotp => for i in 0..n { sum += f[o(0) + i] * f[o(1) + i]; },
            K::Sumv => for i in 0..n { if f[o(1) + i] != 0.0 { sum += f[o(0) + i]; } },
            K::Demean => { let m = s[S_SUM] * p.c; for i in 0..n { if f[o(1) + i] != 0.0 { f[o(0) + i] -= m; } } }
            K::CgDir => { let be = s[S_BE]; for i in 0..n { f[o(0) + i] = f[o(1) + i] + be * f[o(0) + i]; } }
            K::Reduce => { s[o(0)] = self.p[..n].iter().sum(); }
            K::Scal => scal(s, o(0), p.a),
        }
        if c.k.partial() { self.p.fill(0.0); self.p[0] = sum; }
    }
}

/// gpu.wgsl `scal`.
pub fn scal(s: &mut [f64; S_LEN], k: usize, a: f64) {
    match k {
        0 => { s[S_DONE] = if s[S_BN] == 0.0 { 1.0 } else { 0.0 }; s[S_IT] = 0.0; s[S_AL] = 0.0; s[S_BE] = 0.0; }
        1 => if s[S_DONE] == 0.0 && s[S_DQ] > 0.0 { s[S_AL] = s[S_RZ] / s[S_DQ]; } else { s[S_AL] = 0.0; s[S_DONE] = 1.0; },
        2 => if s[S_DONE] == 0.0 { s[S_IT] += 1.0; if s[S_RN] <= a * s[S_BN] { s[S_DONE] = 1.0; } },
        _ => if s[S_DONE] == 0.0 && s[S_RZ] != 0.0 { s[S_BE] = s[S_RZ2] / s[S_RZ]; s[S_RZ] = s[S_RZ2]; } else { s[S_BE] = 0.0; },
    }
}
