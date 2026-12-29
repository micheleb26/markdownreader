/**
 * Formato del file laterale `.<documento>.json` (versione 1).
 *
 * - Annotazioni di testo (evidenziazione/sottolineatura, con appunto opzionale) ancorate al
 *   TESTO VISUALIZZATO tramite offset + selettore di citazione (exact/prefix/suffix).
 * - Tratti a mano libera ancorati a un blocco del documento (indice + impronta del testo).
 */
export const FORMAT_VERSION = 1;
export const TEXT_COLORS = ["yellow", "green", "blue", "pink", "orange"] as const;
export const INK_COLORS = ["black", "red", "blue", "green", "orange"] as const;
export type TextColor = (typeof TEXT_COLORS)[number];
export type InkColor = (typeof INK_COLORS)[number];
export type AnnotationKind = "highlight" | "underline";
export type InkTool = "pen" | "marker";

export interface Selector {
  exact: string;
  prefix: string;
  suffix: string;
}

export interface TextAnnotation {
  id: string;
  kind: AnnotationKind;
  color: TextColor;
  start: number;
  end: number;
  selector: Selector;
  note?: string;
  created: string;
  updated: string;
}

export interface InkStroke {
  id: string;
  tool: InkTool;
  color: InkColor;
  width: number;
  /** Indice del blocco di primo livello a cui è ancorato il tratto. */
  block: number;
  /** Impronta del blocco, per ritrovarlo se il documento cambia. */
  fingerprint: string;
  /** Punti [x, y]: x = frazione della larghezza della pagina, y = px dall'inizio del blocco. */
  points: [number, number][];
  created: string;
}

export interface AnnotationData {
  version: number;
  annotations: TextAnnotation[];
  strokes: InkStroke[];
}

export const emptyData = (): AnnotationData => ({ version: FORMAT_VERSION, annotations: [], strokes: [] });
export const isEmptyData = (d: AnnotationData): boolean => d.annotations.length === 0 && d.strokes.length === 0;

const isStr = (v: unknown, max = 100_000): v is string => typeof v === "string" && v.length <= max;
const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0;
const oneOf = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === "string" && (list as readonly string[]).includes(v);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function parseAnnotation(a: unknown): TextAnnotation | null {
  if (!isObj(a) || !isStr(a.id, 64) || !oneOf(["highlight", "underline"] as const, a.kind) || !oneOf(TEXT_COLORS, a.color)) return null;
  if (!isInt(a.start) || !isInt(a.end) || a.end <= a.start || !isObj(a.selector)) return null;
  const s = a.selector;
  if (!isStr(s.exact) || !isStr(s.prefix, 500) || !isStr(s.suffix, 500) || s.exact.length === 0) return null;
  const note = isStr(a.note, 20_000) && a.note.length > 0 ? a.note : undefined;
  return {
    id: a.id,
    kind: a.kind,
    color: a.color,
    start: a.start,
    end: a.end,
    selector: { exact: s.exact, prefix: s.prefix, suffix: s.suffix },
    ...(note ? { note } : {}),
    created: isStr(a.created, 40) ? a.created : "",
    updated: isStr(a.updated, 40) ? a.updated : "",
  };
}

function parseStroke(s: unknown): InkStroke | null {
  if (!isObj(s) || !isStr(s.id, 64) || !oneOf(["pen", "marker"] as const, s.tool) || !oneOf(INK_COLORS, s.color)) return null;
  if (typeof s.width !== "number" || !(s.width > 0 && s.width <= 40) || !isInt(s.block) || !isStr(s.fingerprint, 200)) return null;
  if (!Array.isArray(s.points) || s.points.length === 0 || s.points.length > 20_000) return null;
  const points: [number, number][] = [];
  for (const p of s.points) {
    if (!Array.isArray(p) || p.length !== 2 || typeof p[0] !== "number" || typeof p[1] !== "number" || !isFinite(p[0]) || !isFinite(p[1])) return null;
    points.push([p[0], p[1]]);
  }
  return { id: s.id, tool: s.tool, color: s.color, width: s.width, block: s.block, fingerprint: s.fingerprint, points, created: isStr(s.created, 40) ? s.created : "" };
}

/** Valida i dati letti dal file. Le voci non valide vengono scartate; versioni future → errore. */
export function parseAnnotationData(raw: unknown): AnnotationData {
  if (!isObj(raw) || typeof raw.version !== "number") throw new Error("E_ANN_FORMAT");
  if (raw.version > FORMAT_VERSION) {
    throw new Error("E_ANN_NEWER");
  }
  const annotations = Array.isArray(raw.annotations) ? raw.annotations.map(parseAnnotation).filter((x): x is TextAnnotation => x !== null) : [];
  const strokes = Array.isArray(raw.strokes) ? raw.strokes.map(parseStroke).filter((x): x is InkStroke => x !== null) : [];
  return { version: FORMAT_VERSION, annotations, strokes };
}

export function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
export const nowIso = (): string => new Date().toISOString();
