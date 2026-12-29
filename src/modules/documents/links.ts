import { EXTERNAL_SCHEMES, MARKDOWN_EXTENSIONS } from "../../core/constants";

export type LinkAction =
  | { type: "anchor"; id: string }
  | { type: "external"; url: string }
  | { type: "document"; path: string }
  | { type: "ignore" };

/** Percorso del file relativo al documento corrente, normalizzando `.` e `..`. */
export function resolveSiblingPath(docPath: string, rel: string): string {
  const sep = docPath.includes("\\") && !docPath.includes("/") ? "\\" : "/";
  const parts = docPath.split(/[\\/]/);
  parts.pop(); // nome del documento
  for (const seg of rel.split("/")) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") parts.length > 1 && parts.pop();
    else parts.push(seg);
  }
  return parts.join(sep);
}

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** Decide cosa fare con un collegamento attivato dall'utente. Nessuno schema pericoloso passa. */
export function classifyLink(href: string, docPath: string): LinkAction {
  if (href.startsWith("#")) return href.length > 1 ? { type: "anchor", id: safeDecode(href.slice(1)) } : { type: "ignore" };
  const scheme = /^([a-zA-Z][a-zA-Z0-9+.-]*:)/.exec(href)?.[1]?.toLowerCase();
  if (scheme) {
    return (EXTERNAL_SCHEMES as readonly string[]).includes(scheme) ? { type: "external", url: href } : { type: "ignore" };
  }
  const path = safeDecode(href.split(/[?#]/)[0] ?? "");
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  if ((MARKDOWN_EXTENSIONS as readonly string[]).includes(ext)) {
    return { type: "document", path: resolveSiblingPath(docPath, path) };
  }
  return { type: "ignore" };
}
