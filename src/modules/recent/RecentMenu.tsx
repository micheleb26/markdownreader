import type { RecentEntry } from "../../core/types";
import { useI18n } from "../i18n";
import { IconClose, IconFile } from "../ui/icons";

interface Props {
  entries: RecentEntry[];
  onOpen(path: string): void;
  onRemove(path: string): void;
  onClear(): void;
}

function formatDate(secs: number, lang: string): string {
  return new Date(secs * 1000).toLocaleString(lang, { dateStyle: "short", timeStyle: "short" });
}

export function RecentMenu({ entries, onOpen, onRemove, onClear }: Props) {
  const { t, lang } = useI18n();
  return (
    <div className="popover" role="menu" aria-label={t("recent.title")}>
      {entries.length === 0 ? (
        <div className="empty">{t("recent.empty")}</div>
      ) : (
        entries.map((e) => (
          <div className="recent-item" key={e.path} role="none">
            <button type="button" className="open" role="menuitem" onClick={() => onOpen(e.path)} title={e.path}>
              <IconFile />
              <span className="text">
                <span className="name">{e.name}</span>
                <span className="meta">
                  {formatDate(e.opened_at, lang)} · {e.path}
                </span>
              </span>
            </button>
            <button type="button" className="remove" aria-label={t("recent.remove", { name: e.name })} title={t("recent.removeTitle")} onClick={() => onRemove(e.path)}>
              <IconClose />
            </button>
          </div>
        ))
      )}
      {entries.length > 0 && (
        <div className="footer">
          <button type="button" className="btn-ghost" onClick={onClear}>
            {t("recent.clear")}
          </button>
        </div>
      )}
    </div>
  );
}
