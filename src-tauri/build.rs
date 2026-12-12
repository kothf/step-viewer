fn main() {
    // The page is served from http://127.0.0.1 (see serve.rs), a remote origin to Tauri, so every
    // command has a permission and capabilities/main.json allows them for that origin only.
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(tauri_build::AppManifest::new().commands(&[
        "launch_files", "pick_open", "pick_save", "pick_folder", "read_file", "write_file", "list_dir",
        "make_dir", "remove", "stat", "set_menu", "menu_state", "quit", "open_url", "app_dir",
        "self_test", "self_test_done", "set_title",
    ])))
    .expect("failed to run tauri-build");
}
