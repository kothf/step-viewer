//! `mc-flow-gpu [N] [tol,…] [batch]`: the pressure solve on a graphics card against the processor's. Case: a
//! closed cube of N³ cells (every wall closed, so the matrix is singular like the app's), conductance 1 with a
//! ball of 100 in it, a random right-hand side; first multigrid blocks 2 × 2 × 2 like the app's cube grids.
//! Prints steps, time, the residual and the difference from the processor's answer for
//!   cpu  = amg.rs `mgcg` (colour Gauss-Seidel, f64, all threads: what the app runs),
//!   ref  = the card's launch list run on the processor in f64 (Chebyshev),
//!   gpu  = the card, f32.
//! A processor adapter (lavapipe) is taken when MC_ALLOW_CPU is set.
use mc_flow::amg::{Multigrid, SparseSym};
use mc_flow::gpu::Gpu;
use mc_flow::gpuplan::{Cpu, Plan, Smooth};
use mc_flow::team::Team;
use std::time::Instant;

fn cube(n: usize) -> (SparseSym, Vec<i32>, usize) {
    let id = |i: usize, j: usize, k: usize| (k * n + j) * n + i;
    let c = (n as f64 - 1.0) / 2.0;
    let kof = |i: usize, j: usize, k: usize| {
        let d = ((i as f64 - c * 0.7).powi(2) + (j as f64 - c).powi(2) + (k as f64 - c * 1.2).powi(2)).sqrt();
        if d < n as f64 * 0.2 { 100.0 } else { 1.0 }
    };
    let nc = n * n * n;
    let (mut ptr, mut col, mut val, mut diag) = (vec![0i32], Vec::new(), Vec::new(), vec![0.0; nc]);
    for k in 0..n { for j in 0..n { for i in 0..n {
        let me = id(i, j, k);
        let a = kof(i, j, k);
        let mut nb = |ii: isize, jj: isize, kk: isize| {
            if ii < 0 || jj < 0 || kk < 0 || ii >= n as isize || jj >= n as isize || kk >= n as isize { return; }
            let (ii, jj, kk) = (ii as usize, jj as usize, kk as usize);
            let b = kof(ii, jj, kk);
            let h = 2.0 * a * b / (a + b);
            col.push(id(ii, jj, kk) as i32); val.push(-h); diag[me] += h;
        };
        let (i_, j_, k_) = (i as isize, j as isize, k as isize);
        nb(i_ - 1, j_, k_); nb(i_ + 1, j_, k_); nb(i_, j_ - 1, k_); nb(i_, j_ + 1, k_); nb(i_, j_, k_ - 1); nb(i_, j_, k_ + 1);
        ptr.push(col.len() as i32);
    }}}
    let m = n.div_ceil(2);
    let agg: Vec<i32> = (0..nc).map(|c| { let (i, j, k) = (c % n, (c / n) % n, c / (n * n)); (((k / 2) * m + j / 2) * m + i / 2) as i32 }).collect();
    (SparseSym { n: nc, ptr, col, val, diag }, agg, m * m * m)
}

fn resid(a: &SparseSym, b: &[f64], x: &[f64]) -> f64 {
    let (mut s, mut t) = (0.0, 0.0);
    for i in 0..a.n {
        let mut v = b[i] - a.diag[i] * x[i];
        for k in a.ptr[i] as usize..a.ptr[i + 1] as usize { v -= a.val[k] * x[a.col[k] as usize]; }
        s += v * v; t += b[i] * b[i];
    }
    (s / t).sqrt()
}

fn demeaned(v: &[f64]) -> Vec<f64> { let m = v.iter().sum::<f64>() / v.len() as f64; v.iter().map(|x| x - m).collect() }

fn diff(x: &[f64], y: &[f64]) -> f64 {
    let (x, y) = (demeaned(x), demeaned(y));
    let (mut s, mut t) = (0.0, 0.0);
    for i in 0..x.len() { s += (x[i] - y[i]).powi(2); t += y[i] * y[i]; }
    (s / t).sqrt()
}

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let n: usize = a.get(1).and_then(|s| s.parse().ok()).unwrap_or(64);
    let tols: Vec<f64> = a.get(2).map_or(vec![1e-2, 1e-4, 1e-6], |s| s.split(',').filter_map(|t| t.parse().ok()).collect());
    let batch: usize = a.get(3).and_then(|s| s.parse().ok()).unwrap_or(4);
    let (m, agg, nagg) = cube(n);
    let mut seed = 12345u64;
    let mut rnd = || { seed ^= seed << 13; seed ^= seed >> 7; seed ^= seed << 17; (seed % 2001) as f64 / 1000.0 - 1.0 };
    let b0: Vec<f64> = demeaned(&(0..m.n).map(|_| rnd()).collect::<Vec<_>>());
    let t = Instant::now();
    let mut mg = Multigrid::new(&m, Some((&agg, nagg)));
    println!("cells {} levels {} coarse factor {} set-up {:.2} s", m.n, mg.view().len(), mg.dense_view().is_some(), t.elapsed().as_secs_f64());
    let gpu = Gpu::new(std::env::var("MC_ALLOW_CPU").is_ok());
    match &gpu { Ok(g) => println!("card {} cpu-adapter {}", g.name, g.cpu), Err(e) => println!("no card: {e}") }
    let mut team = Team::new(true);
    for &tol in &tols {
        let mut b = b0.clone();
        let mut x = vec![0.0; m.n];
        let t = Instant::now();
        let it = mg.mgcg(&mut team, &mut b, &mut x, true, tol, 500);
        let tc = t.elapsed().as_secs_f64();
        println!("tol {tol:e}");
        println!("  cpu  steps {it:4} {:8.3} s  residual {:.2e}", tc, resid(&m, &b0, &x));
        let t = Instant::now();
        let plan = Plan::new(&mg, true, tol, Smooth::default());
        let tp = t.elapsed().as_secs_f64();
        let (sb, bn) = plan.scale_b(&b0, &m.diag);
        let mut cpu = Cpu::new(&plan);
        let t = Instant::now();
        let (ir, mut xr) = cpu.solve(&plan, &sb, 500);
        let tr = t.elapsed().as_secs_f64();
        plan.unscale_x(&mut xr, bn);
        println!("  ref  steps {ir:4} {:8.3} s  residual {:.2e}  vs cpu {:.2e}  (plan {:.2} s, {} launches per step, {:.1} MB)",
            tr, resid(&m, &b0, &xr), diff(&xr, &x), tp, plan.launches_per_it, Gpu::bytes(&plan) as f64 / 1e6);
        if let Ok(g) = &gpu {
            let t = Instant::now();
            let l = g.load(&plan);
            let tl = t.elapsed().as_secs_f64();
            g.solve(&plan, &l, &sb, 500, batch); // warm up (pipelines, first submits)
            let t = Instant::now();
            let (ig, mut xg) = g.solve(&plan, &l, &sb, 500, batch);
            let tg = t.elapsed().as_secs_f64();
            plan.unscale_x(&mut xg, bn);
            println!("  gpu  steps {ig:4} {:8.3} s  residual {:.2e}  vs cpu {:.2e}  vs ref {:.2e}  (load {:.2} s)",
                tg, resid(&m, &b0, &xg), diff(&xg, &x), diff(&xg, &xr), tl);
        }
    }
}
