//! The app's files over http://127.0.0.1 instead of the tauri:// scheme. WebKitGTK makes a page
//! cross-origin isolated (SharedArrayBuffer between workers, so analyses use every core) only for
//! http(s) origins; localhost counts as secure. The port is fixed so the page keeps one origin, and
//! with it its settings and stored data, from run to run; a busy port moves to the next.
use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Runtime};
use tiny_http::{Header, Method, Request, Response, Server};

pub const PORT: u16 = 48613;

fn header(k: &str, v: &str) -> Header {
    Header::from_bytes(k.as_bytes(), v.as_bytes()).expect("header")
}

/// Starts the server and returns its port.
pub fn start<R: Runtime>(app: &AppHandle<R>) -> u16 {
    let (server, port) = (0..32u16)
        .find_map(|i| Server::http(("127.0.0.1", PORT + i)).ok().map(|s| (s, PORT + i)))
        .expect("no free port for the app's files");
    let server = Arc::new(server);
    let threads = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(4).clamp(2, 8);
    for _ in 0..threads {
        let (server, assets) = (server.clone(), app.asset_resolver());
        std::thread::spawn(move || {
            for req in server.incoming_requests() {
                let url = req.url().to_string();
                if url.starts_with("/native/") {
                    native(req, &url);
                    continue;
                }
                let path = url.split(['?', '#']).next().unwrap_or("/").to_string();
                let resp = match assets.get(path) {
                    Some(a) => Response::from_data(a.bytes)
                        .with_header(header("Content-Type", &a.mime_type))
                        .with_header(header("Cache-Control", "no-cache"))
                        .with_header(header("Cross-Origin-Opener-Policy", "same-origin"))
                        .with_header(header("Cross-Origin-Embedder-Policy", "require-corp"))
                        .with_header(header("Cross-Origin-Resource-Policy", "same-origin"))
                        .with_header(header("X-Content-Type-Options", "nosniff")),
                    None => Response::from_data(b"not found".to_vec()).with_status_code(404),
                };
                let _ = req.respond(resp);
            }
        });
    }
    port
}

/// Factors the page's analyses keep here (chol crate), by id.
static FACTORS: Mutex<Option<HashMap<u64, Arc<mc_chol::Factor>>>> = Mutex::new(None);
static NEXT: AtomicU64 = AtomicU64::new(1);

fn text(s: &str, code: u16) -> Response<std::io::Cursor<Vec<u8>>> {
    Response::from_data(s.as_bytes().to_vec()).with_status_code(code).with_header(header("Content-Type", "text/plain; charset=utf-8"))
}

