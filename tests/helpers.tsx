import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { getMarkdownEngine } from "../src/modules/markdown/registry";
import type { MediaRef, RenderContext } from "../src/modules/markdown/engine";

export const media: MediaRef[] = [];
export const links: string[] = [];

export function makeContext(): RenderContext {
  media.length = 0;
  links.length = 0;
  return {
    renderMedia: (m) => {
      media.push(m);
      return <span data-testid="media" data-src={m.src} data-hint={m.hint ?? ""} />;
    },
    onLink: (h) => links.push(h),
  };
}

export function renderMarkdown(source: string, ctx: RenderContext = makeContext()) {
  const view = render(<article>{getMarkdownEngine().render(source, ctx) as ReactNode}</article>);
  return { ...view, root: view.container.querySelector("article")! };
}
