import type { VideoEngine, VideoPlayerProps } from "./engine";

const MEDIA_ERR_ABORTED = 1;
const MEDIA_ERR_NETWORK = 2;
const MEDIA_ERR_DECODE = 3;

/** Codice del messaggio (lo traduce chi ospita il player). */
export function describeMediaError(code: number | undefined): string {
  switch (code) {
    case MEDIA_ERR_ABORTED:
      return "E_MEDIA_ABORTED";
    case MEDIA_ERR_NETWORK:
      return "E_MEDIA_NETWORK";
    case MEDIA_ERR_DECODE:
      return "E_MEDIA_DECODE";
    default:
      return "E_MEDIA_UNSUPPORTED";
  }
}

/** Motore predefinito: elemento <video> del WebView di sistema, con i controlli nativi. */
function NativePlayer({ src, title, onError }: VideoPlayerProps) {
  return (
    <video
      className="video-element"
      src={src}
      title={title}
      controls
      preload="metadata"
      playsInline
      controlsList="nodownload"
      onError={(e) => onError(describeMediaError(e.currentTarget.error?.code))}
    />
  );
}

export const nativeVideoEngine: VideoEngine = { id: "webview-native", Player: NativePlayer };
