import { useCallback, useRef, useState } from "react";
import type { MarkdownDocument } from "../../core/types";

export const MAX_TABS = 10;

export interface Tab {
  id: string;
  /** `path` vuoto = documento nuovo mai salvato. */
  doc: MarkdownDocument;
  editing: boolean;
  /** L'editor ha modifiche non salvate. */
  modified: boolean;
}

export interface TabsState {
  tabs: Tab[];
  active: string | null;
}

let counter = 0;
export const newTab = (doc: MarkdownDocument, editing = false): Tab => ({ id: `tab-${++counter}`, doc, editing, modified: false });
export const emptyDocument = (): MarkdownDocument => ({ path: "", name: "", text: "", encoding: "UTF-8" });

/** I percorsi Windows non distinguono maiuscole e minuscole. */
export function samePath(a: string, b: string): boolean {
  if (!a || !b) return false;
  return a === b || (/^([a-z]:|\\\\)/i.test(a) && a.toLowerCase() === b.toLowerCase());
}

/** Toglie le schede indicate; se c'è quella attiva passa alla vicina (prima a destra). */
export function removeTabs(state: TabsState, ids: string[]): TabsState {
  const tabs = state.tabs.filter((t) => !ids.includes(t.id));
  if (state.active !== null && !ids.includes(state.active)) return { tabs, active: state.active };
  const at = state.tabs.findIndex((t) => t.id === state.active);
  const next = state.tabs.slice(at + 1).find((t) => !ids.includes(t.id)) ?? tabs[tabs.length - 1];
  return { tabs, active: next?.id ?? null };
}

/** Stato delle schede; `current()` dà sempre l'ultimo valore, anche dentro callback asincrone. */
export function useTabs() {
  const [state, setState] = useState<TabsState>({ tabs: [], active: null });
  const ref = useRef(state);
  const update = useCallback((fn: (s: TabsState) => TabsState) => {
    const next = fn(ref.current);
    if (next === ref.current) return;
    ref.current = next;
    setState(next);
  }, []);
  const patch = useCallback(
    (id: string, change: Partial<Tab>) =>
      update((s) => {
        const tab = s.tabs.find((t) => t.id === id);
        if (!tab || (Object.keys(change) as (keyof Tab)[]).every((k) => tab[k] === change[k])) return s;
        return { ...s, tabs: s.tabs.map((t) => (t === tab ? { ...t, ...change } : t)) };
      }),
    [update],
  );
  return { state, current: useCallback(() => ref.current, []), update, patch };
}
