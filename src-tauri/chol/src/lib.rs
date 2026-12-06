//! Structural and thermal analysis in the desktop app: the block Cholesky factorisation of src/sim/blockchol.ts,
//! native. The page (a worker) sends the factor's plan and the matrix blocks over the app's local server; the factor
//! is kept here and solves come back on request. Native code has no 4 GB WebAssembly memory cap, runs on every core
//! and is compiled for the machine's own instructions.
//!
//! Every value is one sum over q made the way native/chol-kernel/kernel.c makes it (two lanes for even and odd q,
//! added at the end, then the last q of an odd length; no fused multiply-add), so the factor has the same numbers
//! as the WebAssembly one, whichever thread makes a block.
use rayon::prelude::*;
use std::io::{self, Read};

/// The factor's layout (blockchol.ts `CholPlan`), places counted in doubles.
pub struct Plan {
    pub ms: Vec<usize>,
    pub col_start: Vec<usize>,
    pub rows: Vec<usize>,
    pub block_at: Vec<usize>,
    pub diag_at: Vec<usize>,
    pub size: usize,
    /// Start of each step's unknowns in a right-hand side in step order.
    pub poff: Vec<usize>,
}

impl Plan {
    pub fn nel(&self) -> usize {
        self.ms.len()
    }
    pub fn n(&self) -> usize {
        self.poff[self.nel()]
    }
    /// Where block (row step i, column step k) lives (i > k), or the diagonal block when i = k.
    pub fn target(&self, i: usize, k: usize) -> Option<usize> {
        if i == k {
            return Some(self.diag_at[k]);
        }
        let s = &self.rows[self.col_start[k]..self.col_start[k + 1]];
        s.binary_search(&i).ok().map(|t| self.block_at[self.col_start[k] + t])
    }
    /// Multiplications of the whole factorisation.
    pub fn flops(&self) -> f64 {
        (0..self.nel()).map(|k| self.step_cost(k)).sum()
    }
    fn step_cost(&self, k: usize) -> f64 {
        let mk = self.ms[k] as f64;
        let below: f64 = (self.col_start[k]..self.col_start[k + 1]).map(|t| self.ms[self.rows[t]] as f64).sum();
        mk * mk * mk / 3.0 + below * mk * mk + below * below * mk / 2.0
    }
}

pub struct Factor {
    pub plan: Plan,
    pub data: Vec<f64>,
}

#[derive(Clone, Copy)]
struct Ptr(*mut f64);
unsafe impl Send for Ptr {}
unsafe impl Sync for Ptr {}
impl Ptr {
    // a method, so closures capture the whole Ptr (Send + Sync) and not its raw pointer
    #[inline(always)]
    fn get(self) -> *mut f64 {
        self.0
    }
}

#[cfg(target_arch = "x86_64")]
mod lane {
    use std::arch::x86_64::*;
    pub type V = __m128d;
    #[inline(always)]
    pub unsafe fn zero() -> V {
        _mm_setzero_pd()
    }
    #[inline(always)]
    pub unsafe fn load(p: *const f64) -> V {
        _mm_loadu_pd(p)
    }
    #[inline(always)]
    pub unsafe fn store(p: *mut f64, v: V) {
        _mm_storeu_pd(p, v)
    }
    #[inline(always)]
    pub unsafe fn madd(s: V, x: V, y: V) -> V {
        _mm_add_pd(s, _mm_mul_pd(x, y))
    }
    #[inline(always)]
    pub unsafe fn msub(s: V, x: V, y: V) -> V {
        _mm_sub_pd(s, _mm_mul_pd(x, y))
    }
    #[inline(always)]
    pub unsafe fn splat(v: f64) -> V {
        _mm_set1_pd(v)
    }
    #[inline(always)]
    pub unsafe fn hsum(v: V) -> f64 {
        let mut a = [0.0f64; 2];
        _mm_storeu_pd(a.as_mut_ptr(), v);
        a[0] + a[1]
    }
}

#[cfg(not(target_arch = "x86_64"))]
mod lane {
    pub type V = [f64; 2];
    #[inline(always)]
    pub unsafe fn zero() -> V {
        [0.0; 2]
    }
    #[inline(always)]
    pub unsafe fn load(p: *const f64) -> V {
        [*p, *p.add(1)]
    }
    #[inline(always)]
    pub unsafe fn store(p: *mut f64, v: V) {
        *p = v[0];
        *p.add(1) = v[1];
    }
    #[inline(always)]
    pub unsafe fn madd(s: V, x: V, y: V) -> V {
        [s[0] + x[0] * y[0], s[1] + x[1] * y[1]]
    }
    #[inline(always)]
    pub unsafe fn msub(s: V, x: V, y: V) -> V {
        [s[0] - x[0] * y[0], s[1] - x[1] * y[1]]
    }
    #[inline(always)]
    pub unsafe fn splat(v: f64) -> V {
        [v, v]
    }
    #[inline(always)]
    pub unsafe fn hsum(v: V) -> f64 {
        v[0] + v[1]
    }
}
use lane::*;

