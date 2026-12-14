//! The flow solver of src/flow natively, for the desktop shell: no 4 GB WebAssembly memory, all cores. The loops are
//! the WebAssembly kernel's own source (native/sim-kernel/src/flowops.rs) and the serial code between them follows
//! src/flow/solve.ts and amg.ts line by line, so a native solve gives the browser's numbers bit for bit.
#![allow(non_snake_case, clippy::too_many_arguments, clippy::needless_range_loop)]

#[path = "../../../native/sim-kernel/src/flowops.rs"]
pub mod ops;
pub mod amg;
pub mod io;
pub mod solve;
pub mod team;
pub mod sst;
pub mod energy;
pub mod body;
pub mod mesh;
pub mod monitor;
pub mod gpuplan;
pub mod gtrec;
pub mod card;
#[cfg(feature = "gpu")]
pub mod gpureplay;
#[cfg(feature = "gpu")]
pub mod gpu;
#[cfg(feature = "gpu")]
pub mod cardgpu;

/// JavaScript's `Math.max` of two: NaN when either is NaN.
#[inline]
pub fn jmax(a: f64, b: f64) -> f64 { if a.is_nan() || b.is_nan() { f64::NAN } else if a > b { a } else if b > a { b } else if a == 0.0 && b == 0.0 { if a.is_sign_negative() { b } else { a } } else { a } }
/// JavaScript's `Math.min` of two.
#[inline]
pub fn jmin(a: f64, b: f64) -> f64 { if a.is_nan() || b.is_nan() { f64::NAN } else if a < b { a } else if b < a { b } else if a == 0.0 && b == 0.0 { if a.is_sign_negative() { a } else { b } } else { a } }

/// V8's `Math.hypot` (scaled by the largest, Kahan-summed), so speeds come out the same to the last bit.
/// V8's Math.hypot of two numbers (the same scaled Kahan sum as `hypot3`).
pub fn hypot2(x: f64, y: f64) -> f64 {
    let v = [x.abs(), y.abs()];
    let mut max = 0.0f64;
    let mut nan = false;
    for &a in &v { if a.is_nan() { nan = true; } else if a > max { max = a; } }
    if max == f64::INFINITY { return f64::INFINITY; }
    if nan { return f64::NAN; }
    if max == 0.0 { return 0.0; }
    let (mut sum, mut comp) = (0.0f64, 0.0f64);
    for &a in &v {
        let n = a / max;
        let s = n * n - comp;
        let pre = sum + s;
        comp = (pre - sum) - s;
        sum = pre;
    }
    sum.sqrt() * max
}

pub fn hypot3(x: f64, y: f64, z: f64) -> f64 {
    let v = [x.abs(), y.abs(), z.abs()];
    let mut max = 0.0f64;
    let mut nan = false;
    for &a in &v { if a.is_nan() { nan = true; } else if a > max { max = a; } }
    if max == f64::INFINITY { return f64::INFINITY; }
    if nan { return f64::NAN; }
    if max == 0.0 { return 0.0; }
    let (mut sum, mut comp) = (0.0f64, 0.0f64);
    for &a in &v {
        let n = a / max;
        let s = n * n - comp;
        let pre = sum + s;
        comp = (pre - sum) - s;
        sum = pre;
    }
    sum.sqrt() * max
}
