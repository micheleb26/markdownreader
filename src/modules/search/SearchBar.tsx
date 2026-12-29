import { useEffect, useRef } from "react";
import { useI18n } from "../i18n";
import { IconClose, IconDown, IconSearch, IconUp } from "../ui/icons";

interface Props {
  query: string;
  count: number;
  truncated: boolean;
  /** Indice (da 0) della corrispondenza attiva. */
  active: number;
  onQuery(q: string): void;
  onNext(): void;
  onPrev(): void;
  onClose(): void;
}

export function SearchBar({ query, count, truncated, active, onQuery, onNext, onPrev, onClose }: Props) {
  const { t } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);

  const status = !query.trim() ? "" : count === 0 ? t("search.none") : t("search.status", { n: active + 1, total: `${count}${truncated ? "+" : ""}` });

  return (
    <div className="search-bar" role="search">
      <IconSearch />
      <input
        ref={input}
        type="search"
        value={query}
        placeholder={t("search.placeholder")}
        aria-label={t("search.placeholder")}
        onChange={(e) => onQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.shiftKey ? onPrev() : onNext();
          } else if (e.key === "Escape") {
            e.preventDefault();
            onClose();
          }
        }}
      />
      <span className="search-status" aria-live="polite">
        {status}
      </span>
      <button type="button" className="btn-icon" onClick={onPrev} disabled={count === 0} aria-label={t("search.prev")} title={t("search.prevTitle")}>
        <IconUp />
      </button>
      <button type="button" className="btn-icon" onClick={onNext} disabled={count === 0} aria-label={t("search.next")} title={t("search.nextTitle")}>
        <IconDown />
      </button>
      <button type="button" className="btn-icon" onClick={onClose} aria-label={t("search.close")} title={t("close.esc")}>
        <IconClose />
      </button>
    </div>
  );
}
