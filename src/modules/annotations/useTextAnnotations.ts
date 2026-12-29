import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { buildTextModel, rangeFromOffsets, type TextModel } from "../search/textModel";
import { resolveAnchor } from "./anchor";
import { clearAnnotationHighlights, paintAnnotations, type PaintItem } from "./paint";
import type { TextAnnotation } from "./schema";

export interface Resolved {
  start: number;
  end: number;
  range: Range;
}

/**
 * Risolve le annotazioni sul testo attualmente visualizzato e le evidenzia.
 * `resolved` non contiene le annotazioni non più ancorabili (testo modificato).
 */
export function useTextAnnotations(articleRef: RefObject<HTMLElement | null>, contentKey: unknown, annotations: TextAnnotation[], enabled: boolean) {
  const [resolved, setResolved] = useState<Map<string, Resolved>>(new Map());
  const [version, setVersion] = useState(0);
  const model = useRef<TextModel | null>(null);

  useLayoutEffect(() => {
    const el = articleRef.current;
    if (!el || !enabled) {
      clearAnnotationHighlights();
      setResolved(new Map());
      return;
    }
    model.current = buildTextModel(el);
    const map = new Map<string, Resolved>();
    const items: PaintItem[] = [];
    for (const a of annotations) {
      const r = resolveAnchor(model.current.text, a);
      const range = r && rangeFromOffsets(model.current, r.start, r.end);
      if (r && range) {
        map.set(a.id, { ...r, range });
        items.push({ kind: a.kind, color: a.color, range, hasNote: !!a.note });
      }
    }
    paintAnnotations(items);
    setResolved(map);
    return clearAnnotationHighlights;
  }, [articleRef, contentKey, annotations, enabled, version]);

  /** Modello fresco del testo (da usare al momento di creare un'annotazione). */
  const getModel = useCallback((): TextModel | null => (articleRef.current ? buildTextModel(articleRef.current) : null), [articleRef]);
  /** Ridisegna le evidenziazioni (dopo averle nascoste temporaneamente, es. per il PDF senza annotazioni). */
  const repaint = useCallback(() => setVersion((v) => v + 1), []);

  return { resolved, getModel, repaint };
}
