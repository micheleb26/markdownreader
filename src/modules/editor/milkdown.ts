/** Unico punto che conosce Milkdown/ProseMirror: l'interfaccia usa solo `EditorHandle`. */
import { commandsCtx, defaultValueCtx, Editor, editorViewCtx, parserCtx, remarkStringifyOptionsCtx, rootCtx, schemaCtx, serializerCtx } from "@milkdown/kit/core";
import { history, redoCommand, undoCommand } from "@milkdown/kit/plugin/history";
import {
  commonmark,
  createCodeBlockCommand,
  imageSchema,
  insertHrCommand,
  insertImageCommand,
  toggleEmphasisCommand,
  toggleInlineCodeCommand,
  toggleLinkCommand,
  toggleStrongCommand,
  turnIntoTextCommand,
  wrapInBlockquoteCommand,
  wrapInBulletListCommand,
  wrapInHeadingCommand,
  wrapInOrderedListCommand,
} from "@milkdown/kit/preset/commonmark";
import { addColAfterCommand, addRowAfterCommand, gfm, insertTableCommand, toggleStrikethroughCommand } from "@milkdown/kit/preset/gfm";
import { Fragment, type Node as PmNode } from "@milkdown/kit/prose/model";
import { Plugin, Selection, type EditorState } from "@milkdown/kit/prose/state";
import { deleteColumn, deleteRow, deleteTable } from "@milkdown/kit/prose/tables";
import type { EditorView } from "@milkdown/kit/prose/view";
import { SerializerState } from "@milkdown/kit/transformer";
import { $nodeSchema, $prose, $view } from "@milkdown/kit/utils";
import { mergeBlocks, splitBlocks, type OriginalNode, type Segment } from "./blocks";

// Tauri congela `Object.prototype` (difesa dal prototype pollution) e Milkdown assegna
// `this.toString` nel costruttore del serializzatore: senza una proprietà propria, scrivibile,
// sul prototipo della classe l'assegnazione fallisce. Si corregge qui, senza togliere la difesa.
Object.defineProperty(SerializerState.prototype, "toString", { value: Object.prototype.toString, writable: true, configurable: true });

export type EditorCommand =
  | "bold"
  | "italic"
  | "strike"
  | "code"
  | "bulletList"
  | "orderedList"
  | "taskList"
  | "quote"
  | "codeBlock"
  | "rule"
  | "table"
  | "rowAdd"
  | "colAdd"
  | "rowDelete"
  | "colDelete"
  | "tableDelete"
  | "undo"
  | "redo";

export interface SelectionState {
  marks: string[];
  heading: number;
  inTable: boolean;
  blocks: string[];
}

export interface EditorHandle {
  /** Markdown completo, con i blocchi non toccati identici all'originale. */
  getMarkdown(): string;
  /** Vero se il contenuto differisce dall'ultimo salvataggio. */
  isDirty(): boolean;
  markSaved(): void;
  run(command: EditorCommand): void;
  setHeading(level: number): void;
  setLink(href: string): void;
  insertImage(src: string, alt: string): void;
  currentLink(): string;
  focus(): void;
  destroy(): void;
}

export interface EditorOptions {
  root: HTMLElement;
  source: string;
  label: string;
  resolveImage(src: string): string;
  onChange(): void;
  onSelection(state: SelectionState): void;
}

/** Blocco non modificabile (HTML, front matter, riferimenti): mostrato come sorgente, mai eseguito. */
const rawBlock = $nodeSchema("mdr_raw", () => ({
  group: "block",
  atom: true,
  selectable: true,
  attrs: { source: { default: "" } },
  parseDOM: [{ tag: "pre[data-raw]", getAttrs: (dom) => ({ source: (dom as HTMLElement).textContent ?? "" }) }],
  toDOM: (node) => ["pre", { "data-raw": "", class: "editor-raw", contenteditable: "false" }, String(node.attrs.source)],
  parseMarkdown: { match: () => false, runner: () => undefined },
  toMarkdown: {
    match: (node) => node.type.name === "mdr_raw",
    runner: (state, node) => void state.addNode("html", undefined, node.attrs.source as string),
  },
}));

