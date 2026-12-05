// MöbiusCAD desktop: the web app (dist/step-viewer) in a native window. Everything runs locally,
// as in the browser; this shell only opens the window.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running MöbiusCAD");
}
