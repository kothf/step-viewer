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
    let (pb, set) = solve::read_problem(&bk)?;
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
        drop(pb);
        let mut s = j.s.lock().unwrap();
        match r {
            Ok(r) => s.result = Some(io::result_block(&r)),
            Err(_) => s.err = Some("E-FL-NATIVE: the solver failed".into()),
        }
        s.done = true;
        j.cv.notify_all();
    }).map_err(|e| format!("E-FL-NATIVE: {e}"))?;
    Ok(id)
}

/// Builds a flow region's grid (src/flow/native.ts `modelRegionAny`) and answers it as a region block.
pub fn mesh(body: &mut dyn Read) -> Result<Vec<u8>, String> {
    let mut bytes = Vec::new();
    body.read_to_end(&mut bytes).map_err(|e| format!("E-FL-NATIVE: {e}"))?;
    let bk = io::Block::read(bytes)?;
    let t = Instant::now();
    let r = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| io::region_of(&bk))).map_err(|_| "E-FL-NATIVE: the grid builder failed".to_string())??;
    drop(bk);
    if std::env::var_os("MC_FLOW_LOG").is_some() {
        eprintln!("native flow grid: {} cells, {:.2} s", r.built.mesh.nc, t.elapsed().as_secs_f64());
    }
    Ok(io::region_block(&r))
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

/// Stops the solve (if it still runs) and forgets it.
pub fn free(id: Option<u64>) {
    if let Some(id) = id {
        if let Some(j) = JOBS.lock().unwrap().as_mut().and_then(|m| m.remove(&id)) {
            j.s.lock().unwrap().stop = true;
        }
    }
}
