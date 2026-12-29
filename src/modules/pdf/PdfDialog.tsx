import { useEffect, useState } from "react";
import { useI18n } from "../i18n";

interface Props {
  hasAnnotations: boolean;
  onExport(includeAnnotations: boolean): void;
  onCancel(): void;
}

export function PdfDialog({ hasAnnotations, onExport, onCancel }: Props) {
  const { t } = useI18n();
  const [include, setInclude] = useState(true);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);
  return (
    <div className="dialog-backdrop" role="presentation">
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="pdf-title">
        <h2 id="pdf-title">{t("pdf.title")}</h2>
        <p>{t("pdf.description")}</p>
        {hasAnnotations && (
          <label className="check">
            <input type="checkbox" checked={include} onChange={(e) => setInclude(e.target.checked)} />
            {t("pdf.include")}
          </label>
        )}
        <div className="actions">
          <button type="button" onClick={onCancel}>
            {t("cancel")}
          </button>
          <button type="button" className="btn-primary" onClick={() => onExport(hasAnnotations && include)} autoFocus>
            {t("pdf.export")}
          </button>
        </div>
      </div>
    </div>
  );
}