#[inline(always)]
unsafe fn dot(x: *const f64, y: *const f64, n: usize) -> f64 {
    let mut v = zero();
    let mut q = 0;
    while q + 1 < n {
        v = madd(v, load(x.add(q)), load(y.add(q)));
        q += 2;
    }
    let mut s = hsum(v);
    if q < n {
        s += *x.add(q) * *y.add(q);
    }
    s
}

/// kernel.c `update`: T −= A Bᵀ (rows of the block at `oi` against the mj rows at `oj`; lower triangle on a diagonal block).
unsafe fn update(d: *mut f64, mk: usize, mi: usize, mj: usize, oi: usize, oj: usize, to: usize, diag: bool) {
    let mut a = 0;
    while a + 3 < mi {
        let a0 = d.add(oi + a * mk);
        let (a1, a2, a3) = (a0.add(mk), a0.add(2 * mk), a0.add(3 * mk));
        let t0 = d.add(to + a * mj);
        let (t1, t2, t3) = (t0.add(mj), t0.add(2 * mj), t0.add(3 * mj));
        let b_end = if diag { a } else { mj };
        let mut b = 0;
        while b + 1 < b_end {
            let b0 = d.add(oj + b * mk);
            let b1 = b0.add(mk);
            let (mut s00, mut s01, mut s10, mut s11) = (zero(), zero(), zero(), zero());
            let (mut s20, mut s21, mut s30, mut s31) = (zero(), zero(), zero(), zero());
            let mut q = 0;
            while q + 1 < mk {
                let (y0, y1) = (load(b0.add(q)), load(b1.add(q)));
                let (x0, x1, x2, x3) = (load(a0.add(q)), load(a1.add(q)), load(a2.add(q)), load(a3.add(q)));
                s00 = madd(s00, x0, y0);
                s01 = madd(s01, x0, y1);
                s10 = madd(s10, x1, y0);
                s11 = madd(s11, x1, y1);
                s20 = madd(s20, x2, y0);
                s21 = madd(s21, x2, y1);
                s30 = madd(s30, x3, y0);
                s31 = madd(s31, x3, y1);
                q += 2;
            }
            let (mut r00, mut r01, mut r10, mut r11) = (hsum(s00), hsum(s01), hsum(s10), hsum(s11));
            let (mut r20, mut r21, mut r30, mut r31) = (hsum(s20), hsum(s21), hsum(s30), hsum(s31));
            if q < mk {
                let (y0, y1) = (*b0.add(q), *b1.add(q));
                let (x0, x1, x2, x3) = (*a0.add(q), *a1.add(q), *a2.add(q), *a3.add(q));
                r00 += x0 * y0;
                r01 += x0 * y1;
                r10 += x1 * y0;
                r11 += x1 * y1;
                r20 += x2 * y0;
                r21 += x2 * y1;
                r30 += x3 * y0;
                r31 += x3 * y1;
            }
            *t0.add(b) -= r00;
            *t0.add(b + 1) -= r01;
            *t1.add(b) -= r10;
            *t1.add(b + 1) -= r11;
            *t2.add(b) -= r20;
            *t2.add(b + 1) -= r21;
            *t3.add(b) -= r30;
            *t3.add(b + 1) -= r31;
            b += 2;
        }
        while b < b_end {
            let b0 = d.add(oj + b * mk);
            *t0.add(b) -= dot(a0, b0, mk);
            *t1.add(b) -= dot(a1, b0, mk);
            *t2.add(b) -= dot(a2, b0, mk);
            *t3.add(b) -= dot(a3, b0, mk);
            b += 1;
        }
        if diag {
            for r in 0..4 {
                let ar = a0.add(r * mk);
                let tr = t0.add(r * mj);
                for c in a..=a + r {
                    *tr.add(c) -= dot(ar, d.add(oj + c * mk), mk);
                }
            }
        }
        a += 4;
    }
    while a < mi {
        let a0 = d.add(oi + a * mk);
        let t0 = d.add(to + a * mj);
        let b_end = if diag { a + 1 } else { mj };
        for b in 0..b_end {
            *t0.add(b) -= dot(a0, d.add(oj + b * mk), mk);
        }
        a += 1;
    }
}

