/// Comandi esposti al frontend. Ognuno ha un permesso dedicato (`allow-<comando>`)
/// elencato in `capabilities/default.json`: nessun permesso generico.
const COMMANDS: &[&str] = &[
    "open_document",
    "pick_document",
    "initial_document",
    "recent_list",
    "recent_remove",
    "recent_clear",
    "settings_get",
    "settings_set_theme",
    "settings_set_language",
    "cache_info",
    "cache_clear",
    "open_external",
    "open_help",
    "print_page",
    "annotations_load",
    "annotations_save",
    "pick_pdf_path",
    "export_pdf",
    "editor_backup",
    "editor_save",
    "editor_set_dirty",
    "editor_close_app",
    "session_get",
    "session_set",
    "settings_set_restore_tabs",
    "pick_save_path",
];

fn main() {
    let attrs = tauri_build::Attributes::new()
        .app_manifest(tauri_build::AppManifest::new().commands(COMMANDS));
    tauri_build::try_build(attrs).expect("errore nella configurazione di Tauri");
}
