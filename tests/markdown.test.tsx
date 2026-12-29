import { describe, expect, it } from "vitest";
import { media, renderMarkdown } from "./helpers";

describe("rendering Markdown", () => {
  it("rende titoli, paragrafi, enfasi e testo barrato", () => {
    const { root } = renderMarkdown("# Titolo\n\n## Sotto\n\nUn **grassetto**, un *corsivo* e ~~barrato~~.");
    expect(root.querySelector("h1")?.textContent).toBe("Titolo");
    expect(root.querySelector("h2")?.textContent).toBe("Sotto");
    expect(root.querySelector("strong")?.textContent).toBe("grassetto");
    expect(root.querySelector("em")?.textContent).toBe("corsivo");
    expect(root.querySelector("del")?.textContent).toBe("barrato");
  });

  it("assegna id ai titoli per i collegamenti interni", () => {
    const { root } = renderMarkdown("## Sezione Uno");
    expect(root.querySelector("h2")?.id).toBe("sezione-uno");
  });

  it("rende elenchi ordinati, non ordinati e annidati", () => {
    const { root } = renderMarkdown("- a\n  - b\n    - c\n\n1. uno\n2. due");
    expect(root.querySelectorAll("ul").length).toBe(3);
    expect(root.querySelector("ol")?.children.length).toBe(2);
  });

  it("rende liste di attività GFM (caselle non modificabili)", () => {
    const { root } = renderMarkdown("- [x] fatto\n- [ ] da fare");
    const boxes = root.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
    expect(boxes.length).toBe(2);
    expect(boxes[0]!.checked).toBe(true);
    expect(boxes[0]!.disabled).toBe(true);
  });

  it("rende tabelle GFM", () => {
    const { root } = renderMarkdown("| A | B |\n|---|---|\n| 1 | 2 |");
    expect(root.querySelectorAll("th").length).toBe(2);
    expect(root.querySelector("td")?.textContent).toBe("1");
  });

  it("rende citazioni, separatori, codice inline e blocchi di codice come solo testo", () => {
    const { root } = renderMarkdown("> citato\n\n---\n\n`inline`\n\n```js\nalert('x'); <b>no</b>\n```");
    expect(root.querySelector("blockquote")?.textContent).toContain("citato");
    expect(root.querySelector("hr")).not.toBeNull();
    expect(root.querySelector("p code")?.textContent).toBe("inline");
    const block = root.querySelector("pre code")!;
    expect(block.textContent).toContain("<b>no</b>");
    expect(block.querySelector("b")).toBeNull();
  });

  it("delega immagini e video al modulo multimediale senza caricarli", () => {
    const { root } = renderMarkdown('![logo](img/a.png "t")\n\n![clip](v/c.mp4)');
    expect(root.querySelectorAll("img").length).toBe(0);
    expect(media.map((m) => m.src)).toEqual(["img/a.png", "v/c.mp4"]);
    expect(media[0]).toMatchObject({ alt: "logo", title: "t" });
  });

  it("delega <video> HTML al modulo multimediale", () => {
    renderMarkdown('<video src="clip.mp4" controls autoplay onplay="x()"></video>');
    expect(media).toHaveLength(1);
    expect(media[0]).toMatchObject({ src: "clip.mp4", hint: "video" });
  });

  it("consente HTML sicuro (details, kbd, sup)", () => {
    const { root } = renderMarkdown("<details><summary>Più</summary>testo</details> <kbd>Ctrl</kbd> x<sup>2</sup>");
    expect(root.querySelector("details summary")?.textContent).toBe("Più");
    expect(root.querySelector("kbd")).not.toBeNull();
    expect(root.querySelector("sup")).not.toBeNull();
  });

  it("gestisce un documento vuoto e testo Unicode", () => {
    expect(renderMarkdown("").root.textContent).toBe("");
    expect(renderMarkdown("àèìòù — 日本語 🙂").root.textContent).toContain("日本語 🙂");
  });
});