/// kernel.c `solve`: the mi rows at `o` ← block · L⁻ᵀ.
unsafe fn solve_block(d: *mut f64, mk: usize, mi: usize, dg: usize, o: usize) {
    for a in 0..mi {
        let r = d.add(o + a * mk);
        for c in 0..mk {
            let cc = d.add(dg + c * mk);
            *r.add(c) = (*r.add(c) - dot(r, cc, c)) / *cc.add(c);
        }
    }
}

/// kernel.c `diag`: Cholesky of the m × m block at `o` in place; Err(row) when a pivot is not positive.
unsafe fn diag(d: *mut f64, m: usize, o: usize) -> Result<(), usize> {
    for r in 0..m {
        let rr = d.add(o + r * m);
        for c in 0..r {
            let cc = d.add(o + c * m);
            *rr.add(c) = (*rr.add(c) - dot(rr, cc, c)) / *cc.add(c);
        }
        let s = *rr.add(r) - dot(rr, rr, r);
        if !(s > 0.0) {
            return Err(r);
        }
        *rr.add(r) = s.sqrt();
    }
    Ok(())
}

/// Work below which a step's block operations stay on one thread.
const PAR_WORK: f64 = 2e5;

impl Factor {
    /// Factorises in place (the blocks of A already scattered into `data`). Err = "E-SIM-SINGULAR: …".
    pub fn factor(&mut self, progress: &dyn Fn(f64, f64)) -> Result<(), String> {
        let p = &self.plan;
        let costs: Vec<f64> = (0..p.nel()).map(|k| p.step_cost(k)).collect();
        let total: f64 = costs.iter().sum();
        let mut done = 0.0;
        let d = Ptr(self.data.as_mut_ptr());
        let mut tasks: Vec<(usize, usize, usize, f64)> = Vec::new();
        for k in 0..p.nel() {
            progress(done, total);
            done += costs[k];
            let mk = p.ms[k];
            unsafe { diag(d.get(), mk, p.diag_at[k]) }.map_err(|_| format!("E-SIM-SINGULAR: pivot at {}", p.col_start[k]))?;
            let (c0, c1) = (p.col_start[k], p.col_start[k + 1]);
            if c0 == c1 {
                continue;
            }
            let below: usize = (c0..c1).map(|t| p.ms[p.rows[t]]).sum();
            let solve = |t: usize| unsafe { solve_block(d.get(), mk, p.ms[p.rows[t]], p.diag_at[k], p.block_at[t]) };
            if (below * mk * mk) as f64 > PAR_WORK {
                (c0..c1).into_par_iter().for_each(|t| solve(t));
            } else {
                (c0..c1).for_each(solve);
            }
            // the update's blocks are distinct targets, so they may be made at once
            tasks.clear();
            let mut work = 0.0;
            for ti in c0..c1 {
                for tj in c0..=ti {
                    let (i, j) = (p.rows[ti], p.rows[tj]);
                    let to = p.target(i, j).ok_or("E-SIM-SINGULAR: factor structure")?;
                    let w = (p.ms[i] * p.ms[j] * mk) as f64;
                    work += w;
                    tasks.push((ti, tj, to, w));
                }
            }
            let up = |&(ti, tj, to, _): &(usize, usize, usize, f64)| unsafe {
                let (i, j) = (p.rows[ti], p.rows[tj]);
                update(d.get(), mk, p.ms[i], p.ms[j], p.block_at[ti], p.block_at[tj], to, ti == tj);
            };
            if work > PAR_WORK && tasks.len() > 1 {
                tasks.par_iter().with_max_len(1).for_each(up);
            } else {
                tasks.iter().for_each(up);
            }
        }
        progress(total, total);
        Ok(())
    }

