//! The app's files over http://127.0.0.1 instead of the tauri:// scheme. WebKitGTK makes a page
//! cross-origin isolated (SharedArrayBuffer between workers, so analyses use every core) only for
//! http(s) origins; localhost counts as secure. The port is fixed so the page keeps one origin, and
//! with it its settings and stored data, from run to run; a busy port moves to the next.
use std::sync::Arc;
use tauri::{AppHandle, Runtime};
use tiny_http::{Header, Response, Server};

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
