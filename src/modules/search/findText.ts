import { MAX_SEARCH_HIGHLIGHTS } from "../../core/constants";
import { buildTextModel, rangeFromOffsets } from "./textModel";

export interface FindResult {
  ranges: Range[];
  /** `true` se i risultati sono stati troncati al limite massimo. */
  truncated: boolean;
}

/**
 * Cerca `query` (senza distinguere maiuscole/minuscole) nel TESTO VISUALIZZATO di `root`,
 * non nel Markdown sorgente. Le corrispondenze possono attraversare elementi inline
 * (es. una parola a metà in grassetto) ma non i confini fra blocchi.
 */
export function findMatches(root: Node, query: string, limit = MAX_SEARCH_HIGHLIGHTS): FindResult {
  const needle = query.toLowerCase();
  if (!needle.trim()) return { ranges: [], truncated: false };

  const model = buildTextModel(root);
  const ranges: Range[] = [];
  let from = 0;
  for (;;) {
    const at = model.lower.indexOf(needle, from);
    if (at < 0) break;
    if (ranges.length >= limit) return { ranges, truncated: true };
    const range = rangeFromOffsets(model, at, at + needle.length);
    if (range) ranges.push(range);
    from = at + Math.max(needle.length, 1);
  }
  return { ranges, truncated: false };
}