/// The native solver (nativechol.ts): /native/info, /native/factor (body = plan + blocks → id),
/// /native/solve?id&q (body = right-hand sides → answers), /native/free?id. Only requests carrying
/// X-MC-Native: a page of another origin cannot send that header without a preflight, which is never allowed.
fn native(mut req: Request, url: &str) {
    let ok = req.headers().iter().any(|h| h.field.equiv("X-MC-Native")) && (*req.method() == Method::Post || url == "/native/info");
    if !ok {
        let _ = req.respond(text("forbidden", 403));
        return;
    }
    let (path, query) = url.split_once('?').unwrap_or((url, ""));
    let arg = |k: &str| query.split('&').find_map(|p| p.strip_prefix(k).and_then(|v| v.strip_prefix('='))).and_then(|v| v.parse::<u64>().ok());
    let raw = |k: &str| query.split('&').find_map(|p| p.strip_prefix(k).and_then(|v| v.strip_prefix('='))).unwrap_or("").to_string();
    let get = |id: Option<u64>| id.and_then(|id| FACTORS.lock().unwrap().as_ref().and_then(|m| m.get(&id).cloned()));
    let resp = match path {
        "/native/info" => text(
            &format!(
                "{{\"threads\":{},\"mem\":{},\"import\":{},\"flow\":1}}",
                std::thread::available_parallelism().map(|n| n.get()).unwrap_or(1),
                total_memory(),
                crate::import::reader().is_some()
            ),
            200,
        ),
        "/native/import" => {
            let path = req.headers().iter().find(|h| h.field.equiv("X-MC-Path")).map(|h| h.value.as_str().to_string());
            let size = req.headers().iter().find(|h| h.field.equiv("X-MC-Size")).and_then(|h| h.value.as_str().parse::<u64>().ok());
            match crate::import::start(req.as_reader(), path.as_deref(), size, &raw("kind"), &raw("lin"), &raw("ang")) {
                Ok(id) => text(&id.to_string(), 200),
                Err(e) => text(&e, 422),
            }
        }
        "/native/import/status" => text(&crate::import::status(arg("id")), 200),
        "/native/import/read" => match crate::import::read(arg("id"), arg("at").unwrap_or(0), arg("len").unwrap_or(0), raw("f") == "exact") {
            Ok(v) => Response::from_data(v).with_header(header("Content-Type", "application/octet-stream")),
            Err(e) => text(&e, 422),
        },
        "/native/import/exact" => text(&crate::import::exact(arg("id")), 200),
        "/native/import/free" => {
            crate::import::free(arg("id"));
            text("", 200)
        }
        "/native/config" => text(&crate::config::load(), 200),
        "/native/config/save" => match crate::config::save(req.as_reader()) {
            Ok(()) => text("", 200),
            Err(e) => text(&e, 500),
        },
        "/native/flow" => match crate::flowjob::start(req.as_reader()) {
            Ok(id) => text(&id.to_string(), 200),
            Err(e) => text(&e, 422),
        },
        "/native/flow/mesh" => match crate::flowjob::mesh(req.as_reader(), arg("lite"), arg("keep") == Some(1)) {
            Ok(v) => Response::from_data(crate::flowjob::parked(v, arg("pieces") == Some(1))).with_header(header("Content-Type", "application/octet-stream")),
            Err(e) => text(&e, 422),
        },
        "/native/flow/status" => text(&crate::flowjob::status(arg("id"), arg("from").unwrap_or(0) as usize, arg("sfrom").unwrap_or(0) as usize, arg("wait").unwrap_or(0)), 200),
        "/native/flow/result" => match crate::flowjob::result(arg("id")) {
            Ok(v) => Response::from_data(crate::flowjob::parked(v, arg("pieces") == Some(1))).with_header(header("Content-Type", "application/octet-stream")),
            Err(e) => text(&e, 422),
        },
        "/native/flow/stop" => {
            crate::flowjob::stop(arg("id"));
            text("", 200)
        }
        "/native/flow/piece" => match crate::flowjob::piece(arg("id"), arg("at").unwrap_or(0), arg("len").unwrap_or(0)) {
            Ok(v) => Response::from_data(v).with_header(header("Content-Type", "application/octet-stream")),
            Err(e) => text(&e, 422),
        },
        "/native/flow/piece/free" => {
            crate::flowjob::free_piece(arg("id"));
            text("", 200)
        }
        "/native/flow/mesh/free" => {
            crate::flowjob::free_mesh(arg("id"));
            text("", 200)
        }
        "/native/flow/free" => {
            crate::flowjob::free(arg("id"));
            text("", 200)
        }
        "/native/factor" => match mc_chol::read_request(req.as_reader()).and_then(|mut f| {
            let t = std::time::Instant::now();
            let r = f.factor(&|_, _| {});
            if std::env::var_os("MC_CHOL_LOG").is_some() {
                eprintln!("native factor: {} values, {:.3e} flops, {:.2} s", f.plan.size, f.plan.flops(), t.elapsed().as_secs_f64());
            }
            r.map(|_| f)
        }) {
            Ok(f) => {
                let id = NEXT.fetch_add(1, Ordering::Relaxed);
                FACTORS.lock().unwrap().get_or_insert_with(HashMap::new).insert(id, Arc::new(f));
                text(&id.to_string(), 200)
            }
            Err(e) => text(&e, 422),
        },
        "/native/solve" => match get(arg("id")) {
            Some(f) => {
                let n = f.plan.n();
                let q = arg("q").unwrap_or(1) as usize;
                let mut ys = vec![0.0; n * q];
                match mc_chol::read_f64s(req.as_reader(), &mut ys) {
                    Ok(()) => {
                        f.solve_all(&mut ys);
                        Response::from_data(mc_chol::f64_bytes(&ys).to_vec()).with_header(header("Content-Type", "application/octet-stream"))
                    }
                    Err(e) => text(&format!("E-SIM-NATIVE: {e}"), 422),
                }
            }
            None => text("E-SIM-RELEASED", 410),
        },
        "/native/free" => {
            if let Some(id) = arg("id") {
                if let Some(m) = FACTORS.lock().unwrap().as_mut() {
                    m.remove(&id);
                }
            }
            text("", 200)
        }
        _ => text("not found", 404),
    };
    let _ = req.respond(resp);
}

/// The machine's memory in bytes (Linux /proc/meminfo; 0 when unknown).
fn total_memory() -> u64 {
    #[cfg(target_os = "linux")]
    {
        std::fs::read_to_string("/proc/meminfo")
            .ok()
            .and_then(|t| t.lines().find_map(|l| l.strip_prefix("MemTotal:").map(|v| v.trim().trim_end_matches("kB").trim().parse::<u64>().ok())).flatten())
            .map_or(0, |kb| kb * 1024)
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("/usr/sbin/sysctl")
            .args(["-n", "hw.memsize"])
            .output()
            .ok()
            .and_then(|o| String::from_utf8(o.stdout).ok())
            .and_then(|t| t.trim().parse::<u64>().ok())
            .unwrap_or(0)
    }
    #[cfg(windows)]
    {
        #[repr(C)]
        struct MemoryStatusEx {
            length: u32,
            load: u32,
            total_phys: u64,
            avail_phys: u64,
            total_page: u64,
            avail_page: u64,
            total_virtual: u64,
            avail_virtual: u64,
            avail_ext: u64,
        }
        #[link(name = "kernel32")]
        extern "system" {
            fn GlobalMemoryStatusEx(buf: *mut MemoryStatusEx) -> i32;
        }
        let mut m = MemoryStatusEx { length: std::mem::size_of::<MemoryStatusEx>() as u32, load: 0, total_phys: 0, avail_phys: 0, total_page: 0, avail_page: 0, total_virtual: 0, avail_virtual: 0, avail_ext: 0 };
        // SAFETY: the struct is laid out as MEMORYSTATUSEX and its length is set
        if unsafe { GlobalMemoryStatusEx(&mut m) } != 0 { m.total_phys } else { 0 }
    }
    #[cfg(not(any(target_os = "linux", target_os = "macos", windows)))]
    {
        0
    }
}
