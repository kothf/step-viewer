//! The ops of src/flow/team.ts natively: a loop over items run in chunks of `CH`, each chunk's number summed in
//! the chunks' order, so the result is the same on any number of threads (and the same as in the browser, since the
//! op bodies are the same source: native/sim-kernel/src/flowops.rs).

use crate::ops::Ip;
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

pub struct Team { pub threads: bool, red: Vec<f64> }

#[derive(Clone, Copy)]
struct Args { ip: [Ip; 40], fp: [f64; 16] }
unsafe impl Sync for Args {}
unsafe impl Send for Args {}

impl Team {
    pub fn new(threads: bool) -> Team { Team { threads, red: Vec::new() } }

    /// Runs `f` over `n` items: `arrays` (addresses), then whole numbers, reals in `fp`; the sum of the chunks in order.
    pub fn run(&mut self, f: OpFn, n: usize, arrays: &[Ip], ints: &[isize], reals: &[f64]) -> f64 {
        if n == 0 { return 0.0; }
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
        if self.threads && n >= PAR_MIN {
            self.red.par_iter_mut().enumerate().for_each(|(i, r)| *r = chunk(i));
        } else {
            for i in 0..nch { self.red[i] = chunk(i); }
        }
        let mut s = 0.0;
        for i in 0..nch { s += self.red[i]; }
        s
    }
}
