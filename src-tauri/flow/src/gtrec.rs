//! Timing probe for the whole flow iteration on a graphics card (env MC_GT_REC=<iteration>): one real iteration's
//! team ops are recorded (arrays snapshot at first use, in the order run) and, in `gpu` builds, replayed on the card
//! by gpureplay.rs. Timing only: the serial code between the ops is not replayed, so the numbers are not checked.

use crate::ops::Ip;
use std::collections::{BTreeMap, HashMap};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::Mutex;

static ON: AtomicBool = AtomicBool::new(false);
static ITER: AtomicUsize = AtomicUsize::new(0);

pub struct Call { pub f: usize, pub n: usize, pub args: Vec<(usize, usize)>, pub ints: Vec<isize>, pub reals: Vec<f64>, pub secs: f64 }

#[derive(Default)]
pub struct Rec {
    /// Region start → (bytes, element size).
    pub regions: BTreeMap<usize, (usize, usize)>,
    /// Region start → its bytes when first used.
    pub snaps: HashMap<usize, (Vec<u8>, usize)>,
    pub calls: Vec<Call>,
    /// Ops left out (pressure solve, time terms): name → (seconds, runs).
    pub skipped: BTreeMap<&'static str, (f64, usize)>,
    pub t0: Option<std::time::Instant>,
    /// Seconds spent copying snapshots (not part of the iteration).
    pub snap: f64,
}

static REC: Mutex<Option<Rec>> = Mutex::new(None);

fn want() -> Option<usize> { std::env::var("MC_GT_REC").ok().and_then(|s| s.parse().ok()) }

#[inline]
pub fn on() -> bool { ON.load(Ordering::Relaxed) }

/// A slice handed to an op (solve.rs `a`/`w`).
#[inline]
pub fn note(p: usize, bytes: usize, el: usize) {
    if !on() || bytes == 0 { return; }
    let mut g = REC.lock().unwrap();
    if let Some(r) = g.as_mut() {
        let e = r.regions.entry(p).or_insert((bytes, el));
        if bytes > e.0 { e.0 = bytes; }
    }
}

pub fn iter_start() {
    let k = ITER.fetch_add(1, Ordering::Relaxed) + 1;
    if want() == Some(k) {
        *REC.lock().unwrap() = Some(Rec { t0: Some(std::time::Instant::now()), ..Default::default() });
        ON.store(true, Ordering::Relaxed);
    }
}

fn skip_name(f: usize) -> Option<&'static str> {
    const SKIP: [&str; 12] = ["fgsc", "fpoly", "fres", "fmul", "frestrict", "fprolong", "frefresh", "fcgstart", "fcgfirst", "fcgstep", "fdot", "fcgdir"];
    crate::team::op_names().into_iter().find(|x| x.0 == f).map(|x| x.1).filter(|n| SKIP.contains(n))
}

/// Team::run while recording: snapshot the arrays, run, note the call.
pub fn run(f: usize, n: usize, arrays: &[Ip], ints: &[isize], reals: &[f64], go: &mut dyn FnMut() -> f64) -> f64 {
    let pskip = skip_name(f);
    let known = crate::team::op_names().iter().any(|x| x.0 == f);
    if pskip.is_some() || !known {
        let t = std::time::Instant::now();
        let s = go();
        let e = t.elapsed().as_secs_f64();
        let mut g = REC.lock().unwrap();
        let r = g.as_mut().unwrap();
        if pskip.is_none() && std::env::var("MC_GT_DBG").is_ok() { eprintln!("unknown op {f:#x} n {n} arrays {}", arrays.len()); }
        let x = r.skipped.entry(pskip.unwrap_or("other (time terms, porous)")).or_insert((0.0, 0));
        x.0 += e; x.1 += 1;
        return s;
    }
    let mut args = Vec::with_capacity(arrays.len());
    {
        let mut g = REC.lock().unwrap();
        let r = g.as_mut().unwrap();
        for &p in arrays {
            let p = p as usize;
            let (&st, &(bytes, el)) = r.regions.range(..=p).next_back().filter(|(&s, &(b, _))| p < s + b).unwrap_or_else(|| panic!("op array not noted: {} arg {}", crate::team::op_names().iter().find(|x| x.0 == f).map(|x| x.1).unwrap_or("?"), args.len()));
            if !r.snaps.contains_key(&st) {
                let ts = std::time::Instant::now();
                let v = unsafe { std::slice::from_raw_parts(st as *const u8, bytes) }.to_vec();
                r.snaps.insert(st, (v, el));
                r.snap += ts.elapsed().as_secs_f64();
            }
            args.push((st, (p - st) / el));
        }
    }
    let t = std::time::Instant::now();
    let s = go();
    let secs = t.elapsed().as_secs_f64();
    REC.lock().unwrap().as_mut().unwrap().calls.push(Call { f, n, args, ints: ints.to_vec(), reals: reals.to_vec(), secs });
    s
}

pub fn iter_end() {
    if !on() { return; }
    ON.store(false, Ordering::Relaxed);
    let r = REC.lock().unwrap().take().unwrap();
    let total = r.t0.unwrap().elapsed().as_secs_f64() - r.snap;
    let names: HashMap<usize, &str> = crate::team::op_names().into_iter().collect();
    let mut by: BTreeMap<&str, (f64, usize)> = BTreeMap::new();
    let mut ops = 0.0;
    for c in &r.calls { let e = by.entry(names[&c.f]).or_insert((0.0, 0)); e.0 += c.secs; e.1 += 1; ops += c.secs; }
    let pops: f64 = r.skipped.values().map(|x| x.0).sum();
    eprintln!("gtrec: iteration {:?}: {:.4} s, recorded ops {:.4} s ({} launches), skipped ops {:.4} s, rest (serial) {:.4} s",
        want(), total, ops, r.calls.len(), pops, total - ops - pops);
    for (k, v) in &by { eprintln!("  cpu {k:12} {:.4} s ×{}", v.0, v.1); }
    for (k, v) in &r.skipped { eprintln!("  skip {k:12} {:.4} s ×{}", v.0, v.1); }
    #[cfg(feature = "gpu")]
    crate::gpureplay::replay(&r, &names);
}
