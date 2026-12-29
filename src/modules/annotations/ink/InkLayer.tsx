import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type RefObject } from "react";
import { blockAt, fingerprintOf, layoutStrokes, smoothPath, thin, type BlockInfo } from "../inkLayout";
import type { InkColor, InkStroke, InkTool } from "../schema";

export type DrawMode = "off" | "pen" | "marker" | "eraser";

export const INK_HEX: Record<InkColor, string> = { black: "#1f1f1f", red: "#e5484d", blue: "#2f6fed", green: "#2a9d4b", orange: "#f08c00" };
const MARKER_SCALE = 4;

interface Props {
  surfaceRef: RefObject<HTMLElement | null>;
  articleRef: RefObject<HTMLElement | null>;
  strokes: InkStroke[];
  mode: DrawMode;
  color: InkColor;
  width: number;
  /** Cambia quando cambia il contenuto: forza la rimisurazione dei blocchi. */
  contentKey: unknown;
  onAdd(stroke: Omit<InkStroke, "id" | "created">): void;
  onErase(id: string): void;
}

/** Livello SVG sopra il documento: mostra i tratti salvati e raccoglie quelli nuovi. */
export function InkLayer({ surfaceRef, articleRef, strokes, mode, color, width, contentKey, onAdd, onErase }: Props) {
  const [blocks, setBlocks] = useState<BlockInfo[]>([]);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [draft, setDraft] = useState<[number, number][] | null>(null);
  const draftRef = useRef<[number, number][] | null>(null);
  const blocksRef = useRef<BlockInfo[]>([]);
  blocksRef.current = blocks;

  const measure = useCallback(() => {
    const surface = surfaceRef.current;
    const article = articleRef.current;
    if (!surface || !article) return;
    const sr = surface.getBoundingClientRect();
    setSize((s) => (s.w === sr.width && s.h === surface.scrollHeight ? s : { w: sr.width, h: surface.scrollHeight }));
    setBlocks(
      [...article.children].map((el) => ({ top: el.getBoundingClientRect().top - sr.top, fingerprint: fingerprintOf(el.tagName, el.textContent ?? "") })),
    );
  }, [surfaceRef, articleRef]);

  useLayoutEffect(measure, [measure, contentKey, strokes.length]);
  useEffect(() => {
    const surface = surfaceRef.current;
    if (!surface || typeof ResizeObserver === "undefined") return;
    let frame = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    });
    ro.observe(surface);
    if (articleRef.current) ro.observe(articleRef.current);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
    };
  }, [surfaceRef, articleRef, measure]);

  const laidOut = useMemo(() => layoutStrokes(strokes, blocks, size.w), [strokes, blocks, size.w]);

  const point = (e: RPointerEvent): [number, number] => {
    const sr = surfaceRef.current!.getBoundingClientRect();
    return [e.clientX - sr.left, e.clientY - sr.top];
  };
  const drawing = mode === "pen" || mode === "marker";

  const down = (e: RPointerEvent<SVGSVGElement>) => {
    if (!drawing || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    draftRef.current = [point(e)];
    setDraft(draftRef.current);
  };
  const move = (e: RPointerEvent<SVGSVGElement>) => {
    if (!draftRef.current) return;
    draftRef.current = [...draftRef.current, point(e)];
    setDraft(draftRef.current);
  };
  const up = (e: RPointerEvent<SVGSVGElement>) => {
    const pts = draftRef.current;
    draftRef.current = null;
    setDraft(null);
    if (!pts || !drawing || size.w <= 0) return;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    const thinned = thin(pts);
    const bl = blocksRef.current;
    if (thinned.length === 0 || bl.length === 0) return;
    const b = blockAt(bl, thinned[0]![1]);
    const top = bl[b]!.top;
    onAdd({
      tool: mode as InkTool,
      color,
      width,
      block: b,
      fingerprint: bl[b]!.fingerprint,
      points: thinned.map(([x, y]) => [Math.round((x / size.w) * 10000) / 10000, Math.round((y - top) * 10) / 10] as [number, number]),
    });
  };

  const stroke = (tool: InkTool, c: InkColor, w: number) => ({
    stroke: INK_HEX[c],
    strokeWidth: tool === "marker" ? w * MARKER_SCALE : w,
    strokeOpacity: tool === "marker" ? 0.35 : 1,
    strokeLinecap: (tool === "marker" ? "butt" : "round") as "butt" | "round",
    strokeLinejoin: "round" as const,
    fill: "none",
  });

  return (
    <svg
      className={`ink-layer ${mode !== "off" ? `active ${mode}` : ""}`}
      width={size.w}
      height={size.h}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      aria-hidden="true"
    >
      {laidOut.map(({ stroke: s, points }) =>
        points ? (
          <g key={s.id}>
            <path d={smoothPath(points)} {...stroke(s.tool, s.color, s.width)} />
            {mode === "eraser" && (
              <path
                className="erase-hit"
                d={smoothPath(points)}
                onPointerDown={() => onErase(s.id)}
                onPointerEnter={(e) => e.buttons === 1 && onErase(s.id)}
              />
            )}
          </g>
        ) : null,
      )}
      {draft && drawing && <path d={smoothPath(draft)} {...stroke(mode as InkTool, color, width)} />}
    </svg>
  );
}
