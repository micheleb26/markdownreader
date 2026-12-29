import { useEffect, useState, type RefObject } from "react";
import { useI18n } from "../i18n";
import { IconHighlight, IconNote, IconUnderline } from "../ui/icons";
import { TEXT_COLORS, type AnnotationKind, type TextColor } from "./schema";

interface Props {
  articleRef: RefObject<HTMLElement | null>;
  enabled: boolean;
  onCreate(kind: AnnotationKind, color: TextColor, withNote: boolean): void;
}

interface Pos {
  x: number;
  y: number;
}

/** Piccola barra flottante che compare sopra il testo selezionato. */
export function SelectionBubble({ articleRef, enabled, onCreate }: Props) {
  const { t } = useI18n();
  const [pos, setPos] = useState<Pos | null>(null);
  const [kind, setKind] = useState<AnnotationKind>("highlight");

  useEffect(() => {
    if (!enabled) return setPos(null);
    const evaluate = (e: Event) => {
      // Non per tasto destro né per «seleziona tutto»: solo trascinamento o Maiusc+frecce.
      if (e instanceof MouseEvent && e.button !== 0) return;
      if (e instanceof KeyboardEvent && !(e.shiftKey || e.key === "Shift")) return;
      const sel = window.getSelection();
      const article = articleRef.current;
      if (!sel || sel.isCollapsed || sel.rangeCount === 0 || !article) return setPos(null);
      const range = sel.getRangeAt(0);
      if (!article.contains(range.commonAncestorContainer) || !sel.toString().trim()) return setPos(null);
      const r = range.getBoundingClientRect();
      const x = Math.min(Math.max(r.left + r.width / 2, 150), window.innerWidth - 150);
      setPos({ x, y: r.top > 110 ? r.top - 12 : r.bottom + 12 });
    };
    const hideIfCollapsed = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) setPos(null);
    };
    document.addEventListener("mouseup", evaluate);
    document.addEventListener("keyup", evaluate);
    document.addEventListener("selectionchange", hideIfCollapsed);
    const hide = () => setPos(null);
    document.addEventListener("contextmenu", hide);
    return () => {
      document.removeEventListener("mouseup", evaluate);
      document.removeEventListener("keyup", evaluate);
      document.removeEventListener("selectionchange", hideIfCollapsed);
      document.removeEventListener("contextmenu", hide);
    };
  }, [articleRef, enabled]);

  if (!pos) return null;
  const create = (color: TextColor, withNote = false) => {
    onCreate(kind, color, withNote);
    window.getSelection()?.removeAllRanges();
    setPos(null);
  };
  return (
    <div
      className={`selection-bubble ${pos.y < 130 ? "below" : ""}`}
      style={{ left: pos.x, top: pos.y }}
      role="toolbar"
      aria-label={t("sel.toolbar")}
      onMouseDown={(e) => e.preventDefault()} // non perdere la selezione
    >
      <button type="button" className={`seg ${kind === "highlight" ? "on" : ""}`} aria-label={t("highlight")} title={t("highlight")} onClick={() => setKind("highlight")}>
        <IconHighlight />
      </button>
      <button type="button" className={`seg ${kind === "underline" ? "on" : ""}`} aria-label={t("underline")} title={t("underline")} onClick={() => setKind("underline")}>
        <IconUnderline />
      </button>
      <span className="sep" />
      {TEXT_COLORS.map((c) => (
        <button key={c} type="button" className={`dot dot-${c}`} aria-label={t(kind === "highlight" ? "highlight.in" : "underline.in", { color: t(`color.${c}`) })} title={t(`color.${c}`)} onClick={() => create(c)} />
      ))}
      <span className="sep" />
      <button type="button" className="seg" aria-label={t("note.add")} title={t("note.addTitle")} onClick={() => create("yellow", true)}>
        <IconNote />
      </button>
    </div>
  );
}
