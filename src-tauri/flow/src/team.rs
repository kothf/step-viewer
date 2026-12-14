//! The ops of src/flow/team.ts natively: a loop over items run in chunks of `CH`, each chunk's number summed in
//! the chunks' order, so the result is the same on any number of threads (and the same as in the browser, since the
//! op bodies are the same source: native/sim-kernel/src/flowops.rs).

use crate::ops::*;
use rayon::prelude::*;

/// Items per chunk (team.ts `CH`).
pub const CH: usize = 4096;
/// An op goes to all threads from this many items on (team.ts `parMin`).
const PAR_MIN: usize = 4 * CH;

pub type OpFn = unsafe extern "C" fn(*const Ip, *const f64, usize, usize) -> f64;

/// An array's address for an op's `ip` (the arrays are the solver's own; an op writes only its own items).
pub trait Addr { fn at(&mut self) -> Ip; }
impl Addr for Vec<f64> { fn at(&mut self) -> Ip { self.as_mut_ptr() as Ip } }
impl Addr for Vec<i32> { fn at(&mut self) -> Ip { self.as_mut_ptr() as Ip } }
impl Addr for Vec<u8> { fn at(&mut self) -> Ip { self.as_mut_ptr() as Ip } }

pub struct Team { pub threads: bool, red: Vec<f64>, pub times: Option<std::collections::HashMap<usize, (f64, usize, usize)>> }

#[derive(Clone, Copy)]
struct Args { ip: [Ip; 40], fp: [f64; 16] }
unsafe impl Sync for Args {}
unsafe impl Send for Args {}

impl Team {
    pub fn new(threads: bool) -> Team { Team { threads, red: Vec::new(), times: if std::env::var_os("MC_FLOW_OPS").is_some() { Some(Default::default()) } else { None } } }

    /// Runs `f` over `n` items: `arrays` (addresses), then whole numbers, reals in `fp`; the sum of the chunks in order.
    pub fn run(&mut self, f: OpFn, n: usize, arrays: &[Ip], ints: &[isize], reals: &[f64]) -> f64 {
        if n == 0 { return 0.0; }
        let t0 = self.times.as_ref().map(|_| std::time::Instant::now());
        let s = if crate::card::routing() {
            #[cfg(feature = "gpu")]
            let s = if crate::card::gpu() {
                crate::card::gpu_op(f as usize, n, arrays, ints, reals, &mut |ar: &[Ip]| self.cpu(f, n, ar, ints, reals))
            } else { self.mirrored(f, n, arrays, ints, reals) };
            #[cfg(not(feature = "gpu"))]
            let s = self.mirrored(f, n, arrays, ints, reals);
            s
        } else { self.cpu(f, n, arrays, ints, reals) };
        if let (Some(t0), Some(m)) = (t0, self.times.as_mut()) { let e = m.entry(f as usize).or_insert((0.0, 0, n)); e.0 += t0.elapsed().as_secs_f64(); e.1 += 1; }
        s
    }

    fn mirrored(&mut self, f: OpFn, n: usize, arrays: &[Ip], ints: &[isize], reals: &[f64]) -> f64 {
        let mapped = crate::card::before(f as usize, arrays);
        let s = self.cpu(f, n, &mapped, ints, reals);
        crate::card::after(arrays);
        s
    }

    fn cpu(&mut self, f: OpFn, n: usize, arrays: &[Ip], ints: &[isize], reals: &[f64]) -> f64 {
        let mut a = Args { ip: [0; 40], fp: [0.0; 16] };
        for (q, &x) in arrays.iter().enumerate() { a.ip[q] = x; }
        for (q, &x) in ints.iter().enumerate() { a.ip[arrays.len() + q] = x as Ip; }
        for (q, &x) in reals.iter().enumerate() { a.fp[q] = x; }
        let nch = n.div_ceil(CH);
        self.red.resize(nch, 0.0);
        let chunk = |i: usize| -> f64 {
            let lo = i * CH;
            let hi = (lo + CH).min(n);
            unsafe { f(a.ip.as_ptr(), a.fp.as_ptr(), lo, hi) }
        };
        let threads = self.threads;
        let red = &mut self.red;
        let mut go = || {
            if threads && n >= PAR_MIN {
                red.par_iter_mut().enumerate().for_each(|(i, r)| *r = chunk(i));
            } else {
                for i in 0..nch { red[i] = chunk(i); }
            }
            let mut s = 0.0;
            for i in 0..nch { s += red[i]; }
            s
        };
        if crate::gtrec::on() { crate::gtrec::run(f as usize, n, arrays, ints, reals, &mut go) } else { go() }
    }
}
/// Op names by address (MC_FLOW_OPS profile).
pub fn op_names() -> Vec<(usize, &'static str)> { vec![
    (fgsc as usize, "fgsc"),
    (fpoly as usize, "fpoly"),
    (fres as usize, "fres"),
    (fmul as usize, "fmul"),
    (frestrict as usize, "frestrict"),
    (fprolong as usize, "fprolong"),
    (frefresh as usize, "frefresh"),
    (fcgstart as usize, "fcgstart"),
    (fcgfirst as usize, "fcgfirst"),
    (fcgstep as usize, "fcgstep"),
    (fdot as usize, "fdot"),
    (fcgdir as usize, "fcgdir"),
    (fgradcell as usize, "fgradcell"),
    (fgradset as usize, "fgradset"),
    (fmomface as usize, "fmomface"),
    (fmomcell as usize, "fmomcell"),
    (fmomsrc as usize, "fmomsrc"),
    (fmomgs as usize, "fmomgs"),
    (fdp as usize, "fdp"),
    (frcface as usize, "frcface"),
    (fpcell as usize, "fpcell"),
    (fabssum as usize, "fabssum"),
    (ffluxfix as usize, "ffluxfix"),
    (fcorrect as usize, "fcorrect"),
    (fsststrain as usize, "fsststrain"),
    (fsstface as usize, "fsstface"),
    (fgather1 as usize, "fgather1"),
    (fsstk as usize, "fsstk"),
    (fsstgs as usize, "fsstgs"),
    (fmuf as usize, "fmuf"),
    (fsstf1 as usize, "fsstf1"),
    (fsstw as usize, "fsstw"),
    (fsstmut as usize, "fsstmut"),
    (crate::solve::native::fgradbnd as usize, "fgradbnd"),
    (crate::solve::native::fmombnd as usize, "fmombnd"),
    (crate::solve::native::fmomsmall as usize, "fmomsmall"),
    (crate::solve::native::fbflux as usize, "fbflux"),
    (crate::solve::native::fpbnd as usize, "fpbnd"),
    (crate::solve::native::fbflux2 as usize, "fbflux2"),
    (crate::solve::native::fsstbnd as usize, "fsstbnd"),
    (crate::solve::native::fsstmub as usize, "fsstmub"),
    (crate::solve::native::fmomlink as usize, "fmomlink"),
    (crate::solve::native::fgradskew as usize, "fgradskew"),
] }
