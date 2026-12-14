//! Card team (env MC_FLOW_CARD): the team ops run on arrays kept apart from the host's, as on a graphics card,
//! and the serial code between them asks for what it reads (`rd`) and says what it writes (`wr`). The first
//! back end, "mirror", keeps the copies in host memory and runs the same CPU ops on them: a missed `rd` or `wr`
//! changes the answer against a plain run bit for bit, so it checks where the transfers go and counts their bytes.

use crate::ops::Ip;
use std::collections::{BTreeMap, HashSet};
use std::sync::atomic::{AtomicBool, AtomicU8, Ordering};
use std::sync::Mutex;

static ON: AtomicBool = AtomicBool::new(false);
static ROUTE: AtomicBool = AtomicBool::new(false);
static GPU: AtomicBool = AtomicBool::new(false);

#[derive(Clone, Copy, PartialEq, Debug)]
enum St { Host, Card, Both }

/// `el` = element size (8 = f64 → card F, 4 = i32 / 1 = u8 → card I), `off` = its place in that arena (gpu).
struct Reg { bytes: usize, st: St, mirror: Vec<u64>, el: usize, off: u64 }

#[derive(Default, Clone)]
pub struct Stats { pub up: usize, pub down: usize, pub ups: usize, pub downs: usize, pub unmapped: usize, pub ops: usize, pub tags: BTreeMap<String, (usize, usize)> }

