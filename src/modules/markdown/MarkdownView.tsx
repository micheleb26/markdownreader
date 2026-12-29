import { forwardRef, memo, useMemo } from "react";
import { getMarkdownEngine } from "./registry";
import type { RenderContext } from "./engine";

interface Props {
  source: string;
  context: RenderContext;
}

/** Componente di visualizzazione: usa il motore registrato e non conosce altro. */
export const MarkdownView = memo(
  forwardRef<HTMLElement, Props>(function MarkdownView({ source, context }, ref) {
    const content = useMemo(() => getMarkdownEngine().render(source, context), [source, context]);
    return (
      <article className="markdown-body" ref={ref}>
        {content}
      </article>
    );
  }),
);
