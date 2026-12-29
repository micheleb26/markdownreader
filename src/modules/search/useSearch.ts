import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { SEARCH_DEBOUNCE_MS } from "../../core/constants";
import { findMatches } from "./findText";
import { clearHighlights, paintHighlights, revealRange } from "./highlight";

/** Stato della ricerca nel documento visualizzato (`rootRef` = contenitore del testo reso). */
export function useSearch(rootRef: RefObject<HTMLElement | null>, contentKey: unknown) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [truncated, setTruncated] = useState(false);
  const ranges = useRef<Range[]>([]);
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!open || !rootRef.current) {
      clearHighlights();
      return;
    }
    const timer = setTimeout(() => {
      const result = findMatches(rootRef.current!, query);
      ranges.current = result.ranges;
      setCount(result.ranges.length);
      setTruncated(result.truncated);
      setActive(0);
      paintHighlights(result.ranges, 0);
      if (result.ranges[0]) revealRange(result.ranges[0]);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [open, query, contentKey, rootRef]);

  useEffect(() => clearHighlights, []);

  const go = useCallback((delta: number) => {
    const n = ranges.current.length;
    if (n === 0) return;
    setActive((a) => {
      const next = (a + delta + n) % n;
      paintHighlights(ranges.current, next);
      revealRange(ranges.current[next]!);
      return next;
    });
  }, []);

  return {
    open,
    query,
    count,
    active,
    truncated,
    show: () => setOpen(true),
    close: () => setOpen(false),
    setQuery,
    next: () => go(1),
    prev: () => go(-1),
  };
}
