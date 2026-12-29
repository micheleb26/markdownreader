import { version } from "../../../package.json";
import { useCallback, useEffect, useState } from "react";
import type { CacheInfo } from "../../core/types";
import { useBackend } from "../backend/BackendContext";
import { LANGUAGES, useI18n } from "../i18n";
import { ConfirmDialog } from "../ui/ConfirmDialog";

/** Autore e sito mostrati in fondo alle impostazioni. */
const AUTHOR = "michele.b26";
const WEBSITE = "https://github.com/micheleb26/markdownreader";

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

interface Props {
  language: string;
  onLanguage(id: string): void;
  restoreTabs: boolean;
  onRestoreTabs(restore: boolean): void;
  onClose(): void;
}

export function SettingsDialog({ language, onLanguage, restoreTabs, onRestoreTabs, onClose }: Props) {
  const { t } = useI18n();
  const backend = useBackend();
  const [info, setInfo] = useState<CacheInfo | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<{ removed: number; failed: number } | "error" | null>(null);

  const refresh = useCallback(() => backend.cacheInfo().then(setInfo).catch(() => setInfo(null)), [backend]);
  useEffect(() => void refresh(), [refresh]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !confirming && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, confirming]);

  const clear = async () => {
    setConfirming(false);
    try {
      const r = await backend.cacheClear();
      setMessage(r);
    } catch {
      setMessage("error");
    }
    void refresh();
  };

  return (
    <div className="dialog-backdrop" role="presentation">
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <h2 id="settings-title">{t("settings")}</h2>
        <label className="field">
          <strong>{t("language")}</strong>
          <select value={language} onChange={(e) => onLanguage(e.target.value)}>
            <option value="">{t("language.auto")}</option>
            {LANGUAGES.map((l) => (
              <option key={l.id} value={l.id} lang={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
        <label className="check">
          <input type="checkbox" checked={restoreTabs} onChange={(e) => onRestoreTabs(e.target.checked)} />
          {t("settings.restoreTabs")}
        </label>
        <p>
          <strong>{t("cache.title")}</strong>
        </p>
        <p className="note">
          {info ? t("cache.info", { files: info.files, size: formatBytes(info.bytes) }) : t("cache.unavailable")}. {t("cache.note")}
        </p>
        <p>
          <button type="button" onClick={() => setConfirming(true)}>
            {t("cache.clear")}
          </button>
        </p>
        {message && (
          <p role="status">
            {message === "error" ? t("cache.failed") : t(message.failed > 0 ? "cache.partial" : "cache.cleared", { n: message.removed, failed: message.failed })}
          </p>
        )}
        <p className="note about">
          Markdown Reader · {t("about.version")} {version}
          <br />
          {t("about.author")} {AUTHOR}
          <br />
          <a
            href={WEBSITE}
            onClick={(e) => {
              e.preventDefault();
              void backend.openExternal(WEBSITE).catch(() => undefined);
            }}
          >
            {WEBSITE}
          </a>
        </p>
        <div className="actions">
          <button type="button" onClick={onClose}>
            {t("close")}
          </button>
        </div>
      </div>
      {confirming && (
        <ConfirmDialog
          title={t("cache.clear")}
          message={t("cache.confirmMessage")}
          note={t("cache.confirmNote")}
          confirmLabel={t("clear")}
          onConfirm={clear}
          onCancel={() => setConfirming(false)}
        />
      )}
    </div>
  );
}
