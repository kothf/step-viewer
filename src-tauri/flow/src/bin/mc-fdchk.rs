// Prints exp, log, tanh of each little-endian f64 on stdin as raw bits (checks the fdlibm ports against V8).
use std::io::{Read, Write};
fn main() {
    let mut b = Vec::new();
    std::io::stdin().read_to_end(&mut b).unwrap();
    let mut out = Vec::with_capacity(b.len() * 3);
    for c in b.chunks_exact(8) {
        let x = f64::from_le_bytes(c.try_into().unwrap());
        for v in [mc_flow::ops::fd_exp(x), mc_flow::ops::fd_log(x), mc_flow::ops::fd_tanh(x)] { out.extend_from_slice(&v.to_le_bytes()); }
    }
    std::io::stdout().write_all(&out).unwrap();
}
