/** Tipi condivisi fra frontend e backend (specchio delle strutture serializzate da Rust). */

export interface MarkdownDocument {
  path: string;
  name: string;
  text: string;
  encoding: string;
}

export interface RecentEntry {
  path: string;
  name: string;
  /** Secondi dall'epoca Unix. */
  opened_at: number;
}

export interface CacheInfo {
  files: number;
  bytes: number;
}

export interface ClearReport {
  removed: number;
  failed: number;
}

export interface Session {
  paths: string[];
  active: number;
}

/**
 * Contratto con il backend nativo. L'interfaccia utente dipende solo da questo tipo:
 * l'unica implementazione concreta (Tauri) vive in `modules/backend/tauriBackend.ts`.
 */
export interface Backend {
  openDocument(path: string): Promise<MarkdownDocument>;
  /** `null` se l'utente annulla la selezione. */
  pickDocument(): Promise<MarkdownDocument | null>;
  /** Documento passato come argomento all'avvio, se presente. */
  initialDocument(): Promise<MarkdownDocument | null>;
  onDocumentDropped(handler: (path: string) => void): Promise<() => void>;
  recentList(): Promise<RecentEntry[]>;
  recentRemove(path: string): Promise<void>;
  recentClear(): Promise<void>;
  getTheme(): Promise<string>;
  setTheme(theme: string): Promise<void>;
  /** Lingua scelta ("" = quella del sistema). */
  getLanguage(): Promise<string>;
  setLanguage(language: string): Promise<void>;
  cacheInfo(): Promise<CacheInfo>;
  cacheClear(): Promise<ClearReport>;
  openExternal(url: string): Promise<void>;
  /** Apre la guida utente nel browser predefinito. */
  openHelp(lang: string): Promise<void>;
  print(): Promise<void>;
  /** Contenuto grezzo del file laterale delle annotazioni (`null` se non esiste). Lancia se danneggiato. */
  loadAnnotations(docPath: string): Promise<unknown | null>;
  /** `null` elimina il file laterale. */
  saveAnnotations(docPath: string, data: unknown | null): Promise<void>;
  /** Finestra «Salva con nome» per il PDF (`null` se annullata). Lancia `PDF_UNSUPPORTED` se non disponibile. */
  pickPdfPath(docPath: string): Promise<string | null>;
  exportPdf(path: string): Promise<void>;
  /** Copie `.bak` del documento e delle annotazioni. */
  backupDocument(docPath: string): Promise<void>;
  /** Lancia `E_DOC_CHANGED` se su disco non c'è più `expected`; `null` sovrascrive comunque. */
  saveDocument(docPath: string, text: string, expected: string | null): Promise<void>;
  /** Con modifiche non salvate la chiusura della finestra viene chiesta a `onCloseRequested`. */
  setUnsaved(unsaved: boolean): Promise<void>;
  onCloseRequested(handler: () => void): Promise<() => void>;
  closeApp(): Promise<void>;
  /** «Salva con nome»: percorso scelto dall'utente (`null` se annulla). */
  pickSavePath(suggestedName: string, currentPath: string): Promise<string | null>;
  getSession(): Promise<Session>;
  setSession(session: Session): Promise<void>;
  getRestoreTabs(): Promise<boolean>;
  setRestoreTabs(restore: boolean): Promise<void>;
  /** URL con cui il webview richiede una risorsa multimediale al backend. */
  mediaUrl(docPath: string, src: string): string;
}
