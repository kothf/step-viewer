//! `mc-flow-run <problem block> <result block> [threads 0|1]`: solves a block written by src/flow/native.ts (checks
//! against the page's solver in bench/flownative.bench.ts).
use mc_flow::{io, solve};
fn main() {
    let a: Vec<String> = std::env::args().collect();
    let bytes = std::fs::read(&a[1]).expect("read");
    let bk = io::Block::read(bytes).unwrap_or_else(|e| { eprintln!("{e}"); std::process::exit(2) });
    let (pb, set) = solve::read_problem(&bk).unwrap_or_else(|e| { eprintln!("{e}"); std::process::exit(2) });
    let threads = a.get(3).map_or(true, |s| s != "0");
    let t0 = std::time::Instant::now();
    let r = solve::solve_flow(&pb, &set, threads, &mut solve::Quiet);
    eprintln!("cells {} iterations {} converged {} in {:.3} s", pb.mesh.nc, r.iterations, r.converged, t0.elapsed().as_secs_f64());
    std::fs::write(&a[2], io::result_block(&r)).expect("write");
}
