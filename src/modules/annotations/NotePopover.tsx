import { useEffect, useRef, useState } from "react";
import { useI18n } from "../i18n";
import { IconTrash } from "../ui/icons";
import { TEXT_COLORS, type AnnotationKind, type TextAnnotation, type TextColor } from "./schema";

interface Props {
  annotation: TextAnnotation;
  point: { x: number; y: number };
  onChange(patch: Partial<Pick<TextAnnotation, "color" | "kind" | "note">>): void;
  onDelete(): void;
  onClose(): void;
}

/** Finestra per modificare colore, tipo e appunto di un'annotazione esistente. */
export function NotePopover({ annotation, point, onChange, onDelete, onClose }: Props) {
  const { t } = useI18n();
  const [note, setNote] = useState(annotation.note ?? "");
  const area = useRef<HTMLTextAreaElement>(null);
  const noteRef = useRef(note);
  noteRef.current = note;

  useEffect(() => area.current?.focus(), []);
  // L'appunto si salva alla chiusura e quando cambia l'annotazione mostrata.
  useEffect(
    () => () => {
      if ((annotation.note ?? "") !== noteRef.current.trim()) onChange({ note: noteRef.current.trim() });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [annotation.id],
  );

  const left = Math.min(Math.max(point.x - 160, 8), window.innerWidth - 328);
  const top = Math.min(point.y + 14, window.innerHeight - 260);
  const setKind = (k: AnnotationKind) => onChange({ kind: k });
  const setColor = (c: TextColor) => onChange({ color: c });

  return (
    <div className="note-popover" style={{ left, top }} role="dialog" aria-label={t("note.dialog")} onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <div className="row">
        <button type="button" className={`seg ${annotation.kind === "highlight" ? "on" : ""}`} onClick={() => setKind("highlight")}>
          {t("note.highlighted")}
        </button>
        <button type="button" className={`seg ${annotation.kind === "underline" ? "on" : ""}`} onClick={() => setKind("underline")}>
          {t("note.underlined")}
        </button>
        <span className="grow" />
        {TEXT_COLORS.map((c) => (
          <button key={c} type="button" className={`dot dot-${c} ${annotation.color === c ? "on" : ""}`} aria-label={t(`color.${c}`)} title={t(`color.${c}`)} onClick={() => setColor(c)} />
        ))}
      </div>
      <textarea ref={area} value={note} placeholder={t("note.write")} aria-label={t("note")} rows={4} maxLength={20000} onChange={(e) => setNote(e.target.value)} />
      <div className="row">
        <button type="button" className="btn-ghost danger-text" onClick={onDelete}>
          <IconTrash /> {t("delete")}
        </button>
        <span className="grow" />
        <button type="button" className="btn-primary small" onClick={onClose}>
          {t("done")}
        </button>
      </div>
    </div>
  );
}
