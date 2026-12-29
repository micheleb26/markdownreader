import { useEffect } from "react";
import { useI18n } from "../i18n";

interface Props {
  title: string;
  message: string;
  note?: string;
  confirmLabel: string;
  /** Terza scelta, fra Annulla e conferma. */
  secondaryLabel?: string;
  onSecondary?(): void;
  onConfirm(): void;
  onCancel(): void;
}

export function ConfirmDialog({ title, message, note, confirmLabel, secondaryLabel, onSecondary, onConfirm, onCancel }: Props) {
  const { t } = useI18n();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return (
    <div className="dialog-backdrop" role="presentation">
      <div className="dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title">
        <h2 id="confirm-title">{title}</h2>
        <p>{message}</p>
        {note && <p className="note">{note}</p>}
        <div className="actions">
          <button type="button" onClick={onCancel} autoFocus>
            {t("cancel")}
          </button>
          {secondaryLabel && (
            <button type="button" onClick={onSecondary}>
              {secondaryLabel}
            </button>
          )}
          <button type="button" className="danger" onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
