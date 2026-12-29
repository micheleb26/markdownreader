import { useState } from "react";
import type { InkStroke, TextAnnotation } from "./schema";
import type { Resolved } from "./useTextAnnotations";
import { useI18n } from "../i18n";
import { IconClose, IconTrash } from "../ui/icons";

interface Props {
  annotations: TextAnnotation[];
  strokes: InkStroke[];
  resolved: Map<string, Resolved>;
  disabledReason: string | null;
  saveError: string | null;
  onGo(id: string): void;
  onNote(id: string, note: string): void;
  onDelete(id: string): void;
  onClearStrokes(): void;
  onClearAll(): void;
  onClose(): void;
}

const excerpt = (s: string) => {
  const t = s.replace(/\u0000/g, " ").replace(/\s+/g, " ").trim();
  return t.length > 110 ? `${t.slice(0, 110)}…` : t;
};

export function AnnotationPanel(p: Props) {
  const { t } = useI18n();
  const [editing, setEditing] = useState<string | null>(null);
  const sorted = [...p.annotations].sort((a, b) => (p.resolved.get(a.id)?.start ?? a.start) - (p.resolved.get(b.id)?.start ?? b.start));
  const total = p.annotations.length + p.strokes.length;

  return (
    <aside className="annotation-panel" aria-label={t("annotations")}>
      <header>
        <h2>{t("annotations")}</h2>
        <button type="button" className="btn-icon" aria-label={t("panel.close")} onClick={p.onClose}>
          <IconClose />
        </button>
      </header>
      {p.disabledReason && <p className="panel-warning">{p.disabledReason}</p>}
      {p.saveError && <p className="panel-warning" role="alert">{p.saveError}</p>}
      {!p.disabledReason && total === 0 && (
        <p className="panel-empty">{t("panel.empty")}</p>
      )}
      <ul>
        {sorted.map((a) => {
          const orphan = !p.resolved.has(a.id);
          return (
            <li key={a.id} className={orphan ? "orphan" : ""}>
              <button type="button" className="quote" disabled={orphan} onClick={() => p.onGo(a.id)} title={orphan ? t("panel.gone") : t("panel.goto")}>
                <span className={`dot dot-${a.color} ${a.kind}`} aria-hidden="true" />
                <span>{excerpt(a.selector.exact)}</span>
              </button>
              {orphan && <p className="orphan-note">{t("panel.orphan")}</p>}
              {editing === a.id ? (
                <textarea
                  autoFocus
                  defaultValue={a.note ?? ""}
                  aria-label={t("note")}
                  rows={3}
                  maxLength={20000}
                  onBlur={(e) => {
                    p.onNote(a.id, e.target.value.trim());
                    setEditing(null);
                  }}
                />
              ) : (
                <p className="note-text" onClick={() => setEditing(a.id)} title={t("note.edit")}>
                  {a.note || <em>{t("note.addEllipsis")}</em>}
                </p>
              )}
              <button type="button" className="btn-icon small" aria-label={t("panel.deleteOne")} onClick={() => p.onDelete(a.id)}>
                <IconTrash />
              </button>
            </li>
          );
        })}
      </ul>
      {p.strokes.length > 0 && (
        <p className="strokes-row">
          {t(p.strokes.length === 1 ? "panel.strokes.one" : "panel.strokes.many", { n: p.strokes.length })}
          <button type="button" className="btn-ghost" onClick={p.onClearStrokes}>
            {t("panel.deleteStrokes")}
          </button>
        </p>
      )}
      {total > 0 && (
        <footer>
          <button type="button" className="btn-ghost danger-text" onClick={p.onClearAll}>
            {t("panel.deleteAll")}
          </button>
        </footer>
      )}
    </aside>
  );
}
