/** Seleziona tutto il testo di un elemento (il documento, non l'interfaccia). */
export function selectContents(el: HTMLElement): void {
  const sel = window.getSelection();
  if (!sel) return;
  const range = document.createRange();
  range.selectNodeContents(el);
  sel.removeAllRanges();
  sel.addRange(range);
}

export const hasSelection = (): boolean => {
  const sel = window.getSelection();
  return !!sel && !sel.isCollapsed && sel.toString() !== "";
};

/** Copia la selezione come farebbe Ctrl+C (testo semplice e formattato). */
export function copySelection(): void {
  document.execCommand("copy");
}

/** Campi di testo: tengono il comportamento nativo di tastiera e tasto destro. */
export const isTextField = (target: EventTarget | null): boolean =>
  target instanceof Element && !!target.closest('input:not([type="checkbox"]):not([type="radio"]), textarea, [contenteditable="true"]');
