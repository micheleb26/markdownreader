import "@milkdown/kit/prose/view/style/prosemirror.css";
import "@milkdown/kit/prose/tables/style/tables.css";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type ReactNode } from "react";
import { useI18n, type MessageKey } from "../i18n";
import { EditorIcon, type EditorIconName } from "./icons";
import { createEditor, type EditorCommand, type EditorHandle, type SelectionState } from "./milkdown";

export interface MarkdownEditorRef {
  getMarkdown(): string;
  markSaved(): void;
}

interface Props {
  /** Gli editor delle altre schede restano montati ma nascosti (conservano annulla e cursore). */
  active: boolean;
  source: string;
  resolveImage(src: string): string;
  onDirty(dirty: boolean): void;
}

interface Button {
  command: EditorCommand;
  icon: EditorIconName;
  label: MessageKey;
  /** Mark o nodo che rende il pulsante "premuto". */
  active?: string;
}

const GROUPS: Button[][] = [
  [
    { command: "bold", icon: "bold", label: "editor.bold", active: "strong" },
    { command: "italic", icon: "italic", label: "editor.italic", active: "emphasis" },
    { command: "strike", icon: "strike", label: "editor.strike", active: "strike_through" },
    { command: "code", icon: "code", label: "editor.code", active: "inlineCode" },
  ],
  [
    { command: "orderedList", icon: "ordered", label: "editor.orderedList", active: "ordered_list" },
    { command: "bulletList", icon: "bullet", label: "editor.bulletList", active: "bullet_list" },
    { command: "taskList", icon: "task", label: "editor.taskList", active: "task" },
  ],
  [
    { command: "quote", icon: "quote", label: "editor.quote", active: "blockquote" },
    { command: "codeBlock", icon: "codeBlock", label: "editor.codeBlock", active: "code_block" },
    { command: "rule", icon: "rule", label: "editor.rule" },
    { command: "table", icon: "table", label: "editor.table" },
  ],
  [
    { command: "undo", icon: "undo", label: "editor.undo" },
    { command: "redo", icon: "redo", label: "editor.redo" },
  ],
];

const TABLE_BUTTONS: { command: EditorCommand; label: MessageKey }[] = [
  { command: "rowAdd", label: "editor.rowAdd" },
  { command: "colAdd", label: "editor.colAdd" },
  { command: "rowDelete", label: "editor.rowDelete" },
  { command: "colDelete", label: "editor.colDelete" },
  { command: "tableDelete", label: "editor.tableDelete" },
];

const EMPTY: SelectionState = { marks: [], blocks: [], heading: 0, inTable: false };

export const MarkdownEditor = forwardRef<MarkdownEditorRef, Props>(function MarkdownEditor({ active, source, resolveImage, onDirty }, ref) {
  const { t } = useI18n();
  const host = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorHandle | null>(null);
  const [selection, setSelection] = useState<SelectionState>(EMPTY);
  const [failed, setFailed] = useState(false);
  /** Richiesta di indirizzo per collegamento o immagine. */
  const [prompt, setPrompt] = useState<{ kind: "link" | "image"; value: string } | null>(null);
  const callbacks = useRef({ onDirty, resolveImage });
  callbacks.current = { onDirty, resolveImage };
  // Il sorgente di partenza resta quello dell'apertura: i salvataggi successivi non ricreano l'editor.
  const initial = useRef(source);

  const update = () => {
    callbacks.current.onDirty(editor.current?.isDirty() ?? false);
  };

  useEffect(() => {
    let cancelled = false;
    const mount = document.createElement("div");
    host.current!.appendChild(mount);
    createEditor({
      root: mount,
      source: initial.current,
      label: t("editor.area"),
      resolveImage: (src) => callbacks.current.resolveImage(src),
      onChange: update,
      onSelection: setSelection,
    }).then(
      (handle) => {
        if (cancelled) return handle.destroy();
        editor.current = handle;
        handle.focus();
      },
      (e) => {
        console.error(e);
        if (!cancelled) setFailed(true);
      },
    );
    return () => {
      cancelled = true;
      editor.current?.destroy();
      editor.current = null;
      mount.remove();
    };
  }, []);

  useImperativeHandle(ref, () => ({
    getMarkdown: () => editor.current?.getMarkdown() ?? initial.current,
    markSaved: () => {
      editor.current?.markSaved();
      update();
    },
  }));

  useEffect(() => {
    if (active) editor.current?.focus();
  }, [active]);

  const button = (key: string, label: string, content: ReactNode, onClick: () => void, pressed?: boolean) => (
    <button
      key={key}
      type="button"
      className={pressed ? "on" : ""}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      // Il clic non deve togliere il cursore dal testo.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      {content}
    </button>
  );

  const submitPrompt = () => {
    if (!prompt) return;
    const value = prompt.value.trim();
    if (prompt.kind === "link") editor.current?.setLink(value);
    else if (value) editor.current?.insertImage(value, "");
    setPrompt(null);
  };

  const pressed = (name?: string) => (name ? selection.marks.includes(name) || selection.blocks.includes(name) : undefined);

  return (
    <div className="editor" hidden={!active}>
      <div className="editor-toolbar" role="toolbar" aria-label={t("editor.toolbar")}>
        <span className="group">
          <select
            aria-label={t("editor.style")}
            title={t("editor.style")}
            value={selection.heading}
            onChange={(e) => editor.current?.setHeading(Number(e.target.value))}
          >
            <option value={0}>{t("editor.normal")}</option>
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <option key={n} value={n}>
                {t("editor.heading", { level: String(n) })}
              </option>
            ))}
          </select>
        </span>
        {GROUPS.map((group, i) => (
          <span className="group" key={i}>
            {group.map((b) => button(b.command, t(b.label), <EditorIcon name={b.icon} />, () => editor.current?.run(b.command), pressed(b.active)))}
            {i === 1 && (
              <>
                {button("link", t("editor.link"), <EditorIcon name="link" />, () => setPrompt({ kind: "link", value: editor.current?.currentLink() ?? "" }), pressed("link"))}
                {button("image", t("editor.image"), <EditorIcon name="image" />, () => setPrompt({ kind: "image", value: "" }))}
              </>
            )}
          </span>
        ))}
        {selection.inTable && (
          <span className="group table-tools">
            {TABLE_BUTTONS.map((b) => button(b.command, t(b.label), t(b.label), () => editor.current?.run(b.command)))}
          </span>
        )}
      </div>

      {prompt && (
        <form
          className="editor-prompt"
          onSubmit={(e) => {
            e.preventDefault();
            submitPrompt();
          }}
          onKeyDown={(e) => {
            if (e.key !== "Escape") return;
            e.stopPropagation();
            setPrompt(null);
            editor.current?.focus();
          }}
        >
          <label>
            {t(prompt.kind === "link" ? "editor.linkUrl" : "editor.imageUrl")}
            <input autoFocus type="text" value={prompt.value} onChange={(e) => setPrompt({ ...prompt, value: e.target.value })} />
          </label>
          <button type="submit" className="btn-primary">
            {t("editor.apply")}
          </button>
          <button type="button" onClick={() => setPrompt(null)}>
            {t("cancel")}
          </button>
        </form>
      )}

      <div
        className="editor-scroll"
        // I collegamenti non navigano mentre si modifica.
        onClickCapture={(e) => (e.target as Element).closest("a") && e.preventDefault()}
      >
        {failed && <p role="alert">{t("editor.failed")}</p>}
        <div className="page" ref={host} />
      </div>
    </div>
  );
});
