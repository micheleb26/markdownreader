import { renderToStaticMarkup } from "react-dom/server";
import { getMarkdownEngine } from "../markdown/registry";

/**
 * Il documento come lo mostra il lettore, ma fuori dalla pagina: serve a confrontare il testo
 * prima e dopo una modifica. I media sono segnaposto (non si carica nulla).
 */
export function renderStatic(source: string): HTMLElement {
  const content = getMarkdownEngine().render(source, { renderMedia: (m) => <span data-media={m.src} />, onLink: () => undefined });
  const html = renderToStaticMarkup(<article>{content as never}</article>);
  return new DOMParser().parseFromString(html, "text/html").body.firstElementChild as HTMLElement;
}
