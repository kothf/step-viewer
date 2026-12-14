//! src/flow/amg.ts natively: aggregation multigrid as the preconditioner of conjugate gradients for the pressure
//! equation, every loop an op of the team (same numbers as the browser's, on any number of threads).

use crate::ops::*;
use crate::team::{Addr, Team};

/// A symmetric sparse matrix by rows: `diag` plus off-diagonal `col`/`val` in `ptr` ranges.
pub struct SparseSym { pub n: usize, pub ptr: Vec<i32>, pub col: Vec<i32>, pub val: Vec<f64>, pub diag: Vec<f64> }

/// amg.ts `colours`.
pub fn colours(n: usize, ptr: &[i32], col: &[i32], diag: &[f64], all: bool) -> (Vec<i32>, Vec<usize>) {
    let mut c_of = vec![-1i32; n];
    let mut cnt: Vec<usize> = Vec::new();
    let mut seen: Vec<i64> = Vec::new();
    for i in 0..n {
        if !all && diag[i] == 0.0 { continue; }
        for k in ptr[i] as usize..ptr[i + 1] as usize {
            let c = c_of[col[k] as usize];
            if c >= 0 { let c = c as usize; if seen.len() <= c { seen.resize(c + 1, -1); } seen[c] = i as i64; }
        }
        let mut c = 0usize;
        while c < seen.len() && seen[c] == i as i64 { c += 1; }
        c_of[i] = c as i32;
        if cnt.len() <= c { cnt.resize(c + 1, 0); }
        cnt[c] += 1;
    }
    let mut cp = vec![0usize];
    for c in 0..cnt.len() { let v = cp[c] + cnt[c]; cp.push(v); }
    let mut ord = vec![0i32; *cp.last().unwrap()];
    let mut at: Vec<usize> = cp[..cp.len() - 1].to_vec();
    for i in 0..n { if c_of[i] >= 0 { let c = c_of[i] as usize; ord[at[c]] = i as i32; at[c] += 1; } }
    (ord, cp)
}

fn coarse_map(a: &SparseSym, agg: &[i32], c: &SparseSym) -> Vec<i32> {
    let mut map = vec![-1i32; a.col.len()];
    for i in 0..a.n {
        let ii = agg[i];
        if ii < 0 { continue; }
        for k in a.ptr[i] as usize..a.ptr[i + 1] as usize {
            let j = agg[a.col[k] as usize];
            if j < 0 { continue; }
            if j == ii { map[k] = -2; continue; }
            let (mut lo, mut hi) = (c.ptr[ii as usize] as i64, c.ptr[ii as usize + 1] as i64 - 1);
            while lo < hi { let mid = (lo + hi) >> 1; if c.col[mid as usize] < j { lo = mid + 1; } else { hi = mid; } }
            map[k] = lo as i32;
        }
    }
    map
}

/// amg.ts `coarsen`: the sum of A over blocks.
pub fn coarsen(a: &SparseSym, agg: &[i32], nc: usize) -> SparseSym {
    let mut cnt = vec![0i32; nc + 1];
    for i in 0..a.n { if agg[i] >= 0 { cnt[agg[i] as usize + 1] += 1; } }
    for i in 0..nc { cnt[i + 1] += cnt[i]; }
    let mut rows = vec![0i32; cnt[nc] as usize];
    let mut at: Vec<i32> = cnt[..nc].to_vec();
    for i in 0..a.n { if agg[i] >= 0 { let g = agg[i] as usize; rows[at[g] as usize] = i as i32; at[g] += 1; } }
    let mut diag = vec![0.0f64; nc];
    let mut acc = vec![0.0f64; nc];
    let mut mark = vec![-1i32; nc];
    let mut touched: Vec<i32> = Vec::new();
    let mut ptr = vec![0i32; nc + 1];
    let mut col: Vec<i32> = Vec::with_capacity(a.col.len().max(16));
    let mut val: Vec<f64> = Vec::with_capacity(a.col.len().max(16));
    for ii in 0..nc {
        touched.clear();
        for r in cnt[ii] as usize..cnt[ii + 1] as usize {
            let i = rows[r] as usize;
            diag[ii] += a.diag[i];
            for k in a.ptr[i] as usize..a.ptr[i + 1] as usize {
                let j = agg[a.col[k] as usize];
                if j < 0 { continue; }
                if j as usize == ii { diag[ii] += a.val[k]; continue; }
                let j = j as usize;
                if mark[j] != ii as i32 { mark[j] = ii as i32; acc[j] = 0.0; touched.push(j as i32); }
                acc[j] += a.val[k];
            }
        }
        touched.sort_unstable();
        for &j in &touched { col.push(j); val.push(acc[j as usize]); }
        ptr[ii + 1] = col.len() as i32;
    }
    SparseSym { n: nc, ptr, col, val, diag }
}