#[derive(Default)]
struct Card {
    regs: BTreeMap<usize, Reg>, wset: HashSet<usize>, stats: Stats, warned: bool, check: bool, found: usize, ro: Vec<(usize, u64, usize)>,
    /// gpucheck: per (op, arg) the largest difference and the largest value; arg 99 = the op's sum.
    errs: BTreeMap<(&'static str, usize), (f64, f64)>,
    names: std::collections::HashMap<usize, &'static str>,
    #[cfg(feature = "gpu")] gpu: Option<crate::cardgpu::Gpu>,
    /// gpu: index lists on the card by (place, length, hash), and the scratch room in F (place, size).
    #[cfg(feature = "gpu")] gidx: std::collections::HashMap<(usize, usize, u64), u64>,
    #[cfg(feature = "gpu")] scratch: (u64, u64),
}

/// A region the card has no room for: its ops run on the processor.
const HOST_ONLY: u64 = u64::MAX;

const POISON: u64 = 0x7ff8_dead_7ff8_dead;

fn poison(start: usize, r: &Reg) {
    let n = r.bytes / 8;
    let h = unsafe { std::slice::from_raw_parts_mut(start as *mut u64, n) };
    h.fill(POISON);
}
fn poisoned(start: usize, r: &Reg) -> bool {
    let h = unsafe { std::slice::from_raw_parts(start as *const u64, r.bytes / 8) };
    h.iter().all(|&x| x == POISON)
}
fn hash(r: &Reg) -> u64 { let mut h = 0xcbf29ce484222325u64; for &x in &r.mirror { h = (h ^ x).wrapping_mul(0x100000001b3); } h }
fn same(start: usize, r: &Reg) -> bool {
    let h = unsafe { std::slice::from_raw_parts(start as *const u8, r.bytes) };
    let m = unsafe { std::slice::from_raw_parts(r.mirror.as_ptr() as *const u8, r.bytes) };
    h == m
}

static CARD: Mutex<Option<Card>> = Mutex::new(None);

/// Which back end the env asks for ("mirror", "check", "gpu", "gpucheck"), if any.
pub fn wanted() -> Option<String> { std::env::var("MC_FLOW_CARD").ok().filter(|s| !s.is_empty() && s != "0") }

/// The back end for a solve: the env's, else the page's switch (`"on"` = the graphics card, checked against the
/// processor over the first iterations the first time in this process).
pub fn mode_for(setting: Option<&str>) -> Option<String> {
    if let Some(w) = wanted() { return Some(w); }
    match setting { Some("on") => Some("auto".into()), _ => None }
}

/// Iterations the card's answers are checked against the processor's on first use, and how far they may differ.
pub const CHECK_ITERS: usize = 3;
pub const CHECK_TOL: f64 = 1e-3;
/// 0 = not checked yet in this process, 1 = good, 2 = differed.
static VERDICT: AtomicU8 = AtomicU8::new(0);
static VERDICT_WHY: Mutex<String> = Mutex::new(String::new());
/// What went wrong on the card (memory, lost device), if anything: the solve then goes on on the processor.
static FAIL: Mutex<Option<String>> = Mutex::new(None);

pub fn fail(why: String) { let mut f = FAIL.lock().unwrap(); if f.is_none() { eprintln!("card: {why}"); *f = Some(why); } }
pub fn failure() -> Option<String> { FAIL.lock().unwrap().clone() }
fn failed() -> bool { FAIL.lock().unwrap().is_some() }

#[inline]
pub fn on() -> bool { ON.load(Ordering::Relaxed) }
#[inline]
pub fn routing() -> bool { ROUTE.load(Ordering::Relaxed) }
/// The processor's answers are kept (check modes), so the fields are right whatever the card did.
pub fn checking() -> bool { CARD.lock().unwrap().as_ref().map_or(false, |c| c.check) }

/// Starts a back end (`mode_for`); the card's name, or why the solve stays on the processor.
pub fn install(mode: &str) -> Result<String, String> {
    let mut w = mode.to_string();
    if w == "auto" {
        match VERDICT.load(Ordering::Relaxed) {
            1 => w = "gpu".into(),
            2 => return Err(VERDICT_WHY.lock().unwrap().clone()),
            _ => w = "gpucheck".into(),
        }
    }
    let mut slot = CARD.lock().unwrap();
    if slot.is_some() { return Err("the graphics card is busy with another flow solve".into()); }
    *FAIL.lock().unwrap() = None;
    let check = w == "check" || w == "gpucheck";
    let mut c = Card { check, names: crate::team::op_names().into_iter().collect(), ..Card::default() };
    #[allow(unused_mut)]
    let mut name = String::from("mirror");
    if w.starts_with("gpu") {
        #[cfg(feature = "gpu")]
        {
            let mut names: Vec<&'static str> = c.names.values().copied().collect();
            names.extend(["xgather", "xscatter"]);
            match crate::cardgpu::Gpu::new(&names) {
                Ok(g) => { eprintln!("card: {}", g.name); name = g.name.clone(); c.gpu = Some(g); GPU.store(true, Ordering::Relaxed); }
                Err(e) => { eprintln!("card: {e}, processor only"); return Err(e); }
            }
        }
        #[cfg(not(feature = "gpu"))]
        { eprintln!("card: built without the gpu feature, processor only"); return Err("this build has no graphics card solver".into()); }
    }
    *slot = Some(c);
    ON.store(true, Ordering::Relaxed);
    ROUTE.store(true, Ordering::Relaxed);
    Ok(name)
}

/// After the first-use check: the largest difference against the processor (relative to each array's largest
/// value) over the ops checked so far; `keep` = good enough, so the card goes on alone.
pub fn check_verdict(auto: bool) -> Result<f64, String> {
    let mut g = CARD.lock().unwrap();
    let Some(c) = g.as_mut() else { return Err("no card".into()) };
    let worst = c.errs.values().map(|e| if e.1 > 0.0 { e.0 / e.1 } else if e.0 > 0.0 { f64::INFINITY } else { 0.0 }).fold(0.0f64, f64::max);
    let ok = worst.is_finite() && worst <= CHECK_TOL;
    if auto {
        if ok { VERDICT.store(1, Ordering::Relaxed); }
        else {
            let why = format!("its answers differed from the processor's by {worst:.1e} in the check");
            *VERDICT_WHY.lock().unwrap() = why.clone();
            VERDICT.store(2, Ordering::Relaxed);
        }
    }
    if ok { c.check = false; Ok(worst) } else { Err(format!("its answers differed from the processor's by {worst:.1e} in the check")) }
}

#[inline]
pub fn gpu() -> bool { GPU.load(Ordering::Relaxed) }

/// Brings every array home and stops; returns the totals.
pub fn uninstall() -> Stats {
    sync_all();
    ROUTE.store(false, Ordering::Relaxed);
    ON.store(false, Ordering::Relaxed);
    GPU.store(false, Ordering::Relaxed);
    let c = CARD.lock().unwrap().take();
    let Some(c) = c else { return Stats::default() };
    if !c.errs.is_empty() {
        eprintln!("card check: largest difference / largest value per op argument (99 = sum):");
        let mut v: Vec<_> = c.errs.iter().map(|(k, e)| (*k, e.0 / e.1.max(1e-300), e.1)).collect();
        v.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));
        for ((nm, ai), r, mx) in v { eprintln!("  {nm:>12} {ai:>2}  {r:.2e}  (max {mx:.3e})"); }
    }
    #[cfg(feature = "gpu")]
    if let Some(g) = c.gpu.as_ref() { eprintln!("card: {} launches, {} submits, F {} I {} elements", g.launches, g.submits, g.ftop, g.itop); }
    let host: Vec<_> = c.stats.tags.iter().filter(|(k, _)| k.starts_with("host ")).collect();
    if !host.is_empty() { eprintln!("card: on the processor: {}", host.iter().map(|(k, v)| format!("{} ×{}", &k[5..], v.0)).collect::<Vec<_>>().join(", ")); }
    c.stats
}

