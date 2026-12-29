import type { Backend } from "../../core/types";

export type ExportOutcome = { status: "saved"; path: string } | { status: "cancelled" } | { status: "unsupported" };

export interface ExportHooks {
  /** Prepara la pagina (es. nasconde le annotazioni) e attende che sia pronta. */
  prepare(): Promise<void>;
  /** Ripristina lo stato normale: viene sempre chiamata. */
  restore(): void;
}

/** Esporta il documento in PDF con lo stile di stampa. Su piattaforme senza supporto nativo restituisce `unsupported`. */
export async function exportDocumentPdf(backend: Backend, docPath: string, hooks: ExportHooks): Promise<ExportOutcome> {
  let path: string | null;
  try {
    path = await backend.pickPdfPath(docPath);
  } catch (e) {
    if (String(e) === "PDF_UNSUPPORTED") return { status: "unsupported" };
    throw e;
  }
  if (!path) return { status: "cancelled" };
  await hooks.prepare();
  try {
    await backend.exportPdf(path);
  } finally {
    hooks.restore();
  }
  return { status: "saved", path };
}
