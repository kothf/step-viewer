//! Flow solves for the page (src/flow/native.ts): the problem block comes in, the flow crate solves it on a thread
//! of its own, the page polls the residuals as they come and fetches the result block at the end. A solve whose
//! page stopped asking (worker ended, tab closed) is stopped after `ORPHAN`.
use mc_flow::{io, solve};
use std::collections::HashMap;
use std::io::Read;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Condvar, Mutex};
use std::time::{Duration, Instant};

const ORPHAN: Duration = Duration::from_secs(10);

#[derive(Default)]
struct State { hist: Vec<[f64; 5]>, steps: Vec<(usize, f64, usize)>, step: usize, t: f64, done: bool, err: Option<String>, result: Option<Vec<u8>>, stop: bool, polled: Option<Instant> }
struct Job { s: Mutex<State>, cv: Condvar }

static JOBS: Mutex<Option<HashMap<u64, Arc<Job>>>> = Mutex::new(None);
static NEXT: AtomicU64 = AtomicU64::new(1);
/// Grids kept for the page (it holds them without their faces and sends their id with each problem), newest last.
static MESHES: Mutex<Vec<(u64, Arc<mc_flow::solve::Mesh>)>> = Mutex::new(Vec::new());
/// How many kept grids at most: a study builds a few while it looks for its cell size (a leak, too many cells).
const KEEP_MESHES: usize = 3;

fn job(id: Option<u64>) -> Option<Arc<Job>> { id.and_then(|id| JOBS.lock().unwrap().as_ref().and_then(|m| m.get(&id).cloned())) }

struct Watcher(Arc<Job>);
impl Watcher {
    fn go_on(&self, s: &State) -> bool { !s.stop && s.polled.map_or(true, |p| p.elapsed() < ORPHAN) }
}
impl solve::Watch for Watcher {
    fn iteration(&mut self, _it: usize, r: &solve::Residuals) -> bool {
        let mut s = self.0.s.lock().unwrap();
        s.hist.push([r.u, r.v, r.w, r.mass, r.t]);
        self.0.cv.notify_all();
        self.go_on(&s)
    }
    fn step(&mut self, st: usize, t: f64, n: usize) -> bool {
        let mut s = self.0.s.lock().unwrap();
        s.step = st;
        s.t = t;
        s.steps.push((st, t, n));
        self.0.cv.notify_all();
        self.go_on(&s)
    }
}

/// Reads the problem and starts its solve; returns the job's id (E-FL-NATIVE / E-FL-MEMORY when it cannot be read).
pub fn start(body: &mut dyn Read) -> Result<u64, String> {
    let mut bytes = Vec::new();
    body.read_to_end(&mut bytes).map_err(|e| format!("E-FL-NATIVE: {e}"))?;
    let bk = io::Block::read(bytes)?;
    let stored = match bk.head["mesh"]["id"].as_u64() {
        Some(id) => Some(MESHES.lock().unwrap().iter().find(|m| m.0 == id).map(|m| m.1.clone()).ok_or("E-FL-GONE: the app no longer holds this grid")?),
        None => None,
    };
    let lite = stored.is_some();
    let (pb, set) = solve::read_problem_with(&bk, stored)?;
    drop(bk);
    let j = Arc::new(Job { s: Mutex::new(State { polled: Some(Instant::now()), ..Default::default() }), cv: Condvar::new() });
    let id = NEXT.fetch_add(1, Ordering::Relaxed);
    JOBS.lock().unwrap().get_or_insert_with(HashMap::new).insert(id, j.clone());
    std::thread::Builder::new().name(format!("flow {id}")).spawn(move || {
        let t = Instant::now();
        let r = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| solve::solve_flow(&pb, &set, true, &mut Watcher(j.clone()))));
        if std::env::var_os("MC_FLOW_LOG").is_some() {
            eprintln!("native flow: {} cells, {:.2} s", pb.mesh.nc, t.elapsed().as_secs_f64());
        }
        let block = r.map(|r| io::result_block_with(&r, if lite { Some(solve::plot_fields(&pb.mesh, &r)) } else { None }.as_ref()));
        drop(pb);
        let mut s = j.s.lock().unwrap();
        match block {
            Ok(b) => s.result = Some(b),
            Err(_) => s.err = Some("E-FL-NATIVE: the solver failed".into()),
        }
        s.done = true;
        j.cv.notify_all();
    }).map_err(|e| format!("E-FL-NATIVE: {e}"))?;
    Ok(id)
}

/// Builds a flow region's grid (src/flow/native.ts `modelRegionAny`) and answers it as a region block.
/// `lite`: answer without what only the solver reads when the grid has more cells than that, and keep it here
/// (`keep`, else it is let go: a region check).
pub fn mesh(body: &mut dyn Read, lite: Option<u64>, keep: bool) -> Result<Vec<u8>, String> {
    let t0 = Instant::now();
    let mut bytes = Vec::new();
    body.read_to_end(&mut bytes).map_err(|e| format!("E-FL-NATIVE: {e}"))?;
    if std::env::var_os("MC_FLOW_LOG").is_some() { eprintln!("native flow grid request: {} kB, {:.2} s", bytes.len() / 1000, t0.elapsed().as_secs_f64()); }
    let bk = io::Block::read(bytes)?;
    let t = Instant::now();
    let r = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| io::region_of(&bk))).map_err(|_| "E-FL-NATIVE: the grid builder failed".to_string())??;
    drop(bk);
    if std::env::var_os("MC_FLOW_LOG").is_some() {
        eprintln!("native flow grid: {} cells, {:.2} s", r.built.mesh.nc, t.elapsed().as_secs_f64());
    }
    let t2 = Instant::now();
    let lite = lite.map_or(false, |n| r.built.mesh.nc as u64 > n);
    let id = if lite && keep { Some(NEXT.fetch_add(1, Ordering::Relaxed)) } else { None };
    let out = io::region_block_with(&r, id, lite);
    if std::env::var_os("MC_FLOW_LOG").is_some() {
        eprintln!("native flow grid block: {} MB{}, {:.2} s", out.len() / 1000000, if lite { " (lite)" } else { "" }, t2.elapsed().as_secs_f64());
    }
    if let Some(id) = id {
        let mut ms = MESHES.lock().unwrap();
        ms.push((id, Arc::new(r.built.mesh)));
        while ms.len() > KEEP_MESHES { ms.remove(0); }
    }
    Ok(out)
}

