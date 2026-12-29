/**
 * Unica implementazione di `Backend` e unico punto del frontend che importa `@tauri-apps/*`.
 * Il renderer Markdown, il modulo multimediale e la ricerca non vedono mai questo file.
 */
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { Backend, MarkdownDocument } from "../../core/types";

const MEDIA_SCHEME = "mdrmedia";

export const tauriBackend: Backend = {
  openDocument: (path) => invoke<MarkdownDocument>("open_document", { path }),
  pickDocument: () => invoke<MarkdownDocument | null>("pick_document"),
  async initialDocument() {
    const r = await invoke<MarkdownDocument | null>("initial_document");
    return r ?? null;
  },
  async onDocumentDropped(handler) {
    return listen<string>("document-dropped", (e) => handler(e.payload));
  },
  recentList: () => invoke("recent_list"),
  recentRemove: (path) => invoke("recent_remove", { path }),
  recentClear: () => invoke("recent_clear"),
  async getTheme() {
    return (await invoke<{ theme: string }>("settings_get")).theme;
  },
  setTheme: (theme) => invoke("settings_set_theme", { theme }),
  getLanguage: async () => (await invoke<{ language: string }>("settings_get")).language,
  setLanguage: (language) => invoke("settings_set_language", { language }),
  cacheInfo: () => invoke("cache_info"),
  cacheClear: () => invoke("cache_clear"),
  openExternal: (url) => invoke("open_external", { url }),
  openHelp: (lang) => invoke("open_help", { lang }),
  print: () => invoke("print_page"),
  loadAnnotations: (docPath) => invoke("annotations_load", { path: docPath }),
  saveAnnotations: (docPath, data) => invoke("annotations_save", { path: docPath, data }),
  pickPdfPath: (docPath) => invoke("pick_pdf_path", { docPath }),
  exportPdf: (path) => invoke("export_pdf", { path }),
  backupDocument: (docPath) => invoke("editor_backup", { path: docPath }),
  saveDocument: (docPath, text, expected) => invoke("editor_save", { path: docPath, text, expected }),
  setUnsaved: (dirty) => invoke("editor_set_dirty", { dirty }),
  onCloseRequested: (handler) => listen("close-requested", handler),
  closeApp: () => invoke("editor_close_app"),
  pickSavePath: (suggested, current) => invoke<string | null>("pick_save_path", { suggested, current }),
  getSession: () => invoke("session_get"),
  setSession: (session) => invoke("session_set", { session }),
  getRestoreTabs: async () => (await invoke<{ restore_tabs: boolean }>("settings_get")).restore_tabs,
  setRestoreTabs: (restore) => invoke("settings_set_restore_tabs", { restore }),
  mediaUrl(docPath, src) {
    const base = convertFileSrc("m", MEDIA_SCHEME);
    return `${base}?${new URLSearchParams({ doc: docPath, src }).toString()}`;
  },
};
