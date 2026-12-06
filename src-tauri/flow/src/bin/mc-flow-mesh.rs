//! `mc-flow-mesh <request block> <region block>`: builds the grid of a region written by src/flow/native.ts
//! (checks against the page's `modelRegion` in bench/flowmesh.bench.ts).
use mc_flow::io;
fn main() {
    let a: Vec<String> = std::env::args().collect();
    let bk = io::Block::read(std::fs::read(&a[1]).expect("read")).unwrap_or_else(|e| { eprintln!("{e}"); std::process::exit(2) });
    let t0 = std::time::Instant::now();
    let r = io::region_of(&bk).unwrap_or_else(|e| { eprintln!("{e}"); std::process::exit(2) });
    eprintln!("cells {} faces {} in {:.3} s", r.built.mesh.nc, r.built.mesh.nf, t0.elapsed().as_secs_f64());
    std::fs::write(&a[2], io::region_block(&r)).expect("write");
}