/// Ops run on the host arrays until `resume` (the pressure solve has its own path).
pub fn pause() { if on() { ROUTE.store(false, Ordering::Relaxed); } }
pub fn resume() { if on() { ROUTE.store(true, Ordering::Relaxed); } }

pub fn stats() -> Stats { CARD.lock().unwrap().as_ref().map(|c| c.stats.clone()).unwrap_or_default() }
pub fn take_stats() -> Stats {
    let mut g = CARD.lock().unwrap();
    g.as_mut().map(|c| { let s = std::mem::take(&mut c.stats); c.warned = s.unmapped > 0 || c.warned; s }).unwrap_or_default()
}

fn find(regs: &BTreeMap<usize, Reg>, p: usize) -> Option<usize> {
    regs.range(..=p).next_back().filter(|(s, r)| p < *s + r.bytes.max(1)).map(|(s, _)| *s)
}

#[cfg(feature = "gpu")]
type G = Option<crate::cardgpu::Gpu>;
#[cfg(not(feature = "gpu"))]
type G = ();

#[cfg(feature = "gpu")]
fn gdown(g: &mut crate::cardgpu::Gpu, start: usize, r: &Reg) {
    if r.off == HOST_ONLY { return; }
    let n = r.bytes / r.el;
    match r.el {
        8 => g.read_f(r.off, unsafe { std::slice::from_raw_parts_mut(start as *mut f64, n) }),
        4 => { let v = g.read(Some(false), r.off, n as u64); unsafe { std::slice::from_raw_parts_mut(start as *mut u32, n) }.copy_from_slice(&v); }
        _ => { let v = g.read(Some(false), r.off, n as u64); let h = unsafe { std::slice::from_raw_parts_mut(start as *mut u8, n) }; for (o, x) in h.iter_mut().zip(v) { *o = x as u8; } }
    }
}
#[cfg(feature = "gpu")]
fn gup(g: &mut crate::cardgpu::Gpu, start: usize, r: &Reg) {
    if r.off == HOST_ONLY { return; }
    let n = r.bytes / r.el;
    match r.el {
        8 => g.upload_f(r.off, unsafe { std::slice::from_raw_parts(start as *const f64, n) }),
        4 => g.upload_i(r.off, unsafe { std::slice::from_raw_parts(start as *const i32, n) }),
        _ => { let h = unsafe { std::slice::from_raw_parts(start as *const u8, n) }; let v: Vec<i32> = h.iter().map(|&x| x as i32).collect(); g.upload_i(r.off, &v); }
    }
}

#[allow(unused_variables)]
fn down(gpu: &mut G, start: usize, r: &mut Reg) {
    #[cfg(feature = "gpu")]
    if let Some(g) = gpu.as_mut() { gdown(g, start, r); return; }
    unsafe { std::ptr::copy_nonoverlapping(r.mirror.as_ptr() as *const u8, start as *mut u8, r.bytes); }
}
#[allow(unused_variables)]
fn up(gpu: &mut G, start: usize, r: &mut Reg) {
    #[cfg(feature = "gpu")]
    if let Some(g) = gpu.as_mut() { gup(g, start, r); return; }
    unsafe { std::ptr::copy_nonoverlapping(start as *const u8, r.mirror.as_mut_ptr() as *mut u8, r.bytes); }
}
fn gpu_of(c: &mut Card) -> &mut G {
    #[cfg(feature = "gpu")] { &mut c.gpu }
    #[cfg(not(feature = "gpu"))] { static mut U: () = (); #[allow(static_mut_refs)] unsafe { &mut U } }
}

