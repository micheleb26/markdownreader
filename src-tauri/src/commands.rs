//! Comandi Tauri esposti al frontend. Livello sottile: la logica sta nei moduli dedicati.

use std::path::{Path, PathBuf};
use std::sync::atomic::Ordering;
use std::time::{SystemTime, UNIX_EPOCH};

use tauri::{AppHandle, Manager, State, WebviewWindow};
use tauri_plugin_dialog::DialogExt;

use crate::cache::{CacheInfo, ClearReport};
use crate::documents::{self, Document};
use crate::recent::RecentEntry;
use crate::session::Session;
use crate::settings::Settings;
use crate::AppState;

fn now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

fn open(state: &AppState, path: &std::path::Path) -> Result<Document, String> {
    let doc = documents::read_document(path)?;
    // Il fallimento dello storico non deve impedire la lettura del documento.
    let _ = state.recent.lock().unwrap().touch(&doc.path, &doc.name, now());
    state.opened.lock().unwrap().insert(PathBuf::from(&doc.path));
    Ok(doc)
}

#[tauri::command]
pub fn open_document(state: State<'_, AppState>, path: String) -> Result<Document, String> {
    open(&state, &PathBuf::from(path))
}

#[tauri::command]
pub async fn pick_document(app: AppHandle, state: State<'_, AppState>) -> Result<Option<Document>, String> {
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog()
        .file()
        .add_filter("Markdown", &["md", "markdown", "mdown"])
        .pick_file(move |p| {
            let _ = tx.send(p);
        });
    let Some(picked) = rx.await.map_err(|_| "E_DIALOG".to_string())? else { return Ok(None) };
    let path = picked.into_path().map_err(|e| e.to_string())?;
    open(&state, &path).map(Some)
}

/// Documento passato come argomento (associazione di file / "Apri con").
#[tauri::command]
pub fn initial_document(state: State<'_, AppState>) -> Result<Option<Document>, String> {
    let arg = std::env::args_os().skip(1).map(PathBuf::from).find(|p| documents::has_markdown_extension(p));
    arg.map(|p| open(&state, &p)).transpose()
}

#[tauri::command]
pub fn recent_list(state: State<'_, AppState>) -> Vec<RecentEntry> {
    state.recent.lock().unwrap().list()
}

