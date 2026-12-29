import { useI18n } from "../i18n";
import type { TextAnnotation } from "./schema";

/** Elenco degli appunti in coda al documento: visibile solo in stampa / PDF. */
export function PrintNotes({ annotations }: { annotations: TextAnnotation[] }) {
  const { t } = useI18n();
  const withNotes = annotations.filter((a) => a.note);
  if (withNotes.length === 0) return null;
  return (
    <section className="print-notes" aria-hidden="true">
      <h2>{t("notes.heading")}</h2>
      <ol>
        {withNotes.map((a) => (
          <li key={a.id}>
            <blockquote>{a.selector.exact.replace(/\u0000/g, " ").slice(0, 200)}</blockquote>
            <p>{a.note}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
