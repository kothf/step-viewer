//! The page's flow problems and the solver's results as one binary block (src/flow/native.ts writes and reads the
//! same): "MCFL", u32 header length, the header as JSON, padding to 8, then the arrays the header lists
//! (`arrays`: name, type f64 | i32 | u8 | i8, length, byte offset in the data, each at a multiple of 8). Little endian.

use serde_json::{json, Value};
use std::collections::HashMap;

pub const MAGIC: u32 = 0x4c46_434d;

pub struct Block { pub head: Value, data: Vec<u8>, at: usize, arrays: HashMap<String, (String, usize, usize)> }

fn err(s: &str) -> String { format!("E-FL-NATIVE: {s}") }

impl Block {
    pub fn read(bytes: Vec<u8>) -> Result<Block, String> {
        if bytes.len() < 8 || u32::from_le_bytes(bytes[0..4].try_into().unwrap()) != MAGIC { return Err(err("not a flow block")); }
        let hl = u32::from_le_bytes(bytes[4..8].try_into().unwrap()) as usize;
        if 8 + hl > bytes.len() { return Err(err("short header")); }
        let head: Value = serde_json::from_slice(&bytes[8..8 + hl]).map_err(|e| err(&e.to_string()))?;
        let at = (8 + hl).div_ceil(8) * 8;
        let mut arrays = HashMap::new();
        if let Some(list) = head["arrays"].as_array() {
            for a in list {
                let name = a["n"].as_str().unwrap_or("").to_string();
                let t = a["t"].as_str().unwrap_or("").to_string();
                let len = a["l"].as_u64().unwrap_or(0) as usize;
                let off = a["o"].as_u64().unwrap_or(0) as usize;
                let size = match t.as_str() { "f64" => 8, "i32" | "f32" => 4, "u8" | "i8" => 1, _ => return Err(err("array type")) };
                let end = len.checked_mul(size).and_then(|b| b.checked_add(at + off)).ok_or_else(|| err("array size"))?;
                if end > bytes.len() { return Err(err(&format!("array {name} past the end"))); }
                arrays.insert(name, (t, len, off));
            }
        }
        Ok(Block { head, data: bytes, at, arrays })
    }

    pub fn has(&self, name: &str) -> bool { self.arrays.contains_key(name) }

    fn raw(&self, name: &str, t: &str) -> Result<(&[u8], usize), String> {
        let (tt, len, off) = self.arrays.get(name).ok_or_else(|| err(&format!("no array {name}")))?;
        if tt != t { return Err(err(&format!("array {name} is {tt}, not {t}"))); }
        Ok((&self.data[self.at + off..], *len))
    }
    pub fn f64s(&self, name: &str) -> Result<Vec<f64>, String> {
        let (b, n) = self.raw(name, "f64")?;
        Ok((0..n).map(|i| f64::from_le_bytes(b[8 * i..8 * i + 8].try_into().unwrap())).collect())
    }
    pub fn i32s(&self, name: &str) -> Result<Vec<i32>, String> {
        let (b, n) = self.raw(name, "i32")?;
        Ok((0..n).map(|i| i32::from_le_bytes(b[4 * i..4 * i + 4].try_into().unwrap())).collect())
    }
    pub fn u8s(&self, name: &str) -> Result<Vec<u8>, String> { let (b, n) = self.raw(name, "u8")?; Ok(b[..n].to_vec()) }
    pub fn i8s(&self, name: &str) -> Result<Vec<i8>, String> { let (b, n) = self.raw(name, "i8")?; Ok(b[..n].iter().map(|&x| x as i8).collect()) }
}

/// Writes a block: `head` (an object; `arrays` is filled in) and the arrays.
pub struct Writer { head: Value, list: Vec<Value>, data: Vec<u8> }
impl Writer {
    pub fn new(head: Value) -> Writer { Writer { head, list: Vec::new(), data: Vec::new() } }
    fn pad(&mut self) { while self.data.len() % 8 != 0 { self.data.push(0); } }
    pub fn f64s(&mut self, name: &str, v: &[f64]) {
        self.pad();
        self.list.push(json!({ "n": name, "t": "f64", "l": v.len(), "o": self.data.len() }));
        self.data.reserve(8 * v.len());
        for x in v { self.data.extend_from_slice(&x.to_le_bytes()); }
    }
    fn raw(&mut self, name: &str, t: &str, len: usize, bytes: impl Iterator<Item = u8>) {
        self.pad();
        self.list.push(json!({ "n": name, "t": t, "l": len, "o": self.data.len() }));
        self.data.extend(bytes);
    }
    pub fn f32s(&mut self, name: &str, v: &[f32]) { self.raw(name, "f32", v.len(), v.iter().flat_map(|x| x.to_le_bytes())); }
    pub fn i32s(&mut self, name: &str, v: &[i32]) { self.raw(name, "i32", v.len(), v.iter().flat_map(|x| x.to_le_bytes())); }
    pub fn u8s(&mut self, name: &str, v: &[u8]) { self.raw(name, "u8", v.len(), v.iter().copied()); }
    pub fn i8s(&mut self, name: &str, v: &[i8]) { self.raw(name, "i8", v.len(), v.iter().map(|&x| x as u8)); }
    pub fn finish(mut self) -> Vec<u8> {
        self.pad();
        self.head["arrays"] = Value::Array(self.list);
        let h = serde_json::to_vec(&self.head).unwrap();
        let mut out = Vec::with_capacity(16 + h.len() + self.data.len());
        out.extend_from_slice(&MAGIC.to_le_bytes());
        out.extend_from_slice(&(h.len() as u32).to_le_bytes());
        out.extend_from_slice(&h);
        while out.len() % 8 != 0 { out.push(0); }
        out.extend_from_slice(&self.data);
        out
    }
}