/// A slice handed to an op (solve.rs `a`/`w`); `write` = the op may change it.
pub fn note(p: usize, bytes: usize, write: bool, el: usize) {
    if !on() || bytes == 0 { return; }
    let mut g = CARD.lock().unwrap();
    let c = match g.as_mut() { Some(c) => c, None => return };
    if write { c.wset.insert(p); }
    if let Some(s) = find(&c.regs, p) {
        if p + bytes <= s + c.regs[&s].bytes { return; }
    }
    // New or larger: bring the regions it overlaps home and replace them.
    let over: Vec<usize> = c.regs.range(..p + bytes).filter(|(s, r)| *s + r.bytes > p).map(|(s, _)| *s).collect();
    let (mut lo, mut hi) = (p, p + bytes);
    for s in over {
        let mut r = c.regs.remove(&s).unwrap();
        if r.el != el && gpu() { fail(format!("an array was seen with elements of {} and {el} bytes", r.el)); }
        if r.st == St::Card { down(gpu_of(c), s, &mut r); }
        lo = lo.min(s); hi = hi.max(s + r.bytes);
        if c.wset.remove(&s) { c.wset.insert(lo); }
    }
    let n = hi - lo;
    #[allow(unused_mut)]
    let mut off = 0;
    #[cfg(feature = "gpu")]
    if let Some(g) = c.gpu.as_mut() {
        off = if (lo - p) % el != 0 || n % el != 0 { fail("an array not of whole elements".into()); HOST_ONLY }
            else { g.alloc(el == 8, (n / el) as u64).unwrap_or_else(|e| { fail(e); HOST_ONLY }) };
    }
    let mirror = if gpu() { Vec::new() } else { vec![0; n.div_ceil(8)] };
    c.regs.insert(lo, Reg { bytes: n, st: St::Host, mirror, el, off });
}

/// Team::run: the card addresses of an op's arrays, uploading what the host changed.
pub fn before(f: usize, arrays: &[Ip]) -> Vec<Ip> {
    let mut g = CARD.lock().unwrap();
    let c = g.as_mut().unwrap();
    c.stats.ops += 1;
    let mut out = Vec::with_capacity(arrays.len());
    for (ai, &x) in arrays.iter().enumerate() {
        let p = x as usize;
        if p < 4096 { out.push(x); continue; }
        match find(&c.regs, p) {
            None => {
                c.stats.unmapped += 1;
                if !c.warned { c.warned = true; eprintln!("card: op {} array {:#x} not noted", name(f), p); }
                out.push(x);
            }
            Some(s) => {
                let r = c.regs.get_mut(&s).unwrap();
                if c.check && c.found < 20 {
                    let bad = match r.st { St::Both => !same(s, r), St::Card => !poisoned(s, r), St::Host => false };
                    if bad { c.found += 1; eprintln!("card check: before op {} arg {ai} (ops {}) the host changed {:#x} (+{}, {} B, {:?}) without wr", name(f), c.stats.ops, s, p - s, r.bytes, r.st); }
                }
                if r.st == St::Host {
                    unsafe { std::ptr::copy_nonoverlapping(s as *const u8, r.mirror.as_mut_ptr() as *mut u8, r.bytes); } r.st = St::Both;
                    c.stats.up += r.bytes; c.stats.ups += 1;
                    let e = c.stats.tags.entry(format!("up {}", name(f))).or_insert((0, 0)); e.0 += 1; e.1 += r.bytes;
                }
                if c.check && !c.wset.contains(&p) { c.ro.push((s, hash(r), ai)); }
                out.push((r.mirror.as_ptr() as usize + (p - s)) as Ip);
            }
        }
    }
    out
}