/// amg.ts `pairAggregates`.
pub fn pair_aggregates(a: &SparseSym) -> (Vec<i32>, usize) {
    let mut agg = vec![-1i32; a.n];
    let mut n = 0usize;
    for i in 0..a.n {
        if agg[i] >= 0 || a.diag[i] == 0.0 { continue; }
        let (mut best, mut bv) = (-1i64, 0.0f64);
        for k in a.ptr[i] as usize..a.ptr[i + 1] as usize {
            let j = a.col[k] as usize;
            if agg[j] < 0 && j != i && -a.val[k] > bv { bv = -a.val[k]; best = j as i64; }
        }
        agg[i] = n as i32;
        if best >= 0 { agg[best as usize] = n as i32; }
        n += 1;
    }
    (agg, n)
}

struct Level {
    a: SparseSym, agg: Option<Vec<i32>>, x: Vec<f64>, b: Vec<f64>, r: Vec<f64>,
    map: Option<Vec<i32>>, kp: Option<Vec<i32>>, kids: Option<Vec<i32>>, ord: Vec<i32>, cp: Vec<usize>,
}

pub const OVER_CORRECT: f64 = 1.8;
const VISITS: usize = 2;
const DEEP: usize = 5;

/// The coarsest level's dense factor (amg.ts `dense`): rows `act`, lower triangle by rows in `l`.
struct Dense { act: Vec<usize>, l: Vec<f64>, y: Vec<f64> }

pub struct Multigrid { levels: Vec<Level>, work: Option<[Vec<f64>; 4]>, dense: Option<Dense> }

/// One level as another solver (the GPU one) needs it: the matrix and how it goes to the next level.
pub struct LevelView<'a> { pub a: &'a SparseSym, pub agg: Option<&'a [i32]>, pub kp: Option<&'a [i32]>, pub kids: Option<&'a [i32]> }

/// The coarsest level's dense factor: rows `act` of that level, lower triangle `l` (m × m by rows).
pub struct DenseView<'a> { pub act: &'a [usize], pub l: &'a [f64] }

impl Multigrid {
    /// Built on a copy of the first matrix's pattern; `blocks` = the first level's geometric blocks (or pairs).
    pub fn new(a0: &SparseSym, blocks: Option<(&[i32], usize)>) -> Multigrid {
        let min_size = 64;
        let mut levels: Vec<Level> = Vec::new();
        let mut cur = SparseSym { n: a0.n, ptr: a0.ptr.clone(), col: a0.col.clone(), val: a0.val.clone(), diag: a0.diag.clone() };
        let mut l = 0usize;
        loop {
            let (ord, cp) = colours(cur.n, &cur.ptr, &cur.col, &cur.diag, false);
            let n = cur.n;
            let mut lv = Level { a: cur, agg: None, x: vec![0.0; n], b: vec![0.0; n], r: vec![0.0; n], map: None, kp: None, kids: None, ord, cp };
            if n <= min_size || l > 20 { levels.push(lv); break; }
            let (agg, na) = match (l, blocks) {
                (0, Some((b, nb))) => (b.to_vec(), nb),
                _ => {
                    let (a1, n1) = pair_aggregates(&lv.a);
                    let c1 = coarsen(&lv.a, &a1, n1);
                    let (a2, n2) = pair_aggregates(&c1);
                    let agg: Vec<i32> = (0..n).map(|i| if a1[i] < 0 { -1 } else { a2[a1[i] as usize] }).collect();
                    (agg, n2)
                }
            };
            if na as f64 >= n as f64 * 0.9 { levels.push(lv); break; }
            let c = coarsen(&lv.a, &agg, na);
            lv.map = Some(coarse_map(&lv.a, &agg, &c));
            let mut kp = vec![0i32; na + 1];
            let mut kids = vec![0i32; n];
            for i in 0..n { if agg[i] >= 0 { kp[agg[i] as usize + 1] += 1; } }
            for i in 0..na { kp[i + 1] += kp[i]; }
            let mut at: Vec<i32> = kp[..na].to_vec();
            for i in 0..n { if agg[i] >= 0 { let g = agg[i] as usize; kids[at[g] as usize] = i as i32; at[g] += 1; } }
            lv.kp = Some(kp); lv.kids = Some(kids); lv.agg = Some(agg);
            levels.push(lv);
            cur = c;
            l += 1;
        }
        let mut m = Multigrid { levels, work: None, dense: None };
        m.factor_coarse();
        m
    }

