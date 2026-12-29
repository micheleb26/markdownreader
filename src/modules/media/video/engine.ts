import type { ComponentType } from "react";

export interface VideoPlayerProps {
  /** URL già risolto dall'host: il motore non sa da dove provenga il video. */
  src: string;
  title: string;
  /** Messaggio leggibile o codice `E_…` traducibile; il motore non deve mai bloccare l'applicazione. */
  onError(message: string): void;
}

/**
 * Astrazione del motore di riproduzione video. Indipendente da Markdown e da Tauri:
 * per cambiare motore basta registrarne un altro (`setVideoEngine`).
 */
export interface VideoEngine {
  readonly id: string;
  Player: ComponentType<VideoPlayerProps>;
}
