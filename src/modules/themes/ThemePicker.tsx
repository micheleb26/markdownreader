import { useI18n, type MessageKey } from "../i18n";
import { THEMES } from "./themes";

interface Props {
  value: string;
  onChange(id: string): void;
}

/** Selettore a pallini: ogni pallino mostra sfondo e colore del testo del tema. */
export function ThemePicker({ value, onChange }: Props) {
  const { t: tr } = useI18n();
  return (
    <div className="theme-picker" role="radiogroup" aria-label={tr("theme")}>
      {THEMES.map((t) => (
        <button
          key={t.id}
          type="button"
          role="radio"
          aria-checked={value === t.id}
          aria-label={tr(`theme.${t.id}` as MessageKey)}
          title={tr(`theme.${t.id}` as MessageKey)}
          className={`swatch swatch-${t.id}`}
          onClick={() => onChange(t.id)}
        >
          <span>Aa</span>
        </button>
      ))}
    </div>
  );
}
