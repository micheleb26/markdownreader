/**
 * Registro dei temi. Ogni tema corrisponde a un blocco `[data-theme="<id>"]` in
 * `themes.css`. Per aggiungerne uno: voce qui + blocco CSS con le stesse variabili.
 */
export interface Theme {
  id: string;
  label: string;
}

export const THEMES: readonly Theme[] = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "sepia", label: "Sepia / Warm" },
  { id: "paper", label: "Paper" },
];

export const DEFAULT_THEME = "light";

export const isKnownTheme = (id: string): boolean => THEMES.some((t) => t.id === id);

export function applyTheme(id: string, root: HTMLElement = document.documentElement): string {
  const theme = isKnownTheme(id) ? id : DEFAULT_THEME;
  root.dataset.theme = theme;
  return theme;
}
