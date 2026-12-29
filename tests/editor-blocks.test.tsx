import { afterEach, describe, expect, it } from "vitest";
import { matchSequences, splitBlocks } from "../src/modules/editor/blocks";
import { createEditor, type EditorHandle } from "../src/modules/editor/milkdown";

const SAMPLE = `---
title: Prova
---

Titolo setext
=============

*  elenco   con spazi strani
*  secondo

| a | b |
|:--|--:|
| 1 | 2 |

<div align="center">
  <b>HTML</b>
</div>

Vedi [qui][rif] e una nota[^1].

    codice indentato

- [ ] da fare
- [x] fatto

Riga con  
a capo forzato, _corsivo_ e \`codice\`.

![img](./a.png "T")

[rif]: https://example.com
[^1]: Testo della nota.
`;

let editor: EditorHandle | null = null;
let root: HTMLElement;
const open = async (source: string) => {
  root = document.body.appendChild(document.createElement("div"));
  editor = await createEditor({ root, source, label: "Editor", resolveImage: (s) => `media:${s}`, onChange: () => undefined, onSelection: () => undefined });
  return editor;
};
afterEach(() => {
  editor?.destroy();
  editor = null;
  document.body.innerHTML = "";
});

/** Aggiunge testo in fondo al primo elemento che corrisponde, come farebbe l'utente. */
async function type(selector: string, text: string) {
  const el = root.querySelector(selector)!;
  el.appendChild(document.createTextNode(text));
  await new Promise((r) => setTimeout(r, 30));
}

describe("blocchi del documento", () => {
  it("riconosce i blocchi da conservare così come sono", () => {
    const raw = splitBlocks(SAMPLE).filter((s) => s.kind === "raw").map((s) => s.source.split("\n")[0]);
    expect(raw).toEqual(["---", '<div align="center">', "Vedi [qui][rif] e una nota[^1].", "[rif]: https://example.com", "[^1]: Testo della nota."]);
  });

  it("abbina le sequenze", () => {
    expect(matchSequences(["a", "b", "c"], ["a", "x", "c"])).toEqual([0, null, 2]);
    expect(matchSequences(["a", "b", "c"], ["b", "a", "c"]).filter((x) => x !== null)).toHaveLength(2);
  });
});

describe("editor: fedeltà del Markdown", () => {
  it("senza modifiche restituisce il file identico, anche con CRLF", async () => {
    for (const source of [SAMPLE, SAMPLE.replace(/\n/g, "\r\n"), "", "solo testo", "\n\n# A\n\n\n\nB\n\n"]) {
      const e = await open(source);
      expect(e.getMarkdown()).toBe(source);
      expect(e.isDirty()).toBe(false);
      e.destroy();
      editor = null;
    }
  });

  it("modificando un paragrafo riscrive solo quello", async () => {
    const e = await open(SAMPLE);
    await type("h1", " nuovo");
    expect(e.isDirty()).toBe(true);
    expect(e.getMarkdown()).toBe(SAMPLE.replace("Titolo setext\n=============", "# Titolo setext nuovo"));
  });

  it("mantiene le fine riga CRLF dopo una modifica", async () => {
    const e = await open("# Uno\r\n\r\ntesto  *  qui\r\n\r\nfine\r\n");
    await type("h1", "!");
    expect(e.getMarkdown()).toBe("# Uno!\r\n\r\ntesto  *  qui\r\n\r\nfine\r\n");
  });

  it("mostra immagini tramite il backend e l'HTML solo come sorgente", async () => {
    await open(SAMPLE);
    expect(root.querySelector("img.media-image")?.getAttribute("src")).toBe("media:./a.png");
    expect(root.querySelector("b")).toBeNull();
    expect(root.querySelector("pre.editor-raw")).not.toBeNull();
  });

  it("applica i comandi della barra", async () => {
    const e = await open("testo\n\naltro\n");
    e.run("bulletList");
    expect(e.getMarkdown()).toBe("- testo\n\naltro\n");
    e.run("undo");
    expect(e.getMarkdown()).toBe("testo\n\naltro\n");
    e.setHeading(2);
    expect(e.getMarkdown()).toBe("## testo\n\naltro\n");
  });
});
