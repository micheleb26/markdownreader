import type { ReactNode } from "react";

/** Risorsa multimediale individuata nel documento (il renderer NON la carica). */
export interface MediaRef {
  src: string;
  alt: string;
  title?: string;
  /** Indicazione del renderer quando il documento la rende esplicita (es. `<video>`). */
  hint?: "image" | "video";
}

/** Servizi che l'host offre al motore: tutto ciò che il Markdown non deve sapere come fare. */
export interface RenderContext {
  /** Rende una risorsa multimediale: caricamento, validazione e cache non sono compito del motore. */
  renderMedia(ref: MediaRef): ReactNode;
  /** Chiamata quando l'utente attiva un collegamento. */
  onLink(href: string): void;
}

/**
 * Astrazione del motore Markdown. Un'implementazione trasforma testo Markdown in nodi React,
 * non dipende da Tauri né dal backend e delega le risorse a `RenderContext`.
 * Sostituire il motore = fornire un'altra implementazione e registrarla (vedi `registry.ts`).
 */
export interface MarkdownEngine {
  readonly id: string;
  render(source: string, ctx: RenderContext): ReactNode;
}
