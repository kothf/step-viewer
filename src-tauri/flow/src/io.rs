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
                let size = match t.as_str() { "f64" => 8, "i32" => 4, "u8" | "i8" => 1, _ => return Err(err("array type")) };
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
pub fn result_block(r: &crate::solve::FlowResult) -> Vec<u8> {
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
    wr.finish()
}
