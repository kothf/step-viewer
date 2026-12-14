//! Card team (env MC_FLOW_CARD): the team ops run on arrays kept apart from the host's, as on a graphics card,
//! and the serial code between them asks for what it reads (`rd`) and says what it writes (`wr`). The first
//! back end, "mirror", keeps the copies in host memory and runs the same CPU ops on them: a missed `rd` or `wr`
//! changes the answer against a plain run bit for bit, so it checks where the transfers go and counts their bytes.

use crate::ops::Ip;
use std::collections::{BTreeMap, HashSet};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;

static ON: AtomicBool = AtomicBool::new(false);
static ROUTE: AtomicBool = AtomicBool::new(false);

#[derive(Clone, Copy, PartialEq, Debug)]
enum St { Host, Card, Both }

struct Reg { bytes: usize, st: St, mirror: Vec<u64> }

#[derive(Default, Clone)]
pub struct Stats { pub up: usize, pub down: usize, pub ups: usize, pub downs: usize, pub unmapped: usize, pub ops: usize, pub tags: BTreeMap<String, (usize, usize)> }

#[derive(Default)]
struct Card { regs: BTreeMap<usize, Reg>, wset: HashSet<usize>, stats: Stats, warned: bool, check: bool, found: usize, ro: Vec<(usize, u64, usize)> }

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

/// Which back end the env asks for ("mirror"), if any.
pub fn wanted() -> Option<String> { std::env::var("MC_FLOW_CARD").ok().filter(|s| !s.is_empty() && s != "0") }

#[inline]
pub fn on() -> bool { ON.load(Ordering::Relaxed) }
#[inline]
pub fn routing() -> bool { ROUTE.load(Ordering::Relaxed) }

pub fn install() {
    let check = wanted().as_deref() == Some("check");
    *CARD.lock().unwrap() = Some(Card { check, ..Card::default() });
    ON.store(true, Ordering::Relaxed);
    ROUTE.store(true, Ordering::Relaxed);
}

/// Brings every array home and stops; returns the totals.
pub fn uninstall() -> Stats {
    sync_all();
    ROUTE.store(false, Ordering::Relaxed);
    ON.store(false, Ordering::Relaxed);
    CARD.lock().unwrap().take().map(|c| c.stats).unwrap_or_default()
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

fn down(start: usize, r: &mut Reg) {
    unsafe { std::ptr::copy_nonoverlapping(r.mirror.as_ptr() as *const u8, start as *mut u8, r.bytes); }
}
fn up(start: usize, r: &mut Reg) {
    unsafe { std::ptr::copy_nonoverlapping(start as *const u8, r.mirror.as_mut_ptr() as *mut u8, r.bytes); }
}

/// A slice handed to an op (solve.rs `a`/`w`); `write` = the op may change it.
pub fn note(p: usize, bytes: usize, write: bool) {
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
        if r.st == St::Card { down(s, &mut r); }
        lo = lo.min(s); hi = hi.max(s + r.bytes);
        if c.wset.remove(&s) { c.wset.insert(lo); }
    }
    let n = hi - lo;
    c.regs.insert(lo, Reg { bytes: n, st: St::Host, mirror: vec![0; n.div_ceil(8)] });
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
                    up(s, r); r.st = St::Both;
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
        let r = c.regs.get_mut(&s).unwrap();
        if r.st == St::Card {
            down(s, r); r.st = St::Both;
            c.stats.down += r.bytes; c.stats.downs += 1;
            let e = c.stats.tags.entry(format!("down {tag}")).or_insert((0, 0)); e.0 += 1; e.1 += r.bytes;
        }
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

/// Everything home (monitors, results).
pub fn sync_all() {
    if !on() { return; }
    let mut g = CARD.lock().unwrap();
    let c = match g.as_mut() { Some(c) => c, None => return };
    for (s, r) in c.regs.iter_mut() {
        if r.st == St::Card { down(*s, r); r.st = St::Both; c.stats.down += r.bytes; c.stats.downs += 1; }
    }
}
