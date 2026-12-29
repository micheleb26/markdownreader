//! Esportazione diretta in PDF del documento visualizzato (stile `@media print`).
//!
//! Windows: API `PrintToPdf` di WebView2, senza dialogo di stampa. Le altre piattaforme non
//! hanno ancora un'implementazione nativa: il frontend ripiega sulla stampa di sistema
//! («Salva come PDF» nel dialogo).

pub const UNSUPPORTED: &str = "PDF_UNSUPPORTED";

/// Verifica che il percorso scelto sia un PDF in una cartella esistente.
pub fn validate_target(path: &std::path::Path) -> Result<(), String> {
    let is_pdf = path.extension().and_then(|e| e.to_str()).is_some_and(|e| e.eq_ignore_ascii_case("pdf"));
    if !is_pdf {
        return Err("E_PDF_EXT".into());
    }
    match path.parent() {
        Some(p) if p.as_os_str().is_empty() || p.is_dir() => Ok(()),
        _ => Err("E_PDF_DIR".into()),
    }
}

#[cfg(windows)]
pub async fn print_to_pdf(window: &tauri::WebviewWindow, path: &std::path::Path) -> Result<(), String> {
    use webview2_com::Microsoft::Web::WebView2::Win32::{ICoreWebView2Environment6, ICoreWebView2_7};
    use webview2_com::PrintToPdfCompletedHandler;
    use windows::core::{Interface, HSTRING};

    let (tx, rx) = tokio::sync::oneshot::channel::<Result<(), String>>();
    let tx = std::sync::Arc::new(std::sync::Mutex::new(Some(tx)));
    let target = HSTRING::from(path.as_os_str());

    let tx_start = tx.clone();
    window
        .with_webview(move |wv| {
            let tx_cb = tx_start.clone();
            let started = (|| -> windows::core::Result<()> {
                unsafe {
                    let core = wv.controller().CoreWebView2()?;
                    let core7: ICoreWebView2_7 = core.cast()?;
                    let env6: ICoreWebView2Environment6 = wv.environment().cast()?;
                    let settings = env6.CreatePrintSettings()?;
                    // A4 verticale, margini azzerati (li applica @page in print.css: 18 mm), sfondi inclusi
                    // (necessari per le evidenziazioni), senza intestazione/piè di pagina.
                    settings.SetPageWidth(8.27)?;
                    settings.SetPageHeight(11.69)?;
                    settings.SetMarginTop(0.0)?;
                    settings.SetMarginBottom(0.0)?;
                    settings.SetMarginLeft(0.0)?;
                    settings.SetMarginRight(0.0)?;
                    settings.SetShouldPrintBackgrounds(true)?;
                    settings.SetShouldPrintHeaderAndFooter(false)?;
                    let handler = PrintToPdfCompletedHandler::create(Box::new(move |result, ok| {
                        let outcome = match (result, ok) {
                            (Ok(()), true) => Ok(()),
                            (Err(e), _) => Err(format!("E_PDF_FAILED|{e}")),
                            (Ok(()), false) => Err("E_PDF_FAILED".to_string()),
                        };
                        if let Some(tx) = tx_cb.lock().unwrap().take() {
                            let _ = tx.send(outcome);
                        }
                        Ok(())
                    }));
                    core7.PrintToPdf(&target, &settings, &handler)
                }
            })();
            if let Err(e) = started {
                if let Some(tx) = tx_start.lock().unwrap().take() {
                    let _ = tx.send(Err(format!("E_PDF_FAILED|{e}")));
                }
            }
        })
        .map_err(|e| e.to_string())?;

    tokio::time::timeout(std::time::Duration::from_secs(60), rx)
        .await
        .map_err(|_| "E_PDF_TIMEOUT".to_string())?
        .map_err(|_| "E_PDF_FAILED".to_string())?
}

#[cfg(not(windows))]
pub async fn print_to_pdf(_window: &tauri::WebviewWindow, _path: &std::path::Path) -> Result<(), String> {
    Err(UNSUPPORTED.into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::Path;

    #[test]
    fn target_validation() {
        let d = tempfile::tempdir().unwrap();
        assert!(validate_target(&d.path().join("a.pdf")).is_ok());
        assert!(validate_target(&d.path().join("a.PDF")).is_ok());
        assert!(validate_target(&d.path().join("a.exe")).is_err());
        assert!(validate_target(&d.path().join("noext")).is_err());
        assert!(validate_target(&d.path().join("missing").join("a.pdf")).is_err());
        assert!(validate_target(Path::new("a.pdf")).is_ok());
    }
}
