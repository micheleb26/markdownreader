/**
 * Modello del TESTO VISUALIZZATO di un contenitore DOM: i nodi di testo concatenati, con un
 * separatore (`\0`) fra blocchi diversi. Serve sia alla ricerca sia all'ancoraggio delle
 * annotazioni: gli offset sono sempre relativi a questa stringa, mai al Markdown sorgente.
 */
const BLOCK_SELECTOR = "p,li,h1,h2,h3,h4,h5,h6,td,th,pre,blockquote,div,tr,summary,figcaption,dt,dd";
const SKIP_PARENTS = new Set(["SCRIPT", "STYLE", "NOSCRIPT"]);
export const BLOCK_SEPARATOR = "\u0000";

export interface Segment {
  node: Text;
  start: number;
  length: number;
}

export interface TextModel {
  /** Testo originale concatenato. */
  text: string;
  /** Stessa lunghezza di `text`, in minuscolo (per la ricerca). */
  lower: string;
  segments: Segment[];
  byNode: Map<Text, Segment>;
}

export function buildTextModel(root: Node): TextModel {
  const doc = root.ownerDocument ?? (root as Document);
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const segments: Segment[] = [];
  const byNode = new Map<Text, Segment>();
  let text = "";
  let lower = "";
  let lastBlock: Element | null = null;

  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const node = n as Text;
    const parent = node.parentElement;
    if (!parent || SKIP_PARENTS.has(parent.tagName) || node.data.length === 0) continue;
    // Spazi/a capo fra i blocchi di primo livello (inseriti dal renderer): non sono testo del documento.
    if (parent === root && !node.data.trim()) continue;
    const block = parent.closest(BLOCK_SELECTOR);
    if (lastBlock && block !== lastBlock) {
      text += BLOCK_SEPARATOR;
      lower += BLOCK_SEPARATOR;
    }
    lastBlock = block;
    const low = node.data.toLowerCase();
    const seg = { node, start: text.length, length: node.data.length };
    segments.push(seg);
    byNode.set(node, seg);
    text += node.data;
    lower += low.length === node.data.length ? low : node.data; // casi Unicode che cambiano lunghezza
  }
  return { text, lower, segments, byNode };
}

/** Ricerca binaria del segmento che contiene l'offset. */
export function locate(model: TextModel, offset: number): Segment | undefined {
  const { segments } = model;
  let lo = 0;
  let hi = segments.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const s = segments[mid]!;
    if (offset < s.start) hi = mid - 1;
    else if (offset >= s.start + s.length) lo = mid + 1;
    else return s;
  }
  return undefined;
}

/** Costruisce un Range dagli offset [start, end); salta eventuali separatori ai margini. */
export function rangeFromOffsets(model: TextModel, start: number, end: number): Range | null {
  while (start < end && !locate(model, start)) start++;
  while (end > start && !locate(model, end - 1)) end--;
  if (start >= end) return null;
  const s = locate(model, start)!;
  const e = locate(model, end - 1)!;
  const range = s.node.ownerDocument.createRange();
  range.setStart(s.node, start - s.start);
  range.setEnd(e.node, end - e.start);
  return range;
}

/** Offset [start, end) di un Range (es. la selezione dell'utente); `null` se non tocca testo. */
export function offsetsOfRange(model: TextModel, range: Range): { start: number; end: number } | null {
  let start = -1;
  let end = -1;
  for (const seg of model.segments) {
    if (range.comparePoint(seg.node, seg.length) >= 0) {
      start = seg.start + (seg.node === range.startContainer ? range.startOffset : 0);
      break;
    }
  }
  for (let i = model.segments.length - 1; i >= 0; i--) {
    const seg = model.segments[i]!;
    if (range.comparePoint(seg.node, 0) <= 0) {
      end = seg.start + (seg.node === range.endContainer ? range.endOffset : seg.length);
      break;
    }
  }
  return start >= 0 && end > start ? { start, end } : null;
}

/** Offset corrispondente a un punto (nodo di testo, posizione). */
export function offsetAt(model: TextModel, node: Node, offset: number): number | null {
  const seg = node.nodeType === Node.TEXT_NODE ? model.byNode.get(node as Text) : undefined;
  return seg ? seg.start + Math.min(offset, seg.length) : null;
}