    /// Solves L Lᵀ y = y in place for one right-hand side in step order (blockchol.ts `kernelSolve`).
    pub fn solve(&self, y: &mut [f64]) {
        let p = &self.plan;
        let d = self.data.as_ptr();
        let y = y.as_mut_ptr();
        unsafe {
            for k in 0..p.nel() {
                let m = p.ms[k];
                let y0 = y.add(p.poff[k]);
                let dg = p.diag_at[k];
                for r in 0..m {
                    let rr = d.add(dg + r * m);
                    *y0.add(r) = (*y0.add(r) - dot(rr, y0, r)) / *rr.add(r);
                }
                for t in p.col_start[k]..p.col_start[k + 1] {
                    let i = p.rows[t];
                    let yi = y.add(p.poff[i]);
                    let o = p.block_at[t];
                    for a in 0..p.ms[i] {
                        *yi.add(a) -= dot(d.add(o + a * m), y0, m);
                    }
                }
            }
            for k in (0..p.nel()).rev() {
                let m = p.ms[k];
                let y0 = y.add(p.poff[k]);
                for t in p.col_start[k]..p.col_start[k + 1] {
                    let i = p.rows[t];
                    let yi = y.add(p.poff[i]);
                    let o = p.block_at[t];
                    for a in 0..p.ms[i] {
                        let rr = d.add(o + a * m);
                        let v = splat(*yi.add(a));
                        let mut c = 0;
                        while c + 1 < m {
                            store(y0.add(c), msub(load(y0.add(c)), load(rr.add(c)), v));
                            c += 2;
                        }
                        if c < m {
                            *y0.add(c) -= *rr.add(c) * *yi.add(a);
                        }
                    }
                }
                let dg = p.diag_at[k];
                for r in (0..m).rev() {
                    let rr = d.add(dg + r * m);
                    *y0.add(r) /= *rr.add(r);
                    let s = *y0.add(r);
                    let v = splat(s);
                    let mut c = 0;
                    while c + 1 < r {
                        store(y0.add(c), msub(load(y0.add(c)), load(rr.add(c)), v));
                        c += 2;
                    }
                    if c < r {
                        *y0.add(c) -= *rr.add(c) * s;
                    }
                }
            }
        }
    }

    /// Several right-hand sides of n values each, one after another in `ys`, on all cores.
    pub fn solve_all(&self, ys: &mut [f64]) {
        let n = self.plan.n();
        if n == 0 {
            return;
        }
        ys.par_chunks_mut(n).for_each(|y| self.solve(y));
    }
}

fn u32s(r: &mut (impl Read + ?Sized), n: usize) -> io::Result<Vec<usize>> {
    let mut b = vec![0u8; 4 * n];
    r.read_exact(&mut b)?;
    Ok(b.chunks_exact(4).map(|c| u32::from_le_bytes(c.try_into().unwrap()) as usize).collect())
}
fn u64s(r: &mut (impl Read + ?Sized), n: usize) -> io::Result<Vec<usize>> {
    let mut b = vec![0u8; 8 * n];
    r.read_exact(&mut b)?;
    Ok(b.chunks_exact(8).map(|c| u64::from_le_bytes(c.try_into().unwrap()) as usize).collect())
}
/// Reads n doubles straight into `out`.
pub fn read_f64s(r: &mut (impl Read + ?Sized), out: &mut [f64]) -> io::Result<()> {
    let bytes = unsafe { std::slice::from_raw_parts_mut(out.as_mut_ptr() as *mut u8, out.len() * 8) };
    r.read_exact(bytes)?;
    if cfg!(target_endian = "big") {
        for v in out.iter_mut() {
            *v = f64::from_bits(v.to_bits().swap_bytes());
        }
    }
    Ok(())
}
/// The bytes of doubles (little endian, as the page reads them).
pub fn f64_bytes(v: &[f64]) -> &[u8] {
    unsafe { std::slice::from_raw_parts(v.as_ptr() as *const u8, v.len() * 8) }
}

const MAGIC: u32 = 0x3146_434d; // "MCF1"

