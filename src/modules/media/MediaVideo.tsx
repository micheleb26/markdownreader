import { useState } from "react";
import { useI18n } from "../i18n";
import type { MediaRef } from "../markdown/engine";
import { isRemoteSrc } from "./classify";
import { useMediaResolver } from "./MediaContext";
import { getVideoEngine } from "./video/registry";

/**
 * Blocco video. I video remoti partono solo dopo un'azione esplicita dell'utente
 * (nessun avvio automatico, nessun download preventivo). La riproduzione è delegata
 * al motore video registrato.
 */
export function MediaVideo({ media }: { media: MediaRef }) {
  const { t, error: translate } = useI18n();
  const { resolve } = useMediaResolver();
  const remote = isRemoteSrc(media.src);
  const [armed, setArmed] = useState(!remote);
  const [error, setError] = useState<string | null>(null);
  const label = media.alt || media.title || media.src.split(/[\\/]/).pop() || "video";
  const Player = getVideoEngine().Player;

  return (
    <span className="media-video">
      {error ? (
        <span className="media-fallback" role="alert">
          {translate(error)}
        </span>
      ) : armed ? (
        <Player src={resolve(media.src)} title={label} onError={setError} />
      ) : (
        <button type="button" className="video-start" onClick={() => setArmed(true)}>
          {t("media.playStream", { label })}
        </button>
      )}
      {/* Visibile solo in stampa: i video non si stampano, resta un riferimento statico. */}
      <span className="video-print-fallback">{t("media.video", { label })}{remote ? ` (${media.src})` : ""}</span>
    </span>
  );
}
