import { useCallback, useEffect, useReducer, useRef } from "react";
import type { Backend } from "../../core/types";
import { emptyData, isEmptyData, newId, nowIso, parseAnnotationData, type AnnotationData, type InkStroke, type TextAnnotation } from "./schema";

const SAVE_DELAY_MS = 600;

export interface StoreState {
  status: "idle" | "loading" | "ready" | "error";
  data: AnnotationData;
  /** Errore di lettura: le annotazioni restano disattivate per non sovrascrivere il file. */
  error: string | null;
  saveError: string | null;
  /** Incrementa a ogni modifica locale (non al caricamento). */
  rev: number;
}

type Action =
  | { type: "loading" }
  | { type: "loaded"; data: AnnotationData }
  | { type: "failed"; error: string }
  | { type: "mutate"; fn: (d: AnnotationData) => AnnotationData }
  | { type: "saveError"; error: string | null };

const initial: StoreState = { status: "idle", data: emptyData(), error: null, saveError: null, rev: 0 };

function reducer(s: StoreState, a: Action): StoreState {
  switch (a.type) {
    case "loading":
      return { ...initial, status: "loading" };
    case "loaded":
      return { ...initial, status: "ready", data: a.data };
    case "failed":
      return { ...initial, status: "error", error: a.error };
    case "mutate":
      return s.status === "ready" ? { ...s, data: a.fn(s.data), rev: s.rev + 1 } : s;
    case "saveError":
      return { ...s, saveError: a.error };
  }
}

const msg = (e: unknown): string => (typeof e === "string" ? e : e instanceof Error ? e.message : "E_UNKNOWN");

/** Stato delle annotazioni di un documento: caricamento, modifiche e salvataggio nel file laterale. */
export function useAnnotationStore(backend: Backend, docPath: string | undefined) {
  const [state, dispatch] = useReducer(reducer, initial);
  const latest = useRef(state);
  latest.current = state;
  const dirty = useRef(false);
  const pathRef = useRef(docPath);

  const writeNow = useCallback(
    (path: string, data: AnnotationData) => {
      dirty.current = false;
      return backend.saveAnnotations(path, isEmptyData(data) ? null : data).then(
        () => dispatch({ type: "saveError", error: null }),
        (e) => dispatch({ type: "saveError", error: msg(e) }),
      );
    },
    [backend],
  );

  // Caricamento al cambio di documento; al cambio/uscita si salva subito quanto in sospeso.
  useEffect(() => {
    pathRef.current = docPath;
    if (!docPath) {
      dispatch({ type: "loaded", data: emptyData() });
      return;
    }
    let cancelled = false;
    dispatch({ type: "loading" });
    backend.loadAnnotations(docPath).then(
      (raw) => {
        if (cancelled) return;
        try {
          dispatch({ type: "loaded", data: raw ? parseAnnotationData(raw) : emptyData() });
        } catch (e) {
          dispatch({ type: "failed", error: msg(e) });
        }
      },
      (e) => !cancelled && dispatch({ type: "failed", error: msg(e) }),
    );
    return () => {
      cancelled = true;
      if (dirty.current && latest.current.status === "ready") void writeNow(docPath, latest.current.data);
    };
  }, [backend, docPath, writeNow]);

  // Salvataggio ritardato dopo le modifiche.
  useEffect(() => {
    if (state.rev === 0 || !docPath) return;
    dirty.current = true;
    const t = setTimeout(() => void (dirty.current && writeNow(docPath, latest.current.data)), SAVE_DELAY_MS);
    return () => clearTimeout(t);
  }, [state.rev, docPath, writeNow]);

  const mutate = useCallback((fn: (d: AnnotationData) => AnnotationData) => dispatch({ type: "mutate", fn }), []);

  return {
    state,
    enabled: state.status === "ready",
    /** Scrive subito le modifiche in sospeso (prima di copiare o sostituire il file). */
    async flush() {
      if (dirty.current && docPath && latest.current.status === "ready") await writeNow(docPath, latest.current.data);
    },
    replace: (data: AnnotationData) => mutate(() => data),
    add(input: Omit<TextAnnotation, "id" | "created" | "updated">): string {
      const id = newId();
      const t = nowIso();
      mutate((d) => ({ ...d, annotations: [...d.annotations, { ...input, id, created: t, updated: t }] }));
      return id;
    },
    update(id: string, patch: Partial<Pick<TextAnnotation, "color" | "kind" | "note">>) {
      mutate((d) => ({
        ...d,
        annotations: d.annotations.map((a) => {
          if (a.id !== id) return a;
          const next = { ...a, ...patch, updated: nowIso() };
          if (!next.note) delete next.note;
          return next;
        }),
      }));
    },
    remove: (id: string) => mutate((d) => ({ ...d, annotations: d.annotations.filter((a) => a.id !== id) })),
    addStroke: (s: Omit<InkStroke, "id" | "created">) => mutate((d) => ({ ...d, strokes: [...d.strokes, { ...s, id: newId(), created: nowIso() }] })),
    removeStroke: (id: string) => mutate((d) => ({ ...d, strokes: d.strokes.filter((s) => s.id !== id) })),
    removeLastStroke: () => mutate((d) => ({ ...d, strokes: d.strokes.slice(0, -1) })),
    clearStrokes: () => mutate((d) => ({ ...d, strokes: [] })),
    clearAll: () => mutate(() => emptyData()),
  };
}

export type AnnotationStore = ReturnType<typeof useAnnotationStore>;
