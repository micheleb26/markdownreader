/** Evidenziazione tramite CSS Custom Highlight API: non modifica il DOM gestito da React. */
const ALL = "search-match";
const ACTIVE = "search-active";

interface HighlightRegistry {
  set(name: string, h: unknown): void;
  delete(name: string): void;
}

function registry(): { reg: HighlightRegistry; Highlight: new (...r: Range[]) => unknown } | null {
  const reg = (globalThis.CSS as unknown as { highlights?: HighlightRegistry } | undefined)?.highlights;
  const Highlight = (globalThis as unknown as { Highlight?: new (...r: Range[]) => unknown }).Highlight;
  return reg && Highlight ? { reg, Highlight } : null;
}

export function paintHighlights(ranges: Range[], activeIndex: number): void {
  const r = registry();
  if (!r) return;
  if (ranges.length === 0) return clearHighlights();
  // priority maggiore: la ricerca resta visibile sopra le annotazioni
  const all = new r.Highlight(...ranges) as { priority: number };
  all.priority = 10;
  r.reg.set(ALL, all);
  const active = ranges[activeIndex];
  if (active) {
    const h = new r.Highlight(active) as { priority: number };
    h.priority = 11;
    r.reg.set(ACTIVE, h);
  }
}

export function clearHighlights(): void {
  const r = registry();
  r?.reg.delete(ALL);
  r?.reg.delete(ACTIVE);
}

/** Porta la corrispondenza attiva al centro dell'area visibile. */
export function revealRange(range: Range): void {
  const el = range.startContainer.parentElement;
  el?.scrollIntoView?.({ block: "center", behavior: "auto" });
}