    /// The levels, finest first.
    pub fn view(&self) -> Vec<LevelView<'_>> {
        self.levels.iter().map(|lv| LevelView { a: &lv.a, agg: lv.agg.as_deref(), kp: lv.kp.as_deref(), kids: lv.kids.as_deref() }).collect()
    }

    /// The coarsest level's factor, when it has one.
    pub fn dense_view(&self) -> Option<DenseView<'_>> { self.dense.as_ref().map(|d| DenseView { act: &d.act, l: &d.l }) }

    /// amg.ts `factorCoarse`, the same operations in the same order.
    fn factor_coarse(&mut self) {
        self.dense = None;
        let a = &self.levels[self.levels.len() - 1].a;
        let n = a.n;
        if n > 256 { return; }
        let mut at = vec![-1i64; n];
        let mut m = 0usize;
        for i in 0..n { if a.diag[i] != 0.0 { at[i] = m as i64; m += 1; } }
        if m == 0 { return; }
        let mut act = vec![0usize; m];
        let mut k_ = vec![0.0f64; m * m];
        let (mut sing, mut sd, mut dmax) = (true, 0.0f64, 0.0f64);
        for i in 0..n {
            if at[i] < 0 { continue; }
            let ii = at[i] as usize;
            act[ii] = i;
            let d = a.diag[i];
            let mut rs = d;
            k_[ii * m + ii] = d;
            for k in a.ptr[i] as usize..a.ptr[i + 1] as usize {
                let j = at[a.col[k] as usize];
                if j >= 0 { k_[ii * m + j as usize] += a.val[k]; rs += a.val[k]; }
            }
            if rs.abs() > 1e-10 * d.abs() { sing = false; }
            sd += d;
            if d.abs() > dmax { dmax = d.abs(); }
        }
        if sing { let s = sd / m as f64; for v in k_.iter_mut() { *v += s; } }
        for j in 0..m {
            let mut d = k_[j * m + j];
            for k in 0..j { d -= k_[j * m + k] * k_[j * m + k]; }
            if !(d > 1e-12 * dmax) { return; }
            let r = d.sqrt();
            k_[j * m + j] = r;
            for i in j + 1..m {
                let mut v = k_[i * m + j];
                for k in 0..j { v -= k_[i * m + k] * k_[j * m + k]; }
                k_[i * m + j] = v / r;
            }
        }
        self.dense = Some(Dense { act, l: k_, y: vec![0.0; m] });
    }

    /// amg.ts `solveCoarse`.
    fn solve_coarse(dn: &mut Dense, lv: &mut Level) {
        let m = dn.act.len();
        let (k_, y) = (&dn.l, &mut dn.y);
        for i in 0..m {
            let mut v = lv.b[dn.act[i]];
            for k in 0..i { v -= k_[i * m + k] * y[k]; }
            y[i] = v / k_[i * m + i];
        }
        for i in (0..m).rev() {
            let mut v = y[i];
            for k in i + 1..m { v -= k_[k * m + i] * y[k]; }
            y[i] = v / k_[i * m + i];
        }
        for i in 0..m { lv.x[dn.act[i]] = y[i]; }
    }

    /// The first level's values again (`val`, `diag` of the matrix it was built on) and the coarse ones from them.
    pub fn refresh(&mut self, team: &mut Team, val: &[f64], diag: &[f64]) {
        self.levels[0].a.val.copy_from_slice(val);
        self.levels[0].a.diag.copy_from_slice(diag);
        for l in 0..self.levels.len() - 1 {
            let (lo, hi) = self.levels.split_at_mut(l + 1);
            let lv = &mut lo[l];
            let c = &mut hi[0].a;
            let a = &mut lv.a;
            team.run(frefresh, c.n, &[lv.kp.as_mut().unwrap().at(), lv.kids.as_mut().unwrap().at(), a.ptr.at(), a.val.at(), a.diag.at(), lv.map.as_mut().unwrap().at(), c.ptr.at(), c.val.at(), c.diag.at()], &[], &[]);
        }
        self.factor_coarse();
    }

    fn sweep(team: &mut Team, lv: &mut Level, back: bool) {
        let nc = lv.cp.len() - 1;
        for t in 0..nc {
            let c = if back { nc - 1 - t } else { t };
            let a = &mut lv.a;
            team.run(fgsc, lv.cp[c + 1] - lv.cp[c], &[a.ptr.at(), a.col.at(), a.val.at(), a.diag.at(), lv.x.at(), lv.b.at(), lv.ord.at()], &[lv.cp[c] as isize], &[]);
        }
    }

    fn cycle(&mut self, team: &mut Team, l: usize) {
        let last = self.levels.len() - 1;
        self.levels[l].x.fill(0.0);
        if l == last {
            let lv = &mut self.levels[l];
            if let Some(dn) = self.dense.as_mut() { Self::solve_coarse(dn, lv); return; }
            for _ in 0..30 { Self::sweep(team, lv, false); Self::sweep(team, lv, true); }
            return;
        }
        let visits = if l >= 1 && l <= DEEP { VISITS } else { 1 };
        for _ in 0..visits {
            {
                let (lo, hi) = self.levels.split_at_mut(l + 1);
                let lv = &mut lo[l];
                let cl = &mut hi[0];
                Self::sweep(team, lv, false);
                let a = &mut lv.a;
                team.run(fres, a.n, &[a.ptr.at(), a.col.at(), a.val.at(), a.diag.at(), lv.x.at(), lv.b.at(), lv.r.at()], &[], &[]);
                team.run(frestrict, cl.a.n, &[lv.kp.as_mut().unwrap().at(), lv.kids.as_mut().unwrap().at(), lv.r.at(), cl.b.at()], &[], &[]);
            }
            self.cycle(team, l + 1);
            let (lo, hi) = self.levels.split_at_mut(l + 1);
            let lv = &mut lo[l];
            let cl = &mut hi[0];
            team.run(fprolong, lv.a.n, &[lv.agg.as_mut().unwrap().at(), lv.x.at(), cl.x.at()], &[], &[OVER_CORRECT]);
            Self::sweep(team, lv, true);
        }
    }

    fn apply(&mut self, team: &mut Team, b: &[f64], x: &mut [f64]) {
        self.levels[0].b.copy_from_slice(b);
        self.cycle(team, 0);
        x.copy_from_slice(&self.levels[0].x);
    }

    /// amg.ts `mgcg` on the first level's matrix: returns the iterations.
    pub fn mgcg(&mut self, team: &mut Team, b: &mut Vec<f64>, x: &mut Vec<f64>, singular: bool, tol: f64, max_it: usize) -> usize {
        let n = self.levels[0].a.n;
        let mut w = self.work.take().unwrap_or_else(|| [vec![0.0; n], vec![0.0; n], vec![0.0; n], vec![0.0; n]]);
        let it = self.cg(team, &mut w, b, x, singular, tol, max_it);
        self.work = Some(w);
        it
    }

    fn cg(&mut self, team: &mut Team, w: &mut [Vec<f64>; 4], b: &mut Vec<f64>, x: &mut Vec<f64>, singular: bool, tol: f64, max_it: usize) -> usize {
        let n = self.levels[0].a.n;
        let demean = |v: &mut [f64], diag: &[f64]| {
            let (mut s, mut k) = (0.0f64, 0usize);
            for i in 0..n { if diag[i] != 0.0 { s += v[i]; k += 1; } }
            s /= if k > 0 { k as f64 } else { 1.0 };
            for i in 0..n { if diag[i] != 0.0 { v[i] -= s; } }
        };
        let [r, z, d, q] = w;
        if singular { demean(b, &self.levels[0].a.diag); }
        x.fill(0.0);
        let bn = team.run(fcgstart, n, &[b.at(), r.at()], &[], &[]).sqrt();
        if bn == 0.0 { return 0; }
        self.apply(team, r, z);
        if singular { demean(z, &self.levels[0].a.diag); }
        let mut rz = team.run(fcgfirst, n, &[z.at(), d.at(), r.at()], &[], &[]);
        let mut it = 0;
        while it < max_it {
            let dq = {
                let a = &mut self.levels[0].a;
                team.run(fmul, n, &[a.ptr.at(), a.col.at(), a.val.at(), a.diag.at(), d.at(), q.at()], &[], &[])
            };
            if !(dq > 0.0) { break; }
            let al = rz / dq;
            let rn = team.run(fcgstep, n, &[x.at(), d.at(), r.at(), q.at()], &[], &[al]);
            if rn.sqrt() <= tol * bn { it += 1; break; }
            self.apply(team, r, z);
            if singular { demean(z, &self.levels[0].a.diag); }
            let rz2 = team.run(fdot, n, &[r.at(), z.at()], &[], &[]);
            let be = rz2 / rz;
            rz = rz2;
            team.run(fcgdir, n, &[d.at(), z.at()], &[], &[be]);
            it += 1;
        }
        if singular { demean(x, &self.levels[0].a.diag); }
        it
    }
}
