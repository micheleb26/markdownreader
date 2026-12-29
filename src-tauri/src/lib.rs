//! Markdown Reader — backend nativo.
//!
//! Il backend non conosce il Markdown: legge file, gestisce cache/storico/preferenze e
//! serve in modo controllato le risorse multimediali. Il rendering vive nel frontend.

mod annotations;
mod cache;
mod commands;
mod documents;
mod editor;
mod media;
mod net;
mod paths;
mod pdf;
mod recent;
mod session;
mod settings;
mod sniff;
#[cfg(test)]
mod testserver;

use std::collections::HashSet;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;

use tauri::http::{header, Response};
use tauri::{DragDropEvent, Emitter, Manager, WindowEvent};

use crate::cache::Cache;
use crate::paths::Paths;
use crate::recent::RecentStore;
use crate::settings::SettingsStore;

pub struct AppState {
    pub cache: Cache,
    pub recent: Mutex<RecentStore>,
    pub settings: Mutex<SettingsStore>,
    /// Documenti aperti in questa sessione: sono i soli che l'editor può scrivere.
    pub opened: Mutex<HashSet<PathBuf>>,
    /// L'editor ha modifiche non salvate: la chiusura va confermata.
    pub editor_dirty: AtomicBool,
    pub session_file: PathBuf,
}

const MEDIA_SCHEME: &str = "mdrmedia";

fn resolve_paths(app: &tauri::AppHandle) -> Paths {
    let exe_dir = std::env::current_exe().ok().and_then(|p| p.parent().map(|d| d.to_path_buf()));
    if let Some(root) = paths::detect_portable(std::env::var(paths::PORTABLE_ENV).ok(), exe_dir.as_deref()) {
        return Paths::portable(root);
    }
    let resolver = app.path();
    let config = resolver.config_dir().unwrap_or_else(|_| std::env::temp_dir());
    let cache = if cfg!(windows) { resolver.local_data_dir() } else { resolver.cache_dir() }
        .unwrap_or_else(|_| std::env::temp_dir());
    Paths::standard(&config, &cache)
}

pub fn run() {
    // In modalità portable anche i dati di WebView2 devono restare nella cartella portable.
    let exe_dir = std::env::current_exe().ok().and_then(|p| p.parent().map(|d| d.to_path_buf()));
    if let Some(root) = paths::detect_portable(std::env::var(paths::PORTABLE_ENV).ok(), exe_dir.as_deref()) {
        if cfg!(windows) && std::env::var_os("WEBVIEW2_USER_DATA_FOLDER").is_none() {
            std::env::set_var("WEBVIEW2_USER_DATA_FOLDER", root.join("WebView2"));
        }
    }

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .register_asynchronous_uri_scheme_protocol(MEDIA_SCHEME, |ctx, request, responder| {
            let app = ctx.app_handle().clone();
            let query = request.uri().query().unwrap_or("").to_owned();
            let range = request.headers().get(header::RANGE).and_then(|v| v.to_str().ok()).map(str::to_owned);
            tauri::async_runtime::spawn(async move {
                let state = app.state::<AppState>();
                let r = media::handle(&state.cache, &query, range.as_deref()).await;
                let mut builder = Response::builder()
                    .status(r.status)
                    .header("Access-Control-Allow-Origin", "*")
                    .header("X-Content-Type-Options", "nosniff");
                for (k, v) in r.headers {
                    builder = builder.header(k, v);
                }
                responder.respond(builder.body(r.body).unwrap_or_else(|_| Response::new(Vec::new())));
            });
        })
        .setup(|app| {
            let paths = resolve_paths(app.handle());
            app.manage(AppState {
                cache: Cache::new(paths.cache.clone(), cache::DEFAULT_MAX_BYTES),
                recent: Mutex::new(RecentStore::load(paths.config.join("recent.json"))),
                settings: Mutex::new(SettingsStore::load(paths.config.join("settings.json"))),
                opened: Mutex::new(HashSet::new()),
                editor_dirty: AtomicBool::new(false),
                session_file: paths.config.join("session.json"),
            });
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window.state::<AppState>().editor_dirty.load(Ordering::SeqCst) {
                    api.prevent_close();
                    let _ = window.emit("close-requested", ());
                }
            }
            if let WindowEvent::DragDrop(DragDropEvent::Drop { paths, .. }) = event {
                if let Some(first) = paths.first() {
                    let _ = window.emit("document-dropped", first.to_string_lossy().into_owned());
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::open_document,
            commands::pick_document,
            commands::initial_document,
            commands::recent_list,
            commands::recent_remove,
            commands::recent_clear,
            commands::settings_get,
            commands::settings_set_theme,
            commands::settings_set_language,
            commands::cache_info,
            commands::cache_clear,
            commands::open_external,
            commands::open_help,
            commands::print_page,
            commands::annotations_load,
            commands::annotations_save,
            commands::pick_pdf_path,
            commands::export_pdf,
            commands::editor_backup,
            commands::editor_save,
            commands::editor_set_dirty,
            commands::editor_close_app,
            commands::session_get,
            commands::session_set,
            commands::settings_set_restore_tabs,
            commands::pick_save_path,
        ])
        .run(tauri::generate_context!())
        .expect("errore durante l'avvio di Markdown Reader");
}
