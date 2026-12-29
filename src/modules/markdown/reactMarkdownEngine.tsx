import ReactMarkdown, { type Components } from "react-markdown";
import rehypeRaw from "rehype-raw";
import rehypeSanitize from "rehype-sanitize";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";
import type { MarkdownEngine, RenderContext } from "./engine";
import { sanitizeSchema } from "./sanitizeSchema";

const remarkPlugins = [remarkGfm];
// Ordine importante: HTML grezzo -> sanitizzazione -> id dei titoli (la sanitizzazione prefissa gli id).
const rehypePlugins = [rehypeRaw, [rehypeSanitize, sanitizeSchema], rehypeSlug] as never;

function buildComponents(ctx: RenderContext): Components {
  return {
    img: ({ src, alt, title }) =>
      typeof src === "string" && src ? ctx.renderMedia({ src, alt: alt ?? "", title }) : null,
    video: ({ src, title }) =>
      typeof src === "string" && src ? ctx.renderMedia({ src, alt: "", title, hint: "video" }) : null,
    a: ({ href, children, title }) => (
      <a
        href={href}
        title={title}
        onClick={(e) => {
          e.preventDefault();
          if (href) ctx.onLink(href);
        }}
      >
        {children}
      </a>
    ),
  };
}

/** Motore predefinito: react-markdown (CommonMark + GFM), HTML incorporato sanitizzato. */
export const reactMarkdownEngine: MarkdownEngine = {
  id: "react-markdown",
  render(source, ctx) {
    return (
      <ReactMarkdown remarkPlugins={remarkPlugins} rehypePlugins={rehypePlugins} components={buildComponents(ctx)}>
        {source}
      </ReactMarkdown>
    );
  },
};