/// A solve's result as a block (src/flow/native.ts `readFlowResult`).
pub fn result_block(r: &crate::solve::FlowResult) -> Vec<u8> { result_block_with(r, None) }

/// The result block with what plots need for a grid the page holds without its faces (`plotG0..3`, `plotLim`, `plotGt`).
pub fn result_block_with(r: &crate::solve::FlowResult, plots: Option<&crate::solve::PlotFields>) -> Vec<u8> {
    let mut wr = Writer::new(json!({ "iterations": r.iterations, "converged": r.converged }));
    for (k, v) in [("u", &r.u), ("v", &r.v), ("w", &r.w), ("p", &r.p), ("flux", &r.flux), ("bflux", &r.bflux), ("muW", &r.muW), ("muB", &r.muB)] { wr.f64s(k, v); }
    let hist: Vec<f64> = r.history.iter().flat_map(|h| [h.u, h.v, h.w, h.mass, h.t]).collect();
    wr.f64s("hist", &hist);
    if let (Some(k), Some(om), Some(mt), Some(yp)) = (&r.k, &r.omega, &r.mut_, &r.yPlus) {
        wr.f64s("k", k); wr.f64s("omega", om); wr.f64s("mut", mt); wr.f64s("yPlus", yp);
    }
    if let Some(h) = &r.heat {
        wr.f64s("heatT", &h.T); wr.f64s("heatPatch", &h.patch); wr.f64s("heatWq", &h.wq); wr.f64s("heatWt", &h.wt);
        wr.head["heat"] = json!({ "walls": h.walls });
    }
    if let Some(c) = &r.card {
        wr.head["card"] = json!({ "name": c.name, "iterations": c.iterations, "checked": c.checked, "why": c.why, "redone": c.redone });
    }
    if let Some(mo) = &r.monitor {
        let flat = |v: &Vec<Vec<f64>>| v.iter().flatten().copied().collect::<Vec<f64>>();
        let ff = |v: &Vec<Vec<f32>>| v.iter().flatten().copied().collect::<Vec<f32>>();
        wr.head["monitor"] = json!({ "stop": mo.stop, "hard": mo.hard, "frames": mo.ft.len() });
        wr.f64s("monAt", &mo.at.iter().map(|&x| x as f64).collect::<Vec<_>>());
        wr.f64s("monLoads", &flat(&mo.loads));
        wr.f64s("monWorst", &[mo.worst]);
        wr.f64s("monTimes", &mo.times);
        wr.f64s("monStepLoads", &flat(&mo.step_loads));
        wr.f64s("monOpen", &flat(&mo.open));
        wr.f64s("monFT", &mo.ft);
        wr.f32s("monFU", &ff(&mo.fu)); wr.f32s("monFV", &ff(&mo.fv)); wr.f32s("monFW", &ff(&mo.fw)); wr.f32s("monFP", &ff(&mo.fp));
    }
    if let Some(pf) = plots {
        // drawing only: single precision halves what the page reads
        let f = |v: &Vec<f64>| v.iter().map(|&x| x as f32).collect::<Vec<f32>>();
        for (k, g) in pf.g.iter().enumerate() { wr.f32s(&format!("plotG{k}"), &f(g)); }
        wr.f32s("plotLim", &f(&pf.lim));
        if let Some(gt) = &pf.gt { wr.f32s("plotGt", &f(gt)); }
    }
    wr.finish()
}