/// The residuals from iteration `from` on and the time steps from step `sfrom` on, waiting up to `wait` ms for new
/// ones: {"done", "err", "step", "t", "hist": [[u, v, w, mass, t], …], "steps": [[step, time, iterations], …]}.
pub fn status(id: Option<u64>, from: usize, sfrom: usize, wait: u64) -> String {
    let Some(j) = job(id) else { return "{\"err\":\"E-FL-STOPPED\",\"done\":true,\"hist\":[]}".into() };
    let mut s = j.s.lock().unwrap();
    let until = Instant::now() + Duration::from_millis(wait.min(1000));
    while !s.done && s.hist.len() <= from && s.steps.len() <= sfrom {
        let now = Instant::now();
        if now >= until { break; }
        s = j.cv.wait_timeout(s, until - now).unwrap().0;
    }
    s.polled = Some(Instant::now());
    let num = |x: f64| if x.is_finite() { format!("{x:e}") } else { "null".into() };
    let hist: Vec<String> = s.hist.iter().skip(from).map(|h| format!("[{},{},{},{},{}]", num(h[0]), num(h[1]), num(h[2]), num(h[3]), num(h[4]))).collect();
    let steps: Vec<String> = s.steps.iter().skip(sfrom).map(|&(k, t, n)| format!("[{k},{},{n}]", num(t))).collect();
    format!(
        "{{\"done\":{},\"err\":{},\"step\":{},\"t\":{},\"hist\":[{}],\"steps\":[{}]}}",
        s.done,
        s.err.as_ref().map_or("null".into(), |e| serde_json::to_string(e).unwrap()),
        s.step,
        num(s.t),
        hist.join(","),
        steps.join(",")
    )
}

/// The result block once the solve is done.
pub fn result(id: Option<u64>) -> Result<Vec<u8>, String> {
    let j = job(id).ok_or("E-FL-STOPPED")?;
    let mut s = j.s.lock().unwrap();
    if let Some(e) = s.err.clone() { return Err(e); }
    s.result.take().ok_or_else(|| "E-FL-NATIVE: not done".into())
}

/// Stops the solve at its next iteration; the result is still fetched.
pub fn stop(id: Option<u64>) {
    if let Some(j) = job(id) { j.s.lock().unwrap().stop = true; }
}

/// Big answers kept for the page to read in pieces (WebKit's synchronous requests slow down sharply past a few MB:
/// 207 MB took 70 s whole, pieces of 8 MB read at ~37 MB/s). The newest few only.
static PARKED: Mutex<Vec<(u64, Arc<Vec<u8>>)>> = Mutex::new(Vec::new());
const PIECE: usize = 8 << 20;
const KEEP_PARKED: usize = 4;

/// With `pieces`, an answer longer than a piece is kept here and the page gets "MCPK", 0, id, length (24 bytes).
pub fn parked(bytes: Vec<u8>, pieces: bool) -> Vec<u8> {
    if !pieces || bytes.len() <= PIECE { return bytes; }
    let id = NEXT.fetch_add(1, Ordering::Relaxed);
    let mut out = Vec::with_capacity(24);
    out.extend_from_slice(b"MCPK");
    out.extend_from_slice(&0u32.to_le_bytes());
    out.extend_from_slice(&id.to_le_bytes());
    out.extend_from_slice(&(bytes.len() as u64).to_le_bytes());
    let mut ps = PARKED.lock().unwrap();
    ps.push((id, Arc::new(bytes)));
    while ps.len() > KEEP_PARKED { ps.remove(0); }
    out
}

/// Bytes at..at+len of a kept answer.
pub fn piece(id: Option<u64>, at: u64, len: u64) -> Result<Vec<u8>, String> {
    let b = id.and_then(|id| PARKED.lock().unwrap().iter().find(|p| p.0 == id).map(|p| p.1.clone())).ok_or("E-FL-GONE: the answer is no longer kept")?;
    let a = (at as usize).min(b.len());
    let e = a.saturating_add(len as usize).min(b.len());
    Ok(b[a..e].to_vec())
}

/// Lets a kept answer go.
pub fn free_piece(id: Option<u64>) {
    if let Some(id) = id { PARKED.lock().unwrap().retain(|p| p.0 != id); }
}

/// Lets a kept grid go (the page no longer holds it).
pub fn free_mesh(id: Option<u64>) {
    if let Some(id) = id { MESHES.lock().unwrap().retain(|m| m.0 != id); }
}

/// Stops the solve (if it still runs) and forgets it.
pub fn free(id: Option<u64>) {
    if let Some(id) = id {
        if let Some(j) = JOBS.lock().unwrap().as_mut().and_then(|m| m.remove(&id)) {
            j.s.lock().unwrap().stop = true;
        }
    }
}
