mod backend;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Має реєструватися першим: повторний запуск лише активує наявне вікно.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .manage(backend::Backend::default())
        .invoke_handler(tauri::generate_handler![backend::boot_backend])
        .run(tauri::generate_context!())
        .expect("error while running FinSight AI desktop application");
}
