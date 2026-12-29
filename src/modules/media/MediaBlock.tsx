import { useI18n } from "../i18n";
import type { MediaRef } from "../markdown/engine";
import { classifyMedia } from "./classify";
import { MediaImage } from "./MediaImage";
import { MediaVideo } from "./MediaVideo";

/** Punto d'ingresso del modulo: sceglie il visualizzatore in base al tipo di risorsa. */
export function MediaBlock({ media }: { media: MediaRef }) {
  const { t } = useI18n();
  switch (classifyMedia(media)) {
    case "video":
      return <MediaVideo media={media} />;
    case "unsupported":
      return (
        <span className="media-fallback">
          {t("media.unsupported")}{media.alt ? `: ${media.alt}` : ""}
        </span>
      );
    default:
      return <MediaImage media={media} />;
  }
}
