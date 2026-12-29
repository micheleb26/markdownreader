import { VIDEO_EXTENSIONS } from "../../core/constants";
import type { MediaRef } from "../markdown/engine";

export type MediaKind = "image" | "video" | "unsupported";

export const isRemoteSrc = (src: string): boolean => /^https?:\/\//i.test(src);

function extensionOf(src: string): string {
  const path = src.split(/[?#]/)[0] ?? "";
  const dot = path.lastIndexOf(".");
  return dot < 0 ? "" : path.slice(dot + 1).toLowerCase();
}

/** SVG non è visualizzato: è un formato potenzialmente attivo (vedi docs/SECURITY.md). */
export function classifyMedia(ref: MediaRef): MediaKind {
  const ext = extensionOf(ref.src);
  if (ext === "svg" || ext === "svgz") return "unsupported";
  if (ref.hint === "video" || (VIDEO_EXTENSIONS as readonly string[]).includes(ext)) return "video";
  return "image";
}