/// Reads a factor request (blockchol.ts `nativeBody`): the plan, then every lower block of A as
/// (row step u32, column step u32, rows × columns doubles), and scatters the blocks into a zeroed factor.
pub fn read_request(r: &mut (impl Read + ?Sized)) -> Result<Factor, String> {
    let e = |x: io::Error| format!("E-SIM-NATIVE: {x}");
    let head = u32s(r, 2).map_err(e)?;
    if head[0] as u32 != MAGIC {
        return Err("E-SIM-NATIVE: not a factor request".into());
    }
    let nel = head[1];
    let nblocks = u64s(r, 1).map_err(e)?[0];
    let ms = u32s(r, nel).map_err(e)?;
    let col_start = u64s(r, nel + 1).map_err(e)?;
    let nc = col_start[nel];
    let rows = u32s(r, nc).map_err(e)?;
    let block_at = u64s(r, nc).map_err(e)?;
    let diag_at = u64s(r, nel).map_err(e)?;
    let size = u64s(r, 1).map_err(e)?[0];
    let mut poff = vec![0usize; nel + 1];
    for k in 0..nel {
        poff[k + 1] = poff[k] + ms[k];
    }
    // the plan must stay inside the factor, or the kernels would write past it
    for k in 0..nel {
        if diag_at[k] + ms[k] * ms[k] > size || col_start[k + 1] < col_start[k] {
            return Err("E-SIM-NATIVE: bad plan".into());
        }
        for t in col_start[k]..col_start[k + 1] {
            if rows[t] <= k || rows[t] >= nel || block_at[t] + ms[rows[t]] * ms[k] > size || (t > col_start[k] && rows[t] <= rows[t - 1]) {
                return Err("E-SIM-NATIVE: bad plan".into());
            }
        }
    }
    let mut data = Vec::new();
    data.try_reserve_exact(size).map_err(|_| format!("E-SIM-MEMORY: {} MB", (size * 8) >> 20))?;
    data.resize(size, 0.0);
    let plan = Plan { ms, col_start, rows, block_at, diag_at, size, poff };
    for _ in 0..nblocks {
        let ik = u32s(r, 2).map_err(e)?;
        let (i, k) = (ik[0], ik[1]);
        if i >= nel || k > i {
            return Err("E-SIM-NATIVE: bad block".into());
        }
        let at = plan.target(i, k).ok_or("E-SIM-SINGULAR: factor structure")?;
        let len = plan.ms[i] * plan.ms[k];
        read_f64s(r, &mut data[at..at + len]).map_err(e)?;
    }
    Ok(Factor { plan, data })
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A chain of elements with 5 unknowns each, dense coupling to the next one: factor, solve, check A x = b.
    #[test]
    fn solves_a_block_chain() {
        let (nel, m) = (7usize, 5usize);
        let n = nel * m;
        // A = I·(2m + 1) + couplings of 1/(1 + |i − j|) inside and between neighbouring elements (SPD by dominance)
        let a = |i: usize, j: usize| -> f64 {
            if i / m == j / m || i / m + 1 == j / m || j / m + 1 == i / m {
                (if i == j { 2.0 * m as f64 + 1.0 } else { 0.0 }) + 1.0 / (1.0 + (i as f64 - j as f64).abs())
            } else {
                0.0
            }
        };
        let mut body: Vec<u8> = Vec::new();
        let put32 = |b: &mut Vec<u8>, v: u32| b.extend_from_slice(&v.to_le_bytes());
        let put64 = |b: &mut Vec<u8>, v: u64| b.extend_from_slice(&v.to_le_bytes());
        put32(&mut body, MAGIC);
        put32(&mut body, nel as u32);
        put64(&mut body, (2 * nel - 1) as u64);
        for _ in 0..nel {
            put32(&mut body, m as u32);
        }
        // column k holds the block of row step k + 1 (none for the last)
        for k in 0..=nel {
            put64(&mut body, k.min(nel - 1) as u64);
        }
        for k in 0..nel - 1 {
            put32(&mut body, (k + 1) as u32);
        }
        let mut at = 0u64;
        let mut diag = vec![];
        let mut below = vec![];
        for k in 0..nel {
            diag.push(at);
            at += (m * m) as u64;
            if k + 1 < nel {
                below.push(at);
                at += (m * m) as u64;
            }
        }
        for v in &below {
            put64(&mut body, *v);
        }
        for v in &diag {
            put64(&mut body, *v);
        }
        put64(&mut body, at);
        for k in 0..nel {
            for (i, kk) in [(k, k), (k + 1, k)] {
                if i >= nel {
                    continue;
                }
                put32(&mut body, i as u32);
                put32(&mut body, kk as u32);
                for r in 0..m {
                    for c in 0..m {
                        body.extend_from_slice(&a(i * m + r, kk * m + c).to_le_bytes());
                    }
                }
            }
        }
        let mut f = read_request(&mut body.as_slice()).expect("request");
        f.factor(&|_, _| {}).expect("factor");
        let b: Vec<f64> = (0..n).map(|i| (i as f64 * 0.37).sin()).collect();
        let mut x = vec![b.clone(), b.clone()].concat();
        f.solve_all(&mut x);
        for j in 0..2 {
            for i in 0..n {
                let s: f64 = (0..n).map(|q| a(i, q) * x[j * n + q]).sum();
                assert!((s - b[i]).abs() < 1e-12, "row {i}: {s} vs {}", b[i]);
            }
        }
    }

    #[test]
    fn refuses_a_plan_outside_the_factor() {
        let mut body: Vec<u8> = Vec::new();
        for v in [MAGIC, 1] {
            body.extend_from_slice(&v.to_le_bytes());
        }
        body.extend_from_slice(&0u64.to_le_bytes());
        body.extend_from_slice(&4u32.to_le_bytes());
        for v in [0u64, 0, 0, 3] {
            body.extend_from_slice(&v.to_le_bytes());
        }
        assert!(read_request(&mut body.as_slice()).is_err());
    }
}