/// Team::run after the op: the arrays it may write now live on the card only.
pub fn after(arrays: &[Ip]) {
    let mut g = CARD.lock().unwrap();
    let c = g.as_mut().unwrap();
    for (s, h, ai) in std::mem::take(&mut c.ro) {
        if let Some(r) = c.regs.get(&s) { if hash(r) != h && c.found < 20 { c.found += 1; eprintln!("card check: op (ops {}) wrote arg {ai} handed read-only", c.stats.ops); } }
    }
    for &x in arrays {
        let p = x as usize;
        if p < 4096 || !c.wset.contains(&p) { continue; }
        if let Some(s) = find(&c.regs, p) {
            let r = c.regs.get_mut(&s).unwrap();
            r.st = St::Card;
            if c.check && r.bytes % 8 == 0 { poison(s, r); }
        }
    }
}

fn name(f: usize) -> &'static str {
    crate::team::op_names().into_iter().find(|x| x.0 == f).map(|x| x.1).unwrap_or("?")
}

fn rd_at(tag: &str, p: usize) {
    let mut g = CARD.lock().unwrap();
    let c = match g.as_mut() { Some(c) => c, None => return };
    if let Some(s) = find(&c.regs, p) {
        let mut r = c.regs.remove(&s).unwrap();
        if r.st == St::Card {
            down(gpu_of(c), s, &mut r); r.st = St::Both;
            c.stats.down += r.bytes; c.stats.downs += 1;
            let e = c.stats.tags.entry(format!("down {tag}")).or_insert((0, 0)); e.0 += 1; e.1 += r.bytes;
        }
        c.regs.insert(s, r);
    }
}

/// The host is about to read `v`.
#[inline]
pub fn rd<T>(tag: &str, v: &[T]) { if on() && !v.is_empty() { rd_at(tag, v.as_ptr() as usize); } }

/// The host is about to change `v` (it may read it too).
#[inline]
pub fn wr<T>(tag: &str, v: &[T]) {
    if !on() || v.is_empty() { return; }
    let p = v.as_ptr() as usize;
    rd_at(tag, p);
    let mut g = CARD.lock().unwrap();
    if let Some(c) = g.as_mut() {
        if let Some(s) = find(&c.regs, p) { c.regs.get_mut(&s).unwrap().st = St::Host; }
    }
}

fn ihash(v: &[u32]) -> u64 { let mut h = 0xcbf29ce484222325u64; for &x in v { h = (h ^ x as u64).wrapping_mul(0x100000001b3); } h }

/// Card places for some elements of an f64 array: (index list in I, scratch in F, the array's first element in F).
#[cfg(feature = "gpu")]
fn gplaces(c: &mut Card, s: usize, base: usize, idx: &[u32]) -> Option<(u64, u64, u64)> {
    let r = &c.regs[&s];
    if r.off == HOST_ONLY || r.el != 8 { return None; }
    let src = r.off + ((base - s) / 8) as u64;
    let g = c.gpu.as_mut()?;
    let key = (idx.as_ptr() as usize, idx.len(), ihash(idx));
    let io = match c.gidx.get(&key) {
        Some(&o) => o,
        None => {
            let o = g.alloc(false, idx.len() as u64).map_err(fail).ok()?;
            let v: Vec<i32> = idx.iter().map(|&x| x as i32).collect();
            g.upload_i(o, &v);
            c.gidx.insert(key, o); o
        }
    };
    if c.scratch.1 < idx.len() as u64 {
        let n = (idx.len() as u64).max(c.scratch.1 * 2);
        c.scratch = (g.alloc(true, n).map_err(fail).ok()?, n);
    }
    Some((io, c.scratch.0, src))
}

