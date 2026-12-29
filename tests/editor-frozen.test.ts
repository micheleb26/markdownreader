/** Come nell'app reale: Tauri (`freezePrototype`) congela Object.prototype prima del codice. */
import { beforeAll, expect, it } from "vitest";
import { createEditor, type EditorCommand } from "../src/modules/editor/milkdown";

beforeAll(() => {
  Object.freeze(Object.prototype);
});

it("l'editor si apre, applica ogni comando e salva con Object.prototype congelato", async () => {
  const root = document.body.appendChild(document.createElement("div"));
  const source = "# T\n\ntesto [a](https://example.com) **b**\n\n- [ ] x\n\n| a |\n|---|\n| 1 |\n\n```js\nx\n```\n\n![i](./i.png)\n";
  const e = await createEditor({ root, source, label: "E", resolveImage: (s) => s, onChange: () => undefined, onSelection: () => undefined });
  expect(e.getMarkdown()).toBe(source);
  const commands: EditorCommand[] = ["bold", "italic", "strike", "code", "bulletList", "orderedList", "taskList", "quote", "codeBlock", "rule", "table", "rowAdd", "colAdd", "rowDelete", "colDelete", "tableDelete", "undo", "redo"];
  for (const c of commands) {
    e.run(c);
    expect(() => e.getMarkdown(), c).not.toThrow();
  }
  e.setHeading(2);
  e.setLink("https://example.com");
  e.insertImage("./x.png", "x");
  expect(e.getMarkdown()).toContain("./x.png");
  e.destroy();
});
