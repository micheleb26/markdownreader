import { createContext, useContext } from "react";
import { de } from "./de";
import { en, type MessageKey, type Messages } from "./en";
import { es } from "./es";
import { fr } from "./fr";
import { it } from "./it";
import { pt } from "./pt";

export type { MessageKey };

export const DICTIONARIES = { en, it, es, fr, de, pt } satisfies Record<string, Messages>;
export type Lang = keyof typeof DICTIONARIES;

/** Nome di ogni lingua scritto nella lingua stessa. */
export const LANGUAGES: { id: Lang; label: string }[] = [
  { id: "en", label: "English" },
  { id: "it", label: "Italiano" },
  { id: "es", label: "Español" },
  { id: "fr", label: "Français" },
  { id: "de", label: "Deutsch" },
  { id: "pt", label: "Português" },
];

export const isLang = (v: string): v is Lang => Object.hasOwn(DICTIONARIES, v);

/** Lingua del sistema (es. "pt-BR" -> "pt"); inglese se non supportata. */
export function detectLanguage(preferred: readonly string[] = [navigator.language]): Lang {
  for (const tag of preferred) {
    const base = tag.toLowerCase().split("-")[0]!;
    if (isLang(base)) return base;
  }
  return "en";
}

export type Translate = (key: MessageKey, params?: Record<string, string | number>) => string;

export interface I18n {
  lang: Lang;
  t: Translate;
  /** Traduce un errore: codici `E_…` (opzionalmente `E_…|dettaglio`); gli altri testi restano invariati. */
  error(e: unknown): string;
}

export function createI18n(lang: Lang): I18n {
  const dict: Messages = DICTIONARIES[lang];
  const t: Translate = (key, params = {}) => dict[key].replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m));
  const error = (e: unknown): string => {
    const raw = typeof e === "string" ? e : e instanceof Error ? e.message : "E_UNKNOWN";
    const [code = "", ...rest] = raw.split("|");
    if (!code.startsWith("E_") || !Object.hasOwn(dict, code)) return raw;
    return t(code as MessageKey, { detail: rest.join("|") }).trim();
  };
  return { lang, t, error };
}

export const I18nContext = createContext<I18n | null>(null);

export function useI18n(): I18n {
  return useContext(I18nContext) ?? createI18n(detectLanguage());
}