/// The host is about to read `v[idx[k]]` only: those elements come home, the rest stays where it is.
pub fn rd_some(tag: &str, v: &mut [f64], idx: &[u32]) {
    if !on() || v.is_empty() { return; }
    let p = v.as_ptr() as usize;
    if idx.is_empty() { return; }
    let mut g = CARD.lock().unwrap();
    let c = match g.as_mut() { Some(c) => c, None => return };
    let Some(s) = find(&c.regs, p) else { return };
    if c.regs[&s].st != St::Card { return; }
    if c.check { drop(g); rd_at(tag, p); return; }
    let h = v;
    #[cfg(feature = "gpu")]
    if c.gpu.is_some() {
        let Some((io, sc, src)) = gplaces(c, s, p, idx) else { drop(g); rd_at(tag, p); return };
        let gp = c.gpu.as_mut().unwrap();
        gp.launch("xgather", idx.len(), &[src as u32, io as u32, sc as u32], &[]);
        let mut out = vec![0.0; idx.len()];
        gp.read_f(sc, &mut out);
        for (k, &i) in idx.iter().enumerate() { h[i as usize] = out[k]; }
        c.stats.down += idx.len() * 8; c.stats.downs += 1;
        let e = c.stats.tags.entry(format!("down {tag} (some)")).or_insert((0, 0)); e.0 += 1; e.1 += idx.len() * 8;
        return;
    }
    let m = unsafe { std::slice::from_raw_parts((c.regs[&s].mirror.as_ptr() as usize + (p - s)) as *const f64, h.len()) };
    for &i in idx { h[i as usize] = m[i as usize]; }
    c.stats.down += idx.len() * 8; c.stats.downs += 1;
    let e = c.stats.tags.entry(format!("down {tag} (some)")).or_insert((0, 0)); e.0 += 1; e.1 += idx.len() * 8;
}

/// The host is about to write `v[idx[k]]` only (and read nothing else of it): call `put_some` after.
pub fn wr_some(tag: &str, v: &[f64]) {
    if !on() || v.is_empty() { return; }
    if checking() { wr(tag, v); }
}

/// After `wr_some`: the elements the host wrote go to the card; a region the card held stays there.
pub fn put_some(tag: &str, v: &[f64], idx: &[u32]) {
    if !on() || v.is_empty() || idx.is_empty() { return; }
    let p = v.as_ptr() as usize;
    let mut g = CARD.lock().unwrap();
    let c = match g.as_mut() { Some(c) => c, None => return };
    if c.check { return; }
    let Some(s) = find(&c.regs, p) else { return };
    if c.regs[&s].st == St::Host { return; }
    let h = unsafe { std::slice::from_raw_parts(p as *const f64, v.len()) };
    #[cfg(feature = "gpu")]
    if c.gpu.is_some() {
        if c.regs[&s].off == HOST_ONLY { return; }
        let Some((io, sc, src)) = gplaces(c, s, p, idx) else {
            fail("a partial write could not reach the graphics card".into()); return;
        };
        let gp = c.gpu.as_mut().unwrap();
        let vals: Vec<f64> = idx.iter().map(|&i| h[i as usize]).collect();
        gp.upload_f(sc, &vals);
        gp.launch("xscatter", idx.len(), &[src as u32, io as u32, sc as u32], &[]);
        c.stats.up += idx.len() * 8; c.stats.ups += 1;
        let e = c.stats.tags.entry(format!("up {tag} (some)")).or_insert((0, 0)); e.0 += 1; e.1 += idx.len() * 8;
        return;
    }
    let m = unsafe { std::slice::from_raw_parts_mut((c.regs[&s].mirror.as_ptr() as usize + (p - s)) as *mut f64, v.len()) };
    for &i in idx { m[i as usize] = h[i as usize]; }
    c.stats.up += idx.len() * 8; c.stats.ups += 1;
    let e = c.stats.tags.entry(format!("up {tag} (some)")).or_insert((0, 0)); e.0 += 1; e.1 += idx.len() * 8;
}

/// Everything home (monitors, results).
pub fn sync_all() {
    if !on() { return; }
    let mut g = CARD.lock().unwrap();
    let c = match g.as_mut() { Some(c) => c, None => return };
    let keys: Vec<usize> = c.regs.iter().filter(|(_, r)| r.st == St::Card).map(|(s, _)| *s).collect();
    for s in keys {
        let mut r = c.regs.remove(&s).unwrap();
        down(gpu_of(c), s, &mut r); r.st = St::Both; c.stats.down += r.bytes; c.stats.downs += 1;
        c.regs.insert(s, r);
    }
}