/** Impronta di un nodo, ignorando attributi derivati (id dei titoli). */
function keyOf(node: PmNode): string {
  return JSON.stringify(node.toJSON(), (k, v) => (k === "id" ? undefined : (v as unknown)));
}

const children = (node: PmNode): PmNode[] => {
  const out: PmNode[] = [];
  node.forEach((c) => out.push(c));
  return out;
};

function selectionState(state: EditorState): SelectionState {
  const { $from, from, to, empty } = state.selection;
  const marks = Object.values(state.schema.marks)
    .filter((m) => (empty ? !!m.isInSet(state.storedMarks ?? $from.marks()) : state.doc.rangeHasMark(from, to, m)))
    .map((m) => m.name);
  const blocks: string[] = [];
  let heading = 0;
  for (let d = $from.depth; d > 0; d--) {
    const n = $from.node(d);
    blocks.push(n.type.name);
    if (n.type.name === "heading") heading = Number(n.attrs.level);
    if (n.type.name === "list_item" && n.attrs.checked != null) blocks.push("task");
  }
  return { marks, heading, blocks, inTable: blocks.includes("table") };
}

export async function createEditor(options: EditorOptions): Promise<EditorHandle> {
  const eol = options.source.includes("\r\n") ? "\r\n" : "\n";
  const source = options.source.replace(/\r\n?/g, "\n");

  const imageView = $view(imageSchema.node, () => (node) => {
    const img = document.createElement("img");
    img.src = options.resolveImage(String(node.attrs.src));
    img.alt = String(node.attrs.alt);
    img.title = String(node.attrs.title || node.attrs.src);
    img.className = "media-image";
    return { dom: img };
  });

  const watcher = $prose(
    () =>
      new Plugin({
        view: () => ({
          update: (view: EditorView, prev: EditorState) => {
            if (!view.state.doc.eq(prev.doc)) options.onChange();
            options.onSelection(selectionState(view.state));
          },
        }),
      }),
  );

  const editor = await Editor.make()
    .config((ctx) => {
      ctx.set(rootCtx, options.root);
      ctx.set(defaultValueCtx, "");
      ctx.update(remarkStringifyOptionsCtx, (prev) => ({ ...prev, bullet: "-" as const, rule: "-" as const, emphasis: "*" as const }));
    })
    .use(commonmark)
    .use(gfm)
    .use(history)
    .use(rawBlock)
    .use(imageView)
    .use(watcher)
    .create();

  const view = editor.ctx.get(editorViewCtx);
  const schema = editor.ctx.get(schemaCtx);
  const parse = editor.ctx.get(parserCtx);
  const serialize = editor.ctx.get(serializerCtx);
  const rawType = schema.nodes.mdr_raw!;

  const segments: Segment[] = splitBlocks(source);
  const nodes: PmNode[] = [];
  const owners: number[] = [];
  segments.forEach((segment, index) => {
    let parsed: PmNode[] = [];
    if (segment.kind === "edit") {
      try {
        parsed = children(parse(segment.source));
      } catch {
        parsed = []; // costrutto che l'editor non conosce: resta com'è
      }
    }
    if (parsed.length === 0) parsed = [rawType.create({ source: segment.source })];
    parsed.forEach((n) => {
      nodes.push(n);
      owners.push(index);
    });
  });
  if (nodes.length === 0) nodes.push(schema.nodes.paragraph!.create());
  view.dispatch(view.state.tr.replaceWith(0, view.state.doc.content.size, Fragment.from(nodes)).setMeta("addToHistory", false));
  view.dispatch(view.state.tr.setSelection(Selection.atStart(view.state.doc)).setMeta("addToHistory", false));

  // L'impronta di partenza si prende dopo che i plugin hanno normalizzato il documento.
  const loaded = children(view.state.doc);
  const original: OriginalNode[] = owners.map((segment, i) => ({ key: keyOf(loaded[i] ?? nodes[i]!), segment }));
  const initialDoc = view.state.doc;
  let saved = initialDoc;

  view.dom.setAttribute("aria-label", options.label);
  view.dom.classList.add("markdown-body");

  // Casella delle attività: un clic sul segno a sinistra la spunta.
  const toggleCheckbox = (e: MouseEvent) => {
    const li = e.target as HTMLElement;
    if (!li.matches?.('li[data-item-type="task"]') || e.clientX > li.getBoundingClientRect().left) return;
    const $pos = view.state.doc.resolve(view.posAtDOM(li, 0));
    for (let d = $pos.depth; d > 0; d--) {
      const n = $pos.node(d);
      if (n.type.name !== "list_item") continue;
      view.dispatch(view.state.tr.setNodeMarkup($pos.before(d), undefined, { ...n.attrs, checked: !n.attrs.checked }));
      return;
    }
  };
  view.dom.addEventListener("mousedown", toggleCheckbox);

  const commands = editor.ctx.get(commandsCtx);
  const call = <T>(key: { key: unknown }, payload?: T) => commands.call(key.key as never, payload as never);

  const toggleTask = () => {
    if (!selectionState(view.state).blocks.includes("list_item")) call(wrapInBulletListCommand);
    const { $from } = view.state.selection;
    for (let d = $from.depth; d > 0; d--) {
      const n = $from.node(d);
      if (n.type.name !== "list_item") continue;
      view.dispatch(view.state.tr.setNodeMarkup($from.before(d), undefined, { ...n.attrs, checked: n.attrs.checked == null ? false : null }));
      return;
    }
  };

  const actions: Record<EditorCommand, () => void> = {
    bold: () => call(toggleStrongCommand),
    italic: () => call(toggleEmphasisCommand),
    strike: () => call(toggleStrikethroughCommand),
    code: () => call(toggleInlineCodeCommand),
    bulletList: () => call(wrapInBulletListCommand),
    orderedList: () => call(wrapInOrderedListCommand),
    taskList: toggleTask,
    quote: () => call(wrapInBlockquoteCommand),
    codeBlock: () => call(createCodeBlockCommand),
    rule: () => call(insertHrCommand),
    table: () => call(insertTableCommand, { row: 3, col: 3 }),
    rowAdd: () => call(addRowAfterCommand),
    colAdd: () => call(addColAfterCommand),
    rowDelete: () => void deleteRow(view.state, view.dispatch),
    colDelete: () => void deleteColumn(view.state, view.dispatch),
    tableDelete: () => void deleteTable(view.state, view.dispatch),
    undo: () => call(undoCommand),
    redo: () => call(redoCommand),
  };

  const linkMark = () => {
    const { $from, from, to } = view.state.selection;
    const type = schema.marks.link!;
    let found = type.isInSet($from.marks());
    view.state.doc.nodesBetween(from, to, (n) => {
      found ??= type.isInSet(n.marks);
    });
    return found;
  };

  return {
    getMarkdown() {
      if (view.state.doc.eq(initialDoc)) return options.source;
      const edited = children(view.state.doc).map((node) => ({
        key: keyOf(node),
        write: () => {
          if (node.type === rawType) return String(node.attrs.source);
          if (node.type.name === "paragraph" && node.content.size === 0) return "";
          return serialize(schema.topNodeType.create(null, node));
        },
      }));
      return mergeBlocks(source, segments, original, edited).replace(/\n/g, eol);
    },
    isDirty: () => !view.state.doc.eq(saved),
    markSaved: () => {
      saved = view.state.doc;
    },
    run(command) {
      actions[command]();
      view.focus();
    },
    setHeading(level) {
      if (level === 0) call(turnIntoTextCommand);
      else call(wrapInHeadingCommand, level);
      view.focus();
    },
    setLink(href) {
      const { from, to, empty } = view.state.selection;
      const type = schema.marks.link!;
      if (linkMark()) {
        const tr = view.state.tr.removeMark(from, to, type);
        view.dispatch(href ? tr.addMark(from, to, type.create({ href })) : tr);
      } else if (href && empty) {
        view.dispatch(view.state.tr.replaceSelectionWith(schema.text(href, [type.create({ href })]), false));
      } else if (href) call(toggleLinkCommand, { href });
      view.focus();
    },
    insertImage(src, alt) {
      call(insertImageCommand, { src, alt });
      view.focus();
    },
    currentLink: () => String(linkMark()?.attrs.href ?? ""),
    focus: () => view.focus(),
    destroy: () => {
      view.dom.removeEventListener("mousedown", toggleCheckbox);
      void editor.destroy();
    },
  };
}