/// A mesh request (src/flow/native.ts `regionParts`): head {wallLevel, k, lids (count), seeds (each one's length),
/// porous (count)}, arrays `vec` = lo, hi (mm), h (m), then o, n, r per lid, then the seeds; `tris` (mm), `lid<i>`
/// (loop points, mm), `porous<i>` (mm).
pub fn region_of(bk: &Block) -> Result<crate::mesh::Region, String> {
    let h = &bk.head;
    let vec = bk.f64s("vec")?;
    let nl = h["lids"].as_u64().unwrap_or(0) as usize;
    let sl: Vec<usize> = h["seeds"].as_array().cloned().unwrap_or_default().iter().map(|s| s.as_u64().unwrap_or(0) as usize).collect();
    if vec.len() != 7 + 7 * nl + sl.iter().sum::<usize>() || sl.iter().any(|&n| n != 3 && n != 6) { return Err(err("region numbers")); }
    let v3 = |i: usize| [vec[i], vec[i + 1], vec[i + 2]];
    let tris = bk.f64s("tris")?;
    if tris.len() % 9 != 0 { return Err(err("triangles")); }
    let mut lids = Vec::new();
    for i in 0..nl {
        let at = 7 + 7 * i;
        lids.push(crate::mesh::LidLoop { o: v3(at), n: v3(at + 3), r: vec[at + 6], pts: bk.f64s(&format!("lid{i}"))? });
    }
    let mut seeds = Vec::new();
    let mut at = 7 + 7 * nl;
    for &n in &sl { seeds.push(vec[at..at + n].to_vec()); at += n; }
    let np = h["porous"].as_u64().unwrap_or(0) as usize;
    let mut porous = Vec::new();
    for i in 0..np { porous.push(bk.f64s(&format!("porous{i}"))?); }
    let hh = vec[6];
    if !(hh > 0.0 && hh.is_finite()) { return Err(err("cell size")); }
    let wl = h["wallLevel"].as_i64().unwrap_or(1);
    let k = h["k"].as_u64().unwrap_or(8) as usize;
    let (lo, hi) = (v3(0), v3(3));
    let span = (0..3).map(|a| ((hi[a] - lo[a]) * 1e-3 / hh).ceil()).fold(0.0f64, f64::max);
    if !(span < 16384.0) || !(0..=12).contains(&wl) || !(1..=32).contains(&k) { return Err(err("grid too large")); }
    Ok(crate::mesh::model_region(&tris, lo, hi, &lids, hh, wl, k, &seeds, &porous))
}

/// A region and its grid as a block (src/flow/native.ts `readRegion`).
pub fn region_block(r: &crate::mesh::Region) -> Vec<u8> { region_block_with(r, None, false) }

/// `region_block`; `lite` leaves out what only the solver reads (faces, their links, multigrid blocks, wall probes,
/// cell numbers in the tree), for a grid the shell keeps under `keep` (the page sends that id with its problems).
pub fn region_block_with(r: &crate::mesh::Region, keep: Option<u64>, lite: bool) -> Vec<u8> {
    let b = &r.built; let m = &b.mesh;
    let full = !lite;
    let f = |v: &'static str| full || !matches!(v, "fA" | "fd" | "fw" | "fro" | "frn" | "wallR" | "wallH" | "fo" | "fn" | "skew" | "skewAt" | "wallP" | "fso" | "fsn" | "agg" | "ci" | "fa" | "fskew");
    let mut wr = Writer::new(json!({
        "nc": m.nc, "nf": m.nf, "nb": m.nb, "nagg": m.nagg, "two": m.two, "hanging": b.hanging,
        "box": { "n": b.bx.n, "h": [b.bx.h[0], b.bx.h[1], b.bx.h[2]], "o": b.bx.o },
        "pockets": b.pockets, "pocketVolume": b.pocket_volume, "alone": b.alone,
        "volume": r.volume, "lidArea": r.lid_area, "lidCentre": r.lid_centre, "porous": r.porous.len(), "leak": b.leak.is_some(),
        "lite": lite, "keep": keep,
    }));
    for (k, v) in [("cx", &m.cx), ("cs", &m.cs), ("vol", &m.vol), ("share", &m.share), ("fA", &m.fA), ("fd", &m.fd), ("fw", &m.fw),
        ("fro", &m.fro), ("frn", &m.frn), ("bA", &m.bA), ("bd", &m.bd), ("bx", &m.bx), ("bn", &m.bn), ("wallA", &m.wallA), ("wallN", &m.wallN),
        ("wallD", &m.wallD), ("wallT", &m.wallT), ("fluidC", &m.fluidC), ("wallR", &m.wallR), ("wallH", &m.wallH)] { if f(k) { wr.f64s(k, v); } }
    for (k, v) in [("fo", &m.fo), ("fn", &m.fnb), ("skew", &m.skew), ("skewAt", &m.skewAt), ("bcell", &m.bcell), ("bpatch", &m.bpatch),
        ("wallP", &m.wallP), ("ptr", &m.ptr), ("adj", &m.adj), ("fso", &m.fso), ("fsn", &m.fsn), ("agg", &m.agg), ("ci", &b.ci)] { if f(k) { wr.i32s(k, v); } }
    for (k, v) in [("level", &m.level), ("fa", &m.fa), ("fskew", &m.fskew), ("baxis", &m.baxis), ("bopp", &m.bopp)] { if f(k) { wr.u8s(k, v); } }
    wr.i8s("bsign", &m.bsign);
    let mut ks: Vec<(&i64, &i32)> = b.index.iter().collect();
    ks.sort();
    wr.f64s("ikey", &ks.iter().map(|(k, _)| **k as f64).collect::<Vec<_>>());
    wr.i32s("ival", &ks.iter().map(|(_, v)| **v).collect::<Vec<_>>());
    if let Some(l) = &b.leak { wr.f64s("leak", l); }
    for (i, p) in r.porous.iter().enumerate() { wr.f64s(&format!("porous{i}"), p); }
    wr.finish()
}