/// Team::run with a card (gpu modes): the op on the card when it has a twin and every array lives there, else on
/// the host after bringing its arrays home. gpucheck runs both and keeps the processor's answer, so every op is
/// checked on its own inputs.
#[cfg(feature = "gpu")]
pub fn gpu_op(f: usize, n: usize, arrays: &[Ip], ints: &[isize], reals: &[f64], cpu: &mut dyn FnMut(&[Ip]) -> f64) -> f64 {
    let mut gd = CARD.lock().unwrap();
    let c = gd.as_mut().unwrap();
    c.stats.ops += 1;
    let nm = c.names.get(&f).copied().unwrap_or("?");
    let mut ok = !failed() && c.gpu.as_ref().unwrap().has(nm).is_some() && arrays.len() + ints.len() <= 47 && reals.len() <= 16;
    let mut at: Vec<Option<usize>> = Vec::with_capacity(arrays.len());
    for &x in arrays {
        let p = x as usize;
        if p < 4096 { at.push(None); continue; }
        match find(&c.regs, p) {
            None => {
                c.stats.unmapped += 1; ok = false;
                if !c.warned { c.warned = true; eprintln!("card: op {nm} array {p:#x} not noted"); }
                at.push(None);
            }
            Some(s) => { if (c.wset.contains(&p) && c.regs[&s].el != 8) || c.regs[&s].off == HOST_ONLY { ok = false; } at.push(Some(s)); }
        }
    }
    let written: Vec<usize> = {
        let mut w: Vec<usize> = arrays.iter().zip(&at).filter(|(x, s)| s.is_some() && c.wset.contains(&(**x as usize))).map(|(_, s)| s.unwrap()).collect();
        w.sort(); w.dedup(); w
    };
    if !ok {
        for s in at.iter().flatten() {
            let mut r = c.regs.remove(s).unwrap();
            if r.st == St::Card { down(&mut c.gpu, *s, &mut r); r.st = St::Both; c.stats.down += r.bytes; c.stats.downs += 1;
                let e = c.stats.tags.entry(format!("down for {nm}")).or_insert((0, 0)); e.0 += 1; e.1 += r.bytes; }
            c.regs.insert(*s, r);
        }
        let e = c.stats.tags.entry(format!("host {nm}")).or_insert((0, 0)); e.0 += 1;
        let sum = cpu(arrays);
        for s in &written { c.regs.get_mut(s).unwrap().st = St::Host; }
        return sum;
    }
    let g = c.gpu.as_mut().unwrap();
    for s in at.iter().flatten() {
        let r = c.regs.get_mut(s).unwrap();
        if r.st == St::Host { gup(g, *s, r); r.st = St::Both; c.stats.up += r.bytes; c.stats.ups += 1;
            let e = c.stats.tags.entry(format!("up {nm}")).or_insert((0, 0)); e.0 += 1; e.1 += r.bytes; }
    }
    let mut args: Vec<u32> = Vec::with_capacity(arrays.len() + ints.len());
    for (&x, s) in arrays.iter().zip(&at) {
        match s {
            None => args.push(x as u32),
            Some(s) => { let r = &c.regs[s]; args.push((r.off + ((x as usize - s) / r.el) as u64) as u32); }
        }
    }
    for &v in ints { args.push(v as i32 as u32); }
    let sg = g.launch(nm, n, &args, reals).unwrap_or(0.0);
    if !c.check {
        for s in &written { c.regs.get_mut(s).unwrap().st = St::Card; }
        return sg;
    }
    let gout: Vec<(usize, Vec<f64>)> = written.iter().map(|s| { let r = &c.regs[s]; let mut v = vec![0.0; r.bytes / 8]; g.read_f(r.off, &mut v); (*s, v) }).collect();
    let sc = cpu(arrays);
    for (s, v) in gout {
        let h = unsafe { std::slice::from_raw_parts(s as *const f64, v.len()) };
        let ai = arrays.iter().zip(&at).position(|(_, q)| *q == Some(s)).unwrap_or(0);
        let (mut d, mut m) = (0.0f64, 0.0f64);
        for (a, b) in v.iter().zip(h) {
            if !b.is_finite() { continue; }
            m = m.max(b.abs());
            let e = if a.is_finite() { (a - b).abs() } else { f64::INFINITY };
            d = d.max(e);
        }
        let e = c.errs.entry((nm, ai)).or_insert((0.0, 0.0)); e.0 = e.0.max(d); e.1 = e.1.max(m);
        c.regs.get_mut(&s).unwrap().st = St::Host;
    }
    if c.gpu.as_ref().unwrap().has(nm) == Some(true) {
        let e = c.errs.entry((nm, 99)).or_insert((0.0, 0.0)); e.0 = e.0.max((sg - sc).abs()); e.1 = e.1.max(sc.abs());
    }
    sc
}
