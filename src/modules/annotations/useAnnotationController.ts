import { useCallback, useEffect, useMemo, useState, type MouseEvent as ReactMouseEvent, type RefObject } from "react";
import type { Backend } from "../../core/types";
import { offsetAt, offsetsOfRange } from "../search/textModel";
import { revealRange } from "../search/highlight";
import { makeSelector } from "./anchor";
import type { DrawMode } from "./ink/InkLayer";
import type { AnnotationKind, InkColor, TextColor } from "./schema";
import { useAnnotationStore } from "./store";
import { useTextAnnotations } from "./useTextAnnotations";

interface Popover {
  id: string;
  x: number;
  y: number;
}

/** Posizione del testo sotto il puntatore (Chromium/WebKit). */
function caretAt(x: number, y: number): { node: Node; offset: number } | null {
  const d = document as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
  };
  const pos = d.caretPositionFromPoint?.(x, y);
  if (pos) return { node: pos.offsetNode, offset: pos.offset };
  const r = d.caretRangeFromPoint?.(x, y);
  return r ? { node: r.startContainer, offset: r.startOffset } : null;
}

/** Coordina annotazioni di testo, disegno a mano libera, pannello e finestre di modifica. */
export function useAnnotationController(
  backend: Backend,
  docPath: string | undefined,
  docKey: unknown,
  articleRef: RefObject<HTMLElement | null>,
) {
  const store = useAnnotationStore(backend, docPath);
  const { annotations, strokes } = store.state.data;
  const text = useTextAnnotations(articleRef, docKey, annotations, store.enabled);
  const [popover, setPopover] = useState<Popover | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [drawMode, setDrawMode] = useState<DrawMode>("off");
  const [inkColor, setInkColor] = useState<InkColor>("red");
  const [inkWidth, setInkWidth] = useState(4);

  // Al cambio di documento si chiudono finestre e strumenti.
  useEffect(() => {
    setPopover(null);
    setDrawMode("off");
  }, [docPath]);

  const sorted = useMemo(
    () => [...annotations].sort((a, b) => (text.resolved.get(a.id)?.start ?? a.start) - (text.resolved.get(b.id)?.start ?? b.start)),
    [annotations, text.resolved],
  );

  /** Crea un'annotazione dalla selezione corrente. */
  const createFromSelection = useCallback(
    (kind: AnnotationKind, color: TextColor, withNote: boolean) => {
      const sel = window.getSelection();
      const model = text.getModel();
      if (!sel || sel.rangeCount === 0 || !model) return;
      const range = sel.getRangeAt(0);
      const off = offsetsOfRange(model, range);
      if (!off || !model.text.slice(off.start, off.end).trim()) return;
      const id = store.add({ kind, color, start: off.start, end: off.end, selector: makeSelector(model.text, off.start, off.end) });
      if (withNote) {
        const r = range.getBoundingClientRect();
        setPopover({ id, x: r.left + r.width / 2, y: r.bottom });
      }
    },
    [store, text],
  );

  /** Clic sul testo: se cade dentro un'annotazione ne apre la finestra di modifica. */
  const onReaderClick = useCallback(
    (e: ReactMouseEvent) => {
      if (!store.enabled || drawMode !== "off") return;
      const target = e.target as Element;
      if (target.closest("a,button,input,textarea,video,.note-popover,.selection-bubble")) return;
      if (window.getSelection()?.isCollapsed === false) return;
      const caret = caretAt(e.clientX, e.clientY);
      const model = text.getModel();
      if (!caret || !model) return setPopover(null);
      const o = offsetAt(model, caret.node, caret.offset);
      if (o === null) return setPopover(null);
      let hit: { id: string; size: number } | null = null;
      for (const [id, r] of text.resolved) {
        if (o >= r.start && o <= r.end && (!hit || r.end - r.start < hit.size)) hit = { id, size: r.end - r.start };
      }
      setPopover(hit ? { id: hit.id, x: e.clientX, y: e.clientY } : null);
    },
    [store.enabled, drawMode, text],
  );

  const go = useCallback(
    (id: string) => {
      const r = text.resolved.get(id);
      if (r) revealRange(r.range);
    },
    [text.resolved],
  );

  return {
    store,
    annotations: sorted,
    strokes,
    resolved: text.resolved,
    repaint: text.repaint,
    popover,
    popoverAnnotation: popover ? annotations.find((a) => a.id === popover.id) ?? null : null,
    closePopover: () => setPopover(null),
    panelOpen,
    togglePanel: () => setPanelOpen((v) => !v),
    closePanel: () => setPanelOpen(false),
    drawMode,
    setDrawMode,
    toggleDraw: () => setDrawMode((m) => (m === "off" ? "pen" : "off")),
    inkColor,
    setInkColor,
    inkWidth,
    setInkWidth,
    createFromSelection,
    onReaderClick,
    go,
  };
}
