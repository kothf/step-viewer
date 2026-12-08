//! Native reading of STEP, IGES and BREP files (native/occt-import: the importer the page runs as
//! WebAssembly, built natively), so a model is no longer held to the 2 GB of the WebAssembly heap.
//! The reader runs as its own process per file: a crash or a model too big for the machine ends that
//! process only, and all of its memory goes back when it ends.
//!   POST /native/import?kind=step|iges|brep&lin=..&ang=..  body = the file, or header X-MC-Path = its
//!        path (percent-encoded) → job id
//!   POST /native/import/status?id → "run <stage>", "done <header JSON>" or "error <text>"
//!   POST /native/import/read?id&at&len[&f=exact] → that many bytes of the result's data (or of the
//!        exact values) from `at`
//!   POST /native/import/exact?id → the exact faces, edges and volumes the reader works out after the
//!        meshes: "run", "done <bytes>", "none" (a reader that does not make them) or "error <text>"
//!   POST /native/import/free?id → the job's files go (a running reader is stopped)
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read, Seek, SeekFrom};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};

struct Job {
    status: Mutex<String>,
    exact: Mutex<String>,
    dir: PathBuf,
    child: Mutex<Option<Child>>,
}

static JOBS: Mutex<Option<HashMap<u64, Arc<Job>>>> = Mutex::new(None);
static NEXT: AtomicU64 = AtomicU64::new(1);

/// Where the reader program is: `MC_IMPORT`, beside this program, or where the .deb puts it.
pub fn reader() -> Option<PathBuf> {
    let mut c: Vec<PathBuf> = Vec::new();
    if let Some(p) = std::env::var_os("MC_IMPORT") {
        c.push(p.into());
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(d) = exe.parent() {
            let name = format!("mobiuscad-import{}", std::env::consts::EXE_SUFFIX);
            c.push(d.join(&name));
            c.push(d.join("../lib/mobiuscad").join(&name));
            c.push(d.join("../Resources/native").join(&name));
        }
    }
    c.push("/usr/lib/mobiuscad/mobiuscad-import".into());
    c.into_iter().find(|p| p.is_file())
}

fn job(id: Option<u64>) -> Option<Arc<Job>> {
    id.and_then(|id| JOBS.lock().unwrap().as_ref().and_then(|m| m.get(&id).cloned()))
}