#[tauri::command]
pub fn recent_remove(state: State<'_, AppState>, path: String) -> Result<(), String> {
    state.recent.lock().unwrap().remove(&path).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn recent_clear(state: State<'_, AppState>) -> Result<(), String> {
    state.recent.lock().unwrap().clear().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn settings_get(state: State<'_, AppState>) -> Settings {
    state.settings.lock().unwrap().get()
}

#[tauri::command]
pub fn settings_set_theme(state: State<'_, AppState>, theme: String) -> Result<(), String> {
    state.settings.lock().unwrap().set_theme(&theme).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn settings_set_language(state: State<'_, AppState>, language: String) -> Result<(), String> {
    state.settings.lock().unwrap().set_language(&language).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn cache_info(state: State<'_, AppState>) -> CacheInfo {
    state.cache.info()
}

#[tauri::command]
pub fn cache_clear(state: State<'_, AppState>) -> ClearReport {
    state.cache.clear()
}

/// Apre un collegamento nel programma predefinito del sistema, solo per schemi sicuri.
#[tauri::command]
pub fn open_external(url: String) -> Result<(), String> {
    let parsed = url::Url::parse(&url).map_err(|_| "E_LINK_INVALID".to_string())?;
    if !matches!(parsed.scheme(), "http" | "https" | "mailto") {
        return Err("E_LINK_SCHEME".into());
    }
    open::that_detached(parsed.as_str()).map_err(|_| "E_LINK_OPEN".to_string())
}

/// Guida per una lingua dell'interfaccia; inglese per le altre. Solo nomi fissi: nessun testo
/// del frontend entra nel percorso.
fn help_file(lang: &str) -> &'static str {
    match lang {
        "it" => "help_it-IT.html",
        "es" => "help_es-ES.html",
        "fr" => "help_fr-FR.html",
        "de" => "help_de-DE.html",
        "pt" => "help_pt-BR.html",
        _ => "help_en-US.html",
    }
}

/// Sui BSD Tauri non sa individuare le risorse: i pacchetti le installano sotto questo prefisso.
const BSD_PREFIX: Option<&str> = if cfg!(target_os = "netbsd") {
    Some("/usr/pkg")
} else if cfg!(any(target_os = "freebsd", target_os = "openbsd")) {
    Some("/usr/local")
} else {
    None
};

/// Percorsi possibili della guida: risorse dell'installazione, oppure radice del pacchetto
/// portable (l'eseguibile sta in `App/MarkdownReader/`).
fn help_candidates(resources: Option<&Path>, exe: Option<&Path>, lang: &str) -> Vec<PathBuf> {
    let name = help_file(lang);
    let installed = resources.map(|r| r.join("help").join(name));
    let portable = exe.and_then(|e| e.ancestors().nth(3)).map(|root| root.join(name));
    let bsd = BSD_PREFIX.map(|p| Path::new(p).join("lib/Markdown Reader/help").join(name));
    installed.into_iter().chain(portable).chain(bsd).collect()
}

/// Apre la guida utente nel browser predefinito. Non accetta percorsi dal frontend.
#[tauri::command]
pub fn open_help(app: AppHandle, lang: String) -> Result<(), String> {
    let resources = app.path().resource_dir().ok();
    let exe = std::env::current_exe().ok();
    let page = help_candidates(resources.as_deref(), exe.as_deref(), &lang)
        .into_iter()
        .find(|p| p.is_file())
        .ok_or_else(|| "E_HELP_MISSING".to_string())?;
    open::that_detached(page).map_err(|_| "E_HELP_OPEN".to_string())
}

#[tauri::command]
pub fn print_page(window: WebviewWindow) -> Result<(), String> {
    window.print().map_err(|e| e.to_string())
}

/// Annotazioni salvate nel file laterale `.<documento>.json` (None se non esiste).
#[tauri::command]
pub fn annotations_load(path: String) -> Result<Option<serde_json::Value>, String> {
    crate::annotations::load(std::path::Path::new(&path))
}

/// Salva le annotazioni; `data = null` elimina il file laterale.
#[tauri::command]
pub fn annotations_save(path: String, data: Option<serde_json::Value>) -> Result<(), String> {
    crate::annotations::save(std::path::Path::new(&path), data.as_ref())
}

/// Chiede dove salvare il PDF. `Ok(None)` se l'utente annulla.
#[tauri::command]
pub async fn pick_pdf_path(app: AppHandle, doc_path: String) -> Result<Option<String>, String> {
    if !cfg!(windows) {
        return Err(crate::pdf::UNSUPPORTED.into());
    }
    let doc = PathBuf::from(&doc_path);
    let stem = doc.file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_else(|| "document".into());
    let mut dialog = app.dialog().file().add_filter("PDF", &["pdf"]).set_file_name(format!("{stem}.pdf"));
    if let Some(dir) = doc.parent() {
        dialog = dialog.set_directory(dir);
    }
    let (tx, rx) = tokio::sync::oneshot::channel();
    dialog.save_file(move |p| {
        let _ = tx.send(p);
    });
    let Some(picked) = rx.await.map_err(|_| "E_DIALOG".to_string())? else { return Ok(None) };
    Ok(Some(picked.into_path().map_err(|e| e.to_string())?.to_string_lossy().into_owned()))
}

#[tauri::command]
pub async fn export_pdf(window: WebviewWindow, path: String) -> Result<(), String> {
    let target = PathBuf::from(path);
    crate::pdf::validate_target(&target)?;
    crate::pdf::print_to_pdf(&window, &target).await
}

fn opened(state: &AppState, path: &str) -> Result<PathBuf, String> {
    let path = PathBuf::from(path);
    if state.opened.lock().unwrap().contains(&path) { Ok(path) } else { Err("E_SAVE_NOT_OPEN".into()) }
}

/// Copie `.bak` del documento e delle annotazioni, all'apertura dell'editor.
#[tauri::command]
pub fn editor_backup(state: State<'_, AppState>, path: String) -> Result<(), String> {
    crate::editor::backup(&opened(&state, &path)?)
}

/// `expected = null` sovrascrive anche se il file è cambiato su disco.
#[tauri::command]
pub fn editor_save(state: State<'_, AppState>, path: String, text: String, expected: Option<String>) -> Result<(), String> {
    crate::editor::save(&opened(&state, &path)?, &text, expected.as_deref())
}

#[tauri::command]
pub fn editor_set_dirty(state: State<'_, AppState>, dirty: bool) {
    state.editor_dirty.store(dirty, Ordering::SeqCst);
}

/// Chiude la finestra dopo che l'utente ha confermato di perdere le modifiche.
#[tauri::command]
pub fn editor_close_app(state: State<'_, AppState>, window: WebviewWindow) -> Result<(), String> {
    state.editor_dirty.store(false, Ordering::SeqCst);
    window.destroy().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn session_get(state: State<'_, AppState>) -> Session {
    crate::session::load(&state.session_file)
}

#[tauri::command]
pub fn session_set(state: State<'_, AppState>, session: Session) -> Result<(), String> {
    crate::session::save(&state.session_file, session).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn settings_set_restore_tabs(state: State<'_, AppState>, restore: bool) -> Result<(), String> {
    state.settings.lock().unwrap().set_restore_tabs(restore).map_err(|e| e.to_string())
}

/// «Salva con nome»: solo il percorso scelto nella finestra di sistema diventa scrivibile.
/// Un file già esistente viene prima copiato in `.bak`.
#[tauri::command]
pub async fn pick_save_path(app: AppHandle, state: State<'_, AppState>, suggested: String, current: String) -> Result<Option<String>, String> {
    let mut dialog = app.dialog().file().add_filter("Markdown", &["md", "markdown", "mdown"]).set_file_name(suggested);
    if let Some(dir) = PathBuf::from(&current).parent().filter(|d| d.is_dir()) {
        dialog = dialog.set_directory(dir);
    }
    let (tx, rx) = tokio::sync::oneshot::channel();
    dialog.save_file(move |p| {
        let _ = tx.send(p);
    });
    let Some(picked) = rx.await.map_err(|_| "E_DIALOG".to_string())? else { return Ok(None) };
    let mut path = picked.into_path().map_err(|e| e.to_string())?;
    if !documents::has_markdown_extension(&path) {
        let mut name = path.into_os_string();
        name.push(".md");
        path = PathBuf::from(name);
    }
    if path.is_file() {
        crate::editor::backup(&path)?;
    }
    state.opened.lock().unwrap().insert(path.clone());
    Ok(Some(path.to_string_lossy().into_owned()))
}

#[cfg(test)]
mod help_tests {
    use super::*;

    #[test]
    fn guida_nelle_risorse_e_nella_radice_portable() {
        let found = help_candidates(
            Some(Path::new("app")),
            Some(Path::new("pkg/App/MarkdownReader/markdown-reader.exe")),
            "it",
        );
        assert_eq!(found, vec![Path::new("app/help/help_it-IT.html"), Path::new("pkg/help_it-IT.html")]);
    }

    #[test]
    fn lingua_sconosciuta_apre_la_guida_inglese() {
        assert_eq!(help_file("pt"), "help_pt-BR.html");
        assert_eq!(help_file("../x"), "help_en-US.html");
    }
}
