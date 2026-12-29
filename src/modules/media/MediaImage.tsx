import { useState } from "react";
import { useI18n } from "../i18n";
import type { MediaRef } from "../markdown/engine";
import { useMediaResolver } from "./MediaContext";

/** Immagini e GIF animate: caricate dal browser solo quando visibili (lazy), mai direttamente da Internet. */
export function MediaImage({ media }: { media: MediaRef }) {
  const { t } = useI18n();
  const { resolve } = useMediaResolver();
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <span className="media-fallback" role="img" aria-label={media.alt}>
        {t("media.imageUnavailable")}{media.alt ? `: ${media.alt}` : ""}
      </span>
    );
  }
  return (
    <img
      className="media-image"
      src={resolve(media.src)}
      alt={media.alt}
      title={media.title}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}