fn decode(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            if let Ok(v) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
                out.push(v);
                i += 3;
                continue;
            }
        }
        out.push(b[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// Starts a read; the body (the file) is read here, before the reply.
pub fn start(body: &mut dyn Read, path: Option<&str>, size: Option<u64>, kind: &str, lin: &str, ang: &str) -> Result<u64, String> {
    let exe = reader().ok_or("E-IMP-NOREADER")?;
    let kind = match kind { "iges" | "brep" => kind, _ => "step" };
    let num = |s: &str| s.parse::<f64>().ok().filter(|v| v.is_finite() && *v > 0.0).map(|v| v.to_string()).ok_or("E-IMP-ARGS");
    let (lin, ang) = (num(lin)?, num(ang)?);
    let id = NEXT.fetch_add(1, Ordering::Relaxed);
    let dir = std::env::temp_dir().join(format!("mobiuscad-import-{}-{id}", std::process::id()));
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let input = match path {
        Some(p) => {
            // the file the page read: refused (the page sends the bytes) when it is gone or its size changed
            let f = PathBuf::from(decode(p));
            let len = std::fs::metadata(&f).ok().filter(|m| m.is_file()).map(|m| m.len());
            if len.is_none() || (size.is_some() && len != size) {
                let _ = std::fs::remove_dir_all(&dir);
                return Err("E-IMP-PATH".into());
            }
            f
        }
        None => {
            let f = dir.join(format!("in.{kind}"));
            let mut w = std::fs::File::create(&f).map_err(|e| e.to_string())?;
            std::io::copy(body, &mut w).map_err(|e| e.to_string())?;
            f
        }
    };
    let out = dir.join("out");
    // The reader writes an IGES file's stand-in beside it: in its own folder, never the user's.
    let mut cmd = Command::new(exe);
    cmd.args([kind.as_ref(), input.as_os_str(), out.as_os_str(), lin.as_ref(), ang.as_ref()])
        .current_dir(&dir)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    // a console program started from a window app on Windows opens a console window unless told not to
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    let child = cmd.spawn().map_err(|e| e.to_string())?;
    let j = Arc::new(Job { status: Mutex::new("run start".into()), exact: Mutex::new("run".into()), dir, child: Mutex::new(Some(child)) });
    JOBS.lock().unwrap().get_or_insert_with(HashMap::new).insert(id, j.clone());
    std::thread::spawn(move || watch(j, out));
    Ok(id)
}

fn watch(j: Arc<Job>, out: PathBuf) {
    let (stdout, stderr) = {
        let mut c = j.child.lock().unwrap();
        let c = c.as_mut().unwrap();
        (c.stdout.take().unwrap(), c.stderr.take())
    };
    // "meshes" = the meshes are written: the page may read them while the exact values are worked out.
    let mut meshed = false;
    for line in BufReader::new(stdout).lines().map_while(Result::ok) {
        if line == "meshes" {
            if let Ok(h) = read_head(&out) {
                meshed = true;
                *j.status.lock().unwrap() = format!("done {h}");
            }
        } else if !meshed {
            *j.status.lock().unwrap() = format!("run {line}");
        }
    }
    let mut err = String::new();
    if let Some(mut e) = stderr {
        let _ = e.read_to_string(&mut err);
    }
    let code = j.child.lock().unwrap().as_mut().and_then(|c| c.wait().ok());
    let exact = out.with_extension("exact");
    let x = match code {
        Some(c) if c.success() => match std::fs::metadata(&exact) {
            Ok(m) => format!("done {}", m.len()),
            Err(_) => "none".into(),
        },
        _ if !meshed => "none".into(),
        _ => format!("error E-IMP-EXACT {}", err.trim()),
    };
    *j.exact.lock().unwrap() = x;
    if meshed {
        return;
    }
    let s = match code {
        Some(c) if c.success() => match read_head(&out) {
            Ok(h) => format!("done {h}"),
            Err(e) => format!("error {e}"),
        },
        Some(c) => {
            let e = err.trim();
            if e.is_empty() {
                // killed by the system (out of memory) or stopped by the page
                format!("error E-IMP-ENDED {}", c.code().map_or("signal".into(), |v| v.to_string()))
            } else {
                format!("error E-IMP-FAILED {e}")
            }
        }
        None => "error E-IMP-ENDED".into(),
    };
    *j.status.lock().unwrap() = s;
}

fn read_head(out: &PathBuf) -> Result<String, String> {
    let mut f = std::fs::File::open(out).map_err(|e| e.to_string())?;
    let mut h = [0u8; 12];
    f.read_exact(&mut h).map_err(|e| e.to_string())?;
    if &h[0..4] != b"MCIM" {
        return Err("E-IMP-FORMAT".into());
    }
    let n = u32::from_le_bytes([h[8], h[9], h[10], h[11]]) as usize;
    let mut s = vec![0u8; n];
    f.read_exact(&mut s).map_err(|e| e.to_string())?;
    String::from_utf8(s).map_err(|e| e.to_string())
}

pub fn status(id: Option<u64>) -> String {
    job(id).map_or("error E-IMP-GONE".into(), |j| j.status.lock().unwrap().clone())
}

pub fn exact(id: Option<u64>) -> String {
    job(id).map_or("error E-IMP-GONE".into(), |j| j.exact.lock().unwrap().clone())
}

pub fn read(id: Option<u64>, at: u64, len: u64, exact: bool) -> Result<Vec<u8>, String> {
    let j = job(id).ok_or("E-IMP-GONE")?;
    if exact && !j.exact.lock().unwrap().starts_with("done ") {
        return Err("E-IMP-NOEXACT".into());
    }
    let mut f = std::fs::File::open(j.dir.join(if exact { "out.exact" } else { "out.data" })).map_err(|e| e.to_string())?;
    f.seek(SeekFrom::Start(at)).map_err(|e| e.to_string())?;
    let mut v = Vec::new();
    v.try_reserve_exact(len as usize).map_err(|_| "E-IMP-MEMORY".to_string())?;
    v.resize(len as usize, 0);
    f.read_exact(&mut v).map_err(|e| e.to_string())?;
    Ok(v)
}

pub fn free(id: Option<u64>) {
    let j = id.and_then(|id| JOBS.lock().unwrap().as_mut().and_then(|m| m.remove(&id)));
    if let Some(j) = j {
        if let Some(c) = j.child.lock().unwrap().as_mut() {
            let _ = c.kill();
        }
        let _ = std::fs::remove_dir_all(&j.dir);
    }
}
